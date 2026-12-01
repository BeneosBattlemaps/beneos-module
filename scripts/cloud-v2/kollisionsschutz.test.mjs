/**
 * kollisionsschutz.test.mjs
 *
 *   node --test scripts/cloud-v2/kollisionsschutz.test.mjs
 *
 * MO-095. Eine fremde Kundenszene `f` traegt zufaellig die Kennung einer
 * Paketszene. Der erste Lauf weist sie als Kollision ab. Bis 14.4.13 stand sie
 * danach trotzdem im Install-Vermerk, und der zweite Lauf nahm den Vermerk als
 * Beleg, dass sie zum Release gehoert: er fuehrte sie zusammen. Der Deinstaller
 * und "Rebuild from scratch" loeschten sie ohne jede Pruefung.
 *
 * Betreiberentscheid 01.12.2026, Variante A (voller Schutz): eine Szene gehoert
 * zum Release nur mit gleichem Namen oder mit dem Merker packEmbedIds desselben
 * Release. Der Vermerk allein belegt nichts mehr.
 *
 * Gefahren wird der echte run() und der echte Deinstaller gegen die Attrappe
 * aus installer-testwelt.mjs. Je Schutzstelle ein Wert, dessen Ergebnis sich
 * aendern muss (die fremde Szene), und einer, dessen Ergebnis gleich bleiben
 * muss (die eigene Szene).
 */
import { test } from "node:test"
import assert from "node:assert/strict"

const { welt, zustand, geloescht, abschluss, weltSzene, enc, still, leeren, sceneSchalter, rueckfrage } = await import("./installer-testwelt.mjs")
const { BeneosNativeBattlemapInstaller } = await import("./beneos-native-installer.mjs")
const { BeneosNativeUninstaller } = await import("./beneos-native-uninstaller.mjs")

const R = "bm_0300"
const MERKER = { releaseDir: R, ids: {}, name: "Camp" }
// f: fremd, anderer Name, kein Merker. a: eigen, gleicher Name. c: eigen,
// vom Kunden umbenannt, mit Merker.
const PACK = [{ _id: "f", name: "Pack Tavern" }, { _id: "a", name: "Alpha" }, { _id: "c", name: "Camp" }]

function welt0({ fThumb = "x.webp" } = {}) {
  leeren()
  welt.set("f", weltSzene("f", "Kundentaverne", null, { thumb: fThumb }))
  welt.set("a", weltSzene("a", "Alpha", null))
  welt.set("c", weltSzene("c", "Unser Lager", MERKER))
}

function installiere({ pack = PACK, schonen = true, sceneSlugs = null, releaseDir = R, mitRueckfrage = false } = {}) {
  const entries = new Map([["data/Scene.json", enc(pack)]])
  for (const id of (sceneSlugs || [])) {
    entries.set(`.scenes/${id}.json`, enc({ scene_id: id, files: [{ path: `data/assets/${id}.webp` }] }))
    entries.set(`data/assets/${id}.webp`, () => new Uint8Array([1, 2, 3]))
  }
  return still(() => BeneosNativeBattlemapInstaller.install({ packageId: "zip_mo095",
    source: { kind: "zip", entries }, record: { releaseDir }, overwrite: true, schonen, sceneSlugs, rueckfrage: mitRueckfrage }))
}

const vermerkIds = () => Object.values(zustand.vermerk).flatMap(e => e?.sceneIds || [])
const kollisionen = (inst) => inst._result.docFailures.filter(f => /pack id collision/.test(f.error)).map(f => f.id)

// ---------------------------------------------------------------- Kern

test("Kern: zwei Laeufe hintereinander, die fremde Szene bleibt unberuehrt, die eigenen werden aktualisiert", async () => {
  welt0()
  const eins = await installiere()
  const aNach1 = welt.get("a").updates.length, cNach1 = welt.get("c").updates.length
  assert.deepEqual(kollisionen(eins), ["f"])
  const zwei = await installiere()
  const f = welt.get("f")
  assert.equal(f.updates.length, 0, "f darf in keinem Lauf ein Update bekommen")
  assert.equal(f.name, "Kundentaverne")
  assert.equal(f.getFlag("beneos-module", "packEmbedIds"), undefined, "f darf keinen Merker bekommen")
  assert.deepEqual(kollisionen(zwei), ["f"], "auch der zweite Lauf meldet die Kollision")
  // Gegenwert: die eigenen Szenen bekommen in beiden Laeufen ihr Update.
  assert.ok(aNach1 > 0 && welt.get("a").updates.length > aNach1)
  assert.ok(cNach1 > 0 && welt.get("c").updates.length > cNach1)
})

