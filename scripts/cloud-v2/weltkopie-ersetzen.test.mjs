/**
 * weltkopie-ersetzen.test.mjs
 *
 * MO-172 und MO-169: Eine Neuinstallation eines Items oder Zaubers hinterlaesst
 * keine zweite alte Fassung, weder im Kompendium noch in der Welt. Ohne Foundry
 * und ohne Netz, mit dem echten Installer aus beneos_cloud.js:
 *
 *   node scripts/cloud-v2/weltkopie-ersetzen.test.mjs
 *
 * Kompendium: der alte Eintrag wird ueber den Schluessel erkannt (Flag, dann
 * Registry, dann Name und Bild nur ohne Beneos-Flag), nicht nur ueber Name und
 * Bild. Welt: eine vorhandene Kopie mit demselben Schluessel wird an Ort und
 * Stelle aktualisiert; eine umbenannte bleibt unberuehrt und wird gemeldet.
 */
import { pruefstand, installiereFoundry, meldungen } from "../../tools/lib/foundry-attrappe.mjs"

const { gleich, abschnitt, ende } = pruefstand("weltkopie-ersetzen, Neuinstallation ohne Dublette")

// ---------------------------------------------------------------- Attrappen

const kopie = (x) => JSON.parse(JSON.stringify(x))
let zaehler = 0
const neueKennung = () => `neu${String(++zaehler).padStart(13, "0")}`

/** Ein Dokument mit den Methoden, die Installer und Aktualisierung rufen. */
class Dokument {
  constructor(daten) {
    this._daten = kopie(daten)
    this._daten.flags ??= {}
    this._effekte = new Map((this._daten.effects ?? []).map((e) => [e._id, e]))
    this.aenderungen = []
  }
  get id() { return this._daten._id }
  get uuid() { return `Item.${this._daten._id}` }
  get name() { return this._daten.name }
  get img() { return this._daten.img }
  get type() { return this._daten.type }
  get system() { return this._daten.system }
  get flags() { return this._daten.flags }
  get folder() { return this._daten.folder ? { id: this._daten.folder } : null }
  getFlag(bereich, key) { return this._daten.flags?.[bereich]?.[key] }
  async setFlag(bereich, key, wert) {
    const alt = this._daten.flags[bereich]?.[key]
    this._daten.flags[bereich] ??= {}
    this._daten.flags[bereich][key] = (wert && typeof wert === "object") ? { ...(alt ?? {}), ...kopie(wert) } : wert
    return this
  }
  async update(daten, optionen = {}) {
    if (lauf.veto && optionen.recursive === false) return undefined
    if (lauf.sigWurf && "flags.world.beneos.contentSignature" in daten) throw new Error("update refused (Attrappe)")
    this.aenderungen.push({ daten: kopie(daten), optionen })
    for (const [k, v] of Object.entries(daten)) {
      if (k.includes(".")) {
        const teile = k.split(".")
        const ziel = teile.slice(0, -1).reduce((o, t) => (o[t] ??= {}), this._daten)
        ziel[teile.at(-1)] = kopie(v)
        continue
      }
      // Wie Foundry: ohne `recursive: false` werden Objekte zusammengefuehrt.
      const mischen = optionen.recursive !== false && v && typeof v === "object" && !Array.isArray(v)
      this._daten[k] = mischen ? { ...this._daten[k], ...kopie(v) } : kopie(v)
    }
    return this
  }
  toObject() { return { ...kopie(this._daten), effects: kopie([...this._effekte.values()]) } }
  getEmbeddedCollection() {
    const liste = [...this._effekte.keys()].map((id) => ({ id }))
    liste.has = (id) => this._effekte.has(id)
    return liste
  }
  async deleteEmbeddedDocuments(_typ, ids) { for (const id of ids) this._effekte.delete(id) }
  async createEmbeddedDocuments(_typ, daten) { if (lauf.effektWurf) throw new Error("effects refused (Attrappe)"); for (const d of daten) this._effekte.set(d._id, kopie(d)) }
}

