/**
 * stream-felderheilen.test.mjs
 *
 * Pruefsatz zu stre-T-825: GESPEICHERTE ADRESSFELDER STEHEN NACH DEM
 * STARTLAUF SCHLUESSELFREI AUF DER PLATTE.
 *
 *   node scripts/stream/stream-felderheilen.test.mjs
 *
 * Rueckgabewert 0 heisst alle Faelle gruen, 1 heisst mindestens einer rot.
 * Jede Probe ist im Sabotagelaeufer bewacht (`tools/stream-sabotagen.mjs`,
 * Satz `felderheilen`).
 *
 * WARUM. Die Messung T-812 fand 1.783 gespeicherte Toradressen mit Schluessel
 * auf der heutigen Basis, die feldgenaue Zaehlung T-825 davon 251 in einfachen
 * Adressfeldern (Akteursbild, Prototyp-Token, Szenenhintergrund, Kacheln,
 * Umgebungsklaenge, Playlist-Klaenge). Das Schreibnetz faltet sie erst beim
 * naechsten Speichern, und keiner der Startlaeufe fasste diese Felder an.
 *
 * Zwei-Werte-Probe: eine Adresse mit Schluessel wird gefaltet; eine
 * schluesselfreie Adresse, ein fremder Host und ein lokaler Pfad bleiben
 * bytegleich und werden nicht geschrieben.
 */
import { installiereFoundry, pruefstand } from "../../tools/lib/foundry-attrappe.mjs"

const { SETTING, assetUrl, platzhalterAdresse, MODULE_ID } = await import("./stream-settings.mjs")

const GATE = "https://gate.beneos.stream"
const SCHLUESSEL = "pk_pruefsatz_felderheilen"
let schluesselAn = true

const einstellungen = {
  get [SETTING.key]() { return schluesselAn ? SCHLUESSEL : "" },
  [SETTING.base]: GATE,
  [SETTING.mode]: true,
  [SETTING.nachzugRiegel]: "",
}
// Den Merker nur eintragen, wenn das Modul ihn kennt; fehlt er, wirft die
// Attrappe wie Foundry.
if (SETTING.felderGeheilt) einstellungen[SETTING.felderGeheilt] = ""
installiereFoundry({ einstellungen })
let fassung = "9.1.0"
globalThis.game.modules.set(MODULE_ID, { get version() { return fassung } })

let felderHeilen = null
try {
  ({ felderHeilen } = await import("./stream-felderheilen.mjs"))
} catch (_e) {
  felderHeilen = null
}

const t = pruefstand("stre-T-825: gespeicherte Adressfelder schluesselfrei")

const REL = "beneos_bm_pruefsatz"
const VAR = "4k"
const BILD = "beneos_assets/cloud/maps/pruef/pruef-karte.webp"
const KLANG = "beneos_assets/cloud/maps/pruef/pruef-klang.ogg"
const MIT = (p) => assetUrl(REL, VAR, p)
const FREI = (p) => platzhalterAdresse(REL, VAR, p)
const FREMD_HOST = "https://fremd.example/a/pk_fremder_schluessel_xyz/beneos_bm_x/4k/y.webp"
const LOKAL = "modules/lokal/bild.webp"
const json = (x) => JSON.stringify(x)
const hatSchluessel = (x) => json(x).includes(SCHLUESSEL)

t.abschnitt("Gegenproben der Vorbedingung")
t.gleich("die Toradresse traegt den Schluessel", MIT(BILD).includes(SCHLUESSEL), true)
t.gleich("die Toradresse steht auf der heutigen Basis", MIT(BILD).startsWith(`${GATE}/`), true)
t.gleich("die schluesselfreie Form beginnt mit beneos://", FREI(BILD).startsWith("beneos://"), true)
t.gleich("der Merker ist registriert", typeof SETTING.felderGeheilt, "string")
t.gleich("felderHeilen ist exportiert", typeof felderHeilen, "function")

/** Konsolenzeilen eines Laufs mitschneiden. */
async function mitschnitt(fn) {
  const zeilen = []
  const alt = { log: console.log, warn: console.warn }
  console.log = (...a) => zeilen.push(a.join(" "))
  console.warn = (...a) => zeilen.push(a.join(" "))
  try { return { wert: await fn(), zeilen } } finally { console.log = alt.log; console.warn = alt.warn }
}

