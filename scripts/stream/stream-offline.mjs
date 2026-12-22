/**
 * Das Verzeichnis der offline zugesagten Karten, und die Pruefung, ob sie
 * wirklich noch da sind.
 *
 * WARUM ES DIESES VERZEICHNIS UEBERHAUPT GIBT
 *
 * Der Speicher des Browsers weiss, welche DATEIEN er haelt. Er weiss nicht,
 * welche KARTEN der Kunde zugesagt bekommen hat, wie sie heissen und was sie
 * gekostet haben. Genau diese Differenz ist der Schaden, wenn der Speicher
 * geraeumt wird, und ohne ein Verzeichnis waere sie nicht feststellbar: eine
 * verschwundene Datei hinterlaesst keine Spur, sie ist einfach nicht mehr da.
 *
 * DIE ENTSCHEIDUNG DAHINTER
 *
 * Der Browser raeumt selten, aber er raeumt. Chrome tut es nur, wenn alle
 * Urspruenge zusammen achtzig Prozent der Platte belegen oder die Platte knapp
 * wird, und dann nach Zuletzt-benutzt ueber ganze Urspruenge. Die
 * Chrome-Entwickler halten fest, dass Daten sehr selten geloescht werden.
 *
 * Das eigentliche Risiko ist nicht technisch: es ist der Kunde, der auf Rat
 * aus der Foundry-Gemeinde seine Websitedaten leert, ein Aufraeumprogramm, und
 * der Wechsel zwischen `localhost` und der Netzwerkadresse desselben Rechners,
 * die zwei getrennte Vorraete sind.
 *
 * Deshalb steht dieses Netz darunter, und ohne das Netz waere der
 * Browserspeicher als Ablage nicht vertretbar. Es verhindert den Verlust
 * nicht. Es sorgt dafuer, dass der Spielleiter ihn ZU HAUSE MIT VERBINDUNG
 * bemerkt, wo er zwei Klicks kostet, statt am Spieltisch ohne Verbindung, wo
 * er den Abend kostet.
 */

import { MODULE_ID, SETTING, streamEnabled, offlineVorratAus, offlineSchreibrecht, localCacheEnabled, assetUrl, zerlegeAdresse, streamKey, streamBase, VIDEO_EXT, istGeteilteDatei, leinwandAdresse } from "./stream-settings.mjs"
import { offlineGehalten, offlineHalten, offlineFreigeben, nichtGehalten,
         gehalteneAdressen, gehalteneBytes, speicherAusfallStand, speicherBereit, speicherLage,
         adresseNormal, ohneDeckung, gehaltenePruefung, adresseVonKennung,
         deckungDesVorrats, pruefsummeVon, groesseVon, KEEP_ANTEIL,
         geteilterEintragsSchluessel, vorratsZaehlSchluessel, doppelteKartenkopien, halterAbgleich } from "./stream-fetch.mjs"
import { streamAdressenVon, streamState } from "./stream-online.mjs"
import { loadStreamManifest } from "./stream-install.mjs"
import { BeneosInstallState, releaseKern, anzeigename } from "../cloud-v2/beneos-install-state.mjs"
import { BESTAETIGUNG, INHALT, knopf, dialogStil } from "./stream-dialog.mjs"

/**
 * Die haeufigste Einzelursache aus der Gruendeliste von `offlineHalten`.
 *
 * WARUM DIE HAEUFIGSTE UND NICHT DIE ERSTE, 2026-11-06 (OP-PRJ-185).
 *
 * Eine Karte hat zwischen zwei und einigen Dutzend Dateien. Geht der Speicher
 * mitten im Lauf aus, scheitern alle folgenden an `voll`, aber die erste kann
 * an einem einzelnen abgebrochenen Abruf gescheitert sein. Die erste Ursache zu
 * melden hiesse, den Kunden wegen eines Ausreissers auf die falsche Spur zu
 * schicken. Bei Gleichstand gewinnt `voll`, weil das die einzige Ursache ist,
 * die er selbst beheben kann; eine Meldung, die ihn handeln laesst, ist mehr
 * wert als eine, die ihn abwarten laesst.
 *
 * Gibt `null` zurueck, wenn nichts gezaehlt wurde. Die Oberflaeche faellt dann
 * auf den allgemeinen Satz zurueck, den sie vorher immer benutzt hat.
 */
export function haeufigsterGrund(gruende) {
  const paare = Object.entries(gruende || {})
  if (!paare.length) return null
  let beste = null, hoechste = -1
  for (const [grund, zahl] of paare) {
    if (zahl > hoechste || (zahl === hoechste && grund === "voll")) { beste = grund; hoechste = zahl }
  }
  return beste
}

/**
 * Vierzehn Tage ohne gueltige Berechtigung, dann fallen die Zusagen.
 *
 * Sieben waren erwogen und sind verworfen: eine Gruppe mit zweiwoechigem
 * Rhythmus, deren Spielleiter die Welt nur zum Spielen oeffnet, staende damit
 * an JEDEM Termin ohne Vorrat da, obwohl sie durchgehend zahlt. Dazu
 * Sommerpause, Krankheit, Reisewochen. Eine kurze Frist trifft treue Kunden
 * haerter als Abgreifer, denn wer wirklich abgreifen will, schaltet das Modul
 * ab und ist von keiner Frist erreichbar.
 *
 * Nach Ablauf laufen die Dateien in die gewoehnliche Frist von 72 Stunden,
 * werden also nicht sofort geloescht. Effektiv sind es siebzehn Tage.
 */
export const VERFALL_TAGE = 14
const TAG_MS = 24 * 60 * 60 * 1000

/**
 * Das Kontingent: sieben Gigabyte fuer jeden Kunden, sofort.
 *
 * Betreiberentscheidung vom 05.12.2026 (stre-T-876). Sie ersetzt die vom
 * 29.08.2026, die mit drei Gigabyte begann und je vollem Monat Mitgliedschaft
 * ein halbes dazugab, gedeckelt bei sieben. Eine Staffel gibt es nicht mehr.
 *
 * Sieben Gigabyte sind nicht willkuerlich: es ist der Anteil des gemessenen
 * Browserkontingents von rund zehn, den die Hausordnung in `stream-fetch.mjs`
 * fuer offline gehaltene Dateien reserviert.
 */
const KONTINGENT_BYTES = 7 * 1024 * 1024 * 1024

/**
 * Wie viel dieser Kunde offline halten darf.
 *
 * Bis stre-T-876 las diese Stelle `BeneosStream._offlineBytes`, einen Wert,
 * den die Cloud kuenftig liefern sollte. Er darf nach dem Entscheid vom
 * 05.12.2026 weder unter sieben senken noch darueber heben, also bliebe von
 * ihm nichts als eine Klammer auf genau sieben; gelesen wird er deshalb nicht
 * mehr. Die Funktion bleibt die eine Stelle, an der sich der Wert aendert.
 *
 * Das Tor zaehlt das Kontingent selbst und lehnt mit 409 `quota` ab
 * (`beneos-stream-worker`, `kontingentVon`). Beide muessen dieselbe Zahl
 * tragen, sonst zeigt die Leiste mehr Platz, als das Tor zusagt. Am 05.12.2026
 * rechnet das Tor noch die alte Staffel und kennt je Konto einen Wert
 * `offline.bytes`, der auch unter sieben liegen kann; beides zieht der
 * Worker-Teil von stre-T-876 nach, und er muss vor oder mit diesem Stand
 * ausgeliefert werden.
 *
 * SEIT stre-T-878 der kleinere Wert aus sieben Gigabyte und dem Anteil
 * `KEEP_ANTEIL` des tatsaechlichen Browserspeichers (Betreiberentscheid
 * 05.12.2026). Die Hausordnung in `stream-fetch.mjs` haelt gehaltene Karten
 * bei genau diesem Anteil an; ein Rechner mit sechs Gigabyte Browserspeicher
 * haelt also 4,2, und die Leiste zeigte vorher trotzdem sieben. Das Tor kennt
 * den Browser nicht und bleibt bei sieben, darum lehnt `karteZusagen` selbst
 * ab, wenn der Browser die engere Grenze zieht.
 *
 * Synchron, weil sieben Aufrufer synchron lesen (Leiste, Anzeige, Fenster,
 * Kontextmenue). Den Browserspeicher misst `kontingentMessen()` vorher und
 * legt ihn hier ab.
 */
export function kontingent() {
  return kontingentAus(gemesseneQuota)
}

/** Rein: die Grenze zu einer gemessenen Quota; ohne Messung sieben Gigabyte. */
export function kontingentAus(quota) {
  const q = Number(quota)
  if (!Number.isFinite(q) || q <= 0) return KONTINGENT_BYTES
  return Math.min(KONTINGENT_BYTES, Math.floor(q * KEEP_ANTEIL))
}

/**
 * Die zuletzt gemessene Quota des Ursprungs, 0 vor der ersten Messung.
 *
 * Ein Messfehler laesst den letzten Wert stehen, statt auf sieben
 * zurueckzufallen: die Quota eines Ursprungs aendert sich selten, und eine
 * schon bekannte, ehrlich kleinere Grenze darf ein einzelner Fehlschlag nicht
 * wieder hochsetzen. Ohne jede Messung (keine API, erster Aufruf wirft) gilt
 * der Auftrag: sieben.
 */
let gemesseneQuota = 0

/** Misst den Browserspeicher und gibt das Kontingent danach zurueck. */
export async function kontingentMessen() {
  try {
    const est = await globalThis.navigator?.storage?.estimate?.()
    const q = Number(est?.quota)
    if (Number.isFinite(q) && q > 0) gemesseneQuota = q
  } catch (_e) { /* letzter Wert bleibt, siehe oben */ }
  return kontingent()
}

/** Nur fuer Pruefsaetze: vergisst die Messung, als waere das Modul frisch. */
export function kontingentVergessenFuerPruefsatz() { gemesseneQuota = 0 }

/**
 * Das Warnfenster, und warum es die halbe Frist ist.
 *
 * Bis zum 2026-09-01 stand hier 3. Die Warnung haengt aber an WELTSTARTS,
 * der Verfall an TAGEN, und drei Tage sind kuerzer als der uebliche
 * Spielrhythmus einer Gruppe. Gemessen am 30.08.2026: gewarnt wurde bei 3, 2
 * und 1 Tag Restlaufzeit, also dreimal bei taeglichem Spiel. Wer alle zwei
 * Wochen spielt, sah dagegen **keine einzige** Warnung und verlor seinen
 * Vorrat ohne Vorankuendigung. Das war die eigentliche Luecke, nicht die Zahl.
 *
 * Sieben Tage liegen ueber dem Zweiwochenrhythmus: bei vierzehn Tagen Frist
 * faellt in jedes Warnfenster mindestens ein Weltstart, auch wenn nur alle
 * zwei Wochen gespielt wird.
 */
const WARNUNG_AB_TAGEN = 7

/**
 * Hoechstens zwei Warnungen je Frist, sonst wird aus dem Hinweis Rauschen.
 * Betreibervorgabe vom 28.08.2026, umgesetzt am 01.09.2026.
 */
const WARNUNGEN_HOECHSTENS = 2

// ---- Das Verzeichnis ---------------------------------------------------

/**
 * DIE KENNUNG EINER DATEI, OHNE TORADRESSE UND OHNE SCHLUESSEL.
 *
 * WARUM DER VORRAT KEINE ADRESSEN MEHR SPEICHERN DARF
 *
 * `assetUrl` baut die Adresse aus drei Teilen: Toradresse, Streamschluessel und
 * Dateipfad. Die ersten beiden koennen sich aendern, der dritte nicht. Wer die
 * fertige Adresse speichert, speichert damit den Schluessel des Tages mit.
 *
 * Dreht der Schluessel oder wechselt die Basisadresse, zeigt jede gespeicherte
 * Adresse ins Leere: der Speicherabgleich findet nichts, JEDE zugesagte Karte
 * gilt als fehlend, und der Kunde bekommt beim naechsten Weltstart die Frage,
 * ob er seinen kompletten Vorrat neu laden will. Der Dialogtext hat den Fall
 * die ganze Zeit selbst benannt ("when the world is opened from a different
 * address than before"), nur behandelte er ihn als Fehler des Kunden.
 *
 * Gespeichert wird deshalb nur noch `release|variant|pfad`. Die Adresse
 * entsteht beim Benutzen, mit dem Schluessel von jetzt.
 */
export function kennungVon(url) {
  const t = zerlegeAdresse(url)
  return t ? `${t.release}|${t.variant}|${t.pfad}` : ""
}

/**
 * Aus einer Dateikennung wieder eine Adresse bauen, mit dem heutigen Schluessel.
 * Die Regel steht seit stre-T-081 als `adresseVonKennung` in `stream-fetch.mjs`,
 * dort mit der Traegersuche fuer geteilte Dateien.
 */
export function adresseVon(kennung) {
  return adresseVonKennung(kennung)
}

/*
 * Die Pruefsumme, die diese Sitzung fuer einen Eintrag des Gemeinschaftsvorrats
 * kennt, sonst "". Eine Regel fuer `schreibGeteilt`, `vorratsSumme` und
 * `geteiltAustragen` (stre-T-1119).
 *
 * UEBER DIE KENNUNG, NICHT NUR UEBER DIE ADRESSE (Kalt-Review stre-T-1117, B2).
 * Ein Alteintrag in Adressform traegt den Streamschluessel seiner Zeit, das
 * Sitzungsverzeichnis fuehrt die Adressen mit dem Schluessel von jetzt. Die alte
 * Adresse traefe dort nie, und der Eintrag behielte nach einem Update die alte
 * Summe. Ueber die Kennung entsteht die heutige Adresse derselben Datei.
 */
function sitzungsSumme(url) {
  return pruefsummeVon(url) || pruefsummeVon(adresseVon(kennungVon(url)))
}

/*
 * Die Groesse zur `sitzungsSumme`, sonst 0 (stre-T-1122). Sie kommt von
 * derselben Adresse, ueber die die Summe gefunden wurde, damit Summe und
 * Groesse aus einem Manifesteintrag stammen.
 */
function sitzungsGroesse(url) {
  return pruefsummeVon(url) ? groesseVon(url) : groesseVon(adresseVon(kennungVon(url)))
}

/*
 * DIE GROESSE DER SITZUNG GILT (stre-T-1124, vorher stre-T-1122). Kennt die
 * Sitzung Summe und Groesse eines Eintrags, steht die Groesse der Datei fest:
 * beide kommen aus demselben Manifesteintrag, und der Server erhebt sie an
 * derselben Datei. Gemessen am 18.12.2026 ueber alle 310 ausgelieferten
 * Manifeste: jede Groesse > 0, zu jeder Summe genau eine, gleich der
 * Dateigroesse auf der Platte. Das gilt auch bei gleicher Summe und bei einem
 * Eintrag ohne Summe. Sonst blieben die falschen Bytes stehen, die
 * 14.5.0-beta.12 und .13 nach einem Update geschrieben haben ({neue Summe,
 * alte Bytes}), und die eines Eintrags aus beta.5 bis .11 ohne Summe.
 *
 * Kennt die Sitzung nur die Summe (ein Manifest ohne bytes, im Bestand nicht
 * vorhanden), bleibt die Sicherung aus stre-T-1122: Wechselt eine gueltige
 * gespeicherte Summe, gehoeren die alten Bytes zu einer anderen Datei, also 0
 * ("unbekannt"). Sonst und ohne Sitzung `null`, die Bytes bleiben.
 *
 * Eine Regel fuer den Schreiber `schreibGeteilt` und den Leser `vorratsSumme`
 * (Kalt-Review stre-T-1122, W1): sonst zeigte der Stand bis zum naechsten
 * Schreiben die alte Groesse und sprang dann ohne Datenaenderung.
 */
function groesseNachUpdate(url, e) {
  const neu = sitzungsSumme(url)
  if (!neu) return null
  const groesse = sitzungsGroesse(url)
  if (groesse > 0) return groesse
  const alt = String(e?.sha || "")
  return /^[a-f0-9]{64}$/.test(alt) && neu !== alt ? 0 : null
}

/**
 * Die Dateipfade eines Eintrags, egal in welcher Form er gespeichert ist.
 *
 * Neu steht `dateien`, alt steht `urls`. Aus beiden kommt dieselbe Liste, und
 * weil die Ableitung an genau einer Stelle steht, koennen die drei Leser des
 * Verzeichnisses nicht auseinanderlaufen.
 */
function dateienVon(e) {
  if (Array.isArray(e?.dateien) && e.dateien.length) return e.dateien.map(String)
  return (e?.urls || []).map(u => zerlegeAdresse(u)?.pfad).filter(Boolean)
}

/** Ein Eintrag mit Pfaden UND den Adressen von heute. */
function mitAdressen(e) {
  const dateien = dateienVon(e)
  return { ...e, dateien, urls: dateien.map(p => assetUrl(e.release, e.variant, p)) }
}

/**
 * Das Kartenverzeichnis lesen, mit frischen Adressen.
 *
 * Der Umzug laeuft BEIM LESEN und schreibt nichts. Ein Alteintrag traegt
 * `urls`, ein neuer `dateien`; aus beiden wird dieselbe Liste. Der Vorteil
 * gegenueber einem Umzug mit Schreibvorgang: er braucht keine Rechte, keine
 * Verbindung und keinen richtigen Zeitpunkt, und eine Welt, die nie schreibt,
 * bleibt trotzdem richtig. Persistent wird die neue Form von selbst, sobald
 * `schreib` das naechste Mal laeuft.
 *
 * Anders als `liesGeteilt` braucht es keine tiefe Kopie (MO-194): das aeussere
 * Objekt ist neu, `mitAdressen` baut je Eintrag eine flache Kopie mit neuen
 * Listen `dateien` und `urls`, die uebrigen Felder sind Grundwerte. Die
 * Aufrufer setzen und loeschen nur Schluessel des aeusseren Objekts.
 */
function lies() {
  let roh
  try { roh = game.settings.get(MODULE_ID, SETTING.offlineHeld) || {} }
  catch (_) { return {} }
  const raus = {}
  for (const [id, e] of Object.entries(roh)) {
    if (!e || typeof e !== "object") continue
    raus[id] = mitAdressen(e)
  }
  return raus
}

async function schreib(alle) {
  // Die Adressen fallen vor dem Schreiben weg, die Pfade bleiben. Wer hier
  // `urls` mitschriebe, legte den heutigen Schluessel wieder in die
  // Welteinstellung, und der ganze Umbau waere umsonst.
  const sauber = {}
  for (const [id, e] of Object.entries(alle || {})) {
    if (!e || typeof e !== "object") continue
    const dateien = dateienVon(e)
    const { urls, ...rest } = e
    sauber[id] = { ...rest, dateien }
  }
  // Die Rueckgabe sagt, ob das Verzeichnis jetzt in der Welt steht. Wer eine
  // Zusage meldet, muss sie lesen: ohne Eintrag ist die Karte beim naechsten
  // Laden der Welt nicht mehr gehalten, auch wenn ihre Dateien noch liegen
  // (MO-163).
  try { await game.settings.set(MODULE_ID, SETTING.offlineHeld, sauber); return true }
  catch (e) { console.warn("Beneos Stream | Offline-Verzeichnis nicht schreibbar", e); return false }
}

/** Die Kennung einer Karte, eindeutig ueber alle Releases und Varianten. */
export function karteId(release, variant, karte) {
  return `${release}|${variant}|${karte}`
}

/** Alle zugesagten Karten, als Liste. */
export function alleKarten() {
  return Object.values(lies()).filter(e => e && typeof e === "object")
}

// ---- Der Gemeinschaftsvorrat -------------------------------------------

/**
 * Der Gemeinschaftsvorrat, nach aussen weiter nach Adresse geschluesselt.
 *
 * Gespeichert wird nach Kennung, aus demselben Grund wie beim Kartenverzeichnis.
 * Zurueckgegeben wird nach Adresse, damit kein einziger Aufrufer sich aendern
 * muss: der Speicher spricht Adressen, und genau dort wird dieser Vorrat
 * benutzt.
 *
 * Ein Eintrag, dessen Schluessel sich nicht zerlegen laesst, bleibt unveraendert
 * stehen. Ihn wegzuwerfen hiesse, dem Kunden Kontingent zu nehmen, weil WIR
 * seinen Eintrag nicht lesen koennen.
 */
function liesGeteilt() {
  let roh
  try { roh = game.settings.get(MODULE_ID, SETTING.offlineGeteilt) || {} }
  catch (_) { return {} }
  const raus = {}
  for (const [k, e] of Object.entries(roh)) {
    if (!e || typeof e !== "object") continue
    // Alt: der Schluessel IST eine Adresse. Neu: er ist eine Kennung.
    const url = /^https?:\/\//.test(k) ? k : (adresseVon(k) || k)
    // EINE KOPIE, NICHT DER GECACHTE WERT (MO-194). Foundry gibt den Wert der
    // Einstellung per Referenz zurueck. Wer einen Eintrag aendert und dann
    // nicht speichern kann, haette sonst die Sitzung geaendert und die Welt
    // nicht: Besitzvermerke staenden nur bis zum Neustart. Die Eintraege sind
    // reines JSON (bytes, karten, sha, fehlt).
    raus[url] = structuredClone(e)
  }
  return raus
}

/*
 * ZWEI EINTRAEGE, EINE KENNUNG (stre-T-1124, b). Ein Alteintrag in Adressform
 * mit dem Streamschluessel seiner Zeit und ein Eintrag unter der heutigen
 * Adresse derselben Datei bilden dieselbe Kennung. Frueher gewann der spaetere,
 * und die Karten des frueheren waren weg: Loeste der Kunde danach die letzte
 * verbliebene Karte, gab der Vorrat die Datei frei, die die verlorenen noch
 * brauchten. Jetzt bleiben alle Karten.
 *
 * Sonst gilt der spaetere Eintrag, er ist das neuere Wissen: die Eintraege, die
 * eine Sitzung im Speicher anlegt, stehen hinter den gelesenen. Das gilt fuer
 * den `fehlt`-Vermerk (Kalt-Review stre-T-1124, W1) und fuer die Summe; eine
 * Summe fehlt dem Eintrag nur, wenn es keine gibt, dann bleibt die fruehere
 * (`schreibGeteilt` legt `sha` nur mit Wert an). Die Bytes nehmen den
 * groesseren Wert nur bei gleicher oder fehlender Summe, wie `vorratsSumme` je
 * Schluessel; bei zwei verschiedenen Summen gehoeren die Bytes zu der Summe,
 * die bleibt (W3), sonst entstuende das Paar {Summe, fremde Bytes}.
 */
function zusammenlegen(frueher, spaeter) {
  const raus = { ...frueher, ...spaeter }
  raus.karten = [...new Set([...(frueher.karten || []), ...(spaeter.karten || [])])]
  const andereSumme = frueher.sha && spaeter.sha && frueher.sha !== spaeter.sha
  raus.bytes = andereSumme ? (Number(spaeter.bytes) || 0)
    : Math.max(Number(frueher.bytes) || 0, Number(spaeter.bytes) || 0)
  if (!spaeter.fehlt) delete raus.fehlt
  return raus
}

async function schreibGeteilt(alle) {
  const sauber = {}
  for (const [url, e] of Object.entries(alle || {})) {
    if (!e || typeof e !== "object") continue
    // DIE PRUEFSUMME GEHT MIT (stre-T-174). Beim Weltstart ist kein Manifest
    // geladen, und nur sie sagt dann, welche Datei dieses Namens gemeint ist.
    // Die Sitzung hat Vorrang, weil eine Datei mit einem Update neue Bytes
    // bekommen kann; kennt sie keine, bleibt die alte. Eine Summe in falscher
    // Form wird nicht geschrieben. Geschrieben wird auch bei Schalter AUS,
    // damit jeder Eintrag, den diese Fassung anfasst, die Summe traegt, bevor
    // der Schalter umgelegt wird. Der Schluessel bleibt die Kennung, und eine
    // aeltere Fassung liest den Eintrag weiter: sie kennt das Feld nicht.
    //
    // Mit der Summe wechselt die Groesse (`groesseNachUpdate`, stre-T-1122):
    // Heilen traegt bei vorhandenen Eintraegen keine nach, und seit stre-T-1117
    // gewinnt in `vorratsSumme` der groessere Wert. Eine geschrumpfte Datei
    // hielte den Stand sonst dauerhaft zu hoch.
    //
    // GRENZE (stre-T-1124, c): Eine Sitzung, die ihr Manifest vor einer
    // Neuveroeffentlichung geladen hat, schreibt die aeltere Summe zurueck. Das
    // Paar bleibt stimmig, weil Summe und Groesse aus einem Manifesteintrag
    // stammen, und das naechste Schreiben mit frischem Manifest setzt die neue.
    const { sha: alt, ...rest } = e
    const sha = sitzungsSumme(url) || (/^[a-f0-9]{64}$/.test(String(alt || "")) ? String(alt) : "")
    const nachUpdate = groesseNachUpdate(url, e)
    if (nachUpdate !== null) rest.bytes = nachUpdate
    const k = kennungVon(url) || url
    const neu = sha ? { ...rest, sha } : rest
    sauber[k] = sauber[k] ? zusammenlegen(sauber[k], neu) : neu
  }
  // Wie `schreib`: die Rueckgabe sagt, ob der Vorrat jetzt in der Welt steht.
  // `geteiltAustragen` gibt nur frei, was danach auch ausgetragen ist (MO-164).
  try { await game.settings.set(MODULE_ID, SETTING.offlineGeteilt, sauber); return true }
  catch (e) { console.warn("Beneos Stream | Gemeinschaftsvorrat nicht schreibbar", e); return false }
}

