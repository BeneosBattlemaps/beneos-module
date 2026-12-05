/**
 * stream-fremdleser.test.mjs
 *
 * Pruefsatz zu stre-T-686: DIE GEPRUEFTEN FREMDEN LESER BEKOMMEN DIE
 * TORADRESSE NUR IM VORBEREITETEN FLAG.
 *
 *   node scripts/stream/stream-fremdleser.test.mjs
 *
 * Rueckgabewert 0 heisst alle Faelle gruen, 1 heisst mindestens einer rot.
 * Jede Probe ist im Sabotagelaeufer bewacht (`tools/stream-sabotagen.mjs`,
 * Satz `fremdleser`).
 *
 * WARUM. Seit stre-T-128 stand unter `flags.monks-active-tiles` und
 * `flags.pin-cushion` die Toradresse mit dem Streamschluessel, weil diese
 * Module ihre Werte roh abspielen. Auf der Platte (`data/scenes`) und in jeder
 * Ordnerkopie der Welt stand damit der Schluessel. Gemessen in der Pruefwelt
 * 30003: 52 Stellen, alle als ganzer Wert (Plan T-686, Abschnitt 1).
 *
 * WIE. Beide Module lesen die VORBEREITETEN Flags (`doc.flags`, `getFlag`).
 * Foundry baut `doc.flags[ns]` als tiefe Kopie von `_source.flags[ns]`. Die
 * Huelle um `prepareBaseData` setzt den Schluessel in diese Kopie, `_source`
 * bleibt `beneos://`. Das Schreibnetz faltet jede Toradresse, die ein
 * Schreiber aus der Kopie zurueckschickt.
 *
 * Die Klassen unten bauen das nach: `flags` ist eine tiefe Kopie der Quelle,
 * `reset()` baut sie neu und bereitet vor, `getFlag` liest die Kopie.
 * Gezaehlt wird der Schluessel, nie ausgegeben.
 */
import { installiereFoundry, pruefstand, haken } from "../../tools/lib/foundry-attrappe.mjs"

const { SETTING, assetUrl, platzhalterAdresse, MODULE_ID } = await import("./stream-settings.mjs")

const GATE = "https://gate.beneos.stream"
const SCHLUESSEL = "pk_pruefsatz_fremdleser_01"
const NEU = "pk_pruefsatz_fremdleser_02"
const ALTER = "pk_pruefsatz_fremdleser_alt"
let schluessel = SCHLUESSEL

const einstellungen = {
  get [SETTING.key]() { return schluessel },
  [SETTING.base]: GATE,
  [SETTING.mode]: true,
}
installiereFoundry({ einstellungen })

const settings = await import("./stream-settings.mjs")
const { installStreamLeinwand } = await import("./stream-leinwand.mjs")
const { applyStreamAddresses } = await import("./stream-install.mjs")
const { installStreamExport } = await import("./stream-export.mjs")

const t = pruefstand("stre-T-686: fremde Leser bekommen die Toradresse nur im vorbereiteten Flag")

const MAT = "monks-active-tiles"
const PIN = "pin-cushion"
const ANDERES = "monks-sound-enhancements"
const REL = "beneos_bm_pruefsatz"
const VAR = "4k"
const KLANG = "beneos_assets/cloud/maps/pruef/pruef-klang.ogg"
const BILD = "beneos_assets/cloud/maps/pruef/pruef-bild.webp"
const TOR = (p) => assetUrl(REL, VAR, p)
const FREI = (p) => platzhalterAdresse(REL, VAR, p)
const MIT = (k, p) => TOR(p).replace(`/${encodeURIComponent(schluessel)}/`, `/${k}/`)
const kopie = (x) => JSON.parse(JSON.stringify(x))
const zaehle = (wert, k = SCHLUESSEL) => JSON.stringify(wert).split(k).length - 1

/* ------------------------------------------------------------- Attrappen */

class Dokument {
  static metadata = { embedded: {} }
  constructor(name, quelle) {
    this.documentName = name
    this._source = quelle
    this.id = quelle._id
    this.reset()
  }
  // Wie DataModel._initialize: flags ist eine tiefe Kopie der Quelle.
  reset() {
    this.flags = kopie(this._source.flags ?? {})
    // stre-T-808: ein Akteur mit Bild, wie das Leinwandfeld Actor.img.
    if ("img" in this._source) this.img = this._source.img
    this.prepareBaseData()
  }
  prepareBaseData() {}
  getFlag(ns, k) { return this.flags?.[ns]?.[k] }
  toObject() { return kopie(this._source) }
  toCompendium() { return this.toObject() }
}
class Kachel extends Dokument {}
class Notiz extends Dokument {}
class Akteur extends Dokument {}
class Gegenstand extends Dokument {}
class Effekt extends Dokument {}
class Szene extends Dokument {}
// Eine Art, die weder Leinwandfelder noch eingebettete Listen hat.
class Region extends Dokument {}
class Tagebuch extends Dokument {}
class Kartenstapel extends Dokument {}
class Nachricht extends Dokument {}

globalThis.CONFIG.Tile = { documentClass: Kachel }
globalThis.CONFIG.Note = { documentClass: Notiz }
globalThis.CONFIG.Actor = { documentClass: Akteur }
globalThis.CONFIG.Item = { documentClass: Gegenstand }
globalThis.CONFIG.ActiveEffect = { documentClass: Effekt }
globalThis.CONFIG.Scene = { documentClass: Szene }
globalThis.CONFIG.Region = { documentClass: Region }
globalThis.CONFIG.JournalEntry = { documentClass: Tagebuch }
globalThis.CONFIG.Cards = { documentClass: Kartenstapel }
globalThis.CONFIG.ChatMessage = { documentClass: Nachricht }

installStreamLeinwand()
installStreamExport()

const kachel = (flags) => new Kachel("Tile", { _id: "kachel000000001", flags })
const audio = (doc) => doc.flags?.[MAT]?.actions?.[0]?.data?.audiofile
const matFlags = (wert) => ({ [MAT]: { actions: [{ command: "playsound", data: { audiofile: wert } }] } })

/* ------------------------------------------------------------- Vorbedingung */

t.abschnitt("Vorbedingung")
t.gleich("die Toradresse traegt den Schluessel", zaehle(TOR(KLANG)), 1)
t.gleich("die schluesselfreie Form beginnt mit beneos://", FREI(KLANG).startsWith("beneos://"), true)
t.gleich("die Liste nennt monks-active-tiles und pin-cushion",
  JSON.stringify(settings.FREMD_LESER), JSON.stringify([MAT, PIN]))

/* ------------------------------------------------------------- Vorbereiten */

t.abschnitt("F-1, F-2: Vorbereiten setzt den Schluessel nur in die Kopie")
{
  const k = kachel(matFlags(FREI(KLANG)))
  t.gleich("F-1 vorbereitet: Toradresse mit dem Schluessel von heute", audio(k), TOR(KLANG))
  t.gleich("F-1 _source bleibt beneos://", k._source.flags[MAT].actions[0].data.audiofile, FREI(KLANG))
  t.gleich("F-1 toObject traegt keinen Schluessel", zaehle(k.toObject()), 0)
  // Eine Klasse, deren vorbereitete Flags die Quelle SIND: dann bleibt alles stehen.
  const geteilt = new Kachel("Tile", { _id: "kachel000000002", flags: matFlags(FREI(KLANG)) })
  geteilt.flags = geteilt._source.flags
  geteilt.prepareBaseData()
  t.gleich("F-1 geteiltes Objekt: die Quelle bekommt keinen Schluessel", zaehle(geteilt._source), 0)
  schluessel = ""
  const ohne = kachel(matFlags(FREI(KLANG)))
  schluessel = SCHLUESSEL
  t.gleich("F-2 ohne Schluessel: vorbereitet bleibt beneos://", audio(ohne), FREI(KLANG))
}

t.abschnitt("F-3: andere Felder und eingebettete Arten")
{
  const k = kachel({ [MAT]: { files: [{ id: "a", name: FREI(KLANG) }] } })
  t.gleich("F-3 files[].name: vorbereitet Toradresse", k.flags[MAT].files[0].name, TOR(KLANG))
  t.gleich("F-3 files[].name: Quelle frei", zaehle(k._source), 0)
  const n = new Notiz("Note", { _id: "notiz0000000001", flags: { [PIN]: { showImageExplicitSource: FREI(BILD) } } })
  t.gleich("F-3 pin-cushion an der Notiz: vorbereitet Toradresse", n.getFlag(PIN, "showImageExplicitSource"), TOR(BILD))
  t.gleich("F-3 pin-cushion: Quelle frei", n._source.flags[PIN].showImageExplicitSource, FREI(BILD))
  const g = new Gegenstand("Item", { _id: "gegenstand00001", flags: { [MAT]: { a: FREI(KLANG) } } })
  const e = new Effekt("ActiveEffect", { _id: "effekt000000001", flags: { [MAT]: { a: FREI(KLANG) } } })
  t.gleich("F-3 Gegenstand: vorbereitet Toradresse", g.flags[MAT].a, TOR(KLANG))
  t.gleich("F-3 Effekt: vorbereitet Toradresse", e.flags[MAT].a, TOR(KLANG))
  const r = new Region("Region", { _id: "region000000001", flags: { [MAT]: { a: FREI(KLANG) } } })
  t.gleich("F-3 eine Art ohne Leinwandfelder: vorbereitet Toradresse", r.flags[MAT].a, TOR(KLANG))
}

