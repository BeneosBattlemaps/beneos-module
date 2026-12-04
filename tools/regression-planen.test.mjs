/**
 * DER NACHTLAUF FAEHRT DIE FASSUNG, DIE ER GERADE AUSGECHECKT HAT (MO-094).
 *
 * `tools/regression-planen.ps1 -Laufen` zieht den Nachtbaum per
 * `checkout --detach` auf origin/stream-beta nach. Bis MO-094 lief danach die
 * Fassung weiter, die vor dem Checkout geladen war: eine Aenderung an der ps1
 * selbst wirkte erst in der naechsten Nacht (Kalt-Review zu RG-20). Seitdem
 * startet der Lauf nach dem Checkout die frische ps1 genau einmal neu, mit
 * -Nachgezogen als Kennzeichen des zweiten Laufs, und gibt deren Exitcode
 * weiter.
 *
 * Der Satz baut einen Wegwerf-Klon im Temp-Verzeichnis: origin, Hauptklon und
 * Nachtbaum auf Commit A (die ps1 unter Pruefung), origin/stream-beta auf
 * Commit B (dieselbe ps1 mit einer Zaehlzeile und ein Regression-Stub mit
 * rc 7). Gestartet wird die ps1 im Nachtbaum, wie die Aufgabe es tut. Die
 * echte geplante Aufgabe beruehrt er nicht: -Laufen registriert und startet
 * keine Aufgabe.
 *
 * Ein zweiter Aufbau legt auf B eine ps1 ohne den Parameter -Nachgezogen,
 * wie nach einem Revert von MO-094. Der Neustart scheitert dann schon beim
 * Binden der Parameter; die Ursache muss im Protokoll stehen, denn die
 * Konsole des Laufs verwirft die Aufgabenplanung (Kalt-Review MO-094, W1).
 *
 * Die Sabotagen stehen im Satz `planen` der Stream-Bank
 * (`node tools/stream-sabotagen.mjs --satz planen`). PLANEN_PS1 setzt von
 * Hand eine andere ps1 unter Pruefung ein, etwa eine einzelne Kopie.
 *
 * Lauf:  node tools/regression-planen.test.mjs
 */

import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"
import { createHash } from "node:crypto"
import { execFileSync, spawnSync } from "node:child_process"
import { pruefstand } from "./lib/foundry-attrappe.mjs"

const p = pruefstand("regression-planen: -Laufen faehrt die frisch ausgecheckte Fassung genau einmal")

const hier = dirname(fileURLToPath(import.meta.url))
const ps1 = readFileSync(process.env.PLANEN_PS1 || join(hier, "regression-planen.ps1"), "utf8")

/*
 * GIT IM SATZ GEHOERT NUR DEM WEGWERF-KLON. Der pre-commit-Haken faehrt diesen
 * Satz; dort zeigen GIT_DIR und GIT_INDEX_FILE ins echte Repositorium, und ein
 * geerbtes GIT_DIR schickte init, commit und push dorthin (Kalt-Review MO-094).
 * Muster wie ohneHakenumgebung() in tools/haken/commit-msg.test.mjs. Jeder
 * Kindprozess, git wie pwsh, bekommt diese Umgebung.
 */
function ohneHakenumgebung(env) {
  const e = { ...env }
  for (const k of ["GIT_DIR", "GIT_INDEX_FILE", "GIT_WORK_TREE", "GIT_OBJECT_DIRECTORY", "GIT_COMMON_DIR", "GIT_PREFIX"]) delete e[k]
  e.GIT_CEILING_DIRECTORIES = tmpdir()
  return e
}
const UMGEBUNG = ohneHakenumgebung(process.env)

function schreibe(datei, text) {
  mkdirSync(dirname(datei), { recursive: true })
  writeFileSync(datei, text)
}

const ANKER = "$ErrorActionPreference = 'Stop'"
// Die Parameterzeile, die ein Revert von MO-094 entfernte.
const PARAMETERZEILE = /^[ \t]*\[Parameter\(ParameterSetName = 'lauf'\)\]\[switch\]\$Nachgezogen,\r?\n/m

// Zaehlzeile und Notbremse fuer die ps1 auf B, in jedem Szenario. Ohne Bremse
// startete eine Fassung, die sich ohne Schalter neu aufruft, endlos Kinder:
// ein Lauf des Satzes planen hinterliess so ueber 1800 verwaiste pwsh-Prozesse
// (Kalt-Review MO-129).
const BREMSE = [
  ANKER,
  "Add-Content -LiteralPath $env:PLANEN_PROBE_ZAEHLER -Value \"B $([string]::Join(',', [string[]]$PSBoundParameters.Keys))\"",
  "if (@(Get-Content -LiteralPath $env:PLANEN_PROBE_ZAEHLER).Count -gt 3) { exit 99 }",
].join("\n")

