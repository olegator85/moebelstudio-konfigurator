import type { Teil } from "./schema";

export interface Platzierung {
  id: string;
  x: number;
  y: number;
  laenge: number;
  breite: number;
  gedreht: boolean;
}
export interface Platte {
  nr: number;
  teile: Platzierung[];
  /** Belegte Fläche / Plattenfläche (0–1) */
  ausnutzung: number;
}
export interface PlattenGruppe {
  material: string;
  staerke: number;
  format_laenge: number;
  format_breite: number;
  platten: Platte[];
  uebermass: string[];
  teileflaeche_m2: number;
}

export const PLATTENFORMATE = {
  massiv: { laenge: 2500, breite: 600 },
  platte: { laenge: 2500, breite: 1250 },
  schnittfuge: 8,
  rand: 10,
};

/**
 * Einfache Streifen-Packung (Shelf-First-Fit) je Material und Stärke.
 * Massivholz: Teil-Länge immer entlang der Plattenlänge (Faser). Plattenware darf gedreht werden.
 * Nicht optimal, aber nachvollziehbar: Teile nach Breite absteigend, Streifen quer über die Platte.
 */
export function plattenbedarf(teile: Teil[], formate = PLATTENFORMATE): PlattenGruppe[] {
  const gruppen = new Map<string, Teil[]>();
  for (const t of teile) {
    const key = `${t.material}|${t.staerke}`;
    gruppen.set(key, [...(gruppen.get(key) ?? []), t]);
  }
  const ergebnis: PlattenGruppe[] = [];
  const fuge = formate.schnittfuge;
  for (const [key, liste] of gruppen) {
    const [material, staerkeText] = key.split("|");
    const plattenware = liste[0].plattenware;
    const fmt = plattenware ? formate.platte : formate.massiv;
    const L = fmt.laenge - 2 * formate.rand;
    const W = fmt.breite - 2 * formate.rand;
    const stuecke: { id: string; l: number; b: number; gedreht: boolean }[] = [];
    const uebermass: string[] = [];
    let flaeche = 0;
    for (const t of liste) {
      for (let k = 0; k < t.anzahl; k++) {
        const id = t.anzahl > 1 ? `${t.id}#${k + 1}` : t.id;
        flaeche += (t.laenge * t.breite) / 1e6;
        let l = t.laenge;
        let b = t.breite;
        let gedreht = false;
        if (plattenware && b > l) {
          [l, b] = [b, l];
          gedreht = true;
        }
        if (l > L || b > W) {
          if (plattenware && b <= L && l <= W) {
            [l, b] = [b, l];
            gedreht = !gedreht;
          } else {
            uebermass.push(id);
            continue;
          }
        }
        stuecke.push({ id, l, b, gedreht });
      }
    }
    stuecke.sort((a, c) => c.b - a.b || c.l - a.l);

    interface Streifen { y: number; hoehe: number; xFrei: number }
    const platten: { streifen: Streifen[]; teile: Platzierung[]; yFrei: number }[] = [];
    for (const s of stuecke) {
      let platziert = false;
      for (const p of platten) {
        for (const st of p.streifen) {
          if (s.b <= st.hoehe && st.xFrei + s.l <= L) {
            p.teile.push({ id: s.id, x: st.xFrei + formate.rand, y: st.y + formate.rand, laenge: s.l, breite: s.b, gedreht: s.gedreht });
            st.xFrei += s.l + fuge;
            platziert = true;
            break;
          }
        }
        if (platziert) break;
        if (p.yFrei + s.b <= W) {
          const st: Streifen = { y: p.yFrei, hoehe: s.b, xFrei: s.l + fuge };
          p.streifen.push(st);
          p.teile.push({ id: s.id, x: formate.rand, y: st.y + formate.rand, laenge: s.l, breite: s.b, gedreht: s.gedreht });
          p.yFrei += s.b + fuge;
          platziert = true;
          break;
        }
      }
      if (!platziert) {
        platten.push({
          streifen: [{ y: 0, hoehe: s.b, xFrei: s.l + fuge }],
          teile: [{ id: s.id, x: formate.rand, y: formate.rand, laenge: s.l, breite: s.b, gedreht: s.gedreht }],
          yFrei: s.b + fuge,
        });
      }
    }
    ergebnis.push({
      material,
      staerke: Number(staerkeText),
      format_laenge: fmt.laenge,
      format_breite: fmt.breite,
      platten: platten.map((p, i) => ({
        nr: i + 1,
        teile: p.teile,
        ausnutzung: Math.round((p.teile.reduce((a, t) => a + t.laenge * t.breite, 0) / (fmt.laenge * fmt.breite)) * 1000) / 1000,
      })),
      uebermass,
      teileflaeche_m2: Math.round(flaeche * 1000) / 1000,
    });
  }
  return ergebnis;
}
