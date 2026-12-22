import { BeneosUtility } from "./beneos_utility.js"
import { BeneosInfoBox } from "./beneos_info_box.js"
// No import cycle: beneos_analytics pulls in beneos_utility and
// cloud-v2/beneos-install-state, and neither reaches back here.
import { BeneosAnalytics } from "./beneos_analytics.js"
import { pactFelder, pactSchritt } from "./pact-wahl.mjs"
import { anmeldenMitKennung, mitFaehig } from "./cloud-login-kennung.mjs"
import { anfrageAbruf, anfrageStufe, anmeldenMitKontoadresse, ausgangNachPruefung, htmlSicher, pruefAbruf, pruefenMitRueckfrage } from "./cloud-login-code.mjs"
import { anmeldeAnfrage, foundryManagerAnfrage } from "./cloud-v2/anmelde-anfrage.mjs"
import { warteAufAnmeldung } from "./cloud-v2/anmelde-warten.mjs"
import { normalizeEmbeddedItems } from "./cloud-v2/beneos-ability-icons.mjs"
import { packNeedsV14Migration, migrateActorForV14 } from "./cloud-v2/beneos-v14-scene-migration.mjs"
import {
  ansichtGeprueft,
  journalbildImSpiegel,
  kreaturAmTor,
  posenliste,
  posenVergessen,
  tokenbildImSpiegel,
} from "./stream/stream-posen.mjs"
import {
  assetUrl,
  platzhalterAdresse,
  BEUTE_PRAEFIX,
  KREATUR_PRAEFIX,
  lieferungStreamt,
  zerlegeAdresse,
} from "./stream/stream-settings.mjs"
import { karteGibtEs, kartenVergessen } from "./stream/stream-karten.mjs"
import { zahlform } from "./zahlform.mjs"
import { inDerKette, entsperre, sperre, sperreNach, wartetAufNutzer } from "./kompendium-riegel.mjs"
import { wartehinweis, installWartehinweis } from "./kompendium-wartehinweis.mjs"
import { kontoWechsel } from "./cloud-v2/konto-wechsel.mjs"
import { nichtVeroeffentlicht } from "./cloud-v2/nicht-veroeffentlicht.mjs"
import { anmeldungVerloren, anmeldungUnbekannt } from "./cloud-v2/anmeldung-verloren.mjs"
import { antwortLage } from "./cloud-v2/antwort-lage.mjs"
import { otpFehlerSchluessel } from "./cloud-v2/otp-fehler.mjs"
import { kreaturBildZiel, kreaturDateiOk, registerTopDown, varianteStreamt } from "./stream/kreatur-ziele.mjs"
// Nicht pack.importDocument: Monk's Enhanced Journal 14.02 bricht es auf V14, siehe die Datei.
import { insKompendiumImportieren } from "./cloud-v2/kompendium-import.mjs"
import { beuteErwartung } from "./stream/beute-pruefung.mjs"
import { artText, aspekteText } from "./cloud-v2/aspekt-text.mjs"
import { alteEintraege, weltkopieLage } from "./cloud-v2/neuinstallation.mjs"

// FilePicker.upload(..., { notify: false }) used to swallow failures
// (disk full, permissions, server reject) — the await would resolve,
// the loop would continue, and the asset would be missing on disk
// without any signal to the user. _beneosSafeUpload wraps the call,
// validates the return value, and surfaces the failure through
// console.warn + a notification, while still returning so the caller
// can decide whether to continue or abort.
async function _beneosSafeUpload(folder, file, label) {
  let result = null
  try {
    result = await foundry.applications.apps.FilePicker.implementation.upload(
      "data", folder, file, {}, { notify: false }
    )
  } catch (err) {
    console.warn(`[Beneos Cloud] FilePicker.upload threw for ${label || file?.name}`, err, { folder, filename: file?.name })
    ui.notifications?.warn?.(
      game.i18n.format("BENEOS.Cloud.Notification.UploadFailed", { filename: file?.name || label || "unknown" })
    )
    return null
  }
  if (!result?.path) {
    console.warn(`[Beneos Cloud] FilePicker.upload returned no path for ${label || file?.name}`, { result, folder, filename: file?.name })
    ui.notifications?.warn?.(
      game.i18n.format("BENEOS.Cloud.Notification.UploadFailed", { filename: file?.name || label || "unknown" })
    )
    return null
  }
  return result
}

// Probe a single installed file. Mirrors #headCheck in the battlemap
// installer (scripts/cloud-v2/beneos-native-installer.mjs), which the token
// path never inherited:
//   - route prefix: a bare "/path" 404s on every Foundry served under a
//     subpath, which would fail EVERY aspect instead of the broken one
//   - cache bust: a stale 404 from a probe taken before the upload landed
//     must not outlive it
//   - stub guard: the uninstaller cannot delete, it overwrites with a 1-byte
//     placeholder that answers 200 and would pass as a healthy asset
const BENEOS_STUB_MAX_BYTES = 8
/**
 * ─── BILDER ALS ADRESSE STATT ALS BASE64, `OP-PRJ-146` ──────────────────────
 *
 * WAS VORHER WAR, gemessen: `foundry-manager.php` legte jede Bilddatei als
 * base64 IN das JSON. Median 1,19 MB je Kreatur, Maximum 20,4 MB in EINER
 * Antwort. `OP-PRJ-190` hat gemessen, dass `030-commoner_male` mit zwanzig
 * Varianten sich NICHT installieren laesst und die Ursache auf dem Weg
 * zwischen Hoster und Anschluss liegt, wo von beiden Enden niemand messen
 * kann. Eine Antwort von 19 MB ist auf einem schlechten Weg zerbrechlich.
 *
 * Der Server liefert auf `?bildform=adresse` je Datei eine Adresse statt der
 * Bytes. Seit 2026-11-08 gebaut, Commit `9f0a9cf` in `beneos-cloud-server`.
 *
 * ─── WARUM ES EINEN SCHALTER GIBT, obwohl beide Richtungen tragen ───────────
 *
 * Verträglich ist die Form von sich aus: ein alter Server kennt den Parameter
 * nicht und schickt base64, und `_beneosBildDatei()` faellt darauf zurueck.
 * Kein Deploy und keine Auslieferung ist in der falschen Reihenfolge.
 *
 * Der Schalter traegt etwas anderes: die RUECKNAHME ohne Auslieferung. Zwölf
 * Schreibstellen holen jetzt je eine eigene Antwort statt einer grossen, und
 * das sind zwölf Gelegenheiten zu scheitern statt einer. Dass das in der
 * Summe besser ist, ist gerechnet und am Kundenanschluss nicht gemessen.
 * Stellt sich das Gegenteil heraus, ist eine Zeile hier die Antwort und nicht
 * eine neue Modulfassung.
 *
 * DIE VORGABE IST AN, seit dem Betreiberentscheid zu stre-T-063: der
 * Serverteil ist live (c33e458 und 9f0a9cf in 1fc2e34), und der Sichttest
 * von work-stre-3 war gruen, 80 von 80 Bildern bytegleich mit base64. Die
 * Ruecknahme ist weiter diese eine Zeile: mit `false` verhaelt sich der
 * Installer Zeichen fuer Zeichen wie vorher.
 */
const BILDFORM_ADRESSE_AN = true

/**
 * Das Adressfeld der drei Installationsanfragen, als Feld fuer
 * foundryManagerAnfrage (MO-066; vorher ein fertiger `&bildform=...`-Anhang).
 * Der Server liest `bildform` weiter aus der Adresse, nicht aus dem Rumpf.
 *
 * EINE STELLE, DREI RUFER. Stuende der Parameter dreimal im Quelltext, waere
 * ein Umschalten an zwei Stellen moeglich, und genau so ist die harte
 * Variantennummer Eins auf der Serverseite entstanden.
 */
function _beneosBildformFelder() {
  return BILDFORM_ADRESSE_AN ? { bildform: "adresse" } : {}
}

/**
 * Traegt dieser Eintrag ein Bild, in welcher Form auch immer?
 *
 * DIESE FUNKTION IST DER GEFAEHRLICHSTE TEIL DES UMBAUS, und darum steht sie
 * hier und nicht als Ausdruck an drei Stellen.
 *
 * Drei Stellen pruefen vor dem Hochladen `if (!X.image64) continue`. Liefert
 * der Server Adressen, ist `image64` dort IMMER `null`, und diese Bedingung
 * waere immer wahr: der Installer haette jede Datei uebersprungen, ohne eine
 * Zeile zu meckern. Eine Reparatur haette "nichts zu reparieren" gemeldet,
 * eine Installation waere leer durchgelaufen.
 *
 * Der Dateiname gehoert mit in die Frage. Ein Eintrag ohne Namen ist nicht
 * schreibbar, auch wenn Bytes oder eine Adresse dabei sind.
 */
function _beneosBildDa(eintrag) {
  if (!eintrag || typeof eintrag !== "object") return false
  if (typeof eintrag.filename !== "string" || !eintrag.filename) return false
  const hatAdresse = typeof eintrag.url === "string" && eintrag.url !== ""
  const hatBytes = typeof eintrag.image64 === "string" && eintrag.image64 !== ""
  return hatAdresse || hatBytes
}

/**
 * Ein Bildeintrag der Cloud-Antwort als `File`, aus Adresse oder base64.
 *
 * DIE ADRESSE HAT VORRANG. Liefert der Server beides, ist das ein Fehler auf
 * seiner Seite; die Adresse ist dann die guenstigere Quelle, und der Server
 * setzt `image64` in dieser Form ausdruecklich auf `null`.
 *
 * ZWEI VERSUCHE JE DATEI, und das ist der Grund, warum dieser Umbau den
 * Installationsweg nicht nur kleiner, sondern robuster macht. Vorher war eine
 * Antwort von 19 MB ein einziger Versuch: brach sie ab, war die ganze
 * Installation hin. Jetzt ist jede Datei einzeln wiederholbar, und genau das
 * ist die Antwort auf den nicht messbaren Weg aus `OP-PRJ-190`.
 *
 * DIE BYTEZAHL WIRD GEGENGEPRUEFT, wenn der Server sie nennt. Sie kostet ihn
 * nichts, `filesize()` fragt den Verzeichniseintrag. Eine abgebrochene
 * Uebertragung sieht sonst wie eine kurze Datei aus, und eine halbe WebP
 * landet still auf der Platte. Eine Pruefsumme steht ABSICHTLICH nicht in der
 * Antwort: sie entstuende nur durch vollstaendiges Lesen der Datei, und genau
 * das soll auf dem Server wegfallen.
 *
 * Gibt diese Funktion `null`, ist die Datei nicht schreibbar. Jeder Rufer
 * muss das behandeln; vorher war es ein `continue` auf `image64`.
 *
 * FRIST UND PAUSE (MO-115, wie MO-106 auf main). Jeder Abruf hat 60 s; eine
 * Antwort, die nie kommt, haelt sonst die ganze Installationskette an, und
 * der zweite Versuch wird nie erreicht. Nach 429 oder 503 wartet der zweite
 * Versuch 1 s, statt den ueberlasteten Server sofort erneut zu treffen.
 *
 * `fehlend` (optional, ein Array) bekommt `wofuer`, wenn der Eintrag eine
 * Datei traegt und sie nicht ankam. Der Rufer meldet die Liste und speichert
 * dann keine Signatur, damit der naechste Lauf das Asset neu holt. Ein
 * Eintrag ohne Datei ist eine Katalogluecke und kommt NICHT hinein; die
 * meldet die Nachpruefung nach der Installation.
 *
 * `asset` (optional, ein AbortSignal) ist die Frist des ganzen Assets
 * (MO-122, siehe `_beneosKreaturVorholen`). Laeuft sie ab, endet auch ein
 * Abruf, der gerade wartet, und ein zweiter Versuch beginnt nicht mehr.
 */
async function _beneosBildDatei(eintrag, wofuer, fehlend, asset) {
  if (!_beneosBildDa(eintrag)) return null
  const datei = await _beneosBildHolen(eintrag, wofuer, asset)
  if (!datei && Array.isArray(fehlend)) fehlend.push(wofuer)
  return datei
}

/*
 * Das Signal EINES Abrufs: es endet nach `fristMs` oder wenn die Frist des
 * Assets ablaeuft, je nachdem, was zuerst kommt.
 *
 * BEWUSST EIN EIGENER AbortController und nicht `AbortSignal.any`. Die
 * Foundry-App fuer v13 bringt Chromium 132 mit (gemessen am 15.12.2026 in der
 * installierten Programmdatei), aber ein Spielleiter installiert auch im
 * Browser, und `AbortSignal.any` gibt es erst ab Chromium 116, Firefox 124
 * und Safari 17.4. Fehlte es, schluege jeder Abruf fehl.
 *
 * `ende()` raeumt Uhr und Zuhoerer ab. Ohne das saesse an der Frist einer
 * Kreatur mit 20 Varianten fuer jeden Abruf ein Zuhoerer, bis sie endet.
 */
function _beneosAbrufSignal(fristMs, asset) {
  const steuer = new AbortController()
  const uhr = setTimeout(() => steuer.abort(new Error(`no response within ${fristMs} ms`)), fristMs)
  const weiter = () => steuer.abort(asset.reason)
  if (asset?.aborted) weiter()
  else asset?.addEventListener?.("abort", weiter, { once: true })
  return {
    signal: steuer.signal,
    ende() {
      clearTimeout(uhr)
      asset?.removeEventListener?.("abort", weiter)
    },
  }
}

// Der eigentliche Abruf hinter `_beneosBildDatei()`; nur von dort gerufen,
// nachdem `_beneosBildDa()` den Eintrag fuer vorhanden erklaert hat.
async function _beneosBildHolen(eintrag, wofuer, asset) {
  const FRIST_MS = 60000
  const PAUSE_MS = 1000

  const alsDatei = (blob) => {
    if (!blob || blob.size === 0) return null
    return new File([blob], eintrag.filename, { type: "image/webp" })
  }

  if (typeof eintrag.url === "string" && eintrag.url !== "") {
    for (let versuch = 1; versuch <= 2; versuch++) {
      // Ist die Frist des Assets vorbei, faengt kein Versuch mehr an.
      if (asset?.aborted) return null
      const abruf = _beneosAbrufSignal(FRIST_MS, asset)
      try {
        const antwort = await fetch(eintrag.url, { signal: abruf.signal })
        if (!antwort.ok) {
          // KEIN Wiederholversuch bei 403. Das Zeichen ist abgelaufen oder
          // der Anspruch ist weg, und ein zweiter Ruf gibt dieselbe Antwort.
          if (antwort.status === 403 || antwort.status === 404) {
            console.warn(`[Beneos Cloud] ${wofuer}: Adresse antwortet `
              + `${antwort.status}, kein Wiederholversuch`)
            return null
          }
          if (versuch === 2) {
            console.warn(`[Beneos Cloud] ${wofuer}: Adresse antwortet `
              + `${antwort.status} nach zwei Versuchen`)
            return null
          }
          if (antwort.status === 429 || antwort.status === 503) {
            await new Promise((weiter) => setTimeout(weiter, PAUSE_MS))
          }
          continue
        }
        const blob = await antwort.blob()
        const erwartet = Number.isInteger(eintrag.bytes) ? eintrag.bytes : 0
        if (erwartet > 0 && blob.size !== erwartet) {
          console.warn(`[Beneos Cloud] ${wofuer}: ${blob.size} Byte `
            + `angekommen, ${erwartet} erwartet`
            + (versuch === 1 ? ", zweiter Versuch" : ", aufgegeben"))
          if (versuch === 2) return null
          continue
        }
        return alsDatei(blob)
      } catch (err) {
        if (versuch === 2) {
          console.warn(`[Beneos Cloud] ${wofuer}: Abruf scheitert nach zwei `
            + `Versuchen`, err)
          return null
        }
      } finally {
        abruf.ende()
      }
    }
    return null
  }

  try {
    const antwort = await fetch(`data:image/webp;base64,${eintrag.image64}`)
    return alsDatei(await antwort.blob())
  } catch (err) {
    console.warn(`[Beneos Cloud] ${wofuer}: base64 nicht lesbar`, err)
    return null
  }
}

// Meldet die Dateien eines Assets, die `_beneosBildDatei()` nicht holen
// konnte (MO-115, wie MO-106). Eine Meldung je Asset, nicht je Datei; die
// Namen stehen in der Konsole.
function _beneosFehlendMelden(name, fehlend) {
  if (!fehlend.length) return
  console.warn(`[Beneos Cloud] ${name}: ${fehlend.length} Datei(en) nicht geladen`, fehlend)
  ui.notifications?.warn?.(
    game.i18n.format("BENEOS.Cloud.Notification.DownloadFailed", { name, count: fehlend.length })
  )
}

/*
 * DIE KREATURBILDER KOMMEN VOR DER VARIANTENSCHLEIFE (MO-115, wie MO-106 auf
 * main). Die Adressen gelten 600 s, und in der Schleife wartet der Dialog von
 * `_propagateTokenUpdateToWorld` ohne Frist auf den Nutzer; alles, was danach
 * geholt wuerde, koennte 403 sein.
 *
 * DIE STREAMENTSCHEIDUNG JE VARIANTE FAELLT HIER und nicht in der Schleife.
 * Im Streambetrieb liegen Token, Draufsicht und, wenn die Posenliste es
 * nennt, das Journalbild am Tor und werden nicht geholt. Rechnete die
 * Schleife das noch einmal, koennten Vorholen und Schreiben auseinanderlaufen;
 * sie nimmt `variantStreamt`, `journalStreamt` und `imSpiegel` darum aus
 * diesem Ergebnis. Die Regeln selbst stehen in stream/kreatur-ziele.mjs.
 *
 * GESAMTFRIST UND ABBRUCH (MO-122, Weg A). Die Frist je Abruf begrenzt eine
 * Datei, nicht die Kreatur: 20 Varianten zu vier Dateien und zwei Versuchen
 * waeren bei einem Server, der annimmt und nie antwortet, 160 Abrufe zu je
 * 60 s. Darum gilt je Kreatur KREATUR_FRIST_MS, knapp unter den 600 s der
 * Adressen, nach denen ohnehin keine mehr gilt. Und nach
 * KREATUR_ABBRUCH_NACH Fehlschlaegen in Folge wird nichts mehr geholt; ein
 * Erfolg setzt den Zaehler zurueck, ein einzelner Fehlschlag bricht also
 * nicht ab. Was nicht mehr geholt wird, steht in `fehlend` wie ein
 * Fehlschlag: die Kreatur wird gemeldet und behaelt keine Signatur.
 */
const KREATUR_FRIST_MS = 540000
const KREATUR_ABBRUCH_NACH = 3

async function _beneosKreaturVorholen(tokenImages, tokenKey, { streamt = false, posen = null, fristMs = KREATUR_FRIST_MS } = {}) {
  const fehlend = []
  const dateien = []
  const asset = new AbortController()
  const uhr = setTimeout(() => asset.abort(new Error(`asset deadline ${fristMs} ms`)), fristMs)
  let inFolge = 0
  const holen = async (eintrag, wofuer) => {
    if (!_beneosBildDa(eintrag)) return null
    if (asset.signal.aborted || inFolge >= KREATUR_ABBRUCH_NACH) {
      fehlend.push(wofuer)
      return null
    }
    const datei = await _beneosBildDatei(eintrag, wofuer, fehlend, asset.signal)
    inFolge = datei ? 0 : inFolge + 1
    return datei
  }
  try {
    // Zaehlschleife wie die Variantenschleife im Aufrufer: die Liste muss
    // nur `length` und Indizes tragen, kein echtes Array sein.
    const liste = tokenImages ?? []
    for (let i = 0; i < liste.length; i++) {
      const v = liste[i]
      const n = `token ${tokenKey} variant ${i + 1}`
      // Zielregel in stream/kreatur-ziele.mjs, dieselbe wie bei der
      // Umstellung einer Bestandswelt (stre-T-064).
      const variantStreamt = varianteStreamt({ streamt, tokenName: v?.token?.filename, topName: v?.top?.filename })
      const imSpiegel = journalbildImSpiegel(posen, i + 1)
      const journalStreamt = variantStreamt
        && _beneosKreaturDateiOk(v?.journal?.filename)
        && imSpiegel.zustand === true
      dateien.push({
        variantStreamt, journalStreamt, imSpiegel,
        token: variantStreamt ? null : await holen(v?.token, `${n} token`),
        journal: journalStreamt ? null : await holen(v?.journal, `${n} journal`),
        avatar: await holen(v?.avatar, `${n} avatar`),
        top: variantStreamt ? null : await holen(v?.top, `${n} top`),
      })
    }
  } finally {
    clearTimeout(uhr)
  }
  // `abgebrochen` sagt dem Aufrufer, dass Frist oder Abbruchzaehler gegriffen
  // haben. Dann holt auch die Reparatur nach der Schleife nichts nach: sie
  // laeuft ohne diese Frist und wuerde je fehlender Datei noch einmal bis zu
  // zwei Abrufe zu 60 s anstossen (Kalt-Review MO-115: 20 Varianten 9960 s).
  const abgebrochen = asset.signal.aborted || inFolge >= KREATUR_ABBRUCH_NACH
  return { dateien, fehlend, abgebrochen }
}

function _beneosUsingTheForge() {
  return typeof ForgeVTT !== "undefined" && ForgeVTT?.usingTheForge === true
}
async function _beneosProbeInstalledFile(path) {
  try {
    const base = "/" + String(path).replace(/^\/+/, "")
    const url = (foundry.utils?.getRoute?.(base) || base) + "?_b=" + Date.now()
    const res = await fetch(url, { method: "HEAD" })
    if (!res.ok) return false
    if (/text\/html/i.test(res.headers.get("content-type") || "")) return false
    const len = Number(res.headers.get("content-length"))
    if (Number.isFinite(len) && len <= BENEOS_STUB_MAX_BYTES) return false
    return true
  } catch (err) {
    return false
  }
}

/*
 * DER EINE SCHALTER, UND WELCHE ROLLEN ER VERSCHIEBT.
 *
 * Betreiberentscheid 02.11.2026: es gibt KEINEN Schalter je Bildart. Ein Wert
 * entscheidet, ob ein Kunde Dateien bekommt oder streamt, und er gilt fuer
 * Karten, Kreaturen, Gegenstaende und Zauber gleich. Der Wert existiert
 * laengst, `installMode()` im Ordner `stream/`, und wurde an dieser Stelle
 * bisher nicht gelesen: der Kreaturen-Installer lud immer alle vier Bilder
 * herunter, auch bei einem Konto im Streambetrieb.
 *
 * Verschoben werden nur die ZWEI Leinwandbilder, und das ist eine gemessene
 * Grenze und keine Vorsicht:
 *
 *   `-token.webp`, `-top.webp`   ans Tor. 69 Prozent der Kreaturenbytes, und
 *                                der Spiegel traegt sie, 3424 Dateien am
 *                                07.10.2026. PIXI laedt sie durch
 *                                `globalThis.fetch`, also gelten Vorrat,
 *                                Verbindungswaechter und Ersatzbild ohne eine
 *                                neue Zeile.
 *   `-avatar.webp`               bleibt oertlich, Betreiberentscheid. Der
 *                                Actor-Browser zeigt ihn als `<img>`, auch
 *                                ohne Netz, und es gibt kein Standbild als
 *                                Rueckfall. 6 Prozent der Bytes.
 *   `-journal.webp`              bleibt oertlich, SOLANGE der Spiegel ihn
 *                                nicht aufnimmt. Die Positivliste des
 *                                Spiegels fuehrt ihn ausdruecklich nicht
 *                                (`OP-PRJ-135`); eine Toradresse darauf waere
 *                                heute eine Adresse ins Leere.
 *
 * Drei Bedingungen muessen zusammen stimmen, nicht eine. Ohne Schluessel
 * waere die Toradresse unbrauchbar, und ein Dokument mit unbrauchbarer
 * Adresse ist schlimmer als eine heruntergeladene Datei: es ueberlebt den
 * Rueckbau der Modulfassung.
 */
function _beneosKreaturStreamt() {
  return lieferungStreamt()
}

/**
 * Ist das ein gewoehnlicher Dateiname, oder ein Pfad?
 *
 * `filename` kommt aus der Antwort der Cloud und erreicht die Adressbildung.
 * `assetUrl()` kodiert JE SEGMENT und laesst damit `/` und `..` als Segmente
 * stehen: aus `../x` wird `.../c/<schluessel>/<release>/../x`, und die
 * Normalisierung im Abruf verlaesst den Kreaturenraum. Im Downloadzweig lief
 * derselbe Wert in einen Dateinamen, den der Server abfaengt; als Pfadstueck
 * einer Adresse ist er neu, deshalb der Riegel hier.
 */
function _beneosKreaturDateiOk(filename) {
  return kreaturDateiOk(filename)
}

/**
 * Eine Kreaturendatei als SCHLUESSELFREIE Adresse, fuer ein Feld, das im
 * Kundendokument stehenbleibt. Der Releasename ist der Ordnername.
 *
 * Seit stre-T-102 die einzige Form, die der Kreaturen-Installer schreibt:
 * Journalbild, `prototypeToken.texture.src` und der Eintrag im Tokenspeicher.
 * Die Form mit Schluessel (`_beneosKreaturAdresse`) ist entfallen; den
 * Schluessel setzt auf der Leinwand `stream/stream-leinwand.mjs` beim
 * Vorbereiten des Tokens ein.
 *
 * Der Grund ist derselbe wie beim Journalbild: ein
 * Journaldokument wird gelesen, exportiert und weitergegeben. Stuende die
 * Toradresse darin, ginge der Streamschluessel mit, und ein Dritter koennte
 * damit am Tor abrufen. Siehe `OP-PRJ-149` und `OP-PRJ-179`.
 *
 * Zur Anzeige setzt `beneosBildAusVorrat` in `stream/stream-bilder.mjs` den
 * Schluessel von heute ein. Ohne laufendes Modul erscheint kein Bild, und das
 * ist der benannte und angenommene Preis dieser Form.
 */
function _beneosKreaturPlatzhalter(tokenKey, filename) {
  return platzhalterAdresse(`${KREATUR_PRAEFIX}${tokenKey}`, "", filename)
}

/*
 * DIE KLAPPKARTEN DER GEGENSTAENDE, `OP-PRJ-141` Teil 4.
 *
 * Warum es diese vier Funktionen braucht und nicht nur eine Zeile:
 *
 * GEMESSEN AM 09.11.2026. `karte()` in `stream/stream-karten.mjs` gibt
 * ihren dritten Ausgang `null` zurueck, sobald `beuteAusPfad(pfad)
 * .ueberTor` falsch ist, und das ist bei JEDEM oertlichen Pfad der Fall.
 * Der Installer schrieb bisher nur oertliche Pfade, also konnte
 * `karteFuerBlatt()` den Streamweg nie nehmen, und Teil 3 war wirkungslos.
 * Der Satz stand als offener Rest im Ticket und ist hiermit eingeloest.
 *
 * WAS GESTREAMT WIRD, UND WAS NICHT:
 *
 *   `-front.webp`, `-back.webp`   ans Tor. Gemessen 0,213 und 0,043 MB je
 *                                 Gegenstand, ueber den Bestand 0,47 GB.
 *   `-icon.webp`                  bleibt oertlich, und das ist keine
 *                                 Vorsicht. Es steht in `Item.img`, einem
 *                                 Feld, das jeder Mitspieler liest, es ist
 *                                 9352 Byte gross, es wird im Inventar
 *                                 auch ohne Netz gebraucht, und es liegt
 *                                 ohnehin oeffentlich auf
 *                                 `beneos-database.com`. Ueber den ganzen
 *                                 Bestand sind alle Symbole zusammen rund
 *                                 10 MB. Betreiberentscheid offen, die
 *                                 Empfehlung lautet nein.
 *
 * DREI BEDINGUNGEN MUESSEN ZUSAMMEN STIMMEN, nicht eine, und jede hat
 * ihren eigenen Ausgang nach oertlich. Eine Datei auf der Platte ist immer
 * brauchbar; eine Adresse ins Leere ist am Tor ein durchsichtiges GIF von
 * 42 Byte, also ein gueltiges Bild ohne jede Fehlermeldung.
 */
function _beneosBeuteStreamt() {
  return lieferungStreamt()
}

/**
 * Derselbe Riegel wie bei den Kreaturen, und aus demselben Grund.
 *
 * `filename` kommt aus der Antwort der Cloud und erreicht die
 * Adressbildung. `adressSegmente()` kodiert JE SEGMENT und laesst damit
 * `/` und `..` als Segmente stehen. Siehe `_beneosKreaturDateiOk()`.
 */
function _beneosBeuteDateiOk(filename) {
  return /^[A-Za-z0-9._-]+\.webp$/.test(String(filename || ""))
}

/**
 * Die SCHLUESSELFREIE Adresse einer Kartenseite.
 *
 * Es gibt hier absichtlich keine Funktion fuer die Form MIT Schluessel.
 * `flags.beneos-module.loot.render` steht in einem Kundendokument, das
 * exportiert, kopiert und weitergegeben wird. Stuende der Streamschluessel
 * darin, koennte ein Dritter damit am Tor abrufen. Dieselbe Entscheidung
 * wie beim Journalbild, `OP-PRJ-149` und `OP-PRJ-179`.
 *
 * Zur Anzeige setzt `blobFuer()` in `stream/stream-bilder.mjs` den
 * Schluessel von heute ein.
 */
function _beneosBeutePlatzhalter(kennung, filename) {
  return platzhalterAdresse(`${BEUTE_PRAEFIX}${kennung}`, "", filename)
}

/**
 * Nennt das Tor diese Kartenseite wirklich?
 *
 * DIE LISTE ENTSCHEIDET, NICHT EIN SCHALTER, und das ist die Lehre aus
 * `OP-PRJ-139`: dort sind sechs Eintraege gezaehlt, deren Rueckseite es
 * nicht oder nicht als WebP gibt. Wer die Adresse bildet, bekommt fuer die
 * ein durchsichtiges GIF ohne Fehlermeldung.
 *
 * `karteGibtEs()` ist bewusst streng: `null` heisst "nicht geprueft" und
 * zaehlt NICHT als ja. Antwortet das Tor nicht, weil die Route noch nicht
 * ausgeliefert ist, wird oertlich installiert, und das ist der heutige
 * Normalzustand. Der Bau wirkt damit von selbst, sobald der Deploy laeuft,
 * und nicht einen Tag zu frueh.
 *
 * Gefragt wird mit der Adresse MIT Schluessel, denn der Abruf braucht ihn.
 * Geschrieben wird die schluesselfreie Form. Ein Abruf je Gegenstand, die
 * Liste liegt danach fuenf Minuten im Zwischenspeicher.
 */
async function _beneosBeuteKarteAmTor(kennung, filename, rolle) {
  try {
    return await karteGibtEs(
      assetUrl(`${BEUTE_PRAEFIX}${kennung}`, "", filename), rolle)
  } catch (err) {
    // Ein Fehlschlag der Frage ist ein Nein. Oertlich installieren macht
    // nichts kaputt, eine Adresse ins Leere schon.
    console.warn(
      `[Beneos Cloud] Loot card probe failed for ${kennung} ${rolle}, `
      + `installing the file locally instead.`, err)
    return false
  }
}

/**
 * Die LIEFERFORM einer Adresse, also woher das Bild kommt.
 *
 * Gebraucht beim Weiterschreiben auf die Weltkopie. Die Abkuerzung dort
 * vergleicht Inhaltssignaturen, und eine Signatur beschreibt den INHALT einer
 * Kreatur, nicht ihren Lieferweg. Gemessen am 05.11.2026: nach einem Wechsel
 * von `stream` auf `download` stand im Kompendium wieder der oertliche Pfad,
 * waehrend die Weltkopie, mit der gespielt wird, die Toradresse behielt. Die
 * Signatur war gleich, also galt die Kopie als unveraendert.
 */
function _beneosAdressForm(adresse) {
  return zerlegeAdresse(adresse) ? "tor" : "oertlich"
}

// Post-install health-check: after a token/item/spell has been processed,
// HEAD-probe each expected asset aspect on disk. Catches partial installs
// where the cloud response was missing an aspect (forgotten field) or an
// upload silently failed despite _beneosSafeUpload's guards. Returns a
// list of missing aspect labels so callers can aggregate batch results
// later; emits a console.warn + ui.notifications.warn per asset when
// anything is missing.
//
// For tokens the caller passes `tokenImages` from the cloud response, not a
// count. Two reasons. The filename is read from the response instead of being
// rebuilt as `${key}-${i}-top.webp`, because the upload uses the server's
// filename (see importTokenToCompendium) and a naming drift between the two
// would report a file that is sitting right there. And top-down is now
// mandatory per product rule, so a variant that ships without one is a real
// failure and gets reported with its own label rather than being skipped.
//
// On The Forge every probe is skipped. Assets live behind a foreign asset
// library prefix there, so probing "/beneos_assets/..." would mark every
// single aspect as missing. Same reasoning as the battlemap installer.
// `source` carries the images from the cloud response: the tokenImages array
// for tokens, the itemImage/spellImage bag for the other two. Each expected
// entry keeps a reference to its payload, which is what makes the repair pass
// below possible without asking the server again. A bare number is still
// accepted from older callers and falls back to the naming convention.
// `streamt` kommt vom Aufrufer, mit Vorgabe. Der Kopf von
// `importTokenToCompendium()` sichert zu, der Wert werde EINMAL je Kreatur
// gelesen, damit Upload, Dokument, Zwischenspeicher und Pruefung denselben
// sehen. Las diese Funktion ihn selbst noch einmal, war die Zusicherung
// falsch: ein Schalter, der zwischen Schleife und Pruefung umspringt, liess
// die Pruefung zwei fehlende Aspekte je Variante melden, und der
// Reparaturlauf lud sie hoch, also genau der Ausgang, den der Streambetrieb
// verhindern soll. Die Vorgabe bleibt der Lesesatz, damit die
// Wartungsaufrufer weiter live lesen.
async function _beneosValidateInstalledAsset(kind, key, source = 1, { streamt = _beneosKreaturStreamt(), amTor = [] } = {}) {
  if (!key) return { aspectsExpected: 0, aspectsMissing: [] }
  if (_beneosUsingTheForge()) return { aspectsExpected: 0, aspectsMissing: [] }
  const expected = []
  // Was am Tor liegt, wird am Tor geprueft, nicht auf der Platte. Siehe unten.
  const torPosen = []
  if (kind === "token") {
    const folder = `beneos_assets/cloud/tokens/${key}`
    const images = Array.isArray(source)
      ? source
      : Array.from({ length: Number(source) || 1 }, () => null)
    // Was am Tor liegt, darf hier nicht gesucht werden. Sonst meldet JEDE
    // Installation im Streambetrieb zwei fehlende Aspekte je Variante, und
    // der Reparaturlauf darunter versucht sie herunterzuladen. Dasselbe
    // Muster traegt der Kartenweg: `buildStreamPack()` laesst die Rolle
    // `edge` nicht in `packInfo`, und `verifyAndRepair()` laeuft genau ueber
    // diese Liste.
    /*
     * DIE LISTE WIRD VOR DER ERWARTUNG GEHOLT, und das ist seit dem
     * 08.11.2026 noetig. Bis dahin stand das Journalbild pauschal auf der
     * Platte; seit `OP-PRJ-137` streamt es, aber nur, wenn der Spiegel es
     * traegt, und das sagt allein diese Liste. Wer sie erst danach holt, muss
     * die Erwartung nachtraeglich korrigieren, und das ist die Bauart, die bei
     * der naechsten Bildart vergessen wird.
     *
     * Ein Abruf je Kreatur, und danach fuenf Minuten aus dem
     * Zwischenspeicher. Im Downloadzweig wird sie gar nicht geholt.
     */
    const posen = streamt ? await posenliste(`${KREATUR_PRAEFIX}${key}`) : null
    const ASPECTS = streamt ? ["avatar"] : ["token", "avatar", "journal", "top"]
    images.forEach((img, idx) => {
      const i = idx + 1
      const aspekte = ASPECTS.slice()
      if (streamt) {
        /*
         * JE VARIANTE UND NICHT JE BESTAND. Eine Kreatur kann Varianten
         * haben, deren Journalbild im Spiegel liegt, und andere, deren nicht;
         * der Fuelltakt arbeitet in Schueben.
         *
         * `zustand !== true` deckt zwei Faelle zusammen, und das ist hier
         * richtig: nennt die Liste die Datei nicht (`false`), liegt sie
         * oertlich; GIBT es keine Liste (`null`), hat der Installer ebenfalls
         * oertlich geschrieben, denn er stellt dieselbe Frage. Beide Male
         * gehoert das Journalbild auf die Platte.
         */
        if (journalbildImSpiegel(posen, i).zustand !== true) aspekte.push("journal")
      }
      for (const aspect of aspekte) {
        const data = img?.[aspect]
        expected.push({
          folder,
          file: data?.filename || `${key}-${i}-${aspect}.webp`,
          label: `variant ${i} ${aspect}`,
          data
        })
      }
    })
    // ZU DEM GEPRUEFTEN ERFOLGSFALL GEHOERT DER FEHLERFALL.
    //
    // Die Plattenprobe faellt im Streambetrieb zu Recht weg, aber wenn nichts
    // an ihre Stelle tritt, prueft nach der Installation niemand mehr, ob die
    // zwei Leinwandbilder irgendwo existieren. Eine Kreatur, deren
    // Spiegelordner sie nicht traegt, installiert dann sauber und ist am
    // Tisch ein durchsichtiger Bildpunkt, weil eine Abweisung am Tor HTTP 200
    // mit 42 Byte ist und niemand eine Fehlermeldung sieht.
    //
    // Gefragt wird die Posenliste und nicht das Bild selbst: sie NENNT die
    // Dateien, kostet EINEN Abruf je Kreatur (sie liegt danach fuenf Minuten
    // im Zwischenspeicher) und sagt bei fehlender Verbindung "nicht geprueft"
    // statt "fehlt". Fehlende Posen gehen bewusst NICHT in `expected`, also
    // auch nicht in den Reparaturlauf: eine Pose laedt man nicht hoch, sie
    // fehlt im Spiegel und das ist ein Katalogdefekt.
    if (streamt) {
      // Dieselbe Liste wie oben, nicht ein zweiter Abruf.
      const liste = posen
      if (!liste) {
        console.warn(
          `[Beneos Cloud] Post-install validation: pose list for ${key} not readable, `
          + `the two canvas images are NOT verified for this install.`
        )
      } else {
        images.forEach((img, idx) => {
          const i = idx + 1
          for (const [pose, name] of [["tokenized", "token"], ["topdown", "top"]]) {
            if (!liste.tokenbilder?.[String(i)]?.[pose]?.pfad) {
              torPosen.push(`variant ${i} ${name} (not named in the pose list)`)
            }
          }
          /*
           * DAS JOURNALBILD WIRD HIER NICHT ALS FEHLEND GEMELDET, und das ist
           * eine Entscheidung und kein Vergessen.
           *
           * Liegt es nicht im Spiegel, hat der Installer es oertlich
           * geschrieben, und die Plattenprobe oben hat es dann schon geprueft.
           * Es hier ein zweites Mal zu fordern hiesse, denselben Zustand als
           * zwei Fehler zu melden, und einer davon waere falsch.
           *
           * Was dagegen gemeldet wird, ist der Fall, in dem die Liste es
           * NENNT und die Datei am Tor trotzdem nicht ankommt. Den kann diese
           * Pruefung nicht sehen: sie liest die Liste, nicht die Bytes. Steht
           * als Deckungsluecke in `TC-PRJ-STR-301`.
           */
        })
      }
    }
  } else if (kind === "item" || kind === "spell") {
    // Kartenseiten am Tor stehen nicht auf der Platte und gehen damit auch
    // nicht in den Reparaturlauf (stre-T-785, Kopf von beute-pruefung.mjs).
    expected.push(...beuteErwartung(kind, key, source, { amTor }))
  } else {
    return { aspectsExpected: 0, aspectsMissing: [] }
  }

  const missing = []
  await Promise.allSettled(expected.map(async (e) => {
    if (!(await _beneosProbeInstalledFile(`${e.folder}/${e.file}`))) missing.push(e.label)
  }))
  missing.push(...torPosen)
  const gesamt = expected.length + torPosen.length

  if (missing.length > 0) {
    console.warn(`[Beneos Cloud] Post-install validation: ${kind} ${key} missing ${missing.length}/${gesamt} aspect(s):`, missing)
    try {
      ui.notifications?.warn?.(
        game.i18n.format("BENEOS.Cloud.Notification.PostInstallIncomplete", {
          kind: artText(kind, game.i18n), key, count: missing.length, total: gesamt, aspects: aspekteText(missing, game.i18n)
        })
      )
    } catch (e) { /* notifications not ready */ }
  }
  return { aspectsExpected: gesamt, aspectsMissing: missing, expected }
}

