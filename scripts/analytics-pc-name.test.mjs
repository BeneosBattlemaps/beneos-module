// Prueft, dass die Kampf-Telemetrie keine Figur beim Namen nennt (MO-158,
// MO-232).
//
// MO-158: Spielercharaktere gehen als "player-character" hinaus, auch wenn ihr
// System sie "hero" oder "pc" nennt und der GM sie fuehrt.
// MO-232: eine Figur, die weder Beneos-Asset noch Spielercharakter ist, geht als
// genau "npc" hinaus. Bis dahin ging ihr gekuerzter Name mit, also alles, was ein
// Spielleiter selbst benannt hat. Der Wert "npc" ist mit dem Server abgestimmt
// (clou-T-1433).
//
// Die zehn PC-Typen stehen hier ausgeschrieben, wie PC_ACTOR_TYPES sie fuehrt;
// faellt einer aus der Liste, wird die Probe rot und die Aenderung sichtbar.
// Alle Namen sind erfunden.
//
// Ohne Foundry, ohne Netz. Aufruf aus der Wurzel: node scripts/analytics-pc-name.test.mjs

import { pruefstand } from "../tools/lib/foundry-attrappe.mjs"

// Foundry-Globale fuer die Importkette, Muster analytics-scene-pack.test.mjs.
Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true })
globalThis.ui = { notifications: { info() {}, warn() {}, error() {} } }
const knoten = () => ({
  style: {}, dataset: {}, classList: { add() {}, remove() {}, contains: () => false },
  appendChild() {}, setAttribute() {}, addEventListener() {}, remove() {},
  querySelector: () => null, querySelectorAll: () => [], textContent: "", innerHTML: "",
})
globalThis.document = {
  createElement: knoten, createTextNode: knoten, head: knoten(), body: knoten(),
  querySelector: () => null, querySelectorAll: () => [], addEventListener() {},
}
globalThis.window = globalThis
globalThis.MutationObserver = class { observe() {} disconnect() {} }
globalThis.ResizeObserver = class { observe() {} disconnect() {} }
class Leer { constructor() {} static get defaultOptions() { return {} } }
for (const name of ["FormApplication", "Application", "Dialog", "FilePicker", "Actor", "Item", "Scene", "Token"]) {
  if (globalThis[name] === undefined) globalThis[name] = Leer
}
globalThis.Hooks = { on() {}, once() {}, callAll() {}, call() {} }
globalThis.CONFIG = {}
globalThis.foundry = {
  applications: { api: { ApplicationV2: Leer, HandlebarsApplicationMixin: (B) => B }, instances: {} },
  utils: {},
}
globalThis.game = { settings: { get: () => undefined }, i18n: { localize: (k) => k }, scenes: { get: () => null } }
// BeneosUtility.getToken sucht den Token auf der Leinwand; hier liegt keiner.
globalThis.canvas = { tokens: { placeables: [] } }

const { BeneosAnalytics } = await import("./beneos_analytics.js")

const PC_TYPEN = ["character", "player", "playercharacter", "pc", "hero", "protagonist", "vampire", "mortal", "werewolf", "mage"]
const NAME = "Aria Moonwhisper"
const kampfer = (type, hasPlayerOwner = false) => ({ actor: { type, hasPlayerOwner, name: NAME } })
const schluessel = (combatant) => JSON.stringify(BeneosAnalytics._combatRosterKey(combatant))
const OHNE_NAMEN = JSON.stringify({ key: "npc", beneos: false })
const alsSpieler = JSON.stringify("player-character")

const p = pruefstand("Kampf-Telemetrie ohne Figurennamen")

p.gleich("P1 jeder PC-Typ ohne Spielerbesitz geht als player-character",
  PC_TYPEN.filter((typ) => schluessel(kampfer(typ)) !== alsSpieler).join(","), "")
p.gleich("P2 Gross- und Kleinschreibung des Typs aendert nichts",
  ["Hero", "PC", "PlayerCharacter", "CHARACTER"].filter((typ) => schluessel(kampfer(typ)) !== alsSpieler).join(","), "")
p.gleich("G1 ein NPC mit Spielerbesitz bleibt player-character", schluessel(kampfer("npc", true)), alsSpieler)

p.gleich("N1 ein fremder NSC geht als npc, ohne Namen", schluessel(kampfer("npc")), OHNE_NAMEN)
p.gleich("N2 ein unbekannter Actor-Typ geht als npc, ohne Namen", schluessel(kampfer("warbeast")), OHNE_NAMEN)
p.gleich("N3 ein Actor ohne Typ geht als npc, ohne Namen", schluessel(kampfer(undefined)), OHNE_NAMEN)
p.gleich("N4 ein Kaempfer ohne Actor geht als npc, ohne Namen", schluessel({ name: NAME }), OHNE_NAMEN)

const beneos = { actor: { type: "npc", name: NAME, flags: { world: { beneos: { tokenKey: "184-rot_cerf" } } } } }
p.gleich("B1 eine Beneos-Kreatur behaelt ihren Katalogschluessel", schluessel(beneos),
  JSON.stringify({ key: "184-rot_cerf", beneos: true }))

