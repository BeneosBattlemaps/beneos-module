// Wann das Cloud-Fenster eine Suche als search_query meldet (MO-206, lake-T-253).
//
// Gemeldet wird erst ab drei Zeichen (ohne Leerraum an den Raendern) oder auf
// Enter, und dieselbe Suche nur einmal. Eine kurze oder leere Eingabe und der
// Reset-Knopf lassen die alte Suchkennung verfallen, damit ein spaeterer
// Install nicht an einer Suche haengt, die nicht mehr sichtbar ist. Gefiltert,
// auf Seite 1 gesetzt und neu gezeichnet wird weiter bei jeder Eingabe.
//
// Zwei Teile:
//   M  die Regel in such-meldung.mjs, rein und ohne DOM.
//   L  der ECHTE Listener und #cleanFilters aus cloud-window-v2.mjs. Das
//      Fenster laesst sich nicht importieren; die Methoden werden mit
//      extractMethod geschnitten und in einer Klasse gefahren (Muster
//      scripts/stream/stream-hakenfehler.test.mjs). Platzhalter gibt es nur
//      fuer Render, Seitenwechsel und Formatierer, nicht fuer die Suche.
//
// Ohne Foundry, ohne Netz. Jede Probe ist im Sabotagelaeufer bewacht
// (tools/stream-sabotagen.mjs, Satz suchmeldung).
//
// Lauf: node scripts/cloud-v2/such-meldung.test.mjs

import { readFileSync } from "node:fs"
import { pruefstand } from "../../tools/lib/foundry-attrappe.mjs"
import { extractMethod } from "../../tools/lib/extract-method.mjs"

const p = pruefstand("such-meldung: Suche erst ab 3 Zeichen oder auf Enter, und nur einmal")

let regel = null
try {
  regel = await import("./such-meldung.mjs")
} catch (e) {
  console.log(`  such-meldung.mjs fehlt: ${e.message}`)
}

// ------------------------------------------------------------- M: Regel
p.abschnitt("Regel")
function frage(eingabe) {
  if (!regel) return "Modul fehlt"
  const r = regel.suchmeldung(eingabe)
  return { melden: r.melden, vergessen: r.vergessen }
}
const melden = (e) => { const r = frage(e); return typeof r === "string" ? r : r.melden }
const vergessen = (e) => { const r = frage(e); return typeof r === "string" ? r : r.vergessen }

p.gleich("M1 a ohne Enter: nicht melden", melden({ text: "a" }), false)
p.gleich("M2 ab ohne Enter: nicht melden", melden({ text: "ab" }), false)
p.gleich("M3 abc: melden", melden({ text: "abc" }), true)
p.gleich("M4 ab mit Enter: melden", melden({ text: "ab", perEnter: true }), true)
p.gleich("M5 leer mit Enter nach goblin: nicht melden, vergessen",
  JSON.stringify(frage({ text: "", perEnter: true, zuletzt: "goblin" })), JSON.stringify({ melden: false, vergessen: true }))
p.gleich("M6 ab mit Leerraum ohne Enter: nicht melden", melden({ text: "  ab  " }), false)
p.gleich("M7a goblin nach goblin: nicht melden", melden({ text: "goblin", zuletzt: "goblin" }), false)
p.gleich("M7b goblin nach goblin: nicht vergessen", vergessen({ text: "goblin", zuletzt: "goblin" }), false)
p.gleich("M8 gob nach goblin: melden", melden({ text: "gob", zuletzt: "goblin" }), true)
p.gleich("M9 go nach goblin: vergessen", vergessen({ text: "go", zuletzt: "goblin" }), true)

// MO-219 b6, c2: Schreibweise und Leerraum machen keine neue Suche; ein leeres
// Feld laesst die Kennung verfallen, auch wenn in diesem Reiter nichts gemeldet war.
p.gleich("M10 Goblin nach goblin: nicht melden, nicht vergessen",
  JSON.stringify(frage({ text: "Goblin", zuletzt: "goblin" })), JSON.stringify({ melden: false, vergessen: false }))
