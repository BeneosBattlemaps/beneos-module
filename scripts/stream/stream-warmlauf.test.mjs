/**
 * DER OFFLINE-ZUSTAND IST KURZ NACH DEM WELTSTART DA, OHNE NEUES RUCKELN
 * (stre-T-858, B6 aus stre-T-068).
 *
 * Gemessen in RG-65: 15 s nach `game.ready` bot keiner der 243 Szenenordner
 * "Keep all offline" an, weil der Zustandscache erst nach allen Dialogen des
 * Weltstarts gewaermt wurde. Dieser Satz haelt fest:
 *
 *   - Der Warmlauf gibt zwischen den Szenen den Haupt-Thread frei, sobald seit
 *     der letzten Freigabe mehr als 50 ms vergangen sind (wie der Heillauf in
 *     `stream-felderheilen.mjs`). Mit Manifest im Speicher loest
 *     `szenenzustand` sonst nur als Microtask auf, und 436 Szenen liefen am
 *     Stueck.
 *   - Ein Aufruf waehrend eines Laufs geht nicht verloren: er merkt einen
 *     zweiten Durchgang vor. Der Weltstart ruft nach dem Vorratsdialog noch
 *     einmal, und dessen Ergebnis (`vorratHeilen`) muss im Cache ankommen.
 *   - Bis zum ersten vollstaendigen Durchgang bietet ein Ordner mit einer
 *     ungewaermten Streamszene "Keep all offline" an; der Dialog rechnet
 *     selbst. Danach gilt wieder allein der Cache.
 *   - Im Weltstart beginnt das Vorwaermen nach `beimWeltstart` (der Vorrat ist
 *     dann bereinigt) und vor den wartenden Dialogen, und jeder Durchgang
 *     zeichnet die Szenenliste neu, damit die Markierung erscheint.
 *
 * Jede Probe ist im Sabotagelaeufer (`tools/stream-sabotagen.mjs`, Satz
 * `warmlauf`) bewacht.
 *
 * Lauf:  node scripts/stream/stream-warmlauf.test.mjs
 */

import { readFileSync } from "node:fs"
import { pruefstand, installiereFoundry, haken, netz } from "../../tools/lib/foundry-attrappe.mjs"

const p = pruefstand("stream-warmlauf: Offline-Zustand frueh und in Scheiben")

const { SETTING } = await import("./stream-settings.mjs")
installiereFoundry({ einstellungen: {
  [SETTING.mode]: true, [SETTING.key]: "pk_warmlauf_attrappe00000", [SETTING.base]: "https://gate.beneos.stream",
} })
globalThis.game.settings.registerMenu = () => {}
globalThis.HTMLElement ??= class HTMLElement {}
// Jeder Abruf scheitert: eine Streamszene bleibt damit unbekannt, und der
// Satz braucht kein Manifest.
netz(() => new Response("nicht da", { status: 404 }))

const szenen = (liste) => Object.assign([...liste], {
  size: liste.length,
  get: (id) => liste.find((s) => s.id === id),
})
const leer = (id) => ({ id, _source: {}, tokens: [], tiles: [], notes: [] })
const strom = (id) => ({
  id, _source: { background: { src: `https://gate.beneos.stream/m/beneos_m_${id}/karte.webp` } },
  tokens: [], tiles: [], notes: [],
})

const O = await import("./stream-offline.mjs")
const SU = await import("./stream-scene-ui.mjs")
SU.installStreamSceneUi()

const behandler = (name, kennung) => haken.liste.find((h) => h.name === name && String(h.fn).includes(kennung))?.fn
const ordnerPunkt = () => (behandler("getFolderContextOptions", "ordnerDialog")?.({}, []) ?? [])
  .find((o) => String(o.callback).includes("ordnerDialog"))
const bietetAn = (ordner) => {
  globalThis.game.folders = { get: () => ordner }
  return Boolean(ordnerPunkt()?.condition?.({ 0: { dataset: { folderId: "ordner" } } }))
}

// ------------------------------------------------------- vor dem ersten Lauf
p.abschnitt("Vor dem ersten Durchgang")
globalThis.game.scenes = szenen([leer("a"), leer("b"), strom("c")])
p.gleich("warmlaufFertig ist vor dem ersten Durchgang falsch", (O.warmlaufFertig?.() ?? "fehlt"), false)
p.gleich("kalter Ordner mit Streamszene bietet Keep all offline an",
  bietetAn({ type: "Scene", contents: [leer("a"), strom("c")] }), true)
p.gleich("kalter Ordner ohne Streamszene bietet es nicht an",
  bietetAn({ type: "Scene", contents: [leer("a"), leer("b")] }), false)

