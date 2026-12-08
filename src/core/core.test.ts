import { describe, expect, it } from "vitest";
import { LOWBOARD_VORLAGEN } from "../beispiele/lowboards";
import {
  calculate,
  decompose,
  KommodeParameterSchema,
  KommodeStrukturSchema,
  openscadParameterSet,
  plattenbedarf,
  pruefeStruktur,
  scale,
  STANDARD_REGELN,
  teilelisteCsv,
  type FachArt,
  type KommodeStruktur,
} from "./index";
import { ergaenzeFachArten } from "./schema";

function struktur(spalten: number[][], extra: Partial<KommodeStruktur> = {}, arten?: FachArt[][]): KommodeStruktur {
  return {
    ist_kommode: true,
    begruendung: "Test",
    konfidenz: 0.9,
    ansicht: "frontal",
    verhaeltnis_breite_zu_hoehe: 1,
    spalten: spalten.map((h, i) => ({ breite_rel: 1 / spalten.length, schubladen: h.map((x, j) => ({ hoehe_rel: x, art: arten?.[i]?.[j] ?? "schublade" })) })),
    sockel: { typ: "fuesse", hoehe_rel_zur_gesamthoehe: 0.12, fussform: "konisch" },
    deckel: { ueberstand: false, staerke_optik: "normal" },
    fronten: { art: "aufliegend", fugenbild: "schmal" },
    griffe: { art: "knopf" },
    holz_optik: "eiche_hell",
    oberflaeche: "geoelt",
    nicht_abbildbar: [],
    ...extra,
  };
}

const summe = (a: number[]) => a.reduce((x, y) => x + y, 0);

/** Prüft Invarianten, die für jede skalierte Kommode gelten müssen. */
function pruefeInvarianten(p: ReturnType<typeof scale>) {
  expect(KommodeParameterSchema.safeParse(p).success).toBe(true);
  expect(p.gesamt_hoehe).toBe(p.sockel_hoehe + p.korpus_hoehe);
  expect(summe(p.spalten_lichte_breiten) + p.mittelwand_anzahl * p.korpus_staerke).toBeCloseTo(p.lichte_breite, 5);
  expect(p.fach_art).toHaveLength(p.faecher_anzahl);
  expect(p.schublade_front_hoehe).toHaveLength(p.faecher_anzahl);
  expect(p.fach_art.filter((a) => a === "schublade")).toHaveLength(p.schubladen_anzahl);
  for (let i = 0; i < p.faecher_anzahl; i++) {
    if (p.fach_art[i] !== "schublade") {
      expect(p.schublade_front_hoehe[i]).toBeGreaterThanOrEqual(STANDARD_REGELN.fach_min_hoehe);
      expect(p.schublade_kasten_hoehe[i]).toBe(0);
      continue;
    }
    expect(p.schublade_front_hoehe[i]).toBeGreaterThanOrEqual(STANDARD_REGELN.front_min_hoehe);
    expect(p.schublade_front_hoehe[i]).toBeLessThanOrEqual(STANDARD_REGELN.front_max_hoehe);
    expect(p.schublade_kasten_hoehe[i]).toBeGreaterThanOrEqual(STANDARD_REGELN.kasten_min_hoehe);
    expect(p.schublade_kasten_breite[i]).toBeLessThanOrEqual(STANDARD_REGELN.max_schubkasten_breite);
    expect(p.schublade_kasten_tiefe[i]).toBeLessThanOrEqual(p.lichte_tiefe - STANDARD_REGELN.fuehrung_abstand_hinten);
    // Fronthöhen ganze mm außer der untersten je Spalte (Rundungsdifferenz)
    // Kasten liegt im Innenraum
    expect(p.schublade_kasten_y[i]).toBeGreaterThan(p.sockel_hoehe + p.boden_staerke);
    expect(p.schublade_kasten_y[i] + p.schublade_kasten_hoehe[i]).toBeLessThanOrEqual(p.sockel_hoehe + p.boden_staerke + p.lichte_hoehe);
  }
  // Fronten einer Spalte füllen die Frontzone lückenlos (aufliegend: Korpusunterkante bis Oberkante)
  for (let s = 1; s <= p.spalten_anzahl; s++) {
    const idx = p.schublade_spalte.map((v, i) => (v === s ? i : -1)).filter((i) => i >= 0);
    const h = summe(idx.map((i) => p.schublade_front_hoehe[i])) + (idx.length - 1) * p.frontfuge;
    if (p.front_art === "aufliegend" && !p.deckel_aufgesetzt) expect(h).toBeCloseTo(p.korpus_hoehe, 5);
    // keine Überlappung, von oben nach unten
    for (let k = 1; k < idx.length; k++) {
      const beideSchubladen = p.fach_art[idx[k - 1]] === "schublade" && p.fach_art[idx[k]] === "schublade";
      const soll = p.front_art === "eingelegt" && !beideSchubladen ? p.frontfuge * 2 + p.korpus_staerke : p.frontfuge;
      expect(p.schublade_front_y[idx[k - 1]] - (p.schublade_front_y[idx[k]] + p.schublade_front_hoehe[idx[k]])).toBeCloseTo(soll, 5);
    }
  }
}

