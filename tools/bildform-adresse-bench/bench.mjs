/*
 * bildform-adresse-bench
 *
 * Haelt den Bildweg des Installers (`scripts/beneos_cloud.js`) fest. Laeuft
 * ohne Foundry und ohne Netz:
 *
 *   node tools/bildform-adresse-bench/bench.mjs
 *
 * Rueckgabewert 0 heisst alle Saetze gruen, 1 heisst mindestens einer rot.
 *
 * WARUM ER ENTSTANDEN IST, am 08.11.2026 mit `OP-PRJ-146`. Der Installer hat
 * jede Bilddatei als base64 AUS DEM JSON gelesen. Gemessen auf der
 * Serverseite: Median 1,19 MB je Kreatur, Maximum 20,4 MB in EINER Antwort.
 * `OP-PRJ-190` hat gemessen, dass `030-commoner_male` mit zwanzig Varianten
 * sich NICHT installieren laesst und die Ursache auf dem Weg zwischen Hoster
 * und Anschluss des Kunden liegt, wo von beiden Enden niemand messen kann.
 *
 * Der Server liefert auf `?bildform=adresse` je Datei eine Adresse statt der
 * Bytes, gebaut in `9f0a9cf` in `beneos-cloud-server`.
 *
 * ─── DER GEFAEHRLICHSTE TEIL IST NICHT DER ABRUF, SONDERN DIE VORPRUEFUNG ───
 *
 * Drei Stellen fragten vor dem Hochladen `if (!X.image64) continue`. Mit
 * Adressen ist `image64` dort IMMER `null`, und die Bedingung waere immer
 * wahr gewesen: der Installer haette jede Datei uebersprungen, ohne eine
 * Zeile zu meckern. Eine Reparatur haette "nichts zu reparieren" gemeldet,
 * eine Installation waere leer durchgelaufen, und der Kunde haette eine
 * Kreatur ohne Bilder bekommen.
 *
 * Deshalb zaehlt Lage C die Vorkommen von `image64` im Quelltext nach. Die
 * Zahl ist der Satz, nicht die Abwesenheit: eine Suche, die nichts findet,
 * ist von einer kaputten Suche nicht zu unterscheiden.
 *
 * ─── WAS AM VERHALTEN GEMESSEN WIRD UND WAS NUR AM QUELLTEXT ───────────────
 *
 * `_beneosBildDa()` und `_beneosBildDatei()` werden aus der Datei
 * GESCHNITTEN und wirklich gefahren, mit einem nachgebauten `fetch` und einem
 * nachgebauten `File`. Ein `import` der Datei waere falsch: sie ruft beim
 * Laden Foundry-Globale und haette hier gar nicht laufen koennen.
 *
 * Die Lage der Aufrufe, der Schalter und die Zahl der Stellen sind am
 * Quelltext gemessen, denn ein Lauf ohne Foundry erreicht sie nicht.
 */

import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const HIER = dirname(fileURLToPath(import.meta.url))
// BILDFORM_CLOUD setzt eine andere Datei unter Pruefung ein: den
// Sabotagelaeufer und den Rotbeleg gegen den alten Stand (MO-115, wie MO-106).
const CLOUD = process.env.BILDFORM_CLOUD || join(HIER, "..", "..", "scripts", "beneos_cloud.js")

let rot = 0
let gruen = 0

function pruefe(name, bedingung, auskunft) {
  if (bedingung) {
    gruen++
    console.log(`  ok   ${name}`)
    if (auskunft) console.log(`       ${auskunft}`)
  } else {
    rot++
    console.log(`  ROT  ${name}`)
    if (auskunft) console.log(`       ${auskunft}`)
  }
}

/*
 * DIE ABSTURZWACHE (stre-T-162). Ein Wurf in einer Probe beendete den Bench
 * bis dahin mit einem Stacktrace ohne Probennamen, und der Sabotagelaeufer
 * sah keine rote Zeile. Jetzt wird er zur roten Zeile der zuletzt
 * gestarteten Probe. Was vorher schon rot war, steht weiter da und zaehlt
 * weiter; der Ausgang ist rot.
 */
let laeuft = "Aufbau vor E1"
function beginne(name) {
  laeuft = name
}
function absturz(fehler) {
  rot++
  console.log(`  ROT  ${laeuft} Absturz: ${String(fehler?.message ?? fehler).slice(0, 200)}`)
  console.log("")
  console.log(`Ergebnis: ${gruen} gehalten, ${rot} Befund(e), abgebrochen.`)
  process.exit(1)
}
process.on("uncaughtException", absturz)
process.on("unhandledRejection", absturz)

function gleich(name, ist, soll) {
  const o = JSON.stringify(ist) === JSON.stringify(soll)
  pruefe(name, o, o ? undefined
    : `soll ${JSON.stringify(soll)}, ist ${JSON.stringify(ist)}`)
}

const quelle = readFileSync(CLOUD, "utf8")

/*
 * Der Quelltext OHNE Kommentarzeilen.
 *
 * Eine Probe, die auf eine ABWESENHEIT zielt, trifft sonst den Kommentar, der
 * die Abwesenheit erklaert. Dann waere jede gute Begruendung ein Fehlalarm,
 * und das Mittel dagegen waere, keine zu schreiben.
 */
function nurCode(text) {
  return text.split("\n").filter((z) => {
    const t = z.trim()
    return t !== "" && !t.startsWith("//") && !t.startsWith("*")
      && !t.startsWith("/*")
  }).join("\n")
}

const code = nurCode(quelle)

/*
 * Eine Funktion aus der Datei schneiden.
 *
 * Vom `function <name>(` bis zur ersten Zeile, die nur `}` enthaelt, also bis
 * zur schliessenden Klammer auf Spalte 0. Das traegt, weil die Datei
 * Funktionen auf oberster Ebene einrueckungsfrei schliesst; eine Funktion
 * innerhalb einer Klasse waere so nicht schneidbar, und keine der beiden
 * liegt dort.
 */
function schneide(name) {
  let anfang = quelle.indexOf(`function ${name}(`)
  if (anfang < 0) return null
  // DAS `async` GEHOERT MIT, und der erste Lauf dieses Standes hat genau
  // daran abgebrochen: `new Function` bekam einen Rumpf mit `await` in einer
  // Funktion ohne `async` und warf einen SyntaxError. Ein Schnitt, der ein
  // Schluesselwort vor dem Namen vergisst, liefert gueltig aussehenden Code,
  // der nicht laeuft.
  if (quelle.slice(Math.max(0, anfang - 6), anfang) === "async ") anfang -= 6
  const ende = quelle.indexOf("\n}", anfang)
  if (ende < 0) return null
  return quelle.slice(anfang, ende + 2)
}

