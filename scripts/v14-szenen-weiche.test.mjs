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

const { iterateScenePaths, iterateTablePaths } = await import(new URL("./beneos-scenepacker.js", import.meta.url))
const { BeneosRepairDialog } = await import(new URL("./beneos-asset-repair-dialog.js", import.meta.url))
const { collectBeneosRefs, _formatRef, _buildClipboardText } = await import(new URL("./beneos-asset-watcher.js", import.meta.url))

/**
 * Schreibt ein Update in Punktform so in die Attrappe, wie der Kern es nach
 * einem angenommenen Update im Dokument zeigt (MO-075: der Dialog liest nach).
 */
function setzePfade(ziel, daten) {
  for (const [pfad, wert] of Object.entries(daten)) {
    if (pfad === "_id") continue
    const teile = pfad.split(".")
    let o = ziel
    for (const t of teile.slice(0, -1)) o = (o[t] ??= {})
    o[teile.at(-1)] = wert
  }
}

/** Sammlung wie die Kern-Collection: Map, deren Iteration die Werte liefert. */
class Sammlung extends Map {
  *[Symbol.iterator]() { yield* this.values() }
}

/** v14-Szene: Level traegt die Pfade, die abgekuendigten Getter der Szene zaehlen. */
function v14Szene(opt = {}) {
  const zaehler = { zugriffe: 0 }
  const levelUpdates = []
  const szenenUpdates = []
  const firstLevel = {
    id: "lvl",
    background: { src: "lvl/bg.webp" },
    foreground: { src: "lvl/fg.webp" },
    async update(d) { levelUpdates.push(d); if (!opt.verwirft) setzePfade(firstLevel, d) }
  }
  const levels = new Map([["lvl", firstLevel]])
  Object.defineProperty(levels, "sorted", { value: [firstLevel] })
  const szene = {
    id: "s14", name: "v14", levels, firstLevel,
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
  const szene = { id: "s13", name: "v13", background: { src: "v13/bg.webp" }, async update(d) { szenenUpdates.push(d); setzePfade(szene, d) } }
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
  const ref = collectBeneosRefs(szene).find((r) => r.field?.startsWith("levels.") && r.field.endsWith(".background.src"))
  assert.ok(ref, "kein Ref fuer den Hintergrund einer Ebene")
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

// ------------------------------------------------------ Alle Ebenen MO-072 --
/*
 * MO-072: Unter v14 ist scene.firstLevel nur die zuerst angelegte Ebene (Kern
 * 14.371 common/documents/scene.mjs firstLevel), nicht die unterste und nicht
 * die Startebene (initialLevel). Hintergrund und Vordergrund weiterer Ebenen
 * wurden weder gepackt noch gemeldet noch geleert noch umgeschaltet. Die
 * Attrappe bildet die Kern-Form nach: levels ist eine Map in Anlagereihenfolge
 * mit sorted (nach sort, client/documents/scene.mjs prepareEmbeddedDocuments),
 * firstLevel ist der erste Eintrag, initialLevel faellt auf firstLevel zurueck.
 */
const { BeneosUtility } = await import(new URL("./beneos_utility.js", import.meta.url))
const { BeneosAnalytics } = await import(new URL("./beneos_analytics.js", import.meta.url))

/**
 * @param {Array<{id:string,name:string,sort:number,bg?:string,fg?:string}>} ebenen in Anlagereihenfolge
 * @param {{initial?:string}} [opt] id der Startebene
 */
function ebenenSzene(ebenen, opt = {}) {
  const zaehler = { zugriffe: 0 }
  const levelUpdates = []
  const eingebettet = []
  const szenenUpdates = []
  const levels = new Map()
  for (const e of ebenen) {
    levels.set(e.id, {
      id: e.id, _id: e.id, name: e.name, sort: e.sort,
      background: { src: e.bg ?? null },
      foreground: { src: e.fg ?? null },
      async update(d) { levelUpdates.push({ id: e.id, d }); if (!opt.verwirft) setzePfade(levels.get(e.id), d) }
    })
  }
  Object.defineProperty(levels, "sorted", { value: [...levels.values()].sort((a, b) => a.sort - b.sort) })
  const firstLevel = levels.values().next().value
  const szene = {
    id: "sml", name: "Mehrebenen", levels, firstLevel,
    get initialLevel() { return (opt.initial && levels.get(opt.initial)) || firstLevel },
    get background() { zaehler.zugriffe++; return { src: firstLevel.background.src } },
    get foreground() { zaehler.zugriffe++; return firstLevel.foreground.src },
    tiles: new Sammlung(), tokens: [], notes: [], sounds: [],
    async update(d) { szenenUpdates.push(d) },
    async updateEmbeddedDocuments(typ, daten) {
      eingebettet.push({ typ, daten })
      // MO-075: opt.einbetten(typ, n) bestimmt je Aufruf, ob der Kern annimmt
      // ("ok"), still verwirft wie bei einem preUpdate-Veto ("verwirft") oder
      // wirft ("wirft"). n zaehlt die Aufrufe je Dokumentart ab 1.
      const n = eingebettet.filter((e) => e.typ === typ).length
      const verhalten = opt.einbetten?.(typ, n) ?? "ok"
      if (verhalten === "wirft") throw new Error(`${typ} abgelehnt`)
      if (verhalten === "verwirft") return []
      const sammlung = typ === "Level" ? levels : szene.tiles
      const geschrieben = []
      for (const d of daten) {
        const doc = sammlung.get?.(d._id)
        if (doc) { setzePfade(doc, d); geschrieben.push(doc) }
      }
      return geschrieben
    }
  }
  return { szene, zaehler, levelUpdates, eingebettet, szenenUpdates }
}

const B = "beneos_battlemaps/x/"
/** Vier Ebenen in Anlagereihenfolge; der Keller (sort 0) steht an Index 2. */
const VIER = [
  { id: "erd", name: "Erdgeschoss", sort: 1, bg: `${B}erd_4k_bm.webm`, fg: `${B}erd_fg.webp` },
  { id: "ob1", name: "Obergeschoss", sort: 2, bg: `${B}ob1_4k_bm.webm` },
  { id: "kel", name: "Keller", sort: 0, bg: `${B}kel_4k_bm.webm`, fg: `${B}kel_fg.webp` },
  { id: "dach", name: "Dach", sort: 3 }
]

test("Ebenen: Scenepacker liefert Hintergrund und Vordergrund aller vier Ebenen, auch den Keller, ohne Getter der Szene", () => {
  const { szene, zaehler } = ebenenSzene(VIER)
  const pfade = [...iterateScenePaths(szene)]
  for (const p of [`${B}erd_4k_bm.webm`, `${B}erd_fg.webp`, `${B}ob1_4k_bm.webm`, `${B}kel_4k_bm.webm`, `${B}kel_fg.webp`]) {
    assert.ok(pfade.includes(p), p)
  }
  assert.equal(pfade.length, 5)
  assert.equal(zaehler.zugriffe, 0)
})

test("Ebenen: Watcher meldet jede Ebene mit eigener Kennung, Szenenname bleibt, Ebenenname kommt dazu", () => {
  const { szene, zaehler } = ebenenSzene(VIER)
  const refs = collectBeneosRefs(szene)
  const kel = refs.find((r) => r.field === "levels.kel.background.src")
  assert.ok(kel, JSON.stringify(refs.map((r) => r.field)))
  assert.equal(kel.kind, "firstLevelBg")
  assert.equal(kel.entityName, "Mehrebenen")
  assert.equal(kel.levelId, "kel")
  assert.equal(kel.levelName, "Keller")
  const kelFg = refs.find((r) => r.field === "levels.kel.foreground.src")
  assert.equal(kelFg?.kind, "foreground")
  assert.ok(refs.find((r) => r.field === "levels.ob1.background.src"))
  assert.equal(refs.filter((r) => r.entityType === "Scene").length, 5)
  assert.equal(zaehler.zugriffe, 0)
})

test("Ebenen: bei einer einzigen Ebene bekommt der Ref keinen Ebenennamen", () => {
  const { szene } = ebenenSzene([VIER[0]])
  const ref = collectBeneosRefs(szene).find((r) => r.field === "levels.erd.background.src")
  assert.ok(ref)
  assert.equal(ref.levelName ?? null, null)
})

async function leerenFeld(szene, field) {
  const vorher = BeneosRepairDialog._confirm
  BeneosRepairDialog._confirm = async () => true
  game.scenes = { get: () => szene }
  try {
    return await BeneosRepairDialog._actionRemoveAsset({
      entityType: "Scene", entityId: szene.id, field, kind: "firstLevelBg", fileName: "x.webp"
    })
  } finally {
    BeneosRepairDialog._confirm = vorher
    delete game.scenes
  }
}

test("Ebenen: Dialog leert das Feld an der genannten Ebene, nicht an firstLevel", async () => {
  const { szene, levelUpdates, szenenUpdates } = ebenenSzene(VIER)
  assert.equal(await leerenFeld(szene, "levels.kel.background.src"), true)
  assert.deepEqual(levelUpdates, [{ id: "kel", d: { "background.src": null } }])
  assert.deepEqual(szenenUpdates, [])
})

test("Ebenen: die Bestaetigung nennt Szene und Ebene, das Feld kommt aus der Zeile", async () => {
  const { szene } = ebenenSzene(VIER)
  const ref = collectBeneosRefs(szene).find((r) => r.field === "levels.kel.background.src")
  const formatVorher = game.i18n.format
  game.i18n.format = (k, d) => `${k}|${d.type}: ${d.name}`
  let html
  try {
    html = BeneosRepairDialog._renderSourceRow(ref, ref.path, 0)
  } finally {
    game.i18n.format = formatVorher
  }
  assert.match(html, /Scene: Mehrebenen \(Keller\)/, "die sichtbare Zeile nennt die Ebene")
  assert.match(html, /data-field="levels\.kel\.background\.src"/)
  const levelName = /data-level-name="([^"]*)"/.exec(html)?.[1]
  const vorher = BeneosRepairDialog._confirm
  let gefragt = null
  BeneosRepairDialog._confirm = async (_k, daten) => { gefragt = daten; return false }
  game.scenes = { get: () => szene }
  try {
    await BeneosRepairDialog._actionRemoveAsset({
      entityType: "Scene", entityId: szene.id, field: ref.field, kind: ref.kind, fileName: ref.fileName, levelName
    })
  } finally {
    BeneosRepairDialog._confirm = vorher
    delete game.scenes
  }
  assert.equal(gefragt?.parentName, "Mehrebenen (Keller)")
})

