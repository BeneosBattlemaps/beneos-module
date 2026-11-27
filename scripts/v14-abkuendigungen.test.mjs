/**
 * v14-abkuendigungen.test.mjs
 *
 *   node --test scripts/v14-abkuendigungen.test.mjs
 *
 * Prueft zwei Stellen, die auf Foundry-Abkuendigungen liefen (MO-070).
 *
 * WARUM
 *
 * 1. beneos-tree-performance.js suchte den Prototyp mit initializeTree auch
 *    ueber globalThis.Scenes. Das Seed-Array wird sofort gebaut, der globale
 *    Getter lief also bei jedem Start. In v13 und v14 ist dieser Getter ein
 *    Rueckwaertsverweis, der logCompatibilityWarning ruft (v13
 *    client/client.mjs, addBackwardsCompatibilityReferences). Mindestfassung
 *    ist v13, und dort gibt es foundry.documents.collections.Scenes immer.
 *
 * 2. beneos-asset-path-repair.js las fuer den Asset-Praefix scene.background.
 *    In v14 ist Scene#background ein abgekuendigter Getter (since 14, until 16),
 *    der nur die Werte von firstLevel liefert. v13 kennt keine Levels. Die
 *    Weiche liest in v14 firstLevel.background.src und in v13 weiter
 *    scene.background.src.
 *
 * Die Getter unten zaehlen Zugriffe so, wie Foundry beim Zugriff warnt. Jeder
 * Fall laedt das Modul mit eigenem Suchanteil neu, weil beide Module Zustand
 * auf Modulebene halten (Patch-Marke, Praefix-Cache).
 */
import { test } from "node:test"
import assert from "node:assert/strict"

const BAUM = new URL("./beneos-tree-performance.js", import.meta.url)
const PFAD = new URL("./beneos-asset-path-repair.js", import.meta.url)

function hooksAttrappe() {
  globalThis.Hooks = { once() {}, on() {} }
}

/** Eine Klasse in der Form, die install() erwartet: initializeTree und ein tree-Getter. */
function sammlungsKlasse() {
  const kernBaum = function () {}
  class Sammlung {
    get tree() { return null }
  }
  Sammlung.prototype.initializeTree = kernBaum
  return { Sammlung, kernBaum }
}

/** Setzt globalThis.Scenes als Getter, der jeden Zugriff zaehlt. */
function globalerScenesZaehler(wert) {
  const zaehler = { zugriffe: 0 }
  Object.defineProperty(globalThis, "Scenes", {
    configurable: true,
    get() { zaehler.zugriffe++; return wert }
  })
  return zaehler
}

test("Baum: der Namensraum-Prototyp wird gepatcht, globalThis.Scenes wird nie gelesen", async () => {
  hooksAttrappe()
  const { Sammlung, kernBaum } = sammlungsKlasse()
  globalThis.foundry = { documents: { collections: { Scenes: Sammlung, Journal: Sammlung } } }
  const zaehler = globalerScenesZaehler(Sammlung)
  try {
    await import(`${BAUM.href}?namensraum`)
    assert.notEqual(Sammlung.prototype.initializeTree, kernBaum, "Prototyp aus dem Namensraum muss gepatcht sein")
    assert.equal(zaehler.zugriffe, 0, "globalThis.Scenes darf nicht gelesen werden")
  } finally {
    delete globalThis.Scenes
    delete globalThis.foundry
  }
})

/** Szene in v14-Form: firstLevel traegt den Hintergrund, Scene#background zaehlt wie der Kern-Getter. */
function v14Szene(src) {
  const zaehler = { zugriffe: 0 }
  const firstLevel = { background: { src } }
  const szene = {
    firstLevel,
    get background() { zaehler.zugriffe++; return { src: firstLevel.background.src } }
  }
  return { szene, zaehler }
}

test("Praefix: v14-Szene liefert den Praefix aus firstLevel, ohne Scene#background zu lesen", async () => {
  hooksAttrappe()
  const { szene, zaehler } = v14Szene("v14/beneos_assets/a.webp")
  globalThis.game = { actors: [], scenes: [szene] }
  try {
    const { beneosGetAssetPrefix } = await import(`${PFAD.href}?v14`)
    assert.equal(beneosGetAssetPrefix(), "v14/")
    assert.equal(zaehler.zugriffe, 0, "Scene#background darf unter v14 nicht gelesen werden")
  } finally {
    delete globalThis.game
  }
})