describe("Referenzkommode 1: 80 × 90 × 45 cm, 4 Schubladen", () => {
  const s = struktur([[0.22, 0.24, 0.26, 0.28]]);
  const p = scale(s, { breite: 800, hoehe: 900, tiefe: 450, holzart: "eiche" });
  const z = decompose(p);
  const k = calculate(p);

  it("skaliert baubar", () => {
    pruefeInvarianten(p);
    expect(p.spalten_anzahl).toBe(1);
    expect(p.schubladen_anzahl).toBe(4);
    expect(p.korpus_staerke).toBe(20);
    expect(p.sockel_hoehe).toBe(108);
    expect(p.korpus_tiefe).toBe(430);
    expect(p.lichte_tiefe).toBe(416);
    expect(p.fuehrung_laenge).toBe(400);
    expect(p.schublade_kasten_breite[0]).toBe(800 - 40 - 26);
    expect(p.kippsicherung).toBe(false);
    expect(p.schublade_front_hoehe.slice(0, 3).every(Number.isInteger)).toBe(true);
  });
  it("zerlegt in alle Pflichtteile", () => {
    const ids = z.teile.map((t) => t.id);
    for (const id of ["K-SEITE-L", "K-SEITE-R", "K-DECKEL", "K-BODEN", "K-RUECKWAND"]) expect(ids).toContain(id);
    for (let n = 1; n <= 4; n++)
      for (const teil of ["FRONT", "ZARGE", "VORDERSTUECK", "HINTERSTUECK", "BODEN"]) expect(ids).toContain(`S${n}-${teil}`);
    expect(ids.some((i) => i.startsWith("K-MITTELWAND"))).toBe(false);
    expect(z.teile.find((t) => t.id === "S1-ZARGE")!.anzahl).toBe(2);
    expect(z.teile.find((t) => t.id === "K-SEITE-L")!.laenge).toBe(792);
    // Böden und Rückwand nie Massivholz
    for (const t of z.teile.filter((t) => t.id.endsWith("-BODEN") && t.id.startsWith("S")).concat(z.teile.filter((t) => t.id === "K-RUECKWAND")))
      expect(t.plattenware).toBe(true);
    expect(z.hinweise.some((h) => h.startsWith("Holzschwund"))).toBe(true);
    expect(z.beschlaege.find((b) => b.id === "B-FUEHRUNG")).toMatchObject({ anzahl: 4, mass: 400 });
    expect(z.beschlaege.find((b) => b.id === "B-FUESSE")).toMatchObject({ anzahl: 4 });
    expect(z.beschlaege.find((b) => b.id === "B-GRIFF")).toMatchObject({ anzahl: 8 }); // Fronten > 600 mm: 2 Knöpfe
  });
  it("kalkuliert plausibel", () => {
    expect(k.verkaufspreis_brutto).toBeCloseTo(k.verkaufspreis_netto * 1.19, 1);
    const sum = Object.values(k.summen).reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(k.herstellkosten_gesamt, 1);
    expect(k.verkaufspreis_netto).toBeCloseTo(k.herstellkosten_ohne_versand * 1.8 + k.summen.versand, 1);
    expect(k.summen.material).toBeGreaterThan(50);
    expect(k.verkaufspreis_brutto).toBeGreaterThan(500);
    expect(k.verkaufspreis_brutto).toBeLessThan(6000);
    expect(k.beispielwerte).toBe(true);
    expect(k.warnungen).toEqual([]);
  });
});

