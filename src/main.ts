import "./ui/style.css";

const app = document.getElementById("app")!;
const schritte = ["Foto", "Maße und Holz", "Erkannte Struktur", "Skalierte Kommode", "Preis", "Einzelteile"];
app.innerHTML = `
<header class="kopf"><h1>Möbelstudio <span>Kommoden-Konfigurator</span></h1></header>
<main>${schritte
  .map((s, i) => `<details class="schritt" ${i === 0 ? "open" : ""}><summary><b>${i + 1}</b> ${s}</summary><p class="leer">Kommt im nächsten Meilenstein.</p></details>`)
  .join("")}</main>`;
