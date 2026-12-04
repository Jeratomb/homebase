# Homebase – Konten & Login (Plan A)

Stand: 2026-12-04 · Status: Freigegeben (2026-12-04) · Grundlage: `2026-12-03-security-design.md` (Abschnitte 3–4, 6.1, 6.2, 6.10), `2026-12-03-tech-stack-design.md` (4.3)

## 1. Worum es geht

Homebase bekommt echte Konten. Ab diesem Plan kann sich der Betreiber (und jede Person auf der Whitelist) registrieren, per Face ID (Passkey) anmelden und hat eine Geräteübersicht. Haushalte, Einladungen und Rollen kommen in **Plan B**. Dieses Dokument legt fest, *wie* die im Sicherheitskonzept beschlossenen Abläufe gebaut werden. Was dort schon steht, wird hier nicht wiederholt, sondern referenziert (z. B. „4.4 Passwort-Hash“).

**Warum jetzt:** Ohne Login gibt es kein Deployment (Tech-Stack 7) und keine Daten pro Haushalt. Login ist die Voraussetzung für alles Weitere.

## 2. Ziele, Nicht-Ziele, Anti-Ziele

**Ziele**
- Gründer-Registrierung (Sicherheitskonzept 4.1) bis einschließlich „Passkey anlegen“.
- Normaler Login per Passkey, Ausweichweg Passwort + Mail-Code, „Passwort vergessen“ (4.3).
- Echte Sessions statt des Platzhalters `resolveSession` (4.4).
- Geräteübersicht: aktive Sessions und Passkeys sehen und einzeln widerrufen.
- Rate-Limits Stufe 1, Login-Sperren, Mail-Obergrenzen, Turnstile (4.5, 6.10).
- Whitelist und System-Admin-Flag per Kommandozeilen-Skript.

**Nicht-Ziele (kommen später)**
- Haushalt anlegen, Einladungen, Rollen, Austritt/Entfernen, Haushalt löschen → Plan B.
- Admin-Dashboard, Admin-Protokoll, Stufe 2 der Abwehr (Drosseln/IP-Sperre mit Dashboard-Eintrag) → Admin-Plan.
- Push-Benachrichtigungen → SensoryFusion II. Bis dahin informieren **Mails**.
- Deployment, echte Turnstile-Schlüssel, Domain → Deploy-Plan.
- Endgültiges Aussehen der Login-Seiten → Design-System-Plan.
- E-Mail-Adresse ändern (8a: in v1 nicht möglich), Passwort ändern im eingeloggten Zustand (Reset-Weg genügt).

**Anti-Ziele (wäre ein Fehlschlag, auch wenn es „funktioniert“)**
- Man kann herausfinden, ob eine E-Mail registriert oder auf der Whitelist ist (A-03).
- Ein Angreifer kann den echten Besitzer aussperren (Passkey-Login muss immer gehen).
- Eine Flut von Anfragen verbraucht D1-Schreibkontingent für alle (B-03).
- Secrets, Codes, Tokens, Passwörter oder E-Mail-Adressen tauchen in Logs, Repo oder Antworten auf.

## 3. Betrachtete Ansätze

| Ansatz | Bewertung |
|---|---|
| **Eigene Implementierung nach Sicherheitskonzept, `@simplewebauthn/server` für WebAuthn** (gewählt) | Abläufe sind im Konzept bereits exakt festgelegt; WebAuthn ist der einzige Teil, den man nicht selbst schreiben sollte. Volle Kontrolle über Anti-Enumeration, Rate-Limits, D1-Schreiblast. |
| Auth-Bibliothek (z. B. Better Auth, Lucia-Nachfolger) | Spart Code, bringt aber eigene Tabellen, eigene Abläufe und eigene Annahmen (z. B. Session-Speicher, Mailflüsse), die mit 4.4/4.5 (Dummy-Hash, Token-Verbrauch erst bei POST, Mail-Limits außerhalb des Pfads) kollidieren; Anpassen wäre aufwendiger als selbst bauen. |
| Externer Identity-Provider (Auth0, Clerk, Cloudflare Access) | Kostenpflichtig ab kleiner Nutzerzahl bzw. Kartenpflicht, oder kein Passkey-only-Fluss auf iOS-PWA – verletzt 0-€-Vorgabe. |

## 4. Entscheidungen

