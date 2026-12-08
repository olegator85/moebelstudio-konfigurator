import type { KommodeStruktur } from "../core/schema";

/** Verkleinertes Bild, bereit zum Senden. */
export interface BildDaten {
  /** base64 ohne data:-Präfix */
  base64: string;
  mediaType: "image/jpeg";
  breite: number;
  hoehe: number;
}

export type AnalyseErgebnis =
  | { ok: true; struktur: KommodeStruktur; quelle: string; roh?: string; warnungen: string[] }
  | { ok: false; fehler: string; roh?: string; abbruch?: "keine_kommode" };

/**
 * Bildanalyse-Schnittstelle. Umsetzungen: ClaudeAnalyzer (API im Browser), ManualAnalyzer (Formular),
 * später ProxyAnalyzer (z. B. Cloudflare Worker) – die übrige App bleibt unverändert.
 */
export interface StructureAnalyzer {
  readonly name: string;
  analysiere(bild: BildDaten | null, signal?: AbortSignal): Promise<AnalyseErgebnis>;
}