/*
 * WAS DIESER BROWSER VOM GEMEINSCHAFTSVORRAT GEHALTEN HAT (stre-T-1081).
 *
 * offline-shared ist eine Einstellung der Welt, der Speicher liegt je Browser.
 * Ein Browser, der eine Datei nie gehalten hat, sagt ueber sie nichts aus; einer,
 * der sie gehalten hat und jetzt nicht mehr, meldet genau den Verlust, fuer den
 * der Vermerk `fehlt` gebaut ist. Deshalb fuehrt jeder Browser in einer
 * client-Einstellung, welche Dateien er zuletzt nachweislich gehalten hat.
 *
 * Nicht nur im Speicher: der Verlust passiert zwischen zwei Sitzungen (Chrome
 * raeumt Cache-Eintraege, der Speicherdruck trifft den Vorrat), eine
 * Modulvariable waere danach leer.
 *
 * GRENZE: der Vermerk liegt im localStorage desselben Ursprungs. Leert der
 * Kunde die Websitedaten oder raeumt der Browser den ganzen Ursprung, ist der
 * Vermerk mit dem Speicher weg; dann vermerkt dieser Browser keinen Verlust,
 * und die Dateien zaehlen weiter im Kontingent, bis sie geheilt oder geloest
 * werden (Kalt-Review stre-T-1081, B1).
 *
 * JE WELT (Kalt-Review stre-T-1081, B2). Form `{ <kennung>: { <weltId>: 1 } }`.
 * Statt 1 steht die Pruefsumme, wenn ohne Schreibrecht geheilt wurde (MO-218):
 * dann gibt es keinen Welteintrag, und der Lesepfad findet die Datei nach einem
 * Neustart nur ueber diesen Vermerk (`gespeicherterVorrat` in stream-fetch).
 * Der localStorage gilt fuer alle Welten dieses Servers, offline-shared nur fuer
 * eine. Loest eine Welt ihre letzte Karte mit einer Datei, streicht sie nur
 * ihren eigenen Vermerk: eine andere Welt, die die Datei weiter fuehrt, hat sie
 * mit dem Freigeben tatsaechlich verloren und soll das vermerken. Ein gemeinsamer
 * Vermerk liesse dagegen diesen Browser in der ersten Welt einen Eintrag als
 * fehlend vermerken, den spaeter ein anderer Browser neu angelegt hat.
 *
 * Der Schluessel ist die Kennung, unter der offline-shared den Eintrag
 * speichert. Sie traegt keinen Streamschluessel.
 */
const gesehenKennung = url => kennungVon(url) || url
const gesehenWelt = () => String(game.world?.id || "")

function liesGesehen() {
  try {
    const roh = game.settings.get(MODULE_ID, SETTING.offlineGesehen)
    return roh && typeof roh === "object" ? { ...roh } : {}
  } catch (_) { return {} }   // nicht lesbar: nichts gilt als gehalten, also wird nichts gesetzt
}

/** Hat dieser Browser die Datei in DIESER Welt gehalten? */
function gesehenHier(alle, k) {
  const w = alle[k]
  if (!w || typeof w !== "object") return false
  const wert = w[gesehenWelt()]
  return wert === 1 || /^[a-f0-9]{64}$/.test(String(wert || ""))
}

/**
 * Den Vermerk dieses Browsers fortschreiben: aufnehmen, was nachweislich liegt,
 * streichen, was als verloren vermerkt oder in dieser Welt ausgetragen wurde.
 * ZUSAMMENFUEHREN, nicht ueberschreiben: Kennungen und Welten, die nur eine
 * andere Welt kennt, bleiben stehen.
 * Scheitert das Schreiben, versucht es der naechste Lauf wieder.
 */
async function schreibGesehen(aufnehmen = [], streichen = [], summen = new Map()) {
  const alle = liesGesehen()
  const welt = gesehenWelt()
  let geaendert = false
  for (const k of aufnehmen) {
    const wert = summen.get(k) || 1
    // Ein Lauf ohne Summe ueberschreibt eine gemerkte Summe nicht.
    if (!k || (gesehenHier(alle, k) && (wert === 1 || alle[k][welt] === wert))) continue
    const w = alle[k] && typeof alle[k] === "object" ? alle[k] : {}
    alle[k] = { ...w, [welt]: wert }
    geaendert = true
  }
  for (const k of streichen) {
    const w = alle[k]
    if (!w || typeof w !== "object" || !(welt in w)) continue
    const rest = { ...w }
    delete rest[welt]
    if (Object.keys(rest).length) alle[k] = rest
    else delete alle[k]
    geaendert = true
  }
  if (!geaendert) return
  try { await game.settings.set(MODULE_ID, SETTING.offlineGesehen, alle) }
  catch (e) { console.warn("Beneos Stream | Offline-Vermerk dieses Browsers nicht schreibbar", e) }
}

/** Diese Adressen liegen nachweislich in diesem Browser. */
async function merkeGehalten(urls, mitSumme = false) {
  const liste = (urls || []).filter(Boolean)
  const summen = new Map(mitSumme
    ? liste.map(u => [gesehenKennung(u), sitzungsSumme(u)]).filter(([, sha]) => sha)
    : [])
  await schreibGesehen(liste.map(gesehenKennung), [], summen)
}

/*
 * `istGeteilteDatei` stand bis zum 2026-11-08 hier und liegt jetzt in
 * `stream-settings.mjs`, bei den uebrigen Adressregeln. Der Grund ist ein
 * Importzyklus: `vorratsSchluessel` in `stream-fetch.mjs` braucht sie, und
 * diese Datei importiert aus `stream-fetch.mjs`. Die Regel selbst ist
 * unveraendert, und sie steht weiter an genau EINER Stelle.
 */

/**
 * Die geteilten Adressen EINER Karte.
 *
 * Das Kartenverzeichnis fuehrt unter `urls` nur die eigenen Dateien; die
 * geteilten stehen im Gemeinschaftsvorrat, und die Zugehoerigkeit haengt dort
 * an der Besitzerliste `karten`. Wer die Vollstaendigkeit einer Karte prueft,
 * braucht beide Haelften, sonst prueft er zwei Fuenftel und nennt das ganz.
 */
function geteilteVonKarte(id, vorrat = liesGeteilt()) {
  const raus = []
  for (const [url, e] of Object.entries(vorrat)) {
    if (e && typeof e === "object" && (e.karten || []).includes(id)) raus.push(url)
  }
  return raus
}

/**
 * Ein Index von jeder eigenen Adresse auf die geteilten Dateien ihrer Szene.
 *
 * WARUM ES DEN INDEX BRAUCHT
 *
 * Das Verzeichnis des Gemeinschaftsvorrats fuehrt, was beim Zusagen bekannt
 * war. Das ist zu wenig, sobald das Modul lernt, eine bisher uebersehene Stelle
 * im Szenendokument zu lesen: die neuen Adressen stehen dort nicht, und eine
 * Pruefung, die nur das Verzeichnis fragt, meldet die Karte weiter als
 * vollstaendig, waehrend die Szenenwache sie ablehnt. GEMESSEN am 2026-09-01,
 * nachdem die Symbole der Kartenmarker dazukamen: Wache 14 von 17 Adressen und
 * "unvollstaendig", Pruefung "2 von 2 vollstaendig". Genau der Widerspruch, den
 * dieser Umbau beseitigen soll.
 *
 * DIE ZUORDNUNG LAEUFT UEBER DIE ADRESSEN, NICHT UEBER DEN INSTALLATIONSVERMERK.
 * Der fuehrt seit dem 30.08.2026 ein Feld `karten` mit den Szenen je Karte,
 * aber nur fuer Installationen seit diesem Tag. Gemessen im Pruefstand: 3 von
 * 18 Vermerken tragen es. Ausgerechnet die Altbestaende, um die es hier geht,
 * faenden sich darueber nie.
 *
 * Der Karteneintrag fuehrt seine eigenen Dateien in `urls`. Eine Szene gehoert
 * zur Karte, wenn eine dieser Adressen in ihr vorkommt. Das ist netzfrei,
 * braucht kein Manifest und benutzt in `streamAdressenVon` dieselbe Funktion
 * wie die Szenenwache; die beiden koennen damit nicht mehr auseinanderlaufen.
 *
 * Einmal je Pruefung gebaut, nicht je Karte: sonst liefe der Weltstart bei
 * dreissig Zusagen dreissigmal ueber alle Szenen der Welt.
 */
/**
 * DER INDEX WIRD NACH KENNUNG GEFUEHRT, NICHT NACH ADRESSE.
 *
 * Er entsteht aus den Szenendokumenten, und die tragen die Toradresse mit dem
 * Schluessel von damals. Nachgeschlagen wird er mit Adressen, die aus der
 * Zusagenliste frisch gebaut werden, also mit dem Schluessel von heute. Bis
 * zum 03.09.2026 waren das nach einer Drehung zwei verschiedene Zeichenketten,
 * und der Nachschlag fand still nichts.
 *
 * Still ist hier das Schlimme, denn ein leerer Treffer sieht aus wie eine
 * richtige Antwort. GEMESSEN am 03.09.2026 im Pruefstand V14: mit gedrehtem
 * Schluessel meldete `pruefeVorrat` MEHR vollstaendige Karten als mit dem
 * echten, weil die geteilten Dateien aus dem Index gar nicht erst dazukamen.
 * Und `szenenDerKarte` haette jede Karte fuer szenenlos gehalten, was der
 * erste der zwei Zeugen ist, die eine Zusage loesen.
 *
 * Die Kennung ist `release|variante|pfad`, dieselbe wie in der Zusagenliste
 * seit Aufgabe 164. Auch die geteilten Dateien liegen als Kennung; wer
 * Adressen braucht, baut sie am Ort des Gebrauchs mit `adresseVon`.
 */
let indexCache = null

/**
 * Den Index vergessen. Zu rufen, wenn sich Szenen geaendert haben.
 *
 * Der Index entsteht aus allen Szenendokumenten. Ihn bei jedem Aufruf neu zu
 * bauen war vertretbar, solange nur `pruefeVorrat` ihn brauchte, also einmal je
 * Weltstart. Seit `karteZuSzene` ihn braucht, faellt er in den Warmlauf ueber
 * alle Szenen, und der waere sonst ein Durchlauf im Quadrat.
 */
export function indexVergessen() { indexCache = null }

function geteilterIndex() {
  if (indexCache) return indexCache
  const index = new Map()
  for (const szene of game.scenes ?? []) {
    // NUR DIE ERSTE EBENE, wie die Szenenwache und `karteZuSzene` (MO-163,
    // Kalt-Review). Ohne Netz scheitert eine Szene an ihrer ersten Ebene; was
    // auf einer weiteren liegt, macht sie nicht nutzbar. Laese der Index
    // alle Ebenen, bekaeme eine Karte die Symbole jeder Szene, in der sie nur
    // auf Ebene 2 liegt, und eine Zusage von vor dem Update stuende beim
    // Weltstart als unvollstaendig da.
    const adressen = streamAdressenVon(szene, { ersteStufe: true }) || []
    const geteilt = adressen.filter(istGeteilteDatei)
    if (!geteilt.length) continue
    for (const u of adressen) {
      if (istGeteilteDatei(u)) continue
      const schluessel = kennungVon(u) || u
      let eintrag = index.get(schluessel)
      if (!eintrag) { eintrag = { szenen: [], geteilt: new Set() }; index.set(schluessel, eintrag) }
      eintrag.szenen.push(szene.id)
      for (const g of geteilt) eintrag.geteilt.add(kennungVon(g) || g)
    }
  }
  indexCache = index
  return index
}

/**
 * Alle geteilten Adressen einer Karte, aus dem Verzeichnis UND aus ihren Szenen.
 *
 * Ohne Abkuerzung nach dem ersten Treffer. Eine Karte ist Battlemap und
 * Szenerie zusammen, also mindestens zwei Szenen, und dass beide dieselben
 * Symbole tragen ist eine plausible Annahme, keine gemessene. Die Vereinigung
 * kostet einen Durchlauf ueber zwei bis vier Adressen und macht die Annahme
 * ueberfluessig.
 */
function geteilteAdressenDerKarte(e, vorrat = liesGeteilt(), index = null) {
  const raus = new Set(geteilteVonKarte(karteId(e.release, e.variant, e.karte), vorrat))
  const idx = index || geteilterIndex()
  for (const u of (e.urls || [])) {
    const treffer = idx.get(kennungVon(u) || u)
    if (!treffer) continue
    // Der Index fuehrt Kennungen. Der Aufrufer braucht Adressen, denn er fragt
    // damit den Speicher, und der kennt nur Adressen.
    for (const g of treffer.geteilt) raus.add(adresseVon(g) || g)
  }
  return [...raus]
}

/** Die Szenen einer Karte, ueber dieselbe Zuordnung wie ihre geteilten Dateien. */
function szenenDerKarte(e, index) {
  const raus = new Set()
  for (const u of (e.urls || [])) {
    for (const id of (index.get(kennungVon(u) || u)?.szenen || [])) raus.add(id)
  }
  return [...raus]
}

// ---- Die Kreaturen einer Karte (stre-T-839) ------------------------------

/**
 * Die Toradressen der Kreaturen, die auf dieser Szene stehen, beide Ansichten.
 *
 * BETREIBERENTSCHEID 04.12.2026: wer eine Karte offline haelt, bekommt die
 * Token-Bilder der Kreaturen mit, die auf ihren Szenen stehen. Eine Kreatur
 * ohne Karte wird nie zugesagt; sie zeigt ohne Verbindung das Ersatzbild.
 *
 * Gelesen wird, was die Leinwand zeichnet: `texture.src` und das Bild im Ring
 * (`LEINWAND_FELDER.Token` in stream-leinwand.mjs). Nur Adressen im Raum
 * "kreatur" zaehlen. Ein oertliches Token-Bild liegt schon auf der Platte und
 * hat am Tor nichts zu holen.
 *
 * DIE GEGENANSICHT KOMMT MIT. Die Werkzeugleiste schaltet zwischen 2.5D und
 * Draufsicht, und ohne Verbindung bildet sie die andere Adresse per
 * Namenstausch `-token.webp` gegen `-top.webp` (beneos_utility.js, Rueckfall
 * nach `ansichtGeprueft`). Dieselbe Regel steht hier, damit offline genau die
 * Datei liegt, die der Rueckfall verlangt. Das Register `beneos-json-tokenconfig`
 * wird bewusst nicht gelesen: es kann `topDown: null` tragen, wenn die
 * Draufsicht erst spaeter kam. Fehlt die Gegenansicht am Tor, scheitert nur
 * diese eine Datei, weich wie jede geteilte.
 *
 * WARUM NICHT IN `streamAdressenVon`. Die Szenenwache verlangt jede Adresse
 * dieser Liste im Speicher. Ein Token, den der Spielleiter nach der Zusage
 * setzt, haette die ganze gehaltene Karte gesperrt.
 */
const KREATUR_ANSICHTEN = [["-token.webp", "-top.webp"], ["-top.webp", "-token.webp"]]

export function kreaturAdressenVon(scene) {
  let host = ""
  try { host = new URL(streamBase()).host } catch (_) { return [] }
  if (!host) return []
  const raus = new Set()
  const nimm = (src) => {
    if (typeof src !== "string" || !src) return
    const leinwand = String(leinwandAdresse(src) || "")
    if (!leinwand.includes(host)) return
    const t = zerlegeAdresse(leinwand)
    if (t?.raum !== "kreatur" || !t.pfad) return
    const pfade = [t.pfad]
    for (const [von, zu] of KREATUR_ANSICHTEN) {
      if (t.pfad.endsWith(von)) pfade.push(t.pfad.slice(0, -von.length) + zu)
    }
    // Ueber die Kennung gebaut, mit dem Schluessel von heute, wie jede andere
    // Datei des Vorrats.
    for (const p of pfade) {
      const url = adresseVon(`${t.release}|${t.variant}|${p}`)
      if (url) raus.add(url)
    }
  }
  for (const token of scene?.tokens ?? []) {
    nimm(token?.texture?.src)
    nimm(token?.ring?.subject?.texture)
  }
  return [...raus]
}

/**
 * Was eine Kreaturdatei vor dem Holen voraussichtlich wiegt (stre-T-844).
 *
 * Kein Manifest kennt Kreaturbytes, und das Tor zaehlt sie nicht. Die Vorschau
 * nennt sie trotzdem, damit der Spielleiter sieht, was auf seiner Platte landet.
 * GEMESSEN am 04.12.2026 an der oertlichen Kopie von beneos_tokens, 4000
 * webp-Dateien: `-token.webp` im Mittel 185 KB (n=804), `-top.webp` im Mittel
 * 406 KB (n=797). Alles andere zaehlt wie ein Token-Bild.
 */
export const KREATUR_SCHAETZUNG = { top: 406 * 1024, token: 185 * 1024 }
const kreaturSchaetzung = (url) =>
  String(url).split("?")[0].endsWith("-top.webp") ? KREATUR_SCHAETZUNG.top : KREATUR_SCHAETZUNG.token

/**
 * Was diese Kreaturdateien noch kosten wuerden, in Bytes auf der Platte.
 *
 * Betreiberentscheid 04.12.2026: Kreaturen zaehlen offline NICHT aufs
 * Kontingent. Diese Zahl steht deshalb neben der Kontingentsumme, nie darin.
 * Was im Gemeinschaftsvorrat liegt, kostet 0; ein Fehlvermerk kostet seine
 * bekannten Bytes, sonst gilt die Schaetzung.
 *
 * @param {string[]} urls Toradressen im Raum "kreatur"
 * @returns {{dateien: number, bytes: number}}
 */
export function kreaturKosten(urls) {
  const vorrat = liesGeteilt()
  let dateien = 0
  let bytes = 0
  for (const url of new Set((urls || []).filter(Boolean))) {
    const e = vorrat[url]
    if (e && !e.fehlt) continue
    dateien++
    bytes += Number(e?.bytes) || kreaturSchaetzung(url)
  }
  return { dateien, bytes }
}

/** Liegt diese Vorratsadresse im Raum "kreatur"? Sie zaehlt dann nicht aufs Kontingent. */
const istKreaturDatei = (url) => zerlegeAdresse(url)?.raum === "kreatur"

/**
 * Die Kreaturadressen aller Szenen, die eine dieser Kartendateien zeigen.
 *
 * FRISCH AUS DEN SZENEN, NICHT UEBER DEN INDEX ODER DEN ZUSTANDSSPEICHER.
 * Beide werden beim Setzen eines Tokens nicht erneuert: der Index vergisst
 * sich nur bei Szenenaenderungen, und Foundry meldet einen gesetzten Token als
 * `createToken`, nicht als `updateScene`. Gemessen im Plan-Review: mit
 * gewaermtem Speicher hielt der Ordnerweg keine einzige spaeter gesetzte
 * Kreatur. Der Durchlauf ueber alle Szenen kostet einmal je Zusage.
 *
 * Battlemap und Szenerie sind eine Karte: jede Szene, die eine Datei der
 * Karte zeigt, bringt ihre Kreaturen mit.
 */
function kreaturenDerKarte(urls) {
  const eigene = new Set((urls || []).map(u => kennungVon(u)).filter(Boolean))
  if (!eigene.size) return []
  const raus = new Set()
  for (const szene of game.scenes ?? []) {
    // Erste Ebene, aus demselben Grund wie in `geteilterIndex` (MO-163).
    const zeigt = (streamAdressenVon(szene, { ersteStufe: true }) || []).some(a => eigene.has(kennungVon(a)))
    if (!zeigt) continue
    for (const u of kreaturAdressenVon(szene)) raus.add(u)
  }
  return [...raus]
}

/**
 * Kreaturdateien halten und die Bytes JE DATEI zurueckgeben.
 *
 * Die Kreaturen stehen in keinem Kartenmanifest, ihre Groesse kennt also nur
 * die Antwort selbst; `offlineHalten` nennt sie in `jeDatei`. Ein Aufruf fuer
 * alle Dateien: je Aufruf liest `offlineHalten` den ganzen Speicher fuer den
 * Deckel (Kalt-Review stre-T-839, 20 Dateien neben 200 Eintraegen kosteten
 * einzeln 21 Durchlaeufe). Fehlt `content-length`, zaehlt die Datei mit 0.
 *
 * @returns {Promise<{bytes: Map<string, number>, fehlgeschlagen: number}>}
 */
async function kreaturenHolen(urls) {
  if (!urls.length) return { bytes: new Map(), fehlgeschlagen: 0 }
  const erg = await offlineHalten(urls)
  const jeDatei = erg?.jeDatei || {}
  const bytes = new Map(urls.map(u => [u, Number(jeDatei[u]) || 0]))
  return { bytes, fehlgeschlagen: Number(erg?.fehlgeschlagen) || 0 }
}

/**
 * Laeufe von `kreaturenNachziehen` nacheinander. Setzt die Spielleitung
 * mehrere Token auf einmal, feuert der Haken je Token; parallel holte jeder
 * Lauf dieselben Dateien und meldete sie alle als geholt (Kalt-Review
 * stre-T-839: 4 Laeufe, 32 Abrufe fuer 8 Dateien).
 */
let nachziehKette = Promise.resolve()

/**
 * Ob dieser Client fuer einen gesetzten oder geaenderten Token nachzieht.
 * Gerufen von den Haken an `createToken` (`aenderung` null) und `updateToken`.
 *
 * Nur ein Spielleiter, denn der Vorrat liegt im Browser dessen, der zusagt.
 * Hat ein Spielleiter den Token gesetzt, zieht er selbst nach; ein zweiter
 * Spielleiter holte sonst doppelt. Setzt ein Spieler ihn, zieht der aktive
 * Spielleiter nach, sonst bliebe die Kreatur ungehalten. Bei `updateToken`
 * nur, wenn sich das Bild oder der Ring geaendert hat: ein verschobener Token
 * hat nichts zu holen.
 *
 * "Spielleiter" heisst hier: mit dem Recht, den Vorrat zu schreiben
 * (`offlineSchreibrecht`, MO-209). Ein Assistenz-Spielleiter ohne das Recht
 * zieht nie nach, sein Speichern scheiterte. Setzt er einen Token, zieht wie
 * beim Spieler einer mit Recht nach: der aktive Spielleiter, wenn er es hat,
 * sonst der erste aktive Nutzer mit Recht nach Kennung, damit genau einer holt.
 */
export function sollNachziehen(token, aenderung, userId) {
  if (!offlineSchreibrecht() || !token?.parent) return false
  if (aenderung && aenderung.texture?.src === undefined && aenderung.ring === undefined) return false
  if (userId === game.user.id) return true
  if (offlineSchreibrecht(game.users?.get?.(userId))) return false
  return binGewaehlt()
}

/**
 * Genau einer holt oder prueft: der aktive Spielleiter, wenn er das Recht hat,
 * sonst der erste aktive Nutzer mit Recht nach Kennung. Schrieben zwei Clients
 * dieselbe Welteinstellung, ueberschriebe der spaetere den frueheren.
 */
function binGewaehlt() {
  // `null`, nicht `undefined`: sonst greift der Vorgabewert von
  // `offlineSchreibrecht` und prueft den eigenen Nutzer.
  const aktiv = game.users?.activeGM ?? null
  if (offlineSchreibrecht(aktiv)) return aktiv.id === game.user.id
  const mitRecht = (game.users?.filter?.((u) => u?.active && offlineSchreibrecht(u)) || [])
    .map((u) => String(u.id)).sort()
  return mitRecht[0] === game.user.id
}

/**
 * Kreaturen, die nach der Zusage auf eine Szene gesetzt wurden, nachholen.
 *
 * Gerufen vom Haken an `createToken` und `updateToken` (beneos-stream.mjs).
 * Haelt nur fuer eine Szene, deren Karte zugesagt ist; die Zuordnung laeuft
 * ueber die Dateien der Zusage und braucht weder Manifest noch Tor. Ohne
 * Verbindung scheitert das Holen still, und `pruefeVorrat` meldet deswegen
 * nichts: es prueft Kreaturen nur ueber die Besitzerliste, also den Stand der
 * Zusage.
 *
 * Das Loeschen eines Tokens gibt nichts frei. Freigegeben wird mit der Karte,
 * ueber `geteiltAustragen`.
 *
 * ZWISCHEN LESEN UND SCHREIBEN DES VORRATS STEHT KEIN `await`. Erst wird
 * geholt und der Haltestand je Adresse erhoben, dann wird der Vorrat frisch
 * gelesen, geaendert und geschrieben. Sonst schriebe ein Lauf, der waehrend
 * einer Zusage wartet, deren Eintraege mit seinem alten Stand zurueck.
 * Geschrieben wird nur, wenn sich etwas geaendert hat: die Welteinstellung
 * geht bei jedem Schreiben an alle verbundenen Clients.
 */
export function kreaturenNachziehen(scene) {
  const lauf = nachziehKette.then(() => kreaturenNachziehenJetzt(scene))
  nachziehKette = lauf.catch(() => {})
  return lauf
}

async function kreaturenNachziehenJetzt(scene) {
  if (!streamEnabled()) return { geholt: 0, grund: "kein-streaming" }
  const adressen = kreaturAdressenVon(scene)
  if (!adressen.length) return { geholt: 0, grund: "keine-kreaturen" }
  // Erste Ebene, wie `kreaturenDerKarte`: eine Karte nur auf Ebene 2 bucht
  // keine Kreatur dieser Szene (MO-163).
  const szenenDateien = new Set((streamAdressenVon(scene, { ersteStufe: true }) || []).map(a => kennungVon(a)).filter(Boolean))
  const karten = alleKarten()
    .filter(e => (e.urls || []).some(u => szenenDateien.has(kennungVon(u))))
    .map(e => karteId(e.release, e.variant, e.karte))
  if (!karten.length) return { geholt: 0, grund: "nicht-zugesagt" }
  if (!(await speicherBereit())) return { geholt: 0, grund: "speicher-aus" }

  const zuHolen = []
  for (const u of adressen) if (!(await offlineGehalten([u]))) zuHolen.push(u)
  const { bytes } = await kreaturenHolen(zuHolen)
  const liegt = []
  for (const u of adressen) if (await offlineGehalten([u])) liegt.push(u)

  const vorrat = liesGeteilt()
  let geholt = 0, geaendert = false
  for (const u of liegt) {
    let e = vorrat[u]
    if (!e) { e = vorrat[u] = { bytes: bytes.get(u) || 0, karten: [] }; geaendert = true }
    if (!e.bytes && bytes.get(u)) { e.bytes = bytes.get(u); geaendert = true }
    // Die Datei liegt nachweislich; ein Fehlvermerk aus `geteilteLuecken`
    // haette sie sonst bis zum naechsten Weltstart aus dem Stand genommen.
    if (e.fehlt) { delete e.fehlt; geaendert = true }
    const vorher = (e.karten || []).length
    e.karten = [...new Set([...(e.karten || []), ...karten])]
    if (e.karten.length !== vorher) geaendert = true
    if (zuHolen.includes(u)) geholt++
  }
  if (geaendert) await schreibGeteilt(vorrat)
  // Nach dem Schreiben: zwischen `liesGeteilt` und `schreibGeteilt` darf kein
  // `await` stehen. Ohne diese Zeile wuerde eine Datei, die vor dem naechsten
  // Weltstart geraeumt wird, nie als fehlend vermerkt (stre-T-1081).
  await merkeGehalten(liegt)
  return { geholt }
}

