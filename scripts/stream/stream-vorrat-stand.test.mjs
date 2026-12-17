/**
 * Pruefsatz fuer den Stand des Stream-Vorrats (MO-103 Ziel 2, Betreiberentscheid
 * vom 03.12.2026).
 *
 * Eine Karte bekam am 02.12. eine neue WebM unter derselben Adresse. Der Vorrat
 * des Moduls (`beneos-stream-v1`) fuehrt seine Eintraege unter der Adresse ohne
 * Abfrageteil und hielt die alten Bytes 72 Stunden, gehaltene Karten fuer immer.
 * Dazu legte der Browser die Antwort des Tors 24 Stunden in seinen eigenen
 * Zwischenspeicher.
 *
 * Seit MO-103 traegt jeder Eintrag die Pruefsumme, unter der er geholt wurde
 * (`x-beneos-sha`). Mit Verbindung gilt ein Eintrag als veraltet, wenn das
 * geladene Manifest fuer seine Adresse eine andere Pruefsumme fuehrt oder er
 * keine traegt; er wird dann einmal neu geholt. Ohne Verbindung bleibt das
 * Gehaltene sichtbar. Der Netzabruf traegt `v=<sha12>`, damit der Browser keine
 * alte Antwort liefert. Szenendokumente und Vorratsschluessel bleiben ohne `v`.
 *
 * Geprueft am echten Abrufersatz (`installStreamFetch`), das Tor ist eine
 * Attrappe. Jede Probe hat einen Gegenwert, der sich NICHT aendern darf.
 *
 *   node scripts/stream/stream-vorrat-stand.test.mjs
 */
import { createHash } from "node:crypto"
import { pruefstand, installiereFoundry, netz, nimmAbrufe } from "../../tools/lib/foundry-attrappe.mjs"

const { gleich, abschnitt, ende } = pruefstand("stream-vorrat-stand, Pruefsumme im Vorrat und v am Netzabruf")

const BASIS = "https://gate.beneos.stream"
const SCHLUESSEL = "k-attrappe-0003"
installiereFoundry({
  einstellungen: {
    "beneos-stream-mode": true,
    "beneos-stream-key": SCHLUESSEL,
    "beneos-stream-base": BASIS,
    "beneos-stream-local-cache": true,
    "beneos-stream-offline-held": {},
    "beneos-stream-offline-shared": {},
  },
})
// `noteResult` liest `navigator.onLine`; der letzte Abschnitt schaltet es ab.
Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true, writable: true })

// Ein Cache Storage im Speicher, wie in stream-traeger-ersatz.test.mjs.
const ablage = new Map()
{
  const schl = (anfrage, ohneSuche) => {
    const u = new URL(typeof anfrage === "string" ? anfrage : anfrage.url)
    if (ohneSuche) u.search = ""
    return u.href
  }
  const store = {
    async match(anfrage, opt) {
      const k = schl(anfrage, opt?.ignoreSearch)
      for (const [s, r] of ablage) if (schl(s, opt?.ignoreSearch) === k) return r.clone()
      return undefined
    },
    async put(anfrage, antwort) { ablage.set(schl(anfrage, false), antwort.clone()) },
    async delete(anfrage, opt) {
      const k = schl(anfrage, opt?.ignoreSearch)
      let weg = false
      for (const s of [...ablage.keys()]) if (schl(s, opt?.ignoreSearch) === k) { ablage.delete(s); weg = true }
      return weg
    },
    async keys() { return [...ablage.keys()].map((s) => new Request(s)) },
  }
  globalThis.caches = { async open() { return store }, async delete() { ablage.clear(); return true } }
}

const f = await import("./stream-fetch.mjs")
const online = await import("./stream-online.mjs")