// Unter der Grenze der Bank je Sabotage (ZEITGRENZE_MS, 120 s) und fuer beide
// Szenarien zusammen: so laeuft das finally von fahre, bevor die Bank toetet.
const FRIST_MS = 50_000

/*
 * Baut den Wegwerf-Klon und startet -Laufen im Nachtbaum auf A, mit
 * origin/stream-beta auf B. `ps1B` ist die ps1 auf B, `stubB` die
 * Regression auf B. Gibt Exitcode, Protokoll und die Kopfstaende zurueck;
 * der Temp-Ordner ist danach geloescht.
 */
function fahre(ps1B, stubB) {
  const wurzel = mkdtempSync(join(tmpdir(), "mo094-planen-"))
  const leereHaken = join(wurzel, "keine-haken")
  mkdirSync(leereHaken)
  // Fremde globale Haken und LFS-Filter duerfen den Wegwerf-Klon nicht anfassen.
  const gitFest = ["-c", `core.hooksPath=${leereHaken}`, "-c", "user.name=probe", "-c", "user.email=probe@invalid", "-c", "commit.gpgsign=false"]
  const git = (ort, ...argumente) => execFileSync("git", ["-C", ort, ...gitFest, ...argumente], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: UMGEBUNG }).trim()
  const zaehler = join(wurzel, "zaehler.txt")
  const lauf = { status: null, ausgabe: "", protokoll: "", zeilenB: [], kopfA: "", kopfB: "", nachtbaumKopf: "", haupt: "" }
  try {
    const origin = join(wurzel, "origin.git")
    const haupt = join(wurzel, "haupt")
    const zweit = join(wurzel, "zweit")
    const nachtbaum = join(wurzel, "_wt", "modu-nachtlauf")
    // cwd im Temp: ohne ihn liefen init und clone im Repo, und die Lesemenge
    // hielte den Satz fuer unbestimmt.
    execFileSync("git", ["init", "-q", "--bare", "-b", "stream-beta", origin], { cwd: wurzel, env: UMGEBUNG })
    execFileSync("git", ["clone", "-q", origin, haupt], { cwd: wurzel, stdio: "ignore", env: UMGEBUNG })
    git(haupt, "checkout", "-q", "-b", "stream-beta")

    // Commit A: die ps1 unter Pruefung, Stub mit rc 3.
    schreibe(join(haupt, "tools", "regression-planen.ps1"), ps1)
    schreibe(join(haupt, "tools", "regression.mjs"), 'console.log("STUB-A"); process.exit(3)\n')
    git(haupt, "add", "tools/regression-planen.ps1", "tools/regression.mjs")
    git(haupt, "commit", "-q", "-m", "A")
    git(haupt, "push", "-q", "origin", "stream-beta")
    git(haupt, "worktree", "add", "-q", "--detach", nachtbaum, "HEAD")
    lauf.kopfA = git(haupt, "rev-parse", "HEAD")

    // Commit B kommt aus einem zweiten Klon: haupt kennt B erst, wenn der
    // Lauf selbst holt. Sonst bliebe ein fehlender fetch unbemerkt.
    execFileSync("git", ["clone", "-q", "-b", "stream-beta", origin, zweit], { cwd: wurzel, stdio: "ignore", env: UMGEBUNG })
    schreibe(join(zweit, "tools", "regression-planen.ps1"), ps1B)
    schreibe(join(zweit, "tools", "regression.mjs"), stubB)
    git(zweit, "add", "tools/regression-planen.ps1", "tools/regression.mjs")
    git(zweit, "commit", "-q", "-m", "B")
    git(zweit, "push", "-q", "origin", "stream-beta")
    git(haupt, "checkout", "-q", "--detach")
    lauf.kopfB = git(zweit, "rev-parse", "HEAD")
    lauf.haupt = git(haupt, "rev-parse", "origin/stream-beta")

    writeFileSync(zaehler, "")
    const ergebnis = spawnSync("pwsh", ["-NoProfile", "-NonInteractive", "-File", join(nachtbaum, "tools", "regression-planen.ps1"), "-Laufen"], {
      cwd: nachtbaum,
      encoding: "utf8",
      timeout: FRIST_MS,
      env: { ...UMGEBUNG, PLANEN_PROBE_ZAEHLER: zaehler, GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "core.hooksPath", GIT_CONFIG_VALUE_0: leereHaken },
    })
    lauf.status = ergebnis.status
    lauf.ausgabe = (ergebnis.stdout ?? "") + (ergebnis.stderr ?? "")
    const logDatei = join(haupt, ".git", "beneos-nachtlauf.log")
    lauf.protokoll = existsSync(logDatei) ? readFileSync(logDatei, "utf8") : ""
    lauf.zeilenB = readFileSync(zaehler, "utf8").split(/\r?\n/).filter((z) => z.startsWith("B"))
    lauf.nachtbaumKopf = git(nachtbaum, "rev-parse", "HEAD")
  } finally {
    try { rmSync(wurzel, { recursive: true, force: true }) } catch (_) { /* Temp, beim naechsten Aufraeumen */ }
  }
  return lauf
}

