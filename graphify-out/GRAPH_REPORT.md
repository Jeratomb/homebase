# Graph Report - haushalt  (2026-12-03)

## Corpus Check
- Corpus is ~8,092 words - fits in a single context window. You may not need a graph.

## Summary
- 120 nodes · 192 edges · 10 communities
- Extraction: 82% EXTRACTED · 18% INFERRED · 0% AMBIGUOUS · INFERRED: 34 edges (avg confidence: 0.87)
- Token cost: 81,073 input · 0 output

## Community Hubs (Navigation)
- SensoryFusion Lernschleife
- Sicherheitsregister & Abwehr
- Tech-Stack Kern
- Login & Geheimnisse
- Push & Erinnerungen
- Modul-System
- 0-€-Vorgabe & Mail/Dateien
- Rollen & Zugang
- Einkaufsliste & Standort
- Frontend-Stack

## God Nodes (most connected - your core abstractions)
1. `Homebase – Tech-Stack & Fundament` - 22 edges
2. `Angriffsflächen-Register` - 19 edges
3. `Homebase – SensoryFusion (intelligente Einkaufsliste)` - 13 edges
4. `Homebase – Sicherheitskonzept & Angriffsflächen-Register` - 11 edges
5. `Modul-System (Manifest + Registry)` - 10 edges
6. `SensoryFusion-Schleife (Lernen & Fragen)` - 8 edges
7. `Grundprinzipien P1–P9` - 8 edges
8. `Login-Abläufe` - 8 edges
9. `Cloudflare D1 (SQLite)` - 7 edges
10. `Externe Dienste und was sie erfahren` - 7 edges

## Surprising Connections (you probably didn't know these)
- `P3 Haushaltstrennung im Fundament` --semantically_similar_to--> `Mandantentrennung (household_id aus Session)`  [INFERRED] [semantically similar]
  docs/superpowers/specs/2026-12-03-security-design.md → docs/superpowers/specs/2026-12-03-tech-stack-design.md
- `L-10 Versions-Vorschau-URLs` --references--> `Cloudflare Workers`  [INFERRED]
  docs/superpowers/specs/2026-12-03-security-design.md → docs/superpowers/specs/2026-12-03-tech-stack-design.md
- `PBKDF2-SHA-256 Passwort-Hash mit Pepper (HMAC)` --references--> `Cloudflare Workers`  [INFERRED]
  docs/superpowers/specs/2026-12-03-security-design.md → docs/superpowers/specs/2026-12-03-tech-stack-design.md
- `Zähler außerhalb D1 (Rate-Limiting-Binding)` --references--> `Cloudflare D1 (SQLite)`  [EXTRACTED]
  docs/superpowers/specs/2026-12-03-security-design.md → docs/superpowers/specs/2026-12-03-tech-stack-design.md
- `Uploads U-01–U-04` --references--> `Datei-Speicher-Baustein (D1-Adapter, später R2)`  [INFERRED]
  docs/superpowers/specs/2026-12-03-security-design.md → docs/superpowers/specs/2026-12-03-tech-stack-design.md

## Hyperedges (group relationships)
- **Mehrschichtige Haushaltstrennung (Fundament, Test, Anti-Ziel)** — docs_superpowers_specs_2026_12_03_tech_stack_design_mandantentrennung, docs_superpowers_specs_2026_12_03_security_design_haushaltstrennung, docs_superpowers_specs_2026_12_03_security_design_h_01_idor, docs_superpowers_specs_2026_12_03_sensoryfusion_design_anti_ziele [INFERRED 0.85]
- **Vierfach-Absicherung gegen Secrets im öffentlichen Repo** — docs_superpowers_specs_2026_12_03_security_design_secrets_management, docs_superpowers_specs_2026_12_03_security_design_gitleaks, docs_superpowers_specs_2026_12_03_tech_stack_design_github_actions_ci [EXTRACTED 1.00]
- **Erinnerungs-/Fragen-Pipeline (Cron → notifications → Web Push → Service Worker)** — docs_superpowers_specs_2026_12_03_tech_stack_design_cron_trigger, docs_superpowers_specs_2026_12_03_tech_stack_design_notifications_dienst, docs_superpowers_specs_2026_12_03_tech_stack_design_web_push, docs_superpowers_specs_2026_12_03_tech_stack_design_service_worker, docs_superpowers_specs_2026_12_03_tech_stack_design_push_subscriptions, docs_superpowers_specs_2026_12_03_sensoryfusion_design_fragerunde_buendelung [INFERRED 0.85]

## Communities (10 total, 0 thin omitted)

### Community 0 - "SensoryFusion Lernschleife"
Cohesion: 0.12
Nodes (20): D-02 Einkaufs- und Tagesmuster, D-04 Externe Dienste, Ausgaben-Auswertung, Automatisch auf die Liste setzen (Trefferquote), Homebase – SensoryFusion (intelligente Einkaufsliste), Einkauf (pro Person), Einrichtung (erster Start), Externe Dienste und was sie erfahren (+12 more)

