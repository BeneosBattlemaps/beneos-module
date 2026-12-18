/**
 * stream-fremdflaggen.test.mjs
 *
 * Pruefsatz zu stre-T-128 und stre-T-686: FREMDE FLAGS BEIM EINBAU UND DER
 * STARTLAUF, DER DEN SCHLUESSEL AUS DEN FLAGS DER GEPRUEFTEN FREMDEN LESER
 * NIMMT.
 *
 *   node scripts/stream/stream-fremdflaggen.test.mjs
 *
 * Rueckgabewert 0 heisst alle Faelle gruen, 1 heisst mindestens einer rot.
 * Jede Probe ist im Sabotagelaeufer bewacht (`tools/stream-sabotagen.mjs`,
 * Satz `fremdflaggen`).
 *
 * WARUM. Ein fremdes Modul setzt keinen Schluessel ein: es spielt die
 * Zeichenkette, die in seinem Flag steht. Seit stre-T-128 stand dort deshalb
 * die Toradresse mit dem Schluessel, auf der Platte und in jeder Weltkopie.
 * Seit stre-T-686 gilt fuer die geprueften fremden Leser (`FREMD_LESER`:
 * monks-active-tiles, pin-cushion): auf der Platte `beneos://`, die
 * Toradresse erst im vorbereiteten Flag (Proben dazu in
 * `stream-fremdleser.test.mjs`). Jeder andere fremde Namensraum behaelt die
 * Toradresse wie bisher.
 *
 * ZWEI TEILE, und beide haben hier ihre Faelle:
 *   - die Regel beim Einbau, `applyStreamAddresses` in `stream-install.mjs`;
 *   - der Startlauf `fremdflaggenFalten` in `stream-fremdflaggen.mjs`, bei
 *     jedem GM-Start mit Schluessel, ohne Weltmarke.
 *
 * Die Haelfte der Faelle sind Gegenfaelle: das eigene Flag, das `img`-Feld,
 * HTML, ein fremder Namensraum ausserhalb der Liste und gewoehnliche Felder
 * muessen bleiben, wie sie vorher waren.
 */
import { installiereFoundry, pruefstand } from "../../tools/lib/foundry-attrappe.mjs"

const { SETTING, assetUrl, platzhalterAdresse, MODULE_ID, nachzugRiegelNehmenNachRuecklauf, nachzugRiegelLoesen,
  RIEGEL_FRIST_FUER_PRUEFSATZ } = await import("./stream-settings.mjs")

const GATE = "https://stream.beneos-battlemaps.com"
const SCHLUESSEL = "pk_pruefsatz_fremdflaggen"
let schluesselAn = true

const einstellungen = {
  get [SETTING.key]() { return schluesselAn ? SCHLUESSEL : "" },
  [SETTING.base]: GATE,
  [SETTING.mode]: true,
  [SETTING.nachzugRiegel]: "",
  [SETTING.fremdflaggenZurueck]: false,
  // Die Kachelvorlagen von monks-active-tiles; die Attrappe liest den Namen
  // ohne Modul.
  "tile-templates": "[]",
}
installiereFoundry({ einstellungen })

const { applyStreamAddresses } = await import("./stream-install.mjs")
const { fremdflaggenFalten, fremdflaggenZurueck } = await import("./stream-fremdflaggen.mjs")

const t = pruefstand("stre-T-128 und stre-T-686: fremde Flags beim Einbau und der Startlauf")

const MAT = "monks-active-tiles"
const ANDERES = "monks-sound-enhancements"
const REL = "beneos_bm_pruefsatz"
const VAR = "4k"
const VIDEO = "beneos_assets/cloud/maps/pruef/pruef-karte.webm"
const KLANG = "beneos_assets/cloud/maps/pruef/pruef-klang.ogg"
const BILD = "beneos_assets/cloud/maps/pruef/pruef-bild.webp"
const ziele = new Map([VIDEO, KLANG, BILD].map((p) => [p, assetUrl(REL, VAR, p)]))
const TOR = (p) => ziele.get(p)
const FREI = (p) => platzhalterAdresse(REL, VAR, p)
const kopie = (x) => JSON.parse(JSON.stringify(x))

t.abschnitt("Gegenproben der Vorbedingung")
t.gleich("das Ziel in der Liste traegt den Schluessel", TOR(KLANG).includes(SCHLUESSEL), true)
t.gleich("die schluesselfreie Form beginnt mit beneos://", FREI(KLANG).startsWith("beneos://"), true)