/** Kompendium mit Index; Flags stehen nur im Index, wenn sie erbeten werden. */
function stellePack(eintraege) {
  const docs = new Map(eintraege.map((e) => [e._id, new Dokument(e)]))
  let mitFlags = false
  const index = () => [...docs.values()].map((d) => ({ _id: d.id, name: d.name, img: d.img, ...(mitFlags ? { flags: kopie(d.flags) } : {}) }))
  return {
    docs,
    geloescht: [],
    async getIndex({ fields = [] } = {}) {
      mitFlags ||= fields.includes("flags.world.beneos")
      return index()
    },
    async configure() {},
    index: { has: (id) => docs.has(id) },
    // Wie V14: die Kennung bleibt, ein Dokument mit derselben wird ueberschrieben.
    async importDocument(doc, optionen = {}) {
      if (lauf.importWurf) throw new Error("import refused (Attrappe)")
      const daten = kopie(doc)
      if (optionen.keepId === false || !daten._id) daten._id = neueKennung()
      const neu = new Dokument(daten)
      docs.set(neu.id, neu)
      return neu
    },
  }
}

const lauf = { welt: new Map(), pack: null, loeschWurf: false, registryGespeichert: null }

function stelleLauf({ kompendium = [], welt = [], registry = null, art = "item", bogen = null } = {}) {
  installiereFoundry({ einstellungen: {} })
  meldungen.length = 0
  game.system = { id: "dnd5e" }
  game.beneos = { databaseHolder: {} }
  // Ein Item auf einem Charakterbogen, das der Lauf nicht anfassen darf.
  game.actors = bogen ? [{ items: [bogen] }] : []
  lauf.pack = stellePack(kompendium)
  const packName = art === "spell" ? "world.beneos_module_spells" : "world.beneos_module_items"
  game.packs = new Map([[packName, lauf.pack]])
  class Basis { importDocument(doc, o) { return this.importDocument(doc, o) } }
  class Kompendium extends Basis { _prepareImportDocument() {} }
  foundry.documents = { collections: { CompendiumCollection: Kompendium } }
  foundry.applications.apps = { FilePicker: { implementation: { createDirectory: async () => {}, upload: async () => ({ path: "x" }) } } }
  CONFIG.Item = { documentClass: class { constructor(d) { Object.assign(this, d) } } }
  lauf.welt = new Map(welt.map((w) => [w._id, new Dokument(w)]))
  const werte = () => [...lauf.welt.values()]
  game.items = {
    // Wie die Collection von Foundry: die Iteration liefert die Dokumente.
    [Symbol.iterator]: () => werte()[Symbol.iterator](),
    find: (f) => werte().find(f),
    filter: (f) => werte().filter(f),
    get: (id) => lauf.welt.get(id),
    async importFromCompendium(pack, id, daten = {}) {
      const neu = new Dokument({ ...pack.docs.get(id).toObject(), ...daten, _id: neueKennung() })
      lauf.welt.set(neu.id, neu)
      return neu
    },
  }
  globalThis.Item = { deleteDocuments: async (ids) => {
    if (lauf.loeschWurf) throw new Error("delete refused (Attrappe)")
    lauf.pack.geloescht.push(...ids)
    for (const id of ids) lauf.pack.docs.delete(id)
  } }
  globalThis.fetch = async (adresse) => ({ ok: true, status: 200, headers: new Map([["content-type", "image/webp"], ["content-length", "5000"]]), blob: async () => new Blob(["x"]), json: async () => null })
  BeneosUtility.beneosItems = registry?.item ?? {}
  BeneosUtility.beneosSpells = registry?.spell ?? {}
}

installiereFoundry({ einstellungen: {} })
globalThis.Item = {}
const { BeneosCloud } = await import("../beneos_cloud.js")
const { BeneosUtility } = await import("../beneos_utility.js")
const { platzhalterAdresse, BEUTE_PRAEFIX } = await import("../stream/stream-settings.mjs")
const { unveraenderteKopie } = await import("./neuinstallation.mjs")
BeneosUtility.ensureBeneosFolderPath = async () => ({ id: "standardordner" })
BeneosUtility.getSourceBucket = () => "x"
BeneosUtility.getFolderBucket = () => "SRD"

const K = "0094_test_blade"
const BILD = (art) => `beneos_assets/cloud/${art}s/${K}/${K}-icon.webp`

