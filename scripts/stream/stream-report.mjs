/**
 * Telling Beneos when a streamed asset did not arrive.
 *
 * A failed fetch is invisible to the player: no message, an empty rectangle and
 * a line in a console nobody reads. Without collection nobody learns of an
 * outage until a complaint arrives, which is why this exists from the start
 * rather than being added after the first bad evening.
 *
 * Reports go to the gate, never to the live telemetry endpoint. The two answer
 * different questions: telemetry counts what customers do, this counts what the
 * delivery failed to hand them, and mixing them would make both harder to read.
 *
 * The sentence used to say "the beta gate", from a time when a separate gate
 * existed for the trial. It does not: `streamBase()` is the production gate
 * that every customer streams from, and has been since streaming became the
 * normal delivery on 2026-09-03.
 */

import { istPlatzhalter, streamBase, streamEnabled, istPruefstand, zerlegeAdresse,
  STREAM_RAUM_BUCHSTABE } from "./stream-settings.mjs"
import { isOffline } from "./stream-online.mjs"

/**
 * Die Adresse ohne den Streamschluessel.
 *
 * **Weiter unten steht, der Kundenschluessel werde nicht mitgeschickt, und das
 * war bis zum 05.11.2026 nur fuer das eigens entfernte Feld wahr.** Gemessen an
 * diesem Tag mit abgefangener Meldung: eine echte Toradresse im Feld `url`
 * ergab eine Meldung von 322 Byte, und die **enthielt den echten Schluessel**,
 * denn eine Toradresse traegt ihn als zweites Pfadstueck. Vier Aufrufstellen in
 * `stream-fetch.mjs` uebergeben diese Rohadresse.
 *
 * Ausgenutzt war der Weg nicht: das Tor wirft den Schluessel in `handleReport`
 * von sich aus weg. Er lief also ueber eine Route, die ihn nicht will, und lag
 * auf dem Weg dorthin in jedem Protokoll, das eine Verbindung mitschreibt.
 *
 * Darum wird hier, an der **einen** Stelle, durch die jede Meldung geht, das
 * Schluesselstueck durch einen Bindestrich ersetzt. Die Form bleibt sonst
 * gleich, damit eine Meldung weiterhin lesbar sagt, welche Datei welches
 * Releases gefehlt hat. `vorratsSchluessel()` in `stream-fetch.mjs` leistet
 * dasselbe fuer die Ablage und traegt dort noch einen eigenen Ursprung, weil ein
 * Vorratsschluessel einen Schluesselwechsel ueberleben muss.
 *
 * DER BUCHSTABE KAM BIS ZUM 08.11.2026 AUS EINER ZWEITEILIGEN FRAGE,
 * `t.raum === "kreatur" ? "c" : "a"`, und damit wurde jede Beuteadresse und
 * jede geteilte Adresse als KARTENADRESSE gemeldet. Der Schluessel fiel dabei
 * richtig weg, die Meldung log aber ueber den Raum: eine fehlende Beutedatei
 * erschien unter `/a/-/`. Jetzt kommt er aus `STREAM_RAUM_BUCHSTABE`, also aus
 * derselben Quelle wie die Textmaske darunter.
 *
 * KEIN WEG DURCH DIESE FUNKTION GIBT EINEN SCHLUESSEL HERAUS, und das ist der
 * Grund fuer den Rueckfall auf `ohneSchluesselImText()` statt auf `roh`. Eine
 * Adresse, die `zerlegeAdresse()` nicht zerlegt, oder ein Raum, den die Tabelle
 * noch nicht kennt, kaeme sonst UNVERAENDERT heraus, also mit Schluessel. Die
 * kanonische Form geht dabei verloren, der Schluessel nicht.
 */
