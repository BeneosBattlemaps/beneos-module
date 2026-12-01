/**
 * szenen-update.test.mjs
 *
 *   node --test scripts/cloud-v2/szenen-update.test.mjs
 *
 * MO-091, zwei Regeln des schonenden Szenen-Updates, ohne Foundry
 * (Attrappen fuer die Globals wie in release-alias-vergleich.test.mjs):
 *
 *   Teil 1  Ein neuer Szenenname aus dem Paket kommt an, solange der Kunde
 *           die Szene nicht selbst umbenannt hat. Belegt wird das mit dem
 *           Namen, den der Merker packEmbedIds beim letzten Lauf gemerkt hat.
 *   Teil 2  Eine Szene dieses Release, die das Paket nicht mehr enthaelt,
 *           wird genannt. Geloescht wird nichts.
 *
 * Je Regel ein Wert, dessen Ergebnis sich aendern muss, und einer, dessen
 * Ergebnis gleich bleiben muss, dazu die Faelle aus dem Kalt-Review.
 */
import { test } from "node:test"
import assert from "node:assert/strict"

// Welt und Vermerk als Attrappen, so dass auch der echte run() laeuft (Teil
// "Verdrahtung" unten, Kalt-Review MO-091). Die reinen Funktionen brauchen
// davon nichts.
const stub = class {}
for (const n of ["FormApplication", "Application"]) globalThis[n] = stub
const dialoge = []
globalThis.Dialog = class { constructor(o) { dialoge.push(o) } render() {} }
globalThis.foundry = { utils: { randomID: () => "x".repeat(16), mergeObject: (a, b) => ({ ...a, ...b }), duplicate: (o) => JSON.parse(JSON.stringify(o)) }, applications: { api: { ApplicationV2: stub, HandlebarsApplicationMixin: (c) => c, DialogV2: stub } } }
const welt = new Map()
let vermerk = {}
globalThis.game = {
  settings: { get: (_m, k) => (k === "battlemap-installs" ? vermerk : null), set: async (_m, k, v) => { if (k === "battlemap-installs") vermerk = v } },
  i18n: { has: () => false, localize: (k) => k, format: (k, d) => `${k}|${d?.names ?? ""}` },
  scenes: { get: (id) => welt.get(id) || null },
  system: { id: "dnd5e" },
}
globalThis.Hooks = { on() {}, once() {}, callAll() {} }
globalThis.ui = { notifications: { info() {}, warn() {}, error() {} } }
globalThis.window = globalThis
globalThis.document = { createElement: () => ({ style: {}, appendChild() {}, setAttribute() {} }), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, head: { appendChild() {} }, body: { appendChild() {} } }
let kopiert = ""
Object.defineProperty(globalThis, "navigator", { configurable: true, value: { clipboard: { writeText: async (t) => { kopiert = t } } } })
const abschluss = []
const fortschritt = new Proxy({
  markCompleted(o) { abschluss.push(["markCompleted", o]) },
  markCompletedWithIssues(o) { abschluss.push(["issues", o]) },
  markFailed(m) { abschluss.push(["failed", m]) },
}, { get: (t, k) => (k in t ? t[k] : (k === "then" ? undefined : () => {})) })
globalThis.BeneosBattlemapInstallProgress = { open: async () => fortschritt }
globalThis.FilePicker = { createDirectory: async () => ({}), upload: async (_s, dir, file) => ({ path: `${dir}/${file.name}` }), browse: async () => ({ files: [], dirs: [] }) }

const FELDER = ["tokens", "tiles", "walls", "lights", "sounds", "notes", "drawings", "regions", "templates"]
function weltSzene(id, name, flag) {
  const s = { id, name, thumb: "x.webp", flags: { "beneos-module": flag ? { packEmbedIds: flag } : {} }, updates: [],
    getFlag(m, k) { return this.flags?.[m]?.[k] },
    async setFlag(m, k, v) { this.flags[m] ??= {}; this.flags[m][k] = v },
    async update(u) { this.updates.push(u); if (u.name !== undefined) this.name = u.name },
    async deleteEmbeddedDocuments() {}, async updateEmbeddedDocuments() {}, async createEmbeddedDocuments() {} }
  for (const f of FELDER) s[f] = []
  return s
}
globalThis.Scene = class {
  static async createDocuments(arr) { return arr.map(d => { const s = weltSzene(d._id, d.name, null); welt.set(d._id, s); return s }) }
  static async deleteDocuments() {}
}

