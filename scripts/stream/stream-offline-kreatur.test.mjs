/**
 * stream-offline-kreatur.test.mjs: kommen die Kreaturen einer Karte beim
 * Offline-Halten mit? Seit stre-T-839.
 *
 * Betreiberentscheid 04.12.2026: wer eine Karte offline haelt, bekommt die
 * Token-Bilder der Kreaturen, die auf ihren Szenen stehen, beide Ansichten.
 * Eine Kreatur ohne Karte wird nie zugesagt.
 *
 * Geprueft wird am echten `karteZusagen`, `kreaturenNachziehen`,
 * `karteLoesen` und `pruefeVorrat`, das Tor ist eine Attrappe. Die
 * Zwei-Werte-Kernprobe: ein Token mit Toradresse wird gehalten, ein Token mit
 * oertlichem Bild nicht.
 *
 * Aufruf: node scripts/stream/stream-offline-kreatur.test.mjs
 */
import { pruefstand, installiereFoundry, netz, nimmAbrufe, meldungen, haken } from "../../tools/lib/foundry-attrappe.mjs"

const { gleich, struktur, abschnitt, ende } = pruefstand("stream-offline-kreatur, Kreaturen einer Karte offline")

const BASIS = "https://gate.beneos.stream"
const SCHLUESSEL = "k-attrappe-0839"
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

// Ein Cache Storage im Speicher, wie in stream-zusage.test.mjs.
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

const R1 = "beneos_bm_0001", R2 = "beneos_bm_0002"
const kartenDatei = (r, name) => `${BASIS}/a/${SCHLUESSEL}/${r}/4k/${name}`
const BM = kartenDatei(R1, "k1-bm.webm")
const SC = kartenDatei(R1, "k1-sc.webm")
const BM2 = kartenDatei(R2, "k2-bm.webm")
const kreatur = (key, ansicht) => `beneos://c/beneos_ct_${key}/${key}-1-${ansicht}.webp`
const kennung = (key, ansicht) => `beneos_ct_${key}||${key}-1-${ansicht}.webp`

/** Groessen je Kreaturdatei, damit die Bytes je Datei unterscheidbar sind. */
const GROESSE = { "wolf-1-token.webp": 1234, "wolf-1-top.webp": 5678, "baer-1-token.webp": 2000,
  "baer-1-top.webp": 3000, "luchs-1-token.webp": 700, "luchs-1-top.webp": 800, "reh-1-token.webp": 50, "reh-1-top.webp": 60,
  "fuchs-1-token.webp": 40, "fuchs-1-top.webp": 30, "dachs-1-token.webp": 90, "marder-1-token.webp": 80 }

const json = (status, wert) => new Response(JSON.stringify(wert), { status, headers: { "content-type": "application/json" } })
// Haelt den Abruf einer Kreaturdatei an, bis `halt.frei()` faellt: so liegt
// ein Nachziehen verlaesslich mitten in einer laufenden Zusage.
const halt = { datei: "", warte: null, frei: () => {}, erreicht: () => {}, angekommen: null }
// Die Manifeste der vier Releases, damit `szenenzustand` und `szenenVorschau`
// die Karte einer Szene finden (stre-T-844).
const platz = (id, dateien) => ({
  entries: dateien.map(([key, bytes]) => ({ key, bytes })),
  places: [{ id, name: id.toUpperCase(), files: dateien.map(([key]) => key) }],
})
const MANIFESTE = {
  [R1]: platz("k1", [["k1-bm.webm", 100], ["k1-sc.webm", 200]]),
  [R2]: platz("k2", [["k2-bm.webm", 300]]),
  beneos_bm_0003: platz("k3", [["k3-bm.webm", 400]]),
  beneos_bm_0004: platz("k4", [["k4-bm.webm", 500]]),
}
netz(async (adresse) => {
  if (adresse.startsWith(`${BASIS}/offline/`)) return json(200, { ok: true })
  if (adresse.includes("/stream-manifest.json")) {
    const m = MANIFESTE[adresse.split("/a/")[1]?.split("/")[1]]
    return m ? json(200, m) : json(404, {})
  }
  if (adresse.startsWith(`${BASIS}/a/`)) return new Response("karte", { status: 200, headers: { "content-length": "5" } })
  if (adresse.startsWith(`${BASIS}/c/`)) {
    const datei = adresse.split("?")[0].split("/").pop()
    if (halt.datei && datei === halt.datei) { halt.datei = ""; halt.erreicht(); await halt.warte }
    const n = GROESSE[datei] || 1
    return new Response("x".repeat(n), { status: 200, headers: { "content-length": String(n), "content-type": "image/webp" } })
  }
  return undefined
})

const szene = (id, hintergrund, tokens) => ({
  id, _source: { background: { src: hintergrund } }, tiles: [], notes: [],
  tokens: tokens.map((src) => ({ texture: { src } })),
})
const S1 = szene("s1", BM, [kreatur("wolf", "token"), "tokens/eigenes.webp"])
// Ein Token mit Ring: der Rahmen ist oertlich, das Bild im Ring kommt vom Tor.
S1.tokens.push({ texture: { src: "tokens/ring-rahmen.webp" },
  ring: { enabled: true, subject: { texture: kreatur("fuchs", "token") } } })
const S2 = szene("s2", SC, [])
const S3 = szene("s3", BM2, [kreatur("wolf", "token")])
const S4 = szene("s4", kartenDatei("beneos_bm_0003", "k3-bm.webm"), [kreatur("reh", "token")])
// Eine Karte, auf der nur ein oertliches Token-Bild steht (stre-T-844).
const S5 = szene("s5", kartenDatei("beneos_bm_0004", "k4-bm.webm"), ["tokens/eigenes.webp"])
globalThis.game.scenes = [S1, S2, S3, S4, S5]

const o = await import("./stream-offline.mjs")
const { karteZusagen, karteLoesen, pruefeVorrat, kreaturenNachziehen, indexVergessen } = o
const { streamAdressenVon } = await import("./stream-online.mjs")
const { offlineGehalten } = await import("./stream-fetch.mjs")

const geteilt = () => game.settings.get("beneos-module", "beneos-stream-offline-shared") || {}
const torAdresse = (key, ansicht) => `${BASIS}/c/${SCHLUESSEL}/beneos_ct_${key}/${key}-1-${ansicht}.webp`
const gehalten = async (key, ansicht) => offlineGehalten([torAdresse(key, ansicht)])
const ID1 = `${R1}|4k|k1`, ID2 = `${R2}|4k|k2`

async function versuche(fn) {
  try { return await fn() } catch (f) { return { wurf: String(f?.message || f).slice(0, 160) } }
}

// stre-T-844: Kreaturen stehen in der Vorschau, getrennt und ohne Kontingent.
// Betreiberentscheid 04.12.2026: Kreaturen zaehlen offline nicht aufs Kontingent.
const KB = 1024
const KREATUR_TOKEN = 185 * KB, KREATUR_TOP = 406 * KB

abschnitt("Vorschau: die Kreaturen einer Karte stehen darin, ohne Kontingent")
{
  const v = await versuche(() => o.szenenVorschau([S1]))
  // Wolf und Fuchs der Szene, je Token und Draufsicht, noch nicht gehalten.
  gleich("die Vorschau nennt die Kreaturbytes, geschaetzt", v?.kreaturBytes, 2 * (KREATUR_TOKEN + KREATUR_TOP))
  gleich("und die Zahl der Kreaturdateien", v?.kreaturDateien, 4)
  gleich("die Kontingentsumme bleibt die der Karte", v?.bytes, 300)
  const ohne = await versuche(() => o.szenenVorschau([S5]))
  gleich("eine Karte mit nur oertlichem Token: keine Kreaturbytes", ohne?.kreaturBytes, 0)
  gleich("ihre Kontingentsumme ist die der Karte", ohne?.bytes, 500)
  gleich("der Zustand einer Szene fuehrt ihre Kreaturen",
    (await versuche(async () => (await o.szenenzustand(S1))?.kreaturen?.length)), 4)
  gleich("Schaetzwert einer Draufsicht", (await versuche(async () => o.kreaturKosten([`${BASIS}/c/${SCHLUESSEL}/beneos_ct_x/x-1-top.webp`]).bytes)), KREATUR_TOP)
  gleich("Schaetzwert eines Token-Bilds", (await versuche(async () => o.kreaturKosten([`${BASIS}/c/${SCHLUESSEL}/beneos_ct_x/x-1-token.webp`]).bytes)), KREATUR_TOKEN)
}