// Repair pass for the token/item/spell path. The battlemap installer has had
// one since forever (#verifyAndRepair in cloud-v2/beneos-native-installer.mjs);
// here a missing aspect was terminal and the user was told to re-install the
// whole asset by hand.
//
// The transport differs from the battlemap side: the bytes already came down
// inside the JSON response as base64, so there is nothing to re-download. What
// failed is the upload, and that is what gets retried, one file at a time
// rather than in the parallel burst of the first pass. Aspects the server
// never delivered (no image64) cannot be repaired from here and stay missing;
// that is a catalog defect, not a transfer problem.
//
// Mutates `health.aspectsMissing` in place so callers see the post-repair
// truth, and returns the number of files recovered.
async function _beneosRepairMissingAspects(kind, key, health) {
  if (!health || !Array.isArray(health.expected) || health.aspectsMissing.length === 0) return 0
  if (_beneosUsingTheForge()) return 0
  const stillMissing = new Set(health.aspectsMissing)
  const candidates = health.expected.filter(e => stillMissing.has(e.label))
  let repaired = 0

  for (const e of candidates) {
    // `OP-PRJ-146`: die Frage lautet "traegt der Eintrag ein Bild", nicht
    // "traegt er Bytes". Mit Adressen ist `image64` immer null, und die alte
    // Form haette hier JEDE Datei uebersprungen und dabei "nichts zu
    // reparieren" gemeldet.
    if (!_beneosBildDa(e.data)) continue // server never sent it
    try {
      const file = await _beneosBildDatei(e.data, `${kind} ${key} ${e.label} (repair)`)
      if (!file) continue
      const up = await _beneosSafeUpload(e.folder, file, `${kind} ${key} ${e.label} (repair)`)
      if (!up?.path) continue
      if (!(await _beneosProbeInstalledFile(`${e.folder}/${e.file}`))) continue
      stillMissing.delete(e.label)
      repaired += 1
    } catch (err) {
      console.warn(`[Beneos Cloud] Repair of ${kind} ${key} ${e.label} threw`, err)
    }
  }

  health.aspectsMissing = health.aspectsMissing.filter(l => stillMissing.has(l))
  if (repaired > 0) {
    console.warn(`[Beneos Cloud] Repair pass recovered ${repaired} aspect(s) for ${kind} ${key}; ${health.aspectsMissing.length} still missing`)
  }
  return repaired
}

// Pre-install check for creatures: does this token still need to be fetched?
//
// WHY THIS EXISTS. Releases share creatures. Installing the seven packs of the
// "Castle Ravenloft" bundle on 2026-09-18 produced 328 token file writes for
// 152 distinct files, because the creature list is deduplicated per release and
// the write path had no existence check at all. Every repeat also dragged the
// expensive world-sync behind it (full scene scan, confirm dialog, compendium
// lock cycle), which is what made the run feel slow.
//
// WHY IT RUNS BEFORE THE FETCH. The images travel as base64 INSIDE the
// get_token response. A check after the response would save disk writes and no
// bandwidth at all, which is the wrong half of the problem.
//
// WHAT COUNTS AS EVIDENCE. Only `content_signature`. NOT `updated_at`:
// incrementAssetDownloads writes to the assets row on every install by any
// customer, and the column carries ON UPDATE CURRENT_TIMESTAMP, so its
// timestamp moves without the content changing. A missing signature on either
// side is not evidence of sameness, so it installs.
//
// WHAT THE FILE PROBE EXPECTS. Exactly the paths the registry recorded for this
// creature, not the naming convention. A creature whose catalog entry never
// shipped a top-down has `topDown: null`, and demanding the file anyway would
// re-download it on every single run forever. The signature already guarantees
// the cloud side has not changed since; when the catalog gets its top-down, the
// signature changes with it and this returns true again.
//
// The journal image is found by suffix: the registry keeps the journal document
// id but not its image path, so the directory listing supplies the name and the
// HEAD probe then judges the file like any other.
//
// THE KEY IS RESOLVED AGAINST THE CATALOG FIRST. Map packs reference their
// creatures as "NNN_name" while the catalog knows them as "NNN-name" (found
// 2026-08-03), and the registry is written under the catalog spelling. Matching
// the requested spelling against the registry would find nothing and install
// every scene-referenced creature again on every run, which is the exact case
// this check exists for.
//
// EVERY UNCERTAIN ANSWER INSTALLS. Skipping wrongly means a customer silently
// does not get a file, and there is no surface that offers them a forced
// reinstall; installing wrongly costs one transfer. The two errors are not
// worth the same, so every branch below that cannot prove sameness returns
// true. That covers: no catalog entry, no signature on either side, a variant
// count the catalog did not state, an unreadable folder, and The Forge, where
// assets live behind a foreign asset-library prefix and a probe of
// "beneos_assets/..." proves nothing either way.
//
// `weltActorNoetig` is set by the canvas-drop path: that one needs a WORLD
// actor, which the compendium check does not cover.
async function _beneosKreaturBrauchtInstallation(tokenKey, { weltActorNoetig = false } = {}) {
  if (!tokenKey) return { install: true, grund: "no key" }
  const cloud = game.beneos?.cloud
  if (!cloud) return { install: true, grund: "cloud not ready" }
  if (_beneosUsingTheForge()) return { install: true, grund: "on The Forge, cannot prove the files are there" }

  const katalogKey = cloud._beneosFindCloudAsset?.(cloud.availableContent?.tokens, tokenKey)?.key || tokenKey
  // The key goes into a file path below. It comes from a server response, so it
  // is checked against the character set the catalog actually uses instead of
  // being trusted.
  if (!/^[A-Za-z0-9_-]+$/.test(String(katalogKey))) {
    return { install: true, grund: "key is not a plain catalog key" }
  }
  const wanted = String(katalogKey).toLowerCase()
  const varianten = Object.values(BeneosUtility.beneosTokens || {})
    .filter(t => String(t?.tokenKey || "").toLowerCase() === wanted)
  if (varianten.length === 0) return { install: true, grund: "not installed" }

  const sollHash = cloud.getTokenHash?.(katalogKey) || ""
  const istHash = BeneosUtility.getTokenInstallHash(katalogKey) || ""
  if (!sollHash || !istHash) return { install: true, grund: "no signature to compare" }
  if (sollHash !== istHash) return { install: true, grund: "content signature differs" }

  // The variant count is the only guard against a run that died halfway through
  // a multi-variant creature: the registry entries written before the abort
  // carry a valid signature and would otherwise read as complete. A catalog
  // that does not state a count therefore does not license a skip.
  const sollVarianten = Number(cloud.getTokenVariantCount?.(katalogKey)) || 0
  if (sollVarianten <= 0) return { install: true, grund: "catalog states no variant count" }
  if (varianten.length !== sollVarianten) {
    return { install: true, grund: `${varianten.length} variant(s) local, ${sollVarianten} in catalog` }
  }

  if (!BeneosUtility.isTokenLoaded(katalogKey)) return { install: true, grund: "compendium entry gone" }

  if (weltActorNoetig) {
    const weltActor = game.actors?.find(a => {
      const flag = a.getFlag("world", "beneos")
      return String(flag?.tokenKey || "").toLowerCase() === wanted
    })
    if (!weltActor) return { install: true, grund: "no world actor for the pending drop" }
  }

  const folder = varianten[0]?.folder || `beneos_assets/cloud/tokens/${katalogKey}`
  let namen
  try {
    const listing = await foundry.applications.apps.FilePicker.implementation.browse("data", folder)
    namen = (listing?.files || []).map(p => {
      const bare = String(p).split("?")[0]
      let leaf = bare.substring(bare.lastIndexOf("/") + 1)
      try { leaf = decodeURIComponent(leaf) } catch (e) { /* already decoded */ }
      return leaf
    })
  } catch (err) {
    return { install: true, grund: "asset folder unreadable" }
  }

  // The listing only says a NAME is there. It is not proof of a file: the
  // uninstaller does not delete, it overwrites with a one-byte placeholder that
  // a name comparison waves through. _beneosProbeInstalledFile is the probe the
  // rest of this file already uses against exactly that, and against an HTML
  // error page served in place of the asset.
  const leafOf = (p) => {
    const bare = String(p || "").split("?")[0]
    return bare.substring(bare.lastIndexOf("/") + 1)
  }
  // EINE TORADRESSE LIEGT NICHT AUF DER PLATTE, und ihr Blattname auch nicht.
  //
  // Ohne diesen Schnitt faellt im Streambetrieb JEDE Kreatur in
  // `{ install: true, grund: "file missing: ...-1-token.webp" }`, weil der
  // Zwischenspeicher dort eine Toradresse traegt und die Verzeichnisliste
  // ihren Namen nie nennt. Damit waere die einzige Bremse gegen das
  // Wiederinstallieren geteilter Kreaturen aus, also genau der Fall, den der
  // Kopf dieser Funktion als ihren Existenzgrund nennt. Die Folge je
  // Kartenpaket: `get_token` fuer jede Kreatur erneut, Avatar und Journalbild
  // erneut geschrieben, Erwerbszaehler am Server erneut erhoeht.
  //
  // Derselbe Schnitt wie bei der ASPECTS-Liste in
  // `_beneosValidateInstalledAsset()`: nicht die Einstellung entscheidet,
  // sondern die FORM DER ADRESSE. Eine Welt kann gemischt sein, und dann steht
  // bei einer Kreatur eine Toradresse und bei der daneben ein Pfad.
  const zuPruefen = []
  for (const v of varianten) {
    for (const pfad of [v?.token, v?.avatar, v?.topDown]) {
      if (!pfad) continue
      if (_beneosAdressForm(pfad) === "tor") continue
      const leaf = leafOf(pfad)
      if (!namen.includes(leaf)) return { install: true, grund: `file missing: ${leaf}` }
      zuPruefen.push(leaf)
    }
    const journalSuffix = `-${v?.number}-journal.webp`.toLowerCase()
    const journalLeaf = namen.find(n => n.toLowerCase().endsWith(journalSuffix))
    if (!journalLeaf) return { install: true, grund: `journal image missing for variant ${v?.number}` }
    zuPruefen.push(journalLeaf)
  }

  const proben = await Promise.all(zuPruefen.map(async leaf => ({
    leaf, ok: await _beneosProbeInstalledFile(`${folder}/${leaf}`)
  })))
  const kaputt = proben.find(p => !p.ok)
  if (kaputt) return { install: true, grund: `file unusable: ${kaputt.leaf}` }

  return { install: false, grund: "identical" }
}

// Telemetry is never allowed to break an install, so the call is wrapped.
function _beneosTrackAssetInstallError(kind, key, health) {
  try { BeneosAnalytics.trackAssetInstallError(kind, key, health) } catch (_) { /* swallow */ }
}

// Compendium UI refresh helper. After a fresh import the open compendium
// window kept showing the stale index (newly imported actors were absent
// until the user closed and reopened the pack). Force a fresh index and
// re-render every Application instance attached to the pack.
async function _beneosRefreshOpenPackWindows(pack) {
  if (!pack) return
  try { await pack.getIndex({ force: true }) } catch (e) { /* getIndex variations across foundry versions */ }
  const apps = pack.apps || []
  for (const app of apps) {
    try { await app.render(false) } catch (e) { /* per-app render failed */ }
  }
}

// A refused import, put into words the user can act on. The server answers a
// refusal with `reason: "loyalty" | "tier"`. An asset with `published = 0`
// comes back as 403 with `information: "Asset not published"` and no reason
// until clou-T-845 adds `reason: "not_published"`; nichtVeroeffentlicht()
// takes both (MO-133). Any other answer without a reason keeps the previous
// generic wording.
//
// Until 2026-08-24 every refusal produced the same "Error importing token"
// regardless of cause, so a supporter who ran into a reward from a month they
// were not subscribed in had no way to tell that apart from a real fault. `kind`
// is "Token" | "Item" | "Spell" and matches the ImportError* key suffix.
// OP-PRJ-190 Stufe 1, 2026-11-06: der Name des Inhalts gehoert in jede
// Absage. Gemessen vorher: eine abgelehnte Kreatur meldete nur "Error importing
// token from Beneos Cloud.", und wer zehn Kreaturen auf einmal installiert,
// erfaehrt daraus nicht, welche fehlt. Der Zusatz haengt an EINEM Textbaustein
// und gilt deshalb fuer alle Absagegruende zugleich.
function _beneosRefusalMessage(kind, data, key = "") {
  const reason = String(data?.reason || "")
  let text
  if (nichtVeroeffentlicht(data)) text = game.i18n.localize("BENEOS.Cloud.Notification.RefusedNotPublished")
  // MO-140: 503 reason temporary (clou-T-858) is a passing server fault, not a
  // refusal of this asset; it used to read "Error importing token".
  else if (antwortLage(data) === "voruebergehend") text = game.i18n.localize("BENEOS.Cloud.Notification.LoginServerOffline")
  else if (reason === "loyalty") text = game.i18n.localize("BENEOS.Cloud.Notification.RefusedLoyalty")
  else if (reason === "tier") text = game.i18n.localize("BENEOS.Cloud.Notification.RefusedTier")
  else text = game.i18n.localize(`BENEOS.Cloud.Notification.ImportError${kind}`)
  if (!key) return text
  return `${text} ${game.i18n.format("BENEOS.Cloud.Notification.RefusedWhich", { name: key })}`
}

// Server-side asset-aspect manifest consumer. The cloud now ships a
// `_metadata.aspectsMissing` list per get_token/get_item/get_spell
// response — assets the server knows are not available on its storage.
// We surface that pre-install so the user understands the lack of disk
// presence isn't a local failure. Defensive: when the server hasn't
// been deployed yet, `_metadata` is undefined and we skip silently.
function _beneosReportCloudMetadata(kind, key, payload) {
  const metadata = payload?._metadata
  if (!metadata) return
  const missing = Array.isArray(metadata.aspectsMissing) ? metadata.aspectsMissing : []
  if (missing.length === 0) return
  console.warn(`[Beneos Cloud] Server reports ${missing.length} missing aspect(s) for ${kind} ${key}:`, missing)
  try {
    ui.notifications?.warn?.(
      game.i18n.format("BENEOS.Cloud.Notification.ServerMissingAspects", {
        kind: artText(kind, game.i18n), key, count: missing.length, aspects: aspekteText(missing, game.i18n)
      })
    )
  } catch (e) { /* notifications not ready */ }
}

export class BeneosCloudSettings extends FormApplication {
  async render() {
    if (!game.beneos?.cloud) return
    // Confirm before disconnect — the Foundry-Settings menu entry
    // looks like "Manage Account" but actually triggers a logout when
    // already signed in. The dialog makes the destructive intent
    // explicit instead of relying on the user reading the label.
    const DialogV2 = foundry?.applications?.api?.DialogV2
    let proceed = true
    if (DialogV2?.confirm) {
      try {
        proceed = await DialogV2.confirm({
          window: { title: game.i18n.localize("BENEOS.Cloud.Disconnect.ConfirmTitle") },
          content: `<p>${game.i18n.localize("BENEOS.Cloud.Disconnect.ConfirmContent")}</p>`,
          yes: { label: game.i18n.localize("BENEOS.Cloud.Disconnect.ConfirmYes") },
          no:  { label: game.i18n.localize("BENEOS.Cloud.Disconnect.ConfirmNo") },
          rejectClose: false
        })
      } catch (e) {
        proceed = false
      }
    }
    if (proceed) await game.beneos.cloud.disconnect()
  }
}

// Wave B-9-fix-68: single state-aware settings menu. Foundry's
// game.settings.registerMenu() instantiates the registered class on
// click; we dispatch from there based on the live login state instead
// of registering two conditional menus at module init (which couldn't
// react to runtime state changes without a reload).
export class BeneosCloudAccountMenu extends FormApplication {
  render(force, options) {
    const cloud = game.beneos?.cloud
    if (cloud?.isLoggedIn?.()) {
      return new BeneosCloudSettings().render(force, options)
    }
    return new BeneosCloudLogin().render(force, options)
  }
}

// Maintenance entry registered as a Foundry Settings-Menu. On click,
// scans the Beneos compendiums (actors / items / spells / journals) for
// orphan entries — those without a folder, with missing local asset
// files, or with no matching world actor — and lets the GM pick which
// to delete. Uses a one-shot DialogV2 instead of a full FormApplication
// since the UX is "scan + confirm + done".
export class BeneosOrphanCleanupMenu extends FormApplication {
  async render() {
    const cloud = game.beneos?.cloud
    if (!cloud) {
      ui.notifications?.warn?.(game.i18n.localize("BENEOS.Cloud.Notification.NotReady"))
      return this
    }
    try {
      await cloud.runOrphanCleanup()
    } catch (err) {
      console.error("[Beneos Cloud] OrphanCleanup failed", err)
      ui.notifications?.error?.(game.i18n.format("BENEOS.Cleanup.Failed", { error: err?.message || game.i18n.localize("BENEOS.Cloud.Notification.UnknownError") }))
    }
    return this
  }
}

// Manual ZIP-import entry registered as a Foundry Settings-Menu (bottom of the
// Beneos settings). On click it opens a local file dialog to pick a release ZIP
// and installs it 1:1 like a cloud install. The importer (+ its fflate ZIP lib)
// is loaded lazily on first use so it costs nothing at startup.
//
// Extends ApplicationV2 (not the deprecated V1 FormApplication) so clicking the
// menu doesn't log a V1-framework deprecation. It never renders a window —
// render() just runs the action and returns.
export class BeneosManualZipImportMenu extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = { id: "beneos-manual-zip-import", tag: "div" }
  async render() {
    try {
      const { BeneosZipImporter } = await import("./cloud-v2/beneos-zip-importer.mjs")
      await BeneosZipImporter.pickAndImport()
    } catch (err) {
      console.error("[Beneos] Manual ZIP import failed", err)
      ui.notifications?.error?.(game.i18n.format("BENEOS.Settings.ManualZipImport.Failed", { error: err?.message || game.i18n.localize("BENEOS.Cloud.Notification.UnknownError") }))
    }
    return this
  }
}

// MO-190: every sign-in dialog opens at this fixed width. DialogV2.wait() sets no width, so
// Foundry sized these windows to their content; the resend confirmation then collapsed to its
// minimum, the address broke after every character and the footer pushed "Yes" out of view.
// Keep it equal to max-width of .beneos-cloud-login-dialog in css/beneos-cloud.css.
// Clamped to the viewport here because Foundry v13 clamps a fixed width only against the CSS
// max-width, never against the window, and a narrow window would cut the dialog off.
const LOGIN_DIALOG_WIDTH = 360
const loginDialogPosition = () => ({ width: Math.min(LOGIN_DIALOG_WIDTH, document.documentElement.clientWidth) })

export class BeneosCloudLogin extends FormApplication {

  /********************************************************************************** */
  constructor(origin = null) {
    super()
    this.requestOrigin = origin
    this.noWorldImport = false
  }

  /********************************************************************************** */
  // Recall the last successfully-used login email (this machine only). Stored
  // base64-obfuscated; returns "" on any miss/corruption so the field just
  // starts empty.
  recallLoginEmail() {
    try {
      const raw = game.settings.get(BeneosUtility.moduleID(), "beneos-cloud-last-email") || ""
      if (!raw) return ""
      return decodeURIComponent(escape(atob(raw)))
    } catch (_) {
      return ""
    }
  }

  // Persist the email after a successful login so the next login can pre-fill
  // it. Client scope -> stays in this browser's localStorage, never leaves the
  // machine. Base64 is light obfuscation (not encryption) so a casual glance at
  // localStorage doesn't expose the address. Non-fatal on failure.
  async rememberLoginEmail(email) {
    try {
      const v = (email || "").trim()
      const enc = v ? btoa(unescape(encodeURIComponent(v))) : ""
      await game.settings.set(BeneosUtility.moduleID(), "beneos-cloud-last-email", enc)
    } catch (_) {
      /* storing the prefill hint must never block login */
    }
  }

  async loginDialog(prefillEmail = null) {

    // Pre-fill the email field with the last address that logged in on this
    // machine (recovers gracefully from an accidental logout; the OTP code is
    // still required, so this is convenience, not an auth bypass). The field
    // stays editable, which doubles as the "use a different email" reset.
    // "Check email" in the unknown-address question passes the address the user
    // just typed, so they correct it instead of typing it again.
    const savedEmail = prefillEmail || this.recallLoginEmail()
    let content = await foundry.applications.handlebars.renderTemplate("modules/beneos-module/templates/beneos-cloud-login.html", { email: savedEmail })

    // Wave B-9-fix-57: rejectClose: false so closing via the X header
    // button resolves with null (matches Cancel) instead of throwing.
    // Wrapped in try/catch as a belt-and-braces in case a future Foundry
    // patch flips the default back. Either way → no error toast on close.
    let dialogContext = null
    try {
      dialogContext = await foundry.applications.api.DialogV2.wait({
        window: { title: game.i18n.localize("BENEOS.Cloud.Login.WindowTitle") },
        // Wave B-5c/B-5d: scope V2 styling onto the login dialog so it matches the
        // unified-window look (gold accent, dark surfaces, compact form) instead
        // of Foundry's default Dialog chrome.
        classes: ["dialog", "app", "window-app", "beneos-cloud-app", "beneos-cloud-login-dialog"],
        position: loginDialogPosition(),
        content,
        rejectClose: false,
        buttons: [{
          action: "connect",
          label: game.i18n.localize("BENEOS.Cloud.ConnectAccount.ButtonLabel"),
          default: true,
          callback: (event, button, dialog) => {
            // Passwordless: email only. We email a one-time code (login for existing
            // accounts, registration for new ones), then verify it in connectWithCode().
            const emailEl = button.form.elements.email
            return { mode: "otp", action: "login", email: emailEl ? emailEl.value : "" }
          },
        }, {
          // Same email + code flow. Until 2026-10-29 "create" skipped the
          // unknown-address question and sent straight away; now it asks like
          // "Login" does, because a mistyped address made a second account just
          // as easily from this button.
          action: "create",
          label: game.i18n.localize("BENEOS.Cloud.ConnectAccount.CreateAccountButton"),
          callback: (event, button, dialog) => {
            const emailEl = button.form.elements.email
            return { mode: "otp", action: "create", email: emailEl ? emailEl.value : "" }
          },
        }, {
          action: "cancel",
          label: game.i18n.localize("BENEOS.Cloud.Login.Cancel"),
          callback: (event, button, dialog) => {
            return null
          }
        }],
        actions: {
        },
        render: (event, dialog) => { }
      })
    } catch (e) {
      // Treat any close-related rejection the same as a Cancel.
      dialogContext = null
    }

    return dialogContext
  }

  /********************************************************************************** */
  async loginRequest(loginData = null, prefillEmail = null) {

    if (!game.user.isGM) return;

    // Do we have already a UserID ?
    let userId = game.settings.get(BeneosUtility.moduleID(), "beneos-cloud-foundry-id")
    if (!userId || userId == '') {
      userId = foundry.utils.randomID(32)
    }

    if (loginData == null || typeof loginData === 'boolean') {
      // If we don't have login data, we need to ask the user
      BeneosUtility.debugMessage("No login data, asking user")
      // Show the login dialog
      loginData = await this.loginDialog(prefillEmail)
      // Wave B-9-fix-57 → fix-62: silent on Cancel / X / Esc. V13's
      // DialogV2._onSubmit (api/dialog.mjs:242) does
      //   result = (await callback?.()) ?? button.action
      // so a callback returning null falls back to the action name
      // string ("cancel"). That string is truthy and used to slip past
      // the old `if (!loginData) return` guard, which is what surfaced
      // the red "check credentials" error on a plain Cancel click.
      // Treating any non-object return as dismissal covers null,
      // undefined, and the action-name string in one rule.
      if (!loginData || typeof loginData !== "object") return
    }

    // Passwordless only: the dialog returns { mode: "otp" } for both buttons, so
    // this hands off to the one-time-code flow. Any other object ends here silently.
    if (loginData.mode === "otp") {
      return this.connectWithCode((loginData.email || "").trim(), userId)
    }
  }

  /********************************************************************************** */
  // Fix #E7: every URL building site below wraps dynamic segments
  // (foundryId, tokenKey, itemKey, spellKey, filename) in encodeURIComponent.
  // For alphanumeric keys this is a no-op; for keys containing & + space # it
  // makes the request well-formed where it would previously have been rejected
  // by the server.
  pollForAccess(userId) {
    // Poll the index.php for the access_token
    let self = this
    self.nb_wait = 0;
    this.foundryId = userId;
    let requestOrigin = this.requestOrigin

    let pollInterval = setInterval(function () {
      // MO-064: die Kennung reist im Rumpf, nicht in der Adresse.
      const { url, init } = foundryManagerAnfrage(BeneosUtility.cloudBase(), { check: 1 }, userId, { init: { credentials: 'same-origin' } })
      // Fix #A4 / Wave B-5d-Hotfix: HTTP-status check + .catch() so server
      // errors and network failures during polling don't loop silently for
      // 30 seconds. Polling stops on the first hard error.
      fetch(url, init)
        .then(response => {
          if (!response.ok) {
            clearInterval(pollInterval)
            console.error(`BENEOS Cloud poll HTTP ${response.status} ${response.statusText}`)
            ui.notifications.error(game.i18n.format("BENEOS.Cloud.Notification.LoginHttpError", { status: response.status }))
            throw new Error(`HTTP ${response.status}`)
          }
          return response.json()
        })
        .then(async data => {
          self.nb_wait++;
          if (self.nb_wait > 30) {
            clearInterval(pollInterval)
            ui.notifications.warn(game.i18n.localize("BENEOS.Cloud.Notification.LoginTimeout"))
          }
          BeneosUtility.debugMessage("Fecth response:", data)
          if (data.result == 'OK') {
            clearInterval(pollInterval)
            // Wave B-9-fix-66: Beneos runs two separate Patreon
            // campaigns — "Beneos Battlemaps" and "Beneos Tokens /
            // Spells / Loot". Users from one Patreon can't access the
            // other's content but frequently confuse the two on
            // Discord. We need the server to expose which campaign(s)
            // the authenticated user belongs to so the install path
            // can warn before a futile cloud roundtrip. Until that
            // server-side change ships, log the FULL poll response so
            // we can see exactly which fields the back-end returns
            // today — `patreon_status` is currently the only signal
            // the module reads. After the user shares this log we'll
            // wire up the campaign-distinction check.
            BeneosUtility.debugMessage("[Beneos Cloud] Poll response keys:", Object.keys(data))
            BeneosUtility.debugMessage("[Beneos Cloud] Full payload (excluding sensitive):", {
              ...data,
              // Strip any token-looking fields if they ever appear.
              access_token: data.access_token ? "<redacted>" : undefined
            })
            // MO-142: the epoch moves before the first write, so a binding check sent
            // before this sign-in cannot sign the world out while it is still writing.
            game.beneos.cloud.anmeldungBeginnt()
            await game.settings.set(BeneosUtility.moduleID(), "beneos-cloud-foundry-id", userId)
            // MO-045: this world's own sign-in, a switch of account is wanted here.
            await game.beneos.cloud.uebernehmeKontoRef(data, { eigeneAnmeldung: true })
            // MO-046: signed in again, a later loss of the binding is reported again.
            await game.beneos.cloud.vergissAnmeldungVerloren()
            await game.settings.set(BeneosUtility.moduleID(), "beneos-cloud-patreon-status", data.patreon_status)
            // Persist per-campaign Patreon membership so the patron-aware
            // UI survives a Foundry restart without requiring a re-login.
            // Falls back to `false` when the server hasn't sent the field
            // (e.g. legacy responses) — strict "true only when explicitly
            // confirmed" semantics match the "in dubio gate" memory rule.
            await game.settings.set(BeneosUtility.moduleID(), "beneos-cloud-token-patron", !!data.token_patron)
            await game.settings.set(BeneosUtility.moduleID(), "beneos-cloud-battlemap-patron", !!data.battlemap_patron)
            // Stash the raw login response on the cloud singleton so the
            // campaign-check helper can read fields like token_patron /
            // battlemap_patron / campaigns in the same session.
            game.beneos.cloud.lastLoginPayload = data
            game.beneos.cloud.setLoginStatus(true)
            // MO-177: a sign-in by hand also ends a world-start attempt that is still open.
            game.beneos.cloud._anmeldungEntscheiden?.(true)
            // F7: re-point the ScenePacker session + drop stale caches so the
            // re-render below shows unlocked install buttons without a reload.
            game.beneos.cloud.refreshCloudBrowseSession()
            // MO-150: a world in streaming mode without a stream key gets it now,
            // not at the next reload. Not awaited: the sign-in does not wait for
            // the gate. A new key also reloads the release list of an open cloud
            // window, which until then came from the cloud.
            globalThis.BeneosStream?.schluesselNachAnmeldung?.()
              .then((neu) => { if (neu) game.beneos.cloudWindowV2?.releasesNeuLaden?.() })
              // No error text: it can carry an address with the key.
              .catch(() => console.warn("Beneos Stream | Schluessel nach der Anmeldung nicht geholt"))
            ui.notifications.info(game.i18n.localize("BENEOS.Cloud.Notification.Connected"))
            // Fix #B-5d / Issue #A5: no more `window.location.reload()`. Refresh the
            // available-content map and re-render the open search-engine in place.
            // V2 (BeneosCloudWindowV2) supports partial part-renders; V1 keeps the
            // legacy close-and-reopen because the v1 Dialog has no partial-render.
            await game.beneos.cloud.checkAvailableContent()
            const v2 = game.beneos.cloudWindowV2
            if (v2) {
              v2.render({ parts: ["home", "sidebar", "results", "footer"] })
            }
          }
        })
        .catch(err => {
          if (err && String(err.message).startsWith("HTTP ")) return
          clearInterval(pollInterval)
          console.error("BENEOS Cloud poll network error:", err)
          ui.notifications.error(game.i18n.localize("BENEOS.Cloud.Notification.LoginNetworkError"))
        })
    }, 1000)
  }

  /********************************************************************************** */
  // Passwordless login (steps 1 + 2): ask the Cloud to email a one-time code, then
  // verify it. On success it hands off to pollForAccess(), which handles login state,
  // settings and the V2 re-render.
  async connectWithCode(email, userId) {
    if (!game.user.isGM) return
    if (!email || !email.trim()) {
      ui.notifications.warn(game.i18n.localize("BENEOS.Cloud.Notification.LoginIncomplete"))
      return
    }
    email = email.trim()

    // Step 1: request a code (shared with the in-dialog "resend" button). Never with
    // confirmCreate on the first try: the server answers new_account for an unknown
    // address, and that is the moment to ask. This holds for the "Create account"
    // button too; a typo there forked a customer's identity away from their
    // Patreon/shop entitlements just as easily, and they then found nothing they paid for.
    // tick-T-050: with otpv=3 the server never answers new_account here, it asks
    // at verify instead (see cloud-login-code.mjs). An older server still asks here.
    let first = await this.requestCode(email, userId, false)
    let confirmed = false
    if (first.status === 'new_account') {
      const choice = await this.confirmNewAccountDialog(email)
      if (choice === "check") return this.loginRequest(null, email)
      if (choice !== "create") return
      confirmed = true
      first = await this.requestCode(email, userId, true)
    }
    if (first.status !== 'ok') return
    ui.notifications.info(game.i18n.localize("BENEOS.Cloud.Notification.CodeSent"))

    // A code can still bounce after the server accepted the send. Poll the delivery
    // status once, shortly after, and warn the user if the address is undeliverable.
    this.scheduleDeliveryCheck(email)

    // Step 2: collect the code (with live TTL, resend + help) and verify it.
    const codeData = await this.codeDialog(email, userId, first.ttl)
    // User decided the address was wrong: restart at the email step with it filled in.
    if (codeData && codeData.changeEmail) { return this.loginRequest(null, email) }
    if (!codeData || typeof codeData !== "object" || !codeData.code?.trim()) return
    const code = codeData.code.trim()

    // stre-T-135: the Cloud checks a revoked foundry id BEFORE it consumes the
    // code, so the one retry with a fresh id still has a valid code.
    // tick-T-050: an unknown address answers new_account and keeps the code; after
    // "create" the same code goes again with confirmCreate=1.
    // tick-T-151: built per address and code, so the account-email step reuses it.
    const sendeFuer = (email, code) => async (kennung, mitBestaetigung) => {
      const verify = pruefAbruf(BeneosUtility.cloudBase(), email, code, kennung, mitBestaetigung)
      const resp = await fetch(verify.url, verify.init)
      game.beneos?.cloud?.markServerStatus?.(resp, null)
      if (!resp.ok) {
        ui.notifications.error(game.i18n.format("BENEOS.Cloud.Notification.LoginHttpError", { status: resp.status }))
        return { result: "http" }
      }
      return resp.json()
    }
    const sende = sendeFuer(email, code)
    try {
      const { daten: data, kennung, wahl } = await pruefenMitRueckfrage(sende, userId, () => foundry.utils.randomID(32), () => this.confirmNewAccountDialog(email), confirmed)
      const ausgang = ausgangNachPruefung(data, wahl)
      if (ausgang === "http" || ausgang === "still") return
      if (ausgang === "zurueck") return this.loginRequest(null, email)
      if (ausgang === "anmelden") {
        // Remember the verified address (this machine only) for next time.
        this.rememberLoginEmail(email)
        this.pollForAccess(kennung)
      } else if (ausgang === "kontoadresse") {
        // tick-T-151: not the account's own address. The server already sent a
        // code to the account email; ask for that email and code, never request.
        await this.anmeldenMitKontoCode(sendeFuer, kennung, data)
      } else {
        // MO-049: the server consumes the code before it creates the account and binds
        // this world, so a failure there must not read "invalid code". The machine field
        // code picks the notice; the English server text only goes to the console.
        console.warn(`BENEOS Cloud | sign-in code refused (${data?.code || "no code"}): ${data?.information || "no detail"}`)
        ui.notifications.error(game.i18n.localize(otpFehlerSchluessel(data)))
      }
    } catch (err) {
      game.beneos?.cloud?.markServerStatus?.(null, err)
      console.error("BENEOS Cloud OTP verify error:", err)
      ui.notifications.error(game.i18n.localize("BENEOS.Cloud.Notification.LoginServerOffline"))
    }
  }

