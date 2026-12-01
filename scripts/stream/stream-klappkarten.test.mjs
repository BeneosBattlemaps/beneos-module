/**
 * stream-klappkarten.test.mjs, stre-T-698 (Befund B1 aus stre-T-062)
 *
 * Die Klappkarten im Gegenstandsblatt und im Begleitfenster muessen ueber den
 * Abrufweg laden (`blob:`), wie jedes andere Beneos-Bild einer Oberflaeche.
 * Nur dort gibt es Vorrat, Ersatzbild bei fehlendem Recht und offline
 * (TC-PRJ-STR-283), und nur dort steht keine Toradresse im DOM.
 *
 * GEMESSEN AM 01.12.2026 auf 30003: beide Flaechen trugen die Toradresse mit
 * Schluessel im `src`. Die Ursache ist eine Reihenfolge und kein Riegel:
 *
 *  - Blatt: der Tausch in `stream-bilder.mjs` laeuft synchron im Haken
 *    `renderItemSheet5e`. `ItemSheetExtender._inject` haengt am selben Haken,
 *    wartet aber auf die Kartenliste und die Vorlage und fuegt die Karten erst
 *    danach ein. Der Tausch hat sie nie gesehen.
 *  - Begleitfenster: es haengt sein Element selbst an `document.body`, kein
 *    Flaechenhaken erreicht es (OP-PRJ-215).
 *
 * Laeuft ohne Foundry, ohne Browser, ohne Netz:
 *
 *   node scripts/stream/stream-klappkarten.test.mjs
 */
import { pruefstand, installiereFoundry, haken, netz, nimmAbrufe } from "../../tools/lib/foundry-attrappe.mjs"

const { gleich, abschnitt, ende } = pruefstand("Klappkarten ueber den Abrufweg (stre-T-698)")

const SCHLUESSEL = "pk_pruefsatz_klappkarten"
installiereFoundry({
  einstellungen: {
    "beneos-stream-mode": true,
    "beneos-stream-key": SCHLUESSEL,
    "beneos-stream-base": "https://gate.beneos.stream",
  },
})
globalThis.HTMLElement ??= class {}
// Der Begleiter haengt am selben Haken und beobachtet sein Blatt.
globalThis.ResizeObserver ??= class { observe() {} disconnect() {} }
globalThis.MutationObserver ??= class { observe() {} disconnect() {} }
globalThis.document.getElementById = () => null
globalThis.window ??= { innerWidth: 1920, innerHeight: 1080 }

const settings = await import("./stream-settings.mjs")
const bilder = await import("./stream-bilder.mjs")
const { kartenVergessen } = await import("./stream-karten.mjs")
const { ItemSheetExtender } = await import("../loot/item-sheet-extender.mjs")
const { ItemCompanion } = await import("../codex2/item-companion.mjs")

const KENNUNG = "0161_behemoths_bane"
const RELEASE = `beneos_lt_${KENNUNG}`
const LISTE = {
  karten: {
    front: { pfad: `${KENNUNG}-front.webp`, breite: 1439, hoehe: 2070, bytes: 1, sha256: "a".repeat(64) },
    back: { pfad: `${KENNUNG}-back.webp`, breite: 1439, hoehe: 2070, bytes: 1, sha256: "a".repeat(64) },
    icon: null,
  },
}
let offline = false
const webp = (kopf = {}) => new Response(new Blob([new Uint8Array([82, 73, 70, 70])], { type: "image/webp" }),
  { status: 200, headers: kopf })
netz((adresse) => {
  if (!adresse.startsWith("https://gate.beneos.stream/")) return undefined
  if (adresse.endsWith("/_karten.json")) {
    return new Response(JSON.stringify(LISTE), { status: 200, headers: { "content-type": "application/json" } })
  }
  // So antwortet der Abrufersatz ohne Verbindung oder bei Absage (stream-fetch.mjs, ersatzAntwort).
  if (offline) return webp({ "x-beneos-ersatz": "offline", "x-beneos-offline": "1" })
  return webp()
})

/** Ein Bild der Attrappe: nur Attribute, kein DOM. */
function bildElement(src) {
  const attr = new Map([["src", src]])
  return {
    nodeType: 1,
    isConnected: true,
    getAttribute: (k) => attr.get(k) ?? null,
    setAttribute: (k, v) => { attr.set(k, String(v)) },
    hasAttribute: (k) => attr.has(k),
    closest: () => null,
  }
}

/** Die Vorlagen liefern die beiden Kartenadressen, das Einfuegen legt Bilder an. */
foundry.applications.handlebars = {
  "renderTemplate": async (_pfad, ctx) => JSON.stringify([ctx.frontCard, ctx.backCard].filter(Boolean)),
}
const bilderAus = (html) => JSON.parse(html).map((src) => bildElement(src))

