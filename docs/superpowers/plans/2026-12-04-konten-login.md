# Homebase Konten & Login (Plan A) – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Echte Konten: Registrierung (Whitelist), Login per Passkey oder Passwort + Mail-Code, Passwort-Reset, Sessions mit Geräteübersicht, Rate-Limits und Mail-Versand über Gmail-SMTP – lokal lauffähig, ohne Haushalte (die kommen in Plan B).

**Architecture:** Konten sind Core-Infrastruktur: Server-Logik in `src/core/auth/` (Routen unter `/api/auth`), Mailversand in `src/core/mail/`, Tabellen in `src/core/db/schema.ts`, Seiten in `src/core/client/auth/`. Externe Dienste (SMTP, Turnstile, HIBP, Uhr) werden über ein `AuthDeps`-Objekt injiziert, damit Tests ohne Netz laufen. Die Auth-Middleware löst echte Sessions aus dem Cookie auf; Modul-Routen verlangen zusätzlich einen Haushalt (`403 no_household`).

**Tech Stack:** wie Fundament (Hono 4.13, Drizzle 0.45/D1, React 19, TanStack Router/Query, Vitest 4.1.12 + `@cloudflare/vitest-plugin`), neu: `@simplewebauthn/server` 14.1.0, `@simplewebauthn/browser` 14.0.0, `worker-mailer` 1.3.1, Workers-Rate-Limiting-Binding, Cron Trigger, Cloudflare Turnstile.

**Spec:** `docs/superpowers/specs/2026-12-04-konten-login-design.md` (bindend) und `docs/superpowers/specs/2026-12-03-security-design.md` Abschnitte 3, 4, 6.1, 6.2, 6.10. Beide lesen, bevor du anfängst. Offene Punkte aus dem Fundament: `docs/superpowers/plans/2026-12-03-fundament-followups.md` (Abschnitt „Login & Haushalte“).

## Global Constraints

- Alle Global Constraints aus `docs/superpowers/plans/2026-12-03-fundament.md` gelten weiter (0 €, öffentliches Repo ohne Secrets/persönliche Daten, strict TS, exakte Versionen, Schichtenregel, Deutsch in `strings.ts`, Unix-ms, `crypto.randomUUID()`, englische Conventional Commits mit `Co-Authored-By`).
- **Kein Deployment** in diesem Plan. Secrets nur in `.env` (lokal, existiert bereits mit `APP_ORIGIN`, `SMTP_USER`, `SMTP_PASS`, `PASSWORD_PEPPER`); `.env.example` bekommt nur Platzhalter. Niemals den Inhalt von `.env` ausgeben, loggen oder committen.
- Nie loggen oder in Antworten ausgeben: E-Mail-Adressen, Passwörter, Codes, Tokens, Hashes, Passkey-Daten, IPs, User-Agents. `log()` (Whitelist) bleibt der einzige Logweg.
- Konto-Tabellen sind nicht haushaltsgebunden. Zugriff nur aus `src/core/auth/**`, `src/core/mail/**` und `scripts/**`; Module und Client dürfen `src/core/auth` und `src/core/mail` nicht importieren (Lint-Regel, Task 1).
- Festwerte (Spec 4.4/Design 4.2–4.3): PBKDF2-SHA-256 **60.000** Iterationen, Hash-Format `v1$<iter>$<saltB64url>$<hashB64url>`, Pepper als HMAC-SHA-256-Hülle; Session-Token 32 Byte base64url (43 Zeichen), in DB SHA-256-Hex; Cookie `__Host-session` (`HttpOnly; Secure; SameSite=Strict; Path=/`), 30 Tage, Verlängerung max. 1×/Tag; Mail-Code 6 Ziffern, 10 Min, 5 Versuche; Reset-Link 30 Min; WebAuthn-Challenge 5 Min; `elevatedUntil` 10 Min; Mail-Limits 3/Stunde/Adresse, 200/Tag global; Login-Sperre nach 5 Fehlversuchen/15 Min pro Konto (exponentiell, Passkey bleibt möglich); `RL_LOGIN` 5/60 s pro IP.
- Vergleiche von Tokens/Codes/Hashes in konstanter Zeit.
- Mails werden **nach** dem Senden der Antwort verschickt (`c.executionCtx.waitUntil`), damit Antwortzeit und -inhalt nicht verraten, ob eine Mail ging. Fehler beim Versand → `log("error", "mail_failed", …)`, nie an den Client.

## Review Focus

1. **Gleiche E-Mail, andere Schreibweise** (`Anna@X.de`, `anna@x.de`, NFKC-Varianten) → dasselbe Konto, Whitelist greift, keine Doppelregistrierung (Task 2 `normalizeEmail`-Tests, Task 7 `register twice with case variant`).
2. **Doppelt abgeschickter Code oder Reset-Link** (zweimal tippen, Mail-Scanner) → zweiter Versuch 4xx, keine zweite Session, kein zweiter Reset (Task 7 `code cannot be used twice`, Task 8 `reset token single use`, `GET does not consume token` liegt im Client).
3. **Abgelaufene oder von einem anderen Gerät widerrufene Session** → 401, die App landet ohne Endlosschleife auf „Anmelden“ (Task 5 `revoked session returns 401`, Task 11 `redirects to login once on 401`).
4. **SMTP fällt aus** während Registrierung/Reset → Antwort bleibt `202`, Fehler nur im Log (Task 7 `mail failure still returns 202`).
5. **Passkey-Login abgebrochen oder kein Passkey auf dem Gerät** → Hinweis + Passwort-Weg, keine Fehlerschleife; Server antwortet bei unbekanntem Credential generisch 401 (Task 9 `unknown credential returns 401`, Task 11 `passkey cancel shows password option`).

