/**
 * whats-new-fenster.test.mjs - zeigt das Update-Fenster neue Spells mit
 * echtem Namen, als Platte mit eigenem Takt, und wartet es nur dann auf den
 * Katalog, wenn es ihn braucht? Seit MO-177 (modu-T-177).
 *
 * ANLASS. Der Server schickt fuer Spells den Ordnernamen als Namen
 * ("0163_fracture_focus"), und die Kacheln poppen wie alle anderen im Takt
 * von 500 ms. Plan MO-177 v4: Namensregel fuer alle Arten, Spell-Platte mit
 * Aufbau, Takt mit Deckel 8 s und Boden 0,4 s, Abbruch per Klick auf eine
 * freie Flaeche, Warten auf den Katalog nur bei Spells.
 *
 * Geladen wird der echte Fenstercode unter der Foundry-Attrappe
 * (tools/lib/foundry-attrappe.mjs). Handlebars gibt es in Node nicht; das
 * Template wird nur als Text geprueft, und diese Proben tragen das Praefix
 * [Dokument]. Das Verhalten der Platte pruefen K1p und spell-plate.test.mjs.
 *
 * REIHENFOLGE. Die Proben an present() (W) laufen zuletzt und in fester
 * Folge. Jeder Abruf hat eine gestellte Antwort: ein gescheiterter Abruf
 * setzte im Dienst liveBlockedForSession, und jede spaetere W-Probe saehe
 * dann null statt Karte.
 *
 * Aufruf: node scripts/cloud-v2/home/whats-new-fenster.test.mjs
 */
import { readFileSync } from "node:fs"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"
import { pruefstand, installiereFoundry, netz, nimmAbrufe } from "../../../tools/lib/foundry-attrappe.mjs"

const HIER = dirname(fileURLToPath(import.meta.url))
const REPO = join(HIER, "..", "..", "..")
const { gleich, struktur, dokument, abschnitt, ende } = pruefstand("MO-177: Update-Fenster, Spellnamen, Platte, Takt, Abbruch, Warten")

installiereFoundry({
  einstellungen: {
    "beneos-whatsnew-enabled": true,
    "beneos-cloud-foundry-id": "",
    "beneos-whatsnew-anon-seen-at": 0
  }
})
game.beneos = {}
const { BeneosWhatsNewWindow } = await import("./whats-new-window.mjs")

// ----------------------------------------------------------------- Helfer

const katalogEintrag = (name, school, level) => ({ name, properties: { school, level } })

function spell(key, name = key) {
  return { key, name, type: "spell", owned: true, thumbnailUrl: "" }
}

/** Kontext fuer eine Karte mit diesen Eintraegen und diesem Spell-Katalog. */
async function kontext(items, spellKatalog = null) {
  game.beneos = spellKatalog
    ? { databaseHolder: { getAll: (t) => (t === "spell" ? structuredClone(spellKatalog) : {}) } }
    : {}
  const win = new BeneosWhatsNewWindow({ loggedIn: false, patreon: { items, overflow: 0 }, shop: { items: [], overflow: 0 } })
  return win._prepareContext()
}

const eintraege = (ctx) => ctx.groups.flatMap((g) => g.items)
const gruppe = (ctx, typ) => eintraege(ctx).filter((e) => e.type === typ)
const abstaende = (liste) => liste.slice(1).map((e, i) => e.delay - liste[i].delay)

function spellsMitKatalog(n) {
  const items = [], katalog = {}
  for (let i = 0; i < n; i++) {
    const key = `0${100 + i}_probe_spell_${i}`
    items.push(spell(key))
    katalog[key] = katalogEintrag(`Probe Spell ${i}`, "Evocation", String(i % 10))
  }
  return { items, katalog }
}

