// Prueft, dass die Kampf-Telemetrie keinen Spielercharakter beim Namen nennt
// (MO-158, #16 aus dem Slop-Audit 2026-12-03, rote Probe MO-108).
//
// _combatRosterKey verspricht "Player characters are NEVER named". Bis MO-158
// galt als Spielercharakter nur der Actor-Typ "character" oder ein Actor mit
// Spielerbesitz. Ein Spielercharakter aus einem System mit anderem Typ (etwa
// "hero" oder "pc"), den der GM fuehrt, ging mit gekuerztem Namen hinaus,
// obwohl PC_ACTOR_TYPES diese Typen fuer die Gruppengroesse laengst kennt.
//
// Die zehn Typen stehen hier ausgeschrieben, wie PC_ACTOR_TYPES sie fuehrt;
// faellt einer aus der Liste, wird der Test rot und die Aenderung sichtbar.
// Alle Namen sind erfunden.
//
// Ohne Foundry, ohne Netz. Aufruf aus der Wurzel: node --test scripts/analytics-pc-name.test.mjs

import { test } from "node:test"
import assert from "node:assert/strict"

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
const kampfer = (type, hasPlayerOwner = false) => ({ actor: { type, hasPlayerOwner, name: "Aria Moonwhisper" } })

test("P1: jeder PC-Typ ohne Spielerbesitz geht als player-character, nie mit Namen", () => {
  for (const typ of PC_TYPEN) {
    assert.equal(BeneosAnalytics._combatRosterKey(kampfer(typ)), "player-character", typ)
  }
})

test("P2: Gross- und Kleinschreibung des Typs aendert nichts", () => {
  for (const typ of ["Hero", "PC", "PlayerCharacter", "CHARACTER"]) {
    assert.equal(BeneosAnalytics._combatRosterKey(kampfer(typ)), "player-character", typ)
  }
})

test("G1: ein NPC mit Spielerbesitz bleibt player-character", () => {
  assert.equal(BeneosAnalytics._combatRosterKey(kampfer("npc", true)), "player-character")
})

test("G2: ein fremder NPC ohne Spielerbesitz behaelt seinen gekuerzten Namen", () => {
  assert.deepEqual(BeneosAnalytics._combatRosterKey({ actor: { type: "npc", hasPlayerOwner: false, name: "Cave Bear 2" } }),
    { key: "cave_bear", beneos: false })
})
