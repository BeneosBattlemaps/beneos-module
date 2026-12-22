/**
 * DIE LESEMENGE JEDES PRUEFSATZES, gemessen statt von Hand gepflegt (MO-086, G11).
 *
 * G11 (beneos-guardian, 29.11.2026): Ein Satz laeuft im Commit-Haken nur, wenn
 * der Commit seine Lesemenge beruehrt. Alles andere laeuft in der Regression
 * (`tools/regression.mjs`, am Ende eines Ziels und nachts). Bis MO-086 fuhr
 * jede Datei unter `scripts/` die ganze Sammlung `scripts/**\/*.test.mjs`;
 * gemessen am 29.11.2026 lag der Haken an einer einzigen Produktdatei im
 * Median bei 89,8 s, das Budget ist 60 s.
 *
 * AUFRUFE
 *   --liste       jeder Satz, den der Haken fahren kann, mit Art (hart/weich)
 *   --schreiben   misst jeden Satz unter der Spur und schreibt lesemenge.json
 *   --schreiben --nur <satz>...  misst nur die genannten Saetze und ersetzt
 *                 nur deren Eintraege; auch fuer einen neuen Satz ohne
 *                 Eintrag (MO-128). Der Haken nennt es bei Wachstum.
 *                 Ein neuer Satz muss dafuer vorgemerkt sein.
 *   --pruefen     misst neu, rot wenn ein Satz mehr liest als eingetragen
 *                 Beide nehmen `--zeitgrenze <ms>` (stre-T-798); ohne gilt die
 *                 Grenze des Satzes lesemenge aus tools/lib/kindlauf.mjs, fuer
 *                 die Saetze in `GRENZE_MESSEN` deren eigene (stre-T-1126).
 *   --auswahl     fuer den Haken: welche Saetze dieser Commit startet
 *   --nachmessen <datei>  fuer den Haken: Spuren der gefahrenen Saetze gegen
 *                 die Eintraege; rot, wenn eine Lesemenge gewachsen ist
 *
 * DIE INVARIANTE, auf der die Auswahl ruht: Eine Lesemenge kann nur wachsen,
 * wenn sich eine Datei ihrer bisherigen Lesemenge aendert (der Satz selbst
 * gehoert dazu). Dann laeuft der Satz im Haken, laeuft unter der Spur, und
 * die Nachmessung sieht das Wachstum. Vier Wege fuehren daran vorbei, und
 * die Regression faengt sie mit --pruefen: ein Merge-Commit (kein
 * pre-commit), `--no-verify`, Lesestellen ausserhalb des Repos, und die
 * Tabelle AUSLOESER (MO-166): ein `nachts`-Satz laeuft im Commit nie, ein
 * `pfade`-Satz nicht bei einer Datei seiner Lesemenge ausserhalb seiner pfade.
 *
 * DREI FORMEN (MO-087): eine Datei `a/b.mjs` beruehrt bei jedem Status, auch
 * mit Pfaden darunter. Eine Auflistung `a/` (readdir, Namen aus `git
 * ls-files`) beruehrt nur bei A, D, R, C und T, denn der Inhalt einer Datei
 * aendert keine Auflistung; bis MO-087 lief wachen.test (Eintrag `scripts/`)
 * so bei jeder geaenderten Datei unter scripts/, rund 50 s je Commit. Ein
 * Inhalt `a/**` (Ordnerkopie, Blob-Hashes) beruehrt bei jedem Status. Die
 * Invariante haelt, weil die Nachmessung eine neue Dateilesung unter einer
 * Auflistung als Wachstum zaehlt (`decktLesen`).
 *
 * UNBESTIMMT ist ein Satz, dessen Lesemenge die Spur nicht vollstaendig
 * sehen kann: ein Fremdprozess im Repo (etwa `git diff`, `npx`, `sh`), oder
 * Austritt 2 beim Messen (nicht messbar, etwa ohne Foundry oder ohne
 * Nachbarklon; ein Vertragssatz las ohne Nachbarklon 2 statt 12 Pfade). Ein
 * unbestimmter Satz behaelt seinen alten Ausloeser im Haken (ausser die Tabelle
 * AUSLOESER gibt ihm nachts oder pfade, MO-166); das ist die
 * Ausnahme mit Grund, die G11 erlaubt. Ihre Zahl darf nur sinken.
 *
 * GEMESSEN WIRD IN EINER VOLLEN KOPIE DES INDEX (MO-136), genau dort, wo der
 * Haken jeden Satz faehrt. Bis dahin mass --schreiben im Arbeitsbaum: ein Satz,
 * der cfg.local.json bevorzugt, wenn sie da ist, bekam bei unverfolgter
 * cfg.local.json eine Lesemenge ohne cfg.json, und eine vorgemerkte kaputte
 * cfg.json waehlte ihn nie. In der Kopie fehlt jede unverfolgte Datei, und
 * eine nur auf der Platte geaenderte steht in ihrer vorgemerkten Fassung. Die
 * Wache "Platte weicht vom Index ab" aus MO-087 entfaellt damit: Kopie gleich
 * Index. Die Umgebung eines Satzes ist die des Hakens (`satzUmgebung`).
 *
 * Dieses Werkzeug importiert statisch nichts aus dem Repo: der Haken faehrt
 * es aus einer Indexkopie unter $TMP. Nur --schreiben und --pruefen laden
 * tools/lib/kindlauf.mjs fuer die Zeitgrenze und
 * tools/lib/programmierordner.mjs fuer die Umgebung; beide faehrt der Haken nicht.
 */

import { spawnSync, execFileSync } from "node:child_process"
import { existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

export const DATEI = "tools/haken/lesemenge.json"
const HIER = path.dirname(fileURLToPath(import.meta.url))

// ---------------------------------------------------------------- git

/** Umgebung ohne die Git-Variablen eines aeusseren Hakens, fuer gemessene Saetze. */
const ohneGit = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/.test(k)))

function git(wurzel, ...args) {
  return execFileSync("git", ["-C", wurzel, ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
}
function gitOder(wurzel, rueckfall, ...args) {
  try { return git(wurzel, ...args) } catch { return rueckfall }
}

/** Liest einen Pfad aus dem Index (`:`), aus HEAD oder von der Platte. */
function leser(wurzel, quelle) {
  if (quelle === "platte") return (p) => (existsSync(path.join(wurzel, p)) ? readFileSync(path.join(wurzel, p), "utf8") : null)
  const rev = quelle === "index" ? "" : `${quelle}`
  return (p) => gitOder(wurzel, null, "show", `${rev}:${p}`)
}
const istRepo = (wurzel) => gitOder(wurzel, null, "rev-parse", "--show-toplevel") != null

/** Alle Dateien unter einem Ordner der Platte, fuer eine Kopie ohne `.git`. */
function platteListe(wurzel, ordner) {
  const basis = ordner.replace(/^:\(glob\)/, "").replace(/\*.*$/, "").replace(/\/$/, "")
  const voll = path.join(wurzel, basis)
  if (!existsSync(voll)) return []
  return readdirSync(voll, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => norm(path.relative(wurzel, path.join(d.parentPath ?? d.path, d.name))))
}

const liste = (wurzel, quelle, ...pfadangabe) => {
  if (quelle === "platte" && !istRepo(wurzel)) return pfadangabe.flatMap((p) => platteListe(wurzel, p))
  const args = quelle === "head" ? ["ls-tree", "-r", "--name-only", "HEAD", "--"] : ["ls-files", "--"]
  return gitOder(wurzel, "", ...args, ...pfadangabe).split("\n").filter(Boolean)
}

// ---------------------------------------------------------------- Saetze

const AUFRUF = /^\s*(fahre_weich|fahre|node|spur_node|waehle)\s+"([^"$]+)"/gm
const SAMMLUNG_MARKE = "git ls-files -- 'scripts/*.test.mjs'"

