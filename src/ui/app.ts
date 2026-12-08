import { AboAnalyzer, chatPrompt } from "../analyzer/abo";
import { ClaudeAnalyzer } from "../analyzer/claude";
import { ManualAnalyzer, STANDARD_MANUELL, strukturZuManuell, type ManuelleEingabe } from "../analyzer/manual";
import type { BildDaten, StructureAnalyzer } from "../analyzer/types";
import beispielDaten from "../beispiele/daten.json";
import { LOWBOARD_VORLAGEN } from "../beispiele/lowboards";
import { calculate, KOSTENART_NAMEN, type Kalkulation, type Kostenart } from "../core/calculate";
import { decompose } from "../core/decompose";
import { dez, openscadParameterSet, teilelisteCsv } from "../core/export";
import { kostensaetzeMitStandard, STANDARD_KOSTENSAETZE } from "../core/kostensaetze.default";
import { plattenbedarf, type PlattenGruppe } from "../core/plattenbedarf";
import { mitStandard, STANDARD_REGELN, type Regeln } from "../core/regeln";
import { scale } from "../core/scale";
import {
  FACHART_NAMEN,
  FACHARTEN,
  fachArtenFuer,
  FRONTARTEN,
  FUSSFORMEN,
  GRIFFARTEN,
  HOLZART_NAMEN,
  HOLZARTEN,
  OBERFLAECHEN,
  SCHEMA_VERSION,
  SOCKELTYPEN,
  type Eingabe,
  type FachArt,
  type Holzart,
  type KommodeParameter,
  type KommodeStruktur,
  type Zerlegung,
} from "../core/schema";
import { bildFuerApi, ladeBild, verkleinere } from "./bild";
import { speicher, type Stand } from "./speicher";
import { esc, kontrollZeichnung, plattenVorschau, strukturIcon, teilSkizze } from "./svg";
import { teilen } from "./teilen";

interface Beispiel {
  id: string;
  name: string;
  bild: string;
  masse: { breite: number; hoehe: number; tiefe: number; holzart: Holzart };
  struktur: KommodeStruktur;
}
const BEISPIELE = beispielDaten as Beispiel[];
const BASIS = import.meta.env.BASE_URL;

const NAMEN = {
  sockel: { fuesse: "Füße", sockelblende: "Sockelblende", kufen: "Kufen", ohne: "ohne Sockel", haengend: "hängend (Wand)" },
  fuss: { konisch: "konisch (Holz)", gerade: "gerade (Holz)", metall_haarnadel: "Haarnadel (Metall)", keine: "keine" },
  griff: { knopf: "Knopf", buegel: "Bügelgriff", griffleiste: "Griffleiste", griffmulde_gefraest: "Griffmulde gefräst", push_to_open: "Push-to-open (grifflos)" },
  front: { aufliegend: "aufliegend", eingelegt: "eingelegt" },
  oberflaeche: { geoelt: "geölt", lackiert: "lackiert", gebeizt: "gebeizt" },
  deckelOptik: { duenn: "dünn", normal: "normal", massiv: "massiv" },
  ansicht: { frontal: "frontal", schraeg: "schräg", seitlich: "seitlich" },
} as const;

const euro = (v: number) => v.toLocaleString("de-DE", { style: "currency", currency: "EUR" });
const opt = <T extends string>(werte: readonly T[], aktuell: string, namen: Record<T, string>) =>
  werte.map((w) => `<option value="${w}" ${w === aktuell ? "selected" : ""}>${esc(namen[w])}</option>`).join("");

const STANDARD_STAND: Stand = {
  einheit: "cm",
  eingabe: { breite: 800, hoehe: 900, tiefe: 450, holzart: "eiche", oberflaeche: "geoelt" },
  modus: "abo",
  manuell: STANDARD_MANUELL,
  offen: { s1: true, s2: true },
};

interface Ergebnis {
  p: KommodeParameter;
  z: Zerlegung;
  k: Kalkulation;
  pb: PlattenGruppe[];
}

export class App {
  private st: Stand;
  private ergebnis: Ergebnis | null = null;
  private apiBild: BildDaten | null = null;
  private laeuft: AbortController | null = null;
  private speicherTimer = 0;
  private aboText = "";

  constructor(private readonly root: HTMLElement) {
    const geladen = speicher.ladeStand();
    this.st = { ...STANDARD_STAND, ...geladen, manuell: { ...STANDARD_MANUELL, ...(geladen?.manuell ?? {}) } };
    if (!this.st.struktur) this.st.offen = { ...this.st.offen, s1: true, s2: true };
    this.geruest();
    this.rechne();
    this.alles();
  }

