/**
 * antwort-lage.test.mjs
 *
 * MO-140, ohne Foundry (Attrappen fuer die Globals):
 *
 *   node --test scripts/cloud-v2/antwort-lage.test.mjs
 *
 * Seit clou-T-845, T-853 und T-858 nennt die Cloud den Grund einer Absage im
 * Feld `reason`: binding_lost und quarantined (Bindung weg), not_published
 * (Entwurf), temporary (503, die Pruefung der Kennung ist gescheitert). Bis
 * MO-140 las das Modul nur den Text. Gemessen an 692f5d24:
 *
 *   - Ein 503 beim Weltstart liess die Welt abgemeldet, bis jemand neu lud,
 *     obwohl der Server-Chip wieder gruen wurde und der Tooltip die
 *     Wiederanmeldung verspricht.
 *   - Jede beantwortete Absage beim Weltstart entzog den gespeicherten Zugang,
 *     nicht nur eine verlorene Bindung.
 *   - Ein Import bei 503 meldete "Error importing token", markierte den Server
 *     nicht als gestoert und PDF und Battlemap prueften eine verlorene Bindung
 *     nicht nach.
 *
 * Die Server-Attrappe antwortet je Anfrageart (check, get_token,
 * download_uploaded_file, get_asset_pdf) mit dem, was der Test vorgibt.
 */
import { test } from "node:test"
import assert from "node:assert/strict"

// --- Attrappen fuer die Importkette von beneos_cloud.js (Muster bindung-verloren.test.mjs)
const M = "beneos-module"
const ablage = new Map()
const stub = class {}
for (const n of ["FormApplication", "Application", "Dialog"]) globalThis[n] ??= stub
globalThis.foundry ??= { utils: { randomID: () => "x".repeat(16), mergeObject: (a, b) => ({ ...a, ...b }) }, applications: { api: { ApplicationV2: stub, HandlebarsApplicationMixin: (c) => c, DialogV2: stub } } }
globalThis.foundry.applications.handlebars ??= {}
globalThis.foundry.applications.apps ??= {}
globalThis.foundry.applications.ux ??= {}
globalThis.game ??= {
  settings: {
    get: (m, k) => ablage.get(`${m}.${k}`),
    set: async (m, k, v) => { await new Promise((r) => setImmediate(r)); ablage.set(`${m}.${k}`, v); return v },
    register() {}, registerMenu() {},
  },
  i18n: { localize: (k) => k, format: (k) => k },
  user: { isGM: true },
  scenes: { get: () => null },
  modules: { get: () => null },
  beneos: {},
}
globalThis.Hooks ??= { on() {}, once() {}, callAll() {} }
let meldungen = []
globalThis.ui ??= { notifications: { info: (t) => meldungen.push(`info:${t}`), warn: (t) => meldungen.push(`warn:${t}`), error: (t) => meldungen.push(`error:${t}`) } }
globalThis.window ??= globalThis
globalThis.document ??= { createElement: () => ({ style: {}, appendChild() {}, setAttribute() {} }), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, head: { appendChild() {} }, body: { appendChild() {} } }
document.getElementById ??= () => null
document.createElementNS ??= document.createElement
for (const n of ["Tour", "Tours", "TextEditor", "FilePicker", "Folder", "Actor", "Item", "Scene", "Token", "JournalEntry", "Macro", "Playlist", "RollTable", "Cards", "Adventure"]) globalThis[n] ??= class {}
globalThis.CONFIG ??= {}
globalThis.CSS ??= { escape: (s) => s }
console.debug = () => {}
console.error = () => {}
console.warn = () => {}

const { BeneosCloud } = await import("../beneos_cloud.js")
const { downloadCreaturePdf } = await import("../codex/codex-pdf-service.mjs")
const { antwortLage } = await import("./antwort-lage.mjs")

