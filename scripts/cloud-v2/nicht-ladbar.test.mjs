/**
 * nicht-ladbar.test.mjs
 *
 * Probe zu MO-133, ohne Foundry (Attrappen fuer die Globals):
 *
 *   node --test scripts/cloud-v2/nicht-ladbar.test.mjs
 *
 * Die Cloud verweigert ein Asset, dessen Spalte `published` auf 0 steht, mit
 * 403 und `{result:"error", information:"Asset not published"}`, ohne
 * `reason` (foundry-manager.php get_token, get_item, get_spell, get_asset_pdf).
 * Vorher zeigte das Modul dafuer den generischen Importfehler bzw. beim PDF
 * "HTTP 403". Jetzt kommt in allen vier Wegen derselbe Kundentext
 * BENEOS.Cloud.Notification.RefusedNotPublished. Die anderen Ablehnungen
 * (tier, sonstige information, Netzfehler, andere 403 beim PDF) bleiben, wie
 * sie waren.
 *
 * Drei Teile: die Importwege, der PDF-Weg und der Text in allen Sprachen.
 */
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

// --- Attrappen fuer die Importkette von beneos_cloud.js ----------------------
const M = "beneos-module"
const ablage = new Map([[`${M}.beneos-cloud-foundry-id`, "welt-kennung"]])
const fehler = []
const stub = class {}
for (const n of ["FormApplication", "Application", "Dialog"]) globalThis[n] ??= stub
globalThis.foundry ??= { utils: { randomID: () => "x".repeat(16), mergeObject: (a, b) => ({ ...a, ...b }) }, applications: { api: { ApplicationV2: stub, HandlebarsApplicationMixin: (c) => c, DialogV2: stub } } }
globalThis.game ??= {
  settings: {
    get: (m, k) => ablage.get(`${m}.${k}`),
    set: async (m, k, v) => { ablage.set(`${m}.${k}`, v); return v },
    register() {}, registerMenu() {},
  },
  i18n: { localize: (k) => k, format: (k, d) => (d ? `${k} ${JSON.stringify(d)}` : k) },
  user: { isGM: true },
  scenes: { get: () => null },
  beneos: {},
}
globalThis.Hooks ??= { on() {}, once() {}, callAll() {} }
globalThis.ui ??= { notifications: { info() {}, warn() {}, error: (t) => fehler.push(t) } }
globalThis.window ??= globalThis
globalThis.document ??= { createElement: () => ({ style: {}, appendChild() {}, setAttribute() {} }), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, head: { appendChild() {} }, body: { appendChild() {} } }
console.warn = () => {}
console.error = () => {}

const { BeneosCloud } = await import("../beneos_cloud.js")
const { downloadCreaturePdf } = await import("../codex/codex-pdf-service.mjs")

const NEU = "BENEOS.Cloud.Notification.RefusedNotPublished"
const NICHT_VEROEFFENTLICHT = { result: "error", information: "Asset not published" }

function wolke() {
  const c = Object.create(BeneosCloud.prototype)
  c.inflightImports = new Set()
  c.pendingCanvasDrops = new Map()
  c.pendingItemDrops = new Map()
  c.discardPendingCanvasDrops = () => {}
  c.isLoggedIn = () => true
  c.hasCampaignAccess = () => true
  game.beneos.cloud = c
  return c
}
function antwort(status, daten) {
  globalThis.fetch = async () => ({ ok: status >= 200 && status < 300, status, json: async () => daten })
}
function netzfehler() {
  globalThis.fetch = async () => { throw new TypeError("Failed to fetch") }
}
const WEGE = [
  ["Token", (c) => c.importTokenFromCloud("goblin_boss", undefined, false, { gated: true, force: true })],
  ["Item", (c) => c.importItemFromCloud("healing_potion", undefined, false, { gated: true })],
  ["Spell", (c) => c.importSpellsFromCloud("fire_bolt", undefined, false, { gated: true })],
]
async function meldungen(lauf) {
  fehler.length = 0
  await lauf(wolke())
  return [...fehler]
}

// --- 1. Die Importwege --------------------------------------------------------

