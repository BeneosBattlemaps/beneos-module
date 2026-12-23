/**
 * stream-leinwand.test.mjs
 *
 * Gegenprobe zur Leinwandadresse, stre-T-102. Laeuft ohne Foundry und ohne
 * Browser:
 *
 *   node scripts/stream/stream-leinwand.test.mjs
 *
 * Rueckgabewert 0 heisst alle Faelle gruen, 1 mindestens einer rot, 2 nicht
 * pruefbar.
 *
 * WARUM DIESER PRUEFSATZ. Auf der Platte steht seit T-102 die schluesselfreie
 * Form `beneos://...`, auch in Kacheln, Szenen, Klaengen und Akteuren. Die
 * Leinwand, die Audioschicht und die Verzeichnislisten koennen damit nichts
 * anfangen: gemessen am 15.11.2026 laedt `<img src="beneos://...">` nicht, und
 * `foundry.audio.Sound` holt es nicht. Deshalb setzt das Modul beim Vorbereiten
 * eines Dokuments den Schluessel von heute ein, und zwar NUR in den
 * vorbereiteten Feldern. Was gespeichert und exportiert wird, ist `_source`,
 * und dort bleibt der Schluessel draussen.
 *
 * DIE ZWEI AUSSAGEN, DIE ALLES TRAGEN:
 *
 * - Zwei Werte: eine schluesselfreie Adresse WIRD zur Toradresse von heute,
 *   eine alte Toradresse mit Schluessel BLEIBT zeichengleich stehen.
 * - `_source` bleibt unberuehrt. Ein Umschreiben, das in `_source` schreibt,
 *   wuerde den Schluessel beim naechsten Speichern in die Welt tragen.
 *
 * DIE ZAHL DER AUSSAGEN STEHT AM ENDE und wird von Hand nachgezogen, aus
 * demselben Grund wie in `stream-platzhalter.test.mjs`.
 */
import {
  assetUrl,
  platzhalterAdresse,
  leinwandAdresse,
  schluesselfreiAdresse,
  schluesselStellen,
  zerlegeAdresse,
  SETTING,
} from "./stream-settings.mjs"
import { LEINWAND_FELDER, leinwandFelder, installStreamLeinwand, heilRechner, zeichenNachziehen } from "./stream-leinwand.mjs"
import { MODULE_ID } from "./stream-settings.mjs"
import { maskiere } from "./stream-tormaske.mjs"

const GATE = "https://gate2.beneos.stream"
const SCHLUESSEL = "pk_pruefsatz_geheim"

/*
 * Der Schalter ist umlegbar, damit der Satz "ohne Streaming bleibt alles
 * stehen" gegen dieselbe Attrappe laeuft und nicht gegen eine zweite.
 */
let modus = true
let schluessel = SCHLUESSEL
globalThis.game = {
  settings: {
    get(_modul, name) {
      if (name === SETTING.key) return schluessel
      if (name === SETTING.base) return GATE
      if (name === SETTING.mode) return modus
      return ""
    },
  },
  i18n: { localize: (s) => s, format: (s) => s },
}

let rot = 0
let gruen = 0
let aussagen = 0

function gleich(name, ist, soll) {
  aussagen++
  const ok = JSON.stringify(ist) === JSON.stringify(soll)
  if (ok) { gruen++; console.log(`  ok   ${name}`) }
  else {
    rot++
    console.log(`  ROT  ${name}\n       soll ${JSON.stringify(soll)}`
      + `\n       ist  ${JSON.stringify(ist)}`)
  }
}

// Herkunft vor dem Messen, siehe stream-platzhalter.test.mjs.
for (const [name, f] of Object.entries({
  assetUrl, platzhalterAdresse, leinwandAdresse, leinwandFelder, schluesselfreiAdresse,
})) {
  if (typeof f !== "function") {
    console.log(`NICHT PRUEFBAR: "${name}" ist keine Funktion, sondern `
      + `${typeof f}. Der Lauf misst nichts und bricht ab.`)
    process.exit(2)
  }
}
if (!LEINWAND_FELDER || typeof LEINWAND_FELDER !== "object") {
  console.log("NICHT PRUEFBAR: LEINWAND_FELDER fehlt.")
  process.exit(2)
}

const PROBEN = {
  karte: { release: "beneos_bm_0113", variant: "4k", pfad: "karte.webp" },
  kreatur: {
    release: "beneos_ct_000-barovian_direwolf",
    variant: "",
    pfad: "000-barovian_direwolf-1-journal.webp",
  },
  beute: {
    release: "beneos_lt_000-sunblade",
    variant: "",
    pfad: "000-sunblade-front.webp",
  },
  geteilt: {
    release: "shared",
    variant: "b".repeat(64),
    pfad: "foundry_bm_ui.webp",
    traeger: { release: "beneos_bm_0113", variant: "4k" },
  },
  unterpfad: { release: "beneos_bm_0113", variant: "4k", pfad: "tief/mit raum.webm" },
}

const ohneVon = (p) => platzhalterAdresse(p.release, p.variant, p.pfad, p.traeger)
const mitVon = (p) => assetUrl(p.release, p.variant, p.pfad, p.traeger)

console.log("Zwei Werte: schluesselfrei wird zur Toradresse, mit Schluessel bleibt")
{
  for (const [raum, p] of Object.entries(PROBEN)) {
    const ohne = ohneVon(p)
    const mit = mitVon(p)
    gleich(`"${raum}": die schluesselfreie Form wird zur Toradresse von heute`,
      leinwandAdresse(ohne), mit)
    gleich(`"${raum}": die alte Toradresse bleibt zeichengleich`,
      leinwandAdresse(mit), mit)
  }
  // Gegenprobe: das Ergebnis traegt den Schluessel wirklich, sonst waere der
  // erste Satz auch mit einer leeren Attrappe gruen.
  gleich("das Ergebnis traegt den Schluessel",
    leinwandAdresse(ohneVon(PROBEN.karte)).includes(`/${SCHLUESSEL}/`), true)
}

console.log("Die Anfrage des zweiten Versuchs faellt weg")
{
  /*
   * GEMESSEN AM 15.11.2026 (P0a): PIXI ruft beim zweiten Versuch dieselbe
   * Adresse mit `?cors-retry=<zahl>`. In der schluesselfreien Form ist ein
   * echtes `?` nie Teil des Pfades, denn der Bauer kodiert jedes Segment.
   */
  const ohne = ohneVon(PROBEN.karte)
  gleich("?cors-retry= faellt weg",
    leinwandAdresse(`${ohne}?cors-retry=1763215200000`), mitVon(PROBEN.karte))
  gleich("ein Anker faellt weg", leinwandAdresse(`${ohne}#x`), mitVon(PROBEN.karte))
  gleich("ein kodiertes Fragezeichen im Namen bleibt Teil des Pfades",
    leinwandAdresse(platzhalterAdresse("beneos_bm_0113", "4k", "wer?.webp")),
    assetUrl("beneos_bm_0113", "4k", "wer?.webp"))
}

console.log("Was nicht unsere schluesselfreie Form ist, bleibt, wie es ist")
{
  for (const fremd of [
    "https://fremd.example/a/x/y/z.webp",
    "modules/beneos-module/icons/x.webp",
    "beneos_assets/cloud/tokens/x/y.webp",
    "beneos:/c/beneos_ct_x/y.webp",
    "beneos://",
    "beneos://C/beneos_ct_x/y.webp",
    "",
  ]) {
    gleich(`unveraendert: ${JSON.stringify(fremd)}`, leinwandAdresse(fremd), fremd)
  }
  gleich("null bleibt null", leinwandAdresse(null), null)
  gleich("undefined bleibt undefined", leinwandAdresse(undefined), undefined)
  gleich("eine Zahl bleibt eine Zahl", leinwandAdresse(42), 42)
}

/*
 * AM SCHLUESSEL, NICHT AM MODUS (Betreiberentscheid 16.11.2026, "Weiter
 * laden"). Wer einen Schluessel hat, sieht gestreamte Karten auch bei Modus
 * aus. Gemessen vorher in v13 und v14: Modus aus plus Neuzeichnung ergab je
 * Kachel, Token und Notiz "Fetch API cannot load beneos://".
 */