export function ohneSchluessel(url) {
  const roh = String(url || "").split("?")[0]
  /*
   * EINE SCHLUESSELFREIE FORM BLEIBT, WIE SIE IST, und dieser Zweig steht vor
   * allem anderen.
   *
   * Seit dem 08.11.2026 liest `zerlegeAdresse` auch die Platzhalterform
   * `beneos://<raum>/...`, und ohne diesen Zweig baute der Rumpf darunter sie
   * kanonisch mit `streamBase()` neu auf. Gemessen an diesem Tag wurde aus
   * `beneos://s/shared/<sha>/<name>` die Toradresse
   * `https://<tor>/s/-/shared/<sha>/<name>`. (Seit T-056 traegt die geteilte
   * Form zusaetzlich Release und Variante: `beneos://s/<rel>/<var>/shared/...`.)
   *
   * Das ist nicht harmlos: diese Funktion maskiert, sie formt nicht um. Ein
   * Fehlerbericht soll die Adresse nennen, die im Dokument STEHT. Wer dort
   * eine Toradresse liest, sucht sie im Dokument und findet sie nicht. Und es
   * gibt hier nichts zu maskieren, denn die Form traegt keinen Schluessel.
   */
  if (istPlatzhalter(roh)) return roh
  const t = zerlegeAdresse(roh)
  const buchstabe = t ? STREAM_RAUM_BUCHSTABE[t.raum] : ""
  if (!buchstabe) return ohneSchluesselOhneZerlegung(roh)
  // Der geteilte Raum traegt seit T-056 sein Traegerrelease VOR dem Raumnamen,
  // in derselben Reihenfolge wie die Route am Tor.
  const mitte = t.traeger
    ? `${t.traeger.release}/${t.traeger.variant}/${t.release}/${t.variant}`
    : (t.variant ? `${t.release}/${t.variant}` : t.release)
  return `${streamBase()}/${buchstabe}/-/${mitte}/${t.pfad}`
}

/**
 * Der Rueckfall fuer eine Adresse, die `zerlegeAdresse` nicht zerlegt: erst die
 * Textmaske, und weil die nur den heutigen Host kennt, danach dieselbe Regel
 * hostunabhaengig am Pfad. Steht vorne ein Raumbuchstabe, ist das zweite
 * Segment die Stelle des Schluessels und wird `-`.
 *
 * Gemessen am 13.11.2026 (Kalt-Review zu T-056): die alte fuenfteilige
 * `/s/`-Form unter einem frueheren Torhost wurde seit T-056 nicht mehr zerlegt
 * und kam samt Schluessel heraus.
 */
function ohneSchluesselOhneZerlegung(roh) {
  const text = ohneSchluesselImText(roh)
  let u
  try { u = new URL(text) } catch { return text }
  const teile = u.pathname.split("/")
  if (teile.length > 3 && RAUM_BUCHSTABEN.includes(teile[1]) && teile[2] !== "-") {
    teile[2] = "-"
    return `${u.origin}${teile.join("/")}`
  }
  return text
}

/**
 * Dasselbe fuer FLIESSTEXT, in dem eine Toradresse irgendwo drinsteht.
 *
 * Warum es zwei Formen braucht und das trotzdem EINE Regel ist: `ohneSchluessel`
 * bekommt eine Adresse und baut sie ueber `zerlegeAdresse` kanonisch neu auf.
 * Diese hier bekommt einen Satz wie `Loaded https://.../a/<schluessel>/... (50%)`
 * und darf den Satz nicht antasten, nur das Schluesselstueck darin. Beide
 * stuetzen sich auf dieselben zwei Tatsachen, und mehr sind es nicht: der Host
 * steht in `streamBase()`, und der Raum ist `a` oder `c`. Eine dritte Regel
 * entsteht dadurch nicht.
 *
 * Der Host ist Teil des Musters und nicht Zierwerk. Ohne ihn wuerde `/a/x/` in
 * jedem fremden Text getroffen, etwa in einem Dateipfad des Kunden.
 *
 * DIE RAEUME STANDEN BIS ZUM 08.11.2026 ALS `a|c` IN DIESER FUNKTION, und das
 * war ein Leck: eine Beuteadresse `/l/` und eine geteilte Adresse `/s/` gingen
 * mit dem echten Streamschluessel durch, gemessen an diesem Tag. Beide Raeume
 * sind am 08.11.2026 entstanden, diese Maske ist aelter, und sie ist nicht
 * mitgewachsen. Die Buchstaben kommen jetzt aus `STREAM_RAUM_BUCHSTABE`, damit
 * ein fuenfter Raum an einer Stelle eingetragen wird und nicht an vier.
 *
 * Zuerst eine billige Teilstring-Probe, weil diese Funktion an `console.log`
 * haengt und damit an einer der heissesten Stellen des Browsers. Erst wenn
 * einer der Raumbuchstaben ueberhaupt vorkommt, wird die Einstellung gelesen.
 */
