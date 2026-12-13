/**
 * stream-leinwand.mjs
 *
 * Schluesselfrei auf der Platte, mit Schluessel im Arbeitsspeicher
 * (stre-T-102, Betreiberentscheid D1).
 *
 * WARUM. Seit T-102 steht in Kacheln, Szenen, Klaengen und Akteuren die
 * schluesselfreie Form `beneos://...`. Ein exportiertes Dokument gibt damit
 * nichts weiter, womit ein Dritter am Tor etwas abrufen koennte. Die Leinwand,
 * die Audioschicht und die Verzeichnislisten koennen mit dieser Form aber
 * nichts anfangen, gemessen am 15.11.2026 im Pruefstand:
 *
 * - `<img src="beneos://...">` meldet einen Fehler, ohne je `fetch` zu rufen.
 * - `foundry.audio.Sound` mit `beneos://` scheitert gepuffert wie gestreamt,
 *   ebenfalls ohne `fetch`.
 * - Die Verzeichnislisten zeichnen aus den vorbereiteten Feldern
 *   (`scene.thumb`, `actor.img`).
 *
 * WIE. Beim Vorbereiten eines Dokuments wird in den Feldern dieser Tabelle die
 * schluesselfreie Form durch die Toradresse von heute ersetzt
 * (`leinwandAdresse`). Nur die VORBEREITETEN Felder, nie `_source`: gemessen
 * am 15.11.2026 ist `tile.texture` ein anderes Objekt als
 * `tile._source.texture`, und weder `toObject()` noch `scene.toObject()` sieht
 * die Aenderung. Gespeichert und exportiert wird `_source`.
 *
 * WARUM IN `prepareBaseData` UND NICHT EINMALIG. `reset()` stellt den
 * Quellwert wieder her, gemessen am selben Tag. Ein einmaliges Umschreiben
 * waere nach dem naechsten Update des Dokuments wieder weg.
 *
 * Die Verzeichnislisten bleiben damit beim Lazy Loading des Browsers. Ein
 * eigener Listenweg ueber Blob-Adressen ist nicht noetig, und der Riegel
 * `VERBOTEN` in `stream-bilder.mjs` (OP-PRJ-177) bleibt unberuehrt.
 */

import { schluesselfreiAdresse, leinwandAdresse, streamKey, MODULE_ID, SETTING, FREMD_LESER, weltSammlungen, istPlatzhalter, erlaubteBasis } from "./stream-settings.mjs"
import { medienAdresse } from "./stream-zeichen.mjs"

/**
 * Je Dokumentart die Felder, die eine Adresse tragen, als Punktpfad.
 *
 * Jedes Feld, das das Schreibnetz schluesselfrei schreibt, MUSS hier stehen:
 * sonst laedt die Anzeige `beneos://` und das Bild bricht.
 *
 * Die einfachen Bildfelder kamen mit stre-T-142 B1 dazu. Gemessen am
 * 18.11.2026 in `v13Stream` (13.351): alle sind `FilePathField` und nehmen
 * `beneos://` an. Der fruehere Grund, `Item` auszulassen (ein
 * Gegenstandsbild geht in gespeicherte Chatkarten), traegt nicht mehr: das
 * HTML-Netz schreibt `<img>` in Chatnachrichten als Form (a). Effekte und
 * Makros stehen darin, weil sie oft mit `item.img` entstehen; der
 * vorbereitete Wert wanderte sonst mit Schluessel in neue Daten.
 *
 * Bewusst NICHT darin: `Card` (Listen von Seiten, die Punktpfade tragen sie
 * nicht) und `Macro.command` (Code; ein `beneos://` darin braeche den
 * Aufruf). Beide deckt nur der Export (stre-T-142 C).
 */
export const LEINWAND_FELDER = Object.freeze({
  "Tile": ["texture.src"],
  "Token": ["texture.src", "ring.subject.texture"],
  "Note": ["texture.src"],
  "Drawing": ["texture"],
  "AmbientSound": ["path"],
  "PlaylistSound": ["path"],
  "Scene": ["background.src", "foreground", "thumb"],
  // Foundry 14 legt Hintergrund und Vordergrund in die Stufen der Szene
  // (`levels[0]`, siehe `hintergrundVon` in `stream-scenes.mjs`). Auf 13 gibt
  // es `CONFIG.Level` nicht, und die Zeile bleibt ohne Wirkung.
  "Level": ["background.src", "foreground.src"],
  "Actor": ["img"],
  "Item": ["img"],
  "ActiveEffect": ["img"],
  "Macro": ["img"],
  "RollTable": ["img"],
  "TableResult": ["img"],
  "User": ["avatar"],
})

/**
 * Schreibt die vorbereiteten Felder eines Dokuments um. Rein, ohne Foundry.
 *
 * @returns {number} wie viele Felder umgeschrieben wurden
 */
export function leinwandFelder(art, doc, felder = LEINWAND_FELDER[art]) {
  if (!felder || !doc || typeof doc !== "object") return 0
  let zahl = 0
  for (const pfad of felder) {
    // Je Feld gefangen: ein Feld, das wirft, darf die folgenden nicht mitnehmen.
    try {
      const teile = pfad.split(".")
      const letztes = teile.pop()
      let ziel = doc
      for (const t of teile) ziel = ziel?.[t]
      if (!ziel || typeof ziel !== "object") continue
      const vorher = ziel[letztes]
      // Mit Sitzungszeichen, wenn es eines gibt (stre-T-124 Teil M): ein
      // vorbereitetes Feld laedt der Browser oft selbst, etwa als Bild im
      // Verzeichnis. Das Schreibnetz haelt das Zeichen aus `_source`.
      const nachher = medienAdresse(vorher)
      if (nachher !== vorher) {
        ziel[letztes] = nachher
        zahl++
      }
    } catch (_) { /* naechstes Feld */ }
  }
  return zahl
}

/**
 * Die Felder, die das Schema der Klasse wirklich fuehrt.
 *
 * Foundry 14 hat `background` und `foreground` aus dem Szenenschema genommen
 * und laesst nur veraltete Getter ohne Setter stehen. Gemessen am 15.11.2026 in
 * `v14Stream` (14.367): jeder Zugriff loggt eine Verfallswarnung, und das
 * Zuweisen an den Getter wirft. Eine Klasse ohne Schema behaelt alle Felder.
 */
function felderImSchema(art, klasse) {
  const felder = LEINWAND_FELDER[art]
  // Eine Art ohne Leinwandfelder hat nichts zu filtern; ohne diese Zeile warf
  // der Nachzug je Dokument einen verschluckten TypeError (Kalt-Review stre-T-860).
  if (!felder) return felder
  const schema = klasse?.schema
  if (typeof schema?.getField !== "function") return felder
  return felder.filter((pfad) => !!schema.getField(pfad.split(".")[0]))
}

/**
 * Die Felder, die das Schreibnetz beim Speichern prueft: die vorbereiteten und
 * dazu der Prototyp eines Akteurs. Der wird nicht vorbereitet, aber jeder
 * Schreiber, der ihn aus einem Token oder Akteur abschreibt, kann eine
 * Toradresse mitbringen.
 */
const SCHREIB_FELDER = Object.freeze({
  ...LEINWAND_FELDER,
  "Actor": [...LEINWAND_FELDER.Actor, "prototypeToken.texture.src", "prototypeToken.ring.subject.texture"],
})

