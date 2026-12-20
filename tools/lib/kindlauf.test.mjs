/**
 * EIN SATZPROZESS, DER OHNE ROTE PROBE ENDET, ERKLAERT SICH (stre-T-126).
 *
 * Der Sabotagelaeufer setzte `rc: fehler.code ?? 1` und verwarf stderr. Ein
 * echter Absturz und eine Toetung an der Zeitgrenze sahen damit gleich aus:
 * "rc 1 ohne rote Probe". Gemeldet von work-stre-2 an einem Volllauf auf
 * einem Baum mitten im Merge; nachgestellt in 17 Vollaeufen und 24-fach
 * parallel nicht. Der Lauf dauerte 76,2 s, eine Zeitgrenze war es nicht. Seitdem
 * schreibt `tools/lib/kindlauf.mjs` mit, was der Prozess gesagt hat, und ordnet
 * jeden Ausgang in genau eine von vier Arten ein.
 *
 * Der Satz faehrt echte Kindprozesse aus Wegwerfskripten im Temp-Verzeichnis.
 *
 * Lauf:  node tools/lib/kindlauf.test.mjs
 */

import { mkdtempSync, writeFileSync, rmSync, readFileSync, existsSync, mkdirSync, readdirSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, dirname, basename } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { execFile, spawnSync } from "node:child_process"
import { pruefstand } from "./foundry-attrappe.mjs"

const p = pruefstand("kindlauf: jeder Ausgang eines Satzprozesses hat genau eine Art")

let baustein = null
try { baustein = await import("./kindlauf.mjs") } catch (_) { /* rot unten */ }
p.gleich("tools/lib/kindlauf.mjs liefert fahreKind", typeof baustein?.fahreKind, "function")
p.gleich("tools/lib/kindlauf.mjs liefert einordnen", typeof baustein?.einordnen, "function")

const ordner = mkdtempSync(join(tmpdir(), "kindlauf-"))
const skript = (name, text) => { writeFileSync(join(ordner, name), text); return name }
// Die Kill-Spur dieses Laufs (MO-173) geht in den Wegwerf-Ordner, nie in die
// echte Datei des Benutzers oder eines aeusseren Laeufers; zurueck im finally.
const SPUR_VORHER = process.env.BENEOS_KINDLAUF_SPUR
const SPUR_GESAMT = join(ordner, "spur-gesamt.log")
process.env.BENEOS_KINDLAUF_SPUR = SPUR_GESAMT

const SAUBER = skript("sauber.mjs", 'console.log("  ok   eins")\nconsole.log("  ok   zwei")\n')
const ROT = skript("rot.mjs", 'console.log("  ok   eins")\nconsole.log("  ROT  zwei")\nprocess.exit(1)\n')
// Zwanzig Warnzeilen VOR dem Absturz, wie ein Satz mit Modulwarnungen: der
// Fehler steht unten und muss die Kappung auf zwoelf Zeilen ueberleben.
const ABSTURZ = skript("absturz.mjs",
  'console.log("  ok   eins")\nfor (let i = 1; i <= 20; i++) console.error("Warnung " + i)\n' +
  'throw new Error("Pruefsatz stuerzt ab mit pk_kindlauf_attrappe_0123456789")\n')
const FLUT = skript("flut.mjs", 'console.log("  ROT  frueh")\nconsole.log("x".repeat(100000))\n')
const HAENGT = skript("haengt.mjs", 'console.log("  ok   eins")\nsetInterval(() => {}, 1000)\n')
const CODE3 = skript("code3.mjs", 'console.log("  ok   eins")\nprocess.exit(3)\n')
// MO-132: ein Kind legt unter os.tmpdir() einen Ordner an und raeumt ihn nie
// selbst ab, wie ein Satz, der an der Frist getoetet wird, bevor sein
// exit-Handler laeuft. Den Bericht schreibt es in eine Datei, nicht nach
// stdout: was ein getoetetes Kind noch druckte, ist kein Ergebnis.
const TEMPKIND = (ende) => 'import { mkdtempSync, writeFileSync, existsSync } from "node:fs"\n' +
  'import { tmpdir } from "node:os"\nimport { join } from "node:path"\n' +
  'const d = mkdtempSync(join(tmpdir(), "probe-"))\nwriteFileSync(join(d, "inhalt.txt"), "x")\n' +
  'writeFileSync(process.argv[2], JSON.stringify({ d, tmp: tmpdir(), TEMP: process.env.TEMP ?? null, TMP: process.env.TMP ?? null,\n' +
  '  TMPDIR: process.env.TMPDIR ?? null, SPUR: process.env.BENEOS_KINDLAUF_SPUR ?? null, marke: existsSync(tmpdir() + ".besitzer") }))\n' + ende
const TEMPHAENGT = skript("temphaengt.mjs", TEMPKIND("setInterval(() => {}, 1000)\n"))
const TEMPSAUBER = skript("tempsauber.mjs", TEMPKIND('console.log("  ok   eins")\n'))
// Ein Halter wie im echten Fall (Kalt-Review MO-132): das Kind startet eine
// Shell, die Shell ein natives Programm. Stirbt das Kind, stirbt die Shell mit
// ihm (Job-Objekt von libuv), das Programm lebt als Waise weiter und haelt das
// Kind-Temp als Arbeitsverzeichnis. Ein Node-Enkel taugt dafuer nicht: er
// stirbt ueber das Job-Objekt mit, die Probe waere auch ohne Baumkill gruen.
// Das Zeichen traegt die PID dieses Laufs (stre-T-1147): unter PARALLEL 4 laufen
// mehrere Kopien des Satzes zugleich, und ein festes Zeichen liess jeden Lauf die
// Halter der anderen als eigene zaehlen und beenden. Gezeigt mit fremden
// `ping -w 1327` neben einem Lauf: "der Halter lebt nach der Frist nicht mehr" rot.
// Die PID allein als Frist von ping: 1327 davor sprengte bei siebenstelliger PID
// den Wertebereich von -w (DWORD), und ohne Halter waere die Probe stumpf.
const HALTER_ZEICHEN = `-n 40 -w ${process.pid}`
const ENKEL = skript("enkel.mjs", 'import { spawn } from "node:child_process"\nimport { writeFileSync } from "node:fs"\nimport { tmpdir } from "node:os"\n' +
  `const e = spawn("cmd.exe", ["/c", "ping ${HALTER_ZEICHEN} 127.0.0.1"], { cwd: tmpdir(), stdio: "ignore",\n` +
  '  env: Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k))) })\n' +
  'writeFileSync(process.argv[2], JSON.stringify({ shell: e.pid, tmp: tmpdir() }))\nsetInterval(() => {}, 1000)\n')
// PIDs lebender Halter dieser Probe, erkannt an ihrer Kommandozeile. Das
// Leerzeichen nach dem Zeichen trennt `-w 1234` von `-w 12345`.
const halter = () => String(spawnSync("powershell", ["-NoProfile", "-NonInteractive", "-Command",
  `Get-CimInstance Win32_Process -Filter "Name='PING.EXE'" | Where-Object { $_.CommandLine -like '*${HALTER_ZEICHEN} *' } | ForEach-Object { $_.ProcessId }`],
  { cwd: tmpdir(), env: baustein?.ohneGit?.() ?? process.env, encoding: "utf8", windowsHide: true }).stdout).split(/\s+/).filter(Boolean).map(Number)

const fahre = (datei, zeitgrenze) => baustein
  ? baustein.fahreKind(ordner, datei, zeitgrenze ? { zeitgrenze } : {})
  : Promise.resolve(null)
const art = (r) => (baustein && r ? baustein.einordnen(r) : null)

