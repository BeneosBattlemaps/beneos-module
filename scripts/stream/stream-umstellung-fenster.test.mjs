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
  [SETTING.umstellung]: "", [SETTING.umstellungRiegel]: "",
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

abschnitt("Umstellung")
{
  const w = fenster()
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

ende()
