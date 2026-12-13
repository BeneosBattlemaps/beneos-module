/**
 * stream-felderheilen.mjs - der Startlauf, der gespeicherte Adressfelder der
 * Welt schluesselfrei macht (stre-T-825).
 *
 * WARUM. Das Schreibnetz (`stream-leinwand.mjs`, `installStreamLeinwand`)
 * faltet jede Toradresse mit Schluessel, bevor ein Dokument gespeichert wird.
 * Was vor dem Netz gespeichert wurde, steht bis zum naechsten Speichern mit dem
 * Schluessel auf der Platte und geht so in jede Kopie der Welt. Die Startlaeufe
 * davor fassen HTML (`altseitenUmstellen`), die eigenen Flags
 * (`flaggenUmstellen`), die Flags der fremden Leser (`fremdflaggenFalten`) und
 * das Register an, nicht aber die einfachen Adressfelder: Akteursbild,
 * Prototyp-Token, Szenenhintergrund, Kacheln, Token, Notizen, Klaenge,
 * Playlist-Klaenge, Stufen. Gemessen am 04.12.2026 in Kopien der Pruefwelten:
 * 251 solche Stellen, alle zuletzt geaendert vor dem Netz oder vor dem letzten
 * Weltstart (Aufgabenordner stre-t825).
 *
 * WAS ER TUT. Je Dokument der Weltsammlungen (`weltSammlungen`) rechnet er aus
 * der rohen Quelle `_source` die Teilaenderung, mit DERSELBEN Regel wie das
 * Netz beim Anlegen (`heilRechner`): die Adressfelder der Art, die eigenen
 * Flags und die der geprueften fremden Leser, dazu je eingebettete Liste nur
 * die geaenderten Elemente. Geschrieben wird nur, was sich aendert: die
 * eigenen Felder ueber `update`, die eingebetteten Elemente ueber
 * `updateEmbeddedDocuments`, beides also durch das Netz. Eine schluesselfreie
 * Adresse, ein fremder Host und ein lokaler Pfad bleiben bytegleich.
 *
 * MERKER JE FASSUNG, NICHT JA ODER NEIN. Der Plan-Review von stre-T-686 hat
 * eine reine Weltmarke verworfen: eine aeltere Fassung nach einem Rueckstufen
 * schreibt die Toradresse zurueck, und eine Marke "erledigt" liesse das fuer
 * immer stehen. Dieser Merker haelt die Modulfassung, unter der der Lauf
 * fehlerfrei durchlief; jede andere Fassung laeuft einmal neu.
 * GRENZE (Kalt-Review stre-T-825, W3): wer zurueck- und danach wieder auf
 * DIESELBE Fassung hochstuft, findet den Merker gesetzt; was die aeltere
 * Fassung dazwischen geschrieben hat, faltet erst das Netz beim naechsten
 * Speichern oder der Lauf der naechsten Fassung. Ein Vollscan bei jedem Start
 * wie in `fremdflaggenFalten` schloesse das, kostete aber jeden Weltstart
 * (stre-T-807); der Auftrag verlangt den Merker gegen Wiederholung.
 *
 * SCHEIBEN BIS ZUM ENDE (Auftrag AY-15:14:56). Bis dahin heilte ein Start nur,
 * was in 3000 ms passte, und gemessen in der Pruefwelt (stre-T-807) waren das
 * 9 bis 29 Dokumente: 27 Starts fuer 360 Dokumente, also rund n/13 Starts, und
 * bis dahin trug jede Kopie der Welt den Schluessel. Jetzt laeuft der Lauf in
 * Scheiben zu `BUDGET_MS` bis zum Ende der Sammlungen. Nach jeder Scheibe
 * schreibt er die Fortsetzung in den Merker, als Sammlung und Kennung des
 * naechsten Dokuments (nicht als Position: ein zwischen zwei Starts geloeschtes
 * Dokument verschoebe sie, Kalt-Review W1), loest den Riegel und wartet
 * `PAUSE_MS`. Bricht die Welt in der Pause ab, setzt der naechste Start an der
 * Fortsetzung an. Erst am Ende setzt er die Fassung.
 *
 * DER WELTSTART WARTET NICHT. `felderHeilenStarten` stoesst den Lauf an und
 * kehrt zurueck; der Streammodus danach (`ensureStreamKey`) laeuft nicht erst
 * nach Minuten an. Innerhalb einer Scheibe gibt der Lauf den Haupt-Thread nach
 * `FREIGABE_MS` frei, auch ohne Fund: ein Durchgang ohne Fund lief sonst ganz
 * synchron (Start 2 der Messung: rund 3 s).
 *
 * DER ADRESSNACHZUG HAT VORRANG (Plan-Review P1). Den Riegel nimmt der Lauf
 * erst beim ersten Fund einer Scheibe, unter dem Zweck des Ruecklaufs, wie
 * `flaggenUmstellen`, und loest ihn vor jeder Pause. Ein Nachzug, der auf den
 * Ruecklauf wartet (`nachzugRiegelNehmenNachRuecklauf`), sieht alle 2000 ms
 * nach; die Pause ist laenger, also findet er den Riegel darin frei. Der Lauf
 * trifft danach auf den besetzten Riegel und WARTET (stre-T-859), bis er nicht
 * mehr besetzt ist, in Schritten von `PAUSE_MS` auf derselben Wartefunktion
 * wie der Nachzug (`riegelAbwarten`), hoechstens die Riegelfrist. Danach setzt
 * er in derselben Sitzung fort. Bis dahin hielt er an und setzte erst beim
 * naechsten Start fort; eine Marke, die ein Neuladen liegen liess, schob die
 * Heilung so eine ganze Sitzung weiter (RG-60, stre-T-068 B1). Ist die Frist
 * um und der Riegel noch besetzt, haelt er wie bisher mit `riegel` an.
 *
 * ZWEI SPIELLEITUNGEN TEILEN SICH DEN FORTSCHRITT (stre-T-859). Geschrieben
 * wird nur unter dem Riegel, und die Fortsetzung steht vor jedem Loesen im
 * Merker. Nach jeder Pause und jedem Warten liest der Lauf deshalb den Merker
 * neu und setzt an der Fortsetzung an, die dort steht, auch wenn die andere
 * Leitung sie geschrieben hat; hat sie die Fassung schon gesetzt, endet er mit
 * `erledigt`. So laeuft keine Scheibe doppelt.
 *
 * GRENZEN. Kompendien fasst er nicht an: sie zu laden kostet Zeit, und beim
 * Importieren faltet das Netz. HTML und das `src` einer Bildseite bleiben bei
 * `altseitenUmstellen`. Ein Fehler wird mit Art, Kennung und maskiertem Text
 * gemeldet (B1 der Messung: ohne Text war die Ursache nicht zu finden); jede
 * Toradresse der Zone darin wird `-`, der Schluessel ebenso.
 *
 * KLAENGE KOENNEN EINMAL NEU STARTEN (Leseprobe Foundry 13.351, stre-T-825).
 * Der Lauf liegt NICHT vor dem ersten Abspielen. `Game#setupGame` startet
 * `playlists.initialize()` und zeichnet die Szene samt Umgebungsklaengen, beides
 * vor `Hooks.callAll("ready")` (client/game.mjs:750, 771, 787); dieser Lauf
 * haengt an `ready`. Aendert er `path`, stoppt jeder verbundene Client den Klang
 * und legt ihn neu an (PlaylistSound `_onUpdate`, documents/playlist-sound.mjs:
 * 219-222; AmbientSound canvas/placeables/sound.mjs:418-421), ein spielender
 * Playlist-Klang setzt danach per `sync()` neu ein. Sichtbar wird das, wenn die
 * Spielleitung mitten in einer Sitzung neu laedt, waehrend Spieler verbunden
 * sind und ein betroffener Klang laeuft: dann setzt er einmal ab. Das geschieht
 * hoechstens einmal je Fassung und nur bei Klaengen, deren Adresse noch den
 * Schluessel traegt. Gemessen in der Pruefwelt (stre-T-807): Startlaeufe ohne
 * neuen Klang, ein Lauf ueber eine spielende Playlist bei gesperrtem Audio
 * legte einen Klang neu an und meldete einen Fehler (B1, daher der Fehlertext).
 * Seit die Scheiben bis zum Ende laufen, kann das auch Minuten nach `ready`
 * geschehen statt in den ersten Sekunden.
 * Pruefsatz: `stream-felderheilen.test.mjs`.
 */