test("Kern: nach dem Lauf steht die eigene Szene im Vermerk, die abgewiesene nicht", async () => {
  welt0()
  await installiere()
  assert.deepEqual(vermerkIds().sort(), ["a", "c"])
})

test("Kern: werden alle Szenen abgewiesen, entsteht kein Vermerk", async () => {
  leeren()
  welt.set("f", weltSzene("f", "Kundentaverne", null))
  await installiere({ pack: [{ _id: "f", name: "Pack Tavern" }] })
  assert.deepEqual(zustand.vermerk, {})
})

test("Kern: ein Lauf fuer die abgewiesene Szene oeffnet sie nicht", async () => {
  welt0()
  const inst = await installiere({ sceneSlugs: ["f"] })
  assert.ok(inst._sceneScope?.primarySceneId === "f", "der Lauf muss wirklich auf f zielen")
  assert.notEqual(zustand.offen, "f")
})

test("Kern, Gegenwert: ein Lauf fuer eine eigene Szene oeffnet sie", async () => {
  welt0()
  await installiere({ sceneSlugs: ["a"] })
  assert.equal(zustand.offen, "a")
})

test("Kern: ueber das ganze Release treffen weder Open noch Vorschaubild die fremde Szene", async () => {
  welt0({ fThumb: null })
  await installiere()
  assert.equal(zustand.offen, "a", "f steht im Paket vorn, Open nimmt die erste eigene")
  assert.equal(welt.get("f").thumbs, 0)
  assert.equal(welt.get("f").updates.length, 0)
  assert.ok(welt.get("a").thumbs > 0, "Gegenwert: die eigene Szene bekommt ihr Vorschaubild")
})

test("Kern: der Einzel-Rueckfall im Neubau setzt den Merker wie der Stapelweg", async () => {
  leeren()
  sceneSchalter.stapelWirft = true
  await installiere({ pack: [{ _id: "a", name: "Alpha" }, { _id: "b", name: "Beta" }], schonen: false })
  for (const id of ["a", "b"]) {
    assert.ok(welt.get(id), `${id} muss angelegt sein`)
    assert.equal(welt.get(id).getFlag("beneos-module", "packEmbedIds")?.releaseDir, R, `${id} braucht den Merker`)
  }
})

// ---------------------------------------------------------------- Variante A

test("A: ein schon vergifteter Vermerk macht die fremde Szene nicht zur eigenen", async () => {
  welt0()
  zustand.vermerk = { [R]: { releaseDir: R, variant: "", sceneIds: ["f", "a", "c"] } }
  const inst = await installiere()
  assert.equal(welt.get("f").updates.length, 0)
  assert.deepEqual(kollisionen(inst), ["f"])
  assert.deepEqual(vermerkIds().sort(), ["a", "c"], "der Lauf heilt den Vermerk")
})

test("A: auch wenn der Lauf alles abweist, verlaesst die fremde Szene den Vermerk, in jeder Variante", async () => {
  leeren()
  welt.set("f", weltSzene("f", "Kundentaverne", null))
  zustand.vermerk = {
    [`${R}_4K`]: { releaseDir: R, variant: "4K", sceneIds: ["f", "a"] },
    [`${R}_HD`]: { releaseDir: R, variant: "HD", sceneIds: ["f"] },
    bm_0042b: { releaseDir: "bm_0042b", variant: "", sceneIds: ["f"] },
  }
  await installiere({ pack: [{ _id: "f", name: "Pack Tavern" }] })
  assert.deepEqual(zustand.vermerk[`${R}_4K`].sceneIds, ["a"])
  assert.equal(zustand.vermerk[`${R}_HD`], undefined, "eine Zeile ohne Szenen faellt weg")
  assert.deepEqual(zustand.vermerk.bm_0042b.sceneIds, ["f"], "Gegenwert: ein anderes Release bleibt, wie es ist")
})