t.abschnitt("applyStreamAddresses(): die Regel beim Einbau")
{
  const kachel = {
    texture: { src: VIDEO },
    flags: {
      [MODULE_ID]: { stream: { video: VIDEO } },
      [MAT]: {
        actions: [{ command: "playsound", data: { audiofile: KLANG } }],
        img: BILD,
        notiz: `<p><img src="${BILD}"></p>`,
      },
      [ANDERES]: { klang: KLANG, liste: [KLANG] },
    },
  }
  applyStreamAddresses(kachel, ziele)
  t.gleich("ein fremdes Flag ausserhalb der Liste: auch in einer Liste die Toradresse", kachel.flags[ANDERES].liste[0], TOR(KLANG))
  t.gleich("eigenes Flag stream.video wird schluesselfrei", kachel.flags[MODULE_ID].stream.video, FREI(VIDEO))
  t.gleich("audiofile unter monks-active-tiles wird schluesselfrei", kachel.flags[MAT].actions[0].data.audiofile, FREI(KLANG))
  t.gleich("ein fremdes Flag ausserhalb der Liste behaelt die Toradresse", kachel.flags[ANDERES].klang, TOR(KLANG))
  t.gleich("gewoehnliches Feld texture.src wird schluesselfrei", kachel.texture.src, FREI(VIDEO))
  t.gleich("das img-Feld bleibt auch unter einem fremden Flag oertlich", kachel.flags[MAT].img, BILD)
  t.gleich("HTML unter einem fremden Flag bekommt die Toradresse, nicht Form (a)",
    kachel.flags[MAT].notiz, `<p><img src="${TOR(BILD)}"></p>`)
}
{
  // Eingebettet: die Szene traegt Kacheln, jede mit eigenen Flags. Die Regel
  // haengt am Schluessel `flags`, nicht an der Tiefe.
  const szene = {
    flags: { [ANDERES]: { klang: KLANG } },
    tiles: [{ flags: { [ANDERES]: { klang: KLANG }, [MODULE_ID]: { stream: { video: VIDEO } } } }],
  }
  applyStreamAddresses(szene, ziele)
  t.gleich("fremdes Flag der Szene behaelt die Toradresse", szene.flags[ANDERES].klang, TOR(KLANG))
  t.gleich("fremdes Flag einer eingebetteten Kachel behaelt die Toradresse", szene.tiles[0].flags[ANDERES].klang, TOR(KLANG))
  t.gleich("eigenes Flag einer eingebetteten Kachel wird schluesselfrei", szene.tiles[0].flags[MODULE_ID].stream.video, FREI(VIDEO))
}
{
  // `flags: null` kommt in Altdaten vor. Der Einbau darf daran nicht brechen.
  const ohne = { flags: null, src: VIDEO }
  let ok = true
  try { applyStreamAddresses(ohne, ziele) } catch (_e) { ok = false }
  t.gleich("Flags null brechen den Einbau nicht ab", ok && ohne.flags === null && ohne.src === FREI(VIDEO), true)
}
{
  // Kalt-Review 17.11.2026, W6: zwei Regeln ohne Wache. Unter einem fremden
  // Flag bleibt alles fremd, auch ein tiefer liegendes `flags.beneos-module`;
  // und eine Liste behaelt den Feldnamen, damit `img` gesperrt bleibt.
  const tief = { flags: { [ANDERES]: { teil: { flags: { [MODULE_ID]: { klang: KLANG } } } } }, img: [BILD] }
  applyStreamAddresses(tief, ziele)
  t.gleich("W6: unter einem fremden Flag bleibt auch ein tieferes eigenes Flag fremd",
    tief.flags[ANDERES].teil.flags[MODULE_ID].klang, TOR(KLANG))
  t.gleich("W6: eine Liste im img-Feld bleibt oertlich", JSON.stringify(tief.img), JSON.stringify([BILD]))
}

t.abschnitt("fremdflaggenFalten(): der Startlauf")

/*
 * Eine Attrappenwelt. Jedes Dokument liefert seine eingebetteten Sammlungen
 * ueber `getEmbeddedCollection` als eigene Dokumente, wie der Kern; Schreiben
 * wird aufgezeichnet.
 */
const UNTER = { Scene: { Tile: "tiles" }, Actor: { Item: "items" }, Item: { ActiveEffect: "effects" }, Tile: {}, ActiveEffect: {} }
function dok(art, quelle, protokoll) {
  const embedded = UNTER[art] ?? {}
  return {
    id: quelle._id,
    documentName: art,
    constructor: { metadata: { embedded } },
    toObject: () => kopie(quelle),
    async update(a) {
      if (protokoll.wirft) throw new Error(`abgelehnt ${TOR(KLANG)}`)
      protokoll.liste.push([art, quelle._id, "update", a])
    },
    async updateEmbeddedDocuments(k, teile) {
      if (protokoll.wirft) throw new Error(`abgelehnt ${TOR(KLANG)}`)
      protokoll.liste.push([art, quelle._id, k, teile])
    },
    getEmbeddedCollection(k) { return (quelle[embedded[k]] ?? []).map((q) => dok(k, q, protokoll)) },
  }
}
const SAMMLUNGEN = ["journal", "actors", "items", "tables", "cards", "messages", "scenes", "playlists", "macros"]
/** Legt die Welt an: je Sammlung eine Liste von [art, quelle]. */
function welt(inhalt, { wirft = false } = {}) {
  const protokoll = { liste: [], wirft }
  for (const n of SAMMLUNGEN) globalThis.game[n] = (inhalt[n] ?? []).map(([art, q]) => dok(art, q, protokoll))
  return protokoll.liste
}
/** Die Szene, wie sie eine Welt aus der Zeit von stre-T-128 traegt. */
const altSzene = () => ({
  _id: "szene0000000001",
  flags: {
    [ANDERES]: { klang: TOR(KLANG) },
    [MAT]: { notiz: `<img src="${TOR(BILD)}">` },
    [MODULE_ID]: { stream: { video: FREI(VIDEO) } },
  },
  tiles: [{
    _id: "kachel000000001",
    flags: {
      [MAT]: { actions: [{ data: { audiofile: TOR(KLANG) } }, { data: { audiofile: "sounds/eigen.ogg" } }] },
      // Das eigene Flag gehoert dem Lauf aus stre-T-122 E: dieser Lauf schreibt
      // es nicht und zaehlt es auch nicht als Rest.
      [MODULE_ID]: { stream: { video: TOR(VIDEO) } },
    },
  }],
})
const altWelt = (optionen) => welt({ scenes: [["Scene", altSzene()]] }, optionen)

/** Konsolenzeilen eines Laufs mitschneiden. */
async function mitschnitt(fn) {
  const zeilen = []
  const alt = { log: console.log, warn: console.warn }
  console.log = (...a) => zeilen.push(a.join(" "))
  console.warn = (...a) => zeilen.push(a.join(" "))
  try { return { wert: await fn(), zeilen } } finally { console.log = alt.log; console.warn = alt.warn }
}
const kachelTeil = (liste) => liste.find(([, , k]) => k === "Tile")?.[3]?.[0] ?? {}

