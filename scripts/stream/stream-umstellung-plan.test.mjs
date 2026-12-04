/**
 * Pruefsatz fuer stream-umstellung-plan.mjs, stre-T-064: aus der Welt die
 * Einheiten bauen, die der Kern umstellt.
 *
 * Alles, was Foundry oder das Netz braucht, kommt als Dienst herein und ist
 * hier eine Attrappe. Ohne Netz, ohne Foundry.
 *
 *   node scripts/stream/stream-umstellung-plan.test.mjs
 */

import { buildStreamPack } from "./stream-install.mjs"
const { planeKreaturen, planeKarten } = await import("./stream-umstellung-plan.mjs")

let gruen = 0
let rot = 0
function gleich(name, ist, soll) {
  if (JSON.stringify(ist) === JSON.stringify(soll)) { gruen++; console.log("  ok   " + name) }
  else { rot++; console.log("  ROT  " + name + "\n       soll " + JSON.stringify(soll) + "\n       ist  " + JSON.stringify(ist)) }
}

const KEY = "PlanSchluesselNurFuerDiesenSatz01"
const adresse = (k, f) => `https://gate.beneos.stream/c/${KEY}/beneos_ct_${k}/${f}`

// Eine Welt mit Streamschluessel: erst damit unterscheidet sich die geschriebene
// schluesselfreie Form von der Toradresse, die geprobt wird.
const { SETTING } = await import("./stream-settings.mjs")
globalThis.game = { settings: { get(_m, name) {
  if (name === SETTING.key) return KEY
  if (name === SETTING.base) return "https://gate.beneos.stream"
  throw new Error(`Attrappe: Einstellung ${name} nicht gesetzt`)
} } }
const lokal = (k, f) => `beneos_assets/cloud/tokens/${k}/${f}`

class Dok {
  constructor(data, { pack = null, embedded = {} } = {}) { this.data = data; this.pack = pack; this.meta = { metadata: { embedded } } }
  get id() { return this.data._id }
  toObject() { return structuredClone(this.data) }
}
// Foundry liest das Metadatum vom Konstruktor; die Attrappe reicht es durch.
Object.defineProperty(Dok.prototype, "constructor", { get() { return this.meta } })

