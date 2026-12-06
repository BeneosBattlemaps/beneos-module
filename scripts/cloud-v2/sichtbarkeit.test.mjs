/**
 * sichtbarkeit.test.mjs
 *
 * MO-149, ohne Foundry (Attrappen fuer die Globals):
 *
 *   node --test scripts/cloud-v2/sichtbarkeit.test.mjs
 *
 * Der statische Katalog auf beneos-database.com enthaelt auch Entwuerfe
 * (published = 0). Bis MO-149 filterte das Modul nur die Ergebnisliste im
 * Cloud-Fenster; Startseite, NEU-Chip, Loot- und Magic-Shop-Generator lasen den
 * Katalog roh, und ohne Published-Liste fiel auch die Ergebnisliste offen aus.
 *
 * Jetzt gilt eine Regel an der Quelle (sichtbarkeit.mjs, getAll, NEU-Welle,
 * die beiden Generatoren): sichtbar ist, was im Katalog des Kontos steht, was
 * im Free-Tier liegt oder was die Published-Liste fuehrt. Die zuletzt geladene
 * Liste wird je Welt gespeichert und greift, wenn der Abruf scheitert.
 *
 * Fixture je Item: ein Entwurf (der neueste, mit eigenem Shop-Tag), ein
 * veroeffentlichtes, ein tierloses im eigenen Katalog und ein tierloses freies.
 * Battlemaps bleiben ungefiltert (Betreiberentscheid 06.12.).
 */
import { test } from "node:test"
import assert from "node:assert/strict"

// ------------------------------------------------------------ Attrappen ----
const M = "beneos-module"
const ablage = new Map()
let schreibvorgaenge = []
Object.defineProperty(globalThis, "navigator", { value: { onLine: false }, configurable: true })
const knoten = () => ({
  style: {}, dataset: {}, classList: { add() {}, remove() {}, contains: () => false, toggle() {} },
  appendChild() {}, setAttribute() {}, addEventListener() {}, remove() {},
  querySelector: () => null, querySelectorAll: () => [], textContent: "", innerHTML: "",
})
globalThis.document = {
  createElement: knoten, createElementNS: knoten, createTextNode: knoten, head: knoten(), body: knoten(),
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {},
}
globalThis.window = globalThis
globalThis.MutationObserver = class { observe() {} disconnect() {} }
globalThis.ResizeObserver = class { observe() {} disconnect() {} }
class Leer {
  constructor() {}
  static get defaultOptions() { return {} }
  async _prepareContext() { return {} }
  async render() { return this }
}
for (const n of ["FormApplication", "Application", "Dialog", "FilePicker", "Actor", "Item", "Scene", "Token",
  "Tour", "Tours", "TextEditor", "Folder", "JournalEntry", "Macro", "Playlist", "RollTable", "Cards", "Adventure"]) {
  globalThis[n] ??= Leer
}
globalThis.Hooks = { on() {}, once() {}, callAll() {}, call() {} }
globalThis.CONFIG = {}
globalThis.CSS = { escape: (s) => s }
globalThis.foundry = {
  applications: {
    api: { ApplicationV2: Leer, HandlebarsApplicationMixin: (B) => B, DialogV2: Leer },
    instances: {}, handlebars: {}, apps: {}, ux: {},
  },
  utils: { randomID: () => "x".repeat(16), mergeObject: (a, b) => Object.assign(a, b), deepClone: (o) => structuredClone(o) },
}
globalThis.ui = { notifications: { info() {}, warn() {}, error() {} } }
globalThis.game = {
  i18n: { localize: (k) => k, format: (k) => k, lang: "en" },
  settings: {
    get: (m, k) => ablage.get(`${m}.${k}`),
    set: async (m, k, v) => { schreibvorgaenge.push(k); ablage.set(`${m}.${k}`, v); return v },
    register() {}, registerMenu() {},
  },
  user: { isGM: true },
  scenes: { get: () => null },
  modules: { get: () => null },
  beneosTokens: {},
  beneos: {},
}
globalThis.fetch = () => Promise.reject(new TypeError("offline"))
console.debug = () => {}
console.warn = () => {}

