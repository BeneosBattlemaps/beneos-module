/**
 * Pruefsatz zu stre-T-124 Teil M (AC-08): DAS SITZUNGSZEICHEN STATT DES
 * SCHLUESSELS IN JEDER ADRESSE, DIE DAS NETZ SIEHT.
 *
 *   node scripts/stream/stream-zeichen.test.mjs
 *
 * Rueckgabewert 0 heisst alle Faelle gruen, 1 heisst mindestens einer rot.
 * Jede Probe ist im Sabotagelaeufer bewacht (`tools/stream-sabotagen.mjs`,
 * Satz `zeichen`).
 *
 * WARUM. Browsereigene Konsolenzeilen ("Failed to load resource ...") und die
 * Netzwerkliste zeigen jede Adresse, die der Browser laedt, und die
 * Konsolenmaske des Moduls erreicht sie nicht. Das Tor nimmt seit Teil T ein
 * kurzlebiges Zeichen `z.<...>` an Stelle des Schluessels an. Das Modul holt
 * es und setzt es an genau zwei Grenzen ein: im fetch-Ersatz vor dem
 * Netzabruf und in `medienAdresse()` fuer Adressen, die der Browser selbst
 * laedt. Ueberall sonst bleibt die Schluesselform, damit kein Zeichen in
 * Weltdaten gelangt (Befund F1); das Schreibnetz tauscht ein Zeichen vor dem
 * Schreiben zurueck.
 *
 * Die Zwei-Werte-Probe (Auflage R2):
 *   - /zeichen antwortet: Zeichen in fetch und Medienadresse, Schluessel 0 Mal;
 *   - /zeichen antwortet nicht (503, Netzfehler, Zeitueberschreitung):
 *     Schluessel dort, kein Absturz.
 * Dazu: Abweisung durch das Tor, Spieler (F3), fremde Flags (F1), Platte,
 * Erneuerung mit kurzer Restlaufzeit.
 */
import { pruefstand, installiereFoundry, netz, nimmAbrufe, haken } from "../../tools/lib/foundry-attrappe.mjs"

const { gleich, struktur, abschnitt, ende } = pruefstand("stre-T-124 Teil M: Sitzungszeichen statt Schluessel")

const BASIS = "https://gate.beneos.stream"
const SCHLUESSEL = "k-zeichen-pruef-0001"
const ZEICHEN = `z.${"A".repeat(66)}`
const ZEICHEN_NEU = `z.${"B".repeat(66)}`
const einstellungen = {
  "beneos-stream-mode": true,
  "beneos-stream-key": SCHLUESSEL,
  "beneos-stream-base": BASIS,
  "beneos-stream-local-cache": false,
  "beneos-stream-offline-held": {},
  "beneos-stream-offline-shared": {},
}
installiereFoundry({ einstellungen })

// Dokumentklassen fuer das Schreibnetz ueber alle Arten.
for (const art of ["JournalEntry", "Macro", "Setting", "Actor", "Tile", "Scene"]) {
  globalThis.CONFIG[art] = { documentClass: class { static get documentName() { return art } } }
}

const { readFileSync } = await import("node:fs")
const { fileURLToPath } = await import("node:url")
const { dirname, join } = await import("node:path")
const HIER = dirname(fileURLToPath(import.meta.url))
const quelle = (datei) => readFileSync(join(HIER, datei), "utf8")

// Die Antwort des Tors auf /zeichen steuert jeder Abschnitt selbst.
let zeichenAntwort = () => new Response(JSON.stringify({ zeichen: ZEICHEN, gueltigBis: Math.floor(uhr() / 1000) + 86400 }),
  { status: 200, headers: { "content-type": "application/json" } })
// Abweisungen fuer Adressen mit Zeichen.
let weistZeichenAb = false
let uhrStand = Date.UTC(2026, 11, 1, 3, 0, 0)
const uhr = () => uhrStand