test("A: die Heilung trifft den Vermerk auch unter dem alten Namen des Release (Alias)", async () => {
  leeren()
  welt.set("f", weltSzene("f", "Kundentaverne", null))
  zustand.vermerk = { bm_0057b_4K: { releaseDir: "bm_0057b", variant: "4K", sceneIds: ["f", "a"] } }
  await installiere({ pack: [{ _id: "f", name: "Pack Tavern" }], releaseDir: "bm_9108" })
  assert.deepEqual(zustand.vermerk.bm_0057b_4K.sceneIds, ["a"])
})

// Grenze, festgehalten statt verschwiegen: eine fremde Szene, die eine Version
// bis 14.4.13 schon zusammengefuehrt hat, traegt den Merker dieses Release.
// Sie ist von einer eigenen, vom Kunden umbenannten Szene nicht zu
// unterscheiden und gilt weiter als unsere.
test("A, Grenze: eine frueher schon zusammengefuehrte fremde Szene mit Merker gilt als unsere", async () => {
  welt0()
  welt.set("f", weltSzene("f", "Kundentaverne", { releaseDir: R, ids: {} }))
  const inst = await installiere()
  assert.deepEqual(kollisionen(inst), [])
  assert.ok(welt.get("f").updates.length > 0)
})

test("A: Rebuild from scratch laesst die fremde Szene stehen und meldet sie, die eigenen werden neu gebaut", async () => {
  welt0()
  const inst = await installiere({ schonen: false })
  assert.deepEqual(geloescht.sort(), ["a", "c"])
  assert.equal(welt.get("f").name, "Kundentaverne")
  assert.equal(welt.get("f").getFlag("beneos-module", "packEmbedIds"), undefined)
  assert.deepEqual(kollisionen(inst), ["f"])
  assert.equal(welt.get("a").getFlag("beneos-module", "packEmbedIds")?.releaseDir, R)
  assert.deepEqual(vermerkIds().sort(), ["a", "c"])
})

/** Deinstalliert R gegen PACK. f benutzt eine Datei, die auch im Release steht; a eine, die nur das Release hat. */
async function deinstalliere({ mitRueckfrage = false } = {}) {
  const altDescribe = BeneosNativeBattlemapInstaller.describePack
  const altFetch = globalThis.fetch
  const altUpload = globalThis.FilePicker.upload, altWarn = ui.notifications.warn
  welt.get("f").background = { src: "beneos_assets/cloud/bm_0300/f.webp" }
  const geleert = [], warnungen = []
  BeneosNativeBattlemapInstaller.describePack = async () => ({ jsons: { "data/Scene.json": "mem://Scene.json" },
    assets: [{ target: "beneos_assets/cloud/bm_0300/f.webp" }, { target: "beneos_assets/cloud/bm_0300/a.webp" }] })
  globalThis.fetch = async (url, o) => (o?.method === "HEAD"
    ? { ok: true, headers: { get: (h) => (h === "content-length" ? "1000" : "image/webp") } }
    : { ok: true, text: async () => JSON.stringify(PACK) })
  globalThis.FilePicker.upload = async (_s, dir, file) => { geleert.push(`${dir}/${file.name}`); return { path: `${dir}/${file.name}` } }
  ui.notifications.warn = (m) => warnungen.push(m)
  try {
    const u = await still(() => BeneosNativeUninstaller.uninstall({ releaseDir: R, variant: "", packageId: "zip_mo095", rueckfrage: mitRueckfrage }))
    return { u, geleert, warnungen }
  } finally {
    BeneosNativeBattlemapInstaller.describePack = altDescribe
    globalThis.fetch = altFetch
    globalThis.FilePicker.upload = altUpload
    ui.notifications.warn = altWarn
  }
}

