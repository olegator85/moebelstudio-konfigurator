export interface ExportDatei {
  name: string;
  text: string;
  mime: string;
}

/** Download per Blob-Link (funktioniert in mobilen Browsern), Teilen-Dialog oder Zwischenablage. */
export async function teilen(d: ExportDatei, weg: "laden" | "teilen" | "kopieren"): Promise<string> {
  if (weg === "kopieren") {
    try {
      await navigator.clipboard.writeText(d.text);
      return `${d.name} kopiert`;
    } catch {
      return "Kopieren nicht erlaubt – bitte „Laden“ nutzen.";
    }
  }
  const blob = new Blob([d.text], { type: d.mime });
  if (weg === "teilen") {
    const datei = new File([blob], d.name, { type: d.mime });
    if (navigator.canShare?.({ files: [datei] })) {
      try {
        await navigator.share({ files: [datei], title: d.name });
        return `${d.name} geteilt`;
      } catch (e) {
        if ((e as Error).name === "AbortError") return "Teilen abgebrochen";
      }
    } else if (navigator.share) {
      try {
        await navigator.share({ title: d.name, text: d.text });
        return `${d.name} geteilt`;
      } catch (e) {
        if ((e as Error).name === "AbortError") return "Teilen abgebrochen";
      }
    }
    // Fallback: herunterladen
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = d.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return `${d.name} wird heruntergeladen`;
}