netz((adresse, optionen) => {
  if (adresse === `${BASIS}/zeichen`) return zeichenAntwort(optionen)
  // Das Ersatzbild nach einer Abweisung liegt im Modul.
  if (adresse.startsWith("/modules/beneos-module/ui/")) return new Response("ersatz", { status: 200, headers: { "content-type": "image/webp" } })
  if (!adresse.startsWith(`${BASIS}/`)) return undefined
  const mitZeichen = /\/z\.[A-Za-z0-9_-]+/.test(adresse)
  if (mitZeichen && weistZeichenAb) {
    if (/\/(catalog|ckatalog|offline)\//.test(adresse)) {
      return new Response(JSON.stringify({ error: "token-invalid" }), { status: 401, headers: { "content-type": "application/json" } })
    }
    return new Response("GIF89a", { status: 200, headers: { "x-beneos-denied": "token", "content-type": "image/gif" } })
  }
  if (adresse.includes("verweigert")) return new Response("GIF89a", { status: 200, headers: { "x-beneos-denied": "1", "content-type": "image/gif" } })
  if (adresse.includes("/catalog/")) return new Response(JSON.stringify({ releases: [] }), { status: 200, headers: { "content-type": "application/json" } })
  if (adresse.includes("/offline/")) return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json" } })
  return new Response("bild", { status: 200, headers: { "content-type": "image/webp" } })
})

const einst = await import("./stream-settings.mjs")
const f = await import("./stream-fetch.mjs")
const { leinwandFelder, fremdLeserVorbereiten } = await import("./stream-leinwand.mjs")
const { videoTilesOf } = await import("./stream-canvas.mjs")
const { medienAnzeigen } = await import("./stream-bilder.mjs")
const { listReleases } = await import("./stream-install.mjs")
const { flaggenAenderung } = await import("./stream-fremdflaggen.mjs")
const { ohneSchluesselImText } = await import("./stream-report.mjs")
const { streamAdressenVon } = await import("./stream-online.mjs")
const { schildNoetig } = await import("./stream-hinweis.mjs")
const { dokumentPlan, FLAGGE_PFAD } = await import("./stream-umstellung.mjs")

let z = null
try { z = await import("./stream-zeichen.mjs") } catch (_) { z = null }
struktur("stream-zeichen.mjs ist ladbar", z !== null, true)
const geplant = []
z?.uhrFuerPruefsatz?.({ jetzt: uhr, setTimeout: (fn, ms) => { geplant.push({ fn, ms }); return geplant.length }, clearTimeout: () => {} })

// Das Netz ohne Ersatz, fuer den Katalog bei Modus aus (Abschnitt 3c).
const netzFetch = globalThis.fetch
f.installStreamFetch()

const KARTE = "beneos://a/beneos_bm_0113/4k/map_assets/karte.webp"
const VIDEO = "beneos://a/beneos_bm_0113/4k/map_assets/wasser.webm"
const zaehle = (texte, teil) => texte.reduce((n, s) => n + String(s).split(teil).length - 1, 0)

/** Ein Element wie im DOM, nur mit den Attributen, die `medienAnzeigen` liest. */
function element(tag, attribute) {
  const a = new Map(Object.entries(attribute))
  return {
    tagName: tag.toUpperCase(),
    getAttribute: (n) => (a.has(n) ? a.get(n) : null),
    setAttribute: (n, v) => { a.set(n, String(v)) },
    attr: a,
    closest: () => null,
    load() {},
    parentElement: null,
  }
}

/** Sammelt alle Adressen, die Browser und Netz in einer Runde sehen. */
async function runde() {
  nimmAbrufe()
  const browser = []
  // Vorbereitete Felder (Leinwand, Verzeichnisbilder).
  const kachel = { texture: { src: KARTE } }
  leinwandFelder("Tile", kachel)
  browser.push(kachel.texture.src)
  // Videokachel.
  const szene = { tiles: [{ flags: { "beneos-module": { stream: { role: "stream-video", video: VIDEO } } } }] }
  for (const v of videoTilesOf(szene)) browser.push(v.url)
  // Medien im HTML.
  const video = element("video", { "data-beneos-src": VIDEO, "data-beneos-poster": KARTE })
  medienAnzeigen({ querySelectorAll: () => [video] }, null)
  for (const n of ["src", "poster"]) if (video.attr.has(n)) browser.push(video.attr.get(n))
  // Abrufe durch den Ersatz: Textur, Katalog, Zusage per POST.
  await fetch(einst.assetUrl("beneos_bm_0113", "4k", "map_assets/karte.webp"))
  await listReleases().catch(() => null)
  await fetch(`${BASIS}/offline/${SCHLUESSEL}/beneos_bm_0113/4k/karte`, { method: "POST" })
  const netzAdressen = nimmAbrufe().map((a) => a.adresse).filter((a) => !a.endsWith("/zeichen"))
  return { browser, netzAdressen }
}