// ------------------------------------------------------------------- Name
abschnitt("Name")
{
  const ctx = await kontext([spell("0163_fracture_focus")], { "0163_fracture_focus": katalogEintrag("Fracture Focus", "Enchantment", "2") })
  gleich("N1 Server-Name gleich Schluessel: Katalogname auf der Kachel und als data-entry-name", gruppe(ctx, "spell")[0]?.name, "Fracture Focus")
}
{
  const ctx = await kontext([spell("0163_fracture_focus")], null)
  gleich("N2 ohne Katalog: Name aus dem Schluessel", gruppe(ctx, "spell")[0]?.name, "Fracture Focus")
}
{
  const ctx = await kontext([spell("0163_fracture_focus", "Fracture Focus!")], { "0163_fracture_focus": katalogEintrag("Fracture focus", "Enchantment", "2") })
  gleich("N3 Gegenwert: ein echter Server-Name bleibt", gruppe(ctx, "spell")[0]?.name, "Fracture Focus!")
}
{
  const items = [
    { key: "ruined_keep", name: "Ruined Keep", type: "battlemap", owned: true, thumbnailUrl: "https://x/k.webp" },
    { key: "0012_ogre", name: "Ogre Brute", type: "token", owned: true, thumbnailUrl: "" },
    { key: "0044_flame_tongue", name: "Flame Tongue", type: "item", owned: true, thumbnailUrl: "" }
  ]
  const ctx = await kontext(items, {})
  gleich("N4 Gegenwert: Battlemap, Kreatur und Loot byte-gleich",
    JSON.stringify(eintraege(ctx).map((e) => e.name)), JSON.stringify(["Ruined Keep", "Ogre Brute", "Flame Tongue"]))
}
{
  // Der Katalog wird je Typ geklont; mit echtem Server-Namen braucht ihn nur der Spell.
  const gelesen = []
  game.beneos = { databaseHolder: { getAll: (t) => { gelesen.push(t); return {} } } }
  const items = [
    { key: "ruined_keep", name: "Ruined Keep", type: "battlemap", owned: true, thumbnailUrl: "https://x/k.webp" },
    { key: "0163_fracture_focus", name: "0163_fracture_focus", type: "spell", owned: true, thumbnailUrl: "" }
  ]
  const win = new BeneosWhatsNewWindow({ loggedIn: false, patreon: { items, overflow: 0 }, shop: { items: [], overflow: 0 } })
  await win._prepareContext()
  gleich("N5 Battlemap mit Server-Namen: ihr Katalog wird nicht gelesen, der Spell-Katalog schon",
    `${gelesen.includes("bmap")}|${gelesen.includes("spell")}`, "false|true")
}

// ------------------------------------------------------------------- Takt
abschnitt("Takt")
{
  const { items, katalog } = spellsMitKatalog(3)
  gleich("T1 3 Spells mit Platte: je 1000 ms", JSON.stringify(abstaende(gruppe(await kontext(items, katalog), "spell"))), JSON.stringify([1000, 1000]))
}
{
  const { items, katalog } = spellsMitKatalog(10)
  const ab = abstaende(gruppe(await kontext(items, katalog), "spell"))
  gleich("T2 10 Spells mit Platte: je 800 ms", ab.every((x) => x === 800) && ab.length === 9, true)
}
{
  const { items, katalog } = spellsMitKatalog(24)
  const liste = gruppe(await kontext(items, katalog), "spell")
  const ab = abstaende(liste)
  gleich("T3 24 Spells mit Platte: je 400 ms, keiner darunter", ab.length === 23 && ab.every((x) => x === 400), true)
  gleich("T3 24 Spells: der Aufbau der Spells dauert 9,6 s", liste.at(-1).delay - liste[0].delay + 400, 9600)
}
{
  const items = [
    { key: "0012_ogre", name: "Ogre", type: "token", owned: true, thumbnailUrl: "" },
    { key: "0013_troll", name: "Troll", type: "token", owned: true, thumbnailUrl: "" },
    { key: "0044_flame_tongue", name: "Flame Tongue", type: "item", owned: true, thumbnailUrl: "" },
    { key: "0045_frost_brand", name: "Frost Brand", type: "item", owned: true, thumbnailUrl: "" }
  ]
  const ctx = await kontext(items, {})
  gleich("T4 Gegenwert: Kreaturen und Loot behalten 500 ms",
    JSON.stringify([...abstaende(gruppe(ctx, "token")), ...abstaende(gruppe(ctx, "item"))]), JSON.stringify([500, 500]))
}
{
  const { items, katalog } = spellsMitKatalog(3)
  items.splice(1, 0, spell("0999_ohne_katalog"))
  const ab = abstaende(gruppe(await kontext(items, katalog), "spell"))
  gleich("T5 Spell ohne Platte zwischen Spells mit Platte: sein Abstand ist 500 ms", ab[1], 500)
}