// --- Antworten der Cloud, Wortlaut nach foundry-manager.php (fm_nutzer_fehlt, published-Gate)
const CHECK_OK = { result: "OK", patreon_status: "active_patron", token_patron: true, battlemap_patron: false }
const VORUEBERGEHEND = { result: "error", information: "Temporary error", reason: "temporary" }
const CHECK_BINDUNG = { result: "error", information: "User not found in Beneos Cloud", reason: "binding_lost" }
const CHECK_QUARANTAENE = { result: "error", information: "User not found in Beneos Cloud", reason: "quarantined" }
// clou-T-206: Bindung mit Schluesselpflicht, Anfrage ohne deviceKey (HTTP 200).
const CHECK_GERAET = { result: "error", information: "User not found in Beneos Cloud", reason: "device_key", code: "device-key-missing" }
const CHECK_ALT = { result: "error", information: "User not found in Beneos Cloud" }
const BINDUNG = { result: "error", information: "User not found", reason: "binding_lost" }
const ENTWURF = { result: "error", information: "Asset not published", reason: "not_published" }
const ANDERE = { result: "error", information: "Invalid request" }

// antworten[art] = { status, daten } oder "netz" (fetch scheitert)
let antworten = {}
let anfragen = []
const art = (url) => ["check", "get_token", "get_item", "get_spell", "download_uploaded_file", "get_asset_pdf"].find((a) => new URL(String(url)).searchParams.has(a)) || "andere"
function server() {
  globalThis.fetch = async (url) => {
    const a = art(url)
    anfragen.push(a)
    const r = antworten[a] ?? { status: 200, daten: CHECK_OK }
    if (r === "netz") throw new TypeError("Failed to fetch")
    return { ok: r.status >= 200 && r.status < 300, status: r.status, statusText: "", json: async () => r.html ? JSON.parse("<html>") : r.daten }
  }
}
const ruhe = async () => { for (let n = 0; n < 40; n++) await new Promise((r) => setImmediate(r)) }
const zahl = (a) => anfragen.filter((x) => x === a).length

function wolke() {
  ablage.clear()
  ablage.set(`${M}.beneos-cloud-foundry-id`, "welt-mo140")
  ablage.set(`${M}.beneos-cloud-patreon-status`, "active_patron")
  ablage.set(`${M}.beneos-cloud-token-patron`, true)
  antworten = {}; anfragen = []; meldungen = []
  server()
  const c = Object.create(BeneosCloud.prototype)
  c.availableContent = { tokens: [], items: [], spells: [] }
  // markServerStatus und loginAttempt bleiben echt; nur Taktgeber und Katalog ruhen.
  for (const n of ["startServerProbeLoop", "refreshCloudBrowseSession"]) c[n] = () => {}
  c.checkAvailableContent = async () => {}
  c.inflightImports = new Set(); c.pendingCanvasDrops = new Map(); c.pendingItemDrops = new Map(); c.enqueueInstall = (job) => job()
  c.discardPendingCanvasDrops = () => {}
  c.hasCampaignAccess = () => true
  game.beneos.cloud = c
  game.beneos.cloudWindowV2 = null
  return c
}
const patron = () => ablage.get(`${M}.beneos-cloud-token-patron`)
const hinweise = () => meldungen.filter((m) => m === "warn:BENEOS.Cloud.SessionExpired" || m === "warn:BENEOS.Cloud.SignInLost").length
const zaehle = (teil) => meldungen.filter((m) => m.includes(teil)).length
const lage = (c) => `angemeldet=${c.isLoggedIn()} offline=${c.serverOffline} patron=${patron()} anfragen=${anfragen.join(",")} meldungen=${meldungen.join("|")}`
const offline = "BENEOS.Cloud.Notification.LoginServerOffline"
// Der Probe-Takt (startServerProbeLoop) meldet die Rueckkehr ueber markServerStatus.
const serverZurueck = async (c) => { antworten.check = { status: 200, daten: CHECK_OK }; c.markServerStatus({ ok: true, status: 200 }, null); await ruhe() }

// --- Weltstart

