/**
 * installer-vorhanden.test.mjs
 *
 * MO-159 N1 (tick-T-172): Ein Neuversuch ohne Vermerk laedt eine Datei nicht
 * noch einmal, wenn sie schon auf dem Server liegt und genau so gross ist wie
 * im Manifest des Packs (get_manifest, Feld s). Ohne Manifest, ohne
 * Anmeldung, bei belegt anderem Inhalt, auf der Forge und bei jeder
 * unsicheren Antwort wird geladen wie bisher.
 *
 *   node --test scripts/cloud-v2/installer-vorhanden.test.mjs
 *
 * Schneidet die ECHTEN Methoden #downloadAssets (Installer) und getManifest
 * (Scenepacker) und faehrt sie mit gestellten Antworten. Jede andere private
 * Methode wird zur Attrappe. Nur erfundene Namen.
 */
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync, existsSync } from "node:fs"
import { extractMethod } from "../../tools/lib/extract-method.mjs"
import { mitFrist } from "./install-frist.mjs"

const MB = 1024 * 1024
const q = readFileSync(new URL("./beneos-native-installer.mjs", import.meta.url), "utf8")
const sp = readFileSync(new URL("../beneos-scenepacker.js", import.meta.url), "utf8")
const hatMethode = (n) => new RegExp(`^\\s+(?:async\\s+)?#${n}\\(`, "m").test(q)
const helferDa = existsSync(new URL("./install-vorhanden.mjs", import.meta.url))
const helfer = helferDa ? await import("./install-vorhanden.mjs") : {}

// Erfundenes Pack: ein grosses Video, ein Bild, die Paketdatei mtte.json.
const ASSETS = [
  { relPath: "maps/Quiet Ford/ford.webm", target: "beneos_assets/maps/Quiet Ford/ford.webm", url: "https://cdn.example/ford.webm?sig=1" },
  { relPath: "maps/Quiet Ford/ford.webp", target: "beneos_assets/maps/Quiet Ford/ford.webp", url: "https://cdn.example/ford.webp?sig=1" },
  { relPath: "mtte.json", target: "beneos_assets/maps/Quiet Ford/mtte.json", url: "https://cdn.example/mtte.json?sig=1" },
]
const MANIFEST = {
  schema: 1, pack_sha256: "ab".repeat(32), total_bytes: 41 * MB, file_count: 2,
  files: [
    { p: "maps/Quiet Ford/ford.webm", s: 40 * MB, h: "11".repeat(32), r: 0, m: 0 },
    { p: "maps/Quiet Ford/ford.webp", s: 1 * MB, h: "22".repeat(32), r: 0, m: 0 },
  ],
}
// Auf dem Server liegen: das Video in voller Groesse, das Bild zu kurz, mtte.json.
const AUF_PLATTE = {
  "ford.webm": { status: 200, typ: "video/webm", laenge: 40 * MB },
  "ford.webp": { status: 200, typ: "image/webp", laenge: 300 * 1024 },
  "mtte.json": { status: 200, typ: "application/json", laenge: 2048 },
}