const RAUM_BUCHSTABEN = Object.values(STREAM_RAUM_BUCHSTABE)
const RAUM_TEILSTRINGE = RAUM_BUCHSTABEN.map((b) => `/${b}/`)

const maskeCache = { basis: null, muster: null }

export function ohneSchluesselImText(text) {
  const s = String(text)
  if (!RAUM_TEILSTRINGE.some((t) => s.includes(t))) return s
  let basis = ""
  try { basis = String(streamBase() || "") } catch (_) { return s }
  if (!basis) return s
  if (maskeCache.basis !== basis) {
    maskeCache.basis = basis
    const roh = basis.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    maskeCache.muster = new RegExp(
      `${roh}/(${RAUM_BUCHSTABEN.join("|")})/[^/\\s"'<>]+`, "g")
  }
  return s.replace(maskeCache.muster, (_, raum) => `${basis}/${raum}/-`)
}

// One report per address per session. A broken scene would otherwise send one
// report per retry per asset, which buries the signal it is meant to carry.
const seen = new Set()
const queue = []
let flushing = false

/*
 * DER TAKT DES MELDERS, seit stre-T-781.
 *
 * Bis dahin setzte jede Meldung einen eigenen `setTimeout(flush, 3000)`, und
 * `flushing` verhinderte nur GLEICHZEITIGE POSTs. Ein Schwall, der laenger als
 * drei Sekunden dauerte, schickte damit einen POST je 150 ms auf denselben
 * Schluessel des Tores (`report:<minute>:<welt>`). KV nimmt etwa einen
 * Schreibvorgang je Sekunde und Schluessel, das Tor antwortet darueber 503
 * store-busy (stre-T-778), und der Melder las den Status nicht. In AC-10
 * Lauf 1 gingen so 14 Meldungen verloren.
 *
 * Jetzt gilt:
 *   - EIN Zeitgeber. Zwischen zwei POSTs liegen mindestens FENSTER_MS.
 *   - Der erste Zeitgeber eines Fensters wartet zusaetzlich 0 bis VERSATZ_MS
 *     zufaellig. Alle Clients einer Welt, Spielleiter wie Spieler, schreiben
 *     in denselben Topf, und eine kaputte Szene trifft sie im selben Moment.
 *   - Ein Stapel traegt hoechstens STAPEL_MAX Eintraege, und je UTC-Minute
 *     gehen hoechstens MINUTE_MAX hinaus. Das Tor deckelt nach dem
 *     Zusammenfuehren auf 50 je Welt, Minute und Standort und antwortet
 *     trotzdem 200; wie viele Eintraege dieses POST im Topf stehen, nennt es
 *     in `accepted` (stre-T-783). Seit stre-T-1380 verlassen nur diese die
 *     Schlange. Der Rest geht in der naechsten Minute, denn die laufende ist
 *     voll. Nimmt das Tor VOLL_MAX Minuten in Folge keinen einzigen Eintrag,
 *     werden die Eintraege verworfen, die schon beim ersten dieser Versuche
 *     dabei waren, sonst bliebe die Schlange voll und wiese neue Meldungen
 *     ab. Ohne brauchbares `accepted` gilt der ganze Stapel als
 *     zugestellt. `stored: false` (Tor ohne Speicher) verwirft den Stapel.
 *   - Ein Eintrag verlaesst die Schlange erst nach einer 2xx-Antwort. Bei 503
 *     oder einem Wurf wird bis zu VERSUCHE_MAX mal wiederholt, nach
 *     FENSTER_MS * 2^n (6, 12, 24 s) plus 0 bis VERSATZ_MS Zufall, danach
 *     verworfen. Jede andere Antwort
 *     verwirft sofort, denn ein Wiederholen aendert an 400 oder 413 nichts.
 *   - Beim Entladen der Seite geht der Rest in einem letzten POST.
 */
