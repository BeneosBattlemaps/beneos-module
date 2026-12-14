/**
 * DIE REGRESSION VON beneos-module: alles, ohne Zeitbudget (MO-086, G11).
 *
 * WARUM ES SIE GIBT. Seit G11 (beneos-guardian, 29.11.2026) faehrt der
 * Commit-Haken einen Satz nur, wenn der Commit seine gemessene Lesemenge
 * beruehrt (tools/haken/lesemenge.mjs). Was er auslaesst, muss nachweislich
 * woanders laufen. Das ist hier: am Ende eines Ziels von Hand, und jede Nacht
 * ueber die geplante Aufgabe aus tools/regression-planen.ps1.
 *
 * WAS SIE FAEHRT, in dieser Reihenfolge:
 *   1. Jeden Satz, den der Haken fahren kann, unbedingt. Die Liste kommt aus
 *      denselben Wachendateien und derselben Sammlung wie im Haken
 *      (`saetze()` in lesemenge.mjs), sie ist nicht aufgezaehlt. `hart` ist
 *      nur mit Austritt 0 gruen, `weich` kennt Austritt 2 (nicht gemessen).
 *   2. Jeden davon unter der Spur, und vergleicht, was er las, mit seinem
 *      Eintrag in tools/haken/lesemenge.json. Das ist `lesemenge.mjs
 *      --pruefen` ohne zweiten Durchgang. Es faengt, was am Haken vorbeiging:
 *      Merge-Commits, `--no-verify`, Lesestellen ausserhalb des Repos.
 *   3. Die Sabotagebaenke tools/stream-sabotagen.mjs und
 *      tools/bench-sabotagen.mjs (mutation.md M5: Sabotageschleifen gehoeren
 *      in die Bank, nicht in den Haken). Die Saetze, die stream-sabotagen nur
 *      auf Zuruf faehrt (`NUR_AUF_ZURUF`), faehrt sie je einzeln mit
 *      `--satz`; die Liste liest sie aus dem Quelltext der Bank, damit ein
 *      neuer Zuruf-Satz nicht still aus der Regression faellt (Kalt-Review).
 *
 * DIE MARKE. Am Ende steht `{ zeit, ok, dauer_s, kopf, baum, rot,
 * nicht_gemessen }` in einer Datei. Mit `--nachtlauf` ist das die gemeinsame
 * `<git-common-dir>/beneos-nachtlauf.json`, sonst die eigene
 * `<git-dir>/beneos-regression.json` des Baums (MO-090, `markenZiel`). `baum` nennt den
 * Arbeitsbaum, in dem sie lief: regression-planen.ps1 traegt erst ein, wenn
 * der Kopf der Marke auf origin/stream-beta liegt (Kalt-Review). Die Pruefzeit-Wache im
 * Plugin beneos-guardian liest aus der gemeinsamen Marke Alter und Ausgang. `ok` ist nur wahr,
 * wenn nichts rot UND alles gemessen ist: ein Lauf, der nicht messen konnte,
 * ist nicht gruen.
 *
 * AUFRUF
 *   node tools/regression.mjs                       alles, schreibt die Marke des Baums
 *   node tools/regression.mjs --nachtlauf           alles, schreibt die gemeinsame Marke (nur die Aufgabe)
 *   node tools/regression.mjs --liste [--index]     was sie faehrt, je Zeile `satz<TAB>art`
 * `--nachtlauf` gilt nur im Nachtbaum `_wt/modu-nachtlauf` der Aufgabe;
 * aus jedem anderen Baum weist sie ihn mit Austritt 1 ab (MO-092).
 *
 * Austritt: 0 gruen, 1 rot, 2 nicht alles gemessen.
 */

import { execFileSync, spawnSync } from "node:child_process"
import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { abgleich, DATEI, eintrag, messen, saetze } from "./haken/lesemenge.mjs"

const HIER = path.dirname(fileURLToPath(import.meta.url))
const WURZEL = path.resolve(HIER, "..").split(path.sep).join("/")

/** Die Baenke: je ein Lauf ueber alle ihre Saetze. Austritt 2 heisst bei beiden "nicht pruefbar". */
export const BAENKE = ["tools/stream-sabotagen.mjs", "tools/bench-sabotagen.mjs"]
const ZEIT_SATZ = 20 * 60 * 1000
const ZEIT_BANK = 4 * 60 * 60 * 1000

