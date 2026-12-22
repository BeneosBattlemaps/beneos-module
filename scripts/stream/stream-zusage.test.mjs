/**
 * stream-zusage.test.mjs - sagt das Modul eine Offline-Karte per POST zu?
 * Seit stre-T-137.
 *
 * Die Zusage schreibt beim Tor in den Rechtespeicher und belegt Kontingent.
 * Bis stre-T-137 lief sie per GET, und ein GET darf vorab geholt werden: ein
 * Browser, der eine Adresse vorlaedt, ein Vorschau-Bot, ein Zwischenspeicher.
 * Einen POST holt niemand vorab. Das Tor nimmt seit stre-T-136 beides an,
 * aeltere Modulstaende bleiben also beim GET und verlieren nichts.
 *
 * Geprueft wird am echten `karteZusagen` und `karteLoesen`, das Tor ist eine
 * Attrappe. Ein Abruf, den dieser Satz nicht kennt, macht ihn rot.
 *
 * Seit stre-T-146 prueft er auch die Gegenrichtung, das Heilen eines fehlenden
 * Vorrats: eine Karte gilt nur als wiederhergestellt, wenn ihre Dateien liegen,
 * und keine Meldung nennt einen Erfolg, den es nicht gab.
 *
 * Aufruf: node scripts/stream/stream-zusage.test.mjs
 */
import { pruefstand, installiereFoundry, netz, nimmAbrufe, meldungen } from "../../tools/lib/foundry-attrappe.mjs"

const { gleich, abschnitt, ende } = pruefstand("stream-zusage, Offline-Zusage per POST")

const BASIS = "https://gate.beneos.stream"
const SCHLUESSEL = "k-attrappe-0001"
installiereFoundry({
  einstellungen: {
    "beneos-stream-mode": true,
    "beneos-stream-key": SCHLUESSEL,
    "beneos-stream-base": BASIS,
    "beneos-stream-offline-held": {},
    "beneos-stream-offline-shared": {},
  },
})

/**
 * Ein Cache Storage im Speicher, nur fuer diesen Satz.
 *
 * Ohne ihn scheitert `openStore()`, `offlineHalten` holt nichts, und die
 * Zusage gelingt trotzdem. Die Proben waeren dann ueber den Ausfallpfad gruen
 * statt ueber den Normalpfad (Kalt-Review stre-T-137).
 */
/**
 * Schalter fuer den Speicherausfall (stre-T-145). `wirfAb` ist der wievielte
 * Aufruf von `caches.open`, ab dem der Speicher wirft; 0 heisst nie. So
 * wirft ein beschaedigtes Chromium-Profil, gemessen am 31.08.2026.
 */
const schalter = { wirfAb: 0, nur: 0, geoeffnet: 0 }
const speicherFaellt = (ab) => { schalter.wirfAb = ab; schalter.nur = 0; schalter.geoeffnet = 0 }
/** Nur der n-te Aufruf wirft, wie ein fremder Abruf, der einmal scheitert. */
const speicherStolpert = (n) => { schalter.wirfAb = 0; schalter.nur = n; schalter.geoeffnet = 0 }

function speicherAttrappe() {
  const schluessel = (anfrage, ohneSuche) => {
    const u = new URL(typeof anfrage === "string" ? anfrage : anfrage.url)
    if (ohneSuche) u.search = ""
    return u.href
  }
  const ablage = new Map()
  const store = {
    async match(anfrage, opt) {
      const k = schluessel(anfrage, opt?.ignoreSearch)
      for (const [s, r] of ablage) if (schluessel(s, opt?.ignoreSearch) === k) return r.clone()
      return undefined
    },
    async put(anfrage, antwort) { ablage.set(schluessel(anfrage, false), antwort.clone()) },
    async delete(anfrage, opt) {
      const k = schluessel(anfrage, opt?.ignoreSearch)
      let weg = false
      for (const s of [...ablage.keys()]) if (schluessel(s, opt?.ignoreSearch) === k) { ablage.delete(s); weg = true }
      return weg
    },
    async keys() { return [...ablage.keys()].map((s) => new Request(s)) },
  }
  globalThis.caches = {
    async open() {
      schalter.geoeffnet++
      if ((schalter.wirfAb && schalter.geoeffnet >= schalter.wirfAb) || schalter.nur === schalter.geoeffnet) {
        throw Object.assign(new Error("Unexpected internal error."), { name: "UnknownError" })
      }
      return store
    },
    async delete() { ablage.clear(); return true },
  }
  return ablage
}
const ablage = speicherAttrappe()

const { karteZusagen, karteLoesen, vorratHeilen, meldeHeilung } = await import("./stream-offline.mjs")

const KARTE = { release: "beneos_bm_0001", variant: "4k", karte: "k1" }
const ZUSAGE = `${BASIS}/offline/${SCHLUESSEL}/beneos_bm_0001/4k/k1`
const json = (status, wert) => new Response(JSON.stringify(wert), { status, headers: { "content-type": "application/json" } })
const auftrag = (extra = {}) => ({ ...KARTE, name: "Probe", urls: [`${BASIS}/a/${SCHLUESSEL}/beneos_bm_0001/4k/k1.webp`], bytes: 10, geteilt: [], ...extra })

/** Ruft und faengt: ein Wurf wird eine rote Probe, kein Absturz des Satzes. */
async function versuche(fn) {
  try { return await fn() } catch (f) { return { wurf: String(f?.message || f).slice(0, 120) } }
}

const torAbrufe = () => nimmAbrufe().filter((a) => a.adresse.startsWith(`${BASIS}/offline/`))

abschnitt("Die Zusage geht als POST an die Kartenadresse")
{
  netz((adresse) => adresse === ZUSAGE
    ? json(409, { ok: false, reason: "quota", used: 1, quota: 2, needs: 3, free: 1 })
    : undefined)
  nimmAbrufe()
  const r = await versuche(() => karteZusagen(auftrag()))
  const tor = torAbrufe()
  gleich("genau ein Abruf beim Tor", tor.length, 1)
  gleich("die Zusage geht als POST", String(tor[0]?.optionen?.method || "GET").toUpperCase(), "POST")
  gleich("die Zusage geht an die Kartenadresse ohne /release", tor[0]?.adresse, ZUSAGE)
  gleich("409 quota ergibt grund kontingent", r?.grund, "kontingent")
  gleich("409 quota traegt die Zahlen des Tors", JSON.stringify([r?.belegt, r?.grenze, r?.braucht, r?.frei]), "[1,2,3,1]")
}

abschnitt("Ohne Netz: kein-netz, kein Absturz")
{
  netz((adresse) => adresse === ZUSAGE ? { wirf: "Failed to fetch" } : undefined)
  nimmAbrufe()
  const r = await versuche(() => karteZusagen(auftrag()))
  gleich("Netzfehler ergibt grund kein-netz", r?.grund, "kein-netz")
}

/** Das Tor sagt zu und gibt frei, die Kartendatei kommt. */
const torSagtZu = () => netz((adresse) => {
  if (adresse === ZUSAGE) return json(200, { ok: true })
  if (adresse === `${ZUSAGE}/release`) return json(200, { ok: true })
  if (adresse.startsWith(`${BASIS}/a/`)) return new Response("bild", { status: 200 })
  return undefined
})
const eintraege = () => Object.keys(game.settings.get("beneos-module", "beneos-stream-offline-held") || {}).length

abschnitt("Speicherausfall vor der Zusage: das Tor wird nicht gefragt")
{
  // Ein Speicher, der nichts haelt, darf kein Kontingent kosten (stre-T-145).
  torSagtZu()
  speicherFaellt(1)
  nimmAbrufe()
  const r = await versuche(() => karteZusagen(auftrag()))
  speicherFaellt(0)
  gleich("Speicherausfall: kein Abruf beim Tor", torAbrufe().length, 0)
  gleich("Speicherausfall ergibt grund speicher-aus", r?.grund, "speicher-aus")
  gleich("Speicherausfall: kein Eintrag", eintraege(), 0)
}

abschnitt("Speicherausfall im Holen: die Zusage wird zurueckgegeben")
{
  // Die Vorpruefung findet den Speicher, das Holen nicht mehr.
  torSagtZu()
  speicherFaellt(2)
  nimmAbrufe()
  const r = await versuche(() => karteZusagen(auftrag()))
  speicherFaellt(0)
  const tor = torAbrufe().map((a) => `${String(a.optionen?.method || "GET").toUpperCase()} ${a.adresse.slice(ZUSAGE.length) || "/"}`)
  gleich("Ausfall im Holen: Zusage und Freigabe", JSON.stringify(tor), JSON.stringify(["POST /", "POST /release"]))
  gleich("Ausfall im Holen ergibt grund speicher-aus", r?.grund, "speicher-aus")
  gleich("Ausfall im Holen: kein Eintrag", eintraege(), 0)
}

abschnitt("Lokaler Speicher abgeschaltet: das Tor wird nicht gefragt")
{
  torSagtZu()
  await game.settings.set("beneos-module", "beneos-stream-local-cache", false)
  nimmAbrufe()
  const r = await versuche(() => karteZusagen(auftrag()))
  await game.settings.set("beneos-module", "beneos-stream-local-cache", true)
  gleich("Cache-Schalter aus: kein Abruf beim Tor", JSON.stringify([torAbrufe().length, r?.ok, eintraege()]), "[0,false,0]")
}

abschnitt("Lokaler Speicher faellt waehrend der Zusage weg: die Zusage wird zurueckgegeben")
{
  // Die Welteinstellung kann ein zweiter Spielleiter umschalten, waehrend
  // dieser Client beim Tor fragt (Kalt-Review stre-T-145, Befund 2).
  netz((adresse) => {
    if (adresse === ZUSAGE) { game.settings.set("beneos-module", "beneos-stream-local-cache", false); return json(200, { ok: true }) }
    if (adresse === `${ZUSAGE}/release`) return json(200, { ok: true })
    if (adresse.startsWith(`${BASIS}/a/`)) return new Response("bild", { status: 200 })
    return undefined
  })
  nimmAbrufe()
  const r = await versuche(() => karteZusagen(auftrag()))
  await game.settings.set("beneos-module", "beneos-stream-local-cache", true)
  const tor = torAbrufe().map((a) => `${String(a.optionen?.method || "GET").toUpperCase()} ${a.adresse.slice(ZUSAGE.length) || "/"}`)
  gleich("Schalter faellt waehrend der Zusage: Freigabe, kein Eintrag", JSON.stringify([tor, r?.grund, eintraege()]), JSON.stringify([["POST /", "POST /release"], "speicher-aus", 0]))
}

abschnitt("Die Freigabe bleibt POST auf /release")
{
  netz((adresse) => {
    if (adresse === ZUSAGE) return json(200, { ok: true })
    if (adresse === `${ZUSAGE}/release`) return json(200, { ok: true })
    if (adresse.startsWith(`${BASIS}/a/`)) return new Response("bild", { status: 200 })
    return undefined
  })
  nimmAbrufe()
  const zu = await versuche(() => karteZusagen(auftrag()))
  gleich("Zusage mit ok des Tors gelingt", zu?.ok, true)
  gleich("die Zusage holt die Kartendatei", JSON.stringify([zu?.ergebnis?.geholt, zu?.ergebnis?.fehlgeschlagen, ablage.size]), "[1,0,1]")
  nimmAbrufe()
  const los = await versuche(() => karteLoesen(KARTE.release, KARTE.variant, KARTE.karte))
  const tor = torAbrufe()
  gleich("Loesen gelingt", los?.ok, true)
  gleich("genau ein Abruf beim Tor beim Loesen", tor.length, 1)
  gleich("die Freigabe geht an /release", tor[0]?.adresse, `${ZUSAGE}/release`)
  gleich("die Freigabe geht als POST", String(tor[0]?.optionen?.method || "GET").toUpperCase(), "POST")
}

abschnitt("Loesen gelingt auch, wenn das Tor schweigt")
{
  // karteLoesen wartet das Tor bewusst nicht ab: der Kunde hat freigegeben,
  // ein stummes Tor darf ihm das nicht verweigern.
  netz((adresse) => {
    if (adresse === ZUSAGE) return json(200, { ok: true })
    if (adresse === `${ZUSAGE}/release`) return { wirf: "Failed to fetch" }
    if (adresse.startsWith(`${BASIS}/a/`)) return new Response("bild", { status: 200 })
    return undefined
  })
  const zu = await versuche(() => karteZusagen(auftrag()))
  gleich("Zusage vor dem stummen Loesen gelingt", zu?.ok, true)
  const los = await versuche(() => karteLoesen(KARTE.release, KARTE.variant, KARTE.karte))
  gleich("Loesen gelingt auch ohne Tor", JSON.stringify([los?.ok, los?.beimTor]), "[true,false]")
}

abschnitt("Ein fremder Speicherfehler kostet die gehaltene Karte nicht")
{
  // Scheitert irgendein anderer Zugriff einmal, waehrend diese Karte
  // vollstaendig gehalten wird, bleibt die Zusage stehen (Kalt-Review
  // stre-T-145, Befund 1). Der dritte Aufruf ist der erste nach dem Oeffnen
  // in `offlineHalten`.
  await versuche(() => karteLoesen(KARTE.release, KARTE.variant, KARTE.karte))
  ablage.clear()
  torSagtZu()
  speicherStolpert(3)
  nimmAbrufe()
  const r = await versuche(() => karteZusagen(auftrag()))
  const geoeffnet = schalter.geoeffnet
  speicherFaellt(0)
  const tor = torAbrufe().map((a) => `${String(a.optionen?.method || "GET").toUpperCase()} ${a.adresse.slice(ZUSAGE.length) || "/"}`)
  gleich("der Stolperer trifft wirklich einen Zugriff", geoeffnet >= 3, true)
  gleich("Fremder Ausfall im Holen: Zusage bleibt", JSON.stringify([r?.ok, tor, eintraege(), r?.ergebnis?.geholt]), JSON.stringify([true, ["POST /"], 1, 1]))
}

abschnitt("Heilen zaehlt nur, was wirklich liegt")
{
  // Ein Ergebnis voller Nullen ist kein Erfolg (stre-T-146). Vorher zaehlte
  // `vorratHeilen` eine Karte, sobald kein Fehlschlag gemeldet war, und das
  // galt auch bei ausgefallenem Speicher und bei einem Eintrag ohne Adressen.
  torSagtZu()
  const fehlt = { ...KARTE, urls: [`${BASIS}/a/${SCHLUESSEL}/beneos_bm_0001/4k/k1.webp`], bytes: 10 }

  ablage.clear()
  speicherFaellt(1)
  const aus = await versuche(() => vorratHeilen([fehlt]))
  speicherFaellt(0)
  gleich("Heilen bei Speicherausfall: keine Karte gezaehlt", aus?.karten, 0)
  gleich("Heilen bei Speicherausfall: speicherAus gemeldet", aus?.speicherAus, true)

  ablage.clear()
  const leer = await versuche(() => vorratHeilen([{ ...fehlt, urls: [] }]))
  gleich("Heilen ohne Adressen: keine Karte gezaehlt", leer?.karten, 0)

  ablage.clear()
  const gesund = await versuche(() => vorratHeilen([fehlt]))
  gleich("Heilen mit gesundem Speicher: Karte gezaehlt, Datei liegt", JSON.stringify([gesund?.karten, gesund?.speicherAus ?? false, ablage.size]), JSON.stringify([1, false, 1]))
}

abschnitt("Die Heilmeldung nennt keinen Erfolg ohne Datei")
{
  const melde = (summe, gesamt) => {
    meldungen.length = 0
    const r = versuche(() => meldeHeilung({ geholt: 0, fehlgeschlagen: 0, karten: 0, geteiltGeholt: 0, deckelErreicht: false, ...summe }, gesamt))
    return r.then(() => meldungen.map((m) => `${m.art} ${m.text.replace(/^BENEOS.Stream.Offline./, "")}`).join(" | "))
  }
  gleich("Meldung bei Speicherausfall: BlockedStorage", await melde({ speicherAus: true }, 1), "warn BlockedStorage")
  gleich("Meldung ohne geheilte Karte: RestoredSome, kein RestoredAll", await melde({ karten: 0 }, 1), "warn RestoredSome")
  gleich("Meldung mit allen Karten: RestoredAll", await melde({ karten: 1 }, 1), "info RestoredAll")
  gleich("Meldung mit Dateifehlschlag: RestoredPartly", await melde({ karten: 0, fehlgeschlagen: 2 }, 1), "warn RestoredPartly")
  gleich("Meldung am Deckel: RestoredQuota", await melde({ karten: 0, deckelErreicht: true }, 1), "warn RestoredQuota")
  // Faellt der Speicher erst nach einer gehaltenen Karte aus, ist die Karte
  // trotzdem da. Der Speichersatz sagte "cannot be fetched" und verschwieg sie.
  gleich("Meldung bei Teilerfolg vor dem Ausfall: RestoredSome", await melde({ karten: 1, speicherAus: true }, 2), "warn RestoredSome")
}

abschnitt("Heilen nennt die Ursache, wo es sie kennt")
{
  // Kalt-Review stre-T-146, Befunde 3 und 5.
  torSagtZu()
  const geteilt = `${BASIS}/s/${SCHLUESSEL}/shared/icon.webp`
  await game.settings.set("beneos-module", "beneos-stream-offline-shared", { [geteilt]: { bytes: 5, karten: ["beneos_bm_0001|4k|k9"] } })
  ablage.clear()
  speicherFaellt(1)
  const nurGeteilt = await versuche(() => vorratHeilen([{ ...KARTE, karte: "k9", urls: [] }]))
  speicherFaellt(0)
  await game.settings.set("beneos-module", "beneos-stream-offline-shared", {})
  gleich("Nur geteilte Adressen, Speicher aus: speicherAus gemeldet", JSON.stringify([nurGeteilt?.karten, nurGeteilt?.speicherAus]), JSON.stringify([0, true]))

  // Der abgeschaltete Zwischenspeicher der Welt ist kein Browserfehler.
  ablage.clear()
  await game.settings.set("beneos-module", "beneos-stream-local-cache", false)
  const schalterAus = await versuche(() => vorratHeilen([{ ...KARTE, urls: [`${BASIS}/a/${SCHLUESSEL}/beneos_bm_0001/4k/k1.webp`], bytes: 10 }]))
  await game.settings.set("beneos-module", "beneos-stream-local-cache", true)
  gleich("Zwischenspeicher abgeschaltet: kein speicherAus, keine Karte", JSON.stringify([schalterAus?.karten, schalterAus?.speicherAus]), JSON.stringify([0, false]))
}

abschnitt("Geteilte Datei, die schon liegt: eigener Eintrag, kein fremdes Loesen (stre-T-175)")
{
  // Kalt-Review stre-T-175, Befund 2. Bei Schalter AN liegt eine Datei, die
  // Karte A geholt hat, fuer Karte B gleicher Bytes schon unter demselben
  // Schluessel. Gemessen wird dieselbe Lage ohne bekannte Pruefsumme, in der
  // beide Schalterlagen den Kartenschluessel bilden: zwei Eintraege, die
  // denselben Vorratsschluessel bilden, und eine schon gehaltene Datei.
  const { vorratsSchluessel } = await import("./stream-fetch.mjs")
  const { geteilterStand } = await import("./stream-offline.mjs")
  const B = { release: "beneos_bm_0002", variant: "4k", karte: "k2" }
  const ZUSAGE_B = `${BASIS}/offline/${SCHLUESSEL}/beneos_bm_0002/4k/k2`
  const G_B = `${BASIS}/a/${SCHLUESSEL}/beneos_bm_0002/4k/map_assets/x.webp`
  netz((adresse) => {
    if (adresse === ZUSAGE_B || adresse === `${ZUSAGE_B}/release`) return json(200, { ok: true })
    if (adresse.startsWith(`${BASIS}/a/`)) return new Response("bild", { status: 200 })
    return undefined
  })
  ablage.clear()
  await game.settings.set("beneos-module", "beneos-stream-offline-shared", {})
  ablage.set(vorratsSchluessel(G_B), new Response("x", { status: 200, headers: { "x-beneos-keep": "1" } }))
  const zu = await versuche(() => karteZusagen({ ...B, name: "B", urls: [`${BASIS}/a/${SCHLUESSEL}/beneos_bm_0002/4k/k2.webp`], bytes: 10,
    geteilt: [{ url: G_B, bytes: 5 }] }))
  const roh = game.settings.get("beneos-module", "beneos-stream-offline-shared") || {}
  gleich("Zusage B gelingt", zu?.ok, true)
  gleich("die schon gehaltene geteilte Datei bekommt einen Eintrag fuer B",
    JSON.stringify(roh["beneos_bm_0002|4k|map_assets/x.webp"]?.karten), JSON.stringify(["beneos_bm_0002|4k|k2"]))

  // Zwei Eintraege derselben Datei: die Kennung (Karte A) und ein Alteintrag
  // in Adressform mit anderem Streamschluessel (Karte C). Beide bilden
  // denselben Vorratsschluessel.
  const ALT = `${BASIS}/a/k-alt-0009/beneos_bm_0002/4k/map_assets/x.webp`
  await game.settings.set("beneos-module", "beneos-stream-offline-held", {})
  await game.settings.set("beneos-module", "beneos-stream-offline-shared", {
    "beneos_bm_0002|4k|map_assets/x.webp": { bytes: 5, karten: ["beneos_bm_0002|4k|k2"] },
    [ALT]: { bytes: 5, karten: ["beneos_bm_0002|4k|k3"] },
  })
  gleich("dieselbe Ablage zaehlt im Stand einmal", JSON.stringify(geteilterStand()), JSON.stringify({ dateien: 1, bytes: 5 }))
  await game.settings.set("beneos-module", "beneos-stream-offline-held", {
    "beneos_bm_0002|4k|k2": { ...B, name: "B", urls: [`${BASIS}/a/${SCHLUESSEL}/beneos_bm_0002/4k/k2.webp`], bytes: 10 },
  })
  await versuche(() => karteLoesen(B.release, B.variant, B.karte))
  const nachher = ablage.get(vorratsSchluessel(G_B))
  gleich("Loesen von B laesst die Datei gehalten, die C noch braucht", Boolean(nachher?.headers.get("x-beneos-keep")), true)
  await game.settings.set("beneos-module", "beneos-stream-offline-shared", {})
  await game.settings.set("beneos-module", "beneos-stream-offline-held", {})
  ablage.clear()
}

