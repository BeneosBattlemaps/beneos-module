/**
 * What happens around a scene draw when its pictures come from far away.
 *
 * Three things, and all three exist because of what the Foundry source does not
 * do. Measured against 13.351 on 2026-08-12.
 *
 * A scene draw is a hard barrier. `Canvas#draw` awaits every texture of the
 * scene before a single layer is drawn, and `TextureLoader.loadSceneTextures`
 * collects every tile regardless of whether it is hidden. Nothing appears until
 * the slowest file has arrived.
 *
 * Nothing in that chain has a deadline. `TextureLoader` sets none, PIXI hands
 * the URL to a bare fetch without a signal, and PIXI's video loader downloads
 * the whole file as a blob before the first frame and then waits on `canplay`
 * with no timeout either. A transfer that neither finishes nor fails parks the
 * draw for good: `canvas.loading` stays true and `Scene#view` refuses every
 * further scene change for the rest of the session. There is no watchdog
 * anywhere in the client.
 *
 * And `maxConcurrent` is never set by the core, so every asset of a scene
 * starts at once. The only place it can be changed is the `canvasInit` hook,
 * which is the last thing that runs before loading begins.
 *
 * The video is kept out of all this by not being in the document at all. The
 * preparation tool leaves the video tile empty and puts the address in a flag,
 * so the barrier holds pictures only, and the motion is fetched here afterwards
 * with a budget of its own. Losing it costs motion and nothing else.
 */

import { drawBudget, maxConcurrent, streamEnabled } from "./stream-settings.mjs"
import { medienAdresse } from "./stream-zeichen.mjs"
import { abortAll, inFlightCount, laufendeAbrufe } from "./stream-fetch.mjs"
import { reportFailure } from "./stream-report.mjs"
import { aufbauEnde } from "./stream-hinweis.mjs"

const FLAG_SCOPE = "beneos-module"
const FLAG_KEY = "stream"

let watchdog = null
let drawStartedAt = 0

/** The tiles of a scene that have a video address parked in their flag. */
export function videoTilesOf(scene) {
  const out = []
  for (const tile of scene?.tiles ?? []) {
    const flag = tile?.flags?.[FLAG_SCOPE]?.[FLAG_KEY]
    // Die Flagge ist kein vorbereitetes Feld und traegt seit stre-T-102 die
    // schluesselfreie Form. Geladen wird mit dem Schluessel von heute; die
    // Flagge selbst bleibt unberuehrt, denn sie wird gespeichert.
    if (flag?.role === "stream-video" && flag.video) out.push({ tile, url: medienAdresse(flag.video) })
  }
  return out
}

function clearWatchdog() {
  if (watchdog) clearTimeout(watchdog)
  watchdog = null
}

/**
 * The scene took too long. End the requests rather than the scene.
 *
 * Aborting is what makes the difference between a slow evening and a dead
 * client: every aborted request rejects, `TextureLoader` counts the rejection,
 * the `allSettled` finally settles, and the draw runs to completion with
 * whatever arrived. Without it the draw never ends and no further scene can be
 * opened at all.
 */
function onOverrun(sceneName) {
  const stopped = abortAll("draw-budget")
  const waited = Math.round((Date.now() - drawStartedAt) / 1000)
  reportFailure({
    url: "(scene draw)", reason: "draw-timeout",
    detail: `${sceneName}: ${stopped} requests cut off after ${waited} s`,
  })
  console.debug(`Beneos Stream | scene draw over budget after ${waited} s, `
    + `${stopped} requests cut off`)
  // Seit dem 2026-09-03 ueber einen Sprachschluessel. Vorher stand die Zeile
  // hart auf Englisch hier, mit der Begruendung, eine Beta koenne sich dreizehn
  // Sprachdateien fuer etwas sparen, das vielleicht nie ausgeliefert wird.
  // Streaming ist jetzt die normale Auslieferung, damit faellt die Begruendung.
  ui.notifications?.warn?.(
    game.i18n?.format?.("BENEOS.Stream.DrawTimeout", { name: sceneName, seconds: waited })
    ?? `Beneos Stream: "${sceneName}" could not be loaded completely within ${waited} seconds.`)
}

