import type { Holzart } from "./schema";

/**
 * Konstruktionsregeln. Alle Werte sind Annahmen (siehe docs/ANNAHMEN.md) und in den Einstellungen änderbar.
 * Maße in mm.
 */
export interface MaterialStaerken {
  /** Korpus, Fronten, Sockelteile */
  korpus: number;
  /** Deckel bei Optik „massiv“ */
  deckel_massiv: number;
  zarge: number;
  zarge_material: string;
  rueckwand: number;
  rueckwand_material: string;
  schubkasten_boden: number;
  schubkasten_boden_material: string;
}

export interface Regeln {
  min_breite: number;
  max_breite: number;
  min_hoehe: number;
  max_hoehe: number;
  min_tiefe: number;
  max_tiefe: number;
  max_spalten: number;
  /** Mindest-Lichtbreite einer Spalte; schmalere werden mit dem Nachbarn zusammengelegt */
  min_spalten_breite: number;
  /** Mittelwand/zusätzliche Spalte, wenn ein Schubkasten breiter würde */
  max_schubkasten_breite: number;
  frontfuge: number;
  frontfuge_breit: number;
  front_min_hoehe: number;
  front_max_hoehe: number;
  /** Mindesthöhe für Klappen, Türen und offene Fächer */
  fach_min_hoehe: number;
  /** Klappen höher als dieses Maß werden geteilt (Klappenhalter-Grenze) */
  klappe_max_hoehe: number;
  /** Türen ab dieser Frontbreite zweiflügelig */
  tuer_zweifluegelig_ab: number;
  /** Hängende Montage: Höchstmaße (darüber Hinweis) */
  haengend_max_hoehe: number;
  haengend_max_breite: number;
  fuehrung_luft_seite: number;
  fuehrung_laengen: number[];
  fuehrung_abstand_hinten: number;
  kasten_hoehe_abzug: number;
  kasten_min_hoehe: number;
  /** Abstand Kastenunterkante über Unterkante Front bzw. Schubladenöffnung */
  kasten_abstand_unten: number;
  sockel_min_hoehe: number;
  sockel_max_hoehe: number;
  sockel_standard_rel: number;
  sockel_rueckversatz: number;
  deckel_ueberstand: number;
  rueckwand_nut_abstand: number;
  rueckwand_nut_tiefe: number;
  schubkasten_nut_tiefe: number;
  schubkasten_nut_hoehe: number;
  kippsicherung_ab_hoehe: number;
  /** Ab dieser Gesamtbreite 6 statt 4 Füße */
  sechs_fuesse_ab_breite: number;
  /** Vorderstück am Schubkasten erzeugen (Front wird aufgesetzt) */
  front_aufgesetzt: boolean;
  /** Leimholz-Standardbreite: breitere Teile müssen verleimt werden */
  leimholz_max_breite: number;
  staerken: Record<Holzart, MaterialStaerken>;
}

const massiv = (korpus: number, rueckwandMaterial: string): MaterialStaerken => ({
  korpus,
  deckel_massiv: 26,
  zarge: 15,
  zarge_material: "gleich",
  rueckwand: 4,
  rueckwand_material: rueckwandMaterial,
  schubkasten_boden: 8,
  schubkasten_boden_material: "Birke-Sperrholz",
});

export const STANDARD_REGELN: Regeln = {
  min_breite: 400,
  max_breite: 2400,
  min_hoehe: 250,
  max_hoehe: 1300,
  min_tiefe: 300,
  max_tiefe: 600,
  max_spalten: 3,
  min_spalten_breite: 250,
  max_schubkasten_breite: 1000,
  frontfuge: 3,
  frontfuge_breit: 5,
  front_min_hoehe: 90,
  front_max_hoehe: 350,
  fach_min_hoehe: 120,
  klappe_max_hoehe: 500,
  tuer_zweifluegelig_ab: 600,
  haengend_max_hoehe: 700,
  haengend_max_breite: 2000,
  fuehrung_luft_seite: 13,
  fuehrung_laengen: [250, 300, 350, 400, 450, 500, 550],
  fuehrung_abstand_hinten: 10,
  kasten_hoehe_abzug: 40,
  kasten_min_hoehe: 60,
  kasten_abstand_unten: 15,
  sockel_min_hoehe: 30,
  sockel_max_hoehe: 250,
  sockel_standard_rel: 0.12,
  sockel_rueckversatz: 30,
  deckel_ueberstand: 15,
  rueckwand_nut_abstand: 10,
  rueckwand_nut_tiefe: 8,
  schubkasten_nut_tiefe: 6,
  schubkasten_nut_hoehe: 10,
  kippsicherung_ab_hoehe: 900,
  sechs_fuesse_ab_breite: 1400,
  front_aufgesetzt: true,
  leimholz_max_breite: 600,
  staerken: {
    kiefer: massiv(18, "HDF weiß"),
    fichte: massiv(18, "HDF weiß"),
    buche: massiv(20, "HDF weiß"),
    eiche: massiv(20, "Sperrholz Eiche furniert"),
    esche: massiv(20, "Sperrholz Esche furniert"),
    nussbaum: massiv(20, "Sperrholz Nussbaum furniert"),
    birke_multiplex: {
      korpus: 18,
      deckel_massiv: 24,
      zarge: 12,
      zarge_material: "gleich",
      rueckwand: 4,
      rueckwand_material: "Birke-Sperrholz",
      schubkasten_boden: 8,
      schubkasten_boden_material: "Birke-Sperrholz",
    },
  },
};

/** Materialbezeichnung der Hauptplatten je Holzart. */
export function korpusMaterial(holzart: Holzart): string {
  const namen: Record<Holzart, string> = {
    kiefer: "Kiefer Leimholz",
    fichte: "Fichte Leimholz",
    buche: "Buche Leimholz",
    eiche: "Eiche Leimholz",
    esche: "Esche Leimholz",
    nussbaum: "Nussbaum Leimholz",
    birke_multiplex: "Birke-Multiplex",
  };
  return namen[holzart];
}

/** Ist das Material Plattenware (keine ausgeprägte Faserrichtung, kein nennenswerter Schwund)? */
export function istPlattenware(material: string): boolean {
  return /multiplex|sperrholz|hdf|mdf/i.test(material);
}

/** Differentielles Schwindmaß tangential in % je % Holzfeuchteänderung (Literaturwerte, gerundet). */
export const SCHWINDMASS_TANGENTIAL: Record<Holzart, number> = {
  kiefer: 0.36,
  fichte: 0.36,
  buche: 0.41,
  eiche: 0.36,
  esche: 0.38,
  nussbaum: 0.29,
  birke_multiplex: 0.02,
};

/** Führt Benutzer-Regeln mit den Standardwerten zusammen (fehlende Felder → Standard). */
export function mitStandard(regeln?: Partial<Regeln>): Regeln {
  if (!regeln) return STANDARD_REGELN;
  return {
    ...STANDARD_REGELN,
    ...regeln,
    staerken: { ...STANDARD_REGELN.staerken, ...(regeln.staerken ?? {}) },
  };
}
