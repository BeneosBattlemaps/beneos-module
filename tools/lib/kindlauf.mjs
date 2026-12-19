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
 *   zeitgrenze  getoetet (Zeitgrenze, Ausgabe ueber `maxBuffer`,
 *               Speicherwache) oder nie gestartet (`gestartet: false`:
 *               Speichersperre, Startfehler synchron oder asynchron,
 *               MO-198, MO-210, MO-214). Geht allem anderen vor: was ein
 *               getoeteter Prozess noch gedruckt hat, ist kein Ergebnis, und
 *               was nie lief, ist nicht gemessen.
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
import { freemem, tmpdir } from "node:os"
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
/**
 * Grundfrist der Baumerfassung fuer eine Wurzel; `toeteAlle` gibt je weitere
 * Wurzel 1 s dazu (`baumHaltMs`). Danach enden nur die Wurzeln.
 */
const BAUM_HALT_MS = 30000
/** Die Halt-Frist fuer n Wurzeln in einem Skript (MO-211). */
export const baumHaltMs = (n) => BAUM_HALT_MS + 1000 * (n - 1)

/**
 * Beendet ein Kind SAMT seinen Nachkommen (MO-132). Unter POSIX laeuft das Kind
 * in einer eigenen Prozessgruppe (`detached`), SIGKILL an die Gruppe nimmt alle.
 * Unter Windows sterben Kinder der Wurzel ueber das Job-Objekt von libuv mit;
 * was daraus ausbricht (gemessen: `ping` unter `cmd`, `sleep 20` und
 * `bash tools/wache.sh` unter einem Haken), laeuft als Waise weiter und haelt
 * das Kind-Temp offen (EBUSY in 13 von 50 getoeteten wachen-Sabotagen). Die
 * Elternkette einer Waise reisst nach dem Tod der Wurzel ab; darum erfasst
 * `baumSkript` den Baum, SOLANGE die Wurzel lebt, und beendet ihn in Runden,
 * bis keine Runde mehr ein Kind eines erfassten Prozesses findet. Welcher
 * Prozess dazugehoert, entscheidet die Identitaet aus PID und Startzeit, nicht
 * die PID allein (MO-173, siehe dort). Der Augenblick des Beschlusses geht als
 * `bisMs` mit; mit ihm prueft das Skript, dass die Wurzel unser Kind ist.
 * Scheitert der Start von PowerShell, endet nur die Wurzel (MO-210).
 * Liefert ein Versprechen, das nach dem Ende erfuellt ist, nie ein abgelehntes.
 * Die Baumtoetung selbst steht in `toeteAlle` (MO-211).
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
  return toeteAlle([kind])
}

/**
 * MEHRERE BAEUME MIT EINER POWERSHELL (MO-211). Der Speichertakt traf bis
 * MO-211 jedes faellige Kind mit einer eigenen PowerShell; bei 32 Kopien waren
 * das 32 Prozesse samt WMI-Liste, gerade dann, wenn der Speicher knapp ist.
 * Hier erfasst ein Skript alle Baeume zugleich (`baumSkript` mit einem Feld).
 * Unter POSIX endet jede Gruppe wie in `toete`. Eine leere Liste startet
 * nichts. Die Frist waechst je weitere Wurzel um 1 s, weil das Skript die
 * Stopps aller Baeume nacheinander abarbeitet.
 * Liefert ein Versprechen, das nach dem Ende erfuellt ist, nie ein abgelehntes.
 */
export function toeteAlle(kinder) {
  const lebend = kinder.filter((k) => k?.pid && k.exitCode === null && k.signalCode === null)
  if (lebend.length === 0) return Promise.resolve()
  if (process.platform !== "win32") {
    for (const kind of lebend) {
      try { process.kill(-kind.pid, "SIGKILL") } catch { /* Gruppe schon weg */ }
      kind.kill()
    }
    return Promise.resolve()
  }
  return new Promise((fertig) => {
    let ps
    try {
      ps = spawn("powershell", ["-NoProfile", "-NonInteractive", "-Command",
        // bisMs jetzt: die Kinder leben (Filter oben), Node haelt ihre Handles.
        baumSkript(lebend.map((k) => k.pid), { elternPid: process.pid, bisMs: Date.now() })],
        // Ausserhalb des Repos und ohne GIT_DIR (im Haken gesetzt): die
        // Lesemenge-Spur werte sonst jeden Satz mit Toetung als unbestimmt
        // (Fremdprozess im Repo). PowerShell liest kein Repo.
        { cwd: tmpdir(), env: ohneGit(), stdio: "ignore", windowsHide: true })
    } catch {
      // MO-210: CreateProcess kann im Speichermangel synchron scheitern, Node
      // wirft dann statt eines error-Ereignisses. Ohne diesen Fang lehnte das
      // Versprechen ab, niemand nahm es bis zum Exit-Callback ab, und der
      // Laeufer endete mit 1 ohne Ergebnis. Ein Fang beim Aufrufer griffe
      // nicht, der Wurf bleibt im Executor. Rueckfall wie bei einem jungen
      // Kind: nur die Wurzeln; einen Rest findet die Nachlese.
      for (const kind of lebend) {
        kind.kill()
        // Ein Enkel ausserhalb des Job-Objekts kann die geerbten Pipes offen
        // halten; ohne Freigabe kaeme close und damit das Ergebnis erst mit ihm.
        kind.stdout?.destroy()
        kind.stderr?.destroy()
      }
      fertig()
      return
    }
    // Haengt WMI oder PowerShell, darf die Frist nicht selbst haengen.
    const halt = setTimeout(() => { ps.kill(); ende() }, baumHaltMs(lebend.length))
    let fertigGemeldet = false
    function ende() {
      if (fertigGemeldet) return
      fertigGemeldet = true
      clearTimeout(halt)
      // Rueckfall fuer den Fall, dass das Skript eine Wurzel nicht traf.
      for (const kind of lebend) kind.kill()
      fertig()
    }
    ps.once("exit", ende)
    ps.once("error", ende)
  })
}

