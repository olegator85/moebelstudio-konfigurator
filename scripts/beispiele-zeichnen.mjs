// Erzeugt die 5 Beispielskizzen (public/beispiele/*.svg) und die gespeicherten Beispielantworten
// (src/beispiele/daten.json). Aufruf: node scripts/beispiele-zeichnen.mjs
import { mkdirSync, writeFileSync } from "node:fs";

const basis = {
  ist_kommode: true,
  konfidenz: 0.9,
  ansicht: "frontal",
  deckel: { ueberstand: false, staerke_optik: "normal" },
  fronten: { art: "aufliegend", fugenbild: "schmal" },
  oberflaeche: "geoelt",
  nicht_abbildbar: [],
};
const sp = (breite_rel, ...h) => ({ breite_rel, schubladen: h.map((hoehe_rel) => ({ hoehe_rel, art: "schublade" })) });

const beispiele = [
  {
    id: "klassisch",
    name: "Klassisch, 4 Schubladen",
    masse: { breite: 800, hoehe: 900, tiefe: 450, holzart: "eiche" },
    farbe: "#d9b98c",
    struktur: {
      ...basis,
      begruendung: "Freistehende Kommode mit vier übereinanderliegenden Schubladen auf Holzfüßen.",
      konfidenz: 0.92,
      verhaeltnis_breite_zu_hoehe: 1.02,
      spalten: [sp(1, 0.22, 0.24, 0.26, 0.28)],
      sockel: { typ: "fuesse", hoehe_rel_zur_gesamthoehe: 0.12, fussform: "konisch" },
      griffe: { art: "knopf" },
      holz_optik: "eiche_hell",
    },
  },
  {
    id: "sideboard",
    name: "Sideboard, 2 × 3 Schubladen",
    masse: { breite: 1600, hoehe: 800, tiefe: 450, holzart: "nussbaum" },
    farbe: "#8a5a3c",
    struktur: {
      ...basis,
      begruendung: "Breite Kommode mit zwei Schubladenstapeln à drei Schubladen auf zurückversetztem Sockel.",
      konfidenz: 0.88,
      verhaeltnis_breite_zu_hoehe: 2.2,
      spalten: [sp(0.5, 1 / 3, 1 / 3, 1 / 3), sp(0.5, 1 / 3, 1 / 3, 1 / 3)],
      sockel: { typ: "sockelblende", hoehe_rel_zur_gesamthoehe: 0.1, fussform: "keine" },
      griffe: { art: "buegel" },
      holz_optik: "nussbaum",
    },
  },
  {
    id: "midcentury",
    name: "Mid-Century auf Haarnadelfüßen",
    masse: { breite: 1200, hoehe: 750, tiefe: 400, holzart: "esche" },
    farbe: "#e2c9a0",
    struktur: {
      ...basis,
      begruendung: "Niedrige Kommode mit 2 × 2 grifflosen Schubladen, massiver Deckplatte mit Überstand und Haarnadelfüßen.",
      konfidenz: 0.85,
      verhaeltnis_breite_zu_hoehe: 2.1,
      spalten: [sp(0.5, 0.5, 0.5), sp(0.5, 0.5, 0.5)],
      sockel: { typ: "fuesse", hoehe_rel_zur_gesamthoehe: 0.25, fussform: "metall_haarnadel" },
      deckel: { ueberstand: true, staerke_optik: "massiv" },
      griffe: { art: "push_to_open" },
      holz_optik: "esche_natur",
    },
  },
  {
    id: "lowboard",
    name: "Lowboard, 3 Spalten, weiß",
    masse: { breite: 1800, hoehe: 600, tiefe: 450, holzart: "birke_multiplex" },
    farbe: "#f4f2ee",
    struktur: {
      ...basis,
      begruendung: "Flaches Lowboard mit drei Spalten, eingelegten Fronten mit Schattenfuge und gefrästen Griffmulden auf Kufen.",
      konfidenz: 0.8,
      verhaeltnis_breite_zu_hoehe: 3.6,
      spalten: [sp(0.3, 0.5, 0.5), sp(0.4, 1), sp(0.3, 0.5, 0.5)],
      sockel: { typ: "kufen", hoehe_rel_zur_gesamthoehe: 0.15, fussform: "keine" },
      fronten: { art: "eingelegt", fugenbild: "breit" },
      griffe: { art: "griffmulde_gefraest" },
      holz_optik: "weiss_lackiert",
      oberflaeche: "lackiert",
    },
  },
  {
    id: "hochkommode",
    name: "Hochkommode, 6 Schubladen",
    masse: { breite: 600, hoehe: 1200, tiefe: 400, holzart: "kiefer" },
    farbe: "#e8c98f",
    struktur: {
      ...basis,
      begruendung: "Schmale, hohe Kommode mit sechs Schubladen, Griffleisten und Sockel.",
      konfidenz: 0.9,
      verhaeltnis_breite_zu_hoehe: 0.55,
      spalten: [sp(1, 0.14, 0.15, 0.16, 0.17, 0.18, 0.2)],
      sockel: { typ: "sockelblende", hoehe_rel_zur_gesamthoehe: 0.07, fussform: "keine" },
      deckel: { ueberstand: true, staerke_optik: "normal" },
      griffe: { art: "griffleiste" },
      holz_optik: "kiefer",
      nicht_abbildbar: ["abgerundete Kanten der Deckplatte"],
    },
  },
];