// ----------------------------------------------------------------- Platte
abschnitt("Platte")
{
  const ctx = await kontext([spell("0163_fracture_focus")], { "0163_fracture_focus": katalogEintrag("Fracture Focus", "Enchantment", "2") })
  const e = gruppe(ctx, "spell")[0]
  gleich("K1p Spell mit Katalogdaten: plate gesetzt, 9 Segmente", e?.plate?.spec?.segments?.length, 9)
  gleich("K1p Spell mit Katalogdaten: das SVG ist da", typeof e?.plate?.svg === "string" && e.plate.svg.startsWith("<svg"), true)
}
{
  const ctx = await kontext([spell("0999_ohne_katalog")], {})
  const e = gruppe(ctx, "spell")[0]
  struktur("K2p Spell ohne Katalogdaten: plate ist ausdruecklich null", e?.plate, null)
  struktur("K2p Spell ohne Katalogdaten: thumbnail gesetzt", !!e?.thumbnail, true)
}
{
  const ctx = await kontext([spell("a_1"), spell("a_2")], { a_1: katalogEintrag("A", "Evocation", "1"), a_2: katalogEintrag("B", "Illusion", "2") })
  const [a, b] = gruppe(ctx, "spell")
  const idsA = [...String(a?.plate?.svg).matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])
  const idsB = [...String(b?.plate?.svg).matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])
  gleich("K1p zwei Platten im Fenster: IDs verschieden", idsA.length > 0 && idsA.every((id) => !idsB.includes(id)), true)
}

// ----------------------------------------------------------------- Abbruch
abschnitt("Abbruch per Klick auf freie Flaeche")
{
  const klassen = new Set()
  const karte = { classList: { add: (k) => klassen.add(k), remove: (k) => klassen.delete(k), contains: (k) => klassen.has(k) } }
  const win = new BeneosWhatsNewWindow({ loggedIn: false, patreon: { items: [spell("x_1")], overflow: 0 }, shop: { items: [], overflow: 0 } })
  win.element = { querySelector: (s) => (s === ".bwn-card" ? karte : null), querySelectorAll: () => [] }
  const ziel = (inKnopf) => ({
    closest: (sel) => {
      if (/button|input|label|\ba\b/.test(sel)) return inKnopf ? { tagName: "BUTTON" } : null
      if (sel.includes("bwn-card")) return karte
      return null
    }
  })
  const zeitgeber = setTimeout(() => {}, 100000)
  win.spawnTimers = [zeitgeber]
  let ok = "ok"
  try { win._onRevealSkip({ target: ziel(true) }) } catch (err) { ok = `Wurf: ${err?.message ?? err}` }
  gleich("A1 Klick auf eine Kachel: kein Abbruch, Toene bleiben", `${ok}|${klassen.has("is-revealed")}|${win.spawnTimers.length}`, "ok|false|1")
  ok = "ok"
  try { win._onRevealSkip({ target: ziel(false) }) } catch (err) { ok = `Wurf: ${err?.message ?? err}` }
  gleich("A1 Klick auf freie Flaeche: is-revealed und Ton-Zeitgeber leer", `${ok}|${klassen.has("is-revealed")}|${win.spawnTimers?.length}`, "ok|true|0")
  clearTimeout(zeitgeber)
}