t.abschnitt("F-4, F-5: was bleibt")
{
  const k = kachel({ [ANDERES]: { klang: FREI(KLANG) } })
  t.gleich("F-4 fremder Namensraum ausserhalb der Liste: vorbereitet unveraendert", k.flags[ANDERES].klang, FREI(KLANG))
  const eigen = kachel({ [MAT]: { actions: [{ data: { audiofile: "sounds/eigen.ogg" } }], notiz: `<p><img src="${FREI(BILD)}"></p>` } })
  t.gleich("F-5 lokaler Pfad unter monks-active-tiles bleibt", audio(eigen), "sounds/eigen.ogg")
  t.gleich("F-5 HTML unter monks-active-tiles bleibt", eigen.flags[MAT].notiz, `<p><img src="${FREI(BILD)}"></p>`)
  const fremdHost = "https://fremd.example/a/pk_x_000000000000000/beneos_bm_x/4k/y.ogg"
  const f = kachel(matFlags(fremdHost))
  t.gleich("F-5 fremder Host unter monks-active-tiles bleibt", audio(f), fremdHost)
  const own = kachel({ [MODULE_ID]: { stream: { video: FREI(BILD) } } })
  t.gleich("F-5 eigenes Flag: die fremde Huelle laesst es stehen", own.flags[MODULE_ID].stream.video, FREI(BILD))
}

t.abschnitt("F-6, F-14c: Schluesselwechsel und alter Schluessel in der Quelle")
{
  const k = kachel(matFlags(FREI(KLANG)))
  schluessel = NEU
  k.reset()
  const neu = audio(k)
  schluessel = SCHLUESSEL
  t.gleich("F-6 nach reset: der neue Schluessel", zaehle(neu, NEU), 1)
  t.gleich("F-6 nach reset: der alte steht nicht mehr darin", zaehle(neu, SCHLUESSEL), 0)
  const alt = kachel(matFlags(MIT(ALTER, KLANG)))
  t.gleich("F-14c alter Schluessel in der Quelle: vorbereitet der von heute", audio(alt), TOR(KLANG))
  t.gleich("F-14c die Quelle bleibt bis zum Startlauf", alt._source.flags[MAT].actions[0].data.audiofile, MIT(ALTER, KLANG))
}

t.abschnitt("F-9: die Lesestelle von Monk's Active Tiles")
{
  const k = kachel(matFlags(FREI(KLANG)))
  t.gleich("F-9 getFlag liefert die Toradresse", k.getFlag(MAT, "actions")[0].data.audiofile, TOR(KLANG))
  t.gleich("F-9 JSON von toObject ohne Schluessel", zaehle(JSON.stringify(k.toObject())), 0)
}

t.abschnitt("F-16: Export nach dem Vorbereiten")
{
  const k = kachel(matFlags(FREI(KLANG)))
  t.gleich("F-16 toCompendium ohne Schluessel", zaehle(k.toCompendium()), 0)
}

t.abschnitt("F-17: eine Huelle, die wirft, haelt die Nachbarn nicht auf")
{
  const zeilen = []
  const alt = { log: console.log, warn: console.warn, error: console.error }
  console.log = console.warn = console.error = (...a) => zeilen.push(a.map(String).join(" "))
  let wurf = false
  let nachbar = null
  try {
    const boese = new Kachel("Tile", { _id: "kachel000000666", flags: {} })
    Object.defineProperty(boese, "flags", { configurable: true, get() { throw new Error(`kaputt ${TOR(KLANG)}`) } })
    boese.prepareBaseData()
    nachbar = kachel(matFlags(FREI(KLANG)))
  } catch (_e) {
    wurf = true
  } finally {
    Object.assign(console, alt)
  }
  t.gleich("F-17 der Wurf bleibt in der Huelle", wurf, false)
  t.gleich("F-17 das Nachbardokument wird vorbereitet", audio(nachbar ?? {}), TOR(KLANG))
  t.gleich("F-17 kein Fehlertext in der Konsole", zeilen.some((z) => z.includes(SCHLUESSEL) || z.includes("kaputt")), false)
}

/* ------------------------------------------------------------- Schreibnetz */

const upd = async (art, aenderung) => { await haken.rufe(`preUpdate${art}`, {}, aenderung); return aenderung }

t.abschnitt("F-7, F-8: das Schreibnetz faltet die Toradresse unter den gepruefen Lesern")
{
  const a = await upd("Tile", { flags: matFlags(TOR(KLANG)) })
  t.gleich("F-7 verschachtelt: gespeichert beneos://", a.flags[MAT].actions[0].data.audiofile, FREI(KLANG))
  const b = await upd("Tile", { [`flags.${MAT}.actions`]: [{ data: { audiofile: TOR(KLANG) } }] })
  t.gleich("F-7 flach: gespeichert beneos://", b[`flags.${MAT}.actions`][0].data.audiofile, FREI(KLANG))
  const c = await upd("Tile", { "flags": { [`${MAT}.files`]: [{ name: TOR(KLANG) }] } })
  t.gleich("F-7 halb flach: gespeichert beneos://", c.flags[`${MAT}.files`][0].name, FREI(KLANG))
  const d = await upd("Tile", { flags: { [`==${MAT}`]: { a: TOR(KLANG) } } })
  t.gleich("F-7 mit ==: gespeichert beneos://", d.flags[`==${MAT}`].a, FREI(KLANG))
  const e = await upd("Tile", { flags: matFlags("sounds/lokal.ogg") })
  t.gleich("F-7 Gegenwert: lokaler Pfad bleibt lokal", e.flags[MAT].actions[0].data.audiofile, "sounds/lokal.ogg")
  const f = await upd("Note", { flags: { [PIN]: { showImageExplicitSource: TOR(BILD) } } })
  t.gleich("F-7 pin-cushion an der Notiz: gespeichert beneos://", f.flags[PIN].showImageExplicitSource, FREI(BILD))
  const g = await upd("Region", { flags: { [MAT]: { a: TOR(KLANG) } } })
  t.gleich("F-7 eine Art ohne Leinwandfelder: gespeichert beneos://", g.flags[MAT].a, FREI(KLANG))
  const h = await upd("Scene", { tiles: [{ _id: "k1", flags: matFlags(TOR(KLANG)) }] })
  t.gleich("F-7 Kachel in der Szenenaenderung: gespeichert beneos://", h.tiles[0].flags[MAT].actions[0].data.audiofile, FREI(KLANG))
  const i = await upd("Tile", { flags: { [ANDERES]: { klang: TOR(KLANG) } } })
  t.gleich("F-8 fremder Namensraum ausserhalb der Liste: bleibt Toradresse", i.flags[ANDERES].klang, TOR(KLANG))
  const j = await upd("Tile", { flags: matFlags(MIT(ALTER, KLANG)) })
  t.gleich("F-7 alter Schluessel in der Aenderung: gespeichert beneos://", j.flags[MAT].actions[0].data.audiofile, FREI(KLANG))
}
{
  // Anlegen: Foundry verlangt `updateSource`, eine Aenderung der Daten wirkte nicht.
  let gesetzt = null
  const neu = { _source: { _id: "region000000002", flags: { [MAT]: { a: TOR(KLANG) }, [ANDERES]: { a: TOR(KLANG) } } }, updateSource(d) { gesetzt = d } }
  await haken.rufe("preCreateRegion", neu)
  t.gleich("F-7 Anlegen: monks-active-tiles wird beneos://", gesetzt?.[`flags.${MAT}`]?.a, FREI(KLANG))
  t.gleich("F-7 Anlegen: der andere Namensraum bleibt aussen vor", `flags.${ANDERES}` in (gesetzt ?? {}), false)
}

/* ------------------------------------------------------------- Installer */

t.abschnitt("F-10: der Installer schreibt unter den gepruefen Lesern schluesselfrei")
{
  const ziele = new Map([[KLANG, TOR(KLANG)], [BILD, TOR(BILD)]])
  const k = { flags: { [MAT]: { actions: [{ data: { audiofile: KLANG } }] }, [ANDERES]: { klang: KLANG }, [PIN]: { showImageExplicitSource: BILD } } }
  applyStreamAddresses(k, ziele)
  t.gleich("F-10 monks-active-tiles: beneos://", k.flags[MAT].actions[0].data.audiofile, FREI(KLANG))
  t.gleich("F-10 pin-cushion: beneos://", k.flags[PIN].showImageExplicitSource, FREI(BILD))
  t.gleich("F-10 anderer fremder Namensraum: Toradresse", k.flags[ANDERES].klang, TOR(KLANG))
  const tief = { flags: { [MAT]: { teil: { flags: { [ANDERES]: { klang: KLANG } } } } } }
  applyStreamAddresses(tief, ziele)
  t.gleich("F-10 unter monks-active-tiles bleibt es schluesselfrei, auch tiefer", tief.flags[MAT].teil.flags[ANDERES].klang, FREI(KLANG))
}

