import { defineConfig } from "vite";

// GitHub Pages liefert die Seite unter /<repo-name>/ aus.
export default defineConfig({
  base: "/moebelstudio-konfigurator/",
  build: { target: "es2022", chunkSizeWarningLimit: 900 },
  test: { include: ["src/**/*.test.ts"], environment: "node" },
} as never);