---

## Dateistruktur (neu/geändert)

```
.env.example                         # + Platzhalter SMTP_*, PASSWORD_PEPPER, TURNSTILE_SECRET
public/_headers                      # CSP + challenges.cloudflare.com (Turnstile)
scripts/check-config.mjs             # + prüft Turnstile-Host in CSP, nodejs_compat, ratelimits
scripts/whitelist.mjs                # pnpm whitelist add|remove|list
scripts/admin.mjs                    # pnpm admin grant|revoke
scripts/lib/email.mjs                # normalizeEmail + strikte Positivliste (von beiden Skripten genutzt)
wrangler.jsonc                       # nodejs_compat, ratelimits, triggers.crons, vars TURNSTILE_SITE_KEY
migrations/0001_*.sql                # drizzle-kit: users, sessions, passkeys, auth_flows, webauthn_challenges, password_resets, whitelist, auth_limits
src/worker.ts                        # fetch + scheduled
src/env.d.ts                         # Secrets-Typen (SMTP_USER, SMTP_PASS, PASSWORD_PEPPER, TURNSTILE_SECRET)
src/core/db/schema.ts                # + Konto-Tabellen
src/core/server/{types,app,errors}.ts, middleware/{auth,rate-limit}.ts
src/core/auth/
  crypto.ts        # Tokens, Hashes, Passwort-Hash, Codes, constantTimeEqual
  email.ts         # normalizeEmail
  deps.ts          # AuthDeps + createDeps(env)
  turnstile.ts  hibp.ts  device.ts
  limits.ts        # Login-Sperre, Mail-Limits (auth_limits)
  session.ts       # create/resolve/revoke, Cookie
  flows.ts         # auth_flows (Code-Abläufe)
  passkeys.ts      # WebAuthn
  routes.ts        # Hono-Routen /api/auth/*
  cleanup.ts       # Cron-Aufräumen
src/core/mail/
  types.ts  smtp.ts  console.ts  templates.ts
src/core/client/auth/                # Seiten + api.ts + Turnstile.tsx + strings.ts
test/core/auth/*.test.ts  test/helpers.ts (FakeMailer, fakeDeps, signIn-Helfer)
```

---

### Task 1: Konfiguration, Abhängigkeiten, Tabellen, Lint-Grenzen

**Files:**
- Modify: `package.json`, `wrangler.jsonc`, `.env.example`, `vitest.config.ts`, `tsconfig.client.json`, `tsconfig.worker.json`, `eslint-rules/module-boundaries.js`, `src/core/db/schema.ts`, `public/_headers`, `scripts/check-config.mjs`
- Create: `src/env.d.ts`, `migrations/0001_*.sql` (generiert)
- Test: `test/core/auth/schema.test.ts`, `test/lint/module-boundaries.test.ts` (erweitern), `test/config/check-config.test.ts` (erweitern)

**Interfaces:**
- Produces: Drizzle-Tabellen `users`, `sessions`, `passkeys`, `authFlows`, `webauthnChallenges`, `passwordResets`, `whitelist`, `authLimits` mit den Spalten aus Design §5 (snake_case in SQL, camelCase in TS, FKs `ON DELETE CASCADE` auf `users.id`, `users.household_id` FK auf `households.id` `ON DELETE SET NULL`, eindeutige Indizes auf `users.email`, `sessions.token_hash`, `passkeys.credential_id`, Index auf `sessions.user_id`, `passkeys.user_id`).
- `Env` enthält: `DB`, `APP_ORIGIN`, `TURNSTILE_SITE_KEY` (var), `RL_ANON`, `RL_SESSION`, `RL_LOGIN` (RateLimit), Secrets `SMTP_USER?`, `SMTP_PASS?`, `PASSWORD_PEPPER`, `TURNSTILE_SECRET` (in `src/env.d.ts` deklariert, damit CI ohne `.env` typcheckt).

