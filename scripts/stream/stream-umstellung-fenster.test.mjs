/**
 * Pruefsatz fuer das Umstellungsfenster, stre-T-695 (W4): was das Fenster
 * waehrend eines Laufs zeigt.
 *
 * Laedt das echte Fenster mit der Foundry-Attrappe und faehrt seine Aktionen.
 * Rueckweg und Umstellung haengen, bis die Probe sie freigibt, damit der
 * Zustand MITTEN im Lauf gelesen werden kann.
 *
 *   node scripts/stream/stream-umstellung-fenster.test.mjs
 */

import { pruefstand, installiereFoundry } from "../../tools/lib/foundry-attrappe.mjs"

const { gleich, abschnitt, ende } = pruefstand("stream-umstellung-fenster, Anzeige waehrend eines Laufs")

const { SETTING } = await import("./stream-settings.mjs")
installiereFoundry({ einstellungen: {
  [SETTING.key]: "pk_fenster_attrappe", [SETTING.base]: "https://gate.beneos.stream", [SETTING.mode]: true,
  [SETTING.umstellung]: "", [SETTING.umstellungRiegel]: "", [SETTING.installMode]: "stream",
} })
// Die Attrappe setzt keine Werte ein; hier sichtbar, damit "0 of 0" auffiele.
globalThis.game.i18n.format = (k, d) => `${k} ${JSON.stringify(d)}`

let freigeben
const dokumente = new Promise((r) => { freigeben = r })
globalThis.game.packs = { get: () => ({ locked: false, getDocuments: () => dokumente }) }
// Die Leseprobe einer Umstellung kehrt nie zurueck.
globalThis.fetch = () => new Promise(() => {})

const { BeneosUmstellungWindow } = await import("./stream-umstellung-window.mjs")
const { lieferungStreamt } = await import("./stream-settings.mjs")
gleich("Vorbedingung: die Attrappe streamt", lieferungStreamt(), true)

const leer = { einheiten: [], lokal: { untauglich: 0, nichtAmTor: 0, schonStream: 0, shared: 0, video: 0, manifest: 0, unbekannt: 0 } }
const einheit = { id: "kreatur:x", map: new Map([["a/x.webp", "https://gate.beneos.stream/c/k/beneos_ct_x/x.webp"]]),
  proben: [{ url: "https://gate.beneos.stream/c/k/beneos_ct_x/x.webp" }], fullIds: [],
  dokumente: [{ toObject: () => ({ _id: "d", prototypeToken: { texture: { src: "a/x.webp" } } }), constructor: { metadata: {} } }] }

function fenster() {
  const w = new BeneosUmstellungWindow()
  w.render = () => {}
  w.stand = { kreaturen: { ...leer, einheiten: [einheit] }, karten: leer, alle: [einheit], stellen: 1 }
  return w
}
const absageZeile = (ctx) => ctx.lokal.some((z) => z.text.endsWith("ReasonDenied"))

abschnitt("Rueckweg")
{
  const w = fenster()
  // Ein frueherer Lauf hat zwei Absagen gemeldet.
  w.gruende = { abgewiesen: 2 }
  gleich("vor dem Rueckweg: alte Absagen sichtbar", absageZeile(await w._prepareContext()), true)
  const lauf = BeneosUmstellungWindow._onRevert.call(w)
  const mitten = await w._prepareContext()
  gleich("waehrend des Rueckwegs: laeuft", mitten.laeuft, true)
  gleich("waehrend des Rueckwegs: kein Stop-Knopf", mitten.stopZeigen, false)
  gleich("waehrend des Rueckwegs: Statuszeile Reverting", mitten.status, "BENEOS.Stream.Umstellung.Reverting")
  gleich("waehrend des Rueckwegs: kein Fortschritt 0 of 0, an keiner Stelle des Kontexts", /Progress/.test(JSON.stringify(mitten)), false)
  gleich("waehrend des Rueckwegs: keine alten Absagen", absageZeile(mitten), false)
  gleich("waehrend des Rueckwegs: Start gesperrt", mitten.kannStarten, false)
  freigeben([])
  await lauf
  w.stand = { kreaturen: leer, karten: leer, alle: [], stellen: 0 }
  const danach = await w._prepareContext()
  gleich("nach dem Rueckweg: laeuft nicht mehr", JSON.stringify([danach.laeuft, danach.stopZeigen, danach.status]), JSON.stringify([false, false, ""]))
  gleich("nach dem Rueckweg: keine alten Absagen", absageZeile(danach), false)
}

