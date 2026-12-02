/**
 * installer-testwelt.mjs
 *
 * Eine Foundry-Welt als Attrappe, damit Tests den echten Installer (`run()`)
 * und den echten Deinstaller fahren koennen. Gemeinsam genutzt von
 * szenen-update.test.mjs (MO-091) und kollisionsschutz.test.mjs (MO-095).
 *
 * Der Import setzt die Globals. Er muss deshalb VOR dem Import des Installers
 * stehen; die Tests laden den Installer mit `await import(...)` danach.
 *
 * Keine Testdatei: der Name endet nicht auf `.test.mjs`.
 */

const stub = class {}
for (const n of ["FormApplication", "Application"]) globalThis[n] = stub

/** Die Szenen der Welt, nach Kennung. */
export const welt = new Map()
/** Was der Lauf hinterlaesst: Vermerk, kopierter Berichtstext, Open-Ziel. */
export const zustand = { vermerk: {}, kopiert: "", offen: null }
/** Jeder Bericht, den der Installer als Dialog oeffnet. */
export const dialoge = []
/** Jeder Abschluss des Fortschrittsfensters, in Reihenfolge. */
export const abschluss = []
/** Jede Kennung, die Scene.deleteDocuments bekam. */
export const geloescht = []
/**
 * Rueckfrage-Dialog (DialogV2.confirm): `antwort` ist, was der Kunde waehlt
 * (true, false oder null fuer "geschlossen"). `fragen` haelt je Frage den
 * Inhalt und den Zustand der Welt im Augenblick der Frage.
 */
export const rueckfrage = { antwort: null, fragen: [] }
class DialogV2Attrappe {
  static async confirm(o) {
    let updates = 0
    for (const s of welt.values()) updates += s.updates.length
    rueckfrage.fragen.push({ o, geloescht: geloescht.length, updates, szenen: welt.size })
    return rueckfrage.antwort
  }
}

globalThis.Dialog = class { constructor(o) { dialoge.push(o) } render() {} }
globalThis.foundry = { utils: { randomID: () => "x".repeat(16), mergeObject: (a, b) => ({ ...a, ...b }), duplicate: (o) => JSON.parse(JSON.stringify(o)), escapeHTML: (s) => String(s) }, applications: { api: { ApplicationV2: stub, HandlebarsApplicationMixin: (c) => c, DialogV2: DialogV2Attrappe } } }
globalThis.game = {
  settings: {
    get: (_m, k) => (k === "battlemap-installs" ? zustand.vermerk : null),
    set: async (_m, k, v) => { if (k === "battlemap-installs") zustand.vermerk = v },
  },
  i18n: { has: () => false, localize: (k) => k, format: (k, d) => `${k}|${d?.names ?? ""}` },
  scenes: { get: (id) => welt.get(id) || null },
  // Der Deinstaller sucht die Sammlung ueber documentName. Ohne diesen Eintrag
  // ueberspringt er jede Sammlung, und ein Test auf ihn waere immer gruen.
  collections: { get: (n) => (n === "Scene" ? { get: (id) => welt.get(id) || null } : null) },
  system: { id: "dnd5e" },
}
globalThis.Hooks = { on() {}, once() {}, callAll() {} }
// Leer: ohne `RegionBehavior.dataModels` laesst #regionVerhaltenSaeubern
// (stream-beta) jede Region unberuehrt. Fehlt CONFIG ganz, bricht der Zugriff
// mit ReferenceError ab, `CONFIG?.` schuetzt davor nicht (MO-096).
globalThis.CONFIG ??= {}
globalThis.ui ={ notifications: { info() {}, warn() {}, error() {} } }
globalThis.window = globalThis
globalThis.document = { createElement: () => ({ style: {}, appendChild() {}, setAttribute() {} }), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, head: { appendChild() {} }, body: { appendChild() {} } }
Object.defineProperty(globalThis, "navigator", { configurable: true, value: { clipboard: { writeText: async (t) => { zustand.kopiert = t } } } })

export const fortschritt = new Proxy({
  markCompleted(o) { abschluss.push(["markCompleted", o]) },
  markCompletedWithIssues(o) { abschluss.push(["issues", o]) },
  markFailed(m) { abschluss.push(["failed", m]) },
  setOpenScene(id) { zustand.offen = id },
}, { get: (t, k) => (k in t ? t[k] : (k === "then" ? undefined : () => {})) })

/** Das echte Fenstermodul setzt sich beim Import selbst als Global; das hier stellt die Attrappe wieder her. */
export function setzeFortschritt() {
  globalThis.BeneosBattlemapInstallProgress = { open: async () => fortschritt }
}
setzeFortschritt()
globalThis.FilePicker = { createDirectory: async () => ({}), upload: async (_s, dir, file) => ({ path: `${dir}/${file.name}` }), browse: async () => ({ files: [], dirs: [] }) }

const FELDER = ["tokens", "tiles", "walls", "lights", "sounds", "notes", "drawings", "regions", "templates"]

/**
 * Eine Szene der Welt. `flag` ist der Merker packEmbedIds oder null.
 * `updates` sammelt jedes update(), `thumbs` jedes createThumbnail().
 */
export function weltSzene(id, name, flag, { thumb = "x.webp" } = {}) {
  const s = { id, name, thumb, flags: { "beneos-module": flag ? { packEmbedIds: flag } : {} }, updates: [], thumbs: 0,
    getFlag(m, k) { return this.flags?.[m]?.[k] },
    async setFlag(m, k, v) { this.flags[m] ??= {}; this.flags[m][k] = v },
    async update(u) { this.updates.push(u); if (u.name !== undefined) this.name = u.name; if (u.thumb !== undefined) this.thumb = u.thumb },
    async createThumbnail() { this.thumbs += 1; return { thumb: "neu.webp" } },
    async deleteEmbeddedDocuments() {}, async updateEmbeddedDocuments() {}, async createEmbeddedDocuments() {} }
  for (const f of FELDER) s[f] = []
  return s
}

/** Scene.createDocuments; `stapelWirft` laesst den Stapelaufruf werfen, wie Foundry bei einem kaputten Dokument. */
export const sceneSchalter = { stapelWirft: false }
globalThis.Scene = class {
  static documentName = "Scene"
  static async createDocuments(arr) {
    if (sceneSchalter.stapelWirft && arr.length > 1) throw new Error("batch failed")
    return arr.map(d => { const s = weltSzene(d._id, d.name, null); welt.set(d._id, s); return s })
  }
  static async deleteDocuments(ids) {
    for (const id of ids) { geloescht.push(id); welt.delete(id) }
    return ids
  }
}

/** Ein ZIP-Eintrag mit JSON-Inhalt. */
export const enc = (o) => () => new TextEncoder().encode(JSON.stringify(o))

/** Fuehrt `fn` ohne Konsolenausgabe aus. */
export async function still(fn) {
  const alt = { warn: console.warn, debug: console.debug, log: console.log, error: console.error }
  console.warn = console.debug = console.log = console.error = () => {}
  try { return await fn() } finally { Object.assign(console, alt) }
}

/** Leert alles, was ein Lauf hinterlaesst. Welt und Vermerk setzt der Test selbst. */
export function leeren() {
  welt.clear(); abschluss.length = 0; dialoge.length = 0; geloescht.length = 0
  zustand.kopiert = ""; zustand.offen = null; zustand.vermerk = {}
  sceneSchalter.stapelWirft = false
  rueckfrage.antwort = null; rueckfrage.fragen.length = 0
  setzeFortschritt()
}