function onCanvasInit(canvas) {
  if (!streamEnabled()) return
  clearWatchdog()
  drawStartedAt = Date.now()

  // The only window in which this can be changed: `Canvas##draw` reads it right
  // after this hook and before it starts loading.
  //
  // Der eigentliche Deckel sitzt seit dem 26.08.2026 NICHT mehr hier, sondern
  // in `stream-fetch.mjs`. Diese Zeile bleibt trotzdem stehen: sie kostet
  // nichts, und sie hilft dem Teil der Abrufe, den Foundry doch nach ihr
  // richtet. Verlassen darf sich niemand darauf. Gemessen als TC-PRJ-STR-018
  // am 25.08.2026: Wert auf 2 gesetzt, Wert liest sich als 2 zurueck, und im
  // Netzmitschnitt liefen elf Anfragen gleichzeitig gegen das Tor.
  const cap = maxConcurrent()
  if (cap > 0 && canvas?.loadTexturesOptions) canvas.loadTexturesOptions.maxConcurrent = cap

  const budget = drawBudget()
  if (budget > 0) {
    const name = canvas?.scene?.name || "?"
    watchdog = setTimeout(() => { watchdog = null; onOverrun(name) }, budget)
  }
}

/**
 * Ein Ladehinweis auf einer Flaeche, die noch nichts zeigt.
 *
 * Nur fuer den Fall, dass es zu diesem Video KEIN Standbild gibt, erkennbar an
 * `partner === ""`. Wo eines liegt, traegt die Flaeche laengst die Karte, und
 * dann waere ein Hinweis nichts als Stoerung.
 *
 * Kein Bild im Modul. Die Anzeige entsteht aus `PIXI.Texture.WHITE`, dem
 * einzigen Zeichenweg, den PIXI 7 und PIXI 8 unveraendert teilen.
 * `Graphics.beginFill()` gibt es in PIXI 8 nicht mehr, und ein Ladehinweis, der
 * beim Fassungswechsel selbst zum Fehler wird, waere die Umkehrung seines
 * Zwecks. Die Wahl bleibt also richtig.
 *
 * Die Zuordnung darunter war es nicht: hier stand, Foundry 14 fahre PIXI 8.
 * Am 2026-08-28 auf Foundry 14.360 gemessen, `PIXI.VERSION` gibt **7.4.3**.
 * Foundry 14 bringt weiterhin PIXI 7. Das ist mehr als eine Fussnote, denn an
 * derselben Annahme haengt der Schalter in `stream-fetch.mjs`, der
 * `preferWorkers` abschaltet: er greift auf `PIXI.loadTextures.config`, und
 * dieser Pfad gehoert PIXI 7. Gemessen steht `preferWorkers` auf 14.360 auf
 * `false`, der Schalter kommt also an.
 *
 * Sie haengt an der Kachelebene, nicht an der Kachel: Kinder der Ebene liegen in
 * Szenenkoordinaten, und die stehen im Dokument. Wer sie in die Kachel haengt,
 * haengt sie in einen Raum, dessen Ursprung sich zwischen den Foundry-Fassungen
 * schon verschoben hat.
 *
 * @return {() => void} entfernt die Anzeige wieder, mehrfach aufrufbar
 */
const ABZEICHEN_TEXT = "Beneos Streaming - Loading"

// Text und Ring entstehen auf einer 2D-Zeichenflaeche und werden als Textur
// eingehaengt. Nicht ueber PIXI.Text: dessen Aufrufform hat sich zwischen PIXI 7
// und 8 geaendert, und eine Ladeanzeige, die beim Fassungswechsel selbst zum
// Fehler wird, ist die Umkehrung ihres Zwecks. `Texture.from(<canvas>)` gilt in
// beiden unveraendert.
let _textTextur = null
let _ringTextur = null

// Farbwerte der Leinwand kommen aus css/beneos-cloud-tokens.css. Eine 2D-Flaeche
// und ein PIXI-Tint verstehen kein var(), deshalb wird der Token einmal gelesen.
function tokenWert(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}
function tokenZahl(name) {
  const v = tokenWert(name)
  return /^#[0-9a-f]{6}$/i.test(v) ? parseInt(v.slice(1), 16) : 0
}

