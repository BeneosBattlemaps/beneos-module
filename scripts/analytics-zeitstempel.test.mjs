// Prueft, dass ts eines Analytics-Ereignisses beim Einreihen entsteht und
// unveraendert bis zum Senden reist, auch durch die Sicherung im Browser
// (MO-206, lake-T-253).
//
// Der Server uebernimmt ts als client_ts (clou-T-1180). Ein ts, das erst beim
// Senden gesetzt wird, waere der Sendezeitpunkt: bis zu 15 Minuten spaeter im
// Takt, beim Rueckweg aus der Sicherung sogar erst beim naechsten Weltstart.
//
// Den Sendeweg selbst bewacht schon kennung-anfrage.test.mjs (gesendeter Rumpf
// gleich eingereihtem Objekt). Neu bewacht sind hier der Setzpunkt in
// _buildEvent und der Rueckweg der Sicherung ueber start(). Z1 und Z2 doppeln
// den Sendeweg bewusst, damit die Aussage ueber ts einen eigenen Namen traegt.
//
// Ohne Foundry, ohne Netz. Jede Probe ist im Sabotagelaeufer bewacht
// (tools/stream-sabotagen.mjs, Satz zeitstempel).
//
// Lauf: node scripts/analytics-zeitstempel.test.mjs

import { pruefstand } from "../tools/lib/foundry-attrappe.mjs"

const p = pruefstand("analytics-zeitstempel: ts entsteht beim Einreihen und bleibt bis zum Senden")

// ------------------------------------------------------------- Attrappen
// Foundry-Globale, die die Importkette beim Laden braucht; Muster aus
// analytics-scene-pack.test.mjs. Dazu window und document mit
// addEventListener, weil start() dort seine Haken anmeldet.
Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true })
globalThis.ui = { notifications: { info() {}, warn() {}, error() {} } }
const knoten = () => ({
  style: {}, dataset: {}, classList: { add() {}, remove() {}, contains: () => false },
  appendChild() {}, setAttribute() {}, addEventListener() {}, remove() {},
  querySelector: () => null, querySelectorAll: () => [], textContent: "", innerHTML: "",
})
globalThis.document = {
  createElement: knoten, createTextNode: knoten, head: knoten(), body: knoten(),
  querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, visibilityState: "visible",
}
const speicher = new Map()
globalThis.window = {
  addEventListener() {},
  localStorage: {
    getItem: (k) => (speicher.has(k) ? speicher.get(k) : null),
    setItem: (k, v) => { speicher.set(k, String(v)) },
    removeItem: (k) => { speicher.delete(k) },
  },
}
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
  utils: { randomID: () => "zufall0000" },
}
const WELT = "welt-mo206"
const einstellungen = { "beneos-analytics-enabled": true, "beneos-cloud-foundry-id": WELT }
globalThis.game = {
  i18n: { localize: (k) => k, format: (k) => k },
  settings: { get: (m, k) => einstellungen[k], set: async (m, k, v) => { einstellungen[k] = v; return v }, register() {} },
  modules: { get: () => null },
  user: { isGM: true },
  users: [],
  world: { id: "welt" },
  beneos: {},
}

// Die Uhr gehoert dem Test. T2 liegt einen Sendetakt nach T1, T3 einen Tag.
const T1 = 1_800_000_000_000
const T2 = T1 + 15 * 60 * 1000
const T3 = T1 + 24 * 60 * 60 * 1000
let jetzt = T1
Date.now = () => jetzt

// Jeder Abruf wird aufgezeichnet und mit ok beantwortet.
let abrufe = []
globalThis.fetch = async (url, init) => {
  abrufe.push({ url: String(url), body: init?.body })
  return { ok: true, status: 200, json: async () => ({ status: "ok" }) }
}

const { BeneosAnalytics: A } = await import(new URL("./beneos_analytics.js", import.meta.url))

// Frischer Zustand vor jeder Probe; die Uhr steht auf T1.
function frisch() {
  A.queue = []
  A._flushing = false
  A._disabledForSession = false
  A._consecutiveFailures = 0
  A._lastKeepaliveAt = 0
  A._unloadDone = false
  speicher.clear()
  abrufe = []
  jetzt = T1
}

// Das erste gesendete Ereignis des ersten Abrufs, oder null.
function gesendet() {
  try { return JSON.parse(abrufe[0].body).events[0] } catch (_) { return null }
}

// ------------------------------------------------------------- Proben
p.abschnitt("Setzpunkt")
frisch()
A.track("search_query", { query: "goblin" })
jetzt = T2
{
  const e = A.queue[0] || {}
  p.gleich("Z0 ts ist beim Einreihen T1, ganze Zahl, auf Ereignisebene und nicht in payload",
    JSON.stringify({ ts: e.ts, ganz: Number.isInteger(e.ts), inPayload: "ts" in (e.payload || {}) }),
    JSON.stringify({ ts: T1, ganz: true, inPayload: false }))
}

p.abschnitt("Senden")
frisch()
A.track("search_query", { query: "goblin" })
jetzt = T2
await A.flush()
p.gleich("Z1 flush einen Takt spaeter sendet ts T1", gesendet()?.ts, T1)

frisch()
A.track("search_query", { query: "goblin" })
jetzt = T2
await A.flush(true, true)
p.gleich("Z2 Abschlussweg (keepalive) sendet ts T1", gesendet()?.ts, T1)

p.abschnitt("Sicherung und Weltstart")
frisch()
A.track("search_query", { query: "goblin" })
jetzt = T2
A._sichern()
A.queue = []
A._started = false
jetzt = T3
abrufe = []
await A.start()
// start() sendet den Rueckstand selbst (:244); gemessen wird genau dieser Abruf.
p.gleich("Z3 Rueckstand aus der Sicherung geht beim Weltstart mit ts T1 hinaus", gesendet()?.ts, T1)

p.ende()
