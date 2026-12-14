/**
 * Entry point of Beneos Stream.
 *
 * Everything hangs in the `init` hook, and it has to. Settings are readable
 * there, and it is the last hook that is reliably ahead of the first texture.
 *
 * Korrektur vom 22.08.2026: hier stand, die Leinwand zeichne NACH `ready`.
 * Gemessen auf Foundry 14.365 ist die Reihenfolge init, setup, canvasInit,
 * canvasReady, ready, und zwischen den letzten beiden liegen fuenf
 * Millisekunden. Die erste Szene ist fertig, bevor `ready` feuert. Wer den
 * Einbau nach `ready` verschiebt, verliert sie.
 *
 * This is the ONLY streaming file referenced from module.json. With the main
 * switch off, `installStreamFetch` returns immediately and fetch stays
 * unpatched. Two parts are installed regardless of the switch (stre-T-102,
 * operator decision 2026-11-16): the canvas translation with its write net,
 * and the console mask. Both act only when a key is present, so a world that
 * never had streaming still behaves as if streaming did not exist.
 */

import { registerStreamSettings, streamEnabled, streamKey, streamBase, streamHost, pinStillsEnabled, installMode, downloadMode, streamMode, ensureStreamKey } from "./stream-settings.mjs"
import { installStreamFetch, installKonsolenMaske, storeStatus, clearStore, prewarm, diagnose, resetDiagnosis, abortAll, sichereSpeicher, streamFetchInstalled,
         offlineHalten, offlineFreigeben, offlineGehalten, offlineBestand, alleZusagenLoesen,
         speicherLage, raumSchaffen, speicherAusfallStand, gehalteneAdressen } from "./stream-fetch.mjs"
import { installStreamCanvas, drawStatus, videoTilesOf } from "./stream-canvas.mjs"
import { installStreamOnline, onlineStatus, streamState, isOffline, hasStreamedContent, onStreamState } from "./stream-online.mjs"
import { installErsatzVerwerfen } from "./stream-ersatz-speicher.mjs"
import { installStreamIndicator } from "./stream-indicator.mjs"
import { installStreamHinweis } from "./stream-hinweis.mjs"
import { installStreamBilder, bilderBlobStand } from "./stream-bilder.mjs"
import { installStreamSceneUi } from "./stream-scene-ui.mjs"
import { installStreamLeinwand } from "./stream-leinwand.mjs"
import { installZeichen } from "./stream-zeichen.mjs"
import { installStreamExport } from "./stream-export.mjs"
import { installHtmlNetz, altseitenUmstellen } from "./stream-html.mjs"
import { fremdflaggenFalten, fremdflaggenZurueck } from "./stream-fremdflaggen.mjs"
import { flaggenUmstellen } from "./stream-flaggen.mjs"
import { registerUmstellen } from "./stream-register.mjs"
import { felderHeilen, felderHeilenStarten } from "./stream-felderheilen.mjs"
import { installStreamKlang } from "./stream-klang.mjs"
import { registerOfflineWindow, BeneosOfflineWindow } from "./stream-offline-window.mjs"
import { registerUmstellungWindow, umstellungOeffnen } from "./stream-umstellung-window.mjs"
import { explainOnce } from "./stream-intro.mjs"
import { loadStreamManifest, buildStreamPack, applyStreamAddresses, streamUrlsOf, releaseFromPackage, listReleases } from "./stream-install.mjs"
import { rebuildScenesForStream, stillPathFor } from "./stream-scenes.mjs"
import { reportedSoFar } from "./stream-report.mjs"
import { beimWeltstart, meldeFehlendenVorrat, meldeVerfall, karteZusagen, karteLoesen,
         istZugesagt, alleKarten, vorratsstand, verfallsstand, pruefeVorrat, VERFALL_TAGE,
         karteZuSzene, szenenzustand, zustandAusCache, warmeZustaende, ziehZustandNach,
         schalteKarte, verwaisteLoesen, geteilteLuecken, geteilteWaisen, geteilterStand, indexVergessen,
         vorratHeilen, warnungGezaehlt, kreaturenNachziehen, sollNachziehen, kontingentMessen } from "./stream-offline.mjs"