abschnitt("Zwei Werte: ein gestreamter Token kommt mit, ein oertlicher nicht")
{
  // Die Schwesterszene bekommt ihre Kreatur erst NACH dem ersten Lesen der
  // Welt, wie ein Spielleiter, der nach dem Weltstart Kreaturen setzt.
  indexVergessen()
  S2.tokens.push({ texture: { src: kreatur("baer", "token") } })
  nimmAbrufe()
  const r = await versuche(() => karteZusagen({ release: R1, variant: "4k", karte: "k1", name: "K1",
    urls: [BM, SC], bytes: 10, geteilt: [] }))
  const abrufe = nimmAbrufe().map((a) => a.adresse)
  gleich("die Zusage gelingt", r?.ok, true)
  gleich("die Kreatur der Szene ist gehalten", await gehalten("wolf", "token"), true)
  gleich("die Kreatur steht im Gemeinschaftsvorrat mit der Karte als Besitzer",
    JSON.stringify(geteilt()[kennung("wolf", "token")]?.karten), JSON.stringify([ID1]))
  gleich("das Bild im Ring ist gehalten", await gehalten("fuchs", "token"), true)
  gleich("das oertliche Token-Bild wird nie abgerufen", abrufe.some((a) => a.includes("eigenes.webp")), false)
  gleich("kein Eintrag fuer das oertliche Bild",
    Object.keys(geteilt()).some((k) => k.includes("eigenes")), false)
  // Direkt an der Liste: `offlineHalten` ruft eine oertliche Adresse ohnehin
  // nicht ab, die beiden Proben davor saehen einen fehlenden Filter also nicht.
  gleich("die Kreaturliste der Szene nennt nur Toradressen",
    (await versuche(async () => o.kreaturAdressenVon(S1).every((a) => a.startsWith(`${BASIS}/c/`)))), true)
}

abschnitt("Die Gegenansicht kommt mit, damit die Werkzeugleiste offline umschalten kann")
{
  gleich("die Draufsicht der Kreatur ist gehalten", await gehalten("wolf", "top"), true)
  gleich("die Draufsicht steht mit Besitzer im Vorrat",
    JSON.stringify(geteilt()[kennung("wolf", "top")]?.karten), JSON.stringify([ID1]))
}

abschnitt("Die Schwesterszene derselben Karte bringt ihre Kreaturen mit")
{
  gleich("die Kreatur der Szenerie ist gehalten", await gehalten("baer", "token"), true)
  gleich("ihre Draufsicht ebenso", await gehalten("baer", "top"), true)
}

abschnitt("Bytes je Datei, nicht als Summe")
{
  gleich("Wolf Token 1234", geteilt()[kennung("wolf", "token")]?.bytes, 1234)
  gleich("Wolf Draufsicht 5678", geteilt()[kennung("wolf", "top")]?.bytes, 5678)
  gleich("Baer Token 2000", geteilt()[kennung("baer", "token")]?.bytes, 2000)
}

abschnitt("Vorschau und Balken nach der Zusage: gehaltene Kreaturen kosten nichts")
{
  // K2 ist noch nicht gehalten, ihr Wolf liegt aber schon mit K1.
  const v = await versuche(() => o.szenenVorschau([S3]))
  gleich("eine schon gehaltene Kreatur kostet in der Vorschau 0", v?.kreaturBytes, 0)
  gleich("und zaehlt keine Datei", v?.kreaturDateien, 0)
  const summe = Object.entries(geteilt()).filter(([k]) => k.includes("beneos_ct_"))
    .reduce((s, [, e]) => s + (Number(e?.bytes) || 0), 0)
  const stand = await versuche(async () => o.vorratsstand())
  gleich("der Vorrat fuehrt die Kreaturbytes getrennt", stand?.kreaturBytes, summe)
  gleich("die Kontingentzahl des Vorrats enthaelt keine Kreatur", stand?.bytes, 10)
  // Ein Fehlvermerk mit bekannter Groesse kostet diese Groesse, nicht die Schaetzung.
  const vorher = geteilt()
  const wolf = kennung("wolf", "token")
  await game.settings.set("beneos-module", "beneos-stream-offline-shared",
    { ...vorher, [wolf]: { ...vorher[wolf], fehlt: true } })
  try {
    gleich("ein Fehlvermerk kostet seine bekannten Bytes",
      (await versuche(async () => o.kreaturKosten([torAdresse("wolf", "token")]).bytes)), 1234)
  } finally {
    await game.settings.set("beneos-module", "beneos-stream-offline-shared", vorher)
  }
}

abschnitt("Die Szenenwache sieht keine Token-Adressen")
{
  gleich("streamAdressenVon fuehrt keine Kreatur",
    streamAdressenVon(S1).some((a) => a.includes("beneos_ct_")), false)
}

abschnitt("Ein spaeter gesetzter Token: kein Fehlalarm, Nachziehen haelt ihn")
{
  S1.tokens.push({ texture: { src: kreatur("luchs", "token") } })
  indexVergessen()
  const p = await versuche(() => pruefeVorrat())
  gleich("pruefeVorrat meldet die Karte weiter vollstaendig", p?.fehlend?.length, 0)
  const n = await versuche(() => kreaturenNachziehen(S1))
  gleich("Nachziehen haelt die neue Kreatur", await gehalten("luchs", "token"), true)
  gleich("mit Besitzer", JSON.stringify(geteilt()[kennung("luchs", "token")]?.karten), JSON.stringify([ID1]))
  gleich("und Bytes", geteilt()[kennung("luchs", "token")]?.bytes, 700)
  gleich("Nachziehen meldet die geholten Dateien", n?.geholt, 2)
}

abschnitt("Eine Szene ohne zugesagte Karte: Nachziehen haelt nichts")
{
  const n = await versuche(() => kreaturenNachziehen(S4))
  gleich("die Kreatur einer nicht gehaltenen Karte bleibt ungehalten", await gehalten("reh", "token"), false)
  gleich("kein Eintrag im Vorrat", Boolean(geteilt()[kennung("reh", "token")]), false)
  gleich("Nachziehen nennt den Grund", n?.grund, "nicht-zugesagt")
}

abschnitt("Dieselbe Kreatur auf zwei Karten: erst die letzte Freigabe gibt sie frei")
{
  const r = await versuche(() => karteZusagen({ release: R2, variant: "4k", karte: "k2", name: "K2",
    urls: [BM2], bytes: 10, geteilt: [] }))
  gleich("die zweite Zusage gelingt", r?.ok, true)
  gleich("der Wolf hat zwei Besitzer",
    JSON.stringify([...(geteilt()[kennung("wolf", "token")]?.karten || [])].sort()), JSON.stringify([ID1, ID2].sort()))
  await versuche(() => karteLoesen(R1, "4k", "k1"))
  gleich("nach der ersten Freigabe liegt der Wolf noch", await gehalten("wolf", "token"), true)
  gleich("der Baer der ersten Karte ist frei", await gehalten("baer", "token"), false)
  await versuche(() => karteLoesen(R2, "4k", "k2"))
  gleich("nach der zweiten Freigabe ist der Wolf frei", await gehalten("wolf", "token"), false)
  gleich("der Vorrat ist leer", Object.keys(geteilt()).length, 0)
}

// Ab hier Befunde des Kalt-Reviews (stre-T-839).
const istGehalten = (key) => gehalten(key, "token")
const abrufeVon = (abrufe, datei) => abrufe.filter((a) => a.adresse.includes(datei)).length

abschnitt("Nachziehen waehrend einer Zusage geht nicht verloren")
{
  await versuche(() => karteZusagen({ release: R1, variant: "4k", karte: "k1", name: "K1", urls: [BM, SC], bytes: 10, geteilt: [] }))
  S1.tokens.push({ texture: { src: kreatur("dachs", "token") } })
  // Die Zusage von K2 holt den Wolf; dieser Abruf wartet, bis das Nachziehen
  // seinen Eintrag geschrieben hat.
  S3.tokens.push({ texture: { src: kreatur("otter", "token") } })
  halt.datei = "otter-1-token.webp"
  halt.warte = new Promise((r) => { halt.frei = r })
  halt.angekommen = new Promise((r) => { halt.erreicht = r })
  const zusage = versuche(() => karteZusagen({ release: R2, variant: "4k", karte: "k2", name: "K2", urls: [BM2], bytes: 10, geteilt: [] }))
  const angehalten = await Promise.race([halt.angekommen.then(() => true), zusage.then(() => false)])
  gleich("Vorbedingung: die Zusage steht mitten im Abruf", angehalten, true)
  await versuche(() => kreaturenNachziehen(S1))
  gleich("Vorbedingung: der Dachs steht vor dem Ende der Zusage im Vorrat",
    Boolean(geteilt()[kennung("dachs", "token")]), true)
  halt.frei()
  await zusage
  gleich("der nachgezogene Dachs steht nach der Zusage im Vorrat",
    JSON.stringify(geteilt()[kennung("dachs", "token")]?.karten), JSON.stringify([ID1]))
  gleich("der Wolf der zweiten Karte auch", (geteilt()[kennung("wolf", "token")]?.karten || []).includes(ID2), true)
}