abschnitt("Geteilte Datei zweier Releases, nur ein Manifest geladen (Kalt-Review stre-T-056, B2)")
{
  // Schalter AN: Karte A (Release 0003) und Karte B (Release 0004) halten
  // dieselben Bytes unter EINEM geteilten Schluessel. In der Sitzung ist nur das
  // Manifest von A geladen. Das Loesen von A darf B die Datei nicht nehmen.
  const f = await import("./stream-fetch.mjs")
  const A = { release: "beneos_bm_0003", variant: "4k", karte: "ka" }
  const B = { release: "beneos_bm_0004", variant: "4k", karte: "kb" }
  const SHA = "e".repeat(64)
  const GA = `${BASIS}/a/${SCHLUESSEL}/beneos_bm_0003/4k/map_assets/wappen.webp`
  const GB = `${BASIS}/a/${SCHLUESSEL}/beneos_bm_0004/4k/map_assets/wappen.webp`
  netz((adresse) => adresse.startsWith(`${BASIS}/offline/`) ? json(200, { ok: true }) : undefined)
  f.merkePruefsummen([[GA, SHA]])
  ablage.clear()
  const GETEILT = f.vorratsSchluessel(GA)
  // Der Rumpf als Variable: stream-sprachen-bench zaehlt einen Aufruf mit
  // Wortliteral und Objekt dahinter sonst als Aufrufstelle einer Uebersetzung
  // (Fehltreffer, stre-T-056).
  const WAPPEN_RUMPF = "w"
  ablage.set(GETEILT, new Response(WAPPEN_RUMPF, { status: 200, headers: { "x-beneos-keep": "1" } }))
  const karteVon = (k) => ({ ...k, name: k.karte, urls: [`${BASIS}/a/${SCHLUESSEL}/${k.release}/4k/${k.karte}.webp`], bytes: 10 })
  await game.settings.set("beneos-module", "beneos-stream-offline-held", {
    "beneos_bm_0003|4k|ka": karteVon(A),
    "beneos_bm_0004|4k|kb": karteVon(B),
  })
  // Der Vorrat fuehrt seine Eintraege unter der Toradresse, wie
  // `karteZusagen` sie schreibt (`vorrat[g.url]`).
  await game.settings.set("beneos-module", "beneos-stream-offline-shared", {
    [GA]: { bytes: 5, karten: ["beneos_bm_0003|4k|ka"], sha: SHA },
    [GB]: { bytes: 5, karten: ["beneos_bm_0004|4k|kb"], sha: SHA },
  })
  gleich("Vorbedingung: der geteilte Schluessel ist gebildet",
    GETEILT.startsWith("https://beneos-stream.invalid/a/shared/"), true)
  gleich("Vorbedingung: ohne Manifest von B bildet B einen anderen Schluessel",
    f.vorratsSchluessel(GB) !== GETEILT, true)
  await versuche(() => karteLoesen(A.release, A.variant, A.karte))
  gleich("Loesen von A laesst die gemeinsame Datei fuer B gehalten",
    Boolean(ablage.get(GETEILT)?.headers.get("x-beneos-keep")), true)
  gleich("B bleibt offline gehalten", await versuche(() => f.offlineGehalten([GB])), true)
  // Gegenwert: braucht keine Karte die Datei mehr, verliert sie den Stempel.
  await versuche(() => karteLoesen(B.release, B.variant, B.karte))
  gleich("Gegenwert: nach dem Loesen auch von B ist die Datei nicht mehr gehalten",
    Boolean(ablage.get(GETEILT)?.headers.get("x-beneos-keep")), false)
  await game.settings.set("beneos-module", "beneos-stream-offline-shared", {})
  await game.settings.set("beneos-module", "beneos-stream-offline-held", {})
  ablage.clear()
}

abschnitt("Stand: eine geteilte Datei zweier Releases zaehlt ohne Manifest einmal (stre-T-1115)")
{
  // Zwei Releases halten dieselben Bytes unter demselben Namen, die Eintraege
  // tragen ihre Pruefsumme. Ohne geladenes Manifest bildete vorratsSumme je
  // Release einen Kartenschluessel und zaehlte die Datei zweimal. Jede Probe
  // nimmt eigene Releases und Pruefsummen, damit kein frueheres
  // merkePruefsummen im Satz die Lage "ohne Manifest" verfaelscht.
  const f = await import("./stream-fetch.mjs")
  const { geteilterStand, vorratsstand } = await import("./stream-offline.mjs")
  const kennung = (rel, name) => `${rel}|4k|map_assets/${name}`
  const adresse = (rel, name) => `${BASIS}/a/${SCHLUESSEL}/${rel}/4k/map_assets/${name}`
  const stand = () => JSON.stringify(geteilterStand())
  const vorrat = (eintraege) => game.settings.set("beneos-module", "beneos-stream-offline-shared", eintraege)
  await game.settings.set("beneos-module", "beneos-stream-offline-held", {})

  const S1 = "1a".repeat(32)
  await vorrat({
    [kennung("beneos_bm_0151", "t1115-eins.webp")]: { bytes: 5, karten: ["beneos_bm_0151|4k|k1"], sha: S1 },
    [kennung("beneos_bm_0152", "t1115-eins.webp")]: { bytes: 5, karten: ["beneos_bm_0152|4k|k1"], sha: S1 },
  })
  gleich("T-1115 Vorbedingung: ohne Manifest bilden beide Releases verschiedene Schluessel",
    f.vorratsSchluessel(adresse("beneos_bm_0151", "t1115-eins.webp")) !== f.vorratsSchluessel(adresse("beneos_bm_0152", "t1115-eins.webp")), true)
  gleich("T-1115 ohne Manifest: eine geteilte Datei zweier Releases zaehlt einmal", stand(), JSON.stringify({ dateien: 1, bytes: 5 }))
  gleich("T-1115 ohne Manifest: der Vorratsstand nennt die Bytes einmal", vorratsstand().geteiltBytes, 5)

  await vorrat({
    [kennung("beneos_bm_0153", "t1115-zwei.webp")]: { bytes: 5, karten: ["beneos_bm_0153|4k|k1"], sha: "2b".repeat(32) },
    [kennung("beneos_bm_0154", "t1115-zwei.webp")]: { bytes: 5, karten: ["beneos_bm_0154|4k|k1"], sha: "3c".repeat(32) },
  })
  gleich("T-1115 Gegenwert: zwei Dateien verschiedener Pruefsumme zaehlen zweimal", stand(), JSON.stringify({ dateien: 2, bytes: 10 }))

  const S4 = "4d".repeat(32)
  f.merkePruefsummen([[adresse("beneos_bm_0155", "t1115-drei.webp"), S4], [adresse("beneos_bm_0156", "t1115-drei.webp"), S4]])
  await vorrat({
    // Ohne `sha` im Eintrag: allein die Sitzungspruefsumme fuehrt beide zusammen (Kalt-Review).
    [kennung("beneos_bm_0155", "t1115-drei.webp")]: { bytes: 5, karten: ["beneos_bm_0155|4k|k1"] },
    [kennung("beneos_bm_0156", "t1115-drei.webp")]: { bytes: 5, karten: ["beneos_bm_0156|4k|k1"] },
  })
  gleich("T-1115 Gegenwert mit Manifest: dieselbe Datei zaehlt weiter einmal", stand(), JSON.stringify({ dateien: 1, bytes: 5 }))

  await vorrat({
    [kennung("beneos_bm_0157", "t1115-vier.webp")]: { bytes: 5, karten: ["beneos_bm_0157|4k|k1"] },
    [kennung("beneos_bm_0158", "t1115-vier.webp")]: { bytes: 5, karten: ["beneos_bm_0158|4k|k1"] },
  })
  gleich("T-1115 Bestand ohne Pruefsumme und ohne Manifest: nichts wird geraten, zwei Eintraege", stand(), JSON.stringify({ dateien: 2, bytes: 10 }))

  const S5 = "5e".repeat(32)
  f.merkePruefsummen([[adresse("beneos_bm_0159", "t1115-fuenf.webp"), S5], [adresse("beneos_bm_0160", "t1115-fuenf.webp"), S5]])
  await vorrat({
    [kennung("beneos_bm_0159", "t1115-fuenf.webp")]: { bytes: 5, karten: ["beneos_bm_0159|4k|k1"], sha: S5 },
    [kennung("beneos_bm_0160", "t1115-fuenf.webp")]: { bytes: 5, karten: ["beneos_bm_0160|4k|k1"] },
  })
  gleich("T-1115 gemischt: ein Eintrag mit, einer ohne Pruefsumme, Manifest geladen, zaehlt einmal", stand(), JSON.stringify({ dateien: 1, bytes: 5 }))

  // stre-T-1117, F1: eine 0 heisst "Groesse unbekannt" (Heilen ohne Manifest,
  // Zusage einer schon liegenden Datei). Gleiche Pruefsumme heisst gleiche Bytes,
  // also zaehlt der bekannte Wert, gleich in welcher Reihenfolge.
  const S6 = "6f".repeat(32)
  await vorrat({
    [kennung("beneos_bm_0161", "t1117-eins.webp")]: { bytes: 0, karten: ["beneos_bm_0161|4k|k1"], sha: S6 },
    [kennung("beneos_bm_0162", "t1117-eins.webp")]: { bytes: 5, karten: ["beneos_bm_0162|4k|k1"], sha: S6 },
  })
  gleich("T-1117 F1: erster Eintrag ohne Groesse, die Bytes des zweiten zaehlen", stand(), JSON.stringify({ dateien: 1, bytes: 5 }))

  await vorrat({
    [kennung("beneos_bm_0163", "t1117-eins.webp")]: { bytes: 5, karten: ["beneos_bm_0163|4k|k1"], sha: S6 },
    [kennung("beneos_bm_0164", "t1117-eins.webp")]: { bytes: 0, karten: ["beneos_bm_0164|4k|k1"], sha: S6 },
  })
  gleich("T-1117 F1 Gegenwert: zweiter Eintrag ohne Groesse, die Bytes des ersten bleiben", stand(), JSON.stringify({ dateien: 1, bytes: 5 }))

  // stre-T-1117, F3: ein Update gab der Datei neue Bytes. Ein Eintrag wurde mit
  // geladenem Manifest neu geschrieben, der andere traegt noch die alte Summe.
  // Kennt die Sitzung die Summe beider Adressen, geht sie vor, wie in schreibGeteilt.
  const ALT = "7a".repeat(32), NEU = "8b".repeat(32)
  f.merkePruefsummen([[adresse("beneos_bm_0165", "t1117-zwei.webp"), NEU], [adresse("beneos_bm_0166", "t1117-zwei.webp"), NEU]])
  await vorrat({
    [kennung("beneos_bm_0165", "t1117-zwei.webp")]: { bytes: 5, karten: ["beneos_bm_0165|4k|k1"], sha: NEU },
    [kennung("beneos_bm_0166", "t1117-zwei.webp")]: { bytes: 5, karten: ["beneos_bm_0166|4k|k1"], sha: ALT },
  })
  gleich("T-1117 F3: alte und neue gespeicherte Summe, Manifest geladen, zaehlt einmal", stand(), JSON.stringify({ dateien: 1, bytes: 5 }))

  // Gegenwert: ohne Manifest ist die gespeicherte Summe das einzige Wissen.
  // Eigene Summen, damit F3 hier nichts vorbelegt (Kalt-Review).
  await vorrat({
    [kennung("beneos_bm_0167", "t1117-drei.webp")]: { bytes: 5, karten: ["beneos_bm_0167|4k|k1"], sha: "9c".repeat(32) },
    [kennung("beneos_bm_0168", "t1117-drei.webp")]: { bytes: 5, karten: ["beneos_bm_0168|4k|k1"], sha: "ad".repeat(32) },
  })
  gleich("T-1117 F3 Gegenwert: alte und neue Summe ohne Manifest, nichts wird geraten, zwei Eintraege", stand(), JSON.stringify({ dateien: 2, bytes: 10 }))

  // stre-T-1119, B2 aus dem Kalt-Review von T-1117: ein Alteintrag in
  // Adressform traegt den Streamschluessel seiner Zeit. Das Sitzungsverzeichnis
  // kennt nur die Adresse von jetzt; ueber die Kennung findet die Sitzung sie.
  const B2ALT = "a3".repeat(32), B2NEU = "b3".repeat(32)
  f.merkePruefsummen([[adresse("beneos_bm_0179", "t1119-zwei.webp"), B2NEU], [adresse("beneos_bm_0180", "t1119-zwei.webp"), B2NEU]])
  await vorrat({
    [kennung("beneos_bm_0179", "t1119-zwei.webp")]: { bytes: 5, karten: ["beneos_bm_0179|4k|k1"], sha: B2NEU },
    [`${BASIS}/a/k-alt-0009/beneos_bm_0180/4k/map_assets/t1119-zwei.webp`]: { bytes: 5, karten: ["beneos_bm_0180|4k|k1"], sha: B2ALT },
  })
  gleich("T-1119 B2: Alteintrag in Adressform mit altem Schluessel und alter Summe, Manifest geladen, zaehlt einmal", stand(), JSON.stringify({ dateien: 1, bytes: 5 }))

  // stre-T-1120: dieselben Bytes unter zwei Namen (F2). Das Tor bucht je
  // Pruefsumme allein (stream-worker src/offline.js, belegteBytes), also zaehlt
  // auch der Stand sie einmal. Gemessen: 39 solche sha in map_assets, 35 davon
  // im selben Pack. Eigene Releases 0240 bis 0252, eigene Summen.
  const T1 = "c4".repeat(32)
  await vorrat({
    [kennung("beneos_bm_0240", "t1120-a.webp")]: { bytes: 5, karten: ["beneos_bm_0240|4k|k1"], sha: T1 },
    [kennung("beneos_bm_0240", "t1120-b.webp")]: { bytes: 5, karten: ["beneos_bm_0240|4k|k1"], sha: T1 },
  })
  gleich("T-1120 R1: gleiche Pruefsumme unter zwei Namen im selben Release zaehlt einmal", stand(), JSON.stringify({ dateien: 1, bytes: 5 }))
  gleich("T-1120 R8: die Leiste nennt die Bytes zweier Namen gleicher Pruefsumme einmal", vorratsstand().geteiltBytes, 5)

  const T2 = "c5".repeat(32)
  await vorrat({
    [kennung("beneos_bm_0241", "t1120-c.webp")]: { bytes: 5, karten: ["beneos_bm_0241|4k|k1"], sha: T2 },
    [kennung("beneos_bm_0242", "t1120-d.webp")]: { bytes: 5, karten: ["beneos_bm_0242|4k|k1"], sha: T2 },
  })
  gleich("T-1120 R2: gleiche Pruefsumme unter zwei Namen zweier Releases zaehlt einmal", stand(), JSON.stringify({ dateien: 1, bytes: 5 }))

  const T3 = "c6".repeat(32)
  f.merkePruefsummen([[adresse("beneos_bm_0243", "t1120-e1.webp"), T3], [adresse("beneos_bm_0244", "t1120-e2.webp"), T3]])
  await vorrat({
    [kennung("beneos_bm_0243", "t1120-e1.webp")]: { bytes: 5, karten: ["beneos_bm_0243|4k|k1"] },
    [kennung("beneos_bm_0244", "t1120-e2.webp")]: { bytes: 5, karten: ["beneos_bm_0244|4k|k1"] },
  })
  gleich("T-1120 R3: zwei Namen, Pruefsumme nur aus dem Manifest, zaehlen einmal", stand(), JSON.stringify({ dateien: 1, bytes: 5 }))

  await vorrat({
    [kennung("beneos_bm_0245", "t1120-f.webp")]: { bytes: 5, karten: ["beneos_bm_0245|4k|k1"], sha: "c7".repeat(32) },
    [kennung("beneos_bm_0246", "t1120-f.webp")]: { bytes: 5, karten: ["beneos_bm_0246|4k|k1"], sha: "c8".repeat(32) },
  })
  gleich("T-1120 R4 Gegenwert: gleicher Name, zwei Pruefsummen, zaehlt zweimal", stand(), JSON.stringify({ dateien: 2, bytes: 10 }))

  await vorrat({
    [kennung("beneos_bm_0247", "t1120-g.webp")]: { bytes: 5, karten: ["beneos_bm_0247|4k|k1"] },
    [kennung("beneos_bm_0247", "t1120-h.webp")]: { bytes: 5, karten: ["beneos_bm_0247|4k|k1"] },
  })
  gleich("T-1120 R5 Gegenwert: zwei Namen ohne Pruefsumme und ohne Manifest zaehlen zweimal", stand(), JSON.stringify({ dateien: 2, bytes: 10 }))

  const T6 = "c9".repeat(32)
  await vorrat({
    [kennung("beneos_bm_0248", "t1120-i.webp")]: { bytes: 5, karten: ["beneos_bm_0248|4k|k1"], sha: T6 },
    [kennung("beneos_bm_0248", "t1120-j.webp")]: { bytes: 5, karten: ["beneos_bm_0248|4k|k1"], sha: T6 },
    [kennung("beneos_bm_0249", "t1120-k.webp")]: { bytes: 5, karten: ["beneos_bm_0249|4k|k1"] },
  })
  gleich("T-1120 R6: ein Paar gleicher Pruefsumme einmal, ein Eintrag ohne Pruefsumme einmal", stand(), JSON.stringify({ dateien: 2, bytes: 10 }))

  // Der fehlende Name traegt die groessere Zahl: zaehlte er mit, gewaenne sie.
  const T7 = "ca".repeat(32)
  await vorrat({
    [kennung("beneos_bm_0250", "t1120-l.webp")]: { bytes: 9, karten: ["beneos_bm_0250|4k|k1"], sha: T7, fehlt: true },
    [kennung("beneos_bm_0250", "t1120-m.webp")]: { bytes: 5, karten: ["beneos_bm_0250|4k|k1"], sha: T7 },
  })
  gleich("T-1120 R7: von zwei Namen gleicher Pruefsumme fehlt einer, die Datei zaehlt einmal", stand(), JSON.stringify({ dateien: 1, bytes: 5 }))

  // R9: eine geteilte Kennung traegt die Summe nur im Schluessel, kein Feld
  // sha. Neben einer Karte gleicher Summe ist sie dieselbe Datei (Kalt-Review).
  const T9 = "cc".repeat(32)
  await vorrat({
    [`shared|${T9}|t1120-n.webp`]: { bytes: 5, karten: ["beneos_bm_0252|4k|k1"] },
    [kennung("beneos_bm_0252", "t1120-o.webp")]: { bytes: 5, karten: ["beneos_bm_0252|4k|k1"], sha: T9 },
  })
  gleich("T-1120 R9: geteilte Kennung ohne Feld sha und Karte gleicher Summe zaehlen einmal", stand(), JSON.stringify({ dateien: 1, bytes: 5 }))

  // K1: Kreaturen zaehlen nicht aufs Kontingent, nur auf die Platte, und dort
  // liegen zwei Adressen gleicher Bytes zweimal (stre-T-844). Sie bleiben je Ablage.
  const { kreaturStand } = await import("./stream-offline.mjs")
  const TK = "cb".repeat(32)
  await vorrat({
    [`${BASIS}/c/${SCHLUESSEL}/beneos_ct_t1120/t1120-1-token.webp`]: { bytes: 5, karten: ["beneos_bm_0251|4k|k1"], sha: TK },
    [`${BASIS}/c/${SCHLUESSEL}/beneos_ct_t1120/t1120-2-token.webp`]: { bytes: 5, karten: ["beneos_bm_0251|4k|k1"], sha: TK },
  })
  gleich("T-1120 K1: zwei Kreaturdateien gleicher Pruefsumme zaehlen auf der Platte zweimal, nicht im Kontingent",
    JSON.stringify([kreaturStand(), geteilterStand()]), JSON.stringify([{ dateien: 2, bytes: 10 }, { dateien: 0, bytes: 0 }]))

  await vorrat({})
}

