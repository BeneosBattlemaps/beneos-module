/**
 * EIN SATZPROZESS UND SEIN AUSGANG (stre-T-126).
 *
 * Bis zu diesem Stand stand dieser Lauf als `fahre()` im Sabotagelaeufer und
 * setzte `rc: fehler.code ?? 1`. stderr ging verloren. Ein echter Absturz und
 * eine Toetung an der Zeitgrenze sahen damit gleich aus ("rc 1 ohne rote
 * Probe"), und keiner von beiden erklaerte sich. Gemeldet von work-stre-2 an
 * einem Volllauf (S807 hakenfehler); nachgestellt in 17 Vollaeufen und
 * 24-fach parallel nicht. Der ganze gemeldete Lauf dauerte 76,2 s, eine
 * Toetung an der Zeitgrenze von 120 s war also ausgeschlossen: es war ein
 * Abbruch, gefahren auf einem Baum mitten im Merge, nicht committet.
 *
 * Jetzt liefert der Lauf, was der Prozess gesagt hat, und `einordnen` macht
 * daraus genau eine von vier Arten:
 *
 *   sauber      rc 0, keine rote Probe
 *   rot         mindestens eine rote Probe (der erwartete Ausgang einer
 *               wirksamen Sabotage)
 *   absturz     rc ungleich 0 ohne rote Probe, nicht getoetet
 *   zeitgrenze  von Node getoetet, an der Zeitgrenze oder bei Ausgabe ueber
 *               `maxBuffer`. Geht allem anderen vor: was ein getoeteter
 *               Prozess noch gedruckt hat, ist kein Ergebnis.
 *
 * Geprueft in `tools/lib/kindlauf.test.mjs`.
 *
 * ANDERE AUSGABEFORMEN (stre-T-015). Die Benches unter `tools/*-bench`
 * melden nicht alle wie die Stream-Saetze: zwei schreiben `  FAIL `, zwei
 * nur einen Ausgang mit `ROT:` auf stderr, und einer braucht ein Argument.
 * Fuer `tools/bench-sabotagen.mjs` nimmt `fahreKind` deshalb die Praefixe
 * fuer rote und gruene Zeilen und die Argumente des Skripts, und gibt stdout
 * als `ausgabe` mit. Die Vorgaben sind der Stand davor; fuer den
 * Stream-Laeufer aendert sich nichts.
 */

import { execFile } from "node:child_process"

export const ZEITGRENZE_MS = 120000

/**
 * LIMITS PER SET (MO-099). The keys are set names of `tools/stream-sabotagen.mjs`.
 * Every other set gets `ZEITGRENZE_MS`.
 *   doppelwache     runs the pre-commit hook ten times, at most two at once,
 *                   with stubs instead of the stream sets. Measured 204 s
 *                   alone, 459 s next to a second run, more under four
 *                   parallel copies (at 600 s three sabotages hit the limit).
 *   vorpush         pushes for real in every case and was just above the
 *                   default after the cold review of stre-T-028; more under load.
 *   betreffkennung  makes real commits in throwaway repositories. Its base run
 *                   took more than 120 s under load and ended the whole set as
 *                   not checkable; with 600000 it was green (MO-099).
 *   lesemenge       builds throwaway repositories and runs the commit-msg hook
 *                   in them. Measured 119 s while the G10 part was skipped
 *                   (hub not found after the move from J: to C:), 158 s with
 *                   the G10 part back and the missing-tool cases (MO-101),
 *                   both on a machine with slow process start (about 1 s).
 * Without `--zeitgrenze` the sabotage runs of a set keep the same limit, they
 * do the same work as its base run. Read only through `grundGrenze` and
 * `laufGrenze`.
 */
const GRENZE_SATZ = Object.freeze({ doppelwache: 1500000, vorpush: 600000, betreffkennung: 600000, lesemenge: 600000 })