abschnitt("Zwei Nachziehen zugleich holen jede Datei einmal")
{
  S1.tokens.push({ texture: { src: kreatur("marder", "token") } })
  nimmAbrufe()
  const [a, b] = await Promise.all([versuche(() => kreaturenNachziehen(S1)), versuche(() => kreaturenNachziehen(S1))])
  const abrufe = nimmAbrufe()
  gleich("zusammen zwei Dateien gemeldet", (a?.geholt || 0) + (b?.geholt || 0), 2)
  gleich("der Marder wurde einmal abgerufen", abrufeVon(abrufe, "marder-1-token.webp"), 1)
}

abschnitt("Ohne Aenderung wird die Welteinstellung nicht geschrieben")
{
  const set = game.settings.set
  let geschrieben = 0
  game.settings.set = async (m, k, v) => { if (k === "beneos-stream-offline-shared") geschrieben++; return set.call(game.settings, m, k, v) }
  try {
    S1.tokens.push({ texture: { src: "tokens/spieler.webp" } })
    await versuche(() => kreaturenNachziehen(S1))
    gleich("ein oertlicher Token schreibt nichts", geschrieben, 0)
  } finally { game.settings.set = set }
}

abschnitt("Nachziehen nimmt einen Fehlvermerk zurueck")
{
  const v = geteilt()
  if (v[kennung("dachs", "token")]) v[kennung("dachs", "token")].fehlt = true
  await game.settings.set("beneos-module", "beneos-stream-offline-shared", v)
  // stre-T-1081 (Kalt-Review B3): der Vermerk dieses Browsers ist vorher leer.
  // Name und Wert als Variablen: stream-sprachen-bench zaehlt Wortliteral plus
  // Objekt sonst als Aufrufstelle einer Uebersetzung.
  const SEEN = "beneos-stream-offline-seen", leer = {}
  await game.settings.set("beneos-module", SEEN, leer)
  for (const s of [...ablage.keys()]) if (s.includes("dachs-1-token")) ablage.delete(s)
  gleich("Vorbedingung: der Dachs liegt nicht mehr", await istGehalten("dachs"), false)
  await versuche(() => kreaturenNachziehen(S1))
  gleich("der Dachs liegt wieder", await istGehalten("dachs"), true)
  gleich("der Fehlvermerk ist weg", geteilt()[kennung("dachs", "token")]?.fehlt, undefined)
  gleich("V12 Nachziehen: der nachgezogene Dachs steht im Vermerk dieses Browsers",
    JSON.stringify(Object.values((game.settings.get("beneos-module", SEEN) || {})[kennung("dachs", "token")] || {})), "[1]")
}

/**
 * stre-T-056 Teil D: in einer Download-Welt haelt `offlineHalten` nichts, der
 * Abruf liest dort nicht aus dem Speicher. Das Netz unter dem Nachziehen, das
 * an `karteZusagen` vorbeigeht. Zwei Werte: derselbe Token in der Stream-Welt
 * wird geholt.
 */
abschnitt("Download-Welt: Nachziehen ruft nichts ab (stre-T-056 Teil D)")
{
  const MODUS = "beneos-stream-install-mode"
  const { offlineHalten } = await import("./stream-fetch.mjs")
  S1.tokens.push({ texture: { src: kreatur("iltis", "token") } })
  await game.settings.set("beneos-module", MODUS, "download")
  nimmAbrufe()
  const n = await versuche(() => kreaturenNachziehen(S1))
  const direkt = await versuche(() => offlineHalten([torAdresse("iltis", "token")]))
  const abrufe = nimmAbrufe()
  gleich("Download-Welt: Nachziehen ruft 0 Dateien ab", abrufeVon(abrufe, "iltis-1-token.webp"), 0)
  gleich("Download-Welt: der Iltis bleibt ungehalten, offlineHalten meldet downloadWelt",
    JSON.stringify([await istGehalten("iltis"), direkt?.downloadWelt, direkt?.gehalten]), "[false,true,0]")
  await game.settings.set("beneos-module", MODUS, "stream")
  nimmAbrufe()
  await versuche(() => kreaturenNachziehen(S1))
  gleich("Gegenwert Stream-Welt: Nachziehen holt den Iltis",
    JSON.stringify([abrufeVon(nimmAbrufe(), "iltis-1-token.webp"), await istGehalten("iltis")]), "[1,true]")
}

/**
 * stre-T-056 Teil D, der sichtbare Weg: Rechtsklick "Keep offline" auf eine
 * Szene. Der Eintrag bleibt sichtbar (Entscheid "mit Hinweis"), auch wenn die
 * Karte nicht ins Kontingent passte; sein Rueckruf zeigt den Hinweis
 * DownloadWorld und keine Meldung "Fetching". Zwei Werte: in der Stream-Welt
 * zeigt derselbe Rueckruf "Fetching", und eine zu grosse Karte bekommt den
 * roten Eintrag.
 */
abschnitt("Download-Welt: Keep offline zeigt den Hinweis (stre-T-056 Teil D)")
{
  const MODUS = "beneos-stream-install-mode"
  globalThis.HTMLElement ??= class HTMLElement {}
  const SU = await import("./stream-scene-ui.mjs")
  SU.installStreamSceneUi()
  const menue = () => haken.liste.filter((h) => h.name === "getSceneContextOptions").at(-1)?.fn({}, []) ?? []
  const li = [{ dataset: { sceneId: "s4" } }]
  const sichtbar = () => menue().map((e) => `${e.classes || "normal"}:${Boolean(e.condition(li))}`).join(" ")
  const hatteGet = Object.prototype.hasOwnProperty.call(game.scenes, "get")
  game.scenes.get = (id) => game.scenes.find((s) => s.id === id)
  const vorherNav = Object.getOwnPropertyDescriptor(globalThis, "navigator")
  try {
    // Ein Browser mit 100 Bytes: die Karte k3 (400 Bytes) passt nicht.
    o.kontingentVergessenFuerPruefsatz?.()
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: { storage: { estimate: async () => ({ quota: 100, usage: 0 }) } } })
    await versuche(() => o.warmeZustaende())
    gleich("Vorbedingung: der Zustand von s4 ist bekannt und passt nicht",
      JSON.stringify([o.zustandAusCache("s4")?.bekannt, o.zustandAusCache("s4")?.passt]), "[true,false]")

    await game.settings.set("beneos-module", MODUS, "download")
    gleich("Download-Welt: Keep offline sichtbar, kein roter Eintrag",
      sichtbar(), "normal:true beneos-offline-voll:false normal:false")
    meldungen.length = 0
    nimmAbrufe()
    const r = await versuche(() => o.schalteKarte("s4"))
    const tor = nimmAbrufe().filter((a) => a.adresse.startsWith(`${BASIS}/offline/`)).length
    const texte = meldungen.map((m) => `${m.art} ${m.text === o.DOWNLOAD_WELT_TEXT ? "DownloadWorld" : m.text}`).join(" | ")
    gleich("Download-Welt: Rueckruf zeigt den Hinweis DownloadWorld und kein Fetching", texte, "warn DownloadWorld")
    gleich("Download-Welt: grund download-welt, das Tor wird nicht gefragt", JSON.stringify([r?.grund, tor]), JSON.stringify(["download-welt", 0]))

    await game.settings.set("beneos-module", MODUS, "stream")
    gleich("Gegenwert Stream-Welt: die zu grosse Karte bekommt den roten Eintrag",
      sichtbar(), "normal:false beneos-offline-voll:true normal:false")
    o.kontingentVergessenFuerPruefsatz?.()
    if (vorherNav) Object.defineProperty(globalThis, "navigator", vorherNav)
    else delete globalThis.navigator
    meldungen.length = 0
    await versuche(() => o.schalteKarte("s4"))
    gleich("Gegenwert Stream-Welt: derselbe Rueckruf zeigt Fetching",
      meldungen[0]?.text, "BENEOS.Stream.Offline.Fetching1")
    await versuche(() => karteLoesen("beneos_bm_0003", "4k", "k3"))
  } finally {
    await game.settings.set("beneos-module", MODUS, "stream")
    o.kontingentVergessenFuerPruefsatz?.()
    if (vorherNav) Object.defineProperty(globalThis, "navigator", vorherNav)
    else delete globalThis.navigator
    if (!hatteGet) delete game.scenes.get
  }
}

/*
 * DOWNLOAD-WELT, ORDNER UND RELEASE-KACHEL (stre-T-056 Teil D). Beide laufen
 * durch `ordnerDialog`. In einer Download-Welt kommt der Hinweis VOR der
 * Vorschau, es oeffnet sich kein Dialog. Zwei Werte: in der Stream-Welt kommt
 * kein Hinweis, der Weg laeuft weiter in die Vorschau. Die Probe steht hier und
 * nicht in stream-ordner-einleitung, weil nur dieser Satz Sabotagen hat (D5).
 */
