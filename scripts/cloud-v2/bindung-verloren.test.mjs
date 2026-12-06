/**
 * bindung-verloren.test.mjs
 *
 * MO-142, ohne Foundry (Attrappen fuer die Globals):
 *
 *   node --test scripts/cloud-v2/bindung-verloren.test.mjs
 *
 * Die Cloud kann die Bindung einer Welt mitten in der Sitzung loesen (15
 * Welten je Konto, Geraet im Konto entfernt, Quarantaene). Danach antwortet
 * jede Anfrage dieser Welt mit "User not found". Bis MO-142 merkte das nur
 * der Weltstart: mitten in der Sitzung blieben Katalog und Anmeldung stehen,
 * jeder Klick auf Installieren brachte den allgemeinen Fehler, und ein Resync
 * meldete "fertig".
 *
 * Jetzt fragt das Modul bei "User not found" einmal frisch mit check=1 nach,
 * wie beim Weltstart. Erst dessen "User not found" entzieht die Anmeldung und
 * leert den Katalog; eine alte oder voruebergehende Fehlerantwort aendert
 * nichts. Der Katalog wird mit der Laufnummer aus MO-139 entwertet, damit ein
 * Abruf, der noch laeuft, ihn nicht wieder fuellt.
 *
 * Die Settings-Attrappe schreibt mit einem Takt Verzug wie ein echter
 * Schreibvorgang, sonst waere Gleichzeitigkeit (B4) nicht sichtbar.
 */
import { test } from "node:test"
import assert from "node:assert/strict"

// --- Attrappen fuer die Importkette von beneos_cloud.js und cloud-window-v2.mjs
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

const { BeneosCloud, BeneosCloudLogin } = await import("../beneos_cloud.js")
const { BeneosCloudWindowV2 } = await import("./cloud-window-v2.mjs")
const { installiereNacheinander } = await import("./bulk-lauf.mjs")

// --- Server: haelt get_content und get_token zurueck, bis die Probe antwortet;
// check=1 beantwortet er sofort mit dem Bindungsstand `checkAntwort`.
const UNBEKANNT = { result: "error", information: "User not found" }
const CHECK_UNBEKANNT = { result: "error", information: "User not found in Beneos Cloud" }
const CHECK_OK = { result: "OK", patreon_status: "active_patron", token_patron: true, battlemap_patron: false }
let anfragen = []
let checkAntwort = CHECK_UNBEKANNT
let checkHalten = false   // G8: check=1 bleibt offen, bis die Probe antwortet
const antwort = (daten) => ({ ok: true, status: 200, json: async () => daten })
function server() {
  globalThis.fetch = (url) => new Promise((resolve, reject) => {
    const p = new URL(String(url)).searchParams
    const art = ["check", "get_content", "get_token"].find((a) => p.has(a)) || "andere"
    anfragen.push({ art, antworte: (daten) => resolve(antwort(daten)), scheitere: () => reject(new TypeError("Failed to fetch")) })
    if (art === "check" && !checkHalten) resolve(antwort(checkAntwort))
  })
}
const voll = (keys) => ({ result: "OK", data: { tokens: keys.map((key) => ({ key })), items: [], spells: [], published: { token: keys }, free: { token: [] }, loyalty: { token: [] }, serverTime: 1 } })
const ruhe = async () => { for (let n = 0; n < 40; n++) await new Promise((r) => setImmediate(r)) }
const offen = (art) => anfragen.filter((a) => a.art === art)

