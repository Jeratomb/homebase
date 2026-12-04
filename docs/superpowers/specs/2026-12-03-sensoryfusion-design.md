# Homebase – SensoryFusion (intelligente Einkaufsliste)

Stand: 2026-12-03 · Status: Freigegeben (2026-12-03)
Baut auf: `2026-12-03-tech-stack-design.md`

## 1. Worum es geht und warum

**Fokus der App ist die Einkaufsliste.** Man konsumiert viel und verliert dabei
zunehmend den Überblick. Homebase soll deshalb nicht noch eine Listen-App sein, sondern
ein Feature bieten, das außergewöhnlich gut ist: eine Einkaufsliste, die **den Rhythmus
eines Haushalts lernt** und im richtigen Moment mit einfachen **Ja/Nein-Fragen** nachhakt.

Der Arbeitsname dafür ist **SensoryFusion**: Signale wie Einkäufe, Antworten, Zeitpunkte
und Ort (falls die App offen ist) werden zu einem Bild zusammengeführt. Daraus entstehen
Vorschläge wie „Milch hattet ihr seit 8 Tagen nicht – ist noch welche da?“.

Termine, Wunschliste und Upcoming Events bleiben Teil von Homebase. Sie sind Basis-Module
für die Koordination im Haushalt und bekommen eigene, spätere Konzepte (siehe 9).

## 2. Ziele, Nicht-Ziele, Anti-Ziele

**Ziele**
- Der Nutzer stellt so gut wie nichts ein: eine kurze Einrichtung, danach nur Ja/Nein-Antworten.
- Die App lernt pro Haushalt den Kaufrhythmus jedes Artikels und den Einkaufsrhythmus der Personen.
- Anfangs fragt sie öfter nach, später seltener und treffsicherer.
- Karte mit den eigenen Läden, Entfernung, eigener Bewertung und Einkaufshäufigkeit.
- Auswertung: wie viel der Haushalt ausgibt und wo.
- 0 € laufende Kosten, keine Zahlungsdaten (Vorgabe aus dem Tech-Stack).

**Nicht-Ziele (vorerst)**
- Automatische Erkennung beim Betreten eines Ladens (ginge nur mit nativer App, siehe 3).
- Mikrofon/Geräuscherkennung.
- Verbindungen zu Läden (Sortiment, Lidl Plus, Rewe-eBon).
- Angebote/Prospekte in der Nähe (keine legale, kostenlose Quelle).
- Google-Bewertungen (Places API verlangt ein Abrechnungskonto).
- Spartipps pro Produkt (bräuchte Preise pro Produkt und Laden).

**Anti-Ziele** (wäre ein Fehlschlag, selbst wenn es funktioniert)
- **Nervige Fragen.** Werden die Fragen ignoriert, lernt die App nichts mehr. Ein Fehlschlag wären daher zu viele Pushs, Fragen zur falschen Zeit oder Fragen zu Dingen, die offensichtlich noch da sind.
- **Vermischte Haushalte.** Lernerkenntnisse, Muster oder Daten eines Haushalts dürfen niemals einen anderen beeinflussen oder für ihn sichtbar sein. Es gibt kein gemeinsames Modell über alle Haushalte.
- **Eine Black Box.** Jeder Vorschlag muss sich in einem Satz begründen lassen („seit 8 Tagen nicht gekauft, sonst alle 6 Tage“).

## 3. Plattform-Grenzen und betrachtete Ansätze

Homebase ist eine Web-App auf dem Home-Bildschirm (PWA). Auf dem iPhone heißt das:

| Fähigkeit | PWA | Konsequenz |
|---|---|---|
| Standort im Hintergrund / Geofencing | ❌ nicht möglich | keine automatische „Du bist im Laden“-Erkennung |
| Standort bei offener App | ✅ | Laden-Erkennung beim Öffnen und beim Abschließen eines Einkaufs |
| Mikrofon im Hintergrund | ❌ | verworfen |
| Web Push | ✅ ab iOS 16.4, nur installiert | Erinnerungen und Fragen |
| Aktions-Buttons in Push-Nachrichten | ❌ iOS / ✅ Android | Einheitlich ohne Buttons: Tippen öffnet die App, die Ja/Nein-Fragen erscheinen dort als Pop-up. *(Claudes Entscheidung: eine gebündelte Nachricht kann ohnehin nicht pro Artikel beantwortet werden.)* |
| Stille Pushs / Benachrichtigung zurückziehen | ❌ iOS | Jeder Push muss sichtbar sein; eine zugestellte Nachricht bleibt in der Mitteilungszentrale. Ist die Frage schon beantwortet, zeigt die App beim Antippen „Hat X schon beantwortet“. |