/**
 * A raw option value as whole milliseconds from 1, or a RangeError naming the
 * option: execFile sets no timer at 0 and throws on NaN or a fraction only
 * inside the first run.
 */
function millisekunden(roh, schalter) {
  const ms = Number(roh)
  if (!Number.isInteger(ms) || ms < 1) throw new RangeError(`${schalter} needs whole milliseconds from 1, got "${roh}"`)
  return ms
}

/**
 * Limit of the base run of a set, the run without sabotage. It ignores
 * `--zeitgrenze` on purpose: `--zeitgrenze 1` must kill a sabotage run, not
 * the base run, or the path that reports a kill with an S number never runs.
 * `roh` is the raw value of `--grundgrenze` or null (stre-T-799): only an
 * explicit value changes the base limit, for a set whose base run outgrows its
 * table entry under load (lesemenge took about 19 min). Without it the table
 * stays in force.
 */
export function grundGrenze(satz, roh = null) {
  if (roh != null) return millisekunden(roh, "--grundgrenze")
  return Object.hasOwn(GRENZE_SATZ, satz) ? GRENZE_SATZ[satz] : ZEITGRENZE_MS
}

/**
 * Limit of a sabotage run. `roh` is the raw value of `--zeitgrenze` or null;
 * an explicit value wins, otherwise the set keeps its base limit from the
 * table (never the one from `--grundgrenze`).
 */
export function laufGrenze(satz, roh) {
  if (roh == null) return grundGrenze(satz)
  return millisekunden(roh, "--zeitgrenze")
}

export const ROT_PRAEFIXE = ["  ROT  "]
export const OK_PRAEFIXE = ["  ok   "]
const STDERR_ZEILEN = 12

/**
 * Ein Schluessel geht nie unmaskiert in eine Ausgabe des Laeufers: weder aus
 * stderr noch aus einem Proben- oder Zielnamen. Zwei Regeln, weil das Tor
 * (`validKey`) kein Praefix verlangt, die Attrappen der Saetze aber `pk_`
 * tragen:
 *   - jedes `pk_` mit mindestens vier Zeichen aus `[A-Za-z0-9_-]`,
 *   - das Pfadstueck nach einem Raumbuchstaben (`/a/<schluessel>/`), 16 bis
 *     64 Zeichen, wie die Konsolenmaske des Moduls (`ohneSchluesselImText`).
 * Zu viel zu maskieren ist hier harmlos, zu wenig nicht.
 */
export function maskiere(text) {
  return String(text)
    .replace(/pk_[A-Za-z0-9_-]{4,}/g, "<KEY>")
    .replace(/\/([a-z])\/[A-Za-z0-9_-]{16,64}(?=\/)/g, "/$1/<KEY>")
}

/**
 * Behaelt bei mehr als `STDERR_ZEILEN` Zeilen die ersten zwei und das Ende:
 * Der Stapel eines Absturzes steht unten, Modulwarnungen stehen oben.
 */
function kappe(zeilen) {
  if (zeilen.length <= STDERR_ZEILEN) return zeilen
  return [...zeilen.slice(0, 2), ...zeilen.slice(2 - STDERR_ZEILEN)]
}

/**
 * Faehrt `datei` mit dem eigenen Node in `verzeichnis`.
 * @param {Set} [kinder] wird gefuehrt, damit ein Abbruch laufende Prozesse
 *   beenden kann.
 * @param {string[]} [rotPraefixe] Zeilenanfaenge einer roten Probe.
 * @param {string[]} [okPraefixe] Zeilenanfaenge einer gruenen Probe.
 * @param {string[]} [args] Argumente hinter dem Skript.
 * @param {object} [env] Zusaetzliche Umgebungsvariablen fuer das Kind, ueber
 *   die eigene Umgebung gelegt (stre-T-019).
 * @returns {Promise<{rc:number, rot:Set<string>, gruen:Set<string>,
 *   doppelt:Set<string>, ms:number, signal:string|null, getoetet:boolean,
 *   stderr:string[], ausgabe:string[]}>}
 */
