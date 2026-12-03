/**
 * beute-pruefung.test.mjs
 *
 * Gegenprobe zur Vollstaendigkeitspruefung nach der Installation eines
 * Gegenstands oder Zaubers (stre-T-785). Laeuft ohne Foundry und ohne Netz:
 *
 *   node scripts/stream/beute-pruefung.test.mjs
 *
 * Rueckgabewert 0 heisst alle Faelle gruen, 1 heisst mindestens einer rot.
 *
 * WARUM DIESER PRUEFSATZ. Im Streambetrieb laedt der Item-Installer eine
 * Kartenseite, die am Tor liegt, nicht auf die Platte. Die Pruefung danach
 * verlangte trotzdem Icon, Vorder- und Rueckseite auf der Platte, meldete
 * "2/3 aspect(s) missing", und der Reparaturlauf lud beide Seiten doch noch
 * herunter. Die Pruefung darf nur fordern, was der Installer auf die Platte
 * geschrieben hat.
 *
 * Der zweite Wert ist der Downloadbetrieb: dort liegt nichts am Tor, und alle
 * drei Dateien bleiben gefordert und reparierbar. Zauber haben keinen
 * Streamzweig, fuer sie aendert sich nichts.
 */
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { dirname, join } from "node:path"

import { beuteErwartung } from "./beute-pruefung.mjs"
import { pruefstand } from "../../tools/lib/foundry-attrappe.mjs"

const { gleich, struktur, abschnitt, ende } = pruefstand("beute-pruefung, Erwartungsliste nach der Installation")

const BILD = {
  icon: { filename: "0163_blastcharge_boots-icon.webp" },
  front: { filename: "0163_blastcharge_boots-front.webp" },
  back: { filename: "0163_blastcharge_boots-back.webp" },
}

/** Fehlende Labels, wenn auf der Platte nur `platte` liegt (wie die Pruefung zaehlt). */
function fehlend(kind, amTor, platte) {
  const liste = beuteErwartung(kind, "0163_blastcharge_boots", BILD, { amTor })
  return liste.filter((e) => !platte.includes(e.label)).map((e) => e.label).join(",")
}
const labels = (kind, amTor) => beuteErwartung(kind, "k", BILD, { amTor }).map((e) => e.label).join(",")

abschnitt("A: Gegenstand im Streambetrieb, beide Seiten am Tor")
gleich("A erwartet nur das Icon", labels("item", ["front", "back"]), "icon")
gleich("A meldet nichts, wenn nur das Icon auf der Platte liegt", fehlend("item", ["front", "back"], ["icon"]), "")

abschnitt("B: Gegenstand im Downloadbetrieb (zweiter Wert, bleibt wie vorher)")
gleich("B erwartet icon, front, back", labels("item", []), "icon,front,back")
gleich("B ohne Angabe amTor erwartet ebenfalls alle drei", beuteErwartung("item", "k", BILD).map((e) => e.label).join(","), "icon,front,back")
gleich("B meldet fehlende Seiten weiter", fehlend("item", [], ["icon"]), "front,back")
gleich("B vollstaendig meldet nichts", fehlend("item", [], ["icon", "front", "back"]), "")
const b = beuteErwartung("item", "0163_blastcharge_boots", BILD, { amTor: [] })
gleich("B Ordner der Gegenstaende", b[1].folder, "beneos_assets/cloud/items/0163_blastcharge_boots")
gleich("B Dateiname aus dem Katalog", b[1].file, "0163_blastcharge_boots-front.webp")
gleich("B traegt die Bilddaten fuer die Reparatur", b[2].data, BILD.back)
gleich("B Rueckfallname ohne Katalogangabe", beuteErwartung("item", "k", null)[0].file, "k-icon.webp")

abschnitt("C: Teilfall, nur die Vorderseite am Tor")
gleich("C erwartet icon und back", labels("item", ["front"]), "icon,back")
gleich("C meldet die fehlende Rueckseite", fehlend("item", ["front"], ["icon"]), "back")

abschnitt("D: Zauber, Stream und Download gleich")
gleich("D Zauber mit amTor erwartet weiter alle drei", labels("spell", ["front", "back"]), "icon,front,back")
gleich("D Zauber ohne amTor erwartet alle drei", labels("spell", []), "icon,front,back")
gleich("D Ordner der Zauber", beuteErwartung("spell", "k", BILD)[0].folder, "beneos_assets/cloud/spells/k")

abschnitt("E: Icon fehlt im Streambetrieb")
gleich("E das Icon wird nie dem Tor zugeschlagen", labels("item", ["icon", "front", "back"]), "icon")
gleich("E fehlendes Icon wird gemeldet", fehlend("item", ["front", "back"], []), "icon")

abschnitt("Andere Arten")
gleich("Kreatur liefert hier keine Erwartung", beuteErwartung("token", "k", BILD).length, 0)

