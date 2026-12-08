// kommode.scad – PLATZHALTER (schema_version 1.1.0)
// Alle Parameter des Möbelstudio-Konfigurators als Customizer-Variablen. Namen = KommodeParameter (docs/SCHNITTSTELLE.md).
// Geometrie: vorerst nur der Korpus als Quader (+ Deckel/Sockel als Quader). Echte Teile folgen später.
//
// Aufruf mit einem Export aus der App (Datei „parameter.scad.json“):
//   openscad -p parameter.scad.json -P kommode -o kommode.stl kommode.scad
//
// Koordinaten: x = Breite (ab linker Außenkante), y = Tiefe (0 = Vorderkante Fronten), z = Höhe (ab Standfläche). Maße in mm.
// Die Listen schublade_* und fach_* sind parallel: Index i beschreibt Fach i (Spalte für Spalte, von oben nach unten).
// fach_art[i]: "schublade", "klappe", "tuer" oder "offen"; Kastenmaße sind 0, wenn das Fach keine Schublade ist.
// Die Werte unten sind Beispielwerte (Sideboard 160 × 80 × 45 cm) und werden durch das Parameterset überschrieben.

/* [Allgemein] */
schema_version = "1.0.0";
holzart = "nussbaum"; // [kiefer, fichte, buche, eiche, esche, nussbaum, birke_multiplex]
oberflaeche = "geoelt"; // [geoelt, lackiert, gebeizt]

/* [Gesamt und Korpus] */
gesamt_breite = 1600;
gesamt_hoehe = 800;
gesamt_tiefe = 450;
korpus_breite = 1600;
korpus_hoehe = 720;
korpus_tiefe = 430;
korpus_staerke = 20;
korpus_material = "Nussbaum Leimholz";
lichte_breite = 1560;
lichte_hoehe = 680;
lichte_tiefe = 416;

/* [Deckel, Boden, Rückwand] */
deckel_aufgesetzt = false;
deckel_ueberstand_seite = 0;
deckel_ueberstand_vorn = 0;
deckel_staerke = 20;
boden_staerke = 20;
rueckwand_staerke = 4;
rueckwand_material = "Sperrholz Nussbaum furniert";
rueckwand_nut_abstand = 10;
rueckwand_nut_tiefe = 8;

/* [Sockel] */
sockel_typ = "sockelblende"; // [fuesse, sockelblende, kufen, ohne, haengend]
sockel_hoehe = 80;
sockel_rueckversatz = 30;
fuss_form = "keine"; // [konisch, gerade, metall_haarnadel, keine]
fuss_anzahl = 0;

/* [Spalten und Fronten] */
spalten_anzahl = 2;
mittelwand_anzahl = 1;
spalten_lichte_breiten = [770, 770];
spalten_x = [20, 810];
front_art = "aufliegend"; // [aufliegend, eingelegt]
front_aufgesetzt = true;
front_staerke = 20;
front_material = "Nussbaum Leimholz";
frontfuge = 3;
griff_art = "buegel"; // [knopf, buegel, griffleiste, griffmulde_gefraest, push_to_open]

/* [Fächer] */
faecher_anzahl = 6;
fach_art = ["schublade", "schublade", "schublade", "schublade", "schublade", "schublade"];
fach_fluegel = [0, 0, 0, 0, 0, 0];
schubladen_anzahl = 6;
schublade_spalte = [1, 1, 1, 2, 2, 2];
schublade_front_x = [0, 0, 0, 801.5, 801.5, 801.5];
schublade_front_y = [562, 321, 80, 562, 321, 80];
schublade_front_breite = [798.5, 798.5, 798.5, 798.5, 798.5, 798.5];
schublade_front_hoehe = [238, 238, 238, 238, 238, 238];
schublade_kasten_breite = [744, 744, 744, 744, 744, 744];
schublade_kasten_hoehe = [198, 198, 198, 198, 198, 198];
schublade_kasten_tiefe = [400, 400, 400, 400, 400, 400];
schublade_kasten_y = [577, 336, 105, 577, 336, 105];
fuehrung_laenge = 400;
fuehrung_luft_seite = 13;
zargen_staerke = 15;
zargen_material = "Nussbaum Leimholz";
schubkasten_boden_staerke = 8;
schubkasten_boden_material = "Birke-Sperrholz";
kippsicherung = false;
/* [Sicherheit] */

/* [Hidden] */
front_tiefe = front_art == "aufliegend" ? front_staerke : 0;
seiten_hoehe = deckel_aufgesetzt ? korpus_hoehe - deckel_staerke : korpus_hoehe;

// Korpus (Quader)
color("BurlyWood")
  translate([deckel_ueberstand_seite, deckel_ueberstand_vorn + front_tiefe, sockel_hoehe])
    cube([korpus_breite, korpus_tiefe, seiten_hoehe]);

// Deckel (aufgesetzt)
if (deckel_aufgesetzt)
  color("Tan") translate([0, 0, gesamt_hoehe - deckel_staerke]) cube([gesamt_breite, gesamt_tiefe, deckel_staerke]);

// Sockel (vereinfacht als Quader)
if (sockel_typ != "ohne" && sockel_typ != "haengend" && sockel_hoehe > 0)
  color("SaddleBrown")
    translate([deckel_ueberstand_seite + sockel_rueckversatz, deckel_ueberstand_vorn + front_tiefe + sockel_rueckversatz, 0])
      cube([korpus_breite - 2 * sockel_rueckversatz, korpus_tiefe - 2 * sockel_rueckversatz, sockel_hoehe]);

// Fronten (dünne Platzhalter, damit die Aufteilung sichtbar ist)
// Offene Fächer bekommen keine Front.
for (i = [0 : faecher_anzahl - 1]) if (fach_art[i] != "offen")
  color(fach_art[i] == "schublade" ? "Peru" : "Sienna")
    translate([schublade_front_x[i], front_art == "aufliegend" ? deckel_ueberstand_vorn : deckel_ueberstand_vorn + 0.5, schublade_front_y[i]])
      cube([schublade_front_breite[i], 1, schublade_front_hoehe[i]]);
