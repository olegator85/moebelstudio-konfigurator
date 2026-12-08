import type { ManuelleEingabe } from "../analyzer/manual";
import type { Eingabe, KommodeStruktur } from "../core/schema";

const SCHLUESSEL = {
  stand: "moebelstudio.stand.v1",
  verlauf: "moebelstudio.verlauf.v1",
  apiKey: "moebelstudio.apikey",
  regeln: "moebelstudio.regeln.v1",
  kosten: "moebelstudio.kostensaetze.v1",
};

export interface AnalyseInfo {
  quelle: string;
  warnungen: string[];
  roh?: string;
  fehler?: string;
}

/** Gespeicherter Arbeitsstand (Bild verkleinert). */
export interface Stand {
  bild?: { dataUrl: string; name: string; beispielId?: string };
  einheit: "cm" | "mm";
  eingabe: Eingabe;
  modus: "abo" | "claude" | "manuell";
  manuell: ManuelleEingabe;
  struktur?: KommodeStruktur;
  analyse?: AnalyseInfo;
  offen: Record<string, boolean>;
}

export interface VerlaufEintrag {
  zeit: string;
  name: string;
  thumb?: string;
  eingabe: Eingabe;
  struktur: KommodeStruktur;
  preis_brutto: number;
}

function lies<T>(key: string): T | undefined {
  try {
    const roh = localStorage.getItem(key);
    return roh ? (JSON.parse(roh) as T) : undefined;
  } catch {
    return undefined;
  }
}
function schreib(key: string, wert: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(wert));
    return true;
  } catch {
    return false;
  }
}

export const speicher = {
  ladeStand: () => lies<Stand>(SCHLUESSEL.stand),
  speichereStand(s: Stand) {
    if (!schreib(SCHLUESSEL.stand, s) && s.bild) {
      // Speicher voll: ohne Bild erneut versuchen
      schreib(SCHLUESSEL.stand, { ...s, bild: undefined });
    }
  },
  ladeVerlauf: () => lies<VerlaufEintrag[]>(SCHLUESSEL.verlauf) ?? [],
  zumVerlauf(e: VerlaufEintrag) {
    const liste = [e, ...speicher.ladeVerlauf()].slice(0, 10);
    if (!schreib(SCHLUESSEL.verlauf, liste)) schreib(SCHLUESSEL.verlauf, liste.map((x) => ({ ...x, thumb: undefined })));
  },
  loescheVerlauf: () => localStorage.removeItem(SCHLUESSEL.verlauf),
  apiKey: () => localStorage.getItem(SCHLUESSEL.apiKey) ?? "",
  setzeApiKey(k: string) {
    if (k) localStorage.setItem(SCHLUESSEL.apiKey, k);
    else localStorage.removeItem(SCHLUESSEL.apiKey);
  },
  ladeRegeln: () => lies<Record<string, unknown>>(SCHLUESSEL.regeln),
  speichereRegeln: (r: unknown) => (r ? schreib(SCHLUESSEL.regeln, r) : localStorage.removeItem(SCHLUESSEL.regeln)),
  ladeKosten: () => lies<Record<string, unknown>>(SCHLUESSEL.kosten),
  speichereKosten: (k: unknown) => (k ? schreib(SCHLUESSEL.kosten, k) : localStorage.removeItem(SCHLUESSEL.kosten)),
};