abschnitt("Oeffnen setzt alte Absagen zurueck")
{
  // Die Attrappe kennt kein render; hier gibt es die Instanz zurueck.
  BeneosUmstellungWindow.prototype.render = function () { return this }
  const w1 = await BeneosUmstellungWindow.open()
  w1.gruende = { abgewiesen: 3 }
  const w2 = await BeneosUmstellungWindow.open()
  gleich("Oeffnen nutzt dieselbe Instanz", w2 === w1, true)
  gleich("Oeffnen setzt alte Absagen zurueck", JSON.stringify(w2.gruende), "{}")
}

// ---------------------------------------------------------------- Neu planen
// Eine kleine Welt fuer die echte Planung (planeKreaturen) und den echten
// Kern hinter dem Fenster. Das Fenster plant beim Start neu (stre-T-695,
// Auftrag AN-11:52:12); "geoeffnet" stellt den Plan beim Oeffnen nach.
const { planeKreaturen } = await import("./stream-umstellung-plan.mjs")
const { MODULE_ID } = await import("./stream-settings.mjs")
const REGISTER = "beneos-json-tokenconfig"
const TOR = "https://gate.beneos.stream"
const lk = (k) => `beneos_assets/cloud/tokens/${k}/${k}-1-token.webp`
const istLokal = (s) => String(s).startsWith("beneos_assets/")
function setze(obj, pfad, wert) {
  const t = pfad.split("."); const l = t.pop(); let o = obj
  for (const x of t) { if (o[x] == null || typeof o[x] !== "object") o[x] = {}; o = o[x] }
  o[l] = wert
}
class WDok {
  constructor(data) { this.data = structuredClone(data); this.geloescht = false; this.meta = { metadata: { embedded: {} } } }
  get id() { return this.data._id }
  toObject() { return structuredClone(this.data) }
  async update(a) {
    if (this.geloescht) throw new Error("Attrappe: Dokument ist geloescht")
    for (const [p, w] of Object.entries(a)) setze(this.data, p, w)
    return this
  }
  async updateEmbeddedDocuments() { return [] }
}
Object.defineProperty(WDok.prototype, "constructor", { get() { return this.meta } })
const actor = (k, id = `a-${k}`) => new WDok({ _id: id, prototypeToken: { texture: { src: lk(k) } } })

function welt(keys, { mitActor = true } = {}) {
  const w = { keys: [...keys], actors: mitActor ? keys.map((k) => actor(k)) : [] }
  w.registerSetzen = () => game.settings.set(MODULE_ID, REGISTER, JSON.stringify(
    Object.fromEntries(w.keys.map((k) => [`full-${k}`, { tokenKey: k, token: lk(k), topDown: null }]))))
  return w
}
const planer = (w) => async () => {
  const register = JSON.parse(game.settings.get(MODULE_ID, REGISTER) || "{}")
  const kreaturen = await planeKreaturen({
    register, packActors: [], weltActors: [...w.actors], szenen: [],
    posenliste: async () => null,
    tokenbildImSpiegel: () => ({ zustand: null, pfad: null, sha256: null }),
    adresse: (k, f) => `${TOR}/c/pk_fenster_attrappe/beneos_ct_${k}/${f}`,
  })
  return { kreaturen, karten: leer, alle: kreaturen.einheiten }
}
async function geoeffnet(w) {
  await w.registerSetzen()
  await game.settings.set(MODULE_ID, SETTING.umstellung, "")
  BeneosUmstellungWindow.planen = planer(w)
  const f = new BeneosUmstellungWindow()
  f.render = () => {}
  f.stand = { ...(await planer(w)()), stellen: 1 }
  return f
}
const antwort = (kopf = {}) => ({ ok: true, status: 200, headers: { get: (n) => kopf[n.toLowerCase()] ?? null },
  arrayBuffer: async () => new Uint8Array(100).fill(7).buffer })