  /********************************************************************************** */
  // tick-T-151: the server refused the address with patreon-email-mismatch and sent a
  // code to the account's own email, which the answer does not name. The customer
  // types that email and code here. No code is requested in this step: a request
  // for the account email would replace the code the server just sent.
  // `sendeFuer(email, code)` builds the verify call of connectWithCode.
  async anmeldenMitKontoCode(sendeFuer, kennung, abgelehnt) {
    const pruefe = (mail, kode, k) => pruefenMitRueckfrage(sendeFuer(mail, kode), k, () => foundry.utils.randomID(32), () => this.confirmNewAccountDialog(mail), false)
    const r = await anmeldenMitKontoadresse(pruefe, () => this.kontoCodeDialog(), kennung)
    if (r.status === "geschlossen") {
      ui.notifications.warn(game.i18n.localize(otpFehlerSchluessel(abgelehnt)))
      return
    }
    if (r.status === "erschoepft") {
      ui.notifications.error(game.i18n.localize("BENEOS.Cloud.Notification.SignInFailed"))
      return
    }
    const ausgang = ausgangNachPruefung(r.daten, r.wahl)
    if (ausgang === "http" || ausgang === "still") return
    if (ausgang === "zurueck") return this.loginRequest(null, r.email)
    if (ausgang === "anmelden") {
      this.rememberLoginEmail(r.email)
      this.pollForAccess(r.kennung)
      return
    }
    console.warn(`BENEOS Cloud | account code refused (${r.daten?.code || "no code"}): ${r.daten?.information || "no detail"}`)
    ui.notifications.error(game.i18n.localize(otpFehlerSchluessel(r.daten)))
  }

  /********************************************************************************** */
  // tick-T-151: asks for the account email and the code the server sent there.
  // Returns { email, code } or null (closed). A second round shows the same hint
  // with empty fields.
  async kontoCodeDialog() {
    const content = `<section class="bc-login-form">
      <p class="bc-login-form__hint">${game.i18n.localize("BENEOS.Cloud.AccountCode.Hint")}</p>
      <div class="bc-login-form__field">
        <label for="bc-account-email" class="bc-login-form__label">${game.i18n.localize("BENEOS.Cloud.AccountCode.EmailLabel")}</label>
        <input type="email" id="bc-account-email" name="accountEmail" autocomplete="email" class="bc-login-form__input" />
      </div>
      <div class="bc-login-form__field">
        <label for="bc-account-code" class="bc-login-form__label">${game.i18n.localize("BENEOS.Cloud.AccountCode.CodeLabel")}</label>
        <input type="text" id="bc-account-code" name="accountCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" class="bc-login-form__input" />
      </div>
    </section>`
    let result = null
    try {
      result = await foundry.applications.api.DialogV2.wait({
        window: { title: game.i18n.localize("BENEOS.Cloud.AccountCode.Title") },
        classes: ["dialog", "app", "window-app", "beneos-cloud-app", "beneos-cloud-login-dialog"],
        content,
        rejectClose: false,
        buttons: [{
          action: "submit",
          label: game.i18n.localize("BENEOS.Cloud.AccountCode.Submit"),
          default: true,
          callback: (event, button) => ({
            email: button.form.elements.accountEmail?.value ?? "",
            code: button.form.elements.accountCode?.value ?? "",
          })
        }, {
          action: "cancel",
          label: game.i18n.localize("BENEOS.Cloud.Login.Cancel"),
          callback: () => null
        }]
      })
    } catch (_e) {
      result = null
    }
    return (result && typeof result === "object") ? result : null
  }

  /********************************************************************************** */
  // Requests an OTP for an email. Used both for the initial send and the resend button,
  // so the rate limit, suppression and TTL handling live in one place. Returns a small
  // status object; only emits notifications for the failure cases the caller shares.
  // @returns {Promise<{status:'ok'|'new_account'|'rate_limited'|'undeliverable'|'error', ttl:number, retryAfter:number}>}
  async requestCode(email, userId, confirmCreate = false) {
    // otpv marks which responses this client understands (cloud-login-code.mjs).
    // The server keeps legacy behavior for clients that omit it, so the hardened
    // endpoint is safe to deploy before this module ships.
    // stre-T-494: every field goes in the POST body, none in the address (cloud-login-code.mjs).
    const anfrage = anfrageAbruf(BeneosUtility.cloudBase(), email, userId, confirmCreate)
    try {
      const resp = await fetch(anfrage.url, anfrage.init)
      game.beneos?.cloud?.markServerStatus?.(resp, null)
      if (!resp.ok) {
        if (resp.status >= 500) ui.notifications.error(game.i18n.localize("BENEOS.Cloud.Notification.LoginServerOffline"))
        else ui.notifications.error(game.i18n.format("BENEOS.Cloud.Notification.LoginHttpError", { status: resp.status }))
        return { status: 'error', ttl: 0, retryAfter: 0 }
      }
      // new_account carries no notification: the caller decides whether to confirm.
      const { meldung, ...stufe } = anfrageStufe(await resp.json())
      // Key spelled out so the language bench sees the {seconds} placeholder filled.
      if (stufe.status === 'rate_limited') ui.notifications.warn(game.i18n.format("BENEOS.Cloud.Notification.CodeRateLimited", { seconds: stufe.retryAfter }))
      else if (meldung) ui.notifications.error(game.i18n.localize(meldung))
      return stufe
    } catch (err) {
      game.beneos?.cloud?.markServerStatus?.(null, err)
      console.error("BENEOS Cloud OTP request error:", err)
      ui.notifications.error(game.i18n.localize("BENEOS.Cloud.Notification.LoginServerOffline"))
      return { status: 'error', ttl: 0, retryAfter: 0 }
    }
  }

  /********************************************************************************** */
  // One-shot, delayed delivery-status poll. If the address hard-bounced / was blocked,
  // tell the user plainly instead of leaving them waiting for a code that never arrives.
  scheduleDeliveryCheck(email) {
    setTimeout(async () => {
      try {
        const status = anmeldeAnfrage(BeneosUtility.cloudBase(), "foundry-otp-status.php", { email })
        const resp = await fetch(status.url, status.init)
        if (!resp.ok) return
        const data = await resp.json()
        if (data.result === 'OK' && data.deliverable === false) {
          ui.notifications.error(game.i18n.localize("BENEOS.Cloud.Notification.CodeUndeliverable"))
        }
      } catch (err) {
        // Best-effort only; never block login on the status probe.
      }
    }, 6000)
  }

  /********************************************************************************** */
  // The address is unknown to the cloud. The big onboarding pitfall is a typo or a second
  // address that forks identity away from the user's Patreon / shop email: the customer
  // then sits in an empty account and believes their content is gone. So the safe answer
  // is the default ("check", back to the login form with the address filled in), and
  // creating stays a deliberate second click. Returns "check", "create" or null (closed).
  async confirmNewAccountDialog(email) {
    const safeEmail = String(email).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
    const content = `<section class="bc-login-form">
      <p class="bc-login-form__hint">${game.i18n.format("BENEOS.Cloud.ConnectAccount.NewAccountConfirmBody", { email: `<strong>${safeEmail}</strong>` })}</p>
    </section>`
    let result = null
    try {
      result = await foundry.applications.api.DialogV2.wait({
        window: { title: game.i18n.localize("BENEOS.Cloud.ConnectAccount.NewAccountConfirmTitle") },
        classes: ["dialog", "app", "window-app", "beneos-cloud-app", "beneos-cloud-login-dialog"],
        position: loginDialogPosition(),
        content,
        rejectClose: false,
        buttons: [{
          action: "check",
          label: game.i18n.localize("BENEOS.Cloud.ConnectAccount.NewAccountConfirmCheck"),
          default: true,
          callback: () => "check"
        }, {
          action: "create",
          label: game.i18n.localize("BENEOS.Cloud.ConnectAccount.NewAccountConfirmCreate"),
          callback: () => "create"
        }]
      })
    } catch (e) {
      result = null
    }
    return (result === "check" || result === "create") ? result : null
  }

  /********************************************************************************** */
  // Asked on the second+ resend: if a code never arrives, the likeliest cause is a typo
  // in the address. Shows the exact email and lets the user confirm or go back to edit it.
  // Returns "yes" (resend), "change" (edit email), or null (dismissed).
  async confirmEmailDialog(email) {
    const safeEmail = String(email).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
    const content = `<section class="bc-login-form">
      <p class="bc-login-form__hint">${game.i18n.localize("BENEOS.Cloud.ConnectAccount.ResendConfirmBody")}</p>
      <p class="bc-login-form__email">${safeEmail}</p>
    </section>`
    let result = null
    try {
      result = await foundry.applications.api.DialogV2.wait({
        window: { title: game.i18n.localize("BENEOS.Cloud.ConnectAccount.ResendConfirmTitle") },
        classes: ["dialog", "app", "window-app", "beneos-cloud-app", "beneos-cloud-login-dialog"],
        position: loginDialogPosition(),
        content,
        rejectClose: false,
        buttons: [{
          action: "yes",
          label: game.i18n.localize("BENEOS.Cloud.ConnectAccount.ResendConfirmYes"),
          default: true,
          callback: () => "yes"
        }, {
          action: "change",
          label: game.i18n.localize("BENEOS.Cloud.ConnectAccount.ResendConfirmEdit"),
          callback: () => "change"
        }]
      })
    } catch (e) {
      result = null
    }
    return result
  }

  /********************************************************************************** */
  // Second-step dialog: enter the 6-digit code. Adds a live "expires in M:SS" countdown,
  // a rate-limited "resend" button, and inline help for when no email arrives.
  async codeDialog(email, userId, ttl) {
    const RESEND_COOLDOWN = 60 // mirrors the server-side OTP_RESEND_COOLDOWN
    let expiresAt = Date.now() + (Number(ttl) || 600) * 1000
    // The first code was just sent before this dialog opened, so the resend starts
    // on cooldown. We track start + ready so the button can fill from left to right.
    let resendStartedAt = Date.now()
    let resendReadyAt = Date.now() + RESEND_COOLDOWN * 1000
    let countdownTimer = null
    let resendCount = 0          // first resend is frictionless; from the 2nd we re-check the email
    let wantsEmailChange = false // set when the user picks "change email" (button or confirm dialog)
    // tick-T-050 (E2): the address is shown from the start, so a typo is visible
    // before the first resend.
    const safeEmail = htmlSicher(email)

    const fmt = (totalSeconds) => {
      const s = Math.max(0, Math.floor(totalSeconds))
      const m = Math.floor(s / 60)
      const r = s % 60
      return `${m}:${r.toString().padStart(2, "0")}`
    }

    const content = `<section class="bc-login-form">
      <p class="bc-login-form__hint">${game.i18n.localize("BENEOS.Cloud.ConnectAccount.CodeDescription")}</p>
      <div class="bc-login-form__address">
        <p class="bc-login-form__email">${safeEmail}</p>
        <button type="button" class="bc-login-form__resend" data-bc-change-email>${game.i18n.localize("BENEOS.Cloud.ConnectAccount.ResendConfirmEdit")}</button>
      </div>
      <div class="bc-login-form__field">
        <label for="code" class="bc-login-form__label">${game.i18n.localize("BENEOS.Cloud.ConnectAccount.CodeLabel")}</label>
        <input type="text" id="code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" class="bc-login-form__input" />
      </div>
      <p class="bc-login-form__ttl" data-bc-ttl>${game.i18n.format("BENEOS.Cloud.ConnectAccount.CodeExpiresIn", { time: fmt((expiresAt - Date.now()) / 1000) })}</p>
      <button type="button" class="bc-login-form__resend is-cooling" data-bc-resend disabled>
        <span class="bc-login-form__resend-fill" data-bc-resend-fill></span>
        <span class="bc-login-form__resend-label" data-bc-resend-label>${game.i18n.localize("BENEOS.Cloud.ConnectAccount.ResendCooldown")}</span>
      </button>
      <div class="bc-login-form__help">
        <strong>${game.i18n.localize("BENEOS.Cloud.CodeHelp.Title")}</strong>
        <ul>
          <li>${game.i18n.localize("BENEOS.Cloud.CodeHelp.CheckSpam")}</li>
          <li>${game.i18n.localize("BENEOS.Cloud.CodeHelp.UsePatreonEmail")}</li>
          <li>${game.i18n.localize("BENEOS.Cloud.CodeHelp.WaitMinutes")}</li>
        </ul>
      </div>
    </section>`

    let result = null
    try {
      result = await foundry.applications.api.DialogV2.wait({
        window: { title: game.i18n.localize("BENEOS.Cloud.ConnectAccount.Title") },
        classes: ["dialog", "app", "window-app", "beneos-cloud-app", "beneos-cloud-login-dialog"],
        position: loginDialogPosition(),
        content,
        rejectClose: false,
        render: (event, dialog) => {
          const root = dialog.element
          const ttlEl = root.querySelector("[data-bc-ttl]")
          const resendBtn = root.querySelector("[data-bc-resend]")
          const fillEl = root.querySelector("[data-bc-resend-fill]")
          const labelEl = root.querySelector("[data-bc-resend-label]")

          const tick = () => {
            const now = Date.now()
            // Expiry countdown above the button.
            const remainTtl = (expiresAt - now) / 1000
            if (ttlEl) {
              ttlEl.textContent = remainTtl > 0
                ? game.i18n.format("BENEOS.Cloud.ConnectAccount.CodeExpiresIn", { time: fmt(remainTtl) })
                : game.i18n.localize("BENEOS.Cloud.ConnectAccount.CodeExpired")
            }
            if (!resendBtn) return
            // Resend cooldown shows as a subtle left-to-right fill (no numbers, no
            // pressure). While filling, the label is greyed + non-interactive; once
            // full the button becomes a clear "resend" call to action.
            const cooling = now < resendReadyAt
            if (cooling) {
              const span = resendReadyAt - resendStartedAt
              const pct = span > 0 ? Math.min(100, Math.max(0, ((now - resendStartedAt) / span) * 100)) : 100
              if (fillEl) fillEl.style.width = pct + "%"
              resendBtn.disabled = true
              resendBtn.classList.add("is-cooling")
              if (labelEl) labelEl.textContent = game.i18n.localize("BENEOS.Cloud.ConnectAccount.ResendCooldown")
            } else {
              if (fillEl) fillEl.style.width = "100%"
              resendBtn.disabled = false
              resendBtn.classList.remove("is-cooling")
              if (labelEl) labelEl.textContent = game.i18n.localize("BENEOS.Cloud.ConnectAccount.Resend")
            }
          }
          tick()
          countdownTimer = setInterval(tick, 1000)

          root.querySelector("[data-bc-change-email]")?.addEventListener("click", () => {
            wantsEmailChange = true
            dialog.close()
          })

          resendBtn?.addEventListener("click", async () => {
            if (resendBtn.disabled) return
            resendBtn.disabled = true // also guards against double-clicks during the confirm dialog
            // From the second resend on, the likeliest reason no code arrives is a typo in
            // the address. Show it and ask before sending again; let the user go back to edit.
            if (resendCount >= 1) {
              const answer = await this.confirmEmailDialog(email)
              // tick-T-050: the confirm dialog is not modal; if the code dialog closed
              // meanwhile (Change email, Cancel), this answer must not send anything.
              if (wantsEmailChange || !root.isConnected) return
              if (answer === 'change') { wantsEmailChange = true; dialog.close(); return }
              if (answer !== 'yes') { tick(); return } // dismissed: re-enable per cooldown, no send
            }
            // With otpv=3 the server ignores confirmCreate on request and asks at verify.
            // An older server opens this dialog only after the account question (or for
            // an existing account), so a resend must always send, never re-prompt.
            const res = await this.requestCode(email, userId, true)
            const now = Date.now()
            if (res.status === 'ok') {
              resendCount++
              expiresAt = now + (Number(res.ttl) || 600) * 1000
              resendStartedAt = now
              resendReadyAt = now + RESEND_COOLDOWN * 1000
              ui.notifications.info(game.i18n.localize("BENEOS.Cloud.Notification.CodeSent"))
              this.scheduleDeliveryCheck(email)
            } else if (res.status === 'rate_limited') {
              // Honour the server's retry window so the fill matches reality.
              resendStartedAt = now
              resendReadyAt = now + (Number(res.retryAfter) || RESEND_COOLDOWN) * 1000
            } else {
              // Request failed: let the user try again right away.
              resendReadyAt = now
            }
            // Snap the fill back to 0 without animating backwards, then resume.
            if (fillEl) {
              const prev = fillEl.style.transition
              fillEl.style.transition = "none"
              fillEl.style.width = "0%"
              void fillEl.offsetWidth // force reflow so the reset is not animated
              fillEl.style.transition = prev
            }
            tick()
          })
        },
        close: () => {
          if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null }
        },
        buttons: [{
          action: "verify",
          label: game.i18n.localize("BENEOS.Cloud.ConnectAccount.VerifyCode"),
          default: true,
          callback: (event, button, dialog) => {
            const el = button.form.elements.code
            return { code: el ? el.value : "" }
          },
        }, {
          action: "cancel",
          label: game.i18n.localize("BENEOS.Cloud.Login.Cancel"),
          callback: () => null
        }]
      })
    } catch (e) {
      result = null
    } finally {
      if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null }
    }
    if (wantsEmailChange) return { changeEmail: true }
    return result
  }

  /********************************************************************************** */
  render(loginData = null) {
    this.loginRequest(loginData)
  }
}

/********************************************************************************** */
export class BeneosCloud {

  cloudConnected = false
  // Stage 9: server-reachability flag, separate from cloudConnected
  // (which is the LOGIN state). serverOffline is true when ANY fetch
  // to beneos.cloud has recently failed at the network level OR
  // returned 5xx. 4xx responses (auth, validation) keep this flag
  // false because they prove the server is up. Auto-recovers via
  // the periodic re-probe in startServerProbeLoop().
  serverOffline = false
  // MO-140: the last world-start check got no answer (network error or 5xx);
  // markServerStatus signs in again when the server is back.
  _anmeldungNachholen = false
  // Such sign-ins since the last confirmed one. Capped, so a server that
  // answers the probe but fails the sign-in is not asked every minute.
  _nachholVersuche = 0
  _serverProbeHandle = null
  // Fix #B1: pre-shape so is*Available() can short-circuit cleanly before
  // checkAvailableContent() resolves. Previously this was [], but downstream
  // code accesses it as { tokens, items, spells } and would otherwise throw.
  availableContent = { tokens: [], items: [], spells: [] }

  /********************************************************************************** */
  // Stage 9: central reachability classifier. Every fetch to
  // beneos.cloud should call this with its (response, error) pair so
  // the offline state stays in sync. Only network errors and 5xx flip
  // the flag; 4xx (auth, bad request) and 2xx clear it.
  markServerStatus(response, error) {
    const wasOffline = this.serverOffline
    if (error && !response) {
      // Network-level failure (DNS / TCP / TLS / CORS).
      this.serverOffline = true
    } else if (response && response.status >= 500 && response.status < 600) {
      // Server reachable but in trouble (maintenance, crash, overload).
      this.serverOffline = true
    } else if (response && response.ok) {
      // Server proven up.
      this.serverOffline = false
    } else if (response && response.status >= 400 && response.status < 500) {
      // 4xx — server up, request rejected. Don't toggle offline.
      this.serverOffline = false
    }
    if (wasOffline !== this.serverOffline) this._notifyServerStateChange()
    // MO-140: the world-start check found the server down or failing (network
    // error, 5xx, since clou-T-858 also 503 "temporary"), so the world never
    // signed in. The footer promises that sign-in resumes when the server is
    // back (BENEOS.Cloud.Footer.ServerOfflineTooltip); until MO-140 only the
    // chip turned green and the world stayed signed out until a reload.
    if (wasOffline && !this.serverOffline && this._anmeldungNachholen && !this.isLoggedIn()
        && (this._nachholVersuche || 0) < 5) {
      this._anmeldungNachholen = false
      this._nachholVersuche = (this._nachholVersuche || 0) + 1
      this.loginAttempt({ nachgeholt: true })
    }
  }

  // MO-140: the answer of an import call. A 5xx can come from a proxy as HTML;
  // that is the same short outage as reason "temporary", not a failed import.
  async _antwortDaten(response) {
    this.markServerStatus(response, null)
    if (!(response.status >= 500)) return response.json()
    const daten = await response.json().catch(() => null)
    return { ...daten, result: "error", reason: daten?.reason || "temporary" }
  }

  // Stage 9: re-render the open V2 cloud window so the footer chip
  // and any inline server-state UI reflects the new flag immediately.
  _notifyServerStateChange() {
    try {
      const v2 = game.beneos?.cloudWindowV2
      if (v2?.rendered) v2.render({ parts: ["footer", "results"] })
    } catch (err) {
      console.warn("[Beneos Cloud] Server-state re-render failed", err)
    }
  }

  // Stage 9: probe loop, only active while serverOffline is true.
  // Hits the existing ?check=1 healthcheck endpoint and lets
  // markServerStatus flip the flag back when the server returns.
  // Exponential backoff (60s, 2min, 4min, 8min, cap 10min): when the server
  // is down because of overload, thousands of worlds probing every 60s made
  // the outage worse. The delay resets to 60s once the server answers again.
  startServerProbeLoop() {
    if (this._serverProbeHandle) return
    this._serverProbeDelayMs = 60000
    const scheduleNext = () => {
      this._serverProbeHandle = setTimeout(() => {
        // MO-140: the handle stays set while the probe runs; a sign-in started
        // by the probe calls startServerProbeLoop and must not add a loop.
        if (!this.serverOffline) {
          this._serverProbeDelayMs = 60000
          scheduleNext()
          return
        }
        const userId = game.settings.get(BeneosUtility.moduleID(), "beneos-cloud-foundry-id") || ""
        const { url, init } = foundryManagerAnfrage(BeneosUtility.cloudBase(), { check: 1, _t: Date.now() }, userId, { init: { credentials: 'same-origin' } })
        fetch(url, init)
          .then(r => this.markServerStatus(r, null))
          .catch(err => this.markServerStatus(null, err))
          .finally(() => {
            this._serverProbeDelayMs = this.serverOffline
              ? Math.min(this._serverProbeDelayMs * 2, 600000)
              : 60000
            scheduleNext()
          })
      }, this._serverProbeDelayMs)
    }
    scheduleNext()
  }

  // Fix #E3: idempotency lock for in-flight imports. Keys look like
  // "token:<assetKey>" / "item:<assetKey>" / "spell:<assetKey>" / "battlemap:<filename>".
  // A repeated click on the same asset while its pipeline is still running is
  // ignored (with a notification) instead of spawning a parallel pipeline that
  // would race on file uploads, compendium delete-then-create, and the search
  // engine close-and-reopen. Released in `finally` blocks so errors don't leak
  // a permanent lock.
  inflightImports = new Set()

  // Globale Serialisierung aller Compendium-Installs (token/item/spell):
  // importXToCompendium entsperrt world.beneos_module_* am Anfang und sperrt
  // am Ende wieder. Zwei PARALLELE Laeufe (verschiedene Assets, schnelle
  // Einzel-Klicks) hebeln sich dabei gegenseitig aus: Lauf A sperrt wieder,
  // waehrend Lauf B noch Folder.create im Pack macht -> "You may not create
  // documents in the locked compendium". Der inflight-Guard oben ist nur
  // pro Asset-Key und verhindert das nicht. Deshalb laufen alle Installs
  // als FIFO-Kette strikt nacheinander. Die Kette liegt im gemeinsamen Riegel
  // (scripts/kompendium-riegel.mjs), damit auch der Schreibteil von
  // BeneosUtility.verifySettingsAgainstCompendium in ihr laeuft (stre-T-233).
  // Wartet ein Install hinter einem offenen Dialog, etwa "creature already
  // exists", holt installWartehinweis ihn nach vorn (stre-T-685).
  enqueueInstall(job) {
    return inDerKette(job, { beimWarten: installWartehinweis })
  }

  // Batch-install error log: each entry records an asset whose post-install
  // health-check found missing aspects. Cleared at the start of batchInstall
  // and rendered in updateInstalledAssets when the last asset of the batch
  // completes. Single-install paths (isBatch=false) don't push here — the
  // per-asset notification from the health-check already informs the user.
  importErrors = []

  // Session-only opt-out for the world-update confirmation dialog. Set when
  // the GM picks "Yes, don't ask again this session" in the propagate
  // dialog; resets on world reload (no setting persistence). Keeps batch
  // updates of many creatures from prompting on every single one.
  _skipUpdateConfirmation = false

  // Fix #B-1d: pending canvas drops for cloud-tokens. When a user drags a
  // "Cloud available" token onto the scene, we don't yet have a Foundry
  // document to place — the cloud import takes a few seconds. This map keeps
  // tokenKey -> [{ x, y, sceneId }, ...] entries; once importTokenToCompendium
  // finishes successfully, drainPendingCanvasDrops places one Token per entry.
  // On import failure the entries are discarded with a notification.
  pendingCanvasDrops = new Map()

  // Wave B-9-fix-41: pending actor-sheet drops for cloud-only items /
  // spells. Mirrors pendingCanvasDrops. itemKey -> [{ actorId, kind }]
  // entries; once importItemToCompendium / importSpellToCompendium
  // finishes, drainPendingItemDrops looks up the freshly-installed
  // world Item and creates an embedded copy on each registered actor.
  pendingItemDrops = new Map()

  /**
   * MO-177: settles the promise of the running sign-in attempt, at most once.
   * Without a running attempt (pollForAccess outside a world start) it does
   * nothing; isLoggedIn() carries that sign-in. A plain method, not #private:
   * test doubles build this class with Object.create and carry no brand.
   * @param {boolean} wert  true only for a confirmed sign-in
   */
  _anmeldungEntscheiden(wert) {
    const aufloesen = this._anmeldungAufloesen
    this._anmeldungAufloesen = null
    if (wert === true) this._nachholVersuche = 0
    aufloesen?.(wert === true)
  }

  /**
   * MO-177: waits for the outcome of the world-start sign-in instead of a wall
   * clock. See cloud-v2/anmelde-warten.mjs; options are for tests only.
   * @returns {Promise<boolean>} true only for a confirmed sign-in
   */
  warteAufAnmeldung(optionen = {}) {
    return warteAufAnmeldung(this, optionen)
  }

  loginAttempt({ nachgeholt = false } = {}) {
    // MO-177: one promise per attempt, created before anything else, so a
    // caller can wait for the OUTCOME (true or false, never a rejection)
    // instead of polling isLoggedIn() against a clock. A previous attempt
    // that is still open takes over the outcome of this one.
    const vorher = this._anmeldungAufloesen
    this.anmeldungEntschieden = new Promise((resolve) => { this._anmeldungAufloesen = resolve })
    vorher?.(this.anmeldungEntschieden)
    let userId, url, init, epoche
    try {
      this.setLoginStatus(false)
      // MO-140: a sign-in by hand may overtake this check, see the refusal below.
      epoche = this.anmeldeEpoche()
      // Stage 9: fire up the periodic re-probe loop on first attempt.
      // It only actually probes while serverOffline is true, so it's a
      // no-op cost when the server is reachable.
      this.startServerProbeLoop()
      userId = game.settings.get(BeneosUtility.moduleID(), "beneos-cloud-foundry-id")
      if (!userId || userId == '') {
        this._anmeldungEntscheiden(false)
        return;
      }

      // Check login validity
      ({ url, init } = foundryManagerAnfrage(BeneosUtility.cloudBase(), { check: 1 }, userId, { init: { credentials: 'same-origin' } }))
    } catch (err) {
      // A throw before the request would leave the attempt open forever.
      this._anmeldungEntscheiden(false)
      throw err
    }
    // Wave B-5d-Hotfix: silent init-time check; on network failure we don't
    // bother the user with a notification (they haven't asked for anything
    // yet), we just log so devs can see why the cloud chip is not green.
    // Stage 9: feed every response/error through markServerStatus so the
    // serverOffline flag stays accurate at init time too.
    fetch(url, init)
      .then(response => {
        // MO-140: an unanswered check is retried once the server is back
        // (markServerStatus). Set before markServerStatus sees the status.
        // A 4xx is an answer; only a 5xx leaves the check unanswered.
        game.beneos.cloud._anmeldungNachholen = response.status >= 500
        game.beneos.cloud.markServerStatus(response, null)
        if (!response.ok) {
          console.warn(`BENEOS Cloud loginAttempt HTTP ${response.status} ${response.statusText}`)
          throw new Error(`HTTP ${response.status}`)
        }
        return response.json()
      })
      .then(async data => {
        BeneosUtility.debugMessage("BENEOS Cloud login data", data)
        if (data.result == 'OK') {
          // MO-140: a sign-in by hand that finished meanwhile keeps its state.
          if (this.anmeldeEpoche() !== epoche && this.isLoggedIn()) return
          game.beneos.cloud.setLoginStatus(true)
          this._anmeldungEntscheiden(true)
          // MO-140: a world that signs in after an outage fetches its stream key
          // now, like a sign-in by hand does.
          // Worded unlike pollForAccess: the stream sabotages anchor that text.
          const stream = nachgeholt ? globalThis.BeneosStream : null
          stream?.schluesselNachAnmeldung?.()
            .then((geholt) => { if (geholt) game.beneos.cloudWindowV2?.releasesNeuLaden?.() })
            // No error text: it can carry an address with the key.
            .catch(() => console.warn("Beneos Stream | Schluessel nach der Anmeldung nicht geholt"))
          // F7: re-point the ScenePacker session + drop stale browse caches so
          // the storefront reflects the new entitlement without a reload.
          game.beneos.cloud.refreshCloudBrowseSession()
          // MO-045: tell the GM when the cloud moved this world to another account.
          await game.beneos.cloud.uebernehmeKontoRef(data, { eigeneAnmeldung: false })
          // MO-046: signed in again, a later loss of the binding is reported again.
          await game.beneos.cloud.vergissAnmeldungVerloren()
          await game.settings.set(BeneosUtility.moduleID(), "beneos-cloud-patreon-status", data.patreon_status)
          await game.settings.set(BeneosUtility.moduleID(), "beneos-cloud-token-patron", !!data.token_patron)
          await game.settings.set(BeneosUtility.moduleID(), "beneos-cloud-battlemap-patron", !!data.battlemap_patron)
          // Cache the raw response in-memory so hasCampaignAccess() can
          // read fresh-from-server fields on the same session without
          // hitting the settings store on every call.
          game.beneos.cloud.lastLoginPayload = data
          // Fix #B2: await the available-content fetch so the search UI sees the
          // populated map on the next render, not an empty placeholder.
          await game.beneos.cloud.checkAvailableContent()
          // MO-140: a sign-in after an outage can meet an open cloud window.
          const v2 = game.beneos.cloudWindowV2
          if (v2?.rendered) v2.render({ parts: ["home", "sidebar", "results", "footer"] })
        } else {
          // The cloud answered, and it does not know this Foundry ID any more.
          // That happens for real users: the cloud keeps only the 15 newest
          // Foundry bindings per account, so a GM with many worlds loses the
          // oldest ones. The patron flags live in world settings and used to
          // survive that, which left the storefront claiming "Full Patron"
          // while every release came back locked and no free section appeared
          // (reported 2026-08-03). Drop the claim so the UI asks for a fresh
          // sign-in instead of promising access the server will refuse.
          //
          // Only an ANSWERED request lands here. Network failures and HTTP
          // errors are thrown above and handled in .catch, so being offline
          // never wipes a valid entitlement.
          //
          // MO-140: only a lost binding withdraws (antwort-lage.mjs). Any
          // other refusal used to withdraw as well; it now keeps the stored
          // entitlement and only stays signed out for this session.
          // MO-177: decided before the settings are written; nobody waits for those.
          this._anmeldungEntscheiden(false)
          // A sign-in since this check was sent wins over its answer (MO-142).
          if (antwortLage(data) === "bindung" && this.anmeldeEpoche() === epoche) {
            await game.beneos.cloud.clearStaleEntitlement(data?.information || "")
          } else {
            console.warn(`BENEOS Cloud loginAttempt refused: ${data?.reason || data?.information || "no detail"}`)
          }
        }
      })
      .catch(err => {
        // MO-177: HTTP errors and network failures both end the attempt.
        this._anmeldungEntscheiden(false)
        if (err && String(err.message).startsWith("HTTP ")) return
        // Stage 9: only mark offline on TRUE network errors (no
        // response object at all). A "HTTP <n>" error was already
        // marked above via markServerStatus on the response.
        // A 200 that is no JSON (maintenance page) is not retried: the probe
        // would succeed every time and start this check again and again.
        game.beneos.cloud._anmeldungNachholen = !(err instanceof SyntaxError)
        game.beneos.cloud.markServerStatus(null, err)
        console.warn("BENEOS Cloud loginAttempt network error:", err)
      })
  }

  /**
   * The cloud no longer recognises this world's Foundry ID. Forget the patron
   * claim that was persisted from an earlier, working session so the UI stops
   * promising access the server will refuse, and tell the GM what to do about
   * it.
   *
   * MO-046: every GM is told, not only those who had stored patron flags. A
   * world that had access reads SessionExpired, every other world SignInLost.
   * The notice comes once per lost binding: the world remembers the Foundry ID
   * it reported for, and a successful check, its own sign-in or a disconnect
   * clears that marker again (see cloud-v2/anmeldung-verloren.mjs).
   *
   * The Foundry ID itself is kept. A fresh sign-in reuses it and rebinds the
   * same identity, which keeps the world's install history meaningful.
   *
   * MO-142: the catalog goes too (verwirfKatalog), also for a player, because
   * it is session state and not a world setting. Two callers that lose the
   * binding at the same time (a catalog fetch and an import) share one run,
   * so the GM reads one notice. The window is redrawn last, after the patron
   * flags and the browse caches are cleared, so it never shows the old state.
   *
   * @param {string} serverInformation  the server's own wording, for the log
   * @returns {Promise<void>}
   */
  clearStaleEntitlement(serverInformation = "") {
    if (this._entzugLaeuft) return this._entzugLaeuft
    this._entzugLaeuft = this._entziehe(serverInformation).finally(() => {
      this._entzugLaeuft = null
      game.beneos?.cloudWindowV2?.render?.({ parts: ["home", "sidebar", "results", "footer"] })
    })
    return this._entzugLaeuft
  }