test("A: der Deinstaller loescht die eigenen Szenen und laesst die fremde stehen, auch bei vergiftetem Vermerk", async () => {
  welt0()
  zustand.vermerk = { [R]: { releaseDir: R, variant: "", sceneIds: ["f", "a", "c"] } }
  const { u, geleert, warnungen } = await deinstalliere()
  assert.deepEqual(geloescht.sort(), ["a", "c"])
  assert.ok(welt.get("f"), "f muss stehen bleiben")
  assert.deepEqual(u.result.scenesKeptForeign, [{ id: "f", name: "Kundentaverne" }])
  assert.deepEqual(geleert, ["beneos_assets/cloud/bm_0300/a.webp"], "die Datei von f bleibt, die von a wird geleert")
  assert.ok(warnungen.some(w => /KeptScenes\|Kundentaverne/.test(w)), "der Kunde erfaehrt, welche Szene blieb")
  assert.equal(rueckfrage.fragen.length, 0, "ohne Rueckfrage-Option wird nie gefragt")
})

// ---------------------------------------------------------------- Rueckfrage
// Betreiberentscheid 01.12.2026: fremd eingestufte Szenen duerfen ueberschrieben
// oder geloescht werden, wenn der Kunde es in EINER Meldung mit Ja bestaetigt.
// Gefragt wird vor dem Schreiben; ohne Oberflaeche nie.

test("Rueckfrage: Ja ueberschreibt die fremde Szene und setzt den Merker", async () => {
  welt0()
  rueckfrage.antwort = true
  const inst = await installiere({ mitRueckfrage: true })
  assert.equal(rueckfrage.fragen.length, 1)
  assert.match(rueckfrage.fragen[0].o.content, /Kundentaverne/)
  assert.ok(welt.get("f").updates.length > 0)
  assert.equal(welt.get("f").getFlag("beneos-module", "packEmbedIds")?.releaseDir, R)
  assert.deepEqual(kollisionen(inst), [])
  assert.deepEqual(vermerkIds().sort(), ["a", "c", "f"])
  // B2 (Live-Probe 01.12.2026): Overwrite heisst Beneos-Fassung, also auch der Paketname.
  assert.equal(welt.get("f").name, "Pack Tavern")
  // Gegenwert: die eigene, vom Kunden umbenannte Szene ohne Kollision behaelt ihren Namen.
  assert.equal(welt.get("c").name, "Unser Lager")
})

test("Rueckfrage, Gegenwert: Nein laesst die fremde Szene unberuehrt", async () => {
  welt0()
  rueckfrage.antwort = false
  const inst = await installiere({ mitRueckfrage: true })
  assert.equal(rueckfrage.fragen.length, 1)
  assert.equal(welt.get("f").updates.length, 0)
  // B1 (Live-Probe 01.12.2026): die Entscheidung des Kunden ist kein Fehler.
  assert.deepEqual(kollisionen(inst), [])
  assert.deepEqual(inst._result.keptScenes, [{ id: "f", name: "Kundentaverne" }])
  assert.equal(abschluss.length, 1)
  assert.equal(abschluss[0][0], "markCompleted", "kein Fehlerstatus, kein Bericht")
  assert.match(abschluss[0][1].zusatz, /BENEOS\.Cloud\.Install\.KeptOwnScenes\|Kundentaverne/)
  assert.deepEqual(vermerkIds().sort(), ["a", "c"], "die behaltene Szene kommt nicht in den Vermerk")
})

test("Rueckfrage, B1 Gegenwert: ohne Rueckfrage bleibt die Kollision ein Fehler mit Bericht", async () => {
  welt0()
  const inst = await installiere()
  assert.deepEqual(kollisionen(inst), ["f"])
  assert.deepEqual(inst._result.keptScenes, [])
  assert.equal(abschluss[0][0], "issues")
})

test("Rueckfrage, B1 Gegenwert: ein echter Fehler zeigt nach Nein weiter den Fehlerstatus", async () => {
  welt0()
  welt.get("a").update = async () => { throw new Error("gestellter Fehler") }
  rueckfrage.antwort = false
  const inst = await installiere({ mitRueckfrage: true })
  assert.ok(inst._result.docFailures.some(f => f.id === "a" && /gestellter Fehler/.test(f.error)))
  assert.deepEqual(kollisionen(inst), [])
  assert.equal(abschluss[0][0], "issues")
})