/** Die eigene Umgebung ohne GIT_*-Variablen. */
export const ohneGit = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k)))

/**
 * DER BAUM NACH IDENTITAET, NICHT NACH PID (MO-173). Unter Windows wird eine
 * PID nach dem Tod ihres Prozesses neu vergeben. Bis MO-173 merkte sich das
 * Skript nur PIDs und beendete deshalb fremde Prozesse aus anderen Laeufen:
 *   L1  eine Waise, deren tote Eltern-PID einer unserer Nachfahren erbte;
 *   L2  den neuen Traeger der PID eines schon erfassten Prozesses, samt Kindern
 *       (ab der zweiten Runde, je Runde 3 bis 5 s Prozessliste);
 *   L3  einen Prozess, der zwischen Prozessliste und Stop-Process die PID
 *       eines eben beendeten erbte;
 *   L4  den neuen Traeger der Wurzel-PID: PowerShell fragt erst rund 1 s nach
 *       dem Start, und endet die Wurzel vorher, gibt Node ihren Handle frei.
 *
 * Die Regel, je Prozess p mit Elternteil e:
 *   - Identitaet ist PID mit Startzeit in Millisekunden (UTC). Erfasst wird
 *     eine Identitaet, beendet nur ein Prozess mit genau dieser Identitaet.
 *   - Aufgenommen wird p, wenn e als erfasster Prozess bekannt ist, p am oder
 *     nach diesem e entstand (L1), p nicht nach dem Stopversuch an e entstand
 *     (ein spaeter Entstandener kann nicht sein Kind sein, er haengt an einem
 *     neuen Traeger, der schon wieder endete) und, falls gerade ein ANDERER
 *     Prozess die PID von e traegt, p vor diesem entstand. Sonst ist p sein
 *     Kind (L2). Eine echte Waise unseres inzwischen toten e bleibt so drin
 *     (MO-132). GRENZE: scheitert der Kill an e und e lebt weiter, bleiben
 *     dessen spaeter gestartete Kinder draussen; e ist unser eigenes Kind, ein
 *     Kill daran scheitert nur, wenn e gerade von selbst endet.
 *   - Die Wurzel gilt nur, wenn ihr Elternteil dieser Node-Prozess ist und sie
 *     vor `bisMs` entstand, dem Augenblick, in dem `toeteAlle` beschloss (L4). Bis
 *     dahin lebte die Wurzel sicher (Node haelt ihren Handle bis zum exit, und
 *     `toete` laeuft nur vor dem exit); ein Erbe ihrer PID entsteht erst nach
 *     ihrem Tod, also nach `bisMs`. GRENZE: ein Rueckstellen der Systemuhr
 *     zwischen Beschluss und Abfrage verschiebt diese Schranke.
 *   - Startzeiten kommen aus dem DMTF-Text von WMI mit dessen eigenem Versatz
 *     zu UTC (`MsDmtf`), nie aus einer Umrechnung lokaler Zeit: die waere in der
 *     doppelten Stunde der Zeitumstellung um 3600000 ms mehrdeutig.
 *     GRENZE: Get-WmiObject gibt es nur in Windows PowerShell 5.1, darum startet
 *     `toete` ausdruecklich `powershell` (Teil jedes Windows), nie `pwsh`; liefe
 *     das Skript unter pwsh 7, bliebe die Liste leer und nur die Wurzel stuerbe.
 *   - Vor dem Beenden holt `StoppeEcht` den Prozess frisch und haelt seinen
 *     Handle offen (`$q.Handle`). Solange ein Handle offen ist, vergibt Windows
 *     die PID nicht neu (.NET Framework der Windows PowerShell gibt einen ueber
 *     `Handle` geoeffneten Handle erst mit dem Objekt frei). Die Startzeit
 *     liest es danach aus derselben Quelle wie die Liste, also mit gleicher
 *     Aufloesung und gleicher Umrechnung. Das schliesst L3.
 *
 * `probe` ist der Testeingang: eine Liste je Runde mit `{ P, E, Ms }` statt
 * der Prozessliste, `probeUhr` die Uhrzeit des Stopversuchs je Runde (ohne
 * Angabe unbegrenzt), und statt zu beenden eine Zeile `STOP pid@ms`. Die Regel
 * selbst (`Waehle`) ist in beiden Formen derselbe Text; kindlauf.test haelt
 * das fest.
 */
