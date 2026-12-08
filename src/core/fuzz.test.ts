import { describe, expect, it } from "vitest";
import {
  calculate,
  decompose,
  FACHARTEN,
  FRONTARTEN,
  FUSSFORMEN,
  GRIFFARTEN,
  HOLZARTEN,
  KommodeParameterSchema,
  openscadParameterSet,
  plattenbedarf,
  scale,
  SOCKELTYPEN,
  STANDARD_REGELN,
  teilelisteCsv,
  type Eingabe,
  type KommodeStruktur,
} from "./index";

/** Deterministischer Zufall (mulberry32), damit Fehler reproduzierbar sind. */
function zufall(seed: number) {
  let a = seed >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const wahl = <T,>(l: readonly T[]): T => l[Math.floor(r() * l.length)];
  const zahl = (min: number, max: number) => Math.round(min + r() * (max - min));
  return { r, wahl, zahl };
}

function zufallsFall(seed: number): { s: KommodeStruktur; e: Eingabe } {
  const { r, wahl, zahl } = zufall(seed);
  const n = zahl(1, 3);
  const sockel = wahl(SOCKELTYPEN);
  const s: KommodeStruktur = {
    ist_kommode: true,
    begruendung: "Zufall",
    konfidenz: r(),
    ansicht: "frontal",
    verhaeltnis_breite_zu_hoehe: 0.5 + r() * 5,
    spalten: Array.from({ length: n }, () => ({
      breite_rel: 0.2 + r(),
      schubladen: Array.from({ length: zahl(1, 6) }, () => ({ hoehe_rel: 0.1 + r(), art: wahl(FACHARTEN) })),
    })),
    sockel: { typ: sockel, hoehe_rel_zur_gesamthoehe: sockel === "ohne" || sockel === "haengend" ? 0 : r() * 0.35, fussform: wahl(FUSSFORMEN) },
    deckel: { ueberstand: r() < 0.4, staerke_optik: wahl(["duenn", "normal", "massiv"] as const) },
    fronten: { art: wahl(FRONTARTEN), fugenbild: wahl(["schmal", "breit"] as const) },
    griffe: { art: wahl(GRIFFARTEN) },
    holz_optik: "x",
    oberflaeche: wahl(["geoelt", "lackiert", "gebeizt"] as const),
    nicht_abbildbar: [],
  };
  const e: Eingabe = {
    breite: zahl(300, 2600),
    hoehe: zahl(200, 1400),
    tiefe: zahl(250, 700),
    holzart: wahl(HOLZARTEN),
  };
  if (r() < 0.3) e.aenderungen = { spalten: zahl(1, 3), sockel_typ: wahl(SOCKELTYPEN), griff_art: wahl(GRIFFARTEN) };
  if (r() < 0.2) e.aenderungen = { ...e.aenderungen, fach_arten: s.spalten.map((sp) => sp.schubladen.map(() => wahl(FACHARTEN))) };
  return { s, e };
}

function zahlenEndlich(o: unknown, pfad = ""): string[] {
  if (typeof o === "number") return Number.isFinite(o) ? [] : [pfad];
  if (Array.isArray(o)) return o.flatMap((x, i) => zahlenEndlich(x, `${pfad}[${i}]`));
  if (o && typeof o === "object") return Object.entries(o).flatMap(([k, v]) => zahlenEndlich(v, `${pfad}.${k}`));
  return [];
}

const EPS = 0.11;