test("Bestaetigung: Namen aus der Welt landen maskiert im Dialog-HTML", async () => {
  const vorher = { Dialog: globalThis.Dialog, format: game.i18n.format }
  let inhalt = null
  globalThis.Dialog = class { constructor(d) { inhalt = d.content; d.close?.() } render() {} }
  // Wie der Kern 14.371 (client/helpers/localization.mjs format): Platzhalter roh ersetzen.
  game.i18n.format = (k, d) => `Clear {kind} on {parentName}?`.replace(/{[^}]+}/g, (m) => d[m.slice(1, -1)])
  try {
    await BeneosRepairDialog._confirm("x", { kind: "bg", parentName: `Keep (<img src=x onerror=alert(1)>)` })
  } finally {
    globalThis.Dialog = vorher.Dialog
    game.i18n.format = vorher.format
  }
  assert.ok(inhalt, "Dialog wurde nicht gebaut")
  assert.ok(!inhalt.includes("<img"), inhalt)
  assert.match(inhalt, /&lt;img src=x onerror=alert\(1\)&gt;/)
})

test("Ebenen: Dialog mit unbekannter Ebene meldet keinen Erfolg und schreibt nichts", async () => {
  const { szene, levelUpdates, szenenUpdates } = ebenenSzene(VIER)
  assert.equal(await leerenFeld(szene, "levels.weg.background.src"), false)
  assert.deepEqual(levelUpdates, [])
  assert.deepEqual(szenenUpdates, [])
})