const FENSTER_MS = 3000
const VERSATZ_MS = 1000
const STAPEL_MAX = 50
const MINUTE_MAX = 50
const SCHLANGE_MAX = 200
const VERSUCHE_MAX = 3
// Fuenf Minuten ohne eine einzige Annahme: laenger als ein Fehlerschwall, und
// die Schlange bleibt nicht auf Dauer belegt.
const VOLL_MAX = 5
// Breit gestreut: alle Clients einer Welt warten auf denselben Minutenbeginn,
// und gleichzeitige POSTs ueberschreiben sich im Topf des Tores.
const MINUTE_VERSATZ_MS = 20000
// Ohne Grenze hielte eine Antwort, die nie endet, `flushing` bis zum Neuladen.
const ANTWORT_MS = 15000

let zeitgeber = null
let letzterPost = -Infinity
let versuche = 0
let vollInFolge = 0
let vollAnzahl = 0
let unterwegs = 0
let budgetMinute = ""
let budgetGesendet = 0
let entladenAn = false

function key(entry) {
  return `${entry.reason}|${String(entry.url).split("?")[0]}`
}

/** Plant den naechsten Lauf, wenn keiner geplant ist. */
function plane(abstand) {
  if (zeitgeber !== null) return
  zeitgeber = setTimeout(() => { zeitgeber = null; flush() }, Math.max(0, abstand))
}

/** Plant den naechsten Lauf neu, auch wenn schon einer steht. */
function planeNeu(abstand) {
  if (zeitgeber !== null) clearTimeout(zeitgeber)
  zeitgeber = null
  plane(abstand)
}

/** Wie lange es noch dauert, bis das Fenster nach dem letzten POST vorbei ist. */
function fensterRest() {
  return letzterPost + FENSTER_MS - Date.now()
}

/** Wie viele Eintraege in dieser UTC-Minute noch hinausgehen duerfen. */
function budgetRest() {
  const minute = new Date().toISOString().slice(0, 16)
  if (minute !== budgetMinute) {
    budgetMinute = minute
    budgetGesendet = 0
  }
  return MINUTE_MAX - budgetGesendet
}

const erfolgreich = (status) => status >= 200 && status < 300
// 0 steht fuer einen Wurf im Abruf.
const wiederholbar = (status) => status === 503 || status === 0