t.abschnitt("stre-T-802: der Schluesselwechsel bereitet auch Tagebuch, Karten und Nachrichten neu vor")
/*
 * WARUM. Die Huelle um `prepareBaseData` sitzt an jeder Dokumentklasse aus
 * `CONFIG`, also auch an JournalEntry, Cards und ChatMessage. Nach einer
 * Rotation trugen deren vorbereitete Flags den alten Schluessel bis zum
 * Neuladen: `neuVorbereiten` setzte nur sieben Sammlungen zurueck, der
 * Startlauf liest neun. Jetzt kommen beide aus `weltSammlungen`.
 */
{
  const welt = { journal: game.journal, cards: game.cards, messages: game.messages }
  const neueWelt = () => {
    game.journal = [new Tagebuch("JournalEntry", { _id: "tagebuch0000802", flags: matFlags(FREI(KLANG)) })]
    game.cards = [new Kartenstapel("Cards", { _id: "karten000000802", flags: matFlags(FREI(KLANG)) })]
    game.messages = [new Nachricht("ChatMessage", { _id: "nachricht000802", flags: matFlags(FREI(KLANG)) })]
    return [game.journal[0], game.cards[0], game.messages[0]]
  }
  const wechsel = async (key) => { await haken.rufe("updateSetting", { key }) }
  const stand = (docs, k) => docs.map((d) => zaehle(audio(d), k)).join(" ")

  // Zwei Werte: der eigene Schluessel wechselt, eine fremde Einstellung wechselt.
  let docs = neueWelt()
  schluessel = NEU
  await wechsel(`${MODULE_ID}.${SETTING.key}`)
  t.gleich("T-802 nach dem Wechsel: Tagebuch, Karten und Nachricht tragen den neuen Schluessel", stand(docs, NEU), "1 1 1")
  t.gleich("T-802 nach dem Wechsel: der alte steht nicht mehr darin", stand(docs, SCHLUESSEL), "0 0 0")
  schluessel = SCHLUESSEL
  docs = neueWelt()
  schluessel = NEU
  await wechsel("core.fremdeEinstellung")
  t.gleich("T-802 eine fremde Einstellung: nichts neu vorbereitet, der alte Schluessel bleibt", stand(docs, SCHLUESSEL), "1 1 1")

  // Kein Legacy-Bruch: ohne Schluessel steht danach wieder `beneos://`.
  schluessel = ""
  await wechsel(`${MODULE_ID}.${SETTING.key}`)
  t.gleich("T-802 ohne Schluessel: vorbereitet wieder beneos://", docs.map((d) => audio(d) === FREI(KLANG)).join(" "), "true true true")

  // Kein Legacy-Bruch: im Download-Betrieb bereitet der Wechsel genauso vor.
  schluessel = SCHLUESSEL
  einstellungen[SETTING.mode] = false
  docs = neueWelt()
  schluessel = NEU
  await wechsel(`${MODULE_ID}.${SETTING.key}`)
  einstellungen[SETTING.mode] = true
  t.gleich("T-802 Download-Betrieb: der Wechsel bereitet genauso neu vor", stand(docs, NEU), "1 1 1")
  schluessel = SCHLUESSEL
  Object.assign(game, welt)
}

t.abschnitt("stre-T-808: der Wechsel bereitet auch synthetische Akteure und geladene Kompendien neu vor")
/*
 * WARUM. Foundry `Scene.reset()` ruft `_initialize({sceneReset: true})`, und
 * `ActorDelta._initialize` kehrt dann zurueck (13.351 und 14.367). Den
 * synthetischen Akteur eines unverknuepften Tokens setzt nur
 * `ActorDelta.reset()` zurueck. Geladene Kompendiendokumente stehen in keiner
 * Weltsammlung. Beide trugen nach einem Wechsel den alten Stand bis zum
 * Neuladen, nach einem Basiswechsel samt Schluessel unter fremdem Host.
 */
{
  const welt = { scenes: game.scenes, packs: game.packs }
  let deltaResets = 0
  // Ein Token wie in Foundry: `delta.reset()` gibt an den synthetischen Akteur weiter.
  // Je synthetischem Akteur gezaehlt, damit die Menge "jeder einmal" belegt und nicht nur die Summe.
  const jeToken = new Map()
  const token = (isLinked, synth) => ({ isLinked, delta: { reset() {
    deltaResets++
    jeToken.set(synth.id, (jeToken.get(synth.id) ?? 0) + 1)
    synth.reset()
  } } })
  const szeneMit = (tokens) => Object.assign(new Szene("Scene", { _id: "szene0000000808", flags: {} }), { tokens })
  const akteur = (id) => new Akteur("Actor", { _id: id, img: FREI(BILD) })
  const neueWelt = () => {
    const synth = akteur("synthetisch0808")
    const verknuepft = akteur("verknuepft00808")
    const geladen = akteur("kompendium0808")
    game.scenes = [szeneMit([token(false, synth), token(true, verknuepft)])]
    game.packs = [{ contents: [geladen] }]
    deltaResets = 0
    return { synth, verknuepft, geladen }
  }
  const wechsel = async (key) => { await haken.rufe("updateSetting", { key }) }

  // Zwei Werte: der eigene Schluessel wechselt, eine fremde Einstellung wechselt.
  let w = neueWelt()
  t.gleich("T-808 Vorbedingung: der synthetische Akteur traegt vorbereitet den Schluessel", zaehle(w.synth.img), 1)
  schluessel = NEU
  await wechsel(`${MODULE_ID}.${SETTING.key}`)
  t.gleich("T-808 unverknuepfter Token: der synthetische Akteur traegt den neuen Schluessel", zaehle(w.synth.img, NEU), 1)
  t.gleich("T-808 unverknuepfter Token: der alte steht nicht mehr darin", zaehle(w.synth.img), 0)
  t.gleich("T-808 Gegenprobe verknuepfter Token: kein Delta-Reset, nur der unverknuepfte", deltaResets, 1)
  t.gleich("T-808 Kompendium: das geladene Dokument traegt den neuen Schluessel", zaehle(w.geladen.img, NEU), 1)
  t.gleich("T-808 Kompendium: der alte steht nicht mehr darin", zaehle(w.geladen.img), 0)
  schluessel = SCHLUESSEL
  w = neueWelt()
  schluessel = NEU
  await wechsel("core.fremdeEinstellung")
  t.gleich("T-808 eine fremde Einstellung: Synth und Kompendium behalten den alten Schluessel",
    `${zaehle(w.synth.img)} ${zaehle(w.geladen.img)} ${deltaResets}`, "1 1 0")

  // Kein Legacy-Bruch: ohne Schluessel steht danach wieder `beneos://`.
  schluessel = ""
  await wechsel(`${MODULE_ID}.${SETTING.key}`)
  t.gleich("T-808 ohne Schluessel: Synth und Kompendium vorbereitet wieder beneos://",
    `${w.synth.img === FREI(BILD)} ${w.geladen.img === FREI(BILD)}`, "true true")

  // Kein Legacy-Bruch: im Download-Betrieb bereitet der Wechsel genauso vor.
  schluessel = SCHLUESSEL
  einstellungen[SETTING.mode] = false
  w = neueWelt()
  schluessel = NEU
  await wechsel(`${MODULE_ID}.${SETTING.key}`)
  einstellungen[SETTING.mode] = true
  t.gleich("T-808 Download-Betrieb: Synth und Kompendium genauso neu vorbereitet",
    `${zaehle(w.synth.img, NEU)} ${zaehle(w.geladen.img, NEU)}`, "1 1")
  schluessel = SCHLUESSEL

  /*
   * DER S-WEG. Nach einem Basiswechsel laesst `schluesselfreiAdresse` eine
   * Toradresse mit dem alten Host stehen. Schickt ein Blatt im
   * Bearbeitungsmodus den vorbereiteten Wert zurueck, kaeme sie samt
   * Schluessel auf die Platte. Mit dem Neuvorbereiten traegt der synthetische
   * Akteur die neue Basis, und das Netz faltet sie.
   *
   * Ein Blatt, das vor dem Wechsel gezeichnet wurde, haelt den alten Wert in
   * seinem Formular (Kalt-Review T-808, Befund 1). Seit stre-T-810 faltet das
   * Schreibnetz jeden Host der Zone, auch diesen Wert; die Faelle stehen im
   * Abschnitt stre-T-810 unten.
   */
  const ANDERE = "https://gate2.beneos.stream"
  w = neueWelt()
  const altWert = w.synth.img
  einstellungen[SETTING.base] = ANDERE
  // Der alte Wert unter dem alten Host, ohne Neuvorbereiten: bis stre-T-810 blieb er mit Schluessel stehen.
  const ohneNeu = { img: altWert }
  await haken.rufe("preUpdateActor", w.synth, ohneNeu, {}, "nutzer")
  t.gleich("T-808 S-Weg: der alte vorbereitete Wert wird im Netz gefaltet (stre-T-810)",
    `${zaehle(ohneNeu.img)} ${ohneNeu.img === FREI(BILD)}`, "0 true")
  await wechsel(`${MODULE_ID}.${SETTING.base}`)
  t.gleich("T-808 S-Weg: nach dem Basiswechsel traegt der synthetische Akteur die neue Basis", w.synth.img.startsWith(ANDERE), true)
  const aenderung = { img: w.synth.img }
  await haken.rufe("preUpdateActor", w.synth, aenderung, {}, "nutzer")
  t.gleich("T-808 S-Weg: das Netz faltet den gespeicherten Wert, kein Schluessel", zaehle(aenderung.img), 0)
  t.gleich("T-808 S-Weg: gespeichert wird beneos://", aenderung.img, FREI(BILD))
  einstellungen[SETTING.base] = GATE

  /*
   * DIE KOSTEN, in der Attrappe: 2000 unverknuepfte Token in 20 Szenen. Die
   * Dauer ist ein Messwert und keine Aussage; die Akteursvorbereitung eines
   * Systems (dnd5e) kostet im echten Foundry ein Vielfaches.
   */
  const szenen = []
  for (let s = 0; s < 20; s++) {
    const tokens = []
    for (let i = 0; i < 100; i++) tokens.push(token(false, akteur(`menge${String(s * 100 + i).padStart(10, "0")}`)))
    szenen.push(szeneMit(tokens))
  }
  game.scenes = szenen
  game.packs = []
  deltaResets = 0
  jeToken.clear()
  schluessel = NEU
  const start = performance.now()
  await wechsel(`${MODULE_ID}.${SETTING.key}`)
  const dauer = performance.now() - start
  schluessel = SCHLUESSEL
  const genauEinmal = [...jeToken.values()].filter((n) => n === 1).length
  t.gleich("T-808 Menge: jeder der 2000 unverknuepften Token einmal zurueckgesetzt", `${jeToken.size} ${genauEinmal}`, "2000 2000")
  console.log(`  Messwert T-808: 2000 Delta-Resets in der Attrappe, ${dauer.toFixed(1)} ms`)

  /*
   * FEHLSCHLAEGE WERDEN GEZAEHLT (Durchsicht orch-modu-1). Ein reset(), das
   * systematisch wirft, etwa nach einem Foundry-Update, bliebe sonst
   * unsichtbar. Eine Warnung je Lauf mit der Zahl, keine je Element.
   */
  const wirft = { isLinked: false, delta: { reset() { throw new Error("pruefsatz") } } }
  const warnungen = []
  const warnVorher = console.warn
  console.warn = (...a) => { warnungen.push(a.join(" ")) }
  try {
    game.scenes = [szeneMit([wirft, wirft, token(false, akteur("heil0000000808"))])]
    game.packs = [{ contents: [{ reset() { throw new Error("pruefsatz") } }, akteur("heilpack000808")] }]
    await wechsel(`${MODULE_ID}.${SETTING.key}`)
    const meine = warnungen.filter((w) => w.includes("Neuvorbereiten"))
    t.gleich("T-808 Fehlschlaege: genau eine Warnung mit der Zahl 3", `${meine.length} ${/\b3\b/.test(meine[0] ?? "")}`, "1 true")
    warnungen.length = 0
    game.scenes = [szeneMit([token(false, akteur("heil0000000809"))])]
    game.packs = [{ contents: [akteur("heilpack000809")] }]
    await wechsel(`${MODULE_ID}.${SETTING.key}`)
    t.gleich("T-808 Fehlschlaege: ohne Fehlschlag keine Warnung", warnungen.filter((w) => w.includes("Neuvorbereiten")).length, 0)
  } finally {
    console.warn = warnVorher
  }
  Object.assign(game, welt)
}