abschnitt("Download-Welt: Ordner und Release-Kachel zeigen den Hinweis, keinen Dialog (stre-T-056 Teil D)")
{
  const MODUS = "beneos-stream-install-mode"
  const SU = await import("./stream-scene-ui.mjs")
  const api = foundry.applications.api
  const vorherDialog = api.DialogV2
  let dialoge = 0
  api.DialogV2 = { confirm: async () => { dialoge++; return false }, prompt: async () => { dialoge++ }, wait: async () => { dialoge++ } }
  const lauf = async () => {
    meldungen.length = 0
    dialoge = 0
    let wurf = ""
    // Eine echte Streamszene (s4, Karte k3): nur mit ihr oeffnet die Stream-Welt
    // den Dialog, sonst bliebe "kein Dialog" auch ohne Wache gruen.
    try { await SU.releaseOfflineSchalten([game.scenes.find((x) => x.id === "s4")], "halten") } catch (e) { wurf = String(e?.message || e) }
    return { texte: meldungen.map((m) => `${m.art} ${m.text === o.DOWNLOAD_WELT_TEXT ? "DownloadWorld" : m.text}`), dialoge, wurf }
  }
  try {
    await game.settings.set("beneos-module", MODUS, "download")
    const d = await lauf()
    gleich("Download-Welt: genau der Hinweis DownloadWorld als Warnung", JSON.stringify(d.texte), JSON.stringify(["warn DownloadWorld"]))
    gleich("Download-Welt: es oeffnet sich kein Dialog", JSON.stringify([d.dialoge, d.wurf]), JSON.stringify([0, ""]))
    await game.settings.set("beneos-module", MODUS, "stream")
    const s = await lauf()
    gleich("Gegenwert Stream-Welt: kein Hinweis DownloadWorld, der Weg geht in die Vorschau",
      JSON.stringify([s.texte.includes("warn DownloadWorld"), s.dialoge, s.wurf]), JSON.stringify([false, 1, ""]))
  } finally {
    await game.settings.set("beneos-module", MODUS, "stream")
    api.DialogV2 = vorherDialog
  }
}

/*
 * V5 (stre-T-1081, Nebenbefund): ein geteilter Eintrag mit Fehlvermerk liegt
 * nicht im Speicher und kostet beim Zusagen wieder Kontingent (wie `braucht` in
 * `karteZusagen`). Die Vorschau zaehlte ihn bis stre-T-1081 als vorhanden,
 * waehrend `frei` ihn ueber `vorratsstand` herausrechnete: die Kosten waren um
 * seine Bytes zu klein. Zwei Werte: ohne Vermerk kostet er nichts.
 */
abschnitt("Vorschau: ein geteilter Eintrag mit Fehlvermerk kostet seine Bytes (stre-T-1081)")
{
  // Eigene Kennung, nicht beneos_bm_0006: MO-163 (m) belegt sie weiter unten
  // mit einem anderen Manifest, und das hier geladene bliebe gemerkt.
  const R6 = "beneos_bm_0016"
  const KOMPASS = kartenDatei(R6, "map_assets/kompass.webp")
  const KENNUNG_K = `${R6}|4k|map_assets/kompass.webp`
  MANIFESTE[R6] = { entries: [{ key: "k6-bm.webm", bytes: 600 }, { key: "map_assets/kompass.webp", bytes: 70 }],
    places: [{ id: "k6", name: "K6", files: ["k6-bm.webm"] }] }
  const S6 = szene("s16", kartenDatei(R6, "k6-bm.webm"), [])
  S6.tiles = [{ texture: { src: KOMPASS } }]
  game.scenes.push(S6)
  const SHARED = "beneos-stream-offline-shared"
  const vorherGeteilt = game.settings.get("beneos-module", SHARED)
  try {
    indexVergessen()
    await game.settings.set("beneos-module", SHARED, { ...vorherGeteilt, [KENNUNG_K]: { bytes: 70, karten: ["x|y|z"], fehlt: true } })
    const vf = await versuche(() => o.szenenVorschau([S6]))
    const zf = await versuche(() => o.szenenzustand(S6))
    gleich("V5 Ordner: der vermerkte Eintrag kostet seine Bytes", vf?.bytes, 670)
    gleich("V5 Szene: der vermerkte Eintrag kostet seine Bytes", zf?.geteiltBytes, 70)
    await game.settings.set("beneos-module", SHARED, { ...vorherGeteilt, [KENNUNG_K]: { bytes: 70, karten: ["x|y|z"] } })
    const vg = await versuche(() => o.szenenVorschau([S6]))
    const zg = await versuche(() => o.szenenzustand(S6))
    gleich("V5 Gegenwert: ohne Vermerk kostet der Eintrag nichts",
      JSON.stringify([vg?.bytes, zg?.geteiltBytes]), JSON.stringify([600, 0]))
  } finally {
    await game.settings.set("beneos-module", SHARED, vorherGeteilt)
    game.scenes.splice(game.scenes.indexOf(S6), 1)
    indexVergessen()
  }
}

/*
 * stre-T-1121: Szene und Ordner rechnen die geteilten Dateien wie die Zusage,
 * je gueltiger Pruefsumme einmal (`geteiltKostet`). Ein Symbol, dessen Bytes
 * unter anderem Namen schon liegen, kostet nichts, und zwei Karten mit
 * demselben Symbol unter zwei Namen kosten es einmal. Sonst graut das Menue
 * eine Karte aus, deren Zusage durchginge. Eigene Releases 0231 und 0232.
 */
abschnitt("Vorschau: geteilte Dateien kosten je Pruefsumme einmal (stre-T-1121)")
{
  const RA = "beneos_bm_0231", RB = "beneos_bm_0232"
  const SUMME = "f1".repeat(32)
  MANIFESTE[RA] = { entries: [{ key: "ka-bm.webm", bytes: 500 }, { key: "map_assets/t1121-o1.webp", bytes: 70, sha256: SUMME }],
    places: [{ id: "ka", name: "KA", files: ["ka-bm.webm"] }] }
  MANIFESTE[RB] = { entries: [{ key: "kb-bm.webm", bytes: 600 }, { key: "map_assets/t1121-o2.webp", bytes: 70, sha256: SUMME }],
    places: [{ id: "kb", name: "KB", files: ["kb-bm.webm"] }] }
  const SA = szene("s1121a", kartenDatei(RA, "ka-bm.webm"), [])
  SA.tiles = [{ texture: { src: kartenDatei(RA, "map_assets/t1121-o1.webp") } }]
  const SB = szene("s1121b", kartenDatei(RB, "kb-bm.webm"), [])
  SB.tiles = [{ texture: { src: kartenDatei(RB, "map_assets/t1121-o2.webp") } }]
  game.scenes.push(SA, SB)
  const SHARED = "beneos-stream-offline-shared"
  const vorherGeteilt = game.settings.get("beneos-module", SHARED)
  try {
    indexVergessen()
    await game.settings.set("beneos-module", SHARED, { ...vorherGeteilt })
    const ordner = await versuche(() => o.szenenVorschau([SA, SB]))
    gleich("T-1121 O1 Ordner: zwei Karten, ein Symbol unter zwei Namen, kostet einmal", ordner?.bytes, 1170)
    await game.settings.set("beneos-module", SHARED, { ...vorherGeteilt,
      [`${RA}|4k|map_assets/t1121-o1.webp`]: { bytes: 70, karten: [`${RA}|4k|ka`], sha: SUMME } })
    const zb = await versuche(() => o.szenenzustand(SB))
    gleich("T-1121 S1 Szene: gleiche Pruefsumme unter anderem Namen gehalten, kostet nichts", zb?.geteiltBytes, 0)
  } finally {
    await game.settings.set("beneos-module", SHARED, vorherGeteilt)
    game.scenes.splice(game.scenes.indexOf(SA), 1)
    game.scenes.splice(game.scenes.indexOf(SB), 1)
    indexVergessen()
  }
}

abschnitt("Wer nachzieht: der setzende Spielleiter, beim Spieler der aktive")
{
  const { sollNachziehen } = o
  const user = game.user, users = game.users
  const tok = { parent: S1 }
  const recht = () => true
  const leute = { ich: { id: "ich", isGM: true, can: recht }, gm2: { id: "gm2", isGM: true, can: recht },
    spieler: { id: "spieler", isGM: false, can: recht } }
  game.user = leute.ich
  game.users = { get: (id) => leute[id], activeGM: leute.ich }
  try {
    gleich("eigener Token: ja", sollNachziehen(tok, null, "ich"), true)
    gleich("Token eines anderen Spielleiters: nein", sollNachziehen(tok, null, "gm2"), false)
    gleich("Spielertoken beim aktiven Spielleiter: ja", sollNachziehen(tok, null, "spieler"), true)
    game.users = { get: (id) => leute[id], activeGM: leute.gm2 }
    gleich("Spielertoken bei einem nicht aktiven Spielleiter: nein", sollNachziehen(tok, null, "spieler"), false)
    gleich("verschobener Token: nein", sollNachziehen(tok, { x: 100 }, "ich"), false)
    gleich("neues Bild: ja", sollNachziehen(tok, { texture: { src: "x" } }, "ich"), true)
    gleich("neuer Ring: ja", sollNachziehen(tok, { ring: { enabled: true } }, "ich"), true)
    game.user = leute.spieler
    gleich("ein Spieler zieht nie nach", sollNachziehen(tok, null, "spieler"), false)
  } finally { game.user = user; game.users = users }
}

