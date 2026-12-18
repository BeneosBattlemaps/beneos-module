/**
 * DIE SPUR EINES PRUEFSATZES: welche Dateien er laedt und liest (MO-086, G11).
 *
 * Wird per `--import` vor einen Satz geladen, etwa ueber
 * `NODE_OPTIONS=--import="file:///.../lesespur.mjs"`. Ohne die Variable
 * `LESESPUR_AUS` tut sie nichts.
 *
 * WARUM. Seit G11 (beneos-guardian, 29.11.2026) faehrt der Commit-Haken einen
 * Satz nur, wenn der Commit seine Lesemenge beruehrt. Die Ausloeser standen
 * bis dahin von Hand im Haken, und die Kommentare in `wachen/stre.sh` und
 * `wachen/modul.sh` nennen viermal einen Ausloeser, der schmaler war als das,
 * was sein Satz liest. Eine gemessene Lesemenge kann das nicht.
 *
 * WAS SIE AUFZEICHNET, eine JSON-Zeile je neuem Eintrag in `LESESPUR_AUS`:
 *   - `lade`: jede Moduldatei, die geladen wird, ESM und CommonJS, ueber
 *     `module.registerHooks`.
 *   - `lies`: jeder Pfad an `readFile`, `exists`, `stat`, `lstat`, `access`,
 *     `open`, `realpath` (auch `.native`) und `readlink`, je synchron, mit
 *     Rueckruf und unter `fs.promises`, dazu `createReadStream` und die
 *     Quelle einer kopierten Datei (`cp`, `copyFile`, je synchron, mit
 *     Rueckruf und unter `fs.promises`).
 *   - `verzeichnis`: jeder Pfad an `readdir` und `opendir` in allen drei
 *     Formen. Er wird zur Auflistung `x/`, die im Haken nur bei A, D, R, C
 *     und T ausloest (MO-087).
 *   - `kopie`: die Quelle eines kopierten Ordners. Eine Kopie liest den
 *     Inhalt; sie wird zu `x/**` und loest bei jedem Status aus (MO-087).
 *   - `kind`: jeder Kindprozess mit Befehl, Argumenten, Arbeitsverzeichnis
 *     und ob er `node` ist. Ein `worker_threads.Worker` zaehlt als Kind, das
 *     kein `node` ist: die Haken der Spur gelten nur im eigenen Thread, also
 *     macht er den Satz unbestimmt. Was er fuer die Lesemenge bedeutet (`git show`,
 *     ein Fremdprozess im Repo, ein Sabotagelaeufer), entscheidet
 *     `lesemenge.mjs`, denn nur dort ist die Wurzel bekannt.
 *
 * WARUM `syncBuiltinESMExports`. Ein Satz, der `import { readFileSync } from
 * "node:fs"` schreibt, haelt die Funktion aus der Zeit vor dem Umschreiben.
 * Ohne den Abgleich sah ein Prototyp am echten Satz stream-geteilt 8 statt 135
 * Pfade (Kalt-Review zu MO-086). `lesemenge.test.mjs` haelt das fest.
 *
 * KINDPROZESSE bekommen die Spur ueber die Umgebung mit, auch wenn der Satz
 * eine eigene Umgebung uebergibt: `NODE_OPTIONS` und `LESESPUR_AUS` werden
 * dort ergaenzt. Ein `node`-Kind zeichnet also selbst auf.
 *
 * Sie aendert nichts am Verhalten des Satzes. Jede gewickelte Funktion ruft
 * die echte mit denselben Argumenten und gibt deren Ergebnis zurueck.
 */

import fs from "node:fs"
import module from "node:module"
import path from "node:path"
import { fileURLToPath } from "node:url"
import childProcess from "node:child_process"
import workerThreads from "node:worker_threads"

const AUS = process.env.LESESPUR_AUS

// Nimmt den fuehrenden Leerraum mit; sonst bliebe nichts zusammenzuziehen,
// und Leerraum innerhalb eines Werts in Anfuehrungszeichen bleibt unberuehrt.
const HEAP_GRENZE = /(^|\s+)--max[-_]old[-_]space[-_]size(?:=|\s+)\S+/g
/**
 * Was ein Kind ohne Spur an sein NODE_OPTIONS angehaengt bekommt (MO-199).
 * `spurOption` ist das NODE_OPTIONS des gemessenen Satzes, samt Heapgrenze,
 * Deckel und Preload von aussen. Setzt das Kind selbst eine Heapgrenze,
 * gewinnt seine: sie ist die genauere Absicht, oft ein Test, der eine kleine
 * Grenze erzwingt. Die aeussere entfaellt dann. Ohne eigene Grenze ist der
 * Anhang byte-gleich `spurOption`, und die aeussere gilt (E1 aus MO-196).
 * Erkannt werden Bindestrich und Unterstrich, `=` und Leerzeichen; der Test
 * auf die eigene Grenze ist nicht global, damit kein lastIndex stehen bleibt.
 */