const BAUM_KERN = [
  // DMTF: yyyyMMddHHmmss.ffffff gefolgt vom Versatz zu UTC in Minuten (+060).
  "function MsDmtf($s) {",
  "  if (-not $s -or $s.Length -lt 25) { return $null }",
  // Ein unlesbarer Text (WMI setzt fuer Unbekanntes Sternchen) heisst: keine
  // Startzeit, der Prozess faellt aus der Liste; ohne Identitaet kein Kill.
  "  try {",
  "    $t = [DateTime]::ParseExact($s.Substring(0, 21), 'yyyyMMddHHmmss.ffffff', [Globalization.CultureInfo]::InvariantCulture,",
  "      [Globalization.DateTimeStyles]'AssumeUniversal,AdjustToUniversal')",
  "    [int64]([DateTimeOffset]::new($t.AddMinutes(-[int]$s.Substring(21)), [TimeSpan]::Zero)).ToUnixTimeMilliseconds()",
  "  } catch { $null }",
  "}",
  "function Liste($filter) {",
  "  $roh = if ($filter) { Get-WmiObject Win32_Process -Filter $filter } else { Get-WmiObject Win32_Process }",
  "  @($roh | Where-Object { $_.CreationDate } | ForEach-Object {",
  "    [pscustomobject]@{ P = [int64]$_.ProcessId; E = [int64]$_.ParentProcessId; Ms = MsDmtf $_.CreationDate; Name = $_.Name; Cmd = $_.CommandLine } } | Where-Object { $null -ne $_.Ms })",
  "}",
  // MO-211: $wz ist die Wurzel, ueber die p erfasst wurde (fuer die Spur).
  "function Merke($p, $wz) {",
  "  $script:baum[\"$($p.P)|$($p.Ms)\"] = $true",
  "  if ($null -ne $wz) { $script:wurzelVon[\"$($p.P)|$($p.Ms)\"] = $wz }",
  "  if (-not $script:mss.ContainsKey($p.P)) { $script:mss[$p.P] = New-Object System.Collections.ArrayList }",
  "  [void]$script:mss[$p.P].Add($p.Ms)",
  "}",
  "function Waehle($alle) {",
  "  $jetzt = @{}",
  "  foreach ($p in $alle) { $jetzt[$p.P] = $p.Ms }",
  "  do {",
  "    $mehr = $false",
  "    foreach ($p in $alle) {",
  "      if ($script:baum.ContainsKey(\"$($p.P)|$($p.Ms)\")) { continue }",
  "      if ($p.Ms -lt $script:ab) { continue }",
  "      $l = $script:mss[$p.E]",
  "      if ($null -eq $l) { continue }",
  "      $kante = $false",
  // $ke: die juengste greifende Identitaet des Elternteils; ihre Wurzel erbt p.
  "      $ke = $null",
  "      foreach ($e in $l) { $g = $script:tot[\"$($p.E)|$e\"]; if ($p.Ms -ge $e -and ($null -eq $g -or $p.Ms -le $g)) { $kante = $true; if ($null -eq $ke -or $e -gt $ke) { $ke = $e } } }",
  "      if (-not $kante) { continue }",
  "      if ($jetzt.ContainsKey($p.E) -and -not $l.Contains($jetzt[$p.E]) -and $p.Ms -ge $jetzt[$p.E]) { continue }",
  "      Merke $p $script:wurzelVon[\"$($p.E)|$ke\"]",
  "      $mehr = $true",
  "    }",
  "  } while ($mehr)",
  "  @($alle | Where-Object { $script:baum.ContainsKey(\"$($_.P)|$($_.Ms)\") })",
  "}",
  "function StoppeEcht($p) {",
  "  $q = Get-Process -Id $p.P -ErrorAction SilentlyContinue",
  "  if (-not $q) { return }",
  "  try { $null = $q.Handle } catch { return }",
  "  $n = @(Liste \"ProcessId=$($p.P)\")[0]",
  "  if ($null -eq $n -or $n.Ms -ne $p.Ms) { return }",
  "  try { $q.Kill(); $true } catch { }",
  "}",
  // Die Spur darf den Abbruch nie verhindern: darum schluckt sie jeden Fehler
  // (Datei gesperrt, Pfad ein Ordner, Platte voll), und der Kill ist schon
  // geschehen, wenn sie schreibt. Ein bewusster stiller Rueckfall.
  // Parallele Laeufe teilen die Datei: Rotation und Anhaengen nur unter einem
  // benannten Mutex, mit Wartegrenze, damit die Spur den Abbruch nie aufhaelt.
  "function Spur($p) {",
  "  $m = $null; $frei = $false",
  "  try {",
  "    $m = New-Object System.Threading.Mutex($false, 'Local\\beneos-kindlauf-spur')",
  "    try { $frei = $m.WaitOne(2000) } catch [System.Threading.AbandonedMutexException] { $frei = $true }",
  "    if (-not $frei) { return }",
  "    $f = $script:spurDatei",
  "    if ((Test-Path -LiteralPath $f -PathType Leaf) -and (Get-Item -LiteralPath $f).Length -gt $script:spurGrenze) {",
  "      Remove-Item -LiteralPath \"$f.1\" -Force -ErrorAction SilentlyContinue",
  "      Move-Item -LiteralPath $f -Destination \"$f.1\" -Force",
  "    }",
  "    $cmd = ([string]$p.Cmd) -replace '\\s+', ' '",
  "    if ($cmd.Length -gt 120) { $cmd = $cmd.Substring(0, 120) }",
  "    $start = [DateTimeOffset]::FromUnixTimeMilliseconds($p.Ms).UtcDateTime.ToString('o')",
  "    $zeile = @([DateTime]::UtcNow.ToString('o'), $wurzelPid, $elternPid, $p.P, $start, (([string]$p.Name) -replace '\\s+', ' '), $cmd) -join \"`t\"",
  "    [IO.File]::AppendAllText($f, $zeile + \"`r`n\")",
  "  } catch { } finally {",
  "    if ($frei) { try { $m.ReleaseMutex() } catch { } }",
  "    if ($m) { $m.Dispose() }",
  "  }",
  "}",
].join("\n")