/**
 * Gehaltene Kreaturen zugesagter Karten in den Gemeinschaftsvorrat tragen.
 * Beim Weltstart vor `geteilteWaisen` gerufen, also bevor `verwaisteLoesen`
 * einer gehaltenen Datei ohne Eintrag den Dauerstempel nimmt (MO-194).
 *
 * Konnte `kreaturenNachziehen` den Vorrat nicht speichern, liegt die Kreatur
 * gehalten, aber ohne Vermerk. Neu versucht wird sonst erst beim naechsten
 * Token-Ereignis auf derselben Szene. Ohne ein solches verlor sie beim
 * Weltstart den Dauerstempel, und `pruefeVorrat` meldete nichts, denn es sieht
 * Kreaturen nur ueber den Vorrat (Probe 4.2, gemessen am 17.12.2026). Der
 * Abgleich heilt diesen und jeden anderen Weg zu einer solchen Luecke.
 *
 * Er holt nichts und fragt kein Tor. Die Groesse eines neuen Eintrags kommt
 * aus der Ablage (`gehalteneBytes`), denn Kreaturen stehen in keinem Manifest.
 * Sie zaehlt nicht aufs Kontingent, aber in `kreaturStand` und damit in die
 * Leiste.
 *
 * Wie in `kreaturenNachziehenJetzt`: erst den Speicher fragen, dann den Vorrat
 * frisch lesen, aendern und schreiben, ohne `await` dazwischen. Geschrieben
 * wird nur bei einer Aenderung.
 *
 * Die Szenen werden einmal je Abgleich gelesen, nicht je Karte wie in
 * `kreaturenDerKarte`: sonst liefe der Weltstart bei dreissig Zusagen
 * dreissigmal ueber alle Szenen (Kalt-Review MO-194). Die Regel ist dieselbe,
 * erste Ebene, und jede Szene, die eine Datei der Karte zeigt, bringt ihre
 * Kreaturen mit.
 *
 * LAESST SICH DER VORRAT NICHT SPEICHERN, gibt er die Eintraege als `deckung`
 * zurueck. `beimWeltstart` reicht sie an `verwaisteLoesen` weiter, das den
 * Kreaturen sonst gleich danach den Dauerstempel naehme. Danach saehe sie
 * `gehalteneBytes` nicht mehr als gehalten, und kein spaeterer Weltstart truege
 * sie nach (Kalt-Review MO-194, gemessen als Probe (k)).
 *
 * @returns {Promise<{eingetragen: number, gespeichert: boolean, deckung: object}>}
 */
export async function kreaturenAbgleichen() {
  const szenen = []
  for (const szene of game.scenes ?? []) {
    const kreaturen = [...kreaturAdressenVon(szene)]
    if (!kreaturen.length) continue
    const zeigt = new Set((streamAdressenVon(szene, { ersteStufe: true }) || []).map(a => kennungVon(a)).filter(Boolean))
    szenen.push([zeigt, kreaturen])
  }
  const vorher = liesGeteilt()
  const funde = []
  for (const e of alleKarten()) {
    const id = karteId(e.release, e.variant, e.karte)
    const eigene = [...new Set((e.urls || []).map(u => kennungVon(u)).filter(Boolean))]
    const adressen = new Set()
    for (const [zeigt, kreaturen] of szenen) {
      if (!eigene.some(k => zeigt.has(k))) continue
      for (const u of kreaturen) adressen.add(u)
    }
    for (const u of adressen) {
      const v = vorher[u]
      if (v && (v.karten || []).includes(id) && v.bytes) continue
      const bytes = await gehalteneBytes(u)
      if (bytes === null) continue          // nicht gehalten: nichts zu schuetzen
      funde.push([u, id, bytes])
    }
  }
  const vorrat = liesGeteilt()
  let eingetragen = 0, geaendert = false
  for (const [u, id, bytes] of funde) {
    const v = vorrat[u] ??= { bytes: 0, karten: [] }
    if (!v.bytes && bytes) { v.bytes = bytes; geaendert = true }
    if (!(v.karten || []).includes(id)) { v.karten = [...(v.karten || []), id]; eingetragen++; geaendert = true }
  }
  if (!geaendert) return { eingetragen: 0, gespeichert: true, deckung: {} }
  const gespeichert = await schreibGeteilt(vorrat)
  const deckung = gespeichert ? {} : Object.fromEntries(funde.map(([u]) => [u, vorrat[u]]))
  return { eingetragen, gespeichert, deckung }
}

/**
 * Was der Gemeinschaftsvorrat wiegt, und wie viele Dateien er fuehrt.
 *
 * Markierte Eintraege zaehlen nicht mit. Ein `fehlt`-Vermerk sagt, dass die
 * Datei nicht mehr im Speicher liegt; sie zu berechnen hiesse, dem Kunden
 * Kontingent fuer Bytes abzuziehen, die er gar nicht hat. Siehe
 * `geteilteLuecken`.
 */
export function geteilterStand() {
  // Je Zaehlschluessel einmal (`vorratsZaehlSchluessel`, stre-T-1120): je
  // gueltiger Pruefsumme einmal, unabhaengig von Name und Schalter, wie das Tor.
  // Ohne Summe je Ablageschluessel, und der kommt weiter aus dem
  // Sitzungsverzeichnis. Sonst zaehlt eine Datei zweier Releases beim Weltstart
  // ohne Manifest zweimal. Die Summe kommt aus der Sitzung vor dem Eintrag, wie
  // in `schreibGeteilt` (stre-T-1115, stre-T-1117). `geteiltAustragen` bildet
  // dagegen Ablageschluessel (`geteilterEintragsSchluessel`), dort sind zwei
  // Namen zwei Dateien. Es gibt eine ausgetragene Datei unter der gespeicherten
  // und der Sitzungssumme frei (stre-T-1119).
  return vorratsSumme(false)
}

/**
 * Die gehaltenen Kreaturdateien, getrennt vom Rest des Gemeinschaftsvorrats
 * (stre-T-844). Sie liegen auf der Platte, zaehlen aber nicht aufs Kontingent,
 * genau wie am Tor, das nur Kartendateien bucht.
 */
export function kreaturStand() {
  return vorratsSumme(true)
}

/** Nicht-Kreaturen je Zaehlschluessel, Kreaturen je Ablageschluessel (stre-T-1120). */
function vorratsSumme(kreaturen) {
  const je = new Map()
  for (const [url, e] of Object.entries(liesGeteilt())) {
    if (!e || typeof e !== "object" || e.fehlt) continue
    if (istKreaturDatei(url) !== kreaturen) continue
    /*
     * JE GUELTIGER PRUEFSUMME EINMAL, OHNE NAMEN, WIE DAS TOR RECHNET
     * (stre-T-1115, stre-T-1120). Das Tor bucht je Inhalt (stream-worker
     * src/offline.js, belegteBytes); dieselben Bytes unter zwei Namen zaehlen
     * deshalb auch hier einmal (`vorratsZaehlSchluessel`). Ohne gueltige
     * Pruefsumme zaehlt jede Ablage einzeln, dann wird nicht geraten.
     * KREATUREN zaehlen je Ablage: sie gehen nicht aufs Kontingent, nur auf die
     * Platte, und dort liegen zwei Adressen gleicher Bytes zweimal (stre-T-844).
     *
     * Eine GRENZE bleibt bewusst stehen: Dieselben Bytes koennen zweimal im
     * Browser liegen und hier einmal zaehlen, unter zwei Namen (F2) oder unter
     * Kartenschluesseln aus der Zeit mit Schalter AUS. Das unterschaetzt den
     * Platz im Browser, folgt aber dem Kontingent am Tor (Entscheid orch 17.12.
     * und 18.12.). Gemessen sind es hoechstens 0,73 MB je F2-Doppel, 15,5 MB
     * ueber den ganzen Katalog. DAUERHAFT gilt das fuer Namen, die `routenName`
     * in stream-fetch.mjs abweist (Leerzeichen, Nicht-ASCII): sie liegen immer
     * unter Kartenschluesseln, eine geteilte Kopie entsteht nie, und sie
     * zaehlen hier trotzdem je Pruefsumme einmal.
     *
     * DIE SITZUNG GEHT VOR, WIE IN `schreibGeteilt` (stre-T-1117, F3). Die neue
     * Summe nach einem Update steht nur in Eintraegen, die mit geladenem
     * Manifest geschrieben wurden; ein anderer traegt noch die alte. Ohne
     * Manifest bleibt die gespeicherte das einzige Wissen. Die Sitzung findet
     * auch einen Alteintrag in Adressform (`sitzungsSumme`, stre-T-1119 B2).
     *
     * JE SCHLUESSEL DER GROESSERE BYTES-WERT (stre-T-1117, F1). Gleiche Summe
     * heisst gleiche Bytes, und eine 0 heisst "unbekannt": Heilen und die Zusage
     * einer schon liegenden Datei schreiben sie, wenn kein Manifest die Groesse
     * nennt.
     *
     * NACH EINEM UPDATE DIE GROESSE DER NEUEN SUMME, wie `schreibGeteilt` sie
     * schreiben wird (`groesseNachUpdate`, stre-T-1122). Je Schluessel steht
     * deshalb die Zahl, nicht der Eintrag.
     */
    const sha = sitzungsSumme(url) || e?.sha
    const s = kreaturen ? geteilterEintragsSchluessel(url, sha) : vorratsZaehlSchluessel(url, sha)
    const alt = je.get(s)
    const bytes = groesseNachUpdate(url, e) ?? (Number(e.bytes) || 0)
    if (alt === undefined || bytes > alt) je.set(s, bytes)
  }
  const alle = [...je.values()]
  return { dateien: alle.length, bytes: alle.reduce((s, b) => s + b, 0) }
}

/**
 * Welche geteilten Dateien einer Zusage Kontingent kosten (stre-T-1121). Eine
 * Regel fuer `karteZusagen`, `szenenzustand` und `szenenVorschau`, damit Menue
 * und Zusage dasselbe sagen.
 *
 * Je Zaehlschluessel einmal, wie `vorratsSumme` den Stand zaehlt
 * (`vorratsZaehlSchluessel`, stre-T-1120) und wie das Tor bucht. Ohne gueltige
 * Pruefsumme ist der Schluessel die Ablage, dann wird nicht geraten. Ein
 * Fehlvermerk zaehlt als nicht gehalten (stre-T-1081). Gehaltene Kreaturen
 * halten nichts frei, sie stehen nicht im Stand (stre-T-844). Kreaturen in der
 * Liste kosten ohnehin 0 Bytes (`karteZusagen`).
 *
 * JE SCHLUESSEL DER GROESSERE BYTES-WERT, WIE IM STAND (stre-T-1117 F1,
 * Kalt-Review stre-T-1121). Eine 0 heisst "unbekannt". Kosten ist, was der
 * Stand nach der Zusage mehr zaehlt: der groesste Wert der Liste ueber dem
 * gehaltenen. Liegt die Summe schon mit gleichen oder mehr Bytes, kostet sie
 * nichts; liegt sie mit 0, kostet sie ihre Bytes. Von zwei Adressen derselben
 * Summe in der Liste zaehlt die groessere, nicht die erste.
 *
 * Ohne Speicherzugriff: das kostet die Liste "liegt nicht im Speicher", und
 * die entsteht erst nach der Kontingentpruefung.
 *
 * @param {{url: string, bytes?: number}[]} liste
 * @param {Object<string, object>} vorrat aus `liesGeteilt`
 * @returns {{url: string, bytes?: number}[]} je Schluessel die Datei, die
 *   kostet, mit den Bytes, die sie kostet
 */
function geteiltKostet(liste, vorrat) {
  const zaehl = (url, e) => vorratsZaehlSchluessel(url, sitzungsSumme(url) || e?.sha)
  const gehalten = new Map()
  for (const [u, e] of Object.entries(vorrat)) {
    if (!e || typeof e !== "object" || e.fehlt || istKreaturDatei(u)) continue
    const z = zaehl(u, e)
    const bytes = groesseNachUpdate(u, e) ?? (Number(e.bytes) || 0)
    if (!(gehalten.get(z) >= bytes)) gehalten.set(z, bytes)
  }
  const je = new Map()
  for (const g of liste) {
    if (!g?.url) continue
    const eintrag = vorrat[g.url]
    if (eintrag && !eintrag.fehlt) continue
    const z = zaehl(g.url, eintrag)
    const alt = je.get(z)
    if (!alt || (Number(g.bytes) || 0) > (Number(alt.bytes) || 0)) je.set(z, g)
  }
  const aus = []
  for (const [z, g] of je) {
    if (!gehalten.has(z)) { aus.push(g); continue }
    const mehr = (Number(g.bytes) || 0) - gehalten.get(z)
    if (mehr > 0) aus.push({ ...g, bytes: mehr })
  }
  return aus
}

/**
 * Was die zugesagten Karten zusammen wiegen, und wie viele es sind.
 *
 * Der Gemeinschaftsvorrat zaehlt MIT, aber nur einmal. Er liegt genauso im
 * Speicher des Kunden wie eine Karte, und ein Kontingent, das ihn nicht sieht,
 * waere um seine Groesse zu grosszuegig. `karten` bleibt die Zahl der Karten,
 * denn das ist die Einheit, in der der Kunde denkt.
 */
export function vorratsstand() {
  const liste = alleKarten()
  const geteilt = geteilterStand()
  const kreatur = kreaturStand()
  return {
    karten: liste.length,
    bytes: liste.reduce((s, e) => s + (Number(e.bytes) || 0), 0) + geteilt.bytes,
    geteiltBytes: geteilt.bytes,
    geteiltDateien: geteilt.dateien,
    // Neben `bytes`, nie darin: Kreaturen zaehlen nicht aufs Kontingent (stre-T-844).
    kreaturBytes: kreatur.bytes,
    kreaturDateien: kreatur.dateien,
  }
}

/** Ist diese Karte zugesagt? Reine Frage an das Verzeichnis, nicht an den Speicher. */
export function istZugesagt(release, variant, karte) {
  return Boolean(lies()[karteId(release, variant, karte)])
}

/**
 * Das Tor um eine Karte bitten, oder sie ihm zurueckgeben.
 *
 * WARUM DAS TOR UND NICHT DIESES MODUL ENTSCHEIDET
 *
 * Die Pruefung weiter unten kennt nur den Vorrat DIESER Welt. Das Kontingent
 * gilt aber je Konto, und ein Kunde kann sich in zehn Sekunden eine zweite
 * Welt anlegen. Nur das Tor sieht alle Welten eines Kontos zusammen.
 *
 * Ausserdem kennt nur das Tor die Groessen aus erster Hand. Eine Zahl, die der
 * Gezaehlte selbst liefert, ist keine Abrechnung: der Schluessel steht im
 * Klartext in jedem Szenendokument, wer ihn kennt, schickt Null.
 *
 * Die Pruefung im Modul bleibt trotzdem stehen. Sie erspart im Normalfall
 * einen Abruf und eine Wartezeit, und sie kann dem Kunden sofort sagen, warum
 * es nicht geht. Sie ist Komfort, nicht die Grenze.
 *
 * PER POST, SEIT STRE-T-137. Die Zusage belegt Kontingent, und ein GET darf
 * vorab geholt werden: ein Browser, der eine Adresse vorlaedt, ein
 * Vorschau-Bot, ein Zwischenspeicher. Einen POST holt niemand vorab. Aeltere
 * Modulstaende sagen weiter per GET zu; das Tor nimmt beides an und weist ein
 * GET in Modulform in keiner Stufe ab (stre-T-136), also verliert dadurch
 * niemand Zugriff. Ohne Rumpf und ohne eigene Kopfzeilen bleibt der POST eine
 * einfache Anfrage ohne Vorabpruefung des Browsers, wie die Freigabe.
 */
async function torFragen(weg, methode = "POST", signal = undefined) {
  const schluessel = streamKey()
  if (!schluessel) return { ok: false, grund: "kein-schluessel" }
  const basis = streamBase().replace(/\/+$/, "")
  try {
    const r = await fetch(`${basis}/offline/${encodeURIComponent(schluessel)}${weg}`,
      signal ? { method: methode, signal } : { method: methode })
    let inhalt = null
    try { inhalt = await r.json() } catch (_) { inhalt = null }
    if (!r.ok && r.status !== 409) {
      return { ok: false, grund: "tor-fehler", status: r.status, inhalt }
    }
    return { ok: Boolean(inhalt && inhalt.ok), status: r.status, inhalt }
  } catch (_e) {
    // Kein Netz. Eine Karte offline zu nehmen heisst, sie zu holen, und das
    // braucht ohnehin das Tor. Also ist das hier kein Sonderfall, sondern
    // derselbe Fall, nur frueher erkannt.
    return { ok: false, grund: "kein-netz" }
  }
}

const kartenWeg = (release, variant, karte) =>
  `/${encodeURIComponent(release)}/${encodeURIComponent(variant)}/${encodeURIComponent(karte)}`

/**
 * Eine Karte zusagen: erst das Tor fragen, dann holen, dann eintragen.
 *
 * Die Reihenfolge ist bindend. Ein Eintrag, dessen Dateien nicht liegen, waere
 * genau die Luege, die dieses Verzeichnis aufdecken soll. Und ein Holen ohne
 * Zusage des Tors waere ein Kontingent, das nur diese eine Welt kennt.
 */
export async function karteZusagen({ release, variant, karte, name, urls, bytes, geteilt, onProgress }) {
  if (!streamEnabled()) return { ok: false, grund: "kein-streaming" }
  // In einer Download-Welt liest der Abruf nicht aus dem Speicher, die Karte
  // waere offline trotzdem leer. Gefragt wird VOR dem Tor, denn die Zusage
  // bucht dort Kontingent (stre-T-056 Teil D).
  if (offlineVorratAus()) return { ok: false, grund: "download-welt" }
  const liste = [...new Set((urls || []).filter(Boolean))]
  if (!liste.length) return { ok: false, grund: "keine-dateien" }
  // Ohne Speicher wird nichts gehalten, also auch nichts zugesagt. Gefragt
  // wird vor dem Tor, denn die Zusage bucht dort Kontingent (stre-T-145).
  if (!(await speicherBereit())) return { ok: false, grund: "speicher-aus" }

  // ZWEI FRAGEN, ZWEI LISTEN.
  //
  // "Kostet Kontingent" und "muss geholt werden" sind nicht dasselbe, und sie
  // in einer Liste zu fuehren war der Fehler. Das Verzeichnis des
  // Gemeinschaftsvorrats und der Speicher koennen auseinanderlaufen: Chrome
  // raeumt unter Druck einen ganzen Ursprung, das Verzeichnis bleibt stehen.
  // Ein Filter, der nur das Verzeichnis fragt, ueberspringt dann genau die
  // Dateien, die fehlen, und die Luecke wird nie wieder geschlossen.
  //
  // GEMESSEN am 2026-09-01 im Pruefstand V14: eine zugesagte Karte brauchte
  // fuenf Adressen, zwei lagen im Speicher, die drei geteilten fehlten. Die
  // Szene wurde ohne Verbindung abgelehnt, obwohl der Kunde sie ausdruecklich
  // offline gestellt hatte.
  const geteiltVorrat = liesGeteilt()
  // Die Kreaturen der Karte reisen als geteilte Dateien mit (stre-T-839, siehe
  // `kreaturAdressenVon`). Geteilt und nicht unter `urls`: das Verzeichnis
  // speichert dort nur Pfade und baut sie mit Release und Variante der KARTE
  // neu (`mitAdressen`), aus einer Kreatur wuerde eine Kartendatei, die es nicht
  // gibt. Im Gemeinschaftsvorrat steht sie unter ihrer eigenen Kennung, mit
  // Besitzerliste, und geht erst, wenn keine Karte sie mehr braucht. Ihre Bytes
  // kennt kein Manifest; sie zaehlen deshalb erst nach dem Holen.
  const geteiltVorgabe = (geteilt || []).filter(g => g?.url)
  const schonGenannt = new Set(geteiltVorgabe.map(g => g.url))
  const geteiltListe = [...geteiltVorgabe,
    ...kreaturenDerKarte(liste).filter(u => !schonGenannt.has(u)).map(url => ({ url, bytes: 0 }))]
  // Unbekannt heisst: das Verzeichnis kennt sie nicht, oder es fuehrt sie als
  // fehlend. Nur das kostet Kontingent, denn was das Verzeichnis ungemarkt
  // fuehrt, zaehlt `geteilterStand` bereits mit; beides zu zaehlen hiesse,
  // dieselbe Datei doppelt zu berechnen. Je Pruefsumme einmal, und Gehaltenes
  // gleicher Summe kostet nichts (`geteiltKostet`, stre-T-1121).
  const geteiltUnbekannt = geteiltKostet(geteiltListe, geteiltVorrat)
  const geteiltNeuBytes = geteiltUnbekannt.reduce((s, g) => s + (Number(g.bytes) || 0), 0)
  // Die zweite Liste, "liegt nicht im Speicher", entsteht erst weiter unten.
  // Sie kostet einen Speicherzugriff je Datei, und den soll niemand bezahlen,
  // dessen Zusage gleich am Kontingent oder am Tor scheitert.

  // DAS KONTINGENT WIRD VOR DEM HOLEN GEPRUEFT, NICHT DANACH.
  //
  // Bis zum 29.08.2026 gab es diese Pruefung gar nicht. `offlineHalten` kennt
  // nur den Deckel des BROWSERS, also sieben Zehntel dessen, was der Browser
  // hergibt; gemessen waren das 7,3 GB statt der vereinbarten 3. Das
  // Kontingent stand in der Anzeige und wirkte nirgends.
  //
  // Geprueft wird vorher, weil eine Karte, die erst geholt und dann abgelehnt
  // wird, ihre Bytes bereits verbraucht hat. Die Groesse steht dafuer im
  // Manifest und kommt ueber `karteZuSzene` mit.
  //
  // Das ist Komfort, keine Sicherung: wer seinen Schluessel kennt, kann am
  // Modul vorbei holen. Die verbindliche Grenze zieht das Tor.
  const schon = vorratsstand().bytes
  const grenze = await kontingentMessen()
  // Die noch fehlenden geteilten Dateien zaehlen mit. Sie liegen sonst im
  // Speicher, ohne dass das Kontingent sie kennt.
  const braucht = (Number(bytes) || 0) + geteiltNeuBytes
  // DIESE SCHAETZUNG DARF NUR NOCH ABLEHNEN, WENN NIEMAND ZU FRAGEN IST.
  //
  // Seit dem 01.09.2026 zaehlt das Tor je INHALT statt je Adresse: dieselbe
  // Tonspur in zwei Releases kostet einmal. Diese Rechnung hier kann das nicht
  // nachvollziehen, denn das Kartenverzeichnis fuehrt bewusst keine Dateipfade,
  // sie machten drei Viertel seiner Groesse aus. Sie summiert also weiter je
  // Karte und liegt damit systematisch zu hoch.
  //
  // Zu hoch ist die sichere Richtung, aber nicht die richtige: sie liegt genau
  // in dem Fall zu hoch, fuer den die Umstellung gemacht wurde. Gemessen ueber
  // die 286 ausgelieferten Manifeste teilen sich Releases einer
  // Kampagnenfamilie 40 bis 52 Prozent ihrer Bytes. Wer die fuenfte
  // Vallaki-Karte offline nimmt, bekaeme hier "Kontingent voll", waehrend das
  // Tor sie laengst durchgelassen haette.
  //
  // Deshalb entscheidet die Schaetzung nicht mehr, sie warnt nur noch. Sie
  // lehnt allein dann ab, wenn das Tor nicht erreichbar ist; ohne Verbindung
  // ist ohnehin nichts zu holen, und dann ist eine zu strenge Schaetzung
  // besser als gar keine.
  const zuEng = braucht > 0 && schon + braucht > grenze

  // AUSNAHME seit stre-T-878: zieht der Browserspeicher die engere Grenze, hat
  // die Schaetzung das letzte Wort. Das Tor kennt den Browser nicht und sagte
  // zu, die Hausordnung in `stream-fetch.mjs` hielte die Karte dann trotzdem
  // nicht (`deckelErreicht`). Abgelehnt wird vor dem Tor, damit nichts gebucht
  // wird, und mit derselben Grenze, die die Leiste zeigt.
  if (zuEng && grenze < KONTINGENT_BYTES) {
    const frei = Math.max(0, grenze - schon)
    return { ok: false, grund: "kontingent", belegt: schon, grenze, braucht, frei }
  }

  // Das Tor fragen, BEVOR ein Byte fliesst. Sagt es nein, wird nicht geholt.
  const zusage = await torFragen(kartenWeg(release, variant, karte), "POST")
  if (!zusage.ok && zuEng && zusage.grund === "kein-netz") {
    // Keine Leitung UND die eigene Rechnung sagt voll. Das ist der einzige
    // Fall, in dem die Schaetzung das letzte Wort hat. Ausdruecklich NICHT bei
    // "kein-schluessel": das ist kein Kontingentproblem, und eine
    // Kontingentmeldung wuerde dort in die falsche Richtung zeigen.
    return {
      ok: false, grund: "kontingent",
      belegt: schon, grenze, braucht, frei: Math.max(0, grenze - schon),
    }
  }
  if (!zusage.ok) {
    if (zusage.status === 409 && zusage.inhalt?.reason === "quota") {
      // Die Meldung nennt nie mehr Platz, als die Leiste zeigt (stre-T-878):
      // das Tor rechnet mit sieben, der Browser kann enger sein.
      const torGrenze = Number(zusage.inhalt.quota)
      const torFrei = Number(zusage.inhalt.free)
      return {
        ok: false, grund: "kontingent",
        belegt: zusage.inhalt.used,
        grenze: Number.isFinite(torGrenze) ? Math.min(torGrenze, grenze) : grenze,
        braucht: zusage.inhalt.needs,
        frei: Number.isFinite(torFrei) ? Math.min(torFrei, Math.max(0, grenze - schon)) : Math.max(0, grenze - schon),
      }
    }
    return { ok: false, grund: zusage.grund || "tor-abgelehnt", status: zusage.status }
  }

  const ergebnis = await offlineHalten(liste, onProgress)
  if (ergebnis.speicherAus) {
    // Der Speicher ist zwischen Vorpruefung und Holen ausgefallen, oder der
    // lokale Speicher wurde abgeschaltet. Das Ergebnis zeigt dann nur Nullen
    // und keinen Fehlschlag, also wird die Zusage hier zurueckgegeben, wie
    // beim Deckel (stre-T-145).
    await torFragen(kartenWeg(release, variant, karte) + "/release", "POST")
    return { ok: false, grund: "speicher-aus", ergebnis }
  }
  if (ergebnis.deckelErreicht) {
    // Nicht geholt heisst nicht gehalten: die Zusage sofort zurueckgeben,
    // sonst zaehlt das Tor Bytes, die nirgends liegen.
    await torFragen(kartenWeg(release, variant, karte) + "/release", "POST")
    return { ok: false, grund: "deckel", ergebnis }
  }
  if (ergebnis.fehlgeschlagen > 0) {
    // Halb gehalten ist schlechter als gar nicht: die Karte belegt Platz und
    // zeichnet trotzdem nicht. Also zuruecknehmen, was schon liegt, und die
    // Zusage gleich mit.
    await offlineFreigeben(liste)
    await torFragen(kartenWeg(release, variant, karte) + "/release", "POST")
    // `grund` bleibt "unvollstaendig" und damit der Vertrag, den drei Stellen
    // lesen. `ursache` ist die haeufigste Einzelursache darunter und steht
    // daneben, weil der Kunde genau eine davon selbst beheben kann, naemlich
    // "voll" (OP-PRJ-185).
    return { ok: false, grund: "unvollstaendig", ursache: haeufigsterGrund(ergebnis.gruende), ergebnis }
  }

  // DIE GETEILTEN DATEIEN NACH DER KARTE, NICHT VORHER.
  //
  // Scheitert die Karte, sind sie umsonst geholt. Scheitern SIE, ist die Karte
  // trotzdem etwas wert: sie zeichnet, nur ohne ihre Symbole. Deshalb bricht
  // ein Fehlschlag hier die Zusage nicht ab, er wird vermerkt.
  //
  // Eingetragen wird nur, was wirklich liegt. Ein Eintrag ohne Bytes waere
  // dieselbe Luege, die das Kartenverzeichnis vermeiden soll, nur eine Ebene
  // tiefer, und niemand wuerde ihn je wieder los.
  const meineId = karteId(release, variant, karte)
  let geteiltGeholt = 0, geteiltFehlt = 0

  // Der gemeinsame Rueckweg, wenn eine der beiden Buchfuehrungen der Welt die
  // Zusage nicht speichern kann (MO-163 Verzeichnis, MO-194 Vorrat): die
  // Besitzvermerke dieser Karte austragen, ihre Dateien freigeben, die Zusage
  // beim Tor zurueckgeben.
  const zusageZuruecknehmen = async ({ vorratGespeichert }) => {
    const aus = await geteiltAustragen([meineId])
    // Nur wenn der Vorrat dieser Zusage in der Welt stand, kann nach einem
    // gescheiterten Austragen ein Vermerk dieser Karte dort stehen bleiben.
    if (vorratGespeichert && !aus.gespeichert) {
      console.warn("Beneos Stream | Zusage zurueckgenommen, Gemeinschaftsvorrat nicht speicherbar: "
        + "Besitzvermerke dieser Karte bleiben bis zum naechsten Weltstart stehen")
    }
    await offlineFreigeben(liste)
    await torFragen(kartenWeg(release, variant, karte) + "/release", "POST")
    return { ok: false, grund: "nicht-gespeichert", ergebnis }
  }

  if (geteiltListe.length) {
    // Zu holen heisst: liegt nicht im Speicher. Obermenge von `geteiltUnbekannt`,
    // denn ein Eintrag ohne Datei ist genau der Zustand, den `geteilteLuecken`
    // aufraeumt; er entsteht aber auch mitten in einer Sitzung, wenn der Browser
    // unter Speicherdruck den ganzen Ursprung raeumt.
    const geteiltZuHolen = [], schonGehalten = new Set()
    for (const g of geteiltListe) {
      if (!(await offlineGehalten([g.url]))) geteiltZuHolen.push(g)
      else schonGehalten.add(g)
    }
    // Holen und Haltestand erheben VOR dem Lesen des Vorrats: zwischen
    // `liesGeteilt` und `schreibGeteilt` darf kein `await` stehen, sonst
    // schriebe diese Zusage den Eintrag zurueck, den `kreaturenNachziehen`
    // waehrenddessen gesetzt hat (Kalt-Review stre-T-839).
    const nunGehalten = []
    let jeDatei = {}
    if (geteiltZuHolen.length) {
      // Kreaturen und Symbole in einem Aufruf; die Bytes einer Kreatur kennt
      // kein Manifest, sie kommen aus `jeDatei`.
      const erg = await offlineHalten(geteiltZuHolen.map(g => g.url))
      geteiltFehlt = Number(erg.fehlgeschlagen) || 0
      jeDatei = erg.jeDatei || {}
      for (const g of geteiltZuHolen) {
        // `offlineGehalten` und nicht `alleImSpeicher`: Letzteres nickt auch
        // frische Wegwerfware ohne Dauerstempel ab, und die raeumt der naechste
        // `raumSchaffen` weg. Dann stuende wieder ein Eintrag im Verzeichnis
        // ohne Datei dahinter, also genau der Zustand, den dieser Umbau
        // beseitigt.
        if (await offlineGehalten([g.url])) nunGehalten.push(g)
      }
    }
    const vorrat = liesGeteilt()
    for (const g of nunGehalten) {
      // Die Besitzerliste erhalten. `geteiltZuHolen` enthaelt auch Dateien,
      // die das Verzeichnis bereits fuehrt, deren Datei aber fehlte; sie
      // pauschal auf `[meineId]` zu setzen naehme allen anderen Karten ihren
      // Verweis, und die erste geloeste Karte risse ihnen die Symbole weg.
      vorrat[g.url] = { bytes: Number(g.bytes) || Number(jeDatei[g.url]) || 0, karten: vorrat[g.url]?.karten || [],
        ...(vorrat[g.url]?.sha ? { sha: vorrat[g.url].sha } : {}) }
      geteiltGeholt++
    }
    // Auch die schon liegenden bekommen diese Karte als Verweis, sonst gaebe
    // die erste geloeste Karte Dateien frei, die eine zweite noch braucht.
    //
    // EINE SCHON GEHALTENE DATEI OHNE EINTRAG BEKOMMT EINEN (Kalt-Review
    // stre-T-175). Bei Schalter AN liegt eine Datei, die Karte A geholt hat,
    // unter ihrem geteilten Schluessel und gilt fuer Karte B gleicher Bytes
    // schon als gehalten. Ohne Eintrag unter der Kennung von B fehlte offline
    // die Pruefsumme fuer B, und das Loesen von A gaebe die Datei frei, die B
    // braucht. Gezaehlt wird die Datei weiter einmal: die Bytes stehen in
    // jedem Eintrag, das Kontingent rechnet das Tor je Pruefsumme.
    for (const g of geteiltListe) {
      let e = vorrat[g.url]
      if (!e && schonGehalten.has(g)) e = vorrat[g.url] = { bytes: Number(g.bytes) || 0, karten: [] }
      if (!e) continue
      e.karten = [...new Set([...(e.karten || []), meineId])]
    }
    if (!(await schreibGeteilt(vorrat))) {
      // DER VORRAT STEHT NICHT IN DER WELT, ALSO IST NICHTS ZUGESAGT (MO-194).
      //
      // Ohne Eintrag im Vorrat nimmt `verwaisteLoesen` frisch geholten
      // geteilten Dateien beim naechsten Weltstart den Dauerstempel, und schon
      // gehaltene tragen den Vermerk dieser Karte nicht: das Loesen einer
      // anderen Karte gaebe sie frei. Gemeldet wuerde nichts. Also zuruecknehmen
      // wie bei einem nicht speicherbaren Verzeichnis. Der Karteneintrag wird
      // gar nicht erst geschrieben.
      return await zusageZuruecknehmen({ vorratGespeichert: false })
    }
    // Was jetzt nachweislich liegt, merkt sich dieser Browser (stre-T-1081).
    // Erst nach dem gespeicherten Vorrat: eine zurueckgenommene Zusage haelt
    // nichts, das sich der Browser merken duerfte (MO-194).
    await merkeGehalten([...nunGehalten, ...schonGehalten].map(g => g.url))
  }

  const alle = lies()
  alle[meineId] = {
    release, variant, karte,
    name: String(name || karte),
    urls: liste,
    // Die Groesse aus dem Manifest hat Vorrang vor der gemessenen: sie ist
    // dieselbe Zahl, gegen die vorher geprueft wurde, und `content-length`
    // fehlt bei manchen Antworten ganz.
    //
    // NUR DIE EIGENEN BYTES. Die geteilten stehen im Gemeinschaftsvorrat und
    // werden von `vorratsstand` dort gezaehlt; sie hier mitzuschreiben hiesse,
    // sie doppelt zu zaehlen.
    bytes: (Number(bytes) || 0) || Number(ergebnis.bytes) || 0,
    // Gekauft oder gemietet, so wie das Tor es sieht. Es weiss es als
    // einziges, denn nur dort liegt der Berechtigungssatz mit seinem
    // `kind`. Ohne diese Zeile faellt die Auskunft auf den Boden und der
    // Verfall trifft auch, wer das Release besitzt.
    permanent: zusage.inhalt?.permanent === true,
    seit: Date.now(),
  }
  if (!(await schreib(alle))) {
    // DAS VERZEICHNIS STEHT NICHT IN DER WELT, ALSO IST NICHTS ZUGESAGT.
    //
    // Ohne den Eintrag kennt die naechste Sitzung die Karte nicht mehr: sie
    // zeigt sie nicht als gehalten, gibt sie nie frei, und das Tor zaehlt
    // Bytes, zu denen es keine Karte gibt. Also alles zuruecknehmen wie beim
    // unvollstaendigen Holen: die Besitzvermerke dieser Karte im
    // Gemeinschaftsvorrat, ihre Dateien, und die Zusage beim Tor (MO-163).
    //
    // GRENZE: Ist der Gemeinschaftsvorrat nicht speicherbar, bleiben frisch
    // geholte geteilte Dateien ohne Eintrag gehalten (MO-194, oder hier, wenn
    // das zweite Schreiben in `geteiltAustragen` scheitert). Ohne Zusage beim
    // Tor nimmt `verwaisteLoesen` ihnen beim naechsten Weltstart den
    // Dauerstempel (Kalt-Review 55b427a0). Direkt freigeben hiesse, Dateien zu
    // loesen, die eine andere Karte unter demselben Schluessel braucht.
    // Scheitert nur das Kartenverzeichnis, traegt `geteiltAustragen` sie aus
    // und gibt sie frei.
    //
    // Ohne geteilte Dateien hat diese Zusage den Vorrat nie geschrieben, also
    // kann dort auch kein Vermerk von ihr stehen bleiben.
    return await zusageZuruecknehmen({ vorratGespeichert: geteiltListe.length > 0 })
  }
  return { ok: true, ergebnis, geteiltGeholt, geteiltFehlt }
}

