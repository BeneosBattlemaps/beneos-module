/**
 * stream-register.mjs - das Kreaturenregister schluesselfrei (stre-T-687).
 *
 * WARUM. Beta-Installationen vom 05.11. bis 15.11.2026, also vor stre-T-102,
 * schrieben in die Welt-Einstellung `beneos-json-tokenconfig` je Kreatur
 * `token` und `topDown` als Toradresse mit Schluessel. Seit T-102 schreibt der
 * Installer dort die schluesselfreie Form (`_beneosKreaturPlatzhalter` in
 * beneos_cloud.js). Dieser Lauf zieht den Altbestand auf genau diese Form nach.
 * Die Leseseite setzt beim Vorbereiten den Schluessel von heute ein
 * (`leinwandAdresse`), auch wenn der eingebrannte inzwischen getauscht ist.
 *
 * WAS ER TUT. Je Eintrag und je Feld `token` und `topDown`:
 * `schluesselfreiAdresse`. Geschrieben wird nur, was sich dadurch aendert.
 * Lokale Pfade, ein fremder oder frueherer Host und schon schluesselfreie Werte
 * bleiben. `avatar` bleibt immer (Legacy-Regel 14.4.12); traegt es doch eine
 * Toradresse, zaehlt sie als Rest.
 *
 * DER LEBENDE SPEICHER WIRD FELDWEISE GESETZT, NICHT ERSETZT (Plan-Review B4).
 * `BeneosUtility.beneosTokens` ist das Objekt, das der Installer fuellt und als
 * Ganzes zurueckschreibt. Ersetzte der Lauf das Objekt, verloere ein Eintrag,
 * den der Installer waehrend des Schreibens anlegt, seinen Platz. Deshalb
 * werden die Felder im lebenden Objekt gesetzt, und danach geht
 * `JSON.stringify` dieses Objekts in die Einstellung, wie bei jedem anderen
 * Schreiber. Gesetzt wird ein Feld nur, wenn es noch den gezaehlten alten Wert
 * traegt.
 *
 * KEINE WELTMARKE (Plan-Review B4). Die Einstellung hat kein `onChange`; ein
 * zweiter GM-Client behaelt seinen Speicher und schreibt ihn beim naechsten
 * Installieren ganz zurueck. Eine Marke "erledigt" liesse diesen Rueckfall fuer
 * immer stehen. Der Zaehllauf laeuft darum bei jedem GM-Start mit Schluessel;
 * er braucht kein Netz, und den Weltriegel nimmt er nur bei Fund.
 *
 * Die Zaehlzeile nennt nur Zahlen. Kein Fehlertext, keine Adresse: beides kann
 * den Schluessel tragen. Pruefsatz: `stream-register.test.mjs`.
 */
import { MODULE_ID, streamKey, schluesselStellen, schluesselfreiAdresse,
         nachzugRiegelNehmen, nachzugRiegelLoesen, RUECKLAUF_ZWECK } from "./stream-settings.mjs"

const REGISTER = "beneos-json-tokenconfig"
const FELDER = ["token", "topDown"]

function bu() {
  return globalThis.BeneosUtility ?? globalThis.game?.beneos?.BeneosUtility
}

/** Das lebende Register: der Speicher vor der Einstellung. null, wenn keins lesbar ist. */
function registerLebend() {
  const roh = bu()?.beneosTokens
  if (roh && typeof roh === "object") return roh
  try {
    const text = game.settings.get(MODULE_ID, REGISTER)
    const wert = (typeof text === "string" && text) ? JSON.parse(text) : null
    return (wert && typeof wert === "object") ? wert : null
  } catch (_e) {
    return null
  }
}