try {
  // ------------------------------------------------------------------ sauber
  p.abschnitt("ein sauberer Lauf")
  const s = await fahre(SAUBER)
  p.gleich("sauber: rc 0", s?.rc, 0)
  p.gleich("sauber: Art sauber", art(s), "sauber")
  p.gleich("sauber: zwei gruene Proben", s?.gruen?.size, 2)
  p.gleich("sauber: nicht getoetet", s?.getoetet, false)

  // ----------------------------------------------------------------- rot
  p.abschnitt("ein Lauf mit roter Probe")
  const r = await fahre(ROT)
  p.gleich("rot: rc 1", r?.rc, 1)
  p.gleich("rot: Art rot", art(r), "rot")
  p.gleich("rot: die rote Probe ist benannt", r?.rot?.has("zwei"), true)

  // ------------------------------------------------------------- absturz
  p.abschnitt("ein Absturz ohne rote Probe")
  const a = await fahre(ABSTURZ)
  p.gleich("Absturz: rc ungleich 0", typeof a?.rc === "number" && a.rc !== 0, true)
  p.gleich("Absturz: Art absturz", art(a), "absturz")
  p.gleich("Absturz: nicht getoetet", a?.getoetet, false)
  p.gleich("Absturz: stderr nennt den Fehler", (a?.stderr ?? []).some((z) => z.includes("Pruefsatz stuerzt ab")), true)
  p.gleich("Absturz: der Schluessel in stderr ist maskiert",
    (a?.stderr ?? []).some((z) => z.includes("pk_kindlauf_attrappe")), false)
  p.gleich("Absturz: die Maske laesst eine Spur stehen", (a?.stderr ?? []).some((z) => z.includes("<KEY>")), true)
  p.gleich("Absturz: genau zwoelf stderr-Zeilen", a?.stderr?.length, 12)
  p.gleich("Absturz: der Kopf bleibt (Warnung 1)", a?.stderr?.[0], "Warnung 1")
  p.gleich("Absturz: der Fehler am Ende ueberlebt die Kappung",
    (a?.stderr ?? []).some((z) => z.includes("Error: Pruefsatz stuerzt ab")), true)

  // Node toetet auch bei Ausgabe ueber maxBuffer, dann ohne fehler.killed.
  p.abschnitt("eine Toetung wegen Ausgabeflut")
  const f = baustein ? await baustein.fahreKind(ordner, FLUT, { puffer: 1000 }) : null
  p.gleich("Flut: getoetet", f?.getoetet, true)
  p.gleich("Flut: Art zeitgrenze, nicht rot", art(f), "zeitgrenze")
  p.gleich("Flut: die Erklaerung nennt den Grund",
    String(baustein?.erklaere?.(f ?? {}) ?? "").includes("ERR_CHILD_PROCESS_STDIO_MAXBUFFER"), true)
  // MO-214: die Flut traegt kein syscall, der Startfehler-Zweig darf sie nicht greifen.
  p.gleich("F4 Flut: erklaere nennt eine Toetung, nicht nicht gestartet",
    String(baustein?.erklaere?.(f ?? {}) ?? "").startsWith("getoetet (ERR_CHILD_PROCESS_STDIO_MAXBUFFER)") && f?.gestartet !== false, true)

  // MO-214: ein fehlendes Verzeichnis meldet Node asynchron (ENOENT mit syscall
  // spawn). Das Kind lief nie, also gilt dasselbe wie beim synchronen
  // Startfehler (W21). Bewusst umgekehrt gegen stre-T-126 (9f17b48e), das hier
  // "Art absturz" festhielt.
  p.abschnitt("ein Startfehler")
  const n = baustein ? await baustein.fahreKind(join(ordner, "gibtsnicht"), SAUBER) : null
  p.gleich("S1 Startfehler (fehlendes Verzeichnis): nicht gestartet, getoetet, Grund ist ein E-Code",
    JSON.stringify({ gestartet: n?.gestartet, getoetet: n?.getoetet, code: /^E[A-Z]+$/.test(String(n?.grund ?? "")) }),
    JSON.stringify({ gestartet: false, getoetet: true, code: true }))
  p.gleich("S2 Startfehler: Art zeitgrenze wie jeder nicht gestartete Aufruf", art(n), "zeitgrenze")
  p.gleich("S3 Startfehler: erklaere sagt nicht gestartet mit dem Code",
    /^nicht gestartet \(E[A-Z]+\)$/.test(String(baustein?.erklaere?.(n ?? { stderr: [] }) ?? "")), true)
  // Gegenwert zu S3: ein echter Absturz mit Textcode bleibt ein rc mit Code.
  p.gleich("E1 erklaere: ein Absturz mit Textcode nennt rc und Code",
    String(baustein?.erklaere?.({ rc: 1, grund: "EXYZ", getoetet: false, stderr: [], ms: 0 }) ?? "").startsWith("rc 1 (EXYZ)"), true)

  p.abschnitt("die Maske")
  const m = baustein?.maskiere ?? (() => "")
  p.gleich("Maske: Schluessel ohne pk_ nach Raumbuchstaben",
    m("https://tor.example/a/AbCdEfGh12345678_-x/k/bild.webp"), "https://tor.example/a/<KEY>/k/bild.webp")
  p.gleich("Maske: ein kurzes Pfadstueck bleibt", m("modules/x/a/kurz/b.webp"), "modules/x/a/kurz/b.webp")
  p.gleich("Maske: pk_ in Text", m("Probe pk_abcd1234 rot"), "Probe <KEY> rot")

  // Der Code des Prozesses kommt unveraendert durch, nicht pauschal als 1.
  const c3 = await fahre(CODE3)
  p.gleich("Code 3: rc 3", c3?.rc, 3)
  p.gleich("Code 3: Art absturz", art(c3), "absturz")
  p.gleich("Code 3: die Erklaerung nennt rc 3", String(baustein?.erklaere?.(c3 ?? { stderr: [] }) ?? "").startsWith("rc 3 "), true)

  // ---------------------------------------------------------- zeitgrenze
  p.abschnitt("eine Toetung an der Zeitgrenze")
  const h = await fahre(HAENGT, 300)
  p.gleich("Zeitgrenze: getoetet", h?.getoetet, true)
  p.gleich("Zeitgrenze: Art zeitgrenze", art(h), "zeitgrenze")
  // Kein Signal-Vergleich: unter Windows liefert ein getoeteter Prozess
  // gemessen auch `signal: null` (Laeufer mit --zeitgrenze 1, 17.11.2026).
  // Das Merkmal ist `killed`, nicht das Signal.
  p.gleich("Zeitgrenze: die Erklaerung nennt die Grenze",
    String(baustein?.erklaere?.(h ?? {}, 300) ?? "").includes("Zeitgrenze 300 ms"), true)
  p.gleich("Zeitgrenze: die Dauer ist gemessen", typeof h?.ms === "number" && h.ms >= 300, true)

  // Gegenwert: dieselbe Zeitgrenze toetet einen sauberen Lauf nicht.
  const s2 = await fahre(SAUBER, 30000)
  p.gleich("Zeitgrenze nicht erreicht: Art sauber", art(s2), "sauber")

  // --------------------------------------------------- temp (MO-132)
  // Unter Windows ist die Toetung an der Frist TerminateProcess: kein
  // exit-Handler des Kindes laeuft. Aufraeumen muss also fahreKind.
  p.abschnitt("das Temp eines Satzlaufs (MO-132)")
  const bericht = (name) => {
    const f = join(ordner, name)
    try { return JSON.parse(readFileSync(f, "utf8")) } catch { return null }
  }
  const tk = await (baustein ? baustein.fahreKind(ordner, TEMPHAENGT, { zeitgrenze: 6000, args: [join(ordner, "temphaengt.json")] }) : null)
  const bh = bericht("temphaengt.json")
  p.gleich("Temp: das haengende Kind lief und schrieb seinen Bericht", bh !== null, true)
  p.gleich("Temp: das haengende Kind wurde an der Frist getoetet", tk?.getoetet, true)
  p.gleich("Temp: getoetetes Kind, sein Ordner unter os.tmpdir() liegt danach nicht mehr da", bh ? existsSync(bh.d) : null, false)
  p.gleich("Temp: das Kind bekam ein eigenes Temp kindlauf-temp-* unter dem Temp des Laeufers",
    bh ? dirname(bh.tmp) === tmpdir() && basename(bh.tmp).startsWith("kindlauf-temp-") : null, true)
  p.gleich("Temp: TEMP, TMP und TMPDIR zeigen auf dasselbe eigene Temp",
    bh ? bh.TEMP === bh.tmp && bh.TMP === bh.tmp && bh.TMPDIR === bh.tmp : null, true)
  p.gleich("Spur: das Kind bekommt den Spurpfad des Laeufers, nicht einen unter seinem eigenen Temp (MO-173)",
    bh?.SPUR, SPUR_GESAMT)
  p.gleich("Temp: das eigene Temp traegt waehrend des Laufs eine Besitzermarke", bh?.marke, true)
  p.gleich("Temp: nach dem Lauf sind Temp und Marke weg",
    bh ? !existsSync(bh.tmp) && !existsSync(`${bh.tmp}.besitzer`) : null, true)
  if (bh && existsSync(bh.d)) rmSync(bh.d, { recursive: true, force: true })
  // Gegenwert: auch ein sauber endendes Kind, das nicht aufraeumt, laesst nichts liegen.
  const ts = await (baustein ? baustein.fahreKind(ordner, TEMPSAUBER, { args: [join(ordner, "tempsauber.json")] }) : null)
  const bs = bericht("tempsauber.json")
  p.gleich("Temp: sauberes Kind endet sauber", ts && art(ts), "sauber")
  p.gleich("Temp: sauberes Kind, sein Ordner liegt danach nicht mehr da", bs ? existsSync(bs.d) : null, false)
  if (bs && existsSync(bs.d)) rmSync(bs.d, { recursive: true, force: true })
  // Die Frist beendet den ganzen Baum: der Halter lebt danach nicht mehr, und
  // das Temp, das er als Arbeitsverzeichnis hielt, ist samt Marke abgeraeumt.
  // Nur unter Windows: dort entsteht die Waise, unter POSIX endet die Gruppe.
  if (process.platform === "win32") {
    const vorher = halter()
    const te = await (baustein ? baustein.fahreKind(ordner, ENKEL, { zeitgrenze: 6000, args: [join(ordner, "enkel.json")] }) : null)
    const be = bericht("enkel.json")
    const uebrig = halter().filter((h) => !vorher.includes(h))
    p.gleich("Baum: das Kind startete seine Shell", Number.isInteger(be?.shell), true)
    p.gleich("Baum: das Kind wurde an der Frist getoetet", te?.getoetet, true)
    p.gleich("Baum: der Halter lebt nach der Frist nicht mehr", uebrig.length, 0)
    p.gleich("Baum: die Kill-Spur des Laeufers nennt den beendeten Halter PING.EXE (MO-173)",
      (existsSync(SPUR_GESAMT) ? readFileSync(SPUR_GESAMT, "utf8") : "").split(/\r?\n/)
        .some((z) => /^PING\.EXE$/i.test(z.split("\t")[5] ?? "")), true)
    p.gleich("Baum: das Temp, in dem der Halter stand, ist samt Marke abgeraeumt",
      be ? existsSync(be.tmp) || existsSync(`${be.tmp}.besitzer`) : null, false)
    for (const h of uebrig) { try { process.kill(h) } catch { /* schon weg */ } }
  }

  // MO-173: Der Baum kannte nur PIDs. Unter Windows wird eine PID nach dem Tod
  // ihres Prozesses neu vergeben, und das alte Skript beendete dann fremde Prozesse:
  // eine Waise, deren tote Eltern-PID einer unserer Nachfahren erbte (L1),
  // den neuen Traeger der PID eines erfassten Prozesses samt Kindern (L2), und
  // den neuen Traeger der PID einer schon beendeten Wurzel (L4). Die Proben
  // fahren die echte Regel aus dem Skript ueber dessen Testeingang (`probe`):
  // eine Liste je Runde statt der Prozessliste, eine Zeile `STOP pid@ms` statt
  // des Kills. Nur Windows, wie `baumSkript` selbst.
  if (process.platform === "win32") {
    p.abschnitt("Baum nach Identitaet, nicht nach PID (MO-173)")
    const ps = (skript) => spawnSync("powershell", ["-NoProfile", "-NonInteractive", "-Command", skript],
      { cwd: tmpdir(), env: baustein?.ohneGit?.() ?? process.env, encoding: "utf8", windowsHide: true })
    const pr = (P, E, Ms) => ({ P, E, Ms })
    // Die Wurzel R: PID 10, Elternteil 100 (steht fuer process.pid), entstanden bei 1000.
    const R = pr(10, 100, 1000)

    // MO-211: ein Skript fuer mehrere Wurzeln, damit ein Takt alle faelligen
    // Kinder mit genau einer PowerShell beendet. Am alten Stand nimmt baumSkript
    // nur eine Zahl; ein Feld wirft dort TypeError. Der Helfer faengt den Wurf
    // und liefert "wirft <Name>", statt den Satz abzubrechen. Die Proben stehen
    // vor P1 (Kalt-Review MO-211 B1): bricht eine Sabotage den Aufruf mit einer
    // Zahl, endet der Satz in P1, und M6 muss vorher rot gemeldet sein.
    const waehleViele = (wurzeln, runden, { eltern = 100, spurDatei } = {}) => {
      if (typeof baustein?.baumSkript !== "function") return "kein baumSkript"
      let text
      try { text = baustein.baumSkript(wurzeln, { elternPid: eltern, probe: runden, ...(spurDatei ? { spurDatei } : {}) }) }
      catch (e) { return `wirft ${e?.name ?? e}` }
      const r = ps(text)
      if (r.status !== 0) return `rc ${r.status}: ${String(r.stderr).trim().split("\n")[0]}`
      const stops = String(r.stdout).split(/\r?\n/).filter((z) => z.startsWith("STOP ")).map((z) => z.slice(5).trim())
      return [...new Set(stops)].sort().join(" ")
    }
    // Zweite Wurzel S: PID 11, unser Elternteil, entstanden bei 1100.
    const S = pr(11, 100, 1100)
    const m1Spur = join(ordner, "m1-spur.log")
    p.gleich("M1 zwei Wurzeln mit je Kind und Enkel: beide Baeume samt Wurzeln gestoppt",
      waehleViele([10, 11], [[R, pr(20, 10, 1010), pr(21, 20, 1012), S, pr(30, 11, 1110), pr(31, 30, 1112)]], { spurDatei: m1Spur }),
      "10@1000 11@1100 20@1010 21@1012 30@1110 31@1112")
    p.gleich("M1 Spur: jede Zeile traegt die Wurzel, ueber die der Prozess erfasst wurde",
      (existsSync(m1Spur) ? readFileSync(m1Spur, "utf8") : "").split(/\r?\n/).filter(Boolean)
        .map((z) => `${z.split("\t")[3]}>${z.split("\t")[1]}`).sort().join(" "),
      "10>10 11>11 20>10 21>10 30>11 31>11")
    p.gleich("M2 zwei Wurzeln, eine mit fremdem Elternteil: nur der Baum der gueltigen",
      waehleViele([10, 11], [[R, pr(20, 10, 1010), pr(11, 555, 1100), pr(30, 11, 1110)]]), "10@1000 20@1010")
    p.gleich("M3 zwei Wurzeln, eine fehlt in der Liste (schon tot): der Baum der anderen wird gestoppt",
      waehleViele([10, 11], [[R, pr(20, 10, 1010)]]), "10@1000 20@1010")
    p.gleich("M4 L1 ueber Wurzelgrenzen: eine Waise mit der PID der spaeteren Wurzel als Elternteil, aelter als diese, bleibt draussen",
      waehleViele([10, 11], [[R, S, pr(40, 11, 1050)]]), "10@1000 11@1100")
    p.gleich("M4b die juengere Wurzel steht zuerst: ein Kind der aelteren, vor der juengeren entstanden, wird gestoppt",
      waehleViele([11, 10], [[S, R, pr(20, 10, 1050)]]), "10@1000 11@1100 20@1050")
    p.gleich("M5 ein leeres Wurzelfeld wirft TypeError", waehleViele([], [[R]]), "wirft TypeError")
    p.gleich("M6 eine einzelne Zahl gibt dieselbe Ausgabe wie ein Feld mit dieser Zahl",
      `${waehleViele(10, [[R, pr(20, 10, 1010)]])}|${waehleViele([10], [[R, pr(20, 10, 1010)]])}`,
      "10@1000 20@1010|10@1000 20@1010")
    // MO-211 Kalt-Review B3: die Halt-Frist waechst je weitere Wurzel um 1 s.
    p.gleich("M7 Halt-Frist fuer 1, 3 und 32 Wurzeln",
      typeof baustein?.baumHaltMs === "function" ? [1, 3, 32].map(baustein.baumHaltMs).join(" ") : "kein baumHaltMs",
      "30000 32000 61000")

    const waehle = (runden, { eltern = 100, bis = null, uhr = [] } = {}) => {
      if (typeof baustein?.baumSkript !== "function") return "kein baumSkript"
      const r = ps(baustein.baumSkript(10, { elternPid: eltern, bisMs: bis, probe: runden, probeUhr: uhr }))
      if (r.status !== 0) return `rc ${r.status}: ${String(r.stderr).trim().split("\n")[0]}`
      const stops = String(r.stdout).split(/\r?\n/).filter((z) => z.startsWith("STOP ")).map((z) => z.slice(5).trim())
      return [...new Set(stops)].sort().join(" ")
    }
    p.gleich("P1 Waise mit neu vergebener Eltern-PID, aelter als ihr neuer Elternteil, bleibt draussen",
      waehle([[R, pr(20, 10, 1010), pr(30, 20, 1005)]]), "10@1000 20@1010")
    p.gleich("P2 neuer Traeger der PID eines erfassten Prozesses und sein Kind bleiben draussen",
      waehle([[R, pr(20, 10, 1010)], [R, pr(20, 999, 1020), pr(21, 20, 1021)]]), "10@1000 20@1010")
    p.gleich("P3 Gegenwert: Kind und Enkel der Wurzel sind drin",
      waehle([[R, pr(20, 10, 1010), pr(21, 20, 1012)]]), "10@1000 20@1010 21@1012")
    p.gleich("P4 Gegenwert: echte Waise eines erfassten, inzwischen toten Elternteils ist drin (MO-132)",
      waehle([[R, pr(20, 10, 1010)], [R, pr(21, 20, 1012)]]), "10@1000 20@1010 21@1012")
    p.gleich("P5 Gegenwert: echte Waise bleibt drin, auch wenn ein Fremder die Eltern-PID erbte; der Fremde nicht",
      waehle([[R, pr(20, 10, 1010)], [R, pr(20, 999, 1030), pr(21, 20, 1012)]]), "10@1000 20@1010 21@1012")
    p.gleich("P6 Gegenwert: ein Prozess, aelter als die Wurzel, bleibt draussen",
      waehle([[R, pr(20, 10, 900)]]), "10@1000")
    p.gleich("P8 Wurzel-PID mit fremdem Elternteil (Wurzel schon beendet, PID neu vergeben): kein Baum",
      waehle([[pr(10, 555, 1000), pr(20, 10, 1010)]]), "")
    p.gleich("P8 Gegenwert: Wurzel mit unserem Elternteil, vor dem Beschluss entstanden, wird erfasst",
      waehle([[R, pr(20, 10, 1010)]], { bis: 5000 }), "10@1000 20@1010")
    p.gleich("P8 Wurzel entstand nach dem Beschluss (Erbe der PID, auch ein Geschwister): kein Baum",
      waehle([[pr(10, 100, 7000), pr(20, 10, 7010)]], { bis: 5000 }), "")
    // P9: Nach dem Stopversuch an einer Identitaet entsteht kein Kind mehr an
    // ihr. Ein Spaeterer haengt an einem fremden, schon wieder beendeten Erben
    // ihrer PID (Kalt-Review MO-173).
    p.gleich("P9 nach dem Stopversuch am Elternteil entstanden: bleibt draussen",
      waehle([[R, pr(20, 10, 1010)], [pr(21, 20, 1250)]], { uhr: [1100] }), "10@1000 20@1010")
    p.gleich("P9 Gegenwert: echte Waise, vor dem Stopversuch entstanden, ist drin",
      waehle([[R, pr(20, 10, 1010)], [pr(21, 20, 1012)]], { uhr: [1100] }), "10@1000 20@1010 21@1012")
    // Gesabotagt waere eine Probe, die eine eigene Regel prueft: das Skript im
    // Betrieb und das mit Testeingang muessen dieselbe Funktion Waehle tragen.
    const waehleText = (s) => (s.match(/function Waehle[\s\S]*?\n\}/) ?? [""])[0]
    const echt = typeof baustein?.baumSkript === "function" ? baustein.baumSkript(10, { elternPid: 100 }) : ""
    const probe = typeof baustein?.baumSkript === "function" ? baustein.baumSkript(10, { elternPid: 100, probe: [[]] }) : ""
    p.gleich("Struktur: Betriebsskript und Probenskript tragen dieselbe Funktion Waehle, je genau einmal",
      waehleText(echt) !== "" && waehleText(echt) === waehleText(probe)
        && echt.split("function Waehle").length === 2 && probe.split("function Waehle").length === 2, true)
    p.gleich("Struktur: das Betriebsskript liest die echte Prozessliste und beendet ueber die Frischpruefung",
      echt.includes("Get-WmiObject Win32_Process") && echt.includes("function Stoppe($p) { if (StoppeEcht $p) { Spur $p } }")
        && !echt.includes("STOP "), true)

    // Startzeiten aus dem DMTF-Text mit seinem eigenen Versatz: dieselbe lokale
    // Uhrzeit in der doppelten Stunde (25.10.2026, 02:30) ergibt je nach
    // Versatz zwei verschiedene, richtige UTC-Zeiten (Kalt-Review MO-173).
    const dmtf = (s) => (typeof baustein?.msDmtfSkript === "function" ? String(ps(baustein.msDmtfSkript(s)).stdout).trim() : "")
    p.gleich("Zeit: 02:30:00.123456 Sommerzeit (+120) ist 00:30:00.123 UTC",
      dmtf("20261025023000.123456+120"), String(Date.UTC(2026, 9, 25, 0, 30, 0, 123)))
    p.gleich("Zeit: dieselbe Uhrzeit Normalzeit (+060) ist 01:30:00.123 UTC",
      dmtf("20261025023000.123456+060"), String(Date.UTC(2026, 9, 25, 1, 30, 0, 123)))
    p.gleich("Zeit: ein negativer Versatz (-300) zaehlt in die andere Richtung",
      dmtf("20261025023000.999999-300"), String(Date.UTC(2026, 9, 25, 7, 30, 0, 999)))
    p.gleich("Zeit: ein unlesbarer DMTF-Text (Sternchen) gibt keine Startzeit statt eines Fehlers",
      dmtf("********************.******+***"), "")
    const eigen = typeof baustein?.listeSkript === "function"
      ? String(ps(baustein.listeSkript(process.pid)).stdout).trim().split(/\s+/) : []
    const eigenStart = Date.now() - Math.round(performance.now())
    p.gleich("Zeit: die Liste liest die Startzeit dieses Node-Prozesses auf 2 s genau",
      Math.abs(Number(eigen[2]) - eigenStart) < 2000, true)

    // Die Kill-Spur (Auflage orch nach gitg): jeder Stop eine Zeile in einer
    // festen Datei, nie auf stdout, und ein Schreibfehler haelt den Stop nicht auf.
    // Im Testmodus schreibt `Stoppe` die Spur wie im Betrieb, ohne zu beenden.
    const spurOrdner = join(ordner, "spur")
    mkdirSync(spurOrdner, { recursive: true })
    const spurZeilen = (f) => (existsSync(f) ? readFileSync(f, "utf8").split(/\r?\n/).filter(Boolean) : [])
    const spurLauf = (runden, spurDatei, spurGrenze) => (typeof baustein?.baumSkript === "function"
      ? ps(baustein.baumSkript(10, { elternPid: 100, probe: runden, spurDatei, ...(spurGrenze ? { spurGrenze } : {}) }))
      : { status: -1, stdout: "", stderr: "kein baumSkript" })
    const eins = join(spurOrdner, "eins.log")
    const r1 = spurLauf([[pr(10, 100, 1000)]], eins)
    const z1 = spurZeilen(eins)
    p.gleich("Spur: ein Stop gibt genau eine Zeile mit der beendeten PID und ihrer Startzeit",
      z1.length === 1 && z1[0].split("\t")[3] === "10" && z1[0].split("\t")[4] === new Date(1000).toISOString().replace("Z", "0000Z"), true)
    p.gleich("Spur: die Zeile traegt Wurzel- und Node-PID, die Ausgabe nur die STOP-Zeile",
      z1[0]?.split("\t")[1] === "10" && z1[0]?.split("\t")[2] === "100"
        && String(r1.stdout).trim() === "STOP 10@1000", true)
    const voll = join(spurOrdner, "voll.log")
    writeFileSync(voll, "alt-1234567890\n")
    writeFileSync(`${voll}.1`, "noch aelter\n")
    spurLauf([[pr(10, 100, 1000)]], voll, 8)
    p.gleich("Spur: ueber der Grenze wird die Datei zu .1 (die alte .1 faellt weg), die neue traegt eine Zeile",
      readFileSync(`${voll}.1`, "utf8") === "alt-1234567890\n" && spurZeilen(voll).length === 1, true)
    const klein = join(spurOrdner, "klein.log")
    writeFileSync(klein, "alt\n")
    spurLauf([[pr(10, 100, 1000)]], klein, 1024)
    p.gleich("Spur Gegenwert: unter der Grenze wird angehaengt, keine .1",
      spurZeilen(klein).length === 2 && !existsSync(`${klein}.1`), true)
    const rOrdner = spurLauf([[pr(10, 100, 1000), pr(20, 10, 1010)]], spurOrdner)
    p.gleich("Spur: ist der Pfad ein Ordner, laeuft jeder Stop trotzdem und das Skript endet mit 0",
      rOrdner.status === 0 && String(rOrdner.stdout).trim().split(/\r?\n/).join(" ") === "STOP 10@1000 STOP 20@1010", true)
    const umgelenkt = baustein?.killSpurDatei?.()
    delete process.env.BENEOS_KINDLAUF_SPUR
    const standard = baustein?.killSpurDatei?.()
    process.env.BENEOS_KINDLAUF_SPUR = SPUR_GESAMT
    p.gleich("Spur: der Ort folgt BENEOS_KINDLAUF_SPUR, ohne sie os.tmpdir()",
      umgelenkt === SPUR_GESAMT && standard === join(tmpdir(), "beneos-kindlauf-kills.log"), true)
    const gesamtVor = spurZeilen(SPUR_GESAMT).length
    waehle([[R, pr(20, 10, 1010)]])
    p.gleich("Spur: der Testmodus ohne genannte Datei schreibt keine Zeile, auch nicht in die Datei aus der Umgebung",
      spurZeilen(SPUR_GESAMT).length, gesamtVor)
    const krumm = join(spurOrdner, "O’Neil'x.log")
    const rk = spurLauf([[R]], krumm)
    p.gleich("Spur: ein Pfad mit typografischem und ASCII-Apostroph bricht das Skript nicht",
      rk.status === 0 && String(rk.stdout).trim() === "STOP 10@1000" && spurZeilen(krumm).length === 1, true)

    // P7, L3: zwischen Prozessliste und Stop kann eine PID neu vergeben
    // werden. Beendet wird nur, wenn der Prozess hinter der PID noch der ist,
    // den die Liste sah. Geprueft an einem EIGENEN Wegwerfprozess mit pid-Datei.
    const lebt = (pid) => { try { process.kill(pid, 0); return true } catch { return false } }
    const wegwerfen = (name) => {
      const kind = execFile(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { windowsHide: true })
      const pidDatei = join(ordner, `${name}.pid`)
      writeFileSync(pidDatei, String(kind.pid))
      const pid = Number(readFileSync(pidDatei, "utf8"))
      const zeile = typeof baustein?.listeSkript === "function"
        ? String(ps(baustein.listeSkript(pid)).stdout).trim().split(/\s+/) : []
      return { pid, zeile, ms: Number(zeile[2]) }
    }
    const stopp = (pid, ms, spurDatei) => {
      if (typeof baustein?.stoppSkript === "function" && Number.isInteger(ms)) ps(baustein.stoppSkript(pid, ms, { spurDatei }))
    }
    const totNach = (pid) => new Promise((fertig) => { let n = 0; const t = setInterval(() => { n += 1
      if (!lebt(pid) || n > 40) { clearInterval(t); fertig(!lebt(pid)) } }, 50) })
    const w1 = wegwerfen("mo173-wegwerf")
    p.gleich("P7 die Prozessliste kennt den eigenen Wegwerfprozess mit Elternteil und Startzeit",
      w1.zeile[0] === String(w1.pid) && w1.zeile[1] === String(process.pid) && Number.isInteger(w1.ms), true)
    const killSpur = join(spurOrdner, "kill.log")
    stopp(w1.pid, w1.ms + 1, killSpur)
    p.gleich("P7 eine abweichende Startzeit (andere Identitaet hinter der PID): nicht beendet, keine Spur",
      lebt(w1.pid) && spurZeilen(killSpur).length === 0, true)
    stopp(w1.pid, w1.ms, killSpur)
    p.gleich("P7 Gegenwert: dieselbe Startzeit aus der Liste (gleiche Aufloesung): beendet", await totNach(w1.pid), true)
    const zk = spurZeilen(killSpur)
    p.gleich("P7 Spur: nach dem Kill genau eine Zeile mit der beendeten PID und dem Namen node",
      zk.length === 1 && zk[0].split("\t")[3] === String(w1.pid) && /^node/i.test(zk[0].split("\t")[5] ?? ""), true)
    if (lebt(w1.pid)) { try { process.kill(w1.pid) } catch { /* schon weg */ } }
    const w2 = wegwerfen("mo173-wegwerf-2")
    stopp(w2.pid, w2.ms, spurOrdner)
    p.gleich("P7 Spur nicht beschreibbar (Pfad ist ein Ordner): der Kill laeuft trotzdem", await totNach(w2.pid), true)
    if (lebt(w2.pid)) { try { process.kill(w2.pid) } catch { /* schon weg */ } }
  }

  // Nachlese: ein Laeufer, der selbst getoetet wurde, laesst Kopien und
  // Temps mit seiner Marke liegen. Der naechste raeumt nur Ordner ab, deren
  // Marke eine tote PID nennt; ohne Marke oder mit lebender PID bleibt alles.
  p.abschnitt("Nachlese markierter Reste (MO-132)")
  const feld = join(ordner, "nachlese")
  const tote = spawnSync(process.execPath, ["-e", ""]).pid
  for (const [name, pid] of [["tot", tote], ["lebt", process.pid], ["ohne", null]]) {
    mkdirSync(join(feld, name, "innen"), { recursive: true })
    if (pid !== null) writeFileSync(join(feld, `${name}.besitzer`), JSON.stringify({ pid, start: 0 }))
  }
  writeFileSync(join(feld, "kaputt.besitzer"), "kein json")
  mkdirSync(join(feld, "kaputt"))
  const weg = baustein?.nachlese ? baustein.nachlese(feld) : null
  p.gleich("Nachlese: die Funktion ist da", typeof baustein?.nachlese, "function")
  p.gleich("Nachlese: Ordner mit Marke einer toten PID ist abgeraeumt", existsSync(join(feld, "tot")), false)
  p.gleich("Nachlese: auch seine Marke ist weg", existsSync(join(feld, "tot.besitzer")), false)
  p.gleich("Nachlese: Ordner mit Marke einer lebenden PID bleibt", existsSync(join(feld, "lebt", "innen")), true)
  p.gleich("Nachlese: Ordner ohne Marke bleibt", existsSync(join(feld, "ohne", "innen")), true)
  p.gleich("Nachlese: Ordner mit unlesbarer Marke bleibt", existsSync(join(feld, "kaputt")), true)
  p.gleich("Nachlese: sie nennt genau den abgeraeumten Ordner", JSON.stringify(weg), JSON.stringify([join(feld, "tot")]))

  p.abschnitt("Dauerzeile je Satz (MO-132)")
  p.gleich("Dauer: Maximum, Median und getoetete Laeufe",
    baustein?.dauerZeile?.([{ ms: 1000 }, { ms: 3000, getoetet: true }, { ms: 2000 }]), "Dauer max 3.0 s, Median 2.0 s, 3 Laeufe, 1 getoetet")
  p.gleich("Dauer: gerade Zahl, Median aus der Mitte", baustein?.dauerZeile?.([{ ms: 1000 }, { ms: 4000 }]), "Dauer max 4.0 s, Median 2.5 s, 2 Laeufe")
  p.gleich("Dauer: ohne Lauf keine Zeile", baustein?.dauerZeile?.([]), null)

  // Der Laeufer selbst, nicht nur der Baustein: eine Toetung endet mit rc 2,
  // und kein Schluessel steht in seiner Ausgabe. Je 2 bis 4 s.
  p.abschnitt("der Sabotagelaeufer")
  const WURZEL = join(dirname(fileURLToPath(import.meta.url)), "..", "..")
  const laeufer = (...args) => new Promise((fertig) => execFile(process.execPath,
    ["--no-warnings", "tools/stream-sabotagen.mjs", ...args], { cwd: WURZEL, maxBuffer: 16 * 1024 * 1024 },
    (e, out) => fertig({ rc: e ? e.code : 0, out: String(out) })))
  const l1 = await laeufer("--satz", "heilung", "--zeitgrenze", "1")
  p.gleich("Laeufer: Toetung endet mit rc 2", l1.rc, 2)
  p.gleich("Laeufer: Toetung meldet NICHT PRUEFBAR mit S-Nummer", /NICHT PRUEFBAR S\d+ heilung: Zeitgrenze 1 ms/.test(l1.out), true)
  p.gleich("Laeufer: Toetung wird nie BEFUND ohne rote Probe", l1.out.includes("ohne rote Probe"), false)
  // Eine Toetung sagt nichts ueber die Bewachung: die Ziele der getoeteten
  // Sabotage sind nicht pruefbar, nicht unbewacht, und kein Befund (orch, 17.11.2026).
  p.gleich("Laeufer: Ziele einer Toetung sind nie UNBEWACHT", l1.out.includes("UNBEWACHT"), false)
  p.gleich("Laeufer: Ziele einer Toetung heissen NICHT PRUEFBAR",
    /NICHT PRUEFBAR .+: Ziel einer getoeteten Sabotage/.test(l1.out), true)
  p.gleich("Laeufer: eine Toetung zaehlt keinen Befund", /Befunde 0,/.test(l1.out), true)
  const l2 = await laeufer("--satz", "leinwand", "--zeitgrenze", "1")
  p.gleich("Laeufer: kein Schluessel in der Ausgabe", /pk_[A-Za-z0-9_-]{4}/.test(l2.out), false)
  p.gleich("Laeufer: die Maske hat gegriffen", l2.out.includes("<KEY>"), true)
  const l3 = await laeufer("--zeitgrenze", "0")
  p.gleich("Laeufer: --zeitgrenze 0 ist nicht pruefbar", l3.rc, 2)
  // --alle-saetze faehrt jeden Satz ohne Sabotage; getoetet endet das mit rc 2.
  const l4 = await laeufer("--alle-saetze", "--zeitgrenze", "1")
  p.gleich("Laeufer: --alle-saetze mit Toetung endet mit rc 2", l4.rc, 2)
  // stre-T-799: --grundgrenze setzt nur den Grundlauf. Mit 1 ms wird er
  // getoetet und nennt diese Grenze; ohne die Option lief er oben (l1) mit
  // 120000 ms durch bis zu den Sabotagen. Ein ungueltiger Wert ist ein
  // Aufruffehler (64), bevor ein Satz laeuft.
  const g1 = await laeufer("--satz", "heilung", "--grundgrenze", "1")
  p.gleich("Laeufer: --grundgrenze 1 toetet den Grundlauf, rc 2", g1.rc, 2)
  p.gleich("Laeufer: --grundgrenze 1 nennt im Grundlauf die Grenze 1 ms",
    /NICHT PRUEFBAR: heilung ist schon ohne Sabotage nicht gruen \(zeitgrenze: Zeitgrenze 1 ms/.test(g1.out), true)
  p.gleich("Laeufer: ohne --grundgrenze erreicht der Lauf die Sabotagen", /NICHT PRUEFBAR S\d+ heilung/.test(l1.out), true)
  const g2 = await laeufer("--satz", "heilung", "--grundgrenze", "abc")
  p.gleich("Laeufer: --grundgrenze abc endet mit 64 und Meldung",
    g2.rc === 64 && g2.out.includes("--grundgrenze needs whole milliseconds"), true)
  p.gleich("Laeufer: --grundgrenze abc faehrt keinen Satz", g2.out.includes("ohne Sabotage"), false)
  const g3 = await laeufer("--satz", "heilung", "--grundgrenze")
  p.gleich("Laeufer: --grundgrenze ohne Wert endet mit 64", g3.rc, 64)
  // Gegenwert: eine weite Grundgrenze laesst den Grundlauf durch, die
  // Sabotagelaeufe behalten --zeitgrenze und sterben an 1 ms.
  const g4 = await laeufer("--satz", "heilung", "--grundgrenze", "300000", "--zeitgrenze", "1")
  p.gleich("Laeufer: --grundgrenze 300000 mit --zeitgrenze 1 laesst den Grundlauf durch",
    g4.out.includes("ohne Sabotage nicht gruen"), false)
  p.gleich("Laeufer: --grundgrenze 300000 mit --zeitgrenze 1 toetet die Sabotagen an 1 ms",
    /NICHT PRUEFBAR S\d+ heilung: Zeitgrenze 1 ms/.test(g4.out), true)

  // stre-T-1144: --nur-nr waehlt Sabotagen nach ihrer Laufnummer S###. Die
  // Nummern liest die Probe aus der Bank, damit eine neue Sabotage weiter oben
  // sie nicht verschiebt.
  const { SABOTAGEN } = await import(pathToFileURL(join(WURZEL, "tools", "stream-sabotagen.mjs")).href)
  const nrVon = (satz) => SABOTAGEN.findIndex((s) => s.satz === satz) + 1
  const heilNr = nrVon("heilung")
  const zurufNr = nrVon("doppelwache")
  const kopf = (nr, satz) => `S${String(nr).padStart(3, "0")} ${satz}`
  const n3 = await laeufer("--nur-nr", "abc")
  p.gleich("P3 Laeufer: --nur-nr abc endet mit 64 und Meldung", n3.rc === 64 && n3.out.includes("--nur-nr"), true)
  // "Parallel n" schreibt jeder Lauf, sobald seine Kopien stehen.
  p.gleich("P3 Laeufer: --nur-nr abc faehrt keinen Satz", n3.out.includes("ohne Sabotage") || /^Parallel \d/m.test(n3.out), false)
  const n4 = await laeufer("--nur-nr", String(zurufNr))
  p.gleich("P4 Laeufer: eine Nummer eines Zuruf-Satzes ohne --satz endet mit 64 und nennt den Satz",
    n4.rc === 64 && n4.out.includes("doppelwache") && n4.out.includes("--satz"), true)
  const n4b = await laeufer("--satz", "leinwand", "--nur-nr", String(heilNr))
  p.gleich("P4 Laeufer: eine Nummer ausserhalb von --satz endet mit 64", n4b.rc, 64)
  const n5 = await laeufer("--nur-nr", `S${String(heilNr).padStart(4, "0")}`, "--zeitgrenze", "1", "--parallel", "1")
  const nichtPruefbarS = [...n5.out.matchAll(/NICHT PRUEFBAR (S\d+ \S+): Zeitgrenze 1 ms/g)].map((m) => m[1])
  p.gleich("P5 Laeufer: genau die gewaehlte Sabotage laeuft, unter ihrer vollen Laufnummer",
    JSON.stringify(nichtPruefbarS), JSON.stringify([kopf(heilNr, "heilung")]))
  p.gleich("P5 Laeufer: GEWAEHLT-Zeile mit Kopf und erstem Ziel",
    n5.out.includes(`GEWAEHLT ${kopf(heilNr, "heilung")}: ${SABOTAGEN[heilNr - 1].ziel[0]}`), true)
  p.gleich("P5 Laeufer: TEILLAUF-Zeile statt Deckungspruefung, kein UNBEWACHT",
    /TEILLAUF: 1 von \d+ Sabotagen gewaehlt, Deckung nicht geprueft/.test(n5.out) && !n5.out.includes("UNBEWACHT"), true)
  p.gleich("P5 Laeufer: nur der Satz der gewaehlten Sabotage laeuft im Grundlauf",
    /^heilung: /m.test(n5.out) && !/^(leinwand|maske|geteilt): /m.test(n5.out), true)
  p.gleich("P5 Laeufer: Austritt wie bisher, Toetung ist 2", n5.rc, 2)
  // Die Schlusszeile ist die Teillauf-Marke, die jeder gekuerzte Beleg traegt;
  // bricht der Grundlauf ab, ist sie die einzige.
  const schluss = /Befunde \d+, nicht pruefbar \d+, TEILLAUF 1 von \d+\s*$/
  p.gleich("P5 Laeufer: die Schlusszeile traegt TEILLAUF 1 von N", schluss.test(n5.out), true)
  const n5g = await laeufer("--nur-nr", String(heilNr), "--grundgrenze", "1", "--parallel", "1")
  p.gleich("P5 Laeufer: auch nach abgebrochenem Grundlauf traegt die Schlusszeile TEILLAUF",
    n5g.rc === 2 && n5g.out.includes("ohne Sabotage nicht gruen") && schluss.test(n5g.out), true)
  p.gleich("P6 Gegenwert: ohne --nur-nr keine GEWAEHLT- und keine TEILLAUF-Zeile",
    l1.out.includes("GEWAEHLT") || l1.out.includes("TEILLAUF"), false)

  // stre-T-1145: --nur-kennung waehlt nach dem Feld kennung. Die GEWAEHLT-Zeile
  // steht vor dem Grundlauf, darum misst --grundgrenze 1 die Wahl, ohne den
  // Grundlauf von lesemenge (rund 90 s) abzuwarten.
  const kennNr = SABOTAGEN.findIndex((s) => s.kennung === "L6") + 1
  const gewaehlt = (out) => [...out.matchAll(/^GEWAEHLT (S\d+ \S+)(?: (L\d+))?: /gm)].map((m) => `${m[1]}${m[2] ? ` ${m[2]}` : ""}`)
  // --zeitgrenze 1 dazu: faellt der Grundlauf auf die Sabotagegrenze zurueck
  // (Sabotage "two base runs take grundGrenze"), stirbt er trotzdem an 1 ms,
  // statt den ganzen Satz lesemenge zu fahren und an die Satzgrenze zu laufen.
  const k4 = await laeufer("--satz", "lesemenge", "--nur-kennung", "L6", "--grundgrenze", "1", "--zeitgrenze", "1", "--parallel", "1")
  p.gleich("K4 Laeufer: --nur-kennung L6 waehlt genau die Sabotage mit diesem Feld, GEWAEHLT nennt Kopf und Kennung",
    JSON.stringify(gewaehlt(k4.out)), JSON.stringify([`${kopf(kennNr, "lesemenge")} L6`]))
  p.gleich("K4 Laeufer: --nur-kennung L6 ist ein Teillauf von genau einer Sabotage", schluss.test(k4.out), true)
  // --grundgrenze 1, damit ein Laeufer, der den Schalter still uebergeht, nicht
  // den ganzen Satz faehrt.
  const k5 = await laeufer("--satz", "lesemenge", "--nur-kennung", "L999", "--grundgrenze", "1", "--parallel", "1")
  p.gleich("K5 Laeufer: --nur-kennung L999 endet mit 64 und nennt die Kennung",
    k5.rc === 64 && k5.out.includes("L999") && !/^Parallel \d/m.test(k5.out), true)
  const k6 = await laeufer("--satz", "lesemenge", "--nur-nr", String(kennNr), "--grundgrenze", "1", "--zeitgrenze", "1", "--parallel", "1")
  p.gleich("K6 Gegenwert: --nur-nr mit der Laufnummer von L6 waehlt dieselbe Sabotage, die Laufnummern bleiben",
    JSON.stringify(gewaehlt(k6.out)), JSON.stringify(gewaehlt(k4.out)))
  const k7 = await laeufer("--satz", "lesemenge", "--nur-kennung", "L106-L109", "--grundgrenze", "1", "--zeitgrenze", "1", "--parallel", "1")
  p.gleich("K7 Laeufer: ein Bereich ueber gestrichene Nummern nennt sie in FEHLT-Zeilen",
    /^FEHLT L107: nicht in der Tabelle$/m.test(k7.out) && /^FEHLT L108: nicht in der Tabelle$/m.test(k7.out), true)
  p.gleich("K7 Laeufer: der Bereich waehlt die vorhandenen L106 und L109, Austritt wie ohne Luecke",
    gewaehlt(k7.out).map((g) => g.split(" ").pop()).join(",") === "L106,L109" && k7.rc === k4.rc, true)
  const k8 = await laeufer("--alle-saetze", "--nur-kennung", "L6", "--zeitgrenze", "1")
  p.gleich("K8 Laeufer: --nur-kennung mit --alle-saetze endet mit 64 und Meldung, kein Satz laeuft",
    k8.rc === 64 && k8.out.includes("--nur-kennung does not apply to --alle-saetze") && !/^Parallel \d/m.test(k8.out), true)
  const nrL7 = SABOTAGEN.findIndex((s) => s.kennung === "L7") + 1
  const k9 = await laeufer("--satz", "lesemenge", "--nur-nr", String(nrL7), "--nur-kennung", "L6", "--grundgrenze", "1", "--zeitgrenze", "1", "--parallel", "1")
  p.gleich("K9 Laeufer: --nur-nr und --nur-kennung zusammen waehlen die Vereinigung",
    gewaehlt(k9.out).map((g) => g.split(" ").pop()).join(","), "L6,L7")

  // MO-213: Durchstich durch den Abgleich der EIGENPROBEN. Eine Kopie des
  // Laeufers in einem eigenen Temp bekommt in EIGENPROBEN.einbau einen Namen
  // ohne Probe und einen Satzschluessel ohne Satz; der Arbeitsbaum bleibt
  // unberuehrt. Fehlt ein Anker, wirft die Probe, statt still gruen zu sein.
  // V faehrt den ganzen Satz einbau, T nur seine erste Sabotage; beide toeten
  // jede Sabotage an 1 ms, der Abgleich braucht nur den Grundlauf.
  const mo213 = mkdtempSync(join(tmpdir(), "mo213-laeufer-"))
  let v213 = { rc: null, out: "" }
  let t213 = { rc: null, out: "" }
  try {
    let kopie = readFileSync(join(WURZEL, "tools", "stream-sabotagen.mjs"), "utf8")
    const setze = (alt, neu, anzahl = 1) => {
      const n = kopie.split(alt).length - 1
      if (n !== anzahl) throw new Error(`MO-213 Durchstich: Anker ${JSON.stringify(alt.slice(0, 60))} ${n}x statt ${anzahl}x`)
      kopie = kopie.split(alt).join(neu)
    }
    setze("const WURZEL = join(dirname(fileURLToPath(import.meta.url)), \"..\");", `const WURZEL = ${JSON.stringify(WURZEL)};`)
    setze("from \"./lib/", `from "${pathToFileURL(join(WURZEL, "tools", "lib")).href}/`, 4)
    setze("  \"einbau\": {\n", "  \"einbau\": {\n    \"MO-213 erfundene Probe\": \"Durchstich MO-213: diesen Namen meldet kein Grundlauf.\",\n")
    setze("const EIGENPROBEN = {\n", "const EIGENPROBEN = {\n  \"mo213-gibtsnicht\": { \"x\": \"Durchstich MO-213: diesen Satz gibt es nicht.\" },\n")
    const datei = join(mo213, "stream-sabotagen.mjs")
    writeFileSync(datei, kopie)
    const kopieLauf = (...args) => new Promise((fertig) => execFile(process.execPath,
      ["--no-warnings", datei, ...args], { cwd: WURZEL, maxBuffer: 16 * 1024 * 1024 },
      (e, out) => fertig({ rc: e ? e.code : 0, out: String(out) })))
    v213 = await kopieLauf("--satz", "einbau", "--zeitgrenze", "1", "--parallel", "1")
    t213 = await kopieLauf("--satz", "einbau", "--nur-nr", String(nrVon("einbau")), "--zeitgrenze", "1", "--parallel", "1")
  } finally {
    rmSync(mo213, { recursive: true, force: true })
  }
  const verwaistZeile = "  BEFUND EIGENPROBE einbau ohne Probe: MO-213 erfundene Probe"
  const zeilen213 = (out) => out.split(/\r?\n/)
  p.gleich("E4 Laeufer: der volle Lauf nennt den Namen ohne Probe als BEFUND mit seinem Satz",
    zeilen213(v213.out).includes(verwaistZeile), true)
  p.gleich("E5 Laeufer: auch der Teillauf nennt den Namen ohne Probe als BEFUND",
    zeilen213(t213.out).includes(verwaistZeile), true)
  p.gleich("E6 Laeufer: die Zaehlzeile zaehlt nur die Eigenprobe mit Probe und nennt die verwaiste",
    /^einbau: \d+ Proben .*, 1 Eigenprobe\(n\), 1 verwaist, /m.test(v213.out), true)
  p.gleich("E7 Laeufer Gegenwert: die echte Eigenprobe von einbau steht in keiner Zeile ohne Probe",
    /^einbau: \d+ Proben /m.test(v213.out) && !v213.out.includes("ohne Probe: Modus an: init laeuft in der Attrappe durch"), true)
  p.gleich("E8 Laeufer: ein Satzschluessel ohne Satz ist ein BEFUND",
    zeilen213(v213.out).includes("  BEFUND EIGENPROBEN: Satz mo213-gibtsnicht gibt es nicht"), true)
  p.gleich("E12 Laeufer: der volle Lauf schliesst mit Befunde 2",
    /Befunde 2, nicht pruefbar \d+\s*$/.test(v213.out), true)

  // stre-T-015: die Benches melden mit anderen Praefixen und brauchen
  // Argumente. Die Vorgabe bleibt der Stand davor.
  p.abschnitt("eigene Praefixe, Argumente und Ausgabe")
  const FAIL = skript("fail.mjs",
    'console.log("  ok   eins")\nconsole.log("  FAIL zwei - Detail")\nconsole.log("  ROT  drei")\nprocess.exit(1)\n')
  const ARGS = skript("args.mjs", 'console.log("  ok   " + process.argv.slice(2).join("|"))\n')
  const vorgabe = baustein ? await baustein.fahreKind(ordner, FAIL) : null
  p.gleich("Vorgabe: FAIL ist keine rote Zeile", vorgabe?.rot?.has("zwei - Detail"), false)
  p.gleich("Vorgabe: ROT bleibt die rote Zeile", vorgabe?.rot?.has("drei"), true)
  const eigen = baustein
    ? await baustein.fahreKind(ordner, FAIL, { rotPraefixe: ["  FAIL "] })
    : null
  p.gleich("eigene Praefixe: FAIL ist rot, mit Anhang", eigen?.rot?.has("zwei - Detail"), true)
  p.gleich("eigene Praefixe: ROT ist dann keine rote Zeile", eigen?.rot?.has("drei"), false)
  p.gleich("eigene Praefixe: ok bleibt gruen", eigen?.gruen?.has("eins"), true)
  p.gleich("eigene Praefixe: Art rot", art(eigen), "rot")
  const mitArgs = baustein
    ? await baustein.fahreKind(ordner, ARGS, { args: ["--foundry", "x y"] })
    : null
  p.gleich("Argumente kommen beim Skript an", mitArgs?.gruen?.has("--foundry|x y"), true)
  const ohneArgs = baustein ? await baustein.fahreKind(ordner, ARGS) : null
  p.gleich("ohne Argumente kommt keines an", ohneArgs?.gruen?.has(""), true)
  p.gleich("ausgabe traegt stdout ohne Leerzeilen", JSON.stringify(eigen?.ausgabe),
    JSON.stringify(["  ok   eins", "  FAIL zwei - Detail", "  ROT  drei"]))

  // Einordnung ohne Prozess: die vier Arten an Hand gebauter Ergebnisse.
  p.abschnitt("einordnen an gebauten Ergebnissen")
  const leer = new Set()
  p.gleich("getoetet geht vor rot", art({ rc: 1, rot: new Set(["x"]), getoetet: true }), "zeitgrenze")
  p.gleich("rc 0 ist sauber", art({ rc: 0, rot: leer, getoetet: false }), "sauber")
  p.gleich("rc 0 mit roter Zeile ist rot", art({ rc: 0, rot: new Set(["x"]), getoetet: false }), "rot")
  p.gleich("rc 1 ohne rote Zeile ist absturz", art({ rc: 1, rot: leer, getoetet: false }), "absturz")

  // MO-099: every run of a set and every message about it takes its limit
  // from one named function. betreffkennung needed more than 120 s for its
  // base run under load, and the regression calls it without --zeitgrenze.
  p.abschnitt("limit per set")
  const grund = baustein?.grundGrenze ?? (() => null)
  const lauf = baustein?.laufGrenze ?? (() => null)
  p.gleich("base run: betreffkennung gets 600000", grund("betreffkennung"), 600000)
  p.gleich("sabotage run without --zeitgrenze: betreffkennung gets 600000", lauf("betreffkennung", null), 600000)
  p.gleich("base run: heilung keeps 120000", grund("heilung"), 120000)
  p.gleich("base run: doppelwache keeps 1500000", grund("doppelwache"), 1500000)
  p.gleich("base run: vorpush keeps 600000", grund("vorpush"), 600000)
  p.gleich("base run: lesemenge gets 600000 (MO-101)", grund("lesemenge"), 600000)
  p.gleich("base run: kindlauf gets 600000 (stre-T-1147)", grund("kindlauf"), 600000)
  p.gleich("base run: a prototype name is no set and gets 120000", grund("constructor"), 120000)
  p.gleich("sabotage run without --zeitgrenze: heilung keeps 120000", lauf("heilung", null), 120000)
  p.gleich("sabotage run: an explicit --zeitgrenze 1 wins for heilung", lauf("heilung", "1"), 1)
  p.gleich("sabotage run: an explicit --zeitgrenze 1 wins for betreffkennung", lauf("betreffkennung", "1"), 1)
  const wirft = (roh) => { try { lauf("heilung", roh); return false } catch (e) { return e instanceof RangeError } }
  p.gleich("sabotage run: --zeitgrenze 0, empty, a fraction or text throws",
    ["0", "", "1.5", "abc"].map(wirft).join(","), "true,true,true,true")
  // stre-T-799: --grundgrenze sets the base run limit, with the same rules as
  // --zeitgrenze for the value. Without it the table above stays in force.
  p.gleich("base run with --grundgrenze 5000: heilung gets 5000", grund("heilung", "5000"), 5000)
  p.gleich("base run with --grundgrenze 1800000: lesemenge gets 1800000", grund("lesemenge", "1800000"), 1800000)
  p.gleich("base run with --grundgrenze null: heilung keeps 120000", grund("heilung", null), 120000)
  const grundWirft = (roh) => { try { grund("heilung", roh); return "" } catch (e) { return e instanceof RangeError ? e.message : "kein RangeError" } }
  p.gleich("base run: --grundgrenze 0, empty, a fraction or text throws",
    ["0", "", "1.5", "abc"].map((r) => grundWirft(r).startsWith("--grundgrenze needs whole milliseconds")).join(","), "true,true,true,true")
  p.gleich("erklaere names the limit grundGrenze gives doppelwache",
    String(baustein?.erklaere?.({ getoetet: true, ms: 5, signal: null, stderr: [] }, grund("doppelwache")) ?? "")
      .includes("Zeitgrenze 1500000 ms"), true)

  // The call sites in the runner, read from its source: importing it runs
  // nothing since MO-126, and the call sites are only visible in the text. --alle-saetze is cut out, it runs no set
  // from the limit table and keeps the plain --zeitgrenze.
  const quelle = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "stream-sabotagen.mjs"), "utf8")
  const start = quelle.indexOf('if (process.argv.includes("--alle-saetze")) {')
  const ende = quelle.indexOf("// ------------------------------------------------------------- Lauf")
  const rumpf = start >= 0 && ende > start ? quelle.slice(0, start) + quelle.slice(ende) : ""
  const zeilen = rumpf.split("\n")
  const GRUND = "grundGrenze(satz, grundRoh)"
  const LAUF = 'laufGrenze(s.satz, arg("--zeitgrenze"))'
  const laeufe = zeilen.filter((z) => z.includes("fahre(") && z.includes("SATZDATEI("))
  p.gleich("runner: four runs of a set file", laeufe.length, 4)
  p.gleich("runner: two base runs take grundGrenze",
    laeufe.filter((z) => z.includes(`SATZDATEI(satz), ${GRUND})`)).length, 2)
  p.gleich("runner: two sabotage runs take laufGrenze with the raw --zeitgrenze",
    laeufe.filter((z) => z.includes(`SATZDATEI(s.satz), ${LAUF})`)).length, 2)
  // Counted per kind: in the sabotage loop no `satz` is bound, so a base
  // limit there would throw instead of reporting.
  const meldungen = [...rumpf.matchAll(/erklaere\(/g)].length
  const grundMeldungen = [...rumpf.matchAll(/erklaere\([ra], grundGrenze\(satz, grundRoh\)\)/g)].length
  const laufMeldungen = [...rumpf.matchAll(/erklaere\([ra], laufGrenze\(s\.satz, arg\("--zeitgrenze"\)\)\)/g)].length
  p.gleich("runner: five messages explain a run", meldungen, 5)
  p.gleich("runner: two base run messages name grundGrenze", grundMeldungen, 2)
  p.gleich("runner: three sabotage run messages name laufGrenze", laufMeldungen, 3)
  // Ob eine lokale Grenzentabelle zurueckkehrt, prueft seit MO-203 R1 in
  // tools/lib/quelltext.test.mjs, und zwar nur im Code: die Probe hier las den
  // ganzen Text und schlug bei jedem Kommentar und jedem Sabotage-Anker an.

  // MO-196: Parallelitaet und Heapgrenze als Schalter. Die Grenze haengt am
  // NODE_OPTIONS des Kindes an, nie ueberschrieben: so erben sie die Enkel, und
  // die Lesespur des Hakens (--import=lesespur.mjs) bleibt stehen (orch E1).
  p.abschnitt("Parallelitaet und Heapgrenze (MO-196)")
  const parallel = baustein?.parallelZahl ?? (() => { throw new Error("fehlt") })
  const heap = baustein?.heapgrenze ?? (() => { throw new Error("fehlt") })
  const meldung = (f, roh) => { try { f(roh); return "" } catch (e) { return e instanceof RangeError ? e.message : "kein RangeError" } }
  const wert = (f, roh) => { try { return f(roh) } catch { return "wirft" } }
  p.gleich("P1 parallelZahl: null, 1, 2, 32 geben 4, 1, 2, 32",
    [null, "1", "2", "32"].map((r) => wert(parallel, r)).join(","), "4,1,2,32")
  p.gleich("P2 parallelZahl: 0, 33, 1.5, abc und leer werfen mit --parallel needs",
    ["0", "33", "1.5", "abc", ""].map((r) => meldung(parallel, r).startsWith("--parallel needs")).join(","), "true,true,true,true,true")
  p.gleich("P3 heapgrenze: null, 64, 1536 geben null, 64, 1536",
    [null, "64", "1536"].map((r) => String(wert(heap, r))).join(","), "null,64,1536")
  p.gleich("P4 heapgrenze: 63, 1.5, abc und leer werfen mit --heapgrenze needs",
    ["63", "1.5", "abc", ""].map((r) => meldung(heap, r).startsWith("--heapgrenze needs")).join(","), "true,true,true,true")
  p.gleich("P4b parallelZahl: 0x10, 1e1, 4., +4 und 32.0 werfen (Rohtext, nicht Number)",
    ["0x10", "1e1", "4.", "+4", "32.0"].map((r) => meldung(parallel, r).startsWith("--parallel needs")).join(","), "true,true,true,true,true")
  p.gleich("P4b heapgrenze: 0x40, 1e3, 1e21, 1048577 und 9007199254740993 werfen, 1048576 geht",
    [...["0x40", "1e3", "1e21", "1048577", "9007199254740993"].map((r) => meldung(heap, r).startsWith("--heapgrenze needs")), wert(heap, "1048576") === 1048576].join(","),
    "true,true,true,true,true,true")

  // Kind und Enkel melden ihre Heapgrenze, ob die Spur-Attrappe geladen ist und
  // ihr NODE_OPTIONS. Die Attrappe steht fuer tools/haken/lesespur.mjs.
  const SPUR = join(ordner, "spur-attrappe.mjs")
  writeFileSync(SPUR, "globalThis.__spur = true\n")
  const SPUR_OPT = `--import="${pathToFileURL(SPUR).href}"`
  const ICH = 'import v8 from "node:v8"\nconst ich = () => ({ heap: Math.round(v8.getHeapStatistics().heap_size_limit / 1048576), ' +
    'spur: globalThis.__spur === true, opts: process.env.NODE_OPTIONS ?? null })\n'
  skript("zeige-enkel.mjs", ICH + "console.log(JSON.stringify(ich()))\n")
  const ZEIGE = skript("zeige.mjs", ICH + 'import { execFileSync } from "node:child_process"\nimport { fileURLToPath } from "node:url"\n' +
    'const enkel = JSON.parse(execFileSync(process.execPath, [fileURLToPath(new URL("./zeige-enkel.mjs", import.meta.url))], { encoding: "utf8" }))\n' +
    "console.log(JSON.stringify({ kind: ich(), enkel }))\n")
  const zeige = async (optionen) => {
    if (!baustein) return null
    const r = await baustein.fahreKind(ordner, ZEIGE, optionen)
    try { return JSON.parse(r.ausgabe.join("")) } catch { return { fehler: r.stderr.join(" | ") } }
  }
  const begrenzt = (b) => b && b.heap >= 100 && b.heap < 256
  const spurVorGrenze = (b, mb) => typeof b?.opts === "string" && b.opts.includes(SPUR_OPT)
    && b.opts.indexOf(SPUR_OPT) < b.opts.indexOf(`--max-old-space-size=${mb}`)
  const z5 = await zeige({ heapMb: 128, env: { NODE_OPTIONS: SPUR_OPT } })
  p.gleich("P5 heapMb 128 mit Spur in env: Kind und Enkel begrenzt", begrenzt(z5?.kind) && begrenzt(z5?.enkel), true)
  p.gleich("P5 heapMb 128 mit Spur in env: Kind und Enkel laden die Spur", z5?.kind?.spur === true && z5?.enkel?.spur === true, true)
  p.gleich("P5 heapMb 128 mit Spur in env: die Spur steht vor der Grenze", spurVorGrenze(z5?.kind, 128) && spurVorGrenze(z5?.enkel, 128), true)
  const KNOTEN_VORHER = process.env.NODE_OPTIONS
  process.env.NODE_OPTIONS = SPUR_OPT
  let z6
  try { z6 = await zeige({ heapMb: 128 }) } finally {
    if (KNOTEN_VORHER === undefined) delete process.env.NODE_OPTIONS; else process.env.NODE_OPTIONS = KNOTEN_VORHER
  }
  p.gleich("P6 heapMb 128 mit Spur im eigenen NODE_OPTIONS (wie im Haken): Kind und Enkel begrenzt", begrenzt(z6?.kind) && begrenzt(z6?.enkel), true)
  p.gleich("P6 heapMb 128 mit Spur im eigenen NODE_OPTIONS: Kind und Enkel laden die Spur", z6?.kind?.spur === true && z6?.enkel?.spur === true, true)
  p.gleich("P6 heapMb 128 mit Spur im eigenen NODE_OPTIONS: die Spur steht vor der Grenze", spurVorGrenze(z6?.kind, 128) && spurVorGrenze(z6?.enkel, 128), true)
  // Haltetest: ohne heapMb bleibt NODE_OPTIONS genau, wie es kam, auch mit dem
  // fuehrenden Leerzeichen, das der Haken bei leerem NODE_OPTIONS setzt. Geprueft
  // an kindUmgebung, nicht im Kind: laeuft dieser Satz im Haken, wickelt die
  // Lesespur jedes execFile und ergaenzt NODE_OPTIONS (lesespur.mjs mitSpur).
  const HAKEN_FORM = ` ${SPUR_OPT}`
  const umg = baustein?.kindUmgebung ?? (() => ({ fehlt: true }))
  const u7a = umg({ PATH: "x" }, { NODE_OPTIONS: HAKEN_FORM }, null)
  p.gleich("P7a ohne heapMb: kindUmgebung reicht NODE_OPTIONS genau durch", u7a.NODE_OPTIONS === HAKEN_FORM, true)
  const u7b = umg({ PATH: "x" }, null, null)
  p.gleich("P7b ohne heapMb und ohne NODE_OPTIONS: kindUmgebung setzt die Variable nicht", u7b.fehlt !== true && !("NODE_OPTIONS" in u7b), true)
  // MO-173 an der Quelle: dieser Test setzt BENEOS_KINDLAUF_SPUR selbst, ein Kind
  // erbt sie also auch ohne kindUmgebung. Erst eine Basis ohne sie zeigt, ob
  // kindUmgebung den Spurpfad des Laeufers mitgibt.
  p.gleich("Spur: kindUmgebung gibt den Spurpfad des Laeufers mit, auch wenn die Basis ihn nicht traegt (MO-173)",
    u7b.BENEOS_KINDLAUF_SPUR, SPUR_GESAMT)
  p.gleich("P7c heapMb 128 ohne NODE_OPTIONS: kindUmgebung setzt genau die Grenze",
    umg({ PATH: "x" }, null, 128).NODE_OPTIONS, "--max-old-space-size=128")
  const u7d = umg({ Node_Options: "--trace-warnings", PATH: "x" }, null, 128)
  p.gleich("P7d heapMb 128 mit Node_Options: angehaengt unter genau einem Namen NODE_OPTIONS",
    JSON.stringify(Object.keys(u7d).filter((n) => n.toUpperCase() === "NODE_OPTIONS").map((n) => `${n}=${u7d[n]}`)),
    JSON.stringify(["NODE_OPTIONS=--trace-warnings --max-old-space-size=128"]))
  const z7a = await zeige({ env: { NODE_OPTIONS: HAKEN_FORM } })
  const ohneGrenze = (b) => typeof b?.heap === "number" && b.heap > 1000 && !String(b.opts ?? "").includes("--max-old-space-size")
  p.gleich("P7a ohne heapMb: Kind und Enkel unbegrenzt, keine --max-old-space-size", ohneGrenze(z7a?.kind) && ohneGrenze(z7a?.enkel), true)
  const z8 = await zeige({ heapMb: 128, env: { NODE_OPTIONS: "--max-old-space-size=4096" } })
  p.gleich("P8 aussen 4096, heapMb 128: Kind und Enkel liegen bei 128", begrenzt(z8?.kind) && begrenzt(z8?.enkel), true)
  // Ein Kind, das an der Grenze stirbt, ist ein Absturz, und die Heapzeile
  // ueberlebt die Kappung auf zwoelf Zeilen.
  const FRISST = skript("frisst.mjs", 'const a = []\nfor (let i = 0; i < 80; i++) a.push(new Array(1e6).fill(i + 0.5))\nconsole.log("  ok   satt " + a.length)\n')
  const f9 = baustein ? await baustein.fahreKind(ordner, FRISST, { heapMb: 128 }) : null
  p.gleich("P9 heapMb 128 und 640 MB: rc ungleich 0, nicht getoetet, Absturz",
    f9 !== null && f9.rc !== 0 && f9.getoetet === false && art(f9) === "absturz", true)
  p.gleich("P9 heapMb 128 und 640 MB: die gekappte Fehlerausgabe nennt heap out of memory",
    (f9?.stderr ?? []).some((z) => z.includes("heap out of memory")), true)
  const f9g = baustein ? await baustein.fahreKind(ordner, FRISST, {}) : null
  p.gleich("P9 Gegenwert ohne heapMb: rc 0", f9g?.rc, 0)
  const kappe = baustein?.kappe ?? (() => [])
  const dreissig = Array.from({ length: 30 }, (_, i) => `zeile ${i + 1}`)
  const mitHeap = dreissig.map((z, i) => (i === 14 ? "FATAL ERROR: Ineffective mark-compacts near heap limit Allocation failed - JavaScript heap out of memory" : z))
  p.gleich("P9b kappe behaelt die Heapzeile zwischen Kopf und Ende",
    JSON.stringify(kappe(mitHeap)), JSON.stringify([...mitHeap.slice(0, 2), mitHeap[14], ...mitHeap.slice(20)]))
  const vieleHeap = Array.from({ length: 1000 }, (z, i) => (i % 2 ? `heap ${i}: JavaScript heap out of memory` : `zeile ${i}`))
  p.gleich("P9b kappe mit 500 Heapzeilen: genau eine bleibt, dreizehn Zeilen",
    JSON.stringify(kappe(vieleHeap)), JSON.stringify([...vieleHeap.slice(0, 2), vieleHeap[3], ...vieleHeap.slice(990)]))
  p.gleich("P9b kappe ohne Heapzeile: zwoelf Zeilen wie bisher",
    JSON.stringify(kappe(dreissig)), JSON.stringify([...dreissig.slice(0, 2), ...dreissig.slice(20)]))

  // Der Laeufer: Kopfzeile, Schalter, Aufruffehler vor jeder Kopie.
  p.gleich("P10 ohne Schalter: Kopfzeile Parallel 4, Heapgrenze keine", l1.out.includes("Parallel 4, Heapgrenze keine"), true)
  const s11 = await laeufer("--satz", "heilung", "--parallel", "2", "--heapgrenze", "1536", "--zeitgrenze", "1")
  p.gleich("P11 --parallel 2 --heapgrenze 1536: Kopfzeile", s11.out.includes("Parallel 2, Heapgrenze 1536 MB"), true)
  p.gleich("P11 --parallel 2 --heapgrenze 1536: der Lauf erreicht die Sabotagen, rc 2",
    s11.rc === 2 && /NICHT PRUEFBAR S\d+ heilung: Zeitgrenze 1 ms/.test(s11.out), true)
  const laeuferTemp = (...args) => {
    const temp = mkdtempSync(join(ordner, "temp-"))
    return new Promise((fertig) => execFile(process.execPath, ["--no-warnings", "tools/stream-sabotagen.mjs", ...args],
      { cwd: WURZEL, maxBuffer: 16 * 1024 * 1024, env: { ...process.env, TEMP: temp, TMP: temp, TMPDIR: temp } },
      (e, out) => fertig({ rc: e ? e.code : 0, out: String(out), kopien: readdirSync(temp).filter((n) => n.startsWith("stream-sabotage-")).length })))
  }
  // Der Schalter ohne Wert steht am Ende, sonst laese er den naechsten Schalter als Wert.
  const SATZ = ["--satz", "heilung", "--zeitgrenze", "1"]
  for (const [name, args] of [["--parallel 0", [...SATZ, "--parallel", "0"]], ["--parallel 33", [...SATZ, "--parallel", "33"]],
    ["--parallel ohne Wert", [...SATZ, "--parallel"]], ["--heapgrenze abc", [...SATZ, "--heapgrenze", "abc"]],
    ["--heapgrenze ohne Wert", [...SATZ, "--heapgrenze"]], ["--alle-saetze --parallel 2", ["--alle-saetze", "--zeitgrenze", "1", "--parallel", "2"]]]) {
    const r = await laeuferTemp(...args)
    p.gleich(`P12 ${name}: rc 64 mit Meldung, keine Sabotage gelaufen, keine Kopie angelegt`,
      r.rc === 64 && /--parallel|--heapgrenze/.test(r.out) && !r.out.includes("NICHT PRUEFBAR S") && r.kopien === 0, true)
  }
  const s13 = await laeufer("--alle-saetze", "--heapgrenze", "1536", "--zeitgrenze", "1")
  p.gleich("P13 --alle-saetze --heapgrenze 1536: Kopfzeile nacheinander, rc 2",
    s13.rc === 2 && s13.out.includes("Parallel 1 (nacheinander), Heapgrenze 1536 MB"), true)

  // ------------------------------------------------- Speicherwache (MO-198)
  // Die Wache ist klebend: nach der ersten Speichertoetung startet in diesem
  // Prozess kein Aufruf mit speicherMb mehr. Darum laufen die Proben in einem
  // eigenen Kindprozess, damit dieser Zustand keine andere Probe trifft.
  // 9999999 MB liegt ueber jedem Gesamtspeicher: die Maschine gilt als knapp,
  // ohne dass Speicher belegt wird. 1 MB ist der Gegenwert.
  p.abschnitt("Speicherwache (MO-198)")
  const schwelle = baustein?.speicherSchwelle ?? (() => { throw new Error("fehlt") })
  p.gleich("W1 speicherSchwelle: null, 1, 9999999 geben 3072, 1, 9999999",
    [null, "1", "9999999"].map((r) => String(wert(schwelle, r))).join(","), "3072,1,9999999")
  p.gleich("W2 speicherSchwelle: leer, 0, 1e3, 0x10, 10000000, 1.5 werfen mit BENEOS_SPEICHER_MIN_MB needs",
    ["", "0", "1e3", "0x10", "10000000", "1.5"].map((r) => meldung(schwelle, r).startsWith("BENEOS_SPEICHER_MIN_MB needs")).join(","),
    "true,true,true,true,true,true")
  const WACHE_PROBE = skript("wache-probe.mjs", [
    'import { existsSync } from "node:fs"',
    'import { join } from "node:path"',
    "const [url, dir] = process.argv.slice(2)",
    "const kl = await import(url)",
    "const aus = { vorher: kl.wacheStand() }",
    'const g = await kl.fahreKind(dir, "sauber.mjs", { speicherMb: 1 })',
    "aus.gegen = { rc: g.rc, getoetet: g.getoetet, grund: g.grund, stand: kl.wacheStand() }",
    // Takt-Weg: beim Start genug Speicher (Messnaht), erst wenn der Enkel
    // seinen Halter gestartet hat, faellt die Messung auf 0.
    "kl.wacheMessungFuerTest(() => Number.MAX_SAFE_INTEGER)",
    'const rp = kl.fahreKind(dir, "enkel.mjs", { zeitgrenze: 120000, speicherMb: 9999999, args: [join(dir, "wache-enkel.json")] })',
    'for (let i = 0; i < 400 && !existsSync(join(dir, "wache-enkel.json")); i++) await new Promise((f) => setTimeout(f, 50))',
    "aus.vorMangel = kl.wacheStand()",
    // W7 ohne Uhr und ohne Zeitlage (MO-214): die erste Toetung macht der echte
    // Takt. Seine Messung reiht zwei Takte von Hand als Microtask ein; der laeuft
    // nach dem Takt und vor jedem exit- oder close-Ereignis, das Kind steht also
    // sicher noch unter Wache, wie schnell die Wurzel auch endet. Eine zweite
    // Toetung zaehlt hoch. Die Handtakte messen selbst wieder 0.
    "let w7 = null",
    "kl.wacheMessungFuerTest(() => {",
    "  if (w7 === null) {",
    '    w7 = "warte"',
    "    queueMicrotask(() => {",
    "      const vor = kl.wacheStand()",
    "      kl.wacheTaktJetzt(); kl.wacheTaktJetzt()",
    "      w7 = { bewacht: vor.bewacht, vorher: vor.toetungen, nachher: kl.wacheStand().toetungen }",
    "    })",
    "  }",
    "  return 0",
    "})",
    'for (let i = 0; i < 800 && (w7 === null || w7 === "warte"); i++) await new Promise((f) => setTimeout(f, 50))',
    // Kam kein Takt (S3423, Takt nie gestellt), toeten die Handtakte wie vor
    // MO-214, damit der Lauf nicht bis zur Zeitgrenze steht. Die Marke "hand"
    // haelt die Naht davon ab, noch einen Microtask einzureihen; vorher 0 macht W7 rot.
    "if (w7 === null) {",
    '  w7 = "hand"',
    "  const vor = kl.wacheStand()",
    "  kl.wacheTaktJetzt(); kl.wacheTaktJetzt()",
    "  w7 = { bewacht: vor.bewacht, vorher: vor.toetungen, nachher: kl.wacheStand().toetungen }",
    "}",
    "aus.takte = w7",
    "const r = await rp",
    "kl.wacheMessungFuerTest(null)",
    "aus.tot = { getoetet: r.getoetet, grund: r.grund, ms: r.ms, art: kl.einordnen(r), erklaere: kl.erklaere(r, 120000), stand: kl.wacheStand() }",
    'const s = await kl.fahreKind(dir, "enkel.mjs", { zeitgrenze: 120000, speicherMb: 1, args: [join(dir, "wache-zwei.json")] })',
    'aus.sofort = { gestartet: existsSync(join(dir, "wache-zwei.json")), rc: s.rc, getoetet: s.getoetet, grund: s.grund, ms: s.ms, signal: s.signal, tempRest: s.tempRest,',
    "  form: s.rot instanceof Set && s.gruen instanceof Set && s.doppelt instanceof Set && Array.isArray(s.stderr) && Array.isArray(s.ausgabe), art: kl.einordnen(s) }",
    "aus.sofortMarke = { feld: s.gestartet, erklaere: kl.erklaere(s, 120000), echterLauf: r.gestartet }",
    'const o = await kl.fahreKind(dir, "sauber.mjs", {})',
    "aus.ohne = { rc: o.rc, getoetet: o.getoetet, grund: o.grund }",
    "aus.ende = kl.wacheStand()",
    "console.log(JSON.stringify(aus))",
  ].join("\n") + "\n")
  const wacheVorher = process.platform === "win32" ? halter() : []
  const wp = baustein
    ? spawnSync(process.execPath, ["--no-warnings", join(ordner, WACHE_PROBE), new URL("./kindlauf.mjs", import.meta.url).href, ordner],
      { cwd: ordner, encoding: "utf8", timeout: 180000, env: { ...process.env, BENEOS_SPEICHER_MIN_MB: "1e3" } })
    : null
  let w = null
  try { w = JSON.parse(String(wp?.stdout ?? "").trim().split("\n").pop()) } catch { w = { fehler: String(wp?.stderr ?? "").slice(0, 400) } }
  p.gleich("W3 Import und Laeufe bei BENEOS_SPEICHER_MIN_MB=1e3: kindlauf liest die Umgebung nicht", wp?.status === 0 && !w?.fehler, true)
  p.gleich("W3 vor dem ersten Lauf: keine Wache, kein Takt", JSON.stringify(w?.vorher), JSON.stringify({ bewacht: 0, takt: false, toetungen: 0, aus: false }))
  p.gleich("W4 Gegenwert speicherMb 1: sauber, nicht getoetet, kein Grund", [w?.gegen?.rc, w?.gegen?.getoetet, w?.gegen?.grund].join(","), "0,false,")
  p.gleich("W4 Gegenwert: danach kein Kind unter Wache, Takt aus", w?.gegen?.stand?.bewacht === 0 && w?.gegen?.stand?.takt === false, true)
  p.gleich("W5 vor dem Mangel: Enkel gestartet und unter Wache, Takt laeuft, keine Toetung",
    JSON.stringify(w?.vorMangel), JSON.stringify({ bewacht: 1, takt: true, toetungen: 0, aus: false }))
  p.gleich("W5 speicherMb 9999999: getoetet mit grund SPEICHER, Art zeitgrenze",
    [w?.tot?.getoetet, w?.tot?.grund, w?.tot?.art].join(","), "true,SPEICHER,zeitgrenze")
  p.gleich("W5 speicherMb 9999999: beendet nach unter 40 s (Takt 2 s plus Baumerfassung)", typeof w?.tot?.ms === "number" && w.tot.ms < 40000, true)
  p.gleich("W6 erklaere nennt den gemessenen Speicher und die Schwelle",
    /^getoetet \(Speicher: [\d.]+ GB frei unter [\d.]+ GB\) nach /.test(String(w?.tot?.erklaere)), true)
  p.gleich("W7 kein Doppeltoeten: zwei Takte nach der Toetung, Kind noch unter Wache, bleibt eine Toetung",
    JSON.stringify(w?.takte), JSON.stringify({ bewacht: 1, vorher: 1, nachher: 1 }))
  p.gleich("W7 nach dem Ende: genau eine Toetung", w?.tot?.stand?.toetungen, 1)
  p.gleich("W8 der Takt endet, wenn kein Kind mehr unter Wache steht", w?.tot?.stand?.takt === false && w?.tot?.stand?.bewacht === 0, true)
  p.gleich("W9 klebend: der naechste Aufruf mit speicherMb startet nicht, auch mit Schwelle 1", w?.sofort?.gestartet, false)
  p.gleich("W9 klebend: volles Sofortergebnis", JSON.stringify(w?.sofort),
    JSON.stringify({ gestartet: false, rc: 1, getoetet: true, grund: "SPEICHER", ms: 0, signal: null, tempRest: null, form: true, art: "zeitgrenze" }))
  // K9 Befund 1: ein nicht gestarteter Aufruf darf nicht als gemessener,
  // getoeteter Lauf "nach 0.0 s" erscheinen.
  p.gleich("W14 Sofortergebnis traegt gestartet false, erklaere sagt nicht gestartet, ein echter Lauf traegt kein Feld",
    [w?.sofortMarke?.feld, /^nicht gestartet \(Speicher: [\d.]+ GB frei unter [\d.]+ GB\)$/.test(String(w?.sofortMarke?.erklaere)), w?.sofortMarke?.echterLauf].join(","),
    "false,true,")
  p.gleich("W10 ohne speicherMb nicht klebend: der Lauf startet und ist sauber", [w?.ohne?.rc, w?.ohne?.getoetet, w?.ohne?.grund].join(","), "0,false,")
  p.gleich("W10 am Ende: eine Toetung, Takt aus", w?.ende?.toetungen === 1 && w?.ende?.takt === false && w?.ende?.aus === true, true)
  if (process.platform === "win32") {
    const uebrigW = halter().filter((h) => !wacheVorher.includes(h))
    p.gleich("W11 der native Halter des Enkels lebt nach der Speichertoetung nicht mehr", uebrigW.length, 0)
  }
  // Der Laeufer prueft den Wert beim Start, vor jeder Kopie (plan-v2 K4d).
  const mitSpeicher = (roh, ...args) => mitLaeufer("tools/stream-sabotagen.mjs", roh, ...args)
  const mitLaeufer = (laeufer, roh, ...args) => {
    const temp = mkdtempSync(join(ordner, "temp-"))
    return new Promise((fertig) => execFile(process.execPath, ["--no-warnings", laeufer, ...args],
      { cwd: WURZEL, maxBuffer: 16 * 1024 * 1024, env: { ...process.env, TEMP: temp, TMP: temp, TMPDIR: temp, BENEOS_SPEICHER_MIN_MB: roh } },
      (e, out) => fertig({ rc: e ? e.code : 0, out: String(out), kopien: readdirSync(temp).filter((n) => n.startsWith("stream-sabotage-")).length })))
  }
  const w12 = await mitSpeicher("1e3", "--satz", "heilung", "--zeitgrenze", "1")
  p.gleich("W12 BENEOS_SPEICHER_MIN_MB=1e3: rc 64 mit Meldung, keine Sabotage gelaufen, keine Kopie angelegt",
    w12.rc === 64 && w12.out.includes("BENEOS_SPEICHER_MIN_MB needs") && !w12.out.includes("NICHT PRUEFBAR S") && w12.kopien === 0, true)
  // Liegt der Speicher schon beim Aufruf unter der Schwelle, startet der Lauf
  // nicht, in einem frischen Prozess ohne Sperre und mit echter Messung. Ohne
  // diese Pruefung entgingen Laeufe unter einem Takt der Wache (K4a, Nachtrag).
  const KURZ_PROBE = skript("wache-kurz.mjs", [
    'import { existsSync } from "node:fs"',
    'import { join } from "node:path"',
    "const [url, dir] = process.argv.slice(2)",
    "const kl = await import(url)",
    'const r = await kl.fahreKind(dir, "enkel.mjs", { zeitgrenze: 120000, speicherMb: 9999999, args: [join(dir, "wache-kurz.json")] })',
    'console.log(JSON.stringify({ gestartet: existsSync(join(dir, "wache-kurz.json")), getoetet: r.getoetet, grund: r.grund, ms: r.ms, aus: kl.wacheStand().aus }))',
  ].join("\n") + "\n")
  const wk = baustein
    ? spawnSync(process.execPath, ["--no-warnings", join(ordner, KURZ_PROBE), new URL("./kindlauf.mjs", import.meta.url).href, ordner],
      { cwd: ordner, encoding: "utf8", timeout: 60000 })
    : null
  p.gleich("W13 Speicher schon beim Aufruf unter der Schwelle: der Lauf startet nicht, Sperre steht",
    String(wk?.stdout ?? "").trim().split("\n").pop(), JSON.stringify({ gestartet: false, getoetet: true, grund: "SPEICHER", ms: 0, aus: true }))

  // K9 Befunde 5 und 6: je ein frischer Prozess, denn Sperre und Zaehler
  // gelten je Prozess. "offen": die Wurzel endet nach 1 s, ein Ping-Enkel haelt
  // ihr stdout noch rund 3 s offen, close steht so lange aus. "uhr": die Uhr toetet
  // zuerst, danach ein Takt im Mangel. "takt" (MO-211, uebernimmt MO-198 W7b):
  // der Takt toetet sofort nach dem Start, und die Baumtoetung endet erst, wenn
  // die Uhr gefeuert hat. Dafuer ersetzt ein Halteprozess die PowerShell; er
  // sendet exit immer asynchron, sobald uhrStand().feuer 1 ist, spaetestens
  // nach 10 s. So haengt die Probe an keinem Zeitabstand mehr.
  skript("haengt600.mjs", "setTimeout(() => {}, 600000)\n")
  skript("offen.mjs", 'import { spawn } from "node:child_process"\nimport { writeFileSync } from "node:fs"\n' +
    'spawn("cmd.exe", ["/c", "ping -n 5 -w 1328 127.0.0.1"], { stdio: "inherit" })\n' +
    // Erst wenn cmd den Ping gestartet hat, ueberlebt er die Wurzel (Lauf 5:
    // ohne Wartezeit kam close sofort, das Fenster war zu).
    'setTimeout(() => { writeFileSync(process.argv[2], "{}"); process.exit(0) }, 1000)\n')
  const FENSTER = skript("wache-fenster.mjs", [
    'import { existsSync } from "node:fs"',
    'import { join } from "node:path"',
    'import * as m from "node:module"',
    'import { EventEmitter } from "node:events"',
    // Vor dem Ersatz angelegt, damit er erst ueber m.syncBuiltinESMExports ankommt.
    'import "node:child_process"',
    "const [url, dir, art] = process.argv.slice(2)",
    "let kl = null",
    "let ps = 0",
    'if (art === "takt") {',
    '  const cp = m.createRequire(import.meta.url)("node:child_process")',
    "  const echt = cp.spawn",
    "  cp.spawn = (cmd, args, ...rest) => {",
    '    if (cmd !== "powershell" || !String(args?.[args.length - 1] ?? "").includes("function Waehle")) return echt(cmd, args, ...rest)',
    "    ps += 1",
    "    const h = new EventEmitter()",
    "    h.kill = () => true",
    "    const t0 = Date.now()",
    "    const iv = setInterval(() => {",
    '      if (kl?.uhrStand().feuer === 1 || Date.now() - t0 > 10000) { clearInterval(iv); h.emit("exit", 0) }',
    "    }, 20)",
    "    return h",
    "  }",
    "  m.syncBuiltinESMExports()",
    "}",
    "kl = await import(url)",
    "const warte = (ms) => new Promise((f) => setTimeout(f, ms))",
    "const bis = async (fn, n, ms) => { for (let i = 0; i < n && !fn(); i++) await warte(ms) }",
    'const marke = join(dir, "fenster-" + art + ".json")',
    "kl.wacheMessungFuerTest(() => Number.MAX_SAFE_INTEGER)",
    "const aus = {}",
    'if (art === "offen") {',
    "  const kinder = new Set()",
    '  const rp = kl.fahreKind(dir, "offen.mjs", { zeitgrenze: 120000, speicherMb: 9999999, kinder, args: [marke] })',
    "  const kind = [...kinder][0]",
    "  await bis(() => kind.exitCode !== null, 400, 25)",
    "  kl.wacheMessungFuerTest(() => 0)",
    "  kl.wacheTaktJetzt()",
    "  aus.fenster = { exit: kind.exitCode, stand: kl.wacheStand() }",
    "  const r = await rp",
    "  aus.r = { rc: r.rc, getoetet: r.getoetet, grund: r.grund, lang: r.ms >= 3000 }",
    '} else if (art === "uhr") {',
    '  const rp = kl.fahreKind(dir, "enkel.mjs", { zeitgrenze: 3000, speicherMb: 9999999, args: [marke] })',
    "  await bis(() => kl.uhrStand().toetungen === 1, 1000, 10)",
    "  const vor = kl.wacheStand()",
    "  kl.wacheMessungFuerTest(() => 0)",
    "  kl.wacheTaktJetzt()",
    "  aus.uhr = { bewacht: vor.bewacht, uhr: kl.uhrStand(), wache: kl.wacheStand().toetungen }",
    "  const r = await rp",
    '  aus.r = { getoetet: r.getoetet, speicher: r.grund === "SPEICHER" }',
    "} else {",
    // Ohne await zwischen Start und Takt: der Takt toetet sicher vor der Uhr.
    '  const rp = kl.fahreKind(dir, "haengt600.mjs", { zeitgrenze: 1500, speicherMb: 9999999 })',
    "  kl.wacheMessungFuerTest(() => 0)",
    "  kl.wacheTaktJetzt()",
    "  const r = await rp",
    "  aus.takt = { wache: kl.wacheStand().toetungen, uhr: kl.uhrStand(), ps }",
    "  aus.r = { getoetet: r.getoetet, grund: r.grund }",
    "}",
    "kl.wacheMessungFuerTest(null)",
    "console.log(JSON.stringify(aus))",
  ].join("\n") + "\n")
  const fenster = (art) => {
    const f = baustein
      ? spawnSync(process.execPath, ["--no-warnings", join(ordner, FENSTER), new URL("./kindlauf.mjs", import.meta.url).href, ordner, art],
        { cwd: ordner, encoding: "utf8", timeout: 60000 })
      : null
    try { return JSON.parse(String(f?.stdout ?? "").trim().split("\n").pop()) } catch { return { fehler: String(f?.stderr ?? "").slice(0, 400) } }
  }
  if (process.platform === "win32") {
    const fo = fenster("offen")
    p.gleich("W17 Wurzel beendet, close steht aus (Enkel haelt stdout): der Takt im Mangel setzt die Sperre, toetet nicht",
      JSON.stringify(fo?.fenster), JSON.stringify({ exit: 0, stand: { bewacht: 1, takt: true, toetungen: 0, aus: true } }))
    p.gleich("W17 das Ergebnis der Wurzel gilt: rc 0, nicht getoetet, kein Grund, close kam erst nach dem Enkel",
      JSON.stringify(fo?.r), JSON.stringify({ rc: 0, getoetet: false, grund: null, lang: true }))
  }
  const fu = fenster("uhr")
  p.gleich("W7c Uhr zuerst: ein Takt im Mangel danach toetet nicht noch einmal",
    JSON.stringify(fu?.uhr), JSON.stringify({ bewacht: 1, uhr: { feuer: 1, toetungen: 1 }, wache: 0 }))
  p.gleich("W7c Uhr zuerst: getoetet an der Zeitgrenze, nicht wegen Speicher", JSON.stringify(fu?.r), JSON.stringify({ getoetet: true, speicher: false }))
  const ft = fenster("takt")
  p.gleich("W7b Takt zuerst: die Uhr feuert waehrend der Baumtoetung und toetet nicht noch einmal",
    JSON.stringify(ft?.takt), JSON.stringify({ wache: 1, uhr: { feuer: 1, toetungen: 0 }, ps: 1 }))
  p.gleich("W7b Takt zuerst: getoetet wegen Speicher", JSON.stringify(ft?.r), JSON.stringify({ getoetet: true, grund: "SPEICHER" }))

  // K9 Befund 7: beide Laeufer mit gueltiger Schwelle, die sicher knapp ist.
  const w15 = await mitSpeicher("9999999", "--satz", "heilung")
  p.gleich("W15 stream-sabotagen bei 9999999: rc 2, Kopfzeile nennt die Grenze, Grundlauf nicht gestartet wegen Speicher",
    w15.rc === 2 && w15.out.includes("Speichergrenze 9999999 MB") && w15.out.includes("nicht gestartet (Speicher:"), true)
  const w16 = await mitLaeufer("tools/bench-sabotagen.mjs", "9999999", "--bench", "doppelnamen")
  p.gleich("W16 bench-sabotagen bei 9999999: rc 2, Kopfzeile nennt die Grenze, Grundlauf nicht gestartet wegen Speicher",
    w16.rc === 2 && w16.out.includes("Speichergrenze 9999999 MB") && w16.out.includes("NICHT PRUEFBAR doppelnamen: Grundlauf getoetet: nicht gestartet (Speicher:"), true)
  const w16b = await mitLaeufer("tools/bench-sabotagen.mjs", "1e3", "--bench", "doppelnamen")
  p.gleich("W16 bench-sabotagen bei 1e3: rc 64 mit Meldung, kein Benchlauf",
    w16b.rc === 64 && w16b.out.includes("BENEOS_SPEICHER_MIN_MB needs") && !w16b.out.includes("Speichergrenze"), true)

  // ------------------------------------------------------------ MO-210 Spawn
  // K9 Befund 3 aus MO-198: scheitert spawn("powershell") in toete synchron
  // (CreateProcess im Speichermangel), lehnte das Versprechen ab, niemand nahm
  // es bis zum Exit-Callback ab, und der Laeufer endete mit 1 ohne Ergebnis.
  // Die Probe ersetzt spawn vor dem Import ueber syncBuiltinESMExports; execFile
  // ruft intern die modullokale spawn und startet das Kind echt. Der statische
  // Import von node:child_process legt den ESM-Namensraum vor dem Ersatz an; ohne
  // ihn entstuende er erst beim Import von kindlauf.mjs, der Ersatz kaeme auch
  // ohne syncBuiltinESMExports an, und Sabotage S210d bliebe gruen. Das JSON kommt
  // aus dem exit-Ereignis, denn ohne Fang laeuft hinter dem naechsten await
  // nichts mehr. Das Kind wartet 600 s: es endet nie von selbst innerhalb der Frist.
  p.abschnitt("MO-210 Spawn: PowerShell startet nicht")
  // Kalt-Review B1: ein Ping-Enkel unter cmd erbt stdout und ueberlebt die
  // Wurzel rund 8 s. Arbeitsordner ausserhalb des Probenordners, damit er
  // dessen Abraeumen nicht sperrt.
  skript("erbe.mjs", 'import { spawn } from "node:child_process"\n' +
    'spawn("cmd.exe", ["/c", "ping -n 9 -w 1329 127.0.0.1"], { cwd: process.env.SystemRoot ?? "C:\\\\", stdio: "inherit" })\n' +
    "setTimeout(() => {}, 600000)\n")
  const SPAWNFEHLER = skript("wache-spawnfehler.mjs", [
    'import { createRequire, syncBuiltinESMExports } from "node:module"',
    'import "node:child_process"',
    "const [url, dir, art] = process.argv.slice(2)",
    'const cp = createRequire(import.meta.url)("node:child_process")',
    "const echt = cp.spawn",
    "let wuerfe = 0",
    'cp.spawn = (cmd, ...rest) => { if (cmd !== "powershell") return echt(cmd, ...rest); wuerfe += 1; throw Object.assign(new Error("spawn ENOMEM (MO-210 Probe)"), { code: "ENOMEM", errno: -12, syscall: "spawn" }) }',
    "syncBuiltinESMExports()",
    "const kl = await import(url)",
    "const aus = { r: [] }",
    'process.on("exit", (c) => { aus.code = c; aus.wuerfe = wuerfe; aus.wache = kl.wacheStand(); aus.uhr = kl.uhrStand(); console.log(JSON.stringify(aus)) })',
    "const knapp = (r) => ({ getoetet: r.getoetet, grund: r.grund })",
    'if (art === "uhr") {',
    '  aus.r.push(knapp(await kl.fahreKind(dir, "haengt600.mjs", { zeitgrenze: 2500 })))',
    '} else if (art === "erbe") {',
    "  const t0 = Date.now()",
    '  aus.r.push(knapp(await kl.fahreKind(dir, "erbe.mjs", { zeitgrenze: 2500 })))',
    "  aus.wandMs = Date.now() - t0",
    "} else {",
    "  const laeufe = []",
    '  for (let i = 0; i < (art === "zwei" ? 2 : 1); i++) laeufe.push(kl.fahreKind(dir, "haengt600.mjs", { zeitgrenze: 120000, speicherMb: 1 }))',
    "  await new Promise((f) => setTimeout(f, 800))",
    "  kl.wacheMessungFuerTest(() => 0)",
    "  kl.wacheTaktJetzt()",
    "  for (const r of await Promise.all(laeufe)) aus.r.push(knapp(r))",
    "}",
  ].join("\n") + "\n")
  // Frist 15 s: der gruene Weg braucht rund 1 bis 4 s. Unter einer Sabotage, die
  // das Kind nicht beendet, schlaegt sie zu, und das JSON fehlt.
  const spawnfehler = (art) => {
    const f = baustein
      ? spawnSync(process.execPath, ["--no-warnings", join(ordner, SPAWNFEHLER), new URL("./kindlauf.mjs", import.meta.url).href, ordner, art],
        { cwd: ordner, encoding: "utf8", timeout: 15000 })
      : null
    try { return JSON.parse(String(f?.stdout ?? "").trim().split("\n").pop()) } catch { return { fehler: String(f?.stderr ?? "").slice(0, 400) } }
  }
  // Nur unter Windows startet toete PowerShell; sonst gibt es diesen Weg nicht.
  if (process.platform === "win32") {
    const st = spawnfehler("takt")
    p.gleich("W18 Takt, PowerShell startet nicht: der Lauf endet mit Ergebnis, getoetet wegen Speicher",
      JSON.stringify({ code: st?.code, r: st?.r }), JSON.stringify({ code: 0, r: [{ getoetet: true, grund: "SPEICHER" }] }))
    // Die Marken stehen vor dem Aufruf von toete (Planpruefung B3); bewacht von S210i und S210j.
    p.gleich("W18b Takt, PowerShell startet nicht: eine Toetung, Sperre steht",
      JSON.stringify({ toetungen: st?.wache?.toetungen, aus: st?.wache?.aus }), JSON.stringify({ toetungen: 1, aus: true }))
    p.gleich("W18c Takt: der Ersatz fuer spawn hat toete erreicht, ein Wurf", st?.wuerfe, 1)
    const su = spawnfehler("uhr")
    p.gleich("W19 Uhr, PowerShell startet nicht: der Lauf endet mit Ergebnis, getoetet an der Zeitgrenze, ein Wurf",
      JSON.stringify({ code: su?.code, r: su?.r, uhr: su?.uhr?.toetungen, wuerfe: su?.wuerfe }),
      JSON.stringify({ code: 0, r: [{ getoetet: true, grund: null }], uhr: 1, wuerfe: 1 }))
    const sz = spawnfehler("zwei")
    p.gleich("W20 Takt mit zwei Waechtern, PowerShell startet nie: beide Laeufe enden mit Ergebnis wegen Speicher",
      JSON.stringify({ code: sz?.code, r: sz?.r, wuerfe: sz?.wuerfe }),
      JSON.stringify({ code: 0, r: [{ getoetet: true, grund: "SPEICHER" }, { getoetet: true, grund: "SPEICHER" }], wuerfe: 1 }))
    // Ohne Freigabe der Pipes kaeme das Ergebnis erst mit dem Ende des Pings
    // (rund 8 s); mit ihr kurz nach der Zeitgrenze von 2,5 s.
    const se = spawnfehler("erbe")
    p.gleich("W22 Uhr, PowerShell startet nicht, ein Enkel haelt stdout: das Ergebnis kommt vor dem Ende des Enkels",
      JSON.stringify({ code: se?.code, r: se?.r, wuerfe: se?.wuerfe, vor6s: se?.wandMs < 6000 }),
      JSON.stringify({ code: 0, r: [{ getoetet: true, grund: null }], wuerfe: 1, vor6s: true }))
  }

  // ------------------------------------------------------------ MO-211 Takt
  p.abschnitt("MO-211 Takt: eine PowerShell je Takt")
  // Die Naht zaehlt nur Baumtoetungen (Skript mit "function Waehle"). "zaehle"
  // reicht sie an den echten spawn durch, "haelt" liefert einen Halteprozess,
  // der nach 100 ms asynchron exit sendet und nichts toetet: dann beendet nur
  // der Rueckfall in ende() die Kinder. "leer" prueft einen Takt ohne Mangel.
  const TAKTPS = skript("wache-takt-ps.mjs", [
    'import * as m from "node:module"',
    'import { EventEmitter } from "node:events"',
    'import "node:child_process"',
    "const [url, dir, art] = process.argv.slice(2)",
    'const cp = m.createRequire(import.meta.url)("node:child_process")',
    "const echt = cp.spawn",
    "let ps = 0",
    "cp.spawn = (cmd, args, ...rest) => {",
    '  if (cmd !== "powershell" || !String(args?.[args.length - 1] ?? "").includes("function Waehle")) return echt(cmd, args, ...rest)',
    "  ps += 1",
    '  if (art !== "haelt") return echt(cmd, args, ...rest)',
    "  const h = new EventEmitter()",
    "  h.kill = () => true",
    '  setTimeout(() => h.emit("exit", 0), 100)',
    "  return h",
    "}",
    "m.syncBuiltinESMExports()",
    "const kl = await import(url)",
    "const aus = { r: [] }",
    'process.on("exit", (c) => { aus.code = c; aus.ps = ps; aus.toetungen = kl.wacheStand().toetungen; console.log(JSON.stringify(aus)) })',
    "const knapp = (r) => ({ getoetet: r.getoetet, grund: r.grund })",
    'if (art === "leer") {',
    '  const rp = kl.fahreKind(dir, "haengt600.mjs", { zeitgrenze: 1500, speicherMb: 1 })',
    "  kl.wacheMessungFuerTest(() => Number.MAX_SAFE_INTEGER)",
    "  kl.wacheTaktJetzt()",
    "  aus.psNachTakt = ps",
    "  aus.r.push(knapp(await rp))",
    "} else {",
    "  const laeufe = []",
    '  for (let i = 0; i < 3; i++) laeufe.push(kl.fahreKind(dir, "haengt600.mjs", { zeitgrenze: 120000, speicherMb: 1 }))',
    "  await new Promise((f) => setTimeout(f, 800))",
    "  kl.wacheMessungFuerTest(() => 0)",
    "  kl.wacheTaktJetzt()",
    "  for (const r of await Promise.all(laeufe)) aus.r.push(knapp(r))",
    "}",
  ].join("\n") + "\n")
  // Frist 15 s: der gruene Weg braucht wenige Sekunden. Endet ein Kind nicht,
  // schlaegt die Frist zu, und das JSON fehlt.
  const taktPs = (art) => {
    const f = baustein
      ? spawnSync(process.execPath, ["--no-warnings", join(ordner, TAKTPS), new URL("./kindlauf.mjs", import.meta.url).href, ordner, art],
        { cwd: ordner, encoding: "utf8", timeout: 15000 })
      : null
    try { return JSON.parse(String(f?.stdout ?? "").trim().split("\n").pop()) } catch { return { fehler: String(f?.stderr ?? "").slice(0, 400) } }
  }
  const SP3 = [{ getoetet: true, grund: "SPEICHER" }, { getoetet: true, grund: "SPEICHER" }, { getoetet: true, grund: "SPEICHER" }]
  const tl = taktPs("leer")
  p.gleich("W25 ein Takt ohne faellige Wache startet keine PowerShell",
    JSON.stringify({ psNachTakt: tl?.psNachTakt, toetungen: tl?.toetungen }), JSON.stringify({ psNachTakt: 0, toetungen: 0 }))
  if (process.platform === "win32") {
    const tz = taktPs("zaehle")
    p.gleich("W23 Takt mit drei Waechtern: eine PowerShell, drei Ergebnisse wegen Speicher",
      JSON.stringify({ code: tz?.code, ps: tz?.ps, r: tz?.r, toetungen: tz?.toetungen }),
      JSON.stringify({ code: 0, ps: 1, r: SP3, toetungen: 3 }))
    const th = taktPs("haelt")
    p.gleich("W26 Halteprozess toetet nicht: ende() beendet alle drei Kinder in der Frist",
      JSON.stringify({ code: th?.code, r: th?.r }), JSON.stringify({ code: 0, r: SP3 }))
  }

  // ------------------------------------------------------------ MO-210 Start
  // Planpruefung B7: wirft execFile in fahreKind synchron (hier die
  // Argumentpruefung an einem Nullbyte im Verzeichnis, im Ernstfall CreateProcess),
  // lehnte fahreKind ab, und Kind-Temp samt Besitzermarke blieben liegen. Ein
  // frischer Prozess mit eigenem Temp, damit nur die eigenen Reste zaehlen.
  p.abschnitt("MO-210 Start: das Kind startet nicht")
  const STARTFEHLER = skript("start-fehler.mjs", [
    'import { readdirSync } from "node:fs"',
    'import { tmpdir } from "node:os"',
    "const kl = await import(process.argv[2])",
    "let r = null",
    "let abgelehnt = null",
    'try { r = await kl.fahreKind("x\\0y", "a.mjs") } catch (e) { abgelehnt = String(e?.code ?? e) }',
    "const reste = readdirSync(tmpdir()).filter((n) => n.startsWith(kl.KIND_TEMP_PRAEFIX)).length",
    // MO-214: der asynchrone Startfehler (fehlendes Verzeichnis), Reste getrennt gezaehlt.
    "let abgelehnt2 = null",
    'try { await kl.fahreKind(tmpdir() + "/gibtsnicht-mo214", "a.mjs") } catch (e) { abgelehnt2 = String(e?.code ?? e) }',
    "const reste2 = readdirSync(tmpdir()).filter((n) => n.startsWith(kl.KIND_TEMP_PRAEFIX)).length - reste",
    "console.log(JSON.stringify({ abgelehnt, r: r && { gestartet: r.gestartet, getoetet: r.getoetet, grund: r.grund }, reste, text: r ? kl.erklaere(r) : null, abgelehnt2, reste2 }))",
  ].join("\n") + "\n")
  const startTemp = mkdtempSync(join(ordner, "start-"))
  const sf = baustein
    ? spawnSync(process.execPath, ["--no-warnings", join(ordner, STARTFEHLER), new URL("./kindlauf.mjs", import.meta.url).href],
      { cwd: ordner, encoding: "utf8", timeout: 15000, env: { ...process.env, TEMP: startTemp, TMP: startTemp, TMPDIR: startTemp } })
    : null
  let sfr = null
  try { sfr = JSON.parse(String(sf?.stdout ?? "").trim().split("\n").pop()) } catch { sfr = { fehler: String(sf?.stderr ?? "").slice(0, 400) } }
  p.gleich("W21 Startfehler (Nullbyte im Verzeichnis): fahreKind liefert ein Ergebnis, nicht gestartet, Grund ist der Fehlercode",
    JSON.stringify({ abgelehnt: sfr?.abgelehnt, r: sfr?.r }),
    JSON.stringify({ abgelehnt: null, r: { gestartet: false, getoetet: true, grund: "ERR_INVALID_ARG_VALUE" } }))
  p.gleich("W21b Startfehler: kein Kind-Temp und keine Besitzermarke bleiben liegen", sfr?.reste, 0)
  p.gleich("W21c Startfehler: erklaere sagt nicht gestartet mit dem Fehlercode",
    String(sfr?.text ?? "").startsWith("nicht gestartet (ERR_INVALID_ARG_VALUE)"), true)
  p.gleich("S5 Startfehler: kein Kind-Temp und keine Besitzermarke bleiben liegen",
    JSON.stringify({ abgelehnt2: sfr?.abgelehnt2, reste2: sfr?.reste2 }), JSON.stringify({ abgelehnt2: null, reste2: 0 }))
} finally {
  if (SPUR_VORHER === undefined) delete process.env.BENEOS_KINDLAUF_SPUR; else process.env.BENEOS_KINDLAUF_SPUR = SPUR_VORHER
  rmSync(ordner, { recursive: true, force: true })
}

/*
 * NICHT PRUEFBAR AN DIESEM SATZ: welche Zeile den einen Abbruch ausgeloest
 * hat. Der Lauf verwarf stderr, und der Baum von damals (mitten im Merge,
 * nicht committet) ist nicht wiederherstellbar. Ab jetzt steht die Ursache
 * eines solchen Abbruchs in der Befundzeile.
 */

p.ende()
