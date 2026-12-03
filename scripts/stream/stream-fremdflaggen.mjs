/**
 * stream-fremdflaggen.mjs - der Startlauf, der den Streamschluessel aus den
 * Flags der geprueften fremden Leser nimmt (stre-T-686, ersetzt den Ruecklauf
 * aus stre-T-128).
 *
 * WARUM. Seit stre-T-128 stand unter `flags.monks-active-tiles` und
 * `flags.pin-cushion` die Toradresse mit dem Streamschluessel, in der
 * Dokumentablage (`data/scenes`, `data/actors`) und in jeder Ordnerkopie der
 * Welt. Seit stre-T-686 steht dort `beneos://`, und erst das Vorbereiten des
 * Dokuments setzt den Schluessel von heute ein (`stream-leinwand.mjs`,
 * `installFremdLeser`). Dieser Lauf zieht Welten nach, die vorher eingebaut
 * wurden.
 *
 * WAS ER TUT. Je Dokument der Weltsammlungen und je eingebettetem Dokument bis
 * Tiefe 4 (Effekt unter Gegenstand unter Akteur, wie `heileKinder` in
 * `stream-export.mjs`): unter jedem Namensraum aus `FREMD_LESER` wird jeder
 * GANZE Wert, der eine Toradresse des eigenen Tors ist, schluesselfrei
 * (`schluesselfreiAdresse`), mit welchem Schluessel auch immer. Geschrieben wird
 * der ganze oberste Wert `flags.<ns>`, damit Listen wie die Aktionen von
 * monks-active-tiles als Ganzes ersetzt werden und nicht nach Index
 * verschmelzen.
 *
 * WAS ER NUR ZAEHLT, als Rest und ohne Werte:
 *   - eine Toradresse mitten im Text (HTML) und eine unter einem fremden Host;
 *   - ein `flags` innerhalb einer Liste, das kein Punktpfad erreicht;
 *   - jeder andere fremde Namensraum: der behaelt die Toradresse (stre-T-128);
 *   - die Kachelvorlagen von monks-active-tiles in dessen Welteinstellung
 *     `tile-templates`: in die Einstellung eines fremden Moduls schreibt dieser
 *     Lauf nicht (Plan T-686, F6). Beim Platzieren faltet das Schreibnetz;
 *   - Kompendien, NUR im Trockenlauf: sie zu laden kostet Zeit, und der
 *     Weltstart wartet auf diesen Lauf.
 *
 * KEINE WELTMARKE (Plan-Review T-686, Rueckstufen). Eine aeltere Fassung auf
 * derselben Welt, nach einem Rueckstufen oder auf einer gespiegelten Instanz,
 * schreibt die Toradresse zurueck. Eine Marke "erledigt" liesse das fuer immer
 * stehen. Der Zaehllauf laeuft darum bei jedem GM-Start mit Schluessel; er
 * braucht kein Netz, und den Weltriegel nimmt er nur bei Fund, wie
 * `registerUmstellen` (stre-T-687). Die alte Marke `fremdflaggenZurueck` setzt
 * er auf `true`: so startet eine aeltere Fassung ihren Ruecklauf auf dieser
 * Welt nicht mehr.
 *
 * DER VORABTEST IST BILLIG (stre-T-801). Der Weltstart wartet auf diesen Lauf.
 * Bis dahin klonte der Vorabtest jedes Dokument und jedes Kind und baute fuer
 * jede Zeichenkette unter den Lesern ein `URL`: 3,2 s in einer Attrappenwelt
 * mit 4490 Dokumenten ohne jeden Fund. Jetzt liest er je Dokument und Kind
 * die rohe Quelle `_source` ohne Klon (`vorabZaehlen`) nach derselben Regel
 * wie der volle Lauf, und eine Zeichenkette ohne `:` geht gar nicht erst in die
 * Adresspruefung. Eine Weltmarke ("schon gefaltet") waere billiger, faellt
 * aber aus dem Grund oben aus. Nur ein Fund startet den vollen Lauf mit Klon,
 * Kinderlauf und Riegel wie bisher.
 *
 * Die Zaehlzeile nennt nur Zahlen, keine Adresse und keinen Schluessel; ein
 * Fehler wird mit Art und Kennung gemeldet, nie mit seinem Text.
 * Pruefsatz: `stream-fremdflaggen.test.mjs`.
 */