abschnitt("MO-163: Speichern scheitert beim Offline-Schalten einer Szene")
{
  // MO-107 #1, (e). `schalteKarte` liest `game.scenes?.get`; hier ist
  // `game.scenes` ein Array, also bekommt es fuer diesen Abschnitt ein `get`
  // (Muster stream-hakenfehler.test.mjs). Der Gegenwert ohne Wurf steht in
  // derselben Probe.
  const { meldungen } = await import("../../tools/lib/foundry-attrappe.mjs")
  const szenen = game.scenes
  szenen.get = (id) => szenen.find((s) => s.id === id)
  const altSet = game.settings.set
  const altFormat = game.i18n.format
  const zuruecksetzen = async () => {
    ablage.clear()
    indexVergessen?.()
    await game.settings.set("beneos-module", "beneos-stream-offline-held", {})
    await game.settings.set("beneos-module", "beneos-stream-offline-shared", {})
  }
  const schluessel = (liste) => liste.map((m) => m.text).filter((t) => t.startsWith("BENEOS.Stream.Offline.Kept") || t.startsWith("BENEOS.Stream.Offline.KeepFailed"))
  try {
    await zuruecksetzen()
    meldungen.length = 0
    const gut = await versuche(() => o.schalteKarte("s5"))
    const gutMeldung = schluessel(meldungen)

    await zuruecksetzen()
    meldungen.length = 0
    game.settings.set = async function (modul, n, wert) {
      if (n === "beneos-stream-offline-held") throw new Error("EACCES: Welteinstellung nicht schreibbar")
      return altSet.call(this, modul, n, wert)
    }
    const r = await versuche(() => o.schalteKarte("s5"))
    game.settings.set = altSet
    gleich("(e) Speichern scheitert: KeepFailedNotSaved statt Kept (ohne Wurf: Kept)",
      JSON.stringify([r?.ok, schluessel(meldungen), gut?.ok, gutMeldung]),
      JSON.stringify([false, ["BENEOS.Stream.Offline.KeepFailedNotSaved"], true, ["BENEOS.Stream.Offline.Kept"]]))

    // (e2) MO-201: Derselbe Satz erscheint, wenn das Kartenverzeichnis scheitert
    // und wenn der Gemeinschaftsvorrat scheitert. Er darf darum keines von
    // beiden nennen. Fuer einen Assistenten ohne das Recht "Modify
    // Configuration Settings" scheitert jeder neue Versuch, also nennt er
    // auch den zweiten Rat. Der Satz steht dreimal: in en.json, im
    // Rueckfalltext von `schalteKarte` und im Rueckfalltext des Ordnerdialogs.
    // Den von `schalteKarte` zeigt ein echter Aufruf, bei dem `format` nichts
    // liefert, die beiden anderen stehen in ihren Dateien.
    const SOLL = "\"{name}\" was not kept: this world's offline settings could not be saved. Try again, or ask a Gamemaster who can modify configuration settings."
    const { readFileSync } = await import("node:fs")
    const en = JSON.parse(readFileSync(new URL("../../lang/en.json", import.meta.url), "utf8"))["BENEOS.Stream.Offline.KeepFailedNotSaved"] ?? null
    await zuruecksetzen()
    meldungen.length = 0
    game.i18n.format = () => ""
    game.settings.set = async function (modul, n, wert) {
      if (n === "beneos-stream-offline-held") throw new Error("EACCES: Welteinstellung nicht schreibbar")
      return altSet.call(this, modul, n, wert)
    }
    await versuche(() => o.schalteKarte("s5"))
    game.settings.set = altSet
    game.i18n.format = altFormat
    const rueckKarte = meldungen.map((m) => m.text).find((t) => t.includes(" was not kept: "))?.replace(/^"[^"]*"/, "\"{name}\"") ?? null
    const ordner = readFileSync(new URL("./stream-scene-ui.mjs", import.meta.url), "utf8")
      .match(/"BENEOS\.Stream\.Offline\.KeepFailedNotSaved",\s*\{[^}]*\},\s*("(?:[^"\\]|\\.)*")\)/)
    const rueckOrdner = ordner ? JSON.parse(ordner[1]) : null
    gleich("(e2) KeepFailedNotSaved stimmt fuer Vorrat und Verzeichnis: en.json und beide Rueckfalltexte gleich, mit dem Rat an einen Gamemaster",
      JSON.stringify([en, rueckKarte, rueckOrdner]), JSON.stringify([SOLL, SOLL, SOLL]))
  } finally {
    game.settings.set = altSet
    game.i18n.format = altFormat
    delete szenen.get
    await zuruecksetzen()
  }
}

abschnitt("MO-163: die Karte einer Mehrebenen-Szene kommt aus ihrer ersten Ebene")
{
  // MO-107 #7, (m), Plan-Review B8. `karteZuSzene` liest die Pflichtliste von
  // heute (`ersteStufe`). Traegt die zweite Ebene ein Bild eines anderen
  // Platzes, der im Manifest VOR dem Platz der ersten steht, kommt trotzdem
  // der Platz der ersten Ebene, wie an 692f5d24. Die Gegenwerte (nur die
  // erste Ebene, und die erste Ebene auf dem vorderen Platz) stehen in derselben Probe.
  const R6 = "beneos_bm_0006"
  MANIFESTE[R6] = {
    entries: [{ key: "vorn-bm.webm", bytes: 600 }, { key: "hinten-bm.webm", bytes: 700 }],
    places: [{ id: "vorn", name: "VORN", files: ["vorn-bm.webm"] }, { id: "hinten", name: "HINTEN", files: ["hinten-bm.webm"] }],
  }
  const ebene = (id, src) => ({ id, background: { src }, foreground: { src: null } })
  const v14 = (id, stufen) => {
    const levels = new Map(stufen.map((s) => [s.id, s]))
    levels.sorted = [...stufen]
    return { id, firstLevel: stufen[0], initialLevel: stufen[0], levels, tiles: [], notes: [], tokens: [], _source: {} }
  }
  const HINTEN = kartenDatei(R6, "hinten-bm.webm"), VORN = kartenDatei(R6, "vorn-bm.webm")
  const zwei = v14("s6", [ebene("L1", HINTEN), ebene("L2", VORN)])
  const eine = v14("s7", [ebene("L1", HINTEN)])
  const vornErst = v14("s8", [ebene("L1", VORN), ebene("L2", HINTEN)])
  const platzVon = async (sz) => (await versuche(() => o.karteZuSzene(sz)))?.karte ?? null
  gleich("(m) zweite Ebene auf einem Platz weiter vorn im Manifest: die Karte der ersten Ebene (Gegenwerte: eine Ebene, erste Ebene vorn)",
    JSON.stringify([await platzVon(zwei), await platzVon(eine), await platzVon(vornErst)]),
    JSON.stringify(["hinten", "hinten", "vorn"]))
}

