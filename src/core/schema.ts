import { z } from "zod";

/** Version des Parametersatzes. Bei Schemaänderungen erhöhen (siehe docs/SCHNITTSTELLE.md). */
export const SCHEMA_VERSION = "1.1.0";

export const HOLZARTEN = ["kiefer", "fichte", "buche", "eiche", "esche", "nussbaum", "birke_multiplex"] as const;
export type Holzart = (typeof HOLZARTEN)[number];
export const HOLZART_NAMEN: Record<Holzart, string> = {
  kiefer: "Kiefer",
  fichte: "Fichte",
  buche: "Buche",
  eiche: "Eiche",
  esche: "Esche",
  nussbaum: "Nussbaum",
  birke_multiplex: "Birke-Multiplex",
};

export const OBERFLAECHEN = ["geoelt", "lackiert", "gebeizt"] as const;
export type Oberflaeche = (typeof OBERFLAECHEN)[number];
export const SOCKELTYPEN = ["fuesse", "sockelblende", "kufen", "ohne", "haengend"] as const;
export type SockelTyp = (typeof SOCKELTYPEN)[number];
export const FUSSFORMEN = ["konisch", "gerade", "metall_haarnadel", "keine"] as const;
export type Fussform = (typeof FUSSFORMEN)[number];
export const GRIFFARTEN = ["knopf", "buegel", "griffleiste", "griffmulde_gefraest", "push_to_open"] as const;
export type GriffArt = (typeof GRIFFARTEN)[number];
export const FRONTARTEN = ["aufliegend", "eingelegt"] as const;
export type FrontArt = (typeof FRONTARTEN)[number];
/** Art eines Fachs: Schublade, Klappe (nach unten öffnend), Tür (seitlich angeschlagen), offenes Fach. */
export const FACHARTEN = ["schublade", "klappe", "tuer", "offen"] as const;
export type FachArt = (typeof FACHARTEN)[number];
export const FACHART_NAMEN: Record<FachArt, string> = { schublade: "Schublade", klappe: "Klappe", tuer: "Tür", offen: "offen" };

/** Fach-Arten einer Spalte auf k Fächer bringen (Index für Index, Rest wie das letzte Fach). */
export function fachArtenFuer(basis: readonly FachArt[] | undefined, k: number): FachArt[] {
  const b = basis?.length ? basis : (["schublade"] as FachArt[]);
  return Array.from({ length: k }, (_, j) => b[j] ?? b[b.length - 1]);
}

/**
 * Ergebnis der Bilderkennung: nur Struktur und Proportionen, keine absoluten Maße.
 * Wird auch als Structured-Output-Schema an Claude geschickt, darum ohne min/max-Constraints
 * (Summen/Bereiche prüft `pruefeStruktur`).
 */
export const KommodeStrukturSchema = z.object({
  ist_kommode: z
    .boolean()
    .describe("true, wenn das Bild ein Kastenmöbel zeigt: Kommode, Sideboard oder Lowboard mit Schubladen, Klappen, Türen oder offenen Fächern"),
  begruendung: z.string().describe("Kurze Begründung auf Deutsch"),
  konfidenz: z.number().describe("Sicherheit der Erkennung zwischen 0 und 1"),
  ansicht: z.enum(["frontal", "schraeg", "seitlich"]),
  verhaeltnis_breite_zu_hoehe: z.number().describe("Breite / Höhe des Korpus ohne Sockel"),
  spalten: z
    .array(
      z.object({
        breite_rel: z.number().describe("Anteil an der Korpusbreite, Summe aller Spalten = 1"),
        schubladen: z
          .array(
            z.object({
              hoehe_rel: z.number().describe("Anteil an der Fronthöhe der Spalte, Summe = 1"),
              art: z.enum(FACHARTEN).describe("schublade, klappe, tuer oder offen"),
            }),
          )
          .describe("Fächer (Schubladen, Klappen, Türen, offene Fächer) von oben nach unten"),
      }),
    )
    .describe("Spalten von links nach rechts"),
  sockel: z.object({
    typ: z.enum(SOCKELTYPEN),
    hoehe_rel_zur_gesamthoehe: z.number().describe("Sockel- bzw. Fußhöhe / Gesamthöhe"),
    fussform: z.enum(FUSSFORMEN),
  }),
  deckel: z.object({
    ueberstand: z.boolean(),
    staerke_optik: z.enum(["duenn", "normal", "massiv"]),
  }),
  fronten: z.object({
    art: z.enum(FRONTARTEN),
    fugenbild: z.enum(["schmal", "breit"]),
  }),
  griffe: z.object({ art: z.enum(GRIFFARTEN) }),
  holz_optik: z.string().describe("z. B. eiche_hell, nussbaum, kiefer, weiss_lackiert"),
  oberflaeche: z.enum(OBERFLAECHEN),
  nicht_abbildbar: z.array(z.string()).describe("Details, die die Vorlage nicht abbilden kann"),
});
export type KommodeStruktur = z.infer<typeof KommodeStrukturSchema>;

