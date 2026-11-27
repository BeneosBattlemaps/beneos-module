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
