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

const { SETTING, assetUrl, platzhalterAdresse, MODULE_ID, nachzugRiegelNehmenNachRuecklauf,
  RIEGEL_WARTE_FUER_PRUEFSATZ, RIEGEL_FRIST_FUER_PRUEFSATZ } = await import("./stream-settings.mjs")

// DIE RIEGELWARTEZEIT LAEUFT HIER OHNE WARTEN. Jede Riegelnahme wartet 1,5 s
// auf die Verteilung der Marke; in der Attrappe gilt eine Einstellung sofort,
// das Warten aendert also nichts am Ergebnis. Die Scheibenproben nehmen den
// Riegel oft, und mit der echten Wartezeit brauchte der Satz rund 45 s, unter
// der Last des Sabotagelaeufers ueber dessen Grenze von 120 s (gemessen am
// 04.12.2026). Das Warten selbst bewacht stream-riegel.test.mjs.
const echtesSetTimeout = globalThis.setTimeout
globalThis.setTimeout = (f, ms, ...rest) =>
  echtesSetTimeout(f, ms === RIEGEL_WARTE_FUER_PRUEFSATZ ? 0 : ms, ...rest)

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

/*
 * DAS WARTEN AM RIEGEL IST HIER AUF 3 S BEGRENZT (stre-T-859). Seit der
 * Heillauf auf einen besetzten Riegel wartet, statt anzuhalten, wartete jede
 * Probe hinter einer liegengebliebenen eigenen Marke die volle Riegelfrist von
 * 10 min; zwei Sabotagen (Riegel nicht geloest) liefen so in die Zeitgrenze
 * des Sabotagelaeufers statt rot zu werden. Die Proben, die das Warten selbst
 * pruefen, brauchen hoechstens 100 ms. Eine Probe kann `riegelFrist` selbst setzen.
 */
const MIT_WARTEGRENZE = (heilen) => typeof heilen === "function"
  ? (optionen = {}) => heilen({ riegelFrist: 3000, ...optionen })
  : heilen