describe("Referenzkommode 2: 160 × 80 × 45 cm, 2 Spalten à 3 Schubladen", () => {
  const s = struktur([[1, 1, 1], [1, 1, 1]], { sockel: { typ: "sockelblende", hoehe_rel_zur_gesamthoehe: 0.1, fussform: "keine" }, griffe: { art: "buegel" } });
  const p = scale(s, { breite: 1600, hoehe: 800, tiefe: 450, holzart: "nussbaum" });
  const z = decompose(p);
  it("skaliert mit Mittelwand", () => {
    pruefeInvarianten(p);
    expect(p.spalten_anzahl).toBe(2);
    expect(p.mittelwand_anzahl).toBe(1);
    expect(p.schubladen_anzahl).toBe(6);
    expect(p.sockel_hoehe).toBe(80);
    expect(p.spalten_lichte_breiten).toEqual([770, 770]);
  });
  it("erzeugt Mittelwand, Sockelblenden und Bügelgriffe", () => {
    const ids = z.teile.map((t) => t.id);
    expect(ids).toContain("K-MITTELWAND-1");
    expect(ids).toContain("SO-BLENDE-VH");
    expect(ids).toContain("SO-BLENDE-S");
    const mw = z.teile.find((t) => t.id === "K-MITTELWAND-1")!;
    expect(mw.bearbeitungen.filter((b) => b.beschreibung.startsWith("Führung")).length).toBe(12);
    expect(z.beschlaege.find((b) => b.art === "griff")).toMatchObject({ mass: 192 });
  });
  it("Plattenbedarf platziert alle Teile ohne Überlappung", () => {
    const pb = plattenbedarf(z.teile);
    const platziert = pb.reduce((a, g) => a + g.platten.reduce((x, pl) => x + pl.teile.length, 0) + g.uebermass.length, 0);
    expect(platziert).toBe(z.teile.reduce((a, t) => a + t.anzahl, 0));
    for (const g of pb)
      for (const pl of g.platten)
        for (const a of pl.teile) {
          expect(a.x + a.laenge).toBeLessThanOrEqual(g.format_laenge);
          expect(a.y + a.breite).toBeLessThanOrEqual(g.format_breite);
          for (const b of pl.teile)
            if (a !== b) {
              const ueber = a.x < b.x + b.laenge && b.x < a.x + a.laenge && a.y < b.y + b.breite && b.y < a.y + a.breite;
              expect(ueber).toBe(false);
            }
        }
  });
});

describe("Referenzkommode 3: 120 × 75 × 40 cm, Haarnadelfüße, 2 × 2", () => {
  const s = struktur([[0.5, 0.5], [0.5, 0.5]], { sockel: { typ: "fuesse", hoehe_rel_zur_gesamthoehe: 0.25, fussform: "metall_haarnadel" }, griffe: { art: "push_to_open" }, deckel: { ueberstand: true, staerke_optik: "massiv" } });
  const p = scale(s, { breite: 1200, hoehe: 750, tiefe: 400, holzart: "esche" });
  const z = decompose(p);
  const k = calculate(p);
  it("skaliert auf Haarnadelfüßen mit aufgesetztem Deckel", () => {
    pruefeInvarianten(p);
    expect(p.fuss_form).toBe("metall_haarnadel");
    expect(p.fuss_anzahl).toBe(4);
    expect(p.sockel_hoehe).toBe(188);
    expect(p.deckel_aufgesetzt).toBe(true);
    expect(p.deckel_staerke).toBe(26);
    expect(p.korpus_breite).toBe(1170);
    expect(p.schubladen_anzahl).toBe(4);
  });
  it("Deckel hat Gesamtbreite und Push-to-open", () => {
    const d = z.teile.find((t) => t.id === "K-DECKEL")!;
    expect(d.laenge).toBe(1200);
    expect(d.breite).toBe(400);
    expect(z.beschlaege.find((b) => b.id === "B-PUSH")).toMatchObject({ anzahl: 4 });
    expect(k.verkaufspreis_brutto).toBeGreaterThan(0);
  });
});