test("Ebenen: Umschalter-Ziele umfassen jede Ebene mit Beneos-Karte, Ziel 0 ist die Startebene", () => {
  const { szene, zaehler } = ebenenSzene(VIER, { initial: "ob1" })
  const ziele = BeneosUtility.collectStaticSwitchTargets(szene)
  assert.deepEqual(ziele.map((z) => [z.kind, z.id]), [["level", "ob1"], ["level", "kel"], ["level", "erd"]])
  assert.equal(zaehler.zugriffe, 0)
})

test("Ebenen: Hintergrund lesen und schreiben treffen beide die Startebene", async () => {
  const { szene, levelUpdates, zaehler } = ebenenSzene(VIER, { initial: "kel" })
  assert.equal(BeneosUtility.getSceneBackgroundSrc(szene), `${B}kel_4k_bm.webm`)
  assert.equal(BeneosAnalytics._sceneBackgroundSrc(szene), `${B}kel_4k_bm.webm`)
  await BeneosUtility.updateSceneBackgroundSrc(szene, "neu.webp")
  assert.deepEqual(levelUpdates, [{ id: "kel", d: { "background.src": "neu.webp" } }])
  assert.equal(BeneosUtility.getSceneBackgroundSrc(szene), "neu.webp")
  assert.equal(zaehler.zugriffe, 0)
})

function mitSpiel(szene, fn) {
  const vorher = { user: game.user, scenes: game.scenes, fetch: globalThis.fetch }
  const sicher = { sched: BeneosUtility.scheduleMapAssetProbeCacheSave, warm: BeneosUtility.warmMapAssetProbe }
  game.user = { isGM: true }
  game.scenes = { get: () => szene, [Symbol.iterator]: function* () { yield szene } }
  globalThis.fetch = async () => ({ ok: true, status: 200, headers: { get: () => "image/webp" } })
  BeneosUtility.scheduleMapAssetProbeCacheSave = () => {}
  BeneosUtility.warmMapAssetProbe = async () => {}
  BeneosUtility._mapAssetProbe.clear()
  return Promise.resolve().then(fn).finally(() => {
    game.user = vorher.user
    game.scenes = vorher.scenes
    globalThis.fetch = vorher.fetch
    BeneosUtility.scheduleMapAssetProbeCacheSave = sicher.sched
    BeneosUtility.warmMapAssetProbe = sicher.warm
    BeneosUtility._mapAssetProbe.clear()
  })
}