/**
 * Jeder Satz, den der Haken fahren kann, aus den Wachendateien gelesen und
 * nicht aufgezaehlt (dieselbe Lehre wie die Sammlung in wachen/stre.sh): die
 * per Namen gefahrenen und die Sammlung unter `scripts/`. Art `weich` heisst
 * drei Austritte (2 = nicht gemessen, kein Befund), `hart` heisst nur 0 ist gruen.
 */
export function saetze(wurzel, quelle = "index") {
  const lies = leser(wurzel, quelle)
  const wachen = (quelle === "head" ? liste(wurzel, "head", "tools/haken/wachen/") : liste(wurzel, quelle, ":(glob)tools/haken/wachen/*.sh"))
    .filter((p) => /^tools\/haken\/wachen\/[^/]+\.sh$/.test(p)).sort()
  const art = new Map()
  let sammlung = false
  for (const w of wachen) {
    const text = lies(w) ?? ""
    for (const m of text.matchAll(AUFRUF)) {
      const name = m[2]
      if (m[1] === "waehle") { if (!art.has(name)) art.set(name, "hart"); continue }
      art.set(name, m[1] === "fahre" ? "hart" : "weich")
    }
    if (text.includes(SAMMLUNG_MARKE)) sammlung = true
  }
  if (sammlung) {
    for (const p of liste(wurzel, quelle, "scripts/")) {
      if (!/^scripts\/.+\.test\.mjs$/.test(p) || art.has(p)) continue
      art.set(p, /^scripts\/stream\/stream-vertrag-.+\.test\.mjs$/.test(p) ? "weich" : "hart")
    }
  }
  return [...art.entries()].map(([satz, a]) => ({ satz, art: a })).sort((x, y) => x.satz.localeCompare(y.satz))
}

// ---------------------------------------------------------------- Spur auswerten

const norm = (p) => p.replace(/\\/g, "/")
const innen = (wurzel, abs) => {
  const r = norm(path.relative(wurzel, abs))
  if (r.startsWith("..") || path.isAbsolute(r) || /^[a-z]:/i.test(r)) return null
  return r === "" ? "." : r
}
/** Ein git-Ort in vergleichbarer Form: absolut, Schraegstriche, unter Windows klein. */
const ortForm = (p) => {
  const n = norm(path.resolve(p)).replace(/\/+$/, "")
  return process.platform === "win32" ? n.toLowerCase() : n
}
/**
 * Die git-Orte des Repos an der Wurzel (MO-131): sein git-dir und sein
 * common-dir, absolut. Ein Kind mit GIT_DIR liest nur dann UNSER Repo, wenn
 * GIT_DIR auf einen davon zeigt. Im verlinkten Baum sind es zwei Orte, das
 * common-dir zaehlt streng mit: es ist dasselbe Repository, und eine zu grosse
 * Lesemenge laesst hoechstens einen Satz zu viel laufen. null ohne Repo.
 * Gefragt wird ohne GIT_DIR und GIT_WORK_TREE: unter dem Haken im verlinkten
 * Baum stehen sie in der Umgebung, und git nannte sonst fuer jede Wurzel
 * das Repo des Hakens. Dazu kommt `<toplevel>/.git`: im verlinkten Baum ist
 * das eine gitfile-Datei, die git als GIT_DIR ebenso aufloest (Kalt-Review
 * MO-131).
 */
export function gitOrte(wurzel) {
  let roh = ""
  const frag = (args) => execFileSync("git", ["-C", wurzel, "rev-parse", ...args],
    { encoding: "utf8", env: ohneGit(), stdio: ["ignore", "pipe", "ignore"] })
  try {
    roh = frag(["--path-format=absolute", "--absolute-git-dir", "--git-common-dir"])
  } catch { return null }
  const orte = roh.split("\n").map((z) => z.trim()).filter(Boolean)
  try { const oben = frag(["--show-toplevel"]).trim(); if (oben) orte.push(path.join(oben, ".git")) } catch { /* ohne Arbeitsbaum kein gitfile */ }
  return orte.length ? orte : null
}
const HEX = /^[0-9a-f]{7,40}$/i
const LESENDE_GIT = new Set(["rev-parse", "--version", "version", "config", "var"])
/**
 * Schalter, unter denen `git ls-files` bzw. `git ls-tree` nur Namen ausgibt
 * (MO-087). Jeder andere zeigt Inhalt (`-s` Blob-Hashes, `--others` haengt an
 * der .gitignore, `ls-tree` ohne `--name-only` nennt Blob-Hashes).
 */
const NAMEN_LS_FILES = new Set(["-z", "--cached", "-c", "--full-name", "--error-unmatch"])
const NAMEN_LS_TREE = new Set(["-r", "-d", "-t", "-z", "--name-only", "--name-status"])

/** Liest die Spurdatei eines Laufs. */
export function spurLesen(datei) {
  if (!existsSync(datei)) return []
  return readFileSync(datei, "utf8").split("\n").filter(Boolean).map((z) => { try { return JSON.parse(z) } catch { return null } }).filter(Boolean)
}

/**
 * Macht aus den Spureintraegen eines Satzes seine Lesemenge relativ zur Wurzel.
 * Gezaehlt wird jeder Pfad im Repo ausser `.git`, verfolgt, unverfolgt oder
 * fehlend. Bis zum Kalt-Review von MO-086 fiel eine vorhandene unverfolgte
 * Datei heraus; wurde sie spaeter vorgemerkt, lief der Satz nicht, und fehlte
 * sie beim naechsten Lauf (frischer Nachtbaum), galt sie als neu gelesen.
 *
 * Drei Formen (MO-087): eine Datei `a/b.mjs`, eine Auflistung `a/` (readdir,
 * Namen aus `git ls-files`/`ls-tree`, `git show <rev>:<ordner>/`) und ein
 * Inhalt `a/**` (Ordnerkopie, `ls-files`/`ls-tree` mit Inhaltsschaltern,
 * `rev-parse`/`cat-file` mit Ordnerpfad, `cat-file --batch`). Eine
 * Namensabfrage ist immer eine Auflistung, auch fuer eine verfolgte Datei.
 *
 * `verfolgt` (die Pfade des Index) erkennt einen Ordner, der ohne `/`
 * gelesen wird. `existsSync` oder `statSync` auf einen verfolgten Ordner ist
 * eine Auflistung: Dasein und Eintraege des Ordners aendern sich mit A, D und
 * R darunter, nicht mit M. `rev-parse`/`cat-file` auf ihn ist Inhalt, `show`
 * Auflistung. Ohne diese Erkennung stand `existsSync(tools/haken/wachen)` als
 * Dateiform in der Spur, und die Nachmessung im Haken meldete Wachstum
 * gegen die Auflistung `tools/haken/wachen/` (MO-087).
 *
 * `orte` sind die git-Orte unseres Repos (gitOrte). Ein git-Kind mit GIT_DIR
 * zaehlt nur, wenn GIT_DIR auf einen davon zeigt oder sein Arbeitsbaum in der
 * Wurzel liegt; ohne Orte zaehlt jedes GIT_DIR (MO-131). Bis dahin stand der
 * Pfad tools/haken/wachen/x.sh aus einem Wegwerf-Repo von wachen.test in der
 * Karte.
 */