### 4.1 Vom Betreiber entschieden (2026-12-03/04)
- **Zwei Pläne:** A = Konten & Login (dieses Dokument), B = Haushalte & Einladungen.
- **Mailversand per Gmail-SMTP mit App-Passwort** statt Gmail-API (Sicherheitskonzept L-05 aktualisiert). Bibliothek `worker-mailer` über `cloudflare:sockets`, `smtp.gmail.com:465` mit TLS.
- Alle Festlegungen aus dem Sicherheitskonzept 4.1–4.5 gelten unverändert, außer wo unten ausdrücklich abgewichen wird.

### 4.2 Vor dem Bauen geprüft (2026-12-04)
- **SMTP aus dem Worker:** lokal mit `wrangler dev` getestet, Versand an das App-Postfach erfolgreich (~1 s). Braucht das Kompatibilitäts-Flag `nodejs_compat`. Nach dem Deploy erneut prüfen.
- **PBKDF2-Laufzeit:** lokal in workerd ~8–9 ms für 100.000 Iterationen, ~4–5 ms für 50.000. Bei 10 ms CPU-Limit pro Request lässt 100.000 keinen Spielraum. **Festlegung: 60.000 Iterationen** (Version `v1` im Hash-Format). Nach dem Deploy auf Cloudflare messen; das Format erlaubt Anheben per Re-Hash beim Login. Kompensation laut 4.4: Pepper, Rate-Limits, Passkey als Standard.
- **Workers-Rate-Limiting-Binding:** seit 09/2025 allgemein verfügbar, lokal von Miniflare unterstützt; Zeitfenster nur **10 oder 60 Sekunden**, Zählung pro Cloudflare-Standort (ungenau). Verfügbarkeit im Gratis-Plan nach dem Deploy bestätigen; Fallback: In-Memory-Zähler pro Isolate.
- **Turnstile auf `workers.dev`:** nicht dokumentiert. Lokal werden die offiziellen Test-Schlüssel von Cloudflare verwendet (immer gültig). Hostname-Prüfung erfolgt im Deploy-Plan; ist `workers.dev` nicht erlaubt, bleibt Turnstile aus und die Rate-Limits tragen B-01 allein (dann als Restrisiko ins Register).

### 4.3 Claudes Entscheidungen (korrigierbar)

**Sessions ohne Haushalt.** In Plan A hat niemand einen Haushalt. Die Session wird deshalb zweistufig:
- `Session` bekommt `householdId: string | null` und `role: "founder" | "member" | null`, zusätzlich `sessionId` und `elevatedUntil`.
- Die Auth-Middleware setzt `db` (haushaltsgebundener Zugriff) **nur**, wenn `householdId` gesetzt ist. Modul-Routen verlangen einen Haushalt und antworten sonst `403 { error: "no_household" }`.
- Konto-Routen (`/api/auth/*`) brauchen keinen Haushalt.
- Module sehen weiterhin einen Typ mit garantiertem Haushalt (`HouseholdSession`: `householdId: string`, `role` nicht null) über `ModuleEnv`; nur Core-Code sieht die allgemeine `Session`. Bestehende Modul-Tests behalten ihren Test-Helfer, der eine Session mit Haushalt erzeugt.
- Der Platzhalter `resolveSession` in `worker.ts` wird durch die echte Auflösung ersetzt.
- **Endzustand nach Plan A ist gewollt:** Man kann sich registrieren und anmelden, sieht aber „Noch kein Haushalt“; Modul-Routen antworten `403 no_household`. Es gibt keinen Hilfsweg, einem Konto per Skript einen Haushalt zuzuweisen – Plan B folgt direkt.

**Wo der Code liegt.** Konten sind Infrastruktur, kein Modul: `src/core/auth/` (Server-Logik, Routen unter `/api/auth`), Tabellen in `src/core/db/schema.ts`, Mailversand in `src/core/mail/`, Seiten in `src/core/client/auth/`. Konto-Tabellen sind **nicht** haushaltsgebunden; Zugriff darauf haben nur `core/auth` und die CLI-Skripte (Lint-Regel: Module dürfen `core/auth` nicht importieren).

**Rate-Limits zweigeteilt.** Das Binding kann nur 10/60-Sekunden-Fenster. Deshalb:
- *Flut-Schutz* (Stufe 1, 6.10), Reihenfolge in der Middleware:
  1. `RL_ANON` pro IP für **jede** Anfrage (großzügig genug für ein normales Gerät), vor jedem D1-Zugriff.
  2. Anfragen ohne Cookie oder mit formal ungültigem Cookie (falsche Länge/Zeichen) werden ohne D1-Zugriff abgewiesen.
  3. Formal gültiges Cookie → **ein** indizierter D1-Lesezugriff auf `sessions` (unvermeidbar).
  4. Danach `RL_SESSION` pro Session, großzügig.
  Überschreitung → `429` + `Retry-After`.