- [ ] **Step 1: Abhängigkeiten** – `pnpm add -E @simplewebauthn/server@14.1.0 @simplewebauthn/browser@14.0.0 worker-mailer@1.3.1`.
- [ ] **Step 2: wrangler.jsonc** – `compatibility_flags: ["nodejs_compat"]`; `ratelimits`: `RL_ANON` (namespace_id `"1001"`, 60 Anfragen/60 s), `RL_SESSION` (`"1002"`, 300/60 s), `RL_LOGIN` (`"1003"`, 5/60 s); `triggers.crons: ["17 3 * * *"]`; `vars.TURNSTILE_SITE_KEY: "1x00000000000000000000AA"` (Cloudflare-Testschlüssel, immer gültig). `pnpm cf-typegen`.
- [ ] **Step 3: `.env.example`** – Platzhalter ohne echte Werte: `SMTP_USER=`, `SMTP_PASS=`, `PASSWORD_PEPPER=` (Kommentar: `openssl rand -base64 32`), `TURNSTILE_SECRET=1x0000000000000000000000000000000AA` (offizieller öffentlicher Testschlüssel, Kommentar). Prüfen, dass gitleaks die Datei nicht blockiert.
- [ ] **Step 4: vitest** – Worker-Projekt bekommt Test-Bindings: `PASSWORD_PEPPER` (fester Testwert, kein echter), `TURNSTILE_SECRET` (Testschlüssel). Keine SMTP-Werte.
- [ ] **Step 5: CSP** – `public/_headers`: `script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com` ergänzen (Turnstile). `checkConfig` erweitern: Fehler, wenn `nodejs_compat` fehlt, wenn `RL_ANON`/`RL_SESSION`/`RL_LOGIN` fehlen, wenn `frame-src` nicht genau `https://challenges.cloudflare.com` erlaubt. Tests zuerst (rot), dann grün.
- [ ] **Step 6: Lint-Grenzen** – `module-boundaries`: Module und Client-Code dürfen `@/core/auth/**` und `@/core/mail/**` nicht importieren (neue Message-ID `importsAuthCore`, Verweis H-01). tsconfig: Client schließt `src/core/auth/**`, `src/core/mail/**` aus. RuleTester-Fälle (Modul, `core/client`, `core/client/auth` → Fehler; `core/server` → erlaubt).
- [ ] **Step 7: Schema + Migration** – Tabellen in `schema.ts`, `pnpm db:generate`. Test `schema.test.ts`: `users.email unique` (zweites Insert gleicher E-Mail wirft), `deleting a user cascades sessions and passkeys`, `deleting a household sets users.household_id null`.
- [ ] **Step 8:** `pnpm lint && pnpm typecheck && pnpm check:config && pnpm test && pnpm build` → grün. Commit `feat(auth): config, dependencies, account tables and lint boundaries`.

---

### Task 2: Krypto-Bausteine und E-Mail-Normalisierung

**Files:** Create `src/core/auth/{crypto,email}.ts`, `scripts/lib/email.mjs`; Test `test/core/auth/crypto.test.ts`, `test/core/auth/email.test.ts`, `test/config/email-cli.test.ts`

**Interfaces (Produces):**
```ts
function randomToken(): string;                                    // 32 Byte, base64url, 43 Zeichen
function isTokenFormat(s: string): boolean;                        // /^[A-Za-z0-9_-]{43}$/
function sha256Hex(s: string): Promise<string>;
function constantTimeEqual(a: string, b: string): boolean;
function generateCode(): string;                                   // 6 Ziffern, gleichverteilt (Rejection Sampling)
function hashPassword(password: string, pepper: string): Promise<string>;   // v1$60000$...
function verifyPassword(password: string, stored: string | null, pepper: string): Promise<{ ok: boolean; needsRehash: boolean }>; // stored=null → Dummy-Hash rechnen, ok=false
function normalizeEmail(raw: string): string | null;               // trim, NFKC, lowercase; null wenn kein gültiges Format (max 254, genau ein @, Domain mit Punkt)
```
`scripts/lib/email.mjs`: `normalizeEmail` (gleiche Regeln) + `assertCliSafeEmail(email)` (Positivliste aus Design 4.3: `[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}`, wirft sonst).

- [ ] **Step 1: Failing tests** –
  - `hashPassword` → Format `/^v1\$60000\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{43}$/`; zwei Hashes desselben Passworts unterscheiden sich (Salt).
  - `verifyPassword` richtig → `{ok:true, needsRehash:false}`; falsch → `ok:false`; anderer Pepper → `ok:false`; `stored=null` → `ok:false` und Laufzeit liegt im selben Bereich wie ein echter Vergleich (Messung: Verhältnis 0.5–2.0 über 3 Läufe); gespeicherter Hash mit 50000 Iterationen → `needsRehash:true`.
  - `generateCode` 1000× → immer `/^\d{6}$/`, mindestens 900 verschiedene Werte.
  - `constantTimeEqual("abc","abc")` true, `("abc","abd")` false, unterschiedliche Länge false.
  - `normalizeEmail("  Anna@Example.DE ")` → `"anna@example.de"`; Vollbreiten-Zeichen `"ａｎｎａ@example.de"` → `"anna@example.de"`; `"a.b+c@x.de"` bleibt `"a.b+c@x.de"`; `"no-at"`, `"a@b"`, `"a@@b.de"`, 255 Zeichen → `null`.
  - CLI: `assertCliSafeEmail` wirft bei `"x'@y.de"`, `"x;drop@y.de"`, `"x y@z.de"`, `"x\"@y.de"`, Steuerzeichen; akzeptiert `"anna.b+1@example.de"`.
- [ ] **Step 2:** rot. **Step 3:** implementieren (WebCrypto: `importKey` + `deriveBits` PBKDF2, dann `HMAC-SHA-256(pepper, derived)`). **Step 4:** grün.
- [ ] **Step 5:** Commit `feat(auth): password hashing, tokens, codes and email normalization`.

---

### Task 3: Mailversand

**Files:** Create `src/core/mail/{types,smtp,console,templates}.ts`; Modify `test/helpers.ts` (FakeMailer); Test `test/core/mail/templates.test.ts`, `test/core/mail/factory.test.ts`

