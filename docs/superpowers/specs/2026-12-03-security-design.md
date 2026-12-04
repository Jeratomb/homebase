# Homebase – Sicherheitskonzept & Angriffsflächen-Register

Stand: 2026-12-03 · Status: Freigegeben (2026-12-03) · **lebendes Dokument**
Baut auf: `2026-12-03-tech-stack-design.md`, `2026-12-03-sensoryfusion-design.md`

## 1. Zweck

Homebase speichert private Daten von Haushalten: Wohnadresse, Einkaufsgewohnheiten,
Tagesrhythmus, Ausgaben. Daraus lässt sich ablesen, wann jemand zu Hause ist und wann
nicht. Das Sicherheitskonzept legt fest:

1. **Grundprinzipien**, die für jeden Code gelten (Abschnitt 2),
2. das **Zugriffsmodell** – wer was darf (Abschnitt 3),
3. die **Login-Abläufe** im Detail (Abschnitt 4),
4. das **Angriffsflächen-Register**: jede bekannte Angriffsfläche mit Bedrohung, Absicherung und Status (Abschnitt 6),
5. den **Prozess**, mit dem neue Angriffsflächen im Lauf des Projekts erfasst und nach demselben Muster abgesichert werden (Abschnitt 7).

## 2. Grundprinzipien

| # | Prinzip | Bedeutung im Code |
|---|---|---|
| P1 | **Schichtenregel: Frontend ↔ API ↔ DB** | Nur die API greift auf D1 zu. Durchgesetzt durch Plattform (Bindings) und Lint-Import-Grenzen. |
| P2 | **Standardmäßig verweigern** | Jede API-Route ist geschützt, außer sie ist ausdrücklich als öffentlich markiert (Login, Registrierung, Einladung annehmen, Health). |
| P3 | **Haushaltstrennung im Fundament** | Die `household_id` kommt immer aus der Session. Module erhalten nur einen an den Haushalt gebundenen Datenzugriff; eine Abfrage ohne Haushaltsfilter ist im Modul-Code nicht formulierbar. |
| P4 | **Jede Eingabe wird validiert** | Zod-Schemas für Body, Params, Query; unbekannte Felder werden verworfen. |
| P5 | **Nie rohes SQL** | Nur Drizzle-Query-Builder bzw. parametrisierte Templates; `sql.raw` per Lint verboten. |
| P6 | **Geheimnisse nur gehasht speichern** | Session-Tokens, Einladungs-Tokens, Mail-Codes, Passwörter liegen nur als Hash in der DB. |
| P7 | **Datensparsamkeit** | Nur speichern, was ein Feature braucht. Standort verlässt das Handy nicht. Keine personenbezogenen Daten in Logs. |
| P8 | **Keine Aufzählung** | Antworten verraten nie, ob eine E-Mail registriert, auf der Whitelist oder eingeladen ist. |
| P9 | **Jedes Feature hat einen Sicherheitsabschnitt** | Neue Konzepte prüfen sich gegen dieses Register (Abschnitt 7). |

## 3. Zugriffsmodell

### 3.1 Rollen

| Rolle | Wer | Darf |
|---|---|---|
| **System-Admin** | Betreiber | Whitelist pflegen (wer Haushalte gründen darf), Admin-Dashboard. **Kein** Zugriff auf Inhalte fremder Haushalte (Listen, Adressen, Ausgaben) – nur auf Verwaltungsdaten (Anzahl Haushalte, Mitglieder-E-Mails). |
| **Haushalts-Gründer** | wer den Haushalt angelegt hat | alles im Haushalt, Mitglieder entfernen, Haushalt löschen, Gründerrolle übertragen |
| **Mitglied** | per Einladung beigetreten | alle Inhalte des Haushalts lesen und bearbeiten, weitere Personen einladen, selbst austreten |

- Eine Person gehört zu **genau einem** Haushalt.
- System-Admin ist eine Eigenschaft des Accounts, unabhängig vom Haushalt. Der Betreiber ist zusätzlich normales Mitglied/Gründer seines eigenen Haushalts.

### 3.2 Wer darf rein? (Entscheidung Betreiber: Variante A)

- **Whitelist** = wer einen **neuen Haushalt gründen** darf. Gepflegt vom System-Admin (bis zum Admin-Dashboard per Kommandozeilen-Skript).
- **Einladung** = Zugang zu **einem bestehenden Haushalt**. Ersetzt die Whitelist für diese Person. Jedes Mitglied kann einladen, aber nur in den eigenen Haushalt.
- Ohne Whitelist-Eintrag und ohne gültige Einladung ist keine Registrierung möglich.

## 4. Login-Abläufe

### 4.1 Gründer-Registrierung (E-Mail auf Whitelist)