/**
 * Diese Karte aus dem Gemeinschaftsvorrat austragen.
 *
 * Eine geteilte Datei geht erst, wenn KEINE Karte sie mehr braucht. Wer sie
 * mit der ersten Karte freigaebe, risse den anderen ihre Symbole weg, und der
 * Kunde saehe seine uebrigen Offline-Karten wieder abgelehnt, ohne dass er
 * etwas an ihnen getan haette.
 *
 * ERST SPEICHERN, DANN FREIGEBEN (MO-164). Scheitert das Speichern, bleibt
 * alles, wie es war: der Vorrat fuehrt die Datei weiter, und sie bleibt
 * gehalten. Andersherum stuende ein Eintrag fuer eine Datei, die nicht mehr
 * gehalten ist, und die Karte saehe beim naechsten Weltstart beschaedigt aus.
 * Scheitert erst das Freigeben, liegt eine Datei ohne Eintrag; die raeumt
 * `verwaisteLoesen` beim Weltstart.
 *
 * @returns {{freigegeben: number, bytes: number, gespeichert: boolean}}
 */
async function geteiltAustragen(kartenIds) {
  const weg = new Set(kartenIds)
  const vorrat = liesGeteilt()
  const frei = []
  let bytes = 0
  for (const [url, e] of Object.entries(vorrat)) {
    if (!e || typeof e !== "object") { delete vorrat[url]; continue }
    const rest = (e.karten || []).filter(id => !weg.has(id))
    if (rest.length) { e.karten = rest; continue }
    frei.push([url, e.sha])
    bytes += Number(e.bytes) || 0
    delete vorrat[url]
  }
  // NICHT FREIGEBEN, WAS EIN VERBLEIBENDER EINTRAG UNTER DEMSELBEN SCHLUESSEL
  // BRAUCHT (Kalt-Review stre-T-175). Bei Schalter AN liegen zwei Karten mit
  // denselben Bytes unter EINEM geteilten Schluessel; das Loesen der einen
  // gaebe sonst die Datei der anderen frei. Bei AUS hat jeder Eintrag seinen
  // eigenen Kartenschluessel, und es bleibt, wie es war.
  //
  // Der Schluessel kommt aus der Pruefsumme, nicht aus `vorratsSchluessel`
  // (Kalt-Review stre-T-056, B2): ist nur das Manifest der einen Karte geladen,
  // sahen die beiden Eintraege sonst verschieden aus. Ohne Manifest ist es die
  // gespeicherte, damit auch die letzte Karte ihre geteilte Datei freigibt.
  //
  // WELCHE PRUEFSUMME, WENN EIN UPDATE SIE GEAENDERT HAT (stre-T-1119):
  //   - `bleibt` nimmt die der Sitzung zuerst. So speichert `schreibGeteilt`
  //     den Vorrat gleich unten, und unter ihr liest ein Eintrag mit geladenem
  //     Manifest (`vorratsSchluessel`). Mit der gespeicherten gaebe das Loesen
  //     der einen Karte die Datei frei, aus der die andere mit neuer Summe liest.
  //   - `loesen` nimmt beide. Die Bytes einer ausgetragenen Karte liegen unter
  //     der Summe beim Holen, und das ist die gespeicherte; die Sitzung kann eine
  //     neuere kennen. Ein Schluessel ohne Ablage ist in `offlineFreigeben` ein
  //     Nullschritt, einer, den ein verbleibender Eintrag fuehrt, faellt durch
  //     `bleibt` heraus.
  const bleibt = new Set(Object.entries(vorrat).map(([u, e]) => geteilterEintragsSchluessel(u, sitzungsSumme(u) || e?.sha)))
  const loesen = [...new Set(frei.flatMap(([u, sha]) => [geteilterEintragsSchluessel(u, sha), geteilterEintragsSchluessel(u, sitzungsSumme(u) || sha)]))]
    .filter(s => !bleibt.has(s))
  if (!(await schreibGeteilt(vorrat))) return { freigegeben: 0, bytes: 0, gespeichert: false }
  if (loesen.length) {
    try { await offlineFreigeben(loesen) }
    catch (err) { console.warn("Beneos Stream | geteilte Dateien nicht freigegeben", err) }
  }
  // Ausgetragen heisst in dieser Welt nicht mehr gehalten (Kalt-Review
  // stre-T-1081, B2). Sonst vermerkte dieser Browser einen Eintrag, den spaeter
  // ein anderer Browser neu anlegt, beim naechsten Start als fehlend. Erst nach
  // dem gelungenen Speichern oben: scheitert es, bleibt der Eintrag und mit ihm
  // der Vermerk.
  await schreibGesehen([], frei.map(([url]) => gesehenKennung(url)))
  return { freigegeben: frei.length, bytes, gespeichert: true }
}

/**
 * Eine Zusage zuruecknehmen. Die Bytes bleiben zunaechst liegen.
 *
 * Das Tor wird gefragt, sein Ergebnis aber nicht abgewartet in dem Sinn, dass
 * ein Fehlschlag die Ruecknahme verhinderte. Der Kunde hat die Karte im Modul
 * freigegeben; ihm das zu verweigern, weil das Tor gerade nicht antwortet,
 * hiesse, sein Kontingent zu sperren statt es zu fuehren. Beim naechsten
 * Weltstart laeuft der Abgleich ohnehin.
 *
 * Das Verzeichnis dagegen MUSS gespeichert sein, bevor etwas freigegeben
 * wird (MO-164). Sonst hielte die Welt eine Karte, deren Dateien nicht mehr
 * gehalten sind, und der naechste Weltstart meldete einen Schaden, den
 * niemand verursacht hat. Scheitert das Speichern, bleibt die Karte gehalten
 * und beim Tor zugesagt; beides stimmt dann ueberein.
 */
export async function karteLoesen(release, variant, karte) {
  const alle = lies()
  const id = karteId(release, variant, karte)
  const eintrag = alle[id]
  if (!eintrag) return { ok: false, grund: "nicht-zugesagt" }
  delete alle[id]
  if (!(await schreib(alle))) return { ok: false, grund: "nicht-gespeichert" }
  await offlineFreigeben(eintrag.urls || [])
  const geteilt = await geteiltAustragen([id])
  const beimTor = await torFragen(kartenWeg(release, variant, karte) + "/release", "POST")
  return { ok: true, beimTor: beimTor.ok, geteilt }
}

/**
 * Jede Zusage eines Release zuruecknehmen.
 *
 * DER DEINSTALLIERER MUSS DAS RUFEN, SONST ENTSTEHT EIN LECK, DAS DER KUNDE
 * NICHT SEHEN UND NICHT BEHEBEN KANN.
 *
 * `forget()` loescht den Installationsvermerk. Ohne ihn kennt
 * `releaseOfflineStand()` das Release nicht mehr, es verschwindet aus dem
 * Offline-Reiter, und seine Karten sind ueber die Oberflaeche nicht mehr
 * anzuklicken. Beim Tor bleiben sie trotzdem gebucht. Bei 7 GB Kontingent und
 * Karten zu rund 70 MB kostet jedes Entfernen-und-neu-Installieren also
 * dauerhaft Platz ohne sichtbare Ursache.
 *
 * ANDERS ALS BEIM VERFALL BLEIBEN GEKAUFTE KARTEN NICHT VERSCHONT. Der Verfall
 * nimmt einem Kunden etwas weg, deshalb schuetzt `permanent` dort. Hier hat er
 * selbst auf Entfernen geklickt und will die Dateien los sein; ihm ausgerechnet
 * das Gekaufte dazulassen, waere die falsche Freundlichkeit.
 *
 * Ohne Netz wird trotzdem lokal geloest, aus demselben Grund wie bei
 * `karteLoesen`: ein stummes Tor darf das Kontingent des Kunden nicht sperren.
 * Der Abgleich laeuft beim naechsten Weltstart.
 *
 * @param {string} release   Verzeichnisname des Release
 * @param {string} variant   Variante, Gross- und Kleinschreibung egal
 */
export async function releaseLoesen(release, variant) {
  const alle = lies()
  const treffer = releaseTreffer(alle, release, variant)

  if (!treffer.length) return { ok: true, geloest: 0, bytes: 0, beimTor: 0 }

  for (const [id] of treffer) delete alle[id]
  // Ein Schreibvorgang fuer alle: das Verzeichnis liegt in einer
  // Welteinstellung, und je Karte zu schreiben hiesse, bei einem Release mit
  // zwoelf Karten zwoelf Mal dieselbe Einstellung zu setzen.
  //
  // Und er steht VOR dem Freigeben, wie bei `karteLoesen` (MO-164). Scheitert
  // er, bleibt jede Karte gehalten und zugesagt; der naechste Weltstart holt
  // das Loesen ueber `zusagenOhneSzene` nach, sobald die Welt das Release
  // nicht mehr kennt und eine Szene geladen ist.
  if (!(await schreib(alle))) return { ok: false, grund: "nicht-gespeichert", geloest: 0, bytes: 0, beimTor: 0 }
  let bytes = 0
  for (const [id, e] of treffer) {
    try { await offlineFreigeben(e.urls || []) }
    catch (err) { console.warn("Beneos Stream | Bytes einer Karte nicht freigegeben", id, err) }
    bytes += Number(e.bytes) || 0
  }
  const geteilt = await geteiltAustragen(treffer.map(([id]) => id))

  let beimTor = 0
  for (const [, e] of treffer) {
    // `e.release`, nicht `rel`: gebucht wurde unter der Schreibweise des
    // Vermerks. Wer hier die des Katalogs schickte, loeste beim Tor eine
    // Karte, die es dort nicht gibt, und liesse die echte stehen.
    const antwort = await torFragen(kartenWeg(e.release, e.variant, e.karte) + "/release", "POST")
    if (antwort.ok) beimTor++
  }
  return { ok: true, geloest: treffer.length, bytes, beimTor, geteilt }
}

/**
 * Haelt diese Welt Karten des Release offline? Der Deinstallierer fragt das,
 * bevor er etwas entfernt (MO-209): ohne Schreibrecht liesse sich das Loesen
 * nicht speichern, also sagt er es vorher statt danach. Dieselbe Zuordnung
 * wie `releaseLoesen`, damit beide dieselben Karten meinen.
 */
export function releaseHatZusagen(release, variant) {
  return releaseTreffer(lies(), release, variant).length > 0
}

/** Die Eintraege eines Release im Verzeichnis, als `[id, eintrag]`. */
function releaseTreffer(alle, release, variant) {
  const rel = String(release || "")
  const v = String(variant || "").toLowerCase()
  const passt = (e) => e && typeof e === "object"
    && String(e.variant || "").toLowerCase() === v
  const genau = Object.entries(alle).filter(([, e]) => passt(e) && String(e.release || "") === rel)
  if (genau.length) return genau

  // Der Deinstallierer kommt mit der Schreibweise des Katalogs, das
  // Verzeichnis kann die des Vermerks tragen. Ohne diesen Rueckfall blieben
  // genau die alten Eintraege gebucht, deren Release entfernt wird, und das
  // ist das Leck, das `releaseLoesen` schliessen soll. Siehe `releaseKern`.
  const kern = releaseKern(rel)
  if (!kern) return []
  return Object.entries(alle).filter(([, e]) => passt(e) && releaseKern(String(e.release || "")) === kern)
}

// ---- Von der Szene zur Karte ------------------------------------------

/**
 * Die Manifeste dieser Sitzung, damit ein Rechtsklick nicht jedes Mal das Tor
 * fragt. Ein Manifest ist wenige hundert Kilobyte, die Karte einer Szene
 * aendert sich nie.
 *
 * BEIDE FRISTEN SIND GEMESSEN, NICHT GERATEN.
 *
 * Der Vorrat hielt bis zum 29.08.2026 fuer die ganze Sitzung. Am selben Tag
 * wurden alle Manifeste des Bestands auf Schema 4 gehoben, und eine laufende
 * Welt fand danach fuer KEINE ihrer 187 Szenen eine Karte, obwohl die neuen
 * Manifeste am Tor lagen: sie hielt das alte, das noch keine kannte. Erst ein
 * Neuladen half. Zehn Minuten fangen genau diesen Fall, ohne den Rechtsklick
 * teuer zu machen.
 *
 * Ein Fehlschlag darf nicht so lange gelten. Ein Manifest, das einmal nicht
 * ankommt, weil das Tor kurz nicht antwortet, machte die Karte sonst fuer die
 * ganze Sitzung unbekannt, und der Kunde saehe seinen Rechtsklick-Eintrag
 * ohne Grund nicht mehr. Dreissig Sekunden lassen den naechsten Versuch zu,
 * ohne bei anhaltender Stoerung zu haemmern.
 */
const manifestCache = new Map()
const MANIFEST_FRIST_MS = 10 * 60 * 1000
const MANIFEST_FEHLER_MS = 30 * 1000

async function manifestVon(release, variant) {
  const id = `${release}|${variant}`
  const jetzt = Date.now()
  const gemerkt = manifestCache.get(id)
  if (gemerkt && jetzt < gemerkt.bis) return gemerkt.wert
  try {
    const m = await loadStreamManifest(release, variant)
    manifestCache.set(id, { wert: m, bis: jetzt + MANIFEST_FRIST_MS })
    return m
  } catch (_) {
    manifestCache.set(id, { wert: null, bis: jetzt + MANIFEST_FEHLER_MS })
    return null
  }
}

// `zerlegeAdresse` lag bis zum 03.09.2026 hier als eigene Fassung. Sie steht
// jetzt in stream-settings.mjs neben `assetUrl`, dessen Umkehrung sie ist, und
// wird von dort auch vom Vorratsspeicher gelesen.

/**
 * Welche Karte gehoert zu dieser Szene?
 *
 * NICHT ueber die Szenen-Kennung aus dem Paket. Die steht zwar im Manifest,
 * aber ob sie den Import in eine Welt unveraendert uebersteht, haengt am
 * Packer und ist damit eine Annahme. Die Dateipfade dagegen stehen in den
 * Toradressen der Szene selbst und sind genau das, was ausgeliefert wurde.
 *
 * Gibt `null` zurueck, wenn die Szene nichts Gestreamtes traegt, wenn das
 * Manifest nicht erreichbar ist, oder wenn es noch kein `places` fuehrt. Der
 * dritte Fall ist waehrend der Umstellung der Normalfall: die ausgelieferten
 * Manifeste tragen das Feld erst nach ihrer Neuerzeugung.
 */
