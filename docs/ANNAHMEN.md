# Annahmen

Alles hier ist **Annahme** und vom Möbelstudio noch zu prüfen. Konstruktionsregeln und Kostensätze sind in der App unter ⚙︎ Einstellungen änderbar (gespeichert im Browser, Export/Import als JSON). Quelle im Code: `src/core/regeln.ts`, `src/core/kostensaetze.default.ts`, `src/core/decompose.ts` (`ZERLEGUNG_KONSTANTEN`), `src/core/plattenbedarf.ts`.

**Am dringendsten zu prüfen:** ① Kostensätze (alle Preise sind erfunden), ② Plattenstärken je Holzart, ③ Stundensätze und Zeiten, ④ Aufschlagfaktor 1,8, ⑤ Versand zerlegt.

## 1. Maße und Geometrie

| Thema | Annahme |
|---|---|
| Gesamtmaße | Eingabe = Außenmaße inkl. Sockel/Füße, Deckel und aufliegender Fronten. Erlaubt B 400–2000, H 400–1300, T 300–600 mm, sonst Begrenzung + Hinweis. |
| Rundung | Eingaben auf ganze mm. Fronthöhen auf ganze mm abgerundet, Differenz in die unterste Schublade der Spalte. Frontbreiten können ,5 mm haben (halbe Fuge). |
| Koordinaten | `schublade_front_x/_y`, `spalten_x`: x ab linker Außenkante der Gesamtbreite, y ab Standfläche. |
| Konstruktion | Deckel und Boden zwischen den Seiten (Lamello). Wenn die Vorlage einen Deckel-**Überstand** zeigt: Deckel stattdessen **aufgesetzt** (gedübelt) mit 15 mm Überstand seitlich und vorn. |
| Deckelstärke | „dünn“ und „normal“ = Korpusstärke, „massiv“ = 26 mm (Birke-Multiplex 24 mm). |
| Fronten | Aufliegend = vollaufliegend, Außenkanten bündig mit dem Korpus, Fugen nur zwischen den Fronten. Eingelegt = im Korpus mit Fuge rundum. Frontstärke = Korpusstärke, Faser waagerecht. |
| Fugen | schmal 3 mm, breit (Schattenfuge) 5 mm. |
| Tiefe | Aufliegende Front zählt zur Gesamttiefe: Korpustiefe = T − Frontstärke − Deckelüberstand. |
| Rückwand | 4 mm in Nut, Nut 10 mm vor der Hinterkante, 8 mm tief, 4,5 mm breit; Rückwand 1 mm Luft je Nutgrund; Mittelwände enden vor der Rückwand. |
| Mittelwand | Automatisch zusätzliche Spalte, wenn ein Schubkasten breiter als 1000 mm würde (max. 3 Spalten). Spalten gleich breit nach Teilung. |
| Fronthöhen | 90–350 mm. Zu klein → mit dem kleineren Nachbarn zusammenlegen; zu groß → halbieren. |
| Führung | Unterflur-Vollauszug mit Softclose, Luft 13 mm je Seite, Längen 250–550 mm in 50er-Schritten, größte ≤ lichte Tiefe − 10 mm. Kastentiefe = Führungslänge. |
| Schubkasten | Zargenhöhe = Fronthöhe − 40 mm (min. 60 mm), zusätzlich begrenzt auf den Platz bis zur nächsten Front. Kasten sitzt 15 mm über Frontunterkante (min. 5 mm über Boden). Boden 8 mm Birke-Sperrholz in Nut (10 mm über Unterkante, 6 mm tief), Hinterstück steht auf dem Boden (Boden von hinten einschiebbar). Vorderstück vorhanden, Front wird aufgeschraubt. Zargen/Vorder-/Hinterstück 15 mm aus der gewählten Holzart (Multiplex: 12 mm) mit 6-mm-Dübeln. |
| Sockel | Höhe = Anteil aus der Erkennung × Gesamthöhe, begrenzt 30–250 mm (fehlt der Anteil: 12 %). Sockelblende max. 150 mm, Rückversatz 30 mm, Rahmen aus 4 Brettern. Kufen: 2 × hochkant, zweilagig verleimt, unter den Seiten. Füße: Zukaufteil mit Montageplatte, 4 Stück, ab 1400 mm Breite 6. |
| Kippsicherung | Ab Gesamthöhe > 900 mm Hinweis + Beschlag. |
| Griffe | Knopf mittig (Front > 600 mm: 2 Knöpfe); Bügel Lochabstand 96/128/192 mm nach Frontbreite (< 300/< 600/sonst), > 900 mm: 2 Bügel; Griffleiste als Zukauf auf Frontlänge; Griffmulde 30 mm tief an der Oberkante, max. 200 mm lang; Push-to-open: 1 Öffner je Schublade. |
| Bearbeitungen | Lamellos mit 60 mm Randabstand, max. 250 mm Abstand. Führungsbohrungen Ø 5 mm, 37 mm hinter der Vorderkante und Führungslänge − 64 mm dahinter, auf Höhe Kastenunterkante. Nullpunkt jedes Teils unten links (x entlang der Länge, y entlang der Breite; bei Seiten/Böden y = 0 an der Hinterkante). Positionen sind Vorschläge, keine CAM-fertigen Daten. |