abschnitt("MO-163: was eine Karte offline mitnimmt, kommt aus der ersten Ebene ihrer Szenen")
{
  // Kalt-Review 55b427a0. Szene X: Ebene 1 Karte A, Ebene 2 Karte B, Symbol
  // sx, Kreatur marder. Szene Y: Ebene 1 Karte B, Symbol sy, Kreatur dachs.
  // Ohne Netz scheitert X an Ebene 1, also gehoeren sx und marder zu A, nicht
  // zu B. Sonst holt B Dateien, die ihr nichts nuetzen, und eine Zusage von B
  // von vor dem Update stuende beim Weltstart als unvollstaendig da.
  // Die Gegenwerte ueber Ebene 1 stehen je in derselben Probe.
  const R9 = "beneos_bm_0009"
  MANIFESTE[R9] = {
    entries: [{ key: "a-bm.webm", bytes: 100 }, { key: "b-bm.webm", bytes: 200 },
      { key: "map_assets/sx.webp", bytes: 7 }, { key: "map_assets/sy.webp", bytes: 9 }],
    places: [{ id: "a", name: "A", files: ["a-bm.webm"] }, { id: "b", name: "B", files: ["b-bm.webm"] }],
  }
  const A = kartenDatei(R9, "a-bm.webm"), B = kartenDatei(R9, "b-bm.webm")
  const SX = kartenDatei(R9, "map_assets/sx.webp"), SY = kartenDatei(R9, "map_assets/sy.webp")
  const ebene = (id, src) => ({ id, background: { src }, foreground: { src: null } })
  const v14 = (id, stufen, symbol, tier) => {
    const levels = new Map(stufen.map((s) => [s.id, s]))
    levels.sorted = [...stufen]
    return { id, name: id, firstLevel: stufen[0], initialLevel: stufen[0], levels, tiles: [],
      notes: [{ texture: { src: symbol } }], tokens: [{ texture: { src: kreatur(tier, "token") } }], _source: {} }
  }
  const X = v14("sx", [ebene("L1", A), ebene("L2", B)], SX, "marder")
  const Y = v14("sy", [ebene("L1", B)], SY, "dachs")
  const vorherSzenen = game.scenes
  const vorherHeld = structuredClone(game.settings.get("beneos-module", "beneos-stream-offline-held") || {})
  const vorherGeteilt = structuredClone(geteilt())
  const name = (u) => String(u).split("/").pop()
  const fehltVon = (p, karte) => (p?.fehlend || []).filter((e) => e.release === R9 && e.karte === karte)
    .flatMap((e) => (e.fehlendeDateien || []).map(name)).filter((n) => n.startsWith("s"))
  try {
    globalThis.game.scenes = [...vorherSzenen, X, Y]
    indexVergessen()
    const kB = await versuche(() => o.karteZuSzene(Y))
    const kA = await versuche(() => o.karteZuSzene(X))
    gleich("(o) die Karte auf Ebene 2 einer fremden Szene bringt deren Symbol nicht mit (Ebene 1: Symbol dabei)",
      JSON.stringify([(kB?.geteilt || []).map((g) => name(g.url)), (kA?.geteilt || []).map((g) => name(g.url))]),
      JSON.stringify([["sy.webp"], ["sx.webp"]]))

    const zB = await versuche(() => karteZusagen({ ...kB, geteilt: [{ url: SY, bytes: 9 }] }))
    gleich("(q) Zusage von B haelt die Kreatur ihrer eigenen Szene, nicht die der fremden (Ebene 1: dachs gehalten)",
      JSON.stringify([zB?.ok, await gehalten("dachs", "token"), await gehalten("marder", "token")]),
      JSON.stringify([true, true, false]))

    const nX = await versuche(() => kreaturenNachziehen(X))
    gleich("(r) Nachziehen auf X ohne gehaltene Karte A: nicht-zugesagt, marder bleibt ungehalten",
      JSON.stringify([nX?.grund, await gehalten("marder", "token")]), JSON.stringify(["nicht-zugesagt", false]))

    const held = structuredClone(game.settings.get("beneos-module", "beneos-stream-offline-held") || {})
    held[`${R9}|4k|a`] = { release: R9, variant: "4k", karte: "a", name: "A", urls: [A], bytes: 100, geteilt: [] }
    await game.settings.set("beneos-module", "beneos-stream-offline-held", held)
    indexVergessen()
    const p = await versuche(() => pruefeVorrat())
    gleich("(p) pruefeVorrat: B mit sy ist vollstaendig, A ohne sx fehlt sx (Ebene 1 zaehlt weiter)",
      JSON.stringify([fehltVon(p, "b"), fehltVon(p, "a")]), JSON.stringify([[], ["sx.webp"]]))
  } finally {
    globalThis.game.scenes = vorherSzenen
    await game.settings.set("beneos-module", "beneos-stream-offline-held", vorherHeld)
    await game.settings.set("beneos-module", "beneos-stream-offline-shared", vorherGeteilt)
    indexVergessen()
  }
}

abschnitt("MO-164: Speichern scheitert beim Loesen einer Szene und beim Verfall")
{
  // (g) `schalteKarte` auf eine zugesagte Karte: scheitert das Speichern,
  // meldet sie ReleaseFailedNotSaved und nicht Released. (h) `beimWeltstart`
  // mit abgelaufener Frist: scheitert das Speichern, faellt nichts, der Bericht
  // traegt `verfallGescheitert`, die Pruefung laeuft, und das Protokoll sagt
  // nicht "nichts verfallen". `game.scenes` bekommt ein `get` wie in MO-163 (e);
  // `offline-last-seen` liegt weiter zurueck als VERFALL_TAGE, und `berechtigt`
  // ist false, sonst setzte `berechtigungGesehen` die Frist frisch. Die
  // Gegenwerte ohne Wurf stehen in der Probe ihres roten Falls.
  const { meldungen } = await import("../../tools/lib/foundry-attrappe.mjs")
  const szenen = game.scenes
  szenen.get = (id) => szenen.find((s) => s.id === id)
  const altSet = game.settings.set
  const sperre = () => {
    game.settings.set = async function (modul, n, wert) {
      if (n === "beneos-stream-offline-held") throw new Error("EACCES: Welteinstellung nicht schreibbar")
      return altSet.call(this, modul, n, wert)
    }
  }
  const zuruecksetzen = async () => {
    game.settings.set = altSet
    ablage.clear()
    indexVergessen?.()
    await game.settings.set("beneos-module", "beneos-stream-offline-held", {})
    await game.settings.set("beneos-module", "beneos-stream-offline-shared", {})
  }
  const loeseMeldung = (liste) => liste.map((m) => m.text).filter((t) => t.startsWith("BENEOS.Stream.Offline.Released") || t.startsWith("BENEOS.Stream.Offline.ReleaseFailed"))
  const protokoll = async (fn) => {
    const zeilen = []
    const altLog = console.log, altWarn = console.warn
    console.log = (...a) => zeilen.push(a.map(String).join(" "))
    console.warn = (...a) => zeilen.push(a.map(String).join(" "))
    try { return { wert: await fn(), zeilen } } finally { console.log = altLog; console.warn = altWarn }
  }
  try {
    // (g)
    await zuruecksetzen()
    await versuche(() => o.schalteKarte("s5"))
    meldungen.length = 0
    const gut = await versuche(() => o.schalteKarte("s5"))
    const gutMeldung = loeseMeldung(meldungen)
    await zuruecksetzen()
    await versuche(() => o.schalteKarte("s5"))
    meldungen.length = 0
    sperre()
    const r = await versuche(() => o.schalteKarte("s5"))
    game.settings.set = altSet
    gleich("(g) Loesen ueber den Rechtsklick, Speichern scheitert: ReleaseFailedNotSaved statt Released (ohne Wurf: Released)",
      JSON.stringify([r?.ok, loeseMeldung(meldungen), gut?.ok, gutMeldung]),
      JSON.stringify([false, ["BENEOS.Stream.Offline.ReleaseFailedNotSaved"], true, ["BENEOS.Stream.Offline.Released"]]))

    // (h)
    const ALT = Date.now() - (o.VERFALL_TAGE + 2) * 24 * 60 * 60 * 1000
    const vorbereiten = async () => {
      await zuruecksetzen()
      await versuche(() => o.schalteKarte("s5"))
      await game.settings.set("beneos-module", "beneos-stream-offline-last-seen", ALT)
      await game.settings.set("beneos-module", "beneos-stream-offline-warnungen", 0)
    }
    await vorbereiten()
    const gutW = await protokoll(() => versuche(() => o.beimWeltstart({ berechtigt: false })))
    await vorbereiten()
    sperre()
    const w = await protokoll(() => versuche(() => o.beimWeltstart({ berechtigt: false })))
    game.settings.set = altSet
    const neueZeile = w.zeilen.some((z) => z.includes("Offline-Vorrat sollte verfallen, das Verzeichnis liess sich nicht speichern"))
    const alteZeile = w.zeilen.some((z) => z.includes("nichts verfallen"))
    gleich("(h) Weltstart nach Fristablauf, Speichern scheitert: verfallGescheitert, kein verfallen, Pruefung gelaufen, neue Logzeile statt \"nichts verfallen\" (ohne Wurf: eine Karte verfallen)",
      JSON.stringify([w.wert?.verfallGescheitert, w.wert?.verfallen, Boolean(w.wert?.stand), neueZeile, alteZeile, gutW.wert?.verfallen]),
      JSON.stringify([true, undefined, true, true, false, 1]))
  } finally {
    game.settings.set = altSet
    delete szenen.get
    await game.settings.set("beneos-module", "beneos-stream-offline-last-seen", 0)
    await zuruecksetzen()
  }
}