describe("Konstruktionsregeln", () => {
  it("begrenzt Gesamtmaße und protokolliert", () => {
    const p = scale(struktur([[1, 1, 1]]), { breite: 2600, hoehe: 200, tiefe: 700, holzart: "kiefer" });
    expect([p.gesamt_breite, p.gesamt_hoehe, p.gesamt_tiefe]).toEqual([2400, 250, 600]);
    expect(p.regelprotokoll.filter((r) => r.regel === "Erlaubte Gesamtmaße")).toHaveLength(3);
  });
  it("teilt zu breite Spalten automatisch (Mittelwand)", () => {
    const p = scale(struktur([[1, 1, 1]]), { breite: 1800, hoehe: 800, tiefe: 450, holzart: "buche" });
    expect(p.spalten_anzahl).toBe(2);
    expect(p.regelprotokoll.some((r) => r.regel === "Mittelwand automatisch")).toBe(true);
    pruefeInvarianten(p);
  });
  it("legt zu niedrige Fronten zusammen", () => {
    const p = scale(struktur([[0.1, 0.1, 0.4, 0.4]]), { breite: 800, hoehe: 600, tiefe: 450, holzart: "eiche" });
    expect(p.regelprotokoll.some((r) => r.regel === "Front-Mindesthöhe")).toBe(true);
    pruefeInvarianten(p);
  });
  it("teilt zu hohe Fronten", () => {
    const p = scale(struktur([[1, 1]]), { breite: 800, hoehe: 1200, tiefe: 450, holzart: "eiche" });
    expect(p.regelprotokoll.some((r) => r.regel === "Front-Höchsthöhe")).toBe(true);
    expect(p.kippsicherung).toBe(true);
    expect(decompose(p).beschlaege.some((b) => b.art === "kippsicherung")).toBe(true);
    pruefeInvarianten(p);
  });
  it("übernimmt Nutzeränderungen", () => {
    const p = scale(struktur([[1, 1, 1]]), {
      breite: 1500, hoehe: 800, tiefe: 450, holzart: "birke_multiplex",
      aenderungen: { spalten: 3, schubladen_je_spalte: [2, 4, 2], sockel_typ: "kufen", griff_art: "griffmulde_gefraest" },
    });
    expect(p.spalten_anzahl).toBe(3);
    expect(p.schublade_spalte.filter((s) => s === 2)).toHaveLength(4);
    expect(p.sockel_typ).toBe("kufen");
    expect(p.griff_art).toBe("griffmulde_gefraest");
    const z = decompose(p);
    expect(z.teile.some((t) => t.id === "SO-KUFE")).toBe(true);
    expect(z.teile.find((t) => t.id === "S1-FRONT")!.bearbeitungen[0].typ).toBe("tasche");
    pruefeInvarianten(p);
  });
  it("eingelegte Fronten liegen im Korpus", () => {
    const p = scale(struktur([[1, 1, 1]], { fronten: { art: "eingelegt", fugenbild: "breit" }, sockel: { typ: "ohne", hoehe_rel_zur_gesamthoehe: 0, fussform: "keine" } }), {
      breite: 900, hoehe: 700, tiefe: 450, holzart: "kiefer",
    });
    pruefeInvarianten(p);
    expect(p.frontfuge).toBe(5);
    expect(p.sockel_hoehe).toBe(0);
    expect(p.schublade_front_x[0]).toBe(18 + 5);
    expect(p.schublade_front_breite[0]).toBe(900 - 36 - 10);
  });
});