let renders = []
function wolke() {
  ablage.clear()
  ablage.set(`${M}.beneos-cloud-foundry-id`, "welt-mo142")
  ablage.set(`${M}.beneos-cloud-patreon-status`, "active_patron")
  ablage.set(`${M}.beneos-cloud-token-patron`, true)
  anfragen = []; meldungen = []; renders = []; checkAntwort = CHECK_UNBEKANNT; checkHalten = false
  server()
  const c = Object.create(BeneosCloud.prototype)
  c.availableContent = { tokens: [], items: [], spells: [] }
  for (const n of ["startServerProbeLoop", "markServerStatus", "refreshCloudBrowseSession"]) c[n] = () => {}
  c.inflightImports = new Set(); c.pendingCanvasDrops = new Map(); c.enqueueInstall = (job) => job()
  c.discardPendingCanvasDrops = () => {}
  game.beneos.cloud = c
  // Das Fenster merkt sich beim Neuzeichnen, welchen Patron-Stand es gesehen haette.
  game.beneos.cloudWindowV2 = { render: () => renders.push(ablage.get(`${M}.beneos-cloud-token-patron`)) }
  return c
}
async function gefuellt() {
  const c = wolke()
  c.setLoginStatus(true)
  const p = c.checkAvailableContent(); await ruhe()
  offen("get_content")[0].antworte(voll(["goblin", "wolf"])); await p
  anfragen = []; meldungen = []; renders = []
  return c
}
const tokens = (c) => c.availableContent.tokens.map((t) => t.key).join(",")
const patron = () => ablage.get(`${M}.beneos-cloud-token-patron`)
const hinweise = () => meldungen.filter((m) => m === "warn:BENEOS.Cloud.SessionExpired" || m === "warn:BENEOS.Cloud.SignInLost").length
const allgemein = () => meldungen.filter((m) => m.startsWith("error:BENEOS.Cloud.Notification.ImportErrorToken")).length
const importiere = async (c, key) => {
  const p = c.importTokenFromCloud(key, undefined, true, { force: true, gated: true }); await ruhe()
  return p
}
const lage = (c) => `tokens=${tokens(c)} angemeldet=${c.isLoggedIn()} patron=${patron()} renders=[${renders}] meldungen=${meldungen.join("|")}`

test("B1: Resync bekommt User not found, check=1 bestaetigt: Katalog leer, abgemeldet, ein Hinweis, Neuzeichnen nach den Flags", async () => {
  const c = await gefuellt()
  const p = c.checkAvailableContent(); await ruhe()
  offen("get_content")[0].antworte(UNBEKANNT); await p; await ruhe()
  assert.equal(offen("check").length, 1, lage(c))
  assert.equal(tokens(c), "", lage(c))
  assert.equal(c.isLoggedIn(), false, lage(c))
  assert.equal(patron(), false, lage(c))
  assert.equal(hinweise(), 1, lage(c))
  assert.ok(renders.length >= 1 && renders.at(-1) === false, lage(c))
})

test("B2: Import bekommt User not found, check=1 bestaetigt: kein allgemeiner Fehler, Katalog leer, ein Hinweis", async () => {
  const c = await gefuellt()
  const p = importiere(c, "goblin")
  offen("get_token")[0].antworte(UNBEKANNT); await p; await ruhe()
  assert.equal(allgemein(), 0, lage(c))
  assert.equal(tokens(c), "", lage(c))
  assert.equal(c.isLoggedIn(), false, lage(c))
  assert.equal(hinweise(), 1, lage(c))
})

test("B3: clearStaleEntitlement waehrend ein Abruf laeuft: sofort leer, die spaete OK-Antwort fuellt nicht wieder", async () => {
  const c = await gefuellt()
  const p = c.checkAvailableContent(); await ruhe()
  await c.clearStaleEntitlement("withheld")
  assert.equal(tokens(c), "", lage(c))
  offen("get_content")[0].antworte(voll(["goblin", "wolf"])); await p
  assert.equal(tokens(c), "", lage(c))
})

test("B4: Katalogabruf und Import verlieren im selben Takt: genau ein Hinweis, kein allgemeiner Fehler", async () => {
  const c = await gefuellt()
  const pk = c.checkAvailableContent()
  const pi = c.importTokenFromCloud("goblin", undefined, true, { force: true, gated: true }); await ruhe()
  offen("get_content")[0].antworte(UNBEKANNT); offen("get_token")[0].antworte(UNBEKANNT)
  await pk; await pi; await ruhe()
  assert.equal(hinweise(), 1, lage(c))
  assert.equal(allgemein(), 0, lage(c))
  assert.equal(tokens(c), "", lage(c))
})