- *Login-Versuche pro IP* (4.5: 20 pro 15 Min) werden **nicht** in D1 gezählt (B-03). Ersatz: eigenes Binding `RL_LOGIN` pro IP, 5 Versuche pro 60 s auf `login/password`, `login/verify`, `register/*`, `password/*`. Das ist kurzfristig strenger, über 15 Min etwas lockerer (max. 75). Abweichung von 4.5, bewusst.
- *Fachliche Limits mit längeren Fenstern* (4.5: 5 Fehlversuche/15 Min pro E-Mail, 3 Mails/Stunde pro E-Mail, globale Mail-Tagesgrenze): in D1. (Umsetzung 2026-12-04: Hinweis-Mails haben einen eigenen Zähler mit 10/Stunde pro Adresse, der weiter zur Tagesgrenze von 200 zählt; die 3/Stunde gelten nur für Code- und Link-Mails.) Das weicht von 6.10 („nur Login-Sperren in D1“) ab. Begründung: Diese Zähler werden nur geschrieben, *nachdem* der Flut-Schutz die Anfrage durchgelassen hat, und Mails sind global gedeckelt – eine Flut kann damit nicht nennenswert D1 schreiben. Alte Einträge räumt ein täglicher Cron auf.
- Server-`ApiError` bekommt `retryAfterSec`, damit 429 einen `Retry-After`-Header senden kann (Follow-up aus dem Fundament).

**Globale Mail-Grenze: 200 pro Tag** (Gmail-Privatkonten erlauben deutlich mehr; bei 2–50 Personen weit ausreichend). Ist sie erreicht: Code-/Reset-Mails werden abgelehnt mit `503 { error: "mail_unavailable" }`, Eintrag im Log.

**Benachrichtigungs-Mails** (statt Push bis SensoryFusion II, A-06/A-09): an den Kontoinhaber bei
- Login über den Passwort-Weg,
- Passwort-Reset,
- neuem Passkey,
- Widerruf einer Session/eines Passkeys von einem anderen Gerät.
Nicht bei normalem Passkey-Login (sonst Mail bei jedem Öffnen der App).

**Erhöhte Berechtigung (A-09).** Eine Session ist für 10 Minuten „frisch bestätigt“ (`elevatedUntil`) nach: Registrierung, Login über Passwort + Mail-Code, oder Passkey-Login. Nur in diesem Fenster darf ein Passkey hinzugefügt werden. Sonst: erst erneut mit Passkey bestätigen oder per Mail-Code (Ablauf „Bestätigung anfordern“).

**Anti-Enumeration im Detail (A-03).**
- *Registrierung starten:* Antwort ist immer gleich (`202 { flowId }`). Auf der Whitelist und noch nicht registriert → Code-Mail. Bereits registriert → Mail „Du hast schon ein Konto – melde dich an oder setze dein Passwort zurück“. Nicht auf der Whitelist → keine Mail. Gleiche Antwortzeit über Dummy-Hash.
- *Passwort-Login:* unbekannte E-Mail und falsches Passwort → identisch `401 { error: "invalid_credentials" }` mit Dummy-Hash. Richtig → `202 { flowId }` + Code-Mail.
- *Passwort vergessen:* immer `202`.
- *Sperren und Mail-Limits verraten nichts:* Zähler werden nur für **bestehende Konten** (Login-Sperre) bzw. nur für **tatsächlich zu versendende Mails** (Mail-Limit pro Adresse) geschrieben – nie für beliebige eingegebene Adressen, damit keine D1-Schreiblast entsteht. Eine gesperrte Passwort-Anmeldung antwortet genauso `401 invalid_credentials`; die Seite erklärt allgemein: „Nach mehreren Fehlversuchen ist die Anmeldung per Passwort kurz gesperrt – mit Face ID geht es immer.“ Ein überschrittenes Mail-Limit pro Adresse antwortet weiterhin `202`, die Seite sagt: „Keine Mail bekommen? In einer Stunde erneut versuchen.“ Nur die **globale** Tagesgrenze antwortet `503 mail_unavailable` – für alle Adressen gleich, verrät also nichts. (Umsetzung 2026-12-04: Ausnahme ist die Bestätigung per Mail-Code (`elevate/start`). Sie braucht eine Session und verrät daher nichts, deshalb antwortet sie beim Limit pro Adresse offen mit `429 { error: "mail_limit" }`.)