/**
 * DIE KILL-SPUR (MO-173, Auflage orch nach gitg). Jeder Prozess, den das
 * Skript wirklich beendet, bekommt eine Zeile in einer festen Datei: Zeit,
 * Wurzel-PID, Node-PID, beendete PID, deren Startzeit, Name und Kommandozeile
 * (120 Zeichen), getrennt durch Tabulatoren. Nie nach stdout oder stderr, sonst
 * aendern sich die Ausgaben der Saetze und die Vergleiche in Regression und
 * lesemenge. Anlass: eine Regression brach ohne Spur ab, und regression.mjs
 * zeigt bei gruenen Saetzen keine Kindausgabe; eine Toetung war unsichtbar.
 *
 * Der Ort folgt `BENEOS_KINDLAUF_SPUR`, sonst os.tmpdir(). `fahreKind` gibt den
 * aufgeloesten Pfad an jedes Kind weiter: dessen os.tmpdir() ist sein eigenes,
 * nach dem Lauf geraeumtes Temp (MO-132), die Spur ginge dort verloren.
 * Tests lenken die Datei ueber die Variable um.
 */
export const KILL_SPUR_NAME = "beneos-kindlauf-kills.log"
export const killSpurDatei = () => process.env.BENEOS_KINDLAUF_SPUR || join(tmpdir(), KILL_SPUR_NAME)
/**
 * Ab dieser Groesse wird die Spur vor dem Schreiben zu `.1` (eine alte `.1`
 * faellt weg): jeder Bankdurchlauf toetet absichtlich, ohne Grenze wuechse die
 * Datei unbegrenzt. 1 MB sind bei rund 300 Byte je Zeile gut 3000 Toetungen.
 */
export const KILL_SPUR_GRENZE = 1024 * 1024

/** Eine ganze Zahl fuer das Skript, sonst ein Fehler: nichts Fremdes gelangt hinein. */
const zahl = (wert, name) => {
  if (!Number.isSafeInteger(wert)) throw new TypeError(`${name} muss eine ganze Zahl sein, ist ${wert}`)
  return wert
}
/** Ein Text als PowerShell-Literal in einfachen Anfuehrungszeichen. */
// PowerShell liest auch die typografischen Apostrophe U+2018 bis U+201B als
// Ende des Literals; jeder wird verdoppelt wie der ASCII-Apostroph.
const PS_APOSTROPH = new RegExp("['\\u2018\\u2019\\u201A\\u201B]", "g")
const psText = (s) => `'${String(s).replace(PS_APOSTROPH, (c) => c + c)}'`

/**
 * Das PowerShell-Skript, das den Baum ab `wurzelPid` erfasst und beendet.
 * `wurzelPid` ist eine Zahl oder ein nicht leeres Feld von Zahlen (MO-211):
 * dann erfasst ein Skript alle Baeume. Eine Wurzel, die fehlt oder nicht
 * unser Kind ist, faellt heraus, die anderen gelten weiter. Der Vorfilter
 * `ab` ist die kleinste Startzeit der gueltigen Wurzeln; die Kante (L1)
 * prueft jeden Prozess gegen seinen eigenen Elternteil.
 * `elternPid` ist der Prozess, der die Wurzel gestartet hat, `bisMs` der
 * Augenblick des Beschlusses in `toeteAlle` (null: keine Zeitpruefung der Wurzel),
 * `probe` und `probeUhr` der Testeingang. Im Testmodus schreibt die Spur nur
 * in eine ausdruecklich genannte `spurDatei`, nie in die echte.
 */
