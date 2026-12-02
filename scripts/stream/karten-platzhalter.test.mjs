// stre-T-785 Nachbesserung (aufgegangen: stre-T-786): Ein Gegenstand, der im
// Stream-Modus installiert wurde, traegt seine Klappkarten nur am Tor. Fehlt
// spaeter die Kartenliste (kein Schluessel, kein Netz, Abweisung, Offline-
// Ersatz), faellt das Blatt auf den oertlichen Pfad zurueck, und dort liegt
// keine Datei. Bisher entfernte das Template die Kachel dann still. Jetzt
// zeigt es eine gesperrte Karte, und zwar NUR dort, wo die Karte nachweislich
// existiert: wo der gespeicherte Wert eine Toradresse ist.
//
// Gefahren werden der echte Installer (importItemToCompendium) und der echte
// Kartenweg (karteFuerBlatt mit beneosCloudCardPaths, wie die beiden Blaetter).
// Die Kachelklasse sagt, was der Kunde sieht:
//   tor          das Torbild
//   platte       die oertliche Datei
//   platzhalter  die Datei fehlt, das Template schaltet auf die gesperrte Karte
//   entfernt     die Datei fehlt, das Template entfernt die Kachel (altes Verhalten)
//   keine        es gibt keine Kachel
import { existsSync, readFileSync } from "node:fs"

const { pruefstand, installiereFoundry } = await import("../../tools/lib/foundry-attrappe.mjs")
const { SETTING, GATE_DEFAULT_BASE } = await import("./stream-settings.mjs")
const { kartenVergessen, karteFuerBlatt, KARTE_GESPERRT } = await import("./stream-karten.mjs")
const { beneosCloudCardPaths } = await import("../loot/loot-schema.mjs")
const { gleich, struktur, abschnitt, ende } = pruefstand("stre-T-785 gesperrte Klappkarte statt leerer Kachel")

const K = "0163_blastcharge_boots"
const echterAbruf = globalThis.fetch
const lage = { platte: new Set(), netz: "ok", dokument: null, ohneRueckseite: false }

/** Das Kompendium, wie insKompendiumImportieren() (ab 14.4.14) es liest. */
function stelleKompendium() {
  class Basis { importDocument(doc, o) { return this.importDocument(doc, o) } }
  class Kompendium extends Basis { _prepareImportDocument() {} }
  foundry.documents = { ...(foundry.documents ?? {}), collections: { CompendiumCollection: Kompendium } }
}

function welt({ modus, schluessel = "pruefschluessel" }) {
  installiereFoundry({ einstellungen: {
    [SETTING.key]: schluessel, [SETTING.base]: GATE_DEFAULT_BASE, [SETTING.mode]: true,
    [SETTING.installMode]: modus } })
  game.system = { id: "dnd5e" }
  game.beneos = { databaseHolder: {} }
  game.packs = new Map([["world.beneos_module_items", { getIndex: async () => [], configure: async () => {},
    importDocument: async (doc) => { lage.dokument = doc; return {} } }]])
  stelleKompendium()
  foundry.applications.apps = { FilePicker: { implementation: {
    createDirectory: async () => {},
    upload: async (_q, ordner, datei) => { lage.platte.add(`${ordner}/${datei.name}`); return { path: `${ordner}/${datei.name}` } },
  } } }
  CONFIG.Item = { documentClass: class { constructor(d) { Object.assign(this, d) } } }
  const seite = (r) => ({ pfad: `${K}-${r}.webp`, breite: 1439, hoehe: 2070, bytes: 1000, sha256: "a".repeat(64) })
  globalThis.fetch = async (adresse, o) => {
    const a = String(adresse)
    if (a.startsWith("data:")) return echterAbruf(adresse, o)
    if (o?.method === "HEAD") {
      const p = a.split("?")[0]
      const ok = [...lage.platte].some((x) => p.endsWith(`/${x}`))
      return { ok, status: ok ? 200 : 404, headers: new Map([["content-type", "image/webp"], ["content-length", "5000"]]) }
    }
    if (a.endsWith("/_karten.json")) {
      if (lage.netz === "aus") throw new TypeError("Failed to fetch")
      if (lage.netz === "abgewiesen") return { ok: true, status: 200, headers: new Map([["x-beneos-denied", "1"]]), json: async () => ({}) }
      if (lage.netz === "ersatz") return { ok: true, status: 200, headers: new Map([["x-beneos-offline", "1"]]), json: async () => ({}) }
      return { ok: true, status: 200, headers: new Map(), json: async () => ({ karten: {
        front: seite("front"), back: lage.ohneRueckseite ? null : seite("back"), icon: seite("icon") } }) }
    }
    return { ok: false, status: 404, headers: new Map(), json: async () => null }
  }
}

