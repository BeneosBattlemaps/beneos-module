/**
 * JEDER ANKER EINER SABOTAGE STEHT SO OFT DA, WIE SEIN EINTRAG SAGT (stre-T-852).
 *
 * WARUM ES DIESEN SATZ GIBT. 24b21385 (stre-T-839) haengte in
 * `scripts/stream/stream-offline.mjs` ", leinwandAdresse" an eine Importzeile.
 * Der Anker von S071 in `tools/stream-sabotagen.mjs` (Satz geteilt) stand
 * danach 0-mal da, und zwei Strukturproben von geteilt liefen unbewacht. Der
 * Haken hatte geteilt gefahren (nachgestellt mit `lesemenge.mjs --auswahl` auf
 * 24b21385), aber keine Sabotage: die Laeufer laufen nur in der Regression,
 * und dort ist ein falscher Anker NICHT PRUEFBAR, kein Befund. Gefunden hat es
 * erst die M7a-Regression; die Korrektur ist bc33f6dc.
 *
 * WAS ER TUT. Er zaehlt jeden Anker beider Laeufer mit derselben Funktion wie
 * die Laeufer (`ersetze` aus `tools/lib/ersetze.mjs`) gegen die Dateien auf der
 * Platte. Kein Satzlauf, nur Textsuche. Jede falsche Zahl ist eine rote Probe
 * mit Laeufer, Nummer und Satz.
 *
 * WARUM ER UEBER DIE LESEMENGE LAEUFT UND NICHT AUF JEDEN COMMIT. Er liest jede
 * Zieldatei beider Tabellen und laedt beide Laeufer, also steht jede davon in
 * seiner gemessenen Lesemenge. Damit waehlt ihn genau der Commit, der einen
 * Anker brechen kann.
 *
 * WARUM ER SEINEN EIGENEN EINTRAG IN lesemenge.json NICHT PRUEFT. `--schreiben`
 * schreibt die Karte nur, wenn jeder Satz gruen ist. Eine Probe gegen den
 * gespeicherten Eintrag waere bei jeder neuen Zieldatei rot (alter Eintrag,
 * neues Ziel) und hielte die Karte fest, die sie heilen soll. Einen veralteten
 * Eintrag meldet schon die Nachmessung im pre-commit ("Lesemenge gewachsen"),
 * sonst `--pruefen` in der Regression. Eine Sabotage auf eine neue Zieldatei
 * verlangt darum wie jeder andere neu gelesene Pfad ein `--schreiben`.
 *
 * WAS ER NICHT ZAEHLT. Eintraege mit `luecke: true` wendet stream-sabotagen
 * zusaetzlich auf den alten Stand der Nahtdateien an. Diese Altanker zaehlt
 * dieser Satz nicht; dort bleibt es beim NICHT PRUEFBAR des Laeufers.
 *
 * WARUM ER DIE TABELLEN IMPORTIERT UND KEINEN LAEUFER STARTET. Ein Kind mit
 * `sabotagen.mjs` in den Argumenten macht einen Satz fuer `lesemenge.mjs` zum
 * Sabotagelaeufer, und deren Zahl darf nur sinken (Sperrklinke, G11).
 *
 * Lauf:  node tools/sabotage-anker.test.mjs
 */

