import { decompose } from "./decompose";
import { kostensaetzeMitStandard, type Kostensaetze } from "./kostensaetze.default";
import { plattenbedarf, type PlattenGruppe } from "./plattenbedarf";
import { SCHEMA_VERSION, type KommodeParameter, type Zerlegung } from "./schema";

export type Kostenart = "material" | "cnc" | "handarbeit" | "oberflaeche" | "beschlaege" | "verpackung" | "versand";

export const KOSTENART_NAMEN: Record<Kostenart, string> = {
  material: "Material",
  cnc: "CNC-Bearbeitung",
  handarbeit: "Handarbeit/Montage",
  oberflaeche: "Oberfläche",
  beschlaege: "Beschläge",
  verpackung: "Verpackung",
  versand: "Versand",
};

export interface KostenPosition {
  kostenart: Kostenart;
  bezeichnung: string;
  menge: number;
  einheit: string;
  satz: number;
  betrag: number;
}

export interface Kalkulation {
  schema_version: string;
  beispielwerte: boolean;
  positionen: KostenPosition[];
  summen: Record<Kostenart, number>;
  herstellkosten_ohne_versand: number;
  herstellkosten_gesamt: number;
  aufschlagfaktor: number;
  verkaufspreis_netto: number;
  mwst_satz: number;
  mwst: number;
  verkaufspreis_brutto: number;
  /** DB I = Netto − variable Kosten (Material, Beschläge, Oberfläche, Verpackung, Versand) */
  deckungsbeitrag_1: number;
  /** DB II = Netto − alle Herstellkosten inkl. Versand */
  deckungsbeitrag_2: number;
  deckungsbeitrag_2_prozent: number;
  cnc_minuten: number;
  hand_minuten: number;
  gewicht_kg: number;
  laengstes_teil_mm: number;
  versandart: "paket" | "spedition";
  plattenanzahl: number;
  warnungen: string[];
}

const eur = (v: number) => Math.round(v * 100) / 100;

/** €/m² für Material und Stärke; fehlende Stärken proportional zur nächstgelegenen Stärke. */
export function materialPreis(k: Kostensaetze, material: string, staerke: number): number | undefined {
  const tab = k.material_eur_m2[material];
  if (!tab) return undefined;
  const direkt = tab[String(staerke)];
  if (direkt !== undefined) return direkt;
  const st = Object.keys(tab).map(Number).sort((a, b) => Math.abs(a - staerke) - Math.abs(b - staerke));
  if (!st.length) return undefined;
  return (tab[String(st[0])] * staerke) / st[0];
}

/**
 * Kalkuliert Herstellkosten und Verkaufspreis. Nutzt die Teileliste aus `decompose`
 * (oder eine bereits berechnete Zerlegung) – keine doppelte Mengenlogik.
 */
