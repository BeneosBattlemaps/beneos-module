/**
 * anmeldung-entschieden.test.mjs
 *
 * Gegenprobe zu MO-177 (plan-v4), ohne Foundry (Attrappen wie in
 * anmeldung-verloren.test.mjs):
 *
 *   node --test scripts/cloud-v2/anmeldung-entschieden.test.mjs
 *
 * BeneosCloud.loginAttempt() legt je Versuch eine Promise
 * `anmeldungEntschieden` an, die genau einmal mit true oder false aufloest und
 * nie ablehnt. Update-Fenster und Laenderdialog warten darauf statt auf eine
 * Wanduhr (anmelde-warten.mjs). Hier steht die Verdrahtung: jeder Ausgang von
 * loginAttempt, ein Wurf vor dem fetch, pollForAccess mit und ohne laufenden
 * Versuch, und ein zweiter Versuch bei offenem erstem.
 */
import { test, mock } from "node:test"
import assert from "node:assert/strict"

// --- Attrappen fuer die Importkette von beneos_cloud.js ----------------------
const M = "beneos-module"
const ablage = new Map()
const stub = class {}
for (const n of ["FormApplication", "Application", "Dialog"]) globalThis[n] ??= stub
globalThis.foundry ??= { utils: { randomID: () => "x".repeat(16), mergeObject: (a, b) => ({ ...a, ...b }) }, applications: { api: { ApplicationV2: stub, HandlebarsApplicationMixin: (c) => c, DialogV2: stub } } }
globalThis.game ??= {
  settings: {
    get: (m, k) => ablage.get(`${m}.${k}`),
    set: async (m, k, v) => { ablage.set(`${m}.${k}`, v); return v },
    register() {}, registerMenu() {},
  },
  i18n: { localize: (k) => k, format: (k) => k },
  user: { isGM: true },
  scenes: { get: () => null },
  beneos: {},
}
globalThis.Hooks ??= { on() {}, once() {}, callAll() {} }
globalThis.ui ??= { notifications: { info() {}, warn() {}, error() {} } }
globalThis.window ??= globalThis
globalThis.document ??= { createElement: () => ({ style: {}, appendChild() {}, setAttribute() {} }), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, head: { appendChild() {} }, body: { appendChild() {} } }

const { BeneosCloud, BeneosCloudLogin } = await import("../beneos_cloud.js")

// Wie anmeldung-verloren.test.mjs: ohne Konstruktor, nur das Netz und die
// Nebenwege gestellt. setLoginStatus und isLoggedIn bleiben echt.
function wolke() {
  const c = Object.create(BeneosCloud.prototype)
  for (const n of ["startServerProbeLoop", "markServerStatus", "refreshCloudBrowseSession"]) c[n] = () => {}
  c.checkAvailableContent = async () => {}
  game.beneos.cloud = c
  return c
}
const OK = { result: "OK", patreon_status: "no_patreon", token_patron: false, battlemap_patron: false }
// MO-140: die Form, die foundry-manager.php fm_nutzer_fehlt sendet. Nur ein
// Bindungsverlust entzieht noch, die fruehere Attrappe mit KO gab es nie.
const UNBEKANNT = { result: "error", information: "User not found in Beneos Cloud", reason: "binding_lost" }
function antwort(daten) { globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => daten }) }
function frisch(kennung = "welt-1") {
  ablage.clear()
  ablage.set(`${M}.beneos-cloud-foundry-id`, kennung)
  ablage.set(`${M}.beneos-cloud-patreon-status`, "active_patron")
  ablage.set(`${M}.beneos-cloud-token-patron`, true)
  ablage.set(`${M}.beneos-cloud-battlemap-patron`, false)
}
async function ruhe() { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)) }
/** Der Stand einer Promise ohne zu warten: "offen" oder ihr Wert. */
async function stand(p) {
  const OFFEN = Symbol("offen")
  const w = await Promise.race([p, new Promise((r) => setImmediate(() => r(OFFEN)))])
  return w === OFFEN ? "offen" : w
}

test("vor dem ersten loginAttempt ist das Feld nicht gesetzt", () => {
  frisch()
  assert.equal(wolke().anmeldungEntschieden, undefined)
})