**Betrachtete Ansätze für die Auslöser:**

| Ansatz | Abwägung | Entscheidung |
|---|---|---|
| A: PWA + Kurzbefehle-Automationen pro Laden | Ortung beim Betreten möglich, aber jeder Laden muss vom Nutzer selbst in Kurzbefehle eingerichtet werden (Apple erlaubt kein automatisches Anlegen) | verworfen, widerspricht „der Nutzer stellt nichts ein“ |
| B: Native App (Expo) mit Hintergrund-Ortung | Volle Automatik; iPhone ohne App Store kostet 99 €/Jahr (Apple-Entwicklerkonto) | verworfen, widerspricht der 0-€-Vorgabe; als spätere Hülle möglich |
| **C: Vorhersage statt Ortung** | Die App lernt, wann eingekauft wird, und fragt kurz vorher; Ortung nur bei offener App | **Gewählt** |

Die gesamte Logik (Lernen, Vorhersagen, Fragen) liegt auf dem Server. Ein späterer
Wechsel auf eine native Hülle (B) ändert nur die Auslöser, nicht das Herzstück.

## 4. Einrichtung (erster Start)

**Wer einen Haushalt gründet:** Login → Code per Mail → Face ID (siehe Sicherheitskonzept) →
**Haushalt anlegen** → **Adresse & Läden** → **Rhythmus** → **Mitglieder einladen** (optional) → Push erlauben.

**Wer eingeladen wird:** Link in der Einladungs-Mail → Account anlegen (direkt dem Haushalt
zugeordnet) → Face ID → **Rhythmus** (persönlich) → Push erlauben. Adresse und Läden hat
der Haushalt schon.

```
┌─────────────────────────────┐   ┌─────────────────────────────┐
│ Wo wohnt ihr?               │   │ Wann arbeitest du meistens? │
│ [Musterstr. 5, …         ▾] │   │ Mo Di Mi Do Fr ◻Sa ◻So      │
│                             │   │ von [08:00]  bis [17:00]    │
│ 🔍 12 Läden im Umkreis      │   │ ◻ keine festen Zeiten       │
│    von 5 km gefunden        │   ├─────────────────────────────┤
│ ☑ Rewe, Hauptstr. (1,2 km)  │   │ Wie oft gehst du einkaufen? │
│ ☑ Aldi, Bahnhofstr. (2,0 km)│   │ ( ) seltener als 1× / Woche │
│ ☐ Edeka, … (4,8 km)         │   │ ( ) 1× pro Woche            │
│       [Das sind meine Läden]│   │ (•) 2–3× pro Woche          │
└─────────────────────────────┘   │ ( ) fast täglich            │
                                  │              [Los geht's]   │
                                  └─────────────────────────────┘
```

- **Adresse gehört zum Haushalt**, nicht zur Person. Wer einem bestehenden Haushalt beitritt, überspringt diesen Schritt.
- **Adresssuche:** OpenStreetMap Nominatim, **Suche erst beim Absenden** (Nominatim verbietet Autovervollständigung beim Tippen), Ergebnisliste zum Auswählen.
- **Ladensuche:** OpenStreetMap Overpass, Umkreis 5 km. Kategorien: Supermarkt, Discounter, Bäcker, Drogerie, Getränkemarkt. Ergebnis: Name, Adresse, Koordinaten, Öffnungszeiten (falls vorhanden).
- Externe Dienste können zeitweise ablehnen (Workers teilen sich IP-Adressen mit anderen Cloudflare-Kunden). Die Ladensuche braucht deshalb Wiederholungsversuche und einen Ausweg: „Später erneut suchen“ oder Laden manuell per Suche hinzufügen.
- Gefundene Läden werden **beim Haushalt gespeichert** und etwa monatlich aktualisiert. Die externen Dienste werden nur dabei abgefragt, nicht bei jedem Seitenaufruf.
- Läden lassen sich später auf der Karte an- und abwählen oder per Suche ergänzen.
- **Arbeitszeiten gehören zur Person** (jeder hat seinen eigenen Feierabend), die **Einkaufshäufigkeit** ebenfalls. Alles ist jederzeit in den Einstellungen änderbar.
- Aus Arbeitszeiten und Häufigkeit entsteht das **Startmuster**: wahrscheinliche Einkaufstage und ein Fragezeitpunkt kurz nach Feierabend. Bei „keine festen Zeiten“ wird ein neutraler Abendzeitpunkt verwendet.