describe("Struktur-Schema und Exporte", () => {
  it("prüft Summen", () => {
    expect(pruefeStruktur(struktur([[1]]))).toEqual([]);
    const s = struktur([[0.5, 0.2]]);
    expect(pruefeStruktur(s).length).toBe(1);
    expect(KommodeStrukturSchema.safeParse({ ...s, spalten: "x" }).success).toBe(false);
  });
  it("CSV mit Semikolon und Dezimalkomma", () => {
    const p = scale(struktur([[1, 1, 1]]), { breite: 805, hoehe: 805, tiefe: 455, holzart: "eiche" });
    const csv = teilelisteCsv(decompose(p));
    const zeilen = csv.trim().split("\r\n");
    expect(zeilen[0]).toContain("ID;Bezeichnung;Baugruppe");
    expect(csv).toMatch(/K-SEITE-L;Seite links;Korpus;Eiche Leimholz;20;\d+(,\d)?;435;1;/);
    expect(csv).toContain(",5"); // Nutbreite 4,5
  });
  it("OpenSCAD-Parameterset als Strings", () => {
    const p = scale(struktur([[1, 1]]), { breite: 800, hoehe: 700, tiefe: 450, holzart: "eiche" });
    const set = openscadParameterSet(p);
    expect(set.fileFormatVersion).toBe("1");
    const w = set.parameterSets.kommode;
    expect(w.gesamt_breite).toBe("800");
    expect(w.schublade_front_hoehe).toMatch(/^\[\d+(\.\d)?, \d+(\.\d)?\]$/);
    expect(w.deckel_aufgesetzt).toBe("false");
    expect("regelprotokoll" in w).toBe(false);
  });
});

