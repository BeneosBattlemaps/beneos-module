/**
 * EINE SABOTAGE ALS TEXTERSETZUNG (stre-T-015).
 *
 * Stand bis hierher im Stream-Laeufer `tools/stream-sabotagen.mjs`. Seit der
 * Bench-Laeufer `tools/bench-sabotagen.mjs` dieselbe Form braucht, steht sie
 * hier, damit beide Laeufer einen Anker gleich zaehlen.
 *
 * Je Ersetzung `[datei, anker, ersatz, anzahl = 1, nr = 1]`: Der Anker muss
 * genau `anzahl` mal in der Datei stehen, ersetzt wird die Stelle `nr`. LF im
 * Anker und im Ersatz wird auf das Zeilenende der Datei umgesetzt. Anker
 * `null` legt die Datei mit dem Ersatz als Inhalt NEU an; sie darf im
 * Arbeitsbaum nicht liegen (`liegt`). Mehrere Ersetzungen an derselben Datei
 * bauen aufeinander auf.
 *
 * Rueckgabe `{ neu: Map<datei, text> }` oder `{ fehler: string }`.
 */

const LF = "\n"
const CR = "\r"

export function zeilenende(text) {
  return text.includes(CR + LF) ? CR + LF : LF
}

/**
 * @param {(datei: string) => string} lies liefert den Ausgangstext
 * @param {Array} liste die Ersetzungen
 * @param {(datei: string) => boolean} liegt ob die Datei im Arbeitsbaum liegt
 */
export function ersetze(lies, liste, liegt) {
  const neu = new Map()
  for (const [datei, rohAnker, rohErsatz, anzahl = 1, nr = 1] of liste) {
    if (rohAnker === null) {
      if (liegt(datei)) return { fehler: `${datei}: soll neu entstehen, liegt aber schon` }
      neu.set(datei, rohErsatz)
      continue
    }
    // Ein leerer Anker trifft an jeder Stelle: die Suchschleife unten fuellte
    // das Array bis zum RangeError (Slop-Audit 2026-12-03, Befund 56,
    // stre-T-880).
    if (rohAnker === "") return { fehler: `${datei}: leerer Anker` }
    // Fehlt die Zieldatei im Baum, trifft der Anker 0 mal (stre-T-880). Bis
    // hierher warf lies(), und die Bench-Bank meldete "Werkzeugfehler", den
    // die Regression nur als nicht gemessen wertete. Jeder andere Lesefehler
    // bleibt ein Wurf.
    let text
    try {
      text = neu.has(datei) ? neu.get(datei) : lies(datei)
    } catch (e) {
      if (e?.code !== "ENOENT") throw e
      return { fehler: `${datei}: Anker 0x statt ${anzahl}x (Datei fehlt)` }
    }
    const eol = zeilenende(text)
    const anker = rohAnker.split(LF).join(eol)
    const ersatz = rohErsatz.split(LF).join(eol)
    const stellen = []
    let i = text.indexOf(anker)
    while (i >= 0) { stellen.push(i); i = text.indexOf(anker, i + anker.length) }
    if (stellen.length !== anzahl) {
      return { fehler: `${datei}: Anker ${stellen.length}x statt ${anzahl}x: ${rohAnker.slice(0, 70).replace(/\n/g, "\\n")}` }
    }
    // Liegt nr ausserhalb, war `at` undefined und das Ergebnis still unsinnig;
    // eine kaputte Sabotage sah dann aus wie erkannt (Slop-Audit 2026-12-03,
    // Befund 18, stre-T-880).
    if (!Number.isInteger(nr) || nr < 1 || nr > anzahl) {
      return { fehler: `${datei}: Stelle nr ${nr} ausserhalb 1 bis ${anzahl}` }
    }
    const at = stellen[nr - 1]
    neu.set(datei, text.slice(0, at) + ersatz + text.slice(at + anker.length))
  }
  return { neu }
}

/**
 * DIE ANKER EINER GANZEN TABELLE, OHNE LAUF (MO-126).
 *
 * S352 und S353 brachen still: ein Commit aenderte die geankerte Stelle, und
 * erst der naechste volle Bankdurchlauf meldete sie als nicht pruefbar. Diese
 * Schleife fragt je Eintrag `ersetze()` und nichts sonst, damit Vorhaken und
 * Bank einen Anker gleich zaehlen. Eine Datei, die nicht lesbar ist, ist ein
 * Befund wie ein Anker mit falscher Trefferzahl.
 *
 * `eintraege` ist eine Liste von Ersetzungslisten wie oben, `nr` im Befund
 * die Stelle ab 1, also die S-Nummer der Bank.
 *
 * @returns {Array<{nr: number, fehler: string}>}
 */
export function ankerBefunde(eintraege, lies, liegt) {
  const befunde = []
  eintraege.forEach((liste, i) => {
    let r
    try {
      r = ersetze(lies, liste, liegt)
    } catch (e) {
      r = { fehler: String(e?.message || e).split("\n")[0] }
    }
    if (r.fehler) befunde.push({ nr: i + 1, fehler: r.fehler })
  })
  return befunde
}
