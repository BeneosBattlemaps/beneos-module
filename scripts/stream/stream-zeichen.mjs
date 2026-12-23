/**
 * Das Sitzungszeichen (stre-T-124 Teil M, AC-08).
 *
 * WARUM. Der Schluessel stand im Pfad jeder Toradresse. Browsereigene
 * Konsolenzeilen ("Failed to load resource ...") und die Netzwerkliste zeigen
 * jede Adresse, die der Browser laedt, und die Konsolenmaske des Moduls
 * erreicht sie nicht. Das Tor gibt seit Teil T auf `POST /zeichen` ein
 * Zeichen `z.<...>` aus, das 24 Stunden gilt und in den Raeumen dieser Datei
 * an Stelle des Schluessels steht (Worker `src/zeichen.js`).
 *
 * DIE SCHLUESSELFORM BLEIBT DIE EINZIGE FORM IM MODUL. `assetUrl`,
 * `leinwandAdresse`, Vorrat, Meldungen und alles, was in Weltdaten schreibt,
 * bleiben beim Schluessel. Das Zeichen gibt es nur an zwei Grenzen: im
 * fetch-Ersatz unmittelbar vor dem Netzabruf und in `medienAdresse()` fuer
 * Adressen, die der Browser selbst laedt. So erbt kein fremdes Flag ein
 * Zeichen, das nach 24 Stunden tot waere (Kalt-Review 17.11., Befund F1).
 * Gelangt trotzdem eines in ein Dokument, etwa ueber ein Formular, das ein
 * vorbereitetes Feld zuruecksendet, tauscht das Schreibnetz hier es vor dem
 * Schreiben zurueck.
 *
 * JEDER NUTZER HOLT SEIN EIGENES ZEICHEN, auch ein Spieler (Befund F3): der
 * Spieler laedt dieselben Adressen und liest denselben Weltschluessel.
 *
 * BESTANDSSCHUTZ. Antwortet `/zeichen` nicht (503, Netzfehler,
 * Zeitueberschreitung) oder weist das Tor ein Zeichen ab, bleibt die
 * Schluesselform. Das Tor nimmt sie unbegrenzt an. Nichts hier wirft.
 *
 * Pruefsatz: `stream-zeichen.test.mjs`, bewacht im Satz `zeichen` des
 * Sabotagelaeufers.
 */
import { MODULE_ID, SETTING, GATE_ZONE, streamKey, streamBase, streamHost, leinwandAdresse } from "./stream-settings.mjs"

/** Die Raeume, in denen das Tor ein Zeichen annimmt (Worker `ZEICHEN_RAEUME`). */
export const ZEICHEN_RAEUME = Object.freeze(["a", "c", "l", "s", "catalog", "ckatalog", "offline"])

/** Die Form des Zeichens am Tor (Worker `ZEICHEN_FORM`). */
const ZEICHEN_FORM = /^z\.[A-Za-z0-9_-]{66,130}$/

/**
 * Ein Zeichen an der Schluesselstelle, unter jedem Host und in jeder
 * Schreibweise des Trenners: `/`, JSON-maskiert `\/`, URL-kodiert `%2F`.
 * Leere Stuecke zwischen Raum und Zeichen filtert das Tor (stre-T-1467).
 * Global, also nur lokal benutzen.
 */
const zeichenImText = () => new RegExp(
  `(\\/|\\\\\\/|%2[Ff])(${ZEICHEN_RAEUME.join("|")})\\1+z\\.[A-Za-z0-9_-]{66,130}(?![A-Za-z0-9_-])`, "g")

/** Vorprobe fuer die Schreibhaken: koennte hier ein Zeichen stehen? */
const VERDACHT = /(?:\/|%2[Ff])z\./

/** Liegt der Host in der Torzone (wie `erlaubteBasis`)? */
function torHost(host) {
  const h = String(host).toLowerCase()
  return h === GATE_ZONE || h.endsWith("." + GATE_ZONE)
}

