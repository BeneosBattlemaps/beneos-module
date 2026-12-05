/**
 * DAS VORWAERMEN WARTET NICHT AUF DAS INTRO (stre-T-858, Weg A).
 *
 * Gemessen auf 30003: solange das Intro "How Beneos streaming works now"
 * offen stand, blieb der Zustandscache leer, auch im ersten Bau von
 * stre-T-858. Das Intro erscheint beim ersten Start je Welt und nach jedem
 * Wechsel des Installationsmodus (`stream-settings.mjs` setzt `introSeen`
 * dann zurueck). Seit Weg A steht `explainOnce` hinter `beimWeltstart` und
 * dem ersten Vorwaermen; die Speicherzusage folgt weiter direkt dem Intro.
 *
 * Eigener Satz, weil er den echten ready-Behandler mit frischem Modulzustand
 * braucht: in `stream-warmlauf.test.mjs` ist der Cache zu diesem Zeitpunkt
 * laengst gewaermt.
 *
 * Bewacht im Sabotagelaeufer (`tools/stream-sabotagen.mjs`, Satz
 * `warmlauf-intro`).
 *
 * Lauf:  node scripts/stream/stream-warmlauf-intro.test.mjs
 */

import { pruefstand, installiereFoundry, haken, netz } from "../../tools/lib/foundry-attrappe.mjs"

const p = pruefstand("stream-warmlauf-intro: Vorwaermen bei offenem Intro")

const { SETTING } = await import("./stream-settings.mjs")
installiereFoundry({ einstellungen: {
  [SETTING.mode]: true, [SETTING.key]: "pk_warmlauf_intro_attrappe", [SETTING.base]: "https://gate.beneos.stream",
  [SETTING.installMode]: "stream", [SETTING.introSeen]: false,
} })
globalThis.game.settings.registerMenu = () => {}
globalThis.HTMLElement ??= class HTMLElement {}
globalThis.HTMLVideoElement ??= class HTMLVideoElement {}
netz(() => new Response("nicht da", { status: 404 }))

const szene = { id: "a", _source: {}, tokens: [], tiles: [], notes: [] }
globalThis.game.scenes = Object.assign([szene], { size: 1, get: (id) => (id === "a" ? szene : undefined) })

// Das Intro bleibt offen: der Spielleiter liest noch.
let introGezeigt = 0
const nieZu = () => { introGezeigt++; return new Promise(() => {}) }
globalThis.foundry.applications.api.DialogV2 = { prompt: nieZu, confirm: nieZu, wait: nieZu }

const O = await import("./stream-offline.mjs")
await import("./beneos-stream.mjs")

const ready = haken.liste.find((h) => h.name === "ready" && String(h.fn).includes("weltstartStream"))?.fn
p.gleich("vor dem Weltstart ist nichts gewaermt", O.warmlaufFertig?.() ?? "fehlt", false)
ready?.()
// Der Weltstart laeuft ohne Abwarten weiter, bis er am offenen Intro steht.
for (let i = 0; i < 50 && !(O.warmlaufFertig?.()); i++) await new Promise((r) => setTimeout(r, 20))

p.gleich("Vorbedingung: das Intro steht offen", introGezeigt, 1)
p.gleich("das Vorwaermen laeuft, waehrend das Intro offen ist", O.warmlaufFertig?.() ?? "fehlt", true)

p.ende()