/**
 * Eintraege, die in der Einstellung stehen, aber nicht im lebenden Speicher.
 *
 * Ein zweiter GM kann installiert haben, nachdem dieser Client sein Register
 * geladen hat. Der Lauf schreibt den ganzen Speicher; ohne diesen Schritt
 * loeschte er dessen Eintrag (Kalt-Review RG-24, W1). Uebernommen wird in das
 * vorhandene Objekt, damit der Installer weiter in dasselbe schreibt (B4), und
 * schluesselfrei, damit das Schreiben keinen Schluessel zurueckbringt. Ist die
 * Einstellung nicht lesbar, bleibt es beim Speicher.
 */
function uebernehmeFremde(lebend) {
  let gespeichert = null
  try {
    const text = game.settings.get(MODULE_ID, REGISTER)
    gespeichert = (typeof text === "string" && text) ? JSON.parse(text) : null
  } catch (_e) {
    return
  }
  if (!gespeichert || typeof gespeichert !== "object") return
  for (const [id, eintrag] of Object.entries(gespeichert)) {
    if (id in lebend || !eintrag || typeof eintrag !== "object") continue
    const frei = { ...eintrag }
    for (const feld of FELDER) {
      if (typeof frei[feld] === "string") frei[feld] = schluesselfreiAdresse(frei[feld])
    }
    lebend[id] = frei
  }
}

/** Was umzuschreiben ist, und wie viele Schluesselstellen danach stehen bleiben. */
function zaehlen(register) {
  const treffer = []
  let rest = 0
  for (const [id, eintrag] of Object.entries(register)) {
    if (!eintrag || typeof eintrag !== "object") continue
    const nachher = { ...eintrag }
    for (const feld of FELDER) {
      const alt = eintrag[feld]
      if (typeof alt !== "string") continue
      const neu = schluesselfreiAdresse(alt)
      if (neu !== alt) {
        treffer.push({ id, feld, alt, neu })
        nachher[feld] = neu
      }
    }
    rest += schluesselStellen(JSON.stringify(nachher))
  }
  return { treffer, rest }
}

/**
 * Der Lauf. Nur fuer die Spielleitung, nur mit Schluessel.
 *
 * @param {{trocken?: boolean}} optionen trocken: nur zaehlen, nichts schreiben
 * @returns {Promise<{felder:number, rest:number, fehler:number, trocken:boolean, grund:string}>}
 */
export async function registerUmstellen({ trocken = false } = {}) {
  const bericht = { felder: 0, rest: 0, fehler: 0, trocken, grund: "" }
  if (!globalThis.game?.user?.isGM) { bericht.grund = "kein gm"; return bericht }
  if (!streamKey()) { bericht.grund = "ohne schluessel"; return bericht }

  const register = registerLebend()
  if (!register) {
    bericht.grund = "kein register"
  } else {
    const vorab = zaehlen(register)
    bericht.rest = vorab.rest
    if (trocken) {
      bericht.felder = vorab.treffer.length
    } else if (vorab.treffer.length) {
      const marke = await nachzugRiegelNehmen(RUECKLAUF_ZWECK)
      if (!marke) { bericht.grund = "riegel"; return bericht }
      try {
        const lebend = registerLebend()
        let gesetzt = 0
        for (const t of vorab.treffer) {
          const eintrag = lebend?.[t.id]
          if (eintrag && eintrag[t.feld] === t.alt) { eintrag[t.feld] = t.neu; gesetzt++ }
        }
        if (gesetzt) {
          uebernehmeFremde(lebend)
          await game.settings.set(MODULE_ID, REGISTER, JSON.stringify(lebend))
          bericht.felder = gesetzt
        }
      } catch (_e) {
        // Ohne Fehlertext: der kann eine Adresse mit Schluessel tragen.
        bericht.fehler++
        console.warn("Beneos Stream | Register nicht geschrieben")
      } finally {
        await nachzugRiegelLoesen(marke)
      }
    }
    bericht.grund = "gelaufen"
  }
  console.log(`Beneos Stream | Register${trocken ? " (trocken)" : ""}: ${bericht.felder} Felder `
    + `schluesselfrei, ${bericht.rest} Stellen belassen, ${bericht.fehler} Fehler`)
  return bericht
}
