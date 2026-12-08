# Schnittstelle (schema_version 1.1.0)

Die Fachlogik liegt als reine Funktionen in `src/core/` (kein DOM). Die spätere OpenSCAD-Anbindung und die Möbelstudio-App nutzen genau diese Funktionen bzw. denselben JSON-Parametersatz.

```
Foto ──StructureAnalyzer──▶ KommodeStruktur (relativ)
                              │  + Eingabe (B/H/T mm, Holzart, Nutzeränderungen) + Regeln
                              ▼
                        scale() ──▶ KommodeParameter (mm, flach)  ──▶ parameter.json / parameter.scad.json
                                         │
                         decompose() ◀───┘──▶ { teile, beschlaege, hinweise } ──▶ teileliste.csv
                                         │
                         calculate() ────┘──▶ Kalkulation ──▶ kalkulation.json
```

```ts
import { scale, decompose, calculate, plattenbedarf, openscadParameterSet } from "./src/core";
const p = scale(struktur, { breite: 800, hoehe: 900, tiefe: 450, holzart: "eiche" }); // Regeln optional
const { teile, beschlaege, hinweise } = decompose(p);
const kalkulation = calculate(p, kostensaetze);  // nutzt decompose intern
```

## Versionierung

- `SCHEMA_VERSION` in `src/core/schema.ts`, steht in jedem Parametersatz und jeder Kalkulation als `schema_version`.
- **Patch** (1.0.x): nur Werte/Regeln geändert. **Minor** (1.x.0): neue Felder (abwärtskompatibel). **Major**: Felder umbenannt/entfernt.
- JSON-Schemas werden aus den Zod-Schemas erzeugt und liegen in `docs/schema/` (ein Test hält sie aktuell; neu schreiben mit `SCHEMA_SCHREIBEN=1 npm test`):
  - [`kommode-struktur.schema.json`](schema/kommode-struktur.schema.json)
  - [`kommode-parameter.schema.json`](schema/kommode-parameter.schema.json)

### Änderungen 1.1.0 (Lowboards)

- Struktur: jedes Fach hat `art` (`schublade` | `klappe` | `tuer` | `offen`). Ältere Antworten ohne `art` werden von `pruefeAntwort()` über `ergaenzeFachArten()` als Schubladen gelesen.
- Neuer Sockeltyp `haengend` (Wandmontage, Sockelhöhe 0, Schrankaufhänger + Montageschiene, keine Kippsicherung).
- Parameter: neu `faecher_anzahl`, `fach_art[]`, `fach_fluegel[]`. Die Listen `schublade_*` enthalten jetzt **alle Fächer** (Länge `faecher_anzahl`); Kastenmaße sind 0, wenn das Fach keine Schublade ist. `schubladen_anzahl` zählt nur echte Schubladen.
- Eingabe: `aenderungen.fach_arten[][]` (Arten je Spalte, oben → unten).
- Erlaubte Maße: Breite bis 2400 mm, Höhe ab 250 mm.

## 1. KommodeStruktur (Bilderkennung, relativ)

Ergebnis von `StructureAnalyzer.analysiere()`. Auch Structured-Output-Schema für Claude. Keine absoluten Maße.

| Feld | Typ | Bedeutung |
|---|---|---|
| `ist_kommode`, `begruendung` | bool, Text | Bei `false` bricht die App freundlich ab. |
| `konfidenz` | 0–1 | Sicherheit der Aufteilung |
| `ansicht` | `frontal` \| `schraeg` \| `seitlich` | |
| `verhaeltnis_breite_zu_hoehe` | Zahl | Korpus ohne Sockel |
| `spalten[]` | `{ breite_rel, schubladen[{ hoehe_rel, art }] }` | links → rechts; Fächer oben → unten; Summen je 1; `art`: `schublade` \| `klappe` \| `tuer` \| `offen` |
| `sockel` | `{ typ, hoehe_rel_zur_gesamthoehe, fussform }` | `fuesse` \| `sockelblende` \| `kufen` \| `ohne` \| `haengend`; `konisch` \| `gerade` \| `metall_haarnadel` \| `keine` |
| `deckel` | `{ ueberstand, staerke_optik }` | `duenn` \| `normal` \| `massiv` |
| `fronten` | `{ art, fugenbild }` | `aufliegend` \| `eingelegt`; `schmal` \| `breit` |
| `griffe.art` | | `knopf` \| `buegel` \| `griffleiste` \| `griffmulde_gefraest` \| `push_to_open` |
| `holz_optik`, `oberflaeche` | Text, `geoelt` \| `lackiert` \| `gebeizt` | |
| `nicht_abbildbar[]` | Text | Details, die die Vorlage nicht kann |