// Die Pfade stehen als new URL(...), damit die Attrappen vor dem Laden stehen
// und der Importgraph des Hakens (tools/haken/betroffen.mjs) sie trotzdem liest.
const { sichtbarkeitsPruefer, sichtbareEintraege } = await import(new URL("./sichtbarkeit.mjs", import.meta.url))
const { BeneosDatabaseHolder } = await import(new URL("../beneos_search_engine.js", import.meta.url))
const { BeneosUtility } = await import(new URL("../beneos_utility.js", import.meta.url))
const { BeneosCloud } = await import(new URL("../beneos_cloud.js", import.meta.url))
const { HomeController } = await import(new URL("./home/home-controller.mjs", import.meta.url))
const { BeneosLootGenerator } = await import(new URL("./loot-generator.mjs", import.meta.url))
const { BeneosMagicShopGenerator } = await import(new URL("./magic-shop-generator.mjs", import.meta.url))

// Fall 1 verlangt "auch installiert": jedes Asset gilt als installiert.
for (const n of ["isTokenLoaded", "isItemLoaded", "isSpellLoaded"]) BeneosUtility[n] = () => true
for (const n of ["getTokenInstallTS", "getItemInstallTS", "getSpellInstallTS"]) BeneosUtility[n] = () => 0
for (const n of ["getTokenInstallHash", "getItemInstallHash", "getSpellInstallHash"]) BeneosUtility[n] = () => null
// buildSearchData fragt fuer installierte Eintraege die Welt-IDs ab.
for (const n of ["getActorId", "getActorIdVariant", "getItemId", "getSpellId"]) BeneosUtility[n] = () => null

// ------------------------------------------------------------- Fixture ----
const ENTWURF = "entwurf_klinge"
const OFFEN = "offen_ring"
const EIGEN = "eigen_amulett"
const FREI = "frei_reif"
const LISTE_SCHLUESSEL = "beneos-published-allowlist"

function item(name, release, shop) {
  return { name, description: "", properties: { display_name: name, rarity: "Uncommon", item_type: "Wondrous Item", tier: 1, price: "300", shop, release_date: release } }
}
function katalog() {
  BeneosDatabaseHolder.itemData = { content: {
    [ENTWURF]: item(ENTWURF, "2026-12-05", ["magic_shop", "nur_entwurf_laden"]),
    [OFFEN]: item(OFFEN, "2026-11-20", ["magic_shop"]),
    [EIGEN]: item(EIGEN, "2026-10-01", ["magic_shop"]),
    [FREI]: item(FREI, "2026-09-01", ["magic_shop"]),
  } }
  BeneosDatabaseHolder.tokenData = { content: {
    "entwurf_drache": { name: "d", properties: { release_date: "2026-12-05" } },
    "offen_wolf": { name: "w", properties: { release_date: "2026-11-20" } },
  } }
  BeneosDatabaseHolder.spellData = { content: {
    "entwurf_blitz": { name: "b", properties: { release_date: "2026-12-05" } },
    "offen_feuer": { name: "f", properties: { release_date: "2026-11-20" } },
  } }
  BeneosDatabaseHolder.bmapData = { content: { "karte_ohne_liste": { name: "k", properties: { release_date: "2026-11-01" } } } }
  BeneosDatabaseHolder.beneosResetNewestReleaseMs()
  game.beneos.databaseHolder = BeneosDatabaseHolder
}
const LISTE = { token: ["offen_wolf"], item: [OFFEN], spell: ["offen_feuer"] }

/** Ein Cloud-Objekt wie nach dem Weltstart, ohne frische Liste. */
function wolke({ gespeichert = null, gm = true } = {}) {
  ablage.clear(); schreibvorgaenge = []
  if (gespeichert) ablage.set(`${M}.${LISTE_SCHLUESSEL}`, gespeichert)
  game.user.isGM = gm
  const c = Object.create(BeneosCloud.prototype)
  c.availableContent = { tokens: [], items: [{ key: EIGEN }], spells: [] }
  c.isLoggedIn = () => true
  c.hasCampaignAccess = () => false
  game.beneos.cloud = c
  katalog()
  return c
}
/** Wie nach einem gelungenen get_content. */
function frisch(c) {
  c.setPublishedSet(LISTE)
  c.setFreeSet({ token: [], item: [FREI], spell: [] })
  return c
}
const schluessel = (type) => Object.keys(BeneosDatabaseHolder.getAll(type)).sort()

// ------------------------------------------------------- die Regel selbst ----
test("Regel: Entwurf verborgen, veroeffentlicht, eigen und frei sichtbar", () => {
  const c = frisch(wolke())
  const item = sichtbarkeitsPruefer("item", c)
  assert.equal(item(ENTWURF), false)
  assert.equal(item(OFFEN), true)
  assert.equal(item(EIGEN), true)
  assert.equal(item(FREI), true)
  assert.equal(sichtbarkeitsPruefer("bmap", c)("karte_ohne_liste"), true)
  assert.deepEqual(sichtbareEintraege("item", [[ENTWURF, {}], [OFFEN, {}]], c).map(([k]) => k), [OFFEN])
})