// ------------------------------------------------------------- Freigaben
p.abschnitt("Freigaben zwischen den Szenen")
{
  let t = 0
  let frei = 0
  const r = await O.warmeZustaende({ uhr: () => (t += 60), freigeben: async () => { frei++ } })
  p.gleich("Uhr 60 ms je Szene: der Lauf gibt frei", frei > 0, true)
  p.gleich("ein Durchgang ohne Nachmerken", r.durchgaenge, 1)
  p.gleich("warmlaufFertig ist nach dem ersten Durchgang wahr", (O.warmlaufFertig?.() ?? "fehlt"), true)
}
{
  let frei = 0
  await O.warmeZustaende({ uhr: () => 1000, freigeben: async () => { frei++ } })
  p.gleich("stehende Uhr: der Lauf gibt nicht frei", frei, 0)
}
{
  // Kalt-Review stre-T-858: eine Freigabe, die selbst 100 ms dauert, darf
  // nicht in die naechste Scheibe zaehlen. 300 Szenen zu 1 ms geben dann
  // etwa alle 50 Szenen frei; zaehlte die Wartezeit mit, waere es jede.
  const vorher = globalThis.game.scenes
  globalThis.game.scenes = szenen(Array.from({ length: 300 }, (_, i) => leer(`z${i}`)))
  let t = 0
  let frei = 0
  await O.warmeZustaende({ uhr: () => (t += 1), freigeben: async () => { frei++; t += 100 } })
  globalThis.game.scenes = vorher
  p.gleich("eine langsame Freigabe zaehlt nicht in die naechste Scheibe", frei > 0 && frei < 20, true)
}

// ------------------------------------------------------------- Nachmerken
p.abschnitt("Ein Aufruf waehrend des Laufs")
{
  let t = 0
  let zweiter = null
  const r = await O.warmeZustaende({
    uhr: () => (t += 60),
    freigeben: async () => { if (!zweiter) zweiter = await O.warmeZustaende() },
  })
  p.gleich("der zweite Aufruf wird vorgemerkt", zweiter?.nachgemerkt, true)
  p.gleich("der laufende Lauf haengt einen Durchgang an", r.durchgaenge, 2)
}

// ------------------------------------------------- nach dem ersten Durchgang
p.abschnitt("Nach dem ersten Durchgang")
p.gleich("ungewaermte Streamszene: nach dem Durchgang gilt allein der Cache",
  bietetAn({ type: "Scene", contents: [strom("c")] }), false)

// --------------------------------------------------------------- Weltstart
p.abschnitt("Weltstart in beneos-stream.mjs")
{
  const quelle = readFileSync(new URL("./beneos-stream.mjs", import.meta.url), "utf8")
  const rumpf = (name) => {
    const anfang = quelle.indexOf(`async function ${name}(`)
    const ende = quelle.indexOf("\n}\n", anfang)
    return anfang >= 0 && ende > anfang ? quelle.slice(anfang, ende) : ""
  }
  // Seit MO-150 steht der Teil des Weltstarts nach dem Schluessel in
  // einrichtungNachSchluessel; weltstartStream muss ihn als letzten Schritt rufen.
  const welt = rumpf("weltstartStream").replace(/\/\/.*$/gm, "").trimEnd()
  p.struktur("weltstartStream ruft einrichtungNachSchluessel als letzten Schritt",
    welt.endsWith("await einrichtungNachSchluessel()"), true)
  const fn = rumpf("einrichtungNachSchluessel")
  const vorrat = fn.indexOf("await beimWeltstart(")
  const dialog = fn.indexOf("meldeFehlendenVorrat(")
  const erst = fn.indexOf("vorwaermen()")
  p.struktur("das Vorwaermen beginnt nach beimWeltstart", vorrat >= 0 && erst > vorrat, true)
  p.struktur("das Vorwaermen beginnt vor dem Vorratsdialog", erst >= 0 && erst < dialog, true)
  p.struktur("nach dem Vorratsdialog wird noch einmal vorgewaermt",
    fn.indexOf("vorwaermen()", dialog) > dialog, true)
  const def = fn.slice(fn.indexOf("const vorwaermen"), fn.indexOf("const vorwaermen") + 600)
  p.struktur("jeder Aufruf zeichnet die Szenenliste neu", /ui\.scenes\??\.render\(/.test(def), true)
  p.struktur("jeder Aufruf zeichnet auch die Szenennavigation neu", /ui\.nav\??\.render\(/.test(def), true)
  p.struktur("der zweite Durchgang haengt am Heilen, nicht an Later",
    /if\s*\(\s*await\s+meldeFehlendenVorrat\([^)]*\)\s*\)\s*vorwaermen\(\)/.test(fn), true)
  p.struktur("das Vorwaermen wird nicht abgewartet", /await\s+vorwaermen/.test(fn), false)
  // Weg A (stre-T-858): das Intro steht hinter dem ersten Vorwaermen, und die
  // Speicherzusage folgt ihm unmittelbar, wie ihr Kommentar es verlangt.
  const intro = fn.indexOf("await explainOnce()")
  const zusage = fn.indexOf("await sichereSpeicher()")
  p.struktur("das Intro kommt nach dem ersten Vorwaermen", erst >= 0 && intro > erst, true)
  p.struktur("die Speicherzusage folgt direkt dem Intro",
    intro >= 0 && zusage > intro && !/await\s/.test(fn.slice(intro + "await explainOnce()".length, zusage).replace(/\/\/.*$/gm, "")), true)
}

p.ende()
