import { execSync } from "node:child_process";
import { defineConfig } from "vite";

const commit = (() => {
  try {
    return execSync("git rev-parse --short HEAD").toString().trim();
  } catch {
    return "lokal";
  }
})();
const stand = new Date().toLocaleString("de-DE", { timeZone: "Europe/Berlin", dateStyle: "short", timeStyle: "short" });

// GitHub Pages liefert die Seite unter /<repo-name>/ aus.
export default defineConfig({
  base: "/moebelstudio-konfigurator/",
  define: { __VERSION__: JSON.stringify(`${stand} · ${commit}`) },
  build: { target: "es2022", chunkSizeWarningLimit: 900 },
  test: { include: ["src/**/*.test.ts"], environment: "node" },
} as never);