```
E-Mail + Passwort wählen → 6-stelliger Code per Mail → Code eingeben
  → „Face ID für künftige Logins aktivieren?“ → Passkey anlegen
  → Haushalt anlegen (Einrichtung, siehe SensoryFusion 4)
```

### 4.2 Registrierung per Einladung

```
Link aus Einladungs-Mail → Formular (E-Mail fest vorgegeben) + Passwort wählen
  → Passkey anlegen → persönliche Einrichtung (Rhythmus)
```
Kein zusätzlicher Mail-Code: Das Anklicken des Links beweist den Zugriff aufs Postfach.

### 4.3 Normaler Login
- **Face ID / Fingerabdruck (Passkey, WebAuthn).**
- **Ausweichweg** (neues Handy, Passkey geht nicht): E-Mail + Passwort + Code per Mail → danach neuen Passkey anlegen.
- **Passwort vergessen:** Link per Mail (einmalig, 30 Min gültig) → neues Passwort → alle anderen Sessions werden abgemeldet.

### 4.4 Technische Festlegungen

| Element | Festlegung |
|---|---|
| Passwort | min. 12 Zeichen, keine weiteren Kompositionsregeln; Prüfung gegen bekannte Datenlecks über Have-I-Been-Pwned-Range-API (k-Anonymität, nur 5 Zeichen des SHA-1-Hashes verlassen den Server) |
| Passwort-Hash | PBKDF2-SHA-256 über WebCrypto, 16-Byte-Salt pro Nutzer. Iterationen: so hoch wie das CPU-Limit (10 ms) bei **wiederholten** Aufrufen zuverlässig erlaubt, max. 100.000 (harte Obergrenze der Workers-Laufzeit), Wert wird gemessen und dokumentiert. Pepper als **HMAC-Hülle** um den PBKDF2-Hash (Rotation offline möglich). Hash-Format mit Versionsangabe, Re-Hash beim nächsten Login. Für unbekannte E-Mails wird ein Dummy-Hash berechnet (gleiche Antwortzeit, A-03). |
| Mail-Code | 6 Ziffern, kryptografisch zufällig, 10 Min gültig, einmalig, max. 5 Versuche, gehasht gespeichert |
| Passkey | WebAuthn mit `@simplewebauthn/server`; User-Verification „required“ (Face ID/PIN Pflicht). Mehrere Passkeys pro Account möglich (mehrere Geräte). |
| Session | 256-Bit-Zufallstoken, in der DB nur als SHA-256-Hash. Cookie `__Host-session`: `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`. 30 Tage Laufzeit, verlängert sich bei Nutzung. Neues Token bei jedem Login. |
| Geräteübersicht | In den Einstellungen sieht jede Person ihre aktiven Sessions und Passkeys und kann sie einzeln widerrufen. |
| Einladungs-Token | 256 Bit, gehasht gespeichert, gebunden an **eine** E-Mail-Adresse, einmalig, 7 Tage gültig, widerrufbar |
| Vergleiche | Tokens/Codes werden in konstanter Zeit verglichen |
| Domain-Bindung | Passkeys sind an die `rpId` gebunden = **voller Host** (z. B. `homebase.<konto>.workers.dev`, nicht `<konto>.workers.dev`). Bei einem späteren Domainwechsel können „Related Origin Requests“ (Safari 18+, Chrome 128+) die alten Passkeys weiter nutzbar machen; sonst greift der Ausweichweg 4.3. |
| WebAuthn-Challenges | serverseitig gespeichert, einmalig, 5 Min gültig, an Ablauf und Person gebunden. Prüfung von exakter Origin, `rpId` und User-Verification. iOS: Optionen **vor** dem Tippen laden, `create()`/`get()` direkt im Tipp-Handler aufrufen. |
| Session-Verlängerung | Ablaufdatum wird höchstens einmal pro Tag aktualisiert (spart D1-Schreibvorgänge, siehe B-03). |
| E-Mail-Normalisierung | Kleinschreibung + Unicode-NFKC, eindeutiger Index auf der normalisierten Form. Punkte und `+`-Zusätze werden **nicht** entfernt. |
| Links aus Mails | Einladungs-, Reset-Links: Ein GET zeigt nur ein Formular, das Token wird erst beim Absenden (POST) verbraucht (Mail-Scanner rufen Links vorab auf). |

### 4.5 Rate-Limits