import { MODULE_ID, SETTING, streamKey, weltSammlungen,
         nachzugRiegelNehmen, nachzugRiegelLoesen, riegelAbwarten, RUECKLAUF_ZWECK } from "./stream-settings.mjs"
import { heilRechner, eingebetteteFelder } from "./stream-leinwand.mjs"
import { TOR_IM_TEXT, maskiere } from "./stream-tormaske.mjs"

/** Wie lange eine Scheibe hoechstens heilt, bevor sie die Fortsetzung merkt. */
const BUDGET_MS = 3000
/** Die Pause zwischen zwei Scheiben; laenger als der Takt des wartenden Nachzugs (2000 ms). */
const PAUSE_MS = 2500
export const PAUSE_FUER_PRUEFSATZ = PAUSE_MS
/** Nach so viel synchroner Arbeit gibt die Scheibe den Haupt-Thread frei. */
const FREIGABE_MS = 50
/** Hoechstens so viele Fehlertexte im Bericht. */
const FEHLERTEXTE_MAX = 20

const warte = (ms) => new Promise((weiter) => setTimeout(weiter, ms))

/** Laeuft in dieser Sitzung schon ein schreibender Lauf? */
let laufend = false

function fassungJetzt() {
  return String(globalThis.game?.modules?.get?.(MODULE_ID)?.version ?? "0")
}

