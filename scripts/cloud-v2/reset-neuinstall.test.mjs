/**
 * reset-neuinstall.test.mjs
 *
 * MO-158 (#9 aus dem Slop-Audit 2026-12-03, rote Probe MO-108), ohne Foundry:
 *
 *   node --test scripts/cloud-v2/reset-neuinstall.test.mjs
 *
 * "Delete existing and reinstall fresh" (BeneosCloud._resetAndReinstall)
 * loescht die Szenen-Token und die Welt-Actors einer Kreatur und importiert
 * dann eine frische Kopie. Bis MO-158 fing es jeden Loeschfehler mit einer
 * Konsolenwarnung ab, importierte trotzdem und meldete die geplanten Zahlen:
 * Scheiterte die Actor-Loeschung (etwa fehlende Rechte), lag die Kreatur
 * danach doppelt in der Welt, und die Meldung sagte "replaced 2 world actors".
 *
 * Jetzt misst die Methode nach dem Loeschen, was noch steht. Ein stehender
 * alter Actor sperrt den Neuimport und fuehrt zu ResetIncomplete; ein
 * stehender Szenen-Token sperrt nichts, die Meldung nennt dann die echte Zahl.
 */
import { test } from "node:test"
import assert from "node:assert/strict"

// --- Attrappen fuer die Importkette von beneos_cloud.js (Muster bindung-verloren.test.mjs)
const stub = class {}
for (const n of ["FormApplication", "Application", "Dialog"]) globalThis[n] ??= stub
let dialogAntwort = "yes"
class DialogV2 { static async wait() { return dialogAntwort } }
globalThis.foundry ??= { utils: { randomID: () => "x".repeat(16), mergeObject: (a, b) => ({ ...a, ...b }) }, applications: { api: { ApplicationV2: stub, HandlebarsApplicationMixin: (c) => c, DialogV2 } } }
globalThis.foundry.applications.handlebars ??= {}
globalThis.foundry.applications.apps ??= {}
globalThis.foundry.applications.ux ??= {}
// Die Welt: Actors nach Kennung; loeschen entfernt sie, wenn es nicht scheitern soll.
const welt = new Map()
let importe = 0
globalThis.game ??= {
  settings: { get: () => undefined, set: async () => {}, register() {}, registerMenu() {} },
  i18n: { localize: (k) => k, format: (k, d) => `${k} ${JSON.stringify(d)}` },
  user: { isGM: true },
  scenes: { get: () => null },
  modules: { get: () => null },
  actors: {
    get: (id) => welt.get(id) ?? null,
    importFromCompendium: async () => { importe++; return { setFlag: async () => {} } },
  },
  beneos: {},
}
globalThis.Hooks ??= { on() {}, once() {}, callAll() {} }
let meldungen = []
globalThis.ui ??= { notifications: { info: (t) => meldungen.push(`info:${t}`), warn: (t) => meldungen.push(`warn:${t}`), error: (t) => meldungen.push(`error:${t}`) } }
globalThis.window ??= globalThis
globalThis.document ??= { createElement: () => ({ style: {}, appendChild() {}, setAttribute() {} }), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, head: { appendChild() {} }, body: { appendChild() {} } }
document.getElementById ??= () => null
document.createElementNS ??= document.createElement
for (const n of ["Tour", "Tours", "TextEditor", "FilePicker", "Folder", "Item", "Scene", "Token", "JournalEntry", "Macro", "Playlist", "RollTable", "Cards", "Adventure"]) globalThis[n] ??= class {}
let actorLoeschung = "ok"   // "ok" | "wirft" | "halb" (nur der erste geht)
globalThis.Actor = class {
  static async deleteDocuments(ids) {
    if (actorLoeschung === "wirft") throw new Error("permission denied (Attrappe)")
    for (const id of actorLoeschung === "halb" ? ids.slice(0, 1) : ids) welt.delete(id)
    return []
  }
}
globalThis.CONFIG ??= {}
globalThis.CSS ??= { escape: (s) => s }
console.debug = () => {}
console.error = () => {}
console.warn = () => {}

const { BeneosCloud } = await import("../beneos_cloud.js")
const { BeneosUtility } = await import("../beneos_utility.js")

// Die Registry, wie der Installationslauf sie vor dem Dialog schon geschrieben
// hat: mit der neuen Katalog-Signatur.
function registry() {
  BeneosUtility.beneosTokens = {
    "goblin-1": { tokenKey: "goblin", contentSignature: "neu" },
    "goblin-2": { tokenKey: "Goblin", contentSignature: "neu" },
    "ork-1": { tokenKey: "ork", contentSignature: "neu" },
  }
}
const signaturen = () => Object.values(BeneosUtility.beneosTokens).map((t) => t.contentSignature)