describe("Zufallstest: 3000 Möbel quer durch alle Optionen", () => {
  it("Skalierung, Zerlegung, Kalkulation und Exporte bleiben stimmig", () => {
    const fehler: string[] = [];
    for (let seed = 1; seed <= 3000; seed++) {
      const { s, e } = zufallsFall(seed);
      const f = (msg: string) => fehler.push(`#${seed}: ${msg}`);
      let p;
      try {
        p = scale(s, e);
      } catch (err) {
        f(`scale wirft ${(err as Error).message}`);
        continue;
      }
      if (!KommodeParameterSchema.safeParse(p).success) f("Parameter verletzen das Schema");
      for (const x of zahlenEndlich(p)) f(`nicht endlich: ${x}`);
      const B = p.gesamt_breite;
      const H = p.gesamt_hoehe;
      if (B < STANDARD_REGELN.min_breite || B > STANDARD_REGELN.max_breite) f(`Breite ${B}`);
      if (H !== p.sockel_hoehe + p.korpus_hoehe) f("Höhe ≠ Sockel + Korpus");
      if (p.sockel_typ === "haengend" && (p.sockel_hoehe !== 0 || p.fuss_anzahl !== 0 || p.kippsicherung)) f("hängend mit Sockel/Kippsicherung");
      if (p.spalten_anzahl > STANDARD_REGELN.max_spalten) f("zu viele Spalten");
      const k = p.faecher_anzahl;
      for (const l of [p.fach_art, p.fach_fluegel, p.schublade_spalte, p.schublade_front_x, p.schublade_front_y, p.schublade_front_breite, p.schublade_front_hoehe, p.schublade_kasten_breite, p.schublade_kasten_hoehe, p.schublade_kasten_tiefe, p.schublade_kasten_y])
        if (l.length !== k) f("Listenlängen ungleich");
      if (p.fach_art.filter((a) => a === "schublade").length !== p.schubladen_anzahl) f("schubladen_anzahl falsch");
      const innenUnten = p.sockel_hoehe + p.boden_staerke;
      for (let i = 0; i < k; i++) {
        const [x, y, w, h] = [p.schublade_front_x[i], p.schublade_front_y[i], p.schublade_front_breite[i], p.schublade_front_hoehe[i]];
        if (!(w > 0 && h > 0)) f(`Fach ${i + 1}: Front ${w} × ${h}`);
        if (x < -EPS || x + w > B + EPS || y < p.sockel_hoehe - EPS || y + h > H + EPS) f(`Fach ${i + 1}: Front außerhalb des Möbels`);
        if (p.fach_art[i] === "schublade") {
          if (!(p.schublade_kasten_breite[i] > 0 && p.schublade_kasten_hoehe[i] > 0)) f(`Schublade ${i + 1}: Kasten ≤ 0`);
          if (p.schublade_kasten_y[i] < innenUnten - EPS || p.schublade_kasten_y[i] + p.schublade_kasten_hoehe[i] > innenUnten + p.lichte_hoehe + EPS)
            f(`Schublade ${i + 1}: Kasten außerhalb des Innenraums`);
          if (p.fach_fluegel[i] !== 0) f("Schublade mit Flügeln");
        } else {
          if (p.schublade_kasten_hoehe[i] !== 0) f(`Fach ${i + 1}: Kastenmaß bei ${p.fach_art[i]}`);
          if (p.fach_art[i] === "tuer" ? ![1, 2].includes(p.fach_fluegel[i]) : p.fach_fluegel[i] !== 0) f("Flügelzahl falsch");
        }
      }
      // Fronten überlappen nicht (gleiche Spalte vertikal, Nachbarspalten horizontal)
      for (let i = 0; i < k; i++)
        for (let j = i + 1; j < k; j++) {
          const ueberX = Math.min(p.schublade_front_x[i] + p.schublade_front_breite[i], p.schublade_front_x[j] + p.schublade_front_breite[j]) - Math.max(p.schublade_front_x[i], p.schublade_front_x[j]);
          const ueberY = Math.min(p.schublade_front_y[i] + p.schublade_front_hoehe[i], p.schublade_front_y[j] + p.schublade_front_hoehe[j]) - Math.max(p.schublade_front_y[i], p.schublade_front_y[j]);
          if (ueberX > EPS && ueberY > EPS) f(`Fronten ${i + 1} und ${j + 1} überlappen`);
        }

      const z = decompose(p);
      const ids = new Set<string>();
      for (const t of z.teile) {
        if (ids.has(t.id)) f(`Teil-ID doppelt: ${t.id}`);
        ids.add(t.id);
        if (!(t.laenge > 0 && t.breite > 0 && t.staerke > 0) || !Number.isInteger(t.anzahl) || t.anzahl < 1) f(`Teil ${t.id}: ${t.laenge} × ${t.breite} × ${t.staerke}, ${t.anzahl} Stk`);
        for (const b of t.bearbeitungen) {
          if (![b.x, b.y, b.tiefe].every(Number.isFinite)) f(`${t.id}: Bearbeitung nicht endlich`);
          if (b.x < -EPS || b.x > t.laenge + EPS || b.y < -EPS || b.y > t.breite + EPS) f(`${t.id}: ${b.beschreibung} bei (${b.x}|${b.y}) außerhalb ${t.laenge} × ${t.breite}`);
          if (b.typ === "bohrung" && b.durchmesser && (b.durchmesser > Math.min(t.laenge, t.breite))) f(`${t.id}: Bohrung zu groß`);
        }
      }
      if (p.schubladen_anzahl === 0 && z.beschlaege.some((b) => b.id === "B-FUEHRUNG")) f("Führungen ohne Schubladen");
      for (const b of z.beschlaege) if (!(Number.isInteger(b.anzahl) && b.anzahl > 0)) f(`Beschlag ${b.id}: Anzahl ${b.anzahl}`);
      const zwischen = z.teile.filter((t) => t.id.startsWith("K-ZWISCHENBODEN")).length;
      let soll = 0;
      for (let sp = 1; sp <= p.spalten_anzahl; sp++) {
        const a = p.fach_art.filter((_, i) => p.schublade_spalte[i] === sp);
        for (let i = 1; i < a.length; i++) if (!(a[i] === "schublade" && a[i - 1] === "schublade")) soll++;
      }
      if (zwischen !== soll) f(`Zwischenböden ${zwischen} statt ${soll}`);

      const pb = plattenbedarf(z.teile);
      const kalk = calculate(p, undefined, z, pb);
      for (const x of zahlenEndlich(kalk)) f(`Kalkulation nicht endlich: ${x}`);
      if (!(kalk.verkaufspreis_brutto > kalk.verkaufspreis_netto && kalk.verkaufspreis_netto > 0)) f("Preis unplausibel");
      const csv = teilelisteCsv(z).trim().split("\r\n");
      if (csv.length !== 1 + z.teile.length + z.beschlaege.length) f("CSV-Zeilenzahl");
      const set = openscadParameterSet(p).parameterSets.kommode;
      if (!set.fach_art.startsWith('["') && k > 0) f("fach_art nicht als Strings exportiert");
      if (fehler.length > 40) break;
    }
    expect(fehler.slice(0, 40)).toEqual([]);
  });
});