function textTextur(P) {
  if (_textTextur) return _textTextur
  const dpr = 2
  // A status mark, so the control role of standard 2.8, read from the tokens.
  const schrift = `${tokenWert("--bc-w-control") || 500} 13px ${tokenWert("--bc-font-control") || "sans-serif"}`
  const mess = document.createElement("canvas").getContext("2d")
  mess.font = schrift
  const breite = Math.ceil(mess.measureText(ABZEICHEN_TEXT).width)
  const c = document.createElement("canvas")
  c.width = (breite + 4) * dpr
  c.height = 18 * dpr
  const ctx = c.getContext("2d")
  ctx.scale(dpr, dpr)
  ctx.font = schrift
  ctx.textBaseline = "middle"
  ctx.fillStyle = tokenWert("--bc-text")
  ctx.fillText(ABZEICHEN_TEXT, 2, 9)
  const textur = P.Texture.from(c)
  // The font comes from the module's own @font-face and loads on first use. A canvas
  // does not reliably trigger that, so the texture is only cached once the font is
  // there; before that the next draw builds it again.
  if (document.fonts?.check?.(schrift) ?? true) _textTextur = textur
  else document.fonts.load(schrift).catch(() => {})
  textur.__breite = breite + 4
  textur.__hoehe = 18
  return textur
}

function ringTextur(P) {
  if (_ringTextur) return _ringTextur
  const g = 64
  const c = document.createElement("canvas")
  c.width = c.height = g
  const ctx = c.getContext("2d")
  ctx.lineWidth = 7
  ctx.lineCap = "round"
  ctx.strokeStyle = tokenWert("--bc-accent-line")
  ctx.beginPath(); ctx.arc(g / 2, g / 2, g / 2 - 6, 0, Math.PI * 2); ctx.stroke()
  ctx.strokeStyle = tokenWert("--bc-accent")
  ctx.beginPath(); ctx.arc(g / 2, g / 2, g / 2 - 6, -Math.PI / 2, Math.PI * 0.75); ctx.stroke()
  _ringTextur = P.Texture.from(c)
  return _ringTextur
}

/**
 * Das Schild oben rechts an einer Flaeche, deren Video noch unterwegs ist.
 *
 * Es erscheint fuer JEDE wartende Flaeche, auch fuer die mit Standbild. Ohne es
 * sieht ein Kunde eine stehende Karte und weiss nicht, ob sie so gemeint ist
 * oder ob etwas klemmt.
 *
 * Es bleibt auf dem Bildschirm gleich gross. Ein Schild, dessen Masse an der
 * Kachel haengen, ist auf einer 4000er Karte beim Herauszoomen unlesbar und
 * beim Hineinzoomen ein Plakat. Deshalb wird die Zoomstufe je Bild
 * herausgerechnet.
 *
 * @return {() => void} entfernt das Schild wieder, mehrfach aufrufbar
 */
function ladeAbzeichen(doc) {
  const P = globalThis.PIXI
  const ebene = canvas?.tiles
  if (!P?.Sprite || !P?.Texture?.WHITE || !ebene?.addChild) return () => {}
  const b = Number(doc?.width) || 0
  if (b <= 0) return () => {}

  const H = 26           // Hoehe des Schilds in Bildschirmpunkten
  const R = 15           // Durchmesser des Rings
  const RAND = 8         // Innenabstand
  const ECKE = 10        // Abstand zur Kachelecke

  const text = textTextur(P)
  const plattenB = RAND + R + 7 + text.__breite + RAND

  const behaelter = new P.Container()
  behaelter.eventMode = "none"
  behaelter.position.set((Number(doc.x) || 0) + b, Number(doc.y) || 0)

  const platte = new P.Sprite(P.Texture.WHITE)
  platte.tint = tokenZahl("--bc-bg")
  platte.alpha = 0.82
  platte.position.set(-(plattenB + ECKE), ECKE)
  platte.width = plattenB
  platte.height = H
  behaelter.addChild(platte)

  const ring = new P.Sprite(ringTextur(P))
  ring.anchor.set(0.5)
  ring.width = ring.height = R
  ring.position.set(-(plattenB + ECKE) + RAND + R / 2, ECKE + H / 2)
  behaelter.addChild(ring)

  const schrift = new P.Sprite(text)
  schrift.width = text.__breite
  schrift.height = text.__hoehe
  schrift.position.set(-(plattenB + ECKE) + RAND + R + 7, ECKE + (H - text.__hoehe) / 2)
  behaelter.addChild(schrift)

  ebene.addChild(behaelter)

  const start = Date.now()
  const schritt = () => {
    // Beim Szenenwechsel raeumt Foundry die Ebene ab und zerstoert ihre Kinder,
    // ohne dass jemand diesen Takt abmeldet. Ein Zugriff danach wirft
    // "Cannot read properties of null (reading 'scale')" bei JEDEM Bild.
    if (behaelter.destroyed) { canvas?.app?.ticker?.remove?.(schritt); return }
    // Zoomstufe herausrechnen, damit das Schild am Bildschirm gleich gross
    // bleibt. Ohne das waere es auf einer 4000er Karte kaum zu finden.
    const z = canvas?.stage?.scale?.x || 1
    behaelter.scale.set(1 / z)
    ring.rotation = ((Date.now() - start) / 900) * Math.PI * 2
  }
  canvas.app?.ticker?.add?.(schritt)
  schritt()

  let weg = false
  return () => {
    if (weg) return
    weg = true
    canvas.app?.ticker?.remove?.(schritt)
    try { behaelter.destroy({ children: true }) } catch (_) { /* Leinwand schon abgebaut */ }
  }
}