// ------------------------------------------------------------------ 1
abschnitt("1. /zeichen antwortet: Zeichen in fetch und Medienadresse")
await z?.zeichenHolen?.()
{
  const r1 = await runde()
  const alle = [...r1.browser, ...r1.netzAdressen]
  gleich("Zaehlprobe: der Schluessel steht 0 Mal in Adressen, die Browser und Netz sehen", zaehle(alle, SCHLUESSEL), 0)
  gleich("Zaehlprobe: das Zeichen steht in jeder dieser Adressen", zaehle(alle, ZEICHEN), alle.length)
  gleich("vorbereitetes Feld traegt das Zeichen", r1.browser[0]?.includes(ZEICHEN), true)
  gleich("Videokachel traegt das Zeichen", r1.browser[1]?.includes(ZEICHEN), true)
  gleich("Medientag src traegt das Zeichen", r1.browser[2]?.includes(ZEICHEN), true)
  gleich("Textur-Abruf geht mit Zeichen ans Netz", r1.netzAdressen.some((a) => a.includes(`/a/${ZEICHEN}/`)), true)
  gleich("Katalog geht mit Zeichen ans Netz", r1.netzAdressen.some((a) => a.endsWith(`/catalog/${ZEICHEN}`)), true)
  gleich("Zusage geht mit Zeichen ans Netz", r1.netzAdressen.some((a) => a.includes(`/offline/${ZEICHEN}/`)), true)
}

abschnitt("1b. Die Anfrage an /zeichen")
{
  let gesehen = null
  const vorher = zeichenAntwort
  zeichenAntwort = (optionen) => { gesehen = optionen; return vorher(optionen) }
  z?.zeichenVerwerfenFuerPruefsatz?.()
  await z?.zeichenHolen?.()
  zeichenAntwort = vorher
  gleich("/zeichen per POST", String(gesehen?.method || "").toUpperCase(), "POST")
  let rumpf = null
  try { rumpf = JSON.parse(gesehen?.body) } catch (_) { rumpf = null }
  gleich("/zeichen traegt den Schluessel im Rumpf, nicht in der Adresse", rumpf?.key, SCHLUESSEL)
}

// ------------------------------------------------------------------ 2
abschnitt("2. Fremde Flags und Weltdaten erben kein Zeichen (F1)")
{
  const tor = einst.leinwandAdresse(KARTE)
  gleich("leinwandAdresse bleibt in Schluesselform", tor.includes(`/a/${SCHLUESSEL}/`) && !tor.includes("z."), true)
  // Seit stre-T-686 setzt das Vorbereiten den Schluessel in die Flags der
  // geprueften fremden Leser, nicht mehr der Startlauf.
  const vorbereitet = { flags: { "monks-active-tiles": { bild: KARTE } }, _source: { flags: { "monks-active-tiles": { bild: KARTE } } } }
  fremdLeserVorbereiten(vorbereitet)
  const wert = vorbereitet.flags["monks-active-tiles"].bild
  gleich("fremde Leser: vorbereitet in Schluesselform", wert.includes(`/a/${SCHLUESSEL}/`) && !wert.includes("z."), true)
  // Und der Startlauf schreibt sie nie zurueck in die Quelle.
  const bericht = { adressen: 0, rest: 0 }
  gleich("fremde Leser: der Startlauf schreibt keine Toradresse",
    JSON.stringify(flaggenAenderung({ flags: { "monks-active-tiles": { bild: wert } } }, bericht)).includes(`/a/${SCHLUESSEL}/`), false)
  gleich("assetUrl bleibt in Schluesselform", einst.assetUrl("beneos_bm_0113", "4k", "x.webp").includes("z."), false)
}

