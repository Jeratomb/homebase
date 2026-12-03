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
oder in Commits. `.env.example` enthält zurzeit nur `APP_ORIGIN`.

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