abschnitt("MO-194: nachgezogene Kreatur bei nicht speicherbarem Vorrat bleibt ueber den Weltstart geschuetzt")
{
  // Probe 4.2 aus dem Plan. Karte k6 zusagen, danach den Marder auf ihre Szene
  // setzen und nachziehen, waehrend der Gemeinschaftsvorrat nicht speicherbar
  // ist. Ohne weiteres Token-Ereignis folgt der Weltstart. Ohne Abgleich
  // nimmt `verwaisteLoesen` dem Marder dort den Dauerstempel, und niemand
  // meldet es. `berechtigt: true` setzt die Frist frisch, damit nichts verfaellt.
  const { vorratsSchluessel } = await import("./stream-fetch.mjs")
  const R6 = "beneos_bm_0006"
  MANIFESTE[R6] = platz("k6", [["k6-bm.webm", 600]])
  const BM6 = kartenDatei(R6, "k6-bm.webm")
  const S6 = szene("s6", BM6, [kreatur("dachs", "token")])
  const ID6 = `${R6}|4k|k6`
  const MARDER = kennung("marder", "token")
  const szenen = game.scenes
  const altSet = game.settings.set
  const sperre = () => {
    game.settings.set = async function (modul, n, wert) {
      if (n === "beneos-stream-offline-shared") throw new Error("EACCES: Welteinstellung nicht schreibbar")
      return altSet.call(this, modul, n, wert)
    }
  }
  // Die Ablage unter demselben Schluessel lesen, unter dem das Modul ablegt (Auflage 2 aus plan-v2).
  const liegtInAblage = (u) => [...ablage.keys()].some((s) => s.split("?")[0] === vorratsSchluessel(u).split("?")[0])
  try {
    game.settings.set = altSet
    ablage.clear()
    indexVergessen()
    await game.settings.set("beneos-module", "beneos-stream-offline-held", {})
    await game.settings.set("beneos-module", "beneos-stream-offline-shared", {})
    await game.settings.set("beneos-module", "beneos-stream-offline-last-seen", Date.now())
    szenen.push(S6)
    const zu = await versuche(() => karteZusagen({ release: R6, variant: "4k", karte: "k6", name: "K6", urls: [BM6], bytes: 10, geteilt: [] }))
    S6.tokens.push({ texture: { src: kreatur("marder", "token") } })
    indexVergessen()
    sperre()
    await versuche(() => kreaturenNachziehen(S6))
    game.settings.set = altSet
    gleich("MO-194 Vorbedingung: Zusage gelingt, der Marder ist nach dem Nachziehen gehalten, steht aber nicht im Vorrat",
      JSON.stringify([zu?.ok, await gehalten("marder", "token"), geteilt()[MARDER] ?? null]), JSON.stringify([true, true, null]))

    // (k): erster Weltstart bei weiter gesperrtem Vorrat. Der Abgleich kann den
    // Marder nicht eintragen; `verwaisteLoesen` darf ihm den Dauerstempel trotzdem
    // nicht nehmen, sonst traegt ihn kein spaeterer Weltstart mehr nach (Kalt-Review MO-194).
    const warnK = []
    const altWarn = console.warn
    console.warn = (...a) => warnK.push(a.map(String).join(" "))
    sperre()
    let wk
    try { wk = await versuche(() => o.beimWeltstart({ berechtigt: true })) } finally { game.settings.set = altSet; console.warn = altWarn }
    gleich("MO-194 (k) Weltstart bei gesperrtem Vorrat: der Marder behaelt den Dauerstempel, kein Eintrag, Warnzeile 'nicht eingetragen'",
      JSON.stringify([await gehalten("marder", "token"), geteilt()[MARDER] ?? null, warnK.some((z) => z.includes("nicht eingetragen")), wk?.wurf ?? null]),
      JSON.stringify([true, null, true, null]))

    const w =await versuche(() => o.beimWeltstart({ berechtigt: true }))
    const nachher = geteilt()[MARDER] ?? null
    gleich("MO-194 (j) nach dem Weltstart behaelt der Marder den Dauerstempel und steht mit der Karte im Vorrat",
      JSON.stringify([await gehalten("marder", "token"), nachher?.karten ?? null, w?.wurf ?? null]), JSON.stringify([true, [ID6], null]))
    gleich("MO-194 (i) der neue Vorrat-Eintrag des Marders traegt die Groesse aus der Ablage, nicht 0",
      nachher?.bytes ?? null, 80)
    gleich("MO-194 Messzeile: die Bytes des Marders liegen nach dem Weltstart in der Ablage",
      liegtInAblage(torAdresse("marder", "token")), true)
  } finally {
    game.settings.set = altSet
    const i = szenen.indexOf(S6)
    if (i >= 0) szenen.splice(i, 1)
    delete MANIFESTE[R6]
    ablage.clear()
    indexVergessen()
    await game.settings.set("beneos-module", "beneos-stream-offline-held", {})
    await game.settings.set("beneos-module", "beneos-stream-offline-shared", {})
  }
}

/*
 * MO-209: Offline-Daten aendert nur, wer Welteinstellungen schreiben darf.
 * Der Vorrat steht in Welteinstellungen, Foundry verlangt dafuer
 * SETTINGS_MODIFY (v13 setting.mjs :81-93). Ein Assistenz-Spielleiter hat
 * `isGM`, das Recht nur auf Freigabe des Besitzers. Je Stelle zwei Werte:
 * ohne Recht geschieht nichts, mit Recht laeuft der alte Weg. Probe (c) aus
 * dem Plan umgedreht: ein Spieler MIT dem Recht bleibt trotzdem draussen.
 */