t.abschnitt("stre-T-810: ein vor dem Basiswechsel gezeichnetes Blatt bringt keinen Schluessel nach _source")
/*
 * WARUM. Foundry `FormDataExtended` liest das `src` jedes `img[data-edit]` und
 * schickt es bei jedem Absenden mit (13.351, form-data-extended.mjs:136-146);
 * `preUpdate<Art>` laeuft vor dem Diff gegen `_source` (client-backend.mjs:
 * 223-244). Ein Formular, das vor einem Basiswechsel gezeichnet wurde, haelt
 * den alten vorbereiteten Wert: alter Host samt Schluessel. Das Schreibnetz
 * faltet deshalb jeden Host der Zone, nicht nur den heutigen. Fremde Hosts
 * bleiben bytegleich, das ist der Zweck der strengen Hostpruefung (stre-T-102).
 */
{
  const welt = { actors: game.actors, scenes: game.scenes, packs: game.packs }
  const ANDERE = "https://gate2.beneos.stream"
  const wechsel = async (key) => { await haken.rufe("updateSetting", { key }) }
  const weltAkteur = () => new Akteur("Actor", { _id: "weltakteur00810", img: FREI(BILD) })

  // A: Weltakteur, Basiswechsel, altes Formular.
  let a = weltAkteur()
  game.actors = [a]; game.scenes = []; game.packs = []
  const formular = a.img
  t.gleich("T-810 Vorbedingung: das Formular traegt den Schluessel unter der alten Basis",
    `${zaehle(formular)} ${formular.startsWith(`${GATE}/`)}`, "1 true")
  einstellungen[SETTING.base] = ANDERE
  await wechsel(`${MODULE_ID}.${SETTING.base}`)
  t.gleich("T-810 Vorbedingung: der Akteur ist neu vorbereitet (neue Basis)", a.img.startsWith(`${ANDERE}/`), true)
  const alt = { img: formular }
  await haken.rufe("preUpdateActor", a, alt, {}, "nutzer")
  t.gleich("T-810 A: altes Formular nach Basiswechsel wird beneos://", alt.img, FREI(BILD))
  // Gegenprobe: ein Formular, das nach dem Wechsel gezeichnet wurde.
  const frisch = { img: a.img }
  await haken.rufe("preUpdateActor", a, frisch, {}, "nutzer")
  t.gleich("T-810 Gegenprobe A: frisches Formular wird beneos://", frisch.img, FREI(BILD))
  einstellungen[SETTING.base] = GATE
  await wechsel(`${MODULE_ID}.${SETTING.base}`)

  // B: Basis UND Schluessel wechseln, das alte Formular traegt den alten Schluessel.
  a = weltAkteur(); game.actors = [a]
  const formularB = a.img
  einstellungen[SETTING.base] = ANDERE
  schluessel = NEU
  await wechsel(`${MODULE_ID}.${SETTING.key}`)
  const altB = { img: formularB }
  await haken.rufe("preUpdateActor", a, altB, {}, "nutzer")
  t.gleich("T-810 B: Basis und Schluessel gewechselt, altes Formular wird beneos://", altB.img, FREI(BILD))
  schluessel = SCHLUESSEL
  einstellungen[SETTING.base] = GATE
  await wechsel(`${MODULE_ID}.${SETTING.base}`)

  // C: nur der Schluessel wechselt, die Basis bleibt (vor T-810 schon gefaltet).
  a = weltAkteur(); game.actors = [a]
  const formularC = a.img
  schluessel = NEU
  await wechsel(`${MODULE_ID}.${SETTING.key}`)
  const altC = { img: formularC }
  await haken.rufe("preUpdateActor", a, altC, {}, "nutzer")
  t.gleich("T-810 Gegenprobe C: nur Schluesselwechsel, altes Formular wird beneos://", altC.img, FREI(BILD))
  schluessel = SCHLUESSEL
  await wechsel(`${MODULE_ID}.${SETTING.key}`)

  // D: Flaggen eines geprueften fremden Lesers (Monks Kachelaktion) im alten Konfigurationsfenster.
  const k = kachel(matFlags(FREI(KLANG)))
  const formularD = audio(k)
  t.gleich("T-810 Vorbedingung D: die Kachelaktion traegt vorbereitet den Schluessel", zaehle(formularD), 1)
  einstellungen[SETTING.base] = ANDERE
  await wechsel(`${MODULE_ID}.${SETTING.base}`)
  const altD = { flags: matFlags(formularD) }
  await haken.rufe("preUpdateTile", k, altD, {}, "nutzer")
  t.gleich("T-810 D: alte Kachelaktion nach Basiswechsel wird beneos://", audio(altD), FREI(KLANG))
  einstellungen[SETTING.base] = GATE
  await wechsel(`${MODULE_ID}.${SETTING.base}`)

  // E: der Zweck der strengen Pruefung. Ein fremder Host in unserer Pfadform bleibt bytegleich,
  // auch einer, der die Zone nur im Namen traegt oder an sie ohne Punkt grenzt (Kalt-Review T-810).
  // Forge und Heimnetz tragen nicht unsere Pfadform und kommen nie bis zur Hostpruefung.
  const fremde = {
    "fremder Host": `https://fremd.example/a/${SCHLUESSEL}/${REL}/${VAR}/${BILD}`,
    "Nachbar ohne Punkt": `https://evilbeneos.stream/a/${SCHLUESSEL}/${REL}/${VAR}/${BILD}`,
    "Doppelgaenger der Zone": `https://beneos.stream.fremd.example/a/${SCHLUESSEL}/${REL}/${VAR}/${BILD}`,
  }
  for (const [name, fremd] of Object.entries(fremde)) {
    const e = { img: fremd }
    await haken.rufe("preUpdateActor", a, e, {}, "nutzer")
    t.gleich(`T-810 fremd bytegleich: ${name}`, e.img, fremd)
  }
  Object.assign(game, welt)
}