// --------------------------------------------------------------- Dokument
abschnitt("Template und CSS (nur Text)")
{
  const hbs = readFileSync(join(REPO, "templates", "cloud-v2", "home", "whats-new.hbs"), "utf8")
  // Zeilenenden vereinheitlicht: die Proben pruefen mehrzeilige Selektorlisten.
  const css = readFileSync(join(REPO, "css", "beneos-cloud.css"), "utf8").replace(/\r\n/g, "\n")
  dokument("Template: Zweig fuer die Platte", hbs.includes("{{#if this.plate}}"), true)
  // Der Kachelzweig, nicht irgendein Bild: die Kartenreihe oben traegt dasselbe <img>.
  dokument("Template: der alte Bildzweig bleibt", hbs.includes('{{else}}{{#if this.thumbnail}}<img src="{{this.thumbnail}}"'), true)
  const reduziert = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce) {\n  .beneos-whatsnew-window")).slice(0, 900)
  // Jede Mehrfachregel mit allen drei Teilen der Platte (Symbol, Ring, Stufe).
  dokument("CSS: reduzierte Bewegung stellt die Platten-Animationen ab", reduziert.includes(".bwn-sp-glyph, .bwn-sp-seg, .bwn-sp-badge { animation: none; }"), true)
  // Mit beiden Klassen: .bwn-pop.bwn-pop--plate ist spezifischer als .bwn-pop
  // und braechte die Einblendung sonst zurueck.
  dokument("CSS: reduzierte Bewegung nennt die Plattenkachel mit beiden Klassen", reduziert.includes(".bwn-pop.bwn-pop--plate"), true)
  dokument("CSS: Leistungsmodus stellt die Platten-Animationen ab",
    css.includes("body.beneos-perf-mode .bwn-sp-glyph,\nbody.beneos-perf-mode .bwn-sp-seg,\nbody.beneos-perf-mode .bwn-sp-badge {"), true)
  dokument("CSS: is-revealed zeigt das fertige Bild", css.includes(".bwn-card.is-revealed .bwn-pop,"), true)
  dokument("CSS: is-revealed beendet auch die Platten-Animationen",
    css.includes(".bwn-card.is-revealed .bwn-sp-glyph,\n.bwn-card.is-revealed .bwn-sp-seg,\n.bwn-card.is-revealed .bwn-sp-badge {"), true)
}

// ------------------------------------------------------- Warten (zuletzt)
abschnitt("Warten auf den Katalog (present)")

const renders = []
BeneosWhatsNewWindow.prototype.render = async function () { renders.push(this) }

function stelleServer(items) {
  netz((adresse) => {
    if (String(adresse).includes("get_whats_new")) {
      return new Response(JSON.stringify({ result: "OK", data: { serverTime: 1, patreon: { items, overflow: 0 }, shop: { items: [], overflow: 0 } } }), { status: 200 })
    }
    return undefined
  })
  nimmAbrufe()
}
const spellRoh = (key) => ({ key, name: key, type: "spell", owned: true, thumbnail_url: "" })
const ticks = (ms) => new Promise((r) => setTimeout(r, ms))

{
  // W1c: Karte ohne Spells, Katalog fehlt und kommt nie: das Fenster kommt wie heute.
  stelleServer([{ key: "0012_ogre", name: "Ogre", type: "token", owned: true, thumbnail_url: "" }])
  game.beneos = { databaseReady: new Promise(() => {}) }
  const vorher = renders.length
  const t0 = Date.now()
  const ergebnis = await BeneosWhatsNewWindow.present()
  gleich("W1c Gegenwert: ohne Spells gerendert, ohne auf den Katalog zu warten", `${ergebnis}|${renders.length - vorher}|${Date.now() - t0 < 2500}`, "true|1|true")
}
{
  // W1: Karte mit Spells, Katalog fehlt, databaseReady haelt die Probe.
  stelleServer([spellRoh("0163_fracture_focus")])
  let aufloesen
  game.beneos = { databaseReady: new Promise((r) => { aufloesen = r }) }
  const vorher = renders.length
  const lauf = BeneosWhatsNewWindow.present()
  await ticks(300)
  gleich("W1a vor der Aufloesung: render nicht gerufen", renders.length - vorher, 0)
  game.beneos.databaseHolder = { getAll: () => ({}) }
  aufloesen()
  const ergebnis = await lauf
  gleich("W1b nach der Aufloesung: render genau einmal gerufen", `${ergebnis}|${renders.length - vorher}`, "true|1")
}
{
  // W2: databaseReady lehnt ab: das Fenster rendert trotzdem.
  stelleServer([spellRoh("0163_fracture_focus")])
  const abgelehnt = Promise.reject(new Error("Katalog nicht ladbar"))
  abgelehnt.catch(() => {})
  game.beneos = { databaseReady: abgelehnt }
  const vorher = renders.length
  const ergebnis = await BeneosWhatsNewWindow.present()
  gleich("W2 databaseReady lehnt ab: render gerufen, present liefert true", `${ergebnis}|${renders.length - vorher}`, "true|1")
}
{
  // W3: die Schulsymbole werden vor dem ersten Bild geladen, aber nur mit
  // Spells. Node kennt kein Image; die Attrappe merkt sich jede Quelle und
  // meldet sofort geladen.
  const geladen = []
  globalThis.Image = class {
    set src(wert) { geladen.push(wert); queueMicrotask(() => this.onload?.()) }
  }
  stelleServer([spellRoh("0163_fracture_focus")])
  game.beneos = { databaseHolder: { getAll: () => ({}) } }
  await BeneosWhatsNewWindow.present()
  gleich("W3 mit Spells: die acht Schulsymbole vorgeladen",
    `${geladen.length}|${geladen.every((s) => /\/icons\/spell-schools\/[a-z]+\.webp$/.test(s))}`, "8|true")
  geladen.length = 0
  stelleServer([{ key: "0012_ogre", name: "Ogre", type: "token", owned: true, thumbnail_url: "" }])
  await BeneosWhatsNewWindow.present()
  gleich("W3b Gegenwert: ohne Spells kein Symbol geladen", geladen.length, 0)
  delete globalThis.Image
}