p.gleich("M11 rot  cerf nach rot cerf: nicht melden", melden({ text: "rot  cerf", zuletzt: "rot cerf" }), false)
p.gleich("M12 leer nach leerem zuletzt (anderer Reiter): vergessen", vergessen({ text: "", zuletzt: "" }), true)

// ------------------------------------------------------------- L: Listener
// M6: E, das Cloud-Fenster laesst sich nicht importieren, die Lesung liefert nur den Code, aus dem die echten Methoden geschnitten und ausgefuehrt werden.
const FENSTERQUELLE = readFileSync(new URL("./cloud-window-v2.mjs", import.meta.url), "utf8")

/** Jeder Zugriff, jeder Ruf und jedes `new` liefert ihn wieder. */
const LEER = new Proxy(function () {}, {
  get: (t, k) => (k === Symbol.toPrimitive ? () => "" : (typeof k === "symbol" || k === "then") ? undefined : LEER),
  apply: () => LEER,
  construct: () => LEER,
})
/** Der Namensbereich der Methoden: eigene Namen, dann Node, sonst LEER. */
const bereich = (eigen) => new Proxy(eigen, {
  has: (t, k) => typeof k !== "symbol",
  get: (t, k) => (k === Symbol.unscopables ? undefined : k in t ? t[k] : k in globalThis ? globalThis[k] : LEER),
  set: (t, k, v) => { t[k] = v; return true },
})

// Platzhalter fuer die privaten Namen, die der Schnitt nennt und die nicht zur
// Suche gehoeren. Fehlt einer, ist das ein frueher SyntaxError.
const PLATZHALTER = `
  #resetPagination() { this.seitenwechsel += 1 }
  #maybeAutoSwitchBmapView() { return false }
  async #renderResults() {
    this.gezeichnet += 1
    const laenge = this._textFilter.length
    await (this.warten ? this.warten(this._textFilter) : null)
    this._lastMatchCount = laenge
    return this.ergebnis
  }
  #stopQuoteCycle() {}
  #teardownVirtualization() {}
  #refreshFilterInfoIcons() {}
  #getMaxItemPrice() { return 0 }
  #formatGold() { return "" }
  #goldPosToValue() { return 0 }
  #renderPreservingSidebarScroll() {}
  static #formatCR() { return "" }
  static CR_STEPS = [0, 1]
  static CR_NO_LIMIT = 30
  static ANALYTICS_SEARCH_TTL_MS = 10 * 60 * 1000
`

// Uhr und Ereignisse gehoeren dem Test.
let wartend = new Map()
let naechsteUhr = 1
let ereignisse = []
let zufall = 0
const eigen = {
  setTimeout: (fn) => { const id = naechsteUhr++; wartend.set(id, fn); return id },
  clearTimeout: (id) => { wartend.delete(id) },
  foundry: { utils: { randomID: () => `such${++zufall}` } },
  BeneosAnalytics: {
    track: (typ, nutzlast) => { ereignisse.push({ typ, ...nutzlast }) },
    sanitize: (s, n) => String(s ?? "").slice(0, n),
  },
  suchmeldung: regel?.suchmeldung,
}

let Klasse = null
let mitVergessen = false
try {
  const listener = extractMethod(FENSTERQUELLE, "#wireSidebarListeners", { minZeilen: 3, maxZeilen: 400 })
  const reset = extractMethod(FENSTERQUELLE, "#cleanFilters", { minZeilen: 3, maxZeilen: 80 })
  const kennung = extractMethod(FENSTERQUELLE, "#analyticsSearchId", { minZeilen: 3, maxZeilen: 30 })
  let vergiss = ""
  try {
    vergiss = extractMethod(FENSTERQUELLE, "#analyticsSucheVergessen", { minZeilen: 1, maxZeilen: 30 })
      + "\n" + extractMethod(FENSTERQUELLE, "#analyticsZuletzt", { minZeilen: 1, maxZeilen: 30 })
    mitVergessen = true
  } catch (_) { /* fehlt vor dem Bau */ }
  const schliesse = extractMethod(FENSTERQUELLE, "_onClose", { minZeilen: 3, maxZeilen: 40 })
  const aufrufe = `
  verdrahte() { return this.#wireSidebarListeners() }
  reset() { return this.#cleanFilters() }
  ${mitVergessen ? "vergiss() { return this.#analyticsSucheVergessen() }" : ""}
`
  Klasse = new Function("bereich", `with (bereich) { return class BeneosCloudWindowV2 {
${listener}
${reset}
${kennung}
${vergiss}
${schliesse}
${PLATZHALTER}
${aufrufe}
} }`)(bereich(eigen))
  console.log("Schnitt ok: Listener, #cleanFilters und Platzhalter bauen eine Klasse")
} catch (e) {
  console.log(`ABBRUCH Schnitt: ${e.message}`)
  process.exit(2)
}