  // The body of clearStaleEntitlement; call that one, it guards against re-entry.
  async _entziehe(serverInformation) {
    this.setLoginStatus(false)
    this.verwirfKatalog()
    this.lastLoginPayload = null
    if (!game.user?.isGM) return          // world settings are GM-writable only

    const M = BeneosUtility.moduleID()
    const lies = key => { try { return game.settings.get(M, key) } catch (_e) { return undefined } }
    const status = lies("beneos-cloud-patreon-status")
    const tokenPatron = lies("beneos-cloud-token-patron") === true
    const battlemapPatron = lies("beneos-cloud-battlemap-patron") === true
    // Anything but "no_patreon" is stale now, also a linked account without an
    // active membership ("not_active_patron"). Access means a campaign flag or
    // an active membership, and only that decides the wording.
    // INTENTIONAL-SPECIAL-CASE: "no_patreon" and "active_patron" are the
    // patreon_status values check=1 sends (beneos-cloud-server foundry-manager.php).
    const zuLeeren = tokenPatron || battlemapPatron || (typeof status === "string" && !!status && status !== "no_patreon")
    const hatteZugang = tokenPatron || battlemapPatron || status === "active_patron"

    // Logged on every path, so a report about SignInLost still shows the server's reason.
    console.warn(`BENEOS Cloud | this world's Foundry ID is unknown to the cloud (${serverInformation || "no detail"})`)
    if (zuLeeren) {
      console.warn("BENEOS Cloud | clearing the stored Patreon entitlement so the storefront stops showing patron access")
      try {
        await game.settings.set(M, "beneos-cloud-patreon-status", "no_patreon")
        await game.settings.set(M, "beneos-cloud-token-patron", false)
        await game.settings.set(M, "beneos-cloud-battlemap-patron", false)
      } catch (e) {
        console.warn("BENEOS Cloud | could not clear the stale entitlement", e)
        return
      }
      this.refreshCloudBrowseSession()
    }

    const { hinweis, merken } = anmeldungVerloren({
      hatteZugang,
      foundryId: lies("beneos-cloud-foundry-id"),
      gemeldetFuer: lies("beneos-cloud-signin-lost-notified")
    })
    if (!hinweis) return
    try {
      await game.settings.set(M, "beneos-cloud-signin-lost-notified", merken)
    } catch (e) {
      console.warn("BENEOS Cloud | could not remember the sign-in notice", e)
    }
    this._verlustGemeldet = true
    ui.notifications?.warn?.(game.i18n.localize(hinweis === "patron" ? "BENEOS.Cloud.SessionExpired" : "BENEOS.Cloud.SignInLost"))
  }

  /**
   * MO-046: the world is signed in again, so a later loss of the binding must
   * be reported again. Writes only when a marker is set, which keeps the check
   * on every world load free of setting writes. A failure is logged and never
   * breaks the sign-in it runs in.
   */
  async vergissAnmeldungVerloren() {
    if (!game.user?.isGM) return          // world settings are GM-writable only
    const M = BeneosUtility.moduleID()
    try {
      if (!game.settings.get(M, "beneos-cloud-signin-lost-notified")) return
      await game.settings.set(M, "beneos-cloud-signin-lost-notified", "")
    } catch (e) {
      console.warn("BENEOS Cloud | could not reset the sign-in notice", e)
    }
  }

  /**
   * F7: after any auth change (interactive login, init auto-login, disconnect)
   * the browse layer must pick up the new identity WITHOUT a world reload. The
   * ScenePacker manager holds a `sessionId` (the Foundry ID) plus cached
   * release/bundle lists, and the V2 window memoizes its release list/index and
   * free-map. None of these were refreshed on login, so a stale `anonymous`
   * session lingered: install buttons stayed "locked" and free maps stayed
   * unfetchable until a reload. This re-points the session and drops the caches,
   * mirroring the manual Retry button (_onRetryLoadReleases).
   */
  refreshCloudBrowseSession() {
    const foundryId = game.settings.get(BeneosUtility.moduleID(), "beneos-cloud-foundry-id") || "anonymous"
    const mgr = window.BeneosScenePacker
    if (mgr) {
      mgr.sessionId      = foundryId
      mgr._releasesCache = null
      mgr._bundlesCache  = null
    }
    // _releaseList / _releaseIndex / _releaseFreeMap live on the WINDOW INSTANCE
    // (ApplicationV2 action handlers like _onRetryLoadReleases run with this =
    // the instance), so clear them there , not on the constructor. Only present
    // while the cloud window is open; a fresh instance loads fresh anyway.
    const v2 = game.beneos?.cloudWindowV2
    if (v2) {
      v2._releaseList    = null
      v2._releaseIndex   = null
      v2._releaseFreeMap = null
    }
  }

  /**
   * Compares the account_ref of a check=1 answer with the one this world
   * remembers (MO-045). The cloud may move a Foundry ID to another account when
   * someone signs in with a different email; copies of the world then get that
   * account's access without noticing. A different value tells the GM once and
   * is stored; the new account's access stays. See cloud-v2/konto-wechsel.mjs.
   *
   * @param {object} data                      the check=1 answer (result OK)
   * @param {object} opts
   * @param {boolean} opts.eigeneAnmeldung     true for this world's own sign-in
   */
  async uebernehmeKontoRef(data, { eigeneAnmeldung }) {
    if (!game.user?.isGM) return          // world settings are GM-writable only
    const M = BeneosUtility.moduleID()
    let gespeichert = ""
    try { gespeichert = game.settings.get(M, "beneos-cloud-account-ref") || "" } catch (_e) { gespeichert = "" }
    const { speichern, hinweis } = kontoWechsel({ gespeichert, neu: data?.account_ref, eigeneAnmeldung })
    if (speichern === null) return
    try {
      await game.settings.set(M, "beneos-cloud-account-ref", speichern)
    } catch (e) {
      console.warn("BENEOS Cloud | could not store the account reference", e)
    }
    if (hinweis) ui.notifications?.warn?.(game.i18n.localize("BENEOS.Cloud.AccountRebound"))
  }

  /**
   * Empties the catalog and voids every catalog fetch started before this
   * point (MO-139 run numbers), so a fetch still in flight cannot refill it
   * with the access this world just lost. Used by disconnect and
   * clearStaleEntitlement; both redraw the window themselves.
   */
  verwirfKatalog() {
    this._katalogAngewandt = (this._katalogLauf || 0) + 1
    this.availableContent = { tokens: [], items: [], spells: [] }
  }

  /**
   * MO-142: a request answered "User not found" during a session. That answer
   * may be old (sent before a fresh sign-in) or passing, so it decides nothing
   * by itself. A fresh check=1, the same authority as at world start, does:
   * only its "User not found" withdraws the sign-in and empties the catalog.
   * Any other answer, an HTTP error or a network failure changes nothing.
   *
   * MO-148: a caller whose own request was on its way before this check (the
   * stream key fetch) passes the sign-in epoch it read before that request.
   * A sign-in that began in between then wins, also over a "User not found".
   *
   * @param {object} [opts]
   * @param {number} [opts.epoche]  sign-in epoch to compare against; default: now
   * @returns {Promise<boolean>} true when the binding is confirmed lost
   */
  async bindungPruefen({ epoche = this.anmeldeEpoche() } = {}) {
    const userId = game.settings.get(BeneosUtility.moduleID(), "beneos-cloud-foundry-id")
    if (!userId) return false
    // Confirmed and reported in this session, no sign-in since: a loop over
    // many keys costs one check, one withdrawal and one redraw, not one per key.
    if (this._verlustGemeldet && !this.isLoggedIn()) return true
    const { url, init } = foundryManagerAnfrage(BeneosUtility.cloudBase(), { check: 1 }, userId, { init: { credentials: 'same-origin' } })
    try {
      const response = await fetch(url, init)
      if (!response.ok) return false
      if (!anmeldungUnbekannt(await response.json())) return false
    } catch (err) {
      console.warn("BENEOS Cloud | could not re-check the binding", err)
      return false
    }
    // A sign-in while the check (or the caller's own request) was on its way
    // wins over the check's answer.
    if (this.anmeldeEpoche() !== epoche) return false
    await this.clearStaleEntitlement("User not found")
    // Every caller that gets true stays silent, so the session is told here
    // when clearStaleEntitlement was not (a player, or a world told before).
    if (!this._verlustGemeldet) {
      this._verlustGemeldet = true
      ui.notifications?.warn?.(game.i18n.localize("BENEOS.Cloud.SignInLost"))
    }
    return true
  }

  async disconnect() {
    this.setLoginStatus(false)
    await game.settings.set(BeneosUtility.moduleID(), "beneos-cloud-foundry-id", "")
    await game.settings.set(BeneosUtility.moduleID(), "beneos-cloud-account-ref", "")
    await game.settings.set(BeneosUtility.moduleID(), "beneos-cloud-signin-lost-notified", "")
    await game.settings.set(BeneosUtility.moduleID(), "beneos-cloud-patreon-status", "no_patreon")
    await game.settings.set(BeneosUtility.moduleID(), "beneos-cloud-token-patron", false)
    await game.settings.set(BeneosUtility.moduleID(), "beneos-cloud-battlemap-patron", false)
    this.lastLoginPayload = null
    // F7: reset the ScenePacker session to anonymous + drop caches so the
    // storefront re-locks correctly without a reload.
    this.refreshCloudBrowseSession()
    // Fix #B-5d / Issue #A5: no full GUI reload. Clear the available-content map,
    // surface a notification, and re-render the V2 window if it's open.
    this.verwirfKatalog()
    ui.notifications.info(game.i18n.localize("BENEOS.Cloud.Notification.Disconnected"))
    const v2 = game.beneos?.cloudWindowV2
    if (v2) {
      v2.render({ parts: ["home", "sidebar", "results", "footer"] })
    }
    BeneosUtility.debugMessage("BeneosModule: disconnected from Beneos Cloud")
  }

  isLoggedIn() {
    return this.cloudConnected
  }

  // Fix #B-1d: called from the dropCanvasData hook in beneos_module.js when a
  // user drops a "Cloud available" token onto the scene. We register the drop
  // position (so multiple drags of the same token can each land at their own
  // spot) and kick off the cloud import. The actual token placement happens
  // later, in drainPendingCanvasDrops, once the compendium has the document.
  //
  // Wave B-9-fix-49: payload may carry `beneosTokenKeys: [...]` when the user
  // dragged a Ctrl+click multi-selection. Each key gets its own drop position
  // distributed in a ring around the original drop point so the tokens don't
  // stack on top of each other when they pop in.
  async handlePendingCanvasDrop(canvas, data) {
    const sceneId = canvas.scene?.id
    const grid = canvas.scene?.grid?.size || 100
    const tokenKeys = Array.isArray(data?.beneosTokenKeys) && data.beneosTokenKeys.length
      ? data.beneosTokenKeys
      : (data?.beneosTokenKey ? [data.beneosTokenKey] : [])
    if (!tokenKeys.length) return

    // Gate before any UI state change (notifyInstallStarted, notifications,
    // pending-drop registration). Otherwise the GM sees the install
    // animation running while the system-compat prompt is still up.
    if (!await BeneosUtility.confirmSystemCompat("token")) return;

    // Ring/grid distribution: first token at the drop point, subsequent
    // ones placed one grid step away in cardinal then diagonal directions
    // for a clean cluster around the cursor. Beyond 9 the pattern reaches
    // out one further ring; rare in practice but bounded.
    const offsets = [
      [0, 0], [1, 0], [0, 1], [-1, 0], [0, -1],
      [1, 1], [-1, 1], [-1, -1], [1, -1],
      [2, 0], [0, 2], [-2, 0], [0, -2],
      [2, 1], [-2, 1], [2, -1], [-2, -1],
      [1, 2], [-1, 2], [1, -2], [-1, -2]
    ]

    // Stage 5: pull variant-strip-specific fields off the payload so
    // drainPendingCanvasDrops can place the correct variant with the
    // right style. Stage 6: when the result-card drag has no explicit
    // beneosForceStyle (only the variant-strip drag adds it), fall
    // back to the user's default install-style setting so the result-
    // card drop respects the GM's sidebar choice for already-installed
    // creatures too.
    const variantIndex = data?.beneosVariantIndex || 1
    let forceStyle = data?.beneosForceStyle
    if (!forceStyle) {
      try {
        forceStyle = game.settings.get(BeneosUtility.moduleID(), "beneos-default-install-style")
      } catch (e) { /* setting not registered yet */ }
    }
    forceStyle = forceStyle || "tokenized"

    for (let i = 0; i < tokenKeys.length; i++) {
      const tokenKey = tokenKeys[i]
      const [dx, dy] = offsets[i] || [i, 0]
      const x = data.x + dx * grid
      const y = data.y + dy * grid
      if (!this.pendingCanvasDrops.has(tokenKey)) {
        this.pendingCanvasDrops.set(tokenKey, [])
      }
      this.pendingCanvasDrops.get(tokenKey).push({ x, y, sceneId, variantIndex, forceStyle })
      game.beneos?.cloudWindowV2?.notifyInstallStarted?.(tokenKey)
    }

    if (tokenKeys.length === 1) {
      ui.notifications.info(game.i18n.format("BENEOS.Cloud.Notification.ImportingForCanvas", { key: tokenKeys[0] }))
    } else {
      ui.notifications.info(game.i18n.format("BENEOS.Cloud.Notification.ImportingMultipleForCanvas", { count: tokenKeys.length }))
    }

    // Wave B-9-fix-47: await each pipeline so the compendium lock/unlock
    // cycle finishes before the next starts. The previous fire-and-forget
    // approach worked for single tokens but races on multi.
    for (const tokenKey of tokenKeys) {
      if (!this.inflightImports.has(`token:${tokenKey}`)) {
        // Pre-gated above; pass opts.gated=true so importTokenFromCloud
        // doesn't re-prompt. isBatch stays false so the import* function
        // continues to manage its own compendium lock cycle.
        await this.importTokenFromCloud(tokenKey, undefined, false, { gated: true })
      }
    }
  }

  // Fix #B-1d: place one Token per registered drop position once the cloud
  // import has produced a world actor. Called from the success branch of
  // importTokenToCompendium. On failure, discardPendingCanvasDrops clears the
  // map and surfaces a notification.
  async drainPendingCanvasDrops(tokenKey) {
    const pending = this.pendingCanvasDrops.get(tokenKey)
    if (!pending || pending.length === 0) return

    // Primary world actor (variant 1) — used for the legacy result-
    // card-drag path. Stage 5 may override per-drop with a specific
    // variant actor pulled from the compendium.
    const primaryWorldActor = game.actors?.find(a => {
      const flag = a.getFlag("world", "beneos")
      return flag?.tokenKey === tokenKey
    })
    const compendium = game.packs?.get("world.beneos_module_actors")

    for (const drop of pending) {
      const scene = game.scenes.get(drop.sceneId)
      if (!scene) continue

      // Stage 5: resolve the variant-specific actor. Variant 1 has a
      // world copy; variants 2..N are compendium-only. The variant
      // strip drag passes drop.variantIndex; the result-card path
      // defaults to 1.
      const variantIdx = drop.variantIndex || 1
      let actorForPlace = null
      if (variantIdx === 1) {
        actorForPlace = primaryWorldActor
      } else {
        const variantActorId = BeneosUtility.getActorIdVariant(tokenKey, variantIdx)
        if (variantActorId && compendium) {
          try { actorForPlace = await compendium.getDocument(variantActorId) }
          catch (err) { console.warn("BeneosModule: compendium variant lookup failed", err) }
        }
      }
      if (!actorForPlace) {
        console.error("BeneosModule: cannot resolve actor for pending canvas drop", tokenKey, drop)
        continue
      }

      // Bridge flag for the preCreateToken hook: it flips the texture src
      // to -top.webp before the placeable is committed when the drop
      // intent is Top-Down. We ask first whether that view exists at all;
      // if it does not (server did not ship it, or the asset simply was
      // not rendered yet) we degrade to 2.5D rather than leaving the user
      // with a broken-image token on the canvas.
      //
      // Until 05.11.2026 this was a HEAD request on a guessed name against
      // a naked /path, which answered "missing" on every subpath install,
      // on The Forge and in streaming mode. The pose list answers it now,
      // see scripts/stream/stream-posen.mjs.
      let effectiveStyle = drop.forceStyle || "tokenized"
      let topSrc = null
      if (effectiveStyle === "topdown") {
        const protoSrc = actorForPlace?.prototypeToken?.texture?.src || ""
        // Geprueft seit `OP-PRJ-172` am 07.11.2026, denn der Wurf schreibt ein
        // Dokument. "Geprueft und falsch" braucht hier KEINEN eigenen Ausgang:
        // der Rueckfall auf 2.5D ist bereits die richtige Antwort, und die
        // Konsolenzeile nennt den Zustand mit.
        let auskunft = { zustand: null, src: null, pruefung: null }
        try {
          auskunft = await ansichtGeprueft(protoSrc, "topdown")
        } catch (e) { auskunft = { zustand: null, src: null, pruefung: null } }
        topSrc = auskunft.src
        if (!topSrc) {
          // "gibt es nicht" und "nicht geprueft" fuehren hier zum selben
          // Ausgang, und das ist Absicht: der Wurf schreibt ein Dokument, und
          // ein 2.5D-Token ist der einzige Zustand, der sicher traegt.
          console.warn("[Beneos Cloud] Top-Down asset not usable for token", tokenKey,
            "variant", variantIdx, "state", String(auskunft.zustand),
            "checksum", String(auskunft.pruefung),
            ", falling back to 2.5D for this drop")
          effectiveStyle = "tokenized"
        }
      }
      BeneosUtility._pendingDropStyle = effectiveStyle
      // Die fertige Adresse reist mit, damit der synchrone preCreateToken-Hook
      // keinen Dateinamen bilden muss. Er kann keine Dateipruefung abwarten,
      // also muss die Auskunft hier entstehen, wo awaiten erlaubt ist.
      BeneosUtility._pendingDropSrc = topSrc
      try {
        const tokenDoc = await actorForPlace.getTokenDocument({ x: drop.x, y: drop.y })
        await scene.createEmbeddedDocuments("Token", [tokenDoc.toObject()])
      } catch (err) {
        console.error("BeneosModule: failed to place pending token on canvas", tokenKey, drop, err)
      }
    }
    this.pendingCanvasDrops.delete(tokenKey)
    // Wave B-5e: drag-install completed successfully — flash the card green
    // and settle into the installed state.
    game.beneos?.cloudWindowV2?.notifyInstallEnded?.(tokenKey, true)
  }

  // Fix #B-1d: clear pending canvas drops for a token whose import failed.
  // Called from the error branches of importTokenFromCloud / catch handler.
  discardPendingCanvasDrops(tokenKey) {
    if (!this.pendingCanvasDrops.has(tokenKey)) return
    this.pendingCanvasDrops.delete(tokenKey)
  }

  // OP-PRJ-190 Stufe 1, 2026-11-06: eine gescheiterte Installation muss der
  // Kunde sehen, und sie muss den Namen des Inhalts nennen.
  //
  // Bis zu diesem Tag lag die Meldung allein in discardPendingCanvasDrops, und
  // die kehrt in ihrer ersten Zeile um, wenn kein Zieh-Vorgang offen ist. Eine
  // Installation per Knopf aus dem Cloud-Fenster lief deshalb still ins Leere.
  // Gemessen an `030-commoner_male`: der Server schliesst die Verbindung nach
  // 29,8 Sekunden, sichtbar war ein TypeError in der Konsole und sonst nichts.
  //
  // Wave B-5e: notifyInstallEnded(key, false) raeumt zugleich die Karte auf,
  // damit sie aus "wird installiert" auf "in der Cloud" zurueckspringt und der
  // Kunde es erneut versuchen kann. Der Aufruf ist mehrfach gefahrlos, er
  // loescht nur den Zustand und zeichnet die Karte neu.
  meldeInstallationGescheitert(key) {
    if (!key) return
    ui.notifications.error(
      game.i18n.format("BENEOS.Cloud.Notification.InstallFailed", { name: key })
    )
    game.beneos?.cloudWindowV2?.notifyInstallEnded?.(key, false)
  }

  // stre-T-684: die Kreatur ist am Tor noch nicht zu haben, und der Install
  // hat deshalb nichts geschrieben. Ein eigener Satz und nicht InstallFailed:
  // erneut versuchen hilft hier erst, wenn die Dateien nachgeliefert sind.
  // Die Karte springt zurueck wie bei meldeInstallationGescheitert, ein
  // wartender Wurf auf die Leinwand wird verworfen, und im Stapel geht sie
  // in importErrors und in den Zaehler, damit die Bilanz am Ende kommt.
  meldeKreaturNichtVerfuegbar(key, tokenData, isBatch = false) {
    if (!key) return
    const name = String(tokenData?.actorJSON?.name || "") || key
    console.warn(`[Beneos Cloud] Token ${key}: neither pose list nor a usable token image; nothing installed.`)
    ui.notifications.error(
      game.i18n.format("BENEOS.Cloud.Notification.CreatureNotAvailable", { name })
    )
    game.beneos?.cloudWindowV2?.notifyInstallEnded?.(key, false)
    this.discardPendingCanvasDrops(key)
    if (isBatch) {
      this.importErrors.push({ kind: "token", key, missing: ["not available yet"] })
      // Wie _beneosSkipKreatur: im Stapel muss jede Kreatur den Zaehler
      // erreichen, sonst kommt die Stapelbilanz nie (Kalt-Review T-684).
      this.updateInstalledAssets()
    }
  }

  // Wave B-9-fix-41: cloud item / spell dropped on a character sheet.
  // Mirrors handlePendingCanvasDrop. The dropActorSheetData hook in
  // beneos_module.js calls this with the dropped-on actor and the
  // payload from the search-engine dragstart. We register the drop,
  // kick off the cloud import (if not already running), then return —
  // drainPendingItemDrops will add the installed item to the actor
  // once the world doc is created.
  //
  // Wave B-9-fix-46: payload may carry `beneosItemKeys` (an array)
  // when the user dropped a multi-select; iterate and register each
  // key on the same actor so all selected items get added once their
  // imports complete.
  async handlePendingItemDrop(actor, data) {
    const kind = data?.beneosAssetKind === "spell" ? "spell" : "item"
    if (!actor) return
    const keys = Array.isArray(data?.beneosItemKeys) && data.beneosItemKeys.length
      ? data.beneosItemKeys
      : (data?.beneosItemKey ? [data.beneosItemKey] : [])
    if (!keys.length) return

    // Gate before any UI state change. On non-dnd5e this fires the
    // hard-block info dialog for items/spells and aborts the drop without
    // ever flipping the cards into "Installing" state.
    if (!await BeneosUtility.confirmSystemCompat(kind)) return;

    // One token per drop event. Used by drainPendingItemDrops to group
    // spells from the same drop so the Pact-Magic "apply to all" choice
    // can flow across them (BeneosUtility._pactMagicBatchCache).
    const batchToken = (keys.length > 1) ? foundry.utils.randomID() : ""

    // Step 1 — register all drops + show progress visuals up front so the
    // user sees the cards switch to "Installing" the moment they drop,
    // not one-at-a-time as the queue drains.
    for (const itemKey of keys) {
      if (!this.pendingItemDrops.has(itemKey)) {
        this.pendingItemDrops.set(itemKey, [])
      }
      this.pendingItemDrops.get(itemKey).push({ actorId: actor.id, kind, batchToken })
      game.beneos?.cloudWindowV2?.notifyInstallStarted?.(itemKey)
    }

    if (keys.length === 1) {
      ui.notifications.info(game.i18n.format("BENEOS.Cloud.Notification.ImportingForActorSheet", { key: keys[0] }))
    } else {
      ui.notifications.info(game.i18n.format("BENEOS.Cloud.Notification.ImportingMultipleForActorSheet", { count: keys.length }))
    }

    // Step 2 — Wave B-9-fix-50: await each import in turn. The previous
    // version fired all imports in parallel, which raced on the shared
    // compendium lock (importItemToCompendium / importSpellToCompendium
    // unlock → write → lock) and threw "may not create documents in the
    // locked compendium" mid-batch. Awaiting serialises the lock cycle.
    for (const itemKey of keys) {
      const lockKey = `${kind}:${itemKey}`
      if (this.inflightImports.has(lockKey)) continue
      // Pre-gated above; pass opts.gated=true so import* doesn't re-prompt.
      // isBatch stays false so the import* function manages its own
      // compendium lock cycle.
      if (kind === "spell") await this.importSpellsFromCloud(itemKey, undefined, false, { gated: true })
      else                  await this.importItemFromCloud(itemKey, undefined, false, { gated: true })
    }
  }

  // Add the freshly-installed world Item to every actor that received a
  // cloud-drop while the import was in flight. Called from the success
  // branch of importItemToCompendium / importSpellToCompendium.
  async drainPendingItemDrops(itemKey, kind) {
    const pending = this.pendingItemDrops.get(itemKey)
    if (!pending || pending.length === 0) return

    // Look up the world Item document that the import just created.
    // Items installed via importItemToCompendium also import to the
    // world's items collection (game.items) and carry a flag
    // world.beneos.itemKey (or spellKey) we can match on.
    const flagKey = kind === "spell" ? "spellKey" : "itemKey"
    // Gibt es nur eine umbenannte, kommt die Fassung aus dem Kompendium.
    const eingespielt = kind === "spell" ? BeneosUtility.getSpellId(itemKey) : BeneosUtility.getItemId(itemKey)
    const pack = game.packs?.get?.(kind === "spell" ? "world.beneos_module_spells" : "world.beneos_module_items")
    const worldItem = BeneosUtility.weltkopie(game.items, flagKey, itemKey)
      ?? (eingespielt ? await pack?.getDocument(eingespielt) : null)
    if (!worldItem) {
      console.error("BeneosModule: cannot resolve pending item drops; world item not found for", itemKey)
      this.pendingItemDrops.delete(itemKey)
      return
    }

    for (const drop of pending) {
      const actor = game.actors?.get?.(drop.actorId)
      if (!actor) continue
      try {
        const itemData = worldItem.toObject()

        // Warlock Pact-Magic: a leveled spell dropped on a Warlock is cast
        // either via Pact Magic or via regular spell slots. Cantrips skip
        // this (level 0 spells never consume slots either way). Only a
        // Warlock with another class that has regular slots has a choice;
        // a pure Warlock gets Pact Magic without a question (stre-T-779).
        const lage = (kind === "spell"
            && itemData.type === "spell"
            && (itemData.system?.level ?? 0) > 0)
          ? BeneosUtility.pactLageFuer(actor) : null
        const schritt = lage ? pactSchritt(lage, itemData.system) : "keine"
        if (schritt !== "keine") {
          let wahl = "pact"
          if (schritt === "frage") {
            // This runs inside an install job of the compendium chain, so
            // whoever waits behind it is told that a dialog is open. The
            // wrapper sits here and not in askPactMagicChoice, because the
            // preCreateItem hook calls that function outside any chain job,
            // where answering the dialog would not let anything continue
            // (stre-T-486).
            wahl = await wartetAufNutzer(BeneosUtility.askPactMagicChoice({
              spellItem: worldItem,
              actor,
              batchToken: drop.batchToken
            }));
          }
          // The fields carry sourceItem, so dnd5e keeps the answer instead
          // of assigning the spell to a class by itself (stre-T-779).
          BeneosUtility.applyPactMagicToSpellData(itemData, pactFelder(wahl, lage));
        }

        // The Pact-Magic question was answered above. Without this flag the
        // preCreateItem hook would see a Beneos spell on a Warlock, cancel
        // this create and ask a second time (stre-T-486).
        await actor.createEmbeddedDocuments("Item", [itemData], { beneosPactMagicHandled: true })
      } catch (err) {
        console.error("BeneosModule: failed to add cloud item to actor", itemKey, drop, err)
      }
    }
    // Clean up per-batch Pact-cache entries owned by this batch token. Safe
    // even when no Warlock prompt fired — clearPactMagicBatchCache no-ops
    // on missing keys.
    for (const drop of pending) {
      BeneosUtility.clearPactMagicBatchCache(drop.actorId, drop.batchToken);
    }
    this.pendingItemDrops.delete(itemKey)
    game.beneos?.cloudWindowV2?.notifyInstallEnded?.(itemKey, true)
  }

  // Clear pending item drops for a key whose import failed. Called from
  // the error branches of importItemFromCloud / importSpellsFromCloud.
  discardPendingItemDrops(itemKey) {
    if (!this.pendingItemDrops.has(itemKey)) return
    this.pendingItemDrops.delete(itemKey)
    game.beneos?.cloudWindowV2?.notifyInstallEnded?.(itemKey, false)
  }

  getPatreonStatus() {
    return game.settings.get(BeneosUtility.moduleID(), "beneos-cloud-patreon-status")
  }

  // Wave B-9-fix-66: Beneos has two Patreon campaigns:
  //   - Beneos Battlemaps (gives access to bmaps via Moulinette; not
  //     served by this module's Cloud install path)
  //   - Beneos Tokens / Spells / Loot (gives access to the cloud-served
  //     creature, item, and spell catalogue)
  // Users frequently support one but not the other and don't realise
  // their Battlemaps subscription doesn't unlock tokens. This helper
  // returns true when the authenticated user has access to a given
  // campaign category. Until the server starts returning explicit
  // campaign membership in the poll response (e.g. data.campaigns =
  // ["battlemaps", "tokens"]), we fall back to the existing single-
  // string `patreon_status` setting and treat any "active_*" value as
  // having access — the strict check kicks in only when we see the
  // expected campaign field.
  //
  // Categories: "battlemaps" | "tokens" | "items" | "spells"
  hasCampaignAccess(category) {
    // tokens / items / spells are all unlocked by the same "Beneos
    // Tokens" Patreon campaign, so collapse them into one key.
    const isBattlemaps = (category === "battlemaps")
    const settingKey = isBattlemaps ? "beneos-cloud-battlemap-patron" : "beneos-cloud-token-patron"
    // Primary source: persisted setting — survives Foundry restart
    // without needing a fresh login round-trip.
    try {
      const persisted = game.settings.get(BeneosUtility.moduleID(), settingKey)
      if (persisted === true) return true
      if (persisted === false) {
        // Fall through to the in-memory payload check only when the
        // setting hasn't been populated yet (first login in a fresh
        // session that updated lastLoginPayload but we're being called
        // before the await game.settings.set chain completed).
        const payload = this.lastLoginPayload
        if (payload) {
          if (isBattlemaps && payload.battlemap_patron === true) return true
          if (!isBattlemaps && payload.token_patron === true) return true
        }
        return false
      }
    } catch (e) {
      // Settings not registered yet (very early init) — fall back to
      // the in-memory payload.
    }
    const payload = this.lastLoginPayload
    if (payload) {
      if (isBattlemaps) return !!payload.battlemap_patron
      return !!payload.token_patron
    }
    return false
  }

  /**
   * MO-142: a sign-in that writes several settings before setLoginStatus(true)
   * calls this first. A binding check sent before the sign-in then compares
   * against the new epoch and changes nothing.
   */
  anmeldungBeginnt() {
    this._anmeldeEpoche = (this._anmeldeEpoche || 0) + 1
  }

  /**
   * MO-148: the current sign-in epoch, for callers outside this class that
   * read it before their own request and hand it to bindungPruefen.
   * @returns {number}
   */
  anmeldeEpoche() {
    return this._anmeldeEpoche || 0
  }

  setLoginStatus(status) {
    // MO-142: a sign-in starts a new epoch. A binding check sent before it
    // cannot sign the world out, and a later loss is reported again.
    if (status) {
      this._anmeldeEpoche = (this._anmeldeEpoche || 0) + 1
      this._verlustGemeldet = false
    }
    this.cloudConnected = status
  }

  setAvailableContent(content) {
    this.availableContent = content
  }

  getTokenTS(key) {
    let content = this.availableContent.tokens
    if (!content || content.length == 0) return false
    for (const element of content) {
      if (element.key.toLowerCase() == key.toLowerCase()) {
        return element.updated_ts
      }
    }
    return false
  }

  // Fix #B5: keys are normalised with replaceAll (not replace) so multi-hyphen item/spell
  // keys like "my-fancy-token" get all hyphens converted, matching the cloud-side key form.
  // See `beneos-search-engine` skill, issue B5, for context.
  getItemTS(key) {
    let content = this.availableContent.items
    if (!content || content.length == 0) return false
    let key2 = key.toLowerCase().replaceAll("-", "_")
    for (const element of content) {
      let key1 = element.key.toLowerCase().replaceAll("-", "_")
      if (key1 == key2) {
        return element.updated_ts
      }
    }
    return false
  }

  getSpellTS(key) {
    let content = this.availableContent.spells
    if (!content || content.length == 0) return false
    let key2 = key.toLowerCase().replaceAll("-", "_")
    for (const element of content) {
      let key1 = element.key.toLowerCase().replaceAll("-", "_")
      if (key1 == key2) {
        return element.updated_ts
      }
    }
    return false
  }

  // Shared lookup of one entry in a cached available-content list, used by
  // the hash getters and getTokenVariantCount below. Returns the entry or
  // null. Defensive against malformed entries that lack a `key`. The hash
  // getters turn a missing entry or a missing contentSignature into "".
  _beneosFindCloudAsset(list, key) {
    if (!Array.isArray(list) || !list.length || !key) return null
    const k = String(key).toLowerCase().replaceAll("-", "_")
    for (const element of list) {
      if (!element?.key) continue
      if (String(element.key).toLowerCase().replaceAll("-", "_") === k) return element
    }
    return null
  }
  getTokenHash(key) { return this._beneosFindCloudAsset(this.availableContent?.tokens, key)?.contentSignature || "" }
  getItemHash(key)  { return this._beneosFindCloudAsset(this.availableContent?.items,  key)?.contentSignature || "" }
  getSpellHash(key) { return this._beneosFindCloudAsset(this.availableContent?.spells, key)?.contentSignature || "" }
  // Variant count the catalog claims for a creature. Used by the pre-install
  // check: a local registry that holds three variants where the catalog now
  // ships four is out of date even when the signature happens to match.
  // 0 means "catalog did not say", and the caller must not read that as zero
  // variants.
  getTokenVariantCount(key) { return Number(this._beneosFindCloudAsset(this.availableContent?.tokens, key)?.nb_variants) || 0 }

  isNew(key) {
    let content = this.availableContent.tokens
    if (!content || content.length == 0) return false
    for (const element of content) {
      if (element.key.toLowerCase() == key.toLowerCase()) {
        // Configurable window (defaults to 30 days). Asset stays in
        // "Newly added" filter as long as updated_ts is within window.
        const tNowWindow = Math.floor(Date.now() / 1000) - BeneosUtility.getNewAssetWindowSeconds()
        return element.updated_ts >= tNowWindow;
      }
    }
    return false
  }

  isTokenAvailable(key) {
    // Defensive: a single malformed cloud entry (missing `key`) used to
    // crash the V2 cloud window render chain. Skip non-string entries
    // and bail early on a non-string lookup key.
    // Normalises hyphens to underscores so it matches isItemAvailable's
    // lookup form — without this, tokens whose DB-holder key uses a
    // hyphen but the cloud-side key uses an underscore (or vice versa)
    // never resolved as available, which sent every Install button into
    // the silent catch-all branch.
    if (!key || typeof key !== "string") return false
    const content = this.availableContent?.tokens
    if (!Array.isArray(content) || !content.length) {
      BeneosUtility.debugMessage("No tokens available from BeneosCloud")
      return false
    }
    const lowKey = key.toLowerCase().replaceAll("-", "_")
    for (const element of content) {
      const ek = element?.key
      if (typeof ek === "string" && ek.toLowerCase().replaceAll("-", "_") === lowKey) return true
    }
    return false
  }

  isItemAvailable(key) {
    if (!key || typeof key !== "string") return false
    const content = this.availableContent?.items
    if (!Array.isArray(content) || !content.length) return false
    const key2 = key.toLowerCase().replaceAll("-", "_")
    for (const element of content) {
      const ek = element?.key
      if (typeof ek !== "string") continue
      const key1 = ek.toLowerCase().replaceAll("-", "_")
      if (key1 == key2) {
        return true
      }
    }
    return false
  }

  isSpellAvailable(key) {
    if (!key || typeof key !== "string") return false
    const content = this.availableContent?.spells
    if (!Array.isArray(content) || !content.length) return false
    const key2 = key.toLowerCase().replaceAll("-", "_")
    for (const element of content) {
      const ek = element?.key
      if (typeof ek !== "string") continue
      const key1 = ek.toLowerCase().replaceAll("-", "_")
      if (key1 == key2) {
        return true
      }
    }
    return false
  }

  // Published-asset allowlist (filename-keyed per type), delivered by the cloud
  // get_content endpoint. Lets the search engine hide catalog entries that are
  // not assigned to any tier yet. Stored as normalised Sets. The server sends it
  // with every get_content answer; an answer without it keeps the last set.
  setPublishedSet(published) {
    if (!published || typeof published !== "object") return
    const toSet = (arr) => {
      const s = new Set()
      if (Array.isArray(arr)) {
        for (const k of arr) {
          if (typeof k === "string") s.add(k.toLowerCase().replaceAll("-", "_"))
        }
      }
      return s
    }
    this.publishedSet = {
      token: toSet(published.token),
      item:  toSet(published.item),
      spell: toSet(published.spell)
    }
  }

  // True when the published allowlist is unknown (no gate yet) OR the key is in
  // it. Returns true on absence so a missing/old server never blanks the library.
  isPublished(type, key) {
    const set = this.publishedSet && this.publishedSet[type]
    if (!set) return true
    if (!key || typeof key !== "string") return true
    return set.has(key.toLowerCase().replaceAll("-", "_"))
  }