function katalog() {
  const bild = (filename) => ({ filename, image64: "QUJD" })
  const alt = `beneos_assets/beneos_items/${K}`
  return { [K]: {
    itemJSON: { name: "Blastcharge Boots", type: "loot", img: "", system: { description: { value: "" } }, effects: [],
      flags: { "beneos-module": { loot: { render: {
        frontCardWebp: `${alt}/${K}-front.webp`, backCardWebp: `${alt}/${K}-back.webp`, iconWebp: `${alt}/${K}-icon.webp` } } } } },
    itemImage: { front: bild(`${K}-front.webp`), back: bild(`${K}-back.webp`), icon: bild(`${K}-icon.webp`) },
  } }
}

welt({ modus: "stream" })
const { BeneosCloud } = await import("../beneos_cloud.js")
const { BeneosUtility } = await import("../beneos_utility.js")
BeneosUtility.ensureBeneosFolderPath = async () => null
BeneosUtility.getSourceBucket = () => "x"
BeneosUtility.getFolderBucket = () => "SRD"

async function installiere(modus) {
  welt({ modus }); lage.platte = new Set(); lage.netz = "ok"; lage.ohneRueckseite = false; kartenVergessen()
  const w = console.warn, e = console.error, l = console.log
  console.warn = () => {}; console.error = () => {}; console.log = () => {}
  try { await new BeneosCloud().importItemToCompendium(katalog(), null, true) } finally { console.warn = w; console.error = e; console.log = l }
  return lage.dokument
}