/**
 * Die Saetze, die stream-sabotagen.mjs nur auf Zuruf faehrt, aus ihrem
 * Quelltext. Fehlt die Zeile, ist die Liste leer, und wachen.test meldet es.
 */
export function zurufSaetze() {
  try {
    const t = readFileSync(path.join(WURZEL, BAENKE[0]), "utf8")
    const m = /^const NUR_AUF_ZURUF = \[([^\]]*)\]/m.exec(t)
    return m ? [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]) : []
  } catch { return [] }
}

/** Was die Regression faehrt: jeder Satz des Hakens, dann die Baenke, dann die Zuruf-Saetze. */
export function regressionsliste(quelle = "platte") {
  return [
    ...saetze(WURZEL, quelle),
    ...BAENKE.map((satz) => ({ satz, art: "bank" })),
    ...zurufSaetze().map((s) => ({ satz: `${BAENKE[0]} --satz ${s}`, art: "bank" })),
  ]
}

const ohneGit = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/.test(k)))
const git = (...a) => execFileSync("git", ["-C", WURZEL, ...a], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim()

/**
 * Ok, rot oder nicht gemessen. Eine Bank endet mit 2, sobald eine Sabotage
 * nicht pruefbar war, auch wenn andere Befunde haben; ohne den Blick auf ihre
 * Zaehlzeile hiess das "nicht gemessen", und die Marke trug kein Rot
 * (erster voller Lauf MO-086: Befunde 7, nicht pruefbar 3).
 *
 * Ein Anker mit falscher Trefferzahl im Baum ist rot (stre-T-852): Die Bank
 * meldet ihn als nicht pruefbar, gemeint ist aber ein Defekt der Bank selbst.
 * So blieb S071 nach 24b21385 still, die Marke trug nur "nicht gemessen".
 * Die Form der Zeile kommt aus `ersetze()` in tools/lib/ersetze.mjs, der
 * Kopf ist S<n> (Stream-Bank), B<n> (Bench-Bank) oder "Aufruf ..." mit
 * "Gegenprobe:" (Aufrufprobe der Bench-Bank; der Kopf darf einen Doppelpunkt
 * tragen, stre-T-880, die Koepfe stehen in tools/lib/bankkopf.mjs). Fehlt
 * ein Anker nur im alten Stand, sagt das ueber den Baum nichts; das bleibt
 * nicht gemessen. "Stelle nr N ausserhalb 1 bis M" ist eine Sabotage, deren
 * Stellenwahl nicht zum Anker passt, "leerer Anker" eine ohne Anker; beide
 * zaehlen wie ein Ankerfehler.
 */
const ANKERFEHLER = /^\s*NICHT PRUEFBAR (?:[SB]\d+ [^:\n]*: (?!im alten Stand )|Aufruf .*?: Gegenprobe: )[^:\n]+: (?:Anker \d+x statt \d+x(?: \(Datei fehlt\))?|Stelle nr \S+ ausserhalb 1 bis \d+|leerer Anker|soll neu entstehen, liegt aber schon)/m

export function urteil(art, rc, aus = "") {
  if (rc === 0) return "ok"
  if (art === "bank" && /\bBefunde [1-9]\d*/.test(aus)) return "rot"
  if (art === "bank" && ANKERFEHLER.test(aus)) return "rot"
  if (rc === 2 && art !== "hart") return "nicht gemessen"
  return "rot"
}

/**
 * Der Eintrag eines roten Satzes in der Marke. Bei einer Bank die Zaehlzeile
 * und, falls vorhanden, der erste Ankerfehler: "Befunde 0" allein erklaert
 * kein Rot (stre-T-852, Kalt-Review).
 */
export function rotEintrag(satz, art, rc, aus = "") {
  if (art !== "bank") return `${satz}: Austritt ${rc}`
  const zaehl = (/Befunde \d+, nicht pruefbar \d+/.exec(aus) ?? [""])[0]
  const anker = (ANKERFEHLER.exec(aus)?.[0] ?? "").trim().replace(/^NICHT PRUEFBAR /, "")
  return `${satz}: Austritt ${rc} (${zaehl})${anker ? `; ${anker}` : ""}`
}

/**
 * Wohin die Marke geht (MO-090). Die gemeinsame Marke liest die
 * Pruefzeit-Wache, also schreibt sie nur der Nachtlauf mit `--nachtlauf`.
 * Jeder andere Lauf schreibt in seinen eigenen git-Ordner, unter anderem
 * Namen, weil im Hauptklon git-dir und common-dir derselbe Ordner sind.
 * Am 01.12.2026 hatte ein Handlauf aus einem Paketbaum die Nachtmarke ersetzt.
 */
export function markenZiel(argv, commonDir, gitDir) {
  return argv.includes("--nachtlauf")
    ? path.join(commonDir, "beneos-nachtlauf.json")
    : path.join(gitDir, "beneos-regression.json")
}

/**
 * Darf dieser Lauf `--nachtlauf` tragen (MO-092)? Die Flagge gehoert allein
 * der geplanten Aufgabe, und die faehrt den Baum `_wt/modu-nachtlauf`
 * (regression-planen.ps1, `$Baum`). Ein Handlauf mit kopierter Befehlszeile
 * ersetzte sonst die gemeinsame Marke, und die Pruefzeit-Wache laese ihn als
 * Nachtlauf. Liefert "" fuer erlaubt, sonst den Satz fuer stderr.
 */
export function nachtlaufAbweisung(argv, wurzel) {
  if (!argv.includes("--nachtlauf")) return ""
  const voll = path.resolve(wurzel)
  if (path.basename(voll) === "modu-nachtlauf" && path.basename(path.dirname(voll)) === "_wt") return ""
  return `regression: --nachtlauf gilt nur im Nachtbaum _wt/modu-nachtlauf, nicht in ${voll}. `
    + "Fuer einen Handlauf ohne --nachtlauf aufrufen: node tools/regression.mjs"
}

/** Steht `sh.exe` in einem Eintrag dieses PATH? */
function shImPfad(pfad, gibt) {
  return pfad.split(";").some((e) => e && gibt(path.win32.join(e, "sh.exe")))
}

/**
 * Der PATH, mit dem die Haken-Saetze `sh` finden (MO-093), oder null, wenn
 * nichts zu tun ist. Ein Handlauf aus PowerShell hat nur Git\cmd im PATH; in
 * der Nacht zum 01.12.2026 meldeten acht Saetze "sh nicht gefunden". Vorn kommt,
 * was Git Bash vorn hat, mingw64\bin und usr\bin, die Git-Wurzel drei Ebenen
 * ueber `git --exec-path` (wie regression-planen.ps1, Block sh-pfad). null
 * ausserhalb von Windows, wenn sh schon erreichbar ist, und wenn Git keine sh
 * mitbringt.
 */
export function shPfad(env, {
  plattform = process.platform,
  gitExecPath = () => execFileSync("git", ["--exec-path"], { encoding: "utf8" }).trim(),
  gibt = existsSync,
} = {}) {
  if (plattform !== "win32") return null
  const alt = env[Object.keys(env).find((k) => /^path$/i.test(k)) ?? "Path"] ?? ""
  if (shImPfad(alt, gibt)) return null
  let wurzel
  try {
    wurzel = path.win32.dirname(path.win32.dirname(path.win32.dirname(path.win32.normalize(gitExecPath()))))
  } catch {
    return null
  }
  const usrBin = path.win32.join(wurzel, "usr", "bin")
  if (!gibt(path.win32.join(usrBin, "sh.exe"))) return null
  return `${path.win32.join(wurzel, "mingw64", "bin")};${usrBin};${alt}`
}

/** Was von einem Lauf ins Protokoll kommt: bei einer Bank jede Befundzeile, sonst das Ende. */
export function auszug(art, aus) {
  const zeilen = aus.replace(/\s+$/, "").split("\n")
  if (art !== "bank") return zeilen.slice(-12)
  return zeilen.filter((z) => /BEFUND|NICHT PRUEFBAR|UNBEWACHT|Befunde \d|^\S.*: \d+ Proben/.test(z))
}

function hauptprogramm(argv) {
  // Vor jedem Satz und jedem Schreiben: eine abgewiesene Nachtflagge laesst
  // die Marke unberuehrt (MO-092).
  const abweisung = nachtlaufAbweisung(argv, WURZEL)
  if (abweisung) {
    console.error(abweisung)
    return 1
  }
  // Vor dem ersten Satz: die Saetze und die Baenke erben process.env (MO-093).
  // process.env ist unter Windows unabhaengig von der Schreibweise.
  const mitSh = shPfad(process.env)
  if (mitSh) process.env.PATH = mitSh
  else if (process.platform === "win32" && !shImPfad(process.env.PATH ?? "", existsSync)) {
    console.error("regression: keine sh gefunden (weder im PATH noch unter git --exec-path); die Haken-Saetze, die sh starten, werden scheitern")
  }
  if (argv[0] === "--liste") {
    for (const { satz, art } of regressionsliste(argv.includes("--index") ? "index" : "platte")) console.log(`${satz}\t${art}`)
    return 0
  }
  const t0 = Date.now()
  const rot = []
  const nichtGemessen = []
  // Die Karte der Platte: der Nachtlauf faehrt einen frisch ausgecheckten
  // Baum, dort ist die Platte der Stand. Fehlt sie, ist jeder Satz ohne
  // Eintrag, und abgleich() meldet ihn.
  let karte = {}
  try { karte = JSON.parse(readFileSync(path.join(WURZEL, DATEI), "utf8")) } catch { rot.push(`${DATEI} fehlt oder ist kein JSON`) }
  const verfolgt = new Set(git("ls-files").split("\n").filter(Boolean))
  const melde = (z) => console.error(z)

  for (const { satz, art } of regressionsliste("platte")) {
    const s0 = Date.now()
    let rc
    let aus
    let befunde = []
    if (art === "bank") {
      const r = spawnSync(process.execPath, satz.split(" "), { cwd: WURZEL, env: ohneGit(), encoding: "utf8", timeout: ZEIT_BANK, maxBuffer: 256 * 1024 * 1024 })
      rc = r.status ?? 1
      aus = `${r.stdout ?? ""}${r.stderr ?? ""}`
    } else {
      const lauf = messen(WURZEL, satz, { zeit: ZEIT_SATZ })
      rc = lauf.rc
      aus = lauf.aus
      if (rc === 0 || rc === 2) {
        const neu = eintrag(WURZEL, satz, lauf, verfolgt)
        const alt = karte.saetze?.[satz]
        if (!(rc === 2 && neu.unbestimmt && alt?.unbestimmt)) befunde = abgleich(satz, alt, neu, verfolgt)
      }
    }
    const u = urteil(art, rc, aus)
    const sek = ((Date.now() - s0) / 1000).toFixed(1)
    if (u === "rot") rot.push(rotEintrag(satz, art, rc, aus))
    if (u === "nicht gemessen") nichtGemessen.push(satz)
    for (const b of befunde) rot.push(`Lesemenge: ${b}`)
    melde(`${u === "ok" && !befunde.length ? "ok   " : u === "nicht gemessen" ? "N.G. " : "ROT  "} ${satz} (${sek} s)`)
    if (u !== "ok") melde(auszug(art, aus).map((z) => `       ${z}`).join("\n"))
    for (const b of befunde) melde(`       Lesemenge: ${b}`)
  }

  const dauer = Math.round((Date.now() - t0) / 1000)
  const ok = rot.length === 0 && nichtGemessen.length === 0
  const marke = {
    zeit: new Date().toISOString(),
    ok,
    dauer_s: dauer,
    kopf: git("rev-parse", "HEAD"),
    baum: WURZEL,
    rot,
    nicht_gemessen: nichtGemessen,
  }
  const ziel = markenZiel(argv, git("rev-parse", "--path-format=absolute", "--git-common-dir"), git("rev-parse", "--path-format=absolute", "--git-dir"))
  writeFileSync(ziel, `${JSON.stringify(marke, null, 1)}\n`)
  console.log(`regression: ${ok ? "GRUEN" : "NICHT GRUEN"}, ${rot.length} rot, ${nichtGemessen.length} nicht gemessen, ${dauer} s -> ${ziel}`)
  for (const r of rot) console.log(`ROT ${r}`)
  for (const n of nichtGemessen) console.log(`NICHT GEMESSEN ${n}`)
  return rot.length ? 1 : (nichtGemessen.length ? 2 : 0)
}

// Beide Seiten nach realpath: Node startet das Hauptmodul unter seinem echten
// Pfad, argv[1] behaelt einen Junction- oder Linkpfad. Ein reiner Vergleich
// liefe dann still mit Austritt 0 durch, und die Nacht galte als gruen
// (Kalt-Review MO-126, MO-129).
const echt = (p) => { try { return realpathSync(p) } catch { return null } }
if (process.argv[1] && echt(process.argv[1]) === echt(fileURLToPath(import.meta.url))) {
  process.exitCode = hauptprogramm(process.argv.slice(2))
}
