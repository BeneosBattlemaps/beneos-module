/**
 * Pruefsatz fuer den Textur-Cache nach einer Installation (MO-103 Ziel 2, Weg 2B,
 * Betreiberentscheid vom 03.12.2026).
 *
 * Foundry haelt jede geladene Textur in `PIXI.Assets.cache`, unter dem Pfad aus
 * dem Dokument und unter der absoluten Adresse. Ersetzt eine Installation eine
 * Quelldatei unter demselben Pfad, zeichnet die Leinwand bis zum Neuladen der
 * Seite weiter die alte Textur. Seit MO-103 wirft der Installer genau die Pfade,
 * die sein Lauf geschrieben hat, und zeichnet neu, wenn die aktive Szene einen
 * davon zeigt. Kein `?v=` am Szenenpfad. Zeigt die Leinwand eine der Texturen,
 * wird sie VOR dem Wurf freigegeben, weil Foundrys Abbau an einer geworfenen
 * Textur abbricht (gemessen im Ende-zu-Ende-Lauf vom 03.12.2026).
 *
 * Jede Probe hat einen Gegenwert, der sich nicht aendern darf.
 *
 *   node scripts/cloud-v2/install-textur-cache.test.mjs
 */
import { readFileSync } from "node:fs"
import { wirfAusTexturCache, szeneNutzt, leinwandFreigeben, zeigeWieder } from "./install-textur-cache.mjs"

let gruen = 0
let rot = 0
function gleich(name, ist, soll) {
  const a = JSON.stringify(ist), b = JSON.stringify(soll)
  if (a === b) { gruen++; console.log(`  ok   ${name}`) }
  else { rot++; console.log(`  ROT  ${name}\n       soll ${b}\n       ist  ${a}`) }
}

const HERKUNFT = "http://localhost:30113/"

/**
 * Wie PIXI.Assets in Foundry 13.351, gemessen am 03.12.2026 in der
 * Wegwerf-Instanz: ein geladener Pfad steht relativ UND absolut im Cache, und
 * `unload` mit einer der beiden Formen entfernt beide.
 */
function assetsAttrappe(schluessel, { wirftBei = "" } = {}) {
  const cache = new Map()
  for (const k of schluessel) {
    const abs = new URL(k, HERKUNFT).href
    const eintrag = { k }
    cache.set(k, eintrag)
    cache.set(abs, eintrag)
  }
  const entladen = []
  return {
    entladen,
    cache: { has: (k) => cache.has(k) },
    async unload(k) {
      entladen.push(k)
      if (k === wirftBei) throw new Error("Attrappe wirft")
      const e = cache.get(k)
      if (!e) return
      for (const [s, w] of [...cache]) if (w === e) cache.delete(s)
    },
    hat: (k) => cache.has(k),
  }
}

const KARTE = "beneos_assets/cloud/battlemaps/bm_0119/scenes/ruinen.webm"
const NACHBAR = "beneos_assets/cloud/battlemaps/bm_0119/scenes/ruinen_nacht.webm"
const MIT_LEER = "beneos_assets/cloud/battlemaps/bm_0119/map assets/alte fackel.webp"
const ABSOLUT_NUR = "beneos_assets/cloud/battlemaps/bm_0119/scenes/ruinen_tag.webp"

console.log("\nTeil 1: geworfen wird genau, was der Lauf ersetzt hat und im Cache liegt")
{
  const a = assetsAttrappe([KARTE, NACHBAR])
  const geworfen = await wirfAusTexturCache([KARTE], { assets: a, herkunft: HERKUNFT })
  gleich("der ersetzte Pfad ist geworfen", geworfen, [KARTE])
  gleich("seine relative Form ist weg", a.hat(KARTE), false)
  gleich("seine absolute Form ist weg", a.hat(new URL(KARTE, HERKUNFT).href), false)
  gleich("Gegenwert: der nicht ersetzte Nachbar bleibt", a.hat(NACHBAR), true)
}

console.log("\nTeil 2: was nicht im Cache liegt, wird nicht angefasst")
{
  const a = assetsAttrappe([NACHBAR])
  const geworfen = await wirfAusTexturCache([KARTE], { assets: a, herkunft: HERKUNFT })
  gleich("nicht im Cache: nichts geworfen", geworfen, [])
  gleich("nicht im Cache: unload nie gerufen", a.entladen.length, 0)
}