| Aktion | Grenze |
|---|---|
| Login-Versuche pro E-Mail (nur Passwort-Weg) | 5 pro 15 Min, danach exponentiell wachsende Sperre. **Passkey-Login bleibt immer möglich**, damit ein Angreifer den echten Besitzer nicht aussperren kann. |
| Login-Versuche pro IP | 20 pro 15 Min (Umsetzung siehe Fußnote¹) |
| Code-/Reset-Mails pro E-Mail | 3 pro Stunde (Umsetzung 2026-12-04: Hinweis-Mails haben einen eigenen Zähler mit 10 pro Stunde, der zur Tagesobergrenze zählt) |
| Einladungen pro Haushalt | 10 pro Tag |
| Mails insgesamt | Tagesobergrenze deutlich unter dem Gmail-Limit, damit der Account nicht gesperrt wird |

¹ Umsetzung 2026-12-04 (B-03): Das Limit pro IP läuft über das Rate-Limiting-Binding `RL_LOGIN` mit 5 pro 60 s statt 20 pro 15 Min in D1. Grund: Zähler außerhalb D1 (B-03). Das Binding zählt pro Standort und ist ungenau; die Grenze ist verbindlich, aber nur ein Richtwert. Ein Haushalt hinter einer gemeinsamen IP teilt sich das Budget.

## 5. Geheimnisse (Secrets)

**Das Repo ist öffentlich (Entscheidung Betreiber).** Deshalb gilt ohne Ausnahme: **Keine API-Keys,
Tokens, Passwörter, privaten Schlüssel oder persönlichen Daten im Repo.**

- Lokal: alle Secrets in `.env` (von Wrangler für die lokale Entwicklung gelesen). `.env` und alle `.env.*` stehen in `.gitignore`; einzige Ausnahme ist `.env.example` mit Platzhaltern ohne echte Werte.
- Produktion: Wrangler-Secrets (`wrangler secret put`). CI: GitHub-Actions-Secrets.
- Mehrfache Absicherung gegen versehentliche Commits:
  1. `.gitignore` (oben),
  2. **gitleaks als Pre-Commit-Hook** – blockiert Commits mit erkannten Secrets lokal,
  3. **gitleaks in der CI** – prüft jeden Push und PR,
  4. **GitHub Secret Scanning + Push Protection** (für öffentliche Repos kostenlos) – blockiert Pushes mit bekannten Token-Formaten serverseitig.
- Ist doch ein Secret im Repo gelandet: **sofort rotieren** (das Secret gilt als kompromittiert, auch wenn der Commit gelöscht wird), danach aus der Historie entfernen.
- Öffentlich sind damit auch alle Konzepte und der graphify-Export. Darin stehen keine Adressen, E-Mails oder sonstigen persönlichen Daten.

| Secret | Zweck | Bei Leck |
|---|---|---|
| `SMTP_USER`, `SMTP_PASS` (Gmail-App-Passwort) | Mails versenden (SMTP, `smtp.gmail.com:465`) | App-Passwort im Google-Konto widerrufen, neues erzeugen. Achtung: ein App-Passwort erlaubt vollen Postfachzugriff, nicht nur Versand (siehe L-05). |
| `VAPID_PRIVATE_KEY` | Web Push signieren | neues Schlüsselpaar → alle Geräte registrieren Push neu |
| `PASSWORD_PEPPER` | Passwort-Hash | Rotation nur über Re-Hash beim Login; Version im Hash-Format |
| `CLOUDFLARE_API_TOKEN` (CI) | Deploy | in Cloudflare widerrufen. Token-Rechte gelten kontoweit, deshalb läuft Homebase in einem **eigenen Cloudflare-Konto nur für diese App**. |

## 6. Angriffsflächen-Register

Status: **geplant** = Absicherung festgelegt, noch nicht gebaut · **umgesetzt** · **getestet** · **akzeptiert** = bewusst nicht weiter abgesichert, mit Begründung.

### 6.1 Login & Konten

