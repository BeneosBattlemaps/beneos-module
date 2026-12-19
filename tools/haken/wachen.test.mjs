/**
 * DIE WACHEN DES VORHAKENS LIEGEN JE DOMAENE IN EINER EIGENEN DATEI (stre-T-070),
 * UND KEINE IST DABEI VERLOREN GEGANGEN.
 *
 * Bis stre-T-070 trug `tools/haken/pre-commit` den Kern des Tors und alle
 * Wachen in einer Datei. Jede neue Wache war ein Edit an derselben Datei, und
 * beim Trennen von Commits fuer einen Push hing jeder Schnitt an ihr. Seitdem
 * liegen die Wachen in `tools/haken/wachen/<domaene>.sh`, und der Kern laedt
 * jede vorgemerkte Datei dieses Ordners.
 *
 * WAS DIESER SATZ FESTHAELT
 *
 * Erhalt. Die Saetze, die der Haken auf e7c9bf5 (letzter Stand vor G11,
 * MO-086, mit RG-16) fahren konnte, sind eine Teilmenge der Saetze aus Kern und
 * Wachendateien, und jeder davon steht in der Liste der Regression
 * (`node tools/regression.mjs --liste`). Teilmenge und nicht Gleichheit,
 * damit eine neue Wache den Satz nicht bricht. Dazu je Datei eine
 * Untergrenze. Bis MO-086 war die Basis cf5ddc5; die sah kompendium-riegel,
 * tree-rebuild und diesen Satz nicht. Zuerst e6bf6a7, nach dem Neuaufsatz auf
 * RG-16 e7c9bf5, damit die Schluesselpruefung der Sprachdateien mitzaehlt.
 *
 * Auswahl nach Lesemenge (G11). Seit MO-086 faehrt der Haken einen Satz nur,
 * wenn `waehle` ihn nennt. Jeder benannte Satz steht deshalb hinter einem
 * `waehle` mit seinem eigenen Namen, und die Sammlung fragt je Satz. Ein Satz
 * ohne `waehle` liefe auf jeden Commit, einer mit fremdem Namen nach der
 * falschen Lesemenge. Das ersetzt die Zeichengleichheit der alten Bloecke,
 * die bis MO-086 hier stand: die Bloecke haben sich mit G11 gewollt
 * geaendert.
 *
 * Lader. In einem Wegwerf-Repositorium faehrt der echte Kern gegen kleine
 * Wachendateien: eine rote Wache macht ihn rot, ohne sie ist er gruen; eine
 * Datei mit Syntaxfehler laeuft gar nicht an und ist rot; eine Datei, die HEAD
 * kennt und der Index nicht, ist rot; eine unverfolgte Datei laeuft nie; von
 * einer geaenderten Datei laeuft die vorgemerkte Fassung; alle Dateien des
 * Ordners laufen, nicht nur eine. Dazu die Fehlerzweige: ohne HEAD gruen,
 * Datei oder Liste nicht lesbar rot, `exit 0` in einer Datei rot, eine Datei
 * in einem Unterordner laeuft nicht.
 *
 * Erhalt und Auswahl lesen Kern und Wachendateien aus dem Index, wie der
 * Haken sie laedt; nur ausserhalb eines Arbeitsbaums die Platte.
 *
 * Die Sabotagen stehen in `tools/stream-sabotagen.mjs`, Satz `wachen`.
 *
 * Austritt 2, nicht 0, wenn `git` oder `sh` fehlt oder e7c9bf5 nicht lesbar
 * ist: ein Satz, der nicht messen konnte, ist nicht gruen.
 *
 * Lauf:  node tools/haken/wachen.test.mjs
 */

import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { execFileSync, spawnSync } from "node:child_process"
import { pruefstand } from "../lib/foundry-attrappe.mjs"

const HIER = dirname(fileURLToPath(import.meta.url))
const ALT = "e7c9bf5"
const KERN = join(HIER, "pre-commit")
const ORDNER = join(HIER, "wachen")

function nichtMessbar(grund) {
  console.log(`NICHT MESSBAR: ${grund}`)
  process.exit(2)
}

/**
 * Kern und Wachendateien so, wie der Haken sie laedt: aus dem Index. Liefe
 * der Satz gegen die Platte, saehe er im Haken eine andere Fassung als der
 * Kern, und eine nur vorgemerkte Kuerzung bliebe gruen. Ist dieser Ordner
 * nicht Teil eines Arbeitsbaums (die Sabotagekopie hat kein `.git`), gilt
 * die Platte. Die Umgebung bleibt geerbt, samt GIT_INDEX_FILE des Hakens.
 *
 * Die Wurzel sucht git OHNE GIT_DIR und GIT_WORK_TREE (MO-130). Im
 * verlinkten Baum setzt git dem Haken GIT_DIR absolut; dann hielt
 * `git -C tools/haken rev-parse --show-toplevel` den Ordner tools/haken fuer
 * die Wurzel, und der Satz las bis MO-130 in jedem verlinkten Baum die
 * Platte. Nennt die Umgebung GIT_WORK_TREE, ist das die Wurzel, auch fuer
 * einen Arbeitsbaum ohne `.git`. Gelesen wird danach mit der geerbten
 * Umgebung: GIT_INDEX_FILE ist beim Teilcommit ein eigener Index, und ein
 * relativer Pfad (im Haupt-Klon `.git/index`) meint die Wurzel, an der
 * `-C top` ihn auch aufloest.
 */
