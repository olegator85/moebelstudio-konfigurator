import type { BildDaten } from "../analyzer/types";

/** Lädt eine Bildquelle (Datei oder URL) in ein HTMLImageElement. */
export function ladeBild(quelle: Blob | string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = typeof quelle === "string" ? quelle : URL.createObjectURL(quelle);
    img.onload = () => {
      if (typeof quelle !== "string") URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => reject(new Error("Bild konnte nicht gelesen werden."));
    img.src = url;
  });
}

/** Verkleinert auf maximale Kantenlänge und liefert JPEG als data-URL. */
export function verkleinere(img: HTMLImageElement, maxKante: number, qualitaet: number): { dataUrl: string; breite: number; hoehe: number } {
  const w0 = img.naturalWidth || img.width || 1000;
  const h0 = img.naturalHeight || img.height || 1000;
  const f = Math.min(1, maxKante / Math.max(w0, h0));
  const breite = Math.max(1, Math.round(w0 * f));
  const hoehe = Math.max(1, Math.round(h0 * f));
  const canvas = document.createElement("canvas");
  canvas.width = breite;
  canvas.height = hoehe;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // transparente PNG/SVG auf Weiß
  ctx.fillRect(0, 0, breite, hoehe);
  ctx.drawImage(img, 0, 0, breite, hoehe);
  return { dataUrl: canvas.toDataURL("image/jpeg", qualitaet), breite, hoehe };
}

/** Bild für die API: längste Kante 1568 px, JPEG 0,85. */
export function bildFuerApi(img: HTMLImageElement): BildDaten {
  const v = verkleinere(img, 1568, 0.85);
  return { base64: v.dataUrl.split(",")[1], mediaType: "image/jpeg", breite: v.breite, hoehe: v.hoehe };
}