const { szenenNameNachUpdate, packEmbedIdsMerker, zurueckgezogeneSzenen, zurueckgezogenSatz, BeneosNativeBattlemapInstaller } = await import("./beneos-native-installer.mjs")
const { zurueckgezogenBlock } = await import("./beneos-install-report.mjs")
const { BeneosBattlemapInstallProgress } = await import("./beneos-install-progress.mjs")

// ---------------------------------------------------------------- Teil 1

const merker = (name, releaseDir = "bm_0300") => ({ releaseDir, ids: {}, name })

test("Teil 1: Szene traegt den gemerkten Namen, das Paket einen neuen: der neue kommt an", () => {
  assert.equal(szenenNameNachUpdate("Old Forest", "New Forest", merker("Old Forest"), "bm_0300"), "New Forest")
})

test("Teil 1, Gegenwert: der Kunde hat umbenannt, sein Name bleibt", () => {
  assert.equal(szenenNameNachUpdate("Unser Lagerplatz", "New Forest", merker("Old Forest"), "bm_0300"), null)
})

test("Teil 1: gleicher Name im Paket aendert nichts", () => {
  assert.equal(szenenNameNachUpdate("Old Forest", "Old Forest", merker("Old Forest"), "bm_0300"), null)
})

test("Teil 1: ohne Merker oder ohne Namen im Merker bleibt der Name (Altbestand)", () => {
  assert.equal(szenenNameNachUpdate("Old Forest", "New Forest", null, "bm_0300"), null)
  assert.equal(szenenNameNachUpdate("Old Forest", "New Forest", { releaseDir: "bm_0300", ids: {} }, "bm_0300"), null)
})

test("Teil 1: der Merker eines anderen Release zaehlt nicht, der Alias desselben schon", () => {
  assert.equal(szenenNameNachUpdate("Old Forest", "New Forest", merker("Old Forest", "bm_0042b"), "bm_9108"), null)
  assert.equal(szenenNameNachUpdate("Old Forest", "New Forest", merker("Old Forest", "bm_0057b"), "bm_9108"), "New Forest")
})

test("Teil 1: der Merker traegt den Paketnamen und das Release", () => {
  const m = packEmbedIdsMerker({ name: "New Forest", tokens: [{ _id: "t1" }], walls: [] }, "bm_0300")
  assert.equal(m.name, "New Forest")
  assert.equal(m.releaseDir, "bm_0300")
  assert.deepEqual(m.ids.tokens, ["t1"])
})

// Variante A (Betreiberentscheid 01.12.2026): der erste Lauf ohne Namensmerker
// merkt den Paketnamen. Eine schon frueher umbenannte Szene bleibt damit auch
// im zweiten Lauf geschuetzt; eine Umbenennung des Pakets ab jetzt kommt an.
test("Teil 1, zwei Laeufe: Altbestand bleibt geschuetzt, die naechste Paketumbenennung kommt an", () => {
  const welt = { name: "Old Forest", merker: null }
  const lauf = (packName) => {
    const neu = szenenNameNachUpdate(welt.name, packName, welt.merker, "bm_0300")
    if (neu) welt.name = neu
    welt.merker = packEmbedIdsMerker({ name: packName }, "bm_0300")
  }
  lauf("New Forest")            // Release hatte schon umbenannt, Merker fehlte
  assert.equal(welt.name, "Old Forest")
  lauf("New Forest")            // zweiter Lauf, Paket unveraendert
  assert.equal(welt.name, "Old Forest")
  lauf("Newer Forest")          // erneute Umbenennung im Paket
  assert.equal(welt.name, "Old Forest", "weicht vom gemerkten ab, gilt als Kundenname")

  const frisch = { name: "New Forest", merker: null }
  const lauf2 = (packName) => {
    const neu = szenenNameNachUpdate(frisch.name, packName, frisch.merker, "bm_0300")
    if (neu) frisch.name = neu
    frisch.merker = packEmbedIdsMerker({ name: packName }, "bm_0300")
  }
  lauf2("New Forest")
  lauf2("Newer Forest")
  assert.equal(frisch.name, "Newer Forest")
})

// ---------------------------------------------------------------- Teil 2

const sz = (id, name, merkerReleaseDir = "bm_0300") => ({ id, name, merkerReleaseDir })

test("Teil 2: eine Szene des Release, die das Paket nicht mehr hat, wird genannt", () => {
  const r = zurueckgezogeneSzenen([sz("a", "Alpha"), sz("b", "Beta")], ["a"], new Set(["a", "b"]), "bm_0300")
  assert.deepEqual(r, [{ id: "b", name: "Beta" }])
})