/**
 * Die eingebetteten Dokumente, die ein Elterndokument in SEINER Aenderung
 * mitschickt, je Feld die Art des Elements.
 *
 * Kalt-Review 16.11.2026, zweiter Leser, Befund 1: die Szenenkonfiguration von
 * Foundry 14 legt die Stufe als `levels: [level]` in `scene.update`
 * (`scene-config.mjs:378`, `:493`), und dabei feuert nur `preUpdateScene`.
 * Ein Netz, das nur die Haken der eingebetteten Art kennt, sieht diese Form
 * nie. Dasselbe gilt fuer eine Szene, die mit Kacheln oder Tokens angelegt
 * wird, und fuer eine Playlist mit ihren Klaengen.
 */
const EINGEBETTET = Object.freeze({
  "Scene": Object.freeze({
    levels: "Level", tiles: "Tile", tokens: "Token", notes: "Note",
    drawings: "Drawing", sounds: "AmbientSound",
  }),
  "Playlist": Object.freeze({ sounds: "PlaylistSound" }),
  // stre-T-142 B1: ein Akteur aus Import oder Kompendium bringt Gegenstaende und
  // Effekte mit, ein Gegenstand seine Effekte. Es feuert nur der Haken des
  // Elterndokuments; das Netz steigt deshalb auch in die zweite Ebene.
  "Actor": Object.freeze({ items: "Item", effects: "ActiveEffect" }),
  "Item": Object.freeze({ effects: "ActiveEffect" }),
  "RollTable": Object.freeze({ results: "TableResult" }),
})

/** Wie tief das Netz in eingebettete Listen steigt; Foundry nutzt zwei Ebenen. */
const EBENEN = 4

/**
 * Wo in einem Aenderungsobjekt der Pfad steht: verschachtelt, flach
 * (`"texture.src"`) oder halb flach (`"prototypeToken.texture": { src }`).
 * Foundry nimmt alle drei Formen an.
 *
 * @returns {[object, string]|null} Behaelter und Schluessel
 */
function stelleIn(obj, teile) {
  if (!obj || typeof obj !== "object") return null
  for (let i = teile.length; i >= 1; i--) {
    const k = teile.slice(0, i).join(".")
    if (!Object.hasOwn(obj, k)) continue
    return i === teile.length ? [obj, k] : stelleIn(obj[k], teile.slice(i))
  }
  return null
}

/**
 * Schreibt in einem Aenderungsobjekt jede Toradresse der Feldliste in die
 * schluesselfreie Form um. Rein, ohne Foundry.
 *
 * JEDER HOST DER ZONE, NICHT NUR DER HEUTIGE (stre-T-810). Ein Blatt, das vor
 * einem Basiswechsel gezeichnet wurde, schickt beim naechsten Absenden den
 * alten vorbereiteten Wert, alter Host samt Schluessel (Foundry
 * `FormDataExtended` liest jedes `img[data-edit]`). Das Neuvorbereiten
 * erreicht dieses Formular nicht. Darum `{ zone: true }` hier und in
 * `falteAlles`, sonst nirgends; `falteAlles` laeuft auch in `falteWerte`,
 * also beim Anlegen und in der einmaligen Umstellung eigener Flags
 * (`stream-flaggen.mjs`). Der Startlauf der fremden Flags
 * (`stream-fremdflaggen.mjs`) bleibt beim heutigen Host.
 *
 * Das HTML-Netz macht aus einer frueheren Basis dagegen die Maske, tot statt
 * undicht (stre-T-153, Betreiberentscheid 19.11.2026), und dabei bleibt es.
 * Ein Feld traegt genau eine Adresse, deren freie Form unter der heutigen
 * Basis wieder laedt; das Bild bleibt also sichtbar.
 *
 * @returns {number} wie viele Felder umgeschrieben wurden
 */
export function schreibFelder(aenderung, felder) {
  let zahl = 0
  for (const pfad of felder ?? []) {
    try {
      const stelle = stelleIn(aenderung, pfad.split("."))
      if (!stelle) continue
      const [behaelter, k] = stelle
      const vorher = behaelter[k]
      const nachher = schluesselfreiAdresse(vorher, { zone: true })
      if (nachher !== vorher) {
        behaelter[k] = nachher
        zahl++
      }
    } catch (_) { /* naechstes Feld */ }
  }
  return zahl
}

/**
 * DIE EIGENEN FLAGS, DIE EINE ADRESSE TRAGEN (stre-T-122 A), je Dokumentart
 * der Schluessel unter `flags.beneos-module`.
 *
 * - `Tile.stream`: die Videokachel, `video` und `partner` (`stream-scenes.mjs`,
 *   `marker()`). Die Leser setzen den Schluessel selbst ein
 *   (`leinwandAdresse` in `stream-online.mjs` und `stream-canvas.mjs`).
 * - `Scene.creatureInstaller`: die Kreaturenlade, `art` und
 *   `positions[].texture.src`. Die Positionen gehen beim Platzieren durch das
 *   Token-Netz, die Scheibe waehlt ueber `ersteLokaleAdresse`.
 *
 * Fremde Flags stehen nicht darin. Die geprueften fremden Leser
 * (`FREMD_LESER`, stre-T-686) faltet `schreibFlaggen` als ganzen Namensraum;
 * jedes andere fremde Modul spielt die Zeichenkette, wie sie dort steht, und
 * behaelt die Toradresse (stre-T-128).
 */
export const FLAGGEN_FELDER = Object.freeze({
  "Tile": Object.freeze(["stream"]),
  "Scene": Object.freeze(["creatureInstaller"]),
})

const TIEFE = 40

/** Der innere Wert eines Foundry-14-Operators, oder der Wert selbst. */
function operatorWert(wert) {
  const operator = globalThis.foundry?.data?.operators?.DataFieldOperator
  return typeof operator?.get === "function" ? operator.get(wert) : wert
}

/**
 * Faltet an Ort und Stelle jede Zeichenkette unter `behaelter[k]`, beliebig
 * tief. Ein Operator wird ausgepackt und bleibt stehen.
 */
function falteAlles(behaelter, k, tiefe) {
  if (tiefe > TIEFE) return 0
  const roh = behaelter[k]
  const wert = operatorWert(roh)
  if (typeof wert === "string") {
    // Jeder Host der Zone, wie in `schreibFelder` (stre-T-810).
    const neu = schluesselfreiAdresse(wert, { zone: true })
    if (neu === wert) return 0
    if (wert === roh) behaelter[k] = neu
    else globalThis.foundry.data.operators.DataFieldOperator.set(roh, neu)
    return 1
  }
  if (!wert || typeof wert !== "object") return 0
  let zahl = 0
  for (const kind of Object.keys(wert)) zahl += falteAlles(wert, kind, tiefe + 1)
  return zahl
}

/**
 * Faltet in einem Aenderungsobjekt die eigenen Flaggenfelder der Art und die
 * ganzen Namensraeume der geprueften fremden Leser (stre-T-686, bei jeder
 * Art), in jeder Form, die Foundry annimmt: verschachtelt, flach
 * (`"flags.beneos-module.stream.video"`) und halb flach. Ein `==` vor einem
 * Segment (ersetzen) zaehlt wie das Segment; ein `-=` (loeschen) traegt keinen
 * Wert und bleibt stehen. Rein, ohne Foundry.
 *
 * @returns {number} wie viele Zeichenketten umgeschrieben wurden
 */
