// Oberflächen-Check: baut nicht selbst – vorher `npm run build`.
// Startet `vite preview`, prüft bei 390 px die komplette Kette (Beispiel + manuelle Eingabe),
// Exporte (Download), Einstellungen, keine Konsolenfehler, kein horizontales Scrollen.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync } from "node:fs";
const BEISPIELE = JSON.parse(readFileSync("src/beispiele/daten.json", "utf8"));

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const PORT = 4179;
const URL = `http://localhost:${PORT}/moebelstudio-konfigurator/`;
const OUT = process.env.SCREENSHOT_DIR ?? "test-results";
mkdirSync(OUT, { recursive: true });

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
const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
// Hinter einem Firmen-/Sandbox-Proxy die API über den Proxy erreichen (lokale Seite direkt)
const browser = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: "localhost,127.0.0.1" } } : {});
try {
  for (const breite of [390, 360]) {
    const ctx = await browser.newContext({ viewport: { width: breite, height: 844 }, deviceScaleFactor: Number(process.env.DSF ?? 1), acceptDownloads: true, ignoreHTTPSErrors: !!proxy, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const konsole = [];
    page.on("console", (m) => m.type() === "error" && konsole.push(m.text()));
    page.on("pageerror", (e) => konsole.push(String(e)));
    await page.goto(URL);
    await page.waitForSelector("#s1");
    pruefe(await page.locator(".beispiel").count() === 5, `[${breite}] 5 Beispiele sichtbar`);

    // Beispiel → komplette Kette
    await page.locator('.beispiel[data-id="sideboard"]').click();
    await page.waitForSelector(".brutto");
    const preis = await page.locator(".brutto").innerText();
    pruefe(/€/.test(preis), `[${breite}] Preis berechnet: ${preis}`);
    pruefe(await page.locator(".zeichnung svg").count() === 1, `[${breite}] Kontroll-Zeichnung vorhanden`);
    pruefe(await page.locator(".teil").count() > 20, `[${breite}] Teileliste als Karten`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    pruefe(overflow <= 0, `[${breite}] kein horizontales Scrollen (${overflow}px)`);
    if (breite === 390) await page.screenshot({ path: `${OUT}/390-beispiel.png`, fullPage: true });

    // Korrektur: 3 Spalten → neu gerechnet
    await page.locator('#s3 [data-aktion="spalten"][data-wert="3"]').click();
    await page.waitForFunction(() => document.querySelector("#s4-kurz")?.textContent?.startsWith("3"));
    pruefe(true, `[${breite}] Korrektur Spalten rechnet neu`);

    // Teilskizze aufklappen
    await page.locator(".skizze > summary").first().click();
    await page.waitForSelector(".skizzeninhalt svg", { timeout: 3000 }).catch(() => {});
    pruefe(await page.locator(".skizzeninhalt svg").count() >= 1, `[${breite}] Teilskizze gezeichnet`);

    // Export Download
    const [dl] = await Promise.all([page.waitForEvent("download"), page.locator('[data-aktion="export"][data-art="csv"][data-weg="laden"]').click()]);
    const pfad = await dl.path();
    const csv = (await import("node:fs")).readFileSync(pfad, "utf8");
    pruefe(dl.suggestedFilename() === "teileliste.csv" && csv.includes("K-SEITE-L;"), `[${breite}] CSV-Download (${csv.split("\n").length} Zeilen)`);
    const [dl2] = await Promise.all([page.waitForEvent("download"), page.locator('[data-aktion="export"][data-art="scad"][data-weg="laden"]').click()]);
    pruefe(dl2.suggestedFilename() === "parameter.scad.json", `[${breite}] OpenSCAD-Parameterset-Download`);

    // Manuelle Eingabe
    await page.locator('[data-aktion="modus"][data-wert="manuell"]').click();
    await page.locator('.manuell [data-aktion="spalten"][data-wert="2"]').click();
    await page.locator('#s2 [data-feld="mass"][data-name="breite"]').fill("140");
    await page.locator('#s2 [data-feld="mass"][data-name="breite"]').blur();
    await page.locator('[data-aktion="analysieren"]').click();
    await page.waitForFunction(() => document.querySelector("#s3-kurz")?.textContent?.startsWith("2 Sp."));
    pruefe(true, `[${breite}] ManualAnalyzer liefert Struktur`);

    // Claude-App (Abo): Antwort einfügen
    await page.locator('[data-aktion="modus"][data-wert="abo"]').click();
    pruefe(await page.locator('#s2 [data-aktion="prompt-kopieren"]').count() === 1, `[${breite}] Abo-Modus zeigt Prompt-Knopf`);
    const abo = { ...BEISPIELE[0].struktur, spalten: [{ breite_rel: 0.5, schubladen: [{ hoehe_rel: 0.5 }, { hoehe_rel: 0.5 }] }, { breite_rel: 0.5, schubladen: [{ hoehe_rel: 1 }] }] };
    await page.locator('#s2 [data-feld="abo-antwort"]').fill("Hier das Ergebnis:\n```json\n" + JSON.stringify(abo) + "\n```");
    await page.locator('[data-aktion="analysieren"]').click();
    await page.waitForFunction(() => document.querySelector("#s3-kurz")?.textContent?.startsWith("2 Sp."));
    pruefe(true, `[${breite}] AboAnalyzer übernimmt eingefügte Antwort`);
    await page.locator('[data-aktion="modus"][data-wert="manuell"]').click();

    // Lowboard-Vorlagen: 10 Stück, Vorlage laden, Fach-Art umschalten
    pruefe(await page.locator('#s1 [data-aktion="vorlage"]').count() === 10, `[${breite}] 10 Lowboard-Vorlagen`);
    await page.locator('#s1 [data-aktion="vorlage"][data-id="lb-mitte-offen"]').click();
    await page.waitForFunction(() => document.querySelector("#s4-kurz")?.textContent?.includes("Tür"));
    const preisVorher = await page.locator(".brutto").first().innerText();
    await page.locator('#s3 [data-aktion="fachart"][data-spalte="0"][data-fach="0"]').click();
    await page.waitForFunction(() => document.querySelector('#s3 [data-aktion="fachart"][data-spalte="0"][data-fach="0"]')?.textContent === "offen");
    const preisNachher = await page.locator(".brutto").first().innerText();
    pruefe(preisVorher !== preisNachher, `[${breite}] Fach Tür → offen rechnet neu (${preisVorher} → ${preisNachher})`);
    const ueberlauf2 = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    pruefe(ueberlauf2 <= 0, `[${breite}] Vorlagen/Fächer ohne horizontales Scrollen (${ueberlauf2}px)`);
    if (breite === 390) {
      await page.locator("#s1").screenshot({ path: `${OUT}/390-vorlagen.png` });
      await page.locator("#s3").screenshot({ path: `${OUT}/390-faecher.png` });
    }
    await page.locator('[data-aktion="modus"][data-wert="manuell"]').click();
    await page.locator('.manuell [data-aktion="spalten"][data-wert="2"]').click();
    await page.locator('#s2 [data-feld="mass"][data-name="breite"]').fill("140");
    await page.locator('#s2 [data-feld="mass"][data-name="breite"]').blur();
    await page.locator('[data-aktion="analysieren"]').click();
    await page.waitForFunction(() => document.querySelector("#s3-kurz")?.textContent?.startsWith("2 Sp."));

    // Neu laden → Stand bleibt
    await page.reload();
    await page.waitForSelector(".brutto");
    pruefe((await page.locator("#s2-kurz").innerText()).startsWith("140"), `[${breite}] Stand nach Neuladen erhalten`);

    // Einstellungen
    await page.locator('[data-aktion="einstellungen"]').first().click();
    await page.waitForSelector("#dlg-einstellungen[open]");
    if (breite === 390) await page.screenshot({ path: `${OUT}/390-einstellungen.png` });
    await page.locator("#dlg-einstellungen .dlgkopf button").click();
    // Verlauf
    await page.locator('[data-aktion="verlauf"]').click();
    pruefe(await page.locator(".verlauf li").count() >= 2, `[${breite}] Verlauf enthält Einträge`);
    await page.locator("#dlg-verlauf .dlgkopf button").click();

    // Ohne Schlüssel: Claude-Modus zeigt Hinweis
    await page.locator('[data-aktion="modus"][data-wert="claude"]').click();
    pruefe(await page.locator("#s2 .warnung").count() === 1, `[${breite}] Hinweis ohne API-Schlüssel`);
    if (breite === 390) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: `${OUT}/390-start.png` });
    }
    // Claude-Modus mit ungültigem Schlüssel: SDK lädt im Browser, Fehler wird verständlich angezeigt
    if (breite === 390) {
      await page.evaluate(() => localStorage.setItem("moebelstudio.apikey", "sk-ant-ungueltig-test"));
      await page.reload();
      await page.locator('.beispiel[data-id="klassisch"]').click();
      await page.waitForSelector(".brutto");
      await page.locator('[data-aktion="modus"][data-wert="claude"]').click();
      await page.locator('[data-aktion="analysieren"]').click();
      await page.waitForSelector("#s2 .fehler", { timeout: 60000 });
      const meldung = await page.locator("#s2 .fehler").innerText();
      pruefe(/Schlüssel ist ungültig|Keine Verbindung|Anfrage abgelehnt|API-Fehler/.test(meldung), `[${breite}] Claude-Fehlermeldung: ${meldung.split("\n")[0]}`);
      // erwartete Netzwerkfehler (401/Proxy) nicht als Konsolenfehler werten
      for (let i = konsole.length - 1; i >= 0; i--) if (/Failed to load resource|anthropic/i.test(konsole[i])) konsole.splice(i, 1);
    }
    pruefe(konsole.length === 0, `[${breite}] keine Konsolenfehler ${konsole.join(" | ")}`);
    await ctx.close();
  }
} finally {
  await browser.close();
  server.kill();
}
if (fehler.length) {
  console.error(`\n${fehler.length} Prüfung(en) fehlgeschlagen`);
  process.exit(1);
}
console.log("\nAlle Oberflächen-Prüfungen bestanden.");