export function auswerten(eintraege, wurzel, verfolgt, orte = null) {
  const eigeneOrte = orte ? new Set(orte.map(ortForm)) : null
  const menge = new Set()
  const gruende = new Set()
  let sabotage = false
  let ordnerMenge = null
  const istOrdner = (rel) => {
    if (!verfolgt) return false
    if (!ordnerMenge) {
      ordnerMenge = new Set()
      for (const v of verfolgt) for (let i = v.indexOf("/"); i > 0; i = v.indexOf("/", i + 1)) ordnerMenge.add(v.slice(0, i))
    }
    return ordnerMenge.has(rel)
  }
  const datei = (rel) => {
    if (rel === "." || rel === ".git" || rel.startsWith(".git/")) return
    menge.add(rel)
  }
  for (const e of eintraege) {
    if (e.art === "lies" || e.art === "lade") {
      const rel = innen(wurzel, e.pfad)
      if (rel && istOrdner(rel)) menge.add(`${rel}/`)
      else if (rel) datei(rel)
    } else if (e.art === "verzeichnis") {
      const rel = innen(wurzel, e.pfad)
      if (!rel || rel === ".git" || rel.startsWith(".git/")) continue
      menge.add(rel === "." ? "" : `${rel}/`)
    } else if (e.art === "kopie") {
      const rel = innen(wurzel, e.pfad)
      if (!rel || rel === ".git" || rel.startsWith(".git/")) continue
      menge.add(rel === "." ? "**" : `${rel}/**`)
    } else if (e.art === "kind") {
      const alle = [e.befehl, ...e.args]
      if (alle.some((a) => /sabotagen\.mjs$/.test(a) || a === "--sabotage")) sabotage = true
      if (e.node) continue
      const name = path.basename(e.befehl).toLowerCase().replace(/\.exe$/, "")
      let cwd = e.cwd
      const args = [...e.args]
      // GIT_DIR in der Umgebung des Kindes: es liest das Repo, auf das GIT_DIR
      // zeigt, gleich wo es laeuft. Ohne diese Zeile sah die Spur `git
      // read-tree HEAD` aus der Wegwerfkopie von vorhaken.test nicht.
      let gitDir = e.gitDir ?? null
      let arbeitsbaum = e.gitWorkTree ?? null
      if (name === "git") {
        // Vorangestellte Schalter: -C <ordner>, --git-dir, --work-tree, -c key=wert.
        while (args.length && args[0].startsWith("-")) {
          const a = args.shift()
          if (a === "-C") cwd = path.resolve(cwd ?? wurzel, args.shift() ?? ".")
          else if (a === "--git-dir") gitDir = args.shift() ?? ""
          else if (a === "--work-tree") arbeitsbaum = args.shift() ?? ""
          else if (a === "-c") args.shift()
          else if (/^--git-dir=/.test(a)) gitDir = a.slice("--git-dir=".length)
          else if (/^--work-tree=/.test(a)) arbeitsbaum = a.slice("--work-tree=".length)
        }
      }
      // Wohin GIT_DIR zeigt (MO-131): git loest es nach allen -C gegen das cwd
      // auf. Nur unser git-dir und common-dir sind unser Repo; ein fremdes
      // GIT_DIR (das Wegwerf-Repo eines Satzes) liest dessen Pfade, nicht
      // unsere. Streng bleibt es, wenn der Arbeitsbaum in der Wurzel liegt;
      // ohne GIT_WORK_TREE nimmt git das cwd als Arbeitsbaum. Ohne Orte
      // (kein Repo) zaehlt jedes GIT_DIR wie bisher als im Repo.
      // GIT_INDEX_FILE, GIT_OBJECT_DIRECTORY und GIT_COMMON_DIR, die in
      // unsere Orte oder in die Wurzel zeigen, lesen ebenfalls unser Repo:
      // unter dem Haken erbt ein Kind mit fremdem GIT_DIR unseren Index.
      const ort = cwd ?? wurzel
      let imRepo
      if (gitDir != null && eigeneOrte) {
        const baum = arbeitsbaum != null ? path.resolve(ort, arbeitsbaum) : ort
        const unser = (p) => {
          const f = ortForm(path.resolve(ort, p))
          return [...eigeneOrte].some((o) => f === o || f.startsWith(`${o}/`)) || innen(wurzel, path.resolve(ort, p)) != null
        }
        const weitere = [e.gitIndexFile, e.gitObjectDir, e.gitCommonDir].filter((p) => p != null)
        imRepo = eigeneOrte.has(ortForm(path.resolve(ort, gitDir))) || innen(wurzel, baum) != null || weitere.some(unser)
      } else {
        imRepo = gitDir != null || (cwd != null && innen(wurzel, cwd) != null)
      }
      if (!imRepo) continue
      if (name !== "git") { gruende.add(`Fremdprozess im Repo: ${path.basename(e.befehl)}`); continue }
      const sub = args[0]
      // <rev>:<pfad> liest einen Inhalt, auch bei rev-parse (Kalt-Review MO-086).
      const mitPfad = args.slice(1).filter((a) => !a.startsWith("-") && a.includes(":"))
      if (LESENDE_GIT.has(sub) && !(sub === "rev-parse" && mitPfad.length)) continue
      if (sub === "show" || sub === "cat-file" || sub === "rev-parse") {
        for (const a of mitPfad) {
          const m = /^([^:]*):(.+)$/.exec(a)
          if (!m) continue
          if (HEX.test(m[1])) continue // fester Stand: aendert sich mit keinem Commit
          const pfad = m[1] === "" ? m[2].replace(/^[0-3]:/, "") : m[2] // :0:<pfad> ist eine Indexstufe
          const rel = pfad.startsWith("./") ? innen(wurzel, path.resolve(cwd ?? wurzel, pfad)) : norm(pfad)
          // Ein Ordner unter rev-parse oder cat-file ist ein Baum-Hash bzw. eine
          // Liste mit Blob-Hashes: Inhalt, der sich bei M aendert (MO-087).
          // `show <rev>:<ordner>/` nennt nur Namen und bleibt Auflistung.
          const ordner = rel && (rel.endsWith("/") || istOrdner(rel)) ? `${rel.replace(/\/$/, "")}/` : null
          if (ordner && sub !== "show") menge.add(`${ordner}**`)
          else if (ordner) menge.add(ordner)
          else if (rel) datei(rel)
        }
        // `cat-file --batch*` liest Inhalte ueber stdin; welche, sieht die Spur nicht.
        if (sub === "cat-file" && args.slice(1).some((a) => a.startsWith("--batch"))) menge.add("**")
        // `git show HEAD` oder `--name-only HEAD` ohne Pfad liest einen ganzen
        // beweglichen Stand; das sieht die Spur nicht als Pfade.
        const beweglich = args.slice(1).filter((a) => !a.startsWith("-") && !a.includes(":") && !HEX.test(a))
        if (sub !== "rev-parse" && mitPfad.length === 0 && beweglich.length) gruende.add(`git ${sub} ${beweglich[0]} im Repo`)
        continue
      }
      if (sub === "ls-files" || sub === "ls-tree") {
        // ls-tree <baum> [pfade]: ein fester Stand aendert sich mit keinem Commit.
        const frei = args.slice(1).filter((a) => !a.startsWith("-"))
        if (sub === "ls-tree" && HEX.test(frei[0] ?? "")) continue
        const nachTrenner = args.indexOf("--")
        const angaben = nachTrenner >= 0 ? args.slice(nachTrenner + 1)
          : sub === "ls-tree" ? frei.slice(1) : frei
        // Nur Namen oder auch Inhalt (MO-087)? Unbekannte Schalter zaehlen als Inhalt.
        const schalter = (nachTrenner >= 0 ? args.slice(1, nachTrenner) : args.slice(1)).filter((a) => a.startsWith("-"))
        const inhalt = sub === "ls-files"
          ? schalter.some((s) => !NAMEN_LS_FILES.has(s))
          : !schalter.some((s) => s === "--name-only" || s === "--name-status") || schalter.some((s) => !NAMEN_LS_TREE.has(s))
        const form = (ordner) => (inhalt ? `${ordner}**` : ordner)
        if (angaben.length === 0) menge.add(form(""))
        for (const a of angaben) {
          const roh = a.replace(/^:\([^)]*\)/, "")
          const fest = roh.split(/[*?[]/)[0]
          const rel = innen(wurzel, path.resolve(cwd ?? wurzel, fest || "."))
          if (rel == null) continue
          // Eine Namensabfrage ist immer eine Auflistung, auch fuer eine
          // verfolgte Datei: ihr Inhalt aendert die Antwort nicht (MO-087).
          menge.add(form(rel === "." ? "" : `${rel.replace(/\/$/, "")}/`))
        }
        continue
      }
      gruende.add(`git ${sub ?? "ohne Unterbefehl"} im Repo`)
    }
  }
  // Ein Inhalt `x/**` schliesst alles darunter ein. `cpSync` liest den Ordner
  // ueber die gewickelten readdir, stat und readFile selbst, die Spur sieht
  // also neben `kopie` auch `x/`, `x` und jede Datei; sie fallen hier weg, die
  // Karte traegt nur die tragende Form (MO-087).
  const inhalte = [...menge].filter((m) => m === "**" || m.endsWith("/**"))
  const tragend = [...menge].filter((m) => !inhalte.some((k) => k !== m && decktLesen([k], m)))
  return { lesemenge: tragend.sort(), unbestimmt: [...gruende].sort(), sabotage }
}