| ID | Angriffsfläche | Bedrohung | Absicherung | Status |
|---|---|---|---|---|
| A-01 | Login | Passwörter durchprobieren | Rate-Limits (4.5), Passkey als Standard | getestet |
| A-02 | Login | Passwörter aus fremden Datenlecks | Leak-Prüfung beim Setzen (HIBP), Mail-Code als zweiter Faktor beim Passwort-Login | getestet |
| A-03 | Login, Registrierung, Reset | Herausfinden, welche E-Mails registriert sind | Einheitliche Antworten und gleiche Antwortzeiten (P8) | getestet |
| A-04 | Mail-Code | Code erraten | 6 Ziffern, 5 Versuche, 10 Min | getestet |
| A-05 | Mail-Versand | Mail-Bombing an fremde Adressen, Sperre des Gmail-Accounts | Rate-Limits pro E-Mail, Haushalt und global | getestet |
| A-06 | Passwort-Reset, Ausweich-Login | Übernahme über kompromittiertes Postfach (Postfach allein reicht für Reset + Login) | Benachrichtigung an alle Geräte und Mitglieder bei neuem Login/Passwortwechsel; Geräteübersicht zum Widerrufen. **Entscheidung Betreiber: Restrisiko akzeptiert** (Alternativen: Freigabe durch anderes Mitglied, Nur-Passkey-Modus). Empfehlung an Nutzer: 2FA aufs eigene Mail-Postfach. | akzeptiert |
| A-07 | Passkey | Phishing, Diebstahl | Passkeys sind domaingebunden und phishing-resistent; User-Verification Pflicht | getestet |
| A-08 | DB-Diebstahl | Passwörter knacken | PBKDF2 + Salt + Pepper (Pepper liegt nicht in der DB) | getestet |
| A-09 | Passkey hinzufügen | Gestohlene Session legt eigenen Passkey an und behält Zugang | Neuer Passkey erfordert frische Bestätigung (bestehender Passkey oder Mail-Code); Benachrichtigung an alle Geräte | getestet |
| A-10 | WebAuthn | Wiederverwendete/fremde Challenges, falsche Origin | Challenge-Regeln aus 4.4; Tests | getestet |
| A-11 | E-Mail-Varianten | Doppelte Accounts, Umgehung von Whitelist/Einladungsbindung über Groß-/Kleinschreibung oder Unicode | Normalisierung (4.4) | getestet |
| A-12 | Links aus Mails | Mail-Scanner verbrauchen Einladungs-/Reset-Token | Token erst bei POST verbrauchen | getestet |
| A-13 | iOS: Safari vs. installierte App | Links aus Mails öffnen in Safari, getrennter Cookie-Speicher → Session im falschen Kontext | Registrierung endet in Safari mit „Passkey anlegen → zum Home-Bildschirm hinzufügen → in der App mit Face ID anmelden“; Push-Erlaubnis nur in der installierten App | umgesetzt |
| A-14 | CLI-Skripte (Whitelist/Admin) | E-Mail-Eingabe gelangt in SQL über `wrangler d1 execute` (keine Parameter) | Normalisierung + strenge Positivliste vor dem SQL, max. 254 Zeichen; Tests mit bösartigen Eingaben (Anführungszeichen, Semikolon, Leerraum, Zeilenumbruch, NUL) und Paritätstest zur API-Normalisierung | getestet |
| A-15 | Konsolen-Mailer | Codes/Links erscheinen im Terminal statt per Mail | **Laufzeit-Gate, kein Build-Ausschluss:** nur wenn die SMTP-Zugangsdaten fehlen **und** `APP_ORIGIN` `http://localhost` ist; der Deploy-Ursprung ist `https`. Test beweist, dass ein anderer Ursprung ohne SMTP-Werte `mail_not_configured` wirft. Der Code ist im Produktionsbuild enthalten, aber dort nicht erreichbar. | getestet |
| A-16 | HIBP-Ausfall | Leak-Prüfung entfällt still bei Timeout/Fehler | Registrierung/Reset bleiben möglich; Log-Ereignis `hibp_unavailable` (ohne Passwortdaten); übrige Schutzschichten (Mail-Code, Rate-Limits, Hash) bleiben. **Akzeptiert.** Test: Ausfall liefert `null` und loggt. | akzeptiert |


### 6.1a Restrisiken aus dem Plan „Konten & Login“ (akzeptiert, 2026-12-04)

- **Zeitunterschiede.** Die Zweige der Anti-Enumeration (unbekannte vs. bekannte Adresse, falsches Passwort vs. unbekanntes Konto) unterscheiden sich durch D1-Roundtrips messbar. Begrenzt durch Turnstile und `RL_LOGIN`.
- **Dauerhafte Sperr-Eskalation.** Ein Angreifer kann den Passwort-Login eines Kontos durch ständiges Weiterprobieren dauerhaft rund 60 Minuten gesperrt halten. Der Passkey-Login funktioniert immer (so gewollt).
- **`passkey/login/options` ohne Turnstile.** Jeder Aufruf schreibt eine Zeile in D1 (Challenge). Begrenzt durch `RL_ANON` und das tägliche Aufräumen.
- **Turnstile auf `workers.dev`** ist bis zum Deploy ungeprüft (lokal nur mit Testschlüsseln verifiziert).

### 6.2 Sessions

