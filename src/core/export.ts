import type { KommodeParameter, Teil, Zerlegung } from "./schema";

/** Zahl mit deutschem Dezimalkomma. */
export const dez = (v: number) => String(Math.round(v * 10) / 10).replace(".", ",");

function csvFeld(v: string | number): string {
  const s = typeof v === "number" ? dez(v) : v;
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Bearbeitungen eines Teils als kurzer Text. */
export function bearbeitungenText(t: Teil): string {
  return t.bearbeitungen
    .map((b) => `${b.typ} ${b.beschreibung} @ x=${dez(b.x)} y=${dez(b.y)}${b.durchmesser ? ` Ø${dez(b.durchmesser)}` : ""} T${dez(b.tiefe)}`)
    .join(" | ");
}

/** Teileliste als CSV (Semikolon, Dezimalkomma, UTF-8 mit BOM für Excel). */
export function teilelisteCsv(z: Zerlegung): string {
  const kopf = ["ID", "Bezeichnung", "Baugruppe", "Material", "Stärke mm", "Länge mm", "Breite mm", "Anzahl", "Faserrichtung", "Kanten", "Bearbeitungen", "Hinweis"];
  const zeilen = z.teile.map((t) =>
    [t.id, t.bezeichnung, t.baugruppe, t.material, t.staerke, t.laenge, t.breite, String(t.anzahl), t.faserrichtung, t.kanten.join(", "), bearbeitungenText(t), t.hinweis]
      .map(csvFeld)
      .join(";"),
  );
  const besch = z.beschlaege.map((b) =>
    [b.id, b.bezeichnung, "Beschlag", "", "", b.mass ?? "", "", String(b.anzahl), b.einheit, "", "", b.hinweis ?? ""].map(csvFeld).join(";"),
  );
  return "﻿" + [kopf.join(";"), ...zeilen, ...besch].join("\r\n") + "\r\n";
}

/** Parameter ohne Protokoll/Hinweise – das, was OpenSCAD braucht. */
export function scadParameter(p: KommodeParameter): Record<string, string | number | boolean | number[] | string[]> {
  const out: Record<string, string | number | boolean | number[] | string[]> = {};
  for (const [k, v] of Object.entries(p)) {
    if (k === "regelprotokoll" || k === "hinweise") continue;
    out[k] = v as string | number | boolean | number[] | string[];
  }
  return out;
}

/**
 * OpenSCAD-Customizer-Parameterset (für `openscad -p parameter.scad.json -P kommode kommode.scad`).
 * Alle Werte werden als Strings abgelegt, wie es das Customizer-Format verlangt.
 */
export function openscadParameterSet(p: KommodeParameter, setName = "kommode") {
  const werte: Record<string, string> = {};
  for (const [k, v] of Object.entries(scadParameter(p))) {
    werte[k] = Array.isArray(v) ? `[${(v as (string | number)[]).map((x) => (typeof x === "string" ? JSON.stringify(x) : x)).join(", ")}]` : String(v);
  }
  return { parameterSets: { [setName]: werte }, fileFormatVersion: "1" };
}