/**
 * Deckt die eingetragene Menge den Pfad? Genau oder ueber ein Verzeichnis.
 * Datei- und Ordnerform gelten beidseitig: eine Abwesenheitsprobe auf
 * `tools/kommt-noch` wird von `tools/kommt-noch/x.mjs` beruehrt, und
 * `git ls-files -- tools/neu.json` (als `tools/neu.json/` abgelegt) von der
 * Datei selbst (Kalt-Review MO-086). Die reine Pfaddeckung, ohne Status und
 * ohne Form; `fuerStatus` und `decktLesen` legen die Formen davor (MO-087).
 */
export function gedeckt(menge, p) {
  const q = p.replace(/\/$/, "")
  return menge.some((m) => {
    if (m === "") return true
    const n = m.replace(/\/$/, "")
    return q === n || q.startsWith(`${n}/`)
  })
}

/** Auflistung: `""` oder ein Ordner mit `/` am Ende. `x/**` ist Inhalt, `x` eine Datei. */
const istAuflistung = (m) => m === "" || m.endsWith("/")
/** `x/**` als Praefix `x/`, `**` als Wurzel. */
const alsPraefix = (m) => (m === "**" ? "" : m.endsWith("/**") ? m.slice(0, -2) : m)

/**
 * Die Menge, die ein vorgemerkter Pfad mit diesem Status beruehren kann
 * (MO-087). Ein Auflisten aendert sich nur, wenn ein Pfad dazukommt,
 * wegfaellt, umbenannt wird oder seinen Typ wechselt; bei M (nur der Inhalt)
 * fallen die Auflistungen heraus. Status null heisst unbekannt: alles bleibt.
 */
export function fuerStatus(menge, status) {
  return menge.filter((m) => !(status === "M" && istAuflistung(m))).map(alsPraefix)
}

/**
 * Beruehrt einer der vorgemerkten Pfade die Menge? Ein Element ist
 * `{ pfad, status }` aus `vorgemerktAus` oder ein Pfad mit unbekanntem Status.
 * Liefert den ersten beruehrenden Pfad oder null.
 */
export function beruehrt(menge, vorgemerkt) {
  for (const v of vorgemerkt) {
    const { pfad, status } = typeof v === "string" ? { pfad: v, status: null } : v
    if (gedeckt(fuerStatus(menge, status), pfad)) return pfad
  }
  return null
}

/**
 * Liest `git diff --cached --name-status -z`. R bringt den alten Pfad als D
 * und den neuen als A, C nur den neuen als A (die Quelle bleibt). Mit
 * `--no-renames` kommen R und C nicht vor; der Zweig haelt die Regel fest,
 * falls der Schalter einmal faellt.
 */
export function vorgemerktAus(text) {
  const teile = text.split("\0")
  const aus = []
  for (let i = 0; i < teile.length; i++) {
    const art = teile[i]?.[0]
    if (!art) continue
    if (art === "R" || art === "C") {
      const alt = teile[++i]
      const neu = teile[++i]
      if (art === "R" && alt) aus.push({ pfad: alt, status: "D" })
      if (neu) aus.push({ pfad: neu, status: "A" })
      continue
    }
    const pfad = teile[++i]
    if (pfad) aus.push({ pfad, status: art })
  }
  return aus
}

/**
 * Deckt die eingetragene Menge eine gemessene Lesung? Fuer die Nachmessung
 * (MO-087). Eine Auflistung deckt nur Auflistungen darunter: liest ein Satz
 * neu eine Datei unter einem nur aufgelisteten Ordner, ist das Wachstum, denn
 * bei M an dieser Datei liefe er sonst nie. `x/**` deckt alles darunter, eine
 * Datei sich selbst und Pfade darunter (Abwesenheitsprobe).
 */
export function decktLesen(menge, p, verfolgt) {
  return menge.some((m) => {
    // Die blosse Form `x` unter `x/`: existsSync auf einen Ordner, der im
    // Commit ganz geloescht wird (Kalt-Review W1). Ist `x` eine verfolgte
    // Datei, ist es eine Dateilesung und damit Wachstum.
    if (istAuflistung(m) && p === m.slice(0, -1) && verfolgt && !verfolgt.has(p)) return true
    if (istAuflistung(m)) return istAuflistung(p) && gedeckt([m], p)
    return gedeckt([alsPraefix(m)], p)
  })
}

// ---------------------------------------------------------------- Messen

/**
 * NODE_OPTIONS mit genau einer, der eigenen Lesespur, und zwar hinten (MO-199).
 * Alles andere bleibt in seiner Reihenfolge stehen: eine Heapgrenze, der
 * Deckel aus MO-187, ein Preload. Bis MO-199 setzten messen() und zwei
 * Testhelfer NODE_OPTIONS auf die Spur allein, und das aeussere ging verloren.
 * Eine vorhandene Lesespur (die des Hakens, pre-commit) wird entfernt, sonst
 * schrieben zwei Spuren. Erkannt wird `--import=<wert>` und `--import <wert>`,
 * mit oder ohne Anfuehrungszeichen, wenn der Wert auf `lesespur.mjs` endet.
 */