**Laufende Abläufe (Registrierung, Passwort-Login, Bestätigung).** Server-seitige Tabelle `auth_flows` mit zufälliger `flowId` (256 Bit, als Hash gespeichert), Zweck, normalisierter E-Mail, Code-Hash, Fehlversuchen, Ablauf (10 Min), bei Registrierung dem bereits berechneten Passwort-Hash. Die `flowId` hält der Client nur im Speicher (kein Cookie, kein Storage). Erst die richtige Code-Eingabe legt Konto bzw. Session an.

**Passwort-Leak-Prüfung (HIBP).** Ist die HIBP-API nicht erreichbar (Timeout 2 s), wird das Passwort **akzeptiert** und ein Log-Ereignis geschrieben – Verfügbarkeit des Logins geht vor, die übrigen Schutzschichten bleiben.

**Geräte-Bezeichnung.** Aus dem User-Agent wird nur ein grobes Label gespeichert (z. B. „iPhone · Safari“, „Windows · Chrome“), nie der volle User-Agent und nie die IP.

**Whitelist & Admin per Skript.** `pnpm whitelist add|remove|list <email>` und `pnpm admin grant|revoke <email>`, jeweils `--local` (Standard) oder `--remote` (ab Deploy). Das Skript schreibt über `wrangler d1 execute` (kennt keine SQL-Parameter). Deshalb wird die E-Mail vorher normalisiert und gegen eine strenge Positivliste geprüft (Buchstaben, Ziffern, `.`, `_`, `%`, `+`, `-`, genau ein `@`, keine Anführungszeichen, kein Semikolon, kein Leerraum, max. 254 Zeichen); alles andere wird abgelehnt, bevor SQL entsteht. Keine Hilfsroute in der API.

**Login-Seiten.** Schlicht aus vorhandenen Tokens und `PageContainer`/`EmptyState`, Texte in `strings.ts`. Seiten: Anmelden (Passkey-Knopf zuerst, „Mit Passwort anmelden“ darunter), Registrieren, Code eingeben, Passkey einrichten (mit iOS-Hinweis „Zum Home-Bildschirm hinzufügen, dann dort mit Face ID anmelden“, A-13), Passwort vergessen, Neues Passwort, Sicherheit (Sessions + Passkeys), „Noch kein Haushalt“ (Platzhalter bis Plan B). Nicht angemeldet → jede Route leitet auf „Anmelden“ um; nach Login zurück auf den ursprünglichen Pfad nur, wenn er relativ und eigen ist (S-07).

**Lokale Entwicklung.**
- `__Host-session` braucht `Secure`. Chrome und Firefox akzeptieren das auf `http://localhost`; Safari nicht → lokales Testen in Chrome/Firefox, Safari erst nach dem Deploy.
- WebAuthn: `rpId = localhost`, Origin = `APP_ORIGIN`.
- Mails gehen auch lokal echt über SMTP, wenn `SMTP_USER`/`SMTP_PASS` gesetzt sind. Fehlen sie, schreibt ein Konsolen-Mailer Betreff und Text ins Terminal (nur lokal; im Produktionsbuild ist das ausgeschlossen). (Umsetzung 2026-12-04: Laufzeit-Gate statt Build-Ausschluss, nur bei `APP_ORIGIN` `http://localhost`; Test: sonst `mail_not_configured`.)
- Tests nutzen einen Fake-Mailer, der Codes/Links abfängt.

## 5. Datenmodell (neue Tabellen, alle Zeiten Unix-ms UTC)

| Tabelle | Inhalt (Kurzform) |
|---|---|
| `users` | `id`, `email` (normalisiert, eindeutig), `password_hash` (Format `v1$<iter>$<salt>$<hash>`), `is_system_admin`, `household_id` (nullable, FK, für Plan B), `role` (nullable), `created_at`, `password_changed_at` |
| `sessions` | `id`, `user_id` (FK, Cascade), `token_hash` (eindeutig), `device_label`, `created_at`, `expires_at`, `last_seen_day`, `elevated_until` |
| `passkeys` | `id`, `user_id` (FK, Cascade), `credential_id` (eindeutig), `public_key`, `counter`, `transports`, `device_label`, `created_at`, `last_used_at` |
| `auth_flows` | `id_hash`, `purpose` (`register` / `login` / `elevate`), `email`, `code_hash`, `attempts`, `payload` (z. B. Passwort-Hash), `expires_at` |
| `webauthn_challenges` | `id`, `challenge`, `purpose`, `user_id` (nullable), `expires_at` |
| `password_resets` | `token_hash`, `user_id`, `expires_at`, `used_at` |
| `whitelist` | `email` (normalisiert, PK), `added_at` |
| `auth_limits` | `key` (z. B. `login:<sha256(email)>`, `mail:<sha256(email)>`, `mail:global:<tag>`), `count`, `window_start`, `locked_until` |