**Interfaces (Produces):**
```ts
type MailMessage = { to: string; subject: string; text: string };
interface Mailer { send(msg: MailMessage): Promise<void> }
function createSmtpMailer(cfg: { user: string; pass: string }): Mailer;   // worker-mailer, smtp.gmail.com:465, secure, authType "plain", from { name: "Homebase", email: user }
function createConsoleMailer(): Mailer;                                  // schreibt Betreff + Text über console.info, NUR für lokale Entwicklung
function createMailer(env: Pick<Env, "SMTP_USER" | "SMTP_PASS" | "APP_ORIGIN">): Mailer;
// SMTP wenn beide Werte gesetzt; sonst Console-Mailer nur wenn APP_ORIGIN mit "http://localhost" beginnt; sonst Mailer, der wirft ("mail_not_configured").
const mailTemplates: {
  registerCode(code: string): Omit<MailMessage, "to">;
  alreadyRegistered(loginUrl: string): Omit<MailMessage, "to">;
  loginCode(code: string): Omit<MailMessage, "to">;
  elevateCode(code: string): Omit<MailMessage, "to">;
  passwordReset(resetUrl: string): Omit<MailMessage, "to">;
  notice(kind: "password_login" | "password_reset" | "passkey_added" | "device_revoked", deviceLabel: string): Omit<MailMessage, "to">;
};
class FakeMailer implements Mailer { sent: MailMessage[]; lastCode(to: string): string | undefined; lastLink(to: string): string | undefined }  // test/helpers.ts
```

- [ ] **Step 1: Failing tests** – Templates: Deutsch, enthalten Code bzw. Link, keine HTML-Tags, kein Tracking, Betreff ≤ 60 Zeichen. `createMailer`: mit SMTP-Werten → SMTP-Mailer (Typ-Merkmal prüfen, kein Versand); ohne Werte + `APP_ORIGIN=http://localhost:5173` → Console-Mailer; ohne Werte + `APP_ORIGIN=https://x.workers.dev` → `send` wirft `mail_not_configured` (Register A-15).
- [ ] **Step 2–4:** rot → implementieren → grün. Kein Test schickt echte Mails.
- [ ] **Step 5: Manuelle Probe** (einmalig, nicht in CI): kurzes Skript oder Test-Route nur lokal, die `registerCode("123456")` an `SMTP_USER` schickt → Mail kommt an. Danach Skript wieder entfernen.
- [ ] **Step 6:** Commit `feat(mail): smtp mailer, console mailer for local dev and german templates`.

---

### Task 4: Rate-Limits, Login-Sperre, Mail-Limits, `Retry-After`

**Files:** Create `src/core/server/middleware/rate-limit.ts`, `src/core/auth/limits.ts`; Modify `src/core/server/errors.ts`; Test `test/core/rate-limit.test.ts`, `test/core/auth/limits.test.ts`

**Interfaces (Produces):**
```ts
class ApiError { constructor(status: 400|401|403|404|409|413|415|429|503, code: string, opts?: { retryAfterSec?: number }) }
// onError setzt Header "Retry-After" wenn retryAfterSec gesetzt.
type LimiterKey = (c: Context<AppEnv>) => string | null;          // null = nicht limitieren
function rateLimit(pick: (env: Env) => RateLimit, key: LimiterKey, retryAfterSec?: number): MiddlewareHandler<AppEnv>; // 429 rate_limited, Default retryAfterSec 60
function clientIp(c: Context<AppEnv>): string;                    // CF-Connecting-IP, sonst "unknown"
// limits.ts (D1, Tabelle auth_limits; Keys mit sha256 der normalisierten E-Mail):
function checkLoginLock(db: DrizzleD1Database, userId: string, now: number): Promise<{ locked: boolean }>;
function recordLoginFailure(db, userId: string, now: number): Promise<void>;   // ab 5 Fehlversuchen in 15 Min: Sperre 1 Min, verdoppelt je weiterer Sperre, max 60 Min
function clearLoginFailures(db, userId: string): Promise<void>;
function takeMailQuota(db, email: string, now: number, kind: "code" | "notice" = "code"): Promise<"ok" | "address_limit" | "global_limit">; // code: 3/h pro Adresse; notice (Umsetzung 2026-12-04): eigener Zähler, 10/h; beide 200/UTC-Tag global; zählt nur bei "ok"
```

- [ ] **Step 1: Failing tests** – `rateLimit` mit Fake-Limiter (`{ limit: async () => ({ success: false }) }`) → 429, Body `{error:"rate_limited"}`, Header `Retry-After: 60`; Erfolg → `next()`; `key` liefert null → kein Aufruf. `ApiError(429,"x",{retryAfterSec:5})` → Header `Retry-After: 5`. Limits: 4 Fehlversuche → nicht gesperrt; 5. → gesperrt; nach 61 s (injizierte Zeit) frei; nächste Sperre 2 Min; `clearLoginFailures` hebt auf. `takeMailQuota`: 3× ok, 4. `address_limit`, nach 1 h wieder ok; global: 200 ok, 201. `global_limit` (Test mit vorbefülltem Zähler). `auth_limits` enthält keine Klartext-E-Mail (Spalte `key` matcht nicht `@`).
- [ ] **Step 2–4:** rot → implementieren → grün.
- [ ] **Step 5:** Commit `feat(auth): rate limiting middleware, login lockout and mail quotas`.

---

### Task 5: Sessions, Cookie, echte Session-Auflösung, Haushaltspflicht für Module

**Files:** Create `src/core/auth/{session,device,deps}.ts`; Modify `src/core/server/{types,app}.ts`, `src/core/server/middleware/auth.ts`, `src/worker.ts`, `test/helpers.ts`, Fixture-Module unter `test/fixtures/`; Test `test/core/auth/session.test.ts`, `test/core/module-system.test.ts` (erweitern)