test("Ebenen: Umschalten schreibt alle Ebenen mit Beneos-Karte in einem Aufruf", async () => {
  const { szene, eingebettet, levelUpdates, szenenUpdates } = ebenenSzene(VIER)
  await mitSpiel(szene, () => BeneosUtility.switchPhase(szene.id, "toStatic"))
  assert.deepEqual(eingebettet, [{
    typ: "Level",
    daten: [
      { _id: "erd", "background.src": `${B}erd_4k_bm.webp` },
      { _id: "kel", "background.src": `${B}kel_4k_bm.webp` },
      { _id: "ob1", "background.src": `${B}ob1_4k_bm.webp` }
    ]
  }])
  assert.deepEqual(levelUpdates, [])
  assert.deepEqual(szenenUpdates, [])
})

test("Ebenen: Altvertrag isSwitchableBeneosBattlemap meldet scene nur fuer die Startebene", async () => {
  const mitHaupt = ebenenSzene(VIER)
  await mitSpiel(mitHaupt.szene, () => {
    assert.equal(BeneosUtility.isSwitchableBeneosBattlemap(mitHaupt.szene.id, "webm"), "scene")
  })
  const nurNeben = ebenenSzene([VIER[3], VIER[2]])
  await mitSpiel(nurNeben.szene, () => {
    assert.equal(BeneosUtility.isSwitchableBeneosBattlemap(nurNeben.szene.id, "webm"), undefined)
  })
})

test("Ebenen: Watcher-Liste und Supporttext nennen die Ebene, zwei Ebenen mit gleicher Datei bleiben unterscheidbar", () => {
  const gleich = `${B}gleich_4k_bm.webm`
  const { szene } = ebenenSzene([
    { id: "erd", name: "Erdgeschoss", sort: 1, bg: gleich },
    { id: "kel", name: "Keller", sort: 0, bg: gleich }
  ])
  const refs = collectBeneosRefs(szene).filter((r) => r.entityType === "Scene")
  assert.equal(refs.length, 2)
  const eintraege = refs.map(_formatRef)
  assert.match(eintraege[0], /Mehrebenen \(Erdgeschoss\)/)
  assert.match(eintraege[1], /Mehrebenen \(Keller\)/)
  const text = _buildClipboardText(refs)
  assert.match(text, /"Mehrebenen \(Erdgeschoss\)"/)
  assert.match(text, /"Mehrebenen \(Keller\)"/)
})

test("Ebenen: Altvertrag faellt ohne Karte auf der Startebene auf die erste Kachel zurueck", async () => {
  const { szene } = ebenenSzene([VIER[3], VIER[2]])
  szene.tiles = [{ id: "tile1", texture: { src: `${B}kachel_4k_bm.webm` } }]
  await mitSpiel(szene, () => {
    assert.equal(BeneosUtility.isSwitchableBeneosBattlemap(szene.id, "webm"), "tile1")
  })
})

test("v13: Umschalter schreibt Hintergrund auf die Szene und Kacheln eingebettet, nie eine Ebene", async () => {
  const szenenUpdates = []
  const eingebettet = []
  const szene = {
    id: "s13", name: "v13",
    background: { src: `${B}v13_4k_bm.webm` },
    tiles: new Sammlung([["t1", { id: "t1", texture: { src: `${B}t1_4k_bm.webm` } }]]),
    async update(d) { szenenUpdates.push(d); setzePfade(szene, d) },
    async updateEmbeddedDocuments(typ, daten) {
      eingebettet.push({ typ, daten })
      for (const d of daten) setzePfade(szene.tiles.get(d._id), d)
    }
  }
  assert.deepEqual(BeneosUtility.collectStaticSwitchTargets(szene).map((z) => [z.kind, z.id ?? null]), [["scene", null], ["tile", "t1"]])
  await mitSpiel(szene, async () => {
    assert.equal(BeneosUtility.isSwitchableBeneosBattlemap(szene.id, "webm"), "scene")
    await BeneosUtility.switchPhase(szene.id, "toStatic")
  })
  assert.deepEqual(szenenUpdates, [{ "background.src": `${B}v13_4k_bm.webp` }])
  assert.deepEqual(eingebettet, [{ typ: "Tile", daten: [{ _id: "t1", "texture.src": `${B}t1_4k_bm.webp` }] }])
})

// -------------------------------------------- Ehrliche Rueckmeldung MO-075 --
/*
 * MO-075: Der v14-Kern verwirft Schreibaufrufe auch still, ohne zu werfen. Ein
 * preUpdate- oder preDelete-Veto schreibt nichts, ein Pfad ausserhalb des
 * Schemas wird entfernt, eine Kachel mit ungueltigen Daten faellt aus dem
 * Stapel (Kern 14.371 client-backend.mjs). Der Reparaturdialog meldete trotzdem
 * "Removed" und liess die Zeile verschwinden, der Karten-Umschalter liess die
 * Szene halb umgeschaltet zurueck. Beide pruefen jetzt das Ergebnis am Dokument.
 */
