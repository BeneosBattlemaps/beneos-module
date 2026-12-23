/**
 * stream-export.mjs - kein Schluessel in einem Export, und beim Hereinkommen
 * die Toradresse zurueck unter fremde Flags (stre-T-134, Weg A).
 *
 * WARUM. Seit stre-T-128 tragen Werte unter dem Flag eines fremden Moduls die
 * Toradresse mit dem Streamschluessel, weil etwa monks-active-tiles sein
 * `audiofile` roh spielt. Jeder Export trug diesen Schluessel mit hinaus: die
 * JSON-Datei, das Kompendium, das Abenteuer. Wer die Datei weitergab, gab den
 * Zugang mit.
 *
 * DER TRICHTER. Foundry 13 baut jeden clientseitigen Export ueber
 * `ClientDocument#toCompendium` (client-document.mjs:1122): `exportToJSON`,
 * `CompendiumCollection#importDocument`, das Ziehen ins Kompendium, den
 * Ordnerexport und den Abenteuerexport (adventure-exporter.mjs:315, dort mit
 * `clearFlags: false`). Einen Haken gibt es dort nicht, also wird die Methode
 * an jeder Dokumentklasse aus `CONFIG` gewickelt. Die Huelle ruft zuerst, was
 * vorher dort stand, und bearbeitet danach das Ergebnis. So bleibt sie mit den
 * Huellen anderer Module vertraeglich, vor wie nach ihr. Erbt die Klasse ihre
 * Methode (dnd5e: `Actor5e` von `Actor`), wird die Elternmethode erst beim
 * Aufruf gesucht; sonst ginge eine Huelle, die ein Modul spaeter an `Actor`
 * legt, verloren (scene-packer, Kalt-Review W1).
 *
 * DIE WANDLUNG, auf dem Ergebnis und nie auf `_source`. `toCompendium` gibt
 * ein frisches `toObject()` zurueck; die Welt behaelt, was sie hatte, und
 * spielt wie vorher.
 *   1. Eigenes HTML: jedes Bild mit Toradresse wird Form (a), wie beim
 *      Speichern (`htmlTiefSchluesselfrei`).
 *   2. Jede Toradresse, ganz oder mitten im Text, auch unter fremden Flags,
 *      wird `beneos://` (`schluesselfreiAdresse`). Unter fremden Flags heilt
 *      der Import sie zurueck, siehe unten.
 *   3. Eine Toradresse, die sich nicht rundlaufend wandeln laesst, oder eine
 *      unter einem frueheren Tor der Zone verliert ihr Schluesselstueck: `-`.
 *      Sie ist danach tot statt undicht.
 *   4. Steht der Schluessel von heute danach noch irgendwo, roh oder als
 *      `encodeURIComponent`, wird er `-`.
 *   5. Steht er danach noch im ganzen JSON, etwa in einem Eigenschaftsnamen
 *      oder tiefer als 40 Ebenen, wirft der Export (Kalt-Review W4).
 * Wirft die Wandlung, wirft der Export. Ein Rohergebnis truege den Schluessel.
 *
 * Eigene <video>-, <audio>- und <source>-Adressen im HTML stehen seit
 * stre-T-147 in Form (m): Maske in `src`, freie Form in `data-beneos-src`.
 * Dort steht kein Schluessel, der Export laesst sie, und nach dem Import setzt
 * die Anzeige die Toradresse wieder im DOM.
 *
 * DAS HEILEN. Ein Import legt die Daten mit `beneos://` unter fremden Flags an.
 * Die Spielleitung, die ihn ausgeloest hat, schreibt dort die Toradresse mit
 * ihrem Schluessel zurueck, als ganzen Wert und mitten im Text, denn der
 * Export wandelt beides (Kalt-Review W2). Der Pfadlauf hier folgt der Regel
 * des Startlaufs in `stream-fremdflaggen.mjs` (eigene Flags nie, Flags in
 * Listen nicht). Gehoert wird auf `create<Art>` und
 * `update<Art>`: diese Haken ruft Foundry auch bei `noHook`
 * (client-backend.mjs:146 und :299), und genau so schreiben `importFromJSON`
 * (client-document.mjs:1066) und der Abenteuerimport (adventure.mjs:166-169).
 * Eingebettete Dokumente, die mit ihrem Elternteil kommen, feuern keinen
 * eigenen Haken; das Elternteil heilt sie mit, Enkel eingeschlossen (Effekt
 * unter Gegenstand unter Akteur, Kalt-Review W5). Ein Einzelkind wie das
 * `ActorDelta` eines Tokens ist keine Sammlung und bleibt aussen vor. Damit heilen auch die stummen
 * Importe aus der Zeit stre-T-102 bis stre-T-128, sobald sie jemand schreibt.
 *
 * Seit stre-T-135 E2 (Betreiberentscheid R27) heilt derselbe Lauf auch eine
 * Toradresse des eigenen Tors mit dem Schluessel eines anderen Kontos auf den
 * eigenen. Beide Ersetzungen greifen nur an freien Treffern: eine Adresse, die
 * in einer anderen Adresse steckt (Anfrage, Pfad), ginge an deren Host, und
 * dort landet nie der eigene Schluessel (`stehtFrei`).
 *
 * UNTER DEN GEPRUEFTEN FREMDEN LESERN WIRD GEFALTET, NICHT GEHEILT
 * (stre-T-686, `FREMD_LESER`). Sie lesen die vorbereiteten Flags, und dort
 * setzt `stream-leinwand.mjs` den Schluessel ein. Auf der Platte gehoert
 * darunter `beneos://`. Jeder ganze Wert, der eine Toradresse des eigenen Tors
 * traegt, mit welchem Schluessel auch immer, wird hier schluesselfrei
 * geschrieben. Gebraucht wird das fuer Schreiber mit `noHook`, an denen das
 * Schreibnetz vorbeilaeuft; der Vorfilter spricht deshalb auch auf jede
 * Schluesselstelle an. Das `update` des Faltens findet nichts mehr, also kein
 * Pingpong. Andere fremde Namensraeume heilen wie oben.
 *
 * Gemeldet wird nie eine Adresse und nie ein Schluessel.
 * Pruefsatz: `stream-export.test.mjs`, Sabotagen im Satz `export`.
 */
