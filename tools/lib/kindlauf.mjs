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

import { execFile, spawn } from "node:child_process"
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

export const ZEITGRENZE_MS = 120000

/**
 * EIN EIGENES TEMP JE SATZLAUF (MO-132). An der Zeitgrenze beendet `toete` das
 * Kind, unter Windows per TerminateProcess, unter POSIX per SIGKILL an die
 * Gruppe: kein `process.on("exit")` des Satzes laeuft mehr. Ein Satz, der seine
 * Wegwerf-Repos dort abraeumt, liess sie bei jeder Toetung liegen (gemessen
 * 04.12.2026: 545 `wachen-repo-*`, bis zu 12 je getoetetem Lauf; ein sauber
 * beendeter Lauf liess keines liegen). Darum bekommt jedes Kind ein eigenes
 * `kindlauf-temp-*` als TEMP, TMP und TMPDIR, und `fahreKind` raeumt es nach
 * jedem Ende ab, auch nach einer Toetung. Kein Satz muss dafuer etwas aendern.
 */
export const KIND_TEMP_PRAEFIX = "kindlauf-temp-"

/**
 * BESITZERMARKE UND NACHLESE (MO-132). Wird der Laeufer selbst getoetet (Ende
 * einer Werkzeugfrist, Ende einer Sitzung), laeuft auch sein eigener Abbruch
 * nicht, und Kopien und Kind-Temps bleiben liegen. Neben jedem solchen Ordner
 * liegt deshalb `<ordner>.besitzer` mit der PID des Laeufers. `nachlese`
 * raeumt beim naechsten Start nur Ordner ab, deren Marke eine tote PID nennt.
 * Ohne Marke, mit unlesbarer Marke oder mit lebender PID bleibt alles stehen:
 * fremde Reste fasst sie nie an. Eine wiederverwendete PID gilt als lebend,
 * der Ordner bleibt dann stehen; die Gegenrichtung, eine lebende PID fuer tot
 * zu halten, gibt es nicht. `start` steht nur zur Auskunft in der Marke.
 */
const MARKE = ".besitzer"

/** Legt neben `pfad` die Besitzermarke dieses Prozesses ab. */
export function markiere(pfad) {
  writeFileSync(`${pfad}${MARKE}`, JSON.stringify({ pid: process.pid, start: Math.round(Date.now() - process.uptime() * 1000) }))
}

/**
 * Raeumt `pfad` und seine Marke ab. Liefert null oder den Fehlercode, wenn der
 * Ordner liegen blieb (EBUSY, solange ein verwaister Enkel ihn haelt); die
 * Marke bleibt dann, damit eine spaetere Nachlese ihn findet.
 */
export function raeume(pfad, versuche = 10) {
  try {
    rmSync(pfad, { recursive: true, force: true, maxRetries: versuche, retryDelay: 200 })
  } catch (e) {
    // Windows meldet EBUSY auch fuer ein Verzeichnis, das nur noch zum
    // Loeschen vorgemerkt ist; zaehlt nur, was danach wirklich liegt.
    if (existsSync(pfad)) return String(e?.code ?? e)
  }
  try { rmSync(`${pfad}${MARKE}`, { force: true }) } catch { /* bleibt fuer die Nachlese */ }
  return null
}

function lebt(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    // EPERM: der Prozess lebt, gehoert nur einem anderen Benutzer.
    return e?.code === "EPERM"
  }
}

/**
 * Ab diesem Alter eines Kindes erfasst `toete` unter Windows seinen ganzen Baum.
 * Ein juengeres Kind hat kaum Nachkommen; dafuer jede Toetung 3 bis 5 s fuer
 * die Prozessliste zu zahlen, machte die 1-ms-Proben von kindlauf.test um ein
 * Vielfaches langsamer. Bleibt dort doch ein Rest, findet ihn die Nachlese.
 */
const BAUM_AB_MS = 2000
/** Laenger darf die Baumerfassung nicht dauern; danach endet nur die Wurzel. */
const BAUM_HALT_MS = 30000

/**
 * Beendet ein Kind SAMT seinen Nachkommen (MO-132). Unter POSIX laeuft das Kind
 * in einer eigenen Prozessgruppe (`detached`), SIGKILL an die Gruppe nimmt alle.
 * Unter Windows sterben Kinder der Wurzel ueber das Job-Objekt von libuv mit;
 * was daraus ausbricht (gemessen: `ping` unter `cmd`, `sleep 20` und
 * `bash tools/wache.sh` unter einem Haken), laeuft als Waise weiter und haelt
 * das Kind-Temp offen (EBUSY in 13 von 50 getoeteten wachen-Sabotagen). Die
 * Elternkette einer Waise reisst nach dem Tod der Wurzel ab; darum erfasst
 * BAUM_PS den Baum, SOLANGE die Wurzel lebt, und beendet ihn in Runden, bis
 * keine Runde mehr ein Kind eines erfassten Prozesses findet. Die Wurzel selbst
 * kann waehrenddessen keine fremde PID sein: Node haelt ihren Handle offen.
 * Liefert ein Versprechen, das nach dem Ende erfuellt ist.
 */
