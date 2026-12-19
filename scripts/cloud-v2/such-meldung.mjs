/**
 * Wann das Cloud-Fenster eine Suche als search_query meldet (MO-206).
 *
 * Bis MO-206 ging jede Eingabe nach 300 ms Ruhe hinaus, auch "a" und "go",
 * und jede Taste ohne Textaenderung (Pfeile, Shift) meldete dieselbe Suche
 * erneut, jedes Mal mit neuer Kennung. Die Auswertung im Lake (lake-T-253)
 * sah damit Tippzwischenstaende statt Suchen.
 *
 * Die Regel:
 *   - gemeldet wird ab SUCHE_MIN_ZEICHEN Zeichen, gezaehlt ohne Leerraum an
 *     den Raendern, oder auf Enter, dort auch kuerzer;
 *   - eine leere Eingabe wird nie gemeldet;
 *   - dieselbe Suche wie die zuletzt gemeldete wird nicht noch einmal gemeldet;
 *   - eine geaenderte Eingabe, die nicht gemeldet wird, laesst die alte Suche
 *     verfallen (`vergessen`): die sichtbare Liste gehoert dann nicht mehr zu
 *     ihr, und ein spaeterer Install soll nicht an ihrer Kennung haengen.
 *
 * Rein, ohne DOM und ohne Foundry. Bewacht von such-meldung.test.mjs.
 */

export const SUCHE_MIN_ZEICHEN = 3

/**
 * @param {{ text?: string, perEnter?: boolean, zuletzt?: string }} eingabe
 *   text      der Inhalt des Suchfelds
 *   perEnter  der Lauf kam von Enter
 *   zuletzt   die zuletzt gemeldete Suche, bereits getrimmt
 * @returns {{ melden: boolean, vergessen: boolean, text: string }}
 *   text ist die getrimmte Eingabe; sie wird nach einer Meldung zu `zuletzt`.
 */
export function suchmeldung({ text, perEnter = false, zuletzt = "" } = {}) {
  const t = String(text ?? "").trim()
  const melden = t !== "" && t !== zuletzt && (perEnter || t.length >= SUCHE_MIN_ZEICHEN)
  const vergessen = t !== zuletzt && !melden
  return { melden, vergessen, text: t }
}
