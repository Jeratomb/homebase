# Homebase Fundament – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ein lauffähiges, lokal getestetes Projekt-Fundament: Worker mit gesicherter Hono-API, haushaltsgebundenem Datenzugriff, Modul-System (Server + Client), React-App-Hülle, Lint-Grenzen und CI mit Secret-Schutz – ohne Login, ohne Deployment.

**Architecture:** Ein Cloudflare Worker liefert statische Assets (React/Vite) und die API unter `/api/*`. `src/core` stellt App-Fabrik, Middleware, Datenzugriff und App-Hülle bereit; Module unter `src/modules/<id>` melden sich über Manifeste an und bekommen nur einen an den Haushalt der Session gebundenen Datenzugriff. Die Session-Auflösung ist injizierbar: Im Fundament gibt es keine Sessions (alles außer Health → 401), Tests injizieren eine Fake-Session, der Login-Plan liefert später die echte.

**Tech Stack:** TypeScript 6.0.3 (strict), pnpm, Vite 8.4 + `@cloudflare/vite-plugin` 1.70, Wrangler 4.170, Hono 4.13 + `@hono/zod-validator` 0.9, Zod 4.6, Drizzle ORM 0.45 + drizzle-kit 0.31 (D1), React 19.3, TanStack Router 1.170 + Query 5.108, Tailwind CSS 4.3, Vitest 4.1.12 + `@cloudflare/vitest-plugin` 1.10, ESLint 10 + typescript-eslint 8.74, gitleaks.

**Spec:** `docs/superpowers/specs/2026-12-03-tech-stack-design.md` (Abschnitte 4, 7), `docs/superpowers/specs/2026-12-03-security-design.md` (Abschnitte 2, 5, 6). Beide lesen, bevor du anfängst.

## Global Constraints

- 0 € laufende Kosten, keine Zahlungsdaten; kein Cloudflare-Account nötig – **kein Deployment** in diesem Plan.
- Öffentliches Repo: keine Secrets, Tokens, Passwörter, Schlüssel, E-Mail-Adressen oder Wohnorte im Repo. Lokale Werte nur in `.env` (gitignored), Vorlage `.env.example` ohne echte Werte. Kein `.dev.vars` anlegen.
- TypeScript `strict: true`, `noUncheckedIndexedAccess: true` überall.
- Exakte Versionen in `package.json` (kein `^`), `pnpm install --frozen-lockfile` in CI. TypeScript **6.0.3** (typescript-eslint unterstützt `<6.1.0`), Vitest **4.1.12**.
- Import-Alias `@/` → `src/`. Keine relativen Importe über die eigene Modulgrenze hinaus.
- Schichtenregel: Client-Code (`src/core/client`, `src/core/ui`, `src/modules/*/client`) importiert nie `src/core/db`, `src/core/server`, `src/core/storage`, `src/modules/*/schema.ts`, `src/modules/*/server.ts`.
- `src/core` importiert nie aus `src/modules`. Module importieren nie aus anderen Modulen.
- `household_id` kommt ausschließlich aus der Session, nie aus Request-Daten.
- Zeiten: in der DB als Unix-Millisekunden (UTC), Anzeige später in `Europe/Berlin`.
- UI-Texte Deutsch, zentral in `strings.ts`-Dateien, nie direkt im JSX.
- IDs: `crypto.randomUUID()`.
- Commit-Nachrichten auf Englisch, Conventional Commits, mit `Co-Authored-By`-Zeile.

## Review Focus

1. **POST/PATCH mit fremder `householdId` im Body oder in der Query** → wird ignoriert, Datensatz landet im Haushalt der Session (Task 4, Test `ignores householdId from body`).
2. **Schreibender Request ohne `Origin`-Header** (z. B. Skript, alter Client) → 403, Lesen ohne `Origin` → erlaubt (Task 2, Tests `rejects POST without Origin`, `allows GET without Origin`).
3. **Kaputtes JSON / falscher Content-Type** → 400 mit `validation_error`, nie 500 (Task 4, Test `malformed JSON returns 400`).
4. **Unbekannte `/api/*`-Route** → ohne Session 401, mit Session 404 als JSON – niemals die SPA-`index.html` (Task 1 `run_worker_first`, Task 2 Test `unknown api route returns JSON 404`).
5. **Übergroßer Request-Body** (> 100 KB) → 413, bevor validiert oder gespeichert wird (Task 2, Test `rejects body over 100 KB`).

---

## Dateistruktur (Ziel dieses Plans)

