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

const { welt, zustand, geloescht, weltSzene, enc, still, leeren, sceneSchalter } = await import("./installer-testwelt.mjs")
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

function installiere({ pack = PACK, schonen = true, sceneSlugs = null, releaseDir = R } = {}) {
  const entries = new Map([["data/Scene.json", enc(pack)]])
  for (const id of (sceneSlugs || [])) {
    entries.set(`.scenes/${id}.json`, enc({ scene_id: id, files: [{ path: `data/assets/${id}.webp` }] }))
    entries.set(`data/assets/${id}.webp`, () => new Uint8Array([1, 2, 3]))
  }
  return still(() => BeneosNativeBattlemapInstaller.install({ packageId: "zip_mo095",
    source: { kind: "zip", entries }, record: { releaseDir }, overwrite: true, schonen, sceneSlugs }))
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

test("A: der Deinstaller loescht die eigenen Szenen und laesst die fremde stehen, auch bei vergiftetem Vermerk", async () => {
  welt0()
  zustand.vermerk = { [R]: { releaseDir: R, variant: "", sceneIds: ["f", "a", "c"] } }
  const altDescribe = BeneosNativeBattlemapInstaller.describePack
  const altFetch = globalThis.fetch
  const altUpload = globalThis.FilePicker.upload, altWarn = ui.notifications.warn
  // f benutzt eine Datei, die auch im Release steht; a eine, die nur das Release hat.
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
    const u = await still(() => BeneosNativeUninstaller.uninstall({ releaseDir: R, variant: "", packageId: "zip_mo095" }))
    assert.deepEqual(geloescht.sort(), ["a", "c"])
    assert.ok(welt.get("f"), "f muss stehen bleiben")
    assert.deepEqual(u.result.scenesKeptForeign, [{ id: "f", name: "Kundentaverne" }])
    assert.deepEqual(geleert, ["beneos_assets/cloud/bm_0300/a.webp"], "die Datei von f bleibt, die von a wird geleert")
    assert.ok(warnungen.some(w => /KeptScenes\|Kundentaverne/.test(w)), "der Kunde erfaehrt, welche Szene blieb")
  } finally {
    BeneosNativeBattlemapInstaller.describePack = altDescribe
    globalThis.fetch = altFetch
    globalThis.FilePicker.upload = altUpload
    ui.notifications.warn = altWarn
  }
})
