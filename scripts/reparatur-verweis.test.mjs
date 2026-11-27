/**
 * reparatur-verweis.test.mjs
 *
 *   node --test scripts/reparatur-verweis.test.mjs
 *
 * MO-078: "Delete Actor" bei einem Effekt-Icon an einem Item meldete "entity
 * not found: Item:<id>". Der Ref trug nur das Item als Besitzer, und der Dialog
 * kennt kein Item als loeschbares Dokument. Der Watcher traegt jetzt den Akteur
 * als Wurzel mit (rootType, rootId, rootName).
 */
import { test } from "node:test"
import assert from "node:assert/strict"

// ------------------------------------------------------------ Attrappen ----
Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true })
const meldungen = []
globalThis.ui = { notifications: {
  info: (m) => meldungen.push(["info", m]), warn: (m) => meldungen.push(["warn", m]), error: (m) => meldungen.push(["error", m]),
} }
const knoten = () => ({
  style: {}, dataset: {}, classList: { add() {}, remove() {}, contains: () => false },
  appendChild() {}, setAttribute() {}, addEventListener() {}, remove() {},
  querySelector: () => null, querySelectorAll: () => [], textContent: "", innerHTML: "",
})
globalThis.document = {
  createElement: knoten, createTextNode: knoten, head: knoten(), body: knoten(),
  querySelector: () => null, querySelectorAll: () => [], addEventListener() {},
}
globalThis.window = globalThis
globalThis.MutationObserver = class { observe() {} disconnect() {} }
globalThis.ResizeObserver = class { observe() {} disconnect() {} }
class Leer { constructor() {} static get defaultOptions() { return {} } }
for (const name of ["FormApplication", "Application", "Dialog", "FilePicker", "Actor", "Item", "Scene", "Token"]) {
  if (globalThis[name] === undefined) globalThis[name] = Leer
}
globalThis.Hooks = { on() {}, once() {}, callAll() {}, call() {} }
globalThis.CONFIG = {}
globalThis.foundry = {
  applications: { api: { ApplicationV2: Leer, HandlebarsApplicationMixin: (B) => B }, instances: {} },
  utils: { mergeObject: (a, b) => Object.assign(a, b) },
}
globalThis.game = {
  i18n: { localize: (k) => k, format: (k) => k, lang: "en" },
  settings: { get: () => ({}), set() {} },
  beneosTokens: {},
  beneos: { cloud: { isItemAvailable: () => false, isFreeAsset: () => false, isLoggedIn: () => false } },
}

const { BeneosRepairDialog } = await import(new URL("./beneos-asset-repair-dialog.js", import.meta.url))
const { collectActorRefs } = await import(new URL("./beneos-asset-watcher.js", import.meta.url))

const B = "beneos_assets/x/"

// Eingebettete Sammlung wie im Kern: iterierbar, get(id), size.
function sammlung(docs) {
  const map = new Map(docs.map((d) => [d.id, d]))
  return { get: (id) => map.get(id), get size() { return map.size }, [Symbol.iterator]: () => map.values(), contents: docs }
}

// So wie _renderSourceRow die Daten an den Knopf haengt und btn.dataset sie
// zurueckgibt: das HTML aus dem Dialog wird gelesen, nicht nachgebaut.
function datasetFuer(ref) {
  const html = BeneosRepairDialog._renderSourceRow(ref, ref.path, 0)
  const knopf = /<button[^>]*data-action="delete-entity"([^>]*)>/.exec(html)
  assert.ok(knopf, "delete-entity wird angeboten")
  const daten = {}
  for (const [, k, v] of knopf[1].matchAll(/data-([a-z-]+)="([^"]*)"/g)) {
    daten[k.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = v
  }
  return daten
}

async function mitBestaetigung(fn) {
  const vorher = BeneosRepairDialog._confirm
  BeneosRepairDialog._confirm = async () => true
  meldungen.length = 0
  try { return await fn() } finally { BeneosRepairDialog._confirm = vorher }
}

function akteurMitItemEffekt() {
  const geloescht = []
  const eff = { id: "e1", name: "Rage", img: `${B}rage.webp` }
  const item = { id: "i1", name: "Rage Feature", img: `${B}feature.webp`, effects: sammlung([eff]) }
  const aEff = { id: "e2", name: "Aura", img: `${B}aura.webp` }
  const actor = {
    id: "a1", name: "Barbarian", img: "icons/a.webp", prototypeToken: {},
    items: sammlung([item]), effects: sammlung([aEff]),
    async delete() { geloescht.push(this.id); return this },
  }
  return { actor, geloescht }
}

test("MO-078: Delete Actor bei item-effect-icon loescht den Akteur", async () => {
  const { actor, geloescht } = akteurMitItemEffekt()
  game.actors = sammlung([actor])
  const ref = collectActorRefs(actor).find((r) => r.kind === "item-effect-icon")
  assert.equal(ref.rootType, "Actor")
  assert.equal(ref.rootId, "a1")
  const ergebnis = await mitBestaetigung(() => BeneosRepairDialog._handleAction("delete-entity", datasetFuer(ref)))
  assert.equal(ergebnis, true, JSON.stringify(meldungen))
  assert.deepEqual(geloescht, ["a1"])
})

test("MO-078: Ref ohne rootId (aelterer Dialog) findet den Akteur ueber game.actors", async () => {
  const { actor, geloescht } = akteurMitItemEffekt()
  game.actors = sammlung([actor])
  const ref = collectActorRefs(actor).find((r) => r.kind === "item-effect-icon")
  const daten = { ...datasetFuer(ref), rootType: "", rootId: "", rootName: "" }
  const ergebnis = await mitBestaetigung(() => BeneosRepairDialog._handleAction("delete-entity", daten))
  assert.equal(ergebnis, true, JSON.stringify(meldungen))
  assert.deepEqual(geloescht, ["a1"])
})

