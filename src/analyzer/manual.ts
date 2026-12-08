import { fachArtenFuer, type FachArt, type FrontArt, Fussform, GriffArt, KommodeStruktur, Oberflaeche, SockelTyp } from "../core/schema";
import type { AnalyseErgebnis, StructureAnalyzer } from "./types";

/** Formularwerte für die manuelle Strukturangabe. */
export interface ManuelleEingabe {
  spalten: number;
  schubladen_je_spalte: number[];
  /** Fach-Arten je Spalte von oben nach unten (fehlend → Schublade) */
  fach_arten?: FachArt[][];
  sockel_typ: SockelTyp;
  /** Sockelhöhe als Anteil der Gesamthöhe */
  sockel_rel: number;
  fussform: Fussform;
  griff: GriffArt;
  front_art: FrontArt;
  fugenbild: "schmal" | "breit";
  deckel_ueberstand: boolean;
  deckel_optik: "duenn" | "normal" | "massiv";
  oberflaeche: Oberflaeche;
}

export const STANDARD_MANUELL: ManuelleEingabe = {
  spalten: 1,
  schubladen_je_spalte: [4],
  sockel_typ: "fuesse",
  sockel_rel: 0.12,
  fussform: "konisch",
  griff: "knopf",
  front_art: "aufliegend",
  fugenbild: "schmal",
  deckel_ueberstand: false,
  deckel_optik: "normal",
  oberflaeche: "geoelt",
};

export function manuellZuStruktur(m: ManuelleEingabe): KommodeStruktur {
  const n = Math.max(1, Math.min(3, Math.round(m.spalten)));
  return {
    ist_kommode: true,
    begruendung: "Manuell eingegeben",
    konfidenz: 1,
    ansicht: "frontal",
    verhaeltnis_breite_zu_hoehe: 1,
    spalten: Array.from({ length: n }, (_, i) => {
      const k = Math.max(1, Math.round(m.schubladen_je_spalte[i] ?? m.schubladen_je_spalte[0] ?? 3));
      const arten = fachArtenFuer(m.fach_arten?.[i], k);
      return { breite_rel: 1 / n, schubladen: arten.map((art) => ({ hoehe_rel: 1 / k, art })) };
    }),
    sockel: {
      typ: m.sockel_typ,
      hoehe_rel_zur_gesamthoehe: m.sockel_typ === "ohne" || m.sockel_typ === "haengend" ? 0 : m.sockel_rel || 0.12,
      fussform: m.sockel_typ === "fuesse" ? m.fussform : "keine",
    },
    deckel: { ueberstand: m.deckel_ueberstand, staerke_optik: m.deckel_optik },
    fronten: { art: m.front_art, fugenbild: m.fugenbild },
    griffe: { art: m.griff },
    holz_optik: "manuell",
    oberflaeche: m.oberflaeche,
    nicht_abbildbar: [],
  };
}

export function strukturZuManuell(s: KommodeStruktur): ManuelleEingabe {
  return {
    spalten: s.spalten.length,
    schubladen_je_spalte: s.spalten.map((sp) => sp.schubladen.length),
    fach_arten: s.spalten.map((sp) => sp.schubladen.map((d) => d.art ?? "schublade")),
    sockel_typ: s.sockel.typ,
    sockel_rel: s.sockel.hoehe_rel_zur_gesamthoehe,
    fussform: s.sockel.fussform,
    griff: s.griffe.art,
    front_art: s.fronten.art,
    fugenbild: s.fronten.fugenbild,
    deckel_ueberstand: s.deckel.ueberstand,
    deckel_optik: s.deckel.staerke_optik,
    oberflaeche: s.oberflaeche,
  };
}

/** Ohne API: Die Struktur kommt aus dem Formular. */
export class ManualAnalyzer implements StructureAnalyzer {
  readonly name = "Manuelle Eingabe";
  constructor(private readonly werte: () => ManuelleEingabe) {}
  async analysiere(): Promise<AnalyseErgebnis> {
    return { ok: true, struktur: manuellZuStruktur(this.werte()), quelle: this.name, warnungen: [] };
  }
}