console.log("Ohne Schluessel bleibt die schluesselfreie Form stehen, der Modus entscheidet nicht")
{
  const ohne = ohneVon(PROBEN.karte)
  modus = false
  gleich("Modus aus, Schluessel da: die Toradresse von heute", leinwandAdresse(ohne), mitVon(PROBEN.karte))
  schluessel = ""
  gleich("Modus aus, kein Schluessel: bleibt stehen", leinwandAdresse(ohne), ohne)
  modus = true
  gleich("Modus an, kein Schluessel: bleibt stehen", leinwandAdresse(ohne), ohne)
  schluessel = SCHLUESSEL
  gleich("Gegenprobe: mit beidem wird sie umgeschrieben",
    leinwandAdresse(ohne) !== ohne, true)
  // Punkt 5: eine alte Toradresse bleibt in jedem Zustand zeichengleich.
  const alt = mitVon(PROBEN.karte)
  for (const [m, k] of [[true, SCHLUESSEL], [false, SCHLUESSEL], [false, ""], [true, ""]]) {
    modus = m; schluessel = k
    gleich(`alte Toradresse, Modus ${m ? "an" : "aus"}, ${k ? "mit" : "ohne"} Schluessel: zeichengleich`,
      leinwandAdresse(alt), alt)
  }
  modus = true; schluessel = SCHLUESSEL
}

/*
 * Ein Dokument, wie Foundry es vorbereitet: die Felder stehen am Objekt,
 * `_source` ist ein ANDERES Objekt mit denselben Werten. Gemessen am
 * 15.11.2026 (P0): `tile.texture` ist nicht `tile._source.texture`.
 */
function dokument(felder) {
  const kopie = (o) => JSON.parse(JSON.stringify(o))
  const d = kopie(felder)
  d._source = kopie(felder)
  return d
}

const OHNE = ohneVon(PROBEN.karte)
const MIT = mitVon(PROBEN.karte)
const MIT_ALT = MIT.replace(SCHLUESSEL, "pk_alter_schluessel")

console.log("Die Felder je Dokumentart")
{
  const faelle = {
    "Tile": { texture: { src: OHNE } },
    "Token": { texture: { src: OHNE }, ring: { subject: { texture: OHNE } } },
    "Note": { texture: { src: OHNE } },
    "Drawing": { texture: OHNE },
    "AmbientSound": { path: OHNE },
    "PlaylistSound": { path: OHNE },
    "Scene": { background: { src: OHNE }, foreground: OHNE, thumb: OHNE },
    "Level": { background: { src: OHNE }, foreground: { src: OHNE } },
    "Actor": { img: OHNE },
    // stre-T-142 B1: einfache Bildfelder, die ein Anzeigeweg ueber die
    // Vorbereitung braucht, sobald das Netz sie schluesselfrei schreibt.
    "Item": { img: OHNE },
    "ActiveEffect": { img: OHNE },
    "Macro": { img: OHNE },
    "RollTable": { img: OHNE },
    "TableResult": { img: OHNE },
    "User": { avatar: OHNE },
  }
  gleich("die Tabelle nennt genau diese Arten",
    Object.keys(LEINWAND_FELDER).sort(), Object.keys(faelle).sort())
  for (const [art, felder] of Object.entries(faelle)) {
    const d = dokument(felder)
    const zahl = leinwandFelder(art, d)
    // Die Sollzahl kommt aus dem Fall und nicht aus der Tabelle: fehlte dort ein
    // Feld, waere eine Sollzahl aus der Tabelle mit ihr kleiner geworden.
    const soll = JSON.stringify(felder).split(OHNE).length - 1
    gleich(`${art}: alle Felder umgeschrieben`, zahl, soll)
    gleich(`${art}: vorbereitet steht die Toradresse`,
      JSON.stringify(d).split(MIT).length - 1 - (JSON.stringify(d._source).split(MIT).length - 1),
      soll)
    gleich(`${art}: _source traegt keinen Schluessel`,
      JSON.stringify(d._source).includes(SCHLUESSEL), false)
    gleich(`${art}: _source traegt weiter die schluesselfreie Form`,
      JSON.stringify(d._source), JSON.stringify(felder))
  }
}

console.log("Alte Welten, leere Felder und fremde Arten")
{
  const alt = dokument({ background: { src: MIT_ALT }, foreground: null, thumb: "" })
  gleich("Szene mit alter Toradresse: nichts umgeschrieben",
    leinwandFelder("Scene", alt), 0)
  gleich("und die alte Toradresse steht unveraendert", alt.background.src, MIT_ALT)
  gleich("ein leeres Feld bleibt leer", alt.thumb, "")
  // Ein Wurf wird hier gefangen und als Wert gemeldet. Ohne den Fang braeche der
  // Satz ab, statt die Probe rot zu melden.
  const ohneWurf = (f) => { try { return f() } catch (e) { return `wirft: ${e?.message}` } }
  gleich("ein fehlendes Feld wirft nicht",
    ohneWurf(() => leinwandFelder("Tile", dokument({}))), 0)
  gleich("ein Teilobjekt null wirft nicht",
    ohneWurf(() => leinwandFelder("Tile", dokument({ texture: null }))), 0)
  gleich("eine fremde Art bleibt unberuehrt",
    leinwandFelder("Card", dokument({ img: OHNE })), 0)
  gleich("kein Dokument wirft nicht", ohneWurf(() => leinwandFelder("Tile", null)), 0)
  // Zweimal vorbereitet heisst nicht zweimal umgeschrieben.
  const zwei = dokument({ img: OHNE })
  leinwandFelder("Actor", zwei)
  gleich("ein zweiter Lauf findet nichts mehr", leinwandFelder("Actor", zwei), 0)
  gleich("und laesst die Toradresse stehen", zwei.img, MIT)
}

console.log("Die Gegenrichtung: was ins Dokument geschrieben wird")
{
  for (const [raum, p] of Object.entries(PROBEN)) {
    const ohne = ohneVon(p)
    const mit = mitVon(p)
    gleich(`"${raum}": aus der Toradresse wird die schluesselfreie Form`,
      schluesselfreiAdresse(mit), ohne)
    gleich(`"${raum}": die schluesselfreie Form bleibt, wie sie ist`,
      schluesselfreiAdresse(ohne), ohne)
    gleich(`"${raum}": und der Umlauf trifft die Toradresse von heute`,
      leinwandAdresse(schluesselfreiAdresse(mit)), mit)
  }
  gleich("eine Anfrage faellt weg",
    schluesselfreiAdresse(`${MIT}?t=1763215200000`), OHNE)
  gleich("ein alter Schluessel faellt genauso weg", schluesselfreiAdresse(MIT_ALT), OHNE)
  /*
   * DIE SCHREIBSTELLEN LAUFEN AUCH OHNE STREAMING, mit jeder Adresse, die ein
   * Token tragen kann. Eine fremde Adresse in unserer Pfadform ist der Fall,
   * der ohne Hostpruefung umgedeutet wuerde; The Forge legt Dateien unter
   * einem eigenen Host ab.
   */
  for (const fremd of [
    "modules/x/y.webp",
    "beneos_assets/cloud/tokens/x/y.webp",
    "",
    "https://fremd.example/c/pk_x/beneos_ct_000-wolf/000-wolf-1-top.webp",
    `https://fremd.example/a/${SCHLUESSEL}/beneos_bm_0113/4k/karte.webp`,
    "https://assets.forge-vtt.com/0123abcd/beneos_assets/cloud/tokens/x/y.webp",
    "http://192.168.1.10:30000/beneos_assets/x.webp",
  ]) {
    // Eigene Namen fuer die Gegenrichtung: der Sabotagelaeufer verlangt
    // eindeutige Probennamen.
    gleich(`schreibend unveraendert: ${JSON.stringify(fremd)}`, schluesselfreiAdresse(fremd), fremd)
  }
  gleich("schreibend: null bleibt null", schluesselfreiAdresse(null), null)
  /*
   * OHNE SCHLUESSEL BLEIBT DIE TORADRESSE STEHEN (Kalt-Review 16.11.2026,
   * Befund 1). Die Leseseite setzt ohne Schluessel nichts ein; eine hier
   * geschriebene schluesselfreie Form zeigte danach kein Bild mehr.
   *
   * MIT SCHLUESSEL BEI MODUS AUS WIRD SCHLUESSELFREI GESCHRIEBEN
   * (Betreiberentscheid 16.11.2026, "Weiter laden"). Die Leseseite legt dann
   * die Toradresse in den Arbeitsspeicher, und ein Schreiber, der den
   * vorbereiteten Wert zurueckschickt, braechte sonst den Schluessel auf die
   * Platte.
   */
  modus = false
  gleich("schreibend, Modus aus mit Schluessel: schluesselfrei", schluesselfreiAdresse(MIT), OHNE)
  schluessel = ""
  gleich("schreibend, Modus aus ohne Schluessel: die Toradresse bleibt stehen", schluesselfreiAdresse(MIT), MIT)
  modus = true
  gleich("schreibend, kein Schluessel: die Toradresse bleibt stehen", schluesselfreiAdresse(MIT), MIT)
  schluessel = SCHLUESSEL
  gleich("schreibend, Gegenprobe mit beidem: schluesselfrei", schluesselfreiAdresse(MIT), OHNE)
  /*
   * DER RUNDLAUF MUSS DASSELBE ZIEL TREFFEN (zweiter Kaltleser, 16.11.2026).
   * Eine Kreatur unter `/a/` kaeme als `beneos://c/...` ohne Variante zurueck.
   * Ein Sonderzeichen, das `URL` anders kodiert als `encodeURIComponent`, darf
   * den Vergleich nicht kippen.
   */
  const kreaturUnterA = `${GATE}/a/${SCHLUESSEL}/beneos_ct_000-wolf/4k/wolf.webp`
  gleich("schreibend, Kreatur unter /a/: bleibt stehen, sonst ein anderes Ziel",
    schluesselfreiAdresse(kreaturUnterA), kreaturUnterA)
  const klammer = { release: "beneos_bm_0113", variant: "4k", pfad: "karte[1].webp" }
  gleich("schreibend, Klammer im Dateinamen: dekodiert verglichen",
    schluesselfreiAdresse(`${GATE}/a/${SCHLUESSEL}/beneos_bm_0113/4k/karte[1].webp`), ohneVon(klammer))
  // Das Tor filtert leere Pfadstuecke (Worker src/index.js, `.filter(Boolean)`):
  // ein doppelter Schraegstrich ist dasselbe Ziel und wird schluesselfrei
  // (dritter Kaltleser, F1).
  gleich("schreibend, leeres Stueck nach der Variante: dasselbe Ziel, schluesselfrei",
    schluesselfreiAdresse(`${GATE}/a/${SCHLUESSEL}/beneos_bm_0113/4k//karte.webp`),
    ohneVon({ release: "beneos_bm_0113", variant: "4k", pfad: "karte.webp" }))
  gleich("schreibend, leeres Stueck im Pfad: dasselbe Ziel, schluesselfrei",
    schluesselfreiAdresse(`${GATE}/a/${SCHLUESSEL}/beneos_bm_0113/4k/maps//karte.webp`).startsWith("beneos://"), true)
}