export function schreibFlaggen(aenderung, art) {
  const ziele = [
    ...(FLAGGEN_FELDER[art] ?? []).map((k) => ["flags", MODULE_ID, k]),
    ...FREMD_LESER.map((ns) => ["flags", ns]),
  ]
  let zahl = 0
  const besuche = (obj, pfad, tiefe) => {
    if (tiefe > TIEFE || !obj || typeof obj !== "object" || Array.isArray(obj)) return
    for (const k of Object.keys(obj)) {
      const teile = k.split(".")
      if (teile.some((s) => s.startsWith("-="))) continue
      const neu = [...pfad, ...teile.map((s) => (s.startsWith("==") ? s.slice(2) : s))]
      // Drinnen: ein Ziel ist ganz erreicht, alles darunter wird gefaltet.
      if (ziele.some((z) => z.every((s, i) => neu[i] === s))) { zahl += falteAlles(obj, k, tiefe); continue }
      // Unterwegs: der Pfad ist noch Anfang eines Ziels.
      if (ziele.some((z) => neu.length < z.length && neu.every((s, i) => z[i] === s))) {
        besuche(operatorWert(obj[k]), neu, tiefe + 1)
      }
    }
  }
  try { besuche(aenderung, [], 0) } catch (_) { /* das Speichern geht vor */ }
  return zahl
}

/**
 * Die gefalteten Flaggenwerte eines Quellobjekts, als flache Aenderung
 * `{"flags.beneos-module.<k>": kopie}`, dazu je geprueftem fremdem Leser
 * `{"flags.<ns>": kopie}`; nur was sich aendert. Gearbeitet wird in einer
 * Kopie, die Quelle bleibt unberuehrt. Rein, ohne Foundry.
 */
export function falteWerte(art, daten) {
  const neu = {}
  const falte = (pfad, wert) => {
    try {
      if (wert == null) return
      const huelle = { wert: JSON.parse(JSON.stringify(wert)) }
      if (falteAlles(huelle, "wert", 0) > 0) neu[pfad] = huelle.wert
    } catch (_) { /* naechstes Flaggenfeld */ }
  }
  for (const k of FLAGGEN_FELDER[art] ?? []) falte(`flags.${MODULE_ID}.${k}`, daten?.flags?.[MODULE_ID]?.[k])
  for (const ns of FREMD_LESER) falte(`flags.${ns}`, daten?.flags?.[ns])
  return neu
}

/**
 * DIE ZIELE EINER EFFEKTAENDERUNG, deren Wert das Netz faltet (stre-T-855):
 * die Leinwandfelder der Arten, auf die ein Effekt wirkt. Nur ein Wert, den
 * danach eine Huelle wieder ladbar macht (`beneosLeinwandEffekt` in
 * `installStreamLeinwand`); ein Wert auf einem anderen Feld behaelt die
 * Toradresse wie jedes nicht vorbereitete Feld (stre-T-128). Darum
 * `LEINWAND_FELDER` und nicht `SCHREIB_FELDER`: den Prototyp eines Akteurs
 * bereitet keine Huelle vor, ein gefalteter Effektwert darauf luede nicht
 * (Kalt-Review stre-T-855). Ein Token-Ziel traegt im Effekt den Praefix
 * `token.`; Foundry 14 nimmt ihn ab und gibt die Aenderung an das Token
 * (`client/documents/actor.mjs:248`). Ohne Praefix waere `texture.src` ein
 * Feld des Akteurs, und das gibt es nicht.
 */
const EFFEKT_ZIELE = Object.freeze([...new Set([
  ...(LEINWAND_FELDER.Actor ?? []), ...(LEINWAND_FELDER.Item ?? []),
  ...(LEINWAND_FELDER.Token ?? []).map((pfad) => `token.${pfad}`),
])])

/**
 * Faltet an Ort und Stelle den Wert jeder Effektaenderung, deren Ziel in
 * `EFFEKT_ZIELE` steht (stre-T-855). Foundry 13 fuehrt die Liste als
 * `changes`, Foundry 14 als `system.changes` (`common/documents/
 * active-effect.mjs`, Migration und Shim); beide Formen, auch flach und als
 * Operator. Rein, ohne Foundry.
 *
 * Ein Zeichen statt des Schluessels hat das Zeichennetz vorher schon zur
 * Schluesselform gemacht (`ohneZeichen`, eingebaut vor diesem Netz in
 * `beneos-stream.mjs`); gemessen am 05.12.2026 in der Pruefwelt 30003 kam ein
 * vorbereiteter Bildwert so mit Schluessel in `preUpdateActiveEffect` an.
 *
 * @returns {number} wie viele Werte umgeschrieben wurden
 */
export function schreibEffektWerte(daten) {
  let zahl = 0
  try {
    for (const roh of [daten?.changes, operatorWert(daten?.system)?.changes, daten?.["system.changes"]]) {
      const liste = operatorWert(roh)
      if (!Array.isArray(liste)) continue
      for (const aenderung of liste) {
        if (!aenderung || typeof aenderung !== "object") continue
        if (!EFFEKT_ZIELE.includes(operatorWert(aenderung.key))) continue
        if (typeof operatorWert(aenderung.value) !== "string") continue
        zahl += falteAlles(aenderung, "value", 0)
      }
    }
  } catch (_) { /* das Speichern geht vor */ }
  return zahl
}

/**
 * Setzt in den VORBEREITETEN Flags der geprueften fremden Leser die Toradresse
 * mit dem Schluessel von heute ein (stre-T-686). Nur ganze Werte: was
 * `leinwandAdresse(schluesselfreiAdresse(wert))` aendert, also die
 * schluesselfreie Form und eine Toradresse mit einem frueheren Schluessel.
 * Lokale Pfade, ein fremder Host und HTML bleiben.
 *
 * Ohne Sitzungszeichen (`leinwandAdresse`, nicht `medienAdresse`): das fremde
 * Modul gibt die Zeichenkette an die Audioschicht, und ein Zeichen, das nach
 * 12 Stunden wechselt, liesse eine laengst vorbereitete Kachel stumm.
 *
 * TEILEN SICH VORBEREITUNG UND QUELLE DASSELBE OBJEKT, BLEIBT ALLES STEHEN.
 * Foundry baut `doc.flags` als tiefe Kopie von `_source.flags`. Eine Klasse,
 * die das anders haelt, bekaeme sonst den Schluessel auf die Platte; dann
 * lieber `beneos://` und ein stummes Modul.
 *
 * @returns {number} wie viele Werte umgeschrieben wurden
 */
export function fremdLeserVorbereiten(doc) {
  let zahl = 0
  const setzeEin = (behaelter, k, tiefe) => {
    if (tiefe > TIEFE) return
    const wert = behaelter[k]
    if (typeof wert === "string") {
      const neu = leinwandAdresse(schluesselfreiAdresse(wert))
      if (neu !== wert) { behaelter[k] = neu; zahl++ }
      return
    }
    if (!wert || typeof wert !== "object") return
    for (const kind of Object.keys(wert)) setzeEin(wert, kind, tiefe + 1)
  }
  for (const ns of FREMD_LESER) {
    // Je Namensraum gefangen: einer, der wirft, darf den anderen nicht mitnehmen.
    try {
      const flaggen = doc?.flags
      if (!flaggen || typeof flaggen !== "object" || !Object.hasOwn(flaggen, ns)) continue
      if (flaggen[ns] === doc?._source?.flags?.[ns]) continue
      setzeEin(flaggen, ns, 0)
    } catch (_) { /* naechster Namensraum */ }
  }
  return zahl
}