function quelle() {
  let top = null
  const suche = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== "GIT_DIR" && k !== "GIT_WORK_TREE"))
  if (process.env.GIT_WORK_TREE) top = resolve(process.env.GIT_WORK_TREE)
  else try {
    top = execFileSync("git", ["-C", HIER, "rev-parse", "--show-toplevel"], { encoding: "utf8", env: suche, stdio: ["ignore", "pipe", "ignore"] }).trim()
  } catch { /* kein Arbeitsbaum: Platte */ }
  if (top && resolve(top, "tools/haken") === resolve(HIER)) {
    const g = (...a) => execFileSync("git", ["-C", top, ...a], { encoding: "utf8" })
    try {
      const namen = g("ls-files", "--", ":(glob)tools/haken/wachen/*.sh").split("\n").filter(Boolean).sort()
      return {
        art: "Index",
        kern: g("show", ":tools/haken/pre-commit"),
        fragment: Object.fromEntries(namen.map((p) => [p.replace(/^.*\//, "").replace(/\.sh$/, ""), g("show", `:${p}`)])),
      }
    } catch (e) {
      nichtMessbar(`Index nicht lesbar: ${String(e.message).split("\n")[0]}`)
    }
  }
  const dateien = existsSync(ORDNER) ? readdirSync(ORDNER).filter((n) => n.endsWith(".sh")).sort() : []
  return {
    art: "Platte",
    kern: readFileSync(KERN, "utf8"),
    fragment: Object.fromEntries(dateien.map((n) => [n.replace(/\.sh$/, ""), readFileSync(join(ORDNER, n), "utf8")])),
  }
}
const QUELLE = quelle()
console.log(`wachen: Kern und Wachendateien aus ${QUELLE.art === "Index" ? "dem Index" : "der Platte"}`)
// Zeigemodus fuer die Probe "Quelle unter dem Haken" (MO-130): nur die Quelle
// ausgeben und enden, bevor der Satz ALT, die Regression oder Wegwerf-Repos anfasst.
// Ein Argument, das Haken und Regression nie uebergeben, keine Umgebungsvariable,
// und Austritt 3: ein Lauf ohne Proben gilt nie als gruen.
if (process.argv.includes("--quelle-zeigen")) {
  console.log(`QUELLE ${JSON.stringify({ art: QUELLE.art, fragment: QUELLE.fragment })}`)
  process.exit(3)
}

// Unter `tools/stream-sabotagen.mjs` liegt dieser Satz in einer Kopie ohne
// `.git`; der Laeufer nennt das Repositorium in `VORHAKEN_GIT_DIR`.
function gitDir() {
  if (process.env.VORHAKEN_GIT_DIR) return process.env.VORHAKEN_GIT_DIR
  try {
    return execFileSync("git", ["-C", HIER, "rev-parse", "--absolute-git-dir"], { encoding: "utf8" }).trim()
  } catch {
    return null
  }
}
const GIT_DIR = gitDir()
if (!GIT_DIR || !existsSync(GIT_DIR)) nichtMessbar("kein Repositorium gefunden (VORHAKEN_GIT_DIR oder git rev-parse)")
// Kern und Wachendateien auf ALT, so wie der Haken dort lud.
let ALTTEXT
try {
  const g = (...a) => execFileSync("git", ["--git-dir", GIT_DIR, ...a], { encoding: "utf8" })
  const namen = g("ls-tree", "--name-only", ALT, "tools/haken/wachen/").split("\n").filter((n) => n.endsWith(".sh")).sort()
  ALTTEXT = [g("show", `${ALT}:tools/haken/pre-commit`), ...namen.map((n) => g("show", `${ALT}:${n}`))].join("\n")
} catch {
  nichtMessbar(`${ALT}:tools/haken nicht lesbar`)
}

// ------------------------------------------------------------ Saetze

const SCHLEIFE = "<Streamsaetze-Schleife unter scripts>"
const AUFRUF = /^\s*(?:fahre|fahre_weich|node|spur_node)\s+"([^"$]+)"/gm

/** Die Saetze eines Hakentexts: jeder per Namen gefahrene, dazu die Schleife. */
function saetze(text) {
  const s = [...text.matchAll(AUFRUF)].map((m) => m[1])
  if (text.includes("git ls-files -- 'scripts/*.test.mjs'")) s.push(SCHLEIFE)
  return s
}

const DOMAENE = {
  basis: ["scripts/creature-installer/anker.test.mjs", "tools/v14-import-bench/unit.mjs", "tools/pruefe-katalog-offline.mjs"],
  modul: ["tools/filter-reihenfolge-bench/bench.mjs", "tools/paket-grenze-bench/bench.mjs", "tools/v15-globale-bench/bench.mjs",
    "tools/v14-import-bench/bench.mjs", "tools/scene-merge-token-bench/unit.mjs", "tools/doppelnamen-bench/bench.mjs",
    "tools/tree-rebuild.test.mjs", "tools/regression-planen.test.mjs"],
}
const domaeneVon = (satz) => Object.keys(DOMAENE).find((d) => DOMAENE[d].includes(satz)) ?? "stre"
// modul: 8 seit regression-planen.test (MO-094); 7 seit tree-rebuild (MO-085).
// stre: 16 benannte (dazu kompendium-riegel-bench, seit stre-T-496 die
// Schluesselpruefung der Sprachdateien, seit MO-086 lesemenge.test, seit
// MO-126 sabotage-anker.test, seit MO-203 quelltext.test) und die Sammlung, die
// saetze() als eigenen Satz zaehlt, also 17. DIE ZAHL IST DER
// STAND, NICHT EIN ABSTAND DARUNTER: stand sie darunter, blieb der Verlust eines
// Satzes gruen (Sabotage W3 in tools/stream-sabotagen.mjs, gemessen am 26.11.2026
// auf 883acf3 und erneut mit MO-086). Wer in stre.sh einen Satz dazunimmt, zieht
// sie hier nach.
const MINDEST = { basis: 3, modul: 8, stre: 17 }

/**
 * Die Saetze, die in `text` ohne `waehle` mit ihrem eigenen Namen gefahren
 * werden. Ein Satz zaehlt als gewaehlt, wenn vor seiner Fahrzeile ein
 * `waehle "<satz>"` steht und dazwischen kein anderes `waehle` und kein `fi`
 * auf Spalte 0.
 */
function ohneWaehle(text) {
  const z = text.split(/\r?\n/)
  const fehlt = []
  let gewaehlt = null
  for (const l of z) {
    const w = /^\s*(?:if\s+)?waehle\s+"([^"$]+)"/.exec(l)
    if (w) { gewaehlt = w[1]; continue }
    if (l === "fi") { gewaehlt = null; continue }
    const f = /^\s*(?:spur_node|fahre_weich|fahre|node)\s+"([^"$]+)"/.exec(l)
    if (f && f[1] !== gewaehlt) fehlt.push(f[1])
  }
  return fehlt
}

/** Die Liste der Regression, aus derselben Quelle wie der Haken (Index oder Platte). */
function regressionsliste(art) {
  const r = spawnSync(process.execPath, [join(HIER, "..", "regression.mjs"), "--liste", ...(art === "Index" ? ["--index"] : [])],
    { cwd: join(HIER, "..", ".."), encoding: "utf8" })
  if (r.status !== 0) nichtMessbar(`regression.mjs --liste: Austritt ${r.status} ${String(r.stderr).split("\n")[0]}`)
  return r.stdout.split("\n").filter(Boolean).map((z) => z.split("\t")[0])
}

const KERNTEXT = QUELLE.kern
const FRAGMENT = QUELLE.fragment
const NEUTEXT = [KERNTEXT, ...Object.values(FRAGMENT)].join("\n")

const alt = saetze(ALTTEXT)
const neu = saetze(NEUTEXT)
const REGRESSION = regressionsliste(QUELLE.art)

// ------------------------------------------------------------ Lader

// Umgebung ohne die Git-Variablen des aeusseren Hakens: laeuft dieser Satz im
// Vorhaken, zeigt GIT_INDEX_FILE auf den Index des echten Commits.
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/.test(k)))
const temp = []
process.on("exit", () => {
  for (const d of temp) {
    try { rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }) } catch { /* genannt unten */ }
    if (existsSync(d)) console.log(`REST nicht abgeraeumt: ${d}`)
  }
})

const GRUEN = (name) => `fahre "t/gruen.mjs" "${name}"\n`
const ROT = `fahre "t/rot.mjs" "probe-rot"\n`
// Der erste Befehl schreibt eine Marke, der Fehler steht am Ende. Laeuft
// irgendetwas aus dieser Datei, liegt die Marke da.
const KAPUTT = `: > t/marke-kaputt\nfahre "t/gruen.mjs" "probe-kaputt"\nif true; then\n`
const FREMD = `: > t/marke-fremd\nexit 0\n`
const PLATTE = `: > t/marke-platte\nfahre "t/rot.mjs" "probe-platte"\n`