export function baumSkript(wurzelPid, {
  elternPid = process.pid, bisMs = null, probe = null, probeUhr = [],
  spurDatei = probe ? null : killSpurDatei(), spurGrenze = KILL_SPUR_GRENZE,
} = {}) {
  const wurzeln = Array.isArray(wurzelPid) ? wurzelPid : [wurzelPid]
  if (wurzeln.length === 0) throw new TypeError("wurzelPid darf kein leeres Feld sein")
  const wurzelListe = wurzeln.map((w) => zahl(w, "wurzelPid")).join(", ")
  const modus = probe
    ? [
      `$runden = ${psText(JSON.stringify(probe))} | ConvertFrom-Json`,
      // Ohne @(): ConvertFrom-Json in 5.1 gibt ein Feld als EIN Objekt aus, @() schachtelte es.
      `$uhren = ${psText(JSON.stringify(probeUhr))} | ConvertFrom-Json`,
      "function Hole($r) { if ($r -ge $runden.Count) { return }",
      "  @($runden[$r] | ForEach-Object { [pscustomobject]@{ P = [int64]$_.P; E = [int64]$_.E; Ms = [int64]$_.Ms; Name = $_.Name; Cmd = $_.Cmd } }) }",
      "function Jetzt($r) { if ($r -lt $uhren.Count) { [int64]$uhren[$r] } else { [int64]::MaxValue } }",
      "function Stoppe($p) { \"STOP $($p.P)@$($p.Ms)\"; if ($script:spurDatei) { Spur $p } }",
    ]
    : ["function Hole($r) { Liste $null }",
      "function Jetzt($r) { [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }",
      "function Stoppe($p) { if (StoppeEcht $p) { Spur $p } }"]
  return [
    BAUM_KERN,
    ...modus,
    `$script:spurDatei = ${psText(spurDatei ?? "")}`,
    `$script:spurGrenze = ${zahl(spurGrenze, "spurGrenze")}`,
    `$wurzeln = @(${wurzelListe})`,
    `$elternPid = ${zahl(elternPid, "elternPid")}`,
    `$bisMs = ${bisMs === null ? -1 : zahl(bisMs, "bisMs")}`,
    "$script:baum = @{}",
    "$script:mss = @{}",
    "$script:tot = @{}",
    "$script:wurzelVon = @{}",
    // Vor der ersten Waehle die erste Wurzel: bei einer Wurzel wie bis MO-211.
    "$wurzelPid = $wurzeln[0]",
    "$alle = @(Hole 0)",
    "$script:ab = [int64]::MaxValue",
    "foreach ($wp in $wurzeln) {",
    "  $w = @($alle | Where-Object { $_.P -eq $wp })[0]",
    "  if ($null -eq $w -or $w.E -ne $elternPid -or ($bisMs -ge 0 -and $w.Ms -ge $bisMs)) { continue }",
    "  if ($w.Ms -lt $script:ab) { $script:ab = $w.Ms }",
    "  Merke $w $wp",
    "}",
    "if ($script:ab -eq [int64]::MaxValue) { exit }",
    "for ($runde = 0; $runde -lt 8; $runde++) {",
    "  if ($runde -gt 0) { $alle = @(Hole $runde); if ($alle.Count -eq 0) { break } }",
    "  $lebend = @(Waehle $alle)",
    "  if ($lebend.Count -eq 0) { break }",
    // Nach dem Stopversuch ist die Identitaet tot oder fremd: kein Kind entsteht spaeter an ihr.
    // Die Spur nennt die Wurzel, ueber die p erfasst wurde.
    "  foreach ($p in $lebend) { $wurzelPid = $script:wurzelVon[\"$($p.P)|$($p.Ms)\"]; Stoppe $p; $script:tot[\"$($p.P)|$($p.Ms)\"] = Jetzt $runde }",
    "}",
  ].join("\n")
}

/** Fuer kindlauf.test (MO-173): die Umrechnung eines DMTF-Texts, wie die Liste sie nutzt. */
export const msDmtfSkript = (s) => [BAUM_KERN, `MsDmtf ${psText(s)}`].join("\n")

/** Fuer kindlauf.test (MO-173, P7): ein Prozess als `pid eltern ms`, gelesen wie im Baum. */
export const listeSkript = (pid) => [BAUM_KERN,
  `Liste "ProcessId=${zahl(pid, "pid")}" | ForEach-Object { "$($_.P) $($_.E) $($_.Ms)" }`].join("\n")

/**
 * Fuer kindlauf.test (MO-173, P7 und Spur): beendet `pid` nur, wenn seine
 * Startzeit `ms` ist, und schreibt dann die Spur wie der Baum.
 */
export const stoppSkript = (pid, ms, { spurDatei = killSpurDatei(), spurGrenze = KILL_SPUR_GRENZE } = {}) => [BAUM_KERN,
  `$script:spurDatei = ${psText(String(spurDatei))}`,
  `$script:spurGrenze = ${zahl(spurGrenze, "spurGrenze")}`,
  `$wurzelPid = ${zahl(pid, "pid")}`,
  `$elternPid = ${process.pid}`,
  `$p = @(Liste "ProcessId=${zahl(pid, "pid")}")[0]`,
  `if ($null -eq $p) { $p = [pscustomobject]@{ P = [int64]${pid}; E = [int64]0; Ms = [int64]0 } }`,
  `$p.Ms = [int64]${zahl(ms, "ms")}`,
  "if (StoppeEcht $p) { Spur $p }"].join("\n")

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
 * SPEICHERWACHE (MO-198). Ein Sabotagelauf mit bis zu 32 Kopien kann ein
 * geteiltes Notebook so leerfahren, dass fremde Arbeit stirbt. Mit der Option
 * `speicherMb` steht ein Kind unter Wache: faellt `os.freemem()` unter diese
 * Schwelle, beendet der Takt es samt Baum. Liegt der Speicher schon beim
 * Aufruf darunter, startet es gar nicht. In beiden Faellen gilt: jeder weitere Aufruf mit
 * `speicherMb` startet gar nicht mehr (klebend, bis der Prozess endet). Ohne
 * `speicherMb` gilt nichts davon, auch nicht der klebende Zustand: Testprozesse
 * tragen keine Wache. Beim Laden des Moduls geschieht nichts; den Wert liest der
 * Laeufer einmal beim Start (`speicherSchwelle`) und reicht ihn weiter.
 * Eine Wache je Kind: `{ kind, schwelleMb, inToetung, speicherTot, baumTot }`.
 */
const WACHE = new Set()
let SPEICHER_AUS = null
let wachTakt = null
let wacheToetungen = 0
const WACHE_TAKT_MS = 2000
let messeFrei = freemem