function ladeAnzeige(doc) {
  const P = globalThis.PIXI
  const ebene = canvas?.tiles
  if (!P?.Sprite || !P?.Texture?.WHITE || !ebene?.addChild) return () => {}

  const b = Number(doc?.width) || 0
  const h = Number(doc?.height) || 0
  if (b <= 0 || h <= 0) return () => {}

  const flaeche = (tint, alpha, x, y, w, hh) => {
    const s = new P.Sprite(P.Texture.WHITE)
    s.tint = tint
    s.alpha = alpha
    s.position.set(x, y)
    s.width = w
    s.height = hh
    return s
  }

  // Balkenmasse an der Flaeche, nicht in Bildpunkten: dieselbe Anzeige sitzt auf
  // einer 4000er Karte und auf einem 500er Overlay.
  const bahnB = Math.min(b * 0.34, b - 4)
  const bahnH = Math.max(4, Math.round(h * 0.012))
  const laeufer = Math.max(2, bahnB * 0.28)

  const behaelter = new P.Container()
  behaelter.eventMode = "none"
  behaelter.position.set((Number(doc.x) || 0) + b / 2, (Number(doc.y) || 0) + h / 2)
  behaelter.angle = Number(doc.rotation) || 0

  behaelter.addChild(flaeche(tokenZahl("--bc-bg"), 0.92, -b / 2, -h / 2, b, h))
  behaelter.addChild(flaeche(tokenZahl("--bc-border-control"), 0.9, -bahnB / 2, -bahnH / 2, bahnB, bahnH))
  const strich = flaeche(tokenZahl("--bc-accent"), 0.95, -bahnB / 2, -bahnH / 2, laeufer, bahnH)
  behaelter.addChild(strich)
  ebene.addChild(behaelter)

  // Der Weg des Laeufers haengt an der verstrichenen Zeit und nicht an der Zahl
  // der Bilder, sonst laeuft er auf einer schnellen Maschine schneller.
  const start = Date.now()
  const schritt = () => {
    // Siehe ladeAbzeichen: ein Szenenwechsel zerstoert den Behaelter, ohne
    // diesen Takt abzumelden.
    if (behaelter.destroyed) { canvas?.app?.ticker?.remove?.(schritt); return }
    const t = ((Date.now() - start) % 1400) / 1400
    strich.position.x = -bahnB / 2 + (bahnB - laeufer) * (t < 0.5 ? t * 2 : (1 - t) * 2)
  }
  canvas.app?.ticker?.add?.(schritt)

  let weg = false
  return () => {
    if (weg) return
    weg = true
    canvas.app?.ticker?.remove?.(schritt)
    try { behaelter.destroy({ children: true }) } catch (_) { /* Leinwand schon abgebaut */ }
  }
}

/**
 * Put the motion in, once the scene is standing.
 *
 * Deliberately after `canvasReady` and deliberately not awaited by anything: a
 * video that never arrives must cost motion, not the scene.
 */