export function calculate(
  p: KommodeParameter,
  kostensaetzeTeil?: Partial<Kostensaetze>,
  zerlegung: Zerlegung = decompose(p),
  platten: PlattenGruppe[] = plattenbedarf(zerlegung.teile),
): Kalkulation {
  const k = kostensaetzeMitStandard(kostensaetzeTeil);
  const pos: KostenPosition[] = [];
  const warnungen: string[] = [];
  const add = (kostenart: Kostenart, bezeichnung: string, menge: number, einheit: string, satz: number) =>
    pos.push({ kostenart, bezeichnung, menge: Math.round(menge * 1000) / 1000, einheit, satz: eur(satz), betrag: eur(menge * satz) });
  const { teile, beschlaege } = zerlegung;

  // Material
  const flaechen = new Map<string, { material: string; staerke: number; m2: number; platte: boolean }>();
  for (const t of teile) {
    const key = `${t.material}|${t.staerke}`;
    const e = flaechen.get(key) ?? { material: t.material, staerke: t.staerke, m2: 0, platte: t.plattenware };
    e.m2 += (t.laenge * t.breite * t.anzahl) / 1e6;
    flaechen.set(key, e);
  }
  for (const f of flaechen.values()) {
    const preis = materialPreis(k, f.material, f.staerke);
    if (preis === undefined) {
      warnungen.push(`Kein Preis für ${f.material} ${f.staerke} mm hinterlegt – mit 0 € gerechnet.`);
    }
    const verschnitt = f.platte ? k.verschnitt_platte : k.verschnitt_massiv;
    add("material", `${f.material} ${f.staerke} mm (${f.m2.toFixed(2).replace(".", ",")} m² ÷ ${verschnitt})`, f.m2 / verschnitt, "m²", preis ?? 0);
  }

  // CNC
  const schnitt_m = teile.reduce((a, t) => a + (2 * (t.laenge + t.breite) * t.anzahl) / 1000, 0);
  const nut_m = teile.reduce(
    (a, t) => a + (t.bearbeitungen.filter((b) => b.typ === "nut" || b.typ === "tasche").reduce((s, b) => s + (b.laenge ?? 0), 0) * t.anzahl) / 1000,
    0,
  );
  const bohrungen = teile.reduce((a, t) => a + t.bearbeitungen.filter((b) => b.typ === "bohrung" || b.typ === "griffbohrung").length * t.anzahl, 0);
  const lamellos = teile.reduce((a, t) => a + t.bearbeitungen.filter((b) => b.typ === "lamello").length * t.anzahl, 0);
  const plattenanzahl = platten.reduce((a, g) => a + g.platten.length, 0) + platten.reduce((a, g) => a + g.uebermass.length, 0);
  const cncMin =
    schnitt_m / k.cnc.vorschub_m_min +
    nut_m / k.cnc.nut_vorschub_m_min +
    bohrungen * k.cnc.zeit_je_bohrung_min +
    lamellos * k.cnc.zeit_je_lamello_min +
    plattenanzahl * k.cnc.ruestzeit_je_platte_min;
  add("cnc", `Zuschnitt ${schnitt_m.toFixed(1).replace(".", ",")} m ÷ ${k.cnc.vorschub_m_min} m/min`, schnitt_m / k.cnc.vorschub_m_min / 60, "h", k.cnc.maschinen_eur_h);
  add("cnc", `Nuten/Taschen ${nut_m.toFixed(1).replace(".", ",")} m`, nut_m / k.cnc.nut_vorschub_m_min / 60, "h", k.cnc.maschinen_eur_h);
  add("cnc", `${bohrungen} Bohrungen + ${lamellos} Lamello-Fräsungen`, (bohrungen * k.cnc.zeit_je_bohrung_min + lamellos * k.cnc.zeit_je_lamello_min) / 60, "h", k.cnc.maschinen_eur_h);
  add("cnc", `Rüsten ${plattenanzahl} Platten`, (plattenanzahl * k.cnc.ruestzeit_je_platte_min) / 60, "h", k.cnc.maschinen_eur_h);

  // Handarbeit
  const teileAnzahl = teile.reduce((a, t) => a + t.anzahl, 0);
  const tueren = (p.fach_art ?? []).reduce((a, art, i) => a + (art === "tuer" ? p.fach_fluegel?.[i] || 1 : art === "klappe" ? 1 : 0), 0);
  add("handarbeit", "Grundzeit", k.handarbeit.grundzeit_min / 60, "h", k.handarbeit.stundensatz_eur_h);
  add("handarbeit", `${teileAnzahl} Teile schleifen/montieren`, (teileAnzahl * k.handarbeit.zeit_je_teil_min) / 60, "h", k.handarbeit.stundensatz_eur_h);
  if (p.schubladen_anzahl)
    add("handarbeit", `${p.schubladen_anzahl} Schubladen einbauen/einstellen`, (p.schubladen_anzahl * k.handarbeit.zeit_je_schublade_min) / 60, "h", k.handarbeit.stundensatz_eur_h);
  if (tueren) add("handarbeit", `${tueren} Türen/Klappen anschlagen/einstellen`, (tueren * k.handarbeit.zeit_je_tuer_min) / 60, "h", k.handarbeit.stundensatz_eur_h);

  // Oberfläche
  const sicht_m2 = teile.reduce((a, t) => a + (t.laenge * t.breite * t.anzahl * t.sichtseiten) / 1e6, 0);
  add("oberflaeche", `Sichtflächen ${p.oberflaeche}`, sicht_m2, "m²", k.oberflaeche_eur_m2[p.oberflaeche]);

  // Beschläge
  const b = k.beschlaege;
  for (const be of beschlaege) {
    let satz = 0;
    let menge = be.anzahl;
    let einheit: string = be.einheit;
    switch (be.art) {
      case "fuehrung":
        satz = b.fuehrung_paar_eur[String(be.mass)] ?? Math.max(...Object.values(b.fuehrung_paar_eur));
        break;
      case "griff":
        satz = be.id === "B-GRIFF" ? b.knopf_eur : b.buegelgriff_eur;
        break;
      case "griffleiste":
        menge = (be.mass ?? 0) / 1000;
        einheit = "m";
        satz = b.griffleiste_eur_m;
        break;
      case "push_to_open":
        satz = be.id === "B-PUSH-TUER" ? b.push_tuer_eur : b.push_to_open_eur;
        break;
      case "scharnier":
        satz = b.topfband_eur;
        break;
      case "klappenhalter":
        satz = b.klappenhalter_paar_eur;
        break;
      case "bodentraeger":
        satz = b.bodentraeger_eur;
        break;
      case "aufhaengung":
        if (be.id === "B-MONTAGESCHIENE") {
          menge = (be.mass ?? 0) / 1000;
          einheit = "m";
          satz = b.montageschiene_eur_m;
        } else satz = b.aufhaenger_paar_eur;
        break;
      case "verbinder":
        satz = be.id === "B-LAMELLO" ? b.lamello_eur : b.duebel_eur;
        break;
      case "schraube":
        satz = b.schraube_eur;
        break;
      case "fuss":
        satz = b.fuss_eur[p.fuss_form] ?? b.fuss_eur.keine;
        break;
      case "kippsicherung":
        satz = b.kippsicherung_eur;
        break;
      default:
        satz = b.sockelwinkel_eur;
    }
    add("beschlaege", be.bezeichnung, menge, einheit, satz);
  }

  // Gewicht, Verpackung, Versand
  let gewicht = k.versand.beschlaege_kg;
  for (const t of teile) {
    const dichte = k.rohdichte[t.material] ?? 650;
    gewicht += ((t.laenge * t.breite * t.staerke * t.anzahl) / 1e9) * dichte;
  }
  gewicht = Math.round(gewicht * 10) / 10;
  const laengstes = Math.max(...teile.map((t) => t.laenge));
  add("verpackung", "Verpackung pauschal", 1, "Stk", k.versand.verpackung_pauschal_eur);
  add("verpackung", "Verpackung nach Gewicht", gewicht, "kg", k.versand.verpackung_eur_kg);
  const paket = gewicht <= k.versand.paket_max_kg && laengstes <= k.versand.paket_max_laenge_mm;
  if (paket) add("versand", "Paket (zerlegt)", 1, "Stk", k.versand.paket_eur);
  else {
    add("versand", "Spedition Grundpreis", 1, "Stk", k.versand.spedition_grund_eur);
    add("versand", "Spedition nach Gewicht", gewicht, "kg", k.versand.spedition_eur_kg);
  }

  const summen = { material: 0, cnc: 0, handarbeit: 0, oberflaeche: 0, beschlaege: 0, verpackung: 0, versand: 0 } as Record<Kostenart, number>;
  for (const ps of pos) summen[ps.kostenart] = eur(summen[ps.kostenart] + ps.betrag);
  const hkOhne = eur(summen.material + summen.cnc + summen.handarbeit + summen.oberflaeche + summen.beschlaege + summen.verpackung);
  const hkGesamt = eur(hkOhne + summen.versand);
  const netto = eur(hkOhne * k.aufschlagfaktor + summen.versand);
  const mwst = eur(netto * k.mwst);
  const variabel = summen.material + summen.beschlaege + summen.oberflaeche + summen.verpackung + summen.versand;
  return {
    schema_version: SCHEMA_VERSION,
    beispielwerte: /beispiel/i.test(k.hinweis),
    positionen: pos,
    summen,
    herstellkosten_ohne_versand: hkOhne,
    herstellkosten_gesamt: hkGesamt,
    aufschlagfaktor: k.aufschlagfaktor,
    verkaufspreis_netto: netto,
    mwst_satz: k.mwst,
    mwst,
    verkaufspreis_brutto: eur(netto + mwst),
    deckungsbeitrag_1: eur(netto - variabel),
    deckungsbeitrag_2: eur(netto - hkGesamt),
    deckungsbeitrag_2_prozent: netto > 0 ? Math.round(((netto - hkGesamt) / netto) * 1000) / 10 : 0,
    cnc_minuten: Math.round(cncMin),
    hand_minuten: Math.round(k.handarbeit.grundzeit_min + teileAnzahl * k.handarbeit.zeit_je_teil_min + p.schubladen_anzahl * k.handarbeit.zeit_je_schublade_min + tueren * k.handarbeit.zeit_je_tuer_min),
    gewicht_kg: gewicht,
    laengstes_teil_mm: laengstes,
    versandart: paket ? "paket" : "spedition",
    plattenanzahl,
    warnungen,
  };
}