**Interfaces:**
- Consumes: `randomToken`, `isTokenFormat`, `sha256Hex` (Task 2); `rateLimit`, `clientIp` (Task 4).
- Produces:
```ts
type Session = { sessionId: string; userId: string; householdId: string | null; role: "founder" | "member" | null; isSystemAdmin: boolean; elevatedUntil: number };
type HouseholdSession = Session & { householdId: string; role: "founder" | "member" };
type ModuleEnv = { Bindings: Omit<Env, "DB">; Variables: { requestId: string; session: HouseholdSession; db: ScopedDb } };
type AuthDeps = { mailer: Mailer; verifyTurnstile(token: string, ip: string): Promise<boolean>; isPwned(password: string): Promise<boolean | null>; now(): number };
function createDeps(env: Env): AuthDeps;   // echte Implementierungen (Task 3, 6), now = Date.now
function deviceLabel(userAgent: string | undefined): string;        // z. B. "iPhone · Safari", "Windows · Chrome", sonst "Unbekanntes Gerät"
function createSession(db, userId: string, opts: { now: number; userAgent?: string; elevated: boolean }): Promise<{ token: string; sessionId: string }>;
function resolveSession(c: Context<AppEnv>): Promise<Session | null>; // Cookie → isTokenFormat → 1 D1-Read (Join users) → abgelaufen = null; last_seen_day/expires_at max 1×/Tag aktualisieren
function setSessionCookie(c: Context, token: string): void;          // __Host-session, Max-Age 30 Tage
function clearSessionCookie(c: Context): void;
function revokeSession(db, userId: string, sessionId: string): Promise<boolean>;
function revokeAllSessions(db, userId: string, exceptSessionId?: string): Promise<void>;
function setElevated(db, sessionId: string, until: number): Promise<void>;
// createApp(opts) neu: { modules; resolveSession; publicRoutes?; authRoutes?: Hono<AppEnv> } – authRoutes unter /api/auth
```
- Middleware-Reihenfolge (Design 4.3): `requestId → securityHeaders → noStore → limitBody → originCheck → rateLimit(RL_ANON, ip) → auth → rateLimit(RL_SESSION, sessionId)`. Modul-Mounts bekommen davor eine Middleware, die ohne `householdId` mit `403 no_household` abbricht und `db` nur bei Haushalt setzt.

- [ ] **Step 1: Failing tests** –
  - `valid cookie resolves session` (User + Session direkt in D1 anlegen, Cookie setzen → `GET /api/auth/me`-Ersatz: eine Test-Route im Testapp liefert `c.get("session").userId`).
  - `malformed cookie is rejected without db read` (D1-Spy oder Zähler über `env.DB.prepare`-Wrapper: 0 Aufrufe) → 401.
  - `expired session returns 401`; `revoked session returns 401`.
  - `extends expiry at most once per day` (zwei Requests am selben Tag → 1 Update; nächster Tag → Update).
  - `cookie attributes` (`Set-Cookie` enthält `__Host-session=`, `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`, kein `Domain`).
  - `module route without household returns 403 no_household`; mit Haushalt → 200; Modul-Typ: `c.get("session").householdId` ist `string` (`expectTypeOf`).
  - `deviceLabel`: iPhone-Safari-UA → `"iPhone · Safari"`, Windows-Chrome → `"Windows · Chrome"`, `undefined` → `"Unbekanntes Gerät"`; Ergebnis enthält nie Versionsnummern.
  - `RL_ANON runs before auth` (Fake-Limiter lehnt ab → 429 ohne D1-Aufruf).
  - Bestehende Tests (Fundament) bleiben grün; `testSession()` liefert jetzt eine `Session` mit Haushalt und `sessionId`.
- [ ] **Step 2–4:** rot → implementieren → grün. `worker.ts`: `fetch: createApp({ modules, resolveSession, authRoutes: createAuthRoutes(createDeps) }).fetch` (Routen folgen ab Task 7; bis dahin leerer Hono).
- [ ] **Step 5:** Commit `feat(auth): server sessions with secure cookie and household guard for modules`.

---

### Task 6: Turnstile und Passwort-Leak-Prüfung

**Files:** Create `src/core/auth/{turnstile,hibp}.ts`; Test `test/core/auth/turnstile.test.ts`, `test/core/auth/hibp.test.ts`

**Interfaces (Produces):**
```ts
function createTurnstileVerifier(secret: string, fetcher?: typeof fetch): (token: string, ip: string) => Promise<boolean>;
// POST https://challenges.cloudflare.com/turnstile/v0/siteverify, Timeout 3 s; Netzwerkfehler → false (fail closed)
function createPwnedChecker(fetcher?: typeof fetch): (password: string) => Promise<boolean | null>;
// SHA-1 groß, nur die ersten 5 Hex-Zeichen an https://api.pwnedpasswords.com/range/<prefix>, Header "Add-Padding: true",
// Timeout 2 s; true = geleakt (Zähler > 0), false = nicht, null = nicht erreichbar → log("warn","hibp_unavailable") (A-16)
```
- [ ] **Step 1: Failing tests** (Fetcher-Fake, kein Netz) – Turnstile: `success:true` → true, `success:false` → false, Fetch wirft → false, Request-Body enthält `secret`, `response`, `remoteip`. HIBP: Fetcher sieht **nur** die 5-Zeichen-Präfix-URL (Passwort/voller Hash nie in URL oder Body); Treffer-Zeile `SUFFIX:3` → true; `SUFFIX:0` (Padding) → false; kein Treffer → false; Timeout → null und `hibp_unavailable` geloggt.
- [ ] **Step 2–4:** rot → implementieren → grün. **Step 5:** Commit `feat(auth): turnstile verification and k-anonymous password leak check`.