async function fillInVideos() {
  if (!streamEnabled()) return
  const scene = canvas?.scene
  const wanted = videoTilesOf(scene)
  if (!wanted.length) return

  // Alle Hinweise VOR der Schleife, nicht in ihr. Die Videos kommen
  // nacheinander, und ein Hinweis, der erst gesetzt wird, wenn die Kachel an
  // die Reihe kommt, erscheint auf der dritten Flaeche erst, wenn die ersten
  // beiden Videos schon da sind. Gemessen am 25.08.2026 an "BM: Dragon
  // Chamber": drei Videokacheln, und die beiden ohne Standbild blieben
  // schwarz, solange das erste Video lief.
  const hinweise = new Map()
  for (const { tile } of wanted) {
    const teile = []
    // Das Schild bekommt JEDE wartende Flaeche. Auch mit Standbild sieht der
    // Kunde sonst eine stehende Karte und weiss nicht, ob sie so gemeint ist.
    teile.push(ladeAbzeichen(tile))
    // Die grosse Flaeche nur dort, wo es kein Standbild gibt und also gar nichts
    // zu sehen waere.
    if (tile?.flags?.[FLAG_SCOPE]?.[FLAG_KEY]?.partner === "") teile.push(ladeAnzeige(tile))
    hinweise.set(tile.id, () => { for (const w of teile) w() })
  }
  const alleWeg = () => { for (const weg of hinweise.values()) weg() }

  try {
    for (const { tile, url } of wanted) {
      const finde = () => canvas.tiles?.get?.(tile.id) ?? canvas.tiles?.placeables?.find(p => p.id === tile.id)
      let placeable = finde()
      if (!placeable) { hinweise.get(tile.id)?.(); continue }
      try {
        // Ohne Flaeche kein Bild. Muss VOR dem Laden passieren, damit das
        // Standbild sofort steht und nicht erst mit dem Video.
        if (!(await stelleFlaecheSicher(placeable, tile?.flags?.[FLAG_SCOPE]?.[FLAG_KEY]?.partner))) {
          console.log(`Beneos Stream | "${scene.name}": keine Zeichenflaeche fuer eine Videokachel, `
            + `das Video bleibt unsichtbar. Die Spielleitung muss die Szene einmal oeffnen.`)
          continue
        }
        // Ein Dokumentwechsel ersetzt das Placeable, also neu holen.
        placeable = finde()
        if (!placeable?.mesh) continue
        const texture = await foundry.canvas.loadTexture(url)
        if (!texture) continue
        // The scene may have been left while the video was still coming.
        if (canvas.scene?.id !== scene.id) return
        await applyVideoTexture(placeable, texture)
      } catch (err) {
        // Already counted and reported by the fetch wrapper. One quiet line here,
        // never a red message: an unreachable video is the expected outcome of a
        // bad connection, not a defect.
        console.debug(`Beneos Stream | no motion for "${scene.name}": ${String(err).slice(0, 120)}`)
      } finally {
        // Jede Flaeche gibt ihren Hinweis frei, sobald ihr eigenes Video da ist
        // oder feststeht, dass es nicht kommt.
        hinweise.get(tile.id)?.()
      }
    }
  } finally {
    // Szenenwechsel mitten im Nachladen, oder eine Kachel, die gar nicht erst
    // gezeichnet wurde: nichts darf stehenbleiben.
    alleWeg()
  }
}

// Zwei durchsichtige Bildpunkte aus dem Modul. Nur als Notnagel, wenn es zu
// einem Video kein Standbild gibt: Foundry braucht IRGENDEINEN Pfad, um
// ueberhaupt eine Zeichenflaeche zu bauen.
//
// Eine Datei und keine data-Adresse. Foundry schreibt eine data-Adresse, die in
// ein Dokument geraet, als Datei in die Welt; gemessen am 25.08.2026 entstand
// dabei `worlds/<welt>/assets/tiles/<id>-texture-src.gif`. Das Modul liegt
// ohnehin auf jeder Platte, `icons/` ist im Manifest als `skip` gefuehrt, also
// kostet dieser Pfad weder eine Anfrage noch eine Datei in der Welt.
const LEERE_FLAECHE = "modules/beneos-module/icons/beneos_blank.webp"