| ID | Angriffsfläche | Bedrohung | Absicherung | Status |
|---|---|---|---|---|
| S-01 | Session-Cookie | Diebstahl per Skript (XSS) | `HttpOnly`, strenge CSP (F-01) | getestet |
| S-02 | Session | Fremde Aktionen unterschieben (CSRF) | `SameSite=Strict` + Origin-Prüfung bei schreibenden Requests | getestet |
| S-03 | Session | Session-Fixation | neues Token bei jedem Login | umgesetzt |
| S-04 | Verlorenes Handy | Fremder nutzt offene App | Widerruf von einem anderen Gerät; Gerätesperre des Handys | getestet |
| S-05 | Session-Token in DB | DB-Leck → Sessions übernehmen | nur Hash gespeichert | getestet |
| S-06 | Andere Worker im selben Konto | `<konto>.workers.dev` ist eine gemeinsame „Site“ → `SameSite` trennt Vorschau/Produktion/andere Worker nicht | Exakte Host-Prüfung der Origin; keine fremden/experimentellen Worker im Homebase-Konto | geplant |
| S-07 | Weiterleitungen | Open Redirect über `?next=` oder Klick auf Push | Nur relative, eigene Pfade erlaubt | getestet |

### 6.3 Haushalte & Einladungen

| ID | Angriffsfläche | Bedrohung | Absicherung | Status |
|---|---|---|---|---|
| H-01 | Alle Modul-Routen | Haushalt A liest/ändert Daten von Haushalt B (IDOR) | P3; zufällige, nicht ratbare IDs; **automatischer Test pro Route**: fremder Haushalt → 404 | geplant |
| H-02 | Einladungslink | Weitergeleitete Mail, Fremder tritt bei | Token an E-Mail gebunden, einmalig, 7 Tage, widerrufbar | geplant |
| H-03 | Einladungen | Spam an beliebige Adressen über unseren Gmail-Account | 10 Einladungen/Tag/Haushalt, globale Mail-Obergrenze | geplant |
| H-04 | Rollen | Mitglied entfernt Gründer / übernimmt Haushalt | Rollenprüfung serverseitig; Gründerrechte nur übertragbar durch den Gründer | geplant |
| H-05 | Austritt/Entfernung | Entferntes Mitglied hat noch Zugriff | Beim Entfernen alle Sessions **und Push-Subscriptions** der Person ungültig; Haushaltszugehörigkeit wird bei jedem Request aus der DB gelesen | geplant |
| H-06 | Mitglieds-Account | Ein Mitglied lädt heimlich Fremde ein | Alle Mitglieder werden über Einladungen und Beitritte benachrichtigt; jedes Mitglied kann offene Einladungen zurückziehen; Gründer kann Mitglieder entfernen | geplant |
| H-07 | Haushalt löschen | Gründer löscht Daten aller Mitglieder; Time Travel kann nur die ganze DB zurücksetzen | Löschen mit 7 Tagen Wartezeit, Benachrichtigung aller Mitglieder, in dieser Zeit rückgängig machbar | geplant |

### 6.4 API

| ID | Angriffsfläche | Bedrohung | Absicherung | Status |
|---|---|---|---|---|
| I-01 | Datenbankzugriffe | SQL-Injection | P5 | geplant |
| I-02 | Request-Bodies | Unerwartete Felder (Mass Assignment), z. B. `household_id` oder `role` mitschicken | Zod `strict`, Felder wie `household_id` werden nie aus dem Request übernommen | geplant |
| I-03 | Neue Routen | Auth-Prüfung vergessen | P2: Default geschützt; Test, der alle registrierten Routen ohne Session aufruft und 401 erwartet | geplant |
| I-04 | Request-Flut, Bots | Gratis-Kontingent aufbrauchen, DB belasten | Gestufte Abwehr (Abschnitt 6.10) | geplant |
| I-05 | Fehlermeldungen | Interna verraten (Stacktraces, SQL) | Zentraler Fehler-Handler, nach außen nur generische Meldungen + Fehler-ID | geplant |
| I-06 | Admin-Routen | Missbrauch durch normales Konto | Rollenprüfung serverseitig; Admin-Aktionen erfordern frische Face-ID-Bestätigung (≤ 5 Min); Admin-Aktionen werden protokolliert | geplant |

### 6.5 Frontend & PWA

| ID | Angriffsfläche | Bedrohung | Absicherung | Status |
|---|---|---|---|---|
| F-01 | Nutzertexte (Listeneinträge, Namen) | Eingeschleuster Code (XSS) | React escaped standardmäßig; `dangerouslySetInnerHTML` per Lint verboten; CSP ohne `unsafe-inline` für Skripte | geplant |
| F-02 | Links (z. B. Wunschliste, später) | `javascript:`-Links | Nur `http(s)`-URLs erlaubt (Zod), Links mit `rel="noopener noreferrer"` | geplant |
| F-03 | Einbettung in fremde Seiten | Clickjacking | CSP `frame-ancestors 'none'` | geplant |
| F-04 | Service-Worker-Cache | Persönliche Daten bleiben auf dem Gerät, veraltete Daten | Cache nur für App-Hülle (HTML/JS/CSS/Icons), API-Antworten werden nicht vom Service Worker gecacht; bei Logout Caches leeren | geplant |
| F-05 | Service Worker | Kompromittierter/alter SW bleibt aktiv | SW nur von eigener Origin, Update-Prüfung bei jedem Start | geplant |
| F-06 | Browser-Cache | API-Antworten mit persönlichen Daten im HTTP-Cache | `Cache-Control: no-store` auf `/api/*` | geplant |