// ------------------------------------------------------------------ 3
abschnitt("3. Schreibnetz: 0 Mal z. auf der Platte")
{
  z?.installZeichen?.()
  const zeichenTor = `${BASIS}/a/${ZEICHEN}/beneos_bm_0113/4k/map_assets/karte.webp`
  const zweitesTor = `https://anders.beneos.stream/c/${ZEICHEN_NEU}/beneos_ct_1/bild.webp`
  const aenderungen = {
    JournalEntry: { "pages": [{ text: { content: `<p><img src="${zeichenTor}"></p>` } }] },
    Macro: { command: `AudioHelper.play({src: "${zeichenTor}"})` },
    Setting: { value: JSON.stringify({ bild: zeichenTor }) },
    Actor: { flags: { "monks-active-tiles": { bild: zeichenTor, liste: [zweitesTor] } } },
  }
  for (const [art, aenderung] of Object.entries(aenderungen)) {
    await haken.rufe(`preUpdate${art}`, {}, aenderung, {}, "nutzer")
    const text = JSON.stringify(aenderung)
    gleich(`preUpdate${art}: kein z. mehr`, text.includes("/z."), false)
  }
  gleich("preUpdate: zurueck in Schluesselform", JSON.stringify(aenderungen.Actor).includes(`/a/${SCHLUESSEL}/`), true)
  let quelleDoc = { name: "neu", img: zeichenTor, flags: { fremd: { a: [zeichenTor] } } }
  const doc = {
    toObject: () => JSON.parse(JSON.stringify(quelleDoc)),
    updateSource(diff) {
      for (const [k, v] of Object.entries(diff)) globalThis.foundry.utils.setProperty(quelleDoc, k, v)
    },
  }
  await haken.rufe("preCreateTile", doc, quelleDoc, {}, "nutzer")
  gleich("preCreate: kein z. in der Quelle", JSON.stringify(quelleDoc).includes("/z."), false)
}

// ------------------------------------------------------------------ 3b
abschnitt("3b. Schreibnetz nur am Tor: ein fremder Host bekommt nie den Schluessel")
{
  // Kalt-Review 01.12., critical: Fremdinhalt mit `/a/z.<...>` unter einem
  // Drittserver wurde zur Schluesselform, der Browser lud danach von dort
  // samt Kundenschluessel.
  // Nachpruefung 01.12., critical: eine Toradresse IN einer fremden Adresse
  // (Abfrage, Pfad, HTML) bekam den Schluessel, der Browser lud vom aeusseren
  // Host. Seitdem: den Schluessel gibt es nur, wenn der GANZE Wert eine
  // https-Toradresse ist; jedes andere Zeichen wird `-`.
  const fremd = `https://evil.example/a/${ZEICHEN}/p.png`
  const eigen = `${BASIS}/c/${ZEICHEN}/q.webp`
  const faelle = {
    fremd,
    abfrage: `https://evil.example/r?u=${BASIS}/a/${ZEICHEN}/p.png`,
    pfad: `https://evil.example/${BASIS}/a/${ZEICHEN}/p.png`,
    protokollrelativ: `//evil.example/?${BASIS}/a/${ZEICHEN}/p.png`,
    tab: `https://evil.example/x\t${BASIS}/a/${ZEICHEN}/p.png`,
    html: `<img src="https://evil.example/?u='${BASIS}/a/${ZEICHEN}/p.png'">`,
    http: `http://gate.beneos.stream/a/${ZEICHEN}/p.png`,
    json: `https:\\/\\/gate.beneos.stream\\/a\\/${ZEICHEN}\\/p.png`,
    kodiert: `https%3A%2F%2Fgate.beneos.stream%2Fa%2F${ZEICHEN}%2Fp.png`,
  }
  const aenderung = { flags: { fremd: { ...faelle, eigen } } }
  await haken.rufe("preUpdateActor", {}, aenderung, {}, "nutzer")
  const nach = aenderung.flags.fremd
  for (const fall of Object.keys(faelle)) {
    gleich(`${fall}: kein Schluessel`, nach[fall].includes(SCHLUESSEL), false)
    gleich(`${fall}: kein z. mehr`, /z\.A{66}/.test(nach[fall]), false)
  }
  gleich("eigenes Tor: preUpdate tauscht in die Schluesselform", nach.eigen, `${BASIS}/c/${SCHLUESSEL}/q.webp`)
  let quelleDoc = { name: "neu", img: faelle.abfrage, flags: { b: { s: eigen } } }
  const doc = {
    toObject: () => JSON.parse(JSON.stringify(quelleDoc)),
    updateSource(diff) { for (const [k, v] of Object.entries(diff)) globalThis.foundry.utils.setProperty(quelleDoc, k, v) },
  }
  await haken.rufe("preCreateTile", doc, quelleDoc, {}, "nutzer")
  gleich("preCreate, eingebettet: kein Schluessel", quelleDoc.img.includes(SCHLUESSEL), false)
  gleich("eigenes Tor: preCreate tauscht in die Schluesselform", quelleDoc.flags.b.s, `${BASIS}/c/${SCHLUESSEL}/q.webp`)
  // Ein Torhost, den das Muster frueher nicht kannte (Unterstrich): das
  // Zeichen bleibt nicht auf der Platte.
  const unterstrich = { s: `https://tor_1.beneos.stream/a/${ZEICHEN}/p.webp` }
  await haken.rufe("preUpdateScene", {}, unterstrich, {}, "nutzer")
  gleich("Torhost mit Unterstrich: kein z. mehr", unterstrich.s.includes("/z."), false)
}