/** Ein Wegwerf-Repositorium mit dem echten Kern und, ausser bei `ohneCommit`, einem ersten Commit. */
function repo({ ohneCommit = false } = {}) {
  const d = mkdtempSync(join(tmpdir(), "wachen-repo-"))
  temp.push(d)
  const git = (...args) => execFileSync("git", ["-c", "user.name=wachen", "-c", "user.email=wachen@example.invalid",
    "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", ...args], { cwd: d, env, encoding: "utf8" })
  git("init", "-q")
  mkdirSync(join(d, "tools/haken/wachen"), { recursive: true })
  mkdirSync(join(d, "t"))
  writeFileSync(join(d, "tools/haken/pre-commit"), KERNTEXT)
  writeFileSync(join(d, "t/gruen.mjs"), "process.exit(0)\n")
  writeFileSync(join(d, "t/rot.mjs"), "process.exit(1)\n")
  writeFileSync(join(d, "t/.gitignore"), "marke-*\n")
  git("add", "tools/haken/pre-commit", "t/gruen.mjs", "t/rot.mjs", "t/.gitignore")
  if (!ohneCommit) git("commit", "-q", "--no-verify", "-m", "basis")
  const schreib = (name, text) => {
    mkdirSync(dirname(join(d, "tools/haken/wachen", name)), { recursive: true })
    writeFileSync(join(d, "tools/haken/wachen", name), text)
  }
  const fahr = (zusatz = {}) => {
    const r = spawnSync("sh", ["tools/haken/pre-commit"], { cwd: d, env: { ...env, ...zusatz }, encoding: "utf8", timeout: 120000 })
    if (r.error?.code === "ENOENT") nichtMessbar("sh nicht gefunden")
    return { rc: r.status, aus: `${r.stdout}${r.stderr}` }
  }
  const marke = (n) => existsSync(join(d, "t", `marke-${n}`))
  return { d, git, schreib, fahr, marke }
}

// 1 und 2: zwei Werte. Dieselbe Lage, einmal mit roter Wache, einmal ohne.
const r1 = repo()
r1.schreib("a.sh", GRUEN("probe-a"))
r1.schreib("b.sh", ROT)
r1.git("add", "tools/haken/wachen/a.sh", "tools/haken/wachen/b.sh")
const l1 = r1.fahr()
const r2 = repo()
r2.schreib("a.sh", GRUEN("probe-a"))
r2.git("add", "tools/haken/wachen/a.sh")
const l2 = r2.fahr()

// 3: Syntaxfehler nach dem ersten Befehl.
const r3 = repo()
r3.schreib("a.sh", KAPUTT)
r3.git("add", "tools/haken/wachen/a.sh")
const l3 = r3.fahr()

// 4: HEAD kennt die Datei, der Index nicht mehr.
const r4 = repo()
r4.schreib("a.sh", GRUEN("probe-a"))
r4.git("add", "tools/haken/wachen/a.sh")
r4.git("commit", "-q", "--no-verify", "-m", "wache")
r4.git("rm", "-q", "--cached", "tools/haken/wachen/a.sh")
const l4 = r4.fahr()

// 5: unverfolgte Datei auf der Platte, vor einer roten Wache einsortiert.
const r5 = repo()
r5.schreib("aa.sh", FREMD)
r5.schreib("zz.sh", ROT)
r5.git("add", "tools/haken/wachen/zz.sh")
const l5 = r5.fahr()

// 6: vorgemerkt ist die gruene Fassung, auf der Platte liegt eine rote.
const r6 = repo()
r6.schreib("m.sh", GRUEN("probe-index"))
r6.git("add", "tools/haken/wachen/m.sh")
r6.schreib("m.sh", PLATTE)
const l6 = r6.fahr()

// 7: alle Dateien des Ordners laufen, je Domaene eine Probe.
const r7 = repo()
for (const d of ["basis", "modul", "stre"]) r7.schreib(`${d}.sh`, GRUEN(`probe-${d}`))
r7.git("add", "tools/haken/wachen/basis.sh", "tools/haken/wachen/modul.sh", "tools/haken/wachen/stre.sh")
const l7 = r7.fahr()

// 8: noch kein Commit, also kein HEAD; die vorgemerkte gruene Wache laeuft.
const r8 = repo({ ohneCommit: true })
r8.schreib("a.sh", GRUEN("probe-a"))
r8.git("add", "tools/haken/wachen/a.sh")
const l8 = r8.fahr()

// 9: der Index nennt eine Wachendatei, deren Inhalt es nicht gibt.
const r9 = repo()
r9.git("update-index", "--add", "--cacheinfo", `100644,${"1".repeat(40)},tools/haken/wachen/x.sh`)
const l9 = r9.fahr()

// 10: der Index selbst ist nicht lesbar, also auch die Liste nicht.
const r10 = repo()
writeFileSync(join(r10.d, "t", "kaputter-index"), "kein Index\n")
const l10 = r10.fahr({ GIT_INDEX_FILE: join(r10.d, "t", "kaputter-index") })

// 11: eine Wachendatei endet mit `exit 0`, nach einer roten Wache.
const r11 = repo()
r11.schreib("a.sh", ROT)
r11.schreib("b.sh", `: > t/marke-exit\nexit 0\n`)
r11.git("add", "tools/haken/wachen/a.sh", "tools/haken/wachen/b.sh")
const l11 = r11.fahr()

// 12: eine verfolgte .sh in einem Unterordner ist keine Domaene und laeuft nicht.
const r12 = repo()
r12.schreib("a.sh", GRUEN("probe-a"))
r12.schreib("alt/x.sh", `: > t/marke-unterordner\n`)
r12.git("add", "tools/haken/wachen/a.sh", "tools/haken/wachen/alt/x.sh")
const l12 = r12.fahr()

// 13 (stre-T-1078): die Satzzahl der Sprachwache kommt aus der Bank. Der echte
// Block aus stre.sh (Index) faehrt im Wegwerf-Repositorium eine Attrappe der
// Bank, die ihre Bilanz wie die echte als letzte Zeile schreibt. Bis dahin
// stand die Zahl fest im Block und veraltete mit jedem neuen Satz.
const SPRACHBLOCK = (() => {
  const t = FRAGMENT.stre ?? ""
  const a = t.indexOf('if waehle "tools/stream-sprachen-bench/bench.mjs"')
  const e = a < 0 ? -1 : t.indexOf("\nfi\n", a)
  return a < 0 || e < 0 ? "" : t.slice(a, e + 4)
})()
function sprachLauf(bilanz, rc = 0) {
  const r = repo()
  mkdirSync(join(r.d, "tools/stream-sprachen-bench"), { recursive: true })
  writeFileSync(join(r.d, "tools/stream-sprachen-bench/bench.mjs"),
    `console.log("  ok   attrappe")\nconsole.log(${JSON.stringify(bilanz)})\nprocess.exit(${rc})\n`)
  r.schreib("stre.sh", SPRACHBLOCK)
  r.git("add", "tools/stream-sprachen-bench/bench.mjs", "tools/haken/wachen/stre.sh")
  const l = r.fahr()
  return { rc: l.rc, zeile: l.aus.split(/\r?\n/).find((z) => z.startsWith("pre-commit:      stream-sprachen-bench")) ?? "" }
}
const s3 = SPRACHBLOCK ? sprachLauf("\n3 bestanden, 0 gescheitert") : null
const s4 = SPRACHBLOCK ? sprachLauf("\n4 bestanden, 0 gescheitert") : null
const s3b = SPRACHBLOCK ? sprachLauf("\n3 bestanden, 0 gescheitert") : null
const s31 = SPRACHBLOCK ? sprachLauf("\n3 bestanden, 1 gescheitert", 1) : null
const sOhne = SPRACHBLOCK ? sprachLauf("fertig") : null

// ------------------------------------------------------------ Urteil

const p = pruefstand("wachen: die Wachen des Vorhakens je Domaene in einer Datei (stre-T-070)")

