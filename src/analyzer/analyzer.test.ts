import { describe, expect, it } from "vitest";
import beispiele from "../beispiele/daten.json";
import { KommodeStrukturSchema, scale } from "../core";
import { pruefeAntwort } from "./claude";
import { ManualAnalyzer, manuellZuStruktur, STANDARD_MANUELL, strukturZuManuell } from "./manual";

describe("Antwortprüfung (ClaudeAnalyzer)", () => {
  const gueltig = beispiele[0].struktur;
  it("akzeptiert gültige Antworten", () => {
    const e = pruefeAntwort(JSON.stringify(gueltig), "Test");
    expect(e.ok).toBe(true);
  });
  it("meldet kein JSON mit Rohantwort", () => {
    const e = pruefeAntwort("Hallo", "Test");
    expect(e.ok).toBe(false);
    if (!e.ok) expect(e.roh).toBe("Hallo");
  });
  it("meldet Schemafehler", () => {
    const e = pruefeAntwort(JSON.stringify({ ...gueltig, sockel: { typ: "stelzen" } }), "Test");
    expect(e.ok).toBe(false);
  });
  it("bricht ab, wenn keine Kommode", () => {
    const e = pruefeAntwort(JSON.stringify({ ...gueltig, ist_kommode: false, begruendung: "Ein Stuhl." }), "Test");
    expect(e).toMatchObject({ ok: false, abbruch: "keine_kommode" });
  });
  it("normiert Summen und warnt", () => {
    const s = { ...gueltig, spalten: [{ breite_rel: 2, schubladen: [{ hoehe_rel: 1 }, { hoehe_rel: 3 }] }] };
    const e = pruefeAntwort(JSON.stringify(s), "Test");
    expect(e.ok).toBe(true);
    if (e.ok) {
      expect(e.struktur.spalten[0].breite_rel).toBe(1);
      expect(e.struktur.spalten[0].schubladen.map((d) => d.hoehe_rel)).toEqual([0.25, 0.75]);
      expect(e.warnungen.length).toBeGreaterThan(0);
    }
  });
});

describe("Beispiele und ManualAnalyzer", () => {
  it("alle Beispielantworten sind schemakonform und skalierbar", () => {
    for (const b of beispiele) {
      expect(KommodeStrukturSchema.safeParse(b.struktur).success).toBe(true);
      const p = scale(b.struktur as never, b.masse as never);
      expect(p.schubladen_anzahl).toBeGreaterThan(0);
    }
  });
  it("Formular ↔ Struktur", async () => {
    const m = { ...STANDARD_MANUELL, spalten: 2, schubladen_je_spalte: [3, 2] };
    const s = manuellZuStruktur(m);
    expect(s.spalten.map((sp) => sp.schubladen.length)).toEqual([3, 2]);
    expect(strukturZuManuell(s).schubladen_je_spalte).toEqual([3, 2]);
    const e = await new ManualAnalyzer(() => m).analysiere();
    expect(e.ok).toBe(true);
  });
});

describe("AboAnalyzer (Antwort aus der Claude-App einfügen)", async () => {
  const { AboAnalyzer, chatPrompt, jsonAusText } = await import("./abo");
  const json = JSON.stringify(beispiele[1].struktur, null, 2);
  it("liest JSON aus Codeblock mit Text drumherum", async () => {
    const e = await new AboAnalyzer(() => `Hier ist die Analyse:\n\`\`\`json\n${json}\n\`\`\`\nViel Erfolg!`).analysiere();
    expect(e.ok).toBe(true);
    if (e.ok) expect(e.struktur.spalten).toHaveLength(2);
  });
  it("liest nacktes JSON", () => {
    expect(JSON.parse(jsonAusText(`  ${json} `)).ist_kommode).toBe(true);
  });
  it("meldet leere und kaputte Eingaben", async () => {
    expect((await new AboAnalyzer(() => "").analysiere()).ok).toBe(false);
    expect((await new AboAnalyzer(() => "keine Ahnung").analysiere()).ok).toBe(false);
  });
  it("Prompt enthält Schema und Anweisung", () => {
    const p = chatPrompt();
    expect(p).toContain("verhaeltnis_breite_zu_hoehe");
    expect(p).toContain("ausschließlich mit einem einzigen JSON-Objekt");
  });
});