/** Die neue Fassung aus dem Katalog. */
function katalog(art, { name = "Blade of Dawn", signatur = "sig-neu", flags = {}, kennung } = {}) {
  const bild = (filename) => ({ filename, image64: "QUJD" })
  const json = { name, type: art === "spell" ? "spell" : "loot", img: "", system: { description: { value: "new text" }, level: 1 },
    effects: [{ _id: "eff1", name: "Glow", img: "x.webp" }], flags: kopie(flags) }
  if (kennung) json._id = kennung
  const images = { front: bild(`${K}-front.webp`), back: bild(`${K}-back.webp`), icon: bild(`${K}-icon.webp`) }
  return art === "spell"
    ? { [K]: { spellJSON: json, spellImage: images, contentSignature: signatur } }
    : { [K]: { itemJSON: json, itemImage: images, contentSignature: signatur } }
}

/** Ein vorhandener Eintrag, Kompendium oder Welt. */
function alt(art, id, { name = "Blade of Dawn", img = BILD(art), schluessel = K, signatur = "sig-alt", flag = true, originalName, ordner = "eigener-ordner", extra = {} } = {}) {
  const feld = art === "spell" ? "spellKey" : "itemKey"
  const flags = flag ? { world: { beneos: { [feld]: schluessel, contentSignature: signatur, ...(originalName ? { originalName } : {}) } } } : {}
  return { _id: id, name, img, type: art === "spell" ? "spell" : "loot", folder: ordner, sort: 7, ownership: { default: 0, spieler: 3 },
    system: { description: { value: "old text" }, altesFeld: true }, flags: { ...flags, ...extra }, effects: [{ _id: "alteff", name: "Old" }] }
}

async function installiere(art) {
  const cloud = new BeneosCloud()
  // Die Sammelinstallation des Fensters setzt die Flag und ruft den Installer
  // ohne isBatch (bulk-lauf.mjs).
  if (lauf.batch) cloud.noWorldImport = true
  const eintrag = katalog(art, lauf.neu ?? {})
  const still = { w: console.warn, e: console.error, l: console.log }
  console.warn = () => {}; console.error = () => {}; console.log = () => {}
  let wurf = null
  try {
    if (art === "spell") await cloud.importSpellToCompendium(eintrag, null, false)
    else await cloud.importItemToCompendium(eintrag, null, false)
  } catch (f) { wurf = String(f?.stack || f?.message || f) }
  finally { console.warn = still.w; console.error = still.e; console.log = still.l }
  return wurf
}

const schluesselVon = (art, doc) => doc.getFlag("world", "beneos")?.[art === "spell" ? "spellKey" : "itemKey"]
const imPack = (art) => [...lauf.pack.docs.values()].filter((d) => schluesselVon(art, d) === K)
const inWelt = (art) => [...lauf.welt.values()].filter((d) => schluesselVon(art, d) === K)

async function fahre(art, lage) {
  lauf.neu = lage.neu
  lauf.batch = lage.batch
  lauf.loeschWurf = lage.loeschWurf === true
  lauf.importWurf = lage.importWurf === true
  lauf.effektWurf = lage.effektWurf === true
  lauf.veto = lage.veto === true
  lauf.sigWurf = lage.sigWurf === true
  stelleLauf({ ...lage, art })
  return installiere(art)
}

// ------------------------------------------------------------ MO-172, Kompendium

// Eintraege mit Stempel, wie der Installer sie seit MO-172 schreibt.
const gestempelt = (art, id, opts = {}) => alt(art, id, { originalName: opts.name ?? "Blade of Dawn", ...opts })