p.abschnitt(`Erhalt gegen ${ALT}`)
p.gleich(`der Haken auf ${ALT} faehrt 23 benannte Saetze und die Sammlung`, alt.length, 24)
p.gleich("jeder alte Satz steht in Kern oder Wachendatei", alt.filter((s) => !neu.includes(s)).join(", "), "")
p.gleich("jeder benannte Satz steht in der Regression", neu.filter((s) => s !== SCHLEIFE && !REGRESSION.includes(s)).join(", "), "")
p.gleich("die Sammlung steht in der Regression, mindestens 29 Saetze unter scripts",
  REGRESSION.filter((s) => /^scripts\/.+\.test\.mjs$/.test(s)).length >= 29, true)
p.gleich("die Regression faehrt beide Sabotagebaenke",
  ["tools/stream-sabotagen.mjs", "tools/bench-sabotagen.mjs"].filter((s) => !REGRESSION.includes(s)).join(", "), "")
{
  const rg = await import(pathToFileURL(join(HIER, "..", "regression.mjs")).href)
  p.gleich("eine Bank mit Befunden und nicht pruefbaren Sabotagen ist rot, nicht ungemessen",
    rg.urteil("bank", 2, "1274.1 s, Befunde 7, nicht pruefbar 3"), "rot")
  p.gleich("Gegenwert: eine Bank nur mit nicht pruefbaren Sabotagen ist nicht gemessen",
    rg.urteil("bank", 2, "12.0 s, Befunde 0, nicht pruefbar 1"), "nicht gemessen")
  // stre-T-852: S071 brach mit 24b21385 still, die Bank meldete den Anker nur
  // als nicht pruefbar. Ein Anker mit falscher Zahl im Baum ist ein Defekt der
  // Bank, kein fehlender Messwert. Die Fehlertexte kommen aus ersetze()
  // selbst, damit eine neue Form dort diese Proben rot macht.
  const { ersetze } = await import(pathToFileURL(join(HIER, "..", "lib", "ersetze.mjs")).href)
  const fehl0 = ersetze(() => "a", [["scripts/stream/stream-offline.mjs", "streamBase, VIDEO_EXT", ""]], () => true).fehler
  const fehl2 = ersetze(() => "x x", [["tools/pruefe-beta-zip.mjs", "x", ""]], () => true).fehler
  const fehlNeu = ersetze(() => "", [["tools/x.mjs", null, ""]], () => true).fehler
  const ankerZeile = (kopf, fehler) => `  NICHT PRUEFBAR ${kopf}: ${fehler}\n12.0 s, Befunde 0, nicht pruefbar 1`
  // stre-T-880: Die Koepfe kommen aus tools/lib/bankkopf.mjs, wie in den
  // Baenken; eine neue Kopfform dort macht diese Proben rot.
  const { sabotageKopf: sKopf, benchKopf: bKopf, aufrufKopf: aKopf, nurNrAus, nurKennungAus, eigenAbgleich, unbekannteSaetze } = await import(pathToFileURL(join(HIER, "..", "lib", "bankkopf.mjs")).href)
  p.gleich("eine Stream-Bank mit einem Anker 0x statt 1x ist rot, nicht ungemessen",
    rg.urteil("bank", 2, ankerZeile(sKopf(71, "geteilt"), fehl0)), "rot")
  p.gleich("eine Bench-Bank mit einem Anker 2x statt 1x ist rot",
    rg.urteil("bank", 2, ankerZeile(bKopf(12, "paket-grenze"), fehl2)), "rot")
  p.gleich("eine Aufrufprobe, deren Gegenprobe-Anker 0x trifft, ist rot",
    rg.urteil("bank", 2, ankerZeile(aKopf("v15-globale", ["--foundry", "<LEER>"]), `Gegenprobe: ${fehl0}`)), "rot")
  p.gleich("Gegenwert: eine getoetete Aufrufprobe ist nicht gemessen",
    rg.urteil("bank", 2, ankerZeile(aKopf("v15-globale", ["--foundry", "<LEER>"]), "Gegenprobe: getoetet nach 60 s")), "nicht gemessen")
  p.gleich("eine Neuanlage auf eine liegende Datei ist rot",
    rg.urteil("bank", 2, ankerZeile(sKopf(900, "neu"), fehlNeu)), "rot")
  p.gleich("Gegenwert: ein Anker, der nur im alten Stand fehlt, ist nicht gemessen",
    rg.urteil("bank", 2, ankerZeile(sKopf(71, "geteilt"), `im alten Stand ${fehl0}`)), "nicht gemessen")
  p.gleich("der rote Eintrag der Marke nennt den Ankerfehler",
    rg.rotEintrag("tools/stream-sabotagen.mjs", "bank", 2, ankerZeile("S071 geteilt", fehl0)).includes("S071 geteilt: scripts/stream/stream-offline.mjs: Anker 0x statt 1x"), true)
  p.gleich("Gegenwert: ohne Ankerfehler traegt der Eintrag nur die Zaehlzeile",
    rg.rotEintrag("tools/stream-sabotagen.mjs", "bank", 1, "5.0 s, Befunde 1, nicht pruefbar 0"), "tools/stream-sabotagen.mjs: Austritt 1 (Befunde 1, nicht pruefbar 0)")
  // stre-T-1144: --nur-nr waehlt nach der Laufnummer S###, mit Bereichen.
  const nurNr = (roh, anzahl) => { try { const s = nurNrAus?.(roh, anzahl); return s === null ? null : [...s].sort((a, b) => a - b).join(",") } catch (e) { return e instanceof RangeError ? `wirft: ${e.message}` : `kein RangeError: ${e}` } }
  p.gleich("P1 --nur-nr: Liste, Praefix S, fuehrende Nullen und Bereich", nurNr("175,S176,180-182,s0177,175", 3000), "175,176,177,180,181,182")
  p.gleich("P1 --nur-nr: ohne Schalter null", nurNr(null, 3000), null)
  const wirftNr = (roh) => String(nurNr(roh, 200)).startsWith("wirft: --nur-nr")
  p.gleich("P2 --nur-nr: leer, Unsinn, 0, umgekehrter Bereich und zu grosse Nummer werfen mit Meldung",
    ["", "x", "0", "5-3", "201", "1,,2", "3-", "S"].map(wirftNr).join(","), "true,true,true,true,true,true,true,true")
  // stre-T-1145: --nur-kennung waehlt nach dem Feld kennung (Lnnn). Ein Bereich
  // ueber eine gestrichene Nummer waehlt die vorhandenen und nennt die fehlenden.
  // T9 ist bekannt, damit "L6-T9" nur an der Praefixpruefung scheitern kann.
  const BEKANNT = new Map([["L6", 10], ["L106", 20], ["L109", 23], ["L110", 24], ["T9", 30]])
  const nurKennung = (roh) => { try { const r = nurKennungAus?.(roh, BEKANNT); return r === null ? null : `${[...r.nummern].sort((a, b) => a - b).join(",")} fehlt ${r.fehlt.join(",")}` } catch (e) { return e instanceof RangeError ? `wirft: ${e.message}` : `kein RangeError: ${e}` } }
  p.gleich("K1 --nur-kennung: Liste, Bereich mit gestrichener Nummer, doppelte zaehlen einmal",
    nurKennung("L6, L106-L109,l6,L109-110"), "10,20,23,24 fehlt L107,L108")
  p.gleich("K1 --nur-kennung: ohne Schalter null", nurKennung(null), null)
  const wirftKennung = (roh) => String(nurKennung(roh)).startsWith("wirft: --nur-kennung")
  p.gleich("K2 --nur-kennung: leer, Unsinn, unbekannt, umgekehrter Bereich, Bereichsende unbekannt und fremdes Praefix werfen mit Meldung",
    ["", "x", "L999", "L109-L106", "L106-L999", "L6-T9", "L6,,L106", "L6-", "6"].map(wirftKennung).join(","), "true,true,true,true,true,true,true,true,true")
  p.gleich("K2 --nur-kennung: die Meldung nennt die unbekannte Kennung", /: L999 is not in the table/.test(String(nurKennung("L6,L999"))), true)
  // stre-T-880: Eine Zieldatei, die im Baum fehlt, ist ein Ankerfehler wie
  // eine falsche Trefferzahl, kein Werkzeugfehler (bis hierher in der
  // Bench-Bank "Werkzeugfehler: ENOENT" und damit nicht gemessen).
  const wirf = (code) => () => { throw Object.assign(new Error(`${code}: open 'x'`), { code }) }
  let fehlt
  try { fehlt = ersetze(wirf("ENOENT"), [["tools/weg.mjs", "a", "b"]], () => false).fehler } catch (e) { fehlt = `wirft ${e.code}` }
  p.gleich("eine fehlende Zieldatei ist ein Ankerfehler mit Trefferzahl 0",
    fehlt, "tools/weg.mjs: Anker 0x statt 1x (Datei fehlt)")
  let fehlt2
  try { fehlt2 = ersetze(wirf("ENOENT"), [["tools/weg.mjs", "a", "b", 2]], () => false).fehler } catch (e) { fehlt2 = `wirft ${e.code}` }
  p.gleich("die verlangte Anzahl steht im Befund", fehlt2, "tools/weg.mjs: Anker 0x statt 2x (Datei fehlt)")
  p.gleich("Gegenwert: eine vorhandene Datei mit richtigem Anker wird ersetzt wie bisher",
    ersetze(() => "x a y", [["tools/da.mjs", "a", "b"]], () => true).neu?.get("tools/da.mjs"), "x b y")
  let anders
  try { anders = ersetze(wirf("EACCES"), [["tools/da.mjs", "a", "b"]], () => true).fehler ?? "kein Fehler" } catch (e) { anders = `wirft ${e.code}` }
  p.gleich("Gegenwert: ein anderer Lesefehler wird weiter geworfen", anders, "wirft EACCES")
  // Slop-Audit 2026-12-03 Befund 18: nr ausserhalb 1 bis anzahl lieferte
  // still "a X bYa X b" statt eines Fehlers.
  const stelle = (nr) => ersetze(() => "a X b", [["f.mjs", "X", "Y", 1, nr]], () => true)
  p.gleich("eine Stelle nr ausserhalb 1 bis anzahl ist ein Befund", stelle(2).fehler, "f.mjs: Stelle nr 2 ausserhalb 1 bis 1")
  p.gleich("Gegenwert: eine Stelle nr innerhalb wird ersetzt", stelle(1).neu?.get("f.mjs"), "a Y b")
  // Kalt-Review 2 stre-T-880: auch Untergrenze und Ganzzahl festhalten.
  p.gleich("eine Stelle nr 0 ist ein Befund", stelle(0).fehler, "f.mjs: Stelle nr 0 ausserhalb 1 bis 1")
  // 1.5 bei anzahl 2: innerhalb der Grenzen, nur die Ganzzahlpruefung faengt es.
  p.gleich("eine Stelle nr, die keine ganze Zahl ist, ist ein Befund",
    ersetze(() => "a X X", [["f.mjs", "X", "Y", 2, 1.5]], () => true).fehler, "f.mjs: Stelle nr 1.5 ausserhalb 1 bis 2")
  p.gleich("die Marke einer fehlenden Datei nennt (Datei fehlt)",
    rg.rotEintrag("tools/bench-sabotagen.mjs", "bank", 2, ankerZeile(bKopf(3, "v15-globale"), fehlt)).endsWith("tools/weg.mjs: Anker 0x statt 1x (Datei fehlt)"), true)
  // Slop-Audit Befund 56: ein leerer Anker fuellte die Suchschleife bis zum
  // RangeError (gemessen, Kindprozess mit Zeitgrenze, stre-T-880).
  let leer
  try { leer = ersetze(() => "abc", [["f.mjs", "", "Y"]], () => true).fehler } catch (e) { leer = `wirft ${e.name}` }
  p.gleich("ein leerer Anker ist ein Befund", leer, "f.mjs: leerer Anker")
  p.gleich("eine Bench-Sabotage mit leerem Anker ist rot",
    rg.urteil("bank", 2, ankerZeile(bKopf(3, "v15-globale"), leer)), "rot")
  p.gleich("eine Bench-Sabotage mit falscher Stelle ist rot",
    rg.urteil("bank", 2, ankerZeile(bKopf(3, "v15-globale"), stelle(2).fehler)), "rot")
  p.gleich("eine Bench-Sabotage auf eine fehlende Datei ist rot",
    rg.urteil("bank", 2, ankerZeile(bKopf(3, "v15-globale"), fehlt)), "rot")
  p.gleich("eine Aufrufprobe, deren Gegenprobe-Datei fehlt, ist rot",
    rg.urteil("bank", 2, ankerZeile(aKopf("v15-globale", ["<LEER>"]), `Gegenprobe: ${fehlt}`)), "rot")
  // Die Kopfformen der Baenke, festgehalten (Kalt-Review stre-T-852).
  p.gleich("der Kopf der Stream-Bank ist S mit drei Ziffern und dem Satz", sKopf(71, "geteilt"), "S071 geteilt")
  p.gleich("der Kopf der Bench-Bank ist B mit der Nummer und dem Bench", bKopf(12, "paket-grenze"), "B12 paket-grenze")
  p.gleich("der Kopf einer Aufrufprobe nennt Bench, Argumente und Umgebung",
    aKopf("v15-globale", ["--foundry", "<LEER>"], { BENEOS_FOUNDRY_ORTE: "x" }), "Aufruf v15-globale --foundry <LEER> BENEOS_FOUNDRY_ORTE=x")
  p.gleich("Grenzfall: ein Aufruf-Kopf mit Doppelpunkt ist bei einem Ankerfehler rot",
    rg.urteil("bank", 2, ankerZeile(aKopf("v15-globale", ["C:\\Foundry\\Data"]), `Gegenprobe: ${fehl0}`)), "rot")
  p.gleich("Gegenwert: derselbe Kopf mit getoeteter Gegenprobe ist nicht gemessen",
    rg.urteil("bank", 2, ankerZeile(aKopf("v15-globale", ["C:\\Foundry\\Data"]), "Gegenprobe: getoetet nach 60 s: weg")), "nicht gemessen")
  p.gleich("das Protokoll einer Bank traegt jede Befundzeile, nicht nur das Ende",
    rg.auszug("bank", ["  BEFUND S1 a: x", ...Array(20).fill("  ok y"), "Befunde 1, nicht pruefbar 0"].join("\n")).includes("  BEFUND S1 a: x"), true)
  // MO-213: Ein Name in EIGENPROBEN ohne Probe im ungestoerten Satz und ein
  // Satzschluessel ohne Satz enden als Befund, statt still mitgezaehlt zu werden.
  const abgleich = (eigen, proben) => { try { return JSON.stringify(eigenAbgleich?.(eigen, new Set(proben)) ?? "fehlt") } catch (e) { return `wirft ${e.message}` } }
  const unbekannt = (eigen, alle) => { try { return JSON.stringify(unbekannteSaetze?.(eigen, alle) ?? "fehlt") } catch (e) { return `wirft ${e.message}` } }
  p.gleich("E1 EIGENPROBEN: ein Name ohne Probe ist verwaist",
    abgleich({ a: "Grund", b: "Grund" }, ["a", "c"]), JSON.stringify({ gemessen: ["a"], verwaist: ["b"] }))
  p.gleich("E2 EIGENPROBEN Gegenwert: ein gemessener Name ist nicht verwaist",
    abgleich({ a: "Grund" }, ["a", "c"]), JSON.stringify({ gemessen: ["a"], verwaist: [] }))
  p.gleich("E3 EIGENPROBEN: gemessen zaehlt nur Namen mit Probe",
    abgleich({ a: "Grund", b: "Grund", d: "Grund" }, ["d", "a"]), JSON.stringify({ gemessen: ["a", "d"], verwaist: ["b"] }))
  p.gleich("E9 EIGENPROBEN: ein Satzschluessel ausserhalb der Satzliste ist unbekannt",
    unbekannt({ kindlauf: {}, "mo213-gibtsnicht": {} }, ["maske", "kindlauf"]), JSON.stringify(["mo213-gibtsnicht"]))
  p.gleich("E10 EIGENPROBEN Gegenwert: ein bekannter Satz ist nicht unbekannt",
    unbekannt({ kindlauf: {} }, ["maske", "kindlauf"]), JSON.stringify([]))
  const zeilenE11 = ["  BEFUND EIGENPROBE kindlauf ohne Probe: erfunden", "  BEFUND EIGENPROBEN: Satz gibtsnicht gibt es nicht"]
  const auszugE11 = rg.auszug("bank", [...zeilenE11, ...Array(20).fill("  ok y"), "Befunde 2, nicht pruefbar 0"].join("\n"))
  p.gleich("E11 das Protokoll einer Bank traegt beide Befundzeilen zu EIGENPROBEN",
    zeilenE11.every((z) => auszugE11.includes(z)), true)
  // MO-090: Die gemeinsame Marke liest die Pruefzeit-Wache, sie gehoert allein
  // dem Nachtlauf. Ein Handlauf schreibt in seinen eigenen Baum, auch im
  // Hauptklon, wo git-dir und common-dir derselbe Ordner sind.
  p.gleich("mit --nachtlauf liegt die Marke im gemeinsamen git-Ordner",
    rg.markenZiel(["--nachtlauf"], "C:/k/.git", "C:/k/.git/worktrees/b"), join("C:/k/.git", "beneos-nachtlauf.json"))
  p.gleich("Gegenwert: ohne --nachtlauf liegt die Marke im eigenen Baum, auch im Hauptklon unter anderem Namen",
    rg.markenZiel([], "C:/k/.git", "C:/k/.git"), join("C:/k/.git", "beneos-regression.json"))
  p.gleich("ohne --nachtlauf liegt die Marke im git-Ordner des Paketbaums, nicht im gemeinsamen",
    rg.markenZiel([], "C:/k/.git", "C:/k/.git/worktrees/b"), join("C:/k/.git/worktrees/b", "beneos-regression.json"))
  // MO-092: --nachtlauf gilt nur im Nachtbaum _wt/modu-nachtlauf. Ein Handlauf
  // mit kopierter Befehlszeile ersetzte sonst die Marke der Pruefzeit-Wache.
  const abweisung = typeof rg.nachtlaufAbweisung === "function" ? rg.nachtlaufAbweisung : null
  p.gleich("--nachtlauf in einem Paketbaum wird abgewiesen",
    Boolean(abweisung?.(["--nachtlauf"], "C:/x/_wt/modu-mo092")), true)
  p.gleich("Gegenwert: --nachtlauf im Nachtbaum _wt/modu-nachtlauf gilt",
    abweisung ? abweisung(["--nachtlauf"], "C:/x/_wt/modu-nachtlauf") : "keine Abweisung exportiert", "")
  p.gleich("Gegenwert: ohne --nachtlauf wird kein Baum abgewiesen",
    abweisung ? abweisung([], "C:/x/_wt/modu-mo092") : "keine Abweisung exportiert", "")
  {
    // Gespawnt wird nur, wenn der eigene Baum abgewiesen wird. Sonst startete
    // die Probe eine volle Regression und schriebe die Nachtmarke: vor dem Fix
    // (Abweisung fehlt) wie im Nachtbaum selbst.
    const wurzel = resolve(HIER, "..", "..")
    const eigene = abweisung ? abweisung(["--nachtlauf"], wurzel) : ""
    if (abweisung && !eigene) {
      p.gleich("--nachtlauf aus diesem Baum: entfaellt im Nachtbaum", wurzel.replace(/\\/g, "/").endsWith("_wt/modu-nachtlauf"), true)
    } else {
      // Die Marke schreibt erst das Ende eines vollen Laufs. Endet der Lauf
      // vor `--liste` mit der Abweisung, hat er sie nicht beruehrt; ein
      // Vergleich der Datei waere in der Kopie der Sabotagebank (ohne .git)
      // immer leer wahr und bewachte nichts.
      // `--liste` vorn: fehlt die Pruefung oder steht sie nicht zuerst, gibt
      // der Lauf nur die Liste aus (Austritt 0) und startet keine Regression,
      // die am Ende die Marke schriebe.
      const r = abweisung
        ? spawnSync(process.execPath, [join(HIER, "..", "regression.mjs"), "--liste", "--nachtlauf"], { cwd: wurzel, encoding: "utf8", timeout: 60000 })
        : { status: null, stderr: "" }
      p.gleich("--nachtlauf aus einem Paketbaum endet mit Austritt 1", r.status, 1)
      p.gleich("und nennt den Grund", /nur im Nachtbaum/.test(String(r.stderr)), true)
    }
  }
  // MO-093: Ein Handlauf aus PowerShell hat nur Git\cmd im PATH, die
  // Haken-Saetze starten aber `sh`. Die Regression setzt den sh-Pfad selbst,
  // wie bisher nur die geplante Aufgabe (regression-planen.ps1).
  if (process.platform === "win32") {
    const sh = typeof rg.shPfad === "function" ? rg.shPfad : null
    // git und sh laufen ausserhalb des Repos und ohne GIT_* (unter dem Haken
    // steht GIT_DIR): sonst wertet die Lesemenge sie als Fremdprozess, und der
    // Satz wird unbestimmt.
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^path$/i.test(k) && !/^GIT_/.test(k)))
    const execPfad = execFileSync("git", ["--exec-path"], { cwd: tmpdir(), env: { ...env, Path: process.env.PATH }, encoding: "utf8" }).trim()
    const gitWurzel = dirname(dirname(dirname(execPfad)))
    const handPfad = `C:\\Windows\\System32;${join(gitWurzel, "cmd")}`
    const neu = sh ? sh({ Path: handPfad }, { gitExecPath: () => execPfad }) : null
    p.gleich("ohne sh im PATH liefert shPfad einen PATH, in dem sh.exe liegt",
      typeof neu === "string" && neu.split(";").some((e) => e && existsSync(join(e, "sh.exe"))), true)
    p.gleich("Gegenwert: steht sh schon im PATH, liefert shPfad null",
      sh ? sh({ Path: `${join(gitWurzel, "usr", "bin")};${handPfad}` }, { gitExecPath: () => execPfad }) : "kein shPfad exportiert", null)
    // Verhalten: ein Kind mit dem PATH eines Handlaufs findet sh erst mit dem
    // gelieferten PATH.
    const kind = [
      `import { spawnSync } from "node:child_process"`,
      `const rg = await import(${JSON.stringify(pathToFileURL(join(HIER, "..", "regression.mjs")).href)})`,
      `const pfad = typeof rg.shPfad === "function" ? rg.shPfad(process.env) : null`,
      `const r = spawnSync("sh", ["-c", "echo ok"], { env: { ...process.env, Path: pfad ?? process.env.Path }, encoding: "utf8" })`,
      `console.log(String(r.stdout ?? "").trim() || String(r.error?.code ?? "leer"))`,
    ].join("\n")
    const k = spawnSync(process.execPath, ["--input-type=module", "-e", kind], { cwd: tmpdir(), env: { ...env, Path: handPfad }, encoding: "utf8", timeout: 60000 })
    p.gleich("ein Handlauf mit nur Git\\cmd im PATH startet sh mit dem gelieferten PATH", String(k.stdout).trim(), "ok")
    // Struktur: hauptprogramm setzt den Pfad nach der Abweisung und vor dem
    // ersten Satz. Ein Verhaltensbeweis dafuer waere eine volle Regression.
    const quelle = readFileSync(join(HIER, "..", "regression.mjs"), "utf8")
    const haupt = quelle.slice(quelle.indexOf("function hauptprogramm("))
    const setzt = haupt.indexOf("shPfad(process.env)")
    p.gleich("hauptprogramm setzt den sh-Pfad nach der Abweisung und vor dem ersten Satz",
      setzt > haupt.indexOf("nachtlaufAbweisung(argv") && setzt < haupt.indexOf("for (const { satz, art } of regressionsliste(\"platte\"))"), true)
  } else {
    p.gleich("sh-Pfad (MO-093): entfaellt ausserhalb von Windows", true, true)
  }
}
p.gleich("die Regression faehrt jeden Zuruf-Satz der Bank einzeln (doppelwache, vorpush, vertrag, betreffkennung)",
  ["doppelwache", "vorpush", "vertrag-manifest", "vertrag-adresse", "betreffkennung"]
    .filter((s) => !REGRESSION.includes(`tools/stream-sabotagen.mjs --satz ${s}`)).join(", "), "")