test("Teil 2, Gegenwert: eine Szene, die noch im Paket steht, wird nicht genannt", () => {
  const r = zurueckgezogeneSzenen([sz("a", "Alpha"), sz("b", "Beta")], ["a", "b"], new Set(["a", "b"]), "bm_0300")
  assert.deepEqual(r, [])
})

test("Teil 2: eine Kopie traegt den Merker, steht aber nicht im Vermerk: nicht genannt", () => {
  const r = zurueckgezogeneSzenen([sz("kopie", "Alpha (Copy)")], ["a"], new Set(["a"]), "bm_0300")
  assert.deepEqual(r, [])
})

test("Teil 2: eine fremde Szene im Vermerk ohne Merker wird nicht genannt", () => {
  const r = zurueckgezogeneSzenen([sz("f", "Kundentaverne", null)], ["a"], new Set(["a", "f"]), "bm_0300")
  assert.deepEqual(r, [])
})

test("Teil 2: eine Szene mit dem Merker eines anderen Release wird nicht genannt", () => {
  const r = zurueckgezogeneSzenen([sz("b", "Beta", "bm_0042b")], ["a"], new Set(["a", "b"]), "bm_9108")
  assert.deepEqual(r, [])
})

test("Teil 2: leere Paketliste (Scene.json nicht gelesen) nennt nichts", () => {
  const r = zurueckgezogeneSzenen([sz("a", "Alpha"), sz("b", "Beta")], [], new Set(["a", "b"]), "bm_0300")
  assert.deepEqual(r, [])
})

test("Teil 2: ohne Release-Schluessel nennt nichts", () => {
  const r = zurueckgezogeneSzenen([sz("b", "Beta", "")], ["a"], new Set(["a", "b"]), "")
  assert.deepEqual(r, [])
})

test("Teil 2: nach Name sortiert, der Alias desselben Release zaehlt", () => {
  const r = zurueckgezogeneSzenen([sz("z", "Zeta", "bm_0057b"), sz("c", "Gamma", "bm_0057b")], ["a"], new Set(["a", "z", "c"]), "bm_9108")
  assert.deepEqual(r.map(s => s.name), ["Gamma", "Zeta"])
})

// ---------------------------------------------------------------- Anzeige

test("Anzeige: der Satz nennt die Namen, leer gibt keinen Satz", () => {
  const fmt = (k, d) => `${k}|${d.names}`
  assert.equal(zurueckgezogenSatz([{ id: "b", name: "Beta" }, { id: "c", name: "Gamma" }], fmt), "BENEOS.Cloud.Install.WithdrawnScenes|Beta, Gamma")
  assert.equal(zurueckgezogenSatz([], fmt), "")
})

test("Anzeige: der Berichtsblock maskiert die Namen, ohne Szenen ist er leer", () => {
  const b = zurueckgezogenBlock({ withdrawnScenes: [{ id: "b", name: "<b>Beta</b>" }] })
  assert.match(b.html, /&lt;b&gt;Beta&lt;\/b&gt;/)
  assert.doesNotMatch(b.html, /<b>Beta/)
  assert.deepEqual(b.zeilen, ["", "Withdrawn scenes: <b>Beta</b>"])
  assert.deepEqual(zurueckgezogenBlock({}), { html: "", zeilen: [] })
})

test("Anzeige: das Fortschrittsfenster haengt den Satz an die Abschlussmeldung, ohne Satz nichts", () => {
  const fenster = new BeneosBattlemapInstallProgress({})
  fenster.render = () => {}
  fenster.markCompleted({ noChanges: false, zusatz: "This release no longer contains: Beta Cave." })
  assert.equal(fenster._completedMessage, "BENEOS.Cloud.Bmap.InstallProgress.CompletedBody This release no longer contains: Beta Cave.")
  fenster.markCompleted({ noChanges: false })
  assert.equal(fenster._completedMessage, "BENEOS.Cloud.Bmap.InstallProgress.CompletedBody")
})

test("Teil 1: Leerraum am Rand zaehlt nicht als Umbenennung (Foundry trimmt den Szenennamen)", () => {
  assert.equal(packEmbedIdsMerker({ name: " Old Forest " }, "bm_0300").name, "Old Forest")
  assert.equal(szenenNameNachUpdate("Old Forest", " New Forest ", merker("Old Forest "), "bm_0300"), "New Forest")
  assert.equal(szenenNameNachUpdate("Old Forest", "Old Forest ", merker("Old Forest"), "bm_0300"), null)
})

// ---------------------------------------------------------------- Verdrahtung
// Der echte run() mit ZIP-Quelle. Welt: a traegt den gemerkten Paketnamen,
// b ist zurueckgezogen, c hat der Kunde umbenannt.

