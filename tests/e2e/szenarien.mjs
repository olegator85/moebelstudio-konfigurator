// Szenario-Tests (Handy 390 px): alter gespeicherter Stand, Foto + eingefügte Claude-App-Antwort (hängendes Lowboard),
// alle 10 Lowboard-Vorlagen, Fach-Arten umschalten + Neuladen, manuelle Eingabe mit Fach-Arten, Exporte.
// Baut nicht selbst – vorher `npm run build`. Optional: FOTO=/pfad/bild.jpg für den Upload-Schritt.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const PORT = 4183;
const URL = `http://localhost:${PORT}/moebelstudio-konfigurator/`;
const OUT = process.env.SCREENSHOT_DIR ?? "test-results";
mkdirSync(OUT, { recursive: true });

/** Antwort, wie sie die Claude-App für ein hängendes Eichen-Lowboard mit 3 grifflosen Klappen liefert (Testdaten). */
const ANTWORT_LOWBOARD = {
  ist_kommode: true,
  begruendung: "Hängendes TV-Lowboard aus Eiche mit drei grifflosen Fronten, die mittlere in Baumscheiben-Optik.",
  konfidenz: 0.8,
  ansicht: "schraeg",
  verhaeltnis_breite_zu_hoehe: 6.2,
  spalten: [
    { breite_rel: 0.28, schubladen: [{ hoehe_rel: 1, art: "klappe" }] },
    { breite_rel: 0.22, schubladen: [{ hoehe_rel: 1, art: "klappe" }] },
    { breite_rel: 0.5, schubladen: [{ hoehe_rel: 1, art: "klappe" }] },
  ],
  sockel: { typ: "haengend", hoehe_rel_zur_gesamthoehe: 0, fussform: "keine" },
  deckel: { ueberstand: false, staerke_optik: "normal" },
  fronten: { art: "eingelegt", fugenbild: "schmal" },
  griffe: { art: "push_to_open" },
  holz_optik: "eiche_rustikal",
  oberflaeche: "geoelt",
  nicht_abbildbar: ["Baumscheiben-Optik der Mittelfront (wird als glatte Front gebaut)"],
};

/** Stand, wie ihn die Version vor den Lowboards (Schema 1.0) im localStorage abgelegt hat – ohne `art`. */
const ALTER_STAND = {
  einheit: "cm",
  eingabe: { breite: 2000, hoehe: 500, tiefe: 400, holzart: "eiche" },
  modus: "manuell",
  manuell: { spalten: 1, schubladen_je_spalte: [4], sockel_typ: "ohne", sockel_rel: 0.12, fussform: "keine", griff: "push_to_open", front_art: "eingelegt", fugenbild: "schmal", deckel_ueberstand: false, deckel_optik: "massiv", oberflaeche: "geoelt" },
  struktur: {
    ist_kommode: true, begruendung: "Manuell eingegeben", konfidenz: 1, ansicht: "frontal", verhaeltnis_breite_zu_hoehe: 1,
    spalten: [{ breite_rel: 1, schubladen: [{ hoehe_rel: 0.25 }, { hoehe_rel: 0.25 }, { hoehe_rel: 0.25 }, { hoehe_rel: 0.25 }] }],
    sockel: { typ: "ohne", hoehe_rel_zur_gesamthoehe: 0, fussform: "keine" },
    deckel: { ueberstand: false, staerke_optik: "massiv" }, fronten: { art: "eingelegt", fugenbild: "schmal" },
    griffe: { art: "push_to_open" }, holz_optik: "manuell", oberflaeche: "geoelt", nicht_abbildbar: [],
  },
  analyse: { quelle: "Manuelle Eingabe", warnungen: [] },
  offen: { s3: true, s4: true },
};

const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--port", String(PORT), "--strictPort"], { stdio: "pipe" });
await new Promise((res, rej) => {
  server.stdout.on("data", (d) => String(d).includes(String(PORT)) && res());
  server.on("exit", () => rej(new Error("preview beendet")));
  setTimeout(() => rej(new Error("preview startet nicht")), 20000);
});