/** Setzt einen Punktpfad, wie Foundry ein flaches Update annimmt. */
function setze(ziel, pfad, wert) {
  const teile = pfad.split(".")
  let o = ziel
  for (const k of teile.slice(0, -1)) o = o[k] ??= {}
  o[teile.at(-1)] = wert
}
/** Verschmilzt eine verschachtelte Teilaenderung in die Quelle. */
function verschmelze(ziel, teil) {
  for (const [k, v] of Object.entries(teil)) {
    if (k === "_id") continue
    if (k.includes(".")) { setze(ziel, k, v); continue }
    if (v && typeof v === "object" && !Array.isArray(v) && ziel[k] && typeof ziel[k] === "object") verschmelze(ziel[k], v)
    else ziel[k] = v
  }
}

/**
 * Ein Dokument der Attrappe: `_source`, `update` und
 * `updateEmbeddedDocuments`, die in die Quelle schreiben wie Foundry, und ein
 * Protokoll jeder Schreibung.
 */
function dokument(art, quelle, protokoll, { wirft = false } = {}) {
  return {
    documentName: art, id: quelle._id, _source: quelle,
    async update(a) {
      if (wirft) throw new Error(`abgelehnt ${MIT(BILD)}`)
      protokoll.push([quelle._id, art, a])
      verschmelze(quelle, a)
    },
    async updateEmbeddedDocuments(klasse, teile) {
      if (wirft) throw new Error(`abgelehnt ${MIT(BILD)}`)
      protokoll.push([quelle._id, klasse, teile])
      const feld = { Tile: "tiles", Token: "tokens", AmbientSound: "sounds", PlaylistSound: "sounds", Note: "notes", Level: "levels" }[klasse]
      for (const teil of teile) {
        const el = (quelle[feld] ?? []).find((e) => e._id === teil._id)
        if (el) verschmelze(el, teil)
      }
    },
  }
}

/** Eine Welt mit je einem Fall; die Quellen liegen in `quellen` zum Vergleich. */
function welt({ wirftBei = "" } = {}) {
  const protokoll = []
  const quellen = {
    a1: { _id: "a1", img: MIT(BILD), prototypeToken: { texture: { src: MIT(BILD) } } },
    a2: { _id: "a2", img: FREI(BILD), prototypeToken: { texture: { src: FREI(BILD) } } },
    a3: { _id: "a3", img: FREMD_HOST },
    a4: { _id: "a4", img: LOKAL },
    s1: {
      _id: "s1", background: { src: MIT(BILD) },
      tiles: [
        { _id: "k1", texture: { src: MIT(BILD) } },
        { _id: "k2", texture: { src: FREI(BILD) } },
        { _id: "k3", texture: { src: FREMD_HOST } },
      ],
      tokens: [{ _id: "t1", texture: { src: MIT(BILD) } }],
      sounds: [{ _id: "u1", path: MIT(KLANG) }, { _id: "u2", path: LOKAL }],
      // Ein eigenes Flag kommt als ganzer Wert zurueck; gezaehlt wird nur die
      // geaenderte Stelle, nicht der lokale Pfad daneben (Kalt-Review W4).
      flags: { [MODULE_ID]: { creatureInstaller: { bild: MIT(BILD), lokal: LOKAL } } },
    },
    p1: { _id: "p1", sounds: [{ _id: "ps1", path: MIT(KLANG) }, { _id: "ps2", path: FREI(KLANG) }] },
    n1: { _id: "n1", avatar: MIT(BILD) },
  }
  const mach = (art, id) => dokument(art, quellen[id], protokoll, { wirft: id === wirftBei })
  globalThis.game.actors = [mach("Actor", "a1"), mach("Actor", "a2"), mach("Actor", "a3"), mach("Actor", "a4")]
  globalThis.game.scenes = [mach("Scene", "s1")]
  globalThis.game.playlists = [mach("Playlist", "p1")]
  globalThis.game.users = [mach("User", "n1")]
  globalThis.game.items = []
  return { protokoll, quellen }
}

function zuruecksetzen() {
  einstellungen[SETTING.felderGeheilt] = ""
  einstellungen[SETTING.nachzugRiegel] = ""
  schluesselAn = true
  globalThis.game.user.isGM = true
  fassung = "9.1.0"
}