const enc = (o) => () => new TextEncoder().encode(JSON.stringify(o))
async function lauf({ pack, extra = [], sceneSlugs = null }) {
  welt.clear(); abschluss.length = 0; dialoge.length = 0; kopiert = ""
  // Das echte Fenstermodul (Test oben) setzt sich beim Import selbst als Global.
  globalThis.BeneosBattlemapInstallProgress = { open: async () => fortschritt }
  welt.set("a", weltSzene("a", "Old Forest", { releaseDir: "bm_0300", ids: {}, name: "Old Forest" }))
  welt.set("b", weltSzene("b", "Beta Cave", { releaseDir: "bm_0300", ids: {} }))
  welt.set("c", weltSzene("c", "Unser Lager", { releaseDir: "bm_0300", ids: {}, name: "Camp" }))
  for (const [id, name] of extra) welt.set(id, weltSzene(id, name, null))
  vermerk = { bm_0300: { releaseDir: "bm_0300", variant: "", sceneIds: ["a", "b", "c"] } }
  const entries = new Map([["data/Scene.json", enc(pack)]])
  if (sceneSlugs) {
    entries.set(".scenes/a.json", enc({ scene_id: "a", files: [{ path: "data/assets/a.webp" }] }))
    entries.set("data/assets/a.webp", () => new Uint8Array([1, 2, 3]))
  }
  const still = { warn: console.warn, debug: console.debug, log: console.log, error: console.error }
  console.warn = console.debug = console.log = console.error = () => {}
  try {
    return await BeneosNativeBattlemapInstaller.install({ packageId: "zip_mo091",
      source: { kind: "zip", entries }, record: { releaseDir: "bm_0300" }, overwrite: true, sceneSlugs })
  } finally { Object.assign(console, still) }
}
const PACK = [{ _id: "a", name: "New Forest" }, { _id: "c", name: "New Camp" }]

test("Verdrahtung: das Update schreibt den Paketnamen, der Kundenname bleibt, der Merker merkt den Paketnamen", async () => {
  const inst = await lauf({ pack: PACK })
  assert.equal(inst.ausgang, "fertig")
  assert.equal(welt.get("a").name, "New Forest")
  assert.equal(welt.get("c").name, "Unser Lager")
  assert.equal(welt.get("c").getFlag("beneos-module", "packEmbedIds").name, "New Camp")
})

test("Verdrahtung: die Abschlussmeldung nennt die zurueckgezogene Szene", async () => {
  const inst = await lauf({ pack: PACK })
  assert.deepEqual(inst._result.withdrawnScenes, [{ id: "b", name: "Beta Cave" }])
  assert.deepEqual(abschluss, [["markCompleted", { noChanges: false, zusatz: "BENEOS.Cloud.Install.WithdrawnScenes|Beta Cave" }]])
})

test("Verdrahtung, Gegenwert: steht b noch im Paket, gibt es keinen Zusatz", async () => {
  await lauf({ pack: [...PACK, { _id: "b", name: "Beta Cave" }] })
  assert.deepEqual(abschluss, [["markCompleted", { noChanges: false, zusatz: "" }]])
})

test("Verdrahtung: mit Fehlern nennt der Bericht die Szene, im HTML und im kopierten Text", async () => {
  // f ist eine fremde Kundenszene mit der Kennung einer Paketszene: Kollision, also ein Fehler.
  await lauf({ pack: [...PACK, { _id: "f", name: "Pack Tavern" }], extra: [["f", "Kundentaverne"]] })
  assert.equal(abschluss[0][0], "issues")
  assert.equal(dialoge.length, 1)
  assert.match(dialoge[0].content, /This release no longer contains: Beta Cave\./)
  await dialoge[0].buttons.copy.callback()
  assert.match(kopiert, /\nWithdrawn scenes: Beta Cave$/)
})

test("Verdrahtung: ein Lauf fuer einzelne Szenen nennt nichts", async () => {
  const inst = await lauf({ pack: PACK, sceneSlugs: ["a"] })
  assert.ok(inst._sceneScope, "der Lauf muss wirklich auf eine Szene begrenzt sein")
  assert.deepEqual(inst._result.withdrawnScenes, [])
  // Der Szenen-Lauf endet in dieser Attrappe mit einem Teilfehler; geprueft
  // wird deshalb, dass weder Fenster noch Bericht die Szene b nennen.
  assert.doesNotMatch(JSON.stringify(abschluss), /Beta Cave/)
  assert.ok(dialoge.every(d => !/no longer contains/.test(d.content)))
})