p.gleich("kein Satz steht zweimal", neu.filter((s, i) => neu.indexOf(s) !== i).join(", "), "")
p.gleich("der Kern faehrt keine Wache selbst", saetze(KERNTEXT).join(", "), "")
for (const d of Object.keys(MINDEST)) {
  const hier = FRAGMENT[d] === undefined ? [] : saetze(FRAGMENT[d])
  p.gleich(`${d}.sh faehrt mindestens ${MINDEST[d]} Saetze`, hier.length >= MINDEST[d], true)
  p.gleich(`${d}.sh faehrt nur Saetze seiner Domaene`, hier.filter((s) => domaeneVon(s) !== d && s !== "tools/haken/wachen.test.mjs").join(", "), "")
}

p.abschnitt("Auswahl nach Lesemenge (G11)")
p.gleich("jeder benannte Satz faehrt nur hinter waehle mit seinem Namen",
  Object.entries(FRAGMENT).flatMap(([d, t]) => ohneWaehle(t).map((s) => `${d}: ${s}`)).join(", "), "")
p.gleich("die Sammlung fragt waehle je Satz", /^\s*waehle "\$datei"/m.test(FRAGMENT.stre ?? ""), true)
p.gleich("der Kern kennt waehle, spur_node und die Nachmessung",
  ["waehle() {", "spur_node() {", "--nachmessen", "beneos-haken-zeiten.tsv"].filter((s) => !KERNTEXT.includes(s)).join(", "), "")