// ---------------------------------------------- Warten auf den Login (zuletzt)
// MO-177 plan-v4: Update-Fenster und Laenderdialog warten auf den Ausgang des
// Logins (game.beneos.cloud.warteAufAnmeldung), nicht auf eine Wanduhr. Gemessen
// am 17.12.: die Seite war nach ready 33,7 s blockiert, die Frist von 15 s nach
// Date.now lief dabei ab, obwohl der Server in 0,56 s geantwortet hatte.
//
// Die Proben verstellen Date.now, denn genau diese Uhr springt bei einer
// Blockade. setTimeout und performance.now bleiben echt. So ist eine Probe
// gegen den alten Kern rot, ohne 15 s zu warten. Jede solche Probe hat eine
// Schwester mit echter Uhr ("Uhr echt"): sie zeigt, dass der neue Kern auch
// ohne den Eingriff gruen ist, also seinen eigenen Weg geht.
//
// Die Cloud-Attrappe traegt die ECHTE Wartelogik (anmelde-warten.mjs), nur
// isLoggedIn und der Versuch sind gestellt.
abschnitt("Warten auf den Login (present, Laenderdialog)")

const { warteAufAnmeldung } = await import("../anmelde-warten.mjs")
const { presentCountryPrompt } = await import("../country-prompt.mjs")
const MODUL = "beneos-module"
const OGRE = { key: "0012_ogre", name: "Ogre", type: "token", owned: true, thumbnail_url: "" }

function wolke() {
  return {
    angemeldet: false,
    serverOffline: false,
    anmeldungEntschieden: undefined,
    isLoggedIn() { return this.angemeldet },
    // Ein Versuch wie BeneosCloud.loginAttempt: legt die Promise an und gibt den
    // Entscheider zurueck; true meldet zugleich isLoggedIn, wie setLoginStatus.
    beginne() {
      let aufloesen
      this.anmeldungEntschieden = new Promise((r) => { aufloesen = r })
      return (wert) => { if (wert) this.angemeldet = true; aufloesen(wert) }
    },
    warteAufAnmeldung(optionen) { return warteAufAnmeldung(this, optionen) },
  }
}

/** Date.now um `ms` vorruecken, bis der Rueckgabewert gerufen wird. */
function uhrSpringt(ms) {
  const echt = Date.now
  Date.now = () => echt() + ms
  return () => { Date.now = echt }
}

/** Den Faden `ms` synchron belegen, wie die gemessene Blockade. */
function belege(ms) {
  const t = performance.now()
  while (performance.now() - t < ms) { /* belegt */ }
}