abschnitt("Austragen: verbleibende Eintraege mit der Sitzung, geloeste mit beiden Summen (stre-T-1119)")
{
  // geteiltAustragen bildet `bleibt` so, wie es den Vorrat gleich speichert
  // (Sitzung zuerst), und loest die Datei einer ausgetragenen Karte unter der
  // gespeicherten UND der Sitzungssumme: ihre Bytes liegen unter der Summe beim
  // Holen. Eigene Releases 0171 bis 0178 und 0181 bis 0182, eigene Summen.
  const f = await import("./stream-fetch.mjs")
  const kennung = (rel, name) => `${rel}|4k|map_assets/${name}`
  const adresse = (rel, name) => `${BASIS}/a/${SCHLUESSEL}/${rel}/4k/map_assets/${name}`
  const geteilt = (sha, name) => `https://beneos-stream.invalid/a/shared/${sha}/${name}`
  const karte = (rel) => ({ release: rel, variant: "4k", karte: "k1" })
  const KEEP_RUMPF = "g"
  const halte = (schluessel) => ablage.set(schluessel, new Response(KEEP_RUMPF, { status: 200, headers: { "x-beneos-keep": "1" } }))
  const gehalten = (schluessel) => Boolean(ablage.get(schluessel)?.headers.get("x-beneos-keep"))
  const lage = async (rels, eintraege) => {
    await game.settings.set("beneos-module", "beneos-stream-offline-held", Object.fromEntries(rels.map((rel) =>
      [`${rel}|4k|k1`, { ...karte(rel), name: rel, urls: [`${BASIS}/a/${SCHLUESSEL}/${rel}/4k/k1.webp`], bytes: 10 }])))
    await game.settings.set("beneos-module", "beneos-stream-offline-shared", eintraege)
  }
  const loese = (rel) => versuche(() => karteLoesen(rel, "4k", "k1"))
  netz((a) => a.startsWith(`${BASIS}/offline/`) ? json(200, { ok: true }) : undefined)
  ablage.clear()

  // U1, G2: B traegt noch die alte Summe, liest mit geladenem Manifest aber
  // unter der neuen, aus der Ablage von A. Das Loesen von A darf sie nicht nehmen.
  const U1ALT = "a1".repeat(32), U1NEU = "b1".repeat(32)
  f.merkePruefsummen([[adresse("beneos_bm_0171", "t1119-eins.webp"), U1NEU], [adresse("beneos_bm_0172", "t1119-eins.webp"), U1NEU]])
  halte(geteilt(U1NEU, "t1119-eins.webp"))
  await lage(["beneos_bm_0171", "beneos_bm_0172"], {
    [kennung("beneos_bm_0171", "t1119-eins.webp")]: { bytes: 5, karten: ["beneos_bm_0171|4k|k1"], sha: U1NEU },
    [kennung("beneos_bm_0172", "t1119-eins.webp")]: { bytes: 5, karten: ["beneos_bm_0172|4k|k1"], sha: U1ALT },
  })
  gleich("T-1119 U1 Vorbedingung: B liest mit Manifest unter der neuen Summe",
    f.vorratsSchluessel(adresse("beneos_bm_0172", "t1119-eins.webp")), geteilt(U1NEU, "t1119-eins.webp"))
  await loese("beneos_bm_0171")
  gleich("T-1119 U1: Loesen von A laesst die Datei gehalten, aus der B mit neuer Summe liest", gehalten(geteilt(U1NEU, "t1119-eins.webp")), true)
  ablage.clear()

  // U2, G3: A allein, die Bytes liegen noch unter der alten Summe, das Manifest
  // nennt schon die neue. Das Loesen gibt die alte Ablage frei.
  const U2ALT = "a2".repeat(32), U2NEU = "b2".repeat(32)
  f.merkePruefsummen([[adresse("beneos_bm_0173", "t1119-drei.webp"), U2NEU]])
  halte(geteilt(U2ALT, "t1119-drei.webp"))
  await lage(["beneos_bm_0173"], {
    [kennung("beneos_bm_0173", "t1119-drei.webp")]: { bytes: 5, karten: ["beneos_bm_0173|4k|k1"], sha: U2ALT },
  })
  await loese("beneos_bm_0173")
  gleich("T-1119 U2 Gegenwert: die Ablage unter der gespeicherten alten Summe wird freigegeben", gehalten(geteilt(U2ALT, "t1119-drei.webp")), false)
  ablage.clear()

  // U3, Gegenwert aus dem Auftrag: kein Update, beide mit derselben Summe.
  const U3 = "c3".repeat(32)
  f.merkePruefsummen([[adresse("beneos_bm_0174", "t1119-vier.webp"), U3], [adresse("beneos_bm_0175", "t1119-vier.webp"), U3]])
  halte(geteilt(U3, "t1119-vier.webp"))
  await lage(["beneos_bm_0174", "beneos_bm_0175"], {
    [kennung("beneos_bm_0174", "t1119-vier.webp")]: { bytes: 5, karten: ["beneos_bm_0174|4k|k1"], sha: U3 },
    [kennung("beneos_bm_0175", "t1119-vier.webp")]: { bytes: 5, karten: ["beneos_bm_0175|4k|k1"], sha: U3 },
  })
  await loese("beneos_bm_0174")
  gleich("T-1119 U3 Gegenwert: gleiche Summe, nach A bleibt die Datei fuer B gehalten", gehalten(geteilt(U3, "t1119-vier.webp")), true)
  await loese("beneos_bm_0175")
  gleich("T-1119 U3 Gegenwert: nach B ist sie frei", gehalten(geteilt(U3, "t1119-vier.webp")), false)
  ablage.clear()

  // U4, ohne Manifest: die gespeicherte Summe ist das einzige Wissen, wie heute.
  const U4A = "d4".repeat(32), U4B = "e4".repeat(32)
  halte(geteilt(U4A, "t1119-fuenf.webp"))
  halte(geteilt(U4B, "t1119-fuenf.webp"))
  await lage(["beneos_bm_0176", "beneos_bm_0177"], {
    [kennung("beneos_bm_0176", "t1119-fuenf.webp")]: { bytes: 5, karten: ["beneos_bm_0176|4k|k1"], sha: U4A },
    [kennung("beneos_bm_0177", "t1119-fuenf.webp")]: { bytes: 5, karten: ["beneos_bm_0177|4k|k1"], sha: U4B },
  })
  await loese("beneos_bm_0176")
  gleich("T-1119 U4 Gegenwert ohne Manifest: die Summe von A wird frei", gehalten(geteilt(U4A, "t1119-fuenf.webp")), false)
  gleich("T-1119 U4 Gegenwert ohne Manifest: die Summe von B bleibt gehalten", gehalten(geteilt(U4B, "t1119-fuenf.webp")), true)
  ablage.clear()

  // U5, keine geteilte Datei: der Kartenschluessel wie bisher.
  const U5 = "f5".repeat(32)
  const U5ADR = `${BASIS}/a/${SCHLUESSEL}/beneos_bm_0178/4k/kreatur/t1119-sechs.webp`
  f.merkePruefsummen([[U5ADR, U5]])
  halte(f.vorratsSchluessel(U5ADR))
  await lage(["beneos_bm_0178"], {
    "beneos_bm_0178|4k|kreatur/t1119-sechs.webp": { bytes: 5, karten: ["beneos_bm_0178|4k|k1"], sha: U5 },
  })
  await loese("beneos_bm_0178")
  gleich("T-1119 U5 Gegenwert nicht geteilt: die Datei unter dem Kartenschluessel wird frei", gehalten(f.vorratsSchluessel(U5ADR)), false)
  ablage.clear()

  // U6, B2 beim Austragen: B ist ein Alteintrag in Adressform mit altem
  // Streamschluessel und alter Summe; mit Manifest liest B unter der neuen.
  const U6ALT = "a6".repeat(32), U6NEU = "b6".repeat(32)
  f.merkePruefsummen([[adresse("beneos_bm_0181", "t1119-sieben.webp"), U6NEU], [adresse("beneos_bm_0182", "t1119-sieben.webp"), U6NEU]])
  halte(geteilt(U6NEU, "t1119-sieben.webp"))
  await lage(["beneos_bm_0181", "beneos_bm_0182"], {
    [kennung("beneos_bm_0181", "t1119-sieben.webp")]: { bytes: 5, karten: ["beneos_bm_0181|4k|k1"], sha: U6NEU },
    [`${BASIS}/a/k-alt-0009/beneos_bm_0182/4k/map_assets/t1119-sieben.webp`]: { bytes: 5, karten: ["beneos_bm_0182|4k|k1"], sha: U6ALT },
  })
  await loese("beneos_bm_0181")
  gleich("T-1119 U6 B2: Loesen von A laesst die Datei gehalten, die der Alteintrag B unter der neuen Summe liest",
    gehalten(geteilt(U6NEU, "t1119-sieben.webp")), true)
  // U7, B2 beim Schreiben: dasselbe Austragen hat den Vorrat gespeichert. Der
  // Alteintrag steht danach unter seiner Kennung und traegt die Summe der Sitzung.
  const u7 = game.settings.get("beneos-module", "beneos-stream-offline-shared") || {}
  gleich("T-1119 U7 B2: schreibGeteilt gibt dem Alteintrag in Adressform die Summe der Sitzung",
    u7[kennung("beneos_bm_0182", "t1119-sieben.webp")]?.sha, U6NEU)

  ablage.clear()
  await game.settings.set("beneos-module", "beneos-stream-offline-shared", {})
  await game.settings.set("beneos-module", "beneos-stream-offline-held", {})
}