test("MO-078: ohne rootId und mit zwei kopierten Akteuren wird nichts geloescht", async () => {
  // Kopierte Akteure behalten die IDs ihrer Items und Effekte.
  const a = akteurMitItemEffekt(), b = akteurMitItemEffekt()
  b.actor.id = "a2"
  game.actors = sammlung([a.actor, b.actor])
  const ref = collectActorRefs(a.actor).find((r) => r.kind === "item-effect-icon")
  const daten = { ...datasetFuer(ref), rootType: "", rootId: "", rootName: "" }
  const ergebnis = await mitBestaetigung(() => BeneosRepairDialog._handleAction("delete-entity", daten))
  assert.equal(ergebnis, false)
  assert.deepEqual([...a.geloescht, ...b.geloescht], [])
})

test("MO-078: mit rootId trifft Delete Actor bei zwei kopierten Akteuren den richtigen", async () => {
  const a = akteurMitItemEffekt(), b = akteurMitItemEffekt()
  b.actor.id = "a2"
  game.actors = sammlung([a.actor, b.actor])
  const ref = collectActorRefs(b.actor).find((r) => r.kind === "item-effect-icon")
  const ergebnis = await mitBestaetigung(() => BeneosRepairDialog._handleAction("delete-entity", datasetFuer(ref)))
  assert.equal(ergebnis, true, JSON.stringify(meldungen))
  assert.deepEqual([a.geloescht, b.geloescht], [[], ["a2"]])
})

test("MO-078: item-img und effect-icon loeschen weiter den Akteur", async () => {
  for (const kind of ["item-img", "effect-icon"]) {
    const { actor, geloescht } = akteurMitItemEffekt()
    game.actors = sammlung([actor])
    const ref = collectActorRefs(actor).find((r) => r.kind === kind)
    const ergebnis = await mitBestaetigung(() => BeneosRepairDialog._handleAction("delete-entity", datasetFuer(ref)))
    assert.equal(ergebnis, true, `${kind}: ${JSON.stringify(meldungen)}`)
    assert.deepEqual(geloescht, ["a1"], kind)
  }
})

test("MO-078: Reset Icon bei item-effect-icon nutzt den Akteur aus dem Ref", async () => {
  const { actor } = akteurMitItemEffekt()
  const eff = actor.items.get("i1").effects.get("e1")
  eff.update = async (d) => { Object.assign(eff, d); return eff }
  // Ein zweiter Akteur mit derselben Item-ID darf nicht getroffen werden.
  const fremdEff = { id: "e1", img: `${B}rage.webp`, async update(d) { Object.assign(this, d); return this } }
  const fremd = { id: "a0", name: "Other", items: sammlung([{ id: "i1", effects: sammlung([fremdEff]) }]), effects: sammlung([]) }
  game.actors = sammlung([fremd, actor])
  const ref = collectActorRefs(actor).find((r) => r.kind === "item-effect-icon")
  const ergebnis = await mitBestaetigung(() => BeneosRepairDialog._handleAction("reset-icon", datasetFuer(ref)))
  assert.equal(ergebnis, true, JSON.stringify(meldungen))
  assert.equal(eff.img, "icons/svg/aura.svg")
  assert.equal(fremdEff.img, `${B}rage.webp`)
})

/*
 * MO-077: "Remove Asset" loeschte ganze Dokumente, obwohl nur ein Pfad fehlte:
 * die Journalseite samt Kundentext bei einem Bild im Seitentext, die Bildseite,
 * das Tabellenergebnis, den Kartenpin und den Token. Der Bestaetigungstext sagte
 * dabei "The rest ... stays intact". Jetzt verschwindet nur der Verweis.
 */
const { collectJournalRefs, collectTableRefs, collectBeneosRefs, collectPlaylistRefs } =
  await import(new URL("./beneos-asset-watcher.js", import.meta.url))

// Node hat keinen DOMParser. Der Ablauftest ersetzt das Entfernen durch einen
// schlichten Abgleich; die HTML-Faelle selbst laufen im Browser (Live-Probe).
async function mitStrip(fn) {
  const vorher = BeneosRepairDialog._stripMediaBySrc
  BeneosRepairDialog._stripMediaBySrc = (html, src) => {
    let removed = 0
    const out = String(html).split(/(<img\b[^>]*>)/).filter((teil) => {
      // Nur ein echtes src-Attribut, nie data-src: so wie img[src] im Browser.
      if (teil.startsWith("<img") && teil.includes(` src="${src}"`)) { removed++; return false }
      return true
    }).join("")
    return { html: out, removed }
  }
  try { return await fn() } finally { BeneosRepairDialog._stripMediaBySrc = vorher }
}

function datasetAktion(ref, aktion) {
  const html = BeneosRepairDialog._renderSourceRow(ref, ref.path, 0)
  const knopf = new RegExp(`<button[^>]*data-action="${aktion}"([^>]*)>`).exec(html)
  assert.ok(knopf, `${aktion} wird angeboten`)
  const daten = {}
  for (const [, k, v] of knopf[1].matchAll(/data-([a-z-]+)="([^"]*)"/g)) {
    daten[k.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = v
  }
  return daten
}
const aktionen = (ref) => BeneosRepairDialog._actionsForRef(ref).map((a) => a.id)

async function bestaetigt(fn) {
  const vorher = BeneosRepairDialog._confirm
  const gefragt = []
  BeneosRepairDialog._confirm = async (k, v) => { gefragt.push([k, v]); return true }
  meldungen.length = 0
  try { return { ergebnis: await fn(), gefragt } } finally { BeneosRepairDialog._confirm = vorher }
}

function setzePfad(ziel, pfad, wert) {
  const teile = pfad.split(".")
  const letzter = teile.pop()
  for (const t of teile) ziel = ziel[t] ??= {}
  ziel[letzter] = wert
}

function journalMit(seite) {
  const geloescht = []
  seite.update = async (d) => { for (const [k, v] of Object.entries(d)) setzePfad(seite, k, v); return seite }
  const journal = { id: "j1", name: "Campaign Notes", img: null, pages: sammlung([seite]),
    async deleteEmbeddedDocuments(typ, ids) { geloescht.push([typ, ids]); return ids.map((id) => ({ id })) } }
  game.journal = sammlung([journal])
  return { journal, geloescht }
}

