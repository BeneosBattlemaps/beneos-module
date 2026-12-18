/**
 * DER HAKEN WAEHLT SEINE SAETZE NACH GEMESSENER LESEMENGE (MO-086, G11).
 *
 * Seit G11 (beneos-guardian, 29.11.2026) faehrt `tools/haken/pre-commit` einen
 * Satz nur, wenn der Commit seine Lesemenge beruehrt. Die Lesemenge misst
 * `lesespur.mjs`, die Auswahl trifft `lesemenge.mjs --auswahl`. Dieser Satz
 * faehrt den ECHTEN Kern (die vorgemerkte Fassung von pre-commit,
 * lesemenge.mjs, lesespur.mjs) in einem Wegwerf-Repo und haelt fest:
 *
 *   Zwei Werte. Ein Commit an einer Datei der Lesemenge startet den Satz,
 *     ein Commit nur an einer fremden Datei startet ihn nicht.
 *   Unbestimmt. Ein Satz mit Fremdprozess im Repo laeuft unter seinem alten
 *     Ausloeser; Austritt 2 beim Messen macht einen Satz unbestimmt.
 *   Wachstum. Liest ein gefahrener Satz mehr als eingetragen, ist der Haken
 *     rot. Eine unverfolgte gelesene Datei steht in der Lesemenge: wird sie
 *     vorgemerkt, laeuft der Satz; fehlt sie spaeter, ist das kein Wachstum.
 *   Kern ohne waehle. Der Waechter der Wachendateien macht den Haken rot,
 *     wenn der Kern von der Platte `waehle` nicht kennt.
 *   Deckung. Datei- und Ordnerform beruehren sich beidseitig, `tools/a`
 *     beruehrt `tools/ab` nicht. `git rev-parse <rev>:<pfad>` und `:0:<pfad>`
 *     zaehlen als Lesestelle, `git show HEAD` ohne Pfad macht unbestimmt.
 *   Status (MO-087). Eine Auflistung (`x/` aus readdir oder `git ls-files`)
 *     loest bei A, D, R, C und T aus, bei M nicht: der Inhalt einer Datei
 *     aendert keine Auflistung. Eine Inhaltslesung (`x/**` aus einer
 *     Ordnerkopie, `ls-files -s`, `ls-tree` ohne `--name-only`, `rev-parse`
 *     mit Ordnerpfad, `cat-file --batch`) loest bei jedem Status aus. Die
 *     Nachmessung zaehlt eine neue Dateilesung unter einer Auflistung als
 *     Wachstum.
 *   Fremdes GIT_DIR (MO-131). Ein Kind mit GIT_DIR auf ein fremdes Repo
 *     liest dessen Pfade, nicht unsere; sie fehlen in der Lesemenge. Unser
 *     git-dir, unser common-dir und ein Arbeitsbaum in der Wurzel zaehlen
 *     weiter. Ohne bekannte Orte bleibt jedes GIT_DIR streng im Repo.
 *   Indexkopie (MO-136). Der Haken faehrt jeden Satz und --schreiben misst
 *     ihn in einer vollen Kopie des Index. Eine unverfolgte Vorzugsdatei
 *     (cfg.local.json) verdeckt eine vorgemerkte kaputte cfg.json nicht mehr.
 *     Ein Satz sieht dort kein .git und kein GIT_*, dafuer VORHAKEN_GIT_DIR,
 *     VORHAKEN_GIT_INDEX und BENEOS_PROGRAMMING. paket-grenze-bench endet
 *     ohne Repo mit 2 statt still mit 0.
 *   Tabelle AUSLOESER (MO-166). Ein Satz mit `nachts` laeuft nie im Commit,
 *     auch nicht, wenn er selbst vorgemerkt ist; beruehrt der Commit seinen
 *     Hinweis oder seine Lesemenge, nennt ihn der Haken fuer die
 *     PRUEFAUSWAHL, eine fremde Datei nicht. Fehlt er in der Indexkopie,
 *     laeuft er doch und der Haken ist rot. `pfade` ersetzt die Lesemenge,
 *     auch bei einem unbestimmten Satz; `x/**` greift bei einer geaenderten
 *     Datei, `x/` nicht. Ein Eintrag ohne beides aendert nichts.
 *   Neuer Satz. Ohne Eintrag laeuft er und der Haken ist rot.
 *   Sperrklinken. Ein zusaetzlicher unbestimmter Satz und ein zusaetzlicher
 *     Satz mit Sabotagelaeufer machen den Haken rot und nennen den Satz;
 *     unveraendert bleibt er gruen.
 *   Spur. Ein Probesatz liest ueber einen benannten ESM-Import, fs.promises,
 *     readdir, `new Function` aus einer gelesenen Datei und `git show :pfad`;
 *     die Spur nennt jeden Pfad. Ohne `syncBuiltinESMExports` fehlt der
 *     benannte Import (Kalt-Review MO-086: 8 statt 135 Pfade bei stream-geteilt).
 *   NODE_OPTIONS (MO-199). messen() und die Helfer behalten ein aeusseres
 *     NODE_OPTIONS (Heapgrenze, Preload) und ersetzen nur eine Lesespur; ein
 *     Kind mit eigener Heapgrenze behaelt seine, eines ohne bekommt die aeussere.
 *   G10. Der commit-msg-Haken lehnt einen Merge in stream-beta ab, der eine
 *     neue Testdatei ohne `G10: <pfad> <URTEIL>` bringt, und laesst ihn mit
 *     der Zeile durch. Fehlt das Werkzeug, sperrt er den Merge laut, ein
 *     gewoehnlicher Commit geht durch (MO-101); das prueft der Satz immer.
 *
 * Austritte: 0 gruen, 1 rot, 2 nicht gemessen (das G10-Werkzeug aus dem Hub
 * liegt nicht auf diesem Rechner; die Sperre mit Werkzeug ist dort nicht
 * pruefbar, die Sperre ohne Werkzeug schon).
 */

import { execFileSync, spawnSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { pruefstand } from "../lib/foundry-attrappe.mjs"
import { programmierordner } from "../lib/programmierordner.mjs"
import { messen as messenLm, mitEigenerSpur } from "./lesemenge.mjs"

const WURZEL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
// Der Hub liegt neben diesem Klon im Programmierordner (MO-101, Regel in
// tools/lib/programmierordner.mjs); bis zum Umzug stand hier ein J:-Pfad.
const PROGRAMMIERORDNER = programmierordner(WURZEL)
const G10_WERKZEUG = PROGRAMMIERORDNER
  ? `${PROGRAMMIERORDNER}/beneos-claude-hub/plugins/beneos-guardian/tools/g10-merge-zeile.mjs`
  : null
const t = pruefstand("lesemenge.test: der Haken waehlt nach gemessener Lesemenge (MO-086, G11)")

/** Umgebung ohne Git-Variablen eines aeusseren Hakens (GIT_INDEX_FILE zeigte sonst ins echte Repo). */
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/.test(k)))

/**
 * Im Repo die vorgemerkte Fassung einer Datei, wie der Haken sie faehrt. Die
 * Sabotagebank (`tools/stream-sabotagen.mjs --satz lesemenge`) faehrt diesen
 * Satz in einer Kopie ohne `.git`; dort ist die Platte die einzige Fassung.
 */
const IM_REPO = spawnSync("git", ["rev-parse", "--show-toplevel"], { cwd: WURZEL, env, encoding: "utf8" })
  .stdout?.trim().replace(/\\/g, "/").toLowerCase() === WURZEL.replace(/\\/g, "/").toLowerCase()
const ausIndex = (p) => IM_REPO
  ? execFileSync("git", ["show", `:${p}`], { cwd: WURZEL, encoding: "utf8" })
  : readFileSync(path.join(WURZEL, p), "utf8")
const git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=probe", "-c", "user.email=probe@invalid", "-c", "core.autocrlf=false", ...a], { cwd, env, encoding: "utf8" })
const schreib = (wurzel, p, text) => { mkdirSync(path.dirname(path.join(wurzel, p)), { recursive: true }); writeFileSync(path.join(wurzel, p), text) }
const lies = (wurzel, p) => readFileSync(path.join(wurzel, p), "utf8")

const ordner = []
const wegwerf = (name) => { const o = mkdtempSync(path.join(tmpdir(), `lm-test-${name}-`)); ordner.push(o); return o }

// ------------------------------------------------------------ Wegwerf-Repo --
//   tools/x.test.mjs   liest daten/a.txt (benannter Import) und lokal.txt (unverfolgt, wenn da)
//   tools/u.test.mjs   startet `git status` mit GIT_DIR=VORHAKEN_GIT_DIR (die Indexkopie
//                      traegt kein .git, MO-136): unbestimmt, alter Ausloeser daten/u.txt
//   tools/z.test.mjs   Austritt 2: unbestimmt
//                      MO-199 P-K: mit MO199_PK liest x daten/c.txt nur, wenn eine
//                      Heapgrenze unter 1792 MB bei ihm ankommt
const X_SATZ = `import { existsSync, readFileSync } from "node:fs"
import v8 from "node:v8"
readFileSync("daten/a.txt", "utf8")
if (existsSync("lokal.txt")) readFileSync("lokal.txt", "utf8")
if (process.env.MO199_PK && v8.getHeapStatistics().heap_size_limit < 1792 * 1048576) readFileSync("daten/c.txt", "utf8")
`
const WACHE = `if waehle "tools/x.test.mjs"; then
  fahre "tools/x.test.mjs" "satz-x"
fi
if waehle "tools/u.test.mjs" daten/u.txt; then
  fahre "tools/u.test.mjs" "satz-u"
fi
if waehle "tools/z.test.mjs"; then
  spur_node "tools/z.test.mjs" "satz-z"
fi
`
// Der Waechter "Kern ohne waehle" kommt woertlich aus der vorgemerkten stre.sh.
const WAECHTER = (() => {
  const s = ausIndex("tools/haken/wachen/stre.sh")
  const a = s.indexOf("# OHNE waehle LAEUFT KEIN SATZ")
  const e = s.indexOf("\nfi\n", a)
  return a >= 0 && e > a ? `${s.slice(a, e)}\nfi\n` : ""
})()
function bauRepo(lm = (text) => text) {
  const r = wegwerf("repo")
  git(r, "init", "-q", "-b", "stream-beta")
  // kindlauf.mjs traegt die Zeitgrenze von --schreiben (stre-T-798). `lm`
  // formt lesemenge.mjs um (MO-166: eine Probezeile in der Tabelle AUSLOESER).
  for (const p of ["tools/haken/pre-commit", "tools/haken/lesemenge.mjs", "tools/haken/lesespur.mjs", "tools/lib/kindlauf.mjs", "tools/lib/programmierordner.mjs"]) schreib(r, p, p === "tools/haken/lesemenge.mjs" ? lm(ausIndex(p)) : ausIndex(p))
  schreib(r, "tools/haken/wachen/probe.sh", WAECHTER + WACHE)
  schreib(r, "tools/x.test.mjs", X_SATZ)
  schreib(r, "tools/u.test.mjs", `import { execFileSync } from "node:child_process"\nexecFileSync("git", ["status", "--porcelain"], { env: { ...process.env, GIT_DIR: process.env.VORHAKEN_GIT_DIR } })\n`)
  schreib(r, "tools/z.test.mjs", `console.log("ohne Foundry nicht messbar")\nprocess.exit(2)\n`)
  schreib(r, "daten/a.txt", "a\n")
  schreib(r, "daten/c.txt", "c\n")
  schreib(r, "daten/u.txt", "u\n")
  schreib(r, "fremd/b.txt", "b\n")
  git(r, "add", "--", "tools", "daten", "fremd")
  git(r, "commit", "-q", "--no-verify", "-m", "basis")
  // Unverfolgt, x fragt per existsSync danach: steht in der Lesemenge
  // (Kalt-Review MO-086). Seit MO-136 misst --schreiben in einer Kopie des
  // Index, dort fehlt sie; die Abwesenheitsprobe zaehlt trotzdem.
  schreib(r, "lokal.txt", "lokal\n")
  return { r, ...karteSchreiben(r) }
}
/** Misst die Karte im Wegwerf-Repo und committet sie. */
function karteSchreiben(r, basis = env) {
  // Unter einer aeusseren Spur, wie im Haken: lesemenge.mjs setzt fuer jeden
  // gemessenen Satz eine eigene Spurdatei, und die aeussere darf sie nicht
  // ueberschreiben (sonst bliebe jede Lesemenge leer).
  const s = spawnSync(process.execPath, ["tools/haken/lesemenge.mjs", "--schreiben"], {
    cwd: r, encoding: "utf8",
    env: { ...basis, NODE_OPTIONS: mitEigenerSpur(basis.NODE_OPTIONS, pathToFileURL(path.join(r, "tools/haken/lesespur.mjs")).href), LESESPUR_AUS: path.join(r, "..", `${path.basename(r)}-aussen.jsonl`) },
  })
  rmSync(path.join(r, "..", `${path.basename(r)}-aussen.jsonl`), { force: true })
  // Verweigert --schreiben die Karte (ein Satz rot), gibt es nichts vorzumerken.
  // Ohne diese Weiche warf git add, und der Block endete in seiner Sammelprobe
  // statt in der Probe, die den Austritt prueft (K1 MO-136, L143 bis L146).
  // --allow-empty: misst P-K (MO-199) zweimal dieselbe Karte, ist das ein
  // Ergebnis und kein Fehler; ohne warf git commit und der Abschnitt brach ab.
  if (existsSync(path.join(r, "tools/haken/lesemenge.json"))) {
    git(r, "add", "--", "tools/haken/lesemenge.json")
    git(r, "commit", "-q", "--no-verify", "--allow-empty", "-m", "karte")
  }
  return { schreibRc: s.status, schreibAus: `${s.stdout}${s.stderr}` }
}

/** Faehrt den Kern im Repo und setzt danach Index und Platte auf HEAD zurueck. */
function haken(r, zusatz = {}) {
  const h = spawnSync("sh", ["tools/haken/pre-commit"], { cwd: r, env: { ...env, ...zusatz }, encoding: "utf8", timeout: 300000 })
  git(r, "reset", "-q", "--hard", "HEAD")
  return { rc: h.status, aus: `${h.stdout ?? ""}${h.stderr ?? ""}` }
}
const karteMit = (r, satz, aenderung) => {
  const k = JSON.parse(lies(r, "tools/haken/lesemenge.json"))
  k.saetze[satz] = aenderung(k.saetze[satz])
  schreib(r, "tools/haken/lesemenge.json", `${JSON.stringify(k, null, 1)}\n`)
  git(r, "add", "--", "tools/haken/lesemenge.json")
}

