import { korpusMaterial, mitStandard, type Regeln } from "./regeln";
import {
  FACHART_NAMEN,
  fachArtenFuer,
  normiere,
  type FachArt,
  SCHEMA_VERSION,
  type Eingabe,
  type Fussform,
  type KommodeParameter,
  type KommodeStruktur,
  type RegelEintrag,
  type SockelTyp,
} from "./schema";

interface SpaltenEntwurf {
  breite_rel: number;
  hoehen_rel: number[];
  arten: FachArt[];
}

const r1 = (v: number) => Math.round(v * 10) / 10;

/**
 * Rechnet die relative Struktur auf die Wunschmaße um und wendet die Konstruktionsregeln an.
 * Koordinaten im Ergebnis: x ab linker Außenkante (Gesamtbreite), y ab Standfläche.
 */
export function scale(struktur: KommodeStruktur, eingabe: Eingabe, regelnTeil?: Partial<Regeln>): KommodeParameter {
  const regeln = mitStandard(regelnTeil);
  const protokoll: RegelEintrag[] = [];
  const hinweise: string[] = [];
  const log = (regel: string, aenderung: string, grund: string) => protokoll.push({ regel, aenderung, grund });

  // 1. Gesamtmaße begrenzen
  const begrenze = (name: string, wert: number, min: number, max: number) => {
    const w = Math.round(Number.isFinite(wert) ? wert : min);
    const b = Math.min(max, Math.max(min, w));
    if (b !== w) {
      log("Erlaubte Gesamtmaße", `${name} ${w} → ${b} mm`, `Zulässig sind ${min}–${max} mm.`);
      hinweise.push(`${name} wurde auf ${b} mm begrenzt (zulässig ${min}–${max} mm).`);
    }
    return b;
  };
  const B = begrenze("Breite", eingabe.breite, regeln.min_breite, regeln.max_breite);
  const H = begrenze("Höhe", eingabe.hoehe, regeln.min_hoehe, regeln.max_hoehe);
  const T = begrenze("Tiefe", eingabe.tiefe, regeln.min_tiefe, regeln.max_tiefe);

  const st = regeln.staerken[eingabe.holzart];
  const t = st.korpus;
  const material = korpusMaterial(eingabe.holzart);
  const aend = eingabe.aenderungen ?? {};

  // 2. Spalten-/Schubladenentwurf aus Struktur + Nutzeränderungen
  let spalten: SpaltenEntwurf[] = (struktur.spalten.length ? struktur.spalten : [{ breite_rel: 1, schubladen: [] }]).map(
    (s) => ({
      breite_rel: s.breite_rel,
      hoehen_rel: s.schubladen.length ? s.schubladen.map((d) => d.hoehe_rel) : [1, 1, 1, 1],
      arten: s.schubladen.length ? s.schubladen.map((d) => d.art ?? "schublade") : fachArtenFuer([], 4),
    }),
  );
  if (aend.spalten && aend.spalten !== spalten.length) {
    const n = aend.spalten;
    const vorlage = spalten;
    spalten = Array.from({ length: n }, (_, i) => ({
      breite_rel: 1 / n,
      hoehen_rel: [...(vorlage[i] ?? vorlage[vorlage.length - 1]).hoehen_rel],
      arten: [...(vorlage[i] ?? vorlage[vorlage.length - 1]).arten],
    }));
    log("Nutzeränderung", `Spaltenzahl ${vorlage.length} → ${n}`, "Vom Nutzer geändert; Spalten gleich breit.");
  }
  if (spalten.length > regeln.max_spalten) {
    log("Maximal Spalten", `${spalten.length} → ${regeln.max_spalten} Spalten`, `Höchstens ${regeln.max_spalten} Spalten.`);
    spalten = spalten.slice(0, regeln.max_spalten);
  }
  if (aend.schubladen_je_spalte) {
    aend.schubladen_je_spalte.forEach((k, i) => {
      const sp = spalten[i];
      if (sp && k > 0 && k !== sp.hoehen_rel.length) {
        log("Nutzeränderung", `Spalte ${i + 1}: ${sp.hoehen_rel.length} → ${k} Fächer`, "Vom Nutzer geändert; gleiche Höhen.");
        sp.hoehen_rel = Array(k).fill(1);
        sp.arten = fachArtenFuer(sp.arten, k);
      }
    });
  }
  if (aend.fach_arten) {
    aend.fach_arten.forEach((arten, i) => {
      const sp = spalten[i];
      if (sp && arten.length === sp.hoehen_rel.length && arten.some((a, j) => a !== sp.arten[j])) {
        log("Nutzeränderung", `Spalte ${i + 1}: Fächer ${arten.map((a) => FACHART_NAMEN[a]).join(" / ")}`, "Vom Nutzer geändert.");
        sp.arten = [...arten];
      }
    });
  }
  const hatSchubladen = (sp: SpaltenEntwurf) => sp.arten.includes("schublade");

  // 3. Sockel
  const sockelTyp: SockelTyp = aend.sockel_typ ?? struktur.sockel.typ;
  if (aend.sockel_typ && aend.sockel_typ !== struktur.sockel.typ)
    log("Nutzeränderung", `Sockel ${struktur.sockel.typ} → ${aend.sockel_typ}`, "Vom Nutzer geändert.");
  let sockelH = 0;
  if (sockelTyp === "haengend") {
    log("Hängende Montage", "ohne Sockel/Füße", "Wandmontage mit Schrankaufhängern und Montageschiene.");
    if (H > regeln.haengend_max_hoehe || B > regeln.haengend_max_breite)
      hinweise.push(`Hängend über ${regeln.haengend_max_hoehe} mm Höhe bzw. ${regeln.haengend_max_breite} mm Breite: Wandaufbau und Tragkraft der Aufhänger prüfen.`);
    hinweise.push("Hängende Montage nur an tragfähiger Wand (Beton, Vollziegel); Montageschiene über die ganze Breite.");
  } else if (sockelTyp !== "ohne") {
    let rel = struktur.sockel.typ === "ohne" || !(struktur.sockel.hoehe_rel_zur_gesamthoehe > 0) ? 0 : struktur.sockel.hoehe_rel_zur_gesamthoehe;
    if (rel <= 0) {
      rel = regeln.sockel_standard_rel;
      log("Sockelhöhe", `Anteil ${rel} angenommen`, "Kein Sockelanteil erkannt.");
    }
    const roh = Math.round(rel * H);
    sockelH = Math.min(regeln.sockel_max_hoehe, Math.max(regeln.sockel_min_hoehe, roh));
    if (sockelH !== roh)
      log("Sockelhöhe begrenzt", `${roh} → ${sockelH} mm`, `Sockel/Füße ${regeln.sockel_min_hoehe}–${regeln.sockel_max_hoehe} mm.`);
  }
  let fussForm: Fussform = sockelTyp === "fuesse" ? struktur.sockel.fussform : "keine";
  if (sockelTyp === "fuesse" && fussForm === "keine") {
    fussForm = "konisch";
    log("Fußform", "keine → konisch", "Sockeltyp Füße braucht eine Fußform.");
  }
  const fussAnzahl = sockelTyp === "fuesse" ? (B >= regeln.sechs_fuesse_ab_breite ? 6 : 4) : 0;
  if (sockelTyp === "fuesse" && fussAnzahl === 6)
    log("Fußanzahl", "6 Füße", `Breite ≥ ${regeln.sechs_fuesse_ab_breite} mm: Mittelfüße gegen Durchbiegen.`);
  if (sockelTyp === "sockelblende" && sockelH > 150) {
    log("Sockelblende", `${sockelH} → 150 mm`, "Sockelblende höher als 150 mm wirkt unproportioniert, Annahme.");
    sockelH = 150;
  }

  // 4. Deckel, Korpus
  const aufgesetzt = struktur.deckel.ueberstand;
  const ue = aufgesetzt ? regeln.deckel_ueberstand : 0;
  const deckelStaerke = struktur.deckel.staerke_optik === "massiv" ? st.deckel_massiv : t;
  if (struktur.deckel.staerke_optik === "massiv")
    log("Deckelstärke", `${deckelStaerke} mm`, "Optik „massiv“ → stärkerer Deckel.");
  const frontArt = struktur.fronten.art;
  const frontStaerke = t;
  const korpusBreite = B - 2 * ue;
  const korpusTiefe = T - ue - (frontArt === "aufliegend" ? frontStaerke : 0);
  const korpusHoehe = H - sockelH;
  const seitenHoehe = aufgesetzt ? korpusHoehe - deckelStaerke : korpusHoehe;
  const lichteBreite = korpusBreite - 2 * t;
  const lichteHoehe = seitenHoehe - t - (aufgesetzt ? 0 : deckelStaerke);
  const lichteTiefe =
    korpusTiefe - regeln.rueckwand_nut_abstand - st.rueckwand - (frontArt === "eingelegt" ? frontStaerke : 0);

  // 5. Spaltenbreiten, ggf. Mittelwand ergänzen
  const fuge = struktur.fronten.fugenbild === "breit" ? regeln.frontfuge_breit : regeln.frontfuge;
  const breitenBerechnen = () => {
    const verfuegbar = lichteBreite - (spalten.length - 1) * t;
    const rel = normiere(spalten.map((s) => s.breite_rel));
    const b = rel.map((r) => Math.floor(r * verfuegbar));
    b[b.length - 1] += verfuegbar - b.reduce((a, c) => a + c, 0);
    return b;
  };
  let breiten = breitenBerechnen();
  for (;;) {
    if (spalten.length < 2) break;
    const schmal = breiten.reduce((m, w, i) => (w < breiten[m] ? i : m), 0);
    if (breiten[schmal] >= regeln.min_spalten_breite) break;
    const nachbar = schmal === 0 ? 1 : schmal === spalten.length - 1 ? schmal - 1 : breiten[schmal - 1] <= breiten[schmal + 1] ? schmal - 1 : schmal + 1;
    const [a, b] = [Math.min(schmal, nachbar), Math.max(schmal, nachbar)];
    const bleibt = breiten[a] >= breiten[b] ? spalten[a] : spalten[b];
    log(
      "Spalten-Mindestbreite",
      `Spalte ${schmal + 1} mit Spalte ${nachbar + 1} zusammengelegt (${spalten.length} → ${spalten.length - 1})`,
      `Lichte Breite ${Math.round(breiten[schmal])} mm < ${regeln.min_spalten_breite} mm.`,
    );
    spalten.splice(a, 2, { ...bleibt, breite_rel: spalten[a].breite_rel + spalten[b].breite_rel });
    breiten = breitenBerechnen();
  }
  for (;;) {
    const zuBreit = breiten.findIndex((w, i) => hatSchubladen(spalten[i]) && w - 2 * regeln.fuehrung_luft_seite > regeln.max_schubkasten_breite);
    if (zuBreit < 0) break;
    if (spalten.length >= regeln.max_spalten) {
      hinweise.push(
        `Schubkasten in Spalte ${zuBreit + 1} ist breiter als ${regeln.max_schubkasten_breite} mm – Führung mit hoher Tragkraft wählen.`,
      );
      break;
    }
    const sp = spalten[zuBreit];
    spalten.splice(zuBreit, 1, { ...sp, breite_rel: sp.breite_rel / 2 }, { breite_rel: sp.breite_rel / 2, hoehen_rel: [...sp.hoehen_rel], arten: [...sp.arten] });
    log(
      "Mittelwand automatisch",
      `Spalte ${zuBreit + 1} geteilt → ${spalten.length} Spalten`,
      `Schubkasten wäre breiter als ${regeln.max_schubkasten_breite} mm.`,
    );
    breiten = breitenBerechnen();
  }
  const n = spalten.length;
  const spaltenX: number[] = [];
  {
    let x = ue + t;
    for (const w of breiten) {
      spaltenX.push(x);
      x += w + t;
    }
  }

  // 6. Führung
  const passend = regeln.fuehrung_laengen.filter((l) => l <= lichteTiefe - regeln.fuehrung_abstand_hinten);
  const fuehrung = passend.length ? Math.max(...passend) : Math.min(...regeln.fuehrung_laengen);
  if (!passend.length) hinweise.push(`Lichte Tiefe ${r1(lichteTiefe)} mm zu gering für die kürzeste Führung (${fuehrung} mm).`);
  log("Führungslänge", `${fuehrung} mm`, `Größte Standardlänge ≤ lichte Tiefe ${r1(lichteTiefe)} − ${regeln.fuehrung_abstand_hinten} mm.`);

  // 7. Fronten je Spalte
  const out = {
    art: [] as FachArt[],
    fluegel: [] as number[],
    spalte: [] as number[],
    fx: [] as number[],
    fy: [] as number[],
    fb: [] as number[],
    fh: [] as number[],
    kb: [] as number[],
    kh: [] as number[],
    kt: [] as number[],
    ky: [] as number[],
  };
  const korpusUnten = sockelH; // Unterkante Boden
  const innenUnten = sockelH + t; // Oberkante Boden
  const innenOben = innenUnten + lichteHoehe;

  spalten.forEach((sp, i) => {
    // horizontale Lage der Front
    let fx: number;
    let fb: number;
    if (frontArt === "aufliegend") {
      const links = i === 0 ? ue : spaltenX[i] - t / 2;
      const rechts = i === n - 1 ? ue + korpusBreite : spaltenX[i] + breiten[i] + t / 2;
      fx = links + (i === 0 ? 0 : fuge / 2);
      fb = rechts - links - (i === 0 ? 0 : fuge / 2) - (i === n - 1 ? 0 : fuge / 2);
    } else {
      fx = spaltenX[i] + fuge;
      fb = breiten[i] - 2 * fuge;
    }
    // vertikale Zone
    let zoneOben: number;
    let zoneUnten: number;
    let anzahlFugen: (k: number) => number;
    if (frontArt === "aufliegend") {
      zoneUnten = korpusUnten;
      zoneOben = aufgesetzt ? sockelH + seitenHoehe - fuge : sockelH + korpusHoehe;
      anzahlFugen = (k) => k - 1;
    } else {
      zoneUnten = innenUnten;
      zoneOben = innenOben;
      anzahlFugen = (k) => k + 1;
    }
    const zone = zoneOben - zoneUnten;

    /** Eingelegte Fronten: zwischen Fächern, die nicht beide Schubladen sind, liegt ein sichtbarer Zwischenboden (t + Fuge). */
    const zusatz = (a: FachArt[]) =>
      a.slice(1).map((x, j) => (frontArt === "eingelegt" && !(x === "schublade" && a[j] === "schublade") ? t + fuge : 0));
    let rel = normiere(sp.hoehen_rel);
    let arten = [...sp.arten];
    const minH = (a: FachArt) => (a === "schublade" ? regeln.front_min_hoehe : regeln.fach_min_hoehe);
    const maxH = (a: FachArt) =>
      a === "schublade" ? regeln.front_max_hoehe : a === "klappe" ? regeln.klappe_max_hoehe : Infinity;
    let hoehen: number[] = [];
    let rest = 0;
    for (let iter = 0; iter < 50; iter++) {
      const summe = zone - anzahlFugen(rel.length) * fuge - zusatz(arten).reduce((a, b) => a + b, 0);
      hoehen = rel.map((r) => Math.floor(r * summe));
      const roh = rel.map((r) => r * summe);
      rest = Math.round((summe - hoehen.reduce((a, b) => a + b, 0)) * 10) / 10;
      hoehen[hoehen.length - 1] = r1(hoehen[hoehen.length - 1] + rest);
      const zuKlein = hoehen.findIndex((h, j) => h < minH(arten[j]));
      const zuGross = hoehen.findIndex((h, j) => h > maxH(arten[j]));
      if (zuKlein >= 0 && rel.length > 1) {
        // mit dem kleineren Nachbarn zusammenlegen
        const j = zuKlein;
        const nachbar =
          j === 0 ? 1 : j === rel.length - 1 ? j - 1 : hoehen[j - 1] <= hoehen[j + 1] ? j - 1 : j + 1;
        const a = Math.min(j, nachbar);
        const neu = [...rel];
        neu.splice(a, 2, rel[a] + rel[a + 1]);
        const art = rel[a] >= rel[a + 1] ? arten[a] : arten[a + 1];
        log(
          "Front-Mindesthöhe",
          `Spalte ${i + 1}: Fächer ${a + 1}+${a + 2} zusammengelegt (${rel.length} → ${neu.length})`,
          `Front ${Math.round(roh[j])} mm < ${minH(arten[j])} mm.`,
        );
        rel = neu;
        arten.splice(a, 2, art);
        continue;
      }
      if (zuKlein >= 0) {
        hinweise.push(`Spalte ${i + 1}: Fronthöhe ${hoehen[zuKlein]} mm unter Mindesthöhe – Möbel ist zu niedrig.`);
      }
      if (zuGross >= 0) {
        const j = zuGross;
        const neu = [...rel];
        neu.splice(j, 1, rel[j] / 2, rel[j] / 2);
        log(
          "Front-Höchsthöhe",
          `Spalte ${i + 1}: ${FACHART_NAMEN[arten[j]]} ${j + 1} geteilt (${rel.length} → ${neu.length})`,
          `Front ${Math.round(roh[j])} mm > ${maxH(arten[j])} mm.`,
        );
        rel = neu;
        arten.splice(j, 1, arten[j], arten[j]);
        continue;
      }
      break;
    }
    if (rest !== 0) log("Raster", `Spalte ${i + 1}: ${rest} mm Rundungsdifferenz ins unterste Fach`, "Fronthöhen auf ganze mm.");

    // Fronten von oben nach unten
    let oben = frontArt === "aufliegend" ? zoneOben : zoneOben - fuge;
    const luecke = zusatz(arten);
    hoehen.forEach((h, j) => {
      const fy = r1(oben - h);
      const frontOben = oben;
      oben = fy - fuge - (luecke[j] ?? 0);
      const art = arten[j];
      out.art.push(art);
      out.fluegel.push(art === "tuer" ? (fb >= regeln.tuer_zweifluegelig_ab ? 2 : 1) : 0);
      if (art !== "schublade") {
        out.spalte.push(i + 1);
        out.fx.push(r1(fx));
        out.fy.push(fy);
        out.fb.push(r1(fb));
        out.fh.push(h);
        out.kb.push(0);
        out.kh.push(0);
        out.kt.push(0);
        out.ky.push(0);
        return;
      }
      // Schubkasten
      const kastenY = Math.max(fy + regeln.kasten_abstand_unten, innenUnten + 5);
      const obenMax = Math.min(frontOben - 10, innenOben - 5);
      let kh = Math.max(regeln.kasten_min_hoehe, h - regeln.kasten_hoehe_abzug);
      if (kastenY + kh > obenMax) kh = Math.floor(obenMax - kastenY);
      if (kh < regeln.kasten_min_hoehe)
        hinweise.push(`Spalte ${i + 1}, Schublade ${j + 1}: Kastenhöhe ${kh} mm < ${regeln.kasten_min_hoehe} mm.`);
      out.spalte.push(i + 1);
      out.fx.push(r1(fx));
      out.fy.push(fy);
      out.fb.push(r1(fb));
      out.fh.push(h);
      out.kb.push(breiten[i] - 2 * regeln.fuehrung_luft_seite);
      out.kh.push(kh);
      out.kt.push(fuehrung);
      out.ky.push(r1(kastenY));
    });
  });
  log(
    "Schubkastenhöhe",
    `Zarge = Fronthöhe − ${regeln.kasten_hoehe_abzug} mm (min. ${regeln.kasten_min_hoehe} mm)`,
    "Standardregel.",
  );

  // 8. Sicherheit, Hinweise
  const kippsicherung = H > regeln.kippsicherung_ab_hoehe && sockelTyp !== "haengend";
  if (out.art.some((a) => a === "tuer"))
    log("Türen", `zweiflügelig ab ${regeln.tuer_zweifluegelig_ab} mm Frontbreite`, "Standardregel.");
  if (out.art.some((a) => a !== "schublade"))
    hinweise.push("Hinter Klappen, Türen und offenen Fächern: Kabeldurchlass in der Rückwand vorgesehen (z. B. für TV/Receiver).");
  if (kippsicherung) hinweise.push("Höhe über 900 mm: Wandbefestigung (Kippsicherung) beilegen und montieren.");
  if (sockelTyp === "fuesse" && fussForm === "metall_haarnadel" && sockelH < 100)
    hinweise.push("Haarnadelfüße sind meist ab 100 mm Höhe erhältlich.");
  for (const d of struktur.nicht_abbildbar) hinweise.push(`Nicht abbildbar: ${d}`);
  const griffArt = aend.griff_art ?? struktur.griffe.art;
  if (aend.griff_art && aend.griff_art !== struktur.griffe.art)
    log("Nutzeränderung", `Griffe ${struktur.griffe.art} → ${aend.griff_art}`, "Vom Nutzer geändert.");

  return {
    schema_version: SCHEMA_VERSION,
    holzart: eingabe.holzart,
    oberflaeche: eingabe.oberflaeche ?? struktur.oberflaeche,
    gesamt_breite: B,
    gesamt_hoehe: H,
    gesamt_tiefe: T,
    korpus_breite: korpusBreite,
    korpus_hoehe: korpusHoehe,
    korpus_tiefe: korpusTiefe,
    korpus_staerke: t,
    korpus_material: material,
    lichte_breite: lichteBreite,
    lichte_hoehe: lichteHoehe,
    lichte_tiefe: lichteTiefe,
    deckel_aufgesetzt: aufgesetzt,
    deckel_ueberstand_seite: ue,
    deckel_ueberstand_vorn: ue,
    deckel_staerke: deckelStaerke,
    boden_staerke: t,
    rueckwand_staerke: st.rueckwand,
    rueckwand_material: st.rueckwand_material,
    rueckwand_nut_abstand: regeln.rueckwand_nut_abstand,
    rueckwand_nut_tiefe: regeln.rueckwand_nut_tiefe,
    sockel_typ: sockelTyp,
    sockel_hoehe: sockelH,
    sockel_rueckversatz: sockelTyp === "sockelblende" || sockelTyp === "kufen" ? regeln.sockel_rueckversatz : 0,
    fuss_form: fussForm,
    fuss_anzahl: fussAnzahl,
    spalten_anzahl: n,
    mittelwand_anzahl: n - 1,
    spalten_lichte_breiten: breiten,
    spalten_x: spaltenX,
    front_art: frontArt,
    front_aufgesetzt: regeln.front_aufgesetzt,
    front_staerke: frontStaerke,
    front_material: material,
    frontfuge: fuge,
    griff_art: griffArt,
    faecher_anzahl: out.spalte.length,
    fach_art: out.art,
    fach_fluegel: out.fluegel,
    schubladen_anzahl: out.art.filter((a) => a === "schublade").length,
    schublade_spalte: out.spalte,
    schublade_front_x: out.fx,
    schublade_front_y: out.fy,
    schublade_front_breite: out.fb,
    schublade_front_hoehe: out.fh,
    schublade_kasten_breite: out.kb,
    schublade_kasten_hoehe: out.kh,
    schublade_kasten_tiefe: out.kt,
    schublade_kasten_y: out.ky,
    fuehrung_laenge: fuehrung,
    fuehrung_luft_seite: regeln.fuehrung_luft_seite,
    zargen_staerke: st.zarge,
    zargen_material: st.zarge_material === "gleich" ? material : st.zarge_material,
    schubkasten_boden_staerke: st.schubkasten_boden,
    schubkasten_boden_material: st.schubkasten_boden_material,
    kippsicherung,
    hinweise,
    regelprotokoll: protokoll,
  };
}