/**
 * Der Kachel eine Zeichenflaeche verschaffen.
 *
 * DER FEHLER, DEN DAS BEHEBT, gemessen am 25.08.2026 an "BM: Giant Turtle
 * Island Swimming": das Video lief, die Textur war gueltig und wurde laufend
 * neu hochgeladen, und auf dem Bildschirm aenderte sich ueber 28 Millionen
 * Bildpunkte hinweg NICHTS. Foundry zeichnet eine Kachel ueber ihr `mesh`, und
 * das entsteht nur, wenn im Dokument ein Bildpfad steht. Der Szenenumbau liess
 * `texture.src` leer, also gab es kein mesh, und `placeable.texture` zu setzen
 * hiess, eine Textur an ein Objekt zu haengen, das nie auf den Bildschirm kommt.
 *
 * Der Pfad, den die Flaeche bekommt, ist das Standbild. Es ist ein Bild und
 * damit fuer die Zeichenschranke ungefaehrlich; ein Video an dieser Stelle
 * waere genau das, was diese Datei verhindert.
 *
 * DER ZWEITE ANLAUF, und warum der erste falsch war.
 *
 * Zuerst stand hier `updateSource()` plus `placeable.draw()`, um die Welt nicht
 * zu beschreiben. Das hat Foundry ausserhalb seines eigenen Ablaufs gezwungen,
 * den Zustand der Kachel neu zu berechnen, und dabei stuerzte
 * `Tile#_refreshState` (foundry.mjs:119784) ab:
 *
 *     const foreground = this.layer.active && ui.controls.control.tools?.foreground.active
 *
 * Der Absturz haengt an der Werkzeugleiste, nicht an der Kachel, und er
 * wiederholte sich im Takt der Leinwand. Danach war die Kachel unbrauchbar und
 * das Intro liess sich nicht mehr starten.
 *
 * Also der Weg, den Foundry vorsieht: ein echtes `update()` auf dem Dokument.
 * Foundry zeichnet daraufhin selbst neu, in seiner eigenen Reihenfolge. Es ist
 * ein Schreibvorgang in die Welt, aber genau einer je Kachel und genau der,
 * den ein frisch installiertes Release ab jetzt ohnehin mitbringt.
 *
 * Nur die Spielleitung darf das. Ein Spieler wartet auf die Aenderung, die die
 * Spielleitung ausloest.
 */
async function stelleFlaecheSicher(placeable, standbild) {
  if (placeable?.mesh) return true
  if (!game.user?.isGM) return false
  const src = standbild || LEERE_FLAECHE
  const id = placeable.id
  try {
    await placeable.document.update({ "texture.src": src }, { diff: false })
  } catch (err) {
    console.debug(`Beneos Stream | Zeichenflaeche fehlgeschlagen: ${String(err).slice(0, 120)}`)
    return false
  }
  // Auf das Neuzeichnen warten. `update()` kommt zurueck, sobald das Dokument
  // steht; das Placeable wird danach ersetzt und sein mesh erst dann gebaut.
  // Gemessen am 25.08.2026: ohne dieses Warten bekamen zwei von vier Szenen
  // beim ALLERERSTEN Oeffnen kein Video, weil der Griff eine Wimper zu frueh kam.
  // Betrifft nur den ersten Aufruf je Kachel; danach steht der Pfad im Dokument.
  for (let i = 0; i < 60; i++) {
    const neu = canvas.tiles?.get?.(id) ?? canvas.tiles?.placeables?.find(p => p.id === id)
    if (neu?.mesh) return true
    await new Promise(r => setTimeout(r, 50))
  }
  return false
}

/**
 * Swap a loaded video texture onto a tile that is currently showing its still.
 *
 * Der Tausch geht auf das `mesh`, nicht auf das Placeable: das Placeable haelt
 * die Textur nur, gezeichnet wird das mesh.
 *
 * KEIN `refreshTexture` danach. Dieses Flag laesst Foundry die Textur aus dem
 * DOKUMENT neu holen, und dort steht das Standbild. Der Tausch waere im selben
 * Atemzug wieder zurueckgenommen.
 */
// Welche Videotextur zu welcher Kachel gehoert, fuer die Dauer einer Szene.
//
// WOZU, gemessen am 25.08.2026: Monks Active Tiles startet ein Video ueber
//   entity.update({ video }, { diff: false, playVideo: true, offset })
// Jeder Dokumentwechsel laesst Foundry die Kachel neu zeichnen, und dabei holt
// es die Textur wieder aus `texture.src`. Dort steht seit heute das Standbild.
// Das Video war damit weg, bevor der Startbefehl ueberhaupt griff, und der
// Knopf tat scheinbar nichts. Auf einer NICHT gestreamten Szene faellt das
// nicht auf, weil dort das Video selbst in `texture.src` steht.
const videoTexturen = new Map()