const TEXT = `<h1>Lore</h1><p>Lange Geschichte des Kunden.</p><img src="${B}portrait.webp"><p>Mehr Text.</p>`

test("MO-077: Bild im Seitentext entfernt nur das Bild, Seite und Text bleiben", () => mitStrip(async () => {
  const seite = { id: "p1", name: "Chapter 1", type: "text", text: { content: TEXT } }
  const { geloescht } = journalMit(seite)
  const ref = collectJournalRefs(game.journal.get("j1"))[0]
  assert.equal(ref.field, "text.content")
  const { ergebnis, gefragt } = await bestaetigt(() => BeneosRepairDialog._handleAction("remove-asset", datasetAktion(ref, "remove-asset")))
  assert.equal(ergebnis, true, JSON.stringify(meldungen))
  assert.deepEqual(geloescht, [])
  assert.equal(seite.text.content, "<h1>Lore</h1><p>Lange Geschichte des Kunden.</p><p>Mehr Text.</p>")
  assert.deepEqual(gefragt, [["BENEOS.AssetWatcher.Repair.ConfirmRemoveFromPage",
    { fileName: "portrait.webp", pageName: "Chapter 1", parentName: "Campaign Notes" }]])
}))

test("MO-077: Bild nicht mehr im Text oder Schreiben verworfen ergibt keinen Erfolg", () => mitStrip(async () => {
  const seite = { id: "p1", name: "Chapter 1", type: "text", text: { content: TEXT } }
  const { geloescht } = journalMit(seite)
  const ref = collectJournalRefs(game.journal.get("j1"))[0]
  // Seit dem Scan geaendert: das Bild steht nicht mehr im Text.
  seite.text.content = "<p>Neu geschrieben.</p>"
  const a = await bestaetigt(() => BeneosRepairDialog._handleAction("remove-asset", datasetAktion(ref, "remove-asset")))
  assert.equal(a.ergebnis, false)
  assert.equal(seite.text.content, "<p>Neu geschrieben.</p>")
  // Ein Hook verwirft das Update still: nachlesen, nicht vertrauen.
  seite.text.content = TEXT
  seite.update = async () => seite
  const b = await bestaetigt(() => BeneosRepairDialog._handleAction("remove-asset", datasetAktion(ref, "remove-asset")))
  assert.equal(b.ergebnis, false)
  assert.equal(seite.text.content, TEXT)
  assert.deepEqual(geloescht, [])
}))

test("MO-077: Text aendert sich waehrend der Bestaetigung: kein Erfolg, nichts ueberschrieben", () => mitStrip(async () => {
  const seite = { id: "p1", name: "Chapter 1", type: "text", text: { content: TEXT } }
  journalMit(seite)
  const ref = collectJournalRefs(game.journal.get("j1"))[0]
  const vorher = BeneosRepairDialog._confirm
  BeneosRepairDialog._confirm = async () => { seite.text.content = "<p>Inzwischen ohne Bild.</p>"; return true }
  try {
    const ergebnis = await BeneosRepairDialog._handleAction("remove-asset", datasetAktion(ref, "remove-asset"))
    assert.equal(ergebnis, false)
  } finally { BeneosRepairDialog._confirm = vorher }
  assert.equal(seite.text.content, "<p>Inzwischen ohne Bild.</p>")
}))

test("MO-077: Bildseite leert src statt die Seite zu loeschen", async () => {
  const seite = { id: "p2", name: "Map", type: "image", src: `${B}map.webp`, image: { caption: "Unterschrift" } }
  const { geloescht } = journalMit(seite)
  const ref = collectJournalRefs(game.journal.get("j1"))[0]
  assert.equal(ref.field, "src")
  const { ergebnis, gefragt } = await bestaetigt(() => BeneosRepairDialog._handleAction("remove-asset", datasetAktion(ref, "remove-asset")))
  assert.equal(ergebnis, true, JSON.stringify(meldungen))
  assert.deepEqual(geloescht, [])
  assert.equal(seite.src, null)
  assert.equal(seite.image.caption, "Unterschrift")
  assert.equal(gefragt[0][0], "BENEOS.AssetWatcher.Repair.ConfirmRemoveFromPage")
  // Verworfenes Update: nachlesen, kein Erfolg.
  seite.src = `${B}map.webp`
  seite.update = async () => seite
  const b = await bestaetigt(() => BeneosRepairDialog._handleAction("remove-asset", datasetAktion(ref, "remove-asset")))
  assert.equal(b.ergebnis, false)
})

function szeneMit({ tokens = [], notes = [], tiles = [], sounds = [] }) {
  const geloescht = []
  const mitUpdate = (d) => Object.assign(d, { async update(u) { for (const [k, v] of Object.entries(u)) setzePfad(d, k, v); return d } })
  const szene = {
    id: "s1", name: "Dungeon",
    tokens: sammlung(tokens.map(mitUpdate)), notes: sammlung(notes.map(mitUpdate)),
    tiles: sammlung(tiles.map(mitUpdate)), sounds: sammlung(sounds.map(mitUpdate)),
    async deleteEmbeddedDocuments(typ, ids) { geloescht.push([typ, ids]); return ids.map((id) => ({ id })) },
  }
  game.scenes = sammlung([szene])
  return { szene, geloescht }
}