---

### Task 7: Registrierung, Passwort-Login, Code-Abläufe, `me`, `logout`

**Files:** Create `src/core/auth/{flows,routes}.ts`; Modify `src/worker.ts`; Test `test/core/auth/register.test.ts`, `test/core/auth/login.test.ts`

**Interfaces:**
- Consumes: Tasks 2–6.
- Produces (`createAuthRoutes(makeDeps: (env: Env) => AuthDeps): Hono<AppEnv>`, gemountet unter `/api/auth`; öffentliche Routen in `publicRoutes`):

| Route | Body | Antwort |
|---|---|---|
| `GET config` (öffentlich) | – | `{ turnstileSiteKey }` |
| `POST register/start` | `{ email, password, turnstileToken }` | immer `202 { flowId }` (außer Validierung 400: Passwort < 12 → `password_too_short`, geleakt → `password_pwned`, Turnstile falsch → `403 turnstile_failed`) |
| `POST register/verify` | `{ flowId, code }` | `201 { user }` + Cookie; falscher Code `400 invalid_code`; nach 5 Fehlern/abgelaufen `400 flow_expired` |
| `POST login/password` | `{ email, password, turnstileToken }` | richtig `202 { flowId }` + Code-Mail; sonst `401 invalid_credentials` (auch gesperrt, auch unbekannt) |
| `POST login/verify` | `{ flowId, code }` | `200 { user }` + Cookie + Hinweis-Mail `password_login` |
| `GET me` | – | `{ user: { id, email, isSystemAdmin, householdId, role }, elevatedUntil }` |
| `POST logout` | – | `204`, Session gelöscht, Cookie gelöscht |

  `flowId`: `randomToken()`, in `auth_flows.id_hash` als SHA-256; `purpose` an der Route geprüft (Register-Flow nicht über `login/verify` nutzbar). Registrierung legt `users`-Zeile erst bei richtigem Code an (Passwort-Hash steckt in `payload`). Alle Code-/Hinweis-Mails über `waitUntil` + `takeMailQuota`. Öffentliche Routen zusätzlich `rateLimit(RL_LOGIN, ip)`.

- [ ] **Step 1: Failing tests** (FakeMailer + fakeDeps mit Turnstile=true, isPwned=false, steuerbarer Uhr):
  - `whitelisted email registers end to end` → Code aus FakeMailer → `register/verify` 201, Cookie gesetzt, `GET me` liefert `householdId: null`.
  - `not whitelisted gets 202 and no mail`; `already registered gets 202 and "alreadyRegistered" mail`; Antwortkörper der drei Fälle identisch (bis auf `flowId`-Wert, gleiche Länge).
  - `register twice with case variant` (`Anna@x.de` dann `anna@x.de`) → zweiter Lauf erzeugt Mail „alreadyRegistered“, kein zweites Konto.
  - `short password → 400 password_too_short`; `pwned → 400 password_pwned`; `isPwned null → accepted`.
  - `turnstile fails → 403 turnstile_failed`, keine Mail, kein Flow.
  - `wrong code 5 times → flow_expired`, auch der richtige Code danach.
  - `code cannot be used twice` (zweites `verify` → 400, nur eine Session in D1).
  - `code expires after 10 minutes`.
  - `login with wrong password and with unknown email both → 401 invalid_credentials`, gleicher Body.
  - `lockout after 5 failures returns same 401; correct password also 401 while locked`.
  - `login/verify sets cookie, session elevated for 10 minutes, sends password_login notice`.
  - `register flowId rejected at login/verify`.
  - `mail quota exceeded still returns 202`; `global limit → 503 mail_unavailable`.
  - `mail failure still returns 202` (FakeMailer wirft → 202, `mail_failed` geloggt ohne Adresse).
  - `logout deletes session and clears cookie`.
  - Kein Test-Log enthält eine E-Mail-Adresse oder einen Code (Spy auf `console.*`, Regex `@` und `\b\d{6}\b`).
- [ ] **Step 2–4:** rot → implementieren → grün. **Step 5:** Commit `feat(auth): whitelist registration, password login with mail code, me and logout`.

---

### Task 8: Passwort vergessen

**Files:** Modify `src/core/auth/routes.ts`; Test `test/core/auth/reset.test.ts`

**Interfaces (Produces):**
| Route | Body | Antwort |
|---|---|---|
| `POST password/forgot` (öffentlich) | `{ email, turnstileToken }` | immer `202`; bei bestehendem Konto Mail mit Link `${APP_ORIGIN}/reset#token=<token>` (Fragment, damit das Token nicht in Server-Logs/Referrer landet) |
| `POST password/reset` (öffentlich) | `{ token, password }` | `204`; Passwort-Regeln wie Registrierung; alle Sessions des Kontos beendet; Login-Sperre aufgehoben; Hinweis-Mail `password_reset`; ungültig/abgelaufen/benutzt → `400 invalid_token` |