test("Praefix: v13-Szene ohne firstLevel liefert den Praefix weiter aus scene.background", async () => {
  hooksAttrappe()
  globalThis.game = { actors: [], scenes: [{ background: { src: "v13/beneos_assets/b.webp" } }] }
  try {
    const { beneosGetAssetPrefix } = await import(`${PFAD.href}?v13`)
    assert.equal(beneosGetAssetPrefix(), "v13/")
  } finally {
    delete globalThis.game
  }
})

/*
 * MO-071: Die Pfadreparatur schrieb unter v14 background.src, foreground und
 * firstLevel.background.src auf die Szene. Keines davon ist in v14 ein Feld
 * der Szene (v14 common/documents/scene.mjs defineSchema; die Felder liegen
 * auf dem Level, level.mjs background und foreground), die Werte fielen also
 * weg. Geschrieben wird jetzt am Level, gelesen ohne die abgekuendigten Getter.
 */
const UMZUG = [{ brokenPrefix: "alt/", actualPrefix: "neu/" }]

/** v14-Szene: Level mit Hintergrund und Vordergrund, abgekuendigte Getter zaehlen, update wird mitgeschrieben. */
function v14ReparaturSzene() {
  const zaehler = { zugriffe: 0 }
  const levelUpdates = []
  const szenenUpdates = []
  const firstLevel = {
    background: { src: "alt/beneos_assets/a.webp" },
    foreground: { src: "alt/beneos_assets/f.webp" },
    async update(d) { levelUpdates.push(d) }
  }
  const szene = {
    name: "v14",
    firstLevel,
    get background() { zaehler.zugriffe++; return { src: firstLevel.background.src } },
    get foreground() { zaehler.zugriffe++; return firstLevel.foreground.src },
    async update(d) { szenenUpdates.push(d) }
  }
  return { szene, zaehler, levelUpdates, szenenUpdates }
}

test("Reparatur: v14-Szene schreibt Hintergrund und Vordergrund am Level, ohne die Getter der Szene", async () => {
  hooksAttrappe()
  globalThis.game = { user: { isGM: true }, actors: [], scenes: [] }
  const { szene, zaehler, levelUpdates, szenenUpdates } = v14ReparaturSzene()
  try {
    const { applyMappings } = await import(`${PFAD.href}?rep-v14`)
    const r = await applyMappings(UMZUG, "scene", szene)
    assert.deepEqual(levelUpdates, [{ "background.src": "neu/beneos_assets/a.webp", "foreground.src": "neu/beneos_assets/f.webp" }])
    assert.deepEqual(szenenUpdates, [], "die Szene darf unter v14 kein update fuer Hintergrund oder Vordergrund bekommen")
    assert.equal(r.updated, 2)
    assert.equal(zaehler.zugriffe, 0, "Scene#background und Scene#foreground duerfen unter v14 nicht gelesen werden")
  } finally {
    delete globalThis.game
  }
})

test("Reparatur: wirft das Level-update, zaehlt die Reparatur nichts und meldet den Fehler", async () => {
  hooksAttrappe()
  globalThis.game = { user: { isGM: true }, actors: [], scenes: [] }
  const { szene } = v14ReparaturSzene()
  szene.firstLevel.update = async () => { throw new Error("validation") }
  try {
    const { applyMappings } = await import(`${PFAD.href}?rep-wirft`)
    const r = await applyMappings(UMZUG, "scene", szene)
    assert.equal(r.updated, 0, "nicht geschriebene Felder duerfen nicht als repariert zaehlen")
    assert.equal(r.errors.length, 1)
  } finally {
    delete globalThis.game
  }
})

test("Reparatur: v13-Szene ohne firstLevel schreibt weiter background.src und foreground auf die Szene", async () => {
  hooksAttrappe()
  globalThis.game = { user: { isGM: true }, actors: [], scenes: [] }
  const szenenUpdates = []
  const szene = {
    name: "v13",
    background: { src: "alt/beneos_assets/a.webp" },
    foreground: "alt/beneos_assets/f.webp",
    async update(d) { szenenUpdates.push(d) }
  }
  try {
    const { applyMappings } = await import(`${PFAD.href}?rep-v13`)
    const r = await applyMappings(UMZUG, "scene", szene)
    assert.deepEqual(szenenUpdates, [{ "background.src": "neu/beneos_assets/a.webp", "foreground": "neu/beneos_assets/f.webp" }])
    assert.equal(r.updated, 2)
  } finally {
    delete globalThis.game
  }
})