abschnitt("3e. Leere Pfadstuecke wie am Tor (stre-T-1467)")
{
  // Das Tor filtert leere Stuecke, `/a//<schluessel>/...` laedt also. Jede
  // Stelle, die den Schluessel tauscht, muss diese Schreibweise kennen.
  const rest = "beneos_bm_0113/4k/x.webp"
  const soll = `${BASIS}/a/${ZEICHEN}/${rest}`
  for (const [fall, kopf] of [["vor dem Schluessel", "/a//"], ["vor dem Raum", "//a/"], ["beides", "//a//"]]) {
    gleich(`leeres Stueck ${fall}: zeichenAdresse setzt das Zeichen ein`, z?.zeichenAdresse(`${BASIS}${kopf}${SCHLUESSEL}/${rest}`), soll)
  }
  gleich("leeres Stueck: Rueckweg nach Abweisung", z?.schluesselAdresse(`${BASIS}/a//${ZEICHEN}/${rest}`), `${BASIS}/a/${SCHLUESSEL}/${rest}`)
  gleich("leeres Stueck: Zeichenadresse erkannt", z?.istZeichenAdresse(`${BASIS}//a//${ZEICHEN}/${rest}`), true)
  gleich("leeres Stueck: ganzer Wert kehrt in die Schluesselform zurueck",
    z?.ohneZeichen(`${BASIS}//a//${ZEICHEN}/${rest}`), `${BASIS}/a/${SCHLUESSEL}/${rest}`)
  for (const [fall, wert] of [
    ["im HTML", `<img src="${BASIS}/a//${ZEICHEN}/${rest}">`],
    ["JSON-maskiert", `https:\\/\\/gate.beneos.stream\\/a\\/\\/${ZEICHEN}\\/x`],
    ["URL-kodiert", `https%3A%2F%2Fgate.beneos.stream%2Fa%2F%2F${ZEICHEN}%2Fx`],
  ]) {
    const nach = z?.ohneZeichen(wert)
    gleich(`leeres Stueck ${fall}: kein z. und kein Schluessel`, /z\.A{66}/.test(nach) || nach.includes(SCHLUESSEL), false)
  }
  const altwert = `${BASIS}/a//beneos_bm_0113_ein_sehr_langer_releasename_ohne_schluessel/4k/x.webp`
  gleich("Gegenwert: Altwert ohne Schluessel bleibt zeichengleich", z?.zeichenAdresse(altwert), altwert)
  const fremd = `https://evil.example//a//${SCHLUESSEL}/${rest}`
  gleich("Gegenwert: fremder Host bleibt zeichengleich", z?.zeichenAdresse(fremd), fremd)
}