/** Der Merker: `{ fassung, fertig, weiter: [sammlung, kennung] | null, fehler }`. */
function merkerLesen() {
  let roh = ""
  try { roh = String(game.settings.get(MODULE_ID, SETTING.felderGeheilt) ?? "") } catch (_e) { roh = "" }
  const [fassung = "", s, id, f] = roh.split("|")
  if (s === undefined) return { fassung, fertig: fassung !== "", weiter: null, fehler: false }
  return { fassung, fertig: false, weiter: [Number(s) || 0, id ?? ""], fehler: f === "f" }
}

/**
 * Die Sammlungen des Laufs: die Weltsammlungen und dahinter die Nutzer (deren
 * `avatar` das Netz faltet, wie in `neuVorbereiten`; Kalt-Review W2). Hinten
 * angehaengt, damit die Nummern der uebrigen Sammlungen im Merker bleiben.
 */
function sammlungenDesLaufs() {
  return [...weltSammlungen(), globalThis.game?.users]
}

async function merkerSetzen(wert, bericht) {
  try { await game.settings.set(MODULE_ID, SETTING.felderGeheilt, wert) } catch (_e) { bericht.fehler++ }
}

/** Der Wert unter einem Punktpfad. */
function unter(obj, pfad) {
  return pfad.split(".").reduce((o, k) => (o == null ? o : o[k]), obj)
}

/**
 * Wie viele Zeichenketten eine Teilaenderung gegenueber der Quelle aendert.
 * Ein gefalteter Flaggenwert kommt ganz zurueck, eine Liste ohne Kennungen als
 * Kopie; gezaehlt wird nur, was sich aendert (Kalt-Review W4). Elemente mit
 * `_id` werden ueber die Kennung zugeordnet, andere ueber die Position.
 */
function stellen(teil, quelle) {
  if (typeof teil === "string") return teil === quelle ? 0 : 1
  if (Array.isArray(teil)) {
    const liste = Array.isArray(quelle) ? quelle : []
    return teil.reduce((n, el, i) => n + stellen(el,
      typeof el?._id === "string" ? liste.find((q) => q?._id === el._id) : liste[i]), 0)
  }
  if (!teil || typeof teil !== "object") return 0
  return Object.entries(teil).reduce((n, [k, v]) => n + (k === "_id" ? 0 : stellen(v, unter(quelle, k))), 0)
}

