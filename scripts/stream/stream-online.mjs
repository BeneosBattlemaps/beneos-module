/**
 * Whether the gate can be reached, and what follows from the answer.
 *
 * With nothing but the documents on the customer's disk, a scene without a
 * connection has nothing to draw. Foundry would still try: it would fetch every
 * picture, fail on each, draw an empty surface for the background (which has no
 * fallback at all) and a hazard icon for every tile, and say nothing about why.
 * A game master would read that as a broken product.
 *
 * So the scene is not opened in the first place. One sentence that names the
 * cause beats a canvas full of hazard icons, and it is also what the wiki's
 * offline rule demands: no broken pictures, no dead links, nothing that waits
 * longer than necessary.
 *
 * Detection follows the module's existing pattern (whats-new-window.mjs):
 * `navigator.onLine` is trusted only when it says no. A machine can be attached
 * to a router that has no route to the outside world, and that is the ordinary
 * case, not the exotic one; there the flag stays true and only a real request
 * tells the truth.
 */

import { streamBase, streamEnabled, streamMode, leinwandAdresse } from "./stream-settings.mjs"
import { schluesselAdresse } from "./stream-zeichen.mjs"
import { sceneLevels } from "../beneos-scene-levels.mjs"

// Probing while the answer is already known is pointless traffic. These follow
// the cloud client's own probe loop: start soon, then back off.
const PROBE_MIN_MS = 30 * 1000
const PROBE_MAX_MS = 10 * 60 * 1000
const PROBE_TIMEOUT_MS = 8 * 1000

// Reached after this many consecutive asset failures while the gate itself
// still answers. Not offline, but not healthy either.
const DEGRADED_AFTER = 3

const STATE = { unbekannt: "unbekannt", online: "online", offline: "offline", degraded: "degraded" }

/**
 * Der Anfangszustand ist NICHT "online".
 *
 * Bis zum 26.08.2026 stand hier `STATE.online`, und das war eine Behauptung
 * ohne Grundlage: beim Weltstart hat noch niemand mit dem Tor gesprochen. Die
 * Folge war TC-PRJ-STR-001, durchgefallen am 25.08.2026. Bei gesperrtem Netz
 * startete die Welt zwar vollstaendig, aber die Konsole trug **65 Fehler und 9
 * Warnungen**, alle aus der Szene, die beim Start schon aktiv war. Die
 * Szenenwache konnte nichts ausrichten: sie umhuellt `Scene#view`, und eine
 * beim Start aktive Szene zeichnet Foundry ueber `canvasInit`, ohne `view` je
 * zu rufen. Selbst am richtigen Ort haette sie nichts zu pruefen gehabt, denn
 * der Zustand log.
 *
 * `unbekannt` heisst: noch nicht gemessen. Es sperrt nichts, denn eine Welt
 * darf nicht warten, bis das Tor geantwortet hat. Es erlaubt nur auch nichts.
 */
let state = STATE.unbekannt
let consecutiveFailures = 0
let probeTimer = null
let probeDelay = PROBE_MIN_MS
// Gescheiterte Sonden in Folge. Siehe `startProbe`: erst die zweite macht aus
// einem Verdacht die Aussage, dass das Tor wirklich nicht antwortet.
let fehlgeschlageneSonden = 0
let lastChangeAt = 0
const listeners = new Set()

export function streamState() {
  return state
}

export function isOffline() {
  return state === STATE.offline
}

/**
 * Soll eine Flaeche, die diese Adresse zeigt, ohne Verbindung gesperrt sein?
 *
 * Drei Bedingungen, und jede einzelne verhindert eine falsche Sperre:
 *
 * `streamEnabled()` fragt, ob diese Welt ueberhaupt streamt. Eine Welt auf
 * `download` hat ihre Dateien auf der Platte und schaltet ohne Verbindung
 * tadellos um; sie zu sperren waere eine Verschlechterung ohne Gegenwert.
 *
 * `isOffline()` fragt nach dem Jetzt. Online ist nichts zu sperren.
 *
 * Die Adresse selbst entscheidet den Rest, und das ist der Grund, warum hier
 * keine pauschale Sperre steht: eine Kreatur, die vor dem Umschalten oertlich
 * installiert wurde, traegt oertliche Pfade in allen ihren Varianten, auch in
 * einer Welt, die heute streamt. Ihre Umschalter gehoeren nicht gesperrt.
 *
 * `hostVomTor()` darf null liefern, und `includes(null)` sucht nach dem Text
 * "null" statt nichts zu finden. Also erst pruefen, dann vergleichen. Dieselbe
 * Falle steht in `installKlangWache` beschrieben.
 */