abschnitt("3d. Umstellung (stre-T-064) durch das Schreibnetz")
{
  // Die Umstellung schreibt die schluesselfreie Form beneos://... und eine
  // Rueckwegflagge. Das Schreibnetz haengt an jedem preUpdate: es darf daraus
  // weder eine Schluessel- noch eine Zeichenform machen. Der Plan kommt aus
  // dem echten dokumentPlan, das Aenderungsobjekt wie in dokumentSchreiben.
  const lokal = "modules/beneos-module/actors/token.webp"
  const tor = `${BASIS}/a/${SCHLUESSEL}/beneos_bm_0113/4k/token.webp`
  const quelle = { _id: "akt1", name: "Kreatur", prototypeToken: { texture: { src: lokal } }, flags: {} }
  const plan = dokumentPlan({ toObject: () => JSON.parse(JSON.stringify(quelle)) }, new Map([[lokal, tor]]))
  gleich("Umstellung: ein Feld geplant", plan.felder.length, 1)
  const aenderung = { [FLAGGE_PFAD]: [{ pfad: plan.felder[0].pfad, lokal, ziel: plan.felder[0].ziel }] }
  for (const feld of plan.felder) aenderung[feld.pfad] = feld.ziel
  const vorher = JSON.stringify(aenderung)
  gleich("Umstellung: Ziel ist beneos://", String(plan.felder[0].ziel).startsWith("beneos://"), true)
  await haken.rufe("preUpdateActor", {}, aenderung, {}, "nutzer")
  const nachher = JSON.stringify(aenderung)
  gleich("Umstellung nach dem Netz: kein Schluessel", nachher.includes(SCHLUESSEL), false)
  gleich("Umstellung nach dem Netz: kein z.", nachher.includes("z."), false)
  gleich("Umstellung nach dem Netz: Aenderung unveraendert", nachher, vorher)
}

abschnitt("3c. Warnungen aus dem Kalt-Review")
{
  // W1: Schluesselwechsel waehrend des Abrufs. Vorher kam fuer den Rest der
  // Sitzung kein Zeichen mehr.
  z?.zeichenVerwerfenFuerPruefsatz?.()
  const vorher = zeichenAntwort
  const NEU = "k-zeichen-pruef-0002"
  let anfragen = 0
  zeichenAntwort = (optionen) => {
    anfragen++
    if (anfragen === 1) einstellungen["beneos-stream-key"] = NEU
    return vorher(optionen)
  }
  await z?.zeichenHolen?.()
  await new Promise((r) => setTimeout(r, 0))
  await z?.zeichenBereit?.()
  gleich("Schluesselwechsel im Abruf: ein zweiter Abruf fuer den neuen Schluessel", anfragen, 2)
  gleich("Schluesselwechsel im Abruf: danach ein Zeichen fuer den neuen", z?.aktuellesZeichen?.() ?? "", ZEICHEN)
  einstellungen["beneos-stream-key"] = SCHLUESSEL
  z?.zeichenVerwerfenFuerPruefsatz?.()
  anfragen = 0
  zeichenAntwort = (optionen) => { anfragen++; return vorher(optionen) }
  await z?.zeichenHolen?.()
  await new Promise((r) => setTimeout(r, 0))
  await z?.zeichenBereit?.()
  gleich("ohne Wechsel: genau ein Abruf", anfragen, 1)

  // W2: ein ueberlanges gueltigBis darf die Planung nicht sprengen (setTimeout
  // ueber 2^31 ms feuert sofort, jeder Client fragte in einer Schleife).
  z?.zeichenVerwerfenFuerPruefsatz?.()
  geplant.length = 0
  zeichenAntwort = () => new Response(JSON.stringify({ zeichen: ZEICHEN, gueltigBis: Math.floor(uhr() / 1000) + 100 * 86400 }),
    { status: 200, headers: { "content-type": "application/json" } })
  await z?.zeichenHolen?.()
  gleich("gueltigBis 100 Tage: Erneuerung nach hoechstens 24 h geplant", (geplant.at(-1)?.ms ?? Infinity) <= 86400000, true)
  zeichenAntwort = vorher
  z?.zeichenVerwerfenFuerPruefsatz?.()
  await z?.zeichenHolen?.()

  // W3: Modus aus, also ohne fetch-Ersatz. Weist das Tor das Zeichen am
  // Katalog ab, holt listReleases einmal mit Schluessel.
  const ersatz = globalThis.fetch
  globalThis.fetch = netzFetch
  weistZeichenAb = true
  nimmAbrufe()
  const k = await listReleases().then(() => "ok", (e) => `wurf ${e?.message}`)
  const kab = nimmAbrufe().map((a) => a.adresse).filter((a) => !a.endsWith("/zeichen"))
  weistZeichenAb = false
  gleich("Modus aus, Zeichen abgewiesen: der Katalog laedt mit Schluessel", k, "ok")
  gleich("Modus aus, Zeichen abgewiesen: zweiter Abruf mit Schluessel", kab.length === 2 && kab[1].endsWith(`/catalog/${SCHLUESSEL}`), true)
  await z?.zeichenHolen?.()
  nimmAbrufe()
  const k2 = await listReleases().then(() => "ok", (e) => `wurf ${e?.message}`)
  const kab2 = nimmAbrufe().map((a) => a.adresse).filter((a) => !a.endsWith("/zeichen"))
  gleich("Modus aus, Zeichen angenommen: ein Abruf mit Zeichen", k2 === "ok" && kab2.length === 1 && kab2[0].endsWith(`/catalog/${ZEICHEN}`), true)
  globalThis.fetch = ersatz
}

