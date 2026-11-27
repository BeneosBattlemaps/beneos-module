/**
 * v14-szenen-weiche.test.mjs
 *
 *   node --test scripts/v14-szenen-weiche.test.mjs
 *
 * MO-071: zwei weitere Stellen, die unter v14 auf Scene#background und
 * Scene#foreground liefen.
 *
 * 1. beneos-scenepacker.js iterateScenePaths las beide abgekuendigten Getter
 *    (v14 client/documents/scene.mjs, logCompatibilityWarning since 14) und
 *    lieferte den Hintergrund doppelt, einmal ueber den Getter, einmal ueber
 *    firstLevel.
 * 2. beneos-asset-repair-dialog.js leerte ein Szenenfeld per scene.update.
 *    Unter v14 traegt der Watcher dort firstLevel.background.src bzw.
 *    firstLevel.foreground.src ein. Das ist kein Feld der Szene, der Wert
 *    fiel weg. Geleert wird jetzt am Level.
 *
 * Beide Module laden ueber den Watcher den Dialog, der FormApplication
 * erweitert. Die Attrappen folgen scripts/cloud-v2/origin-schluessel.test.mjs.
 *
 * MO-073: Unter v14 traegt der Watcher den Haupthintergrund als Art
 * firstLevelBg ein (beneos-asset-watcher.js _sceneRefs). Der Reparaturdialog
 * beschriftete ihn als "Underground background", in allen Sprachen. Bei einer
 * Szene mit einem Level (jede migrierte v13-Szene, jede neue v14-Szene) ist
 * firstLevel der normale Szenenhintergrund, also traegt die Art dieselbe
 * Beschriftung wie background unter v13. Bei mehreren Levels ist firstLevel
 * der zuerst angelegte Level (Foundry 14 common/documents/scene.mjs).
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
globalThis.game = {
  i18n: { localize: (k) => k, format: (k) => k, lang: "en" },
  settings: { get: () => ({}), set() {} },
  beneosTokens: {},
  beneos: { cloud: { isItemAvailable: () => false, isFreeAsset: () => false, isLoggedIn: () => false } },
}

const { iterateScenePaths } = await import(new URL("./beneos-scenepacker.js", import.meta.url))
const { BeneosRepairDialog } = await import(new URL("./beneos-asset-repair-dialog.js", import.meta.url))
const { collectBeneosRefs } = await import(new URL("./beneos-asset-watcher.js", import.meta.url))

/** v14-Szene: Level traegt die Pfade, die abgekuendigten Getter der Szene zaehlen. */
function v14Szene() {
  const zaehler = { zugriffe: 0 }
  const levelUpdates = []
  const szenenUpdates = []
  const firstLevel = {
    background: { src: "lvl/bg.webp" },
    foreground: { src: "lvl/fg.webp" },
    async update(d) { levelUpdates.push(d) }
  }
  const szene = {
    id: "s14", name: "v14", firstLevel,
    get background() { zaehler.zugriffe++; return { src: firstLevel.background.src } },
    get foreground() { zaehler.zugriffe++; return firstLevel.foreground.src },
    async update(d) { szenenUpdates.push(d) }
  }
  return { szene, zaehler, levelUpdates, szenenUpdates }
}

test("Scenepacker: v14-Szene liefert Hintergrund und Vordergrund einmal aus dem Level, ohne Getter der Szene", () => {
  const { szene, zaehler } = v14Szene()
  assert.deepEqual([...iterateScenePaths(szene)], ["lvl/bg.webp", "lvl/fg.webp"])
  assert.equal(zaehler.zugriffe, 0)
})

test("Scenepacker: v13-Szene ohne firstLevel liefert weiter background.src und foreground", () => {
  const szene = { background: { src: "v13/bg.webp" }, foreground: "v13/fg.webp" }
  assert.deepEqual([...iterateScenePaths(szene)], ["v13/bg.webp", "v13/fg.webp"])
})