test("W1: 503 temporary beim Weltstart, Server kommt zurueck: die Welt meldet sich selbst wieder an", async () => {
  const c = wolke()
  antworten.check = { status: 503, daten: VORUEBERGEHEND }
  c.loginAttempt(); await ruhe()
  assert.equal(c.isLoggedIn(), false, lage(c))
  assert.equal(c.serverOffline, true, lage(c))
  assert.equal(patron(), true, lage(c))
  await serverZurueck(c)
  assert.equal(c.isLoggedIn(), true, lage(c))
  assert.equal(zahl("check"), 2, lage(c))
})

test("W2: Netzfehler beim Weltstart, Server kommt zurueck: die Welt meldet sich selbst wieder an", async () => {
  const c = wolke()
  antworten.check = "netz"
  c.loginAttempt(); await ruhe()
  assert.equal(c.serverOffline, true, lage(c))
  await serverZurueck(c)
  assert.equal(c.isLoggedIn(), true, lage(c))
})

test("W3: Rueckkehr nach einer Stoerung bei angemeldeter Welt: kein zweiter check", async () => {
  const c = wolke()
  c.loginAttempt(); await ruhe()
  assert.equal(c.isLoggedIn(), true, lage(c))
  c.markServerStatus({ ok: false, status: 503 }, null)
  await serverZurueck(c)
  assert.equal(zahl("check"), 1, lage(c))
})

test("W4: zweite Rueckkehr nach einer gescheiterten Wiederanmeldung meldet erneut an", async () => {
  const c = wolke()
  antworten.check = { status: 503, daten: VORUEBERGEHEND }
  c.loginAttempt(); await ruhe()
  // Rueckkehr, aber die Wiederanmeldung trifft wieder auf 503
  c.markServerStatus({ ok: true, status: 200 }, null); await ruhe()
  assert.equal(c.isLoggedIn(), false, lage(c))
  assert.equal(c.serverOffline, true, lage(c))
  await serverZurueck(c)
  assert.equal(c.isLoggedIn(), true, lage(c))
})

for (const [name, daten] of [["binding_lost", CHECK_BINDUNG], ["quarantined", CHECK_QUARANTAENE], ["device_key ohne Geraeteschluessel (T-206)", CHECK_GERAET], ["Altantwort ohne reason", CHECK_ALT]]) {
  test(`W5: check antwortet ${name}: Zugang entzogen, ein Hinweis`, async () => {
    const c = wolke()
    antworten.check = { status: 200, daten }
    c.loginAttempt(); await ruhe()
    assert.equal(c.isLoggedIn(), false, lage(c))
    assert.equal(patron(), false, lage(c))
    assert.equal(hinweise(), 1, lage(c))
  })
}

for (const [name, daten] of [["unbekannter reason", { result: "error", information: "User not found in Beneos Cloud", reason: "rate_limited" }], ["Altantwort mit anderem Text", ANDERE]]) {
  test(`W6: check antwortet ${name}: abgemeldet, der gespeicherte Zugang bleibt, kein Hinweis`, async () => {
    const c = wolke()
    antworten.check = { status: 200, daten }
    c.loginAttempt(); await ruhe()
    assert.equal(c.isLoggedIn(), false, lage(c))
    assert.equal(patron(), true, lage(c))
    assert.equal(hinweise(), 0, lage(c))
  })
}

test("W7: 4xx beim Weltstart waehrend einer laufenden Stoerung: kein sofortiger zweiter check", async () => {
  const c = wolke()
  antworten.check = { status: 429, daten: ANDERE }
  c.loginAttempt()
  c.serverOffline = true // ein anderer Abruf hat die Stoerung inzwischen gemeldet
  await ruhe()
  assert.equal(zahl("check"), 1, lage(c))
})