t.abschnitt("stre-T-811: ein neues Sitzungszeichen erreicht synthetische Akteure und geladene Kompendien")
/*
 * WARUM. `zeichenNachziehen` lief nur ueber die Weltsammlungen. Der
 * synthetische Akteur eines unverknuepften Tokens und ein geladenes
 * Kompendiumdokument behielten das alte Zeichen. Das Portraet im
 * bearbeitbaren Blatt (`img[data-edit]`) laedt der Browser direkt, nach
 * Ablauf des Zeichens zeigt es den leeren Platzhalter des Tores.
 */
{
  const z = await import("./stream-zeichen.mjs")
  const welt = { scenes: game.scenes, packs: game.packs, actors: game.actors }
  const modusVorher = einstellungen[SETTING.mode]
  const fetchVorher = globalThis.fetch
  let ausgabe = ""
  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/zeichen")) {
      return new Response(JSON.stringify({ zeichen: ausgabe, gueltigBis: Math.floor(Date.now() / 1000) + 86400 }),
        { status: 200, headers: { "content-type": "application/json" } })
    }
    return new Response("", { status: 599 })
  }
  // Der Erneuerungszeitgeber (12 h) darf den Lauf nicht offen halten.
  z.uhrFuerPruefsatz({ setTimeout: () => 0, clearTimeout: () => {} })
  const ZA = "z." + "A".repeat(66)
  const ZB = "z." + "B".repeat(66)
  const neuesZeichen = async (zeichen) => {
    ausgabe = zeichen
    await z.zeichenHolen()
    await haken.rufe("beneosStreamZeichen", true)
  }
  schluessel = SCHLUESSEL
  einstellungen[SETTING.mode] = true
  await neuesZeichen(ZA)

  const akteur = (id) => new Akteur("Actor", { _id: id, img: FREI(BILD) })
  const weltAkteur = akteur("weltakteur00811")
  const synth = akteur("synthetisch0811")
  const geladen = akteur("kompendium0811")
  // Foundry 14: bis zum ersten Zugriff ist das Delta ein Getter, und der Zugriff baut es.
  let deltaGebaut = 0
  const faul = { isLinked: false, isLazyDelta: true }
  Object.defineProperty(faul, "delta", { get() { deltaGebaut++; return null }, configurable: true })
  let packGeladen = 0
  const ungeladen = {
    documentName: "Actor",
    contents: [],
    index: [{ _id: "ungeladen000811", img: FREI(BILD) }],
    async getDocuments() { packGeladen++; return [] },
    async getDocument() { packGeladen++; return null },
  }
  game.actors = [weltAkteur]
  game.scenes = [Object.assign(new Szene("Scene", { _id: "szene0000000811", flags: {} }), { tokens: [
    { isLinked: false, delta: { syntheticActor: synth } },
    // Wie Foundry 13: am verknuepften Token liefert das Delta den Weltakteur selbst.
    { isLinked: true, delta: { syntheticActor: weltAkteur } },
    faul,
  ] })]
  game.packs = [{ documentName: "Actor", contents: [geladen] }, ungeladen]
  t.gleich("T-811 Vorbedingung: Welt, Synth und Kompendium tragen vorbereitet Zeichen A",
    `${zaehle(weltAkteur.img, ZA)} ${zaehle(synth.img, ZA)} ${zaehle(geladen.img, ZA)}`, "1 1 1")
  t.gleich("T-811 Vorbedingung: kein Schluessel im vorbereiteten Bild",
    zaehle(weltAkteur.img) + zaehle(synth.img) + zaehle(geladen.img), 0)

  await neuesZeichen(ZB)
  t.gleich("T-811 Gegenprobe: der Weltakteur zieht auf das neue Zeichen nach", zaehle(weltAkteur.img, ZB), 1)
  t.gleich("T-811 neues Zeichen: der synthetische Akteur zieht nach", zaehle(synth.img, ZB), 1)
  t.gleich("T-811 neues Zeichen: das geladene Kompendiumdokument zieht nach", zaehle(geladen.img, ZB), 1)

  // Abweisung durch das Tor: das Zeichen gilt nicht mehr, es bleibt der Schluessel.
  z.zeichenVerwerfenFuerPruefsatz()
  await haken.rufe("beneosStreamZeichen", false)
  t.gleich("T-811 Abweisung: der synthetische Akteur faellt auf den Schluessel", zaehle(synth.img), 1)
  t.gleich("T-811 Abweisung: das Kompendiumdokument faellt auf den Schluessel", zaehle(geladen.img), 1)
  t.gleich("T-811 ein nicht geladenes Pack wird vom Zeichentakt nicht geladen", packGeladen, 0)
  t.gleich("T-811 ein noch nicht gebautes Delta (Foundry 14) baut der Zeichentakt nicht", deltaGebaut, 0)

  // Dasselbe beim Wechsel des Schluessels (neuVorbereiten, stre-T-808).
  await haken.rufe("updateSetting", { key: `${MODULE_ID}.${SETTING.key}` })
  t.gleich("T-811 ein noch nicht gebautes Delta baut auch das Neuvorbereiten nicht", deltaGebaut, 0)

  z.zeichenVerwerfenFuerPruefsatz()
  globalThis.fetch = fetchVorher
  einstellungen[SETTING.mode] = modusVorher
  Object.assign(game, welt)
}

