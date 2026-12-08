import { ergaenzeFachArten, KommodeStrukturSchema, normiere, pruefeStruktur, type KommodeStruktur } from "../core/schema";
import { SYSTEM_PROMPT, USER_TEXT } from "./prompt";
import type { AnalyseErgebnis, BildDaten, StructureAnalyzer } from "./types";

export const CLAUDE_MODELL = "claude-opus-5-5";

/**
 * Echter Aufruf der Claude-API direkt aus dem Browser (nur Eigengebrauch: der Schlüssel liegt im Gerät).
 * Für Kunden später durch einen ProxyAnalyzer ersetzen.
 */
export class ClaudeAnalyzer implements StructureAnalyzer {
  readonly name = "Claude (Bilderkennung)";
  constructor(private readonly apiKey: string) {}

  async analysiere(bild: BildDaten | null, signal?: AbortSignal): Promise<AnalyseErgebnis> {
    if (!bild) return { ok: false, fehler: "Bitte zuerst ein Foto wählen." };
    if (!this.apiKey) return { ok: false, fehler: "Kein API-Schlüssel hinterlegt (Einstellungen ⚙︎)." };
    // SDK erst bei Bedarf laden: hält den Start der Seite am Handy schlank.
    const [{ default: Anthropic }, { betaZodOutputFormat }] = await Promise.all([
      import("@anthropic-ai/sdk"),
      import("@anthropic-ai/sdk/helpers/beta/zod"),
    ]);
    const client = new Anthropic({ apiKey: this.apiKey, dangerouslyAllowBrowser: true, maxRetries: 2, timeout: 180_000 });

    let antwort;
    try {
      antwort = await client.beta.messages.create(
        {
          model: CLAUDE_MODELL,
          max_tokens: 16000,
          thinking: { type: "adaptive" },
          output_config: { effort: "medium", format: betaZodOutputFormat(KommodeStrukturSchema) },
          // Bei einer Ablehnung durch Sicherheitsklassifikatoren übernimmt serverseitig ein Ersatzmodell.
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          system: SYSTEM_PROMPT,
          messages: [
            {
              role: "user",
              content: [
                { type: "image", source: { type: "base64", media_type: bild.mediaType, data: bild.base64 } },
                { type: "text", text: USER_TEXT },
              ],
            },
          ],
        },
        { signal },
      );
    } catch (e) {
      return { ok: false, fehler: fehlermeldung(e, Anthropic) };
    }

    const roh = antwort.content
      .filter((b): b is Extract<typeof b, { type: "text" }> => b.type === "text")
      .map((b) => b.text)
      .join("");

    // stop_reason prüfen, bevor die Antwort gelesen wird
    if (antwort.stop_reason === "refusal") {
      const grund = antwort.stop_details?.explanation;
      return { ok: false, fehler: `Claude hat die Analyse abgelehnt.${grund ? ` (${grund})` : ""} Bitte ein anderes Foto versuchen oder manuell eingeben.`, roh };
    }
    if (antwort.stop_reason === "max_tokens") {
      return { ok: false, fehler: "Die Antwort wurde abgeschnitten (Längenlimit). Bitte erneut versuchen.", roh };
    }
    if (!roh.trim()) return { ok: false, fehler: "Claude hat keine Antwort geliefert.", roh };

    return pruefeAntwort(roh, `${this.name} · ${antwort.model}`);
  }
}

/** Validiert die Rohantwort trotz Structured Outputs erneut und korrigiert kleine Summenfehler. */
export function pruefeAntwort(roh: string, quelle: string): AnalyseErgebnis {
  let json: unknown;
  try {
    json = JSON.parse(roh);
  } catch {
    return { ok: false, fehler: "Die Antwort ist kein gültiges JSON.", roh };
  }
  const geprueft = KommodeStrukturSchema.safeParse(ergaenzeFachArten(json));
  if (!geprueft.success) {
    const fehler = geprueft.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    return { ok: false, fehler: `Die Antwort passt nicht zum Schema (${fehler}).`, roh };
  }
  const s: KommodeStruktur = geprueft.data;
  if (!s.ist_kommode) {
    return { ok: false, abbruch: "keine_kommode", fehler: `Das sieht nicht nach einer Kommode, einem Sideboard oder Lowboard aus: ${s.begruendung}`, roh };
  }
  const warnungen = pruefeStruktur(s);
  // Summen normieren, damit die Skalierung sauber rechnet
  const breiten = normiere(s.spalten.map((sp) => sp.breite_rel));
  const struktur: KommodeStruktur = {
    ...s,
    konfidenz: Math.min(1, Math.max(0, s.konfidenz)),
    spalten: s.spalten.slice(0, 3).map((sp, i) => {
      const h = normiere(sp.schubladen.map((d) => d.hoehe_rel));
      const faecher = sp.schubladen.length ? sp.schubladen.map((d, j) => ({ hoehe_rel: h[j], art: d.art })) : [{ hoehe_rel: 1, art: "schublade" as const }];
      return { breite_rel: breiten[i], schubladen: faecher };
    }),
  };
  if (warnungen.length) warnungen.push("Anteile wurden automatisch auf Summe 1 normiert.");
  return { ok: true, struktur, quelle, roh, warnungen };
}

type SdkKlasse = typeof import("@anthropic-ai/sdk").default;

/** Übersetzt SDK-Fehler in verständliche Meldungen (spezifischste zuerst). */
export function fehlermeldung(e: unknown, A: SdkKlasse): string {
  if (e instanceof A.APIUserAbortError) return "Analyse abgebrochen.";
  if (e instanceof A.AuthenticationError) return "Der API-Schlüssel ist ungültig. Bitte in den Einstellungen prüfen.";
  if (e instanceof A.PermissionDeniedError) return "Der Schlüssel hat keine Berechtigung für dieses Modell.";
  if (e instanceof A.RateLimitError) return "Zu viele Anfragen (Rate-Limit). Bitte kurz warten und erneut versuchen.";
  if (e instanceof A.BadRequestError) {
    const msg = e.message || "";
    if (/credit|billing|balance/i.test(msg)) return "Kein Guthaben auf dem API-Konto.";
    return `Anfrage abgelehnt: ${msg.slice(0, 200)}`;
  }
  if (e instanceof A.InternalServerError) return "Claude ist gerade überlastet oder gestört. Bitte später erneut versuchen.";
  if (e instanceof A.APIConnectionError) return "Keine Verbindung zur API. Bitte Internetverbindung prüfen.";
  if (e instanceof A.APIError) return `API-Fehler ${e.status ?? ""}: ${e.message.slice(0, 200)}`;
  if (typeof navigator !== "undefined" && !navigator.onLine) return "Kein Netz. Bitte Internetverbindung prüfen.";
  return `Unerwarteter Fehler: ${e instanceof Error ? e.message : String(e)}`;
}