## 2. Material

| Holzart | Korpus/Front | Zargen | Rückwand |
|---|---|---|---|
| Kiefer, Fichte | 18 mm Leimholz | 15 mm gleiche Holzart | 4 mm HDF weiß |
| Buche | 20 mm Leimholz | 15 mm | 4 mm HDF weiß |
| Eiche, Esche, Nussbaum | 20 mm Leimholz | 15 mm | 4 mm Sperrholz, passend furniert |
| Birke-Multiplex | 18 mm | 12 mm | 4 mm Birke-Sperrholz |

- Schubkastenböden immer 8 mm Birke-Sperrholz (kein Massivholz mit Querfaser einsperren).
- Holzschwund-Hinweis: differentielles Schwindmaß tangential (Kiefer/Fichte/Eiche 0,36, Buche 0,41, Esche 0,38, Nussbaum 0,29 %/%) × ±2 % Holzfeuchte.
- Plattenformate: Leimholz 2500 × 600 mm, Plattenware 2500 × 1250 mm; 10 mm Besäumrand, 8 mm Schnittfuge (Fräser). Massivholz wird nicht gedreht (Faser entlang der Plattenlänge), Plattenware schon.

## 3. Kalkulation (BEISPIELWERTE)

- Materialpreise €/m² netto je Stärke (Auszug): Kiefer 32 (18 mm), Fichte 29, Buche 60 (20 mm), Eiche 96, Esche 84, Nussbaum 185, Birke-Multiplex 42 (18 mm), HDF 6, Sperrholz furniert 22–30. Nicht hinterlegte Stärken werden proportional umgerechnet.
- Verschnittfaktor 0,75 Massivholz, 0,8 Plattenware (Fläche ÷ Faktor).
- CNC: 90 €/h, Zuschnitt-Vorschub 5 m/min (Umfang aller Teile), Nuten 4 m/min, 0,1 min je Bohrung, 0,15 min je Lamello, 6 min Rüsten je Platte.
- Handarbeit: 55 €/h; 120 min Grundzeit + 6 min je Teil + 25 min je Schublade.
- Oberfläche je m² Sichtfläche: geölt 18 €, gebeizt 28 €, lackiert 35 €. Sichtflächen: Seiten außen, Deckel, Fronten, Sockelblenden (1 Seite), Kufen (2 Seiten).
- Beschläge: Führung 18–28 €/Paar je Länge, Knopf 6 €, Bügel 9 €, Griffleiste 18 €/m, Push-Öffner 9 €, Lamello 0,30 €, Dübel 0,05 €, Schraube 0,03 €, Fuß 8–14 €, Kippsicherung 4 €.
- Gewicht = Volumen × Rohdichte + 2 kg Beschläge. Versand **zerlegt**: Paket 16 € bis 31,5 kg und längstes Teil ≤ 1200 mm, sonst Spedition 89 € + 0,40 €/kg. Verpackung 15 € + 0,30 €/kg (gehört zu den Herstellkosten).
- Verkaufspreis netto = (Herstellkosten ohne Versand) × 1,8 + Versand; MwSt. 19 %.
- Deckungsbeitrag I = Netto − (Material + Beschläge + Oberfläche + Verpackung + Versand); DB II = Netto − alle Herstellkosten.

## 4. Bilderkennung und App

- Modell `claude-opus-5-5`, adaptives Denken, Effort `medium`, Structured Outputs mit dem Zod-Schema `KommodeStruktur`. Serverseitiger Fallback (`fallbacks: "default"`) ist eingeschaltet, damit eine Ablehnung durch Sicherheitsfilter nicht sofort zum Abbruch führt.
- Bild: längste Kante 1568 px, JPEG 0,85. Für den Arbeitsstand im Browser wird nur eine Version mit 900 px gespeichert; nach einem Neuladen nutzt eine erneute Analyse diese kleinere Version.
- Nach der Analyse werden Anteile automatisch auf Summe 1 normiert (mit Hinweis).
- Korrekturen von Spaltenzahl, Schubladenzahl, Sockeltyp und Griffart gehen als „Nutzeränderung“ an `scale` (stehen im Regelprotokoll). Spalten werden dabei gleich breit, neue Schubladen gleich hoch.
- Verlauf: die letzten 10 Analysen (inkl. Beispiele) mit Miniaturbild im `localStorage`.
- Kosten je Claude-Analyse grob 2–5 Cent (Bild + Antwort); nicht gemessen.