{
  // F-13 trocken: nichts geschrieben, nichts gesetzt.
  const geschrieben = altWelt()
  const { wert: b } = await mitschnitt(() => fremdflaggenFalten({ trocken: true }))
  t.gleich("trocken: nichts geschrieben", geschrieben.length, 0)
  t.gleich("trocken: eine Adresse gezaehlt", b.adressen, 1)
  t.gleich("trocken: HTML und der Namensraum ausserhalb der Liste als Rest gezaehlt", b.rest, 2)
  t.gleich("trocken: die alte Marke bleibt, wie sie ist", einstellungen[SETTING.fremdflaggenZurueck], false)
}
{
  // F-11: die Welt mit Toradresse unter monks-active-tiles.
  const geschrieben = altWelt()
  let riegelBeimSchreiben = ""
  const urRufe = globalThis.game.scenes[0].updateEmbeddedDocuments
  globalThis.game.scenes[0].updateEmbeddedDocuments = async (...a) => {
    riegelBeimSchreiben = String(einstellungen[SETTING.nachzugRiegel])
    return urRufe(...a)
  }
  const { wert: b, zeilen } = await mitschnitt(() => fremdflaggenFalten())
  const kachel = kachelTeil(geschrieben)
  t.gleich("Kachel: audiofile wird beneos://, das eigene Feld daneben bleibt",
    JSON.stringify(kachel[`flags.${MAT}`]),
    JSON.stringify({ actions: [{ data: { audiofile: FREI(KLANG) } }, { data: { audiofile: "sounds/eigen.ogg" } }] }))
  t.gleich("Kachel: die Kennung steht im Teil", kachel._id, "kachel000000001")
  t.gleich("Kachel: das eigene Flag wird nicht geschrieben", `flags.${MODULE_ID}` in kachel, false)
  t.gleich("Szene: nichts geschrieben, HTML und der andere Namensraum bleiben",
    geschrieben.some(([, , k]) => k === "update"), false)
  t.gleich("der Bericht zaehlt eine Adresse", b.adressen, 1)
  t.gleich("das Geschriebene traegt keinen Schluessel", JSON.stringify(geschrieben).includes(SCHLUESSEL), false)
  t.gleich("die alte Marke steht danach auf true", einstellungen[SETTING.fremdflaggenZurueck], true)
  t.gleich("die Zaehlzeile nennt keinen Schluessel und keine Adresse",
    zeilen.some((z) => z.includes("pk_") || z.includes(SCHLUESSEL) || z.includes("http") || z.includes("beneos://")), false)
  t.gleich("die Zaehlzeile steht da", zeilen.some((z) => z.startsWith("Beneos Stream | Fremde Flags:")), true)
  t.gleich("der Riegel ist danach wieder frei", einstellungen[SETTING.nachzugRiegel], "")
  t.gleich("W5: der Ruecklauf haelt den Riegel unter seinem Zweck", riegelBeimSchreiben.endsWith("|fremdflaggen"), true)
}
{
  // F-11c: ein zweiter Start, nachdem eine aeltere Fassung zurueckgeschrieben
  // hat. Keine Weltmarke haelt ihn auf.
  const geschrieben = altWelt()
  const { wert: b } = await mitschnitt(() => fremdflaggenFalten())
  t.gleich("zweiter Start: wieder gefaltet", kachelTeil(geschrieben)[`flags.${MAT}`]?.actions?.[0]?.data?.audiofile, FREI(KLANG))
  t.gleich("zweiter Start: gelaufen, nicht erledigt", b.grund, "gelaufen")
}
{
  // F-12: eine Welt ohne Toradresse unter den Lesern. Der besetzte Riegel
  // zeigt, dass er gar nicht erst genommen wird; die alte Marke wird trotzdem
  // gesetzt.
  einstellungen[SETTING.fremdflaggenZurueck] = false
  einstellungen[SETTING.nachzugRiegel] = `andere|${Date.now()}|zufall`
  const szene = altSzene()
  szene.tiles[0].flags[MAT].actions[0].data.audiofile = FREI(KLANG)
  const geschrieben = welt({ scenes: [["Scene", szene]] })
  const { wert: b } = await mitschnitt(() => fremdflaggenFalten())
  t.gleich("nichts umzustellen: nichts geschrieben", geschrieben.length, 0)
  t.gleich("nichts umzustellen: der Rest wird gezaehlt", b.rest, 2)
  t.gleich("nichts umzustellen: die alte Marke wird ohne Riegel gesetzt", einstellungen[SETTING.fremdflaggenZurueck], true)
  t.gleich("nichts umzustellen: Grund genannt", b.grund, "gelaufen")
  einstellungen[SETTING.nachzugRiegel] = ""
  einstellungen[SETTING.fremdflaggenZurueck] = false
}
{
  const geschrieben = altWelt({ wirft: true })
  const { wert: b, zeilen } = await mitschnitt(() => fremdflaggenFalten())
  t.gleich("Fehlschlag: als Fehler gezaehlt", b.fehler > 0, true)
  t.gleich("W3: der Fehlschlag nennt Art und Kennung", zeilen.some((z) => z.includes("Scene szene0000000001")), true)
  t.gleich("W3: die Meldung traegt nicht den Fehlertext", zeilen.some((z) => z.includes("abgelehnt") || z.includes(SCHLUESSEL)), false)
  void geschrieben
  einstellungen[SETTING.fremdflaggenZurueck] = false
}
{
  // F-13: ein Spieler, keine Spielleitung.
  globalThis.game.user.isGM = false
  const geschrieben = altWelt()
  const { wert: b } = await mitschnitt(() => fremdflaggenFalten())
  globalThis.game.user.isGM = true
  t.gleich("Spieler: nichts geschrieben", geschrieben.length, 0)
  t.gleich("Spieler: Grund genannt", b.grund, "kein gm")
  t.gleich("Spieler: die alte Marke bleibt", einstellungen[SETTING.fremdflaggenZurueck], false)
}
{
  // F-13: ein besetzter Riegel, eine andere Sitzung laeuft gerade.
  einstellungen[SETTING.nachzugRiegel] = `andere|${Date.now()}|zufall`
  const geschrieben = altWelt()
  const { wert: b } = await mitschnitt(() => fremdflaggenFalten())
  t.gleich("Riegel besetzt: nichts geschrieben", geschrieben.length, 0)
  t.gleich("Riegel besetzt: Grund genannt", b.grund, "riegel")
  einstellungen[SETTING.nachzugRiegel] = ""
  einstellungen[SETTING.fremdflaggenZurueck] = false
}
{
  // Ein Dokument, das sich nicht lesen laesst: Fehler, kein Riegel (W4).
  einstellungen[SETTING.nachzugRiegel] = `andere|${Date.now()}|zufall`
  altWelt()
  globalThis.game.scenes[0].toObject = () => { throw new Error(`unlesbar ${TOR(KLANG)}`) }
  const { wert: b, zeilen } = await mitschnitt(() => fremdflaggenFalten())
  einstellungen[SETTING.nachzugRiegel] = ""
  t.gleich("unlesbares Dokument: als Fehler gezaehlt", b.fehler > 0, true)
  t.gleich("W4: nur Fehler: der Riegel wird nicht genommen", b.grund, "gelaufen")
  t.gleich("unlesbares Dokument: kein Fehlertext in der Konsole", zeilen.some((z) => z.includes("unlesbar") || z.includes(SCHLUESSEL)), false)
  einstellungen[SETTING.fremdflaggenZurueck] = false
}
{
  // F-13: ohne Schluessel.
  schluesselAn = false
  const geschrieben = altWelt()
  const { wert: b } = await mitschnitt(() => fremdflaggenFalten())
  schluesselAn = true
  t.gleich("ohne Schluessel: nichts geschrieben", geschrieben.length, 0)
  t.gleich("ohne Schluessel: die alte Marke bleibt", einstellungen[SETTING.fremdflaggenZurueck], false)
  t.gleich("ohne Schluessel: Grund genannt", b.grund, "ohne schluessel")
}
{
  // Der alte Name zaehlt nur noch, wie der Trockenlauf: er laeuft nie mehr
  // auf die Toradresse zurueck.
  const geschrieben = altWelt()
  const { wert: b } = await mitschnitt(() => fremdflaggenZurueck())
  t.gleich("fremdflaggenZurueck: nichts geschrieben", geschrieben.length, 0)
  t.gleich("fremdflaggenZurueck: als Trockenlauf", b.trocken, true)
}

