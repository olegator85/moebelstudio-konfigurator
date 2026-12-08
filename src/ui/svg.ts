import type { KommodeParameter, KommodeStruktur, Teil } from "../core/schema";
import type { PlattenGruppe } from "../core/plattenbedarf";
import { dez } from "../core/export";

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const HOLZFARBE: Record<string, string> = {
  kiefer: "#ecd29f",
  fichte: "#f0dcb0",
  buche: "#e7c49a",
  eiche: "#d9b98c",
  esche: "#e6d1ad",
  nussbaum: "#8f6345",
  birke_multiplex: "#efe0c4",
};

/** Kontroll-Zeichnung: Frontansicht der skalierten Kommode mit Bemaßung (mm). */
export function kontrollZeichnung(p: KommodeParameter): string {
  const B = p.gesamt_breite;
  const H = p.gesamt_hoehe;
  const gross = Math.max(B, H);
  const fs = gross / 30;
  const padL = fs * 5.2;
  const padR = fs * 7.5;
  const padO = fs * 3.4;
  const padU = fs * 3.6;
  const Y = (y: number) => H - y; // y ab Boden nach oben
  const farbe = p.oberflaeche === "lackiert" ? "#f3f1ec" : (HOLZFARBE[p.holzart] ?? "#ddc29a");
  const dunkel = p.holzart === "nussbaum" && p.oberflaeche !== "lackiert";
  const sw = 1; // Bildschirm-px (non-scaling-stroke)
  const linie = `stroke="#2f2a24" stroke-width="${sw}" vector-effect="non-scaling-stroke"`;
  const out: string[] = [];
  const t = p.korpus_staerke;
  const ue = p.deckel_ueberstand_seite;
  const seitenH = p.deckel_aufgesetzt ? p.korpus_hoehe - p.deckel_staerke : p.korpus_hoehe;

  // Boden
  out.push(`<line x1="${-padL / 2}" y1="${Y(0)}" x2="${B + padR / 2}" y2="${Y(0)}" ${linie} stroke-dasharray="${fs / 2} ${fs / 3}" opacity=".5"/>`);
  // Sockel
  const s = p.sockel_hoehe;
  if (p.sockel_typ === "fuesse") {
    const xs = [ue + 50, B - ue - 50];
    if (p.fuss_anzahl === 6) xs.splice(1, 0, B / 2);
    for (const x of xs) {
      if (p.fuss_form === "metall_haarnadel") {
        out.push(`<path d="M${x - 25} ${Y(s)} L${x} ${Y(0)} L${x + 25} ${Y(s)}" fill="none" stroke="#222" stroke-width="${sw * 2}" vector-effect="non-scaling-stroke"/>`);
      } else if (p.fuss_form === "konisch") {
        out.push(`<path d="M${x - 25} ${Y(s)} L${x - 14} ${Y(0)} H${x + 14} L${x + 25} ${Y(s)} Z" fill="${farbe}" ${linie}/>`);
      } else {
        out.push(`<rect x="${x - 20}" y="${Y(s)}" width="40" height="${s}" fill="${farbe}" ${linie}/>`);
      }
    }
  } else if (p.sockel_typ === "sockelblende") {
    out.push(`<rect x="${ue + p.sockel_rueckversatz}" y="${Y(s)}" width="${p.korpus_breite - 2 * p.sockel_rueckversatz}" height="${s}" fill="#6d5846" ${linie}/>`);
  } else if (p.sockel_typ === "kufen") {
    for (const x of [ue, ue + p.korpus_breite - 2 * t]) out.push(`<rect x="${x}" y="${Y(s)}" width="${2 * t}" height="${s}" fill="#6d5846" ${linie}/>`);
  }
  // Korpus + Deckel
  out.push(`<rect x="${ue}" y="${Y(s + seitenH)}" width="${p.korpus_breite}" height="${seitenH}" fill="${farbe}" ${linie}/>`);
  if (p.deckel_aufgesetzt) out.push(`<rect x="0" y="${Y(H)}" width="${B}" height="${p.deckel_staerke}" fill="${farbe}" ${linie}/>`);
  // Mittelwände (bei aufliegenden Fronten verdeckt → gestrichelt)
  for (let i = 1; i < p.spalten_anzahl; i++) {
    const x = p.spalten_x[i] - t;
    out.push(`<rect x="${x}" y="${Y(s + t + p.lichte_hoehe)}" width="${t}" height="${p.lichte_hoehe}" fill="none" ${linie} stroke-dasharray="${fs / 3} ${fs / 4}" opacity=".6"/>`);
  }
  // Fronten / Fächer
  const g = p.griff_art;
  const griffFarbe = "#3a3a3a";
  const griff = (x: number, y: number, w: number, h: number, gx: number, gy: number) => {
    if (g === "knopf") out.push(`<circle cx="${gx}" cy="${gy}" r="${Math.min(15, h / 8)}" fill="${griffFarbe}"/>`);
    else if (g === "buegel") {
      const la = w < 300 ? 96 : w < 600 ? 128 : 192;
      out.push(`<rect x="${gx - la / 2 - 10}" y="${gy - 6}" width="${la + 20}" height="12" rx="6" fill="${griffFarbe}"/>`);
    } else if (g === "griffleiste") out.push(`<rect x="${x}" y="${Y(y + h) - 4}" width="${w}" height="12" fill="#9aa0a6"/>`);
    else if (g === "griffmulde_gefraest") {
      const lg = Math.min(200, w * 0.4);
      out.push(`<path d="M${gx - lg / 2} ${Y(y + h)} q${lg / 2} ${40} ${lg} 0" fill="#00000030"/>`);
    }
  };
  const symbol = `fill="none" stroke="#2f2a24" stroke-width="${sw}" vector-effect="non-scaling-stroke" stroke-dasharray="${fs / 3} ${fs / 4}" opacity=".45"`;
  const anzahl = p.faecher_anzahl ?? p.schubladen_anzahl;
  for (let i = 0; i < anzahl; i++) {
    const art = p.fach_art?.[i] ?? "schublade";
    const x = p.schublade_front_x[i];
    const y = p.schublade_front_y[i];
    const w = p.schublade_front_breite[i];
    const h = p.schublade_front_hoehe[i];
    const cx = x + w / 2;
    const cy = Y(y + h / 2);
    let textFarbe = dunkel ? "#fff" : "#2f2a24";
    if (art === "offen") {
      out.push(`<rect x="${x}" y="${Y(y + h)}" width="${w}" height="${h}" fill="#3b3129" opacity=".7" ${linie}/>`);
      textFarbe = "#fff";
    } else if (art === "tuer") {
      const fl = p.fach_fluegel?.[i] || 1;
      const fw = (w - (fl - 1) * p.frontfuge) / fl;
      for (let f = 0; f < fl; f++) {
        const fx = x + f * (fw + p.frontfuge);
        out.push(`<rect x="${fx}" y="${Y(y + h)}" width="${fw}" height="${h}" fill="${farbe}" ${linie}/>`);
        // Anschlag außen (links bzw. rechts), Öffnungssymbol zeigt zum Band
        const band = f === 0 ? fx : fx + fw;
        const frei = f === 0 ? fx + fw : fx;
        out.push(`<path d="M${frei} ${Y(y + h)} L${band} ${cy} L${frei} ${Y(y)}" ${symbol}/>`);
        const gx = f === 0 && fl === 1 ? fx + fw - Math.min(60, fw / 6) : f === 0 ? fx + fw - Math.min(60, fw / 6) : fx + Math.min(60, fw / 6);
        if (g === "knopf" || g === "buegel") griff(fx, y, Math.min(fw, 250), h, gx, cy);
        else griff(fx, y, fw, h, fx + fw / 2, cy);
      }
    } else {
      out.push(`<rect x="${x}" y="${Y(y + h)}" width="${w}" height="${h}" fill="${farbe}" ${linie}/>`);
      if (art === "klappe") out.push(`<path d="M${x} ${Y(y + h)} L${cx} ${Y(y)} L${x + w} ${Y(y + h)}" ${symbol}/>`);
      const gy = art === "klappe" ? Y(y + h) + Math.min(40, h / 5) : cy;
      if (g === "knopf" && w > 600) for (const gx of [x + w / 4, x + (3 * w) / 4]) griff(x, y, w, h, gx, gy);
      else if (g === "buegel" && w > 900) for (const gx of [x + w / 4, x + (3 * w) / 4]) griff(x, y, w, h, gx, gy);
      else griff(x, y, w, h, cx, gy);
    }
    if (h > fs * 1.6 && w > fs * 6) {
      const name = art === "schublade" ? "" : `${art === "tuer" ? "Tür" : art === "klappe" ? "Klappe" : "offen"} `;
      out.push(`<text x="${cx}" y="${cy + (art === "schublade" && (g === "knopf" || g === "buegel") ? fs * 1.1 : fs * 0.35)}" font-size="${fs * 0.8}" text-anchor="middle" fill="${textFarbe}" opacity=".85">${name}${dez(w)} × ${dez(h)}</text>`);
    }
  }
  // Wandmontage
  if (p.sockel_typ === "haengend")
    out.push(`<line x1="${ue - fs}" y1="${Y(H - p.deckel_staerke - 60)}" x2="${B - ue + fs}" y2="${Y(H - p.deckel_staerke - 60)}" stroke="#b5562b" stroke-width="${sw}" vector-effect="non-scaling-stroke" stroke-dasharray="${fs / 2} ${fs / 4}"/>`);

  // Bemaßung
  const dimH = (x1: number, x2: number, y: number, text: string, oben = false) => {
    const tick = fs / 2;
    out.push(`<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="#b5562b" stroke-width="${sw}" vector-effect="non-scaling-stroke"/>`);
    for (const x of [x1, x2]) out.push(`<line x1="${x - tick / 2}" y1="${y + tick / 2}" x2="${x + tick / 2}" y2="${y - tick / 2}" stroke="#b5562b" stroke-width="${sw * 1.5}" vector-effect="non-scaling-stroke"/>`);
    out.push(`<text x="${(x1 + x2) / 2}" y="${oben ? y - fs * 0.35 : y + fs * 1.05}" font-size="${fs}" text-anchor="middle" fill="#b5562b">${text}</text>`);
  };
  const dimV = (y1: number, y2: number, x: number, text: string, links = false) => {
    const tick = fs / 2;
    out.push(`<line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" stroke="#b5562b" stroke-width="${sw}" vector-effect="non-scaling-stroke"/>`);
    for (const y of [y1, y2]) out.push(`<line x1="${x - tick / 2}" y1="${y + tick / 2}" x2="${x + tick / 2}" y2="${y - tick / 2}" stroke="#b5562b" stroke-width="${sw * 1.5}" vector-effect="non-scaling-stroke"/>`);
    const tx = links ? x - fs * 0.4 : x + fs * 0.4;
    out.push(`<text x="${tx}" y="${(y1 + y2) / 2 + fs * 0.35}" font-size="${fs}" text-anchor="${links ? "end" : "start"}" fill="#b5562b">${text}</text>`);
  };
  dimH(0, B, Y(0) + fs * 1.6, `${dez(B)}`);
  dimV(Y(H), Y(0), B + fs * 1.2, `${dez(H)}`);
  if (s > 0) dimV(Y(s), Y(0), B + fs * 4.6, `${dez(s)}`);
  // Fronthöhen der ersten Spalte links
  const idx = p.schublade_spalte.map((v, i) => (v === 1 ? i : -1)).filter((i) => i >= 0);
  for (const i of idx) dimV(Y(p.schublade_front_y[i] + p.schublade_front_hoehe[i]), Y(p.schublade_front_y[i]), -fs * 1.2, dez(p.schublade_front_hoehe[i]), true);
  // Spaltenbreiten oben
  if (p.spalten_anzahl > 1)
    p.spalten_x.forEach((x, i) => dimH(x, x + p.spalten_lichte_breiten[i], Y(H) - fs * 1.2, `${dez(p.spalten_lichte_breiten[i])}`, true));

  const vb = `${-padL} ${-padO} ${B + padL + padR} ${H + padO + padU}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" role="img" aria-label="Kontroll-Zeichnung Frontansicht" font-family="system-ui, sans-serif">${out.join("")}</svg>`;
}