// ======================================================= Kreaturen
console.log("Kreaturen")
{
  // Wolf: zwei Varianten. Variante 1 im Draufsicht-Stil installiert, darum
  // traegt das Register token == topDown, und der -token-Name steht nur in
  // der Posenliste. Variante 2 ohne Draufsicht.
  const register = {
    "w-1": { tokenKey: "wolf", token: lokal("wolf", "wolf-1-top.webp"), topDown: lokal("wolf", "wolf-1-top.webp"), avatar: lokal("wolf", "wolf-1-avatar.webp") },
    "w-2": { tokenKey: "wolf", token: lokal("wolf", "wolf-2-token.webp"), topDown: null },
    "b-1": { tokenKey: "baer", token: lokal("baer", "../boese-1-token.webp"), topDown: null },
    "f-1": { tokenKey: "fuchs", token: lokal("fuchs", "fuchs-1-token.webp"), topDown: null },
    "x-1": { tokenKey: "gestreamt", token: adresse("gestreamt", "gestreamt-1-token.webp"), topDown: null },
  }
  const sha = (c) => c.repeat(64)
  const listen = {
    beneos_ct_wolf: { tokenbilder: {
      1: { tokenized: { pfad: "wolf-1-token.webp", sha256: sha("a") }, topdown: { pfad: "wolf-1-top.webp", sha256: sha("b") } },
      2: { tokenized: { pfad: "wolf-2-token.webp", sha256: sha("c") } },
    } },
    beneos_ct_fuchs: null,
  }
  // Nachbau der Abfrage aus stream-posen.mjs, nach Variante und Stil des Namens.
  const tokenbildImSpiegel = (liste, pfad) => {
    const m = /-(\d+)-(token|top)\.webp$/.exec(pfad)
    const e = liste?.tokenbilder?.[m?.[1]]?.[m?.[2] === "top" ? "topdown" : "tokenized"]
    if (!liste) return { zustand: null, pfad: null, sha256: null }
    return e ? { zustand: true, pfad: e.pfad, sha256: e.sha256 } : { zustand: false, pfad: null, sha256: null }
  }
  const packActor = new Dok({ _id: "p", flags: { world: { beneos: { tokenKey: "wolf" } } }, prototypeToken: { texture: { src: lokal("wolf", "wolf-2-token.webp") } } }, { pack: "world.beneos_module_actors" })
  const fremdPack = new Dok({ _id: "q", flags: { world: { beneos: { tokenKey: "baer" } } } }, { pack: "world.beneos_module_actors" })
  const weltActor = new Dok({ _id: "w" })
  const szene = new Dok({ _id: "s", tokens: [] }, { embedded: { Token: "tokens" } })
  const abgefragt = []
  const r = await planeKreaturen({
    register, packActors: [packActor, fremdPack], weltActors: [weltActor], szenen: [szene],
    posenliste: async (rel) => { abgefragt.push(rel); return listen[rel] ?? null },
    tokenbildImSpiegel, adresse,
  })
  const wolf = r.einheiten.find((e) => e.id === "kreatur:wolf")
  gleich("Wolf: beide Ansichten von Variante 1 und Variante 2 in der Map",
    [...wolf.map.keys()].sort(),
    [lokal("wolf", "wolf-1-token.webp"), lokal("wolf", "wolf-1-top.webp"), lokal("wolf", "wolf-2-token.webp")])
  gleich("Wolf: Ziel ist die Toradresse wie beim Installer", wolf.map.get(lokal("wolf", "wolf-1-token.webp")), adresse("wolf", "wolf-1-token.webp"))
  gleich("Wolf: Proben mit sha256 aus der Posenliste", wolf.proben.map((p) => p.sha256).sort(), [sha("a"), sha("b"), sha("c")])
  gleich("Wolf: fullIds beider Varianten", wolf.fullIds.sort(), ["w-1", "w-2"])
  gleich("Wolf: Kompendiumsactor des Wolfs dabei, fremder nicht", wolf.dokumente.filter((d) => d.pack).map((d) => d.id), ["p"])
  // stre-T-695 (W1): bis T-064 bekam jede Einheit ALLE Weltactors und Szenen,
  // auch diese beiden ohne Pfad. Seit T-695 nur Dokumente mit einem Pfad der
  // Kreatur; die Probe dazu steht unten unter "Nur betroffene Dokumente".
  gleich("Wolf: Weltactor und Szene ohne Wolfspfad nicht dabei", wolf.dokumente.filter((d) => !d.pack).map((d) => d.id), [])
  gleich("Avatar nie in der Map", [...wolf.map.keys()].some((k) => k.includes("avatar")), false)
  gleich("Baer mit untauglichem Namen: keine Einheit", r.einheiten.some((e) => e.id === "kreatur:baer"), false)
  gleich("Baer gezaehlt", r.lokal.untauglich, 1)
  const fuchs = r.einheiten.find((e) => e.id === "kreatur:fuchs")
  gleich("Fuchs ohne Posenliste: Name aus dem Register, Probe ohne sha256", [fuchs.map.size, fuchs.proben[0].sha256 ?? null], [1, null])
  gleich("schon gestreamte Kreatur: keine Einheit", r.einheiten.some((e) => e.id === "kreatur:gestreamt"), false)
  gleich("Posenliste je Kreatur einmal", abgefragt.sort(), ["beneos_ct_fuchs", "beneos_ct_wolf"])
}
{
  // Die Liste sagt: diese Datei gibt es am Tor nicht. Dann bleibt die Kreatur lokal.
  const r = await planeKreaturen({
    register: { "z-1": { tokenKey: "zombie", token: lokal("zombie", "zombie-1-token.webp") } },
    packActors: [], weltActors: [], szenen: [],
    posenliste: async () => ({ tokenbilder: {} }),
    tokenbildImSpiegel: () => ({ zustand: false, pfad: null, sha256: null }),
    adresse,
  })
  gleich("Datei laut Liste nicht am Tor: keine Einheit", r.einheiten.length, 0)
  gleich("als nicht am Tor gezaehlt", r.lokal.nichtAmTor, 1)
}