// ===========================================================================
abschnitt("Gefahren: Item-Installer durch Pruefung und Reparaturlauf")
/*
 * Die Quelltextproben unten sehen nur, ob die Rufstelle so dasteht. Dieser
 * Abschnitt faehrt `importItemToCompendium` gegen gestellte Teile bis durch
 * `_beneosValidateInstalledAsset()` und `_beneosRepairMissingAspects()`: der
 * FilePicker schreibt mit, was hochgeladen wird, und die HEAD-Probe der
 * Pruefung antwortet aus genau dieser Menge. Ein verlorener Upload wird
 * gestellt, indem eine Datei beim ersten Mal nicht auf der Platte ankommt.
 * Vorlage war die Probe aus dem Kalt-Review zu stre-T-785.
 */
const { installiereFoundry } = await import("../../tools/lib/foundry-attrappe.mjs")
const { SETTING, GATE_DEFAULT_BASE } = await import("./stream-settings.mjs")
const { kartenVergessen } = await import("./stream-karten.mjs")
const K = "0042_longsword_of_dawn"
const echterAbruf = globalThis.fetch
const lauf = { hochgeladen: [], platte: new Set(), warn: [], verliere: new Set(), karten: null }

/**
 * Das Kompendium, wie `insKompendiumImportieren()` (MO-096) es liest. Ab 14.4.14
 * geht der Installer nicht mehr ueber `pack.importDocument`, sondern fragt
 * `foundry.documents.collections.CompendiumCollection`. Ohne diese Attrappe
 * wirft der Import einen TypeError, und Pruefung und Reparatur laufen nie.
 * Der V14-Weg reicht an das `importDocument` des Packs durch, also bleibt
 * der Lauf auf beiden Staenden derselbe.
 */
function stelleKompendium() {
  class Basis { importDocument(doc, o) { return this.importDocument(doc, o) } }
  class Kompendium extends Basis { _prepareImportDocument() {} }
  foundry.documents = { ...(foundry.documents ?? {}), collections: { CompendiumCollection: Kompendium } }
}

function stelleLauf({ streamt, amTorFehlt = [], verliere = [] }) {
  installiereFoundry({ einstellungen: { [SETTING.key]: "pruefschluessel", [SETTING.base]: GATE_DEFAULT_BASE, [SETTING.mode]: streamt } })
  game.system = { id: "dnd5e" }
  game.beneos = { databaseHolder: {} }
  game.packs = new Map([["world.beneos_module_items", { getIndex: async () => [], configure: async () => {}, importDocument: async () => ({}) }]])
  stelleKompendium()
  foundry.applications.apps = { FilePicker: { implementation: {
    createDirectory: async () => {},
    upload: async (_q, ordner, datei) => {
      lauf.hochgeladen.push(datei.name.replace(`${K}-`, ""))
      if (lauf.verliere.has(datei.name)) lauf.verliere.delete(datei.name)
      else lauf.platte.add(`/${ordner}/${datei.name}`)
      return { path: `${ordner}/${datei.name}` }
    },
  } } }
  CONFIG.Item = { documentClass: class { constructor(d) { Object.assign(this, d) } } }
  lauf.hochgeladen = []; lauf.platte = new Set(); lauf.warn = []
  lauf.verliere = new Set(verliere.map((r) => `${K}-${r}.webp`))
  const seite = (r) => (amTorFehlt.includes(r) ? null
    : { pfad: `${K}-${r}.webp`, breite: 1, hoehe: 1, bytes: 1000, sha256: "a".repeat(64) })
  lauf.karten = { karten: { front: seite("front"), back: seite("back"), icon: seite("icon") } }
  globalThis.fetch = async (adresse, o) => {
    const a = String(adresse)
    if (a.startsWith("data:")) return echterAbruf(adresse, o)
    if (o?.method === "HEAD") {
      const p = a.split("?")[0]
      const ok = [...lauf.platte].some((x) => p.endsWith(x))
      return { ok, status: ok ? 200 : 404, headers: new Map([["content-type", "image/webp"], ["content-length", "5000"]]) }
    }
    if (a.endsWith("/_karten.json")) return { ok: true, status: 200, headers: new Map(), json: async () => lauf.karten }
    return { ok: false, status: 404, headers: new Map(), json: async () => null }
  }
}
function katalogEintrag() {
  const bild = (filename) => ({ filename, image64: "QUJD" })
  const alt = `beneos_assets/beneos_items/${K}`
  return { [K]: {
    itemJSON: { name: "Longsword of Dawn", type: "loot", img: "", system: { description: { value: "" } }, effects: [],
      flags: { "beneos-module": { loot: { render: {
        frontCardWebp: `${alt}/${K}-front.webp`, backCardWebp: `${alt}/${K}-back.webp`, iconWebp: `${alt}/${K}-icon.webp` } } } } },
    itemImage: { front: bild(`${K}-front.webp`), back: bild(`${K}-back.webp`), icon: bild(`${K}-icon.webp`) },
  } }
}