async function mitMeldungen(fn) {
  const vorher = globalThis.ui
  const meldungen = []
  globalThis.ui = {
    notifications: {
      info: (m) => meldungen.push(["info", m]),
      warn: (m) => meldungen.push(["warn", m]),
      error: (m) => meldungen.push(["error", m])
    }
  }
  const fehlerVorher = console.error
  console.error = () => {}
  try {
    const ergebnis = await fn()
    return { ergebnis, meldungen }
  } finally {
    globalThis.ui = vorher
    console.error = fehlerVorher
  }
}

async function mitBestaetigung(spiel, fn) {
  const confirmVorher = BeneosRepairDialog._confirm
  const alt = {}
  BeneosRepairDialog._confirm = async () => true
  for (const [k, v] of Object.entries(spiel)) { alt[k] = game[k]; game[k] = v }
  try {
    return await mitMeldungen(fn)
  } finally {
    BeneosRepairDialog._confirm = confirmVorher
    for (const k of Object.keys(spiel)) { if (alt[k] === undefined) delete game[k]; else game[k] = alt[k] }
  }
}

const NICHT = "BENEOS.AssetWatcher.Repair.ActionNotApplied"
const arten = (meldungen) => meldungen.map(([art, m]) => `${art}:${m}`)

test("Ehrlich: verwirft der Kern das Leeren an der Ebene, meldet der Dialog keinen Erfolg und die Zeile bleibt", async () => {
  const { szene } = v14Szene({ verwirft: true })
  const { ergebnis, meldungen } = await mitBestaetigung({ scenes: { get: () => szene } }, () =>
    BeneosRepairDialog._actionRemoveAsset({ entityType: "Scene", entityId: szene.id, field: "levels.lvl.background.src", kind: "firstLevelBg", fileName: "bg.webp" }))
  assert.equal(ergebnis, false)
  assert.deepEqual(arten(meldungen), [`warn:${NICHT}`])
  assert.equal(szene.firstLevel.background.src, "lvl/bg.webp")
})

test("Ehrlich: wirksames Leeren an der Ebene meldet Erfolg wie bisher", async () => {
  const { szene } = v14Szene()
  const { ergebnis, meldungen } = await mitBestaetigung({ scenes: { get: () => szene } }, () =>
    BeneosRepairDialog._actionRemoveAsset({ entityType: "Scene", entityId: szene.id, field: "levels.lvl.background.src", kind: "firstLevelBg", fileName: "bg.webp" }))
  assert.equal(ergebnis, true)
  assert.deepEqual(arten(meldungen), ["info:BENEOS.AssetWatcher.Repair.ActionDoneRemove"])
})

test("Ehrlich: v13-Szenenfeld, das der Kern nicht leert, meldet keinen Erfolg", async () => {
  const szene = { id: "s13", name: "v13", background: { src: "v13/bg.webp" }, async update() {} }
  const { ergebnis, meldungen } = await mitBestaetigung({ scenes: { get: () => szene } }, () =>
    BeneosRepairDialog._actionRemoveAsset({ entityType: "Scene", entityId: szene.id, field: "background.src", kind: "background", fileName: "bg.webp" }))
  assert.equal(ergebnis, false)
  assert.deepEqual(arten(meldungen), [`warn:${NICHT}`])
})

test("Ehrlich: Actor-Feld, das der Kern nicht auf das Standardsymbol setzt, meldet keinen Erfolg", async () => {
  const actor = { id: "a1", name: "Ork", img: "beneos_assets/ork.webp", async update() {} }
  const { ergebnis, meldungen } = await mitBestaetigung({ actors: { get: () => actor } }, () =>
    BeneosRepairDialog._actionRemoveAsset({ entityType: "Actor", entityId: "a1", field: "img", kind: "actor-img", fileName: "ork.webp" }))
  assert.equal(ergebnis, false)
  assert.deepEqual(arten(meldungen), [`warn:${NICHT}`])
})

test("Ehrlich: Actor-Feld, das der Kern setzt, meldet Erfolg", async () => {
  const actor = { id: "a1", name: "Ork", img: "beneos_assets/ork.webp", async update(d) { setzePfade(actor, d) } }
  const { ergebnis } = await mitBestaetigung({ actors: { get: () => actor } }, () =>
    BeneosRepairDialog._actionRemoveAsset({ entityType: "Actor", entityId: "a1", field: "img", kind: "actor-img", fileName: "ork.webp" }))
  assert.equal(ergebnis, true)
  assert.equal(actor.img, "icons/svg/mystery-man.svg")
})

function kachelSzene(verwirft) {
  const tiles = new Sammlung([["t1", { id: "t1" }]])
  return {
    id: "sk", name: "Kacheln", tiles,
    async deleteEmbeddedDocuments(typ, ids) {
      if (verwirft) return []
      return ids.map((id) => { const d = tiles.get(id); tiles.delete(id); return d })
    }
  }
}

test("Ehrlich: Loeschen einer Kachel mit Veto meldet keinen Erfolg", async () => {
  const szene = kachelSzene(true)
  const { ergebnis, meldungen } = await mitBestaetigung({ scenes: { get: () => szene } }, () =>
    BeneosRepairDialog._actionRemoveAsset({ entityType: "Tile", entityId: "t1", ownerType: "Scene", ownerId: "sk", kind: "tile", fileName: "t.webp" }))
  assert.equal(ergebnis, false)
  assert.deepEqual(arten(meldungen), [`warn:${NICHT}`])
})