/** Zaehlt setTimeout-Aufrufe mit genau `ms`; optional blockiert der n-te Aufruf beim Feuern. */
function zaehleSchritte(ms, { blockiereBei = 0, blockMs = 0 } = {}) {
  const echt = globalThis.setTimeout
  let n = 0
  globalThis.setTimeout = (fn, t, ...rest) => {
    if (t === ms) {
      n += 1
      if (n === blockiereBei) {
        const f = fn
        fn = (...a) => { belege(blockMs); return f(...a) }
      }
    }
    return echt(fn, t, ...rest)
  }
  return { get n() { return n }, zurueck() { globalThis.setTimeout = echt } }
}

const anfragen = { whatsNew: 0, land: 0 }
function stelleCloud() {
  netz((adresse) => {
    const a = String(adresse)
    if (a.includes("get_whats_new")) {
      anfragen.whatsNew += 1
      return new Response(JSON.stringify({ result: "OK", data: { serverTime: 1, patreon: { items: [OGRE], overflow: 0 }, shop: { items: [], overflow: 0 } } }), { status: 200 })
    }
    if (a.includes("country_prompt")) {
      anfragen.land += 1
      return new Response(JSON.stringify({ result: "OK", data: { ask: true, suggested: "DE" } }), { status: 200 })
    }
    return undefined
  })
  nimmAbrufe()
  anfragen.whatsNew = 0
  anfragen.land = 0
}

await game.settings.set(MODUL, "beneos-cloud-foundry-id", "welt-1")
game.beneos = { databaseHolder: { getAll: () => ({}) } }

/**
 * Ein Lauf von present() gegen eine Attrappe. `vorbereiten(c)` stellt den
 * Versuch, `nachStart(c)` laeuft synchron direkt nach dem Aufruf (wie der
 * Modul-Hook nach dem Hook von tours), `springMs` verstellt danach Date.now.
 */
async function fensterLauf({ vorbereiten = () => {}, nachStart = () => {}, springMs = 0, optionen } = {}) {
  stelleCloud()
  const c = wolke()
  game.beneos.cloud = c
  vorbereiten(c)
  const vorher = renders.length
  const t0 = performance.now()
  const lauf = optionen ? BeneosWhatsNewWindow.present(optionen) : BeneosWhatsNewWindow.present()
  nachStart(c)
  const zurueck = springMs ? uhrSpringt(springMs) : () => {}
  let ergebnis
  try { ergebnis = await lauf } finally { zurueck() }
  return { ergebnis, fenster: renders.length - vorher, mitKonto: renders.at(-1)?.payload?.loggedIn === true, abrufe: anfragen.whatsNew, ms: performance.now() - t0 }
}