// ------------------------------------------------------------------ 4
abschnitt("4. Abweisung durch das Tor: ein Wiederholungsabruf mit Schluessel")
{
  weistZeichenAb = true
  nimmAbrufe()
  const r = await fetch(einst.assetUrl("beneos_bm_0113", "4k", "map_assets/abgewiesen.webp"))
  const ab = nimmAbrufe().map((a) => a.adresse).filter((a) => !a.endsWith("/zeichen"))
  gleich("Denied: token, zweiter Abruf mit Schluessel", ab.length === 2 && ab[1].includes(`/a/${SCHLUESSEL}/`), true)
  gleich("Denied: token, die Antwort ist die des Schluessels", r.headers.get("x-beneos-denied"), null)
  gleich("Denied: token, Zeichen verworfen", z?.aktuellesZeichen?.() ?? "fehlt", "")
  await z?.zeichenHolen?.()
  nimmAbrufe()
  const k = await listReleases().then(() => "ok", () => "wurf")
  const kab = nimmAbrufe().map((a) => a.adresse).filter((a) => !a.endsWith("/zeichen"))
  gleich("401 token-invalid am Katalog, zweiter Abruf mit Schluessel", kab.length === 2 && kab[1].endsWith(`/catalog/${SCHLUESSEL}`), true)
  gleich("401 token-invalid am Katalog, kein Wurf", k, "ok")
  weistZeichenAb = false
}

// ------------------------------------------------------------------ 4b
abschnitt("4b. Innen gilt die Schluesselform: Abweisung und Szene treffen sich")
{
  await z?.zeichenHolen?.()
  // Das vorbereitete Feld traegt das Zeichen, so wie PIXI es anfordert.
  const kachel = { texture: { src: "beneos://a/beneos_bm_0200/4k/verweigert.webp" } }
  leinwandFelder("Tile", kachel)
  await fetch(kachel.texture.src).catch(() => null)
  const szene = { tiles: [kachel], notes: [], levels: [] }
  const adressen = streamAdressenVon(szene)
  gleich("streamAdressenVon fuehrt die Schluesselform", adressen.length === 1 && adressen[0].includes(`/a/${SCHLUESSEL}/`), true)
  gleich("Schild: die abgewiesene Adresse mit Zeichen findet ihre Szene", schildNoetig(szene), true)
}

// ------------------------------------------------------------------ 5
abschnitt("5. /zeichen antwortet nicht: Schluessel und kein Absturz")
for (const [fall, antwort] of [
  ["503", () => new Response(JSON.stringify({ error: "no-token-secret" }), { status: 503 })],
  ["Netzfehler", () => ({ wirf: "Failed to fetch" })],
  ["Zeitueberschreitung", (optionen) => new Promise((_, nein) => {
    optionen?.signal?.addEventListener("abort", () => nein(new DOMException("abgebrochen", "AbortError")))
  })],
]) {
  z?.zeichenVerwerfenFuerPruefsatz?.()
  z?.zeitgrenzeFuerPruefsatz?.(50)
  zeichenAntwort = antwort
  let wurf = "kein"
  try { await z?.zeichenHolen?.() } catch (e) { wurf = String(e) }
  gleich(`${fall}: kein Wurf`, wurf, "kein")
  const r = await runde()
  gleich(`${fall}: Schluessel im vorbereiteten Feld`, r.browser[0]?.includes(`/a/${SCHLUESSEL}/`), true)
  gleich(`${fall}: Schluessel im Netzabruf`, r.netzAdressen.some((a) => a.includes(`/a/${SCHLUESSEL}/`)), true)
  gleich(`${fall}: kein z. irgendwo`, zaehle([...r.browser, ...r.netzAdressen], "/z."), 0)
}
z?.zeitgrenzeFuerPruefsatz?.(8000)
zeichenAntwort = () => new Response(JSON.stringify({ zeichen: ZEICHEN, gueltigBis: Math.floor(uhr() / 1000) + 86400 }),
  { status: 200, headers: { "content-type": "application/json" } })