E-Mail-Adressen in `auth_limits` nur als Hash. Abgelaufene Einträge (`auth_flows`, `webauthn_challenges`, `password_resets`, `auth_limits`, abgelaufene `sessions`) entfernt ein täglicher Cron.

## 6. Schnittstellen (`/api/auth/*`)

Öffentlich (alle mit `RL_ANON`): `POST register/start`, `POST register/verify`, `POST login/password`, `POST login/verify`, `POST passkey/login/options`, `POST passkey/login/verify`, `POST password/forgot`, `POST password/reset`.
(Umsetzung 2026-12-04) Turnstile nur auf `register/start`, `login/password` und `password/forgot` (Routen, die Mail oder Passwortprüfung auslösen); die Verify-Routen schützen Flow-ID, Versuchszähler und Limit. `RL_LOGIN` (5 pro 60 s je IP) zusätzlich auf `login/*`, `register/*` und `password/*`; die Passkey-Routen haben nur `RL_ANON`. `register/verify` beantwortet **jeden** Fehlschlag (unbekannte/Attrappen-Flow-ID, falscher oder abgelaufener Code, erschöpfte Versuche) identisch mit `400 invalid_code` (A-03, kein Whitelist-Orakel); `login/verify` behält `flow_expired`, weil Login-Flows erst nach korrektem Passwort existieren.
Mit Session: `GET me`, `POST logout`, `POST elevate/start` + `POST elevate/verify` (Mail-Code), `POST elevate/passkey/options` + `POST elevate/passkey/verify` (Bestätigung per Passkey, eigener Challenge-Zweck `elevate`), `POST passkey/register/options` + `POST passkey/register/verify` (nur erhöht), `GET sessions`, `DELETE sessions/:id`, `GET passkeys`, `DELETE passkeys/:id`.

- Links aus Mails (Reset) öffnen eine Client-Seite; das Token wird erst bei `POST password/reset` verbraucht (A-12).
- Nach Passwort-Reset werden **alle** Sessions des Kontos beendet; danach normal anmelden.
- `register/verify` legt Konto + Session an und setzt das Cookie; die App führt direkt zu „Passkey einrichten“.
- Passkey-Login ohne E-Mail-Eingabe (auffindbare Zugangsdaten / „discoverable credentials“), User-Verification `required`.

## 7. Sicherheit (Abdeckung im Register)

Umgesetzt in diesem Plan, Status danach „umgesetzt“ bzw. „getestet“: A-01, A-02, A-03, A-04, A-05 (Konto-Mails), A-07, A-08, A-09, A-10, A-11, A-12, A-13 (Hinweis-Seite), S-01–S-05, S-07, B-01 (ggf. ohne Turnstile, siehe 4.2), B-03.
Neue Einträge fürs Register:
- **A-14 CLI-Skripte** (Whitelist/Admin): Eingaben gelangen in SQL → strenge Validierung, Tests mit bösartigen Eingaben.
- **A-15 Konsolen-Mailer**: Codes im Terminal → nur ohne SMTP-Zugang und nur bei `APP_ORIGIN` `http://localhost` (Laufzeit-Gate, kein Build-Ausschluss; Umsetzung 2026-12-04); Test, dass ein anderer Ursprung `mail_not_configured` wirft.
- **A-16 HIBP-Ausfall**: Leak-Prüfung entfällt still → Log-Ereignis, übrige Schutzschichten bleiben (akzeptiert).

Weiter offen (später): S-06 (Deploy), A-06 (bleibt akzeptiert), Stufe 2 aus 6.10 (Admin-Plan).

## 8. Was der Builder entscheidet
- Konkrete Grenzwerte für `RL_ANON`/`RL_SESSION` innerhalb der 60-Sekunden-Fenster (Orientierung: anonym ~20/min, Session ~300/min).
- Exponentielle Login-Sperre nach 5 Fehlversuchen (Startdauer, Obergrenze), sofern Passkey-Login unberührt bleibt.
- Mail-Texte (Deutsch, nur Text, ohne Tracking), Aufbau der Seiten innerhalb der vorhandenen Tokens.
- Wie die WebAuthn-Abläufe getestet werden (z. B. Software-Authenticator in Tests, virtueller Authenticator der Chrome-DevTools für den manuellen Durchlauf).