export function mitEigenerSpur(alt, spurUrl) {
  const rest = String(alt ?? "").replace(/(^|\s)--import(?:=|\s+)("[^"]*lesespur\.mjs"|[^\s"]*lesespur\.mjs)(?=\s|$)/g, " ").trim()
  return `${rest} --import="${spurUrl}"`.trim()
}

/**
 * Faehrt einen Satz unter der Spur. Liefert Austritt, Ausgabe und Eintraege.
 * `zeit` (ms) hat keine Vorgabe: der Aufrufer nennt sie, aus kindlauf.mjs
 * (stre-T-798) oder `GRENZE_MESSEN` (stre-T-1126), und ohne Wert setzte
 * spawnSync gar keine.
 */
export function messen(wurzel, satz, { spur = path.join(HIER, "lesespur.mjs"), zeit, umgebung = {} } = {}) {
  if (!Number.isInteger(zeit) || zeit < 1) throw new RangeError(`messen needs a limit in whole milliseconds from 1, got "${zeit}"`)
  const ordner = mkdtempSync(path.join(tmpdir(), "lesespur-"))
  const aus = path.join(ordner, "spur.jsonl")
  try {
    const basis = { ...ohneGit(), ...umgebung }
    const env = { ...basis, NODE_OPTIONS: mitEigenerSpur(basis.NODE_OPTIONS, pathToFileURL(spur).href), LESESPUR_AUS: aus }
    const r = spawnSync(process.execPath, [satz], { cwd: wurzel, env, encoding: "utf8", timeout: zeit, maxBuffer: 64 * 1024 * 1024 })
    return { rc: r.status ?? (r.signal ? 128 : 1), aus: `${r.stdout ?? ""}${r.stderr ?? ""}`, eintraege: spurLesen(aus) }
  } finally {
    rmSync(ordner, { recursive: true, force: true })
  }
}

/**
 * Ein Eintrag fuer lesemenge.json aus einem Messlauf. `orte` sind die
 * git-Orte unseres Repos (gitOrte); ohne Angabe die der Wurzel des Laufs.
 */
export function eintrag(wurzel, satz, lauf, verfolgt, orte = gitOrte(wurzel)) {
  const a = auswerten(lauf.eintraege, wurzel, verfolgt, orte)
  const e = {}
  if (lauf.rc === 2) {
    const zeile = lauf.aus.trim().split("\n").filter(Boolean).pop() ?? ""
    e.unbestimmt = `Austritt 2 beim Messen: ${zeile.slice(0, 160)}`
  } else if (a.unbestimmt.length) {
    e.unbestimmt = a.unbestimmt.join("; ")
  } else {
    e.lesemenge = a.lesemenge.filter((p) => p !== satz)
  }
  if (a.sabotage) e.sabotage = true
  return e
}

// ---------------------------------------------------------------- Auswahl

/**
 * DER GEGENSTAND STATT DER LESEMENGE, FUER FUENF SAETZE (MO-166, G11).
 *
 * Gemessen am 15.12.2026 lag der Haken im Median bei 252 s (n=61), Budget 60 s.
 * Vier Selbstpruefungen des Hakens trugen 80 % davon, und keine wegen ihres
 * Gegenstands: vorhaken.test ist unbestimmt und fiel auf den alten Ausloeser
 * `tools/haken` zurueck, 17 seiner 28 Starts kamen allein von dieser Karte.
 * kindlauf.test und bench-sabotagen.test kopieren als Sabotagelaeufer ganze
 * Baeume und tragen deshalb `scripts/**`, `lang/**` und `tools/**`, also jeden
 * Commit. wachen.test lief zu 15 von 38 Malen wegen der Sabotageliste.
 * Analyse: .code-guardian-evidence/2026-12-16--mo166-haken-analyse.
 *
 *   nachts  Der Satz laeuft nie im Commit, nur in der Regression (nachts, am
 *           Ende eines Ziels). Er kostet allein mehr als das Budget. Beruehrt
 *           der Commit einen Pfad unter `hinweis`, nennt die Auswahl den Satz
 *           fuer die PRUEFAUSWAHL des Pakets.
 *   pfade   Der Satz laeuft, wenn der Commit einen dieser Pfade beruehrt
 *           (Datei, oder Ordnerinhalt `x/**` bei jedem Status), statt nach
 *           seiner Lesemenge. Die
 *           kopierten Baeume sind Eingabe, nicht Pruefgegenstand.
 *
 * Was hier ausfaellt, faengt die Regression: sie faehrt jeden Satz und misst
 * mit `--pruefen` jede Lesemenge neu. Die Luecke reicht bis zum naechsten
 * Regressionslauf: nachts nur fuer origin/stream-beta (regression-planen.ps1),
 * auf einem Arbeitszweig erst mit `node tools/regression.mjs` am Ende des
 * Ziels oder nach dem Merge.
 * Ein Satz vorgemerkt laeuft weiter, ausser bei `nachts`.
 */
const SABOTAGE_BIBLIOTHEK = ["tools/lib/kindlauf.mjs", "tools/lib/ersetze.mjs", "tools/lib/bankkopf.mjs", "tools/bench-sabotagen.mjs"]
export const AUSLOESER = {
  "tools/haken/vorhaken.test.mjs": {
    nachts: true,
    // Ohne Lesemenge (unbestimmt): dieselben Pfade wie der alte Ausloeser in
    // wachen/stre.sh, als Inhalt. tools/haken/** deckt auch lesemenge.json,
    // aus der vorhaken.test Proben baut.
    hinweis: ["tools/haken/**", "tools/doppelnamen-bench/**", "tools/v15-globale-bench/**", "tools/lib/foundry-attrappe.mjs", "tools/lib/quelltext.mjs", "tools/foundry-orte.mjs", ...SABOTAGE_BIBLIOTHEK],
    // Laufzeit gemessen 17./18.12.2026 unter Last: 489 bis 801 s (stre-T-1126).
    grund: "faehrt den ganzen Haken in Wegwerfkopien, unter Last bis rund 800 s je Lauf",
  },
  "tools/haken/lesemenge.test.mjs": {
    nachts: true,
    hinweis: ["tools/haken/lesemenge.mjs", "tools/haken/lesespur.mjs", "tools/haken/lesemenge.test.mjs"],
    grund: "faehrt die Auswahl in Wegwerfrepos, 77 s je Lauf",
  },
  "tools/lib/kindlauf.test.mjs": {
    // Mit der Importhuelle des Laeufers, den er startet (Probe in lesemenge.test).
    pfade: [...SABOTAGE_BIBLIOTHEK, "tools/stream-sabotagen.mjs", "tools/lib/foundry-attrappe.mjs", "tools/lib/kindlauf.test.mjs", "tools/lib/programmierordner.mjs"],
    grund: "prueft den Sabotagelaeufer und seine Aufrufstellen, nicht die Baeume, die er kopiert",
  },
  "tools/bench-sabotagen.test.mjs": {
    pfade: [...SABOTAGE_BIBLIOTHEK, "tools/regression.mjs", "tools/haken/lesemenge.mjs", "tools/lib/foundry-attrappe.mjs", "tools/bench-sabotagen.test.mjs"],
    grund: "prueft den Bench-Laeufer, nicht die Baeume, die er kopiert",
  },
  "tools/haken/wachen.test.mjs": {
    pfade: ["tools/haken/pre-commit", "tools/haken/wachen/**", "tools/haken/lesemenge.mjs", "tools/regression.mjs", "tools/lib/bankkopf.mjs", "tools/lib/ersetze.mjs", "tools/lib/foundry-attrappe.mjs", "tools/haken/wachen.test.mjs"],
    grund: "Regelwaechter ueber Kern und Wachendateien; ohne scripts/ und Sabotageliste (G11)",
  },
}