for (const art of ["item", "spell"]) {
  abschnitt(`MO-172 ${art}: alter Eintrag im Kompendium`)
  let wurf = await fahre(art, { neu: { name: "Blade of Dusk" }, kompendium: [gestempelt(art, "alt1")] })
  gleich(`${art} 1 neuer Name, alter Eintrag mit Stempel: wirft nicht`, wurf, null)
  gleich(`${art} 1 danach genau ein Eintrag mit dem Schluessel`, imPack(art).length, 1)

  await fahre(art, { kompendium: [gestempelt(art, "alt1", { img: "alt/pfad.webp" })] })
  gleich(`${art} 2 nur das Bild geaendert: genau ein Eintrag`, imPack(art).length, 1)

  const registry = { [art]: { [K]: { [art === "spell" ? "spellId" : "itemId"]: "altreg" } } }
  await fahre(art, { neu: { name: "Blade of Dusk" }, registry, kompendium: [alt(art, "altreg", { flag: false })] })
  gleich(`${art} 3 Altbestand ohne Flag, Registry: der alte Eintrag ist weg`, lauf.pack.docs.has("altreg"), false)

  await fahre(art, { kompendium: [gestempelt(art, "d1", { name: "Alt eins" }), gestempelt(art, "d2", { name: "Alt zwei" })] })
  gleich(`${art} 4 zwei alte Eintraege mit demselben Schluessel: beide weg`, imPack(art).length, 1)

  await fahre(art, { kompendium: [alt(art, "fremd", { schluessel: "0095_other" })] })
  gleich(`${art} 5 fremder Schluessel mit gleichem Name und Bild bleibt`, lauf.pack.docs.has("fremd"), true)

  await fahre(art, { kompendium: [alt(art, "eigen", { flag: false, name: "Mein Schwert" })] })
  gleich(`${art} 6 Eintrag ohne Flag mit anderem Namen bleibt`, lauf.pack.docs.has("eigen"), true)

  await fahre(art, {})
  gleich(`${art} 7 Erstinstallation loescht nichts`, lauf.pack.geloescht.length, 0)

  await fahre(art, { kompendium: [alt(art, "rueck", { flag: false })] })
  gleich(`${art} 8 Altbestand ohne Flag und Registry, gleicher Name und Bild: ersetzt`, lauf.pack.docs.has("rueck"), false)

  await fahre(art, { registry: { [art]: { [K]: { [art === "spell" ? "spellId" : "itemId"]: "reg-fremd" } } }, kompendium: [alt(art, "reg-fremd", { schluessel: "0095_other", name: "Anderes" })] })
  gleich(`${art} 9 Registry zeigt auf fremden Schluessel: bleibt`, lauf.pack.docs.has("reg-fremd"), true)

  await fahre(art, { kompendium: [alt(art, "ohne", { schluessel: "" })] })
  gleich(`${art} 11 Beneos-Flag ohne Schluessel, gleicher Name und Bild: bleibt`, lauf.pack.docs.has("ohne"), true)

  // Name und Bild gleich, damit auch die alte Suche loeschen wuerde.
  wurf = await fahre(art, { loeschWurf: true, kompendium: [alt(art, "alt1")] })
  gleich(`${art} 10 Loeschen scheitert: die Installation laeuft weiter`, wurf, null)
  gleich(`${art} 10 der neue Eintrag traegt den Schluessel`, imPack(art).some((d) => d.getFlag("world", "beneos").contentSignature === "sig-neu"), true)
}

// ------------------------------------------------------------ MO-169, Weltkopie

const HINWEIS = "BENEOS.Cloud.Notification.WorldCopyRenamed"
const hinweise = () => meldungen.filter((m) => m.text.startsWith(HINWEIS)).length

