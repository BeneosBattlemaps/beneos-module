/**
 * installer-fortschritt.test.mjs
 *
 * MO-159 F1 (tick-T-172): Laufen am Ende eines Szenen-Laufs die grossen
 * Videos, nennt die Statuszeile die groesste laufende Datei mit ihren
 * Megabyte, statt minutenlang bei "n-1 von n" zu stehen.
 *
 *   node --test scripts/cloud-v2/installer-fortschritt.test.mjs
 *
 * Teil 1 prueft den Helfer install-fortschritt.mjs. Teil 2 schneidet die
 * ECHTEN Methoden aus beneos-native-installer.mjs (#fetchOnce, #fetchAsset,
 * #safeUpload und die Fortschrittsmethoden, sofern es sie gibt) und faehrt sie
 * mit gestellten Antworten und einer gestellten Uhr. Nur erfundene Namen.
 */
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { extractMethod } from "../../tools/lib/extract-method.mjs"
import { mitFrist, fristNachGroesse, FRIST_FEHLER } from "./install-frist.mjs"
import * as fortschritt from "./install-fortschritt.mjs"

const { GrosseDateien, FORTSCHRITT_SCHLUESSEL, FORTSCHRITT_AB_BYTES, FORTSCHRITT_TAKT_MS, anzeigeName } = fortschritt
const MB = 1024 * 1024

// ---------- Teil 1: der Helfer ----------

test("G1 Anzeigename ohne Ordner und Abfrage", () => {
  assert.equal(anzeigeName("beneos_assets/maps/Old%20Mill/bg.webm"), "bg.webm")
  assert.equal(anzeigeName("https://cdn.example/a/b/intro.webm?sig=1&exp=2"), "intro.webm")
  assert.equal(anzeigeName("Old%20Mill.webm"), "Old Mill.webm")
})

test("G2 Schwelle, Takt und Wechsel der groessten Datei", () => {
  let t = 0
  const g = new GrosseDateien({ jetzt: () => t })
  assert.equal(g.melde("klein", { name: "k.webp", art: "lesen", bytes: 0, gesamt: FORTSCHRITT_AB_BYTES - 1 }), null)
  const a = g.melde("a", { name: "a.webm", art: "lesen", bytes: 0, gesamt: 30 * MB })
  assert.equal(a.key, FORTSCHRITT_SCHLUESSEL.lesen)
  t += FORTSCHRITT_TAKT_MS - 1
  assert.equal(g.melde("a", { name: "a.webm", art: "lesen", bytes: 5 * MB, gesamt: 30 * MB }), null, "vor dem Takt")
  const b = g.melde("b", { name: "b.webm", art: "lesen", bytes: 0, gesamt: 60 * MB })
  assert.equal(b?.data.name, "b.webm", "Wechsel zur groesseren Datei sofort")
  t += FORTSCHRITT_TAKT_MS
  assert.equal(g.melde("a", { name: "a.webm", art: "lesen", bytes: 10 * MB, gesamt: 30 * MB })?.data.name, "b.webm", "die kleinere meldet sich, die Zeile bleibt bei der groesseren")
  assert.deepEqual(g.fertig("b")?.data.name, "a.webm")
  assert.equal(g.fertig("a"), "phase")
  assert.equal(g.fertig("a"), null)
})

test("G3 langer Name wird in der Mitte gekuerzt, aktuell() liefert die Zeile ausser Takt", () => {
  const g = new GrosseDateien({ jetzt: () => 0 })
  const name = "117-01_majlis_oriental_tavern_north_side-4k_bm.webm"
  const z = g.melde("a", { name, art: "schreiben", gesamt: 69 * MB })
  assert.equal(z.data.name, "117-01_majlis_ori...ide-4k_bm.webm")
  assert.deepEqual(g.aktuell(), z)
  g.fertig("a")
  assert.equal(g.aktuell(), null)
})

// ---------- Teil 2: der echte Installer ----------

