/**
 * Settings for streaming.
 *
 * All world-scoped, all hidden from the settings sheet, all GM-only, following
 * the pattern of `beneos-cloud-base-url` in beneos_utility.js. Hidden because
 * the delivery model is not a customer choice, and world-scoped because the
 * addresses live in that world's documents.
 *
 * DER HAUPTSCHALTER STEHT SEIT DEM 2026-09-03 AUF AN.
 *
 * Vorher stand er auf aus, und keine Stelle setzte ihn: Streaming lief nur in
 * Welten, in denen jemand ihn von Hand umgelegt hatte. Das war die Betaform.
 * Jetzt haengt die Auslieferung an der Modulfassung. Wer dieses Modul faehrt,
 * streamt, und der Schalter bleibt nur deshalb bestehen, weil ein Betreiber
 * eine einzelne Welt zurueckstellen koennen muss, ohne das Modul zu tauschen.
 *
 * Der Schalter allein liefert nichts aus. `streamEnabled()` verlangt zusaetzlich
 * einen Schluessel, und den holt der Weltstart selbst.
 */

export const MODULE_ID = "beneos-module"

export const SETTING = {
  mode: "beneos-stream-mode",
  key: "beneos-stream-key",
  base: "beneos-stream-base",
  localCache: "beneos-stream-local-cache",
  // Ob diese Welt die einmalige Erklaerung der Auslieferung schon gesehen hat.
  // Bewusst ein NEUER Schluessel: der alte hiess -backup-acknowledged und war
  // die Zustimmung zu einer Beta. Wer die gegeben hat, hat damit nichts ueber
  // das neue Modell erfahren und bekommt die Erklaerung einmal zu sehen.
  introSeen: "beneos-stream-intro-seen",
  // Kennzeichnet eine Welt als Pruefstand des Hauses. Siehe die Anmeldung
  // weiter unten und `stream-report.mjs`.
  bench: "beneos-stream-bench",
  pinStills: "beneos-stream-pin-stills",
  installMode: "beneos-stream-install-mode",
  budgetImage: "beneos-stream-budget-image",
  budgetCreature: "beneos-stream-budget-creature",
  budgetVideo: "beneos-stream-budget-video",
  budgetAudio: "beneos-stream-budget-audio",
  budgetDraw: "beneos-stream-budget-draw",
  maxConcurrent: "beneos-stream-max-concurrent",
  // Das Verzeichnis der offline zugesagten Karten, und der Zeitpunkt der
  // letzten gueltigen Berechtigung. Siehe stream-offline.mjs.
  offlineHeld: "beneos-stream-offline-held",
  offlineSeen: "beneos-stream-offline-last-seen",
  // Wie viele Verfallswarnungen diese Frist schon ausgesprochen hat. Siehe
  // stream-offline.mjs, `verfallsstand`.
  offlineWarnungen: "beneos-stream-offline-warnungen",
  // Der Gemeinschaftsvorrat: die geteilten Dateien, die mehrere Karten
  // brauchen. Sie liegen einmal und zaehlen einmal. Siehe stream-offline.mjs.
  offlineGeteilt: "beneos-stream-offline-shared",
  // Was DIESER Browser vom Gemeinschaftsvorrat zuletzt nachweislich gehalten
  // hat, je Browser und darin je Welt (stre-T-1081). Siehe `geteilteLuecken`.
  offlineGesehen: "beneos-stream-offline-seen",
  // Welche Welt dieses Browsers welche Datei dauerhaft haelt (stre-T-1123).
  // Siehe `halterAbgleich` in stream-fetch.mjs.
  offlineHalter: "beneos-stream-offline-holders",
  // Der Riegel des Adressnachzugs, je WELT und nicht je Browser. Siehe
  // `nachzugRiegelNehmen()` weiter unten.
  nachzugRiegel: "beneos-stream-nachzug-riegel",
  // Ob der einmalige Ruecklauf der fremden Flags auf die Toradresse in dieser
  // Welt schon fehlerfrei gelaufen ist. Siehe `stream-fremdflaggen.mjs`.
  fremdflaggenZurueck: "beneos-stream-fremdflaggen-zurueck",
  // Ob die eigenen Flags dieser Welt schon schluesselfrei umgestellt sind
  // (stre-T-122 E). Siehe `stream-flaggen.mjs`.
  flaggenGefaltet: "beneos-stream-flaggen-gefaltet",
  // Unter welcher Modulfassung die gespeicherten Adressfelder dieser Welt
  // fehlerfrei schluesselfrei geheilt wurden, oder wo der Lauf fortsetzt
  // (stre-T-825). Siehe `stream-felderheilen.mjs`.
  felderGeheilt: "beneos-stream-felder-geheilt",
  // Die Umstellung einer Bestandswelt auf das Tor, stre-T-064: Fortschritt
  // (erledigte Einheiten, lokale Registerwerte von vorher) und ihr Riegel.
  // Siehe stream-umstellung.mjs.
  umstellung: "beneos-stream-umstellung",
  umstellungRiegel: "beneos-stream-umstellung-riegel",
}

const DEFAULT_BASE = "https://gate.beneos.stream"

/** Dieselbe Vorgabe fuer den Pruefsatz. Siehe `stream-basis.test.mjs`. */
export const GATE_DEFAULT_BASE = DEFAULT_BASE

/**
 * Die Zone, in der ein Tor liegen darf.
 *
 * DIE BASIS KOMMT VOM SERVER, UND DESHALB BRAUCHT SIE EINE ERLAUBNISLISTE.
 * `ensureStreamKey` uebernimmt das Feld `base` aus der Antwort, und `assetUrl`
 * baut jede Toradresse darauf. Ohne diese Pruefung biegt eine einzige
 * geaenderte Zeichenkette in der Antwort alle Karten- und Kreaturenadressen
 * auf einen fremden Ursprung um, ohne dass sich eine Codezeile aendert, und
 * der Streamschluessel geht in der Adresse mit. Die Dokumente behalten den
 * Wert dauerhaft, ein Rueckbau der Modulfassung heilt das also nicht.
 *
 * Geprueft wird die ZONE und nicht ein einzelner Name: ein zweites Tor des
 * Hauses soll ohne Modulfassung erreichbar bleiben. Alles ausserhalb der Zone
 * wird abgelehnt, ebenso alles ohne Verschluesselung.
 *
 * Siehe `OP-PRJ-176`.
 */
export const GATE_ZONE = "beneos.stream"

/**
 * Gibt die Basis zurueck, wenn sie erlaubt ist, sonst eine leere Zeichenkette.
 *
 * Die leere Zeichenkette ist das Signal fuer "abgelehnt". Sie ist bewusst kein
 * Wurf: der Aufrufer entscheidet, ob er die Vorgabe nimmt oder gar nichts tut.
 */