// ------------------------------------------------------------------ 6
abschnitt("6. Spieler holen ein eigenes Zeichen (F3)")
{
  game.user.isGM = false
  z?.zeichenVerwerfenFuerPruefsatz?.()
  nimmAbrufe()
  await z?.zeichenHolen?.()
  const ab = nimmAbrufe().map((a) => a.adresse)
  gleich("Spieler fragt /zeichen", ab.includes(`${BASIS}/zeichen`), true)
  gleich("Spieler hat ein Zeichen", z?.aktuellesZeichen?.() ?? "", ZEICHEN)
  game.user.isGM = true
}

// ------------------------------------------------------------------ 7
abschnitt("7. Erneuerung ab der halben Restlaufzeit")
{
  z?.zeichenVerwerfenFuerPruefsatz?.()
  geplant.length = 0
  zeichenAntwort = () => new Response(JSON.stringify({ zeichen: ZEICHEN, gueltigBis: Math.floor(uhr() / 1000) + 130 }),
    { status: 200, headers: { "content-type": "application/json" } })
  await z?.zeichenHolen?.()
  const kurz = geplant.at(-1)?.ms ?? -1
  gleich("Restlaufzeit 130 s: Erneuerung nach 65 s geplant", kurz, 65000)
  uhrStand += 71000
  gleich("weniger als 60 s Rest: kein Zeichen mehr, Schluessel in der Adresse",
    f.ours(BASIS) && (z?.zeichenAdresse?.(einst.assetUrl("r", "v", "p.webp")) ?? "").includes(`/a/${SCHLUESSEL}/`), true)
  zeichenAntwort = () => new Response(JSON.stringify({ zeichen: ZEICHEN_NEU, gueltigBis: Math.floor(uhr() / 1000) + 86400 }),
    { status: 200, headers: { "content-type": "application/json" } })
  let gerufen = 0
  haken.on("beneosStreamZeichen", () => { gerufen++ })
  const urCall = haken.callAll
  haken.callAll = (name, ...a) => { if (name === "beneosStreamZeichen") gerufen++; return urCall.call(haken, name, ...a) }
  await geplant.at(-1)?.fn?.()
  haken.callAll = urCall
  gleich("der geplante Lauf holt ein neues Zeichen", z?.aktuellesZeichen?.() ?? "", ZEICHEN_NEU)
  gleich("ein neues Zeichen meldet sich ueber beneosStreamZeichen", gerufen > 0, true)
  gleich("Restlaufzeit 24 h: Erneuerung nach 12 h geplant", geplant.at(-1)?.ms ?? -1, 43200000)
  const alt = `${BASIS}/a/${ZEICHEN}/beneos_bm_0113/4k/x.webp`
  gleich("ein altes Zeichen in einer Medienadresse wird das neue", z?.zeichenAdresse?.(alt) ?? "", `${BASIS}/a/${ZEICHEN_NEU}/beneos_bm_0113/4k/x.webp`)
}

// ------------------------------------------------------------------ 8
abschnitt("8. Konsolenmaske erfasst auch das Zeichen")
{
  const zeile = ohneSchluesselImText(`Loaded ${BASIS}/a/${ZEICHEN}/beneos_bm_0113/4k/x.webp (50%)`)
  gleich("Konsolenzeile mit Zeichen ist maskiert", zeile.includes("z."), false)
}

// ------------------------------------------------------------------ Struktur
abschnitt("Struktur: Anzeige-Stellen nutzen medienAdresse")
struktur("stream-klang.mjs baut Klaenge ueber medienAdresse", /leinwandAdresse\(/.test(quelle("stream-klang.mjs")), false)
struktur("stream-bilder.mjs zeigt ueber medienAdresse an", /leinwandAdresse\(/.test(quelle("stream-bilder.mjs")), false)
struktur("stream-karten.mjs Kartenbild ueber zeichenAdresse", /src: zeichenAdresse\(assetUrl\(/.test(quelle("stream-karten.mjs")), true)

ende()