// Kern von der Platte, Wachendatei aus dem Index: ein aelterer Kern ohne waehle
// liesse jedes `if waehle` still falsch werden (Kalt-Review MO-086). Das
// Verhalten haelt lesemenge.test fest, hier steht, dass jede Datei den Waechter traegt.
p.struktur("jede Wachendatei mit waehle prueft vor dem ersten Satz, ob der Kern waehle kennt",
  Object.entries(FRAGMENT).filter(([, t]) => {
    const erst = t.search(/^\s*if waehle /m)
    const wache = t.indexOf("if ! command -v waehle >/dev/null 2>&1; then")
    return erst >= 0 && !(wache >= 0 && wache < erst)
  }).map(([d]) => d).join(", "), "")

p.abschnitt("Lader im Wegwerf-Repositorium")
p.gleich("rote Wache in einer Wachendatei: Haken endet rot", l1.rc, 1)
p.gleich("rote Wache: die Meldung nennt sie", l1.aus.includes("pre-commit: ROT  probe-rot"), true)
p.gleich("rote Wache: die andere Datei laeuft trotzdem", l1.aus.includes("pre-commit: ok  probe-a"), true)
p.gleich("ohne die rote Wache: Haken endet gruen", l2.rc, 0)
p.gleich("ohne die rote Wache: die gruene laeuft", l2.aus.includes("pre-commit: ok  probe-a"), true)
p.gleich("Syntaxfehler: Haken endet rot", l3.rc, 1)
p.gleich("Syntaxfehler: die Meldung nennt die Datei", l3.aus.includes("Syntaxfehler in der Wachendatei tools/haken/wachen/a.sh"), true)
p.gleich("Syntaxfehler: nichts aus der Datei laeuft an", r3.marke("kaputt") || l3.aus.includes("probe-kaputt"), false)
p.gleich("HEAD kennt die Wachendatei, der Index nicht: Haken endet rot", l4.rc, 1)
p.gleich("HEAD kennt, Index nicht: die Meldung nennt die Datei", l4.aus.includes("tools/haken/wachen/a.sh fehlt im Index, HEAD kennt sie aber"), true)
p.gleich("unverfolgte Wachendatei laeuft nicht", r5.marke("fremd"), false)
p.gleich("unverfolgte Wachendatei: die rote verfolgte sperrt weiter", l5.rc, 1)
p.gleich("geaenderte Wachendatei: die vorgemerkte Fassung laeuft", l6.aus.includes("pre-commit: ok  probe-index"), true)
p.gleich("geaenderte Wachendatei: die Fassung der Platte laeuft nicht", r6.marke("platte") || l6.aus.includes("probe-platte"), false)
p.gleich("geaenderte Wachendatei: Haken endet gruen", l6.rc, 0)
p.gleich("alle Wachendateien laufen", ["basis", "modul", "stre"].filter((d) => !l7.aus.includes(`pre-commit: ok  probe-${d}`)).join(", "), "")
p.gleich("alle Wachendateien laufen: Haken endet gruen", l7.rc, 0)
p.gleich("ohne HEAD: Haken endet gruen", l8.rc, 0)
p.gleich("ohne HEAD: die vorgemerkte Wache laeuft", l8.aus.includes("pre-commit: ok  probe-a"), true)
p.gleich("Wachendatei nicht aus dem Index lesbar: Haken endet rot", l9.rc, 1)
// Seit MO-136 spielt der Kern den ganzen Index vor dem ersten Satz aus; ein
// fehlender Blob bricht dort ab, und git nennt die Datei.
p.gleich("nicht lesbar: die Indexkopie bricht ab und nennt die Datei",
  l9.aus.includes("pre-commit: ROT  der Index liess sich nicht ausspielen, kein Satz lief") && l9.aus.includes("tools/haken/wachen/x.sh"), true)