import { MODULE_ID, freiFormOhneSchluessel, streamKey, schluesselfreiAdresse, leinwandAdresse, istFremdLeser, istPlatzhalter, schluesselStellen } from "./stream-settings.mjs"
import { htmlTiefSchluesselfrei } from "./stream-html.mjs"
import { TOR_IM_TEXT, SCHLUESSELSTUECK, wandle, istMaskiert } from "./stream-tormaske.mjs"

const MARKE = Symbol.for("beneos.stream.export")

/** Die Formen des heutigen Schluessels, nach denen zuletzt gesucht wird. */
function schluesselFormen() {
  const k = streamKey()
  // Ein sehr kurzer Wert waere als Teilstring auch in gewoehnlichem Text zu
  // finden. Ein echter Schluessel ist laenger; die Masken davor greifen ohnehin.
  if (k.length < 8) return []
  return [...new Set([k, encodeURIComponent(k)])]
}

function textFrei(text, formen) {
  // Eine maskierte Adresse bleibt: im `href` eines Links verwuerfe die
  // Bereinigung beim Einlesen jedes beneos:// (Kalt-Review stre-T-142 W2).
  // Erst die freie Form mit Schluessel, auch mit einem frueheren (stre-T-1467).
  let neu = freiFormOhneSchluessel(text).replace(TOR_IM_TEXT, (a) => (istMaskiert(a) ? a : wandle(a)))
  for (const form of formen) if (neu.includes(form)) neu = neu.split(form).join("-")
  return neu
}

function tief(wert, formen, tiefe, zahl) {
  if (tiefe > 40 || !wert || typeof wert !== "object") return
  for (const k of Object.keys(wert)) {
    const v = wert[k]
    if (typeof v === "string") {
      const neu = textFrei(v, formen)
      if (neu !== v) { wert[k] = neu; zahl.n++ }
    } else if (v && typeof v === "object") {
      tief(v, formen, tiefe + 1, zahl)
    }
  }
}

/**
 * Macht Exportdaten AN ORT UND STELLE schluesselfrei.
 *
 * @param {object} daten das Ergebnis von `toCompendium`, nie `_source`
 * @returns {number} wie viele Zeichenketten sich geaendert haben
 */
export function exportSchluesselfrei(daten) {
  if (!daten || typeof daten !== "object") return 0
  if (streamKey()) htmlTiefSchluesselfrei(daten)
  const zahl = { n: 0 }
  const formen = schluesselFormen()
  tief(daten, formen, 0, zahl)
  // Schritt 5: was der Lauf nicht erreicht, haelt den Export an.
  const rest = JSON.stringify(daten)
  if (formen.some((form) => rest.includes(form))) throw new Error("Beneos Stream | Schluessel nach der Wandlung")
  return zahl.n
}

