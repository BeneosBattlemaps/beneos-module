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
 *   Neuer Satz. Ohne Eintrag laeuft er und der Haken ist rot.
 *   Sperrklinken. Ein zusaetzlicher unbestimmter Satz und ein zusaetzlicher
 *     Satz mit Sabotagelaeufer machen den Haken rot und nennen den Satz;
 *     unveraendert bleibt er gruen.
 *   Spur. Ein Probesatz liest ueber einen benannten ESM-Import, fs.promises,
 *     readdir, `new Function` aus einer gelesenen Datei und `git show :pfad`;
 *     die Spur nennt jeden Pfad. Ohne `syncBuiltinESMExports` fehlt der
 *     benannte Import (Kalt-Review MO-086: 8 statt 135 Pfade bei stream-geteilt).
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
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { pruefstand } from "../lib/foundry-attrappe.mjs"
import { programmierordner } from "../lib/programmierordner.mjs"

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
//   tools/u.test.mjs   startet `git status` im Repo: unbestimmt, alter Ausloeser daten/u.txt
//   tools/z.test.mjs   Austritt 2: unbestimmt
const X_SATZ = `import { existsSync, readFileSync } from "node:fs"
readFileSync("daten/a.txt", "utf8")
if (existsSync("lokal.txt")) readFileSync("lokal.txt", "utf8")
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
function bauRepo() {
  const r = wegwerf("repo")
  git(r, "init", "-q", "-b", "stream-beta")
  // kindlauf.mjs traegt die Zeitgrenze von --schreiben (stre-T-798).
  for (const p of ["tools/haken/pre-commit", "tools/haken/lesemenge.mjs", "tools/haken/lesespur.mjs", "tools/lib/kindlauf.mjs"]) schreib(r, p, ausIndex(p))
  schreib(r, "tools/haken/wachen/probe.sh", WAECHTER + WACHE)
  schreib(r, "tools/x.test.mjs", X_SATZ)
  schreib(r, "tools/u.test.mjs", `import { execFileSync } from "node:child_process"\nexecFileSync("git", ["status", "--porcelain"])\n`)
  schreib(r, "tools/z.test.mjs", `console.log("ohne Foundry nicht messbar")\nprocess.exit(2)\n`)
  schreib(r, "daten/a.txt", "a\n")
  schreib(r, "daten/c.txt", "c\n")
  schreib(r, "daten/u.txt", "u\n")
  schreib(r, "fremd/b.txt", "b\n")
  git(r, "add", "--", "tools", "daten", "fremd")
  git(r, "commit", "-q", "--no-verify", "-m", "basis")
  // Unverfolgt, aber von x gelesen: steht in der Lesemenge (Kalt-Review MO-086).
  schreib(r, "lokal.txt", "lokal\n")
  // Unter einer aeusseren Spur, wie im Haken: lesemenge.mjs setzt fuer jeden
  // gemessenen Satz eine eigene Spurdatei, und die aeussere darf sie nicht
  // ueberschreiben (sonst bliebe jede Lesemenge leer).
  const s = spawnSync(process.execPath, ["tools/haken/lesemenge.mjs", "--schreiben"], {
    cwd: r, encoding: "utf8",
    env: { ...env, NODE_OPTIONS: `--import="${pathToFileURL(path.join(r, "tools/haken/lesespur.mjs")).href}"`, LESESPUR_AUS: path.join(r, "..", `${path.basename(r)}-aussen.jsonl`) },
  })
  rmSync(path.join(r, "..", `${path.basename(r)}-aussen.jsonl`), { force: true })
  git(r, "add", "--", "tools/haken/lesemenge.json")
  git(r, "commit", "-q", "--no-verify", "-m", "karte")
  return { r, schreibRc: s.status, schreibAus: `${s.stdout}${s.stderr}` }
}

/** Faehrt den Kern im Repo und setzt danach Index und Platte auf HEAD zurueck. */
function haken(r) {
  const h = spawnSync("sh", ["tools/haken/pre-commit"], { cwd: r, env, encoding: "utf8", timeout: 300000 })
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

  t.abschnitt("Neuer Satz")
  schreib(r, "tools/y.test.mjs", `console.log("y")\n`)
  schreib(r, "tools/haken/wachen/probe.sh", `${WACHE}if waehle "tools/y.test.mjs"; then\n  fahre "tools/y.test.mjs" "satz-y"\nfi\n`)
  git(r, "add", "--", "tools/y.test.mjs", "tools/haken/wachen/probe.sh")
  const h6 = haken(r)
  t.gleich("neuer Satz ohne Eintrag: der Haken ist rot", h6.rc, 1)
  t.gleich("neuer Satz ohne Eintrag: er laeuft und die Meldung nennt ihn",
    h6.aus.includes("pre-commit: ok  satz-y") && h6.aus.includes("tools/y.test.mjs fehlt in tools/haken/lesemenge.json"), true)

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

// ------------------------------------------------------- Zeitgrenze --
// stre-T-798: `--schreiben` misst jeden Satz unter einer Grenze. Ohne Angabe
// gilt die Grenze des Satzes lesemenge aus tools/lib/kindlauf.mjs (600000 ms),
// `--zeitgrenze <ms>` setzt sie, ein ungueltiger Wert bricht vor dem ersten
// Satz ab. Gemessen an einem Satz, der 6 s schlaeft.
t.abschnitt("Zeitgrenze von --schreiben")
try {
  const r = wegwerf("zeit")
  git(r, "init", "-q", "-b", "stream-beta")
  for (const p of ["tools/haken/lesemenge.mjs", "tools/haken/lesespur.mjs", "tools/lib/kindlauf.mjs"]) schreib(r, p, ausIndex(p))
  schreib(r, "tools/haken/wachen/probe.sh", `if waehle "tools/langsam.test.mjs"; then\n  fahre "tools/langsam.test.mjs" "satz-langsam"\nfi\n`)
  schreib(r, "tools/langsam.test.mjs", `await new Promise((ok) => setTimeout(ok, 6000))\n`)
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

  const kurz = schreiben("--zeitgrenze", "2000")
  t.gleich("--zeitgrenze 2000: die Grenze ist 2000 ms", kurz.aus.includes("Grenze je Satz 2000 ms"), true)
  t.gleich("--zeitgrenze 2000: der 6-s-Satz ist rot mit Austritt 128", kurz.rc === 1 && kurz.aus.includes("Austritt 128"), true)
  t.gleich("--zeitgrenze 2000: keine Karte geschrieben", kurz.karte, false)

  const lang = schreiben("--zeitgrenze", "30000")
  t.gleich("--zeitgrenze 30000: die Grenze ist 30000 ms", lang.aus.includes("Grenze je Satz 30000 ms"), true)
  t.gleich("--zeitgrenze 30000: der 6-s-Satz ist gruen und die Karte steht", lang.rc === 0 && lang.karte, true)

  for (const [name, extra] of [["abc", ["abc"]], ["0", ["0"]], ["1.5", ["1.5"]], ["ohne Wert", []]]) {
    const u = schreiben("--zeitgrenze", ...extra)
    t.gleich(`--zeitgrenze ${name}: Austritt 64 mit Meldung`, u.rc === 64 && u.aus.includes("--zeitgrenze needs whole milliseconds"), true)
    t.gleich(`--zeitgrenze ${name}: kein Satz gemessen, keine Karte`, !u.aus.includes("langsam") && !u.karte, true)
  }
} catch (e) {
  t.gleich("Zeitgrenze: Wegwerf-Repo laeuft ohne Ausnahme", String(e?.stack ?? e).slice(0, 400), "")
}

// ------------------------------------------------------- Zwischenkarte --
// stre-T-852: ein Satz, der die Karte selbst liest (vorhaken.test faehrt den
// echten Haken, und der ist rot, solange ein neuer Satz in der Karte fehlt),
// konnte einen neuen Satz nie aufnehmen: --schreiben schrieb nur bei lauter
// gruenen Saetzen. Jetzt misst ein zweiter Durchgang die roten Saetze gegen
// eine Zwischenkarte; bleibt einer rot, steht die alte Karte bytegleich da.
t.abschnitt("Zwischenkarte von --schreiben")
try {
  const r = wegwerf("zwischen")
  git(r, "init", "-q", "-b", "stream-beta")
  for (const p of ["tools/haken/lesemenge.mjs", "tools/haken/lesespur.mjs", "tools/lib/kindlauf.mjs"]) schreib(r, p, ausIndex(p))
  schreib(r, "tools/haken/wachen/probe.sh", [
    `if waehle "tools/neu.test.mjs"; then\n  fahre "tools/neu.test.mjs" "satz-neu"\nfi\n`,
    `if waehle "tools/karte.test.mjs"; then\n  fahre "tools/karte.test.mjs" "satz-karte"\nfi\n`,
  ].join(""))
  schreib(r, "tools/neu.test.mjs", `import { readFileSync } from "node:fs"\nreadFileSync("daten/n.txt", "utf8")\n`)
  // Rot, solange die Karte auf der Platte keinen Eintrag fuer neu fuehrt.
  schreib(r, "tools/karte.test.mjs", `import { existsSync, readFileSync } from "node:fs"