/** Laengste Gueltigkeit, die das Modul einem Zeichen glaubt (Tor: 24 h). */
const HOECHSTDAUER_MS = 48 * 60 * 60 * 1000

/** Weniger Rest als das gilt als abgelaufen: ein Abruf braucht Zeit. */
const MINDESTREST_MS = 60 * 1000
/** Fruehester naechster Abruf nach einer Abweisung oder einem Fehlschlag. */
const NEUVERSUCH_MS = 60 * 1000
/** Nach einem Fehlschlag wird es spaeter noch einmal versucht. */
const FEHLSCHLAG_WARTEN_MS = 10 * 60 * 1000

let zeitgrenzeMs = 8000
let uhr = { jetzt: () => Date.now(), setTimeout: (...a) => globalThis.setTimeout(...a), clearTimeout: (h) => globalThis.clearTimeout(h) }

/** Der Stand nur im Speicher, nie in einer Einstellung oder einem Dokument. */
let stand = null // { zeichen, bisMs, fuer }
let laufend = null
let zeitgeber = null
let letzterVersuch = -Infinity

/** Das gueltige Zeichen fuer den heutigen Schluessel, oder "". */
export function aktuellesZeichen() {
  if (!stand) return ""
  const schluessel = streamKey()
  if (!schluessel || stand.fuer !== schluessel) return ""
  if (stand.bisMs - uhr.jetzt() <= MINDESTREST_MS) return ""
  return stand.zeichen
}

function melden(neu) {
  try { globalThis.Hooks?.callAll?.("beneosStreamZeichen", Boolean(neu)) } catch (_) { /* ein Haken darf hier nichts aufhalten */ }
}

function planen(ms) {
  if (zeitgeber !== null) { try { uhr.clearTimeout(zeitgeber) } catch (_) { /* schon weg */ } }
  zeitgeber = uhr.setTimeout(() => { zeitgeber = null; return zeichenHolen() }, Math.max(MINDESTREST_MS, Math.round(ms)))
}

/**
 * Holt ein Zeichen vom Tor. Laeuft schon ein Abruf, wartet der zweite darauf.
 * Gibt das Zeichen zurueck oder "" und wirft nie.
 *
 * Erneuert wird ab der halben Restlaufzeit (Ergaenzung orch-stre-1): ein
 * 24-h-Zeichen also nach 12 Stunden. Medien, die schon im DOM stehen, laden
 * mit dem alten noch 12 Stunden weiter, und eine lange Sitzung faellt nie auf
 * einen Schlag auf den Rueckweg.
 */