stelleLauf({ streamt: true })
const { BeneosCloud } = await import("../beneos_cloud.js")
const { BeneosUtility } = await import("../beneos_utility.js")
BeneosUtility.ensureBeneosFolderPath = async () => null
BeneosUtility.getSourceBucket = () => "x"
BeneosUtility.getFolderBucket = () => "SRD"

async function fahre(optionen) {
  stelleLauf(optionen)
  kartenVergessen()
  const cloud = new BeneosCloud()
  const warnAlt = console.warn, fehlerAlt = console.error
  console.warn = (...a) => lauf.warn.push(a.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(" "))
  console.error = () => {}
  let wurf = null
  try { await cloud.importItemToCompendium(katalogEintrag(), null, true) } catch (e) { wurf = String(e?.message || e) }
  finally { console.warn = warnAlt; console.error = fehlerAlt }
  const pruefung = lauf.warn.filter((w) => w.includes("Post-install validation"))
  return {
    hoch: lauf.hochgeladen.join(","),
    fehler: cloud.importErrors.length,
    pruefung: pruefung.map((w) => /missing (\d+\/\d+)/.exec(w)?.[1]).join(","),
    repariert: lauf.warn.filter((w) => w.includes("Repair pass recovered")).length,
    wurf,
  }
}

{
  const r = await fahre({ streamt: true })
  gleich("Lauf A Stream, beide Seiten am Tor: nur das Icon geht hoch", r.hoch, "icon.webp")
  gleich("Lauf A keine Pruefwarnung", r.pruefung, "")
  gleich("Lauf A keine Reparatur", r.repariert, 0)
  gleich("Lauf A kein Installfehler", r.fehler, 0)
  gleich("Lauf A wirft nicht", r.wurf, null)
}
{
  const r = await fahre({ streamt: false, verliere: ["front"] })
  gleich("Lauf B Download: alle drei gehen hoch, front wird repariert", r.hoch, "front.webp,back.webp,icon.webp,front.webp")
  gleich("Lauf B Pruefung zaehlt weiter gegen drei", r.pruefung, "1/3")
  gleich("Lauf B Reparatur meldet sich", r.repariert, 1)
  gleich("Lauf B nach der Reparatur kein Installfehler", r.fehler, 0)
}
{
  const r = await fahre({ streamt: false })
  gleich("Lauf B2 Download vollstaendig: drei Uploads, keine Warnung", `${r.hoch}|${r.pruefung}|${r.repariert}`, "front.webp,back.webp,icon.webp||0")
}
{
  const r = await fahre({ streamt: true, amTorFehlt: ["back"], verliere: ["back"] })
  gleich("Lauf C Rueckseite fehlt am Tor: back und icon gehen hoch, back wird repariert", r.hoch, "back.webp,icon.webp,back.webp")
  gleich("Lauf C Pruefung zaehlt gegen zwei", r.pruefung, "1/2")
  gleich("Lauf C nach der Reparatur kein Installfehler", r.fehler, 0)
}
{
  const r = await fahre({ streamt: true, verliere: ["icon"] })
  gleich("Lauf E Stream, Icon verloren: wird gemeldet und repariert", `${r.hoch}|${r.pruefung}|${r.repariert}`, "icon.webp,icon.webp|1/1|1")
}
globalThis.fetch = echterAbruf

// ===========================================================================
abschnitt("Rufstellen in beneos_cloud.js")
const hier = dirname(fileURLToPath(import.meta.url))
const code = readFileSync(join(hier, "..", "beneos_cloud.js"), "utf8").split(/\r?\n/).filter((z) => {
  const k = z.trimStart()
  return k !== "" && k[0] !== "*" && !k.startsWith("//") && !k.startsWith("/*")
}).join("\n")

struktur("die Pruefung baut die Beute-Erwartung aus beuteErwartung",
  /expected\.push\(\.\.\.beuteErwartung\(kind, key, source, \{ amTor \}\)\)/.test(code), true)
struktur("die Pruefung nimmt amTor als Option mit Vorgabe leer",
  /async function _beneosValidateInstalledAsset\(kind, key, source = 1, \{[^}]*amTor = \[\][^}]*\} = \{\}\)/.test(code), true)
struktur("der Item-Installer reicht die gestreamten Seiten weiter",
  /_beneosValidateInstalledAsset\("item", itemKey, itemData\?\.itemImage, \{\s*amTor: \[frontStreamt && "front", backStreamt && "back"\]\.filter\(Boolean\)\s*\}\)/.test(code), true)
struktur("der Zauber-Installer reicht nichts weiter",
  /_beneosValidateInstalledAsset\("spell", [^)]*\)/.exec(code)?.[0].includes("amTor"), false)
struktur("die alte feste Liste ohne Weiche ist weg",
  /for \(const aspect of \["icon", "front", "back"\]\)/.test(code), false)

ende()