for (const art of ["item", "spell"]) {
  abschnitt(`MO-169 ${art}: Kopie in der Welt`)
  const bestand = () => ({ kompendium: [alt(art, "komp", {})], welt: [alt(art, "welt1", { originalName: "Blade of Dawn" })] })

  let wurf = await fahre(art, bestand())
  gleich(`${art} W1 wirft nicht`, wurf, null)
  gleich(`${art} W1 genau eine Kopie mit dem Schluessel`, inWelt(art).length, 1)
  const d = lauf.welt.get("welt1")
  gleich(`${art} W2 sie traegt die neue Signatur`, d?.getFlag("world", "beneos")?.contentSignature, "sig-neu")
  gleich(`${art} W2 neuer Text`, d?.system.description.value, "new text")
  gleich(`${art} W2 alte Systemfelder sind weg`, "altesFeld" in (d?.system ?? {}), false)
  gleich(`${art} W3 Kennung und Ordner bleiben`, `${d?.id}|${d?.folder?.id}`, "welt1|eigener-ordner")
  gleich(`${art} W3 Rechte bleiben`, d?.toObject().ownership.spieler, 3)
  gleich(`${art} W3 Effekte sind ersetzt`, d?.toObject().effects.map((e) => e._id).join(","), "eff1")
  gleich(`${art} W3 Name ist der der neuen Fassung`, d?.name, "Blade of Dawn")

  await fahre(art, { ...bestand(), welt: [alt(art, "welt1", { originalName: "Blade of Dawn", extra: { "midi-qol": { x: 1 } } })] })
  gleich(`${art} W4 Flags anderer Module bleiben`, lauf.welt.get("welt1")?.flags["midi-qol"]?.x, 1)

  await fahre(art, { ...bestand(), welt: [alt(art, "welt1"), alt(art, "anders", { schluessel: "0095_other" })] })
  gleich(`${art} W5 fremder Schluessel bleibt unveraendert`, lauf.welt.get("anders")?.aenderungen.length, 0)

  const eingebettet = new Dokument(alt(art, "bogen1"))
  await fahre(art, { ...bestand(), bogen: eingebettet })
  gleich(`${art} W6 Item auf dem Charakterbogen bleibt`, eingebettet.aenderungen.length, 0)

  await fahre(art, {})
  gleich(`${art} W7 Erstinstallation legt genau eine an`, inWelt(art).length, 1)
  gleich(`${art} W7 mit originalName`, inWelt(art)[0]?.getFlag("world", "beneos")?.originalName, "Blade of Dawn")

  await fahre(art, { ...bestand(), welt: [alt(art, "welt1", { name: "Grimbeard's Blade", originalName: "Blade of Dawn" })] })
  gleich(`${art} W8 umbenannte Kopie unberuehrt`, lauf.welt.get("welt1")?.aenderungen.length, 0)
  gleich(`${art} W8 keine zweite Kopie`, inWelt(art).length, 1)
  gleich(`${art} W8 der Lauf meldet es`, hinweise(), 1)

  // Umbenennung der neuen Fassung: der Vergleichsname kommt aus dem alten
  // Kompendiumseintrag, den nur die Schluesselsuche findet.
  const bekannt = { [art]: { [K]: { [art === "spell" ? "spellId" : "itemId"]: "komp" } } }
  await fahre(art, { neu: { name: "Blade of Dusk" }, registry: bekannt, kompendium: [alt(art, "komp")], welt: [alt(art, "welt1")] })
  gleich(`${art} W9 alte Kopie ohne originalName wird aktualisiert`, lauf.welt.get("welt1")?.name, "Blade of Dusk")
  gleich(`${art} W9 ohne Hinweis`, hinweise(), 0)

  await fahre(art, { neu: { name: "Blade of Dusk" }, registry: bekannt, kompendium: [alt(art, "komp")], welt: [alt(art, "welt1", { name: "Mein Name" })] })
  gleich(`${art} W10 umbenannt ohne originalName bleibt`, lauf.welt.get("welt1")?.name, "Mein Name")

  await fahre(art, { ...bestand(), welt: [alt(art, "welt1"), alt(art, "welt2")] })
  gleich(`${art} W11 zwei vorhandene Kopien: beide aktualisiert, keine geloescht`,
    inWelt(art).map((x) => x.getFlag("world", "beneos").contentSignature).join(","), "sig-neu,sig-neu")

  await fahre(art, { ...bestand(), welt: [alt(art, "welt1", { signatur: "sig-neu", originalName: "Blade of Dawn" })] })
  gleich(`${art} W12 gleiche Signatur und Lieferform: nichts geschrieben`, lauf.welt.get("welt1")?.aenderungen.length, 0)

  // Gleicher Inhalt, anderer Lieferweg: die Kopie haengt noch am Tor, die neue
  // Fassung liegt oertlich. Nur Items haben gestreamte Kartenseiten.
  if (art === "item") {
    const tor = platzhalterAdresse(`${BEUTE_PRAEFIX}${K}`, "", `${K}-front.webp`)
    const render = (frontCardWebp) => ({ "beneos-module": { loot: { render: { frontCardWebp } } } })
    await fahre(art, { ...bestand(), neu: { flags: render(BILD(art)) }, welt: [alt(art, "welt1", { signatur: "sig-neu", originalName: "Blade of Dawn", extra: render(tor) })] })
    gleich(`${art} W13 gleiche Signatur, Wechsel des Lieferwegs: die Kopie traegt die neue Adresse`,
      lauf.welt.get("welt1")?.flags["beneos-module"].loot.render.frontCardWebp, BILD(art))
  }

  await fahre(art, { ...bestand(), batch: true })
  gleich(`${art} W14 Sammelinstallation aktualisiert keine Weltkopie`, lauf.welt.get("welt1")?.aenderungen.length, 0)
}