test("B5: drei Importe nacheinander nach dem Verlust: ein Hinweis, kein allgemeiner Fehler", async () => {
  const c = await gefuellt()
  for (const key of ["goblin", "wolf", "orc"]) {
    const p = importiere(c, key)
    offen("get_token").at(-1).antworte(UNBEKANNT); await p; await ruhe()
  }
  assert.equal(hinweise(), 1, lage(c))
  assert.equal(allgemein(), 0, lage(c))
})

test("B6: drei Importe nach dem Verlust kosten einen check=1 und ein Neuzeichnen", async () => {
  const c = await gefuellt()
  for (const key of ["goblin", "wolf", "orc"]) {
    const p = importiere(c, key)
    offen("get_token").at(-1).antworte(UNBEKANNT); await p; await ruhe()
  }
  assert.equal(offen("check").length, 1, lage(c))
  assert.equal(renders.length, 1, lage(c))
})

test("S1: Verlust bestaetigt, die Welt war schon benachrichtigt: der Import meldet ihn trotzdem einmal", async () => {
  const c = await gefuellt()
  ablage.set(`${M}.beneos-cloud-patreon-status`, "no_patreon")
  ablage.set(`${M}.beneos-cloud-token-patron`, false)
  ablage.set(`${M}.beneos-cloud-signin-lost-notified`, "welt-mo142")
  for (const key of ["goblin", "wolf"]) {
    const p = importiere(c, key)
    offen("get_token").at(-1).antworte(UNBEKANNT); await p; await ruhe()
  }
  assert.equal(hinweise(), 1, lage(c))
  assert.equal(allgemein(), 0, lage(c))
})

test("S2: Verlust bestaetigt bei einem Spieler: der Import meldet ihn einmal", async () => {
  const c = await gefuellt()
  game.user.isGM = false
  try {
    const p = importiere(c, "goblin")
    offen("get_token")[0].antworte(UNBEKANNT); await p; await ruhe()
  } finally { game.user.isGM = true }
  assert.equal(hinweise(), 1, lage(c))
  assert.equal(allgemein(), 0, lage(c))
})

test("G8: check=1 vor einer neuen Anmeldung abgeschickt, Antwort danach: nichts abgemeldet", async () => {
  const c = await gefuellt()
  checkHalten = true
  const p = importiere(c, "goblin")
  offen("get_token")[0].antworte(UNBEKANNT); await ruhe()
  assert.equal(offen("check").length, 1, lage(c))
  c.setLoginStatus(true)
  offen("check")[0].antworte(CHECK_UNBEKANNT); await p; await ruhe()
  assert.equal(c.isLoggedIn(), true, lage(c))
  assert.equal(tokens(c), "goblin,wolf", lage(c))
  assert.equal(patron(), true, lage(c))
  assert.equal(hinweise(), 0, lage(c))
})

// Kalt-Review MO-142 sb: pollForAccess schreibt erst mehrere Einstellungen und
// ruft setLoginStatus(true) zuletzt. Landet die alte check=1-Antwort in dieser
// Luecke, darf sie die Anmeldung nicht mehr abmelden.
test("G9: alte check=1-Antwort landet mitten in der Anmeldung (pollForAccess): nichts abgemeldet", async () => {
  const c = await gefuellt()
  checkHalten = true
  const p = importiere(c, "goblin")
  offen("get_token")[0].antworte(UNBEKANNT); await ruhe()
  assert.equal(offen("check").length, 1, lage(c))
  const [setI, clearI] = [globalThis.setInterval, globalThis.clearInterval]
  globalThis.setInterval = (fn) => { fn(); return 0 }
  globalThis.clearInterval = () => {}
  try {
    // der echte Anmeldeweg; pollForAccess braucht vom Fenster nur this
    BeneosCloudLogin.prototype.pollForAccess.call(Object.create(BeneosCloudLogin.prototype), "welt-mo142")
    assert.equal(offen("check").length, 2, lage(c))
    offen("check")[1].antworte(CHECK_OK)
    // nur Mikroaufgaben: pollForAccess steht im ersten Einstellungsschreiben, setLoginStatus(true) folgt erst
    for (let n = 0; n < 20; n++) await Promise.resolve()
    offen("check")[0].antworte(CHECK_UNBEKANNT)
    await p; await ruhe()
  } finally {
    globalThis.setInterval = setI
    globalThis.clearInterval = clearI
  }
  assert.equal(c.isLoggedIn(), true, lage(c))
  assert.equal(patron(), true, lage(c))
  assert.equal(ablage.get(`${M}.beneos-cloud-patreon-status`), "active_patron", lage(c))
  assert.equal(hinweise(), 0, lage(c))
})