// ═══════════════════════════════════════════════════════════ Lage A ════════
//
// DER SCHALTER. Er traegt die Ruecknahme ohne Auslieferung, und seine Vorgabe
// entscheidet, was ein Kunde heute bekommt.

console.log("\nLage A, der Schalter und sein Anhang")

const schalterZeile = /const BILDFORM_ADRESSE_AN = (true|false)/.exec(code)

pruefe("A1 der Schalter steht im Quelltext",
  schalterZeile !== null,
  schalterZeile === null
    ? "NICHT GEFUNDEN. Null heisst, die Suche trifft nicht mehr, nicht dass "
      + "kein Schalter da ist"
    : `const BILDFORM_ADRESSE_AN = ${schalterZeile[1]}`)

/*
 * DIE VORGABE IST `true`, und dieser Satz ist ABSICHTLICH scharf.
 *
 * Gestellt hat sie der Betreiber zu stre-T-063, nach dem Deploy des
 * Serverteils (c33e458 und 9f0a9cf in 1fc2e34) und einem gruenen Sichttest
 * (80 von 80 Bildern bytegleich mit base64). Der Satz wird rot, sobald jemand
 * sie auf `false` zuruecknimmt, und das ist gewollt: auch die Ruecknahme ist
 * eine Betreiberentscheidung. Wer sie trifft, aendert diesen Satz mit und
 * schreibt den Grund dazu.
 */
pruefe("A2 die Vorgabe ist AN, seit dem Betreiberentscheid",
  schalterZeile !== null && schalterZeile[1] === "true",
  schalterZeile === null ? "kein Schalter gefunden"
    : schalterZeile[1] === "true"
      ? "AN. Der Installer holt Bilder als Adresse"
      : "AUS. Wenn die Ruecknahme gewollt ist, gehoert dieser Satz mitgeaendert "
        + "und der Grund in die Zeile daneben")

// Seit MO-066 (foundryId per POST-Rumpf, Helfer foundryManagerAnfrage) ist der
// Anhang ein Adressfeld `{ bildform: "adresse" }` statt eines Textes
// `&bildform=adresse`. Die Saetze A3, A4, B1 und B2 pruefen dieselbe Regel in
// der Feldform: ein Schalter, eine Stelle, drei Rufer.
const anhang = schneide("_beneosBildformFelder")
pruefe("A3 der Anhang steht an EINER Stelle",
  anhang !== null && /BILDFORM_ADRESSE_AN \? \{ bildform: "adresse" \} : \{\}/.test(anhang),
  anhang === null ? "NICHT GESCHNITTEN"
    : "_beneosBildformFelder() liest den Schalter und gibt das Feld")

// Die Zahl der Stellen, die den Parameter wortwoertlich nennen. Genau eine:
// der Anhang selbst. Stuende er an den drei Rufstellen, waere ein Umschalten
// an zwei Stellen moeglich, und genau so ist die harte Variantennummer Eins
// auf der Serverseite entstanden. Gezaehlt werden beide Formen, damit eine
// zurueckgekehrte Textform nicht unsichtbar neben der Feldform steht, und die
// Feldform in jeder Schreibweise (Schluessel mit oder ohne Anfuehrungszeichen,
// beide Arten von Anfuehrungszeichen, Leerraum um den Doppelpunkt).
const wortwoertlich = (code.match(
  /&bildform=adresse|["'`]?\bbildform["'`]?\s*:\s*["'`]adresse["'`]/g) || []).length
pruefe("A4 der Parameter steht genau einmal im Quelltext",
  wortwoertlich === 1,
  `${wortwoertlich} Vorkommen. Mehr als eines heisst zwei Stellen fuer eine `
  + "Regel, und eine davon wird beim naechsten Umbau vergessen")

// ═══════════════════════════════════════════════════════════ Lage B ════════

console.log("\nLage B, die drei Anfragen fragen nach der neuen Form")

const RUFE = [
  ["get_token", "tokenKey"],
  ["get_item", "itemKey"],
  ["get_spell", "spellKey"],
]

const ohneAnhang = []
for (const [ruf, schluessel] of RUFE) {
  // Nur das Adressobjekt bis zu seiner schliessenden Klammer: ein Spread, der
  // auf derselben Zeile in `rumpf` steht, zaehlt nicht, denn der Server liest
  // bildform nur aus der Adresse.
  const m = new RegExp(
    `\\{ ${ruf}: 1, ${schluessel}[,} ][^{}\\n]*`).exec(code)
  if (m === null) { ohneAnhang.push(`${ruf} (Zeile nicht gefunden)`); continue }
  if (!m[0].includes("..._beneosBildformFelder()")) ohneAnhang.push(ruf)
}

pruefe("B1 alle drei Installationsanfragen tragen den Anhang",
  ohneAnhang.length === 0,
  ohneAnhang.length === 0
    ? "get_token, get_item und get_spell"
    : `OHNE Anhang: ${ohneAnhang.join(", ")}`)

// GEGENPROBE: findet die Suche die drei Zeilen ueberhaupt? Null Treffer sehen
// von aussen aus wie drei richtige.
const gefundeneRufe = RUFE.filter(([r, k]) =>
  new RegExp(`\\{ ${r}: 1, ${k}[,} ]`).test(code)).length
pruefe("B2 die Suche findet alle drei Anfragezeilen",
  gefundeneRufe === 3,
  `${gefundeneRufe} von 3 Zeilen gefunden`)

// ═══════════════════════════════════════════════════════════ Lage C ════════
//
// DIE ZAHL DER VERBLIEBENEN BASE64-STELLEN. Das ist der Satz, der den
// gefaehrlichsten Fehler dieses Umbaus faengt.

console.log("\nLage C, base64 liegt nur noch an einer Stelle")

const base64Stellen = (code.match(/data:image\/webp;base64,/g) || []).length
pruefe("C1 der base64-Umschlag steht genau einmal",
  base64Stellen === 1,
  `${base64Stellen} Vorkommen. Vor dem Umbau waren es zwoelf; die eine liegt `
  + "im Rueckfall von _beneosBildDatei(). Null hiesse, der Rueckfall ist weg "
  + "und ein alter Server liefert nichts mehr")