const fehler = [];
const pruefe = (b, text) => {
  if (!b) fehler.push(text);
  console.log(`${b ? "✓" : "✗"} ${text}`);
};
const browser = await chromium.launch();
const neueSeite = async (vorbereiten) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const konsole = [];
  page.on("console", (m) => m.type() === "error" && konsole.push(m.text()));
  page.on("pageerror", (e) => konsole.push(String(e)));
  if (vorbereiten) await ctx.addInitScript(vorbereiten);
  await page.goto(URL);
  await page.waitForSelector("#s1");
  return { ctx, page, konsole };
};
const ohneUeberlauf = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const text = async (page, sel) => (await page.locator(sel).first().textContent()) ?? "";

try {
  // ---------- 1. Alter Stand (Schema 1.0) vom Handy ----------
  {
    const { ctx, page, konsole } = await neueSeite(`localStorage.setItem("moebelstudio.stand.v1", ${JSON.stringify(JSON.stringify(ALTER_STAND))})`);
    await page.waitForSelector(".brutto", { state: "attached" });
    pruefe(/Version .* · Schema 1\.1\.0/.test(await text(page, ".version")), `Alter Stand: Versionsanzeige sichtbar (${await text(page, ".version")})`);
    const chips = await page.locator('#s3 [data-aktion="fachart"]').allInnerTexts();
    pruefe(chips.length === 4 && chips.every((c) => c === "Schublade"), `Alter Stand: 4 Fächer als Schublade gelesen (${chips.join(", ")})`);
    const anp = (await page.locator("#s3-anpassung").textContent()) ?? "";
    pruefe(/2 Spalten/.test(anp) && /Mittelwand|geteilt/.test(anp), `Alter Stand: Hinweis auf automatische Teilung: „${anp.split("\n")[0]}“`);
    pruefe(konsole.length === 0, `Alter Stand: keine Konsolenfehler ${konsole.join(" | ")}`);
    await ctx.close();
  }

  // ---------- 2. Foto + Claude-App-Antwort (hängendes Lowboard) ----------
  {
    const { ctx, page, konsole } = await neueSeite();
    const foto = process.env.FOTO;
    if (foto && existsSync(foto)) {
      await page.locator('#s1 input[type=file][data-feld="datei"]').first().setInputFiles(foto);
      await page.waitForFunction(() => document.querySelector("#s1 .vorschau img"));
      pruefe(true, "Foto hochgeladen");
    }
    for (const [n, w] of [["breite", "200"], ["hoehe", "30"], ["tiefe", "40"]]) {
      await page.locator(`#s2 [data-feld="mass"][data-name="${n}"]`).fill(w);
      await page.locator(`#s2 [data-feld="mass"][data-name="${n}"]`).blur();
    }
    await page.locator('#s2 [data-feld="holzart"]').selectOption("eiche");
    await page.locator('[data-aktion="modus"][data-wert="abo"]').click();
    await page.locator('#s2 [data-feld="abo-antwort"]').fill("Gern, hier die Analyse:\n```json\n" + JSON.stringify(ANTWORT_LOWBOARD, null, 2) + "\n```\nViel Erfolg!");
    await page.locator('[data-aktion="analysieren"]').click();
    await page.waitForFunction(() => document.querySelector("#s3-kurz")?.textContent?.startsWith("3 Sp."));
    const chips = await page.locator('#s3 [data-aktion="fachart"]').allInnerTexts();
    pruefe(chips.join(",") === "Klappe,Klappe,Klappe", `Lowboard-Foto: 3 Klappen erkannt (${chips.join(", ")})`);
    pruefe(((await page.locator("#s3-anpassung").textContent()) ?? "").trim() === "", "Lowboard-Foto: keine Anpassung durch Bauregeln nötig");
    pruefe(/Nicht abbildbar: Baumscheiben/.test(await text(page, "#s3")), "Lowboard-Foto: nur Baumscheiben-Optik als nicht abbildbar");
    const daten = await text(page, "#s4 .daten");
    pruefe(/hängend/.test(daten) && !/Führungen/.test(daten), "Lowboard-Foto: hängend, keine Schubladenführungen");
    pruefe(/3 Klappen/.test(await text(page, "#s4-kurz")), `Lowboard-Foto: Kopfzeile ${await text(page, "#s4-kurz")}`);
    await page.locator("#s5 summary").click().catch(() => {});
    const s6 = await page.locator("#s6").innerText();
    pruefe(/F1-KLAPPE/.test(s6) || (await page.locator('#s6 [data-id="F1-KLAPPE"], #s6 :text("F1-KLAPPE")').count()) > 0, "Lowboard-Foto: Teileliste enthält Klappen");
    // CSV prüfen statt DOM
    await page.locator("#s6 summary").click().catch(() => {});
    const [dl] = await Promise.all([page.waitForEvent("download"), page.locator('[data-aktion="export"][data-art="csv"][data-weg="laden"]').click()]);
    const csv = readFileSync(await dl.path(), "utf8");
    for (const id of ["F1-KLAPPE", "F2-KLAPPE", "F3-KLAPPE", "B-TOPFBAND", "B-KLAPPENHALTER", "B-AUFHAENGER", "B-MONTAGESCHIENE", "B-PUSH-TUER"])
      pruefe(csv.includes(`${id};`), `Lowboard-Foto: CSV enthält ${id}`);
    pruefe(!csv.includes("B-FUEHRUNG;") && !csv.includes("B-FUESSE;") && !csv.includes("B-KIPPSICHERUNG;"), "Lowboard-Foto: keine Führungen, Füße, Kippsicherung");
    pruefe(csv.includes("Kabeldurchlass"), "Lowboard-Foto: Kabeldurchlass in der Rückwand");
    const [dl2] = await Promise.all([page.waitForEvent("download"), page.locator('[data-aktion="export"][data-art="parameter"][data-weg="laden"]').click()]);
    const param = JSON.parse(readFileSync(await dl2.path(), "utf8"));
    pruefe(param.schema_version === "1.1.0" && param.fach_art.join() === "klappe,klappe,klappe" && param.sockel_typ === "haengend", "Lowboard-Foto: parameter.json mit fach_art und hängend");
    const preis = await text(page, ".brutto");
    pruefe(/\d,\d\d\s€/.test(preis), `Lowboard-Foto: Preis ${preis}`);
    pruefe((await ohneUeberlauf(page)) <= 0, "Lowboard-Foto: kein horizontales Scrollen");
    await page.screenshot({ path: `${OUT}/szenario-lowboard.png`, fullPage: true });

    // Mittelfront zu offenem Fach machen, dann neu laden → bleibt erhalten
    await page.locator('#s3 [data-aktion="fachart"][data-spalte="1"][data-fach="0"]').click();
    await page.locator('#s3 [data-aktion="fachart"][data-spalte="1"][data-fach="0"]').click();
    await page.locator('#s3 [data-aktion="fachart"][data-spalte="1"][data-fach="0"]').click();
    await page.waitForFunction(() => document.querySelector('#s3 [data-aktion="fachart"][data-spalte="1"][data-fach="0"]')?.textContent === "Schublade");
    pruefe(true, "Fach-Art: Klappe → Tür → offen → Schublade (Kreislauf)");
    await page.locator('#s3 [data-aktion="fachart"][data-spalte="1"][data-fach="0"]').click();
    await page.locator('#s3 [data-aktion="fachart"][data-spalte="1"][data-fach="0"]').click();
    await page.locator('#s3 [data-aktion="fachart"][data-spalte="1"][data-fach="0"]').click();
    await page.waitForFunction(() => document.querySelector('#s3 [data-aktion="fachart"][data-spalte="1"][data-fach="0"]')?.textContent === "offen");
    await page.waitForTimeout(400);
    await page.reload();
    await page.waitForSelector(".brutto", { state: "attached" });
    const nach = await page.locator('#s3 [data-aktion="fachart"]').allInnerTexts();
    pruefe(nach.join(",") === "Klappe,offen,Klappe", `Fach-Arten nach Neuladen erhalten (${nach.join(", ")})`);
    pruefe(/2 Klappen.*1 offen|1 offen.*2 Klappen/.test(await text(page, "#s4-kurz")), `Kopfzeile nach Änderung: ${await text(page, "#s4-kurz")}`);
    pruefe(konsole.length === 0, `Lowboard-Foto: keine Konsolenfehler ${konsole.join(" | ")}`);
    await ctx.close();
  }

  // ---------- 3. Alle 10 Vorlagen ----------
  {
    const { ctx, page, konsole } = await neueSeite();
    const ids = await page.locator('#s1 [data-aktion="vorlage"]').evaluateAll((l) => l.map((b) => b.dataset.id));
    pruefe(ids.length === 10, "10 Vorlagen vorhanden");
    const preise = new Set();
    for (const id of ids) {
      await page.locator(`#s1 [data-aktion="vorlage"][data-id="${id}"]`).click();
      await page.waitForFunction((x) => document.querySelector("#s1-kurz")?.textContent?.startsWith("Vorlage"), id);
      const preis = await text(page, ".brutto");
      preise.add(preis);
      const anp = ((await page.locator("#s3-anpassung").textContent()) ?? "").trim();
      const zeichnung = await page.locator("#s4 .zeichnung svg rect").count();
      pruefe(/\d,\d\d\s€/.test(preis) && anp === "" && zeichnung > 3, `Vorlage ${id}: ${preis}${anp ? ` – ANGEPASST: ${anp}` : ""}`);
    }
    pruefe(preise.size === 10, "jede Vorlage hat einen eigenen Preis");
    pruefe((await ohneUeberlauf(page)) <= 0, "Vorlagen: kein horizontales Scrollen");
    pruefe(konsole.length === 0, `Vorlagen: keine Konsolenfehler ${konsole.join(" | ")}`);
    await ctx.close();
  }

  // ---------- 4. Manuelle Eingabe mit Fach-Arten ----------
  {
    const { ctx, page, konsole } = await neueSeite();
    await page.locator('[data-aktion="modus"][data-wert="manuell"]').click();
    await page.locator('.manuell [data-aktion="spalten"][data-wert="3"]').click();
    for (let i = 0; i < 3; i++) {
      while ((await page.locator(`.manuell [data-aktion="fachart"][data-spalte="${i}"]`).count()) > 1)
        await page.locator(`.manuell [data-aktion="schubladen"][data-spalte="${i}"][data-delta="-1"]`).click();
    }
    await page.locator('.manuell [data-aktion="fachart"][data-spalte="0"][data-fach="0"]').click(); // Klappe
    await page.locator('.manuell [data-aktion="fachart"][data-spalte="2"][data-fach="0"]').click();
    await page.locator('.manuell [data-aktion="fachart"][data-spalte="2"][data-fach="0"]').click(); // Tür
    await page.locator('.manuell select[data-name="sockel_typ"]').selectOption("haengend");
    await page.locator('[data-aktion="analysieren"]').click();
    await page.waitForFunction(() => document.querySelector("#s3-kurz")?.textContent?.startsWith("3 Sp."));
    const chips = await page.locator('#s3 [data-aktion="fachart"]').allInnerTexts();
    pruefe(chips.join(",") === "Klappe,Schublade,Tür", `Manuell: Fach-Arten übernommen (${chips.join(", ")})`);
    pruefe(/hängend/.test(await text(page, "#s4 .daten")), "Manuell: hängend übernommen");
    pruefe(konsole.length === 0, `Manuell: keine Konsolenfehler ${konsole.join(" | ")}`);
    await ctx.close();
  }
} finally {
  await browser.close();
  server.kill();
}
if (fehler.length) {
  console.error(`\n${fehler.length} Szenario-Prüfung(en) fehlgeschlagen`);
  process.exit(1);
}
console.log("\nAlle Szenarien bestanden.");