// MO-148: der 409-Weg des Stream-Schluessels merkt die Epoche VOR seinem
// Abruf und reicht sie herein. Eine Anmeldung, die waehrend des Abrufs
// begonnen hat, gewinnt dann auch gegen ein "User not found" aus check=1.
test("G10: bindungPruefen mit einer Epoche von vor einer Anmeldung: nichts abgemeldet", async () => {
  const c = await gefuellt()
  const vorher = c.anmeldeEpoche()
  c.anmeldungBeginnt()
  assert.equal(await c.bindungPruefen({ epoche: vorher }), false, lage(c))
  await ruhe()
  assert.equal(anfragen.some((a) => a.art === "check"), true, lage(c))   // check=1 lief, die Epoche entschied
  assert.equal(c.isLoggedIn(), true, lage(c))
  assert.equal(tokens(c), "goblin,wolf", lage(c))
  assert.equal(hinweise(), 0, lage(c))
})

test("G10 Gegenwert: bindungPruefen mit der aktuellen Epoche: Verlust bestaetigt, abgemeldet", async () => {
  const c = await gefuellt()
  assert.equal(await c.bindungPruefen({ epoche: c.anmeldeEpoche() }), true, lage(c))
  await ruhe()
  assert.equal(c.isLoggedIn(), false, lage(c))
  assert.equal(tokens(c), "", lage(c))
})

test("G1: Netzfehler im Katalogabruf: Katalog und Anmeldung bleiben, kein check", async () => {
  const c = await gefuellt()
  const p = c.checkAvailableContent(); await ruhe()
  offen("get_content")[0].scheitere(); await p; await ruhe()
  assert.equal(tokens(c), "goblin,wolf", lage(c))
  assert.equal(c.isLoggedIn(), true, lage(c))
  assert.equal(offen("check").length, 0, lage(c))
})

test("G2: andere Ablehnung (Asset not published): alles bleibt, kein check", async () => {
  const c = await gefuellt()
  const p = importiere(c, "goblin")
  offen("get_token")[0].antworte({ result: "error", information: "Asset not published" }); await p; await ruhe()
  assert.equal(tokens(c), "goblin,wolf", lage(c))
  assert.equal(c.isLoggedIn(), true, lage(c))
  assert.equal(patron(), true, lage(c))
  assert.equal(offen("check").length, 0, lage(c))
})

test("G3: aelteres User not found nach neuerem angewandtem OK, Bindung steht: nichts abgemeldet", async () => {
  const c = await gefuellt()
  checkAntwort = CHECK_OK
  const pA = c.checkAvailableContent(); await ruhe()
  const pB = c.checkAvailableContent(); await ruhe()
  const [a, b] = offen("get_content")
  b.antworte(voll(["goblin"])); await pB
  a.antworte(UNBEKANNT); await pA; await ruhe()
  assert.equal(tokens(c), "goblin", lage(c))
  assert.equal(c.isLoggedIn(), true, lage(c))
  assert.equal(patron(), true, lage(c))
})

test("G5: aelteres User not found, waehrend ein neuerer Abruf laeuft, Bindung steht: der neuere gilt", async () => {
  const c = await gefuellt()
  checkAntwort = CHECK_OK
  const pA = c.checkAvailableContent(); await ruhe()
  const pB = c.checkAvailableContent(); await ruhe()
  const [a, b] = offen("get_content")
  a.antworte(UNBEKANNT); await pA; await ruhe()
  b.antworte(voll(["goblin"])); await pB
  assert.equal(tokens(c), "goblin", lage(c))
  assert.equal(c.isLoggedIn(), true, lage(c))
  assert.equal(patron(), true, lage(c))
})