import { MODULE_ID, SETTING, streamKey, schluesselfreiAdresse, schluesselStellen, istFremdLeser,
         nachzugRiegelNehmen, nachzugRiegelLoesen, RUECKLAUF_ZWECK } from "./stream-settings.mjs"

/** Wie tief der Lauf in eingebettete Sammlungen steigt, wie `heileKinder`. */
const TIEFE_KINDER = 4

/** Die Welteinstellung, in der monks-active-tiles seine Kachelvorlagen haelt. */
const VORLAGEN = ["monks-active-tiles", "tile-templates"]

/**
 * Faltet einen Wert: jeder ganze Wert mit einer Toradresse des eigenen Tors
 * wird schluesselfrei. Was danach noch eine Schluesselstelle traegt, zaehlt als
 * Rest.
 */
function falte(wert, zahl, tiefe = 0) {
  if (typeof wert === "string") return zeichenFalten(wert, zahl)
  if (tiefe > 40 || !wert || typeof wert !== "object") return wert
  if (Array.isArray(wert)) return wert.map((w) => falte(w, zahl, tiefe + 1))
  const kopie = {}
  for (const [k, v] of Object.entries(wert)) kopie[k] = falte(v, zahl, tiefe + 1)
  return kopie
}

/** Die Regel fuer eine Zeichenkette, fuer `falte` und `zaehle`. */
function zeichenFalten(wert, zahl) {
  // Ohne `:` keine Adresse (stre-T-801): `new URL` ohne Basis verlangt ein
  // Schema, die Platzhalterform beginnt mit `beneos://`, eine
  // Schluesselstelle mit `http(s)://`. Der Test spart den URL-Bau, der bei
  // jedem Dateipfad wirft.
  if (!wert.includes(":")) return wert
  const neu = schluesselfreiAdresse(wert)
  if (neu !== wert) { zahl.adressen++; return neu }
  zahl.rest += schluesselStellen(wert)
  return wert
}

/** Zaehlt wie `falte`, ohne eine Kopie zu bauen (Vorabtest, stre-T-801). */
function zaehle(wert, zahl, tiefe = 0) {
  if (typeof wert === "string") { zeichenFalten(wert, zahl); return }
  if (tiefe > 40 || !wert || typeof wert !== "object") return
  if (Array.isArray(wert)) { for (const w of wert) zaehle(w, zahl, tiefe + 1); return }
  for (const k in wert) if (Object.hasOwn(wert, k)) zaehle(wert[k], zahl, tiefe + 1)
}

const istObjekt = (w) => !!w && typeof w === "object" && !Array.isArray(w)

/**
 * Die Aenderung fuer die Flags der geprueften fremden Leser eines
 * Quellobjekts, oder null.
 *
 * Flags liegen nicht nur oben am Dokument: das Prototyp-Token eines Akteurs
 * traegt eigene. Darum wird das ganze Quellobjekt nach `flags` abgesucht, und
 * geschrieben wird je Fund ein Punktpfad wie `prototypeToken.flags.<ns>`.
 * `ohne` nimmt die eingebetteten Sammlungen aus, die als eigene Dokumente
 * geschrieben werden.
 */