## Claude-App-Modus (Abo, ohne API-Kosten)
- Ein claude.ai-Abo lässt sich technisch nicht als API-Zugang aus einer Web-App nutzen. Darum gibt es den Modus **„Claude-App“** (`AboAnalyzer`, `src/analyzer/abo.ts`): Die App kopiert einen Prompt (System-Prompt + JSON-Schema der Struktur), der Nutzer schickt ihn mit dem Foto in der Claude-App ab und fügt die Antwort wieder ein.
- Die eingefügte Antwort darf Text drumherum enthalten; genommen wird der ```json-Block bzw. das erste `{…}`. Danach dieselbe Prüfung wie bei der API (`pruefeAntwort`: Zod, `ist_kommode`, Normierung der Anteile).
- Dieser Modus ist Standard; der API-Modus bleibt als Option für später/Proxy.

## Lowboards (Schema 1.1.0)
- **Recherche „Top 10“ (Dez. 2026):** Händler und Vergleichsportale (u. a. Otto, Baur, moebel.de, Pfister, beste-testsieger.de, test-stiftung.de) veröffentlichen keine belastbare Bestsellerliste nach Bauform. Übereinstimmend genannt werden aber: Klappen, Türen, Schubladen, offene Gerätefächer, Mischformen und hängende Montage; typische Maße 140–240 cm breit, 30–60 cm hoch, 35–45 cm tief. Daraus sind die **10 Vorlagen** in `src/beispiele/lowboards.ts` abgeleitet – typische Aufteilungen, keine Kopien bestimmter Produkte.
- **Fach-Arten:** Jede Spalte ist ein Stapel von Fächern; jedes Fach ist Schublade, Klappe, Tür oder offen. Mehr als eine Reihe nebeneinander innerhalb einer Spalte gibt es weiterhin nicht (dafür Spalten).
- **Regeln:** Klappen höchstens 500 mm hoch (sonst geteilt), Türen ohne Höchstmaß, Mindesthöhe für Klappe/Tür/offen 120 mm. Türen ab 600 mm Frontbreite zweiflügelig. Die Mittelwand-Automatik (Schubkasten > 1000 mm) greift nur in Spalten mit Schubladen.
- **Konstruktion:** Zwischen zwei Fächern einer Spalte, die nicht beide Schubladen sind, sitzt ein fester Zwischenboden (Lamello, Oberkante auf Höhe der Fuge). Türen/Klappen mit Topfbändern 110° (Ø 35 mm, 22,5 mm Kantenabstand, 2/3/4 Bänder bis 900/1600/darüber mm), Klappen mit Klappenhalter mit Bremse, Klappenscharniere an der Unterkante. Türen Anschlag außen (einflügelig: links, Annahme). Hinter Türen ab 350 mm lichter Höhe ein Einlegeboden auf 4 Bodenträgern. Je Spalte mit Klappe/Tür/offenem Fach ein Kabeldurchlass Ø 60 mm in der Rückwand.
- **Hängend:** keine Füße/Sockel, verdeckte Schrankaufhänger (1 Paar, ab 1600 mm Breite 2 Paar) + Montageschiene über die lichte Breite; Hinweis ab 700 mm Höhe bzw. 2000 mm Breite. Keine Kippsicherung.
- **Maße:** Breite jetzt bis 2400 mm (Lowboards bis 240 cm), Höhe ab 250 mm (hängende Boards). Leimholz-Rohformat dafür auf 2500 × 600 mm verlängert (gängige Lagerlänge), damit 240-cm-Deckel aus einem Stück passen.
- **Kosten (Beispielwerte):** Topfband 3,50 €, Klappenhalter 14 €/Paar, Bodenträger 0,15 €, Schrankaufhänger 9 €/Paar, Montageschiene 7 €/m, Push-Öffner Tür 6 €, Tür/Klappe anschlagen 15 min.
- **Lamellen-/Rillenfronten, Rattan, Schiebetüren, LED** bleiben „nicht abbildbar“ (werden glatt bzw. als Tür gebaut und als Hinweis gezeigt).
- **Spalten-Mindestbreite 250 mm** (lichte Breite): Schmalere Spalten werden mit dem schmaleren Nachbarn zusammengelegt (Regelprotokoll + Hinweis in Schritt 3 „Von den Bauregeln angepasst“). Vorher konnten bei schmalen Möbeln mit 3 Spalten negative Teilmaße entstehen (vom Zufallstest gefunden).
- **Eingelegte Fronten mit Zwischenboden:** Zwischen Fächern, die nicht beide Schubladen sind, bleibt bei eingelegten Fronten Platz für den sichtbaren Zwischenboden (Fuge + Plattenstärke + Fuge).
- **Tests:** `src/core/fuzz.test.ts` prüft 3000 zufällige Möbel (alle Optionen, Maße auch außerhalb der Grenzen) auf stimmige Maße, Teile, Bohrpositionen, Beschläge, Preis und Exporte; `tests/e2e/szenarien.mjs` prüft im Browser u. a. alte gespeicherte Stände, eine eingefügte Claude-App-Antwort, alle 10 Vorlagen und das Umschalten der Fach-Arten.
- **Versionsanzeige** unten auf der Seite (Build-Zeit · Commit · Schema), damit am Handy erkennbar ist, ob die neue Version geladen ist (GitHub Pages cacht die Seite bis zu 10 Minuten).