export function zeichenHolen() {
  if (laufend) return laufend
  let gefragtFuer = ""
  laufend = (async () => {
    const schluessel = streamKey()
    gefragtFuer = schluessel
    const basis = streamBase().replace(/\/+$/, "")
    if (!schluessel || !basis) return ""
    letzterVersuch = uhr.jetzt()
    const abbruch = new AbortController()
    // Die Zeitgrenze laeuft auf der echten Uhr, auch im Pruefsatz: sie ist
    // Wartezeit, keine Planung.
    const grenze = globalThis.setTimeout(() => { try { abbruch.abort("timeout") } catch (_) { /* schon fertig */ } }, zeitgrenzeMs)
    try {
      const antwort = await globalThis.fetch(`${basis}/zeichen`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key: schluessel }),
        cache: "no-store",
        signal: abbruch.signal,
      })
      if (!antwort.ok) throw new Error(`status ${antwort.status}`)
      const inhalt = await antwort.json()
      const zeichen = String(inhalt?.zeichen ?? "")
      // Nach oben begrenzt (Kalt-Review 01.12.): die halbe Restlaufzeit ueber
      // 2^31 ms liesse setTimeout sofort feuern, jeder Client fragte in einer
      // Schleife.
      const bisMs = Math.min(Number(inhalt?.gueltigBis) * 1000, uhr.jetzt() + HOECHSTDAUER_MS)
      if (!ZEICHEN_FORM.test(zeichen) || !Number.isFinite(bisMs) || bisMs - uhr.jetzt() <= MINDESTREST_MS) {
        throw new Error("unlesbare Antwort")
      }
      // Waehrend des Abrufs gewechselt: dieses Zeichen gehoert zum alten. Der
      // Abschluss unten holt eines fuer den neuen.
      if (streamKey() !== schluessel) return ""
      const neu = stand?.zeichen !== zeichen
      stand = { zeichen, bisMs, fuer: schluessel }
      planen((bisMs - uhr.jetzt()) / 2)
      if (neu) melden(true)
      return zeichen
    } catch (e) {
      // Ohne Adresse und ohne Antworttext: beide koennen den Schluessel tragen.
      const grund = abbruch.signal.aborted ? "timeout" : String(e?.message ?? e).slice(0, 40)
      console.log(`Beneos Stream | Sitzungszeichen nicht erhalten (${grund}), es bleibt beim Schluessel`)
      // Ein noch gueltiges Zeichen bleibt; `aktuellesZeichen` prueft den Ablauf.
      planen(FEHLSCHLAG_WARTEN_MS)
      return aktuellesZeichen()
    } finally {
      globalThis.clearTimeout(grenze)
    }
  })().finally(() => {
    laufend = null
    // Der Schluessel wechselte waehrend des Abrufs (Kalt-Review 01.12.): der
    // Wechselhaken bekam nur dieses laufende Versprechen, also hier neu.
    // Einmal: der zweite Lauf fragt fuer den heutigen Schluessel.
    if (gefragtFuer && streamKey() && streamKey() !== gefragtFuer) void zeichenHolen()
  })
  return laufend
}

/** Wartet auf einen laufenden Abruf, ohne selbst einen zu starten. */
export async function zeichenBereit() {
  if (laufend) { try { await laufend } catch (_) { /* wirft nie, sicher ist sicher */ } }
}

/**
 * Das Tor hat ein Zeichen abgewiesen. Es gilt ab sofort nicht mehr, und ein
 * neues wird geholt, hoechstens einmal je Minute.
 */
export function zeichenVerwerfen() {
  const hatte = stand !== null
  stand = null
  if (hatte) melden(false)
  if (uhr.jetzt() - letzterVersuch >= NEUVERSUCH_MS) void zeichenHolen()
}

/** Ist diese Antwort eine Abweisung des Zeichens durch das Tor? */
export function zeichenAbgewiesen(antwort) {
  if (!antwort) return false
  if (antwort.status === 401) return true
  try { return antwort.headers?.get?.("x-beneos-denied") === "token" } catch (_) { return false }
}

/*
 * Zerlegt eine Toradresse am eigenen Host in Kopf, Raum, Stelle und Rest. Die
 * Adresse wird nicht neu gebaut, damit Kodierung, Abfrage und Anker exakt
 * bleiben.
 */