function zeige(lauf, erwartet) {
  if (lauf && lauf.status !== erwartet) {
    console.log("--- pwsh stdout/stderr ---\n" + lauf.ausgabe)
    console.log("--- Protokoll ---\n" + lauf.protokoll)
  }
}

p.struktur("die ps1 traegt den Anker fuer die Zaehlzeile", ps1.includes(ANKER), true)
p.struktur("die ps1 traegt die Parameterzeile von -Nachgezogen", PARAMETERZEILE.test(ps1), true)

p.abschnitt("Lauf im Nachtbaum auf A, origin/stream-beta auf B")
{
  // B: dieselbe ps1 mit Zaehlzeile und Notbremse gegen eine Schleife, Stub mit rc 7.
  let lauf = null
  try {
    lauf = fahre(ps1.replace(ANKER, BREMSE),'console.log("STUB-REGRESSION " + process.argv.slice(2).join(" ")); process.exit(7)\n')
    const { protokoll, zeilenB } = lauf
    p.gleich("vor dem Lauf kennt haupt nur A", lauf.haupt, lauf.kopfA)
    p.gleich("der Nachtbaum steht danach auf B", lauf.nachtbaumKopf, lauf.kopfB)
    p.gleich("die frisch ausgecheckte Fassung lief", zeilenB.length > 0, true)
    p.gleich("genau ein Neustart", zeilenB.length, 1)
    p.gleich("der Neustart traegt -Nachgezogen", /Nachgezogen/.test(zeilenB[0] ?? ""), true)
    p.gleich("der Exitcode des inneren Laufs kommt aussen an", lauf.status, 7)
    p.gleich("das Protokoll nennt den Neustart", /Neustart mit der Fassung [0-9a-f]{12}/.test(protokoll), true)
    p.gleich("das Protokoll traegt die Ausgabe des inneren Laufs", protokoll.includes("STUB-REGRESSION --nachtlauf"), true)
    p.gleich("das Protokoll traegt das Ende des inneren Laufs", /== Ende rc 7 /.test(protokoll), true)
    // Faehrt der aeussere Lauf nach dem Neustart weiter, liegt der Stub von B
    // schon im Baum: er liefe ein zweites Mal, und ein zweites Ende stuende da.
    p.gleich("die Regression lief genau einmal", (protokoll.match(/STUB-REGRESSION/g) ?? []).length, 1)
    p.gleich("genau ein Ende im Protokoll", (protokoll.match(/^== Ende rc/gm) ?? []).length, 1)
  } catch (fehler) {
    p.gleich(`Aufbau oder Lauf ohne Ausnahme (${String(fehler.message).split("\n")[0]})`, true, false)
  } finally {
    zeige(lauf, 7)
  }
}