## 5. Einkaufsliste

- Eine gemeinsame Liste pro Haushalt. Jeder trägt ein, was er braucht.
- **Eingabe:** Freitext. Beim Tippen kommen Vorschläge **nur aus den eigenen Haushalts-Artikeln**. **Open Food Facts** (kostenlose, offene Produktdatenbank für Markenprodukte) wird nur bei einer ausdrücklichen Suche („Im Produktkatalog suchen“) oder später beim Barcode-Scan abgefragt (Limit ca. 10 Anfragen/Minute, kein Suchen-beim-Tippen erlaubt). Ergebnisse werden gespeichert, mit ODbL-Quellenangabe.
- **Menge:** optional, Standard 1. Der Rhythmus wird pro Einheit gerechnet (2× Milch ≈ doppelt so lange). *(Claudes Entscheidung)*
- **Entfernen ohne Kauf** (Wischen) ist etwas anderes als Abhaken: Es entsteht kein Kauf.
- **Artikel vs. Produkt:** Der Rhythmus wird pro **Haushalts-Artikel** gelernt (z. B. „Milch“), nicht pro exaktem Produkt („Weihenstephan H-Milch 3,5 %“). Ein Open-Food-Facts-Produkt kann einem Artikel als Detail zugeordnet werden. *(Claudes Entscheidung: sonst zerfällt der Rhythmus auf viele Varianten.)*
- Abhaken = gekauft, mit Zeitstempel und Person.
- **Laden-Modus:** Ist die App offen und der Standort zeigt einen gespeicherten Laden, zeigt die Liste oben „Du bist bei Rewe“. Der Einkauf wird diesem Laden zugeordnet.
- **Standort verlässt nie das Handy.** Der Abgleich mit den gespeicherten Läden passiert auf dem Gerät; an den Server geht nur die Laden-ID. Koordinaten von Personen werden nicht gespeichert. *(Claudes Entscheidung, Datenschutz)*
- Ob iOS die Standortfreigabe in installierten Web-Apps bei jedem Öffnen neu abfragt, muss auf einem echten Gerät getestet werden.
- Aktualisierung zwischen Geräten per Polling (Tech-Stack 4.5).

## 6. Pop-up nach dem Einkauf

**Was ein Einkauf ist** *(Claudes Entscheidung)*: Ein Einkauf gehört zu **einer Person**. Hakt eine
Person Einträge ab, sammeln sie sich in ihrem offenen Einkauf. Hakt gleichzeitig eine
andere Person ab, ist das ein zweiter, eigener Einkauf. Ein Einkauf endet:
- über den Button „Einkauf fertig“,
- automatisch, wenn alle Einträge abgehakt sind (das Pop-up erscheint bei der Person, die zuletzt abgehakt hat),
- oder nach 2 Stunden ohne weiteres Abhaken. Beim nächsten Öffnen der App wird das Pop-up dann einmal nachgereicht.

```
┌─────────────────────────────┐
│ Wo warst du?                │
│ [Rewe ✓] [Aldi] [anderer…]  │  ← vorausgewählt per Standort, falls bekannt
├─────────────────────────────┤
│ Noch was gekauft?           │
│ [Milch] [Brot] [Eier]       │
│ [Bananen] [Joghurt]         │  ← die 5 häufigsten Spontankäufe des Haushalts
│ 🔍 Produkt suchen/eingeben… │
├─────────────────────────────┤
│ Wie viel hast du ausgegeben?│
│ [  42,80 €  ]               │
├─────────────────────────────┤
│ War der Laden heute gut?    │
│        [👍]   [👎]          │
│                   [Fertig]  │
└─────────────────────────────┘
```

- **Spontankauf** = ein im Pop-up angegebener Artikel, der nicht auf der Liste stand. Die Top 5 werden pro Haushalt aus diesen Spontankäufen berechnet. Am Anfang, solange noch keine Daten da sind, stehen dort die insgesamt häufigsten Artikel des Haushalts.
- Alle Felder sind optional; „Fertig“ geht immer. Was fehlt, fehlt eben, die App rät nicht.

## 7. Die SensoryFusion-Schleife (Lernen & Fragen)

### 7.1 Datenbasis (pro Haushalt, strikt getrennt)
- Käufe: Artikel, Zeitpunkt, Person, Laden. Quellen: abgehakte Einträge und das Pop-up.
- Einkäufe: Zeitpunkt, Person, Laden, Betrag, Bewertung.
- Antworten auf Fragen: Artikel, Frage, Antwort, Zeitpunkt.
- Startmuster aus der Einrichtung.

