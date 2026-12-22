/**
 * stream-dialog-icons.test.mjs: keine Rueckfrage des Streamteils zeigt ein
 * Icon neben ihrer Beschriftung, und Intro und Offline-Rueckfrage laufen im
 * Beneos-Bestaetigungsdialog. Seit stre-T-868.
 *
 * WARUM. `DialogV2.confirm` und `prompt` setzen von sich aus ein Icon vor Ja,
 * Nein und OK (Foundry v13 dialog.mjs:317-341, V14 :348-372). Die
 * Betreiberregel verbietet ein Icon neben einer Beschriftung (Entscheid zu
 * stre-T-857 vom 05.12.2026). Ein neuer Dialog ohne `icon: ""` bringt die
 * Icons zurueck, ohne dass es jemand merkt; dieser Satz merkt es.
 *
 * Zwei Teile:
 *   Struktur:  jeder `confirm` und `prompt` unter scripts/stream gibt jedem
 *              Knopf `icon: ""` (direkt oder ueber `knopf()`), und kein V1
 *              `Dialog.confirm` oder `Dialog.prompt` ist uebrig. Die Proben
 *              tragen feste Namen; was verstoesst, steht im Wert, damit die
 *              Sabotagen sie auch nach einer Zeilenverschiebung treffen.
 *   Verhalten: Intro und Offline-Rueckfrage werden echt aufgerufen; der
 *              gestellte DialogV2 nimmt ihre Angaben auf.
 *
 * AUSNAHME, BIS ZUM MERGE VON stre-T-857: Die Ordnerdialoge in
 * stream-scene-ui.mjs bearbeitet work-stre-2 auf so/AY-20261205-b5; ihr Stand
 * liegt noch nicht auf origin. Die Ausnahme gilt nur, solange die Datei
 * keinen DialogV2-Aufruf traegt; mit dem Stand von T-857 wird sie geprueft
 * wie jede andere. Faellt mit dem Merge.
 *
 * Aufruf: node scripts/stream/stream-dialog-icons.test.mjs
 */
