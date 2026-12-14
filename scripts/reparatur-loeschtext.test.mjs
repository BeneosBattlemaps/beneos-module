/**
 * reparatur-loeschtext.test.mjs
 *
 *   node --test scripts/reparatur-loeschtext.test.mjs
 *
 * MO-151: "Delete" an einer Rolltabelle im Reparaturdialog zeigte als
 * Bestaetigung den rohen Text BENEOS.AssetWatcher.Repair.ConfirmDeleteRollTable.
 * Der Dialog baut den Schluessel aus dem Dokumenttyp, en.json fuehrt die
 * Tabelle aber als ConfirmDeleteTable. Geprueft wird fuer jeden Typ, den der
 * Dialog loeschen kann, dass der Schluessel in jeder Sprachdatei steht.
 *
 * Die Probe nennt lang/ woertlich im new URL(); tools/haken/betroffen.mjs
 * waehlt sie deshalb bei jeder Sprachdatei und beim Dialog.
 */
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync, readdirSync } from "node:fs"

// ------------------------------------------------------------ Attrappen ----
Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true })
globalThis.ui = { notifications: { info() {}, warn() {}, error() {} } }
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

// Die echten Sprachdateien, so wie Foundry sie laedt.
const LANG = new URL("../lang/", import.meta.url)
const sprachen = Object.fromEntries(readdirSync(LANG).filter((f) => f.endsWith(".json"))
  .map((f) => [f.replace(/\.json$/, ""), JSON.parse(readFileSync(new URL(f, LANG), "utf8"))]))
const en = sprachen.en
globalThis.game = {
  i18n: {
    lang: "en",
    has: (k) => k in en,
    localize: (k) => en[k] ?? k,
    format: (k, d = {}) => String(en[k] ?? k).replace(/\{(\w+)\}/g, (m, p) => (p in d ? d[p] : m)),
  },
  settings: { get: () => ({}), set() {} },
  beneosTokens: {},
  beneos: { cloud: { isItemAvailable: () => false, isFreeAsset: () => false, isLoggedIn: () => false } },
}

const { BeneosRepairDialog } = await import(new URL("./beneos-asset-repair-dialog.js", import.meta.url))

// Jede Sammlung, aus der _resolveDoc liest, traegt ein Dokument mit der id "d1".
const doc = { id: "d1", name: "Wild Magic", delete: async () => { throw new Error("darf nicht loeschen") } }
const sammlung = { get: (id) => (id === "d1" ? doc : undefined) }
Object.assign(game, { scenes: sammlung, actors: sammlung, journal: sammlung, playlists: sammlung, tables: sammlung })

// Welchen Schluessel uebergibt der Dialog an die Bestaetigung? Die Bestaetigung
// wird abgelehnt, geloescht wird also nichts.
async function schluesselFuer(entityType) {
  const vorher = BeneosRepairDialog._confirm
  let schluessel = null
  BeneosRepairDialog._confirm = async (key) => { schluessel = key; return false }
  try {
    await BeneosRepairDialog._actionDeleteEntity({ entityType, entityId: "d1", entityName: "Wild Magic" })
  } finally { BeneosRepairDialog._confirm = vorher }
  return schluessel
}

const fehltIn = (key) => Object.keys(sprachen).filter((l) => !(key in sprachen[l]))

// Die Typen, die _resolveDoc aufloest, also alle, die der Dialog loeschen kann.
// Aus dem Quelltext gelesen: ein neuer Typ dort laeuft hier ohne Handpflege mit.
const quelle = readFileSync(new URL("./beneos-asset-repair-dialog.js", import.meta.url), "utf8")
const rumpf = quelle.slice(quelle.indexOf("static _resolveDoc("))
const LOESCHBAR = [...rumpf.slice(0, rumpf.indexOf("\n  static ", 1)).matchAll(/case "(\w+)":/g)].map((m) => m[1])

test("Gegenprobe: die Pruefung erkennt einen fehlenden Schluessel", () => {
  assert.equal(Object.keys(sprachen).length >= 14, true, "alle Sprachdateien geladen")
  assert.deepEqual(fehltIn("BENEOS.AssetWatcher.Repair.ConfirmDeleteGibtEsNicht").length, Object.keys(sprachen).length)
  assert.ok(LOESCHBAR.length >= 5 && LOESCHBAR.includes("RollTable"), `Typen aus _resolveDoc: ${LOESCHBAR}`)
})

for (const typ of LOESCHBAR) {
  test(`${typ}: die Loeschbestaetigung hat einen Text in jeder Sprache`, async () => {
    const key = await schluesselFuer(typ)
    assert.ok(key, `${typ}: keine Bestaetigung gefragt`)
    assert.deepEqual(fehltIn(key), [], `${typ}: ${key} fehlt`)
    assert.match(game.i18n.format(key, { name: "Wild Magic" }), /Wild Magic/)
  })
}

test("RollTable: der Kunde liest im Dialog den Satz zur Rolltabelle, nicht den Schluessel", async () => {
  // Die echte _confirm laeuft; der Dialog merkt sich seinen Inhalt und lehnt ab.
  const vorher = globalThis.Dialog
  let inhalt = null
  globalThis.Dialog = class { constructor(opts) { this.opts = opts } render() { inhalt = this.opts.content; this.opts.buttons.no.callback() } }
  try {
    const ok = await BeneosRepairDialog._actionDeleteEntity({ entityType: "RollTable", entityId: "d1", entityName: "Wild Magic" })
    assert.equal(ok, false)
  } finally { globalThis.Dialog = vorher }
  assert.ok(inhalt, "Bestaetigung gezeigt")
  assert.doesNotMatch(inhalt, /BENEOS\./)
  assert.match(inhalt, /roll table/)
  assert.match(inhalt, /Wild Magic/)
})
