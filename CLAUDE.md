# CLAUDE.md – Möbelstudio-Konfigurator (Kommode)

## Kontext
- Der Nutzer arbeitet **nur vom Handy**: kein lokaler Build. Alles läuft über Push auf `main` → GitHub Actions → GitHub Pages (`https://olegator85.github.io/moebelstudio-konfigurator/`).
- Ziel: Foto einer Kommode + Wunschmaße + Holzart → Struktur (JSON, relativ) → `scale` → `KommodeParameter` (mm) → `calculate` (Preis) → `decompose` (Teileliste, Beschläge).
- Umfang: nur Kommoden, Korpus mit Schubladen, 1–3 Spalten, gängiges Holz. Später (nur Schnittstellen vorbereiten): OpenSCAD, Möbelstudio-App, CAM, Bestellung, Konten.

## Regeln
- Bei Unklarheiten plausible Annahme treffen, in `docs/ANNAHMEN.md` dokumentieren, weiterarbeiten. Nur bei echten Blockern fragen.
- Fachlogik als **reine Funktionen ohne DOM** in `src/core/`. UI in `src/ui/`, Bildanalyse in `src/analyzer/`.
- `KommodeParameter`: flaches JSON, snake_case, mm, `schema_version`, `regelprotokoll`. Änderungen am Schema → `SCHEMA_VERSION` erhöhen und `docs/SCHNITTSTELLE.md` + `scad/kommode.scad` anpassen.
- Konstruktionsregeln nur in `src/core/regeln.ts`, Kostensätze nur in `src/core/kostensaetze.default.ts` (Beispielwerte!). Beides ist in der UI änderbar.
- `calculate` nutzt `decompose` – keine doppelte Mengenlogik.
- Vor jedem Push: `npm test` und `npm run build` grün; UI-Änderungen mit `npm run e2e` (Playwright 390 px, keine Konsolenfehler) prüfen.
- Oberfläche Deutsch, mobile first (44-px-Touchflächen, ab 360 px), EUR, MwSt. 19 %.
- Bildanalyse hinter `StructureAnalyzer` (`ClaudeAnalyzer`, `ManualAnalyzer`, später `ProxyAnalyzer`). Modell `claude-opus-5-5`, adaptives Denken, `effort: "medium"`, Structured Outputs mit Zod, `stop_reason` vor dem Lesen prüfen.
- API-Schlüssel nur in `localStorage`, nie ins Repo, nie loggen.
- Abhängigkeiten schlank halten (aktuell: `@anthropic-ai/sdk`, `zod`).