/*
 * stre-T-1464: ein leeres Stueck vor oder nach dem Schluessel. Das Tor laedt
 * die Adresse, also muss sie dieselbe Form bekommen wie die saubere. Belegt
 * wird am Schluessel selbst, nicht nur am Zaehler.
 */
console.log("stre-T-1464: leere Stuecke um den Schluessel")
{
  for (const [raum, p] of Object.entries(PROBEN)) {
    const rumpf = mitVon(p).slice(GATE.length + 1)
    const [r, k, ...rest] = rumpf.split("/")
    const formen = {
      "vor dem Raum": `${GATE}//${rumpf}`,
      "vor dem Schluessel": `${GATE}/${r}//${k}/${rest.join("/")}`,
      "nach dem Schluessel": `${GATE}/${r}/${k}//${rest.join("/")}`,
    }
    for (const [wo, adresse] of Object.entries(formen)) {
      const frei = schluesselfreiAdresse(adresse)
      gleich(`"${raum}" ${wo}: dieselbe Form wie sauber`, frei, ohneVon(p))
      gleich(`"${raum}" ${wo}: kein Schluessel im Ergebnis`, frei.includes(SCHLUESSEL), false)
      gleich(`"${raum}" ${wo}: schluesselStellen zaehlt sie`, schluesselStellen(adresse), 1)
    }
  }
  const tor = `${GATE}/a/${SCHLUESSEL}/beneos_bm_0113`
  const karte = ohneVon({ release: "beneos_bm_0113", variant: "4k", pfad: "karte.webp" })
  const zwischen = schluesselfreiAdresse(`${tor}//4k/karte.webp`)
  gleich("leeres Stueck zwischen Release und Variante: dieselbe Form", zwischen, karte)
  gleich("leeres Stueck zwischen Release und Variante: kein Schluessel", zwischen.includes(SCHLUESSEL), false)
  gleich("geteilt, leeres Stueck vor der Pruefsumme: dieselbe Form",
    schluesselfreiAdresse(mitVon(PROBEN.geteilt).replace("/shared/", "/shared//")), ohneVon(PROBEN.geteilt))
  gleich("leeres Stueck im Pfad: der gelesene Pfad bleibt, er ist der Vorratsschluessel",
    zerlegeAdresse(`${tor}/4k/maps//karte.webp`).pfad, "maps//karte.webp")
  gleich("leeres Stueck vor dem Pfad: der gelesene Pfad bleibt wie bisher",
    zerlegeAdresse(`${tor}/4k//karte.webp`).pfad, "/karte.webp")
  gleich("Gegenwert: die saubere Adresse zaehlt einmal", schluesselStellen(`${tor}/4k/karte.webp`), 1)
  gleich("Gegenwert: die freie Form zaehlt nicht", schluesselStellen(karte), 0)
  const fremd = `https://fremd.example//a//${SCHLUESSEL}/beneos_bm_0113/4k/karte.webp`
  gleich("Gegenwert: fremder Host bleibt zeichengleich", schluesselfreiAdresse(fremd), fremd)
  const schon = "beneos://a//beneos_bm_0113/4k/karte.webp"
  gleich("Gegenwert: schon frei bleibt zeichengleich", schluesselfreiAdresse(schon), schon)
  gleich("freie Form mit leerem Stueck im Kopf: Release wird richtig gelesen",
    zerlegeAdresse(schon)?.release, "beneos_bm_0113")
  schluessel = ""
  const ohne = `${GATE}/a//${SCHLUESSEL}/beneos_bm_0113/4k/karte.webp`
  gleich("Gegenwert: ohne Schluessel bleibt alles stehen", schluesselfreiAdresse(ohne), ohne)
  gleich("ohne Schluessel gebaut: die Adresse liest sich zurueck",
    zerlegeAdresse(mitVon(PROBEN.karte))?.release, PROBEN.karte.release)
  schluessel = SCHLUESSEL
  // Altwerte ohne Schluessel (`//` an seiner Stelle) stehen in alten Welten.
  // Releasenamen ab 16 Zeichen haben die Gestalt eines Schluessels.
  const lang = "beneos_bm_0111_giant_turtle_island"
  const altproben = { ...PROBEN, "karte lang": { release: lang, variant: "4k", pfad: "karte.webp" } }
  for (const [raum, p] of Object.entries(altproben)) {
    const alt = mitVon(p).replace(`/${SCHLUESSEL}/`, "//")
    gleich(`"${raum}": Altwert ohne Schluessel behaelt den Release`, schluesselfreiAdresse(alt), ohneVon(p))
    gleich(`"${raum}": Altwert ohne Schluessel wird nicht maskiert`, maskiere(alt), alt)
    gleich(`"${raum}": Altwert ohne Schluessel zaehlt nicht`, schluesselStellen(alt), 0)
    gleich(`"${raum}": mit Schluessel zaehlt sie einmal`, schluesselStellen(mitVon(p)), 1)
  }
  const langeReleases = {
    a: lang, c: "beneos_ct_000-barovian_direwolf", l: "beneos_lt_000-sunblade", s: lang,
  }
  for (const [r, release] of Object.entries(langeReleases)) {
    gleich(`Raum ${r}, langer Release ohne Schluessel: zaehlt nicht`,
      schluesselStellen(`${GATE}/${r}//${release}/4k/x.webp`), 0)
    gleich(`Raum ${r}, langer Release hinter dem Schluessel: zaehlt einmal`,
      schluesselStellen(`${GATE}/${r}//${SCHLUESSEL}/${release}/4k/x.webp`), 1)
  }
}

/*
 * stre-T-1467: vor T-1464 gespeicherte freie Formen tragen den Schluessel noch,
 * `beneos://<raum>/<schluessel>/<release>/...`. Sie werden erkannt und beim
 * Schreiben davon befreit.
 */