### Community 1 - "Sicherheitsregister & Abwehr"
Cohesion: 0.14
Nodes (13): Angriffsflächen-Register, B-04 Tageskontingent Requests (akzeptiert), Cloudflare Turnstile, Homebase – Sicherheitskonzept & Angriffsflächen-Register, F-01 XSS / CSP, H-01 IDOR zwischen Haushalten, I-03 Auth-Prüfung vergessen, L-07 Datenverlust / D1 Time Travel (+5 more)

### Community 2 - "Tech-Stack Kern"
Cohesion: 0.16
Nodes (13): L-10 Versions-Vorschau-URLs, Cloudflare D1 (SQLite), Cloudflare Workers, Homebase – Tech-Stack & Fundament, Drizzle ORM, GitHub Actions CI/CD, graphify-Export (graphify-out), Hono API (+5 more)

### Community 3 - "Login & Geheimnisse"
Cohesion: 0.17
Nodes (9): A-06 Übernahme über kompromittiertes Postfach (akzeptiert), Einladungs-Token, gitleaks, Have-I-Been-Pwned Range-API (k-Anonymität), Login-Abläufe, Mail-Code (6 Ziffern), Passkey (WebAuthn, @simplewebauthn/server), PASSWORD_PEPPER (+1 more)

### Community 4 - "Push & Erinnerungen"
Cohesion: 0.20
Nodes (12): F-04 Service-Worker-Cache, N-05 Alte Push-Subscriptions, N-06 Cron-Grenzen (50 externe Aufrufe), VAPID_PRIVATE_KEY, Ansatz A: PWA + Kurzbefehle-Automationen (verworfen), Cron im 10-ms-CPU-Limit (inkrementelle Rhythmen), Cloudflare Cron Trigger (jede Minute), Core-Dienst notifications (Erinnerungen) (+4 more)

### Community 5 - "Modul-System"
Cohesion: 0.22
Nodes (8): SensoryFusion, core (gemeinsames Fundament), Modul Haushaltsaufgaben, Modul Einkaufsliste (shopping), Modul Termine, Modul Upcoming Events, Modul Wunschliste, TanStack Router

### Community 6 - "0-€-Vorgabe & Mail/Dateien"
Cohesion: 0.29
Nodes (5): L-05 Gmail-Account der App (Scope gmail.send), Uploads U-01–U-04, Ansatz B: Native App (Expo) (verworfen), Gmail API (Absender Login-Codes), Cloudflare R2

### Community 7 - "Rollen & Zugang"
Cohesion: 0.40
Nodes (5): Rollen: System-Admin, Haushalts-Gründer, Mitglied, Ausbaustufen und geparkte Ideen, Admin-Dashboard (Whitelist-Reiter), Durable Objects (spätere Live-Updates), Whitelist-Registrierung

### Community 8 - "Einkaufsliste & Standort"
Cohesion: 0.40
Nodes (3): D-03 Standort / Bewegungsprofil, Einkaufsliste (gemeinsam pro Haushalt), Open Food Facts

### Community 9 - "Frontend-Stack"
Cohesion: 0.40
Nodes (5): Next.js via OpenNext (verworfen), React + Vite, shadcn/ui, SvelteKit (verworfen), Tailwind CSS v4 + Design-Tokens

## Knowledge Gaps
- **24 isolated node(s):** `Cloudflare R2`, `SvelteKit (verworfen)`, `Next.js via OpenNext (verworfen)`, `TanStack Router`, `Tailwind CSS v4 + Design-Tokens` (+19 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 26 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Homebase – Tech-Stack & Fundament` connect `Tech-Stack Kern` to `SensoryFusion Lernschleife`, `Sicherheitsregister & Abwehr`, `Push & Erinnerungen`, `Modul-System`, `0-€-Vorgabe & Mail/Dateien`, `Frontend-Stack`?**
  _High betweenness centrality (0.428) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `Modul-System (Manifest + Registry)` (e.g. with `Modul Haushaltsaufgaben` and `Modul Einkaufsliste (shopping)`) actually correct?**
  _`Modul-System (Manifest + Registry)` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `Cloudflare R2`, `SvelteKit (verworfen)`, `Next.js via OpenNext (verworfen)` to the rest of the system?**
  _24 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `SensoryFusion Lernschleife` be split into smaller, more focused modules?**
  _Cohesion score 0.11666666666666667 - nodes in this community are weakly interconnected._
- **Why does `Homebase – Sicherheitskonzept & Angriffsflächen-Register` connect `Sicherheitsregister & Abwehr` to `SensoryFusion Lernschleife`, `Tech-Stack Kern`, `Login & Geheimnisse`, `Rollen & Zugang`?**
  _High betweenness centrality (0.316) - this node is a cross-community bridge._
- **Should `Sicherheitsregister & Abwehr` be split into smaller, more focused modules?**
  _Cohesion score 0.14035087719298245 - nodes in this community are weakly interconnected._
- **Why does `Homebase – SensoryFusion (intelligente Einkaufsliste)` connect `SensoryFusion Lernschleife` to `Sicherheitsregister & Abwehr`, `Tech-Stack Kern`, `Modul-System`, `Rollen & Zugang`, `Einkaufsliste & Standort`?**
  _High betweenness centrality (0.303) - this node is a cross-community bridge._