export function flaggenAenderung(quelle, bericht, ohne = new Set()) {
  let aenderung = null
  const besuche = (wert, pfad, inListe, tiefe) => {
    if (tiefe > 40) return
    if (Array.isArray(wert)) { for (const w of wert) besuche(w, pfad, true, tiefe + 1); return }
    if (!istObjekt(wert)) return
    for (const [k, v] of Object.entries(wert)) {
      if (tiefe === 0 && ohne.has(k)) continue
      if (k === "flags" && istObjekt(v)) {
        for (const [ns, inhalt] of Object.entries(v)) {
          if (ns === MODULE_ID) continue
          if (!istFremdLeser(ns)) { bericht.rest += schluesselStellen(JSON.stringify(inhalt ?? null)); continue }
          const zahl = { adressen: 0, rest: 0 }
          const neu = falte(inhalt, zahl)
          bericht.rest += zahl.rest
          if (!zahl.adressen) continue
          if (inListe) { bericht.rest += zahl.adressen; continue }
          bericht.adressen += zahl.adressen
          aenderung ??= {}
          aenderung[`${pfad}flags.${ns}`] = neu
        }
        continue
      }
      besuche(v, `${pfad}${k}.`, inListe, tiefe + 1)
    }
  }
  besuche(quelle, "", false, 0)
  return aenderung
}

const sammlungen = (doc) => doc?.constructor?.metadata?.embedded ?? {}
const ohneKinder = (doc) => new Set(Object.values(sammlungen(doc)))
const wer = (doc) => `${doc?.documentName ?? "Dokument"} ${doc?.id ?? "?"}`

/** Die Kinder je Sammlung in einem Schreibvorgang, danach deren Kinder. */
async function kinderLauf(doc, bericht, trocken, tiefe) {
  if (tiefe >= TIEFE_KINDER) return
  for (const klasse of Object.keys(sammlungen(doc))) {
    const sammlung = doc.getEmbeddedCollection?.(klasse)
    if (typeof sammlung?.[Symbol.iterator] !== "function") continue
    const kinder = [...sammlung]
    const teile = []
    for (const kind of kinder) {
      const a = flaggenAenderung(kind.toObject(), bericht, ohneKinder(kind))
      if (!a) continue
      if (!kind?.id) {
        bericht.fehler++
        console.warn(`Beneos Stream | Fremde Flags: ${wer(doc)}, ${klasse} ohne Kennung nicht geschrieben`)
        continue
      }
      teile.push({ ...a, _id: kind.id })
    }
    bericht.dokumente += teile.length
    if (teile.length && !trocken) await doc.updateEmbeddedDocuments(klasse, teile)
    for (const kind of kinder) await kinderLauf(kind, bericht, trocken, tiefe + 1)
  }
}

/** Ein Dokument mit seinen Kindern. Je Dokument gefangen, ohne Fehlertext. */
async function dokumentLauf(doc, bericht, trocken) {
  try {
    const eigen = flaggenAenderung(doc.toObject(), bericht, ohneKinder(doc))
    if (eigen) {
      bericht.dokumente++
      if (!trocken) await doc.update(eigen)
    }
    await kinderLauf(doc, bericht, trocken, 0)
  } catch (_e) {
    // Gemeldet werden Art und Kennung, nie der Fehlertext: der kann eine
    // Adresse tragen.
    bericht.fehler++
    console.warn(`Beneos Stream | Fremde Flags: ${wer(doc)} nicht geschrieben`)
  }
}

/** Die neun Weltsammlungen, die der Lauf liest. */
function weltSammlungen() {
  const g = globalThis.game
  return [g.journal, g.actors, g.items, g.tables, g.cards, g.messages, g.scenes, g.playlists, g.macros]
}

async function durchlaufen(bericht, trocken) {
  for (const sammlung of weltSammlungen()) {
    for (const doc of sammlung ?? []) await dokumentLauf(doc, bericht, trocken)
  }
}

/**
 * Zaehlt in einer rohen Quelle wie `flaggenAenderung`, ohne Kopie und ohne zu
 * schreiben (stre-T-801): dieselbe Regel, dieselbe Tiefe, eine Adresse in einer
 * Liste ohne Punktpfad zaehlt als Rest. `ohne` nimmt die eingebetteten
 * Sammlungen aus, die `rohDokument` als eigene Dokumente besucht. Der Fund ist
 * damit genau das, was der volle Lauf faltet (Kalt-Review T-801, Befunde 1, 2).
 */