- [ ] **Step 1: Failing tests** – `unknown email 202 no mail`; `known email 202 + mail with link`; `reset token single use`; `expires after 30 minutes`; `reset revokes all sessions` (zwei Sessions vorher, beide danach 401); `new password works, old not`; `pwned password rejected`; `token stored only as hash` (Tabelleninhalt ≠ Token).
- [ ] **Step 2–4:** rot → implementieren → grün. **Step 5:** Commit `feat(auth): password reset by single-use mail link`.

---

### Task 9: Passkeys, erhöhte Bestätigung, Geräteübersicht

**Files:** Create `src/core/auth/passkeys.ts`; Modify `routes.ts`; Test `test/core/auth/passkeys.test.ts`, `test/core/auth/devices.test.ts`, Helfer `test/webauthn-authenticator.ts`

**Interfaces (Produces):** WebAuthn über `@simplewebauthn/server`; `rpID = new URL(env.APP_ORIGIN).hostname`, `expectedOrigin = env.APP_ORIGIN`, `userVerification: "required"`, Registrierung mit `residentKey: "required"`, Attestation `"none"`.

| Route | Voraussetzung | Ergebnis |
|---|---|---|
| `POST passkey/login/options` (öffentlich) | – | Optionen ohne `allowCredentials`, Challenge in `webauthn_challenges` (purpose `login`) + `challengeId` |
| `POST passkey/login/verify` (öffentlich) | `{ challengeId, response }` | Session + Cookie, `elevatedUntil` +10 Min, `counter`/`last_used_at` aktualisiert, Login-Sperre aufgehoben; unbekanntes Credential/falsche Origin/benutzte Challenge → `401 invalid_credentials` |
| `POST elevate/start` / `elevate/verify` | Session | Mail-Code (purpose `elevate`) → `elevatedUntil` +10 Min |
| `POST elevate/passkey/options` / `verify` | Session | Assertion mit Credentials des Kontos (purpose `elevate`) → `elevatedUntil` +10 Min |
| `POST passkey/register/options` / `verify` | Session **und** `elevatedUntil > now`, sonst `403 elevation_required` | Passkey gespeichert, `device_label`, Hinweis-Mail `passkey_added` |
| `GET sessions` / `DELETE sessions/:id` | Session | Liste `{ id, deviceLabel, createdAt, lastSeenDay, current }`; Löschen fremder Session des eigenen Kontos → `204` + Hinweis-Mail `device_revoked`; fremdes Konto → 404 |
| `GET passkeys` / `DELETE passkeys/:id` | Session; Löschen nur erhöht | Liste `{ id, deviceLabel, createdAt, lastUsedAt }`; Löschen → `204` + `device_revoked` |

`test/webauthn-authenticator.ts`: Software-Authenticator (ES256 über WebCrypto, Attestation „none“, CBOR-Kodierung von `authData`/`attestationObject`, Flags UP+UV+AT bzw. UP+UV) – erzeugt `RegistrationResponseJSON`/`AuthenticationResponseJSON` aus Server-Optionen. Falls das unverhältnismäßig wird: Builder darf eine kleine, gepflegte CBOR-Bibliothek als devDependency nehmen (exakte Version, im Report begründen); **nicht** `verifyRegistrationResponse` mocken.

- [ ] **Step 1: Failing tests** – `register passkey requires elevation` (nicht erhöht → 403); `full register + login with passkey` (Software-Authenticator) → Cookie, `GET me` 200; `challenge cannot be reused`; `challenge expires after 5 minutes`; `wrong origin rejected`; `unknown credential returns 401` (gleicher Body wie falsches Passwort); `user verification missing rejected` (UV-Flag 0); `elevate via mail code`; `elevate via passkey`; `revoke other session` (deren Requests danach 401) + Mail; `cannot revoke session of another user → 404`; `delete passkey requires elevation`.
- [ ] **Step 2–4:** rot → implementieren → grün. **Step 5:** Commit `feat(auth): passkey registration and login, elevation and device overview`.

---

### Task 10: Aufräum-Cron und Kommandozeilen-Skripte

**Files:** Create `src/core/auth/cleanup.ts`, `scripts/whitelist.mjs`, `scripts/admin.mjs`; Modify `src/worker.ts` (`scheduled`), `package.json` (`"whitelist": "node scripts/whitelist.mjs"`, `"admin": "node scripts/admin.mjs"`); Test `test/core/auth/cleanup.test.ts`, `test/config/cli.test.ts`

**Interfaces (Produces):**
```ts
function cleanupAuth(db: DrizzleD1Database, now: number): Promise<{ deleted: number }>; // abgelaufene auth_flows, webauthn_challenges, password_resets, sessions; auth_limits älter als 2 Tage
```
CLI: `pnpm whitelist add|remove|list [email] [--remote]`, `pnpm admin grant|revoke <email> [--remote]`. Ruft `wrangler d1 execute homebase --local|--remote --command <sql>` über `execFileSync` (kein Shell-String). E-Mail durch `normalizeEmail` + `assertCliSafeEmail` (Task 2), sonst Abbruch mit Exit 1 vor jeder SQL-Erzeugung. `admin grant` für nicht existierendes Konto → Meldung, Exit 1. Ausgabe nennt nie Passwort-Hashes.

