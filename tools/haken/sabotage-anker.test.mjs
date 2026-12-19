/**
 * DER VORHAKEN ZAEHLT DIE ANKER DER SABOTAGEBAENKE (MO-126).
 *
 * Jede Sabotage in `tools/stream-sabotagen.mjs` und `tools/bench-sabotagen.mjs`
 * sucht ihren Anker im Quelltext und ersetzt ihn. Steht der Anker nicht genau
 * so oft da wie verlangt, prueft die Sabotage nichts, und das sah bis hierher
 * erst der naechste volle Bankdurchlauf (Minuten bis Stunden). So brachen S352
 * und S353 still: 03da2f8b gab `karteFuerBlatt` ein Feld mehr, und erst der
 * M5-Nachlauf meldete "NICHT PRUEFBAR" (behoben in MO-124).
 *
 * Dieser Satz zaehlt jeden Anker beider Tabellen mit `ankerBefunde` aus
 * `tools/lib/ersetze.mjs`, also mit genau dem Zaehler der Baenke, in unter
 * einer Sekunde Rechenzeit. Der Vorhaken faehrt ihn ueber `waehle`, sobald ein Commit
 * eine Datei seiner Lesemenge beruehrt: beide Tabellen und jede geankerte
 * Datei.
 *
 * WARUM IMPORT UND KEIN KINDPROZESS. Ein Kind, dessen Aufruf auf
 * `sabotagen.mjs` endet, zaehlt in `tools/haken/lesemenge.mjs` als Satz mit
 * Sabotagelaeufer, und deren Zahl darf nur sinken.
 *
 * WARUM DIE PLATTE DER WURZEL UND KEIN `git cat-file`. `git cat-file --batch`
 * liest Pfade, die die Lesespur nicht sieht. Der Satz liest die Dateien neben
 * sich; seit MO-136 faehrt der Haken ihn aus seiner Indexkopie, die Platte
 * dort ist also genau der vorgemerkte Stand, und eine fremde, nicht
 * vorgemerkte Aenderung im Arbeitsbaum sieht er nicht mehr.
 *
 * WARUM RECHENZEIT UND NICHT DIE WANDUHR (MO-147). Die Grenze von 1000 ms gilt
 * fuer die Rechenzeit des Prozesses (user plus system) seit dem Start. Die
 * Wanduhr wuchs mit der Last fremder Prozesse: unter 96 Rechenschleifen auf 48
 * Kernen stand sie bei 1205 bis 1306 ms und der Satz war rot, die Rechenzeit
 * blieb bei 280 bis 359 ms (ohne Last rund 210 ms). Ein langsamer Zaehler kostet
 * dagegen Rechenzeit: die Sabotage MO-126 i (1 ms je ersetze-Aufruf, rund 2800
 * Aufrufe) bleibt rot. Die Wanduhr steht nur noch als Information in der Ausgabe.
 * Die Grenze: Warten auf Kindprozesse, Platte oder Netz zaehlt nicht. Ein
 * Zaehler, der je Datei einen Prozess startet, bleibt gruen (gemessen mit 113
 * Kindprozessen: Wanduhr 3023 ms, Rechenzeit 687 ms). Solche Kosten zeigt nur
 * die Wanduhr in der Ausgabe.
 *
 *   node tools/haken/sabotage-anker.test.mjs
 *
 * Sabotagen: `tools/stream-sabotagen.mjs --satz ankerbank`.
 */
import { readFileSync, existsSync } from "node:fs"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"
import { pruefstand } from "../lib/foundry-attrappe.mjs"
import { ankerBefunde } from "../lib/ersetze.mjs"

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), "..", "..")
// Die Umgebung des Laufs (laufumgebung in der Bank) biegt console.log um;
// bleibt es gleich, lief sie beim Import nicht. Ihr zweiter Teil, git
// rev-parse, ist von hier nicht unterscheidbar: in der Bank erbt dieser Satz
// VORHAKEN_GIT_DIR schon vom Laeufer.
const logVorher = console.log
const stream = await import("../stream-sabotagen.mjs")
const bench = await import("../bench-sabotagen.mjs")
const logNachher = console.log

const p = pruefstand("sabotage-anker: jeder Anker beider Sabotagebaenke trifft genau so oft wie verlangt (MO-126)")

// ------------------------------------------------------------ die echten Tabellen

const texte = new Map()
const lies = (datei) => {
  if (!texte.has(datei)) texte.set(datei, readFileSync(join(WURZEL, datei), "utf8"))
  return texte.get(datei)
}
const liegt = (datei) => existsSync(join(WURZEL, datei))
const zeile = (vor) => (b) => `${vor}${b.nr}: ${b.fehler}`
/** Rechenzeit des Prozesses (user plus system) seit dem Start in ms; Warten zaehlt nicht mit. */
const rechenzeit = () => { const c = process.cpuUsage(); return (c.user + c.system) / 1000 }

const streamBefunde = ankerBefunde(stream.SABOTAGEN.map((s) => s.ersetze), lies, liegt).map(zeile("S"))
const benchBefunde = [
  ...ankerBefunde(bench.SABOTAGEN.map((s) => s.ersetze), lies, liegt).map(zeile("S")),
  ...ankerBefunde(bench.AUFRUFPROBEN.map((a) => a.gegen ?? []), lies, liegt).map(zeile("A")),
]
const wand = Math.round(performance.now())
// 300 ms Warten unmittelbar vor der Messung, die die Grenze vergleicht: misst
// `dauer` Rechenzeit, waechst sie dabei nicht. Misst sie die Wanduhr (Helfer
// oder diese Zeile), steht der Abstand bei rund 300 ms, und die Grenze wuerde
// wieder unter Last rot. 300 statt 100 ms, weil die Rechenzeit ohne Last bis
// rund 80 ms ueber der Wanduhr liegt (Nebenfaeden).
const vorWarten = rechenzeit()
Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300)
const dauer = Math.round(rechenzeit())