t.abschnitt("F-11b: Tiefe, Prototyp-Token, Kompendium und Kachelvorlagen")
{
  // Effekt unter Gegenstand unter Akteur (Tiefe 3), dazu das Prototyp-Token
  // (W2) und ein Flag in einer Liste, das kein Punktpfad erreicht.
  const akteur = {
    _id: "akteur000000001",
    // Das eigene Flag traegt den Schluessel: es gehoert dem eigenen Lauf, nicht diesem.
    prototypeToken: { flags: { [MAT]: { klang: TOR(KLANG) }, [MODULE_ID]: { stream: { video: TOR(VIDEO) } } } },
    system: { liste: [{ flags: { [MAT]: { klang: TOR(KLANG) } } }] },
    items: [{ _id: "gegenstand00001", flags: {}, effects: [{ _id: "effekt000000001", flags: { [MAT]: { klang: TOR(KLANG) } } }] }],
  }
  const geschrieben = welt({ actors: [["Actor", akteur]] })
  einstellungen["tile-templates"] = JSON.stringify([{ flags: { [MAT]: { klang: TOR(KLANG) } } }])
  globalThis.game.packs = [{ getDocuments: async () => [dok("Tile", { _id: "kachel000000009", flags: { [MAT]: { klang: TOR(KLANG) } } }, { liste: geschrieben })] }]
  const { wert: trocken } = await mitschnitt(() => fremdflaggenFalten({ trocken: true }))
  const { wert: b } = await mitschnitt(() => fremdflaggenFalten())
  const eigen = geschrieben.find(([art, , k]) => art === "Actor" && k === "update")?.[3] ?? {}
  const effekt = geschrieben.find(([art, , k]) => art === "Item" && k === "ActiveEffect")?.[3]?.[0] ?? {}
  t.gleich("W2: fremdes Flag im Prototyp-Token wird beneos://",
    JSON.stringify(eigen[`prototypeToken.flags.${MAT}`]), JSON.stringify({ klang: FREI(KLANG) }))
  t.gleich("W2: eigenes Flag im Prototyp-Token wird nicht geschrieben", `prototypeToken.flags.${MODULE_ID}` in eigen, false)
  t.gleich("W2: ein fremdes Flag in einer Liste wird nicht geschrieben", Object.keys(eigen).some((k) => k.startsWith("system")), false)
  t.gleich("F-11b Tiefe 3: der Effekt unter dem Gegenstand wird beneos://", effekt[`flags.${MAT}`]?.klang, FREI(KLANG))
  t.gleich("F-11b Tiefe 3: er traegt seine Kennung", effekt._id, "effekt000000001")
  t.gleich("F-11b Kompendium und Vorlagen werden nicht geschrieben", geschrieben.filter(([art]) => art === "Tile").length, 0)
  t.gleich("F-11b trocken schreibt nichts, der Lauf den Akteur genau einmal",
    geschrieben.filter(([art, , k]) => art === "Actor" && k === "update").length, 1)
  // Rest im Lauf: das Flag in der Liste und die Vorlage. Im Trockenlauf
  // dazu das Kompendium.
  t.gleich("F-11b Lauf: Liste und Vorlage zaehlen als Rest", b.rest, 2)
  t.gleich("F-11b trocken: dazu das Kompendium", trocken.rest, 3)
  t.gleich("F-11b zwei Adressen gezaehlt, Prototyp-Token und Effekt", b.adressen, 2)
  einstellungen["tile-templates"] = "[]"
  globalThis.game.packs = []
}
{
  // Kalt-Review W3: ein Kompendium, das sich nicht laden laesst, zaehlt als
  // Fehler, nicht als null Stellen. Die Warnzeile traegt keinen Fehlertext.
  welt({})
  globalThis.game.packs = [{ collection: "welt.paket", getDocuments: async () => { throw new Error(`kaputt ${TOR(KLANG)}`) } }]
  const { wert: b, zeilen } = await mitschnitt(() => fremdflaggenFalten({ trocken: true }))
  globalThis.game.packs = []
  t.gleich("Kompendium nicht lesbar: als Fehler gezaehlt", b.fehler, 1)
  t.gleich("Kompendium nicht lesbar: die Warnung nennt das Kompendium", zeilen.some((z) => z.includes("welt.paket")), true)
  t.gleich("Kompendium nicht lesbar: kein Fehlertext in der Konsole", zeilen.some((z) => z.includes("kaputt ") || z.includes(SCHLUESSEL)), false)
}
{
  // W6: eine eingebettete Kachel ohne Kennung laesst sich nicht gezielt
  // schreiben. Sie zaehlt als Fehler und wird mit dem Dokument gemeldet.
  const geschrieben = welt({ scenes: [["Scene", { _id: "szene0000000002", tiles: [{ flags: { [MAT]: { klang: TOR(KLANG) } } }] }]] })
  const { wert: b, zeilen } = await mitschnitt(() => fremdflaggenFalten())
  t.gleich("W6: Kachel ohne Kennung wird nicht geschrieben", geschrieben.length, 0)
  t.gleich("W6: Kachel ohne Kennung zaehlt als Fehler", b.fehler > 0, true)
  t.gleich("W3: die Kachel ohne Kennung wird mit dem Dokument gemeldet",
    zeilen.some((z) => z.includes("szene0000000002") && z.includes("Tile")), true)
}

