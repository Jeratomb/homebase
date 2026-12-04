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

- Sicherheit/Härtung: Passwort-Reset und Sessions-Widerruf nicht atomar (kein `batch`); Reset macht offene Login-Flows nicht ungültig; `needsRehash` markiert auch höhere Iterationszahlen; fehlerhafter gespeicherter Hash ohne Dummy-Berechnung (Timing).
- Mail-Kontingent: Hinweis-Mails teilen sich das 3/h-Limit pro Adresse mit den Code-Mails; Tests für Randfälle (Grenze 29 Min, Reset-Zeilen) fehlen.
- Client: Gate-`queryClient` optional statt Pflicht; `next` mit Query-String; `flowId` wird beim Abmelden nicht geleert; keine Tests für Sicherheits-Seite/Passkey/Erhöhung; `/reset/` mit Schrägstrich nicht öffentlich.
- Typen/Tests: `AppEnv.Bindings` global als `Cloudflare.Env`; `ModuleEnv`-Typ für öffentliche Modulrouten; Timing-Verhältnis-Test kann in der CI flackern; Konsolen-Gate prüft `startsWith` statt Hostname.
- CLI-Skripte: zusätzliche Argumente werden ignoriert; `--local --remote` wirkt still als remote; kaputtes Wrangler-JSON liefert irreführende Meldung.
- Plan „Haushalte“ (B): Einladungen, Rollen, `household_id`-Befüllung.

## Bewusst akzeptiert

- Syntaktischer Lint erkennt keine indirekten Umwege (`const s = sql; s.raw()`, `Object.values(c.env)`, `as any`). Abgesichert durch Review, Typen und `createScopedDb`.
- Pre-Commit-Hook lässt sich mit `--no-verify` umgehen; der gitleaks-Job in der CI fängt das ab.