test("MO-077: Token und Kartenpin bekommen ein Standard-Icon statt geloescht zu werden", async () => {
  const { szene, geloescht } = szeneMit({
    tokens: [{ id: "t1", name: "Goblin", texture: { src: `${B}goblin.webp` }, actorId: "x" }],
    notes: [{ id: "n1", name: "Pin", texture: { src: `${B}pin.webp` }, entryId: "j9" },
            { id: "n2", name: "Alt", icon: `${B}alt.webp`, texture: {} }],
  })
  const refs = collectBeneosRefs(szene)
  const erwartet = { token: "icons/svg/mystery-man.svg", "note-texture": "icons/svg/book.svg" }
  // Alt-Ref "icon": seit v12 kennt Note nur texture.src. Steht dort nicht die
  // fehlende Datei, wird nichts ueberschrieben.
  const altRef = refs.find((r) => r.kind === "note-icon")
  assert.deepEqual(aktionen(altRef), ["delete-entity", "reset-icon", "ignore"])
  const alt = await bestaetigt(() => BeneosRepairDialog._handleAction("reset-icon", datasetAktion(altRef, "reset-icon")))
  assert.equal(alt.ergebnis, false)
  assert.deepEqual(alt.gefragt, [])
  for (const kind of Object.keys(erwartet)) {
    const ref = refs.find((r) => r.kind === kind)
    assert.ok(ref, kind)
    assert.deepEqual(aktionen(ref), ["delete-entity", "reset-icon", "ignore"], kind)
    const { ergebnis } = await bestaetigt(() => BeneosRepairDialog._handleAction("reset-icon", datasetAktion(ref, "reset-icon")))
    assert.equal(ergebnis, true, `${kind}: ${JSON.stringify(meldungen)}`)
  }
  assert.equal(szene.tokens.get("t1").texture.src, erwartet.token)
  assert.equal(szene.tokens.get("t1").actorId, "x")
  assert.equal(szene.notes.get("n1").texture.src, erwartet["note-texture"])
  assert.equal(szene.notes.get("n1").entryId, "j9")
  assert.equal(szene.notes.get("n2").texture.src, undefined)
  assert.deepEqual(geloescht, [])
})

test("MO-077: Remove Asset aus einem aelteren Dialog loescht Token und Pin nicht", async () => {
  const { szene, geloescht } = szeneMit({
    tokens: [{ id: "t1", name: "Goblin", texture: { src: `${B}goblin.webp` } }],
    notes: [{ id: "n1", name: "Pin", texture: { src: `${B}pin.webp` } }],
  })
  for (const kind of ["token", "note-texture"]) {
    const ref = collectBeneosRefs(szene).find((r) => r.kind === kind)
    const { ergebnis } = await bestaetigt(() => BeneosRepairDialog._handleAction("remove-asset", datasetAktion(ref, "delete-entity")))
    assert.equal(ergebnis, true, `${kind}: ${JSON.stringify(meldungen)}`)
  }
  assert.equal(szene.tokens.get("t1").texture.src, "icons/svg/mystery-man.svg")
  assert.equal(szene.notes.get("n1").texture.src, "icons/svg/book.svg")
  assert.deepEqual(geloescht, [])
})

test("MO-077: Tabellenergebnis bekommt das Standard-Icon, Text und Gewicht bleiben", async () => {
  const geloescht = []
  const ergebnisDoc = { id: "r1", name: "Treasure", description: "Gold", weight: 3, img: `${B}chest.webp`,
    async update(u) { Object.assign(this, u); return this } }
  const tabelle = { id: "rt1", name: "Loot", img: null, results: sammlung([ergebnisDoc]),
    async deleteEmbeddedDocuments(typ, ids) { geloescht.push([typ, ids]); return ids.map((id) => ({ id })) } }
  game.tables = sammlung([tabelle])
  const ref = collectTableRefs(tabelle).find((r) => r.kind === "table-result")
  assert.deepEqual(aktionen(ref), ["delete-entity", "reset-icon", "ignore"])
  for (const aktion of ["reset-icon", "remove-asset"]) {
    ergebnisDoc.img = `${B}chest.webp`
    const { ergebnis } = await bestaetigt(() => BeneosRepairDialog._handleAction(aktion, datasetAktion(ref, "delete-entity")))
    assert.equal(ergebnis, true, `${aktion}: ${JSON.stringify(meldungen)}`)
    assert.equal(ergebnisDoc.img, "icons/svg/d20-black.svg", aktion)
  }
  assert.equal(ergebnisDoc.description, "Gold")
  assert.equal(ergebnisDoc.weight, 3)
  assert.deepEqual(geloescht, [])
})

test("MO-077: Reset ohne Wirkung meldet keinen Erfolg", async () => {
  const { szene } = szeneMit({ tokens: [{ id: "t1", name: "Goblin", texture: { src: `${B}goblin.webp` } }] })
  const ref = collectBeneosRefs(szene).find((r) => r.kind === "token")
  szene.tokens.get("t1").update = async () => szene.tokens.get("t1")
  const { ergebnis } = await bestaetigt(() => BeneosRepairDialog._handleAction("reset-icon", datasetAktion(ref, "reset-icon")))
  assert.equal(ergebnis, false)
  assert.equal(meldungen.at(-1)?.[1], "BENEOS.AssetWatcher.Repair.ActionNotApplied")
})

test("MO-077: von Hand gesetztes Bild seit dem Scan wird nicht ueberschrieben", async () => {
  const seite = { id: "p2", name: "Map", type: "image", src: `${B}map.webp` }
  journalMit(seite)
  const sRef = collectJournalRefs(game.journal.get("j1"))[0]
  seite.src = "worlds/w/eigenes.webp"
  const a = await bestaetigt(() => BeneosRepairDialog._handleAction("remove-asset", datasetAktion(sRef, "remove-asset")))
  assert.equal(a.ergebnis, false)
  assert.equal(seite.src, "worlds/w/eigenes.webp")
  const { szene } = szeneMit({ tokens: [{ id: "t1", name: "Goblin", texture: { src: `${B}goblin.webp` } }] })
  const tRef = collectBeneosRefs(szene).find((r) => r.kind === "token")
  // Waehrend die Bestaetigung offen ist, setzt der SL ein neues Bild.
  const vorher = BeneosRepairDialog._confirm
  BeneosRepairDialog._confirm = async () => { szene.tokens.get("t1").texture.src = "worlds/w/neu.webp"; return true }
  try {
    assert.equal(await BeneosRepairDialog._handleAction("reset-icon", datasetAktion(tRef, "reset-icon")), false)
  } finally { BeneosRepairDialog._confirm = vorher }
  assert.equal(szene.tokens.get("t1").texture.src, "worlds/w/neu.webp")
})