### 6.6 Push-Benachrichtigungen

| ID | Angriffsfläche | Bedrohung | Absicherung | Status |
|---|---|---|---|---|
| N-01 | Push-Inhalt | Private Infos auf dem Sperrbildschirm | Push-Text ohne Details: „3 Sachen sind wohl alle“, keine Adressen, keine Beträge | geplant |
| N-02 | Push-Subscription | Endpoint-URL vom Client → Server ruft beliebige URL auf (SSRF) | Endpoint-Host gegen Liste bekannter Push-Dienste prüfen (Apple, Google, Mozilla, Microsoft) | geplant |
| N-03 | VAPID-Schlüssel | Fremde schicken Pushs im Namen der App | Privater Schlüssel nur als Secret | geplant |
| N-04 | Fremde Subscription | Subscription eines anderen Nutzers registrieren | Subscription immer an die Session gebunden | geplant |
| N-05 | Alte Subscriptions | Ausgeloggte/entfernte Personen bekommen weiter Haushalts-Pushs | Subscription hängt an der Session: Löschen bei Logout, Session-Widerruf, Entfernung und bei Antwort 404/410 vom Push-Dienst | geplant |
| N-06 | Cron-Grenzen | Gratis-Plan: max. 50 externe Aufrufe pro Durchlauf → Erinnerungen fallen still aus | Versand in Paketen mit Fortsetzungsmarke; SMTP-Verbindung pro Durchlauf wiederverwenden und VAPID-Signatur (bis 24 h) zwischenspeichern | geplant |

### 6.7 Standort, Adresse & Muster (Datenschutz)

| ID | Angriffsfläche | Bedrohung | Absicherung | Status |
|---|---|---|---|---|
| D-01 | Wohnadresse | Abfluss → Einbruch, Stalking | Nur Haushaltsmitglieder; nicht in Logs. Das Admin-Dashboard zeigt keine Inhalte. **Ehrlich kommuniziert:** Der Betreiber hat über Cloudflare technisch Zugriff auf die Datenbank. | geplant |
| D-02 | Einkaufs- und Tagesmuster | Ablesen, wann niemand zu Hause ist | wie D-01; Muster nie haushaltsübergreifend (SensoryFusion Anti-Ziel) | geplant |
| D-03 | Standort | Bewegungsprofil | Standort verlässt das Handy nicht, nur Laden-ID | geplant |
| D-04 | Externe Dienste | Weitergabe von Daten an Dritte | Aufrufe vom Server, nicht vom Handy (außer Kartenkacheln); Koordinaten an Overpass gerundet (~100 m); User-Agent ohne persönliche Daten | geplant |
| D-05 | Konto/Haushalt löschen | Daten bleiben liegen | Löschfunktion entfernt alle personenbezogenen Daten; Haushalt-Löschen löscht alle Haushaltsdaten | geplant |
| D-06 | Logs | Personenbezogene Daten / Tokens in Logs | Logger mit Feld-Whitelist; keine Bodies, keine Cookies, keine E-Mails | geplant |
| D-07 | Ausgehende Mails | Header-Injection, Phishing-Inhalte über Haushalts-/Personennamen in Mails von der App-Adresse | Feste Vorlagen; Nutzertext HTML-escaped; Zeilenumbrüche abgelehnt; Header nach RFC 2047 kodiert | geplant |
| D-08 | Mitglied entfernt / Konto gelöscht | Daten der Person bleiben zuordenbar | Persönliche Daten (Arbeitszeiten, Sessions, Passkeys, Subscriptions) werden gelöscht; Käufe und Antworten bleiben beim Haushalt, anonymisiert als „ehemaliges Mitglied“ | geplant |

### 6.8 Uploads (sobald Bilder kommen)

| ID | Angriffsfläche | Bedrohung | Absicherung | Status |
|---|---|---|---|---|
| U-01 | Datei-Upload | Präparierte Dateien (SVG mit Skript, HTML) | Nur JPEG/PNG/WebP; Prüfung der Datei-Signatur (nicht nur Endung); Auslieferung mit `Content-Type` fest + `X-Content-Type-Options: nosniff` + `Content-Disposition` | geplant |
| U-02 | Datei-Upload | Riesige Dateien | Größenlimit serverseitig (< 2 MB, D1-Grenze) | geplant |
| U-03 | Fotos | GPS-Daten in EXIF | Verkleinerung auf dem Gerät entfernt Metadaten (Neu-Kodierung); Server prüft | geplant |
| U-04 | Datei-Abruf | Fremder Haushalt ruft Datei ab | Abruf nur über authentifizierte Route mit Haushaltsprüfung | geplant |