const A = `${BASIS}/a/${SCHLUESSEL}`
const KARTE = `${A}/beneos_bm_0119/4k/scenes/ruinen.webm`
// Ausserhalb von map_assets: Teil 4 misst die Regel von MO-103 und nicht den
// geteilten Vorrat, der seit stre-T-056 fuer map_assets an ist.
const ALT_OHNE = `${A}/beneos_bm_0119/4k/scenes/fackel.webp`
// Teil 4b: eine geteilte Datei, die ein Kunde aus der Zeit vor dem Schalter
// unter dem Kartenschluessel haelt.
const UEBERGANG = `${A}/beneos_bm_0119/4k/map_assets/leuchter.webp`
const UEBERGANG_KARTENSCHLUESSEL = "https://beneos-stream.invalid/a/beneos_bm_0119/4k/map_assets/leuchter.webp"
const UNBEKANNT = `${A}/beneos_bm_0119/4k/map_assets/kiste.webp`
const GEHALTEN = `${A}/beneos_bm_0119/4k/scenes/ruinen_nacht.webm`
const NETZFEHLER = `${A}/beneos_bm_0119/4k/scenes/ruinen_tag.webp`
const GLEICH_EINS = `${A}/beneos_bm_0120/4k/sounds/regen.ogg`
const GLEICH_ZWEI = `${A}/beneos_bm_0121/4k/sounds/regen.ogg`
const OFFLINE = `${A}/beneos_bm_0119/4k/scenes/ruinen_offline.webp`

const SHA_ALT = "1".repeat(64)
const SHA_NEU = "2".repeat(64)
const SHA_REGEN = "3".repeat(64)
const SHA_FREMD = "4".repeat(64)
const SHA_NACHT = "5".repeat(64)
const SHA_TAG = "6".repeat(64)
const SHA_OFFLINE = "7".repeat(64)
const v12 = (sha) => sha.slice(0, 12)

// Was das Tor je Adresse ausliefert; Adressen ausserhalb der Liste sind fremd.
const tor = new Map([
  [KARTE, "alt"], [ALT_OHNE, "fackel-neu"], [UNBEKANNT, "kiste-netz"], [GEHALTEN, "nacht-neu"],
  [GLEICH_EINS, "regen"], [GLEICH_ZWEI, "regen"], [OFFLINE, "offline-neu"],
])
const brichtAb = new Set()
const ohneAbfrage = (u) => String(u).split("?")[0]
netz((adresse) => {
  if (adresse === `${BASIS}/health`) return new Response("ok", { status: 200 })
  const roh = ohneAbfrage(adresse)
  if (brichtAb.has(roh)) return { wirf: "Failed to fetch" }
  if (roh === NETZFEHLER) return new Response("tag-neu", { status: 200, headers: { "content-type": "image/webp" } })
  // Die geteilte Datei ueber die /s/-Route oder die Kartenadresse.
  if (roh === UEBERGANG || (roh.startsWith(`${BASIS}/s/`) && roh.endsWith("/leuchter.webp"))) {
    return new Response("leuchter-neu", { status: 200, headers: { "content-type": "application/octet-stream" } })
  }
  if (tor.has(roh)) return new Response(tor.get(roh), { status: 200, headers: { "content-type": "application/octet-stream" } })
  return undefined
})
f.installStreamFetch()

const amTor = () => nimmAbrufe().map((a) => a.adresse)
  .filter((a) => a.startsWith(`${BASIS}/`) && a !== `${BASIS}/health` && !a.includes("/report"))
const lies = async (url) => { try { return await (await globalThis.fetch(url)).text() } catch (e) { return `WURF ${e?.message || e}` } }
const eintrag = (url) => ablage.get(f.vorratsSchluessel(url))
const vVon = (adresse) => { try { return new URL(adresse).searchParams.get("v") } catch (_) { return null } }

/** Legt einen Eintrag wie ein aelterer Modulstand ab: Stempel, ohne oder mit Pruefsumme. */
function legeAb(url, rumpf, { sha = "", halten = false } = {}) {
  const kopf = new Headers({ "x-beneos-stored": String(Date.now()), "content-type": "application/octet-stream" })
  if (sha) kopf.set("x-beneos-sha", sha)
  if (halten) kopf.set("x-beneos-keep", "1")
  ablage.set(f.vorratsSchluessel(url), new Response(rumpf, { status: 200, headers: kopf }))
}

