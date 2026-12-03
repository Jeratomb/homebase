# Fundament – offene Punkte für spätere Pläne

Ergebnis der Abschlussprüfung des Fundament-Branches. Jeder Punkt gehört in den genannten Plan.

## Plan „Login & Haushalte“

- Öffentliche Routen (Login, Registrierung, Einladung annehmen) brauchen einen eigenen Env-Typ: `session`/`db` sind dort nicht gesetzt, `AppEnv` behauptet das Gegenteil.
- `publicRoutes` kennt nur exakte Pfade. Einladungs-Token daher im Body/Query übertragen oder Muster-Unterstützung ergänzen (fail-closed bleibt).
- Server-`ApiError` kann kein `Retry-After` senden – für 429 aus den Rate-Limits nötig (`retryAfterSec`).
- Honorierter `Retry-After` im Client ohne Jitter – 0–250 ms ergänzen, sobald Rate-Limits kommen.
- Hook für Rate-Limiting in `createApp` vorsehen (Sicherheitskonzept 6.10: vor DB-Zugriff).

## Plan „SensoryFusion I“ (erstes echtes Modul)

- Typisierte Modul-Clients: `hc<typeof routes>` kollidiert mit der Lint-Regel (Client darf `server.ts` nicht importieren, auch nicht `import type`) und mit der Signatur von `apiFetch` (`string` statt `RequestInfo | URL`). Vorher entscheiden: Routen-Typ aus `contracts.ts` exportieren oder type-only-Import erlauben; `apiFetch` verbreitern.
- Verkettete Hono-Routen lösen `no-unsafe-*`-Regeln aus (gleiche Stelle wie das eslint-disable in `app.ts`).
- `ScopedDb` braucht `orderBy`, `limit`/`offset`, `count` und ein haushaltsgebundenes `batch` (Kaufhistorie, mehrere Käufe nach dem Einkauf atomar speichern).
- Zwei Klassen namens `ApiError` (Server/Client) – umbenennen (z. B. `HttpError` / `ClientApiError`).
- JSDoc an `findMany`: niemals ungeprüften Text in rohes SQL einsetzen.

## Vor dem Plan „Deploy“

- Browser-Prüfung der gebauten App mit angewendeten `_headers` (CSP), inkl. Dark Mode. Im Vite-Dev-Server greift `_headers` nicht.
- `@testing-library/jest-dom` ist installiert, aber ungenutzt – entfernen oder einbinden.
- `@cloudflare/workers-types` ist ungenutzt (Typen kommen aus `wrangler types`).

## Bewusst akzeptiert

- Syntaktischer Lint erkennt keine indirekten Umwege (`const s = sql; s.raw()`, `Object.values(c.env)`, `as any`). Abgesichert durch Review, Typen und `createScopedDb`.
- Pre-Commit-Hook lässt sich mit `--no-verify` umgehen; der gitleaks-Job in der CI fängt das ab.