/** Einfache 2D-Skizze eines Teils mit Nuten, Bohrungen, Lamellos und Taschen. */
export function teilSkizze(t: Teil): string {
  const L = t.laenge;
  const W = t.breite;
  const gross = Math.max(L, W);
  const fs = gross / 18;
  const pad = fs * 1.6;
  const Y = (y: number) => W - y;
  const out: string[] = [];
  out.push(`<rect x="0" y="0" width="${L}" height="${W}" fill="${t.plattenware ? "#f1e7d3" : "#e9cfa4"}" stroke="#2f2a24" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`);
  if (t.faserrichtung === "laengs") {
    for (let k = 1; k <= 4; k++) {
      const y = (W * k) / 5;
      out.push(`<path d="M${L * 0.04} ${y} C ${L * 0.3} ${y - W * 0.03}, ${L * 0.6} ${y + W * 0.03}, ${L * 0.96} ${y}" fill="none" stroke="#a0783f" stroke-width="1" vector-effect="non-scaling-stroke" opacity=".35"/>`);
    }
  }
  for (const b of t.bearbeitungen) {
    const farbe = b.seite === "unten" ? "#2b6cb0" : b.seite === "stirn" ? "#7b3fa0" : "#b5562b";
    const strich = `stroke="${farbe}" stroke-width="1.5" vector-effect="non-scaling-stroke"`;
    if (b.typ === "nut" || b.typ === "tasche") {
      const lg = b.laenge ?? L;
      const br = b.breite ?? 5;
      out.push(`<rect x="${b.x}" y="${Y(b.y + br)}" width="${lg}" height="${br}" fill="${farbe}44" ${strich} ${b.seite === "unten" ? 'stroke-dasharray="6 4"' : ""}/>`);
    } else if (b.typ === "lamello") {
      const lx = Math.min(Math.max(b.x, 6), L - 6);
      out.push(`<rect x="${lx - 2}" y="${Y(b.y) - 22}" width="4" height="44" fill="${farbe}" />`);
    } else {
      const r = Math.max((b.durchmesser ?? 5) / 2, gross / 160);
      const bx = Math.min(Math.max(b.x, r), L - r);
      out.push(`<circle cx="${bx}" cy="${Y(b.y)}" r="${r}" fill="${b.typ === "griffbohrung" ? "#2f2a24" : "#fff"}" ${strich}/>`);
    }
  }
  out.push(`<text x="${L / 2}" y="${W + fs * 1.2}" font-size="${fs}" text-anchor="middle" fill="#2f2a24">${dez(L)}</text>`);
  out.push(`<text x="${-fs * 0.4}" y="${W / 2}" font-size="${fs}" text-anchor="end" dominant-baseline="middle" fill="#2f2a24">${dez(W)}</text>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad * 2.2} ${-pad * 0.5} ${L + pad * 2.7} ${W + pad * 1.6}" font-family="system-ui, sans-serif" role="img" aria-label="Skizze ${esc(t.id)}">${out.join("")}</svg>`;
}

/** Vorschau der Plattenbelegung je Platte. */
export function plattenVorschau(g: PlattenGruppe): string[] {
  return g.platten.map((pl) => {
    const L = g.format_laenge;
    const W = g.format_breite;
    const fs = Math.min(W / 7, L / 25);
    const rects = pl.teile
      .map((t) => {
        const label = t.id.replace(/#\d+$/, "");
        const passt = t.laenge > label.length * fs * 0.55 && t.breite > fs * 1.2;
        return `<g><rect x="${t.x}" y="${t.y}" width="${t.laenge}" height="${t.breite}" fill="#e9cfa4" stroke="#2f2a24" stroke-width="1" vector-effect="non-scaling-stroke"/>${
          passt ? `<text x="${t.x + t.laenge / 2}" y="${t.y + t.breite / 2}" font-size="${fs}" text-anchor="middle" dominant-baseline="middle" fill="#2f2a24">${esc(label)}</text>` : ""
        }<title>${esc(t.id)} ${dez(t.laenge)} × ${dez(t.breite)}${t.gedreht ? " (gedreht)" : ""}</title></g>`;
      })
      .join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L} ${W}" font-family="system-ui, sans-serif" role="img" aria-label="Platte ${pl.nr}"><rect width="${L}" height="${W}" fill="#f6f2ec" stroke="#776" stroke-width="1" vector-effect="non-scaling-stroke"/>${rects}</svg>`;
  });
}

/** Kleines Symbolbild einer Struktur (Spalten, Fächer nach Art) für Vorlagen-Knöpfe. */
export function strukturIcon(st: KommodeStruktur): string {
  const W = 100;
  const sockel = st.sockel.typ === "ohne" || st.sockel.typ === "haengend" ? 0 : 8;
  const H = Math.max(28, Math.min(70, W / Math.max(0.8, st.verhaeltnis_breite_zu_hoehe)));
  const out: string[] = [];
  const summe = st.spalten.reduce((a, s) => a + s.breite_rel, 0) || 1;
  let x = 0;
  for (const sp of st.spalten) {
    const w = (sp.breite_rel / summe) * W;
    const hs = sp.schubladen.reduce((a, d) => a + d.hoehe_rel, 0) || 1;
    let y = 0;
    for (const d of sp.schubladen) {
      const h = (d.hoehe_rel / hs) * H;
      const fill = d.art === "offen" ? "#3b3129" : "#d9b98c";
      out.push(`<rect x="${x + 1}" y="${y + 1}" width="${w - 2}" height="${h - 2}" fill="${fill}" stroke="#2f2a24" stroke-width="1" vector-effect="non-scaling-stroke"/>`);
      if (d.art === "schublade") out.push(`<line x1="${x + w / 2 - 6}" y1="${y + h / 2}" x2="${x + w / 2 + 6}" y2="${y + h / 2}" stroke="#2f2a24" stroke-width="2" vector-effect="non-scaling-stroke"/>`);
      if (d.art === "klappe") out.push(`<path d="M${x + 1} ${y + 1} L${x + w / 2} ${y + h - 1} L${x + w - 1} ${y + 1}" fill="none" stroke="#2f2a24" stroke-width="1" stroke-dasharray="3 2" vector-effect="non-scaling-stroke" opacity=".6"/>`);
      if (d.art === "tuer") out.push(`<path d="M${x + w - 1} ${y + 1} L${x + 1} ${y + h / 2} L${x + w - 1} ${y + h - 1}" fill="none" stroke="#2f2a24" stroke-width="1" stroke-dasharray="3 2" vector-effect="non-scaling-stroke" opacity=".6"/>`);
      y += h;
    }
    x += w;
  }
  if (sockel) {
    if (st.sockel.typ === "fuesse") for (const fx of [6, W - 10]) out.push(`<rect x="${fx}" y="${H}" width="4" height="${sockel}" fill="#2f2a24"/>`);
    else out.push(`<rect x="${st.sockel.typ === "kufen" ? 4 : 6}" y="${H}" width="${st.sockel.typ === "kufen" ? W - 8 : W - 12}" height="${sockel}" fill="#6d5846"/>`);
  } else if (st.sockel.typ === "haengend") out.push(`<line x1="-4" y1="-3" x2="${W + 4}" y2="-3" stroke="#b5562b" stroke-width="2" vector-effect="non-scaling-stroke"/>`);
  return `<svg viewBox="-6 -6 ${W + 12} ${H + sockel + 10}" role="img" aria-hidden="true">${out.join("")}</svg>`;
}