  // Free allowlist (assets in any "Free" tier), delivered by get_content. The
  // single dynamic source of truth for free status: change the Free tier in the
  // admin panel and the next fetch reflects it. Sent with every get_content
  // answer like the published allowlist; an answer without it keeps the last set.
  setFreeSet(free) {
    if (!free || typeof free !== "object") return
    const toSet = (arr) => {
      const s = new Set()
      if (Array.isArray(arr)) {
        for (const k of arr) {
          if (typeof k === "string") s.add(k.toLowerCase().replaceAll("-", "_"))
        }
      }
      return s
    }
    this.freeSet = { token: toSet(free.token), item: toSet(free.item), spell: toSet(free.spell) }
  }

  // True when the asset is in the cloud Free tier. Returns null when the free
  // list is unknown so callers can fall back to the catalog free_content flag.
  isFreeAsset(type, key) {
    const set = this.freeSet && this.freeSet[type]
    if (!set) return null
    if (!key || typeof key !== "string") return false
    return set.has(key.toLowerCase().replaceAll("-", "_"))
  }

  // Loyalty allowlist (published reward assets with NO tier link), delivered by
  // get_content and get_public_data. These are the monthly supporter rewards:
  // reachable only through a permanent grant to the patrons who were subscribed
  // that month, never through a tier. Same normalisation as the two sets above.
  setLoyaltySet(loyalty) {
    if (!loyalty || typeof loyalty !== "object") return
    const toSet = (arr) => {
      const s = new Set()
      if (Array.isArray(arr)) {
        for (const k of arr) {
          if (typeof k === "string") s.add(k.toLowerCase().replaceAll("-", "_"))
        }
      }
      return s
    }
    this.loyaltySet = { token: toSet(loyalty.token), item: toSet(loyalty.item), spell: toSet(loyalty.spell) }
  }

  // True when the asset is a monthly reward with no tier link. False when the
  // list is unknown, so an old server or a failed fetch never invents a reason
  // the user cannot act on — the caller then falls back to its generic wording.
  isLoyaltyAsset(type, key) {
    const set = this.loyaltySet && this.loyaltySet[type]
    if (!set) return false
    if (!key || typeof key !== "string") return false
    return set.has(key.toLowerCase().replaceAll("-", "_"))
  }

  // Why a token is (not) installable for THIS user. The creature-installer drawer
  // used to ask only "is this a token patron?" and offered a "+" on every missing
  // creature, including rewards from months the user was not subscribed in. The
  // server then refused and all the user saw was a generic import error next to a
  // success message (Discord report 2026-08-24).
  //
  //   "ok"          -> in this user's catalog, install away
  //   "not_patron"  -> no token-campaign access at all
  //   "loyalty"     -> a monthly reward, and this user has no grant for it
  //   "unavailable" -> patron, but the asset is not in their catalog (draft,
  //                    tier they don't hold, ...)
  //
  // Order matters: a patron WITH the grant has the token in availableContent even
  // though it also sits in the loyalty list, so "ok" has to win. An empty
  // availableContent means the catalog has not arrived yet — answer "ok" so a
  // slow fetch never blanks the drawer, mirroring isPublished's fail-open rule.
  getTokenAccessState(key) {
    if (!key || typeof key !== "string") return "ok"
    const content = this.availableContent?.tokens
    if (!Array.isArray(content) || content.length === 0) return "ok"
    if (this._beneosFindCloudAsset(content, key)) return "ok"
    if (!this.hasCampaignAccess?.("tokens")) return "not_patron"
    if (this.isLoyaltyAsset("token", key)) return "loyalty"
    return "unavailable"
  }

  // Public Free + Published allowlists (catalog-wide, NO login required). Lets the
  // LOGGED-OUT cloud browser still group free content green and hide unpublished
  // drafts, exactly like the storefront — the assets stay click-to-login. Logged-in
  // get_content fetches refresh the same sets, so this is a no-harm pre-population.
  async loadPublicAllowlists() {
    try {
      const r = await fetch(`${BeneosUtility.cloudBase()}/foundry-manager.php?get_public_data=1`, { credentials: 'same-origin' })
      const d = await r.json()
      if (d && d.result === 'OK' && d.data) {
        if (d.data.published) this.setPublishedSet(d.data.published)
        if (d.data.free) this.setFreeSet(d.data.free)
        if (d.data.loyalty) this.setLoyaltySet(d.data.loyalty)
      }
      return d
    } catch (e) {
      console.warn("BeneosModule: loadPublicAllowlists failed", e)
      return null
    }
  }

  // Fix #B2: returns a promise so callers (e.g. loginAttempt, search engine
  // open) can await content readiness before they read availableContent. The
  // function still no-ops gracefully on network/server errors; callers are not
  // forced to handle them. In-dubio-pro-reo: a UI that wants to be optimistic
  // can simply not await and render with the empty initial shape from #B1.
  //
  // MO-139: every call fetches the FULL catalog, which replaces the old one. A
  // delta (`since`) can only add, never remove, so an asset the account lost
  // stayed in the catalog. Calls overlap (login, e-mail sign-in, auto-heal,
  // resync), so each call takes a run number when it STARTS, and an answer is
  // applied only if no later-started call was applied before it. Otherwise an
  // older answer arriving last would bring back an outdated entitlement state.
  // A failed later call applies nothing, so the older answer still counts.
  async checkAvailableContent() {
    const lauf = this._katalogLauf = (this._katalogLauf || 0) + 1
    let userId = game.settings.get(BeneosUtility.moduleID(), "beneos-cloud-foundry-id")
    const { url, init } = foundryManagerAnfrage(BeneosUtility.cloudBase(),
      { get_content: 1 }, userId, { init: { credentials: 'same-origin' } })
    try {
      const response = await fetch(url, init)
      // Stage 9: classify reachability before parsing the body.
      game.beneos?.cloud?.markServerStatus?.(response, null)
      const data = await response.json()
      BeneosUtility.debugMessage("BENEOS Cloud available content", data)
      if (data.result == 'OK') {
        // A later-started call was applied already: this answer is older.
        if (lauf < (this._katalogAngewandt || 0)) return data
        this._katalogAngewandt = lauf
        BeneosUtility.debugMessage("Available content: ", data.data)
        game.beneos.cloud.setAvailableContent(data.data)
        // Published allowlist: sent with every answer. An answer
        // without it keeps the last set, so the search engine can still hide
        // not-yet-published catalog entries.
        if (data.data?.published) {
          game.beneos.cloud.setPublishedSet(data.data.published)
        }
        // Free allowlist (dynamic Free-tier membership), same contract.
        if (data.data?.free) {
          game.beneos.cloud.setFreeSet(data.data.free)
        }
        // Loyalty allowlist (monthly rewards without a tier link), same contract.
        // Drives the reason the creature-installer shows for an unreachable token.
        if (data.data?.loyalty) {
          game.beneos.cloud.setLoyaltySet(data.data.loyalty)
        }
      } else if (anmeldungUnbekannt(data)) {
        // MO-142: the binding may be gone. A fresh check=1 decides, not this
        // answer, so no run-number test is needed here.
        await this.bindungPruefen()
      }
      return data
    } catch (err) {
      // Stage 9: network/parse failure — server unreachable from our
      // perspective.
      game.beneos?.cloud?.markServerStatus?.(null, err)
      console.error("BeneosModule: checkAvailableContent failed", err)
      return null
    }
  }

  sendChatMessageResult(event, assetName = "Token", name = undefined, isBatch = false) {
    // No-op: install feedback now lives in the V2 cloud-window footer
    // (mass-install progress band) and per-card pulse/state-pill
    // animation. Whisper-to-GM chat spam was net-negative for actual
    // play. Signature kept so legacy call-sites stay compatible.
  }

  setNoWorldImport() {
    this.noWorldImport = true
    BeneosUtility.debugMessage("No world import set to true")
  }

  // PF2e-Weg fuer Items/Spells: analog zum generic_npc_pf2-Token-Pfad wird
  // statt des dnd5e-Dokuments ein minimales pf2e-World-Item erzeugt (equipment
  // bzw. spell), das Name, Beneos-Bilder und Beschreibung uebernimmt. Die
  // Schema-Defaults fuellt das pf2e-System selbst; die dnd5e-Compendien
  // (world.beneos_module_*) bleiben unangetastet, weil sie dnd5e-only sind.
  async importGenericPF2Documents(assetArray, kind) {
    const isSpell = kind === "spell"
    const cloudBase = isSpell ? "spells" : "items"
    const legacyBase = isSpell ? "beneos_assets/beneos_spells/" : "beneos_assets/beneos_items/"
    const folderName = isSpell ? "Beneos Spells" : "Beneos Loot"
    let created = 0
    for (let key in assetArray) {
      try {
        const data = assetArray[key]
        const json = isSpell ? data.spellJSON : data.itemJSON
        const images = isSpell ? data.spellImage : data.itemImage
        if (!json || !images) continue
        const finalFolder = `beneos_assets/cloud/${cloudBase}/${key}`
        for (const dir of ["beneos_assets", "beneos_assets/cloud", `beneos_assets/cloud/${cloudBase}`, finalFolder]) {
          try {
            await foundry.applications.apps.FilePicker.implementation.createDirectory("data", dir)
          } catch (err) {
            BeneosUtility.debugMessage("Directory already exists")
          }
        }
        const fehlend = []
        for (const aspect of ["front", "back", "icon"]) {
          const part = images[aspect]
          if (!_beneosBildDa(part)) continue // `OP-PRJ-146`, nicht auf Bytes pruefen
          const file = await _beneosBildDatei(part, `${kind} ${key} ${aspect} (pf2e)`, fehlend)
          if (!file) continue
          await _beneosSafeUpload(finalFolder, file, `${kind} ${key} ${aspect} (pf2e)`)
        }
        _beneosFehlendMelden(json.name || key, fehlend)
        const description = String(json.system?.description?.value || "").replaceAll(legacyBase, `beneos_assets/cloud/${cloudBase}/`)
        const flags = foundry.utils.deepClone(json.flags || {})
        const lootRender = foundry.utils.getProperty(flags, "beneos-module.loot.render")
        if (lootRender && typeof lootRender === "object") {
          for (const k of ["frontCardWebp", "backCardWebp", "iconWebp"]) {
            if (typeof lootRender[k] === "string") lootRender[k] = lootRender[k].replaceAll(legacyBase, `beneos_assets/cloud/${cloudBase}/`)
          }
        }
        const docData = {
          name: json.name,
          type: isSpell ? "spell" : "equipment",
          img: images.icon?.filename ? `${finalFolder}/${images.icon.filename}` : json.img,
          system: { description: { value: description } },
          flags
        }
        if (isSpell) {
          docData.system.level = { value: Math.max(1, Number(json.system?.level) || 1) }
        }
        let folder = game.folders.find(f => f.type === "Item" && f.name === folderName)
        if (!folder) folder = await Folder.create({ name: folderName, type: "Item" })
        if (folder) docData.folder = folder.id
        const existing = game.items.find(i => i.name === docData.name && i.img === docData.img)
        if (existing) {
          BeneosUtility.debugMessage("Deleting existing pf2e world item", existing.id)
          try { await existing.delete() } catch (err) { console.warn("[Beneos Cloud] Error deleting existing pf2e item", err) }
        }
        await Item.create(docData)
        created++
      } catch (err) {
        console.warn(`[Beneos Cloud] PF2e ${kind} import failed for ${key}`, err)
      }
    }
    BeneosUtility.debugMessage(`PF2e ${kind} import done`, created)
  }

  async importItemToCompendium(itemArray, event, isBatch = false) {
    this.beneosItems = {}
    BeneosUtility.debugMessage("Importing item to compendium", itemArray)

    // Punkt 1 — Folder-Restruktur: per-item path is computed inside the loop
    // ("Beneos Loot / SRD / <Item-Type>" or
    //  "Beneos Loot / Beneos Originals / <Origin> / <Item-Type>"). The legacy
    // flat "Beneos Items" world folder is no longer auto-created.

    let tNow = Date.now()
    let properName

    let itemPack
    if (game.system.id == "pf2e") {
      return this.importGenericPF2Documents(itemArray, "item")
    } else {
      itemPack = game.packs.get("world.beneos_module_items")

    }
    if (!itemPack) {
      ui.notifications.error(game.i18n.localize("BENEOS.Cloud.Notification.CompendiumMissing"))
      return
    }
    let itemRecords = await itemPack.getIndex({ fields: ["flags.world.beneos"] })
    if (!isBatch) {
      await entsperre([itemPack])
    }
    // stre-T-233: ein Wurf im Block darunter liess das Kompendium offen. Der
    // Block bleibt bewusst uneingerueckt, damit der cherry-pick auf main klein
    // bleibt; das finally steht am Ende der Methode.
    let itemGesperrt = isBatch
    let wurf = null
    try {

    for (let itemKey in itemArray) {
      let itemData = itemArray[itemKey]
      // Get the common actor data
      let itemObjectData = itemData.itemJSON

      let finalFolder = `beneos_assets/cloud/items/${itemKey}`
      try {
        await foundry.applications.apps.FilePicker.implementation.createDirectory("data", "beneos_assets");
      } catch (err) {
        BeneosUtility.debugMessage("Directory already exists")
      }
      try {
        await foundry.applications.apps.FilePicker.implementation.createDirectory("data", "beneos_assets/cloud");
      } catch (err) {
        BeneosUtility.debugMessage("Directory already exists")
      }
      try {
        await foundry.applications.apps.FilePicker.implementation.createDirectory("data", "beneos_assets/cloud/items");
      } catch (err) {
        BeneosUtility.debugMessage("Directory already exists")
      }
      try {
        await foundry.applications.apps.FilePicker.implementation.createDirectory("data", finalFolder);
      } catch (err) {
        BeneosUtility.debugMessage("Directory already exists")
      }
      BeneosUtility.debugMessage("Item", itemData, itemObjectData)

      /*
       * DIE STREAMWEICHE DER KLAPPKARTEN, `OP-PRJ-141` Teil 4.
       *
       * EINMAL je Gegenstand gelesen, damit Upload, Dokument und
       * Nachpruefung garantiert denselben Wert sehen. Ein Schalter, der
       * mitten in einer Installation umgestellt wird, wuerde sonst einen
       * halb gestreamten Gegenstand hinterlassen.
       *
       * JE SEITE EINE EIGENE FRAGE, und das ist nicht Vorsicht, sondern
       * gemessen notwendig: `OP-PRJ-139` hat sechs Eintraege gezaehlt,
       * deren RUECKSEITE es nicht oder nicht als WebP gibt, waehrend die
       * Vorderseite liegt. Eine gemeinsame Frage haette fuer diese sechs
       * entweder beide Seiten oertlich gelassen oder beide gestreamt, und
       * die zweite Wahl waere am Tor ein durchsichtiges GIF.
       */
      /*
       * DIE FELDFRAGE STEHT VOR DER STREAMENTSCHEIDUNG, und das ist die
       * Lehre aus dem ersten Entwurf. Dort wurde erst gestreamt und danach
       * gemerkt, dass das Dokument kein Feld fuer die Adresse traegt, also
       * mussten die Dateien nachgeholt werden: ein zweiter Weg, zwei
       * doppelte Aufrufe und ein Zustand mehr. `bildform-adresse-bench` C4
       * hat genau das abgewiesen, denn es haelt die Zahl der Schreibstellen
       * fest.
       *
       * Ohne `loot.render` liest die Flaeche allein den oertlichen Pfad aus
       * `beneosCloudCardPaths()`. Es gibt dann kein Feld, in das eine
       * Adresse passt, also kann nicht gestreamt werden, und die Frage am
       * Tor eruebrigt sich.
       */
      const beuteStreamt = _beneosBeuteStreamt()
      const kartenfelder = foundry.utils.getProperty(
        itemObjectData, "flags.beneos-module.loot.render")
      const hatKartenfelder = !!kartenfelder && typeof kartenfelder === "object"
      if (beuteStreamt && !hatKartenfelder) {
        console.warn(
          `[Beneos Cloud] Item ${itemKey} carries no `
          + `flags.beneos-module.loot.render to hold a gate address; `
          + `its cards are installed locally.`)
      }
      const frontRoh = itemData.itemImage?.front?.filename
      const backRoh = itemData.itemImage?.back?.filename
      const frontStreamt = beuteStreamt && hatKartenfelder
        && _beneosBeuteDateiOk(frontRoh)
        && await _beneosBeuteKarteAmTor(itemKey, frontRoh, "front")
      const backStreamt = beuteStreamt && hatKartenfelder
        && _beneosBeuteDateiOk(backRoh)
        && await _beneosBeuteKarteAmTor(itemKey, backRoh, "back")
      if (beuteStreamt && (!_beneosBeuteDateiOk(frontRoh) || !_beneosBeuteDateiOk(backRoh))) {
        // Ein Name, der keine Adresse werden kann, ist ein Katalogdefekt
        // und muss als solcher lesbar sein. Eine Karte, die das Tor nur
        // nicht nennt, ist dagegen der Normalzustand und bekommt hier
        // bewusst keinen Satz.
        console.warn(
          `[Beneos Cloud] Item ${itemKey} ships a card filename that cannot go `
          + `into an address; that card is installed locally instead.`)
      }

      // Decode the base64 tokenImg and upload it to the FilePicker
      let file = null
      const fehlend = []
      if (!frontStreamt) {
        file = await _beneosBildDatei(itemData.itemImage.front, `item ${itemKey} front`, fehlend);
        if (file) await _beneosSafeUpload(finalFolder, file, `item ${itemKey} front`);
      }

      if (!backStreamt) {
        file = await _beneosBildDatei(itemData.itemImage.back, `item ${itemKey} back`, fehlend);
        if (file) await _beneosSafeUpload(finalFolder, file, `item ${itemKey} back`);
      }

      itemObjectData.system.description.value = itemObjectData.system.description.value.replaceAll("beneos_assets/beneos_items/", "beneos_assets/cloud/items/")

      file = await _beneosBildDatei(itemData.itemImage.icon, `item ${itemKey} icon`, fehlend);
      if (file) await _beneosSafeUpload(finalFolder, file, `item ${itemKey} icon`);
      _beneosFehlendMelden(itemObjectData?.name || itemKey, fehlend)
      // Ohne Signatur gilt das Item nicht als vollstaendig installiert (MO-115).
      // Neu geholt wird es erst, wenn der Kunde es wieder installiert, wie es
      // die Meldung erbittet; die Suche zeigt dafuer keinen Update-Hinweis,
      // denn ohne gespeicherte Signatur vergleicht sie nicht.
      const signatur = fehlend.length ? "" : (itemData?.contentSignature ?? "")
      itemObjectData.img = `${finalFolder}/${itemData.itemImage.icon.filename}`

      // Loop thru itemObjectData.effects and update the img paths
      if (itemObjectData.effects && itemObjectData.effects.length > 0) {
        for (let i = 0; i < itemObjectData.effects.length; i++) {
          let effect = itemObjectData.effects[i]
          effect.img = effect.img.replaceAll("beneos_assets/beneos_items/", "beneos_assets/cloud/items/")
        }
      }

      // F4: the flip-card renderer (item-companion / item-sheet-extender) reads
      // the front/back/icon card paths from flags.beneos-module.loot.render.*Webp.
      // The authored item bakes the LEGACY beneos_assets/beneos_items/ path into
      // those, but the cards are uploaded to beneos_assets/cloud/items/ , so
      // without this rewrite the card <img> 404s on a fresh install (the
      // description/effect/img rewrites above missed these fields).
      const lootRender = foundry.utils.getProperty(itemObjectData, "flags.beneos-module.loot.render")
      if (lootRender && typeof lootRender === "object") {
        for (const k of ["frontCardWebp", "backCardWebp", "iconWebp"]) {
          if (typeof lootRender[k] === "string") {
            lootRender[k] = lootRender[k].replaceAll("beneos_assets/beneos_items/", "beneos_assets/cloud/items/")
          }
        }
        /*
         * `OP-PRJ-141` Teil 4: die gestreamte Seite bekommt ihre Adresse,
         * und zwar NACH der Pfadberichtigung darueber, damit sie sie nicht
         * wieder ueberschreibt.
         *
         * `iconWebp` bleibt ausdruecklich unberuehrt. Begruendung im Kopf
         * von `_beneosBeuteStreamt()`.
         */
        if (frontStreamt) {
          lootRender.frontCardWebp = _beneosBeutePlatzhalter(itemKey, frontRoh)
        }
        if (backStreamt) {
          lootRender.backCardWebp = _beneosBeutePlatzhalter(itemKey, backRoh)
        }
      }
      // Nach der Installation liegt die Welt anders als vor fuenf Minuten.
      // Dieselbe Begruendung wie bei `posenVergessen()`.
      if (frontStreamt || backStreamt) kartenVergessen(`${BEUTE_PRAEFIX}${itemKey}`)

      let item = new CONFIG.Item.documentClass(itemObjectData);
      if (item) {
        // Die alte Fassung ersetzen, auch nach neuem Namen oder Bild (MO-172).
        const alte = alteEintraege(itemRecords, { feld: "itemKey", schluessel: itemKey, registryId: BeneosUtility.beneosItems?.[itemKey]?.itemId, name: item.name, img: item.img })
        // Punkt 1 — Folder-Restruktur: build segment path per item.
        // BeneosDatabaseHolder exposes itemData.content directly (see
        // beneos_search_engine.js:515), no dedicated getItemDatabaseInfo.
        const itemDb = game.beneos.databaseHolder?.itemData?.content?.[itemKey]
        const itemRawBucket = BeneosUtility.getSourceBucket(itemDb, "item", itemKey)
        const itemFolderBucket = BeneosUtility.getFolderBucket(itemRawBucket)
        const itemTypeSlug = item.type || "loot"
        const itemTypeLabel = (() => {
          const raw = CONFIG?.Item?.typeLabels?.[itemTypeSlug] || itemTypeSlug
          const localized = typeof raw === "string" && raw.includes(".") ? game.i18n.localize(raw) : raw
          return (localized || "Item").charAt(0).toUpperCase() + (localized || "Item").slice(1)
        })()
        let itemSegments
        if (itemFolderBucket === "SRD") {
          itemSegments = ["Beneos Loot", "SRD", itemTypeLabel]
        } else {
          let origin = String(itemDb?.properties?.origin || "Misc")
          origin = origin.charAt(0).toUpperCase() + origin.slice(1)
          itemSegments = ["Beneos Loot", "Beneos Originals", origin, itemTypeLabel]
        }
        const itemCompendiumLeaf = await BeneosUtility.ensureBeneosFolderPath(
          { type: "Item", scope: "compendium", pack: "world.beneos_module_items" },
          itemSegments
        )
        // And then create it again
        // V14 behält die Kennung aus dem Katalog und überschreibt, wer sie trägt. Trägt sie
        // ein Eintrag, der bleibt, bekommt die neue Fassung darum eine neue.
        const altNamen = alte.map(a => a.name)
        const kennungBelegt = !!item._id && !!itemPack.index?.has(item._id) && !alte.some(a => a._id === item._id)
        let imported = await insKompendiumImportieren(itemPack, item, { ...(itemCompendiumLeaf?.id ? { folder: itemCompendiumLeaf.id } : {}), ...(kennungBelegt ? { keepId: false } : {}) });
        // Fix #C3: only mark as installed when import actually succeeded, otherwise
        // the UI showed an "installed" badge for items that never made it to the compendium.
        if (imported?.id) {
          const weg = alte.map(a => a._id).filter(id => id !== imported.id)
          if (weg.length) {
            BeneosUtility.debugMessage("Deleting existing item", weg)
            try {
              await Item.deleteDocuments(weg, { pack: "world.beneos_module_items" })
            }
            catch (err) {
              console.warn("[Beneos Cloud] Error deleting existing item", err)
            }
          }
          properName = imported.name
          if (itemCompendiumLeaf?.id && imported.folder?.id !== itemCompendiumLeaf.id) {
            try { await imported.update({ folder: itemCompendiumLeaf.id }) }
            catch (err) { BeneosUtility.debugMessage("Folder assign failed (compendium item)", err) }
          }
          await imported.setFlag("world", "beneos", { itemKey, fullId: itemKey, idx: 1, installationDate: tNow, contentSignature: signatur, originalName: imported.name })
          BeneosUtility.beneosItems[itemKey] = {
            itemName: imported.name,
            img: imported.img,
            itemId: imported.id,
            folder: finalFolder,
            itemKey: itemKey,
            fullId: itemKey,
            installDate: tNow,
            contentSignature: signatur,
            number: 1
          }
          // World-copy import into the matching world-folder, except if in install *ALL* mode.
          if (!this.noWorldImport) {
            await this._weltkopieNachziehen(imported, { feld: "itemKey", schluessel: itemKey, pack: itemPack, segmente: itemSegments, altNamen })
          }
        } else {
          console.error("BeneosModule: Item import failed for", itemKey)
        }
      }
      const _bnHealthItem = await _beneosValidateInstalledAsset("item", itemKey, itemData?.itemImage, {
        amTor: [frontStreamt && "front", backStreamt && "back"].filter(Boolean)
      })
      await _beneosRepairMissingAspects("item", itemKey, _bnHealthItem)
      if (_bnHealthItem.aspectsMissing.length > 0) {
        this.importErrors.push({ kind: "item", key: itemKey, missing: _bnHealthItem.aspectsMissing })
        _beneosTrackAssetInstallError("item", itemKey, _bnHealthItem)
      }
    }

    let toSave = JSON.stringify(BeneosUtility.beneosItems)
    await game.settings.set(BeneosUtility.moduleID(), 'beneos-json-itemconfig', toSave) // Save the token config !

    if (!isBatch) { // Lock/Unlock only in single install mode
      this.sendChatMessageResult(event, "Item", properName)
      await sperre([itemPack])
      itemGesperrt = true
      try { await _beneosRefreshOpenPackWindows(itemPack) } catch (e) { /* refresh failed */ }
      // Fix #C2: in-place refresh — keeps search engine open, scroll position,
      // and prevents the battlemap notice from re-appearing on every install.
      // Fix #B-5c: itemKey is no longer in scope outside the for-loop above; in
      // single-install mode itemArray has exactly one entry, so the first key
      // is the asset we just installed.
      const installedItemKey = Object.keys(itemArray)[0]
      if (installedItemKey) game.beneos?.cloudWindowV2?.notifyInstallEnded?.(installedItemKey, true)
      // Wave B-9-fix-41: place the installed item on any actor sheet
      // the user dropped it onto while the import was running.
      if (installedItemKey) await this.drainPendingItemDrops(installedItemKey, "item")
    } else {
      this.updateInstalledAssets() // Update the installed assets count
    }

    } catch (f) {
      wurf = f
      throw f
    } finally {
      if (!itemGesperrt) await sperreNach([itemPack], wurf)
    }
  }

  async importSpellToCompendium(spellArray, event, isBatch = false) {
    this.beneosSpells = {}

    // Punkt 1 — Folder-Restruktur: per-spell path is computed inside the loop
    // ("Beneos Spells / [SRD|Beneos Originals] / <School>"). The legacy
    // "Beneos Spells / Level <0..8>" world folder is no longer auto-created.

    let tNow = Date.now()
    let properName

    let spellPack
    if (game.system.id == "pf2e") {
      return this.importGenericPF2Documents(spellArray, "spell")
    } else {
      spellPack = game.packs.get("world.beneos_module_spells")
    }
    if (!spellPack) {
      ui.notifications.error(game.i18n.localize("BENEOS.Cloud.Notification.CompendiumMissing"))
      return
    }
    let spellRecords = await spellPack.getIndex({ fields: ["flags.world.beneos"] })
    if (!isBatch) { // Lock/Unlock only in single install mode
      await entsperre([spellPack])
    }
    // stre-T-233: siehe importItemToCompendium, das finally steht am Ende.
    let spellGesperrt = isBatch
    let wurf = null
    try {

    for (let spellKey in spellArray) {
      let spellData = spellArray[spellKey]
      // Get the common actor data
      let spellObjectData = spellData.spellJSON
      let finalFolder = `beneos_assets/cloud/spells/${spellKey}`
      try {
        await foundry.applications.apps.FilePicker.implementation.createDirectory("data", "beneos_assets");
      } catch (err) {
        BeneosUtility.debugMessage("Directory already exists")
      }
      try {
        await foundry.applications.apps.FilePicker.implementation.createDirectory("data", "beneos_assets/cloud");
      } catch (err) {
        BeneosUtility.debugMessage("Directory already exists")
      }
      try {
        await foundry.applications.apps.FilePicker.implementation.createDirectory("data", "beneos_assets/cloud/spells");
      } catch (err) {
        BeneosUtility.debugMessage("Directory already exists")
      }
      try {
        await foundry.applications.apps.FilePicker.implementation.createDirectory("data", finalFolder);
      } catch (err) {
        BeneosUtility.debugMessage("Directory already exists")
      }
      BeneosUtility.debugMessage("Spell", spellData, spellObjectData)
      // Decode the base64 tokenImg and upload it to the FilePicker
      const fehlend = []
      let file = await _beneosBildDatei(spellData.spellImage.front, `spell ${spellKey} front`, fehlend);
      if (file) await _beneosSafeUpload(finalFolder, file, `spell ${spellKey} front`);

      file = await _beneosBildDatei(spellData.spellImage.back, `spell ${spellKey} back`, fehlend);
      if (file) await _beneosSafeUpload(finalFolder, file, `spell ${spellKey} back`);

      spellObjectData.system.description.value = spellObjectData.system.description.value.replaceAll("beneos_assets/beneos_spells/", "beneos_assets/cloud/spells/")

      file = await _beneosBildDatei(spellData.spellImage.icon, `spell ${spellKey} icon`, fehlend);
      if (file) await _beneosSafeUpload(finalFolder, file, `spell ${spellKey} icon`);
      _beneosFehlendMelden(spellObjectData?.name || spellKey, fehlend)
      // Ohne Signatur gilt der Spell nicht als vollstaendig installiert (MO-115).
      // Neu geholt wird er erst, wenn der Kunde ihn wieder installiert, wie es
      // die Meldung erbittet; die Suche zeigt dafuer keinen Update-Hinweis,
      // denn ohne gespeicherte Signatur vergleicht sie nicht.
      const signatur = fehlend.length ? "" : (spellData?.contentSignature ?? "")
      spellObjectData.img = `${finalFolder}/${spellData.spellImage.icon.filename}`

      // Loop thru spellObjectData.effects and update the img paths
      if (spellObjectData.effects && spellObjectData.effects.length > 0) {
        for (let i = 0; i < spellObjectData.effects.length; i++) {
          let effect = spellObjectData.effects[i]
          effect.img = effect.img.replaceAll("beneos_assets/beneos_spells/", "beneos_assets/cloud/spells/")
        }
      }

      // Fix M8.3.39: the cloud spellJSON occasionally ships an empty/wrong
      // system.school (e.g. Message/Prestidigitation), which leaves the
      // installed spell "school not configured" and falling back to the
      // wrong (evocation) school. The authoritative school lives in the
      // Beneos spell DB; map its word to the dnd5e code and write it onto
      // the object BEFORE the Item is created. Unknown words are left as-is.
      try {
        const dbSchoolWord = String(game.beneos.databaseHolder?.spellData?.content?.[spellKey]?.properties?.school || "").trim().toLowerCase()
        const DND5E_SCHOOL_CODE = { abjuration: "abj", conjuration: "con", divination: "div", enchantment: "enc", evocation: "evo", illusion: "ill", necromancy: "nec", transmutation: "trs" }
        const code = DND5E_SCHOOL_CODE[dbSchoolWord]
        if (code) {
          spellObjectData.system = spellObjectData.system || {}
          spellObjectData.system.school = code
        }
      } catch (e) { /* never block import on school mapping */ }

      let spell = new CONFIG.Item.documentClass(spellObjectData);
      if (spell) {
        // Die alte Fassung ersetzen, auch nach neuem Namen oder Bild (MO-172).
        const alte = alteEintraege(spellRecords, { feld: "spellKey", schluessel: spellKey, registryId: BeneosUtility.beneosSpells?.[spellKey]?.spellId, name: spell.name, img: spell.img })
        // Punkt 1 — Folder-Restruktur: build segment path per spell
        // ("Beneos Spells / [SRD|Beneos Originals] / <School>"). School is
        // taken from the cloud DB; spell objects also expose it via
        // imported.system.school after import as a fallback.
        const spellDb = game.beneos.databaseHolder?.spellData?.content?.[spellKey]
        const spellRawBucket = BeneosUtility.getSourceBucket(spellDb, "spell", spellKey)
        const spellFolderBucket = BeneosUtility.getFolderBucket(spellRawBucket)
        let school = String(spellDb?.properties?.school || spell.system?.school || "Misc")
        school = school.charAt(0).toUpperCase() + school.slice(1)
        const spellSegments = ["Beneos Spells", spellFolderBucket, school]
        const spellCompendiumLeaf = await BeneosUtility.ensureBeneosFolderPath(
          { type: "Item", scope: "compendium", pack: "world.beneos_module_spells" },
          spellSegments
        )
        // And then create it again
        // V14 behält die Kennung aus dem Katalog und überschreibt, wer sie trägt. Trägt sie
        // ein Eintrag, der bleibt, bekommt die neue Fassung darum eine neue.
        const altNamen = alte.map(a => a.name)
        const kennungBelegt = !!spell._id && !!spellPack.index?.has(spell._id) && !alte.some(a => a._id === spell._id)
        let imported = await insKompendiumImportieren(spellPack, spell, { ...(spellCompendiumLeaf?.id ? { folder: spellCompendiumLeaf.id } : {}), ...(kennungBelegt ? { keepId: false } : {}) });
        // Fix #C3: only mark as installed when import actually succeeded.
        if (imported?.id) {
          const weg = alte.map(a => a._id).filter(id => id !== imported.id)
          if (weg.length) {
            BeneosUtility.debugMessage("Deleting existing spell", weg)
            try {
              await Item.deleteDocuments(weg, { pack: "world.beneos_module_spells" })
            }
            catch (err) {
              console.warn("[Beneos Cloud] Error deleting existing spell", err)
            }
          }
          properName = imported.name
          if (spellCompendiumLeaf?.id && imported.folder?.id !== spellCompendiumLeaf.id) {
            try { await imported.update({ folder: spellCompendiumLeaf.id }) }
            catch (err) { BeneosUtility.debugMessage("Folder assign failed (compendium spell)", err) }
          }
          await imported.setFlag("world", "beneos", { spellKey, fullId: spellKey, idx: 1, installationDate: tNow, contentSignature: signatur, originalName: imported.name })
          BeneosUtility.beneosSpells[spellKey] = {
            itemName: imported.name,
            img: imported.img,
            spellId: imported.id,
            folder: finalFolder,
            spellKey: spellKey,
            fullId: spellKey,
            installDate: tNow,
            contentSignature: signatur,
            number: 1
          }
          // World-copy import into the matching world-folder, except if in install *ALL* mode.
          if (!this.noWorldImport) {
            await this._weltkopieNachziehen(imported, { feld: "spellKey", schluessel: spellKey, pack: spellPack, segmente: spellSegments, altNamen })
          }
        } else {
          console.error("BeneosModule: Spell import failed for", spellKey)
        }
      }
      const _bnHealthSpell = await _beneosValidateInstalledAsset("spell", spellKey, spellData?.spellImage)
      await _beneosRepairMissingAspects("spell", spellKey, _bnHealthSpell)
      if (_bnHealthSpell.aspectsMissing.length > 0) {
        this.importErrors.push({ kind: "spell", key: spellKey, missing: _bnHealthSpell.aspectsMissing })
        _beneosTrackAssetInstallError("spell", spellKey, _bnHealthSpell)
      }
    }
    let toSave = JSON.stringify(BeneosUtility.beneosSpells)
    BeneosUtility.debugMessage("Saving SPELL data :", toSave)
    await game.settings.set(BeneosUtility.moduleID(), 'beneos-json-spellconfig', toSave) // Save the token config !

    if (!isBatch) { // Lock/Unlock only in single install mode
      this.sendChatMessageResult(event, "Spell", properName)
      await sperre([spellPack])
      spellGesperrt = true
      try { await _beneosRefreshOpenPackWindows(spellPack) } catch (e) { /* refresh failed */ }
      // Fix #C2: see importItemToCompendium for rationale.
      // Fix #B-5c: spellKey is not in scope outside the for-loop above; pull
      // the just-installed key from spellArray (single-install: one entry).
      const installedSpellKey = Object.keys(spellArray)[0]
      if (installedSpellKey) game.beneos?.cloudWindowV2?.notifyInstallEnded?.(installedSpellKey, true)
      // Wave B-9-fix-41: place the installed spell on any actor sheet
      // the user dropped it onto while the import was running.
      if (installedSpellKey) await this.drainPendingItemDrops(installedSpellKey, "spell")
    } else {
      this.updateInstalledAssets() // Update the installed assets count
    }

    } catch (f) {
      wurf = f
      throw f
    } finally {
      if (!spellGesperrt) await sperreNach([spellPack], wurf)
    }
  }

