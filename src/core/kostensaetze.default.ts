import type { Holzart, Oberflaeche } from "./schema";

/**
 * ⚠️ BEISPIELWERTE – nicht geprüft, nur zur Vorführung.
 * Bitte durch eigene Einkaufspreise und Stundensätze ersetzen (Einstellungen → Kostensätze).
 * Alle Preise netto in EUR.
 */
export interface Kostensaetze {
  hinweis: string;
  /** €/m² je Material und Stärke (mm). Fehlende Stärken werden linear je mm interpoliert. */
  material_eur_m2: Record<string, Record<string, number>>;
  verschnitt_massiv: number;
  verschnitt_platte: number;
  /** Rohdichte kg/m³ je Material (für Gewicht und Versand). */
  rohdichte: Record<string, number>;
  cnc: {
    maschinen_eur_h: number;
    vorschub_m_min: number;
    zeit_je_bohrung_min: number;
    zeit_je_lamello_min: number;
    nut_vorschub_m_min: number;
    ruestzeit_je_platte_min: number;
  };
  handarbeit: {
    stundensatz_eur_h: number;
    grundzeit_min: number;
    zeit_je_teil_min: number;
    zeit_je_schublade_min: number;
    /** Tür/Klappe anschlagen und einstellen */
    zeit_je_tuer_min: number;
  };
  oberflaeche_eur_m2: Record<Oberflaeche, number>;
  beschlaege: {
    fuehrung_paar_eur: Record<string, number>;
    knopf_eur: number;
    buegelgriff_eur: number;
    griffleiste_eur_m: number;
    push_to_open_eur: number;
    lamello_eur: number;
    duebel_eur: number;
    schraube_eur: number;
    fuss_eur: Record<string, number>;
    sockelwinkel_eur: number;
    kippsicherung_eur: number;
    topfband_eur: number;
    klappenhalter_paar_eur: number;
    bodentraeger_eur: number;
    aufhaenger_paar_eur: number;
    montageschiene_eur_m: number;
    push_tuer_eur: number;
  };
  versand: {
    verpackung_pauschal_eur: number;
    verpackung_eur_kg: number;
    paket_max_kg: number;
    paket_max_laenge_mm: number;
    paket_eur: number;
    spedition_grund_eur: number;
    spedition_eur_kg: number;
    beschlaege_kg: number;
  };
  aufschlagfaktor: number;
  mwst: number;
}

export const HOLZART_MATERIAL: Record<Holzart, string> = {
  kiefer: "Kiefer Leimholz",
  fichte: "Fichte Leimholz",
  buche: "Buche Leimholz",
  eiche: "Eiche Leimholz",
  esche: "Esche Leimholz",
  nussbaum: "Nussbaum Leimholz",
  birke_multiplex: "Birke-Multiplex",
};

export const STANDARD_KOSTENSAETZE: Kostensaetze = {
  hinweis: "BEISPIELWERTE – bitte durch eigene Preise ersetzen",
  material_eur_m2: {
    "Kiefer Leimholz": { "15": 28, "18": 32, "20": 36, "26": 46 },
    "Fichte Leimholz": { "15": 25, "18": 29, "20": 33, "26": 42 },
    "Buche Leimholz": { "15": 48, "18": 55, "20": 60, "26": 76 },
    "Eiche Leimholz": { "15": 78, "18": 88, "20": 96, "26": 124 },
    "Esche Leimholz": { "15": 68, "18": 77, "20": 84, "26": 108 },
    "Nussbaum Leimholz": { "15": 150, "18": 170, "20": 185, "26": 235 },
    "Birke-Multiplex": { "8": 22, "12": 30, "15": 36, "18": 42, "24": 55 },
    "Birke-Sperrholz": { "4": 12, "8": 22 },
    "HDF weiß": { "4": 6 },
    "Sperrholz Eiche furniert": { "4": 22 },
    "Sperrholz Esche furniert": { "4": 22 },
    "Sperrholz Nussbaum furniert": { "4": 30 },
  },
  verschnitt_massiv: 0.75,
  verschnitt_platte: 0.8,
  rohdichte: {
    "Kiefer Leimholz": 520,
    "Fichte Leimholz": 470,
    "Buche Leimholz": 720,
    "Eiche Leimholz": 690,
    "Esche Leimholz": 690,
    "Nussbaum Leimholz": 640,
    "Birke-Multiplex": 680,
    "Birke-Sperrholz": 680,
    "HDF weiß": 850,
    "Sperrholz Eiche furniert": 650,
    "Sperrholz Esche furniert": 650,
    "Sperrholz Nussbaum furniert": 650,
  },
  cnc: {
    maschinen_eur_h: 90,
    vorschub_m_min: 5,
    zeit_je_bohrung_min: 0.1,
    zeit_je_lamello_min: 0.15,
    nut_vorschub_m_min: 4,
    ruestzeit_je_platte_min: 6,
  },
  handarbeit: {
    stundensatz_eur_h: 55,
    grundzeit_min: 120,
    zeit_je_teil_min: 6,
    zeit_je_schublade_min: 25,
    zeit_je_tuer_min: 15,
  },
  oberflaeche_eur_m2: { geoelt: 18, lackiert: 35, gebeizt: 28 },
  beschlaege: {
    fuehrung_paar_eur: { "250": 18, "300": 19, "350": 20, "400": 22, "450": 24, "500": 26, "550": 28 },
    knopf_eur: 6,
    buegelgriff_eur: 9,
    griffleiste_eur_m: 18,
    push_to_open_eur: 9,
    lamello_eur: 0.3,
    duebel_eur: 0.05,
    schraube_eur: 0.03,
    fuss_eur: { konisch: 9, gerade: 8, metall_haarnadel: 14, keine: 8 },
    sockelwinkel_eur: 0.8,
    kippsicherung_eur: 4,
    topfband_eur: 3.5,
    klappenhalter_paar_eur: 14,
    bodentraeger_eur: 0.15,
    aufhaenger_paar_eur: 9,
    montageschiene_eur_m: 7,
    push_tuer_eur: 6,
  },
  versand: {
    verpackung_pauschal_eur: 15,
    verpackung_eur_kg: 0.3,
    paket_max_kg: 31.5,
    paket_max_laenge_mm: 1200,
    paket_eur: 16,
    spedition_grund_eur: 89,
    spedition_eur_kg: 0.4,
    beschlaege_kg: 2,
  },
  aufschlagfaktor: 1.8,
  mwst: 0.19,
};

/** Führt gespeicherte Sätze mit den Standardwerten zusammen (tief, fehlende Felder → Standard). */
export function kostensaetzeMitStandard(teil?: unknown): Kostensaetze {
  return tiefMischen(STANDARD_KOSTENSAETZE, teil) as Kostensaetze;
}

function tiefMischen(basis: unknown, ueber: unknown): unknown {
  if (ueber === undefined || ueber === null) return basis;
  if (typeof basis === "object" && basis !== null && !Array.isArray(basis) && typeof ueber === "object" && !Array.isArray(ueber)) {
    const out: Record<string, unknown> = { ...(basis as Record<string, unknown>) };
    for (const [k, v] of Object.entries(ueber as Record<string, unknown>)) out[k] = tiefMischen(out[k], v);
    return out;
  }
  if (typeof basis === "number") return typeof ueber === "number" && Number.isFinite(ueber) ? ueber : basis;
  return ueber;
}