function wickleExport(proto) {
  if (!proto || Object.hasOwn(proto, MARKE)) return
  if (typeof proto.toCompendium !== "function") return
  const eigen = Object.hasOwn(proto, "toCompendium") ? proto.toCompendium : null
  const eltern = Object.getPrototypeOf(proto)
  Object.defineProperty(proto, MARKE, { value: true })
  proto.toCompendium = function beneosExport(...args) {
    const daten = (eigen ?? eltern.toCompendium).apply(this, args)
    try {
      exportSchluesselfrei(daten)
    } catch (_e) {
      // Ohne Fehlertext: er kann eine Adresse tragen.
      throw new Error("Beneos Stream | Export angehalten, die Daten liessen sich nicht schluesselfrei machen")
    }
    return daten
  }
}

const MARKE_TEXT = Symbol.for("beneos.stream.export.text")

/**
 * Wickelt `export` einer Chatnachricht (stre-T-142 C). Der Chatlog-Export ruft
 * je Nachricht `m.export()` (v13 chat-message.mjs:547, v14 :593) und schreibt
 * den Text in eine Datei; die Huelle um `toCompendium` greift dort nicht.
 *
 * Die Methode wird erst beim Aufruf aufgeloest, damit eine spaeter gesetzte
 * Elternmethode gilt. Anders als beim Kompendium wirft die Huelle nicht: ein
 * Wurf braeche den ganzen Log ab, und `textFrei` ersetzt zuletzt jede
 * Schluesselform, also bleibt kein Rest. Ohne Schluessel kommt der Text
 * unveraendert zurueck.
 */
function wickleTextExport(proto) {
  if (!proto || Object.hasOwn(proto, MARKE_TEXT)) return
  const eigen = Object.hasOwn(proto, "export") ? proto.export : null
  const eltern = Object.getPrototypeOf(proto)
  Object.defineProperty(proto, MARKE_TEXT, { value: true })
  proto.export = function beneosTextExport(...args) {
    const text = (eigen ?? eltern.export).apply(this, args)
    if (typeof text !== "string" || !streamKey()) return text
    return textFrei(text, schluesselFormen())
  }
}

/* ------------------------------------------------------------- Heilen */

function darfHeilen(doc, userId) {
  if (!globalThis.game?.user?.isGM) return false
  if (userId !== globalThis.game.user.id) return false
  if (!streamKey()) return false
  if (!doc || doc.pack || doc.parent?.pack) return false
  return true
}