### 7.2 Artikel-Rhythmus
Für jeden Haushalts-Artikel mit mindestens zwei Käufen schätzt die App ein **erwartetes
Kaufintervall** samt Unsicherheit.

- Ansatz: einfache, erklärbare Statistik, **kein ML-Modell**. Neuere Intervalle zählen stärker (gewichteter Mittelwert), dazu eine Streuung als Maß der Unsicherheit. *(Claudes Entscheidung: bei 2–5 Personen pro Haushalt gibt es zu wenig Daten für ML, und Vorschläge müssen begründbar sein.)*
- **„Ist noch da“** als Antwort zählt als Beleg dafür, dass das Intervall länger ist. Die Schätzung wird entsprechend gestreckt.
- **„Ist alle“** bestätigt die Schätzung.
- **„Hab neu gekauft“** (dritte Antwort, Entscheidung Betreiber) trägt einen nachträglichen Kauf ein (Zeitpunkt: unbekannt, zwischen letztem Kauf und jetzt). Das Intervall wird damit **nicht** gestreckt. So verfälschen Spontankäufe, die nicht eingetragen wurden, den Rhythmus nicht.
- Steht ein Artikel ohnehin auf der Liste, wird zu ihm nicht gefragt.

### 7.3 Wann gefragt wird
- Ein Artikel gilt als **fällig**, wenn die Zeit seit dem letzten Kauf das erwartete Intervall erreicht (mit einer Toleranz, die von der Unsicherheit abhängt).
- Fällige Artikel werden **gebündelt**: Pro Tag gibt es **eine Fragerunde pro Haushalt**. Sie geht zuerst an die Person, deren Zeitpunkt (Feierabend bzw. gelernter Einkaufszeitpunkt an einem wahrscheinlichen Einkaufstag) zuerst kommt. Beantwortet sie die Runde, bekommt der andere keinen Push mehr. Bleibt sie unbeantwortet, bekommt der andere die Runde zu seinem Zeitpunkt. Jede Person erhält also höchstens einen Frage-Push pro Tag.
- Beispiel-Push: „Gehst du heute einkaufen? 3 Sachen sind wohl alle.“ → in der App:

```
┌─────────────────────────────┐
│ Milch                       │
│ seit 8 Tagen nicht gekauft  │
│ (sonst alle ~6 Tage)        │
│ Ist noch welche da?         │
│ [Ja, noch da] [Nein, alle]  │
│ [Hab neu gekauft]           │
└─────────────────────────────┘
 → „Nein, alle“ = kommt auf die Liste
```

- **Wer zuerst antwortet, entscheidet.** In der App verschwindet die Frage beim anderen; eine schon zugestellte Benachrichtigung bleibt auf iOS stehen (siehe 3).
- **Lebenszyklus einer Frage** *(Claudes Entscheidung)*: Unbeantwortete Fragen verfallen am Ende des Tages und zählen nicht als Antwort. Der Artikel kann am nächsten möglichen Fragetag wieder dabei sein. Nach „Ja, noch da“ wird frühestens nach 30 % des erwarteten Intervalls (mindestens 2 Tage) erneut gefragt.
- **Ruhezeiten:** keine Benachrichtigungen zwischen 21:00 und 08:00 (Standard, in den Einstellungen änderbar).
- **Einkaufszeitpunkt lernen:** Aus den tatsächlichen Einkaufszeiten wird das Startmuster laufend angepasst (Wochentag und Uhrzeit pro Person).

### 7.4 Seltener fragen, selbst handeln
- Pro Artikel misst die App, wie oft ihre Vorhersage richtig war („Nein, alle“ zum vorhergesagten Zeitpunkt).
- Ab einer hohen Trefferquote fragt sie bei diesem Artikel nicht mehr, sondern **setzt ihn automatisch auf die Liste**, markiert als „automatisch hinzugefügt“ und mit einem Tipp entfernbar. Wird er entfernt, sinkt die Trefferquote wieder.
- In der Lernphase (wenige Daten) gilt eine kleinere Toleranz für „fällig“, die App fragt also früher. Gefragt wird nur zu Artikeln mit mindestens zwei Käufen und nie öfter, als die Bündelungsregel erlaubt.

### 7.5 Der „Kühlschrank-Moment“
Ohne Mikrofon und Hintergrund-Ortung erkennt die App nicht, dass jemand am Kühlschrank
steht. Er wird ersetzt durch die Frage zum Zeitpunkt „wahrscheinlich zu Hause, kurz vor
einem wahrscheinlichen Einkauf“ (7.3).

## 8. Karte