console.log("stre-T-1467: gespeicherte beneos-Adressen mit Schluessel")
{
  for (const [raum, p] of Object.entries(PROBEN)) {
    const sauber = ohneVon(p)
    const [r, ...rest] = sauber.slice("beneos://".length).split("/")
    for (const [wo, alt] of Object.entries({
      "einfach": `beneos://${r}/${SCHLUESSEL}/${rest.join("/")}`,
      "mit leeren Stuecken": `beneos://${r}//${SCHLUESSEL}//${rest.join("/")}`,
    })) {
      gleich(`"${raum}" ${wo}: schluesselStellen zaehlt sie`, schluesselStellen(alt), 1)
      const frei = schluesselfreiAdresse(alt)
      gleich(`"${raum}" ${wo}: wird schluesselfrei`, frei, sauber)
    }
    gleich(`"${raum}": saubere freie Form zaehlt nicht und bleibt gleich`,
      `${schluesselStellen(sauber)}|${schluesselfreiAdresse(sauber) === sauber}`, "0|true")
  }
  const lang = "beneos://a/beneos_bm_0111_giant_turtle_island/4k/karte.webp"
  gleich("Gegenwert: langer Release an erster Stelle zaehlt nicht und bleibt",
    `${schluesselStellen(lang)}|${schluesselfreiAdresse(lang) === lang}`, "0|true")
  const fremdForm = "beneos://a/ein_ordnername_ohne_release/unterordner/karte.webp"
  gleich("Gegenwert: ohne Release an zweiter Stelle zaehlt nichts",
    `${schluesselStellen(fremdForm)}|${schluesselfreiAdresse(fremdForm) === fremdForm}`, "0|true")
  const alt = `beneos://a/${SCHLUESSEL}/beneos_bm_0113/4k/karte.webp`
  gleich("Altform: Rundlauf ueber die Toradresse bleibt schluesselfrei",
    schluesselfreiAdresse(leinwandAdresse(alt)), "beneos://a/beneos_bm_0113/4k/karte.webp")
  gleich("Altform: die Toradresse traegt den Schluessel einmal",
    leinwandAdresse(alt), `${GATE}/a/${SCHLUESSEL}/beneos_bm_0113/4k/karte.webp`)
  gleich("Toradresse mit zwei Schluesseln: beide fallen",
    schluesselfreiAdresse(`${GATE}/a/${SCHLUESSEL}/pk_alt_pruefsatz_0001/beneos_bm_0113/4k/karte.webp`),
    "beneos://a/beneos_bm_0113/4k/karte.webp")
  const html = `<img data-beneos-src="beneos://a/${SCHLUESSEL}/beneos_bm_0113/4k/a.webp">`
  gleich("im HTML: zaehlt einmal", schluesselStellen(html), 1)
}

/*
 * DIE LESER, die vor T-102 nur die Toradresse kannten. Sie lesen `_source`
 * und die Videoflagge, also Felder, die das Vorbereiten nicht umschreibt.
 * Verlangt von orch-stre-1: eine Altwelt mit Toradressen muss dasselbe
 * Ergebnis liefern wie vorher.
 */
Object.defineProperty(globalThis, "navigator", {
  value: { onLine: true }, configurable: true, writable: true,
})
const { streamAdressenVon, hasStreamedContent, offlineGesperrt, noteResult } =
  await import("./stream-online.mjs")

const szene = (bg, kachel, video, notiz) => ({
  _source: { background: { src: bg }, foreground: null },
  tiles: [{
    texture: { src: kachel },
    flags: { "beneos-module": { stream: { role: "stream-video", video } } },
  }],
  notes: [{ texture: { src: notiz } }],
})
const K = {
  bg: { release: "beneos_bm_0113", variant: "4k", pfad: "bg.webp" },
  kachel: { release: "beneos_bm_0113", variant: "4k", pfad: "still.webp" },
  video: { release: "beneos_bm_0113", variant: "4k", pfad: "karte.webm" },
  notiz: { release: "beneos_bm_0113", variant: "4k", pfad: "map_assets/pin.svg" },
}
const alleMit = Object.values(K).map(mitVon)

console.log("Szenenwache und Offline-Zusage: Altwelt wie heute, schluesselfrei erkannt")
{
  const alt = szene(...alleMit)
  gleich("Altwelt: dieselbe Liste wie vor T-102, Toradressen unveraendert",
    streamAdressenVon(alt), alleMit)
  gleich("Altwelt: haengt am Tor", hasStreamedContent(alt), true)

  const neu = szene(...Object.values(K).map(ohneVon))
  gleich("schluesselfrei auf der Platte: dieselbe Liste, mit dem Schluessel von heute",
    streamAdressenVon(neu), alleMit)
  gleich("schluesselfrei: haengt am Tor", hasStreamedContent(neu), true)

  const oertlich = szene("worlds/x/bg.webp", "worlds/x/still.webp", "", "icons/pin.svg")
  gleich("oertlich: leere Liste", streamAdressenVon(oertlich), [])
  gleich("oertlich: haengt nicht am Tor", hasStreamedContent(oertlich), false)
}

console.log("MO-163: alle Ebenen einer V14-Szene")
{
  // MO-107 #7. Foundry 14 fuehrt die Ebenen als Collection, `firstLevel` ist
  // nur die zuerst angelegte. Gestreamtes auf einer weiteren Ebene muss die
  // Wache sehen; `adressen[0]` bleibt der Hintergrund von `firstLevel` (orch
  // 15.12., Entscheid 1), und mit `ersteStufe` bleibt die Liste die von heute.
  // Die Gegenwerte stehen in den Proben ihres Falls.
  const A = mitVon({ release: "beneos_bm_0113", variant: "4k", pfad: "erdgeschoss.webp" })
  const B = mitVon({ release: "beneos_bm_0113", variant: "4k", pfad: "obergeschoss.webp" })
  const ebene = (id, src) => ({ id, background: { src }, foreground: { src: null } })
  const lokal = (id) => ebene(id, `worlds/x/${id}.webp`)
  const v14 = (stufen, initial = stufen[0]) => {
    const levels = new Map(stufen.map((s) => [s.id, s]))
    levels.sorted = [...stufen]
    return { firstLevel: stufen[0], initialLevel: initial, levels, tiles: [], notes: [], _source: {} }
  }
  const hinten = v14([lokal("L1"), ebene("L2", B)])
  const vorn = v14([ebene("L1", A), lokal("L2")])
  const still = v14([lokal("L1")])
  const zwei = v14([ebene("L1", A), ebene("L2", B)])
  const haupt = v14([ebene("L1", A), ebene("L2", B)])
  haupt.initialLevel = haupt.levels.get("L2")
  const alt = { levels: [ebene("L1", A)], tiles: [], notes: [], _source: {} }
  gleich("(f) Gestreamtes nur auf der zweiten Ebene: haengt am Tor (erste Ebene: ja, alles oertlich: nein)",
    [hasStreamedContent(hinten), hasStreamedContent(vorn), hasStreamedContent(still)], [true, true, false])
  gleich("(g) die Adressliste enthaelt die zweite Ebene (alles oertlich: leer, Array-Form levels = [stufe] weiter gelesen)",
    [streamAdressenVon(hinten), streamAdressenVon(still), streamAdressenVon(alt)], [[B], [], [A]])
  gleich("(h) initialLevel ungleich firstLevel: firstLevel vorn, die Hauptebene dahinter",
    streamAdressenVon(haupt), [A, B])
  gleich("(l) ersteStufe: nur die heutige erste Stufe, wie an 692f5d24",
    [streamAdressenVon(hinten, { ersteStufe: true }), hasStreamedContent(hinten, { ersteStufe: true }), streamAdressenVon(zwei, { ersteStufe: true })],
    [[], false, [A]])
  // (n) Die Szenenwache selbst, woertlich aus stream-online.mjs geschnitten.
  // Nur die zwei Laufzeitimporte werden zu Attrappen; `alleImSpeicher` haelt
  // die Regel des Speichers (leere Liste: false, stream-fetch.mjs). Die Wache
  // verlangt ohne Netz die Liste von heute, also nur die erste Ebene (B9).
  const { readFileSync } = await import("node:fs")
  const QUELLE = readFileSync(new URL("./stream-online.mjs", import.meta.url), "utf8")
  let wache = QUELLE.slice(QUELLE.indexOf("function installSceneGuard() {"), QUELLE.indexOf("function installKlangWache() {"))
  const ersetzt = []
  for (const [vorher, nachher] of [['await import("./stream-fetch.mjs")', "await __fetchModul()"], ['await import("./stream-hinweis.mjs")', "await __hinweisModul()"]]) {
    ersetzt.push(wache.split(vorher).length - 1)
    wache = wache.replace(vorher, nachher)
  }
  const fahreWache = (sz, gespeichert) => {
    const Scene = function () {}
    Scene.prototype.view = async function () { return "gezeichnet" }
    new Function("foundry", "streamEnabled", "isOffline", "hasStreamedContent", "streamAdressenVon", "ui", "__fetchModul", "__hinweisModul",
      `${wache}\ninstallSceneGuard()`)(
      { documents: { Scene } }, () => true, () => true, hasStreamedContent, streamAdressenVon, { notifications: { warn() {} } },
      async () => ({ alleImSpeicher: async (liste) => liste.length > 0 && liste.every((u) => gespeichert.has(u)) }),
      async () => ({ hinweisText: (_k, _d, v) => v }))
    return Scene.prototype.view.call(sz).then((r) => (r === "gezeichnet" ? r : "abgelehnt"))
  }
  const einzeln = v14([ebene("L1", A)])
  gleich("(n) ohne Netz: erste Ebene gespeichert, Bild einer weiteren nicht: die Szene oeffnet wie an 692f5d24 (Gegenwerte: ungespeichert abgelehnt, gespeichert gezeichnet, nur weitere Ebene gestreamt gezeichnet)",
    [ersetzt, await fahreWache(zwei, new Set([A])), await fahreWache(hinten, new Set()), await fahreWache(einzeln, new Set()), await fahreWache(einzeln, new Set([A]))],
    [[1, 1], "gezeichnet", "gezeichnet", "abgelehnt", "gezeichnet"])
}