p.gleich("Index kaputt: Haken endet rot", l10.rc, 1)
p.gleich("Index kaputt: die Indexkopie bricht ab, kein Satz lief", l10.aus.includes("pre-commit: ROT  der Index liess sich nicht ausspielen, kein Satz lief"), true)
p.gleich("exit 0 in einer Wachendatei: Haken endet rot", l11.rc, 1)
p.gleich("exit 0: die Meldung nennt die Datei", l11.aus.includes("die Wachendatei tools/haken/wachen/b.sh hat den Haken vorzeitig beendet"), true)
p.gleich("exit 0: die Datei lief wirklich", r11.marke("exit"), true)
p.gleich("Unterordner: die Datei darin laeuft nicht", r12.marke("unterordner") || l12.aus.includes("alt/x.sh"), false)
p.gleich("Unterordner: die Datei daneben laeuft", l12.aus.includes("pre-commit: ok  probe-a"), true)
p.abschnitt("Satzzahl der Sprachwache (stre-T-1078)")
p.gleich("stre.sh traegt den Block der Sprachwache", SPRACHBLOCK.length > 0, true)
p.gleich("die Satzzahl kommt aus der Bilanz der Bank", s3?.zeile, "pre-commit:      stream-sprachen-bench, 3 Saetze")
p.gleich("ein Satz mehr in der Bank aendert die Ausgabe", s4?.zeile, "pre-commit:      stream-sprachen-bench, 4 Saetze")
p.gleich("Gegenwert: bei unveraenderter Bank bleibt die Ausgabe gleich", Boolean(s3b?.zeile) && s3b.zeile === s3?.zeile, true)
p.gleich("gescheiterte Saetze zaehlen mit, und die rote Bank bleibt rot",
  `${s31?.zeile} rc ${s31?.rc}`, "pre-commit:      stream-sprachen-bench, 4 Saetze rc 1")