t.abschnitt("stre-T-801: der Vorabtest beim Start ist billig")
/*
 * WARUM. Der Weltstart wartet auf diesen Lauf. Bis stre-T-801 klonte der
 * Vorabtest jedes Dokument und jedes Kind (`toObject`) und baute fuer jede
 * Zeichenkette unter den Lesern ein `URL`; gemessen 3,2 s in einer Welt mit
 * 4490 Dokumenten ohne jeden Fund. Jetzt liest er die rohe Quelle `_source`
 * samt eingebetteten Listen, und eine Zeichenkette ohne `:` kann keine Adresse
 * sein. Der Schutz bleibt: jeder Fund, auch in einer Liste, startet den vollen
 * Lauf wie bisher.
 */
/** Wie `welt`, dazu `_source` an jedem Dokument und Kind wie in Foundry; zaehlt die Klone. */
function weltRoh(inhalt) {
  const liste = welt(inhalt)
  const zugriffe = { klone: 0 }
  const roh = (d, q) => {
    const urObjekt = d.toObject
    const urKinder = d.getEmbeddedCollection
    d._source = q
    d.toObject = () => { zugriffe.klone++; return urObjekt() }
    d.getEmbeddedCollection = (k) => urKinder(k).map((kind, i) => roh(kind, (q[UNTER[d.documentName]?.[k]] ?? [])[i]))
    return d
  }
  for (const n of SAMMLUNGEN) (inhalt[n] ?? []).forEach(([, q], i) => roh(globalThis.game[n][i], q))
  return { liste, zugriffe }
}
/** Ein Objekt `tiefe` Ebenen unter `system`, das `flags` traegt. */
const tiefesFlag = (tiefe, flags) => {
  let halter = { flags }
  for (let i = 1; i < tiefe; i++) halter = { a: halter }
  return halter
}
/** Wie oft waehrend `fn` ein `URL` gebaut wird. */
async function urlBauten(fn) {
  const Ur = globalThis.URL
  let n = 0
  globalThis.URL = class extends Ur { constructor(...a) { n++; super(...a) } }
  try { await fn() } finally { globalThis.URL = Ur }
  return n
}
const ruhigeSzene = (klang) => ({
  _id: "szene0000000801",
  flags: { [MAT]: { notiz: "sounds/szene.ogg" } },
  tiles: ["kachel000000801", "kachel000000802"].map((_id) => ({ _id, flags: { [MAT]: { actions: [{ data: { audiofile: klang } }] } } })),
  walls: [{ _id: "wand00000000801", flags: { [MAT]: { trigger: "sounds/tuer.ogg" } } }],
})
{
  // Kosten: eine Welt ohne Fund und ohne `:` unter den Lesern. Der besetzte
  // Riegel zeigt einen falschen Fund: der volle Lauf saehe ihn und sagte ab.
  einstellungen[SETTING.nachzugRiegel] = `andere|${Date.now()}|zufall`
  const { liste, zugriffe } = weltRoh({ scenes: [["Scene", ruhigeSzene("sounds/eigen.ogg")]] })
  let b = null
  const bauten = await urlBauten(async () => { b = (await mitschnitt(() => fremdflaggenFalten())).wert })
  einstellungen[SETTING.nachzugRiegel] = ""
  t.gleich("T-801 ohne Fund: kein Klon an Dokument und Kind", zugriffe.klone, 0)
  t.gleich("T-801 ohne Doppelpunkt: kein URL gebaut", bauten, 0)
  t.gleich("T-801 ohne Fund: nichts geschrieben, gelaufen", `${liste.length} ${b?.grund}`, "0 gelaufen")
  einstellungen[SETTING.fremdflaggenZurueck] = false
}
{
  // Zwei Werte: die Toradresse NUR in einer Kachel, also in einer Liste der
  // rohen Quelle. Mit Schluessel: Fund, Riegel, gefaltet. Schluesselfrei:
  // nichts, und ein besetzter Riegel zeigt, dass er nicht genommen wird.
  // Den Riegel beim Schreiben bewacht W5 am selben vollen Lauf.
  const szene = ruhigeSzene(TOR(KLANG))
  const vorher = JSON.stringify(szene)
  const { liste } = weltRoh({ scenes: [["Scene", szene]] })
  const { wert: b } = await mitschnitt(() => fremdflaggenFalten())
  const teile = liste.find(([art, , k]) => art === "Scene" && k === "Tile")?.[3] ?? []
  t.gleich("T-801 Kachel mit Schluessel: beide Kacheln werden beneos://",
    teile.map((x) => x[`flags.${MAT}`]?.actions?.[0]?.data?.audiofile).join(" "), `${FREI(KLANG)} ${FREI(KLANG)}`)
  t.gleich("T-801 Kachel mit Schluessel: zwei Adressen", b.adressen, 2)
  // Geschrieben wird nur ueber update; der Vorabtest selbst aendert die rohe
  // Quelle (in Foundry die echten Daten) nicht.
  t.gleich("T-801 der Vorabtest laesst die rohe Quelle unveraendert", JSON.stringify(szene), vorher)

  einstellungen[SETTING.nachzugRiegel] = `andere|${Date.now()}|zufall`
  const { liste: frei } = weltRoh({ scenes: [["Scene", ruhigeSzene(FREI(KLANG))]] })
  const { wert: c } = await mitschnitt(() => fremdflaggenFalten())
  einstellungen[SETTING.nachzugRiegel] = ""
  t.gleich("T-801 Kachel schluesselfrei: nichts geschrieben, Riegel nicht gebraucht", `${frei.length} ${c.grund}`, "0 gelaufen")
  einstellungen[SETTING.fremdflaggenZurueck] = false
}
{
  // Die Vorbedingung ist der Doppelpunkt, nicht `://`: `new URL` liest auch
  // `https:host/...`, und `schluesselfreiAdresse` faltet diese Form.
  const ohneStriche = TOR(KLANG).replace("https://", "https:")
  const { liste } = weltRoh({ scenes: [["Scene", ruhigeSzene(ohneStriche)]] })
  await mitschnitt(() => fremdflaggenFalten())
  t.gleich("T-801 Toradresse ohne Schraegstriche wird gefunden und schluesselfrei",
    JSON.stringify(liste).includes(SCHLUESSEL) || !JSON.stringify(liste).includes("beneos://"), false)
  einstellungen[SETTING.fremdflaggenZurueck] = false
}
{
  // Kalt-Review T-801, Befund 5: der Doppelpunkt ist die engste sichere
  // Vorbedingung. `new URL` liest das Schema ohne Ruecksicht auf Gross- und
  // Kleinschreibung, ein Test auf "http" liesse diese Form stehen.
  const gross = TOR(KLANG).replace("https://", "HTTPS://")
  const { liste } = weltRoh({ scenes: [["Scene", ruhigeSzene(gross)]] })
  await mitschnitt(() => fremdflaggenFalten())
  t.gleich("T-801 Toradresse mit grossem Schema wird gefunden und schluesselfrei",
    JSON.stringify(liste).includes(SCHLUESSEL) || !JSON.stringify(liste).includes("beneos://"), false)
  einstellungen[SETTING.fremdflaggenZurueck] = false
}
{
  // Kalt-Review T-801, Befund 1: die Tiefe zaehlt je Dokument neu, wie im
  // vollen Lauf. Ein Flag 39 Ebenen tief im Gegenstand unter dem Akteur faltet
  // der volle Lauf, also muss der Vorabtest es finden.
  const gegenstand = { _id: "gegenstand00802", flags: {}, system: tiefesFlag(38, { [MAT]: { klang: TOR(KLANG) } }) }
  const { liste } = weltRoh({ actors: [["Actor", { _id: "akteur000000802", flags: {}, items: [gegenstand] }]] })
  const { wert: b } = await mitschnitt(() => fremdflaggenFalten())
  t.gleich("T-801 Flag tief im Gegenstand (Tiefe 39) wird gefunden und schluesselfrei",
    `${b.adressen} ${JSON.stringify(liste).includes(FREI(KLANG))} ${JSON.stringify(liste).includes(SCHLUESSEL)}`, "1 true false")
  einstellungen[SETTING.fremdflaggenZurueck] = false
}
{
  // Kalt-Review T-801, Befund 2: eine Adresse in einer Liste ohne Punktpfad
  // faltet der volle Lauf nicht, sie zaehlt dort als Rest. Der Vorabtest zaehlt
  // sie ebenso und nimmt den Riegel nicht: der besetzte Riegel zeigt es.
  einstellungen[SETTING.nachzugRiegel] = `andere|${Date.now()}|zufall`
  const makro = { _id: "makro0000000801", flags: {}, system: { liste: [{ flags: { [MAT]: { klang: TOR(KLANG) } } }] } }
  const { liste } = weltRoh({ macros: [["Macro", makro]] })
  const { wert: b } = await mitschnitt(() => fremdflaggenFalten())
  einstellungen[SETTING.nachzugRiegel] = ""
  t.gleich("T-801 Adresse in einer Liste ohne Punktpfad: Rest, kein Riegel, nichts geschrieben",
    `${b.grund} ${b.adressen} ${b.rest} ${liste.length}`, "gelaufen 0 1 0")
  einstellungen[SETTING.fremdflaggenZurueck] = false
}
{
  // Ein Kind zaehlt genau einmal: als eigenes Dokument, nicht noch einmal in
  // der Liste des Eltern. Ein anderer Namensraum mit Toradresse ist Rest.
  const akteur = { _id: "akteur000000803", flags: {}, items: [{ _id: "gegenstand00803", flags: { [ANDERES]: { klang: TOR(KLANG) } }, effects: [] }] }
  weltRoh({ actors: [["Actor", akteur]] })
  const { wert: b } = await mitschnitt(() => fremdflaggenFalten())
  t.gleich("T-801 ein Kind zaehlt genau einmal als Rest", `${b.grund} ${b.adressen} ${b.rest}`, "gelaufen 0 1")
  einstellungen[SETTING.fremdflaggenZurueck] = false
}
{
  // Kalt-Review T-801, Befund 6: `for in` liefert auch aufzaehlbare Schluessel
  // vom Object.prototype, wenn ein drittes Modul dort welche setzt. Sie
  // duerfen weder Fund noch Rest werden. Der besetzte Riegel zeigt einen
  // falschen Fund.
  einstellungen[SETTING.nachzugRiegel] = `andere|${Date.now()}|zufall`
  // `grid` traegt kein eigenes `flags`, dort wirkt das geerbte. Der geerbte
  // Wert hat keinen Prototyp, sonst erbte er selbst wieder `flags`.
  weltRoh({ scenes: [["Scene", { ...ruhigeSzene("sounds/eigen.ogg"), grid: { size: 100 } }]] })
  let b = null
  const ohneProto = (o) => Object.assign(Object.create(null), o)
  Object.defineProperty(Object.prototype, "flags", { value: ohneProto({ [MAT]: ohneProto({ klang: TOR(KLANG) }) }), enumerable: true, configurable: true, writable: true })
  try {
    b = (await mitschnitt(() => fremdflaggenFalten())).wert
  } finally {
    delete Object.prototype.flags
    einstellungen[SETTING.nachzugRiegel] = ""
  }
  t.gleich("T-801 geerbte Schluessel am Object.prototype zaehlen nicht", `${b?.grund} ${b?.adressen} ${b?.rest}`, "gelaufen 0 0")
  einstellungen[SETTING.fremdflaggenZurueck] = false
}
{
  // Tiefe und fremder Schluessel: ein frueherer Schluessel im Effekt unter dem
  // Gegenstand unter dem Akteur, nur in der rohen Quelle sichtbar als Liste.
  const frueher = TOR(KLANG).replace(SCHLUESSEL, "pk_frueherer_schluessel_801")
  const akteur = { _id: "akteur000000801", flags: {}, items: [{ _id: "gegenstand00801", flags: {}, effects: [{ _id: "effekt000000801", flags: { [MAT]: { klang: frueher } } }] }] }
  const { liste } = weltRoh({ actors: [["Actor", akteur]] })
  const { wert: b } = await mitschnitt(() => fremdflaggenFalten())
  const effekt = liste.find(([art, , k]) => art === "Item" && k === "ActiveEffect")?.[3]?.[0] ?? {}
  t.gleich("T-801 frueherer Schluessel im Effekt (Tiefe 3) wird beneos://", effekt[`flags.${MAT}`]?.klang, FREI(KLANG))
  t.gleich("T-801 Tiefe 3: eine Adresse", b.adressen, 1)
  einstellungen[SETTING.fremdflaggenZurueck] = false
}
{
  // Kein Legacy-Bruch: der Download-Betrieb faltet wie der Streambetrieb, der
  // Lauf haengt nur an Spielleitung und Schluessel.
  einstellungen[SETTING.mode] = false
  const geschrieben = altWelt()
  const { wert: b } = await mitschnitt(() => fremdflaggenFalten())
  einstellungen[SETTING.mode] = true
  t.gleich("T-801 Download-Betrieb: gefaltet wie im Streambetrieb",
    `${b.grund} ${b.adressen} ${kachelTeil(geschrieben)[`flags.${MAT}`]?.actions?.[0]?.data?.audiofile}`, `gelaufen 1 ${FREI(KLANG)}`)
  einstellungen[SETTING.fremdflaggenZurueck] = false
}