test("W8: Probe-Takt bringt den Server zurueck: angemeldet, und es laeuft weiter genau eine Probe-Schleife", async () => {
  const c = wolke()
  delete c.startServerProbeLoop // die echte Schleife
  const echt = globalThis.setTimeout
  const takte = []
  globalThis.setTimeout = (fn, ms, ...rest) => ms >= 60000 ? takte.push(fn) : echt(fn, ms, ...rest)
  try {
    antworten.check = { status: 503, daten: VORUEBERGEHEND }
    c.loginAttempt(); await ruhe()
    assert.equal(takte.length, 1, lage(c))
    antworten.check = { status: 200, daten: CHECK_OK }
    takte.shift()(); await ruhe()
    assert.equal(c.isLoggedIn(), true, lage(c))
    assert.equal(takte.length, 1, `Probe-Schleifen=${takte.length} ${lage(c)}`)
  } finally { globalThis.setTimeout = echt }
})

test("W9: Absage auf den alten check nach einer Anmeldung von Hand: die Welt bleibt angemeldet", async () => {
  const c = wolke()
  antworten.check = { status: 200, daten: CHECK_BINDUNG }
  c.loginAttempt()
  c.anmeldungBeginnt(); c.setLoginStatus(true) // pollForAccess war schneller als die Antwort
  await ruhe()
  assert.equal(c.isLoggedIn(), true, lage(c))
  assert.equal(patron(), true, lage(c))
  assert.equal(hinweise(), 0, lage(c))
})

test("W10: Wiederanmeldung zeichnet ein offenes Cloud-Fenster angemeldet neu", async () => {
  const c = wolke()
  antworten.check = { status: 503, daten: VORUEBERGEHEND }
  c.loginAttempt(); await ruhe()
  const gezeichnet = []
  game.beneos.cloudWindowV2 = { rendered: true, render: () => gezeichnet.push(c.isLoggedIn()) }
  await serverZurueck(c)
  assert.equal(gezeichnet.at(-1), true, `gezeichnet=${gezeichnet.join(",")} ${lage(c)}`)
})

test("W11: 200 ohne JSON beim Weltstart (Wartungsseite): keine Wiederanmeldung im Kreis", async () => {
  const c = wolke()
  antworten.check = { status: 200, html: true }
  c.loginAttempt(); await ruhe()
  c.markServerStatus({ ok: true, status: 200 }, null); await ruhe()
  assert.equal(zahl("check"), 1, lage(c))
})

test("W12: Probe sagt erreichbar, die Anmeldung scheitert immer: hoechstens fuenf Nachholversuche", async () => {
  const c = wolke()
  antworten.check = { status: 503, daten: VORUEBERGEHEND }
  c.loginAttempt(); await ruhe()
  for (let n = 0; n < 12; n++) { c.markServerStatus({ ok: true, status: 200 }, null); await ruhe() }
  assert.equal(zahl("check"), 6, lage(c))
})

test("W13: nur die nachgeholte Anmeldung holt den Stream-Schluessel", async () => {
  let gerufen = 0
  globalThis.BeneosStream = { schluesselNachAnmeldung: async () => { gerufen += 1; return false } }
  try {
    const c = wolke()
    c.loginAttempt(); await ruhe()
    assert.equal(gerufen, 0, "gewoehnlicher Weltstart")
    c.setLoginStatus(false)
    antworten.check = { status: 503, daten: VORUEBERGEHEND }
    c.loginAttempt(); await ruhe()
    await serverZurueck(c)
    assert.equal(gerufen, 1, lage(c))
  } finally { delete globalThis.BeneosStream }
})

test("W14: OK auf den alten check nach einer Anmeldung von Hand: deren Stand bleibt", async () => {
  const c = wolke()
  c.loginAttempt()
  c.anmeldungBeginnt(); c.setLoginStatus(true)
  ablage.set(`${M}.beneos-cloud-patreon-status`, "von-hand")
  await ruhe()
  assert.equal(ablage.get(`${M}.beneos-cloud-patreon-status`), "von-hand", lage(c))
})

// --- Token-Import

async function angemeldet() {
  const c = wolke()
  c.setLoginStatus(true)
  return c
}
const token = async (c) => { await c.importTokenFromCloud("goblin", undefined, true, { force: true, gated: true }); await ruhe() }

