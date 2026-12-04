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
 * DIE LAUFZEIT IST BEGRENZT (stre-T-807). Der Weltstart wartet auf diesen Lauf.
 * Ist das Budget erschoepft, steht im Merker die Stelle, an der der naechste
 * Start fortsetzt, als Sammlung und Kennung des naechsten Dokuments (nicht
 * als Position: ein zwischen zwei Starts geloeschtes Dokument verschoebe sie,
 * Kalt-Review W1), und der Lauf meldet `offen`. Den Weltriegel des
 * Adressnachzugs nimmt er erst beim ersten Fund, unter dem Zweck des
 * Ruecklaufs, wie `flaggenUmstellen`.
 *
 * GRENZEN. Kompendien fasst er nicht an: sie zu laden kostet Zeit, und beim
 * Importieren faltet das Netz. HTML und das `src` einer Bildseite bleiben bei
 * `altseitenUmstellen`. Ein Fehler wird mit Art und Kennung gemeldet, nie mit
 * seinem Text; die Zaehlzeile nennt nur Zahlen.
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
 * Schluessel traegt. Ein Echtlauf dazu steht aus (keine Instanz).
 * Pruefsatz: `stream-felderheilen.test.mjs`.
 */
import { MODULE_ID, SETTING, streamKey, weltSammlungen,
         nachzugRiegelNehmen, nachzugRiegelLoesen, RUECKLAUF_ZWECK } from "./stream-settings.mjs"
import { heilRechner, eingebetteteFelder } from "./stream-leinwand.mjs"

/** Wie lange ein Start hoechstens heilt, bevor er die Fortsetzung merkt. */
const BUDGET_MS = 3000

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
 * Die Feldheilung. Nur fuer die Spielleitung, nur mit Schluessel, einmal je
 * Fassung und Welt.
 *
 * @param {{trocken?: boolean, budgetMs?: number, uhr?: () => number}} optionen
 *   trocken: nur zaehlen, nichts schreiben, keinen Merker setzen
 * @returns {Promise<{dokumente:number, stellen:number, fehler:number, trocken:boolean,
 *   offen:boolean, riegel:boolean, grund:string}>}
 */
export async function felderHeilen({ trocken = false, budgetMs = BUDGET_MS, uhr = () => Date.now() } = {}) {
  const bericht = { dokumente: 0, stellen: 0, fehler: 0, trocken, offen: false, riegel: false, grund: "" }
  if (!globalThis.game?.user?.isGM) { bericht.grund = "kein gm"; return bericht }
  if (!streamKey()) { bericht.grund = "ohne schluessel"; return bericht }
  const fassung = fassungJetzt()
  const merker = merkerLesen()
  if (!trocken && merker.fertig && merker.fassung === fassung) { bericht.grund = "erledigt"; return bericht }
  const start = (!trocken && merker.fassung === fassung && merker.weiter) || [0, ""]
  const fehlerFrueher = !trocken && merker.fassung === fassung && merker.fehler

  const rechne = heilRechner()
  const sammlungen = sammlungenDesLaufs()
  const beginn = uhr()
  let marke = ""
  let weiter = null
  try {
    aussen:
    for (let s = start[0]; s < sammlungen.length; s++) {
      let dokumente = []
      // Eine Sammlung, die schon beim Durchgehen wirft, haelt die uebrigen nicht auf.
      try { dokumente = [...(sammlungen[s] ?? [])] } catch (_e) { bericht.fehler++; continue }
      // Die gemerkte Kennung; ist das Dokument inzwischen weg, die ganze
      // Sammlung von vorn (Geheiltes schreibt nichts mehr).
      const ab = s === start[0] && start[1] ? Math.max(0, dokumente.findIndex((d) => d?.id === start[1])) : 0
      for (let i = ab; i < dokumente.length; i++) {
        if (!trocken && uhr() - beginn > budgetMs) { weiter = [s, dokumente[i]?.id ?? ""]; break aussen }
        const doc = dokumente[i]
        try {
          const art = doc?.documentName
          const teil = rechne(art, doc?._source)
          if (!Object.keys(teil).length) continue
          bericht.dokumente++
          bericht.stellen += stellen(teil, doc?._source)
          if (trocken) continue
          if (!marke) {
            marke = await nachzugRiegelNehmen(RUECKLAUF_ZWECK)
            if (!marke) { bericht.grund = "riegel"; return bericht }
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
        } catch (_e) {
          // Ohne Fehlertext: der kann eine Adresse mit Schluessel tragen.
          bericht.fehler++
          console.warn(`Beneos Stream | Adressfelder: ${doc?.documentName ?? "Dokument"} ${doc?.id ?? "?"} nicht geschrieben`)
        }
      }
    }
  } finally {
    if (marke) await nachzugRiegelLoesen(marke)
  }

  if (!trocken) {
    const fehler = fehlerFrueher || bericht.fehler > 0
    if (weiter) {
      bericht.offen = true
      await merkerSetzen(`${fassung}|${weiter[0]}|${weiter[1]}${fehler ? "|f" : ""}`, bericht)
    } else {
      // Ein Fehler irgendwo im Durchgang: der naechste Start beginnt von vorn.
      await merkerSetzen(fehler ? "" : fassung, bericht)
    }
  }
  bericht.grund = "gelaufen"
  console.log(`Beneos Stream | Adressfelder${trocken ? " (trocken)" : ""}: ${bericht.dokumente} Dokumente, `
    + `${bericht.stellen} Stellen schluesselfrei, ${bericht.fehler} Fehler`
    + (bericht.offen ? ", Fortsetzung beim naechsten Start" : ""))
  return bericht
}