function rohZaehlen(wert, zahl, ohne, inListe = false, tiefe = 0) {
  if (tiefe > 40) return
  if (Array.isArray(wert)) { for (const w of wert) rohZaehlen(w, zahl, ohne, true, tiefe + 1); return }
  if (!istObjekt(wert)) return
  // `for in` statt `Object.entries`: ohne Hilfsliste je Objekt. Geerbte
  // Schluessel (ein fremdes Modul am Object.prototype) bleiben draussen.
  for (const k in wert) {
    if (!Object.hasOwn(wert, k) || (tiefe === 0 && ohne.has(k))) continue
    const v = wert[k]
    if (k === "flags" && istObjekt(v)) {
      for (const ns in v) {
        if (!Object.hasOwn(v, ns) || ns === MODULE_ID) continue
        if (!istFremdLeser(ns)) { zahl.rest += schluesselStellen(JSON.stringify(v[ns] ?? null)); continue }
        const z = { adressen: 0, rest: 0 }
        zaehle(v[ns], z)
        zahl.rest += z.rest
        if (inListe) zahl.rest += z.adressen
        else zahl.adressen += z.adressen
      }
      continue
    }
    rohZaehlen(v, zahl, ohne, inListe, tiefe + 1)
  }
}

/**
 * Die Feldnamen der eingebetteten Sammlungen, je Klassenbeschreibung einmal
 * gebaut: der Vorabtest fragt sie fuer jedes Kind der Welt.
 */
const OHNE_JE_KLASSE = new WeakMap()
function ohneRoh(doc) {
  const embedded = sammlungen(doc)
  if (typeof embedded !== "object") return ohneKinder(doc)
  let ohne = OHNE_JE_KLASSE.get(embedded)
  if (!ohne) { ohne = ohneKinder(doc); OHNE_JE_KLASSE.set(embedded, ohne) }
  return ohne
}

/** Ein Dokument und seine Kinder bis `TIEFE_KINDER`, wie `dokumentLauf` mit `kinderLauf`. */
function rohDokument(doc, zahl, tiefe) {
  const ohne = ohneRoh(doc)
  rohZaehlen(doc._source ?? doc.toObject(), zahl, ohne)
  if (tiefe >= TIEFE_KINDER || !ohne.size) return
  for (const klasse of Object.keys(sammlungen(doc))) {
    const sammlung = doc.getEmbeddedCollection?.(klasse)
    if (typeof sammlung?.[Symbol.iterator] !== "function") continue
    for (const kind of sammlung) rohDokument(kind, zahl, tiefe + 1)
  }
}

/**
 * Der Vorabtest beim Start (stre-T-801): je Dokument die rohe Quelle
 * `_source`, ohne Klon. Fehlt sie, der Klon. Je Weltdokument gefangen, ohne
 * Fehlertext wie `dokumentLauf`.
 */
function vorabZaehlen(zahl) {
  for (const sammlung of weltSammlungen()) {
    for (const doc of sammlung ?? []) {
      try {
        rohDokument(doc, zahl, 0)
      } catch (_e) {
        zahl.fehler++
        console.warn(`Beneos Stream | Fremde Flags: ${wer(doc)} nicht gelesen`)
      }
    }
  }
}

/** Die Schluesselstellen in den Kachelvorlagen von monks-active-tiles. */
function vorlagenRest() {
  try {
    const wert = globalThis.game.settings.get(...VORLAGEN)
    return schluesselStellen(typeof wert === "string" ? wert : JSON.stringify(wert ?? null))
  } catch (_e) {
    return 0
  }
}

/**
 * Die Schluesselstellen unter den Flags in Kompendien. Nur im Trockenlauf.
 * Ein Kompendium, das sich nicht lesen laesst, zaehlt als Fehler, damit der
 * Bericht nicht null Stellen meldet, wo er nichts gelesen hat.
 */