const meldungen = []
globalThis.ui.notifications = {
  info: (t) => meldungen.push(["info", String(t)]), warn: (t) => meldungen.push(["warn", String(t)]),
  error: (t) => meldungen.push(["error", String(t)]),
}
const zustand = (w) => JSON.stringify({ actors: w.actors.map((a) => a.data), register: game.settings.get(MODULE_ID, REGISTER) })

abschnitt("Neu planen beim Start")
{
  globalThis.fetch = async () => antwort()
  const w = welt(["na"], { mitActor: false })
  const f = await geoeffnet(w)
  // Zwischen Oeffnen und Start bekommt ein Actor den Pfad der Kreatur.
  w.actors.push(actor("na"))
  await BeneosUmstellungWindow._onStart.call(f)
  gleich("Dokument mit Kreaturpfad nach dem Oeffnen wird umgestellt", istLokal(w.actors[0].data.prototypeToken.texture.src), false)
}
{
  globalThis.fetch = async () => antwort()
  const w = welt(["pa"])
  const f = await geoeffnet(w)
  // Zwischen Oeffnen und Start kommt eine zweite Kreatur dazu.
  w.keys.push("pb"); w.actors.push(actor("pb")); await w.registerSetzen()
  await BeneosUmstellungWindow._onStart.call(f)
  gleich("Fortschritt zaehlt gegen den frischen Plan", JSON.stringify(f.fortschritt), JSON.stringify({ done: 2, total: 2 }))
  gleich("die neue Kreatur ist umgestellt", istLokal(w.actors[1].data.prototypeToken.texture.src), false)
}
{
  globalThis.fetch = async () => antwort()
  const w = welt(["da", "db"])
  const f = await geoeffnet(w)
  // Zwischen Oeffnen und Start wird der Actor von db geloescht.
  const weg = w.actors.pop(); weg.geloescht = true
  meldungen.length = 0
  await BeneosUmstellungWindow._onStart.call(f)
  gleich("geloeschtes Dokument: keine Fehlermeldung", JSON.stringify(meldungen.filter(([a]) => a === "error")), "[]")
  gleich("geloeschtes Dokument: der Rest ist umgestellt", istLokal(w.actors[0].data.prototypeToken.texture.src), false)
}
{
  // Abbruch und Fortsetzen: Endzustand gleich dem eines Laufs ohne Abbruch.
  globalThis.fetch = async () => antwort()
  const ref = welt(["ca", "cb", "cc"])
  meldungen.length = 0
  await BeneosUmstellungWindow._onStart.call(await geoeffnet(ref))
  const soll = zustand(ref)
  // stre-T-837: ein Lauf ohne Abbruch meldet weiter die Erfolgszeile.
  gleich("ohne Abbruch: Erfolgszeile Done mit count 3, kein Stopped",
    JSON.stringify(meldungen), JSON.stringify([["info", 'BENEOS.Stream.Umstellung.Done {"count":3}']]))

  const w = welt(["ca", "cb", "cc"])
  const f = await geoeffnet(w)
  let n = 0
  globalThis.fetch = async () => { if (++n === 2) f.steuerung.abort(); return antwort() }
  meldungen.length = 0
  await BeneosUmstellungWindow._onStart.call(f)
  gleich("Abbruch: nicht alle umgestellt", w.actors.some((a) => istLokal(a.data.prototypeToken.texture.src)), true)
  // stre-T-837: Nach Stop keine Erfolgszeile, sondern eine eigene Warnung mit
  // der Zahl der wirklich umgestellten Eintraege.
  const umgestellt = w.actors.filter((a) => !istLokal(a.data.prototypeToken.texture.src)).length
  gleich("Abbruch: genau eine Warnung Stopped mit der Zahl der umgestellten, keine Erfolgszeile",
    JSON.stringify(meldungen), JSON.stringify([["warn", `BENEOS.Stream.Umstellung.Stopped {"count":${umgestellt}}`]]))
  globalThis.fetch = async () => antwort()
  f.stand = { ...(await planer(w)()), stellen: 1 } // Neuzeichnen nach dem Lauf plant wieder
  await BeneosUmstellungWindow._onStart.call(f)
  gleich("Fortsetzen: Endzustand gleich dem ohne Abbruch", zustand(w), soll)
}