function lauf({ genuegt = true, manifest = async () => MANIFEST, platte = AUF_PLATTE, forge = false, quelle = {}, extra = [] } = {}) {
  const namen = ["downloadAssets"]
  for (const n of ["groessenVorab", "liegtSchon", ...extra]) if (hatMethode(n)) namen.push(n)
  const teile = namen.map((n) => extractMethod(q, `#${n}`, { maxZeilen: 200 }))
  const gerufen = [...new Set(teile.flatMap((t) => [...t.matchAll(/this\.#(\w+)/g)].map((x) => x[1])))].filter((n) => !namen.includes(n))
  const stuetzen = gerufen.map((n) => `#${n}(...a) { return this.__s?.[${JSON.stringify(n)}]?.(...a) }`).join("\n")
  const geladen = [], heads = [], manifestRufe = []
  const glob = {
    ...helfer,
    mitFrist, SZENEN_FRIST_MS: 60000, AbortSignal,
    runPool: async (items, _n, fn) => { for (const a of items) await fn(a) },
    DOWNLOAD_CONCURRENCY: 6, STUB_MAX_BYTES: 8,
    routeAdresse: (p) => "/" + String(p).replace(/^\/+/, ""),
    fetch: async (url, opt = {}) => {
      heads.push({ url, method: opt.method })
      const name = decodeURIComponent(String(url).split("?")[0].split("/").pop())
      const d = platte[name]
      if (!d) return { ok: false, status: 404, headers: new Map() }
      const h = new Map([["content-type", d.typ]])
      if (d.laenge !== undefined) h.set("content-length", String(d.laenge))
      if (d.kodierung) h.set("content-encoding", d.kodierung)
      return { ok: d.status < 400, status: d.status, headers: { get: (k) => h.get(k.toLowerCase()) ?? null } }
    },
    window: { BeneosScenePacker: { getManifest: async (id) => { manifestRufe.push(id); return manifest(id) } } },
    console: { log() {}, warn() {}, debug() {} },
    game: { i18n: { format: (k) => k } },
  }
  const Klasse = new Function(...Object.keys(glob), `return class { ${teile.join("\n")}\n${stuetzen}\n run(a) { return this.#downloadAssets(a) } }`)(...Object.values(glob))
  const o = new Klasse()
  Object.assign(o, {
    packageId: "bm_test_ford", _isForge: forge, _skipSource: false, _frische: { groesseGenuegt: genuegt },
    ...quelle,
    _erledigt: new Set(), _drossel: null, _result: { totals: { ok: 0 }, assetFailures: [] },
    progress: { handleAssetProgress() {}, revealPhase() {} },
    __s: {
      transferOne: async (a) => { geladen.push(a.relPath); return { ok: true } },
      installedPath: (a) => a.target,
    },
  })
  return { o, geladen, heads, manifestRufe }
}

test("V1 ohne Vermerk: gleich grosse Datei auf dem Server wird nicht noch einmal geladen", async () => {
  const { o, geladen } = lauf()
  await o.run(ASSETS)
  assert.ok(!geladen.includes("maps/Quiet Ford/ford.webm"), `ford.webm geladen: ${geladen}`)
  assert.ok(geladen.includes("maps/Quiet Ford/ford.webp"), "das zu kurze Bild wird geladen")
  assert.ok(geladen.includes("mtte.json"), "mtte.json steht nie im Manifest und wird immer geladen")
  assert.equal(o._result.totals.ok, 3, "die liegengelassene Datei zaehlt als erledigt")
  assert.ok(o._erledigt.has(ASSETS[0].target), "und faellt aus den Luecken des neuen Vermerks")
})

test("V11 auch die Reparatur laedt eine vollstaendige grosse Datei nicht neu", async () => {
  const namen = ["verifyAndRepair", "groessenVorab", "liegtSchon"]
  const teile = namen.map((n) => extractMethod(q, `#${n}`, { maxZeilen: 120 }))
  const gerufen = [...new Set(teile.flatMap((t) => [...t.matchAll(/this\.#(\w+)/g)].map((x) => x[1])))].filter((n) => !namen.includes(n))
  const stuetzen = gerufen.map((n) => `#${n}(...a) { return this.__s?.[${JSON.stringify(n)}]?.(...a) }`).join("\n")
  const geladen = []
  const glob = {
    ...helfer, mitFrist, SZENEN_FRIST_MS: 60000, DOWNLOAD_CONCURRENCY: 6, INSTALL_ERROR: {},
    reparaturKandidaten: ({ assets }) => assets, runPool: async () => {},
    routeAdresse: (p) => "/" + p, AbortSignal, console: { warn() {} },
    fetch: async () => ({ ok: true, headers: { get: (k) => ({ "content-type": "video/webm", "content-length": String(40 * MB) })[k] ?? null } }),
    window: { BeneosScenePacker: { getManifest: async () => MANIFEST } },
  }
  const K = new Function(...Object.keys(glob), `return class { ${teile.join("\n")}\n${stuetzen}\n run(a) { return this.#verifyAndRepair(a) } }`)(...Object.values(glob))
  const o = Object.assign(new K(), {
    packageId: "bm_test_ford", _isForge: false, _frische: { groesseGenuegt: true }, _erledigt: new Set(),
    _result: { totals: { repaired: 0 }, assetFailures: [] },
    progress: { handleAssetProgress() {}, revealPhase() {} },
    __s: { transferOne: async (a) => { geladen.push(a.relPath); return { ok: true } }, installedPath: (a) => a.target, headCheck: async () => true },
  })
  await o.run([ASSETS[0]])
  assert.deepEqual(geladen, [], "vollstaendige Datei in der Reparatur neu geladen")
  assert.equal(o._result.totals.repaired, 1)
})

test("V12 nach dem Abschluss eines Assets steht wieder die Zeile der grossen Datei da", async () => {
  const zeilen = []
  const { o } = lauf({ extra: ["zeigeDatei"], quelle: { _grosseDateien: { aktuell: () => ({ key: "DATEIZEILE", data: {} }) } } })
  o.progress = { handleAssetProgress: () => zeilen.push("ASSET"), handleStatusMessage: (t) => zeilen.push(t), revealPhase() {} }
  await o.run(ASSETS)
  assert.equal(zeilen.at(-1), "DATEIZEILE")
})

test("V2 ein Aufruf get_manifest je Lauf, nicht je Datei", async () => {
  const { o, manifestRufe } = lauf()
  await o.run(ASSETS)
  assert.deepEqual(manifestRufe, ["bm_test_ford"])
})

test("V3 Rueckfall a: get_manifest gesperrt (ohne Anmeldung), alles wird geladen", async () => {
  const { o, geladen } = lauf({ manifest: async () => { throw new Error("401") } })
  await o.run(ASSETS)
  assert.equal(geladen.length, 3)
})

test("V4 Rueckfall b: Pack ohne Manifest, alles wird geladen", async () => {
  const { o, geladen } = lauf({ manifest: async () => null })
  await o.run(ASSETS)
  assert.equal(geladen.length, 3)
})

test("V5 belegt anderer Inhalt online: Groesse genuegt nicht, alles wird geladen", async () => {
  // Welche Gruende das sind, prueft install-frische.test.mjs (groesseGenuegt).
  const { o, geladen } = lauf({ genuegt: false })
  await o.run(ASSETS)
  assert.equal(geladen.length, 3)
})

test("V6 komprimierte oder unsichere Kopfantwort: geladen", async () => {
  for (const abw of [{ kodierung: "gzip" }, { typ: "text/html" }, { laenge: undefined }, { status: 404 }, { laenge: 8 }, { laenge: 41 * MB }]) {
    const platte = { ...AUF_PLATTE, "ford.webm": { ...AUF_PLATTE["ford.webm"], ...abw } }
    const { o, geladen } = lauf({ platte })
    await o.run(ASSETS)
    assert.ok(geladen.includes("maps/Quiet Ford/ford.webm"), JSON.stringify(abw))
  }
})

test("V7 Forge: keine Kopfanfrage, alles wird geladen", async () => {
  const { o, geladen, heads } = lauf({ forge: true })
  await o.run(ASSETS)
  assert.equal(geladen.length, 3)
  assert.equal(heads.length, 0)
})

test("V8 Scenepacker getManifest: ok gibt das Manifest, Sperre und fehlendes Manifest geben null", async () => {
  const quelle = extractMethod(sp, "getManifest", { maxZeilen: 80 })
  const antworten = {
    ok: { status: "ok", manifest: MANIFEST },
    fehlt: { status: "error", message: "Pack has no integrity manifest yet" },
    gesperrt: { status: "error", message: "Not authenticated" },
  }
  // Der Server antwortet auf "kein Manifest" mit 200 und status error (sp_fail),
  // auf fehlende Rechte mit 403.
  for (const [fall, erwartet] of [["ok", MANIFEST], ["fehlt", null], ["gesperrt", null], ["ohneSitzung", null]]) {
    const K = new Function("fetch", "URLSearchParams", "console",
      `return class { ${quelle} }`)(async () => ({ ok: fall !== "gesperrt", status: fall === "gesperrt" ? 403 : 200, json: async () => antworten[fall] ?? antworten.ok }), URLSearchParams, { log() {}, warn() {}, error() {} })
    const m = Object.assign(new K(), { sessionId: fall === "ohneSitzung" ? null : "s1", apiEndpoint: "https://api.example/x" })
    assert.deepEqual(await m.getManifest("bm_test_ford"), erwartet, fall)
  }
})

test("V9 unter 20 MB wird immer geladen, auch bei gleicher Groesse", async () => {
  const platte = { ...AUF_PLATTE, "ford.webp": { status: 200, typ: "image/webp", laenge: 1 * MB } }
  const { o, geladen } = lauf({ platte })
  await o.run(ASSETS)
  assert.ok(geladen.includes("maps/Quiet Ford/ford.webp"))
  assert.ok(!geladen.includes("maps/Quiet Ford/ford.webm"), "das grosse Video bleibt liegen")
})

test("V10 Stream- und ZIP-Weg fragen kein Pack-Manifest, alles wird geladen", async () => {
  for (const quelle of [{ _streamManifest: { entries: [] } }, { source: { kind: "zip" } }]) {
    const { o, geladen, manifestRufe } = lauf({ quelle })
    await o.run(ASSETS)
    assert.equal(manifestRufe.length, 0, JSON.stringify(quelle))
    assert.equal(geladen.length, 3)
  }
})