abschnitt("Zwei Welten im selben Browser: eine Welt loest nicht den Vorrat der anderen (stre-T-1123)")
{
  // Der Speicher gilt je Ursprung, also fuer alle Welten eines Servers. Die
  // Zusagenliste und der Gemeinschaftsvorrat sind Einstellungen der Welt. Der
  // Wechsel tauscht nur diese beiden, Speicher und client-Einstellungen
  // (darin das Halteregister) bleiben. Eigene Releases 0191 bis 0198.
  // T1 bis T3 und T8 waren vor dem Fix rot (Rotlauf AN-04:01:34).
  const f = await import("./stream-fetch.mjs")
  const { verwaisteLoesen, pruefeVorrat } = await import("./stream-offline.mjs")
  const HELD = "beneos-stream-offline-held", SHARED = "beneos-stream-offline-shared", HALTER = "beneos-stream-offline-holders"
  const kartenAdresse = (rel) => `${BASIS}/a/${SCHLUESSEL}/${rel}/4k/k1.webp`
  const adresse = (rel, name) => `${BASIS}/a/${SCHLUESSEL}/${rel}/4k/map_assets/${name}`
  const kennung = (rel, name) => `${rel}|4k|map_assets/${name}`
  const geteilt = (sha, name) => `https://beneos-stream.invalid/a/shared/${sha}/${name}`
  const halte = (schluessel) => ablage.set(schluessel, new Response("w", { status: 200, headers: { "x-beneos-keep": "1" } }))
  const gehalten = (schluessel) => Boolean(ablage.get(schluessel)?.headers.get("x-beneos-keep"))
  const zusagen = (rels) => Object.fromEntries(rels.map((rel) =>
    [`${rel}|4k|k1`, { release: rel, variant: "4k", karte: "k1", name: rel, urls: [kartenAdresse(rel)], bytes: 10 }]))
  const weltVorher = game.world
  const welten = {}
  const welt = async (id, anlegen) => {
    const jetzt = String(game.world?.id || "")
    if (jetzt) welten[jetzt] = { held: game.settings.get("beneos-module", HELD), shared: game.settings.get("beneos-module", SHARED) }
    game.world = { id }
    const w = anlegen || welten[id] || { held: {}, shared: {} }
    await game.settings.set("beneos-module", HELD, w.held)
    await game.settings.set("beneos-module", SHARED, w.shared)
  }
  netz((a) => a.startsWith(`${BASIS}/offline/`) ? json(200, { ok: true })
    : a.includes("t1123-kaputt") ? new Response("weg", { status: 404 })
    : a.startsWith(`${BASIS}/a/`) ? new Response("bild", { status: 200 }) : undefined)
  const register = () => game.settings.get("beneos-module", HALTER) || {}
  // `halte` legt Altbestand ab (Stempel, kein Registereintrag). `halteNeu`
  // legt eine Datei ab, die das Register schon kennt, ohne Halter: so steht
  // sie nach dem Update da, und die Altbestandsmarke greift nicht.
  const halteNeu = async (schluessel) => {
    halte(schluessel)
    await game.settings.set("beneos-module", HALTER, { ...register(), [schluessel]: {} })
  }
  // Jede Welt startet einmal: der Weltstart nimmt ihren Anspruch ins
  // Halteregister auf, wie im Modul (`beimWeltstart` ruft `verwaisteLoesen`).
  const starte = async (id, anlegen) => { await welt(id, anlegen); await versuche(() => verwaisteLoesen()) }
  const neu = async () => { ablage.clear(); await game.settings.set("beneos-module", HALTER, {}) }
  await neu()

  // T1, W1: A haelt eine Karte, B hat nichts zugesagt. Der Abgleich beim
  // Weltstart von B (`verwaisteLoesen`) sieht den ganzen Speicher, deckt aber
  // nur mit den Zusagen von B.
  const K1 = f.vorratsSchluessel(kartenAdresse("beneos_bm_0191"))
  await halteNeu(K1)
  await starte("welt-a", { held: zusagen(["beneos_bm_0191"]), shared: {} })
  gleich("T-1123 T1 Vorbedingung: in A allein haelt der Abgleich die eigene Karte", gehalten(K1), true)
  await starte("welt-b", { held: {}, shared: {} })
  gleich("T-1123 T1 W1: der Weltstart von B loest die Karte nicht, die A offline haelt", gehalten(K1), true)
  await neu()

  // T2, W2: A und B halten dasselbe Release, B loest seine Karte.
  const K2 = f.vorratsSchluessel(kartenAdresse("beneos_bm_0192"))
  await halteNeu(K2)
  await starte("welt-a", { held: zusagen(["beneos_bm_0192"]), shared: {} })
  await starte("welt-b", { held: zusagen(["beneos_bm_0192"]), shared: {} })
  await versuche(() => karteLoesen("beneos_bm_0192", "4k", "k1"))
  gleich("T-1123 T2 W2: Loesen in B laesst die Datei gehalten, die A fuer dasselbe Release haelt", gehalten(K2), true)
  // T5 Gegenwert: danach loest auch A, die letzte Welt gibt frei.
  await welt("welt-a")
  await versuche(() => karteLoesen("beneos_bm_0192", "4k", "k1"))
  gleich("T-1123 T5 Gegenwert: loest danach auch A, ist die Datei frei", gehalten(K2), false)
  await neu()

  // T3, W3: A und B halten dieselbe geteilte Datei, B traegt seine Karte aus.
  const S3 = "c7".repeat(32), N3 = "t1123-drei.webp"
  f.merkePruefsummen([[adresse("beneos_bm_0193", N3), S3], [adresse("beneos_bm_0194", N3), S3]])
  await halteNeu(geteilt(S3, N3))
  await starte("welt-a", { held: zusagen(["beneos_bm_0193"]),
    shared: { [kennung("beneos_bm_0193", N3)]: { bytes: 5, karten: ["beneos_bm_0193|4k|k1"], sha: S3 } } })
  await starte("welt-b", { held: zusagen(["beneos_bm_0194"]),
    shared: { [kennung("beneos_bm_0194", N3)]: { bytes: 5, karten: ["beneos_bm_0194|4k|k1"], sha: S3 } } })
  await versuche(() => karteLoesen("beneos_bm_0194", "4k", "k1"))
  gleich("T-1123 T3 W3: Austragen in B laesst die geteilte Datei gehalten, die A fuehrt", gehalten(geteilt(S3, N3)), true)
  await neu()

  // T4 Gegenwert: eine einzige Welt loest ihre Karte, die Datei ist frei.
  const K4 = f.vorratsSchluessel(kartenAdresse("beneos_bm_0196"))
  await halteNeu(K4)
  await starte("welt-a", { held: zusagen(["beneos_bm_0196"]), shared: {} })
  await versuche(() => karteLoesen("beneos_bm_0196", "4k", "k1"))
  gleich("T-1123 T4 Gegenwert: in einer einzigen Welt gibt das Loesen die Datei frei", gehalten(K4), false)
  await neu()

  // T7 Gegenwert: das Ende der Berechtigung gilt fuer das Konto und loest
  // alles, auch was eine andere Welt haelt.
  const K7 = f.vorratsSchluessel(kartenAdresse("beneos_bm_0197"))
  await halteNeu(K7)
  await starte("welt-a", { held: zusagen(["beneos_bm_0197"]), shared: {} })
  await welt("welt-b", { held: {}, shared: {} })
  await versuche(() => f.alleZusagenLoesen())
  gleich("T-1123 T7 Gegenwert: alleZusagenLoesen loest auch, was eine andere Welt haelt", gehalten(K7), false)
  await neu()

  // T9: die Zusage in A traegt A beim Halten ein, ohne Weltstart dazwischen.
  await welt("welt-a", { held: {}, shared: {} })
  const r9 = await versuche(() => karteZusagen({ release: "beneos_bm_0198", variant: "4k", karte: "k1", name: "T9",
    urls: [kartenAdresse("beneos_bm_0198")], bytes: 10, geteilt: [] }))
  const K9 = f.vorratsSchluessel(kartenAdresse("beneos_bm_0198"))
  gleich("T-1123 T9 Vorbedingung: die Zusage in A haelt die Datei", JSON.stringify([Boolean(r9?.ok), gehalten(K9)]), "[true,true]")
  await starte("welt-b", { held: {}, shared: {} })
  gleich("T-1123 T9: was A beim Halten eintraegt, loest der Weltstart von B nicht", gehalten(K9), true)
  await neu()

  // T10 (Kalt-Review B5): loest die einzige Welt ihre Karte, verschwindet auch
  // ihr Eintrag. Bliebe er stehen, hielte er die Datei spaeter fuer eine Welt,
  // die sie laengst losgelassen hat.
  const K10 = f.vorratsSchluessel(kartenAdresse("beneos_bm_0201"))
  await halteNeu(K10)
  await starte("welt-a", { held: zusagen(["beneos_bm_0201"]), shared: {} })
  const vor10 = Boolean(register()[K10]?.["welt-a"])
  await versuche(() => karteLoesen("beneos_bm_0201", "4k", "k1"))
  gleich("T-1123 T10: nach dem Loesen der einzigen Welt traegt das Register die Datei nicht mehr",
    JSON.stringify([vor10, K10 in register()]), "[true,false]")
  await neu()

  // T11 (B5): B haelt mit A dieselbe Datei und verliert seine Zusage ohne
  // Loesen. Der Weltstart von B streicht B, danach gibt das Loesen in A frei.
  const K11 = f.vorratsSchluessel(kartenAdresse("beneos_bm_0202"))
  await halteNeu(K11)
  await starte("welt-a", { held: zusagen(["beneos_bm_0202"]), shared: {} })
  await starte("welt-b", { held: zusagen(["beneos_bm_0202"]), shared: {} })
  await starte("welt-b", { held: {}, shared: {} })
  await welt("welt-a")
  await versuche(() => karteLoesen("beneos_bm_0202", "4k", "k1"))
  gleich("T-1123 T11: hat B die Zusage verloren, gibt das Loesen in A die Datei frei", gehalten(K11), false)
  await neu()

  // T12 (B3): bricht das Halten nach der ersten Datei ab, hat A sie schon
  // beansprucht; der Weltstart von B loest sie nicht.
  await welt("welt-a", { held: {}, shared: {} })
  const U12 = kartenAdresse("beneos_bm_0203"), K12 = f.vorratsSchluessel(U12)
  await versuche(() => f.offlineHalten([U12, kartenAdresse("beneos_bm_0204")], () => { throw new Error("abbruch") }))
  gleich("T-1123 T12 Vorbedingung: die erste Datei ist vor dem Abbruch gehalten", gehalten(K12), true)
  // Den Weltstart von B traegt hier auch die Altbestandsmarke. Was der Anspruch
  // vor dem Stempel leistet, zeigt deshalb erst der Eintrag von A selbst: ohne
  // ihn verloere A die Datei nach der Schonfrist.
  const reg12 = register()[K12]
  await starte("welt-b", { held: {}, shared: {} })
  gleich("T-1123 T12: was A vor einem Abbruch gestempelt hat, traegt A ein, und der Weltstart von B loest es nicht",
    JSON.stringify([Number(reg12?.["welt-a"]) > 1, gehalten(K12)]), "[true,true]")
  await neu()

  // T13 (B3): misslingt das Halten, nimmt A den eben gestellten Anspruch
  // zurueck. Ein Anspruch ohne Datei bliebe sonst fuer immer stehen.
  await welt("welt-a", { held: {}, shared: {} })
  const U13 = adresse("beneos_bm_0205", "t1123-kaputt.webp")
  const r13 = await versuche(() => f.offlineHalten([U13]))
  gleich("T-1123 T13: ein misslungenes Halten hinterlaesst keinen Anspruch",
    JSON.stringify([r13?.fehlgeschlagen, f.vorratsSchluessel(U13) in register()]), "[1,false]")
  await neu()

  // T14 (B3): laedt waehrend des Haltens ein Manifest, liegt die zweite Datei
  // unter dem geteilten Schluessel. Eingetragen wird dieser, der Kartenanspruch
  // faellt.
  await welt("welt-a", { held: {}, shared: {} })
  // Die Summe muss zum Inhalt passen, den `netz` liefert, sonst weist die
  // Pruefsumme die geteilte Ablage ab.
  const S14 = (await import("node:crypto")).createHash("sha256").update("bild").digest("hex"), N14 = "t1123-vierzehn.webp"
  const U14a = kartenAdresse("beneos_bm_0206"), U14b = adresse("beneos_bm_0206", N14)
  const K14b = f.vorratsSchluessel(U14b)
  const r14 = await versuche(() => f.offlineHalten([U14a, U14b], (n) => {
    if (n === 1) f.merkePruefsummen([[U14b, S14], [adresse("beneos_bm_0207", N14), S14]])
  }))
  const reg14 = register()
  gleich("T-1123 T14: nach einem Manifest mitten im Halten traegt das Register den geteilten Schluessel",
    JSON.stringify([r14?.gehalten + r14?.geholt, gehalten(geteilt(S14, N14)), Number(reg14[geteilt(S14, N14)]?.["welt-a"]) > 1, K14b in reg14]),
    "[2,true,true,false]")
  await neu()

  // T6, Altbestand ohne Weltzuordnung (Betreiberentscheid 18.12.: 30 Tage
  // Schonfrist). A deckt die Datei nicht, das Register kennt sie nicht.
  const K6 = f.vorratsSchluessel(kartenAdresse("beneos_bm_0208"))
  halte(K6)
  await starte("welt-a", { held: {}, shared: {} })
  gleich("T-1123 T6: Altbestand ohne Eintrag bleibt beim Weltstart in der Schonfrist gehalten", gehalten(K6), true)
  const TAG = 24 * 60 * 60 * 1000, seit6 = Number(register()[K6]?.["~seit"] || 0)
  const r6a = await f.halterAbgleich([], [{ schluessel: K6 }], { jetzt: seit6 + 29 * TAG })
  const r6b = await f.halterAbgleich([], [{ schluessel: K6 }], { jetzt: seit6 + 30 * TAG })
  gleich("T-1123 T6 Frist: nach 29 Tagen noch geschuetzt, nach 30 Tagen frei",
    JSON.stringify([seit6 > 0, r6a.loesen.length, r6b.loesen.length]), "[true,0,1]")
  await neu()

  // T15 (B4): A und B halten dieselbe Altdatei. B startet zuerst und
  // beansprucht sie, A ist seit dem Update nicht gestartet. Loest B seine
  // Karte, bleibt die Datei in der Schonfrist gehalten, denn A kann sie noch
  // brauchen.
  const K15 = f.vorratsSchluessel(kartenAdresse("beneos_bm_0209"))
  halte(K15)
  await starte("welt-b", { held: zusagen(["beneos_bm_0209"]), shared: {} })
  await versuche(() => karteLoesen("beneos_bm_0209", "4k", "k1"))
  gleich("T-1123 T15: Altdatei zweier Welten bleibt nach dem Loesen der ersten Welt gehalten", gehalten(K15), true)
  await neu()

  // T16 (B4): dieselbe Lage, aber B haelt die Altdatei ueber eine neue Zusage
  // statt beim Weltstart. Auch dann bekommt sie die Marke.
  await welt("welt-b", { held: {}, shared: {} })
  const K16 = f.vorratsSchluessel(kartenAdresse("beneos_bm_0210"))
  halte(K16)
  const r16 = await versuche(() => karteZusagen({ release: "beneos_bm_0210", variant: "4k", karte: "k1", name: "T16",
    urls: [kartenAdresse("beneos_bm_0210")], bytes: 10, geteilt: [] }))
  await versuche(() => karteLoesen("beneos_bm_0210", "4k", "k1"))
  gleich("T-1123 T16: eine neu zugesagte Altdatei bleibt nach dem Loesen in der Schonfrist gehalten",
    JSON.stringify([Boolean(r16?.ok), gehalten(K16)]), "[true,true]")
  await neu()

  // T17: eine Kartenkopie, deren Bytes A schon unter dem geteilten Schluessel
  // haelt, ist doppelt (Kalt-Review stre-T-056, B1). Fuer sie gilt keine
  // Schonfrist, sonst zaehlte sie 30 Tage doppelt gegen das Kontingent.
  const S17 = "e5".repeat(32), N17 = "t1123-siebzehn.webp"
  const K17 = `https://beneos-stream.invalid/a/beneos_bm_0211/4k/map_assets/${N17}`
  halte(K17)
  halte(geteilt(S17, N17))
  await starte("welt-a", {
    held: { "beneos_bm_0211|4k|z": { release: "beneos_bm_0211", variant: "4k", karte: "z", dateien: [`map_assets/${N17}`], bytes: 4 } },
    shared: { [kennung("beneos_bm_0211", N17)]: { bytes: 4, karten: ["beneos_bm_0211|4k|z"], sha: S17 } } })
  gleich("T-1123 T17: die doppelte Kartenkopie wird trotz Schonfrist geloest, die geteilte Kopie bleibt",
    JSON.stringify([gehalten(K17), gehalten(geteilt(S17, N17))]), "[false,true]")
  await neu()

  // T17b (stre-T-1143): dieselbe doppelte Kartenkopie, aber sie traegt schon
  // die Altbestandsmarke, etwa von einem Weltstart, bevor ihre Bytes geteilt
  // wurden. Die Marke darf sie beim Loesen nicht zurueckhalten. Gegenwert im
  // selben Weltstart: eine markierte Altdatei ohne Doppel bleibt in der Frist.
  const S17b = "e6".repeat(32), N17b = "t1143-siebzehn-b.webp"
  const K17b = `https://beneos-stream.invalid/a/beneos_bm_0223/4k/map_assets/${N17b}`
  const K17c = f.vorratsSchluessel(kartenAdresse("beneos_bm_0224"))
  halte(K17b)
  halte(geteilt(S17b, N17b))
  halte(K17c)
  await game.settings.set("beneos-module", HALTER, { [K17b]: { "~seit": Date.now() }, [K17c]: { "~seit": Date.now() } })
  await starte("welt-a", {
    held: { "beneos_bm_0223|4k|z": { release: "beneos_bm_0223", variant: "4k", karte: "z", dateien: [`map_assets/${N17b}`], bytes: 4 } },
    shared: { [kennung("beneos_bm_0223", N17b)]: { bytes: 4, karten: ["beneos_bm_0223|4k|z"], sha: S17b } } })
  gleich("T-1143 T17b: eine doppelte Kartenkopie mit Altbestandsmarke wird geloest, die markierte Altdatei ohne Doppel bleibt",
    JSON.stringify([gehalten(K17b), gehalten(geteilt(S17b, N17b)), gehalten(K17c)]), "[false,true,true]")
  await neu()

  // T18: ist das Register nicht lesbar, gilt das Verhalten von vorher. Die
  // Altdatei ohne Zusage wird geloest; mit einem leeren Register an seiner
  // Stelle bliebe sie fuer immer, denn jeder Weltstart setzte die Marke neu.
  const K18 = f.vorratsSchluessel(kartenAdresse("beneos_bm_0212"))
  halte(K18)
  const holen = game.settings.get
  game.settings.get = function (modul, schluessel, ...rest) {
    if (schluessel === HALTER) throw new Error("nicht lesbar")
    return holen.call(this, modul, schluessel, ...rest)
  }
  try { await starte("welt-a", { held: {}, shared: {} }) } finally { game.settings.get = holen }
  gleich("T-1123 T18: bei unlesbarem Register loest der Weltstart wie vorher", gehalten(K18), false)
  await neu()

  // T-1125, Verfall der Halteeintraege (Kalt-Review stre-T-1123 B2,
  // Betreiberentscheid 18.12.: 30 Tage ohne Weltstart). Welt C ist eine Welt,
  // die nicht mehr startet. Eigene Releases 0217 bis 0222.
  const vorTagen = (n) => Date.now() - n * TAG
  const mitHaltern = async (k, halter) => {
    halte(k)
    await game.settings.set("beneos-module", HALTER, { ...register(), [k]: halter })
  }

  // V1: C haelt die Datei allein und startet seit 31 Tagen nicht. Der Weltstart
  // von A loest sie.
  const KV1 = f.vorratsSchluessel(kartenAdresse("beneos_bm_0217"))
  await mitHaltern(KV1, { "welt-c": vorTagen(31) })
  await starte("welt-a", { held: {}, shared: {} })
  gleich("T-1125 V1: eine Welt ohne Start seit mehr als 30 Tagen verliert ihren Anspruch, die Datei wird geloest",
    gehalten(KV1), false)
  await neu()

  // V2 Gegenwert: C startete vor 29 Tagen, der Anspruch haelt noch.
  const KV2 = f.vorratsSchluessel(kartenAdresse("beneos_bm_0218"))
  await mitHaltern(KV2, { "welt-c": vorTagen(29) })
  await starte("welt-a", { held: {}, shared: {} })
  gleich("T-1125 V2 Gegenwert: ein Anspruch innerhalb der Frist haelt die Datei", gehalten(KV2), true)
  await neu()

  // V3 Gegenwert: C ist verfallen, B haelt dieselbe Datei. Sie bleibt.
  const KV3 = f.vorratsSchluessel(kartenAdresse("beneos_bm_0219"))
  await mitHaltern(KV3, { "welt-c": vorTagen(31), "welt-b": vorTagen(1) })
  await starte("welt-a", { held: {}, shared: {} })
  gleich("T-1125 V3 Gegenwert: haelt eine andere Welt dieselbe Datei, behaelt sie sie", gehalten(KV3), true)
  await neu()

  // V4: jeder Weltstart frischt den Anspruch auf. A hielt die Datei zuletzt vor
  // 29 Tagen und startet jetzt; zwei Tage spaeter haelt der Eintrag noch.
  const KV4 = f.vorratsSchluessel(kartenAdresse("beneos_bm_0220"))
  await mitHaltern(KV4, { "welt-a": vorTagen(29) })
  await starte("welt-a", { held: zusagen(["beneos_bm_0220"]), shared: {} })
  await welt("welt-b", { held: {}, shared: {} })
  const rV4 = await f.halterAbgleich([], [{ schluessel: KV4 }], { jetzt: Date.now() + 2 * TAG })
  gleich("T-1125 V4: der Weltstart frischt den Anspruch auf, zwei Tage spaeter haelt er noch",
    JSON.stringify([Number(register()[KV4]?.["welt-a"]) > vorTagen(1), rV4.loesen.length]), "[true,0]")
  await neu()

  // V5: die Grenze. Der Eintrag haelt nach 29 Tagen und nicht mehr nach 30.
  await welt("welt-a", { held: {}, shared: {} })
  const KV5 = f.vorratsSchluessel(kartenAdresse("beneos_bm_0221")), tV5 = vorTagen(0)
  await game.settings.set("beneos-module", HALTER, { [KV5]: { "welt-c": tV5 } })
  const rV5a = await f.halterAbgleich([], [{ schluessel: KV5 }], { jetzt: tV5 + 29 * TAG })
  await game.settings.set("beneos-module", HALTER, { [KV5]: { "welt-c": tV5 } })
  const rV5b = await f.halterAbgleich([], [{ schluessel: KV5 }], { jetzt: tV5 + 30 * TAG })
  gleich("T-1125 V5 Frist: nach 29 Tagen haelt der Eintrag, nach 30 Tagen nicht mehr",
    JSON.stringify([rV5a.loesen.length, rV5b.loesen.length]), "[0,1]")
  await neu()

  // V6: ein Eintrag der Form 1 aus stre-T-1123 haelt und bekommt beim
  // Weltstart den Zeitpunkt dieses Starts.
  const KV6 = f.vorratsSchluessel(kartenAdresse("beneos_bm_0222"))
  await mitHaltern(KV6, { "welt-c": 1 })
  await starte("welt-a", { held: {}, shared: {} })
  gleich("T-1125 V6: ein Eintrag ohne Zeitpunkt haelt und bekommt beim Weltstart einen",
    JSON.stringify([gehalten(KV6), Number(register()[KV6]?.["welt-c"]) > vorTagen(1)]), "[true,true]")
  await neu()

  // V7: ohne Weltstart dazwischen haelt der Eintrag der Form 1 auch beim Loesen.
  const KV7 = f.vorratsSchluessel(kartenAdresse("beneos_bm_0222"))
  await welt("welt-a", { held: zusagen(["beneos_bm_0222"]), shared: {} })
  await mitHaltern(KV7, { "welt-c": 1, "welt-a": Date.now() })
  await versuche(() => karteLoesen("beneos_bm_0222", "4k", "k1"))
  gleich("T-1125 V7: ein Eintrag ohne Zeitpunkt haelt die Datei auch beim Loesen einer anderen Welt", gehalten(KV7), true)
  await neu()

  // V8: die Altbestandsmarke zaehlt nicht als Welt, auch wenn ihr Zeitpunkt
  // in der Frist liegt.
  gleich("T-1125 V8: die Altbestandsmarke zaehlt nicht als haltende Welt",
    f.weltHaeltNoch({ k: { "~seit": Date.now() } }, "k", "welt-a"), false)

  // T8, Kundensicht A nach B nach A: zurueck in A fehlt keine Karte.
  const K8 = f.vorratsSchluessel(kartenAdresse("beneos_bm_0195"))
  await halteNeu(K8)
  await starte("welt-a", { held: zusagen(["beneos_bm_0195"]), shared: {} })
  await starte("welt-b", { held: {}, shared: {} })
  await welt("welt-a")
  const stand8 = await versuche(() => pruefeVorrat())
  gleich("T-1123 T8 Kundensicht: nach A, B, A meldet A keine fehlende Karte",
    JSON.stringify([stand8?.zugesagt, (stand8?.fehlend || []).length]), JSON.stringify([1, 0]))

  await neu()
  if (weltVorher === undefined) delete game.world
  else game.world = weltVorher
  await game.settings.set("beneos-module", SHARED, {})
  await game.settings.set("beneos-module", HELD, {})
  await game.settings.set("beneos-module", "beneos-stream-offline-seen", {})
}

abschnitt("Neue Pruefsumme, neue Groesse: schreibGeteilt nach einem Update (stre-T-1122)")
{
  // Ein Update gibt einer geteilten Datei neue, hier weniger Bytes. Die Sitzung
  // kennt Summe und Groesse aus demselben Manifesteintrag. schreibGeteilt laeuft
  // ueber das Loesen der Karte 0211, die keinen geteilten Eintrag hat; die
  // Eintraege 0212 bis 0216 bleiben und werden neu geschrieben.
  const f = await import("./stream-fetch.mjs")
  const { geteilterStand } = await import("./stream-offline.mjs")
  const { assetUrl } = await import("./stream-settings.mjs")
  const kennung = (rel, name) => `${rel}|4k|map_assets/${name}`
  const adresse = (rel, name) => `${BASIS}/a/${SCHLUESSEL}/${rel}/4k/map_assets/${name}`
  const eintrag = (rel, extra) => ({ bytes: 10, karten: [`${rel}|4k|k1`], ...extra })
  netz((a) => a.startsWith(`${BASIS}/offline/`) ? json(200, { ok: true }) : undefined)

  const R1ALT = "1b".repeat(32), R1NEU = "2c".repeat(32)
  const R2ALT = "3d".repeat(32), R2NEU = "4e".repeat(32)
  const G1 = "5f".repeat(32), G2ALT = "6a".repeat(32), G3NEU = "7b".repeat(32)
  const R3ALT = "c1".repeat(32), R3NEU = "d2".repeat(32)
  f.merkePruefsummen([
    [adresse("beneos_bm_0212", "t1122-eins.webp"), R1NEU, 4],
    [adresse("beneos_bm_0213", "t1122-zwei.webp"), R2NEU],
    [adresse("beneos_bm_0214", "t1122-drei.webp"), G1, 4],
    [adresse("beneos_bm_0216", "t1122-fuenf.webp"), G3NEU, 4],
    [adresse("beneos_bm_0213", "t1122-alt.webp"), R3NEU, 3],
  ])
  await game.settings.set("beneos-module", "beneos-stream-offline-held", {
    "beneos_bm_0211|4k|k1": { release: "beneos_bm_0211", variant: "4k", karte: "k1", name: "t1122",
      urls: [`${BASIS}/a/${SCHLUESSEL}/beneos_bm_0211/4k/k1.webp`], bytes: 10 },
  })
  await game.settings.set("beneos-module", "beneos-stream-offline-shared", {
    [kennung("beneos_bm_0212", "t1122-eins.webp")]: eintrag("beneos_bm_0212", { sha: R1ALT }),
    [kennung("beneos_bm_0213", "t1122-zwei.webp")]: eintrag("beneos_bm_0213", { sha: R2ALT }),
    [kennung("beneos_bm_0214", "t1122-drei.webp")]: eintrag("beneos_bm_0214", { sha: G1 }),
    [kennung("beneos_bm_0215", "t1122-vier.webp")]: eintrag("beneos_bm_0215", { sha: G2ALT }),
    [kennung("beneos_bm_0216", "t1122-fuenf.webp")]: eintrag("beneos_bm_0216", {}),
    // R3: Alteintrag in Adressform mit dem Streamschluessel seiner Zeit; Summe
    // und Groesse findet die Sitzung nur ueber die Kennung (wie T-1119 B2).
    [`${BASIS}/a/k-alt-0009/beneos_bm_0213/4k/map_assets/t1122-alt.webp`]: eintrag("beneos_bm_0213", { sha: R3ALT }),
  })
  // W1 aus dem Kalt-Review: der Leser rechnet schon vor dem naechsten Schreiben
  // mit der neuen Groesse, sonst spraenge der Stand spaeter ohne Datenaenderung.
  gleich("T-1122 W1: der Stand nennt die neue Groesse schon vor dem Schreiben", JSON.stringify(geteilterStand()), JSON.stringify({ dateien: 6, bytes: 25 }))
  await versuche(() => karteLoesen("beneos_bm_0211", "4k", "k1"))
  const v = game.settings.get("beneos-module", "beneos-stream-offline-shared") || {}
  const e = (rel, name) => JSON.stringify({ sha: v[kennung(rel, name)]?.sha, bytes: v[kennung(rel, name)]?.bytes })

  gleich("T-1122 R1: geschrumpfte Datei, neue Summe mit der Groesse aus dem Manifest",
    e("beneos_bm_0212", "t1122-eins.webp"), JSON.stringify({ sha: R1NEU, bytes: 4 }))
  gleich("T-1122 R2: neue Summe ohne bekannte Groesse, die alte Groesse faellt auf 0",
    e("beneos_bm_0213", "t1122-zwei.webp"), JSON.stringify({ sha: R2NEU, bytes: 0 }))
  // G1 und G3 seit stre-T-1124 umgekehrt: kennt die Sitzung Summe und Groesse,
  // gilt die Groesse auch bei gleicher Summe und bei einem Eintrag ohne Summe.
  gleich("T-1124 G1: gleiche Summe, die Groesse der Sitzung gilt",
    e("beneos_bm_0214", "t1122-drei.webp"), JSON.stringify({ sha: G1, bytes: 4 }))
  gleich("T-1122 G2 Gegenwert: ohne Sitzung bleiben Summe und Groesse",
    e("beneos_bm_0215", "t1122-vier.webp"), JSON.stringify({ sha: G2ALT, bytes: 10 }))
  gleich("T-1124 G3: Eintrag ohne Summe bekommt Summe und Groesse der Sitzung",
    e("beneos_bm_0216", "t1122-fuenf.webp"), JSON.stringify({ sha: G3NEU, bytes: 4 }))
  gleich("T-1122 R3: Alteintrag in Adressform bekommt die Groesse ueber die Kennung",
    e("beneos_bm_0213", "t1122-alt.webp"), JSON.stringify({ sha: R3NEU, bytes: 3 }))
  gleich("T-1122 R1 Stand: die alte Groesse zaehlt nicht mehr", JSON.stringify(geteilterStand()), JSON.stringify({ dateien: 6, bytes: 25 }))

  // F1: das Verzeichnis. Eine neue Summe ohne Groesse loescht die alte, denn
  // die gehoerte zu einer anderen Datei.
  const groesse = (u) => typeof f.groesseVon === "function" ? f.groesseVon(u) : "groesseVon fehlt"
  const F1 = adresse("beneos_bm_0211", "t1122-verzeichnis.webp")
  f.merkePruefsummen([[F1, "8c".repeat(32), 4]])
  gleich("T-1122 F1: das Verzeichnis nennt die Groesse zur Summe", groesse(F1), 4)
  f.merkePruefsummen([[F1, "9d".repeat(32)]])
  gleich("T-1122 F1: neue Summe ohne Groesse, die alte Groesse ist weg", groesse(F1), 0)

  // F2 aus dem Kalt-Review (W3): gleiche Summe, die Groesse kommt nach und bleibt.
  const F2 = adresse("beneos_bm_0211", "t1122-nachtrag.webp")
  const F2S = "f2".repeat(32)
  f.merkePruefsummen([[F2, F2S]])
  f.merkePruefsummen([[F2, F2S, 5]])
  gleich("T-1122 F2: gleiche Summe mit Groesse traegt die Groesse nach", groesse(F2), 5)
  f.merkePruefsummen([[F2, F2S]])
  gleich("T-1122 F2: gleiche Summe ohne Groesse behaelt sie", groesse(F2), 5)

  // M1: das Manifest meldet die Groesse mit (stream-install.mjs, Paarzeile).
  const { loadStreamManifest } = await import("./stream-install.mjs")
  const MKEY = "map_assets/t1122-manifest.webp"
  const soll = assetUrl("beneos_bm_0211", "4k", "stream-manifest.json")
  netz((a) => a.split("?")[0] === soll
    ? json(200, { schema: "beneos-stream-manifest/4", release: "beneos_bm_0211", variant: "4k",
        entries: [{ key: MKEY, role: "edge", bytes: 7, sha256: "ae".repeat(32), pin: false }] })
    : undefined)
  await versuche(() => loadStreamManifest("beneos_bm_0211", "4k"))
  gleich("T-1122 M1: loadStreamManifest meldet die Bytes des Eintrags", groesse(assetUrl("beneos_bm_0211", "4k", MKEY)), 7)

  netz((a) => a.startsWith(`${BASIS}/offline/`) ? json(200, { ok: true }) : undefined)
  ablage.clear()
  await game.settings.set("beneos-module", "beneos-stream-offline-shared", {})
  await game.settings.set("beneos-module", "beneos-stream-offline-held", {})
}