describe("Lowboards (Klappen, Türen, offene Fächer, hängend)", () => {
  it("Klappen-Lowboard 160 × 47 × 35: 2 Klappen, Topfbänder, Klappenhalter, keine Führungen", () => {
    const p = scale(struktur([[1], [1]], { sockel: { typ: "fuesse", hoehe_rel_zur_gesamthoehe: 0.25, fussform: "metall_haarnadel" } }, [["klappe"], ["klappe"]]), {
      breite: 1600,
      hoehe: 470,
      tiefe: 350,
      holzart: "eiche",
    });
    pruefeInvarianten(p);
    expect(p.fach_art).toEqual(["klappe", "klappe"]);
    expect(p.schubladen_anzahl).toBe(0);
    const z = decompose(p);
    expect(z.teile.filter((t) => t.id.endsWith("-KLAPPE"))).toHaveLength(2);
    expect(z.beschlaege.find((b) => b.id === "B-FUEHRUNG")).toBeUndefined();
    expect(z.beschlaege.find((b) => b.id === "B-KLAPPENHALTER")).toMatchObject({ anzahl: 2 });
    expect(z.beschlaege.find((b) => b.id === "B-TOPFBAND")!.anzahl).toBeGreaterThanOrEqual(4);
    expect(z.teile.find((t) => t.id === "K-RUECKWAND")!.bearbeitungen.some((b) => b.beschreibung.startsWith("Kabeldurchlass"))).toBe(true);
    const k = calculate(p, undefined, z);
    expect(k.positionen.some((x) => x.bezeichnung.startsWith("Topfband") && x.betrag > 0)).toBe(true);
  });
  it("Mitte offen, außen Türen: 3 Spalten, Türen ab 600 mm zweiflügelig", () => {
    const p = scale(struktur([[1], [0.4, 0.6], [1]], {}, [["tuer"], ["offen", "schublade"], ["tuer"]]), { breite: 2400, hoehe: 550, tiefe: 420, holzart: "nussbaum" });
    pruefeInvarianten(p);
    expect(p.spalten_anzahl).toBe(3);
    expect(p.fach_fluegel.filter((f) => f === 2)).toHaveLength(2);
    const z = decompose(p);
    expect(z.teile.find((t) => t.id.startsWith("K-ZWISCHENBODEN"))).toBeDefined();
    expect(z.teile.filter((t) => t.id.endsWith("-TUER")).reduce((a, t) => a + t.anzahl, 0)).toBe(4);
    expect(z.beschlaege.find((b) => b.id === "B-FUEHRUNG")).toMatchObject({ anzahl: 1 });
  });
  it("hängendes Lowboard: kein Sockel, Aufhänger und Montageschiene, keine Kippsicherung", () => {
    const p = scale(struktur([[1], [1], [1]], { sockel: { typ: "haengend", hoehe_rel_zur_gesamthoehe: 0, fussform: "keine" } }, [["klappe"], ["klappe"], ["klappe"]]), {
      breite: 1800,
      hoehe: 300,
      tiefe: 400,
      holzart: "birke_multiplex",
    });
    pruefeInvarianten(p);
    expect(p.sockel_hoehe).toBe(0);
    expect(p.fuss_anzahl).toBe(0);
    const z = decompose(p);
    expect(z.beschlaege.find((b) => b.id === "B-AUFHAENGER")).toMatchObject({ anzahl: 2 });
    expect(z.beschlaege.find((b) => b.id === "B-MONTAGESCHIENE")).toBeDefined();
    expect(z.beschlaege.find((b) => b.id === "B-KIPPSICHERUNG")).toBeUndefined();
  });
  it("Nutzeränderung der Fach-Arten wird angewendet und protokolliert", () => {
    const p = scale(struktur([[0.5, 0.5]]), { breite: 900, hoehe: 500, tiefe: 400, holzart: "buche", aenderungen: { fach_arten: [["offen", "schublade"]] } });
    expect(p.fach_art).toEqual(["offen", "schublade"]);
    expect(p.regelprotokoll.some((r) => r.aenderung.includes("offen"))).toBe(true);
  });
  it("hohe Klappen werden geteilt, Türen nicht", () => {
    const p = scale(struktur([[1], [1]], { sockel: { typ: "ohne", hoehe_rel_zur_gesamthoehe: 0, fussform: "keine" } }, [["klappe"], ["tuer"]]), { breite: 1000, hoehe: 800, tiefe: 400, holzart: "eiche" });
    expect(p.fach_art).toEqual(["klappe", "klappe", "tuer"]);
  });
  it("alte Strukturen ohne art gelten als Schubladen", () => {
    const roh = struktur([[0.5, 0.5]]) as unknown as { spalten: { schubladen: Record<string, unknown>[] }[] };
    for (const d of roh.spalten[0].schubladen) delete d.art;
    const s = KommodeStrukturSchema.parse(ergaenzeFachArten(roh));
    expect(s.spalten[0].schubladen.map((d) => d.art)).toEqual(["schublade", "schublade"]);
  });
  it("OpenSCAD-Parameterset setzt Fach-Arten in Anführungszeichen", () => {
    const p = scale(struktur([[0.5, 0.5]], {}, [["klappe", "offen"]]), { breite: 1200, hoehe: 500, tiefe: 400, holzart: "buche" });
    expect(openscadParameterSet(p).parameterSets.kommode.fach_art).toBe('["klappe", "offen"]');
  });
});

describe("Lowboard-Vorlagen (Top 10)", () => {
  it("es gibt 10 Vorlagen, alle gültig und ohne Regel-Konflikte", () => {
    expect(LOWBOARD_VORLAGEN).toHaveLength(10);
    for (const v of LOWBOARD_VORLAGEN) {
      expect(KommodeStrukturSchema.safeParse(v.struktur).success).toBe(true);
      expect(pruefeStruktur(v.struktur)).toEqual([]);
      const p = scale(v.struktur, v.masse);
      pruefeInvarianten(p);
      // Aufteilung bleibt wie in der Vorlage (nichts zusammengelegt/geteilt)
      expect(p.fach_art).toEqual(v.struktur.spalten.flatMap((s) => s.schubladen.map((d) => d.art)));
      expect(p.hinweise.filter((h) => /unter Mindesthöhe|Kastenhöhe|begrenzt/.test(h))).toEqual([]);
      const k = calculate(p);
      expect(k.verkaufspreis_brutto).toBeGreaterThan(0);
    }
  });
});
