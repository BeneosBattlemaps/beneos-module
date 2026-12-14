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
    id: "lvl",
    background: { src: "alt/beneos_assets/a.webp" },
    foreground: { src: "alt/beneos_assets/f.webp" },
    async update(d) { levelUpdates.push(d) }
  }
  const levels = new Map([["lvl", firstLevel]])
  Object.defineProperty(levels, "sorted", { value: [firstLevel] })
  const szene = {
    name: "v14",
    levels,
    firstLevel,
    get background() { zaehler.zugriffe++; return { src: firstLevel.background.src } },
    get foreground() { zaehler.zugriffe++; return firstLevel.foreground.src },
    async update(d) { szenenUpdates.push(d) },
    async updateEmbeddedDocuments(typ, daten) { levelUpdates.push({ typ, daten }); return daten.map((d) => ({ id: d._id })) }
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
    assert.deepEqual(levelUpdates, [{ typ: "Level", daten: [{ _id: "lvl", "background.src": "neu/beneos_assets/a.webp", "foreground.src": "neu/beneos_assets/f.webp" }] }])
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
  szene.updateEmbeddedDocuments = async () => { throw new Error("validation") }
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

/*
 * MO-072: Unter v14 hat jede Ebene eigenen Hintergrund und Vordergrund.
 * firstLevel ist nur die zuerst angelegte Ebene. Die Reparatur schreibt alle
 * Ebenen in einem updateEmbeddedDocuments-Aufruf und zaehlt erst danach; die
 * Praefix-Probe liest die Startebene (initialLevel).
 */
/** v14-Szene mit Ebenen in Anlagereihenfolge; levels traegt sorted wie der Kern. */
function ebenenReparaturSzene(ebenen, initial, abgelehnt = []) {
  const zaehler = { zugriffe: 0 }
  const levelUpdates = []
  const eingebettet = []
  const szenenUpdates = []
  const levels = new Map()
  for (const e of ebenen) {
    levels.set(e.id, {
      id: e.id, _id: e.id, name: e.id, sort: e.sort,
      background: { src: e.bg ?? null }, foreground: { src: e.fg ?? null },
      async update(d) { levelUpdates.push({ id: e.id, d }) }
    })
  }
  Object.defineProperty(levels, "sorted", { value: [...levels.values()].sort((a, b) => a.sort - b.sort) })
  const firstLevel = levels.values().next().value
  const szene = {
    name: "ebenen", levels, firstLevel,
    get initialLevel() { return (initial && levels.get(initial)) || firstLevel },
    get background() { zaehler.zugriffe++; return { src: firstLevel.background.src } },
    get foreground() { zaehler.zugriffe++; return firstLevel.foreground.src },
    async update(d) { szenenUpdates.push(d) },
    // Wie der Kern: zurueck kommen nur die Ebenen, deren update angenommen wurde.
    async updateEmbeddedDocuments(typ, daten) {
      eingebettet.push({ typ, daten })
      return daten.filter((d) => !abgelehnt.includes(d._id)).map((d) => ({ id: d._id }))
    }
  }
  return { szene, zaehler, levelUpdates, eingebettet, szenenUpdates }
}

const ZWEI = [
  { id: "erd", sort: 1, bg: "alt/beneos_assets/erd.webp" },
  { id: "kel", sort: 0, bg: "alt/beneos_assets/kel.webp", fg: "alt/beneos_assets/kel_fg.webp" }
]

test("Reparatur: zwei Ebenen werden in einem Aufruf je Ebene geschrieben, auch der Keller", async () => {
  hooksAttrappe()
  globalThis.game = { user: { isGM: true }, actors: [], scenes: [] }
  const { szene, zaehler, levelUpdates, eingebettet, szenenUpdates } = ebenenReparaturSzene(ZWEI)
  try {
    const { applyMappings } = await import(`${PFAD.href}?rep-zwei`)
    const r = await applyMappings(UMZUG, "scene", szene)
    assert.equal(eingebettet.length, 1)
    assert.equal(eingebettet[0].typ, "Level")
    const nachId = Object.fromEntries(eingebettet[0].daten.map((d) => [d._id, d]))
    assert.deepEqual(nachId.erd, { _id: "erd", "background.src": "neu/beneos_assets/erd.webp" })
    assert.deepEqual(nachId.kel, { _id: "kel", "background.src": "neu/beneos_assets/kel.webp", "foreground.src": "neu/beneos_assets/kel_fg.webp" })
    assert.equal(r.updated, 3)
    assert.deepEqual(levelUpdates, [])
    assert.deepEqual(szenenUpdates, [])
    assert.equal(zaehler.zugriffe, 0)
  } finally {
    delete globalThis.game
  }
})

test("Reparatur: wirft das Ebenen-update, zaehlt die Reparatur nichts und meldet den Fehler", async () => {
  hooksAttrappe()
  globalThis.game = { user: { isGM: true }, actors: [], scenes: [] }
  const { szene } = ebenenReparaturSzene(ZWEI)
  szene.updateEmbeddedDocuments = async () => { throw new Error("validation") }
  try {
    const { applyMappings } = await import(`${PFAD.href}?rep-zwei-wirft`)
    const r = await applyMappings(UMZUG, "scene", szene)
    assert.equal(r.updated, 0)
    assert.equal(r.errors.length, 1)
  } finally {
    delete globalThis.game
  }
})

test("Reparatur: lehnt der Kern eine Ebene still ab, zaehlt nur die geschriebene und die andere steht als Fehler da", async () => {
  hooksAttrappe()
  globalThis.game = { user: { isGM: true }, actors: [], scenes: [] }
  const { szene } = ebenenReparaturSzene(ZWEI, undefined, ["kel"])
  try {
    const { applyMappings } = await import(`${PFAD.href}?rep-teil`)
    const r = await applyMappings(UMZUG, "scene", szene)
    assert.equal(r.updated, 1, "nur der Hintergrund des Erdgeschosses wurde geschrieben")
    assert.equal(r.errors.length, 1)
    assert.match(r.errors[0].entity, /Level:kel/)
  } finally {
    delete globalThis.game
  }
})

test("Praefix: v14-Szene liest den Praefix an der Startebene, nicht an firstLevel", async () => {
  hooksAttrappe()
  const { szene, zaehler } = ebenenReparaturSzene([
    { id: "erd", sort: 1, bg: "fremd/bild.webp" },
    { id: "kel", sort: 0, bg: "start/beneos_assets/kel.webp" }
  ], "kel")
  globalThis.game = { actors: [], scenes: [szene] }
  try {
    const { beneosGetAssetPrefix } = await import(`${PFAD.href}?start`)
    assert.equal(beneosGetAssetPrefix(), "start/")
    assert.equal(zaehler.zugriffe, 0)
  } finally {
    delete globalThis.game
  }
})

/*
 * stre-T-850: Die Erkennung des Praefix las nur die Startebene. Gemessen am
 * 05.12.2026 in v14 14.371 (Wegwerf-Ablage, Stand 76b6da4f): Startebene ohne
 * Bild, zweite Ebene mit Beneos-Karte, Ergebnis "", die Reparatur faellt aus.
 * Jede Ebene ist ein Zeugnis dafuer, wo die Assets liegen; die Startebene geht
 * vor, damit Fall B (Startebene != firstLevel) bleibt, wie er ist.
 */
const EBENEN = new URL("./beneos-scene-levels.mjs", import.meta.url)

test("Praefix: Startebene ohne Bild, zweite Ebene mit Karte liefert deren Praefix (stre-T-850)", async () => {
  hooksAttrappe()
  const { szene, zaehler } = ebenenReparaturSzene([
    { id: "haupt", sort: 0, bg: null },
    { id: "zwei", sort: 1, bg: "a2/beneos_assets/beneos_battlemaps/x.webp" }
  ], "haupt")
  globalThis.game = { actors: [], scenes: [szene] }
  try {
    const { beneosGetAssetPrefix } = await import(`${PFAD.href}?t850a`)
    assert.equal(beneosGetAssetPrefix(), "a2/")
    assert.equal(zaehler.zugriffe, 0, "Scene#background darf unter v14 nicht gelesen werden")
  } finally {
    delete globalThis.game
  }
})

test("Praefix: tragen zwei Ebenen ein Praefix, gewinnt die Startebene (stre-T-850)", async () => {
  hooksAttrappe()
  const { szene, zaehler } = ebenenReparaturSzene([
    { id: "erd", sort: 0, bg: "erd/beneos_assets/a.webp" },
    { id: "kel", sort: 1, bg: "kel/beneos_assets/b.webp" }
  ], "kel")
  globalThis.game = { actors: [], scenes: [szene] }
  try {
    const { beneosGetAssetPrefix } = await import(`${PFAD.href}?t850b`)
    assert.equal(beneosGetAssetPrefix(), "kel/")
    assert.equal(zaehler.zugriffe, 0)
  } finally {
    delete globalThis.game
  }
})

test("Ebenen-Helfer: sceneBackgroundSrcs weicht ueber die Faehigkeit, nie ueber Scene#background in v14 (stre-T-850)", async () => {
  const { sceneBackgroundSrcs } = await import(EBENEN.href)
  // v13: keine Ebenen, der Hintergrund liegt auf der Szene.
  assert.deepEqual(sceneBackgroundSrcs({ background: { src: "v13.webp" } }), ["v13.webp"])
  // Nur eine Startebene ohne Sammlung (Form der Attrappe v14Szene).
  const { szene: eine, zaehler: z1 } = v14Szene("eine.webp")
  assert.deepEqual(sceneBackgroundSrcs(eine), ["eine.webp"])
  assert.equal(z1.zugriffe, 0)
  // Mehrere Ebenen: Startebene zuerst, danach nach sort.
  const { szene: viele, zaehler: z2 } = ebenenReparaturSzene([
    { id: "a", sort: 0, bg: "a.webp" },
    { id: "b", sort: 1, bg: null },
    { id: "c", sort: 2, bg: "c.webp" }
  ], "c")
  assert.deepEqual(sceneBackgroundSrcs(viele), ["c.webp", "a.webp", null])
  assert.equal(z2.zugriffe, 0)
  // Ohne Szene: leer, kein Wurf.
  assert.deepEqual(sceneBackgroundSrcs(null), [])
})