export async function karteZuSzene(scene) {
  // Nur die erste Ebene, wie vor MO-163: Platz, Release und geteilte Dateien
  // einer Karte kommen aus der Liste von heute (Plan-Review B8).
  const adressen = streamAdressenVon(scene, { ersteStufe: true })
  if (!adressen.length) return null
  const erste = zerlegeAdresse(adressen[0])
  if (!erste) return null

  // ERST DER INSTALLATIONSVERMERK, DANN DAS TOR.
  //
  // Der Vermerk fuehrt seit dem 30.08.2026 die Karten mit, die eine
  // Installation angelegt hat. Er liegt in der Welt und braucht keine
  // Verbindung, und genau das ist der Punkt: ohne ihn scheitert jeder
  // Rechtsklick ohne Netz, also gerade dann, wenn ein Spielleiter vorbereitet.
  //
  // Was er NICHT fuehrt, sind die Dateipfade; die machten drei Viertel seiner
  // Groesse aus. Sie werden hier aus dem Manifest nachgeholt, und wenn das
  // nicht geht, gibt es die Karte trotzdem, nur ohne `urls`. Der Aufrufer
  // erkennt das an der leeren Liste: Anzeigen geht, Holen nicht. Ein Holen
  // ohne Verbindung waere ohnehin aussichtslos.
  const ausVermerk = BeneosInstallState.findKarteByScene(String(scene?.id || ""))

  const m = await manifestVon(erste.release, erste.variant)
  if (!m?.places?.length) {
    if (!ausVermerk) return null
    return {
      release: ausVermerk.release || erste.release,
      variant: ausVermerk.variant || erste.variant,
      karte:   ausVermerk.karte,
      name:    ausVermerk.name,
      kind:    "",
      urls:    [],
      bytes:   ausVermerk.bytes,
      ausVermerk: true,
    }
  }

  // Die Pfade dieser Szene, damit der Vergleich nicht ueber ganze Adressen
  // laeuft: der Schluessel darin kann sich drehen, der Pfad nicht.
  //
  // OHNE die geteilten Dateien. Sie gehoeren zu keinem Ort, und wuerde je ein
  // Ort eine von ihnen fuehren, faende JEDE Szene mit demselben Symbol diesen
  // einen Ort. Gemessen am 2026-09-01 fuehrt kein Ort eine map_assets-Datei,
  // 0 von 28 Orten ueber 94 Dateien; die Zeile schuetzt also nicht gegen den
  // heutigen Bestand, sondern gegen ein spaeteres Manifest.
  const pfade = new Set(adressen.filter(a => !istGeteilteDatei(a))
    .map(a => zerlegeAdresse(a)?.pfad).filter(Boolean))

  // DIE KARTE OHNE VIDEO KENNT NUR EINEN PFAD, UND DER LIEGT IN map_assets.
  //
  // Seit dem 2026-09-10 baut `sm_plaetze` auch fuer eine Gruppe ohne Video
  // einen Platz, aus ihrem Hintergrundbild. Bei 51 der 53 solchen Karten im
  // Bestand liegt genau dieses Bild unter `map_assets/`: Weltkarten,
  // Spielleiter-Uebersichten, und einzelne Karten, die aus fachlichen Gruenden
  // ein Standbild statt eines Videos tragen.
  //
  // Fuer sie waere `pfade` leer, kein Platz wuerde greifen, und der Rechtsklick
  // boete nichts an. Sie vergleichen deshalb ueber ALLE Pfade.
  //
  // Die Gefahr, gegen die der Filter oben schuetzt, tritt hier nicht ein. Sie
  // besteht darin, dass ein Symbol, das viele Szenen ziehen, jede davon auf
  // denselben Platz zeigen laesst. `sm_plaetze` nimmt in einen Bildplatz aber
  // nur auf, was GENAU EINE Gruppe des Releases nennt; ein geteiltes Symbol
  // faellt dort schon heraus. Gemessen am 2026-09-10: kein Kartenbild der 53
  // Gruppen wird von zwei Karten benutzt.
  const alleP = new Set(adressen.map(a => zerlegeAdresse(a)?.pfad).filter(Boolean))

  // Die Groessen stehen je Datei in `entries`. Sie hier mitzugeben ist die
  // Bedingung dafuer, dass das Kontingent VOR dem Holen geprueft werden kann:
  // wer erst holt und dann rechnet, hat die Bytes bereits auf der Platte.
  const groesse = new Map()
  for (const e of m.entries || []) groesse.set(e.key, Number(e.bytes) || 0)

  for (const platz of m.places) {
    const dateien = platz.files || []
    const nurBild = !dateien.some(f => VIDEO_EXT.test(f))
    if (!dateien.some(f => (nurBild ? alleP : pfade).has(f))) continue
    const kartenAdressen = dateien.map(f => assetUrl(erste.release, erste.variant, f))

    // DIE GETEILTEN DATEIEN ALLER SZENEN DIESER KARTE, NICHT NUR DIESER EINEN.
    //
    // Eine Karte ist Battlemap und Szenerie zusammen, und das gilt fuer ihre
    // Symbole genauso wie fuer ihre Videos. Die Battlemap-Szene zieht
    // `foundry_bm_ui`, die Szenerie-Szene `foundry_sc_ui`; wer nur die
    // angeklickte Szene einsammelt, haelt die halbe Karte.
    //
    // `szenenVorschau` loeste das fuer den Ordnerweg schon lange ("sonst
    // fehlte der zweiten Szene offline ihr Kompass"). Der Rechtsklick auf EINE
    // Szene ging daran vorbei.
    //
    // GEMESSEN am 03.09.2026, Pruefstand V14, Karte `2f_north` aus
    // beneos_bm_0018: die Szene "BM: 2F North" fuehrt 11 geteilte Dateien, die
    // Szene "SC: 2F North" acht, davon fuenf gemeinsam. Vereinigt sind es 14.
    // Zugesagt wurden 11, und `pruefeVorrat` meldete die Karte danach zu Recht
    // als unvollstaendig, drei Symbole fehlten.
    const geteilteKennungen = new Set()
    const idx = geteilterIndex()
    for (const u of kartenAdressen) {
      const treffer = idx.get(kennungVon(u) || u)
      if (treffer) for (const g of treffer.geteilt) geteilteKennungen.add(g)
    }
    // Die eigene Szene noch dazu. Der Index kennt sie normalerweise, aber er
    // kann veraltet sein, und die angeklickte Szene liegt hier vor.
    for (const u of adressen.filter(istGeteilteDatei)) geteilteKennungen.add(kennungVon(u) || u)

    return {
      release: erste.release,
      variant: erste.variant,
      karte: platz.id,
      name: platz.name || platz.id,
      kind: platz.kind || "",
      // Die vollen Adressen ALLER Dateien der Karte, nicht nur der dieser
      // Szene: eine Karte ist Battlemap und Szenerie zusammen, und wer nur die
      // eine haelt, hat beim Umschalten auf die andere doch wieder ein Loch.
      urls: kartenAdressen,
      bytes: dateien.reduce((s, f) => s + (groesse.get(f) || 0), 0),
      // DIE GETEILTEN DATEIEN DIESER SZENE, GETRENNT GEFUEHRT.
      //
      // Sie gehoeren zu keinem Ort im Manifest, werden aber gebraucht, damit
      // die Szene ohne Leitung vollstaendig zeichnet. Getrennt, weil sie
      // mehreren Karten gehoeren und deshalb nur einmal zaehlen duerfen.
      geteilt: [...geteilteKennungen]
        .map(k => adresseVon(k) || k)
        .map(u => ({ url: u, bytes: groesse.get(zerlegeAdresse(u)?.pfad) || 0 })),
    }
  }
  return null
}

/**
 * Der Zustand einer Szene fuer die Oberflaeche, in einem Aufruf.
 *
 * `passt` sagt, ob diese Karte ins verbleibende Kontingent geht. Es steht hier
 * und nicht erst im Klick, damit das Kontextmenue den Eintrag gleich als
 * untaetig zeigen kann, statt den Spielleiter klicken zu lassen und ihm dann
 * abzusagen.
 */
export async function szenenzustand(scene) {
  const karte = await karteZuSzene(scene)
  if (!karte) return { bekannt: false }
  const zugesagt = istZugesagt(karte.release, karte.variant, karte.karte)
  // stre-T-878: vorher messen, damit Kontextmenue und Meldung dieselbe Grenze
  // nennen wie die Leiste.
  const frei = Math.max(0, (await kontingentMessen()) - vorratsstand().bytes)
  // Dieselbe Rechnung wie in `szenenVorschau`: was diese Karte wirklich kostet,
  // sind ihre eigenen Bytes plus die geteilten Dateien, die noch nicht liegen.
  const schonGeteilt = liesGeteilt()
  // Ein Eintrag mit Fehlvermerk liegt nicht und kostet beim Zusagen wieder
  // (`braucht` in `karteZusagen`); `frei` oben rechnet ihn ueber
  // `vorratsstand` schon heraus (stre-T-1081, Nebenbefund). Je Pruefsumme
  // einmal wie die Zusage (`geteiltKostet`, stre-T-1121).
  const geteiltBytes = geteiltKostet(karte.geteilt || [], schonGeteilt)
    .reduce((s, g) => s + (Number(g.bytes) || 0), 0)
  const kostet = (Number(karte.bytes) || 0) + geteiltBytes
  // Die Kreaturen, die mit dieser Karte offline gingen (stre-T-844). Dieselbe
  // Quelle wie in `karteZusagen`, damit Vorschau und Holen dieselben meinen;
  // ohne Kartenadressen (Vermerk ohne Manifest) nur die der Szene. Als Liste
  // und nicht als Bytes: der Zustand liegt im Cache, die Kosten rechnet
  // `szenenVorschau` frisch gegen den Vorrat. Nicht in `kostet`, Kreaturen
  // zaehlen nicht aufs Kontingent.
  const kreaturen = karte.urls?.length ? kreaturenDerKarte(karte.urls) : kreaturAdressenVon(scene)
  return {
    bekannt: true, karte, zugesagt,
    kostet, geteiltBytes, kreaturen,
    passt: zugesagt || kostet <= frei,
    frei,
  }
}

/**
 * Alle Szenen eines Ordners, samt Unterordnern.
 *
 * Rekursiv, weil ein Spielleiter seine Kampagne gliedert und "alles hier
 * drunter" das ist, was er beim Rechtsklick auf einen Ordner meint. Foundrys
 * `getSubfolders(true)` liefert die Unterordner in beliebiger Tiefe.
 */
export function szenenImOrdner(folder) {
  if (!folder) return []
  const raus = []
  const gesehen = new Set()
  const sammle = f => {
    for (const s of (f?.contents ?? [])) {
      const id = String(s?.id || "")
      if (!id || gesehen.has(id)) continue
      gesehen.add(id)
      raus.push(s)
    }
  }
  sammle(folder)
  for (const unter of (folder.getSubfolders?.(true) ?? [])) sammle(unter)
  return raus
}

/**
 * Was ein Ordner offline kosten wuerde, und was davon schon liegt.
 *
 * DIE VORSCHAU IST NICHT SCHMUCK, SONDERN DIE BEDINGUNG.
 *
 * Ein Release wiegt zwischen 0,4 und 2,0 GB, das Kontingent beginnt bei 3.
 * Ein Fehlgriff raeumt damit das halbe Kontingent, und die Ruecknahme kostet
 * den Kunden zwar nichts, aber der erneute Griff kostet ihn die Bytes noch
 * einmal. Wer auf einen Ordner klickt, muss vorher sehen, worauf er klickt.
 *
 * Gezaehlt wird je KARTE, nicht je Szene: Battlemap und Szenerie sind zwei
 * Szenen und eine Karte, und ein Ordner mit zwoelf Szenen kostet oft nur sechs
 * Karten. Die Entdopplung laeuft ueber die Kartenkennung.
 *
 * `bytes` ist die Summe der noch NICHT zugesagten Karten. Was schon liegt,
 * kostet nichts mehr, und es als Kosten auszuweisen liesse den Ordner teurer
 * aussehen, als er ist.
 */
export async function ordnerVorschau(folder) {
  return szenenVorschau(szenenImOrdner(folder))
}

/**
 * Dieselbe Vorschau, aber ueber eine beliebige Szenenliste.
 *
 * Der Ordner war der erste Aufrufer, das Release im Cloud-Fenster ist der
 * zweite. Beide fragen dasselbe: was kostet diese Menge Szenen, und was davon
 * liegt schon. `ordnerVorschau` bleibt als Name stehen, weil die Oberflaeche
 * ihn kennt; er reicht jetzt nur durch.
 */
export async function szenenVorschau(szenen) {
  const karten = new Map()
  let ohneKarte = 0

  for (const scene of szenen) {
    const zustand = zustandAusCache(String(scene?.id || "")) || await szenenzustand(scene)
    if (!zustand?.bekannt) { ohneKarte++; continue }
    const k = zustand.karte
    const id = `${k.release}|${k.variant}|${k.karte}`
    if (karten.has(id)) {
      // Dieselbe Karte, zweite Szene. Ihre Kartendateien sind dieselben, ihre
      // GETEILTEN koennen sich unterscheiden: Battlemap und Szenerie eines
      // Ortes ziehen nicht zwangslaeufig dieselben Symbole. Vereinigen statt
      // ueberspringen, sonst fehlte der zweiten Szene offline ihr Kompass.
      const da = karten.get(id)
      const bekannt = new Set((da.geteilt || []).map(g => g.url))
      for (const g of k.geteilt || []) if (!bekannt.has(g.url)) (da.geteilt ||= []).push(g)
      for (const u of zustand.kreaturen || []) da.kreaturen.add(u)
      continue
    }
    karten.set(id, { ...k, geteilt: [...(k.geteilt || [])], zugesagt: zustand.zugesagt,
      kreaturen: new Set(zustand.kreaturen || []) })
  }

  const liste = [...karten.values()]
  const offen = liste.filter(k => !k.zugesagt)

  // DIE GETEILTEN DATEIEN GEHOEREN IN DIE VORSCHAU, SONST LUEGT SIE.
  //
  // Gemessen am 31.08.2026 auf 14.360: die Vorschau nannte 6.037.384 Bytes,
  // der Vorrat wuchs danach um 6.282.734. Die Differenz von 245.350 waren die
  // geteilten Dateien, die erst beim Holen dazukamen. Bei der ersten Karte
  // einer frischen Welt ist die Abweichung der ganze Symbolsatz.
  //
  // Das ist nicht nur eine schiefe Anzeige: `passt` entscheidet, ob der
  // Rechtsklick ueberhaupt angeboten wird. Eine zu kleine Zahl sagt dicht vor
  // der Grenze "geht noch" und laesst die Zusage danach am Kontingent
  // scheitern.
  //
  // Gezaehlt wird nur, was noch NICHT liegt, und jede Datei nur einmal, auch
  // wenn mehrere Karten des Ordners sie brauchen, je Pruefsumme wie die Zusage
  // (`geteiltKostet`, stre-T-1121). Ein Fehlvermerk zaehlt als nicht liegend,
  // wie in `szenenzustand` (stre-T-1081).
  const schonGeteilt = liesGeteilt()
  const geteiltNeu = geteiltKostet(offen.flatMap(k => k.geteilt || []), schonGeteilt)
  const geteiltBytes = geteiltNeu.reduce((s, g) => s + (Number(g.bytes) || 0), 0)

  const bytes = offen.reduce((s, k) => s + (Number(k.bytes) || 0), 0) + geteiltBytes

  // DIE KREATUREN STEHEN DANEBEN, NICHT IN `bytes` (stre-T-844).
  //
  // Betreiberentscheid 04.12.2026: Kreaturen zaehlen offline nicht aufs
  // Kontingent, das Tor bucht sie ohnehin nicht. `bytes` und `passt` bleiben
  // deshalb die Kontingentrechnung. Was zusaetzlich auf der Platte landet, steht
  // in `kreaturBytes`, frisch gegen den Vorrat gerechnet: eine Kreatur, die eine
  // andere Karte schon haelt, kostet nichts mehr.
  const kreaturen = new Set()
  for (const k of offen) for (const u of k.kreaturen || []) kreaturen.add(u)
  const kreaturStand = kreaturKosten([...kreaturen])

  // stre-T-878: vorher messen, damit Kontextmenue und Meldung dieselbe Grenze
  // nennen wie die Leiste.
  const frei = Math.max(0, (await kontingentMessen()) - vorratsstand().bytes)
  return {
    kreaturBytes: kreaturStand.bytes,
    kreaturDateien: kreaturStand.dateien,
    szenen: szenen.length,
    ohneKarte,
    // Die Kreaturen je Karte als Liste, wie im Szenenzustand; die Menge war
    // nur das Werkzeug der Vereinigung.
    karten: liste.map(k => ({ ...k, kreaturen: [...k.kreaturen] })),
    schonDa: liste.length - offen.length,
    offen: offen.length,
    bytes,
    // Getrennt ausgewiesen, damit eine Oberflaeche sagen kann, warum die Summe
    // groesser ist als die Summe der Karten.
    geteiltBytes,
    geteiltDateien: geteiltNeu.length,
    frei,
    passt: bytes <= frei,
  }
}

/**
 * Der Offline-Stand aller installierten Releases, fuer den Reiter im
 * Cloud-Fenster.
 *
 * WARUM DER INSTALLATIONSVERMERK UND NICHT DIE SZENENLISTE
 *
 * Die Szenen einer Welt sagen nicht, zu welchem Release sie gehoeren, ohne
 * dass jemand ihre Dateipfade gegen ein Manifest haelt. Der Vermerk weiss es
 * seit `9c86c93` selbst, mit Karten und Groessen, und er braucht dafuer keine
 * Verbindung. Genau das ist hier der Punkt: der Reiter soll auch ohne Netz
 * etwas zeigen.
 *
 * Ein Vermerk aus der Zeit vor jenem Feld traegt keine Karten. Sein Release
 * erscheint dann mit `unbekannt: true` statt mit einer erfundenen Null, denn
 * "wir wissen es nicht" und "nichts liegt offline" sind verschiedene Aussagen
 * und fuehren die Oberflaeche zu verschiedenen Farben.
 */
export function releaseOfflineStand() {
  const alle = BeneosInstallState.getAll()
  const raus = []

  for (const [, e] of Object.entries(alle)) {
    if (!e || typeof e !== "object" || !e.releaseDir) continue
    const variant = String(e.variant || "").toLowerCase()

    if (!Array.isArray(e.karten) || !e.karten.length) {
      raus.push({
        release: String(e.releaseDir), variant,
        unbekannt: true, gesamt: 0, offline: 0, bytes: 0, stand: "unbekannt",
      })
      continue
    }

    let offline = 0
    let bytes = 0
    for (const k of e.karten) {
      if (!istZugesagt(e.releaseDir, variant, k.id)) continue
      offline++
      bytes += Number(k.bytes) || 0
    }
    raus.push({
      release: String(e.releaseDir), variant,
      unbekannt: false,
      gesamt: e.karten.length,
      offline,
      bytes,
      // Drei Zustaende, nicht zwei: "teilweise" ist der haeufigste Fall, sobald
      // jemand einzelne Karten fuer einen Abend mitnimmt, und ihn mit "nichts"
      // zusammenzuwerfen naehme dem Reiter seinen Zweck.
      stand: offline === 0 ? "keine"
           : offline >= e.karten.length ? "voll"
           : "teil",
    })
  }
  return raus
}

/**
 * Wie der Betriebszustand oben im Cloud-Fenster heisst und aussieht.
 *
 * DAS WORT IST DER ZWECK, NICHT DER STATUS.
 *
 * Betreiberentscheidung vom 30.08.2026: der Kunde soll sehen, DASS gestreamt
 * wird, damit sich das Wort setzt. Deshalb steht "Streaming" da, solange
 * gestreamt wird, auch bei einer wackligen Verbindung. Nur wenn wirklich
 * nichts mehr fliesst, heisst es "Offline".
 *
 * Das Wort traegt drei von vier Zustaenden, die Farbe traegt die Wahrheit.
 * Beides zusammen widerspricht dem Verbindungspunkt am Beneos-Knopf nicht: er
 * liest dieselbe Quelle und benutzt genau diese vier Farben.
 *
 * Reine Rechnung: der Zustand kommt als Parameter herein, damit sie ohne
 * Foundry pruefbar bleibt.
 *
 * @param {"unbekannt"|"online"|"degraded"|"offline"} zustand
 */
export function betriebsanzeige(zustand) {
  const offline = zustand === "offline"
  return {
    zustand,
    offline,
    schluessel: offline ? "BENEOS.Stream.Mode.Offline" : "BENEOS.Stream.Mode.Streaming",
    ersatz:     offline ? "Offline Mode" : "Streaming Mode",
    tipp:       offline ? "BENEOS.Stream.Mode.OfflineTooltip" : "BENEOS.Stream.Mode.StreamingTooltip",
    // Token statt Hexwert. Gelesen als Text, daher fuer Unbekannt der
    // Nebentext und nicht die Sperrfarbe (COL-09).
    farbe: zustand === "online"   ? "var(--bc-success)"
         : zustand === "degraded" ? "var(--bc-text-muted)"
         : offline                ? "var(--bc-error)"
         :                          "var(--bc-text-muted)",
  }
}

/**
 * Der Offline-Vorrat als Anzeigewerte: Balkenlaenge und zwei Zahlen.
 *
 * Reine Rechnung ueber zwei hereingereichte Werte, damit sie ohne Foundry
 * pruefbar bleibt. Die Werte selbst holt der Aufrufer aus `vorratsstand()`
 * und `kontingent()`, denselben Quellen, aus denen auch das Vorratsfenster
 * und der Punkt-Tooltip lesen. Eine zweite Rechnung waere eine zweite
 * Wahrheit.
 *
 * `knapp` ab neun Zehnteln: von da an ist die Frage nicht mehr "wie viel habe
 * ich noch", sondern "was muss weg", und die Farbe soll das sagen, bevor der
 * Balken voll ist.
 */
export function vorratsanzeige(belegt, grenze) {
  const b = Math.max(0, Number(belegt) || 0)
  const g = Math.max(1, Number(grenze) || 1)
  const gbZahl = n => String(Math.round((n / 1073741824) * 10) / 10)
  const gb = n => n >= 1073741824
    ? `${(n / 1073741824).toFixed(1)} GB`
    : `${Math.round(n / 1048576)} MB`
  return {
    belegt: b,
    grenze: g,
    // Gedeckelt: ein Balken, der aus seinem Kasten laeuft, ist keine Anzeige.
    // Ueberschreiten kann der Vorrat, wenn das Kontingent nachtraeglich sinkt.
    prozent: Math.min(100, Math.round((b / g) * 100)),
    knapp: b / g >= 0.9,
    belegtText: gb(b),
    grenzeText: gb(g),
    // Kurzform fuer die Ergebnisleiste, nur Gigabyte (Betreibervorgabe
    // 2026-11-04): "0 / 7 GB", "1.4 / 7 GB". Eine Nachkommastelle, eine
    // glatte Zahl ohne ".0".
    kurzText: `${gbZahl(b)} / ${gbZahl(g)} GB`,
  }
}

/**
 * Der Satz, der an der Speicherleiste des Cloud-Fensters haengt.
 *
 * WARUM DIE FRIST IN EINEN TOOLTIP GEHOERT, Betreiberentscheid 29.10.2026.
 *
 * Der Balken beantwortet genau eine Frage, naemlich "wieviel habe ich noch".
 * Die zweite Zahl, die ein Spielleiter kennen muss, ist eine ganz andere: wie
 * lange seine offline gehaltenen Karten ohne Verbindung bleiben. Sie stand
 * bisher nur im Offline-Fenster hinter Foundrys Einstellungsseite, also an der
 * Stelle, an der ein unwissender Nutzer nie nachsieht. Ein zweiter Balken
 * daneben waere Rauschen; der Tooltip traegt sie, ohne die Leiste zu belasten.
 *
 * DIE FRIST FAELLT WEG, SOLANGE NICHTS OFFLINE LIEGT. Eine Frist auf null
 * Karten ist keine Auskunft, sondern eine Drohung ohne Gegenstand.
 *
 * Gebaut wird der Satz hier und nicht im Fenster, weil hier die Buchhaltung
 * liegt. Das Fenster soll zeichnen, nicht rechnen, und eine zweite Stelle, die
 * sich ihre Zahlen selbst zusammensucht, laeuft irgendwann auseinander.
 */
export function vorratsHinweis() {
  const stand = vorratsstand()
  const teile = [
    game.i18n.localize("BENEOS.Cloud.Bmap.QuotaTooltip"),
    game.i18n.format("BENEOS.Cloud.Bmap.QuotaTooltipMaps", { n: stand.karten }),
  ]

  if (stand.karten > 0) {
    const verfall = verfallsstand()
    if (verfall.nie) {
      teile.push(game.i18n.localize("BENEOS.Cloud.Bmap.QuotaTooltipNever"))
    } else if (verfall.abgelaufen) {
      teile.push(game.i18n.localize("BENEOS.Cloud.Bmap.QuotaTooltipExpired"))
    } else {
      teile.push(game.i18n.format("BENEOS.Cloud.Bmap.QuotaTooltipLeft", { days: verfall.tageOffen }))
    }
  }

  // Zuletzt, weil es die Handlung ist und nicht die Auskunft: die Leiste ist
  // seit dem 29.10.2026 ein Knopf. Ohne diesen Satz nennt der Tooltip nur
  // Zahlen, und niemand kommt darauf, dass dahinter eine Erklaerung liegt.
  teile.push(game.i18n.localize("BENEOS.Cloud.Bmap.QuotaTooltipMore"))

  return teile.filter(Boolean).join(" ")
}

/** Die Szenen eines Release, aus dem Installationsvermerk. */
export function szenenZuRelease(releaseDir, variant) {
  const alle = BeneosInstallState.getAll() || {}
  const key = variant ? `${releaseDir}_${variant}` : releaseDir
  let e = alle[key]

  // DIE SCHREIBWEISE DES KATALOGS IST NICHT DIE DES VERMERKS.
  //
  // Der Aufrufer kommt aus dem Cloud-Fenster und kennt nur die Katalogform
  // `beneos_bm_0011_cos_barovia_village`. Aeltere Vermerke stehen kurz als
  // `bm_0011`. Der genaue Nachschlag verfehlte dann, und der Freigabeknopf im
  // Offline-Reiter meldete am 31.08.2026 "keine Szenen in dieser Welt",
  // obwohl die Karte offline lag.
  //
  // Derselbe Rueckfall wie in `findByReleaseDir`: erst genau, dann ueber den
  // Release-Kern. Die Variante zaehlt dabei ohne Ruecksicht auf Gross- und
  // Kleinschreibung, denn auch dort weichen Katalog und Vermerk voneinander ab.
  if (!e) {
    const kern = releaseKern(releaseDir)
    const v = String(variant || "").toLowerCase()
    if (kern) {
      for (const eintrag of Object.values(alle)) {
        if (!eintrag || typeof eintrag !== "object" || !eintrag.releaseDir) continue
        if (releaseKern(eintrag.releaseDir) !== kern) continue
        if (v && String(eintrag.variant || "").toLowerCase() !== v) continue
        e = eintrag
        break
      }
    }
  }

  const ids = Array.isArray(e?.sceneIds) ? e.sceneIds : []
  return ids.map(id => game.scenes?.get(String(id))).filter(Boolean)
}

/**
 * Der vorgewaermte Zustand je Szene, damit die Oberflaeche synchron antworten
 * kann.
 *
 * Foundrys Kontextmenue fragt seine `condition` synchron, und das Zeichnen der
 * Szenenliste wartet auf niemanden. Die Karte einer Szene zu ermitteln braucht
 * dagegen das Manifest, also einen Abruf. Beides geht nur zusammen, wenn der
 * Zustand vorher dasteht.
 *
 * Dasselbe Verfahren benutzt das Modul seit laengerem fuer die Umschaltung
 * zwischen statischer und animierter Karte (`warmStaticSwitchCache`), und aus
 * demselben Grund.
 */
const zustandCache = new Map()
let warmlaufLaeuft = false
// Ein Aufruf waehrend eines Laufs (stre-T-858): der laufende Lauf haengt genau
// einen Durchgang an, statt den Aufruf zu verschlucken. Der Weltstart ruft
// nach dem Vorratsdialog noch einmal, und was `vorratHeilen` geholt hat, muss
// im Cache ankommen.
let warmNochmal = false
// Wahr nach dem ersten vollstaendigen Durchgang. Bis dahin heisst "nicht im
// Cache" nur "noch nicht gewaermt", danach "nichts Gestreamtes".
let warmFertig = false

// Freigabe zwischen den Szenen, wie im Heillauf (`stream-felderheilen.mjs`).
// Mit Manifest im Speicher loest `szenenzustand` nur als Microtask auf und
// gibt den Haupt-Thread nie frei; 436 Szenen liefen dann am Stueck, parallel
// zu den Schluessellaeufen des Weltstarts.
const WARM_FREIGABE_MS = 50
const warmWarte = (ms) => new Promise((weiter) => setTimeout(weiter, ms))

/** Synchron, fuer Kontextmenue und Listenmarkierung. Unbekannt heisst: noch nicht gewaermt. */
export function zustandAusCache(sceneId) {
  return zustandCache.get(String(sceneId)) || null
}

/** Ist der Cache einmal ueber alle Szenen gelaufen? */
export function warmlaufFertig() {
  return warmFertig
}