test("I1: Token-Import bei 503 temporary: Server gestoert gemeldet, kein Importfehler, kein check", async () => {
  const c = await angemeldet()
  antworten.get_token = { status: 503, daten: VORUEBERGEHEND }
  await token(c)
  assert.equal(c.serverOffline, true, lage(c))
  assert.equal(zaehle(offline), 1, lage(c))
  assert.equal(zaehle("ImportErrorToken"), 0, lage(c))
  assert.equal(zahl("check"), 0, lage(c))
  assert.equal(c.isLoggedIn(), true, lage(c))
})

test("I2: Token-Import nach der Stoerung beantwortet: Server wieder erreichbar", async () => {
  const c = await angemeldet()
  c.markServerStatus({ ok: false, status: 503 }, null)
  antworten.get_token = { status: 403, daten: ENTWURF }
  await token(c)
  assert.equal(c.serverOffline, false, lage(c))
  assert.equal(zaehle("RefusedNotPublished"), 1, lage(c))
})

test("I3: reason geht vor dem Text: User not found mit reason loyalty fragt nicht nach", async () => {
  const c = await angemeldet()
  antworten.get_token = { status: 200, daten: { result: "error", information: "User not found", reason: "loyalty" } }
  await token(c)
  assert.equal(zahl("check"), 0, lage(c))
  assert.equal(zaehle("RefusedLoyalty"), 1, lage(c))
})

test("I4: Token-Import mit binding_lost, check bestaetigt: abgemeldet, ein Hinweis, kein Importfehler", async () => {
  const c = await angemeldet()
  antworten.get_token = { status: 200, daten: BINDUNG }
  antworten.check = { status: 200, daten: CHECK_BINDUNG }
  await token(c)
  assert.equal(c.isLoggedIn(), false, lage(c))
  assert.equal(hinweise(), 1, lage(c))
  assert.equal(zaehle("ImportErrorToken"), 0, lage(c))
})

for (const [art_, ruf] of [
  ["get_token", (c) => c.importTokenFromCloud("goblin", undefined, true, { force: true, gated: true })],
  ["get_item", (c) => c.importItemFromCloud("seil", undefined, true, { force: true, gated: true })],
  ["get_spell", (c) => c.importSpellsFromCloud("licht", undefined, true, { force: true, gated: true })],
  ["download_uploaded_file", (c) => c.importBattlemapFromCloud("wald.zip")],
]) {
  test(`H: ${art_} bei 503 mit HTML statt JSON: kurze Stoerung, kein Importfehler`, async () => {
    const c = await angemeldet()
    antworten[art_] = { status: 503, html: true }
    await ruf(c); await ruhe()
    assert.equal(c.serverOffline, true, lage(c))
    assert.equal(zaehle(offline), 1, lage(c))
    assert.equal(zaehle("ImportError") + zaehle("InstallFailed"), 0, lage(c))
  })
}

// --- Battlemap

const karte = async (c) => { await c.importBattlemapFromCloud("wald.zip"); await ruhe() }

test("B1: Battlemap bei 503 temporary: Server gestoert gemeldet, kein Importfehler", async () => {
  const c = await angemeldet()
  antworten.download_uploaded_file = { status: 503, daten: VORUEBERGEHEND }
  await karte(c)
  assert.equal(c.serverOffline, true, lage(c))
  assert.equal(zaehle(offline), 1, lage(c))
  assert.equal(zaehle("ImportErrorBattlemap"), 0, lage(c))
})

test("B2: Battlemap mit binding_lost, check bestaetigt: abgemeldet, ein Hinweis, kein Importfehler", async () => {
  const c = await angemeldet()
  antworten.download_uploaded_file = { status: 200, daten: BINDUNG }
  antworten.check = { status: 200, daten: CHECK_BINDUNG }
  await karte(c)
  assert.equal(zahl("check"), 1, lage(c))
  assert.equal(c.isLoggedIn(), false, lage(c))
  assert.equal(hinweise(), 1, lage(c))
  assert.equal(zaehle("ImportErrorBattlemap"), 0, lage(c))
})