p.abschnitt("Die Fassung auf B kennt -Nachgezogen nicht")
{
  let lauf = null
  try {
    lauf = fahre(ps1.replace(PARAMETERZEILE, "").replace(ANKER, BREMSE),'console.log("STUB-REGRESSION " + process.argv.slice(2).join(" ")); process.exit(7)\n')
    const nachNeustart = lauf.protokoll.split(/Neustart mit der Fassung [0-9a-f]{12}/)[1] ?? ""
    p.gleich("der Lauf endet nicht mit 0", lauf.status !== 0 && lauf.status !== null, true)
    p.gleich("die Regression lief nicht", lauf.protokoll.includes("STUB-REGRESSION"), false)
    // Die Meldung von pwsh ist je nach Systemsprache verschieden, der Name
    // des Parameters steht in jeder.
    p.gleich("das Protokoll nennt nach dem Neustart die Ursache", /Nachgezogen/.test(nachNeustart), true)
    // Der innere Lauf kam nicht in Gang und schreibt kein "== Ende rc". Ohne
    // diese Zeile stuende der Exitcode nur in der Aufgabenplanung (Kalt-Review
    // MO-094, W3).
    p.gleich("das Protokoll nennt den Neustart mit rc", /== Neustart rc [1-9]/.test(nachNeustart), true)
  } catch (fehler) {
    p.gleich(`Aufbau oder Lauf ohne Ausnahme (${String(fehler.message).split("\n")[0]})`, true, false)
  } finally {
    if (lauf && !/Nachgezogen/.test(lauf.protokoll)) zeige(lauf, -1)
  }
}

p.abschnitt("Der Satz selbst")
{
  // Koeder: ein Repositorium, auf das eine geerbte GIT_DIR und ein geerbter
  // GIT_INDEX_FILE zeigen, wie im Haken eines verknuepften Baums. Git mit der
  // bereinigten Umgebung darf weder seine Konfiguration noch seinen Index
  // anfassen.
  const koeder = mkdtempSync(join(tmpdir(), "mo094-koeder-"))
  const ziel = mkdtempSync(join(tmpdir(), "mo094-ziel-"))
  const zielIndex = mkdtempSync(join(tmpdir(), "mo094-ziel-index-"))
  const indexHash = () => createHash("sha256").update(readFileSync(join(koeder, ".git", "index"))).digest("hex")
  try {
    execFileSync("git", ["init", "-q"], { cwd: koeder, stdio: "ignore", env: UMGEBUNG })
    writeFileSync(join(koeder, "koeder.txt"), "koeder\n")
    execFileSync("git", ["-C", koeder, "add", "koeder.txt"], { cwd: koeder, stdio: "ignore", env: UMGEBUNG })
    // Je Probe genau eine geerbte Variable. Mit GIT_WORK_TREE daneben brach
    // `init --bare` ab, bevor es GIT_DIR anfasste, und die Indexprobe an der
    // Pfadangabe: beide blieben gruen, auch wenn ohneHakenumgebung nichts
    // entfernte (Kalt-Review MO-094, W1; Sabotage im Satz planen der Bank).
    spawnSync("git", ["-C", ziel, "init", "-q", "--bare"], { cwd: ziel, windowsHide: true, env: ohneHakenumgebung({ ...UMGEBUNG, GIT_DIR: join(koeder, ".git") }) })
    const bare = execFileSync("git", ["-C", koeder, "config", "--get", "core.bare"], { cwd: koeder, encoding: "utf8", env: UMGEBUNG }).trim()
    p.gleich("eine geerbte GIT_DIR erreicht das echte Repositorium nicht", bare, "false")

    execFileSync("git", ["init", "-q"], { cwd: zielIndex, stdio: "ignore", env: UMGEBUNG })
    writeFileSync(join(zielIndex, "ziel.txt"), "ziel\n")
    const vorher = indexHash()
    spawnSync("git", ["-C", zielIndex, "add", "ziel.txt"], { cwd: zielIndex, windowsHide: true, env: ohneHakenumgebung({ ...UMGEBUNG, GIT_INDEX_FILE: join(koeder, ".git", "index") }) })
    p.gleich("ein geerbter GIT_INDEX_FILE erreicht den echten Index nicht", indexHash(), vorher)
    // Gegenprobe: ohne Bereinigung schreibt derselbe Aufruf in den Koeder.
    // Bleibt der Index auch hier gleich, misst die Probe darueber nichts.
    // Nur GIT_INDEX_FILE, kein GIT_DIR: die Spur der Lesemenge zaehlt jedes
    // gesetzte GIT_DIR als Zugriff aufs Repo (tools/haken/lesemenge.mjs).
    spawnSync("git", ["-C", zielIndex, "add", "ziel.txt"], { cwd: zielIndex, windowsHide: true, env: { ...UMGEBUNG, GIT_INDEX_FILE: join(koeder, ".git", "index") } })
    p.gleich("Gegenprobe: ungefiltert landet der Eintrag im Koeder-Index", indexHash() !== vorher, true)
  } finally {
    for (const ort of [koeder, ziel, zielIndex]) {
      try { rmSync(ort, { recursive: true, force: true }) } catch (_) { /* Temp */ }
    }
  }
}

p.ende()