/**
 * Der Fehlertext ohne Schluessel: jede Toradresse unter einem Host der Zone
 * wird `-` (auch auf einer frueheren Basis, Plan-Review P5), der heutige
 * Schluessel roh und kodiert ebenso. Gekuerzt, denn er steht in einer Zeile.
 */
function maskierterText(fehler) {
  let text = String(fehler?.message ?? fehler ?? "")
  text = text.replace(TOR_IM_TEXT, (adresse) => maskiere(adresse))
  const schluessel = String(streamKey() || "")
  if (schluessel) {
    for (const form of new Set([schluessel, encodeURIComponent(schluessel)])) text = text.split(form).join("-")
  }
  return text.slice(0, 200)
}

function fehlerMelden(bericht, art, id, fehler) {
  bericht.fehler++
  const text = maskierterText(fehler)
  if (bericht.fehlerTexte.length < FEHLERTEXTE_MAX) bericht.fehlerTexte.push({ art, id, text })
  console.warn(`Beneos Stream | Adressfelder: ${art} ${id} nicht geschrieben: ${text}`)
}

/**
 * Eine Scheibe: ab `ab` bis das Budget erschoepft ist oder die Sammlungen zu
 * Ende sind.
 *
 * @returns {Promise<{weiter: [number, string] | null, riegelBesetzt?: boolean}>}
 */
async function scheibe(lauf, ab) {
  const { sammlungen, rechne, bericht, trocken, budgetMs, uhr, freigeben, riegel } = lauf
  const beginn = uhr()
  let frei = beginn
  // Die Wartezeit der Freigaben gehoert nicht zur Arbeit der Scheibe: bei
  // voller Ereignisschleife endete die Scheibe sonst frueher, und der Lauf
  // braucht mehr Durchgaenge (stre-T-866, gleiche Klasse wie stre-T-858).
  let gewartet = 0
  // Jede Scheibe nimmt mindestens ein Dokument; sonst stuende ein Budget unter
  // der Dauer eines Dokuments fuer immer an derselben Stelle.
  let erstes = true
  for (let s = ab[0]; s < sammlungen.length; s++) {
    let dokumente = []
    // Eine Sammlung, die schon beim Durchgehen wirft, haelt die uebrigen nicht auf.
    try { dokumente = [...(sammlungen[s] ?? [])] } catch (e) { fehlerMelden(bericht, "Sammlung", s, e); continue }
    // Die gemerkte Kennung; ist das Dokument inzwischen weg, die ganze
    // Sammlung von vorn (Geheiltes schreibt nichts mehr).
    const anfang = s === ab[0] && ab[1] ? Math.max(0, dokumente.findIndex((d) => d?.id === ab[1])) : 0
    for (let i = anfang; i < dokumente.length; i++) {
      const jetzt = uhr()
      if (!trocken && !erstes && jetzt - beginn - gewartet > budgetMs) return { weiter: [s, dokumente[i]?.id ?? ""] }
      erstes = false
      if (jetzt - frei > FREIGABE_MS) {
        await freigeben()
        // Nach der Freigabe neu messen, sonst zaehlt ihre Dauer in die
        // naechste Freigabe und ins Budget.
        frei = uhr()
        gewartet += frei - jetzt
      }
      const doc = dokumente[i]
      try {
        const art = doc?.documentName
        const teil = rechne(art, doc?._source)
        if (!Object.keys(teil).length) continue
        bericht.dokumente++
        bericht.stellen += stellen(teil, doc?._source)
        if (trocken) continue
        if (!riegel.marke) {
          riegel.marke = await nachzugRiegelNehmen(RUECKLAUF_ZWECK)
          if (!riegel.marke) return { weiter: [s, doc?.id ?? ""], riegelBesetzt: true }
          bericht.riegel = true
        }
        const eingebettet = eingebetteteFelder(art)
        const eigen = {}
        for (const [k, v] of Object.entries(teil)) if (!(k in eingebettet)) eigen[k] = v
        if (Object.keys(eigen).length) await doc.update(eigen)
        for (const [feld, klasse] of Object.entries(eingebettet)) {
          const teile = teil[feld]
          if (!Array.isArray(teile) || !teile.length) continue
          // Ohne eindeutige Kennungen kaeme die ganze Liste; die gehoert
          // nicht in einen Startlauf, sie wartet aufs naechste Speichern
          // (auch eine doppelte Kennung, Kalt-Review offene Frage 3).
          const ids = teile.map((x) => x?._id)
          if (!ids.every((id) => typeof id === "string" && id) || new Set(ids).size !== ids.length) throw new Error("ohne Kennung")
          await doc.updateEmbeddedDocuments(klasse, teile)
        }
      } catch (e) {
        fehlerMelden(bericht, doc?.documentName ?? "Dokument", doc?.id ?? "?", e)
      }
    }
  }
  return { weiter: null }
}