abschnitt("Groesse der Sitzung und Zusammenlegen gleicher Kennungen (stre-T-1124)")
{
  // schreibGeteilt laeuft wie in stre-T-1122 ueber das Loesen einer Karte ohne
  // geteilten Eintrag (0228); die Eintraege 0225 bis 0227 werden neu geschrieben.
  const f = await import("./stream-fetch.mjs")
  const kennung = (rel, name) => `${rel}|4k|map_assets/${name}`
  const adresse = (rel, name) => `${BASIS}/a/${SCHLUESSEL}/${rel}/4k/map_assets/${name}`
  const alteAdresse = (rel, name) => `${BASIS}/a/k-alt-0010/${rel}/4k/map_assets/${name}`
  netz((a) => a.startsWith(`${BASIS}/offline/`) ? json(200, { ok: true }) : undefined)

  // S1 und S2: die Sitzung kennt nur die Summe (Manifest ohne bytes). Die
  // Sicherung aus stre-T-1122 laesst die Bytes stehen, wenn keine Aenderung
  // belegt ist: Eintrag ohne Summe (S1) und gleiche Summe (S2).
  const S1 = "a1".repeat(32), S2 = "b2".repeat(32)
  f.merkePruefsummen([
    [adresse("beneos_bm_0225", "t1124-eins.webp"), S1],
    [adresse("beneos_bm_0226", "t1124-zwei.webp"), S2],
  ])
  await game.settings.set("beneos-module", "beneos-stream-offline-held", {
    "beneos_bm_0228|4k|k1": { release: "beneos_bm_0228", variant: "4k", karte: "k1", name: "t1124",
      urls: [`${BASIS}/a/${SCHLUESSEL}/beneos_bm_0228/4k/k1.webp`], bytes: 10 },
  })
  // B1 bis B3: je ein Alteintrag in Adressform (Streamschluessel seiner Zeit)
  // VOR dem Eintrag derselben Datei unter der Kennung. Beide bilden dieselbe
  // Kennung; ohne Zusammenlegen gewinnt der spaetere.
  await game.settings.set("beneos-module", "beneos-stream-offline-shared", {
    [kennung("beneos_bm_0225", "t1124-eins.webp")]: { bytes: 10, karten: ["beneos_bm_0225|4k|k1"] },
    [kennung("beneos_bm_0226", "t1124-zwei.webp")]: { bytes: 10, karten: ["beneos_bm_0226|4k|k1"], sha: S2 },
    [alteAdresse("beneos_bm_0227", "t1124-b1.webp")]: { bytes: 7, karten: ["beneos_bm_0227|4k|kc"] },
    [kennung("beneos_bm_0227", "t1124-b1.webp")]: { bytes: 5, karten: ["beneos_bm_0227|4k|ka"] },
    [alteAdresse("beneos_bm_0227", "t1124-b2.webp")]: { bytes: 5, karten: ["beneos_bm_0227|4k|kc"], fehlt: true },
    [kennung("beneos_bm_0227", "t1124-b2.webp")]: { bytes: 5, karten: ["beneos_bm_0227|4k|ka"] },
    [alteAdresse("beneos_bm_0227", "t1124-b3.webp")]: { bytes: 5, karten: ["beneos_bm_0227|4k|kc"], fehlt: true },
    [kennung("beneos_bm_0227", "t1124-b3.webp")]: { bytes: 5, karten: ["beneos_bm_0227|4k|ka"], fehlt: true },
    // B4 bis B6 aus dem Kalt-Review (W1 bis W3): der spaetere Eintrag gilt fuer
    // Vermerk und Summe, die Bytes gehoeren bei zwei Summen zu der, die bleibt.
    [alteAdresse("beneos_bm_0227", "t1124-b4.webp")]: { bytes: 5, karten: ["beneos_bm_0227|4k|kc"] },
    [kennung("beneos_bm_0227", "t1124-b4.webp")]: { bytes: 5, karten: ["beneos_bm_0227|4k|ka"], fehlt: true },
    [alteAdresse("beneos_bm_0227", "t1124-b5.webp")]: { bytes: 10, karten: ["beneos_bm_0227|4k|kc"], sha: "c5".repeat(32) },
    [kennung("beneos_bm_0227", "t1124-b5.webp")]: { bytes: 4, karten: ["beneos_bm_0227|4k|ka"], sha: "d5".repeat(32) },
    [alteAdresse("beneos_bm_0227", "t1124-b6.webp")]: { bytes: 5, karten: ["beneos_bm_0227|4k|kc"], sha: "e6".repeat(32) },
    [kennung("beneos_bm_0227", "t1124-b6.webp")]: { bytes: 5, karten: ["beneos_bm_0227|4k|ka"] },
  })
  await versuche(() => karteLoesen("beneos_bm_0228", "4k", "k1"))
  const v = game.settings.get("beneos-module", "beneos-stream-offline-shared") || {}
  const e = (rel, name) => JSON.stringify({ sha: v[kennung(rel, name)]?.sha, bytes: v[kennung(rel, name)]?.bytes })

  gleich("T-1124 S1: Eintrag ohne Summe, Sitzung ohne Groesse, die Bytes bleiben",
    e("beneos_bm_0225", "t1124-eins.webp"), JSON.stringify({ sha: S1, bytes: 10 }))
  gleich("T-1124 S2: gleiche Summe, Sitzung ohne Groesse, die Bytes bleiben",
    e("beneos_bm_0226", "t1124-zwei.webp"), JSON.stringify({ sha: S2, bytes: 10 }))
  const b1 = v[kennung("beneos_bm_0227", "t1124-b1.webp")]
  gleich("T-1124 B1: gleiche Kennung, die Karten beider Eintraege bleiben",
    JSON.stringify([...(b1?.karten || [])].sort()), JSON.stringify(["beneos_bm_0227|4k|ka", "beneos_bm_0227|4k|kc"]))
  gleich("T-1124 B1: gleiche Kennung, die groessere Groesse bleibt", b1?.bytes, 7)
  gleich("T-1124 B2: fehlt nur im Alteintrag, der Vermerk faellt",
    v[kennung("beneos_bm_0227", "t1124-b2.webp")]?.fehlt === true, false)
  gleich("T-1124 B3: fehlt in beiden, der Vermerk bleibt",
    v[kennung("beneos_bm_0227", "t1124-b3.webp")]?.fehlt === true, true)
  gleich("T-1124 B4: fehlt nur im spaeteren Eintrag, der Vermerk bleibt",
    v[kennung("beneos_bm_0227", "t1124-b4.webp")]?.fehlt === true, true)
  gleich("T-1124 B5: zwei verschiedene Summen, die Bytes gehoeren zur bleibenden",
    e("beneos_bm_0227", "t1124-b5.webp"), JSON.stringify({ sha: "d5".repeat(32), bytes: 4 }))
  gleich("T-1124 B6: der spaetere Eintrag ohne Summe, die fruehere bleibt",
    e("beneos_bm_0227", "t1124-b6.webp"), JSON.stringify({ sha: "e6".repeat(32), bytes: 5 }))

  ablage.clear()
  await game.settings.set("beneos-module", "beneos-stream-offline-shared", {})
  await game.settings.set("beneos-module", "beneos-stream-offline-held", {})
}

abschnitt("Fenster und Weltstart melden dieselbe Lage gleich")
{
  // Kalt-Review stre-T-146, Befunde 1, 2 und 6: der Baustein war geprueft,
  // seine Verdrahtung in beiden Wegen nicht.
  const { BeneosOfflineWindow } = await import("./stream-offline-window.mjs")
  const { pruefeVorrat, heilbarkeit, meldeFehlendenVorrat } = await import("./stream-offline.mjs")
  const { noteResult } = await import("./stream-online.mjs")
  foundry.applications.api.DialogV2 = { confirm: async () => true }
  foundry.utils.escapeHTML ??= (s) => String(s)
  torSagtZu()
  const adresse = (k) => `${BASIS}/a/${SCHLUESSEL}/beneos_bm_0001/4k/${k}.webp`
  const halte = (...ks) => game.settings.set("beneos-module", "beneos-stream-offline-held",
    Object.fromEntries(ks.map((k) => [`beneos_bm_0001|4k|${k}`, { ...KARTE, karte: k, name: k, urls: [adresse(k)], bytes: 10 }])))
  const marke = (t) => String(t).replace(/^BENEOS\.Stream\.Offline\./, "")
    .replace(/^Beneos: some offline maps are missing, but there is no connection.*/, "BlockedOffline")
    .replace(/^Beneos: some offline maps are missing and your offline storage is full.*/, "BlockedQuota")
    .replace(/^(Beneos: fetching \d+ map\(s\)|Fetching your offline maps)\.\.\.$/, "Fetching")
  const lauf = async (weg) => {
    ablage.clear(); meldungen.length = 0; nimmAbrufe()
    if (weg === "fenster") await versuche(() => BeneosOfflineWindow._onRepair.call({ render: () => null }))
    else await versuche(async () => { const stand = await pruefeVorrat(); return meldeFehlendenVorrat({ stand, heilbar: await heilbarkeit(stand) }) })
    const dateien = nimmAbrufe().filter((a) => a.adresse.startsWith(`${BASIS}/a/`)).length
    return `${meldungen.map((m) => `${m.art} ${marke(m.text)}`).join(" | ")} / ${dateien} geholt`
  }
  const beide = async (titel, erwartet) => {
    gleich(`Fenster, ${titel}`, await lauf("fenster"), erwartet)
    gleich(`Weltstart, ${titel}`, await lauf("weltstart"), erwartet)
  }

  await halte("k1", "k2")
  noteResult(false, "probe")
  await beide("keine Verbindung: Grund statt Zahl", "warn BlockedOffline / 0 geholt")

  noteResult(true, "probe")
  await beide("alles holbar: RestoredAll", "info Fetching | info RestoredAll / 2 geholt")

  const vorher = Object.getOwnPropertyDescriptor(globalThis, "navigator")
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { storage: { estimate: async () => ({ quota: 15, usage: 0 }) } } })
  await beide("Kontingent reicht fuer 1 von 2: RestoredQuota", "info Fetching | warn RestoredQuota / 1 geholt")

  // stre-T-878: das Heilen rechnet mit `kontingent()`, nicht mit der vollen
  // Browserquota. Zwei Werte: eine kleine Quota, bei der der Anteil 0,7 die
  // engere Grenze zieht, aendert das Ergebnis (20 Bytes: bis dahin 20 frei,
  // beide Karten; jetzt 14, eine). Eine grosse, bei der die sieben Gigabyte
  // enger sind, aendert es gegenueber dem alten Stand nicht.
  const { kontingentVergessenFuerPruefsatz } = await import("./stream-offline.mjs")
  kontingentVergessenFuerPruefsatz?.()
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { storage: { estimate: async () => ({ quota: 20, usage: 0 }) } } })
  await beide("Browserquota 20, Anteil 0,7 enger: RestoredQuota", "info Fetching | warn RestoredQuota / 1 geholt")
  kontingentVergessenFuerPruefsatz?.()
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { storage: { estimate: async () => ({ quota: 100 * 1024 * 1024 * 1024, usage: 0 }) } } })
  await beide("Browserquota 100 GiB, 7 GB enger: wie bisher RestoredAll", "info Fetching | info RestoredAll / 2 geholt")
  kontingentVergessenFuerPruefsatz?.()
  if (vorher) Object.defineProperty(globalThis, "navigator", vorher)
  else delete globalThis.navigator
  await game.settings.set("beneos-module", "beneos-stream-offline-held", {})
}

/**
 * Das Kontingent ist fuer jeden Kunden gleich, seit dem Betreiberentscheid
 * vom 05.12.2026 (stre-T-876): sieben Gigabyte, sofort, ohne Staffel nach
 * Mitgliedsmonaten. Ein Wert der Cloud darf daran nichts aendern, weder nach
 * unten noch ueber den Deckel. Zwei Werte, die das Ergebnis frueher veraendert
 * haetten (keiner, 3 GB), und einer ueber dem Deckel.
 */
abschnitt("Kontingent: sieben Gigabyte fuer jeden Kunden")
{
  const { kontingent, kontingentVergessenFuerPruefsatz } = await import("./stream-offline.mjs")
  // Ohne Messung des Browserspeichers (stre-T-878): ein frueherer Abschnitt hat
  // eine Attrappe mit 15 Bytes gemessen, die gilt hier nicht.
  kontingentVergessenFuerPruefsatz?.()
  const GIB = 1024 * 1024 * 1024
  const hatte = Object.prototype.hasOwnProperty.call(globalThis, "BeneosStream")
  const vorher = globalThis.BeneosStream
  const mit = (wert) => {
    globalThis.BeneosStream = wert === undefined ? {} : { _offlineBytes: wert }
    return kontingent() / GIB
  }
  try {
    gleich("Kontingent ohne Wert der Cloud: 7 GB", mit(undefined), 7)
    gleich("Kontingent mit Cloudwert 3 GB: trotzdem 7 GB", mit(3 * GIB), 7)
    gleich("Kontingent mit Cloudwert 9 GB: gedeckelt bei 7 GB", mit(9 * GIB), 7)
  } finally {
    if (hatte) globalThis.BeneosStream = vorher
    else delete globalThis.BeneosStream
  }
}

/**
 * stre-T-878, Betreiberentscheid 05.12.2026: das Kontingent ist der kleinere
 * Wert aus sieben Gigabyte und 0,7 x tatsaechlichem Browserspeicher. Leiste,
 * Zusage-Pruefung und Meldung QuotaExceeded nennen denselben Wert.
 *
 * Zwei Werte: 10 GiB Browserspeicher geben 7, 6 GiB geben 4,2. Ohne API und
 * bei einem Wurf vor jeder Messung 7. Ein Wurf nach einer Messung laesst den
 * gemessenen Wert stehen.
 */
abschnitt("Kontingent: kleinerer Wert aus 7 GB und 0,7 x Browserspeicher (stre-T-878)")
{
  const mod = await import("./stream-offline.mjs")
  const { kontingent, kontingentMessen, kontingentVergessenFuerPruefsatz, vorratsanzeige, vorratsstand } = mod
  const GIB = 1024 * 1024 * 1024
  const vorherNav = Object.getOwnPropertyDescriptor(globalThis, "navigator")
  const browser = (schaetzung) => Object.defineProperty(globalThis, "navigator", {
    configurable: true, value: { storage: { estimate: schaetzung } } })
  const ohneNavigator = () => {
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: undefined })
  }
  const gib = (n) => Math.round((n / GIB) * 100) / 100
  const messen = async (quota) => {
    kontingentVergessenFuerPruefsatz?.()
    browser(async () => ({ quota, usage: 0 }))
    return gib(await versuche(() => kontingentMessen?.() ?? kontingent()))
  }
  try {
    gleich("Browser 10 GiB: Kontingent 7 GB", await messen(10 * GIB), 7)
    gleich("Browser 12 GiB: gedeckelt bei 7 GB", await messen(12 * GIB), 7)
    gleich("Browser 6 GiB: Kontingent 4,2 GB", await messen(6 * GIB), 4.2)
    gleich("Browser 6 GiB: kontingent() danach synchron 4,2", gib(kontingent()), 4.2)

    kontingentVergessenFuerPruefsatz?.()
    ohneNavigator()
    await versuche(() => kontingentMessen?.())
    gleich("ohne navigator: 7 GB", gib(kontingent()), 7)

    kontingentVergessenFuerPruefsatz?.()
    browser(async () => { throw new Error("estimate kaputt") })
    await versuche(() => kontingentMessen?.())
    gleich("estimate wirft vor jeder Messung: 7 GB", gib(kontingent()), 7)

    await messen(6 * GIB)
    browser(async () => { throw new Error("estimate kaputt") })
    await versuche(() => kontingentMessen?.())
    gleich("estimate wirft nach einer Messung mit 6 GiB: bleibt 4,2", gib(kontingent()), 4.2)

    // Gleichlauf bei 6 GiB: die Leiste, die Zusage und die Meldung.
    await messen(6 * GIB)
    gleich("Leiste bei 6 GiB nennt 4.2 GB", vorratsanzeige(0, kontingent()).kurzText, "0 / 4.2 GB")

    netz((adresse) => adresse === ZUSAGE
      ? json(409, { ok: false, reason: "quota", used: 0, quota: 7 * GIB, needs: 5 * GIB, free: 7 * GIB })
      : undefined)
    nimmAbrufe()
    const eng = await versuche(() => karteZusagen(auftrag({ bytes: 5 * GIB })))
    gleich("Browser bindet, Karte zu gross: grund kontingent", eng?.grund, "kontingent")
    gleich("Browser bindet: das Tor wird nicht gefragt", torAbrufe().length, 0)
    gleich("Browser bindet: Zusage nennt die Grenze der Leiste (4,2)", gib(eng?.grenze), 4.2)
    gleich("Browser bindet: frei = Grenze minus Vorrat",
      eng?.frei, Math.max(0, kontingent() - vorratsstand().bytes))

    nimmAbrufe()
    const tor = await versuche(() => karteZusagen(auftrag({ bytes: 10 })))
    gleich("Tor sagt 409 mit 7 GB, Browser 6 GiB: Grenze 4,2", gib(tor?.grenze), 4.2)
    gleich("Tor sagt 409 mit 7 GB frei, Browser 6 GiB: frei nicht ueber der Leiste",
      tor?.frei, Math.max(0, kontingent() - vorratsstand().bytes))

    // Gegenwert: bindet der Browser nicht, entscheidet weiter das Tor, auch
    // wenn die eigene Schaetzung ueber sieben liegt (geteilte Bytes zaehlt
    // nur das Tor richtig).
    await messen(10 * GIB)
    nimmAbrufe()
    const weit = await versuche(() => karteZusagen(auftrag({ bytes: 8 * GIB })))
    gleich("Browser 10 GiB, Karte 8 GB: das Tor wird gefragt", torAbrufe().length, 1)
    gleich("Browser 10 GiB: Grenze aus dem Tor bleibt 7", gib(weit?.grenze), 7)

    // Die Meldung im Kontextmenue (stream-scene-ui:396) liest `frei` aus
    // `szenenzustand`, das Vorschaufenster aus `szenenVorschau`. Beide muessen
    // vorher messen, sonst nennen sie bis zur ersten Zusage sieben.
    const { readFileSync } = await import("node:fs")
    const quelle = readFileSync(new URL("./stream-offline.mjs", import.meta.url), "utf8")
    const rumpf = (name) => {
      const a = quelle.indexOf(`export async function ${name}(`)
      return a < 0 ? "" : quelle.slice(a, quelle.indexOf("\n}\n", a))
    }
    gleich("szenenzustand misst vor dem Lesen", /await kontingentMessen\(\)/.test(rumpf("szenenzustand")), true)
    gleich("szenenVorschau misst vor dem Lesen", /await kontingentMessen\(\)/.test(rumpf("szenenVorschau")), true)
    gleich("karteZusagen misst vor dem Lesen", /await kontingentMessen\(\)/.test(rumpf("karteZusagen")), true)
  } finally {
    kontingentVergessenFuerPruefsatz?.()
    if (vorherNav) Object.defineProperty(globalThis, "navigator", vorherNav)
    else delete globalThis.navigator
  }
}

/**
 * stre-T-1121: was eine Zusage an geteilten Dateien kostet, zaehlt je gueltiger
 * Pruefsumme einmal, wie `geteilterStand` (stre-T-1120) und das Tor. Was unter
 * derselben Summe schon liegt, kostet nichts. Gelesen wird `braucht` im Weg mit
 * bindendem Browser (stre-T-878), dort nennt die Ablehnung die Schaetzung.
 * Releases 0229 bis 0231 und Namen je Probe eigen. Die Summen e4 bis e6 stehen
 * auch weiter oben im Satz; das ist unschaedlich, weil jede Probe den Vorrat
 * neu setzt und die Namen hier eigen sind.
 */