/** Die Dokumentarten aus `CONFIG`, die eine Dokumentklasse fuehren. */
function artenMitKlasse() {
  const arten = []
  for (const art of Object.keys(globalThis.CONFIG ?? {})) {
    try { if (typeof globalThis.CONFIG[art]?.documentClass === "function") arten.push(art) } catch (_) { /* naechste Art */ }
  }
  return arten
}

/** Markiert einen Prototyp, damit ein zweiter Einbau nicht doppelt wickelt. */
const FREMD_MARKE = Symbol.for("beneos.stream.fremdleser")

/**
 * Wickelt `prepareBaseData` JEDER Dokumentklasse aus `CONFIG` fuer die
 * geprueften fremden Leser (stre-T-686). Jede, weil ein fremdes Modul Flags an
 * jede Art haengen kann; `LEINWAND_FELDER` kennt nur die Arten mit eigenen
 * Adressfeldern. Eine eigene Marke, damit die Huelle auch an einer Klasse
 * sitzt, die `installStreamLeinwand` schon gewickelt hat.
 */
export function installFremdLeser() {
  for (const art of artenMitKlasse()) {
    const proto = globalThis.CONFIG[art].documentClass.prototype
    if (!proto || Object.hasOwn(proto, FREMD_MARKE)) continue
    const vorher = proto.prepareBaseData
    Object.defineProperty(proto, FREMD_MARKE, { value: true })
    proto.prepareBaseData = function beneosFremdLeser(...args) {
      const r = vorher?.apply(this, args)
      try { fremdLeserVorbereiten(this) } catch (_) { /* das Vorbereiten geht vor */ }
      return r
    }
  }
}

/**
 * Zieht die Stelle in den vorbereiteten Feldern nach: Schluessel, altes oder
 * neues Zeichen (stre-T-124 Teil M). `leinwandFelder` laesst eine fertige
 * Toradresse durch `medienAdresse` laufen, und die tauscht nur die Stelle.
 * Je Dokument gefangen; ein Dokument darf die anderen nicht aufhalten.
 *
 * Dazu die synthetischen Akteure unverknuepfter Token und die geladenen
 * Kompendiendokumente (stre-T-811), dieselben Mengen wie in `neuVorbereiten`
 * (stre-T-808): `EINGEBETTET` kennt keinen Weg vom Token zu seinem
 * synthetischen Akteur, und ein Kompendium steht in keiner Weltsammlung.
 * Ohne beide zeigte das Portraet im bearbeitbaren Blatt (`img[data-edit]`,
 * laedt der Browser direkt) nach Ablauf des alten Zeichens den leeren
 * Platzhalter des Tores.
 *
 * GRENZEN. Nichts wird gebaut oder geladen. Unter Foundry 14 ist das Delta
 * eines unverknuepften Tokens bis zum ersten Zugriff ein Getter
 * (`TokenDocument#isLazyDelta`), und schon das Lesen von `tk.delta` baut den
 * synthetischen Akteur samt Systemvorbereitung (Kalt-Review T-811). Ein
 * solcher Token wird uebersprungen; sein Akteur entsteht spaeter mit dem dann
 * gueltigen Zeichen. Ein Pack zaehlt nur mit seinen schon geladenen
 * `contents`: kein `getDocuments`, der Takt laedt also nie ein Pack. Die Token
 * einer Kompendiumszene bleiben aus, ihr Akteur hat keinen Weg in die
 * Oberflaeche (Analyse stre-T-811, B2).
 *
 * @returns {number} wie viele Felder umgeschrieben wurden
 */
export function zeichenNachziehen() {
  let zahl = 0
  // Nur die Felder, die das Schema der Art fuehrt, wie im Einbau
  // (stre-T-860, Befund B3 aus stre-T-068). Die volle Liste las unter Foundry
  // 14 die veralteten Getter Scene#background und Scene#foreground, jeder
  // Takt loggte zwei Verfallswarnungen je Szene, und ab Foundry 16 fehlen die
  // Getter. Verzweigt nach Faehigkeit, nicht nach Version, wie stre-T-850:
  // Foundry 14 traegt Hintergrund und Vordergrund in den Stufen (`Level`),
  // Foundry 13 im Szenenschema, dort bleibt alles wie bisher.
  const felderJe = {}
  const felder = (art) => (felderJe[art] ??= felderImSchema(art, globalThis.CONFIG?.[art]?.documentClass))
  const besuche = (art, doc) => {
    try { zahl += leinwandFelder(art, doc, felder(art)) } catch (_) { /* naechstes Dokument */ }
    for (const [feld, unterart] of Object.entries(EINGEBETTET[art] ?? {})) {
      for (const kind of doc?.[feld] ?? []) besuche(unterart, kind)
    }
  }
  const sammlungen = { Scene: game.scenes, Actor: game.actors, Item: game.items, Playlist: game.playlists,
    RollTable: game.tables, Macro: game.macros, User: game.users }
  for (const [art, sammlung] of Object.entries(sammlungen)) {
    for (const doc of sammlung ?? []) besuche(art, doc)
  }
  for (const szene of game.scenes ?? []) {
    for (const tk of szene?.tokens ?? []) {
      try { if (!tk.isLinked && !tk.isLazyDelta && tk.delta?.syntheticActor) besuche("Actor", tk.delta.syntheticActor) } catch (_) { /* naechster Token */ }
    }
  }
  for (const pack of game.packs ?? []) {
    for (const d of pack?.contents ?? []) besuche(d?.documentName ?? pack?.documentName, d)
  }
  return zahl
}

/**
 * Ob ein Quellwert eine Adresse ist, die eine der zwei Huellen um
 * `prepareBaseData` umschreiben kann: die schluesselfreie Form oder ein Host
 * der Zone, heute oder unter einer frueheren Basis. Alles andere haben die
 * Huellen nie veraendert.
 */
function istAdresse(wert) {
  if (typeof wert !== "string" || !wert) return false
  if (istPlatzhalter(wert)) return true
  let host = ""
  try { host = new URL(wert).host } catch (_) { return false }
  return !!host && !!erlaubteBasis(`https://${host}`)
}

/** Die Felder je Dokumentklasse, einmal ermittelt (`felderImSchema`). */
const FELDER_JE_KLASSE = new WeakMap()

/** Die tiefe Kopie, die Foundry beim Vorbereiten von `_source.flags` zieht. */
function tiefeKopie(wert) {
  const deepClone = globalThis.foundry?.utils?.deepClone
  return typeof deepClone === "function" ? deepClone(wert) : structuredClone(wert)
}

/**
 * Die eingebetteten Listen eines Dokuments als `[feld, unterart]`: aus
 * `metadata.embedded` der Klasse, ohne Metadaten aus `EINGEBETTET`.
 */
function eingebetteteListen(doc, art) {
  const eingebettet = doc?.constructor?.metadata?.embedded
  return eingebettet && typeof eingebettet === "object"
    ? Object.entries(eingebettet).map(([unterart, feld]) => [feld, unterart])
    : Object.entries(EINGEBETTET[art] ?? {})
}

/**
 * Die eingebetteten Arten, deren Effekte erst die Vorbereitung des Eltern
 * anwendet: dnd5e wendet die Verzauberung eines Gegenstands im Akteur nur bei
 * `actor._embeddedPreparation` an (`Item5e#prepareEmbeddedDocuments`), ein
 * `reset()` des Gegenstands allein liesse sie fallen. Ein Token wendet seine
 * Effekte selbst an und steht deshalb NICHT darin: sonst bekaeme die ganze
 * Szene `reset()`, und unter Foundry 14 baute das jedes faule Delta
 * (Kalt-Review T-854, Zusage von stre-T-811).
 */