test("G6: Import-User-not-found bei bestehender Bindung (alte Antwort oder voruebergehend): nichts abgemeldet, allgemeiner Fehler wie bisher", async () => {
  const c = await gefuellt()
  checkAntwort = CHECK_OK
  const p = importiere(c, "goblin")
  offen("get_token")[0].antworte(UNBEKANNT); await p; await ruhe()
  assert.equal(tokens(c), "goblin,wolf", lage(c))
  assert.equal(c.isLoggedIn(), true, lage(c))
  assert.equal(patron(), true, lage(c))
  assert.equal(allgemein(), 1, lage(c))
  assert.equal(hinweise(), 0, lage(c))
})

test("G7: disconnect leert den Katalog und zeichnet das Fenster neu", async () => {
  const c = await gefuellt()
  await c.disconnect()
  assert.equal(tokens(c), "", lage(c))
  assert.ok(renders.length >= 1, lage(c))
})

test("F1: Resync-Knopf mit bestaetigtem Verlust meldet kein ResyncDone", async () => {
  const c = await gefuellt()
  const p = BeneosCloudWindowV2._onResyncCatalog.call({ render() {} }, { preventDefault() {} }); await ruhe()
  offen("get_content")[0].antworte(UNBEKANNT); await p; await ruhe()
  assert.equal(meldungen.includes("info:BENEOS.Cloud.Filter.ResyncDone"), false, lage(c))
  assert.equal(hinweise(), 1, lage(c))
})

test("F2: Resync-Knopf ohne Verlust meldet ResyncDone wie bisher", async () => {
  const c = await gefuellt()
  const p = BeneosCloudWindowV2._onResyncCatalog.call({ render() {} }, { preventDefault() {} }); await ruhe()
  offen("get_content")[0].antworte(voll(["goblin", "wolf"])); await p; await ruhe()
  assert.equal(meldungen.includes("info:BENEOS.Cloud.Filter.ResyncDone"), true, lage(c))
})

// Bulk-Lauf: zaehlt, fuer welche Schluessel der Lauf einen Import startet.
async function bulk(c, keys, antworten) {
  const gestartet = []
  const lauf = installiereNacheinander({
    keys, type: "token", cloud: c, kontext: { gated: true, surface: "search", interaction: "" },
    abgebrochen: () => false, beiStart: (key) => gestartet.push(key), beiTick: () => {},
  })
  for (let n = 0; n < keys.length; n++) {
    await ruhe()
    const offenerImport = offen("get_token")[n]
    if (!offenerImport) break
    offenerImport.antworte(antworten)
  }
  await lauf; await ruhe()
  return gestartet
}

test("L1: Bulk-Lauf bricht nach bestaetigtem Verlust ab", async () => {
  const c = await gefuellt()
  const gestartet = await bulk(c, ["goblin", "wolf", "orc"], UNBEKANNT)
  assert.deepEqual(gestartet, ["goblin"], lage(c))
  assert.equal(hinweise(), 1, lage(c))
})

test("L2: Bulk-Lauf mit anderer Ablehnung laeuft wie bisher durch", async () => {
  const c = await gefuellt()
  const gestartet = await bulk(c, ["goblin", "wolf", "orc"], { result: "error", information: "Asset not published" })
  assert.deepEqual(gestartet, ["goblin", "wolf", "orc"], lage(c))
})

test("L3: Bulk-Lauf einer Welt, die schon vorher nicht angemeldet war, startet jeden Schluessel wie bisher", async () => {
  const c = wolke()
  c.setLoginStatus(false)
  const gestartet = []
  c.importTokenFromCloud = async () => {}
  await installiereNacheinander({
    keys: ["goblin", "wolf"], type: "token", cloud: c, kontext: {},
    abgebrochen: () => false, beiStart: (key) => gestartet.push(key), beiTick: () => {},
  })
  assert.deepEqual(gestartet, ["goblin", "wolf"])
})