function karteLesen(text) {
  if (text == null) return null
  try { return JSON.parse(text) } catch { return undefined }
}
const zahl = (karte, feld) => Object.values(karte?.saetze ?? {}).filter((e) => e[feld]).length

/**
 * Fuer den Haken. Zeilen auf stdout (davor gibt der Aufruf `ort` und `spur` aus):
 *   unbekannt                      keine Karte, weder Index noch HEAD: alter Ausloeser fuer alle
 *   gemessen<TAB><satz>             Satz mit gemessener Lesemenge
 *   unbestimmt<TAB><satz>           Satz mit altem Ausloeser
 *   lauf<TAB><satz><TAB><grund>     dieser Satz laeuft
 *   nachts<TAB><satz>               Satz laeuft nie im Commit (AUSLOESER, MO-166)
 *   hinweis<TAB><text>              nachts-Satz, dessen Gegenstand der Commit beruehrt
 *   ROT<TAB><text>                  Befund
 * `ausloeser` ist die Tabelle AUSLOESER; lesemenge.test gibt eine eigene, um
 * nachts, pfade und hinweis mit zwei Werten zu pruefen.
 */
export function auswahl(wurzel, ausloeser = AUSLOESER) {
  const aus = []
  const indexKarte = karteLesen(gitOder(wurzel, null, "show", `:${DATEI}`))
  const headText = gitOder(wurzel, null, "show", `HEAD:${DATEI}`)
  const headKarte = karteLesen(headText)
  if (indexKarte === null) {
    if (headText != null) aus.push(`ROT\t${DATEI} fehlt im Index, HEAD kennt sie aber`)
    aus.push("unbekannt")
    return aus
  }
  if (indexKarte === undefined) {
    aus.push(`ROT\t${DATEI} im Index ist kein JSON`)
    aus.push("unbekannt")
    return aus
  }
  // Mit Status (MO-087): eine Auflistung beruehrt nur, wer einen Pfad anlegt,
  // loescht oder umbenennt. -z, damit Pfade mit Sonderzeichen nicht in
  // Anfuehrungszeichen kommen.
  const vorgemerkt = vorgemerktAus(gitOder(wurzel, "", "diff", "--cached", "--name-status", "-z", "--no-renames", "--diff-filter=ACMRDT"))
  const alt = headKarte?.saetze ?? {}
  for (const { satz } of saetze(wurzel, "index")) {
    const e = indexKarte.saetze?.[satz]
    if (!e) {
      aus.push(`lauf\t${satz}\tneu, ohne Eintrag`)
      aus.push(`ROT\t${satz} fehlt in ${DATEI}: node tools/haken/lesemenge.mjs --schreiben --nur ${satz}`)
      continue
    }
    const eigen = ausloeser[satz]
    if (eigen?.nachts) {
      aus.push(`nachts\t${satz}`)
      // Der Hinweis deckt auch die gemessene Lesemenge: er ist nur Text, zu breit kostet nichts.
      // Die Lesemenge enthaelt den Satz selbst nie: ist er vorgemerkt, zaehlt das auch.
      const p = beruehrt([...(eigen.hinweis ?? []), ...(e.lesemenge ?? [])], vorgemerkt)
        ?? (vorgemerkt.some((v) => v.pfad === satz) ? satz : null)
      if (p) aus.push(`hinweis\t${satz} laeuft nur nachts (${eigen.grund}); der Commit beruehrt ${p}, fuer dieses Paket in die PRUEFAUSWAHL: node ${satz}`)
      continue
    }
    // Nur eine Pfadliste ersetzt die Lesemenge; ein Eintrag ohne nachts und ohne
    // pfade aendert nichts, sonst liefe der Satz still nie. Ein unbestimmter Satz
    // mit pfade gilt als gemessen und laeuft unter der Spur; die Nachmessung
    // ueberspringt unbestimmte Eintraege (--nachmessen), die Spur kostet nur Zeit.
    const eng = Array.isArray(eigen?.pfade) ? eigen.pfade : null
    if (e.unbestimmt && !eng) { aus.push(`unbestimmt\t${satz}`); continue }
    aus.push(`gemessen\t${satz}`)
    let grund = null
    if (vorgemerkt.some((v) => v.pfad === satz)) grund = "Satz vorgemerkt"
    else {
      const p = beruehrt(eng ?? e.lesemenge ?? [], vorgemerkt)
      if (p) grund = `liest ${p}`
      else if (JSON.stringify(e) !== JSON.stringify(alt[satz] ?? null)) grund = "Eintrag geaendert"
    }
    if (grund) aus.push(`lauf\t${satz}\t${grund}`)
  }
  // Die Ausgangszahlen stehen in der eingecheckten Karte (HEAD). Ohne Karte
  // in HEAD gibt es keine Ausgangszahl; das ist genau der erste Commit der Karte.
  for (const [feld, name] of [["unbestimmt", "unbestimmte Saetze"], ["sabotage", "Saetze mit Sabotagelaeufer"]]) {
    if (headKarte && zahl(indexKarte, feld) > zahl(headKarte, feld)) {
      const neu = Object.entries(indexKarte.saetze ?? {}).filter(([s, e]) => e[feld] && !headKarte.saetze?.[s]?.[feld]).map(([s]) => s)
      aus.push(`ROT\tSperrklinke: ${name} ${zahl(headKarte, feld)} -> ${zahl(indexKarte, feld)}, die Zahl darf nur sinken (G11); dazugekommen: ${neu.join(", ")}`)
    }
  }
  return aus
}

// ---------------------------------------------------------------- Abgleich

/** Vergleicht einen gemessenen Lauf mit dem Eintrag. Liefert Befunde. */
export function abgleich(satz, alt, neu, verfolgt) {
  const b = []
  if (!alt) return [`${satz} fehlt in ${DATEI}`]
  if (!alt.unbestimmt && neu.unbestimmt) b.push(`${satz} ist jetzt unbestimmt (${neu.unbestimmt}), eingetragen ist eine Lesemenge`)
  if (!alt.unbestimmt && !neu.unbestimmt) {
    const neuPfade = (neu.lesemenge ?? []).filter((p) => !decktLesen(alt.lesemenge ?? [], p, verfolgt))
    if (neuPfade.length) b.push(`${satz} liest mehr als eingetragen: ${neuPfade.slice(0, 8).join(", ")}${neuPfade.length > 8 ? ` (+${neuPfade.length - 8})` : ""}`)
  }
  if (neu.sabotage && !alt.sabotage) b.push(`${satz} startet jetzt einen Sabotagelaeufer`)
  return b
}

// ---------------------------------------------------------------- Aufrufe