const EFFEKT_DURCH_ELTERN = Object.freeze({ "Actor": Object.freeze(["Item"]) })

/** Der Wert am Punktpfad, ohne Wurf bei fehlender Stufe. */
function anPfad(wurzel, pfad) {
  let wert = wurzel
  for (const t of pfad.split(".")) wert = wert?.[t]
  return wert
}

/** Ob ein Effekt ein Leinwandfeld mit Adresse in Quelle oder Wert setzt, nur dieses Dokument. */
function eigenerEffektAufLeinwand(doc, art) {
  const ueber = doc.overrides
  if (!ueber || typeof ueber !== "object") return false
  for (const pfad of LEINWAND_FELDER[art] ?? []) {
    if (anPfad(ueber, pfad) === undefined) continue
    // Ohne Adresse auf beiden Seiten hat die Huelle nichts umgeschrieben, und
    // `neuAbleiten` laesst das Feld stehen wie `reset()`. Gemessen am
    // 05.12.2026 in der Pruefwelt 30003: 27 dnd5e-Verzauberungen auf `img` in
    // 19 Packakteuren, keine mit Adresse; sie bleiben ohne `reset()`.
    if (istAdresse(anPfad(doc._source, pfad)) || istAdresse(anPfad(doc, pfad))) return true
  }
  return false
}

/**
 * Ob ein Effekt ein Leinwandfeld mit Adresse setzt, an diesem Dokument oder an
 * einem eingebetteten aus `EFFEKT_DURCH_ELTERN` (stre-T-854). Foundry fuehrt
 * jedes von einem Effekt gesetzte Feld in `overrides`
 * (`Actor#applyActiveEffects`, dnd5e `Item5e#applyActiveEffects`). Nur lesend;
 * ein Wurf zaehlt als "ja", dann bekommt das Dokument `reset()`.
 */
function effektAufLeinwand(doc, art) {
  if (!doc || typeof doc !== "object") return false
  try {
    if (eigenerEffektAufLeinwand(doc, art)) return true
    const unterarten = EFFEKT_DURCH_ELTERN[art] ?? []
    if (!unterarten.length) return false
    for (const [feld, unterart] of eingebetteteListen(doc, art)) {
      if (!unterarten.includes(unterart)) continue
      const kinder = doc[feld]
      if (!kinder || typeof kinder[Symbol.iterator] !== "function" || typeof kinder === "string") continue
      for (const kind of kinder) if (eigenerEffektAufLeinwand(kind, kind?.documentName ?? unterart)) return true
    }
  } catch (_) { return true }
  return false
}

/**
 * Leitet die Adressen eines vorbereiteten Dokuments neu ab, samt seiner
 * eingebetteten Dokumente, ohne `reset()` (stre-T-834).
 *
 * WARUM NICHT `reset()`. Das ist eine volle Vorbereitung samt System. Gemessen
 * am 05.12.2026 in der Pruefwelt 30003 mit 4.961 geladenen
 * Kompendiendokumenten: 13,8 bis 16,2 s je Wechsel von Basis oder Schluessel,
 * synchron auf jedem Client; davon 9,4 s im `reset()` der Pack-Akteure, 2,7 s
 * in dem der Pack-Gegenstaende und 1,4 s in dem der Weltakteure.
 *
 * WIE. Gebraucht wird nur das erneute Laufen der zwei Huellen, und beide sind
 * rein: `leinwandFelder` und `fremdLeserVorbereiten`. Ihr Eingang ist der
 * Quellwert, also wird er aus `_source` wiederhergestellt, und danach laufen
 * genau sie. Das Ergebnis ist dasselbe wie nach `reset()`; der Pruefsatz
 * vergleicht jede Quellform mit einem Zwilling, der `reset()` bekommt.
 *
 * - Ein Leinwandfeld wird nur wiederhergestellt, wenn sein Quellwert eine
 *   Adresse ist und der vorbereitete Wert auch (oder gleich der Quelle). Einen
 *   anderen Quellwert hat die Huelle nie umgeschrieben, und ein vorbereiteter
 *   Wert ohne Adresse stammt von System oder Effekt; beides bleibt stehen.
 * - TRAEGT EIN FELD EINE ADRESSE, DIE NICHT AUS SEINER QUELLE STAMMT, bekommt
 *   dieses eine Dokument wie bisher `reset()` (Kalt-Review T-834). Foundry
 *   leitet solche Felder aus anderen vorbereiteten Adressen ab:
 *   `Token.ring.subject.texture` aus `texture.src`, `User.avatar` aus
 *   `character.img`, `TableResult.img` aus dem Zieldokument. Neu ableiten
 *   kann das nur die Vorbereitung selbst; es sind wenige Dokumente.
 * - VON EINEM EFFEKT GESETZT (stre-T-854, Kalt-Review T-834): Foundry wendet
 *   Effekte nach `prepareBaseData` an, also nach der Huelle
 *   (`Actor#prepareEmbeddedDocuments` ruft `applyActiveEffects`, der ein
 *   Schemafeld wie `img` per `applyField` setzt). Nach `reset()` steht dort
 *   der Effektwert, und ein Wert im Modus Addieren haengt an der Quelle. Steht
 *   ein Leinwandfeld mit Adresse in `overrides`, bekommt das Dokument deshalb
 *   `reset()`. Ein verzauberter Gegenstand zaehlt beim Akteur, weil dnd5e die
 *   Verzauberung nur in dessen `reset()` neu anwendet (`EFFEKT_DURCH_ELTERN`).
 *   Im `reset()` laeuft die Effekthuelle (`beneosLeinwandEffekt`, stre-T-855)
 *   mit, ein Effektwert mit Adresse traegt danach die Toradresse von heute.
 * - Ein Namensraum der fremden Leser wird als tiefe Kopie der Quelle neu
 *   gesetzt, wie `_initialize` es tut. Teilt er sich das Objekt schon mit der
 *   Quelle, bleibt er stehen (siehe `fremdLeserVorbereiten`).
 * - Eingebettet wird ueber `metadata.embedded` der Klasse gestiegen, also in
 *   jede Liste, die `reset()` des Elterndokuments neu vorbereitet haette, auch
 *   in Regionen oder Seiten mit fremden Flags; ohne Metadaten ueber
 *   `EINGEBETTET`.
 *
 * @returns {number} wie viele Dokumente geworfen haben
 */