console.log("\nTeil 3: andere Schreibweisen desselben Pfads")
{
  const nurAbsolut = assetsAttrappe([])
  nurAbsolut.cache.has = ((alt) => (k) => k === new URL(ABSOLUT_NUR, HERKUNFT).href || alt(k))(nurAbsolut.cache.has)
  const geworfenAbs = await wirfAusTexturCache([ABSOLUT_NUR], { assets: nurAbsolut, herkunft: HERKUNFT })
  gleich("nur die absolute Form im Cache: geworfen", geworfenAbs, [ABSOLUT_NUR])
  gleich("nur die absolute Form: unload mit der absoluten Form", nurAbsolut.entladen, [new URL(ABSOLUT_NUR, HERKUNFT).href])

  const kodiert = assetsAttrappe([encodeURI(MIT_LEER)])
  const geworfenLeer = await wirfAusTexturCache([MIT_LEER], { assets: kodiert, herkunft: HERKUNFT })
  gleich("Leerzeichen, Cache fuehrt die kodierte Form: geworfen", geworfenLeer, [MIT_LEER])
  gleich("Leerzeichen: die kodierte Form ist weg", kodiert.hat(encodeURI(MIT_LEER)), false)
}

console.log("\nTeil 4: ein Fehler bei einem Pfad haelt die anderen nicht auf")
{
  const a = assetsAttrappe([KARTE, NACHBAR], { wirftBei: KARTE })
  const geworfen = await wirfAusTexturCache([KARTE, NACHBAR], { assets: a, herkunft: HERKUNFT })
  gleich("der werfende Pfad zaehlt nicht als geworfen", geworfen, [NACHBAR])
  gleich("der zweite Pfad ist trotzdem weg", a.hat(NACHBAR), false)
}

console.log("\nTeil 5: ohne PIXI und ohne Pfade")
{
  gleich("ohne Assets: nichts, kein Wurf", await wirfAusTexturCache([KARTE], { assets: undefined, herkunft: HERKUNFT }), [])
  const a = assetsAttrappe([KARTE])
  gleich("ohne Pfade: nichts", await wirfAusTexturCache([], { assets: a, herkunft: HERKUNFT }), [])
  gleich("doppelte und leere Pfade: einmal geworfen",
    await wirfAusTexturCache([KARTE, "", KARTE, null], { assets: a, herkunft: HERKUNFT }), [KARTE])
}

console.log("\nTeil 6: zeigt die aktive Szene einen geworfenen Pfad?")
{
  const szene = {
    background: { src: KARTE },
    tiles: [{ texture: { src: `${NACHBAR}?t=1` } }],
    notes: [{ texture: { src: "icons/svg/book.svg" } }],
    name: "ruinen.webm ist auch ein Name",
  }
  gleich("Hintergrund zeigt den Pfad", szeneNutzt(szene, [KARTE], HERKUNFT), true)
  gleich("Kachel zeigt den Pfad, auch mit Abfrageteil", szeneNutzt(szene, [NACHBAR], HERKUNFT), true)
  gleich("Gegenwert: ein anderer Pfad wird nicht gezeigt", szeneNutzt(szene, [ABSOLUT_NUR], HERKUNFT), false)
  gleich("Gegenwert: ein Teilstring zaehlt nicht", szeneNutzt(szene, ["ruinen.webm"], HERKUNFT), false)
  gleich("absolute Adresse in der Szene zaehlt", szeneNutzt({ background: { src: new URL(KARTE, HERKUNFT).href } }, [KARTE], HERKUNFT), true)
  gleich("kodierte Form in der Szene zaehlt", szeneNutzt({ background: { src: encodeURI(MIT_LEER) } }, [MIT_LEER], HERKUNFT), true)
  gleich("ohne Szene: nein", szeneNutzt(null, [KARTE], HERKUNFT), false)
}

console.log("\nTeil 7: Leinwand vor dem Wurf freigeben")
{
  const ablauf = []
  const szene = { id: "S1", toObject: () => ({ background: { src: KARTE } }) }
  const leinwand = { ready: true, scene: szene, async draw(z) { ablauf.push(z === null ? "leer" : "zeichnen") } }
  gleich("zeigt die Leinwand den Pfad: leer gezeichnet, Kennung zurueck",
    await leinwandFreigeben([KARTE], { leinwand, herkunft: HERKUNFT }), "S1")
  gleich("dabei genau eine leere Leinwand", ablauf, ["leer"])
  const ablauf2 = []
  const fremd = { ready: true, scene: szene, async draw() { ablauf2.push("x") } }
  gleich("Gegenwert: anderer Pfad, nichts freigegeben",
    await leinwandFreigeben([NACHBAR], { leinwand: fremd, herkunft: HERKUNFT }), null)
  gleich("Gegenwert: dabei nicht gezeichnet", ablauf2, [])
  const nichtBereit = { ready: false, scene: szene, async draw() { throw new Error("darf nicht") } }
  gleich("Leinwand nicht bereit: nichts", await leinwandFreigeben([KARTE], { leinwand: nichtBereit, herkunft: HERKUNFT }), null)
  gleich("ohne Leinwand: nichts", await leinwandFreigeben([KARTE], { herkunft: HERKUNFT }), null)
}

