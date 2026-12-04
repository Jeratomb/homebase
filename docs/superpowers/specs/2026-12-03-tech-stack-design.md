# Homebase – Tech-Stack & Fundament

Stand: 2026-12-03 · Status: Freigegeben (2026-12-03) · Projektort: `~/projects/haushalt` (WSL, nicht OneDrive)

Dieses Dokument legt den technischen Unterbau fest. Die einzelnen Bereiche
(Login, jedes Modul, Erinnerungen, Aussehen) werden danach Schritt für
Schritt in eigenen Design-Dokumenten präzisiert.

## 1. Worum es geht

Eine Web-App für einen gemeinsamen Haushalt, die auf iPhone und Android über
„Zum Home-Bildschirm hinzufügen“ installiert wird und sich dann wie eine
native App verhält (PWA) – ohne App Store.

Geplante Bereiche (Module):

- **Einkaufsliste** – jeder trägt ein, was er braucht
- **Termine** – mit Erinnerung als Push-Benachrichtigung aufs Handy
- **Haushaltsaufgaben**
- **Upcoming Events**
- **Wunschliste** – Dinge, die man kaufen möchte

**Nutzer:** Start mit zwei Personen (Betreiber und Partnerin) in einem Haushalt. Später
bekommen Freunde die App: **mehrere Haushalte**, mehrere Accounts pro Haushalt.
Registrieren können sich nur E-Mails auf der Whitelist, die der Betreiber pflegt. Alle Nutzer
installieren die App auf dem Home-Bildschirm.

**Warum so gebaut:** Vorgabe ist ein Fundament, das auf **Erweiterbarkeit,
Anpassbarkeit und Sicherheit** ausgelegt ist. Wir bauen schrittweise und
sauber statt schnell.

## 2. Ziele, Nicht-Ziele, Anti-Ziele

**Ziele**
- Wiederverwendbare UI-Bausteine, aus denen alle Module zusammengesetzt werden.
- Neue Module hinzufügen, ohne bestehende anzufassen (Modul-System).
- Aussehen zentral anpassbar (Design-Tokens, Themes, Dark Mode).
- Sicherheit von Anfang an: kein SQL-Injection-Risiko by design, jede Eingabe validiert.
- **Mandantenfähig ab Tag 1:** Accounts werden zu Haushalten verbunden. Jeder Haushalt sieht ausschließlich seine eigenen Daten.
- **Admin-Dashboard** (später) für den Betreiber, u. a. mit einem Whitelist-Reiter zum Freischalten neuer E-Mails.
- Läuft 24/7 in der Cloud, ohne privaten Rechner, kostenlos oder nahezu kostenlos.
- Push-Erinnerungen, die auch ankommen, wenn die App geschlossen ist.
- Projekt ist so strukturiert und dokumentiert, dass andere KIs/Entwickler es verstehen (graphify-Export).

**Nicht-Ziele (vorerst)**
- Native Apps im App Store / Play Store.
- Öffentliche, freie Registrierung (nur per Whitelist).
- Echtzeit-Live-Updates (siehe 4.5 – vorbereitet, nicht gebaut).
- Volle Offline-Bearbeitung mit Synchronisation.

**Anti-Ziele** (wäre ein Fehlschlag, selbst wenn es funktioniert)
- Module, die sich gegenseitig direkt importieren oder Datenbank-Tabellen anderer Module anfassen.
- Rohes, zusammengesetztes SQL irgendwo im Code.
- UI-Komponenten mit fest eingebauten Farben/Abständen statt Tokens.
- Abhängigkeit von einem zweiten Hosting-Anbieter ohne Not.

## 3. Betrachtete Ansätze

| Ansatz | Abwägung | Entscheidung |
|---|---|---|
| **A: React (Vite) + Hono auf Cloudflare Workers** | Größtes Ökosystem an UI-Bausteinen (shadcn/ui), läuft nativ auf Workers, von anderen KIs am besten verstanden | **Gewählt** |
| B: SvelteKit auf Cloudflare | Schlanker, weniger Code; kleineres Ökosystem, weniger KI-Vertrautheit | verworfen |
| C: Next.js via OpenNext | Nicht für Cloudflare gebaut, Adapter-Reibung | verworfen |

**Hosting:** Cloudflare gewählt (vs. Vercel + Supabase: Vercel-Cron im Gratis-Plan
nur 1×/Tag, für Erinnerungen ungeeignet; vs. eigener VPS: Wartungsaufwand).