let felderHeilen = null
try {
  ({ felderHeilen } = await import("./stream-felderheilen.mjs"))
  felderHeilen = MIT_WARTEGRENZE(felderHeilen)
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
// Eine Toradresse auf einer frueheren Basis der Zone mit einem alten Schluessel;
// die Fehlermaske muss auch sie schluesselfrei machen (Plan-Review P5).
const ALT_SCHLUESSEL = "pk_alter_schluessel_felderheilen"
const ALT_ZONE = `https://alt.beneos.stream/a/${ALT_SCHLUESSEL}/beneos_bm_x/4k/y.webp`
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
function dokument(art, quelle, protokoll, { wirft = false, halt = null } = {}) {
  return {
    documentName: art, id: quelle._id, _source: quelle,
    async update(a) {
      if (halt) await halt()
      if (wirft) throw new Error(`abgelehnt ${MIT(BILD)} ${ALT_ZONE} schluessel ${SCHLUESSEL}`)
      protokoll.push([quelle._id, art, a])
      verschmelze(quelle, a)
    },
    async updateEmbeddedDocuments(klasse, teile) {
      if (halt) await halt()
      if (wirft) throw new Error(`abgelehnt ${MIT(BILD)} ${ALT_ZONE} schluessel ${SCHLUESSEL}`)
      protokoll.push([quelle._id, klasse, teile])
      const feld = { Tile: "tiles", Token: "tokens", AmbientSound: "sounds", PlaylistSound: "sounds", Note: "notes", Level: "levels" }[klasse]
      for (const teil of teile) {
        const el = (quelle[feld] ?? []).find((e) => e._id === teil._id)
        if (el) verschmelze(el, teil)
      }
    },
  }
}

/**
 * Eine Welt mit je einem Fall; die Quellen liegen in `quellen` zum Vergleich.
 * `haltBei` ist ein Haltepunkt (stre-T-867): `{ id, fn }` laesst `fn` laufen,
 * bevor das Dokument `id` geschrieben wird, also mitten in dessen Scheibe.
 */
function welt({ wirftBei = "", haltBei = null } = {}) {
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
  const mach = (art, id) => dokument(art, quellen[id], protokoll,
    { wirft: id === wirftBei, halt: haltBei?.id === id ? haltBei.fn : null })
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
    // Seit stre-T-859 wartet der Lauf; mit kurzer Wartegrenze haelt er an wie vorher.
    const { wert: b } = await mitschnitt(() => felderHeilen({ riegelTakt: 10, riegelFrist: 50 }))
    t.gleich("Riegel besetzt: nichts geschrieben, Grund riegel", `${protokoll.length}|${b.grund}`, "0|riegel")
    t.gleich("Riegel besetzt: kein Merker", einstellungen[SETTING.felderGeheilt], "")
    t.gleich("Riegel besetzt: die fremde Riegelmarke bleibt", einstellungen[SETTING.nachzugRiegel], fremd)
  }

  /*
   * SCHEIBEN BIS ZUM ENDE (Auftrag AY-15:14:56). Jeder Blick auf die Uhr kostet
   * 1000 ms, das Budget von 2500 ms reicht fuer zwei Dokumente je Scheibe. Die
   * sieben Dokumente der Welt (a1 bis a4, s1, p1, n1) brauchen also vier
   * Scheiben und drei Pausen.
   */
  const uhrJe1000 = () => { let jetzt = 0; return () => (jetzt += 1000) }
  /** Eine Pause, die nie endet: ein Weltstart, der mitten im Lauf abbricht. */
  function haltePause() {
    let erreicht = () => {}
    const da = new Promise((r) => { erreicht = r })
    return { da, pause: () => { erreicht(); return new Promise(() => {}) } }
  }
  // Ein Lauf, der in seiner Pause haengen bleibt, haelt den Doppellauf-Merker
  // seines Moduls fuer immer; jede solche Probe bekommt deshalb ein frisches
  // Modul (Plan-Review P3).
  // Mit Frist: ein Lauf, der nie in die Pause kommt, haelt den Pruefsatz nicht an.
  const bisPause = (h) => Promise.race([h.da, new Promise((fertig) => setTimeout(fertig, 5000))])
  let probeNr = 0
  const frisch = async () => {
    const mod = await import(`./stream-felderheilen.mjs?probe=${++probeNr}`)
    return { ...mod, felderHeilen: MIT_WARTEGRENZE(mod.felderHeilen) }
  }
  // EINE PAUSE MIT GRENZE fuer jeden Lauf, der bis zum Ende laufen soll. Kommt
  // der Lauf nicht voran (etwa eine Fortsetzung, die immer an derselben Stelle
  // ansetzt), kreiste er sonst ohne Ende und hielte den Pruefsatz an, statt eine
  // Probe rot zu machen; der Sabotagelaeufer meldete dann nur "nicht pruefbar"
  // (gemessen am 04.12.2026). Nach 50 Pausen wirft sie, und `bisEnde` macht
  // daraus einen Bericht mit Grund "steht still".
  const endlichePause = (je = () => {}) => {
    let n = 0
    return async () => { if (++n > 50) throw new Error("steht still"); await je() }
  }
  const bisEnde = (lauf) => lauf.catch((e) => ({ grund: String(e?.message ?? e), scheiben: [], pausen: [] }))

  t.abschnitt("Scheiben: ein Lauf heilt bis zum Ende")
  {
    zuruecksetzen()
    const { quellen } = welt()
    let pausen = 0
    const { wert: b, zeilen } = await mitschnitt(() => bisEnde(felderHeilen({ budgetMs: 2500, uhr: uhrJe1000(),
      pause: endlichePause(() => { pausen++ }) })))
    t.gleich("mehrere Scheiben: ein Lauf heilt alles", hatSchluessel(quellen), false)
    t.gleich("mehrere Scheiben: der Merker traegt am Ende die Fassung", einstellungen[SETTING.felderGeheilt], "9.1.0")
    t.gleich("mehrere Scheiben: vier Scheiben, drei Pausen", `${b.scheiben?.length}|${pausen}`, "4|3")
    t.gleich("mehrere Scheiben: der Bericht misst jede Pause", b.pausen?.length, 3)
    t.gleich("mehrere Scheiben: der Lauf meldet nicht offen", b.offen, false)
    t.gleich("mehrere Scheiben: die Zaehlzeile nennt die Scheiben",
      zeilen.some((z) => z.includes("Adressfelder") && z.includes("4 Scheiben")), true)
    t.gleich("mehrere Scheiben: der Riegel ist danach frei", einstellungen[SETTING.nachzugRiegel], "")
  }
  {
    // Die Pause muss laenger sein als der Takt, in dem ein wartender
    // Adressnachzug nachsieht (nachzugRiegelNehmenNachRuecklauf, 2000 ms),
    // sonst nimmt der Heillauf den Riegel zurueck, bevor der Nachzug ihn sieht.
    const { PAUSE_FUER_PRUEFSATZ } = await import("./stream-felderheilen.mjs")
    t.gleich("die Pause ist laenger als der Takt des Nachzugs", Number(PAUSE_FUER_PRUEFSATZ) > 2000, true)
  }

  {
    // Ein Budget unter der Dauer eines Dokuments: jede Scheibe nimmt trotzdem
    // eines, der Lauf kommt an.
    zuruecksetzen()
    const { quellen } = welt()
    const { wert } = await mitschnitt(() => bisEnde(felderHeilen({ budgetMs: 0, uhr: uhrJe1000(), pause: endlichePause() })))
    t.gleich("Budget 0: jede Scheibe nimmt ein Dokument, der Lauf kommt an",
      `${wert?.grund}|${hatSchluessel(quellen)}`, "gelaufen|false")
  }

  t.abschnitt("Abbruch nach einer Scheibe: der naechste Start setzt fort")
  {
    zuruecksetzen()
    const { protokoll, quellen } = welt()
    const h = haltePause()
    const erster = await frisch()
    erster.felderHeilen({ budgetMs: 2500, uhr: uhrJe1000(), pause: h.pause })
    await bisPause(h)
    const merker = einstellungen[SETTING.felderGeheilt]
    t.gleich("Abbruch: der Merker traegt die Fortsetzung schon vor der Pause", merker, "9.1.0|1|a3")
    t.gleich("Abbruch: der Riegel ist in der Pause frei", einstellungen[SETTING.nachzugRiegel], "")
    t.gleich("Abbruch: noch nicht alles geheilt", hatSchluessel(quellen), true)
    // a1 lag vor der Marke und traegt hier wieder den Schluessel: ein Start, der
    // an der Marke ansetzt, faesst ihn nicht an; einer von vorn schon.
    quellen.a1.img = MIT(BILD)
    const vorher = protokoll.length
    const { wert: b } = await mitschnitt(async () => bisEnde((await frisch()).felderHeilen({ budgetMs: 2500, uhr: uhrJe1000(), pause: endlichePause() })))
    t.gleich("Abbruch: der naechste Start heilt den Rest", hatSchluessel([quellen.s1, quellen.p1, quellen.n1]), false)
    t.gleich("Abbruch: der naechste Start setzt den Merker", einstellungen[SETTING.felderGeheilt], "9.1.0")
    t.gleich("Abbruch: der naechste Start schreibt a1 nicht noch einmal",
      protokoll.slice(vorher).some(([id]) => id === "a1"), false)
    t.gleich("Abbruch: der naechste Start beginnt an der Marke", b.dokumente, 3)
  }
  {
    // Kalt-Review W1: ein Dokument VOR der gemerkten Stelle verschwindet
    // zwischen zwei Starts. Die Fortsetzung findet die Kennung trotzdem.
    zuruecksetzen()
    const { quellen } = welt()
    const [a1, a2, a3, a4] = globalThis.game.actors
    globalThis.game.actors = [a2, a3, a1, a4]
    const h = haltePause()
    ;(await frisch()).felderHeilen({ budgetMs: 2500, uhr: uhrJe1000(), pause: h.pause })
    await bisPause(h)
    t.gleich("geloeschtes Dokument: die Fortsetzung merkt die Kennung", einstellungen[SETTING.felderGeheilt], "9.1.0|1|a1")
    globalThis.game.actors = [a3, a1, a4]
    await mitschnitt(async () => bisEnde((await frisch()).felderHeilen({ budgetMs: 2500, uhr: uhrJe1000(), pause: endlichePause() })))
    t.gleich("geloeschtes Dokument davor: das nachgerueckte wird trotzdem geheilt", hatSchluessel(quellen.a1), false)
  }

  t.abschnitt("Nebenlaeufe: Nachzug, Doppellauf, Weltstart")
  {
    // Plan-Review P1: ein Adressnachzug, der in der Pause wartet, bekommt den
    // Riegel. Der Heillauf wartet seit stre-T-859 auf ihn; gibt der Nachzug
    // den Riegel bis zur Wartegrenze nicht frei, haelt er an und setzt beim
    // naechsten Start fort.
    zuruecksetzen()
    const { quellen } = welt()
    let nachzug = null
    const pause = endlichePause(async () => {
      if (nachzug !== null) return
      nachzug = await nachzugRiegelNehmenNachRuecklauf({ schritt: 10, frist: 50 })
    })
    const { wert: b } = await mitschnitt(() => bisEnde(felderHeilen({ budgetMs: 2500, uhr: uhrJe1000(), pause,
      riegelTakt: 10, riegelFrist: 50 })))
    t.gleich("Nachzug in der Pause: er bekommt den Riegel", typeof nachzug === "string" && nachzug !== "", true)
    t.gleich("Nachzug in der Pause: der Heillauf haelt an", `${b.grund}|${b.offen}`, "riegel|true")
    t.gleich("Nachzug in der Pause: der Riegel bleibt beim Nachzug", einstellungen[SETTING.nachzugRiegel], nachzug)
    t.gleich("Nachzug in der Pause: der Merker traegt die Fortsetzung",
      String(einstellungen[SETTING.felderGeheilt]).startsWith("9.1.0|"), true)
    t.gleich("Nachzug in der Pause: der Rest wartet auf den naechsten Start", hatSchluessel(quellen.p1), true)
  }

  /*
   * stre-T-859: EINE MARKE, DIE EIN NEULADEN LIEGEN LIESS. Sie traegt den
   * Zweck des Ruecklaufs und laeuft 100 ms nach dem Start ab. Der Lauf wartet
   * auf ihren Ablauf, uebernimmt sie und heilt in derselben Sitzung zu Ende.
   * Bis stre-T-859 hielt er mit `riegel` an, und die Heilung rutschte eine
   * Sitzung weiter (RG-60 auf 30004).
   */
  {
    zuruecksetzen()
    const { quellen } = welt()
    einstellungen[SETTING.nachzugRiegel] = `verwaist|${Date.now() - RIEGEL_FRIST_FUER_PRUEFSATZ + 100}|x|fremdflaggen`
    const { wert: b, zeilen } = await mitschnitt(() => bisEnde(felderHeilen({ budgetMs: 2500, uhr: uhrJe1000(),
      pause: endlichePause(), riegelTakt: 10 })))
    t.gleich("T-859 verwaiste Marke: der Lauf wartet sie ab und heilt in derselben Sitzung zu Ende",
      `${b.grund}|${hatSchluessel(quellen)}|${einstellungen[SETTING.felderGeheilt]}`, "gelaufen|false|9.1.0")
    t.gleich("T-859 verwaiste Marke: die Uebernahme wird gemeldet", zeilen.some((z) => z.includes("Alte Riegelmarke")), true)
    t.gleich("T-859 verwaiste Marke: der Riegel ist danach frei", einstellungen[SETTING.nachzugRiegel], "")
  }
  /*
   * Gegenwert: ein LEBENDER Nachzug haelt den Riegel und gibt ihn nach 60 ms
   * frei. Der Lauf ueberholt ihn nicht (nichts geschrieben, solange er haelt)
   * und heilt danach zu Ende.
   */
  {
    zuruecksetzen()
    const { protokoll, quellen } = welt()
    const nachzugMarke = `nachzug|${Date.now()}|x`
    einstellungen[SETTING.nachzugRiegel] = nachzugMarke
    let geschriebenWaehrendNachzug = -1
    setTimeout(() => { geschriebenWaehrendNachzug = protokoll.length; einstellungen[SETTING.nachzugRiegel] = "" }, 60)
    const { wert: b } = await mitschnitt(() => bisEnde(felderHeilen({ budgetMs: 2500, uhr: uhrJe1000(),
      pause: endlichePause(), riegelTakt: 10 })))
    t.gleich("T-859 lebender Nachzug: der Lauf schreibt nichts, solange der Nachzug haelt", geschriebenWaehrendNachzug, 0)
    t.gleich("T-859 lebender Nachzug: danach heilt der Lauf zu Ende",
      `${b.grund}|${hatSchluessel(quellen)}|${einstellungen[SETTING.felderGeheilt]}`, "gelaufen|false|9.1.0")
  }
  /*
   * ZWEI SPIELLEITUNGEN (stre-T-859): zwei Laeufe in zwei Seiten (zwei frische
   * Module, je ein eigener Doppellauf-Merker) auf derselben Welt. Sie wechseln
   * sich unter dem Riegel ab, und keine Scheibe laeuft doppelt: jede
   * Schreibung (Dokument und Art) kommt genau einmal vor.
   */
  {
    zuruecksetzen()
    const { protokoll, quellen } = welt()
    // Jedes Dokument mit Fund und Budget 0: jede Scheibe ist genau ein Dokument
    // unter dem Riegel. Mit Scheiben ohne Fund warteten beide Laeufe in der
    // Pause aufeinander, und wer danach schrieb, war Zufall.
    for (const id of ["a2", "a3", "a4"]) quellen[id].img = MIT(BILD)
    const [eins, zwei] = [await frisch(), await frisch()]
    // Die Pause dauert, bis die andere Leitung den Riegel genommen hat (der
    // eigene ist vor der Pause geloest), hoechstens 1 s. Mit einer festen
    // Pause von 5 ms holte sich unter Last der erste Lauf den Riegel zurueck,
    // bevor der wartende nachsah (gemessen: 3 von 6 parallelen Laeufen).
    const bisAndererHaelt = async () => {
      const beginn = Date.now()
      while (einstellungen[SETTING.nachzugRiegel] === "" && Date.now() - beginn < 1000) {
        await new Promise((weiter) => setTimeout(weiter, 1))
      }
    }
    const lauf = (mod) => bisEnde(mod.felderHeilen({ budgetMs: 0, uhr: uhrJe1000(), pause: endlichePause(bisAndererHaelt), riegelTakt: 1 }))
    const { wert: [b1, b2] } = await mitschnitt(() => Promise.all([lauf(eins), lauf(zwei)]))
    const schreibungen = protokoll.map(([id, art]) => `${id}:${art}`)
    t.gleich("T-859 zwei Leitungen: alles geheilt, der Merker traegt die Fassung",
      `${hatSchluessel(quellen)}|${einstellungen[SETTING.felderGeheilt]}`, "false|9.1.0")
    t.gleich("T-859 zwei Leitungen: keine Schreibung doppelt", new Set(schreibungen).size, schreibungen.length)
    // `riegel` im Bericht heisst: dieser Lauf hat den Riegel genommen, also geschrieben.
    t.gleich("T-859 zwei Leitungen: beide nehmen abwechselnd den Riegel", `${b1.riegel}|${b2.riegel}`, "true|true")
    t.gleich("T-859 zwei Leitungen: beide Laeufe enden ohne Fehler, einer gelaufen, einer gelaufen oder erledigt",
      [b1, b2].every((b) => ["gelaufen", "erledigt"].includes(b.grund) && b.fehler === 0), true)
  }
  /*
   * DIE GEMEINSAME FORTSETZUNG (stre-T-859, Kalt-Review W2). Was eine andere
   * Leitung in der Pause in den Merker schreibt, bestimmt, wo dieser Lauf
   * weitermacht, ob er endet und ob ein Fehler erhalten bleibt. In der ersten
   * Pause steht der eigene Merker auf "9.1.0|1|a3"; die Pause ersetzt ihn
   * einmal durch den Wert einer gedachten zweiten Leitung.
   */
  const inErsterPause = (fn) => { let getan = false; return endlichePause(() => { if (!getan) { getan = true; fn() } }) }
  {
    // (a) Die andere Leitung ist schon hinter a3: a3 wird hier nicht geschrieben.
    zuruecksetzen()
    const { protokoll, quellen } = welt()
    quellen.a3.img = MIT(BILD)
    const { wert: b } = await mitschnitt(() => bisEnde(felderHeilen({ budgetMs: 2500, uhr: uhrJe1000(),
      pause: inErsterPause(() => { einstellungen[SETTING.felderGeheilt] = "9.1.0|1|a4" }) })))
    t.gleich("T-859 gemeinsame Fortsetzung: der Lauf setzt hinter der Stelle der anderen Leitung an",
      `${b.grund}|${protokoll.some(([id]) => id === "a3")}`, "gelaufen|false")
  }
  {
    // (b) Die andere Leitung hat die Fassung gesetzt: der Lauf endet, ohne weiter zu schreiben.
    zuruecksetzen()
    const { protokoll } = welt()
    let inPause = -1
    const { wert: b } = await mitschnitt(() => bisEnde(felderHeilen({ budgetMs: 2500, uhr: uhrJe1000(),
      pause: inErsterPause(() => { inPause = protokoll.length; einstellungen[SETTING.felderGeheilt] = "9.1.0" }) })))
    t.gleich("T-859 gemeinsame Fortsetzung: fertig gesetzt heisst erledigt, nichts mehr geschrieben",
      `${b.grund}|${b.offen}|${protokoll.length === inPause}|${einstellungen[SETTING.felderGeheilt]}`, "erledigt|false|true|9.1.0")
  }
  {
    // (c) Waehrend des Wartens am Riegel ist die andere Leitung bis a4 gekommen:
    // a1, an dem der Lauf wartete, wird nicht noch einmal geschrieben.
    zuruecksetzen()
    const { protokoll } = welt()
    einstellungen[SETTING.nachzugRiegel] = `andere|${Date.now()}|x`
    setTimeout(() => { einstellungen[SETTING.felderGeheilt] = "9.1.0|1|a4"; einstellungen[SETTING.nachzugRiegel] = "" }, 30)
    const { wert: b } = await mitschnitt(() => bisEnde(felderHeilen({ budgetMs: 2500, uhr: uhrJe1000(),
      pause: endlichePause(), riegelTakt: 10 })))
    t.gleich("T-859 gemeinsame Fortsetzung: nach dem Warten setzt der Lauf an der Stelle der anderen Leitung an",
      `${b.grund}|${protokoll.some(([id]) => id === "a1")}`, "gelaufen|false")
  }
  /*
   * DIE GETEILTE FEHLERKENNUNG (Kalt-Review W1). Hatte die andere Leitung
   * einen Fehler, beginnt der naechste Start von vorn, auch wenn dieser Lauf
   * fehlerfrei endet. Vorher setzte er die Fassung, und das Dokument mit dem
   * Fehler behielt den Schluessel, bis eine neue Fassung kam.
   */
  {
    // (d) Die andere Leitung merkt ihren Fehler mit `|f`.
    zuruecksetzen()
    welt()
    const { wert: b } = await mitschnitt(() => bisEnde(felderHeilen({ budgetMs: 2500, uhr: uhrJe1000(),
      pause: inErsterPause(() => { einstellungen[SETTING.felderGeheilt] = "9.1.0|1|a3|f" }) })))
    t.gleich("T-859 geteilter Fehler: ein fremdes |f laesst den Merker am Ende leer",
      `${b.grund}|${b.fehler}|${einstellungen[SETTING.felderGeheilt]}`, "gelaufen|0|")
  }
  {
    // (e) Die andere Leitung hat ihren Lauf mit Fehler beendet und den Merker geleert.
    zuruecksetzen()
    welt()
    const { wert: b } = await mitschnitt(() => bisEnde(felderHeilen({ budgetMs: 2500, uhr: uhrJe1000(),
      pause: inErsterPause(() => { einstellungen[SETTING.felderGeheilt] = "" }) })))
    t.gleich("T-859 geteilter Fehler: ein fremd geleerter Merker bleibt am Ende leer",
      `${b.grund}|${b.fehler}|${einstellungen[SETTING.felderGeheilt]}`, "gelaufen|0|")
  }
  {
    // (d2) stre-T-867, DAS SCHLUSSLESEN. Die andere Leitung merkt ihren Fehler
    // waehrend der LETZTEN Scheibe, nach dem letzten Lesen in der Pause. Nur
    // das Lesen vor dem Schluss-merkerSetzen sieht ihn; ohne es setzte der
    // Lauf die Fassung, und das Dokument mit dem Fehler behielte den Schluessel.
    // Der Haltepunkt sitzt vor dem Schreiben von n1, dem letzten Dokument.
    zuruecksetzen()
    welt({ haltBei: { id: "n1", fn: () => { einstellungen[SETTING.felderGeheilt] = "9.1.0|3|p1|f" } } })
    const { wert: b } = await mitschnitt(() => bisEnde(felderHeilen({ budgetMs: 2500, uhr: uhrJe1000(),
      pause: endlichePause() })))
    t.gleich("T-867 Schlusslesen: ein fremdes |f in der letzten Scheibe laesst den Merker am Ende leer",
      `${b.grund}|${b.fehler}|${b.pausen?.length}|${einstellungen[SETTING.felderGeheilt]}`, "gelaufen|0|3|")
  }
  {
    // (d3) Gegenwert: eine fremde Fortsetzung ohne Fehler in der letzten
    // Scheibe; der Lauf setzt am Ende die Fassung.
    zuruecksetzen()
    welt({ haltBei: { id: "n1", fn: () => { einstellungen[SETTING.felderGeheilt] = "9.1.0|3|p1" } } })
    const { wert: b } = await mitschnitt(() => bisEnde(felderHeilen({ budgetMs: 2500, uhr: uhrJe1000(),
      pause: endlichePause() })))
    t.gleich("T-867 Schlusslesen Gegenwert: eine fremde Fortsetzung ohne Fehler, am Ende steht die Fassung",
      `${b.grund}|${b.fehler}|${einstellungen[SETTING.felderGeheilt]}`, "gelaufen|0|9.1.0")
  }
  {
    // (f) Der eigene Fehler bleibt, wenn die andere Leitung die Fassung setzt.
    zuruecksetzen()
    welt({ wirftBei: "a1" })
    const { wert: b } = await mitschnitt(() => bisEnde(felderHeilen({ budgetMs: 2500, uhr: uhrJe1000(),
      pause: inErsterPause(() => { einstellungen[SETTING.felderGeheilt] = "9.1.0" }) })))
    t.gleich("T-859 geteilter Fehler: der eigene Fehler leert den fremd gesetzten Merker",
      `${b.grund}|${b.fehler > 0}|${einstellungen[SETTING.felderGeheilt]}`, "erledigt|true|")
  }
  {
    zuruecksetzen()
    const { protokoll } = welt()
    const h = haltePause()
    const mod = await frisch()
    mod.felderHeilen({ budgetMs: 2500, uhr: uhrJe1000(), pause: h.pause })
    await bisPause(h)
    const vorher = protokoll.length
    const { wert: b } = await mitschnitt(() => mod.felderHeilen())
    t.gleich("Doppellauf: ein zweiter Lauf derselben Sitzung schreibt nichts", `${b.grund}|${protokoll.length - vorher}`, "laeuft|0")
    const { wert: tr } = await mitschnitt(() => mod.felderHeilen({ trocken: true }))
    t.gleich("Doppellauf: ein Trockenlauf bleibt frei", tr.grund, "gelaufen")
  }
  {
    zuruecksetzen()
    welt()
    const h = haltePause()
    const mod = await frisch()
    const r = mod.felderHeilenStarten?.({ budgetMs: 2500, uhr: uhrJe1000(), pause: h.pause })
    t.gleich("Startlauf: kehrt ohne Versprechen zurueck", !!r && typeof r.then !== "function" && typeof r.lauf?.then === "function", true)
    await bisPause(h)
    t.gleich("Startlauf: der Lauf laeuft danach weiter", String(einstellungen[SETTING.felderGeheilt]).startsWith("9.1.0|"), true)
  }

  t.abschnitt("Freigabe des Haupt-Threads")
  {
    // Eine geheilte Welt ohne Fund: ohne Freigabe liefe die Scheibe ganz
    // synchron (Start 2 der Messung T-807: rund 3 s).
    zuruecksetzen()
    welt()
    await mitschnitt(() => felderHeilen())
    einstellungen[SETTING.felderGeheilt] = ""
    let frei = 0
    const { wert: b } = await mitschnitt(() => felderHeilen({ uhr: uhrJe1000(), budgetMs: 1e9, freigeben: async () => { frei++ } }))
    t.gleich("ohne Fund gibt die Scheibe den Thread frei", `${b.dokumente}|${frei > 0}`, "0|true")
  }
  {
    // stre-T-866: die Wartezeit der Freigabe zaehlt weder in die naechste
    // Freigabe noch ins Budget der Scheibe. 300 geheilte Akteure, die Uhr
    // geht je Lesen 1 ms, jede Freigabe dauert 100 ms. Gegenwert: dieselbe
    // Welt mit 20 ms Arbeit je Akteur erschoepft das Budget wie bisher.
    const geheilteAkteure = () => {
      const protokoll = []
      globalThis.game.actors = Array.from({ length: 300 }, (_, i) =>
        dokument("Actor", { _id: `g${i}`, img: FREI(BILD) }, protokoll))
      globalThis.game.scenes = []
      globalThis.game.playlists = []
      globalThis.game.users = []
      globalThis.game.items = []
    }
    const fahre = async (jeLesen, jeFreigabe) => {
      zuruecksetzen()
      geheilteAkteure()
      let jetzt = 0
      let frei = 0
      const { wert: b } = await mitschnitt(() => bisEnde(felderHeilen({ budgetMs: 500,
        uhr: () => (jetzt += jeLesen), freigeben: async () => { frei++; jetzt += jeFreigabe },
        pause: endlichePause() })))
      return { b, frei }
    }
    const langsam = await fahre(1, 100)
    t.gleich("T-866 Freigabe 100 ms: die naechste Freigabe misst ab ihrem Ende (hoechstens 10 bei 300 Akteuren)",
      langsam.frei > 0 && langsam.frei <= 10, true)
    t.gleich("T-866 Freigabe 100 ms: die Wartezeit zaehlt nicht ins Budget, eine Scheibe",
      `${langsam.b.grund}|${langsam.b.scheiben?.length}`, "gelaufen|1")
    const schnell = await fahre(1, 0)
    t.gleich("T-866 Freigabe ohne Dauer: ebenfalls eine Scheibe", `${schnell.b.grund}|${schnell.b.scheiben?.length}`, "gelaufen|1")
    const arbeit = await fahre(20, 100)
    t.gleich("T-866 Gegenwert: 20 ms Arbeit je Akteur erschoepft das Budget, mehrere Scheiben",
      `${arbeit.b.grund}|${arbeit.b.scheiben?.length > 1}`, "gelaufen|true")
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
    // B1 der Messung T-807: der Fehlertext gehoert in Bericht und Zeile,
    // maskiert, auch eine Adresse auf einer frueheren Basis der Zone.
    const text = String(b.fehlerTexte?.[0]?.text ?? "")
    t.gleich("der Bericht nennt den Fehlertext", `${b.fehlerTexte?.length}|${b.fehlerTexte?.[0]?.id}|${text.includes("abgelehnt")}`, "1|a1|true")
    t.gleich("der Fehlertext traegt weder heutigen noch alten Schluessel",
      text.includes(SCHLUESSEL) || text.includes(ALT_SCHLUESSEL), false)
    t.gleich("der Fehlertext behaelt die maskierte Adresse", text.includes("/a/-/"), true)
    t.gleich("die Fehlerzeile nennt den Text", zeilen.some((z) => z.includes("a1") && z.includes("abgelehnt")), true)
    t.gleich("die Fehlerzeile traegt keinen alten Schluessel", zeilen.some((z) => z.includes(ALT_SCHLUESSEL)), false)
  }
  {
    // Ein Fehler in der ersten Scheibe laesst den Merker auch nach der letzten leer.
    zuruecksetzen()
    const { quellen } = welt({ wirftBei: "a1" })
    await mitschnitt(() => bisEnde(felderHeilen({ budgetMs: 2500, uhr: uhrJe1000(), pause: endlichePause() })))
    t.gleich("Fehler in Scheibe 1: der Rest wird trotzdem geheilt", hatSchluessel(quellen.p1), false)
    t.gleich("Fehler in Scheibe 1: der Merker bleibt am Ende leer", einstellungen[SETTING.felderGeheilt], "")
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