// ======================================================= Nur betroffene Dokumente (W1)
console.log("Nur betroffene Dokumente je Einheit (stre-T-695, W1)")
const ohneListe = { posenliste: async () => null, tokenbildImSpiegel: () => ({ zustand: null, pfad: null, sha256: null }), adresse }
{
  const register = {
    "a-1": { tokenKey: "adler", token: lokal("adler", "adler-1-token.webp"), topDown: null },
    "e-1": { tokenKey: "eule", token: lokal("eule", "eule-1-token.webp"), topDown: null },
  }
  const adlerActor = new Dok({ _id: "wa", prototypeToken: { texture: { src: lokal("adler", "adler-1-token.webp") } } })
  const eulenActor = new Dok({ _id: "we", prototypeToken: { texture: { src: lokal("eule", "eule-1-token.webp") } } })
  const leer = new Dok({ _id: "w0" })
  // Schraegstrich vorn und kodiert: dieselbe Normalisierung wie im Kern.
  const schraeg = new Dok({ _id: "ss", tokens: [{ _id: "t", texture: { src: "/" + lokal("adler", "adler-1-token.webp") } }] }, { embedded: { Token: "tokens" } })
  const kodiert = new Dok({ _id: "sk", tokens: [{ _id: "t", texture: { src: lokal("adler", "adler-1-token.webp").replace("cloud", "cl%6Fud") } }] }, { embedded: { Token: "tokens" } })
  const beide = new Dok({ _id: "sb", tokens: [
    { _id: "t1", texture: { src: lokal("adler", "adler-1-token.webp") } },
    { _id: "t2", texture: { src: lokal("eule", "eule-1-token.webp") } },
  ] }, { embedded: { Token: "tokens" } })
  const leereSzene = new Dok({ _id: "s0", tokens: [] }, { embedded: { Token: "tokens" } })
  const r = await planeKreaturen({ register, packActors: [], weltActors: [adlerActor, eulenActor, leer], szenen: [schraeg, kodiert, beide, leereSzene], ...ohneListe })
  const ids = (k) => r.einheiten.find((e) => e.id === `kreatur:${k}`).dokumente.map((d) => d.id)
  gleich("Adler: nur Dokumente mit Adlerpfad, auch mit Schraegstrich und kodiert", ids("adler"), ["wa", "ss", "sk", "sb"])
  gleich("Eule: nur Dokumente mit Eulenpfad", ids("eule"), ["we", "sb"])
}
{
  // Mengenprobe: eine grosse Welt. Gezaehlt wird, nicht gemessen, damit die
  // Probe auf jeder Maschine gleich ausfaellt.
  const K = 200, SZ = 100, WA = 300
  const key = (i) => `m${i}`
  let toObj = 0
  class ZDok extends Dok { toObject() { toObj++; return super.toObject() } }
  const register = {}
  for (let i = 0; i < K; i++) register[`f${i}`] = { tokenKey: key(i), token: lokal(key(i), `${key(i)}-1-token.webp`), topDown: null }
  const packActors = Array.from({ length: K }, (_, i) => new ZDok({ _id: `p${i}`, flags: { world: { beneos: { tokenKey: key(i) } } }, prototypeToken: { texture: { src: lokal(key(i), `${key(i)}-1-token.webp`) } } }, { pack: "world.beneos_module_actors" }))
  const weltActors = Array.from({ length: WA }, (_, i) => new ZDok({ _id: `w${i}`, prototypeToken: { texture: { src: lokal(key(i % K), `${key(i % K)}-1-token.webp`) } } }))
  const szenen = Array.from({ length: SZ }, (_, s) => new ZDok({ _id: `s${s}`,
    walls: Array.from({ length: 50 }, (_, w) => ({ _id: `w${w}`, c: [w, w, w, w] })),
    tokens: [{ _id: "t", texture: { src: lokal(key(s), `${key(s)}-1-token.webp`) } }],
  }, { embedded: { Token: "tokens", Wall: "walls" } }))
  const r = await planeKreaturen({ register, packActors, weltActors, szenen, ...ohneListe })
  const docs = K + WA + SZ
  gleich("Planung: hoechstens ein toObject je Dokument", toObj <= docs, true)
  // Je Weltactor eine Kreatur, je Szene eine: Pack + Welt + Szenen.
  gleich("Dokumente ueber alle Einheiten: nur Pack und Treffer", r.einheiten.reduce((n, e) => n + e.dokumente.length, 0), K + WA + SZ)
}