test("Rueckfrage, B1: Neubau mit Nein meldet die Szene als behalten, nicht als Fehler", async () => {
  welt0()
  rueckfrage.antwort = false
  const inst = await installiere({ schonen: false, mitRueckfrage: true })
  assert.deepEqual(kollisionen(inst), [])
  assert.deepEqual(inst._result.keptScenes, [{ id: "f", name: "Kundentaverne" }])
  assert.equal(abschluss[0][0], "markCompleted")
})

test("Rueckfrage: Dialog geschlossen zaehlt als Nein", async () => {
  welt0()
  rueckfrage.antwort = null
  await installiere({ mitRueckfrage: true })
  assert.equal(welt.get("f").updates.length, 0)
})

test("Rueckfrage: ohne Oberflaeche wird nie gefragt und nie ueberschrieben", async () => {
  welt0()
  rueckfrage.antwort = true
  await installiere()
  assert.equal(rueckfrage.fragen.length, 0)
  assert.equal(welt.get("f").updates.length, 0)
})

test("Rueckfrage: gefragt wird vor dem Schreiben, mehrere fremde Szenen in EINER Frage, mit Ja-Knopf als Gefahr und Nein als Vorgabe", async () => {
  welt0()
  welt.set("g", weltSzene("g", "Kundenkeller", null))
  rueckfrage.antwort = false
  await installiere({ pack: [...PACK, { _id: "g", name: "Pack Cellar" }], mitRueckfrage: true })
  assert.equal(rueckfrage.fragen.length, 1)
  const f = rueckfrage.fragen[0]
  assert.equal(f.updates, 0, "im Augenblick der Frage hat keine Szene ein Update")
  assert.equal(f.geloescht, 0)
  assert.match(f.o.content, /Kundentaverne/)
  assert.match(f.o.content, /Kundenkeller/)
  assert.equal(f.o.yes.default, false)
  assert.equal(f.o.no.default, true)
  assert.ok(f.o.classes?.includes("bc-collision-confirm"))
})

test("Rueckfrage: ohne fremde Szene wird nicht gefragt", async () => {
  leeren()
  welt.set("a", weltSzene("a", "Alpha", null))
  await installiere({ pack: [{ _id: "a", name: "Alpha" }], mitRueckfrage: true })
  assert.equal(rueckfrage.fragen.length, 0)
})

test("Rueckfrage: Neubau mit Ja baut die fremde Szene neu, mit Nein bleibt sie", async () => {
  welt0()
  rueckfrage.antwort = true
  await installiere({ schonen: false, mitRueckfrage: true })
  assert.deepEqual(geloescht.sort(), ["a", "c", "f"])
  assert.equal(welt.get("f").name, "Pack Tavern")
  welt0()
  rueckfrage.antwort = false
  await installiere({ schonen: false, mitRueckfrage: true })
  assert.deepEqual(geloescht.sort(), ["a", "c"])
  assert.equal(welt.get("f").name, "Kundentaverne")
})

test("Rueckfrage: Deinstaller loescht bei Ja auch die fremde Szene, bei Nein bleibt sie", async () => {
  welt0()
  rueckfrage.antwort = true
  const ja = await deinstalliere({ mitRueckfrage: true })
  assert.equal(rueckfrage.fragen.length, 1)
  assert.match(rueckfrage.fragen[0].o.content, /Kundentaverne/)
  assert.equal(rueckfrage.fragen[0].geloescht, 0, "gefragt wird vor dem Loeschen")
  assert.deepEqual(geloescht.sort(), ["a", "c", "f"])
  assert.deepEqual(ja.u.result.scenesKeptForeign, [])
  assert.equal(ja.geleert.length, 2, "ihre Datei wird mit geleert")
  welt0()
  rueckfrage.antwort = false
  const nein = await deinstalliere({ mitRueckfrage: true })
  assert.deepEqual(geloescht.sort(), ["a", "c"])
  assert.deepEqual(nein.u.result.scenesKeptForeign, [{ id: "f", name: "Kundentaverne" }])
})