**Datenbank:** D1 (SQLite) gewählt. Betrachtet: KV (eventual consistency, ungeeignet
für gemeinsam bearbeitete Listen), Durable Objects (nur für spätere Live-Updates),
externes Postgres via Hyperdrive (zweiter Anbieter, Gratis-Instanzen pausieren).

**Dateien/Bilder:** Zielbild ist R2 (vs. Blob in D1: 2-MB-Zeilenlimit, bläht Datenbank
und Backups auf). R2 erfordert aber eine hinterlegte Zahlungsmethode, und Vorgabe ist:
**kein Geld, keine Zahlungsdaten**. Deshalb startet der Datei-Speicher-Baustein mit einem
**D1-Adapter** (eigene Tabelle, Bilder vor dem Upload auf dem Gerät verkleinert,
max. ~1600 px WebP, Limit < 2 MB). Wechsel auf R2 = Adapter tauschen, Module bleiben unverändert.

## 4. Der Stack

### 4.1 Entscheidungen des Betreibers

| Bereich | Wahl |
|---|---|
| Hosting / Server | Cloudflare Workers (ein Worker liefert Frontend **und** API) |
| Frontend | React + Vite, als PWA |
| API | Hono |
| Datenbank | Cloudflare D1 (SQLite) |
| Dateien | Datei-Speicher-Baustein; Start mit D1-Adapter, R2-Adapter später möglich |
| SQL-Zugriff | Drizzle ORM – ausschließlich parametrisierte Abfragen |
| Erinnerungen | Cloudflare Cron Trigger + Web Push |
| Live-Updates | vorerst nein, nachrüstbar |

### 4.2 Ergänzungen (Claudes Entscheidungen, korrigierbar)

| Bereich | Wahl | Begründung |
|---|---|---|
| Sprache | TypeScript, `strict` überall | Typsicherheit von DB bis UI |
| Paketmanager | pnpm | schnell, strikt bei Abhängigkeiten |
| Build/Dev | Vite + `@cloudflare/vite-plugin`, Wrangler | lokale Entwicklung mit echter Workers-Laufzeit, lokales D1 |
| Styling | Tailwind CSS v4 + CSS-Variablen als Design-Tokens | Anpassbarkeit/Themes zentral |
| UI-Bausteine | shadcn/ui (Radix-basiert, Code liegt im Repo) | Komponenten gehören uns, voll anpassbar, barrierearm |
| Routing (Client) | TanStack Router | typsichere Routen, Module können Routen registrieren |
| Datenabruf | TanStack Query | Caching, Polling für Aktualisierung, später einfach auf Live-Updates umstellbar |
| Validierung | Zod – gemeinsame Schemas für Client und Server | eine Quelle der Wahrheit für Eingaben |
| API-Typen | Hono RPC-Client (`hc`) | Frontend ruft API typsicher auf |
| Migrationen | drizzle-kit → Wrangler D1 migrations | versionierte Schemaänderungen |
| PWA | Web-App-Manifest + eigener Service Worker (via `vite-plugin-pwa`, injectManifest) | eigener SW nötig für Push-Empfang |
| Tests | Vitest (+ `@cloudflare/vitest-pool-workers` für API), Playwright später für E2E | Tests laufen in echter Workers-Laufzeit |
| Lint/Format | ESLint + Prettier | Standard, von KIs gut unterstützt |
| CI/CD | GitHub Actions: Lint, Typecheck, Tests, dann `wrangler deploy` auf `main` | automatische Deploys |
| Zeit | Speicherung in UTC, Anzeige in `Europe/Berlin` | korrekte Erinnerungen über Sommer-/Winterzeit |
| Sprache der UI | Deutsch, Texte zentral gesammelt (nicht im JSX verstreut) | spätere Übersetzung möglich |

### 4.3 Architektur: Modul-System

```
Handy (PWA)                      Cloudflare
┌──────────────────┐            ┌─────────────────────────────────┐
│ React-App        │  HTTPS     │ Worker                          │
│  Core-Shell      │──────────▶ │  Hono-API  /api/*               │
│  Module (UI)     │            │   Core: Auth, Validierung, Files│
│ Service Worker ◀─┼── Push ────│   Module (API)                  │
└──────────────────┘            │  Statische Assets (Frontend)    │
                                │  Cron Trigger (jede Minute)     │
                                └──────┬───────────────┬──────────┘
                                       ▼               ▼
                                  D1 (SQLite)    Dateien (D1, später R2)
```