/** Nutzereingabe für die Skalierung. Maße in mm, Gesamtmaße inkl. Sockel und Deckel. */
export const EingabeSchema = z.object({
  breite: z.number(),
  hoehe: z.number(),
  tiefe: z.number(),
  holzart: z.enum(HOLZARTEN),
  oberflaeche: z.enum(OBERFLAECHEN).optional(),
  aenderungen: z
    .object({
      spalten: z.number().int().optional(),
      schubladen_je_spalte: z.array(z.number().int()).optional(),
      /** Fach-Arten je Spalte (von oben nach unten); gilt, wenn die Länge zur Fachzahl passt. */
      fach_arten: z.array(z.array(z.enum(FACHARTEN))).optional(),
      sockel_typ: z.enum(SOCKELTYPEN).optional(),
      griff_art: z.enum(GRIFFARTEN).optional(),
    })
    .optional(),
});
export type Eingabe = z.infer<typeof EingabeSchema>;

export const RegelEintragSchema = z.object({
  regel: z.string(),
  aenderung: z.string(),
  grund: z.string(),
});
export type RegelEintrag = z.infer<typeof RegelEintragSchema>;

const mm = z.number();
const mmListe = z.array(z.number());

/**
 * Vollständiger, flacher Parametersatz (mm). Wird 1:1 als OpenSCAD-Parametersatz verwendet.
 * Schubladen stehen als parallele Listen `schublade_*` (Index i = Schublade i, Spalte für Spalte von links,
 * innerhalb der Spalte von oben nach unten).
 */
export const KommodeParameterSchema = z.object({
  schema_version: z.string(),
  holzart: z.enum(HOLZARTEN),
  oberflaeche: z.enum(OBERFLAECHEN),
  // Gesamtmaße
  gesamt_breite: mm,
  gesamt_hoehe: mm,
  gesamt_tiefe: mm,
  // Korpus
  korpus_breite: mm,
  korpus_hoehe: mm,
  korpus_tiefe: mm,
  korpus_staerke: mm,
  korpus_material: z.string(),
  lichte_breite: mm,
  lichte_hoehe: mm,
  lichte_tiefe: mm,
  // Deckel
  deckel_aufgesetzt: z.boolean(),
  deckel_ueberstand_seite: mm,
  deckel_ueberstand_vorn: mm,
  deckel_staerke: mm,
  boden_staerke: mm,
  // Rückwand
  rueckwand_staerke: mm,
  rueckwand_material: z.string(),
  rueckwand_nut_abstand: mm,
  rueckwand_nut_tiefe: mm,
  // Sockel
  sockel_typ: z.enum(SOCKELTYPEN),
  sockel_hoehe: mm,
  sockel_rueckversatz: mm,
  fuss_form: z.enum(FUSSFORMEN),
  fuss_anzahl: z.number().int(),
  // Spalten
  spalten_anzahl: z.number().int(),
  mittelwand_anzahl: z.number().int(),
  spalten_lichte_breiten: mmListe,
  spalten_x: mmListe,
  // Fronten
  front_art: z.enum(FRONTARTEN),
  front_aufgesetzt: z.boolean(),
  front_staerke: mm,
  front_material: z.string(),
  frontfuge: mm,
  griff_art: z.enum(GRIFFARTEN),
  // Fächer (parallele Listen schublade_*, Index i = Fach i; Kastenmaße 0 bei Nicht-Schubladen)
  faecher_anzahl: z.number().int(),
  fach_art: z.array(z.enum(FACHARTEN)),
  /** Türflügel je Fach (1 oder 2 bei Türen, sonst 0) */
  fach_fluegel: z.array(z.number().int()),
  /** Anzahl echter Schubladen */
  schubladen_anzahl: z.number().int(),
  schublade_spalte: z.array(z.number().int()),
  schublade_front_x: mmListe,
  schublade_front_y: mmListe,
  schublade_front_breite: mmListe,
  schublade_front_hoehe: mmListe,
  schublade_kasten_breite: mmListe,
  schublade_kasten_hoehe: mmListe,
  schublade_kasten_tiefe: mmListe,
  schublade_kasten_y: mmListe,
  fuehrung_laenge: mm,
  fuehrung_luft_seite: mm,
  zargen_staerke: mm,
  zargen_material: z.string(),
  schubkasten_boden_staerke: mm,
  schubkasten_boden_material: z.string(),
  // Sicherheit
  kippsicherung: z.boolean(),
  hinweise: z.array(z.string()),
  regelprotokoll: z.array(RegelEintragSchema),
});
export type KommodeParameter = z.infer<typeof KommodeParameterSchema>;