f.merkePruefsummen([
  [KARTE, SHA_ALT], [ALT_OHNE, "8".repeat(64)], [GEHALTEN, SHA_NACHT], [NETZFEHLER, SHA_TAG],
  [GLEICH_EINS, SHA_REGEN], [GLEICH_ZWEI, SHA_REGEN], [OFFLINE, SHA_OFFLINE],
  // Die geteilte Datei mit der echten Pruefsumme ihres Rumpfs: unter dem
  // geteilten Schluessel legt `toStore` nur passende Bytes ab (Nachtrag stre-T-056).
  [UEBERGANG, createHash("sha256").update("leuchter-neu").digest("hex")],
])

abschnitt("Teil 1: der erste Abruf traegt v und legt die Pruefsumme ab")
{
  nimmAbrufe()
  gleich("erster Abruf liefert die Bytes des Tors", await lies(KARTE), "alt")
  const netzAbrufe = amTor()
  gleich("genau ein Netzabruf", netzAbrufe.length, 1)
  gleich("der Netzabruf traegt v=<sha12> des Manifests", vVon(netzAbrufe[0]), v12(SHA_ALT))
  gleich("der Eintrag traegt die Pruefsumme des Manifests", eintrag(KARTE)?.headers.get("x-beneos-sha"), SHA_ALT)
  gleich("der Vorratsschluessel bleibt ohne Abfrageteil", f.vorratsSchluessel(KARTE).includes("?"), false)
}

abschnitt("Teil 2: gleiche Pruefsumme kommt aus dem Vorrat (Gegenwert zu Teil 3)")
{
  tor.set(KARTE, "neu")   // das Tor haette Neues, aber das Manifest sagt: unveraendert
  nimmAbrufe()
  gleich("gleiche Pruefsumme: die Bytes aus dem Vorrat", await lies(KARTE), "alt")
  gleich("gleiche Pruefsumme: kein Netzabruf", amTor().length, 0)
}

abschnitt("Teil 3: das Manifest fuehrt eine andere Pruefsumme")
{
  f.merkePruefsummen([[KARTE, SHA_NEU]])
  nimmAbrufe()
  gleich("abweichende Pruefsumme: neu geholt", await lies(KARTE), "neu")
  const netzAbrufe = amTor()
  gleich("abweichende Pruefsumme: genau ein Netzabruf", netzAbrufe.length, 1)
  gleich("der Netzabruf traegt das neue v", vVon(netzAbrufe[0]), v12(SHA_NEU))
  gleich("der Eintrag traegt die neue Pruefsumme", eintrag(KARTE)?.headers.get("x-beneos-sha"), SHA_NEU)
  nimmAbrufe()
  gleich("danach wieder aus dem Vorrat", await lies(KARTE), "neu")
  gleich("danach kein Netzabruf", amTor().length, 0)
}

abschnitt("Teil 4: ein Alteintrag ohne Pruefsumme wird einmal neu geholt")
{
  legeAb(ALT_OHNE, "fackel-alt")
  nimmAbrufe()
  gleich("ohne Pruefsumme, Manifest bekannt: neu geholt", await lies(ALT_OHNE), "fackel-neu")
  gleich("ohne Pruefsumme: ein Netzabruf", amTor().length, 1)
  nimmAbrufe()
  gleich("beim zweiten Mal aus dem Vorrat", await lies(ALT_OHNE), "fackel-neu")
  gleich("beim zweiten Mal kein Netzabruf", amTor().length, 0)
}