test("B3: Battlemap mit binding_lost, Bindung steht: Importfehler wie bisher, angemeldet", async () => {
  const c = await angemeldet()
  antworten.download_uploaded_file = { status: 200, daten: BINDUNG }
  await karte(c)
  assert.equal(c.isLoggedIn(), true, lage(c))
  assert.equal(zaehle("ImportErrorBattlemap"), 1, lage(c))
})

test("B4: Battlemap mit anderer Absage: Importfehler wie bisher, kein check", async () => {
  const c = await angemeldet()
  antworten.download_uploaded_file = { status: 200, daten: ANDERE }
  await karte(c)
  assert.equal(zahl("check"), 0, lage(c))
  assert.equal(zaehle("ImportErrorBattlemap"), 1, lage(c))
})

// --- PDF im Codex

const pdf = async () => { const r = await downloadCreaturePdf("goblin"); await ruhe(); return r }

test("P1: PDF bei 503 temporary: Server gestoert gemeldet, kein PdfFailed", async () => {
  const c = await angemeldet()
  antworten.get_asset_pdf = { status: 503, daten: VORUEBERGEHEND }
  assert.equal(await pdf(), false)
  assert.equal(c.serverOffline, true, lage(c))
  assert.equal(zaehle(offline), 1, lage(c))
  assert.equal(zaehle("PdfFailed"), 0, lage(c))
})

test("P2: PDF mit binding_lost, check bestaetigt: abgemeldet, ein Hinweis, kein PdfFailed", async () => {
  const c = await angemeldet()
  antworten.get_asset_pdf = { status: 200, daten: BINDUNG }
  antworten.check = { status: 200, daten: CHECK_BINDUNG }
  assert.equal(await pdf(), false)
  assert.equal(c.isLoggedIn(), false, lage(c))
  assert.equal(hinweise(), 1, lage(c))
  assert.equal(zaehle("PdfFailed"), 0, lage(c))
})

test("P3: PDF als Entwurf: RefusedNotPublished wie bisher", async () => {
  const c = await angemeldet()
  antworten.get_asset_pdf = { status: 403, daten: ENTWURF }
  assert.equal(await pdf(), false)
  assert.equal(zaehle("RefusedNotPublished"), 1, lage(c))
  assert.equal(zahl("check"), 0, lage(c))
})

test("P4: PDF mit anderer Absage: PdfFailed wie bisher, kein check", async () => {
  const c = await angemeldet()
  antworten.get_asset_pdf = { status: 200, daten: ANDERE }
  assert.equal(await pdf(), false)
  assert.equal(zaehle("PdfFailed"), 1, lage(c))
  assert.equal(zahl("check"), 0, lage(c))
})

// --- Klassierer

test("K: antwortLage liest reason vor dem Text, den Text nur ohne reason", () => {
  const faelle = [
    [{ result: "OK" }, undefined, "ok"],
    [CHECK_BINDUNG, 200, "bindung"],
    [CHECK_QUARANTAENE, 200, "bindung"],
    [CHECK_ALT, 200, "bindung"],
    [CHECK_GERAET, 200, "bindung"],
    [BINDUNG, 200, "bindung"],
    [ENTWURF, 403, "nicht_veroeffentlicht"],
    [{ result: "error", information: "Asset not published" }, 403, "nicht_veroeffentlicht"],
    [VORUEBERGEHEND, 503, "voruebergehend"],
    [null, 502, "voruebergehend"],
    [{ result: "error", information: "User not found", reason: "loyalty" }, 200, "abgelehnt"],
    [{ result: "error", information: "Asset not published", reason: "tier" }, 403, "abgelehnt"],
    [ANDERE, 200, "abgelehnt"],
    [null, 404, "abgelehnt"],
    [undefined, undefined, "abgelehnt"],
  ]
  for (const [daten, status, soll] of faelle) assert.equal(antwortLage(daten, status), soll, JSON.stringify({ daten, status }))
})