  async addTokenToWorldFromCompendium(tokenKey) {
    let actorPack = BeneosUtility.getActorPack()
    if (!actorPack) {
      ui.notifications.error(game.i18n.localize("BENEOS.Cloud.Notification.CompendiumMissing"))
      return
    }
    let actorRecords = await actorPack.getIndex()
    let actorId = BeneosUtility.getActorId(tokenKey)
    if (!actorId) {
      ui.notifications.error(game.i18n.format("BENEOS.Cloud.Notification.TokenLookupFailed", { key: tokenKey }))
      return
    }
    let existingActor = actorRecords.find(a => a._id == actorId)
    if (existingActor) {
      let imported = await actorPack.getDocument(existingActor._id)
      if (imported) {
        // Punkt 1 — Folder-Restruktur: world-side path
        // "Beneos Creatures / [SRD|Beneos Originals] / <Type> / CR <X>".
        const tokenDb = game.beneos.databaseHolder.getTokenDatabaseInfo(tokenKey)
        const rawBucket = BeneosUtility.getSourceBucket(tokenDb, "token", tokenKey)
        const folderBucket = BeneosUtility.getFolderBucket(rawBucket)
        let creatureType = tokenDb?.properties?.type?.[0] ?? "Unknown"
        creatureType = creatureType.charAt(0).toUpperCase() + creatureType.slice(1)
        const crFolder = BeneosUtility.formatCrFolder(tokenDb?.properties?.cr)
        const worldLeaf = await BeneosUtility.ensureBeneosFolderPath(
          { type: "Actor", scope: "world" },
          ["Beneos Creatures", folderBucket, creatureType, crFolder]
        )
        await game.actors.importFromCompendium(actorPack, imported.id, worldLeaf?.id ? { folder: worldLeaf.id } : {});
      } else {
        ui.notifications.error(game.i18n.format("BENEOS.Cloud.Notification.TokenLookupFailed", { key: tokenKey }))
      }
    } else {
      ui.notifications.error(game.i18n.format("BENEOS.Cloud.Notification.TokenLookupFailed", { key: tokenKey }))
    }
  }

  /**
   * Delete an embedded collection without letting one stale id kill the batch.
   *
   * Foundry's batch delete is all-or-nothing: ServerDatabaseBackend maps over
   * the id list and throws on the first document that is already gone, so the
   * other fifty are not deleted either. That matters here because dnd5e
   * removes ActiveEffects on its own and does not await it. updateBloodied,
   * updateEncumbrance and _onUpdateExhaustion all answer an Actor#update with
   * an unawaited effect.delete(), and Item5e._onDelete plus
   * ActiveEffect5e._onDelete cascade the same way. Our own update() and item
   * wipe are exactly what sets those off, so between reading the id list and
   * sending the delete an effect can vanish on the server while the client
   * still lists it. What the GM then sees in the console is
   *   ActiveEffect "dnd5edeafened000" does not exist!
   * and the whole creature update stops there.
   *
   * Three stages, each cheaper than losing the update:
   *   1. the batch, which is what succeeds in the normal case
   *   2. one retry with the ids re-read against the live collection
   *   3. one request per id, so a single stale id cannot take the rest down
   *
   * Never throws. Returns the ids that survived all three stages, so the
   * caller can carry on and report once instead of once per document.
   */
  async _deleteEmbeddedTolerant(doc, type, ids) {
    if (!ids?.length) return []
    try {
      await doc.deleteEmbeddedDocuments(type, ids)
      return []
    } catch (_batchFailed) {
      // The collection is fetched here rather than carried down from an
      // earlier line. For a plain Actor the reference stays live, but for the
      // synthetic actor of an unlinked token it is not established that the
      // same instance survives a delta update, and holding a discarded object
      // would silently skip ids instead of deleting them. Fetching again
      // costs nothing and removes the assumption.
      const stillThere = ids.filter(id => doc.getEmbeddedCollection(type).has(id))
      if (!stillThere.length) return []
      try {
        await doc.deleteEmbeddedDocuments(type, stillThere)
        return []
      } catch (_retryFailed) {
        return this._deleteEmbeddedOneByOne(doc, type, stillThere)
      }
    }
  }

  /**
   * Stage three: one request per id.
   *
   * The cascade that removed the document may still be in flight, so the
   * second batch can fail for the same reason as the first. Deleting one at a
   * time is the only way left to keep a single id from deciding the fate of
   * all the others. Returns the ids that would not go.
   */
  async _deleteEmbeddedOneByOne(doc, type, ids) {
    const stubborn = []
    for (const id of ids) {
      if (!doc.getEmbeddedCollection(type).has(id)) continue
      try { await doc.deleteEmbeddedDocuments(type, [id]) }
      catch (_singleFailed) { stubborn.push(id) }
    }
    return stubborn
  }

  /**
   * Wipe an embedded collection and put the compendium set in its place.
   *
   * Actor#update does not replace embedded collections, so this is the only
   * way a re-install brings back a deleted item or refreshes a changed one.
   *
   * keepId is what makes the ids match the compendium, and it is also what
   * turns a leftover from a failed delete into a duplicate-id error that
   * would drop the entire creation. Ids the collection still holds are
   * therefore left out rather than allowed to fail the batch.
   *
   * Never throws. Returns a list of short problem strings, empty when all
   * went well, so the caller can finish the actor either way.
   */
  async _replaceEmbedded(doc, type, dataList) {
    const problems = []
    const oldIds = doc.getEmbeddedCollection(type).map(d => d.id)
    const stubborn = await this._deleteEmbeddedTolerant(doc, type, oldIds)
    if (stubborn.length) problems.push(`${type}: ${stubborn.length} of ${oldIds.length} could not be deleted`)
    if (!dataList?.length) return problems
    // Fetched again after the delete, for the reason given above.
    const stillTaken = doc.getEmbeddedCollection(type)
    const fresh = dataList.filter(data => !(data?._id && stillTaken.has(data._id)))
    const skipped = dataList.length - fresh.length
    if (skipped) problems.push(`${type}: ${skipped} not created, the id is still taken`)
    if (!fresh.length) return problems
    try {
      await doc.createEmbeddedDocuments(type, fresh, { keepId: true })
    } catch (err) {
      problems.push(`${type}: creating ${fresh.length} failed (${err?.message || err})`)
    }
    return problems
  }

  /**
   * MO-169: Eine Kopie in der Welt wird an Ort und Stelle auf die neue Fassung
   * gebracht, Kennung, Ordner und Rechte bleiben. Gibt es keine, entsteht eine.
   * Eine umbenannte bleibt, wie sie ist, und der Spielleiter erfaehrt es.
   * Items auf Charakterboegen fasst das nicht an.
   */
  async _weltkopieNachziehen(imported, { feld, schluessel, pack, segmente, altNamen }) {
    const kopien = game.items.filter(i => i.getFlag("world", "beneos")?.[feld] === schluessel)
    if (!kopien.length) {
      const ordner = await BeneosUtility.ensureBeneosFolderPath({ type: "Item", scope: "world" }, segmente)
      await game.items.importFromCompendium(pack, imported.id, ordner?.id ? { folder: ordner.id } : {})
      return
    }
    const vorlage = imported.toObject()
    for (const kopie of kopien) {
      const bisher = kopie.toObject()
      const lage = weltkopieLage(bisher, vorlage, { altNamen, adressForm: _beneosAdressForm })
      if (lage === "gleich") continue
      if (lage === "umbenannt") {
        ui.notifications.warn(game.i18n.format("BENEOS.Cloud.Notification.WorldCopyRenamed", { name: kopie.name }))
        continue
      }
      const flags = {
        ...bisher.flags,
        ...vorlage.flags,
        world: { ...bisher.flags?.world, ...vorlage.flags?.world, beneos: { ...vorlage.flags?.world?.beneos, originalName: vorlage.name } }
      }
      try {
        // `recursive: false`, sonst blieben Felder der alten Fassung stehen.
        // Der Behaelter gehoert der Welt, nicht der Fassung.
        const system = bisher.system?.container ? { ...vorlage.system, container: bisher.system.container } : vorlage.system
        const geschrieben = await kopie.update({ name: vorlage.name, img: vorlage.img, type: vorlage.type, system, flags }, { recursive: false, diff: false })
        // Ein Modul kann die Aktualisierung ablehnen; dann bleiben auch die Effekte.
        if (!geschrieben) {
          console.warn("[Beneos Cloud] World item update refused for", kopie.name)
          continue
        }
      } catch (err) {
        console.warn("[Beneos Cloud] World item update failed for", kopie.name, err)
        continue
      }
      const probleme = await this._replaceEmbedded(kopie, "ActiveEffect", vorlage.effects)
      if (probleme.length) {
        console.warn("[Beneos Cloud] World item update finished with problems for", kopie.name, probleme)
        // Ohne Signatur gilt die Kopie beim naechsten Lauf nicht als aktuell.
        try { await kopie.update({ "flags.world.beneos.contentSignature": "" }) }
        catch (err) { console.warn("[Beneos Cloud] Could not reset the signature of the world copy", err) }
      }
    }
  }

  /**
   * Bring one world actor in line with the compendium copy.
   *
   * The order is deliberate and the first step is a gate, not a report. If
   * `actor.update()` fails, this returns: the next step deletes ALL items,
   * and doing that on an actor that still carries the old name, image and
   * system values would produce a different half-updated creature instead of
   * preventing one.
   *
   * Everything after that gate reports instead of throwing, and the flag
   * write has its own guard. One shared try/catch used to let a single stale
   * embedded id skip it, so the actor kept its old scale and anchor values
   * while everything else had already been replaced. That is the state the GM
   * notices weeks later, without ever having seen the console warning.
   */
  async _refreshWorldActor(actor, { newData, newItemsData, newEffectsData, compendiumName }) {
    const beneosFlag = actor.getFlag("world", "beneos") || {}
    try {
      // 1) Top-level properties (system, name, img, prototypeToken, ...)
      await actor.update(newData)
    } catch (err) {
      console.warn("[Beneos Cloud] World actor update stopped before anything was replaced for", actor.name, err)
      return
    }
    const problems = []
    // 2) Items: full replace. Wipe any DM edits, restore the canonical set.
    problems.push(...await this._replaceEmbedded(actor, "Item", newItemsData))
    // 3) Active effects: full replace, same reasoning.
    problems.push(...await this._replaceEmbedded(actor, "ActiveEffect", newEffectsData))
    // 4) Re-stamp the beneos flag (newData.flags from the compendium
    //    may have overwritten it during step 1).
    // Stage 13a: rendering-Merge mit User-Override-Priorität. Der
    // user-gesetzte rendering-Block (z.B. lokal im Foundry via
    // Console oder Stage-13d-Creator-UI) hat Priorität über Cloud-
    // Defaults. Cloud füllt nur null/missing-Felder. Per-Field-
    // Merge, damit auch teilweise gesetzte Overrides respektiert
    // werden (z.B. nur topDownScale gesetzt, tokenizedScale aus
    // Cloud).
    //
    // Der Merge laeuft ueber ALLE Felder, nicht mehr ueber eine feste
    // Liste. Die alte Whitelist kannte nur topDownScale,
    // tokenizedScale, fx und fxEnabled. Jedes Cloud-Update loeschte
    // damit still die Anchor-Werte, die variants-Map mit den
    // Scale- und Anchor-Werten je Variante und die modusabhaengigen
    // FX-Listen fxTokenized und fxTopdown. Genau die Felder also, aus
    // denen Top-Down seine individuellen Werte und die Kreaturen ihre
    // Effekte beziehen.
    const existingRendering = beneosFlag.rendering || {}
    const cloudRendering = newData?.flags?.world?.beneos?.rendering || {}
    const mergedRendering = { ...cloudRendering }
    for (const [key, value] of Object.entries(existingRendering)) {
      // User-Override gewinnt, aber nur wenn er wirklich etwas aussagt:
      // null, undefined und leere Listen duerfen den Cloud-Wert nicht
      // verdraengen.
      if (value === null || value === undefined) continue
      if (Array.isArray(value) && value.length === 0) continue
      mergedRendering[key] = value
    }
    if (mergedRendering.fxEnabled === undefined) mergedRendering.fxEnabled = true
    // Stage 13a-Polish: backfill isBeneosCreature on every cloud-
    // update. Pre-Polish-Tokens (no explicit marker yet) get the
    // flag set silently the next time the cloud ships a refresh.
    try {
      await actor.setFlag("world", "beneos", {
        ...beneosFlag,
        originalName: compendiumName,
        updateDate: Date.now(),
        isBeneosCreature: true,
        rendering: mergedRendering
      })
    } catch (err) {
      problems.push(`the beneos flag was not written, rendering values are stale (${err?.message || err})`)
    }
    if (problems.length) {
      console.warn("[Beneos Cloud] World actor update finished with problems for", actor.name, problems)
    }
  }

  /**
   * Propagate a compendium creature update to existing world actors and
   * the scene tokens that point at them. Called from importTokenToCompendium
   * when a re-install detects pre-existing world actors carrying the same
   * fullId flag.
   *
   * Protection rules (per user direction "nur wenn original liegen"):
   *   - World actors whose name matches the recorded originalName flag get
   *     a full-replace from the new compendium document.
   *   - World actors the DM has renamed are left untouched.
   *   - Scene tokens whose name still matches the originalName get their
   *     visuals (texture, name) refreshed; renamed scene tokens are skipped.
   *   - Exception: a token the creature drawer renamed itself when it took an
   *     SRD's slot (flag beneos-module.replacedName, still equal to the current
   *     name). That name belongs to the adventure, not to the GM, so the token
   *     is refreshed like any other but keeps its name. Without the exception
   *     every 1:1 replacement would fall out of the refresh below, and with it
   *     out of the item/effect renewal that only runs for matched tokens.
   *
   * Lazy migration: actors installed before originalName was tracked have
   * no flag yet — for those we treat the current compendium name as the
   * baseline (best-effort; if the DM had already renamed pre-feature, we
   * cannot tell, but those will simply not match and stay untouched).
   *
   * Counts are surfaced in a DialogV2 so the GM has a chance to abort
   * before the cascade runs.
   */
  async _propagateTokenUpdateToWorld(fullId, imported, existingWorldActors, options = {}) {
    const compendiumName = imported.name
    const updatable = []
    const skippedRenamed = []
    let unveraendert = 0

    // NICHT FRAGEN, WENN DIE KREATUR DIESELBE IST.
    //
    // Der Dialog fragte bisher, sobald ueberhaupt eine Weltkopie existierte,
    // und behauptete dabei "a newer version was just downloaded". Ob sie
    // wirklich neuer ist, hat er nie geprueft. Bei einer Karteninstallation mit
    // mehreren Kreaturen kam er je Kreatur einmal.
    //
    // Die Inhaltssignatur liegt an beiden Enden vor: der Katalog fuehrt sie je
    // Kreatur, und beim Anlegen wird sie am Weltaktor vermerkt. Sind beide
    // gleich, gibt es nichts zu ueberschreiben. Betreiber am 02.09.2026:
    // ueberschreiben lohnt nur, wenn sich die Kreatur unterscheidet.
    //
    // Fehlt eine der beiden Signaturen, gilt "unveraendert" als NICHT belegt
    // und es wird gefragt wie bisher. Ein Altbestand ohne Signatur darf nicht
    // stillschweigend als aktuell durchgehen.
    const neueSignatur = String(imported.getFlag?.("world", "beneos")?.contentSignature || "")

    for (const actor of existingWorldActors) {
      const flag = actor.getFlag("world", "beneos") || {}
      const baseline = flag.originalName ?? compendiumName
      if (actor.name !== baseline) { skippedRenamed.push(actor); continue }
      const alteSignatur = String(flag.contentSignature || "")
      // Gleiche Signatur genuegt NICHT. Verglichen wird zusaetzlich, was
      // geschrieben werden soll, gegen das, was dasteht: ein Wechsel des
      // Lieferwegs aendert die Adresse, ohne den Inhalt zu aendern. Ohne
      // diesen Vergleich behauptet der Download-Modus, alles liege lokal,
      // waehrend die Weltkopie weiter am Tor haengt.
      const formGleich = _beneosAdressForm(actor.prototypeToken?.texture?.src)
        === _beneosAdressForm(imported.prototypeToken?.texture?.src)
      if (neueSignatur && alteSignatur && alteSignatur === neueSignatur && formGleich) {
        unveraendert += 1
        continue
      }
      updatable.push(actor)
    }
    if (unveraendert) {
      BeneosUtility.debugMessage(`[Beneos Cloud] ${unveraendert} world copy/copies of "${compendiumName}" already carry the current signature, not asking`)
    }

    // Collect scene-token updates. Unlinked Beneos tokens carry their own
    // texture override per scene, so an Actor-side update does NOT reach
    // them automatically — we have to push per-token updates per scene.
    //
    // Two match strategies, in order:
    //   1) TokenDocument.actorId === world actor id (the standard drop
    //      pipeline registers this directly).
    //   2) Synthetic-actor beneos flag fullId matches — fallback for
    //      tokens whose actorId resolution didn't catch (cloud-drag
    //      edge cases, legacy installs, etc.).
    //
    // Visual feedback while we scan: setting body cursor to "wait" plus
    // a heads-up notification on multi-scene worlds. The DM is rarely
    // sitting on the scene that holds the affected tokens, so the scan
    // routinely runs against scenes that aren't currently rendered.
    const allScenes = [...(game.scenes ?? [])]
    if (allScenes.length > 1) {
      ui.notifications.info(game.i18n.format(
        "BENEOS.Cloud.Update.SearchingScenes",
        { count: allScenes.length }
      ))
    }
    const prevCursorSearch = document.body.style.cursor
    document.body.style.cursor = "wait"
    const sceneUpdates = []
    let scannedTokens = 0
    let matchedTokens = 0
    try {
      for (const scene of allScenes) {
        const tokenUpdates = []
        for (const token of scene.tokens) {
          scannedTokens++
          let actor = updatable.find(a => a.id === token.actorId)
          if (!actor) {
            const tokenActor = token.actor
            const tokenFlag = tokenActor?.getFlag?.("world", "beneos")
            if (tokenFlag?.fullId === fullId) actor = updatable[0]
          }
          if (!actor) continue
          const flag = actor.getFlag("world", "beneos") || {}
          const baseline = flag.originalName ?? compendiumName
          // The drawer stamps replacedName when it puts this creature into an
          // SRD's slot. Equal to the current name means we set it, so refresh
          // the token but leave the adventure's name alone. Any other deviation
          // is the GM's own renaming and stays untouched.
          const ownRename = token.getFlag?.(BeneosUtility.moduleID(), "replacedName")
          const isOwnRename = !!ownRename && ownRename === token.name
          if (token.name !== baseline && !isOwnRename) continue
          const tokenUpdate = {
            _id: token.id,
            "texture.src": imported.prototypeToken.texture.src
          }
          if (!isOwnRename) tokenUpdate.name = compendiumName
          tokenUpdates.push(tokenUpdate)
          matchedTokens++
        }
        if (tokenUpdates.length) {
          BeneosUtility.debugMessage(`[Beneos Cloud] Scene "${scene.name}": ${tokenUpdates.length} matching token(s)`)
          sceneUpdates.push({ scene, updates: tokenUpdates })
        }
      }
    } finally {
      document.body.style.cursor = prevCursorSearch
    }
    BeneosUtility.debugMessage(`[Beneos Cloud] Scene scan complete — scanned ${scannedTokens} token(s), matched ${matchedTokens} for fullId=${fullId}`)
    const totalSceneTokens = sceneUpdates.reduce((n, s) => n + s.updates.length, 0)

    if (updatable.length === 0) {
      // Zwei sehr verschiedene Gruende fuer dieselbe Untaetigkeit, und der
      // Kunde soll den richtigen lesen. "Umbenannt" ist eine Warnung: seine
      // Aenderung verhindert die Aktualisierung. "Schon aktuell" ist eine
      // Entwarnung: es gibt nichts zu tun. Bis zum 02.09.2026 stand hier nur
      // der erste Satz, und der war fuer den neuen Fall schlicht falsch.
      ui.notifications.info(game.i18n.localize(unveraendert && !skippedRenamed.length
        ? "BENEOS.Cloud.Update.AlreadyCurrent"
        : "BENEOS.Cloud.Update.NothingToDo"))
      return
    }

    // Confirmation dialog with full context — asset name + type so the
    // GM can identify the affected creature at a glance (matters when a
    // bulk-install run pauses on the first asset that has world actors;
    // without the name + type the prompt feels generic). The scene
    // breakdown lists every place the asset is currently in use, so the
    // GM can make an informed call before mass-updating tokens that may
    // already be mid-session. Skipped entirely if the GM previously
    // chose "Yes, don't ask again this session".
    if (!this._skipUpdateConfirmation) {
      const escapeHTML = (s) => String(s).replace(/[&<>"']/g, c => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
      }[c]))

      // Asset type label — driven by the imported document so future
      // extensions to items / spells slot in without changing the helper
      // signature. _propagateTokenUpdateToWorld currently only runs for
      // creatures, but the i18n keys are pre-staged for the rest.
      let assetTypeLabel = game.i18n.localize("BENEOS.Cloud.Update.AssetCreature")
      if (imported?.documentName === "Item") {
        const isSpell = imported?.type === "spell"
        assetTypeLabel = game.i18n.localize(isSpell
          ? "BENEOS.Cloud.Update.AssetSpell"
          : "BENEOS.Cloud.Update.AssetLoot")
      }

      const escapedName = escapeHTML(compendiumName)
      const escapedType = escapeHTML(assetTypeLabel)

      const sceneListItems = sceneUpdates.map(s => {
        const text = game.i18n.format("BENEOS.Cloud.Update.SceneEntry", {
          scene: s.scene.name ?? "",
          count: s.updates.length
        })
        return `<li>${escapeHTML(text)}</li>`
      }).join("")
      const sceneListHtml = sceneUpdates.length
        ? `<ul class="bc-update-scene-list">${sceneListItems}</ul>`
        : `<p class="bc-update-no-scenes">${escapeHTML(game.i18n.localize("BENEOS.Cloud.Update.NoSceneTokens"))}</p>`

      const renamedLine = skippedRenamed.length
        ? `<p class="bc-update-skipped-note">${escapeHTML(game.i18n.format("BENEOS.Cloud.Update.SkippedRenamedDetail", { count: skippedRenamed.length }))}</p>`
        : ""

      // Drei Formen statt zwei (stre-T-872): pl, cs und ru beugen nach 2 bis 4
      // anders als nach 5. zahlform steht in zahlform.mjs. Jeder Schluessel
      // steht woertlich im Aufruf, damit stream-sprachen-bench seine Platzhalter
      // gegen den Aufrufer pruefen kann.
      const introForm = zahlform(updatable.length)
      const introText = introForm === "eins"
        ? game.i18n.format("BENEOS.Cloud.Update.IntroDetail", { actorCount: updatable.length, name: compendiumName })
        : introForm === "wenige"
          ? game.i18n.format("BENEOS.Cloud.Update.IntroDetailFew", { actorCount: updatable.length, name: compendiumName })
          : game.i18n.format("BENEOS.Cloud.Update.IntroDetailPlural", { actorCount: updatable.length, name: compendiumName })

      const content = `
        <div class="bc-update-dialog">
          <div class="bc-update-asset-header">
            <span class="bc-update-asset-type">${escapedType}</span>
            <span class="bc-update-asset-name">${escapedName}</span>
          </div>
          <p class="bc-update-intro">${escapeHTML(introText)}</p>
          <p class="bc-update-scenes-heading">${escapeHTML(game.i18n.localize("BENEOS.Cloud.Update.UsedOn"))}</p>
          ${sceneListHtml}
          ${renamedLine}
          <p class="bc-update-question">${escapeHTML(game.i18n.localize("BENEOS.Cloud.Update.QuestionDetail"))}</p>
        </div>
      `

      let dialogResult
      // Der Dialog ist nicht modal. Klickt der Kunde ins Cloud-Fenster und
      // installiert weiter, liegt er dahinter; der wartende Install holt ihn
      // ueber diesen Halter wieder nach vorn (stre-T-685).
      const vorne = {}
      try {
        dialogResult = await wartetAufNutzer(foundry.applications.api.DialogV2.wait({
          window: { title: game.i18n.localize("BENEOS.Cloud.Update.Title") },
          render: (_e, d) => { vorne.bringToFront = () => d.bringToFront() },
          classes: ["dialog", "app", "window-app", "beneos-cloud-app", "beneos-confirm"],
          position: { width: 560 },
          content,
          buttons: [
            { action: "yes",        label: game.i18n.localize("BENEOS.Cloud.Update.Yes"),        default: true, callback: () => "yes"        },
            { action: "yesAlways",  label: game.i18n.localize("BENEOS.Cloud.Update.YesAlways"),                 callback: () => "yesAlways"  },
            { action: "installNew", label: game.i18n.localize("BENEOS.Cloud.Update.InstallNew"),                callback: () => "installNew" },
            { action: "reset",      label: game.i18n.localize("BENEOS.Cloud.Update.Reset"),                     callback: () => "reset"      },
            { action: "no",         label: game.i18n.localize("BENEOS.Cloud.Update.No"),                        callback: () => "no"         }
          ],
          rejectClose: false
        }), vorne)
      } catch (err) {
        console.warn("[Beneos Cloud] Update-confirm dialog failed", err)
        dialogResult = "no"
      }
      if (!dialogResult || dialogResult === "no") return
      if (dialogResult === "installNew") {
        await this._installAsNewCopy(fullId, imported, options)
        return
      }
      if (dialogResult === "reset") {
        await this._resetAndReinstall(fullId, imported, existingWorldActors, sceneUpdates, options)
        return
      }
      if (dialogResult === "yesAlways") this._skipUpdateConfirmation = true
    }

    // Apply phase — visual feedback again because the actor + token CRUD
    // pass can take a noticeable moment on big worlds.
    if (sceneUpdates.length > 0 || updatable.length > 1) {
      ui.notifications.info(game.i18n.format(
        "BENEOS.Cloud.Update.ApplyingUpdate",
        { actors: updatable.length, tokens: totalSceneTokens }
      ))
    }
    const prevCursorApply = document.body.style.cursor
    document.body.style.cursor = "wait"

    // Full-replace each world actor with the compendium copy. Strip the
    // compendium _id so we don't collide with the existing actor's id; we
    // also drop folder so the world copy stays in its current sub-folder,
    // and we strip the embedded collections (items / effects) because
    // Actor.update() does NOT replace embedded collections — those must
    // be wiped and re-created explicitly, otherwise removed items don't
    // come back and renamed/changed items aren't refreshed.
    const newData = imported.toObject()
    delete newData._id
    delete newData.folder
    delete newData.items
    delete newData.effects
    const newItemsData   = imported.items.map(i => i.toObject())
    const newEffectsData = imported.effects.map(e => e.toObject())
    for (const actor of updatable) {
      await this._refreshWorldActor(actor, { newData, newItemsData, newEffectsData, compendiumName })
    }

    // Apply per-scene token updates. Two passes per scene:
    //
    //   1) TokenDocument-level updates (texture.src, name) so the canvas
    //      shows the new image and label.
    //   2) Embedded-collection refresh on each token's synthetic actor.
    //      Beneos tokens are unlinked (actorLink: false) — each token
    //      carries its own ActorDelta that overrides the world actor's
    //      data. If the GM had deleted items/actions from the token's
    //      sheet (which writes to the delta, NOT the world actor), step 1
    //      would leave those deletions in place; the token would still
    //      render the stale, DM-modified item set even though the world
    //      actor is now fresh. Wiping + recreating items/effects on the
    //      synthetic actor routes through the delta and brings the token
    //      back in line with the new compendium data.
    for (const { scene, updates } of sceneUpdates) {
      try { await scene.updateEmbeddedDocuments("Token", updates) }
      catch (err) { console.warn("[Beneos Cloud] Scene-token document update failed for", scene.name, err) }
      for (const u of updates) {
        const token = scene.tokens.get(u._id)
        const tokenActor = token?.actor
        if (!tokenActor) continue
        // Same replacement as on the world actor, and the same reason for
        // not letting it throw: one token that trips over a stale id must
        // not stop the tokens after it in this scene.
        const tokenProblems = await this._replaceEmbedded(tokenActor, "Item", newItemsData)
        tokenProblems.push(...await this._replaceEmbedded(tokenActor, "ActiveEffect", newEffectsData))
        if (tokenProblems.length) {
          console.warn("[Beneos Cloud] Scene-token actor refresh finished with problems for", token?.name, tokenProblems)
        }
      }
    }

