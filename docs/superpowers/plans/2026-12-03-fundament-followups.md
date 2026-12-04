# Fundament – offene Punkte für spätere Pläne

Ergebnis der Abschlussprüfung des Fundament-Branches. Jeder Punkt gehört in den genannten Plan.

## Plan „Login & Haushalte“

- [ ] Öffentliche Routen (Login, Registrierung, Einladung annehmen) brauchen einen eigenen Env-Typ: `session`/`db` sind dort nicht gesetzt, `AppEnv` behauptet das Gegenteil. (Teilweise: Auth-Routen nutzen rohes `drizzle(c.env.DB)`; Typ bleibt offen, siehe unten.)
- [ ] `publicRoutes` kennt nur exakte Pfade. Einladungs-Token daher im Body/Query übertragen oder Muster-Unterstützung ergänzen (fail-closed bleibt).
- [x] Server-`ApiError` kann kein `Retry-After` senden – für 429 aus den Rate-Limits nötig (`retryAfterSec`). (erledigt im Plan „Konten & Login“)
- [x] Honorierter `Retry-After` im Client ohne Jitter – 0–250 ms ergänzen, sobald Rate-Limits kommen. (erledigt im Plan „Konten & Login“)
- [x] Hook für Rate-Limiting in `createApp` vorsehen (Sicherheitskonzept 6.10: vor DB-Zugriff). (erledigt: `RL_ANON` vor Auth, `RL_SESSION` nach Auth)

## Plan „SensoryFusion I“ (erstes echtes Modul)

- Typisierte Modul-Clients: `hc<typeof routes>` kollidiert mit der Lint-Regel (Client darf `server.ts` nicht importieren, auch nicht `import type`) und mit der Signatur von `apiFetch` (`string` statt `RequestInfo | URL`). Vorher entscheiden: Routen-Typ aus `contracts.ts` exportieren oder type-only-Import erlauben; `apiFetch` verbreitern.
- Verkettete Hono-Routen lösen `no-unsafe-*`-Regeln aus (gleiche Stelle wie das eslint-disable in `app.ts`).
- `ScopedDb` braucht `orderBy`, `limit`/`offset`, `count` und ein haushaltsgebundenes `batch` (Kaufhistorie, mehrere Käufe nach dem Einkauf atomar speichern).
- Zwei Klassen namens `ApiError` (Server/Client) – umbenennen (z. B. `HttpError` / `ClientApiError`).
- JSDoc an `findMany`: niemals ungeprüften Text in rohes SQL einsetzen.

## Vor dem Plan „Deploy“

- [x] Browser-Prüfung der gebauten App mit angewendeten `_headers` (CSP), inkl. Dark Mode. Im Vite-Dev-Server greift `_headers` nicht. (Durchstich 2026-12-04 auf dem gebauten Stand: keine CSP-Verstöße.)
- `@testing-library/jest-dom` ist installiert, aber ungenutzt – entfernen oder einbinden.
- `@cloudflare/workers-types` ist ungenutzt (Typen kommen aus `wrangler types`).

## Offen nach Plan A (Konten & Login)

- Sicherheit/Härtung: ~~Passwort-Reset und Sessions-Widerruf nicht atomar~~ (erledigt: ein D1-`batch`); Reset macht offene Login-Flows nicht ungültig; `needsRehash` markiert auch höhere Iterationszahlen; fehlerhafter gespeicherter Hash ohne Dummy-Berechnung (Timing).
- Mail-Kontingent: ~~Hinweis-Mails teilen sich das 3/h-Limit~~ (erledigt: eigener Zähler `notice:`, 10/h, zählt zur Tagesgrenze); Tests für Randfälle (Grenze 29 Min, Reset-Zeilen) fehlen.
- Client: Gate-`queryClient` optional statt Pflicht; `next` mit Query-String; `flowId` wird beim Abmelden nicht geleert; kaum Tests für die Sicherheits-Seite (Sessions/Passkeys widerrufen, Erhöhung per Passkey; vorhanden: Optionen nach Erhöhung, Mail-Limit); `/reset/` mit Schrägstrich nicht öffentlich.
- Typen/Tests: `AppEnv.Bindings` global als `Cloudflare.Env`; `ModuleEnv`-Typ für öffentliche Modulrouten; ~~Timing-Verhältnis-Test kann flackern~~ (entschärft: Median aus 7, `retry: 2`); ~~Konsolen-Gate prüft `startsWith`~~ (erledigt: Hostname-Vergleich).
- CLI-Skripte: zusätzliche Argumente werden ignoriert; `--local --remote` wirkt still als remote; kaputtes Wrangler-JSON liefert irreführende Meldung.
- Plan „Haushalte“ (B): Einladungen, Rollen, `household_id`-Befüllung.
- Rate-Limit (D2): `RL_LOGIN` 5/60 s pro IP kann für einen Haushalt hinter einer gemeinsamen NAT-IP knapp sein (Login + Code-Eingabe mehrerer Personen). Option: `RL_LOGIN` auf den Verify-Routen weglassen (Code-Versuche sind ohnehin auf 5 pro Ablauf begrenzt) oder 10/60 s.
- Client (T11): Schlägt das Laden der Turnstile-Konfiguration fehl, dreht der Ladehinweis endlos – Fehlertext mit „Erneut versuchen“ ergänzen.
- Deploy-Bereitschaft (Plan „Deploy“): D1-`database_id` eintragen; Namespace-IDs der Rate-Limit-Bindings (`RL_ANON`, `RL_SESSION`, `RL_LOGIN`); echte Turnstile-Schlüssel und Hostname-Prüfung für `workers.dev`; Secrets nur per `wrangler secret put` (`SMTP_USER`, `SMTP_PASS`, `PASSWORD_PEPPER`, `TURNSTILE_SECRET`); SMTP-Versand aus dem deployten Worker prüfen; PBKDF2-CPU-Zeit (60.000 Iterationen) auf Cloudflare messen; Migrationen mit `--remote` anwenden; Cron-Trigger für die tägliche Bereinigung prüfen; `__Host-session`-Cookie in Safari (iOS-PWA) testen.

## Bewusst akzeptiert

- Syntaktischer Lint erkennt keine indirekten Umwege (`const s = sql; s.raw()`, `Object.values(c.env)`, `as any`). Abgesichert durch Review, Typen und `createScopedDb`.
- Pre-Commit-Hook lässt sich mit `--no-verify` umgehen; der gitleaks-Job in der CI fängt das ab.