t.abschnitt("stre-T-834: der Wechsel leitet die Adressen neu ab, ohne reset()")
/*
 * WARUM. `reset()` ist eine volle Vorbereitung samt System (dnd5e). Gemessen
 * am 05.12.2026 in der Pruefwelt 30003 mit 4.961 geladenen
 * Kompendiendokumenten: 13,8 bis 16,2 s je Wechsel, davon 9,4 s im reset()
 * der Pack-Akteure und 2,7 s in dem der Pack-Gegenstaende
 * (`beneos-stream-beta/.code-guardian-evidence/2026-12-05--stre-t834-messung`).
 * Gebraucht wird davon nur das erneute Laufen der zwei Huellen um
 * `prepareBaseData`. Der Wechsel stellt deshalb den Eingang der Huellen aus
 * `_source` wieder her und ruft nur sie.
 *
 * Das Kundenverhalten bleibt: die Gleichwert-Proben vergleichen jedes
 * Dokument mit einem Zwilling, der nach dem Wechsel ein echtes `reset()`
 * bekommt. Die Token-Deltas behalten ihr `delta.reset()` (stre-T-808).
 */
{
  const welt = { actors: game.actors, scenes: game.scenes, packs: game.packs, users: game.users }
  const ANDERE = "https://gate2.beneos.stream"
  const FRUEHER = "https://gate-alt.beneos.stream"
  const wechsel = async (key) => { await haken.rufe("updateSetting", { key }) }
  const resetVorher = Dokument.prototype.reset
  let resets = 0

  // Eingebettete Listen wie in Foundry: `metadata.embedded` nennt Art und Feld.
  class SzeneMitKacheln extends Szene {
    static metadata = { embedded: { Tile: "tiles" } }
    reset() {
      super.reset()
      this.tiles = (this._source.tiles ?? []).map((q) => new Kachel("Tile", q))
    }
  }
  class AkteurMitGegenstaenden extends Akteur {
    static metadata = { embedded: { Item: "items" } }
    reset() {
      super.reset()
      this.items = (this._source.items ?? []).map((q) => new Gegenstand("Item", q))
    }
  }
  // Gegenstaende sind hier eingebettet; CONFIG.Item braucht die Huelle mit `img`.
  const vorbereitet = (d) => JSON.stringify({ img: d.img, flags: d.flags })

  try {
    Dokument.prototype.reset = function zaehlend(...a) { resets++; return resetVorher.apply(this, a) }

    /* Gleichwert: jede Quellform, jeder Wechsel, Welt und Kompendium gegen reset(). */
    const formen = () => ({
      frei: FREI(BILD),
      altSchluessel: MIT(ALTER, BILD),
      frueherHost: TOR(BILD).replace(GATE, FRUEHER),
      fremd: "https://fremd.example/c/x/y.webp",
      lokal: "modules/beneos-module/pruef/lokal.webp",
      leer: "",
    })
    const faelle = [
      ["Schluessel A nach B", () => { schluessel = NEU }, SETTING.key],
      ["Basis gate nach gate2", () => { einstellungen[SETTING.base] = ANDERE }, SETTING.base],
      ["Schluessel entfernt", () => { schluessel = "" }, SETTING.key],
      ["Download-Betrieb", () => { einstellungen[SETTING.mode] = false; schluessel = NEU }, SETTING.key],
    ]
    for (const [name, aendern, einstellung] of faelle) {
      schluessel = SCHLUESSEL; einstellungen[SETTING.base] = GATE; einstellungen[SETTING.mode] = true
      const quellen = Object.entries(formen()).map(([form, img], i) => [form, {
        _id: `gleichwert${String(i).padStart(5, "0")}`, img, flags: matFlags(img),
      }])
      const weltDocs = quellen.map(([, q]) => new Akteur("Actor", kopie(q)))
      const packDocs = quellen.map(([, q]) => new Akteur("Actor", kopie(q)))
      game.actors = weltDocs; game.scenes = []; game.users = []
      game.packs = [{ documentName: "Actor", contents: packDocs }]
      aendern()
      resets = 0
      await wechsel(`${MODULE_ID}.${einstellung}`)
      const resetsImWechsel = resets
      const zwillinge = quellen.map(([, q]) => new Akteur("Actor", kopie(q)))
      const abweichend = quellen
        .filter((_, i) => vorbereitet(weltDocs[i]) !== vorbereitet(zwillinge[i]) || vorbereitet(packDocs[i]) !== vorbereitet(zwillinge[i]))
        .map(([form]) => form)
      t.gleich(`T-834 Gleichwert ${name}: Welt und Kompendium wie nach reset()`, abweichend.join(",") || "keine", "keine")
      t.gleich(`T-834 Tempo ${name}: kein reset() an Welt- und Kompendiumdokumenten`, resetsImWechsel, 0)
    }
    schluessel = SCHLUESSEL; einstellungen[SETTING.base] = GATE; einstellungen[SETTING.mode] = true

    /* Eingebettet: Kachel in einer Packszene, Gegenstand in einem Packakteur. */
    const neuePacks = () => {
      const szene = new SzeneMitKacheln("Scene", { _id: "packszene000834", flags: {},
        tiles: [{ _id: "packkachel00834", flags: matFlags(FREI(KLANG)) }] })
      const akteur = new AkteurMitGegenstaenden("Actor", { _id: "packakteur00834", img: "",
        items: [{ _id: "packgegenst0834", img: FREI(BILD) }] })
      game.actors = []; game.scenes = []; game.users = []
      game.packs = [{ documentName: "Scene", contents: [szene] }, { documentName: "Actor", contents: [akteur] }]
      // Getter: ein reset() baut die Kinder neu, eine gehaltene Referenz waere veraltet.
      return { get kachel() { return szene.tiles[0] }, get gegenstand() { return akteur.items[0] } }
    }
    let e = neuePacks()
    t.gleich("T-834 Vorbedingung eingebettet: Kachel und Gegenstand tragen den alten Schluessel",
      `${zaehle(audio(e.kachel))} ${zaehle(e.gegenstand.img)}`, "1 1")
    schluessel = NEU
    await wechsel(`${MODULE_ID}.${SETTING.key}`)
    t.gleich("T-834 eingebettet Schluessel: Kachel und Gegenstand tragen den neuen",
      `${zaehle(audio(e.kachel), NEU)} ${zaehle(e.gegenstand.img, NEU)} ${zaehle(audio(e.kachel)) + zaehle(e.gegenstand.img)}`, "1 1 0")
    einstellungen[SETTING.base] = ANDERE
    await wechsel(`${MODULE_ID}.${SETTING.base}`)
    t.gleich("T-834 eingebettet Basis: Kachel und Gegenstand tragen die neue Basis",
      `${audio(e.kachel).startsWith(ANDERE)} ${e.gegenstand.img.startsWith(ANDERE)}`, "true true")
    einstellungen[SETTING.base] = GATE
    schluessel = SCHLUESSEL

    // Gegenprobe: eine fremde Einstellung leitet auch eingebettet nichts neu ab.
    e = neuePacks()
    schluessel = NEU
    await wechsel("core.fremdeEinstellung")
    t.gleich("T-834 fremde Einstellung: Kachel und Gegenstand behalten den alten Schluessel",
      `${zaehle(audio(e.kachel))} ${zaehle(e.gegenstand.img)}`, "1 1")
    schluessel = SCHLUESSEL

    /*
     * Ein noch nicht gebautes Delta bleibt ungebaut (stre-T-811, Kalt-Review
     * T-834). Wie Foundry 14: das Token nennt `{ ActorDelta: "delta" }` in
     * `metadata.embedded`, und schon das Lesen von `delta` baut es
     * (`ActorDeltaField`). Die Szene steigt ueber ihre Metadaten in die Token.
     */
    let gebaut = 0
    class FaulesToken extends Dokument {
      static metadata = { embedded: { ActorDelta: "delta" } }
      get isLinked() { return false }
      get isLazyDelta() { return true }
      get delta() { gebaut++; return { reset() {} } }
    }
    class SzeneMitToken extends Szene {
      static metadata = { embedded: { Token: "tokens" } }
      reset() {
        super.reset()
        this.tokens = (this._source.tokens ?? []).map((q) => new FaulesToken("Token", q))
      }
    }
    const faulSzene = new SzeneMitToken("Scene", { _id: "faulszene00834", flags: {}, tokens: [{ _id: "faultoken00834", flags: {} }] })
    game.actors = []; game.scenes = [faulSzene]; game.packs = []; game.users = []
    gebaut = 0
    schluessel = NEU
    await wechsel(`${MODULE_ID}.${SETTING.key}`)
    t.gleich("T-834 Foundry 14: ein noch nicht gebautes Delta baut auch das Neuableiten nicht", gebaut, 0)
    schluessel = SCHLUESSEL

    // Dasselbe mit Ring und leerem Subjekt: die abgeleitete Adresse fuehrte
    // sonst in reset(), und `Token#prepareData` liest `this.actor`, baut also.
    class FaulesRingToken extends FaulesToken {
      reset() { gebaut++ }
    }
    const ringQuelle = { _id: "faulring000834", flags: {}, texture: { src: FREI(BILD) }, ring: { subject: { texture: "" } } }
    const ringToken = Object.assign(Object.create(FaulesRingToken.prototype), {
      documentName: "Token", _source: kopie(ringQuelle), id: ringQuelle._id, flags: {},
      texture: { src: TOR(BILD) }, ring: { subject: { texture: TOR(BILD) } },
    })
    const ringSzene = new SzeneMitToken("Scene", { _id: "ringszene00834", flags: {}, tokens: [] })
    ringSzene.tokens = [ringToken]
    game.scenes = [ringSzene]
    gebaut = 0
    schluessel = NEU
    await wechsel(`${MODULE_ID}.${SETTING.key}`)
    t.gleich("T-834 Foundry 14: ein faules Token mit abgeleiteter Ringadresse wird nicht zurueckgesetzt", gebaut, 0)
    schluessel = SCHLUESSEL

    /*
     * Eine abgeleitete Adresse (Kalt-Review T-834): Foundry leitet
     * `User.avatar` aus `character.img` ab, wenn die eigene Quelle leer ist,
     * ebenso `Token.ring.subject.texture` und `TableResult.img`. Die Quelle
     * ist keine Adresse, das vorbereitete Feld aber eine; dann bekommt dieses
     * Dokument wie vor T-834 `reset()`, und es gleicht seinem Zwilling.
     */
    class Nutzer extends Dokument {
      reset() {
        this.flags = kopie(this._source.flags ?? {})
        this.avatar = this._source.avatar || this._source.charakterBild || null
        this.prepareBaseData()
      }
    }
    const configUser = globalThis.CONFIG.User
    globalThis.CONFIG.User = { documentClass: Nutzer }
    installStreamLeinwand()
    for (const [name, aendern, einstellung] of [
      ["Schluessel A nach B", () => { schluessel = NEU }, SETTING.key],
      ["Basis gate nach gate2", () => { einstellungen[SETTING.base] = ANDERE }, SETTING.base],
      ["Schluessel entfernt", () => { schluessel = "" }, SETTING.key],
    ]) {
      schluessel = SCHLUESSEL; einstellungen[SETTING.base] = GATE
      const quelle = { _id: "nutzer000000834", avatar: "", charakterBild: FREI(BILD) }
      const n = new Nutzer("User", kopie(quelle))
      game.actors = []; game.scenes = []; game.packs = []; game.users = [n]
      const vorher = n.avatar
      aendern()
      await wechsel(`${MODULE_ID}.${einstellung}`)
      const zwilling = new Nutzer("User", kopie(quelle))
      // Gleich dem Zwilling und nicht mehr der alte Wert: der Wechsel hat gewirkt.
      t.gleich(`T-834 abgeleitete Adresse ${name}: der Avatar gleicht dem reset()-Zwilling`,
        `${n.avatar === zwilling.avatar} ${n.avatar !== vorher}`, "true true")
    }
    globalThis.CONFIG.User = configUser
    schluessel = SCHLUESSEL; einstellungen[SETTING.base] = GATE

    /* Ein Effekt setzt einen Wert ohne Adresse ueber eine Quelle mit Adresse: er bleibt stehen. */
    const mitEffekt = new Akteur("Actor", { _id: "miteffekt000834", img: FREI(BILD) })
    mitEffekt.img = "icons/effekt/verwandelt.webp"
    game.actors = [mitEffekt]; game.scenes = []; game.packs = []; game.users = []
    schluessel = NEU
    await wechsel(`${MODULE_ID}.${SETTING.key}`)
    t.gleich("T-834 Effekt: ein vorbereiteter Wert ohne Adresse ueber einer Adressquelle bleibt stehen", mitEffekt.img, "icons/effekt/verwandelt.webp")
    schluessel = SCHLUESSEL

    /* Ohne Adresse in der Quelle bleibt ein vorbereiteter Wert stehen (vom System abgeleitet). */
    const abgeleitet = new Akteur("Actor", { _id: "abgeleitet00834", img: "modules/pruef/quelle.webp" })
    abgeleitet.img = "systems/pruef/abgeleitet.webp"
    game.actors = [abgeleitet]; game.scenes = []; game.packs = []; game.users = []
    schluessel = NEU
    await wechsel(`${MODULE_ID}.${SETTING.key}`)
    t.gleich("T-834 abgeleitet: ein Feld ohne Adresse in der Quelle bleibt bytegleich", abgeleitet.img, "systems/pruef/abgeleitet.webp")
    schluessel = SCHLUESSEL

    /*
     * stre-T-854: EIN EFFEKT SETZT EINE ADRESSE (Kalt-Review T-834). Foundry
     * wendet Effekte nach `prepareBaseData` an, also nach der Huelle
     * (`Actor#prepareEmbeddedDocuments` ruft `applyActiveEffects`, und der
     * setzt ein Schemafeld wie `img` per `applyField`). Nach `reset()` steht
     * deshalb der Effektwert im Feld. Ist er selbst eine Adresse, durfte das
     * Neuableiten ihn nicht mit der Quelle ueberschreiben. Die Attrappe setzt
     * Wert und `overrides` wie Foundry. Bei dnd5e wirkt eine Verzauberung
     * eines eingebetteten Gegenstands nur im `reset()` des Akteurs
     * (`Item5e#prepareEmbeddedDocuments`: nur bei `actor._embeddedPreparation`).
     */
    const EFFEKTBILD = "beneos_assets/cloud/maps/pruef/pruef-verwandelt.webp"
    class AkteurMitEffekt extends Akteur {
      reset() {
        super.reset()
        this.overrides = {}
        if (this._source.effektImg) { this.img = this._source.effektImg; this.overrides = { img: this._source.effektImg } }
      }
    }
    class VerzauberterGegenstand extends Gegenstand {
      reset() {
        super.reset()
        this.overrides = {}
        if (this.eltern?._embeddedPreparation && this._source.zauberImg) {
          this.img = this._source.zauberImg; this.overrides = { img: this._source.zauberImg }
        }
      }
    }
    class AkteurMitVerzaubertem extends Akteur {
      static metadata = { embedded: { Item: "items" } }
      reset() {
        super.reset()
        this._embeddedPreparation = true
        this.items = (this._source.items ?? []).map((q) => {
          const g = new VerzauberterGegenstand("Item", q)
          g.eltern = this
          g.reset()
          return g
        })
        delete this._embeddedPreparation
      }
    }
    for (const [name, aendern, einstellung] of [
      ["Schluessel A nach B", () => { schluessel = NEU }, SETTING.key],
      ["Basis gate nach gate2", () => { einstellungen[SETTING.base] = ANDERE }, SETTING.base],
      ["Schluessel entfernt", () => { schluessel = "" }, SETTING.key],
    ]) {
      for (const [form, wert] of [["frei", FREI(EFFEKTBILD)], ["altSchluessel", MIT(ALTER, EFFEKTBILD)]]) {
        schluessel = SCHLUESSEL; einstellungen[SETTING.base] = GATE
        const quelle = { _id: "effektadr000854", img: FREI(BILD), effektImg: wert }
        const a = new AkteurMitEffekt("Actor", kopie(quelle))
        const gQuelle = { _id: "verzaubert00854", img: "", items: [{ _id: "zaubergegen0854", img: FREI(BILD), zauberImg: wert }] }
        const v = new AkteurMitVerzaubertem("Actor", kopie(gQuelle))
        game.actors = [a]; game.scenes = []; game.users = []
        game.packs = [{ documentName: "Actor", contents: [v] }]
        aendern()
        await wechsel(`${MODULE_ID}.${einstellung}`)
        const zwilling = new AkteurMitEffekt("Actor", kopie(quelle))
        const gZwilling = new AkteurMitVerzaubertem("Actor", kopie(gQuelle))
        t.gleich(`T-854 Effektadresse ${form}, ${name}: der Akteur gleicht dem reset()-Zwilling`, a.img === zwilling.img, true)
        t.gleich(`T-854 Verzauberung ${form}, ${name}: der eingebettete Gegenstand gleicht dem reset()-Zwilling`,
          v.items[0]?.img === gZwilling.items[0]?.img, true)
      }
    }
    schluessel = SCHLUESSEL; einstellungen[SETTING.base] = GATE

    // Gegenwert: ein Effekt auf einem anderen Feld setzt nichts zurueck.
    class AkteurMitFremdemEffekt extends Akteur {
      reset() { super.reset(); this.overrides = { system: { hp: 1 } } }
    }
    const fremdEffekt = new AkteurMitFremdemEffekt("Actor", { _id: "fremdeffekt0854", img: FREI(BILD) })
    game.actors = [fremdEffekt]; game.scenes = []; game.packs = []; game.users = []
    schluessel = NEU
    resets = 0
    await wechsel(`${MODULE_ID}.${SETTING.key}`)
    t.gleich("T-854 Gegenwert: ein Effekt auf einem Feld ohne Leinwand fuehrt nicht in reset()", resets, 0)
    t.gleich("T-854 Gegenwert: das Bild traegt trotzdem den neuen Schluessel", zaehle(fremdEffekt.img, NEU), 1)
    schluessel = SCHLUESSEL

    // Gegenwert wie in der Pruefwelt gemessen: eine Verzauberung ohne Adresse
    // auf beiden Seiten fuehrt nicht in reset() (27 Faelle in 19 Packakteuren).
    const ohneAdresse = new AkteurMitVerzaubertem("Actor", { _id: "ohneadress00854", img: "",
      items: [{ _id: "ohneadrgeg00854", img: "icons/pruef/schwert.webp", zauberImg: "icons/pruef/flammenschwert.webp" }] })
    game.actors = []; game.scenes = []; game.users = []; game.packs = [{ documentName: "Actor", contents: [ohneAdresse] }]
    schluessel = NEU
    resets = 0
    await wechsel(`${MODULE_ID}.${SETTING.key}`)
    t.gleich("T-854 Gegenwert: eine Verzauberung ohne Adresse fuehrt nicht in reset()", resets, 0)
    t.gleich("T-854 Gegenwert: die Verzauberung ohne Adresse bleibt stehen", ohneAdresse.items[0].img, "icons/pruef/flammenschwert.webp")
    schluessel = SCHLUESSEL

    // Lokale Quelle, die Verzauberung setzt eine Adresse: auch das zaehlt beim
    // Akteur. Sonst bekaeme ueber die abgeleitete Adresse nur der Gegenstand
    // reset(), und dnd5e liesse die Verzauberung dabei fallen (Kalt-Review T-854).
    const lokalQuelle = { _id: "lokalverz00854a", img: "",
      items: [{ _id: "lokalverz00854b", img: "icons/pruef/schwert.webp", zauberImg: FREI(EFFEKTBILD) }] }
    const lokal = new AkteurMitVerzaubertem("Actor", kopie(lokalQuelle))
    game.actors = []; game.scenes = []; game.users = []; game.packs = [{ documentName: "Actor", contents: [lokal] }]
    schluessel = NEU
    await wechsel(`${MODULE_ID}.${SETTING.key}`)
    const lokalZwilling = new AkteurMitVerzaubertem("Actor", kopie(lokalQuelle))
    t.gleich("T-854 lokale Quelle, Verzauberung mit Adresse: der Gegenstand gleicht dem reset()-Zwilling",
      `${lokal.items[0]?.img === lokalZwilling.items[0]?.img} ${lokal.items[0]?.img === FREI(EFFEKTBILD)}`, "true true")
    schluessel = SCHLUESSEL

    // Ein Wurf beim Lesen von `overrides` zaehlt als Effekt: genau ein reset(),
    // und das Ergebnis gleicht dem Zwilling.
    class AkteurMitWurf extends Akteur {
      get overrides() { throw new Error("pruefsatz") }
      set overrides(_) { /* die Attrappe haelt keine */ }
    }
    const wurfQuelle = { _id: "wurfakteur00854", img: FREI(BILD) }
    const wurf = new AkteurMitWurf("Actor", kopie(wurfQuelle))
    game.actors = [wurf]; game.scenes = []; game.packs = []; game.users = []
    schluessel = NEU
    resets = 0
    await wechsel(`${MODULE_ID}.${SETTING.key}`)
    const wurfResets = resets
    const wurfZwilling = new AkteurMitWurf("Actor", kopie(wurfQuelle))
    t.gleich("T-854 Wurf beim Lesen von overrides: genau ein reset(), gleich dem Zwilling",
      `${wurfResets} ${wurf.img === wurfZwilling.img}`, "1 true")
    schluessel = SCHLUESSEL

    // Ein noch nicht gebautes Delta mit Effekt auf einem Leinwandfeld bekommt kein reset() (stre-T-811).
    class FaulerEffekt extends Akteur {
      get isLazyDelta() { return true }
      reset() { super.reset(); this.overrides = { img: FREI(EFFEKTBILD) } }
    }
    const faulerEffekt = new FaulerEffekt("Actor", { _id: "faulereff00854a", img: FREI(BILD) })
    game.actors = [faulerEffekt]; game.scenes = []; game.packs = []; game.users = []
    schluessel = NEU
    resets = 0
    await wechsel(`${MODULE_ID}.${SETTING.key}`)
    t.gleich("T-854 faules Delta mit Effekt auf img: kein reset()", resets, 0)
    schluessel = SCHLUESSEL

    /*
     * Ein Token mit Effekt auf seinem Bild (Foundry 14: `TokenDocument` fuehrt
     * `overrides`): nur das Token bekommt reset(), nicht die Szene. Sonst
     * bereitete die Szene jedes Token neu vor und baute das faule Delta des
     * Nachbarn (Kalt-Review T-854).
     */
    let szenenResets = 0
    let tokenResets = 0
    class EffektToken extends Dokument {
      static metadata = { embedded: { ActorDelta: "delta" } }
      get isLinked() { return false }
      // Gebaut, also kein `gebaut++`: die Tokenschleife darf dieses Delta lesen.
      get delta() { return { reset() {} } }
      reset() {
        tokenResets++
        this.flags = kopie(this._source.flags ?? {})
        this.texture = { src: this._source.texture.src }
        this.prepareBaseData()
        this.texture.src = this._source.effektSrc
        this.overrides = { texture: { src: this._source.effektSrc } }
      }
    }
    class SzeneMitEffektToken extends Szene {
      static metadata = { embedded: { Token: "tokens" } }
      reset() {
        szenenResets++
        super.reset()
        this.tokens = [new EffektToken("Token", kopie(this._source.effektToken)), new FaulesToken("Token", kopie(this._source.faulesToken))]
      }
    }
    const configToken = globalThis.CONFIG.Token
    globalThis.CONFIG.Token = { documentClass: EffektToken }
    installStreamLeinwand()
    const effektSzene = new SzeneMitEffektToken("Scene", { _id: "effektszen00854", flags: {},
      effektToken: { _id: "effekttoke00854", flags: {}, texture: { src: FREI(BILD) }, effektSrc: FREI(EFFEKTBILD) },
      faulesToken: { _id: "faulestoke00854", flags: {} } })
    game.actors = []; game.scenes = [effektSzene]; game.packs = []; game.users = []
    szenenResets = 0; tokenResets = 0; gebaut = 0
    schluessel = NEU
    await wechsel(`${MODULE_ID}.${SETTING.key}`)
    t.gleich("T-854 Token mit Effekt: die Szene bekommt kein reset(), nur das Token, und kein faules Delta wird gebaut",
      `${szenenResets} ${tokenResets} ${gebaut}`, "0 1 0")
    t.gleich("T-854 Token mit Effekt: das Bild bleibt der Effektwert", effektSzene.tokens[0].texture.src, FREI(EFFEKTBILD))
    globalThis.CONFIG.Token = configToken
    schluessel = SCHLUESSEL

    /*
     * stre-T-855: DIE EFFEKTHUELLE. Foundry wendet Effekte nach
     * `prepareBaseData` an (13: `actor.mjs:416`; 14: zweimal, Phase `initial`
     * und `final`), also nach der Huelle `beneosLeinwand`. Ein Effektwert
     * `beneos://...` blieb deshalb roh, und der Kunde sah ein Bild, das nicht
     * laedt. Die Attrappe setzt Wert und `overrides` wie Foundry; eine
     * Aenderung ohne Phase wirkt in der ersten, `overrides` sammelt ueber beide.
     */
    const setzePfad = (ziel, pfad, wert) => {
      const teile = pfad.split(".")
      const letztes = teile.pop()
      for (const s of teile) ziel = ziel[s] ??= {}
      ziel[letztes] = wert
    }
    class EffektAkteur extends Akteur {
      reset() {
        this.flags = kopie(this._source.flags ?? {})
        this.img = this._source.img
        this.system = { hp: 0 }
        this.overrides = {}
        this.prepareBaseData()
        for (const phase of this._source.phasen ?? [undefined]) this.applyActiveEffects(phase)
      }
      applyActiveEffects(phase) {
        const erste = (this._source.phasen ?? [undefined])[0]
        for (const c of this._source.effekte ?? []) {
          if ((c.phase ?? erste) !== phase) continue
          setzePfad(this, c.key, c.value)
          setzePfad(this.overrides, c.key, c.value)
        }
      }
    }
    const configActor = globalThis.CONFIG.Actor
    globalThis.CONFIG.Actor = { documentClass: EffektAkteur }
    installStreamLeinwand()
    schluessel = SCHLUESSEL; einstellungen[SETTING.base] = GATE
    const effektQuelle = { _id: "effekthuel0855a", img: FREI(BILD), effekte: [{ key: "img", value: FREI(EFFEKTBILD) }] }
    const huelle = new EffektAkteur("Actor", kopie(effektQuelle))
    t.gleich("T-855 Effekthuelle: ein Effekt mit Platzhalter auf img traegt vorbereitet die Toradresse",
      huelle.img === TOR(EFFEKTBILD), true)
    t.gleich("T-855 Effekthuelle: die Quelle des Effekts bleibt der Platzhalter", huelle._source.effekte[0].value, FREI(EFFEKTBILD))
    const hp = new EffektAkteur("Actor", { _id: "effekthuel0855b", img: FREI(BILD), effekte: [{ key: "system.hp", value: 7 }] })
    t.gleich("T-855 Gegenprobe: ein Effekt auf system.hp, das Bild aus der Quelle bleibt vorbereitet",
      `${hp.img === TOR(BILD)} ${hp.system.hp}`, "true 7")
    const lokalEffekt = new EffektAkteur("Actor", { _id: "effekthuel0855c", img: FREI(BILD),
      effekte: [{ key: "img", value: "icons/pruef/verwandelt.webp" }] })
    t.gleich("T-855 Gegenprobe: ein Effektwert ohne Adresse bleibt bytegleich", lokalEffekt.img, "icons/pruef/verwandelt.webp")
    // Zwei Phasen, die Aenderung nur in der ersten: die zweite trifft den schon
    // umgeschriebenen Wert in `overrides` noch einmal, und er bleibt gleich.
    const phasen = new EffektAkteur("Actor", { ...kopie(effektQuelle), _id: "effekthuel0855d", phasen: ["initial", "final"] })
    t.gleich("T-855 zwei Phasen wie Foundry 14: die zweite laesst die Toradresse stehen", phasen.img === TOR(EFFEKTBILD), true)
    for (const [name, aendern, einstellung] of [
      ["Schluessel A nach B", () => { schluessel = NEU }, SETTING.key],
      ["Basis gate nach gate2", () => { einstellungen[SETTING.base] = ANDERE }, SETTING.base],
      ["Schluessel entfernt", () => { schluessel = "" }, SETTING.key],
    ]) {
      schluessel = SCHLUESSEL; einstellungen[SETTING.base] = GATE
      const w = new EffektAkteur("Actor", kopie(effektQuelle))
      const p = new EffektAkteur("Actor", kopie(effektQuelle))
      game.actors = [w]; game.scenes = []; game.users = []; game.packs = [{ documentName: "Actor", contents: [p] }]
      aendern()
      await wechsel(`${MODULE_ID}.${einstellung}`)
      const zwilling = new EffektAkteur("Actor", kopie(effektQuelle))
      t.gleich(`T-855 Gleichwert ${name}: Effekt-Platzhalter in Welt und Kompendium wie nach reset()`,
        `${w.img === zwilling.img} ${p.img === zwilling.img}`, "true true")
    }
    schluessel = SCHLUESSEL; einstellungen[SETTING.base] = GATE
    const nachWechsel = new EffektAkteur("Actor", kopie(effektQuelle))
    game.actors = [nachWechsel]; game.scenes = []; game.users = []; game.packs = []
    schluessel = NEU
    await wechsel(`${MODULE_ID}.${SETTING.key}`)
    t.gleich("T-855 Schluessel A nach B: der Effektwert traegt den neuen Schluessel", zaehle(nachWechsel.img, NEU), 1)
    globalThis.CONFIG.Actor = configActor
    schluessel = SCHLUESSEL
  } finally {
    Dokument.prototype.reset = resetVorher
    schluessel = SCHLUESSEL; einstellungen[SETTING.base] = GATE; einstellungen[SETTING.mode] = true
    Object.assign(game, welt)
  }
}

t.ende()
