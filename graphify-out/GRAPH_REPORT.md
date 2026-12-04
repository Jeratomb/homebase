# Graph Report - konten-login  (2026-12-04)

## Corpus Check
- 159 files · ~135,995 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 8 file(s) not represented in the graph (top: (none) 5, .example 1, .toml 1)

## Summary
- 2875 nodes · 4434 edges · 218 communities (57 shown, 161 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 130 edges (avg confidence: 0.9)
- Token cost: 81,073 input · 0 output

## Graph Freshness
- Built from commit: `eb998998`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- SensoryFusion Lernschleife
- Sicherheitsregister & Abwehr
- Tech-Stack Kern
- Login & Geheimnisse
- Push & Erinnerungen
- Modul-System
- 0-€-Vorgabe & Mail/Dateien
- Rollen & Zugang
- worker-configuration.d.ts
- Frontend-Stack
- vitest
- router.tsx
- ServiceWorkerGlobalScope
- Event
- compilerOptions
- package.json
- ArtifactsRepo
- with
- Console
- TransformStream
- URL
- module-boundaries.js
- URLSearchParams
- Container
- DurableObjectStorage
- BrowserRun
- Element
- Headers
- SubtleCrypto
- check-config.mjs
- Blob
- Body
- FormData
- URLPattern
- Homebase
- vite.config.ts
- DurableObjectState
- Flagship
- StreamError
- WorkerEntrypoint
- Span
- scripts
- R2ObjectBody
- AgentMemoryProfile
- ByteLengthQueuingStrategy
- WritableStream
- DurableObjectTransaction
- ReadableStream
- Socket
- WorkflowInstance
- WritableStreamDefaultWriter
- Cloudflare Workers
- Ai
- AiSearchInstance
- BrowserRunDevtools
- DurableObject
- DurableObject
- DurableObjectNamespace
- R2Bucket
- Vectorize
- eslint
- AiSearchNamespace
- ReadableStreamBYOBReader
- VectorizeIndex
- AiSearchItem
- AiSearchItems
- Artifacts
- D1Database
- D1PreparedStatement
- ImageHandle
- KVNamespace
- ReadableByteStreamController
- ReadableStreamDefaultReader
- StreamScopedCaptions
- TextDecoder
- tracing
- vitest.config.ts
- FileStorage
- AiGateway
- Comment
- DurableObjectFacets
- ForwardableEmailMessage
- ExecutionContext
- HostedImagesBinding
- HTMLRewriter
- HTMLRewriterDocumentContentHandlers
- ReadableStreamBYOBRequest
- ReadableStreamDefaultController
- StreamBinding
- StreamVideoHandle
- StreamWatermarks
- SyncKvStorage
- Text
- TextEncoder
- TransformStreamDefaultController
- Table
- Workflow
- allowBuilds
- Notifier
- AbortController
- AiSearchJob
- AiSearchJobs
- AutoRAG
- cache
- Crypto
- D1DatabaseSession
- EndTag
- EventContext
- EventPluginContext
- ExecProcess
- HTMLRewriterElementContentHandlers
- ImagesBinding
- ImageTransformationResult
- ImageTransformer
- MediaTransformationResult
- Performance
- Queue
- R2MultipartUpload
- StreamScopedDownloads
- Module
- WebSocketRequestResponsePair
- auth-helpers.ts
- @testing-library/react
- tsconfig.json
- AgentMemoryNamespace
- BasicImageTransformations
- CacheContext
- NodeStyleServer
- PipelineTransformationEntrypoint
- WorkflowEntrypoint
- WorkflowStep
- ColoLocalActorNamespace
- DurableObjectId
- HelloWorldBinding
- HyperdriveDynamicApi
- MediaTransformer
- Message
- MessageBatch
- RequestInitCfPropertiesVaryHeader
- SqlStorage
- ToMarkdownService
- Global
- Memory
- WorkerLoader
- WorkerStub
- WritableStreamDefaultController
- AnalyticsEngineDataset
- AnalyticsSQLBinding
- __BaseEnv_Env
- CacheStorage
- Pipeline
- NonRetryableError
- CloudflareAccessContext
- DispatchNamespace
- DocumentEnd
- EventListenerObject
- Hyperdrive
- IncomingRequestCfPropertiesBotManagement
- JsonWebKey
- MediaBinding
- MediaTransformationGenerator
- MessageChannel
- Navigator
- OidcTokenBinding
- R2Checksums
- RateLimit
- RealtimeKitBinding
- ResponseFunctionToolCall
- StubBase
- ScheduledController
- Scheduler
- SecretsStoreSecret
- SendEmail
- StreamVideos
- TraceItemFetchEventInfoRequest
- UnsafeTraceMetrics
- CompileError
- Instance
- RuntimeError
- WebSearch
- Base_Ai_Cf_Google_Gemma_4_26B_A4B_It
- __DURABLE_OBJECT_BRAND
- onRequest
- __RPC_STUB_BRAND
- __RPC_TARGET_BRAND
- __WORKER_ENTRYPOINT_BRAND
- __WORKFLOW_ENTRYPOINT_BRAND
- flows.ts
- routes.ts
- app.ts
- LoginPage.tsx
- d1.mjs
- passkeys.ts
- getDb
- mail/types.ts
- postJson
- webauthn-authenticator.ts
- SecurityPage.tsx
- drizzle-orm
- log
- main.tsx
- createScopedDb
- client/api.ts
- db/schema.ts
- crypto.ts
- reset.test.ts
- Dateistruktur (neu/geändert)
- Homebase – Konten & Login (Plan A)
- Dateistruktur (Ziel dieses Plans)
- layout-module/server.ts
- Io
- TurnstileApi
- src/env.d.ts
- defaultIo

## God Nodes (most connected - your core abstractions)
1. `vitest` - 39 edges
2. `getDb()` - 39 edges
3. `ApiError` - 36 edges
4. `hono` - 28 edges
5. `createAuthRoutes()` - 26 edges
6. `Event` - 25 edges
7. `drizzle-orm` - 23 edges
8. `Homebase – Tech-Stack & Fundament` - 23 edges
9. `Muted()` - 22 edges
10. `postJson()` - 21 edges

## Surprising Connections (you probably didn't know these)
- `Task 10: Aufräum-Cron und Kommandozeilen-Skripte` --references--> `assertCliSafeEmail()`  [INFERRED]
  docs/superpowers/plans/2026-12-04-konten-login.md → scripts/lib/email.mjs
- `Danach: weitere Pläne (je ein eigener Plan, Reihenfolge)` --references--> `resolveSession()`  [INFERRED]
  docs/superpowers/plans/2026-12-03-fundament.md → src/core/auth/session.ts
- `2. Ziele, Nicht-Ziele, Anti-Ziele` --references--> `resolveSession()`  [INFERRED]
  docs/superpowers/specs/2026-12-04-konten-login-design.md → src/core/auth/session.ts
- `Task 3: Mailversand` --references--> `createMailer()`  [INFERRED]
  docs/superpowers/plans/2026-12-04-konten-login.md → src/core/mail/factory.ts
- `Task 1: Projekt-Gerüst mit Health-Route` --references--> `createApp()`  [INFERRED]
  docs/superpowers/plans/2026-12-03-fundament.md → src/core/server/app.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Vierfach-Absicherung gegen Secrets im öffentlichen Repo** — docs_superpowers_specs_2026_12_03_security_design_secrets_management, docs_superpowers_specs_2026_12_03_security_design_gitleaks, docs_superpowers_specs_2026_12_03_tech_stack_design_github_actions_ci [EXTRACTED 1.00]
- **Erinnerungs-/Fragen-Pipeline (Cron → notifications → Web Push → Service Worker)** — docs_superpowers_specs_2026_12_03_tech_stack_design_cron_trigger, docs_superpowers_specs_2026_12_03_tech_stack_design_notifications_dienst, docs_superpowers_specs_2026_12_03_tech_stack_design_web_push, docs_superpowers_specs_2026_12_03_tech_stack_design_service_worker, docs_superpowers_specs_2026_12_03_tech_stack_design_push_subscriptions, docs_superpowers_specs_2026_12_03_sensoryfusion_design_fragerunde_buendelung [INFERRED 0.85]
- **Mehrschichtige Haushaltstrennung (Fundament, Test, Anti-Ziel)** — docs_superpowers_specs_2026_12_03_tech_stack_design_mandantentrennung, docs_superpowers_specs_2026_12_03_security_design_haushaltstrennung, docs_superpowers_specs_2026_12_03_security_design_h_01_idor, docs_superpowers_specs_2026_12_03_sensoryfusion_design_anti_ziele [INFERRED 0.85]

## Communities (218 total, 161 thin omitted)

### Community 0 - "SensoryFusion Lernschleife"
Cohesion: 0.10
Nodes (23): D-02 Einkaufs- und Tagesmuster, D-03 Standort / Bewegungsprofil, D-04 Externe Dienste, Ausgaben-Auswertung, Automatisch auf die Liste setzen (Trefferquote), Homebase – SensoryFusion (intelligente Einkaufsliste), Einkauf (pro Person), Einkaufsliste (gemeinsam pro Haushalt) (+15 more)

### Community 1 - "Sicherheitsregister & Abwehr"
Cohesion: 0.19
Nodes (10): Angriffsflächen-Register, B-04 Tageskontingent Requests (akzeptiert), Cloudflare Turnstile, Homebase – Sicherheitskonzept & Angriffsflächen-Register, F-01 XSS / CSP, I-03 Auth-Prüfung vergessen, N-02 SSRF über Push-Endpoint, Prozess: neue Angriffsflächen (+2 more)

### Community 2 - "Tech-Stack Kern"
Cohesion: 0.18
Nodes (9): H-01 IDOR zwischen Haushalten, L-07 Datenverlust / D1 Time Travel, Cloudflare D1 (SQLite), Homebase – Tech-Stack & Fundament, Drizzle ORM, graphify-Export (graphify-out), TanStack Query, Umgebungen preview/production mit manueller Migrationsfreigabe (+1 more)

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

### Community 8 - "worker-configuration.d.ts"
Cohesion: 0.00
Nodes (986): RFC-2253, RFC-3339, RFC-5246, RFC-9440, AgentMemoryGetSummaryOptions, AgentMemoryGetSummaryResponse, AgentMemoryIncomingMemory, AgentMemoryIngestOptions (+978 more)

### Community 9 - "Frontend-Stack"
Cohesion: 0.40
Nodes (5): Next.js via OpenNext (verworfen), React + Vite, shadcn/ui, SvelteKit (verworfen), Tailwind CSS v4 + Design-Tokens

### Community 10 - "vitest"
Cohesion: 0.19
Nodes (17): Task 4: Server-Modul-System mit Test-Modul (Isolation, Validierung), hono, vitest, AppEnv, ModuleEnv, ServerModule, jsonBody(), session (+9 more)

### Community 11 - "router.tsx"
Cohesion: 0.11
Nodes (23): @tanstack/react-query, AppShell(), ME_KEY, Handler, json(), renderAt(), startAuthentication, stubFetch() (+15 more)

### Community 12 - "ServiceWorkerGlobalScope"
Cohesion: 0.04
Nodes (7): AbortSignal, EventSource, EventTarget, MessagePort, ServiceWorkerGlobalScope, WebSocket, WorkerGlobalScope

### Community 13 - "Event"
Cohesion: 0.04
Nodes (12): CloseEvent, CustomEvent, EmailEvent, ErrorEvent, Event, ExtendableEvent, FetchEvent, MessageEvent (+4 more)

### Community 14 - "compilerOptions"
Cohesion: 0.06
Nodes (30): compilerOptions, isolatedModules, module, moduleResolution, noEmit, noUncheckedIndexedAccess, paths, resolveJsonModule (+22 more)

### Community 15 - "package.json"
Cohesion: 0.08
Nodes (32): @hono/zod-validator@0.9.1, devDependencies, @cloudflare/workers-types@5.20261201.1, drizzle-kit@0.31.11, eslint-plugin-react-hooks@7.1.1, jsdom@31.0.1, tailwindcss@4.3.5, @testing-library/jest-dom@8.0.0 (+24 more)

### Community 16 - "ArtifactsRepo"
Cohesion: 0.07
Nodes (6): ArtifactsRepo, Disposable, HyperdriveDynamic, RealtimeKitMeeting, SqlStorageCursor, WorkflowInstanceSubscription

### Community 17 - "with"
Cohesion: 0.10
Nodes (21): runs-on, steps, GITHUB_TOKEN, jobs, checks, secrets, name, on (+13 more)

### Community 19 - "TransformStream"
Cohesion: 0.10
Nodes (7): CompressionStream, DecompressionStream, FixedLengthStream, IdentityTransformStream, TextDecoderStream, TextEncoderStream, TransformStream

### Community 21 - "module-boundaries.js"
Cohesion: 0.13
Nodes (10): moduleRestrictedSyntax, restrictedSyntax, AUTH_TARGET, CLIENT_FILE, RAW_DB, rule, SERVER_TARGET, typescript-eslint@8.74.0 (+2 more)

### Community 29 - "check-config.mjs"
Cohesion: 0.22
Nodes (10): Task 8: Secret-Schutz, Konfigurationsprüfung und CI, Task 1: Konfiguration, Abhängigkeiten, Tabellen, Lint-Grenzen, checkConfig(), parseJsonc(), stripJsonc(), wildcardBlock(), check, Input (+2 more)

### Community 31 - "Body"
Cohesion: 0.15
Nodes (3): Body, Request, Response

### Community 34 - "Homebase"
Cohesion: 0.18
Nodes (9): Architektur, Befehle, Dokumentation, Homebase, Lokale Datenbank und Anmeldung, Setup, Umgebungsvariablen, Voraussetzungen (+1 more)

### Community 35 - "vite.config.ts"
Cohesion: 0.29
Nodes (6): @cloudflare/vite-plugin@1.70.2, @tailwindcss/vite@4.3.5, vite@8.4.1, @cloudflare/vite-plugin, @tailwindcss/vite, vite

### Community 38 - "StreamError"
Cohesion: 0.18
Nodes (11): AlreadyUploadedError, BadRequestError, ForbiddenError, InternalError, InvalidURLError, MaxFileSizeError, NotFoundError, QuotaReachedError (+3 more)

### Community 41 - "scripts"
Cohesion: 0.17
Nodes (12): scripts, admin, build, cf-typegen, check:config, db:generate, dev, lint (+4 more)

### Community 44 - "ByteLengthQueuingStrategy"
Cohesion: 0.22
Nodes (3): ByteLengthQueuingStrategy, CountQueuingStrategy, QueuingStrategy

### Community 51 - "Cloudflare Workers"
Cohesion: 0.25
Nodes (7): L-08 Täglicher verschlüsselter Export, L-10 Versions-Vorschau-URLs, Cloudflare Workers, GitHub Actions CI/CD, Hono API, Hono RPC-Client (hc), Vitest + vitest-pool-workers

### Community 60 - "eslint"
Cohesion: 0.29
Nodes (3): eslint@10.16.0, eslint, eslint

### Community 76 - "vitest.config.ts"
Cohesion: 0.22
Nodes (7): @cloudflare/vitest-plugin@1.10.2, @vitejs/plugin-react@6.3.1, @cloudflare/vitest-plugin, @vitejs/plugin-react, Cloudflare, Env, alias

### Community 97 - "allowBuilds"
Cohesion: 0.50
Nodes (3): allowBuilds, esbuild, workerd

### Community 121 - "auth-helpers.ts"
Cohesion: 0.10
Nodes (35): whitelist, allow(), assertCleanLogs(), call(), email(), loginCookie(), PASSWORD, seedAccount() (+27 more)

### Community 125 - "BasicImageTransformations"
Cohesion: 0.67
Nodes (3): BasicImageTransformations, RequestInitCfPropertiesImage, RequestInitCfPropertiesImageDraw

### Community 138 - "RequestInitCfPropertiesVaryHeader"
Cohesion: 0.67
Nodes (3): RequestInitCfPropertiesVaryAcceptHeader, RequestInitCfPropertiesVaryAcceptLanguageHeader, RequestInitCfPropertiesVaryHeader

### Community 189 - "flows.ts"
Cohesion: 0.16
Nodes (35): Task 4: Rate-Limits, Login-Sperre, Mail-Limits, `Retry-After`, Task 5: Sessions, Cookie, echte Session-Auflösung, Haushaltspflicht für Module, isTokenFormat(), randomToken(), sha256Hex(), deviceLabel(), completePasswordLogin(), completePasswordReset() (+27 more)

### Community 190 - "routes.ts"
Cohesion: 0.11
Nodes (31): AuthDeps, completeElevation(), FlowCtx, getMe(), PASSWORD_MAX, PASSWORD_MIN, listPasskeys(), listSessions() (+23 more)

### Community 191 - "app.ts"
Cohesion: 0.11
Nodes (26): Task 2: Gesicherte App-Fabrik (Middleware, Default-Deny), invalid(), fail(), expired(), createApp(), householdGuard, RESERVED_IDS, ApiError (+18 more)

### Community 192 - "LoginPage.tsx"
Cohesion: 0.23
Nodes (23): react, @tanstack/react-router, CodePage(), ForgotPage(), LoadError(), LoginPage(), OPTIONS_KEY, isIosBrowserTab() (+15 more)

### Community 193 - "d1.mjs"
Cohesion: 0.15
Nodes (14): buildAdminSql(), run(), defaultIo, parseArgs(), parseResults(), safeEmail(), wranglerRunner(), assertCliSafeEmail() (+6 more)

### Community 194 - "passkeys.ts"
Cohesion: 0.18
Nodes (25): CompleteResult, ALGORITHMS, ChallengePurpose, db(), deletePasskey(), elevateOptions(), elevateWithPasskey(), invalidCredentials() (+17 more)

### Community 195 - "getDb"
Cohesion: 0.17
Nodes (18): Task 3: Datenbank-Fundament und haushaltsgebundener Zugriff, 4.3 Claudes Entscheidungen (korrigierbar), cleanupAuth(), authPublicRoutes, COOKIE_OPTS, resolveSession(), revokeAllSessions(), setElevated() (+10 more)

### Community 196 - "mail/types.ts"
Cohesion: 0.12
Nodes (13): worker-mailer@1.3.1, worker-mailer, createConsoleMailer(), createMailer(), MailEnv, createSmtpMailer(), mailTemplates, NOTICE_SUBJECT (+5 more)

### Community 197 - "postJson"
Cohesion: 0.17
Nodes (20): Task 11: Client – Anmelde-Seiten, Session-Gate, Sicherheits-Seite, errorText(), isCancelled(), postJson(), setFlow(), onSubmit(), onSubmit(), onPasskey() (+12 more)

### Community 198 - "webauthn-authenticator.ts"
Cohesion: 0.17
Nodes (17): @simplewebauthn/server@14.1.0, @simplewebauthn/server, b64url(), Cbor, cbor(), enc(), cborHead(), ClientOpts (+9 more)

### Community 199 - "SecurityPage.tsx"
Cohesion: 0.18
Nodes (17): Flow, getFlow(), getJson(), meQueryOptions(), MeResponse, MeUser, OptionsResponse, PasskeyItem (+9 more)

### Community 200 - "drizzle-orm"
Cohesion: 0.18
Nodes (8): drizzle-orm, HouseholdTable, householdTable(), households, Managed, ScopedDb, notes, bad

### Community 201 - "log"
Cohesion: 0.17
Nodes (9): createDeps(), createPwnedChecker(), sha1Upper(), createTurnstileVerifier(), ALLOWED, clip(), log(), LogFields (+1 more)

### Community 202 - "main.tsx"
Cohesion: 0.12
Nodes (14): dependencies, drizzle-orm@0.45.4, hono@4.13.23, react@19.3.1, react-dom@19.3.1, @simplewebauthn/browser@14.0.0, @tanstack/react-query@5.108.4, @tanstack/react-router@1.170.46 (+6 more)

### Community 203 - "createScopedDb"
Cohesion: 0.18
Nodes (11): Bewusst akzeptiert, Fundament – offene Punkte für spätere Pläne, Offen nach Plan A (Konten & Login), Plan „Login & Haushalte“, Plan „SensoryFusion I“ (erstes echtes Modul), Vor dem Plan „Deploy“, createScopedDb(), byId() (+3 more)

### Community 204 - "client/api.ts"
Cohesion: 0.24
Nodes (9): Task 6: Client-Hülle mit Modul-Registry, Navigation und API-Client, ApiError, apiFetch(), parseRetryAfter(), queryRetry(), queryRetryDelay(), readErrorCode(), createQueryClient() (+1 more)

### Community 205 - "db/schema.ts"
Cohesion: 0.25
Nodes (10): authFlows, authLimits, passkeys, passwordResets, sessions, users, webauthnChallenges, db() (+2 more)

### Community 206 - "crypto.ts"
Cohesion: 0.29
Nodes (12): Task 2: Krypto-Bausteine und E-Mail-Normalisierung, constantTimeEqual(), derive(), DUMMY_SALT, enc, fromB64url(), generateCode(), hashPassword() (+4 more)

### Community 207 - "reset.test.ts"
Cohesion: 0.19
Nodes (10): MailMessage, setup(), App, db(), Deps, forgot(), logs, requested() (+2 more)

### Community 208 - "Dateistruktur (neu/geändert)"
Cohesion: 0.17
Nodes (11): Dateistruktur (neu/geändert), Global Constraints, Homebase Konten & Login (Plan A) – Implementation Plan, Review Focus, Task 10: Aufräum-Cron und Kommandozeilen-Skripte, Task 12: Durchstich, Register, Doku, Task 3: Mailversand, Task 6: Turnstile und Passwort-Leak-Prüfung (+3 more)

### Community 209 - "Homebase – Konten & Login (Plan A)"
Cohesion: 0.17
Nodes (11): 1. Worum es geht, 2. Ziele, Nicht-Ziele, Anti-Ziele, 3. Betrachtete Ansätze, 4.1 Vom Betreiber entschieden (2026-12-03/04), 4.2 Vor dem Bauen geprüft (2026-12-04), 4. Entscheidungen, 5. Datenmodell (neue Tabellen, alle Zeiten Unix-ms UTC), 6. Schnittstellen (`/api/auth/*`) (+3 more)

### Community 210 - "Dateistruktur (Ziel dieses Plans)"
Cohesion: 0.22
Nodes (9): Danach: weitere Pläne (je ein eigener Plan, Reihenfolge), Dateistruktur (Ziel dieses Plans), Global Constraints, Homebase Fundament – Implementation Plan, Review Focus, Task 1: Projekt-Gerüst mit Health-Route, Task 5: Lint-Grenzen und Sicherheits-Lint-Regeln, Task 7: Logger und Core-Schnittstellen (Dateien, Benachrichtigungen) (+1 more)

### Community 211 - "layout-module/server.ts"
Cohesion: 0.25
Nodes (6): zod@4.6.7, zod, layoutSchema, layoutRows, layoutModule, routes

## Knowledge Gaps
- **35 isolated node(s):** `RFC-5246`, `RFC-2253`, `RFC-9440`, `RFC-3339`, `defaultIo` (+30 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1999 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **161 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `vitest` to `router.tsx`, `package.json`, `module-boundaries.js`, `check-config.mjs`, `eslint`, `flows.ts`, `app.ts`, `d1.mjs`, `getDb`, `mail/types.ts`, `postJson`, `drizzle-orm`, `log`, `client/api.ts`, `db/schema.ts`, `crypto.ts`, `reset.test.ts`, `vitest.config.ts`, `auth-helpers.ts`, `@testing-library/react`?**
  _High betweenness centrality (0.034) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `createAuthRoutes()` (e.g. with `.isPwned()` and `clientIp()`) actually correct?**
  _`createAuthRoutes()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `RFC-5246`, `RFC-2253`, `RFC-9440` to the rest of the system?**
  _35 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `SensoryFusion Lernschleife` be split into smaller, more focused modules?**
  _Cohesion score 0.09655172413793103 - nodes in this community are weakly interconnected._
- **Why does `Homebase Fundament – Implementation Plan` connect `Dateistruktur (Ziel dieses Plans)` to `Homebase`?**
  _High betweenness centrality (0.025) - this node is a cross-community bridge._
- **Should `worker-configuration.d.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.00202020202020202 - nodes in this community are weakly interconnected._
- **Why does `EventSource` connect `ServiceWorkerGlobalScope` to `worker-configuration.d.ts`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._