// ---------------------------------------------------------- Leser getAll ----
test("getAll Fall 1-3: Entwurf fehlt auch installiert, die anderen drei bleiben", () => {
  frisch(wolke())
  assert.deepEqual(schluessel("item"), [EIGEN, FREI, OFFEN].sort())
  assert.deepEqual(schluessel("token"), ["offen_wolf"])
  assert.deepEqual(schluessel("spell"), ["offen_feuer"])
  assert.deepEqual(schluessel("bmap"), ["karte_ohne_liste"])
})

test("getAll Fall 4: Abruf gescheitert, die gespeicherte Liste verbirgt den Entwurf", async () => {
  // Erst eine Welt, in der der GM eine Liste bekam und speicherte ...
  frisch(wolke())
  const gespeichert = ablage.get(`${M}.${LISTE_SCHLUESSEL}`)
  assert.ok(gespeichert, "der GM speichert die frische Liste")
  // ... dann ein Neustart ohne Verbindung: neues Cloud-Objekt, kein Abruf,
  // availableContent leer wie das Klassenfeld von BeneosCloud.
  const c = wolke({ gespeichert })
  c.availableContent = { tokens: [], items: [], spells: [] }
  assert.deepEqual(schluessel("item"), [EIGEN, OFFEN].sort(),
    "das eigene tierlose kommt aus den gespeicherten Schluesseln; frei fehlt, denn die Free-Liste wird nicht gespeichert")
  assert.deepEqual(schluessel("token"), ["offen_wolf"])
})

test("Abgemeldet nach Verbindung: eigene tierlose bleiben ueber die gespeicherten Schluessel sichtbar", () => {
  const c = frisch(wolke())
  c.verwirfKatalog()
  assert.deepEqual(schluessel("item"), [EIGEN, FREI, OFFEN].sort())
})

test("Offener Fall: weder frische noch gespeicherte Liste, alles sichtbar wie bisher", () => {
  wolke()
  assert.deepEqual(schluessel("item"), [ENTWURF, EIGEN, FREI, OFFEN].sort())
})

test("Probe frei: tierlos, frei, veroeffentlicht, sichtbar ohne eigenen Katalog", () => {
  // Ein Kunde, dessen Welt nie eigene Schluessel gespeichert hat.
  const c = wolke()
  c.availableContent = { tokens: [], items: [], spells: [] }
  frisch(c)
  assert.ok(schluessel("item").includes(FREI))
  assert.ok(!schluessel("item").includes(EIGEN), "ohne eigenen Katalog bleibt das tierlose nicht freie verborgen")
})

test("Leere Liste wird weder gesetzt noch gespeichert", () => {
  const c = frisch(wolke())
  schreibvorgaenge = []
  c.setPublishedSet({ token: [], item: [], spell: [] })
  assert.deepEqual(schluessel("item"), [EIGEN, FREI, OFFEN].sort(), "die gueltige Liste bleibt")
  assert.equal(schreibvorgaenge.length, 0)
  const neu = wolke()
  neu.setPublishedSet({ token: [], item: [], spell: [] })
  assert.equal(neu.publishedSet, undefined)
  assert.equal(ablage.has(`${M}.${LISTE_SCHLUESSEL}`), false)
})

test("Nur der GM speichert, und nur eine geaenderte Liste", () => {
  const spieler = wolke({ gm: false })
  spieler.setPublishedSet(LISTE)
  assert.equal(ablage.has(`${M}.${LISTE_SCHLUESSEL}`), false, "ein Spieler schreibt kein Weltsetting")
  assert.deepEqual(schluessel("item"), [EIGEN, OFFEN].sort(), "gefiltert wird trotzdem")
  const gm = wolke()
  gm.setPublishedSet(LISTE)
  gm.setPublishedSet({ token: ["OFFEN-WOLF"], item: [OFFEN], spell: ["offen_feuer"] })
  assert.deepEqual(schreibvorgaenge, [LISTE_SCHLUESSEL], "gleiche Liste in anderer Schreibweise: kein zweiter Schreibvorgang")
})