```
.env.example                    # APP_ORIGIN=http://localhost:5173
.githooks/pre-commit            # gitleaks protect --staged
.github/workflows/ci.yml
drizzle.config.ts
eslint.config.js
eslint-rules/module-boundaries.js
index.html
migrations/                     # von drizzle-kit erzeugt
public/_headers                 # Security-Header für statische Assets (CSP)
scripts/check-config.mjs        # prüft wrangler.jsonc + _headers
vite.config.ts
vitest.config.ts                # zwei Projekte: worker, client
wrangler.jsonc
src/
  worker.ts                     # Einstieg: createApp(serverModules, resolveSession: () => null)
  main.tsx                      # Client-Einstieg
  core/
    server/
      app.ts                    # createApp
      types.ts                  # AppEnv, Session, ResolveSession, ServerModule
      middleware/{request-id,security-headers,no-store,origin-check,auth,body-limit}.ts
      errors.ts                 # onError-Handler, ApiError
      validate.ts               # jsonBody(), params()
    db/
      schema.ts                 # households
      household-table.ts        # householdTable()
      scoped.ts                 # createScopedDb()
      client.ts                 # getDb(d1)
    log.ts                      # Logger mit Feld-Whitelist
    storage/types.ts            # FileStorage-Interface (nur Typ)
    notifications/types.ts      # Notifier-Interface (nur Typ)
    client/
      api.ts                    # apiClient(), ApiError, queryRetry()
      query.ts                  # QueryClient-Fabrik
      router.tsx                # createAppRouter(modules)
      AppShell.tsx, BottomNav.tsx
      strings.ts
      types.ts                  # ClientModule
    ui/
      tokens.css                # Design-Tokens (CSS-Variablen) + Tailwind-Import
      PageContainer.tsx, EmptyState.tsx
  modules/
    index.server.ts             # export const serverModules: ServerModule[] = []
    index.client.ts             # export const clientModules: ClientModule[] = []
test/
  setup.worker.ts               # D1-Migrationen anwenden
  helpers.ts                    # testApp(), seedHousehold(), req()
  fixtures/notes-module/        # Test-Modul, existiert nur in Tests
  fixtures/migrations/0001_test_notes.sql
```

---

### Task 1: Projekt-Gerüst mit Health-Route

**Files:**
- Create: `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, `tsconfig.worker.json`, `tsconfig.client.json`, `vite.config.ts`, `vitest.config.ts`, `wrangler.jsonc`, `index.html`, `.env.example`, `src/worker.ts`, `src/main.tsx`, `src/core/server/app.ts` (Minimalversion), `test/setup.worker.ts`
- Test: `test/core/health.test.ts`

**Interfaces:**
- Produces: `createApp(): Hono` (wird in Task 2 erweitert), Scripts `pnpm dev`, `pnpm build`, `pnpm test`, `pnpm typecheck`, `pnpm lint` (Lint-Konfiguration folgt in Task 5, Script darf bis dahin `eslint .` mit leerer Konfiguration sein).

- [ ] **Step 1: Pakete installieren** – genau diese Versionen als `dependencies`: `hono@4.13.23 @hono/zod-validator@0.9.1 zod@4.6.7 drizzle-orm@0.45.4 react@19.3.1 react-dom@19.3.1 @tanstack/react-router@1.170.46 @tanstack/react-query@5.108.4`; `devDependencies`: `typescript@6.0.3 vite@8.4.1 @vitejs/plugin-react @cloudflare/vite-plugin@1.70.2 wrangler@4.170.0 drizzle-kit@0.31.11 vitest@4.1.12 @cloudflare/vitest-plugin@1.10.2 tailwindcss@4.3.5 @tailwindcss/vite @types/react @types/react-dom jsdom @testing-library/react @testing-library/jest-dom eslint@10.16.0 typescript-eslint@8.74.0 eslint-plugin-react-hooks @cloudflare/workers-types` (ohne feste Vorgabe: aktuelle, zueinander kompatible Version, dann exakt pinnen). `"packageManager"` auf die installierte pnpm-Version, `"engines": { "node": ">=24" }`.

- [ ] **Step 2: `wrangler.jsonc` anlegen** mit: `name: "homebase"`, `main: "src/worker.ts"`, `compatibility_date: "2026-12-01"`, `workers_dev: true`, **`preview_urls: false`** (Register L-10), `assets: { not_found_handling: "single-page-application", run_worker_first: ["/api/*"] }`, `d1_databases: [{ binding: "DB", database_name: "homebase", database_id: "00000000-0000-0000-0000-000000000000", migrations_dir: "migrations" }]`, `vars: { APP_ORIGIN: "http://localhost:5173" }`. Kommentar über `database_id`: Platzhalter bis zum Deploy-Plan.

- [ ] **Step 3: Failing test schreiben** – `test/core/health.test.ts` nutzt `SELF.fetch` bzw. `exports.default.fetch` aus `cloudflare:test` (laut Doku des `@cloudflare/vitest-plugin`, https://developers.cloudflare.com/workers/testing/vitest-integration/):

```ts
it("GET /api/health returns ok", async () => {
  const res = await SELF.fetch("http://localhost/api/health");
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ status: "ok" });
});
```

- [ ] **Step 4: `vitest.config.ts`** mit zwei Projekten: `worker` (Cloudflare-Plugin, Wrangler-Konfiguration `./wrangler.jsonc`, Setup `test/setup.worker.ts`, `include: ["test/**/*.test.ts"]`) und `client` (`environment: "jsdom"`, `include: ["src/**/*.test.tsx", "test/client/**/*.test.tsx"]`). `test/setup.worker.ts` wendet Migrationen an: Migrationen aus `migrations/` **und** `test/fixtures/migrations/` werden in der Config mit `readD1Migrations` gelesen, als Binding `TEST_MIGRATIONS` übergeben und im Setup mit `applyD1Migrations(env.DB, env.TEST_MIGRATIONS)` angewendet. Bis Task 3 dürfen beide Ordner leer sein (je eine `.gitkeep`).

- [ ] **Step 5: Test laufen lassen** – `pnpm test --project worker` → FAIL (404 oder Modul fehlt).

- [ ] **Step 6: Minimal implementieren** – `src/core/server/app.ts`: `createApp()` gibt eine `Hono`-App mit `basePath("/api")` und `GET /health → { status: "ok" }` zurück. `src/worker.ts`: `export default { fetch: createApp().fetch } satisfies ExportedHandler<Env>`. `vite.config.ts`: Plugins `react()`, `tailwindcss()`, `cloudflare()`; Alias `@` → `/src`. `src/main.tsx` rendert vorerst `<p>Homebase</p>`.

- [ ] **Step 7: Tests + Build** – `pnpm test --project worker` → PASS; `pnpm build` → erzeugt Client- und Worker-Bundle ohne Fehler; `pnpm typecheck` → keine Fehler.

- [ ] **Step 8: Manuelle Probe** – `pnpm dev`, dann `curl -s localhost:5173/api/health` → `{"status":"ok"}`; `curl -s localhost:5173/irgendwas` → HTML der SPA.

- [ ] **Step 9: Commit** – `chore: scaffold worker, vite, vitest and wrangler config`

---

### Task 2: Gesicherte App-Fabrik (Middleware, Default-Deny)

**Files:**
- Create: `src/core/server/types.ts`, `src/core/server/errors.ts`, `src/core/server/middleware/{request-id,security-headers,no-store,origin-check,auth,body-limit}.ts`
- Modify: `src/core/server/app.ts`, `src/worker.ts`
- Test: `test/core/app-security.test.ts`, `test/helpers.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  ```ts
  type Session = { userId: string; householdId: string; role: "founder" | "member"; isSystemAdmin: boolean };
  type ResolveSession = (c: Context<AppEnv>) => Promise<Session | null>;
  type PublicRoute = { method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; path: string }; // Pfad ohne /api
  type AppEnv = { Bindings: Env; Variables: { requestId: string; session: Session; db: ScopedDb } };
  type ServerModule = { id: string; routes: Hono<AppEnv> }; // gemountet unter /api/<id>
  function createApp(opts: { modules: ServerModule[]; resolveSession: ResolveSession; publicRoutes?: PublicRoute[] }): Hono<AppEnv>;
  class ApiError extends Error { constructor(status: 400|401|403|404|409|413|429, code: string) }
  // test/helpers.ts
  function testApp(opts?: { session?: Session | null; modules?: ServerModule[] }): Hono<AppEnv>;
  function req(app: Hono<AppEnv>, method: string, path: string, init?: { body?: unknown; origin?: string | null }): Promise<Response>;
  ```
  `ScopedDb` kommt aus Task 3; bis dahin ist `db` in `Variables` als `unknown` typisiert und wird in Task 3 ersetzt. `req()` setzt standardmäßig `Origin: http://localhost:5173` und `Content-Type: application/json`; `origin: null` lässt den Header weg.