async function flush() {
  // Laeuft ein POST, plant dessen Ende nach (siehe unten); bis stre-T-781
  // blieb eine Meldung hier liegen, bis eine naechste kam.
  if (flushing || !queue.length) return
  // Ohne Verbindung wird nicht gemeldet.
  //
  // Der Melder liegt auf demselben Host wie die Assets. Steht fest, dass der
  // Host nicht erreichbar ist, erzeugt der Versuch genau eine weitere rote
  // Zeile im Konsolenlog des Kunden, und zwar ueber einen Ausfall, den er
  // ohnehin schon kennt. Gemessen am 26.08.2026 in TC-PRJ-STR-001: einer der
  // drei verbliebenen Fehler beim Weltstart ohne Netz war dieser.
  //
  // Die Warteschlange bleibt stehen. Kommt die Verbindung zurueck, geht der
  // naechste Lauf mit allem, was sich angesammelt hat. Ohne Netz faellt
  // dabei nichts auf den Draht, der Takt fragt nur den Zustand.
  if (isOffline()) {
    plane(FENSTER_MS)
    return
  }
  const rest = budgetRest()
  if (rest <= 0) {
    plane(Math.max(60000 - (Date.now() % 60000), fensterRest()))
    return
  }
  const stapel = queue.slice(0, Math.min(STAPEL_MAX, rest))
  flushing = true
  unterwegs = stapel.length
  letzterPost = Date.now()
  let status = 0
  let daten = null
  try {
    ;({ status, daten } = await sende(stapel))
  } finally {
    flushing = false
    unterwegs = 0
  }
  if (erfolgreich(status)) {
    versuche = 0
    // Waehrend des await laeuft kein zweiter flush, also kein budgetRest():
    // die Minute des Budgets ist noch die des Versands.
    budgetGesendet += stapel.length
    const angenommen = angenommenVon(daten, stapel.length)
    if (angenommen < stapel.length) {
      teilweise(stapel.length, angenommen)
      return
    }
    vollInFolge = 0
    queue.splice(0, stapel.length)
    if (daten?.stored === false) {
      console.warn(`Beneos Stream | the gate has no report store, ${stapel.length} failure report(s) were dropped`)
    }
  } else if (wiederholbar(status) && versuche < VERSUCHE_MAX) {
    versuche += 1
    // Auch hier der Zufallsversatz: Clients, die im selben Moment 503
    // bekamen, stiessen sonst nach 6, 12 und 24 s wieder zusammen.
    planeNeu(FENSTER_MS * 2 ** versuche + Math.random() * VERSATZ_MS)
    return
  } else {
    vollInFolge = 0
    queue.splice(0, stapel.length)
    versuche = 0
    // Ohne Adresse und ohne Schluessel: die Zeile steht in der Konsole des
    // Kunden.
    console.warn(`Beneos Stream | ${stapel.length} failure report(s) could not be delivered (status ${status || "network"}) and were dropped`)
  }
  if (queue.length) plane(fensterRest())
}

/**
 * Wie viele Eintraege des Stapels im Topf stehen. `stored: false` kommt vor
 * `accepted`: dort ist `accepted` 0, und ein Wiederholen aendert nichts. Ohne
 * brauchbaren Wert gilt der ganze Stapel.
 */
function angenommenVon(daten, laenge) {
  if (daten?.stored === false) return laenge
  const n = daten?.accepted
  return Number.isInteger(n) && n >= 0 ? n : laenge
}

/** Der Topf ist voll: Angenommenes geht, der Rest wartet auf die naechste Minute. */
function teilweise(laenge, angenommen) {
  queue.splice(0, angenommen)
  if (angenommen > 0) {
    vollInFolge = 0
  } else {
    // Wer erst spaeter dazukam, war noch keine VOLL_MAX Mal dabei.
    if (vollInFolge === 0) vollAnzahl = laenge
    vollInFolge += 1
  }
  if (vollInFolge >= VOLL_MAX) {
    const anzahl = Math.min(vollAnzahl, laenge)
    queue.splice(0, anzahl)
    vollInFolge = 0
    console.warn(`Beneos Stream | ${anzahl} failure report(s) were dropped because the report bucket stayed full`)
  }
  budgetGesendet = MINUTE_MAX
  if (queue.length) planeNeu(Math.max(60000 - (Date.now() % 60000), fensterRest()) + Math.random() * MINUTE_VERSATZ_MS)
}