async function leeren(szene, field) {
  const vorher = BeneosRepairDialog._confirm
  BeneosRepairDialog._confirm = async () => true
  game.scenes = { get: () => szene }
  try {
    return await BeneosRepairDialog._actionRemoveAsset({
      entityType: "Scene", entityId: szene.id, field, kind: "background", fileName: "x.webp"
    })
  } finally {
    BeneosRepairDialog._confirm = vorher
    delete game.scenes
  }
}

test("Dialog: v14-Feld firstLevel.background.src wird am Level geleert, die Szene bekommt kein update", async () => {
  const { szene, levelUpdates, szenenUpdates } = v14Szene()
  assert.equal(await leeren(szene, "firstLevel.background.src"), true)
  assert.deepEqual(levelUpdates, [{ "background.src": null }])
  assert.deepEqual(szenenUpdates, [])
})

test("Dialog: v14-Feld firstLevel.foreground.src wird am Level geleert", async () => {
  const { szene, levelUpdates, szenenUpdates } = v14Szene()
  assert.equal(await leeren(szene, "firstLevel.foreground.src"), true)
  assert.deepEqual(levelUpdates, [{ "foreground.src": null }])
  assert.deepEqual(szenenUpdates, [])
})

test("Dialog: firstLevel-Feld an einer Szene ohne Level meldet keinen Erfolg und schreibt nichts", async () => {
  const szenenUpdates = []
  const szene = { id: "s0", name: "ohne Level", async update(d) { szenenUpdates.push(d) } }
  assert.equal(await leeren(szene, "firstLevel.background.src"), false)
  assert.deepEqual(szenenUpdates, [])
})

test("Dialog: v13-Feld background.src wird weiter auf der Szene geleert", async () => {
  const szenenUpdates = []
  const szene = { id: "s13", name: "v13", async update(d) { szenenUpdates.push(d) } }
  assert.equal(await leeren(szene, "background.src"), true)
  assert.deepEqual(szenenUpdates, [{ "background.src": "" }])
})

// ------------------------------------------------------ Beschriftung MO-073 --
const SPRACHORDNER = new URL("../lang/", import.meta.url)
const sprachen = readdirSync(SPRACHORDNER).filter((f) => f.endsWith(".json"))
const art = (json, k) => json[`BENEOS.AssetWatcher.Dialog.Kind.${k}`]

test("Beschriftung: firstLevelBg heisst in jeder Sprache wie der Szenenhintergrund", () => {
  assert.ok(sprachen.length >= 14, `nur ${sprachen.length} Sprachdateien gefunden`)
  for (const datei of sprachen) {
    const json = JSON.parse(readFileSync(new URL(datei, SPRACHORDNER), "utf8"))
    assert.ok(art(json, "firstLevelBg"), datei)
    assert.equal(art(json, "firstLevelBg"), art(json, "background"), datei)
  }
})

test("Beschriftung: die Art, die der Watcher fuer den v14-Hintergrund vergibt, heisst in jeder Sprache wie der Szenenhintergrund", () => {
  const { szene } = v14Szene()
  szene.firstLevel.background.src = "beneos_assets/x/bg.webp"
  const ref = collectBeneosRefs(szene).find((r) => r.field === "firstLevel.background.src")
  assert.ok(ref, "kein Ref fuer firstLevel.background.src")
  for (const datei of sprachen) {
    const json = JSON.parse(readFileSync(new URL(datei, SPRACHORDNER), "utf8"))
    assert.ok(art(json, ref.kind), `${datei}: Art ${ref.kind} ohne Beschriftung`)
    assert.equal(art(json, ref.kind), art(json, "background"), datei)
  }
})

test("Beschriftung: Szenenvordergrund bleibt vom Hintergrund unterscheidbar", () => {
  for (const datei of sprachen) {
    const json = JSON.parse(readFileSync(new URL(datei, SPRACHORDNER), "utf8"))
    assert.ok(art(json, "foreground"), datei)
    assert.notEqual(art(json, "foreground"), art(json, "background"), datei)
  }
})