export function toete(kind, { alterMs = 0 } = {}) {
  if (!kind?.pid || kind.exitCode !== null || kind.signalCode !== null) return Promise.resolve()
  if (process.platform !== "win32") {
    try { process.kill(-kind.pid, "SIGKILL") } catch { /* Gruppe schon weg */ }
    kind.kill()
    return Promise.resolve()
  }
  if (alterMs < BAUM_AB_MS) {
    kind.kill()
    return Promise.resolve()
  }
  return new Promise((fertig) => {
    const ps = spawn("powershell", ["-NoProfile", "-NonInteractive", "-Command", BAUM_PS(kind.pid)],
      // Ausserhalb des Repos und ohne GIT_DIR (im Haken gesetzt): die
      // Lesemenge-Spur werte sonst jeden Satz mit Toetung als unbestimmt
      // (Fremdprozess im Repo). PowerShell liest kein Repo.
      { cwd: tmpdir(), env: ohneGit(), stdio: "ignore", windowsHide: true })
    // Haengt WMI oder PowerShell, darf die Frist nicht selbst haengen.
    const halt = setTimeout(() => { ps.kill(); ende() }, BAUM_HALT_MS)
    let fertigGemeldet = false
    function ende() {
      if (fertigGemeldet) return
      fertigGemeldet = true
      clearTimeout(halt)
      // Rueckfall fuer den Fall, dass BAUM_PS die Wurzel nicht traf.
      kind.kill()
      fertig()
    }
    ps.once("exit", ende)
    ps.once("error", ende)
  })
}

/**
 * Der Baum ab der lebenden Wurzel: nur Prozesse, die nach ihr entstanden, so
 * zieht eine wiederverwendete PID keinen Aelteren hinein. Endet die Wurzel vor
 * der ersten Abfrage, gibt es keine sichere Startzeit, und das Skript tut nichts.
 */
/** Die eigene Umgebung ohne GIT_*-Variablen. */
export const ohneGit = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)))

const BAUM_PS = (wurzelPid) => [
  `$baum = @{ ${wurzelPid} = $true }`,
  `$wurzel = Get-CimInstance Win32_Process -Filter "ProcessId=${wurzelPid}"`,
  "if (-not $wurzel) { exit }",
  "$ab = $wurzel.CreationDate",
  "for ($runde = 0; $runde -lt 8; $runde++) {",
  "  $alle = @(Get-CimInstance Win32_Process)",
  "  do { $mehr = $false; foreach ($p in $alle) {",
  "    if ($baum[[int]$p.ParentProcessId] -and -not $baum[[int]$p.ProcessId] -and $p.CreationDate -ge $ab) {",
  "      $baum[[int]$p.ProcessId] = $true; $mehr = $true } } } while ($mehr)",
  "  $lebend = @($alle | Where-Object { $baum[[int]$_.ProcessId] -and $_.CreationDate -ge $ab })",
  "  if ($lebend.Count -eq 0) { break }",
  "  foreach ($p in $lebend) { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue }",
  "}",
].join("\n")

/**
 * POSIX (MO-132): ein Kind in eigener Gruppe erreicht Strg+C, SIGTERM und
 * SIGHUP des Terminals nicht mehr. Ohne Handler stirbt dann nur der Laeufer,
 * und ein haengendes Kind liefe mit seiner Gruppe unbegrenzt weiter. Darum
 * beendet dieser Handler alle laufenden Kinder; hat sonst niemand das Signal
 * belegt, gibt er es danach an den Prozess zurueck, der dann endet wie zuvor.
 */
const LEBENDE = new Set()
let signaleGesichert = false
function sichereSignale() {
  if (signaleGesichert || process.platform === "win32") return
  signaleGesichert = true
  for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) {
    const handler = () => {
      for (const k of LEBENDE) toete(k)
      if (process.listenerCount(sig) === 1) {
        process.removeListener(sig, handler)
        process.kill(process.pid, sig)
      }
    }
    process.on(sig, handler)
  }
}