/** Was die Kachel zeigt, und welchen Platzhalter das Template mitbekommt. */
async function kachel(dokument, rolle) {
  const render = dokument.flags["beneos-module"].loot.render
  const item = { getFlag: (s, k) => (s === "world" && k === "beneos" ? { itemKey: K } : undefined) }
  const oertlich = beneosCloudCardPaths(item)
  kartenVergessen()
  const r = await karteFuerBlatt(render[`${rolle}CardWebp`] || null, oertlich[rolle], rolle)
  let klasse
  if (!r.src) klasse = "keine"
  else if (/^https?:\/\//.test(r.src) && r.src.includes("/l/")) klasse = "tor"
  else if (lage.platte.has(r.src)) klasse = "platte"
  else klasse = r.platzhalter ? "platzhalter" : "entfernt"
  return { klasse, platzhalter: r.platzhalter ?? null }
}

abschnitt("Installation im Stream-Modus")
const doc = await installiere("stream")
gleich("auf der Platte liegt nach der Installation nur das Icon",
  [...lage.platte].map((p) => p.split("/").pop()).sort().join(","), `${K}-icon.webp`)

for (const [fall, opt, soll] of [
  ["G0 download, Schluessel und Liste da", { netz: "ok" }, "tor"],
  ["R1 download, kein Schluessel", { schluessel: "", netz: "ok" }, "platzhalter"],
  ["R2 download, kein Netz", { netz: "aus" }, "platzhalter"],
  ["R3 download, Tor weist ab (Abo beendet)", { netz: "abgewiesen" }, "platzhalter"],
  ["R4 stream, Tor weist ab (Abo beendet)", { netz: "abgewiesen", modus: "stream" }, "platzhalter"],
  ["R5 stream, Offline-Ersatzantwort", { netz: "ersatz", modus: "stream" }, "platzhalter"],
]) {
  abschnitt(fall)
  const platte = lage.platte
  welt({ modus: opt.modus || "download", schluessel: opt.schluessel ?? "pruefschluessel" })
  lage.platte = platte; lage.netz = opt.netz
  const kurz = fall.split(" ")[0]
  for (const rolle of ["front", "back"]) {
    const ist = await kachel(doc, rolle)
    gleich(`${kurz} ${rolle} zeigt ${soll}`, ist.klasse, soll)
    // Auch das Torbild bekommt den Platzhalter mit: bricht das Laden spaeter
    // ab, schaltet das Template auf die gesperrte Karte statt zu entfernen.
    gleich(`${kurz} ${rolle} traegt den Platzhalter fuer einen Ladefehler`, ist.platzhalter, KARTE_GESPERRT)
  }
}

abschnitt("F1 die Liste sagt: diese Rueckseite gibt es nicht")
welt({ modus: "download" }); lage.netz = "ok"; lage.ohneRueckseite = true
{
  const ist = await kachel(doc, "back")
  gleich("F1 back faellt weg", ist.klasse, "keine")
  gleich("F1 back ohne Platzhalter", ist.platzhalter, null)
}

abschnitt("Installation im download-Modus (oertliche Pfade, altes Verhalten)")
const docD = await installiere("download")
welt({ modus: "download", schluessel: "" }); lage.netz = "aus"
for (const rolle of ["front", "back"]) {
  const ist = await kachel(docD, rolle)
  gleich(`D0 ${rolle} kommt von der Platte`, ist.klasse, "platte")
}
lage.platte.delete(`beneos_assets/cloud/items/${K}/${K}-back.webp`)
{
  // L1: OP-PRJ-139 zaehlt Eintraege ohne Rueckseite. Ein oertlicher Pfad sagt
  // nicht, dass es die Karte gibt; eine gesperrte Karte waere dort falsch.
  const ist = await kachel(docD, "back")
  gleich("L1 oertliche Rueckseite fehlt: Kachel wird entfernt, kein Platzhalter", ist.klasse, "entfernt")
}
globalThis.fetch = echterAbruf

abschnitt("Templates und Aufrufer")
const lies = (p) => readFileSync(new URL(p, import.meta.url), "utf8")
const umschaltung = /onerror="if \(this\.dataset\.platzhalter && !this\.dataset\.gesperrt\) \{ this\.dataset\.gesperrt = '1'; this\.classList\.add\('beneos-karte-gesperrt'\); this\.src = this\.dataset\.platzhalter \} else \{ ([^"]+) \}"/g
for (const [datei, alt] of [
  ["../../templates/loot/item-sheet-extras.hbs", "this.closest('figure')?.remove()"],
  ["../../templates/codex2/companion-flipper.hbs", "this.remove()"],
]) {
  const text = lies(datei)
  const name = datei.split("/").pop()
  struktur(`${name}: Vorderseite reicht den Platzhalter ans Bild`, text.includes(`data-platzhalter="{{frontPlatzhalter}}"`), true)
  struktur(`${name}: Rueckseite reicht den Platzhalter ans Bild`, text.includes(`data-platzhalter="{{backPlatzhalter}}"`), true)
  const treffer = [...text.matchAll(umschaltung)]
  struktur(`${name}: beide Bilder schalten bei einem Ladefehler um`, treffer.length, 2)
  struktur(`${name}: ohne Platzhalter bleibt das alte Verhalten`, treffer.every((t) => t[1] === alt), true)
}
for (const datei of ["../loot/item-sheet-extender.mjs", "../codex2/item-companion.mjs"]) {
  const text = lies(datei)
  const name = datei.split("/").pop()
  struktur(`${name}: reicht den Platzhalter der Vorderseite durch`, /frontPlatzhalter:\s*vorne\.platzhalter/.test(text), true)
  struktur(`${name}: reicht den Platzhalter der Rueckseite durch`, /backPlatzhalter:\s*hinten\.platzhalter/.test(text), true)
}
const svgPfad = new URL("../../ui/beneos_card_locked.svg", import.meta.url)
struktur("die gesperrte Karte liegt im Modul", existsSync(svgPfad), true)
const svg = existsSync(svgPfad) ? readFileSync(svgPfad, "utf8") : ""
struktur("die gesperrte Karte traegt keinen lesbaren Text", /<text[\s>]/.test(svg), false)
struktur("die gesperrte Karte ist hochkant wie die Klappkarte", /viewBox="0 0 144 207"/.test(svg), true)
struktur("der Pfad der Konstante zeigt auf die Datei im Modul", KARTE_GESPERRT, "modules/beneos-module/ui/beneos_card_locked.svg")
ende()