**StructureAnalyzer** (`src/analyzer/types.ts`): `analysiere(bild: BildDaten | null, signal?) → Promise<AnalyseErgebnis>`. Umsetzungen: `ClaudeAnalyzer` (Browser, eigener Schlüssel), `AboAnalyzer` (in der Claude-App erzeugte, eingefügte Antwort – nutzt das Abo, keine API-Kosten), `ManualAnalyzer` (Formular). Ein späterer `ProxyAnalyzer` (z. B. Cloudflare Worker, der den Schlüssel serverseitig hält) implementiert dasselbe Interface und schickt `BildDaten` an den Proxy; der Proxy führt denselben Aufruf wie `ClaudeAnalyzer` aus (Systemprompt `src/analyzer/prompt.ts`, Schema `KommodeStrukturSchema`) und gibt die Rohantwort zurück, die mit `pruefeAntwort()` validiert wird.

## 2. KommodeParameter (mm, flach) – der OpenSCAD-Parametersatz

Flaches JSON, snake_case, alle Längen in mm. Fächer als **parallele Listen** `schublade_*` und `fach_*` (Index i = Fach i, Spalte für Spalte von links, innerhalb der Spalte von oben nach unten) – so liest OpenSCAD sie direkt als Vektoren.

| Gruppe | Felder |
|---|---|
| Kopf | `schema_version`, `holzart`, `oberflaeche` |
| Gesamt | `gesamt_breite`, `gesamt_hoehe`, `gesamt_tiefe` |
| Korpus | `korpus_breite`, `korpus_hoehe` (inkl. Deckel, ohne Sockel), `korpus_tiefe`, `korpus_staerke`, `korpus_material`, `lichte_breite`, `lichte_hoehe`, `lichte_tiefe` |
| Deckel/Boden | `deckel_aufgesetzt`, `deckel_ueberstand_seite`, `deckel_ueberstand_vorn`, `deckel_staerke`, `boden_staerke` |
| Rückwand | `rueckwand_staerke`, `rueckwand_material`, `rueckwand_nut_abstand`, `rueckwand_nut_tiefe` |
| Sockel | `sockel_typ`, `sockel_hoehe`, `sockel_rueckversatz`, `fuss_form`, `fuss_anzahl` |
| Spalten | `spalten_anzahl`, `mittelwand_anzahl`, `spalten_lichte_breiten[]`, `spalten_x[]` (linke Innenkante, ab Außenkante) |
| Fronten | `front_art`, `front_aufgesetzt`, `front_staerke`, `front_material`, `frontfuge`, `griff_art` |
| Fächer | `faecher_anzahl`, `fach_art[]`, `fach_fluegel[]` (Türflügel 1/2, sonst 0) |
| Schubladen | `schubladen_anzahl` (nur Schubladen), `schublade_spalte[]` (1-basiert), `schublade_front_x[]`, `schublade_front_y[]` (Unterkante ab Boden), `schublade_front_breite[]`, `schublade_front_hoehe[]`, `schublade_kasten_breite[]` (außen), `schublade_kasten_hoehe[]`, `schublade_kasten_tiefe[]`, `schublade_kasten_y[]`, `fuehrung_laenge`, `fuehrung_luft_seite`, `zargen_staerke`, `zargen_material`, `schubkasten_boden_staerke`, `schubkasten_boden_material` |
| Sicherheit/Info | `kippsicherung`, `hinweise[]`, `regelprotokoll[{ regel, aenderung, grund }]` |