export function offlineGesperrt(src) {
  if (!streamEnabled() || !isOffline()) return false
  const tor = hostVomTor()
  if (!tor) return false
  // Die schluesselfreie Form traegt keinen Host (stre-T-102). Sie haengt am
  // selben Tor und wird deshalb erst in die Toradresse von heute uebersetzt.
  return String(leinwandAdresse(src) || "").includes(tor)
}

export function onStreamState(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

function setState(next, why) {
  if (next === state) return
  state = next
  lastChangeAt = Date.now()
  consecutiveFailures = 0
  console.debug(`Beneos Stream | connection ${next} (${why})`)
  for (const fn of listeners) {
    try { fn(next, why) } catch (_) { /* a listener must not break the state */ }
  }
  if (next === STATE.online) stopProbe()
  else startProbe()
}

/**
 * Die erste Probe, so frueh wie moeglich, und ohne den Weltstart aufzuhalten.
 *
 * Gemessene Hookfolge auf Foundry 14.365: `init` 3599 ms, `canvasInit` 7868 ms.
 * Zwischen dem Einbau und dem ersten Zeichnen liegen also gut vier Sekunden,
 * und eine Probe mit acht Sekunden Frist ist in aller Regel lange vorher
 * zurueck. Wer erst beim Zeichnen fragt, muesste warten; wer hier fragt,
 * wartet nie.
 *
 * Bewusst ohne `await` an der Aufrufstelle: schlaegt die Probe fehl, ist der
 * Zustand rechtzeitig `offline`; ist sie langsam, zeichnet die Welt eben unter
 * `unbekannt`, und das ist genau der Zustand von vorher, also kein Rueckschritt.
 */
export async function ersteProbe() {
  // Ebenfalls am Modus, aus demselben Grund wie in `probeOnce`.
  if (!streamMode()) return state
  if (await probeOnce()) setState(STATE.online, "erste Probe beim Weltstart")
  else setState(STATE.offline, "erste Probe beim Weltstart blieb ohne Antwort")
  return state
}

/**
 * One request against the gate's liveness route.
 *
 * Deliberately not one of the asset addresses: those carry the customer key and
 * a refusal there would be read as a dead connection when it is a permission
 * question.
 */
async function probeOnce() {
  // Am Modus, nicht am Schluessel.
  //
  // `streamEnabled()` verlangt einen nicht leeren Schluessel, und den holt sich
  // eine Welt erst im `ready`-Hook. Die Probe lief deshalb beim Einbau ins
  // Leere und kehrte sofort mit `false` zurueck, ohne je gefragt zu haben, und
  // der Zustand blieb bis zum ersten gescheiterten Asset unbestimmt. Gemessen
  // am 26.08.2026: bei gesperrtem Tor stand der Zustand beim ersten
  // Szenenwechsel auf `online`, die Szene wurde gezeichnet, und es entstanden
  // zwanzig Netzfehler.
  //
  // `/health` ist die eine Adresse des Tors, die keinen Schluessel braucht,
  // ausdruecklich damit sie ohne Berechtigung gefragt werden kann.
  if (!streamMode()) return false
  if (navigator.onLine === false) return false
  const controller = new AbortController()
  const timer = setTimeout(() => { try { controller.abort() } catch (_) {} }, PROBE_TIMEOUT_MS)
  try {
    const response = await fetch(`${streamBase()}/health`, {
      cache: "no-store", signal: controller.signal,
    })
    return response.ok
  } catch (_) {
    return false
  } finally {
    clearTimeout(timer)
  }
}

function stopProbe() {
  if (probeTimer) clearTimeout(probeTimer)
  probeTimer = null
  probeDelay = PROBE_MIN_MS
  fehlgeschlageneSonden = 0
}

/**
 * Die laufende Sonde, und sie schaltet in BEIDE Richtungen.
 *
 * WARUM SIE DAS SEIT DEM 31.08.2026 TUT
 *
 * Vorher konnte sie nur nach oben: ein Erfolg heilte nach `online`, ein
 * Misserfolg verdoppelte bloss die Wartezeit. Nach `offline` fuehrte allein
 * der einmalige Uebergang weiter unten, und der haengt an `state ===
 * STATE.online`. War der Zustand einmal `degraded`, wurde er nie wieder
 * erreicht.
 *
 * Die Folge traf genau den Alltagsfall aus TC-PRJ-STR-003, ein Heimnetz ohne
 * Route nach draussen: der eigene Foundry-Server antwortet, `navigator.onLine`
 * bleibt wahr, nur das Tor ist weg. Der Waechter blieb dann dauerhaft auf
 * `degraded`, und weil die Szenenwache `isOffline()` fragt, griff sie nie.
 *
 * GEMESSEN am 2026-08-31 im Pruefstand V14 auf 14.360: 829 abgewiesene
 * Anfragen, 59 Fehlschlaege in Folge, Zustand durchgehend `degraded`. Eine
 * Szene ohne Vorrat wurde gezeichnet statt abgelehnt, mit einem einzigen
 * Bildpunkt als Hintergrund und dem gewoehnlichen Ladehinweis als einziger
 * Meldung. TC-PRJ-STR-002 verlangt das Gegenteil.
 *
 * Der naheliegende Einwand ist geprueft: der Lauf wurde mit zwei unabhaengigen
 * Sperrmethoden wiederholt, einmal ueber abgewiesene Adressen und einmal ueber
 * `NameNotResolved`, also den Fehler eines Kunden ohne Route. Beide Male
 * dasselbe Ergebnis.
 *
 * Die Heilung nach oben bleibt unveraendert. Der Kommentar in `noteResult`
 * warnt vor einem Fehler vom 26.08., bei dem der Zustand mitten im Zeichnen
 * zurueck auf `online` sprang; dieser Zweig ist hier nicht angefasst.
 *
 * DIESE AENDERUNG ALLEIN GENUEGT NICHT, und das ist am 01.09.2026 gemessen
 * worden: die Sonde konnte gar nicht scheitern. `probeOnce` ruft `fetch`, also
 * den Ersatz aus `stream-fetch.mjs`, und dessen Vorrat hielt die Antwort auf
 * `/health`. Die Probe bestaetigte sich selbst, ohne dass ein Byte ueber die
 * Leitung ging. Erst seit `/health` dort als Steuerdatei gilt, kann eine
 * gescheiterte Sonde hier ueberhaupt ankommen.
 */
function startProbe() {
  if (probeTimer) return
  const tick = async () => {
    probeTimer = null
    if (await probeOnce()) {
      setState(STATE.online, "probe succeeded")
      fehlgeschlageneSonden = 0
      return
    }
    fehlgeschlageneSonden += 1
    // Growing gaps rather than a steady drum: a table that stays offline for an
    // hour should not produce a hundred and twenty requests.
    //
    // Die Verdopplung steht VOR dem Zustandswechsel, weil `setState` ueber
    // `startProbe` selbst schon den naechsten Lauf setzt und dabei den Wert
    // liest, der dann gilt.
    probeDelay = Math.min(probeDelay * 2, PROBE_MAX_MS)

    // Zwei hintereinander, nicht eine. `PROBE_TIMEOUT_MS` steht auf acht
    // Sekunden, und auf einer schmalen Leitung reisst eine einzelne Sonde
    // dieses Budget, ohne dass die Verbindung weg waere. Der Preis ist ein
    // Sondenabstand Verzoegerung, bis die Szenenwache greift.
    if (fehlgeschlageneSonden >= 2 && state === STATE.degraded) {
      setState(STATE.offline, "zwei Sonden hintereinander ohne Antwort")
    }
    // Nur setzen, wenn nicht schon einer laeuft: der Zustandswechsel eben hat
    // ueber `startProbe` moeglicherweise bereits einen gesetzt, und zwei
    // Zeitgeber nebeneinander verdoppeln die Last auf dem Tor dauerhaft.
    if (!probeTimer) probeTimer = setTimeout(tick, probeDelay)
  }
  probeTimer = setTimeout(tick, probeDelay)
}

/**
 * Told by the fetch wrapper what happened to a real asset request.
 *
 * A single failure means nothing; a browser drops requests for many reasons. A
 * run of them while the gate is supposed to be up is what "degraded" means, and
 * a network-level failure with the browser reporting itself offline is the one
 * case that needs no confirmation.
 */
export function noteResult(ok, reason) {
  if (!streamEnabled()) return
  if (ok) {
    consecutiveFailures = 0
    // Ein Erfolg heilt `offline` NICHT. Das darf allein die Probe.
    //
    // Eine gelungene Antwort beweist nicht, dass das Tor erreichbar ist: der
    // Browser bedient sie moeglicherweise aus seinem eigenen Zwischenspeicher,
    // und der antwortet auch ohne jede Leitung mit 200. Gemessen auf The Forge
    // 14.365 am 26.08.2026 bei gesperrtem Tor: der Zustand sprang mitten im
    // Zeichnen von `offline` auf `online` zurueck, die Szenenwache schaltete
    // sich damit ab, und es entstanden 25 Netzfehler an einer Szene, die haette
    // abgelehnt werden muessen.
    //
    // Aus `degraded` heilt ein Erfolg weiterhin, denn `degraded` heisst "das
    // Tor antwortet, aber die Assets scheitern", und dagegen ist eine
    // angekommene Datei das richtige Gegenargument.
    //
    // Der Preis ist eine Verzoegerung bis zur naechsten Probe. Genau das
    // verlangt TC-PRJ-STR-005: der Punkt wird von selbst gruen, spaetestens
    // nach dem laufenden Sondenabstand.
    if (state === STATE.degraded || state === STATE.unbekannt) {
      setState(STATE.online, "an asset arrived")
    }
    return
  }
  if (navigator.onLine === false) {
    setState(STATE.offline, "the browser reports no network")
    return
  }
  consecutiveFailures += 1
  if (consecutiveFailures >= DEGRADED_AFTER && state === STATE.online) {
    setState(STATE.degraded, `${consecutiveFailures} failures in a row (${reason})`)
    // Degraded may well be offline with a router in between. The probe decides.
    probeOnce().then(ok2 => {
      if (!ok2) setState(STATE.offline, "the gate does not answer either")
    })
  }
}

/**
 * Refuse to open a scene there is nothing to draw for.
 *
 * `Scene#view` is wrapped rather than a hook used, because Foundry offers no
 * cancellable hook before a draw, and the draw is exactly what has to be
 * prevented. The wrap is installed once and only while the beta is on.
 */
function installSceneGuard() {
  const Scene = foundry.documents?.Scene ?? globalThis.Scene
  if (!Scene?.prototype?.view || Scene.prototype.view.__beneosStream) return

  const original = Scene.prototype.view
  // Foundry reaches `view` more than once for a single click, so a naive
  // refusal produced the same sentence twice in a row. Measured 2026-08-12.
  let lastRefusal = { id: "", at: 0 }
  const wrapped = async function beneosStreamView(...args) {
    // Ohne Netz verlangt die Wache die Liste von heute, also nur die erste
    // Ebene (MO-163, B9): eine Szene, die bisher mit Platzhaltern auf einer
    // weiteren Ebene oeffnete, wird nicht neu abgelehnt.
    if (streamEnabled() && isOffline() && hasStreamedContent(this, { ersteStufe: true })) {
      // Liegt die Szene vollstaendig im Speicher, wird sie NICHT abgelehnt.
      //
      // Bis zum 2026-08-28 fehlte diese Frage, und die Wache sperrte auch aus,
      // was ohne Leitung tadellos gezeichnet haette. Gemessen an einer Szene,
      // die Sekunden zuvor in 406 ms mit laufendem Video aufgebaut hatte: bei
      // echtem Offline abgelehnt. Das nimmt dem Streaming genau den Vorteil,
      // fuer den die zehn Gigabyte da sind.
      //
      // Die Frage ist streng: eine fehlende Datei genuegt fuer eine Ablehnung,
      // denn eine halb gezeichnete Szene sieht aus wie ein Fehler und nicht wie
      // eine Ansage.
      // Der Import steht hier und nicht oben: `stream-fetch.mjs` importiert
      // diese Datei bereits, ein Gegenimport waere ein Zirkelbezug. Zur
      // Laufzeit ist das Modul laengst geladen, der Aufruf kostet nichts.
      try {
        const { alleImSpeicher } = await import("./stream-fetch.mjs")
        if (await alleImSpeicher(streamAdressenVon(this, { ersteStufe: true }))) {
          console.debug(`Beneos Stream | "${this.name}" liegt vollstaendig im Speicher, wird trotz offline gezeichnet`)
          return original.apply(this, args)
        }
      } catch (_) { /* ein kaputter Speicher darf die Wache nicht aushebeln */ }
      const now = Date.now()
      if (lastRefusal.id === this.id && now - lastRefusal.at < 5000) return this
      lastRefusal = { id: this.id, at: now }
      // Warn, not error: this is a state of the world, not a fault of the
      // software, and the module's own convention reserves error for faults.
      // Der Text kommt seit stre-T-165 aus der Sprachdatei, mit englischem
      // Rueckfall. Import zur Laufzeit aus demselben Grund wie oben.
      const vorlage = 'Beneos Stream: "{name}" cannot be opened while you are offline. '
        + "The scene is streamed and is not fully stored on this computer."
      let satz = vorlage.replace("{name}", () => String(this.name))
      try {
        const { hinweisText } = await import("./stream-hinweis.mjs")
        satz = hinweisText("BENEOS.Stream.Scene.Offline", { name: this.name }, vorlage)
      } catch (_) { /* der Rueckfall steht schon */ }
      ui.notifications?.warn?.(satz)
      console.debug(`Beneos Stream | refused to draw "${this.name}", offline`)
      return this
    }
    return original.apply(this, args)
  }
  wrapped.__beneosStream = true
  Scene.prototype.view = wrapped
}

/**
 * Ohne Verbindung wird auch kein Klang geholt.
 *
 * Der `fetch`-Ersatz deckt Bilder und Videos ab, aber nicht den Klang: den holt
 * ein `<audio>`-Element, und das geht an `fetch` vorbei. Gemessen auf The Forge
 * 14.365 am 26.08.2026 in TC-PRJ-STR-001: trotz bekanntem Offline entstanden
 * zwei rote Zeilen fuer eine Ambience-Datei, waehrend Bilder und Videos still
 * blieben.
 *
 * `Sound#load` ist die eine Stelle, durch die jeder Klang laeuft, gleich ob aus
 * einer Playlist, einer Szene oder einem Makro. Steht fest, dass das Tor nicht
 * erreichbar ist, kehrt sie ohne zu laden zurueck. `loaded` bleibt damit falsch,
 * Foundry spielt nichts und meldet nichts, und der Klang fehlt genau so, wie er
 * ohne Verbindung ohnehin fehlen wuerde.
 *
 * Ein Wurf waere hier falsch: eine Playlist, die auf einen Fehler laeuft, zieht
 * ihre eigene Fehlerbehandlung nach sich, und die schreibt wieder ins Log.
 */
function installKlangWache() {
  const Sound = foundry.audio?.Sound ?? globalThis.Sound
  if (!Sound?.prototype?.load || Sound.prototype.load.__beneosStream) return

  const original = Sound.prototype.load
  const wrapped = async function beneosStreamSoundLoad(...args) {
    const src = String(this?.src || "")
    // `hostVomTor()` darf null liefern, und `includes(null)` sucht nach dem
    // Text "null" statt nichts zu finden. Also erst pruefen, dann vergleichen.
    const tor = hostVomTor()
    if (tor && streamEnabled() && isOffline() && src.includes(tor)) {
      // Einmal je Sitzung genuegt. Eine Playlist mit zwanzig Stuecken erzeugte
      // sonst zwanzig Zeilen fuer denselben Sachverhalt.
      if (!klangGemeldet) {
        klangGemeldet = true
        console.debug("Beneos Stream | keine Verbindung, gestreamte Klaenge "
          + "werden nicht geladen")
      }
      // In Worten, einmal je Sitzung (stre-T-166). Bis dahin fiel der Klang
      // ganz stumm aus.
      meldeKlang("offline", src)
      return this
    }
    try {
      return await original.apply(this, args)
    } finally {
      // Ein Torklang, der MIT Verbindung scheitert, KANN vom Tor den
      // Platzhalter bekommen haben (stream-klang.mjs, Kopf). Er kann aber
      // genauso an der Leitung, an einem 5xx oder am Codec gescheitert sein.
      // Das `<audio>`-Element sagt nicht, welches davon, und laeuft nicht ueber
      // den `fetch`-Ersatz. Gemeldet wird deshalb erst, wenn das Tor auf
      // Nachfrage den denied-Kopf schickt (stre-T-172).
      if (tor && src.includes(tor) && this?.failed && !isOffline()) frageTorNach(src)
    }
  }
  wrapped.__beneosStream = true
  Sound.prototype.load = wrapped
}

let klangGemeldet = false

// Die Nachfrage beim Tor, ob ein gescheiterter Klang abgewiesen wurde
// (stre-T-172). HEAD und nicht ein Bereichsabruf: eine erlaubte Datei
// antwortet auf Range mit 206, und der `fetch`-Ersatz legt jede ok-Antwort in
// den Vorrat; HEAD geht dort nie hinein. Das Tor schickt bei Abweisung immer
// den Platzhalter mit `X-Beneos-Denied`, auch auf HEAD (beneos-stream-worker
// src/index.js, placeholder). Je Adresse hoechstens einmal je Sitzung, auch
// wenn die Nachfrage scheitert, und mit eigener Zeitgrenze, damit kein
// Auftrag haengt. Der Klang wartet nie darauf.
const KLANG_NACHFRAGE_MS = 5000
const nachgefragt = new Set()
function frageTorNach(src) {
  if (nachgefragt.has(src)) return
  nachgefragt.add(src)
  Promise.resolve()
    .then(() => globalThis.fetch(src, { method: "HEAD", signal: AbortSignal.timeout(KLANG_NACHFRAGE_MS) }))
    .then((antwort) => { if (antwort?.headers?.get?.("x-beneos-denied")) meldeKlang("denied", src) })
    .catch(() => { /* Leitung, Abbruch oder Zeitgrenze: kein Grund bekannt, also keine Meldung */ })
}

// Import zur Laufzeit, Begruendung in der Szenenwache. Die Meldung darf den
// Klang nie aufhalten, deshalb ohne `await`.
function meldeKlang(grund, src) {
  import("./stream-hinweis.mjs").then((m) => m.meldeAusfall(grund, src)).catch(() => {})
}

function hostVomTor() {
  // Kein Platzhalter, sondern nichts: ein leerer Text wuerde von
  // `String.includes` in JEDER Adresse gefunden und die Wache auf alles
  // anwenden, was gerade geladen wird.
  try { return new URL(streamBase()).host } catch (_) { return null }
}

/**
 * Die Ebenen einer Szene, deren Bilder am Tor haengen koennen.
 *
 * Vorn steht die Ebene, die diese Datei schon immer las: `firstLevel`, oder
 * bei der Array-Form der Attrappen `levels[0]`. Dahinter jede weitere Ebene
 * einer Foundry-14-Collection (MO-163). Die Reihenfolge traegt `adressen[0]`,
 * das `karteZuSzene` zerlegt: es bleibt der Hintergrund von `firstLevel`,
 * nicht der Ebene, auf der die Szene oeffnet.
 *
 * Mit `ersteStufe` nur die vordere Ebene, also genau die Liste von heute.
 * So fragen die Szenenwache, `karteZuSzene` und alles, was eine Karte offline
 * mitnimmt (Index der geteilten Dateien, Kreaturen). Alle Ebenen sehen nur
 * das Hinweisschild, der Ordnerhinweis vor dem Warmlauf und die Ordnersuche
 * im Fehlt-Dialog, die alle nur anzeigen.
 */
function stufenVon(scene, { ersteStufe = false } = {}) {
  const erste = scene?.firstLevel ?? (Array.isArray(scene?.levels) ? scene.levels[0] : null)
  if (ersteStufe) return [erste]
  return [erste, ...sceneLevels(scene).filter((l) => l && l !== erste)]
}

/**
 * Does this scene depend on the gate at all?
 *
 * A world holds installed scenes next to streamed ones, and a scene that lives
 * entirely on disk must open whether or not there is a connection.
 */
/**
 * Jede Toradresse, die diese Szene zum Zeichnen braucht.
 *
 * Weiter gefasst als `hasStreamedContent`: die Frage dort lautet "haengt diese
 * Szene ueberhaupt am Tor", die Frage hier "was genau braucht sie". Gebraucht
 * wird sie, um vor einer Ablehnung nachzusehen, ob der Zwischenspeicher die
 * Szene ohnehin tragen wuerde, und um zu wissen, was eine Offline-Zusage holen
 * muss.
 *
 * DIE SYMBOLE DER KARTENMARKER GEHOEREN DAZU, und bis zum 2026-09-01 fehlten
 * sie. Gemessen an drei Szenen auf beiden Fassungen: das Szenendokument trug
 * 12 bis 17 Toradressen, diese Funktion kannte 5 bis 8, und die Differenz waren
 * jedes Mal die SVG-Symbole der Notizen. Eine offline gestellte Karte war damit
 * nie vollstaendig: der Hintergrund kam, die sieben bis neun Marker scheiterten
 * mit 25 Konsolenfehlern, und die Szenenwache meldete trotzdem "vollstaendig",
 * weil sie nur ihre eigene, zu kurze Liste fragte.
 *
 * Die Symbole stehen ausschliesslich in `notes[].texture.src`, gemessen auf
 * 13.351 und 14.360 mit je 25 Notizen. Das alte Feld `icon` traegt in beiden
 * Fassungen nichts und wird deshalb nicht gelesen.
 */
export function streamAdressenVon(scene, { ersteStufe = false } = {}) {
  const host = (() => { try { return new URL(streamBase()).host } catch (_) { return "" } })()
  if (!host) return []
  /*
   * SCHLUESSELFREI GILT ALS UNSERE (stre-T-102). `_source` und die Flagge
   * tragen seit T-102 `beneos://...`, ohne Host. Ohne die Uebersetzung waere
   * diese Liste fuer jede neu installierte Szene leer, und die Szenenwache wie
   * die Offline-Zusage saehen eine Szene, die am Tor haengt, als oertlich.
   * Ausgegeben wird die Toradresse von heute: die Aufrufer holen damit ab.
   */
  const remote = (src) => typeof src === "string" && leinwandAdresse(src).includes(host)
  const raus = []
  // In Schluesselform (stre-T-124 Teil M): ein vorbereitetes Feld kann ein
  // Zeichen tragen, die Abweisungsliste fuehrt die Schluesselform.
  const nimm = (s) => { if (remote(s)) raus.push(schluesselAdresse(leinwandAdresse(s))) }
  const [stufe, ...weitere] = stufenVon(scene, { ersteStufe })
  for (const s of [stufe?.background?.src, scene?._source?.background?.src,
                   stufe?.foreground?.src, scene?._source?.foreground]) {
    nimm(s)
  }
  // Die weiteren Ebenen nach den Feldern der ersten, damit `adressen[0]`
  // bleibt, was es war.
  for (const s of weitere) {
    nimm(s?.background?.src)
    nimm(s?.foreground?.src)
  }
  for (const tile of scene?.tiles ?? []) {
    nimm(tile?.texture?.src)
    nimm(tile?.flags?.["beneos-module"]?.stream?.video)
  }
  // ZULETZT, und das ist keine Geschmacksfrage: `karteZuSzene` zerlegt
  // `adressen[0]`, um Release und Fassung zu bestimmen. Stuenden die Symbole
  // vorn, laege dort ein Pfad aus `map_assets/`, der zu keiner Karte gehoert.
  for (const note of scene?.notes ?? []) {
    nimm(note?.texture?.src)
  }
  return [...new Set(raus)]
}

export function hasStreamedContent(scene, { ersteStufe = false } = {}) {
  const host = (() => { try { return new URL(streamBase()).host } catch (_) { return "" } })()
  if (!host) return false
  // Schluesselfrei zaehlt mit, Begruendung bei `streamAdressenVon`.
  const remote = (src) => typeof src === "string" && leinwandAdresse(src).includes(host)
  // Nicht ueber `scene.background`: ab Foundry 14 ist das ein veralteter
  // Zugriffspfad, der bei jedem Lesen warnt und in Version 16 verschwindet.
  // Gemessen auf The Forge 14.365 am 26.08.2026, diese Zeile erzeugte eine der
  // drei Warnungen des Weltstarts. Dritte Stelle derselben Fehlerklasse nach
  // dc08cca und 39b675e.
  //
  // ABER: die Fassung, die dabei entstand, war auf V14 blind, und das ist
  // teurer als die Warnung. Sie las `Array.isArray(scene.levels)` und fiel
  // sonst auf `scene._source.background` zurueck. Beides greift hier ins
  // Leere. Diese Funktion bekommt das FERTIGE Dokument aus `Scene#view`, dort
  // sind die Stufen eine Collection und kein Array; und `_source.background`
  // loescht die eigene Wanderung, `beneos-v14-scene-migration.mjs`,
  // `stripLegacySceneFields()`. Damit fiel die ganze Hintergrundpruefung aus,
  // jede Szene mit lokalen Kachelbildern galt als nicht gestreamt, und die
  // Szenenwache liess sie durch.
  //
  // Gemessen am 2026-08-28 auf Foundry 14.360 bei gesperrtem Tor: die Szene
  // wurde gezeichnet statt abgelehnt, Hintergrund 1 Pixel, zehn Platzhalter,
  // und die einzige Meldung war Foundrys eigenes `SCENE.Loading`.
  //
  // `firstLevel` und die Collection `levels` sind Dokumentzugriffe und warnen
  // nicht. Seit MO-163 zaehlt jede Ebene, nicht nur `firstLevel`: Gestreamtes
  // auf einer weiteren Ebene haengt genauso am Tor (`stufenVon`). Der
  // Rueckfall auf `_source` bleibt fuer V13, wo es keine Stufen gibt.
  const [stufe, ...weitere] = stufenVon(scene, { ersteStufe })
  const hintergrund = stufe?.background?.src || scene?._source?.background?.src || null
  const vordergrund = stufe?.foreground?.src || scene?._source?.foreground || null
  if (remote(hintergrund) || remote(vordergrund)) return true
  for (const s of weitere) {
    if (remote(s?.background?.src) || remote(s?.foreground?.src)) return true
  }
  for (const tile of scene?.tiles ?? []) {
    if (remote(tile?.texture?.src)) return true
    if (remote(tile?.flags?.["beneos-module"]?.stream?.video)) return true
  }
  return false
}

export function installStreamOnline() {
  // Am Modus, nicht an streamEnabled(): siehe die Begruendung in
  // installStreamFetch. Der Schluessel entsteht erst in `ready`, und ein
  // Wachhund, der in genau dieser Sitzung nicht eingehaengt wird, fehlt bis
  // zum naechsten Weltstart.
  //
  // Untaetig bleibt der Einbau von selbst: `probeOnce` und die Szenenwache
  // pruefen weiterhin auf streamEnabled() und kehren ohne Schluessel sofort
  // zurueck. Es wird also nichts gemessen und nichts gemeldet, bis er da ist.
  if (!streamMode()) return
  installSceneGuard()
  installKlangWache()

  // The browser knows one half of the answer for free. Only the negative one.
  globalThis.addEventListener("offline", () => setState(STATE.offline, "browser event"))
  globalThis.addEventListener("online", () => {
    probeOnce().then(ok => setState(ok ? STATE.online : STATE.degraded, "browser event"))
  })

  if (navigator.onLine === false) setState(STATE.offline, "offline at startup")

  // Sofort fragen, aber auf nichts warten. Siehe `ersteProbe`: bis die erste
  // Szene gezeichnet wird, vergehen auf Foundry 14.365 gut vier Sekunden, und
  // die Antwort ist dann da. Ohne diese Zeile bliebe der Zustand bis zum
  // ersten gescheiterten Asset `unbekannt`, und genau dann ist es zu spaet.
  ersteProbe().catch(() => { /* eine Probe darf den Weltstart nie stoeren */ })
}

/** For the test programme and the status dot. */
export function onlineStatus() {
  return {
    state,
    consecutiveFailures,
    probing: Boolean(probeTimer),
    nextProbeInMs: probeTimer ? probeDelay : 0,
    changedSecondsAgo: lastChangeAt ? Math.round((Date.now() - lastChangeAt) / 1000) : null,
    browserOnline: navigator.onLine,
  }
}