Hooks.once("init", () => {
  registerStreamSettings()

  // Das Fenster mit dem Offline-Vorrat, erreichbar ueber die
  // Moduleinstellungen. Muss im init stehen, weil registerMenu dort erwartet
  // wird; es kostet nichts, solange niemand es oeffnet.
  registerOfflineWindow()
  // Die Umstellung einer Bestandswelt aufs Tor, stre-T-064. Ebenso im init.
  registerUmstellungWindow()

  // Only patch fetch and the rest when the switch is on. A world with
  // streaming turned off pays nothing for those, not even a wrapped fetch.
  // Canvas translation and console mask are the exception, see below.
  //
  // Am Modus, nicht an streamEnabled(). Gemessen am 22.08.2026 auf The Forge:
  // eine Welt, die ihren Schluessel erst im ready-Hook bekommt, hatte in genau
  // dieser Sitzung keinen fetch-Ersatz, keinen Wachhund, keine Leinwandhilfe
  // und keine Anzeige. Der Speicher blieb bei null Eintraegen, ohne dass etwas
  // darauf hingewiesen haette. Erst der naechste Weltstart haengte alles ein.
  //
  // Nachruesten nach `ready` scheidet aus: dieselbe Messung ergab die
  // Reihenfolge init, setup, canvasInit, canvasReady, ready, mit nur fuenf
  // Millisekunden zwischen den letzten beiden. Die erste Szene ist gezeichnet,
  // bevor `ready` feuert. Der Kommentar oben in dieser Datei behauptete das
  // Gegenteil und ist damit widerlegt.
  //
  // Ohne Schluessel bleiben alle vier untaetig: jede von ihnen prueft in ihren
  // Behandlern weiterhin auf streamEnabled().
  //
  // AM SCHLUESSEL, NICHT AM MODUS: Leinwand, Schreibnetz und Konsolenmaske
  // (stre-T-102, Betreiberentscheid 16.11.2026, "Weiter laden"). Wer einen
  // Schluessel hat, sieht gestreamte Karten auch bei Modus aus. Gemessen vorher
  // in v13 und v14: bei Modus aus fehlte all das, eine Neuzeichnung meldete je
  // Kachel, Token und Notiz "Fetch API cannot load beneos://", und der Kern
  // schrieb jede Toradresse mit Schluessel in die Konsole.
  //
  // Unbedingt eingebaut, im Behandler auf den Schluessel geprueft. Ein Einbau
  // erst beim Eintreffen des Schluessels muesste Prototypen nach der ersten
  // Vorbereitung wickeln und Haken innerhalb eines laufenden `updateSetting`
  // setzen; ob Foundry die im selben Aufruf noch ruft, ist nicht belegt. So
  // stimmt es ohne Neuladen, auch wenn der Modus per API umgelegt wird. Ohne
  // Schluessel kostet es je vorbereitetem Feld eine `startsWith`-Probe, je
  // Schreibhaken einen Fruehausstieg und je Konsolenzeile eine Teilstring-Probe.
  // Der fetch-Ersatz bleibt am Modus: vor T-102 lud der Kern bei Modus aus
  // direkt, und so bleibt es.
  installKonsolenMaske()
  // stre-T-124 Teil M, am Schluessel wie die Leinwand und bei jedem Nutzer,
  // auch beim Spieler: Schreibnetz gegen das Sitzungszeichen ueber alle
  // Dokumentarten und der erste Abruf des Zeichens. Vor der Leinwand, damit
  // das Zeichen moeglichst schon vor der ersten Vorbereitung da ist.
  installZeichen()
  installStreamLeinwand()
  // stre-T-134, am Schluessel wie die Leinwand: kein Schluessel in einem
  // Export, und beim Hereinkommen heilt die Spielleitung fremde Flags.
  installStreamExport()
  // stre-T-116, am Schluessel wie die Leinwand. Das HTML traegt Form (a):
  // einen neutralen Platzhalter in `src`, die Adresse schluesselfrei in
  // `data-beneos-src`. Das Netz haelt den Schluessel beim Speichern aus dem
  // HTML; der Bildertausch setzt das echte Bild nur in die Anzeige. Er stand
  // bis dahin im Modusblock, und eine Welt mit Schluessel und Modus aus saehe
  // im Journal sonst nur noch den Platzhalter. Bei Modus aus tauscht er nur
  // Form (a); eine alte Toradresse laedt dort weiter direkt wie vorher.
  // Bilder in Oberflaechen: ein `<img>` beruehrt `window.fetch` nie, also
  // sieht der Ersatz es nicht. Gemessen am 05.11.2026: 789 Journalseiten der
  // Pruefwelt trugen eine Toradresse im Feld `src`, 805 Textseiten eine im
  // eingebetteten HTML.
  installHtmlNetz()
  installStreamBilder()
  if (streamMode()) {
    // WARUM IM GANZEN ORDNER KEIN `Hooks.off` STEHT.
    //
    // Die Zusatzregel des Stacks verlangt, dass ein Haken sich wieder
    // abmeldet. Hier geschieht es bewusst nicht, und das ist die eine Stelle,
    // an der die Begruendung steht, damit sie nicht in acht Dateien fehlt.
    //
    // Gezaehlt am 17.11.2026 (stre-T-116, nach dem Merge von stre-T-113): 24
    // `Hooks.on` und 3 `Hooks.once` in acht Dateien dieses Ordners, 0
    // `Hooks.off`. Am 05.11.2026 waren es
    // 15 und 3 in fuenf Dateien. Alle werden genau hier, in diesem
    // einen `init`, eingebaut und leben damit so lange wie die Seite.
    //
    // Gemessen, dass die Seite jeden Ausgang mitnimmt: `game.logOut` setzt
    // `location.href`, und die Modulverwaltung ruft bei `requiresReload`
    // `SettingsConfig.reloadConfirm`. Ein Haken dieses Ordners kann seinen
    // Zweck also nicht ueberleben, denn es gibt kein Abschalten des Moduls im
    // laufenden Spiel.
    //
    // Der Preis einer Abmeldung waere nicht null: sie braucht je Haken die
    // Kennung aus `Hooks.on`, und eine falsch abgemeldete Kennung schaltet
    // eine Funktion stillschweigend ab. Vierundzwanzig solche Stellen gegen einen
    // Nutzen, der heute nicht messbar ist.
    //
    // DAS AENDERT SICH, WENN eines davon eintritt: das Modul laesst sich im
    // laufenden Spiel abschalten, ein Weltwechsel kommt ohne Neuladen aus,
    // oder ein Teil dieses Ordners wird mehr als einmal eingebaut. Dann
    // gehoert je Datei eine Abmeldung dazu, mit Gegenprobe je Datei und nicht
    // im Stapel. Paket `OP-CLD-199`.
    installStreamFetch()
    installStreamOnline()
    installStreamCanvas()
    // Ersatzbilder aus PIXI verwerfen, wenn die Verbindung zurueck ist (stre-T-222).
    installErsatzVerwerfen({ onState: onStreamState, zustand: streamState })
    installStreamIndicator()
    // Meldungen und Kartenschild bei fehlendem Zugang oder offline (stre-T-165, T-166).
    installStreamHinweis()
    // Rechtsklick und Markierung. Haengen sich nur an Hooks und lesen
    // ausschliesslich aus dem vorgewaermten Zustand, kosten also nichts,
    // solange niemand eine Szenenliste zeichnet.
    installStreamSceneUi()

    // Der Index der geteilten Dateien wird zwischengespeichert, weil er sonst
    // im Warmlauf ueber alle Szenen einmal je Szene entstuende. Er haengt
    // ausschliesslich an den Szenendokumenten, also wird er genau dann
    // vergessen, wenn sich eines aendert. Ein veralteter Index wuerde eine
    // Karte zu Unrecht als unvollstaendig melden, und das ist die Sorte
    // Meldung, die hier gerade abgeschafft wird.
    for (const haken of ["createScene", "updateScene", "deleteScene"]) {
      Hooks.on(haken, () => indexVergessen())
    }

    // KREATUREN EINER GEHALTENEN KARTE (stre-T-839). Wird nach der Zusage
    // eine Kreatur auf die Karte gesetzt oder ihre Ansicht geschaltet, holt
    // `kreaturenNachziehen` deren Bilder in den Vorrat. Wer nachzieht, sagt
    // `sollNachziehen`. Ohne Rueckmeldung und ohne `await`, das Setzen darf
    // nie warten.
    const nachziehen = (token, aenderung, userId) => {
      if (!sollNachziehen(token, aenderung, userId)) return
      kreaturenNachziehen(token.parent).catch((e) =>
        console.warn("Beneos Stream | Kreaturen der Karte nicht nachgezogen", e?.message))
    }
    Hooks.on("createToken", (token, _optionen, userId) => nachziehen(token, null, userId))
    Hooks.on("updateToken", (token, aenderung, _optionen, userId) => nachziehen(token, aenderung, userId))
  }
  // Nach der Leinwand und wie sie am Schluessel, nicht am Modus: ihr Haken
  // bereitet die Felder neu vor, dieser baut danach gescheiterte
  // Playlist-Klaenge neu auf (stre-T-119). Hinter dem Modusblock, damit die
  // Folge Maske, Leinwand, Modusabfrage zusammenbleibt.
  installStreamKlang()

  // The installer reaches for this rather than importing the stream modules
  // directly, so the rest of the module keeps no hard import into scripts/stream.
  //
  // `mayRun` ist am 2026-09-03 weggefallen. Es hiess "eingeschaltet UND die
  // Beta-Zustimmung liegt vor". Die Zustimmung gibt es nicht mehr, damit waere
  // es eine zweite Schreibweise fuer `enabled()` gewesen, und zwei Namen fuer
  // dieselbe Frage laden dazu ein, sie unterschiedlich zu beantworten.
  const api = {
    enabled: () => streamEnabled(),
    /** MO-150: nach der Anmeldung den Schluessel holen, siehe unten. */
    schluesselNachAnmeldung: () => schluesselNachAnmeldung(),
    host: () => streamHost(),
    base: () => streamBase(),
    releaseFromPackage,
    loadStreamManifest,
    buildStreamPack,
    applyStreamAddresses,
    // Seit dem 2026-08-23 rechnet das Modul den Szenenumbau selbst, statt ihn
    // vorgekocht aus dem Paket zu nehmen. `restoreLocalVideos` ist damit weg:
    // es gibt nichts mehr zurueckzubauen, weil im Download-Modus gar nichts
    // umgebaut wird.
    rebuildScenesForStream,
    stillPathFor,
    installMode: () => installMode(),
    downloadMode: () => downloadMode(),
    streamUrlsOf,
    listReleases,
    prewarm,
    storeStatus,
    clearStore,
    // Das Offline-Kontingent. Halten, freigeben, nachsehen, zaehlen, und der
    // Verfall beim Ende der Berechtigung. Die Szenendokumente bleiben dabei
    // unangetastet; gehalten wird im Speicher des Browsers.
    offlineHalten,
    offlineFreigeben,
    offlineGehalten,
    offlineBestand,
    alleZusagenLoesen,
    // Die Hausordnung im Speicher: was liegt wo, und Platz schaffen, ohne eine
    // gehaltene Karte anzufassen.
    speicherLage,
    raumSchaffen,
    // Was der Speicher haelt, und was davon zu keiner Zusage mehr gehoert.
    // `speicherAusfallStand` beantwortet die Frage, die vorher niemand stellen
    // konnte: laeuft das Modul gerade ganz ohne Vorrat, weil der Browser seinen
    // Speicher nicht hergibt.
    speicherAusfallStand,
    gehalteneAdressen,
    verwaisteLoesen,
    // Derselbe Abgleich in der Gegenrichtung: ein Verzeichniseintrag, dessen
    // Datei nicht mehr liegt. Die beiden gehoeren zusammen, denn Verzeichnis
    // und Speicher koennen in BEIDE Richtungen auseinanderlaufen.
    geteilteLuecken,
    // Und der dritte Abgleich: ein Eintrag, auf den keine Zusage mehr zeigt.
    // Er steht im Weltstart vorn, weil er sonst als Deckung mitzaehlt.
    geteilteWaisen,
    geteilterStand,
    vorratHeilen,
    // Das Verzeichnis der zugesagten Karten und die Frist. Der Speicher weiss,
    // welche DATEIEN er haelt; erst das Verzeichnis weiss, welche KARTEN
    // zugesagt sind und wie sie heissen. Die Differenz ist der Schaden.
    karteZusagen,
    karteLoesen,
    istZugesagt,
    alleKarten,
    vorratsstand,
    verfallsstand,
    pruefeVorrat,
    verfallTage: () => VERFALL_TAGE,
    // Von der Szene zur Karte, und der vorgewaermte Zustand, den Kontextmenue
    // und Listenmarkierung synchron lesen muessen.
    karteZuSzene,
    szenenzustand,
    zustandAusCache,
    warmeZustaende,
    ziehZustandNach,
    schalteKarte,
    /** Das Fenster mit dem Offline-Vorrat oeffnen. */
    offlineFenster: () => BeneosOfflineWindow.open(),
    /** Das Fenster zur Umstellung einer Bestandswelt aufs Tor, stre-T-064. */
    umstellung: () => umstellungOeffnen(),
    diagnose,
    resetDiagnosis,
    reportedSoFar,
    /** Wie viele Blob-Adressen die Oberflaechen gerade halten. Fuer Prueffaelle. */
    bilderBlobStand,
    // Connection and watchdog, the parts the test programme reads
    state: () => streamState(),
    offline: () => isOffline(),
    onlineStatus,
    drawStatus,
    videoTilesOf,
    hasStreamedContent,
    abortAll,
    // stre-T-116: Altseiten auf Form (a). `{ trocken: true }` zaehlt nur.
    altseitenUmstellen: (optionen) => altseitenUmstellen(optionen),
    // stre-T-686: Flags der geprueften fremden Leser schluesselfrei. `{ trocken: true }`
    // zaehlt nur, dazu die Kompendien.
    fremdflaggenFalten: (optionen) => fremdflaggenFalten(optionen),
    // stre-T-128, seit stre-T-686 nur noch zaehlend wie der Trockenlauf oben.
    fremdflaggenZurueck: () => fremdflaggenZurueck(),
    // stre-T-122 E: eigene Flags schluesselfrei. `{ trocken: true }` zaehlt nur.
    flaggenUmstellen: (optionen) => flaggenUmstellen(optionen),
    // stre-T-687: Kreaturenregister schluesselfrei. `{ trocken: true }` zaehlt nur.
    registerUmstellen: (optionen) => registerUmstellen(optionen),
    // stre-T-825: gespeicherte Adressfelder schluesselfrei. { trocken: true } zaehlt nur.
    felderHeilen: (optionen) => felderHeilen(optionen),
    pinStills: () => pinStillsEnabled(),
  }
  globalThis.BeneosStream = api
  game.beneos = game.beneos || {}
  game.beneos.stream = api
})