// ======================================================= Karten
console.log("Karten")
const GRUND = { entries: [
  { key: "map.webp", role: "edge", bytes: 10 },
  { key: "tiles/baum.webp", role: "edge", bytes: 5 },
  { key: "token.webp", role: "local", bytes: 3 },
] }
function kartenWelt(manifeste, { docs = { byPath: { "data/Scene.json": ["s1"] }, playlists: [{ id: "pl", sounds: ["so"] }] }, sceneIds = ["s1"] } = {}) {
  const szene = new Dok({ _id: "s1", background: { src: "beneos_assets/cloud/packaged/map.webp" }, tiles: [{ _id: "t", texture: { src: "beneos_assets/cloud/packaged/tiles/baum.webp" } }] }, { embedded: { Tile: "tiles" } })
  const liste = new Dok({ _id: "pl", sounds: [{ _id: "so", path: "beneos_assets/cloud/packaged/token.webp" }] }, { embedded: { PlaylistSound: "sounds" } })
  return {
    szene,
    d: {
      vermerke: Object.fromEntries(Object.keys(manifeste).map((rel) => [`${rel}_4k`, { releaseDir: rel, variant: "4k", mode: manifeste[rel].mode ?? "download" }])),
      paketFuer: async (rel) => (manifeste[rel].paket === null ? null : `${rel}_foundry_4k`),
      ladeManifest: async (release) => { const m = manifeste[release].manifest; if (m instanceof Error) throw m; return m },
      // Der echte Bau, mit einer Adressbildung und einem Pfad wie im Installer.
      baueStreamPack: (m, release, variant) => buildStreamPack(m, release, variant),
      findDocs: () => docs,
      sceneIds: () => new Set(sceneIds),
      dokument: (art, id) => (art === "Scene" && id === "s1" ? szene : art === "Playlist" && id === "pl" ? liste : null),
    },
  }
}
{
  const { d } = kartenWelt({
    beneos_bm_0042: { manifest: GRUND },
    beneos_bm_shared: { manifest: { entries: [...GRUND.entries, { key: "ui.webp", role: "shared", url: "https://gate.beneos.stream/s/x/y/z/shared/" + "a".repeat(64) + "/ui.webp" }] } },
    beneos_bm_video: { manifest: { entries: [...GRUND.entries, { key: "loop.m4v", role: "edge" }] } },
    beneos_bm_videoabfrage: { manifest: { entries: [...GRUND.entries, { key: "loop.webm?x=1", role: "edge" }] } },
    beneos_bm_kaputt: { manifest: new Error("404") },
    beneos_bm_unbekannt: { manifest: GRUND, paket: null },
    beneos_bm_stream: { manifest: GRUND, mode: "stream" },
  })
  const r = await planeKarten(d)
  gleich("nur das saubere Release wird Einheit", r.einheiten.map((e) => e.id), ["karte:beneos_bm_0042_4k"])
  gleich("shared bleibt lokal", r.lokal.shared, 1)
  gleich("Video bleibt lokal, auch .m4v und mit Abfrage", r.lokal.video, 2)
  // Ein Wurf ohne Kennung (wie ein Netzfehler aus fetch) sagt nicht, dass das
  // Release am Tor fehlt; er zaehlt als kaputt, nicht als "nicht am Tor" (stre-T-788).
  gleich("Manifest ohne Kennung zaehlt als kaputt", [r.lokal.manifestKaputt, r.lokal.manifest], [1, 0])
  gleich("Paket unbekannt gezaehlt", r.lokal.unbekannt, 1)
  gleich("schon gestreamtes Release nicht angefasst", r.lokal.schonStream, 1)
}
{
  // stre-T-788: Die Art des Manifest-Fehlers entscheidet den Grund im Fenster.
  // AC-10 Punkt 7: drei Ravenloft-Karten, deren Manifest das Tor ABWIES, standen
  // unter "not available on the gate".
  const mitGrund = (grund) => Object.assign(new Error(grund), { grund })
  const { d } = kartenWelt({
    beneos_bm_fehlt: { manifest: mitGrund("fehlt") },
    beneos_bm_abgewiesen: { manifest: mitGrund("abgewiesen") },
    beneos_bm_kaputt: { manifest: mitGrund("kaputt") },
    beneos_bm_netz: { manifest: new TypeError("Failed to fetch") },
  })
  const r = await planeKarten(d)
  gleich("T-788: nur 404 zaehlt als nicht am Tor", r.lokal.manifest, 1)
  gleich("T-788: Abweisung eigen gezaehlt", r.lokal.abgewiesen, 1)
  gleich("T-788: kaputt und Netzfehler als kaputt", r.lokal.manifestKaputt, 2)
  gleich("T-788: keine Einheit", r.einheiten.length, 0)
}
{
  const { d } = kartenWelt({ beneos_bm_0042: { manifest: GRUND } }, { docs: null })
  const r = await planeKarten(d)
  gleich("Vermerk ohne Dokumente: lokal, unbekannt", [r.einheiten.length, r.lokal.unbekannt], [0, 1])
}
{
  const { d } = kartenWelt({ beneos_bm_0042: { manifest: GRUND } }, { sceneIds: [] })
  const r = await planeKarten(d)
  gleich("Vermerk ohne Szenen: lokal, unbekannt", [r.einheiten.length, r.lokal.unbekannt], [0, 1])
}
{
  const { d } = kartenWelt({ beneos_bm_0042: { manifest: GRUND } })
  const [e] = (await planeKarten(d)).einheiten
  gleich("Karte: Map nur aus edge-Eintraegen, local bleibt", [...e.map.keys()].sort(),
    ["beneos_assets/cloud/packaged/map.webp", "beneos_assets/cloud/packaged/tiles/baum.webp"])
  gleich("Karte: Szene und Playlist sind Dokumente", e.dokumente.map((x) => x.id), ["s1", "pl"])
  gleich("Karte: geprobt wird, was geschrieben wuerde (Hintergrund, Kachel)", e.proben.length, 2)
  gleich("Karte: die Proben sind Toradressen mit Schluessel, nicht die geschriebene Form",
    e.proben.map((p) => p.url.startsWith("https://gate.beneos.stream/") && p.url.includes(KEY)), [true, true])
  gleich("Karte: keine Registerschluessel", e.fullIds, [])
}