test("MO-077: Bestaetigung bei Token, Pin und Tabellenergebnis nennt Datei und Szene", async () => {
  const { szene } = szeneMit({ notes: [{ id: "n1", texture: { src: `${B}pin.webp` } }] })
  const ref = collectBeneosRefs(szene).find((r) => r.kind === "note-texture")
  const { gefragt } = await bestaetigt(() => BeneosRepairDialog._handleAction("reset-icon", datasetAktion(ref, "reset-icon")))
  assert.deepEqual(gefragt, [["BENEOS.AssetWatcher.Repair.ConfirmResetPlaceholder", { fileName: "pin.webp", parentName: "Dungeon" }]])
})

test("MO-077: Markdown-Seite verliert das Bild in der Quelle, weil der Server den Text daraus baut", () => mitStrip(async () => {
  const md = (m) => m.replace(/!\[[^\]]*\]\(([^)\s]+)[^)]*\)/g, '<img src="$1">')
  const seite = { id: "p3", name: "Notes", type: "text",
    text: { format: 2, markdown: `# Lore\n\n![Bild](${B}m.webp "Titel")\n\nText`, content: "" } }
  seite.text.content = md(seite.text.markdown)
  journalMit(seite)
  // Wie der Server: jedes Text-Update baut content aus markdown neu.
  seite.update = async (d) => {
    for (const [k, v] of Object.entries(d)) setzePfad(seite, k, v)
    seite.text.content = md(seite.text.markdown)
    return seite
  }
  const ref = collectJournalRefs(game.journal.get("j1"))[0]
  const { ergebnis } = await bestaetigt(() => BeneosRepairDialog._handleAction("remove-asset", datasetAktion(ref, "remove-asset")))
  assert.equal(ergebnis, true, JSON.stringify(meldungen))
  assert.equal(seite.text.markdown, "# Lore\n\n\n\nText")
  assert.ok(!seite.text.content.includes("m.webp"))
}))

test("MO-077: _stripMarkdownBySrc trifft Bildsyntax und Medien-Tags, sonst nichts", () => {
  const P = `${B}a&b.webp`
  const quelle = [
    `![x](${P})`, `![y](<${P}> 'T')`, `<img src="${B}a&amp;b.webp">`,
    `<video controls src='${P}'><track></video>`, `<source src="${P}">`,
    `![bleibt](${B}andere.webp)`, `[Link](${P})`,
  ].join("\n")
  const { markdown, removed } = BeneosRepairDialog._stripMarkdownBySrc(quelle, `${B}a&amp;b.webp`)
  assert.equal(removed, 5)
  assert.equal(markdown, `\n\n\n\n\n![bleibt](${B}andere.webp)\n[Link](${P})`)
})

test("MO-077: dieselbe Datei zweimal auf einer Seite ergibt eine Zeile", () => {
  const seite = { id: "p1", name: "C", type: "text", text: { content: `<img src="${B}x.webp"><p>t</p><img src="${B}x.webp">` } }
  journalMit(seite)
  assert.equal(collectJournalRefs(game.journal.get("j1")).length, 1)
})

test("MO-077: Kachel, Szenenklang und Playlist-Klang werden weiter entfernt", async () => {
  const { szene, geloescht } = szeneMit({
    tiles: [{ id: "k1", texture: { src: `${B}tile.webm` } }],
    sounds: [{ id: "a1", path: `${B}rain.ogg` }],
  })
  const refs = collectBeneosRefs(szene)
  for (const kind of ["tile", "sound"]) {
    const ref = refs.find((r) => r.kind === kind)
    assert.deepEqual(aktionen(ref), ["delete-entity", "remove-asset", "ignore"], kind)
    const { ergebnis } = await bestaetigt(() => BeneosRepairDialog._handleAction("remove-asset", datasetAktion(ref, "remove-asset")))
    assert.equal(ergebnis, true, kind)
  }
  assert.deepEqual(geloescht, [["Tile", ["k1"]], ["AmbientSound", ["a1"]]])
  const pl = []
  const playlist = { id: "pl1", name: "Ambience", sounds: sammlung([{ id: "ps1", name: "Rain", path: `${B}rain.ogg` }]),
    async deleteEmbeddedDocuments(typ, ids) { pl.push([typ, ids]); return ids.map((id) => ({ id })) } }
  game.playlists = sammlung([playlist])
  const pRef = collectPlaylistRefs(playlist)[0]
  const { ergebnis } = await bestaetigt(() => BeneosRepairDialog._handleAction("remove-asset", datasetAktion(pRef, "remove-asset")))
  assert.equal(ergebnis, true)
  assert.deepEqual(pl, [["PlaylistSound", ["ps1"]]])
})

/*
 * MO-079: zwei tote Aktionen. Ein fehlendes Tabellenbild bot "Remove Asset" an,
 * das immer "unsupported entity type" meldete. Pfade aus data-src im Seitentext
 * wurden als fehlend gemeldet, obwohl sie nichts laden und keine Aktion sie
 * entfernen kann; ein echtes src neben data-src fiel dabei unter den Tisch.
 */
const { applyMappings } = await import(new URL("./beneos-asset-path-repair.js", import.meta.url))

function tabelleMitBild(img = `${B}table.webp`) {
  const geloescht = []
  const tabelle = { id: "rt2", name: "Wild Magic", img, results: sammlung([]),
    async update(u) { Object.assign(this, u); return this },
    async delete() { geloescht.push(this.id); return this } }
  game.tables = sammlung([tabelle])
  return { tabelle, geloescht }
}

test("MO-079: Tabellenbild bietet Reset Icon statt Remove Asset und setzt das Kern-Icon", async () => {
  const { tabelle, geloescht } = tabelleMitBild()
  const ref = collectTableRefs(tabelle).find((r) => r.kind === "table-img")
  assert.deepEqual(aktionen(ref), ["delete-entity", "reset-icon", "ignore"])
  const { ergebnis, gefragt } = await bestaetigt(() => BeneosRepairDialog._handleAction("reset-icon", datasetAktion(ref, "reset-icon")))
  assert.equal(ergebnis, true, JSON.stringify(meldungen))
  assert.equal(tabelle.img, "icons/svg/d20-grey.svg")
  assert.deepEqual(geloescht, [])
  assert.deepEqual(gefragt, [["BENEOS.AssetWatcher.Repair.ConfirmResetPlaceholder", { fileName: "table.webp", parentName: "Wild Magic" }]])
})