abschnitt("Start setzt alte Absagen zurueck")
{
  const w = welt(["ga"])
  const f = await geoeffnet(w)
  globalThis.fetch = async () => antwort({ "x-beneos-denied": "1" })
  await BeneosUmstellungWindow._onStart.call(f)
  gleich("Lauf 1: Absage sichtbar", absageZeile(await f._prepareContext()), true)
  // Lauf 2 im selben Fenster, ohne neues Oeffnen; die Leseprobe haengt.
  f.stand = { ...(await planer(w)()), stellen: 1 }
  let probeLaeuft, weiter
  const angekommen = new Promise((r) => { probeLaeuft = r })
  globalThis.fetch = () => { probeLaeuft(); return new Promise((r) => { weiter = r }) }
  const lauf2 = BeneosUmstellungWindow._onStart.call(f)
  await angekommen
  gleich("Lauf 2: waehrend des Laufs keine alte Absage", absageZeile(await f._prepareContext()), false)
  weiter(antwort())
  await lauf2
  f.stand = { ...(await planer(w)()), stellen: 0 }
  gleich("Lauf 2: danach keine alte Absage", absageZeile(await f._prepareContext()), false)
}

abschnitt("Umstellung")
{
  const w = fenster()
  globalThis.fetch = () => new Promise(() => {})
  BeneosUmstellungWindow.planen = async () => ({ kreaturen: { ...leer, einheiten: [einheit] }, karten: leer, alle: [einheit] })
  BeneosUmstellungWindow._onStart.call(w)
  const mitten = await w._prepareContext()
  gleich("waehrend der Umstellung: Stop-Knopf", mitten.stopZeigen, true)
  gleich("waehrend der Umstellung: Fortschritt 0 von 1", mitten.status, 'BENEOS.Stream.Umstellung.Progress {"done":0,"total":1}')
  gleich("waehrend der Umstellung: Start gesperrt", mitten.kannStarten, false)
  gleich("zweiter Rueckweg waehrend der Umstellung wird nicht gestartet", await BeneosUmstellungWindow._onRevert.call(w), undefined)
  gleich("die Umstellung bleibt der laufende Lauf", (await w._prepareContext()).stopZeigen, true)
}

abschnitt("Vorlage: Knoepfe stehen in ihren Bloecken")
{
  // Der Kontext oben sagt nur, WAS das Fenster liefert. Ob die Vorlage den
  // Stop-Knopf an stopZeigen und Start und Rueckweg an "laeuft nicht" haengt,
  // liest diese Textprobe (stre-T-695 Kalt-Review Befund 4).
  const { readFileSync } = await import("node:fs")
  const vorlage = readFileSync(new URL("../../templates/stream/umstellung.hbs", import.meta.url), "utf8")
    .replace(/\{\{!--[\s\S]*?--\}\}|\{\{![\s\S]*?\}\}/g, "")
  const block = (auf, zu) => {
    const m = vorlage.match(new RegExp(`${auf}([\\s\\S]*?)${zu}`))
    return m ? m[1] : ""
  }
  const stopBlock = block("\\{\\{#if stopZeigen\\}\\}", "\\{\\{/if\\}\\}")
  // Der Block enthaelt ein inneres {{#unless kannStarten}}; sein Ende ist das
  // {{/unless}} direkt nach dem </footer>.
  const ruheBlock = block("\\{\\{#unless laeuft\\}\\}", "</footer>\\s*\\{\\{/unless\\}\\}")
  const aktionen = (s) => [...s.matchAll(/data-action="([^"]+)"/g)].map((m) => m[1]).join(",") // als Text, gleich vergleicht mit ===
  gleich("Vorlage: im stopZeigen-Block nur Stop", aktionen(stopBlock), "stop")
  gleich("Vorlage: im laeuft-nicht-Block Start und Rueckweg", aktionen(ruheBlock), "start,revert")
  gleich("Vorlage: ausserhalb der beiden Bloecke keine Aktion",
    aktionen(vorlage.replace(stopBlock, "").replace(ruheBlock, "")), "")
}