p.gleich("ohne Bilanzzeile nennt die Ausgabe keine Zahl", sOhne?.zeile, "pre-commit:      stream-sprachen-bench, Satzzahl nicht lesbar")
if (process.env.WACHEN_ZEIG) console.log([l1, l2, l3, l4, l5, l6, l7, l8, l9, l10, l11, l12][Number(process.env.WACHEN_ZEIG) - 1]?.aus)

p.abschnitt("Quelle unter dem Haken (MO-130)")
{
  // Gemessen am 04.12.2026: git setzt dem Haken im Haupt-Klon nur
  // GIT_INDEX_FILE=.git/index, beim Teilcommit einen eigenen Index, im
  // verlinkten Baum GIT_DIR und GIT_INDEX_FILE absolut. In jedem Fall muss
  // dieser Satz die vorgemerkte Fassung lesen, nicht die Platte. Eine Kopie
  // dieses Satzes laeuft im Wegwerf-Repo im Zeigemodus.
  const d = mkdtempSync(join(tmpdir(), "wachen-quelle-"))
  temp.push(d)
  const haupt = join(d, "haupt"), baum = join(d, "baum")
  const git = (cwd, zusatz, ...a) => execFileSync("git", ["-c", "user.name=wachen", "-c", "user.email=wachen@example.invalid",
    "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", ...a], { cwd, env: { ...env, ...zusatz }, encoding: "utf8" }).trim()
  const x = (wurzel) => join(wurzel, "tools/haken/wachen/x.sh")
  mkdirSync(join(haupt, "tools/haken/wachen"), { recursive: true })
  mkdirSync(join(haupt, "tools/lib"), { recursive: true })
  writeFileSync(join(haupt, "tools/haken/wachen.test.mjs"), readFileSync(fileURLToPath(import.meta.url)))
  writeFileSync(join(haupt, "tools/lib/foundry-attrappe.mjs"), readFileSync(join(HIER, "..", "lib", "foundry-attrappe.mjs")))
  writeFileSync(join(haupt, "tools/haken/pre-commit"), KERNTEXT)
  writeFileSync(x(haupt), "# BASIS\n")
  git(haupt, {}, "init", "-q")
  git(haupt, {}, "add", "tools")
  git(haupt, {}, "commit", "-q", "--no-verify", "-m", "basis")
  git(haupt, {}, "worktree", "add", "-q", "--detach", baum, "HEAD")
  for (const w of [haupt, baum]) {
    writeFileSync(x(w), "# INDEX\n")
    git(w, {}, "add", "tools/haken/wachen/x.sh")
    writeFileSync(x(w), "# PLATTE\n")
  }
  const baumGit = git(baum, {}, "rev-parse", "--absolute-git-dir")
  // Der Teilcommit (`git commit -- <pfad>`) prueft einen eigenen Index.
  const teilIndex = join(baumGit, "next-index-probe.lock")
  copyFileSync(join(baumGit, "index"), teilIndex)
  const blob = execFileSync("git", ["hash-object", "-w", "--stdin"], { cwd: baum, env, input: "# INDEX2\n", encoding: "utf8" }).trim()
  git(baum, { GIT_INDEX_FILE: teilIndex }, "update-index", "--cacheinfo", `100644,${blob},tools/haken/wachen/x.sh`)

  // Ein Arbeitsbaum ohne `.git` neben dem Repo, wie ihn GIT_DIR und
  // GIT_WORK_TREE zusammen beschreiben; auf der Platte steht PLATTE.
  const fremd = join(d, "fremd")
  mkdirSync(join(fremd, "tools/haken/wachen"), { recursive: true })
  mkdirSync(join(fremd, "tools/lib"), { recursive: true })
  for (const f of ["tools/haken/wachen.test.mjs", "tools/lib/foundry-attrappe.mjs", "tools/haken/pre-commit"]) copyFileSync(join(haupt, f), join(fremd, f))
  writeFileSync(x(fremd), "# PLATTE\n")

  const liest = (cwd, zusatz) => {
    const r = spawnSync(process.execPath, ["tools/haken/wachen.test.mjs", "--quelle-zeigen"],
      { cwd, env: { ...env, ...zusatz }, encoding: "utf8", timeout: 60_000 })
    const m = /^QUELLE (.*)$/m.exec(r.stdout ?? "")
    if (!m) return `keine Quelle (rc ${r.status})`
    const q = JSON.parse(m[1])
    return `${q.art}: ${(q.fragment.x ?? "").trim()}`
  }
  p.gleich("Gegenprobe ohne Git-Variablen: der verlinkte Baum liest den Index", liest(baum, {}), "Index: # INDEX")
  p.gleich("verlinkter Baum mit GIT_DIR des Hakens: der Satz liest den Index", liest(baum, { GIT_DIR: baumGit, GIT_INDEX_FILE: join(baumGit, "index") }), "Index: # INDEX")
  p.gleich("Haupt-Klon mit relativem GIT_INDEX_FILE: der Satz liest den Index", liest(haupt, { GIT_INDEX_FILE: ".git/index" }), "Index: # INDEX")
  p.gleich("Teilcommit im verlinkten Baum: der Satz liest den Index des Commits", liest(baum, { GIT_DIR: baumGit, GIT_INDEX_FILE: teilIndex }), "Index: # INDEX2")
  p.gleich("GIT_DIR und GIT_WORK_TREE auf einen Baum ohne .git: der Satz liest den Index", liest(fremd, { GIT_DIR: join(haupt, ".git"), GIT_WORK_TREE: fremd }), "Index: # INDEX")
}

p.ende()