/**
 * Dauer aller Laeufe eines Satzes als eine Zeile (MO-132): die Grundlage, um
 * eine Zeitgrenze aus Messung statt aus Vermutung zu setzen. Getoetete Laeufe
 * zaehlen mit ihrer Dauer bis zur Toetung und werden eigens genannt.
 */
export function dauerZeile(laeufe) {
  if (!laeufe || laeufe.length === 0) return null
  const ms = laeufe.map((r) => r.ms).sort((a, b) => a - b)
  const mitte = ms.length % 2 ? ms[(ms.length - 1) / 2] : (ms[ms.length / 2 - 1] + ms[ms.length / 2]) / 2
  const s = (x) => `${(x / 1000).toFixed(1)} s`
  const tot = laeufe.filter((r) => r.getoetet).length
  return `Dauer max ${s(ms[ms.length - 1])}, Median ${s(mitte)}, ${ms.length} Laeufe${tot ? `, ${tot} getoetet` : ""}`
}

/** Raeumt unter `wurzel` jeden markierten Ordner eines toten Besitzers ab; liefert die abgeraeumten Pfade. */
export function nachlese(wurzel = tmpdir()) {
  const weg = []
  let namen
  try { namen = readdirSync(wurzel) } catch { return weg }
  for (const name of namen) {
    if (!name.endsWith(MARKE)) continue
    let pid
    try { pid = JSON.parse(readFileSync(join(wurzel, name), "utf8")).pid } catch { continue }
    if (!Number.isInteger(pid) || pid < 1 || lebt(pid)) continue
    const ordner = join(wurzel, name.slice(0, -MARKE.length))
    const da = existsSync(ordner)
    if (raeume(ordner) === null && da) weg.push(ordner)
  }
  return weg
}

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
 * option: setTimeout fires at 0 or NaN after 1 ms and would kill every run at
 * once.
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
    // MO-132: eigenes Temp, abgeraeumt nach jedem Ende, auch nach einer Toetung.
    const eigen = mkdtempSync(join(tmpdir(), KIND_TEMP_PRAEFIX))
    markiere(eigen)
    // Die Zeitgrenze fuehrt ein eigener Zeitgeber, nicht `timeout` von
    // execFile: der toetete nur das Kind, nicht seine Nachkommen (toete).
    let abgelaufen = false
    let baumTot = null
    sichereSignale()
    const kind = execFile(process.execPath, ["--no-warnings", datei, ...args],
      { cwd: verzeichnis, maxBuffer: puffer, detached: process.platform !== "win32",
        env: { ...process.env, ...(env ?? {}), TEMP: eigen, TMP: eigen, TMPDIR: eigen } },
      async (fehler, stdout, stderr) => {
        // Die Dauer endet mit dem Kind, nicht mit dem Aufraeumen danach.
        const ms = Date.now() - t0
        clearTimeout(uhr)
        kinder?.delete(kind)
        LEBENDE.delete(kind)
        // Erst wenn der Baum tot ist, gibt das Temp nach.
        if (baumTot) await baumTot
        const tempRest = raeume(eigen)
        if (tempRest) console.log(`REST nicht abgeraeumt: ${eigen} (${tempRest})`)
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
        // Getoetet ist ein Kind an der Zeitgrenze (eigener Zeitgeber, MO-132)
        // und bei Ausgabe ueber `maxBuffer`; dort beendet Node es selbst,
        // `fehler.killed` ist undefined, nur `kind.killed` ist wahr (gemessen
        // im Kalt-Review). Beides ist eine Toetung: was der Prozess bis dahin
        // druckte, ist kein Ergebnis.
        const getoetet = Boolean(abgelaufen || fehler?.killed || kind.killed)
        const signal = fehler?.signal ?? kind.signalCode ?? null
        // Ein Textcode (ERR_CHILD_PROCESS_STDIO_MAXBUFFER, ENOENT) nennt den
        // Grund, den stderr dann nicht traegt.
        const grund = typeof fehler?.code === "string" ? fehler.code : null
        ok({
          rc: fehler ? (typeof fehler.code === "number" ? fehler.code : 1) : 0,
          rot, gruen, doppelt,
          ms,
          signal,
          getoetet,
          grund,
          tempRest,
          stderr: kappe(maskiere(stderr).split(/\r?\n/).filter((z) => z.trim())),
          ausgabe: maskiere(stdout).split(/\r?\n/).filter((z) => z.trim()),
        })
      })
    kinder?.add(kind)
    LEBENDE.add(kind)
    const uhr = setTimeout(() => {
      abgelaufen = true
      baumTot = toete(kind, { alterMs: Date.now() - t0 })
    }, zeitgrenze)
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