test("MO-079: Tabellenbild nimmt das Standard-Icon der Dokumentklasse, wenn es eins gibt", async () => {
  const vorher = CONFIG.RollTable
  CONFIG.RollTable = { documentClass: { DEFAULT_ICON: "icons/svg/eigenes.svg" } }
  try {
    const { tabelle } = tabelleMitBild()
    const ref = collectTableRefs(tabelle).find((r) => r.kind === "table-img")
    const { ergebnis } = await bestaetigt(() => BeneosRepairDialog._handleAction("reset-icon", datasetAktion(ref, "reset-icon")))
    assert.equal(ergebnis, true, JSON.stringify(meldungen))
    assert.equal(tabelle.img, "icons/svg/eigenes.svg")
  } finally { CONFIG.RollTable = vorher }
})

test("MO-079: Remove Asset aus einem aelteren Dialog setzt beim Tabellenbild das Icon zurueck", async () => {
  const { tabelle, geloescht } = tabelleMitBild()
  const ref = collectTableRefs(tabelle).find((r) => r.kind === "table-img")
  const { ergebnis } = await bestaetigt(() => BeneosRepairDialog._handleAction("remove-asset", datasetAktion(ref, "delete-entity")))
  assert.equal(ergebnis, true, JSON.stringify(meldungen))
  assert.equal(tabelle.img, "icons/svg/d20-grey.svg")
  assert.deepEqual(geloescht, [])
  assert.ok(!meldungen.some(([, m]) => m.includes("unsupported")), JSON.stringify(meldungen))
})

test("MO-079: von Hand geaendertes Tabellenbild wird nicht ueberschrieben, Reset ohne Wirkung meldet keinen Erfolg", async () => {
  const { tabelle } = tabelleMitBild()
  const ref = collectTableRefs(tabelle).find((r) => r.kind === "table-img")
  tabelle.img = "worlds/w/eigenes.webp"
  const a = await bestaetigt(() => BeneosRepairDialog._handleAction("reset-icon", datasetAktion(ref, "reset-icon")))
  assert.equal(a.ergebnis, false)
  assert.equal(tabelle.img, "worlds/w/eigenes.webp")
  tabelle.img = `${B}table.webp`
  tabelle.update = async () => tabelle
  const b = await bestaetigt(() => BeneosRepairDialog._handleAction("reset-icon", datasetAktion(ref, "reset-icon")))
  assert.equal(b.ergebnis, false)
  assert.equal(meldungen.at(-1)?.[1], "BENEOS.AssetWatcher.Repair.ActionNotApplied")
})

test("MO-079: ein Journal meldet kein Titelbild, das Feld gibt es im Kern nicht", () => {
  journalMit({ id: "p1", name: "C", type: "text", text: { content: "<p>t</p>" } })
  game.journal.get("j1").img = `${B}cover.webp`
  assert.deepEqual(collectJournalRefs(game.journal.get("j1")), [])
})

test("MO-079: data-src im Seitentext wird nicht gemeldet, das echte src daneben schon", () => {
  const pfade = (content) => {
    journalMit({ id: "p1", name: "C", type: "text", text: { content } })
    return collectJournalRefs(game.journal.get("j1")).map((r) => r.path)
  }
  assert.deepEqual(pfade(`<img data-src="${B}lazy.webp">`), [])
  assert.deepEqual(pfade(`<img data-src="${B}lazy.webp" src="worlds/w/ok.webp">`), [])
  assert.deepEqual(pfade(`<img src="${B}echt.webp" data-src="${B}lazy.webp">`), [`${B}echt.webp`])
  assert.deepEqual(pfade(`<video data-src="${B}lazy.webm"><source src="${B}clip.webm"></video>`), [`${B}clip.webm`])
})

test("MO-079: Pfadreparatur schreibt das echte src um, nie data-src, und kein Journal-Titelbild", async () => {
  const ALT = `${B}alt.webp`, NEU = `${B}neu.webp`
  const seite = { id: "p1", name: "C", type: "text",
    text: { content: `<img data-src="${ALT}" src="${ALT}"><img data-src="${ALT}">` } }
  const aktualisiert = []
  const journal = { id: "j1", name: "Notes", img: ALT, pages: sammlung([seite]),
    async update(d) { aktualisiert.push(["journal", d]); return this },
    // Schreibt die Daten in die Seite wie der Kern, seit MO-080 liest die Reparatur nach.
    async updateEmbeddedDocuments(typ, d) {
      aktualisiert.push([typ, structuredClone(d)])
      return d.map((u) => { for (const [k, v] of Object.entries(u)) if (k !== "_id") setzePfad(seite, k, v); return seite })
    } }
  const vorher = { user: game.user, scenes: game.scenes, actors: game.actors, journal: game.journal, playlists: game.playlists, tables: game.tables }
  Object.assign(game, { user: { isGM: true }, scenes: sammlung([]), actors: sammlung([]), journal: sammlung([journal]),
    playlists: sammlung([]), tables: sammlung([]) })
  try {
    const r = await applyMappings({ mappings: [], directReplacements: [{ brokenPath: ALT, actualPath: NEU }] }, "world")
    assert.deepEqual(r.errors, [])
    assert.deepEqual(aktualisiert, [["JournalEntryPage",
      [{ _id: "p1", "text.content": `<img data-src="${ALT}" src="${NEU}"><img data-src="${ALT}">` }]]])
  } finally { Object.assign(game, vorher) }
})

test("MO-079: _stripMarkdownBySrc laesst einen Tag stehen, der den Pfad nur in data-src traegt", () => {
  const P = `${B}lazy.webp`
  const quelle = `<img data-src="${P}">\n<img src="${P}">`
  const { markdown, removed } = BeneosRepairDialog._stripMarkdownBySrc(quelle, P)
  assert.equal(removed, 1)
  assert.equal(markdown, `<img data-src="${P}">\n`)
})