/** Ein POST an /report. Gibt Status (0 bei einem Wurf) und Antwortkoerper zurueck. */
async function sende(stapel) {
  try {
    const antwort = await fetch(`${streamBase()}/report`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        // Der Kundenschluessel wird NICHT mitgeschickt.
        //
        // Dieser Satz galt bis zum 05.11.2026 nur fuer dieses Feld, nicht fuer
        // das Feld `url`. Seit dem Umbau faellt der Schluessel in
        // `reportFailure` ueber `ohneSchluessel`, also fuer jede Aufrufstelle
        // und jede kuenftige.
        //
        // Er stand hier bis zum 22.08.2026. Das Tor wirft ihn seinerseits weg
        // und begruendet das in `handleReport`: der Schluessel benennt eine
        // Person, und ein Diagnosekanal ist der falsche Ort dafuer. Ihn
        // trotzdem zu senden hiess, ihn ueber eine unangemeldete Route zu
        // schicken, damit ihn die Gegenseite anschliessend verwirft. Die Welt
        // leistet fuer die Gruppierung dasselbe und sagt nichts darueber, wer
        // am Tisch sitzt.
        world: game?.world?.id ?? null,
        foundry: game?.version ?? null,
        // DAS EIGENE RAUSCHEN MUSS SICH BENENNEN.
        //
        // GEMESSEN am 02.09.2026 ueber 72 Stunden: alle 35 Meldungen unter
        // /reports stammten aus den eigenen Pruefstaenden. Ohne dieses Feld
        // ersaeuft das erste echte Kundensignal darin, und nachtraeglich ist
        // es nicht zu trennen: Weltname und Foundry-Fassung sagen nichts
        // darueber, wer da meldet, und eine Kundenwelt darf genauso heissen.
        //
        // Die Vorgabe ist `false`. Fuer eine Kundenwelt aendert sich also
        // nichts, und wer einen Pruefstand betreibt, traegt es einmal ein.
        bench: istPruefstand(),
        entries: stapel,
      }),
      keepalive: true,
      signal: AbortSignal.timeout(ANTWORT_MS),
    })
    const status = Number(antwort?.status) || 0
    let daten = null
    try {
      daten = await antwort.json()
    } catch (_) {
      // Ohne lesbaren Koerper gilt nur der Status.
    }
    return { status, daten }
  } catch (_) {
    // A report that cannot be sent is not worth breaking anything over. Der
    // Wurf zaehlt wie 503 und wird wiederholt.
    return { status: 0, daten: null }
  }
}

/*
 * BEIM ENTLADEN DER SEITE geht der Rest sofort, ohne Ruecksicht auf das
 * Fenster, mit `keepalive`. Das ist ein bester Versuch: die Antwort liest
 * niemand mehr, ein 503 in diesem Moment ist nicht wiederholbar, und was ueber
 * STAPEL_MAX liegt, bleibt zurueck. Beides ist hingenommen (stre-T-781).
 * Eintraege, die gerade in einem POST unterwegs sind, gehen nicht doppelt.
 */
function beimEntladen() {
  if (!streamEnabled() || isOffline()) return
  const ab = flushing ? unterwegs : 0
  const stapel = queue.slice(ab, ab + STAPEL_MAX)
  if (!stapel.length) return
  queue.splice(ab, stapel.length)
  if (zeitgeber !== null) clearTimeout(zeitgeber)
  zeitgeber = null
  letzterPost = Date.now()
  sende(stapel)
}

export function reportFailure(entry) {
  if (!streamEnabled()) return
  // Der Schluessel faellt HIER, an der einen Stelle, durch die jede Meldung
  // geht. Eine Aufrufstelle kann es damit nicht mehr falsch machen, und auch
  // eine kuenftige nicht. Siehe `ohneSchluessel`.
  const sicher = { ...entry, url: ohneSchluessel(entry?.url) }
  const id = key(sicher)
  if (seen.has(id)) return
  // Gegen eine Schleife im Client. Vor `seen`, damit dieselbe Meldung spaeter
  // noch Platz findet.
  if (queue.length >= SCHLANGE_MAX) return
  seen.add(id)
  queue.push({ ...sicher, at: new Date().toISOString() })
  if (!entladenAn && typeof globalThis.addEventListener === "function") {
    globalThis.addEventListener("pagehide", beimEntladen)
    entladenAn = true
  }
  // Sammeln, damit eine Szene voller Fehler als ein Bericht reist; siehe
  // "DER TAKT DES MELDERS" oben.
  plane(Math.max(FENSTER_MS + Math.random() * VERSATZ_MS, fensterRest()))
}

export function reportedSoFar() {
  return seen.size
}