try {
  const { r, schreibRc, schreibAus } = bauRepo()
  const karte = JSON.parse(lies(r, "tools/haken/lesemenge.json")).saetze

  t.abschnitt("Messen")
  t.gleich("--schreiben im Wegwerf-Repo endet mit 0", schreibRc === 0 ? 0 : `${schreibRc}: ${schreibAus.slice(-300)}`, 0)
  t.gleich("x hat die gemessene Lesemenge daten/a.txt und lokal.txt", JSON.stringify(karte["tools/x.test.mjs"]?.lesemenge), JSON.stringify(["daten/a.txt", "lokal.txt"]))
  t.gleich("ein Fremdprozess im Repo macht u unbestimmt", /git status im Repo/.test(karte["tools/u.test.mjs"]?.unbestimmt ?? ""), true)
  t.gleich("Austritt 2 beim Messen macht z unbestimmt", /^Austritt 2 beim Messen/.test(karte["tools/z.test.mjs"]?.unbestimmt ?? ""), true)

  t.abschnitt("Zwei Werte durch den echten Kern")
  schreib(r, "daten/a.txt", "a2\n")
  git(r, "add", "--", "daten/a.txt")
  const h1 = haken(r)
  t.gleich("Datei der Lesemenge vorgemerkt: der Haken ist gruen", h1.rc, 0)
  t.gleich("Datei der Lesemenge vorgemerkt: x laeuft", h1.aus.includes("pre-commit: ok  satz-x"), true)
  t.gleich("Datei der Lesemenge vorgemerkt: x wird nachgemessen", h1.aus.includes("Lesemenge nachgemessen ueber 1 Satz"), true)
  t.gleich("Datei der Lesemenge vorgemerkt: u laeuft nicht (alter Ausloeser nicht beruehrt)", h1.aus.includes("satz-u"), false)
  // Eine aufrufende Shell mit MSYS_NO_PATHCONV=1 machte den mktemp-Pfad des
  // Hakens fuer node zu C:\tmp\... und den Haken rot (MO-166, Flackermessung).
  schreib(r, "daten/a.txt", "a3\n")
  git(r, "add", "--", "daten/a.txt")
  const h1m = haken(r, { MSYS_NO_PATHCONV: "1" })
  t.gleich("mit MSYS_NO_PATHCONV=1: Datei der Lesemenge vorgemerkt: der Haken ist gruen und x laeuft (MO-166)",
    h1m.rc === 0 && h1m.aus.includes("pre-commit: ok  satz-x") ? 0 : `${h1m.rc}: ${h1m.aus.slice(-300)}`, 0)
  schreib(r, "daten/a.txt", "a4\n")
  git(r, "add", "--", "daten/a.txt")
  const h1e = haken(r, { MSYS2_ARG_CONV_EXCL: "*" })
  t.gleich("mit MSYS2_ARG_CONV_EXCL=*: Datei der Lesemenge vorgemerkt: der Haken ist gruen und x laeuft (MO-166)",
    h1e.rc === 0 && h1e.aus.includes("pre-commit: ok  satz-x") ? 0 : `${h1e.rc}: ${h1e.aus.slice(-300)}`, 0)

  schreib(r, "fremd/b.txt", "b2\n")
  git(r, "add", "--", "fremd/b.txt")
  const h2 = haken(r)
  t.gleich("nur fremde Datei vorgemerkt: der Haken ist gruen", h2.rc, 0)
  t.gleich("nur fremde Datei vorgemerkt: x laeuft nicht", h2.aus.includes("satz-x"), false)
  t.gleich("nur fremde Datei vorgemerkt: keine Sperrklinke", h2.aus.includes("Sperrklinke"), false)

  schreib(r, "daten/u.txt", "u2\n")
  git(r, "add", "--", "daten/u.txt")
  const h3 = haken(r)
  t.gleich("alter Ausloeser des unbestimmten u vorgemerkt: u laeuft", h3.aus.includes("pre-commit: ok  satz-u"), true)
  t.gleich("alter Ausloeser des unbestimmten u vorgemerkt: x laeuft nicht", h3.aus.includes("satz-x"), false)
  // Nachpruefung B2: der Haken waehlt auch bei T (Typwechsel) am Ausloeser.
  const ublob = git(r, "hash-object", "-w", "--", "daten/a.txt").trim()
  git(r, "update-index", "--cacheinfo", `120000,${ublob},daten/u.txt`)
  const hT = haken(r)
  t.gleich("T am alten Ausloeser daten/u.txt: u laeuft", hT.aus.includes("pre-commit: ok  satz-u"), true)

  // Nachpruefung B4: fehlt nur die Spur, nennt das Werkzeug kein Wachstum.
  const liste = path.join(wegwerf("nachmessen"), "nachmessen.txt")
  writeFileSync(liste, `tools/x.test.mjs\t${path.join(r, "gibt-es-nicht.jsonl")}\t${r}\t0\n`)
  const nm = spawnSync(process.execPath, ["tools/haken/lesemenge.mjs", "--nachmessen", liste], { cwd: r, env, encoding: "utf8" })
  const nmAus = `${nm.stdout ?? ""}${nm.stderr ?? ""}`
  t.gleich("--nachmessen ohne Spur: Austritt 1 mit 'Spur fehlt'", nm.status === 1 && nmAus.includes("Spur fehlt"), true)
  t.gleich("--nachmessen ohne Spur: kein 'Lesemenge gewachsen'", nmAus.includes("Lesemenge gewachsen"), false)

  t.abschnitt("Unverfolgte gelesene Datei")
  git(r, "add", "--", "lokal.txt")
  const h10 = haken(r)
  t.gleich("die bisher unverfolgte lokal.txt vorgemerkt: x laeuft und der Haken ist gruen", h10.aus.includes("pre-commit: ok  satz-x") && h10.rc === 0, true)
  // reset --hard hat die nur vorgemerkte Datei entfernt: x liest sie nicht mehr.
  schreib(r, "daten/a.txt", "a3\n")
  git(r, "add", "--", "daten/a.txt")
  const h11 = haken(r)
  t.gleich("lokal.txt fehlt beim Nachmessen: x lief, kein Wachstum, der Haken ist gruen", h11.aus.includes("pre-commit: ok  satz-x") && h11.rc === 0, true)
  schreib(r, "lokal.txt", "lokal\n")

  t.abschnitt("Wachstum")
  schreib(r, "tools/x.test.mjs", `${X_SATZ}readFileSync("daten/c.txt", "utf8")\n`)
  git(r, "add", "--", "tools/x.test.mjs")
  const h4 = haken(r)
  t.gleich("x liest zusaetzlich daten/c.txt: der Haken ist rot", h4.rc, 1)
  t.gleich("x liest zusaetzlich daten/c.txt: die Meldung nennt das Wachstum und den Pfad",
    h4.aus.includes("Lesemenge gewachsen") && h4.aus.includes("daten/c.txt"), true)

  schreib(r, "tools/x.test.mjs", `// nur ein Kommentar\n${X_SATZ}`)
  git(r, "add", "--", "tools/x.test.mjs")
  const h5 = haken(r)
  t.gleich("x ohne neue Lesestelle geaendert (liest weiter lokal.txt): der Haken ist gruen", h5.rc, 0)
  t.gleich("x ohne neue Lesestelle geaendert: x lief", h5.aus.includes("pre-commit: ok  satz-x"), true)

  // Nachpruefung 2, Befund 1: fehlt die Spur, nennt der Haken kein Wachstum.
  schreib(r, "tools/x.test.mjs", `import { existsSync, readFileSync, rmSync } from "node:fs"
process.on("exit", () => rmSync(process.env.LESESPUR_AUS, { force: true }))
readFileSync("daten/a.txt", "utf8")
if (existsSync("lokal.txt")) readFileSync("lokal.txt", "utf8")
`)
  git(r, "add", "--", "tools/x.test.mjs")
  const hS = haken(r)
  t.gleich("Haken ohne Spur: rot mit Kopfzeile 'Nachmessung der Lesemenge' und 'Spur fehlt'",
    hS.rc === 1 && hS.aus.includes("pre-commit: ROT  Nachmessung der Lesemenge:") && hS.aus.includes("Spur fehlt") ? 0 : hS.aus.slice(-400), 0)
  t.gleich("Haken ohne Spur: kein 'Lesemenge gewachsen'", hS.aus.includes("Lesemenge gewachsen"), false)

  t.abschnitt("Neuer Satz")
  schreib(r, "tools/y.test.mjs", `console.log("y")\n`)
  schreib(r, "tools/haken/wachen/probe.sh", `${WACHE}if waehle "tools/y.test.mjs"; then\n  fahre "tools/y.test.mjs" "satz-y"\nfi\n`)
  git(r, "add", "--", "tools/y.test.mjs", "tools/haken/wachen/probe.sh")
  const h6 = haken(r)
  t.gleich("neuer Satz ohne Eintrag: der Haken ist rot", h6.rc, 1)
  t.gleich("neuer Satz ohne Eintrag: er laeuft und die Meldung nennt ihn",
    h6.aus.includes("pre-commit: ok  satz-y") && h6.aus.includes("tools/y.test.mjs fehlt in tools/haken/lesemenge.json"), true)
  t.gleich("neuer Satz ohne Eintrag: die Meldung nennt --schreiben --nur mit diesem Satz",
    h6.aus.includes("node tools/haken/lesemenge.mjs --schreiben --nur tools/y.test.mjs"), true)

  t.abschnitt("Sperrklinken")
  karteMit(r, "tools/x.test.mjs", () => ({ unbestimmt: "von Hand, Probe" }))
  const h7 = haken(r)
  t.gleich("ein unbestimmter Satz mehr: der Haken ist rot", h7.rc, 1)
  t.gleich("ein unbestimmter Satz mehr: die Meldung nennt Zahl und Satz",
    h7.aus.includes("Sperrklinke: unbestimmte Saetze 2 -> 3") && h7.aus.includes("dazugekommen: tools/x.test.mjs"), true)

  karteMit(r, "tools/x.test.mjs", (e) => ({ ...e, sabotage: true }))
  const h8 = haken(r)
  t.gleich("ein Satz mit Sabotagelaeufer mehr: der Haken ist rot", h8.rc, 1)
  t.gleich("ein Satz mit Sabotagelaeufer mehr: die Meldung nennt Zahl und Satz",
    h8.aus.includes("Sperrklinke: Saetze mit Sabotagelaeufer 0 -> 1") && h8.aus.includes("dazugekommen: tools/x.test.mjs"), true)

  karteMit(r, "tools/u.test.mjs", (e) => ({ ...e, unbestimmt: `${e.unbestimmt} (umformuliert)` }))
  const h9 = haken(r)
  t.gleich("Karte vorgemerkt, Zahlen unveraendert: der Haken ist gruen", h9.rc, 0)
  t.gleich("Karte vorgemerkt, Zahlen unveraendert: keine Sperrklinke", h9.aus.includes("Sperrklinke"), false)

  t.abschnitt("Kern ohne waehle")
  t.struktur("der Waechter steht in der vorgemerkten stre.sh", WAECHTER.includes("command -v waehle"), true)
  schreib(r, "fremd/b.txt", "b3\n")
  git(r, "add", "--", "fremd/b.txt")
  const h12 = haken(r)
  t.gleich("Kern mit waehle: der Waechter schweigt", h12.aus.includes("Kern ohne waehle"), false)
  // Der Kern kommt von der Platte: ein aelterer Kern ohne die Auswahl.
  schreib(r, "tools/haken/pre-commit", lies(r, "tools/haken/pre-commit").replace("waehle() {", "waehle_alt() {"))
  schreib(r, "fremd/b.txt", "b4\n")
  git(r, "add", "--", "fremd/b.txt")
  const h13 = haken(r)
  t.gleich("Kern ohne waehle: der Haken ist rot", h13.rc, 1)
  t.gleich("Kern ohne waehle: die Meldung nennt ihn", h13.aus.includes("Kern ohne waehle"), true)
} catch (e) {
  t.gleich("Wegwerf-Repo laeuft ohne Ausnahme", String(e?.stack ?? e).slice(0, 400), "")
}