test("Andere Clients: geaenderte gespeicherte Liste greift ohne Neuladen (onChange)", () => {
  const spieler = wolke({ gm: false })
  spieler.availableContent = { tokens: [], items: [], spells: [] }
  assert.ok(schluessel("item").includes(ENTWURF), "noch keine Liste: offen")
  // Der GM einer anderen Sitzung speichert; die Weltkopie kommt per Socket an.
  ablage.set(`${M}.${LISTE_SCHLUESSEL}`, { token: ["offen_wolf"], item: [OFFEN], spell: ["offen_feuer"], eigen: { token: [], item: [], spell: [] } })
  spieler.gespeicherteSichtbarkeitGeaendert()
  assert.ok(!schluessel("item").includes(ENTWURF))
})

// --------------------------------------------------------- Leser Facetten ----
test("Facetten: ein Wert, den nur ein Entwurf traegt, ist keine Filteroption", () => {
  const c = wolke()
  BeneosDatabaseHolder.itemData.content[ENTWURF].properties.item_type = "Nur Entwurf"
  BeneosDatabaseHolder.buildSearchData()
  assert.ok(Object.keys(BeneosDatabaseHolder.itemType).includes("Nur Entwurf"), "ohne Liste noch da")
  frisch(c)
  assert.ok(!Object.keys(BeneosDatabaseHolder.itemType).includes("Nur Entwurf"), "nach der Liste neu gebaut")
  assert.ok(Object.keys(BeneosDatabaseHolder.itemType).includes("Wondrous Item"))
})

// ------------------------------------------------------- Leser Startseite ----
test("Startseite: Zaehler und Leiste ohne Entwurf", async () => {
  frisch(wolke())
  const ctx = await HomeController.prepare()
  const stat = ctx.stats.find((s) => s.type === "item")
  assert.equal(stat.total, 3)
  const leiste = JSON.stringify(ctx.rails.find((r) => r.type === "item").newItems)
  assert.ok(!leiste.includes(ENTWURF), "kein Entwurf in der Leiste")
  assert.ok(leiste.includes(OFFEN))
  assert.equal(ctx.stats.find((s) => s.type === "token").total, 1)
})

// --------------------------------------------------------- Leser NEU-Chip ----
test("NEU-Chip: die neueste veroeffentlichte Welle bekommt ihn, obwohl der Entwurf neuer ist", () => {
  frisch(wolke())
  const { isNew } = BeneosDatabaseHolder.beneosComputeNewUpdate(
    { installed: "notinstalled", properties: { release_date: "2026-11-20" } }, { type: "item" })
  assert.equal(isNew, true)
})

test("NEU-Chip: die gemerkte Welle aus der Zeit vor der Liste wird verworfen", () => {
  const c = wolke()
  assert.equal(BeneosDatabaseHolder.beneosNewestReleaseMs("item"), Date.parse("2026-12-05"), "ohne Liste zaehlt der Entwurf")
  frisch(c)
  const { isNew } = BeneosDatabaseHolder.beneosComputeNewUpdate(
    { installed: "notinstalled", properties: { release_date: "2026-11-20" } }, { type: "item" })
  assert.equal(isNew, true)
})

// ------------------------------------------------------------- Leser Loot ----
test("Loot: kein Entwurf unter den Ergebnissen, auch wenn der Pool leer laeuft", async () => {
  frisch(wolke())
  const app = new BeneosLootGenerator()
  app.bias = "normal"; app.tier = 1
  for (let n = 0; n < 5; n++) await BeneosLootGenerator._onAddLootSlot.call(app, null, null)
  const keys = app.results.map((r) => r.itemKey).sort()
  assert.ok(!keys.includes(ENTWURF), "Entwurf im Loot")
  assert.deepEqual(keys, [EIGEN, FREI, OFFEN].sort())
})

// ------------------------------------------------------- Leser Magic-Shop ----
test("Magic-Shop: kein Entwurf im Wurf und kein Laden, den nur der Entwurf traegt", async () => {
  frisch(wolke())
  const app = new BeneosMagicShopGenerator()
  const ctx = await app._prepareContext({})
  assert.ok(!ctx.shopTypes.some((t) => t.key === "nur_entwurf_laden"), "Ladentyp aus dem Entwurf")
  app.shopType = "magic_shop"
  const alt = globalThis.setTimeout
  globalThis.setTimeout = (fn) => { fn(); return 0 }
  try { await BeneosMagicShopGenerator._onPickSize.call(app, null, { dataset: { size: "small" } }) }
  finally { globalThis.setTimeout = alt }
  const keys = [...app.items, ...app.defaultItems].map((x) => x.itemKey)
  assert.ok(keys.length > 0, "der Wurf hat etwas gezogen")
  assert.ok(!keys.includes(ENTWURF), "Entwurf im Laden")
})