// Die Vorpruefungen. KEINE Stelle darf mehr direkt auf `image64` pruefen,
// ausser der Helfer selbst.
const direktePruefung = []
for (const zeile of code.split("\n")) {
  if (!/image64/.test(zeile)) continue
  if (/data:image\/webp;base64,/.test(zeile)) continue
  // Der Helfer darf, er IST die Stelle, die beide Formen kennt.
  if (/eintrag\.image64/.test(zeile)) continue
  direktePruefung.push(zeile.trim().slice(0, 70))
}
pruefe("C2 keine Stelle ausser dem Helfer fragt nach image64",
  direktePruefung.length === 0,
  direktePruefung.length === 0
    ? "alle Vorpruefungen gehen ueber _beneosBildDa()"
    : `${direktePruefung.length} Stelle(n): ${direktePruefung.join(" | ")}`)

// GEGENPROBE zu C2: findet die Suche ueberhaupt Zeilen mit `image64`? Heute
// genau die des Helfers, und die sind ausgenommen. Ohne diesen Satz waere ein
// kaputter Filter von einem leeren Befund nicht zu unterscheiden.
const alleImage64 = code.split("\n")
  .filter((z) => /image64/.test(z)).length
pruefe("C3 die Suche findet die Zeilen des Helfers",
  alleImage64 >= 2,
  `${alleImage64} Zeile(n) mit image64 im Code. Unter zwei heisst, der `
  + "Helfer ist weg oder die Suche trifft nicht mehr")