function wurzelVon(cwd) {
  return norm(execFileSync("git", ["-C", cwd, "rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim())
}

/**
 * Grenze je Satz fuer --schreiben und --pruefen (stre-T-798). Ohne
 * `--zeitgrenze` gilt die Grenze des Satzes lesemenge aus tools/lib/kindlauf.mjs,
 * mit dem Schalter dessen Wert in Millisekunden; ein ungueltiger Wert wirft
 * dort (RangeError), bevor ein Satz laeuft. Geladen wird kindlauf nur hier:
 * der Haken faehrt dieses Werkzeug fuer --auswahl und --nachmessen aus einer
 * Indexkopie unter $TMP, in der tools/lib fehlt. Ohne Schalter weichen die
 * Saetze in `GRENZE_MESSEN` davon ab (stre-T-1126).
 */
async function grenzeAus(argv) {
  const { laufGrenze } = await import(new URL("../lib/kindlauf.mjs", import.meta.url).href)
  const i = argv.indexOf("--zeitgrenze")
  return laufGrenze("lesemenge", i < 0 ? null : (argv[i + 1] ?? ""))
}

/**
 * AUSNAHMEN VON DER VORGABE, JE GEMESSENEM SATZ (stre-T-1126). Die Vorgabe aus
 * kindlauf.mjs ist mit dem Sabotagesatz lesemenge begruendet (119 bis 158 s) und
 * traegt die schnellen Saetze. Wer den ganzen Haken mehrfach faehrt, traegt sie
 * nicht: vorhaken.test lief unter Last 489 bis 801 s (Protokolle 17./18.12.2026),
 * und 600000 schnitt ihn bei 600,1 s mit Austritt 128 ab, der Commit brach ab.
 * 1500000 wie doppelwache in kindlauf.mjs, die dieselbe Arbeit macht. Ein
 * ausdrueckliches --zeitgrenze gilt fuer alle Saetze, auch fuer diese.
 *
 * WARUM HIER UND NICHT IN kindlauf.mjs. Dort sind die Schluessel Satznamen des
 * Sabotagelaeufers (`GRENZE_SATZ`), hier Pfade gemessener Saetze; das sind zwei
 * Arten von Grenzen. kindlauf.mjs blieb fuer diesen Auftrag unberuehrt (Entscheid
 * orch-stre-1, 18.12.2026). tools/regression.mjs misst mit eigener Grenze
 * (ZEIT_SATZ, 1200000) und liest diese Tabelle nicht.
 */
export const GRENZE_MESSEN = Object.freeze({
  "tools/haken/vorhaken.test.mjs": { ms: 1500000, grund: "faehrt den Haken mehrfach, unter Last bis rund 800 s" },
})

/** Die Grenze eines gemessenen Satzes: die Ausnahme, ausser `--zeitgrenze` steht da. */
export function messGrenze(satz, vorgabe, ausdruecklich) {
  if (ausdruecklich) return vorgabe
  return Object.hasOwn(GRENZE_MESSEN, satz) ? GRENZE_MESSEN[satz].ms : vorgabe
}

/**
 * Spielt den Index der Wurzel ganz in ein Wegwerfverzeichnis aus (MO-136),
 * wie der Haken im Abschnitt Indexkopie. Der Aufrufer loescht es.
 */
export function indexKopie(wurzel) {
  const ziel = mkdtempSync(path.join(tmpdir(), "lesemenge-idx-"))
  try {
    git(wurzel, "checkout-index", "-a", "--ignore-skip-worktree-bits", "--prefix", `${norm(ziel)}/`)
  } catch (e) {
    rmSync(ziel, { recursive: true, force: true })
    throw e
  }
  return ziel
}

/**
 * Was ein Satz in der Indexkopie sonst nicht faende, wie im Haken (satz_node in
 * tools/haken/pre-commit): das git-dir und den Index der Wurzel und den
 * Programmierordner. Ein gesetztes BENEOS_PROGRAMMING bleibt.
 */
export async function satzUmgebung(wurzel) {
  const u = {}
  const gitDir = gitOrte(wurzel)?.[0]
  if (gitDir) u.VORHAKEN_GIT_DIR = gitDir
  try {
    u.VORHAKEN_GIT_INDEX = execFileSync("git", ["-C", wurzel, "rev-parse", "--path-format=absolute", "--git-path", "index"],
      { env: ohneGit(), encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()
  } catch { /* ohne Repo kein Index; ein Satz, der ihn braucht, meldet das selbst */ }
  if (process.env.BENEOS_PROGRAMMING) u.BENEOS_PROGRAMMING = process.env.BENEOS_PROGRAMMING
  else {
    const { programmierordner } = await import(new URL("../lib/programmierordner.mjs", import.meta.url).href)
    const ordner = programmierordner(wurzel)
    if (ordner) u.BENEOS_PROGRAMMING = ordner
  }
  return u
}

function alleMessen(wurzel, melde, zeit, nur = null, umgebung = {}, ausdruecklich = false) {
  const verfolgt = new Set(liste(wurzel, "index"))
  const orte = gitOrte(wurzel)
  const karte = {}
  const fehler = []
  melde(`lesemenge: Grenze je Satz ${zeit} ms`)
  if (!ausdruecklich) {
    for (const [satz, a] of Object.entries(GRENZE_MESSEN)) melde(`lesemenge: Ausnahme ${satz} ${a.ms} ms (${a.grund})`)
  }
  const vorgabe = zeit
  const kopie = indexKopie(wurzel)
  try {
    melde(`lesemenge: gemessen in einer Kopie des Index, ${verfolgt.size} Dateien`)
    for (const { satz } of saetze(wurzel, "index")) {
      if (nur && !nur.includes(satz)) continue
      // Je Satz die eigene Grenze (stre-T-1126). Dieselbe Bindung `zeit`, damit
      // die Messzeile darunter unveraendert bleibt (Sabotageanker L42, L48).
      const zeit = messGrenze(satz, vorgabe, ausdruecklich)
      const t0 = Date.now()
      const lauf = messen(kopie, satz, { zeit, umgebung })
      const s = ((Date.now() - t0) / 1000).toFixed(1)
      // Weicht die angewandte Grenze von der Vorgabe ab, steht sie in der Zeile:
      // so zeigt die Ausgabe, dass die Ausnahme beim Messen ankam (stre-T-1126).
      const eigen = zeit === vorgabe ? "" : `, Grenze ${zeit} ms`
      if (lauf.rc !== 0 && lauf.rc !== 2) {
        fehler.push(`${satz}: Austritt ${lauf.rc}`)
        melde(`ROT       ${satz} (${s} s${eigen}, Austritt ${lauf.rc})\n${lauf.aus.trim().split("\n").slice(-12).join("\n")}`)
        continue
      }
      karte[satz] = eintrag(kopie, satz, lauf, verfolgt, orte)
      const e = karte[satz]
      // Bei unbestimmt der Grund in Kurzform: unbestimmt ist eine Einstufung der
      // Lesespur, kein Zeitbefund; eine Toetung an der Grenze ist ROT (stre-T-1126).
      const grund = e.unbestimmt ? `, ${String(e.unbestimmt).slice(0, 120)}` : ""
      melde(`${e.unbestimmt ? "unbestimmt" : "gemessen  "} ${satz} (${s} s${eigen}${grund}${e.lesemenge ? `, ${e.lesemenge.length} Pfade` : ""}${e.sabotage ? ", Sabotagelaeufer" : ""})`)
    }
  } finally {
    rmSync(kopie, { recursive: true, force: true })
  }
  return { karte, fehler, verfolgt }
}

/** Die Saetze nach `--nur` bis zum naechsten Schalter; null ohne `--nur`. */
function nurAus(argv) {
  const i = argv.indexOf("--nur")
  if (i < 0) return null
  const aus = []
  for (const a of argv.slice(i + 1)) {
    if (a.startsWith("--")) break
    aus.push(norm(a))
  }
  return aus
}

async function hauptprogramm(argv) {
  const wurzel = wurzelVon(process.cwd())
  const was = argv[0]
  let zeit = null
  let umgebung = {}
  if (was === "--schreiben" || was === "--pruefen") {
    try {
      zeit = await grenzeAus(argv)
    } catch (e) {
      console.error(`lesemenge: ${e.message}`)
      return 64
    }
    umgebung = await satzUmgebung(wurzel)
  }
  if (argv.includes("--nur") && was !== "--schreiben") {
    console.error("lesemenge: --nur gilt nur fuer --schreiben; --pruefen misst immer alle Saetze")
    return 64
  }
  if (was === "--liste") {
    for (const s of saetze(wurzel, argv[1] === "--platte" ? "platte" : "index")) console.log(`${s.satz}\t${s.art}`)
    return 0
  }
  if (was === "--auswahl") {
    // Der Haken laeuft unter sh mit MSYS-Pfaden (/tmp/...). Node braucht fuer
    // die Spurdateien und das --import Windowspfade bzw. eine file-URL; beides
    // kennt nur dieser Prozess, der aus $TMP/lm laeuft.
    console.log(`ort\t${norm(path.dirname(HIER))}`)
    console.log(`spur\t${pathToFileURL(path.join(HIER, "lesespur.mjs")).href}`)
    for (const z of auswahl(wurzel)) console.log(z)
    return 0
  }
  if (was === "--schreiben") {
    const nur = nurAus(argv)
    let alt = {}
    if (nur) {
      if (!nur.length) { console.error("lesemenge: --nur braucht mindestens einen Satz"); return 64 }
      const bekannt = new Set(saetze(wurzel, "index").map((s) => s.satz))
      const fremd = nur.filter((s) => !bekannt.has(s))
      if (fremd.length) { console.error(`lesemenge: kein Satz im Index: ${fremd.join(", ")} (Liste: --liste; ein neuer Satz und seine Wachendatei muessen vorgemerkt sein)`); return 64 }
      const k = existsSync(path.join(wurzel, DATEI)) ? karteLesen(readFileSync(path.join(wurzel, DATEI), "utf8")) : null
      if (!k?.saetze) { console.error(`lesemenge: --nur braucht eine lesbare ${DATEI}; ohne --nur neu schreiben`); return 1 }
      alt = k.saetze
    }
    const { karte: gemessen, fehler } = alleMessen(wurzel, (z) => console.error(z), zeit, nur, umgebung, argv.includes("--zeitgrenze"))
    if (fehler.length) {
      console.error(`\nlesemenge: ${fehler.length} Satz/Saetze rot, ${DATEI} bleibt unveraendert. Eine Lesemenge eines roten Satzes ist keine.`)
      return 1
    }
    const karte = { ...alt, ...gemessen }
    const sortiert = Object.fromEntries(Object.keys(karte).sort().map((k) => [k, karte[k]]))
    const text = JSON.stringify({
      hinweis: "Erzeugt von node tools/haken/lesemenge.mjs --schreiben (MO-086, G11). Nicht von Hand pflegen.",
      saetze: sortiert,
    }, null, 1)
    writeFileSync(path.join(wurzel, DATEI), `${text}\n`)
    const teil = nur ? ` (${Object.keys(gemessen).length} Satz neu gemessen)` : ""
    console.error(`lesemenge: ${Object.keys(karte).length} Saetze${teil}, ${zahl({ saetze: karte }, "unbestimmt")} unbestimmt, ${zahl({ saetze: karte }, "sabotage")} mit Sabotagelaeufer -> ${DATEI}`)
    return 0
  }
  if (was === "--pruefen") {
    const eingetragen = karteLesen(readFileSync(path.join(wurzel, DATEI), "utf8"))
    if (!eingetragen) { console.log(`ROT ${DATEI} nicht lesbar`); return 1 }
    const { karte, fehler, verfolgt } = alleMessen(wurzel, (z) => console.error(z), zeit, null, umgebung, argv.includes("--zeitgrenze"))
    const befunde = [...fehler]
    for (const [satz, neu] of Object.entries(karte)) befunde.push(...abgleich(satz, eingetragen.saetze?.[satz], neu, verfolgt))
    for (const b of befunde) console.log(`ROT ${b}`)
    console.log(`lesemenge --pruefen: ${Object.keys(karte).length} Saetze gemessen, ${befunde.length} Befund(e)`)
    return befunde.length ? 1 : 0
  }
  if (was === "--nachmessen") {
    // Zeilen: <satz> TAB <spurdatei> TAB <wurzel des Laufs> TAB <austritt>
    const karte = karteLesen(gitOder(wurzel, null, "show", `:${DATEI}`))
    const verfolgt = new Set(liste(wurzel, "index"))
    // Die Orte des Repos, nicht der Laufwurzel: ein Satz aus der Indexkopie
    // unter $TMP liest mit GIT_DIR des Hakens unser Repo (MO-131).
    const orte = gitOrte(wurzel)
    const befunde = []
    const gewachsen = []
    for (const z of readFileSync(argv[1], "utf8").split("\n").filter(Boolean)) {
      const [satz, spur, laufWurzel, rc] = z.split("\t")
      const alt = karte?.saetze?.[satz]
      if (!alt || alt.unbestimmt) continue
      if (!existsSync(spur)) { befunde.push(`${satz}: Spur fehlt, die Nachmessung ist nicht gelaufen`); continue }
      const neu = eintrag(laufWurzel, satz, { rc: Number(rc), aus: "", eintraege: spurLesen(spur) }, verfolgt, orte)
      if (neu.unbestimmt && Number(rc) === 2) continue // nicht gemessen: werte_aus meldet es schon
      const b = abgleich(satz, alt, neu, verfolgt)
      if (b.length) gewachsen.push(satz)
      befunde.push(...b)
    }
    // Zuerst das Kommando: der Haken zeigt nur die ersten Zeilen (W3).
    if (gewachsen.length) console.log(`Lesemenge gewachsen, nachziehen mit: node tools/haken/lesemenge.mjs --schreiben --nur ${gewachsen.join(" ")}`)
    for (const b of befunde) console.log(b)
    return befunde.length ? 1 : 0
  }
  console.error("Aufruf: node tools/haken/lesemenge.mjs --liste|--schreiben [--nur <satz>...]|--pruefen [--zeitgrenze <ms>]|--auswahl|--nachmessen <datei>")
  return 64
}

// Echte Pfade auf beiden Seiten: ueber eine Junction lief das Werkzeug sonst
// still nicht an (MO-128, Muster aus MO-126 in stream-sabotagen.mjs).
const echt = (p) => { try { return realpathSync(p) } catch { return null } }
if (process.argv[1] && echt(process.argv[1]) === echt(fileURLToPath(import.meta.url))) {
  process.exitCode = await hauptprogramm(process.argv.slice(2))
}