abschnitt("Teil 4b: Schalter AN, Altbestand unter dem Kartenschluessel (stre-T-056)")
{
  // Wie ein Modulstand vor dem Schalter ihn abgelegt hat: Kartenschluessel,
  // gehalten, ohne Pruefsumme.
  ablage.set(UEBERGANG_KARTENSCHLUESSEL, new Response("leuchter-alt", { status: 200, headers: {
    "x-beneos-stored": String(Date.now()), "x-beneos-keep": "1", "content-type": "application/octet-stream" } }))
  gleich("mit Pruefsumme bildet die Datei den geteilten Schluessel",
    f.vorratsSchluessel(UEBERGANG).startsWith("https://beneos-stream.invalid/a/shared/"), true)
  nimmAbrufe()
  gleich("Uebergang: die Datei wird einmal neu geholt", await lies(UEBERGANG), "leuchter-neu")
  gleich("Uebergang: genau ein Netzabruf", amTor().length, 1)
  gleich("Uebergang: der neue Eintrag liegt unter dem geteilten Schluessel",
    ablage.has(f.vorratsSchluessel(UEBERGANG)), true)
  nimmAbrufe()
  gleich("Uebergang: beim zweiten Mal aus dem Vorrat", await lies(UEBERGANG), "leuchter-neu")
  gleich("Uebergang: beim zweiten Mal kein Netzabruf", amTor().length, 0)
}

abschnitt("Teil 5: ohne bekannte Pruefsumme bleibt alles wie vorher (Gegenwert zu Teil 4)")
{
  legeAb(UNBEKANNT, "kiste-alt")
  nimmAbrufe()
  gleich("Manifest kennt die Adresse nicht: der Eintrag gilt", await lies(UNBEKANNT), "kiste-alt")
  gleich("Manifest kennt die Adresse nicht: kein Netzabruf", amTor().length, 0)
  ablage.delete(f.vorratsSchluessel(UNBEKANNT))
  nimmAbrufe()
  await lies(UNBEKANNT)
  const netzAbrufe = amTor()
  gleich("ohne bekannte Pruefsumme traegt der Netzabruf kein v", netzAbrufe.length === 1 && vVon(netzAbrufe[0]) === null, true)
}

abschnitt("Teil 6: ein gehaltener veralteter Eintrag bleibt nach dem Neuholen gehalten")
{
  legeAb(GEHALTEN, "nacht-alt", { sha: SHA_ALT, halten: true })
  nimmAbrufe()
  gleich("gehalten und veraltet: neu geholt", await lies(GEHALTEN), "nacht-neu")
  gleich("gehalten und veraltet: ein Netzabruf", amTor().length, 1)
  gleich("der neue Eintrag ist weiter gehalten", eintrag(GEHALTEN)?.headers.get("x-beneos-keep"), "1")
  gleich("der neue Eintrag traegt die neue Pruefsumme", eintrag(GEHALTEN)?.headers.get("x-beneos-sha"), SHA_NACHT)
}

abschnitt("Teil 7: scheitert das Netz, bleibt der veraltete Eintrag sichtbar")
{
  legeAb(NETZFEHLER, "tag-alt", { sha: SHA_ALT, halten: true })
  brichtAb.add(NETZFEHLER)
  nimmAbrufe()
  gleich("Netzfehler: die gehaltenen Bytes statt eines Ersatzbilds", await lies(NETZFEHLER), "tag-alt")
  gleich("Netzfehler: es wurde versucht", amTor().length, 1)
  gleich("Netzfehler: der Eintrag bleibt liegen", eintrag(NETZFEHLER)?.headers.get("x-beneos-sha"), SHA_ALT)
  brichtAb.delete(NETZFEHLER)
  nimmAbrufe()
  gleich("Netz zurueck: jetzt neu geholt", await lies(NETZFEHLER), "tag-neu")
}

abschnitt("Teil 8: gleicher Inhalt unter anderer Adresse nur mit passender Pruefsumme")
{
  legeAb(GLEICH_EINS, "regen-alt", { sha: SHA_FREMD })
  nimmAbrufe()
  gleich("Geschwister mit fremder Pruefsumme: nicht genommen, vom Netz", await lies(GLEICH_ZWEI), "regen")
  gleich("Geschwister mit fremder Pruefsumme: ein Netzabruf", amTor().length, 1)
  ablage.delete(f.vorratsSchluessel(GLEICH_ZWEI))
  legeAb(GLEICH_EINS, "regen-vorrat", { sha: SHA_REGEN })
  nimmAbrufe()
  gleich("Geschwister mit passender Pruefsumme: aus dem Vorrat", await lies(GLEICH_ZWEI), "regen-vorrat")
  gleich("Geschwister mit passender Pruefsumme: kein Netzabruf", amTor().length, 0)
}