for (const [art, springMs] of [["Uhr springt 16 s", 16000], ["Uhr echt", 0]]) {
  // W4: der gemessene Fall. Der Login kommt nach 300 ms, die Wanduhr ist
  // dabei weitergesprungen wie in der Blockade.
  const r = await fensterLauf({ vorbereiten: (c) => { const e = c.beginne(); setTimeout(() => e(true), 300) }, springMs })
  gleich(`W4 langsamer Login, ${art}: ein Fenster mit Konto`, `${r.ergebnis}|${r.fenster}|${r.mitKonto}|${r.abrufe}`, "true|1|true|1")
}
for (const [art, springMs] of [["Uhr springt 16 s", 16000], ["Uhr echt", 0]]) {
  // W5: Invariante B. Scheitert der Login, kommt kein Fenster, auch nicht das ohne Konto.
  const r = await fensterLauf({ vorbereiten: (c) => { const e = c.beginne(); setTimeout(() => e(false), 100) }, springMs })
  gleich(`W5 Login scheitert, ${art}: kein Fenster, kein Abruf`, `${r.ergebnis}|${r.fenster}|${r.abrufe}|${r.ms < 10000}`, "false|0|0|true")
}
for (const [art, springMs] of [["Uhr springt 16 s", 16000], ["Uhr echt", 0]]) {
  // W6: Invariante A. Der fetch kommt nie zurueck: Ende nach 4 Schritten plus Schlussschritt.
  const schritte = zaehleSchritte(50)
  let r
  try { r = await fensterLauf({ vorbereiten: (c) => { c.beginne() }, springMs, optionen: { loginSchritte: 4, schrittMs: 50 } }) } finally { schritte.zurueck() }
  gleich(`W6 fetch kommt nie zurueck, ${art}: Ende nach 4 Schritten und dem Schlussschritt`, `${r.ergebnis}|${r.fenster}|${r.abrufe}|${schritte.n}|${r.ms >= 200 && r.ms < 10000}`, "false|0|0|5|true")
}
{
  // W6b: dieselbe Lage, der 2. Schritt feuert 1 s zu spaet. Er zaehlt als 1.
  const schritte = zaehleSchritte(50, { blockiereBei: 2, blockMs: 1000 })
  let r
  try { r = await fensterLauf({ vorbereiten: (c) => { c.beginne() }, optionen: { loginSchritte: 4, schrittMs: 50 } }) } finally { schritte.zurueck() }
  gleich("W6b verspaeteter Schritt zaehlt als 1: Ende nach 5 Schritten, unter 10 s", `${r.ergebnis}|${r.fenster}|${schritte.n}|${r.ms < 10000}`, "false|0|5|true")
}
{
  // W7: loginAttempt hat nie begonnen. Ein Makrotakt, dann false, kein Schritt.
  const schritte = zaehleSchritte(50)
  let r
  try { r = await fensterLauf({ optionen: { loginSchritte: 4, schrittMs: 50 } }) } finally { schritte.zurueck() }
  gleich("W7 nie begonnen: false ohne einen Schritt", `${r.ergebnis}|${r.fenster}|${r.abrufe}|${schritte.n}|${r.ms < 5000}`, "false|0|0|0|true")
}
{
  // W7b: der Versuch beginnt synchron nach present(), wie der Modul-Hook nach
  // dem Hook von tours in derselben ready-Ausschuettung. Er wird nicht abgeschnitten.
  const r = await fensterLauf({ nachStart: (c) => { const e = c.beginne(); setTimeout(() => e(true), 100) }, optionen: { loginSchritte: 4, schrittMs: 50 } })
  gleich("W7b Versuch beginnt im selben Takt nach present(): ein Fenster", `${r.ergebnis}|${r.fenster}|${r.mitKonto}`, "true|1|true")
}
for (const [art, springMs] of [["Uhr springt 15 s", 15000], ["Uhr echt", 0]]) {
  // W8: eine echte Blockade von 1 s nach dem Start, danach der Login.
  const r = await fensterLauf({
    vorbereiten: (c) => { c.e = c.beginne() },
    nachStart: (c) => { setTimeout(() => { belege(1000); setTimeout(() => c.e(true), 0) }, 0) },
    springMs,
    optionen: { loginSchritte: 4, schrittMs: 50 },
  })
  gleich(`W8 Blockade 1 s, danach angemeldet, ${art}: ein Fenster`, `${r.ergebnis}|${r.fenster}|${r.mitKonto}`, "true|1|true")
}
{
  const r = await fensterLauf({
    vorbereiten: (c) => { c.e = c.beginne() },
    nachStart: (c) => { setTimeout(() => { belege(1000); setTimeout(() => c.e(false), 0) }, 0) },
    optionen: { loginSchritte: 4, schrittMs: 50 },
  })
  gleich("W8 Gegenwert: Blockade 1 s, danach gescheitert: kein Fenster", `${r.ergebnis}|${r.fenster}|${r.abrufe}`, "false|0|0")
}
{
  // W9: die harte Grenze ueber performance.now endet vor den Schritten.
  const r = await fensterLauf({ vorbereiten: (c) => { c.beginne() }, optionen: { loginSchritte: 100, schrittMs: 50, hartMs: 300 } })
  gleich("W9 harte Grenze 300 ms vor 100 Schritten: false nach 300 ms, unter 4 s", `${r.ergebnis}|${r.fenster}|${r.ms >= 300 && r.ms < 4000}`, "false|0|true")
}
{
  // W9b: die harte Grenze misst performance.now, nicht die Wanduhr. Springt
  // Date.now um 200 s (mehr als die vorgegebene Grenze von 180 s), laufen
  // trotzdem alle 4 Schritte und der Schlussschritt.
  const schritte = zaehleSchritte(50)
  let r
  try { r = await fensterLauf({ vorbereiten: (c) => { c.beginne() }, springMs: 200000, optionen: { loginSchritte: 4, schrittMs: 50 } }) } finally { schritte.zurueck() }
  gleich("W9b Uhr springt 200 s: die harte Grenze haelt nicht an, 4 Schritte und der Schlussschritt", `${r.ergebnis}|${r.fenster}|${schritte.n}`, "false|0|5")
}
{
  // W10: die Antwort kommt in einer Blockade an, die ueber den letzten Schritt
  // reicht. Ihre Kette (zwei Takte, wie Antwort und json) laeuft erst danach;
  // der Schlussschritt laesst sie vor dem Urteil zu Ende laufen.
  const r = await fensterLauf({
    vorbereiten: (c) => { c.e = c.beginne() },
    nachStart: (c) => {
      setTimeout(() => { belege(200); setTimeout(() => setTimeout(() => c.e(true), 0), 0) }, 60)
    },
    optionen: { loginSchritte: 2, schrittMs: 50 },
  })
  gleich("W10 Antwort in der Blockade ueber den letzten Schritt: ein Fenster", `${r.ergebnis}|${r.fenster}`, "true|1")
}
{
  // W12: das Netz faellt waehrend des Wartens weg (serverOffline): sofort false.
  const r = await fensterLauf({
    vorbereiten: (c) => { c.beginne() },
    nachStart: (c) => { setTimeout(() => { c.serverOffline = true }, 100) },
    optionen: { loginSchritte: 100, schrittMs: 50 },
  })
  gleich("W12 serverOffline waehrend des Wartens: false unter 3,5 s", `${r.ergebnis}|${r.fenster}|${r.ms < 3500}`, "false|0|true")
}

