import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { KommodeParameterSchema, KommodeStrukturSchema, SCHEMA_VERSION } from "./schema";

/**
 * Hält die JSON-Schemas in docs/schema/ synchron mit den Zod-Schemas.
 * Aktualisieren: SCHEMA_SCHREIBEN=1 npm test
 */
const ziele = [
  ["docs/schema/kommode-struktur.schema.json", KommodeStrukturSchema, "KommodeStruktur"],
  ["docs/schema/kommode-parameter.schema.json", KommodeParameterSchema, "KommodeParameter"],
] as const;

describe("JSON-Schema-Export", () => {
  for (const [pfad, schema, titel] of ziele) {
    it(`${titel} ist aktuell (${pfad})`, () => {
      const json = JSON.stringify({ title: titel, $comment: `schema_version ${SCHEMA_VERSION}`, ...z.toJSONSchema(schema) }, null, 2) + "\n";
      if (process.env.SCHEMA_SCHREIBEN || !existsSync(pfad)) writeFileSync(pfad, json);
      expect(readFileSync(pfad, "utf8")).toBe(json);
    });
  }
});

describe("OpenSCAD-Platzhalter", () => {
  it("scad/kommode.scad enthält alle Parameter als Variablen", async () => {
    const { scadParameter, scale } = await import("./index");
    const beispiele = (await import("../beispiele/daten.json")).default;
    const scad = readFileSync("scad/kommode.scad", "utf8");
    const p = scadParameter(scale(beispiele[0].struktur as never, beispiele[0].masse as never));
    const fehlend = Object.keys(p).filter((k) => !new RegExp(`^${k} = `, "m").test(scad));
    expect(fehlend).toEqual([]);
  });
});
