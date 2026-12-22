/**
 * installer-fristen.test.mjs
 *
 * MO-159 (tick-T-172): Der Szenen-Installer schien beim letzten Asset zu
 * haengen. Drei Ursachen, jede hier am ECHTEN Code gemessen:
 *
 *   U  #safeUpload wartete ohne Frist auf FilePicker.upload.
 *   V  #regenerateSceneThumbs wartete ohne Frist auf createThumbnail.
 *   H  #headCheck hielt eine vorhandene SVG fuer fehlend, wenn der Server sie
 *      als text/html auslieferte.
 *
 *   node --test scripts/cloud-v2/installer-fristen.test.mjs
 *
 * Die Methoden werden woertlich aus beneos-native-installer.mjs geschnitten
 * (tools/lib/extract-method.mjs) und in einer Klasse mit Attrappen gefahren;
 * die Uhr ist node:test mock.timers, die Fristen laufen also ohne Warten ab.
 * Nur erfundene Namen, keine Asset-Daten.
 */
import { test, mock } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { extractMethod } from "../../tools/lib/extract-method.mjs"
import { mitFrist, fristNachGroesse, FRIST_FEHLER } from "./install-frist.mjs"
import { stripLeadSlash } from "./install-ziel.mjs"

const q = readFileSync(new URL("./beneos-native-installer.mjs", import.meta.url), "utf8")
const konst = (name) => {
  const m = q.match(new RegExp(`const ${name}\\s*=\\s*([^\\n/]+)`))
  assert.ok(m, `Konstante ${name} fehlt im Installer`)
  return Number(new Function(`return (${m[1].trim()})`)())
}

// Dieselben Kategorien wie im Installer; der Test braucht nur TIMEOUT und den
// Rueckfall, der Import des Installers zoege Foundry-Globale herein.
const INSTALL_ERROR = { TIMEOUT: "timeout", UNKNOWN: "unknown", VERIFY: "verify" }
const classifyTransferError = (err) => (/timed out|timeout/i.test(String(err?.message || "")) ? "timeout" : "unknown")

/**
 * Klasse aus den geschnittenen Methoden `namen`; jede andere private Methode,
 * die sie rufen, wird zur Attrappe aus `stuetzen`. Globale ueber `globale`.
 */
