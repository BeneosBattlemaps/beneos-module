/**
 * install-progress-zweimal.test.mjs (MO-104)
 *
 * Zwei Battlemap-Installationen direkt hintereinander warfen in Kundenlogs
 * "TypeError: Cannot read properties of null (reading 'offsetWidth')" aus
 * `_updatePosition` des Fortschrittsfensters.
 *
 * DIE WIRKKETTE, gelesen im Foundry-v13-Quelltext
 * (resources/app/client/applications/...):
 *
 *   1. `foundry.applications.instances` ist eine Map (_module.mjs:27, in V14
 *      ebenso). `open()` suchte das vorige Fenster mit `Object.values(...)`,
 *      und das ist bei einer Map immer leer. Das vorige Fenster blieb offen.
 *   2. Beide Fenster tragen dieselbe id. Das erste Rendern des neuen ruft
 *      `_insertElement`, und das ersetzt das Element mit dieser id im DOM
 *      (api/application.mjs:786-790). Das vorige Fenster steht weiter auf
 *      RENDERED, sein Element haengt aber nirgends mehr.
 *   3. Die erste Installation laeuft weiter und ruft `render(false)` auf ihr
 *      Fenster. Bei `height: "auto"` setzt jedes Rendern eine Position
 *      (application.mjs:558-561), also `setPosition` und `_updatePosition`.
 *   4. `_updatePosition` liest `el.parentElement.offsetWidth` (:922) und wirft.
 *
 * Das Modell unten bildet genau diese vier Stellen nach, nicht mehr. Der Rest
 * von ApplicationV2 spielt fuer den Fehler keine Rolle.
 *
 * Aufruf: node scripts/cloud-v2/install-progress-zweimal.test.mjs
 */

import { pruefstand, installiereFoundry } from "../../tools/lib/foundry-attrappe.mjs"

const { gleich, struktur, abschnitt, ende } = pruefstand("Fortschrittsfenster: zwei Installationen hintereinander (MO-104)")
installiereFoundry()

// ------------------------------------------------------------- Modell des DOM

const koerper = { kinder: [] }
function neuesElement(id) {
  return {
    id,
    parentElement: null,
    offsetWidth: 480,
    offsetHeight: 300,
    replaceWith(neu) {
      const i = koerper.kinder.indexOf(this)
      koerper.kinder[i] = neu
      neu.parentElement = koerper
      this.parentElement = null
    },
    remove() {
      const i = koerper.kinder.indexOf(this)
      if (i >= 0) koerper.kinder.splice(i, 1)
      this.parentElement = null
    },
  }
}
globalThis.document.getElementById = (id) => koerper.kinder.find((e) => e.id === id) ?? null
globalThis.document.body.append = (el) => { el.parentElement = koerper; koerper.kinder.push(el) }

// ------------------------------------------------------------- Modell von ApplicationV2

const instances = new Map()
const fehler = []