for (const [art, lauf] of WEGE) {
  test(`${art}: 403 Asset not published zeigt den neuen Text`, async () => {
    antwort(403, NICHT_VEROEFFENTLICHT)
    const m = await meldungen(lauf)
    assert.equal(m.length, 1, JSON.stringify(m))
    assert.ok(m[0].startsWith(NEU), m[0])
  })

  test(`${art}: reason not_published (kuenftiger Vertrag) zeigt den neuen Text`, async () => {
    antwort(403, { result: "error", reason: "not_published", information: "Forbidden" })
    const m = await meldungen(lauf)
    assert.ok(m[0]?.startsWith(NEU), m[0])
  })

  test(`${art}: reason tier bleibt beim Tier-Text`, async () => {
    antwort(403, { result: "error", reason: "tier", information: "Forbidden" })
    const m = await meldungen(lauf)
    assert.ok(m[0]?.startsWith("BENEOS.Cloud.Notification.RefusedTier"), m[0])
  })

  test(`${art}: andere information bleibt beim generischen Importfehler`, async () => {
    antwort(403, { result: "error", information: "Asset not found" })
    const m = await meldungen(lauf)
    assert.ok(m[0]?.startsWith(`BENEOS.Cloud.Notification.ImportError${art}`), m[0])
  })

  test(`${art}: Netzfehler zeigt keine Ablehnung`, async () => {
    netzfehler()
    const m = await meldungen(lauf)
    assert.ok(!m.some((t) => t.includes(NEU)), JSON.stringify(m))
  })
}

// --- 2. Der PDF-Weg -----------------------------------------------------------

async function pdfMeldungen() {
  wolke()
  fehler.length = 0
  const ok = await downloadCreaturePdf("goblin_boss")
  return { ok, m: [...fehler] }
}

test("PDF: 403 Asset not published zeigt denselben neuen Text", async () => {
  antwort(403, NICHT_VEROEFFENTLICHT)
  const { ok, m } = await pdfMeldungen()
  assert.equal(ok, false)
  assert.deepEqual(m, [NEU])
})

test("PDF: reason not_published (kuenftiger Vertrag) zeigt denselben neuen Text", async () => {
  antwort(403, { result: "error", reason: "not_published", information: "Forbidden" })
  const { m } = await pdfMeldungen()
  assert.deepEqual(m, [NEU])
})

test("PDF: Ablehnung mit Status 200 zeigt ebenfalls den neuen Text", async () => {
  antwort(200, NICHT_VEROEFFENTLICHT)
  const { ok, m } = await pdfMeldungen()
  assert.equal(ok, false)
  assert.deepEqual(m, [NEU])
})

test("PDF: andere 403 bleibt bei PdfFailed mit HTTP 403", async () => {
  antwort(403, { result: "error", information: "Forbidden" })
  const { m } = await pdfMeldungen()
  assert.equal(m[0], 'BENEOS.CreatureCodex.Warning.PdfFailed {"reason":"HTTP 403"}')
})

test("PDF: 403 ohne lesbaren Rumpf bleibt bei PdfFailed", async () => {
  globalThis.fetch = async () => ({ ok: false, status: 403, json: async () => { throw new SyntaxError("Unexpected token <") } })
  const { m } = await pdfMeldungen()
  assert.equal(m[0], 'BENEOS.CreatureCodex.Warning.PdfFailed {"reason":"HTTP 403"}')
})

test("PDF: Netzfehler bleibt bei PdfFailed", async () => {
  netzfehler()
  const { m } = await pdfMeldungen()
  assert.equal(m[0], 'BENEOS.CreatureCodex.Warning.PdfFailed {"reason":"Failed to fetch"}')
})

// --- 3. Der Text in allen Sprachen --------------------------------------------

test("Schluessel steht in jeder Sprachdatei aus module.json, englischer Wortlaut fest", () => {
  const wurzel = new URL("../../", import.meta.url)
  const sprachen = JSON.parse(readFileSync(new URL("module.json", wurzel), "utf8")).languages
  assert.equal(sprachen.length, 14)
  for (const { lang, path } of sprachen) {
    const text = JSON.parse(readFileSync(new URL(path, wurzel), "utf8"))[NEU]
    assert.equal(typeof text, "string", `${lang}: Schluessel fehlt`)
    assert.ok(text.trim().length > 0, `${lang}: leer`)
    assert.ok(!/[\u2013\u2014]/.test(text), `${lang}: Gedankenstrich`)
  }
  const en = JSON.parse(readFileSync(new URL("lang/en.json", wurzel), "utf8"))[NEU]
  assert.equal(en, "This asset can't be downloaded right now. Please try again later.")
})