function neuAbleiten(doc, art = doc?.documentName, tiefe = 0) {
  if (tiefe > EBENEN) return 0
  // Ohne Quelle gibt es nichts abzuleiten; das ist kein Dokument und zaehlt als Fehlschlag.
  if (!doc || typeof doc !== "object" || !doc._source || typeof doc._source !== "object") return 1
  let fehler = 0
  try {
    // Ein Effekt auf einem Leinwandfeld: die Vorbereitung selbst (stre-T-854).
    // Ein noch nicht gebautes Delta nicht, siehe unten.
    if (doc.isLazyDelta !== true && effektAufLeinwand(doc, art)) {
      doc.reset()
      return 0
    }
    const klasse = doc.constructor
    let felder = LEINWAND_FELDER[art] ? FELDER_JE_KLASSE.get(klasse) : undefined
    if (LEINWAND_FELDER[art] && !felder) {
      felder = felderImSchema(art, klasse)
      FELDER_JE_KLASSE.set(klasse, felder)
    }
    const quelle = doc._source
    let abgeleitet = false
    for (const pfad of felder ?? []) {
      const teile = pfad.split(".")
      const letztes = teile.pop()
      let q = quelle
      let ziel = doc
      for (const t of teile) { q = q?.[t]; ziel = ziel?.[t] }
      if (typeof ziel !== "object" || ziel === null) continue
      const vorbereitet = ziel[letztes]
      if (!istAdresse(q?.[letztes])) {
        if (istAdresse(vorbereitet)) abgeleitet = true
        continue
      }
      if (vorbereitet !== q[letztes] && !istAdresse(vorbereitet)) continue
      ziel[letztes] = q[letztes]
    }
    // Eine abgeleitete Adresse: die Vorbereitung selbst, nur fuer dieses
    // Dokument; sie bereitet auch seine eingebetteten Dokumente neu vor.
    // Nicht bei einem noch nicht gebauten Delta (Foundry 14): `Token#prepareData`
    // liest `this.actor` und baute es samt synthetischem Akteur (Kalt-Review
    // T-834, Zusage von stre-T-811). Beim spaeteren Bau ruft Foundry selbst
    // `token.reset()` (`_onDeltaMaterialized`), dann mit den neuen Einstellungen.
    if (abgeleitet && doc.isLazyDelta !== true) {
      doc.reset()
      return 0
    }
    if (felder?.length) leinwandFelder(art, doc, felder)
    const flaggen = doc.flags
    let fremd = false
    for (const ns of FREMD_LESER) {
      if (!quelle?.flags || !Object.hasOwn(quelle.flags, ns) || !flaggen || typeof flaggen !== "object") continue
      if (flaggen[ns] === quelle.flags[ns]) continue
      flaggen[ns] = tiefeKopie(quelle.flags[ns])
      fremd = true
    }
    if (fremd) fremdLeserVorbereiten(doc)
  } catch (_) { return 1 }
  // Der Abstieg ist ebenso gefangen: ein Wurf darf die Sammlungen, Token und
  // Packs danach nicht aufhalten (Kalt-Review T-834).
  try {
    for (const [feld, unterart] of eingebetteteListen(doc, art)) {
      // `TokenDocument` nennt sein `ActorDelta` als einzelnes eingebettetes
      // Dokument. VOR dem Zugriff ausgelassen: unter Foundry 14 baut schon das
      // Lesen von `token.delta` ein noch nicht gebautes Delta samt synthetischem
      // Akteur (`ActorDeltaField`, Kalt-Review T-834; Zusage von stre-T-811).
      // `Scene.reset()` laesst es ebenso aus (`sceneReset`); den synthetischen
      // Akteur behandelt die Tokenschleife in `neuVorbereiten`.
      if (unterart === "ActorDelta") continue
      // Sonst nur Listen.
      const kinder = doc[feld]
      if (!kinder || typeof kinder[Symbol.iterator] !== "function" || typeof kinder === "string") continue
      for (const kind of kinder) fehler += neuAbleiten(kind, kind?.documentName ?? unterart, tiefe + 1)
    }
  } catch (_) { fehler++ }
  return fehler
}

/** Die Einstellungen, aus denen `leinwandAdresse` die Toradresse baut. */
const EINSTELLUNGEN = new Set([SETTING.key, SETTING.base, SETTING.mode].map((s) => `${MODULE_ID}.${s}`))
let hakenGesetzt = false

/** Markiert einen Prototyp, damit ein zweiter Einbau nicht doppelt wickelt. */
const MARKE = Symbol.for("beneos.stream.leinwand")
/** Dasselbe fuer die Effekthuelle (stre-T-855). */
const MARKE_EFFEKT = Symbol.for("beneos.stream.leinwand.effekt")

/** Die Leinwandfelder, die ein Effekt gesetzt hat, noch einmal durch `leinwandFelder` (stre-T-855). */
function effektFelder(art, doc, felder) {
  const ueber = doc?.overrides
  if (!ueber || typeof ueber !== "object") return 0
  const getroffen = (felder ?? []).filter((pfad) => anPfad(ueber, pfad) !== undefined)
  return getroffen.length ? leinwandFelder(art, doc, getroffen) : 0
}

/**
 * Wickelt `prepareBaseData` der Dokumentklassen aus `CONFIG`.
 *
 * Muss im `init` laufen: die Dokumente werden vor `ready` vorbereitet, und die
 * erste Szene ist gezeichnet, bevor `ready` feuert (gemessen am 22.08.2026,
 * siehe `beneos-stream.mjs`).
 *
 * Eingebaut wird unbedingt, auch bei Modus aus und ohne Schluessel; die
 * Behandler pruefen den Schluessel beim Aufruf. Begruendung in
 * `beneos-stream.mjs` am Einbau.
 *
 * Gewickelt wird die Klasse, die `CONFIG` nennt, also auch die eines Systems
 * (dnd5e `Actor5e`). Das System bereitet zuerst vor, dann wird umgeschrieben.
 */