### 6.9 Lieferkette, Accounts & Betrieb

| ID | Angriffsfläche | Bedrohung | Absicherung | Status |
|---|---|---|---|---|
| L-01 | npm-Abhängigkeiten | Kompromittiertes Paket | Wenige Abhängigkeiten; Lockfile; `pnpm audit` in CI; Renovate/Dependabot; neue Pakete bewusst prüfen | geplant |
| L-02 | GitHub Actions | Kompromittierte Action stiehlt Secrets | Actions auf Commit-SHA pinnen; minimale `permissions`; Secrets nur im Deploy-Job | geplant |
| L-03 | Cloudflare-Account | Übernahme → alles weg | 2FA (Passkey/Authenticator); API-Token minimal berechtigt | geplant |
| L-04 | GitHub-Account | Code manipulieren | 2FA; Branch-Schutz für `main` (öffentliches Repo: kostenlos verfügbar) | geplant |
| L-05 | Gmail-Account der App | Mitlesen von Login-Codes und Einladungslinks im Ordner „Gesendet“, Mails im Namen der App | 2FA am Google-Konto; Versand per SMTP mit **App-Passwort** (Entscheidung Betreiber 2026-12-03, statt Gmail-API/OAuth: einfachere Einrichtung, funktioniert lokal sofort). Restrisiko: Das App-Passwort erlaubt vollen Postfachzugriff – das Postfach dient nur der App, das Passwort liegt nur in `.env`/Wrangler-Secrets und ist jederzeit widerrufbar. Gesendete Mails löscht ein **Google-Apps-Script** im Gmail-Konto stündlich (kostenlos, läuft bei Google). | geplant |
| L-06 | Secrets im **öffentlichen** Repo | Versehentlicher Commit → sofort weltweit lesbar | Vierfach-Absicherung aus Abschnitt 5; Rotation bei Leck | geplant |
| L-07 | Datenverlust | Fehlerhafte Migration, versehentliches Löschen | D1 Time Travel (Gratis-Plan: 7 Tage; stellt immer die **ganze** DB wieder her). Migrationen auf Produktion nur mit manueller Freigabe. | geplant |
| L-08 | Verlust des Cloudflare-Kontos oder der DB | Time-Travel-Verlauf geht mit der DB verloren → Totalverlust | Täglicher, **verschlüsselter Export** außerhalb des Kontos (GitHub-Actions-Artefakt); Schlüssel nur beim Betreiber (Passwortmanager), nicht in GitHub | geplant |
| L-09 | Gmail-App-Passwort | Wird ungültig (Passwortwechsel beim Google-Konto, 2FA deaktiviert, von Google widerrufen) → Login-Ausweichweg, Reset, Einladungen fallen aus | Täglicher Health-Check; bei Fehler Alarm im Admin-Dashboard + Push an Admin | geplant |
| L-10 | Versions-Vorschau-URLs | Alte Worker-Versionen bleiben unter eigenen URLs erreichbar, mit Zugriff auf die Produktions-DB | `preview_urls = false` in der Wrangler-Konfiguration, CI prüft das | geplant |

### 6.10 Bots, Request-Fluten, DDoS

**Grundsatz (Vorgabe Betreiber):** Angriffe werden geblockt, aber ein Gerät, das wegen eines
Fehlers zu viele Anfragen schickt, wird nur gebremst, nie bestraft.

| Ebene | Maßnahme |
|---|---|
| Netzwerk | Cloudflare fängt volumetrische DDoS-Angriffe automatisch ab (alle Pläne). |
| Unterscheidung | Gültige Session = vermutlich eigenes Gerät (großzügiges Limit pro Session). Ohne/ungültige Session = unbekannt (strenges Limit pro IP). |
| Eigenes Gerät | Stufe 1: `429` + `Retry-After`, App wartet automatisch. Stufe 2: Session einige Minuten gedrosselt, Hinweis in der App. **Nie** Sperre oder Logout wegen Menge. Eintrag im Admin-Dashboard. |
| Unbekannt | Stufe 1: `429`. Stufe 2: IP für Minuten gesperrt, bei Wiederholung länger (aber nie dauerhaft – Mobilfunk-IPs werden geteilt). Eintrag im Admin-Dashboard. |
| Früh abweisen | Ungültige Cookies, unbekannte Routen, Scanner-Muster (viele 404, viele verschiedene E-Mails pro IP) werden abgewiesen, **bevor** die DB berührt wird. |
| Selbstschutz der App | Gleiche Anfragen zusammengefasst, Wiederholungen mit wachsender Pause, nach vielen Fehlern pausiert die App selbst. |
| Bots bei Login/Registrierung | Cloudflare Turnstile (kostenlos, meist unsichtbar). |
| Zähler | Nicht in D1 (sonst kann eine Flut das tägliche D1-Schreibkontingent aufbrauchen und Logins für alle blockieren), sondern über das Workers-Rate-Limiting-Binding bzw. In-Memory; nur Login-Sperren in D1, mit Aufräumen alter Einträge. |

