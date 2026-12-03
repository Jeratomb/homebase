# Graph Report - fundament  (2026-12-03)

## Corpus Check
- 79 files · ~96,790 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 8 file(s) not represented in the graph (top: (none) 5, .example 1, .toml 1)

## Summary
- 2409 nodes · 2816 edges · 189 communities (33 shown, 156 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 59 edges (avg confidence: 0.9)
- Token cost: 81,073 input · 0 output

## Graph Freshness
- Built from commit: `3ec2d0f2`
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
- app.ts
- main.tsx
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
- @cloudflare/vitest-plugin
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
- drizzle-kit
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

## God Nodes (most connected - your core abstractions)
1. `Event` - 25 edges
2. `Homebase – Tech-Stack & Fundament` - 23 edges
3. `Console` - 21 edges
4. `Angriffsflächen-Register` - 19 edges
5. `hono` - 18 edges
6. `vitest` - 17 edges
7. `URLSearchParams` - 16 edges
8. `AppEnv` - 15 edges
9. `DurableObjectStorage` - 15 edges
10. `Container` - 15 edges

## Surprising Connections (you probably didn't know these)
- `Task 8: Secret-Schutz, Konfigurationsprüfung und CI` --references--> `checkConfig()`  [INFERRED]
  docs/superpowers/plans/2026-12-03-fundament.md → scripts/check-config.mjs
- `Task 1: Projekt-Gerüst mit Health-Route` --references--> `createApp()`  [INFERRED]
  docs/superpowers/plans/2026-12-03-fundament.md → src/core/server/app.ts
- `Task 6: Client-Hülle mit Modul-Registry, Navigation und API-Client` --references--> `queryRetry()`  [INFERRED]
  docs/superpowers/plans/2026-12-03-fundament.md → src/core/client/api.ts
- `Task 6: Client-Hülle mit Modul-Registry, Navigation und API-Client` --references--> `queryRetryDelay()`  [INFERRED]
  docs/superpowers/plans/2026-12-03-fundament.md → src/core/client/api.ts
- `Task 3: Datenbank-Fundament und haushaltsgebundener Zugriff` --references--> `getDb()`  [INFERRED]
  docs/superpowers/plans/2026-12-03-fundament.md → src/core/db/client.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Vierfach-Absicherung gegen Secrets im öffentlichen Repo** — docs_superpowers_specs_2026_12_03_security_design_secrets_management, docs_superpowers_specs_2026_12_03_security_design_gitleaks, docs_superpowers_specs_2026_12_03_tech_stack_design_github_actions_ci [EXTRACTED 1.00]
- **Erinnerungs-/Fragen-Pipeline (Cron → notifications → Web Push → Service Worker)** — docs_superpowers_specs_2026_12_03_tech_stack_design_cron_trigger, docs_superpowers_specs_2026_12_03_tech_stack_design_notifications_dienst, docs_superpowers_specs_2026_12_03_tech_stack_design_web_push, docs_superpowers_specs_2026_12_03_tech_stack_design_service_worker, docs_superpowers_specs_2026_12_03_tech_stack_design_push_subscriptions, docs_superpowers_specs_2026_12_03_sensoryfusion_design_fragerunde_buendelung [INFERRED 0.85]
- **Mehrschichtige Haushaltstrennung (Fundament, Test, Anti-Ziel)** — docs_superpowers_specs_2026_12_03_tech_stack_design_mandantentrennung, docs_superpowers_specs_2026_12_03_security_design_haushaltstrennung, docs_superpowers_specs_2026_12_03_security_design_h_01_idor, docs_superpowers_specs_2026_12_03_sensoryfusion_design_anti_ziele [INFERRED 0.85]

## Communities (189 total, 156 thin omitted)

### Community 0 - "SensoryFusion Lernschleife"
Cohesion: 0.10
Nodes (23): D-02 Einkaufs- und Tagesmuster, D-03 Standort / Bewegungsprofil, D-04 Externe Dienste, Ausgaben-Auswertung, Automatisch auf die Liste setzen (Trefferquote), Homebase – SensoryFusion (intelligente Einkaufsliste), Einkauf (pro Person), Einkaufsliste (gemeinsam pro Haushalt) (+15 more)

### Community 1 - "Sicherheitsregister & Abwehr"
Cohesion: 0.16
Nodes (11): Angriffsflächen-Register, B-04 Tageskontingent Requests (akzeptiert), Cloudflare Turnstile, Homebase – Sicherheitskonzept & Angriffsflächen-Register, F-01 XSS / CSP, gitleaks, N-02 SSRF über Push-Endpoint, PASSWORD_PEPPER (+3 more)

### Community 2 - "Tech-Stack Kern"
Cohesion: 0.16
Nodes (10): H-01 IDOR zwischen Haushalten, I-03 Auth-Prüfung vergessen, L-07 Datenverlust / D1 Time Travel, Cloudflare D1 (SQLite), Homebase – Tech-Stack & Fundament, Drizzle ORM, graphify-Export (graphify-out), TanStack Query (+2 more)

### Community 3 - "Login & Geheimnisse"
Cohesion: 0.29
Nodes (7): A-06 Übernahme über kompromittiertes Postfach (akzeptiert), Einladungs-Token, Have-I-Been-Pwned Range-API (k-Anonymität), Login-Abläufe, Mail-Code (6 Ziffern), Passkey (WebAuthn, @simplewebauthn/server), Session-Cookie __Host-session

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

### Community 10 - "app.ts"
Cohesion: 0.05
Nodes (61): Dateistruktur (Ziel dieses Plans), Task 1: Projekt-Gerüst mit Health-Route, Task 2: Gesicherte App-Fabrik (Middleware, Default-Deny), Task 3: Datenbank-Fundament und haushaltsgebundener Zugriff, Task 4: Server-Modul-System mit Test-Modul (Isolation, Validierung), Task 5: Lint-Grenzen und Sicherheits-Lint-Regeln, Task 7: Logger und Core-Schnittstellen (Dateien, Benachrichtigungen), Task 9: README, graphify-Update, Abschluss (+53 more)

### Community 11 - "main.tsx"
Cohesion: 0.07
Nodes (36): Task 6: Client-Hülle mit Modul-Registry, Navigation und API-Client, dependencies, drizzle-orm@0.45.4, hono@4.13.23, @hono/zod-validator@0.9.1, react@19.3.1, react-dom@19.3.1, @tanstack/react-query@5.108.4 (+28 more)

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
Cohesion: 0.09
Nodes (28): devDependencies, @cloudflare/workers-types@5.20261201.1, eslint-plugin-react-hooks@7.1.1, jsdom@31.0.1, tailwindcss@4.3.5, @testing-library/jest-dom@8.0.0, @types/node@26.6.11, @types/react@19.3.3 (+20 more)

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
Cohesion: 0.15
Nodes (8): restrictedSyntax, CLIENT_FILE, RAW_DB, rule, SERVER_TARGET, typescript-eslint@8.74.0, typescript-eslint, tester

### Community 29 - "check-config.mjs"
Cohesion: 0.22
Nodes (9): Task 8: Secret-Schutz, Konfigurationsprüfung und CI, checkConfig(), parseJsonc(), stripJsonc(), wildcardBlock(), check, Input, jsonc (+1 more)

### Community 31 - "Body"
Cohesion: 0.15
Nodes (3): Body, Request, Response

### Community 34 - "Homebase"
Cohesion: 0.17
Nodes (10): Danach: weitere Pläne (je ein eigener Plan, Reihenfolge), Global Constraints, Homebase Fundament – Implementation Plan, Review Focus, Architektur, Befehle, Dokumentation, Homebase (+2 more)

### Community 35 - "vite.config.ts"
Cohesion: 0.18
Nodes (9): @cloudflare/vite-plugin@1.70.2, @tailwindcss/vite@4.3.5, vite@8.4.1, @vitejs/plugin-react@6.3.1, @cloudflare/vite-plugin, @tailwindcss/vite, vite, @vitejs/plugin-react (+1 more)

### Community 38 - "StreamError"
Cohesion: 0.18
Nodes (11): AlreadyUploadedError, BadRequestError, ForbiddenError, InternalError, InvalidURLError, MaxFileSizeError, NotFoundError, QuotaReachedError (+3 more)

### Community 41 - "scripts"
Cohesion: 0.20
Nodes (10): scripts, build, cf-typegen, check:config, db:generate, dev, lint, prepare (+2 more)

### Community 44 - "ByteLengthQueuingStrategy"
Cohesion: 0.22
Nodes (3): ByteLengthQueuingStrategy, CountQueuingStrategy, QueuingStrategy

### Community 51 - "Cloudflare Workers"
Cohesion: 0.25
Nodes (7): L-08 Täglicher verschlüsselter Export, L-10 Versions-Vorschau-URLs, Cloudflare Workers, GitHub Actions CI/CD, Hono API, Hono RPC-Client (hc), Vitest + vitest-pool-workers

### Community 60 - "eslint"
Cohesion: 0.29
Nodes (3): eslint@10.16.0, eslint, eslint

### Community 76 - "@cloudflare/vitest-plugin"
Cohesion: 0.40
Nodes (4): @cloudflare/vitest-plugin@1.10.2, @cloudflare/vitest-plugin, Cloudflare, Env

### Community 97 - "allowBuilds"
Cohesion: 0.50
Nodes (3): allowBuilds, esbuild, workerd

### Community 125 - "BasicImageTransformations"
Cohesion: 0.67
Nodes (3): BasicImageTransformations, RequestInitCfPropertiesImage, RequestInitCfPropertiesImageDraw

### Community 138 - "RequestInitCfPropertiesVaryHeader"
Cohesion: 0.67
Nodes (3): RequestInitCfPropertiesVaryAcceptHeader, RequestInitCfPropertiesVaryAcceptLanguageHeader, RequestInitCfPropertiesVaryHeader

## Knowledge Gaps
- **34 isolated node(s):** `RFC-5246`, `RFC-2253`, `RFC-9440`, `RFC-3339`, `onRequest` (+29 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1884 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **156 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `URL` connect `URL` to `worker-configuration.d.ts`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._
- **What connects `RFC-5246`, `RFC-2253`, `RFC-9440` to the rest of the system?**
  _34 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `SensoryFusion Lernschleife` be split into smaller, more focused modules?**
  _Cohesion score 0.09655172413793103 - nodes in this community are weakly interconnected._
- **Why does `URLSearchParams` connect `URLSearchParams` to `worker-configuration.d.ts`?**
  _High betweenness centrality (0.021) - this node is a cross-community bridge._
- **Should `worker-configuration.d.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.00202020202020202 - nodes in this community are weakly interconnected._
- **Why does `WritableStreamDefaultWriter` connect `WritableStreamDefaultWriter` to `worker-configuration.d.ts`?**
  _High betweenness centrality (0.019) - this node is a cross-community bridge._
- **Should `app.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.050432022570975135 - nodes in this community are weakly interconnected._