/**
 * Traegt der Ordner eine Streamszene, deren Zustand noch nicht gewaermt ist?
 *
 * Nur bis zum ersten vollstaendigen Durchgang (stre-T-858): solange zeigt der
 * Ordner "Keep all offline", und der Dialog rechnet selbst. Danach gilt allein
 * der Cache, sonst stuende der Punkt an jedem Ordner mit einer Szene, deren
 * Karte das Manifest nicht kennt.
 */
export function ordnerNochKalt(szenen) {
  if (warmFertig) return false
  return (szenen ?? []).some(s => !zustandCache.has(String(s?.id)) && streamAdressenVon(s).length > 0)
}

/**
 * Den Zustand aller Szenen ermitteln, die etwas Gestreamtes tragen.
 *
 * Mehrere Aufrufe gleichzeitig werden zusammengefasst: das Zeichnen der
 * Seitenleiste feuert bei jeder Dokumentaenderung, und ein Warmlauf je
 * Tastendruck waere teurer als der Nutzen. Zusammengefasst heisst seit
 * stre-T-858: hoechstens ein weiterer Durchgang, nicht keiner.
 *
 * @param {{uhr?: () => number, freigeben?: () => Promise<void>}} optionen
 *   fuer den Pruefsatz einspeisbar
 */
export async function warmeZustaende({ uhr = Date.now, freigeben = () => warmWarte(0) } = {}) {
  if (warmlaufLaeuft) { warmNochmal = true; return { uebersprungen: true, nachgemerkt: true } }
  if (!streamEnabled()) return { uebersprungen: "kein-streaming" }
  warmlaufLaeuft = true
  let gefunden = 0
  let durchgaenge = 0
  try {
    do {
      warmNochmal = false
      durchgaenge++
      gefunden = 0
      let frei = uhr()
      for (const scene of game.scenes ?? []) {
        const zustand = await szenenzustand(scene)
        if (!zustand.bekannt) zustandCache.delete(String(scene.id))
        else { zustandCache.set(String(scene.id), zustand); gefunden++ }
        const jetzt = uhr()
        // Nach der Freigabe neu messen: eine gedrosselte oder volle
        // Ereignisschleife zaehlt sonst in die naechste Scheibe, und der Lauf
        // gaebe nach jeder Szene frei (Kalt-Review stre-T-858).
        if (jetzt - frei > WARM_FREIGABE_MS) { await freigeben(); frei = uhr() }
      }
      warmFertig = true
    } while (warmNochmal)
  } catch (err) {
    console.warn("Beneos Stream | Warmlauf der Offline-Zustaende abgebrochen", err)
  } finally {
    warmlaufLaeuft = false
    warmNochmal = false
  }
  return { gefunden, szenen: game.scenes?.size ?? 0, durchgaenge }
}

/**
 * Den Zustand einer einzelnen Szene nachziehen, nach einer Aenderung.
 *
 * Billiger als ein voller Warmlauf und genau das, was nach einem Zusagen oder
 * Loesen gebraucht wird.
 */
export async function ziehZustandNach(sceneId) {
  const scene = game.scenes?.get(String(sceneId))
  if (!scene) return null
  const zustand = await szenenzustand(scene)
  if (zustand.bekannt) zustandCache.set(String(sceneId), zustand)
  else zustandCache.delete(String(sceneId))
  return zustand
}

/**
 * Alle Szenen einer Karte nachziehen, nicht nur die angeklickte.
 *
 * Eine Karte ist Battlemap und Szenerie zusammen. Wer nur die angeklickte
 * Zeile nachzieht, laesst die Schwesterszene mit dem alten Zustand stehen, und
 * die Markierung in der Liste widerspricht sich selbst.
 */
export async function ziehKarteNach(karte) {
  const betroffen = []
  for (const [sceneId, z] of zustandCache) {
    if (z?.karte?.release === karte.release && z?.karte?.variant === karte.variant
      && z?.karte?.karte === karte.karte) betroffen.push(sceneId)
  }
  for (const id of betroffen) await ziehZustandNach(id)
  return betroffen.length
}

/**
 * Was der Rechtsklick auslöst: zusagen oder lösen, je nach Zustand.
 *
 * Alles, was danach stimmen muss, passiert hier und nicht beim Aufrufer:
 * der Zustand aller Szenen dieser Karte, die Szenenliste, die Navigationszeile.
 * Foundry zeichnet die Liste immer vollstaendig neu und kennt kein Zeichnen
 * einzelner Eintraege, also ist ein Neuzeichnen ohnehin unvermeidlich.
 */
export async function schalteKarte(sceneId) {
  const scene = game.scenes?.get(String(sceneId))
  if (!scene) return { ok: false, grund: "keine-szene" }
  const zustand = await szenenzustand(scene)
  if (!zustand.bekannt) return { ok: false, grund: "keine-karte" }
  const k = zustand.karte

  let ergebnis
  if (zustand.zugesagt) {
    ergebnis = await karteLoesen(k.release, k.variant, k.karte)
    if (ergebnis.ok) {
      ui.notifications?.info(game.i18n.format("BENEOS.Stream.Offline.Released", { name: k.name })
        || `"${k.name}" is streamed again.`)
    } else if (ergebnis.grund === "nicht-gespeichert") {
      // Die Karte bleibt offline, und genau das soll der Spielleiter lesen
      // (MO-164). Ohne Meldung saehe er einen Klick ohne Wirkung.
      ui.notifications?.warn(game.i18n.format("BENEOS.Stream.Offline.ReleaseFailedNotSaved", { name: k.name })
        || `"${k.name}" could not be removed from offline use: the world's list of offline maps could not be saved. The map stays available offline.`)
    }
  } else if (offlineVorratAus()) {
    // Vor "Fetching": eine Meldung, dass geholt wird, und danach eine, dass es
    // nicht geht, waere die schlechteste Reihenfolge (stre-T-056 Teil D). Der
    // Menueeintrag bleibt sichtbar, der Entscheid lautet "mit Hinweis".
    ui.notifications?.warn(localize("BENEOS.Stream.Offline.DownloadWorld", DOWNLOAD_WELT_TEXT))
    return { ok: false, grund: "download-welt" }
  } else {
    ui.notifications?.info(game.i18n.format("BENEOS.Stream.Offline.Fetching1", { name: k.name })
      || `Fetching "${k.name}" for offline use...`)
    ergebnis = await karteZusagen({ ...k, name: k.name })
    if (ergebnis.ok) {
      const mb = Math.round((ergebnis.ergebnis?.bytes || k.bytes || 0) / 1048576)
      ui.notifications?.info(game.i18n.format("BENEOS.Stream.Offline.Kept", { name: k.name, mb })
        || `"${k.name}" is available offline (${mb} MB).`)
    } else if (ergebnis.grund === "kontingent") {
      // Mit Zahlen, nicht nur mit einem Nein: der Spielleiter soll sehen, ob
      // eine einzige Karte freizugeben genuegt oder ob er umplanen muss.
      const mb = n => Math.round(n / 1048576)
      ui.notifications?.warn(game.i18n.format("BENEOS.Stream.Offline.QuotaExceeded",
        { name: k.name, needs: mb(ergebnis.braucht), free: mb(ergebnis.frei) })
        || `"${k.name}" needs ${mb(ergebnis.braucht)} MB, but only ${mb(ergebnis.frei)} MB of your `
         + `offline quota is free. Release another map first.`)
    } else if (ergebnis.grund === "deckel") {
      ui.notifications?.warn(game.i18n.localize("BENEOS.Stream.Offline.QuotaFull")
        || "Your offline storage is full. Release a map before keeping another one.")
    } else if (ergebnis.ursache === "voll") {
      // DER EINE FALL, DEN DER KUNDE SELBST BEHEBEN KANN (OP-PRJ-185).
      //
      // Nicht derselbe Satz wie `deckel`: dort hat unser eigener Anteil am
      // Browserspeicher seine Grenze erreicht, hier hat der BROWSER keinen
      // Platz mehr und nimmt nichts an, auch nachdem Wegwerfware geraeumt
      // wurde. Zusammengelegt waere der Rat falsch, denn eine Karte
      // freizugeben hilft hier nicht zuverlaessig.
      ui.notifications?.warn(game.i18n.format("BENEOS.Stream.Offline.KeepFailedNoSpace", { name: k.name })
        || `"${k.name}" was not kept: your browser has no storage space left. `
         + `Free up disk space or clear site data for other sites, then try again.`)
    } else if (ergebnis.grund === "speicher-aus" && localCacheEnabled()) {
      // Der Browser gibt seinen Speicher nicht her. "Nicht vollstaendig geholt"
      // zeigte auf Netz oder Download, die Ursache liegt aber im Browser
      // (stre-T-145). Ist der lokale Speicher abgeschaltet, bleibt es beim
      // allgemeinen Satz, denn dieser Text spraeche dann vom falschen Grund.
      ui.notifications?.warn(game.i18n.localize("BENEOS.Stream.Offline.BlockedStorage")
        || "Beneos: your browser storage is unavailable right now, so your offline maps cannot be checked or fetched.")
    } else if (ergebnis.ursache === "abgewiesen") {
      ui.notifications?.warn(game.i18n.format("BENEOS.Stream.Offline.KeepFailedDenied", { name: k.name })
        || `"${k.name}" was not kept: your account is not entitled to all of its files.`)
    } else if (ergebnis.grund === "nicht-gespeichert") {
      // Geholt war alles, nur eine Welteinstellung nahm den Eintrag nicht an:
      // das Kartenverzeichnis oder der Gemeinschaftsvorrat (MO-163, MO-194).
      // "nicht vollstaendig geholt" waere der falsche Grund. Der Satz nennt
      // keines von beiden und hat zwei Raete: einen neuen Versuch, und fuer
      // einen Assistenten ohne SETTINGS_MODIFY einen Spielleiter mit dem
      // Recht, denn ihm scheitert jeder Versuch (MO-201).
      ui.notifications?.warn(game.i18n.format("BENEOS.Stream.Offline.KeepFailedNotSaved", { name: k.name })
        || `"${k.name}" was not kept: this world's offline settings could not be saved. Try again, or ask a Gamemaster who can modify configuration settings.`)
    } else {
      ui.notifications?.error(game.i18n.format("BENEOS.Stream.Offline.KeepFailed", { name: k.name })
        || `"${k.name}" could not be fetched completely and was not kept.`)
    }
  }

  await ziehKarteNach(k)
  try { ui.scenes?.render(); ui.nav?.render() } catch (_) { /* Anzeige ist Beiwerk */ }
  return ergebnis
}

/**
 * Einen ganzen Ordner offline nehmen, Karte fuer Karte.
 *
 * WARUM NACHEINANDER UND NICHT ALLES AUF EINMAL
 *
 * Jede Karte fuehrt ihre eigene Zusage beim Tor, und das Kontingent kann
 * mitten im Lauf voll werden. Wer alles parallel losschickt, bekommt eine
 * unvorhersehbare Teilmenge und weiss hinterher nicht, welche. Nacheinander
 * heisst: die Reihenfolge ist die des Ordners, und beim ersten Nein ist
 * Schluss, mit einer Zahl statt einem Achselzucken.
 *
 * ABGEBROCHEN WIRD NICHT ZURUECKGEROLLT. Was schon liegt, bleibt liegen: es
 * ist vollstaendig, es ist gewollt, und es wegzuwerfen kostete den Kunden
 * dieselben Bytes noch einmal, wenn er es sich anders ueberlegt.
 */
export async function ordnerZusagen(folder, opts) {
  return szenenZusagen(szenenImOrdner(folder), opts)
}

/** Dieselbe Zusage, ueber eine beliebige Szenenliste. Siehe `szenenVorschau`. */
export async function szenenZusagen(szenen, { onProgress } = {}) {
  const vor = await szenenVorschau(szenen)
  const offen = vor.karten.filter(k => !k.zugesagt)
  const bericht = { gesamt: offen.length, geholt: 0, bytes: 0, abbruch: null, karten: [] }

  for (const [i, k] of offen.entries()) {
    onProgress?.({ index: i, gesamt: offen.length, name: k.name })
    const e = await karteZusagen({ ...k, name: k.name })
    if (e.ok) {
      bericht.geholt++
      bericht.bytes += Number(e.ergebnis?.bytes || k.bytes || 0)
      bericht.karten.push(k.name)
      await ziehKarteNach(k)
      continue
    }
    // Der erste Fehlschlag beendet den Lauf. Weiterzumachen hiesse, dem
    // Spielleiter eine Luecke mitten in seinem Ordner zu hinterlassen, die er
    // erst beim Spielen bemerkt.
    bericht.abbruch = { name: k.name, ...e }
    break
  }

  try { ui.scenes?.render(); ui.nav?.render() } catch (_) { }
  return bericht
}

/** Alle zugesagten Karten eines Ordners wieder freigeben. */
export async function ordnerLoesen(folder) {
  return szenenLoesen(szenenImOrdner(folder))
}

/** Dieselbe Freigabe, ueber eine beliebige Szenenliste. */
export async function szenenLoesen(szenen) {
  const vor = await szenenVorschau(szenen)
  const dran = vor.karten.filter(k => k.zugesagt)
  let geloest = 0
  // Wie viele Karten bleiben, weil das Verzeichnis nicht gespeichert werden
  // konnte. Der Ordnerdialog nennt sie (MO-164).
  let nichtGespeichert = 0
  for (const k of dran) {
    const e = await karteLoesen(k.release, k.variant, k.karte)
    if (e.ok) { geloest++; await ziehKarteNach(k) }
    else if (e.grund === "nicht-gespeichert") nichtGespeichert++
  }
  try { ui.scenes?.render(); ui.nav?.render() } catch (_) { }
  return { gesamt: dran.length, geloest, nichtGespeichert }
}

// ---- Die Berechtigungsuhr ---------------------------------------------

/**
 * Festhalten, dass eine GUELTIGE Berechtigung gesehen wurde.
 *
 * Nicht "wir waren online": wer Verbindung hat, aber abgewiesen wird oder
 * keinen gueltigen Schluessel traegt, fuer den laeuft die Uhr weiter. Genau
 * das ist der Unterschied, an dem der Verfall haengt.
 */
export async function berechtigungGesehen() {
  try {
    await game.settings.set(MODULE_ID, SETTING.offlineSeen, Date.now())
    // Neue Frist, neue Warnungen. Bliebe der Zaehler stehen, bekaeme ein Kunde
    // nach seiner ersten Fristverlaengerung nie wieder eine Vorwarnung.
    if (Number(game.settings.get(MODULE_ID, SETTING.offlineWarnungen)) !== 0) {
      await game.settings.set(MODULE_ID, SETTING.offlineWarnungen, 0)
    }
  }
  catch (_) { /* eine nicht schreibbare Einstellung darf den Start nicht anhalten */ }
}

/**
 * Eine ausgesprochene Warnung festhalten.
 *
 * Getrennt von `verfallsstand`, und das ist der Punkt: dort wird nur gelesen.
 * Die Anzeige am Zustandspunkt und das Offline-Fenster fragen denselben Stand
 * ab, und wuerde die Abfrage mitzaehlen, verbrauchte ein Blick auf den Punkt
 * eine der beiden Warnungen.
 */
export async function warnungGezaehlt() {
  try {
    const n = Number(game.settings.get(MODULE_ID, SETTING.offlineWarnungen)) || 0
    await game.settings.set(MODULE_ID, SETTING.offlineWarnungen, n + 1)
    return n + 1
  } catch (_) { return 0 }
}

/**
 * Wie es um die Frist steht.
 *
 * `nie` bedeutet, dass noch keine Berechtigung gesehen wurde. Das ist KEIN
 * Verfall: eine frisch eingeschaltete Welt hat noch keine gesehen, und ihr den
 * Vorrat zu nehmen, bevor sie einen hat, waere absurd.
 */
export function verfallsstand() {
  let zuletzt = 0, gewarnt = 0
  try { zuletzt = Number(game.settings.get(MODULE_ID, SETTING.offlineSeen)) || 0 } catch (_) { }
  try { gewarnt = Number(game.settings.get(MODULE_ID, SETTING.offlineWarnungen)) || 0 } catch (_) { }
  if (!zuletzt) {
    return { nie: true, tageOffen: VERFALL_TAGE, abgelaufen: false, warnen: false, imFenster: false, gewarnt }
  }
  const vergangen = (Date.now() - zuletzt) / TAG_MS
  const tageOffen = Math.max(0, Math.ceil(VERFALL_TAGE - vergangen))
  // `imFenster` und `warnen` sind zwei verschiedene Fragen, und sie
  // auseinanderzuhalten ist der ganze Umbau. Die Anzeige will wissen, ob es
  // knapp wird, also `imFenster`; sie soll den Hinweis auch am dritten
  // Weltstart noch zeigen. Die Meldung beim Weltstart will wissen, ob sie
  // sprechen darf, also `warnen`, und die ist auf zwei gedeckelt.
  const imFenster = !!(tageOffen <= WARNUNG_AB_TAGEN && tageOffen > 0)
  return {
    nie: false, zuletzt, tageOffen,
    abgelaufen: vergangen >= VERFALL_TAGE,
    imFenster, gewarnt,
    warnen: imFenster && gewarnt < WARNUNGEN_HOECHSTENS,
  }
}

// ---- Die Pruefung -----------------------------------------------------

/**
 * Was das Verzeichnis verspricht, gegen das, was der Speicher haelt.
 *
 * Bewusst streng je Karte: eine fehlende Datei macht die ganze Karte
 * unvollstaendig. Eine halb gezeichnete Karte ist schlechter als eine
 * ehrliche Ansage, denn sie sieht aus wie ein Fehler und nicht wie eine
 * Auskunft.
 *
 * DIE GETEILTEN DATEIEN ZAEHLEN MIT, und ohne sie war diese Pruefung wertlos.
 * Bis zum 2026-09-01 sah sie nur `urls`, also die eigenen Dateien der Karte.
 * Die Szenenwache fragt daneben `alleImSpeicher(streamAdressenVon(szene, { ersteStufe: true }))` und
 * damit ueber ALLE Adressen der Szene. Gemessen im Pruefstand V14: die Pruefung
 * meldete zwei von zwei Dateien und damit "vollstaendig", die Wache fand drei
 * von fuenf fehlend und lehnte ab. Zwei Stellen, zwei Antworten, und der Kunde
 * sah nur die Ablehnung, ohne je eine Meldung ueber den fehlenden Vorrat
 * bekommen zu haben.
 */
export async function pruefeVorrat() {
  const liste = alleKarten()

  // EIN AUSGEFALLENER SPEICHER IST KEIN VERLORENER VORRAT.
  //
  // Faellt der Zwischenspeicher aus, antwortet `offlineGehalten` auf JEDE
  // Adresse mit falsch. Ohne diese Zeile gilt dann der gesamte Vorrat als
  // fehlend, der Kunde wird gefragt, ob er alles neu holen soll, und das
  // Holen scheitert an derselben Ursache. Der Nachbar `geteilteLuecken` traegt
  // dieses Netz seit dem 31.08.2026, `pruefeVorrat` hatte es nicht.
  //
  // Der Rueckgabewert sagt ausdruecklich "nicht feststellbar" und nicht
  // "vollstaendig": eine Behauptung waere hier so falsch wie die andere.
  if (speicherAusfallStand()) {
    return { zugesagt: liste.length, vollstaendig: 0, fehlend: [], bytesFehlend: 0,
             unbestimmt: true, grund: "speicher-aus" }
  }

  const vorrat = liesGeteilt()
  const fehlend = []
  // Der Index laeuft ueber alle Szenen der Welt. Ohne Zusagen gibt es nichts zu
  // pruefen, und dann soll er auch nicht gebaut werden.
  const index = liste.length ? geteilterIndex() : new Map()
  for (const e of liste) {
    const alle = [...(e.urls || []), ...geteilteAdressenDerKarte(e, vorrat, index)]
    // DIE FEHLENDEN DATEIEN WERDEN GENANNT, NICHT NUR GEZAEHLT.
    //
    // Vorher stand hier ein `offlineGehalten`, also ein Ja oder Nein. Am
    // 03.09.2026 stand im Pruefstand V14 eine frisch zugesagte Karte auf
    // "unvollstaendig", obwohl jede von aussen aufzaehlbare Adresse gehalten
    // war, und die Frage nach dem WARUM war ohne Codeaenderung nicht zu
    // stellen. Der Eintrag traegt die fehlenden Adressen jetzt bei sich.
    //
    // EINE ZUSAGE OHNE JEDE ADRESSE BLEIBT UNVOLLSTAENDIG.
    //
    // `offlineGehalten` gab bei leerer Liste falsch zurueck, und dabei bleibt
    // es: eine Zusage, zu der keine einzige Adresse aufloest, ist kaputte
    // Buchfuehrung und nicht etwa erfuellt. `nichtGehalten` antwortet auf eine
    // leere Liste mit einer leeren Liste, was hier das Gegenteil hiesse, also
    // wird der Fall vorher abgefangen und beim Namen genannt.
    if (!alle.length) { fehlend.push({ ...e, fehlendeDateien: [], grund: "keine-dateien" }); continue }
    const luecke = await nichtGehalten(alle)
    if (!luecke.length) continue
    fehlend.push({ ...e, fehlendeDateien: luecke, gepruefteDateien: alle.length })
  }
  return {
    zugesagt: liste.length,
    vollstaendig: liste.length - fehlend.length,
    fehlend,
    bytesFehlend: fehlend.reduce((s, e) => s + (Number(e.bytes) || 0), 0),
    unbestimmt: false,
    grund: "",
  }
}

/**
 * Was von dem, das fehlt, sich JETZT auch wirklich holen laesst.
 *
 * WARUM DIESE FUNKTION DER EIGENTLICHE FIX IST
 *
 * Die alte Reihenfolge war: fehlt etwas, frag den Kunden, versuch es, sag ihm
 * hinterher, dass es nicht ging. Das ist die schlechteste Reihenfolge von
 * allen. Ein Prompt ist ein Versprechen: wer klickt, erwartet, dass danach
 * etwas passiert ist.
 *
 * Deshalb wird die Frage vorgezogen. Drei Bedingungen entscheiden, und jede
 * traegt ihren eigenen Grund, damit die Meldung sagen kann, WARUM es nicht
 * geht, statt nur, DASS es nicht ging.
 *
 * Betreiberentscheidung vom 03.09.2026: ist nichts holbar, gibt es eine kurze
 * Meldung mit dem Grund, keinen Dialog und keine Frage.
 *
 * @param {object} stand Ergebnis von `pruefeVorrat`
 * @returns {Promise<{holbar: object[], gesperrt: object[], grund: string, bytesHolbar: number}>}
 */
export async function heilbarkeit(stand) {
  const fehlend = stand?.fehlend || []
  const alles = (grund) => ({ holbar: [], gesperrt: fehlend, grund, bytesHolbar: 0 })

  if (stand?.unbestimmt) return alles(stand.grund || "speicher-aus")
  if (!fehlend.length) return { holbar: [], gesperrt: [], grund: "", bytesHolbar: 0 }
  if (speicherAusfallStand()) return alles("speicher-aus")
  if (streamState() !== "online" || !streamKey()) return alles("keine-verbindung")

  // Der Deckel. `offlineHalten` meldet ihn als `deckelErreicht` und laesst die
  // Bytes liegen, ohne einen Fehlschlag zu zaehlen; wer erst holt und dann
  // rechnet, meldet dem Kunden deshalb einen Erfolg, den es nicht gab.
  //
  // Die Grenze ist seit stre-T-878 `kontingent()`, dieselbe wie in Leiste und
  // Zusage: der kleinere Wert aus sieben Gigabyte und 0,7 x Browserspeicher.
  // Bis dahin stand hier die volle Browserquota, ohne Anteil und ohne Deckel;
  // das Heilen bot damit mehr an, als die Leiste zeigte. Abgezogen wird, was
  // der Speicher wirklich haelt (`gehalten`), nicht die Summe je Karte.
  let gehalten = 0
  try {
    const lage = await speicherLage()
    gehalten = Number(lage?.gehalten) || 0
  } catch (_e) { /* nicht messbar, dann zaehlt nur die Grenze */ }
  const frei = (await kontingentMessen()) - gehalten
  if (frei <= 0) return alles("kontingent-voll")

  // Teilweise geht auch. Was ins verbleibende Kontingent passt, wird angeboten;
  // der Rest steht in `gesperrt` und bekommt seinen Grund.
  const holbar = []
  const gesperrt = []
  let summe = 0
  for (const e of fehlend) {
    const b = Number(e.bytes) || 0
    if (summe + b <= frei) { holbar.push(e); summe += b }
    else gesperrt.push(e)
  }
  return { holbar, gesperrt, grund: gesperrt.length ? "kontingent-voll" : "", bytesHolbar: summe }
}

// `adresseNormal` (Adressen vergleichbar machen) steht seit stre-T-081 in
// `stream-fetch.mjs`, neben `ohneDeckung`, damit der Abgleich in node messbar ist.

/**
 * Die Zusagenliste lesen, ohne Auffangnetz.
 *
 * `lies()` gibt bei jedem Fehler ein leeres Verzeichnis zurueck, und fuer die
 * Anzeige ist das richtig. Fuer den Abgleich unten waere es gefaehrlich: eine
 * momentan unlesbare Einstellung saehe aus wie "nichts zugesagt", und dann
 * loeste der Abgleich den gesamten Offline-Vorrat des Kunden.
 */
function zusagenStreng() {
  const roh = game.settings.get(MODULE_ID, SETTING.offlineHeld)
  if (roh === undefined || roh === null) throw new Error("Zusagenliste nicht lesbar")
  // DIE ADRESSEN MUESSEN AUCH HIER FRISCH GEBAUT WERDEN.
  //
  // Der Aufrufer baut aus `e.urls` die Menge der gedeckten Dateien und loest
  // alles, was nicht darin steht. Seit die Zusage nur noch Pfade speichert,
  // waere `e.urls` hier leer, die Menge damit leer, und der naechste Weltstart
  // haette JEDE gehaltene Datei des Kunden freigegeben. Die roheste Lesung ist
  // hier gerade nicht die sicherste.
  const raus = {}
  for (const [id, e] of Object.entries(roh)) {
    if (!e || typeof e !== "object") continue
    raus[id] = mitAdressen(e)
  }
  return raus
}

