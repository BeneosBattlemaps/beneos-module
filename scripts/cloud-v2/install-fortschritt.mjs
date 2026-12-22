/**
 * install-fortschritt.mjs
 *
 * MO-159 F1 (tick-T-172): Fortschritt je grosser Datei in der Statuszeile.
 *
 * Der Szenen-Installer zaehlte nur fertige Dateien. Liefen am Ende die grossen
 * Videos, stand die Zahl minutenlang bei "n-1 von n", und der Lauf sah aus wie
 * haengengeblieben. Jetzt nennt die Statuszeile die groesste laufende Datei mit
 * ihren Megabyte, beim Abruf als "x of y MB" und beim Schreiben auf den Server
 * als "Saving". Den Upload kann das Modul nicht in Bytes messen
 * (FilePicker.upload meldet nichts), deshalb dort nur Name und Groesse.
 *
 * Bis zu sechs Abrufe laufen parallel. Damit die Zeile nicht zwischen ihnen
 * springt, zeigt sie nur die groesste, und sie wechselt hoechstens im Takt.
 * Kleine Dateien zeigt sie nie: die sind fertig, bevor jemand liest.
 *
 * Die Texte kommen als Sprachschluessel mit Werten zurueck, das Formatieren
 * macht der Aufrufer mit game.i18n.format.
 */

/** Ab dieser Groesse bekommt eine Datei eine eigene Statuszeile. */
export const FORTSCHRITT_AB_BYTES = 20 * 1024 * 1024
/** Hoechstens eine neue Zeile je Takt, ausser die Datei oder ihr Schritt wechselt. */
export const FORTSCHRITT_TAKT_MS = 2000

export const FORTSCHRITT_SCHLUESSEL = Object.freeze({
  lesen: "BENEOS.Cloud.Install.FileDownloading",
  lesenOhneGesamt: "BENEOS.Cloud.Install.FileDownloadingNoTotal",
  schreiben: "BENEOS.Cloud.Install.FileSaving",
})

const MB = 1024 * 1024
const mb = (n) => Math.max(0, Math.round((Number(n) || 0) / MB))

// Die Schluessel stehen an den Aufrufstellen woertlich: nur so prueft die
// Sprachbank (tools/stream-sprachen-bench) ihre Platzhalter.
const zeile = (key, data) => ({ key, data })

/** Dateiname ohne Ordner und ohne Abfrageteil, fuer die Anzeige. */
export function anzeigeName(pfad) {
  const ohneAbfrage = String(pfad || "").split(/[?#]/)[0]
  const teil = ohneAbfrage.split("/").filter(Boolean).pop() || ohneAbfrage
  try { return decodeURIComponent(teil) } catch (_) { return teil }
}

// Die Statuszeile schneidet nach 80 Zeichen ab; lange Namen verlieren die Mitte.
const NAME_MAX = 34
const kurz = (name) => (name.length <= NAME_MAX ? name : `${name.slice(0, 17)}...${name.slice(-14)}`)

export class GrosseDateien {
  /**
   * @param {object} [p]
   * @param {() => number} [p.jetzt]  Uhr in ms, im Test gestellt
   */
  constructor({ jetzt = () => Date.now(), abBytes = FORTSCHRITT_AB_BYTES, taktMs = FORTSCHRITT_TAKT_MS } = {}) {
    this._jetzt = jetzt
    this._ab = abBytes
    this._takt = taktMs
    this._laufend = new Map()
    this._gezeigt = null      // { schluessel, art } der zuletzt gezeigten Zeile
    this._gezeigtUm = -Infinity
  }

  /**
   * Stand einer Datei melden.
   * @param {string} schluessel  eindeutig je Datei und Schritt
   * @param {{ name: string, art: "lesen"|"schreiben", bytes?: number, gesamt?: number|null }} stand
   * @returns {{ key: string, data: object } | null}  die neue Zeile, oder null
   */
  melde(schluessel, { name, art, bytes = 0, gesamt = null }) {
    const groesse = Math.max(Number(gesamt) || 0, Number(bytes) || 0)
    if (groesse < this._ab) return null
    this._laufend.set(schluessel, { name, art, bytes: Number(bytes) || 0, gesamt: Number(gesamt) > 0 ? Number(gesamt) : null, groesse })
    return this.#zeile(false)
  }

  /**
   * Eine Datei ist fertig oder abgebrochen.
   * @returns {{ key: string, data: object } | "phase" | null}
   *   die Zeile der naechsten grossen Datei, "phase", wenn keine mehr laeuft
   *   und vorher eine gezeigt war, sonst null
   */
  fertig(schluessel) {
    if (!this._laufend.delete(schluessel)) return null
    if (this._laufend.size) return this.#zeile(true)
    const warGezeigt = this._gezeigt !== null
    this._gezeigt = null
    return warGezeigt ? "phase" : null
  }

  /** Die Zeile der groessten laufenden Datei, auch ausser Takt; sonst null. */
  aktuell() {
    return this.#zeile(true)
  }

  #zeile(sofort) {
    let leit = null
    let leitSchluessel = null
    for (const [s, e] of this._laufend) {
      if (!leit || e.groesse > leit.groesse) { leit = e; leitSchluessel = s }
    }
    if (!leit) return null
    const jetzt = this._jetzt()
    const wechsel = !this._gezeigt || this._gezeigt.schluessel !== leitSchluessel || this._gezeigt.art !== leit.art
    if (!sofort && !wechsel && jetzt - this._gezeigtUm < this._takt) return null
    this._gezeigt = { schluessel: leitSchluessel, art: leit.art }
    this._gezeigtUm = jetzt
    const name = kurz(leit.name)
    if (leit.art === "schreiben") {
      return zeile("BENEOS.Cloud.Install.FileSaving", { name, total: mb(leit.gesamt ?? leit.groesse) })
    }
    if (leit.gesamt) {
      return zeile("BENEOS.Cloud.Install.FileDownloading", { name, done: mb(leit.bytes), total: mb(leit.gesamt) })
    }
    return zeile("BENEOS.Cloud.Install.FileDownloadingNoTotal", { name, done: mb(leit.bytes) })
  }
}
