import { istPlattenware, SCHWINDMASS_TANGENTIAL } from "./regeln";
import type { Bearbeitung, Beschlag, KommodeParameter, Teil, Zerlegung } from "./schema";

const r1 = (v: number) => Math.round(v * 10) / 10;
const fmt = (v: number) => String(r1(v)).replace(".", ",");

/** Feste Konstruktionsdetails der Zerlegung (Annahmen, siehe docs/ANNAHMEN.md). */
export const ZERLEGUNG_KONSTANTEN = {
  lamello_rand: 60,
  lamello_max_abstand: 250,
  duebel_durchmesser: 8,
  duebel_tiefe: 25,
  fuehrung_bohrung_vorn: 37,
  fuehrung_bohrung_d: 5,
  fuss_rand: 40,
  schubkasten_duebel_d: 6,
  /** Topfband/Klappenscharnier: Topfbohrung Ø 35 mm, Abstand Bohrungsmitte zur Frontkante 22,5 mm */
  topf_d: 35,
  topf_tiefe: 13,
  topf_kantenabstand: 22.5,
  topf_rand: 100,
  /** Einlegeboden hinter Türen ab dieser lichten Fachhöhe */
  einlegeboden_ab_hoehe: 350,
  kabeldurchlass_d: 60,
  holzfeuchte_schwankung_prozent: 2,
};
const K = ZERLEGUNG_KONSTANTEN;

/** Positionen entlang einer Kante: Randabstand, dazwischen höchstens max_abstand. */
function verteilte(laenge: number, rand = K.lamello_rand, maxAbstand = K.lamello_max_abstand): number[] {
  if (laenge <= 2 * rand) return [r1(laenge / 2)];
  const felder = Math.max(1, Math.ceil((laenge - 2 * rand) / maxAbstand));
  return Array.from({ length: felder + 1 }, (_, i) => r1(rand + ((laenge - 2 * rand) * i) / felder));
}