console.log("Offline-Sperre: schluesselfrei wird gesperrt wie die Toradresse")
{
  gleich("online: nichts gesperrt", offlineGesperrt(OHNE), false)
  globalThis.navigator.onLine = false
  noteResult(false, "pruefsatz")
  gleich("offline: Toradresse gesperrt, wie heute", offlineGesperrt(MIT), true)
  gleich("offline: schluesselfreie Form gesperrt", offlineGesperrt(OHNE), true)
  gleich("offline: oertlicher Pfad frei", offlineGesperrt("worlds/x/a.webp"), false)
}

/*
 * DIE HUELLE SELBST, gegen gestellte Dokumentklassen. Die Kachel steht fuer
 * jede Art mit Schemafeld; die Szene ist wie in Foundry 14 gebaut
 * (gemessen am 15.11.2026 in `v14Stream`, 14.367): `background` und
 * `foreground` stehen nicht mehr im Schema und sind nur noch veraltete Getter
 * ohne Setter, die bei jedem Zugriff eine Verfallswarnung loggen.
 */
console.log("Die Huelle um prepareBaseData")
{
  const haken = {}
  const altHooks = globalThis.Hooks, altConfig = globalThis.CONFIG
  globalThis.Hooks = { on(n, f) { (haken[n] ??= []).push(f) }, once() {} }
  const schema = (namen) => ({ getField: (n) => (namen.includes(n) ? {} : undefined) })
  let resets = 0
  class Kachel {
    static schema = schema(["texture"])
    // Wie in Foundry: das Neuableiten (stre-T-834) waehlt die Felder nach der Art.
    get documentName() { return "Tile" }
    constructor(src) { this._source = { texture: { src } } }
    prepareBaseData() { this.texture = { src: this._source.texture.src } }
    reset() { resets++; this.prepareBaseData() }
  }
  class Szene14 {
    static schema = schema(["thumb"])
    constructor(thumb, vordergrund) { this._source = { thumb }; this._vg = vordergrund; this.zugriffe = 0 }
    get foreground() { this.zugriffe++; return this._vg }
    get background() { this.zugriffe++; return { src: this._vg } }
    prepareBaseData() { this.thumb = this._source.thumb }
  }
  // Zaehlt, wie oft die Huelle das Feld liest: einmal gewickelt heisst einmal.
  class Zaehler {
    // `ring` wie im Tokenschema von Foundry 13 und 14 (stre-T-142 B1).
    static schema = schema(["texture", "ring"])
    prepareBaseData() {
      let src = OHNE
      const selbst = this
      this.lesen = 0
      this.texture = { get src() { selbst.lesen++; return src }, set src(v) { src = v } }
    }
  }
  globalThis.CONFIG = { Tile: { documentClass: Kachel }, Scene: { documentClass: Szene14 }, Token: { documentClass: Zaehler } }
  installStreamLeinwand()
  installStreamLeinwand()
  const z = new Zaehler()
  z.prepareBaseData()
  gleich("zweimal eingebaut: prepareBaseData einmal gewickelt", z.lesen, 1)
  gleich("zweimal eingebaut: ein Netzhaken je Art", (haken.preUpdateTile ?? []).length, 1)

  const k = new Kachel(OHNE)
  k.prepareBaseData()
  gleich("Huelle: vorbereitet steht die Toradresse von heute", k.texture.src, MIT)
  gleich("Huelle: _source bleibt schluesselfrei", k._source.texture.src, OHNE)

  const sz = new Szene14(OHNE, OHNE)
  sz.prepareBaseData()
  gleich("Szene wie Foundry 14: das Vorschaubild wird vorbereitet, auch bei schluesselfreiem Vordergrund",
    sz.thumb, MIT)
  gleich("Szene wie Foundry 14: die veralteten Getter werden nicht gelesen", sz.zugriffe, 0)

  /*
   * DER NACHZUG DES ZEICHENS (stre-T-860, Befund B3 aus stre-T-068). Unter
   * Foundry 14 meldete `zeichenNachziehen` die Verfallswarnungen
   * Scene#background und Scene#foreground: es reichte die volle Feldliste
   * an `leinwandFelder`, nicht die des Schemas. Zwei Werte, nach Faehigkeit
   * verzweigt wie stre-T-850 (`sceneBackgroundSrcs`): die Szene wie Foundry 14
   * liest die Getter nie und zieht die Stufe nach, die Szene wie Foundry 13
   * mit beiden Feldern im Schema bleibt wie bisher.
   */
  {
    class Stufe {
      static schema = schema(["background", "foreground"])
      constructor(src) { this.background = { src }; this.foreground = { src } }
    }
    class Szene13 {
      static schema = schema(["background", "foreground", "thumb"])
      constructor(src) { this.background = { src }; this.foreground = src; this.thumb = src }
    }
    const altSzenen = game.scenes, altLevel = CONFIG.Level, altSzeneKlasse = CONFIG.Scene
    CONFIG.Level = { documentClass: Stufe }
    const sz14 = new Szene14(OHNE, OHNE)
    sz14.thumb = OHNE
    sz14.levels = [new Stufe(OHNE)]
    game.scenes = [sz14]
    zeichenNachziehen()
    gleich("Nachzug, Szene wie Foundry 14: die veralteten Getter werden nicht gelesen", sz14.zugriffe, 0)
    gleich("Nachzug, Szene wie Foundry 14: der Hintergrund der Stufe wird nachgezogen", sz14.levels[0].background.src, MIT)
    gleich("Nachzug, Szene wie Foundry 14: der Vordergrund der Stufe wird nachgezogen", sz14.levels[0].foreground.src, MIT)
    gleich("Nachzug, Szene wie Foundry 14: das Vorschaubild wird nachgezogen", sz14.thumb, MIT)
    CONFIG.Scene = { documentClass: Szene13 }
    delete CONFIG.Level
    const sz13 = new Szene13(OHNE)
    game.scenes = [sz13]
    zeichenNachziehen()
    gleich("Nachzug, Gegenwert Szene wie Foundry 13: Hintergrund wie bisher nachgezogen", sz13.background.src, MIT)
    gleich("Nachzug, Gegenwert Szene wie Foundry 13: Vordergrund wie bisher nachgezogen", sz13.foreground, MIT)
    game.scenes = altSzenen
    CONFIG.Scene = altSzeneKlasse
    if (altLevel) CONFIG.Level = altLevel
  }

  const altScenes = game.scenes
  game.scenes = [k]
  const feuere = (key) => { for (const f of haken.updateSetting ?? []) f({ key }) }
  // Die Wirkung, nicht der Weg (stre-T-834): ein veralteter vorbereiteter Wert
  // traegt danach die Toradresse von heute, ohne reset().
  const veraltet = "https://gate2.beneos.stream/a/pk_veraltet/beneos_bm_0113/4k/karte.webp"
  resets = 0; k.texture.src = veraltet; feuere(`${MODULE_ID}.${SETTING.key}`)
  gleich("Schluesselwechsel: neu vorbereitet", `${k.texture.src === MIT} ${resets}`, "true 0")
  resets = 0; k.texture.src = veraltet; feuere(`${MODULE_ID}.${SETTING.base}`)
  gleich("Basiswechsel: neu vorbereitet", `${k.texture.src === MIT} ${resets}`, "true 0")
  resets = 0; k.texture.src = veraltet; feuere(`${MODULE_ID}.irgendwas`)
  gleich("fremde Einstellung: nicht neu vorbereitet", `${k.texture.src === veraltet} ${resets}`, "true 0")
  k.texture.src = MIT

  /*
   * DAS SCHREIBNETZ (Kalt-Review 16.11.2026, Befund 2). Fremde Schreiber
   * schicken den vorbereiteten Wert zurueck. Gemessen am selben Tag in
   * `v14Stream`: das dnd5e-Charakter- und das Fahrzeugblatt speichern im
   * Bearbeitungsmodus `img` als Toradresse mit Schluessel. Das Netz nimmt
   * den Schluessel vor dem Speichern wieder heraus.
   */
  const ruf = (name, ...a) => { for (const f of haken[name] ?? []) f(...a) }
  const upd = (art, aenderung) => { ruf(`preUpdate${art}`, {}, aenderung, {}, "nutzer"); return aenderung }
  gleich("Netz, Akteur: img mit Schluessel wird schluesselfrei", upd("Actor", { img: MIT }).img, OHNE)
  gleich("Netz, Akteur: der Prototyp verschachtelt",
    upd("Actor", { prototypeToken: { texture: { src: MIT } } }).prototypeToken.texture.src, OHNE)
  gleich("Netz, Akteur: der Prototyp als flacher Schluessel",
    upd("Actor", { "prototypeToken.texture.src": MIT })["prototypeToken.texture.src"], OHNE)
  gleich("Netz, Akteur: der Prototyp halb flach",
    upd("Actor", { "prototypeToken.texture": { src: MIT } })["prototypeToken.texture"].src, OHNE)
  gleich("Netz, Akteur: ein anderes Feld bleibt", upd("Actor", { name: MIT }).name, MIT)
  gleich("Netz, Akteur: eine fremde Adresse bleibt",
    upd("Actor", { img: "https://fremd.example/a/x/y/z/w.webp" }).img, "https://fremd.example/a/x/y/z/w.webp")
  gleich("Netz, Kachel: texture.src wird schluesselfrei", upd("Tile", { texture: { src: MIT } }).texture.src, OHNE)
  gleich("Netz, Kachel: auch als flacher Schluessel", upd("Tile", { "texture.src": MIT })["texture.src"], OHNE)
  gleich("Netz, Klang: path wird schluesselfrei", upd("PlaylistSound", { path: MIT }).path, OHNE)
  gleich("Netz, Szene wie Foundry 14: das Vorschaubild", upd("Scene", { thumb: MIT }).thumb, OHNE)
  /*
   * DIE FORM, DIE FOUNDRY 14 SCHICKT (zweiter Kaltleser, 16.11.2026): die
   * Szenenkonfiguration legt die Stufe als `levels: [level]` in `scene.update`
   * (`scene-config.mjs:378`), und es feuert nur `preUpdateScene`.
   */
  const stufe = upd("Scene", { grid: { size: 101 }, levels: [{ _id: "x", background: { src: MIT }, foreground: { src: MIT } }] }).levels[0]
  gleich("Netz, Szene: levels[] Hintergrund wird schluesselfrei", stufe.background.src, OHNE)
  gleich("Netz, Szene: levels[] Vordergrund wird schluesselfrei", stufe.foreground.src, OHNE)
  gleich("Netz, Szene: tiles[] wird schluesselfrei",
    upd("Scene", { tiles: [{ _id: "t", texture: { src: MIT } }] }).tiles[0].texture.src, OHNE)
  gleich("Netz, Szene: tokens[] wird schluesselfrei",
    upd("Scene", { tokens: [{ _id: "k", texture: { src: MIT } }] }).tokens[0].texture.src, OHNE)
  gleich("Netz, Szene: sounds[] wird schluesselfrei",
    upd("Scene", { sounds: [{ _id: "s", path: MIT }] }).sounds[0].path, OHNE)
  gleich("Netz, Szene: ein Element ohne Adressfeld bleibt",
    upd("Scene", { tiles: [{ _id: "t", name: MIT }] }).tiles[0].name, MIT)
  gleich("Netz, Playlist: sounds[] wird schluesselfrei",
    upd("Playlist", { sounds: [{ _id: "p", path: MIT }] }).sounds[0].path, OHNE)
  modus = false
  gleich("Netz, Modus aus mit Schluessel: img wird schluesselfrei", upd("Actor", { img: MIT }).img, OHNE)
  schluessel = ""
  gleich("Netz, kein Schluessel: die Toradresse bleibt", upd("Actor", { img: MIT }).img, MIT)
  schluessel = SCHLUESSEL
  modus = true
  // Beim Anlegen zaehlt das Dokument, nicht die Daten: Foundry verlangt dort
  // `updateSource`.
  let gesetzt = null
  const neu = { _source: { texture: { src: MIT } }, updateSource(d) { gesetzt = d } }
  ruf("preCreateTile", neu, { texture: { src: MIT } }, {}, "nutzer")
  gleich("Netz, Anlegen: die Quelle bekommt die schluesselfreie Form",
    JSON.stringify(gesetzt), JSON.stringify({ "texture.src": OHNE }))
  gesetzt = null
  ruf("preCreateTile", { _source: { texture: { src: OHNE } }, updateSource(d) { gesetzt = d } }, {}, {}, "nutzer")
  gleich("Netz, Anlegen: schon schluesselfrei, nichts gesetzt", gesetzt, null)
  // Eine Szene, die mit Kacheln und Tokens angelegt wird (Import, Duplikat).
  gesetzt = null
  ruf("preCreateScene", {
    _source: { name: "s", tiles: [{ texture: { src: MIT } }], tokens: [{ texture: { src: OHNE } }] },
    updateSource(d) { gesetzt = d },
  }, {}, {}, "nutzer")
  gleich("Netz, Anlegen einer Szene: die Kachel wird schluesselfrei, nur die geaenderte Liste",
    JSON.stringify(gesetzt), JSON.stringify({ tiles: [{ texture: { src: OHNE } }] }))
  gesetzt = null
  ruf("preCreateScene", { _source: { name: "s", tiles: [{ texture: { src: OHNE } }] }, updateSource(d) { gesetzt = d } }, {}, {}, "nutzer")
  gleich("Netz, Anlegen einer Szene: schon schluesselfrei, nichts gesetzt", gesetzt, null)
  gesetzt = null
  ruf("preCreatePlaylist", { _source: { name: "p", sounds: [{ path: MIT }] }, updateSource(d) { gesetzt = d } }, {}, {}, "nutzer")
  gleich("Netz, Anlegen einer Playlist: der Klang wird schluesselfrei",
    JSON.stringify(gesetzt), JSON.stringify({ sounds: [{ path: OHNE }] }))
  /*
   * DRITTER KALTLESER, W1: mit `_id` geht nur das geaenderte Element mit.
   * `updateSource` gleicht ueber die `_id` ab, gemessen in 13.351 und 14.367.
   */
  gesetzt = null
  ruf("preCreateScene", {
    _source: { name: "s", tiles: [{ _id: "a1", x: 5, texture: { src: OHNE } }, { _id: "b2", x: 7, texture: { src: MIT } }] },
    updateSource(d) { gesetzt = d },
  }, {}, {}, "nutzer")
  gleich("Netz, Anlegen mit _id: nur das geaenderte Element, als Teilobjekt",
    JSON.stringify(gesetzt), JSON.stringify({ tiles: [{ _id: "b2", texture: { src: OHNE } }] }))
  // F3: eine doppelte `_id` waere kein eindeutiger Abgleich, die Liste geht ganz.
  gesetzt = null
  ruf("preCreateScene", {
    _source: { name: "s", tiles: [{ _id: "d", x: 1, texture: { src: MIT } }, { _id: "d", x: 2, texture: { src: MIT } }] },
    updateSource(d) { gesetzt = d },
  }, {}, {}, "nutzer")
  gleich("Netz, Anlegen mit doppelter _id: kein Element faellt weg",
    JSON.stringify(gesetzt), JSON.stringify({ tiles: [{ _id: "d", x: 1, texture: { src: OHNE } }, { _id: "d", x: 2, texture: { src: OHNE } }] }))
  // W1: ohne Schluessel liest das Netz die Listen gar nicht erst, in jedem Modus.
  let gelesen = 0
  const spion = (ziel) => new Proxy(ziel, { get(t, k, e) { gelesen++; return Reflect.get(t, k, e) } })
  schluessel = ""
  for (const m of [false, true]) {
    modus = m
    const wie = `Modus ${m ? "an" : "aus"}, kein Schluessel`
    gelesen = 0
    gesetzt = null
    ruf("preCreateScene", { _source: spion({ name: "s", tiles: [{ _id: "x", texture: { src: MIT } }] }), updateSource(d) { gesetzt = d } }, {}, {}, "nutzer")
    gleich(`Netz, ${wie}, beim Anlegen: die Quelle wird nicht gelesen`, gelesen, 0)
    gleich(`Netz, ${wie}, beim Anlegen: nichts gesetzt`, gesetzt, null)
    gelesen = 0
    ruf("preUpdateScene", {}, spion({ tiles: [{ _id: "x", texture: { src: MIT } }] }), {}, "nutzer")
    gleich(`Netz, ${wie}, beim Aendern: die Aenderung wird nicht gelesen`, gelesen, 0)
  }
  schluessel = SCHLUESSEL
  // Modus aus MIT Schluessel: das Netz arbeitet, beim Anlegen wie beim Aendern.
  modus = false
  gesetzt = null
  ruf("preCreateScene", { _source: { name: "s", tiles: [{ _id: "x", texture: { src: MIT } }] }, updateSource(d) { gesetzt = d } }, {}, {}, "nutzer")
  gleich("Netz, Modus aus mit Schluessel, beim Anlegen: schluesselfrei",
    JSON.stringify(gesetzt), JSON.stringify({ tiles: [{ _id: "x", texture: { src: OHNE } }] }))
  gleich("Netz, Modus aus mit Schluessel, beim Aendern: schluesselfrei",
    upd("Scene", { tiles: [{ _id: "x", texture: { src: MIT } }] }).tiles[0].texture.src, OHNE)
  modus = true
  /*
   * F2: Foundry 14 schickt `levels` bei `"==levels"` als ForcedReplacement.
   * Nachbau der Form aus common/data/operators.mjs: ein Proxy um den Operator,
   * `DataFieldOperator.get` gibt das Array darin.
   */
  const WERT = Symbol("DataFieldOperatorValue")
  class DataFieldOperator {
    constructor(v) { this[WERT] = v }
    static get(v) { return v instanceof DataFieldOperator ? v[WERT] : v }
  }
  class ForcedReplacement extends DataFieldOperator {}
  const ersetzt = (v) => new Proxy(new ForcedReplacement(v), {
    get(t, k, e) { return Reflect.has(t, k) ? Reflect.get(t, k, e) : Reflect.get(t[WERT], k, e) },
  })
  const altFoundry = globalThis.foundry
  globalThis.foundry = { ...(altFoundry ?? {}), data: { operators: { DataFieldOperator, ForcedReplacement } } }
  const ersatz = upd("Scene", { levels: ersetzt([{ _id: "x", background: { src: MIT } }]) }).levels
  gleich("Netz, Szene: levels als ForcedReplacement wird schluesselfrei", DataFieldOperator.get(ersatz)[0].background.src, OHNE)
  gleich("Netz, Szene: der Operator bleibt stehen", ersatz instanceof ForcedReplacement, true)
  globalThis.foundry = altFoundry

  /*
   * stre-T-142 B1: die einfachen Bildfelder im Schreibnetz, auch als
   * eingebettete Elemente, die ein Elterndokument mitschickt. Ein Akteur mit
   * Gegenstaenden und Effekten (Import, Kompendium) feuert beim Anlegen nur
   * preCreateActor; ein Gegenstand traegt seine Effekte darin noch einmal.
   */
  const FREMD = "https://fremd.example/a/x/y/z/w.webp"
  gleich("B1 Netz, Gegenstand: img wird schluesselfrei", upd("Item", { img: MIT }).img, OHNE)
  gleich("B1 Netz, Gegenstand: eine fremde Adresse bleibt", upd("Item", { img: FREMD }).img, FREMD)
  gleich("B1 Netz, Effekt: img", upd("ActiveEffect", { img: MIT }).img, OHNE)
  gleich("B1 Netz, Makro: img", upd("Macro", { img: MIT }).img, OHNE)
  gleich("B1 Netz, Makro: der Befehl bleibt", upd("Macro", { command: MIT }).command, MIT)
  gleich("B1 Netz, Tabelle: img", upd("RollTable", { img: MIT }).img, OHNE)
  gleich("B1 Netz, Tabellenergebnis: img", upd("TableResult", { img: MIT }).img, OHNE)
  gleich("B1 Netz, Nutzer: avatar", upd("User", { avatar: MIT }).avatar, OHNE)
  gleich("B1 Netz, Token: der Ring", upd("Token", { ring: { subject: { texture: MIT } } }).ring.subject.texture, OHNE)
  gleich("B1 Netz, Akteur: der Ring des Prototyps flach",
    upd("Actor", { "prototypeToken.ring.subject.texture": MIT })["prototypeToken.ring.subject.texture"], OHNE)
  gleich("B1 Netz, Akteur: items[] wird schluesselfrei",
    upd("Actor", { items: [{ _id: "i", img: MIT }] }).items[0].img, OHNE)
  gleich("B1 Netz, Akteur: effects[] wird schluesselfrei",
    upd("Actor", { effects: [{ _id: "e", img: MIT }] }).effects[0].img, OHNE)
  gleich("B1 Netz, Gegenstand: effects[] wird schluesselfrei",
    upd("Item", { effects: [{ _id: "e", img: MIT }] }).effects[0].img, OHNE)
  gleich("B1 Netz, Akteur: items[].effects[] zwei Ebenen tief",
    upd("Actor", { items: [{ _id: "i", effects: [{ _id: "e", img: MIT }] }] }).items[0].effects[0].img, OHNE)
  gleich("B1 Netz, Tabelle: results[] wird schluesselfrei",
    upd("RollTable", { results: [{ _id: "r", img: MIT }] }).results[0].img, OHNE)
  schluessel = ""
  gleich("B1 Netz, kein Schluessel: Gegenstand bleibt", upd("Item", { img: MIT }).img, MIT)
  gleich("B1 Netz, kein Schluessel: items[] bleibt",
    upd("Actor", { items: [{ _id: "i", img: MIT }] }).items[0].img, MIT)
  schluessel = SCHLUESSEL
  gesetzt = null
  ruf("preCreateActor", {
    _source: { name: "a", img: OHNE, items: [
      { _id: "i1", img: OHNE },
      { _id: "i2", img: MIT, effects: [{ _id: "e1", img: MIT }, { _id: "e2", img: OHNE }] },
    ], effects: [{ _id: "e3", img: MIT }] },
    updateSource(d) { gesetzt = d },
  }, {}, {}, "nutzer")
  gleich("B1 Anlegen eines Akteurs: nur die geaenderten Elemente, zwei Ebenen tief",
    JSON.stringify(gesetzt), JSON.stringify({
      items: [{ _id: "i2", img: OHNE, effects: [{ _id: "e1", img: OHNE }] }],
      effects: [{ _id: "e3", img: OHNE }],
    }))
  gesetzt = null
  ruf("preCreateActor", {
    _source: { name: "a", items: [{ _id: "d", img: OHNE, effects: [{ img: MIT }] }, { _id: "d", img: OHNE }] },
    updateSource(d) { gesetzt = d },
  }, {}, {}, "nutzer")
  gleich("B1 Anlegen, doppelte _id: die ganze Liste, auch die innere schluesselfrei",
    JSON.stringify(gesetzt), JSON.stringify({ items: [{ _id: "d", img: OHNE, effects: [{ img: OHNE }] }, { _id: "d", img: OHNE }] }))
  gesetzt = null
  ruf("preCreateRollTable", { _source: { name: "t", results: [{ _id: "r", img: MIT }] }, updateSource(d) { gesetzt = d } }, {}, {}, "nutzer")
  gleich("B1 Anlegen einer Tabelle: das Ergebnis wird schluesselfrei",
    JSON.stringify(gesetzt), JSON.stringify({ results: [{ _id: "r", img: OHNE }] }))
  gesetzt = null
  ruf("preCreateItem", { _source: { name: "g", img: FREMD }, updateSource(d) { gesetzt = d } }, {}, {}, "nutzer")
  gleich("B1 Anlegen: fremde Adresse, nichts gesetzt", gesetzt, null)

  /*
   * stre-T-855: DER WERT EINER EFFEKTAENDERUNG. `changes[].value` stand nicht
   * im Netz; ein Effekt, der `img` auf den vorbereiteten Wert setzt, brachte
   * den Schluessel nach `_source`. Gefaltet wird nur ein Wert, dessen Ziel
   * eine Huelle wieder ladbar macht (stre-T-128). Foundry 14 fuehrt die Liste
   * unter `system.changes`.
   */
  const fx = (key, value) => ({ key, mode: 5, value })
  gleich("T-855 Netz, Effekt: changes[].value auf img wird schluesselfrei",
    upd("ActiveEffect", { changes: [fx("img", MIT)] }).changes[0].value, OHNE)
  gleich("T-855 Netz, Effekt: system.changes wie Foundry 14",
    upd("ActiveEffect", { system: { changes: [fx("img", MIT)] } }).system.changes[0].value, OHNE)
  // Ein Token-Ziel traegt im Effekt `token.` (Foundry 14 actor.mjs:248, Kalt-Review T-855).
  gleich("T-855 Netz, Effekt: flaches system.changes, Ziel token.texture.src",
    upd("ActiveEffect", { "system.changes": [fx("token.texture.src", MIT)] })["system.changes"][0].value, OHNE)
  gleich("T-855 Netz, Effekt: Ziel token.ring.subject.texture",
    upd("ActiveEffect", { system: { changes: [fx("token.ring.subject.texture", MIT)] } }).system.changes[0].value, OHNE)
  gleich("T-855 Gegenprobe: texture.src ohne token. ist kein Tokenziel und bleibt",
    upd("ActiveEffect", { changes: [fx("texture.src", MIT)] }).changes[0].value, MIT)
  gleich("T-855 Netz, Akteur: effects[].changes[] eingebettet",
    upd("Actor", { effects: [{ _id: "e", changes: [fx("img", MIT)] }] }).effects[0].changes[0].value, OHNE)
  gleich("T-855 Netz, Akteur: items[].effects[].changes[] zwei Ebenen tief",
    upd("Actor", { items: [{ _id: "i", effects: [{ _id: "e", changes: [fx("img", MIT)] }] }] }).items[0].effects[0].changes[0].value, OHNE)
  // Den Prototyp bereitet keine Huelle vor; gefaltet luede er nicht (Kalt-Review T-855).
  gleich("T-855 Gegenprobe: ein Effekt auf den Prototyp behaelt die Toradresse",
    upd("ActiveEffect", { changes: [fx("prototypeToken.texture.src", MIT)] }).changes[0].value, MIT)
  gleich("T-855 Gegenprobe: ein Ziel ohne Leinwandhuelle behaelt den Wert",
    upd("ActiveEffect", { changes: [fx("system.details.biography", MIT)] }).changes[0].value, MIT)
  gleich("T-855 Gegenprobe: Zahl und Formel bleiben",
    JSON.stringify(upd("ActiveEffect", { changes: [fx("img", 5), fx("img", "@abilities.str.mod")] }).changes.map((c) => c.value)),
    JSON.stringify([5, "@abilities.str.mod"]))
  schluessel = ""
  gleich("T-855 Gegenprobe: ohne Schluessel bleibt der Wert",
    upd("ActiveEffect", { changes: [fx("img", MIT)] }).changes[0].value, MIT)
  schluessel = SCHLUESSEL
  gesetzt = null
  ruf("preCreateActiveEffect", { _source: { name: "e", changes: [fx("img", MIT), fx("system.hp", "3")] },
    updateSource(d) { gesetzt = d } }, {}, {}, "nutzer")
  gleich("T-855 Anlegen eines Effekts: die ganze Liste, nur der Bildwert gefaltet",
    JSON.stringify(gesetzt), JSON.stringify({ changes: [fx("img", OHNE), fx("system.hp", "3")] }))
  gesetzt = null
  ruf("preCreateActiveEffect", { _source: { name: "e", system: { changes: [fx("img", MIT)] } },
    updateSource(d) { gesetzt = d } }, {}, {}, "nutzer")
  gleich("T-855 Anlegen wie Foundry 14: system.changes",
    JSON.stringify(gesetzt), JSON.stringify({ "system.changes": [fx("img", OHNE)] }))
  gesetzt = null
  ruf("preCreateActor", { _source: { name: "a", effects: [{ _id: "e1", changes: [fx("img", MIT)] }],
    items: [{ _id: "i1", img: OHNE, effects: [{ _id: "e2", changes: [fx("img", MIT)] }] }] },
  updateSource(d) { gesetzt = d } }, {}, {}, "nutzer")
  gleich("T-855 Anlegen eines Akteurs: Effektwerte eingebettet, zwei Ebenen",
    JSON.stringify(gesetzt), JSON.stringify({
      items: [{ _id: "i1", effects: [{ _id: "e2", changes: [fx("img", OHNE)] }] }],
      effects: [{ _id: "e1", changes: [fx("img", OHNE)] }],
    }))
  // Der Startlauf (stream-felderheilen.mjs) migriert gespeicherte Effektwerte
  // NICHT still (Auftrag stre-T-855); der Bedarf geht als Zahl an orch.
  const heile = heilRechner()
  gleich("T-855 Startlauf: ein gespeicherter Effektwert wird nicht still migriert",
    JSON.stringify(heile("ActiveEffect", { changes: [fx("img", MIT)] })), "{}")
  gleich("T-855 Startlauf: eingebettet ebenso",
    JSON.stringify(heile("Actor", { effects: [{ _id: "e", changes: [fx("img", MIT)] }] })), "{}")

  /*
   * Die Anzeige: ein Gegenstand mit schluesselfreiem Bild bekommt vorbereitet
   * die Toradresse von heute. Ohne diesen Weg braeche das Bild, sobald das
   * Netz schreibt (Bestandspflicht).
   */
  class Gegenstand {
    static schema = schema(["img"])
    get documentName() { return "Item" }
    constructor(img) { this._source = { img } }
    prepareBaseData() { this.img = this._source.img }
    reset() { resets++; this.prepareBaseData() }
  }
  globalThis.CONFIG = { ...globalThis.CONFIG, Item: { documentClass: Gegenstand }, User: { documentClass: Gegenstand } }
  installStreamLeinwand()
  const g = new Gegenstand(OHNE)
  g.prepareBaseData()
  gleich("B1 Anzeige, Gegenstand: vorbereitet die Toradresse", g.img, MIT)
  gleich("B1 Anzeige, Gegenstand: _source bleibt schluesselfrei", g._source.img, OHNE)
  const altWelt = { items: game.items, tables: game.tables, macros: game.macros, users: game.users,
    journal: game.journal, cards: game.cards, messages: game.messages }
  game.scenes = []
  game.items = [new Gegenstand(OHNE)]
  game.tables = [new Gegenstand(OHNE)]
  game.macros = [new Gegenstand(OHNE)]
  game.users = [new Gegenstand(OHNE)]
  // stre-T-802: dieselbe Liste wie der Startlauf, also auch Tagebuch, Karten, Nachrichten.
  game.journal = [new Gegenstand(OHNE)]
  game.cards = [new Gegenstand(OHNE)]
  game.messages = [new Gegenstand(OHNE)]
  const sieben = [game.items, game.tables, game.macros, game.users, game.journal, game.cards, game.messages].map((s) => s[0])
  for (const d of sieben) d.prepareBaseData()
  for (const d of sieben) d.img = veraltet
  resets = 0; feuere(`${MODULE_ID}.${SETTING.key}`)
  gleich("B1 Schluesselwechsel: Gegenstaende, Tabellen, Makros, Nutzer, Tagebuch, Karten, Nachrichten neu vorbereitet",
    `${sieben.filter((d) => d.img === MIT).length} ${resets}`, "7 0")
  Object.assign(game, altWelt)

  game.scenes = altScenes
  globalThis.Hooks = altHooks
  globalThis.CONFIG = altConfig
}

console.log(`\n${aussagen} Aussagen, ${gruen} gruen, ${rot} rot`)
/*
 * Von Hand nachgezogen, siehe Kopf. Weicht die gezaehlte Zahl ab, ist der Lauf
 * mittendrin gestorben oder ein Block ist still weggefallen.
 */
const ERWARTET = 361
if (aussagen !== ERWARTET) {
  console.log(`ROT  erwartet ${ERWARTET} Aussagen, gezaehlt ${aussagen}`)
  process.exit(1)
}
process.exit(rot ? 1 : 0)