async function kompendienRest(bericht) {
  for (const pack of globalThis.game?.packs ?? []) {
    try {
      for (const doc of await pack.getDocuments()) {
        const zahl = { dokumente: 0, adressen: 0, rest: 0, fehler: 0 }
        flaggenAenderung(doc.toObject(), zahl)
        bericht.rest += zahl.adressen + zahl.rest
      }
    } catch (_e) {
      // Ein Kompendium darf die anderen nicht aufhalten. Ohne Fehlertext, er
      // kann eine Toradresse tragen.
      bericht.fehler++
      console.warn(`Beneos Stream | Fremde Flags: Kompendium ${pack?.collection ?? "?"} nicht gelesen`)
    }
  }
}

/** Setzt die alte Marke aus stre-T-128, damit eine aeltere Fassung nicht zuruecklaeuft. */
async function alteMarkeSetzen(bericht) {
  try {
    if (game.settings.get(MODULE_ID, SETTING.fremdflaggenZurueck) === true) return
    await game.settings.set(MODULE_ID, SETTING.fremdflaggenZurueck, true)
  } catch (_e) {
    bericht.fehler++
  }
}

/**
 * Der Lauf. Nur fuer die Spielleitung, nur mit Schluessel, bei jedem Start.
 *
 * @param {{trocken?: boolean}} optionen trocken: nur zaehlen, nichts schreiben,
 *   dazu die Kompendien zaehlen
 * @returns {Promise<{dokumente:number, adressen:number, rest:number, fehler:number,
 *   trocken:boolean, grund:string}>}
 */
export async function fremdflaggenFalten({ trocken = false } = {}) {
  const bericht = { dokumente: 0, adressen: 0, rest: 0, fehler: 0, trocken, grund: "" }
  if (!globalThis.game?.user?.isGM) { bericht.grund = "kein gm"; return bericht }
  if (!streamKey()) { bericht.grund = "ohne schluessel"; return bericht }

  if (trocken) {
    await durchlaufen(bericht, true)
    await kompendienRest(bericht)
  } else {
    await alteMarkeSetzen(bericht)
    // Erst ohne Riegel zaehlen. Der Riegel wartet bis zu 1500 ms, und der
    // Weltstart wartet auf diesen Lauf; ohne Fund wird er gar nicht genommen.
    const vorab = { dokumente: 0, adressen: 0, rest: 0, fehler: 0 }
    vorabZaehlen(vorab)
    if (vorab.adressen === 0) {
      bericht.rest = vorab.rest
      bericht.fehler += vorab.fehler
    } else {
      // Unter dem Zweck des Ruecklaufs, damit ein Adressnachzug, der den
      // Riegel besetzt findet, auf diesen Lauf wartet statt abzusagen.
      const marke = await nachzugRiegelNehmen(RUECKLAUF_ZWECK)
      if (!marke) { bericht.grund = "riegel"; return bericht }
      try {
        await durchlaufen(bericht, false)
      } finally {
        await nachzugRiegelLoesen(marke)
      }
    }
  }
  bericht.rest += vorlagenRest()
  bericht.grund = "gelaufen"
  console.log(`Beneos Stream | Fremde Flags${trocken ? " (trocken)" : ""}: ${bericht.dokumente} Dokumente, `
    + `${bericht.adressen} Adressen schluesselfrei, ${bericht.rest} Stellen belassen, ${bericht.fehler} Fehler`)
  return bericht
}

/**
 * Der Name aus stre-T-128, fuer Aufrufer der API. Der Ruecklauf auf die
 * Toradresse laeuft in dieser Fassung nicht mehr: er machte aus `beneos://`
 * wieder die Toradresse, und beide Laeufe spielten Pingpong. Darum zaehlt
 * dieser Name nur noch, wie der Trockenlauf.
 */
export function fremdflaggenZurueck() {
  return fremdflaggenFalten({ trocken: true })
}