abschnitt("Zusage: geteilte Dateien kosten je Pruefsumme einmal (stre-T-1121)")
{
  const f = await import("./stream-fetch.mjs")
  const { kontingentMessen, kontingentVergessenFuerPruefsatz } = await import("./stream-offline.mjs")
  const GIB = 1024 * 1024 * 1024
  const KARTE_BYTES = 5 * GIB
  const vorherNav = Object.getOwnPropertyDescriptor(globalThis, "navigator")
  const adr = (rel, name) => `${BASIS}/a/${SCHLUESSEL}/${rel}/4k/map_assets/${name}`
  const ken = (rel, name) => `${rel}|4k|map_assets/${name}`
  const KARTEN = ["beneos_bm_0229|4k|k9"]
  const vorrat = (e) => game.settings.set("beneos-module", "beneos-stream-offline-shared", e)
  // Die geteilten Kosten der Zusage: `braucht` ohne die Kartenbytes.
  const kostet = async (geteilt) => {
    const r = await versuche(() => karteZusagen(auftrag({ bytes: KARTE_BYTES, geteilt })))
    return r?.grund === "kontingent" ? r.braucht - KARTE_BYTES : JSON.stringify(r)
  }
  try {
    kontingentVergessenFuerPruefsatz?.()
    Object.defineProperty(globalThis, "navigator", { configurable: true,
      value: { storage: { estimate: async () => ({ quota: 6 * GIB, usage: 0 }) } } })
    await kontingentMessen()
    await game.settings.set("beneos-module", "beneos-stream-offline-held", {})

    const A1 = "e1".repeat(32)
    f.merkePruefsummen([[adr("beneos_bm_0229", "t1121-a.webp"), A1], [adr("beneos_bm_0229", "t1121-b.webp"), A1]])
    await vorrat({})
    gleich("T-1121 N1: zwei Namen gleicher Pruefsumme in einer Zusage kosten einmal",
      await kostet([{ url: adr("beneos_bm_0229", "t1121-a.webp"), bytes: 5 }, { url: adr("beneos_bm_0229", "t1121-b.webp"), bytes: 5 }]), 5)

    // Ein Name, den `routenName` abweist, bekommt nie einen geteilten Schluessel.
    // Die Summe kommt dann allein aus der Sitzung.
    const A8 = "e8".repeat(32)
    f.merkePruefsummen([[adr("beneos_bm_0229", "t1121+p.webp"), A8], [adr("beneos_bm_0229", "t1121+q.webp"), A8]])
    await vorrat({})
    gleich("T-1121 N5: zwei Namen ohne geteilten Schluessel, gleiche Pruefsumme der Sitzung, kosten einmal",
      await kostet([{ url: adr("beneos_bm_0229", "t1121+p.webp"), bytes: 5 }, { url: adr("beneos_bm_0229", "t1121+q.webp"), bytes: 5 }]), 5)

    const A2 = "e2".repeat(32)
    f.merkePruefsummen([[adr("beneos_bm_0229", "t1121-c.webp"), A2], [adr("beneos_bm_0229", "t1121-d.webp"), A2]])
    await vorrat({ [ken("beneos_bm_0229", "t1121-c.webp")]: { bytes: 5, karten: KARTEN, sha: A2 } })
    gleich("T-1121 N2: gleiche Pruefsumme unter anderem Namen schon gehalten, kostet nichts",
      await kostet([{ url: adr("beneos_bm_0229", "t1121-d.webp"), bytes: 5 }]), 0)

    // Das gehaltene Release hat kein geladenes Manifest, seine Summe steht nur im Eintrag.
    const A3 = "e3".repeat(32)
    f.merkePruefsummen([[adr("beneos_bm_0230", "t1121-e.webp"), A3]])
    await vorrat({ [ken("beneos_bm_0231", "t1121-e.webp")]: { bytes: 5, karten: KARTEN, sha: A3 } })
    gleich("T-1121 N4: gleiche Pruefsumme in einem anderen Release gehalten, kostet nichts",
      await kostet([{ url: adr("beneos_bm_0230", "t1121-e.webp"), bytes: 5 }]), 0)

    const A4 = "e4".repeat(32)
    f.merkePruefsummen([[adr("beneos_bm_0230", "t1121-f.webp"), A4], [adr("beneos_bm_0230", "t1121-g.webp"), A4]])
    await vorrat({ [ken("beneos_bm_0230", "t1121-f.webp")]: { bytes: 5, karten: KARTEN, sha: A4, fehlt: true } })
    gleich("T-1121 N3: gleiche Pruefsumme nur mit Fehlvermerk gehalten, kostet ihre Bytes",
      await kostet([{ url: adr("beneos_bm_0230", "t1121-g.webp"), bytes: 5 }]), 5)

    f.merkePruefsummen([[adr("beneos_bm_0230", "t1121-h.webp"), "e5".repeat(32)], [adr("beneos_bm_0230", "t1121-i.webp"), "e6".repeat(32)]])
    await vorrat({})
    gleich("T-1121 G1 Gegenwert: zwei Namen mit zwei Pruefsummen kosten zweimal",
      await kostet([{ url: adr("beneos_bm_0230", "t1121-h.webp"), bytes: 5 }, { url: adr("beneos_bm_0230", "t1121-i.webp"), bytes: 5 }]), 10)

    gleich("T-1121 G2 Gegenwert: zwei Namen ohne Pruefsumme kosten zweimal",
      await kostet([{ url: adr("beneos_bm_0230", "t1121-j.webp"), bytes: 5 }, { url: adr("beneos_bm_0230", "t1121-k.webp"), bytes: 5 }]), 10)

    // Je Summe der groessere Wert, eine 0 heisst "unbekannt" (stre-T-1117 F1).
    const A9 = "e9".repeat(32)
    f.merkePruefsummen([[adr("beneos_bm_0229", "t1121-r.webp"), A9], [adr("beneos_bm_0229", "t1121-s.webp"), A9]])
    await vorrat({})
    gleich("T-1121 N6: zwei Namen gleicher Pruefsumme, der erste ohne Groesse, kosten die Bytes des zweiten",
      await kostet([{ url: adr("beneos_bm_0229", "t1121-r.webp"), bytes: 0 }, { url: adr("beneos_bm_0229", "t1121-s.webp"), bytes: 70 }]), 70)

    const AA = "ea".repeat(32)
    f.merkePruefsummen([[adr("beneos_bm_0230", "t1121-t.webp"), AA], [adr("beneos_bm_0230", "t1121-u.webp"), AA]])
    await vorrat({ [ken("beneos_bm_0230", "t1121-t.webp")]: { bytes: 0, karten: KARTEN, sha: AA } })
    gleich("T-1121 N7: gleiche Pruefsumme gehalten ohne Groesse, die neue Adresse kostet ihre Bytes",
      await kostet([{ url: adr("beneos_bm_0230", "t1121-u.webp"), bytes: 70 }]), 70)

    // Zwei gehaltene Namen derselben Summe: der groessere Wert gilt, auch wenn
    // der Eintrag ohne Groesse spaeter steht.
    const AB = "eb".repeat(32)
    f.merkePruefsummen([[adr("beneos_bm_0231", "t1121-v.webp"), AB], [adr("beneos_bm_0231", "t1121-w.webp"), AB], [adr("beneos_bm_0231", "t1121-x.webp"), AB]])
    await vorrat({
      [ken("beneos_bm_0231", "t1121-v.webp")]: { bytes: 70, karten: KARTEN, sha: AB },
      [ken("beneos_bm_0231", "t1121-w.webp")]: { bytes: 0, karten: KARTEN, sha: AB },
    })
    gleich("T-1121 N8: gleiche Pruefsumme zweimal gehalten, einmal ohne Groesse, die neue Adresse kostet nichts",
      await kostet([{ url: adr("beneos_bm_0231", "t1121-x.webp"), bytes: 70 }]), 0)

    // Kreaturen halten nichts frei, sie zaehlen nicht aufs Kontingent (stre-T-844).
    const A7 = "e7".repeat(32)
    f.merkePruefsummen([[adr("beneos_bm_0230", "t1121-m.webp"), A7]])
    await vorrat({ [`${BASIS}/c/${SCHLUESSEL}/beneos_ct_t1121/t1121-1-token.webp`]: { bytes: 5, karten: KARTEN, sha: A7 } })
    gleich("T-1121 G4 Gegenwert: gleiche Pruefsumme nur als Kreatur gehalten, kostet ihre Bytes",
      await kostet([{ url: adr("beneos_bm_0230", "t1121-m.webp"), bytes: 5 }]), 5)
  } finally {
    kontingentVergessenFuerPruefsatz?.()
    if (vorherNav) Object.defineProperty(globalThis, "navigator", vorherNav)
    else delete globalThis.navigator
    await vorrat({})
  }
}

/**
 * stre-T-056 Teil D, Betreiberentscheid 17.12.2026 "Sperren mit Hinweis": in
 * einer Download-Welt liest der Abruf nicht aus dem Speicher, eine Zusage
 * buchte also Kontingent fuer Dateien, die offline nie gelesen werden. Die
 * Sperre steht VOR dem Tor. Zwei Werte: derselbe Auftrag in der Stream-Welt
 * fragt das Tor und gelingt.
 */
const MODUS = "beneos-stream-install-mode"
abschnitt("Download-Welt: keine Offline-Zusage, das Tor wird nicht gefragt (stre-T-056 Teil D)")
{
  torSagtZu()
  ablage.clear()
  await game.settings.set("beneos-module", "beneos-stream-offline-held", {})
  await game.settings.set("beneos-module", MODUS, "download")
  nimmAbrufe()
  const r = await versuche(() => karteZusagen(auftrag()))
  const alle = nimmAbrufe()
  const tor = alle.filter((a) => a.adresse.startsWith(`${BASIS}/offline/`)).length
  const dateien = alle.filter((a) => a.adresse.startsWith(`${BASIS}/a/`)).length
  gleich("Download-Welt: das Tor wird nicht gefragt", tor, 0)
  gleich("Download-Welt: grund download-welt", r?.grund, "download-welt")
  gleich("Download-Welt: kein Eintrag, nichts geholt, nichts gehalten",
    JSON.stringify([eintraege(), dateien, ablage.size]), "[0,0,0]")

  await game.settings.set("beneos-module", MODUS, "stream")
  nimmAbrufe()
  const zu = await versuche(() => karteZusagen(auftrag()))
  gleich("Gegenwert Stream-Welt: das Tor wird gefragt und die Zusage gelingt",
    JSON.stringify([torAbrufe().length, zu?.ok]), "[1,true]")
  await versuche(() => karteLoesen(KARTE.release, KARTE.variant, KARTE.karte))
  await game.settings.set("beneos-module", "beneos-stream-offline-held", {})
  ablage.clear()
}

/**
 * Bestand in einer Download-Welt (Betreiberentscheid "Stehen lassen"): eine
 * schon bestehende Zusage bleibt, aber der Weltstart heilt nicht und fragt
 * nicht "Fetch now". Gegenwert Stream-Welt: dieselbe Lage meldet die fehlende
 * Karte.
 */
abschnitt("Weltstart in der Download-Welt: Zusage bleibt, kein Heilen (stre-T-056 Teil D)")
{
  const { beimWeltstart } = await import("./stream-offline.mjs")
  torSagtZu()
  ablage.clear()
  const bestand = { "beneos_bm_0001|4k|k1": { ...KARTE, name: "Probe", urls: [`${BASIS}/a/${SCHLUESSEL}/beneos_bm_0001/4k/k1.webp`], bytes: 10 } }
  await game.settings.set("beneos-module", "beneos-stream-offline-held", bestand)
  await game.settings.set("beneos-module", "beneos-stream-offline-shared", {})
  await game.settings.set("beneos-module", MODUS, "download")
  nimmAbrufe()
  const r = await versuche(() => beimWeltstart({ berechtigt: false }))
  const abrufe = nimmAbrufe().filter((a) => a.adresse.startsWith(`${BASIS}/offline/`) || a.adresse.startsWith(`${BASIS}/a/`)).length
  gleich("Weltstart in der Download-Welt: uebersprungen download-welt", r?.uebersprungen, "download-welt")
  gleich("Weltstart in der Download-Welt: kein Abruf, die Zusage bleibt",
    JSON.stringify([abrufe, eintraege(), "stand" in (r || {})]), "[0,1,false]")

  await game.settings.set("beneos-module", MODUS, "stream")
  const s = await versuche(() => beimWeltstart({ berechtigt: false }))
  gleich("Gegenwert Stream-Welt: der Weltstart meldet die fehlende Karte",
    JSON.stringify([s?.uebersprungen ?? null, s?.stand?.fehlend?.length ?? s?.wurf]), "[null,1]")
  await game.settings.set("beneos-module", "beneos-stream-offline-held", {})
  ablage.clear()
}

abschnitt("MO-163: Speichern scheitert")
{
  // MO-107 #1. Kann die Welt ihr Offline-Verzeichnis nicht speichern, ist die
  // Karte nicht zugesagt: kein ok, die Zusage geht ans Tor zurueck, die
  // Kartendateien werden freigegeben, und eine neue geteilte Datei der Karte
  // fuehrt sie nicht mehr als Besitzerin. Die Gegenwerte stehen in den Proben
  // ihres Falls (eigene Probennamen meldete die Bank als unbewacht).
  const { offlineGehalten } = await import("./stream-fetch.mjs")
  const DATEI = `${BASIS}/a/${SCHLUESSEL}/beneos_bm_0001/4k/k1.webp`
  const NEU = `${BASIS}/a/${SCHLUESSEL}/beneos_bm_0001/4k/map_assets/neu.webp`
  const FREMD = `${BASIS}/a/${SCHLUESSEL}/beneos_bm_0001/4k/map_assets/fremd.webp`
  const MEINE = "beneos_bm_0001|4k|k1"
  const ANDERE = "beneos_bm_0001|4k|k9"
  const leeren = async (geteilt = {}) => {
    ablage.clear()
    await game.settings.set("beneos-module", "beneos-stream-offline-held", {})
    await game.settings.set("beneos-module", "beneos-stream-offline-shared", geteilt)
  }
  const fremdVorher = () => ({ "beneos_bm_0001|4k|map_assets/fremd.webp": { bytes: 5, karten: [ANDERE] } })
  const mitGeteilt = () => auftrag({ geteilt: [{ url: NEU, bytes: 5 }, { url: FREMD, bytes: 5 }] })
  const altSet = game.settings.set
  const sperre = (name) => {
    game.settings.set = async function (modul, n, wert) {
      if (n === name) throw new Error("EACCES: Welteinstellung nicht schreibbar")
      return altSet.call(this, modul, n, wert)
    }
  }
  try {
    // Erfolgsfall mit derselben Karte, als Gegenwert fuer (a), (c) und (a2).
    torSagtZu()
    await leeren(fremdVorher())
    const gut = await versuche(() => karteZusagen(mitGeteilt()))
    const gutEintraege = eintraege()
    const gutGehalten = await offlineGehalten([DATEI])
    const gutGeteilt = game.settings.get("beneos-module", "beneos-stream-offline-shared") || {}

    await leeren(fremdVorher())
    sperre("beneos-stream-offline-held")
    nimmAbrufe()
    const r = await versuche(() => karteZusagen(mitGeteilt()))
    const tor = torAbrufe().map((a) => `${String(a.optionen?.method || "GET").toUpperCase()} ${a.adresse === ZUSAGE ? "/" : a.adresse === `${ZUSAGE}/release` ? "/release" : a.adresse}`)
    game.settings.set = altSet
    const nachGeteilt = game.settings.get("beneos-module", "beneos-stream-offline-shared") || {}

    gleich("(a) Speichern scheitert: kein ok, grund nicht-gespeichert (ohne Wurf: ok und ein Eintrag)",
      JSON.stringify([r?.ok, r?.grund, gut?.ok, gutEintraege]), JSON.stringify([false, "nicht-gespeichert", true, 1]))
    gleich("(b) Speichern scheitert: die Zusage geht ans Tor zurueck", JSON.stringify(tor), JSON.stringify(["POST /", "POST /release"]))
    gleich("(c) Speichern scheitert: die Kartendatei ist nicht mehr gehalten (ohne Wurf: gehalten)",
      JSON.stringify([await offlineGehalten([DATEI]), gutGehalten]), JSON.stringify([false, true]))
    const fuehrtMich = Object.values(nachGeteilt).some((e) => (e?.karten || []).includes(MEINE))
    gleich("(a2) Speichern scheitert: keine geteilte Datei fuehrt die Karte, die fremde behaelt ihre Besitzerin (ohne Wurf: beide fuehren sie)",
      JSON.stringify([fuehrtMich, nachGeteilt["beneos_bm_0001|4k|map_assets/fremd.webp"]?.karten,
        gutGeteilt["beneos_bm_0001|4k|map_assets/neu.webp"]?.karten, gutGeteilt["beneos_bm_0001|4k|map_assets/fremd.webp"]?.karten]),
      JSON.stringify([false, [ANDERE], [MEINE], [ANDERE, MEINE]]))
  } finally {
    game.settings.set = altSet
    await leeren()
  }
}

abschnitt("MO-163: der Ordnerdialog nennt den Grund")
{
  // Plan-Review B7, (k). Der Block `if (bericht.abbruch)` aus
  // stream-scene-ui.mjs woertlich geschnitten; den ganzen Ordnerdialog faehrt
  // dieser Satz nicht (DialogV2, Vorschau). `formatiere` gibt den Schluessel
  // zurueck. Der Gegenwert mit anderem Grund steht in derselben Probe.
  const { readFileSync } = await import("node:fs")
  const U = readFileSync(new URL("./stream-scene-ui.mjs", import.meta.url), "utf8")
  const von = U.indexOf("  if (bericht.abbruch) {")
  const bis = U.indexOf('\n  ui.notifications?.info(formatiere("BENEOS.Stream.Offline.FolderDone"', von)
  const block = von >= 0 && bis > von ? U.slice(von, bis) : ""
  const fahreOrdner = (abbruch) => {
    const raus = []
    const ui = { notifications: { warn: (m) => raus.push(m), info: (m) => raus.push(m), error: (m) => raus.push(m) } }
    new Function("ui", "formatiere", "menge", "bericht", block)(ui, (k) => k, (b) => `${b} B`, { abbruch, geholt: 2, gesamt: 5, bytes: 10 })
    return raus
  }
  gleich("(k) Ordner bricht ab, weil das Speichern scheiterte: KeepFailedNotSaved vor FolderPartial (anderer Grund: nur FolderPartial)",
    JSON.stringify([fahreOrdner({ name: "Keller", ok: false, grund: "nicht-gespeichert" }), fahreOrdner({ name: "Keller", ok: false, grund: "unvollstaendig" })]),
    JSON.stringify([["BENEOS.Stream.Offline.KeepFailedNotSaved", "BENEOS.Stream.Offline.FolderPartial"], ["BENEOS.Stream.Offline.FolderPartial"]]))
}