/**
 * Die Laeufe, die am Schluessel haengen und nicht am Modus (stre-T-116):
 * erst die Journalheilung, dann die Umstellung der Altseiten auf Form (a),
 * damit das Ergebnis der Heilung gleich mit umgestellt wird.
 *
 * Dreimal gerufen und einmal gelaufen: vor dem Modusriegel, wenn der Schluessel
 * schon da ist, im Modusblock nach `ensureStreamKey()`, fuer eine Welt, die
 * ihren Schluessel erst in diesem `ready` holt, und nach der Anmeldung in
 * `schluesselNachAnmeldung` (MO-150), wenn der Schluessel erst in der Sitzung
 * kommt. Wer nach dem ersten Ruf kommt, bekommt dessen laufendes Promise und
 * wartet darauf: Weltstart und Anmeldung koennen zusammenfallen, und die
 * Einrichtung danach gehoert hinter die Schluessellaeufe (Kalt-Review MO-150).
 *
 * Bilder im Journaltext, die vor dem 25.08.2026 installiert wurden, zeigen
 * noch auf die Platte statt auf das Gate; die Heilung zieht sie gerade. Danach
 * finden beide Laeufe nichts mehr und kosten einen Durchlauf.
 */
let schluesselGelaufen = false
let schluesselLauf = null
async function schluesselLaeufe() {
  if (schluesselGelaufen || !game.user?.isGM || !streamKey()) return schluesselLauf
  schluesselGelaufen = true
  schluesselLauf = schluesselLaeufeRumpf()
  return schluesselLauf
}