Eigener Reiter in der unteren Navigation.

```
┌─────────────────────────────┐
│     📍Rewe      🏠          │
│   ┌───────────────────────┐ │
│   │ Rewe · Hauptstr. 12   │ │
│   │ 📏 1,2 km · 🕗 bis 22h │ │
│   │ 👍 8  👎 1             │ │
│   │ 🛒 14× eingekauft      │ │
│   │    zuletzt vor 3 Tagen│ │
│   └───────────────────────┘ │
│              📍Aldi         │
├─────────────────────────────┤
│ 📝 Liste  🗺 Karte  📊 Ausgaben  ⚙️ │
└─────────────────────────────┘
```

- Zeigt das Zuhause und die Läden des Haushalts. Läden, in denen noch nie eingekauft wurde, erscheinen blasser.
- Der Tooltip zeigt Name, Adresse, Entfernung zum Zuhause, Öffnungszeiten, eigene 👍/👎 (pro Haushalt), Anzahl der Einkäufe und den letzten Einkauf.
- Technik: MapLibre mit Kartenkacheln von OpenFreeMap (kostenlos, kein Schlüssel). Quellenangabe für OpenStreetMap ist Pflicht und wird angezeigt.

## 9. Ausgaben

Eigener Reiter. Datenbasis ist der Betrag aus dem Pop-up.

- Durchschnitt pro Woche und pro Monat, Verlauf über die Zeit.
- Aufteilung nach Laden (Summe und Durchschnitt pro Einkauf).
- Einkäufe ohne Betrag zählen bei der Häufigkeit mit, aber nicht bei den Summen. Es wird angezeigt, wie viele Einkäufe keinen Betrag haben.

## 10. Ausbaustufen und geparkte Ideen

| Idee | Status | Voraussetzung |
|---|---|---|
| Termine, Wunschliste, Upcoming Events | eigene Module, eigene Konzepte | Fundament steht |
| Admin-Dashboard mit Whitelist-Reiter | geplant | Login |
| Barcode-Scan beim Eintragen | Ausbaustufe | Open Food Facts |
| Spartipps pro Produkt („bei Lidl 0,20 € günstiger“) | geparkt | Preisquelle: Rewe-eBon per Mail, Open Prices oder eigene Eingabe; bewusst neu entscheiden |
| Angebote in der Nähe | geparkt | legale, kostenlose Datenquelle |
| Automatische Laden-Erkennung beim Betreten | geparkt | native Hülle (99 €/Jahr fürs iPhone) |
| Live-Updates | geparkt | Durable Objects (Tech-Stack 4.5) |
| Bewertungen befreundeter Haushalte sehen | geparkt | bewusste Datenschutz-Entscheidung |

## 11. Externe Dienste und was sie erfahren

| Dienst | Wofür | Was gesendet wird | Aufruf von |
|---|---|---|---|
| OpenStreetMap Nominatim | Adresssuche (nur beim Absenden) | eingetippte Adresse | Server (API), nicht vom Handy |
| OpenStreetMap Overpass | Läden im Umkreis | Koordinaten des Zuhauses (gerundet) | Server |
| Open Food Facts | Produktsuche (nur ausdrücklich) | Suchbegriff | Server |
| OpenFreeMap | Kartenkacheln | Kartenausschnitt (+ IP des Handys) | Handy |
| Gmail (SMTP) | Login-Codes | E-Mail-Adresse, Code | Server |

Die Fair-Use-Regeln der Dienste (z. B. Nominatim max. 1 Anfrage/Sekunde, eigener
User-Agent ohne persönliche Daten) werden eingehalten, Ergebnisse werden gespeichert.
Sicherheits- und Datenschutzaspekte → Sicherheitskonzept.

## 12. Offen für den Builder

- Konkrete Formeln: Gewichtung der Intervalle, Toleranz für „fällig“, Schwelle für automatisches Hinzufügen. Startwerte festlegen und als Konfiguration pro Haushalt speichern, damit sie später justierbar sind.
- Abgleich von Freitext auf Haushalts-Artikel (Groß-/Kleinschreibung, Plural, Tippfehler).
- Genaue Zuordnung von Overpass-Tags zu Laden-Kategorien.
- Der Cron (jede Minute) muss im 10-ms-CPU-Limit des Gratis-Plans bleiben: Rhythmen inkrementell bei neuen Käufen/Antworten berechnen, im Cron nur fällige Runden versenden.
- Ein globales Rate-Limit für Nominatim (1/Sekunde) über einfache Sperre in D1 oder durch geringe Nutzung sicherstellen.