  // ---------- Grundgerüst ----------
  private geruest() {
    const titel = ["Foto", "Maße und Holz", "Erkannte Struktur", "Skalierte Kommode", "Preis", "Einzelteile"];
    this.root.innerHTML = `
      <header class="kopf">
        <h1>Möbelstudio <span>Kommoden &amp; Lowboards</span></h1>
        <nav>
          <button class="kopfknopf" data-aktion="verlauf" aria-label="Verlauf">🕘</button>
          <button class="kopfknopf" data-aktion="einstellungen" aria-label="Einstellungen">⚙︎</button>
        </nav>
      </header>
      <main>
        ${titel
          .map(
            (t, i) => `<details class="schritt" id="s${i + 1}" data-schritt="s${i + 1}">
              <summary><b>${i + 1}</b><span>${t}</span><em class="kurz" id="s${i + 1}-kurz"></em></summary>
              <div class="inhalt" id="s${i + 1}-inhalt"></div>
            </details>`,
          )
          .join("")}
        <p class="fuss">Kostensätze und Regeln sind <b>Beispielwerte</b> – bitte in den Einstellungen prüfen.<br><span class="version">Version ${esc(__VERSION__)} · Schema ${SCHEMA_VERSION}</span></p>
      </main>
      <dialog id="dlg-einstellungen" class="dlg"></dialog>
      <dialog id="dlg-verlauf" class="dlg"></dialog>
      <div id="toast" class="toast" role="status" aria-live="polite"></div>`;
    for (const [id, offen] of Object.entries(this.st.offen)) {
      const d = this.root.querySelector<HTMLDetailsElement>(`#${id}`);
      if (d) d.open = offen;
    }
    this.root.addEventListener("toggle", (e) => {
      const d = e.target as HTMLDetailsElement;
      if (d.dataset.schritt) {
        this.st.offen[d.dataset.schritt] = d.open;
        this.merke();
      }
    }, true);
    this.root.addEventListener("click", (e) => this.klick(e));
    this.root.addEventListener("change", (e) => this.aenderung(e, true));
    this.root.addEventListener("input", (e) => this.aenderung(e, false));
    // Beim Verlassen/Neuladen sofort sichern (Handy: Tab wird oft im Hintergrund beendet)
    const sofort = () => {
      window.clearTimeout(this.speicherTimer);
      speicher.speichereStand(this.st);
    };
    window.addEventListener("pagehide", sofort);
    document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && sofort());
  }

  private alles() {
    this.zeigeFoto();
    this.zeigeMasse();
    this.zeigeStruktur();
    this.zeigeErgebnis();
  }

  private $(sel: string) {
    return this.root.querySelector<HTMLElement>(sel)!;
  }
  private oeffne(...ids: string[]) {
    for (const id of ids) {
      const d = this.root.querySelector<HTMLDetailsElement>(`#${id}`);
      if (d) d.open = true;
      this.st.offen[id] = true;
    }
  }
  private toast(text: string) {
    const t = this.$("#toast");
    t.textContent = text;
    t.classList.add("sichtbar");
    window.setTimeout(() => t.classList.remove("sichtbar"), 2600);
  }
  private merke() {
    window.clearTimeout(this.speicherTimer);
    this.speicherTimer = window.setTimeout(() => speicher.speichereStand(this.st), 250);
  }

  // ---------- Berechnung ----------
  private regeln(): Regeln {
    return mitStandard((speicher.ladeRegeln() ?? undefined) as Partial<Regeln> | undefined);
  }
  private rechne() {
    if (!this.st.struktur) {
      this.ergebnis = null;
      return;
    }
    try {
      const p = scale(this.st.struktur, this.st.eingabe, this.regeln());
      const z = decompose(p);
      const pb = plattenbedarf(z.teile);
      const k = calculate(p, kostensaetzeMitStandard(speicher.ladeKosten()), z, pb);
      this.ergebnis = { p, z, k, pb };
    } catch (e) {
      console.error(e);
      this.ergebnis = null;
      this.toast("Berechnung fehlgeschlagen – Eingaben prüfen.");
    }
  }

  // ---------- Schritt 1: Foto ----------
  private zeigeFoto() {
    const b = this.st.bild;
    this.$("#s1-kurz").textContent = b ? b.name : "";
    this.$("#s1-inhalt").innerHTML = `
      <p class="tipp">Foto aus der Galerie oder mit der Kamera. <b>Pinterest:</b> Bild in Pinterest speichern und hier hochladen – direkte Links lassen sich nicht laden.</p>
      <div class="knopfreihe">
        <label class="knopf primaer">Foto wählen<input type="file" accept="image/*" data-feld="datei" hidden></label>
        <label class="knopf">Kamera<input type="file" accept="image/*" capture="environment" data-feld="datei" hidden></label>
      </div>
      ${b ? `<figure class="vorschau"><img src="${b.dataUrl}" alt="Gewähltes Foto"><figcaption>${esc(b.name)}</figcaption></figure>` : ""}
      <h3>Beispiel testen <small>(ohne Schlüssel, ohne Kosten)</small></h3>
      <div class="beispiele">
        ${BEISPIELE.map(
          (bs) => `<button class="beispiel ${b?.beispielId === bs.id ? "aktiv" : ""}" data-aktion="beispiel" data-id="${bs.id}">
            <img src="${BASIS}${bs.bild}" alt="" loading="lazy"><span>${esc(bs.name)}</span></button>`,
        ).join("")}
      </div>
      <h3>Lowboard-Vorlagen <small>(die 10 gängigsten Bauformen – ohne Foto)</small></h3>
      <div class="vorlagen">
        ${LOWBOARD_VORLAGEN.map(
          (v) => `<button class="vorlage ${b?.beispielId === v.id ? "aktiv" : ""}" data-aktion="vorlage" data-id="${v.id}">
            ${strukturIcon(v.struktur)}<span><b>${esc(v.name)}</b><small>${esc(v.beschreibung)} · ${v.masse.breite / 10} × ${v.masse.hoehe / 10} × ${v.masse.tiefe / 10} cm</small></span></button>`,
        ).join("")}
      </div>
      <p class="tipp klein">Vorlage wählen, dann in Schritt 2 Maße und Holz anpassen und in Schritt 3 jedes Fach antippen: Schublade → Klappe → Tür → offen.</p>`;
  }

  private async neuesFoto(datei: File) {
    try {
      const img = await ladeBild(datei);
      this.apiBild = bildFuerApi(img);
      const klein = verkleinere(img, 900, 0.72);
      this.st.bild = { dataUrl: klein.dataUrl, name: datei.name || "Foto" };
      this.st.analyse = undefined;
      this.zeigeFoto();
      this.oeffne("s2");
      this.merke();
      this.toast(`Foto geladen (${this.apiBild.breite} × ${this.apiBild.hoehe} px für die Analyse)`);
    } catch (e) {
      this.toast((e as Error).message);
    }
  }

  private async beispiel(id: string) {
    const bs = BEISPIELE.find((b) => b.id === id);
    if (!bs) return;
    try {
      const img = await ladeBild(`${BASIS}${bs.bild}`);
      this.apiBild = bildFuerApi(img);
      this.st.bild = { dataUrl: verkleinere(img, 900, 0.8).dataUrl, name: `Beispiel: ${bs.name}`, beispielId: bs.id };
    } catch {
      this.st.bild = undefined;
    }
    this.st.eingabe = { ...bs.masse, oberflaeche: bs.struktur.oberflaeche };
    this.uebernehmeStruktur(structuredClone(bs.struktur), { quelle: "Gespeicherte Beispielantwort (kein API-Aufruf)", warnungen: [] });
    this.toast("Beispiel geladen – Ergebnis berechnet");
  }

  private vorlage(id: string) {
    const v = LOWBOARD_VORLAGEN.find((x) => x.id === id);
    if (!v) return;
    this.apiBild = null;
    this.st.bild = { dataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(strukturIcon(v.struktur).replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" '))}`, name: `Vorlage: ${v.name}`, beispielId: v.id };
    this.st.eingabe = { ...v.masse, oberflaeche: v.struktur.oberflaeche };
    this.uebernehmeStruktur(structuredClone(v.struktur), { quelle: "Lowboard-Vorlage (kein API-Aufruf)", warnungen: [] });
    this.toast("Vorlage geladen – jetzt Maße und Fächer anpassen");
  }

  // ---------- Schritt 2: Maße ----------
  private anzeigeWert(mm: number) {
    return this.st.einheit === "cm" ? String(Math.round(mm) / 10).replace(".", ",") : String(Math.round(mm));
  }
  private zeigeMasse() {
    const e = this.st.eingabe;
    const r = this.regeln();
    const einheit = this.st.einheit;
    const f = einheit === "cm" ? 10 : 1;
    const hatKey = !!speicher.apiKey();
    this.$("#s2-kurz").textContent = `${this.anzeigeWert(e.breite)} × ${this.anzeigeWert(e.hoehe)} × ${this.anzeigeWert(e.tiefe)} ${einheit} · ${HOLZART_NAMEN[e.holzart]}`;
    const feld = (name: "breite" | "hoehe" | "tiefe", label: string, min: number, max: number) => `
      <label class="feld"><span>${label} <small>${min / f}–${max / f} ${einheit}</small></span>
        <input type="text" inputmode="decimal" data-feld="mass" data-name="${name}" value="${this.anzeigeWert(e[name])}" autocomplete="off"></label>`;
    this.$("#s2-inhalt").innerHTML = `
      <div class="segment" role="group" aria-label="Einheit">
        <button data-aktion="einheit" data-wert="cm" class="${einheit === "cm" ? "an" : ""}">cm</button>
        <button data-aktion="einheit" data-wert="mm" class="${einheit === "mm" ? "an" : ""}">mm</button>
      </div>
      <div class="raster3">
        ${feld("breite", "Breite", r.min_breite, r.max_breite)}
        ${feld("hoehe", "Höhe", r.min_hoehe, r.max_hoehe)}
        ${feld("tiefe", "Tiefe", r.min_tiefe, r.max_tiefe)}
      </div>
      <p class="tipp klein">Gesamtmaße inklusive Sockel/Füße und Deckel.</p>
      <div class="raster2">
        <label class="feld"><span>Holzart</span><select data-feld="holzart">${opt(HOLZARTEN, e.holzart, HOLZART_NAMEN)}</select></label>
        <label class="feld"><span>Oberfläche</span><select data-feld="oberflaeche">${opt(OBERFLAECHEN, e.oberflaeche ?? "geoelt", NAMEN.oberflaeche)}</select></label>
      </div>
      <h3>Struktur erkennen</h3>
      <div class="segment" role="group" aria-label="Erkennung">
        <button data-aktion="modus" data-wert="abo" class="${this.st.modus === "abo" ? "an" : ""}">Claude-App</button>
        <button data-aktion="modus" data-wert="claude" class="${this.st.modus === "claude" ? "an" : ""}">API</button>
        <button data-aktion="modus" data-wert="manuell" class="${this.st.modus === "manuell" ? "an" : ""}">Selbst</button>
      </div>
      ${
        this.st.modus === "abo"
          ? `<ol class="abo">
              <li><b>Prompt kopieren</b><br><button class="knopf" data-aktion="prompt-kopieren">📋 Prompt kopieren</button></li>
              <li><b>In der Claude-App</b> einen neuen Chat öffnen, das <b>Foto anhängen</b>, den Prompt einfügen und senden.<br>
                <a class="knopf" href="https://claude.ai/new" target="_blank" rel="noopener">Claude öffnen ↗</a></li>
              <li><b>Antwort kopieren</b> (Kopier-Symbol unter der Antwort) und hier einfügen:<br>
                <button class="knopf" data-aktion="einfuegen">📥 Aus Zwischenablage einfügen</button>
                <textarea data-feld="abo-antwort" rows="4" placeholder="{ &quot;ist_kommode&quot;: true, … }">${esc(this.aboText)}</textarea></li>
            </ol>
            <p class="tipp klein">Läuft über dein Claude-Abo – keine API-Kosten.</p>`
          : this.st.modus === "claude"
          ? hatKey
            ? `<p class="tipp klein">Claude erkennt Spalten, Schubladen, Sockel und Griffe aus dem Foto (Kosten je Analyse ca. 2–5 Cent).</p>`
            : `<p class="warnung">Kein API-Schlüssel hinterlegt (kostet extra). <button class="link" data-aktion="einstellungen">Schlüssel eintragen</button> – oder „Claude-App“ bzw. „Selbst“ wählen.</p>`
          : `<div class="manuell">${this.strukturFormular(this.st.manuell, "manuell")}</div>`
      }
      <div class="knopfreihe">
        <button class="knopf primaer gross" data-aktion="analysieren" ${this.laeuft ? "disabled" : ""}>${this.laeuft ? '<span class="spinner"></span> Claude analysiert …' : "Analysieren"}</button>
        ${this.laeuft ? `<button class="knopf" data-aktion="abbrechen">Abbrechen</button>` : ""}
      </div>
      ${this.st.analyse?.fehler ? `<div class="fehler"><b>Analyse fehlgeschlagen:</b> ${esc(this.st.analyse.fehler)}${this.rohAntwort(this.st.analyse.roh)}</div>` : ""}`;
  }

  private rohAntwort(roh?: string) {
    return roh ? `<details class="roh"><summary>Rohantwort anzeigen</summary><pre>${esc(roh)}</pre></details>` : "";
  }

  /** Formular für Strukturwerte (manuelle Eingabe und Korrektur nutzen dasselbe). */
  private strukturFormular(m: ManuelleEingabe, ziel: "manuell" | "korrektur") {
    const d = `data-ziel="${ziel}"`;
    const spalten = [1, 2, 3]
      .map((n) => `<button data-aktion="spalten" ${d} data-wert="${n}" class="${m.spalten === n ? "an" : ""}">${n}</button>`)
      .join("");
    const schubladen = Array.from({ length: m.spalten }, (_, i) => {
      const k = m.schubladen_je_spalte[i] ?? m.schubladen_je_spalte[m.schubladen_je_spalte.length - 1] ?? 3;
      const arten = fachArtenFuer(m.fach_arten?.[i], k);
      const chips = arten
        .map((a, j) => `<button class="fach fach-${a}" data-aktion="fachart" ${d} data-spalte="${i}" data-fach="${j}" aria-label="Fach ${j + 1}: ${FACHART_NAMEN[a]} – antippen zum Wechseln">${FACHART_NAMEN[a]}</button>`)
        .join("");
      return `<div class="spaltenblock"><div class="stepper"><span>Spalte ${i + 1}</span>
        <button data-aktion="schubladen" ${d} data-spalte="${i}" data-delta="-1" aria-label="weniger">−</button>
        <output>${k}</output>
        <button data-aktion="schubladen" ${d} data-spalte="${i}" data-delta="1" aria-label="mehr">+</button></div>
        <div class="faecher">${chips}</div></div>`;
    }).join("");
    return `
      <div class="feld"><span>Spalten</span><div class="segment">${spalten}</div></div>
      <div class="feld"><span>Fächer je Spalte <small>(von oben nach unten – Fach antippen: Schublade → Klappe → Tür → offen)</small></span><div class="stepperliste">${schubladen}</div></div>
      <div class="raster2">
        <label class="feld"><span>Sockel</span><select data-feld="struktur" ${d} data-name="sockel_typ">${opt(SOCKELTYPEN, m.sockel_typ, NAMEN.sockel)}</select></label>
        ${m.sockel_typ === "fuesse" ? `<label class="feld"><span>Fußform</span><select data-feld="struktur" ${d} data-name="fussform">${opt(FUSSFORMEN.filter((f) => f !== "keine"), m.fussform, NAMEN.fuss)}</select></label>` : ""}
        ${m.sockel_typ !== "ohne" && m.sockel_typ !== "haengend" ? `<label class="feld"><span>Sockelhöhe <small>${Math.round((m.sockel_rel || 0.12) * 100)} % der Höhe</small></span><input type="range" min="0.02" max="0.3" step="0.01" value="${m.sockel_rel || 0.12}" data-feld="struktur" ${d} data-name="sockel_rel"></label>` : ""}
        <label class="feld"><span>Griffe</span><select data-feld="struktur" ${d} data-name="griff">${opt(GRIFFARTEN, m.griff, NAMEN.griff)}</select></label>
        <label class="feld"><span>Fronten</span><select data-feld="struktur" ${d} data-name="front_art">${opt(FRONTARTEN, m.front_art, NAMEN.front)}</select></label>
        <label class="feld"><span>Fugenbild</span><select data-feld="struktur" ${d} data-name="fugenbild">${opt(["schmal", "breit"] as const, m.fugenbild, { schmal: "schmal", breit: "breit (Schattenfuge)" })}</select></label>
        <label class="feld"><span>Deckel</span><select data-feld="struktur" ${d} data-name="deckel_optik">${opt(["duenn", "normal", "massiv"] as const, m.deckel_optik, NAMEN.deckelOptik)}</select></label>
        <label class="feld check"><input type="checkbox" data-feld="struktur" ${d} data-name="deckel_ueberstand" ${m.deckel_ueberstand ? "checked" : ""}><span>Deckel mit Überstand</span></label>
      </div>`;
  }

  // ---------- Analyse ----------
  private async analysieren() {
    let analyzer: StructureAnalyzer;
    if (this.st.modus === "manuell") {
      analyzer = new ManualAnalyzer(() => this.st.manuell);
    } else if (this.st.modus === "abo") {
      analyzer = new AboAnalyzer(() => this.aboText);
    } else {
      const key = speicher.apiKey();
      if (!key) {
        this.toast("Bitte API-Schlüssel eintragen – oder „Claude-App“ bzw. „Selbst“ wählen.");
        return;
      }
      if (!this.apiBild && this.st.bild) {
        try {
          this.apiBild = bildFuerApi(await ladeBild(this.st.bild.dataUrl));
        } catch {
          /* unten behandelt */
        }
      }
      if (!this.apiBild) {
        this.toast("Bitte zuerst ein Foto wählen.");
        this.oeffne("s1");
        return;
      }
      analyzer = new ClaudeAnalyzer(key);
    }
    this.laeuft = new AbortController();
    this.st.analyse = undefined;
    this.zeigeMasse();
    const erg = await analyzer.analysiere(this.apiBild, this.laeuft.signal);
    this.laeuft = null;
    if (erg.ok) {
      this.uebernehmeStruktur(erg.struktur, { quelle: erg.quelle, warnungen: erg.warnungen, roh: erg.roh });
    } else {
      this.st.analyse = { quelle: analyzer.name, warnungen: [], fehler: erg.fehler, roh: erg.roh };
      this.zeigeMasse();
      this.merke();
    }
  }

  private uebernehmeStruktur(s: KommodeStruktur, analyse: Stand["analyse"]) {
    this.st.struktur = s;
    this.st.analyse = analyse;
    this.st.eingabe = { ...this.st.eingabe, aenderungen: undefined, oberflaeche: this.st.eingabe.oberflaeche ?? s.oberflaeche };
    this.st.manuell = strukturZuManuell(s);
    this.rechne();
    this.oeffne("s3", "s4", "s5", "s6");
    this.alles();
    this.merke();
    if (this.ergebnis) {
      speicher.zumVerlauf({
        zeit: new Date().toISOString(),
        name: this.st.bild?.name ?? "Ohne Foto",
        thumb: this.thumb(),
        eingabe: this.st.eingabe,
        struktur: s,
        preis_brutto: this.ergebnis.k.verkaufspreis_brutto,
      });
    }
    window.setTimeout(() => this.$("#s3").scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  private thumb(): string | undefined {
    const img = this.root.querySelector<HTMLImageElement>(".vorschau img");
    if (!img || !img.complete) return undefined;
    try {
      return verkleinere(img, 160, 0.6).dataUrl;
    } catch {
      return undefined;
    }
  }

  // ---------- Schritt 3: Struktur ----------
  /** Wirksame Werte = Struktur + Nutzeränderungen. */
  private wirksam(): ManuelleEingabe {
    const s = this.st.struktur!;
    const a = this.st.eingabe.aenderungen ?? {};
    const m = strukturZuManuell(s);
    const n = a.spalten ?? s.spalten.length;
    const basis = m.schubladen_je_spalte;
    const anzahl = Array.from({ length: n }, (_, i) => a.schubladen_je_spalte?.[i] ?? (a.spalten ? basis[i] ?? basis[basis.length - 1] : basis[i]));
    return {
      ...m,
      spalten: n,
      schubladen_je_spalte: anzahl,
      fach_arten: anzahl.map((k, i) => (a.fach_arten?.[i]?.length === k ? [...a.fach_arten[i]] : this.basisArten(i, k))),
      sockel_typ: a.sockel_typ ?? m.sockel_typ,
      griff: a.griff_art ?? m.griff,
    };
  }

  /** Fach-Arten, die scale ohne Nutzeränderung der Arten wählen würde (gleiche Logik wie dort). */
  private basisArten(i: number, k: number): FachArt[] {
    return this.basisArtenFuer(this.st.eingabe.aenderungen ?? {}, i, k);
  }
  private basisArtenFuer(a: NonNullable<Eingabe["aenderungen"]>, i: number, k: number): FachArt[] {
    const s = this.st.struktur!;
    const sp = a.spalten && a.spalten !== s.spalten.length ? (s.spalten[i] ?? s.spalten[s.spalten.length - 1]) : s.spalten[i];
    return fachArtenFuer(sp?.schubladen.map((d) => d.art ?? "schublade"), k);
  }

  private zeigeStruktur() {
    const s = this.st.struktur;
    const a = this.st.analyse;
    if (!s) {
      this.$("#s3-kurz").textContent = "";
      this.$("#s3-inhalt").innerHTML = `<p class="leer">Noch keine Analyse. Foto wählen, Maße eingeben und „Analysieren“ tippen – oder ein Beispiel testen.</p>`;
      return;
    }
    const w = this.wirksam();
    const konf = Math.round(s.konfidenz * 100);
    this.$("#s3-kurz").textContent = `${w.spalten} Sp. · ${w.schubladen_je_spalte.reduce((x, y) => x + y, 0)} Fächer · ${konf} %`;
    const fachText = (w.fach_arten ?? []).map((arten) => arten.map((x) => FACHART_NAMEN[x]).join(", ")).join(" | ");
    this.$("#s3-inhalt").innerHTML = `
      <div class="zusammenfassung">
        <p><b>${w.spalten} Spalte${w.spalten > 1 ? "n" : ""}</b> mit ${w.schubladen_je_spalte.join(" / ")} Fächern (${esc(fachText)}), ${NAMEN.sockel[w.sockel_typ]}${w.sockel_typ === "fuesse" ? ` (${NAMEN.fuss[s.sockel.fussform]})` : ""}, ${NAMEN.griff[w.griff]}, Fronten ${NAMEN.front[s.fronten.art]}.</p>
        <div class="konfidenz" title="Konfidenz"><div style="width:${konf}%" class="${konf < 50 ? "niedrig" : konf < 75 ? "mittel" : ""}"></div><span>Konfidenz ${konf} %</span></div>
        <p class="klein">Quelle: ${esc(a?.quelle ?? "–")} · Ansicht: ${NAMEN.ansicht[s.ansicht]} · Optik: ${esc(s.holz_optik)} · B/H ≈ ${dez(s.verhaeltnis_breite_zu_hoehe)}</p>
        <p class="klein">${esc(s.begruendung)}</p>
        ${a?.warnungen.length ? `<ul class="warnliste">${a.warnungen.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
        ${s.nicht_abbildbar.length ? `<p class="warnung">Nicht abbildbar: ${s.nicht_abbildbar.map(esc).join(", ")}</p>` : ""}
        ${this.rohAntwort(a?.roh)}
      </div>
      <div id="s3-anpassung"></div>
      <h3>Korrigieren <small>(rechnet sofort neu)</small></h3>
      ${this.strukturFormular(w, "korrektur")}
      ${this.st.eingabe.aenderungen ? `<button class="knopf" data-aktion="zuruecksetzen">Änderungen verwerfen</button>` : ""}`;
    this.zeigeAnpassung();
  }

  /** Zeigt, wenn die Konstruktionsregeln die Aufteilung gegenüber dem Formular verändert haben. */
  private zeigeAnpassung() {
    const ziel = this.root.querySelector("#s3-anpassung");
    if (!ziel) return;
    const p = this.ergebnis?.p;
    const relevant = ["Mittelwand automatisch", "Spalten-Mindestbreite", "Front-Mindesthöhe", "Front-Höchsthöhe", "Maximal Spalten"];
    const eintraege = p?.regelprotokoll.filter((r) => relevant.includes(r.regel)) ?? [];
    ziel.innerHTML = eintraege.length
      ? `<div class="warnung anpassung"><b>Von den Bauregeln angepasst</b> (gebaut wird: ${p!.spalten_anzahl} Spalte${p!.spalten_anzahl > 1 ? "n" : ""}, ${p!.faecher_anzahl} Fächer):
          <ul>${eintraege.map((r) => `<li>${esc(r.aenderung)} – ${esc(r.grund)}</li>`).join("")}</ul></div>`
      : "";
  }

  // ---------- Schritte 4–6 ----------
  private zeigeErgebnis() {
    this.zeigeAnpassung();
    const e = this.ergebnis;
    const leer = `<p class="leer">Noch kein Ergebnis.</p>`;
    if (!e) {
      for (const id of ["s4", "s5", "s6"]) {
        this.$(`#${id}-inhalt`).innerHTML = leer;
        this.$(`#${id}-kurz`).textContent = "";
      }
      return;
    }
    const { p, z, k, pb } = e;
    // Schritt 4
    const zaehl = FACHARTEN.map((a) => [a, p.fach_art.filter((x) => x === a).length] as const).filter(([, c]) => c > 0);
    this.$("#s4-kurz").textContent = `${p.spalten_anzahl} Sp. · ${zaehl.map(([a, c]) => `${c} ${c === 1 ? FACHART_NAMEN[a] : { schublade: "Schubladen", klappe: "Klappen", tuer: "Türen", offen: "offen" }[a]}`).join(", ")}`;
    this.$("#s4-inhalt").innerHTML = `
      <div class="vergleich">
        <figure>${this.st.bild ? `<img src="${this.st.bild.dataUrl}" alt="Vorlage">` : `<div class="ohnebild">kein Foto</div>`}<figcaption>Vorlage</figcaption></figure>
        <figure class="zeichnung" data-aktion="vergroessern">${kontrollZeichnung(p)}<figcaption>Skaliert (mm) – antippen zum Vergrößern</figcaption></figure>
      </div>
      <dl class="daten">
        <dt>Gesamt</dt><dd>${dez(p.gesamt_breite)} × ${dez(p.gesamt_hoehe)} × ${dez(p.gesamt_tiefe)} mm</dd>
        <dt>Korpus</dt><dd>${dez(p.korpus_breite)} × ${dez(p.korpus_hoehe)} × ${dez(p.korpus_tiefe)} mm, ${p.korpus_staerke} mm ${esc(p.korpus_material)}</dd>
        <dt>Lichte Maße</dt><dd>${dez(p.lichte_breite)} × ${dez(p.lichte_hoehe)} × ${dez(p.lichte_tiefe)} mm</dd>
        <dt>Sockel</dt><dd>${NAMEN.sockel[p.sockel_typ]}${p.sockel_hoehe ? `, ${p.sockel_hoehe} mm` : ""}${p.fuss_anzahl ? `, ${p.fuss_anzahl} × ${NAMEN.fuss[p.fuss_form]}` : ""}</dd>
        <dt>Deckel</dt><dd>${p.deckel_staerke} mm, ${p.deckel_aufgesetzt ? `aufgesetzt, Überstand ${p.deckel_ueberstand_seite} mm` : "zwischen den Seiten"}</dd>
        ${p.schubladen_anzahl ? `<dt>Führungen</dt><dd>Vollauszug ${p.fuehrung_laenge} mm, Luft ${p.fuehrung_luft_seite} mm je Seite</dd>` : ""}
        <dt>Fronten</dt><dd>${NAMEN.front[p.front_art]}, Fuge ${p.frontfuge} mm, ${NAMEN.griff[p.griff_art]}</dd>
      </dl>
      ${p.hinweise.length ? `<ul class="warnliste">${p.hinweise.map((h) => `<li>${esc(h)}</li>`).join("")}</ul>` : ""}
      <details class="unter"><summary>Regelprotokoll (${p.regelprotokoll.length})</summary>
        <ol class="protokoll">${p.regelprotokoll.map((r) => `<li><b>${esc(r.regel)}:</b> ${esc(r.aenderung)}<br><small>${esc(r.grund)}</small></li>`).join("")}</ol>
      </details>`;

    // Schritt 5
    this.$("#s5-kurz").textContent = euro(k.verkaufspreis_brutto);
    const arten = Object.keys(k.summen) as Kostenart[];
    this.$("#s5-inhalt").innerHTML = `
      <div class="preis">
        <div class="brutto">${euro(k.verkaufspreis_brutto)}</div>
        <div class="klein">Verkaufspreis brutto inkl. ${Math.round(k.mwst_satz * 100)} % MwSt. (${euro(k.mwst)}) · netto ${euro(k.verkaufspreis_netto)}</div>
        ${k.beispielwerte ? `<p class="warnung klein">Berechnet mit Beispiel-Kostensätzen.</p>` : ""}
      </div>
      <div class="kosten">
        ${arten
          .map((a) => {
            const pos = k.positionen.filter((x) => x.kostenart === a);
            return `<details class="kostenart"><summary><span>${KOSTENART_NAMEN[a]}</span><b>${euro(k.summen[a])}</b></summary>
              <ul>${pos.map((x) => `<li><span>${esc(x.bezeichnung)}<small>${dez(x.menge)} ${x.einheit} × ${euro(x.satz)}</small></span><b>${euro(x.betrag)}</b></li>`).join("")}</ul></details>`;
          })
          .join("")}
        <div class="summe"><span>Herstellkosten ohne Versand</span><b>${euro(k.herstellkosten_ohne_versand)}</b></div>
        <div class="summe"><span>× Aufschlag ${dez(k.aufschlagfaktor)} + Versand</span><b>${euro(k.verkaufspreis_netto)}</b></div>
        <div class="summe"><span>Deckungsbeitrag I (nach variablen Kosten)</span><b>${euro(k.deckungsbeitrag_1)}</b></div>
        <div class="summe"><span>Deckungsbeitrag II (nach allen Kosten)</span><b>${euro(k.deckungsbeitrag_2)} · ${dez(k.deckungsbeitrag_2_prozent)} %</b></div>
      </div>
      <p class="klein">CNC ${k.cnc_minuten} min · Handarbeit ${k.hand_minuten} min · Gewicht ca. ${dez(k.gewicht_kg)} kg · ${k.versandart === "paket" ? "Paketversand" : "Spedition"} · ${k.plattenanzahl} Platten</p>
      ${k.warnungen.length ? `<ul class="warnliste">${k.warnungen.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}`;

    // Schritt 6
    const gruppen = new Map<string, typeof z.teile>();
    for (const t of z.teile) gruppen.set(t.baugruppe, [...(gruppen.get(t.baugruppe) ?? []), t]);
    const teileAnzahl = z.teile.reduce((a, t) => a + t.anzahl, 0);
    this.$("#s6-kurz").textContent = `${teileAnzahl} Teile`;
    this.$("#s6-inhalt").innerHTML = `
      <h3>Exporte</h3>
      <div class="exporte">
        ${[
          ["csv", "teileliste.csv"],
          ["parameter", "parameter.json"],
          ["scad", "parameter.scad.json"],
          ["kalkulation", "kalkulation.json"],
        ]
          .map(
            ([id, name]) => `<div class="export"><span>${name}</span>
              <button class="knopf klein" data-aktion="export" data-art="${id}" data-weg="laden">Laden</button>
              <button class="knopf klein" data-aktion="export" data-art="${id}" data-weg="teilen">Teilen</button>
              <button class="knopf klein" data-aktion="export" data-art="${id}" data-weg="kopieren">Kopieren</button></div>`,
          )
          .join("")}
      </div>
      <h3>Teileliste <small>(${teileAnzahl} Teile, ${z.teile.length} Positionen)</small></h3>
      ${[...gruppen.entries()]
        .map(
          ([g, teile]) => `<details class="gruppe" ${g === "Korpus" ? "open" : ""}><summary>${esc(g)} <small>${teile.length}</small></summary>
            ${teile
              .map(
                (t) => `<article class="teil">
                <header><b>${esc(t.id)}</b> <span>${esc(t.bezeichnung)}</span>${t.anzahl > 1 ? `<em>${t.anzahl}×</em>` : ""}</header>
                <p class="mass">${dez(t.laenge)} × ${dez(t.breite)} × ${dez(t.staerke)} mm</p>
                <p class="klein">${esc(t.material)} · Faser ${t.faserrichtung === "laengs" ? "längs" : t.faserrichtung}${t.kanten.length ? ` · ${esc(t.kanten.join(", "))}` : ""}</p>
                ${t.hinweis ? `<p class="klein hinweis">${esc(t.hinweis)}</p>` : ""}
                <details class="skizze" data-teil="${esc(t.id)}"><summary>Skizze & ${t.bearbeitungen.length} Bearbeitungen</summary><div class="skizzeninhalt"></div></details>
              </article>`,
              )
              .join("")}
          </details>`,
        )
        .join("")}
      <h3>Beschläge</h3>
      <ul class="liste">${z.beschlaege.map((b) => `<li><span>${esc(b.bezeichnung)}${b.hinweis ? `<small>${esc(b.hinweis)}</small>` : ""}</span><b>${b.anzahl} ${b.einheit}</b></li>`).join("")}</ul>
      <h3>Plattenbedarf <small>(Streifen-Packung, Vorschau)</small></h3>
      ${pb
        .map((g) => {
          const svgs = plattenVorschau(g);
          return `<details class="gruppe"><summary>${esc(g.material)} ${g.staerke} mm <small>${g.platten.length} × ${g.format_laenge} × ${g.format_breite}</small></summary>
            <p class="klein">Teilefläche ${dez(g.teileflaeche_m2)} m² · Ausnutzung ${g.platten.map((pl) => `${Math.round(pl.ausnutzung * 100)} %`).join(", ")}</p>
            ${g.uebermass.length ? `<p class="warnung klein">Übermaß (passt nicht aufs Format): ${g.uebermass.map(esc).join(", ")}</p>` : ""}
            ${svgs.map((s, i) => `<figure class="platte">${s}<figcaption>Platte ${i + 1}</figcaption></figure>`).join("")}</details>`;
        })
        .join("")}
      <h3>Hinweise</h3>
      <ul class="warnliste">${z.hinweise.map((h) => `<li>${esc(h)}</li>`).join("")}</ul>`;
  }

  private skizze(details: HTMLDetailsElement) {
    const id = details.dataset.teil;
    const ziel = details.querySelector(".skizzeninhalt")!;
    if (!this.ergebnis || ziel.childElementCount) return;
    const t = this.ergebnis.z.teile.find((x) => x.id === id);
    if (!t) return;
    ziel.innerHTML = `${teilSkizze(t)}
      <p class="legende"><i class="l-oben"></i>Innen/oben <i class="l-unten"></i>Unterseite <i class="l-stirn"></i>Stirnseite · Nullpunkt unten links</p>
      ${t.bearbeitungen.length ? `<ul class="bearb">${t.bearbeitungen.map((b) => `<li><b>${b.typ}</b> ${esc(b.beschreibung)} · x ${dez(b.x)} / y ${dez(b.y)}${b.durchmesser ? ` · Ø ${dez(b.durchmesser)}` : ""}${b.laenge ? ` · L ${dez(b.laenge)}` : ""}${b.breite ? ` · B ${dez(b.breite)}` : ""} · T ${dez(b.tiefe)}</li>`).join("")}</ul>` : `<p class="klein">Keine Bearbeitungen.</p>`}`;
  }

  // ---------- Exporte ----------
  private exportInhalt(art: string): { name: string; text: string; mime: string } | null {
    const e = this.ergebnis;
    if (!e) return null;
    switch (art) {
      case "csv":
        return { name: "teileliste.csv", text: teilelisteCsv(e.z), mime: "text/csv;charset=utf-8" };
      case "parameter":
        return { name: "parameter.json", text: JSON.stringify(e.p, null, 2), mime: "application/json" };
      case "scad":
        return { name: "parameter.scad.json", text: JSON.stringify(openscadParameterSet(e.p), null, 2), mime: "application/json" };
      case "kalkulation":
        return { name: "kalkulation.json", text: JSON.stringify(e.k, null, 2), mime: "application/json" };
    }
    return null;
  }

  // ---------- Ereignisse ----------
  private async klick(ev: Event) {
    const ziel = (ev.target as HTMLElement).closest<HTMLElement>("[data-aktion]");
    if (!ziel) return;
    const a = ziel.dataset.aktion!;
    if (ziel.tagName === "BUTTON") ev.preventDefault();
    switch (a) {
      case "vorlage":
        this.vorlage(ziel.dataset.id!);
        break;
      case "beispiel":
        await this.beispiel(ziel.dataset.id!);
        break;
      case "einheit":
        this.st.einheit = ziel.dataset.wert as "cm" | "mm";
        this.zeigeMasse();
        this.merke();
        break;
      case "modus":
        this.st.modus = ziel.dataset.wert as Stand["modus"];
        this.zeigeMasse();
        this.merke();
        break;
      case "prompt-kopieren":
        try {
          await navigator.clipboard.writeText(chatPrompt());
          this.toast("Prompt kopiert – jetzt in der Claude-App einfügen");
        } catch {
          this.toast("Kopieren nicht erlaubt");
        }
        break;
      case "einfuegen":
        try {
          this.aboText = await navigator.clipboard.readText();
          this.zeigeMasse();
          if (this.aboText.trim()) await this.analysieren();
        } catch {
          this.toast("Kein Zugriff auf die Zwischenablage – bitte lange ins Feld tippen und „Einfügen“ wählen.");
        }
        break;
      case "analysieren":
        await this.analysieren();
        break;
      case "abbrechen":
        this.laeuft?.abort();
        break;
      case "spalten":
      case "schubladen":
      case "fachart":
        this.strukturKnopf(ziel);
        break;
      case "zuruecksetzen":
        this.st.eingabe = { ...this.st.eingabe, aenderungen: undefined };
        this.rechne();
        this.zeigeStruktur();
        this.zeigeErgebnis();
        this.merke();
        break;
      case "export": {
        const inhalt = this.exportInhalt(ziel.dataset.art!);
        if (inhalt) this.toast(await teilen(inhalt, ziel.dataset.weg as "laden" | "teilen" | "kopieren"));
        break;
      }
      case "vergroessern":
        ziel.classList.toggle("gross");
        break;
      case "einstellungen":
        this.einstellungen();
        break;
      case "verlauf":
        this.verlauf();
        break;
    }
  }

  private strukturKnopf(el: HTMLElement) {
    const ziel = el.dataset.ziel as "manuell" | "korrektur";
    const werte = ziel === "manuell" ? this.st.manuell : this.wirksam();
    const alt = werte.fach_arten ?? [];
    if (el.dataset.aktion === "spalten") {
      const n = Number(el.dataset.wert);
      werte.spalten = n;
      werte.schubladen_je_spalte = Array.from({ length: n }, (_, i) => werte.schubladen_je_spalte[i] ?? werte.schubladen_je_spalte[0] ?? 3);
      werte.fach_arten = werte.schubladen_je_spalte.map((k, i) => fachArtenFuer(alt[i] ?? alt[alt.length - 1], k));
    } else if (el.dataset.aktion === "fachart") {
      const i = Number(el.dataset.spalte);
      const j = Number(el.dataset.fach);
      const arten = werte.schubladen_je_spalte.map((k, x) => fachArtenFuer(alt[x], k));
      arten[i][j] = FACHARTEN[(FACHARTEN.indexOf(arten[i][j]) + 1) % FACHARTEN.length];
      werte.fach_arten = arten;
    } else {
      const i = Number(el.dataset.spalte);
      const neu = Math.min(8, Math.max(1, (werte.schubladen_je_spalte[i] ?? 3) + Number(el.dataset.delta)));
      werte.schubladen_je_spalte = [...werte.schubladen_je_spalte];
      werte.schubladen_je_spalte[i] = neu;
      werte.fach_arten = werte.schubladen_je_spalte.map((k, x) => fachArtenFuer(alt[x], k));
    }
    if (ziel === "manuell") {
      this.zeigeMasse();
      this.merke();
    } else this.korrigiere(werte);
  }

  /** Überträgt Korrekturen: Spalten/Schubladen/Sockel/Griff als Nutzeränderung an scale, Rest in die Struktur. */
  private korrigiere(w: ManuelleEingabe) {
    const s = this.st.struktur!;
    const aend: NonNullable<Eingabe["aenderungen"]> = {};
    if (w.spalten !== s.spalten.length) aend.spalten = w.spalten;
    const basis = s.spalten.map((sp) => sp.schubladen.length);
    const effektivBasis = Array.from({ length: w.spalten }, (_, i) => (aend.spalten ? basis[i] ?? basis[basis.length - 1] : basis[i]));
    if (w.schubladen_je_spalte.some((k, i) => k !== effektivBasis[i])) aend.schubladen_je_spalte = w.schubladen_je_spalte;
    if (w.fach_arten?.some((arten, i) => arten.some((x, j) => x !== this.basisArtenFuer(aend, i, w.schubladen_je_spalte[i])[j])))
      aend.fach_arten = w.fach_arten;
    if (w.sockel_typ !== s.sockel.typ) aend.sockel_typ = w.sockel_typ;
    if (w.griff !== s.griffe.art) aend.griff_art = w.griff;
    this.st.eingabe = { ...this.st.eingabe, aenderungen: Object.keys(aend).length ? aend : undefined };
    s.sockel.fussform = w.sockel_typ === "fuesse" ? (w.fussform === "keine" ? "konisch" : w.fussform) : s.sockel.fussform;
    if (w.sockel_typ !== "ohne" && w.sockel_typ !== "haengend")
      s.sockel.hoehe_rel_zur_gesamthoehe = w.sockel_rel || s.sockel.hoehe_rel_zur_gesamthoehe || 0.12;
    s.fronten = { art: w.front_art, fugenbild: w.fugenbild };
    s.deckel = { ueberstand: w.deckel_ueberstand, staerke_optik: w.deckel_optik };
    this.rechne();
    this.zeigeStruktur();
    this.zeigeErgebnis();
    this.merke();
  }

  private aenderung(ev: Event, fertig: boolean) {
    const el = ev.target as HTMLInputElement | HTMLSelectElement;
    if (el instanceof HTMLDetailsElement) return;
    const feld = el.dataset?.feld;
    if (!feld) return;
    if (feld === "datei" && fertig) {
      const f = (el as HTMLInputElement).files?.[0];
      if (f) void this.neuesFoto(f);
      (el as HTMLInputElement).value = "";
      return;
    }
    if (feld === "abo-antwort") {
      this.aboText = el.value;
      return;
    }
    if (feld === "mass") {
      const roh = Number(el.value.replace(",", ".").replace(/[^\d.]/g, ""));
      if (!Number.isFinite(roh) || roh <= 0) return;
      const mm = Math.round(this.st.einheit === "cm" ? roh * 10 : roh);
      if (!fertig && mm < 100) return; // beim Tippen nicht mit Teilwerten rechnen
      const name = el.dataset.name as "breite" | "hoehe" | "tiefe";
      this.st.eingabe = { ...this.st.eingabe, [name]: mm };
      this.nachEingabe(fertig);
      return;
    }
    if (!fertig && el.type !== "range") return;
    if (feld === "holzart") {
      this.st.eingabe = { ...this.st.eingabe, holzart: el.value as Holzart };
      this.nachEingabe(true);
    } else if (feld === "oberflaeche") {
      this.st.eingabe = { ...this.st.eingabe, oberflaeche: el.value as Stand["eingabe"]["oberflaeche"] };
      this.nachEingabe(true);
    } else if (feld === "struktur") {
      const ziel = el.dataset.ziel as "manuell" | "korrektur";
      const werte = ziel === "manuell" ? this.st.manuell : this.wirksam();
      const name = el.dataset.name as keyof ManuelleEingabe;
      const wert = el.type === "checkbox" ? (el as HTMLInputElement).checked : el.type === "range" ? Number(el.value) : el.value;
      (werte as unknown as Record<string, unknown>)[name] = wert;
      if (name === "sockel_typ" && wert === "fuesse" && werte.fussform === "keine") werte.fussform = "konisch";
      if (ziel === "manuell") {
        if (fertig) this.zeigeMasse();
        this.merke();
      } else if (fertig || el.type === "range") {
        if (!fertig) {
          // Schieberegler: nur neu rechnen, Formular nicht neu aufbauen
          const s = this.st.struktur!;
          s.sockel.hoehe_rel_zur_gesamthoehe = Number(el.value);
          el.previousElementSibling!.querySelector("small")!.textContent = `${Math.round(Number(el.value) * 100)} % der Höhe`;
          this.rechne();
          this.zeigeErgebnis();
          this.merke();
        } else this.korrigiere(werte);
      }
    }
  }

  private nachEingabe(fertig: boolean) {
    this.rechne();
    this.zeigeErgebnis();
    const kurz = this.$("#s2-kurz");
    const e = this.st.eingabe;
    kurz.textContent = `${this.anzeigeWert(e.breite)} × ${this.anzeigeWert(e.hoehe)} × ${this.anzeigeWert(e.tiefe)} ${this.st.einheit} · ${HOLZART_NAMEN[e.holzart]}`;
    if (fertig) this.merke();
  }

  // ---------- Einstellungen ----------
  private einstellungen() {
    const dlg = this.root.querySelector<HTMLDialogElement>("#dlg-einstellungen")!;
    const regeln = mitStandard((speicher.ladeRegeln() ?? undefined) as Partial<Regeln> | undefined);
    const kosten = kostensaetzeMitStandard(speicher.ladeKosten());
    const key = speicher.apiKey();
    dlg.innerHTML = `
      <form method="dialog" class="dlgkopf"><h2>Einstellungen</h2><button class="kopfknopf" aria-label="Schließen">✕</button></form>
      <div class="dlginhalt">
        <section>
          <h3>Claude-API-Schlüssel</h3>
          <p class="warnung klein"><b>Nur für den Eigengebrauch:</b> Der Schlüssel wird ausschließlich im Speicher dieses Geräts (localStorage) abgelegt und direkt an die Anthropic-API gesendet. Für echte Kunden kommt später ein Proxy davor.</p>
          <label class="feld"><span>Schlüssel ${key ? `<small>gespeichert (…${esc(key.slice(-4))})</small>` : ""}</span>
            <input type="password" id="api-key" placeholder="sk-ant-…" autocomplete="off" value=""></label>
          <div class="knopfreihe">
            <button class="knopf primaer" data-e="key-speichern">Speichern</button>
            ${key ? `<button class="knopf" data-e="key-loeschen">Löschen</button>` : ""}
          </div>
        </section>
        <section>
          <h3>Konstruktionsregeln <small>(mm, Annahmen)</small></h3>
          <div class="autoform" data-ziel="regeln">${autoFormular(regeln, "")}</div>
          <button class="knopf" data-e="regeln-reset">Regeln auf Standard</button>
        </section>
        <section>
          <h3>Kostensätze <small>(netto, Beispielwerte)</small></h3>
          <div class="autoform" data-ziel="kosten">${autoFormular(kosten, "")}</div>
          <button class="knopf" data-e="kosten-reset">Kostensätze auf Standard</button>
        </section>
        <section>
          <h3>Export / Import</h3>
          <div class="knopfreihe">
            <button class="knopf" data-e="export-laden">Einstellungen als JSON laden</button>
            <button class="knopf" data-e="export-teilen">Teilen</button>
            <label class="knopf">JSON importieren<input type="file" accept="application/json,.json" id="import-datei" hidden></label>
          </div>
          <p class="klein">Der API-Schlüssel wird nicht exportiert.</p>
        </section>
      </div>`;
    const rechneNeu = () => {
      this.rechne();
      this.zeigeMasse();
      this.zeigeErgebnis();
    };
    dlg.onclick = async (ev) => {
      const b = (ev.target as HTMLElement).closest<HTMLElement>("[data-e]");
      if (!b) return;
      ev.preventDefault();
      switch (b.dataset.e) {
        case "key-speichern": {
          const v = (dlg.querySelector("#api-key") as HTMLInputElement).value.trim();
          if (v) {
            speicher.setzeApiKey(v);
            this.st.modus = "claude";
            this.toast("Schlüssel gespeichert");
          }
          this.einstellungen();
          rechneNeu();
          break;
        }
        case "key-loeschen":
          speicher.setzeApiKey("");
          this.toast("Schlüssel gelöscht");
          this.einstellungen();
          rechneNeu();
          break;
        case "regeln-reset":
          speicher.speichereRegeln(null);
          this.einstellungen();
          rechneNeu();
          break;
        case "kosten-reset":
          speicher.speichereKosten(null);
          this.einstellungen();
          rechneNeu();
          break;
        case "export-laden":
        case "export-teilen": {
          const text = JSON.stringify({ regeln: regeln, kostensaetze: kostensaetzeMitStandard(speicher.ladeKosten()) }, null, 2);
          this.toast(await teilen({ name: "einstellungen.json", text, mime: "application/json" }, b.dataset.e === "export-laden" ? "laden" : "teilen"));
          break;
        }
      }
    };
    dlg.onchange = async (ev) => {
      const el = ev.target as HTMLInputElement;
      if (el.id === "import-datei" && el.files?.[0]) {
        try {
          const json = JSON.parse(await el.files[0].text());
          if (json.regeln) speicher.speichereRegeln(json.regeln);
          if (json.kostensaetze) speicher.speichereKosten(json.kostensaetze);
          if (!json.regeln && !json.kostensaetze) throw new Error("Datei enthält weder „regeln“ noch „kostensaetze“.");
          this.toast("Einstellungen importiert");
          this.einstellungen();
          rechneNeu();
        } catch (e) {
          this.toast(`Import fehlgeschlagen: ${(e as Error).message}`);
        }
        return;
      }
      const pfad = el.dataset.pfad;
      if (!pfad) return;
      const ziel = el.closest<HTMLElement>(".autoform")!.dataset.ziel;
      const basis: Record<string, unknown> = ziel === "regeln"
        ? structuredClone(mitStandard((speicher.ladeRegeln() ?? undefined) as Partial<Regeln> | undefined)) as unknown as Record<string, unknown>
        : structuredClone(kostensaetzeMitStandard(speicher.ladeKosten())) as unknown as Record<string, unknown>;
      const ok = setzePfad(basis, pfad, el);
      if (!ok) {
        this.toast("Ungültiger Wert");
        return;
      }
      if (ziel === "regeln") speicher.speichereRegeln(basis);
      else speicher.speichereKosten(basis);
      rechneNeu();
      this.toast("Gespeichert – neu berechnet");
    };
    if (!dlg.open) dlg.showModal();
  }

  private verlauf() {
    const dlg = this.root.querySelector<HTMLDialogElement>("#dlg-verlauf")!;
    const liste = speicher.ladeVerlauf();
    dlg.innerHTML = `
      <form method="dialog" class="dlgkopf"><h2>Verlauf <small>(letzte 10)</small></h2><button class="kopfknopf" aria-label="Schließen">✕</button></form>
      <div class="dlginhalt">
        ${liste.length ? `<ul class="verlauf">${liste
          .map(
            (v, i) => `<li><button data-v="${i}">${v.thumb ? `<img src="${v.thumb}" alt="">` : `<span class="ohnebild"></span>`}
              <span><b>${esc(v.name)}</b><small>${new Date(v.zeit).toLocaleString("de-DE")} · ${v.eingabe.breite / 10} × ${v.eingabe.hoehe / 10} × ${v.eingabe.tiefe / 10} cm · ${HOLZART_NAMEN[v.eingabe.holzart]}</small></span>
              <b>${euro(v.preis_brutto)}</b></button></li>`,
          )
          .join("")}</ul><button class="knopf" data-v="loeschen">Verlauf löschen</button>` : `<p class="leer">Noch keine Anfragen.</p>`}
      </div>`;
    dlg.onclick = (ev) => {
      const b = (ev.target as HTMLElement).closest<HTMLElement>("[data-v]");
      if (!b) return;
      if (b.dataset.v === "loeschen") {
        speicher.loescheVerlauf();
        this.verlauf();
        return;
      }
      const v = liste[Number(b.dataset.v)];
      this.st.eingabe = v.eingabe;
      this.st.struktur = v.struktur;
      this.st.manuell = strukturZuManuell(v.struktur);
      this.st.analyse = { quelle: `Verlauf vom ${new Date(v.zeit).toLocaleString("de-DE")}`, warnungen: [] };
      if (v.thumb) this.st.bild = { dataUrl: v.thumb, name: v.name };
      this.apiBild = null;
      this.rechne();
      this.oeffne("s3", "s4", "s5", "s6");
      this.alles();
      this.merke();
      dlg.close();
    };
    if (!dlg.open) dlg.showModal();
  }

  /** Lazy: Teilskizzen erst beim Aufklappen zeichnen. */
  installiereSkizzen() {
    this.root.addEventListener(
      "toggle",
      (e) => {
        const d = e.target as HTMLDetailsElement;
        if (d.classList?.contains("skizze") && d.open) this.skizze(d);
      },
      true,
    );
  }
}

// ---------- Auto-Formular für verschachtelte Einstellungen ----------
const LABEL: Record<string, string> = {
  hinweis: "Hinweis",
  material_eur_m2: "Material €/m² je Stärke (mm)",
  rohdichte: "Rohdichte kg/m³",
  staerken: "Plattenstärken je Holzart",
  fuehrung_laengen: "Führungslängen (Liste, mm)",
  fuehrung_paar_eur: "Führung €/Paar je Länge",
  fuss_eur: "Fuß €/Stk",
  oberflaeche_eur_m2: "Oberfläche €/m²",
};
const lesbar = (k: string) => LABEL[k] ?? k.replace(/_/g, " ").replace(/\beur\b/g, "€").replace(/\bm2\b/g, "m²");

function autoFormular(obj: unknown, pfad: string): string {
  if (obj === null || typeof obj !== "object" || Array.isArray(obj)) return "";
  return Object.entries(obj as Record<string, unknown>)
    .map(([k, v]) => {
      const p = pfad ? `${pfad}.${k}` : k;
      if (Array.isArray(v))
        return `<label class="feld"><span>${esc(lesbar(k))}</span><input type="text" data-pfad="${p}" data-typ="liste" value="${esc(v.join(", "))}"></label>`;
      if (typeof v === "object" && v !== null)
        return `<details class="unter"><summary>${esc(lesbar(k))}</summary><div class="autoform-gruppe">${autoFormular(v, p)}</div></details>`;
      if (typeof v === "boolean")
        return `<label class="feld check"><input type="checkbox" data-pfad="${p}" data-typ="bool" ${v ? "checked" : ""}><span>${esc(lesbar(k))}</span></label>`;
      if (typeof v === "number")
        return `<label class="feld zeile"><span>${esc(lesbar(k))}</span><input type="text" inputmode="decimal" data-pfad="${p}" data-typ="zahl" value="${String(v).replace(".", ",")}"></label>`;
      return `<label class="feld"><span>${esc(lesbar(k))}</span><input type="text" data-pfad="${p}" data-typ="text" value="${esc(String(v))}"></label>`;
    })
    .join("");
}

function setzePfad(obj: Record<string, unknown>, pfad: string, el: HTMLInputElement): boolean {
  const teile = pfad.split(".");
  let o = obj as Record<string, unknown>;
  for (const t of teile.slice(0, -1)) o = o[t] as Record<string, unknown>;
  const k = teile[teile.length - 1];
  switch (el.dataset.typ) {
    case "zahl": {
      const n = Number(el.value.replace(",", "."));
      if (!Number.isFinite(n)) return false;
      o[k] = n;
      return true;
    }
    case "bool":
      o[k] = el.checked;
      return true;
    case "liste": {
      const l = el.value.split(/[;,\s]+/).filter(Boolean).map(Number);
      if (!l.length || l.some((x) => !Number.isFinite(x))) return false;
      o[k] = l;
      return true;
    }
    default:
      o[k] = el.value;
      return true;
  }
}

export { STANDARD_REGELN, STANDARD_KOSTENSAETZE };