export type Faserrichtung = "laengs" | "quer" | "egal";
export type BearbeitungsTyp = "nut" | "bohrung" | "lamello" | "tasche" | "griffbohrung";

export interface Bearbeitung {
  typ: BearbeitungsTyp;
  /** Position in mm vom Teil-Nullpunkt (unten links, x entlang der Länge, y entlang der Breite). */
  x: number;
  y: number;
  /** Bohrung: Durchmesser; Nut/Tasche: Breite (quer zur Länge). */
  durchmesser?: number;
  breite?: number;
  /** Nut/Tasche: Länge in Teil-x-Richtung (bzw. y, wenn richtung = "y"). */
  laenge?: number;
  richtung?: "x" | "y";
  tiefe: number;
  seite?: "oben" | "unten" | "stirn";
  beschreibung: string;
}

export interface Teil {
  id: string;
  bezeichnung: string;
  baugruppe: string;
  material: string;
  staerke: number;
  /** Länge = in Faserrichtung (bei Plattenware: längere Seite). */
  laenge: number;
  breite: number;
  anzahl: number;
  faserrichtung: Faserrichtung;
  /** Sichtbare oder zu bearbeitende Kanten, z. B. "vorn sichtbar, Fase 1 mm". */
  kanten: string[];
  bearbeitungen: Bearbeitung[];
  /** Anzahl sichtbarer Flächen (für die Oberflächenkalkulation): 0, 1 oder 2. */
  sichtseiten: number;
  /** Plattenware (Multiplex, HDF, Sperrholz) oder Massivholz-Leimholz. */
  plattenware: boolean;
  hinweis: string;
}

export type BeschlagArt =
  | "fuehrung"
  | "griff"
  | "griffleiste"
  | "push_to_open"
  | "verbinder"
  | "schraube"
  | "fuss"
  | "kippsicherung"
  | "scharnier"
  | "klappenhalter"
  | "bodentraeger"
  | "aufhaengung"
  | "sonstiges";

export interface Beschlag {
  id: string;
  art: BeschlagArt;
  bezeichnung: string;
  anzahl: number;
  einheit: "Stk" | "Paar" | "Satz";
  /** Optionale Kenngröße, z. B. Führungslänge oder Griff-Lochabstand. */
  mass?: number;
  hinweis?: string;
}

export interface Zerlegung {
  teile: Teil[];
  beschlaege: Beschlag[];
  hinweise: string[];
}

/** Prüft fachliche Bedingungen, die das Structured-Output-Schema nicht ausdrücken kann. */
export function pruefeStruktur(s: KommodeStruktur): string[] {
  const fehler: string[] = [];
  if (!s.ist_kommode) return fehler;
  if (s.spalten.length < 1) fehler.push("Keine Spalten erkannt.");
  const summe = s.spalten.reduce((a, sp) => a + sp.breite_rel, 0);
  if (Math.abs(summe - 1) > 0.05) fehler.push(`Spaltenbreiten ergeben ${summe.toFixed(2)} statt 1.`);
  s.spalten.forEach((sp, i) => {
    if (sp.schubladen.length < 1) fehler.push(`Spalte ${i + 1} hat keine Fächer.`);
    const sh = sp.schubladen.reduce((a, d) => a + d.hoehe_rel, 0);
    if (Math.abs(sh - 1) > 0.05) fehler.push(`Spalte ${i + 1}: Fachhöhen ergeben ${sh.toFixed(2)} statt 1.`);
    if (sp.schubladen.some((d) => !(d.hoehe_rel > 0))) fehler.push(`Spalte ${i + 1}: Fachhöhe ≤ 0.`);
  });
  if (s.konfidenz < 0 || s.konfidenz > 1) fehler.push("Konfidenz liegt nicht zwischen 0 und 1.");
  if (!(s.verhaeltnis_breite_zu_hoehe > 0)) fehler.push("Verhältnis Breite/Höhe ungültig.");
  return fehler;
}

/** Ältere Strukturen (Schema 1.0) kennen kein `art` je Fach: als Schublade ergänzen. Ändert das Objekt. */
export function ergaenzeFachArten(json: unknown): unknown {
  const sp = (json as { spalten?: unknown })?.spalten;
  if (Array.isArray(sp))
    for (const s of sp) {
      const f = (s as { schubladen?: unknown })?.schubladen;
      if (Array.isArray(f)) for (const d of f) if (d && typeof d === "object" && !("art" in d)) (d as Record<string, unknown>).art = "schublade";
    }
  return json;
}

/** Normalisiert Anteile (Summe 1), ersetzt ungültige Werte durch Gleichverteilung. */
export function normiere(werte: number[]): number[] {
  const sauber = werte.map((w) => (Number.isFinite(w) && w > 0 ? w : 0));
  const summe = sauber.reduce((a, b) => a + b, 0);
  if (summe <= 0) return werte.map(() => 1 / werte.length);
  return sauber.map((w) => w / summe);
}