test("Ehrlich: wirksames Loeschen einer Kachel meldet Erfolg", async () => {
  const szene = kachelSzene(false)
  const { ergebnis } = await mitBestaetigung({ scenes: { get: () => szene } }, () =>
    BeneosRepairDialog._actionRemoveAsset({ entityType: "Tile", entityId: "t1", ownerType: "Scene", ownerId: "sk", kind: "tile", fileName: "t.webp" }))
  assert.equal(ergebnis, true)
})

test("Ehrlich: Loeschen der ganzen Szene mit Veto meldet keinen Erfolg", async () => {
  const szene = { id: "sx", name: "Burg", async delete() { return undefined } }
  const { ergebnis, meldungen } = await mitBestaetigung({ scenes: { get: () => szene } }, () =>
    BeneosRepairDialog._actionDeleteEntity({ entityType: "Scene", entityId: "sx", entityName: "Burg", fileName: "bg.webp" }))
  assert.equal(ergebnis, false)
  assert.deepEqual(arten(meldungen), [`warn:${NICHT}`])
})

test("Ehrlich: wirksames Loeschen der ganzen Szene meldet Erfolg", async () => {
  const szene = { id: "sx", name: "Burg", async delete() { return szene } }
  const { ergebnis } = await mitBestaetigung({ scenes: { get: () => szene } }, () =>
    BeneosRepairDialog._actionDeleteEntity({ entityType: "Scene", entityId: "sx", entityName: "Burg", fileName: "bg.webp" }))
  assert.equal(ergebnis, true)
})

function actorMitItem(wirkt) {
  const eff = { id: "e1", icon: "beneos_assets/e.webp", async update(d) { if (wirkt) setzePfade(eff, d) } }
  const item = { id: "i1", img: "beneos_assets/i.webp", effects: new Sammlung([["e1", eff]]), async update(d) { if (wirkt) setzePfade(item, d) } }
  const actor = { id: "a1", items: new Sammlung([["i1", item]]), effects: new Sammlung([["e1", eff]]) }
  return { actor, item, eff }
}

test("Ehrlich: Symbol zuruecksetzen ohne passenden Effekt meldet keinen Erfolg", async () => {
  const { actor } = actorMitItem(true)
  const { ergebnis, meldungen } = await mitBestaetigung({ actors: new Sammlung([["a1", actor]]) }, () =>
    BeneosRepairDialog._actionResetIcon({ kind: "item-effect-icon", ownerId: "i1", entityId: "fehlt", field: "icon", fileName: "e.webp" }))
  assert.equal(ergebnis, false)
  assert.deepEqual(arten(meldungen), [`warn:${NICHT}`])
})

test("Ehrlich: Symbol zuruecksetzen mit unbekannter Art meldet keinen Erfolg", async () => {
  const { actor } = actorMitItem(true)
  const { ergebnis, meldungen } = await mitBestaetigung({ actors: new Sammlung([["a1", actor]]) }, () =>
    BeneosRepairDialog._actionResetIcon({ kind: "unbekannt", ownerId: "a1", entityId: "i1", fileName: "i.webp" }))
  assert.equal(ergebnis, false)
  assert.deepEqual(arten(meldungen), [`warn:${NICHT}`])
})

test("Ehrlich: Symbol zuruecksetzen, das der Kern verwirft, meldet keinen Erfolg", async () => {
  const { actor } = actorMitItem(false)
  const { ergebnis, meldungen } = await mitBestaetigung({ actors: new Sammlung([["a1", actor]]) }, () =>
    BeneosRepairDialog._actionResetIcon({ kind: "item-img", ownerId: "a1", entityId: "i1", fileName: "i.webp" }))
  assert.equal(ergebnis, false)
  assert.deepEqual(arten(meldungen), [`warn:${NICHT}`])
})

test("Ehrlich: wirksames Zuruecksetzen von Item- und Effektsymbol meldet Erfolg", async () => {
  const { actor, item, eff } = actorMitItem(true)
  const spiel = { actors: new Sammlung([["a1", actor]]) }
  assert.equal((await mitBestaetigung(spiel, () =>
    BeneosRepairDialog._actionResetIcon({ kind: "item-img", ownerId: "a1", entityId: "i1", path: "beneos_assets/i.webp", fileName: "i.webp" }))).ergebnis, true)
  assert.equal(item.img, "icons/svg/item-bag.svg")
  assert.equal((await mitBestaetigung(spiel, () =>
    BeneosRepairDialog._actionResetIcon({ kind: "item-effect-icon", ownerId: "i1", entityId: "e1", field: "icon", path: "beneos_assets/e.webp", fileName: "e.webp" }))).ergebnis, true)
  assert.equal(eff.icon, "icons/svg/aura.svg")
})