export function erlaubteBasis(wert) {
  const sauber = String(wert == null ? "" : wert).trim().replace(/\/+$/, "")
  if (!sauber) return ""
  let adresse
  try { adresse = new URL(sauber) } catch (_) { return "" }
  if (adresse.protocol !== "https:") return ""
  if (adresse.username || adresse.password) return ""
  const host = adresse.hostname.toLowerCase()
  if (host !== GATE_ZONE && !host.endsWith("." + GATE_ZONE)) return ""
  /*
   * NUR EIN URSPRUNG, KEIN PFAD (zweiter Kaltleser, 16.11.2026). Das Tor routet
   * ab der Wurzel, das erste Pfadstueck ist der Raum (`src/index.js` im
   * Worker, `parts[0]`). Eine Basis `https://gate.beneos.stream/v2` ergaebe
   * Adressen, die kein Tor bedient, und `zerlegeAdresse` laese `v2` als Raum:
   * `schluesselfreiAdresse` liesse den Schluessel dann still im Dokument.
   * Abgelehnt statt abgeschnitten, weil jede Stelle, die Adressen zerlegt,
   * dieselbe Annahme traegt.
   *
   * `?` und `#` werden am rohen Wert geprueft (dritter Kaltleser): bei leerer
   * Anfrage oder leerem Anker sind `search` und `hash` leer, zurueckgegeben
   * wird aber `sauber`. `adresse.origin` waere keine Abhilfe, es aendert eine
   * gueltige Basis (Grossschreibung im Host, `:443`).
   */
  if (adresse.pathname !== "/" || adresse.search || adresse.hash || /[?#]/.test(sauber)) return ""
  return sauber
}

/** What an installation does with the files the manifest lists. */
export const INSTALL_MODE = { stream: "stream", download: "download" }

// Seconds, not milliseconds: these are numbers an operator reads and changes at
// a table, and a value in milliseconds invites a factor-of-a-thousand mistake.
// GEMESSEN, NICHT GERATEN, und darum stehen hier zwei Bildwerte statt einem.
//
// Bis zum 05.11.2026 lief ein Kreaturenbild durch `image` und damit durch ein
// Budget, das fuer das Standbild einer Karte gesetzt war. Das sind zwei
// verschiedene Dinge: ein Standbild ist 4K und mehrere Megabyte, ein
// Kreaturenbild liegt zwischen 60 und 450 Kilobyte.
//
// Gemessen am 05.11.2026 in der Testinstanz, 40 Abrufe ueber das Tor auf
// 20 Dateien, kalter und warmer Rand getrennt: der Mittelwert liegt kalt bei
// 361 ms und warm bei 65 ms, das neunte Zehntel kalt bei 693 ms, der
// schlechteste Einzelabruf bei 4229 ms. Zwoelf Kreaturen gleichzeitig durch
// PIXI waren nach 1141 ms vollstaendig, warm nach 412 ms.
//
// DIE AUSREISSER SIND LASTWERTE, und das ist der Teil, der die Zahl traegt.
// Derselbe Messaufbau mit 150 ms Pause zwischen den Abrufen blieb bei 16 von
// 16 unter 551 ms. Ohne Pause riss die Leitung einmal ganz,
// `ERR_QUIC_PROTOCOL_ERROR` auf ein Standbild. Ein Budget darf also nicht am
// Mittelwert haengen: Druck auf der Leitung ist der Normalfall eines Kunden
// mit schmaler Anbindung, nicht ein Messfehler.
//
// `creature` steht deshalb auf 10 Sekunden: das 2,4-fache des schlechtesten
// Abrufs unter Last und das 28-fache des Mittelwerts ohne Last. Gleichzeitig
// ist es ein Drittel der Zeit, die ein Kunde heute auf ein leeres Feld starrt,
// bevor ueberhaupt etwas geschieht.
//
// `image` bleibt bei 30, und das ist kein Versehen. Derselbe Wert traegt die
// Standbilder der Karten, und die sind 0,5 bis 2,5 MB statt 0,06 bis 0,45.
// Unter demselben Lastdruck brauchte eines davon 8027 ms. Ein gemeinsamer
// engerer Wert haette es abgeschnitten, und ein Standbild ist das Bild, das
// den Ausfall eines Videos auffangen soll.
const DEFAULT_BUDGET = { image: 30, creature: 10, video: 120, audio: 60, draw: 45 }

// Foundry never sets one, so every asset of a scene starts at once. On a wide
// line that is right; on a narrow one it makes each single file slower and
// bursts the budget on a line that would have sufficed.
const DEFAULT_MAX_CONCURRENT = 6

// Exportiert, seit `stream-offline` einen Platz ohne Video erkennen muss.
// Eine dritte Fassung derselben Endungsliste haette frueher oder spaeter eine
// andere Antwort auf dieselbe Datei gegeben.
export const VIDEO_EXT = /\.(webm|mp4|ogv|m4v)(\?|$)/i
const AUDIO_EXT = /\.(ogg|mp3|wav|flac|opus|m4a)(\?|$)/i

export function registerStreamSettings() {
  const world = { scope: "world", config: false, restricted: true }

  game.settings.register(MODULE_ID, SETTING.mode, {
    name: "Beneos Stream mode",
    hint: "Installs scenes without their heavy media and fetches it at play time.",
    ...world, type: Boolean, default: true,
  })

  game.settings.register(MODULE_ID, SETTING.key, {
    name: "Beneos Stream key",
    hint: "The delivery key of this world. Without it nothing is delivered.",
    ...world, type: String, default: "",
  })

  game.settings.register(MODULE_ID, SETTING.base, {
    name: "Beneos Stream gate",
    hint: "Address of the delivery gate.",
    ...world, type: String, default: DEFAULT_BASE,
  })

  game.settings.register(MODULE_ID, SETTING.localCache, {
    name: "Keep streamed media in the browser store",
    hint: "Speeds up a second visit and survives a short loss of connection.",
    ...world, type: Boolean, default: true,
  })

  // Merkt sich, dass die einmalige Erklaerung der Auslieferung gezeigt wurde.
  // Sie entscheidet nichts, sie informiert, siehe stream-intro.mjs.
  game.settings.register(MODULE_ID, SETTING.introSeen, {
    name: "Delivery explained",
    ...world, type: Boolean, default: false,
  })

  // DER PRUEFSTAND MUSS SICH SELBST BENENNEN.
  //
  // GEMESSEN am 02.09.2026: alle 35 Meldungen unter /reports aus 72 Stunden
  // stammten aus den eigenen Pruefstaenden. Ohne ein Merkmal ersaeuft das
  // erste echte Kundensignal im eigenen Rauschen, und niemand kann es
  // nachtraeglich trennen: Weltname und Foundry-Fassung reichen nicht, weil
  // eine Kundenwelt genauso heissen darf.
  //
  // Bewusst eine ausdrueckliche Einstellung und keine Erkennung. Jede
  // Erkennung, die aus Adresse, Weltnamen oder Hostname raet, faellt beim
  // ersten Kunden falsch aus, der zufaellig dasselbe Muster trifft. Wer einen
  // Pruefstand betreibt, weiss es und traegt es ein; die Vorgabe ist `false`,
  // eine Kundenwelt aendert sich also nicht.
  game.settings.register(MODULE_ID, SETTING.bench, {
    name: "This world is a Beneos test bench",
    hint: "Marks reports from this world so they can be kept out of the customer figures.",
    ...world, type: Boolean, default: false,
  })

  // Welche Karten der Kunde offline zugesagt hat. Das ist NICHT dasselbe wie
  // "was liegt im Speicher": genau die Differenz zwischen beidem ist der
  // Schaden, den die Pruefung beim Weltstart meldet. Siehe stream-offline.mjs.
  game.settings.register(MODULE_ID, SETTING.offlineHeld, {
    name: "Offline held maps",
    ...world, type: Object, default: {},
  })

  // Wann das Modul zuletzt eine GUELTIGE Berechtigung gesehen hat. Nicht "wann
  // war es zuletzt online": wer Verbindung hat, aber abgewiesen wird, fuer den
  // laeuft die Uhr weiter. Daran haengt der Verfall nach vierzehn Tagen.
  game.settings.register(MODULE_ID, SETTING.offlineSeen, {
    ...world, type: Number, default: 0,
  })

  // WARUM DIE WARNUNGEN GEZAEHLT WERDEN MUESSEN.
  //
  // Die Warnung haengt an Weltstarts, der Verfall an Tagen. Ohne Zaehler sieht
  // ein Spielleiter, der taeglich startet, jede Warnung erneut, und die
  // Vorgabe des Betreibers lautete zwei. Der Zaehler faellt auf null zurueck,
  // sobald eine gueltige Berechtigung gesehen wurde: dann beginnt eine neue
  // Frist, und sie verdient ihre eigenen Warnungen.
  game.settings.register(MODULE_ID, SETTING.offlineWarnungen, {
    ...world, type: Number, default: 0,
  })

  // DER RIEGEL DES ADRESSNACHZUGS, und warum er in der WELT steht.
  //
  // `_nachzugLaeuft` ist eine Modulvariable und damit an die geladene Seite
  // gebunden. Zwei gleichzeitig angemeldete Spielleitungen sind damit zwei
  // Laeufe. Gemessen am 06.11.2026 dauert ein Lauf 89 Sekunden, das Fenster
  // dafuer steht also weit offen, und am 06.09.2026 ist der Fall schon einmal
  // eingetreten: zwei Laeufe, zwei Erfolgsmeldungen mit verschiedenen Zahlen
  // fuer dasselbe Ereignis.
  //
  // Hier steht eine Marke mit Zeitstempel, nicht ein Wahrheitswert. Ein
  // Wahrheitswert bliebe nach einem Neuladen mitten im Lauf fuer immer stehen,
  // und dann liefe der Nachzug nie wieder: die Welt haette dauerhaft alte
  // Adressen. Das ist der schlechtere Ausgang als ein Lauf zu viel.
  game.settings.register(MODULE_ID, SETTING.nachzugRiegel, {
    ...world, type: String, default: "",
  })

  // Die Marke des Ruecklaufs der fremden Flags (stre-T-128). Je Welt, damit
  // ein zweiter Browser ihn nicht wiederholt; gesetzt nur nach einem Lauf
  // ohne Fehlschlag, sonst versucht der naechste Start den Rest.
  game.settings.register(MODULE_ID, SETTING.fremdflaggenZurueck, {
    ...world, type: Boolean, default: false,
  })

  // Die Marke der Umstellung der eigenen Flags (stre-T-122 E), aus demselben
  // Grund je Welt und erst nach einem Lauf ohne Fehlschlag gesetzt.
  game.settings.register(MODULE_ID, SETTING.flaggenGefaltet, {
    ...world, type: Boolean, default: false,
  })

  // Der Merker der Feldheilung (stre-T-825): die Modulfassung nach einem
  // fehlerfreien Lauf, oder `<fassung>|<sammlung>|<index>` als Fortsetzung.
  // Je Welt, damit ein zweiter Browser den Lauf nicht wiederholt.
  game.settings.register(MODULE_ID, SETTING.felderGeheilt, {
    ...world, type: String, default: "",
  })

  // Die Umstellung einer Bestandswelt, stre-T-064. Der Fortschritt steht als
  // JSON und traegt nur Einheitenkennungen und lokale Pfade, nie eine
  // Toradresse. Der Riegel folgt der Bauart des Nachzugs: Marke mit
  // Zeitstempel, `riegelEntscheid` entscheidet.
  game.settings.register(MODULE_ID, SETTING.umstellung, {
    ...world, type: String, default: "",
  })
  game.settings.register(MODULE_ID, SETTING.umstellungRiegel, {
    ...world, type: String, default: "",
  })

  // DER GEMEINSCHAFTSVORRAT, UND WARUM ER EIN EIGENES VERZEICHNIS BRAUCHT.
  //
  // Eine Szene besteht nicht nur aus ihrer Karte. Sie zieht ausserdem geteilte
  // Dateien aus `map_assets/`, also Symbole wie den Kompass und die Leiste am
  // unteren Rand. Der Kartenvorrat holt sie nicht, denn eine Karte ist im
  // Manifest ein Ort mit seinen Videos und Standbildern.
  //
  // Gemessen am 31.08.2026 in der V14-Pruefwelt: 170 von 219 gestreamten
  // Szenen tragen solche Dateien, 117 verschiedene insgesamt, zusammen 13,85
  // MB. Die Szenenwache fragt nach ALLEN Dateien einer Szene, also lehnte sie
  // 78 Prozent der Karten auch dann ab, wenn ihre Videos vollstaendig im
  // Speicher lagen. Das Offline-Versprechen war fuer die meisten Karten
  // wirkungslos.
  //
  // Sie gehoeren nicht in den Kartenvorrat, weil sie sonst je Karte erneut
  // zaehlten: dieselben paar Symbole bei zwanzig Karten waeren das Zwanzigfache
  // derselben Bytes. Betreiberentscheidung vom 31.08.2026: einmal holen, einmal
  // zaehlen.
  //
  // Form: { "<adresse>": { bytes, karten: ["<release>|<variant>|<karte>"] } }
  // Die Kartenliste ist die Verweiszaehlung. Faellt die letzte Karte weg, wird
  // die Datei freigegeben.
  game.settings.register(MODULE_ID, SETTING.offlineGeteilt, {
    name: "Offline shared assets",
    ...world, type: Object, default: {},
  })
  // Form: { "<kennung>": { "<weltId>": 1 | sha256 } }, die Dateien des
  // Gemeinschaftsvorrats, die dieser Browser zuletzt nachweislich gehalten hat. Scope client: Foundry legt sie
  // im localStorage ab, je Ursprung wie der Cache Storage, den sie beschreibt.
  // Nur wer eine Datei gehalten und verloren hat, darf sie in der Welt als
  // fehlend vermerken (stre-T-1081).
  game.settings.register(MODULE_ID, SETTING.offlineGesehen, {
    name: "Offline shared assets seen by this browser",
    scope: "client", config: false, type: Object, default: {},
  })

  // Der Speicher gilt fuer alle Welten dieses Servers, die Zusagen je Welt. Nur
  // die letzte Welt, die eine Datei haelt, gibt sie frei (stre-T-1123).
  game.settings.register(MODULE_ID, SETTING.offlineHalter, {
    name: "Offline files held per world in this browser",
    scope: "client", config: false, type: Object, default: {},
  })

  // Installs the pictures a scene needs in order to draw at all, which the
  // manifest marks per file with `pin`: the scene background, the tile images
  // and the still of every video in those places.
  //
  // AN SEIT DEM 29.10.2026, Betreiberentscheid. Bis dahin aus, und der Grund
  // dafuer war das Messen: die reine Form sollte gemessen werden, bevor ein
  // Kompromiss gemacht wird, und der Schalter machte den Vergleich zu einem
  // Neuladen statt zu einer neuen Veroeffentlichung. Das Messen ist vorbei.
  //
  // UMGESTELLT WURDE ER WEGEN EINES WIDERSPRUCHS, nicht wegen eines Wunsches.
  // Die Erklaerung beim ersten Weltstart sagt woertlich "Every scene carries a
  // still picture, so a lost connection costs motion and nothing else"
  // (BENEOS.Stream.Intro.Cost). Mit dem Schalter auf aus war das Standbild
  // selbst eine Toradresse, der Satz also nur wahr, solange der
  // Zwischenspeicher sie noch hielt. Eine Szene, die noch nie offen war,
  // zeichnete ohne Verbindung GAR NICHTS, und der Manifestbauer sagt das auch
  // so: "Die Szene zeichnet nichts, bis das Video ankommt"
  // (tools/generate-stream-manifest.php, sm_pins).
  //
  // WAS ES KOSTET, am Ursprung gemessen am 29.10.2026 und nicht geschaetzt:
  //
  //   bm_0119, 4K, 29 Szenen     21,6 MB Standbilder gegen 811,8 MB Video
  //   dieselbe Variante in HD    21,5 MB, praktisch gleich
  //   Stichprobe 12 Releases    110,1 MB gegen 6.192,7 MB, also 1,78 Prozent
  //   Spanne je Release          0,8 MB bei 3 Szenen bis 21,6 MB bei 29
  //
  // WIRKT ERST BEI DER NAECHSTEN INSTALLATION. buildStreamPack() liest den
  // Schalter, waehrend es die Dateiliste baut; ein bereits installiertes
  // Release wird davon nicht beruehrt. Wer seine alten Releases auch lokal
  // haben will, installiert sie neu oder haelt sie offline.
  game.settings.register(MODULE_ID, SETTING.pinStills, {
    name: "Install the pictures a scene needs to draw",
    hint: "On keeps scene backgrounds and video stills on your disk, so a scene still "
        + "draws without a connection. Costs about two percent of a release. "
        + "Off streams those too. Applies to the next install, not to what is already there.",
    ...world, type: Boolean, default: true,
  })

  // Not a streaming setting at all, and that is the point.
  //
  // In `download` the same bucket serves an ordinary installation: every file is
  // fetched and written into the world exactly as the cloud route does it, and
  // nothing stays an address. That turns the beta into a measuring instrument
  // for a question that has been open since June, namely whether the object
  // store delivers a release faster than the origin does. Both routes then differ
  // in one thing only, where the bytes come from, which is what makes the
  // comparison worth anything.
  //
  // It also matters for a customer report from Australia: 45 minutes for an
  // install that used to take fifteen. The origin sits in Gravelines with two
  // hours of edge lifetime, the gate holds thirty days and fills one edge entry
  // for all customers at once.
  game.settings.register(MODULE_ID, SETTING.installMode, {
    name: "Beneos Stream, what an install does",
    hint: "stream keeps media remote. download fetches everything, like an ordinary install.",
    ...world, type: String, default: INSTALL_MODE.stream,
    choices: { [INSTALL_MODE.stream]: "Stream", [INSTALL_MODE.download]: "Download" },
  })

  for (const [what, seconds] of Object.entries(DEFAULT_BUDGET)) {
    game.settings.register(MODULE_ID, SETTING[`budget${what[0].toUpperCase()}${what.slice(1)}`], {
      name: `Beneos Stream budget, ${what} (seconds)`,
      hint: "0 switches the deadline off, which is what Foundry does by itself.",
      ...world, type: Number, default: seconds,
    })
  }

  game.settings.register(MODULE_ID, SETTING.maxConcurrent, {
    name: "Beneos Stream, parallel requests per scene",
    hint: "0 leaves it to Foundry, which starts every asset of a scene at once.",
    ...world, type: Number, default: DEFAULT_MAX_CONCURRENT,
  })
}

const read = (key, fallback) => {
  try { return game.settings.get(MODULE_ID, key) } catch (_) { return fallback }
}

/** Is streaming switched on AND usable? A mode without a key delivers nothing. */
export function streamEnabled() {
  return Boolean(read(SETTING.mode, false)) && Boolean(read(SETTING.key, ""))
}

/** Ist diese Welt als Pruefstand des Hauses gekennzeichnet? */
export function istPruefstand() {
  return Boolean(read(SETTING.bench, false))
}

/**
 * Nur der Schalter, ohne die Frage nach dem Schluessel.
 *
 * Gebraucht an genau einer Stelle: dort, wo der Schluessel geholt wird. An
 * `streamEnabled()` gehaengt liefe das ins Leere, denn diese Pruefung verlangt
 * bereits einen Schluessel, und eine Welt ohne kaeme nie dazu, sich einen zu
 * besorgen.
 */
export function streamMode() {
  return Boolean(read(SETTING.mode, false))
}

export function streamKey() {
  return String(read(SETTING.key, "") || "").trim()
}

let basisGemeldet = false

/**
 * DIE PRUEFUNG LIEGT AM LESEN UND NICHT NUR AM SCHREIBEN. Eine Welt, deren
 * Einstellung schon einen fremden Ursprung traegt, heilt damit beim naechsten
 * Lesen und braucht keinen Nachzug. Gemeldet wird einmal je Sitzung, sonst
 * schreibt die Leinwand die Konsole voll.
 */
export function streamBase() {
  const roh = String(read(SETTING.base, DEFAULT_BASE) || DEFAULT_BASE).replace(/\/+$/, "")
  const sauber = erlaubteBasis(roh)
  if (sauber) return sauber
  if (!basisGemeldet) {
    basisGemeldet = true
    console.warn(`Beneos Stream | Basis dieser Welt liegt nicht in der erlaubten Zone und wird nicht benutzt: ${roh.slice(0, 120)}`)
  }
  return DEFAULT_BASE
}

/* ------------------------------------------------- den Schluessel besorgen */

/**
 * Die Kennung dieser Welt: SHA-256 ueber `game.world.id`, 64 Zeichen Hex.
 *
 * Bewusst dieselbe Bildung wie in der Telemetrie (`beneos_analytics.js`), aber
 * hier noch einmal in vier Zeilen statt ueber deren Klasse. Grund: die
 * Telemetrie schaltet sich ab, sobald das Streaming laeuft
 * (`beneos_analytics.js:177`, die Zeile `if (globalThis.BeneosStream?.enabled())
 * return false` in `isEnabled()`; bis zum 07.11.2026 stand hier `:111`, und das
 * ist eine Fahne des Tour-Einbaus ohne Bezug zum Streaming).
 * Wer sich auf sie stuetzte, haette eine
 * Abhaengigkeit auf etwas, das in genau diesem Fall nicht arbeitet.
 */
async function weltKennung() {
  try {
    const roh = new TextEncoder().encode(String(game.world?.id || ""))
    const buf = await crypto.subtle.digest("SHA-256", roh)
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("")
  } catch (_) {
    return ""
  }
}

/**
 * Nach einem Schluesselwechsel jede Adresse dieser Welt mitziehen.
 *
 * WARUM DAS NICHT WARTEN DARF
 *
 * Der Schluessel steht im Pfad jeder gestreamten Adresse, und die Adressen
 * stehen in den Szenendokumenten auf der Platte. Wird er getauscht und bleiben
 * die Dokumente stehen, antwortet das Tor auf jede alte Adresse mit dem
 * durchsichtigen Bildpunkt: die Karten bleiben schwarz, die Vorschaubilder
 * fehlen, und NICHTS sagt warum. Genau dieser Zustand ist am 2026-09-06 beim
 * Fahren von TC-PRJ-STR-051 entstanden.
 *
 * Der Wechsel selbst wird ab jetzt vom Server allein ausgeloest, wenn eine
 * zurueckgenommene Zeile neu belegt wird (Aufgabe 193). Der Nutzer erfaehrt
 * davon sonst nichts, also muss der Nachzug im selben Atemzug laufen.
 *
 * ER KOSTET NICHTS AUSSER ZEIT. Zusagenliste, Zwischenspeicher und der Index
 * der geteilten Dateien fuehren seit Aufgabe 164 die Kennung statt der Adresse;
 * ein Wechsel kostet also keinen Offline-Vorrat. Gemessen an einer echten Welt:
 * 487 Dokumente in 12,6 Sekunden.
 *
 * Der Einbau ist bewusst nachsichtig: schlaegt der Nachzug fehl, wird das
 * gesagt und der Weltstart laeuft weiter. Ein halb umgeschriebener Bestand ist
 * schlechter als ein ganz alter, aber ein abgebrochener Weltstart ist am
 * schlechtesten.
 *
 * ER LAEUFT NIE ZWEIMAL NEBENEINANDER, und der Riegel ist nicht theoretisch.
 * Am 2026-09-06 auf 14.367 gemessen: der Lauf des Weltstarts arbeitete noch
 * (6.735 Felder, mehrere Sekunden), als ein zweiter dazukam. Beide schrieben,
 * beide meldeten eine eigene Zahl, und der Nutzer sah zwei Erfolgsmeldungen
 * mit verschiedenen Werten fuer ein und dasselbe Ereignis. Im Betrieb reichen
 * dafuer zwei gleichzeitig angemeldete Spielleitungen; die Bedingung
 * `isGM` schliesst nur Spieler aus, nicht die zweite Leitung.
 */
let _nachzugLaeuft = null

/**
 * Wie lange eine fremde Marke im Riegel als lebend gilt.
 *
 * Gemessen am 06.11.2026 dauert ein Lauf 89 Sekunden bei 239 Kreaturen, und
 * die Zahl waechst mit dem Bestand. Zehn Minuten sind deshalb reichlich
 * bemessen, und das ist Absicht: der Preis einer zu langen Frist ist ein Lauf,
 * der einmal ausfaellt und beim naechsten Weltstart nachgeholt wird. Der Preis
 * einer zu kurzen Frist sind zwei Laeufe nebeneinander, also genau das, was
 * dieser Riegel verhindern soll.
 */
const RIEGEL_FRIST_MS = 10 * 60 * 1000

/** Wie lange auf die Verteilung der eigenen Marke gewartet wird. */
const RIEGEL_WARTE_MS = 1500

function eigeneMarke(zweck = "") {
  let zufall = ""
  try { zufall = String(foundry.utils?.randomID?.(8) || "") } catch (_e) { zufall = "" }
  if (!zufall) zufall = String(Math.random()).slice(2, 10)
  // Der Zweck steht an vierter Stelle; `riegelEntscheid` liest nur die Zeit
  // an zweiter, eine Marke ohne Zweck bleibt gueltig.
  return `${game.userId || "?"}|${Date.now()}|${zufall}${zweck ? `|${zweck}` : ""}`
}

/**
 * Der Zweck, unter dem der Ruecklauf der fremden Flags den Weltriegel haelt
 * (`stream-fremdflaggen.mjs`, Kalt-Review W5 vom 17.11.2026).
 */
export const RUECKLAUF_ZWECK = "fremdflaggen"

/** Der Zweck einer Riegelmarke, oder "" ohne. */
function riegelZweck(marke) { return String(marke || "").split("|")[3] || "" }

/**
 * Den Riegel dieser WELT nehmen, oder absagen.
 *
 * WIE ER WIRKT, UND WO SEINE GRENZE LIEGT. Das ist keine Sperre im strengen
 * Sinn, denn Foundry bietet fuer eine Einstellung kein unteilbares Setzen: zwei
 * Spielleitungen koennen beide schreiben, und es gewinnt die Schreibung, die
 * zuletzt beim Server ankommt. Genau das ist hier die Grundlage. Nach dem
 * Schreiben wird gewartet und ERNEUT GELESEN, und weitergemacht wird nur, wenn
 * die eigene Marke stehen geblieben ist. Es gibt genau einen Endwert, also
 * kommen nicht beide durch.
 *
 * ES BLEIBT EIN RENNEN, und zwar genau so gross wie die Verteilung einer
 * Einstellung braucht. Deshalb ist der Lauf selbst nachsichtig gebaut und
 * nicht auf diesen Riegel angewiesen: ein zweiter Lauf findet nach einem
 * vollstaendigen ersten nichts mehr nachzuziehen und nach einem abgebrochenen
 * genau den Rest. Der Riegel spart Arbeit, er verhuetet keinen Schaden.
 *
 * @returns {Promise<string>} die eigene Marke, oder "" wenn abgesagt
 */
/**
 * Die ENTSCHEIDUNG des Riegels, getrennt von seinem Schreiben und Lesen.
 *
 * Sie steht fuer sich, weil sie die Haelfte ist, die man ohne Foundry pruefen
 * kann, und weil ihre Randfaelle die sind, die wehtun: eine unlesbare Marke
 * und eine Marke aus der Zukunft duerfen eine Welt nicht dauerhaft sperren.
 * Der Pruefsatz dazu ist `stream-riegel.test.mjs`.
 *
 * @param {string} stehendeMarke was in der Welteinstellung steht
 * @param {number} jetzt Zeitpunkt des Vergleichs, fuer den Pruefsatz setzbar
 * @returns {"frei"|"besetzt"|"abgelaufen"}
 */
export function riegelEntscheid(stehendeMarke, jetzt = Date.now()) {
  const steht = String(stehendeMarke || "")
  if (!steht) return "frei"
  // EINE UNLESBARE MARKE GILT ALS ABGELAUFEN und nicht als besetzt. Sonst
  // sperrte ein einziger kaputter Wert den Nachzug dieser Welt fuer immer, und
  // die Welt behielte ihre alten Adressen.
  const zeit = Number(steht.split("|")[1] || 0)
  if (!Number.isFinite(zeit) || zeit <= 0) return "abgelaufen"
  // AUCH EINE MARKE AUS DER ZUKUNFT GILT ALS ABGELAUFEN. Sie entsteht, wenn
  // eine Uhr falsch steht, und ohne diesen Zweig waere sie je nach Abstand
  // beliebig lange besetzt.
  const alter = jetzt - zeit
  if (alter < 0) return "abgelaufen"
  return alter < RIEGEL_FRIST_MS ? "besetzt" : "abgelaufen"
}

/** @param {string} [zweck] steht in der Marke, siehe `RUECKLAUF_ZWECK` */
export async function nachzugRiegelNehmen(zweck = "") {
  let marke = ""
  try {
    const steht = String(read(SETTING.nachzugRiegel, "") || "")
    const entscheid = riegelEntscheid(steht)
    if (entscheid === "besetzt") {
      console.log("Beneos Stream | Adressnachzug laeuft schon in einer anderen Sitzung dieser Welt")
      return ""
    }
    if (entscheid === "abgelaufen") {
      console.warn("Beneos Stream | Alte Riegelmarke im Adressnachzug, Frist abgelaufen, wird uebernommen")
    }
    marke = eigeneMarke(zweck)
    await game.settings.set(MODULE_ID, SETTING.nachzugRiegel, marke)
    await new Promise((fertig) => setTimeout(fertig, RIEGEL_WARTE_MS))
    if (String(read(SETTING.nachzugRiegel, "") || "") !== marke) {
      console.log("Beneos Stream | Adressnachzug einer anderen Sitzung hat den Riegel bekommen")
      return ""
    }
    return marke
  } catch (e) {
    // OHNE RIEGEL WIRD GELAUFEN, nicht abgesagt. Eine Welt mit alten Adressen
    // ist der Schaden, den dieser Lauf behebt; ein Lauf zu viel ist keiner.
    console.warn("Beneos Stream | Riegel des Adressnachzugs nicht setzbar, es wird ohne gelaufen:",
      e?.message || e)
    // IMMER "ohne-riegel", auch wenn oben schon eine Marke gebildet wurde.
    //
    // Gefunden am 07.11.2026 durch den Pruefsatz: hier stand
    // `marke || "ohne-riegel"`, und scheiterte das Schreiben, kam die Marke
    // zurueck. Der Aufrufer haette dann geglaubt, er halte den Riegel, obwohl
    // nachweislich nichts in der Welt steht. Ein Rueckgabewert, der eine
    // Zusicherung behauptet, die das Schreiben nicht gegeben hat, ist der
    // Anfang der naechsten Doppelausfuehrung.
    return "ohne-riegel"
  }
}

/**
 * Der Riegel fuer den Adressnachzug, mit Warten auf den Ruecklauf.
 *
 * Haelt der Ruecklauf der fremden Flags den Riegel beim Weltstart, saehe ein
 * Schluesselwechsel in einer anderen Sitzung ihn besetzt und sagte ab; die
 * Welt behielte dann die Adressen mit dem alten Schluessel bis zum naechsten
 * Wechsel (Kalt-Review W5 vom 17.11.2026). Darum wartet der Nachzug, bis der
 * Ruecklauf ihn freigibt, hoechstens die Riegelfrist, und versucht es dann
 * einmal. Haelt ein anderer Adressnachzug den Riegel, bleibt es beim Absagen:
 * der zieht dieselben Adressen nach.
 *
 * NACH DEM ALTER DER MARKE, UND DANACH GENAU EIN VERSUCH (stre-T-859). Bis
 * dahin zaehlte die Frist ab dem Beginn des Wartens und endete mit einer
 * Absage. Eine Marke, die ein Neuladen mitten im Ruecklauf liegen liess, hielt
 * den Nachzug so die volle Frist auf, und danach fiel er fuer diesen
 * Schluesselwechsel ganz aus (gemessen in RG-60 auf 30004, stre-T-068 B1).
 * Jetzt endet das Warten, sobald die Marke nicht mehr besetzt ist, also
 * spaetestens nach Ablauf ihrer Frist, und `nachzugRiegelNehmen` uebernimmt
 * sie dann wie jede abgelaufene Marke.
 *
 * DER RUECKLAUF WIRD VOR DEM ERSTEN VERSUCH ERKANNT, UND NACH DER FRIST KOMMT
 * KEIN VERSUCH MEHR (stre-T-867). Bis dahin versuchte der Nachzug es zuerst
 * und meldete am besetzten Riegel "laeuft schon in einer anderen Sitzung",
 * obwohl der Ruecklauf ihn hielt; nach abgelaufener Frist kam dieselbe Zeile
 * ein zweites Mal hinter der Warnung, denn der Riegel war ja noch besetzt.
 * Jetzt steht in diesem Fall genau die Warnung.
 */
export async function nachzugRiegelNehmenNachRuecklauf({ schritt = 2000, frist = RIEGEL_FRIST_MS } = {}) {
  const steht = riegelLesen()
  if (riegelZweck(steht) === RUECKLAUF_ZWECK && riegelEntscheid(steht) === "besetzt") {
    const frei = await riegelAbwarten({ schritt, frist, solange: (marke) => riegelZweck(marke) === RUECKLAUF_ZWECK })
    if (!frei) {
      console.warn("Beneos Stream | Adressnachzug: der Ruecklauf der fremden Flags gab den Riegel nicht frei, der Nachzug sagt ab")
      return ""
    }
  }
  return nachzugRiegelNehmen()
}

function riegelLesen() {
  try { return String(read(SETTING.nachzugRiegel, "") || "") } catch (_e) { return "" }
}

/**
 * Wartet, bis der Riegel nicht mehr besetzt ist (frei oder abgelaufen nach
 * `riegelEntscheid`), bis `solange` fuer die stehende Marke nein sagt oder bis
 * `frist` ab jetzt um ist. Nimmt den Riegel nicht; das tut danach der Aufrufer
 * mit `nachzugRiegelNehmen`, und nur dort wird eine alte Marke uebernommen.
 * Gemeinsam fuer den Adressnachzug und den Heillauf (stre-T-859), damit es
 * eine Wartelogik gibt und nicht zwei.
 *
 * @returns {Promise<boolean>} true, wenn das Warten nicht an der Frist endete
 */
export async function riegelAbwarten({ schritt = 2000, frist = RIEGEL_FRIST_MS, solange = () => true } = {}) {
  const haelt = () => {
    const steht = riegelLesen()
    return riegelEntscheid(steht) === "besetzt" && solange(steht)
  }
  const beginn = Date.now()
  while (haelt() && Date.now() - beginn < frist) {
    await new Promise((weiter) => setTimeout(weiter, schritt))
  }
  return !haelt()
}

export async function nachzugRiegelNehmenFuerPruefsatz() { return nachzugRiegelNehmen() }
export async function nachzugRiegelLoesenFuerPruefsatz(marke) { return nachzugRiegelLoesen(marke) }
/** Die Frist, damit der Pruefsatz nicht ihre Zahl wiederholen muss. */
export const RIEGEL_FRIST_FUER_PRUEFSATZ = RIEGEL_FRIST_MS
export const RIEGEL_WARTE_FUER_PRUEFSATZ = RIEGEL_WARTE_MS

export async function nachzugRiegelLoesen(marke) {
  if (!marke || marke === "ohne-riegel") return
  try {
    // NUR DIE EIGENE MARKE LOESEN. Haette eine andere Sitzung den Riegel in der
    // Zwischenzeit uebernommen, wuerde ein blindes Leeren ihren Lauf freigeben.
    if (String(read(SETTING.nachzugRiegel, "") || "") !== marke) return
    await game.settings.set(MODULE_ID, SETTING.nachzugRiegel, "")
  } catch (e) {
    console.warn("Beneos Stream | Riegel des Adressnachzugs nicht geloest:", e?.message || e)
  }
}

/**
 * Die Fortschrittszeile des Nachzugs.
 *
 * WARUM MIT EINEM ANTEIL UND NICHT NUR MIT TEXT: der Kunde soll sehen, dass
 * sich etwas bewegt, und 89 Sekunden ohne Bewegung sind fuer ihn ein Absturz.
 *
 * DIE GEWICHTE SIND GEMESSEN UND TROTZDEM UNGEFAEHR. Am 06.11.2026 lagen von
 * 89.110 ms rund 43.000 ms allein im Laden der vier Kompendien, also knapp die
 * Haelfte, und 168 ms im Durchsuchen. Danach sind die drei Abschnitte unten
 * gewichtet. Es ist eine Anzeige der Bewegung, keine Uhr, und sie darf nicht
 * als eine gelesen werden.
 */
function nachzugAnzeige() {
  const text = game.i18n.localize("BENEOS.Stream.KeyRotated.Running")
  let balken = null
  try { balken = ui.notifications?.info(text, { progress: true }) }
  catch (_e) { balken = null }
  if (!balken || typeof balken.update !== "function") {
    // Ohne Balken bleibt die gewoehnliche Meldung. Sie stand hier bis zum
    // 07.11.2026 allein und ist damit der belegte Rueckfall, nicht ein stiller.
    try { if (!balken) ui.notifications?.info(text) }
    catch (_e) { /* ohne Oberflaeche bleibt die Konsolenzeile */ }
    return { melde: () => {}, schliesse: () => {} }
  }
  const melde = (info) => {
    try {
      const von = Math.max(1, Number(info?.total || 1))
      const bei = Math.min(von, Math.max(0, Number(info?.current || 0)))
      let anteil = 0
      if (info?.phase === "world") anteil = 0.35 * (bei / von)
      else if (info?.phase === "kompendium-laden") anteil = 0.35 + 0.50 * (bei / von)
      else if (info?.phase === "familie") anteil = 0.85 + 0.13 * (bei / von)
      else return
      const wo = String(info?.docName || "").slice(0, 60)
      balken.update({ message: wo ? `${text} (${wo})` : text, pct: anteil })
    } catch (_e) { /* eine Anzeige darf den Lauf nie anhalten */ }
  }
  const schliesse = () => {
    try { balken.update({ message: text, pct: 1 }) } catch (_e) { /* siehe oben */ }
    try { ui.notifications?.remove?.(balken) } catch (_e) { /* siehe oben */ }
  }
  return { melde, schliesse }
}

/**
 * Der Nachzug, EINMAL je Browser und einmal je Welt.
 *
 * Die beiden Riegel liegen nebeneinander und ersetzen sich nicht: der eine
 * verhindert zwei Laeufe in derselben Seite, der andere zwei Laeufe in
 * derselben Welt aus zwei Seiten.
 */
async function adressenNachziehen() {
  if (_nachzugLaeuft) return _nachzugLaeuft
  _nachzugLaeuft = _adressenNachziehen().finally(() => { _nachzugLaeuft = null })
  return _nachzugLaeuft
}

async function _adressenNachziehen() {
  const marke = await nachzugRiegelNehmenNachRuecklauf()
  if (!marke) return
  const anzeige = nachzugAnzeige()
  try {
    const { schluesselNachziehen } = await import("../beneos-asset-path-repair.js")
    const bericht = await schluesselNachziehen({ onProgress: anzeige.melde })
    if (bericht?.grund === "nichts nachzuziehen") {
      console.log("Beneos Stream | Schluessel gewechselt, es stand keine alte Adresse in der Welt")
      return
    }
    ui.notifications?.info(game.i18n.format("BENEOS.Stream.KeyRotated.Done", {
      count: Number(bericht?.geaendert || 0),
    }))
  } catch (e) {
    console.error("Beneos Stream | Adressen nach dem Schluesselwechsel nicht nachgezogen:", e)
    ui.notifications?.error(game.i18n.localize("BENEOS.Stream.KeyRotated.Failed"))
  } finally {
    anzeige.schliesse()
    await nachzugRiegelLoesen(marke)
  }
}

/**
 * Holt den Streaming-Schluessel dieser Welt bei der Cloud und legt ihn ab.
 *
 * DAS MODUL WECHSELT IHN NIE VON SICH AUS
 *
 * Steht schon einer da, wird er als `vorhanden` mitgeschickt und behalten. Der
 * Schluessel steckt im Pfad jeder gestreamten Adresse und damit in jedem
 * Szenendokument auf der Platte; ein neuer machte jede installierte Szene
 * unsichtbar. Das Mitschicken dient nur dazu, dass die Cloud den bis dahin
 * handgetippten Schluessel in ihre Verwaltung uebernehmen kann.
 *
 * DIE CLOUD DARF IHN WECHSELN, und seit Aufgabe 193 tut sie das auch: war der
 * bisherige Wert zurueckgenommen, bekommt die Welt einen frischen, denn ein
 * zurueckgenommener Wert wird nie wieder ausgegeben. Kommt also ein anderer
 * Wert zurueck als der mitgeschickte, werden die Adressen dieser Welt im selben
 * Lauf nachgezogen (`adressenNachziehen`). Ohne diesen Nachzug waere der
 * Wechsel genau das, wogegen der Absatz darueber schuetzen soll.
 *
 * WARUM NICHT HINTER streamEnabled()
 *
 * Diese Pruefung verlangt einen nicht leeren Schluessel. Eine Welt ohne
 * Schluessel kaeme also nie dazu, sich einen zu holen. Aufgerufen wird deshalb
 * am Modus allein.
 *
 * Die Anmeldung laeuft wie ueberall gegen `api-scenepacker.php`: `s=` traegt
 * die `beneos-cloud-foundry-id`, und `credentials` bleibt aus, weil der Rand
 * `Access-Control-Allow-Origin: *` schickt und der Browser das mit
 * Anmeldedaten ablehnt.
 *
 * NIE ZWEI ABRUFE ZUGLEICH (MO-150). Seit MO-150 ruft auch die Anmeldung
 * (`schluesselNachAnmeldung` in `beneos-stream.mjs`), und die kann mit dem
 * Weltstart zusammenfallen. Ein Ruf, der einen laufenden Abruf derselben
 * Anmeldeepoche vorfindet, haengt sich an ihn an. Stammt der laufende aus
 * einer aelteren Epoche, wartet der Ruf auf ihn und holt danach selbst: eine
 * Anmeldung, die waehrend des Abrufs begann, bekaeme sonst dessen Antwort, und
 * eine 409 von vor der Anmeldung liesse sie ohne Schluessel (MO-148). Gewartet
 * wird in einer Schleife: waehrend des Wartens kann ein Ruf einer anderen
 * Epoche den naechsten Abruf begonnen haben, und auch auf den wird gewartet.
 *
 * `nurOhneSchluessel` (die Anmeldung): brachte der abgewartete Abruf schon
 * einen Schluessel, holt der Ruf keinen zweiten. Ein anderer Wert mitten in der
 * Sitzung startete sonst den Adressnachzug (Plan-Review MO-150 B7).
 *
 * @param {{ nurOhneSchluessel?: boolean }} [optionen]
 * @returns {Promise<string>} der gueltige Schluessel, oder "" wenn es nicht ging
 */
export async function ensureStreamKey({ nurOhneSchluessel = false } = {}) {
  const cloud = game.beneos?.cloud
  const meineEpoche = cloud?.anmeldeEpoche?.() ?? 0
  while (laufenderAbruf) {
    const vorgaenger = laufenderAbruf
    if (vorgaenger.epoche === meineEpoche) return vorgaenger.promise
    await vorgaenger.promise.catch(() => {})
  }
  if (nurOhneSchluessel && streamKey()) return streamKey()
  const eintrag = { epoche: meineEpoche, promise: null }
  eintrag.promise = holeStreamKey().finally(() => {
    if (laufenderAbruf === eintrag) laufenderAbruf = null
  })
  laufenderAbruf = eintrag
  return eintrag.promise
}

/** Der laufende Abruf von `ensureStreamKey`, mit der Epoche, unter der er begann. */
let laufenderAbruf = null

async function holeStreamKey() {
  const vorhanden = streamKey()

  const welt = await weltKennung()
  if (!welt) {
    console.warn("Beneos Stream | Weltkennung nicht bildbar, Schluessel wird nicht geholt")
    return vorhanden
  }

  let sid = ""
  try { sid = String(game.settings.get(MODULE_ID, "beneos-cloud-foundry-id") || "") } catch (_) { sid = "" }
  if (!sid) {
    // Ohne Anmeldung gibt es keinen Schluessel. Das ist kein Fehler, sondern
    // der Zustand vor dem ersten Cloud-Login.
    console.log("Beneos Stream | noch keine Cloud-Anmeldung, Schluessel wird spaeter geholt")
    return vorhanden
  }

  // DER GRIFF MUSS `game.beneos` MITNEHMEN, sonst zeigt diese Adresse immer
  // auf die Produktionswolke. `globalThis.BeneosUtility` wird im ganzen Modul
  // NIE gesetzt; das Einzige, was es gibt, ist `game.beneos.BeneosUtility`
  // aus dem `init`-Haken in `beneos_module.js`. Der Oder-Zweig fing das still
  // auf, und damit war die versteckte Welt-Einstellung
  // `beneos-cloud-base-url` fuer den Schluesselabruf ohne Wirkung, also genau
  // der Zweck, fuer den sie da ist.
  //
  // Am 06.11.2026 am Teststand 30003 gemessen, mit der Einstellung auf
  // `https://dev.beneos.invalid`:
  //
  //   cloudBase() ueber game.beneos        https://dev.beneos.invalid
  //   was dieser Code vorher nahm          https://beneos.cloud
  //   was er jetzt nimmt                   https://dev.beneos.invalid
  //
  // Dieselbe Kette steht in `cloud-v2/services/whats-new-api.mjs`, dort war
  // sie von Anfang an vollstaendig.
  const basis = (globalThis.BeneosUtility?.cloudBase?.()
    ?? game.beneos?.BeneosUtility?.cloudBase?.()
    ?? "https://beneos.cloud").replace(/\/+$/, "")
  const body = new URLSearchParams({
    s: sid,
    a: "get_stream_key",
    world_hash: welt,
    label: String(game.world?.title || "").slice(0, 96),
  })
  if (vorhanden) body.set("vorhanden", vorhanden)

  try {
    // MO-148: die Anmeldeepoche VOR dem Abruf. Eine Anmeldung, die beginnt,
    // waehrend der Abruf unterwegs ist, gewinnt gegen seine 409 (siehe unten).
    // Im try, damit auch ein Wurf hier in den Fehlerweg unten faellt.
    const epoche = game.beneos?.cloud?.anmeldeEpoche?.() ?? 0
    const antwort = await fetch(`${basis}/api-scenepacker.php`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      credentials: "omit",
    })
    const daten = await antwort.json()
    // stre-T-230: 409 heisst seit RG-326, der Server haelt den Schluessel
    // zurueck. Nur die Konsole zu beschreiben liess den Kunden ohne Grund vor
    // schwarzen Karten stehen. Schluessel und Kennung bleiben stehen, und es
    // gibt bewusst keinen zweiten Abruf.
    //
    // MO-148: 409 "withheld" ist KEINE SICHERE AUSSAGE UEBER EINEN VERLUST.
    // Der Server antwortet so nur, wenn die Kennung beim Anmelden des Abrufs
    // diesem Konto gehoerte und unter der Bindungssperre einen Augenblick
    // spaeter nicht mehr (cloud-server database-manager.php
    // streamKeyUnterBindung, api-scenepacker.php sp_action_get_stream_key):
    // ein Rennen mit einer Umbindung oder Verdraengung. Eine wirklich
    // ungebundene Kennung bekommt HTTP 200 "Unauthorized" und landet unten.
    // Darum entscheidet hier, wie bei den Importen (MO-142), ein frisches
    // check=1 ueber bindungPruefen. Die Epoche von vor dem Abruf geht mit, so
    // gewinnt eine Anmeldung, die waehrend des Abrufs begann. Bestaetigt
    // check=1 den Verlust, entzieht bindungPruefen und zeigt den Hinweis
    // (einmal je verlorener Bindung, sonst SignInLost einmal je Sitzung).
    //
    // Seit clou-T-531 traegt dieselbe 409 auch "das Konto ist gerade
    // beschaeftigt", unterschieden im Feld reason. Nur reason "busy" ist
    // bekannt harmlos: dann bleibt alles stehen, und der naechste Weltstart
    // fragt erneut. "withheld", ein fehlendes reason (Altserver) und jeder
    // unbekannte Wert fuehren zur Nachfrage, das Modul raet nicht.
    if (antwort.status === 409) {
      if (daten?.reason === "busy") {
        console.warn("Beneos Stream | Schluessel vorlaeufig nicht verfuegbar:", daten?.message || 409)
        return vorhanden
      }
      console.warn("Beneos Stream | Schluessel zurueckgehalten:", daten?.message || 409)
      // Scheitert die Nachfrage selbst, bleibt alles stehen; der Fehlerweg
      // unten ("konnte nicht geholt werden") wuerde den Abruf falsch benennen.
      try {
        await game.beneos?.cloud?.bindungPruefen?.({ epoche })
      } catch (_err) {
        console.warn("Beneos Stream | Bindung nicht nachgeprueft, es bleibt alles stehen")
      }
      return vorhanden
    }
    if (daten?.status !== "ok" || !daten?.stream_key) {
      console.warn("Beneos Stream | Schluessel nicht erhalten:", daten?.message || antwort.status)
      return vorhanden
    }

    // DIE BASIS ZUERST, DANN DER SCHLUESSEL. Beide bilden zusammen die Wurzel
    // jeder Toradresse. Der Nachzug unten baut sein Ziel aus dem, was in den
    // Einstellungen steht; stuende die Basis noch auf dem alten Wert, schriebe
    // er die halbe Welt auf eine Wurzel, die es nicht mehr gibt.
    if (daten.base) {
      const sauber = erlaubteBasis(daten.base)
      if (!sauber) {
        console.warn(`Beneos Stream | Basis des Servers abgelehnt, sie liegt nicht in der erlaubten Zone: ${String(daten.base).slice(0, 120)}`)
      } else if (sauber !== streamBase()) {
        await game.settings.set(MODULE_ID, SETTING.base, sauber)
      }
    }

    // DER AUSLIEFERUNGSWEG KOMMT VOM SERVER, NICHT AUS DER WELT.
    //
    // Streaming ist der Normalfall. Es gibt aber Aufbauten, die es bauartbedingt
    // nicht bedienen kann: gemeldet am 2026-09-16 zwei Rechner an einem Switch,
    // ganz ohne Internet. Dort ist die Leitung nicht langsam, dort gibt es
    // keine. Ein solches Konto wird beim Betreiber auf `download` gestellt und
    // installiert seine Karten danach wieder vollstaendig auf die Platte.
    //
    // DIE VORGABE DES SERVERS GEWINNT, auch gegen eine von Hand gesetzte
    // Einstellung. Sonst wuesste hinterher niemand mehr, welche Welt auf
    // welchem Weg laeuft, und der Betreiber koennte eine Freischaltung nicht
    // zurueckholen. Wer die Einstellung ueber die Konsole umlegt, hat sie bis
    // zum naechsten Weltstart.
    //
    // FEHLT DAS FELD, WIRD NICHTS ANGEFASST. Ein aelterer Server schickt es
    // nicht mit, und eine Welt darf durch eine Aussage, die niemand getroffen
    // hat, nicht den Weg wechseln. Das ist auch die Reihenfolge fuer die
    // Auslieferung: erst der Server, dann das Modul.
    const gewuenscht = String(daten.install_mode || "").trim().toLowerCase()
    if (gewuenscht === INSTALL_MODE.stream || gewuenscht === INSTALL_MODE.download) {
      if (gewuenscht !== installMode()) {
        await game.settings.set(MODULE_ID, SETTING.installMode, gewuenscht)
        // Die Erklaerung wird wieder faellig, und zwar in BEIDE Richtungen.
        // Der Dialog hat je Weg einen eigenen Text, und `introSeen` ist ein
        // einzelnes Haekchen. Ohne diese Zeile bekaeme ein frisch
        // freigeschalteter Kunde weiterhin nur den Streaming-Text zu sehen,
        // also genau den, der fuer ihn in jedem Satz falsch ist.
        await game.settings.set(MODULE_ID, SETTING.introSeen, false)
        console.log(`Beneos Stream | Auslieferungsweg vom Server: ${gewuenscht}, `
          + `die Erklaerung wird einmal erneut gezeigt`)
      }
    } else if (gewuenscht !== "") {
      // Ein Wert, den dieses Modul nicht kennt, wird NICHT uebernommen und auch
      // nicht verschwiegen. Uebernaehme es ihn, stuende in der Welt ein Modus,
      // den kein Zweig des Installers behandelt.
      console.warn(`Beneos Stream | Unbekannter Auslieferungsweg "${gewuenscht}" vom Server, `
        + `es bleibt bei ${installMode()}`)
    }

    if (daten.stream_key !== vorhanden) {
      // Nur schreiben, wenn sich wirklich etwas aendert. Eine Einstellung zu
      // setzen ist in Foundry ein Weltschreibvorgang und wird an alle Spieler
      // verteilt; das bei jedem Weltstart zu tun waere Laerm ohne Anlass.
      await game.settings.set(MODULE_ID, SETTING.key, String(daten.stream_key))
      console.log(`Beneos Stream | Schluessel ${vorhanden ? "ersetzt" : "erhalten"}, Spiegel: ${daten.spiegel || "ueber den Takt"}`)
      // NICHT ABGEWARTET, und das ist der Kern von OP-PRJ-193.
      //
      // Gemessen am 06.11.2026 dauert der Nachzug 89 Sekunden bei 239
      // Kreaturen. Ein `await` hier haelt nicht Foundry auf, denn `Hooks.#call`
      // gibt den Rueckgabewert einer Rueckrufstelle ungewartet zurueck
      // (`foundry.mjs`, Fassung 13 und 14), und der Hook `ready` laeuft erst
      // nach `await this.canvas.initializing`. Es hielt aber den EIGENEN
      // Weltstart auf: alles, was in `beneos-stream.mjs` nach `ensureStreamKey`
      // kommt, lag damit anderthalb Minuten still, also der
      // Einfuehrungsdialog, die Speicherzusage und die Szenenwache.
      //
      // Der Schluessel steht zu diesem Zeitpunkt SCHON in der Einstellung, drei
      // Zeilen darueber. Das Streaming arbeitet also mit dem neuen Schluessel,
      // waehrend die Dokumente noch den alten tragen; die Karten zeigen fuer
      // die Dauer des Laufs ihr Ersatzbild und werden unter dem Kunden richtig.
      // Betreiberentscheid 07.11.2026, und es ist die Zusage, die zu diesem Weg
      // gehoert.
      //
      // Das `catch` ist der Riegel gegen eine kuenftige Fassung von
      // `_adressenNachziehen`, die nicht mehr selbst faengt. Heute faengt sie.
      if (vorhanden) {
        adressenNachziehen().catch((e) => {
          console.error("Beneos Stream | Adressnachzug im Hintergrund gescheitert:", e)
        })
      }
    }
    return String(daten.stream_key)
  } catch (e) {
    // Ein Netzfehler darf den Weltstart nicht aufhalten. Ohne Schluessel
    // bleibt das Streaming schlicht aus, und der naechste Start versucht es
    // wieder.
    console.warn("Beneos Stream | Schluessel konnte nicht geholt werden:", e?.message || e)
    return vorhanden
  }
}

export function localCacheEnabled() {
  return Boolean(read(SETTING.localCache, true))
}

/** Host of the gate, used to decide which requests this module may touch. */
export function streamHost() {
  try { return new URL(streamBase()).host } catch (_) { return "" }
}

/**
 * Liegen die Bilder einer Szene oertlich, oder kommen sie vom Tor?
 *
 * DER RUECKFALLWERT IST DERSELBE WIE DIE VORGABE BEI DER REGISTRIERUNG, und
 * das war er bis zum 06.11.2026 nicht. Dort stand `true`, hier `false`. Der
 * Rueckfall greift nur, wenn `game.settings.get` wirft, also solange der
 * Schalter nicht registriert ist; heute ruft ihn niemand so frueh, der Schaden
 * war also keiner. Zwei Vorgaben fuer einen Schalter sind trotzdem eine Falle,
 * die beim naechsten frueheren Aufruf zuschnappt.
 *
 * `true` ist dabei die vorsichtige Seite: ein Standbild auf der Platte laesst
 * eine Szene ohne Verbindung zeichnen. `false` haette sie gestreamt, und ohne
 * Netz bliebe die Flaeche leer.
 *
 * WARUM `streamEnabled()` daneben anders aussieht: dort steht bei der
 * Registrierung `true` und im Lesesatz `false`, und das bleibt so. Ein nicht
 * lesbarer Schalter heisst dort "nicht streamen", und das ist die Seite, auf
 * der nichts kaputtgeht. Hier ist die vorsichtige Seite die andere.
 */
export function pinStillsEnabled() {
  return Boolean(read(SETTING.pinStills, true))
}

/** `stream` or `download`. Anything unreadable counts as `stream`. */
export function installMode() {
  const value = String(read(SETTING.installMode, INSTALL_MODE.stream) || "").trim()
  return value === INSTALL_MODE.download ? INSTALL_MODE.download : INSTALL_MODE.stream
}

export function downloadMode() {
  return installMode() === INSTALL_MODE.download
}

/**
 * Kann diese Welt einen Offline-Vorrat nutzen? Wahr heisst: nein.
 *
 * Eine eigene Frage neben `downloadMode()`, weil sie etwas anderes fragt. In
 * einer Download-Welt liest der Abruf nicht aus dem Speicher
 * (`stream-fetch.mjs`, `measuring`), eine Zusage dort buchte also Kontingent
 * am Tor fuer Dateien, die offline nie gelesen werden (stre-T-056 Teil D,
 * Betreiberentscheid 17.12.2026 "Sperren mit Hinweis"). Kommt eine zweite
 * Ursache dazu, aendert sich nur diese Funktion; die Wachen in `karteZusagen`,
 * `offlineHalten`, `schalteKarte`, `ordnerDialog` und `beimWeltstart` fragen
 * alle hier.
 */
export function offlineVorratAus() {
  return downloadMode()
}

/**
 * Darf dieser Nutzer Offline-Daten aendern? (MO-209)
 *
 * Der Offline-Vorrat steht in Welteinstellungen (`offlineHeld`,
 * `offlineGeteilt`). Foundry laesst eine Welteinstellung nur schreiben, wenn
 * der Nutzer das Recht SETTINGS_MODIFY hat (v13 `setting.mjs` :71-73 und
 * :81-93, v14 :75-77 und :85-97). Ein Assistenz-Spielleiter hat `isGM`, das
 * Recht aber nur, wenn der Weltbesitzer es ihm gibt. Ohne Recht scheitert das
 * Speichern erst NACH dem Abruf, und die Karte liegt ohne Eintrag im Speicher.
 * Deshalb fragt jede Stelle, die den Vorrat auf Nutzerwunsch aendert, vorher
 * hier, und nicht nach `isGM` allein. Ausnahme ist das Heilen (MO-218): holen
 * darf jeder Spielleiter, ohne Recht entsteht nur kein Eintrag. Die automatischen Laeufe beim Weltstart
 * und beim Raeumen pruefen nur `isGM` und verlassen sich darauf, dass ein
 * abgewiesenes Schreiben `false` meldet (MO-164). Ein Spieler mit dem Recht bleibt draussen: das
 * Kontingent haengt am Konto des Weltbesitzers.
 */
export function offlineSchreibrecht(nutzer = globalThis.game?.user) {
  return Boolean(nutzer?.isGM) && nutzer?.can?.("SETTINGS_MODIFY") === true
}

/**
 * Liefert dieser Lauf TORADRESSEN oder DATEIEN?
 *
 * Die Frage gehoert hierher, neben `installMode()`, weil jeder
 * Installationsweg sie stellt: der Kartenweg in `stream-install.mjs`, der
 * Kreaturen-Installer in `beneos_cloud.js`, und mit `OP-PRJ-140` kommen
 * Gegenstaende und Zauber dazu. Bis zum 2026-11-05 hatte sie drei
 * verschiedene Formen im Bestand, und eine vierte war eingeladen.
 *
 * DREI BEDINGUNGEN MUESSEN ZUSAMMEN STIMMEN, nicht eine. Ohne Schluessel
 * waere die Toradresse unbrauchbar, und ein Dokument mit unbrauchbarer
 * Adresse ist schlimmer als eine heruntergeladene Datei: es ueberlebt den
 * Rueckbau der Modulfassung. Heute verlangt `streamEnabled()` den Schluessel
 * schon selbst, aber darauf darf sich diese Antwort nicht stuetzen.
 *
 * Wirft nie. Sind die Einstellungen noch nicht registriert, faellt der
 * Zweifel zugunsten der Datei auf der Platte aus.
 */
export function lieferungStreamt() {
  try {
    return !downloadMode() && streamEnabled() && !!streamKey()
  } catch (_e) {
    return false
  }
}

const seconds = (key, fallback) => {
  const value = Number(read(key, fallback))
  return Number.isFinite(value) && value >= 0 ? value : fallback
}

/** How long this one file may take, in milliseconds. 0 means no deadline. */
export function budgetFor(url) {
  const path = String(url || "").split("#")[0]
  if (VIDEO_EXT.test(path)) return seconds(SETTING.budgetVideo, DEFAULT_BUDGET.video) * 1000
  if (AUDIO_EXT.test(path)) return seconds(SETTING.budgetAudio, DEFAULT_BUDGET.audio) * 1000
  // Die ROUTE entscheidet, nicht die Dateiendung. Ein Kreaturenbild und das
  // Standbild einer Karte heissen beide `.webp`, und ihre Groessen liegen um
  // den Faktor zehn auseinander. Fuer alles, was keine Toradresse ist, bleibt
  // es beim Bildbudget: eine Datei auf der eigenen Platte hat keinen Rand,
  // der sie verzoegert, und ein fremdes Bild gehoert uns nicht.
  if (zerlegeAdresse(path)?.raum === "kreatur") {
    return seconds(SETTING.budgetCreature, DEFAULT_BUDGET.creature) * 1000
  }
  return seconds(SETTING.budgetImage, DEFAULT_BUDGET.image) * 1000
}

/** How long a whole scene may take to draw before the watchdog steps in. */
export function drawBudget() {
  return seconds(SETTING.budgetDraw, DEFAULT_BUDGET.draw) * 1000
}

export function maxConcurrent() {
  return seconds(SETTING.maxConcurrent, DEFAULT_MAX_CONCURRENT)
}

/**
 * VIER ADRESSFORMEN, UND BIS AUF EINE ENTSCHEIDET DER PRAEFIX.
 *
 * Eine Karte liegt unter `/a/<schluessel>/<release>/<variante>/<pfad>`, eine
 * Kreatur unter `/c/<schluessel>/<release>/<pfad>`, ein Gegenstand oder Zauber
 * unter `/l/<schluessel>/<release>/<pfad>`, eine geteilte Datei unter
 * `/s/<schluessel>/<release>/<variante>/shared/<sha256>/<name>` (seit T-056;
 * Release und Variante nennen das Traegerrelease, ueber das das Tor das Recht
 * prueft). Der Unterschied ist nicht
 * Geschmack: eine Karte gibt es in 4K und HD, eine Kreatur nicht, Beute auch
 * nicht. Was es nicht gibt, bekommt auch kein leeres Pfadstueck.
 *
 * DIESE AUFZAEHLUNG STAND BIS ZUM 08.11.2026 AUF DREI und nannte den geteilten
 * Raum nicht, obwohl er zwanzig Zeilen weiter unten steht. Eine Kopfzeile, die
 * eine Menge BEHAUPTET, veraltet still und wird zuerst gelesen. Die Menge, auf
 * die sich Code stuetzen darf, ist deshalb `STREAM_RAUM_BUCHSTABE` weiter
 * unten, und nicht dieser Satz.
 *
 * Die Zuordnung haengt am Namen des Releases und an nichts sonst. Genauso
 * entscheidet es das Tor, dort heisst dieselbe Pruefung `istKreatur` und
 * bewacht zwei Stellen: den Lesezugriff auf `/a/` und den SCHREIBENDEN
 * Zugriff auf `/offline/`. Zwei Seiten, eine Regel; weicht eine ab, bekommt
 * ein Kunde entweder nichts oder zu viel.
 */
export const KREATUR_PRAEFIX = "beneos_ct_"

/** Gehoert dieses Release in den Kreaturenraum? Nur der Praefix zaehlt. */
export function istKreatur(release) {
  return String(release || "").startsWith(KREATUR_PRAEFIX)
}

/**
 * DER BEUTERAUM: GEGENSTAENDE UND ZAUBER, seit 2026-11-08.
 *
 * EIN PRAEFIX FUER BEIDE ARTEN, Betreiberentscheid vom 07.11.2026. Die
 * Inhaltsart steht im Ordner INNERHALB des Release und nicht im Releasenamen,
 * also gibt es hier einen Praefix und nicht zwei. Dieselbe Zeichenkette steht
 * an zwei weiteren Stellen, und alle drei muessen zugleich mitgehen:
 *
 *   Tor    `beneos-stream-worker/src/index.js`, `BEUTE_PRAEFIX`
 *   Cloud  `database-manager.php`, `DatabaseManager::STREAM_BEUTE_PRAEFIX`
 *
 * Weicht eine ab, bekommt ein Kunde entweder nichts oder zu viel: das Tor
 * weist den Namen seinem Raum nicht mehr zu, und auf der meldenden Stufe des
 * Riegels waere er damit ueber die Kartenroute erreichbar.
 */
export const BEUTE_PRAEFIX = "beneos_lt_"

/** Gehoert dieses Release in den Beuteraum? Nur der Praefix zaehlt. */
export function istBeute(release) {
  return String(release || "").startsWith(BEUTE_PRAEFIX)
}

/**
 * DER GETEILTE RAUM: EINE DATEI LIEGT EINMAL, UNTER IHREM INHALT, seit 2026-11-08.
 *
 * WARUM ER KEIN RELEASE HAT. Gemessen am 06.11.2026 ueber alle 151 Manifeste:
 * 4.854,0 von 98.052,8 MB sind mehrfach gehalten, und 72 Prozent davon ist Ton.
 * `36-02_wizard_of_wines_2f.ogg` liegt mit 9,19 MB in NEUNZEHN Releases. Ein
 * Release in die Adresse zu schreiben waere also willkuerlich, und genau das
 * ist der Punkt: der Vorratsschluessel soll an KEINEM Release haengen. Laeuft
 * das Recht eines Release ab oder verschwindet es, bleibt der Eintrag lesbar.
 *
 * WARUM `release` HIER EIN RAUMNAME IST UND KEIN RELEASE. Der Vorratsschluessel
 * ist dreiteilig, `release|variant|pfad`, und die drei Felder sind
 * Namensraeume und keine Sachaussagen. Eine Kreatur traegt dort schon heute ein
 * LEERES Variantenstueck, ausdruecklich so entschieden, weil ein viertes Feld
 * jeden bestehenden Vorrat eines Bestandskunden umgeschrieben haette. Dieselbe
 * Bauart traegt den geteilten Raum:
 *
 *   `release`  `shared`      der Raumname
 *   `variant`  die `sha256`  64 Hexzeichen, genau die Form der Torroute
 *   `pfad`     der Dateiname ein Segment, ohne Schraegstrich
 *
 * Der Schluessel lautet damit `shared|<sha256>|<name>`, ohne Formatwechsel.
 *
 * EIN ZUSAMMENSTOSS MIT EINEM ECHTEN RELEASE IST AUSGESCHLOSSEN, und zwar
 * nicht, weil `shared` ein unwahrscheinlicher Name ist, sondern weil jedes
 * echte Release ein Praefix traegt: `beneos_bm_`, `beneos_ct_` oder
 * `beneos_lt_`. Keines davon ist `shared`.
 */
export const GETEILT_RAUM = "shared"

/**
 * Eine geteilte Datei erkennt man an ihrem Pfad.
 *
 * `map_assets/` ist der Ordner, in dem die Symbole und Hilfsbilder liegen, die
 * jede Beneos-Szene zieht: Kompass, Bedienleiste, Stop-Symbol. Sie gehoeren
 * keinem Ort im Manifest, deshalb kennt sie keine Karte.
 *
 * Die Regel steht bewusst an EINER Stelle. Wer sie an zwei Orten schreibt,
 * bekommt frueher oder spaeter zwei verschiedene Antworten auf dieselbe Datei,
 * und dann liegt etwas im Vorrat, das niemand mehr freigibt.
 *
 * UMGEZOGEN AM 2026-11-08 AUS `stream-offline.mjs`, und zwar nicht aus
 * Ordnungsliebe: `vorratsSchluessel` in `stream-fetch.mjs` braucht sie, und
 * `stream-offline.mjs` importiert aus `stream-fetch.mjs`. Ein Import in die
 * andere Richtung waere ein Zyklus. Hier liegt sie bei `assetUrl` und
 * `zerlegeAdresse`, also bei den uebrigen Adressregeln, und beide Dateien
 * importieren von hier ohnehin schon.
 */
export function istGeteilteDatei(url) {
  return /\/map_assets\//.test(String(url || ""))
}

/**
 * Gehoert dieser Dreiklang in den geteilten Raum?
 *
 * BEIDES WIRD GEPRUEFT, der Raumname UND die Form der Pruefsumme. Der Grund ist
 * derselbe, aus dem `zerlegeAdresse` den Buchstaben exakt prueft: eine Variante,
 * die keine Pruefsumme ist, ergaebe eine Adresse, die das Tor mit 400 abweist,
 * und eine Abweisung des Tors kommt als 200 mit 42 Byte, also als leeres Bild
 * OHNE Fehlermeldung. Die Form ist hier der einzige Riegel, den dieser Raum
 * hat, denn einen Releasenamen, an dem ein Riegel greifen koennte, gibt es
 * nicht.
 */
export function istGeteilterRaum(release, variant) {
  return String(release || "") === GETEILT_RAUM
      && /^[a-f0-9]{64}$/.test(String(variant || ""))
}

/**
 * DAS KARTENPRAEFIX, dieselbe Zeichenkette wie `KARTE_PRAEFIX` am Tor
 * (`beneos-stream-worker/src/index.js`). Das Tor laesst `/s/` seit stre-T-052
 * nur fuer Karten zu (`raumFuer(release) !== "karte"` gibt 404 wrong-space).
 */
export const KARTE_PRAEFIX = "beneos_bm_"

/**
 * Ist das ein Traegerrelease, das das Tor fuer `/s/` annimmt?
 *
 * SEIT T-056 (13.11.2026) TRAEGT DIE GETEILTE ADRESSE EIN RELEASE. Das Tor
 * prueft das Recht des Kunden an genau diesem Release und ob die Pruefsumme in
 * dessen Manifest steht. Der Vorratsschluessel bleibt release-frei
 * (`shared|<sha256>|<name>`); das Release steht nur in der Adresse.
 *
 * Positiv gefragt, wie am Tor: eine Karte mit einem Segment, das die Route
 * durchlaesst (`validSegment`, `/^[A-Za-z0-9_.-]{1,120}$/`). Alles andere
 * ergibt keine Adresse, denn das Tor wiese sie ab.
 *
 * `.` und `..` passen auf die Segmentregel und sind trotzdem kein Traeger: die
 * URL-Normalisierung von Browser und fetch loest sie auf, und aus der
 * siebenteiligen Adresse wird die alte fuenfteilige, die das Tor mit 404
 * no-route beantwortet. Fuer das Release schliesst das Kartenpraefix sie aus.
 */
function istTraeger(traeger) {
  const r = String(traeger?.release ?? "")
  const v = String(traeger?.variant ?? "")
  const segment = /^[A-Za-z0-9_.-]{1,120}$/
  return r.startsWith(KARTE_PRAEFIX) && segment.test(r) && segment.test(v) && !/^\.{1,2}$/.test(v)
}

/**
 * DIE RAUMBUCHSTABEN, AN EINER STELLE.
 *
 * Jeder Raum traegt den Schluessel als ZWEITES Pfadstueck, und jede Stelle, die
 * eine Toradresse vorzeigbar machen will, muss den Buchstaben kennen, um das
 * Stueck zu finden. Bis zum 08.11.2026 kannte jede dieser Stellen ihre eigene
 * Teilmenge, und zwei davon kannten nur `a` und `c`.
 *
 * GEMESSEN AM 08.11.2026, UND ES WAR EIN LECK: `ohneSchluesselImText()` in
 * `stream-report.mjs` liess den echten Streamschluessel in einer Beuteadresse
 * und in einer geteilten Adresse STEHEN. Diese Funktion haengt an `console.*`,
 * also an dem Weg, auf dem ein Schluessel am leichtesten das Haus verlaesst:
 * eine Konsolenmitschrift ist genau das, was ein Kunde in einen Supportkanal
 * einfuegt. Beide Raeume sind am 08.11.2026 entstanden, die Maske ist aelter,
 * und sie ist nicht mitgewachsen.
 *
 * WARUM DIE BUCHSTABEN HIER STEHEN UND NICHT IN DER MASKE. Eine Maske, die
 * ihre eigene Liste fuehrt, ist von einer arbeitenden nicht zu unterscheiden,
 * solange die Liste reicht. Sie faellt erst auf, wenn ein Raum dazukommt, und
 * dann faellt sie niemandem auf, weil nichts rot wird. Mit einer Quelle muss
 * ein fuenfter Raum an EINER Stelle eingetragen werden, und
 * `stream-maske.test.mjs` haelt die Gesamtmenge gegen die Buchstaben, die
 * `assetUrl()` wirklich baut.
 *
 * DIE SCHLUESSEL SIND DIE RAUMNAMEN, DIE `zerlegeAdresse()` ZURUECKGIBT, und
 * das ist kein Zufall, sondern die Verbindung: wer den Raum einer Adresse
 * kennt, kennt damit ihren Buchstaben. Die Variante steht NICHT in dieser
 * Tabelle. Ob ein Raum eine traegt, sagt `zerlegeAdresse()` am Feld `variant`
 * schon, und eine zweite Aussage darueber waere die, die auseinanderlaeuft.
 */
/**
 * Das Schema der schluesselfreien Form, mit Doppelpunkt und ohne Schraegstriche.
 *
 * Steht als Konstante, weil ihn drei Stellen brauchen: der Bauer
 * (`platzhalterAdresse`), der Leser (`zerlegeAdresse`) und die Frage, ob eine
 * Zeichenkette ueberhaupt eine von uns ist (`istPlatzhalter`). Dreimal
 * `"beneos:"` getippt heisst, dass eine Umbenennung zwei Stellen trifft und die
 * dritte still stehenbleibt.
 */
export const PLATZHALTER_SCHEMA = "beneos:"

export const STREAM_RAUM_BUCHSTABE = Object.freeze({
  karte: "a",
  kreatur: "c",
  beute: "l",
  geteilt: "s",
})

// Ein Release an der Schluesselstelle ist kein Schluessel: Altwert `/a//<release>`.
const RELEASE_PRAEFIXE = Object.freeze([KARTE_PRAEFIX, KREATUR_PRAEFIX, BEUTE_PRAEFIX])
export const KEIN_RELEASE = `(?!${RELEASE_PRAEFIXE.join("|")})`

/*
 * Eine Toradresse mit Schluessel, in jedem Raum der Tabelle oben. Gebaut aus
 * der Tabelle und nicht abgetippt: zwei abgetippte Kopien kannten `/l/` nicht
 * (Kalt-Review T-122, Befund 1). Nicht exportiert, weil ein globaler Ausdruck
 * seinen `lastIndex` zwischen Aufrufern teilt.
 */
const RAUM_ODER = Object.values(STREAM_RAUM_BUCHSTABE).join("|")
/*
 * Vor stre-T-1464 gespeicherte freie Formen: `beneos://<raum>/<schluessel>/<release>/`.
 * Erst ein Release hinter dem Stueck macht es zum Schluessel; eine saubere freie
 * Form hat dort keines.
 */
const FREI_MIT_SCHLUESSEL = `beneos:\\/\\/\\/*(${RAUM_ODER})\\/+${KEIN_RELEASE}[A-Za-z0-9_-]{16,64}\\/+(?=${RELEASE_PRAEFIXE.join("|")})`
const SCHLUESSELSTELLE_RE = new RegExp(
  `https?:\\/\\/[^/"'\\s]+\\/+(?:${RAUM_ODER})\\/+${KEIN_RELEASE}[A-Za-z0-9_-]{16,64}\\/|${FREI_MIT_SCHLUESSEL}`, "gi")

/**
 * Nimmt jeder gespeicherten freien Form im Text den Schluessel (stre-T-1467).
 * Fuer Leser und Schreiber dieselbe Stelle; alles andere bleibt zeichengleich.
 *
 * @param {string} text eine Adresse oder ein Text mit Adressen
 * @returns {string}
 */
export function freiFormOhneSchluessel(text) {
  return text.replace(new RegExp(FREI_MIT_SCHLUESSEL, "gi"), "beneos://$1/")
}

/**
 * Wie oft steht im Text eine Toradresse mit Schluessel? Jeder Host zaehlt, auch
 * ein fremder oder frueherer, und jede Schreibweise. Dazu die gespeicherte freie
 * Form, die den Schluessel noch traegt (stre-T-1467).
 *
 * @param {unknown} text
 * @returns {number} 0 fuer alles, was keine Zeichenkette ist
 */
export function schluesselStellen(text) {
  return typeof text === "string" ? [...text.matchAll(SCHLUESSELSTELLE_RE)].length : 0
}

/**
 * The address of one asset of one release variant.
 *
 * Fuer eine Kreatur wird `variant` NICHT verwendet. Der Kreaturenraum kennt
 * keine Varianten im Pfad, und ein Aufrufer, der hier eine mitgibt, bekommt
 * sie stillschweigend nicht in die Adresse. Das ist gewollt: die Alternative
 * waere, jede der Aufrufstellen wissen zu lassen, in welchem Raum sie gerade
 * arbeitet, und genau diese Kenntnis soll an einer Stelle liegen.
 */
/**
 * Die Wegstuecke einer Adresse OHNE Kopf und OHNE Schluessel, in der
 * Reihenfolge, in der sie im Pfad stehen.
 *
 * **Die Raumentscheidung liegt hier und nur hier.** `assetUrl` und
 * `platzhalterAdresse` bauen beide aus dieser Liste; stuende die Entscheidung
 * zweimal, waere ein neuer Raum eine Form, die der Leser kennt, und eine, die
 * er abweist, ohne dass ein Satz rot wird.
 *
 * Jedes Stueck ist schon kodiert. Der Pfad wird je Segment kodiert und nicht
 * als Ganzes, damit ein Unterpfad seine Schraegstriche behaelt.
 *
 * `traeger` zaehlt nur im geteilten Raum, `{release, variant}` des Releases,
 * ueber das das Tor das Recht prueft. Ohne gueltigen Traeger gibt es dort keine
 * Adresse, und die Funktion gibt `null` zurueck.
 *
 * @returns {string[]|null} erstes Stueck ist der Raumbuchstabe
 */
export function adressSegmente(release, variant, path, traeger) {
  const clean = String(path).replace(/^\/+/, "").split("/").map(encodeURIComponent).join("/")
  if (istKreatur(release)) {
    return ["c", encodeURIComponent(release), clean]
  }
  // Beute hat so wenig eine Variante wie eine Kreatur: die Rolle steht im
  // Dateinamen (`<kennung>-front.webp`). Vier Segmente, genau wie `/c/`.
  if (istBeute(release)) {
    return ["l", encodeURIComponent(release), clean]
  }
  /*
   * DER GETEILTE RAUM. `variant` traegt hier die Pruefsumme und nicht einen
   * Variantennamen. Die Route am Tor verlangt seit stre-T-052 GENAU sieben
   * Segmente, `/s/<schluessel>/<release>/<variante>/shared/<sha256>/<name>`,
   * also darf `clean` kein Schraegstrich mehr enthalten; wer hier einen
   * Unterpfad mitgibt, bekommt eine Adresse mit mehr als sieben Segmenten
   * (bei einer Ebene acht), und die beantwortet das Tor mit 404 no-route, weil
   * die Route genau sieben verlangt (gemessen stre-T-183, festgehalten in
   * stream-vertrag-adresse.test.mjs). Im Betrieb kommt kein Unterpfad hier
   * an, weil `routenName` in stream-fetch.mjs nur den Basisnamen durchlaesst.
   *
   * OHNE TRAEGER KEINE ADRESSE (T-056). Die alte Form ohne Release
   * beantwortet das Tor mit 404 no-route. `null` heisst: diese Datei hat
   * gerade keine Toradresse, und der Aufrufer bekommt eine leere Zeichenkette.
   *
   * Der Zweig steht NACH Kreatur und Beute und VOR der Kartenadresse. Die
   * Reihenfolge ist gleichgueltig, weil `istGeteilterRaum` auf einen Namen
   * prueft, den kein Release tragen kann; sie steht hier trotzdem bewusst
   * zuletzt, damit die Kartenadresse der Rueckfall bleibt.
   */
  if (istGeteilterRaum(release, variant)) {
    if (!istTraeger(traeger)) return null
    return ["s", traeger.release, traeger.variant, GETEILT_RAUM, encodeURIComponent(variant), clean]
  }
  return ["a", encodeURIComponent(release), encodeURIComponent(variant), clean]
}

export function assetUrl(release, variant, path, traeger) {
  const teile = adressSegmente(release, variant, path, traeger)
  // Nur der geteilte Raum ohne Traeger kommt hierher. Leer statt `null`, wie
  // `adresseVon` in `stream-offline.mjs`: die Aufrufer behandeln das Ergebnis
  // als Zeichenkette.
  if (!teile) return ""
  // Ohne Schluessel `-` und kein leeres Stueck: das fiele im Kopf weg und
  // verschoebe Release und Variante (stre-T-1464).
  const schluessel = encodeURIComponent(streamKey()) || "-"
  // Der Schluessel steht an ZWEITER Stelle, hinter dem Raumbuchstaben. Das ist
  // die Form, die das Tor routet, und `zerlegeAdresse` ueberspringt genau
  // dieses Stueck.
  return `${streamBase()}/${teile[0]}/${schluessel}/${teile.slice(1).join("/")}`
}

/**
 * Dieselbe Adresse OHNE Schluessel, als eigenes Schema. Das ist die Form, die
 * in ein Kundendokument geschrieben wird.
 *
 * `beneos://<raum>/<release>/<pfad...>`, Betreiberentscheid vom 05.11.2026.
 * Gemessen am 08.11.2026: `JournalEntryPage.src` ist ein `StringField` ohne
 * Endungspruefung und ohne Kategorienfilter, nimmt diese Form also unveraendert
 * an. Foundry schreibt nichts um, und PIXI laesst sie stehen, weil
 * `hasProtocol` auf `beneos://` zutrifft.
 *
 * **Sie ist keine abrufbare Adresse, und das ist der Zweck.** Wer ein Journal
 * exportiert und weitergibt, gibt nichts weiter, womit ein Dritter am Tor
 * etwas abrufen koennte. Zur Anzeige setzt `blobFuer` in `stream-bilder.mjs`
 * den Schluessel von heute ein.
 *
 * Der Preis ist benannt und vom Betreiber angenommen: ohne laufendes Modul
 * erscheint kein Bild. Siehe `OP-PRJ-179`.
 */
export function platzhalterAdresse(release, variant, path, traeger) {
  const teile = adressSegmente(release, variant, path, traeger)
  if (!teile) return ""
  return `${PLATZHALTER_SCHEMA}//${teile.join("/")}`
}

/**
 * DIE GEPRUEFTEN FREMDEN LESER (stre-T-686). Fremde Module, deren Flags auf der
 * Platte schluesselfrei stehen (`beneos://`) und erst beim Vorbereiten des
 * Dokuments die Toradresse mit dem Schluessel von heute bekommen
 * (`stream-leinwand.mjs`, `installFremdLeser`).
 *
 * Ein Modul kommt nur mit gelesener Lesestelle hinein: es muss seine Werte aus
 * den VORBEREITETEN Flags lesen (`doc.flags`, `getFlag`), nie aus `_source`
 * oder `toObject()`. Sonst spielte es nach der Umstellung `beneos://` und
 * bliebe still.
 *
 * - `monks-active-tiles` 13.06 und 14.01: `tile.flags[...]`, `getFlag`, das
 *   Abspielen ueber `AudioHelper.play({ src: audiofile })` (Plan T-686, 1).
 * - `pin-cushion` (p4535992, master, gelesen am 02.12.2026):
 *   `showImageExplicitSource` ueber `getFlag` und `note.document.flags`,
 *   geschrieben ueber `setFlag`, keine Lesestelle aus `_source`.
 *
 * Jeder andere fremde Namensraum bleibt bei der Toradresse (stre-T-128).
 *
 * Ordner und Kaempfe setzt das Neuvorbereiten nicht zurueck, weil keiner der
 * beiden Leser dort Flags fuehrt (stre-T-808). Ein neuer Leser, der es tut,
 * bringt die Erweiterung von `neuVorbereiten` in `stream-leinwand.mjs` mit.
 */
export const FREMD_LESER = Object.freeze(["monks-active-tiles", "pin-cushion"])

/** Gehoert der Namensraum zu den geprueften fremden Lesern? */
export function istFremdLeser(ns) {
  return FREMD_LESER.includes(ns)
}

/**
 * Die neun Weltsammlungen, deren Dokumente Toradressen in Flags tragen
 * koennen. Eine Liste fuer den Startlauf (`stream-fremdflaggen.mjs`) und das
 * Neuvorbereiten nach einem Schluessel- oder Basiswechsel
 * (`stream-leinwand.mjs`), damit beide dieselben Sammlungen kennen
 * (stre-T-802). Das Neuvorbereiten nimmt selbst dazu: die Nutzer
 * (`User.avatar`), die synthetischen Akteure unverknuepfter Token und die
 * geladenen Kompendiendokumente (stre-T-808).
 */
export function weltSammlungen() {
  const g = globalThis.game
  return [g.journal, g.actors, g.items, g.tables, g.cards, g.messages, g.scenes, g.playlists, g.macros]
}

/**
 * Die Gegenrichtung zu `leinwandAdresse`: aus einer Toradresse die
 * schluesselfreie Form, die in ein Dokument geschrieben wird (stre-T-102).
 *
 * Fuer Schreiber, die eine Toradresse in der Hand halten, weil sie dieselbe
 * Adresse auch zum Abrufen brauchen (`streamTargets` in `stream-install.mjs`).
 * Was keine Toradresse in unserer Form ist, kommt unveraendert zurueck, eine
 * schon schluesselfreie Form ebenso, ausser sie traegt den Schluessel noch
 * (stre-T-1467): der faellt dann weg, auch ohne gesetzten Schluessel, denn so
 * laedt sie ohnehin nirgends. Eine Anfrage (`?t=...`) gehoert nicht in
 * ein Dokument und faellt weg, wie bei `zerlegeAdresse`.
 *
 * ANDERS ALS `zerlegeAdresse` PRUEFT SIE DEN HOST. Sie laeuft auch an
 * allgemeinen Schreibstellen des Moduls (Token-Stilwechsel, Variantenwechsel,
 * Ablegen eines Tokens), und dort kann jede Adresse stehen. Eine fremde
 * Adresse, deren Pfad zufaellig wie unserer aussieht
 * (`https://fremd.example/c/x/y.webp`), darf nicht in `beneos://` umgedeutet
 * werden, sonst zeigt das Dokument danach auf unser Tor statt auf ihre Datei.
 * Ohne `zone` bleibt eine Toradresse unter einer frueheren Basis deshalb
 * ebenfalls stehen: unveraendert ist hier die sichere Richtung.
 *
 * MIT `{ zone: true }` FAELLT AUCH EINE FRUEHERE BASIS DER ZONE (stre-T-810).
 * Gesetzt nur in `schreibFelder` und `falteAlles` (`stream-leinwand.mjs`),
 * also im Schreibnetz beim Aendern und Anlegen und in der einmaligen
 * Umstellung eigener Flags (`stream-flaggen.mjs` ueber `falteWerte`): ein
 * Blatt, das vor einem Basiswechsel gezeichnet wurde, schickt den alten Host
 * samt Schluessel zurueck. Der Zweck der strengen Pruefung bleibt, denn
 * `erlaubteBasis` laesst nur die Zone selbst oder einen Host mit der Endung
 * `.beneos.stream` zu; fremde Hosts, The Forge, das Heimnetz, ein Name wie
 * `beneos.stream.fremd.example` und ein Nachbar ohne Punkt bleiben stehen.
 * Geprueft wird nur der Host: das Schema der Eingabe zaehlt nicht, wie beim
 * heutigen Host, und eine `http://`-Adresse der Zone faellt also mit.
 *
 * OHNE SCHLUESSEL BLEIBT ALLES STEHEN (Kalt-Review 16.11.2026). Ohne
 * Schluessel setzt `leinwandAdresse` nichts ein. Eine hier geschriebene
 * schluesselfreie Form zeigte danach kein Bild mehr; die Toradresse von vorher
 * laedt weiter.
 *
 * AM SCHLUESSEL, NICHT AM MODUS (Betreiberentscheid 16.11.2026, "Weiter
 * laden"). Mit Schluessel setzt die Leseseite die Toradresse auch bei Modus
 * aus ein. Dann muss auch hier schluesselfrei geschrieben werden, sonst bringt
 * ein Schreiber, der den vorbereiteten Wert zurueckschickt, den Schluessel auf
 * die Platte.
 */
export function schluesselfreiAdresse(url, { zone = false } = {}) {
  if (typeof url !== "string") return url
  if (istPlatzhalter(url)) return freiFormOhneSchluessel(url)
  if (!streamKey()) return url
  let host = ""
  try { host = new URL(url).host } catch (_) { return url }
  if (!host || (host !== streamHost() && !(zone && erlaubteBasis(`https://${host}`)))) return url
  const t = zerlegeAdresse(url)
  if (!t) return url
  /*
   * DER RUNDLAUF MUSS DASSELBE ZIEL TREFFEN (zweiter Kaltleser, 16.11.2026).
   * `adressSegmente` entscheidet den Raum am Releasenamen, `zerlegeAdresse`
   * am Buchstaben. Eine Adresse `/a/<schluessel>/beneos_ct_.../<variante>/...`
   * kaeme als `beneos://c/...` ohne Variante zurueck und zeigte danach auf ein
   * anderes Ziel. Umgeschrieben wird deshalb nur, wenn die Stuecke der
   * schluesselfreien Form genau die der Eingabe ohne Schluessel sind,
   * dekodiert verglichen, weil `URL` und `encodeURIComponent` verschieden
   * kodieren. Sonst bleibt die Adresse stehen, die sichere Richtung.
   *
   * Leere Stuecke zaehlen nicht, auch nicht fuer die Stelle des Schluessels
   * (stre-T-1464): das Tor filtert sie (Worker `src/index.js`,
   * `split("/").filter(Boolean)`), `/4k//karte.webp` ist dort dasselbe Ziel
   * wie `/4k/karte.webp` (dritter Kaltleser, F1).
   */
  const teile = adressSegmente(t.release, t.variant, t.pfad, t.traeger)
  if (!teile) return url
  const klar = (s) => { try { return decodeURIComponent(s) } catch (_) { return s } }
  const ohneLeere = (liste) => liste.join("/").split("/").filter(Boolean).map(klar).join("/")
  const eingabe = mitSchluesselplatz(new URL(url).pathname.replace(/^\/+/, "").split("/")).filter(Boolean)
  eingabe.splice(1, 1)
  if (ohneLeere(eingabe) !== ohneLeere(teile)) return url
  // Eine Adresse mit zwei Schluesseln traegt den zweiten noch (stre-T-1467).
  return freiFormOhneSchluessel(platzhalterAdresse(t.release, t.variant, t.pfad, t.traeger) || url)
}

/**
 * Die Adresse, mit der Leinwand, Audioschicht und Verzeichnislisten arbeiten
 * koennen (stre-T-102).
 *
 * Aus der schluesselfreien Form wird die Toradresse mit dem Schluessel von
 * heute. Alles andere kommt unveraendert zurueck, und das ist die Haelfte, die
 * zaehlt: eine alte Toradresse mit Schluessel bleibt zeichengleich, eine fremde
 * Adresse auch. Eine alte Welt laedt damit genau wie vorher.
 *
 * Gebraucht beim VORBEREITEN eines Dokuments (`stream-leinwand.mjs`), nie beim
 * Schreiben. Was in `_source` steht, bleibt schluesselfrei.
 *
 * `?` und `#` fallen weg: gemessen am 15.11.2026 haengt PIXI beim zweiten
 * Versuch `?cors-retry=<zahl>` an, und in der schluesselfreien Form ist ein
 * echtes `?` nie Teil des Pfades, weil `adressSegmente` jedes Stueck kodiert.
 *
 * Ohne Schluessel bleibt die Form stehen. Eine Toradresse mit leerem
 * Schluesselstueck waere keine bessere Antwort, nur eine, die am Tor scheitert
 * statt hier.
 *
 * Der Modus entscheidet hier nicht (Betreiberentscheid 16.11.2026, "Weiter
 * laden"): wer einen Schluessel hat, sieht gestreamte Karten auch bei Modus
 * aus. Vor T-102 stand die Toradresse in `_source` und lud bei Modus aus
 * direkt; mit dieser Uebersetzung bleibt das so. Der Kern laedt sie dann ohne
 * fetch-Ersatz, der weiter am Modus haengt.
 */
export function leinwandAdresse(src) {
  if (!istPlatzhalter(src) || !streamKey()) return src
  const t = zerlegeAdresse(String(src).replace(/[?#].*$/, ""))
  if (!t) return src
  return assetUrl(t.release, t.variant, t.pfad, t.traeger) || src
}

/**
 * Die Toradresse einer geteilten Datei, mit dem Traeger aus bekannten
 * Kartenadressen (T-056, Betreiberentscheid 13.11.2026).
 *
 * `kartenAdressen` sind die Adressen, unter denen diese Pruefsumme in einem
 * geladenen Manifest steht (`adressenZuSha` in `stream-fetch.mjs`). Die erste,
 * die eine Kartenadresse ist, liefert Release und Variante. Ist keine bekannt,
 * gibt es keine Adresse, und die Antwort ist die leere Zeichenkette.
 *
 * Hier und nicht in `stream-fetch.mjs`, damit der Pruefsatz sie ohne die
 * Abrufschicht laden kann.
 *
 * EIN ABGEWIESENER TRAEGER WIRD UEBERSPRUNGEN (stre-T-173). `abgewiesen` ist
 * eine Menge von `release|variant`, die das Tor in dieser Sitzung fuer `/s/`
 * abgewiesen hat. Fuehren zwei Karten dieselbe Datei und ist die erste nicht
 * im Recht des Kunden, kommt die Datei ueber die zweite. Sind alle
 * abgewiesen, bleibt es beim ersten gueltigen Traeger wie vorher: lieber eine
 * Adresse, die abgewiesen wird, als keine, und mit einem einzigen Traeger
 * aendert sich so nichts.
 */
export function geteilteAdresse(sha, name, kartenAdressen, abgewiesen) {
  let erster = ""
  for (const a of kartenAdressen || []) {
    const t = zerlegeAdresse(a)
    if (t?.raum !== "karte") continue
    const traeger = { release: t.release, variant: t.variant }
    if (!istTraeger(traeger)) continue
    const adresse = assetUrl(GETEILT_RAUM, sha, name, traeger)
    if (!abgewiesen?.has?.(`${traeger.release}|${traeger.variant}`)) return adresse
    if (!erster) erster = adresse
  }
  return erster
}

/**
 * Die Umkehrung von `assetUrl`: aus einer Toradresse die Identitaet lesen.
 *
 * Steht hier und nicht bei einem der Aufrufer, weil sie mit `assetUrl` ein Paar
 * bildet. Aendert sich die Form der Adresse, muessen beide zugleich mitgehen,
 * und zwei Kopien in zwei Dateien gehen erfahrungsgemaess nicht zugleich mit.
 * Bis zum 03.09.2026 lag eine private Kopie in `stream-offline.mjs`.
 *
 * Der Schluessel im Pfad wird ABSICHTLICH nicht zurueckgegeben. Er ist kein
 * Bestandteil der Identitaet einer Datei, sondern die Eintrittskarte des
 * Augenblicks, und wer ihn mitnimmt, baut sich die naechste Bindung an ihn.
 *
 * BEIDE ADRESSFORMEN, UND DER BUCHSTABE WIRD GEPRUEFT UND NICHT WEGGELASSEN.
 *
 * Die naheliegende Erweiterung waere, die Pruefung auf den Buchstaben zu
 * lockern und einfach ab dem dritten Teil zu lesen. Sie ist falsch: dieselbe
 * Exaktheit traegt nachweislich den Fremdschutz, denn sie ist der Grund, dass
 * eine fremde Adresse `null` bekommt und unangetastet bleibt. Eine Form, die
 * fast alles annimmt, nimmt auch das an, was nicht uns gehoert.
 *
 * SIE PRUEFT DIE FORM UND NICHT DEN HOST, und das ist eine Arbeitsteilung und
 * kein Versehen. Den Host prueft `ours()` in der Abrufschicht; diese Funktion
 * bekommt nur Adressen, die das schon hinter sich haben. Geprueft am
 * 05.11.2026: eine fremde Adresse in unserer Form wird zerlegt. Ein Host-Test
 * hier waere trotzdem falsch, denn er wuerde jeden Vorratseintrag
 * unlesbar machen, der unter einer FRUEHEREN Basisadresse angelegt wurde, und
 * genau diese Eintraege soll der Umzug beim Lesen retten.
 *
 * Eine Kreatur bekommt `variant: ""`, und das ist kein Platzhalter fuer einen
 * fehlenden Wert, sondern die Aussage "dieser Raum hat keine Varianten". Der
 * Vorratsschluessel `release|variant|pfad` traegt das ohne Formatwechsel, und
 * ein Zusammenstoss mit einer Karte ist ausgeschlossen, weil der Releasename
 * selbst den Raum nennt.
 *
 * Im geteilten Raum kommt seit T-056 `traeger` dazu: Release und Variante der
 * Karte, ueber die das Tor das Recht prueft.
 *
 * @returns {{raum: string, release: string, variant: string, pfad: string,
 *   traeger?: {release: string, variant: string}}|null}
 */
/**
 * Traegt diese Zeichenkette das Platzhalterschema?
 *
 * Nur das Schema wird gleichgueltig gross geschrieben verglichen, der Rest
 * nicht. Grund: bei einem UNBEKANNTEN Schema normalisiert `URL` den Host nicht
 * klein, gemessen am 08.11.2026 gibt `new URL("beneos://C/x/y").host` ein
 * grosses `C`. Deshalb wird diese Form gar nicht ueber `URL` zerlegt, sondern
 * an der Zeichenkette, und `c` und `C` sind damit zwei verschiedene Raeume,
 * von denen nur der kleine existiert.
 */
export function istPlatzhalter(url) {
  return String(url || "").slice(0, PLATZHALTER_SCHEMA.length + 2).toLowerCase()
    === PLATZHALTER_SCHEMA + "//"
}

export function zerlegeAdresse(url) {
  try {
    /*
     * EIN STRICH ANSTELLE DES SCHLUESSELS, und damit traegt ein einziger
     * Zerlegecode beide Formen.
     *
     * Die Platzhalterform hat kein Schluesselstueck, ihre Segmente sind also
     * um eins verschoben. Statt jeden der vier Zweige unten zu verdoppeln,
     * wird der fehlende Platz mit einem Strich gefuellt. Danach stimmen alle
     * Abstaende, auch die Laengenpruefung des geteilten Raumes, die GENAU
     * sieben verlangt.
     *
     * Der Strich selbst wird nie gelesen: jeder Zweig unten ueberspringt
     * `teile[1]`.
     */
    if (istPlatzhalter(url)) {
      const roh = freiFormOhneSchluessel(String(url)).slice(PLATZHALTER_SCHEMA.length + 2)
      const teile = roh.replace(/^\/+/, "").split("/")
      teile.splice(1, 0, "-")
      return nachSegmenten(teile)
    }
    const u = new URL(url)
    const teile = u.pathname.replace(/^\/+/, "").split("/")
    return nachSegmenten(teile)
  } catch (_) { return null }
}

/**
 * Der erste Wert, der weder Toradresse noch `beneos://` ist, sonst null
 * (stre-T-122 D).
 *
 * Fuer Stellen, die eine Adresse in ein `<img>` legen, ohne den Abrufweg: eine
 * Toradresse truege den Schluessel in die Anfragezeile, und `beneos://` kann
 * kein Browser laden. Die Kreaturenlade waehlt damit ihre Scheibe.
 */
export function ersteLokaleAdresse(...werte) {
  for (const w of werte) {
    if (typeof w === "string" && w && !zerlegeAdresse(w)) return w
  }
  return null
}

/** Der Platzhalter der Scheibe, wenn kein Bild zu haben ist. */
const SCHEIBE_PLATZHALTER = "modules/beneos-module/ui/beneos_thumb_placeholder.svg"

/**
 * Das Bild einer Scheibe der Kreaturenlade ohne Premium (stre-T-122 D,
 * Kalt-Review Befund 2).
 *
 * Ein lokaler Pfad gewinnt. Gibt es nur gestreamte Adressen, zieht die Scheibe
 * wie die Premiumscheibe auf Miniatur und Vorschau, und erst danach auf den
 * Platzhalter: eine Toradresse truege den Schluessel in die Anfragezeile.
 * Steht hier, weil der Installer in Node nicht ladbar ist.
 *
 * @param {Array<unknown>} kandidaten Bildadressen der Kreatur, in Rangfolge
 * @param {string|null} cdn Adresse der Miniatur, oder null
 * @param {string|null} embedded eingebettete Vorschau, oder null
 * @returns {{img: string|null, imgFallback: string|null}}
 */
export function scheibenBild(kandidaten, cdn, embedded) {
  const lokal = ersteLokaleAdresse(...kandidaten)
  if (lokal || !kandidaten.some(Boolean)) return { img: lokal, imgFallback: null }
  return { img: cdn || embedded || SCHEIBE_PLATZHALTER, imgFallback: (cdn && embedded) || null }
}


/**
 * Der gemeinsame Rumpf: aus den Wegstuecken die Identitaet.
 *
 * `teile[1]` ist der Schluessel beziehungsweise der Strich an seiner Stelle und
 * wird in keinem Zweig gelesen.
 *
 * LEERE STUECKE IM KOPF FALLEN WEG, wie am Tor (stre-T-1464): sonst rutscht der
 * Schluessel an die Stelle des Releases. Im Pfad dahinter bleiben sie stehen,
 * er ist Teil des Vorratsschluessels. `/s/` hat keinen freien Pfad.
 */
const KOPF_STUECKE = Object.freeze({ a: 4, c: 3, l: 3, s: Infinity })

/*
 * Ein Altwert ohne Schluessel traegt an dessen Stelle ein leeres Stueck,
 * `/a//<release>/...`: dort gilt `-`, sonst fiele der Release weg (stre-T-1464).
 */
function mitSchluesselplatz(teile) {
  const naechstes = teile.slice(2).find(Boolean) ?? ""
  if (teile[1] !== "" || !RELEASE_PRAEFIXE.some((p) => naechstes.startsWith(p))) return teile
  return [teile[0], "-", ...teile.slice(2)]
}

function nachSegmenten(stuecke) {
  try {
    const roh = mitSchluesselplatz(stuecke)
    const kopf = KOPF_STUECKE[roh[0]] ?? 0
    let gelesen = 0
    const teile = roh.filter((s) => (s === "" ? gelesen >= kopf : (gelesen++, true)))
    // /a/<schluessel>/<release>/<variante>/<pfad...>, also mindestens fuenf.
    if (teile[0] === "a" && teile.length >= 5) {
      return {
        raum: "karte",
        release: decodeURIComponent(teile[2]),
        variant: decodeURIComponent(teile[3]),
        pfad: teile.slice(4).map(decodeURIComponent).join("/"),
      }
    }
    // /c/<schluessel>/<release>/<pfad...>, also mindestens vier.
    if (teile[0] === "c" && teile.length >= 4) {
      return {
        raum: "kreatur",
        release: decodeURIComponent(teile[2]),
        variant: "",
        pfad: teile.slice(3).map(decodeURIComponent).join("/"),
      }
    }
    // /l/<schluessel>/<release>/<pfad...>, also ebenfalls mindestens vier.
    //
    // DER RAUM WIRD AM BUCHSTABEN GELESEN UND NICHT AM RELEASENAMEN, und das
    // ist hier wichtiger als bei den Kreaturen. Diese Funktion heilt
    // Vorratseintraege, die unter einer FRUEHEREN Basisadresse angelegt
    // wurden; wer den Raum stattdessen aus dem Praefix erraete, muesste das
    // Praefix kennen, und dann waere eine Umbenennung des Praefix ein
    // unlesbarer Vorrat statt einer Fehlermeldung.
    if (teile[0] === "l" && teile.length >= 4) {
      return {
        raum: "beute",
        release: decodeURIComponent(teile[2]),
        variant: "",
        pfad: teile.slice(3).map(decodeURIComponent).join("/"),
      }
    }
    /*
     * /s/<schluessel>/<release>/<variante>/shared/<sha256>/<name>, also GENAU
     * sieben (seit T-056, wie die Route am Tor seit stre-T-052).
     *
     * `=== 7` UND NICHT `>= 7`, und das ist der einzige Raum, in dem das so
     * ist. Die Route am Tor laesst genau sieben Segmente zu. Eine laengere
     * Adresse hier zu zerlegen hiesse, einen Vorratsschluessel zu bilden, aus
     * dem nie wieder eine abrufbare Adresse wird.
     *
     * DIE ALTE FUENFTEILIGE FORM OHNE RELEASE GILT ALS FREMD, wie am Tor
     * (Betreiberentscheid 13.11.2026). Kein Vorrat traegt sie, denn
     * Vorratsschluessel stehen in der Form `beneos-stream.invalid/a/...`.
     *
     * DER RAUMNAME UND DER TRAEGER WERDEN MITGEPRUEFT. Derselbe Grund wie beim
     * Buchstaben: eine Form, die fast alles annimmt, nimmt auch das an, was
     * nicht uns gehoert.
     *
     * Die Kennung bleibt `shared|<sha256>|<name>`, ohne Release; der Traeger
     * kommt als eigenes Feld zurueck, damit ein Aufrufer die Adresse
     * zeichengleich wieder bauen kann.
     */
    if (teile[0] === "s" && teile[4] === GETEILT_RAUM && teile.length === 7) {
      const sha = decodeURIComponent(teile[5])
      if (!/^[a-f0-9]{64}$/.test(sha)) return null
      const traeger = {
        release: decodeURIComponent(teile[2]),
        variant: decodeURIComponent(teile[3]),
      }
      if (!istTraeger(traeger)) return null
      return {
        raum: "geteilt",
        release: GETEILT_RAUM,
        variant: sha,
        pfad: decodeURIComponent(teile[6]),
        traeger,
      }
    }
    return null
  } catch (_) { return null }
}