function zeichne(b) {
  const s = b.struktur;
  const W = 600;
  const korpusW = 440;
  const korpusH = korpusW / s.verhaeltnis_breite_zu_hoehe;
  const rel = s.sockel.hoehe_rel_zur_gesamthoehe;
  const sockelH = rel > 0 ? (korpusH * rel) / (1 - rel) : 0;
  const deckelH = s.deckel.staerke_optik === "massiv" ? 16 : 9;
  const ue = s.deckel.ueberstand ? 12 : 0;
  const H = korpusH + sockelH + deckelH + 120;
  const x0 = (W - korpusW) / 2;
  const boden = H - 50;
  const kUnten = boden - sockelH;
  const kOben = kUnten - korpusH;
  const strich = `stroke="#3b2f25" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"`;
  const fein = `stroke="#3b2f25" stroke-width="1.4"`;
  const teile = [];
  teile.push(`<rect width="${W}" height="${H}" fill="#fbf8f2"/>`);
  teile.push(`<path d="M30 ${boden} H${W - 30}" ${fein} stroke-dasharray="6 5" opacity=".5"/>`);
  // Sockel
  if (s.sockel.typ === "fuesse") {
    const fx = [x0 + 28, x0 + korpusW - 28];
    for (const x of fx) {
      if (s.sockel.fussform === "metall_haarnadel") {
        teile.push(`<path d="M${x - 10} ${kUnten} L${x} ${boden} L${x + 10} ${kUnten}" fill="none" stroke="#222" stroke-width="2.6" stroke-linecap="round"/>`);
      } else if (s.sockel.fussform === "konisch") {
        teile.push(`<path d="M${x - 11} ${kUnten} L${x - 5} ${boden} H${x + 5} L${x + 11} ${kUnten} Z" fill="${b.farbe}" ${strich}/>`);
      } else {
        teile.push(`<rect x="${x - 8}" y="${kUnten}" width="16" height="${sockelH}" fill="${b.farbe}" ${strich}/>`);
      }
    }
  } else if (s.sockel.typ === "sockelblende") {
    teile.push(`<rect x="${x0 + 16}" y="${kUnten}" width="${korpusW - 32}" height="${sockelH}" fill="#5a4636" ${strich}/>`);
  } else if (s.sockel.typ === "kufen") {
    for (const x of [x0 + 10, x0 + korpusW - 40]) teile.push(`<rect x="${x}" y="${kUnten}" width="30" height="${sockelH}" fill="#5a4636" ${strich}/>`);
  }
  // Korpus
  teile.push(`<rect x="${x0}" y="${kOben}" width="${korpusW}" height="${korpusH}" fill="${b.farbe}" ${strich}/>`);
  teile.push(`<rect x="${x0 - ue}" y="${kOben - deckelH}" width="${korpusW + 2 * ue}" height="${deckelH}" fill="${b.farbe}" ${strich}/>`);
  // Fronten
  const rand = s.fronten.art === "eingelegt" ? 10 : 2;
  const fuge = s.fronten.fugenbild === "breit" ? 6 : 3;
  let x = x0 + rand;
  const innenW = korpusW - 2 * rand - (s.spalten.length - 1) * (s.fronten.art === "eingelegt" ? 10 : fuge);
  for (const spalte of s.spalten) {
    const w = innenW * spalte.breite_rel;
    let y = kOben + rand;
    const innenH = korpusH - 2 * rand - (spalte.schubladen.length - 1) * fuge;
    for (const d of spalte.schubladen) {
      const h = innenH * d.hoehe_rel;
      teile.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${b.farbe}" ${fein}/>`);
      // Maserung
      for (let k = 1; k < 3; k++)
        teile.push(`<path d="M${(x + 8).toFixed(1)} ${(y + (h * k) / 3).toFixed(1)} q ${w / 4} -4 ${w / 2} 0 t ${w / 2 - 16} 0" fill="none" stroke="#3b2f25" stroke-width=".6" opacity=".25"/>`);
      const cx = x + w / 2;
      const cy = y + h / 2;
      const g = s.griffe.art;
      if (g === "knopf") teile.push(`<circle cx="${cx}" cy="${cy}" r="5" fill="#6b5a48" ${fein}/>`);
      if (g === "buegel") teile.push(`<path d="M${cx - 24} ${cy} v6 h48 v-6" fill="none" stroke="#2b2b2b" stroke-width="3" stroke-linecap="round"/>`);
      if (g === "griffleiste") teile.push(`<rect x="${x + 4}" y="${y}" width="${w - 8}" height="5" fill="#9aa0a6"/>`);
      if (g === "griffmulde_gefraest") teile.push(`<path d="M${cx - 30} ${y} q30 22 60 0" fill="#c9c4bb" ${fein}/>`);
      y += h + fuge;
    }
    x += w + (s.fronten.art === "eingelegt" ? 10 : fuge);
  }
  teile.push(`<text x="${W / 2}" y="${H - 16}" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-size="18" fill="#6b5a48">Skizze: ${b.name}</text>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H.toFixed(0)}" width="${W}" height="${H.toFixed(0)}">${teile.join("")}</svg>\n`;
}

mkdirSync("public/beispiele", { recursive: true });
mkdirSync("src/beispiele", { recursive: true });
for (const b of beispiele) writeFileSync(`public/beispiele/${b.id}.svg`, zeichne(b));
writeFileSync(
  "src/beispiele/daten.json",
  JSON.stringify(beispiele.map(({ farbe: _f, ...rest }) => ({ ...rest, bild: `beispiele/${rest.id}.svg` })), null, 2) + "\n",
);
console.log(`${beispiele.length} Beispiele geschrieben`);