/** Zwei Ebenen mit Karte und eine Kachel; einbetten steuert den Kern je Aufruf. */
function ignorierSzene(art) {
  const flaggen = {}
  return {
    id: "si", name: "Ignorieren",
    getFlag: (m, k) => flaggen[`${m}.${k}`],
    async setFlag(m, k, v) {
      if (art === "wirft") throw new Error("setFlag abgelehnt")
      if (art !== "verwirft") flaggen[`${m}.${k}`] = v
    }
  }
}
const ignoriere = (szene) => mitBestaetigung({ scenes: { get: () => szene } }, () =>
  BeneosRepairDialog._actionIgnore({ entityType: "Scene", entityId: "si", path: "a/bg_4k_bm.webp", fileName: "bg_4k_bm.webp" }))

for (const art of ["wirft", "verwirft"]) {
  test(`Ehrlich: Ignorieren, dessen Markierung ${art === "wirft" ? "beim Speichern wirft" : "still verworfen wird"}, meldet keinen Erfolg`, async () => {
    const { ergebnis, meldungen } = await ignoriere(ignorierSzene(art))
    assert.equal(ergebnis, false)
    assert.deepEqual(arten(meldungen), [`warn:${NICHT}`])
  })
}

test("Ehrlich: wirksames Ignorieren speichert die Markierung und meldet Erfolg", async () => {
  const szene = ignorierSzene("ok")
  const { ergebnis, meldungen } = await ignoriere(szene)
  assert.equal(ergebnis, true)
  assert.deepEqual(szene.getFlag("beneos-module", "dismissedMissingAssets"), ["a/bg_4k_bm.webp"])
  assert.deepEqual(arten(meldungen), ["info:BENEOS.AssetWatcher.Repair.ActionDoneIgnore"])
})

function umschaltSzene(einbetten) {
  const s = ebenenSzene([VIER[0], VIER[2]], { einbetten })
  s.szene.tiles.set("t1", { id: "t1", texture: { src: `${B}t1_4k_bm.webm` } })
  return s
}
const kartenStand = (szene) => [
  szene.levels.get("erd").background.src, szene.levels.get("kel").background.src, szene.tiles.get("t1").texture.src
]
const ALT = [`${B}erd_4k_bm.webm`, `${B}kel_4k_bm.webm`, `${B}t1_4k_bm.webm`]

test("Umschalten ehrlich: Erfolg schreibt alles, meldet nichts und nimmt nichts zurueck", async () => {
  const { szene, eingebettet } = umschaltSzene()
  const { ergebnis, meldungen } = await mitMeldungen(() => mitSpiel(szene, () => BeneosUtility.switchPhase(szene.id, "toStatic")))
  assert.equal(ergebnis, true)
  assert.deepEqual(meldungen, [])
  assert.deepEqual(eingebettet.map((e) => e.typ), ["Level", "Tile"])
  assert.deepEqual(kartenStand(szene), [`${B}erd_4k_bm.webp`, `${B}kel_4k_bm.webp`, `${B}t1_4k_bm.webp`])
})

test("Umschalten ehrlich: wirft die Kachel nach den Ebenen, werden die Ebenen zurueckgenommen und die Szene ist unveraendert", async () => {
  const { szene } = umschaltSzene((typ) => (typ === "Tile" ? "wirft" : "ok"))
  const { ergebnis, meldungen } = await mitMeldungen(() => mitSpiel(szene, () => BeneosUtility.switchPhase(szene.id, "toStatic")))
  assert.equal(ergebnis, false)
  assert.deepEqual(kartenStand(szene), ALT)
  assert.deepEqual(arten(meldungen), ["error:BENEOS.Scene.StaticMap.SwitchFailed"])
})

test("Umschalten ehrlich: verwirft der Kern die Kachel still, wird ebenfalls zurueckgenommen", async () => {
  const { szene } = umschaltSzene((typ) => (typ === "Tile" ? "verwirft" : "ok"))
  const { ergebnis, meldungen } = await mitMeldungen(() => mitSpiel(szene, () => BeneosUtility.switchPhase(szene.id, "toStatic")))
  assert.equal(ergebnis, false)
  assert.deepEqual(kartenStand(szene), ALT)
  assert.deepEqual(arten(meldungen), ["error:BENEOS.Scene.StaticMap.SwitchFailed"])
})

test("Umschalten ehrlich: wirkt die Ruecknahme nicht, heisst die Meldung teilweise umgeschaltet", async () => {
  const { szene } = umschaltSzene((typ, n) => (typ === "Tile" ? "wirft" : (n === 1 ? "ok" : "verwirft")))
  const { ergebnis, meldungen } = await mitMeldungen(() => mitSpiel(szene, () => BeneosUtility.switchPhase(szene.id, "toStatic")))
  assert.equal(ergebnis, false)
  assert.deepEqual(kartenStand(szene), [`${B}erd_4k_bm.webp`, `${B}kel_4k_bm.webp`, `${B}t1_4k_bm.webm`])
  assert.deepEqual(arten(meldungen), ["error:BENEOS.Scene.StaticMap.SwitchPartial"])
})