/** Zerlegt einen Parametersatz in Einzelteile und Beschläge. Reine Funktion. */
export function decompose(p: KommodeParameter): Zerlegung {
  const teile: Teil[] = [];
  const hinweise: string[] = [...p.hinweise];
  const t = p.korpus_staerke;
  const mat = p.korpus_material;
  const massiv = !istPlattenware(mat);
  const seitenHoehe = p.deckel_aufgesetzt ? p.korpus_hoehe - p.deckel_staerke : p.korpus_hoehe;
  const rwNutB = p.rueckwand_staerke + 0.5;
  const frontVersatz = p.front_art === "eingelegt" ? p.front_staerke : 0;
  const neu = (teil: Omit<Teil, "plattenware" | "sichtseiten" | "faserrichtung"> & Partial<Teil>): Teil => {
    const plattenware = istPlattenware(teil.material);
    return {
      faserrichtung: plattenware ? "egal" : "laengs",
      sichtseiten: 0,
      plattenware,
      ...teil,
      laenge: r1(teil.laenge),
      breite: r1(teil.breite),
    };
  };

  // Hilfen für Bearbeitungen
  const rueckwandNut = (laenge: number, seite: Bearbeitung["seite"]): Bearbeitung => ({
    typ: "nut",
    x: 0,
    y: p.rueckwand_nut_abstand,
    laenge: r1(laenge),
    breite: rwNutB,
    richtung: "x",
    tiefe: p.rueckwand_nut_tiefe,
    seite,
    beschreibung: `Nut Rückwand ${fmt(rwNutB)} × ${p.rueckwand_nut_tiefe} mm, durchgehend`,
  });
  const lamelloReihe = (x: number, tiefe: number, beschreibung: string, seite: Bearbeitung["seite"] = "oben"): Bearbeitung[] =>
    verteilte(tiefe).map((y) => ({ typ: "lamello", x: r1(x), y, tiefe: 10, seite, beschreibung }));
  const fuehrungBohrungen = (xHoehe: number, teilBreite: number, seite: Bearbeitung["seite"], wer: string): Bearbeitung[] => {
    const vorn = teilBreite - frontVersatz - K.fuehrung_bohrung_vorn;
    const hinten = vorn - (p.fuehrung_laenge - 64);
    return [vorn, hinten].map((y) => ({
      typ: "bohrung" as const,
      x: r1(xHoehe),
      y: r1(y),
      durchmesser: K.fuehrung_bohrung_d,
      tiefe: 12,
      seite,
      beschreibung: `Führung ${wer}`,
    }));
  };
  const art = (i: number) => p.fach_art?.[i] ?? "schublade";
  const faecherAnzahl = p.faecher_anzahl ?? p.schubladen_anzahl;
  const schubladenInSpalte = (s: number) =>
    p.schublade_spalte.map((sp, i) => (sp === s && art(i) === "schublade" ? i : -1)).filter((i) => i >= 0);
  const fuehrungFuerSpalte = (s: number, teilBreite: number, seite: Bearbeitung["seite"]) =>
    schubladenInSpalte(s).flatMap((i) =>
      fuehrungBohrungen(p.schublade_kasten_y[i] - p.sockel_hoehe, teilBreite, seite, `S${i + 1}`),
    );

  // ---------- Korpus ----------
  const seitenBearbeitung = (spalte: number): Bearbeitung[] => {
    const b: Bearbeitung[] = [rueckwandNut(seitenHoehe, "oben")];
    b.push(...lamelloReihe(t / 2, p.korpus_tiefe, "Lamello Boden"));
    if (p.deckel_aufgesetzt) {
      b.push(
        ...verteilte(p.korpus_tiefe).map((y) => ({
          typ: "bohrung" as const,
          x: r1(seitenHoehe),
          y,
          durchmesser: K.duebel_durchmesser,
          tiefe: K.duebel_tiefe,
          seite: "stirn" as const,
          beschreibung: "Dübel Deckel",
        })),
      );
    } else {
      b.push(...lamelloReihe(seitenHoehe - p.deckel_staerke / 2, p.korpus_tiefe, "Lamello Deckel"));
    }
    b.push(...fuehrungFuerSpalte(spalte, p.korpus_tiefe, "oben"));
    return b;
  };
  const sichtKanteSeite = p.front_art === "eingelegt" ? "Vorderkante sichtbar, Fase 1 mm" : "Vorderkante verdeckt (Front aufliegend)";
  for (const [id, name, spalte] of [
    ["K-SEITE-L", "Seite links", 1],
    ["K-SEITE-R", "Seite rechts", p.spalten_anzahl],
  ] as const) {
    teile.push(
      neu({
        id,
        bezeichnung: name,
        baugruppe: "Korpus",
        material: mat,
        staerke: t,
        laenge: seitenHoehe,
        breite: p.korpus_tiefe,
        anzahl: 1,
        faserrichtung: massiv ? "laengs" : "egal",
        kanten: [sichtKanteSeite, p.deckel_aufgesetzt ? "Oberkante verdeckt" : "Oberkante sichtbar, Fase 1 mm", "Unterkante verdeckt"],
        bearbeitungen: seitenBearbeitung(spalte),
        sichtseiten: 1,
        hinweis: "Faser senkrecht. Bearbeitungen auf der Innenseite.",
      }),
    );
  }

  const deckelLaenge = p.deckel_aufgesetzt ? p.gesamt_breite : p.lichte_breite;
  const deckelBreite = p.deckel_aufgesetzt
    ? p.korpus_tiefe + (p.front_art === "aufliegend" ? p.front_staerke : 0) + p.deckel_ueberstand_vorn
    : p.korpus_tiefe;
  const mittelwandPositionen = p.spalten_x.slice(1).map((x) => x - t - p.deckel_ueberstand_seite); // linke Fläche ab Korpus-Außenkante
  {
    const b: Bearbeitung[] = [];
    if (p.deckel_aufgesetzt) {
      b.push(rueckwandNut(deckelLaenge, "unten"));
      const xs = [p.deckel_ueberstand_seite + t / 2, ...mittelwandPositionen.map((m) => p.deckel_ueberstand_seite + m + t / 2), deckelLaenge - p.deckel_ueberstand_seite - t / 2];
      for (const x of xs)
        b.push(
          ...verteilte(p.korpus_tiefe).map((y) => ({
            typ: "bohrung" as const,
            x: r1(x),
            y,
            durchmesser: K.duebel_durchmesser,
            tiefe: 12,
            seite: "unten" as const,
            beschreibung: "Dübel Seite/Mittelwand",
          })),
        );
    } else {
      b.push(rueckwandNut(deckelLaenge, "unten"));
      b.push(...lamelloReihe(0, p.korpus_tiefe, "Lamello Seite links", "stirn"));
      b.push(...lamelloReihe(deckelLaenge, p.korpus_tiefe, "Lamello Seite rechts", "stirn"));
      for (const m of mittelwandPositionen) b.push(...lamelloReihe(m - t + t / 2, p.korpus_tiefe - p.rueckwand_nut_abstand - p.rueckwand_staerke, "Lamello Mittelwand", "unten"));
    }
    teile.push(
      neu({
        id: "K-DECKEL",
        bezeichnung: p.deckel_aufgesetzt ? "Deckel (aufgesetzt, mit Überstand)" : "Deckel (zwischen den Seiten)",
        baugruppe: "Korpus",
        material: mat,
        staerke: p.deckel_staerke,
        laenge: deckelLaenge,
        breite: deckelBreite,
        anzahl: 1,
        kanten: p.deckel_aufgesetzt
          ? ["Vorderkante sichtbar, Fase 1 mm", "Seitenkanten sichtbar, Fase 1 mm"]
          : ["Vorderkante sichtbar, Fase 1 mm"],
        bearbeitungen: b,
        sichtseiten: 1,
        hinweis: p.deckel_aufgesetzt
          ? "Faser längs. Sichtseite oben. Mit Dübeln/Langlochbeschlägen befestigen, Holzbewegung in der Tiefe zulassen."
          : "Faser längs. Sichtseite oben.",
      }),
    );
  }

  {
    const b: Bearbeitung[] = [rueckwandNut(p.lichte_breite, "oben")];
    b.push(...lamelloReihe(0, p.korpus_tiefe, "Lamello Seite links", "stirn"));
    b.push(...lamelloReihe(p.lichte_breite, p.korpus_tiefe, "Lamello Seite rechts", "stirn"));
    for (const m of mittelwandPositionen) b.push(...lamelloReihe(m - t + t / 2, p.korpus_tiefe - p.rueckwand_nut_abstand - p.rueckwand_staerke, "Lamello Mittelwand", "oben"));
    if (p.sockel_typ === "fuesse") {
      const xs = [K.fuss_rand, p.lichte_breite - K.fuss_rand];
      if (p.fuss_anzahl === 6) xs.splice(1, 0, p.lichte_breite / 2);
      for (const x of xs)
        for (const y of [K.fuss_rand, p.korpus_tiefe - K.fuss_rand])
          b.push({ typ: "bohrung", x: r1(x), y, durchmesser: 4, tiefe: 12, seite: "unten", beschreibung: "Vorbohrung Fuß-Montageplatte" });
    }
    teile.push(
      neu({
        id: "K-BODEN",
        bezeichnung: "Boden (zwischen den Seiten)",
        baugruppe: "Korpus",
        material: mat,
        staerke: p.boden_staerke,
        laenge: p.lichte_breite,
        breite: p.korpus_tiefe,
        anzahl: 1,
        kanten: [p.front_art === "eingelegt" ? "Vorderkante sichtbar, Fase 1 mm" : "Vorderkante verdeckt"],
        bearbeitungen: b,
        hinweis: "Faser längs.",
      }),
    );
  }

  const mwBreite = p.korpus_tiefe - p.rueckwand_nut_abstand - p.rueckwand_staerke;
  for (let m = 1; m <= p.mittelwand_anzahl; m++) {
    teile.push(
      neu({
        id: `K-MITTELWAND-${m}`,
        bezeichnung: `Mittelwand ${m}`,
        baugruppe: "Korpus",
        material: mat,
        staerke: t,
        laenge: p.lichte_hoehe,
        breite: mwBreite,
        anzahl: 1,
        kanten: [p.front_art === "eingelegt" ? "Vorderkante sichtbar, Fase 1 mm" : "Vorderkante verdeckt"],
        bearbeitungen: [
          ...lamelloReihe(0, mwBreite, "Lamello Boden", "stirn"),
          ...lamelloReihe(p.lichte_hoehe, mwBreite, "Lamello Deckel", "stirn"),
          ...fuehrungFuerSpalte(m, mwBreite, "unten").map((x) => ({ ...x, beschreibung: `${x.beschreibung} (links)` })),
          ...fuehrungFuerSpalte(m + 1, mwBreite, "oben").map((x) => ({ ...x, beschreibung: `${x.beschreibung} (rechts)` })),
        ].map((b) => ({ ...b, x: b.typ === "bohrung" ? r1(b.x - t) : b.x })),
        hinweis: "Endet vor der Rückwand. Führungsbohrungen beidseitig.",
      }),
    );
  }

  const rwL = p.lichte_breite + 2 * (p.rueckwand_nut_tiefe - 1);
  const rwH = p.lichte_hoehe + 2 * (p.rueckwand_nut_tiefe - 1);
  teile.push(
    neu({
      id: "K-RUECKWAND",
      bezeichnung: "Rückwand (in Nut)",
      baugruppe: "Rückwand",
      material: p.rueckwand_material,
      staerke: p.rueckwand_staerke,
      laenge: Math.max(rwL, rwH),
      breite: Math.min(rwL, rwH),
      anzahl: 1,
      faserrichtung: "egal",
      kanten: [],
      bearbeitungen: [],
      hinweis: "Schwimmend in der Nut, nicht verleimen. 1 mm Luft je Nutgrund.",
    }),
  );

  // ---------- Sockel ----------
  if (p.sockel_typ === "sockelblende") {
    const rv = p.sockel_rueckversatz;
    const lang = p.korpus_breite - 2 * rv;
    const kurz = p.korpus_tiefe - 2 * rv - 2 * t;
    teile.push(
      neu({
        id: "SO-BLENDE-VH",
        bezeichnung: "Sockelblende vorn/hinten",
        baugruppe: "Sockel",
        material: mat,
        staerke: t,
        laenge: lang,
        breite: p.sockel_hoehe,
        anzahl: 2,
        kanten: ["Vorderseite sichtbar (nur vorderes Teil)"],
        bearbeitungen: [
          ...lamelloReihe(t / 2, p.sockel_hoehe, "Lamello Sockelseite"),
          ...lamelloReihe(lang - t / 2, p.sockel_hoehe, "Lamello Sockelseite"),
        ],
        sichtseiten: 1,
        hinweis: `Rückversatz ${rv} mm. Mit Montagewinkeln am Boden befestigen.`,
      }),
      neu({
        id: "SO-BLENDE-S",
        bezeichnung: "Sockelblende seitlich",
        baugruppe: "Sockel",
        material: mat,
        staerke: t,
        laenge: kurz,
        breite: p.sockel_hoehe,
        anzahl: 2,
        kanten: ["Außenseite sichtbar"],
        bearbeitungen: [...lamelloReihe(0, p.sockel_hoehe, "Lamello", "stirn"), ...lamelloReihe(kurz, p.sockel_hoehe, "Lamello", "stirn")],
        sichtseiten: 1,
        hinweis: "Zwischen vorderer und hinterer Blende.",
      }),
    );
  } else if (p.sockel_typ === "kufen") {
    teile.push(
      neu({
        id: "SO-KUFE",
        bezeichnung: "Kufe (hochkant)",
        baugruppe: "Sockel",
        material: mat,
        staerke: 2 * t,
        laenge: p.korpus_tiefe - 2 * p.sockel_rueckversatz,
        breite: p.sockel_hoehe,
        anzahl: 2,
        kanten: ["alle Kanten sichtbar, Fase 2 mm"],
        bearbeitungen: verteilte(p.korpus_tiefe - 2 * p.sockel_rueckversatz, 50, 300).map((x) => ({
          typ: "bohrung" as const,
          x,
          y: r1(p.sockel_hoehe),
          durchmesser: K.duebel_durchmesser,
          tiefe: K.duebel_tiefe,
          seite: "stirn" as const,
          beschreibung: "Dübel Boden",
        })),
        sichtseiten: 2,
        hinweis: `Aus 2 Lagen à ${t} mm verleimt. Unter den Seiten, Rückversatz ${p.sockel_rueckversatz} mm.`,
      }),
    );
  }

  /** Griffbohrungen/-mulden einer Front (Breite fb, Höhe fh). */
  const griffBearbeitungen = (fb: number, fh: number, griffY = r1(fh / 2), nurEiner = false): Bearbeitung[] => {
    const griff: Bearbeitung[] = [];
    const mitten = (anzahl: number) => Array.from({ length: anzahl }, (_, k) => r1((fb * (2 * k + 1)) / (2 * anzahl)));
    if (p.griff_art === "knopf") {
      for (const x of mitten(fb > 600 && !nurEiner ? 2 : 1))
        griff.push({ typ: "griffbohrung", x, y: griffY, durchmesser: 5, tiefe: p.front_staerke, beschreibung: "Knopf, durchgehend" });
    } else if (p.griff_art === "buegel") {
      const la = bügelLochabstand(fb);
      for (const x of mitten(fb > 900 && !nurEiner ? 2 : 1))
        for (const d of [-la / 2, la / 2])
          griff.push({ typ: "griffbohrung", x: r1(x + d), y: griffY, durchmesser: 5, tiefe: p.front_staerke, beschreibung: `Bügelgriff LA ${la} mm, durchgehend` });
    } else if (p.griff_art === "griffmulde_gefraest") {
      const lg = Math.min(200, Math.round(fb * 0.4));
      griff.push({ typ: "tasche", x: r1(fb / 2 - lg / 2), y: r1(fh - 30), laenge: lg, breite: 30, richtung: "x", tiefe: 12, seite: "oben", beschreibung: `Griffmulde ${lg} × 30 mm an der Oberkante, Rückseite` });
    }
    return griff;
  };
  const topfBohrungen = (laenge: number, kanteY: number, wer: string): Bearbeitung[] => {
    const anzahl = laenge <= 900 ? 2 : laenge <= 1600 ? 3 : 4;
    const rand = Math.min(K.topf_rand, laenge / 4);
    const xs = Array.from({ length: anzahl }, (_, k) => r1(rand + ((laenge - 2 * rand) * k) / (anzahl - 1)));
    return xs.map((x) => ({ typ: "bohrung" as const, x, y: kanteY, durchmesser: K.topf_d, tiefe: K.topf_tiefe, seite: "unten" as const, beschreibung: `Topfbohrung ${wer}` }));
  };

  // ---------- Schubladen ----------
  const zs = p.zargen_staerke;
  const bs = p.schubkasten_boden_staerke;
  const nutTiefe = 6;
  const nutHoehe = 10;
  for (let i = 0; i < faecherAnzahl; i++) {
    if (art(i) !== "schublade") continue;
    const n = i + 1;
    const bg = `Schublade ${n}`;
    const fb = p.schublade_front_breite[i];
    const fh = p.schublade_front_hoehe[i];
    const kb = p.schublade_kasten_breite[i];
    const kh = p.schublade_kasten_hoehe[i];
    const kt = p.schublade_kasten_tiefe[i];

    const griff = griffBearbeitungen(fb, fh);
    teile.push(
      neu({
        id: `S${n}-FRONT`,
        bezeichnung: `Front ${n}`,
        baugruppe: bg,
        material: p.front_material,
        staerke: p.front_staerke,
        laenge: fb,
        breite: fh,
        anzahl: 1,
        faserrichtung: massiv ? "laengs" : "egal",
        kanten: ["alle 4 Kanten sichtbar, Fase 1 mm"],
        bearbeitungen: griff,
        sichtseiten: 1,
        hinweis: `Spalte ${p.schublade_spalte[i]}. Faser waagerecht.${p.griff_art === "griffleiste" ? " Griffleiste auf Oberkante." : ""}`,
      }),
    );
    const zargenNut: Bearbeitung = {
      typ: "nut",
      x: 0,
      y: nutHoehe,
      laenge: kt,
      breite: bs + 0.5,
      richtung: "x",
      tiefe: nutTiefe,
      seite: "oben",
      beschreibung: `Nut Schubkastenboden ${fmt(bs + 0.5)} × ${nutTiefe} mm`,
    };
    const duebel = (x: number): Bearbeitung[] =>
      [kh * 0.3, kh * 0.75].map((y) => ({ typ: "bohrung" as const, x: r1(x), y: r1(y), durchmesser: K.schubkasten_duebel_d, tiefe: 10, seite: "oben" as const, beschreibung: "Dübel Vorder-/Hinterstück" }));
    teile.push(
      neu({
        id: `S${n}-ZARGE`,
        bezeichnung: `Zargen-Seite ${n} (links/rechts)`,
        baugruppe: bg,
        material: p.zargen_material,
        staerke: zs,
        laenge: kt,
        breite: kh,
        anzahl: 2,
        faserrichtung: istPlattenware(p.zargen_material) ? "egal" : "laengs",
        kanten: ["Oberkante sichtbar, gerundet r = 2 mm"],
        bearbeitungen: [zargenNut, ...duebel(zs / 2), ...duebel(kt - zs / 2)],
        hinweis: "Spiegelbildlich paarweise fertigen.",
      }),
    );
    const innen = kb - 2 * zs;
    // Vorderstück nur, wenn die Front aufgesetzt wird (Standard); sonst ist die Front das Vorderstück.
    if (p.front_aufgesetzt) {
      teile.push(
        neu({
          id: `S${n}-VORDERSTUECK`,
          bezeichnung: `Vorderstück ${n}`,
          baugruppe: bg,
          material: p.zargen_material,
          staerke: zs,
          laenge: innen,
          breite: kh,
          anzahl: 1,
          faserrichtung: istPlattenware(p.zargen_material) ? "egal" : "laengs",
          kanten: ["Oberkante gerundet r = 2 mm"],
          bearbeitungen: [
            { ...zargenNut, laenge: innen },
            ...(innen >= 200 ? [60, innen - 60] : [innen / 2]).map((x) => ({ typ: "bohrung" as const, x: r1(x), y: r1(kh / 2), durchmesser: 4, tiefe: zs, beschreibung: "Frontbefestigung, durchgehend" })),
          ],
          hinweis: "Front wird von innen angeschraubt (Frontverstellung möglich).",
        }),
      );
    }
    teile.push(
      neu({
        id: `S${n}-HINTERSTUECK`,
        bezeichnung: `Hinterstück ${n}`,
        baugruppe: bg,
        material: p.zargen_material,
        staerke: zs,
        laenge: innen,
        breite: kh - nutHoehe - bs,
        anzahl: 1,
        faserrichtung: istPlattenware(p.zargen_material) ? "egal" : "laengs",
        kanten: ["Oberkante gerundet r = 2 mm"],
        bearbeitungen: [],
        hinweis: "Steht auf dem Boden; Boden wird von hinten eingeschoben und am Hinterstück verschraubt.",
      }),
    );
    const bodenL = kt - zs + (nutTiefe - 1);
    const bodenB = innen + 2 * (nutTiefe - 1);
    teile.push(
      neu({
        id: `S${n}-BODEN`,
        bezeichnung: `Schubkastenboden ${n}`,
        baugruppe: bg,
        material: p.schubkasten_boden_material,
        staerke: bs,
        laenge: Math.max(bodenL, bodenB),
        breite: Math.min(bodenL, bodenB),
        anzahl: 1,
        faserrichtung: "egal",
        kanten: [],
        bearbeitungen: [],
        hinweis: "Plattenware, nicht verleimen (schwimmend in Nut).",
      }),
    );
  }

  // ---------- Klappen, Türen, offene Fächer ----------
  let topfbaender = 0;
  let klappen = 0;
  let bodentraeger = 0;
  const griffFronten: { fb: number; fh: number }[] = [];
  const pushFronten = { schublade: 0, sonst: 0 };
  for (let i = 0; i < faecherAnzahl; i++) {
    const a = art(i);
    const fb = p.schublade_front_breite[i];
    const fh = p.schublade_front_hoehe[i];
    if (a === "schublade") {
      griffFronten.push({ fb, fh });
      pushFronten.schublade++;
      continue;
    }
    const n = i + 1;
    const bg = `Fach ${n} (${a === "tuer" ? "Tür" : a === "klappe" ? "Klappe" : "offen"})`;
    const spalte = p.schublade_spalte[i];
    const lichtB = p.spalten_lichte_breiten[spalte - 1];
    if (a === "klappe") {
      const b = [...griffBearbeitungen(fb, fh, r1(fh - 40)), ...topfBohrungen(fb, K.topf_kantenabstand, "Klappenscharnier (Unterkante)")];
      topfbaender += b.filter((x) => x.beschreibung.startsWith("Topfbohrung")).length;
      klappen++;
      griffFronten.push({ fb, fh });
      pushFronten.sonst++;
      teile.push(
        neu({
          id: `F${n}-KLAPPE`,
          bezeichnung: `Klappe ${n} (nach unten öffnend)`,
          baugruppe: bg,
          material: p.front_material,
          staerke: p.front_staerke,
          laenge: fb,
          breite: fh,
          anzahl: 1,
          faserrichtung: massiv ? "laengs" : "egal",
          kanten: ["alle 4 Kanten sichtbar, Fase 1 mm"],
          bearbeitungen: b,
          sichtseiten: 1,
          hinweis: `Spalte ${spalte}. Faser waagerecht. Klappenscharniere unten, Klappenhalter/-bremse seitlich.`,
        }),
      );
    } else if (a === "tuer") {
      const fl = p.fach_fluegel?.[i] || 1;
      const fw = r1((fb - (fl - 1) * p.frontfuge) / fl);
      const b = [...griffBearbeitungen(Math.min(fw, 2 * 60), fh, r1(fh / 2), true).map((x) => ({ ...x, x: r1(fw - Math.min(fw, 120) + x.x) })), ...topfBohrungen(fh, K.topf_kantenabstand, "Topfband (Anschlagkante)").map((x) => ({ ...x, x: x.y, y: x.x }))];
      topfbaender += b.filter((x) => x.beschreibung.startsWith("Topfbohrung")).length * fl;
      for (let f = 0; f < fl; f++) griffFronten.push({ fb: fw, fh });
      pushFronten.sonst += fl;
      teile.push(
        neu({
          id: `F${n}-TUER`,
          bezeichnung: fl > 1 ? `Türflügel ${n} (links/rechts)` : `Tür ${n}`,
          baugruppe: bg,
          material: p.front_material,
          staerke: p.front_staerke,
          laenge: fh >= fw ? fh : fw,
          breite: fh >= fw ? fw : fh,
          anzahl: fl,
          faserrichtung: massiv ? "laengs" : "egal",
          kanten: ["alle 4 Kanten sichtbar, Fase 1 mm"],
          bearbeitungen: fh >= fw ? b.map((x) => ({ ...x, x: x.y, y: x.x })) : b,
          sichtseiten: 1,
          hinweis: `Spalte ${spalte}. Topfbänder 110°, ${fl > 1 ? "Flügel spiegelbildlich, Anschlag außen" : "Anschlag links (Annahme)"}.`,
        }),
      );
      const lichteFach = fh - 2 * t;
      if (lichteFach >= K.einlegeboden_ab_hoehe) {
        bodentraeger += 4;
        teile.push(
          neu({
            id: `F${n}-EINLEGEBODEN`,
            bezeichnung: `Einlegeboden ${n}`,
            baugruppe: bg,
            material: mat,
            staerke: t,
            laenge: lichtB - 2,
            breite: p.lichte_tiefe - 20,
            anzahl: 1,
            kanten: ["Vorderkante sichtbar, Fase 1 mm"],
            bearbeitungen: [],
            sichtseiten: 1,
            hinweis: "Auf 4 Bodenträgern Ø 5 mm (Lochreihe 32 mm in Seiten/Mittelwänden), höhenverstellbar.",
          }),
        );
      }
    }
  }
  // feste Zwischenböden zwischen Fächern, die nicht beide Schubladen sind
  {
    let z = 0;
    for (let s = 1; s <= p.spalten_anzahl; s++) {
      const idx = p.schublade_spalte.map((sp, i) => (sp === s ? i : -1)).filter((i) => i >= 0);
      for (let k = 0; k + 1 < idx.length; k++) {
        const [a, b] = [art(idx[k]), art(idx[k + 1])];
        if (a === "schublade" && b === "schublade") continue;
        z++;
        const lang = p.spalten_lichte_breiten[s - 1];
        teile.push(
          neu({
            id: `K-ZWISCHENBODEN-${z}`,
            bezeichnung: `Zwischenboden ${z} (Spalte ${s}, unter Fach ${idx[k] + 1})`,
            baugruppe: "Korpus",
            material: mat,
            staerke: t,
            laenge: lang,
            breite: mwBreite,
            anzahl: 1,
            kanten: [a === "offen" || b === "offen" || p.front_art === "eingelegt" ? "Vorderkante sichtbar, Fase 1 mm" : "Vorderkante verdeckt"],
            bearbeitungen: [...lamelloReihe(0, mwBreite, "Lamello Seite/Mittelwand", "stirn"), ...lamelloReihe(lang, mwBreite, "Lamello Seite/Mittelwand", "stirn")],
            sichtseiten: a === "offen" || b === "offen" ? 2 : 0,
            hinweis: "Fest eingeleimt, Oberkante auf Höhe der Frontfuge. Endet vor der Rückwand.",
          }),
        );
      }
    }
  }
  // Kabeldurchlass in der Rückwand hinter Nicht-Schubladen-Fächern (je Spalte einer)
  {
    const rw = teile.find((x) => x.id === "K-RUECKWAND")!;
    const spaltenMit = [...new Set(p.schublade_spalte.filter((_, i) => art(i) !== "schublade"))];
    for (const s of spaltenMit) {
      const i = p.schublade_spalte.findIndex((sp, j) => sp === s && art(j) !== "schublade");
      const xMitte = p.spalten_x[s - 1] - p.deckel_ueberstand_seite - t + p.spalten_lichte_breiten[s - 1] / 2 + (p.rueckwand_nut_tiefe - 1);
      const yMitte = p.schublade_front_y[i] - p.sockel_hoehe - t + Math.min(100, p.schublade_front_hoehe[i] / 2) + (p.rueckwand_nut_tiefe - 1);
      const quer = rw.laenge === r1(p.lichte_breite + 2 * (p.rueckwand_nut_tiefe - 1));
      rw.bearbeitungen.push({ typ: "bohrung", x: r1(quer ? xMitte : yMitte), y: r1(quer ? Math.max(40, yMitte) : xMitte), durchmesser: K.kabeldurchlass_d, tiefe: p.rueckwand_staerke, beschreibung: `Kabeldurchlass Spalte ${s}, durchgehend` });
    }
  }
  const offene = p.fach_art?.filter((a) => a === "offen").length ?? 0;
  if (offene) hinweise.push(`Offene Fächer (${offene}): Innenflächen von Seiten, Böden und Rückwand sind sichtbar – mit behandeln.`);

  // ---------- Beschläge ----------
  const beschlaege: Beschlag[] = [];
  if (p.schubladen_anzahl) beschlaege.push({
    id: "B-FUEHRUNG",
    art: "fuehrung",
    bezeichnung: `Vollauszug-Führung ${p.fuehrung_laenge} mm (Unterflur, Softclose)`,
    anzahl: p.schubladen_anzahl,
    einheit: "Paar",
    mass: p.fuehrung_laenge,
    hinweis: `Einbauluft je Seite ${p.fuehrung_luft_seite} mm`,
  });
  const fronten = griffFronten.map((f) => f.fb);
  if (!fronten.length) {
    /* nur offene Fächer: keine Griffe */
  } else if (p.griff_art === "knopf") {
    beschlaege.push({ id: "B-GRIFF", art: "griff", bezeichnung: "Möbelknopf", anzahl: fronten.reduce((a, fb) => a + (fb > 600 ? 2 : 1), 0), einheit: "Stk" });
  } else if (p.griff_art === "buegel") {
    const gruppen = new Map<number, number>();
    for (const fb of fronten) gruppen.set(bügelLochabstand(fb), (gruppen.get(bügelLochabstand(fb)) ?? 0) + (fb > 900 ? 2 : 1));
    for (const [la, anz] of gruppen)
      beschlaege.push({ id: `B-GRIFF-${la}`, art: "griff", bezeichnung: `Bügelgriff Lochabstand ${la} mm`, anzahl: anz, einheit: "Stk", mass: la });
  } else if (p.griff_art === "griffleiste") {
    beschlaege.push({ id: "B-GRIFFLEISTE", art: "griffleiste", bezeichnung: "Griffleiste Aluminium, auf Länge", anzahl: fronten.length, einheit: "Stk", mass: Math.round(fronten.reduce((a, b) => a + b, 0)), hinweis: "Maß = Gesamtlänge in mm" });
  } else if (p.griff_art === "push_to_open") {
    if (pushFronten.schublade) beschlaege.push({ id: "B-PUSH", art: "push_to_open", bezeichnung: "Push-to-open-Einheit für Vollauszug", anzahl: pushFronten.schublade, einheit: "Stk" });
    if (pushFronten.sonst) beschlaege.push({ id: "B-PUSH-TUER", art: "push_to_open", bezeichnung: "Push-Öffner für Türen/Klappen (Tip-On)", anzahl: pushFronten.sonst, einheit: "Stk" });
  }
  if (topfbaender) beschlaege.push({ id: "B-TOPFBAND", art: "scharnier", bezeichnung: "Topfband 110° mit Montageplatte (Türen/Klappen)", anzahl: topfbaender, einheit: "Stk", hinweis: `Topfbohrung Ø ${K.topf_d} mm` });
  if (klappen) beschlaege.push({ id: "B-KLAPPENHALTER", art: "klappenhalter", bezeichnung: "Klappenhalter mit Bremse", anzahl: klappen, einheit: "Paar" });
  if (bodentraeger) beschlaege.push({ id: "B-BODENTRAEGER", art: "bodentraeger", bezeichnung: "Bodenträger Ø 5 mm", anzahl: bodentraeger, einheit: "Stk" });
  if (p.sockel_typ === "haengend") {
    beschlaege.push({ id: "B-AUFHAENGER", art: "aufhaengung", bezeichnung: "Schrankaufhänger verdeckt, verstellbar", anzahl: p.gesamt_breite > 1600 ? 2 : 1, einheit: "Paar" });
    beschlaege.push({ id: "B-MONTAGESCHIENE", art: "aufhaengung", bezeichnung: "Montageschiene Stahl, auf Länge", anzahl: 1, einheit: "Stk", mass: Math.round(p.lichte_breite), hinweis: "Maß = Länge in mm, mit Wanddübeln" });
  }
  const zaehle = (filter: (b: Bearbeitung) => boolean) =>
    teile.reduce((a, tl) => a + tl.bearbeitungen.filter(filter).length * tl.anzahl, 0);
  const lamellos = zaehle((b) => b.typ === "lamello");
  if (lamellos) beschlaege.push({ id: "B-LAMELLO", art: "verbinder", bezeichnung: "Lamello Nr. 20", anzahl: lamellos, einheit: "Stk" });
  const duebel = Math.ceil(zaehle((b) => b.typ === "bohrung" && b.beschreibung.startsWith("Dübel")) / (p.deckel_aufgesetzt ? 2 : 1));
  if (duebel) beschlaege.push({ id: "B-DUEBEL", art: "verbinder", bezeichnung: "Holzdübel 8/6 × 30–40 mm", anzahl: duebel, einheit: "Stk" });
  if (p.schubladen_anzahl + topfbaender > 0) beschlaege.push({ id: "B-SCHRAUBEN", art: "schraube", bezeichnung: "Spanplattenschrauben 3,5 × 16 (Führungen, Fronten, Bänder)", anzahl: p.schubladen_anzahl * 16 + topfbaender * 4, einheit: "Stk" });
  if (p.sockel_typ === "fuesse") {
    const formName = { konisch: "konische Holzfüße", gerade: "gerade Holzfüße", metall_haarnadel: "Haarnadelfüße Metall", keine: "Füße" }[p.fuss_form];
    beschlaege.push({ id: "B-FUESSE", art: "fuss", bezeichnung: `${formName} ${p.sockel_hoehe} mm mit Montageplatte`, anzahl: p.fuss_anzahl, einheit: "Stk", mass: p.sockel_hoehe });
  }
  if (p.sockel_typ === "sockelblende")
    beschlaege.push({ id: "B-SOCKELWINKEL", art: "sonstiges", bezeichnung: "Montagewinkel Sockel", anzahl: 6, einheit: "Stk" });
  if (p.kippsicherung)
    beschlaege.push({ id: "B-KIPPSICHERUNG", art: "kippsicherung", bezeichnung: "Kippsicherung (Wandbefestigung) mit Dübeln", anzahl: 1, einheit: "Satz" });

  // ---------- Hinweise Holz ----------
  if (massiv) {
    const sm = SCHWINDMASS_TANGENTIAL[p.holzart];
    const breit = Math.max(p.korpus_tiefe, deckelBreite);
    const delta = (breit * sm * K.holzfeuchte_schwankung_prozent) / 100;
    hinweise.push(
      `Holzschwund: Bei ±${K.holzfeuchte_schwankung_prozent} % Holzfeuchte arbeiten ${fmt(breit)} mm breite Teile quer zur Faser um ca. ±${fmt(delta)} mm (Schwindmaß tangential ${fmt(sm)} %/%).`,
    );
    hinweise.push("Seiten, Deckel und Boden laufen quer zur Faser in derselben Richtung (Tiefe) – keine Kreuzverleimung.");
    hinweise.push("Rückwand und Schubkastenböden sind Plattenware und schwimmend in der Nut – nicht verleimen.");
    hinweise.push("Fronten quer zur Faser: Fugen nicht enger als vorgegeben wählen, Holzfeuchte bei Verarbeitung 8–10 %.");
  }
  const zuBreit = teile.filter((tl) => !tl.plattenware && tl.breite > 600);
  if (zuBreit.length)
    hinweise.push(`Breiter als Leimholz-Standard (600 mm): ${zuBreit.map((tl) => tl.id).join(", ")} – aus zwei Platten verleimen.`);

  return { teile, beschlaege, hinweise };
}

/** Lochabstand für Bügelgriffe nach Frontbreite (Annahme). */
export function bügelLochabstand(frontBreite: number): number {
  if (frontBreite < 300) return 96;
  if (frontBreite < 600) return 128;
  return 192;
}