// ======================================================= Paketkennung
console.log("Paketkennung aus dem Katalog (geschnitten aus beneos-install-state.mjs)")
{
  const { readFileSync } = await import("node:fs")
  const { dirname, join } = await import("node:path")
  const { fileURLToPath } = await import("node:url")
  const quelle = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "cloud-v2", "beneos-install-state.mjs"), "utf8")
  // Das Modul laedt in Node nicht (Hooks, FormApplication, document); die
  // beiden reinen Funktionen werden darum aus dem echten Text geschnitten.
  const schnitt = (name) => {
    const m = new RegExp(`export function ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n\\}\\n`).exec(quelle)
    return m ? m[0].replace(/^export /, "") : ""
  }
  const rumpf = `${schnitt("releaseKern")}\n${schnitt("paketKennungAus")}\nreturn paketKennungAus`
  const paketKennungAus = new Function(rumpf)()
  const katalog = [
    { release_dir: "beneos_bm_0042_tavern", variant_dirs: { "4K": "beneos_bm_0042_foundry_4k", HD: "beneos_bm_0042_foundry_hd" } },
    { filename: "beneos_bm_0007", variant_dirs: { HD: "beneos_bm_0007_foundry_hd" } },
  ]
  gleich("voller Name, Variante klein geschrieben", paketKennungAus(katalog, "beneos_bm_0042_tavern", "hd"), "beneos_bm_0042_foundry_hd")
  gleich("nur der Kern stimmt", paketKennungAus(katalog, "bm_0042", "4k"), "beneos_bm_0042_foundry_4k")
  gleich("ohne Variante: 4K", paketKennungAus(katalog, "beneos_bm_0042_tavern", ""), "beneos_bm_0042_foundry_4k")
  gleich("Rueckfall auf HD", paketKennungAus(katalog, "beneos_bm_0007", ""), "beneos_bm_0007_foundry_hd")
  gleich("unbekannt: null", paketKennungAus(katalog, "beneos_bm_9999", "4k"), null)
  const uninst = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "cloud-v2", "beneos-native-uninstaller.mjs"), "utf8")
  // MO-096: paketOrdnerAusListe sucht erst Name und Alias (MO-039) und faellt
  // dann auf paketKennungAus zurueck; beide Formen tragen die Regel.
  gleich("Uninstaller ruft paketKennungAus", /return (?:paketKennungAus|paketOrdnerAusListe)\(await mgr\.listReleases\(\), releaseDir, variant\)/.test(uninst), true)
  // Nur im Koerper suchen: von der Kopfzeile bis zur ersten Zeile "}" (MO-102).
  // Ohne den Schnitt lief die Suche ueber das Funktionsende hinaus.
  const koerper = (text, name) => new RegExp(`export function ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n\\}\\n`).exec(text)?.[0] ?? ""
  const endetInKennung = (text) => /return paketKennungAus\(\[row\]/.test(koerper(text, "paketOrdnerAusListe"))
  gleich("paketOrdnerAusListe endet in paketKennungAus", endetInKennung(uninst), true)
  // Zwei-Werte-Probe (MO-102): die Zeile zaehlt nur im eigenen Koerper.
  const nachbar = "export function paketOrdnerAusListe(a) {\n  return null\n}\n\nfunction andere(row) {\n  return paketKennungAus([row], 1, 2)\n}\n"
  const eigen = "export function paketOrdnerAusListe(a) {\n  return paketKennungAus([row], 1, 2)\n}\n"
  gleich("[Probe] Zeile nur in der Nachbarfunktion zaehlt nicht", endetInKennung(nachbar), false)
  gleich("[Probe] Zeile im eigenen Koerper zaehlt", endetInKennung(eigen), true)
}

console.log(`\n${gruen} gruen, ${rot} rot`)
process.exit(rot ? 1 : 0)