/**
 * Gehaltene Dateien loesen, zu denen keine Zusage mehr gehoert.
 *
 * WARUM ES DIESE FUNKTION BRAUCHT
 *
 * Der Dauerstempel liegt an der Datei, die Zusage steht in einer Einstellung
 * der Welt. Laufen beide auseinander, entsteht ein Block, den kein Weg mehr
 * freigibt: `raumSchaffen` laesst gehaltene Ware absichtlich stehen, und
 * `offlineFreigeben` wird ueber die Zusagenliste angestossen, in der die Datei
 * nicht mehr steht. Der Platz bleibt dann dauerhaft belegt und zaehlt gegen
 * das Kontingent des Kunden, das sieben Gigabyte betraegt.
 *
 * GEMESSEN am 2026-08-31 im Pruefstand V13: vier Dateien aus einem Release,
 * zusammen 16.279.444 Bytes, Alter 1,3 Tage, bei leerer Zusagenliste. Die
 * Entstehung ist mit `a358619` behoben, die Altlast blieb liegen. Ohne diesen
 * Abgleich traegt sie jeder Kunde weiter, der vor dem Update eine Karte offline
 * hatte und wieder entfernt hat.
 *
 * Geloest heisst nicht geloescht: der Dauerstempel faellt, die Bytes bleiben als
 * Wegwerfware liegen und werden geraeumt, wenn Platz gebraucht wird. Wer die
 * Karte gleich danach erneut zusagt, zahlt sie deshalb nicht noch einmal.
 *
 * Der Gemeinschaftsvorrat zaehlt als Deckung mit. Seine Dateien gehoeren keiner
 * einzelnen Karte, tragen aber zu Recht den Dauerstempel.
 */
export async function verwaisteLoesen({ zusatzVorrat = {} } = {}) {
  const leer = { geprueft: 0, verwaist: 0, bytes: 0, geloest: 0 }
  let gedeckt, vorrat
  try {
    gedeckt = new Set()
    for (const e of Object.values(zusagenStreng())) {
      if (!e || typeof e !== "object") continue
      for (const u of (e.urls || [])) gedeckt.add(adresseNormal(u))
    }
    // Mit der Pruefsumme des Eintrags, falls er eine traegt (stre-T-174).
    vorrat = liesGeteilt()
    for (const d of deckungDesVorrats(vorrat)) gedeckt.add(d)
    // MO-218: Eine geteilte Datei, die eine Zusage braucht und die keinen
    // Eintrag im Vorrat hat, ist gedeckt, nach derselben Regel wie
    // `pruefeVorrat`. Sonst naehme dieser Lauf einer ohne Schreibrecht
    // geheilten Datei den Dauerstempel, und die Pruefung fragte bei jedem
    // Weltstart erneut. Mit Eintrag entscheidet allein der Eintrag samt Summe.
    const zusagen = Object.values(zusagenStreng())
    const index = zusagen.length ? geteilterIndex() : new Map()
    const eingetragen = new Set(Object.keys(vorrat).map(u => kennungVon(u) || u))
    for (const e of zusagen) {
      for (const u of geteilteAdressenDerKarte(e, vorrat, index)) {
        if (!eingetragen.has(kennungVon(u) || u)) gedeckt.add(adresseNormal(u))
      }
    }
    // Eintraege, die `kreaturenAbgleichen` in diesem Weltstart nicht speichern
    // konnte: sie decken wie gespeicherte (Kalt-Review MO-194).
    for (const d of deckungDesVorrats(zusatzVorrat || {})) gedeckt.add(d)
  } catch (fehler) {
    // Im Zweifel nichts anfassen. Ein uebersehener Block kostet Platz, ein
    // faelschlich geloester Vorrat kostet den Kunden seine Offline-Karten.
    console.warn("Beneos Stream | Abgleich der gehaltenen Dateien uebersprungen, "
      + `Zusagenliste nicht sicher lesbar: ${fehler?.message || fehler}`)
    return { ...leer, uebersprungen: "zusagen-unlesbar" }
  }

  const gehalten = await gehalteneAdressen()
  if (!gehalten.length) return leer

  // Dazu die Kartenkopie einer Datei, deren geteilte Kopie schon gehalten ist
  // (Kalt-Review stre-T-056, B1): die Deckung haelt sonst beide Ablagen.
  const verwaist = [...ohneDeckung(gehalten, gedeckt)]
  const schon = new Set(verwaist.map(v => v.schluessel || v.url))
  const doppelt = doppelteKartenkopien(gehalten, vorrat)
  for (const g of doppelt) {
    if (!schon.has(g.schluessel || g.url)) { verwaist.push(g); schon.add(g.schluessel || g.url) }
  }

  // ZWEI WELTEN IM SELBEN BROWSER (stre-T-1123). `gehalten` ist der ganze
  // Speicher dieses Ursprungs, `gedeckt` nur diese Welt. Ohne Deckung heisst
  // hier also nicht verwaist: eine andere Welt kann die Datei halten. Das
  // Halteregister sagt es, und es nimmt auch den Anspruch dieser Welt auf.
  const { loesen, fremd } = await halterAbgleich(gehalten, verwaist, { doppelt })
  if (!loesen.length) return { ...leer, geprueft: gehalten.length, fremd }

  const bytes = loesen.reduce((s, v) => s + (Number(v.bytes) || 0), 0)
  // Geloest wird ueber den Schluessel: eine geteilte Datei ohne bekannten
  // Traeger hat keine Toradresse (stre-T-081).
  // Doppelte Kopien loest die Marke nicht zurueck (stre-T-1143), wie schon
  // `halterAbgleich` sie fuer sie nicht gelten laesst.
  const erg = await offlineFreigeben(loesen.map(v => v.schluessel || v.url),
    { ohneSchonfrist: doppelt.map(v => v.schluessel || v.url) })
  console.log(`Beneos Stream | ${loesen.length} gehaltene Datei(en) ohne Zusage geloest, `
    + `${Math.round(bytes / 1048576)} MB wieder raeumbar`)
  return { geprueft: gehalten.length, verwaist: loesen.length, bytes, geloest: erg.geloest || 0, fremd }
}

/**
 * Eintraege des Gemeinschaftsvorrats austragen, auf die keine Zusage mehr zeigt.
 *
 * WARUM DAS NICHT NUR AUFRAEUMEN IST
 *
 * `verwaisteLoesen` nimmt jeden Schluessel des Verzeichnisses als Deckung. Ein
 * Eintrag, dessen Karten alle geloest sind, schuetzt seine Datei damit
 * dauerhaft: `raumSchaffen` laesst gehaltene Ware absichtlich stehen, und
 * `offlineFreigeben` wird ueber die Zusagenliste angestossen, in der die Karte
 * nicht mehr steht. Der Platz bleibt belegt und zaehlt gegen das Kontingent.
 * Derselbe Block wie in `verwaisteLoesen`, nur eine Ebene hoeher.
 *
 * GEMESSEN am 2026-09-01 im Pruefstand V14: 3 von 6 Eintraegen fuehrten als
 * einzigen Besitzer ein Release, dessen Karte laengst geloest war.
 *
 * Deshalb steht dieser Schritt VOR `verwaisteLoesen`. Danach waere die Deckung
 * dieses Laufs bereits falsch berechnet.
 *
 * Die Freigabe uebernimmt `geteiltAustragen`: es kennt die Besitzerlogik und
 * gibt eine Datei erst frei, wenn wirklich keine Karte mehr auf sie zeigt.
 */
export async function geteilteWaisen() {
  const leer = { geprueft: 0, tot: 0, freigegeben: 0, bytes: 0 }
  let zugesagte
  try {
    // Streng lesen, ohne Auffangnetz. `lies()` gaebe bei einem Lesefehler ein
    // leeres Verzeichnis zurueck, und dann saehe JEDER Eintrag verwaist aus.
    zugesagte = new Set(Object.keys(zusagenStreng()))
  } catch (fehler) {
    console.warn("Beneos Stream | Abgleich des Gemeinschaftsvorrats uebersprungen, "
      + `Zusagenliste nicht sicher lesbar: ${fehler?.message || fehler}`)
    return { ...leer, uebersprungen: "zusagen-unlesbar" }
  }

  const vorrat = liesGeteilt()
  const eintraege = Object.entries(vorrat).filter(([, e]) => e && typeof e === "object")
  if (!eintraege.length) return leer

  const tote = new Set()
  for (const [, e] of eintraege) {
    for (const id of (e.karten || [])) if (!zugesagte.has(id)) tote.add(id)
  }
  if (!tote.size) return { ...leer, geprueft: eintraege.length }

  const erg = await geteiltAustragen([...tote])
  if (!erg.gespeichert) {
    console.warn("Beneos Stream | Gemeinschaftsvorrat nicht speicherbar, tote Eintraege bleiben bis zum naechsten Weltstart")
  }
  if (erg.freigegeben) {
    console.log(`Beneos Stream | Gemeinschaftsvorrat: ${erg.freigegeben} Datei(en) ohne zugesagte `
      + `Karte ausgetragen, ${Math.round(erg.bytes / 1048576)} MB wieder raeumbar`)
  }
  return { geprueft: eintraege.length, tot: tote.size, freigegeben: erg.freigegeben, bytes: erg.bytes, gespeichert: erg.gespeichert }
}

/**
 * Eintraege des Gemeinschaftsvorrats vermerken, deren Datei nicht mehr liegt.
 *
 * WARUM ES DIESE FUNKTION BRAUCHT
 *
 * `verwaisteLoesen` deckt die eine Richtung ab: eine gehaltene Datei, zu der
 * keine Zusage mehr gehoert. Die Gegenrichtung fing bis zum 2026-09-01 niemand
 * ab. Der Gemeinschaftsvorrat hat zwei Haelften, die getrennt leben: das
 * Verzeichnis ist eine Einstellung der Welt, der Inhalt liegt im Speicher des
 * Browsers. Faellt der Inhalt weg, bleibt das Verzeichnis stehen und
 * behauptet weiter, die Datei sei da.
 *
 * Das machte die Luecke unheilbar, denn `karteZusagen` ueberspringt, was das
 * Verzeichnis fuehrt. GEMESSEN im Pruefstand V14: eine zugesagte Karte brauchte
 * fuenf Adressen, zwei lagen im Speicher, die drei geteilten fehlten, und die
 * Szene wurde ohne Verbindung abgelehnt.
 *
 * `clearStore` ist nur der schnellste Weg in diesen Zustand. Der Kunde kommt
 * ohne jedes Zutun hin: Chrome raeumt unter Speicherdruck einen ganzen
 * Ursprung, nicht einzelne Eintraege.
 *
 * VERMERKT, NICHT AUSGETRAGEN. Der Eintrag traegt die Besitzerliste, also
 * welche Karten diese Datei brauchen. Wer ihn austraegt, verliert genau die
 * Auskunft, die `vorratHeilen` braucht, um sie nachzuholen. Der Vermerk `fehlt`
 * nimmt die Datei aus der Kontingentrechnung und laesst die Zugehoerigkeit
 * stehen; das Holen loescht ihn, indem es den Eintrag neu schreibt.
 *
 * Seit stre-T-1081 setzt nur ein Browser den Vermerk, der die Datei gehalten
 * hat (`liesGesehen`). `fremd` zaehlt die Dateien, die dieser Browser nie
 * gehalten hat und deshalb unangetastet laesst. Grenzen: ein Browser, der die
 * Datei haelt, die Welt aber nicht mehr startet, loescht keinen Vermerk; und
 * leert der Kunde die Websitedaten, ist der Vermerk mit dem Speicher weg, kein
 * Verlust wird vermerkt, die Dateien zaehlen bis zum Heilen weiter im Kontingent.
 *
 * @returns {Promise<{geprueft:number, fehlend:number, bytes:number, fremd?:number}>}
 */
export async function geteilteLuecken() {
  const leer = { geprueft: 0, fehlend: 0, bytes: 0 }

  // DAS SICHERHEITSNETZ IST PFLICHT.
  //
  // Bei ausgefallenem Speicher gibt `openStore` null zurueck, und dann
  // antwortet `offlineGehalten` auf JEDE Adresse mit falsch. Ohne diese Abfrage
  // saehe ein einziger Speicherausfall aus wie ein vollstaendig geraeumter
  // Vorrat, und der Kunde bekaeme fuer jede seiner Karten eine Meldung, die
  // nicht stimmt. Der Ausfall wird in `stream-fetch.mjs` festgehalten, sobald
  // ein Zugriff scheitert; `beimWeltstart` fasst den Speicher unmittelbar davor
  // ueber `verwaisteLoesen` an, der Stand ist also frisch.
  if (speicherAusfallStand()) return { ...leer, uebersprungen: "speicher-aus" }

  const vorrat = liesGeteilt()
  const eintraege = Object.entries(vorrat).filter(([, e]) => e && typeof e === "object")
  if (!eintraege.length) return leer

  // EIN Lauf ueber den Speicher, nicht einer je Datei. `offlineGehalten` oeffnet
  // den Speicher bei jedem Aufruf neu; bei einem Verzeichnis mit dreissig
  // Dateien waeren das dreissig Oeffnungen im Startpfad der Welt. `verwaisteLoesen`
  // benutzt dieselbe Quelle, und dass beide Abgleiche denselben Stand lesen,
  // ist mehr als eine Ersparnis: sonst koennten sie sich widersprechen.
  // Seit stre-T-081 im Raum der Vorratsschluessel, ueber dieselbe Regel wie
  // `verwaisteLoesen` (`gehaltenePruefung` neben `ohneDeckung`).
  const istGehalten = gehaltenePruefung(await gehalteneAdressen())

  // NUR WER DIE DATEI GEHALTEN HAT, VERMERKT IHREN VERLUST (stre-T-1081). Bis
  // dahin vermerkte ein zweiter Browser ohne Vorrat jede geteilte Datei als
  // fehlend, der erste nahm es beim naechsten Start zurueck, und der
  // Kontingentstand der Welt kippte mit jedem Wechsel. Setzen darf nur ein
  // Browser, der die Datei verloren hat, und er streicht sie dabei aus seinem
  // Vermerk; loeschen darf jeder, der sie haelt.
  const gesehen = liesGesehen()
  const aufnehmen = [], streichen = []

  let fehlend = 0, bytes = 0, geaendert = 0, fremd = 0
  for (const [url, e] of eintraege) {
    const stand = istGehalten(deckungDesVorrats({ [url]: e })[0])
    // Nur der Name passt, die Pruefsumme ist unbekannt: den Vermerk weder
    // setzen noch loeschen, bis ein Lauf mit Manifest es sicher weiss.
    if (stand === "unklar") continue
    const k = gesehenKennung(url)
    if (stand) {
      // Ein Vermerk, der sich erledigt hat. Er muss auch dann verschwinden,
      // wenn in diesem Lauf sonst nichts fehlt, sonst bliebe die Datei
      // dauerhaft aus der Kontingentrechnung heraus.
      if (e.fehlt) { delete e.fehlt; geaendert++ }
      aufnehmen.push(k)
      continue
    }
    if (!gesehenHier(gesehen, k)) {
      // Dieser Browser hat die Datei nie gehalten und sagt ueber sie nichts.
      // Ein Vermerk, den ein anderer Browser gesetzt hat, bleibt stehen und
      // zaehlt weiter als fehlend.
      if (e.fehlt) { fehlend++; bytes += Number(e.bytes) || 0 } else fremd++
      continue
    }
    streichen.push(k)
    if (!e.fehlt) { e.fehlt = true; geaendert++ }
    fehlend++
    bytes += Number(e.bytes) || 0
  }
  // DER VERMERK FAELLT NUR, WENN `fehlt` IN DER WELT STEHT. Seit M1 meldet
  // schreibGeteilt ein Scheitern mit false, statt zu werfen. Striche dieser
  // Browser seinen Vermerk trotzdem, gaelte die Datei beim naechsten Start als
  // fremd, und der Verlust wuerde nie vermerkt.
  const gespeichert = geaendert ? await schreibGeteilt(vorrat) : true
  if (geaendert && gespeichert) {
    // Nur bei einer Aenderung. Ein Kunde, der die Meldung wegklickt und nicht
    // heilt, bekaeme diese Zeile sonst bei jedem Weltstart, und eine Zeile, die
    // immer dasteht, liest nach der dritten Woche niemand mehr.
    console.log(`Beneos Stream | Gemeinschaftsvorrat: ${fehlend} von ${eintraege.length} `
      + `Datei(en) nicht mehr im Speicher, ${Math.round(bytes / 1048576)} MB, als fehlend vermerkt`)
  }
  await schreibGesehen(aufnehmen, gespeichert ? streichen : [])
  return { geprueft: eintraege.length, fehlend, bytes, fremd }
}

/**
 * Die fehlenden Karten neu holen.
 *
 * Getrennt von der Pruefung, weil das Holen Zeit und Leitung kostet und der
 * Kunde es entscheiden soll. Wer offline ist, bekommt hier nichts, und das
 * ist richtig: dann ist ohnehin nichts zu holen.
 *
 * Die geteilten Dateien werden mitgeholt. Ohne sie heilte der Lauf die Karte
 * nur zur Haelfte: sie zeichnete weiterhin nicht, und die naechste Pruefung
 * meldete sie erneut. Der Vermerk `fehlt` faellt dabei, aber nur fuer die
 * Dateien, die danach wirklich liegen.
 *
 * WOHER DIE ADRESSEN KOMMEN, und warum aus zwei Quellen. Das Verzeichnis
 * fuehrt, was beim Zusagen bekannt war. Kommt spaeter eine Datei dazu, weil
 * das Modul einen bisher uebersehenen Ort im Szenendokument liest, steht sie
 * dort nicht, und das Heilen faende sie nie. Genau das ist am 2026-09-01 mit
 * den Symbolen der Kartenmarker passiert: die Pruefung meldete die Karte
 * danach zu Recht als unvollstaendig, und der Knopf "Fetch now" haette sie
 * nicht reparieren koennen. Deshalb wird die Karte ueber ihre Szene frisch
 * aufgeloest, und die Vereinigung beider Listen geholt.
 */
export async function vorratHeilen(fehlend, onProgress) {
  const summe = { geholt: 0, fehlgeschlagen: 0, karten: 0, geteiltGeholt: 0, deckelErreicht: false,
                  speicherAus: false }
  const vorrat = liesGeteilt()
  const index = geteilterIndex()
  let geaendert = 0
  const gehaltenGesehen = []
  for (const e of fehlend || []) {
    const id = karteId(e.release, e.variant, e.karte)
    const r = await offlineHalten(e.urls || [], onProgress)
    // Ein ausgefallener Speicher meldet sich als Ergebnis voller Nullen, ohne
    // Fehlschlag. Die Meldung soll ihn beim Namen nennen (stre-T-146). Ist der
    // lokale Speicher in der Welt abgeschaltet, meldet `offlineHalten` dasselbe
    // Feld; der Satz ueber den Browser waere dann der falsche Grund, wie beim
    // Zusagen in stre-T-145.
    if (r.speicherAus && localCacheEnabled()) summe.speicherAus = true
    summe.geholt += r.geholt + r.gehalten
    summe.fehlgeschlagen += r.fehlgeschlagen
    // DER DECKEL IST EIN FEHLSCHLAG, AUCH WENN ER SICH NICHT SO MELDET.
    //
    // `offlineHalten` kehrt bei vollem Kontingent zurueck, ohne `fehlgeschlagen`
    // zu erhoehen. Eine Karte ohne geteilte Dateien wurde deshalb als
    // wiederhergestellt gezaehlt, obwohl kein einziges Byte geholt wurde, und
    // der Kunde bekam eine Erfolgsmeldung fuer nichts.
    if (r.deckelErreicht) {
      summe.deckelErreicht = true
      summe.fehlgeschlagen += (e.urls || []).length
      continue
    }

    // Die frische Aufloesung ueber die Szene, wenn sie zu haben ist. Ohne Netz
    // gibt `karteZuSzene` keine Adressen her, dann bleibt es beim Verzeichnis;
    // das ist richtig, denn ohne Netz ist ohnehin nichts zu holen.
    // Die Groessen. `geteilteAdressenDerKarte` liefert die Adressen netzfrei,
    // aber nicht ihre Bytes; die stehen im Manifest. Ein Eintrag ohne Bytes
    // liesse das Kontingent mit null rechnen. Beim Heilen ist Verbindung da,
    // der Abruf ist also der richtige Ort dafuer. Scheitert er, wird trotzdem
    // geholt, nur mit einer Null in der Rechnung.
    const groessen = new Map()
    for (const szenenId of szenenDerKarte(e, index)) {
      const szene = game.scenes?.get(szenenId)
      if (!szene) continue
      let karte = null
      try { karte = await karteZuSzene(szene) } catch (_) { continue }
      for (const g of (karte?.geteilt || [])) if (g?.url) groessen.set(g.url, Number(g.bytes) || 0)
    }

    let geteiltFehlt = 0
    const geteilt = geteilteAdressenDerKarte(e, vorrat, index)
    for (const url of geteilt) {
      let liegt = await offlineGehalten([url])
      if (!liegt) {
        const rg = await offlineHalten([url], onProgress)
        if (rg.speicherAus && localCacheEnabled()) summe.speicherAus = true
        // Nach dem Holen noch einmal fragen statt dem Rueckgabewert zu
        // glauben: der Deckel kann zugeschlagen haben, und ein Eintrag ohne
        // Datei ist genau die Luege, die dieser Umbau beseitigt.
        liegt = await offlineGehalten([url])
        if (liegt) summe.geteiltGeholt++
      }
      if (!liegt) { geteiltFehlt++; continue }
      gehaltenGesehen.push(url)
      // Eintragen, was noch nicht im Verzeichnis steht. Ohne diese Zeile fiele
      // eine frisch gefundene Datei beim naechsten Weltstart als verwaist auf
      // und verloere ihren Dauerstempel, obwohl eine Karte sie braucht.
      if (!vorrat[url]) {
        vorrat[url] = { bytes: groessen.get(url) || 0, karten: [id] }
        geaendert++
        continue
      }
      if (!(vorrat[url].karten || []).includes(id)) {
        vorrat[url].karten = [...new Set([...(vorrat[url].karten || []), id])]
        geaendert++
      }
      if (vorrat[url].fehlt) { delete vorrat[url].fehlt; geaendert++ }
    }
    summe.fehlgeschlagen += geteiltFehlt
    // Vollstaendig heisst beides: die eigenen Dateien UND die geteilten. Eine
    // Karte, die nur ihre eigenen bekommen hat, wird von der naechsten Pruefung
    // wieder als fehlend gemeldet, und sie hier zu zaehlen waere eine Zusage,
    // die der naechste Weltstart widerruft.
    //
    // UND ES WIRD NACHGESEHEN, NICHT GEGLAUBT (stre-T-146). "Kein Fehlschlag"
    // erfuellte auch ein Ergebnis voller Nullen: bei ausgefallenem Speicher und
    // bei einem Eintrag ohne jede Adresse. Beide zaehlten als wiederhergestellt,
    // und der Kunde las eine Erfolgsmeldung fuer eine Karte ohne Datei. Eine
    // Karte ohne Adressen bleibt unvollstaendig, wie in `pruefeVorrat`.
    const eigene = e.urls || []
    const liegt = (eigene.length + geteilt.length) > 0
      && (!eigene.length || await offlineGehalten(eigene))
    if (liegt && !r.fehlgeschlagen && !geteiltFehlt) summe.karten++
  }
  // MO-218: Geheilt wird von jedem Spielleiter, der Speicher liegt je Browser.
  // Nur die Welteinstellung braucht das Recht. Was deshalb ohne Eintrag bleibt,
  // deckt `verwaisteLoesen` ueber die Zusage der Karte, und gelesen wird es
  // nach einem Neustart ueber die Summe im Browservermerk.
  if (geaendert && offlineSchreibrecht()) await schreibGeteilt(vorrat)
  // Geheilt heisst gehalten: auch diesen Stand merkt sich der Browser (stre-T-1081).
  // Ohne Recht fehlt der Welteintrag, die Summe merkt dann dieser Browser.
  await merkeGehalten(gehaltenGesehen, !offlineSchreibrecht())
  return summe
}

/**
 * Zusagen loesen, deren Karte es in dieser Welt nicht mehr gibt.
 *
 * WARUM DAS NOETIG IST
 *
 * Die Zusagenliste ist eine zweite Buchfuehrung neben dem Installationsvermerk,
 * und sie kannte dieselbe Schwaeche: sie erinnerte sich an eine Zusage, statt
 * nachzusehen, ob die Karte noch da ist. Loescht die Spielleitung einen
 * Szenenordner, fragt der naechste Weltstart, ob 22 MB fuer Karten nachgeladen
 * werden sollen, die es nicht mehr gibt.
 *
 * GEMESSEN am 03.09.2026 in der V13-Streaming-Welt: 2 Zusagen, beide aus
 * `beneos_bm_0005_cos_the_death_house`, dessen 21 Szenen alle geloescht waren.
 * Der Weltstart fragte trotzdem.
 *
 * ZWEI ZEUGEN, UND BEIDE MUESSEN SCHWEIGEN.
 *
 * 1. Keine Szene der Welt traegt eine Adresse dieser Karte.
 * 2. Der Installationsvermerk meldet `verschwunden` oder `keine`.
 *
 * Meldet der Vermerk `unbekannt`, `teilweise` oder `vollstaendig`, bleibt die
 * Zusage stehen. Das ist dieselbe Bremse wie beim Raeumen des Vermerks: ein
 * Altbestand ohne Szenenkennungen darf nicht schlagartig seinen Vorrat
 * verlieren, nur weil wir es nicht besser wissen.
 *
 * Dieselben vier Schranken wie dort, aus denselben Gruenden.
 *
 * Betreiberentscheidung vom 03.09.2026: geloest wird, nicht nur geschwiegen.
 * Das Kontingent wird beim Tor frei. Der Preis steht: wer die Szene spaeter
 * zurueckholt, muss neu zusagen und neu laden.
 *
 * @returns {Promise<{geprueft: number, geloest: string[], bytes: number, grund: string}>}
 */
export async function zusagenOhneSzene() {
  const nichts = (grund) => ({ geprueft: 0, geloest: [], bytes: 0, grund })
  try {
    if (!game?.ready) return nichts("Welt nicht bereit")
    if (!game.scenes?.size) return nichts("keine Szenen geladen")
    if (!game.user?.isGM) return nichts("nicht die Spielleitung")
  } catch (_e) { return nichts("Spielzustand nicht lesbar") }

  const liste = alleKarten()
  if (!liste.length) return { geprueft: 0, geloest: [], bytes: 0, grund: "nichts zugesagt" }

  const index = geteilterIndex()
  const weg = []
  for (const e of liste) {
    if (szenenDerKarte(e, index).length) continue
    const zustand = BeneosInstallState.weltbefund(e.release).zustand
    if (zustand !== "verschwunden" && zustand !== "keine") continue
    weg.push(e)
  }
  if (!weg.length) return { geprueft: liste.length, geloest: [], bytes: 0, grund: "nichts verwaist" }

  const geloest = []
  let bytes = 0
  for (const e of weg) {
    const r = await karteLoesen(e.release, e.variant, e.karte)
    if (!r?.ok) continue
    geloest.push(String(e.name || e.karte))
    bytes += Number(e.bytes) || 0
  }
  if (geloest.length) {
    console.log(`Beneos Stream | ${geloest.length} Zusage(n) geloest, deren Karte es nicht mehr gibt: `
      + `${geloest.join(", ")} (${Math.round(bytes / 1048576)} MB frei)`)
  }
  return { geprueft: liste.length, geloest, bytes, grund: "" }
}