**Ordnerstruktur (Ziel):**

```
src/
  core/                 # gemeinsames Fundament, kennt keine Module
    ui/                 # Design-System: Tokens, shadcn-Komponenten, Layout-Container
    client/             # App-Shell, Router, Query-Client, Modul-Registry (Client)
    server/             # Hono-App, Middleware (Auth, Security-Header, Fehler), Modul-Registry (Server)
    db/                 # Drizzle-Setup, gemeinsame Tabellen (users, sessions, files, push_subscriptions)
    storage/            # Datei-Speicher-Baustein (Interface + D1-Adapter, später R2)
    notifications/      # Push-Versand, Reminder-Scheduler
  modules/
    shopping/           # je Modul:
      schema.ts         #   Drizzle-Tabellen (Präfix: shopping_)
      contracts.ts      #   Zod-Schemas, von Client und Server genutzt
      server.ts         #   Hono-Routen unter /api/shopping
      client/           #   Seiten + modul-spezifische Komponenten
      index.ts          #   Modul-Manifest (Name, Icon, Route, Navigation, Berechtigungen)
    appointments/  chores/  events/  wishlist/
  worker.ts             # Einstieg: Hono + Cron-Handler
```

**Schichtenregel (Vorgabe Betreiber): Frontend ↔ API ↔ DB.** Nur die API liest und
schreibt Datenbank und Dateispeicher. Das Frontend spricht ausschließlich
mit `/api/*`.
- Durchgesetzt durch die Plattform: D1 (und später R2) sind Worker-Bindings, im Browser existieren keine Zugangsdaten.
- Durchgesetzt im Code: Client-Code (`core/client`, `core/ui`, `modules/*/client`) darf `core/db`, `core/storage` und `modules/*/schema.ts` nicht importieren (Lint-Regel für Import-Grenzen, CI schlägt fehl).

**Mandantentrennung (Haushalte):**
- Jede fachliche Tabelle trägt eine `household_id`. Module greifen auf die Datenbank nur über einen vom Core bereitgestellten, **an den Haushalt der Session gebundenen** Datenzugriff zu. Eine Abfrage ohne Haushaltsfilter ist im Modul-Code nicht formulierbar.
- Die `household_id` kommt immer aus der Session und nie aus dem Request (URL, Body).
- Tests prüfen für jede Modul-Route, dass Haushalt A keine Daten von Haushalt B lesen oder ändern kann.
- Rollen: **System-Admin** (Betreiber: Whitelist, Admin-Dashboard) getrennt von **Haushalts-Rollen**. Details → Sicherheitskonzept.

**Regeln:**
- `core` importiert nie aus `modules`. Module importieren nur aus `core`, nie voneinander.
- Jedes Modul meldet sich über **ein** Manifest an; Client- und Server-Registry lesen die Liste der aktiven Module. Ein neues Modul = neuer Ordner + ein Eintrag in der Registry.
- Module besitzen nur ihre eigenen Tabellen (Namenspräfix). Brauchen sie Querschnitts-Funktionen (Dateien, Erinnerungen), nutzen sie Core-Dienste (`storage`, `notifications`).
- UI in Modulen wird aus `core/ui` zusammengesetzt (z. B. `PageContainer`, `ListCard`, `EmptyState`, `FormDialog`); keine Roh-Farben, nur Tokens.

### 4.4 Sicherheits-Grundlinie (gilt ab dem ersten Commit)

- **SQL-Injection:** nur Drizzle-Query-Builder bzw. parametrisierte `sql`-Templates; `sql.raw` ist per Lint-Regel verboten.
- **Eingaben:** jede API-Route validiert Body, Params und Query mit Zod (Hono-Validator); unbekannte Felder werden verworfen.
- **Auth-Pflicht:** alle `/api/*`-Routen außer Login/Health sind standardmäßig geschützt (Middleware-Default, nicht pro Route vergessen-bar).
- **Sessions:** HttpOnly-, Secure-, SameSite=Strict-Cookies; zusätzlich Origin-Prüfung bei schreibenden Requests (CSRF).
- **Security-Header:** CSP, HSTS, X-Content-Type-Options, Referrer-Policy (Hono `secureHeaders`).
- **Secrets:** lokal in `.env` (in `.gitignore`), produktiv als Wrangler-Secrets, nie im Repo. Das Repo ist öffentlich → Vierfach-Absicherung siehe Sicherheitskonzept Abschnitt 5.
- **Uploads:** Typ- und Größenprüfung serverseitig, Bilder nur über authentifizierte Route ausgeliefert (kein öffentlicher Bucket).
- Details zu Login, Passwort-Hashing, Rate-Limiting und das Angriffsflächen-Register → `2026-12-03-security-design.md`.