    document.body.style.cursor = prevCursorApply
    ui.notifications.info(game.i18n.format("BENEOS.Cloud.Update.Done", {
      actors: updatable.length,
      tokens: totalSceneTokens,
      skipped: skippedRenamed.length
    }))
  }

  /**
   * Imports an additional world copy of the compendium actor without
   * touching any existing copies. Triggered by the "Install as new copy
   * alongside" option in the update dialog. Adds the NewCopyName suffix ("(new copy)" in English)
   * to the name so the GM can distinguish the freshly imported version
   * from any pre-existing one(s).
   */
  async _installAsNewCopy(fullId, imported, options = {}) {
    const { actorPack, beneosSegments, tokenKey, contentSignature, cloudRenderingFlag } = options
    if (!actorPack) {
      console.warn("[Beneos Cloud] _installAsNewCopy missing actorPack — abort")
      return
    }
    const existingCount = game.actors.filter(a =>
      a.getFlag("world", "beneos")?.fullId === fullId
    ).length
    const worldLeaf = beneosSegments
      ? await BeneosUtility.ensureBeneosFolderPath({ type: "Actor", scope: "world" }, beneosSegments)
      : null
    let additionalCopy
    try {
      additionalCopy = await game.actors.importFromCompendium(
        actorPack, imported.id,
        worldLeaf?.id ? { folder: worldLeaf.id } : {}
      )
    } catch (err) {
      console.error("[Beneos Cloud] _installAsNewCopy importFromCompendium failed", err)
      ui.notifications?.error?.(game.i18n.format("BENEOS.Cloud.Update.NewCopyFailed", { error: err?.message || game.i18n.localize("BENEOS.Cloud.Notification.UnknownError") }))
      return
    }
    if (!additionalCopy) {
      ui.notifications?.error?.(game.i18n.localize("BENEOS.Cloud.Update.NewCopyNoActor"))
      return
    }
    try {
      await additionalCopy.update({ name: game.i18n.format("BENEOS.Cloud.Update.NewCopyName", { name: imported.name }) })
    } catch (err) {
      console.warn("[Beneos Cloud] _installAsNewCopy rename failed", err)
    }
    try {
      await additionalCopy.setFlag("world", "beneos", {
        tokenKey, fullId, idx: 0,
        originalName: imported.name,
        installationDate: Date.now(),
        isBeneosCreature: true,
        rendering: cloudRenderingFlag || {},
        contentSignature: contentSignature || ""
      })
    } catch (err) {
      console.warn("[Beneos Cloud] _installAsNewCopy setFlag failed", err)
    }
    ui.notifications?.info?.(game.i18n.format("BENEOS.Cloud.Update.InstallNewDone", {
      name: imported.name,
      existing: existingCount
    }))
  }

  /**
   * Destructive reset: deletes all existing world copies of the asset
   * (plus their scene tokens), then imports a clean fresh copy from the
   * just-updated compendium entry. Triggered by the "Delete existing and
   * reinstall fresh" option in the update dialog. A compact confirmation
   * dialog (count-only, no scene list per user preference) gates the
   * destructive step.
   */
  async _resetAndReinstall(fullId, imported, existingWorldActors, sceneUpdates, options = {}) {
    const { actorPack, beneosSegments, tokenKey, contentSignature, cloudRenderingFlag } = options
    const totalSceneTokens = (sceneUpdates || []).reduce((n, s) => n + s.updates.length, 0)

    // Compact confirmation — count only, no scene list.
    let confirmResult
    // Halter fuer den wartenden Install, siehe _propagateTokenUpdateToWorld.
    const vorne = {}
    try {
      confirmResult = await wartetAufNutzer(foundry.applications.api.DialogV2.wait({
        window: { title: game.i18n.localize("BENEOS.Cloud.Update.Reset") },
        render: (_e, d) => { vorne.bringToFront = () => d.bringToFront() },
        classes: ["dialog", "app", "window-app", "beneos-cloud-app", "beneos-confirm"],
        content: `<p>${game.i18n.format("BENEOS.Cloud.Update.ResetConfirm", {
          actors: existingWorldActors.length,
          tokens: totalSceneTokens,
          name: imported.name
        })}</p>`,
        buttons: [
          { action: "yes", label: game.i18n.localize("BENEOS.Cloud.Update.Reset"), default: true, callback: () => "yes" },
          { action: "no",  label: game.i18n.localize("BENEOS.Cloud.Update.No"),                      callback: () => "no"  }
        ],
        rejectClose: false
      }), vorne)
    } catch (err) {
      console.warn("[Beneos Cloud] _resetAndReinstall confirm dialog failed", err)
      confirmResult = "no"
    }
    if (confirmResult !== "yes") return

    // 1) Delete existing world actors.
    const worldActorIds = existingWorldActors.map(a => a.id)
    if (worldActorIds.length) {
      try {
        await Actor.deleteDocuments(worldActorIds)
      } catch (err) {
        console.warn("[Beneos Cloud] _resetAndReinstall: world-actor delete failed", err)
      }
    }
    // MO-158: an old actor that is still in the world blocks the fresh import,
    // or the creature would sit there twice. Until MO-158 the import ran anyway
    // and ResetDone reported every actor as replaced. The scene tokens are only
    // removed below, so an aborted reset leaves them in place.
    const actorsLeft = worldActorIds.filter(id => game.actors.get(id)).length
    if (actorsLeft) {
      // The install run has already recorded the new catalog signature and saves
      // it afterwards. Left like that, the next click skips the creature as
      // current and "try again" is impossible. Not empty: the card must still
      // offer the update.
      const wanted = String(tokenKey || "").toLowerCase()
      for (const entry of Object.values(BeneosUtility.beneosTokens || {})) {
        if (String(entry?.tokenKey || "").toLowerCase() === wanted) entry.contentSignature = "reset-incomplete"
      }
      ui.notifications?.error?.(game.i18n.format("BENEOS.Cloud.Update.ResetIncomplete", {
        actors: actorsLeft,
        name: imported.name
      }))
      return
    }

    // 2) Delete scene tokens that reference any of the old world actors.
    // MO-158: counted by what is gone afterwards, not by what was asked for. A
    // token that stayed does not block: it duplicates nothing.
    let tokensRemoved = 0
    for (const sceneUpdate of (sceneUpdates || [])) {
      const tokenIds = sceneUpdate.updates.map(u => u._id)
      if (!tokenIds.length) continue
      try {
        await sceneUpdate.scene.deleteEmbeddedDocuments("Token", tokenIds)
      } catch (err) {
        console.warn(`[Beneos Cloud] _resetAndReinstall: scene-token delete failed on "${sceneUpdate.scene.name}"`, err)
      }
      tokensRemoved += tokenIds.filter(id => !sceneUpdate.scene.tokens?.get(id)).length
    }
    // 3) Fresh import from the just-updated compendium entry.
    if (!actorPack) {
      console.warn("[Beneos Cloud] _resetAndReinstall missing actorPack — fresh import skipped")
      ui.notifications?.warn?.(game.i18n.localize("BENEOS.Cloud.Update.FreshImportSkipped"))
      return
    }
    const worldLeaf = beneosSegments
      ? await BeneosUtility.ensureBeneosFolderPath({ type: "Actor", scope: "world" }, beneosSegments)
      : null
    let freshCopy
    try {
      freshCopy = await game.actors.importFromCompendium(
        actorPack, imported.id,
        worldLeaf?.id ? { folder: worldLeaf.id } : {}
      )
    } catch (err) {
      console.error("[Beneos Cloud] _resetAndReinstall fresh import failed", err)
      ui.notifications?.error?.(game.i18n.format("BENEOS.Cloud.Update.FreshImportFailed", { error: err?.message || game.i18n.localize("BENEOS.Cloud.Notification.UnknownError") }))
      return
    }
    if (freshCopy) {
      try {
        await freshCopy.setFlag("world", "beneos", {
          tokenKey, fullId, idx: 0,
          originalName: imported.name,
          installationDate: Date.now(),
          isBeneosCreature: true,
          rendering: cloudRenderingFlag || {},
          contentSignature: contentSignature || ""
        })
      } catch (err) {
        console.warn("[Beneos Cloud] _resetAndReinstall setFlag failed", err)
      }
    }
    ui.notifications?.info?.(game.i18n.format("BENEOS.Cloud.Update.ResetDone", {
      actors: worldActorIds.length,
      tokens: tokensRemoved,
      name: imported.name
    }))
  }

  /**
   * Maintenance flow: scans the Beneos compendiums for orphan entries
   * and lets the GM review + delete them in one dialog. Orphan = any of:
   *   (1) entry without a folder assignment (sits in the pack root)
   *   (2) entry whose local asset files are missing from disk
   *   (3) entry without a matching world actor (no game.actors copy with
   *       a flag.world.beneos.fullId === entry.flag.fullId)
   * Triggered from the Foundry Settings menu via BeneosOrphanCleanupMenu.
   */
  async runOrphanCleanup() {
    ui.notifications?.info?.(game.i18n.localize("BENEOS.Cleanup.Scanning"))
    const actorPack = BeneosUtility.getActorPack()
    if (!actorPack) {
      ui.notifications?.error?.(game.i18n.localize("BENEOS.Cloud.Notification.CompendiumMissing"))
      return
    }
    // Need full documents (not just the index) so we can read flags +
    // prototypeToken.texture.src. The pack is small (one entry per
    // Beneos creature) so loading all of them is fine.
    const allDocs = await actorPack.getDocuments()

    // Build a quick set of fullIds known to the world (for orphan-check (3)).
    const worldFullIds = new Set()
    for (const a of game.actors) {
      const fid = a.getFlag("world", "beneos")?.fullId
      if (fid) worldFullIds.add(fid)
    }

    // Probe local files in parallel and collect results. Each entry gets
    // an issues array with the failing categories.
    const probeResults = await Promise.all(allDocs.map(async (doc) => {
      const issues = []
      // Foundry resolves `doc.folder` to a Folder document, returning null
      // if the reference no longer exists in the pack — but the raw source
      // still carries the old folder id. That mismatch is the signature of
      // a stale folder link: entries that visually disappear from the
      // compendium-window because they're filed under a deleted folder.
      const rawFolderId = doc._source?.folder ?? null
      const resolvedFolder = doc.folder
      if (rawFolderId && !actorPack.folders.get(rawFolderId)) {
        issues.push("stale_folder")
      } else if (!resolvedFolder) {
        issues.push("no_folder")
      }
      // (2) local files: HEAD-probe the prototypeToken texture path
      // ZWEI FEHLER IN EINER ZEILE, beide erst durch das Kreaturenstreaming
      // scharf geworden, und dieses Fenster LOESCHT auf Knopfdruck
      // Kompendiumdokumente mit vorausgewaehlten Haken.
      //
      //   Aus einer Toradresse wurde `/https://gate...`, das antwortet 404,
      //   und jede gestreamte Kreatur bekam `missing_files`. Das Fenster hat
      //   dann Dokumente zum Loeschen vorgelegt, die in Ordnung sind.
      //
      //   Dieselbe Zeile schickte den Streamschluessel in die Anfragezeile des
      //   EIGENEN Foundry-Servers, also ins Zugriffsprotokoll des Kunden und
      //   als rote 404-Zeile in die Browserkonsole. `headCheck()` im Watcher
      //   weist absolute Adressen genau deshalb mit `status: -2` ab.
      //
      // Eine Toradresse wird NICHT geprobt. Eine Abweisung am Tor ist HTTP 200
      // mit 42 Byte, also lieferte eine Probe ein "vorhanden" fuer eine
      // Kreatur ohne Recht und ein "fehlt" fuer jede Kreatur ohne Netz.
      // Beides waere schlimmer als keine Probe.
      //
      // SEIT DEM 08.11.2026 ANTWORTET STATTDESSEN DIE POSENLISTE, und damit
      // ist der Rest von `OP-PRJ-170` geschlossen. Sie nennt je Variante und
      // Stil die Datei, die im Spiegel liegt, und das Tor hat fuer Kreaturen
      // KEINEN Rueckfall auf den Ursprung (`fromOrigin` im Worker). Nennt die
      // Liste die Ansicht nicht, ist das Bild dauerhaft nicht zu haben, und
      // das ist ein echtes `missing_files`.
      //
      // GEPRUEFT WIRD NUR `=== false` UND NICHT `!== true`. `null` heisst
      // "nicht geprueft": kein Netz, kein Recht, kein Streamschluessel, ein
      // alter Serverstand, oder ein Pfad, der die Namensregel nicht traegt.
      // Dieses Fenster LOESCHT auf Knopfdruck mit vorausgewaehlten Haken, und
      // ein Dokument, das nur deshalb vorgelegt wird, weil gerade das Netz
      // fehlt, ist genau der Schaden, den die alte Zeile angerichtet hat.
      //
      // Eine Kartenadresse auf fremdem Host gilt `_beneosAdressForm` als
      // Toradresse. `zerlegeAdresse` nennt dort den Raum `karte`, die Frage
      // wird gar nicht gestellt, und es bleibt bei "nicht geprueft".
      const protoSrc = doc.prototypeToken?.texture?.src || ""
      if (!protoSrc) {
        issues.push("missing_files")
      } else if (_beneosAdressForm(protoSrc) !== "tor") {
        if (!(await _beneosProbeInstalledFile(protoSrc))) issues.push("missing_files")
      } else {
        const tor = zerlegeAdresse(protoSrc)
        const liste = tor?.raum === "kreatur" ? await posenliste(tor.release) : null
        if (tokenbildImSpiegel(liste, protoSrc).zustand === false) {
          issues.push("missing_files")
        }
      }
      // (3) no world copy
      const fid = doc.getFlag("world", "beneos")?.fullId
      if (fid && !worldFullIds.has(fid)) issues.push("no_world_copy")
      return { doc, issues, rawFolderId }
    }))

    const orphans = probeResults.filter(r => r.issues.length > 0)
    if (!orphans.length) {
      ui.notifications?.info?.(game.i18n.localize("BENEOS.Cleanup.NoOrphans"))
      return
    }

    const labelNoFolder    = game.i18n.localize("BENEOS.Cleanup.IssueNoFolder")
    const labelMissingFiles = game.i18n.localize("BENEOS.Cleanup.IssueMissingFiles")
    const labelNoWorldCopy = game.i18n.localize("BENEOS.Cleanup.IssueNoWorldCopy")
    const labelStaleFolder = game.i18n.localize("BENEOS.Cleanup.IssueStaleFolder")
    const issueLabel = (issue) => {
      if (issue === "no_folder")     return labelNoFolder
      if (issue === "missing_files") return labelMissingFiles
      if (issue === "no_world_copy") return labelNoWorldCopy
      if (issue === "stale_folder")  return labelStaleFolder
      return issue
    }
    const escapeHTML = (s) => String(s).replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]))

    const intro = game.i18n.format("BENEOS.Cleanup.Intro", { count: orphans.length })
    const rows = orphans.map((r, idx) => {
      const issueText = r.issues.map(issueLabel).join(", ")
      return `<tr>
        <td><input type="checkbox" class="bc-orphan-cb" data-idx="${idx}" checked /></td>
        <td>${escapeHTML(r.doc.name || "(unnamed)")}</td>
        <td><em>${escapeHTML(issueText)}</em></td>
      </tr>`
    }).join("")

    const content = `
      <div class="bc-cleanup-dialog">
        <p>${escapeHTML(intro)}</p>
        <p>
          <button type="button" class="bc-orphan-select-all">${escapeHTML(game.i18n.localize("BENEOS.Cleanup.SelectAll"))}</button>
          <button type="button" class="bc-orphan-deselect-all">${escapeHTML(game.i18n.localize("BENEOS.Cleanup.DeselectAll"))}</button>
        </p>
        <table style="width:100%; border-collapse:collapse;">
          <thead><tr><th style="width:32px;"></th><th>Name</th><th>Issues</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `

    let dialogResult = null
    try {
      dialogResult = await foundry.applications.api.DialogV2.wait({
        window: { title: game.i18n.localize("BENEOS.Cleanup.Title") },
        classes: ["dialog", "app", "window-app", "beneos-cloud-app"],
        position: { width: 640, height: "auto" },
        content,
        buttons: [
          { action: "delete", label: game.i18n.localize("BENEOS.Cleanup.DeleteSelected"), default: true,
            callback: (event, button, dialog) => {
              const root = dialog.element ?? dialog
              const indices = Array.from(root.querySelectorAll(".bc-orphan-cb"))
                .filter(cb => cb.checked)
                .map(cb => parseInt(cb.dataset.idx, 10))
                .filter(n => Number.isFinite(n))
              return { action: "delete", indices }
            }
          },
          { action: "relink", label: game.i18n.localize("BENEOS.Cleanup.RelinkSelected"),
            callback: (event, button, dialog) => {
              const root = dialog.element ?? dialog
              const indices = Array.from(root.querySelectorAll(".bc-orphan-cb"))
                .filter(cb => cb.checked)
                .map(cb => parseInt(cb.dataset.idx, 10))
                .filter(n => Number.isFinite(n))
              return { action: "relink", indices }
            }
          },
          { action: "cancel", label: game.i18n.localize("BENEOS.Cleanup.Cancel"), callback: () => ({ action: "cancel" }) }
        ],
        render: (event, dialog) => {
          const root = dialog?.element ?? dialog
          root.querySelector(".bc-orphan-select-all")?.addEventListener("click", () => {
            root.querySelectorAll(".bc-orphan-cb").forEach(cb => cb.checked = true)
          })
          root.querySelector(".bc-orphan-deselect-all")?.addEventListener("click", () => {
            root.querySelectorAll(".bc-orphan-cb").forEach(cb => cb.checked = false)
          })
        },
        rejectClose: false
      })
    } catch (err) {
      console.warn("[Beneos Cloud] OrphanCleanup dialog failed", err)
      return
    }

    if (!dialogResult || (dialogResult.action !== "delete" && dialogResult.action !== "relink")) return
    const selectedIndices = Array.isArray(dialogResult.indices) ? dialogResult.indices : []
    if (!selectedIndices.length) return

    const packName = actorPack.collection || actorPack.metadata?.id || "world.beneos_module_actors"
    // Beide Zweige schreiben in derselben Kette wie Installation und
    // Startpruefung (stre-T-233), entsperren ueber den Zaehler und sperren im
    // finally. Die Sperre wird erst in der Kette gelesen.
    const imRiegel = (schreibe) => inDerKette(async () => {
      const wasLocked = actorPack.locked
      if (wasLocked) await entsperre([actorPack])
      let wurf = null
      try {
        await schreibe()
      } catch (f) {
        wurf = f
        throw f
      } finally {
        if (wasLocked) await sperreNach([actorPack], wurf)
      }
    }, { beimWarten: wartehinweis })

    // Relink branch: instead of deleting, we set folder=null on the
    // selected entries. The compendium view then shows them at the pack
    // root, which fixes the "folder expanded but entries invisible" case
    // caused by stale folder references.
    if (dialogResult.action === "relink") {
      const updates = selectedIndices
        .map(i => orphans[i]?.doc?.id)
        .filter(Boolean)
        .map(id => ({ _id: id, folder: null }))
      if (!updates.length) return
      try {
        await imRiegel(() => Actor.implementation.updateDocuments(updates, { pack: packName }))
        try { await _beneosRefreshOpenPackWindows(actorPack) } catch (e) { /* refresh failed */ }
      } catch (err) {
        console.error("[Beneos Cloud] OrphanCleanup relink failed", err)
        ui.notifications?.error?.(game.i18n.format("BENEOS.Cleanup.RelinkFailed", { error: err?.message || game.i18n.localize("BENEOS.Cloud.Notification.UnknownError") }))
        return
      }
      ui.notifications?.info?.(game.i18n.format("BENEOS.Cleanup.RelinkDone", { count: updates.length }))
      return
    }

    // Delete branch (default).
    const confirmResult = await foundry.applications.api.DialogV2.wait({
      window: { title: game.i18n.localize("BENEOS.Cleanup.Title") },
      content: `<p>${game.i18n.format("BENEOS.Cleanup.ConfirmDelete", { count: selectedIndices.length })}</p>`,
      buttons: [
        { action: "yes", label: game.i18n.localize("BENEOS.Cleanup.DeleteSelected"), default: true, callback: () => "yes" },
        { action: "no",  label: game.i18n.localize("BENEOS.Cleanup.Cancel"),                          callback: () => "no"  }
      ],
      rejectClose: false
    }).catch(() => "no")
    if (confirmResult !== "yes") return

    const ids = selectedIndices.map(i => orphans[i]?.doc?.id).filter(Boolean)
    if (!ids.length) return
    try {
      await imRiegel(() => Actor.implementation.deleteDocuments(ids, { pack: packName }))
      try { await _beneosRefreshOpenPackWindows(actorPack) } catch (e) { /* refresh failed */ }
    } catch (err) {
      console.error("[Beneos Cloud] OrphanCleanup delete failed", err)
      ui.notifications?.error?.(game.i18n.format("BENEOS.Cleanup.Failed", { error: err?.message || game.i18n.localize("BENEOS.Cloud.Notification.UnknownError") }))
      return
    }
    ui.notifications?.info?.(game.i18n.format("BENEOS.Cleanup.Done", { count: ids.length }))
  }

  async importTokenToCompendium(tokenArray, event, isBatch = false) {
    // Fix #C5: see importItemToCompendium for rationale.
    if (!isBatch) this.noWorldImport = false

    BeneosUtility.debugMessage("Importing token to compendium", tokenArray, event, isBatch)

    // Punkt 1 — Folder-Restruktur: per-token folder paths are computed
    // inside the loop now ("Beneos Creatures / [SRD|Beneos Originals] /
    // <Type> / CR <X>"), in both the world Actor-Directory and the
    // compendium pack. The legacy flat "Beneos Actors" world folder is no
    // longer created automatically; pre-existing installs keep their old
    // folders by direction (no migration).

    let tNow = Math.floor(Date.now() / 1000) // Get the current date in seconds
    let properName

    let actorDataPF2
    let packName = "world.beneos_module_actors"
    let actorPack = BeneosUtility.getActorPack()
    if (game.system.id == "pf2e") {
      let rPF2 = await fetch("modules/beneos-module/scripts/generic_npc_pf2.json")
      actorDataPF2 = await rPF2.json()
    }

    let journalPack = BeneosUtility.getJournalPack()
    if (!actorPack || !journalPack) {
      ui.notifications.error(game.i18n.localize("BENEOS.Cloud.Notification.CompendiumMissing"))
      return
    }
    let actorRecords = await actorPack.getIndex()
    let journalRecords = await journalPack.getIndex()

    if (!isBatch) { // Lock/Unlock only in single install mode
      await entsperre([actorPack, journalPack])
    }
    // stre-T-233: siehe importItemToCompendium, das finally steht am Ende.
    let tokenGesperrt = isBatch
    let wurf = null
    try {

    for (let tokenKey in tokenArray) {
      let tokenData = tokenArray[tokenKey]
      // Get the common actor data
      let actorData = tokenData.actorJSON
      if (actorDataPF2) {
        let name = tokenData.actorJSON.name
        actorData = actorDataPF2
        actorDataPF2.name = name
      }

      let finalFolder = `beneos_assets/cloud/tokens/${tokenKey}`
      // EINMAL je Kreatur gelesen, damit Upload, Dokument, Zwischenspeicher
      // und Pruefung garantiert denselben Wert sehen. Ein Schalter, der
      // mitten in einer Installation umgestellt wird, wuerde sonst eine
      // halb gestreamte Kreatur hinterlassen.
      const streamt = _beneosKreaturStreamt()
      /*
       * DIE POSENLISTE ENTSCHEIDET UEBER DAS JOURNALBILD, nicht ein Schalter.
       *
       * Das Tor hat fuer Kreaturen keinen Rueckfall auf den Ursprung, gemessen
       * am 08.11.2026 im Worker. Was der Spiegel nicht traegt, ist am Tor nicht
       * zu haben, und eine Abweisung ist ein HTTP 200 mit 42 Byte, also ein
       * stiller Fehlschlag. Das Journalbild kommt mit `OP-PRJ-135` in den
       * Spiegel, und dessen Schalter steht auf `aus`.
       *
       * Ein Abruf je Kreatur, und die Liste wird in der Nachpruefung ohnehin
       * gebraucht; sie liegt danach fuenf Minuten im Zwischenspeicher.
       */
      const posenVorab = streamt
        ? await posenliste(`${KREATUR_PRAEFIX}${tokenKey}`)
        : null
      /*
       * KEINE LISTE UND KEIN TOKEN AM TOR: NICHT INSTALLIEREN, stre-T-684.
       *
       * Die Cloud kann eine Kreatur ausliefern, deren Dateien der Spiegel
       * noch nicht traegt (gemessen an `000-srd_priest`, 01.12. und
       * 05.12.2026). Ohne diese Frage entstanden Akteur und Journal mit
       * Adressen, die nie laden, und der Klick blieb fuer den Kunden ohne
       * Ergebnis. Die Frage steht VOR dem ersten Ordner, also vor jeder
       * Datei und jedem Dokument; nur das Entsperren der Kompendien liegt
       * davor, und das finally sperrt sie wieder. Nur ein belegtes "fehlt"
       * (Token 404) haelt an; "nicht geprueft" installiert wie bisher, die
       * Begruendung steht an `kreaturAmTor`.
       *
       * Belegt ist das "fehlt" auch, wenn die Cloud KEIN Bild liefert: eine
       * leere Bilderliste heisst `nb_variants` 0 (foundry-manager.php,
       * get_token), und ohne Liste gibt es dann nichts zu installieren.
       * Gemessen auf 30003 am 05.12.2026: Priest kam so, der Install legte
       * nur einen leeren Ordner an und meldete der Karte "fertig". Von den
       * 752 Kreaturen im Katalog trugen 749 eine Liste; die drei ohne Liste
       * gaben auch fuer das Token 404, keine davon installierte mit Inhalt.
       *
       * Die leere Bilderliste gilt in JEDER Betriebsart, stre-T-865: im
       * download-Betrieb und ohne Streaming lief Priest genauso still durch,
       * nur ohne Tor. Ohne Liste und ohne Bild gibt es nirgends etwas zu
       * installieren. Mit Liste (nur im Streambetrieb) bleibt alles wie es war.
       */
      const bilder = tokenData?.tokenImages
      const ohneBild = Array.isArray(bilder) && bilder.length === 0
      if (posenVorab === null && ohneBild) {
        this.meldeKreaturNichtVerfuegbar(tokenKey, tokenData, isBatch)
        continue
      }
      if (streamt && posenVorab === null) {
        const erstesToken = bilder?.[0]?.token?.filename
        const amTor = _beneosKreaturDateiOk(erstesToken)
          ? await kreaturAmTor(`${KREATUR_PRAEFIX}${tokenKey}`, erstesToken)
          : null
        if (amTor === false) {
          this.meldeKreaturNichtVerfuegbar(tokenKey, tokenData, isBatch)
          continue
        }
      }
      try {
        await foundry.applications.apps.FilePicker.implementation.createDirectory("data", "beneos_assets");
      } catch (err) {
      }
      try {
        await foundry.applications.apps.FilePicker.implementation.createDirectory("data", "beneos_assets/cloud");
      } catch (err) {
      }
      try {
        await foundry.applications.apps.FilePicker.implementation.createDirectory("data", "beneos_assets/cloud/tokens");
      } catch (err) {
      }
      try {
        await foundry.applications.apps.FilePicker.implementation.createDirectory("data", finalFolder);
      } catch (err) {
      }
      // Add journal entry
      let journalData = tokenData.journalJSON

      // MO-115: alle Dateien der Kreatur VOR der Variantenschleife, mit der
      // Streamentscheidung je Variante, der Frist der Kreatur und dem Abbruch
      // bei Totalausfall. Begruendung bei `_beneosKreaturVorholen`. Was nicht
      // ankommt, wird nach der Schleife gemeldet, und die Signatur bleibt
      // leer, damit der naechste Lauf die Kreatur neu holt.
      const vorab = await _beneosKreaturVorholen(tokenData.tokenImages, tokenKey, { streamt, posen: posenVorab })
      const fehlend = vorab.fehlend
      const signatur = fehlend.length ? "" : (tokenData?.contentSignature ?? "")

      for (let i = 0; i < tokenData.tokenImages.length; i++) {
        let fullId = tokenKey + "_" + (i + 1)

        // DER DATEINAME ENTSCHEIDET MIT, und zwar je Variante.
        //
        // Siehe `_beneosKreaturDateiOk()`: ein Name, der kein gewoehnlicher
        // Dateiname ist, darf kein Pfadstueck einer Adresse werden. Faellt
        // eine Variante durch, bekommt SIE Dateien, auch wenn der Rest der
        // Kreatur streamt. Das ist der Ausgang, der nichts kaputt macht: eine
        // Datei auf der Platte ist immer brauchbar, eine Adresse mit `..`
        // darin nicht.
        // Gerechnet in `_beneosKreaturVorholen`, damit Holen und Schreiben
        // dieselbe Entscheidung tragen (MO-115).
        const variantStreamt = vorab.dateien[i].variantStreamt

        /*
         * DAS JOURNALBILD BEKOMMT SEINE EIGENE FRAGE, und das ist nicht
         * Vorsicht, sondern notwendig: sein Dateiname ist ein ANDERER als der
         * des Tokens, und die Zeilen darueber pruefen ihn nicht. Ohne diese
         * Frage koennte ein Journalname mit `..` darin in eine Adresse geraten,
         * waehrend Token und Draufsicht sauber sind.
         *
         * Der Ausgang ist derselbe wie oben und macht nichts kaputt: faellt
         * der Name durch, wird das Journalbild oertlich geschrieben, auch wenn
         * der Rest der Variante streamt. Eine Datei auf der Platte ist immer
         * brauchbar.
         */
        const journalNameRoh = tokenData.tokenImages[i].journal?.filename
        const imSpiegel = vorab.dateien[i].imSpiegel
        const journalStreamt = vorab.dateien[i].journalStreamt
        if (variantStreamt && !journalStreamt) {
          /*
           * ZWEI URSACHEN, ZWEI SAETZE. Ein Name, der keine Adresse werden
           * kann, ist ein Katalogdefekt und muss als solcher gelesen werden.
           * Ein Journalbild, das noch nicht im Spiegel liegt, ist der NORMALE
           * Zustand bis zum Volldurchgang von `OP-PRJ-135` und keine Stoerung.
           * Ein gemeinsamer Satz haette den zweiten Fall als Fehler gemeldet
           * und den ersten unter hunderten Zeilen begraben.
           */
          if (!_beneosKreaturDateiOk(journalNameRoh)) {
            console.warn(
              `[Beneos Cloud] Token ${tokenKey} variant ${i + 1} ships a journal filename that `
              + `cannot go into an address; the journal image is installed locally instead.`
            )
          } else {
            BeneosUtility.debugMessage(
              `Journal image of ${tokenKey} variant ${i + 1} is not named in the pose list`
              + ` (${imSpiegel.zustand === null ? "no list" : "not in mirror"}),`
              + ` installing it locally.`
            )
          }
        }
        /*
         * DER DATEINAME KOMMT AUS DER LISTE, wenn gestreamt wird, und nicht
         * aus der Antwort der Cloud. Beide sollten gleich sein; weichen sie
         * ab, gilt die Liste, denn sie beschreibt den Spiegel, und nur was
         * dort liegt, ist am Tor zu haben.
         */
        const journalAdressName = journalStreamt ? imSpiegel.pfad : journalNameRoh
        if (streamt && !variantStreamt) {
          console.warn(
            `[Beneos Cloud] Token ${tokenKey} variant ${i + 1} ships a filename that cannot go `
            + `into an address; this variant is installed locally instead of streamed.`
          )
        }

        // Das 2.5D-Token liegt im Streambetrieb am Tor und wird nicht
        // geschrieben. Die Antwort der Cloud traegt die Bytes weiterhin;
        // sie zu verwerfen kostet nichts, und der Umbau des Endpunkts auf
        // eine Dateiliste ist ein eigenes Paket (`OP-PRJ-146`).
        // `OP-PRJ-146`: `base64Response` und `blob` sind weg, der
        // Umschlag liegt jetzt in `_beneosBildDatei()`.
        let file
        if (!variantStreamt) {
          file = vorab.dateien[i].token
          if (file) await _beneosSafeUpload(finalFolder, file, `token ${tokenKey} variant ${i + 1} token`);
        }

        /*
         * Das Journalbild liegt im Streambetrieb am Tor und wird nicht
         * geschrieben. Es ist 3840x2160 und damit der zweitgroesste Posten
         * einer Kreatur, 0,208 MB je Variante und rund 316 MB ueber den
         * Bestand. Der Betreiber hat es ausdruecklich eingeschlossen, mit
         * Begruendung: der Spielleiter zeigt es am Fernseher, wenn die Gruppe
         * gegen die Kreatur kaempft, es ist also Spielmittel und nicht
         * Schmuck. Siehe `OP-PRJ-137`.
         */
        if (!journalStreamt) {
          file = vorab.dateien[i].journal
          if (file) await _beneosSafeUpload(finalFolder, file, `token ${tokenKey} variant ${i + 1} journal`);
        }

        file = vorab.dateien[i].avatar
        if (file) await _beneosSafeUpload(finalFolder, file, `token ${tokenKey} variant ${i + 1} avatar`);

        // `*-top.webp` companion. Top-down used to be optional here: a
        // variant that shipped without one was skipped with nothing but a
        // debug line, while the post-install check demanded all four aspects
        // and reported a file that was never supposed to exist. Product rule
        // since 2026-08-21: a creature is only correct WITH a top-down, so a
        // missing one is a real defect in the catalog and gets said out loud
        // instead of being swallowed.
        const topData = tokenData.tokenImages[i].top
        if (variantStreamt) {
          // Nicht hochgeladen, also auch nicht "uploaded". Was zaehlt, ist
          // ob die Cloud die Datei NENNT: dann liegt sie im Spiegel, und die
          // Posenliste ist die Instanz, die das im Betrieb beantwortet.
          if (topData) topData._beneosTopVerfuegbar = !!topData.filename
          if (!topData?.filename) {
            console.warn(
              `[Beneos Cloud] Token ${tokenKey} variant ${i + 1} ships without a top-down image. `
              + `Top-down is mandatory; this variant should not be in the catalog.`
            )
          }
        } else if (_beneosBildDa(topData)) { // `OP-PRJ-146`, nicht auf Bytes pruefen
          // `OP-PRJ-146`: diese Stelle darf bei einem Fehlschlag NICHT
          // ueberspringen. Der Rueckgabewert des Uploads steuert unten den
          // Prototyp, und ein `continue` liesse `_beneosTopVerfuegbar`
          // undefined; der Prototyp zeigte dann auf eine Datei, die nicht da
          // ist, und das ist genau der 404-Fall aus M8.3.39.
          const topFile = vorab.dateien[i].top
          // Fix M8.3.39: remember whether the top file actually landed on disk.
          // The prototype-token swap below must only point at -top.webp when
          // the upload succeeded; otherwise we leave a dangling reference that
          // 404s on the canvas (matches the user-report top.webp 404 spam).
          const topUpload = topFile
            ? await _beneosSafeUpload(finalFolder, topFile, `token ${tokenKey} variant ${i + 1} top`)
            : null
          topData._beneosTopVerfuegbar = !!(topUpload && topUpload.path)
        } else {
          console.warn(
            `[Beneos Cloud] Token ${tokenKey} variant ${i + 1} ships without a top-down image. `
            + `Top-down is mandatory; this variant should not be in the catalog.`
          )
        }

        // Create the journal entry
        let newJournal
        if (journalData) {
          /*
           * DIE SCHLUESSELFREIE FORM STEHT IM DOKUMENT, nicht die Toradresse.
           *
           * Ein Journaldokument verlaesst die Welt: es wird exportiert,
           * weitergegeben und in andere Module gezogen. Eine Toradresse darin
           * traegt den Streamschluessel im Pfad, und damit koennte ein Dritter
           * am Tor abrufen. Was hier steht, ist `beneos://c/<release>/<datei>`
           * und ist absichtlich keine abrufbare Adresse.
           *
           * Gelesen wird sie von `beneosBildAusVorrat` beim Render der Seite,
           * und dort entsteht die Adresse von heute. Gemessen am 08.11.2026:
           * `JournalEntryPage.src` ist ein `StringField` ohne Endungspruefung
           * und ohne Kategorienfilter, nimmt diese Form also unveraendert an.
           */
          journalData.pages[0].src = journalStreamt
            ? _beneosKreaturPlatzhalter(tokenKey, journalAdressName)
            : `${finalFolder}/${tokenData.tokenImages[i].journal.filename}`
          journalData.name = actorData.name + " " + (i + 1)
          let journal = new JournalEntry(journalData);
          if (journal) {
            // Search for existing journal entry. By name only: a JournalEntry has
            // no img field (v13, v14), so comparing it matched undefined to undefined.
            let existingJournal = journalRecords.find(j => j.name == journal.name)
            if (existingJournal) {
              BeneosUtility.debugMessage("Deleting existing journal", existingJournal._id)
              try {
                await JournalEntry.deleteDocuments([existingJournal._id], { pack: "world.beneos_module_journal" })
              } catch (err) {
                console.warn("[Beneos Cloud] Error deleting existing journal", err)
              }
            }
            newJournal = await insKompendiumImportieren(journalPack, journal);
            await newJournal.setFlag("world", "beneos", { tokenkey: tokenKey, fullId: fullId, idx: i, installDate: tNow, contentSignature: signatur })
          }
        } else {
          BeneosUtility.debugMessage("No journal data for token", tokenKey)
        }

        if (actorData) {
          // Der Avatar bleibt oertlich, in jedem Betrieb. Begruendung im
          // Kopf von `_beneosKreaturStreamt()`: er steht in `Actor.img`,
          // einem Feld, das jeder Spieler liest, und der Actor-Browser zeigt
          // ihn auch ohne Netz.
          actorData.img = `${finalFolder}/${tokenData.tokenImages[i].avatar.filename}`
          const tokenDatei = tokenData.tokenImages[i].token.filename
          actorData.prototypeToken.texture.src = kreaturBildZiel({
            tokenKey, name: tokenDatei, streamt: variantStreamt, adresse: _beneosKreaturPlatzhalter,
          })
          // Top-Down swap is gated on the asset actually having been uploaded
          // by the loop above. Every token in scope of an account is supposed
          // to ship with a -top.webp; if it didn't arrive, that's a server-
          // side anomaly and we don't pretend the prototype points at a real
          // file. Per-token rendering overrides (cloudRendering.topDownScale /
          // tokenizedScale) still apply.
          try {
            const installStyle = game.settings.get(BeneosUtility.moduleID(), "beneos-default-install-style")
            // `image64` steht hier ABSICHTLICH nicht mehr mit in der Frage.
            // Im Streambetrieb werden die Bytes verworfen, und mit
            // `OP-PRJ-146` schickt der Endpunkt sie gar nicht mehr; eine
            // Verfuegbarkeit, die an ihnen haengt, kippt dann stillschweigend
            // auf 2.5D, obwohl die Draufsicht am Tor liegt. Was zaehlt, steht
            // in `_beneosTopVerfuegbar`: im Downloadzweig, dass der Upload
            // angekommen ist, im Streamzweig, dass die Cloud die Datei nennt.
            const topAssetAvailable = !!(topData?.filename && topData._beneosTopVerfuegbar)
            if (installStyle === "topdown" && topAssetAvailable) {
              // 05.11.2026: der Dateiname kommt aus der Antwort der Cloud und
              // wird nicht mehr durch Textersatz gebildet. `topData.filename`
              // ist genau die Datei, die die Schleife oben hochgeladen oder
              // am Tor belassen hat; der Textersatz war eine Annahme darueber,
              // wie sie heisst.
              actorData.prototypeToken.texture.src = kreaturBildZiel({
                tokenKey, name: topData.filename, streamt: variantStreamt, adresse: _beneosKreaturPlatzhalter,
              })
            } else if (installStyle === "topdown" && !topAssetAvailable) {
              // User picked Top-Down as default but the cloud response did
              // not include a top variant. Keep the prototype on 2.5D and
              // surface a warning so the user understands what happened.
              try {
                ui.notifications?.warn?.(
                  game.i18n.format("BENEOS.Cloud.Notification.TopDownMissing", { name: actorData.name })
                )
              } catch (e) { /* notifications not ready yet */ }
            }
            // Scale UND Anchor aus demselben Resolver wie ueberall sonst.
            // Vorher wurde hier nur der Scale von Hand aus dem Flag
            // gelesen: ohne Varianten-Praezedenz (die `-2-top.webp` also
            // mit dem Wert der `-1` versorgt) und ohne Anchor, weshalb
            // Top-Down-Prototypes auf 0.5/0.5 stehenblieben, bis der
            // Anwender einmal den HUD-Toggle betaetigte.
            const finalSrc = actorData.prototypeToken.texture.src
            // Der Resolver liest die Flags ueber getFlag. Hier liegt aber
            // noch kein Actor-Dokument vor, nur der rohe Cloud-JSON, also
            // reichen wir einen minimalen Traeger mit derselben Signatur
            // durch statt die Aufloesungslogik zu duplizieren.
            const flagCarrier = { getFlag: (scope, key) => actorData?.flags?.[scope]?.[key] }
            const profile = BeneosUtility.getBeneosRenderProfile(flagCarrier, finalSrc)
            if (actorData.prototypeToken.texture) {
              actorData.prototypeToken.texture.scaleX = profile.scale
              actorData.prototypeToken.texture.scaleY = profile.scale
              actorData.prototypeToken.texture.anchorX = profile.anchorX
              actorData.prototypeToken.texture.anchorY = profile.anchorY
            }
            // `prototypeToken.scale` war ein V9-Feld und wird von V13 beim
            // Anlegen des Dokuments verworfen, also ersatzlos entfernt.
          } catch (e) { /* setting not registered yet, fall back to 2.5D */ }
          // The import used to rewrite exactly two fields, actorData.img and
          // prototypeToken.texture.src, and never looked at the embedded
          // items. Anything they carried survived verbatim, including spell
          // icons pointing into the authoring asset tree. Normalise them here,
          // the last moment before the document exists.
          try {
            const _bnIcons = await normalizeEmbeddedItems(actorData)
            if (_bnIcons > 0) {
              console.log(`Beneos | ${tokenKey}: ${_bnIcons} embedded item icon(s) redirected to the module icon pool`)
            }
          } catch (err) {
            console.warn("Beneos | embedded item normalisation failed, importing as authored", err)
          }
          // Cloud creatures do not go through the pack installer, so they never
          // saw the V13 -> V14 bridge. Without it V14 answers the V13 list
          // `detectionModes` with an empty object and the creature arrives
          // without its senses. The gate falls back to V13 when `_stats` is
          // missing, which means "migrate", and a failure here is loud on
          // purpose: a silent one would rebuild the exact defect this prevents.
          if (packNeedsV14Migration(actorData)) migrateActorForV14(actorData)
          let actor = new CONFIG.Actor.documentClass(actorData);
          if (actor) {
            // Search if we have already an actor with the same name in the compendium
            let existingActor = actorRecords.find(a => a.name == actor.name && a.img == actorData.img)
            if (existingActor) {
              BeneosUtility.debugMessage("Deleting existing actor", existingActor._id, packName)
              try {
                await Actor.implementation.deleteDocuments([existingActor._id], { pack: packName });
              } catch (err) {
                console.warn("[Beneos Cloud] Error deleting existing actor", err)
              }
            }
            // Punkt 1 — Folder-Restruktur: compute the new path
            // "Beneos Creatures / [SRD|Beneos Originals] / <Type> / CR <X>"
            // for both the compendium folder and the world folder, so the
            // compendium-doc and (later) the world-copy land in matching
            // structured folders. Source-bucket detection is shared with V2.
            const tokenDb = game.beneos.databaseHolder.getTokenDatabaseInfo(tokenKey)
            const rawBucket = BeneosUtility.getSourceBucket(tokenDb, "token", tokenKey)
            const folderBucket = BeneosUtility.getFolderBucket(rawBucket)
            let creatureType = tokenDb?.properties?.type?.[0] ?? "Unknown"
            creatureType = creatureType.charAt(0).toUpperCase() + creatureType.slice(1)
            const crFolder = BeneosUtility.formatCrFolder(tokenDb?.properties?.cr)
            const beneosSegments = ["Beneos Creatures", folderBucket, creatureType, crFolder]
            const compendiumLeaf = await BeneosUtility.ensureBeneosFolderPath(
              { type: "Actor", scope: "compendium", pack: "world.beneos_module_actors" },
              beneosSegments
            )
            // And then create it again
            let imported = await insKompendiumImportieren(actorPack, actor, compendiumLeaf?.id ? { folder: compendiumLeaf.id } : undefined);
            // Fix #C3: only mark as installed when import actually succeeded; previous
            // code accessed `imported.name` unconditionally, which crashed silently for
            // failed imports and could leave half-written settings.
            if (imported?.id) {
              properName = imported.name
              if (compendiumLeaf?.id && imported.folder?.id !== compendiumLeaf.id) {
                try { await imported.update({ folder: compendiumLeaf.id }) }
                catch (err) { BeneosUtility.debugMessage("Folder assign failed (compendium actor)", err) }
              }
              // Stage 13a: pull rendering metadata (per-token scale +
              // FX presets + fxEnabled) from the cloud-delivered
              // actorJSON. The cloud may not yet ship this object, so
              // we default to an empty `rendering: {}` — that's
              // forward-compatible: getBeneosScale falls through to
              // the BENEOS_SCALE_* constants when fields are absent.
              // Stage 13a-Polish: explicit isBeneosCreature marker so
              // future features can gate Beneos-only behavior on a
              // boolean instead of relying on flag-existence
              // truthiness.
              const cloudRenderingFlag = actorData?.flags?.world?.beneos?.rendering || {}
              await imported.setFlag("world", "beneos", {
                tokenKey, fullId, idx: i,
                journalId: newJournal?.id,
                installationDate: Date.now(),
                isBeneosCreature: true,
                rendering: cloudRenderingFlag,
                contentSignature: signatur
              })
              BeneosUtility.beneosTokens[fullId] = {
                actorName: imported.name,
                avatar: actorData.img,
                token: actorData.prototypeToken.texture.src,
                // Top-Down Stage 1: remember the top-webp path when the
                // cloud included it; null otherwise so Stage 2 (mode
                // switch) can detect old-cache entries that need a
                // re-install.
                topDown: registerTopDown({
                  tokenKey, topName: topData?.filename, variantStreamt, adresse: _beneosKreaturPlatzhalter,
                }),
                actorId: imported.id,
                installDate: tNow,
                contentSignature: signatur,
                journalId: newJournal?.id,
                folder: finalFolder,
                tokenKey: tokenKey,
                fullId: fullId,
                number: i + 1
              }
              // World import — only the first token of a multi-variant series.
              // Two paths depending on whether this is a first install or an update:
              //   - First install: import a fresh world copy and stamp originalName.
              //   - Update: propagate to existing world actors (and scene tokens),
              //     skipping anything the DM has renamed.
              if (!this.noWorldImport && i == 0) {
                const worldLeaf = await BeneosUtility.ensureBeneosFolderPath(
                  { type: "Actor", scope: "world" },
                  beneosSegments
                )
                const existingWorldActors = game.actors.filter(a =>
                  a.getFlag("world", "beneos")?.fullId === fullId
                )
                if (existingWorldActors.length === 0) {
                  // First install: drop a fresh world copy and stamp the
                  // original compendium name so future updates can verify
                  // the world actor hasn't been renamed by the DM.
                  const newWorldActor = await game.actors.importFromCompendium(actorPack, imported.id, worldLeaf?.id ? { folder: worldLeaf.id } : {});
                  if (newWorldActor) {
                    const flag = newWorldActor.getFlag("world", "beneos") || {}
                    // Stage 13a: rendering ships with the cloud actorJSON
                    // and was already merged into the compendium imported
                    // actor's flag (line 1786). importFromCompendium
                    // copies that flag-tree, so it lands here too. We
                    // just preserve it via spread; if the import dropped
                    // it, fall back to the cloud value.
                    // Stage 13a-Polish: ensure isBeneosCreature is set
                    // explicitly on the world copy too.
                    const cloudRenderingFlag = actorData?.flags?.world?.beneos?.rendering || {}
                    await newWorldActor.setFlag("world", "beneos", {
                      ...flag,
                      originalName: imported.name,
                      installationDate: Date.now(),
                      isBeneosCreature: true,
                      rendering: flag.rendering || cloudRenderingFlag
                    })
                  }
                } else {
                  // Update: cascade the new compendium data to matching
                  // world actors and their scene tokens. The options bag
                  // carries the context the dispatcher needs for the
                  // "install as new copy" and "reset & reinstall" handlers.
                  await this._propagateTokenUpdateToWorld(fullId, imported, existingWorldActors, {
                    actorPack,
                    beneosSegments,
                    tokenKey,
                    contentSignature: signatur,
                    cloudRenderingFlag
                  })
                }
              }
            } else {
              console.error("BeneosModule: Token actor import failed for", tokenKey, fullId)
            }
          } else {
            // Fix #C3: previous code referenced an undefined `records` variable here,
            // which threw ReferenceError and crashed the entire batch. Use the data we have.
            this.importErrors?.push("Error in creating actor " + (actorData?.name ?? tokenKey))
            console.error("BeneosModule: Error creating actor for", tokenKey, actorData?.name)
          }
        } else {
          BeneosUtility.debugMessage("No actor data for token", tokenKey)
          ui.notifications.error(game.i18n.format("BENEOS.Cloud.Notification.TokenInstallError", { key: tokenKey }))
        }
      }
      _beneosFehlendMelden(actorData?.name || tokenKey, fehlend)
      // Pass the images themselves, not their count: the expectation is then
      // built from what the server actually offered, filenames included.
      const _bnHealthToken = await _beneosValidateInstalledAsset("token", tokenKey, tokenData?.tokenImages || 1, { streamt })
      // Anything still missing after the first pass gets one sequential retry
      // before it counts as a failure, mirroring the battlemap installer.
      // Not after the prefetch gave up (deadline or three failures in a row):
      // the retry has no deadline of its own and would hang on the same server.
      if (!vorab.abgebrochen) await _beneosRepairMissingAspects("token", tokenKey, _bnHealthToken)
      // Used to be gated on isBatch, so a single install recorded nothing at
      // all and neither the summary nor telemetry ever saw it.
      if (_bnHealthToken.aspectsMissing.length > 0) {
        this.importErrors.push({ kind: "token", key: tokenKey, missing: _bnHealthToken.aspectsMissing })
        _beneosTrackAssetInstallError("token", tokenKey, _bnHealthToken)
      }

      let toSave = JSON.stringify(BeneosUtility.beneosTokens)
      // DEBUG : BeneosUtility.debugMessage("Saving data :", toSave)
      await game.settings.set(BeneosUtility.moduleID(), 'beneos-json-tokenconfig', toSave) // Save the token config !

      // Eine Installation macht jede gemerkte Antwort ueber vorhandene
      // Ansichten falsch. Ohne Argument, weil der Releasename hier nicht
      // vorliegt und ein gebildeter Name genau der Fehler waere, den dieses
      // Paket beseitigt. Der Preis ist ein Abruf je Kreatur danach.
      posenVergessen()

      if (!isBatch) { // Lock/Unlock only in single install mode
        this.sendChatMessageResult(event, "Token", properName)
        await sperre([actorPack, journalPack])
        tokenGesperrt = true
        // Refresh any open compendium windows so the freshly imported actors
        // become visible without a manual close+reopen. Failure is silent
        // because this is a UX polish step, not a correctness requirement.
        try { await _beneosRefreshOpenPackWindows(actorPack) } catch (e) { /* refresh failed */ }
        try { await _beneosRefreshOpenPackWindows(journalPack) } catch (e) { /* refresh failed */ }
        // Fix #C2: see importItemToCompendium for rationale.
        game.beneos?.cloudWindowV2?.notifyInstallEnded?.(tokenKey, true)
        // Fix #B-1d: place any tokens whose drop position was registered while
        // the import was running (cloud-drag onto canvas). No-op if there were none.
        await this.drainPendingCanvasDrops(tokenKey)
      } else {
        this.updateInstalledAssets() // Update the installed assets count
      }
    }

    } catch (f) {
      wurf = f
      throw f
    } finally {
      if (!tokenGesperrt) await sperreNach([actorPack, journalPack], wurf)
    }
  }

  async batchInstall(assetList) {
    // Per-kind compat gate. We bucket the batch by kind, run the gate once
    // per kind that's actually present, and drop blocked kinds before the
    // animation starts. Hard-blocked kinds (item/spell on non-dnd5e) emit
    // an info dialog and silently disappear from the queue. The soft-warn
    // for tokens/maps fires once with a session-bypass option. Dnd5e takes
    // a single property-read fast path inside confirmSystemCompat.
    const kindOrder = ["item", "spell", "token"]; // hard-blocked first so info dialogs come first
    const buckets = { token: {}, item: {}, spell: {} };
    for (let key in assetList) {
      const asset = assetList[key];
      if (asset.type === "actor" || asset.type === "token") buckets.token[key] = asset;
      else if (asset.type === "item")  buckets.item[key]  = asset;
      else if (asset.type === "spell") buckets.spell[key] = asset;
    }
    const filteredAssets = {};
    for (const kind of kindOrder) {
      const entries = buckets[kind];
      if (!Object.keys(entries).length) continue;
      if (!await BeneosUtility.confirmSystemCompat(kind)) continue;
      Object.assign(filteredAssets, entries);
    }
    if (Object.keys(filteredAssets).length === 0) return;

    // Stage 14: User-choice dialog when many creatures land in the same
    // batch. Notorious-bulk-downloaders inflate the world DB + actor sidebar
    // when 100s of tokens get a world copy each. Offer compendium-only as
    // an opt-in (creature-count drives the prompt; items/spells follow the
    // choice when triggered). Threshold: > 5 creatures.
    const creatureCount = Object.values(filteredAssets)
      .filter(a => a.type === "actor" || a.type === "token").length
    let deferWorldImport = false
    if (creatureCount > 5) {
      // Use DialogV2.wait so the Beneos theme classes actually take effect
      // (legacy `new Dialog()` ignores them, producing an off-theme grey box).
      let choice
      try {
        choice = await foundry.applications.api.DialogV2.wait({
          window: { title: game.i18n.localize("BENEOS.Cloud.BulkInstall.ConfirmTitle") },
          classes: ["dialog", "app", "window-app", "beneos-cloud-app", "beneos-confirm"],
          position: { width: 460 },
          content: `<div class="bc-confirm-content"><p class="bc-confirm-text">${game.i18n.format("BENEOS.Cloud.BulkInstall.ConfirmText", { count: creatureCount })}</p></div>`,
          buttons: [
            { action: "world",    label: game.i18n.localize("BENEOS.Cloud.BulkInstall.WorldInstall"), default: true, callback: () => "world"    },
            { action: "download", label: game.i18n.localize("BENEOS.Cloud.BulkInstall.DownloadOnly"),                callback: () => "download" },
            { action: "cancel",   label: game.i18n.localize("BENEOS.Common.Cancel"),                                 callback: () => "cancel"   }
          ],
          rejectClose: false
        })
      } catch (err) {
        console.warn("[Beneos Cloud] Bulk-install confirm dialog failed", err)
        choice = "cancel"
      }
      if (!choice || choice === "cancel") return
      deferWorldImport = (choice === "download")
    }

    // COunt the number of assets to install
    this.nbInstalled = 0
    this.toInstall = Object.keys(filteredAssets).length
    this.importErrors = []
    if (this.toInstall == 0) {
      ui.notifications.warn(game.i18n.localize("BENEOS.Cloud.Notification.BatchEmpty"))
      return;
    }
    // stre-T-233: Entsperren und Sperren laufen als eigene Auftraege in der
    // Kette, damit sie nie mit einem laufenden Auftrag ueberlappen. Gesperrt
    // wird im finally unten, awaited, nachdem jeder Auftrag fertig ist; vorher
    // sperrte updateInstalledAssets in einem Zeitgeber ohne await, und ein
    // Lauf, dessen Zaehler nie voll wurde, sperrte nie. Ueber den Zaehler des
    // Riegels kann ein Auftrag, der dazwischen faellt (Einzelinstallation,
    // verify), die Kompendien der Sammlung nicht zusperren.
    await inDerKette(() => BeneosUtility.lockUnlockAllPacks(false))     // Unlock all packs before batch install
    BeneosUtility.debugMessage("Batch installing assets", filteredAssets, this.toInstall)
    // Stage 14: temporarily flip noWorldImport for the lifetime of this batch
    // when the user picked "Download only". Imports below are fire-and-forget
    // with a 200ms throttle, so we collect their Promises and await all of
    // them before restoring the flag — otherwise the restore races with the
    // first imports finishing and they'd still create world copies.
    const prevNoWorldImport = this.noWorldImport
    this.noWorldImport = deferWorldImport || this.noWorldImport
    let wurf = null
    try {
      const pending = []
      // Loop thru the filtered assetList and install them
      for (let key in filteredAssets) {
        let asset = filteredAssets[key]
        BeneosUtility.debugMessage("Batch installing asset", asset)
        if (asset.type == "actor" || asset.type == "token") {
          pending.push(this.importTokenFromCloud(asset.key, undefined, true))
        } else if (asset.type == "item") {
          pending.push(this.importItemFromCloud(asset.key, undefined, true))
        } else if (asset.type == "spell") {
          pending.push(this.importSpellsFromCloud(asset.key, undefined, true))
        }
        await new Promise(resolve => setTimeout(resolve, 200));
      }
      // Wait for every in-flight import to finish before resetting the flag.
      await Promise.allSettled(pending)
    } catch (f) {
      wurf = f
      throw f
    } finally {
      this.noWorldImport = prevNoWorldImport
      // Lock all packs after batch install. A relock failure after a failed
      // batch is logged, so the first error reaches the caller (stre-T-485).
      await inDerKette(() => BeneosUtility.lockUnlockAllPacks(true)).catch((f) => {
        if (!wurf) throw f
        console.error("[Beneos] relock after a failed batch install failed", f)
      })
    }
  }

  async updateInstalledAssets() {
    // V2 surfaces progress via the cloud-window footer band. Chat-message
    // and toast generation removed; the counter and re-render sequence
    // remains. The packs are locked by batchInstall itself (stre-T-233).
    this.nbInstalled++;
    if (this.nbInstalled >= this.toInstall) {
      setTimeout(() => {
        this.noWorldImport = false
        // Batch summary: report any assets whose post-install health-check
        // found missing aspects. Without this the GM only sees a generic
        // "done" — partial failures used to be invisible until someone
        // tried to drag a broken token.
        const errs = Array.isArray(this.importErrors) ? this.importErrors : []
        const total = this.toInstall || 0
        if (errs.length > 0) {
          try {
            console.warn("[Beneos Cloud] Batch finished with missing aspects:")
            console.table(errs.map(e => ({ kind: e.kind, key: e.key, missing: e.missing.join(", ") })))
          } catch (e) { console.warn("[Beneos Cloud] Batch errors:", errs) }
          try {
            ui.notifications?.warn?.(
              game.i18n.format("BENEOS.Cloud.Notification.BatchPartial", {
                ok: total - errs.length, total, failed: errs.length
              })
            )
          } catch (e) { /* notifications not ready */ }
        } else if (total > 0) {
          try {
            ui.notifications?.info?.(
              game.i18n.format("BENEOS.Cloud.Notification.BatchAllClean", { total })
            )
          } catch (e) { /* notifications not ready */ }
        }
        this.importErrors = []
        // V2 full-refresh after batch install — the previous V1 path
        // closed and reopened the dialog window; V2 stays open and
        // re-renders its parts in place.
        const v2 = game.beneos?.cloudWindowV2
        if (v2) v2.render({ parts: ["home", "sidebar", "results", "footer"] })
      }, 400)
    }
  }

  /**
   * Oberflaeche und Vorgang fuer die Adresse einer Installation, als Felder
   * fuer foundryManagerAnfrage (MO-064; vorher ein fertiger `&...`-Anhang).
   *
   * WARUM DAS NOETIG IST
   *
   * Eine Kreatur kommt auf drei Wegen: sie wird beim Installieren einer Karte
   * mitgeliefert (`scene_install`), sie haengt am Creature Drawer einer Szene
   * (`drawer`), oder der Spielleiter hat sie selbst gesucht (`search`). Fuer den
   * Server war das bisher derselbe Aufruf und dieselbe Zeile. Der Unterschied
   * ist aber die eigentliche Frage: hundert Kreaturen ueber fuenf Wochen einzeln
   * geholt ist ein anderes Verhalten als der ganze Rueckstand an Tag eins.
   *
   * `interaction` haelt einen Lauf zusammen. Ein Drawer-Lauf holt dutzende
   * Kreaturen; ohne gemeinsame Kennung waeren das dutzende Vorgaenge.
   *
   * Fehlt beides, bleibt die Adresse unveraendert und der Server traegt
   * `unknown` ein. Das ist Absicht: geraten wird nicht.
   */
  _erwerbsFelder(opts = {}) {
    const felder = {}
    const flaeche = String(opts?.surface || "")
    if (["drawer", "search", "scene_install", "codex"].includes(flaeche)) felder.surface = flaeche
    const vorgang = String(opts?.interaction || "").replace(/[^a-f0-9]/gi, "").slice(0, 32)
    if (vorgang) felder.interaction = vorgang
    return felder
  }

  /**
   * Eine neue Vorgangskennung fuer einen Installationslauf.
   *
   * Der Server nimmt nur [a-f0-9] an, die Spalte ist CHAR(32). `randomID` liefert
   * base62; die Nicht-Hex-Zeichen einfach auf "0" abzubilden wuerde drei Viertel
   * des Alphabets zusammenfallen lassen. Deshalb echte Hexziffern, mit
   * `randomID` nur als Rueckfall, falls die Krypto-Schnittstelle fehlt.
   */
  neuerErwerbsvorgang() {
    try {
      const b = new Uint8Array(16)
      globalThis.crypto.getRandomValues(b)
      return Array.from(b, x => x.toString(16).padStart(2, "0")).join("")
    } catch (_) {
      return foundry.utils.randomID(32).toLowerCase().replace(/[^a-f0-9]/g, "0")
    }
  }

  // Wave B-9-fix-47: returns the Promise so multi-install loops can
  // sequence pipelines and avoid the compendium-lock race.
  //
  // `isBatch` controls the compendium lock contract: when true, the caller
  // (batchInstall) is responsible for the global lockUnlockAllPacks cycle and
  // locks again in its finally once every job has settled (stre-T-233).
  // `opts.gated` is the system-compat gate flag: when true, the caller has
  // already shown the prompt and we skip the per-import gate. The two are
  // intentionally orthogonal — single-asset paths like the V2 install
  // button or handlePendingCanvasDrop gate up-front (so the install
  // animation only starts after Yes) but still want the import* function
  // to manage its own pack lock.
  /**
   * Returns `{ skipped, grund }` when this creature does not need installing,
   * and null when it does. Split out of importTokenFromCloud so that function
   * stays readable and the housekeeping below is in one place.
   *
   * A skipped creature has to leave every surface in the same state a finished
   * install would, or the skip trades a transfer for a defect:
   *   - a canvas drop waiting for this creature gets placed from the world
   *     actor that already exists (which is why the check demands one),
   *   - the cloud window is told the install ended, or its card spins forever,
   *   - in a batch, updateInstalledAssets still has to see this asset. It
   *     clears noWorldImport and reports the summary at the end of a run, and
   *     it fires on a counter. The packs no longer hang on it: batchInstall
   *     locks them itself once every job has settled (stre-T-233).
   */
  async _beneosSkipKreatur(tokenKey, isBatch) {
    const urteil = await _beneosKreaturBrauchtInstallation(tokenKey, {
      weltActorNoetig: this.pendingCanvasDrops.has(tokenKey)
    })
    if (urteil.install) {
      BeneosUtility.debugMessage(`[Beneos Cloud] token '${tokenKey}' installs: ${urteil.grund}`)
      return null
    }
    BeneosUtility.debugMessage(`[Beneos Cloud] token '${tokenKey}' skipped: ${urteil.grund}`)
    try { await this.drainPendingCanvasDrops(tokenKey) } catch (e) {
      console.warn("[Beneos Cloud] canvas drop after skip failed", tokenKey, e)
    }
    if (isBatch) this.updateInstalledAssets()
    else game.beneos?.cloudWindowV2?.notifyInstallEnded?.(tokenKey, true)
    // The only path that returns a value. Callers that want to report how much
    // a run actually fetched read this; everything else keeps treating the call
    // as void, exactly as before.
    return { skipped: true, grund: urteil.grund }
  }

  async importTokenFromCloud(tokenKey, event = undefined, isBatch = false, opts = {}) {
    if (!isBatch && !opts.gated && !await BeneosUtility.confirmSystemCompat("token")) return;

    // Skip what is already here in exactly this version. The criteria and the
    // reason the check sits BEFORE the fetch are in
    // _beneosKreaturBrauchtInstallation. `opts.force` is the way back in for the
    // repair paths: the Top-Down reinstall button fixes a prototype-token
    // reference while the file itself is sitting right there.
    if (opts.force !== true) {
      const skip = await this._beneosSkipKreatur(tokenKey, isBatch)
      if (skip) return skip
    }

    // Fix #E3: ignore repeat clicks while this token's pipeline is still in flight.
    const lockKey = `token:${tokenKey}`
    if (this.inflightImports.has(lockKey)) {
      ui.notifications.info(game.i18n.format("BENEOS.Cloud.Notification.AlreadyImporting", { key: tokenKey }))
      return Promise.resolve()
    }
    this.inflightImports.add(lockKey)

    let userId = game.settings.get(BeneosUtility.moduleID(), "beneos-cloud-foundry-id")
    const { url, init } = foundryManagerAnfrage(BeneosUtility.cloudBase(),
      { get_token: 1, tokenKey, ..._beneosBildformFelder(), ...this._erwerbsFelder(opts) }, userId, { init: { credentials: 'same-origin' } })
    // Ueber die globale FIFO (enqueueInstall), damit parallele Einzel-Klicks
    // auf verschiedene Assets sich nicht im Compendium-Lock ueberholen.
    return this.enqueueInstall(() => fetch(url, init)
      // MO-140: a 5xx (since clou-T-858 also 503 reason temporary) marks the
      // server offline like every other cloud call, a 2xx/4xx clears it.
      .then(response => this._antwortDaten(response))
      .then(async function (data) {
        if (data.result == 'OK') {
          game.beneos.cloud.importAsset = "Token"
          // Continue under the name the CLOUD uses for this asset, which can
          // differ from the one we asked for: some map packs reference their
          // creatures as "NNN_name" while the catalog knows them as "NNN-name"
          // (found 2026-08-03). The delivered image filenames always follow the
          // catalog, and the install folder, the flags and the post-install
          // health check are all built from the key, so keeping the requested
          // spelling produced a folder whose contents nothing could find again.
          const cloudKey = String(data?.data?.token?.filename || "") || tokenKey
          if (cloudKey !== tokenKey) {
            console.warn(`[Beneos Cloud] token '${tokenKey}' is '${cloudKey}' in the catalog; installing under the catalog name`)
            const drops = game.beneos.cloud.pendingCanvasDrops.get(tokenKey)
            if (drops) {
              game.beneos.cloud.pendingCanvasDrops.set(cloudKey, drops)
              game.beneos.cloud.pendingCanvasDrops.delete(tokenKey)
            }
          }
          _beneosReportCloudMetadata("token", cloudKey, data.data.token)
          // Fix #E3: await so the lock is only released after the full import (including
          // file uploads, compendium writes and search-engine re-render) has settled.
          await game.beneos.cloud.importTokenToCompendium({ [`${cloudKey}`]: data.data.token }, event, isBatch)
        } else {
          console.warn("[Beneos Cloud] Error in importing Token from BeneosCloud", data, tokenKey)
          // MO-142: a confirmed lost binding already told the GM to sign in again.
          if (!(anmeldungUnbekannt(data) && await game.beneos.cloud.bindungPruefen())) {
            ui.notifications.error(_beneosRefusalMessage("Token", data, tokenKey))
          }
          BeneosAnalytics.trackAssetRefused?.("token", tokenKey, data?.reason)
          // Fix #B-1d: drop any pending canvas drops on server reject; user
          // already saw the error notification, no second one needed.
          game.beneos.cloud.pendingCanvasDrops.delete(tokenKey)
        }
      })
      .catch(err => {
        console.error("BeneosModule: token import error for", tokenKey, err)
        // Fix #B-1d: haengende Zieh-Vorgaenge verwerfen. Die Meldung an den
        // Kunden kommt aus meldeInstallationGescheitert, damit sie auch bei
        // einer Installation per Knopf erscheint, siehe OP-PRJ-190 Stufe 1.
        game.beneos.cloud.discardPendingCanvasDrops(tokenKey)
        game.beneos.cloud.meldeInstallationGescheitert(tokenKey)
      }))
      .finally(() => {
        game.beneos.cloud.inflightImports.delete(lockKey)
      })
  }

  // Wave B-9-fix-47: returns a Promise that resolves after the full
  // import pipeline (fetch + compendium write + world import + softRefresh
  // + drainPendingItemDrops) completes. Callers can `await` to sequence
  // multiple installs and avoid the compendium-lock race condition that
  // happened when 7+ parallel imports tried to lock/unlock the same pack.
  // See importTokenFromCloud for the isBatch-vs-opts.gated contract.
  async importItemFromCloud(itemKey, event = undefined, isBatch = false, opts = {}) {
    if (!isBatch && !opts.gated && !await BeneosUtility.confirmSystemCompat("item")) return;
    itemKey = itemKey.toLowerCase().replaceAll("-", "_") // Fix #B5: replaceAll handles multi-hyphen keys
    // Fix #E3: see importTokenFromCloud for rationale.
    const lockKey = `item:${itemKey}`
    if (this.inflightImports.has(lockKey)) {
      ui.notifications.info(game.i18n.format("BENEOS.Cloud.Notification.AlreadyImporting", { key: itemKey }))
      return Promise.resolve()
    }
    this.inflightImports.add(lockKey)

    let userId = game.settings.get(BeneosUtility.moduleID(), "beneos-cloud-foundry-id")
    const { url, init } = foundryManagerAnfrage(BeneosUtility.cloudBase(),
      { get_item: 1, itemKey, ..._beneosBildformFelder(), ...this._erwerbsFelder(opts) }, userId, { init: { credentials: 'same-origin' } })
    // Globale FIFO, siehe importTokenFromCloud.
    return this.enqueueInstall(() => fetch(url, init)
      // MO-140: a 5xx (since clou-T-858 also 503 reason temporary) marks the
      // server offline like every other cloud call, a 2xx/4xx clears it.
      .then(response => this._antwortDaten(response))
      .then(async function (data) {
        if (data.result == 'OK') {
          game.beneos.cloud.importAsset = "Item"
          _beneosReportCloudMetadata("item", itemKey, data.data.item)
          await game.beneos.cloud.importItemToCompendium({ [`${itemKey}`]: data.data.item }, event, isBatch)
        } else {
          console.warn("[Beneos Cloud] Error in importing Item from BeneosCloud", data, itemKey)
          // MO-142: a confirmed lost binding already told the GM to sign in again.
          if (!(anmeldungUnbekannt(data) && await game.beneos.cloud.bindungPruefen())) {
            ui.notifications.error(_beneosRefusalMessage("Item", data, itemKey))
          }
          BeneosAnalytics.trackAssetRefused?.("item", itemKey, data?.reason)
          // Wave B-9-fix-41: clear any pending actor-sheet drops for this key
          // so they don't dangle waiting for an install that never happened.
          game.beneos.cloud.discardPendingItemDrops?.(itemKey)
        }
      })
      .catch(err => {
        console.error("BeneosModule: item import error for", itemKey, err)
        game.beneos.cloud.discardPendingItemDrops?.(itemKey)
        // OP-PRJ-190 Stufe 1: ohne diese Zeile blieb der Abbruch unsichtbar,
        // weil discardPendingItemDrops nie gemeldet hat.
        game.beneos.cloud.meldeInstallationGescheitert(itemKey)
      }))
      .finally(() => {
        game.beneos.cloud.inflightImports.delete(lockKey)
      })
  }

  // Wave B-9-fix-47: returns the Promise (see importItemFromCloud).
  // See importTokenFromCloud for the isBatch-vs-opts.gated contract.
  async importSpellsFromCloud(spellKey, event = undefined, isBatch = false, opts = {}) {
    if (!isBatch && !opts.gated && !await BeneosUtility.confirmSystemCompat("spell")) return;
    spellKey = spellKey.toLowerCase().replaceAll("-", "_") // Fix #B5: replaceAll handles multi-hyphen keys
    // Fix #E3: see importTokenFromCloud for rationale.
    const lockKey = `spell:${spellKey}`
    if (this.inflightImports.has(lockKey)) {
      ui.notifications.info(game.i18n.format("BENEOS.Cloud.Notification.AlreadyImporting", { key: spellKey }))
      return Promise.resolve()
    }
    this.inflightImports.add(lockKey)

    let userId = game.settings.get(BeneosUtility.moduleID(), "beneos-cloud-foundry-id")
    const { url, init } = foundryManagerAnfrage(BeneosUtility.cloudBase(),
      { get_spell: 1, spellKey, ..._beneosBildformFelder(), ...this._erwerbsFelder(opts) }, userId, { init: { credentials: 'same-origin' } })
    // Globale FIFO, siehe importTokenFromCloud.
    return this.enqueueInstall(() => fetch(url, init)
      // MO-140: a 5xx (since clou-T-858 also 503 reason temporary) marks the
      // server offline like every other cloud call, a 2xx/4xx clears it.
      .then(response => this._antwortDaten(response))
      .then(async function (data) {
        if (data.result == 'OK') {
          game.beneos.cloud.importAsset = "Spell"
          _beneosReportCloudMetadata("spell", spellKey, data.data.spell)
          await game.beneos.cloud.importSpellToCompendium({ [`${spellKey}`]: data.data.spell }, event, isBatch)
        } else {
          console.warn("[Beneos Cloud] Error in importing Spell from BeneosCloud", data, spellKey)
          // MO-142: a confirmed lost binding already told the GM to sign in again.
          if (!(anmeldungUnbekannt(data) && await game.beneos.cloud.bindungPruefen())) {
            ui.notifications.error(_beneosRefusalMessage("Spell", data, spellKey))
          }
          BeneosAnalytics.trackAssetRefused?.("spell", spellKey, data?.reason)
          // Wave B-9-fix-41: drop pending actor-sheet drops on failure.
          game.beneos.cloud.discardPendingItemDrops?.(spellKey)
        }
      })
      .catch(err => {
        console.error("BeneosModule: spell import error for", spellKey, err)
        game.beneos.cloud.discardPendingItemDrops?.(spellKey)
        // OP-PRJ-190 Stufe 1: ohne diese Zeile blieb der Abbruch unsichtbar,
        // weil discardPendingItemDrops nie gemeldet hat.
        game.beneos.cloud.meldeInstallationGescheitert(spellKey)
      }))
      .finally(() => {
        game.beneos.cloud.inflightImports.delete(lockKey)
      })
  }

  async importBattlemapFromCloud(filename, event = undefined) {
    // Fix #E3: see importTokenFromCloud for rationale. Battlemap path is not yet
    // wired to the search UI (see beneos-search-engine skill — Moulinette is the
    // current battlemap distribution channel) but we lock here for consistency.
    const lockKey = `battlemap:${filename}`
    if (this.inflightImports.has(lockKey)) {
      ui.notifications.info(game.i18n.format("BENEOS.Cloud.Notification.AlreadyImporting", { key: filename }))
      return
    }
    this.inflightImports.add(lockKey)

    let userId = game.settings.get(BeneosUtility.moduleID(), "beneos-cloud-foundry-id")
    const { url, init } = foundryManagerAnfrage(BeneosUtility.cloudBase(),
      { download_uploaded_file: 1, filename }, userId, { init: { credentials: 'same-origin' } })

    try {
      let response = await fetch(url, init)
      let data = await this._antwortDaten(response)   // MO-140, like the other imports

      if (data.result == 'OK') {
        // Dump result for debug
        BeneosUtility.debugMessage("Battlemap data from BeneosCloud", data)
        // The field data.data.download_url contains the URL to download the battlemap file
        if (data.data?.download_url) {
          // Convertir l'URL /download/ en /download-fetch/ pour utiliser X-Accel-Redirect
          let fetchUrl = data.data.download_url.replace('/download/', '/download-fetch/')
          BeneosUtility.debugMessage("Downloading battlemap from URL", fetchUrl)

          // Create the directory structure if it doesn't exist. V14: the bare
          // global FilePicker is a deprecated alias; use the namespaced
          // implementation like the rest of this file.
          const FP = foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker
          try {
            await FP.createDirectory("data", "beneos_assets", {});
          } catch (err) {
            BeneosUtility.debugMessage("Directory beneos_assets already exists")
          }
          try {
            await FP.createDirectory("data", "beneos_assets/cloud", {});
          } catch (err) {
            BeneosUtility.debugMessage("Directory beneos_assets/cloud already exists")
          }
          try {
            await FP.createDirectory("data", "beneos_assets/cloud/battlemaps", {});
          } catch (err) {
            BeneosUtility.debugMessage("Directory beneos_assets/cloud/battlemaps already exists")
          }

          // Download the file from the URL using fetch-optimized route
          let fileResponse = await fetch(fetchUrl);
          BeneosUtility.debugMessage("File response", fileResponse)

          if (!fileResponse.ok) {
            throw new Error(`Download failed: ${fileResponse.status} ${fileResponse.statusText}`);
          }

          let blob = await fileResponse.blob();
          BeneosUtility.debugMessage("Downloaded blob size:", blob.size);

          // Determine the file type from the filename
          let fileType = filename.split('.').pop().toLowerCase();
          let mimeType = blob.type || `application/${fileType}`;

          // FoundryVTT bloque les fichiers .zip pour raisons de sécurité
          // Solution : renommer en .webm
          let uploadFilename = filename;
          let isZipFile = fileType === 'zip';

          if (isZipFile) {
            uploadFilename = filename.replace(/\.zip$/i, '.webm');
            mimeType = 'video/webm';
            BeneosUtility.debugMessage(`Renaming ZIP file: ${filename} -> ${uploadFilename}`);
          }

          // Create a File object
          let file = new File([blob], uploadFilename, { type: mimeType });
          BeneosUtility.debugMessage("File object created:", file.name, file.size, file.type);

          // Fix #E4: previous code had a duplicated `.FilePicker` segment
          // (`FilePicker.implementation.FilePicker.upload`) which threw silently
          // and broke every battlemap upload. Aligned to the same form used by
          // token/item/spell uploads earlier in this file.
          try {
            let uploadResult = await foundry.applications.apps.FilePicker.implementation.upload(
              "data",
              "beneos_assets/cloud/battlemaps",
              file,
              {},
              { notify: false }
            );
            BeneosUtility.debugMessage("Upload result", uploadResult);

            if (isZipFile) {
              ui.notifications.info(game.i18n.format("BENEOS.Cloud.Notification.BattlemapSavedRenamed", { newName: uploadFilename, oldName: filename }));
              ui.notifications.warn(game.i18n.localize("BENEOS.Cloud.Notification.BattlemapRenameNotice"));
            } else {
              ui.notifications.info(game.i18n.format("BENEOS.Cloud.Notification.BattlemapSaved", { filename }));
            }
          } catch (uploadError) {
            console.error("Upload error:", uploadError);
            ui.notifications.error(game.i18n.format("BENEOS.Cloud.Notification.BattlemapUploadFailed", { message: uploadError.message }));
          }

        } else {
          console.warn("[Beneos Cloud] Error in downloading Battlemap from BeneosCloud, no download URL provided", data, filename)
          ui.notifications.error(game.i18n.localize("BENEOS.Cloud.Notification.BattlemapNoUrl"))
        }
      } else {
        console.warn("[Beneos Cloud] Error in importing Battlemap from BeneosCloud", data, filename)
        const lage = antwortLage(data, response.status)
        // MO-140: a lost binding is re-checked like the token import (MO-142);
        // a confirmed loss already told the GM to sign in again.
        if (!(lage === "bindung" && await this.bindungPruefen())) {
          ui.notifications.error(game.i18n.localize(lage === "voruebergehend"
            ? "BENEOS.Cloud.Notification.LoginServerOffline"
            : "BENEOS.Cloud.Notification.ImportErrorBattlemap"))
        }
      }
    } catch (err) {
      console.warn("[Beneos Cloud] Error in downloading Battlemap from BeneosCloud", err)
      ui.notifications.error(game.i18n.localize("BENEOS.Cloud.Notification.ImportErrorBattlemap"))
    } finally {
      // Fix #E3: release the idempotency lock regardless of outcome.
      this.inflightImports.delete(`battlemap:${filename}`)
    }
  }
}