// ------------------------------------------- Tabelle AUSLOESER (MO-166) --
// Seit MO-166 waehlt die Tabelle AUSLOESER in lesemenge.mjs einige Saetze
// anders: `nachts` laeuft nie im Commit und nennt sich im Hinweis, wenn der
// Commit seinen Gegenstand beruehrt; `pfade` ersetzt die Lesemenge. Die
// Auswahl bekommt hier eine eigene Tabelle, zwei Werte je Regel. Der echte
// Kern faehrt eine Probezeile, die in die Tabelle eingesetzt ist.
t.abschnitt("Tabelle AUSLOESER: nachts, pfade, hinweis (MO-166)")
try {
  const X = "tools/x.test.mjs", U = "tools/u.test.mjs"
  const { r } = bauRepo()
  schreib(r, "daten/p.txt", "p\n")
  schreib(r, "daten/h.txt", "h\n")
  git(r, "add", "--", "daten/p.txt", "daten/h.txt")
  git(r, "commit", "-q", "--no-verify", "-m", "pfade und hinweis")
  const { auswahl } = await import(pathToFileURL(path.join(r, "tools/haken/lesemenge.mjs")).href)
  // Die Auswahl laeuft im Prozess: Git-Variablen eines aeusseren Hakens zeigten
  // sonst ins echte Repo. Danach Index und Platte zurueck auf HEAD.
  const mit = (tabelle, ...pfade) => {
    const gemerkt = Object.entries(process.env).filter(([k]) => /^GIT_/.test(k))
    for (const [k] of gemerkt) delete process.env[k]
    try {
      for (const p of pfade) { schreib(r, p, `${lies(r, p)}x\n`); git(r, "add", "--", p) }
      return auswahl(r, tabelle)
    } finally {
      git(r, "reset", "-q", "--hard", "HEAD")
      for (const [k, v] of gemerkt) process.env[k] = v
    }
  }
  const hat = (zeilen, art, satz) => zeilen.some((z) => { const f = z.split("\t"); return f[0] === art && f[1] === satz })
  const nennt = (zeilen, satz) => zeilen.some((z) => z.startsWith("hinweis\t") && z.includes(satz))

  const N = { [X]: { nachts: true, hinweis: ["daten/h.txt"], grund: "Probe" } }
  const n1 = mit(N, "daten/a.txt")
  t.gleich("nachts: Datei der Lesemenge vorgemerkt: x laeuft nicht (MO-166)", hat(n1, "lauf", X), false)
  t.gleich("nachts: Datei der Lesemenge vorgemerkt: die Auswahl nennt x im Hinweis (MO-166)", nennt(n1, X), true)
  t.gleich("nachts: Pfad unter hinweis vorgemerkt: die Auswahl nennt x im Hinweis (MO-166)", nennt(mit(N, "daten/h.txt"), X), true)
  t.gleich("nachts: nur fremde Datei vorgemerkt: kein Hinweis (MO-166)", nennt(mit(N, "fremd/b.txt"), X), false)
  t.gleich("nachts: der Satz selbst vorgemerkt: x laeuft nicht im Commit (MO-166)", hat(mit(N, X), "lauf", X), false)
  t.gleich("nachts: der Satz selbst vorgemerkt: die Auswahl nennt x im Hinweis (MO-166)", nennt(mit(N, X), X), true)
  t.gleich("Gegenwert: ohne Tabelleneintrag waehlt die Lesemenge x (MO-166)", hat(mit({}, "daten/a.txt"), "lauf", X), true)

  const P = { [X]: { pfade: ["daten/p.txt"], grund: "Probe" } }
  t.gleich("pfade: Pfad der Liste vorgemerkt: x laeuft (MO-166)", hat(mit(P, "daten/p.txt"), "lauf", X), true)
  t.gleich("pfade: nur ein Pfad der Lesemenge vorgemerkt: x laeuft nicht (MO-166)", hat(mit(P, "daten/a.txt"), "lauf", X), false)
  const UP = { [U]: { pfade: ["daten/p.txt"], grund: "Probe" } }
  const u1 = mit(UP, "daten/p.txt")
  t.gleich("pfade: ein unbestimmter Satz mit pfade gilt als gemessen und laeuft an seinem Pfad (MO-166)", hat(u1, "gemessen", U) && hat(u1, "lauf", U), true)
  const u2 = mit(UP, "daten/u.txt")
  t.gleich("pfade: der alte Ausloeser des unbestimmten u waehlt nicht mehr (MO-166)", hat(u2, "gemessen", U) && !hat(u2, "lauf", U), true)
  t.gleich("pfade: x/** greift auch bei einer geaenderten Datei (MO-166)", hat(mit({ [X]: { pfade: ["daten/**"] } }, "daten/c.txt"), "lauf", X), true)
  t.gleich("pfade: eine Auflistung x/ greift bei einer geaenderten Datei nicht (MO-166)", hat(mit({ [X]: { pfade: ["daten/"] } }, "daten/c.txt"), "lauf", X), false)
  t.gleich("Eintrag ohne nachts und pfade aendert nichts: x laeuft nach Lesemenge (MO-166)", hat(mit({ [X]: { grund: "ohne Regel" } }, "daten/a.txt"), "lauf", X), true)

  // Der echte Kern mit einer Probezeile in der Tabelle: x laeuft nur nachts.
  const ZEILE = `  "${X}": { nachts: true, hinweis: ["daten/h.txt"], grund: "Probe" },\n`
  const k = bauRepo((text) => text.replace("export const AUSLOESER = {\n", () => `export const AUSLOESER = {\n${ZEILE}`)).r
  t.struktur("die Probezeile steht in der Tabelle des Kerns (MO-166)", lies(k, "tools/haken/lesemenge.mjs").includes(ZEILE), true)
  schreib(k, "daten/a.txt", "a2\n")
  git(k, "add", "--", "daten/a.txt")
  const k1 = haken(k)
  t.gleich("Kern: nachts-Satz mit Lesemenge vorgemerkt: der Haken ist gruen (MO-166)", k1.rc === 0 ? 0 : k1.aus.slice(-300), 0)
  t.gleich("Kern: nachts-Satz mit Lesemenge vorgemerkt: x laeuft nicht (MO-166)", k1.aus.includes("satz-x"), false)
  t.gleich("Kern: nachts-Satz mit Lesemenge vorgemerkt: der Haken nennt x fuer die PRUEFAUSWAHL (MO-166)", k1.aus.includes(`pre-commit: ${X} laeuft nur nachts`) && k1.aus.includes("PRUEFAUSWAHL"), true)
  schreib(k, "fremd/b.txt", "b2\n")
  git(k, "add", "--", "fremd/b.txt")
  t.gleich("Kern: nur fremde Datei vorgemerkt: kein Hinweis (MO-166)", haken(k).aus.includes("laeuft nur nachts"), false)
  // Aus dem Index entfernt, auf der Platte noch da: der Kern prueft die Indexkopie.
  git(k, "rm", "-q", "--cached", "--", X)
  const k3 = haken(k)
  t.gleich("Kern: nachts-Satz aus dem Index entfernt: der Haken ist rot und nennt ihn (MO-166)", k3.rc === 1 && k3.aus.includes("satz-x fehlt im Index, HEAD kennt sie aber"), true)
} catch (e) {
  t.gleich("Tabelle AUSLOESER laeuft ohne Ausnahme (MO-166)", String(e?.stack ?? e).slice(0, 400), "")
}