export function installStreamLeinwand() {
  for (const art of Object.keys(LEINWAND_FELDER)) {
    const klasse = globalThis.CONFIG?.[art]?.documentClass
    const proto = klasse?.prototype
    if (!proto) continue
    const felder = felderImSchema(art, klasse)
    if (!Object.hasOwn(proto, MARKE)) {
      const vorher = proto.prepareBaseData
      Object.defineProperty(proto, MARKE, { value: true })
      proto.prepareBaseData = function beneosLeinwand(...args) {
        const r = vorher?.apply(this, args)
        try { leinwandFelder(art, this, felder) } catch (_) { /* ein Feld darf die Vorbereitung nicht aufhalten */ }
        return r
      }
    }
    /*
     * DIE EFFEKTHUELLE (stre-T-855). Foundry wendet Effekte nach
     * `prepareBaseData` an (13: `Actor#prepareEmbeddedDocuments`; 14 zweimal,
     * Phase `initial` und `final`, auch am Token; dnd5e `Item5e`). Ein
     * Effektwert `beneos://...` bliebe roh, und das Bild luede nicht. Nach dem
     * Original laufen deshalb genau die Leinwandfelder, die in `overrides`
     * stehen, noch einmal durch `leinwandFelder`. Ohne Effekt auf einem
     * Bildfeld ist das ein Objektzugriff je Feld. Ein zweiter Lauf trifft den
     * schon umgeschriebenen Wert und laesst ihn stehen (`leinwandAdresse`
     * schreibt nur einen Platzhalter um, `zeichenAdresse` ist idempotent).
     */
    if (typeof proto.applyActiveEffects === "function" && !Object.hasOwn(proto, MARKE_EFFEKT)) {
      const effekteVorher = proto.applyActiveEffects
      Object.defineProperty(proto, MARKE_EFFEKT, { value: true })
      proto.applyActiveEffects = function beneosLeinwandEffekt(...args) {
        const r = effekteVorher.apply(this, args)
        try { effektFelder(art, this, felder) } catch (_) { /* ein Feld darf die Vorbereitung nicht aufhalten */ }
        return r
      }
    }
  }
  installFremdLeser()

  /*
   * DER SCHLUESSEL KANN SPAETER KOMMEN ODER WECHSELN, und die Basis auch. Eine
   * Welt, die ihn erst im `ready` bekommt, hat ihre Dokumente ohne ihn
   * vorbereitet, und nach einer Rotation tragen die vorbereiteten Felder den
   * alten. Beides heilt ein erneutes Laufen der zwei Huellen. Seit stre-T-834
   * leitet `neuAbleiten` dafuer nur die Adressen aus `_source` neu ab; ein
   * `reset()` je Dokument kostete mit 4.961 geladenen Kompendiendokumenten
   * rund 14 s je Wechsel. Die Basis gehoert dazu: `schluesselfreiAdresse` laesst einen fremden Host
   * stehen, und ein vorbereitetes Feld mit der alten Basis kaeme an einer
   * Schreibstelle samt Schluessel auf die Platte. Die Haken nur einmal.
   *
   * Die Sammlungen kommen aus `weltSammlungen`, derselben Liste wie im
   * Startlauf (stre-T-802): die Huelle der fremden Leser sitzt an jeder
   * Dokumentklasse, auch an Tagebuch, Karten und Nachrichten. Dazu die Nutzer
   * mit ihren Leinwandfeldern.
   *
   * Dazu die synthetischen Akteure unverknuepfter Token und die geladenen
   * Kompendiendokumente (stre-T-808). `Scene.reset()` laesst das ActorDelta
   * aus (`sceneReset`, Foundry 13.351 und 14.367), und ein Kompendium steht
   * in keiner Weltsammlung. Ohne beides zeigte ein NPC-Blatt den alten Stand,
   * und nach einem Basiswechsel speicherte es den alten Host samt Schluessel,
   * weil `schluesselfreiAdresse` ohne `zone` einen fremden Host stehen laesst.
   * Ein schon offenes Blatt haelt den alten Wert in seinem Formular
   * (Kalt-Review T-808); den faltet seit stre-T-810 das Schreibnetz, das
   * jeden Host der Zone nimmt.
   */
  if (hakenGesetzt) return
  hakenGesetzt = true
  const neuVorbereiten = (setting) => {
    // Fehlschlaege werden gezaehlt und einmal gemeldet: ein Weg, der nach
    // einem Foundry-Update systematisch wirft, bliebe sonst unsichtbar.
    // stre-T-834: Adressen neu ableiten statt `reset()`, siehe `neuAbleiten`.
    // `neuAbleiten` faengt je Dokument selbst; ein Dokument darf die anderen nicht aufhalten.
    let fehler = 0
    if (!EINSTELLUNGEN.has(setting?.key)) return
    for (const sammlung of [...weltSammlungen(), game.users]) {
      for (const d of sammlung ?? []) fehler += neuAbleiten(d)
    }
    // Den synthetischen Akteur setzt nur `ActorDelta.reset()` zurueck. Ein
    // verknuepfter Token zeigt den Akteur aus `game.actors`, der ist schon neu.
    // Ein noch nicht gebautes Delta (Foundry 14, `isLazyDelta`) bleibt
    // ungebaut: der Zugriff baute es, und es entsteht spaeter ohnehin mit den
    // neuen Einstellungen (stre-T-811, Kalt-Review).
    // Hier bleibt `reset()`: gemessen 0,28 s fuer 65 Deltas (stre-T-834), und
    // `ActorDelta.reset()` baut den synthetischen Akteur aus Basis und Delta neu.
    for (const szene of game.scenes ?? []) {
      for (const t of szene?.tokens ?? []) {
        try { if (!t.isLinked && !t.isLazyDelta) t.delta?.reset() } catch (_) { fehler++ }
      }
    }
    // `contents` fuehrt nur, was schon geladen ist; der Index ist nicht vorbereitet.
    for (const pack of game.packs ?? []) {
      for (const d of pack?.contents ?? []) fehler += neuAbleiten(d, d?.documentName ?? pack?.documentName)
    }
    if (fehler > 0) console.warn(`Beneos Stream | Neuvorbereiten: ${fehler} Dokumente oder Token nicht neu vorbereitet`)
  }
  Hooks.on("createSetting", neuVorbereiten)
  Hooks.on("updateSetting", neuVorbereiten)
  // stre-T-124 Teil M: ein neues oder verworfenes Sitzungszeichen. Kein
  // `reset()`: das Zeichen wechselt alle 12 Stunden, und eine volle
  // Neuvorbereitung kostete je Welt jede Akteursvorbereitung ein zweites Mal.
  Hooks.on("beneosStreamZeichen", () => { zeichenNachziehen() })

  /*
   * DAS SCHREIBNETZ (Kalt-Review 16.11.2026, Befund 2). Die Vorbereitung legt
   * die Toradresse mit Schluessel in die Felder, und jeder Schreiber, der einen
   * vorbereiteten Wert zurueckschickt, braechte sie auf die Platte. Gemessen am
   * selben Tag in `v14Stream` (14.367, dnd5e 5.3.3): Charakter- und
   * Fahrzeugblatt im Bearbeitungsmodus speichern `img` genau so. Die vier
   * Einzelfaenge an den Schreibstellen des Moduls bleiben als zweite Schicht.
   *
   * Beim Aendern wird das Aenderungsobjekt umgeschrieben, beim Anlegen die
   * Quelle des Dokuments: dort verlangt Foundry `updateSource`, eine Aenderung
   * der Daten wirkte nicht. Ohne Schluessel tut `schluesselfreiAdresse` nichts.
   */
  const { netz, teilFuer } = schreibNetz()
  // Dazu jede Art aus CONFIG: die Flags der geprueften fremden Leser koennen an
  // jedem Dokument haengen (stre-T-686).
  for (const art of new Set([...Object.keys(SCHREIB_FELDER), ...Object.keys(EINGEBETTET), ...artenMitKlasse()])) {
    /*
     * Ohne Schluessel gibt es keine schluesselfreie Form zu schreiben:
     * `schluesselfreiAdresse` liesse jede Adresse stehen. Der fruehe Ausstieg
     * spart das Lesen und Kopieren der Listen (dritter Kaltleser, W1). Am
     * Schluessel und nicht am Modus, wie die Leseseite (Betreiberentscheid
     * 16.11.2026, "Weiter laden").
     */
    Hooks.on(`preUpdate${art}`, (_doc, aenderung) => {
      if (!streamKey()) return
      netz(art, aenderung)
    })
    Hooks.on(`preCreate${art}`, (doc) => {
      if (!streamKey()) return
      try {
        const neu = teilFuer(art, doc?._source, 0)
        if (Object.keys(neu).length > 0) doc.updateSource(neu)
      } catch (_) { /* das Anlegen geht vor */ }
    })
  }
}

/**
 * Das Schreibnetz als reine Funktionen ueber den Feldern, die das Schema
 * gerade fuehrt (stre-T-825). `installStreamLeinwand` haengt `netz` und
 * `teilFuer` an die Haken; `heilRechner` rechnet mit derselben Regel die
 * Heilung gespeicherter Dokumente im Startlauf (`stream-felderheilen.mjs`).
 * Eine zweite Kopie der Regel gibt es damit nicht.
 */
