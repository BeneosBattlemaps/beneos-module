/**
 * netz-hinweis.test.mjs
 *
 *   node --test scripts/cloud-v2/netz-hinweis.test.mjs
 *
 * MO-151: Die zwei Hinweise "keine Verbindung" standen nur als englischer
 * Rueckfall im Code, BENEOS.InstallNoNetwork und
 * BENEOS.Cloud.Bmap.PoiInstall.NoNetwork fehlten in allen Sprachdateien.
 * Kunden in anderen Sprachen lasen deshalb immer Englisch. Geprueft wird, dass
 * beide Schluessel in jeder Sprache stehen und dass der Installer den
 * uebersetzten Satz mit dem Namen der Karte zeigt.
 */
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync, readdirSync } from "node:fs"

const stub = class {}
for (const n of ["FormApplication", "Application", "Dialog"]) globalThis[n] ??= stub
globalThis.foundry ??= { utils: { randomID: () => "x".repeat(16), mergeObject: (a, b) => ({ ...a, ...b }) }, applications: { api: { ApplicationV2: stub, HandlebarsApplicationMixin: (c) => c, DialogV2: stub } } }
globalThis.Hooks ??= { on() {}, once() {}, callAll() {} }
globalThis.window ??= globalThis
globalThis.document ??= { createElement: () => ({ style: {}, appendChild() {}, setAttribute() {} }), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, head: { appendChild() {} }, body: { appendChild() {} } }
Object.defineProperty(globalThis, "navigator", { value: { onLine: false }, configurable: true })

const meldungen = []
globalThis.ui = { notifications: { info() {}, warn: (m) => meldungen.push(m), error() {} } }

const LANG = new URL("../../lang/", import.meta.url)
const sprachen = Object.fromEntries(readdirSync(LANG).filter((f) => f.endsWith(".json"))
  .map((f) => [f.replace(/\.json$/, ""), JSON.parse(readFileSync(new URL(f, LANG), "utf8"))]))

// Wie Foundry: die aktive Sprache zuerst, dann Englisch, dann der Schluessel
// selbst. has() zaehlt den englischen Rueckfall mit (fallback=true).
function sprache(code) {
  const t = sprachen[code]
  const wert = (k) => t[k] ?? sprachen.en[k]
  globalThis.game = {
    settings: { get: () => null }, scenes: { get: () => null },
    i18n: {
      lang: code,
      has: (k) => wert(k) !== undefined,
      localize: (k) => wert(k) ?? k,
      format: (k, d = {}) => String(wert(k) ?? k).replace(/\{(\w+)\}/g, (m, p) => (p in d ? d[p] : m)),
    },
  }
}
sprache("en")

const { BeneosNativeBattlemapInstaller: Installer } = await import("./beneos-native-installer.mjs")

const SCHLUESSEL = ["BENEOS.InstallNoNetwork", "BENEOS.Cloud.Bmap.PoiInstall.NoNetwork"]

for (const key of SCHLUESSEL) {
  test(`${key} steht in jeder Sprachdatei`, () => {
    const fehlt = Object.keys(sprachen).filter((l) => !(key in sprachen[l]))
    assert.ok(Object.keys(sprachen).length >= 14, "alle Sprachdateien geladen")
    assert.deepEqual(fehlt, [])
  })
}

test("BENEOS.InstallNoNetwork traegt in jeder Sprache den Platzhalter {label}", () => {
  const ohne = Object.keys(sprachen).filter((l) => !String(sprachen[l]["BENEOS.InstallNoNetwork"]).includes("{label}"))
  assert.deepEqual(ohne, [])
})

async function offlineLauf(code) {
  sprache(code)
  meldungen.length = 0
  await new Installer({ packageId: "bm-0815", label: "Forgotten Crypt" }).run()
  assert.equal(meldungen.length, 1, "genau ein Hinweis")
  return meldungen[0]
}

test("Installer ohne Netz, en: der Satz nennt die Karte", async () => {
  const text = await offlineLauf("en")
  assert.equal(text, sprachen.en["BENEOS.InstallNoNetwork"].replace("{label}", "Forgotten Crypt"))
  assert.doesNotMatch(text, /BENEOS\.|\{label\}/)
})

test("Installer ohne Netz, de: der Kunde liest die Uebersetzung mit dem Namen der Karte", async () => {
  const text = await offlineLauf("de")
  assert.equal(text, sprachen.de["BENEOS.InstallNoNetwork"].replace("{label}", "Forgotten Crypt"))
  assert.notEqual(text, sprachen.en["BENEOS.InstallNoNetwork"].replace("{label}", "Forgotten Crypt"))
})

test("Installer ohne Netz, Sprache ohne den Schluessel: Foundry faellt auf den englischen Satz zurueck", async () => {
  sprachen.leer = {}
  try {
    const text = await offlineLauf("leer")
    assert.equal(text, sprachen.en["BENEOS.InstallNoNetwork"].replace("{label}", "Forgotten Crypt"))
  } finally { delete sprachen.leer }
})

test("Installer ohne Netz, Schluessel auch in en nicht da: der Rueckfall im Code nennt die Karte", async () => {
  const enText = sprachen.en["BENEOS.InstallNoNetwork"]
  sprachen.leer = {}
  delete sprachen.en["BENEOS.InstallNoNetwork"]
  try {
    const text = await offlineLauf("leer")
    assert.match(text, /^Beneos: "Forgotten Crypt" cannot be installed/)
  } finally { delete sprachen.leer; sprachen.en["BENEOS.InstallNoNetwork"] = enText }
})
