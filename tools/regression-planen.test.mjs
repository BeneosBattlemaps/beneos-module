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
 * PLANEN_PS1 setzt eine andere ps1 unter Pruefung ein (Sabotagelaeufer).
 *
 * Lauf:  node tools/regression-planen.test.mjs
 */

import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"
import { execFileSync, spawnSync } from "node:child_process"
import { pruefstand } from "./lib/foundry-attrappe.mjs"

const p = pruefstand("regression-planen: -Laufen faehrt die frisch ausgecheckte Fassung genau einmal")

const hier = dirname(fileURLToPath(import.meta.url))
const ps1 = readFileSync(process.env.PLANEN_PS1 || join(hier, "regression-planen.ps1"), "utf8")

const wurzel = mkdtempSync(join(tmpdir(), "mo094-planen-"))
const leereHaken = join(wurzel, "keine-haken")
mkdirSync(leereHaken)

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

// Fremde globale Haken und LFS-Filter duerfen den Wegwerf-Klon nicht anfassen.
const gitFest = ["-c", `core.hooksPath=${leereHaken}`, "-c", "user.name=probe", "-c", "user.email=probe@invalid", "-c", "commit.gpgsign=false"]
function git(ort, ...argumente) {
  return execFileSync("git", ["-C", ort, ...gitFest, ...argumente], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: UMGEBUNG }).trim()
}
function schreibe(datei, text) {
  mkdirSync(dirname(datei), { recursive: true })
  writeFileSync(datei, text)
}

const ANKER = "$ErrorActionPreference = 'Stop'"
const zaehler = join(wurzel, "zaehler.txt")
let ergebnis = null
let protokoll = ""
let zeilenB = []

try {
  p.struktur("die ps1 traegt den Anker fuer die Zaehlzeile", ps1.includes(ANKER), true)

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
  const kopfA = git(haupt, "rev-parse", "HEAD")

  // Commit B: dieselbe ps1 mit Zaehlzeile und Notbremse gegen eine Schleife,
  // Stub mit rc 7. B kommt aus einem zweiten Klon: haupt kennt B erst, wenn
  // der Lauf selbst holt. Sonst bliebe ein fehlender fetch unbemerkt.
  execFileSync("git", ["clone", "-q", "-b", "stream-beta", origin, zweit], { cwd: wurzel, stdio: "ignore", env: UMGEBUNG })
  const zaehlzeilen = [
    ANKER,
    "Add-Content -LiteralPath $env:PLANEN_PROBE_ZAEHLER -Value \"B $([string]::Join(',', [string[]]$PSBoundParameters.Keys))\"",
    "if (@(Get-Content -LiteralPath $env:PLANEN_PROBE_ZAEHLER).Count -gt 3) { exit 99 }",
  ].join("\n")
  schreibe(join(zweit, "tools", "regression-planen.ps1"), ps1.replace(ANKER, zaehlzeilen))
  schreibe(join(zweit, "tools", "regression.mjs"), 'console.log("STUB-REGRESSION " + process.argv.slice(2).join(" ")); process.exit(7)\n')
  git(zweit, "add", "tools/regression-planen.ps1", "tools/regression.mjs")
  git(zweit, "commit", "-q", "-m", "B")
  git(zweit, "push", "-q", "origin", "stream-beta")
  git(haupt, "checkout", "-q", "--detach")
  const kopfB = git(zweit, "rev-parse", "HEAD")
  p.gleich("vor dem Lauf kennt haupt nur A", git(haupt, "rev-parse", "origin/stream-beta"), kopfA)

  writeFileSync(zaehler, "")
  ergebnis = spawnSync("pwsh", ["-NoProfile", "-NonInteractive", "-File", join(nachtbaum, "tools", "regression-planen.ps1"), "-Laufen"], {
    cwd: nachtbaum,
    encoding: "utf8",
    timeout: 180_000,
    env: { ...UMGEBUNG, PLANEN_PROBE_ZAEHLER: zaehler, GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "core.hooksPath", GIT_CONFIG_VALUE_0: leereHaken },
  })
  const logDatei = join(haupt, ".git", "beneos-nachtlauf.log")
  protokoll = existsSync(logDatei) ? readFileSync(logDatei, "utf8") : ""
  zeilenB = readFileSync(zaehler, "utf8").split(/\r?\n/).filter((z) => z.startsWith("B"))

  p.abschnitt("Lauf im Nachtbaum auf A, origin/stream-beta auf B")
  p.gleich("der Nachtbaum steht danach auf B", git(nachtbaum, "rev-parse", "HEAD"), kopfB)
  p.gleich("die frisch ausgecheckte Fassung lief", zeilenB.length > 0, true)
  p.gleich("genau ein Neustart", zeilenB.length, 1)
  p.gleich("der Neustart traegt -Nachgezogen", /Nachgezogen/.test(zeilenB[0] ?? ""), true)
  p.gleich("der Exitcode des inneren Laufs kommt aussen an", ergebnis.status, 7)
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
  if (ergebnis && ergebnis.status !== 7) {
    console.log("--- pwsh stdout/stderr ---\n" + (ergebnis.stdout ?? "") + (ergebnis.stderr ?? ""))
    console.log("--- Protokoll ---\n" + protokoll)
  }
  try { rmSync(wurzel, { recursive: true, force: true }) } catch (_) { /* Temp, beim naechsten Aufraeumen */ }
}

p.abschnitt("Der Satz selbst")
{
  // Koeder: ein Repositorium, auf das eine geerbte GIT_DIR zeigt. Ein init
  // mit der bereinigten Umgebung darf es nicht anfassen.
  const koeder = mkdtempSync(join(tmpdir(), "mo094-koeder-"))
  const ziel = mkdtempSync(join(tmpdir(), "mo094-ziel-"))
  try {
    execFileSync("git", ["init", "-q"], { cwd: koeder, stdio: "ignore", env: UMGEBUNG })
    spawnSync("git", ["-C", ziel, "init", "-q", "--bare"], { cwd: ziel, windowsHide: true, env: ohneHakenumgebung({ ...UMGEBUNG, GIT_DIR: join(koeder, ".git") }) })
    const bare = execFileSync("git", ["-C", koeder, "config", "--get", "core.bare"], { cwd: koeder, encoding: "utf8", env: UMGEBUNG }).trim()
    p.gleich("eine geerbte GIT_DIR erreicht das echte Repositorium nicht", bare, "false")
  } finally {
    for (const ort of [koeder, ziel]) {
      try { rmSync(ort, { recursive: true, force: true }) } catch (_) { /* Temp */ }
    }
  }
}

p.ende()