for (const art of ["item", "spell"]) {
  abschnitt(`MO-172 ${art}: Stempel und Abwandlung`)
  const idFeld = art === "spell" ? "spellId" : "itemId"
  await fahre(art, { kompendium: [gestempelt(art, "alt1"), gestempelt(art, "ab", { name: "My Blade", originalName: "Blade of Dawn" })] })
  gleich(`${art} S1 gestempelte Abwandlung mit anderem Namen bleibt`, lauf.pack.docs.has("ab"), true)
  gleich(`${art} S1 der unveraenderte Eintrag ist ersetzt`, lauf.pack.docs.has("alt1"), false)
  const neu = imPack(art).find((d) => d.id !== "ab")
  gleich(`${art} S1 der neue Eintrag traegt seinen Namen als Stempel`, neu?.flags.world.beneos.originalName, neu?.name)

  await fahre(art, { neu: { name: "Blade of Dusk" }, kompendium: [gestempelt(art, "alt1")] })
  gleich(`${art} S2 Beneos benennt um: der gestempelte alte Eintrag ist weg`, lauf.pack.docs.has("alt1"), false)

  await fahre(art, { kompendium: [alt(art, "alt1", { name: "My Blade" })] })
  gleich(`${art} S3 ohne Stempel, nicht in der Registry, anderer Name: bleibt`, lauf.pack.docs.has("alt1"), true)

  await fahre(art, { neu: { name: "Blade of Dusk" }, registry: { [art]: { [K]: { [idFeld]: "altreg" } } }, kompendium: [alt(art, "altreg")] })
  gleich(`${art} S4 ohne Stempel, von Beneos umbenannt: ueber die Registry ersetzt`, lauf.pack.docs.has("altreg"), false)

  await fahre(art, { kompendium: [alt(art, "alt1")] })
  gleich(`${art} S5 ohne Stempel, Name und Bild gleich: ersetzt`, lauf.pack.docs.has("alt1"), false)

  await fahre(art, { registry: { [art]: { [K]: { [idFeld]: "ab" } } }, kompendium: [gestempelt(art, "ab", { name: "My Blade", originalName: "Blade of Dawn" })] })
  gleich(`${art} S6 gestempelt und umbenannt, obwohl in der Registry: bleibt`, lauf.pack.docs.has("ab"), true)

  await fahre(art, { importWurf: true, kompendium: [gestempelt(art, "alt1")] })
  gleich(`${art} S7 Anlegen scheitert: der alte Eintrag bleibt`, lauf.pack.docs.has("alt1"), true)

  abschnitt(`MO-172 ${art}: Kennung aus dem Katalog`)
  const KENNUNG = "katalogkennung01"
  await fahre(art, { neu: { kennung: KENNUNG }, kompendium: [gestempelt(art, KENNUNG)] })
  gleich(`${art} K1 alter Eintrag mit derselben Kennung: die neue Fassung bleibt stehen`,
    imPack(art).map((d) => `${d.id}|${d.flags.world.beneos.contentSignature}`).join(), `${KENNUNG}|sig-neu`)

  await fahre(art, { neu: { kennung: KENNUNG }, kompendium: [gestempelt(art, KENNUNG, { name: "My Blade", originalName: "Blade of Dawn" })] })
  gleich(`${art} K2 Abwandlung traegt die Katalog-Kennung: sie wird nicht ueberschrieben`,
    [lauf.pack.docs.get(KENNUNG)?.name, imPack(art).length].join(), "My Blade,2")

  await fahre(art, { neu: { kennung: KENNUNG }, kompendium: [alt(art, KENNUNG, { schluessel: "0095_other", name: "Anderes" })] })
  gleich(`${art} K3 fremder Schluessel traegt die Katalog-Kennung: er bleibt`, lauf.pack.docs.get(KENNUNG)?.name, "Anderes")

  abschnitt(`MO-169 ${art}: Weltkopie, Restfaelle`)
  const imBehaelter = gestempelt(art, "welt1")
  imBehaelter.system.container = "behaelter1"
  await fahre(art, { welt: [imBehaelter] })
  gleich(`${art} W15 die Kopie bleibt in ihrem Behaelter`, lauf.welt.get("welt1")?.system.container, "behaelter1")

  await fahre(art, { welt: [gestempelt(art, "welt1")], effektWurf: true })
  gleich(`${art} W16 Effekte scheitern: Signatur bleibt leer, damit der naechste Lauf es wiederholt`,
    lauf.welt.get("welt1")?.flags.world.beneos.contentSignature, "")

  await fahre(art, { welt: [gestempelt(art, "welt1")], veto: true })
  gleich(`${art} W17 Aktualisierung abgelehnt: die Effekte bleiben`,
    lauf.welt.get("welt1")?.toObject().effects.map((e) => e._id).join(), "alteff")

  const gescheitert = await fahre(art, { welt: [gestempelt(art, "welt1")], effektWurf: true, sigWurf: true })
  gleich(`${art} W19 auch das Zuruecksetzen scheitert: die Installation laeuft weiter`, gescheitert, null)

  await fahre(art, { welt: [alt(art, "welt1", { name: "My Blade", originalName: "Blade of Dawn" })] })
  gleich(`${art} W18 Hinweis zur umbenannten Kopie kommt als Warnung`, meldungen.filter((m) => m.art === "warn" && m.text.includes("WorldCopyRenamed")).length, 1)

  abschnitt(`MO-169 ${art}: Suche in der Welt nach dem Schluessel`)
  const feld = art === "spell" ? "spellKey" : "itemKey"
  const dok = (id, opts) => new Dokument(alt(art, id, opts))
  const umbenannt = dok("u", { name: "My Blade", originalName: "Blade of Dawn" })
  const ohne = dok("o")
  const rein = dok("r", { originalName: "Blade of Dawn" })
  gleich(`${art} V1 gestempelt und unveraendert geht vor`, unveraenderteKopie([umbenannt, ohne, rein], feld, K)?.id, "r")
  gleich(`${art} V2 sonst die ohne Stempel`, unveraenderteKopie([umbenannt, ohne], feld, K)?.id, "o")
  gleich(`${art} V3 nie die umbenannte`, unveraenderteKopie([umbenannt], feld, K), undefined)
  gleich(`${art} V6 ohne Stempel und anders als der Registry-Name: keine Beneos-Fassung`,
    unveraenderteKopie([dok("m", { name: "Mein Name" })], feld, K, "Blade of Dawn"), undefined)

  const registryName = art === "spell" ? { spellId: "komp", itemName: "Blade of Dawn" } : { itemId: "komp", itemName: "Blade of Dawn" }
  stelleLauf({ art, kompendium: [gestempelt(art, "komp")], welt: [alt(art, "welt1", { name: "Mein Name" })], registry: { [art]: { [K]: registryName } } })
  const gezogen = BeneosUtility.resolveBeneosDragData(art === "spell" ? "Spell" : "Item", K)
  gleich(`${art} V7 Ziehen aus dem Fenster nimmt den Kompendiumseintrag, nicht die umbenannte Kopie`, gezogen?.uuid?.includes("komp"), true)

  // Ziehen auf einen Bogen, waehrend die Welt nur eine umbenannte Kopie hat.
  stelleLauf({ art, kompendium: [gestempelt(art, "komp")], welt: [alt(art, "welt1", { name: "My Blade", originalName: "Blade of Dawn" })],
    registry: { [art]: { [K]: { [art === "spell" ? "spellId" : "itemId"]: "komp" } } } })
  lauf.pack.getDocument = async (id) => lauf.pack.docs.get(id)
  const bekommen = []
  game.actors = { get: () => ({ items: [], classes: {}, createEmbeddedDocuments: async (_t, daten) => bekommen.push(...daten) }) }
  const cloud = new BeneosCloud()
  cloud.pendingItemDrops = new Map([[K, [{ actorId: "a1" }]]])
  await cloud.drainPendingItemDrops(K, art)
  gleich(`${art} V4 der Bogen bekommt die Beneos-Fassung, nicht die umbenannte`, bekommen.map((x) => x.name).join(), "Blade of Dawn")

  bekommen.length = 0
  lauf.welt.set("welt2", new Dokument(alt(art, "welt2", { originalName: "Blade of Dawn", signatur: "aus-der-welt" })))
  cloud.pendingItemDrops = new Map([[K, [{ actorId: "a1" }]]])
  await cloud.drainPendingItemDrops(K, art)
  gleich(`${art} V5 gibt es eine unveraenderte Weltkopie, geht sie auf den Bogen`, bekommen.map((x) => x.flags.world.beneos.contentSignature).join(), "aus-der-welt")
}

ende()