if (typeof felderHeilen === "function") {
  t.abschnitt("Zwei-Werte-Probe: gefaltet wird nur die Adresse mit Schluessel")
  {
    zuruecksetzen()
    const { protokoll, quellen } = welt()
    const unberuehrt = json([quellen.a2, quellen.a3, quellen.a4])
    const { wert: b, zeilen } = await mitschnitt(() => felderHeilen())
    t.gleich("Akteursbild wird schluesselfrei", quellen.a1.img, FREI(BILD))
    t.gleich("Prototyp-Token wird schluesselfrei", quellen.a1.prototypeToken.texture.src, FREI(BILD))
    t.gleich("Szenenhintergrund wird schluesselfrei", quellen.s1.background.src, FREI(BILD))
    t.gleich("Kachel mit Schluessel wird schluesselfrei", quellen.s1.tiles[0].texture.src, FREI(BILD))
    t.gleich("Token der Szene wird schluesselfrei", quellen.s1.tokens[0].texture.src, FREI(BILD))
    t.gleich("Umgebungsklang wird schluesselfrei", quellen.s1.sounds[0].path, FREI(KLANG))
    t.gleich("Playlist-Klang wird schluesselfrei", quellen.p1.sounds[0].path, FREI(KLANG))
    t.gleich("schluesselfreier, fremder und lokaler Akteur bleiben bytegleich",
      json([quellen.a2, quellen.a3, quellen.a4]), unberuehrt)
    t.gleich("schluesselfreie und fremde Kachel bleiben bytegleich",
      json(quellen.s1.tiles.slice(1)), json([{ _id: "k2", texture: { src: FREI(BILD) } }, { _id: "k3", texture: { src: FREMD_HOST } }]))
    t.gleich("lokaler Klang und freier Playlist-Klang bleiben",
      `${quellen.s1.sounds[1]?.path}|${quellen.p1.sounds[1]?.path}`, `${LOKAL}|${FREI(KLANG)}`)
    t.gleich("die drei unveraenderten Akteure werden nicht geschrieben",
      protokoll.filter(([id]) => ["a2", "a3", "a4"].includes(id)).length, 0)
    t.gleich("die Kacheln gehen als eingebettete Teilaenderung, nur k1",
      json(protokoll.filter(([, k]) => k === "Tile").map(([, , teile]) => teile.map((x) => x._id))), json([["k1"]]))
    t.gleich("Umgebungs- und Playlist-Klang gehen als eingebettete Teilaenderung",
      json(protokoll.filter(([, k]) => k === "AmbientSound" || k === "PlaylistSound").map(([id, k, teile]) => `${id}:${k}:${teile.map((x) => x._id)}`)),
      json(["s1:AmbientSound:u1", "p1:PlaylistSound:ps1"]))
    t.gleich("das Szenen-Update traegt keine eingebettete Liste",
      protokoll.filter(([id, k]) => id === "s1" && k === "Scene").every(([, , a]) => !("tiles" in a) && !("tokens" in a) && !("sounds" in a)), true)
    t.gleich("nichts Geschriebenes traegt den Schluessel", hatSchluessel(protokoll), false)
    t.gleich("keine Quelle traegt danach den Schluessel", hatSchluessel(quellen), false)
    t.gleich("der Bericht zaehlt vier Dokumente (a1, s1, p1, n1)", b.dokumente, 4)
    // a1 zwei (Bild, Prototyp), s1 fuenf (Hintergrund, Flag, k1, t1, u1), p1 eine, n1 eine.
    t.gleich("der Bericht zaehlt genau die geaenderten Stellen", b.stellen, 9)
    t.gleich("der Nutzer-Avatar wird schluesselfrei", quellen.n1.avatar, FREI(BILD))
    t.gleich("der Merker traegt die Fassung", einstellungen[SETTING.felderGeheilt], "9.1.0")
    t.gleich("die Zaehlzeile steht da", zeilen.some((z) => z.includes("Adressfelder")), true)
    t.gleich("keine Zeile nennt Schluessel oder Adresse",
      zeilen.some((z) => z.includes(SCHLUESSEL) || z.includes("beneos://") || z.includes(GATE)), false)
    t.gleich("der Riegel ist danach wieder frei", einstellungen[SETTING.nachzugRiegel], "")
  }

  t.abschnitt("Idempotenz und Merker")
  {
    zuruecksetzen()
    const w = welt()
    await mitschnitt(() => felderHeilen())
    einstellungen[SETTING.felderGeheilt] = ""
    w.protokoll.length = 0
    const { wert: b } = await mitschnitt(() => felderHeilen())
    t.gleich("ein zweiter Lauf auf geheilter Welt schreibt nichts", w.protokoll.length, 0)
    t.gleich("ein zweiter Lauf ohne Fund setzt den Merker", einstellungen[SETTING.felderGeheilt], "9.1.0")
    t.gleich("ein zweiter Lauf ohne Fund nimmt keinen Riegel", b.riegel, false)
  }
  {
    zuruecksetzen()
    einstellungen[SETTING.felderGeheilt] = "9.1.0"
    const { protokoll } = welt()
    const { wert: b } = await mitschnitt(() => felderHeilen())
    t.gleich("Merker auf dieser Fassung: nichts geschrieben, Grund erledigt", `${protokoll.length}|${b.grund}`, "0|erledigt")
  }
  {
    zuruecksetzen()
    einstellungen[SETTING.felderGeheilt] = "9.0.0"
    const { protokoll } = welt()
    await mitschnitt(() => felderHeilen())
    t.gleich("Merker einer anderen Fassung: der Lauf laeuft wieder", protokoll.length > 0, true)
    t.gleich("danach traegt der Merker die neue Fassung", einstellungen[SETTING.felderGeheilt], "9.1.0")
  }

  t.abschnitt("Wer laeuft, wer nicht")
  {
    zuruecksetzen()
    globalThis.game.user.isGM = false
    const { protokoll } = welt()
    const { wert: b } = await mitschnitt(() => felderHeilen())
    t.gleich("ohne Spielleitung: nichts geschrieben, kein Merker", `${protokoll.length}|${einstellungen[SETTING.felderGeheilt]}|${b.grund}`, "0||kein gm")
  }
  {
    zuruecksetzen()
    schluesselAn = false
    const { protokoll } = welt()
    const { wert: b } = await mitschnitt(() => felderHeilen())
    t.gleich("ohne Schluessel: nichts geschrieben, kein Merker", `${protokoll.length}|${einstellungen[SETTING.felderGeheilt]}|${b.grund}`, "0||ohne schluessel")
  }
  {
    zuruecksetzen()
    const { protokoll } = welt()
    const { wert: b } = await mitschnitt(() => felderHeilen({ trocken: true }))
    t.gleich("trocken: nichts geschrieben, kein Merker", `${protokoll.length}|${einstellungen[SETTING.felderGeheilt]}`, "0|")
    t.gleich("trocken: die Dokumente werden gezaehlt", b.dokumente, 4)
    t.gleich("trocken: die Stellen werden gezaehlt", b.stellen, 9)
  }
  {
    zuruecksetzen()
    const fremd = `fremd|${Date.now()}|x`
    einstellungen[SETTING.nachzugRiegel] = fremd
    const { protokoll } = welt()
    const { wert: b } = await mitschnitt(() => felderHeilen())
    t.gleich("Riegel besetzt: nichts geschrieben, Grund riegel", `${protokoll.length}|${b.grund}`, "0|riegel")
    t.gleich("Riegel besetzt: kein Merker", einstellungen[SETTING.felderGeheilt], "")
    t.gleich("Riegel besetzt: die fremde Riegelmarke bleibt", einstellungen[SETTING.nachzugRiegel], fremd)
  }

  t.abschnitt("Zeitbudget: Fortsetzung beim naechsten Start")
  {
    zuruecksetzen()
    const { protokoll, quellen } = welt()
    // Jeder Blick auf die Uhr kostet 1000 ms; das Budget reicht fuer wenig.
    let jetzt = 0
    const uhr = () => (jetzt += 1000)
    const { wert: b1 } = await mitschnitt(() => felderHeilen({ budgetMs: 2500, uhr }))
    const merker1 = einstellungen[SETTING.felderGeheilt]
    t.gleich("erschoepftes Budget: der Lauf meldet offen", b1.offen, true)
    t.gleich("erschoepftes Budget: der Merker ist nicht fertig", merker1 !== "9.1.0" && merker1.startsWith("9.1.0|"), true)
    t.gleich("erschoepftes Budget: noch nicht alles geheilt", hatSchluessel(quellen), true)
    let runden = 0
    while (einstellungen[SETTING.felderGeheilt] !== "9.1.0" && runden++ < 20) {
      await mitschnitt(() => felderHeilen({ budgetMs: 2500, uhr }))
    }
    t.gleich("Folgelaeufe heilen den Rest", hatSchluessel(quellen), false)
    t.gleich("Folgelaeufe setzen am Ende den Merker", einstellungen[SETTING.felderGeheilt], "9.1.0")
    // Sieben Dokumente, zwei je Lauf: drei Folgelaeufe genuegen, wenn jeder an
    // der gemerkten Stelle fortsetzt.
    t.gleich("die Fortsetzung schreitet voran: hoechstens drei Folgelaeufe", runden <= 3, true)
  }

  {
    // Kalt-Review W1: ein Dokument VOR der gemerkten Stelle verschwindet
    // zwischen zwei Starts. Die Fortsetzung findet die Kennung trotzdem.
    zuruecksetzen()
    const { quellen } = welt()
    const [a1, a2, a3, a4] = globalThis.game.actors
    globalThis.game.actors = [a2, a3, a1, a4]
    let jetzt = 0
    const uhr = () => (jetzt += 1000)
    await mitschnitt(() => felderHeilen({ budgetMs: 2500, uhr }))
    t.gleich("geloeschtes Dokument: die Fortsetzung merkt die Kennung", einstellungen[SETTING.felderGeheilt], "9.1.0|1|a1")
    globalThis.game.actors = [a3, a1, a4]
    let runden = 0
    while (einstellungen[SETTING.felderGeheilt] !== "9.1.0" && runden++ < 20) {
      await mitschnitt(() => felderHeilen({ budgetMs: 2500, uhr }))
    }
    t.gleich("geloeschtes Dokument davor: das nachgerueckte wird trotzdem geheilt", hatSchluessel(quellen.a1), false)
  }

  t.abschnitt("Fehler")
  {
    zuruecksetzen()
    const { protokoll, quellen } = welt({ wirftBei: "a1" })
    const { wert: b, zeilen } = await mitschnitt(() => felderHeilen())
    t.gleich("ein Fehler haelt die uebrigen nicht auf", quellen.s1.background.src, FREI(BILD))
    t.gleich("der Fehler wird gezaehlt", b.fehler, 1)
    t.gleich("mit Fehler bleibt der Merker ungesetzt", einstellungen[SETTING.felderGeheilt], "")
    t.gleich("die Fehlerzeile traegt keinen Schluessel", zeilen.some((z) => z.includes(SCHLUESSEL)), false)
    t.gleich("die Fehlerzeile nennt die Kennung", zeilen.some((z) => z.includes("a1")), true)
    t.gleich("mit Fehler ist der Riegel danach wieder frei", einstellungen[SETTING.nachzugRiegel], "")
    t.gleich("die anderen Dokumente wurden geschrieben", protokoll.some(([id]) => id === "p1"), true)
  }
  {
    // Kalt-Review offene Frage 3: eine doppelte Kennung schickt keine Liste.
    zuruecksetzen()
    const { protokoll, quellen } = welt()
    quellen.s1.tiles.push({ _id: "k1", texture: { src: MIT(BILD) } })
    const { wert: b } = await mitschnitt(() => felderHeilen())
    t.gleich("doppelte Kennung: keine Kachelliste geschrieben", protokoll.some(([, k]) => k === "Tile"), false)
    t.gleich("doppelte Kennung: als Fehler gezaehlt, Merker leer", `${b.fehler > 0}|${einstellungen[SETTING.felderGeheilt]}`, "true|")
  }
  {
    zuruecksetzen()
    const { quellen } = welt()
    globalThis.game.items = { [Symbol.iterator]() { throw new Error("kaputt") } }
    const { wert: b } = await mitschnitt(() => felderHeilen())
    t.gleich("eine werfende Sammlung haelt die uebrigen nicht auf", hatSchluessel(quellen.p1), false)
    t.gleich("eine werfende Sammlung wird als Fehler gezaehlt", b.fehler, 1)
  }
}

t.ende()