function wacheTakt() {
  const frei = messeFrei()
  const faellig = []
  for (const w of WACHE) {
    // Ein Kind in Toetung fasst der Takt nicht noch einmal an.
    if (w.inToetung || frei >= w.schwelleMb * 1048576) continue
    if (!SPEICHER_AUS) SPEICHER_AUS = { frei, schwelleMb: w.schwelleMb }
    // Die Wurzel ist schon beendet, nur close steht aus (ein Enkel haelt
    // stdout offen): ihr Ergebnis gilt, die Wache markiert es nicht (K9 Befund 5).
    if (w.kind.exitCode !== null || w.kind.signalCode !== null) continue
    // Beide Marken vor dem Aufruf: toete endet unter Windows von aussen.
    w.inToetung = true
    w.speicherTot = true
    wacheToetungen += 1
    faellig.push(w)
  }
  // MO-211: erst sammeln, dann eine Baumtoetung fuer alle faelligen Kinder.
  if (faellig.length === 0) return
  const baumTot = toeteAlle(faellig.map((w) => w.kind))
  for (const w of faellig) w.baumTot = baumTot
}

/** Nur zum Lesen, fuer kindlauf.test (MO-198): Stand der Speicherwache. */
export const wacheStand = () => ({
  bewacht: WACHE.size, takt: wachTakt !== null, toetungen: wacheToetungen, aus: SPEICHER_AUS !== null,
})
/** Nur fuer kindlauf.test (MO-198): ein Takt sofort, damit W7 das Doppeltoeten ohne Uhr prueft. */
export const wacheTaktJetzt = () => wacheTakt()
/**
 * Nur fuer kindlauf.test (MO-198): ersetzt die Speichermessung, damit der
 * Takt-Weg (Speicher faellt erst waehrend eines Laufs) ohne echten Mangel
 * pruefbar ist. Null stellt `os.freemem` wieder her. Kein Laeufer ruft es.
 */
export function wacheMessungFuerTest(fn) { messeFrei = fn ?? freemem }
// Zaehler der Uhr (K9 Befund 6): wie oft sie feuerte und wie oft sie selbst
// toetete. Nur fuer Proben, kein Laeufer liest ihn.
let uhrFeuer = 0
let uhrToetungen = 0
export const uhrStand = () => ({ feuer: uhrFeuer, toetungen: uhrToetungen })

/**
 * Messung vor dem Start (K4a): Laeufe unter einem Takt (2 s) entgingen sonst
 * der Wache, weil der Takt mit der leeren Wache endet und neu beginnt. Vor dem
 * Spawn gemessen gibt es keinen Baum, der halb erfasst werden koennte.
 * @returns {boolean} true, wenn die Sperre jetzt (oder schon) gilt.
 */
function speicherGesperrt(schwelleMb) {
  if (SPEICHER_AUS) return true
  const frei = messeFrei()
  if (frei >= schwelleMb * 1048576) return false
  SPEICHER_AUS = { frei, schwelleMb }
  return true
}

function wacheAn(w) {
  WACHE.add(w)
  if (wachTakt) return
  wachTakt = setInterval(wacheTakt, WACHE_TAKT_MS)
  wachTakt.unref()
}

function wacheAb(w) {
  WACHE.delete(w)
  if (WACHE.size > 0 || !wachTakt) return
  clearInterval(wachTakt)
  wachTakt = null
}

/**
 * Ergebnis eines Aufrufs, der wegen Speichermangels nicht startet. Nur hier
 * und in `startSofort` steht `gestartet: false`: die Laeufer zaehlen solche
 * Aufrufe nicht als gemessene Laeufe (dauerZeile, MO-132), und erklaere sagt
 * "nicht gestartet".
 */
const speicherSofort = () => ({
  rc: 1, rot: new Set(), gruen: new Set(), doppelt: new Set(), ms: 0, signal: null,
  getoetet: true, grund: "SPEICHER", tempRest: null, stderr: [], ausgabe: [], gestartet: false,
})

/**
 * Ergebnis eines Aufrufs, dessen Kind gar nicht startet: synchron geworfen
 * (MO-210: Argumentpruefung von Node, CreateProcess im Speichermangel) oder
 * asynchron gemeldet (MO-214: Fehler mit `syscall` "spawn ...", etwa ENOENT
 * bei fehlendem Verzeichnis). `getoetet` traegt es wie `speicherSofort`: was
 * nie lief, ist nicht gemessen, und die Laeufer enden dann mit 2, nicht mit 1.
 */
const startSofort = (e) => ({
  rc: 1, rot: new Set(), gruen: new Set(), doppelt: new Set(), ms: 0, signal: null,
  getoetet: true, grund: typeof e?.code === "string" ? e.code : "START", tempRest: null,
  stderr: [maskiere(String(e?.message ?? e))], ausgabe: [], gestartet: false,
})

const gb = (bytes) => `${Number((bytes / 1073741824).toFixed(1))} GB`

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
 *   kindlauf        starts the sabotage runner itself, several times per run.
 *                   Measured on the notebook with parallel 4 and --zeitgrenze
 *                   400000: median 100.5 s, maximum 337.9 s over 130 runs
 *                   (stre-T-1147, job 20261218-164158-e91c); 120 s would kill
 *                   most of them.
 * Without `--zeitgrenze` the sabotage runs of a set keep the same limit, they
 * do the same work as its base run. Read only through `grundGrenze` and
 * `laufGrenze`.
 */
const GRENZE_SATZ = Object.freeze({ doppelwache: 1500000, vorpush: 600000, betreffkennung: 600000, lesemenge: 600000, kindlauf: 600000 })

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