p.abschnitt(`Die Tabellen: Stream ${stream.SABOTAGEN.length}, Bench ${bench.SABOTAGEN.length} Sabotagen und ${bench.AUFRUFPROBEN.length} Aufrufproben`)
p.gleich("Stream-Bank: kein Anker mit falscher Trefferzahl", streamBefunde.join(" | "), "")
p.gleich("Bench-Bank: kein Anker mit falscher Trefferzahl", benchBefunde.join(" | "), "")
p.gleich("die Pruefung beider Tabellen braucht unter 1000 ms Rechenzeit seit dem Start", dauer < 1000, true)
console.log(`       gemessen ${dauer} ms Rechenzeit seit dem Start (Wanduhr ${wand} ms vor 300 ms Warten), ${texte.size} Dateien gelesen`)
p.gleich("die Grenze misst Rechenzeit: 300 ms Warten zaehlen nicht", dauer - vorWarten < 50, true)

// ------------------------------------------------------------ die Kennungen

// stre-T-1145: --nur-kennung waehlt nach dem Feld kennung. Pflicht ist es fuer
// den Satz lesemenge, eindeutig ueber die ganze Tabelle, und die Nummer im
// Kommentar der Zeile ist dieselbe wie im Feld: alte Protokolle nennen sie dort.
p.abschnitt("Die Kennungen der Stream-Bank (stre-T-1145)")
const ohneKennung = stream.SABOTAGEN.map((s, i) => ({ s, nr: i + 1 }))
  // Ohne fuehrende Null: --nur-kennung liest "L010" als L10 und faende den Eintrag nicht.
  .filter(({ s }) => s.satz === "lesemenge" && !/^L[1-9]\d*$/.test(s.kennung ?? ""))
p.gleich("P1 jeder Eintrag des Satzes lesemenge traegt eine Kennung Lnnn",
  ohneKennung.length === 0 ? "" : `${ohneKennung.length} ohne, zuerst S${ohneKennung[0].nr}`, "")
const erste = new Map()
const doppelt = []
stream.SABOTAGEN.forEach((s, i) => {
  if (s.kennung === undefined) return
  if (erste.has(s.kennung)) doppelt.push(`${s.kennung} in S${erste.get(s.kennung)} und S${i + 1}`)
  else erste.set(s.kennung, i + 1)
})
p.gleich("P2 keine Kennung steht zweimal in der Tabelle, die Meldung nennt beide Laufnummern", doppelt.join(" | "), "")
// Die Zeilen der Tabelle, wie die Anker gelesen werden: der Quelltext neben dem Satz.
const abweichend = []
for (const z of lies("tools/stream-sabotagen.mjs").split(/\r?\n/)) {
  if (!/^\s*\{ satz: "/.test(z)) continue
  const kommentar = /\}\s*,?\s*\/\/\s*(L\d+)\b/.exec(z)
  if (!kommentar) continue
  const feld = /^\s*\{ satz: "[^"]+", kennung: "([^"]+)"/.exec(z)
  if (feld?.[1] !== kommentar[1]) abweichend.push(`${kommentar[1]} gegen ${feld ? feld[1] : "kein Feld"}`)
}
p.gleich("P3 die Nummer im Kommentar einer Zeile ist gleich ihrem Feld kennung", abweichend.join(" | "), "")

// ------------------------------------------------------------ der Zaehler

p.abschnitt("Der Zaehler: Werte, die er melden muss, und einer, den er nicht melden darf")

// Der Anker von S352 vor MO-124, gegen das heutige stream-karten.mjs. Die
// Eintraege davor sind leer, damit die Nummer allein an der Stelle haengt.
const KARTEN = "scripts/stream/stream-karten.mjs"
const ALT_S352 = [[KARTEN,
  "    return { src: null, breite: null, hoehe: null }\n  }\n\n  // NICHT GEPRUEFT",
  "    return { src: oertlich, breite: null, hoehe: null }\n  }\n\n  // NICHT GEPRUEFT"]]
const alt = ankerBefunde([...Array.from({ length: 351 }, () => []), ALT_S352], lies, liegt)
p.gleich("alter S352-Anker gegen das heutige stream-karten.mjs meldet genau S352", alt.map((b) => b.nr).join(","), "352")
p.gleich("und der Befund nennt die Trefferzahl 0", /Anker 0x statt 1x/.test(alt[0]?.fehler ?? ""), true)

const attrappe = (text) => () => text
const nie = () => false
p.gleich("doppelter Anker meldet einen Befund",
  ankerBefunde([[["x.mjs", "ab", "c"]]], attrappe("ab ab"), nie).length, 1)
p.gleich("Gegenwert: anzahl 2 bei zwei Treffern ist kein Befund",
  ankerBefunde([[["x.mjs", "ab", "c", 2]]], attrappe("ab ab"), nie).length, 0)
p.gleich("Neuanlage auf eine liegende Datei meldet einen Befund",
  ankerBefunde([[["x.mjs", null, "neu"]]], attrappe(""), () => true).length, 1)
p.gleich("eine nicht lesbare Datei meldet einen Befund statt abzubrechen",
  ankerBefunde([[["fehlt.mjs", "a", "b"]]], () => { throw new Error("ENOENT fehlt.mjs") }, nie).length, 1)

// ------------------------------------------------------------ der Import

p.abschnitt("Der Import der Stream-Bank startet keinen Lauf")
p.gleich("der Import laesst console.log unveraendert", logNachher === logVorher, true)

p.ende()