const aufrufe = (code.match(/_beneosBildDatei\(/g) || []).length
// Seit MO-115 holt `_beneosKreaturVorholen()` die vier Ansichten der Kreatur
// ueber EINEN Aufruf in seiner Hilfsfunktion `holen`. Aus vier Stellen in der
// Variantenschleife wurde damit eine, und die Zahl sank von 13 auf 10.
pruefe("C4 neun Abrufstellen plus die Definition rufen den Helfer",
  aufrufe === 10,
  `${aufrufe} Vorkommen von _beneosBildDatei(. Erwartet 10: die Definition, `
  + "acht Stellen ausserhalb der Kreatur (Reparatur, PF2e, drei Item, drei "
  + "Spell) und der eine Abruf im Vorholen der Kreatur. Weniger heisst, eine "
  + "Stelle baut wieder von Hand")

const daAufrufe = (code.match(/_beneosBildDa\(/g) || []).length
pruefe("C5 drei Vorpruefungen, Definition und zwei Riegel rufen _beneosBildDa",
  daAufrufe === 6,
  `${daAufrufe} Vorkommen von _beneosBildDa(. Erwartet 6: drei `
  + "Vorpruefungen, die Definition, der Riegel in _beneosBildDatei() und der "
  + "im Vorholen der Kreatur (MO-115), der eine Katalogluecke nicht als "
  + "Fehlschlag zaehlt")

// ═══════════════════════════════════════════════════════════ Lage D ════════
//
// DIE HELFER WIRKLICH GEFAHREN. Das ist der Teil, der nicht am Quelltext
// haengt.

console.log("\nLage D, _beneosBildDa() gefahren")

const sDa = schneide("_beneosBildDa")
const sDatei = schneide("_beneosBildDatei")
// Seit MO-115 liegt der Abruf in `_beneosBildHolen()` und das Signal je Abruf
// in `_beneosAbrufSignal()`; vorher stand beides im Rumpf von
// `_beneosBildDatei()`. Fehlen sie, faehrt die Bench den alten Stand.
const sHolen = schneide("_beneosBildHolen") ?? ""
const sSignal = schneide("_beneosAbrufSignal") ?? ""

if (sDa === null || sDatei === null) {
  console.log("\nAbbruch: eine der zwei Funktionen ist nicht schneidbar.")
  console.log(`  _beneosBildDa:    ${sDa === null ? "FEHLT" : "ok"}`)
  console.log(`  _beneosBildDatei: ${sDatei === null ? "FEHLT" : "ok"}`)
  process.exit(1)
}

// Nachbau von `File` und `console.warn`, damit der geschnittene Code laeuft.
const meldungen = []
const umgebung = {
  File: class {
    constructor(teile, name, opt) {
      this.teile = teile
      this.name = name
      this.type = opt?.type
      this.size = teile[0]?.size ?? 0
    }
  },
  console: { warn: (...a) => meldungen.push(a.map(String).join(" ")) },
  fetch: null,
}

/*
 * Nachbau von setTimeout und clearTimeout (MO-115, wie MO-106 Kalt-Review
 * Befund 3): die Bench merkt sich jede Frist und jede Pause, statt zu warten.
 *
 * `_beneosAbrufSignal()` baut die Frist je Abruf aus einem eigenen
 * AbortController und einer Uhr, nicht aus `AbortSignal.timeout`. Eine Uhr
 * ab 60 s ist darum eine Frist: sie wird gemerkt und NICHT gestartet, I1
 * loest sie von Hand aus. Jede kuerzere ist die Pause nach 429 oder 503 und
 * laeuft sofort.
 */
const fristen = []
const pausen = []
const uhren = []
const umgebungZeit = {
  setTimeout: (f, ms) => {
    // INTENTIONAL-SPECIAL-CASE: 60000 ist FRIST_MS in `_beneosBildHolen()`.
    if (ms >= 60000) { fristen.push(ms); uhren.push(f); return uhren.length }
    pausen.push(ms)
    f()
    return 0
  },
  clearTimeout: () => {},
}

// eslint-disable-next-line no-new-func
const bauen = new Function("File", "console", "fetch", "setTimeout", "clearTimeout",
  `${sDa}\n${sDatei}\n${sHolen}\n${sSignal}\nreturn { _beneosBildDa, _beneosBildDatei }`)

function mitFetch(f) {
  return bauen(umgebung.File, umgebung.console, f, umgebungZeit.setTimeout, umgebungZeit.clearTimeout)
}

const { _beneosBildDa } = mitFetch(async () => {
  throw new Error("in Lage D nicht gerufen")
})

const DA_FAELLE = [
  [null, false, "null"],
  [undefined, false, "undefined"],
  ["adresse", false, "eine Zeichenkette ist kein Eintrag"],
  [{}, false, "leerer Eintrag"],
  [{ filename: "x.webp" }, false, "Name ohne Inhalt"],
  [{ image64: "AAA" }, false, "Bytes ohne Namen"],
  [{ url: "https://x/y" }, false, "Adresse ohne Namen"],
  [{ filename: "x.webp", image64: "AAA" }, true, "alte Form"],
  [{ filename: "x.webp", url: "https://x/y" }, true, "neue Form"],
  [{ filename: "x.webp", image64: null, url: "https://x/y" }, true,
    "neue Form, image64 ausdruecklich null"],
  [{ filename: "x.webp", image64: "", url: "" }, false,
    "beide Formen leer, das ist die fehlende Datei"],
  [{ filename: "", image64: "AAA" }, false, "leerer Name"],
  [{ filename: "x.webp", image64: 123 }, false, "Bytes als Zahl"],
  [{ filename: "x.webp", url: 123 }, false, "Adresse als Zahl"],
]

const daFalsch = []
for (const [eingabe, soll, was] of DA_FAELLE) {
  const ist = _beneosBildDa(eingabe)
  if (ist !== soll) daFalsch.push(`${was}: soll ${soll}, ist ${ist}`)
}
pruefe(`D1 ${DA_FAELLE.length} Faelle der Vorpruefung`,
  daFalsch.length === 0,
  daFalsch.length === 0
    ? `${DA_FAELLE.length} Faelle, alle wie erwartet`
    : daFalsch.join(" | "))

/*
 * DER WICHTIGSTE EINZELFALL, und er steht eigens da, damit er beim Lesen
 * nicht in der Liste verschwindet: die NEUE Form mit `image64: null` muss
 * `true` geben. Gaebe sie `false`, uebersprungen alle drei Vorpruefungen jede
 * Datei, und der Installer liefe leer durch, ohne eine Zeile zu meckern.
 */
pruefe("D2 die neue Form mit image64=null gilt als vorhanden",
  _beneosBildDa({ filename: "a-1-top.webp", image64: null,
    url: "https://beneos.cloud/index.php?a=cloud-download&token=xy",
    bytes: 4711 }) === true,
  "sonst ueberspringt der Installer im Adressbetrieb JEDE Datei, "
  + "und zwar stillschweigend")

// ═══════════════════════════════════════════════════════════ Lage E ════════

console.log("\nLage E, _beneosBildDatei() gefahren")

function blobMit(n) {
  return { size: n, _blob: true }
}

async function hole(eintrag, antwortgeber) {
  meldungen.length = 0
  const { _beneosBildDatei } = mitFetch(antwortgeber)
  return await _beneosBildDatei(eintrag, "Pruefstand")
}

const ADR = {
  filename: "a-1-top.webp",
  image64: null,
  url: "https://beneos.cloud/index.php?a=cloud-download&token=xy",
  bytes: 1234,
}

beginne("E1")
// E1: die Adresse wird geholt, nicht das base64.
let gerufen = []
let datei = await hole(ADR, async (u) => {
  gerufen.push(u)
  return { ok: true, status: 200, blob: async () => blobMit(1234) }
})
pruefe("E1 die neue Form holt die Adresse",
  datei !== null && datei.name === "a-1-top.webp"
    && gerufen.length === 1 && gerufen[0] === ADR.url,
  datei === null ? "KEINE Datei zurueck"
    : `${gerufen.length} Abruf(e), Ziel ${gerufen[0]}`)

beginne("E2")
// E2: die Adresse hat Vorrang, auch wenn base64 dabei steht.
gerufen = []
datei = await hole({ ...ADR, image64: "QUFB" }, async (u) => {
  gerufen.push(u)
  return { ok: true, status: 200, blob: async () => blobMit(1234) }
})
pruefe("E2 die Adresse hat Vorrang vor mitgeschicktem base64",
  gerufen.length === 1 && gerufen[0] === ADR.url,
  gerufen.length === 0 ? "KEIN Abruf, also wurde base64 genommen"
    : `Ziel ${gerufen[0]}`)

beginne("E3")
// E3: die alte Form geht weiter, und zwar ueber den base64-Umschlag.
gerufen = []
datei = await hole({ filename: "a-1-top.webp", image64: "QUFB" },
  async (u) => {
    gerufen.push(u)
    return { ok: true, status: 200, blob: async () => blobMit(3) }
  })
pruefe("E3 die alte Form geht weiter",
  datei !== null && gerufen.length === 1
    && typeof gerufen[0] === "string"
    && gerufen[0].startsWith("data:image/webp;base64,"),
  datei === null ? "KEINE Datei zurueck"
    : `Ziel ${String(gerufen[0]).slice(0, 32)}`)

beginne("E4")
// E4: die Bytezahl wird gegengeprueft.
gerufen = []
datei = await hole(ADR, async (u) => {
  gerufen.push(u)
  return { ok: true, status: 200, blob: async () => blobMit(600) }
})
pruefe("E4 eine zu kurze Datei wird abgewiesen",
  datei === null,
  datei === null
    ? `${gerufen.length} Versuch(e), danach null. Eine halbe WebP landet `
      + "nicht auf der Platte"
    : "DIE KURZE DATEI WURDE GENOMMEN")

pruefe("E4b und sie wird zweimal versucht",
  gerufen.length === 2,
  `${gerufen.length} Versuch(e). Eine abgebrochene Uebertragung ist der `
  + "haeufigste Fall, und ein zweiter Ruf kostet nichts")

pruefe("E4c die Meldung nennt beide Zahlen",
  meldungen.some((m) => m.includes("600") && m.includes("1234")),
  meldungen.length === 0 ? "KEINE Meldung"
    : meldungen[0].slice(0, 80))

beginne("E5")
// E5: 403 wird NICHT wiederholt.
gerufen = []
datei = await hole(ADR, async (u) => {
  gerufen.push(u)
  return { ok: false, status: 403, blob: async () => blobMit(0) }
})
pruefe("E5 ein 403 wird nicht wiederholt",
  datei === null && gerufen.length === 1,
  `${gerufen.length} Versuch(e). Das Zeichen ist abgelaufen oder der `
  + "Anspruch ist weg, und ein zweiter Ruf gibt dieselbe Antwort")

beginne("E6")
// E6: 404 ebenso.
gerufen = []
datei = await hole(ADR, async (u) => {
  gerufen.push(u)
  return { ok: false, status: 404, blob: async () => blobMit(0) }
})
pruefe("E6 ein 404 wird nicht wiederholt",
  datei === null && gerufen.length === 1,
  `${gerufen.length} Versuch(e)`)

beginne("E7")
// E7: 500 WIRD wiederholt, und der zweite Versuch gilt.
gerufen = []
datei = await hole(ADR, async (u) => {
  gerufen.push(u)
  if (gerufen.length === 1) {
    return { ok: false, status: 503, blob: async () => blobMit(0) }
  }
  return { ok: true, status: 200, blob: async () => blobMit(1234) }
})
pruefe("E7 ein 503 wird wiederholt, und der zweite Versuch traegt",
  datei !== null && gerufen.length === 2,
  datei === null
    ? `${gerufen.length} Versuch(e), aber keine Datei. Dann ist der `
      + "Wiederholversuch wirkungslos"
    : `${gerufen.length} Versuche, zweiter erfolgreich. Das ist der `
      + "eigentliche Gewinn: vorher war eine Antwort von 19 MB EIN Versuch")

beginne("E8")
// E8: ein geworfener Fehler wird ebenso wiederholt.
gerufen = []
datei = await hole(ADR, async (u) => {
  gerufen.push(u)
  if (gerufen.length === 1) throw new Error("Netz weg")
  return { ok: true, status: 200, blob: async () => blobMit(1234) }
})
pruefe("E8 ein geworfener Netzfehler wird wiederholt",
  datei !== null && gerufen.length === 2,
  `${gerufen.length} Versuch(e)`)

beginne("E9")
// E9: ein leerer Blob ist keine Datei.
gerufen = []
datei = await hole({ ...ADR, bytes: 0 }, async (u) => {
  gerufen.push(u)
  return { ok: true, status: 200, blob: async () => blobMit(0) }
})
pruefe("E9 ein leerer Blob wird nicht zur Datei",
  datei === null,
  datei === null ? "null statt einer Datei von 0 Byte"
    : "EINE LEERE DATEI WURDE GEBAUT")

beginne("E10")
// E10: ohne Bytezahl wird nicht gegengeprueft, aber genommen.
gerufen = []
const ohneBytes = { filename: "a.webp", image64: null, url: ADR.url }
datei = await hole(ohneBytes, async (u) => {
  gerufen.push(u)
  return { ok: true, status: 200, blob: async () => blobMit(99) }
})
pruefe("E10 ohne Bytezahl in der Antwort wird nicht gegengeprueft",
  datei !== null && gerufen.length === 1,
  datei === null
    ? "ABGEWIESEN. Ein alter Server nennt keine Bytezahl, und dann waere "
      + "jede Datei abgewiesen"
    : "genommen, ein Abruf")

beginne("E11")
// E11: die fehlende Datei gibt null, ohne einen Abruf.
gerufen = []
datei = await hole({ filename: "a.webp", image64: null, url: null },
  async (u) => { gerufen.push(u); return { ok: true, status: 200,
    blob: async () => blobMit(1) } })
pruefe("E11 eine fehlende Datei loest keinen Abruf aus",
  datei === null && gerufen.length === 0,
  `${gerufen.length} Abruf(e). Der Server sagt mit beiden Feldern leer, dass `
  + "die Datei nicht da ist; ein Abruf darauf waere eine Netzrunde fuer "
  + "nichts")

// ═══════════════════════════════════════════════════════════ Lage F ════════
//
// DIE DRAUFSICHT IST DER EINZIGE SONDERFALL, und sie ist der Grund, warum
// dieser Umbau nicht nur Textersatz ist.

console.log("\nLage F, die Draufsicht darf nicht ueberspringen")

/*
 * WARUM SIE ANDERS IST. Jede andere Schreibstelle darf bei einem Fehlschlag
 * weitergehen: die Datei fehlt dann, und `_beneosValidateInstalledAsset`
 * meldet sie als fehlende Ansicht. Die Draufsicht steuert daneben noch den
 * PROTOTYP: `_beneosTopVerfuegbar` entscheidet, ob `prototypeToken.texture`
 * auf `-top.webp` zeigt. Ein `continue` liesse das Feld `undefined`, und der
 * Prototyp zeigte auf eine Datei, die nicht da ist; das ist der 404-Fall aus
 * M8.3.39, den ein Kunde als Fehlerregen in der Konsole gemeldet hat.
 */
// Seit MO-115 holt `_beneosKreaturVorholen()` die Dateien vor der
// Variantenschleife; die Draufsicht nimmt ihre Datei aus
// `vorab.dateien[i].top`. Dass dieser Abruf ueber den Helfer laeuft, halten
// C4 (Zahl der Helferaufrufe) und I13 (gefahrenes Vorholen), nicht I7
// (Kalt-Review MO-115, per Sabotage gemessen).
const topBlock = /const topFile = vorab\.dateien\[i\]\.top[^\n]*\n([\s\S]{0,900}?)topData\._beneosTopVerfuegbar = /
  .exec(code)

pruefe("F1 die Draufsicht nimmt die vorgeholte Datei",
  topBlock !== null,
  topBlock === null
    ? "NICHT GEFUNDEN. Entweder holt sie wieder selbst, oder zwischen "
      + "Datei und _beneosTopVerfuegbar liegen mehr als 900 Zeichen"
    : "const topFile = vorab.dateien[i].top, und das Verfuegbarkeitsfeld folgt")

pruefe("F2 zwischen Abruf und Prototypfeld steht kein continue",
  topBlock !== null && !/\bcontinue\b/.test(topBlock[1]),
  topBlock === null ? "Block nicht geschnitten"
    : /\bcontinue\b/.test(topBlock[1])
      ? "EIN continue. Dann bleibt _beneosTopVerfuegbar undefined, und der "
        + "Prototyp zeigt auf eine Datei, die nicht da ist"
      : "kein continue, das Feld wird in jedem Fall gesetzt")

pruefe("F3 der Upload laeuft nur mit einer Datei",
  /topUpload = topFile\s*\n?\s*\?\s*await _beneosSafeUpload/.test(code),
  /topUpload = topFile/.test(code)
    ? "topFile ? await _beneosSafeUpload(...) : null"
    : "KEIN Riegel vor dem Upload. _beneosSafeUpload bekaeme null als Datei")

// GEGENPROBE zu F2: greift die continue-Suche ueberhaupt? Ein Muster, das
// nichts findet, ist von einem sauberen Block nicht zu unterscheiden.
pruefe("F4 die continue-Suche findet ein continue, wenn eines da ist",
  /\bcontinue\b/.test("  if (!file) continue\n  weiter()"),
  "in einem Probetext mit continue gefunden")

// ═══════════════════════════════════════════════════════════ Lage G ════════
//
// DIE GESAMTMENGE. Keine Schreibstelle darf uebersehen worden sein.

console.log("\nLage G, die Gesamtmenge der Schreibstellen")

/*
 * Jede Stelle, die eine Datei hochlaedt, muss sie ueber den Helfer bekommen.
 * Der Satz zaehlt die Uploads und haelt sie gegen die Helferaufrufe.
 *
 * ZWEI UPLOADS SIND AUSGENOMMEN und stehen hier namentlich, denn eine
 * Ausnahme ohne Namen ist eine Erlaubnis:
 *
 *   - der Upload im Kartenpaketzweig, der eine JSON-Datei schreibt
 *   - der Upload des Installers fuer Dateien aus einem ZIP
 *
 * Beide tragen keine Bilddatei aus einer Cloud-Antwort.
 */
const uploads = (code.match(/_beneosSafeUpload\(/g) || []).length
pruefe("G1 die Suche findet die Uploadstellen",
  uploads >= 12,
  `${uploads} Aufruf(e) von _beneosSafeUpload(. Unter zwoelf heisst, die `
  + "Suche trifft nicht mehr")

// Jede Zeile mit `new File(` muss entweder im Helfer stehen oder eine
// benannte Ausnahme sein. Sonst baut irgendwo wieder jemand von Hand.
const neueDateien = []
for (const zeile of code.split("\n")) {
  if (!/new File\(/.test(zeile)) continue
  neueDateien.push(zeile.trim().slice(0, 72))
}
pruefe("G2 new File() steht nur noch im Helfer und bei Fremddateien",
  neueDateien.length <= 3,
  `${neueDateien.length} Stelle(n) mit new File(:\n       `
  + neueDateien.join("\n       "))

// ═══════════════════════════════════════════════════════════ Lage I ════════
//
// DIE ADRESSE HAT EINE FRIST, DER ABRUF EINE GRENZE (MO-115 auf stream-beta,
// wie MO-106 auf main; Gesamtfrist und Abbruch aus MO-122 Weg A).
//
//   1. Die Adressen gelten 600 s. Der Dialog in
//      `_propagateTokenUpdateToWorld` wartet ohne Frist IN der
//      Variantenschleife; alles, was danach geholt wird, kann 403 sein.
//      Darum holt `_beneosKreaturVorholen()` jede Datei VOR der Schleife.
//   2. Scheitert ein Abruf, bleibt beim Update die alte Datei liegen. Mit der
//      neuen Signatur gespeichert, ueberspraenge jeder spaetere Lauf das
//      Asset. Darum wird gesammelt, gemeldet und "" gespeichert.
//   3. Ein Abruf ohne Frist kann haengen und haelt die ganze Kette an; nach
//      429 oder 503 kam der zweite Versuch ohne Pause.
//   4. Die Frist je Abruf begrenzt eine Datei, nicht die Kreatur. Je Kreatur
//      gilt darum eine Gesamtfrist, und nach drei Fehlschlaegen in Folge wird
//      nichts mehr geholt.
//   5. Im Streambetrieb liegen Token, Draufsicht und, wenn die Posenliste es
//      nennt, das Journalbild am Tor. Das Vorholen holt sie nicht.

console.log("\nLage I, Frist, Pause, Vorholen und Signatur")

async function holeMit(eintrag, antwortgeber, fehlend) {
  meldungen.length = 0
  fristen.length = 0
  pausen.length = 0
  uhren.length = 0
  const { _beneosBildDatei } = mitFetch(antwortgeber)
  return await _beneosBildDatei(eintrag, "Pruefstand", fehlend)
}

// I1 loest die gemerkte Frist von Hand aus, waehrend der Abruf laeuft. Ein
// Signal, das danach nicht abgebrochen ist, haengt nicht an der Uhr.
beginne("I1")
let initGesehen = null
let abgebrochen = null
await holeMit(ADR, async (u, init) => {
  initGesehen = init
  uhren.at(-1)?.()
  abgebrochen = init?.signal?.aborted === true
  return { ok: true, status: 200, blob: async () => blobMit(1234) }
})
pruefe("I1 jeder Abruf einer Adresse traegt eine Frist von 60 s, die ihn abbricht",
  fristen.length === 1 && fristen[0] === 60000 && abgebrochen === true,
  `Fristen ${JSON.stringify(fristen)}, Signal ${initGesehen?.signal ? "da" : "FEHLT"}, `
  + `nach Ablauf ${abgebrochen ? "abgebrochen" : "NICHT abgebrochen"}`)

beginne("I2")
for (const status of [503, 429]) {
  let n = 0
  const d = await holeMit(ADR, async () => {
    n += 1
    if (n === 1) return { ok: false, status, blob: async () => blobMit(0) }
    return { ok: true, status: 200, blob: async () => blobMit(1234) }
  })
  pruefe(`I2 nach ${status} wartet der zweite Versuch 1 s`,
    d !== null && n === 2 && pausen.length === 1 && pausen[0] === 1000,
    `${n} Versuch(e), Pausen ${JSON.stringify(pausen)}`)
}

beginne("I3")
await holeMit(ADR, async () => ({ ok: true, status: 200, blob: async () => blobMit(1234) }))
pruefe("I3 ein erfolgreicher Abruf wartet nicht",
  pausen.length === 0, `Pausen ${JSON.stringify(pausen)}`)

beginne("I4")
let fehlend = []
await holeMit(ADR, async () => ({ ok: false, status: 403, blob: async () => blobMit(0) }), fehlend)
pruefe("I4 ein gescheiterter Abruf landet in der Fehlliste",
  fehlend.length === 1 && fehlend[0] === "Pruefstand",
  `Fehlliste ${JSON.stringify(fehlend)}`)

beginne("I5")
fehlend = []
await holeMit(ADR, async () => ({ ok: true, status: 200, blob: async () => blobMit(1234) }), fehlend)
const fehlend5 = fehlend.length
fehlend = []
await holeMit({ filename: "a.webp", image64: null, url: null }, async () => {
  throw new Error("nicht gerufen")
}, fehlend)
pruefe("I5 Erfolg und Katalogluecke fuellen die Fehlliste nicht",
  fehlend5 === 0 && fehlend.length === 0,
  `nach Erfolg ${fehlend5}, nach fehlender Datei ${fehlend.length}. Die `
  + "Katalogluecke meldet die Nachpruefung, nicht der Abruf")

// Quelltext: die Variantenschleife der Kreatur holt nichts mehr selbst, und
// vor ihr steht das Vorholen.
const SCHLEIFE = "for (let i = 0; i < tokenData.tokenImages.length; i++) {"
const schleifeAb = code.indexOf(SCHLEIFE)
const dialogAb = schleifeAb < 0 ? -1
  : code.indexOf("_propagateTokenUpdateToWorld(fullId, imported, existingWorldActors", schleifeAb)
const imSchleifenkopf = schleifeAb < 0 || dialogAb < 0 ? null
  : (code.slice(schleifeAb, dialogAb).match(/_beneosBildDatei\(|_beneosBildHolen\(|\bfetch\(/g) || []).length
const vorSchleife = schleifeAb < 0 ? 0
  : (code.slice(Math.max(0, schleifeAb - 1500), schleifeAb)
    .match(/const vorab = await _beneosKreaturVorholen\(tokenData\.tokenImages, /g) || []).length
pruefe("I6 die Variantenschleife holt bis zum Dialog keine Datei selbst",
  imSchleifenkopf === 0,
  imSchleifenkopf === null ? "Schleife oder Dialog NICHT GEFUNDEN"
    : `${imSchleifenkopf} Abruf(e) zwischen Schleifenbeginn und Dialog. Jeder davon kann `
      + "nach 600 s Dialog 403 sein")
pruefe("I7 vor der Schleife steht das Vorholen der Kreatur",
  vorSchleife === 1,
  `${vorSchleife} Aufruf(e) von _beneosKreaturVorholen(tokenData.tokenImages, ...) `
  + "direkt vor der Schleife (erwartet 1)")

// GEGENPROBE zu I6: greift die Suche auf dem alten Schleifenrumpf?
pruefe("I8 die Suche trifft einen Abruf im Schleifenrumpf, wenn einer da ist",
  (`${SCHLEIFE}\n  let file = await _beneosBildDatei(x, y)\n _propagateTokenUpdateToWorld(fullId, imported, existingWorldActors`
    .match(/_beneosBildDatei\(|_beneosBildHolen\(|\bfetch\(/g) || []).length === 1,
  "im Probetext gefunden")

const alteSignatur = code.match(/contentSignature: (?:token|item|spell)Data\?\.contentSignature/g) || []
const neueSignatur = code.match(/const signatur = fehlend\.length \? "" : \((?:token|item|spell)Data\?\.contentSignature \?\? ""\)/g) || []
pruefe("I9 gespeichert wird die Signatur nur ohne Fehlschlag",
  alteSignatur.length === 0 && neueSignatur.length === 3,
  `${alteSignatur.length} Stelle(n) schreiben die Signatur der Antwort direkt, `
  + `${neueSignatur.length} von 3 Arten (Kreatur, Item, Spell) rechnen sie aus der Fehlliste`)

const melden = (code.match(/_beneosFehlendMelden\(/g) || []).length
const schluessel = /BENEOS\.Cloud\.Notification\.DownloadFailed/.test(code)
pruefe("I10 Kreatur, Item, Spell und PF2e melden ihre Fehlliste",
  melden === 5 && schluessel,
  `${melden} Aufruf(e) von _beneosFehlendMelden( (erwartet Definition plus vier), `
  + `Schluessel DownloadFailed ${schluessel ? "da" : "FEHLT"}`)

/*
 * DAS VORHOLEN GEFAHREN (I11 bis I16). `_beneosKreaturVorholen()` laeuft mit
 * den echten Helfern und den echten Konstanten aus dem Quelltext. Die drei
 * Streamregeln (`varianteStreamt`, `journalbildImSpiegel`,
 * `_beneosKreaturDateiOk`) stehen in eigenen Modulen und sind hier
 * Attrappen: sie entscheiden nur, OB gestreamt wird, und die Bench prueft,
 * dass das Vorholen dieser Entscheidung folgt.
 */
const sVorholen = schneide("_beneosKreaturVorholen")
const konstanten = (quelle.match(/^const KREATUR_(?:FRIST_MS|ABBRUCH_NACH) = \d+$/gm) || [])
const fristWert = Number((/^const KREATUR_FRIST_MS = (\d+)$/m.exec(quelle) || [])[1])
const abbruchWert = Number((/^const KREATUR_ABBRUCH_NACH = (\d+)$/m.exec(quelle) || [])[1])
// eslint-disable-next-line no-new-func
const bauenVorholen = sVorholen === null || konstanten.length !== 2 ? null
  : new Function("File", "console", "fetch", "setTimeout", "clearTimeout",
    "varianteStreamt", "journalbildImSpiegel", "_beneosKreaturDateiOk",
    `${konstanten.join("\n")}\n${sDa}\n${sDatei}\n${sHolen}\n${sSignal}\n${sVorholen}\n`
    + "return { _beneosKreaturVorholen }")
const kEintrag = (n) => ({ filename: `k-${n}.webp`, url: `https://example.invalid/${n}`, image64: null })
const kreatur = (v) => Array.from({ length: v }, (_, i) => ({
  token: kEintrag(`${i}t`), journal: kEintrag(`${i}j`), avatar: kEintrag(`${i}a`), top: kEintrag(`${i}o`),
}))
const gelingt = async () => ({ ok: true, status: 200, blob: async () => blobMit(1234) })
const scheitert = async () => { throw new TypeError("Failed to fetch") }

// `zeit` ist die Attrappe der Uhr oder, fuer die Asset-Frist, die echte.
function vorholenMit(antwortgeber, zeit = umgebungZeit) {
  return bauenVorholen(umgebung.File, umgebung.console, antwortgeber, zeit.setTimeout, zeit.clearTimeout,
    ({ streamt }) => streamt,
    (posen) => ({ zustand: posen?.imSpiegel === true, pfad: "" }),
    () => true)._beneosKreaturVorholen
}

if (bauenVorholen === null) {
  pruefe("I11 _beneosKreaturVorholen und seine Konstanten sind schneidbar", false,
    `Funktion ${sVorholen === null ? "FEHLT" : "da"}, Konstanten ${konstanten.length} von 2`)
} else {
  // INTENTIONAL-SPECIAL-CASE: 600000 ist die Gueltigkeit der Adressen (600 s,
  // cloud-download), 3 der Betreiberentscheid zu MO-122 Weg A.
  pruefe("I11 die Asset-Frist liegt unter der Gueltigkeit der Adressen, der Abbruch bei 3",
    fristWert > 0 && fristWert < 600000 && abbruchWert === 3,
    `KREATUR_FRIST_MS ${fristWert} (Adressen gelten 600000), KREATUR_ABBRUCH_NACH ${abbruchWert}`)

  beginne("I12")
  const geholt12 = []
  const r12 = await vorholenMit(async (u) => { geholt12.push(u.slice(-2)); return gelingt() })(
    kreatur(2), "probe", { streamt: false })
  const vier = r12.dateien.every((d) => d.token && d.journal && d.avatar && d.top)
  pruefe("I12 ohne Streambetrieb holt das Vorholen alle vier Ansichten je Variante",
    geholt12.length === 8 && vier && r12.fehlend.length === 0,
    `${geholt12.length} Abrufe (erwartet 8), alle vier Dateien je Variante ${vier ? "da" : "NICHT da"}, `
    + `Fehlliste ${r12.fehlend.length}`)

  beginne("I13")
  let n13 = 0
  const r13 = await vorholenMit(async () => { n13 += 1; return scheitert() })(
    kreatur(20), "probe", { streamt: false })
  let n13b = 0
  const r13b = await vorholenMit(async (u) => { n13b += 1; return /\/\d+t$/.test(u) ? scheitert() : gelingt() })(
    kreatur(20), "probe", { streamt: false })
  pruefe("I13 nach drei Fehlschlaegen in Folge wird nichts mehr geholt, ein einzelner bricht nicht ab",
    n13 === 2 * abbruchWert && r13.fehlend.length === 80
      && r13b.fehlend.length === 20 && r13b.dateien.every((d) => d.avatar),
    `Totalausfall: ${n13} Abrufe (erwartet ${2 * abbruchWert}), Fehlliste ${r13.fehlend.length} von 80; `
    + `jedes Token scheitert: Fehlliste ${r13b.fehlend.length} (erwartet 20), ${n13b} Abrufe`)

  // Server nimmt an und antwortet nie; nur das Signal beendet den Abruf. Die
  // Gesamtfrist steht hier auf 50 ms und laeuft mit der echten Uhr.
  beginne("I14")
  const haengt = (_u, o) => new Promise((_ja, nein) => {
    const s = o?.signal
    if (!s) return
    if (s.aborted) { nein(s.reason); return }
    s.addEventListener("abort", () => nein(s.reason), { once: true })
  })
  const t0 = Date.now()
  // Der Waechter haelt die Ereignisschleife bewusst am Leben (kein unref):
  // haengt das Vorholen ohne eigenen Handle, endet der Lauf sonst mit
  // exit 13 ohne I14-Zeile, und der Bericht nennt die Pruefung nicht.
  let waechter14
  const r14 = await Promise.race([
    vorholenMit(haengt, { setTimeout, clearTimeout })(kreatur(20), "probe", { streamt: false, fristMs: 50 }),
    new Promise((ja) => { waechter14 = setTimeout(() => ja(null), 5000) }),
  ])
  clearTimeout(waechter14)
  const dauer14 = Date.now() - t0
  pruefe("I14 die Asset-Frist beendet das Vorholen bei einem Server ohne Antwort",
    r14 !== null && dauer14 < 2000 && r14.fehlend.length === 80,
    r14 === null ? "nach 5 s noch nicht fertig"
      : `${dauer14} ms bei 50 ms Frist, Fehlliste ${r14.fehlend.length} von 80`)

  beginne("I15")
  const geholt15 = []
  const holt15 = async (u) => { geholt15.push(u.slice(-1)); return gelingt() }
  const r15 = await vorholenMit(holt15)(kreatur(3), "probe", { streamt: true, posen: { imSpiegel: true } })
  const imSpiegelNur = geholt15.join("")
  geholt15.length = 0
  await vorholenMit(holt15)(kreatur(3), "probe", { streamt: true, posen: { imSpiegel: false } })
  const ohneSpiegel = geholt15.join("")
  pruefe("I15 im Streambetrieb holt das Vorholen nur, was nicht am Tor liegt",
    imSpiegelNur === "aaa" && ohneSpiegel === "jajaja"
      && r15.dateien.every((d) => d.variantStreamt && d.journalStreamt && !d.token && !d.top),
    `Journal im Spiegel: geholt ${JSON.stringify(imSpiegelNur)} (erwartet nur Avatare), `
    + `Journal nicht im Spiegel: ${JSON.stringify(ohneSpiegel)} (erwartet Journal und Avatar)`)

  // Nach einem Abbruch holt auch die Reparatur nichts nach (Kalt-Review
  // MO-115): sie hat keine eigene Frist und haengte sonst am selben Server.
  // Gefahren: `abgebrochen` nur bei Totalausfall und Frist, nicht bei
  // einzelnen Fehlschlaegen. Quelltext: der Token-Zweig fragt es ab.
  beginne("I16")
  const sperrt = /if \(!vorab\.abgebrochen\) await _beneosRepairMissingAspects\("token"/.test(quelle)
  const flaggen = [r12.abgebrochen, r13.abgebrochen, r13b.abgebrochen, r14?.abgebrochen]
  pruefe("I16 nach einem Abbruch des Vorholens laeuft keine Reparatur",
    sperrt && flaggen.join(",") === "false,true,false,true",
    `Reparatur im Token-Zweig ${sperrt ? "hinter vorab.abgebrochen" : "NICHT gesperrt"}; `
    + `abgebrochen heil/Totalausfall/einzeln/Frist: ${flaggen.join(",")} (erwartet false,true,false,true)`)
}

console.log("")
console.log("Der Installer kann Adressen lesen, faellt ohne sie auf base64")
console.log("zurueck, und keine Vorpruefung haengt mehr an den Bytes.")
console.log("NICHT PRUEFBAR: ob ein echter Abruf am Tor die gemeinte Datei")
console.log("liefert, und ob ein Upload in Foundry ankommt. Das erste braucht")
console.log("cluster031, das zweite ein laufendes Foundry mit Konto.")
console.log("Ebenso nicht: ob zwoelf kleine Abrufe auf dem Weg aus")
console.log("`OP-PRJ-190` wirklich besser tragen als eine grosse Antwort. Das")
console.log("ist gerechnet und am Kundenanschluss nicht gemessen, und dafuer")
console.log("gibt es den Schalter.")
console.log("")
console.log(`Ergebnis: ${gruen} gehalten, ${rot} Befund(e).`)
process.exit(rot === 0 ? 0 : 1)
