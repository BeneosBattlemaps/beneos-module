/**
 * Serving streamed media from the browser's programmable store.
 *
 * Two things had to be measured before this file could be written, and both
 * shaped it (2026-08-11, Foundry 13.351, Chrome 151):
 *
 * A service worker is not usable under Foundry. Registration for the root scope
 * fails with SecurityError because a module can only place files below
 * /modules/, while the game page lives at /game, and Foundry sends no
 * Service-Worker-Allowed header. So the interception happens on window.fetch.
 *
 * That works for video, which PIXI loads through fetch, but NOT for images:
 * with `preferWorkers` on, PIXI decodes them inside a worker thread that has a
 * fetch of its own. The symptom is Foundry's hazard icon and a texture of
 * exactly 512 by 512. Switching the flag off is therefore not a preference, it
 * is the condition for images arriving at all. The cost is image decoding on
 * the main thread.
 *
 * Measured with this in place: a scene rebuilds completely with the connection
 * to the gate cut, video running, 59 frames per second.
 */

import { assetUrl, budgetFor, downloadMode, GETEILT_RAUM, geteilteAdresse, istGeteilteDatei, localCacheEnabled, maxConcurrent, MODULE_ID, offlineVorratAus, SETTING, streamEnabled, streamHost, streamMode, zerlegeAdresse } from "./stream-settings.mjs"
import { ohneSchluessel, ohneSchluesselImText, reportFailure, reportedSoFar } from "./stream-report.mjs"
import { isOffline, noteResult } from "./stream-online.mjs"
import { meldeAusfall, merkeVideoToast } from "./stream-hinweis.mjs"
import { merkeErsatz } from "./stream-ersatz-speicher.mjs"
import { istZeichenAdresse, schluesselAdresse, zeichenAbgewiesen, zeichenAdresse, zeichenBereit, zeichenVerwerfen } from "./stream-zeichen.mjs"

const CACHE_NAME = "beneos-stream-v1"
const TTL_MS = 72 * 60 * 60 * 1000
const STAMP_HEADER = "x-beneos-stored"

/**
 * Die Pruefsumme, unter der ein Eintrag geholt wurde (MO-103, Betreiberentscheid
 * vom 03.12.2026).
 *
 * Der Vorrat fuehrt eine Datei unter ihrer Adresse ohne Abfrageteil, und die
 * Adresse bleibt bei einem Update gleich. Am 02.12.2026 bekam eine Karte eine
 * neue WebM, und wer sie im Vorrat hatte, sah weiter die alte: 72 Stunden lang,
 * eine gehaltene Karte fuer immer. Mit dieser Kopfzeile erkennt `vorratVeraltet`
 * den Unterschied zum geladenen Manifest. Ein Eintrag ohne sie stammt von einem
 * Modulstand davor und gilt mit Verbindung ebenfalls als veraltet, sobald das
 * Manifest eine Pruefsumme kennt.
 */
const SHA_HEADER = "x-beneos-sha"

/**
 * Der Dauerstempel: diese Datei haelt der Kunde bewusst offline vor.
 *
 * Er hebt die 72-Stunden-Frist auf, und das ist der ganze Unterschied zwischen
 * "war zufaellig noch da" und "ist zugesagt". Betreiberentscheidung vom
 * 2026-08-28.
 *
 * WARUM HIER UND NICHT IM SZENENDOKUMENT
 *
 * Der Entwurf in `architektur.md:213-219` wollte die Adressen der Szene auf
 * oertliche Pfade zurueckschreiben. Das ist verworfen, aus drei am Quelltext
 * belegten Gruenden: `applyStreamAddresses` ist eine Einbahnstrasse ohne
 * Rueckwaertsabbildung, die Toradresse traegt den Paketpfad statt des
 * installierten, und der Szenenumbau haelt nicht fest, ob er eine Kachel
 * erzeugt oder nur veraendert hat. Ein Rueckbau koennte also nicht
 * entscheiden, ob er loeschen oder zuruecksetzen muss, und zwar in Dokumenten,
 * an denen ein Spielleiter monatelang gebaut hat.
 *
 * Die Szene behaelt deshalb IMMER ihre Toradresse. Ob sie ohne Leitung laeuft,
 * entscheidet allein, ob ihre Dateien hier liegen. Der Rueckweg ist damit ein
 * Loeschbefehl statt eines Reparaturlaufs.
 *
 * Nicht `x-beneos-offline`: den traegt bereits die Ersatzantwort bei bekanntem
 * Offline, und `toStore` erkennt sie ausdruecklich daran.
 *
 * GEMESSEN am 2026-08-29 im Pruefstand V13, Welt v13-streaming, an einem
 * Eintrag, dessen Ablagezeitpunkt kuenstlich 100 Tage in die Vergangenheit
 * gesetzt wurde:
 *
 *   mit Dauerstempel    alleImSpeicher = wahr,   offlineGehalten = wahr
 *   ohne Dauerstempel   alleImSpeicher = falsch, offlineGehalten = falsch
 *
 * Damit laesst die Szenenwache eine gehaltene Karte auch nach Monaten durch,
 * waehrend gewoehnliche Wegwerfware nach drei Tagen verfaellt.
 */
const KEEP_HEADER = "x-beneos-keep"

/**
 * Every request in flight, so a watchdog can end them all at once.
 *
 * Foundry has no way to do this. A scene draw waits on `Promise.allSettled`
 * over every texture, and nothing in that chain has a timeout, so one transfer
 * that neither completes nor errors parks the draw forever: `canvas.loading`
 * stays true and `Scene#view` then refuses every further scene change for the
 * rest of the session. Aborting turns the stall into an error, and an error is
 * something Foundry survives.
 */
const inFlight = new Set()

export function abortAll(reason = "watchdog") {
  let n = 0
  for (const controller of [...inFlight]) {
    try { controller.abort(reason); n += 1 } catch (_) { /* already gone */ }
  }
  inFlight.clear()
  return n
}

export function inFlightCount() {
  return inFlight.size
}

/**
 * Wer nach einer Adresse fragt, die schon unterwegs ist, wartet mit.
 *
 * WARUM ES DAS BRAUCHT
 *
 * Der Szenenumbau schreibt dieselbe Standbildadresse an zwei Stellen: in die
 * neue Videokachel und zurueck in den Szenenhintergrund. Beide Stellen sind
 * noetig, jede aus ihrem eigenen Grund, und der Adressenpass danach zieht
 * beide auf dieselbe Toradresse. Foundry fordert sie folglich zweimal an.
 *
 * Auf schneller Leitung faellt das nicht auf. Gemessen am 28.08.2026 auf
 * Foundry 14.360 mit 400 kbit/s: dieselbe Datei lief zweimal ueber die
 * Leitung, einmal als Kacheltextur, wo sie ankam, und einmal als
 * Szenenhintergrund, wo sie nach dreissig Sekunden ins Zeitbudget lief und
 * als 300-Byte-Bildpunkt endete. Der Kunde zahlt den doppelten Weg und
 * wartet eine halbe Minute auf eine Anfrage, die nichts liefert.
 *
 * WARUM NICHT DIE ANTWORT GETEILT WIRD
 *
 * Naheliegend waere, das Versprechen der Antwort weiterzureichen. Das geht
 * nicht: ein `Response`-Rumpf laesst sich genau einmal lesen. Ein Klon davor
 * loeste das nicht, sondern verschoebe das Problem: die Aufsicht ueber den
 * Rumpf weiter unten haengt daran, dass IHR Strom gelesen wird, und ein
 * Empfaenger, der stattdessen an einem Klon liest, laesst den Zeitgeber
 * durchlaufen und eine Zeitueberschreitung melden, die es nicht gab. Genau
 * diese Falle steht weiter unten schon zweimal beschrieben.
 *
 * Also wartet der Zweite nur, bis der Erste fertig ist, und geht dann seinen
 * eigenen Weg noch einmal von vorn. Der fuehrt ihn in den Speicher, den der
 * Erste inzwischen gefuellt hat, und das kostet keine Leitung.
 *
 * Zusammengelegt wird nur, was sicher dieselbe Antwort bekommt: kein
 * Bereichsabruf, kein eigenes Abbruchzeichen, kein anderes Verfahren als GET.
 * Ein Bereichsabruf mit anderem Ausschnitt bekaeme sonst die falschen Bytes,
 * und ein Abbruch des Ersten risse den Zweiten mit.
 */
const gleicheAdresse = new Map()

/** Nur wenn zwei Anfragen sicher dieselbe Antwort verdienen. */
function darfWarten(init) {
  if (!init) return true
  const verfahren = String(init.method || "GET").toUpperCase()
  if (verfahren !== "GET") return false
  if (init.signal) return false
  try {
    const kopf = new Headers(init.headers || {})
    if (kopf.has("range")) return false
  } catch (_) { return false }
  return true
}

/**
 * Der Gleichzeitigkeitsdeckel, an der einzigen Stelle, die ihn halten kann.
 *
 * Bis zum 26.08.2026 wurde er auf `canvas.loadTexturesOptions.maxConcurrent`
 * gesetzt, und dort steht er auch: die Einstellung liest ihren Wert korrekt
 * zurueck. Nur haelt Foundrys Texturlader sich nicht daran. Gemessen als
 * TC-PRJ-STR-018 am 25.08.2026: Deckel auf 2, im Netzmitschnitt **elf**
 * gleichzeitige Anfragen gegen das Tor.
 *
 * Der `fetch`-Ersatz ist der einzige Punkt, durch den wirklich jede Anfrage
 * laeuft, gleich ob Foundry, PIXI oder das Modul sie stellt. Also deckelt er.
 *
 * Der Platz gilt, solange Bytes fliessen, und nicht nur bis zu den Kopfzeilen:
 * ein Deckel, der beim Antwortkopf freigibt, deckelt nichts, denn die Leitung
 * belegt der Rumpf. Er wird an zwei Stellen frei, und beide sind noetig:
 * wenn der Rumpf durch ist, und wenn das Budget zuschlaegt. Ohne die zweite
 * haelt eine Anfrage, deren Rumpf niemand liest, ihren Platz fuer immer.
 *
 * Gedeckelt wird nur, was an das Tor geht. Foundrys eigener Verkehr zur Welt
 * darf nie in einer Warteschlange stehen, sonst haelt das Modul die Sitzung an.
 */
const wartend = []
let laufend = 0

function slotFreigeben() {
  if (laufend > 0) laufend -= 1
  const naechster = wartend.shift()
  if (naechster) naechster()
}

async function slotHolen(cap) {
  if (!(cap > 0)) return
  if (laufend < cap) { laufend += 1; return }
  await new Promise(weiter => wartend.push(weiter))
  laufend += 1
}

/**
 * Wieviele Abrufe stehen gerade wirklich auf der Leitung.
 *
 * `angemeldet` zaehlt die Adressen, fuer die gerade ein Lauf laeuft, auf den
 * ein Zweiter warten koennte. Im Ruhezustand muss die Zahl **null** sein: ein
 * Eintrag, der liegenbleibt, liesse jede weitere Anfrage auf diese Adresse
 * fuer immer warten, und das faellt erst Stunden spaeter auf. Deshalb steht
 * sie hier und nicht nur im Kopf des Entwicklers.
 */
export function laufendeAbrufe() {
  return { laufend, wartend: wartend.length, angemeldet: gleicheAdresse.size }
}

/**
 * Das Budget an den Rumpf koppeln, statt es blind weiterlaufen zu lassen.
 *
 * Der Zeitgeber muss das `await` auf die Kopfzeilen ueberleben, denn `fetch`
 * loest schon dort auf, waehrend PIXI danach den Rumpf liest und ein grosses
 * Video fast seine ganze Zeit in diesem zweiten Teil verbringt. Bis zum
 * 26.08.2026 lief er deshalb einfach weiter und wurde im Erfolgsfall NIE
 * geloescht. Der Kommentar dazu sagte, ein Abbruch auf eine fertig gelesene
 * Anfrage koste nichts. Das galt, bis am 25.08. ein Zaehler an den Abbruch
 * gehaengt wurde: seither meldete jede erfolgreiche Anfrage nach Ablauf ihres
 * Budgets eine Zeitueberschreitung, die es nie gab.
 *
 * Gemessen auf The Forge 14.365 am 26.08.2026 bei der Installation von bm_0112:
 * 44 mal `ok` und zugleich 43 mal `timeout` bei 49 Anfragen, die alle
 * durchliefen, und 29 dieser Falschmeldungen gingen ueber `/report` an das Tor.
 *
 * Der Rumpf wird deshalb durchgereicht und dabei gezaehlt. Laeuft er durch,
 * feuert `flush` und beendet Zeitgeber und Eintrag in `inFlight`. Bricht der
 * Leser mittendrin ab, feuert `flush` NICHT, der Zeitgeber laeuft weiter und
 * meldet, was er soll: ein Rumpf, der nicht fertig wurde. Genau dieser Fall ist
 * TC-PRJ-STR-022, und genau ihn sollte der Zaehler von 25.08. abdecken.
 *
 * Die gezaehlten Bytes wandern in die Meldung. Ein Melder, der sagt "nichts
 * kam an", ist etwas anderes als einer, der sagt "es blieb bei 3 von 30 MB
 * stehen", und der Unterschied entscheidet, wo man sucht.
 */
function rumpfBeobachten(response, fertig) {
  if (!response?.body || typeof TransformStream !== "function") {
    // Kein Rumpf zum Beobachten (204, HEAD, Speichertreffer). Sofort fertig,
    // sonst haenge der Zeitgeber an etwas, das es nicht gibt.
    fertig(0)
    return response
  }
  let bytes = 0
  const wacht = new TransformStream({
    transform(stueck, ctrl) { bytes += stueck?.byteLength || 0; ctrl.enqueue(stueck) },
    flush() { fertig(bytes) }
  })
  try {
    return new Response(response.body.pipeThrough(wacht), {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers
    })
  } catch (_) {
    // Ein Ursprung, dessen Rumpf sich nicht umhaengen laesst. Dann lieber die
    // Antwort unveraendert liefern als die Szene zu verlieren; der Zeitgeber
    // verhaelt sich fuer diese eine Anfrage wie vor dem Umbau.
    fertig(0)
    return response
  }
}

// How many failures are worth keeping the address of. Past this the counters
// keep counting; only the list stops growing, so a broken release cannot fill
// memory during a session.
const FAILURE_LOG_MAX = 200

let installed = false

/**
 * Haengt der Ersatz wirklich?
 *
 * Gebraucht, weil das Ausbleiben des Einbaus die teuerste Art von Fehler war,
 * die dieser Zweig bisher hatte: nichts stuerzt ab, nichts warnt, die Szene
 * zeichnet sich normal, und nur der Speicher bleibt leer. Wer das nicht
 * abfragen kann, findet es erst, wenn jemand die Eintraege zaehlt.
 */
export function streamFetchInstalled() {
  return installed
}

const counts = {}
const failures = []

function count(reason, url) {
  counts[reason] = (counts[reason] || 0) + 1
  if (reason !== "ok" && url && failures.length < FAILURE_LOG_MAX) {
    // Maskiert, nicht roh. `diagnose()` gibt diese Liste unveraendert heraus,
    // und sie landet damit in jeder Mitschrift, die jemand aus der Konsole
    // kopiert. Gemessen am 07.11.2026 als zweite Fundstelle zu OP-PRJ-169.
    //
    // Es geht dabei nichts verloren, was hier gebraucht wird: Release,
    // Variante und Pfad bleiben lesbar, nur das Schluesselstueck wird ein
    // Bindestrich. Niemand im Bestand liest diese Adresse, um sie erneut
    // abzurufen; nachgesehen, `diagnose()` hat keinen Aufrufer im Modul.
    failures.push({ reason, url: ohneSchluessel(url) })
  }
}

/**
 * A file that decides rather than one that is shown.
 *
 * The store must pass these through in both directions, and the read side is
 * the half that matters. Lookups use `ignoreSearch`, which is right for assets
 * whose signature rotates in the query, but it makes a cache-busting query on
 * the manifest do nothing at all: on 2026-08-12 a re-published release kept
 * installing from a three-day-old manifest held here, and the write-side guard
 * alone did not help because the stale copy was already in the store.
 *
 * Der Katalog gehoert dazu und fehlte hier bis zum 31.08.2026. Er liegt auf
 * `/catalog/<schluessel>` und traegt keine Endung, fiel also durch beide
 * Muster und wurde 72 Stunden gehalten. Der Kommentar ueber `istMedium` hatte
 * diese Luecke bereits benannt, ohne sie zu schliessen.
 *
 * Die Folge war schwer: der Server hatte die Titelbilder am 30.08. auf die
 * gepflegte Datei umgestellt, der gehaltene Katalog zeigte aber weiter auf
 * Szenen-Assets, und die lehnt das Tor im freien Raum mit 403 und
 * `{"error":"not-free"}` ab. Chrome blockt diese JSON-Antwort auf eine
 * Bildanfrage mit ORB, der onerror-Rueckfall setzt den Platzhalter, und der
 * Kunde sieht ueberall nur das B. Gemessen in der App am 31.08.2026: ueber
 * den Ersatz 0 von 143 Titelbildern aus der gepflegten Quelle, ueber
 * XMLHttpRequest und den nativen fetch zur selben Sekunde 139 von 143.
 *
 * `/health` kam am 01.09.2026 dazu, und dieser Fall ist der schwerste der
 * drei. Es ist die Adresse, mit der `probeOnce` in `stream-online.mjs` prueft,
 * ob das Tor ueberhaupt antwortet. Die Probe ruft `fetch`, also DIESEN Ersatz.
 * Lag die Antwort im Vorrat, bestaetigte die Probe sich selbst: sie meldete
 * Erfolg, ohne dass je ein Byte ueber die Leitung ging. `cache: "no-store"` an
 * der Aufrufstelle half nicht, denn es wirkt auf den Zwischenspeicher des
 * Browsers und nicht auf den Vorrat des Moduls.
 *
 * Die Folge war, dass der Verbindungswaechter aus `degraded` immer wieder nach
 * `online` heilte und den Zustand `offline` nie erreichte. Weil die Szenenwache
 * `isOffline()` fragt, griff sie damit nie: eine Szene ohne Vorrat wurde
 * gezeichnet statt abgelehnt, mit einem einzigen Bildpunkt als Hintergrund.
 *
 * GEMESSEN am 2026-09-01 im Pruefstand V14 auf 14.360, bei gesperrtem Tor:
 * `/health` lag mit Status 200 im Vorrat, 13 Minuten alt. Zur selben Sekunde
 * gab der Weg ueber den Ersatz `ok: true, status: 200`, ein XMLHttpRequest
 * daran vorbei `status: 0`. Die Leitung war also nachweislich tot, und die
 * Probe sagte trotzdem ja.
 *
 * `/offline/` kam am 03.09.2026 dazu und ist der vierte Fall derselben Art.
 * Das ist das Kontingent-Tor aus `stream-offline.mjs`, `torFragen`. Es
 * entscheidet, ob eine Karte zugesagt werden darf, und zwar je KONTO ueber
 * alle Welten hinweg; nur deshalb liegt die Entscheidung dort und nicht hier.
 *
 * Gefunden beim Umzug auf den Vorratsschluessel: von 60 Eintraegen im
 * Pruefstand V13 blieben 7 liegen, weil sie die Form `/offline/...` tragen und
 * nicht `/a/...`. Sie hatten dort nie liegen duerfen.
 *
 * Der Schaden ist nach Richtung verschieden, und die schlechtere Richtung ist
 * die haltbare: `toStore` legt nur Antworten mit `ok` ab, und eine Ablehnung
 * des Tors kommt mit 409. **Eine Zusage bleibt also 72 Stunden liegen, eine
 * Ablehnung nicht.** Die naechste Anfrage zu derselben Karte bekam die alte
 * Zusage aus dem Speicher, ohne dass das Tor sie je gesehen hat.
 *
 * Die Altlast raeumt der Aufraeumlauf in `installStreamFetch` von selbst: er
 * entfernt beim Start jeden Eintrag, den `isControl` erfasst.
 */
function isControl(url) {
  return /stream-manifest\.json/i.test(String(url))
    || /\/_docs\//i.test(String(url))
    || /\/catalog\//i.test(String(url))
    || /\/health(\?|$)/i.test(String(url))
    // Am Wortanfang des Pfades verankert. Ein Ordner namens `offline` irgendwo
    // tief in `beneos_assets/` waere sonst faelschlich eine Steuerdatei und
    // liefe an jedem Speicher vorbei, ohne dass es jemandem auffiele.
    || /^https?:\/\/[^/]+\/offline\//i.test(String(url))
}

/** Is this a request for our own delivery gate? */
/**
 * Gehoert diese Adresse UNS? Der Host entscheidet, nicht die Pfadform.
 *
 * Exportiert seit dem 05.11.2026, weil `stream-bilder.mjs` dieselbe Frage
 * stellt. Die erste Fassung dort pruefte nur die Pfadform ueber
 * `zerlegeAdresse()`, und ein Pruefbefund hat gemessen, dass damit
 * `https://fremd.example/a/egal/bm_0113/hd/karte-journal.webp` als unsere
 * gilt. Zwei Namen und zwei Kriterien fuer dieselbe Sache sind die Bauart,
 * die beim naechsten Umbau auseinanderlaeuft.
 */
export function ours(url) {
  const host = streamHost()
  if (!host) return false
  try { return new URL(url, location.href).host === host } catch (_) { return false }
}

/**
 * Die Eingaben, die `offlineFreigeben` und `offlineGehalten` anfassen duerfen,
 * ohne Doppelte (stre-T-081). Ausgezogen, damit der Pruefsatz genau diesen
 * Filter misst und nicht eine Abschrift davon.
 *
 * NEBEN DER TORADRESSE AUCH DER EIGENE VORRATSSCHLUESSEL. Eine geteilte Datei,
 * deren Traeger in dieser Sitzung unbekannt ist, hat keine Toradresse; der
 * Rueckweg laesst ihren Schluessel stehen. Ohne diesen Ausweg bliebe sie
 * gehalten, ohne dass sie je jemand loesen koennte. Angenommen wird genau der
 * Ursprung des Vorrats mit dem Raum `/a/`, nichts, was nur so beginnt: der
 * Vergleich laeuft auf dem Praefix MIT dem Schraegstrich dahinter.
 */
export function eigeneEingaben(urls) {
  const eigen = u => ours(u) || u.startsWith(`${VORRAT_URSPRUNG}/a/`)
  return [...new Set((urls || []).filter(u => typeof u === "string" && eigen(u)))]
}

/**
 * Eine Adresse ohne Abfrage und Anker, fuer jeden Abgleich gehaltener Dateien.
 *
 * Der Speicher fuehrt die Adresse so, wie sie angefordert wurde, die
 * Zusagenliste so, wie sie im Manifest steht. Ein angehaengter Parameter
 * genuegt, damit dieselbe Datei zweimal verschieden aussieht, und ein
 * Abgleich, der das nicht abfaengt, haelt eine gedeckte Datei fuer verwaist.
 * Seit stre-T-081 hier statt in `stream-offline.mjs`, das in node nicht laedt.
 */
export function adresseNormal(url) {
  try { const u = new URL(String(url)); u.search = ""; u.hash = ""; return u.href }
  catch (_) { return String(url) }
}

/**
 * Der Vorratsschluessel aus einer Dateikennung `release|variant|pfad`, ohne
 * Umweg ueber eine Toradresse (stre-T-081).
 *
 * Fuer eine geteilte Datei ohne bekannten Traeger gibt es keine Toradresse,
 * wohl aber einen Schluessel, und genau unter dem liegt sie im Vorrat.
 */
export function schluesselVonKennung(release, variant, pfad) {
  const p = String(pfad).split("/").map(encodeURIComponent).join("/")
  return `${VORRAT_URSPRUNG}/a/${encodeURIComponent(release)}/${encodeURIComponent(variant)}/${p}`
}

/*
 * Ein Eintrag der Deckung als Vorratsschluessel. Eine Adresse geht ueber
 * `vorratsSchluesselBei`, eine Kennung ueber `assetUrl` und, wo es keine
 * Adresse gibt, direkt ueber `schluesselVonKennung`.
 */