test("Ausgang OK: true, und isLoggedIn ist schon wahr", async () => {
  frisch()
  // Die Antwort wird zurueckgehalten: vorher ist der Versuch offen.
  let antworten
  globalThis.fetch = () => new Promise((r) => { antworten = () => r({ ok: true, status: 200, json: async () => OK }) })
  const c = wolke()
  c.loginAttempt()
  assert.equal(await stand(c.anmeldungEntschieden), "offen")
  antworten()
  await ruhe()
  assert.equal(await c.anmeldungEntschieden, true)
  assert.equal(c.isLoggedIn(), true)
})

test("Ausgang ohne OK: false, schon bevor clearStaleEntitlement fertig ist", async () => {
  frisch(); antwort(UNBEKANNT)
  const c = wolke()
  let freigeben
  c.clearStaleEntitlement = () => new Promise((r) => { freigeben = r })
  c.loginAttempt()
  await ruhe()
  assert.equal(await stand(c.anmeldungEntschieden), false)
  freigeben()
})

test("Ausgang HTTP 500: false", async () => {
  frisch()
  globalThis.fetch = async () => ({ ok: false, status: 500, statusText: "x", json: async () => ({}) })
  const c = wolke()
  c.loginAttempt(); await ruhe()
  assert.equal(await stand(c.anmeldungEntschieden), false)
})

test("Ausgang Netzfehler: false", async () => {
  frisch()
  globalThis.fetch = async () => { throw new TypeError("Failed to fetch") }
  const c = wolke()
  c.loginAttempt(); await ruhe()
  assert.equal(await stand(c.anmeldungEntschieden), false)
})

test("Ausgang keine Kennung: false, ohne fetch", async () => {
  frisch("")
  let gerufen = 0
  globalThis.fetch = async () => { gerufen += 1; return { ok: true, json: async () => OK } }
  const c = wolke()
  c.loginAttempt()
  assert.equal(await stand(c.anmeldungEntschieden), false)
  assert.equal(gerufen, 0)
})

test("genau einmal: ein spaeteres _anmeldungEntscheiden aendert nichts", async () => {
  frisch(); antwort(UNBEKANNT)
  const c = wolke()
  c.loginAttempt(); await ruhe()
  c._anmeldungEntscheiden(true)
  assert.equal(await c.anmeldungEntschieden, false)
})

test("B4: ein Wurf vor dem fetch wird weitergeworfen, die Promise ist false", async () => {
  frisch(); antwort(OK)
  const c = wolke()
  c.startServerProbeLoop = () => { throw new Error("probe kaputt") }
  assert.throws(() => c.loginAttempt(), /probe kaputt/)
  assert.equal(await stand(c.anmeldungEntschieden), false)
})

test("B5: pollForAccess ohne loginAttempt wirft nicht, das Feld bleibt ungesetzt", async () => {
  frisch(); antwort(OK)
  const c = wolke()
  mock.timers.enable({ apis: ["setInterval"] })
  try {
    BeneosCloudLogin.prototype.pollForAccess.call({}, "welt-1")
    mock.timers.tick(1000)
    await ruhe()
  } finally { mock.timers.reset() }
  assert.equal(c.isLoggedIn(), true)
  assert.equal(c.anmeldungEntschieden, undefined)
})

test("B5 Gegenwert: pollForAccess bei offenem loginAttempt loest dessen Promise mit true auf", async () => {
  frisch()
  const c = wolke()
  globalThis.fetch = () => new Promise(() => {})   // der loginAttempt kommt nie zurueck
  c.loginAttempt()
  antwort(OK)
  mock.timers.enable({ apis: ["setInterval"] })
  try {
    BeneosCloudLogin.prototype.pollForAccess.call({}, "welt-1")
    mock.timers.tick(1000)
    await ruhe()
  } finally { mock.timers.reset() }
  assert.equal(await stand(c.anmeldungEntschieden), true)
})

test("zweiter Versuch bei offenem erstem: die erste Promise uebernimmt den Ausgang des zweiten", async () => {
  frisch()
  const c = wolke()
  globalThis.fetch = () => new Promise(() => {})
  c.loginAttempt()
  const erste = c.anmeldungEntschieden
  antwort(UNBEKANNT)
  c.loginAttempt(); await ruhe()
  assert.notEqual(c.anmeldungEntschieden, erste)
  assert.equal(await stand(erste), false)
  assert.equal(await stand(c.anmeldungEntschieden), false)
})

test("warteAufAnmeldung an BeneosCloud gibt an die reine Funktion weiter", async () => {
  frisch(); antwort(OK)
  const c = wolke()
  c.loginAttempt()
  assert.equal(await c.warteAufAnmeldung({ schritte: 4, schrittMs: 50 }), true)
})