test("Umschalten ehrlich: wirft schon der erste Schritt, gibt es keine Ruecknahme und die Szene ist unveraendert", async () => {
  const { szene, eingebettet } = umschaltSzene((typ) => (typ === "Level" ? "wirft" : "ok"))
  const { ergebnis, meldungen } = await mitMeldungen(() => mitSpiel(szene, () => BeneosUtility.switchPhase(szene.id, "toStatic")))
  assert.equal(ergebnis, false)
  assert.deepEqual(eingebettet.map((e) => e.typ), ["Level"])
  assert.deepEqual(kartenStand(szene), ALT)
  assert.deepEqual(arten(meldungen), ["error:BENEOS.Scene.StaticMap.SwitchFailed"])
})

test("Umschalten ehrlich: v13, wirft die Kachel, wird der Szenenhintergrund zurueckgeschrieben", async () => {
  const szenenUpdates = []
  const szene = {
    id: "s13w", name: "v13",
    background: { src: `${B}v13_4k_bm.webm` },
    tiles: new Sammlung([["t1", { id: "t1", texture: { src: `${B}t1_4k_bm.webm` } }]]),
    async update(d) { szenenUpdates.push(d); setzePfade(szene, d) },
    async updateEmbeddedDocuments() { throw new Error("Tile abgelehnt") }
  }
  const { ergebnis, meldungen } = await mitMeldungen(() => mitSpiel(szene, () => BeneosUtility.switchPhase(szene.id, "toStatic")))
  assert.equal(ergebnis, false)
  assert.equal(szene.background.src, `${B}v13_4k_bm.webm`)
  assert.deepEqual(szenenUpdates, [{ "background.src": `${B}v13_4k_bm.webp` }, { "background.src": `${B}v13_4k_bm.webm` }])
  assert.deepEqual(arten(meldungen), ["error:BENEOS.Scene.StaticMap.SwitchFailed"])
})

/*
 * MO-081: der Scenepacker pruefte nach dem Import das Bild einer Wurftabelle
 * nicht, Watcher und Pfadreparatur schon. Und der Supporttext, den Kunden in
 * ein Ticket kopieren, trug Gedankenstriche.
 */
test("MO-081: Scenepacker prueft das Tabellenbild und die Ergebnisbilder", () => {
  const tabelle = { img: `${B}table.webp`, results: [{ img: `${B}r1.webp` }, { img: "" }, { img: `${B}r2.webp` }] }
  assert.deepEqual([...iterateTablePaths(tabelle)], [`${B}table.webp`, `${B}r1.webp`, `${B}r2.webp`])
  assert.deepEqual([...iterateTablePaths({ img: null, results: [] })], [])
})

test("MO-081: Supporttext ohne Gedankenstrich, auch ohne Namen und ohne Uebersetzung", () => {
  const refs = [
    { kind: "token", entityType: "Token", entityName: "", ownerType: "Scene", ownerName: "Dungeon", fileName: "goblin.webp", path: `${B}goblin.webp` },
    { kind: "token", entityType: "Token", entityName: "Ork", ownerType: "Scene", ownerName: "Dungeon", fileName: "ork.webp", path: `${B}ork.webp` },
  ]
  const strich = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`)
  const text = _buildClipboardText(refs)
  assert.ok(!strich.test(text), text)
  assert.match(text, /Scene: "Dungeon" \(Token: -\), token/)
  assert.match(text, /Scene: "Dungeon" \(Token: Ork\), token/)
  const localize = game.i18n.localize
  game.i18n.localize = undefined
  try {
    const roh = _buildClipboardText(refs)
    assert.equal(roh.split("\n")[0], "Beneos Asset Watcher, Missing Files")
    assert.ok(!strich.test(roh), roh)
  } finally { game.i18n.localize = localize }
})

test("MO-081: Troubleshooting Report ohne Gedankenstrich", () => {
  const strich = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`)
  const text = BeneosRepairDialog._buildTroubleshootingReport({ scope: "world", mappings: [], unresolved: [], stats: {}, result: { updated: 0, errors: [] }, stillMissingRefs: [] })
  assert.equal(text.split("\n")[0], "=== Beneos Asset Repair, Troubleshooting Report ===")
  assert.ok(!strich.test(text), text)
})

test("MO-081: Quellzeile im Reparaturdialog ohne Gedankenstrich, auch ohne Namen", () => {
  const strich = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`)
  const ref = { kind: "token", entityType: "Token", entityId: "t1", entityName: "", ownerType: "Scene", ownerId: "s1", ownerName: "Dungeon", fileName: "goblin.webp", path: `${B}goblin.webp`, field: "texture.src" }
  const html = BeneosRepairDialog._renderSourceRow(ref, ref.path, 0)
  assert.ok(!strich.test(html), html)
})