const q = readFileSync(new URL("./beneos-native-installer.mjs", import.meta.url), "utf8")
const konst = (name) => {
  const m = q.match(new RegExp(`const ${name}\\s*=\\s*([^\\n/]+)`))
  assert.ok(m, `Konstante ${name} fehlt im Installer`)
  return new Function(`return (${m[1].trim()})`)()
}
const COMPRESSIBLE_TYPE = new Function(`return (${q.match(/^const COMPRESSIBLE_TYPE = (\/.*\/i)$/m)[1]})`)()
const INSTALL_ERROR = { TIMEOUT: "timeout", UNKNOWN: "unknown", NETWORK: "network", NOTFOUND: "notfound", SIGNATURE: "signature" }
class TransferError extends Error { constructor(m, c, s) { super(m); this.category = c; this.status = s } }
const hatMethode = (n) => new RegExp(`^\\s+(?:async\\s+)?#${n}\\(`, "m").test(q)

/**
 * Installer-Objekt aus den geschnittenen Methoden. Fortschrittsmethoden werden
 * nur geschnitten, wenn es sie gibt; jede andere gerufene private Methode wird
 * zur leeren Attrappe.
 */
function installer({ antworten, uhr }) {
  const namen = ["fetchOnce", "fetchAsset", "safeUpload"]
  for (const n of ["meldeDatei", "dateiFertig", "fortschritt", "zeigeDatei"]) if (hatMethode(n)) namen.push(n)
  const teile = namen.map((n) => extractMethod(q, `#${n}`, { maxZeilen: 260 }))
  const gerufen = [...new Set(teile.flatMap((t) => [...t.matchAll(/this\.#(\w+)/g)].map((x) => x[1])))].filter((n) => !namen.includes(n))
  const stuetzen = gerufen.map((n) => `#${n}(...a) { return this.__s?.[${JSON.stringify(n)}]?.(...a) }`).join("\n")
  const aufrufer = namen.map((n) => `${n}(...a) { return this.#${n}(...a) }`).join("\n")
  const zeilen = []
  class Uhrig extends GrosseDateien { constructor(o = {}) { super({ ...o, jetzt: () => uhr.t }) } }
  const glob = {
    ...fortschritt, GrosseDateien: Uhrig,
    mitFrist, fristNachGroesse, FRIST_FEHLER, INSTALL_ERROR, TransferError, COMPRESSIBLE_TYPE,
    classifyTransferError: () => "unknown", retryAfterMs: () => null, uploadFailureMessage: () => "silent failure",
    entscheide429: () => ({ aktion: "aufgeben" }),
    FETCH_MAX_ATTEMPTS: konst("FETCH_MAX_ATTEMPTS"), FETCH_BACKOFF_MS: konst("FETCH_BACKOFF_MS"),
    FETCH_INACTIVITY_MS: konst("FETCH_INACTIVITY_MS"), FETCH_INACTIVITY_CHECK_MS: konst("FETCH_INACTIVITY_CHECK_MS"),
    FETCH_TOTAL_MS: konst("FETCH_TOTAL_MS"), FETCH_HEADER_MS: konst("FETCH_HEADER_MS"),
    FETCH_TOTAL_MAX_MS: konst("FETCH_TOTAL_MAX_MS"), FETCH_MIN_RATE_BPS: konst("FETCH_MIN_RATE_BPS"), UPLOAD_MIN_RATE_BPS: konst("UPLOAD_MIN_RATE_BPS"),
    ADAPTIVE_SAMPLE_MIN: konst("ADAPTIVE_SAMPLE_MIN"),
    fetch: async (url) => antworten(url),
    game: { i18n: { format: (k, d) => `${k}|${JSON.stringify(d)}` }, beneos: {} },
    console: { log() {}, warn() {} },
  }
  const K = new Function(...Object.keys(glob), `return class C {\n${teile.join("\n")}\n${stuetzen}\n${aufrufer}\n}`)(...Object.values(glob))
  const o = new K()
  o.progress = { handleStatusMessage: (t) => zeilen.push(t) }
  o._phasenStatus = "PHASE"
  o._netBytes = 0
  o._netMs = 0
  o._result = { totals: {} }
  o._drossel = { erwerbe: async () => {}, gib() {}, beiErfolg() {} }
  o._source = "data"
  return { o, zeilen }
}

/** Antwort mit `stuecke` Teilen zu `stueckBytes`; je gelesenem Stueck laeuft die Uhr `msJeStueck` weiter. */
function antwort({ stuecke, stueckBytes, typ = "video/webm", laenge, kodierung, uhr, msJeStueck = 2500 }) {
  const teil = new Uint8Array(stueckBytes)
  let n = 0
  const body = new ReadableStream({
    pull(c) {
      if (n >= stuecke) { c.close(); return }
      n += 1
      uhr.t += msJeStueck
      c.enqueue(teil)
    },
  })
  const kopf = { "content-type": typ, "content-length": String(laenge ?? stuecke * stueckBytes) }
  if (kodierung) kopf["content-encoding"] = kodierung
  return new Response(body, { status: 200, headers: kopf })
}
const parse = (z) => { const [k, d] = z.split("|"); return { k, d: d ? JSON.parse(d) : null } }
const traeger = (name) => ({ chunks: [], bytes: 0, type: null, total: null, key: name, name })

test("P1 grosser Abruf: Zeile mit Name und 'x of y MB', danach wieder die Phase", async () => {
  const uhr = { t: 0 }
  const { o, zeilen } = installer({ uhr, antworten: () => antwort({ stuecke: 3, stueckBytes: 10 * MB, uhr }) })
  await o.fetchOnce("https://cdn.example/x?sig=1", traeger("bg.webm"))
  const lesen = zeilen.map(parse).filter((z) => z.k === FORTSCHRITT_SCHLUESSEL.lesen)
  assert.ok(lesen.length >= 2, zeilen.join(" / "))
  assert.ok(lesen.every((z) => z.d.name === "bg.webm" && z.d.total === 30))
  // Die Zahl steigt; die letzte Zeile darf in die Drosselung fallen, danach kommt ohnehin die Phase.
  const werte = lesen.map((z) => z.d.done)
  assert.deepEqual(werte, [...werte].sort((a, b) => a - b))
  assert.ok(werte.at(-1) > werte[0] && werte.at(-1) <= 30, werte.join(","))
  assert.equal(zeilen.at(-1), "PHASE")
})

test("P2 grosser Upload: Zeile 'Saving' mit Name und Groesse, danach wieder die Phase", async () => {
  const uhr = { t: 0 }
  const { o, zeilen } = installer({ uhr, antworten: () => null })
  let zeileBeimUpload = null
  o._fp = { upload: async () => { zeileBeimUpload = zeilen.at(-1); return { path: "x/intro.webm" } } }
  const r = await o.safeUpload("x", new File([new Uint8Array(50 * MB)], "intro.webm", { type: "video/webm" }))
  assert.equal(r.ok, true)
  const z = zeileBeimUpload ? parse(zeileBeimUpload) : null
  assert.equal(z?.k, FORTSCHRITT_SCHLUESSEL.schreiben, `waehrend des Uploads: ${zeileBeimUpload}`)
  assert.deepEqual(z.d, { name: "intro.webm", total: 50 })
  assert.equal(zeilen.at(-1), "PHASE")
})

test("P8 waehrend einer 429-Pause schreibt keine Dateizeile in die Statuszeile", async () => {
  const { o, zeilen } = installer({ uhr: { t: 0 }, antworten: () => null })
  o._drossel.pausiert = () => true
  o._fp = { upload: async () => ({ path: "x/intro.webm" }) }
  await o.safeUpload("x", new File([new Uint8Array(50 * MB)], "intro.webm"))
  assert.deepEqual(zeilen, [])
})

test("P3 Gegenwert: kleine Dateien bekommen keine Zeile", async () => {
  const uhr = { t: 0 }
  const { o, zeilen } = installer({ uhr, antworten: () => antwort({ stuecke: 2, stueckBytes: MB / 2, uhr }) })
  await o.fetchOnce("u", traeger("tile.webp"))
  o._fp = { upload: async () => ({ path: "x/tile.webp" }) }
  await o.safeUpload("x", new File([new Uint8Array(MB)], "tile.webp"))
  assert.deepEqual(zeilen, [])
})

test("P4 komprimiert uebertragen: keine Gesamtzahl", async () => {
  const uhr = { t: 0 }
  const { o, zeilen } = installer({ uhr, antworten: () => antwort({ stuecke: 3, stueckBytes: 10 * MB, laenge: 4 * MB, kodierung: "gzip", uhr }) })
  await o.fetchOnce("u", traeger("big.webm"))
  const z = zeilen.map(parse).filter((x) => x.k?.startsWith("BENEOS."))
  assert.ok(z.length >= 1, zeilen.join(" / "))
  assert.ok(z.every((x) => x.k === FORTSCHRITT_SCHLUESSEL.lesenOhneGesamt && !("total" in x.d)), zeilen.join(" / "))
})

test("P5 Drosselung: 100 Stuecke in 10 s geben hoechstens eine Zeile je Takt", async () => {
  const uhr = { t: 0 }
  const { o, zeilen } = installer({ uhr, antworten: () => antwort({ stuecke: 100, stueckBytes: MB / 4, msJeStueck: 100, uhr }) })
  await o.fetchOnce("u", traeger("long.webm"))
  const n = zeilen.filter((z) => z.startsWith(FORTSCHRITT_SCHLUESSEL.lesen)).length
  const grenze = Math.ceil(10000 / FORTSCHRITT_TAKT_MS) + 1
  assert.ok(n >= 2 && n <= grenze, `${n} Zeilen, erlaubt 2 bis ${grenze}`)
})

test("P6 zwei grosse parallel: die Zeile nennt die groessere", async () => {
  const uhr = { t: 0 }
  const { o, zeilen } = installer({
    uhr,
    antworten: (url) => (url === "a"
      ? antwort({ stuecke: 6, stueckBytes: 5 * MB, uhr })
      : antwort({ stuecke: 6, stueckBytes: 10 * MB, uhr })),
  })
  // Die groessere startet zuerst: sonst waere "die zuletzt gemeldete" zufaellig auch die groessere.
  await Promise.all([o.fetchOnce("b", traeger("large.webm")), o.fetchOnce("a", traeger("small.webm"))])
  const lesen = zeilen.map(parse).filter((z) => z.k === FORTSCHRITT_SCHLUESSEL.lesen)
  const ab = lesen.findIndex((z) => z.d.name === "large.webm")
  assert.ok(ab >= 0, zeilen.join(" / "))
  // Bis die groessere fertig ist, nennt jede Zeile sie.
  const bisFertig = lesen.slice(ab).filter((z) => z.d.name === "small.webm" && z.d.done < 30)
  assert.equal(bisFertig.length, 0, zeilen.join(" / "))
})

test("P7 der Name kommt vom Ziel, nicht von der signierten Adresse", async () => {
  const uhr = { t: 0 }
  const { o, zeilen } = installer({ uhr, antworten: () => antwort({ stuecke: 2, stueckBytes: 15 * MB, uhr }) })
  await o.fetchAsset("https://cloud.example/scenepacker-files.php?pack=p&file=f&sig=s", "beneos_assets/maps/Old%20Mill/bg.webm")
  const lesen = zeilen.map(parse).filter((z) => z.k === FORTSCHRITT_SCHLUESSEL.lesen)
  assert.ok(lesen.length >= 1, zeilen.join(" / "))
  assert.ok(lesen.every((z) => z.d.name === "bg.webm"), zeilen.join(" / "))
})