/**
 * Ein frisch verdrahtetes Fenster mit Eingabefeld. Das Feld sammelt jeden
 * keyup-Listener: im echten Fenster haengt nach jedem Zeichnen ohne
 * Seitenleiste einer mehr daran (L8).
 */
function fenster() {
  wartend = new Map()
  ereignisse = []
  const feld = {
    value: "",
    tasten: [],
    addEventListener(typ, fn) { if (typ === "keyup") this.tasten.push(fn) },
  }
  const f = new Klasse()
  Object.assign(f, {
    element: {
      querySelector: (s) => (s === "#beneos-search-text" ? feld : null),
      querySelectorAll: () => [],
    },
    searchMode: "creature",
    _textFilter: "",
    _lastMatchCount: 4,
    _lastCardCount: 4,
    sourceHidden: new Set(),
    biomeFilters: new Set(),
    bmapBiomeFilters: new Set(),
    gezeichnet: 0,
    seitenwechsel: 0,
  })
  f.verdrahte()
  f.feld = feld
  return f
}
const ruhe = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r)) }
/** Eine Taste im Feld, danach Ruhe fuer Mikroaufgaben. */
async function taste(f, wert, key) {
  f.feld.value = wert
  for (const fn of f.feld.tasten) fn({ key, preventDefault() {} })
  await ruhe()
}
/** Die 300 ms vergehen: jeder wartende Lauf feuert. */
async function ticke() {
  const faellig = [...wartend.values()]
  wartend = new Map()
  for (const fn of faellig) await fn()
  await ruhe()
}
const suchen = () => ereignisse.filter((e) => e.typ === "search_query")
/** goblin getippt und nach 300 ms gemeldet. */
async function goblinGemeldet() {
  const f = fenster()
  await taste(f, "goblin", "n")
  await ticke()
  return f
}