export function spurAnhang(kindOptionen, spurOption) {
  const eigeneGrenze = /(^|\s)--max[-_]old[-_]space[-_]size(?:=|\s)/.test(String(kindOptionen ?? ""))
  return eigeneGrenze ? String(spurOption ?? "").replace(HEAP_GRENZE, "").trim() : String(spurOption ?? "")
}

if (AUS) {
  const anhaengen = fs.appendFileSync.bind(fs)
  const gesehen = new Set()
  const schreib = (art, wert) => {
    const zeile = JSON.stringify({ art, ...wert })
    if (gesehen.has(zeile)) return
    gesehen.add(zeile)
    try { anhaengen(AUS, `${zeile}\n`) } catch { /* Spur nicht schreibbar: die Nachmessung meldet die fehlende Datei */ }
  }

  /** Absoluter Pfad aus Pfad, URL oder Buffer; null fuer Dateideskriptoren und Unlesbares. */
  const pfadVon = (p) => {
    try {
      if (typeof p === "number" || p == null) return null
      if (p instanceof URL) return p.protocol === "file:" ? fileURLToPath(p) : null
      if (Buffer.isBuffer(p)) p = p.toString()
      if (typeof p !== "string") return null
      if (p.startsWith("file:")) return fileURLToPath(p)
      return path.resolve(process.cwd(), p)
    } catch { return null }
  }
  const merke = (art) => (p) => { const a = pfadVon(p); if (a) schreib(art, { pfad: a }) }
  const lies = merke("lies")
  const verzeichnis = merke("verzeichnis")

  const wickel = (ziel, name, vor) => {
    const echt = ziel[name]
    if (typeof echt !== "function") return
    const huelle = function (...args) { vor(args); return echt.apply(this, args) }
    // Eigenschaften der echten Funktion bleiben (realpathSync.native, promisify.custom).
    for (const k of Reflect.ownKeys(echt)) {
      if (k in huelle && k !== "native") continue
      try { Object.defineProperty(huelle, k, Object.getOwnPropertyDescriptor(echt, k)) } catch { /* nicht uebertragbar */ }
    }
    ziel[name] = huelle
  }

  // Kalt-Review MO-086: exists, stat, lstat, access und open mit Rueckruf,
  // realpath und readlink fehlten; ein Satz, der nur so liest, hatte eine zu
  // schmale Lesemenge, ohne dass es auffiel.
  const LESEN = ["readFile", "exists", "stat", "lstat", "access", "open", "realpath", "readlink"]
  for (const n of LESEN) {
    wickel(fs, n, (a) => lies(a[0]))
    wickel(fs, `${n}Sync`, (a) => lies(a[0]))
  }
  for (const n of ["realpath", "realpathSync"]) wickel(fs[n], "native", (a) => lies(a[0]))
  wickel(fs, "createReadStream", (a) => lies(a[0]))
  for (const n of ["readdirSync", "readdir", "opendirSync", "opendir"]) wickel(fs, n, (a) => verzeichnis(a[0]))
  // Eine Kopie liest den Inhalt: ein kopierter Ordner ist `kopie`, keine
  // Auflistung (MO-087). Eine Auflistung loest im Haken bei M nicht aus, ein
  // geaenderter Inhalt der Quelle muss den Satz aber starten.
  const quelle = (a) => {
    const p = pfadVon(a[0])
    if (!p) return
    let ordner = false
    try { ordner = fs.lstatSync.call(fs, p).isDirectory() } catch { /* fehlt: als Datei gemerkt */ }
    schreib(ordner ? "kopie" : "lies", { pfad: p })
  }
  for (const n of ["cpSync", "cp", "copyFileSync", "copyFile"]) wickel(fs, n, quelle)
  for (const n of ["readFile", "stat", "lstat", "access", "open", "realpath", "readlink"]) wickel(fs.promises, n, (a) => lies(a[0]))
  for (const n of ["readdir", "opendir"]) wickel(fs.promises, n, (a) => verzeichnis(a[0]))
  wickel(fs.promises, "cp", quelle)
  wickel(fs.promises, "copyFile", quelle)

  module.registerHooks({
    load(url, kontext, weiter) {
      if (url.startsWith("file:")) {
        try { schreib("lade", { pfad: fileURLToPath(url) }) } catch { /* keine Datei */ }
      }
      return weiter(url, kontext)
    },
  })

  // ---------------------------------------------------------- Kindprozesse
  const SPUR_OPTION = process.env.NODE_OPTIONS ?? ""
  const mitSpur = (env) => {
    const e = { ...(env ?? process.env) }
    if (!String(e.NODE_OPTIONS ?? "").includes("lesespur.mjs")) e.NODE_OPTIONS = `${e.NODE_OPTIONS ?? ""} ${spurAnhang(e.NODE_OPTIONS, SPUR_OPTION)}`.trim()
    // Setzt der Satz selbst eine Spurdatei, misst er selbst (lesemenge.mjs,
    // lesemenge.test). Die eigene Datei gilt dann; sonst schriebe sein Kind in
    // die Spur des Hakens, und seine eigene Messung bliebe leer.
    if (!e.LESESPUR_AUS) e.LESESPUR_AUS = AUS
    return e
  }
  const istNode = (befehl) => befehl === process.execPath || /(^|[\\/])node(\.exe)?$/i.test(String(befehl))

  /**
   * Merkt einen Kindprozess; die Bedeutung bestimmt lesemenge.mjs. `gitDir`
   * steht da, wenn das Kind `GIT_DIR` in seiner Umgebung hat: dann liest es
   * ein Repo, gleich wo sein Arbeitsverzeichnis liegt (vorhaken.test faehrt
   * so `git read-tree HEAD` aus einer Wegwerfkopie gegen das echte Repo).
   * `gitWorkTree` steht da, wenn das Kind `GIT_WORK_TREE` hat: zeigt GIT_DIR
   * auf ein fremdes Repo, der Arbeitsbaum aber in die Wurzel, liest es doch
   * unsere Dateien (MO-131). `gitIndexFile`, `gitObjectDir` und
   * `gitCommonDir` stehen da, wenn das Kind GIT_INDEX_FILE,
   * GIT_OBJECT_DIRECTORY oder GIT_COMMON_DIR hat: unter dem Haken erbt ein
   * Kind mit fremdem GIT_DIR unseren Index und listet damit unsere Pfade
   * (Kalt-Review MO-131).
   */
  const kind = (befehl, args, optionen) => {
    const umgebung = optionen?.env ?? process.env
    const gitDir = umgebung.GIT_DIR
    const gitWorkTree = umgebung.GIT_WORK_TREE
    const gitIndexFile = umgebung.GIT_INDEX_FILE
    const gitObjectDir = umgebung.GIT_OBJECT_DIRECTORY
    const gitCommonDir = umgebung.GIT_COMMON_DIR
    schreib("kind", {
      cwd: pfadVon(optionen?.cwd ?? process.cwd()),
      befehl: String(befehl),
      args: args.map(String),
      node: istNode(befehl),
      ...(gitDir ? { gitDir: String(gitDir) } : {}),
      ...(gitWorkTree ? { gitWorkTree: String(gitWorkTree) } : {}),
      ...(gitIndexFile ? { gitIndexFile: String(gitIndexFile) } : {}),
      ...(gitObjectDir ? { gitObjectDir: String(gitObjectDir) } : {}),
      ...(gitCommonDir ? { gitCommonDir: String(gitCommonDir) } : {}),
    })
  }

  /** Trennt Argumente und Optionen in der Form von spawn/execFile. */
  const teile = (rest) => {
    let args = []
    let optionen
    for (const r of rest) {
      if (Array.isArray(r)) args = r
      else if (r && typeof r === "object") optionen = r
    }
    return { args, optionen }
  }
  const ersetzeOptionen = (rest, optionen) => {
    const neu = { ...(optionen ?? {}), env: mitSpur(optionen?.env) }
    const i = rest.findIndex((r) => r && typeof r === "object" && !Array.isArray(r))
    if (i >= 0) { const k = [...rest]; k[i] = neu; return k }
    const j = rest.findIndex((r) => typeof r === "function")
    if (j >= 0) return [...rest.slice(0, j), neu, ...rest.slice(j)]
    return [...rest, neu]
  }

  for (const n of ["spawn", "spawnSync", "execFile", "execFileSync"]) {
    const echt = childProcess[n]
    childProcess[n] = function (befehl, ...rest) {
      const { args, optionen } = teile(rest)
      kind(befehl, args, optionen)
      if (!Array.isArray(rest[0])) rest = [[], ...rest]
      return echt.call(this, befehl, ...ersetzeOptionen(rest, optionen))
    }
  }
  for (const n of ["exec", "execSync"]) {
    const echt = childProcess[n]
    childProcess[n] = function (befehl, ...rest) {
      const { optionen } = teile(rest)
      const woerter = String(befehl).trim().split(/\s+/)
      kind(woerter[0], woerter.slice(1), optionen)
      return echt.call(this, befehl, ...ersetzeOptionen(rest, optionen))
    }
  }
  {
    const echt = childProcess.fork
    childProcess.fork = function (datei, ...rest) {
      const { args, optionen } = teile(rest)
      kind(process.execPath, [String(datei), ...args], optionen)
      if (!Array.isArray(rest[0])) rest = [[], ...rest]
      return echt.call(this, datei, ...ersetzeOptionen(rest, optionen))
    }
  }

  {
    const Echt = workerThreads.Worker
    workerThreads.Worker = class extends Echt {
      constructor(datei, ...rest) {
        kind("worker_threads.Worker", [String(datei)], undefined)
        super(datei, ...rest)
      }
    }
  }

  module.syncBuiltinESMExports()
}
