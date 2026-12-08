import type { FachArt, Fussform, GriffArt, Holzart, KommodeStruktur, Oberflaeche, SockelTyp } from "../core/schema";

/**
 * Die 10 gängigsten Lowboard-Bauformen (Recherche Dezember 2026 bei großen deutschen Möbelhändlern und Vergleichsportalen,
 * siehe docs/ANNAHMEN.md). Keine Kopien bestimmter Produkte, sondern typische Aufteilungen mit typischen Maßen.
 */
export interface LowboardVorlage {
  id: string;
  name: string;
  beschreibung: string;
  masse: { breite: number; hoehe: number; tiefe: number; holzart: Holzart };
  struktur: KommodeStruktur;
}

type Spalte = { b: number; f: [FachArt, number][] };

function vorlage(
  id: string,
  name: string,
  beschreibung: string,
  masse: LowboardVorlage["masse"],
  spalten: Spalte[],
  o: { sockel: SockelTyp; sockelRel?: number; fuss?: Fussform; griff: GriffArt; ueberstand?: boolean; deckel?: "duenn" | "normal" | "massiv"; oberflaeche?: Oberflaeche; optik: string },
): LowboardVorlage {
  const summe = spalten.reduce((a, s) => a + s.b, 0);
  const sockelRel = o.sockel === "ohne" || o.sockel === "haengend" ? 0 : (o.sockelRel ?? 0.12);
  return {
    id,
    name,
    beschreibung,
    masse,
    struktur: {
      ist_kommode: true,
      begruendung: `Vorlage: ${name}`,
      konfidenz: 1,
      ansicht: "frontal",
      verhaeltnis_breite_zu_hoehe: Math.round((masse.breite / (masse.hoehe * (1 - sockelRel))) * 100) / 100,
      spalten: spalten.map((s) => {
        const h = s.f.reduce((a, [, x]) => a + x, 0);
        return { breite_rel: s.b / summe, schubladen: s.f.map(([art, x]) => ({ art, hoehe_rel: x / h })) };
      }),
      sockel: { typ: o.sockel, hoehe_rel_zur_gesamthoehe: sockelRel, fussform: o.sockel === "fuesse" ? (o.fuss ?? "konisch") : "keine" },
      deckel: { ueberstand: o.ueberstand ?? false, staerke_optik: o.deckel ?? "normal" },
      fronten: { art: "aufliegend", fugenbild: "schmal" },
      griffe: { art: o.griff },
      holz_optik: o.optik,
      oberflaeche: o.oberflaeche ?? "geoelt",
      nicht_abbildbar: [],
    },
  };
}

