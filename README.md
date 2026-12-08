# Möbelstudio-Konfigurator · Kommoden & Lowboards

Web-App: **Inspirationsfoto einer Kommode oder eines Lowboards (oder eine der 10 Lowboard-Vorlagen) + Wunschmaße + Holzart → baubarer Parametersatz → Preis → fertigungsreife Einzelteile.**

Live: **https://olegator85.github.io/moebelstudio-konfigurator/**

## Einmalige Einstellung in GitHub (vom Handy)

1. Repository in der GitHub-App oder im Handy-Browser öffnen → **Settings** → **Pages**.
2. Unter **Build and deployment → Source** den Eintrag **„GitHub Actions“** wählen.

Danach baut der Workflow `.github/workflows/pages.yml` bei jedem Push auf `main` (Tests + Build) und veröffentlicht die Seite. Den Fortschritt siehst du im Tab **Actions**.

## Ablauf in der App

1. **Foto** hochladen (Galerie/Kamera) oder ein Beispiel wählen. Pinterest-Bilder: in Pinterest speichern, dann hier hochladen (direkte Links scheitern an CORS).
2. **Maße und Holz** eingeben (cm oder mm), Holzart, Oberfläche → „Analysieren“.
3. **Erkannte Struktur** prüfen und korrigieren (Spalten, Schubladen, Sockel, Griffe).
4. **Skalierte Kommode**: Kontroll-Zeichnung mit Bemaßung und Regelprotokoll.
5. **Preis**: Verkaufspreis brutto/netto mit Aufschlüsselung.
6. **Einzelteile**: Teileliste, Beschläge, Plattenbedarf, Exporte (CSV/JSON/OpenSCAD).

Ohne API-Schlüssel funktioniert alles über die manuelle Eingabe und die Beispiele. Mit eigenem Anthropic-API-Schlüssel (Einstellungen ⚙︎) erkennt Claude die Struktur aus dem Foto. Der Schlüssel bleibt nur im `localStorage` des Geräts – **nur für den Eigengebrauch**.

## Technik

- Vite + TypeScript, ohne Backend, statisch auf GitHub Pages
- Fachlogik ohne DOM in `src/core/` (`scale`, `decompose`, `calculate`) – später auch für OpenSCAD und die Möbelstudio-App
- Tests: `npm test` (Vitest), Build: `npm run build`, Oberflächen-Check: `npm run e2e` (Playwright, 390 px)

## Prüfen (lokal oder in der Cloud-Session)

```sh
npm ci
npm test          # Vitest: Fachlogik, Analyse-Prüfung, JSON-Schemas, OpenSCAD-Variablen
npm run build     # TypeScript + Vite
npm run e2e       # Playwright bei 390 px und 360 px: komplette Kette, Exporte, keine Konsolenfehler
```

Doku: [`docs/ANNAHMEN.md`](docs/ANNAHMEN.md), [`docs/SCHNITTSTELLE.md`](docs/SCHNITTSTELLE.md), Projektregeln in [`CLAUDE.md`](CLAUDE.md).
