/**
 * install-frist.mjs
 *
 * Zeitgrenzen fuer die Schritte des Szenen-Installers, die bisher ohne Frist
 * auf ein fremdes Versprechen warteten (MO-159, tick-T-172):
 *
 * - `FilePicker.upload` nach dem Abruf. Der Abruf selbst ist begrenzt (Kopf,
 *   Untaetigkeit, Gesamtfrist nach Groesse), das Schreiben auf den Server
 *   danach nicht. Ein Upload, der hinter einem Proxy nie antwortet, hielt den
 *   ganzen Lauf an, und der Kunde sah "das letzte Asset dreht sich".
 * - `Scene#createThumbnail` und `ImageHelper.createThumbnail` beim Anlegen der
 *   Vorschaubilder, nach dem letzten Asset.
 *
 * GRENZE: Keine dieser Foundry-Funktionen nimmt ein Abbruchsignal. Die Frist
 * beendet nur das WARTEN, die Arbeit selbst laeuft im Hintergrund weiter. Fuer
 * den Upload ist das harmlos: der Pruefdurchgang versucht die Datei erneut, und
 * wer zuletzt schreibt, schreibt dieselben Bytes.
 *
 * Gleiches Muster wie der Bildabruf der Kreaturen (MO-115): eine Uhr je
 * Versprechen, die nach der Frist mit einem Fehler endet, und ein `finally`,
 * das die Uhr wieder abraeumt.
 */

/** Name des Fehlers, an dem die Aufrufer eine abgelaufene Frist erkennen. */
export const FRIST_FEHLER = "TimeoutError"

/**
 * Wartet hoechstens `ms` auf `arbeit`. Laeuft die Frist ab, endet das Ergebnis
 * mit einem Fehler namens TimeoutError, dessen Text "timed out" enthaelt; so
 * ordnet auch `classifyTransferError` ihn als TIMEOUT ein.
 *
 * @param {Promise<any>} arbeit
 * @param {number} ms
 * @param {string} was  kurze Beschreibung fuer die Fehlermeldung
 */
export function mitFrist(arbeit, ms, was) {
  let uhr
  const ablauf = new Promise((_, nein) => {
    uhr = setTimeout(() => {
      const e = new Error(`${was} timed out after ${Math.round(ms / 1000)} s`)
      e.name = FRIST_FEHLER
      nein(e)
    }, ms)
  })
  return Promise.race([Promise.resolve(arbeit), ablauf]).finally(() => clearTimeout(uhr))
}

/**
 * Frist nach Dateigroesse, dieselbe Rechnung wie die Gesamtfrist des Abrufs:
 * die Zeit, die eine Datei bei der langsamsten noch abgewarteten Leitung
 * braucht, nie unter `minMs` und nie ueber `maxMs`. Ohne bekannte Groesse gilt
 * `minMs`.
 */
export function fristNachGroesse(bytes, { minMs, maxMs, rateBps }) {
  const n = Number(bytes)
  if (!Number.isFinite(n) || n <= 0) return minMs
  return Math.min(maxMs, Math.max(minMs, (n / rateBps) * 1000))
}