function zerlege(url) {
  if (typeof url !== "string") return null
  // Leere Stuecke vor dem Raum und vor der Stelle wie am Tor (stre-T-1467).
  const m = /^(https?:\/\/[^/?#]+\/)\/*([^/?#]+)\/+([^/?#]+)(.*)$/s.exec(url)
  if (!m || !ZEICHEN_RAEUME.includes(m[2])) return null
  let host = ""
  try { host = new URL(m[1]).host } catch (_) { return null }
  if (!host || host !== streamHost()) return null
  return { kopf: m[1], raum: m[2], stelle: m[3], rest: m[4] }
}

/**
 * Die Adresse in der Form, die ans Netz geht: mit gueltigem Zeichen das
 * Zeichen, sonst der Schluessel. Ein altes Zeichen wird das neue oder der
 * Schluessel. Fremde Hosts und andere Pfade bleiben unberuehrt. Idempotent.
 */
export function zeichenAdresse(url) {
  const t = zerlege(url)
  if (!t) return url
  const schluessel = streamKey()
  if (!schluessel) return url
  const formen = [schluessel, encodeURIComponent(schluessel)]
  if (!formen.includes(t.stelle) && !ZEICHEN_FORM.test(t.stelle)) return url
  const zeichen = aktuellesZeichen()
  const soll = zeichen || encodeURIComponent(schluessel)
  if (t.stelle === soll) return url
  return `${t.kopf}${t.raum}/${soll}${t.rest}`
}

/** Der Rueckweg nach einer Abweisung: dieselbe Adresse mit dem Schluessel. */
export function schluesselAdresse(url) {
  const t = zerlege(url)
  const schluessel = streamKey()
  if (!t || !schluessel || !ZEICHEN_FORM.test(t.stelle)) return url
  return `${t.kopf}${t.raum}/${encodeURIComponent(schluessel)}${t.rest}`
}

/** Traegt diese Adresse ein Zeichen an der Schluesselstelle? */
export function istZeichenAdresse(url) {
  const t = zerlege(url)
  return Boolean(t && ZEICHEN_FORM.test(t.stelle))
}

/** Die Adresse fuer alles, was der Browser selbst laedt. */
export function medienAdresse(src) {
  return zeichenAdresse(leinwandAdresse(src))
}

/** Jedes Zeichen im Text wird `-`, die bekannte Maskenform. */
function maskiert(text) {
  return text.replace(zeichenImText(), (_, trenner, raum) => `${trenner}${raum}${trenner}-`)
}

/**
 * Ist der GANZE Wert eine https-Toradresse mit Zeichen, dieselbe Adresse mit
 * dem Schluessel, sonst null. Der Host kommt aus dem URL-Parser, so wie der
 * Browser ihn liest, und muss mit dem Kopf der Zerlegung uebereinstimmen.
 */
function torwertMitSchluessel(text, schluessel) {
  if (!schluessel) return null
  let adresse
  try { adresse = new URL(text) } catch (_) { return null }
  if (adresse.protocol !== "https:" || adresse.username || adresse.password || !torHost(adresse.hostname)) return null
  const m = /^(https:\/\/[^/?#]+\/)\/*([^/?#]+)\/+([^/?#]+)(.*)$/s.exec(text)
  if (!m || !ZEICHEN_RAEUME.includes(m[2]) || !ZEICHEN_FORM.test(m[3])) return null
  let kopfHost = ""
  try { kopfHost = new URL(m[1]).host } catch (_) { return null }
  if (kopfHost !== adresse.host) return null
  return `${m[1]}${m[2]}/${encodeURIComponent(schluessel)}${maskiert(m[4])}`
}

/**
 * Das Schreibnetz: kein Zeichen auf die Platte, und nie der Schluessel an
 * einen fremden Host.
 *
 * DEN SCHLUESSEL GIBT ES NUR FUER EINEN GANZEN WERT, der eine https-Adresse
 * am Tor ist; das ist die Form, in der ein vorbereitetes Feld zurueckkommt
 * (fremde Flags behalten so die Schluesselform, F1). Jedes andere Vorkommen,
 * unter fremdem Host, eingebettet in HTML, Code oder eine andere Adresse,
 * wird `-`. Erst Kalt-Review, dann Nachpruefung 01.12. (beide critical): ein
 * Tausch nach dem Host im Text gab den Schluessel einmal an einen fremden
 * Host und einmal an eine fremde Adresse, in der eine Toradresse steckte.
 * Das Netz der Leinwand macht aus `/<raum>/-/` danach die schluesselfreie
 * Form wie aus jeder Toradresse.
 */
export function ohneZeichen(text) {
  if (typeof text !== "string" || !text.includes("z.")) return text
  return torwertMitSchluessel(text, streamKey()) ?? maskiert(text)
}

/** Geht ein Aenderungsobjekt tief durch und tauscht an Ort und Stelle. */
function tiefTauschen(wert, tiefe = 0) {
  if (tiefe > 40 || !wert || typeof wert !== "object") return 0
  let zahl = 0
  for (const k of Object.keys(wert)) {
    const v = wert[k]
    if (typeof v === "string") {
      const neu = ohneZeichen(v)
      if (neu !== v) { wert[k] = neu; zahl++ }
    } else if (v && typeof v === "object") {
      zahl += tiefTauschen(v, tiefe + 1)
    }
  }
  return zahl
}

/** Die Punktpfade einer Quelle, deren Wert ein Zeichen traegt; Listen ganz. */
function diffOhneZeichen(quelle, pfad = "", aus = {}, tiefe = 0) {
  if (tiefe > 40 || !quelle || typeof quelle !== "object") return aus
  for (const [k, v] of Object.entries(quelle)) {
    if (typeof v === "string") {
      const neu = ohneZeichen(v)
      if (neu !== v) aus[`${pfad}${k}`] = neu
    } else if (Array.isArray(v)) {
      if (!VERDACHT.test(JSON.stringify(v))) continue
      const kopie = JSON.parse(JSON.stringify(v))
      tiefTauschen(kopie)
      aus[`${pfad}${k}`] = kopie
    } else if (v && typeof v === "object") {
      diffOhneZeichen(v, `${pfad}${k}.`, aus, tiefe + 1)
    }
  }
  return aus
}

function enthaeltZeichen(daten) {
  try { return VERDACHT.test(JSON.stringify(daten)) } catch (_) { return false }
}

const EINSTELLUNGEN = new Set([SETTING.key, SETTING.base].map((s) => `${MODULE_ID}.${s}`))
let eingebaut = false

/**
 * Schreibnetz ueber ALLE Dokumentarten aus `CONFIG` und Abruf des Zeichens.
 *
 * Im `init`, bei jedem Nutzer und unabhaengig vom Modus: der Kern laedt bei
 * Modus aus Toradressen direkt (stre-T-102), und ein Spieler schreibt eigene
 * Dokumente. Ohne `/z.` im Text kostet jeder Schreibhaken eine
 * Teilstring-Probe.
 */
export function installZeichen() {
  if (eingebaut) return
  eingebaut = true
  const arten = Object.keys(globalThis.CONFIG ?? {}).filter((art) => globalThis.CONFIG[art]?.documentClass)
  for (const art of arten) {
    globalThis.Hooks?.on?.(`preUpdate${art}`, (_doc, aenderung) => {
      try { if (enthaeltZeichen(aenderung)) tiefTauschen(aenderung) } catch (_) { /* das Schreiben geht vor */ }
    })
    globalThis.Hooks?.on?.(`preCreate${art}`, (doc) => {
      try {
        const quelle = doc?.toObject?.()
        if (!enthaeltZeichen(quelle)) return
        const diff = diffOhneZeichen(quelle)
        if (Object.keys(diff).length) doc.updateSource(diff)
      } catch (_) { /* das Schreiben geht vor */ }
    })
  }
  // Schluessel oder Basis gewechselt: das alte Zeichen gehoert nicht mehr dazu.
  const nachWechsel = (setting) => {
    if (!EINSTELLUNGEN.has(setting?.key)) return
    stand = null
    void zeichenHolen()
  }
  globalThis.Hooks?.on?.("createSetting", nachWechsel)
  globalThis.Hooks?.on?.("updateSetting", nachWechsel)
  void zeichenHolen()
}

// ---------------------------------------------------------------- Pruefsatz

export function uhrFuerPruefsatz(ersatz) { uhr = { ...uhr, ...ersatz } }
export function zeitgrenzeFuerPruefsatz(ms) { zeitgrenzeMs = ms }
export function zeichenVerwerfenFuerPruefsatz() {
  stand = null
  letzterVersuch = -Infinity
  if (zeitgeber !== null) { try { uhr.clearTimeout(zeitgeber) } catch (_) { /* schon weg */ } zeitgeber = null }
}