// Laenderdialog: dieselbe Wurzel (plan-v4 B1). DialogV2 zaehlt nur und schliesst.
let dialoge = 0
foundry.applications.api.DialogV2 = { wait: async () => { dialoge += 1; return null } }
game.i18n.lang = "en"

async function landLauf({ vorbereiten = () => {}, springMs = 0, optionen } = {}) {
  stelleCloud()
  const c = wolke()
  game.beneos.cloud = c
  vorbereiten(c)
  const vorher = dialoge
  const t0 = performance.now()
  const lauf = optionen ? presentCountryPrompt(optionen) : presentCountryPrompt()
  const zurueck = springMs ? uhrSpringt(springMs) : () => {}
  let ergebnis
  try { ergebnis = await lauf } finally { zurueck() }
  return { ergebnis, dialog: dialoge - vorher, abrufe: anfragen.land, ms: performance.now() - t0 }
}

for (const [art, springMs] of [["Uhr springt 20 s", 20000], ["Uhr echt", 0]]) {
  const r = await landLauf({ vorbereiten: (c) => { const e = c.beginne(); setTimeout(() => e(true), 300) }, springMs })
  gleich(`Z1 langsamer Login, ${art}: genau eine Laenderanfrage und ein Dialog`, `${r.ergebnis}|${r.abrufe}|${r.dialog}`, "true|1|1")
}
for (const [art, springMs] of [["Uhr springt 20 s", 20000], ["Uhr echt", 0]]) {
  const r = await landLauf({ vorbereiten: (c) => { const e = c.beginne(); setTimeout(() => e(false), 100) }, springMs })
  gleich(`Z2 Login scheitert, ${art}: keine Laenderanfrage, kein Dialog`, `${r.ergebnis}|${r.abrufe}|${r.dialog}|${r.ms < 10000}`, "false|0|0|true")
}
{
  const schritte = zaehleSchritte(50)
  let r
  try { r = await landLauf({ optionen: { loginSchritte: 4, schrittMs: 50 } }) } finally { schritte.zurueck() }
  gleich("Z3 nie begonnen: false ohne Schritt und ohne Anfrage", `${r.ergebnis}|${r.abrufe}|${r.dialog}|${schritte.n}|${r.ms < 5000}`, "false|0|0|0|true")
}

ende()