export const LOWBOARD_VORLAGEN: LowboardVorlage[] = [
  vorlage("lb-klappen2", "2 Klappen, Haarnadelfüße", "Klassisches TV-Board: zwei Klappen nebeneinander auf Metallfüßen.", { breite: 1600, hoehe: 470, tiefe: 350, holzart: "eiche" },
    [{ b: 1, f: [["klappe", 1]] }, { b: 1, f: [["klappe", 1]] }],
    { sockel: "fuesse", sockelRel: 0.25, fuss: "metall_haarnadel", griff: "griffmulde_gefraest", optik: "eiche_hell" }),
  vorlage("lb-schubladen3", "3 Schubladen nebeneinander", "Mid-Century-Stil: drei breite Schubladen auf schrägen Holzfüßen.", { breite: 1500, hoehe: 450, tiefe: 400, holzart: "nussbaum" },
    [{ b: 1, f: [["schublade", 1]] }, { b: 1, f: [["schublade", 1]] }, { b: 1, f: [["schublade", 1]] }],
    { sockel: "fuesse", sockelRel: 0.3, fuss: "konisch", griff: "knopf", optik: "nussbaum" }),
  vorlage("lb-haengend3", "Hängend, 3 Klappen", "Schwebendes Lowboard an der Wand, grifflos mit Push-to-open.", { breite: 1800, hoehe: 300, tiefe: 400, holzart: "birke_multiplex" },
    [{ b: 1, f: [["klappe", 1]] }, { b: 1, f: [["klappe", 1]] }, { b: 1, f: [["klappe", 1]] }],
    { sockel: "haengend", griff: "push_to_open", oberflaeche: "lackiert", optik: "weiss_lackiert" }),
  vorlage("lb-mitte-offen", "Türen außen, Mitte offen", "Zwei Türen, in der Mitte ein offenes Gerätefach über einer Schublade.", { breite: 1800, hoehe: 500, tiefe: 400, holzart: "eiche" },
    [{ b: 0.3, f: [["tuer", 1]] }, { b: 0.4, f: [["offen", 0.45], ["schublade", 0.55]] }, { b: 0.3, f: [["tuer", 1]] }],
    { sockel: "fuesse", sockelRel: 0.1, griff: "buegel", optik: "eiche_natur" }),
  vorlage("lb-oben-offen", "Oben offen, unten Schubladen", "Durchgehende offene Ablage für Receiver/Konsole, darunter Schubladen.", { breite: 1600, hoehe: 500, tiefe: 400, holzart: "esche" },
    [{ b: 1, f: [["offen", 0.4], ["schublade", 0.6]] }, { b: 1, f: [["offen", 0.4], ["schublade", 0.6]] }],
    { sockel: "fuesse", sockelRel: 0.12, griff: "griffleiste", optik: "esche_hell" }),
  vorlage("lb-tueren-schubladen", "2 Türen, 2 Schubladen mittig", "Stauraum hinter Türen links/rechts, in der Mitte zwei Schubladen.", { breite: 2000, hoehe: 550, tiefe: 420, holzart: "buche" },
    [{ b: 0.33, f: [["tuer", 1]] }, { b: 0.34, f: [["schublade", 0.5], ["schublade", 0.5]] }, { b: 0.33, f: [["tuer", 1]] }],
    { sockel: "sockelblende", sockelRel: 0.1, griff: "buegel", optik: "buche" }),
  vorlage("lb-regal", "Offenes Regal-Lowboard", "Ganz offen, drei Fächer auf Kufen – für Medien, Bücher, Körbe.", { breite: 1400, hoehe: 450, tiefe: 350, holzart: "kiefer" },
    [{ b: 1, f: [["offen", 1]] }, { b: 1, f: [["offen", 1]] }, { b: 1, f: [["offen", 1]] }],
    { sockel: "kufen", sockelRel: 0.1, griff: "push_to_open", optik: "kiefer" }),
  vorlage("lb-klappe-offen-klappe", "Klappen mit offenem Gerätefach", "Zwei Klappen außen, offenes Mittelfach für Receiver mit Kabeldurchlass.", { breite: 2000, hoehe: 450, tiefe: 400, holzart: "eiche" },
    [{ b: 0.37, f: [["klappe", 1]] }, { b: 0.26, f: [["offen", 1]] }, { b: 0.37, f: [["klappe", 1]] }],
    { sockel: "sockelblende", sockelRel: 0.1, griff: "push_to_open", optik: "eiche_hell" }),
  vorlage("lb-4schubladen", "4 Schubladen auf Sockel", "Zwei Reihen à zwei Schubladen, geschlossener Sockel, Griffleisten.", { breite: 2000, hoehe: 500, tiefe: 450, holzart: "eiche" },
    [{ b: 1, f: [["schublade", 1], ["schublade", 1]] }, { b: 1, f: [["schublade", 1], ["schublade", 1]] }],
    { sockel: "sockelblende", sockelRel: 0.1, griff: "griffleiste", optik: "eiche_dunkel" }),
  vorlage("lb-breit-240", "Breit 240 cm, Klappen über Schubladen", "Großes TV-Lowboard: oben Klappen, darunter Schubladen, massiver Deckel mit Überstand.", { breite: 2400, hoehe: 520, tiefe: 420, holzart: "eiche" },
    [{ b: 1, f: [["klappe", 0.6], ["schublade", 0.4]] }, { b: 1, f: [["klappe", 0.6], ["schublade", 0.4]] }, { b: 1, f: [["klappe", 0.6], ["schublade", 0.4]] }],
    { sockel: "fuesse", sockelRel: 0.12, fuss: "gerade", griff: "knopf", ueberstand: true, deckel: "massiv", optik: "eiche_natur" }),
];
