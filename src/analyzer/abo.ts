import { z } from "zod";
import { KommodeStrukturSchema } from "../core/schema";
import { pruefeAntwort } from "./claude";
import { SYSTEM_PROMPT } from "./prompt";
import type { AnalyseErgebnis, StructureAnalyzer } from "./types";

/**
 * Prompt für die Claude-App (claude.ai, eigenes Abo): Der Nutzer hängt das Foto selbst an,
 * fügt diesen Text ein und kopiert die JSON-Antwort zurück. Keine API-Kosten.
 */
export function chatPrompt(): string {
  const schema = JSON.stringify(z.toJSONSchema(KommodeStrukturSchema));
  return `${SYSTEM_PROMPT}

Das Foto ist an diese Nachricht angehängt. Antworte ausschließlich mit einem einzigen JSON-Objekt nach diesem JSON-Schema – ohne Erklärung davor oder danach, ohne Artefakt, nur ein Codeblock:
${schema}`;
}

/** Holt das JSON-Objekt aus einer kopierten Chat-Antwort (auch mit ```json-Codeblock oder Text drumherum). */
export function jsonAusText(text: string): string {
  const block = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const kern = (block ? block[1] : text).trim();
  const start = kern.indexOf("{");
  const ende = kern.lastIndexOf("}");
  return start >= 0 && ende > start ? kern.slice(start, ende + 1) : kern;
}

/** Analyse über die Claude-App: Die Antwort wurde vom Nutzer eingefügt. */
export class AboAnalyzer implements StructureAnalyzer {
  readonly name = "Claude-App (Abo, eingefügte Antwort)";
  constructor(private readonly antwort: () => string) {}
  async analysiere(): Promise<AnalyseErgebnis> {
    const text = this.antwort().trim();
    if (!text) return { ok: false, fehler: "Bitte zuerst die Antwort aus der Claude-App einfügen." };
    return pruefeAntwort(jsonAusText(text), this.name);
  }
}