async function schluesselLaeufeRumpf() {
  try {
    await globalThis.beneosAssetPathRepair?.heileJournalGateAdressen?.()
  } catch (err) {
    console.log(`Beneos Stream | Journalheilung uebersprungen: ${String(err).slice(0, 140)}`)
  }
  try {
    await altseitenUmstellen()
  } catch (err) {
    console.log(`Beneos Stream | Altseiten uebersprungen: ${String(err).slice(0, 140)}`)
  }
  // stre-T-686 (vorher stre-T-128), feste Reihenfolge nach den beiden Laeufen
  // oben: die Flags der geprueften fremden Leser schluesselfrei. Bei jedem
  // Start, siehe stream-fremdflaggen.mjs.
  try {
    await fremdflaggenFalten()
  } catch (_err) {
    // Ohne Fehlertext: der kann eine Adresse mit Schluessel tragen.
    console.log("Beneos Stream | Fremde Flags uebersprungen")
  }
  // stre-T-122 E, vierter Schritt: die eigenen Flags schluesselfrei. Die Pfade
  // sind disjunkt zum Schritt davor (eigene gegen fremde Flags); die Folge ist
  // trotzdem fest, damit ein Lauf nachvollziehbar bleibt. Siehe stream-flaggen.mjs.
  try {
    await flaggenUmstellen()
  } catch (_err) {
    // Ohne Fehlertext: der kann eine Adresse mit Schluessel tragen.
    console.log("Beneos Stream | Eigene Flags uebersprungen")
  }
  // stre-T-687, fuenfter Schritt: das Kreaturenregister schluesselfrei. Ohne
  // Weltmarke, er zaehlt bei jedem Start und schreibt nur bei Fund; siehe
  // stream-register.mjs.
  try {
    await registerUmstellen()
  } catch (_err) {
    // Ohne Fehlertext: der kann eine Adresse mit Schluessel tragen.
    console.log("Beneos Stream | Register uebersprungen")
  }
  // stre-T-825, sechster Schritt: die gespeicherten Adressfelder (Bilder,
  // Kacheln, Klaenge) schluesselfrei. Einmal je Modulfassung, in Scheiben bis
  // zum Ende; siehe stream-felderheilen.mjs. OHNE WARTEN: der Lauf kann
  // Minuten dauern, und der Streammodus danach (`ensureStreamKey`) soll nicht
  // auf ihn warten. Fehler faengt `felderHeilenStarten` selbst.
  felderHeilenStarten()
}