function deckungsSchluessel(eintrag, an) {
  const s = String(eintrag ?? "")
  if (/^https?:\/\//.test(s)) return adresseNormal(vorratsSchluesselBei(adresseNormal(s), an))
  const teile = s.split("|")
  if (teile.length < 3) return s
  const [release, variant, ...rest] = teile
  const pfad = rest.join("|")
  const adresse = release === GETEILT_RAUM ? "" : assetUrl(release, variant, pfad)
  if (adresse) return adresseNormal(vorratsSchluesselBei(adresse, an))
  return schluesselVonKennung(release, variant, pfad)
}

/*
 * Der Name einer geteilten Datei, die als Karten- oder Kennungsform kommt und
 * ihren geteilten Schluessel NICHT bekommen hat, weil die Pruefsumme in dieser
 * Sitzung noch unbekannt ist. Sonst "".
 *
 * Der Fall ist der Weltstart: `verwaisteLoesen` laeuft, bevor ein Manifest das
 * Sitzungsverzeichnis fuellt, und die Zusagen tragen geteilte Dateien unter
 * ihrer Kartenadresse (Kalt-Review stre-T-081).
 */
function ungeloesterGeteilterName(eintrag, schluessel) {
  if (geteilterName(schluessel)) return ""
  const s = String(eintrag ?? "")
  let pfad
  if (/^https?:\/\//.test(s)) pfad = adresseNormal(s)
  else {
    const teile = s.split("|")
    if (teile.length < 3 || teile[0] === GETEILT_RAUM) return ""
    pfad = "/" + teile.slice(2).join("|")
  }
  if (!istGeteilteDatei(pfad)) return ""
  try { return decodeURIComponent(pfad.split("/").pop()) } catch (_) { return pfad.split("/").pop() }
}

/* Der Dateiname eines geteilten Vorratsschluessels, sonst "". */
function geteilterName(schluessel) {
  const vorne = `${VORRAT_URSPRUNG}/a/${GETEILT_RAUM}/`
  if (!String(schluessel).startsWith(vorne)) return ""
  try { return decodeURIComponent(String(schluessel).split("/").pop()) } catch (_) { return "" }
}

/*
 * Der Schluessel eines gehaltenen Eintrags, gleich gebaut wie die Deckung.
 * `vorratsSchluesselBei` laesst einen Vorratsschluessel stehen und macht aus
 * einer rohen Toradresse (Umzug gescheitert) den Schluessel, den sie haette.
 */
function gehaltenerSchluessel(g, an) {
  return adresseNormal(vorratsSchluesselBei(adresseNormal(g?.schluessel || g?.url), an))
}

/*
 * Ist der Schluessel gedeckt? Genau, oder als geteilte Datei, deren Name eine
 * Deckung ohne bekannte Pruefsumme traegt. Die zweite Regel kann eine
 * verwaiste Datei gleichen Namens halten; das ist die Richtung, in die ein
 * Irrtum fallen soll: lieber gehalten als einem Kunden offline genommen.
 */
function gedecktIn(decke, schluessel) {
  if (decke.schluessel.has(schluessel)) return true
  const name = geteilterName(schluessel)
  return Boolean(name && decke.namen.has(name))
}

/* Eine Pruefsumme in der Form, die das Manifest fuehrt, sonst "". */
function pruefsummeOderLeer(sha) {
  const s = String(sha || "").toLowerCase()
  return /^[a-f0-9]{64}$/.test(s) ? s : ""
}

/**
 * Die Pruefsumme, unter der diese Adresse im Sitzungsverzeichnis steht, sonst
 * "". Fuer `schreibGeteilt`, das sie in den Gemeinschaftsvorrat mitschreibt
 * (stre-T-174).
 */
export function pruefsummeVon(url) {
  return shaZuAdresse.get(ohneAbfrage(String(url || ""))) || ""
}

/**
 * Die Groesse in Bytes, die das Manifest fuer diese Adresse nennt, sonst 0.
 * Sie stammt aus demselben Eintrag wie `pruefsummeVon`: der Server erhebt
 * `bytes` und `sha256` an derselben Datei (pm_file_entry). Fuer
 * `schreibGeteilt`, das nach einem Update die Groesse der neuen Datei braucht
 * (stre-T-1122).
 */
export function groesseVon(url) {
  return groesseZuAdresse.get(ohneAbfrage(String(url || ""))) || 0
}

/**
 * Der Gemeinschaftsvorrat, wie `liesGeteilt` ihn liefert (Adresse oder
 * Kennung auf Eintrag), als Deckung fuer `ohneDeckung` und
 * `gehaltenePruefung` (stre-T-174).
 *
 * Ein Eintrag mit gueltiger Pruefsumme wird `{ eintrag, sha }`, einer ohne
 * bleibt die blosse Adresse wie vor stre-T-174. Beim Weltstart ist kein
 * Manifest geladen; die Pruefsumme aus dem Eintrag ist dann die einzige
 * Quelle, die sagt, WELCHE Datei dieses Namens gemeint ist.
 */
export function deckungDesVorrats(vorrat) {
  const raus = []
  for (const [url, e] of Object.entries(vorrat || {})) {
    const sha = pruefsummeOderLeer(e?.sha)
    raus.push(sha ? { eintrag: adresseNormal(url), sha } : adresseNormal(url))
  }
  return raus
}

/*
 * Ein Eintrag der Deckung in seine Teile: Adresse oder Kennung, und die
 * Pruefsumme, falls er eine traegt.
 */
function deckungsTeile(e) {
  if (e && typeof e === "object") return { roh: e.eintrag, sha: pruefsummeOderLeer(e.sha) }
  return { roh: e, sha: "" }
}

/*
 * Der geteilte Schluessel, den ein Eintrag mit Pruefsumme deckt, sonst "".
 * Der Name ist der Dateiname der geteilten Datei, wie `geteilterDreiklang` ihn
 * nimmt.
 */
function schluesselMitSumme(roh, sha) {
  if (!sha) return ""
  const name = ungeloesterGeteilterName(roh, "")
  return name ? schluesselVonKennung(GETEILT_RAUM, sha, name) : ""
}

/**
 * Der Vorratsschluessel eines Eintrags im Gemeinschaftsvorrat (Adresse oder
 * Kennung), ueber die gespeicherte Pruefsumme, wo er eine traegt.
 *
 * WARUM NICHT `vorratsSchluessel(url)` (Kalt-Review stre-T-056, B2). Der
 * geteilte Schluessel einer Adresse entsteht nur, wenn das Manifest ihrer Karte
 * in dieser Sitzung geladen ist. Halten zwei Releases dieselben Bytes und ist
 * nur ein Manifest geladen, bekaemen beide Eintraege verschiedene Schluessel,
 * und das Loesen der einen Karte gaebe die Datei der anderen frei. Die
 * Pruefsumme im Eintrag sagt das auch ohne Manifest.
 */
export function geteilterEintragsSchluessel(eintrag, sha, an = GETEILTER_VORRAT_AN) {
  const genau = an ? schluesselMitSumme(eintrag, pruefsummeOderLeer(sha)) : ""
  return genau || deckungsSchluessel(eintrag, an)
}

/**
 * Der ZAEHLschluessel eines Eintrags im Gemeinschaftsvorrat (stre-T-1120):
 * die Pruefsumme allein, wie das Tor bucht (stream-worker src/offline.js,
 * belegteBytes, je Inhalt einmal). Dieselben Bytes unter zwei Namen zaehlen
 * damit einmal, auch wenn sie im Browser zweimal liegen. Ohne gueltige
 * Pruefsumme gilt der Ablageschluessel wie bisher, dann wird nicht geraten.
 * Unabhaengig vom Schalter `GETEILTER_VORRAT_AN`: das Tor bucht je Summe,
 * gleich wie das Modul ablegt.
 *
 * Traegt weder Sitzung noch Eintrag eine Summe, steht sie bei einer geteilten
 * Kennung (`shared|<sha>|<name>`) im Ablageschluessel selbst. Auch sie zaehlt
 * je Summe, sonst zaehlte dieselbe Datei neben einer Karte gleicher Summe
 * zweimal (Kalt-Review stre-T-1120).
 *
 * NUR ZUM ZAEHLEN. Wer die Ablage im Browser abgleicht, nimmt
 * `geteilterEintragsSchluessel`: dort sind zwei Namen zwei Dateien.
 */
export function vorratsZaehlSchluessel(eintrag, sha) {
  const ablage = geteilterEintragsSchluessel(eintrag, "")
  const s = pruefsummeOderLeer(sha) || summeImGeteiltenSchluessel(ablage)
  return s ? `sha256:${s}` : ablage
}

/* Die Pruefsumme im Pfad eines geteilten Vorratsschluessels, sonst "". */
function summeImGeteiltenSchluessel(schluessel) {
  const vorne = `${VORRAT_URSPRUNG}/a/${GETEILT_RAUM}/`
  if (!String(schluessel).startsWith(vorne)) return ""
  return pruefsummeOderLeer(String(schluessel).slice(vorne.length).split("/")[0])
}

/**
 * Gehaltene Kartenkopien, deren Bytes schon unter dem geteilten Schluessel
 * liegen (Kalt-Review stre-T-056, B1).
 *
 * Mit dem Schalter AN legt das Modul eine geteilte Datei unter dem geteilten
 * Schluessel ab. Aus der Zeit davor, oder aus einer Sitzung ohne Manifest,
 * liegt dieselbe Datei oft noch einmal unter ihrem Kartenschluessel, ebenfalls
 * gehalten. Die Deckung haelt beide, und der Kunde bezahlt die Bytes doppelt.
 *
 * Geloest wird nur eine Kartenkopie, deren Eintrag eine Pruefsumme traegt UND
 * deren geteilte Kopie gehalten ist. Eine Kartenkopie ohne geteilte Kopie
 * bleibt: sie ist dann die einzige Ablage der Datei.
 *
 * @param {Array<{url: string, schluessel?: string}>} gehalten  aus `gehalteneAdressen`
 * @param {object} vorrat  der Gemeinschaftsvorrat, wie `liesGeteilt` ihn liefert
 */
export function doppelteKartenkopien(gehalten, vorrat, { an = GETEILTER_VORRAT_AN } = {}) {
  if (!an) return []
  const nachSchluessel = new Map()
  for (const g of gehalten || []) nachSchluessel.set(gehaltenerSchluessel(g, false), g)
  const raus = []
  for (const d of deckungDesVorrats(vorrat)) {
    const { roh, sha } = deckungsTeile(d)
    const geteilt = schluesselMitSumme(roh, sha)
    if (!geteilt || !nachSchluessel.has(adresseNormal(geteilt))) continue
    const karte = deckungsSchluessel(roh, false)
    if (karte === adresseNormal(geteilt)) continue
    const g = nachSchluessel.get(karte)
    if (g) raus.push(g)
  }
  return raus
}

function baueDecke(eintraege, an) {
  const decke = { schluessel: new Set(), namen: new Set() }
  for (const d of eintraege || []) {
    const { roh: e, sha } = deckungsTeile(d)
    const s = deckungsSchluessel(e, an)
    decke.schluessel.add(s)
    // EIN EINTRAG MIT PRUEFSUMME DECKT GENAU SEINE DATEI (stre-T-174) und
    // traegt keinen Namen bei. Die Namensregel bleibt fuer Alteintraege ohne
    // Pruefsumme: lieber gehalten als einem Kunden offline genommen.
    const genau = an ? schluesselMitSumme(e, sha) : ""
    if (genau) { decke.schluessel.add(genau); continue }
    // Nur bei AN: bei AUS liegt keine geteilte Datei unter einem geteilten
    // Schluessel, und das Ergebnis soll bleiben, wie es war.
    const name = an ? ungeloesterGeteilterName(e, s) : ""
    if (name) decke.namen.add(name)
  }
  return decke
}

/**
 * Die gehaltenen Eintraege ohne Deckung (stre-T-081).
 *
 * `gehalten` ist die Liste aus `gehalteneAdressen`, `gedeckt` jede Adresse
 * oder Kennung, die eine Zusage oder der Gemeinschaftsvorrat deckt, fuer den
 * Gemeinschaftsvorrat seit stre-T-174 auch `{ eintrag, sha }` aus
 * `deckungDesVorrats`. Eine reine Funktion, damit der Abgleich in node
 * gemessen werden kann.
 *
 * VERGLICHEN WIRD IM RAUM DER VORRATSSCHLUESSEL, nicht der Toradressen. Mit
 * dem Schalter AN hat eine geteilte Datei drei Schreibweisen: die /a/-Adresse
 * der Zusage, die /s/-Adresse des Rueckwegs und die Kennung des
 * Gemeinschaftsvorrats. Nur der Schluessel ist fuer alle drei derselbe. Mit dem
 * Schalter AUS bildet der Schluessel jede Toradresse eins zu eins ab, das
 * Ergebnis bleibt also, wie es war; nur zwei Adressen derselben Datei mit
 * verschiedenem Streamschluessel oder verschiedener Basis gelten jetzt als
 * eine, und das sind sie auch.
 *
 * `an` ist eine Naht fuer den Pruefsatz. Das Modul ruft ohne sie.
 */
export function ohneDeckung(gehalten, gedeckt, { an = GETEILTER_VORRAT_AN } = {}) {
  const decke = baueDecke(gedeckt, an)
  return (gehalten || []).filter(g => !gedecktIn(decke, gehaltenerSchluessel(g, an)))
}

/**
 * Die umgekehrte Frage fuer `geteilteLuecken`: ist dieser Eintrag (Adresse
 * oder Kennung) gehalten? Im selben Raum und nach denselben Regeln wie
 * `ohneDeckung`, damit beide Abgleiche desselben Weltstarts einander nicht
 * widersprechen (stre-T-081).
 *
 * Antwort `true`, `false` oder `"unklar"`. Unklar heisst: nur der Dateiname
 * passt, die Pruefsumme ist in dieser Sitzung unbekannt. Fuer `verwaisteLoesen`
 * ist "im Zweifel halten" die sichere Richtung, fuer `geteilteLuecken` waere
 * "im Zweifel gehalten" die unsichere: ein echter Fehlvermerk einer
 * gleichnamigen anderen Datei fiele weg. Der Aufrufer laesst den Vermerk bei
 * "unklar" deshalb stehen. Die Namensregel gilt nur bei AN, und seit
 * stre-T-174 nur fuer einen Eintrag ohne Pruefsumme: `eintrag` darf auch
 * `{ eintrag, sha }` aus `deckungDesVorrats` sein, und dann ist die Antwort
 * `true` oder `false`.
 */
export function gehaltenePruefung(gehalten, { an = GETEILTER_VORRAT_AN } = {}) {
  const schluessel = new Set(), namen = new Set()
  for (const g of gehalten || []) {
    const s = gehaltenerSchluessel(g, an)
    schluessel.add(s)
    const name = an ? geteilterName(s) : ""
    if (name) namen.add(name)
  }
  return d => {
    const { roh: eintrag, sha } = deckungsTeile(d)
    const s = deckungsSchluessel(eintrag, an)
    if (schluessel.has(s)) return true
    // Mit Pruefsumme gibt es kein "unklar" mehr (stre-T-174): gehalten ist
    // genau die Datei dieser Pruefsumme, oder keine.
    const genau = an ? schluesselMitSumme(eintrag, sha) : ""
    if (genau) return schluessel.has(genau)
    const name = an ? ungeloesterGeteilterName(eintrag, s) : ""
    return name && namen.has(name) ? "unklar" : false
  }
}

/* ------------------------------------------------ Schluessel des Vorrats -- */

/**
 * WARUM DER VORRAT NICHT UNTER DER TORADRESSE LIEGT.
 *
 * Der Cache Storage schluesselt nach der vollen Adresse. Eine Toradresse traegt
 * aber zwei Dinge, die sich aendern duerfen, ohne dass sich die Datei aendert:
 * die Basisadresse und den Streamschluessel. Bis zum 03.09.2026 lag der Vorrat
 * genau so, und die Folge war messbar: nach einer Schluesselrotation fand
 * `pruefeVorrat` nichts mehr wieder und meldete den ganzen Vorrat als fehlend.
 * Die Bytes lagen weiter da, nur unter einem Namen, den niemand mehr bildete.
 *
 * Die Zusagenliste hatte dasselbe Problem und wurde am selben Tag geloest
 * (Aufgabe 164). Es hier stehenzulassen hiesse, die Haelfte einer Bindung zu
 * loesen und den Rest fuer behoben zu halten.
 *
 * Der Schluessel des Vorrats traegt deshalb nur die Identitaet der Datei:
 *
 *   https://beneos-stream.invalid/a/<release>/<variante>/<pfad...>
 *
 * `.invalid` ist die dafuer reservierte Endung. Der Cache Storage loest seine
 * Schluessel nie auf, er vergleicht sie als Zeichenketten; eine Adresse, die
 * absichtlich nirgendwo hinzeigt, ist hier genau richtig und schliesst aus,
 * dass jemand versehentlich darauf zugreift.
 *
 * WO UMGERECHNET WIRD. Innen liegt ausschliesslich der Vorratsschluessel,
 * aussen ausschliesslich die Toradresse von heute. Umgerechnet wird an der
 * Grenze, in `vMatch`, `vPut`, `vDelete` sowie in den zwei Stellen, die
 * Schluessel nach aussen geben: `gehalteneAdressen` und `alleZusagenLoesen`.
 *
 * SEIT stre-T-081 EINE AUSNAHME, und zwar mit Absicht: `gehalteneAdressen`
 * gibt neben der Toradresse auch den Vorratsschluessel heraus, und
 * `offlineFreigeben` und `offlineGehalten` nehmen ausser Toradressen einen
 * eigenen Vorratsschluessel an (`eigeneEingaben`). Eine geteilte Datei ohne
 * bekannten Traeger hat keine Toradresse; ohne diesen Weg liesse sie sich
 * weder abgleichen noch loesen.
 */
const VORRAT_URSPRUNG = "https://beneos-stream.invalid"

/**
 * Toradresse zu Vorratsschluessel. Idempotent: was schon ein Vorratsschluessel
 * ist, bleibt einer, und was gar keine Toradresse ist, bleibt unveraendert.
 *
 * EINE KREATUR TRAEGT HIER EIN LEERES VARIANTENSTUECK, und der Schluessel
 * sieht dann so aus:
 *
 *   https://beneos-stream.invalid/a/beneos_ct_<kennung>//<pfad...>
 *
 * Der doppelte Schraegstrich ist Absicht und kein Versehen. Die Alternative
 * waere ein viertes Feld im Schluesselformat gewesen, und das haette jeden
 * bereits gespeicherten Vorrat eines Bestandskunden umgeschrieben. Der innere
 * Buchstabe bleibt bei beiden Raeumen `a`, weil er hier nur ein Namensraum
 * ist und keine Route; welcher Raum gemeint ist, sagt der Releasename.
 */
/**
 * DER INHALTSADRESSIERTE VORRATSSCHLUESSEL, `OP-PRJ-184` Punkt 3.
 *
 * WAS ER LOEST. Der Vorrat speichert nach `release|variante|pfad`. Damit haelt
 * er dieselben Bytes so oft, wie Releases sie fuehren: gemessen am 06.11.2026
 * sind 4.854,0 von 98.052,8 MB mehrfach gehalten, und
 * `36-02_wizard_of_wines_2f.ogg` liegt mit 9,19 MB in NEUNZEHN Releases. Das
 * Tor zahlt das nicht, `belegteBytes()` zaehlt je Pruefsumme; der Kunde zahlt
 * es, und das Vorratsfenster zeigt ihm die Torzahl. Wer die 23 Releases der
 * Pruefwelt ganz offline nimmt, belegt rund 1,5 GB mehr als angezeigt.
 *
 * WAS ER NICHT IST. Er ist nicht `ausGleichemInhalt` weiter unten. Die Funktion
 * spart den VERKEHR, indem sie denselben Inhalt unter einer anderen Adresse
 * findet; sie legt die Datei danach trotzdem unter ihrer eigenen Adresse ab,
 * und der Quelltext sagt das dort auch. Dieser Schluessel spart den PLATZ.
 *
 * WARUM EIN SCHALTER, UND WARUM ER SEIT stre-T-056 AN IST
 *
 * Der Schluessel laesst sich nur dann in eine abrufbare Adresse
 * zurueckverwandeln, wenn der geteilte Raum im Spiegel GEFUELLT ist. Vorher
 * antwortet das Tor mit 404, und eine Datei, die nachgeladen werden muss,
 * kommt nicht. Die Fuellung ist ein eigener serverseitiger Durchgang
 * (`_trigger-geteilt-mirror-fill.php`, `eafb867`). Er ist am 17.12.2026
 * gefahren; die Messung am Tor danach ergab fuer map_assets 63 von 63
 * Abrufen ueber /s/ mit 200 und gleicher Pruefsumme, in 9 Packs, und ohne
 * Recht jedes Mal die Abweisung.
 *
 * Ein Kundenschalter waere hier falsch: das ist eine
 * AUSLIEFERUNGSREIHENFOLGE und keine Kundenwahl. Deshalb eine Konstante, die
 * erst nach dem Durchgang auf `true` ging. Dieselbe Bauart wie
 * `BENEOS_STREAM_BEUTE` auf dem Server, und aus demselben Grund.
 *
 * WAS EIN RUECKBAU AUF `false` KOSTET: `geteilterDreiklang` gibt `null`, und
 * `vorratsSchluessel` bildet wieder den Kartenschluessel. Eine Datei, die ein
 * Kunde unter dem geteilten Schluessel haelt, findet der Lesepfad dann nicht
 * mehr, und `verwaisteLoesen` loest sie beim naechsten Weltstart, weil die
 * Namensregel nur bei AN gilt. Offline gehaltene geteilte Dateien fehlen dem
 * Kunden also, bis sie neu geholt sind. Ein Rueckbau ist kein Nullschritt.
 *
 * WAS BEIM UMSCHALTEN PASSIERT, und das gehoert benannt: jede geteilte Datei,
 * die ein Kunde heute im Vorrat hat, liegt danach unter einem ANDEREN
 * Schluessel und gilt als fehlend. Sie wird einmal neu geholt. Das ist der
 * einmalige Preis, und er betrifft nur die geteilten Dateien, nicht den
 * Hauptbestand: gemessen 5,0 Prozent der Bytes.
 */
const GETEILTER_VORRAT_AN = true

/**
 * Der geteilte Dreiklang einer Adresse, oder `null`.
 *
 * `null` heisst "nicht geteilt, nicht bekannt, oder abgeschaltet", und der
 * Aufrufer tut dann genau das, was er ohne diese Funktion getan haette. Drei
 * Antworten waeren hier zu viel: es gibt nichts zu melden, es gibt nur etwas
 * zu benutzen oder nicht.
 */
function geteilterDreiklang(url, t, an = GETEILTER_VORRAT_AN) {
  if (!an) return null
  // Schon ein geteilter Dreiklang? Dann nicht zweimal umrechnen.
  if (t.raum === "geteilt") return null
  if (!istGeteilteDatei(url)) return null
  const sha = shaZuAdresse.get(ohneAbfrage(url))
  if (!sha) return null
  /*
   * NUR DER DATEINAME, UND ER MUSS DIE FORM DER ROUTE TRAGEN.
   *
   * Der Pfad einer geteilten Datei ist `map_assets/<name>`, also zweiteilig.
   * Die Route am Tor laesst GENAU sieben Segmente zu, der Name ist das letzte
   * und einzige hinter der Pruefsumme (seit T-056), und der serverseitige
   * Durchgang legt unter `geteilt/<sha256>/<basename>` ab. Beide nehmen den
   * Basisnamen, also nimmt diese Stelle ihn auch; eine dritte Lesart waere eine
   * Adresse, die niemand findet.
   *
   * ZWEI DATEIEN MIT DEMSELBEN BASISNAMEN KOLLIDIEREN NICHT, und das ist kein
   * Zufall: bei gleicher Pruefsumme sind sie byteweise identisch, und bei
   * verschiedener Pruefsumme sind die Adressen verschieden.
   *
   * Die FORM wird geprueft und nicht vorausgesetzt. Die Liste ist bewusst
   * enger als das Tor: Leerzeichen und Umlaute nimmt das Tor unter /s/ an
   * (200, gemessen stre-T-183 in stream-vertrag-adresse.test.mjs), `! * ~`
   * weist es mit 400 ab (H6). Massgeblich ist der serverseitige Durchgang:
   * dieselbe Positivliste steht in `lib/geteilt-mirror-gate.php`,
   * `geteilt_mirror_name_ok`, und nur was er ablegt, liegt unter
   * `geteilt/<sha256>/` im Spiegel. Bei einem Zweifel bleibt es beim
   * Kartenschluessel: lieber zweimal gehalten als einmal unerreichbar.
   */
  const name = routenName(t.pfad)
  if (!name) return null
  return { raum: "geteilt", release: GETEILT_RAUM, variant: sha, pfad: name }
}

/*
 * Der Dateiname eines Pfades in der Form der Route, sonst "". Die Pruefung
 * begruendet `geteilterDreiklang`; der Rueckfall ohne Manifest
 * (`gehaltenerGeteilterSchluessel`, stre-T-175) bildet den Namen genauso.
 */
function routenName(pfad) {
  const name = String(pfad).split("/").pop()
  if (!name || name.length > 200 || !/^[A-Za-z0-9._-]+$/.test(name)) return ""
  if (name[0] === ".") return ""
  return name
}

/**
 * Exportiert seit dem 05.11.2026. Wer eine Adresse melden oder ablegen will,
 * nimmt DIESE Form: sie traegt den Streamschluessel nicht.
 */
export function vorratsSchluessel(url) {
  return vorratsSchluesselBei(url, GETEILTER_VORRAT_AN)
}

/*
 * NAEHTE FUER `stream-geteilt.test.mjs` (stre-T-017, Betreiberentscheid vom
 * 14.11.2026). Der Schalter oben ist eine Konstante und bleibt eine: kein
 * Kunde und kein Aufruf im Modul kann ihn setzen. Diese Exporte fahren
 * denselben Code mit einem festen Schalterwert, damit der Satz das Verhalten
 * beider Lagen misst statt ihren Quelltext zu lesen. Seit stre-T-056 ist AN
 * ausgeliefert; die Naehte mit AN gleichen dann den ausgelieferten Funktionen,
 * die Naehte mit AUS halten den Rueckbau messbar. Das Modul selbst ruft sie nie.
 */
export const geteilterDreiklangFuerPruefsatz = (url, t) => geteilterDreiklang(url, t, true)
export const vorratsSchluesselMitVorratFuerPruefsatz = (url) => vorratsSchluesselBei(url, true)
// Der Lesepfad mit dem Schalter AN, fuer `stream-offline-geteilt.test.mjs` (stre-T-175).
export const fromStoreMitVorratFuerPruefsatz = (store, url) => fromStore(store, url, true)
export const offlineGehaltenMitVorratFuerPruefsatz = (urls) => offlineGehaltenBei(urls, true)
export const alleImSpeicherMitVorratFuerPruefsatz = (urls) => alleImSpeicherBei(urls, true)
export const nichtGehaltenMitVorratFuerPruefsatz = (urls) => nichtGehaltenBei(urls, true)
// Der Lesepfad mit dem Schalter AUS, der Rueckbau, fuer
// `stream-offline-geteilt.test.mjs` (stre-T-056). Nur fuer Pruefsaetze, das
// Modul ruft sie nie.
export const offlineGehaltenOhneVorratFuerPruefsatz = (urls) => offlineGehaltenBei(urls, false)
export const alleImSpeicherOhneVorratFuerPruefsatz = (urls) => alleImSpeicherBei(urls, false)
export const nichtGehaltenOhneVorratFuerPruefsatz = (urls) => nichtGehaltenBei(urls, false)

function vorratsSchluesselBei(url, an) {
  const s = String(url || "")
  if (s.startsWith(VORRAT_URSPRUNG)) return s
  const t = zerlegeAdresse(s)
  if (!t) return s
  const g = geteilterDreiklang(s, t, an)
  const quelle = g || t
  const pfad = quelle.pfad.split("/").map(encodeURIComponent).join("/")
  return `${VORRAT_URSPRUNG}/a/${encodeURIComponent(quelle.release)}/${encodeURIComponent(quelle.variant)}/${pfad}`
}

/**
 * Aus einer Dateikennung `release|variant|pfad` die Toradresse von heute
 * (stre-T-081, bis dahin nur in `stream-offline.mjs` als `adresseVon`).
 *
 * EINE GETEILTE KENNUNG BRAUCHT DEN TRAEGER, wie im Rueckweg darunter. Ohne
 * ihn hiess die Antwort fuer jede geteilte Datei "", und der
 * Gemeinschaftsvorrat fuehrte statt einer Adresse die nackte Kennung, auch
 * wenn das Sitzungsverzeichnis eine Kartenadresse kannte. Ist keine bekannt,
 * bleibt die Antwort die leere Zeichenkette.
 *
 * Hier und nicht in `stream-offline.mjs`, damit der Pruefsatz sie in node
 * messen kann; `adresseVon` dort ruft sie.
 */
export function adresseVonKennung(kennung) {
  const teile = String(kennung || "").split("|")
  if (teile.length < 3) return ""
  const [release, variant, ...rest] = teile
  // `rest.join` und nicht `teile[2]`: ein Pfad darf einen senkrechten Strich
  // tragen, und ein abgeschnittener Pfad waere eine tote Adresse.
  const pfad = rest.join("|")
  if (release === GETEILT_RAUM) {
    const mitTraeger = geteilteAdresse(variant, pfad, adressenZuSha.get(variant), abgewieseneTraeger)
    if (mitTraeger) return mitTraeger
  }
  // Ohne Traeger die Antwort von vorher: "" fuer eine echte Pruefsumme.
  return assetUrl(release, variant, pfad)
}

/**
 * Der Rueckweg: Vorratsschluessel zur Toradresse von HEUTE.
 *
 * Exportiert seit T-056 fuer `stream-geteilt.test.mjs`, das den Weg mit und
 * ohne geladenes Manifest misst, seit stre-T-081 auch fuer
 * `stream-vorrat.test.mjs`.
 */
export function adresseAusSchluessel(schluessel) {
  const s = String(schluessel || "")
  if (!s.startsWith(VORRAT_URSPRUNG)) return s
  try {
    const teile = new URL(s).pathname.replace(/^\/+/, "").split("/")
    if (teile[0] !== "a" || teile.length < 4) return s
    /*
     * EIN GETEILTER SCHLUESSEL TRAEGT KEIN RELEASE, die Toradresse seit
     * stre-T-052 aber eines (T-056). Der Traeger kommt aus dem
     * Sitzungsverzeichnis, Betreiberentscheid 13.11.2026: eine Kartenadresse,
     * unter der diese Pruefsumme in einem geladenen Manifest steht. Ist keine
     * bekannt, bleibt der Schluessel, wie er ist, so wie bei jeder anderen
     * Zeichenkette, die sich nicht umwandeln laesst.
     */
    if (decodeURIComponent(teile[1]) === GETEILT_RAUM && teile.length === 4) {
      const sha = decodeURIComponent(teile[2])
      const name = decodeURIComponent(teile[3])
      return geteilteAdresse(sha, name, adressenZuSha.get(sha), abgewieseneTraeger) || s
    }
    return assetUrl(
      decodeURIComponent(teile[1]),
      decodeURIComponent(teile[2]),
      teile.slice(3).map(decodeURIComponent).join("/"),
    )
  } catch (_) { return s }
}

/*
 * Die Pruefsumme, die ein geteilter Vorratsschluessel verspricht, in
 * Kleinbuchstaben. `null` fuer jeden anderen Schluessel, auch den
 * Kartenschluessel: dort verspricht der Name keinen Inhalt.
 *
 * Fuer `toStore` (Nachtrag stre-T-056, Befund b): unter einem geteilten
 * Schluessel lesen alle Karten dieselben Bytes, falsche Bytes dort waeren ein
 * Fehler fuer jede Karte statt fuer eine. Dasselbe Zerlegen wie in
 * `adresseAusSchluessel`.
 */
function geteilteSollSumme(schluessel) {
  const s = String(schluessel || "")
  if (!s.startsWith(VORRAT_URSPRUNG)) return null
  try {
    const teile = new URL(s).pathname.replace(/^\/+/, "").split("/")
    if (teile[0] !== "a" || teile.length !== 4 || decodeURIComponent(teile[1]) !== GETEILT_RAUM) return null
    return decodeURIComponent(teile[2]).toLowerCase()
  } catch (_) { return null }
}

/** Die sha256 eines Rumpfs als Hexzeichenkette. */
async function sha256Hex(blob) {
  const roh = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer())
  return [...new Uint8Array(roh)].map((b) => b.toString(16).padStart(2, "0")).join("")
}

/**
 * Die drei Zugriffe auf den Vorrat, jeder mit der Umrechnung davor.
 *
 * Bewusst als Huelle und nicht als Regel im Kopf: es gibt ein Dutzend
 * Zugriffsstellen, und eine vergessene laege still unter dem falschen Namen.
 */
const vMatch = (store, url, opts) => store.match(vorratsSchluessel(url), opts)
const vPut = (store, url, antwort) => store.put(vorratsSchluessel(url), antwort)
const vDelete = (store, url, opts) => store.delete(vorratsSchluessel(url), opts)

/**
 * OHNE MANIFEST KEIN GETEILTER SCHLUESSEL, UND DARUM DIESER RUECKFALL
 * (stre-T-175).
 *
 * Bei Schalter AN liegt eine gehaltene geteilte Datei unter
 * `geteilt/<sha>/<name>`. Die Kartenadresse kommt dort nur mit der
 * Pruefsumme hin, und `geteilterDreiklang` nimmt sie aus dem
 * Sitzungsverzeichnis, das allein ein geladenes Manifest fuellt. Das Manifest
 * wird nie gespeichert (no-store, `toStore` weist Steuerdateien ab). Offline
 * und vor dem ersten Manifest fand der Lesepfad die Datei also nicht, obwohl
 * sie dalag.
 *
 * Die Pruefsumme steht aber schon im Gemeinschaftsvorrat: `schreibGeteilt`
 * legt jeden Eintrag unter der Kartenkennung `release|variant|pfad` ab und
 * schreibt seit stre-T-174 die Pruefsumme mit. Das ist genau die Zuordnung,
 * die fehlt, und verglichen wird der volle Pfad in Release und Variante,
 * kein Name.
 *
 * DREI GRENZEN, jede mit Absicht:
 *   - Ist das Manifest dieser Karte (Release und Variante) geladen, gilt es.
 *     Hat eine Datei mit einem Update neue Bytes, kommen die alten nicht
 *     zurueck, auch wenn das Sitzungsverzeichnis am Deckel stand.
 *   - Nur ein gehaltener Eintrag zaehlt (`KEEP_HEADER`). Ein abgelaufener
 *     bleibt fuer `fromStore` ein Fehlversuch, und geloescht wird nie unter
 *     einem Schluessel, den der Aufrufer nicht gebildet hat.
 *   - Nur Lesestellen nehmen den Rueckfall. `offlineFreigeben` legte ueber
 *     ihn eine ungehaltene Kopie unter dem Kartenschluessel an und liesse die
 *     gehaltene stehen. `offlineHalten` bleibt bei seinem eigenen Schluessel,
 *     damit Halten und Loesen dieselbe Ablage sehen.
 *
 * Steuerdateien bleiben aus dem Cache; es wird nichts zusaetzlich gespeichert.
 */
function gehaltenerGeteilterSchluessel(url, liesVorrat) {
  const roh = ohneAbfrage(url)
  if (!istGeteilteDatei(roh)) return ""
  const t = zerlegeAdresse(roh)
  if (!t || t.raum === "geteilt") return ""
  // Das Manifest dieser Karte ist geladen: dann gilt es, auch fuer eine
  // Adresse, die es nicht ins Sitzungsverzeichnis geschafft hat (Deckel).
  if (manifestGeladen.has(`${t.release}|${t.variant}`)) return ""
  const name = routenName(t.pfad)
  if (!name) return ""
  const gesucht = `${t.release}|${t.variant}|${t.pfad}`
  for (const [k, e] of liesVorrat()) {
    // Alt: der Schluessel ist eine Adresse. Neu: er ist die Kennung.
    let kennung = k
    if (/^https?:\/\//.test(k)) {
      const a = zerlegeAdresse(ohneAbfrage(k))
      kennung = a ? `${a.release}|${a.variant}|${a.pfad}` : ""
    }
    if (kennung !== gesucht) continue
    const sha = pruefsummeOderLeer(e?.sha)
    if (sha) return schluesselVonKennung(GETEILT_RAUM, sha, name)
  }
  return ""
}

/*
 * Die Paare [Kennung oder Adresse, Eintrag] des Gemeinschaftsvorrats, danach
 * die Summen, die dieser Browser fuer diese Welt selbst gemerkt hat (MO-218:
 * ohne Schreibrecht geheilt, also ohne Welteintrag). Die Welt steht vorn.
 */
function gespeicherterVorrat() {
  const paare = []
  try { paare.push(...Object.entries(game.settings.get(MODULE_ID, SETTING.offlineGeteilt) || {})) }
  catch (_) { /* nicht lesbar, dann nur der Browservermerk */ }
  try {
    const welt = String(game.world?.id || "")
    for (const [k, w] of Object.entries(game.settings.get(MODULE_ID, SETTING.offlineGesehen) || {})) {
      if (pruefsummeOderLeer(w?.[welt])) paare.push([k, { sha: w[welt] }])
    }
  } catch (_) { /* nicht lesbar, dann nur die Welt */ }
  return paare
}

/**
 * Die Lesehuelle: `vMatch` und bei Schalter AN ohne Treffer der Rueckfall
 * oben. Gelesen wird der Vorrat erst bei diesem Fehlversuch.
 */
async function vMatchLesen(store, url, opts, an = GETEILTER_VORRAT_AN) {
  const hit = await store.match(vorratsSchluesselBei(url, an), opts)
  // Ein nicht gehaltener Treffer (etwa vom Streamen vor dem Umschalten) darf
  // die gehaltene Kopie nicht verdecken; ohne sie bleibt es bei ihm.
  if (!an || hit?.headers.get(KEEP_HEADER)) return hit
  const schluessel = gehaltenerGeteilterSchluessel(url, gespeicherterVorrat)
  if (!schluessel) return hit
  const geteilt = await store.match(schluessel, opts)
  return geteilt?.headers.get(KEEP_HEADER) ? geteilt : hit
}

/**
 * Eine Abweisung des Tors, einmal je Release und Variante gemeldet.
 *
 * Das Tor beantwortet ein fehlendes Recht mit 200 und einem durchsichtigen
 * Pixel, damit Foundry kein Warndreieck ueber die Szene legt und keine
 * Wiederholungslawine ausloest. Sichtbar wird es nur ueber `X-Beneos-Denied`,
 * und deshalb gehoert eine Meldung dazu.
 *
 * Aber nur eine. Gesperrt ist nie eine einzelne Datei, sondern das Release; bei
 * einer Szene mit Overlays waeren das zwanzig gelbe Zeilen fuer einen einzigen
 * Sachverhalt. Ein Foundry-Nutzer, der sein Konsolenlog durchsieht, liest
 * zwanzig gelbe Zeilen als zwanzig Fehler seines Moduls.
 *
 * Der Schluessel ist Release und Variante aus der Adresse, denn genau daran
 * haengt das Recht. Die Zaehlung laeuft trotzdem ueber jede Datei weiter, sie
 * steht in `diagnose()`.
 */
const abgewiesen = new Map()

/**
 * Worunter eine Meldung gesammelt wird: Release und, wo es eine gibt, Variante.
 *
 * Bis zum 05.11.2026 stand hier und bei der Offline-Meldung je eine eigene
 * Zerlegung der Adresse, beide auf `/a/` zugeschnitten. Eine Kreatur liegt
 * unter `/c/` und waere in beiden unter "unbekannt" gelandet, also WAEREN ALLE
 * KREATUREN ZUSAMMEN EINE EINZIGE MELDUNG GEWESEN, und zwar dieselbe wie die
 * jeder unlesbaren Adresse. Beide fragen jetzt `zerlegeAdresse`, die als
 * Gegenstueck zu `assetUrl` ohnehin beide Formen kennen muss.
 */
export function sammelSchluessel(url) {
  const t = zerlegeAdresse(url)
  if (!t) return "unbekannt"
  // Im geteilten Raum haengt das Recht seit T-056 am Traeger, nicht an der
  // Pruefsumme: zwei Dateien einer abgelaufenen Karte sind EINE Meldung.
  if (t.traeger) return `${t.traeger.release}/${t.traeger.variant}`
  return t.variant ? `${t.release}/${t.variant}` : t.release
}

function meldeAbweisung(url) {
  const schluessel = sammelSchluessel(url)

  const zahl = (abgewiesen.get(schluessel) || 0) + 1
  abgewiesen.set(schluessel, zahl)
  if (zahl > 1) return
  console.warn(`Beneos Stream | Das Tor liefert fuer ${schluessel} kein Material. `
    + "Meist ist die Mitgliedschaft oder die Miete abgelaufen. "
    + "Weitere Dateien desselben Releases werden nicht mehr einzeln gemeldet.")
}

function istVideo(url) {
  return /\.(webm|mp4|m4v|ogv)(\?|$)/i.test(String(url))
}

const ERSATZ_VIDEO = "Beneos: the animated maps of {name} are not available right now, "
  + "so this scene shows its still picture. Usually the membership or the rental has expired."

/**
 * Worunter der Hinweis fuer ein abgewiesenes Video schon gefallen ist.
 *
 * Eine EIGENE Menge, und nicht der Zaehler aus `meldeAbweisung`. Der zaehlt
 * jede abgewiesene Datei desselben Releases, Bilder eingeschlossen. Wird ein
 * Bild zuerst abgewiesen, steht der Zaehler schon auf 1, und ein spaeter
 * abgewiesenes Video derselben Karte kaeme nie bis zur Meldung. Die Bilder
 * brauchen sie auch nicht, sie haben das Ersatzbild, das "kein Zugang" sagt.
 * Das Video hat nichts: es faellt still auf das Standbild zurueck.
 */
const videoGemeldet = new Set()

/**
 * Einmal je Release und Sitzung sagen, dass die Bewegung fehlt.
 *
 * Betreiberentscheid 07.11.2026 zu OP-PRJ-186, Weg 2. Gemessen am 06.11.2026
 * in TC-PRJ-STR-031: bei abgewiesenem Video steht die Szene vollstaendig, 4
 * von 4 Kacheln, und die Videokachel traegt das Standbild in 3840x2160. Das
 * ist ein gutes Verhalten und bleibt. Was fehlte, war die Erklaerung: der
 * Kunde sah eine unbewegte Karte und hielt das Modul fuer defekt oder die
 * Karte fuer das, was er gekauft hat.
 *
 * Nur die Spielleitung bekommt ihn. Der Schluessel steht als Pfadstueck in der
 * Szene, alle Clients fragen also mit demselben, und abgelaufen ist die
 * Mitgliedschaft des Kontos, an dem die Welt haengt. Ein Mitspieler koennte
 * daran nichts aendern.
 *
 * Gesammelt wird nach Release und Variante, dieselbe Stelle wie die
 * Konsolenzeile. Eine Szene mit zwanzig Overlays ergibt damit einen Hinweis
 * und nicht zwanzig.
 */
function meldeVideoAbweisung(url) {
  if (!istVideo(url)) return
  if (!game?.user?.isGM) return
  const schluessel = sammelSchluessel(url)
  if (videoGemeldet.has(schluessel)) return
  videoGemeldet.add(schluessel)
  let satz = ERSATZ_VIDEO.replace("{name}", schluessel)
  try {
    const t = game.i18n?.format?.("BENEOS.Stream.Denied.Video", { name: schluessel })
    if (t && t !== "BENEOS.Stream.Denied.Video") satz = t
  } catch (_) { /* faellt auf den Ersatztext zurueck */ }
  try {
    ui.notifications?.warn(satz)
    // Die allgemeine Meldung "nicht im Zugang" entfaellt danach (E3, stre-T-166).
    merkeVideoToast()
  } catch (_) { /* ohne Oberflaeche bleibt die Konsolenzeile */ }
}

/**
 * Ohne Verbindung wird gar nicht erst gefragt.
 *
 * TC-PRJ-STR-001, durchgefallen am 25.08.2026: bei gesperrtem Netz startete die
 * Welt vollstaendig, aber die Konsole trug **65 Fehler und 9 Warnungen**, alle
 * aus der Szene, die beim Start schon aktiv war. Jede davon ist eine Zeile, die
 * der Browser schreibt, sobald eine Anfrage scheitert, und die kein Modulcode
 * nachtraeglich verschlucken kann: der `fetch`-Ersatz sitzt hinter dem
 * Ereignis, und ein Service Worker liesse sich unterhalb `/modules/` nicht
 * registrieren.
 *
 * Die einzige Stelle, an der die Zeile verhindert werden kann, liegt also
 * davor: nicht anfragen. Steht der Zustand auf `offline`, antwortet der Ersatz
 * selbst, mit demselben Mittel, das auch das Tor bei fehlendem Recht benutzt,
 * einem durchsichtigen Bildpunkt. PIXI bekommt eine gueltige Antwort, malt
 * kein Gefahrensymbol und wiederholt nichts.
 *
 * `unbekannt` genuegt dafuer ausdruecklich NICHT. Nur eine gemessene Abwesenheit
 * rechtfertigt es, eine Anfrage zu unterschlagen; im Zweifel wird gefragt.
 */
const PIXEL = Uint8Array.from(atob(
  "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
), c => c.charCodeAt(0))

/**
 * Kann ein durchsichtiger Bildpunkt diese Anfrage sinnvoll ersetzen?
 *
 * Nur dort, wo der Aufrufer ein Bild oder ein Video erwartet. Klang steht
 * bewusst nicht in der Liste: den holt ein `<audio>`-Element, das hier nie
 * vorbeikommt, und ein Bild waere fuer es genauso unverstaendlich wie ein
 * Bild fuer einen JSON-Leser.
 */
function istMedium(url) {
  return /\.(webp|png|jpe?g|gif|svg|webm|mp4|ogv)(\?|$)/i.test(String(url))
}

/* --------------------------------------------------------- Ersatzbilder -- */

/**
 * Das Ersatzbild, und warum es hier entsteht und nicht in der Oberflaeche.
 *
 * Eine Abweisung am Tor ist HTTP 200 mit einem durchsichtigen GIF von 42 Byte.
 * Das ist ein GUELTIGES Bild: Foundry zeichnet es, PIXI meldet keinen Fehler,
 * die Konsole bleibt still. Der Spielleiter sieht ein leeres Feld und haelt
 * das Modul fuer defekt. Fuer den Bildpunkt, den diese Schicht bei bekanntem
 * Offline selbst liefert, gilt dasselbe.
 *
 * Die Ersatzantwort entsteht deshalb HIER und nicht je Fenster. Diese Schicht
 * kennt die Bildart nicht, also deckt sie jede Flaeche ab, auch jede
 * kuenftige: Leinwand, Journalseite, Klappkarte, Karte ohne Standbild. Ein
 * Ersatzbild je Oberflaeche waere genau die Bauart, die beim naechsten
 * Fenster vergessen wird.
 *
 * ZWEI URSACHEN, ZWEI BILDER. Ein einziges Bild fuer beides macht jeden
 * Supportfall unaufloesbar: "offline" heisst warten, "kein Zugang" heisst
 * klaeren.
 *
 * NUR BILDER, NICHT VIDEO. Ein Video bekommt weiter den Bildpunkt. PIXI waehlt
 * seinen Ladeweg nach der Endung der ADRESSE und nicht nach dem Inhalt der
 * Antwort, ein WebP landete also im Videoweg. Das waere ein Fehler dort, wo
 * heute nur nichts zu sehen ist. Aus demselben Grund bekommt eine .svg kein
 * WebP, sondern ein durchsichtiges SVG (stre-T-760, siehe `istBild`).
 *
 * NICHT IN DEN VORRAT. Ein Platzhalter im Speicher sieht bei der Abnahme
 * richtig aus und macht den Ausfall danach dauerhaft. Die Ersatzantwort traegt
 * deshalb genau die Kopfzeile ihrer Ursache (`x-beneos-offline` oder
 * `x-beneos-denied`), und `toStore` weist beide schon heute ab. Es ist kein
 * neuer Riegel noetig, nur der vorhandene, und das ist Absicht: ein zweiter
 * Riegel koennte einzeln vergessen werden.
 */
const ERSATZ_PFAD = `modules/${MODULE_ID}/ui/beneos_stream_`

/**
 * Das Seitenverhaeltnis folgt der Rolle im Dateinamen.
 *
 * Die wirkliche Groesse der ausgefallenen Datei steht im Manifest
 * beziehungsweise in der Posenliste, und beide sind hier nicht zur Hand: diese
 * Funktion laeuft auch dann, wenn gerade gar nichts zu holen ist. Die Rolle
 * steht dagegen in jeder Beneos-Adresse, weil die Namensregel
 * `<kennung>-<n>-<rolle>.webp` der Liefervertrag ist.
 *
 * Unbekanntes bekommt das Breitbild. Das deckt die Karten ab, und eine Karte
 * ist der haeufigste Fall, der hier ankommt.
 *
 * VERDECKUNGSEBENEN BEKOMMEN KEIN BILD, sondern "durchsichtig" (stre-T-961).
 * Eine Overlay- oder Dachkachel (`-ol`, `-roof`) liegt auf elevation 10 oder
 * 20 ueber den Figuren und ist oft so gross wie die Szene. Foundry streckt die
 * Textur auf die Kachel (tile.mjs `_refreshMesh`, `mesh.resize`), das
 * Journalbild laege also gestreckt ueber Karte und Figuren. Die Karte selbst
 * zeigt das Video, die Verdeckungsebene fehlt ohne sie nur als Verdeckung.
 * Gezaehlt in den 4K-Release-Zips am 16.12.2026: 495 Kacheln `-ol.webp`,
 * 40 verdeckende Kacheln `-roof.webp`, 1 Kachel `_ol.webm`; die geht als Video
 * ohnehin an den Bildpunkt und nicht hierher.
 * Aussen vor bleiben, weil kein Name sie traegt: Bedienelemente mit Verdeckung
 * (`ui` 716, `text` 709, `compas` 657, `play` 58) und nummerierte Ebenen
 * (`-1` bis `-14`, meist Verdeckungsmodus 4).
 * Die Regel gilt auch fuer Kacheln ohne Verdeckung (gezaehlt 470 Nennungen
 * gegen 69 verdeckende): sie bleiben Ueberlagerungen, und ohne sie zeigt die
 * Karte nur keine Baumkronen oder Daecher. `occlusion.mode` sieht der Abruf
 * nicht. Eine Oberflaeche bekommt statt "durchsichtig" das Journalbild, siehe
 * `ersatzAntwort` (31 Journalnennungen).
 */
function ersatzForm(url) {
  const pfad = String(url).split("?")[0].toLowerCase()
  if (/[-_](ol|roof)\.(webp|png|jpe?g)$/.test(pfad)) return "durchsichtig"
  if (/-journal\.(webp|png|jpe?g)$/.test(pfad)) return "journal"
  if (/[-_](front|back|card)\.(webp|png|jpe?g)$/.test(pfad)) return "card"
  if (/[-_](token|top|avatar|icon)\.(webp|png|jpe?g)$/.test(pfad)) return "token"
  return "journal"
}

/**
 * Bekommt diese Adresse ein Ersatzbild? An dieser einen Regel haengen alle
 * vier Stellen, an denen ein Ersatz entsteht (Abweisung, Netzfehler, bekannt
 * offline, Merken fuer stre-T-222).
 *
 * SVG GEHOERT DAZU (stre-T-760). Ohne Ersatz kam bei Abweisung der GIF-
 * Bildpunkt des Tores durch, und offline flog der Fehler weiter. Der
 * SVG-Lader von PIXI liest den Rumpf als Text und meldete "Invalid Asset",
 * gemessen 21 Mal fuer die Kartensymbole unter map_assets/icons/. Welches
 * Format der Ersatz hat, entscheidet `ersatzAntwort` nach der Endung.
 */
function istBild(url) {
  return /\.(webp|png|jpe?g|svg)(\?|$)/i.test(String(url))
}

function istSvg(url) {
  return /\.svg(\?|$)/i.test(String(url))
}

/**
 * Der Ersatz fuer eine .svg: ein durchsichtiges SVG von einem Bildpunkt.
 * Ein WebP ginge hier nicht, denn PIXI waehlt den Lader nach der Endung der
 * Adresse und liest eine .svg als Text. Dieselbe Form wie der Platzhalter in
 * stream-html.mjs.
 */
const ERSATZ_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'

/**
 * Der unveraenderte Abruf, festgehalten beim Einbau des Ersatzes.
 *
 * Das Ersatzbild liegt im Modul und damit auf dem Foundry-Server, nicht am
 * Tor; `ours()` wuerde es also ohnehin durchlassen. Die eigene Kopie steht
 * hier trotzdem, damit diese Stelle nicht davon abhaengt, dass das morgen noch
 * so ist.
 */
let urspruenglicherAbruf = null

/**
 * Der Abruf am Vorrat vorbei, fuer eine Probe, die das Tor selbst fragen muss.
 *
 * Gebraucht von der Umstellung einer Bestandswelt (stre-T-064): ihre
 * Leseprobe soll belegen, dass das Tor die Datei HEUTE ausliefert. Ueber den
 * Ersatz antwortete der Vorrat, und `cache: "no-store"` wirkt nur auf den
 * Browser (siehe oben bei `/health`). Ohne eingebauten Ersatz ist es der
 * gewoehnliche fetch.
 */
export function abrufAmVorratVorbei() {
  return urspruenglicherAbruf || globalThis.fetch.bind(globalThis)
}

/**
 * Die Adresse einer Moduldatei, mit dem Routenpraefix.
 *
 * `foundry.utils.getRoute()` ist noetig, weil eine Installation unter einem
 * Unterpfad laufen kann und die Forge es immer tut. Drei HEAD-Proben im
 * Bestand bilden ihre Adressen ohne diesen Schritt und sind dort genau deshalb
 * defekt; der Fehler wird hier nicht wiederholt.
 */
function moduldatei(pfad) {
  try { return foundry.utils.getRoute(`/${pfad}`) } catch (_) { return `/${pfad}` }
}

/**
 * Die Bytes je Ursache und Form, einmal je Sitzung geholt.
 *
 * Gespeichert wird das VERSPRECHEN und nicht das Ergebnis. Fuenfzig Tokens
 * ohne Recht kommen gleichzeitig an; mit dem Ergebnis als Schluessel stuenden
 * fuenfzig Abrufe derselben Datei nebeneinander, bevor der erste fertig ist.
 */
const ersatzVorrat = new Map()

function ersatzBytes(ursache, form) {
  const schluessel = `${ursache}/${form}`
  let liegt = ersatzVorrat.get(schluessel)
  if (liegt) return liegt
  liegt = (async () => {
    const holen = urspruenglicherAbruf || globalThis.fetch
    const antwort = await holen(moduldatei(`${ERSATZ_PFAD}${ursache}_${form}.webp`))
    if (!antwort.ok) throw new Error(`HTTP ${antwort.status}`)
    return await antwort.arrayBuffer()
  })()
  // Ein Fehlschlag darf sich nicht festsetzen: sonst bliebe das Ersatzbild bis
  // zum Neuladen der Welt aus, weil ein einziger misslungener Abruf im Vorrat
  // steht und jedem weiteren Versuch im Weg liegt.
  liegt.catch(() => { ersatzVorrat.delete(schluessel) })
  ersatzVorrat.set(schluessel, liegt)
  return liegt
}

let ersatzFehlerGemeldet = false

/**
 * Die Antwort, die der Kunde statt des leeren Feldes bekommt.
 *
 * `ursache` ist `offline` oder `denied`, und sie bestimmt beides: das Bild und
 * die Kopfzeile, an der der Vorrat die Antwort abweist.
 *
 * `init` entscheidet bei einer .svg ueber das Format: PIXI liest sie als Text
 * und braucht ein SVG, die Oberflaeche (stream-bilder.mjs) laesst nur Bildarten
 * ohne image/svg+xml durch und bekommt deshalb das WebP-Ersatzbild; ein img
 * erkennt das Format am Inhalt.
 */
async function ersatzAntwort(url, ursache, init = undefined) {
  const kopf = {
    "Content-Type": "image/webp",
    "x-beneos-ersatz": ursache,
    [ursache === "offline" ? "x-beneos-offline" : "x-beneos-denied"]: "1",
  }
  // stre-T-760: dieselben Kopfzeilen der Ursache, damit `toStore` auch diese
  // Antwort abweist; nur Rumpf und Inhaltstyp folgen der Endung.
  if (istSvg(url) && !fuerOberflaeche(init)) {
    return new Response(ERSATZ_SVG, { status: 200, headers: { ...kopf, "Content-Type": "image/svg+xml" } })
  }
  const form = ersatzForm(url)
  // stre-T-961: eine Verdeckungsebene bekommt auf der Leinwand den
  // durchsichtigen Bildpunkt, mit den Kopfzeilen der Ursache, damit `toStore`
  // ihn ebenso abweist. Eine Oberflaeche (Journal, Blatt) zeigt dasselbe Bild
  // als <img> und bekommt das Journalbild, ein leeres Feld waere dort falsch.
  if (form === "durchsichtig" && !fuerOberflaeche(init)) {
    return new Response(PIXEL, { status: 200, headers: { ...kopf, "Content-Type": "image/gif" } })
  }
  try {
    const bytes = await ersatzBytes(ursache, form === "durchsichtig" ? "journal" : form)
    return new Response(bytes, { status: 200, headers: kopf })
  } catch (err) {
    // Faellt das Ersatzbild selbst aus, bleibt es beim Bildpunkt. Eine Ausnahme
    // waere hier schlimmer als ein leeres Feld: PIXI malt dann sein
    // Gefahrensymbol ueber die Szene und versucht es sofort wieder.
    if (!ersatzFehlerGemeldet) {
      ersatzFehlerGemeldet = true
      console.warn("Beneos Stream | Ersatzbild nicht ladbar, es bleibt beim "
        + `durchsichtigen Bildpunkt: ${String(err).slice(0, 120)}`)
    }
    return new Response(PIXEL, {
      status: 200,
      headers: { ...kopf, "Content-Type": "image/gif" },
    })
  }
}

/**
 * Kommt der Abruf aus der Oberflaeche (Blatt, Journal, Chat)? Die setzt
 * `{ beneosOberflaeche: true }`; ihr Bild liegt nicht in PIXI (stre-T-222).
 */
function fuerOberflaeche(init) {
  return init?.beneosOberflaeche === true
}

async function offlineAntwort(url, init = undefined) {
  meldeOffline(url)
  // Die Konsolenzeile darueber bleibt `debug`. In Worten sagt es seit
  // stre-T-166 die Meldestelle, einmal je Sitzung und jedem Client.
  meldeAusfall("offline", url)
  count("offline", url)

  // Steuerdateien bekommen KEINEN Bildpunkt, sondern einen ehrlichen Fehler.
  //
  // Der Bildpunkt ist fuer Bilder und Videos richtig: PIXI bekommt eine
  // gueltige Antwort und malt kein Gefahrensymbol. Fuer ein Manifest oder ein
  // Szenendokument ist er falsch, denn der Aufrufer will JSON lesen und
  // bekommt Bytes, die keines sind.
  //
  // Gemessen am 27.08.2026 in TC-PRJ-STR-041: eine Installation ohne Netz
  // scheiterte mit der Meldung
  //   `Failed to execute 'json' on 'Response': Unexpected token 'G', "GIF89a`
  // und damit an einer Zeichenkette, die niemand deuten kann. Der Kunde liest
  // dort einen Programmfehler, wo er "keine Verbindung" lesen muesste.
  //
  // 503 ist der richtige Status: der Dienst ist vorhanden und gerade nicht
  // erreichbar. Der Rumpf ist JSON, damit ein Aufrufer, der `json()` ruft,
  // eine lesbare Antwort bekommt statt einer zweiten Ausnahme.
  //
  // Entschieden wird nach dem, was der Bildpunkt ERSETZEN kann, und nicht nach
  // `isControl`. Das deckt nur Manifest und Szenendokumente; der Katalog liegt
  // auf `/catalog/<schluessel>` und traegt gar keine Endung, waere also durch
  // das Raster gefallen. Umgekehrt gilt: ein Bildpunkt hilft nur dort, wo ein
  // Bild erwartet wird. Im Zweifel scheitert die Anfrage lesbar, statt Bytes zu
  // liefern, die niemand deuten kann.
  if (!istMedium(url)) {
    return new Response(JSON.stringify({ error: "offline", detail: "no connection to the gate" }), {
      status: 503,
      headers: { "Content-Type": "application/json", "x-beneos-offline": "1" },
    })
  }

  // Ein Bild bekommt das Ersatzbild, alles andere Medium den Bildpunkt.
  //
  // Die Trennung ist nicht Geschmack: PIXI waehlt seinen Ladeweg nach der
  // Endung der Adresse. Ein WebP als Antwort auf `.webm` ginge in den
  // Videoweg und scheiterte dort.
  if (istBild(url)) return await ersatzAntwort(url, "offline", init)

  return new Response(PIXEL, {
    status: 200,
    headers: { "Content-Type": "image/gif", "x-beneos-offline": "1" },
  })
}

/**
 * Einmal je Release, nicht je Datei. Dieselbe Begruendung wie bei
 * `meldeAbweisung`: eine Szene mit Overlays erzeugte sonst zwanzig Zeilen fuer
 * einen einzigen Sachverhalt.
 */
const offlineGemeldet = new Map()

function meldeOffline(url) {
  const schluessel = sammelSchluessel(url)
  const zahl = (offlineGemeldet.get(schluessel) || 0) + 1
  offlineGemeldet.set(schluessel, zahl)
  if (zahl > 1) return
  // `debug`, nicht `warn`: die fehlende Verbindung ist ein Zustand der Welt und
  // kein Fehler des Moduls, und der Kunde erfaehrt sie ueber die Szenenwache in
  // Worten. Das Konsolenlog bleibt sauber, wie es die Vorgabe vom 24.08.2026
  // verlangt.
  console.debug(`Beneos Stream | keine Verbindung, ${schluessel} wird nicht `
    + "angefordert. Weitere Dateien desselben Releases werden nicht mehr "
    + "einzeln vermerkt.")
}

/**
 * Der letzte Ausfall des Browserspeichers, oder null. Siehe `openStore`.
 */
let speicherAusfall = null

/**
 * Der Vorrat, oder null, wenn der Browser ihn nicht hergibt.
 *
 * WARUM DER FEHLER NICHT MEHR STILL VERSCHWINDET
 *
 * Bis zum 31.08.2026 stand hier ein leeres `catch`. Faellt der Speicher des
 * Ursprungs aus, laeuft das Modul dann dauerhaft ohne Vorrat weiter: kein
 * Offline-Betrieb, keine gehaltenen Karten, und jede Szene wird bei jedem
 * Anschauen neu ueber die Leitung geholt. Weder Konsole noch Oberflaeche
 * sagten dazu ein Wort.
 *
 * Genau das ist an diesem Tag im Pruefstand eingetreten. In der V14-App gab
 * `caches.open` dreimal hintereinander `UnknownError: Failed to execute 'open'
 * on 'CacheStorage': Unexpected internal error`, `indexedDB.open` ebenfalls,
 * und `navigator.storage.estimate()` warf beim Rechnen. Ursache war ein
 * beschaedigtes Chromium-Profil, nicht die App: dieselbe App auf demselben
 * Ursprung mit frischem Profil meldete 2,6 TB freies Kontingent. Von aussen
 * sah der Betrieb normal aus, und der Betreiber meldete ausdruecklich "keine
 * Fehlermeldungen im Log".
 *
 * `warn`, nicht `debug`: anders als eine fehlende Verbindung ist das kein
 * Zustand der Welt, sondern ein Ausfall, der von allein nicht zurueckgeht.
 * Gemeldet wird trotzdem nur beim ersten Mal, denn diese Funktion liegt auf
 * jedem Abrufweg und wuerde das Protokoll sonst fluten.
 *
 * Erholt sich der Speicher, faellt der Vermerk weg. Das ist Absicht: die
 * Oberflaeche soll den Hinweis dann nicht weiter zeigen.
 */
async function openStore() {
  try {
    const store = await caches.open(CACHE_NAME)
    speicherAusfall = null
    return store
  } catch (fehler) {
    count("store:unavailable")
    if (!speicherAusfall) {
      speicherAusfall = {
        name: String(fehler?.name || "Fehler"),
        text: String(fehler?.message || fehler).slice(0, 200),
        seit: Date.now(),
      }
      console.warn("Beneos Stream | Der Browser gibt seinen Speicher nicht her: "
        + `${speicherAusfall.name}, ${speicherAusfall.text}. `
        + "Offline-Betrieb und gehaltene Karten stehen damit nicht zur Verfuegung, "
        + "und jede Szene wird bei jedem Anschauen neu geholt. Haeufigste Ursache "
        + "ist ein beschaedigtes Browserprofil.")
    }
    return null
  }
}

/**
 * Der Stand des Speicherausfalls, fuer Oberflaeche und Diagnose.
 *
 * Getrennt von `diagnose()`, weil der Offline-Reiter ihn bei jedem Zeichnen
 * braucht und die Diagnose einen ganzen Zaehlersatz kopiert.
 */
export function speicherAusfallStand() {
  return speicherAusfall ? { ...speicherAusfall } : null
}

/**
 * Kann der Browser gerade etwas dauerhaft halten? Fuer die Offline-Zusage.
 *
 * Die Zusage bucht beim Tor Kontingent. Haelt der Speicher nichts, gibt
 * `offlineHalten` ein Ergebnis voller Nullen zurueck, und das sah bis
 * stre-T-145 aus wie Erfolg: die Karte wurde eingetragen und das Kontingent
 * belegt, ohne dass eine Datei lag.
 *
 * Gefragt wird frisch und nicht ueber `speicherAusfallStand()`. Der Vermerk
 * entsteht erst beim ersten gescheiterten Zugriff und faellt erst beim
 * naechsten gelungenen weg; vorher waere er leer, nachher veraltet.
 */
export async function speicherBereit() {
  if (!localCacheEnabled()) return false
  return Boolean(await openStore())
}

/**
 * Die Adressen aller Dateien, die den Dauerstempel tragen.
 *
 * `offlineBestand()` zaehlt sie nur. Fuer den Abgleich gegen die Zusagenliste
 * braucht es die Adressen selbst, sonst laesst sich nicht sagen, welche
 * gehaltene Datei zu keiner Zusage mehr gehoert.
 */
export async function gehalteneAdressen() {
  const raus = []
  try {
    const store = await openStore()
    if (!store) return raus
    for (const anfrage of await store.keys()) {
      const hit = await store.match(anfrage)
      if (!hit?.headers.get(KEEP_HEADER)) continue
      // Nach aussen gehen die Toradresse von heute UND, seit stre-T-081, der
      // Vorratsschluessel: verglichen und geloest wird ueber ihn, denn eine
      // geteilte Datei ohne bekannten Traeger hat keine Toradresse.
      raus.push({
        url: adresseAusSchluessel(anfrage.url),
        schluessel: anfrage.url,
        bytes: Number(hit.headers.get("content-length") || 0),
      })
    }
  } catch (_) { /* melde, was gefunden wurde */ }
  return raus
}

/**
 * `keep` setzt den Dauerstempel; ohne ihn bleibt ein vorhandener stehen, weil
 * `new Headers(response.headers)` ihn mitnimmt. Entfernt wird er nur an einer
 * einzigen Stelle, in `offlineFreigeben`, und das ist Absicht: ein
 * versehentliches Ueberschreiben soll nicht stillschweigend eine Zusage
 * zuruecknehmen.
 */
function stamped(response, keep = false) {
  const headers = new Headers(response.headers)
  headers.set(STAMP_HEADER, String(Date.now()))
  if (keep) headers.set(KEEP_HEADER, "1")
  return response.blob().then((body) => new Response(body, {
    status: response.status, statusText: response.statusText, headers,
  }))
}

function fresh(hit) {
  // Der Dauerstempel schlaegt die Frist. Alles Weitere, von `fromStore` ueber
  // `alleImSpeicher` bis zur Szenenwache, haengt an dieser einen Zeile.
  if (hit.headers.get(KEEP_HEADER)) return true
  const stamp = Number(hit.headers.get(STAMP_HEADER) || 0)
  return stamp > 0 && (Date.now() - stamp) < TTL_MS
}

/**
 * Look the request up without regard for the query part.
 *
 * The address itself is permanent, but a future signature or cache buster would
 * land in the query. Ignoring it means such a change costs nothing, instead of
 * discarding the whole store.
 */
async function fromStore(store, url, an = GETEILTER_VORRAT_AN, veraltet = null) {
  try {
    const hit = await vMatchLesen(store, url, { ignoreSearch: true }, an)
    if (!hit) return null
    if (!fresh(hit)) {
      await vDelete(store, url, { ignoreSearch: true })
      return null
    }
    // Veraltet heisst nicht geloescht. Der Eintrag bleibt liegen, bis ein
    // Netzabruf ihn ersetzt: scheitert der, ist er das Einzige, was die Karte
    // zeigen kann. Der Aufrufer bekommt ihn ueber `veraltet` fuer genau diesen
    // Rueckfall und fuer den Dauerstempel.
    if (vorratVeraltet(hit, url, an)) {
      if (veraltet) veraltet.hit = hit
      return null
    }
    return hit
  } catch (_) { /* a broken store must never break the canvas */ }
  return null
}

/**
 * Weicht dieser Eintrag vom geladenen Manifest ab? Nur mit Verbindung.
 *
 * Drei Antworten auf "nein", jede mit Absicht:
 *   - ohne Verbindung: das Gehaltene ist dann das Einzige, was es gibt;
 *   - ohne bekannte Pruefsumme fuer die Adresse (kein Manifest geladen, eine
 *     `/s/`-Adresse, die ihre Pruefsumme im Pfad traegt): es gibt nichts zu
 *     vergleichen, und ein Raten liesse den Vorrat leerlaufen;
 *   - gleiche Pruefsumme.
 * Ein Eintrag ohne Kopfzeile bei bekannter Pruefsumme ist veraltet: er stammt
 * von vor MO-103 und wird einmal neu geholt.
 *
 * Bei Schalter AN liegt eine geteilte Datei unter `geteilt/<sha>/<name>`, und
 * dieser Schluessel wird aus der Pruefsumme des Manifests gebildet. Ein Treffer
 * darunter ist also schon durch den Schluessel aktuell.
 */
function vorratVeraltet(hit, url, an = GETEILTER_VORRAT_AN) {
  if (isOffline()) return false
  const adresse = ohneAbfrage(url)
  const erwartet = shaZuAdresse.get(adresse)
  if (!erwartet) return false
  const t = zerlegeAdresse(adresse)
  if (t && geteilterDreiklang(adresse, t, an)) return false
  return hit.headers.get(SHA_HEADER) !== erwartet
}

/**
 * Die Netzadresse mit `v=<sha12>` (MO-103, Teil ii).
 *
 * Das Tor liefert Assets mit 24 Stunden Browserfrist aus. Der Vorrat des
 * Moduls ist damit nicht die einzige Stelle, an der alte Bytes liegen: der
 * Browser beantwortet denselben Abruf aus seinem eigenen Zwischenspeicher. Das
 * `v` aendert seinen Schluessel, sobald das Manifest eine andere Pruefsumme
 * fuehrt. Das Tor baut seine Ursprungsadresse fuer Assets ohne Abfrageteil
 * (`fromOrigin`), der Kantenspeicher teilt sich dadurch nicht.
 *
 * Nur hier, am Netzabruf. Szenendokumente, Vorratsschluessel und Meldungen
 * behalten die Adresse ohne `v`. Steuerdateien bringen ihre eigene
 * Abfrage mit und bleiben unberuehrt.
 */
function mitStandAbfrage(leitung, url) {
  if (isControl(url)) return leitung
  const sha = shaZuAdresse.get(ohneAbfrage(url))
  if (!sha) return leitung
  const s = String(leitung)
  const i = s.indexOf("?")
  const kopf = i < 0 ? s : s.slice(0, i)
  const teile = i < 0 ? [] : s.slice(i + 1).split("&").filter((p) => p && !p.startsWith("v="))
  teile.push(`v=${sha.slice(0, 12)}`)
  return `${kopf}?${teile.join("&")}`
}

/* --------------------------------------------------- gleicher Inhalt ------ */

/**
 * Dieselbe Datei unter einer anderen Adresse finden.
 *
 * WAS DAS LOEST
 *
 * Ein Release liefert seine Dateien unter `/a/<schluessel>/<release>/<variante>/<pfad>`
 * aus. Zwei Releases derselben Kampagne teilen sich oft dieselben Bytes, vor
 * allem Tonspuren: gemessen am 2026-09-01 ueber 286 Manifeste sind es 11,95 GB
 * innerhalb eines Releases und weitere 4,45 GB darueber hinaus. Aus Kundensicht
 * 6,4 Prozent im Mittel, in einer Kampagnenfamilie aber 40 bis 52 Prozent.
 *
 * Seit dem 2026-09-01 ZAEHLT das Tor solche Bytes nur einmal (Bauform C, erste
 * Haelfte). Der VERKEHR lief unveraendert weiter: oeffnet die Gruppe eine Szene
 * aus Release B, holt der Browser die 10-MB-Tonspur erneut, obwohl sie unter
 * der Adresse von Release A schon im Speicher liegt. Der Speicher fuehrt seine
 * Eintraege unter der vollen Adresse, und die traegt Release und Variante.
 *
 * WARUM EIN VERZEICHNIS UND KEINE INHALTSADRESSIERUNG
 *
 * Ein inhaltsadressierter Auslieferungsweg gab es bis zum 2026-08-23, und er ist
 * gestrichen worden: er war der einzige Schritt, der den Gesamtbestand kennen
 * musste, und damit der einzige Grund, warum ein Release nicht fuer sich allein
 * aufbereitbar war. Diese Entscheidung bleibt unangetastet. Die Adressen
 * aendern sich nicht, kein Release muss ein anderes kennen; nur der Klient
 * merkt sich nebenbei, welche Adressen denselben Inhalt tragen.
 *
 * WOHER DIE PRUEFSUMMEN KOMMEN
 *
 * Aus den Manifesten, die das Modul ohnehin laedt. Jeder Eintrag traegt seit
 * Schema 3 ein `sha256`. Gemeldet wird von `loadStreamManifest`, der einzigen
 * Stelle, ueber die ein Manifest in dieses Modul gelangt.
 *
 * WAS BEWUSST NICHT PASSIERT
 *
 * Der Treffer wird NICHT unter der angefragten Adresse abgelegt. Sonst laege
 * die Datei doppelt und der Gewinn waere weg. Wer sie dauerhaft haelt, geht
 * ueber `offlineHalten`, und das legt sie absichtlich unter ihrer eigenen
 * Adresse ab: die Szenenwache und der Vorratsbestand fragen je Adresse, und ein
 * Umbau dieser Buchfuehrung ist eine eigene Aufgabe mit eigener Messreihe.
 * Gespart wird hier der Verkehr, nicht der Platz.
 */
const shaZuAdresse = new Map()   // Adresse ohne Abfrageteil -> sha256
const adressenZuSha = new Map()  // sha256 -> Set der Adressen
// Adresse ohne Abfrageteil -> Bytes, aus demselben Manifesteintrag wie die sha
// (stre-T-1122). Nur Adressen, die auch in `shaZuAdresse` stehen, also unter
// demselben Deckel.
const groesseZuAdresse = new Map()
// `release|variant` jedes Manifests, das in dieser Sitzung geladen wurde, auch
// jenseits des Deckels. Fuer den Manifestvorrang im Rueckfall (stre-T-175).
const manifestGeladen = new Set()

/**
 * Traeger, die das Tor in dieser Sitzung fuer `/s/` abgewiesen hat, als
 * `release|variant` (stre-T-173). `geteilteAdresse` ueberspringt sie, solange
 * ein anderer Traeger bekannt ist.
 *
 * Nur eine Abweisung einer `/s/`-Adresse zaehlt. Eine Abweisung unter `/a/`
 * sagt nichts ueber den geteilten Raum: das Tor prueft `/s/` mit eigenem
 * Releasebezug am Manifest (T-052), und eine Gleichsetzung waere geraten.
 * Gilt fuer die Sitzung, wie die Meldung einer Abweisung auch.
 */
const abgewieseneTraeger = new Set()

function merkeTraegerAbweisung(url) {
  const t = zerlegeAdresse(String(url || "").replace(/[?#].*$/, ""))
  if (t?.raum !== "geteilt" || !t.traeger) return false
  abgewieseneTraeger.add(`${t.traeger.release}|${t.traeger.variant}`)
  return true
}

/**
 * Die `/s/`-Adresse, die nach einer Abweisung von `url` an die Reihe kaeme,
 * oder "" (stre-T-173). Gerechnet, BEVOR abgerufen wird, und ohne die
 * Sitzungsmenge zu veraendern: `offlineHalten` muss vor dem Abruf wissen, ob
 * eine Abweisung endgueltig waere.
 *
 * Nur ein Traeger, der in dieser Sitzung noch nicht abgewiesen wurde und
 * dessen Adresse in `versucht` (Adressen ohne Abfrageteil) noch fehlt. Mit
 * einem einzigen Traeger ist die Antwort also immer "".
 */
function ausweichTraeger(url, versucht) {
  const roh = ohneAbfrage(url)
  const t = zerlegeAdresse(roh)
  if (t?.raum !== "geteilt" || !t.traeger) return ""
  const ohne = new Set(abgewieseneTraeger).add(`${t.traeger.release}|${t.traeger.variant}`)
  const a = geteilteAdresse(t.variant, t.pfad, adressenZuSha.get(t.variant), ohne)
  const ta = zerlegeAdresse(a)?.traeger
  if (!a || !ta || ohne.has(`${ta.release}|${ta.variant}`)) return ""
  if (a === roh || versucht?.has(a) || !ours(a)) return ""
  return a
}

/**
 * `/s/`-Adressen (ohne Abfrageteil), die `offlineHalten` gerade abruft und
 * fuer die ein weiterer Traeger bereitsteht (stre-T-173, Kalt-Review
 * cab0a2e). Weist das Tor eine davon ab, schweigt der Abweisungszweig des
 * Abrufersatzes gegenueber dem Kunden: keine Konsolenzeile, kein Hinweis,
 * kein Kartenschild. Die Abweisung ist dann nicht endgueltig, und eine
 * Meldung "nicht im Zugang" fuer eine Datei, die gleich darauf ueber den
 * naechsten Traeger gehalten wird, waere falsch. Gezaehlt und an das Tor
 * berichtet wird sie trotzdem, denn abgewiesen wurde sie wirklich.
 */
const leiserVersuch = new Set()

/**
 * Deckel gegen unbegrenztes Wachstum.
 *
 * Ein grosses Paket traegt einige tausend Eintraege, und eine Sitzung kann viele
 * Manifeste laden. Der Deckel ist keine Genauigkeitsfrage: wird er erreicht,
 * findet der Nachschlag seltener etwas, und die Datei wird geholt wie vorher.
 * Ein voller Speicher darf niemals schlechter sein als gar keiner.
 */
const VERZEICHNIS_DECKEL = 20000
let deckelGemeldet = false

/**
 * Der Abfrageteil faellt weg, genau wie bei `store.match(..., ignoreSearch)`.
 * Sonst waere `datei.webm?t=1` ein anderer Schluessel als `datei.webm`.
 */
function ohneAbfrage(url) {
  const s = String(url || "")
  const i = s.indexOf("?")
  return i < 0 ? s : s.slice(0, i)
}

/**
 * Adressen und ihre Pruefsummen melden. Wird von `loadStreamManifest` gerufen.
 *
 * @param {Array<[string, string, number?]>} paare Adresse, sha256 und, wenn
 *   bekannt, die Bytes desselben Manifesteintrags (stre-T-1122).
 */
export function merkePruefsummen(paare) {
  if (!Array.isArray(paare)) return 0
  // Vor dem Deckel: welches Manifest geladen ist, gilt auch ohne Platz im
  // Verzeichnis (Kalt-Review stre-T-175).
  for (const paar of paare) {
    const t = Array.isArray(paar) ? zerlegeAdresse(ohneAbfrage(paar[0])) : null
    if (t) manifestGeladen.add(`${t.release}|${t.variant}`)
  }
  let neu = 0
  for (const paar of paare) {
    if (!Array.isArray(paar) || paar.length < 2) continue
    const adresse = ohneAbfrage(paar[0])
    const sha = String(paar[1] || "").toLowerCase()
    // Die Formpruefung ist keine Zierde. Ein leeres oder verstuemmeltes Feld
    // wuerde sonst alle Dateien ohne Pruefsumme zu einer einzigen Klasse
    // zusammenfassen, und der Nachschlag lieferte fremde Bytes aus.
    if (!adresse || !/^[a-f0-9]{64}$/.test(sha)) continue
    // DIE GROESSE GEHOERT ZUR SHA (stre-T-1122). Eine neue sha ohne Groesse
    // loescht die alte: die gehoerte zu einer anderen Datei.
    const groesse = Number(paar[2])
    const mitGroesse = Number.isInteger(groesse) && groesse > 0
    if (shaZuAdresse.get(adresse) === sha) {
      if (mitGroesse) groesseZuAdresse.set(adresse, groesse)
      continue
    }
    if (shaZuAdresse.size >= VERZEICHNIS_DECKEL) {
      if (!deckelGemeldet) {
        deckelGemeldet = true
        console.log(`Beneos Stream | Pruefsummenverzeichnis voll bei ${VERZEICHNIS_DECKEL} Eintraegen, weitere werden nicht gemerkt`)
      }
      break
    }
    shaZuAdresse.set(adresse, sha)
    if (mitGroesse) groesseZuAdresse.set(adresse, groesse)
    else groesseZuAdresse.delete(adresse)
    let liste = adressenZuSha.get(sha)
    if (!liste) { liste = new Set(); adressenZuSha.set(sha, liste) }
    liste.add(adresse)
    neu++
  }
  return neu
}

/**
 * Interne Kopfzeilen abstreifen, bevor ein Treffer nach draussen geht.
 *
 * Der Treffer stammt aus dem Eintrag einer ANDEREN Adresse und traegt deren
 * Stempel, moeglicherweise auch deren Dauerstempel. Wer die Antwort danach
 * ablegt, etwa `prewarm` mit `keep = false`, wuerde den fremden Dauerstempel
 * mitkopieren: eine Datei waere dauerhaft gehalten, die niemand zugesagt hat,
 * und sie belegte stillschweigend das Kontingent des Kunden.
 */
async function ohneInterneKopfzeilen(hit) {
  const headers = new Headers(hit.headers)
  headers.delete(STAMP_HEADER)
  headers.delete(KEEP_HEADER)
  return new Response(await hit.blob(), {
    status: hit.status, statusText: hit.statusText, headers,
  })
}

/**
 * Liegt derselbe Inhalt unter einer anderen Adresse frisch im Speicher?
 *
 * Gibt `null` zurueck, wenn die Pruefsumme unbekannt ist, wenn keine zweite
 * Adresse sie traegt, oder wenn keine davon im Speicher liegt. In allen drei
 * Faellen laeuft der Abruf weiter wie bisher.
 */
async function ausGleichemInhalt(store, url) {
  const adresse = ohneAbfrage(url)
  const sha = shaZuAdresse.get(adresse)
  if (!sha) return null
  const kandidaten = adressenZuSha.get(sha)
  if (!kandidaten || kandidaten.size < 2) return null
  for (const andere of kandidaten) {
    if (andere === adresse) continue
    const hit = await fromStore(store, andere)
    // Eine Geschwisteradresse kann seit dem Ablegen ein Update bekommen haben;
    // das Verzeichnis vergisst ihre alte Pruefsumme nicht. Traegt der Eintrag
    // eine andere, ist es auch ohne Verbindung nicht derselbe Inhalt (MO-103).
    const seine = hit?.headers.get(SHA_HEADER)
    if (hit && (!seine || seine === sha)) return hit
  }
  return null
}

/** Nur fuer den Pruefstand: der Stand des Verzeichnisses. */
export function pruefsummenStand() {
  let mehrfach = 0
  for (const liste of adressenZuSha.values()) if (liste.size > 1) mehrfach++
  return { adressen: shaZuAdresse.size, pruefsummen: adressenZuSha.size, mehrfach, deckel: VERZEICHNIS_DECKEL }
}

/**
 * Liegen ALLE diese Adressen frisch im Speicher?
 *
 * Eine reine Frage, ohne Nebenwirkung: anders als `fromStore` loescht sie
 * nichts und holt keinen Rumpf. Sie beantwortet allein, ob eine Szene ohne
 * Leitung vollstaendig gezeichnet werden koennte.
 *
 * Gebraucht wird sie von der Szenenwache. Die lehnte bis zum 2026-08-28 jede
 * Szene mit Toradressen ab, sobald der Zustand `offline` war, auch wenn deren
 * Dateien laengst hier lagen. Gemessen an einer Szene, die Sekunden vorher noch
 * in 406 ms mit laufendem Video aufgebaut hatte: bei echtem Offline abgelehnt.
 * Das widerspricht dem Sinn der zehn Gigabyte.
 *
 * Bewusst streng: **eine** fehlende Datei genuegt fuer ein Nein. Eine halb
 * gezeichnete Szene ist schlechter als eine ehrliche Ablehnung, denn sie sieht
 * aus wie ein Fehler und nicht wie eine Ansage.
 */
export async function alleImSpeicher(urls) {
  return alleImSpeicherBei(urls, GETEILTER_VORRAT_AN)
}

async function alleImSpeicherBei(urls, an) {
  const liste = [...new Set((urls || []).filter(u => typeof u === "string" && ours(u)))]
  if (!liste.length) return false
  if (!localCacheEnabled()) return false
  const store = await openStore()
  if (!store) return false
  for (const url of liste) {
    try {
        const hit = await vMatchLesen(store, url, { ignoreSearch: true }, an)
        if (!hit || !fresh(hit)) return false
      } catch (_) { return false }
    }
    return true
  }

  /**
   * Wieviel Platz die gehaltenen Karten hoechstens belegen duerfen.
   *
   * Nicht alles: bliebe kein Raum fuer den laufenden Betrieb, koennte der
   * Spielleiter zwar dreissig Karten vorhalten, aber keine einunddreissigste
   * mehr ansehen, ohne dass etwas nachlaedt. Sieben Zehntel lassen bei einem
   * gemessenen Kontingent von rund 10 GB etwa 3 GB fuer den Alltag, und das ist
   * ein Vielfaches dessen, was eine Sitzung braucht.
   *
   * Exportiert seit stre-T-878: `kontingent()` in `stream-offline.mjs` nennt
   * den kleineren Wert aus sieben Gigabyte und diesem Anteil, damit die Leiste
   * nicht mehr verspricht, als dieser Deckel haelt.
   */
  export const KEEP_ANTEIL = 0.7

  /**
   * Was der Speicher gerade haelt, getrennt nach den beiden Arten.
   *
   * `estimate()` misst den ganzen Ursprung, also auch Foundrys eigene Ablagen.
   * Fuer die Frage "wieviel Raum habe ich noch" ist genau das richtig; fuer die
   * Frage "was kann ich raeumen" zaehlt allein der eigene Speicher, und der wird
   * hier durchgegangen.
   */
  export async function speicherLage() {
    const lage = { kontingent: 0, belegtGesamt: 0, gehalten: 0, wegwerf: 0, gehalteneDateien: 0, wegwerfDateien: 0 }
    try {
      const est = await navigator.storage?.estimate?.()
      if (est) { lage.kontingent = est.quota || 0; lage.belegtGesamt = est.usage || 0 }
      const store = await openStore()
      if (!store) return lage
      for (const anfrage of await store.keys()) {
        const hit = await store.match(anfrage)
        if (!hit) continue
        const bytes = Number(hit.headers.get("content-length") || 0)
        if (hit.headers.get(KEEP_HEADER)) { lage.gehalten += bytes; lage.gehalteneDateien++ }
        else { lage.wegwerf += bytes; lage.wegwerfDateien++ }
      }
    } catch (_) { /* melde, was gezaehlt wurde */ }
    return lage
  }

  /**
   * Platz schaffen, ohne eine einzige gehaltene Karte anzufassen.
   *
   * WARUM DAS NOETIG IST, UND ZWAR DRINGEND
   *
   * Der Speicher haelt zweierlei: dauerhaft gehaltene Karten und Wegwerfware aus
   * dem laufenden Betrieb. Bis zum 29.08.2026 gab es dafuer keine Regel. `put`
   * scheiterte bei vollem Speicher, der Fehler wurde stumm verschluckt, und die
   * Folge war die schlimmere von zwei moeglichen: wer sich vor einer Sitzung
   * durch genug Szenen geblaettert hatte, konnte **keine Karte mehr offline
   * nehmen**, ohne dass irgendetwas es ihm gesagt haette.
   *
   * Geraeumt wird nach Ablagezeitpunkt, aelteste zuerst. Das ist eine Naeherung
   * an "am laengsten nicht gebraucht" und bewusst gewaehlt: den Zeitpunkt bei
   * jedem Treffer fortzuschreiben hiesse, jede gelesene Datei neu abzulegen, und
   * das kostet bei einem Video mehr als es einbringt.
   *
   * Chrome raeumt bei echtem Speicherdruck uebrigens ganz anders, naemlich den
   * gesamten Ursprung auf einmal. Dagegen hilft diese Regel nicht, dagegen hilft
   * die Pruefung beim Weltstart.
   *
   * GEMESSEN am 2026-08-29 im Pruefstand V13, eine gehaltene Datei neben sechs
   * Stueck Wegwerfware, verlangt wurde die Haelfte von deren Gewicht:
   *
   *   vorher   1 gehalten (0,01 MB), 6 wegwerf (0,67 MB)
   *   nachher  1 gehalten (0,01 MB), 5 wegwerf (0,10 MB)
   *
   * Die gehaltene Datei blieb auch dann unangetastet, als in einem zweiten Lauf
   * mehr verlangt wurde, als die Wegwerfware ueberhaupt hergab: die Funktion gab
   * dann `false` zurueck, statt sich am Vorrat zu bedienen.
   *
   * BERICHTIGUNG vom 2026-08-31. Der Satz oben stimmt nur fuer die gehaltene
   * Ware. Die Wegwerfware war in diesem zweiten Lauf sehr wohl weg, und zwar
   * vollstaendig; geprueft worden war damals nur die Rueckgabe. Behoben durch
   * die Vorabsumme weiter unten.
   */
  export async function raumSchaffen(noetig) {
    if (!(noetig > 0)) return true
    const store = await openStore()
    if (!store) return false

    const wegwerf = []
    try {
      for (const anfrage of await store.keys()) {
        const hit = await store.match(anfrage)
        if (!hit || hit.headers.get(KEEP_HEADER)) continue
        wegwerf.push({
          url: anfrage.url,
          stamp: Number(hit.headers.get(STAMP_HEADER) || 0),
          bytes: Number(hit.headers.get("content-length") || 0),
        })
      }
    } catch (_) { return false }

    // Erst rechnen, dann raeumen.
    //
    // Bis zum 31.08.2026 lief die Schleife unten einfach los und hoerte auf,
    // wenn genug frei war ODER die Liste zu Ende ging. Reichte die Wegwerfware
    // nicht, war am Ende ALLES geloescht und die Rueckgabe trotzdem `false`.
    // Der Kunde bekam also eine Absage und hatte gleichzeitig seinen ganzen
    // Zwischenspeicher verloren, den er danach Stueck fuer Stueck neu holt.
    //
    // GEMESSEN am 2026-08-31 im Pruefstand V14: 8.310.380 Bytes Wegwerfware,
    // verlangt wurden 60.739.180. Rueckgabe `false`, Wegwerfware danach 0.
    // Die Messung vom 29.08. hatte nur die Rueckgabe geprueft und den Fall
    // deshalb als bestanden gefuehrt.
    //
    // Die Vorabsumme benutzt dieselbe Byte-Quelle wie die Schleife. Traegt ein
    // Eintrag keine Laengenangabe, zaehlt er hier mit null, aber er braechte in
    // der Schleife auch nichts ein: beide Seiten irren gleich, und der Irrtum
    // geht zur sicheren Seite, naemlich nicht raeumen.
    const gesamt = wegwerf.reduce((s, e) => s + e.bytes, 0)
    if (gesamt < noetig) {
      console.log(`Beneos Stream | Speicher: ${Math.round(gesamt / 1048576)} MB Wegwerfware `
        + `reichen nicht fuer ${Math.round(noetig / 1048576)} MB, nichts geraeumt`)
      return false
    }

    wegwerf.sort((a, b) => a.stamp - b.stamp)
    let frei = 0
    for (const e of wegwerf) {
      if (frei >= noetig) break
      try { await vDelete(store, e.url, { ignoreSearch: true }); frei += e.bytes } catch (_) { /* weiter */ }
    }
    if (frei > 0) console.log(`Beneos Stream | Speicher: ${Math.round(frei / 1048576)} MB Wegwerfware geraeumt`)
    return frei >= noetig
  }

  /**
   * Eine Antwort ablegen. Gibt `true` oder `false` zurueck, wie immer.
   *
   * WARUM DER GRUND UEBER EIN ARGUMENT KOMMT UND NICHT UEBER DIE RUECKGABE,
   * 2026-11-06 (OP-PRJ-185).
   *
   * Diese Funktion wird an fuenf Stellen als Bedingung gelesen, viermal in der
   * Form `if (await toStore(...))`. Gaebe sie im Fehlerfall eine Zeichenkette
   * statt `false` zurueck, waere jeder dieser fuenf Tests ab sofort WAHR, wenn
   * die Ablage scheitert, und ein voller Speicher wuerde als Erfolg gezaehlt.
   * Der Grund reist deshalb in einem Objekt mit, das der Aufrufer stellt und
   * das ihn nach dem Aufruf liest. Wer ihn nicht braucht, uebergibt nichts und
   * merkt von dieser Zeile nichts.
   *
   * Die Gruende sind absichtlich grob. Der Kunde kann genau einen davon selbst
   * beheben, naemlich `voll`, und nur diese Unterscheidung muss die Oberflaeche
   * tragen. `QuotaExceededError` gehoert dabei nicht in die Oberflaeche, die
   * Folge schon.
   */
  async function toStore(store, url, response, keep = false, befund = null) {
    const grund = (wert) => { if (befund) befund.grund = wert; return false }

    // A denied asset answers 200 with a placeholder pixel. Storing that would
    // freeze the denial in place for three days, long after the right returns.
    //
    // Dasselbe gilt fuer den Bildpunkt, den der Ersatz bei bekanntem Offline
    // selbst liefert. Er traegt `x-beneos-offline`, ist eine gueltige
    // 200-Antwort und waere ohne diese Zeile drei Tage lang der gespeicherte
    // Inhalt der Datei: die Verbindung kaeme zurueck, und der Kunde saehe
    // trotzdem eine leere Flaeche, bis der Eintrag verfaellt.
    if (response.headers.get("x-beneos-denied")) return grund("abgewiesen")
    if (!response.ok) return grund("abruf")
    if (response.headers.get("x-beneos-offline")) return grund("kein-netz")
    if (isControl(url)) return grund("steuerdatei")

    // Einmal in einen Rumpf lesen, statt zweimal zu klonen: ein zweiter Versuch
    // nach dem Raeumen braucht denselben Inhalt, und ein verbrauchter Rumpf
    // waere dann nicht mehr da.
    let daten, bytes
    try {
      // Die Pruefsumme nur fuer Bytes vom Netz (MO-103). Eine Antwort mit
      // Stempel kommt aus dem Vorrat, etwa wenn `offlineHalten` einen Treffer
      // neu stempelt, und behaelt, was sie traegt: wer ihr die Pruefsumme von
      // heute gaebe, erklaerte alte Bytes fuer aktuell.
      const vomNetz = !response.headers.get(STAMP_HEADER)
      const gestempelt = await stamped(response.clone(), keep)
      daten = await gestempelt.blob()
      bytes = daten.size
      // Unter einem geteilten Schluessel nur Bytes, deren sha256 der Schluessel
      // nennt (Nachtrag stre-T-056, Befund b). Sonst lesen alle Karten, die die
      // Datei teilen, den falschen Inhalt. Der Aufrufer bekommt seine Antwort
      // trotzdem, online bricht nichts; nur abgelegt wird nicht. Der Hinweis
      // nennt keinen Pfad.
      const soll = geteilteSollSumme(vorratsSchluessel(url))
      if (soll !== null && (await sha256Hex(daten)) !== soll) {
        console.warn("Beneos Stream | shared copy not stored, checksum mismatch")
        return grund("pruefsumme")
      }
      const kopf = new Headers(gestempelt.headers)
      if (vomNetz) {
        const sha = shaZuAdresse.get(ohneAbfrage(url))
        if (sha) kopf.set(SHA_HEADER, sha)
        else kopf.delete(SHA_HEADER)
      }
      const bauen = () => new Response(daten, { status: 200, headers: kopf })
      const abgelegt = async () => { if (keep) await kartenkopieLoesen(store, url); return true }
      try { await vPut(store, url, bauen()); return await abgelegt() } catch (_) { /* voll, gleich weiter */ }
      // Etwas Luft ueber den reinen Bedarf, damit nicht jede zweite Datei raeumt.
      if (!(await raumSchaffen(Math.max(bytes * 2, 32 * 1048576)))) return grund("voll")
      try { await vPut(store, url, bauen()) } catch (_) { return grund("voll") }
      return await abgelegt()
    } catch (_) { return grund("ablage") }
  }

  /**
   * Den Altbestand einmalig auf den Vorratsschluessel umziehen.
   *
   * Vor dem 03.09.2026 abgelegte Eintraege liegen unter ihrer Toradresse. Sie
   * einfach liegen zu lassen waere die schlechteste Wahl: der Lesepfad findet
   * sie nicht mehr, `speicherLage` zaehlt sie aber weiter gegen das Kontingent,
   * und der Kunde holt alles ein zweites Mal, waehrend die erste Fassung seinen
   * Platz belegt.
   *
   * ES WIRD EINZELN UMGEZOGEN, NICHT IN EINEM SCHWUNG. Je Eintrag erst ablegen,
   * dann loeschen. Der Mehrbedarf ist damit eine Datei und nicht der ganze
   * Vorrat; bei einem vollen Speicher scheitert sonst der erste `put` und der
   * Umzug bliebe auf halbem Weg stehen.
   *
   * Bricht der Umzug mittendrin ab, ist das kein Schaden: was umgezogen ist,
   * ist umgezogen, der Rest kommt beim naechsten Weltstart dran. Deshalb wird
   * die Ausnahme je Eintrag gefangen und nicht ueber der Schleife.
   */
  async function umzugAufVorratsSchluessel(store) {
    let umgezogen = 0, gescheitert = 0, bytes = 0
    try {
      for (const anfrage of await store.keys()) {
        const alt = anfrage.url
        const neu = vorratsSchluessel(alt)
        // Schon umgezogen, oder gar keine Toradresse: nichts zu tun.
        if (neu === alt) continue
        try {
          const hit = await store.match(anfrage)
          if (!hit) { await store.delete(anfrage); continue }
          const rumpf = await hit.blob()
          await store.put(neu, new Response(rumpf, {
            status: hit.status, statusText: hit.statusText, headers: new Headers(hit.headers),
          }))
          await store.delete(anfrage)
          umgezogen++
          bytes += rumpf.size
        } catch (_) { gescheitert++ }
      }
    } catch (_) { /* melde, was geschafft wurde */ }
    if (umgezogen || gescheitert) {
      console.log(`Beneos Stream | Vorrat: ${umgezogen} Eintrag/Eintraege auf den schluesselfreien Namen `
        + `umgezogen (${Math.round(bytes / 1048576)} MB), ${gescheitert} gescheitert`)
    }
    return { umgezogen, gescheitert, bytes }
  }

  /**
   * Die Konsole bekommt eine Huelle, die das Schluesselstueck herausnimmt.
   *
   * Der Anlass liegt NICHT im Modul. Gemessen am 05.11.2026 schreibt der Kern
   * jede geladene Textur als `Loaded <Adresse> (x%)`, fuenf Zeilen je
   * Szenenladung, und bei einer gestreamten Karte steht dort die vollstaendige
   * Toradresse samt Schluessel. Damit liegt er in jedem Screenshot der Konsole
   * und in jedem Fehlerbericht, den ein Kunde dem Support schickt.
   *
   * Die Anweisung lautete "Protokollstufe senken", und diesen Schalter gibt es
   * nicht: gemessen am 07.11.2026 ist die Zeile ein nackter `console.log` in
   * der privaten Methode `TextureLoader.#onProgress` (`foundry.mjs:84288`),
   * ohne Bedingung und ohne Feld in `CONFIG.debug.loader`, das sie erreicht.
   * Der einzige wirksame Schalter waere `displayProgress: false`, und
   * `loadSceneTextures` gibt ihn nicht durch. Bleibt die Huelle.
   *
   * Fuenf Kanaele und nicht zwei. Gemessen sind `console.log` und die
   * Schwesterzeile bei Fehlschlaegen; das Ziel ist aber, dass der Schluessel in
   * KEINER Konsolenausgabe steht, und der Preis dafuer ist eine
   * Teilstring-Probe je Aufruf.
   *
   * Nur Zeichenketten werden angefasst. Ein Objekt bleibt, wie es ist: wer es
   * in einen Text verwandelt, bekommt `[object Object]` und keine Adresse, und
   * wer eine Adresse in einem Objektfeld mitgibt, wird hier NICHT maskiert.
   * Das ist die bekannte Luecke dieser Huelle und steht so im Prueffall.
   *
   * Unbedingt, nicht an `streamEnabled()` und nicht am Modus. Eine Welt kann
   * ihren Schluessel erst nach dem `ready`-Haken bekommen, und bei Modus aus
   * laedt der Kern Toradressen direkt und schreibt sie mit Schluessel in die
   * Konsole (gemessen am 16.11.2026 in v14Stream, Modus aus: Zeilen "Loaded
   * <toradresse>" im Klartext). Die Maskierung kostet ohne Toradresse im Text
   * nur eine Teilstring-Probe. Deshalb baut `beneos-stream.mjs` sie im `init`
   * vor dem Modus-Riegel ein; `installStreamFetch` ruft sie zusaetzlich, der
   * zweite Aufruf tut nichts.
   */
  let konsoleGehuellt = false

  export function installKonsolenMaske() {
    if (konsoleGehuellt) return
    konsoleGehuellt = true
    for (const art of ["log", "warn", "info", "debug", "error"]) {
      const urspruenglich = console[art]
      if (typeof urspruenglich !== "function") continue
      console[art] = function (...args) {
        try {
          return urspruenglich.apply(console, args.map(
            (a) => (typeof a === "string" ? ohneSchluesselImText(a) : a)))
        } catch (_) {
          // Eine Huelle, die wirft, darf keine Ausgabe verschlucken.
          return urspruenglich.apply(console, args)
        }
      }
    }
  }

  export function installStreamFetch() {
    // Am Modus, nicht an streamEnabled(). Letzteres verlangt bereits einen
    // Schluessel, und den holt sich eine frisch eingeschaltete Welt erst im
    // ready-Hook. An streamEnabled() gehaengt liefe die erste Sitzung nach dem
    // Einschalten ganz ohne Speicher, und zwar stillschweigend.
    //
    // Nachruesten nach `ready` ist keine Loesung: gemessen am 22.08.2026 auf
    // Foundry 14.365 feuert `canvasReady` fuenf Millisekunden VOR `ready`, die
    // erste Szene ist dann laengst gezeichnet.
    //
    // Ohne Schluessel ist der Einbau untaetig, denn der Ersatz greift nur bei
    // Adressen auf dem Tor-Host, und ohne Schluessel steht keine solche Adresse
    // in einem Dokument.
    if (installed || !streamMode()) return
    installed = true

    // Vor allem anderen, damit auch die Zeilen dieses Einbaus schon maskiert
    // durchlaufen.
    installKonsolenMaske()

    // Images arrive through a worker thread unless this is off. See the file
    // comment: this is the condition, not a tuning knob.
    try {
      if (globalThis.PIXI?.loadTextures?.config) {
        PIXI.loadTextures.config.preferWorkers = false
      }
    } catch (_) { /* older PIXI, nothing to do */ }

    // Steuerdateien aus dem Vorrat raeumen, die eine frueher zu enge Fassung
    // von `isControl` dort abgelegt hat.
    //
    // Die Leseseite fragt `isControl` selbst ab, ein Altbestand wird also nicht
    // mehr ausgeliefert. Liegen bleibt er trotzdem, und `speicherLage` zaehlt
    // ihn als Wegwerfware: das Kontingent des Kunden waere um Eintraege
    // verkuerzt, die nie wieder jemand liest. Ohne diesen Schritt traegt jede
    // Bestandswelt ihren alten Katalog bis zum Ablauf der 72 Stunden mit.
    //
    // Bewusst ohne await: das Aufraeumen darf den Einbau des Ersatzes nicht
    // verzoegern, und es ist fuer die Richtigkeit nicht noetig.
    void (async () => {
      try {
        const store = await openStore()
        if (!store) return
        let geraeumt = 0
        for (const anfrage of await store.keys()) {
          if (!isControl(anfrage.url)) continue
          try { await store.delete(anfrage, { ignoreSearch: true }); geraeumt++ } catch (_) { /* weiter */ }
        }
        if (geraeumt) console.log(`Beneos Stream | Speicher: ${geraeumt} Steuerdatei(en) geraeumt, die dort nicht hingehoeren`)
        await umzugAufVorratsSchluessel(store)
      } catch (_) { /* ein kaputter Speicher darf den Einbau nicht aufhalten */ }
    })()

    const original = globalThis.fetch.bind(globalThis)
    // Fuer das Ersatzbild, das im Modul liegt und nie durch den Ersatz soll.
    urspruenglicherAbruf = original

    globalThis.fetch = async function beneosStreamFetch(input, init) {
      const roh = typeof input === "string" ? input : input?.url
      if (!roh || !ours(roh)) return original(input, init)
      // Innen gilt nur die Schluesselform (stre-T-124 Teil M): ein vorbereitetes
      // Feld kann ein Zeichen tragen, und Vorrat, Zusammenlegen, Zaehler,
      // Abweisungslisten und Meldungen sollen dieselbe Datei nicht zweimal
      // fuehren. Erst der Netzabruf unten setzt das Zeichen wieder ein.
      const url = schluesselAdresse(roh)

      // Der Berichtskanal geht am Ersatz vorbei.
      //
      // `/report` liegt auf demselben Host wie die Assets, lief also bisher durch
      // diese Funktion. Antwortet er einmal nicht mit 2xx, meldet der Fehlerkanal
      // seinen eigenen Fehlschlag an sich selbst und zaehlt ihn als Ausfall der
      // Auslieferung. Ein Melder, der sich selbst meldet, verfaelscht genau die
      // Zahl, fuer die er da ist.
      if (/\/report(\?|$)/.test(url)) return original(input, init)

      // DIE VERBINDUNGSPROBE GEHT AUS DEMSELBEN GRUND AM ERSATZ VORBEI.
      //
      // `/health` ist keine Datei, sondern die Frage, ob das Tor antwortet.
      // Sie lief bis zum 03.09.2026 durch diesen Ersatz und wurde damit wie ein
      // Asset behandelt: mit Zeitgrenze, mit Zaehler und mit einer Meldung an
      // den Kanal. GEMESSEN am 02.09.2026 ueber 72 Stunden: von 35 Meldungen
      // unter /reports waren **30** Zeitueberschreitungen dieser Probe waehrend
      // der absichtlichen Offline-Pruefungen.
      //
      // Eine gescheiterte Probe ist kein fehlendes Asset. Wer offline ist,
      // weiss es bereits, und der Verbindungswaechter fuehrt seine eigene
      // Buchfuehrung darueber. `probeOnce` bringt Zeitgrenze und Abbruch selbst
      // mit, braucht von hier also nichts.
      //
      // Es ist derselbe Satz wie beim Melder eine Zeile hoeher: eine Probe, die
      // ihren eigenen Fehlschlag meldet, verfaelscht genau die Zahl, fuer die
      // sie da ist.
      if (/\/health(\?|$)/.test(url)) return original(input, init)

      // Der Abruf des Sitzungszeichens (stre-T-124 Teil M) ist keine Datei und
      // traegt den Schluessel im Rumpf. Kein Vorrat, keine Zeitgrenze von hier,
      // keine Meldung; `zeichenHolen` bringt seine eigene Grenze mit.
      if (/^https?:\/\/[^/]+\/zeichen(\?|$)/.test(url)) return original(input, init)

      // In the measuring mode neither of the two applies, and both would falsify
      // the measurement. The store would answer the second run of a comparison
      // from the first one, and the per-file deadline is a streaming rule: it is
      // meant to keep a scene from parking on one slow video, while an install has
      // deadlines of its own that are sized to the file (installer 31-48) and must
      // be the same on both routes or the comparison measures this module.
      // NUR GET GEHT IN DEN SPEICHER, UND NUR GET KOMMT DARAUS.
      //
      // Bis zum 03.09.2026 fragte hier niemand nach dem Verfahren. Der Cache
      // Storage kennt nur GET: `store.put(<zeichenkette>, ...)` baut aus der
      // Adresse immer eine GET-Anfrage, wirft also nicht, sondern legt die
      // Antwort eines POST still unter einem GET-Schluessel ab. Danach konnte
      // ein spaeterer GET auf dieselbe Adresse die Antwort eines Schreibbefehls
      // bekommen.
      //
      // Ein POST ist ausserdem der falsche Kandidat fuer einen Speicher: er
      // aendert etwas, und die Antwort gilt fuer genau diesen einen Vorgang.
      // Gefunden zusammen mit dem Kontingent-Tor oben, das beide Verfahren
      // ueber dieselbe Adresse fuehrt.
      // `init` schlaegt die Anfrage, so wie `new Request(anfrage, init)` es tut.
      const verfahren = String(init?.method || (typeof input === "string" ? "" : input?.method) || "GET")
        .toUpperCase()
      const measuring = downloadMode()
      const store = (verfahren === "GET" && !measuring && localCacheEnabled() && !isControl(url))
        ? await openStore() : null
      // Ein veralteter Eintrag (MO-103): wird nicht ausgeliefert, bleibt aber
      // fuer den Rueckfall bei Netzfehler und fuer den Dauerstempel bekannt.
      const veraltet = {}
      if (store) {
        const hit = await fromStore(store, url, GETEILTER_VORRAT_AN, veraltet)
        if (hit) {
          count("store-hit")
          return hit.clone()
        }
        if (veraltet.hit) count("vorrat-veraltet")
        // Nichts unter DIESER Adresse. Liegt derselbe Inhalt unter einer
        // anderen? Siehe `ausGleichemInhalt`: zwei Releases derselben Kampagne
        // teilen sich vor allem ihre Tonspuren, und die Adresse traegt das
        // Release. Ohne diesen Schritt holt die zweite Karte eine 10-MB-Datei
        // erneut, die schon im Speicher liegt.
        //
        // Der Fehlschlag ist billig: ein Nachschlag im Speicher des Klienten
        // und hoechstens ein `store.match` je bekannter Geschwisteradresse.
        const gleich = await ausGleichemInhalt(store, url)
        if (gleich) {
          count("inhalt-hit")
          return await ohneInterneKopfzeilen(gleich)
        }
      }

      // Nach dem Speicher, vor allem anderen: was lokal liegt, wird auch ohne
      // Verbindung geliefert, und genau das ist der Sinn des Speichers. Erst wenn
      // es die Leitung braeuchte, entscheidet der Zustand.
      // stre-T-222: PIXI haelt das Ersatzbild fest; gemerkt, damit es bei der
      // Rueckkehr der Verbindung und beim naechsten Szenenaufbau verworfen
      // wird. Ein Abruf der Oberflaeche liegt nicht in PIXI und bleibt aussen
      // vor (siehe stream-ersatz-speicher.mjs).
      if (!measuring && isOffline() && istBild(url) && !fuerOberflaeche(init)) merkeErsatz(url)
      if (!measuring && isOffline()) return offlineAntwort(url, init)

      // Laeuft gerade der Abruf des Sitzungszeichens (Weltstart, Erneuerung),
      // wartet die Anfrage darauf, damit schon die erste Szene ohne Schluessel
      // laedt. Vor dem Platz und vor dem Budget: das Warten (hoechstens die
      // Zeitgrenze von `zeichenHolen`) belegt die Leitung nicht.
      await zeichenBereit()

      // Laeuft schon jemand fuer diese Adresse? Dann mitwarten statt zweimal
      // holen. Die Begruendung steht bei `gleicheAdresse` ganz oben.
      //
      // Im Messmodus nicht: dort soll jede Anfrage ihren eigenen Weg gehen,
      // sonst misst der Vergleich diese Zusammenlegung statt der Leitung.
      const kannWarten = !measuring && darfWarten(init)
      if (kannWarten) {
        const laeuft = gleicheAdresse.get(url)
        if (laeuft) {
          count("zusammengelegt")
          // Ein Fehlschlag des Ersten darf den Zweiten nicht mitreissen: er
          // versucht es dann selbst, und das ist genau richtig.
          try { await laeuft } catch (_) { /* der Erste ist gescheitert */ }
          if (store) {
            const hit = await fromStore(store, url)
            if (hit) { count("store-hit"); return hit.clone() }
            // Derselbe Nachschlag wie oben. Waehrend gewartet wurde, kann eine
            // Geschwisteradresse fertig geworden sein.
            const gleich = await ausGleichemInhalt(store, url)
            if (gleich) { count("inhalt-hit"); return await ohneInterneKopfzeilen(gleich) }
          }
          // Kein Speicher, oder der Erste hat nichts hinterlassen. Dann von
          // hier aus normal weiter, als haette es kein Warten gegeben.
        }
      }

      // Der eigene Lauf wird angemeldet, damit ein Zweiter ihn findet. Das
      // Versprechen traegt keinen Wert; es sagt nur "fertig". Abgemeldet wird
      // im `finally` ganz unten, damit kein Ausgang den Eintrag stehenlaesst:
      // ein liegengebliebener Eintrag liesse jede weitere Anfrage auf diese
      // Adresse fuer immer warten.
      let fertigMelden = () => {}
      if (kannWarten) {
        const eigenerLauf = new Promise(r => { fertigMelden = r })
        gleicheAdresse.set(url, eigenerLauf)
        // Der Wert wird nur entfernt, wenn er noch der eigene ist. Sonst
        // loeschte ein spaet zurueckkehrender erster Lauf den Eintrag eines
        // zweiten, der laengst selbst laeuft.
        fertigMelden = (urspruenglich => () => {
          if (gleicheAdresse.get(url) === eigenerLauf) gleicheAdresse.delete(url)
          urspruenglich()
        })(fertigMelden)
      }

      try {

      // Erst ab hier zaehlt eine Anfrage als Verkehr. Ein Speichertreffer belegt
      // die Leitung nicht und darf deshalb auch keinen Platz kosten; stuende der
      // Deckel davor, wartete eine Szene, die vollstaendig aus dem Speicher kommt,
      // auf Plaetze, die niemand braucht. Steuerdateien laufen bewusst mit: sie
      // sind klein, aber sie gehen ueber dieselbe Leitung.
      const deckel = measuring ? 0 : maxConcurrent()
      await slotHolen(deckel)
      let slotOffen = deckel > 0
      const slotWeg = () => { if (slotOffen) { slotOffen = false; slotFreigeben() } }

      // A budget of our own, because Foundry has none. `TextureLoader` sets no
      // deadline, PIXI hands the URL to a bare `fetch` without a signal, and
      // Foundry's own `fetchWithTimeout` is used nowhere on the asset path. The
      // budget follows the file type: a picture that takes half a minute is
      // broken, a video that takes two is merely large.
      //
      // The deadline deliberately outlives the `await` below. `fetch` resolves as
      // soon as the headers arrive, while PIXI then reads the body with `.blob()`
      // and a seventy-megabyte video spends almost all of its time in that second
      // half. A timer cleared on the header would guard the part that never
      // stalls and leave the part that does. Aborting a request whose body has
      // already been read is a no-op, so letting it run costs nothing.
      const controller = new AbortController()
      const budget = measuring ? 0 : budgetFor(url)
      inFlight.add(controller)
      const release = () => { inFlight.delete(controller) }
      const timer = budget > 0
        ? setTimeout(() => {
            try { controller.abort("timeout") } catch (_) { /* already settled */ }
            release()
            // Der Platz muss auch hier zurueck. Trifft der Abbruch den Rumpf,
            // feuert `flush` nie, und ohne diese Zeile haelt eine haengende
            // Anfrage ihren Platz bis zum Ende der Sitzung. Bei einem Deckel von
            // zwei genuegen zwei solche Anfragen, um die Szene stillzulegen.
            slotWeg()
          }, budget)
        : null

      // Gezaehlt wird am ABBRUCH, nicht erst im Fang darunter.
      //
      // Der Kommentar oben sagt richtig, dass der Zeitgeber das `await` ueberlebt,
      // weil `fetch` schon bei den Kopfzeilen auflöst und ein grosses Video seine
      // ganze Zeit im Lesen des Rumpfs verbringt. Genau daraus folgte aber ein
      // Loch: trifft der Abbruch den Rumpf, wird die Ablehnung in PIXI geworfen
      // und nicht hier, und der Fang unten sieht sie nie.
      //
      // Gemessen am 25.08.2026 als TC-PRJ-STR-022: Budget auf 10 Sekunden, Video
      // ueber eine gedrosselte Leitung. Der Abbruch fand statt, die Szene blieb
      // stehen, und `diagnose()` zaehlte NICHTS. Ein Kunde haette die Bewegung
      // verloren, ohne dass irgendwo eine Zahl davon wusste.
      let abbruchGezaehlt = false
      let bytesBisher = 0
      // Sobald der Rumpf durch ist, gibt es nichts mehr zu bewachen. Ohne diese
      // Sperre meldete jede erfolgreiche Anfrage nach Ablauf ihres Budgets eine
      // Zeitueberschreitung; siehe `rumpfBeobachten`.
      let fertig = false
      const zaehleAbbruch = () => {
        if (abbruchGezaehlt || fertig) return
        abbruchGezaehlt = true
        count("timeout", url)
        noteResult(false, "timeout")
        const wieweit = bytesBisher > 0
          ? `stalled after ${Math.round(bytesBisher / 1024)} KB`
          : "no answer"
        reportFailure({ url, reason: "timeout",
          detail: `${wieweit} within ${Math.round(budget / 1000)} s` })
      }
      const beenden = bytes => {
        if (fertig) return
        fertig = true
        bytesBisher = bytes
        if (timer) clearTimeout(timer)
        release()
        slotWeg()
      }
      // Nur das eigene Budget. Ein Abbruch der Leinwandaufsicht traegt den Grund
      // "draw-budget" und wird dort schon einmal gemeldet; ihn hier ein zweites
      // Mal zu zaehlen machte aus einem Vorfall zwei.
      controller.signal.addEventListener("abort", () => {
        if (controller.signal.reason === "timeout") zaehleAbbruch()
      }, { once: true })

      const callerSignal = init?.signal
      const signal = (callerSignal && AbortSignal.any)
        ? AbortSignal.any([callerSignal, controller.signal])
        : controller.signal

      // DAS SITZUNGSZEICHEN STATT DES SCHLUESSELS, NUR AN DIESER STELLE
      // (stre-T-124 Teil M). Vorrat, Zusammenlegen, Zaehler und Meldungen
      // oben und unten behalten die Adresse des Aufrufers; erst was ans Netz
      // geht, traegt das Zeichen. Auf das erste Zeichen wird weiter oben vor
      // dem Platz gewartet.
      const leitung = zeichenAdresse(url)
      // Dazu `v=<sha12>` gegen den Browserspeicher (MO-103), ebenfalls erst am
      // Netz und fuer den Rueckweg mit Schluessel genauso.
      const mitAdresse = (ohneStand) => {
        const adresse = mitStandAbfrage(ohneStand, url)
        return adresse === roh ? input
          : (typeof input === "string" || input instanceof URL) ? adresse : new Request(adresse, input)
      }

      let response
      try {
        response = await original(mitAdresse(leitung), { ...(init || {}), signal })
        // Das Tor kann das Zeichen nicht oeffnen (abgelaufen, rotiert): einmal
        // mit dem Schluessel, den das Tor unbegrenzt annimmt. Eine Abweisung
        // mit Zeichen schreibt am Tor nichts.
        if (istZeichenAdresse(leitung) && zeichenAbgewiesen(response)) {
          zeichenVerwerfen()
          const ohne = schluesselAdresse(leitung)
          if (ohne !== leitung) response = await original(mitAdresse(ohne), { ...(init || {}), signal })
        }
      } catch (err) {
        if (controller.signal.aborted) {
          // Erst zaehlen, dann beenden: `beenden` setzt die Sperre, die
          // `zaehleAbbruch` verstummen laesst, und hier ist der Abbruch echt.
          zaehleAbbruch()
          beenden(0)
          throw err
        }

        // EIN ABBRUCH DES AUFRUFERS IST KEIN VERBINDUNGSFEHLER.
        //
        // Foundry bricht eigene Ladevorgaenge ab, etwa beim Szenenwechsel
        // mitten im Zeichnen. Dieser Zweig zaehlte das bis zum 05.11.2026 als
        // `network` und meldete es dem Zustandsautomaten als Fehlschlag. Zwei
        // Szenenwechsel haetten damit eine Welt mit heiler Leitung auf
        // `offline` gestellt. Gezaehlt wird er weiter, damit er sichtbar
        // bleibt, aber nicht gewertet und nicht gemeldet.
        const fremderAbbruch = Boolean(callerSignal?.aborted) || err?.name === "AbortError"
        if (fremderAbbruch) {
          beenden(0)
          // Ohne Adresse: der Fehlerspeicher hat einen Deckel, und ein
          // Szenenwechsel bricht viele Abrufe auf einmal ab. Mit Adresse
          // haetten die Abbrueche die echten Fehlschlaege aus dem Speicher
          // gedraengt, fuer den er da ist.
          count("abbruch-fremd")
          throw err
        }

        beenden(0)
        count("network", url)
        noteResult(false, "network")
        reportFailure({ url, reason: "network", detail: String(err).slice(0, 200) })

        // Ein veralteter Eintrag ist besser als ein Ersatzbild (MO-103). Er
        // wurde nur verworfen, weil die Leitung Neueres versprach; haelt sie
        // das nicht, zeigt die Karte, was der Kunde schon hatte.
        if (veraltet.hit) {
          count("vorrat-veraltet-rueckfall")
          return veraltet.hit.clone()
        }

        // DER ERSTE AUSFALL IST DER, DEN NIEMAND SIEHT.
        //
        // Gemessen am 05.11.2026: ein Netzfehler ist weder eine Abweisung noch
        // ein bekannter Offline-Zustand, also flog er hier als Ausnahme
        // weiter. Der Zustandsautomat braucht zwei Fehlschlaege, bis
        // `isOffline()` traegt, und bis dahin bekam PIXI eine Ausnahme und die
        // Leinwand eine Flaeche von 0 mal 0 Bildpunkten. Das Ersatzbild, das
        // genau diesen Anblick verhindern soll, griff damit beim ERSTEN
        // Ausfall nicht, und der erste ist der, der beim Kunden ankommt.
        //
        // Nur Bilder, und nur ausserhalb des Messmodus: dieselbe Trennung wie
        // in `offlineAntwort` und aus denselben Gruenden. PIXI waehlt seinen
        // Ladeweg nach der Endung der Adresse, ein WebP auf eine `.webm`-Bitte
        // scheiterte also im Videoweg; eine Steuerdatei will JSON lesen; und
        // im Messmodus faelschte eine Ersatzantwort den Vergleich der Routen.
        //
        // Der Vorrat nimmt sie nicht auf: `ersatzAntwort` setzt
        // `x-beneos-offline`, und `toStore` weist das schon heute ab.
        if (!measuring && istBild(url)) {
          count("ersatz-netz")
          // stre-T-220: die Spielleitung erfaehrt es einmal je Szene in Worten.
          meldeAusfall("netz", url)
          // stre-T-222: siehe stream-ersatz-speicher.mjs.
          if (!fuerOberflaeche(init)) merkeErsatz(url)
          return await ersatzAntwort(url, "offline", init)
        }
        throw err
      }

      if (!response.ok) {
        count("status", url)
        // An answer with a status is proof the gate is reachable, whatever it
        // says. Counting it as a connection failure would put a world with one
        // expired release into permanent "offline".
        noteResult(true)
        reportFailure({ url, reason: "status", detail: String(response.status) })
      } else if (response.headers.get("x-beneos-denied")) {
        // The one failure mode nobody could see. A refusal answers 200 with a
        // transparent pixel, on purpose: an error would paint a hazard icon over
        // the scene and set off a burst of retries. But `response.ok` is then
        // true, so the branch above never fired, the store refused the placeholder
        // without saying so, and the tile simply rendered nothing. No hazard icon,
        // no console line, no report. A failure that leaves no trace cannot be
        // measured, and round three of the beta programme exists to measure it.
        count("denied", url)
        noteResult(true)
        // Eine Vorabfrage fragt nur, ob es die Datei gibt (`karteGibtEs`). Ihre
        // Ablehnung ist erwartet und kein Ausfall (stre-T-1460).
        const vorabfrage = init?.beneosVorabfrage === true
        if (!vorabfrage) reportFailure({ url, reason: "denied", detail: "placeholder returned" })
        // Eine abgewiesene `/s/`-Adresse sperrt ihren Traeger fuer diese
        // Sitzung, der Rueckweg nimmt danach den naechsten (stre-T-173).
        merkeTraegerAbweisung(url)
        // Steht fuer diese Adresse schon ein weiterer Traeger bereit, ist die
        // Abweisung nicht endgueltig, und die Meldungen darunter entfallen
        // (siehe `leiserVersuch`). Weist auch der letzte ab, meldet dessen
        // Abruf wie bisher.
        const endgueltig = !vorabfrage && !leiserVersuch.has(ohneAbfrage(url))
        // Einmal je Szene, nicht je Datei.
        //
        // Eine abgelaufene Miete sperrt nicht eine Datei, sondern das ganze
        // Release. Eine Zeile je abgewiesener Datei sind bei einer Szene mit
        // Overlays schnell zwanzig gelbe Zeilen fuer einen einzigen Sachverhalt,
        // und ein Foundry-Nutzer, der sein Log liest, haelt das fuer zwanzig
        // Fehler. Gesammelt wird nach Release und Variante, die beide in der
        // Adresse stehen.
        if (endgueltig) meldeAbweisung(url)

        // Und beim Video zusaetzlich einmal sichtbar, weil es sonst niemand
        // erfaehrt. Siehe die Begruendung an `meldeVideoAbweisung`.
        if (endgueltig) meldeVideoAbweisung(url)

        // Und einmal je Sitzung in Worten, fuer Token, Journal, Karte und
        // Klang gleich (stre-T-166). Nach dem Video-Hinweis, weil die
        // allgemeine Meldung entfaellt, wenn er schon kam (E3). Dieselbe
        // Adresse stellt das Kartenschild auf, wenn sie zur Szene gehoert.
        // Steuerdateien nicht: ein abgewiesenes Manifest meldet der Installer
        // selbst, und in der Welt fehlt dann nichts (Kalt-Review a9acf9e).
        if (endgueltig && !isControl(url)) meldeAusfall("denied", url)

        // Und hier endet die Abweisung, statt als leeres Feld weiterzureisen.
        //
        // Der Bildpunkt des Tors ist mit Absicht ein gueltiges Bild, damit kein
        // Gefahrensymbol ueber der Szene erscheint und keine
        // Wiederholungslawine startet. Genau deshalb sieht ihn niemand. Ab hier
        // bekommt der Kunde stattdessen das Bild, das "kein Zugang" sagt.
        //
        // `beenden(0)` muss hier selbst gerufen werden: die Stelle weiter unten,
        // die das sonst fuer jede Abweisung tut, wird durch die Rueckgabe
        // uebersprungen. Ohne sie liefe der Zeitgeber bis zum Budget durch und
        // meldete eine Zeitueberschreitung, die es nicht gab.
        //
        // Der Rumpf der Torantwort bleibt ungelesen, und das ist derselbe
        // Zustand wie bisher: auch PIXI hat ihn verworfen.
        if (istBild(url)) {
          beenden(0)
          // Den ungelesenen Rumpf ausdruecklich schliessen. Es sind 42 Byte,
          // aber bei fuenfzig abgewiesenen Tokens sind es fuenfzig offene
          // Stroeme, die auf den Aufraeumer warten.
          try { void response.body?.cancel() } catch (_) { /* egal */ }
          return await ersatzAntwort(url, "denied", init)
        }
      } else {
        count("ok")
        noteResult(true)
        // The number the whole delivery question turns on. A dense network of
        // nodes is worth nothing if every file is a miss, and for a catalogue this
        // long that is the case the moment the edge lifetime is short. Counted per
        // answer rather than reasoned about.
        const edge = response.headers.get("x-beneos-cache")
        if (edge) count(`edge:${edge.toLowerCase()}`)
        const fault = response.headers.get("x-beneos-fault")
        if (fault) {
          count(`fault:${fault}`, url)
          console.warn(`Beneos Stream | injected fault "${fault}": ${ohneSchluessel(url)}`)
        }
      }

      // Eine Antwort, die niemand auslesen wird, ist hier zu Ende.
      //
      // Die Kopplung an den Rumpf unten setzt voraus, dass ihn jemand liest: erst
      // dann feuert `flush` und beendet den Zeitgeber. Bei einer Fehlermeldung
      // oder einer Abweisung tut das niemand. PIXI verwirft die Antwort, der
      // Rumpf bleibt ungelesen, und der Zeitgeber laeuft bis zum Budget durch und
      // meldet eine Zeitueberschreitung, die es nicht gab.
      //
      // Gemessen am 27.08.2026 als TC-PRJ-STR-032 auf Foundry 13.351: bei
      // eingeschaltetem 404-Fehler zaehlte `diagnose()` **`status: 18` und
      // zugleich `timeout: 12`**. Dieselbe Fehlerklasse wie in 7ec22a1, nur eine
      // Ebene tiefer.
      if (!response.ok || response.headers.get("x-beneos-denied")) beenden(0)

      // Der Rumpf bekommt seine Aufsicht, und zwar fuer JEDEN Ausgang.
      //
      // Auch eine Antwort mit Fehlerstatus und auch eine Abweisung tragen einen
      // Rumpf, den irgendwer liest; ohne die Kopplung liefe deren Zeitgeber weiter
      // und meldete spaeter eine Zeitueberschreitung, die es nicht gab.
      //
      // Vor dem Speicher, damit `toStore` den beobachteten Rumpf klont und nicht
      // den urspruenglichen. Sonst haette der Klon einen eigenen, unbeobachteten
      // Strom, und `flush` feuerte erst, wenn PIXI seine Haelfte leergelesen hat.
      const beobachtet = rumpfBeobachten(response, beenden)
      if (response.ok && !response.headers.get("x-beneos-denied") && store) {
        // Ersetzt der Abruf einen gehaltenen Eintrag, bleibt die Zusage stehen:
        // die Netzantwort traegt keinen Dauerstempel, und ohne ihn verloere die
        // gehaltene Karte ihre neue Fassung nach 72 Stunden wieder (MO-103).
        await toStore(store, url, beobachtet, Boolean(veraltet.hit?.headers.get(KEEP_HEADER)))
      }
      return beobachtet
    } finally {
      // Immer, auch bei Fehler und Abbruch. Ein liegengebliebener Eintrag
      // liesse jede weitere Anfrage auf diese Adresse fuer immer warten.
      fertigMelden()
    }
  }
}

/**
 * What happened this session, per reason.
 *
 * Counting is not the same as reporting: a report is deduplicated per address
 * and batched to the gate, which is right for collecting an outage but useless
 * to a tester who needs to know whether a scene produced three failures or
 * three hundred.
 */
export function diagnose() {
  return {
    counts: { ...counts },
    failures: [...failures],
    reported: reportedSoFar(),
    // Ohne diese Zeile ist ein ausgefallener Browserspeicher aus der Diagnose
    // nicht zu erkennen. Er zeigt sich sonst nur als Fehlen von `store-hit`,
    // und das laesst sich von einem einfach leeren Vorrat nicht unterscheiden.
    speicherAusfall: speicherAusfallStand(),
  }
}

export function resetDiagnosis() {
  for (const key of Object.keys(counts)) delete counts[key]
  failures.length = 0
}

/** Pull a whole list of addresses into the store before anyone clicks. */
export async function prewarm(urls, onProgress) {
  if (!streamEnabled() || !localCacheEnabled()) return { warmed: 0, failed: 0 }
  const store = await openStore()
  if (!store) return { warmed: 0, failed: 0 }

  let warmed = 0, failed = 0
  for (const url of urls) {
    try {
      if (await fromStore(store, url)) { warmed++; onProgress?.(warmed + failed, urls.length); continue }
      const response = await fetch(url)
      // Seit dem 29.08.2026 sagt `toStore`, ob es wirklich abgelegt hat. Ein
      // voller Speicher zaehlte vorher als Erfolg.
      if (response.ok && await toStore(store, url, response)) warmed++
      else failed++
    } catch (_) { failed++ }
    onProgress?.(warmed + failed, urls.length)
  }
  return { warmed, failed }
}

/**
 * Diese Adressen dauerhaft vorhalten.
 *
 * Was schon liegt, bekommt nur den Stempel; was fehlt, wird geholt. Der
 * Fortschritt zaehlt Adressen, der Aufrufer rechnet ihn in Karten um, weil ein
 * Kunde in Karten denkt und nicht in Dateien.
 *
 * Abgewiesene und Ersatzantworten werden NICHT gehalten. Sie einzufrieren
 * hiesse, eine Ablehnung dauerhaft zu machen, und genau davor schuetzt sich
 * `toStore` seit jeher; hier gilt es aus demselben Grund und dauerhaft
 * schwerer.
 */
export async function offlineHalten(urls, onProgress) {
  const liste = [...new Set((urls || []).filter(u => typeof u === "string" && ours(u)))]
  // `gruende` zaehlt nach Ursache, `fehlgeschlagen` bleibt die Summe. Die Summe
  // ist der Vertrag nach aussen und wird an drei Stellen gelesen; die Aufteilung
  // ist die Zusatzangabe, aus der die Oberflaeche einen Satz baut (OP-PRJ-185).
  // `jeDatei` nennt die Bytes je gehaltener Adresse, wie der Aufrufer sie
  // uebergab (stre-T-839): Kreaturdateien stehen in keinem Manifest, ihre
  // Groesse kennt nur die Antwort, und ein Aufruf je Datei kostete je Datei
  // einen vollen Speicherdurchlauf in `speicherLage`.
  const ergebnis = { gehalten: 0, geholt: 0, fehlgeschlagen: 0, bytes: 0, deckelErreicht: false, gruende: {}, jeDatei: {} }
  const zaehlGrund = (g) => { const k = g || "unbekannt"; ergebnis.gruende[k] = (ergebnis.gruende[k] || 0) + 1 }
  if (!liste.length) return ergebnis
  // Das Netz unter allem, was Dateien haelt: Kreaturen nachziehen, Heilen beim
  // Weltstart und im Fenster, die API. In einer Download-Welt liest der Abruf
  // nicht aus dem Speicher (`measuring`), Gehaltenes wuerde nie gelesen
  // (stre-T-056 Teil D). Still, nur eine Zeile: diese Wege startet niemand
  // bewusst, der sichtbare Hinweis steht bei der Zusage.
  if (offlineVorratAus()) {
    ergebnis.downloadWelt = true
    console.log(`Beneos Stream | ${liste.length} Datei(en) nicht offline gehalten: Download-Betrieb`)
    return ergebnis
  }
  // `speicherAus` sagt, dass DIESER Aufruf nichts halten konnte. Ohne das Feld
  // sieht das Ergebnis voller Nullen aus wie Erfolg. Der modulweite Vermerk aus
  // `speicherAusfallStand()` taugt dafuer nicht: ihn setzt jeder gescheiterte
  // Zugriff, auch ein fremder, waehrend dieser Aufruf alles gehalten hat
  // (stre-T-145, Kalt-Review).
  if (!localCacheEnabled()) { ergebnis.speicherAus = true; return ergebnis }
  const store = await openStore()
  if (!store) { ergebnis.speicherAus = true; return ergebnis }

  // Der Deckel wird EINMAL vorab geprueft, nicht je Datei. Eine Karte halb zu
  // halten waere das schlechteste Ergebnis: sie belegt Platz und zeichnet
  // trotzdem nicht.
  const lage = await speicherLage()
  if (lage.kontingent > 0 && lage.gehalten >= lage.kontingent * KEEP_ANTEIL) {
    ergebnis.deckelErreicht = true
    return ergebnis
  }

  let fertig = 0
  // DAS HALTEREGISTER (stre-T-1123): die Welt beansprucht jede Datei VOR dem
  // ersten Stempel. Ein Stempel ohne Anspruch verliert die Datei beim
  // naechsten Weltstart einer anderen Welt, ein Anspruch ohne Stempel richtet
  // nichts an; bricht der Lauf ab (Neuladen, Weltwechsel), bleibt also nur die
  // harmlose Seite liegen (Kalt-Review stre-T-1123, B3). Am Ende gleicht
  // `halterAbschliessen` ab: der Schluessel jeder gelungenen Datei wird
  // nachgetragen, gebildet direkt nach ihrer Ablage, denn ein waehrenddessen
  // geladenes Manifest kann ihn aendern. Ein Anspruch, den erst dieser Aufruf
  // gestellt hat und dessen Datei nicht gelang, wird zurueckgenommen.
  // Liegt eine Datei schon mit Stempel, ohne dass das Register sie kannte, ist
  // sie Altbestand und bekommt die Altbestandsmarke (`altGefunden`).
  const vorab = await halterVorab(liste)
  const eingetragen = [], altGefunden = []
  for (const url of liste) {
    try {
      let hit = await vMatch(store, url, { ignoreSearch: true })
      // Ein abgelaufener Eintrag ohne Stempel ist kein Treffer, sondern Ballast.
      if (hit && !hit.headers.get(KEEP_HEADER) && !fresh(hit)) {
        await vDelete(store, url, { ignoreSearch: true })
        hit = null
      }
      // Ein veralteter Eintrag wird nicht zugesagt, sondern neu geholt
      // (MO-103). Er bleibt liegen, bis der Abruf ihn ersetzt.
      if (hit && vorratVeraltet(hit, url)) hit = null
      if (hit) {
        // Schon da, nur noch nicht zugesagt. Der Rumpf wird dabei nicht neu
        // geholt; `toStore` legt denselben Inhalt mit Stempel wieder ab.
        const hatteStempel = Boolean(hit.headers.get(KEEP_HEADER))
        if (!hatteStempel) await toStore(store, url, hit.clone(), true)
        ergebnis.gehalten++
        ergebnis.jeDatei[url] = Number(hit.headers.get("content-length") || 0)
        ergebnis.bytes += ergebnis.jeDatei[url]
        const k = halterSchluessel(url)
        eingetragen.push(k)
        if (hatteStempel && vorab.ohneEintrag.has(k)) altGefunden.push(k)
      } else {
        // `toStore` weist Ablehnungen und Ersatzantworten selbst ab und
        // schafft bei vollem Speicher Platz, indem es Wegwerfware raeumt.
        // Genau das fehlte bis zum 29.08.2026: ein voller Speicher liess das
        // Halten stillschweigend scheitern.
        //
        // EINE ABGEWIESENE `/s/`-ADRESSE BEKOMMT DEN NAECHSTEN TRAEGER
        // (stre-T-173). Der Traeger wird gemerkt, der Rueckweg aus dem
        // geteilten Schluessel nennt danach den naechsten, und abgelegt wird
        // unter demselben Schluessel. Jede Adresse hoechstens einmal, ohne
        // Abfrageteil verglichen; mit einem einzigen Traeger gibt es keinen
        // naechsten, und es bleibt bei einem Abruf wie vorher.
        //
        // Die Abweisung erkennt `toStore` an der Kopfzeile `x-beneos-denied`.
        // Im Download-Betrieb traegt sie die Torantwort selbst; im
        // Streaming-Betrieb laeuft der Abruf durch den Abrufersatz, und dessen
        // `ersatzAntwort` gibt sie mit. Faellt sie dort weg, ist der Rueckfall
        // im Streaming-Betrieb stumm (Pruefsatz stream-traeger-ersatz).
        //
        // Der naechste Traeger wird VOR dem Abruf bestimmt: steht einer
        // bereit, meldet der Abrufersatz eine Abweisung nicht dem Kunden
        // (`leiserVersuch`).
        let ziel = url, antwort, befund = {}, abgelegt = false
        const versucht = new Set()
        for (;;) {
          const roh = ohneAbfrage(ziel)
          versucht.add(roh)
          const naechste = ausweichTraeger(ziel, versucht)
          if (naechste) leiserVersuch.add(roh)
          try { antwort = await fetch(ziel) } finally { leiserVersuch.delete(roh) }
          befund = {}
          abgelegt = await toStore(store, ziel, antwort, true, befund)
          if (abgelegt || befund.grund !== "abgewiesen" || !merkeTraegerAbweisung(ziel) || !naechste) break
          ziel = naechste
        }
        if (abgelegt) {
          ergebnis.geholt++
          ergebnis.jeDatei[url] = Number(antwort.headers.get("content-length") || 0)
          ergebnis.bytes += ergebnis.jeDatei[url]
          eingetragen.push(halterSchluessel(url))
        } else {
          ergebnis.fehlgeschlagen++
          zaehlGrund(befund.grund)
        }
      }
      // Ein geworfener Abruf ist etwas anderes als eine abgelehnte Antwort:
      // dort gab es gar keine Antwort, also heisst der Grund `abruf` und nicht
      // `abgewiesen`.
    } catch (_) { ergebnis.fehlgeschlagen++; zaehlGrund("abruf") }
    onProgress?.(++fertig, liste.length)
  }
  await halterAbschliessen(eingetragen, vorab.neu, altGefunden)
  return ergebnis
}

/**
 * Die Zusage zuruecknehmen. Die Bytes bleiben zunaechst liegen.
 *
 * Der Zeitstempel wird dabei auf jetzt gesetzt, nicht der alte gelassen. Eine
 * monatelang gehaltene Datei waere sonst in derselben Sekunde abgelaufen, in
 * der ein Fehlgriff sie freigibt, und der Kunde muesste sie neu holen. So hat
 * er die gewoehnlichen 72 Stunden Puffer.
 */
/*
 * Nach dem gehaltenen Ablegen einer geteilten Datei die alte Kartenkopie
 * derselben Adresse loesen (Kalt-Review stre-T-056, B1). Sie stammt aus der
 * Zeit vor dem Schalter oder aus einer Sitzung ohne Manifest, und ihre Bytes
 * liegen jetzt unter dem geteilten Schluessel. Geloest heisst: der Dauerstempel
 * geht, die Datei bleibt bis zum naechsten Raeumen liegen. Wirft nie; ein
 * Fehler hier darf die gelungene Ablage nicht in einen Fehlschlag verwandeln.
 */
async function kartenkopieLoesen(store, url, an = GETEILTER_VORRAT_AN) {
  if (!an) return false
  try {
    const geteilt = vorratsSchluesselBei(url, an)
    const karte = vorratsSchluesselBei(url, false)
    if (!geteilt || geteilt === karte) return false
    const hit = await store.match(karte)
    if (!hit?.headers.get(KEEP_HEADER)) return false
    return (await offlineFreigeben([karte])).geloest > 0
  } catch (_) { return false }
}

/*
 * DAS HALTEREGISTER: WELCHE WELT DIESES BROWSERS HAELT WELCHE DATEI (stre-T-1123).
 *
 * Der Speicher gilt je Ursprung, also fuer alle Welten eines Foundry-Servers,
 * und sein Schluessel traegt mit Absicht keine Welt (inhaltsadressiert, siehe
 * `vorratsSchluessel`). Zusagenliste und Gemeinschaftsvorrat sind dagegen
 * Einstellungen der Welt, und eine Welt kann die einer anderen nicht lesen.
 * Bis stre-T-1123 loeste deshalb der Weltstart von B jede Datei, die A offline
 * hielt (`verwaisteLoesen`), und das Loesen einer Karte in B nahm A dieselbe
 * Datei, bei jedem Weltwechsel. Belegt mit den Rotproben T1 bis T3 und T8 in
 * stream-zusage.test.mjs.
 *
 * Form `{ <vorratsschluessel>: { <weltId>: <ms> } }` in einer client-Einstellung,
 * also im localStorage desselben Ursprungs, gebaut wie `offlineGesehen` in
 * stream-offline.mjs. Eingetragen wird beim Halten (`offlineHalten`) und beim
 * Weltstart fuer alles, was die Welt deckt (`halterAbgleich`). Den
 * Dauerstempel nimmt nur noch die letzte Welt, die eine Datei haelt.
 *
 * NICHT LESBAR heisst leer, wie bei `offlineGesehen`: dann gilt das Verhalten
 * von vor stre-T-1123. Ein Ausfall des Registers verliert keine Freigabe.
 *
 * GRENZE: Leert der Kunde die Websitedaten, sind Register und Speicher
 * zusammen weg. Wird nur der localStorage geleert, gilt fuer die liegenden
 * Dateien die Altbestandsregel unten.
 *
 * Ein Halteeintrag verfaellt (stre-T-1125, siehe `HALTER_FRIST_MS`): startet
 * eine Welt nie mehr (geloescht, vergessen), haelt ihr Eintrag die Datei nur
 * noch bis zum Ende der Frist.
 */

/**
 * DER VERFALL EINES HALTEEINTRAGS (stre-T-1125, Kalt-Review stre-T-1123 B2).
 *
 * Ein Eintrag traegt den Zeitpunkt, zu dem seine Welt die Datei zuletzt
 * beansprucht hat: beim Halten und bei jedem Weltstart. Ist er aelter als diese
 * Frist, haelt er nichts mehr, und die Datei folgt den uebrigen Welten. Haelt
 * keine sie, loest der naechste Weltstart einer anderen Welt sie.
 *
 * Betreiberentscheid 18.12.2026 (Auftrag orch-stre-1 AN-09:56:03): 30 Tage
 * ohne Weltstart, dieselbe Frist wie `ALTBESTAND_SCHONFRIST_MS`. Eine eigene
 * Konstante, denn die beiden Regeln sind verschieden begruendet und duerfen
 * getrennt wandern.
 */
const HALTER_FRIST_MS = 30 * 24 * 60 * 60 * 1000

/**
 * Haelt der Eintrag `v` einer Welt zum Zeitpunkt `jetzt` noch? `1` ist die Form
 * aus stre-T-1123, vor dem Verfall, ohne Zeitpunkt: sie haelt, bis der naechste
 * Weltstart ihr den Zeitpunkt dieses Starts gibt (`halterAbgleich`).
 */
function eintragHaelt(v, jetzt = Date.now()) {
  if (v === 1) return true
  const seit = Number(v)
  return Number.isFinite(seit) && seit > 1 && jetzt - seit < HALTER_FRIST_MS
}

/**
 * DIE ALTBESTANDSMARKE. Ein Schluessel, den das Register zum ersten Mal sieht,
 * waehrend die Datei schon mit Stempel liegt, ist Altbestand: gehalten vor dem
 * Register, oder von einer Welt, die seitdem nicht gestartet ist. Die Marke
 * traegt den Zeitpunkt dieses ersten Blicks. Sie steht NEBEN dem ersten
 * Anspruch einer Welt und bleibt dort, denn dieser Anspruch beweist nicht, dass
 * keine andere Welt dieselbe Datei aus der Zeit davor haelt (Kalt-Review
 * stre-T-1123 B4). Sie ist keine Welt: `weltHaeltNoch` ueberspringt sie
 * ausdruecklich, denn ihr Wert ist ein Zeitpunkt wie der eines Halteeintrags.
 */
const ALTBESTAND_SEIT = "~seit"

/**
 * DIE ALTBESTANDSREGEL, an genau dieser einen Stelle (stre-T-1123).
 *
 * Solange die Marke juenger ist als diese Frist, loest keine Welt die Datei;
 * eine Welt, die sie loslaesst, streicht nur sich selbst. Danach gilt die Marke
 * nicht mehr, und die Datei folgt allein den eingetragenen Welten. 0 hiesse
 * sofort loesen (Stand vor stre-T-1123), `Infinity` nie.
 *
 * Betreiberentscheid 18.12.2026 (Auftrag orch-stre-1 AN-09:48:52): 30 Tage.
 * In der Frist startet jede Welt, die der Kunde noch nutzt, mindestens einmal
 * und traegt ihren Anspruch ein.
 */
const ALTBESTAND_SCHONFRIST_MS = 30 * 24 * 60 * 60 * 1000

/** Schuetzt die Altbestandsmarke den Eintrag `w` zum Zeitpunkt `jetzt` noch? */
export function altbestandSchuetzt(w, jetzt = Date.now()) {
  const seit = Number(w?.[ALTBESTAND_SEIT] || 0)
  return seit > 0 && jetzt - seit < ALTBESTAND_SCHONFRIST_MS
}

const halterWelt = () => String(globalThis.game?.world?.id || "")
const halterSchluessel = url => ohneAbfrage(vorratsSchluessel(url))

/**
 * `null` heisst: das Register ist nicht lesbar. Dann gilt das Verhalten von
 * vor stre-T-1123, ohne Schonfrist und ohne Schreiben. Ein leeres Objekt an
 * seiner Stelle machte jede gehaltene Datei zu Altbestand, und jeder Weltstart
 * setzte die Marke neu: geloest wuerde nie mehr etwas.
 */
function liesHalter() {
  try {
    const roh = game.settings.get(MODULE_ID, SETTING.offlineHalter)
    return roh && typeof roh === "object" ? { ...roh } : {}
  } catch (_) { return null }
}

async function schreibHalter(alle) {
  try { await game.settings.set(MODULE_ID, SETTING.offlineHalter, alle) }
  catch (e) { console.warn("Beneos Stream | Halteregister dieses Browsers nicht schreibbar", e) }
}

/** Haelt eine ANDERE Welt dieses Browsers den Schluessel, mit einem Eintrag in der Frist? */
export function weltHaeltNoch(alle, schluessel, welt = halterWelt(), jetzt = Date.now()) {
  const w = alle?.[schluessel]
  if (!w || typeof w !== "object") return false
  return Object.entries(w).some(([id, v]) => id !== welt && id !== ALTBESTAND_SEIT && eintragHaelt(v, jetzt))
}

/**
 * Diese Welt haelt den Schluessel, ab `jetzt` (stre-T-1125: jeder Anspruch
 * frischt den Eintrag auf). `neu` sagt, ob die Welt ihn vorher nicht hielt,
 * auch nicht mit einem verfallenen Eintrag; `geaendert`, ob geschrieben werden
 * muss. Die Altbestandsmarke bleibt stehen (B4). Mit `alt` setzt der erste
 * Anspruch auf einen Schluessel ohne jeden Eintrag die Marke mit.
 */
function halterSetzen(alle, k, welt, jetzt = Date.now(), alt = false) {
  const da = alle[k] && typeof alle[k] === "object"
  const w = da ? alle[k] : {}
  const neu = !(da && eintragHaelt(w[welt], jetzt))
  if (da && w[welt] === jetzt) return { neu, geaendert: false }
  const e = { ...w, [welt]: jetzt }
  if (alt && !da) e[ALTBESTAND_SEIT] = jetzt
  alle[k] = e
  return { neu, geaendert: true }
}

/** Diese Welt haelt den Schluessel nicht mehr. Gibt zurueck, ob sich etwas geaendert hat. */
function halterStreichen(alle, k, welt) {
  const w = alle[k]
  if (!w || typeof w !== "object" || !(welt in w)) return false
  const rest = { ...w }
  delete rest[welt]
  if (Object.keys(rest).length) alle[k] = rest
  else delete alle[k]
  return true
}

/*
 * Lesen, Aendern und Schreiben des Registers stehen in jeder Funktion hier ohne
 * `await` dazwischen. Sonst schreibt ein Schnappschuss den Eintrag eines
 * gleichzeitigen Laufs derselben Welt weg (Hausregel stre-T-839, Kalt-Review
 * stre-T-1123 B1).
 */

/**
 * Anspruch vor dem Halten. Gibt zurueck, welche Schluessel erst jetzt dazukamen
 * (`neu`) und welche das Register vorher gar nicht kannte (`ohneEintrag`).
 */
async function halterVorab(urls, jetzt = Date.now()) {
  const alle = liesHalter()
  const welt = halterWelt()
  const neu = new Set(), ohneEintrag = new Set()
  if (!alle) return { neu, ohneEintrag }
  let geaendert = false
  for (const url of urls) {
    try {
      const k = halterSchluessel(url)
      if (!(k in alle)) ohneEintrag.add(k)
      const r = halterSetzen(alle, k, welt, jetzt)
      if (r.neu) neu.add(k)
      if (r.geaendert) geaendert = true
    } catch (_) { /* eine unlesbare Adresse haelt `offlineHalten` ohnehin nicht */ }
  }
  if (geaendert) await schreibHalter(alle)
  return { neu, ohneEintrag }
}

/**
 * Abgleich nach dem Halten: gelungene Schluessel eintragen, neue Ansprueche
 * ohne Datei zuruecknehmen, gefundenen Altbestand markieren.
 */
async function halterAbschliessen(gelungen, neuBeansprucht, altGefunden = [], jetzt = Date.now()) {
  const alle = liesHalter()
  if (!alle) return
  const welt = halterWelt()
  const da = new Set(gelungen)
  let geaendert = false
  for (const k of da) if (halterSetzen(alle, k, welt, jetzt).geaendert) geaendert = true
  for (const k of neuBeansprucht) if (!da.has(k) && halterStreichen(alle, k, welt)) geaendert = true
  for (const k of altGefunden) {
    if (alle[k] && !(ALTBESTAND_SEIT in alle[k])) { alle[k] = { ...alle[k], [ALTBESTAND_SEIT]: jetzt }; geaendert = true }
  }
  if (geaendert) await schreibHalter(alle)
}

/**
 * Welche der verwaisten Dateien diese Welt beim Weltstart loesen darf
 * (stre-T-1123). `gehalten` und `verwaist` sind die Listen aus
 * `verwaisteLoesen`.
 *
 * Zuerst der Anspruch: jede gehaltene Datei, die diese Welt deckt, traegt sie
 * mit dem Zeitpunkt dieses Starts ein, ein bestehender Eintrag wird damit
 * aufgefrischt (stre-T-1125). Kennt das Register den Schluessel noch nicht,
 * ist die Datei Altbestand und bekommt die Marke neben den Anspruch.
 * Dann je verwaister Datei: kennt das Register sie nicht, bekommt sie die
 * Marke. Haelt eine andere Welt sie oder schuetzt die Marke sie noch, bleibt
 * sie und diese Welt streicht nur sich selbst. Sonst wird sie geloest.
 *
 * `doppelt` sind Kartenkopien, deren Bytes diese Welt schon unter dem
 * geteilten Schluessel haelt (`doppelteKartenkopien`). Fuer sie gilt keine
 * Schonfrist: sie zaehlten sonst 30 Tage doppelt gegen das Kontingent. Haelt
 * eine andere Welt sie ausdruecklich, bleiben sie.
 */
export async function halterAbgleich(gehalten, verwaist, { jetzt = Date.now(), doppelt = [] } = {}) {
  const alle = liesHalter()
  if (!alle) return { loesen: [...(verwaist || [])], fremd: 0 }
  const welt = halterWelt()
  const schl = g => ohneAbfrage(g.schluessel || vorratsSchluessel(g.url))
  const verwaistS = new Set((verwaist || []).map(schl))
  const doppeltS = new Set(doppelt.map(schl))
  let geaendert = false
  // Eintraege der Form 1 (stre-T-1123, vor dem Verfall) bekommen den Zeitpunkt
  // dieses Starts. Von da an verfallen sie wie jeder andere (stre-T-1125).
  for (const [k, w] of Object.entries(alle)) {
    if (!w || typeof w !== "object") continue
    const ohneZeit = Object.keys(w).filter(id => id !== ALTBESTAND_SEIT && w[id] === 1)
    if (!ohneZeit.length) continue
    alle[k] = { ...w, ...Object.fromEntries(ohneZeit.map(id => [id, jetzt])) }
    geaendert = true
  }
  for (const g of gehalten || []) {
    const k = schl(g)
    if (!verwaistS.has(k) && halterSetzen(alle, k, welt, jetzt, true).geaendert) geaendert = true
  }
  const loesen = []
  let fremd = 0
  for (const v of verwaist || []) {
    const k = schl(v)
    const schonfrist = !doppeltS.has(k)
    if (schonfrist && (!alle[k] || typeof alle[k] !== "object")) { alle[k] = { [ALTBESTAND_SEIT]: jetzt }; geaendert = true }
    if (weltHaeltNoch(alle, k, welt, jetzt) || (schonfrist && altbestandSchuetzt(alle[k], jetzt))) {
      if (halterStreichen(alle, k, welt)) geaendert = true
      fremd++
      continue
    }
    loesen.push(v)
  }
  if (geaendert) await schreibHalter(alle)
  return { loesen, fremd }
}

/**
 * `alleWelten` nimmt den Dauerstempel ohne Blick ins Halteregister. Das ist der
 * Verfall beim Ende der Berechtigung (`alleZusagenLoesen`): die Berechtigung
 * gilt fuer das Konto, nicht fuer eine Welt (stre-T-1123).
 *
 * `ohneSchonfrist` nennt Adressen, fuer die die Altbestandsmarke nicht
 * schuetzt: die doppelten Kartenkopien aus `verwaisteLoesen`. Ihre Bytes haelt
 * diese Welt schon unter dem geteilten Schluessel; eine Marke aus der Zeit
 * davor hielte sie sonst 30 Tage doppelt gegen das Kontingent (stre-T-1143).
 * Haelt eine andere Welt sie ausdruecklich, bleiben sie trotzdem.
 */
export async function offlineFreigeben(urls, { alleWelten = false, ohneSchonfrist = [] } = {}) {
  const liste = eigeneEingaben(urls)
  if (!liste.length) return { geloest: 0, andereWelt: 0 }
  const store = await openStore()
  if (!store) return { geloest: 0, andereWelt: 0 }

  const ohneFrist = new Set()
  for (const u of ohneSchonfrist) {
    try { ohneFrist.add(halterSchluessel(u)) } catch (_) { /* unlesbar: die Marke gilt wie sonst */ }
  }
  // Erst das Register, ohne `await` zwischen Lesen und Schreiben (B1), dann
  // die Stempel nur fuer die Dateien, die diese Welt wirklich loest.
  const gelesen = liesHalter()
  const halter = gelesen || {}
  const welt = halterWelt()
  let halterGeaendert = false
  let geloest = 0, andereWelt = 0
  const freigeben = []
  for (const url of liste) {
    try {
      const k = halterSchluessel(url)
      // EINE ANDERE WELT HAELT DIE DATEI, ODER SIE IST ALTBESTAND IN DER
      // SCHONFRIST (stre-T-1123): diese Welt streicht nur sich selbst, der
      // Dauerstempel bleibt.
      const schonfrist = !ohneFrist.has(k) && altbestandSchuetzt(halter[k])
      if (!alleWelten && (weltHaeltNoch(halter, k, welt) || schonfrist)) {
        if (halterStreichen(halter, k, welt)) halterGeaendert = true
        andereWelt++
        continue
      }
      if (k in halter) { delete halter[k]; halterGeaendert = true }
    } catch (_) { /* ohne lesbaren Schluessel entscheidet der Stempel allein, wie vorher */ }
    freigeben.push(url)
  }
  if (gelesen && halterGeaendert) await schreibHalter(halter)
  for (const url of freigeben) {
    try {
      const hit = await vMatch(store, url, { ignoreSearch: true })
      if (!hit || !hit.headers.get(KEEP_HEADER)) continue
      const headers = new Headers(hit.headers)
      headers.delete(KEEP_HEADER)
      headers.set(STAMP_HEADER, String(Date.now()))
      const body = await hit.blob()
      await vPut(store, url, new Response(body, { status: hit.status, statusText: hit.statusText, headers }))
      geloest++
    } catch (_) { /* ein kaputter Eintrag darf den Rest nicht aufhalten */ }
  }
  return { geloest, andereWelt }
}

/** Sind ALLE diese Adressen dauerhaft gehalten? Eine fehlende genuegt fuer Nein. */
export async function offlineGehalten(urls) {
  return offlineGehaltenBei(urls, GETEILTER_VORRAT_AN)
}

async function offlineGehaltenBei(urls, an) {
  const liste = eigeneEingaben(urls)
  if (!liste.length) return false
  const store = await openStore()
  if (!store) return false
  for (const url of liste) {
    try {
      const hit = await vMatchLesen(store, url, { ignoreSearch: true }, an)
      if (!hit || !hit.headers.get(KEEP_HEADER)) return false
    } catch (_) { return false }
  }
  return true
}

/**
 * Wie viele Bytes eine dauerhaft gehaltene Datei belegt, oder null, wenn sie
 * nicht mit Dauerstempel liegt (MO-194). Derselbe Zugriff wie
 * `offlineGehalten`, also auch derselbe Rueckfall auf den geteilten Schluessel.
 *
 * Gebraucht beim Weltstart fuer eine Kreatur, die gehalten ist, aber keinen
 * Eintrag im Gemeinschaftsvorrat hat: ihre Groesse kennt kein Manifest, nur
 * die abgelegte Antwort. Fehlt `content-length`, zaehlt der Koerper; der wird
 * dafuer einmal gelesen, und das nur fuer solche Nachzuegler.
 */
export async function gehalteneBytes(url) {
  const [u] = eigeneEingaben([url])
  if (!u) return null
  const store = await openStore()
  if (!store) return null
  try {
    const hit = await vMatchLesen(store, u, { ignoreSearch: true }, GETEILTER_VORRAT_AN)
    if (!hit || !hit.headers.get(KEEP_HEADER)) return null
    const laenge = Number(hit.headers.get("content-length") || 0)
    return laenge > 0 ? laenge : (await hit.blob()).size
  } catch (_) { return null }
}

/**
 * Dieselbe Frage, aber mit einer Antwort statt einem Urteil: WELCHE Adressen
 * fehlen.
 *
 * WARUM ES DAS BRAUCHT.
 *
 * `offlineGehalten` bricht beim ersten Fehltreffer ab und sagt "nein". Fuer
 * die Anzeige reicht das, fuer die Ursachensuche nicht. Am 03.09.2026 stand im
 * Pruefstand V14 eine frisch zugesagte Karte auf "unvollstaendig", waehrend
 * jede Adresse, die von aussen aufzaehlbar war, einzeln als gehalten galt.
 * Ohne diese Funktion war die naechste Frage nicht zu stellen, ohne den Code
 * zu aendern, und eine Meldung, deren Grund nur mit einem Codeeingriff zu
 * erfahren ist, ist fuer den Kunden gar keine Meldung.
 *
 * Gibt die Adressen unveraendert zurueck, in der Form, in der sie hereinkamen.
 * Ist der Speicher nicht zu haben, gilt alles als fehlend; die Unterscheidung
 * zwischen "fehlt" und "nicht feststellbar" trifft der Aufrufer, der den
 * Speicherausfall ohnehin gesondert prueft.
 */
export async function nichtGehalten(urls) {
  return nichtGehaltenBei(urls, GETEILTER_VORRAT_AN)
}

async function nichtGehaltenBei(urls, an) {
  const liste = [...new Set((urls || []).filter(u => typeof u === "string" && ours(u)))]
  if (!liste.length) return []
  const store = await openStore()
  if (!store) return liste
  const fehlt = []
  for (const url of liste) {
    try {
      const hit = await vMatchLesen(store, url, { ignoreSearch: true }, an)
      if (!hit || !hit.headers.get(KEEP_HEADER)) fehlt.push(url)
    } catch (_) { fehlt.push(url) }
  }
  return fehlt
}

/**
 * Was dauerhaft gehalten wird, fuer die Standanzeige.
 *
 * Zaehlt Adressen und Bytes ueber den ganzen Speicher. Das ist ein Lauf ueber
 * alle Eintraege und gehoert deshalb nicht in eine Schleife, sondern an den
 * Weltstart und hinter jede Aenderung.
 */
export async function offlineBestand() {
  const out = { dateien: 0, bytes: 0 }
  try {
    const store = await openStore()
    if (!store) return out
    for (const anfrage of await store.keys()) {
      const hit = await store.match(anfrage)
      if (!hit?.headers.get(KEEP_HEADER)) continue
      out.dateien++
      out.bytes += Number(hit.headers.get("content-length") || 0)
    }
  } catch (_) { /* melde, was gezaehlt wurde */ }
  return out
}

/**
 * Jede Zusage zuruecknehmen, ohne die Bytes zu loeschen.
 *
 * Das ist der Verfall beim Ende der Berechtigung. Die Dateien laufen danach in
 * die gewoehnliche 72-Stunden-Frist, statt sofort zu verschwinden: wer seine
 * Mitgliedschaft am selben Abend erneuert, verliert seine Sitzung nicht.
 */
export async function alleZusagenLoesen() {
  const store = await openStore()
  if (!store) return { geloest: 0 }
  const adressen = []
  try {
    for (const anfrage of await store.keys()) {
      const hit = await store.match(anfrage)
      // Toradresse, nicht Vorratsschluessel: `offlineFreigeben` siebt seine
      // Eingabe mit `ours()`, und ein Vorratsschluessel liegt nicht auf dem Tor.
      if (hit?.headers.get(KEEP_HEADER)) adressen.push(adresseAusSchluessel(anfrage.url))
    }
  } catch (_) { return { geloest: 0 } }
  return offlineFreigeben(adressen, { alleWelten: true })
}

/**
 * Den Browser um eine Zusage bitten, den Speicher nicht zu raeumen.
 *
 * WARUM DAS NOETIG IST
 *
 * Ohne Zusage ist der Cache "best effort": der Browser darf ihn bei
 * Plattenknappheit wegwerfen, ohne zu fragen. Das Offline-Versprechen der
 * Kundenkommunikation haengt genau daran (OP-PRJ-043).
 *
 * WAS AM 22.08.2026 GEMESSEN WURDE
 *
 * Das Modul hat bis dahin `persisted()` nur GELESEN und nie `persist()`
 * GERUFEN. Die Zusage konnte also gar nicht erteilt werden; das protokollierte
 * `persisted=false` war kein abgelehnter Antrag, sondern ein nie gestellter.
 *
 * Ein ausdruecklicher Antrag im Pruefstand ergab trotzdem `false`, bei einem
 * Kontingent von 10,74 GB. Das ist allerdings unter einem frischen
 * Browserprofil gemessen, und Chrome entscheidet nach Nutzungsverlauf. Ein
 * Kunde, der seine Welt taeglich oeffnet, kann dieselbe Frage mit `true`
 * beantwortet bekommen. Die Messung schliesst also die Zusage nicht aus, sie
 * beweist sie nur nicht.
 *
 * Daraus folgt der Umgang: fragen, die Antwort festhalten, und dem Kunden
 * sagen, was er wirklich hat. Ein pauschales Offline-Versprechen ist ohne
 * diese Antwort nicht zu halten.
 *
 * Gerufen wird das direkt nach dem Bestaetigungsdialog, weil eine
 * Nutzerhandlung die Aussicht auf eine Zusage erhoeht.
 *
 * @returns {Promise<{gefragt:boolean, zugesagt:boolean|null}>}
 */
export async function sichereSpeicher() {
  try {
    if (!navigator.storage?.persist) return { gefragt: false, zugesagt: null }
    if (await navigator.storage.persisted()) return { gefragt: false, zugesagt: true }
    return { gefragt: true, zugesagt: await navigator.storage.persist() }
  } catch (_) {
    return { gefragt: false, zugesagt: null }
  }
}

/** What the store currently holds for us, and how much room is left. */
export async function storeStatus() {
  const out = { entries: 0, quotaGB: null, usageMB: null, persisted: null }
  try {
    const store = await caches.open(CACHE_NAME)
    out.entries = (await store.keys()).length
    const est = await navigator.storage?.estimate?.()
    if (est) {
      out.quotaGB = +(est.quota / 1073741824).toFixed(2)
      out.usageMB = +(est.usage / 1048576).toFixed(1)
    }
    out.persisted = await navigator.storage?.persisted?.()
  } catch (_) { /* report what we have */ }
  return out
}

export async function clearStore() {
  try { return await caches.delete(CACHE_NAME) } catch (_) { return false }
}