abschnitt("MO-164: Speichern scheitert beim Loesen")
{
  // Kann die Welt ihr Offline-Verzeichnis nicht speichern, bleibt alles, wie
  // es war: die Karte bleibt zugesagt, ihre Dateien gehalten, und das Tor
  // wird nicht gefragt. Erst speichern, dann freigeben. Dasselbe gilt fuer
  // das Loesen eines ganzen Release, fuer den Verfall und fuer den
  // Gemeinschaftsvorrat. Die Gegenwerte ohne Wurf stehen in der Probe ihres
  // roten Falls.
  const { offlineGehalten } = await import("./stream-fetch.mjs")
  const { releaseLoesen, vorratVerfallen } = await import("./stream-offline.mjs")
  const R = "beneos_bm_0001"
  const datei = (k) => `${BASIS}/a/${SCHLUESSEL}/${R}/4k/${k}.webp`
  const GETEILT = `${BASIS}/a/${SCHLUESSEL}/${R}/4k/map_assets/nur-k1.webp`
  const karte = (k, extra = {}) => ({ release: R, variant: "4k", karte: k, name: k, urls: [datei(k)], bytes: 10, geteilt: [], ...extra })
  const torAlles = () => netz((adresse) => {
    if (adresse.startsWith(`${BASIS}/offline/`)) return json(200, { ok: true })
    if (adresse.startsWith(`${BASIS}/a/`)) return new Response("bild", { status: 200 })
    return undefined
  })
  const freigaben = () => nimmAbrufe().filter((a) => a.adresse.startsWith(`${BASIS}/offline/`) && a.adresse.endsWith("/release")).length
  const gehalten = (u) => offlineGehalten([u])
  const altSet = game.settings.set
  const sperre = (name) => {
    game.settings.set = async function (modul, n, wert) {
      if (n === name) throw new Error("EACCES: Welteinstellung nicht schreibbar")
      return altSet.call(this, modul, n, wert)
    }
  }
  const frisch = async (...karten) => {
    game.settings.set = altSet
    ablage.clear()
    await game.settings.set("beneos-module", "beneos-stream-offline-held", {})
    await game.settings.set("beneos-module", "beneos-stream-offline-shared", {})
    torAlles()
    for (const k of karten) await karteZusagen(k)
    nimmAbrufe()
  }
  try {
    // (a), (b): eine Karte loesen.
    await frisch(karte("k1"))
    const gut = await versuche(() => karteLoesen(R, "4k", "k1"))
    const gutFrei = freigaben()
    const gutGehalten = await gehalten(datei("k1"))
    await frisch(karte("k1"))
    sperre("beneos-stream-offline-held")
    const r = await versuche(() => karteLoesen(R, "4k", "k1"))
    const rFrei = freigaben()
    game.settings.set = altSet
    gleich("(a) Loesen, Speichern scheitert: kein ok, grund nicht-gespeichert (ohne Wurf: ok)",
      JSON.stringify([r?.ok, r?.grund, gut?.ok]), JSON.stringify([false, "nicht-gespeichert", true]))
    gleich("(b) Loesen, Speichern scheitert: die Datei bleibt gehalten, das Tor wird nicht gefragt (ohne Wurf: frei, eine Freigabe)",
      JSON.stringify([await gehalten(datei("k1")), rFrei, gutGehalten, gutFrei]), JSON.stringify([true, 0, false, 1]))

    // (d): ein ganzes Release mit zwei Karten loesen.
    await frisch(karte("k1"), karte("k2"))
    const gutR = await versuche(() => releaseLoesen(R, "4k"))
    await frisch(karte("k1"), karte("k2"))
    sperre("beneos-stream-offline-held")
    const rR = await versuche(() => releaseLoesen(R, "4k"))
    const rRFrei = freigaben()
    game.settings.set = altSet
    gleich("(d) Release loesen, Speichern scheitert: kein ok, beide Karten gehalten, kein Torruf (ohne Wurf: zwei geloest)",
      JSON.stringify([rR?.ok, rR?.grund, await gehalten(datei("k1")), await gehalten(datei("k2")), rRFrei, gutR?.geloest]),
      JSON.stringify([false, "nicht-gespeichert", true, true, 0, 2]))

    // (e): der Verfall mit einer gemieteten (k1) und einer gekauften Karte (k2).
    const gekauft = async () => {
      const held = structuredClone(game.settings.get("beneos-module", "beneos-stream-offline-held") || {})
      held[`${R}|4k|k2`].permanent = true
      await game.settings.set("beneos-module", "beneos-stream-offline-held", held)
    }
    await frisch(karte("k1"), karte("k2"))
    await gekauft()
    const gutV = await versuche(() => vorratVerfallen())
    await frisch(karte("k1"), karte("k2"))
    await gekauft()
    sperre("beneos-stream-offline-held")
    const v = await versuche(() => vorratVerfallen())
    game.settings.set = altSet
    gleich("(e) Verfall, Speichern scheitert: nichts gefallen, grund nicht-gespeichert, die gemietete Karte gehalten (ohne Wurf: eine gefallen, eine behalten)",
      JSON.stringify([v?.gefallen, v?.grund, await gehalten(datei("k1")), gutV?.gefallen, gutV?.behalten]),
      JSON.stringify([0, "nicht-gespeichert", true, 1, 1]))

    // (e2): alle Karten gekauft, es faellt nichts, das Speichern scheitert.
    const allesGekauft = async () => {
      const held = structuredClone(game.settings.get("beneos-module", "beneos-stream-offline-held") || {})
      for (const id of Object.keys(held)) held[id].permanent = true
      await game.settings.set("beneos-module", "beneos-stream-offline-held", held)
    }
    await frisch(karte("k1"), karte("k2"))
    await allesGekauft()
    sperre("beneos-stream-offline-held")
    const vg = await versuche(() => vorratVerfallen())
    game.settings.set = altSet
    gleich("(e2) Verfall, alles gekauft, Speichern scheitert: kein grund nicht-gespeichert, beide behalten",
      JSON.stringify([vg?.gefallen, vg?.grund ?? null, vg?.behalten]),
      JSON.stringify([0, null, 2]))

    // (f): der Gemeinschaftsvorrat laesst sich nicht speichern, das Verzeichnis schon.
    const mitSymbol = () => karte("k1", { geteilt: [{ url: GETEILT, bytes: 5 }] })
    await frisch(mitSymbol())
    await versuche(() => karteLoesen(R, "4k", "k1"))
    const gutSymbol = await gehalten(GETEILT)
    await frisch(mitSymbol())
    const vorher = await gehalten(GETEILT)
    sperre("beneos-stream-offline-shared")
    await versuche(() => karteLoesen(R, "4k", "k1"))
    game.settings.set = altSet
    gleich("(f) Gemeinschaftsvorrat nicht speicherbar: die geteilte Datei bleibt gehalten (vorher gehalten, ohne Wurf frei)",
      JSON.stringify([await gehalten(GETEILT), vorher, gutSymbol]), JSON.stringify([true, true, false]))
  } finally {
    game.settings.set = altSet
    ablage.clear()
    await game.settings.set("beneos-module", "beneos-stream-offline-held", {})
    await game.settings.set("beneos-module", "beneos-stream-offline-shared", {})
  }
}

abschnitt("MO-164: Ordnerdialog, Offline-Fenster und Zaehler nennen das gescheiterte Speichern")
{
  // Die drei Aufrufer von `karteLoesen` woertlich geschnitten, wie (k) oben:
  // der Block nach `szenenLoesen` im Ordnerdialog, `_onRelease` des
  // Offline-Fensters und `szenenLoesen` selbst. Ihre freien Namen sind
  // Attrappen; `formatiere` und `game.i18n.format` geben den Schluessel
  // zurueck. Der Gegenwert ohne gescheitertes Speichern steht je in der
  // Probe des roten Falls.
  const { readFileSync } = await import("node:fs")
  const lies = (datei) => readFileSync(new URL(`./${datei}`, import.meta.url), "utf8")
  const melder = () => {
    const raus = []
    return { raus, ui: { notifications: { warn: (m) => raus.push(m), info: (m) => raus.push(m), error: (m) => raus.push(m) }, scenes: null, nav: null } }
  }

  // (i) Ordnerdialog.
  const U = lies("stream-scene-ui.mjs")
  const KOPF_I = "  const b = await szenenLoesen(szenen)\n"
  const startI = U.indexOf(KOPF_I) + KOPF_I.length
  const blockI = U.indexOf(KOPF_I) >= 0 ? U.slice(startI, U.indexOf("\n}\n", startI)) : ""
  const fahreOrdner = (b) => {
    const { raus, ui } = melder()
    new Function("ui", "formatiere", "b", blockI)(ui, (k) => k, b)
    return raus
  }
  gleich("(i) Ordner loesen, eine Karte nicht gespeichert: ReleaseFolderNotSaved nach ReleaseFolderDone (alle geloest: nur ReleaseFolderDone)",
    JSON.stringify([fahreOrdner({ gesamt: 2, geloest: 1, nichtGespeichert: 1 }), fahreOrdner({ gesamt: 2, geloest: 2, nichtGespeichert: 0 })]),
    JSON.stringify([["BENEOS.Stream.Offline.ReleaseFolderDone", "BENEOS.Stream.Offline.ReleaseFolderNotSaved"], ["BENEOS.Stream.Offline.ReleaseFolderDone"]]))
  gleich("(i2) Ordner loesen, alle nicht gespeichert: nur ReleaseFolderNotSaved, keine Erfolgsmeldung mit 0",
    JSON.stringify(fahreOrdner({ gesamt: 2, geloest: 0, nichtGespeichert: 2 })),
    JSON.stringify(["BENEOS.Stream.Offline.ReleaseFolderNotSaved"]))

  // (n) Deinstallierer: der try-Block um releaseLoesen woertlich geschnitten,
  // `this` als Attrappe mit fail statt der privaten Methode.
  const DI = readFileSync(new URL("../cloud-v2/beneos-native-uninstaller.mjs", import.meta.url), "utf8")
  const KOPF_N = "    try {\n      const geloest = await releaseLoesen(this.releaseDir, this.variant)\n"
  const startN = DI.indexOf(KOPF_N)
  const endeN = startN >= 0 ? DI.indexOf("catch (err) { this.#fail(\"releaseLoesen\", err) }", startN) : -1
  const blockN = endeN >= 0 ? DI.slice(startN, DI.indexOf("\n", endeN)) : ""
  const fahreDeinstall = async (ergebnis) => {
    const fehler = []
    const self = { label: "R", releaseDir: "r", variant: "4k", fail: (schritt) => fehler.push(schritt) }
    const koerper = blockN.replaceAll("this.#fail(", "self.fail(").replaceAll("this.", "self.")
    await new Function("releaseLoesen", "self", "console", `return (async () => {\n${koerper}\n})()`)(
      async () => ergebnis, self, { log() {}, warn() {} })
    return fehler
  }
  gleich("(n) Deinstallieren, Speichern scheitert: releaseLoesen steht in den Fehlern (geloest: keine Fehler)",
    JSON.stringify([blockN.length > 0, await fahreDeinstall({ ok: false, grund: "nicht-gespeichert", geloest: 0, bytes: 0, beimTor: 0 }),
      await fahreDeinstall({ ok: true, geloest: 1, bytes: 1048576, beimTor: 1 })]),
    JSON.stringify([true, ["releaseLoesen"], []]))

  // (j) Offline-Fenster.
  const W = lies("stream-offline-window.mjs")
  const KOPF_J = "  static async _onRelease(event, target) {"
  const startJ = W.indexOf(KOPF_J)
  const blockJ = startJ >= 0 ? W.slice(startJ, W.indexOf("\n  }\n", startJ) + 4).replace(KOPF_J, "async function _onRelease(event, target) {") : ""
  const fahreFenster = async (ergebnis) => {
    const { raus, ui } = melder()
    const gezogen = []
    // `schreibrechtOderMelden` mit Recht: die Wache aus MO-209 prueft
    // stream-offline-kreatur.test.mjs, hier geht es um den Weg danach.
    const fn = new Function("karteLoesen", "ziehKarteNach", "ui", "alleKarten", "game", "schreibrechtOderMelden", `${blockJ}\nreturn _onRelease`)(
      async () => ergebnis, async (k) => { gezogen.push(k.karte) }, ui,
      () => [{ release: "r", variant: "4K", karte: "k1", name: "Keller" }],
      { i18n: { format: (k, d) => `${k}:${d?.name}`, localize: (k) => k } }, () => true)
    await fn.call({ render: () => "render" }, {}, { dataset: { release: "r", variant: "4k", karte: "k1" } })
    return { raus, gezogen }
  }
  gleich("(j) Offline-Fenster, Speichern scheitert: ReleaseFailedNotSaved mit dem Kartennamen, nichts nachgezogen (geloest: nachgezogen, keine Warnung)",
    JSON.stringify([await fahreFenster({ ok: false, grund: "nicht-gespeichert" }), await fahreFenster({ ok: true })]),
    JSON.stringify([{ raus: ["BENEOS.Stream.Offline.ReleaseFailedNotSaved:Keller"], gezogen: [] }, { raus: [], gezogen: ["k1"] }]))

  // (m) Der Zaehler in `szenenLoesen`.
  const Q = lies("stream-offline.mjs")
  const KOPF_M = "export async function szenenLoesen(szenen) {"
  const startM = Q.indexOf(KOPF_M)
  const blockM = startM >= 0 ? Q.slice(startM, Q.indexOf("\n}\n", startM) + 2).replace(/^export /, "") : ""
  const fahreSzenen = async (antworten) => {
    const gezogen = []
    const fn = new Function("szenenVorschau", "karteLoesen", "ziehKarteNach", "ui", `${blockM}\nreturn szenenLoesen`)(
      async () => ({ karten: [{ release: "r", variant: "4k", karte: "k1", zugesagt: true }, { release: "r", variant: "4k", karte: "k2", zugesagt: true }] }),
      async (r, v, k) => antworten[k], async (k) => { gezogen.push(k.karte) }, { scenes: null, nav: null })
    return { r: await fn([]), gezogen }
  }
  gleich("(m) szenenLoesen zaehlt nichtGespeichert und zieht nur die geloeste nach (beide geloest: null, beide nachgezogen)",
    JSON.stringify([await fahreSzenen({ k1: { ok: true }, k2: { ok: false, grund: "nicht-gespeichert" } }), await fahreSzenen({ k1: { ok: true }, k2: { ok: true } })]),
    JSON.stringify([{ r: { gesamt: 2, geloest: 1, nichtGespeichert: 1 }, gezogen: ["k1"] }, { r: { gesamt: 2, geloest: 2, nichtGespeichert: 0 }, gezogen: ["k1", "k2"] }]))
}

abschnitt("MO-194: Gemeinschaftsvorrat nicht speicherbar beim Zusagen")
{
  // Laesst sich der Gemeinschaftsvorrat nicht speichern, ist die Karte nicht
  // zugesagt, wie bei MO-163 fuer das Verzeichnis: kein ok, die Zusage geht ans
  // Tor zurueck, die Kartendatei wird freigegeben. Die Konstanten sind im
  // MO-163-Block lokal und stehen hier neu. "Welt" ist der Wert des letzten
  // gelungenen Schreibens, "Sitzung" der Wert von `game.settings.get`; die
  // Attrappe gibt ihn wie Foundry v13 per Referenz zurueck.
  const { offlineGehalten, vorratsSchluessel } = await import("./stream-fetch.mjs")
  const { verwaisteLoesen } = await import("./stream-offline.mjs")
  const GETEILT = "beneos-stream-offline-shared", HELD = "beneos-stream-offline-held"
  // Was dieser Browser vom Vorrat gehalten hat (stre-T-1081, `merkeGehalten`).
  const SEEN = "beneos-stream-offline-seen"
  const gesehen = () => {
    try { return Object.keys(game.settings.get("beneos-module", SEEN) || {}).sort() } catch (_) { return [] }
  }
  const DATEI = `${BASIS}/a/${SCHLUESSEL}/beneos_bm_0001/4k/k1.webp`
  const NEU = `${BASIS}/a/${SCHLUESSEL}/beneos_bm_0001/4k/map_assets/neu.webp`
  const FREMD = `${BASIS}/a/${SCHLUESSEL}/beneos_bm_0001/4k/map_assets/fremd.webp`
  const K_NEU = "beneos_bm_0001|4k|map_assets/neu.webp", K_FREMD = "beneos_bm_0001|4k|map_assets/fremd.webp"
  const MEINE = "beneos_bm_0001|4k|k1"
  const ANDERE = "beneos_bm_0001|4k|k9"
  const fremdVorher = () => ({ [K_FREMD]: { bytes: 5, karten: [ANDERE] } })
  const mitGeteilt = () => auftrag({ geteilt: [{ url: NEU, bytes: 5 }, { url: FREMD, bytes: 5 }] })
  const altSet = game.settings.set
  const welt = {}
  let schreibZaehler = 0
  // `sperre` wirft fuer die genannten Einstellungen; `abSchreiben` erst ab dem
  // n-ten Schreiben des Vorrats (fuer (f)). Gelungenes Schreiben landet in `welt`.
  const sperre = (namen, abSchreiben = 1) => {
    schreibZaehler = 0
    game.settings.set = async function (modul, n, wert) {
      if (n === GETEILT) schreibZaehler++
      const gesperrt = namen.includes(n) && (n !== GETEILT || schreibZaehler >= abSchreiben)
      if (gesperrt) throw new Error("EACCES: Welteinstellung nicht schreibbar")
      welt[n] = JSON.parse(JSON.stringify(wert ?? null))
      return altSet.call(this, modul, n, wert)
    }
  }
  const offen = () => sperre([])
  const leeren = async ({ geteilt = {}, held = {} } = {}) => {
    game.settings.set = altSet
    ablage.clear()
    await game.settings.set("beneos-module", HELD, held)
    await game.settings.set("beneos-module", GETEILT, geteilt)
    await game.settings.set("beneos-module", SEEN, {})
    welt[HELD] = JSON.parse(JSON.stringify(held))
    welt[GETEILT] = JSON.parse(JSON.stringify(geteilt))
  }
  const fremdGehalten = () => ablage.set(vorratsSchluessel(FREMD), new Response("fremd", { status: 200, headers: { "x-beneos-keep": "1", "content-length": "5" } }))
  const sitzung = () => game.settings.get("beneos-module", GETEILT) || {}
  const torWege = () => torAbrufe().map((a) => `${String(a.optionen?.method || "GET").toUpperCase()} ${a.adresse === ZUSAGE ? "/" : a.adresse === `${ZUSAGE}/release` ? "/release" : a.adresse}`)
  const mitKonsole = async (fn) => {
    const zeilen = []
    const altWarn = console.warn
    console.warn = (...a) => zeilen.push(a.map(String).join(" "))
    try { return { wert: await fn(), zeilen } } finally { console.warn = altWarn }
  }
  const ZURUECK = "Zusage zurueckgenommen, Gemeinschaftsvorrat nicht speicherbar"
  // Jede Karte im Verzeichnis fuehrt jede ihrer geteilten Dateien im Vorrat, und
  // jede davon traegt den Dauerstempel. Mit der Zahl der Karten, denn ueber ein
  // leeres Verzeichnis ist die Aussage leer wahr (Kalt-Review MO-194).
  const invariante = async (geteiltUrls) => {
    const held = game.settings.get("beneos-module", HELD) || {}
    const vorrat = sitzung()
    const ids = Object.keys(held)
    for (const id of ids) {
      for (const u of geteiltUrls) {
        const k = u === NEU ? K_NEU : K_FREMD
        if (!(vorrat[k]?.karten || []).includes(id)) return [ids.length, false]
        if (!(await offlineGehalten([u]))) return [ids.length, false]
      }
    }
    return [ids.length, true]
  }
  try {
    // Gegenwert: ohne Sperre.
    torSagtZu()
    await leeren({ geteilt: fremdVorher() })
    fremdGehalten()
    offen()
    nimmAbrufe()
    const gut = await versuche(() => karteZusagen(mitGeteilt()))
    const gutTor = torWege()
    const gesehenGut = gesehen()
    game.settings.set = altSet
    gleich("MO-194 Gegenwert: ohne Sperre ok, ein Eintrag, NEU und FREMD fuehren die Karte, DATEI gehalten, nur POST /",
      JSON.stringify([gut?.ok, eintraege(), sitzung()[K_NEU]?.karten, sitzung()[K_FREMD]?.karten, await offlineGehalten([DATEI]), gutTor]),
      JSON.stringify([true, 1, [MEINE], [ANDERE, MEINE], true, ["POST /"]]))
    // Die Invariante auch dort, wo eine Karte zugesagt ist: Gegenstueck zu (e).
    await versuche(() => verwaisteLoesen())
    const invGut = await invariante([NEU, FREMD])

    // (a) bis (e): Vorrat gesperrt, Verzeichnis schreibbar.
    await leeren({ geteilt: fremdVorher() })
    fremdGehalten()
    sperre([GETEILT])
    nimmAbrufe()
    const r = await mitKonsole(() => versuche(() => karteZusagen(mitGeteilt())))
    const tor = torWege()
    const gesehenGesperrt = gesehen()
    const sitzungFremd = sitzung()[K_FREMD]?.karten
    const fuehrtMich = Object.values(welt[GETEILT] || {}).some((e) => (e?.karten || []).includes(MEINE))
    gleich("MO-194 (a) Vorrat nicht speicherbar: kein ok, grund nicht-gespeichert, kein Eintrag, keine Zeile 'Zusage zurueckgenommen'",
      JSON.stringify([r.wert?.ok, r.wert?.grund, eintraege(), r.zeilen.some((z) => z.includes(ZURUECK))]),
      JSON.stringify([false, "nicht-gespeichert", 0, false]))
    gleich("MO-194 (b) Vorrat nicht speicherbar: die Zusage geht ans Tor zurueck", JSON.stringify(tor), JSON.stringify(["POST /", "POST /release"]))
    gleich("MO-194 (c) Vorrat nicht speicherbar: die Kartendatei ist nicht gehalten", await offlineGehalten([DATEI]), false)
    // Merge mit stre-T-1081: `merkeGehalten` steht im Erfolgszweig nach der
    // Pruefung. Gespeichert merkt sich der Browser das Geholte (NEU) und das
    // schon Liegende (FREMD), gesperrt nichts, und die Zusage ist zurueckgenommen.
    gleich("MO-194 (l) merkeGehalten nur bei gespeichertem Vorrat: ohne Sperre NEU und FREMD im Vermerk, gesperrt kein Vermerk und zurueckgenommen",
      JSON.stringify([gesehenGut, gesehenGesperrt, r.wert?.grund]), JSON.stringify([[K_FREMD, K_NEU].sort(), [], "nicht-gespeichert"]))
    gleich("MO-194 (d) Vorrat nicht speicherbar: in der Welt fuehrt FREMD nur ANDERE, kein Eintrag fuehrt MEINE",
      JSON.stringify([welt[GETEILT]?.[K_FREMD]?.karten, fuehrtMich]), JSON.stringify([[ANDERE], false]))
    gleich("MO-194 (d2) Vorrat nicht speicherbar: auch die Sitzung fuehrt FREMD nur fuer ANDERE", JSON.stringify(sitzungFremd), JSON.stringify([ANDERE]))
    offen()
    await versuche(() => verwaisteLoesen())
    game.settings.set = altSet
    gleich("MO-194 (e) Invariante nach dem Weltstart-Abgleich: jede zugesagte Karte fuehrt ihre geteilten Dateien im Vorrat, gehalten (gesperrt: keine Karte, ohne Sperre: eine)",
      JSON.stringify([await invariante([NEU, FREMD]), invGut]), JSON.stringify([[0, true], [1, true]]))

    // (d2) zweiter Teil: das Loesen der anderen Karte gibt FREMD frei, weil die
    // zurueckgenommene Zusage keinen Vermerk hinterlassen hat.
    const ANDERE_KARTE = { release: "beneos_bm_0001", variant: "4k", karte: "k9", name: "k9",
      dateien: ["k9.webp"], bytes: 10, permanent: false, seit: 1 }
    await leeren({ geteilt: fremdVorher(), held: { [ANDERE]: ANDERE_KARTE } })
    fremdGehalten()
    sperre([GETEILT])
    await versuche(() => karteZusagen(mitGeteilt()))
    offen()
    netz((adresse) => adresse.startsWith(`${BASIS}/offline/`) ? json(200, { ok: true }) : undefined)
    await versuche(() => karteLoesen("beneos_bm_0001", "4k", "k9"))
    game.settings.set = altSet
    gleich("MO-194 (d2) Loesen der anderen Karte gibt FREMD frei, kein Rest der zurueckgenommenen Zusage haelt sie",
      await offlineGehalten([FREMD]), false)

    // (f): Verzeichnis gesperrt, Vorrat ab dem zweiten Schreiben. Das Schreiben
    // in `karteZusagen` gelingt, das in `geteiltAustragen` scheitert.
    torSagtZu()
    await leeren({ geteilt: fremdVorher() })
    fremdGehalten()
    sperre([HELD, GETEILT], 2)
    nimmAbrufe()
    const f = await mitKonsole(() => versuche(() => karteZusagen(mitGeteilt())))
    const fTor = torWege()
    game.settings.set = altSet
    gleich("MO-194 (f) Verzeichnis und zweites Vorratsschreiben scheitern: kein ok, /release, DATEI frei, NEU gehalten, Warnzeile 'Besitzvermerke dieser Karte bleiben'",
      JSON.stringify([f.wert?.ok, fTor, await offlineGehalten([DATEI]), await offlineGehalten([NEU]), f.zeilen.some((z) => z.includes("Besitzvermerke dieser Karte bleiben"))]),
      JSON.stringify([false, ["POST /", "POST /release"], false, true, true]))

    // (h): `geteiltAustragen` ueber `karteLoesen`, Vorrat gesperrt. Die Sitzung
    // bleibt beim Weltstand, statt den Vermerk schon vor dem Speichern zu streichen.
    await leeren({ geteilt: { [K_FREMD]: { bytes: 5, karten: [ANDERE, MEINE] } },
      held: { [MEINE]: { ...KARTE, name: "Probe", dateien: ["k1.webp"], bytes: 10, permanent: false, seit: 1 } } })
    fremdGehalten()
    sperre([GETEILT])
    netz((adresse) => adresse.startsWith(`${BASIS}/offline/`) ? json(200, { ok: true }) : undefined)
    await versuche(() => karteLoesen("beneos_bm_0001", "4k", "k1"))
    game.settings.set = altSet
    gleich("MO-194 (h) Austragen bei gesperrtem Vorrat: die Sitzung fuehrt FREMD weiter fuer ANDERE und MEINE, FREMD gehalten",
      JSON.stringify([sitzung()[K_FREMD]?.karten, await offlineGehalten([FREMD])]), JSON.stringify([[ANDERE, MEINE], true]))
  } finally {
    game.settings.set = altSet
    ablage.clear()
    await game.settings.set("beneos-module", HELD, {})
    await game.settings.set("beneos-module", GETEILT, {})
    await game.settings.set("beneos-module", SEEN, {})
  }
}

