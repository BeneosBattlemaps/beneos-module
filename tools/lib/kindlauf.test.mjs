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

import { mkdtempSync, writeFileSync, rmSync, readFileSync, existsSync, mkdirSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, dirname, basename } from "node:path"
import { fileURLToPath } from "node:url"
import { execFile, spawnSync } from "node:child_process"
import { pruefstand } from "./foundry-attrappe.mjs"

const p = pruefstand("kindlauf: jeder Ausgang eines Satzprozesses hat genau eine Art")

let baustein = null
try { baustein = await import("./kindlauf.mjs") } catch (_) { /* rot unten */ }
p.gleich("tools/lib/kindlauf.mjs liefert fahreKind", typeof baustein?.fahreKind, "function")
p.gleich("tools/lib/kindlauf.mjs liefert einordnen", typeof baustein?.einordnen, "function")

const ordner = mkdtempSync(join(tmpdir(), "kindlauf-"))
const skript = (name, text) => { writeFileSync(join(ordner, name), text); return name }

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
  '  TMPDIR: process.env.TMPDIR ?? null, marke: existsSync(tmpdir() + ".besitzer") }))\n' + ende
const TEMPHAENGT = skript("temphaengt.mjs", TEMPKIND("setInterval(() => {}, 1000)\n"))
const TEMPSAUBER = skript("tempsauber.mjs", TEMPKIND('console.log("  ok   eins")\n'))
// Ein Halter wie im echten Fall (Kalt-Review MO-132): das Kind startet eine
// Shell, die Shell ein natives Programm. Stirbt das Kind, stirbt die Shell mit
// ihm (Job-Objekt von libuv), das Programm lebt als Waise weiter und haelt das
// Kind-Temp als Arbeitsverzeichnis. Ein Node-Enkel taugt dafuer nicht: er
// stirbt ueber das Job-Objekt mit, die Probe waere auch ohne Baumkill gruen.
const HALTER_ZEICHEN = "-w 1327"
const ENKEL = skript("enkel.mjs", 'import { spawn } from "node:child_process"\nimport { writeFileSync } from "node:fs"\nimport { tmpdir } from "node:os"\n' +
  `const e = spawn("cmd.exe", ["/c", "ping -n 40 ${HALTER_ZEICHEN} 127.0.0.1"], { cwd: tmpdir(), stdio: "ignore",\n` +
  '  env: Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k))) })\n' +
  'writeFileSync(process.argv[2], JSON.stringify({ shell: e.pid, tmp: tmpdir() }))\nsetInterval(() => {}, 1000)\n')
// PIDs lebender Halter dieser Probe, erkannt an ihrer Kommandozeile.
const halter = () => String(spawnSync("powershell", ["-NoProfile", "-NonInteractive", "-Command",
  `Get-CimInstance Win32_Process -Filter "Name='PING.EXE'" | Where-Object { $_.CommandLine -like '*${HALTER_ZEICHEN}*' } | ForEach-Object { $_.ProcessId }`],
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

  // Ein Kind, das gar nicht startet, erklaert sich ueber den Code.
  p.abschnitt("ein Startfehler")
  const n = baustein ? await baustein.fahreKind(join(ordner, "gibtsnicht"), SAUBER) : null
  p.gleich("Startfehler: Art absturz", art(n), "absturz")
  p.gleich("Startfehler: die Erklaerung nennt einen Textcode",
    /^rc 1 \([A-Z_]+\)/.test(String(baustein?.erklaere?.(n ?? { stderr: [] }) ?? "")), true)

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
    p.gleich("Baum: das Temp, in dem der Halter stand, ist samt Marke abgeraeumt",
      be ? existsSync(be.tmp) || existsSync(`${be.tmp}.besitzer`) : null, false)
    for (const h of uebrig) { try { process.kill(h) } catch { /* schon weg */ } }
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
  p.gleich("runner: no local limit table and no grenzeFuer left",
    /const GRENZE_SATZ\b|grenzeFuer/.test(quelle), false)
} finally {
  rmSync(ordner, { recursive: true, force: true })
}

/*
 * NICHT PRUEFBAR AN DIESEM SATZ: welche Zeile den einen Abbruch ausgeloest
 * hat. Der Lauf verwarf stderr, und der Baum von damals (mitten im Merge,
 * nicht committet) ist nicht wiederherstellbar. Ab jetzt steht die Ursache
 * eines solchen Abbruchs in der Befundzeile.
 */

p.ende()