/**
 * Den Abspielwunsch eines Dokumentwechsels ausfuehren.
 *
 * Foundry macht das selbst in `Tile#_refreshVideo`, aber gleich in der ersten
 * Zeile steht dort
 *
 *     if ( !this.texture || !this.#unlinkedVideo ) return
 *
 * `#unlinkedVideo` setzt Foundry nur, wenn es das Videoelement SELBST angelegt
 * hat, also wenn im Dokument ein Video steht. Bei uns steht dort das Standbild,
 * folglich steigt Foundry aus und der Startbefehl verpufft.
 *
 * Genau das passiert beim Startknopf einer Intro-Szene: Monks Active Tiles ruft
 * `entity.update({video}, {playVideo: true, offset})`, Foundry zeichnet die
 * Kachel neu und spielt nichts ab.
 *
 * DER RUF AN `game.video.play` WIRD GEFANGEN (stre-T-113). Er laeuft aus einem
 * `setTimeout` im Haken `updateTile`, und niemand wartet ihn ab: eine
 * Ablehnung war unbehandelt. Die Ablehnung mangels Nutzergeste
 * (`NotAllowedError`) bleibt still; jede andere wird gemeldet. Das erste
 * Abspielen in `applyVideoTexture` ("gesture gate") verschluckt dagegen jeden
 * Fehler; das bleibt hier unberuehrt. Ueber
 * `Promise.resolve().then` faengt dasselbe `.catch` auch einen synchronen Wurf.
 * Exportiert als Naht fuer `stream-hakenfehler.test.mjs`.
 */
export function fuehreAbspielwunschAus(doc, options) {
  const placeable = doc?.object
  if (!placeable) return
  legeVideoWiederAuf(placeable)
  const el = placeable.sourceElement
  if (!(el instanceof HTMLVideoElement)) return
  const cfg = doc.video ?? {}
  const playing = options?.playVideo ?? (cfg.autoplay === true)
  const volume = Number(cfg.volume ?? 0)
  el.muted = volume <= 0
  Promise.resolve().then(() => game.video?.play?.(el, {
    playing,
    loop: cfg.loop !== false,
    offset: options?.offset,
    volume
  })).catch((e) => {
    if (e?.name === "NotAllowedError") return
    console.warn("Beneos Stream | Abspielen abgebrochen:", e)
  })
}

/** Nach jedem Neuzeichnen das Video zurueck auf die Kachel legen. */
function legeVideoWiederAuf(placeable) {
  const flag = placeable?.document?.flags?.[FLAG_SCOPE]?.[FLAG_KEY]
  if (flag?.role !== "stream-video") return
  const tex = videoTexturen.get(placeable.id)
  if (!tex || tex.baseTexture?.destroyed) return
  if (!placeable.mesh) return
  if (placeable.mesh.texture === tex) return
  placeable.texture = tex
  placeable.mesh.texture = tex
}

async function applyVideoTexture(placeable, texture) {
  const mesh = placeable.mesh
  if (!mesh) return false
  videoTexturen.set(placeable.id, texture)
  placeable.texture = texture
  mesh.texture = texture
  // The video arrives here without a Foundry event; the map sharpening
  // (scripts/canvas/beneos-map-sharpen.mjs) listens for this one.
  Hooks.callAll("beneos.streamVideoApplied", placeable)
  const source = texture.baseTexture?.resource?.source
  if (!(source instanceof HTMLVideoElement)) return true

  // Was mit dem Video geschieht, steht im Dokument und wird hier NICHT
  // entschieden.
  //
  // Bis zum 25.08.2026 stand hier `loop: true, muted: true, play()`, fuer jedes
  // Video. Gemessen ueber 51 Videokacheln der Pruefwelt sagen die Dokumente
  // etwas anderes: 44 wollen von selbst starten, 7 ausdruecklich nicht, und die
  // fuenf Intro-Sequenzen tragen Lautstaerke 1. Ein Intro wird von der
  // Spielleitung gestartet, wenn alle Spieler auf der Szene sind, ueber einen
  // Auslöser von Monks Active Tiles. Es selbst anzuwerfen nimmt ihr genau die
  // Entscheidung ab, um die es dabei geht, und das erzwungene Stummschalten
  // haette dem Intro zusaetzlich den Ton genommen.
  const cfg = placeable.document?.video ?? {}
  const loop = cfg.loop !== false
  const lautstaerke = Number(cfg.volume ?? 0)
  source.loop = loop

  if (cfg.autoplay === false) {
    // Auf dem ersten Bild stehen bleiben. Das Standbild liegt ohnehin darunter,
    // also aendert sich fuer den Betrachter nichts, bis jemand auf Start drueckt.
    try { source.pause(); source.currentTime = 0 } catch (_) { /* noch nicht bereit */ }
    return true
  }

  // Ein Ton ohne vorherige Nutzergeste wird vom Browser abgewiesen, und die
  // Abweisung nimmt das ganze Abspielen mit. Stumm nur dort, wo das Dokument
  // ohnehin keine Lautstaerke will.
  source.muted = lautstaerke <= 0
  try { await game.video?.play?.(source, { loop, volume: lautstaerke }) } catch (_) { /* gesture gate */ }
  return true
}