| ID | Angriffsfläche | Bedrohung | Absicherung | Status |
|---|---|---|---|---|
| B-01 | Öffentliche Routen | Bots, Credential-Stuffing | Turnstile (register/start, login/password, password/forgot), `RL_LOGIN` auf login/*, register/*, password/*, `RL_ANON` auf Passkey-Routen | getestet |
| B-02 | Alle Routen | Request-Flut | Gestufte Abwehr (oben) | geplant |
| B-03 | D1-Schreibkontingent | Flut erzeugt Schreibvorgänge (Zähler, Session-Verlängerung) → DB für alle blockiert | Zähler außerhalb D1, Session-Verlängerung max. 1×/Tag | umgesetzt |
| B-04 | Tageskontingent Requests | Auch abgewiesene Anfragen zählen gegen 100.000/Tag; ohne eigene Domain kein Blocken **vor** dem Worker | **Entscheidung Betreiber: vorerst `*.workers.dev`, Restrisiko akzeptiert** (Ausfall bis 00:00 UTC, keine Kosten). Mit späterer eigener Domain: Cloudflare-WAF- und Rate-Limit-Regeln davor. | akzeptiert |

## 7. Prozess: neue Angriffsflächen

1. **Jedes neue Konzept** (Modul, Feature) bekommt einen Abschnitt „Sicherheit“ mit: neue Daten, neue Eingänge (Routen, Uploads, externe Dienste), neue Rollenrechte.
2. Jede neue Angriffsfläche bekommt eine **ID** im passenden Bereich dieses Registers, mit Bedrohung, Absicherung, Status.
3. Absicherungen werden **wo möglich als Test** umgesetzt (z. B. H-01, I-03), damit sie nicht wieder kaputtgehen.
4. Bei Code-Reviews wird geprüft, ob eine Änderung eine Angriffsfläche berührt, die nicht im Register steht.
5. Status-Änderungen (geplant → umgesetzt → getestet) werden hier nachgezogen.

## 8. Zu verifizieren, bevor gebaut wird

- **CPU-Limit:** Der Gratis-Plan erlaubt 10 ms CPU pro Request. PBKDF2 mit 100.000 Iterationen könnte das überschreiten. Muss in einem kurzen Test gemessen werden. Falls zu langsam: Iterationen senken und dafür die Kompensation (Pepper, Rate-Limits, Passkey als Standard) dokumentieren.
- **Workers-Rate-Limiting-Binding** im Gratis-Plan verfügbar? Sonst In-Memory-Zähler pro Isolate (ungenauer).
- **Turnstile** auf `*.workers.dev`-Hostnamen nutzbar?
- **Gmail per SMTP:** Versand aus dem Worker über `cloudflare:sockets` (z. B. `worker-mailer`) an `smtp.gmail.com:465` mit TLS testen – lokal und nach dem Deploy. Tägliches Versandlimit des Kontos prüfen.

## 8a. Claudes Entscheidungen aus der Sicherheitsprüfung (korrigierbar)

- **Einladung an jemanden, der schon in einem Haushalt ist:** Er muss den alten Haushalt erst verlassen; die Einladung zeigt das an.
- **Gründer löscht Konto:** Gibt es weitere Mitglieder, muss die Gründerrolle vorher übertragen werden; sonst wird der Haushalt (mit Wartezeit, H-07) gelöscht.
- **E-Mail-Adresse ändern:** in v1 nicht möglich. Später nur mit Bestätigung von alter **und** neuer Adresse.
- **Annahme zur Größe:** bis ca. 20 Haushalte / 50 Personen. Darüber werden Cron, Mails und Limits neu bewertet.
- **Eigenes Cloudflare-Konto** nur für Homebase.

## 9. Offen für den Builder

- Konkrete CSP-Direktiven (inkl. OpenFreeMap-Kacheln), genaue Sperrzeiten.
- Liste der erlaubten Push-Dienst-Hosts aktuell halten.
- Struktur des Admin-Protokolls.