// Eine Szene mit drei Token der Kreatur; tokenLoeschung "wirft" laesst alle stehen.
function szene(tokenLoeschung) {
  const tokens = new Map([["t1", {}], ["t2", {}], ["t3", {}]])
  return {
    name: "Szene A",
    tokens,
    async deleteEmbeddedDocuments(_typ, ids) {
      if (tokenLoeschung === "wirft") throw new Error("permission denied (Attrappe)")
      for (const id of ids) tokens.delete(id)
      return []
    },
  }
}

async function reset({ actors = "ok", tokens = "ok", antwort = "yes" } = {}) {
  welt.clear(); welt.set("a1", { id: "a1" }); welt.set("a2", { id: "a2" }); registry()
  importe = 0; meldungen = []; actorLoeschung = actors; dialogAntwort = antwort
  const s = szene(tokens)
  const c = Object.create(BeneosCloud.prototype)
  await c._resetAndReinstall("goblin-1", { id: "c1", name: "Goblin" }, [{ id: "a1" }, { id: "a2" }],
    [{ scene: s, updates: [{ _id: "t1" }, { _id: "t2" }, { _id: "t3" }] }],
    { actorPack: "pack", tokenKey: "goblin" })
  return { stehen: [...welt.keys()], token: s.tokens.size }
}
const lage = () => `importe=${importe} meldungen=${meldungen.join("|")}`
const fertig = () => meldungen.filter((m) => m.startsWith("info:BENEOS.Cloud.Update.ResetDone"))
const unvollstaendig = () => meldungen.filter((m) => m.startsWith("error:BENEOS.Cloud.Update.ResetIncomplete"))

test("R1: Actor-Loeschung scheitert: kein Neuimport, ResetIncomplete mit 2, kein ResetDone", async () => {
  const r = await reset({ actors: "wirft" })
  assert.deepEqual(r.stehen, ["a1", "a2"], lage())
  assert.equal(importe, 0, lage())
  assert.equal(fertig().length, 0, lage())
  assert.equal(unvollstaendig().length, 1, lage())
  assert.match(unvollstaendig()[0], /"actors":2/, lage())
  assert.match(unvollstaendig()[0], /"name":"Goblin"/, lage())
  assert.equal(r.token, 3, "Abbruch loescht keine Szenen-Token")
})

test("R2: nur einer von zwei Actors geloescht: kein Neuimport, ResetIncomplete mit 1", async () => {
  const r = await reset({ actors: "halb" })
  assert.deepEqual(r.stehen, ["a2"], lage())
  assert.equal(importe, 0, lage())
  assert.equal(fertig().length, 0, lage())
  assert.match(unvollstaendig()[0] || "", /"actors":1/, lage())
  assert.equal(r.token, 3, "Abbruch loescht keine Szenen-Token")
})

test("R3: beide Loeschungen scheitern: kein Neuimport, keine vollen Zahlen", async () => {
  await reset({ actors: "wirft", tokens: "wirft" })
  assert.equal(importe, 0, lage())
  assert.equal(fertig().length, 0, lage())
})

test("R4: nur die Token-Loeschung scheitert: Neuimport, ResetDone nennt 0 Token und 2 Actors", async () => {
  const r = await reset({ tokens: "wirft" })
  assert.equal(r.token, 3, lage())
  assert.equal(importe, 1, lage())
  assert.equal(unvollstaendig().length, 0, lage())
  assert.equal(fertig().length, 1, lage())
  assert.match(fertig()[0], /"actors":2/, lage())
  assert.match(fertig()[0], /"tokens":0/, lage())
})

test("R5: nach dem Abbruch gilt die Kreatur nicht als aktuell, ein zweiter Versuch laeuft wieder an", async () => {
  await reset({ actors: "wirft" })
  assert.notEqual(BeneosUtility.getTokenInstallHash("goblin"), "neu", lage())
  assert.ok(BeneosUtility.getTokenInstallHash("goblin"), "leer hiesse: kein Update-Hinweis auf der Karte")
  assert.equal(signaturen()[1], signaturen()[0], "alle Varianten der Kreatur")
  assert.equal(signaturen()[2], "neu", "fremde Kreatur bleibt")
})

test("G3: erfolgreicher Reset laesst die Signaturen stehen", async () => {
  await reset()
  assert.deepEqual(signaturen(), ["neu", "neu", "neu"])
})

test("G1: alles geloescht: Neuimport, ResetDone mit 2 Actors und 3 Token", async () => {
  const r = await reset()
  assert.deepEqual(r.stehen, [], lage())
  assert.equal(r.token, 0, lage())
  assert.equal(importe, 1, lage())
  assert.equal(unvollstaendig().length, 0, lage())
  assert.match(fertig()[0] || "", /"actors":2,"tokens":3/, lage())
})

test("G2: Abbruch im Dialog: nichts geloescht, nichts importiert, keine Meldung", async () => {
  const r = await reset({ antwort: "no" })
  assert.deepEqual(r.stehen, ["a1", "a2"], lage())
  assert.equal(r.token, 3, lage())
  assert.equal(importe, 0, lage())
  assert.equal(meldungen.length, 0, lage())
})