function stelleGegenstand() {
  const loot = {
    origin: {},
    render: {
      frontCardWebp: settings.platzhalterAdresse(RELEASE, "", `${KENNUNG}-front.webp`),
      backCardWebp: settings.platzhalterAdresse(RELEASE, "", `${KENNUNG}-back.webp`),
    },
  }
  return {
    id: "gegenstand1",
    name: "Behemoth's Bane",
    documentName: "Item",
    getFlag: (scope) => (scope === "world" ? { itemKey: KENNUNG } : loot),
  }
}

/** Ein Gegenstandsblatt mit einem Beschreibungsbild; das Einfuegen haengt Bilder an. */
function stelleBlatt(item, beschreibung) {
  const bildListe = [beschreibung]
  const wurzel = Object.assign(new globalThis.HTMLElement(), {
    nodeType: 1,
    style: {},
    // Fuer den Begleiter, der am selben Haken sein Fenster daneben setzt.
    getBoundingClientRect: () => ({ left: 0, right: 600, top: 0, width: 600, height: 800 }),
    closest: () => null,
    querySelector: () => null,
    querySelectorAll: (s) => (s === "img" ? bildListe : []),
    insertAdjacentHTML: (_ort, html) => { bildListe.push(...bilderAus(html)) },
  })
  return { sheet: { document: item, rendered: true, element: wurzel }, wurzel, bildListe }
}

const kartenAdresse = (rolle) => settings.assetUrl(RELEASE, "", `${KENNUNG}-${rolle}.webp`)
const istBlob = (el) => String(el.getAttribute("src")).startsWith("blob:")
const ohneSchluessel = (el) => !String(el.getAttribute("src")).includes(SCHLUESSEL)

async function warteBis(bedingung) {
  for (let i = 0; i < 60 && !bedingung(); i++) await new Promise((r) => setTimeout(r, 5))
}

bilder.installStreamBilder()
ItemSheetExtender.register()

// ===========================================================================
abschnitt("Gegenstandsblatt: die Karten kommen ueber den Abrufweg")
{
  kartenVergessen()
  nimmAbrufe()
  const beschreibung = bildElement(settings.assetUrl("beneos_bm_0042", "4k", "map_assets/kompass.webp"))
  const b = stelleBlatt(stelleGegenstand(), beschreibung)
  await haken.rufe("renderItemSheet5e", b.sheet, b.wurzel, {})
  await warteBis(() => b.bildListe.length === 3 && b.bildListe.every(istBlob))
  const [, vorn, hinten] = b.bildListe
  gleich("Blatt: zwei Karten eingefuegt", b.bildListe.length, 3)
  gleich("Blatt: Vorderseite ist blob:", vorn ? istBlob(vorn) : false, true)
  gleich("Blatt: Rueckseite ist blob:", hinten ? istBlob(hinten) : false, true)
  gleich("Blatt: kein Schluessel in den Karten", [vorn, hinten].every((el) => el && ohneSchluessel(el)), true)
  // Gegenwert: der zweite Durchlauf ueber die ganze Wurzel gibt das
  // Beschreibungsbild nicht frei.
  gleich("Blatt: das Beschreibungsbild bleibt blob:", istBlob(beschreibung), true)
  gleich("Blatt: drei Bilder gehalten", bilder.bilderBlobStand().eintraege, 3)
  gleich("Blatt: die Karten wurden am Tor geholt",
    nimmAbrufe().map((a) => a.adresse).filter((a) => a === kartenAdresse("front") || a === kartenAdresse("back")).length, 2)
  await haken.rufe("closeItemSheet5e", b.sheet)
  gleich("Blatt zu: alles losgelassen", bilder.bilderBlobStand().eintraege, 0)
}