p.abschnitt("Listener")
{
  const f = fenster()
  await taste(f, "a", "a")
  await ticke()
  p.gleich("L1 a nach 300 ms: kein search_query", suchen().length, 0)
  p.gleich("L1r a nach 300 ms: einmal gefiltert und gezeichnet",
    JSON.stringify({ filter: f._textFilter, gezeichnet: f.gezeichnet, seite1: f.seitenwechsel }),
    JSON.stringify({ filter: "a", gezeichnet: 1, seite1: 1 }))
}
{
  const f = await goblinGemeldet()
  await taste(f, "goblin", "ArrowLeft")
  await ticke()
  p.gleich("L2 goblin, dann Pfeiltaste ohne Textaenderung: genau ein search_query", suchen().length, 1)
}
{
  const f = fenster()
  await taste(f, "go", "o")
  await taste(f, "go", "Enter")
  p.gleich("L3 go und Enter vor dem Ablauf: ein search_query sofort", suchen().length, 1)
}
{
  const f = await goblinGemeldet()
  await taste(f, "", "Backspace")
  await ticke()
  p.gleich("L4 goblin gemeldet, Feld geleert: alte Suchkennung verfallen", f._analyticsSearch ?? null, null)
}
{
  const f = await goblinGemeldet()
  const vorher = f.gezeichnet
  await taste(f, "goblin", "Enter")
  p.gleich("L5a goblin gemeldet, Enter ohne Textaenderung: nicht neu gezeichnet", f.gezeichnet, vorher)
}
{
  const f = await goblinGemeldet()
  await taste(f, "goblin", "Enter")
  p.gleich("L5b goblin gemeldet, Enter ohne Textaenderung: kein zweites search_query", suchen().length, 1)
}
{
  const f = await goblinGemeldet()
  let ist = "Methode fehlt"
  if (mitVergessen) {
    f.vergiss()
    ist = JSON.stringify({ suche: f._analyticsSearch ?? null, gemeldet: f._analyticsGemeldet ?? null })
  }
  p.gleich("L6a #analyticsSucheVergessen leert Suchkennung und letzte Meldung", ist, JSON.stringify({ suche: null, gemeldet: "" }))
}
{
  const f = await goblinGemeldet()
  f.reset()
  p.gleich("L6b Reset-Knopf (#cleanFilters) leert Suchkennung und letzte Meldung",
    JSON.stringify({ suche: f._analyticsSearch ?? null, gemeldet: f._analyticsGemeldet ?? "" }),
    JSON.stringify({ suche: null, gemeldet: "" }))
}
{
  const f = fenster()
  await taste(f, "go", "o")
  await ticke()
  const vorEnter = suchen().length
  const vorher = f.gezeichnet
  await taste(f, "go", "Enter")
  p.gleich("L7 go, 300 ms, dann Enter: erst Enter meldet go, genau einmal, nicht neu gezeichnet",
    JSON.stringify({ vorEnter, anzahl: suchen().length, query: suchen()[0]?.query ?? null, neu: f.gezeichnet !== vorher }),
    JSON.stringify({ vorEnter: 0, anzahl: 1, query: "go", neu: false }))
}
// Kalt-Review MO-206: Zaehlung bei doppeltem Listener, Reiterwechsel, Ablauf der Kennung.
{
  const f = fenster()
  f.verdrahte()
  await taste(f, "goblin", "Enter")
  p.gleich("L8 zweimal verdrahtet, goblin und Enter vor dem Ablauf: ein search_query mit der Zaehlung von goblin",
    JSON.stringify({ anzahl: suchen().length, result_count: suchen()[0]?.result_count ?? null }),
    JSON.stringify({ anzahl: 1, result_count: 6 }))
}
{
  const f = await goblinGemeldet()
  f.searchMode = "item"
  await taste(f, "goblin", "Enter")
  p.gleich("L9 goblin gemeldet, Reiter gewechselt, Enter: zweites search_query im neuen Reiter",
    JSON.stringify({ anzahl: suchen().length, tab: suchen()[1]?.tab ?? null }),
    JSON.stringify({ anzahl: 2, tab: "item" }))
}
{
  const f = await goblinGemeldet()
  f._analyticsSearch.ts -= 11 * 60 * 1000
  await taste(f, "goblin", "Enter")
  p.gleich("L10 goblin gemeldet, Kennung abgelaufen, Enter: zweites search_query", suchen().length, 2)
}
// MO-219: Kaltpruefung M7, Befunde c1, c2, c3, b1.
/** Ein Zeichnen, das erst auf `frei()` endet. */
function sperre() {
  let frei
  const zusage = new Promise((r) => { frei = r })
  return { zusage, frei }
}
{
  const f = fenster()
  const erste = sperre()
  const zweite = sperre()
  f.warten = (t) => (t === "goblin" ? erste.zusage : zweite.zusage)
  await taste(f, "goblin", "n")
  await ticke()
  await taste(f, "goblins", "s")
  await ticke()
  erste.frei()
  await ruhe()
  zweite.frei()
  await ruhe()
  p.gleich("L11 ueberlappende Laeufe: nur goblins, mit der Zaehlung von goblins",
    JSON.stringify(suchen().map((e) => [e.query, e.result_count])), JSON.stringify([["goblins", 7]]))
}
{
  const f = await goblinGemeldet()
  f.searchMode = "item"
  await taste(f, "", "Backspace")
  await ticke()
  p.gleich("L12 goblin gemeldet, Reiter gewechselt, Feld geleert: Suchkennung verfallen", f._analyticsSearch ?? null, null)
}
{
  const f = fenster()
  let abgelehnt = 0
  const zaehle = () => { abgelehnt += 1 }
  process.on("unhandledRejection", zaehle)
  f.warten = () => Promise.reject(new Error("Zeichnen scheitert"))
  await taste(f, "goblin", "n")
  await ticke()
  f.warten = null
  await taste(f, "goblin", "Enter")
  process.off("unhandledRejection", zaehle)
  p.gleich("L13 Zeichnen scheitert, dann Enter: neu gezeichnet, einmal gemeldet, keine lose Ablehnung",
    JSON.stringify({ abgelehnt, gezeichnet: f.gezeichnet, anzahl: suchen().length }),
    JSON.stringify({ abgelehnt: 0, gezeichnet: 2, anzahl: 1 }))
}
{
  const f = fenster()
  await taste(f, "goblin", "n")
  for (const name of ["_dropdownTimer", "_crTimer", "_goldTimer"]) f[name] = eigen.setTimeout(() => {})
  await f._onClose()
  p.gleich("L14 Fenster geschlossen: alle vier Timer abgeraeumt", wartend.size, 0)
}
{
  const f = fenster()
  const s = sperre()
  f.warten = () => s.zusage
  await taste(f, "goblin", "n")
  await ticke()
  f.element = null
  s.frei()
  await ruhe()
  p.gleich("L15 Fenster waehrend des Zeichnens geschlossen: kein search_query", suchen().length, 0)
}
{
  const f = await goblinGemeldet()
  const kennung = f._analyticsSearch?.id ?? null
  await taste(f, "Goblin", "n")
  await ticke()
  p.gleich("L16 goblin, dann Goblin: kein zweites search_query, Kennung bleibt",
    JSON.stringify({ anzahl: suchen().length, gleich: (f._analyticsSearch?.id ?? null) === kennung }),
    JSON.stringify({ anzahl: 1, gleich: true }))
}