import { readFileSync, readdirSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { pruefstand, installiereFoundry } from "../../tools/lib/foundry-attrappe.mjs"

const { gleich, struktur, abschnitt, ende } = pruefstand("stream-dialog-icons, Rueckfragen ohne Icon neben der Beschriftung")

const wurzel = fileURLToPath(new URL("../../", import.meta.url))
const ORDNER = "scripts/stream/"
const AUSNAHMEN = new Set(["stream-scene-ui.mjs"]) // stre-T-857, faellt mit dem Merge von so/AY-20261205-b5

/* ---------- Struktur ---------- */

/** Ab der Klammer an Stelle i bis zur passenden schliessenden. */
function rumpfAb(q, i) {
  let tiefe = 0
  for (let j = i; j < q.length; j++) {
    const c = q[j]
    if ("({[".includes(c)) tiefe++
    else if (")}]".includes(c) && --tiefe === 0) return q.slice(i, j + 1)
  }
  return q.slice(i)
}

/** Ein Knopf traegt kein Icon: `knopf(` oder ein Objekt mit `icon: ""`. */
function knopfOhneIcon(rumpf, name) {
  const m = rumpf.match(new RegExp(`\\b${name}\\s*:\\s*`))
  if (!m) return false
  const rest = rumpf.slice(m.index + m[0].length)
  if (/^knopf\s*\(/.test(rest)) return true
  if (!rest.startsWith("{")) return false
  // Nur dieses Objekt: das `icon: ""` des Nachbarknopfs zaehlt nicht.
  return /\bicon\s*:\s*""/.test(rumpfAb(rest, 0))
}

const imKommentar = (q, i) => /^\s*(\*|\/\/)/.test(q.slice(q.lastIndexOf("\n", i) + 1, i))
// Gesucht wird ueber den Methodennamen, nicht ueber den Empfaenger: auch
// `D?.confirm(`, `DialogV2()?.prompt(` und jeder andere Name. `input` leitet
// Foundry an `prompt` weiter, mit demselben Icon (v13 dialog.mjs:359, V14 :390).
// Empfaenger `Dialog` ist der V1-Dialog; `window` und `globalThis` sind die
// Rueckfragen des Browsers ohne Knoepfe aus Foundry.
const AUFRUF = /(?<![\w$])([\w$]+(?:\(\))?(?:\??\.[\w$]+(?:\(\))?)*?)\??\.\s*(confirm|prompt|input)\s*\(/g
const BROWSER = new Set(["window", "globalThis"])
const gefunden = []
const mitIcon = []
const v1 = []
for (const datei of readdirSync(`${wurzel}${ORDNER}`).filter((d) => d.endsWith(".mjs") && !d.endsWith(".test.mjs")).sort()) {
  const q = readFileSync(`${wurzel}${ORDNER}${datei}`, "utf8")
  // Die Ausnahme gilt nur fuer den V1-Stand der Datei. Traegt sie einen
  // DialogV2-Aufruf (der Stand von T-857), wird sie geprueft wie jede andere.
  if (AUSNAHMEN.has(datei) && !/DialogV2/.test(q)) continue
  for (const m of q.matchAll(AUFRUF)) {
    if (imKommentar(q, m.index) || BROWSER.has(m[1])) continue
    const zeile = q.slice(0, m.index).split("\n").length
    if (m[1] === "Dialog") { v1.push(`${datei}:${zeile} Dialog.${m[2]}`); continue }
    const rumpf = rumpfAb(q, m.index + m[0].length - 1)
    gefunden.push(`${datei}:${m[2]}`)
    for (const k of m[2] === "confirm" ? ["yes", "no"] : ["ok"]) {
      if (!knopfOhneIcon(rumpf, k)) mitIcon.push(`${datei}:${zeile} ${m[2]} ${k}`)
    }
  }
}
struktur("jeder confirm und prompt unter scripts/stream gibt jedem Knopf icon \"\"", mitIcon.join(" | "), "")
struktur("kein V1-Dialog.confirm oder Dialog.prompt unter scripts/stream (setzt seine Icons selbst)", v1.join(" | "), "")
// Die Suche selbst: findet sie die beiden bekannten Aufrufe nicht mehr, ist sie
// blind geworden und waere sonst still gruen.
struktur("die Suche findet Intro und Offline-Rueckfrage",
  ["stream-intro.mjs:prompt", "stream-offline.mjs:confirm"].filter((a) => !gefunden.includes(a)).join(" | "), "")

/* ---------- Verhalten ---------- */

installiereFoundry({ einstellungen: { "beneos-stream-intro-seen": false, "beneos-stream-mode": true } })
// `can` seit MO-209: die Offline-Rueckfrage kommt nur mit SETTINGS_MODIFY.
globalThis.game.user = { isGM: true, can: () => true }
foundry.utils.escapeHTML ??= (s) => String(s)

// Was eingehaengt wird und was der Dialog bekommt, in Reihenfolge. Die Seite
// ist die Spur: was in ihr haengt, findet getElementById.
const spur = []
document.head.appendChild = (el) => { spur.push({ art: "stil", id: el?.id, text: String(el?.textContent ?? "") }) }
document.createElement = () => ({ id: "", textContent: "" })
document.getElementById = (id) => spur.find((s) => s.art === "stil" && s.id === id) ?? null
const stelle = (art, antwort) => async (angaben) => { spur.push({ art, angaben }); return antwort }

const { BESTAETIGUNG, knopf, INHALT, dialogStil } = await import("./stream-dialog.mjs")

abschnitt("Baustein")
gleich("knopf() setzt icon leer und behaelt die Angaben",
  JSON.stringify(knopf({ label: "Later", default: false })), JSON.stringify({ label: "Later", default: false, icon: "" }))
gleich("die Klassenliste traegt beneos-cloud-app und beneos-confirm",
  BESTAETIGUNG.includes("beneos-cloud-app") && BESTAETIGUNG.includes("beneos-confirm"), true)
spur.length = 0
dialogStil()
dialogStil()
gleich("der Stil haengt nach zwei Rufen genau einmal", spur.filter((s) => s.art === "stil").length, 1)

/** Prueft einen Lauf auf frischer Seite: Stil vor dem Dialog, Klassen, Inhalt, Knoepfe. */
function pruefeLauf(name, art, knoepfe) {
  const dialog = spur.findIndex((s) => s.art === art)
  const stil = spur.findIndex((s) => s.art === "stil" && s.text.includes(`.${INHALT}`))
  gleich(`${name}: der Dialog wird geoeffnet`, dialog >= 0, true)
  if (dialog < 0) return
  const a = spur[dialog].angaben
  gleich(`${name}: der Stil haengt vor dem Oeffnen`, stil >= 0 && stil < dialog, true)
  gleich(`${name}: traegt beneos-confirm`, Array.isArray(a.classes) && a.classes.includes("beneos-confirm"), true)
  gleich(`${name}: traegt beneos-cloud-app`, Array.isArray(a.classes) && a.classes.includes("beneos-cloud-app"), true)
  gleich(`${name}: der Inhalt steht in ${INHALT}`, String(a.content).includes(`class="${INHALT}"`), true)
  for (const k of knoepfe) gleich(`${name}: Knopf ${k} ohne Icon`, a[k]?.icon, "")
  for (const k of knoepfe) gleich(`${name}: Knopf ${k} behaelt seine Beschriftung`, Boolean(a[k]?.label), true)
}

abschnitt("Intro (A1)")
{
  spur.length = 0
  foundry.applications.api.DialogV2 = { prompt: stelle("prompt", undefined), confirm: stelle("confirm", false) }
  const { explainOnce } = await import("./stream-intro.mjs")
  await explainOnce()
  pruefeLauf("Intro", "prompt", ["ok"])
  // `.beneos-confirm` faerbt nur `data-action="yes"` gold; der einzige Knopf
  // der Erklaerung ist ihr Hauptknopf (Betreiberentscheid 05.12.2026).
  gleich("Intro: Got it ist der Hauptknopf (action yes)", spur.find((s) => s.art === "prompt")?.angaben?.ok?.action, "yes")
}

abschnitt("Offline-Rueckfrage (A2)")
{
  spur.length = 0
  foundry.applications.api.DialogV2 = { prompt: stelle("prompt", undefined), confirm: stelle("confirm", false) }
  const { meldeFehlendenVorrat } = await import("./stream-offline.mjs")
  const karte = { name: "Pruefkarte", karte: "k1", release: "beneos_bm_0001", variant: "4k", urls: [] }
  const ergebnis = await meldeFehlendenVorrat({ stand: { fehlend: [karte] },
    heilbar: { holbar: [karte], gesperrt: [], grund: "", bytesHolbar: 1048576 } })
  gleich("Offline-Rueckfrage: Nein heisst nichts holen", ergebnis, false)
  pruefeLauf("Offline-Rueckfrage", "confirm", ["yes", "no"])
  gleich("Offline-Rueckfrage: Fetch now bleibt der Standard", spur.find((s) => s.art === "confirm")?.angaben?.yes?.default, true)
  gleich("Offline-Rueckfrage: Later bleibt Nebenknopf (nicht action yes)", spur.find((s) => s.art === "confirm")?.angaben?.no?.action !== "yes", true)
}

ende()
