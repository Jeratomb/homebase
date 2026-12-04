# Homebase

Homebase ist eine Haushalts-PWA: ein Hono-Worker auf Cloudflare Workers
(API und Datenbank) mit einem React/Vite-Frontend. Funktionen kommen als
Module dazu; das Fundament liefert Gerüst, Sicherheitsgrundlagen und Tooling.

## Architektur

Schichtregel: Frontend ↔ API ↔ DB. Nur die API greift auf die Datenbank zu.
Module registrieren sich über `src/modules/index.server.ts` (Worker) und
`src/modules/index.client.ts` (Frontend).

## Voraussetzungen

- Node 24 und pnpm
- [gitleaks](https://github.com/gitleaks/gitleaks/releases), lokal installiert.
  `pnpm install` aktiviert über das `prepare`-Skript den Pre-commit-Hook,
  der damit nach Secrets sucht.

## Setup

```sh
pnpm install
cp .env.example .env
pnpm dev
```

Secrets gehören nur in `.env` (steht in `.gitignore`), niemals in den Code
oder in Commits. `.env.example` enthält nur Namen und ungefährliche Platzhalter.

### Umgebungsvariablen

| Variable          | Zweck                                                                                      |
| ----------------- | ------------------------------------------------------------------------------------------ |
| `APP_ORIGIN`      | Exakter Ursprung der App (z. B. `http://localhost:5173`): Origin-Prüfung, WebAuthn-Origin, Links in Mails |
| `SMTP_USER`       | Gmail-Adresse, über die Mails verschickt werden                                            |
| `SMTP_PASS`       | App-Passwort dieses Kontos (kein normales Passwort)                                        |
| `PASSWORD_PEPPER` | Geheimer Zusatz für die Passwort-Hashes (z. B. `openssl rand -base64 32`); darf nicht leer sein |
| `TURNSTILE_SECRET`| Serverschlüssel für Cloudflare Turnstile (lokal der öffentliche Test-Schlüssel)             |

Ohne `SMTP_USER`/`SMTP_PASS` schreibt ein Konsolen-Mailer Codes und Links ins
Terminal. Das gilt nur lokal (`APP_ORIGIN` = `http://localhost…`); bei jedem
anderen Ursprung schlägt der Mailversand ohne SMTP-Werte fehl.

### Lokale Datenbank und Anmeldung

```sh
pnpm exec wrangler d1 migrations apply homebase --local
pnpm whitelist add anna@example.com
pnpm dev
```

Anmelden lokal in Chrome oder Firefox. Safari geht auf `http://localhost` nicht,
weil das Session-Cookie `__Host-` heißt und `Secure` braucht; Safari erst nach
dem Deploy testen. Mail-Codes erscheinen im Terminal des Entwicklungsservers.

### Whitelist und Admin

```sh
pnpm whitelist add|remove|list <email> [--remote]
pnpm admin grant|revoke <email> [--remote]
```

Ohne `--remote` wirkt der Befehl auf die lokale Datenbank. Beispiel:
`pnpm admin grant anna@example.com`. Nur Adressen auf der Whitelist können sich
registrieren.

## Befehle

| Befehl              | Zweck                                   |
| ------------------- | --------------------------------------- |
| `pnpm dev`          | Entwicklungsserver                      |
| `pnpm test`         | Tests                                   |
| `pnpm lint`         | ESLint                                  |
| `pnpm typecheck`    | TypeScript-Prüfung                      |
| `pnpm check:config` | Prüft die Konfiguration auf Fehler      |
| `pnpm db:generate`  | Erzeugt DB-Migrationen aus dem Schema   |

## Dokumentation

- [Tech-Stack](docs/superpowers/specs/2026-12-03-tech-stack-design.md)
- [SensoryFusion](docs/superpowers/specs/2026-12-03-sensoryfusion-design.md)
- [Sicherheit](docs/superpowers/specs/2026-12-03-security-design.md)
- [Plan: Fundament](docs/superpowers/plans/2026-12-03-fundament.md)