/*
 * DER WELTSTART LAEUFT ALS EIGENE FUNKTION, UND DER HAKEN FAENGT IHREN FEHLER
 * (stre-T-113). Foundry wartet Haken nicht ab. War der Behandler selbst
 * `async`, wurde jeder Wurf darin eine unbehandelte Ablehnung: der Weltstart
 * brach still ab, ohne eine Zeile, die erklaert warum. Ungeschuetzt waren
 * `await explainOnce()` (`stream-intro.mjs`, `game.settings.set` ohne try) und
 * `ui.notifications.warn`. Geprueft in `stream-hakenfehler.test.mjs`.
 */
Hooks.once("ready", () => {
  weltstartStream().catch((e) => console.warn("Beneos Stream | Weltstart abgebrochen:", e))
})

async function weltstartStream() {
  // Am Schluessel, nicht am Modus (stre-T-116): vor dem Modusriegel.
  await schluesselLaeufe()
  // Am Modus, nicht an streamEnabled(): letzteres verlangt bereits einen
  // Schluessel, und eine frisch eingeschaltete Welt hat noch keinen. Sie kaeme
  // sonst nie dazu, sich einen zu holen.
  if (!streamMode()) return
  if (!game.user?.isGM) return

  // Der Schluessel dieser Welt. Holt ihn beim ersten Mal, uebernimmt einen
  // handgetippten und laesst ihn danach in Ruhe.
  await ensureStreamKey()
  await schluesselLaeufe()

  if (!streamEnabled()) {
    console.log("Beneos Stream | Modus an, aber kein Schluessel. Es wird nichts ausgeliefert.")
    return
  }

  await einrichtungNachSchluessel()
}

