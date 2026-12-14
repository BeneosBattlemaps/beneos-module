/**
 * katalog-abruf.test.mjs
 *
 * MO-139, ohne Foundry (Attrappen fuer die Globals):
 *
 *   node --test scripts/cloud-v2/katalog-abruf.test.mjs
 *
 * checkAvailableContent holt den Katalog, also was dieses Konto installieren
 * darf. Login, E-Mail-Anmeldung, Auto-Heal und Resync rufen es auf, und die
 * Aufrufe koennen sich ueberlappen. Drei Wege liessen danach einen alten
 * Rechtestand im Katalog stehen:
 *
 *   S1  Der Start-Login setzte den Delta-Cursor zurueck und wartete danach.
 *       Endete in dieser Luecke ein anderer Abruf, fragte der Login nur ein
 *       Delta ab, und das Delta entfernt nie etwas.
 *   S2  Zwei volle Abrufe ueberholen sich: der aeltere antwortet zuletzt und
 *       ueberschreibt den neueren Stand.
 *   S3  Trennen waehrend eines Abrufs: der Abruf schreibt danach den Katalog
 *       des getrennten Kontos zurueck.
 *
 * Der Server dieser Probe antwortet wie get_content in foundry-manager.php:
 * ohne `since` voll mit dem, was das Konto JETZT darf, mit `since` nur das
 * Delta (hier leer, weil sich kein Asset geaendert hat).
 */
import { test } from "node:test"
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
  modules: { get: () => null },
  beneos: {},
}
globalThis.Hooks ??= { on() {}, once() {}, callAll() {} }
globalThis.ui ??= { notifications: { info() {}, warn() {}, error() {} } }
globalThis.window ??= globalThis
globalThis.document ??= { createElement: () => ({ style: {}, appendChild() {}, setAttribute() {} }), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, head: { appendChild() {} }, body: { appendChild() {} } }
console.debug = () => {}
console.error = () => {}

const { BeneosCloud } = await import("../beneos_cloud.js")

// --- Server: haelt jede Anfrage zurueck, bis die Probe sie beantwortet -------
let anfragen = []
let rechte = []
function server() {
  globalThis.fetch = (url) => new Promise((resolve, reject) => {
    const adresse = new URL(String(url)).searchParams
    const art = adresse.has("check") ? "check" : adresse.has("get_content") ? "get_content" : "andere"
    const since = adresse.get("since")
    anfragen.push({
      art, since,
      // Antwortet mit den Rechten, die zum Zeitpunkt der ANTWORT gelten.
      antworte(serverTime, daten) {
        const keys = since ? [] : rechte.slice()
        const body = daten ?? { result: "OK", data: { tokens: keys.map((key) => ({ key })), items: [], spells: [], published: { token: keys }, free: { token: [] }, loyalty: { token: [] }, serverTime, delta: !!since } }
        resolve({ ok: true, status: 200, json: async () => body })
      },
      scheitere() { reject(new TypeError("Failed to fetch")) },
    })
  })
}
const ruhe = async () => { for (let n = 0; n < 20; n++) await new Promise((r) => setImmediate(r)) }
const offen = (art) => anfragen.filter((a) => a.art === art)

function wolke() {
  ablage.clear()
  ablage.set(`${M}.beneos-cloud-foundry-id`, "welt-mo139")
  anfragen = []
  server()
  const c = Object.create(BeneosCloud.prototype)
  c.availableContent = { tokens: [], items: [], spells: [] }
  for (const n of ["startServerProbeLoop", "markServerStatus", "refreshCloudBrowseSession"]) c[n] = () => {}
  c.vergissAnmeldungVerloren = async () => {}
  game.beneos.cloud = c
  return c
}
const tokens = (c) => c.availableContent.tokens.map((t) => t.key).join(",")

// --- Rote Probe ---------------------------------------------------------------

test("S1: der Start-Login ueberlappt einen laufenden Abruf, danach gelten die Rechte des Logins", async () => {
  const c = wolke()
  rechte = ["goblin", "wolf"]
  // A, zum Beispiel ein Resync, startet und bleibt offen.
  const pA = c.checkAvailableContent(); await ruhe()
  // Der Login haelt nach setLoginStatus(true) in uebernehmeKontoRef an.
  let weiter
  c.uebernehmeKontoRef = () => new Promise((r) => { weiter = r })
  c.loginAttempt(); await ruhe()
  offen("check")[0].antworte(1, { result: "OK", patreon_status: "x", token_patron: true, battlemap_patron: false })
  await ruhe()
  assert.ok(weiter, "loginAttempt steht nicht in uebernehmeKontoRef")
  // In dieser Luecke endet A, und das Konto verliert wolf.
  offen("get_content")[0].antworte(1000); await pA
  rechte = ["goblin"]
  weiter(); await ruhe()
  const b = offen("get_content")[1]
  assert.ok(b, "der Login hat keinen Katalog abgerufen")
  b.antworte(1001); await ruhe()
  assert.equal(tokens(c), "goblin", `since=${b.since}`)
})

test("S2: ein aelterer Abruf, der zuletzt antwortet, ueberschreibt den neueren nicht", async () => {
  const c = wolke()
  rechte = ["goblin", "wolf"]
  const pA = c.checkAvailableContent(); await ruhe()
  rechte = ["goblin"]
  const pB = c.checkAvailableContent(); await ruhe()
  offen("get_content")[1].antworte(2000); await pB
  rechte = ["goblin", "wolf"] // A wurde mit dem alten Stand beantwortet
  offen("get_content")[0].antworte(1990); await pA
  assert.equal(tokens(c), "goblin")
})

test("S3: Trennen waehrend eines Abrufs, der Katalog bleibt leer, ein neuer Abruf gilt", async () => {
  const c = wolke()
  rechte = ["goblin", "wolf"]
  const pA = c.checkAvailableContent(); await ruhe()
  await c.disconnect()
  offen("get_content")[0].antworte(1000); await pA
  assert.equal(tokens(c), "", "der getrennte Katalog ist zurueck")
  rechte = ["goblin"]
  const pB = c.checkAvailableContent(); await ruhe()
  offen("get_content")[1].antworte(1001); await pB
  assert.equal(tokens(c), "goblin")
})

// --- Gegenwerte -------------------------------------------------------------

test("G1: ein einzelner Abruf ersetzt den Katalog", async () => {
  const c = wolke()
  c.availableContent = { tokens: [{ key: "alt" }], items: [], spells: [] }
  rechte = ["goblin", "wolf"]
  const p = c.checkAvailableContent(); await ruhe()
  offen("get_content")[0].antworte(1000); await p
  assert.equal(tokens(c), "goblin,wolf")
})

test("G2: scheitert der neuere Abruf, gilt der aeltere", async () => {
  const c = wolke()
  rechte = ["goblin", "wolf"]
  const pA = c.checkAvailableContent(); await ruhe()
  const pB = c.checkAvailableContent(); await ruhe()
  offen("get_content")[1].scheitere(); await pB
  offen("get_content")[0].antworte(1000); await pA
  assert.equal(tokens(c), "goblin,wolf")
})