{
  // Haengt nicht an der Zaehlreihenfolge des Platzhalters: der ueberholte
  // Enter-Lauf darf "go" nicht als Enter-Suche melden.
  const f = fenster()
  const s = sperre()
  f.warten = (t) => (t === "goblin" ? s.zusage : null)
  await taste(f, "goblin", "Enter")
  await taste(f, "go", "o")
  await ticke()
  s.frei()
  await ruhe()
  p.gleich("L11b goblin und Enter, waehrend des Zeichnens go: kein search_query", suchen().length, 0)
}
{
  const f = fenster()
  f.verdrahte()
  f.warten = () => Promise.reject(new Error("Zeichnen scheitert"))
  // Am Stand ohne Fix bleibt die Ablehnung lose und risse den Pruefstand mit.
  const still = () => {}
  process.on("unhandledRejection", still)
  await taste(f, "goblin", "Enter")
  process.off("unhandledRejection", still)
  p.gleich("L17 zweimal verdrahtet, Zeichnen scheitert: kein search_query", suchen().length, 0)
}
{
  const f = fenster()
  f.ergebnis = false
  await taste(f, "goblin", "n")
  await ticke()
  p.gleich("L18 Zeichnen loest mit false auf: kein search_query", suchen().length, 0)
}
{
  // Der echte #renderResults im Maps-Reiter.
  const zeichne = extractMethod(FENSTERQUELLE, "#renderResults", { minZeilen: 3, maxZeilen: 40 })
  const Maps = new Function("bereich", `with (bereich) { return class {
  #raeumenAnstossen() {}
  #showLoading() {}
  #hideLoading() {}
  zeichne() { return this.#renderResults(["results"]) }
${zeichne}
} }`)(bereich({ requestAnimationFrame: (fn) => fn(), console: { warn() {} } }))
  const m = new Maps()
  m.searchMode = "bmap"
  m.render = () => Promise.reject(new Error("Zeichnen scheitert"))
  p.gleich("L19 Maps-Reiter: gescheitertes Zeichnen loest mit false auf", await m.zeichne(), false)
}

p.ende()