/**
 * Raw value of `--parallel` as the number of sabotage copies run at once:
 * null (option absent) gives the default 4, otherwise a whole number from 1
 * to 32 (MO-196, orch E2). Anything else is a RangeError naming the option,
 * so the runner stops before it creates a single copy.
 */
export function parallelZahl(roh) {
  if (roh === null) return 4
  const n = GANZZAHL.test(String(roh)) ? Number(roh) : NaN
  if (!Number.isInteger(n) || n < 1 || n > 32) throw new RangeError(`--parallel needs a whole number from 1 to 32, got "${roh}"`)
  return n
}

/**
 * Raw value of `--heapgrenze` as megabytes for --max-old-space-size: null
 * (option absent) gives null, meaning no limit and an unchanged environment;
 * otherwise whole megabytes from 64 to HEAP_HOECHST (MO-196, orch E3).
 */
export function heapgrenze(roh) {
  if (roh === null) return null
  const mb = GANZZAHL.test(String(roh)) ? Number(roh) : NaN
  if (!Number.isInteger(mb) || mb < 64 || mb > HEAP_HOECHST) throw new RangeError(`--heapgrenze needs whole megabytes from 64 to ${HEAP_HOECHST}, got "${roh}"`)
  return mb
}

/**
 * Raw value of BENEOS_SPEICHER_MIN_MB as the free-memory threshold in
 * megabytes for the memory guard (MO-198): null (variable absent) gives 3072,
 * otherwise whole megabytes from 1 to 9999999 (the GANZZAHL form). Anything
 * else is a RangeError, so the runner stops with 64 before it creates a copy.
 */
export function speicherSchwelle(roh) {
  if (roh === null) return 3072
  if (!GANZZAHL.test(String(roh))) throw new RangeError(`BENEOS_SPEICHER_MIN_MB needs whole megabytes from 1 to 9999999, got "${roh}"`)
  return Number(roh)
}

// Rohtext statt Number(): Number nimmt auch 0x40, 1e3, "4." und 1e21, und
// node lehnt --max-old-space-size=1e+21 erst im Kind ab (Kalt-Review MO-196).
const GANZZAHL = /^[1-9][0-9]{0,6}$/
const HEAP_HOECHST = 1048576

export const ROT_PRAEFIXE = ["  ROT  "]
export const OK_PRAEFIXE = ["  ok   "]
const STDERR_ZEILEN = 12
const HEAP_ZEILE = "heap out of memory"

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
 * Die erste Zeile mit `heap out of memory` bleibt immer stehen (MO-196): sie
 * ist die einzige Spur, dass ein Satz an der Heapgrenze starb, und V8 schreibt
 * danach einen langen nativen Stapel, der sie sonst aus dem Ende schiebt.
 * Nur eine, damit viele sterbende Enkel die Kappung nicht aufheben.
 */
export function kappe(zeilen) {
  if (zeilen.length <= STDERR_ZEILEN) return zeilen
  const ende = zeilen.length - (STDERR_ZEILEN - 2)
  const heap = zeilen.slice(2, ende).filter((z) => z.includes(HEAP_ZEILE)).slice(0, 1)
  return [...zeilen.slice(0, 2), ...heap, ...zeilen.slice(ende)]
}

/**
 * Umgebung eines Kindes ohne das eigene Temp: `basis` (im Lauf process.env),
 * die Kill-Spur des Laeufers, darueber `env`. Mit `heapMb` haengt sie
 * `--max-old-space-size` hinten an NODE_OPTIONS an, nie ueberschrieben
 * (MO-196); ohne bleibt NODE_OPTIONS Byte fuer Byte, wie es kam, auch wenn
 * es fehlt. Eigene Funktion, weil die Lesespur des Hakens jedes execFile
 * wickelt und dabei NODE_OPTIONS ergaenzt: was im Kind ankommt, sagt dort
 * nichts ueber diese Zeilen. Unter Windows ist der Name ohne Gross- und
 * Kleinschreibung: steht dort `Node_Options`, wird daran angehaengt und unter
 * NODE_OPTIONS geschrieben, sonst behielte node nur einen der beiden.
 */