console.log("\nTeil 8: freigegebene Szene wieder zeigen")
{
  const gezeigt = []
  const neu = { id: "S1", async view() { gezeigt.push("S1") } }
  const szenen = new Map([["S1", neu]])
  gleich("Szene unter derselben Kennung: wieder gezeigt", await zeigeWieder("S1", { szenen }), true)
  gleich("ueber view, genau einmal", gezeigt, ["S1"])
  gleich("Gegenwert: Szene geloescht, nichts gezeigt", await zeigeWieder("S2", { szenen }), false)
  gleich("ohne Kennung: nichts", await zeigeWieder(null, { szenen }), false)
  gleich("dabei kein weiteres view", gezeigt, ["S1"])
}

console.log("\nTeil 9: Szene vorher = Szene nachher (Vorgabe orch 03.12.2026)")
{
  // Wie Foundrys Leinwand: draw(null) baut ab und zeigt nichts, view zeichnet die Szene.
  function leinwandAttrappe() {
    const l = { ready: false, scene: null, zuege: [] }
    l.draw = async (z) => { l.zuege.push(z === null ? "leer" : z.id); l.scene = z; l.ready = z !== null }
    return l
  }
  const szene = (id, src, l) => ({ id, toObject: () => ({ background: { src } }), async view() { await l.draw(this) } })

  const l = leinwandAttrappe()
  const szenen = new Map()
  const angesehen = szene("ANGESEHEN", KARTE, l)
  szenen.set("AKTIV", szene("AKTIV", KARTE, l))
  szenen.set("ANGESEHEN", angesehen)
  await angesehen.view()
  const vorher = l.scene.id
  const frei = await leinwandFreigeben([KARTE], { leinwand: l, herkunft: HERKUNFT })
  // Der Import ersetzt das Dokument unter derselben Kennung.
  const ersetzt = szene("ANGESEHEN", KARTE, l)
  szenen.set("ANGESEHEN", ersetzt)
  await zeigeWieder(frei, { szenen })
  gleich("nachher dieselbe Szene wie vorher, nicht die aktive", l.scene.id, vorher)
  gleich("und zwar das ersetzte Dokument", l.scene === ersetzt, true)
  gleich("Zuege: angesehen, leer, wieder angesehen", l.zuege, ["ANGESEHEN", "leer", "ANGESEHEN"])

  const ohne = leinwandAttrappe()
  const freiOhne = await leinwandFreigeben([KARTE], { leinwand: ohne, herkunft: HERKUNFT })
  await zeigeWieder(freiOhne, { szenen })
  gleich("Gegenwert: vorher keine angesehene Szene, nachher auch keine", ohne.scene, null)
  gleich("Gegenwert: dabei kein Zug", ohne.zuege, [])
}

console.log("\nTeil 10: der Abbruchpfad zeigt die Szene wieder")
{
  // Der Installer braucht Foundry und laeuft hier nicht; belegt wird der Lauf im
  // Ende-zu-Ende-Lauf auf 30113. Dieser Teil haelt die Stelle fest, damit ein
  // Entfernen der Rueckkehr im catch-Zweig rot wird.
  const quelle = readFileSync(new URL("./beneos-native-installer.mjs", import.meta.url), "utf8")
  const i = quelle.indexOf('console.error("BeneosNativeBattlemapInstaller | failure", err)')
  const zweig = i < 0 ? "" : quelle.slice(i, quelle.indexOf("throw err", i))
  gleich("catch-Zweig des Laufs gefunden", i >= 0, true)
  gleich("catch-Zweig zeigt die freigegebene Szene wieder", /await this\.#zeichneNeuNachErsatz\(\)/.test(zweig), true)
  gleich("Erfolgszweig zeigt sie ebenfalls wieder", (quelle.match(/await this\.#zeichneNeuNachErsatz\(\)/g) || []).length, 2)
}

console.log(`\n${gruen} gruen, ${rot} rot`)
process.exit(rot ? 1 : 0)
