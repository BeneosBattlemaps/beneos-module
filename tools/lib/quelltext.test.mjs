/**
 * PROBEN ZU tools/lib/quelltext.mjs (MO-203).
 *
 * `nurCode` laesst nur Code stehen: Kommentare, Zeichenketten, Template-Text
 * und Regex-Ruempfe werden zu Leerzeichen gleicher Laenge. Jede Probe baut
 * einen kleinen Text und fragt, ob ein Bezeichner danach noch im Code steht.
 * `laeuferReste` meldet grenzeFuer und eine lokale Tabelle GRENZE_SATZ im
 * Code von tools/stream-sabotagen.mjs (R1, bis MO-203 in kindlauf.test).
 * Die Namen der Proben sind fest; was gefunden wurde, steht im Wert.
 * Jede Probe hat eine Sabotage im Satz `quelltext` (tools/stream-sabotagen.mjs).
 *
 * Lauf:  node tools/lib/quelltext.test.mjs
 */

import { readFileSync } from "node:fs"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"
import { pruefstand } from "./foundry-attrappe.mjs"
import { nurCode, laeuferReste } from "./quelltext.mjs"

const p = pruefstand("quelltext: nurCode trennt Code von Text, laeuferReste sucht nur im Code")
const HIER = dirname(fileURLToPath(import.meta.url))
const imCode = (text, wort) => new RegExp(`\\b${wort}\\b`).test(nurCode(text))

p.abschnitt("Text faellt weg")
p.gleich("Z1 Zeilenkommentar", imCode("// grenzeFuer gab es\nconst a = 1\n", "grenzeFuer"), false)
p.gleich("Z2 Blockkommentar", imCode("/* grenzeFuer\n gab es */ const a = 1\n", "grenzeFuer"), false)
p.gleich("Z3 Zeichenkette in doppelten Anfuehrungszeichen", imCode('const a = "grenzeFuer(s.satz)"\n', "grenzeFuer"), false)
p.gleich("Z4 Zeichenkette in einfachen Anfuehrungszeichen", imCode("const a = 'grenzeFuer(s.satz)'\n", "grenzeFuer"), false)
p.gleich("Z5 Zeichenkette mit maskiertem Anfuehrungszeichen", imCode('const a = "x\\"grenzeFuer"\n', "grenzeFuer"), false)
p.gleich("Z6 Template-Text", imCode("const a = `Text grenzeFuer Text`\n", "grenzeFuer"), false)
p.gleich("Z7 Regex-Literal", imCode("const r = /grenzeFuer|x/i\n", "grenzeFuer"), false)
p.gleich("Z8 Regex nach return", imCode("function f(x) { return /grenzeFuer/.test(x) }\n", "grenzeFuer"), false)

p.abschnitt("Code bleibt")
p.gleich("Z9 Bezeichner im Code", imCode("const a = grenzeFuer\n", "grenzeFuer"), true)
p.gleich("Z10 Aufruf in einer Einsetzung", imCode("const a = `Wert ${grenzeFuer(x)}`\n", "grenzeFuer"), true)
p.gleich("Z11 Division, kein Regex", imCode("const a = b / grenzeFuer(c) / d\n", "grenzeFuer"), true)
p.gleich("Z12 Code nach einer Zeichenkette in derselben Zeile", imCode('const a = "x"; grenzeFuer(y)\n', "grenzeFuer"), true)
// B10: ein Kommentar sagt nichts darueber, ob danach ein Regex oder eine
// Division folgt. Galt er als Ausdruck, las der Zerleger /'/ als Division,
// das ' als Beginn einer Zeichenkette, und der Aufruf danach verschwand.
p.gleich("Q7 Regex mit Anfuehrungszeichen direkt nach einem Kommentar",
  imCode("// k\n/'/.test(x); grenzeFuer(y); const z = 'a'\nfoo()\n", "grenzeFuer"), true)
p.gleich("Q8 Regex mit Anfuehrungszeichen direkt nach einem Blockkommentar",
  imCode("/* k */\n/'/.test(x); grenzeFuer(y); const z = 'a'\nfoo()\n", "grenzeFuer"), true)

p.abschnitt("laeuferReste findet jede Form im Code")
const worte = (text) => laeuferReste(text).map((r) => r.wort).join(",")
p.gleich("Q1 Aufruf", worte("const g = grenzeFuer(satz)\n"), "grenzeFuer")
p.gleich("Q2a Import", worte('import { grenzeFuer } from "./lib/kindlauf.mjs"\n'), "grenzeFuer")
p.gleich("Q2b Uebergabe ohne Aufruf", worte("const g = liste.map(grenzeFuer)\n"), "grenzeFuer")
p.gleich("Q3a lokale Tabelle mit const", worte("const GRENZE_SATZ = { lesemenge: 600000 }\n"), "const GRENZE_SATZ")
p.gleich("Q3b lokale Tabelle mit let", worte("let  GRENZE_SATZ = {}\n"), "let GRENZE_SATZ")

p.abschnitt("Laenge, Zeilen und der Laeufer selbst")
const laeufer = readFileSync(join(HIER, "..", "stream-sabotagen.mjs"), "utf8")
const code = nurCode(laeufer)
const zeilen = (t) => t.split("\n").length
p.gleich("N1 Laenge und Zeilenzahl des Laeufers bleiben",
  `${code.length}/${zeilen(code)}`, `${laeufer.length}/${zeilen(laeufer)}`)
// Der Laeufer traegt grenzeFuer und GRENZE_SATZ als Anker seiner eigenen
// Sabotagen (Satz quelltext). Dass R1 trotzdem leer bleibt, ist die gruene
// Seite; die Sabotagen setzen echten Code ein und machen R1 rot.
p.gleich("R1 keine lokale Grenzentabelle und kein grenzeFuer im Laeufer",
  laeuferReste(laeufer).map((r) => `Zeile ${r.zeile}: ${r.wort}`).join(" | "), "")

p.ende()