import { existsSync, readFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { pruefstand } from "./lib/foundry-attrappe.mjs"
import { ersetze } from "./lib/ersetze.mjs"

const WURZEL = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const lies = (datei) => readFileSync(join(WURZEL, datei), "utf8")
const liegt = (datei) => existsSync(join(WURZEL, datei))

const p = pruefstand("sabotage-anker: jeder Anker beider Sabotagelaeufer steht so oft da, wie sein Eintrag sagt")

let stream = null
let bench = null
// Ein Ladefehler macht die Strukturproben unten rot; die Ursache steht hier.
try { stream = await import("./stream-sabotagen.mjs") } catch (f) { console.log(`       tools/stream-sabotagen.mjs nicht ladbar: ${String(f?.message || f).split("\n")[0]}`) }
try { bench = await import("./bench-sabotagen.mjs") } catch (f) { console.log(`       tools/bench-sabotagen.mjs nicht ladbar: ${String(f?.message || f).split("\n")[0]}`) }

/**
 * Jede Ersetzungsliste einer Tabelle als `{ kopf, ersetze }`. Die Koepfe folgen
 * der Ausgabe der Laeufer: S071 (stream-sabotagen), B12 (bench-sabotagen),
 * A3 fuer die Gegensabotage einer Aufrufprobe.
 */
function eintraege() {
  const aus = []
  for (const [i, s] of (stream?.SABOTAGEN ?? []).entries()) {
    aus.push({ laeufer: "stream", kopf: `S${String(i + 1).padStart(3, "0")} ${s.satz}`, ersetze: s.ersetze })
  }
  for (const [i, s] of (bench?.SABOTAGEN ?? []).entries()) {
    aus.push({ laeufer: "bench", kopf: `B${i + 1} ${s.bench}`, ersetze: s.ersetze })
  }
  for (const [i, a] of (bench?.AUFRUFPROBEN ?? []).entries()) {
    if (a.gegen) aus.push({ laeufer: "bench", kopf: `A${i + 1} ${a.bench} (gegen)`, ersetze: a.gegen })
  }
  return aus
}

/** Die Befunde einer Liste: je Eintrag mit falscher Ankerzahl eine Zeile. */
export function ankerBefunde(liste, lesen, liegtDa) {
  const befunde = []
  for (const e of liste) {
    let r
    try { r = ersetze(lesen, e.ersetze, liegtDa) } catch (f) { r = { fehler: `nicht lesbar: ${String(f?.message || f).split("\n")[0]}` } }
    if (r.fehler) befunde.push(`${e.kopf}: ${r.fehler}`)
  }
  return befunde
}

// ---------------------------------------------------------------- A: die echten Tabellen

p.abschnitt("A: die Anker der echten Tabellen")
p.struktur("tools/stream-sabotagen.mjs liefert SABOTAGEN, ohne seinen Lauf zu starten", Array.isArray(stream?.SABOTAGEN), true)
p.struktur("tools/bench-sabotagen.mjs liefert SABOTAGEN", Array.isArray(bench?.SABOTAGEN), true)
const alle = eintraege()
const zahl = (l) => alle.filter((e) => e.laeufer === l).length
// Gemessen am 05.12.2026 auf bc33f6dc: stream 2540 Eintraege, bench 161 und 8
// Gegensabotagen. Die Zahlen sichern nach UNTEN: ein Import, der eine leere
// oder halbe Tabelle liefert, waere sonst gruen.
p.gleich("stream-sabotagen: mindestens 2400 Eintraege gezaehlt", zahl("stream") >= 2400, true)
p.gleich("bench-sabotagen: mindestens 150 Eintraege gezaehlt", zahl("bench") >= 150, true)
for (const l of ["stream", "bench"]) {
  const befunde = ankerBefunde(alle.filter((e) => e.laeufer === l), lies, liegt)
  for (const b of befunde.slice(0, 20)) console.log(`       ${b}`)
  if (befunde.length > 20) console.log(`       ... und ${befunde.length - 20} weitere`)
  p.gleich(`${l}-sabotagen: kein Anker mit falscher Zahl`, befunde.length, 0)
}

// ---------------------------------------------------------------- B: die Nachstellung

p.abschnitt("B: der Fall 24b21385 wird gemeldet")
// Die Importzeile von stream-offline.mjs in 24b21385 und der Anker von S071
// davor (58319de9) und danach (bc33f6dc), woertlich.
const ZEILE_24B = "import { MODULE_ID, SETTING, streamEnabled, localCacheEnabled, assetUrl, zerlegeAdresse, streamKey, streamBase, VIDEO_EXT, istGeteilteDatei, leinwandAdresse } from \"./stream-settings.mjs\"\n"
const ANKER_ALT = "streamBase, VIDEO_EXT, istGeteilteDatei } from \"./stream-settings.mjs\""
const ANKER_NEU = "streamBase, VIDEO_EXT, istGeteilteDatei, leinwandAdresse } from \"./stream-settings.mjs\""
const OFFLINE = "scripts/stream/stream-offline.mjs"
const nurDie = (text) => (datei) => {
  if (datei !== OFFLINE) throw new Error(`unerwartete Datei ${datei}`)
  return text
}
const fall = (anker) => ankerBefunde([{ kopf: "S071 geteilt", ersetze: [[OFFLINE, anker, "x"]] }], nurDie(ZEILE_24B), () => true)
const alt = fall(ANKER_ALT)
p.gleich("der alte Anker von S071 auf der Zeile von 24b21385: ein Befund", alt.length, 1)
p.gleich("der Befund nennt S071", /^S071 geteilt: /.test(alt[0] ?? ""), true)
p.gleich("der Befund nennt 0x statt 1x", /Anker 0x statt 1x/.test(alt[0] ?? ""), true)
p.gleich("Gegenwert: der Anker von bc33f6dc auf derselben Zeile ist kein Befund", fall(ANKER_NEU).length, 0)
p.gleich("ein doppelter Treffer ist ein Befund", ankerBefunde([{ kopf: "S1 x", ersetze: [[OFFLINE, "VIDEO_EXT", "x"]] }], nurDie("VIDEO_EXT VIDEO_EXT\n"), () => true).length, 1)
p.gleich("ein neu anzulegender Pfad, der schon liegt, ist ein Befund", ankerBefunde([{ kopf: "S1 x", ersetze: [[OFFLINE, null, "x"]] }], nurDie(""), () => true).length, 1)
p.gleich("eine fehlende Zieldatei ist ein Befund, kein Absturz", ankerBefunde([{ kopf: "S1 x", ersetze: [["fehlt/nicht.mjs", "a", "b"]] }], lies, liegt).length, 1)
// Nach Inhalt gesucht, nicht nach Stelle: eine neue Sabotage weiter oben
// verschiebt die Nummer S071 (Kalt-Review stre-T-852).
p.struktur("der Eintrag von geteilt an der Importzeile traegt den Anker von bc33f6dc",
  (stream?.SABOTAGEN ?? []).some((s) => s.satz === "geteilt" && s.ersetze.some(([d, a]) => d === OFFLINE && a === ANKER_NEU)), true)

p.ende()