const PLATZHALTER_IM_TEXT = /beneos:\/\/[^\s"'<>]+/gi

/*
 * stre-T-135 E2 (Betreiberentscheid R27): eine Toradresse des heutigen Tors
 * mit dem Schluessel eines ANDEREN Kontos wird die Toradresse mit dem eigenen.
 * Das Stueck `-` (maskiert) und die Form `z.` bleiben, ebenso jeder fremde
 * Host und jede Adresse, die nicht rundlaeuft (`schluesselfreiAdresse` laesst
 * sie dann unveraendert).
 *
 * Getauscht wird NUR das Schluesselstueck. TOR_IM_TEXT nimmt Folgezeichen mit
 * (Komma, Entitaet, Anfrage); der Rundlauf wuerde sie neu kodieren und den
 * Text dahinter verfaelschen. Der Rundlauf belegt nur, dass die Adresse zum
 * eigenen Tor gehoert, und liefert die Schreibweise des eigenen Schluessels.
 */
function eigenerSchluessel(adresse) {
  // Nur https: der Schluessel geht nie ueber eine unverschluesselte Adresse.
  if (!/^https:\/\//i.test(adresse)) return adresse
  const t = SCHLUESSELSTUECK.exec(adresse)
  if (!t) return adresse
  const k = t[4]
  if (k === "-" || k.startsWith("z.")) return adresse
  // Regex und URL-Zerleger muessen dieselben Stuecke sehen (Rueckstrich,
  // Punktsegmente); sonst bleibt die Adresse, wie sie ist.
  let seg
  try { seg = new URL(adresse).pathname.split("/").filter(Boolean) } catch (_e) { return adresse }
  if (seg[0] !== t[3] || seg[1] !== k) return adresse
  const frei = schluesselfreiAdresse(adresse)
  if (frei === adresse) return adresse
  const tor = SCHLUESSELSTUECK.exec(leinwandAdresse(frei))
  if (!tor || tor[4] === k) return adresse
  return `${t[1]}/${t[3]}/${tor[4]}${adresse.slice(t[0].length)}`
}

/**
 * Steht der Treffer an `off` frei, also nicht IN einer anderen Adresse? Gelesen
 * wird der Text links bis zur naechsten Grenze (voriger Treffer, `<`, `>`,
 * Anfuehrungszeichen, Zeilenumbruch). Traegt er `/`, `\` oder ein `:` vor
 * einem Nicht-Leerzeichen, steckt der Treffer in einer Adresse, deren Host ihn
 * bekaeme (Anfrage, Pfad, Attribut mit Leerraum). Dort wird nie der eigene
 * Schluessel eingesetzt. Ein ganzer Attributwert (`="..."`) ist frei.
 */
const GRENZE_LINKS = /[<>"'\n\r]/
function stehtFrei(text, off, ab) {
  let i = off
  while (i > ab && !GRENZE_LINKS.test(text[i - 1])) i--
  return !/[/\\]|:\S/.test(text.slice(i, off))
}

/** Ersetzt jeden freien Treffer von `muster` mit `tausch`, zaehlt die Wechsel. */
function ersetzeFrei(text, muster, tausch, zahl) {
  let ab = 0
  return text.replace(muster, (a, ...rest) => {
    const off = rest[rest.length - 2]
    const frei = stehtFrei(text, off, ab)
    ab = off + a.length
    if (!frei) return a
    const e = tausch(a)
    if (e !== a) zahl.n++
    return e
  })
}

/**
 * Jedes freie `beneos://` im Wert, ganz oder mitten im Text, wird Toradresse;
 * jede freie Toradresse mit fremdem Schluessel wird die mit dem eigenen.
 */
function heileWert(wert, zahl, tiefe) {
  if (typeof wert === "string") {
    let neu = wert
    if (neu.toLowerCase().includes("beneos://")) neu = ersetzeFrei(neu, PLATZHALTER_IM_TEXT, leinwandAdresse, zahl)
    if (!neu.includes("://")) return neu
    return ersetzeFrei(neu, TOR_IM_TEXT, eigenerSchluessel, zahl)
  }
  if (tiefe > 40 || !wert || typeof wert !== "object") return wert
  if (Array.isArray(wert)) return wert.map((w) => heileWert(w, zahl, tiefe + 1))
  const kopie = {}
  for (const [k, v] of Object.entries(wert)) kopie[k] = heileWert(v, zahl, tiefe + 1)
  return kopie
}

/**
 * Faltet jeden ganzen Wert, der eine Toradresse des eigenen Tors ist, in die
 * schluesselfreie Form (stre-T-686). Fuer die geprueften fremden Leser.
 * Text mit Adressen mitten darin (HTML) heilt wie bei jedem fremden Modul,
 * denn diese Leser bekommen dort keine vorbereitete Adresse.
 */
function falteWert(wert, zahl, tiefe) {
  if (typeof wert === "string") {
    const neu = schluesselfreiAdresse(wert)
    if (neu !== wert) { zahl.n++; return neu }
    if (istPlatzhalter(wert)) return wert
    return heileWert(wert, zahl, tiefe)
  }
  if (tiefe > 40 || !wert || typeof wert !== "object") return wert
  if (Array.isArray(wert)) return wert.map((w) => falteWert(w, zahl, tiefe + 1))
  const kopie = {}
  for (const [k, v] of Object.entries(wert)) kopie[k] = falteWert(v, zahl, tiefe + 1)
  return kopie
}

/**
 * Die Aenderung fuer die fremden Flags eines Quellobjekts, oder null: je
 * Fundstelle der ganze oberste Wert `<pfad>flags.<ns>`, auch tiefer im Objekt
 * (Prototyp-Token). `ohne` nimmt die eingebetteten Sammlungen aus. Unter den
 * geprueften fremden Lesern gefaltet, unter allen anderen geheilt.
 */
function fremdAenderung(quelle, ohne) {
  let aenderung = null
  const besuche = (wert, pfad, tiefe) => {
    if (tiefe > 40 || !wert || typeof wert !== "object" || Array.isArray(wert)) return
    for (const [k, v] of Object.entries(wert)) {
      if (tiefe === 0 && ohne.has(k)) continue
      if (k !== "flags" || !v || typeof v !== "object" || Array.isArray(v)) { besuche(v, `${pfad}${k}.`, tiefe + 1); continue }
      for (const [ns, inhalt] of Object.entries(v)) {
        if (ns === MODULE_ID) continue
        const zahl = { n: 0 }
        const neu = istFremdLeser(ns) ? falteWert(inhalt, zahl, 0) : heileWert(inhalt, zahl, 0)
        if (!zahl.n) continue
        aenderung ??= {}
        aenderung[`${pfad}flags.${ns}`] = neu
      }
    }
  }
  besuche(quelle, "", 0)
  return aenderung
}

const sammlungen = (doc) => doc?.constructor?.metadata?.embedded ?? {}

/** Heilt die Kinder je Sammlung in einem Schreibvorgang, danach deren Kinder. */
async function heileKinder(doc, tiefe) {
  if (tiefe > 4) return 0
  let schreibe = 0
  for (const klasse of Object.keys(sammlungen(doc))) {
    const sammlung = doc.getEmbeddedCollection?.(klasse)
    if (typeof sammlung?.[Symbol.iterator] !== "function") continue
    const kinder = [...sammlung]
    const teile = []
    for (const kind of kinder) {
      const a = kind?.id ? fremdAenderung(kind.toObject(), new Set(Object.values(sammlungen(kind)))) : null
      if (a) teile.push({ ...a, _id: kind.id })
    }
    if (teile.length) { await doc.updateEmbeddedDocuments(klasse, teile); schreibe++ }
    for (const kind of kinder) schreibe += await heileKinder(kind, tiefe + 1)
  }
  return schreibe
}

/**
 * Schreibt unter den fremden Flags eines Dokuments und aller eingebetteten
 * Dokumente darunter jedes freie `beneos://` als Toradresse zurueck und jede
 * freie Toradresse mit fremdem Schluessel mit dem eigenen. Gibt die Zahl der
 * Schreibvorgaenge zurueck.
 */
export async function heile(doc) {
  const eigen = fremdAenderung(doc.toObject(), new Set(Object.values(sammlungen(doc))))
  let schreibe = 0
  if (eigen) { await doc.update(eigen); schreibe++ }
  return schreibe + await heileKinder(doc, 0)
}

async function heileSicher(doc) {
  // Das eigene Update feuert `update<Art>` wieder; es traegt nichts mehr, das
  // heilen wuerde, und faellt dort am Vorfilter.
  try {
    return await heile(doc)
  } catch (_e) {
    console.warn(`Beneos Stream | Import: fremde Flags von ${doc?.documentName ?? "Dokument"} ${doc?.id ?? "?"} nicht geheilt`)
    return 0
  }
}

/** Vorfilter fuer `update<Art>`: traegt die Aenderung etwas, das heilen oder falten wuerde? */
// Dieselbe Regel wie beim Heilen, auf den Werten selbst und nicht auf ihrer
// JSON-Form: dort verschoeben Escapes die Grenzen (Nachpruefung T-135). Dazu
// jede Schluesselstelle (stre-T-686): eine Toradresse mit dem eigenen
// Schluessel heilt nicht, unter einem geprueften fremden Leser wird sie aber
// gefaltet. Zaehlen genuegt hier, denn der Lauf entscheidet am Wert selbst.
const traegtPlatzhalter = (wert) => {
  const zahl = { n: 0 }
  try {
    heileWert(wert, zahl, 0)
    return zahl.n > 0 || schluesselStellen(JSON.stringify(wert)) > 0
  } catch (_e) { return false }
}

/**
 * Wickelt `toCompendium` an jeder Dokumentklasse aus `CONFIG` und setzt die
 * Haken fuer das Heilen. Unbedingt eingebaut, die Behandler pruefen den
 * Schluessel selbst, wie Leinwand und Schreibnetz.
 */
const BEHORCHT = new Set()

export function installStreamExport() {
  const config = globalThis.CONFIG ?? {}
  for (const art of Object.keys(config)) {
    const klasse = config[art]?.documentClass
    if (typeof klasse !== "function") continue
    wickleExport(klasse.prototype)
    if (art === "ChatMessage") wickleTextExport(klasse.prototype)
    // Ein zweiter Einbau setzt keinen Haken doppelt; sonst heilte jedes
    // Dokument zweimal.
    if (BEHORCHT.has(art)) continue
    BEHORCHT.add(art)
    globalThis.Hooks.on(`create${art}`, (doc, _optionen, userId) => {
      if (!darfHeilen(doc, userId)) return undefined
      return heileSicher(doc)
    })
    globalThis.Hooks.on(`update${art}`, (doc, aenderung, _optionen, userId) => {
      if (!darfHeilen(doc, userId) || !traegtPlatzhalter(aenderung)) return undefined
      return heileSicher(doc)
    })
  }
}