t.abschnitt("W5: der Adressnachzug wartet auf den Ruecklauf")
t.gleich("W5: das Abwarten ist exportiert", typeof nachzugRiegelNehmenNachRuecklauf, "function")
if (typeof nachzugRiegelNehmenNachRuecklauf === "function") {
  einstellungen[SETTING.nachzugRiegel] = `andere|${Date.now()}|zufall|fremdflaggen`
  setTimeout(() => { einstellungen[SETTING.nachzugRiegel] = "" }, 30)
  const { wert: marke } = await mitschnitt(() => nachzugRiegelNehmenNachRuecklauf({ schritt: 10, frist: 5000 }))
  t.gleich("W5: haelt der Ruecklauf den Riegel, bekommt der Nachzug ihn danach", !!marke && marke !== "ohne-riegel", true)
  await nachzugRiegelLoesen(marke)

  einstellungen[SETTING.nachzugRiegel] = `andere|${Date.now()}|zufall`
  const { wert: zweite, zeilen: zweiteZeilen } = await mitschnitt(() => nachzugRiegelNehmenNachRuecklauf({ schritt: 10, frist: 5000 }))
  t.gleich("W5: haelt ein anderer Nachzug den Riegel, bleibt es beim Absagen", zweite, "")
  t.gleich("W5: haelt ein anderer Nachzug den Riegel, wird nur einmal gefragt",
    zweiteZeilen.filter((z) => z.includes("laeuft schon")).length, 1)

  einstellungen[SETTING.nachzugRiegel] = `andere|${Date.now()}|zufall|fremdflaggen`
  const anfang = Date.now()
  const { wert: dritte, zeilen: dritteZeilen } = await mitschnitt(() => nachzugRiegelNehmenNachRuecklauf({ schritt: 10, frist: 40 }))
  t.gleich("W5: endet der Ruecklauf nicht in der Frist, sagt der Nachzug ab", dritte, "")
  t.gleich("W5: die Frist begrenzt das Warten", Date.now() - anfang < 1000, true)
  t.gleich("W5: das Ende der Frist wird gemeldet", dritteZeilen.some((z) => z.includes("gab den Riegel nicht frei")), true)
  // stre-T-867: GENAU EINE ZEILE, UND SIE TRIFFT ZU. Bis dahin folgte der
  // Warnung ein zweiter Versuch, der den Riegel weiter besetzt fand und
  // "laeuft schon in einer anderen Sitzung" meldete, obwohl der Ruecklauf ihn
  // hielt und kein Adressnachzug; dieselbe Zeile stand schon vor dem Warten.
  t.gleich("T-867: nach abgelaufener Frist steht genau eine Zeile, die Warnung zum Ruecklauf",
    dritteZeilen.filter((z) => z.includes("Beneos Stream")).map((z) => z.includes("gab den Riegel nicht frei")).join(","), "true")
  einstellungen[SETTING.nachzugRiegel] = ""

  /*
   * stre-T-859: EINE VERWAISTE MARKE DES RUECKLAUFS. Ein Neuladen mitten im
   * Ruecklauf laesst sie liegen; sie laeuft 100 ms nach Beginn des Wartens ab.
   * Gewartet wird nach ihrem Alter, nicht die volle Frist ab dem eigenen
   * Beginn, und danach kommt genau ein Versuch, der sie uebernimmt. Bis
   * stre-T-859 wartete der Nachzug hier die 5000 ms ab und sagte dann ab.
   */
  einstellungen[SETTING.nachzugRiegel] = `andere|${Date.now() - RIEGEL_FRIST_FUER_PRUEFSATZ + 100}|zufall|fremdflaggen`
  const verwaistBeginn = Date.now()
  // Die Uebernahme selbst wartet 1500 ms auf die Verteilung (RIEGEL_WARTE_MS).
  const { wert: vierte, zeilen: vierteZeilen } = await mitschnitt(() => nachzugRiegelNehmenNachRuecklauf({ schritt: 10, frist: 5000 }))
  t.gleich("T-859: eine verwaiste Ruecklaufmarke wird nach ihrem Ablauf uebernommen", !!vierte && vierte !== "ohne-riegel", true)
  t.gleich("T-859: gewartet wird nach dem Alter der Marke, nicht die eigene Frist", Date.now() - verwaistBeginn < 4000, true)
  t.gleich("T-859: die Uebernahme wird gemeldet", vierteZeilen.some((z) => z.includes("Alte Riegelmarke")), true)
  await nachzugRiegelLoesen(vierte)
  // Gegenwert: ein fremder Adressnachzug mit ebenso alter Marke wird nicht abgewartet.
  einstellungen[SETTING.nachzugRiegel] = `andere|${Date.now() - RIEGEL_FRIST_FUER_PRUEFSATZ + 100}|zufall`
  const { wert: fuenfte } = await mitschnitt(() => nachzugRiegelNehmenNachRuecklauf({ schritt: 10, frist: 5000 }))
  t.gleich("T-859 Gegenwert: haelt ein fremder Nachzug den Riegel, sagt der Nachzug weiter ab", fuenfte, "")
  einstellungen[SETTING.nachzugRiegel] = ""
  /*
   * Gegenwert waehrend des Wartens (Kalt-Review W2): der Ruecklauf endet, und
   * ein fremder Nachzug nimmt den Riegel mit einer Marke, die bald ablaeuft.
   * Gewartet wird nur auf den Ruecklauf; der Nachzug sagt ab, statt auch den
   * fremden Nachzug abzuwarten und dessen Marke zu uebernehmen.
   */
  einstellungen[SETTING.nachzugRiegel] = `andere|${Date.now()}|zufall|fremdflaggen`
  setTimeout(() => { einstellungen[SETTING.nachzugRiegel] = `dritte|${Date.now() - RIEGEL_FRIST_FUER_PRUEFSATZ + 100}|zufall` }, 30)
  const { wert: sechste } = await mitschnitt(() => nachzugRiegelNehmenNachRuecklauf({ schritt: 10, frist: 5000 }))
  t.gleich("T-859 Gegenwert: uebernimmt ein fremder Nachzug waehrend des Wartens, sagt der Nachzug ab", sechste, "")
  einstellungen[SETTING.nachzugRiegel] = ""
}
/*
 * W7, DER NACHZUG NACH EINEM SCHLUESSELWECHSEL wartet auf den Ruecklauf, am
 * Verhalten statt am Quelltext (stre-T-208). `ensureStreamKey` bekommt vom
 * Server einen neuen Schluessel und startet den Nachzug ungewartet. Der Riegel
 * steht beim Ruecklauf und wird nach 50 ms frei. Mit dem Abwarten nimmt der
 * Nachzug ihn nach dem ersten Takt von zwei Sekunden, ohne das Abwarten sagt er
 * sofort ab und setzt nie eine eigene Marke.
 *
 * DIE PROBE WARTET DEN NACHZUG BIS ZUM ENDE AB (RG-122). Er laeuft ungewartet
 * weiter und laedt nach dem Riegel erst beneos-asset-path-repair.js. Endete die
 * Probe nach den festen 2400 ms, hing es an der Last, ob dieser Import noch vor
 * dem Ende lag, und die gemessene Lesemenge schwankte zwischen 14 und 18
 * Pfaden. Das Zeitrennen bestand schon auf b4f4ffb5. Fertig ist der Nachzug,
 * wenn er seine eigene Marke wieder loest; darauf wird mit einer Frist gewartet.
 */
{
  const { ensureStreamKey } = await import("./stream-settings.mjs")
  const marken = []
  let geloest = false
  const urSet = game.settings.set
  game.settings.set = async function (modul, name, wert) {
    if (name === SETTING.nachzugRiegel && wert && !String(wert).startsWith("andere|")) marken.push(String(wert))
    if (name === SETTING.nachzugRiegel && wert === "" && marken.length) geloest = true
    return urSet.call(this, modul, name, wert)
  }
  einstellungen["beneos-cloud-foundry-id"] = "pruef-sitzung"
  const urFetch = globalThis.fetch
  globalThis.fetch = async () => new Response(JSON.stringify({ status: "ok", stream_key: "pk_pruefsatz_neu" }),
    { status: 200, headers: { "content-type": "application/json" } })
  const schluesselLesen = Object.getOwnPropertyDescriptor(einstellungen, SETTING.key)
  einstellungen[SETTING.nachzugRiegel] = `andere|${Date.now()}|zufall|fremdflaggen`
  setTimeout(() => { einstellungen[SETTING.nachzugRiegel] = "" }, 50)
  await mitschnitt(async () => {
    Object.defineProperty(einstellungen, SETTING.key, { value: SCHLUESSEL, writable: true, configurable: true, enumerable: true })
    await ensureStreamKey()
    await new Promise((weiter) => setTimeout(weiter, 2400))
    const bis = Date.now() + 8000
    while (!geloest && Date.now() < bis) await new Promise((weiter) => setTimeout(weiter, 20))
  })
  t.gleich("W7: der Schluesselwechsel startet den Nachzug", einstellungen[SETTING.key], "pk_pruefsatz_neu")
  t.gleich("W7: der Nachzug wartet den Ruecklauf ab und nimmt danach den Riegel", marken.length, 1)
  t.gleich("W7: der Nachzug laeuft zu Ende und loest seine Marke", geloest, true)
  Object.defineProperty(einstellungen, SETTING.key, schluesselLesen)
  globalThis.fetch = urFetch
  game.settings.set = urSet
}

// Die feste Folge der Schluessellaeufe faehrt seit stre-T-208
// stream-einbau.test.mjs am echten Weltstart; der Einstieg laedt dort in der
// Attrappe (die fruehere Annahme, er lade ohne ganzes Foundry nicht, galt nicht).

t.ende()