Koordinaten: x ab linker Außenkante (Gesamtbreite), y bzw. z ab Standfläche. Export in der App: **parameter.json**.

## 3. OpenSCAD

OpenSCAD liest Customizer-Parametersets aus einer JSON-Datei:

```sh
openscad -p parameter.scad.json -P kommode -o kommode.stl scad/kommode.scad
```

Format (Export in der App: **parameter.scad.json**, erzeugt von `openscadParameterSet()`):

```json
{
  "parameterSets": {
    "kommode": {
      "gesamt_breite": "1200",
      "deckel_aufgesetzt": "true",
      "holzart": "esche",
      "schublade_front_hoehe": "[265, 265, 265, 265]"
    }
  },
  "fileFormatVersion": "1"
}
```

- Alle Werte sind **Strings**; OpenSCAD wandelt sie anhand des Typs der Variablen in der `.scad`-Datei um (Zahl, Bool, Text, Vektor `[a, b]`).
- `regelprotokoll` und `hinweise` werden weggelassen (nur für Menschen).
- `scad/kommode.scad` ist ein Platzhalter: alle Parameter als Customizer-Variablen (gleiche Namen, ein Test prüft das), Geometrie vorerst nur Korpus/Deckel/Sockel als Quader und Fronten als dünne Platten. Mit OpenSCAD 2021.01 geprüft.

## 4. Teileliste (`decompose`)

```ts
interface Teil {
  id: string;            // z. B. K-SEITE-L, K-DECKEL, K-MITTELWAND-1, K-RUECKWAND, SO-BLENDE-VH, S2-FRONT, S2-ZARGE, S2-VORDERSTUECK, S2-HINTERSTUECK, S2-BODEN
  bezeichnung: string;
  baugruppe: string;     // Korpus | Rückwand | Sockel | Schublade n
  material: string;
  staerke: number; laenge: number; breite: number; // mm, Länge = Faserrichtung
  anzahl: number;
  faserrichtung: "laengs" | "quer" | "egal";
  kanten: string[];      // sichtbare/zu bearbeitende Kanten
  bearbeitungen: { typ: "nut" | "bohrung" | "lamello" | "tasche" | "griffbohrung"; x: number; y: number;
                   durchmesser?: number; breite?: number; laenge?: number; richtung?: "x" | "y";
                   tiefe: number; seite?: "oben" | "unten" | "stirn"; beschreibung: string }[];
  sichtseiten: number;   // 0–2, für die Oberflächenkalkulation
  plattenware: boolean;
  hinweis: string;
}
interface Beschlag { id: string; art: string; bezeichnung: string; anzahl: number; einheit: "Stk" | "Paar" | "Satz"; mass?: number; hinweis?: string }
```

Nullpunkt der Bearbeitungen: unten links am Teil, x entlang `laenge`, y entlang `breite` (bei Seiten, Boden, Deckel: y = 0 an der Hinterkante). Nut/Tasche: `y` = Nutkante, `breite` quer, `laenge` in x.

**teileliste.csv**: UTF-8 mit BOM, Semikolon, Dezimalkomma; Spalten `ID;Bezeichnung;Baugruppe;Material;Stärke mm;Länge mm;Breite mm;Anzahl;Faserrichtung;Kanten;Bearbeitungen;Hinweis`, danach die Beschläge.

## 5. Kalkulation (`calculate`)

`kalkulation.json` enthält `positionen[]` (`kostenart`, `bezeichnung`, `menge`, `einheit`, `satz`, `betrag`), `summen` je Kostenart (`material`, `cnc`, `handarbeit`, `oberflaeche`, `beschlaege`, `verpackung`, `versand`), `herstellkosten_ohne_versand`, `herstellkosten_gesamt`, `verkaufspreis_netto`, `mwst`, `verkaufspreis_brutto`, `deckungsbeitrag_1`, `deckungsbeitrag_2`, Zeiten, Gewicht, Versandart, Plattenanzahl. Die Aufschlüsselung je Position erlaubt später den Abgleich mit Ist-Werten.