- [ ] **Step 1: Failing tests** – `cleanup removes only expired rows` (je ein abgelaufener und ein gültiger Eintrag pro Tabelle); CLI (Node-Projekt): `buildSql("add","anna@x.de")` liefert genau ein Statement mit der E-Mail in einfachen Anführungszeichen; bösartige Eingaben aus Task 2 → wirft, `execFileSync` wird nicht aufgerufen (Spy über injizierten Runner).
- [ ] **Step 2–4:** rot → implementieren → grün. **Step 5:** Manuelle Probe: `pnpm whitelist add <app-adresse> && pnpm whitelist list` (lokal) – Adresse nur im Terminal, nicht im Report.
- [ ] **Step 6:** Commit `feat(auth): daily cleanup cron and whitelist/admin cli`.

---

### Task 11: Client – Anmelde-Seiten, Session-Gate, Sicherheits-Seite

**Files:** Create `src/core/client/auth/{api.ts,strings.ts,Turnstile.tsx,LoginPage.tsx,RegisterPage.tsx,CodePage.tsx,PasskeySetupPage.tsx,ForgotPage.tsx,ResetPage.tsx,SecurityPage.tsx,NoHouseholdPage.tsx,safe-next.ts}`; Modify `src/core/client/router.tsx`, `src/main.tsx`; Test `src/core/client/auth/*.test.tsx`

**Interfaces:**
- Consumes: Routen aus Tasks 7–9 über `apiFetch` (setzt JSON-Content-Type).
- Produces: `safeNext(raw: string | null): string` (nur Pfade, die mit genau einem `/` beginnen, kein `//`, kein `\`, kein Schema; sonst `"/"`). Router: öffentliche Pfade `/login`, `/register`, `/verify`, `/forgot`, `/reset`; alle anderen prüfen `GET /api/auth/me` (TanStack Query, `staleTime` 60 s) im Root-`beforeLoad`; 401 → `redirect({ to: "/login", search: { next } })` genau einmal; angemeldet ohne Haushalt → `/no-household` (außer `/settings/security`, `/passkey-setup`). Passkey-Optionen werden **vor** dem Tippen geladen, `startAuthentication`/`startRegistration` direkt im Klick-Handler (iOS, Spec 4.4). Turnstile-Komponente lädt `https://challenges.cloudflare.com/turnstile/v0/api.js` einmalig, Site-Key aus `GET /api/auth/config`.

- [ ] **Step 1: Failing tests** – `safeNext`: `"/einkauf"` ok; `"//evil.com"`, `"https://evil.com"`, `"/\\evil"`, `"javascript:alert(1)"`, `null` → `"/"`. `redirects to login once on 401` (Mock-Fetch 401 → genau eine Navigation nach `/login?next=…`, keine Schleife). `logged in without household shows NoHousehold`. `passkey cancel shows password option` (`startAuthentication` wirft `NotAllowedError` → Hinweistext + Link „Mit Passwort anmelden“ sichtbar). `code page submits 6 digits only` (Eingabe filtert Nicht-Ziffern). `reset page reads token from fragment and does not call API on load` (A-12). Alle sichtbaren Texte aus `strings.ts`.
- [ ] **Step 2–4:** rot → implementieren → grün. PasskeySetupPage zeigt auf iOS-Safari (nicht standalone) den Hinweis aus Design 4.3 (A-13).
- [ ] **Step 5:** `pnpm lint && pnpm typecheck && pnpm test && pnpm build`. Commit `feat(client): sign-in pages, session gate and security settings`.

---

### Task 12: Durchstich, Register, Doku

**Files:** Modify `docs/superpowers/specs/2026-12-03-security-design.md` (Status-Spalten, neue IDs A-14–A-16, Abweichung 4.5 per-IP-Limit), `README.md` (Whitelist-Befehl, lokale Anmeldung in Chrome, `.env`-Variablen), `docs/superpowers/plans/2026-12-03-fundament-followups.md` (erledigte Punkte abhaken), `graphify-out/*`

- [ ] **Step 1: Durchstich lokal** – Ziel: der komplette Ablauf funktioniert in der **gebauten** App mit angewendeter CSP. Vorgaben: lokale Migrationen anwenden, Test-Adresse (z. B. `demo@example.com`, nicht die App-Adresse) auf die Whitelist, Server so starten, dass `APP_ORIGIN` exakt zur Adresse im Browser passt (Origin-Check) und **ohne** SMTP-Werte (damit der Console-Mailer die Codes ins Terminal schreibt und keine echten Mails rausgehen) – die echte `.env` dabei nicht verändern, sondern eine temporäre Umgebung/Env-Datei im Scratch-Bereich nutzen. Mit Chrome-DevTools-MCP virtuellen Authenticator aktivieren (CTAP2, intern, UV), dann: Registrieren → Code aus dem Terminal → Passkey anlegen → Abmelden → mit Passkey anmelden → Sicherheits-Seite zeigt Session + Passkey → Passwort vergessen → Reset → mit neuem Passwort + Code anmelden. Keine Konsolenfehler, CSP blockiert nichts (Turnstile-Testwidget sichtbar). Screenshots nicht committen.
- [ ] **Step 2:** Register aktualisieren: A-01–A-05, A-07–A-13, S-01–S-05, S-07, B-01, B-03 → „umgesetzt“/„getestet“ je nach Testabdeckung; A-14–A-16 neu; 4.5 Fußnote zur IP-Grenze.
- [ ] **Step 3:** README, Follow-ups abhaken, `graphify update .`, Datenschutz-Grep wie im Fundament (keine Adressen, Pfade, Namen in getrackten Dateien).
- [ ] **Step 4:** `pnpm lint && pnpm typecheck && pnpm check:config && pnpm test && pnpm build` → grün. Commit `docs: update threat register and readme for accounts`.