class ApplicationV2 {
  #state = 0 // RENDER_STATES: CLOSED -1, NONE 0, RENDERING 1, RENDERED 2
  #element = null
  #kette = Promise.resolve()
  constructor(options = {}) {
    this.options = { ...this.constructor.DEFAULT_OPTIONS, ...options }
    this.id = this.options.id
  }
  get element() { return this.#element }
  get rendered() { return this.#state === 2 }
  // Foundry reiht render und close je Fenster in einen Semaphor (:449, :802).
  #reihe(fn) { const p = this.#kette.then(fn); this.#kette = p.catch(() => {}); return p }
  render(options = {}) {
    if (typeof options === "boolean") options = { force: options }
    return this.#reihe(() => this.#render(options)).catch((e) => { fehler.push(e); throw e })
  }
  async #render(options) {
    const first = this.#state <= 0
    if (first && !options.force) return this // :474
    await this._prepareContext(options)
    this.#state = 1
    if (first) this.#element = neuesElement(this.id)
    await new Promise((r) => setTimeout(r, 5)) // _renderHTML, :496
    if (first) { instances.set(this.id, this); this._insertElement(this.#element) } // :509-511
    this.#state = 2
    this.setPosition({ height: "auto" }) // :558-561 mit :531
    return this
  }
  _insertElement(element) { // :786-790
    const existing = document.getElementById(element.id)
    if (existing) existing.replaceWith(element)
    else document.body.append(element)
  }
  setPosition(position) { return this._updatePosition(position) }
  _updatePosition(position) { // :916-923
    if (!this.#element) return position
    const el = this.#element
    void el.parentElement.offsetWidth
    return position
  }
  close() {
    return this.#reihe(async () => {
      if (!this.#element) { this.#state = -1; return this }
      await new Promise((r) => setTimeout(r, 5)) // Schliessanimation
      this.#element.remove()
      this.#element = null
      this.#state = -1
      instances.delete(this.id)
      return this
    })
  }
  bringToFront() {}
}
globalThis.foundry.applications.api.ApplicationV2 = ApplicationV2
globalThis.foundry.applications.instances = instances

const { BeneosBattlemapInstallProgress: Fenster } = await import("./beneos-install-progress.mjs")
const ID = Fenster.DEFAULT_OPTIONS.id

async function wirft(fn) {
  try { await fn(); return "" } catch (e) { return String(e?.message || e) }
}
async function zuruecksetzen() {
  for (const a of [...instances.values()]) await a.close()
  koerper.kinder.length = 0
  fehler.length = 0
}

// ------------------------------------------------------------- Proben

abschnitt("Zwei Installationen nacheinander")
{
  const erstes = await Fenster.open({ label: "Erste Karte", packageId: "bm_0001" })
  const zweites = await Fenster.open({ label: "Zweite Karte", packageId: "bm_0002" })
  gleich("das erste Fenster ist geschlossen", erstes.rendered, false)
  gleich("das zweite Fenster ist offen", zweites.rendered, true)
  gleich("genau ein Fortschrittsfenster im DOM", koerper.kinder.filter((e) => e.id === ID).length, 1)
  // Die erste Installation laeuft weiter und meldet Fortschritt an ihr Fenster.
  gleich("ein Rendern des ersten Fensters wirft nicht", await wirft(() => erstes.render(false)), "")
  gleich("und das zweite bleibt im DOM", zweites.element?.parentElement === koerper, true)
  await zuruecksetzen()
}

abschnitt("Zwei Installationen gleichzeitig")
{
  const [erstes, zweites] = await Promise.all([
    Fenster.open({ label: "Erste Karte", packageId: "bm_0001" }),
    Fenster.open({ label: "Zweite Karte", packageId: "bm_0002" }),
  ])
  gleich("gleichzeitig: genau ein Fenster bleibt offen", [erstes, zweites].filter((a) => a.rendered).length, 1)
  gleich("gleichzeitig: das offene ist das zweite", zweites.rendered, true)
  gleich("gleichzeitig: ein Rendern des ersten wirft nicht", await wirft(() => erstes.render(false)), "")
  await zuruecksetzen()
}

abschnitt("Gegenwert: ein einzelnes Fenster")
{
  const einziges = await Fenster.open({ label: "Eine Karte", packageId: "bm_0003" })
  gleich("ein einzelnes Fenster ist offen", einziges.rendered, true)
  gleich("ein Rendern des offenen Fensters wirft nicht", await wirft(() => einziges.render(false)), "")
  await zuruecksetzen()
}

abschnitt("Dasselbe Muster an anderen Stellen")
{
  // Das Einstellungsfenster (cloud-window-v2.mjs, _onOpenSettings) suchte
  // genauso und oeffnete sich bei jedem Klick neu. Sein Laden braucht die
  // ganze Cloud-Oberflaeche; deshalb hier als Struktur ueber alle Skripte.
  const { readdirSync, readFileSync } = await import("node:fs")
  const path = await import("node:path")
  const { fileURLToPath } = await import("node:url")
  const wurzel = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
  const MUSTER = /Object\.(values|keys|entries)\(\s*foundry\.applications\.instances/
  const treffer = []
  const laufe = (ordner) => {
    for (const e of readdirSync(ordner, { withFileTypes: true })) {
      const p = path.join(ordner, e.name)
      if (e.isDirectory()) laufe(p)
      else if (/\.m?js$/.test(e.name) && !e.name.endsWith(".test.mjs") && MUSTER.test(readFileSync(p, "utf8"))) treffer.push(path.relative(wurzel, p))
    }
  }
  laufe(wurzel)
  struktur("[Probe] das Muster erkennt Object.values auf die Map", MUSTER.test("Object.values(foundry.applications.instances ?? {})"), true)
  struktur("[Probe] die richtige Form zaehlt nicht", MUSTER.test("Array.from(foundry.applications.instances?.values?.() ?? [])"), false)
  struktur("keine Datei unter scripts/ liest die Fenster-Map mit Object.values/keys/entries", treffer.join(", "), "")
}

ende()