// Am Ende der Strecke: das Ereignis, das wirklich hinausgeht.
const gesendet = []
BeneosAnalytics.track = (typ, daten) => gesendet.push([typ, daten])
game.combat = { id: "k1", round: 1 }
BeneosAnalytics.combatantAdded({ id: "a", combat: game.combat, ...beneos })
BeneosAnalytics.combatantAdded({ id: "b", combat: game.combat, ...kampfer("npc") })
BeneosAnalytics.combatantAdded({ id: "c", combat: game.combat, name: "Borin Stonehand" })
BeneosAnalytics.combatEnded({ id: "k1", round: 3 })
const nutzlast = JSON.stringify(gesendet)
p.gleich("E1 combat_encounter wird gesendet", gesendet.map(([typ]) => typ).join(","), "combat_encounter")
p.gleich("E2 die Nutzlast traegt keinen Figurennamen", /aria|moonwhisper|borin|stonehand/i.test(nutzlast), false)
p.gleich("E3 beide fremden Figuren stehen zusammen unter npc",
  (gesendet[0]?.[1]?.roster ?? []).find((z) => z.k === "npc")?.n, 2)

p.abschnitt("Rueckstau aus einer frueheren Fassung")

// Ein Stapel, den eine Fassung vor MO-232 in localStorage gesichert hat, traegt
// die gekuerzten Namen noch. Gemessen wird, was wirklich hinausgeht: der Koerper
// der Anfrage nach start().
delete BeneosAnalytics.track
window.addEventListener = () => {}
Object.assign(game, { user: { isGM: true }, modules: { get: () => undefined }, world: { id: "w" }, users: [] })
game.settings = { get: (_modul, name) => (name === "beneos-cloud-foundry-id" ? "fid" : undefined), set: async () => {} }

async function nachsenden(ablage) {
  const koerper = []
  let speicher = ablage
  Object.defineProperty(globalThis, "localStorage", {
    value: { getItem: () => speicher, setItem: (_k, v) => { speicher = v }, removeItem: () => { speicher = null } },
    configurable: true,
  })
  globalThis.fetch = async (_url, anfrage) => { koerper.push(anfrage.body); return { ok: true } }
  Object.assign(BeneosAnalytics, { queue: [], _started: false, _flushing: false })
  await BeneosAnalytics.start()
  await new Promise((fertig) => setImmediate(fertig))
  return { text: koerper.join(""), ereignisse: koerper.flatMap((k) => JSON.parse(k).events), speicher }
}

const kampf = (payload) => ({ event_type: "combat_encounter", ts: 1, payload })
const zeile = (k, n, r) => ({ k, n, r })

const alt = await nachsenden(JSON.stringify([
  kampf({
    beneos: [{ a: "184-rot_cerf", r: 2 }],
    roster: [zeile("old_marla", 1, 5), zeile("184-rot_cerf", 1, 2), zeile("cave_bear", 2, 3), zeile("player-character", 4, 3)],
  }),
  { event_type: "world_open", ts: 2, payload: { system_id: "dnd5e" } },
]))
p.gleich("R1 kein frei vergebener Name geht hinaus", /marla|cave_bear/.test(alt.text), false)
p.gleich("R2 fremde Eintraege fallen unter npc zusammen, Katalog und Spieler bleiben",
  JSON.stringify(alt.ereignisse[0]?.payload?.roster),
  JSON.stringify([zeile("npc", 3, 5), zeile("184-rot_cerf", 1, 2), zeile("player-character", 4, 3)]))
p.gleich("R3 andere Ereignisse bleiben unberuehrt",
  JSON.stringify(alt.ereignisse[1]), JSON.stringify({ event_type: "world_open", ts: 2, payload: { system_id: "dnd5e" } }))

const ohneListe = await nachsenden(JSON.stringify([kampf({ roster: [zeile("201-grim_wolf", 1, 1)] })]))
p.gleich("R4 ohne Beneos-Liste im Ereignis ist jeder Schluessel im Zweifel npc",
  JSON.stringify(ohneListe.ereignisse[0]?.payload?.roster), JSON.stringify([zeile("npc", 1, 1)]))

const schief = await nachsenden(JSON.stringify([kampf({ roster: "old_marla" }), kampf({ roster: ["cave_bear", null] })]))
p.gleich("R5 ein Roster in fremder Form traegt keinen Namen hinaus", /marla|cave_bear/.test(schief.text), false)
p.gleich("R6 und wird trotzdem gesendet", schief.ereignisse.filter((e) => e.event_type === "combat_encounter").length, 2)

const kaputt = await nachsenden('[{"event_type":"combat_encounter","payload":{"roster":[{"k":"old_marla"')
p.gleich("R7 aus einem unlesbaren Backup geht nichts hinaus", /marla/.test(kaputt.text), false)

p.ende()