export function installStreamCanvas() {
  Hooks.on("canvasInit", onCanvasInit)
  // Nach jedem Neuzeichnen einer Kachel das Video zurueck auflegen, siehe
  // videoTexturen. Beide Haken, weil Foundry je nach Anlass nur einen davon
  // feuert: `drawTile` beim vollen Neuaufbau, `refreshTile` bei kleineren
  // Aenderungen.
  Hooks.on("drawTile", legeVideoWiederAuf)
  Hooks.on("refreshTile", legeVideoWiederAuf)
  // Und den Abspielwunsch ausfuehren, den Foundry bei uns nicht ausfuehrt.
  // Verzoegert, weil das Neuzeichnen der Kachel erst im naechsten Bild passiert
  // und der Griff auf `sourceElement` sonst die alte Textur trifft.
  Hooks.on("updateTile", (doc, changed, options) => {
    if (!videoTexturen.has(doc.id)) return
    if (!("playVideo" in (options || {})) && !("offset" in (options || {})) && !("video" in (changed || {}))) return
    setTimeout(() => fuehreAbspielwunschAus(doc, options), 60)
  })
  Hooks.on("canvasReady", () => {
    clearWatchdog()
    // Not awaited on purpose, see fillInVideos. Gefangen, weil vor dessen
    // innerem try synchroner Code werfen kann (stre-T-113); ohne `.catch` war
    // das eine unbehandelte Ablehnung ohne erklaerende Zeile.
    // Erst danach steht fest, ob ein Video abgewiesen wurde; bis dahin wartet
    // die allgemeine Zugangsmeldung (stre-T-166, E3).
    const fertig = aufbauEnde()
    fillInVideos().catch((e) => console.warn("Beneos Stream | Videos nachladen abgebrochen:", e)).finally(fertig)
  })
  // A draw that fails for any other reason must not leave the watchdog armed.
  Hooks.on("canvasTearDown", () => {
    clearWatchdog()
    // Die Texturen gehoeren zur abgebauten Szene und wuerden sonst auf
    // zerstoerte Objekte zeigen.
    videoTexturen.clear()
  })
}

/**
 * For the test programme: what the watchdog would currently be waiting on.
 *
 * `inFlight` zaehlte bis zum 26.08.2026 nicht laufende Abrufe, sondern Abrufe
 * mit laufendem Budget, und die beiden liefen weit auseinander: der Eintrag
 * wurde im Erfolgsfall nie entfernt, weil `release()` allein im Fehlerzweig
 * stand. Die Zahl stieg damit ueber eine Sitzung monoton an und beantwortete
 * die Frage, fuer die sie da ist, nie. Sie ist jetzt ehrlich, und `wartend`
 * daneben zeigt, was der Deckel gerade zurueckhaelt.
 */
export function drawStatus() {
  const deckel = laufendeAbrufe()
  return {
    armed: Boolean(watchdog),
    waitedMs: drawStartedAt ? Date.now() - drawStartedAt : 0,
    inFlight: inFlightCount(),
    aufDerLeitung: deckel.laufend,
    wartend: deckel.wartend,
    loading: Boolean(canvas?.loading),
  }
}