// ===========================================================================
abschnitt("Halter in Reihe: ein spaeter Durchlauf verliert die Karten nicht")
{
  // Zwei Durchlaeufe desselben Fensters ueberlappen: der Haken-Durchlauf und
  // der nach dem Einfuegen. Endet der erste spaeter, darf er den Stand des
  // zweiten nicht ueberschreiben, sonst laesst ein Rerender die Karten nie los.
  const halter = { rendered: true, element: null }
  const langsam = bildElement(settings.assetUrl("beneos_bm_0042", "4k", "map_assets/langsam.webp"))
  const karteVorn = bildElement(kartenAdresse("front"))
  let loesen
  const sperre = new Promise((r) => { loesen = r })
  netz(async (adresse) => {
    if (adresse.includes("langsam")) await sperre
    return adresse.startsWith("https://gate.beneos.stream/") ? webp() : undefined
  })
  const listeEins = [langsam]
  const listeZwei = [langsam, karteVorn]
  const wurzelEins = { nodeType: 1, querySelectorAll: (s) => (s === "img" ? listeEins : []), querySelector: () => null }
  const wurzelZwei = { nodeType: 1, querySelectorAll: (s) => (s === "img" ? listeZwei : []), querySelector: () => null }
  const eins = bilder.beneosBildAusVorrat(wurzelEins, halter)
  const zwei = bilder.beneosBildAusVorrat(wurzelZwei, halter)
  setTimeout(() => loesen(), 20)
  await Promise.all([eins, zwei])
  gleich("Reihe: die Karte ist blob:", istBlob(karteVorn), true)
  // Ein Rerender ohne die Karte muss sie jetzt loslassen.
  const wurzelDrei = { nodeType: 1, querySelectorAll: (s) => (s === "img" ? [langsam] : []), querySelector: () => null }
  await bilder.beneosBildAusVorrat(wurzelDrei, halter)
  gleich("Reihe: ein Rerender ohne Karte laesst sie los", bilder.bilderBlobStand().eintraege, 1)
  bilder.bilderLoslassen?.(halter)
  gleich("Reihe: loslassen raeumt den Halter", bilder.bilderBlobStand().eintraege, 0)
  netz((adresse) => {
    if (!adresse.startsWith("https://gate.beneos.stream/")) return undefined
    if (adresse.endsWith("/_karten.json")) return new Response(JSON.stringify(LISTE), { status: 200 })
    if (offline) return webp({ "x-beneos-ersatz": "offline", "x-beneos-offline": "1" })
    return webp()
  })
}

// ===========================================================================
abschnitt("Begleitfenster: die Karten kommen ueber den Abrufweg")
{
  kartenVergessen()
  const angehaengt = []
  globalThis.document.body = { appendChild: (n) => { angehaengt.push(n) } }
  globalThis.document.createElement = () => {
    const huelle = {}
    Object.defineProperty(huelle, "innerHTML", {
      set(html) {
        const liste = bilderAus(html)
        huelle.firstElementChild = {
          nodeType: 1,
          isConnected: true,
          classList: { add() {} },
          dataset: {},
          style: {},
          addEventListener() {},
          querySelector: () => null,
          querySelectorAll: (s) => (s === "img" ? liste : []),
          remove() { this.isConnected = false },
          liste,
        }
      },
    })
    return huelle
  }
  const item = stelleGegenstand()
  const blattEl = { getBoundingClientRect: () => ({ right: 0, top: 0, height: 100 }), closest: () => null, style: {} }
  const begleiter = new ItemCompanion({ document: item }, item)
  await begleiter._render(blattEl)
  const knoten = angehaengt[0]
  await warteBis(() => (knoten?.liste ?? []).length === 2 && knoten.liste.every(istBlob))
  const karten = knoten?.liste ?? []
  gleich("Begleiter: zwei Karten", karten.length, 2)
  gleich("Begleiter: beide Karten blob:", karten.length === 2 && karten.every(istBlob), true)
  gleich("Begleiter: kein Schluessel in den Karten", karten.every(ohneSchluessel), true)
  gleich("Begleiter: zwei Bilder gehalten", bilder.bilderBlobStand().eintraege, 2)
  begleiter.destroy()
  gleich("Begleiter abgebaut: alles losgelassen", bilder.bilderBlobStand().eintraege, 0)
}

// ===========================================================================
abschnitt("Ersatzbild: ohne Recht oder offline steht ein Blob, nie die Toradresse")
{
  kartenVergessen()
  offline = true
  const b = stelleBlatt(stelleGegenstand(), bildElement("modules/beneos-module/ui/leer.webp"))
  await haken.rufe("renderItemSheet5e", b.sheet, b.wurzel, {})
  await warteBis(() => b.bildListe.length === 3 && b.bildListe.slice(1).every(istBlob))
  const karten = b.bildListe.slice(1)
  gleich("Ersatz: beide Karten blob:", karten.length === 2 && karten.every(istBlob), true)
  gleich("Ersatz: kein Schluessel in den Karten", karten.every(ohneSchluessel), true)
  await haken.rufe("closeItemSheet5e", b.sheet)
  offline = false
}

console.log("")
console.log("Nicht geprueft, ausdruecklich benannt:")
console.log("- Echtes DOM und die Reihenfolge der Haken im laufenden Foundry: Sichtprobe auf 30003.")
ende()