test("MO-079: _stripMarkdownBySrc trifft src auch nach / und direkt nach einem Anfuehrungszeichen", () => {
  const P = `${B}a.webp`
  for (const tag of [`<img/src="${P}">`, `<img alt="x"src="${P}">`, `<img alt='x'src="${P}">`]) {
    const { markdown, removed } = BeneosRepairDialog._stripMarkdownBySrc(`a\n${tag}\nb`, P)
    assert.equal(removed, 1, tag)
    assert.equal(markdown, "a\n\nb", tag)
  }
})

test("MO-079: _stripMarkdownBySrc liest Tags wie der Watcher, > im alt und src-Text im alt", () => {
  const P = `${B}p.webp`, Q = `${B}q.webp`
  const a = BeneosRepairDialog._stripMarkdownBySrc(`<img alt="a > b" src="${P}">`, P)
  assert.deepEqual(a, { markdown: "", removed: 1 })
  const b = BeneosRepairDialog._stripMarkdownBySrc(`<img src="${P}">\n<img alt='siehe src="${P}"' src="${Q}">`, P)
  assert.deepEqual(b, { markdown: `\n<img alt='siehe src="${P}"' src="${Q}">`, removed: 1 })
})

/*
 * MO-080: Die Pfadreparatur schrieb bei Markdown-Seiten nur text.content. Der
 * Server baut content bei jedem Text-Update aus text.markdown neu, die
 * Reparatur verpuffte, und der Zaehler meldete trotzdem Erfolg. Jetzt wird
 * text.markdown umgeschrieben und erst nach dem Nachlesen gezaehlt.
 */
const { markdownMediaSrcs, htmlMediaSrcs } = await import(new URL("./beneos-html-media.mjs", import.meta.url))

// Wie showdown fuer die hier benutzten Formen: Inline-Bild, Referenzbild, Tags bleiben.
function mdZuHtml(m) {
  const refs = {}
  const ohneDef = m.replace(/^ {0,3}\[([^\]\n]+)\]:[ \t]*<?([^\s>]+)>?.*$/gm, (_, k, u) => { refs[k.toLowerCase()] = u; return "" })
  return ohneDef
    .replace(/!\[([^\]]*)\]\(\s*<?([^\s>)]+)>?[^)]*\)/g, (_, a, u) => `<img src="${u.replaceAll("&", "&amp;")}" alt="${a}">`)
    .replace(/!\[([^\]]*)\]\[([^\]]*)\]/g, (_, a, k) => `<img src="${(refs[(k || a).toLowerCase()] ?? "").replaceAll("&", "&amp;")}" alt="${a}">`)
}

// Eine Welt mit einem Journal. Der Server-Nachbau schreibt die Daten in die
// Seite und baut bei Markdown-Seiten content aus markdown neu; verwirft er das
// Update, bleibt die Seite unveraendert und fehlt im Rueckgabewert.
async function pfadreparaturAn(seiten, replacements, { verwirft = false, normalisiere = null, ohneRender = false } = {}) {
  if (!ohneRender) for (const s of seiten) if (s.text?.format === 2) s.text.content = mdZuHtml(s.text.markdown)
  const pages = sammlung(seiten)
  const geschrieben = []
  const journal = { id: "j1", name: "Notes", pages,
    async updateEmbeddedDocuments(typ, daten) {
      geschrieben.push([typ, daten])
      if (verwirft) return []
      return daten.map((d) => {
        const s = pages.get(d._id)
        for (const [k, v] of Object.entries(d)) if (k !== "_id") setzePfad(s, k, v)
        if (s.text?.format === 2) s.text.content = mdZuHtml(s.text.markdown)
        if (normalisiere && s.text) s.text.content = normalisiere(s.text.content)
        return s
      })
    } }
  const vorher = { user: game.user, scenes: game.scenes, actors: game.actors, journal: game.journal, playlists: game.playlists, tables: game.tables }
  Object.assign(game, { user: { isGM: true }, scenes: sammlung([]), actors: sammlung([]), journal: sammlung([journal]),
    playlists: sammlung([]), tables: sammlung([]) })
  try {
    const r = await applyMappings({ mappings: [], directReplacements: replacements }, "world")
    return { r, geschrieben }
  } finally { Object.assign(game, vorher) }
}

test("MO-080: Markdown-Seite wird in text.markdown umgeschrieben, content folgt vom Server", async () => {
  const ALT = `${B}alt.webp`, NEU = `${B}neu.webp`
  const seite = { id: "p1", name: "Lore", type: "text",
    text: { format: 2, markdown: `# Lore\n\n![Bild](${ALT} "Titel")\n\n<img src="${ALT}">\n\n[Link](${ALT})`, content: "" } }
  const { r } = await pfadreparaturAn([seite], [{ brokenPath: ALT, actualPath: NEU }])
  assert.deepEqual(r.errors, [])
  assert.equal(seite.text.markdown, `# Lore\n\n![Bild](${NEU} "Titel")\n\n<img src="${NEU}">\n\n[Link](${ALT})`)
  assert.deepEqual(htmlMediaSrcs(seite.text.content), [NEU, NEU])
  assert.equal(r.updated, 2)
})

test("MO-080: Referenzbild und spitze Klammern in Markdown werden umgeschrieben", async () => {
  const ALT = `${B}alt.webp`, NEU = `${B}neu.webp`
  const seite = { id: "p1", name: "Lore", type: "text",
    text: { format: 2, markdown: `![Karte][k]\n![Zwei](<${ALT}>)\n\n[k]: ${ALT} "T"`, content: "" } }
  const { r } = await pfadreparaturAn([seite], [{ brokenPath: ALT, actualPath: NEU }])
  assert.deepEqual(r.errors, [])
  assert.equal(seite.text.markdown, `![Karte][k]\n![Zwei](<${NEU}>)\n\n[k]: ${NEU} "T"`)
  assert.ok(!seite.text.content.includes(ALT), seite.text.content)
  assert.equal(r.updated, 2)
})