- [ ] **Step 1: Failing tests schreiben** (`test/core/app-security.test.ts`), alle über `testApp()` (ohne Session, sofern nicht angegeben):
  - `health is public` → `GET /api/health` = 200.
  - `protected by default` → `GET /api/anything` ohne Session = 401, Body `{ error: "unauthorized" }`.
  - `unknown api route returns JSON 404` → mit Session, `GET /api/nope` = 404, `Content-Type` beginnt mit `application/json`, Body `{ error: "not_found" }`.
  - `rejects POST without Origin` → mit Session, `POST /api/health` mit `origin: null` = 403 `{ error: "forbidden_origin" }`.
  - `rejects POST with foreign Origin` → `origin: "https://evil.example"` = 403.
  - `allows GET without Origin` → `GET /api/health` mit `origin: null` = 200.
  - `rejects body over 100 KB` → mit Session, `POST /api/anything` mit 101 KB String-Body = 413 `{ error: "payload_too_large" }`.
  - `sets security headers` → jede Antwort hat `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `X-Frame-Options: DENY`, `Content-Security-Policy` enthält `default-src 'none'` und `frame-ancestors 'none'`.
  - `api responses are not cached` → `Cache-Control: no-store` auf `/api/health` und auf 401-Antworten.
  - `request id header` → jede Antwort hat `X-Request-Id` (UUID-Format).
  - `masks internal errors` → Modul, dessen Route `throw new Error("secret detail")` wirft: Antwort 500, Body `{ error: "internal_error", requestId: <X-Request-Id> }`, Body enthält **nicht** `secret detail`.
  - `ApiError maps to status` → Route wirft `new ApiError(409, "conflict")` → 409 `{ error: "conflict" }`.

- [ ] **Step 2: Laufen lassen** – `pnpm test --project worker test/core/app-security.test.ts` → FAIL.

- [ ] **Step 3: Implementieren.** Reihenfolge der Middleware in `createApp` (unter `/api`): `requestId` → `securityHeaders` → `noStore` → `bodyLimit(100 * 1024)` → `originCheck` → `auth` → Health-Route → Module (`app.route("/" + m.id, m.routes)`) → `notFound` (JSON 404) ; `app.onError` aus `errors.ts`.
  - `securityHeaders`: Hono `secureHeaders` mit den Werten aus Step 1; CSP für API-Antworten `default-src 'none'; frame-ancestors 'none'`.
  - `originCheck`: Für `POST|PUT|PATCH|DELETE` muss `Origin` exakt `c.env.APP_ORIGIN` entsprechen (String-Gleichheit, kein Präfix-Vergleich – Register S-02, S-06).
  - `auth`: Ist die Route (Methode + Pfad) in `publicRoutes` ∪ `{GET /health}` → durchlassen. Sonst `resolveSession(c)`; `null` → 401. Sonst `c.set("session", s)`. **Default ist geschützt**, öffentliche Routen sind die Ausnahme.
  - `errors.ts`: `ApiError` → `{ error: code }` mit Status; `ZodError`/Validierungsfehler → 400 (Task 4 nutzt das); alles andere → 500 `{ error: "internal_error", requestId }`, Fehler intern über `log()` aus Task 7 – bis dahin `console.error` nur mit `requestId` und `err.name`.
  - `src/worker.ts`: `createApp({ modules: serverModules, resolveSession: async () => null })`.

- [ ] **Step 4: Laufen lassen** → PASS.

- [ ] **Step 5: Route-Abdeckungstest (Register I-03)** – `test/core/route-coverage.test.ts`: `it("every non-public route rejects requests without session")` – baut `testApp({ session: null, modules: [notesModule] })` (sobald Task 4 existiert; bis dahin mit einem Inline-Testmodul mit zwei Routen), iteriert `app.routes`, filtert Middleware-Einträge (`method === "ALL"`) und öffentliche Routen heraus, ersetzt `:param` durch eine UUID und erwartet für jede Route 401. → PASS.

- [ ] **Step 6: Commit** – `feat(core): secure app factory with default-deny auth and security headers`

---

### Task 3: Datenbank-Fundament und haushaltsgebundener Zugriff

**Files:**
- Create: `drizzle.config.ts`, `src/core/db/schema.ts`, `src/core/db/household-table.ts`, `src/core/db/scoped.ts`, `src/core/db/client.ts`, `migrations/0000_*.sql` (generiert)
- Modify: `src/core/server/types.ts` (`db: ScopedDb`), `src/core/server/middleware/auth.ts` (setzt `db` nach erfolgreicher Auth), `test/helpers.ts`
- Test: `test/core/scoped-db.test.ts`

**Interfaces:**
- Consumes: `AppEnv`, `Session` (Task 2).
- Produces:
  ```ts
  // schema.ts
  const households: SQLiteTable; // id text PK, name text not null, createdAt integer (ms) not null
  // household-table.ts – jede fachliche Tabelle wird hiermit definiert
  function householdTable<TName extends string, TCols extends Record<string, SQLiteColumnBuilder>>(name: TName, columns: TCols): HouseholdTable;
  //   fügt hinzu: id (text PK, $defaultFn randomUUID), householdId (text not null, FK households.id ON DELETE CASCADE, Index), createdAt (integer ms, $defaultFn Date.now)
  // scoped.ts
  interface ScopedDb {
    readonly householdId: string;
    findMany<T extends HouseholdTable>(table: T, where?: SQL): Promise<T["$inferSelect"][]>;
    findById<T extends HouseholdTable>(table: T, id: string): Promise<T["$inferSelect"] | undefined>;
    insert<T extends HouseholdTable>(table: T, values: Omit<T["$inferInsert"], "id" | "householdId" | "createdAt">): Promise<T["$inferSelect"]>;
    update<T extends HouseholdTable>(table: T, id: string, values: Partial<Omit<T["$inferInsert"], "id" | "householdId" | "createdAt">>): Promise<T["$inferSelect"] | undefined>;
    remove<T extends HouseholdTable>(table: T, id: string): Promise<boolean>;
  }
  function createScopedDb(d1: D1Database, householdId: string): ScopedDb;
  function getDb(d1: D1Database): DrizzleD1Database; // nur für core, nie für Module
  // test/helpers.ts
  function seedHousehold(name?: string): Promise<string>; // gibt householdId zurück
  ```

- [ ] **Step 1: Failing tests** (`test/core/scoped-db.test.ts`, mit einer Test-Tabelle `test_notes` aus `test/fixtures/migrations/0001_test_notes.sql` und ihrer Drizzle-Definition in `test/fixtures/notes-module/schema.ts` via `householdTable("test_notes", { text: text("text").notNull() })`):
  - `insert sets householdId from scope` → `createScopedDb(env.DB, A).insert(notes, { text: "x" })` → Ergebnis `householdId === A`, `id` ist UUID.
  - `insert ignores householdId passed at runtime` → `insert(notes, { text: "x", householdId: B } as any)` → gespeicherte Zeile hat `householdId === A`.
  - `findMany only returns own household` → je 2 Zeilen in A und B; Scope A liefert genau 2, alle `householdId === A`.
  - `findMany combines extra filter with household filter` → `findMany(notes, eq(notes.text, "b-only"))` in Scope A liefert `[]`, auch wenn B eine Zeile `"b-only"` hat.
  - `findById of other household returns undefined`.
  - `update of other household returns undefined and changes nothing`.
  - `update cannot move a row to another household` → `update(notes, id, { householdId: B } as any)` → Zeile bleibt in A.
  - `remove of other household returns false and keeps row`.
  - `deleting a household cascades` → Haushalt löschen (über `getDb`) entfernt seine `test_notes`-Zeilen.

- [ ] **Step 2: Laufen lassen** → FAIL.

- [ ] **Step 3: Implementieren.** `scoped.ts`: jede Abfrage verknüpft `eq(table.householdId, householdId)` per `and()` mit dem optionalen `where`; `insert`/`update` entfernen zur Laufzeit die Schlüssel `id`, `householdId`, `createdAt` aus `values`, bevor geschrieben wird (Verteidigung in der Tiefe zu Register I-02). `client.ts`: `drizzle(d1)`. `drizzle.config.ts`: `dialect: "sqlite"`, `schema: ["./src/core/db/schema.ts", "./src/modules/*/schema.ts"]`, `out: "./migrations"`. Migration für `households` mit `pnpm drizzle-kit generate` erzeugen (Script `db:generate`). D1-Foreign-Keys: in der Testmigration und per `PRAGMA foreign_keys = ON` sicherstellen, dass ON DELETE CASCADE greift (D1 erzwingt Foreign Keys standardmäßig – im Test prüfen, nicht annehmen).
  `auth.ts`: nach erfolgreicher Session-Auflösung `c.set("db", createScopedDb(c.env.DB, session.householdId))`.

- [ ] **Step 4: Laufen lassen** → PASS. Außerdem `pnpm test` gesamt grün.

- [ ] **Step 5: Commit** – `feat(core): household-scoped data access with drizzle on d1`

---

### Task 4: Server-Modul-System mit Test-Modul (Isolation, Validierung)

**Files:**
- Create: `src/core/server/validate.ts`, `src/modules/index.server.ts`, `test/fixtures/notes-module/{schema,contracts,server}.ts`
- Test: `test/core/module-system.test.ts`

**Interfaces:**
- Consumes: `ServerModule`, `createApp`, `ScopedDb`, `householdTable`, `testApp`, `seedHousehold`, `req`.
- Produces:
  ```ts
  function jsonBody<S extends z.ZodType>(schema: S): MiddlewareHandler; // @hono/zod-validator "json"; Fehler → 400 { error: "validation_error", fields: string[] }
  function idParam(): MiddlewareHandler; // :id muss UUID sein, sonst 404 { error: "not_found" }
  const serverModules: ServerModule[]; // in src/modules/index.server.ts, vorerst []
  const notesModule: ServerModule; // id "notes", nur in test/fixtures
  ```
  Test-Modul-Routen (Muster für alle späteren Module): `GET /` → Liste, `POST /` (`{ text: string 1–500 }`) → 201 + Zeile, `GET /:id`, `PATCH /:id` (`{ text? }`), `DELETE /:id` → 204. Fremde oder fehlende ID → 404 `{ error: "not_found" }`. Module nutzen ausschließlich `c.get("db")` und `c.get("session")`.

- [ ] **Step 1: Failing tests** (`test/core/module-system.test.ts`), Haushalte A und B per `seedHousehold`, Sessions `sA`/`sB`:
  - `module is mounted under /api/<id>` → `POST /api/notes` mit `sA` → 201.
  - `household isolation (H-01)` → Notiz von A anlegen; mit `sB`: `GET /api/notes/<id>` 404, `PATCH` 404, `DELETE` 404, `GET /api/notes` enthält sie nicht; mit `sA` ist sie unverändert vorhanden.
  - `ignores householdId from body` → `POST /api/notes` mit `sA`, Body `{ text: "x", householdId: B }` → 201, Zeile hat `householdId === A`.
  - `ignores householdId from query` → `GET /api/notes?householdId=<B>` mit `sA` → nur A-Notizen.
  - `unknown fields are discarded` → Body `{ text: "x", role: "founder" }` → 201, Antwort enthält kein `role`.
  - `validation error returns 400 with field names` → `{ text: "" }` → 400 `{ error: "validation_error", fields: ["text"] }`.
  - `malformed JSON returns 400` → roher Body `"{nope"` → 400 `{ error: "validation_error" … }`.
  - `non-uuid id returns 404` → `GET /api/notes/123` → 404.
  - Route-Abdeckungstest aus Task 2 Step 5 auf `notesModule` umstellen.

- [ ] **Step 2: Laufen lassen** → FAIL.

- [ ] **Step 3: Implementieren** – `validate.ts` und Test-Modul. `jsonBody` nutzt `zValidator("json", schema, hook)`; der Hook wirft `ApiError`-artig 400 mit den Pfaden der fehlerhaften Felder (nur Feldnamen, keine Werte). Zod-Objekte im Standardmodus (unbekannte Felder werden entfernt).

- [ ] **Step 4: Laufen lassen** → PASS; `pnpm test` gesamt grün.

- [ ] **Step 5: Commit** – `feat(core): server module registry with validation helpers and isolation tests`

---

### Task 5: Lint-Grenzen und Sicherheits-Lint-Regeln

**Files:**
- Create: `eslint.config.js`, `eslint-rules/module-boundaries.js`
- Test: `test/lint/module-boundaries.test.ts`, `test/lint/restricted-syntax.test.ts`

**Interfaces:**
- Produces: ESLint-Regel `local/module-boundaries` (Dateipfad des importierenden Moduls + aufgelöster Importpfad, Alias `@/` → `src/`, relative Pfade relativ zur Datei aufgelöst). Fehler-IDs:
  - `clientImportsServer` – Datei unter `src/core/client/**`, `src/core/ui/**`, `src/modules/*/client/**` importiert `src/core/db/**`, `src/core/server/**`, `src/core/storage/**`, `src/modules/*/schema.ts` oder `src/modules/*/server.ts`.
  - `coreImportsModule` – Datei unter `src/core/**` importiert `src/modules/**`.
  - `crossModuleImport` – Datei unter `src/modules/<a>/**` importiert `src/modules/<b>/**` mit `a ≠ b`. Ausnahme: `src/modules/index.server.ts` und `src/modules/index.client.ts` dürfen alle Module importieren.
  - `moduleImportsRawDb` – Datei unter `src/modules/**` importiert `src/core/db/client.ts` oder `drizzle-orm/d1`.

- [ ] **Step 1: Failing tests** – `module-boundaries.test.ts` mit ESLints `RuleTester`: je ein `valid`- und ein `invalid`-Fall pro Fehler-ID, inklusive Alias- **und** relativer Schreibweise (z. B. `src/modules/shopping/client/List.tsx` importiert `"../schema"` → `clientImportsServer`; `src/modules/shopping/server.ts` importiert `"@/modules/wishlist/contracts"` → `crossModuleImport`; `src/modules/shopping/client/List.tsx` importiert `"../contracts"` → valid).
  `restricted-syntax.test.ts` nutzt `new ESLint({ overrideConfigFile: "eslint.config.js" }).lintText(code, { filePath })`:
  - `sql.raw is forbidden` → `` sql.raw(`x`) `` in `src/modules/x/server.ts` → genau 1 Fehler mit Nachricht, die `sql.raw` erwähnt.
  - `dangerouslySetInnerHTML is forbidden` → `<div dangerouslySetInnerHTML={{__html: s}} />` in `src/core/ui/X.tsx` → 1 Fehler.

- [ ] **Step 2: Laufen lassen** → FAIL.

- [ ] **Step 3: Implementieren** – Regel in `eslint-rules/module-boundaries.js`; `eslint.config.js` mit typescript-eslint (strict, type-checked), react-hooks, Plugin `local` mit der Regel als `error`, `no-restricted-syntax` für die beiden Selektoren (`MemberExpression[object.name='sql'][property.name='raw']`, `JSXAttribute[name.name='dangerouslySetInnerHTML']`) mit Verweis auf Register I-01 bzw. F-01 in der Meldung. `test/**` und `eslint-rules/**` ausgenommen von `module-boundaries`.

- [ ] **Step 4: Laufen lassen** → Tests PASS; `pnpm lint` über das ganze Repo → 0 Fehler.

- [ ] **Step 5: Commit** – `feat(lint): enforce layer and module boundaries, forbid sql.raw and raw html`

---

### Task 6: Client-Hülle mit Modul-Registry, Navigation und API-Client

**Files:**
- Create: `src/core/client/{types,api,query,router,strings}.ts(x)`, `src/core/client/{AppShell,BottomNav}.tsx`, `src/core/ui/{tokens.css,PageContainer.tsx,EmptyState.tsx}`, `src/modules/index.client.ts`
- Modify: `src/main.tsx`, `index.html`
- Test: `src/core/client/BottomNav.test.tsx`, `src/core/client/api.test.ts`

**Interfaces:**
- Produces:
  ```ts
  type ClientModule = { id: string; label: string; icon: ComponentType<{ className?: string }>; path: `/${string}`; navOrder: number; component: ComponentType };
  const clientModules: ClientModule[]; // src/modules/index.client.ts, vorerst []
  function createAppRouter(modules: ClientModule[]): Router; // Root-Route = AppShell, je Modul eine Kind-Route unter module.path; "/" leitet auf das Modul mit kleinstem navOrder um, ohne Module zeigt "/" EmptyState mit strings.noModules
  function BottomNav(props: { modules: ClientModule[] }): JSX.Element; // sortiert nach navOrder, aktiver Eintrag mit aria-current="page"
  class ApiError extends Error { status: number; code: string; retryAfterMs: number | null }
  function apiFetch(path: string, init?: RequestInit): Promise<Response>; // credentials "same-origin", wirft ApiError bei !ok, liest { error } und Retry-After (Sekunden)
  function queryRetry(failureCount: number, error: unknown): boolean; // für TanStack Query
  function queryRetryDelay(failureCount: number, error: unknown): number;
  function createQueryClient(): QueryClient; // nutzt queryRetry/queryRetryDelay, refetchOnWindowFocus: true
  ```
  Typisierte Modul-Clients entstehen später pro Modul über Hono `hc<typeof routes>("/api/<id>", { fetch: apiFetch })`.

- [ ] **Step 1: Failing tests**
  - `BottomNav.test.tsx`: `renders modules sorted by navOrder` (Eingabe navOrder 3,1,2 → Linktexte in Reihenfolge 1,2,3); `marks the active module` (aktuelle Route = Pfad von Modul 2 → genau dieser Link hat `aria-current="page"`); `shows nothing but the container when no modules`.
  - `api.test.ts` (Selbstschutz, Register 6.10):
    - `queryRetry`: `ApiError(429)` → true bei failureCount 0–2, false ab 3; `ApiError(400|401|403|404)` → false; `ApiError(500)` → true bis failureCount 2; `TypeError` (Netzwerk) → true bis 2.
    - `queryRetryDelay`: `ApiError(429, retryAfterMs: 30000)` → 30000; sonst exponentiell `min(1000 * 2 ** failureCount, 30000)` plus Jitter 0–250 ms (Test prüft Bereich).
    - `apiFetch throws ApiError with code and retryAfter` → gemockter `fetch` gibt 429, `Retry-After: 12`, Body `{ error: "rate_limited" }` → `ApiError { status: 429, code: "rate_limited", retryAfterMs: 12000 }`.

- [ ] **Step 2: Laufen lassen** – `pnpm test --project client` → FAIL.

- [ ] **Step 3: Implementieren.**
  - `tokens.css`: `@import "tailwindcss";` und `@theme` mit semantischen Tokens als CSS-Variablen: Farben `--color-bg`, `--color-surface`, `--color-text`, `--color-text-muted`, `--color-primary`, `--color-primary-contrast`, `--color-border`, `--color-danger`; Radien `--radius-sm|md|lg`; Abstände über Tailwind-Standard. Dark Mode über `@media (prefers-color-scheme: dark)` mit überschriebenen Variablen. Konkrete Farbwerte: neutrale Platzhalter (das Design-System-Konzept legt sie später fest).
  - `PageContainer` (max. Breite, Innenabstand, Safe-Area-Insets `env(safe-area-inset-*)`), `EmptyState` (Titel + Text). Keine Roh-Farben in Komponenten, nur Token-Klassen.
  - `AppShell`: Inhalt (`<Outlet/>`) + fest unten `BottomNav`, Safe-Area unten berücksichtigt.
  - `strings.ts`: `export const strings = { appName: "Homebase", noModules: "Noch keine Bereiche aktiviert.", nav: "Hauptnavigation" } as const`.
  - `index.html`: `lang="de"`, Viewport mit `viewport-fit=cover`, `<title>Homebase</title>`, keine Inline-Skripte.

- [ ] **Step 4: Laufen lassen** → PASS; `pnpm build` und `pnpm lint` grün.

- [ ] **Step 5: Manuelle Probe** – `pnpm dev`, im Browser `localhost:5173`: EmptyState-Text sichtbar, keine Konsolenfehler.

- [ ] **Step 6: Commit** – `feat(client): app shell with module registry, bottom nav and resilient api client`

---

### Task 7: Logger und Core-Schnittstellen (Dateien, Benachrichtigungen)

**Files:**
- Create: `src/core/log.ts`, `src/core/storage/types.ts`, `src/core/notifications/types.ts`
- Modify: `src/core/server/errors.ts` (nutzt `log`)
- Test: `test/core/log.test.ts`

**Interfaces:**
- Produces:
  ```ts
  type LogFields = { requestId?: string; route?: string; method?: string; status?: number; durationMs?: number; errorName?: string; module?: string; event?: string };
  function log(level: "info" | "warn" | "error", event: string, fields?: LogFields): void; // JSON-Zeile auf console.*
  interface FileStorage { put(householdId: string, data: ArrayBuffer, contentType: "image/jpeg" | "image/png" | "image/webp"): Promise<{ fileId: string }>; get(householdId: string, fileId: string): Promise<{ data: ArrayBuffer; contentType: string } | null>; remove(householdId: string, fileId: string): Promise<boolean> }
  interface Notifier { schedule(input: { householdId: string; userIds: string[]; at: number; title: string; body: string; url: `/${string}` }): Promise<{ reminderId: string }>; cancel(householdId: string, reminderId: string): Promise<void> }
  ```

- [ ] **Step 1: Failing tests** (`log.test.ts`): `drops fields not on the whitelist` → `log("info", "x", { requestId: "r", email: "a@b.c", body: "…" } as any)` → ausgegebene JSON-Zeile hat `requestId`, aber weder `email` noch `body`; `never logs values longer than 200 chars` (gekürzt mit `…`); `output is single-line JSON with level, event, ts`.

- [ ] **Step 2: Laufen lassen** → FAIL.

- [ ] **Step 3: Implementieren**; `errors.ts` loggt 500er mit `log("error", "unhandled_error", { requestId, route, method, errorName })`. Die Interfaces sind nur Typen (keine Implementierung – kommt mit den jeweiligen Konzepten, Spec Tech-Stack §7).

- [ ] **Step 4: Laufen lassen** → PASS; gesamte Suite grün.

- [ ] **Step 5: Commit** – `feat(core): whitelisted logger and storage/notification interfaces`

---

### Task 8: Secret-Schutz, Konfigurationsprüfung und CI

**Files:**
- Create: `.githooks/pre-commit`, `scripts/check-config.mjs`, `public/_headers`, `.github/workflows/ci.yml`, `.gitleaks.toml`
- Modify: `package.json` (Scripts `prepare`, `check:config`)
- Test: `test/config/check-config.test.ts`

**Interfaces:**
- Produces: `pnpm check:config` (Exit 0/1), Pre-Commit-Hook, CI-Workflow.

- [ ] **Step 1: gitleaks lokal installieren** – aktuelles Release-Binary von https://github.com/gitleaks/gitleaks/releases für linux_x64 nach `~/.local/bin/gitleaks` (kein sudo). Prüfen: `gitleaks version`.

- [ ] **Step 2: Hook anlegen** – `.githooks/pre-commit` (ausführbar): bricht mit verständlicher deutscher Meldung ab, wenn `gitleaks` fehlt; sonst `gitleaks git --staged --redact --config .gitleaks.toml` (bzw. `protect --staged` je nach installierter Version – `gitleaks --help` prüfen). `package.json`: `"prepare": "git config core.hooksPath .githooks"`. `.gitleaks.toml`: Standardregeln erweitern (`[extend] useDefault = true`) und `.env.example` sowie `test/fixtures/**` **nicht** pauschal ausnehmen.

- [ ] **Step 3: Hook verifizieren** – Datei `tmp-leak.txt` mit `GITHUB_PAT=ghp_` + 36 zufällige alphanumerische Zeichen stagen, `git commit -m test` → Commit wird blockiert. Datei entfernen, `git reset`.

- [ ] **Step 4: Failing test** (`test/config/check-config.test.ts`, Projekt `worker` oder eigenes Node-Projekt): `scripts/check-config.mjs` exportiert `checkConfig({ wranglerText, headersText, gitignoreText }): string[]` (Liste von Fehlern):
  - gültige Eingaben → `[]`.
  - `preview_urls` fehlt oder `true` → Fehler enthält `preview_urls`.
  - `run_worker_first` enthält nicht `/api/*` → Fehler.
  - `_headers` ohne `Content-Security-Policy` oder ohne `frame-ancestors 'none'` für `/*` → Fehler.
  - `.gitignore` ohne Zeile `.env` → Fehler.
  Beim Aufruf als Skript liest es `wrangler.jsonc` (JSONC: Kommentare entfernen), `public/_headers`, `.gitignore` und beendet sich mit Exit 1 + Fehlerliste.

- [ ] **Step 5: Laufen lassen** → FAIL.

- [ ] **Step 6: Implementieren** – `checkConfig` und `public/_headers`:
  ```
  /*
    Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
    X-Content-Type-Options: nosniff
    Referrer-Policy: no-referrer
    X-Frame-Options: DENY
    Strict-Transport-Security: max-age=31536000; includeSubDomains
    Permissions-Policy: camera=(), microphone=(), geolocation=(self)
  ```
  (`style-src 'unsafe-inline'` nötig für Inline-Styles von UI-Bibliotheken; Skripte bleiben strikt.)

- [ ] **Step 7: Laufen lassen** → PASS; `pnpm check:config` → Exit 0.

- [ ] **Step 8: CI-Workflow** – `.github/workflows/ci.yml`, Trigger `push` und `pull_request` auf `main`, `permissions: contents: read`, Jobs:
  - `checks`: Checkout, pnpm-Setup, Node 24, `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm check:config`, `pnpm test`, `pnpm build`.
  - `secrets`: Checkout mit `fetch-depth: 0`, `gitleaks/gitleaks-action` (für persönliche Repos ohne Lizenzschlüssel) mit `GITHUB_TOKEN`.
  Alle Actions auf den **vollen Commit-SHA** ihres aktuellen Releases pinnen, Version als Kommentar daneben (Register L-02). Kein Deploy-Job.

- [ ] **Step 9: Commit + Push, CI prüfen** – `ci: add secret scanning hook, config checks and ci workflow`; nach dem Push `gh run watch` → beide Jobs grün.

---

### Task 9: README, graphify-Update, Abschluss

**Files:**
- Create: `README.md`
- Modify: `graphify-out/*`

- [ ] **Step 1: README** (Deutsch, kurz): Was Homebase ist (1 Absatz), Voraussetzungen (Node 24, pnpm, gitleaks), Setup (`pnpm install`, `cp .env.example .env`, `pnpm dev`), Befehle (`dev`, `test`, `lint`, `typecheck`, `check:config`, `db:generate`), Hinweis „Secrets nur in `.env`“, Links auf die drei Specs und diesen Plan. Keine persönlichen Daten.

- [ ] **Step 2: Gesamtprüfung** – `pnpm lint && pnpm typecheck && pnpm check:config && pnpm test && pnpm build` → alles grün.

- [ ] **Step 3: graphify aktualisieren** – `graphify update .` (nur AST, keine LLM-Kosten), anschließend `git status` prüfen: in `graphify-out/` keine lokalen Pfade (`grep -r "/home/" graphify-out --include=*.json --include=*.md --include=*.html` → keine Treffer).

- [ ] **Step 4: Commit + Push** – `docs: add readme and refresh project graph`; CI grün.

---

## Danach: weitere Pläne (je ein eigener Plan, Reihenfolge)

1. **Login & Haushalte** – users, sessions, Passkeys, Mail-Codes (Gmail-API), Whitelist-Skript, Haushalt anlegen, Einladungen, echte `resolveSession`, Rate-Limits und gestufte Abwehr (Sicherheitskonzept 4, 6.1–6.3, 6.10).
2. **Design-System** – braucht vorher ein eigenes kurzes Konzept (Farben, Typografie, Komponenten).
3. **SensoryFusion I** – Einrichtung (Adresse, Läden via OSM, Rhythmus), Einkaufsliste, Pop-up nach dem Einkauf, Kaufhistorie.
4. **SensoryFusion II** – Artikel-Rhythmus, Fragerunde, Push (PWA-Manifest, Service Worker, VAPID, Cron).
5. **Karte & Ausgaben**.
6. **Deploy** – Cloudflare-Konto, Preview-/Produktionsumgebung, Migrations-Freigabe, Backups.