abschnitt("Teil 9: offlineHalten sagt einen veralteten Eintrag nicht zu, sondern holt neu")
{
  const ZUSAGE_ALT = `${A}/beneos_bm_0122/4k/scenes/halle.webp`
  const ZUSAGE_GLEICH = `${A}/beneos_bm_0122/4k/scenes/halle_tor.webp`
  tor.set(ZUSAGE_ALT, "halle-neu")
  tor.set(ZUSAGE_GLEICH, "tor-netz")
  f.merkePruefsummen([[ZUSAGE_ALT, "a".repeat(64)], [ZUSAGE_GLEICH, "b".repeat(64)]])
  legeAb(ZUSAGE_ALT, "halle-alt", { sha: "c".repeat(64) })
  legeAb(ZUSAGE_GLEICH, "tor-vorrat", { sha: "b".repeat(64) })
  nimmAbrufe()
  const r = await f.offlineHalten([ZUSAGE_ALT, ZUSAGE_GLEICH])
  gleich("veralteter Eintrag: neu geholt", r?.geholt, 1)
  gleich("aktueller Eintrag: nur zugesagt", r?.gehalten, 1)
  gleich("genau ein Netzabruf, fuer den veralteten", amTor().map(ohneAbfrage).join(","), ZUSAGE_ALT)
  gleich("der zugesagte Eintrag traegt die neuen Bytes", await eintrag(ZUSAGE_ALT)?.clone().text(), "halle-neu")
  gleich("der zugesagte Eintrag ist gehalten", eintrag(ZUSAGE_ALT)?.headers.get("x-beneos-keep"), "1")
  gleich("der aktuelle Eintrag behaelt seine Bytes", await eintrag(ZUSAGE_GLEICH)?.clone().text(), "tor-vorrat")
}

abschnitt("Teil 10: ohne Verbindung bleibt das Gehaltene sichtbar")
{
  legeAb(OFFLINE, "offline-alt", { sha: SHA_ALT, halten: true })
  globalThis.navigator.onLine = false
  online.noteResult(false, "network")
  gleich("der Zustand ist offline", online.isOffline(), true)
  nimmAbrufe()
  gleich("offline und veraltet: die gehaltenen Bytes", await lies(OFFLINE), "offline-alt")
  gleich("offline: kein Netzabruf", amTor().length, 0)

  // Ohne Verbindung urteilt `vorratVeraltet` nicht. Zwei Regeln muessen
  // trotzdem halten, weil dort eine Kopfzeile die Pruefsumme schon belegt.
  ablage.delete(f.vorratsSchluessel(GLEICH_ZWEI))
  legeAb(GLEICH_EINS, "regen-fremd", { sha: SHA_FREMD })
  gleich("offline: Geschwister mit fremder Pruefsumme ist nicht derselbe Inhalt",
    (await lies(GLEICH_ZWEI)) === "regen-fremd", false)

  const HALTEN_OFFLINE = `${A}/beneos_bm_0123/4k/scenes/keller.webp`
  f.merkePruefsummen([[HALTEN_OFFLINE, "d".repeat(64)]])
  legeAb(HALTEN_OFFLINE, "keller-alt", { sha: "e".repeat(64) })
  const r = await f.offlineHalten([HALTEN_OFFLINE])
  gleich("offline gehalten: aus dem Vorrat zugesagt", r?.gehalten, 1)
  gleich("offline gehalten: der Eintrag behaelt seine alte Pruefsumme",
    eintrag(HALTEN_OFFLINE)?.headers.get("x-beneos-sha"), "e".repeat(64))
}

ende()