function schreibNetz({ effektWerte = true } = {}) {
  const felderJe = {}
  for (const art of Object.keys(SCHREIB_FELDER)) {
    const vorbereitet = felderImSchema(art, globalThis.CONFIG?.[art]?.documentClass)
    felderJe[art] = SCHREIB_FELDER[art].filter((p) => vorbereitet.includes(p) || !LEINWAND_FELDER[art].includes(p))
  }
  /*
   * Eine Liste, wie sie im Haken ankommt. Foundry 14 schickt `levels` bei
   * `update({"==levels": [...]})` oder einem ForcedReplacement als Operator
   * (common/data/operators.mjs), gemessen am 16.11.2026 in 14.367 (dritter
   * Kaltleser, F2). `DataFieldOperator.get` gibt das Array darin; die Elemente
   * werden an Ort und Stelle umgeschrieben, der Operator bleibt also stehen.
   */
  const alsListe = (wert) => {
    const operator = globalThis.foundry?.data?.operators?.DataFieldOperator
    const innen = typeof operator?.get === "function" ? operator.get(wert) : wert
    return Array.isArray(innen) ? innen : null
  }
  /*
   * Ein Aenderungs- oder Quellobjekt an Ort und Stelle: die Felder der Art,
   * die eingebetteten Listen (jedes Element mit seiner Art, bis EBENEN tief)
   * und die eigenen Flags. Je Schritt gefangen: das Speichern geht vor.
   */
  const netz = (art, daten, tiefe = 0) => {
    let zahl = 0
    try { zahl += schreibFelder(daten, felderJe[art] ?? []) } catch (_) { /* das Speichern geht vor */ }
    try { zahl += eingebettet(art, daten, tiefe) } catch (_) { /* das Speichern geht vor */ }
    // Die eigenen Flags (stre-T-122 B) und die der geprueften fremden Leser
    // (stre-T-686); andere fremde bleiben, siehe FLAGGEN_FELDER.
    try { zahl += schreibFlaggen(daten, art) } catch (_) { /* das Speichern geht vor */ }
    // Der Wert einer Effektaenderung (stre-T-855).
    if (effektWerte && art === "ActiveEffect") zahl += schreibEffektWerte(daten)
    return zahl
  }
  /*
   * Die Effektaenderungen einer Quelle als ganzes Feld, gefaltet in einer
   * Kopie; nur wenn sich ein Wert aendert. Ein ArrayField wird ganz ersetzt,
   * unter dem Pfad, den die Quelle fuehrt (Foundry 14 `system.changes`).
   */
  const effektTeil = (quelle) => {
    const pfad = Array.isArray(quelle?.system?.changes) ? "system.changes" : "changes"
    const liste = pfad === "changes" ? quelle?.changes : quelle.system.changes
    if (!Array.isArray(liste)) return {}
    const kopie = JSON.parse(JSON.stringify(liste))
    return schreibEffektWerte({ changes: kopie }) > 0 ? { [pfad]: kopie } : {}
  }
  // Die Elemente eines eingebetteten Feldes, jedes mit den Feldern seiner Art.
  const eingebettet = (art, daten, tiefe) => {
    if (tiefe >= EBENEN) return 0
    let zahl = 0
    for (const [feld, kind] of Object.entries(EINGEBETTET[art] ?? {})) {
      const liste = alsListe(daten?.[feld])
      if (!liste) continue
      for (const element of liste) zahl += netz(kind, element, tiefe + 1)
    }
    return zahl
  }
  // Die Adressfelder eines Quellobjekts, flach kopiert und umgeschrieben; nur
  // was sich aendert, kommt zurueck.
  const geaendert = (quelle, felder) => {
    const kopie = {}
    for (const pfad of felder) {
      const wert = pfad.split(".").reduce((o, t) => o?.[t], quelle)
      if (typeof wert === "string") kopie[pfad] = wert
    }
    schreibFelder(kopie, felder)
    const neu = {}
    for (const [pfad, wert] of Object.entries(kopie)) {
      if (pfad.split(".").reduce((o, t) => o?.[t], quelle) !== wert) neu[pfad] = wert
    }
    return neu
  }
  const verschachtelt = (flach, start = {}) => {
    for (const [pfad, wert] of Object.entries(flach)) {
      const teile = pfad.split(".")
      let ziel = start
      for (const t of teile.slice(0, -1)) ziel = ziel[t] ??= {}
      ziel[teile.at(-1)] = wert
    }
    return start
  }
  /*
   * Die Teilaenderung, die beim Anlegen in `updateSource` geht: die Felder
   * und Flags der Art, dazu je eingebettete Liste nur die geaenderten
   * Elemente, rekursiv bis EBENEN tief.
   */
  const teilFuer = (art, quelle, tiefe) => {
    const neu = { ...geaendert(quelle, felderJe[art] ?? []), ...falteWerte(art, quelle) }
    if (effektWerte && art === "ActiveEffect") {
      try { Object.assign(neu, effektTeil(quelle)) } catch (_) { /* das Anlegen geht vor */ }
    }
    /*
     * Die eingebetteten Listen: `updateSource` gleicht Elemente ueber ihre
     * `_id` ab und laesst die uebrigen stehen, gemessen am 16.11.2026 in
     * 13.351 und 14.367 (zwei Kacheln, nur eine im Teilobjekt, beide
     * bleiben). Deshalb geht nur das geaenderte Element mit, als
     * `{_id, <feld>}`. Fehlt einem Element die `_id` oder steht eine doppelt
     * in der Liste, waere der Abgleich nicht eindeutig: dann die ganze
     * Liste als Kopie, wie bis zu diesem Stand.
     */
    if (tiefe >= EBENEN) return neu
    for (const [feld, kind] of Object.entries(EINGEBETTET[art] ?? {})) {
      const liste = quelle?.[feld]
      if (!Array.isArray(liste) || liste.length === 0) continue
      const teile = liste.map((element) => teilFuer(kind, element, tiefe + 1))
      if (teile.every((t) => Object.keys(t).length === 0)) continue
      const ids = liste.map((element) => element?._id)
      const eindeutig = ids.every((id) => typeof id === "string" && id) && new Set(ids).size === ids.length
      neu[feld] = eindeutig
        ? teile.flatMap((t, i) => (Object.keys(t).length ? [verschachtelt(t, { _id: ids[i] })] : []))
        : liste.map((element) => { const kopie = JSON.parse(JSON.stringify(element)); netz(kind, kopie, tiefe + 1); return kopie })
    }
    return neu
  }
  return { netz, teilFuer }
}

/**
 * Ein Rechner fuer die Teilaenderung, die eine gespeicherte Quelle
 * schluesselfrei macht: die Felder und Flags der Art, dazu je eingebettete
 * Liste nur die geaenderten Elemente als `{_id, ...}`. Dieselbe Regel wie beim
 * Anlegen. Einmal je Lauf gebaut, weil die Feldliste je Art aus `CONFIG`
 * gelesen wird. Die Quelle bleibt unberuehrt.
 *
 * AUSGENOMMEN SIND DIE WERTE VON EFFEKTAENDERUNGEN (stre-T-855). Das Netz
 * faltet sie beim Aendern und Anlegen; gespeicherte Werte umzuschreiben waere
 * eine Migration, und die verlangt einen Entscheid statt eines stillen
 * Startlaufs (Auftrag stre-T-855, Bedarf an orch gemeldet). Ein gespeicherter
 * Platzhalter laedt ohnehin, die Effekthuelle bereitet ihn vor.
 *
 * @returns {(art: string, quelle: object) => object} leer, wenn nichts zu falten ist
 */
export function heilRechner() {
  const { teilFuer } = schreibNetz({ effektWerte: false })
  return (art, quelle) => teilFuer(art, quelle, 0)
}

/** Je Dokumentart die eingebetteten Felder und ihre Art, fuer Schreiber ausserhalb des Netzes. */
export function eingebetteteFelder(art) {
  return EINGEBETTET[art] ?? {}
}