abschnitt("MO-209: Offline-Daten nur mit dem Recht SETTINGS_MODIFY")
{
  const { readFileSync } = await import("node:fs")
  const S = await import("./stream-settings.mjs")
  const SU = await import("./stream-scene-ui.mjs")
  const W = await import("./stream-offline-window.mjs")
  const nutzerVorher = game.user
  const recht = (ja) => (p) => ja && p === "SETTINGS_MODIFY"
  const als = (isGM, ja) => { game.user = { id: "nutzer", isGM, active: true, can: recht(ja) } }
  const KEIN_RECHT = "BENEOS.Stream.Offline.NoSettingsRight"
  const warnungOhneRecht = () => meldungen.filter((m) => m.art === "warn" && m.text === KEIN_RECHT).length
  const api = foundry.applications.api
  const dialogVorher = api.DialogV2
  const escapeVorher = foundry.utils.escapeHTML
  try {
    // Die Funktion selbst: isGM UND das Recht.
    const fr = typeof S.offlineSchreibrecht === "function" ? S.offlineSchreibrecht : null
    gleich("Schreibrecht: GM mit Recht ja, Assistent ohne Recht nein, Spieler mit Recht nein, ohne can nein",
      JSON.stringify(fr ? [fr({ isGM: true, can: recht(true) }), fr({ isGM: true, can: recht(false) }),
        fr({ isGM: false, can: recht(true) }), fr({ isGM: true })] : "fehlt"),
      JSON.stringify([true, false, false, false]))

    // Stelle 1 und 2: Szenen- und Ordnermenue.
    SU.installStreamSceneUi()
    const eintraege = (haken_) => haken.liste.filter((h) => h.name === haken_).at(-1)?.fn({}, [])?.length ?? -1
    als(true, false)
    const szeneOhne = eintraege("getSceneContextOptions"), ordnerOhne = eintraege("getFolderContextOptions")
    als(false, true)
    const szeneSpieler = eintraege("getSceneContextOptions"), ordnerSpieler = eintraege("getFolderContextOptions")
    als(true, true)
    const szeneMit = eintraege("getSceneContextOptions"), ordnerMit = eintraege("getFolderContextOptions")
    gleich("Stelle 1 Szenenmenue: Assistent ohne Recht 0 Eintraege, Spieler mit Recht 0, GM mit Recht 3",
      JSON.stringify([szeneOhne, szeneSpieler, szeneMit]), JSON.stringify([0, 0, 3]))
    gleich("Stelle 2 Ordnermenue: Assistent ohne Recht 0 Eintraege, Spieler mit Recht 0, GM mit Recht 2",
      JSON.stringify([ordnerOhne, ordnerSpieler, ordnerMit]), JSON.stringify([0, 0, 2]))

    // Stelle 6 und 7: die Knoepfe im Offline-Fenster.
    const fenster = { render: () => "render" }
    const ziel = { dataset: { release: "beneos_bm_0209", variant: "4k", karte: "k209" } }
    als(true, false)
    meldungen.length = 0
    const r6 = await versuche(() => W.BeneosOfflineWindow._onRelease.call(fenster, {}, ziel))
    const w6 = warnungOhneRecht()
    meldungen.length = 0
    const r7 = await versuche(() => W.BeneosOfflineWindow._onRepair.call(fenster))
    const w7 = warnungOhneRecht()
    gleich("Stelle 6 Fenster Loesen ohne Recht: Hinweis NoSettingsRight, Fenster neu gezeichnet",
      JSON.stringify([w6, r6]), JSON.stringify([1, "render"]))
    gleich("Stelle 7 Fenster Fetch now ohne Recht: Hinweis NoSettingsRight, Fenster neu gezeichnet",
      JSON.stringify([w7, r7]), JSON.stringify([1, "render"]))
    als(true, true)
    meldungen.length = 0
    await versuche(() => W.BeneosOfflineWindow._onRelease.call(fenster, {}, ziel))
    await versuche(() => W.BeneosOfflineWindow._onRepair.call(fenster))
    gleich("Gegenwert Stelle 6 und 7: mit Recht kein Hinweis NoSettingsRight", warnungOhneRecht(), 0)

    // Die Knoepfe fehlen schon im Fenster: der Zusammenhang traegt das Recht.
    const kontext = async () => (await versuche(() => W.BeneosOfflineWindow.prototype._prepareContext.call({ dokuOffen: false })))?.schreibrecht
    als(true, false)
    const kOhne = await kontext()
    als(true, true)
    const kMit = await kontext()
    gleich("Fenster: der Zusammenhang sagt schreibrecht, ohne Recht falsch, mit Recht wahr",
      JSON.stringify([kOhne, kMit]), JSON.stringify([false, true]))
    const hbs = readFileSync(new URL("../../templates/stream/offline-vorrat.hbs", import.meta.url), "utf8")
    struktur("offline-vorrat.hbs: Fetch now steht in {{#if schreibrecht}}",
      /\{\{#if schreibrecht\}\}\s*<button[^>]*data-action="repairMissing"/.test(hbs), true)
    struktur("offline-vorrat.hbs: der Loeseknopf je Karte steht in {{#if @root.schreibrecht}}",
      /\{\{#if @root\.schreibrecht\}\}\s*<button[^>]*data-action="releaseMap"/.test(hbs), true)
    struktur("offline-vorrat.hbs: ohne Recht steht statt Fetch now der Hinweis NoSettingsRight",
      /data-action="repairMissing"[\s\S]*?<\/button>\s*\{\{else\}\}\s*<p>\{\{localize "BENEOS\.Stream\.Offline\.NoSettingsRight"\}\}<\/p>\s*\{\{\/if\}\}/.test(hbs), true)

    // Stelle 8: der Dialog beim Weltstart.
    let dialoge = 0
    api.DialogV2 = { confirm: async () => { dialoge++; return false } }
    foundry.utils.escapeHTML ??= (s) => String(s)
    const karte = { name: "K209", karte: "k209", release: "beneos_bm_0209", variant: "4k", urls: [] }
    const bericht = { stand: { fehlend: [karte] }, heilbar: { holbar: [karte], gesperrt: [], grund: "", bytesHolbar: 0 } }
    const hinweisOhneRecht = () => meldungen.filter((m) => m.art === "info" && m.text === KEIN_RECHT).length
    const h0 = hinweisOhneRecht()
    als(true, false)
    const e8 = await versuche(() => o.meldeFehlendenVorrat(bericht))
    const d8 = dialoge
    const h8 = hinweisOhneRecht() - h0
    als(true, true)
    dialoge = 0
    await versuche(() => o.meldeFehlendenVorrat(bericht))
    gleich("Stelle 8 Weltstart: ohne Recht kein Dialog und falsch, mit Recht ein Dialog",
      JSON.stringify([d8, e8, dialoge]), JSON.stringify([0, false, 1]))
    gleich("Stelle 8 Weltstart: ohne Recht genau ein Hinweis NoSettingsRight, mit Recht keiner",
      JSON.stringify([h8, hinweisOhneRecht() - h0 - h8]), JSON.stringify([1, 0]))

    // Stelle 9: wer nachzieht.
    const usersVorher = game.users
    // a0 hat das Recht, ist aber nicht angemeldet, und sortiert vor gm2:
    // zaehlte er mit, zoege niemand nach.
    const leute = {
      a0: { id: "a0", isGM: true, active: false, can: recht(true) },
      ich: { id: "ich", isGM: true, active: true, can: recht(true) },
      assi: { id: "assi", isGM: true, active: true, can: recht(false) },
      gm2: { id: "gm2", isGM: true, active: true, can: recht(true) },
      spieler: { id: "spieler", isGM: false, active: true, can: recht(true) },
    }
    const liste = Object.values(leute)
    const tok = { parent: S1 }
    try {
      game.users = { get: (id) => leute[id], activeGM: leute.ich, filter: (f) => liste.filter(f) }
      game.user = leute.assi
      gleich("Stelle 9: ein Assistent ohne Recht zieht seinen eigenen Token nicht nach", o.sollNachziehen(tok, null, "assi"), false)
      game.user = leute.ich
      gleich("Stelle 9: den Token des Assistenten zieht der aktive Spielleiter mit Recht nach", o.sollNachziehen(tok, null, "assi"), true)
      game.users = { get: (id) => leute[id], activeGM: leute.assi, filter: (f) => liste.filter(f) }
      gleich("Stelle 9: ist der aktive Spielleiter ohne Recht, zieht der erste mit Recht nach Kennung nach",
        JSON.stringify([o.sollNachziehen(tok, null, "spieler"), (game.user = leute.gm2, o.sollNachziehen(tok, null, "spieler"))]),
        JSON.stringify([false, true]))
    } finally { game.users = usersVorher }

    // E5: der Deinstallierer meldet vor dem ersten Loeschen. Geschnitten wird
    // run() bis zur Meldung "Started"; was danach kommt, faehrt der Satz nicht.
    const DI = readFileSync(new URL("../cloud-v2/beneos-native-uninstaller.mjs", import.meta.url), "utf8")
    const KOPF_E5 = "  async run() {\n"
    const startE5 = DI.indexOf(KOPF_E5)
    const endeE5 = startE5 >= 0 ? DI.indexOf('ui_?.info?.(localize("BENEOS.Cloud.Uninstall.Started"', startE5) : -1
    const blockE5 = endeE5 >= 0 ? DI.slice(startE5 + KOPF_E5.length, endeE5) : ""
    const fahreE5 = async (zusagen, darf) => {
      const fehler = [], raus = [], gefragt = []
      const self = { releaseDir: "r", variant: "4k", fail: (s) => fehler.push(s) }
      const koerper = blockE5.replaceAll("this.#fail(", "self.fail(").replaceAll("return this", "return self").replaceAll("this.", "self.")
      const weg = await new Function("releaseHatZusagen", "offlineSchreibrecht", "ui", "localize", "self",
        `return (async () => {\n${koerper}\nreturn "weiter"\n})()`)(
        (...a) => { gefragt.push(a); return zusagen }, () => darf, { notifications: { warn: (t) => raus.push(t) } }, (k) => k, self)
      return [weg === self ? "halt" : weg, fehler, raus, gefragt]
    }
    gleich("E5 Deinstallieren mit Zusagen ohne Recht: halt vor dem Loeschen, Fehler und Hinweis NoSettingsRight",
      JSON.stringify(await fahreE5(true, false)), JSON.stringify(["halt", ["offlineSchreibrecht"], [KEIN_RECHT], [["r", "4k"]]]))
    gleich("Gegenwert E5: mit Recht oder ohne Zusagen geht es weiter",
      JSON.stringify([(await fahreE5(true, true))[0], (await fahreE5(false, false))[0]]), JSON.stringify(["weiter", "weiter"]))
    const HELD = "beneos-stream-offline-held"
    const heldVorher = game.settings.get("beneos-module", HELD)
    try {
      await game.settings.set("beneos-module", HELD, { "beneos_bm_0209|4k|k209": { release: "beneos_bm_0209", variant: "4K", karte: "k209", urls: [] } })
      gleich("E5 releaseHatZusagen: gehaltenes Release ja, anderes nein",
        JSON.stringify([o.releaseHatZusagen?.("beneos_bm_0209", "4k"), o.releaseHatZusagen?.("beneos_bm_0210", "4k")]),
        JSON.stringify([true, false]))
    } finally { await game.settings.set("beneos-module", HELD, heldVorher) }

    // Stellen 3, 4 und 5 im Cloud-Fenster laufen in keinem Satz (der
    // Hakenfehler-Satz macht unbekannte Namen zu wahr). Deshalb Struktur.
    const CW = readFileSync(new URL("../cloud-v2/cloud-window-v2.mjs", import.meta.url), "utf8")
    const koerperVon = (kopf) => {
      const a = CW.indexOf(kopf)
      return a >= 0 ? CW.slice(a, CW.indexOf("\n  }\n", a)) : ""
    }
    struktur("Stelle 3 Kontextmenue im Cloud-Fenster fragt offlineSchreibrecht()",
      /if \(!streamEnabled\(\) \|\| !offlineSchreibrecht\(\)\) return/.test(koerperVon("  #wireOfflineContextMenu() {")), true)
    const k4 = koerperVon("  static async _onReleaseOfflineFreigeben(event, target) {")
    struktur("Stelle 4 Release-Kachel fragt offlineSchreibrecht() und meldet NoSettingsRight",
      JSON.stringify([/if \(!offlineSchreibrecht\(\)\) \{\s*ui\.notifications\?\.warn\?\.\(game\.i18n\.localize\("BENEOS\.Stream\.Offline\.NoSettingsRight"\)/.test(k4),
        /game\.user\?\.isGM/.test(k4)]), JSON.stringify([true, false]))
    struktur("Stelle 5 canFreeOffline haengt an offlineSchreibrecht()",
      /canFreeOffline:\s+nurOffline && offlineSchreibrecht\(\),/.test(CW), true)
  } finally {
    game.user = nutzerVorher
    api.DialogV2 = dialogVorher
    if (escapeVorher === undefined) delete foundry.utils.escapeHTML
    meldungen.length = 0
  }
}

ende()