abschnitt("MO-202: gehalteneBytes ohne content-length")
{
  // Fehlt der Kopf content-length oder steht dort 0, zaehlt gehalteneBytes den
  // abgelegten Koerper (stream-fetch.mjs, Kommentar ueber `gehalteneBytes`).
  // Die Attrappe in offline-kreatur legt jede Datei MIT dem Kopf ab, dieser
  // Zweig hatte darum keine Probe. Der Koerper ist ein ASCII-Text, also gleich
  // viele Bytes wie Zeichen.
  const { gehalteneBytes, vorratsSchluessel } = await import("./stream-fetch.mjs")
  const ort = (n) => `${BASIS}/a/${SCHLUESSEL}/beneos_bm_0001/4k/map_assets/${n}`
  const B1 = ort("b1.webp"), B2 = ort("b2.webp"), B3 = ort("b3.webp"), B4 = ort("b4.webp")
  const lege = (url, koerper, kopf) => ablage.set(vorratsSchluessel(url), new Response(koerper, { status: 200, headers: kopf }))
  speicherFaellt(0)
  ablage.clear()
  try {
    lege(B1, "x".repeat(77), { "x-beneos-keep": "1" })
    lege(B2, "x".repeat(77), { "x-beneos-keep": "1", "content-length": "0" })
    lege(B3, "x".repeat(5), { "x-beneos-keep": "1", "content-length": "80" })
    lege(B4, "x".repeat(77), {})
    // Vorbedingung: der Treffer von B1 traegt wirklich keinen content-length.
    // Setzte die Laufzeit ihn selbst, fuehre B1 sonst still den Kopfzweig.
    const b1Kopf = (await (await caches.open()).match(vorratsSchluessel(B1)))?.headers.get("content-length") ?? null
    gleich("MO-202 B1 gehalten ohne content-length: gehalteneBytes zaehlt den Koerper, 77",
      JSON.stringify([b1Kopf, await gehalteneBytes(B1)]), JSON.stringify([null, 77]))
    const b2Kopf = (await (await caches.open()).match(vorratsSchluessel(B2)))?.headers.get("content-length") ?? null
    gleich("MO-202 B2 gehalten mit content-length 0: gehalteneBytes zaehlt den Koerper, 77",
      JSON.stringify([b2Kopf, await gehalteneBytes(B2)]), JSON.stringify(["0", 77]))
    gleich("MO-202 B3 Gegenwert: mit content-length 80 gilt der Kopf, der Koerper wird nicht gezaehlt, 80",
      await gehalteneBytes(B3), 80)
    gleich("MO-202 B4 Gegenwert: ohne Dauerstempel null, auch ohne content-length",
      await gehalteneBytes(B4), null)
  } finally {
    ablage.clear()
  }
}

abschnitt("stre-T-1263: gekaufte Karten beim Weltstart nachpruefen")
{
  const { beimWeltstart, vorratVerfallen, kaeufeNachpruefen } = await import("./stream-offline.mjs")
  const { offlineGehalten, vorratsSchluessel } = await import("./stream-fetch.mjs")
  const { readFileSync } = await import("node:fs")
  const HELD = "beneos-stream-offline-held"
  const R = KARTE.release, ID = `${R}|4k|k1`
  const STAND = `${BASIS}/offline/${SCHLUESSEL}`
  const DATEI = `${BASIS}/a/${SCHLUESSEL}/${R}/4k/k1.webp`
  const TAG = 24 * 60 * 60 * 1000
  const gekauft = (karte, extra = {}) => ({ release: R, variant: "4k", karte, name: karte,
    urls: [`${BASIS}/a/${SCHLUESSEL}/${R}/4k/${karte}.webp`], bytes: 10, permanent: true, seit: 1, ...extra })
  const held = () => game.settings.get("beneos-module", HELD) || {}
  const altUsers = game.users, altCan = game.user.can
  const ichAllein = () => ({ activeGM: game.user, filter: () => [game.user], get: () => game.user })
  const lege = async (eintraege) => {
    ablage.clear()
    await game.settings.set("beneos-module", HELD, Object.fromEntries(eintraege.map((e) => [`${R}|4k|${e.karte}`, e])))
    // Wie eine heute zugesagte Karte: diese Welt haelt die Datei, ohne Altbestandsmarke.
    // Mit Marke bliebe der Dauerstempel 30 Tage (stre-T-1123), auch beim Loesen von Hand.
    await game.settings.set("beneos-module", "beneos-stream-offline-holders",
      { [vorratsSchluessel(DATEI)]: { [String(game.world?.id || "")]: Date.now() } })
    ablage.set(vorratsSchluessel(DATEI), new Response("bild", { status: 200, headers: { "x-beneos-keep": "1", "content-length": "4" } }))
    nimmAbrufe()
  }
  /** Das Tor: `zusage` auf jeden POST einer Karte, `stand` auf die Gegenfrage. */
  // Die GET-Antwort in der Form des Tors: ohne `ok` (handleOfflineState).
  const tor = (zusage, stand = () => json(200, { used: 0, quota: 1, free: 1, maps: [], returns: {} })) => netz((adresse) => {
    if (adresse === STAND) return stand()
    if (adresse.endsWith("/release")) return json(200, { ok: true })
    if (adresse.startsWith(`${STAND}/`)) return zusage()
    return undefined
  })
  const wege = () => torAbrufe().map((a) => `${String(a.optionen?.method || "GET").toUpperCase()} ${a.adresse.slice(STAND.length)}`)
  const KW = `/${R}/4k/k1`
  const verweigert = () => json(403, { error: "not-entitled", detail: "no right to this release" })
  const gemietet = () => json(200, { ok: true, permanent: false })
  const start = () => versuche(() => beimWeltstart({ berechtigt: true }))
  try {
    game.users = ichAllein()

    // P1
    await lege([gekauft("k1")])
    tor(gemietet)
    await start()
    const p1 = [held()[ID]?.permanent, held()[ID]?.kaufGeprueft > 0]
    const gefallen = (await versuche(() => vorratVerfallen()))?.gefallen
    gleich("T-1263 P1 nicht mehr gekauft: Merkmal weg, Stempel gesetzt, der Verfall laesst die Karte fallen",
      JSON.stringify([...p1, gefallen]), JSON.stringify([false, true, 1]))

    // P2
    await lege([gekauft("k1")])
    tor(verweigert)
    await start()
    const p2Wege = wege()
    gleich("T-1263 P2 nicht mehr berechtigt, Schluessel gilt: Karte geloest, Datei frei, /release",
      JSON.stringify([Boolean(held()[ID]), await offlineGehalten([DATEI]), p2Wege.slice(0, 3)]),
      JSON.stringify([false, false, [`POST ${KW}`, "GET ", `POST ${KW}/release`]]))

    // P2b
    await lege([gekauft("k1")])
    tor(verweigert, () => json(403, { error: "not-entitled", detail: "unknown key" }))
    await versuche(() => kaeufeNachpruefen())
    gleich("T-1263 P2b Schluessel unbekannt: nichts geaendert, kein /release",
      JSON.stringify([held()[ID]?.permanent, held()[ID]?.kaufGeprueft ?? null, wege()]),
      JSON.stringify([true, null, [`POST ${KW}`, "GET "]]))

    // claim-refused ist auch 403, aber keine Aussage ueber den Kauf.
    await lege([gekauft("k1")])
    tor(() => json(403, { error: "claim-refused" }))
    await versuche(() => kaeufeNachpruefen())
    gleich("T-1263 P2c 403 claim-refused: nichts geaendert, keine Gegenfrage",
      JSON.stringify([held()[ID]?.permanent, held()[ID]?.kaufGeprueft ?? null, wege()]), JSON.stringify([true, null, [`POST ${KW}`]]))

    // P3
    await lege([gekauft("k1")])
    tor(() => json(200, { ok: true, permanent: true }))
    await start()
    gleich("T-1263 P3 weiter gekauft: nur der Stempel, kein Loesen",
      JSON.stringify([held()[ID]?.permanent, held()[ID]?.kaufGeprueft > 0, await offlineGehalten([DATEI]), wege()]),
      JSON.stringify([true, true, true, [`POST ${KW}`]]))

    // P4
    await lege([gekauft("k1")])
    netz((adresse) => adresse.startsWith(STAND) ? { wirf: "Failed to fetch" } : undefined)
    nimmAbrufe()
    await versuche(() => kaeufeNachpruefen())
    gleich("T-1263 P4 kein Netz: nichts geaendert, auch der Stempel nicht",
      JSON.stringify([held()[ID]?.permanent, held()[ID]?.kaufGeprueft ?? null, held()[ID]?.kaufVersuch > 0, wege()]),
      JSON.stringify([true, null, true, [`POST ${KW}`]]))

    // P5: fuenf schon einmal gepruefte stehen VORN im Verzeichnis, sie kommen zuletzt.
    const alt = Date.now() - 8 * TAG
    const nr = (i) => `m${String(i).padStart(2, "0")}`
    await lege(Array.from({ length: 25 }, (_, i) => gekauft(nr(i), i < 5 ? { kaufGeprueft: alt } : {})))
    tor(() => json(200, { ok: true, permanent: true }))
    await versuche(() => kaeufeNachpruefen())
    const erste = wege()
    await versuche(() => kaeufeNachpruefen())
    const zweite = wege()
    await versuche(() => kaeufeNachpruefen())
    gleich("T-1263 P5 Deckel 20, aelteste zuerst, der zweite Start nimmt die uebrigen 5, der dritte keine",
      JSON.stringify([erste.length, erste.some((w) => /m0[0-4]$/.test(w)), zweite.length, zweite.every((w) => /m0[0-4]$/.test(w)), wege().length]),
      JSON.stringify([20, false, 5, true, 0]))

    // P6
    await lege([gekauft("k1")])
    tor(() => json(409, { ok: false, reason: "quota", used: 1, quota: 1, needs: 1, free: 0 }))
    await versuche(() => kaeufeNachpruefen())
    gleich("T-1263 P6 Kontingent voll: Merkmal weg, Karte bleibt",
      JSON.stringify([held()[ID]?.permanent, await offlineGehalten([DATEI]), wege()]),
      JSON.stringify([false, true, [`POST ${KW}`]]))

    // P8: ohne Schreibrecht.
    await lege([gekauft("k1")])
    tor(gemietet)
    game.user.can = () => false
    const vorher8 = JSON.stringify(held())
    const altSet = game.settings.set
    let geschrieben = 0
    game.settings.set = async function (...a) { geschrieben++; return altSet.apply(this, a) }
    meldungen.length = 0
    const p8 = await versuche(() => kaeufeNachpruefen())
    game.settings.set = altSet
    gleich("T-1263 P8 ohne Schreibrecht: kein Abruf, nichts geschrieben, keine Meldung",
      JSON.stringify([p8?.uebersprungen, wege(), JSON.stringify(held()) === vorher8, geschrieben, meldungen.length]),
      JSON.stringify(["kein-schreibrecht", [], true, 0, 0]))

    // P8b
    game.user.can = altCan
    await versuche(() => kaeufeNachpruefen())
    gleich("T-1263 P8b Gegenwert mit Schreibrecht: das Tor wird gefragt, Merkmal weg",
      JSON.stringify([held()[ID]?.permanent, wege()]), JSON.stringify([false, [`POST ${KW}`]]))

    // P9
    await lege([gekauft("k1")])
    tor(gemietet)
    const andere = { id: "andere", isGM: true, can: () => true, active: true }
    game.users = { activeGM: andere, filter: () => [game.user, andere], get: () => andere }
    const p9 = await versuche(() => kaeufeNachpruefen())
    gleich("T-1263 P9 ein anderer ist gewaehlt: kein Abruf, nichts geaendert",
      JSON.stringify([p9?.uebersprungen, wege(), held()[ID]?.permanent]), JSON.stringify(["anderer-prueft", [], true]))

    // P11: ohne gemeldeten aktiven Spielleiter waehlt die Kennung.
    game.users = { filter: () => [{ ...game.user, active: true }], get: () => game.user }
    await lege([gekauft("k1")])
    tor(gemietet)
    await versuche(() => kaeufeNachpruefen())
    gleich("T-1263 P11 ohne aktiven Spielleiter: der erste mit Recht prueft",
      JSON.stringify([held()[ID]?.permanent, wege()]), JSON.stringify([false, [`POST ${KW}`]]))
    game.users = ichAllein()

    // P12: die Verbindung war beim Start noch unbekannt, die Frist ist abgelaufen.
    const seen = "beneos-stream-offline-last-seen"
    await lege([gekauft("k1")])
    await game.settings.set("beneos-module", seen, Date.now() - 15 * TAG)
    tor(gemietet)
    await versuche(() => beimWeltstart({ berechtigt: false }))
    gleich("T-1263 P12 das Tor bestaetigt: die Karte faellt nicht im selben Start",
      JSON.stringify([Boolean(held()[ID]), held()[ID]?.permanent]), JSON.stringify([true, false]))

    // P13: waehrend des Laufs geloest.
    await lege([gekauft("k1"), gekauft("k2")])
    tor(() => {
      const rest = { ...held() }
      delete rest[`${R}|4k|k2`]
      game.settings.set("beneos-module", HELD, rest)
      return gemietet()
    })
    await versuche(() => kaeufeNachpruefen())
    gleich("T-1263 P13 inzwischen geloeste Karte wird nicht neu zugesagt",
      JSON.stringify([wege(), Object.keys(held())]), JSON.stringify([[`POST ${KW}`], [ID]]))

    // P14: zwei gemietete, nacheinander mit Pause.
    await lege([gekauft("k1"), gekauft("k2")])
    const ablauf = []
    const altTimeout = globalThis.setTimeout
    globalThis.setTimeout = (fn, ms, ...rest) => {
      if (ms < 1000) return altTimeout(fn, ms, ...rest)
      ablauf.push(`pause ${ms}`)
      return altTimeout(fn, 0)
    }
    tor(() => { ablauf.push("frage"); return gemietet() })
    await versuche(() => kaeufeNachpruefen())
    globalThis.setTimeout = altTimeout
    gleich("T-1263 P14 nacheinander, 1,2 s Pause nur zwischen zwei gemieteten",
      JSON.stringify(ablauf), JSON.stringify(["frage", "pause 1200", "frage"]))

    // P15: die sieben Tage.
    await lege([gekauft("k1", { kaufGeprueft: Date.now() - 6 * TAG })])
    tor(gemietet)
    await versuche(() => kaeufeNachpruefen())
    const sechs = wege().length
    await lege([gekauft("k1", { kaufGeprueft: Date.now() - 7 * TAG - 60_000 })])
    tor(gemietet)
    await versuche(() => kaeufeNachpruefen())
    gleich("T-1263 P15 nach 6 Tagen keine Frage, nach 7 Tagen eine",
      JSON.stringify([sechs, wege().length]), JSON.stringify([0, 1]))

    // P16: Speichern scheitert, dann wird auch nichts geloest.
    await lege([gekauft("k1"), gekauft("k2")])
    let nr16 = 0
    tor(() => (nr16++ === 0 ? gemietet() : verweigert()))
    const vorher16 = JSON.stringify(held())
    const setEcht = game.settings.set
    game.settings.set = async function (modul, schluessel, ...a) {
      if (schluessel === HELD) throw new Error("nicht schreibbar")
      return setEcht.call(this, modul, schluessel, ...a)
    }
    const p16 = await versuche(() => kaeufeNachpruefen())
    game.settings.set = setEcht
    gleich("T-1263 P16 Speichern scheitert: nichts geloest, kein /release",
      JSON.stringify([p16?.uebersprungen, JSON.stringify(held()) === vorher16, wege().some((w) => w.endsWith("/release"))]),
      JSON.stringify(["nicht-gespeichert", true, false]))

    // P17: kein Netz, drei Karten.
    await lege([gekauft("k1"), gekauft("k2"), gekauft("k3")])
    netz((adresse) => adresse.startsWith(STAND) ? { wirf: "Failed to fetch" } : undefined)
    await versuche(() => kaeufeNachpruefen())
    gleich("T-1263 P17 beim ersten Netzfehler ist Schluss: genau ein Abruf",
      JSON.stringify(wege()), JSON.stringify([`POST ${KW}`]))

    // P18: jede Antwort dauert 16 s nach gestellter Uhr.
    await lege([gekauft("k1"), gekauft("k2"), gekauft("k3")])
    const altJetzt = Date.now
    const altGrenze = AbortSignal.timeout.bind(AbortSignal)
    const fristen = []
    let spaeter = 0
    Date.now = () => altJetzt() + spaeter
    AbortSignal.timeout = (ms) => { fristen.push(ms); return altGrenze(ms) }
    tor(() => { spaeter += 16_000; return json(200, { ok: true, permanent: true }) })
    await versuche(() => kaeufeNachpruefen())
    Date.now = altJetzt
    AbortSignal.timeout = altGrenze
    const abrufe = torAbrufe()
    gleich("T-1263 P18 nach 15 s keine weitere Karte, jeder Abruf traegt die Restfrist",
      JSON.stringify([abrufe.length, abrufe.every((a) => a.optionen?.signal instanceof AbortSignal), fristen.length > 0 && fristen.every((ms) => ms > 0 && ms <= 15_000)]),
      JSON.stringify([1, true, true]))

    // P19: k1 scheitert bei jedem Start.
    await lege([gekauft("k1"), gekauft("k2")])
    netz((adresse) => {
      if (adresse.endsWith("/k1")) return json(503, { error: "store-busy" })
      return adresse.startsWith(`${STAND}/`) ? json(200, { ok: true, permanent: true }) : undefined
    })
    await versuche(() => kaeufeNachpruefen())
    const start1 = wege()
    await versuche(() => kaeufeNachpruefen())
    gleich("T-1263 P19 eine dauerhaft scheiternde Karte rueckt nach hinten",
      JSON.stringify([start1, wege()]), JSON.stringify([[`POST ${KW}`], [`POST /${R}/4k/k2`, `POST ${KW}`]]))

    // P7 und P10, am Quelltext.
    const quelle = readFileSync(new URL("./stream-offline.mjs", import.meta.url), "utf8")
    const koerper = (kopf) => {
      const a = quelle.indexOf(kopf)
      return a < 0 ? "" : quelle.slice(a, quelle.indexOf("\n}\n", a))
    }
    const welt = koerper("export async function beimWeltstart(")
    const ruf = welt.indexOf("await kaeufeNachpruefen(")
    gleich("T-1263 P7 beimWeltstart: nach dem Download-Ausstieg, vor verfallsstand",
      welt.indexOf('"download-welt"') >= 0 && ruf > welt.indexOf('"download-welt"') && ruf < welt.indexOf("verfallsstand()"), true)
    const pruefen = koerper("export async function kaeufeNachpruefen(")
    gleich("T-1263 P10 die Rechtspruefung steht vor dem ersten Abruf",
      pruefen.indexOf("offlineSchreibrecht()") >= 0 && pruefen.indexOf("offlineSchreibrecht()") < pruefen.indexOf("torFragen("), true)
  } finally {
    game.users = altUsers
    game.user.can = altCan
    ablage.clear()
    await game.settings.set("beneos-module", HELD, {})
  }
}

ende()