test("MO-080: & im Pfad, der Watcher meldet ihn aus dem HTML als &amp;", async () => {
  const seite = { id: "p1", name: "Lore", type: "text",
    text: { format: 2, markdown: `![x](${B}a&b.webp)`, content: "" } }
  const { r } = await pfadreparaturAn([seite], [{ brokenPath: `${B}a&amp;b.webp`, actualPath: `${B}neu&b.webp` }])
  assert.deepEqual(r.errors, [])
  assert.equal(seite.text.markdown, `![x](${B}neu&b.webp)`)
  assert.equal(r.updated, 1)
})

test("MO-080: ein verworfenes Seiten-Update zaehlt nicht und steht in errors", async () => {
  const ALT = `${B}alt.webp`, NEU = `${B}neu.webp`
  const html = { id: "p1", name: "H", type: "text", text: { content: `<img src="${ALT}">` } }
  const md = { id: "p2", name: "M", type: "text", text: { format: 2, markdown: `![x](${ALT})`, content: "" } }
  const bild = { id: "p3", name: "B", type: "image", src: ALT }
  const { r } = await pfadreparaturAn([html, md, bild], [{ brokenPath: ALT, actualPath: NEU }], { verwirft: true })
  assert.equal(r.updated, 0)
  assert.equal(r.errors.length, 3, JSON.stringify(r.errors))
})

test("MO-080: der Server normalisiert das HTML, die Seite zaehlt trotzdem als repariert", async () => {
  const ALT = `${B}alt.webp`, NEU = `${B}neu.webp`
  const seite = { id: "p1", name: "H", type: "text", text: { content: `<img src='${ALT}' />` } }
  // Wie cleanHTML: der Server schreibt den Tag anders zurueck, als er kam.
  const normalisiere = (h) => h.replace(/<img src='([^']*)' \/>/g, '<img src="$1">')
  const { r, geschrieben } = await pfadreparaturAn([seite], [{ brokenPath: ALT, actualPath: NEU }], { normalisiere })
  assert.equal(geschrieben[0][1][0]["text.content"], `<img src='${NEU}' />`)
  assert.equal(seite.text.content, `<img src="${NEU}">`)
  assert.deepEqual(r.errors, [])
  assert.equal(r.updated, 1)
})

test("MO-080: markdownMediaSrcs liest Inline-, Referenzbild und Tags, keinen Link und kein data-src", () => {
  const md = `![a](x.webp "t")\n[Link](l.webp)\n![b][r]\n<img data-src="d.webp" src="t.webp">\n\n[r]: <r.webp>\n[nur]: n.webp`
  assert.deepEqual(markdownMediaSrcs(md), ["x.webp", "r.webp", "t.webp"])
})

test("MO-080: Zielpfad mit Leerzeichen oder Klammer kommt in spitze Klammern, sonst zerbricht das Bild", async () => {
  const ALT = `${B}alt.webp`
  for (const NEU of [`${B}map (1).webp`, `My Data/${B}alt.webp`]) {
    const seite = { id: "p1", name: "Lore", type: "text", text: { format: 2, markdown: `![Bild](${ALT} "T")`, content: "" } }
    const { r } = await pfadreparaturAn([seite], [{ brokenPath: ALT, actualPath: NEU }])
    assert.deepEqual(r.errors, [], NEU)
    assert.equal(seite.text.markdown, `![Bild](<${NEU}> "T")`)
    assert.deepEqual(markdownMediaSrcs(seite.text.markdown), [NEU])
    assert.equal(r.updated, 1)
  }
})

test("MO-080: ein Zielpfad, den Markdown nicht tragen kann, wird nicht geschrieben und nicht gezaehlt", async () => {
  const ALT = `${B}alt.webp`
  const seite = { id: "p1", name: "Lore", type: "text", text: { format: 2, markdown: `![Bild](${ALT})`, content: "" } }
  const { r, geschrieben } = await pfadreparaturAn([seite], [{ brokenPath: ALT, actualPath: `${B}a>b.webp` }])
  assert.equal(seite.text.markdown, `![Bild](${ALT})`)
  assert.deepEqual(geschrieben, [])
  assert.equal(r.updated, 0)
})

test("MO-080: Nachlesen verlangt auch den neuen Wert, ein verschwundenes Bild zaehlt nicht", async () => {
  const ALT = `${B}alt.webp`, NEU = `${B}neu.webp`
  const seite = { id: "p1", name: "H", type: "text", text: { content: `<img src="${ALT}">` } }
  // Der Server wirft das Bild ganz weg: alt ist weg, neu aber nicht da.
  const { r } = await pfadreparaturAn([seite], [{ brokenPath: ALT, actualPath: NEU }], { normalisiere: () => "<p></p>" })
  assert.equal(r.updated, 0)
  assert.equal(r.errors.length, 1)
})

test("MO-080: zeigt die Seite eine abgebildete Datei, die die Quelle nicht hergibt, steht das in errors", async () => {
  const ALT = `${B}alt.webp`, NEU = `${B}neu.webp`
  // Format Markdown mit leerer Quelle: der Kern wandelt erst im Editor um.
  const seite = { id: "p1", name: "Leer", type: "text", text: { format: 2, markdown: "", content: `<img src="${ALT}">` } }
  const { r, geschrieben } = await pfadreparaturAn([seite], [{ brokenPath: ALT, actualPath: NEU }], { ohneRender: true })
  assert.deepEqual(geschrieben, [])
  assert.equal(r.updated, 0)
  assert.deepEqual(r.errors, [{ entity: "Journal:Notes:Page:Leer", error: "markdown source not rewritten" }])
})

test("MO-080: Remove im Dialog entfernt auch ein Referenzbild aus der Markdown-Quelle", () => {
  const quelle = `![Karte][k]\n![k]\n![bleibt](${B}y.webp)\n\n[k]: ${B}alt.webp`
  const { markdown, removed } = BeneosRepairDialog._stripMarkdownBySrc(quelle, `${B}alt.webp`)
  assert.equal(removed, 2)
  // Foundry 14.371 zeigt eine Definition ohne Nutzung als Text (live belegt),
  // also geht sie mit ihrer letzten Nutzung.
  assert.equal(markdown, `\n\n![bleibt](${B}y.webp)\n\n`)
  assert.deepEqual(markdownMediaSrcs(markdown), [`${B}y.webp`])
})