const k = existsSync("tools/haken/lesemenge.json") ? JSON.parse(readFileSync("tools/haken/lesemenge.json", "utf8")) : {}
process.exit(k.saetze?.["tools/neu.test.mjs"] ? 0 : 1)
`)
  schreib(r, "daten/n.txt", "n\n")
  git(r, "add", "--", "tools", "daten")
  git(r, "commit", "-q", "--no-verify", "-m", "basis")
  const KARTE = path.join(r, "tools/haken/lesemenge.json")
  const schreiben = () => {
    const s = spawnSync(process.execPath, ["tools/haken/lesemenge.mjs", "--schreiben"], { cwd: r, env, encoding: "utf8", timeout: 120000 })
    return { rc: s.status, aus: `${s.stdout ?? ""}${s.stderr ?? ""}` }
  }

  const a = schreiben()
  const k = existsSync(KARTE) ? JSON.parse(readFileSync(KARTE, "utf8")).saetze : {}
  t.gleich("ein Satz, der die Karte liest, nimmt einen neuen Satz auf: Austritt 0", a.rc === 0 ? 0 : `${a.rc}: ${a.aus.slice(-300)}`, 0)
  t.gleich("die Karte fuehrt beide Saetze gemessen", Array.isArray(k["tools/neu.test.mjs"]?.lesemenge) && Array.isArray(k["tools/karte.test.mjs"]?.lesemenge), true)
  // Zeilenweise: der Satzname steht auch in der ROT-Zeile des ersten Durchgangs.
  t.gleich("der zweite Durchgang nennt den Satz, den er nachmisst", a.aus.split("\n").some((z) => z.includes("zweiter Durchgang") && z.includes("tools/karte.test.mjs")), true)
  t.gleich("nach dem Schreiben liegt keine Sicherung im git-Ordner", existsSync(path.join(r, ".git", "beneos-lesemenge-sicherung.json")), false)

  // Gegenwert: ein Satz, der auch gegen die Zwischenkarte rot bleibt. neu
  // liest jetzt eine Datei mehr, damit sich die Zwischenkarte von der alten
  // Karte unterscheidet; sonst saehe eine liegengebliebene Zwischenkarte
  // bytegleich aus.
  const vorher = existsSync(KARTE) ? readFileSync(KARTE, "utf8") : null
  schreib(r, "tools/haken/wachen/rot.sh", `if waehle "tools/immer.test.mjs"; then\n  fahre "tools/immer.test.mjs" "satz-immer"\nfi\n`)
  schreib(r, "tools/immer.test.mjs", `process.exit(1)\n`)
  schreib(r, "tools/neu.test.mjs", `import { readFileSync } from "node:fs"\nreadFileSync("daten/n.txt", "utf8")\nreadFileSync("daten/m.txt", "utf8")\n`)
  schreib(r, "daten/m.txt", "m\n")
  git(r, "add", "--", "tools/haken/wachen/rot.sh", "tools/immer.test.mjs", "tools/neu.test.mjs", "daten/m.txt")
  const b = schreiben()
  t.gleich("ein Satz, der rot bleibt: Austritt 1", b.rc, 1)
  t.gleich("ein Satz, der rot bleibt: die alte Karte steht bytegleich da", vorher !== null && existsSync(KARTE) && readFileSync(KARTE, "utf8") === vorher, true)
  t.gleich("ein Satz, der rot bleibt: beide Durchgaenge melden ihn rot", b.aus.split("ROT       tools/immer.test.mjs").length - 1, 2)
  t.gleich("ein Satz, der rot bleibt: keine Sicherung bleibt liegen", existsSync(path.join(r, ".git", "beneos-lesemenge-sicherung.json")), false)

  // Ein harter Abbruch im zweiten Durchgang hinterlaesst Zwischenkarte und
  // Sicherung; der naechste Lauf stellt zuerst die alte Karte her.
  const SICHERUNG = path.join(r, ".git", "beneos-lesemenge-sicherung.json")
  writeFileSync(SICHERUNG, JSON.stringify({ alt: vorher }))
  writeFileSync(KARTE, "{ halb geschrieben\n")
  const c = schreiben()
  t.gleich("nach einem harten Abbruch: die alte Karte steht wieder da", existsSync(KARTE) && readFileSync(KARTE, "utf8") === vorher, true)
  t.gleich("nach einem harten Abbruch: die Meldung nennt den abgebrochenen Lauf", c.aus.includes("eine Zwischenkarte aus einem abgebrochenen Lauf lag in"), true)

  // Ohne alte Karte, und ein Satz bleibt rot: danach liegt keine Karte da.
  rmSync(KARTE, { force: true })
  const d = schreiben()
  t.gleich("ohne alte Karte und ein Satz bleibt rot: Austritt 1", d.rc, 1)
  t.gleich("ohne alte Karte und ein Satz bleibt rot: keine Karte liegt da", existsSync(KARTE), false)
} catch (e) {
  t.gleich("Zwischenkarte: Wegwerf-Repo laeuft ohne Ausnahme", String(e?.stack ?? e).slice(0, 400), "")
}

// ------------------------------------------------------------------- Spur --
t.abschnitt("Spur: unabhaengige Gegenprobe")
{
  const o = wegwerf("spur")
  git(o, "init", "-q")
  for (const [p, text] of [["a.txt", "a"], ["b.txt", "b"], ["d/eins.txt", "1"], ["e.txt", "e"], ["g.txt", "g"],
    ["h.txt", "h"], ["i.txt", "i"], ["j.txt", "j"],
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
    const p = spawnSync(process.execPath, ["probe.mjs"], {
      cwd: o, encoding: "utf8",
      env: { ...env, ...extra, NODE_OPTIONS: `--import="${pathToFileURL(datei).href}"`, LESESPUR_AUS: aus },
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