export function fahreKind(verzeichnis, datei, {
  zeitgrenze = ZEITGRENZE_MS, kinder = null, puffer = 16 * 1024 * 1024,
  rotPraefixe = ROT_PRAEFIXE, okPraefixe = OK_PRAEFIXE, args = [], env = null,
} = {}) {
  // Der Name ist der Rest der Zeile hinter dem ersten passenden Praefix.
  const nach = (z, praefixe) => {
    const p = praefixe.find((x) => z.startsWith(x))
    return p === undefined ? null : z.slice(p.length).trim()
  }
  return new Promise((ok) => {
    const t0 = Date.now()
    const kind = execFile(process.execPath, ["--no-warnings", datei, ...args],
      { cwd: verzeichnis, timeout: zeitgrenze, maxBuffer: puffer,
        ...(env ? { env: { ...process.env, ...env } } : {}) },
      (fehler, stdout, stderr) => {
        kinder?.delete(kind)
        const rot = new Set()
        const gruen = new Set()
        const doppelt = new Set()
        const zeilen = String(stdout).split("\n")
        for (const z of zeilen) {
          const r = nach(z, rotPraefixe)
          if (r !== null) rot.add(r)
          const n = nach(z, okPraefixe)
          if (n !== null) {
            if (gruen.has(n)) doppelt.add(n)
            gruen.add(n)
          }
        }
        // Node beendet das Kind selbst an der Zeitgrenze UND bei Ausgabe ueber
        // `maxBuffer`. Im zweiten Fall ist `fehler.killed` undefined, nur
        // `kind.killed` ist wahr (gemessen im Kalt-Review). Beides ist eine
        // Toetung: was der Prozess bis dahin druckte, ist kein Ergebnis.
        const getoetet = Boolean(fehler?.killed || kind.killed)
        const signal = fehler?.signal ?? kind.signalCode ?? null
        // Ein Textcode (ERR_CHILD_PROCESS_STDIO_MAXBUFFER, ENOENT) nennt den
        // Grund, den stderr dann nicht traegt.
        const grund = typeof fehler?.code === "string" ? fehler.code : null
        ok({
          rc: fehler ? (typeof fehler.code === "number" ? fehler.code : 1) : 0,
          rot, gruen, doppelt,
          ms: Date.now() - t0,
          signal,
          getoetet,
          grund,
          stderr: kappe(maskiere(stderr).split(/\r?\n/).filter((z) => z.trim())),
          ausgabe: maskiere(stdout).split(/\r?\n/).filter((z) => z.trim()),
        })
      })
    kinder?.add(kind)
  })
}

/** Genau eine Art je Ausgang, siehe Kopf. */
export function einordnen(r) {
  if (r.getoetet) return "zeitgrenze"
  if (r.rot && r.rot.size > 0) return "rot"
  if (r.rc !== 0) return "absturz"
  return "sauber"
}

/** Eine Zeile fuer die Ausgabe des Laeufers, ohne Schluessel. */
export function erklaere(r, zeitgrenze = ZEITGRENZE_MS) {
  const dauer = `${(r.ms / 1000).toFixed(1)} s`
  if (r.getoetet) {
    // Das Signal ist nur ein Hinweis: unter Windows kommt auch `null`.
    const sig = `Signal ${r.signal ?? "keins"}`
    if (r.grund) return `getoetet (${r.grund}) nach ${dauer}, ${sig}`
    return `Zeitgrenze ${zeitgrenze} ms nach ${dauer}, ${sig}`
  }
  const err = r.stderr.length ? `, stderr: ${r.stderr.join(" | ")}` : ", stderr leer"
  const grund = r.grund ? ` (${r.grund})` : ""
  return `rc ${r.rc}${grund} nach ${dauer}${err}`
}