export function kindUmgebung(basis, env, heapMb) {
  const umgebung = { ...basis, BENEOS_KINDLAUF_SPUR: killSpurDatei(), ...(env ?? {}) }
  if (heapMb == null) return umgebung
  const namen = Object.keys(umgebung).filter((n) => n.toUpperCase() === "NODE_OPTIONS")
  const vorher = namen.map((n) => umgebung[n]).filter(Boolean).join(" ")
  for (const n of namen) delete umgebung[n]
  umgebung.NODE_OPTIONS = `${vorher} --max-old-space-size=${heapMb}`.trim()
  return umgebung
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
 * @param {number|null} [heapMb] Heapgrenze in MB (MO-196). Wird als
 *   `--max-old-space-size` hinten an das NODE_OPTIONS des Kindes angehaengt,
 *   nie ueberschrieben: so erben sie die Enkel, und eine Lesespur vorne
 *   (`--import=...lesespur.mjs`) bleibt stehen. Hinten gewinnt sie auch gegen
 *   eine Grenze von aussen. Null laesst die Umgebung unveraendert.
 * @param {number|null} [speicherMb] Speicherwache in MB (MO-198). Null heisst
 *   keine Wache. Sonst wird das Kind samt Baum beendet, sobald weniger frei
 *   ist, und nach der ersten solchen Toetung startet kein Aufruf mit Wache
 *   mehr (sofortiges Ergebnis mit `grund: "SPEICHER"`).
 * @returns {Promise<{rc:number, rot:Set<string>, gruen:Set<string>,
 *   doppelt:Set<string>, ms:number, signal:string|null, getoetet:boolean,
 *   grund:string|null, tempRest:string|null, stderr:string[], ausgabe:string[]}>}
 */
export function fahreKind(verzeichnis, datei, {
  zeitgrenze = ZEITGRENZE_MS, kinder = null, puffer = 16 * 1024 * 1024,
  rotPraefixe = ROT_PRAEFIXE, okPraefixe = OK_PRAEFIXE, args = [], env = null, heapMb = null,
  speicherMb = null,
} = {}) {
  if (speicherMb != null && speicherGesperrt(speicherMb)) return Promise.resolve(speicherSofort())
  const umgebung = kindUmgebung(process.env, env, heapMb)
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
    // Toetung an der Zeitgrenze oder durch die Speicherwache, nie beides.
    const w = { kind: null, schwelleMb: speicherMb, inToetung: false, speicherTot: false, baumTot: null }
    sichereSignale()
    let kind
    // Der Aufruf behaelt seine Einrueckung: die Anker der Sabotagen im Satz
    // kindlauf greifen auf Zeilen darin (MO-210).
    try {
    kind = execFile(process.execPath, ["--no-warnings", datei, ...args],
      { cwd: verzeichnis, maxBuffer: puffer, detached: process.platform !== "win32",
        env: { ...umgebung, TEMP: eigen, TMP: eigen, TMPDIR: eigen } },
      async (fehler, stdout, stderr) => {
        // Die Dauer endet mit dem Kind, nicht mit dem Aufraeumen danach.
        const ms = Date.now() - t0
        clearTimeout(uhr)
        kinder?.delete(kind)
        LEBENDE.delete(kind)
        wacheAb(w)
        // Erst wenn der Baum tot ist, gibt das Temp nach.
        if (w.baumTot) await w.baumTot
        const tempRest = raeume(eigen)
        if (tempRest) console.log(`REST nicht abgeraeumt: ${eigen} (${tempRest})`)
        // MO-214: EACCES, EAGAIN, EMFILE, ENFILE und ENOENT wirft spawn nicht,
        // es meldet sie hierher. Das Kind lief nie, wie im synchronen Fall.
        if (String(fehler?.syscall ?? "").startsWith("spawn")) {
          ok({ ...startSofort(fehler), tempRest })
          return
        }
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
        // druckte, ist kein Ergebnis. Die Speicherwache beendet unter Windows
        // von aussen (PowerShell), dort traegt nur ihre eigene Marke (MO-198).
        const getoetet = Boolean(abgelaufen || w.speicherTot || fehler?.killed || kind.killed)
        const signal = fehler?.signal ?? kind.signalCode ?? null
        // Ein Textcode (ERR_CHILD_PROCESS_STDIO_MAXBUFFER) nennt den Grund, den
        // stderr dann nicht traegt. Startfehler wie ENOENT enden schon oben.
        const grund = w.speicherTot ? "SPEICHER" : typeof fehler?.code === "string" ? fehler.code : null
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
    } catch (e) {
      // MO-210: wirft der Start synchron (Argumentpruefung von Node,
      // CreateProcess im Speichermangel), lehnte das Versprechen sonst ab, und
      // Temp samt Marke blieben liegen. Uhr, Wache, kinder und LEBENDE kommen
      // erst nach dem Start dazu, hier ist nur das Temp abzuraeumen.
      // Eigener Name: S3266 ankert auf die Zeile des Normalwegs.
      const startRest = raeume(eigen)
      if (startRest) console.log(`REST nicht abgeraeumt: ${eigen} (${startRest})`)
      ok({ ...startSofort(e), tempRest: startRest })
      return
    }
    kinder?.add(kind)
    LEBENDE.add(kind)
    w.kind = kind
    if (speicherMb != null) wacheAn(w)
    const uhr = setTimeout(() => {
      uhrFeuer += 1
      if (w.inToetung) return
      w.inToetung = true
      abgelaufen = true
      uhrToetungen += 1
      w.baumTot = toete(kind, { alterMs: Date.now() - t0 })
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
    // MO-210: das Kind startete nie, eine Dauer oder ein Signal gibt es nicht.
    if (r.gestartet === false && r.grund !== "SPEICHER") return `nicht gestartet (${r.grund})`
    if (r.grund === "SPEICHER" && SPEICHER_AUS) {
      const speicher = `Speicher: ${gb(SPEICHER_AUS.frei)} frei unter ${gb(SPEICHER_AUS.schwelleMb * 1048576)}`
      if (r.gestartet === false) return `nicht gestartet (${speicher})`
      return `getoetet (${speicher}) nach ${dauer}, ${sig}`
    }
    if (r.grund) return `getoetet (${r.grund}) nach ${dauer}, ${sig}`
    return `Zeitgrenze ${zeitgrenze} ms nach ${dauer}, ${sig}`
  }
  const err = r.stderr.length ? `, stderr: ${r.stderr.join(" | ")}` : ", stderr leer"
  const grund = r.grund ? ` (${r.grund})` : ""
  return `rc ${r.rc}${grund} nach ${dauer}${err}`
}