/**
 * Der ganze Ablauf beim Weltstart, in der Reihenfolge, die er haben muss.
 *
 * Erst die Uhr, dann der Verfall, dann die Pruefung. Die Reihenfolge ist
 * nicht beliebig: wer erst prueft und dann verfallen laesst, meldet dem Kunden
 * einen Schaden, den anschliessend eine Regel erzeugt haette.
 *
 * Gemeldet wird nur, was den Kunden angeht. Ein vollstaendiger Vorrat
 * erscheint im Protokoll und sonst nirgends; eine Meldung bei jedem Weltstart
 * waere nach der dritten Woche Rauschen.
 */
export async function beimWeltstart({ berechtigt }) {
  if (!streamEnabled()) return { uebersprungen: "kein-streaming" }

  // Der Abgleich steht VOR jedem Abbruch, und das ist der ganze Punkt: eine
  // leere Zusagenliste ist genau die Lage, in der verwaiste Dauerstempel
  // liegenbleiben. Stuende er weiter unten, faende er sie nie.
  // Vier Abgleiche, und ihre Reihenfolge ist bindend.
  //
  // Zuerst die gehaltenen Kreaturen zugesagter Karten, die keinen Eintrag im
  // Vorrat haben (MO-194). Danach liefe `verwaisteLoesen`, und das naehme
  // ihnen den Dauerstempel. Ist der Vorrat nicht speicherbar, decken sie dort
  // ueber `deckung`.
  const kreaturen = await kreaturenAbgleichen()
  if (kreaturen.eingetragen && kreaturen.gespeichert) {
    console.log(`Beneos Stream | Offline-Vorrat: ${kreaturen.eingetragen} gehaltene Kreatur(en) nachgetragen`)
  } else if (kreaturen.eingetragen) {
    console.warn(`Beneos Stream | Offline-Vorrat: ${kreaturen.eingetragen} gehaltene Kreatur(en) nicht eingetragen, `
      + "Gemeinschaftsvorrat nicht speicherbar; sie bleiben gehalten, der naechste Weltstart versucht es wieder")
  }
  // Zuerst die toten Eintraege des Gemeinschaftsvorrats: sie gelten sonst als
  // Deckung, und der zweite Schritt rechnete mit einer falschen.
  const waisen = await geteilteWaisen()
  // Dann die gehaltenen Dateien ohne Zusage.
  const verwaist = await verwaisteLoesen({ zusatzVorrat: kreaturen.deckung })
  // Zuletzt die Gegenrichtung, Eintrag ohne Datei. Er steht hinten, weil sein
  // Sicherheitsnetz darauf baut, dass der Speicher gerade angefasst wurde und
  // ein Ausfall deshalb bekannt ist. Siehe `geteilteLuecken`.
  const luecken = await geteilteLuecken()

  // Und zuletzt die Gegenrichtung zum Vermerk: eine Zusage, deren Karte die
  // Welt nicht mehr kennt. Sie steht VOR der Pruefung, sonst meldete die
  // Pruefung genau die Karten als fehlend, die gleich darauf geloest werden.
  const verwaisteZusagen = await zusagenOhneSzene()

  if (!alleKarten().length) {
    // Nichts zugesagt, nichts zu pruefen. Die Uhr laeuft trotzdem mit, damit
    // sie nicht bei der ersten Zusage schon abgelaufen ist.
    if (berechtigt) await berechtigungGesehen()
    return { uebersprungen: "nichts-zugesagt", waisen, verwaist, luecken, verwaisteZusagen }
  }

  if (berechtigt) await berechtigungGesehen()

  // In einer Download-Welt bleibt der Bestand stehen (Betreiberentscheid
  // 17.12.2026, stre-T-056 Teil D): kein Verfall, keine Pruefung, also auch
  // kein Dialog "Fetch now", der nichts holen koennte. Die Abgleiche oben
  // laufen trotzdem, sie raeumen nur auf. Die Uhr laeuft mit, damit eine Welt,
  // die zurueck auf Stream schaltet, nicht sofort verfaellt.
  if (offlineVorratAus()) {
    console.log(`Beneos Stream | Offline-Vorrat: Download-Betrieb, ${alleKarten().length} Zusage(n) `
      + `stehen gelassen, keine Pruefung`)
    return { uebersprungen: "download-welt", waisen, verwaist, luecken, verwaisteZusagen }
  }

  // Vor dem Verfall, damit er mit dem nachgeprueften Merkmal laeuft (stre-T-1263).
  await kaeufeNachpruefen()

  const frist = verfallsstand()
  let verfallGescheitert = false
  if (frist.abgelaufen) {
    const v = await vorratVerfallen()
    // Zwei Saetze, weil sie zwei verschiedene Dinge melden. "verfallen: 0
    // Karten" liest sich wie ein Verfall und wuerde jede Fehlersuche in die
    // falsche Richtung schicken.
    if (v.grund === "nicht-gespeichert") {
      // Nichts ist gefallen, alles liegt noch. Die Pruefung laeuft also wie
      // gewohnt weiter, und der Verfall kommt beim naechsten Weltstart wieder
      // dran (MO-164). Diese Zeile ERSETZT die beiden unten: "nichts
      // verfallen" stimmte hier nicht, denn `behalten` zaehlt dann auch die
      // gemieteten Karten.
      console.warn("Beneos Stream | Offline-Vorrat sollte verfallen, das Verzeichnis liess sich nicht speichern; "
        + "nichts freigegeben, naechster Versuch beim naechsten Weltstart")
      verfallGescheitert = true
    } else console.log(v.gefallen > 0
      ? `Beneos Stream | Offline-Vorrat verfallen: ${v.gefallen} Karten, `
        + `${v.behalten} gekaufte behalten, `
        + `seit ${VERFALL_TAGE} Tagen keine gueltige Berechtigung`
      : `Beneos Stream | Frist abgelaufen, nichts verfallen: alle ${v.behalten} `
        + `Karten sind gekauft und haengen an keiner Mitgliedschaft`)
    // Nur abbrechen, wenn wirklich etwas gefallen ist. Wer ausschliesslich
    // Gekauftes haelt, verliert nichts und braucht trotzdem seine Pruefung;
    // ohne diese Bedingung bekaeme er sie nach Fristablauf nie wieder.
    if (v.gefallen > 0) return { verfallen: v.gefallen, behalten: v.behalten, frist, waisen, verwaist, luecken, verwaisteZusagen }
  }

  const stand = await pruefeVorrat()
  const vorrat = vorratsstand()
  if (stand.unbestimmt) {
    console.log(`Beneos Stream | Offline-Vorrat nicht feststellbar (${stand.grund}), `
      + `${stand.zugesagt} Karten zugesagt`)
  } else {
    console.log(`Beneos Stream | Offline-Vorrat: ${stand.vollstaendig} von ${stand.zugesagt} Karten `
      + `vollstaendig, ${Math.round(vorrat.bytes / 1048576)} MB zugesagt, `
      + (frist.nie ? "Frist laeuft noch nicht" : `noch ${frist.tageOffen} Tage`))
  }

  // Die Frage nach der Holbarkeit wird HIER beantwortet und nicht erst nach
  // dem Klick. Der Melder bekommt sie fertig geliefert.
  const heilbar = await heilbarkeit(stand)

  const bericht = { stand, heilbar, frist, vorrat, waisen, verwaist, luecken, verwaisteZusagen }
  if (verfallGescheitert) bericht.verfallGescheitert = true
  return bericht
}

// ---- Was der Kunde davon sieht ----------------------------------------

const DialogV2 = () => foundry.applications?.api?.DialogV2

function localize(key, fallback) {
  try { const t = game.i18n.localize(key); return (t && t !== key) ? t : fallback }
  catch (_) { return fallback }
}

/**
 * Der Hinweis zur gesperrten Zusage in einer Download-Welt, als Ersatztext zu
 * `BENEOS.Stream.Offline.DownloadWorld` (stre-T-056 Teil D, Langform nach
 * Betreiberentscheid 17.12.2026). Einmal hier, damit Szene, Ordner und
 * Release-Kachel denselben Satz zeigen.
 */
export const DOWNLOAD_WELT_TEXT = "This world installs scenes as files, so maps cannot be kept offline here. "
  + "Reinstall streamed scenes in this world to have them on your computer."

/**
 * Fehlende Karten melden, und zwar mit Namen.
 *
 * "Drei Karten fehlen" ist eine Auskunft, mit der niemand etwas anfangen kann.
 * Erst die Namen sagen dem Spielleiter, ob es die Karten des naechsten Abends
 * betrifft oder etwas, das er ohnehin nicht mehr braucht.
 */
export async function meldeFehlendenVorrat(bericht) {
  const alleFehlend = bericht?.stand?.fehlend || []

  // GEFRAGT WIRD NUR, WAS AUCH GEHT.
  //
  // Betreiberdirektive vom 03.09.2026, woertlich: "wenn Prompts kommen, dann
  // auch nur wirklich, wenn etwas zu tun ist, um dann nicht im Nachgang nach
  // der Meldung zu sagen, geht doch nicht."
  //
  // Drei Ausgaenge statt einem:
  //   nichts fehlt          stumm, wie bisher
  //   nichts holbar         EINE Meldung mit dem Grund, kein Dialog
  //   etwas holbar          Dialog, aber nur ueber das Holbare
  const heilbar = bericht?.heilbar || { holbar: alleFehlend, gesperrt: [], grund: "", bytesHolbar: 0 }
  if (!alleFehlend.length && !heilbar.gesperrt.length) return false

  const fehlend = heilbar.holbar || []
  if (!fehlend.length) {
    meldeSperre(heilbar.grund)
    return false
  }

  const D = DialogV2()
  // Aufgabe 159: der Szenenname allein sagt bei aelteren Releases nichts. Der
  // Ordner und das Release sagen, worum es geht.
  const beschrifte = (e) => {
    const name = String(e.name || e.karte || "")
    const teile = []
    try {
      // DER ORDNER DIESER KARTE, NICHT IRGENDEINER DES RELEASE.
      //
      // Die erste Fassung nahm den Ordner der ersten lebenden Szene des
      // Release. Gemessen am 03.09.2026 auf V14 stand dann da:
      // "Overview Exterior - DH (1F, ...)". "1F" ist ein anderer Ort desselben
      // Hauses und hat mit dieser Karte nichts zu tun. Ein falscher Ordner ist
      // schlechter als gar keiner, denn er schickt die Suche in die Irre.
      //
      // Deshalb wird die Szene ueber die Adressen gesucht: nur eine Szene, die
      // eine Datei DIESER Karte zeichnet, darf ihren Ordner beisteuern.
      const meine = new Set(e.urls || [])
      const szenen = szenenZuRelease(e.release, e.variant) || []
      let ordner = ""
      for (const s of szenen) {
        const adressen = streamAdressenVon(s) || []
        if (!adressen.some(u => meine.has(u))) continue
        ordner = String(s?.folder?.name || "")
        if (ordner) break
      }
      // Traegt der Ordner denselben Namen wie die Karte, sagt er nichts dazu.
      // "Blinsky's Toy Shop (Blinsky's Toy Shop, ...)" ist keine Auskunft.
      if (ordner && ordner !== name) teile.push(ordner)
    } catch (_e) { /* ohne Ordner */ }
    const rel = String(e.displayName || anzeigename(e.release) || "")
    if (rel && !teile.includes(rel)) teile.push(rel)
    return teile.length ? `${name} (${teile.join(", ")})` : name
  }
  const namen = fehlend.slice(0, 8).map(e => foundry.utils.escapeHTML(beschrifte(e))).join(", ")
  const rest = fehlend.length > 8 ? ` and ${fehlend.length - 8} more` : ""
  const mb = Math.round((heilbar.bytesHolbar || 0) / 1048576)

  const text = `<p>${localize("BENEOS.Stream.Offline.MissingIntro",
      "Some of your offline maps are no longer in this browser's storage.")}</p>`
    + `<p><strong>${namen}${rest}</strong></p>`
    + `<p>${localize("BENEOS.Stream.Offline.MissingWhy",
      "This usually happens when browser data was cleared, or when the world is opened "
      + "from a different address than before. Your membership is unaffected.")}</p>`
    + `<p>${localize("BENEOS.Stream.Offline.MissingAsk",
      "Fetch them again now?")} (${mb} MB)</p>`

  if (!D) {
    ui.notifications?.warn(`Beneos: ${fehlend.length} offline map(s) missing from browser storage.`)
    return false
  }
  // Beneos-Dialogstil und kein Icon neben den Knoepfen (stre-T-868, stream-dialog.mjs).
  dialogStil()
  const ja = await D.confirm({
    classes: BESTAETIGUNG,
    window: { title: localize("BENEOS.Stream.Offline.MissingTitle", "Offline maps are missing") },
    content: `<div class="${INHALT}">${text}</div>`,
    yes: knopf({ label: localize("BENEOS.Stream.Offline.FetchNow", "Fetch now"), default: true }),
    no: knopf({ label: localize("BENEOS.Stream.Offline.Later", "Later"), default: false }),
    rejectClose: false,
  }).catch(() => false)
  if (ja !== true) return false

  ui.notifications?.info(localize("BENEOS.Stream.Offline.Fetching", "Fetching your offline maps..."))
  const summe = await vorratHeilen(fehlend)
  meldeHeilung(summe, alleFehlend.length, heilbar)
  return true
}

/**
 * Sagen, warum gar nichts geholt wird. Fuer beide Wege, den Weltstart und den
 * Knopf "Fetch now" (Kalt-Review stre-T-146: der Knopf meldete bei fehlender
 * Verbindung nur eine Zahl).
 *
 * @param {string} grund aus `heilbarkeit`
 * @returns {boolean} ob es fuer diesen Grund einen Satz gab
 */
export function meldeSperre(grund) {
  const text = {
    "speicher-aus":    localize("BENEOS.Stream.Offline.BlockedStorage",
      "Beneos: your browser storage is unavailable right now, so your offline maps cannot be checked or fetched."),
    "keine-verbindung": localize("BENEOS.Stream.Offline.BlockedOffline",
      "Beneos: some offline maps are missing, but there is no connection to fetch them right now."),
    "kontingent-voll": localize("BENEOS.Stream.Offline.BlockedQuota",
      "Beneos: some offline maps are missing and your offline storage is full. Free some space to fetch them again."),
  }[grund]
  if (text) ui.notifications?.warn(text)
  return Boolean(text)
}

/**
 * Dem Kunden sagen, was das Heilen gebracht hat. Ein Satz fuer beide Wege, den
 * Dialog beim Weltstart und den Knopf "Fetch now" im Offline-Fenster.
 *
 * EIN ERFOLG WIRD NUR GEMELDET, WENN ER EINER WAR (stre-T-146). Vorher stand
 * "restored" auch dann da, wenn keine einzige Datei lag: bei ausgefallenem
 * Speicher, und bei Karten ohne Adressen. Der Knopf im Fenster meldete
 * ausserdem nie einen Fehlschlag, nur die Zahl.
 *
 * Der Deckel bekommt seinen eigenen Satz. "konnte nicht geholt werden" waere
 * dort eine Ausrede: das Kontingent ist voll, und das kann der Kunde aendern.
 * Dasselbe gilt fuer den Speicher, dessen Ursache im Browser liegt.
 *
 * Gesamt ist die Zahl ALLER fehlenden Karten, auch der, die `heilbarkeit`
 * gar nicht angeboten hat. Deren Grund kommt mit `heilbar` herein, sonst hiesse
 * es "restored" bei vollem Kontingent und einer weiter fehlenden Karte.
 *
 * @param {object} summe Ergebnis von `vorratHeilen`
 * @param {number} gesamt wie viele Karten fehlten
 * @param {object} [heilbar] Ergebnis von `heilbarkeit`
 */
export function meldeHeilung(summe, gesamt, heilbar) {
  const done = Number(summe?.karten) || 0
  const total = Number(gesamt) || 0
  const deckel = summe?.deckelErreicht || heilbar?.grund === "kontingent-voll"
  const speicherAus = summe?.speicherAus || heilbar?.grund === "speicher-aus"
  if (deckel) {
    ui.notifications?.warn(game.i18n.format("BENEOS.Stream.Offline.RestoredQuota", { done, total })
      || `Beneos: ${done} of ${total} map(s) restored, your offline storage is full.`)
  } else if (speicherAus && !done) {
    // Lag schon eine Karte, als der Speicher ausfiel, nennt der Satz unten
    // die Zahl. "cannot be fetched" stimmte fuer sie nicht (Kalt-Review).
    ui.notifications?.warn(game.i18n.localize("BENEOS.Stream.Offline.BlockedStorage")
      || "Beneos: your browser storage is unavailable right now, so your offline maps cannot be checked or fetched.")
  } else if (summe?.fehlgeschlagen) {
    ui.notifications?.warn(game.i18n.format("BENEOS.Stream.Offline.RestoredPartly",
      { done, total, failed: summe.fehlgeschlagen })
      || `Beneos: ${done} of ${total} map(s) restored, ${summe.fehlgeschlagen} file(s) could not be fetched.`)
  } else if (done < total) {
    // Kein Dateifehlschlag und trotzdem nicht alles: Karten, zu denen keine
    // Adresse aufloest. "0 file(s) could not be fetched" waere hier falsch.
    ui.notifications?.warn(game.i18n.format("BENEOS.Stream.Offline.RestoredSome", { done, total })
      || `Beneos: ${done} of ${total} map(s) restored, the others could not be fetched.`)
  } else {
    ui.notifications?.info(game.i18n.format("BENEOS.Stream.Offline.RestoredAll", { done })
      || `Beneos: ${done} offline map(s) restored.`)
  }
}

/** Der Verfall wird gemeldet, nicht stillschweigend vollzogen. */
export async function meldeVerfall(anzahl) {
  ui.notifications?.warn(game.i18n.format("BENEOS.Stream.Offline.Expired",
    { count: anzahl, days: VERFALL_TAGE })
    || `Beneos: ${anzahl} offline map(s) expired after ${VERFALL_TAGE} days without a `
     + `membership check. Open this world while online to keep them next time.`)
  return true
}

/** So oft wird eine gekaufte Karte nachgefragt, und so viele je Weltstart. */
const KAUF_PRUEF_TAGE = 7
const KAUF_PRUEF_JE_START = 20
/** Nach `permanent: false` schreibt das Tor, sein Speicher nimmt etwa einen Schreibvorgang je Sekunde. */
const TOR_SCHREIBPAUSE_MS = 1200
/** Der Weltstart wartet auf den Lauf. Nach dieser Zeit ist Schluss, der Rest kommt beim naechsten Start. */
const KAUF_PRUEF_FRIST_MS = 15000

/**
 * Gekaufte Karten beim Weltstart beim Tor nachpruefen (stre-T-1263).
 *
 * `permanent` nimmt eine Karte vom Verfall aus und wurde nie wieder gefragt:
 * nach einem verlorenen Kauf blieb die lokale Kopie ohne Ende nutzbar.
 *
 * Jede unklare Antwort aendert am Kauf nichts und wird nur als Versuch vermerkt
 * (`kaufVersuch`), damit die Karte hinter die ungefragten rueckt. Kein Netz,
 * Zeitablauf und 5xx beenden den Lauf. Geloest wird nur bei `not-entitled` und
 * wenn eine Gegenfrage zeigt, dass der Schluessel selbst gilt: ein
 * zurueckgezogener Weltschluessel loescht so nie einen Kauf.
 *
 * Ohne Schreibrecht (MO-209) kein Abruf: das Ergebnis liesse sich nicht speichern.
 */
export async function kaeufeNachpruefen() {
  if (!offlineSchreibrecht()) return { uebersprungen: "kein-schreibrecht" }
  if (!binGewaehlt()) return { uebersprungen: "anderer-prueft" }
  const jetzt = Date.now()
  const frisch = (t) => jetzt - t >= 0 && jetzt - t < KAUF_PRUEF_TAGE * TAG_MS
  const bis = jetzt + KAUF_PRUEF_FRIST_MS
  const grenze = () => AbortSignal.timeout(Math.max(1, bis - Date.now()))
  const blick = (e) => Math.max(Number(e.kaufGeprueft) || 0, Number(e.kaufVersuch) || 0)
  const faellig = alleKarten()
    .filter((e) => e.permanent === true && !frisch(Number(e.kaufGeprueft)))
    .sort((a, b) => blick(a) - blick(b))
    .slice(0, KAUF_PRUEF_JE_START)

  const merkmale = new Map()
  const zuLoesen = []
  const versucht = []
  const ausgefallen = (a) => !a.status || a.status >= 500
  let torSagtJa = false
  for (const [i, e] of faellig.entries()) {
    const id = karteId(e.release, e.variant, e.karte)
    // Waehrend des Laufs geloest: der POST buchte sie beim Tor neu.
    if (!lies()[id]) continue
    if (Date.now() >= bis) break
    const a = await torFragen(kartenWeg(e.release, e.variant, e.karte), "POST", grenze())
    // Zusage oder volles Kontingent: die Berechtigung steht.
    if (a.ok || (a.status === 409 && a.inhalt?.reason === "quota")) torSagtJa = true
    if (a.ok && a.inhalt?.permanent === true) {
      merkmale.set(id, true)
    } else if (a.ok && a.inhalt?.permanent === false) {
      merkmale.set(id, false)
      if (i < faellig.length - 1) await new Promise((fertig) => setTimeout(fertig, TOR_SCHREIBPAUSE_MS))
    } else if (a.status === 409 && a.inhalt?.reason === "quota") {
      // Im Tor nicht gebucht, also verfaellt sie wie jede gemietete Karte.
      merkmale.set(id, false)
    } else if (a.status === 403 && a.inhalt?.error === "not-entitled") {
      const stand = await torFragen("", "GET", grenze())
      // Der Stand des Tors traegt kein `ok`, nur Zahlen und die Kartenliste.
      if (stand.status === 200 && Array.isArray(stand.inhalt?.maps)) {
        zuLoesen.push(e)
      } else {
        console.warn("Beneos Stream | Kaufpruefung: Schluessel nicht bestaetigt, nichts geaendert")
        versucht.push(id)
        if (ausgefallen(stand)) break
      }
    } else {
      versucht.push(id)
      if (ausgefallen(a)) break
    }
  }

  // Der Verfall kommt gleich danach. War die Verbindung beim Weltstart noch
  // unbekannt, fiele eine eben bestaetigte Karte sonst im selben Start.
  if (torSagtJa) await berechtigungGesehen()

  // Frisch gelesen: waehrend der Abrufe kann eine Karte dazugekommen oder
  // gegangen sein.
  const alle = { ...lies() }
  let bestaetigt = 0
  let gemietet = 0
  for (const [id, permanent] of merkmale) {
    if (!alle[id]) continue
    alle[id] = { ...alle[id], permanent, kaufGeprueft: jetzt }
    if (permanent) bestaetigt++
    else gemietet++
  }
  let vermerkt = 0
  for (const id of versucht) {
    if (!alle[id]) continue
    alle[id] = { ...alle[id], kaufVersuch: jetzt }
    vermerkt++
  }
  // Erst speichern, dann loesen (MO-164).
  if (bestaetigt + gemietet + vermerkt > 0 && !(await schreib(alle))) return { uebersprungen: "nicht-gespeichert" }
  let geloest = 0
  for (const e of zuLoesen) {
    if ((await karteLoesen(e.release, e.variant, e.karte)).ok) geloest++
  }
  if (gemietet || geloest) {
    console.log(`Beneos Stream | Kaufpruefung: ${bestaetigt} bestaetigt, ${gemietet} jetzt gemietet, ${geloest} geloest`)
  }
  return { bestaetigt, gemietet, geloest }
}

/**
 * Die Zusagen fallen lassen, weil die Frist abgelaufen ist.
 *
 * GEKAUFTES BLEIBT.
 *
 * Die Frist misst eine Mitgliedschaft, und ein Kauf haengt an keiner. Das Tor
 * sagt das bei jeder Zusage in einem Wort (`permanent`), und seit dieser
 * Auskunft wird sie im Verzeichnis mitgefuehrt. Ein Kaeufer, dem sein Vorrat
 * nach vierzehn Tagen ohne Verbindung wegbricht, hat dieselbe Karte zweimal
 * bezahlt: einmal mit Geld und einmal mit der Leitung.
 *
 * Bei den anderen wird das Verzeichnis GELEERT, nicht nur der Speicher
 * freigegeben. Sonst meldete die naechste Pruefung lauter fehlende Karten und
 * behauptete einen Schaden, wo eine Regel gegriffen hat.
 *
 * Alte Eintraege ohne das Feld gelten als gemietet und verfallen. Das ist die
 * vorsichtige Richtung: wer wirklich gekauft hat, holt die Karte beim
 * naechsten Mal wieder und traegt danach das Merkmal.
 */
export async function vorratVerfallen() {
  const liste = alleKarten()
  const bleibt = {}
  const gefalleneIds = []
  let gefallen = 0
  const fallen = []
  for (const e of liste) {
    const id = karteId(e.release, e.variant, e.karte)
    if (e.permanent === true) { bleibt[id] = e; continue }
    fallen.push(e)
    gefalleneIds.push(id)
  }
  // Erst speichern, dann freigeben (MO-164). Scheitert das Speichern, faellt
  // nichts: die Karten bleiben gehalten, und der naechste Weltstart versucht
  // den Verfall erneut. Sonst laege der Vorrat frei, das Verzeichnis hielte
  // ihn weiter, und jeder Start meldete denselben Verfall noch einmal.
  // Faellt nichts, weil alle Karten gekauft sind, gibt es nichts zu speichern:
  // ein gescheitertes Schreiben des unveraenderten Verzeichnisses ist dann
  // kein gescheiterter Verfall und meldet keinen.
  if (fallen.length && !(await schreib(bleibt))) {
    return { gefallen: 0, behalten: liste.length, geteilt: { freigegeben: 0, bytes: 0 }, grund: "nicht-gespeichert" }
  }
  for (const e of fallen) {
    try { await offlineFreigeben(e.urls || []) } catch (_) { /* weiter */ }
    gefallen++
  }
  // Die verfallenen Karten aus dem Gemeinschaftsvorrat austragen. Bleibt eine
  // gekaufte Karte, bleiben auch ihre Symbole; erst wenn keine Karte mehr auf
  // eine geteilte Datei zeigt, geht sie. Ohne diesen Schritt lagen 13,85 MB
  // Symbole unbegrenzt im Speicher eines Kunden, der gar nichts mehr haelt.
  const geteilt = gefalleneIds.length ? await geteiltAustragen(gefalleneIds) : { freigegeben: 0, bytes: 0 }
  return { gefallen, behalten: liste.length - gefallen, geteilt }
}
