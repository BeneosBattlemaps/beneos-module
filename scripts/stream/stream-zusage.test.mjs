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
    const fn = new Function("karteLoesen", "ziehKarteNach", "ui", "alleKarten", "game", `${blockJ}\nreturn _onRelease`)(
      async () => ergebnis, async (k) => { gezogen.push(k.karte) }, ui,
      () => [{ release: "r", variant: "4K", karte: "k1", name: "Keller" }],
      { i18n: { format: (k, d) => `${k}:${d?.name}`, localize: (k) => k } })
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

ende()