/**
 * Die Feldheilung. Nur fuer die Spielleitung, nur mit Schluessel, einmal je
 * Fassung und Welt, in Scheiben bis zum Ende.
 *
 * @param {{trocken?: boolean, budgetMs?: number, uhr?: () => number,
 *   pause?: (ms: number) => Promise<void>, freigeben?: () => Promise<void>}} optionen
 *   trocken: nur zaehlen, nichts schreiben, keinen Merker setzen
 * @returns {Promise<{dokumente:number, stellen:number, fehler:number, trocken:boolean,
 *   offen:boolean, riegel:boolean, grund:string, scheiben:{ms:number, dokumente:number}[],
 *   pausen:number[], fehlerTexte:{art:string, id:string, text:string}[]}>}
 */
export async function felderHeilen({ trocken = false, budgetMs = BUDGET_MS, uhr = () => Date.now(),
  pause = warte, freigeben = () => warte(0), riegelTakt = PAUSE_MS, riegelFrist } = {}) {
  const bericht = { dokumente: 0, stellen: 0, fehler: 0, trocken, offen: false, riegel: false, grund: "",
    scheiben: [], pausen: [], fehlerTexte: [] }
  if (!globalThis.game?.user?.isGM) { bericht.grund = "kein gm"; return bericht }
  if (!streamKey()) { bericht.grund = "ohne schluessel"; return bericht }
  const fassung = fassungJetzt()
  const merker = merkerLesen()
  if (!trocken && merker.fertig && merker.fassung === fassung) { bericht.grund = "erledigt"; return bericht }
  if (!trocken && laufend) { bericht.grund = "laeuft"; return bericht }
  const fehlerFrueher = !trocken && merker.fassung === fassung && merker.fehler
  let ab = (!trocken && merker.fassung === fassung && merker.weiter) || [0, ""]

  const lauf = { sammlungen: sammlungenDesLaufs(), rechne: heilRechner(), bericht, trocken, budgetMs, uhr,
    freigeben, riegel: { marke: "" } }
  /*
   * Die gemeinsame Fortsetzung nach einer Pause oder einem Warten (stre-T-859):
   * die aus dem Merker, wenn er fuer diese Fassung eine fuehrt, sonst die
   * eigene. `null` heisst, eine andere Leitung hat die Fassung schon gesetzt.
   */
  /*
   * Die Fehlerkennung ist geteilt wie die Fortsetzung: traegt der Merker
   * dieser Fassung ein `|f`, oder hat eine andere Leitung ihn nach einem
   * Fehler geleert, beginnt der naechste Start von vorn, auch wenn dieser
   * Lauf selbst ohne Fehler blieb.
   */
  let fehlerGeteilt = fehlerFrueher
  let merkerGesehen = !trocken && merker.fassung === fassung && merker.weiter !== null
  const gemeinsamLesen = () => {
    const gemeinsam = merkerLesen()
    if (gemeinsam.fassung === fassung) {
      merkerGesehen = true
      if (gemeinsam.fehler) fehlerGeteilt = true
    } else if (merkerGesehen && gemeinsam.fassung === "") {
      fehlerGeteilt = true
    }
    return gemeinsam
  }
  const fortsetzung = (eigene) => {
    if (trocken) return eigene
    const gemeinsam = gemeinsamLesen()
    if (gemeinsam.fassung !== fassung) return eigene
    if (gemeinsam.fertig) return null
    return gemeinsam.weiter ?? eigene
  }
  const erledigtVonAnderer = async () => {
    // Ein eigener Fehler darf unter dem fremden Abschluss nicht verschwinden.
    if (fehlerGeteilt || bericht.fehler > 0) await merkerSetzen("", bericht)
    bericht.grund = "erledigt"
    bericht.offen = false
    return bericht
  }
  if (!trocken) laufend = true
  try {
    for (;;) {
      const t0 = Date.now()
      const vorher = bericht.dokumente
      const ergebnis = await scheibe(lauf, ab)
      bericht.scheiben.push({ ms: Date.now() - t0, dokumente: bericht.dokumente - vorher })
      if (ergebnis.riegelBesetzt) {
        // Ein anderer Lauf hat den Riegel: der Nachzug, eine zweite Leitung
        // oder eine liegengebliebene Marke. Warten, dann weiter (stre-T-859).
        const frei = await riegelAbwarten({ schritt: riegelTakt, ...(riegelFrist === undefined ? {} : { frist: riegelFrist }) })
        if (!frei) {
          // Die Fortsetzung vor der letzten Pause steht im Merker; im ersten
          // Durchgang bleibt er.
          bericht.grund = "riegel"
          bericht.offen = bericht.scheiben.length > 1
          return bericht
        }
        ab = fortsetzung(ergebnis.weiter)
        if (!ab) return await erledigtVonAnderer()
        continue
      }
      if (!ergebnis.weiter) break
      // Die Fortsetzung VOR der Pause: bricht die Welt darin ab, setzt der
      // naechste Start hier an.
      await merkerSetzen(`${fassung}|${ergebnis.weiter[0]}|${ergebnis.weiter[1]}`
        + `${fehlerGeteilt || bericht.fehler > 0 ? "|f" : ""}`, bericht)
      merkerGesehen = true
      if (lauf.riegel.marke) { await nachzugRiegelLoesen(lauf.riegel.marke); lauf.riegel.marke = "" }
      const p0 = Date.now()
      await pause(PAUSE_MS)
      bericht.pausen.push(Date.now() - p0)
      ab = fortsetzung(ergebnis.weiter)
      if (!ab) return await erledigtVonAnderer()
    }
  } finally {
    if (lauf.riegel.marke) await nachzugRiegelLoesen(lauf.riegel.marke)
    if (!trocken) laufend = false
  }

  if (!trocken) {
    // Ein Fehler irgendwo im Durchgang, auch bei einer anderen Leitung: der
    // naechste Start beginnt von vorn.
    gemeinsamLesen()
    await merkerSetzen(fehlerGeteilt || bericht.fehler > 0 ? "" : fassung, bericht)
  }
  bericht.grund = "gelaufen"
  const laengste = bericht.scheiben.reduce((m, x) => Math.max(m, x.ms), 0)
  console.log(`Beneos Stream | Adressfelder${trocken ? " (trocken)" : ""}: ${bericht.dokumente} Dokumente, `
    + `${bericht.stellen} Stellen schluesselfrei, ${bericht.fehler} Fehler, `
    + `${bericht.scheiben.length} Scheiben, laengste ${laengste} ms`)
  return bericht
}

/**
 * Der Startlauf: stoesst die Feldheilung an und kehrt sofort zurueck, damit
 * der Weltstart nicht auf ihr Ende wartet. `lauf` ist das Versprechen des
 * Laufs, fuer Pruefsatz und Konsole.
 *
 * @returns {{lauf: Promise<unknown>}}
 */
export function felderHeilenStarten(optionen) {
  const lauf = felderHeilen(optionen).catch(() => {
    // Ohne Fehlertext: der kann eine Adresse mit Schluessel tragen.
    console.log("Beneos Stream | Adressfelder uebersprungen")
  })
  return { lauf }
}