### 4.5 Aktualisierung zwischen Geräten

TanStack Query lädt Daten neu, wenn die App in den Vordergrund kommt, und pollt
auf aktiven Listen-Seiten in kurzem Intervall. Damit spätere Live-Updates
(Durable Objects + WebSocket) nachrüstbar sind, laufen alle Datenänderungen über
Query-Invalidierung pro Modul – ein Live-Kanal würde nur diese Invalidierung
auslösen, ohne Module umzubauen.

### 4.6 Erinnerungen (Grobentwurf)

- Gerät registriert beim ersten Start (nach Zustimmung) eine Push-Subscription → Tabelle `push_subscriptions`.
- Module legen Erinnerungen über den Core-Dienst `notifications` an (Zeitpunkt, Empfänger, Text, Link).
- Cron Trigger läuft jede Minute, sendet fällige Erinnerungen per Web Push (VAPID) und markiert sie als gesendet.
- Voraussetzung iOS: App über Home-Bildschirm installiert, iOS ≥ 16.4.
- Details → eigenes Design-Dokument „Erinnerungen“.

## 5. Kosten & Accounts

- Cloudflare-Account (Gratis-Plan: Workers, D1, Cron) – noch anzulegen, ohne Zahlungsmethode.
- **Vorgabe: 0 € laufende Kosten, keine Zahlungsdaten.** Alle Dienste müssen ohne Karte nutzbar sein.
- GitHub-Repo für Code und CI.
- Gmail-Account der App als Absender der Login-Codes (per SMTP mit App-Passwort, kostenlos). Die Adresse steht nur in der Konfiguration, nicht im Code oder in Dokumenten.
- Eigene Domain optional; ohne Domain läuft die App unter `*.workers.dev`.

## 6. Reihenfolge der Design-Themen

1. ✅ Sicherheitskonzept & Angriffsflächen-Register → `2026-12-03-security-design.md`
2. ✅ SensoryFusion (intelligente Einkaufsliste, Fokus-Feature) → `2026-12-03-sensoryfusion-design.md`
3. Design-System & UI-Container (Tokens, Grundkomponenten, App-Shell, Navigation)
4. Modul-System im Detail (Manifest, Registry)
5. Termine, Wunschliste, Upcoming Events
6. Admin-Dashboard (Whitelist)
7. Offline-Verhalten, Backups

## 7. Umfang des Fundaments & Betrieb (Claudes Entscheidungen, korrigierbar)

- **Kein öffentliches Deployment vor dem Login.** Bis Login & Sicherheitskonzept umgesetzt sind, läuft die App nur lokal. Die CI prüft (Lint, Typecheck, Tests), deployt aber noch nicht. Die Auth-Middleware ist von Anfang an da und lehnt ohne gültige Session alles ab.
- **Fertig-Zustand Fundament:** Projekt-Gerüst, Core-Struktur, Modul-Registry (Client + Server), Security-Middleware, Design-Tokens, Lint-Grenzen, CI.
  - Die Registry wird mit einem Test-Modul nachgewiesen, das nur in Tests existiert.
  - `storage` und `notifications` gibt es zunächst nur als Interfaces. Umgesetzt werden sie mit ihren eigenen Design-Dokumenten.
  - Gemeinsame Tabellen (`users`, `sessions`, `files`, `push_subscriptions`) entstehen erst mit ihren Design-Dokumenten, damit Migrationen nicht doppelt geschrieben werden.
- **Umgebungen:** `preview` (eigene D1) und `production`. Migrationen auf Produktion laufen nur über einen GitHub-Actions-Job mit manueller Freigabe (Environment Protection), nie automatisch.
- **graphify:** `graphify-out/` wird committet. Neu erzeugt wird es per `/graphify .` nach größeren Änderungen und vor einer Weitergabe an eine andere KI. Automatisierung folgt später bei Bedarf.

## 8. Offen für den Builder

- Konkrete Polling-Intervalle, Lint-Regelsatz im Detail, genaue Versionen der Pakete.
- Wahl der Web-Push-Bibliothek, die mit WebCrypto in Workers läuft (oder eigene Implementierung).