// pfade ersetzt die gemessene Lesemenge. Darum deckt pfade alles, was der Satz
// und die Module in pfade importieren, auch den Laeufer, den der Satz startet
// (Kalt-Review MO-166: kindlauf.test startet stream-sabotagen.mjs, das
// programmierordner.mjs importiert). Gelesen wird die echte Tabelle von der Platte.
{
  const { AUSLOESER, gedeckt, fuerStatus } = await import(pathToFileURL(path.join(WURZEL, "tools/haken/lesemenge.mjs")).href)
  const huelle = (starts) => {
    const gesehen = new Set(), offen = [...starts]
    while (offen.length > 0) {
      const f = offen.pop()
      if (gesehen.has(f)) continue
      gesehen.add(f)
      for (const m of lies(WURZEL, f).matchAll(/^import\s[^"']*["'](\.{1,2}\/[^"']+)["']/gm)) offen.push(path.posix.normalize(path.posix.join(path.posix.dirname(f), m[1])))
    }
    return [...gesehen]
  }
  const ungedeckt = Object.entries(AUSLOESER).filter(([, e]) => Array.isArray(e.pfade)).flatMap(([satz, e]) =>
    huelle([satz, ...e.pfade.filter((p) => p.endsWith(".mjs"))]).filter((f) => !gedeckt(fuerStatus(e.pfade, "M"), f)).map((f) => `${satz}: ${f}`))
  t.struktur("jede Datei der Importhuelle eines pfade-Satzes und seiner pfade-Module steht in seinen pfade (MO-166)", ungedeckt.join(", "), "")
}

// ------------------------------------------------- Status (MO-087) --
// Bis MO-087 zaehlte ein Ordnereintrag bei jedem Status als Praefix: der Satz
// wachen.test (Eintrag `scripts/`) lief bei jeder geaenderten Datei unter
// scripts/, rund 50 s je Commit, obwohl er dort nur auflistet.
//   tools/l.test.mjs   listet liste/ und liest daten/eigen.txt
//   tools/k.test.mjs   kopiert den Ordner kopie/ (liest dessen Inhalt)
//   tools/w.test.mjs   laeuft walk/ durch und liest jede Datei darin
//   tools/o.test.mjs   prueft per existsSync, ob der Ordner opt/ da ist
//   tools/t.test.mjs   liest daten/t.txt (Ziel des Typwechsels)
t.abschnitt("Status: Auflistung und Inhalt durch den echten Kern (MO-087)")
try {
  const r = wegwerf("status")
  git(r, "init", "-q", "-b", "stream-beta")
  for (const p of ["tools/haken/pre-commit", "tools/haken/lesemenge.mjs", "tools/haken/lesespur.mjs", "tools/lib/kindlauf.mjs", "tools/lib/programmierordner.mjs"]) schreib(r, p, ausIndex(p))
  const WACHE_STATUS = `${WAECHTER}${["l", "k", "w", "o", "t"].map((n) => `if waehle "tools/${n}.test.mjs"; then
  fahre "tools/${n}.test.mjs" "satz-${n}"
fi
`).join("")}`
  schreib(r, "tools/haken/wachen/probe.sh", WACHE_STATUS)
  schreib(r, "tools/l.test.mjs", `import { readdirSync, readFileSync } from "node:fs"\nreaddirSync("liste")\nreadFileSync("daten/eigen.txt", "utf8")\n`)
  schreib(r, "tools/w.test.mjs", `import { readdirSync, readFileSync } from "node:fs"\nfor (const n of readdirSync("walk").sort()) readFileSync(\`walk/\${n}\`, "utf8")\n`)
  schreib(r, "tools/o.test.mjs", `import { existsSync } from "node:fs"\nexistsSync("opt")\n`)
  schreib(r, "tools/t.test.mjs", `import { readFileSync } from "node:fs"\nreadFileSync("daten/t.txt", "utf8")\n`)
  schreib(r, "walk/a.txt", "a\n")
  schreib(r, "opt/x.txt", "x\n")
  schreib(r, "opt/y.txt", "y\n")
  schreib(r, "daten/t.txt", "t\n")
  schreib(r, "tools/k.test.mjs", `import { cpSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
const ziel = mkdtempSync(path.join(tmpdir(), "lm-kopie-"))
cpSync("kopie", path.join(ziel, "k"), { recursive: true })
rmSync(ziel, { recursive: true, force: true })
`)
  schreib(r, "liste/a.txt", "a\n")
  schreib(r, "liste/b.txt", "b\n") // haelt den Ordner, wenn a.txt geloescht wird
  schreib(r, "kopie/a.txt", "a\n")
  schreib(r, "daten/eigen.txt", "e\n")
  git(r, "add", "--", "tools", "liste", "kopie", "daten", "walk", "opt")
  git(r, "commit", "-q", "--no-verify", "-m", "basis")
  const { schreibRc, schreibAus } = karteSchreiben(r)
  const karte = JSON.parse(lies(r, "tools/haken/lesemenge.json")).saetze
  t.gleich("Status: --schreiben endet mit 0", schreibRc === 0 ? 0 : `${schreibRc}: ${schreibAus.slice(-300)}`, 0)
  t.gleich("l traegt die Auflistung liste/ und daten/eigen.txt", JSON.stringify(karte["tools/l.test.mjs"]?.lesemenge), JSON.stringify(["daten/eigen.txt", "liste/"]))
  t.gleich("k traegt die Inhaltsform kopie/**", JSON.stringify(karte["tools/k.test.mjs"]?.lesemenge), JSON.stringify(["kopie/**"]))
  t.gleich("o traegt die Auflistung opt/ (existsSync auf einen Ordner)", JSON.stringify(karte["tools/o.test.mjs"]?.lesemenge), JSON.stringify(["opt/"]))

  const commit = (aendern) => { aendern(); return haken(r) }
  const m = commit(() => { schreib(r, "liste/a.txt", "a2\n"); git(r, "add", "--", "liste/a.txt") })
  t.gleich("M an liste/a.txt: l laeuft nicht", m.aus.includes("satz-l") || m.rc !== 0, false)
  const eigen = commit(() => { schreib(r, "daten/eigen.txt", "e2\n"); git(r, "add", "--", "daten/eigen.txt") })
  t.gleich("Gegenwert: M an daten/eigen.txt (Dateiform): l laeuft", eigen.aus.includes("pre-commit: ok  satz-l"), true)
  const a = commit(() => { schreib(r, "liste/neu.txt", "n\n"); git(r, "add", "--", "liste/neu.txt") })
  t.gleich("A liste/neu.txt: l laeuft", a.aus.includes("pre-commit: ok  satz-l"), true)
  t.gleich("A liste/neu.txt: der Haken ist gruen (kein Wachstum)", a.rc, 0)
  const d = commit(() => git(r, "rm", "-q", "--", "liste/a.txt"))
  t.gleich("D liste/a.txt: l laeuft", d.aus.includes("pre-commit: ok  satz-l"), true)
  const k = commit(() => { schreib(r, "kopie/a.txt", "a2\n"); git(r, "add", "--", "kopie/a.txt") })
  t.gleich("M an kopie/a.txt (Inhaltsform): k laeuft", k.aus.includes("pre-commit: ok  satz-k"), true)
  t.gleich("Gegenwert: M an kopie/a.txt: l laeuft nicht", k.aus.includes("satz-l"), false)

  // Kalt-Review W1: Wer einen Ordner per existsSync prueft, liest nach dem
  // Loeschen des ganzen Ordners die blosse Form `opt`; sie ist keine
  // verfolgte Datei, also deckt die Auflistung `opt/` sie.
  const weg = commit(() => git(r, "rm", "-q", "-r", "--", "opt"))
  t.gleich("D des ganzen Ordners opt: o laeuft", weg.aus.includes("pre-commit: ok  satz-o"), true)
  t.gleich("D des ganzen Ordners opt: der Haken ist gruen (kein Wachstum)", weg.rc === 0 ? 0 : weg.aus.slice(-400), 0)
  // Nachpruefung B1: --pruefen urteilt mit derselben Deckung wie der Haken.
  git(r, "rm", "-q", "-r", "--", "opt")
  const pw = spawnSync(process.execPath, ["tools/haken/lesemenge.mjs", "--pruefen", "--zeitgrenze", "60000"], { cwd: r, env, encoding: "utf8", timeout: 300000 })
  git(r, "reset", "-q", "--hard", "HEAD")
  t.gleich("--pruefen nach D des ganzen Ordners opt: kein Befund", pw.status === 0 ? 0 : `${pw.stdout ?? ""}${pw.stderr ?? ""}`.slice(-400), 0)
  // stre-T-1126 P7: --pruefen reicht ein ausdrueckliches --zeitgrenze durch (Kalt-Review W1).
  t.gleich("T-1126 P7 --pruefen mit --zeitgrenze: keine Ausnahmezeile", `${pw.stdout ?? ""}${pw.stderr ?? ""}`.includes("lesemenge: Ausnahme "), false)

  // Kalt-Review W2: ein Typwechsel (T) kommt in die Auswahl.
  const blob = git(r, "hash-object", "-w", "--", "daten/eigen.txt").trim()
  const typ = commit(() => git(r, "update-index", "--cacheinfo", `120000,${blob},daten/t.txt`))
  t.gleich("T an daten/t.txt (Typwechsel): t laeuft", typ.aus.includes("pre-commit: ok  satz-t"), true)

  // Kalt-Review W3: eine neue Datei in einem durchlaufenen Ordner ist gewollt
  // rot, und der Haken nennt das Kommando, das nur diesen Satz nachmisst.
  const nur = (...saetze) => {
    const s = spawnSync(process.execPath, ["tools/haken/lesemenge.mjs", "--schreiben", "--nur", ...saetze], { cwd: r, env, encoding: "utf8", timeout: 120000 })
    return { rc: s.status, aus: `${s.stdout ?? ""}${s.stderr ?? ""}`, karte: lies(r, "tools/haken/lesemenge.json") }
  }
  const neuInWalk = () => { schreib(r, "walk/neu.txt", "n\n"); git(r, "add", "--", "walk/neu.txt") }
  const w3 = commit(neuInWalk)
  t.gleich("A walk/neu.txt: der Haken ist rot (Lesemenge gewachsen)", w3.rc, 1)
  t.gleich("A walk/neu.txt: die Meldung nennt den Satz und die neue Datei", w3.aus.includes("tools/w.test.mjs liest mehr als eingetragen: walk/neu.txt"), true)
  t.gleich("A walk/neu.txt: der Haken nennt --schreiben --nur mit genau diesem Satz",
    w3.aus.includes("node tools/haken/lesemenge.mjs --schreiben --nur tools/w.test.mjs\n"), true)

  const vorher = JSON.parse(lies(r, "tools/haken/lesemenge.json")).saetze
  neuInWalk()
  const nw = nur("tools/w.test.mjs")
  const nachher = JSON.parse(nw.karte).saetze
  t.gleich("--schreiben --nur tools/w.test.mjs: Austritt 0 und w traegt walk/neu.txt",
    nw.rc === 0 && nachher["tools/w.test.mjs"]?.lesemenge?.includes("walk/neu.txt") ? 0 : nw.aus.slice(-300), 0)
  t.gleich("--nur: die Eintraege der anderen Saetze bleiben gleich",
    JSON.stringify({ ...nachher, "tools/w.test.mjs": null }), JSON.stringify({ ...vorher, "tools/w.test.mjs": null }))
  t.gleich("--nur: die Meldung nennt einen gemessenen Satz", nw.aus.includes("1 Satz neu gemessen"), true)
  const nz = nur("tools/w.test.mjs", "--zeitgrenze", "30000")
  t.gleich("--nur mit --zeitgrenze dahinter: Austritt 0 unter der Grenze 30000 ms", nz.rc === 0 && nz.aus.includes("Grenze je Satz 30000 ms"), true)
  git(r, "add", "--", "tools/haken/lesemenge.json")
  const nachgezogen = haken(r)
  t.gleich("nach --nur: A walk/neu.txt mit Karte, der Haken ist gruen", nachgezogen.rc === 0 ? 0 : nachgezogen.aus.slice(-400), 0)

  const fremd = nur("tools/gibt-es-nicht.test.mjs")
  t.gleich("--nur mit unbekanntem Satz: Austritt 64 mit Meldung", fremd.rc === 64 && fremd.aus.includes("kein Satz im Index: tools/gibt-es-nicht.test.mjs"), true)
  const leer = nur()
  t.gleich("--nur ohne Satz: Austritt 64", leer.rc, 64)
  rmSync(path.join(r, "tools/haken/lesemenge.json"))
  const ohneKarte = spawnSync(process.execPath, ["tools/haken/lesemenge.mjs", "--schreiben", "--nur", "tools/w.test.mjs"], { cwd: r, env, encoding: "utf8", timeout: 120000 })
  t.gleich("--nur ohne Karte: Austritt 1 mit Meldung", ohneKarte.status === 1 && `${ohneKarte.stderr}`.includes("--nur braucht eine lesbare"), true)
  git(r, "reset", "-q", "--hard", "HEAD")

  // MO-136: gemessen wird die Kopie des Index. Die Wache "Platte weicht vom
  // Index ab" aus MO-087 (Nachpruefung B5) ist mit ihren vier Proben
  // entfallen: Kopie gleich Index. An ihrer Stelle haelt dieser Wert fest, dass
  // die Platte nicht zaehlt: walk/a.txt nur auf der Platte geloescht, w misst
  // sie trotzdem, denn der Index traegt sie.
  rmSync(path.join(r, "walk/a.txt"))
  const nurPlatte = nur("tools/w.test.mjs")
  t.gleich("--nur bei walk/a.txt nur auf der Platte geloescht: Austritt 0, w traegt weiter walk/a.txt (gemessen am Index)",
    nurPlatte.rc === 0 && JSON.parse(nurPlatte.karte).saetze["tools/w.test.mjs"]?.lesemenge?.includes("walk/a.txt") ? 0 : nurPlatte.aus.slice(-300), 0)
  git(r, "reset", "-q", "--hard", "HEAD")
  const pn = spawnSync(process.execPath, ["tools/haken/lesemenge.mjs", "--pruefen", "--nur", "tools/w.test.mjs"], { cwd: r, env, encoding: "utf8", timeout: 300000 })
  t.gleich("--pruefen --nur: Austritt 64", pn.status, 64)

  // MO-128: Anlauf fuer einen neuen Satz ohne Eintrag. Bis hier verlangte
  // --schreiben alle Saetze gruen, und vorhaken.test war rot, solange der neue
  // Satz fehlte; --nur misst ihn allein und traegt ihn ein.
  schreib(r, "tools/n.test.mjs", `import { readFileSync } from "node:fs"\nreadFileSync("daten/eigen.txt", "utf8")\n`)
  schreib(r, "tools/haken/wachen/probe.sh", `${WACHE_STATUS}if waehle "tools/n.test.mjs"; then\n  fahre "tools/n.test.mjs" "satz-n"\nfi\n`)
  // Gemessen wird der Index (MO-136): der neue Satz und seine Wache sind vorgemerkt.
  git(r, "add", "--", "tools/n.test.mjs", "tools/haken/wachen/probe.sh")
  const nn = nur("tools/n.test.mjs")
  t.gleich("--nur fuer den neuen Satz n: Austritt 0", nn.rc === 0 ? 0 : nn.aus.slice(-300), 0)
  t.gleich("--nur fuer den neuen Satz n: Eintrag daten/eigen.txt", JSON.stringify(JSON.parse(nn.karte).saetze["tools/n.test.mjs"]?.lesemenge), JSON.stringify(["daten/eigen.txt"]))
  git(r, "reset", "-q", "--hard", "HEAD")
  rmSync(path.join(r, "tools/n.test.mjs"), { force: true })

  // MO-128: Die Hauptprogramm-Weiche vergleicht echte Pfade. Ueber eine
  // Junction lief das Werkzeug bis hier still nicht an (Austritt 0).
  const tor = path.join(wegwerf("weiche"), "tor")
  symlinkSync(path.join(r, "tools", "haken"), tor, "junction")
  const echt = spawnSync(process.execPath, [path.join(r, "tools/haken/lesemenge.mjs")], { cwd: r, env, encoding: "utf8" })
  const ueberTor = spawnSync(process.execPath, [path.join(tor, "lesemenge.mjs")], { cwd: r, env, encoding: "utf8" })
  unlinkSync(tor) // vor dem Aufraeumen: rmSync soll nie durch die Junction ins Repo greifen
  t.gleich("ohne Aufruf ueber den echten Pfad: Austritt 64", echt.status, 64)
  t.gleich("ohne Aufruf ueber eine Junction: Austritt 64 wie ueber den echten Pfad", ueberTor.status, 64)
} catch (e) {
  t.gleich("Status: Wegwerf-Repo laeuft ohne Ausnahme", String(e?.stack ?? e).slice(0, 400), "")
}

// --------------------------------------------- Indexkopie (MO-136) --
// Bis MO-136 fuhr der Haken `fahre` und `spur_node` im Arbeitsbaum, und
// --schreiben mass dort. Ein Satz, der cfg.local.json bevorzugt, wenn sie da
// ist, sah die unverfolgte Datei: Lesemenge nur cfg.local.json, eine
// vorgemerkte kaputte cfg.json waehlte ihn nicht, und gefahren war er gruen.
//   tools/v.test.mjs   liest cfg.local.json, wenn da, sonst cfg.json
//   tools/e.test.mjs   prueft die Umgebung, die satz_node einem Satz gibt
const V_SATZ = `import { existsSync, readFileSync } from "node:fs"
const datei = existsSync("cfg.local.json") ? "cfg.local.json" : "cfg.json"
JSON.parse(readFileSync(datei, "utf8"))
console.log("  ok   " + datei + " ist gueltig")
`
// Die Werte werden verglichen, nicht nur ihr Dasein (Kalt-Review MO-136): die
// Erwartung kommt ueber ERWARTET_*, die kein GIT_-Praefix tragen und deshalb
// beim Satz ankommen. Fehlt sie, ist der Satz rot.
const E_SATZ = `import { existsSync, realpathSync } from "node:fs"
const fremd = Object.keys(process.env).filter((k) => k.startsWith("GIT_"))
const gleich = (ist, soll) => {
  try { return Boolean(ist && soll) && realpathSync.native(ist) === realpathSync.native(soll) } catch { return false }
}
const pruef = (name, soll) => gleich(process.env[name], process.env[soll]) ? "" : name + " ist " + (process.env[name] || "leer") + ", erwartet " + (process.env[soll] || "keine Erwartung")
const befund = [
  existsSync(".git") ? "cwd traegt .git" : "",
  existsSync("cfg.local.json") ? "unverfolgte cfg.local.json liegt im cwd" : "",
  pruef("VORHAKEN_GIT_DIR", "ERWARTET_GIT_DIR"),
  pruef("VORHAKEN_GIT_INDEX", "ERWARTET_GIT_INDEX"),
  pruef("BENEOS_PROGRAMMING", "ERWARTET_PROGRAMMIERORDNER"),
  fremd.length ? "GIT_* geerbt: " + fremd.join(",") : "",
].filter(Boolean)
console.log(befund.length ? "  ROT  Umgebung: " + befund.join("; ") : "  ok   Umgebung")
process.exit(befund.length ? 1 : 0)
`
t.abschnitt("Indexkopie: unverfolgte Vorzugsdatei und Umgebung (MO-136)")
try {
  const r = wegwerf("idx")
  git(r, "init", "-q", "-b", "stream-beta")
  for (const p of ["tools/haken/pre-commit", "tools/haken/lesemenge.mjs", "tools/haken/lesespur.mjs", "tools/lib/kindlauf.mjs", "tools/lib/programmierordner.mjs"]) schreib(r, p, ausIndex(p))
  schreib(r, "tools/haken/wachen/probe.sh", `${WAECHTER}${["v", "e"].map((n) => `if waehle "tools/${n}.test.mjs"; then\n  fahre "tools/${n}.test.mjs" "satz-${n}"\nfi\n`).join("")}`)
  schreib(r, "tools/v.test.mjs", V_SATZ)
  schreib(r, "tools/e.test.mjs", E_SATZ)
  schreib(r, "cfg.json", `{"a": 1}\n`)
  git(r, "add", "--", "tools", "cfg.json")
  git(r, "commit", "-q", "--no-verify", "-m", "basis")
  schreib(r, "cfg.local.json", `{"lokal": true}\n`)
  // Ohne BENEOS_PROGRAMMING: --schreiben muss den Programmierordner selbst
  // herleiten (satzUmgebung), sonst ist e schon beim Messen rot.
  // Erwartet ist der Elternordner des Wegwerf-Repos (zweimal dirname auf das
  // common-dir r/.git), dazu dessen git-dir und Index.
  const { BENEOS_PROGRAMMING: _bp, ...ohneOrdner } = env
  const erwartet = { ...ohneOrdner, ERWARTET_GIT_DIR: path.join(r, ".git"), ERWARTET_GIT_INDEX: path.join(r, ".git", "index"), ERWARTET_PROGRAMMIERORDNER: path.dirname(r) }
  const { schreibRc, schreibAus } = karteSchreiben(r, erwartet)
  const karte = existsSync(path.join(r, "tools/haken/lesemenge.json")) ? JSON.parse(lies(r, "tools/haken/lesemenge.json")).saetze : {}
  t.gleich("Indexkopie: --schreiben endet mit 0 (e ist auch beim Messen gruen)", schreibRc === 0 ? 0 : `${schreibRc}: ${schreibAus.slice(-300)}`, 0)
  t.gleich("v traegt cfg.json und die Abwesenheitsprobe cfg.local.json (gemessen ohne die unverfolgte Datei)",
    JSON.stringify(karte["tools/v.test.mjs"]?.lesemenge), JSON.stringify(["cfg.json", "cfg.local.json"]))

  const kaputt = (() => { schreib(r, "cfg.json", "{kaputt\n"); git(r, "add", "--", "cfg.json"); return haken(r) })()
  t.gleich("kaputte cfg.json vorgemerkt, gueltige cfg.local.json unverfolgt: v laeuft und der Haken ist rot",
    kaputt.rc === 1 && kaputt.aus.includes("pre-commit: ROT  satz-v") ? 0 : kaputt.aus.slice(-400), 0)
  const heil = (() => { schreib(r, "cfg.json", `{"a": 2}\n`); git(r, "add", "--", "cfg.json"); return haken(r) })()
  t.gleich("Gegenwert: gueltige cfg.json vorgemerkt: v laeuft und der Haken ist gruen",
    heil.rc === 0 && heil.aus.includes("pre-commit: ok  satz-v") ? 0 : heil.aus.slice(-400), 0)

  // Die Umgebung: ein GIT_* des Hakens darf nicht ankommen, BENEOS_PROGRAMMING
  // setzt der Haken selbst, wenn es fehlt.
  schreib(r, "tools/e.test.mjs", `// vorgemerkt, damit e laeuft\n${E_SATZ}`)
  git(r, "add", "--", "tools/e.test.mjs")
  const u = spawnSync("sh", ["tools/haken/pre-commit"], { cwd: r, env: { ...erwartet, GIT_PROBE_MO136: "1" }, encoding: "utf8", timeout: 300000 })
  git(r, "reset", "-q", "--hard", "HEAD")
  const uAus = `${u.stdout ?? ""}${u.stderr ?? ""}`
  t.gleich("satz_node: e laeuft in der Kopie ohne .git, ohne cfg.local.json, ohne GIT_*, mit VORHAKEN_GIT_DIR, VORHAKEN_GIT_INDEX und BENEOS_PROGRAMMING",
    u.status === 0 && uAus.includes("pre-commit: ok  satz-e") ? 0 : uAus.slice(-500), 0)
} catch (e) {
  t.gleich("Indexkopie: Wegwerf-Repo laeuft ohne Ausnahme", String(e?.stack ?? e).slice(0, 400), "")
}

// paket-grenze-bench schwieg ohne Repo mit Austritt 0; in der Indexkopie des
// Hakens waere sie stumm gruen gewesen (MO-136).
t.abschnitt("paket-grenze-bench: ohne Repo nicht gemessen (MO-136)")
try {
  const ohneVorhaken = Object.fromEntries(Object.entries(env).filter(([k]) => !k.startsWith("VORHAKEN_")))
  const BENCH = "tools/paket-grenze-bench/bench.mjs"
  const o = wegwerf("paket")
  schreib(o, BENCH, ausIndex(BENCH))
  const a = spawnSync(process.execPath, [BENCH], { cwd: o, env: ohneVorhaken, encoding: "utf8" })
  const aAus = `${a.stdout ?? ""}${a.stderr ?? ""}`
  t.gleich("ohne Repo und ohne VORHAKEN_GIT_DIR: Austritt 2 mit NICHT GEMESSEN", a.status === 2 && aAus.includes("NICHT GEMESSEN") ? 0 : `${a.status}: ${aAus.slice(-200)}`, 0)
  const repo = wegwerf("paket-repo")
  git(repo, "init", "-q")
  // Die Bench liest .gitattributes aus dem vorgemerkten Baum; ohne sie bricht sie ab.
  schreib(repo, "module.json", "{}\n")
  schreib(repo, ".gitattributes", "*.test.mjs export-ignore\n")
  git(repo, "add", "--", "module.json", ".gitattributes")
  const b = spawnSync(process.execPath, [BENCH], { cwd: o, env: { ...ohneVorhaken, VORHAKEN_GIT_DIR: path.join(repo, ".git") }, encoding: "utf8" })
  const bAus = `${b.stdout ?? ""}${b.stderr ?? ""}`
  t.gleich("Gegenwert: mit VORHAKEN_GIT_DIR auf ein Repo misst sie bis zur Summenzeile",
    !bAus.includes("kein Git-Baum lesbar") && /paket-grenze-bench: \d+ gruen, \d+ rot/.test(bAus) ? 0 : `${b.status}: ${bAus.slice(-200)}`, 0)
} catch (e) {
  t.gleich("paket-grenze-bench: Wegwerf-Ordner laufen ohne Ausnahme", String(e?.stack ?? e).slice(0, 400), "")
}

// Nachpruefung B1: tools/regression.mjs urteilt mit derselben Deckung.
{
  const aufrufe = [...ausIndex("tools/regression.mjs").matchAll(/\babgleich\(([^()]+)\)/g)].map((m) => m[1].split(",").length)
  t.struktur("jeder abgleich-Aufruf in tools/regression.mjs reicht verfolgt durch (vier Argumente)", aufrufe.length > 0 && aufrufe.every((n) => n === 4), true)
}

// ------------------------------------------------------- Zeitgrenze --
// stre-T-798: `--schreiben` misst jeden Satz unter einer Grenze. Ohne Angabe
// gilt die Grenze des Satzes lesemenge aus tools/lib/kindlauf.mjs (600000 ms),
// fuer die Saetze in GRENZE_MESSEN von lesemenge.mjs deren eigene (stre-T-1126);
// `--zeitgrenze <ms>` setzt sie fuer alle, ein ungueltiger Wert bricht vor dem
// ersten Satz ab. Gemessen an einem Satz, der 6 s schlaeft.
t.abschnitt("Zeitgrenze von --schreiben")
try {
  const r = wegwerf("zeit")
  git(r, "init", "-q", "-b", "stream-beta")
  for (const p of ["tools/haken/lesemenge.mjs", "tools/haken/lesespur.mjs", "tools/lib/kindlauf.mjs", "tools/lib/programmierordner.mjs"]) schreib(r, p, ausIndex(p))
  schreib(r, "tools/haken/wachen/probe.sh", `if waehle "tools/langsam.test.mjs"; then\n  fahre "tools/langsam.test.mjs" "satz-langsam"\nfi\n`
    + `if waehle "tools/zwei.test.mjs"; then\n  fahre "tools/zwei.test.mjs" "satz-zwei"\nfi\n`
    + `if waehle "tools/haken/vorhaken.test.mjs"; then\n  fahre "tools/haken/vorhaken.test.mjs" "satz-vorhaken"\nfi\n`)
  // stre-T-1126: ein schneller Satz unter dem Pfad der Ausnahme. Seine Messzeile
  // zeigt, ob die Ausnahme beim Messen ankommt, nicht nur in der Kopfzeile.
  schreib(r, "tools/haken/vorhaken.test.mjs", `console.log("ok")\n`)
  schreib(r, "tools/langsam.test.mjs", `await new Promise((ok) => setTimeout(ok, 6000))\n`)
  // stre-T-1126: ein Satz, der beim Messen mit 2 endet, ist unbestimmt; die
  // Messzeile nennt den Grund, damit niemand "unbestimmt" als Zeitbefund liest.
  schreib(r, "tools/zwei.test.mjs", `console.log("NICHT MESSBAR: zz-probe")\nprocess.exit(2)\n`)
  git(r, "add", "--", "tools")
  git(r, "commit", "-q", "--no-verify", "-m", "basis")
  const karte = path.join(r, "tools/haken/lesemenge.json")
  const schreiben = (...extra) => {
    rmSync(karte, { force: true })
    const s = spawnSync(process.execPath, ["tools/haken/lesemenge.mjs", "--schreiben", ...extra], { cwd: r, env, encoding: "utf8", timeout: 120000 })
    return { rc: s.status, aus: `${s.stdout ?? ""}${s.stderr ?? ""}`, karte: existsSync(karte) }
  }

  const ohne = schreiben()
  t.gleich("ohne Angabe: die Grenze ist 600000 ms", ohne.aus.includes("Grenze je Satz 600000 ms"), true)
  t.gleich("ohne Angabe: der 6-s-Satz ist gruen und die Karte steht", ohne.rc === 0 && ohne.karte ? 0 : `${ohne.rc}: ${ohne.aus.slice(-300)}`, 0)
  // stre-T-1126 P4: die Ausnahme steht mit Grund in der Ausgabe.
  t.gleich("T-1126 P4 ohne Angabe: die Ausgabe nennt vorhaken.test mit 1500000 ms und Grund",
    /lesemenge: Ausnahme tools\/haken\/vorhaken\.test\.mjs 1500000 ms \([^)]+\)/.test(ohne.aus), true)
  // stre-T-1126 P5: die Messzeile eines unbestimmten Satzes nennt den Grund.
  t.gleich("T-1126 P5 unbestimmt: die Messzeile nennt den Grund",
    /unbestimmt tools\/zwei\.test\.mjs \(\d+\.\d s, Austritt 2 beim Messen: NICHT MESSBAR: zz-probe\)/.test(ohne.aus), true)
  // stre-T-1126 P6: die Ausnahme kommt beim Messen an (Kalt-Review W1).
  const MESSZEILE_VORHAKEN = /(gemessen|unbestimmt) +tools\/haken\/vorhaken\.test\.mjs \(\d+\.\d s, Grenze 1500000 ms/
  t.gleich("T-1126 P6 ohne Angabe: vorhaken.test wird mit 1500000 ms gemessen", MESSZEILE_VORHAKEN.test(ohne.aus), true)

  const kurz = schreiben("--zeitgrenze", "2000")
  t.gleich("--zeitgrenze 2000: die Grenze ist 2000 ms", kurz.aus.includes("Grenze je Satz 2000 ms"), true)
  t.gleich("--zeitgrenze 2000: der 6-s-Satz ist rot mit Austritt 128", kurz.rc === 1 && kurz.aus.includes("Austritt 128"), true)
  t.gleich("--zeitgrenze 2000: keine Karte geschrieben", kurz.karte, false)

  const lang = schreiben("--zeitgrenze", "30000")
  t.gleich("--zeitgrenze 30000: die Grenze ist 30000 ms", lang.aus.includes("Grenze je Satz 30000 ms"), true)
  t.gleich("--zeitgrenze 30000: der 6-s-Satz ist gruen und die Karte steht", lang.rc === 0 && lang.karte, true)
  t.gleich("T-1126 P4 Gegenwert: mit --zeitgrenze keine Ausnahmezeile", lang.aus.includes("Ausnahme "), false)
  t.gleich("T-1126 P6 Gegenwert: mit --zeitgrenze misst vorhaken.test unter 30000 ms", /vorhaken\.test\.mjs \(\d+\.\d s, Grenze /.test(lang.aus), false)

  for (const [name, extra] of [["abc", ["abc"]], ["0", ["0"]], ["1.5", ["1.5"]], ["ohne Wert", []]]) {
    const u = schreiben("--zeitgrenze", ...extra)
    t.gleich(`--zeitgrenze ${name}: Austritt 64 mit Meldung`, u.rc === 64 && u.aus.includes("--zeitgrenze needs whole milliseconds"), true)
    t.gleich(`--zeitgrenze ${name}: kein Satz gemessen, keine Karte`, !u.aus.includes("langsam") && !u.karte, true)
  }
} catch (e) {
  t.gleich("Zeitgrenze: Wegwerf-Repo laeuft ohne Ausnahme", String(e?.stack ?? e).slice(0, 400), "")
}

// stre-T-1126: vorhaken.test faehrt den Haken mehrfach und lief unter Last bis
// 801 s; die Vorgabe 600000 schnitt ihn bei 600,1 s ab (Austritt 128). Er
// bekommt ohne --zeitgrenze eine eigene Grenze, ein ausdrueckliches
// --zeitgrenze gilt fuer alle Saetze.
t.abschnitt("Grenze je gemessenem Satz (stre-T-1126)")
try {
  const lm = await import(pathToFileURL(path.join(WURZEL, "tools/haken/lesemenge.mjs")).href)
  const fuer = typeof lm.messGrenze === "function" ? lm.messGrenze : () => "messGrenze fehlt"
  t.gleich("T-1126 P1 ohne Schalter: vorhaken.test bekommt 1500000", fuer("tools/haken/vorhaken.test.mjs", 600000, false), 1500000)
  t.gleich("T-1126 P2 Gegenwert: ein anderer Satz behaelt die Vorgabe", fuer("tools/haken/wachen.test.mjs", 600000, false), 600000)
  t.gleich("T-1126 P3 Gegenwert: ein ausdrueckliches --zeitgrenze gilt auch fuer vorhaken.test", fuer("tools/haken/vorhaken.test.mjs", 30000, true), 30000)
} catch (e) {
  t.gleich("Grenze je Satz: Import laeuft ohne Ausnahme", String(e?.stack ?? e).slice(0, 400), "")
}

// ------------------------------------------------------------------- Spur --
t.abschnitt("Spur: unabhaengige Gegenprobe")
{
  const o = wegwerf("spur")
  git(o, "init", "-q")
  for (const [p, text] of [["a.txt", "a"], ["b.txt", "b"], ["d/eins.txt", "1"], ["e.txt", "e"], ["g.txt", "g"],
    ["h.txt", "h"], ["i.txt", "i"], ["j.txt", "j"],
    ["kr/eins.txt", "1"], ["ks/eins.txt", "1"], ["c.txt", "c"], ["or/eins.txt", "1"],
    ["code.js", `process.getBuiltinModule("node:fs").readFileSync("e.txt", "utf8")`]]) schreib(o, p, text)
  git(o, "add", "--", ".")
  schreib(o, "probe.mjs", `import { readFileSync, readdirSync, stat, realpathSync } from "node:fs"
import fs from "node:fs"
import { Worker } from "node:worker_threads"
await new Promise((fertig) => stat("h.txt", fertig))
realpathSync.native("i.txt")
await fs.promises.realpath("j.txt")
if (process.env.MIT_WORKER) await new Promise((fertig) => new Worker("0", { eval: true }).on("exit", fertig))
import { execFileSync } from "node:child_process"
readFileSync("a.txt", "utf8")
await fs.promises.readFile("b.txt", "utf8")
readdirSync("d")
new Function(readFileSync("code.js", "utf8"))()
execFileSync("git", ["show", ":g.txt"])
// MO-087: Ordnerkopie synchron und mit Rueckruf, Dateikopie und opendir mit Rueckruf.
import { tmpdir } from "node:os"
import path from "node:path"
const ziel = fs.mkdtempSync(path.join(tmpdir(), "lm-spur-kopie-"))
fs.cpSync("ks", path.join(ziel, "ks"), { recursive: true })
await new Promise((fertig) => fs.cp("kr", path.join(ziel, "kr"), { recursive: true }, fertig))
await new Promise((fertig) => fs.copyFile("c.txt", path.join(ziel, "c.txt"), fertig))
await new Promise((fertig) => fs.opendir("or", (f, d) => { d?.closeSync(); fertig(f) }))
fs.rmSync(ziel, { recursive: true, force: true })
`)
  // Die Kopie heisst lesespur.mjs: laeuft dieser Satz selbst unter der Spur
  // des Hakens, haengt die sonst ihre eigene Fassung an (mitSpur erkennt die
  // Spur am Namen), und deren Abgleich verdeckte die Gegenprobe.
  let kopie = 0
  const spurMit = (spurText, extra = {}) => {
    kopie += 1
    const datei = path.join(o, `v${kopie}`, "lesespur.mjs")
    mkdirSync(path.dirname(datei), { recursive: true })
    writeFileSync(datei, spurText)
    const aus = path.join(o, `aus-${kopie}.jsonl`)
    const e = { ...env, ...extra }
    const p = spawnSync(process.execPath, ["probe.mjs"], {
      cwd: o, encoding: "utf8",
      env: { ...e, NODE_OPTIONS: mitEigenerSpur(e.NODE_OPTIONS, pathToFileURL(datei).href), LESESPUR_AUS: aus },
    })
    const eintraege = existsSync(aus) ? readFileSync(aus, "utf8").split("\n").filter(Boolean).map((z) => JSON.parse(z)) : []
    return { rc: p.status, eintraege }
  }
  const lm = await import(pathToFileURL(path.join(WURZEL, "tools/haken/lesemenge.mjs")).href)
  const verfolgt = new Set(git(o, "ls-files").split("\n").filter(Boolean))
  const spurText = ausIndex("tools/haken/lesespur.mjs")
  const mit = spurMit(spurText)
  const ausgewertet = lm.auswerten(mit.eintraege, o, verfolgt)
  const menge = ausgewertet.lesemenge
  t.gleich("Probesatz unter der Spur endet mit 0", mit.rc, 0)
  t.gleich("Probesatz ohne Worker ist bestimmt", ausgewertet.unbestimmt.length, 0)
  for (const [weg, p] of [["benannter ESM-Import", "a.txt"], ["fs.promises.readFile", "b.txt"], ["readdirSync", "d/"],
    ["gelesene Datei fuer new Function", "code.js"], ["Lesestelle in new Function", "e.txt"], ["git show :pfad", "g.txt"],
    ["stat mit Rueckruf", "h.txt"], ["realpathSync.native", "i.txt"], ["fs.promises.realpath", "j.txt"]]) {
    t.gleich(`die Spur sieht ${weg} (${p})`, menge.includes(p), true)
  }
  for (const [weg, p] of [["cpSync eines Ordners als Inhalt", "ks/**"], ["fs.cp mit Rueckruf als Inhalt", "kr/**"],
    ["fs.copyFile mit Rueckruf", "c.txt"], ["fs.opendir mit Rueckruf", "or/"]]) {
    t.gleich(`die Spur sieht ${weg} (${p})`, menge.includes(p), true)
  }
  t.gleich("Gegenwert: eine Ordnerkopie ist keine Auflistung (ks/ fehlt)", menge.includes("ks/"), false)
  const SYNC = "module.syncBuiltinESMExports()"
  t.struktur("die Spur gleicht die ESM-Exporte ab", spurText.includes(SYNC), true)
  const ohne = spurMit(spurText.replace(SYNC, "void 0"))
  const mengeOhne = lm.auswerten(ohne.eintraege, o, verfolgt).lesemenge
  t.gleich("Gegenprobe: ohne Abgleich fehlt der benannte ESM-Import (a.txt)", mengeOhne.includes("a.txt"), false)
  t.gleich("Gegenprobe: ohne Abgleich sieht sie fs.promises weiter (b.txt)", mengeOhne.includes("b.txt"), true)
  const mitWorker = lm.auswerten(spurMit(spurText, { MIT_WORKER: "1" }).eintraege, o, verfolgt)
  t.gleich("ein Worker-Thread macht den Satz unbestimmt", mitWorker.unbestimmt.some((g) => /worker_threads\.Worker/.test(g)), true)
}

// ---------------------------------------------------------------- Deckung --
t.abschnitt("Deckung und git-Formen")
{
  const lm = await import(pathToFileURL(path.join(WURZEL, "tools/haken/lesemenge.mjs")).href)
  t.gleich("Ordnerform aus ls-files deckt die Datei selbst", lm.beruehrt(["tools/neu.json/"], ["tools/neu.json"]), "tools/neu.json")
  t.gleich("Abwesenheitsprobe in Dateiform deckt eine Datei darunter", lm.beruehrt(["tools/kommt-noch"], ["tools/kommt-noch/x.mjs"]), "tools/kommt-noch/x.mjs")
  t.gleich("Gegenwert: tools/a deckt tools/ab nicht", lm.beruehrt(["tools/a", "tools/a/"], ["tools/ab", "tools/ab/x.mjs"]), null)
  const w = path.join(tmpdir(), "lm-deckung")
  const k = (args) => ({ art: "kind", cwd: w, befehl: "git", args, node: false })
  const a = lm.auswerten([k(["rev-parse", "HEAD:daten/r.txt"]), k(["show", ":0:daten/s.txt"]), k(["rev-parse", "--show-toplevel"])], w, new Set())
  t.gleich("rev-parse <rev>:<pfad> ist eine Lesestelle", a.lesemenge.includes("daten/r.txt"), true)
  t.gleich("die Indexstufe :0: wird abgeschnitten", JSON.stringify(a.lesemenge), JSON.stringify(["daten/r.txt", "daten/s.txt"]))
  t.gleich("rev-parse ohne Pfad bleibt bestimmt", a.unbestimmt.length, 0)
  const b = lm.auswerten([k(["show", "--name-only", "HEAD"])], w, new Set())
  t.gleich("git show HEAD ohne Pfad macht unbestimmt", b.unbestimmt.some((g) => /git show HEAD/.test(g)), true)
  const c = lm.auswerten([k(["show", "0123456789abcdef0123456789abcdef01234567"])], w, new Set())
  t.gleich("Gegenwert: git show <fester Stand> bleibt bestimmt", c.unbestimmt.length, 0)

}
// MO-087: Status. Ein String ist ein Pfad mit unbekanntem Status (deckt wie bisher).
t.abschnitt("Status, Einordnung und Nachmessung (MO-087)")
try {
  const lm = await import(pathToFileURL(path.join(WURZEL, "tools/haken/lesemenge.mjs")).href)
  const w = path.join(tmpdir(), "lm-deckung")
  const k = (args) => ({ art: "kind", cwd: w, befehl: "git", args, node: false })
  const v = (pfad, status) => ({ pfad, status })
  const ber = (menge, status) => lm.beruehrt(menge, [v("d/x.txt", status)])
  t.gleich("Auflistung d/, M an d/x.txt: beruehrt nicht", ber(["d/"], "M"), null)
  t.gleich("Auflistung d/, A d/x.txt: beruehrt", ber(["d/"], "A"), "d/x.txt")
  t.gleich("Auflistung d/, D d/x.txt: beruehrt", ber(["d/"], "D"), "d/x.txt")
  t.gleich("Auflistung d/, T d/x.txt (Typwechsel): beruehrt", ber(["d/"], "T"), "d/x.txt")
  t.gleich("Wurzelauflistung, M: beruehrt nicht", ber([""], "M"), null)
  t.gleich("Gegenwert: Inhalt d/**, M: beruehrt", ber(["d/**"], "M"), "d/x.txt")
  t.gleich("Gegenwert: Inhalt **, M: beruehrt", ber(["**"], "M"), "d/x.txt")
  t.gleich("Gegenwert: Dateiform d/x.txt, M: beruehrt", ber(["d/x.txt"], "M"), "d/x.txt")
  t.gleich("Gegenwert: Status unbekannt (String): Auflistung beruehrt", lm.beruehrt(["d/"], ["d/x.txt"]), "d/x.txt")
  t.gleich("Inhalt d/** deckt dd/x.txt nicht", lm.beruehrt(["d/**"], [v("dd/x.txt", "M")]), null)

  const z = (...teile) => `${teile.join("\0")}\0`
  t.gleich("vorgemerktAus: A, M, D", JSON.stringify(lm.vorgemerktAus(z("A", "n.txt", "M", "m.txt", "D", "d.txt"))),
    JSON.stringify([v("n.txt", "A"), v("m.txt", "M"), v("d.txt", "D")]))
  t.gleich("vorgemerktAus: R bringt den alten Pfad als D und den neuen als A", JSON.stringify(lm.vorgemerktAus(z("R100", "alt.txt", "neu.txt"))),
    JSON.stringify([v("alt.txt", "D"), v("neu.txt", "A")]))
  t.gleich("vorgemerktAus: C bringt nur den neuen Pfad als A", JSON.stringify(lm.vorgemerktAus(z("C075", "q.txt", "k.txt"))),
    JSON.stringify([v("k.txt", "A")]))
  t.gleich("vorgemerktAus: leerer Text und Status ohne Pfad", JSON.stringify([...lm.vorgemerktAus(""), ...lm.vorgemerktAus("A\0")]), "[]")

  // Einordnung der git-Aufrufe: Namen sind Auflistung, Inhalt ist `x/**`.
  const form = (args, verfolgt = new Set()) => JSON.stringify(lm.auswerten([k(args)], w, verfolgt).lesemenge)
  t.gleich("ls-files -s ohne Pfad: Inhalt **", form(["ls-files", "-s", "-z"]), JSON.stringify(["**"]))
  t.gleich("ls-files -s -- x/: Inhalt x/**", form(["ls-files", "-s", "--", "x/"]), JSON.stringify(["x/**"]))
  t.gleich("Gegenwert: ls-files -- x/: Auflistung x/", form(["ls-files", "--", "x/"]), JSON.stringify(["x/"]))
  t.gleich("ls-files -- p.json (verfolgt): Auflistung p.json/", form(["ls-files", "--", "p.json"], new Set(["p.json"])), JSON.stringify(["p.json/"]))
  t.gleich("ls-files --others --exclude-standard: Inhalt **", form(["ls-files", "--others", "--exclude-standard"]), JSON.stringify(["**"]))
  t.gleich("ls-tree HEAD -- x/ ohne --name-only: Inhalt x/**", form(["ls-tree", "HEAD", "--", "x/"]), JSON.stringify(["x/**"]))
  t.gleich("Gegenwert: ls-tree --name-only HEAD -- x/: Auflistung x/", form(["ls-tree", "--name-only", "HEAD", "--", "x/"]), JSON.stringify(["x/"]))
  t.gleich("rev-parse HEAD:x/: Inhalt x/**", form(["rev-parse", "HEAD:x/"]), JSON.stringify(["x/**"]))
  t.gleich("cat-file -p HEAD:x/: Inhalt x/**", form(["cat-file", "-p", "HEAD:x/"]), JSON.stringify(["x/**"]))
  t.gleich("Gegenwert: show HEAD:x/ bleibt Auflistung x/", form(["show", "HEAD:x/"]), JSON.stringify(["x/"]))
  t.gleich("cat-file --batch ohne Pfad: Inhalt **", form(["cat-file", "--batch"]), JSON.stringify(["**"]))

  // Ein verfolgter Ordner ohne `/` (existsSync, statSync, HEAD:x). Unter dem
  // Haken liest wachen.test so `tools/haken/wachen`; als Dateiform meldete die
  // Nachmessung Wachstum gegen die Auflistung `tools/haken/wachen/`.
  const ord = new Set(["x/a.sh", "x/u/b.sh", "y.txt"])
  const liesOrd = (rel) => JSON.stringify(lm.auswerten([{ art: "lies", pfad: path.join(w, rel) }], w, ord).lesemenge)
  t.gleich("existsSync auf verfolgten Ordner x: Auflistung x/", liesOrd("x"), JSON.stringify(["x/"]))
  t.gleich("existsSync auf verfolgten Unterordner x/u: Auflistung x/u/", liesOrd("x/u"), JSON.stringify(["x/u/"]))
  t.gleich("Gegenwert: Lesen einer verfolgten Datei y.txt bleibt Dateiform", liesOrd("y.txt"), JSON.stringify(["y.txt"]))
  t.gleich("Gegenwert: Abwesenheitsprobe auf x/a bleibt Dateiform", liesOrd("x/a"), JSON.stringify(["x/a"]))
  t.gleich("rev-parse HEAD:x (verfolgter Ordner ohne /): Inhalt x/**", form(["rev-parse", "HEAD:x"], ord), JSON.stringify(["x/**"]))
  t.gleich("Gegenwert: show HEAD:x (verfolgter Ordner ohne /): Auflistung x/", form(["show", "HEAD:x"], ord), JSON.stringify(["x/"]))
  t.gleich("Gegenwert: rev-parse HEAD:y.txt bleibt Dateiform", form(["rev-parse", "HEAD:y.txt"], ord), JSON.stringify(["y.txt"]))

  // Nachmessung: eine Auflistung deckt keine neue Dateilesung darunter.
  t.gleich("abgleich: Auflistung d/, neu gelesen d/a.txt: Wachstum", lm.abgleich("s", { lesemenge: ["d/"] }, { lesemenge: ["d/", "d/a.txt"] }).length, 1)
  t.gleich("Gegenwert: abgleich: Inhalt d/** deckt d/a.txt", lm.abgleich("s", { lesemenge: ["d/**"] }, { lesemenge: ["d/a.txt"] }).length, 0)
  t.gleich("Gegenwert: abgleich: Auflistung d/ deckt die Auflistung d/sub/", lm.abgleich("s", { lesemenge: ["d/"] }, { lesemenge: ["d/sub/"] }).length, 0)
  t.gleich("abgleich: Auflistung d/, neu Inhalt d/sub/**: Wachstum", lm.abgleich("s", { lesemenge: ["d/"] }, { lesemenge: ["d/sub/**"] }).length, 1)
  // Kalt-Review W1: die blosse Form eines Ordners (existsSync nach dem Loeschen).
  t.gleich("abgleich: Auflistung opt/ deckt die blosse Form opt, die keine verfolgte Datei ist",
    lm.abgleich("s", { lesemenge: ["opt/"] }, { lesemenge: ["opt"] }, new Set(["a.txt"])).length, 0)
  t.gleich("Gegenwert: abgleich: opt ist eine verfolgte Datei: Wachstum",
    lm.abgleich("s", { lesemenge: ["opt/"] }, { lesemenge: ["opt"] }, new Set(["opt"])).length, 1)
  t.gleich("Gegenwert: abgleich: Wurzelauflistung deckt keine Datei a.txt",
    lm.abgleich("s", { lesemenge: [""] }, { lesemenge: ["a.txt"] }, new Set()).length, 1)
  t.gleich("Gegenwert: abgleich: opt/ deckt die Dateilesung opt/z.txt nicht",
    lm.abgleich("s", { lesemenge: ["opt/"] }, { lesemenge: ["opt/z.txt"] }, new Set()).length, 1)
  t.gleich("Gegenwert: abgleich: Dateiform tools/kommt-noch deckt tools/kommt-noch/x.mjs", lm.abgleich("s", { lesemenge: ["tools/kommt-noch"] }, { lesemenge: ["tools/kommt-noch/x.mjs"] }).length, 0)
} catch (e) {
  t.gleich("Status: reine Proben laufen ohne Ausnahme", String(e?.stack ?? e).slice(0, 400), "")
}

// MO-131: Ein Kind mit GIT_DIR liest das Repo, auf das GIT_DIR zeigt. Nur
// unser git-dir und unser common-dir zaehlen als Lesen im Repo. Die Orte
// kommen als Argument an auswerten, damit die Proben nicht am Ort des Laufs
// haengen (MO-136 verlegt Messen und Fahren spaeter in eine Indexkopie).
t.abschnitt("Fremdes GIT_DIR (MO-131)")
try {
  const lm = await import(pathToFileURL(path.join(WURZEL, "tools/haken/lesemenge.mjs")).href)
  const basis = path.join(tmpdir(), "lm-gitdir")
  const haupt = path.join(basis, "haupt")
  const fremd = path.join(basis, "fremd")
  const fremdGit = path.join(fremd, ".git")
  const k = (args, cwd, mehr = {}) => ({ art: "kind", cwd, befehl: "git", args, node: false, ...mehr })
  const menge = (wurzel, eintraege, orte) => JSON.stringify(lm.auswerten(eintraege, wurzel, new Set(), orte).lesemenge)
  const LEER = JSON.stringify([])
  const X = JSON.stringify(["tools/x.sh"])
  const orteHaupt = [path.join(haupt, ".git")]
  const show = (cwd, mehr) => [k(["show", ":tools/x.sh"], cwd, mehr)]

  t.gleich("(a) GIT_DIR fremd, show :tools/x.sh: zaehlt nicht", menge(haupt, show(fremd, { gitDir: fremdGit }), orteHaupt), LEER)
  t.gleich("(b) Gegenwert: GIT_DIR gleich dem eigenen git-dir, aus einer Wegwerfkopie: zaehlt",
    menge(haupt, show(fremd, { gitDir: path.join(haupt, ".git") }), orteHaupt), X)
  t.gleich("(d) relatives GIT_DIR wird gegen das cwd des Kindes aufgeloest: .git im fremden Ordner zaehlt nicht",
    menge(haupt, show(fremd, { gitDir: ".git" }), orteHaupt), LEER)
  t.gleich("(d) Gegenwert: relatives GIT_DIR ../haupt/.git aus dem fremden Ordner zaehlt",
    menge(haupt, show(fremd, { gitDir: "../haupt/.git" }), orteHaupt), X)
  t.gleich("(e) --git-dir als Schalter, fremd: zaehlt nicht",
    menge(haupt, [k(["--git-dir", fremdGit, "show", ":tools/x.sh"], fremd)], orteHaupt), LEER)
  t.gleich("(e) --git-dir=<fremd>: zaehlt nicht",
    menge(haupt, [k([`--git-dir=${fremdGit}`, "show", ":tools/x.sh"], fremd)], orteHaupt), LEER)
  t.gleich("(f) GIT_DIR fremd, GIT_WORK_TREE in der Wurzel: zaehlt (streng)",
    menge(haupt, show(fremd, { gitDir: fremdGit, gitWorkTree: haupt }), orteHaupt), X)
  t.gleich("(f) GIT_DIR fremd, --work-tree=<wurzel>: zaehlt (streng)",
    menge(haupt, [k([`--git-dir=${fremdGit}`, `--work-tree=${haupt}`, "show", ":tools/x.sh"], fremd)], orteHaupt), X)
  t.gleich("(f) GIT_DIR fremd ohne Arbeitsbaum, cwd in der Wurzel: zaehlt (git nimmt das cwd als Arbeitsbaum)",
    menge(haupt, show(path.join(haupt, "tools"), { gitDir: fremdGit }), orteHaupt), X)
  t.gleich("(f) GIT_DIR fremd, --work-tree <wurzel> getrennt: zaehlt (streng)",
    menge(haupt, [k(["--git-dir", fremdGit, "--work-tree", haupt, "show", ":tools/x.sh"], fremd)], orteHaupt), X)
  t.gleich("(i) GIT_DIR fremd, GIT_INDEX_FILE in unserem git-dir: zaehlt (unser Index)",
    menge(haupt, show(fremd, { gitDir: fremdGit, gitIndexFile: path.join(haupt, ".git", "index") }), orteHaupt), X)
  t.gleich("(i) GIT_DIR fremd, GIT_OBJECT_DIRECTORY in unserem git-dir: zaehlt",
    menge(haupt, show(fremd, { gitDir: fremdGit, gitObjectDir: path.join(haupt, ".git", "objects") }), orteHaupt), X)
  t.gleich("(i) GIT_DIR fremd, GIT_COMMON_DIR gleich unserem: zaehlt",
    menge(haupt, show(fremd, { gitDir: fremdGit, gitCommonDir: path.join(haupt, ".git") }), orteHaupt), X)
  t.gleich("(i) Gegenwert: GIT_DIR und GIT_INDEX_FILE beide fremd: zaehlt nicht",
    menge(haupt, show(fremd, { gitDir: fremdGit, gitIndexFile: path.join(fremdGit, "index") }), orteHaupt), LEER)
  t.gleich("(g) rev-parse und cat-file unter fremdem GIT_DIR: zaehlen nicht",
    menge(haupt, [k(["rev-parse", "HEAD:tools/x.sh"], fremd, { gitDir: fremdGit }), k(["cat-file", "-p", "HEAD:tools/"], fremd, { gitDir: fremdGit })], orteHaupt), LEER)
  t.gleich("Gegenwert: ohne Orte (kein Repo) bleibt jedes GIT_DIR streng im Repo",
    menge(haupt, show(fremd, { gitDir: fremdGit }), null), X)
} catch (e) {
  t.gleich("Fremdes GIT_DIR: Proben laufen ohne Ausnahme", String(e?.stack ?? e).slice(0, 400), "")
}
try {
  const lm = await import(pathToFileURL(path.join(WURZEL, "tools/haken/lesemenge.mjs")).href)
  const fremd = path.join(tmpdir(), "lm-gitdir", "fremd")
  const k = (args, cwd, mehr = {}) => ({ art: "kind", cwd, befehl: "git", args, node: false, ...mehr })
  const menge = (wurzel, eintraege, orte) => JSON.stringify(lm.auswerten(eintraege, wurzel, new Set(), orte).lesemenge)
  const X = JSON.stringify(["tools/x.sh"])
  const show = (cwd, mehr) => [k(["show", ":tools/x.sh"], cwd, mehr)]
  // (c) und (h) mit den Orten eines echten verlinkten Baums aus gitOrte.
  const o = wegwerf("gitdir")
  const h = path.join(o, "h")
  mkdirSync(h)
  git(h, "init", "-q")
  schreib(h, "a.txt", "a")
  git(h, "add", "a.txt")
  git(h, "commit", "-q", "-m", "a")
  const baum = path.join(o, "baum")
  git(h, "worktree", "add", "-q", baum)
  const baumGit = git(baum, "rev-parse", "--absolute-git-dir").trim()
  const gemeinsam = path.resolve(baum, git(baum, "rev-parse", "--git-common-dir").trim())
  const orteBaum = lm.gitOrte(baum)
  t.gleich("(c) git-dir des verlinkten Baums zaehlt", menge(baum, show(fremd, { gitDir: baumGit }), orteBaum), X)
  t.gleich("(h) common-dir des Repos aus dem verlinkten Baum zaehlt (streng, dasselbe Repository)",
    menge(baum, show(fremd, { gitDir: gemeinsam }), orteBaum), X)
  t.gleich("(j) gitfile .git des verlinkten Baums als GIT_DIR zaehlt",
    menge(baum, show(fremd, { gitDir: path.join(baum, ".git") }), orteBaum), X)
  // Im verlinkten Baum liegen git-dir und common-dir ausserhalb der Wurzel: nur hier
  // traegt der Vergleich "unter einem Ort", nicht schon innen(wurzel) (K2-Befund zur Sabotage L132).
  t.gleich("(i) verlinkter Baum: GIT_INDEX_FILE im git-dir des Baums, ausserhalb der Wurzel: zaehlt",
    menge(baum, show(fremd, { gitDir: path.join(fremd, ".git"), gitIndexFile: path.join(baumGit, "index") }), orteBaum), X)
  t.gleich("(i) verlinkter Baum: GIT_OBJECT_DIRECTORY im common-dir, ausserhalb der Wurzel: zaehlt",
    menge(baum, show(fremd, { gitDir: path.join(fremd, ".git"), gitObjectDir: path.join(gemeinsam, "objects") }), orteBaum), X)
  t.gleich("Gegenwert: gitOrte ausserhalb eines Repos ist null", lm.gitOrte(wegwerf("kein-repo")), null)
  // Unter dem Haken im verlinkten Baum steht GIT_DIR in der Umgebung.
  const vorher = process.env.GIT_DIR
  process.env.GIT_DIR = path.join(h, ".git")
  let orteUnterHaken
  try { orteUnterHaken = lm.gitOrte(baum) } finally { if (vorher == null) delete process.env.GIT_DIR; else process.env.GIT_DIR = vorher }
  t.gleich("gitOrte mit fremdem GIT_DIR in der Umgebung nennt die Orte der Wurzel", menge(baum, show(fremd, { gitDir: baumGit }), orteUnterHaken), X)
} catch (e) {
  t.gleich("Fremdes GIT_DIR: Proben zu gitOrte laufen ohne Ausnahme", String(e?.stack ?? e).slice(0, 400), "")
}
try {
  const lm = await import(pathToFileURL(path.join(WURZEL, "tools/haken/lesemenge.mjs")).href)
  // Ende zu Ende: ein Satz unter der Spur liest ein Wegwerf-Repo mit GIT_DIR.
  const o = wegwerf("gitdir-e2e")
  const h = path.join(o, "h")
  mkdirSync(h)
  git(h, "init", "-q")
  const f = path.join(o, "f")
  mkdirSync(f)
  git(f, "init", "-q")
  schreib(f, "fremd.txt", "f")
  schreib(f, "fremd2.txt", "f")
  git(f, "add", "fremd.txt", "fremd2.txt")
  schreib(h, "eigen.txt", "e")
  git(h, "add", "eigen.txt")
  schreib(h, "s.test.mjs", `import { execFileSync } from "node:child_process"
const F = ${JSON.stringify(f)}
execFileSync("git", ["show", ":fremd.txt"], { cwd: F, env: { ...process.env, GIT_DIR: ${JSON.stringify(path.join(f, ".git"))} } })
execFileSync("git", ["show", ":fremd2.txt"], { cwd: F, env: { ...process.env, GIT_DIR: ${JSON.stringify(path.join(f, ".git"))}, GIT_WORK_TREE: process.cwd() } })
execFileSync("git", ["show", ":eigen.txt"])
execFileSync("git", ["ls-files"], { cwd: F, env: { ...process.env, GIT_DIR: ${JSON.stringify(path.join(f, ".git"))}, GIT_INDEX_FILE: ${JSON.stringify(path.join(h, ".git", "index"))}, GIT_OBJECT_DIRECTORY: ${JSON.stringify(path.join(h, ".git", "objects"))}, GIT_COMMON_DIR: ${JSON.stringify(path.join(f, ".git"))} } })
`)
  const lauf = lm.messen(h, "s.test.mjs", { zeit: 60000 })
  const e2e = lm.eintrag(h, "s.test.mjs", lauf, new Set(git(h, "ls-files").split("\n").filter(Boolean)))
  t.gleich("Ende zu Ende: der Satz unter der Spur endet mit 0", lauf.rc, 0)
  t.gleich("Ende zu Ende: der Pfad des fremden Repos steht nicht in der Karte", (e2e.lesemenge ?? []).includes("fremd.txt"), false)
  t.gleich("Gegenwert: der eigene Pfad steht in der Karte", (e2e.lesemenge ?? []).includes("eigen.txt"), true)
  t.gleich("Ende zu Ende: die Spur schreibt GIT_INDEX_FILE des Kindes mit",
    (lauf.eintraege ?? []).some((e) => e.gitIndexFile === path.join(h, ".git", "index")), true)
  t.gleich("Ende zu Ende: die Spur schreibt GIT_OBJECT_DIRECTORY des Kindes mit",
    (lauf.eintraege ?? []).some((e) => e.gitObjectDir === path.join(h, ".git", "objects")), true)
  t.gleich("Ende zu Ende: die Spur schreibt GIT_COMMON_DIR des Kindes mit",
    (lauf.eintraege ?? []).some((e) => e.gitCommonDir === path.join(f, ".git")), true)
  t.gleich("Ende zu Ende: fremdes GIT_DIR mit GIT_WORK_TREE in der Wurzel zaehlt (die Spur schreibt gitWorkTree)",
    (e2e.lesemenge ?? []).includes("fremd2.txt"), true)

  // Nachmessung im Haken: der Satz lief aus einer Indexkopie ohne Repo
  // (fahre_weich), die Orte kommen aus dem Repo, nicht aus der Laufwurzel.
  schreib(h, "tools/haken/lesemenge.json", `${JSON.stringify({ saetze: { "s.test.mjs": { lesemenge: ["eigen.txt"] } } })}\n`)
  git(h, "add", "tools/haken/lesemenge.json")
  const kopie = path.join(o, "kopie")
  mkdirSync(kopie)
  const nachmessen = (gitDir, pfad) => {
    const spur = path.join(o, `spur-${pfad}.jsonl`)
    writeFileSync(spur, `${JSON.stringify({ art: "kind", cwd: f, befehl: "git", args: ["show", `:${pfad}`], node: false, gitDir })}\n`)
    const zeilen = path.join(o, `nachmessen-${pfad}`)
    writeFileSync(zeilen, `s.test.mjs\t${spur}\t${kopie}\t0\n`)
    const n = spawnSync(process.execPath, [path.join(WURZEL, "tools/haken/lesemenge.mjs"), "--nachmessen", zeilen], { cwd: h, env, encoding: "utf8" })
    return { rc: n.status, aus: `${n.stdout}${n.stderr}` }
  }
  const n1 = nachmessen(path.join(f, ".git"), "fremd.txt")
  t.gleich("Nachmessung aus einer Indexkopie: ein fremdes GIT_DIR ist kein Wachstum", n1.rc === 0 ? 0 : n1.aus.slice(0, 200), 0)
  const n2 = nachmessen(path.join(h, ".git"), "neu.txt")
  t.gleich("Gegenwert: Nachmessung aus einer Indexkopie mit unserem GIT_DIR: neu.txt ist Wachstum", n2.rc === 1 && n2.aus.includes("neu.txt"), true)
} catch (e) {
  t.gleich("Fremdes GIT_DIR: Ende zu Ende laeuft ohne Ausnahme", String(e?.stack ?? e).slice(0, 400), "")
}

// ----------------------------------------------- NODE_OPTIONS (MO-199) --
// messen() und die Helfer karteSchreiben/spurMit setzen die eigene Lesespur
// zu dem NODE_OPTIONS, das sie vorfinden, statt es zu ueberschreiben. Eine
// eigene Heapgrenze eines Kindes gewinnt gegen die aeussere (mitSpur).
t.abschnitt("NODE_OPTIONS von aussen bleibt (MO-199)")
try {
  const U = "file:///s/lesespur.mjs"
  const spur = `--import="${U}"`
  const m = mitEigenerSpur
  t.gleich("MO-199 mitEigenerSpur: leer ergibt nur die eigene Spur", m("", U), spur)
  t.gleich("MO-199 mitEigenerSpur: undefined ergibt nur die eigene Spur", m(undefined, U), spur)
  t.gleich("MO-199 mitEigenerSpur: eine Spur in Anfuehrungszeichen wird ersetzt", m(`--import="file:///h/lesespur.mjs" --max-old-space-size=1536`, U), `--max-old-space-size=1536 ${spur}`)
  t.gleich("MO-199 mitEigenerSpur: eine Spur ohne Anfuehrungszeichen wird ersetzt", m("--x --import=file:///h/lesespur.mjs", U), `--x ${spur}`)
  t.gleich("MO-199 mitEigenerSpur: die Leerzeichenform --import <wert> wird ersetzt", m(`--import "file:///h/lesespur.mjs" --x`, U), `--x ${spur}`)
  t.gleich("MO-199 mitEigenerSpur: zwei vorhandene Spuren ergeben eine", m(`--import="file:///a/lesespur.mjs" --import=file:///b/lesespur.mjs`, U), spur)
  t.gleich("MO-199 mitEigenerSpur: ein Pfad mit Leerzeichen in Anfuehrungszeichen wird ersetzt", m(`--import="file:///C:/mit leer/lesespur.mjs"`, U), spur)
  t.gleich("MO-199 mitEigenerSpur: data-Preload und fremdes --import bleiben", m(`--import=data:text/javascript,1 --import="file:///f/andere.mjs"`, U), `--import=data:text/javascript,1 --import="file:///f/andere.mjs" ${spur}`)
  t.gleich("MO-199 mitEigenerSpur: die eigene Spur steht hinten, --a --b bleiben davor (F7)", m("--a --b", U), `--a --b ${spur}`)

  // spurAnhang ohne LESESPUR_AUS geladen: nur die Exporte, keine zweite Spur
  // in diesem Prozess (laeuft der Satz selbst unter der Spur des Hakens).
  const vorherAus = process.env.LESESPUR_AUS
  delete process.env.LESESPUR_AUS
  let ls
  try {
    ls = await import(`${pathToFileURL(path.join(WURZEL, "tools/haken/lesespur.mjs")).href}?mo199`)
  } finally {
    if (vorherAus !== undefined) process.env.LESESPUR_AUS = vorherAus
  }
  const aussen = `--max-old-space-size=1536 ${spur}`
  t.gleich("MO-199 spurAnhang: eigene Grenze im Kind, die aeussere faellt weg", ls.spurAnhang("--max-old-space-size=256", aussen), spur)
  t.gleich("MO-199 spurAnhang: Unterstrich und Leerzeichen werden erkannt", ls.spurAnhang("--max_old_space_size 256", `--max_old_space_size 1536 ${spur}`), spur)
  t.gleich("MO-199 spurAnhang: ein Preload bleibt bei eigener Grenze", ls.spurAnhang("--max-old-space-size=256", `--import=data:text/javascript,1 ${aussen}`), `--import=data:text/javascript,1 ${spur}`)
  t.gleich("MO-199 spurAnhang: Leerraum in einem Wert in Anfuehrungszeichen bleibt", ls.spurAnhang("--max-old-space-size=256", `--import="file:///C:/a  b/x.mjs" ${aussen}`), `--import="file:///C:/a  b/x.mjs" ${spur}`)
  t.gleich("MO-199 spurAnhang: ohne eigene Grenze byte-gleich (Kind mit Preload)", ls.spurAnhang("--import=data:text/javascript,1", aussen), aussen)
  t.gleich("MO-199 spurAnhang: ohne eigene Grenze byte-gleich (Kind ohne NODE_OPTIONS)", ls.spurAnhang(undefined, aussen), aussen)

  // messen() durch einen Satz mit drei Enkeln: erbend, eigene env mit Grenze
  // 256, eigene env ohne NODE_OPTIONS (Plantest MO-199, F1 bis F9).
  const o = realpathSync(wegwerf("mo199"))
  const zeige = path.join(o, "zeige.mjs")
  writeFileSync(zeige, `import v8 from "node:v8"
import { execFileSync } from "node:child_process"
const werte = (wer) => ({ wer, opt: process.env.NODE_OPTIONS ?? null, heap: Math.round(v8.getHeapStatistics().heap_size_limit / 1048576), p: globalThis.__p === 1, andere: globalThis.__andere === true })
const ich = process.argv[2] ?? "kind"
console.log("MO199 " + JSON.stringify(werte(ich)))
if (ich === "kind") {
  process.stdout.write(execFileSync(process.execPath, [${JSON.stringify(zeige)}, "enkel"], { encoding: "utf8" }))
  process.stdout.write(execFileSync(process.execPath, [${JSON.stringify(zeige)}, "enkel-eigen"], { encoding: "utf8", env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, NODE_OPTIONS: "--max-old-space-size=256" } }))
  process.stdout.write(execFileSync(process.execPath, [${JSON.stringify(zeige)}, "enkel-leer"], { encoding: "utf8", env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot } }))
}
`)
  const andere = path.join(o, "andere", "lesespur.mjs")
  mkdirSync(path.dirname(andere), { recursive: true })
  writeFileSync(andere, "globalThis.__andere = true\n")
  const eigeneSpur = path.join(WURZEL, "tools/haken/lesespur.mjs")
  const PRELOAD = `--import=data:text/javascript;base64,${Buffer.from("globalThis.__p=1").toString("base64")}`
  const lauf = (aussenOpt, umgebung = {}) => {
    const vorher = process.env.NODE_OPTIONS
    if (aussenOpt === undefined) delete process.env.NODE_OPTIONS
    else process.env.NODE_OPTIONS = aussenOpt
    try {
      const r = messenLm(o, zeige, { spur: eigeneSpur, zeit: 60000, umgebung })
      const werte = r.aus.split(/\r?\n/).filter((z) => z.startsWith("MO199 ")).map((z) => JSON.parse(z.slice(6)))
      const geladen = r.eintraege.some((e) => e.art === "lade" && path.resolve(e.pfad ?? "") === zeige)
      return { rc: r.rc, werte, geladen, roh: r.aus.slice(0, 300) }
    } finally {
      if (vorher === undefined) delete process.env.NODE_OPTIONS
      else process.env.NODE_OPTIONS = vorher
    }
  }
  const spurZahl = (opt) => (String(opt ?? "").match(/lesespur\.mjs/g) ?? []).length
  const heapNahe = (h, mb) => h >= mb && h < mb + 256
  const wer = (l, w) => l.werte.find((x) => x.wer === w)
  const erbend = (l, f) => l.rc === 0 && ["kind", "enkel"].every((w) => wer(l, w) && f(wer(l, w)))
  const zeigeWerte = (l) => l.werte.map((w) => `${w.wer} heap ${w.heap} p ${w.p} andere ${w.andere} opt ${w.opt}`).join(" | ") || `keine Werte, rc ${l.rc}: ${l.roh}`
  const a = lauf(`--import="${pathToFileURL(andere).href}" --max-old-space-size=1536`)
  const b = lauf(undefined, { NODE_OPTIONS: PRELOAD })
  const c = lauf(undefined)
  const SPUR_URL = pathToFileURL(eigeneSpur).href
  const pruef = (ok, l) => (ok ? true : zeigeWerte(l))
  t.gleich("MO-199 messen: die aeussere Heapgrenze kommt in Kind und Enkel an (F1)", pruef(erbend(a, (w) => heapNahe(w.heap, 1536) && spurZahl(w.opt) === 1), a), true)
  t.gleich("MO-199 messen: ein Preload aus umgebung bleibt in Kind und Enkel (F2)", pruef(erbend(b, (w) => w.p && spurZahl(w.opt) === 1), b), true)
  t.gleich("MO-199 messen: eine fremde Spur wird ersetzt, die eigene zeichnet auf (F3)", pruef(a.geladen && erbend(a, (w) => !w.andere && w.opt.includes(SPUR_URL)), a), true)
  t.gleich("MO-199 messen: ohne NODE_OPTIONS genau die eigene Spur wie bisher (F4)", pruef(erbend(c, (w) => w.opt === `--import="${SPUR_URL}"`), c), true)
  const eigen = wer(a, "enkel-eigen")
  const grenzen = (String(eigen?.opt ?? "").match(/--max[-_]old[-_]space[-_]size/g) ?? []).length
  t.gleich("MO-199 mitSpur: ein Enkel mit eigener Grenze 256 behaelt seine (F8)", pruef(!!eigen && heapNahe(eigen.heap, 256) && grenzen === 1 && spurZahl(eigen.opt) === 1, a), true)
  const leer = wer(a, "enkel-leer")
  t.gleich("MO-199 mitSpur: ein Enkel mit eigener env ohne Grenze bekommt die aeussere (F9)", pruef(!!leer && heapNahe(leer.heap, 1536) && spurZahl(leer.opt) === 1, a), true)

  // P-K: karteSchreiben gibt basis.NODE_OPTIONS bis in den gemessenen Satz
  // weiter. x liest mit MO199_PK daten/c.txt nur unter einer Grenze < 1792 MB.
  const pk = bauRepo()
  karteSchreiben(pk.r, { ...env, MO199_PK: "1", NODE_OPTIONS: "--max-old-space-size=1536" })
  const mitGrenze = JSON.parse(lies(pk.r, "tools/haken/lesemenge.json")).saetze["tools/x.test.mjs"]?.lesemenge ?? []
  karteSchreiben(pk.r, { ...env, MO199_PK: "1", NODE_OPTIONS: "" })
  const ohneGrenze = JSON.parse(lies(pk.r, "tools/haken/lesemenge.json")).saetze["tools/x.test.mjs"]?.lesemenge ?? []
  t.gleich("MO-199 karteSchreiben: die Heapgrenze aus basis kommt im gemessenen Satz an (P-K)", mitGrenze.includes("daten/c.txt"), true)
  t.gleich("MO-199 karteSchreiben: Gegenwert ohne Grenze liest x daten/c.txt nicht (P-K)", ohneGrenze.includes("daten/c.txt"), false)
  t.struktur("MO-199 spurMit setzt die Kopie der Spur mit mitEigenerSpur(e.NODE_OPTIONS, ...)", /NODE_OPTIONS:\s*mitEigenerSpur\(\s*e\.NODE_OPTIONS\s*,/.test(ausIndex("tools/haken/lesemenge.test.mjs")), true)
} catch (e) {
  t.gleich("MO-199: der Abschnitt laeuft ohne Ausnahme", String(e?.stack ?? e).slice(0, 400), "")
}

// -------------------------------------------------------------------- G10 --
t.abschnitt("G10 am Merge durch den commit-msg-Haken")
const g10da = Boolean(G10_WERKZEUG) && existsSync(G10_WERKZEUG)
// Der Haken im Wegwerf-Repo saehe ohne Vorgabe neben dem Temp-Ordner nach dem
// Hub; er bekommt den Programmierordner dieses Repositoriums mit.
const g10MergeRepo = () => {
  const r = wegwerf("g10")
  git(r, "init", "-q", "-b", "stream-beta")
  schreib(r, "tools/haken/commit-msg", ausIndex("tools/haken/commit-msg"))
  schreib(r, "liesmich.txt", "basis\n")
  git(r, "add", "--", ".")
  git(r, "commit", "-q", "--no-verify", "-m", "basis")
  git(r, "checkout", "-q", "-b", "paket")
  schreib(r, "tools/neu.test.mjs", "console.log(1)\n")
  git(r, "add", "--", "tools/neu.test.mjs")
  git(r, "commit", "-q", "--no-verify", "-m", "paket")
  git(r, "checkout", "-q", "stream-beta")
  schreib(r, "liesmich.txt", "basis 2\n")
  git(r, "commit", "-q", "--no-verify", "-am", "weiter")
  git(r, "merge", "-q", "--no-ff", "--no-commit", "paket")
  const nachricht = (text, ordnerVorgabe = PROGRAMMIERORDNER, cwd = r) => {
    schreib(cwd, "nachricht.txt", text)
    const h = spawnSync("sh", ["tools/haken/commit-msg", "nachricht.txt"],
      { cwd, env: { ...env, BENEOS_PROGRAMMING: ordnerVorgabe ?? "" }, encoding: "utf8" })
    return { rc: h.status, aus: `${h.stdout}${h.stderr}` }
  }
  return { r, nachricht }
}

// Fehlt das Werkzeug, sperrt der Haken den Merge laut (MO-101). Bis dahin liess
// er still durch, und nach dem Umzug J: nach C: fiel die Sperre so unbemerkt
// aus. Dieser Teil braucht den Hub nicht und laeuft auf jedem Rechner.
{
  const { r, nachricht } = g10MergeRepo()
  const nirgends = path.join(wegwerf("kein-ordner"), "fehlt")
  const gesperrt = nachricht("merge: paket\n\nG10: tools/neu.test.mjs BEHALTEN\n", nirgends)
  t.gleich("Werkzeug fehlt, Merge in stream-beta: gesperrt", gesperrt.rc, 1)
  t.gleich("Werkzeug fehlt: die Meldung nennt den gesuchten Pfad",
    gesperrt.aus.includes(`${nirgends}/beneos-claude-hub/plugins/beneos-guardian/tools/g10-merge-zeile.mjs`), true)
  t.gleich("Werkzeug fehlt: die Meldung nennt BENEOS_PROGRAMMING", gesperrt.aus.includes("BENEOS_PROGRAMMING"), true)
  git(r, "merge", "--abort")
  t.gleich("Gegenwert: Werkzeug fehlt, gewoehnlicher Commit: geht durch", nachricht("weiter\n", nirgends).rc, 0)
  // Ein Merge in einen Paketzweig (etwa der Rueckmerge von stream-beta) prueft
  // das Werkzeug nicht; ohne Werkzeug darf ihn der Haken also nicht sperren.
  git(r, "checkout", "-q", "-b", "neben")
  git(r, "merge", "-q", "--no-ff", "--no-commit", "paket")
  t.gleich("Gegenwert: Werkzeug fehlt, Merge in einen Paketzweig: geht durch", nachricht("merge: paket\n", nirgends).rc, 0)
  git(r, "merge", "--abort")
  // Im verknuepften Arbeitsbaum liegt MERGE_HEAD unter .git/worktrees/<name>/.
  const baum = path.join(wegwerf("g10-baum"), "wt")
  git(r, "worktree", "add", "-q", baum, "stream-beta")
  git(baum, "merge", "-q", "--no-ff", "--no-commit", "paket")
  t.gleich("Werkzeug fehlt, Merge in stream-beta im verknuepften Arbeitsbaum: gesperrt", nachricht("merge: paket\n", nirgends, baum).rc, 1)
}

if (!g10da) {
  console.log(`  NICHT GEMESSEN  ${G10_WERKZEUG ?? "der Hub (kein Programmierordner)"} fehlt auf diesem Rechner; die Sperre mit Werkzeug ist hier nicht pruefbar`)
} else {
  const { nachricht } = g10MergeRepo()
  const ohneZeile = nachricht("merge: paket\n")
  t.gleich("Merge mit neuer Testdatei ohne G10-Zeile: abgelehnt", ohneZeile.rc, 1)
  t.gleich("Merge ohne G10-Zeile: die Meldung nennt die Datei", ohneZeile.aus.includes("tools/neu.test.mjs"), true)
  t.gleich("Merge mit G10-Zeile: geht durch", nachricht("merge: paket\n\nG10: tools/neu.test.mjs BEHALTEN\n").rc, 0)
}

for (const o of ordner) rmSync(o, { recursive: true, force: true })
if (!g10da) {
  const echt = process.exit
  process.exit = (c) => echt(c === 0 ? 2 : c)
}
t.ende()