function klasse(namen, stuetzen = {}, globale = {}) {
  const teile = namen.map((n) => extractMethod(q, n.startsWith("_") ? n : `#${n}`, { maxZeilen: 120 }))
  const gerufen = [...new Set(teile.flatMap((t) => [...t.matchAll(/this\.#(\w+)/g)].map((x) => x[1])))].filter((n) => !namen.includes(n))
  const stuetzText = gerufen.map((n) => `#${n}(...a) { return this.__s[${JSON.stringify(n)}]?.(...a) }`).join("\n")
  const aufrufer = namen.filter((n) => !n.startsWith("_")).map((n) => `${n}(...a) { return this.#${n}(...a) }`).join("\n")
  const alle = {
    mitFrist, fristNachGroesse, FRIST_FEHLER, INSTALL_ERROR, classifyTransferError, stripLeadSlash,
    uploadFailureMessage: () => "silent failure",
    FETCH_TOTAL_MS: konst("FETCH_TOTAL_MS"), FETCH_TOTAL_MAX_MS: konst("FETCH_TOTAL_MAX_MS"),
    FETCH_MIN_RATE_BPS: konst("FETCH_MIN_RATE_BPS"), UPLOAD_MIN_RATE_BPS: konst("UPLOAD_MIN_RATE_BPS"), STUB_MAX_BYTES: 8,
    SZENEN_FRIST_MS: /const SZENEN_FRIST_MS/.test(q) ? konst("SZENEN_FRIST_MS") : 60000,
    routeAdresse: (t) => "/" + String(t).replace(/^\/+/, ""),
    console: { log() {}, warn() {}, debug() {} },
    AbortSignal,
    ...globale,
  }
  const K = new Function(...Object.keys(alle), `return class C {\n${teile.join("\n")}\n${stuetzText}\n${aufrufer}\n}`)(...Object.values(alle))
  const o = new K()
  o.__s = stuetzen
  return o
}

const nie = () => new Promise(() => {})
// Laesst die Mikroaufgaben einer abgelaufenen Frist durchlaufen.
const ruhe = async () => { for (let i = 0; i < 20; i++) await Promise.resolve() }
// Ergebnis von `p`, oder "offen", wenn es nach dem Ticken nicht da ist.
async function nach(p, ms) {
  let ergebnis = "offen"
  p.then((w) => { ergebnis = { wert: w } }, (e) => { ergebnis = { fehler: e } })
  await ruhe()
  if (ms) mock.timers.tick(ms)
  await ruhe()
  return ergebnis
}

const MB = 1024 * 1024

// ---------- U: #safeUpload ----------

test("U1 ein Upload, der nie antwortet, endet nach der Frist als TIMEOUT", async (t) => {
  mock.timers.enable({ apis: ["setTimeout"] })
  t.after(() => mock.timers.reset())
  const o = klasse(["safeUpload"])
  o._fp = { upload: nie }
  o._source = "data"
  const r = await nach(o.safeUpload("beneos_assets/x", { name: "bg.webm", size: 127 * MB }), (127 * MB / konst("UPLOAD_MIN_RATE_BPS")) * 1000)
  assert.notEqual(r, "offen", "#safeUpload wartet ohne Frist")
  assert.equal(r.wert?.ok, false)
  assert.equal(r.wert?.category, "timeout")
})

test("U2 die Frist richtet sich nach der Groesse: eine kleine Datei bekommt die Mindestfrist, nicht weniger", async (t) => {
  mock.timers.enable({ apis: ["setTimeout"] })
  t.after(() => mock.timers.reset())
  const o = klasse(["safeUpload"])
  o._fp = { upload: nie }
  o._source = "data"
  const p = o.safeUpload("beneos_assets/x", { name: "well.svg", size: 4096 })
  const vorher = await nach(p, konst("FETCH_TOTAL_MS") - 1)
  assert.equal(vorher, "offen", "Frist zu kurz: ein langsamer Server wird vor der Mindestfrist abgebrochen")
  const danach = await nach(p, 1)
  assert.equal(danach.wert?.category, "timeout")
})

test("U3 Gegenprobe: ein Upload, der antwortet, ist erfolgreich und laesst keine Uhr stehen", async (t) => {
  mock.timers.enable({ apis: ["setTimeout"] })
  t.after(() => mock.timers.reset())
  const o = klasse(["safeUpload"])
  o._fp = { upload: async (src, dir, f) => ({ path: `${dir}/${f.name}` }) }
  o._source = "data"
  const r = await nach(o.safeUpload("beneos_assets/x", { name: "bg.webm", size: 127 * MB }))
  assert.deepEqual(r.wert, { ok: true, path: "beneos_assets/x/bg.webm" })
})

test("U4 ein grosser Upload bekommt mehr als 30 Minuten: 661 MB enden erst nach der Rate", async (t) => {
  mock.timers.enable({ apis: ["setTimeout"] })
  t.after(() => mock.timers.reset())
  const o = klasse(["safeUpload"])
  o._fp = { upload: nie }
  o._source = "data"
  const p = o.safeUpload("beneos_assets/x", { name: "huge.webm", size: 661 * MB })
  assert.equal(await nach(p, konst("FETCH_TOTAL_MAX_MS")), "offen", "laufender Upload wird nach 30 min beendet")
  const danach = await nach(p, (661 * MB / konst("UPLOAD_MIN_RATE_BPS")) * 1000)
  assert.equal(danach.wert?.category, "timeout")
})

test("U5 nach einem Upload ist die gemerkte Dateiliste verworfen", async () => {
  const o = klasse(["transferOne"], {
    ensureDirOnce: async () => ({ ok: true }),
    fetchAsset: async () => new Blob(["x"]),
    safeUpload: async () => ({ ok: true, path: "beneos_assets/x/well.svg" }),
  }, { File, Blob })
  o._urlByTarget = new Map()
  o._verzeichnisse = new Map([["beneos_assets/x", Promise.resolve(new Set())]])
  assert.equal((await o.transferOne({ target: "beneos_assets/x/well.svg", url: "u" })).ok, true)
  assert.equal(o._verzeichnisse, null)
})

// ---------- V: #regenerateSceneThumbs ----------

function szenenLauf({ createThumbnail = nie, klein = async () => "", still = "" } = {}) {
  const phasen = []
  const scene = { id: "s1", name: "Glimmerhall", thumb: "", createThumbnail, update: async () => {} }
  const o = klasse(["regenerateSceneThumbs"], {
    eigeneImportierteSzenen: () => [{ id: "s1" }],
    standbildFuer: async () => still,
    kleinesVorschaubild: klein,
  }, {
    game: { scenes: { get: () => scene }, world: { id: "w" } },
    Scene: { implementation: { updateDocuments: async () => [] } },
  })
  o.progress = { revealPhase: (n, s) => phasen.push({ ...s }) }
  return { o, phasen }
}

test("V1 createThumbnail, das nie antwortet, haelt den Lauf nicht an", async (t) => {
  mock.timers.enable({ apis: ["setTimeout"] })
  t.after(() => mock.timers.reset())
  const { o, phasen } = szenenLauf()
  const r = await nach(o.regenerateSceneThumbs(), 60000)
  assert.notEqual(r, "offen", "#regenerateSceneThumbs wartet ohne Frist auf createThumbnail")
  assert.equal(phasen.at(-1).status, "done")
})

test("V2 der zweite Durchgang zaehlt im Fortschritt mit", async (t) => {
  mock.timers.enable({ apis: ["setTimeout"] })
  t.after(() => mock.timers.reset())
  let fertigGerendert
  const { o, phasen } = szenenLauf({ createThumbnail: () => new Promise((r) => { fertigGerendert = r }) })
  const p = o.regenerateSceneThumbs()
  await ruhe()
  const waehrend = phasen.filter((s) => s.status === "active").at(-1)
  assert.equal(waehrend.current, 0, "die Leiste meldet die Szene als fertig, bevor sie gerendert ist")
  fertigGerendert({ thumb: "data:x" })
  await nach(p)
  assert.ok(phasen.some((s) => s.status === "active" && s.current === 1), "der gerenderte Teil wird nie gezaehlt")
})

test("V3 ein Vorschaubild aus dem Standbild, das nie fertig wird, haelt den Lauf nicht an", async (t) => {
  mock.timers.enable({ apis: ["setTimeout"] })
  t.after(() => mock.timers.reset())
  const { o, phasen } = szenenLauf({ still: "beneos_assets/x/glimmerhall.webp", klein: nie })
  const r = await nach(o.regenerateSceneThumbs(), 60000)
  assert.notEqual(r, "offen", "#kleinesVorschaubild haelt den Lauf an")
  assert.equal(phasen.at(-1).status, "done")
})

// ---------- H: #headCheck ----------

function kopfLauf({ typ = "text/html; charset=utf-8", laenge = "5120", ok = true, liste = [] } = {}) {
  let browses = 0
  const antwort = { ok, status: ok ? 200 : 404, headers: { get: (k) => ({ "content-type": typ, "content-length": laenge })[k.toLowerCase()] ?? null } }
  const o = klasse(["headCheck", "_verzeichnisFuehrt"], {}, { fetch: async () => antwort })
  o._fp = { browse: async (src, dir) => { browses++; return { files: liste.filter((f) => f.startsWith(dir + "/")) } } }
  o._source = "data"
  return { o, browses: () => browses }
}
const SVG = "beneos_assets/cloud/packaged/map_assets/icons/well.svg"

test("H1 eine vorhandene SVG, die als text/html kommt, gilt als vorhanden", async () => {
  const { o } = kopfLauf({ liste: [SVG] })
  assert.equal(await o.headCheck(SVG), true)
})

test("H2 Gegenprobe: eine HTML-Fehlerseite fuer eine fehlende Datei bleibt fehlend", async () => {
  const { o } = kopfLauf({ liste: ["beneos_assets/cloud/packaged/map_assets/icons/gate.svg"] })
  assert.equal(await o.headCheck(SVG), false)
})

test("H3 ein Platzhalter des Deinstallierens bleibt fehlend, auch als text/html", async () => {
  const { o, browses } = kopfLauf({ laenge: "1", liste: [SVG] })
  assert.equal(await o.headCheck(SVG), false)
  assert.equal(browses(), 0)
})

test("H4 der Dateibrowser wird je Verzeichnis nur einmal gefragt", async () => {
  const zweite = "beneos_assets/cloud/packaged/map_assets/icons/gate%20north.svg"
  const { o, browses } = kopfLauf({ liste: [SVG, zweite] })
  assert.equal(await o.headCheck(SVG), true)
  assert.equal(await o.headCheck("beneos_assets/cloud/packaged/map_assets/icons/gate north.svg"), true)
  assert.equal(browses(), 1)
})

test("H5 ein Bild mit richtigem Inhaltstyp braucht keinen Dateibrowser", async () => {
  const { o, browses } = kopfLauf({ typ: "image/webp", laenge: "40960" })
  assert.equal(await o.headCheck("beneos_assets/x/glimmerhall.webp"), true)
  assert.equal(browses(), 0)
})

// ---------- N: weitere Aufrufe mit Frist ----------

const laeuftAb = async (namen, stuetzen, globale, felder, ruf, ms) => {
  const o = Object.assign(klasse(namen, stuetzen, globale), felder)
  return nach(ruf(o), ms)
}

test("N1 eine Groessensonde, die nie antwortet, beweist keine Grenze", async (t) => {
  mock.timers.enable({ apis: ["setTimeout"] })
  t.after(() => mock.timers.reset())
  const r = await laeuftAb(["serverRefusesSize"], {}, { fetch: nie, FormData, Blob, File, FETCH_HEADER_MS: konst("FETCH_HEADER_MS") },
    { _fp: { uploadURL: "/upload" }, _source: "data" }, (o) => o.serverRefusesSize("beneos_assets/x", 16), konst("FETCH_HEADER_MS"))
  assert.notEqual(r, "offen", "die Sonde wartet ohne Frist")
  assert.equal(r.wert, false)
})

test("N2 ein Ordneranlegen, das nie antwortet, endet als TIMEOUT", async (t) => {
  mock.timers.enable({ apis: ["setTimeout"] })
  t.after(() => mock.timers.reset())
  const r = await laeuftAb(["ensureDir"], {}, {}, { _fp: { createDirectory: nie }, _source: "data" },
    (o) => o.ensureDir("beneos_assets"), konst("SZENEN_FRIST_MS"))
  assert.notEqual(r, "offen", "#ensureDir wartet ohne Frist")
  assert.equal(r.wert.category, "timeout")
})

test("N3 das Aufraeumen der Sonde haelt nicht an", async (t) => {
  mock.timers.enable({ apis: ["setTimeout"] })
  t.after(() => mock.timers.reset())
  const r = await laeuftAb(["stubProbeFile"], {}, { File, Blob }, { _fp: { upload: nie }, _source: "data" },
    (o) => o.stubProbeFile("beneos_assets/x", "probe.txt"), konst("SZENEN_FRIST_MS"))
  assert.notEqual(r, "offen", "#stubProbeFile wartet ohne Frist")
})

// AbortSignal.timeout laesst sich nicht mit der Testuhr ticken: die Attrappe
// zeigt, dass die Anfrage eine Frist mitbekommt und welche.
const FRIST_ATTRAPPE = { timeout: (ms) => ({ frist: ms }) }

test("N4 beide HEAD-Anfragen tragen eine Frist von 30 s", async () => {
  const gesehen = []
  const fetch = async (url, opt) => { gesehen.push(opt.signal?.frist); return { ok: false, headers: { get: () => null } } }
  const g = { fetch, AbortSignal: FRIST_ATTRAPPE, liegtGleich: () => false }
  await klasse(["headCheck"], {}, g).headCheck("beneos_assets/x/a.webm")
  await klasse(["liegtSchon"], { installedPath: (a) => a.target }, g).liegtSchon({ relPath: "a", target: "a.webm" }, new Map([["a", 1]]))
  assert.deepEqual(gesehen, [30000, 30000])
})

// ---------- Helfer ----------

test("G1 mitFrist: Fehlername und Text passen zur Kategorie TIMEOUT", async (t) => {
  mock.timers.enable({ apis: ["setTimeout"] })
  t.after(() => mock.timers.reset())
  const r = await nach(mitFrist(nie(), 1000, "upload of x"), 1000)
  assert.equal(r.fehler?.name, FRIST_FEHLER)
  assert.equal(classifyTransferError(r.fehler), "timeout")
})

test("G2 fristNachGroesse: Mindestfrist, Rate und Deckel", () => {
  const g = { minMs: 300000, maxMs: 1800000, rateBps: 5120 }
  assert.equal(fristNachGroesse(undefined, g), 300000)
  assert.equal(fristNachGroesse(1024, g), 300000)
  assert.equal(fristNachGroesse(5120 * 600, g), 600000)
  assert.equal(fristNachGroesse(127 * MB, g), 1800000)
})