/**
 * MO-150: DER SCHLUESSEL KOMMT MIT DER ANMELDUNG. Bis dahin holte nur der
 * Weltstart ihn; eine Welt im Streammodus, die sich erst in der Sitzung
 * anmeldete, blieb bis zum Neuladen ohne, und der Installer lud still alles
 * herunter. Gerufen vom Poll-Abschluss in `beneos_cloud.js`.
 *
 * Nur beim GM, nur im Streammodus und nur, wenn noch kein Schluessel steht.
 * Mit Schluessel bleibt es beim Weltstart: ein anderer Wert mitten in der
 * Sitzung startete den Adressnachzug und setzte Auslieferungsweg und
 * Einfuehrung neu, und darauf baut der Rest des Moduls nicht (Plan-Review
 * MO-150 B7).
 *
 * Was am Schluessel haengt und zur Laufzeit prueft (fetch-Ersatz, Leinwand,
 * Anzeige, Installer), greift von selbst, sobald er steht; der Modus war beim
 * init schon an. Nachzuziehen ist nur der Teil des Weltstarts nach dem
 * Schluessel, und der laeuft je Sitzung einmal.
 *
 * @returns {Promise<boolean>} true, wenn ein Schluessel neu kam
 */
async function schluesselNachAnmeldung() {
  if (!streamMode() || !game.user?.isGM || streamKey()) return false
  await ensureStreamKey({ nurOhneSchluessel: true })
  if (!streamEnabled()) return false
  await schluesselLaeufe()
  await einrichtungNachSchluessel()
  return true
}

/*
 * Der Teil des Weltstarts, der einen Schluessel verlangt. Einmal je Sitzung:
 * Weltstart und Anmeldung koennen beide hier ankommen (MO-150), und die
 * Einfuehrung, die Speicherzusage und die Offline-Pruefung gehoeren je einmal
 * dazu.
 */