abschnitt("Ohne Lieferung: das Fenster nennt den Grund (stre-T-759)")
{
  // Liefert das Konto Downloads oder streamt die Welt nicht, plant das Fenster
  // nicht. Die drei Nullen waeren dann keine Zaehlung, darum steht dort ein
  // Satz, warum nichts umgestellt wird.
  const { readFileSync } = await import("node:fs")
  const einst = async (werte) => { for (const [k, v] of Object.entries(werte)) await game.settings.set("beneos-module", k, v) }
  const frisch = () => { const w = new BeneosUmstellungWindow(); w.render = () => {}; return w }
  const planenVorher = BeneosUmstellungWindow.planen
  BeneosUmstellungWindow.planen = async () => ({ kreaturen: leer, karten: leer, alle: [] })

  await einst({ [SETTING.installMode]: "download" })
  const d1 = await frisch()._prepareContext()
  gleich("D1 download: Hinweis nennt den Download-Betrieb", String(d1.hinweis ?? "").endsWith("NothingDownload"), true)
  gleich("D1 download: Start bleibt gesperrt", d1.kannStarten, false)
  gleich("D1 download: keine Lokal-Zeilen", d1.lokal.length, 0)

  await einst({ [SETTING.installMode]: "stream", [SETTING.mode]: false })
  const d2 = await frisch()._prepareContext()
  gleich("D2 Streaming aus: Hinweis nennt das fehlende Streaming", String(d2.hinweis ?? "").endsWith("NothingInactive"), true)

  await einst({ [SETTING.mode]: true })
  gleich("D3 Vorbedingung: Lieferung streamt", lieferungStreamt(), true)
  const d3 = await frisch()._prepareContext()
  gleich("D3 Streaming an: kein Hinweis", d3.hinweis, "")
  BeneosUmstellungWindow.planen = planenVorher

  const vorlage = readFileSync(new URL("../../templates/stream/umstellung.hbs", import.meta.url), "utf8")
    .replace(/\{\{!--[\s\S]*?--\}\}|\{\{![\s\S]*?\}\}/g, "")
  const m = vorlage.match(/\{\{#if hinweis\}\}([\s\S]*?)\{\{else\}\}([\s\S]*?)\{\{\/if\}\}/)
  gleich("D4 Vorlage: Hinweis steht im if-Zweig", !!m && m[1].includes("{{hinweis}}"), true)
  gleich("D4 Vorlage: die Zahlen stehen nur im else-Zweig",
    !!m && m[2].includes("beneos-um-zahlen") && !vorlage.replace(m[0], "").includes("beneos-um-zahlen"), true)

  const modul = JSON.parse(readFileSync(new URL("../../module.json", import.meta.url), "utf8"))
  const en = JSON.parse(readFileSync(new URL("../../lang/en.json", import.meta.url), "utf8"))
  for (const schluessel of ["BENEOS.Stream.Umstellung.NothingDownload", "BENEOS.Stream.Umstellung.NothingInactive"]) {
    const fehler = []
    for (const { lang, path } of modul.languages) {
      const wert = JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"))[schluessel]
      if (typeof wert !== "string" || !wert.trim()) fehler.push(`${lang} fehlt`)
      else if (/[–—]/.test(wert)) fehler.push(`${lang} Gedankenstrich`)
      else if (lang !== "en" && wert === en[schluessel]) fehler.push(`${lang} unuebersetzt`)
    }
    gleich(`D5 Sprachen: ${schluessel} in allen ${modul.languages.length} Dateien`, fehler.join(", "), "")
  }
}

abschnitt("Karten ohne ladbares Manifest: der richtige Grund (stre-T-788)")
{
  // AC-10 Punkt 7: drei Ravenloft-Karten, deren Manifest das Tor abwies, standen
  // unter "not available on the gate". Abgewiesen ist "access denied", ein
  // kaputtes Manifest ein eigener Grund, nur ein fehlendes "nicht am Tor".
  const { readFileSync } = await import("node:fs")
  const zeilen = async (kartenLokal) => {
    const w = new BeneosUmstellungWindow()
    w.render = () => {}
    w.stand = { kreaturen: leer, karten: { einheiten: [], lokal: { ...leer.lokal, abgewiesen: 0, manifestKaputt: 0, ...kartenLokal } }, alle: [], stellen: 0 }
    // als Text, gleich vergleicht mit ===
    return JSON.stringify(Object.fromEntries((await w._prepareContext()).lokal.map((z) => [z.text.split(".").pop(), z.n])))
  }
  gleich("M1 abgewiesen: unter ReasonDenied, nicht ReasonMissing", await zeilen({ abgewiesen: 3 }), '{"ReasonDenied":3}')
  gleich("M2 kaputt: eigener Grund ReasonManifest", await zeilen({ manifestKaputt: 2 }), '{"ReasonManifest":2}')
  gleich("M3 fehlt am Tor: weiter ReasonMissing", await zeilen({ manifest: 1 }), '{"ReasonMissing":1}')

  const modul = JSON.parse(readFileSync(new URL("../../module.json", import.meta.url), "utf8"))
  const en = JSON.parse(readFileSync(new URL("../../lang/en.json", import.meta.url), "utf8"))
  const schluessel = "BENEOS.Stream.Umstellung.ReasonManifest"
  const fehler = []
  for (const { lang, path } of modul.languages) {
    const wert = JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"))[schluessel]
    if (typeof wert !== "string" || !wert.trim()) fehler.push(`${lang} fehlt`)
    else if (/[–—]/.test(wert)) fehler.push(`${lang} Gedankenstrich`)
    else if (lang !== "en" && wert === en[schluessel]) fehler.push(`${lang} unuebersetzt`)
  }
  gleich(`M4 Sprachen: ${schluessel} in allen ${modul.languages.length} Dateien`, fehler.join(", "), "")
}

abschnitt("Abbruchmeldung in allen Sprachen (stre-T-837)")
{
  const { readFileSync } = await import("node:fs")
  const modul = JSON.parse(readFileSync(new URL("../../module.json", import.meta.url), "utf8"))
  const en = JSON.parse(readFileSync(new URL("../../lang/en.json", import.meta.url), "utf8"))
  const schluessel = "BENEOS.Stream.Umstellung.Stopped"
  const fehler = []
  for (const { lang, path } of modul.languages) {
    const wert = JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"))[schluessel]
    if (typeof wert !== "string" || !wert.trim()) fehler.push(`${lang} fehlt`)
    else if (/[–—]/.test(wert)) fehler.push(`${lang} Gedankenstrich`)
    else if (!wert.includes("{count}")) fehler.push(`${lang} ohne {count}`)
    else if (lang !== "en" && wert === en[schluessel]) fehler.push(`${lang} unuebersetzt`)
  }
  gleich(`S1 Sprachen: ${schluessel} in allen ${modul.languages.length} Dateien`, fehler.join(", "), "")
}

abschnitt("Stil: eigener Grund und eigene Schriftfarben (stre-T-1377)")
{
  // Die Kontrastwerte misst der Browser. Hier steht nur, dass das Fenster sich
  // nicht auf die Vererbung verlaesst: der Foundry-Kern faerbt dd und h3 selbst.
  const { readFileSync } = await import("node:fs")
  const quelle = readFileSync(new URL("./stream-umstellung-window.mjs", import.meta.url), "utf8")
  const stil = quelle.match(/style\.textContent = `([\s\S]*?)`/)?.[1] ?? ""
  const regel = (selektor) => stil.split("}").find((r) => r.split("{")[0].split(",").some((s) => s.trim() === selektor)) ?? ""
  const farbe = (selektor) => regel(selektor).match(/(?:^|[;{\s])color:\s*var\((--bc-[a-z-]+)\)/)?.[1] ?? ""
  gleich("T1 Grund des Fensters", /background:\s*var\(--bc-bg-panel\)/.test(regel(".beneos-umstellung-window .window-content")), true)
  gleich("T2 Zahlen tragen eigene Farbe", farbe(".beneos-um-zahlen dd"), "--bc-text")
  gleich("T3 Ueberschrift traegt eigene Farbe", farbe(".beneos-um h3"), "--bc-text")
  gleich("T4 Knopf beim Ueberfahren", farbe(".beneos-um button:hover"), "--bc-text")
  gleich("T5 gesperrter Knopf sieht gesperrt aus", farbe(".beneos-um button:disabled"), "--bc-text-dim")
}

ende()