let einrichtungGelaufen = false
async function einrichtungNachSchluessel() {
  if (einrichtungGelaufen) return
  einrichtungGelaufen = true

  // Der Modus laesst sich auch mitten in einer Sitzung umlegen, und dann ist
  // `init` laengst vorbei. Ohne diese Zeile liefe die Welt genau wie vor dem
  // Fix vom 22.08.2026 weiter: Szenen zeichnen, Speicher bleibt leer, nichts
  // sagt etwas. Ein Fehler, der keine Spur hinterlaesst, wird nicht gefunden.
  if (!streamFetchInstalled()) {
    const text = "Beneos Stream | Der Speicher ist NICHT eingehaengt. Der Modus wurde vermutlich "
      + "waehrend dieser Sitzung eingeschaltet. Bitte die Welt neu laden, sonst wird nichts "
      + "zwischengespeichert und jede Szene kommt in jeder Sitzung erneut ueber die Leitung."
    console.warn(text)
    ui.notifications?.warn(text)
  }

  // Der Offline-Vorrat: Uhr stellen, Verfall pruefen, Fehlendes melden.
  //
  // `berechtigt` heisst hier ausdruecklich mehr als "wir haben Internet". Es
  // heisst, dass das Tor auf die Sonde geantwortet hat UND ein Schluessel
  // gesetzt ist. Wer online ist, aber abgewiesen wird, hat keine gueltige
  // Berechtigung gesehen, und fuer den soll die Frist weiterlaufen.
  //
  // Den Zustand je Szene vorwaermen, damit Kontextmenue und Listenmarkierung
  // synchron antworten koennen (stre-T-858). Ohne await: die Welt soll nicht
  // auf ein Manifest warten. Der Zeitpunkt ist gewaehlt:
  //   - NACH `beimWeltstart`, denn `szenenzustand` liest den Vorrat
  //     (`istZugesagt`, `vorratsstand`, `liesGeteilt`), und den raeumt
  //     `beimWeltstart` erst auf (Waisen, Zusagen ohne Szene, Verfall). Ein
  //     Cache aus dem alten Vorrat waere schlimmer als ein kalter.
  //   - VOR den Dialogen, die auf den Spielleiter warten, dem Intro und der
  //     Vorratsmeldung. Frueher begann das
  //     Vorwaermen erst nach ihnen, und solange fehlte "Keep all offline".
  // Nach dem Vorratsdialog laeuft es noch einmal: "Ja" holt Dateien nach.
  // Jeder Durchgang zeichnet die Szenenliste neu, sonst bliebe die
  // Markierung gehaltener Szenen bis zur naechsten Dokumentaenderung aus.
  const vorwaermen = () => warmeZustaende().then(r => {
    if (r?.gefunden) console.log(`Beneos Stream | Offline-Zustand fuer ${r.gefunden} von ${r.szenen} Szenen bereit`)
    try { ui.scenes?.render(); ui.nav?.render() } catch (err) { console.warn("Beneos Stream | Szenenliste nach dem Vorwaermen nicht neu gezeichnet", err) }
  }).catch(() => { })
  let bericht = null
  try {
    bericht = await beimWeltstart({ berechtigt: streamState() === "online" && !!streamKey() })
  } catch (err) {
    console.warn("Beneos Stream | Offline-Pruefung uebersprungen", err)
  }
  vorwaermen()

  // Einmal je Welt erklaeren, was mit den schweren Dateien passiert. Danach nie
  // wieder, und der Weltstart laeuft unabhaengig vom Ausgang weiter.
  //
  // Seit stre-T-858 (Weg A) HINTER dem ersten Vorwaermen: das Intro wartet auf
  // den Spielleiter, und solange blieb der Zustandscache leer. `beimWeltstart`
  // liest weder das Intro noch die Speicherzusage (`heilbarkeit` fragt ueber
  // `speicherLage` nur `estimate`), also darf es davor laufen.
  await explainOnce()

  // Direkt nach dem Dialog um die Speicherzusage bitten. Die Reihenfolge ist
  // kein Zufall: eine Nutzerhandlung unmittelbar davor erhoeht die Aussicht,
  // dass Chrome zusagt. Ohne Zusage darf der Browser den Cache bei
  // Plattenknappheit raeumen, und genau daran haengt das Offline-Versprechen.
  //
  // Im Download-Betrieb entfaellt die Bitte. Der Zwischenspeicher ist dort
  // ausgehaengt (`stream-fetch.mjs`, `measuring`), es liegt also nichts darin,
  // was der Browser raeumen koennte. Eine Zusage zu erbitten, die nichts
  // schuetzt, kostet den Kunden einen Browserdialog fuer nichts.
  let zusage = { zugesagt: null }
  if (downloadMode()) {
    console.log("Beneos Stream | Keine Speicherzusage erbeten: Download-Betrieb, "
      + "der Zwischenspeicher ist ausgehaengt")
  } else {
    zusage = await sichereSpeicher()
  }

  // stre-T-878: einmal je Weltstart den Browserspeicher messen, damit die
  // Anzeige oben rechts und das Kontextmenue gleich die ehrliche Grenze lesen.
  await kontingentMessen()

  const store = await storeStatus()
  console.log(
    `Beneos Stream | active | gate ${streamBase()} | key ${streamKey() ? "set" : "MISSING"} | ` +
    `${streamState()} | install ${installMode()} | pin-stills ${pinStillsEnabled() ? "on" : "off"} | ` +
    `store ${store.entries} entries, ${store.usageMB} MB of ${store.quotaGB} GB, persisted=${store.persisted}`
  )
  // Getrennt protokolliert, weil es eine Aussage ueber die HALTBARKEIT ist und
  // nicht ueber den Fuellstand. Wer beides in eine Zeile schreibt, liest die
  // wichtigere Zahl irgendwann ueber.
  // Alle drei als gewoehnliche Zeile, keine Warnung.
  //
  // Die Ablehnung ist nach eigener Messung der NORMALFALL und nicht die
  // Ausnahme: Chrome entscheidet nach Nutzungsverlauf, und eine frisch
  // eingerichtete Welt hat keinen. Eine gelbe Zeile bei fast jedem Weltstart
  // ist keine Warnung mehr, sondern Rauschen, und ein Foundry-Nutzer, der sein
  // Log durchsieht, haelt sie fuer einen Defekt des Moduls.
  //
  // Der Sachverhalt bleibt vollstaendig protokolliert, nur eben in der Farbe,
  // die ihm zusteht. Wer das Offline-Versprechen pruefen will, liest
  // `storeStatus().persisted`.
  // Die Journalheilung lief schon oben in `schluesselLaeufe` (stre-T-116).

  try {
    // Die Bedingung fragt jetzt den Melder, nicht die Rohliste: er entscheidet
    // zwischen Dialog, kurzer Meldung mit Grund und Schweigen. Gesperrtes muss
    // durch, sonst faellt der Fall "es fehlt etwas, geht aber gerade nicht"
    // still unter den Tisch.
    if (bericht?.stand?.fehlend?.length || bericht?.heilbar?.gesperrt?.length) {
      // Wahr nur, wenn "Ja" ueber `vorratHeilen` Dateien geholt hat; dann
      // ein zweiter Durchgang, den ein noch laufender Lauf sich vormerkt.
      // "Later" und eine Sperre aendern den Vorrat nicht (`meldeVerfall`
      // meldet nur, ohne Nachlauf).
      if (await meldeFehlendenVorrat(bericht)) vorwaermen()
    }
    else if (bericht?.verfallen) await meldeVerfall(bericht.verfallen)
    else if (bericht?.frist?.warnen) {
      ui.notifications?.warn(game.i18n.format("BENEOS.Stream.Offline.FristKnapp",
        { days: bericht.frist.tageOffen })
        || `Beneos: your offline maps expire in ${bericht.frist.tageOffen} day(s). `
         + `Open this world while online to renew them.`)
      // Erst sprechen, dann zaehlen. Andersherum verlöre ein Kunde eine seiner
      // zwei Warnungen, wenn das Schreiben der Einstellung scheitert.
      await warnungGezaehlt()
    }
  } catch (err) {
    console.warn("Beneos Stream | Offline-Pruefung uebersprungen", err)
  }

  // Nur im Streaming-Betrieb. Im Download-Betrieb wurde oben gar nicht gefragt,
  // und der Grund steht dort schon in einer eigenen Zeile. Ohne diese Klammer
  // fiele der Fall in den letzten Zweig und meldete "dieser Browser kennt die
  // Schnittstelle nicht", also eine Ursache, die es hier nicht gibt.
  if (!downloadMode()) {
    if (zusage.zugesagt === true) {
      console.log("Beneos Stream | Speicher ist dauerhaft, der Browser raeumt ihn nicht von selbst")
    } else if (zusage.zugesagt === false) {
      console.log(
        "Beneos Stream | Keine Speicherzusage des Browsers. Der Offline-Bestand darf bei " +
        "Plattenknappheit verworfen werden; Offline gilt, solange der Browser ihn haelt."
      )
    } else {
      console.log("Beneos Stream | Speicherzusage nicht erfragbar, dieser Browser kennt die Schnittstelle nicht")
    }
  }
}
