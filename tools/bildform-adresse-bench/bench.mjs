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
 *
 * ─── IN DER KUNDENLINIE (main) SEIT MO-106 ─────────────────────────────────
 *
 * Uebertragen von stream-beta (d1304012 und MO-066), ohne die Stream-Zweige.
 * Auf main heisst das Verfuegbarkeitsfeld der Draufsicht `_beneosUploaded`,
 * und main hat eine vierte Stelle, die nach `image64` fragte: die Wahl des
 * Prototyps (`topAssetAvailable`). Sie haelt Lage H fest.
 *
 * Den Pfad zur Datei nennt `new URL(...)`, damit tools/haken/betroffen.mjs
 * ihn als Gegenstand erkennt. BILDFORM_CLOUD setzt eine andere Datei unter
 * Pruefung ein (Sabotagelaeufer und Rotbeleg gegen den alten Stand).
 */

import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

const CLOUD = process.env.BILDFORM_CLOUD
  || fileURLToPath(new URL("../../scripts/beneos_cloud.js", import.meta.url))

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
 * (80 von 80 Bildern bytegleich mit base64). Fuer die Kundenlinie gilt sie
 * mit MO-106, ausgeliefert erst nach gruener Liveprobe. Der Satz wird rot, sobald jemand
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
pruefe("C4 zwoelf Schreibstellen plus die Definition rufen den Helfer",
  aufrufe === 13,
  `${aufrufe} Vorkommen von _beneosBildDatei(. Erwartet 13: zwoelf `
  + "Schreibstellen und die Definition. Weniger heisst, eine Stelle baut "
  + "wieder von Hand")

const daAufrufe = (code.match(/_beneosBildDa\(/g) || []).length
pruefe("C5 drei Vorpruefungen plus Definition plus der Helfer rufen _beneosBildDa",
  daAufrufe === 5,
  `${daAufrufe} Vorkommen von _beneosBildDa(. Erwartet 5: drei `
  + "Vorpruefungen, die Definition, und der Riegel in _beneosBildDatei()")

// ═══════════════════════════════════════════════════════════ Lage D ════════
//
// DIE HELFER WIRKLICH GEFAHREN. Das ist der Teil, der nicht am Quelltext
// haengt.

console.log("\nLage D, _beneosBildDa() gefahren")

const sDa = schneide("_beneosBildDa")
const sDatei = schneide("_beneosBildDatei")
// Seit MO-106 liegt der Abruf in `_beneosBildHolen()`; vorher stand er im
// Rumpf von `_beneosBildDatei()`. Fehlt er, faehrt die Bench den alten Stand.
const sHolen = schneide("_beneosBildHolen") ?? ""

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

// Nachbau von AbortSignal.timeout und setTimeout (MO-106, Kalt-Review
// Befund 3): die Bench merkt sich jede Frist und jede Pause, statt zu warten.
const fristen = []
const pausen = []
const umgebungZeit = {
  AbortSignal: { timeout: (ms) => { fristen.push(ms); return { frist: ms } } },
  setTimeout: (f, ms) => { pausen.push(ms); f(); return 0 },
}

// eslint-disable-next-line no-new-func
const bauen = new Function("File", "console", "fetch", "AbortSignal", "setTimeout",
  `${sDa}\n${sDatei}\n${sHolen}\nreturn { _beneosBildDa, _beneosBildDatei }`)

function mitFetch(f) {
  return bauen(umgebung.File, umgebung.console, f, umgebungZeit.AbortSignal, umgebungZeit.setTimeout)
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
 * PROTOTYP: `_beneosUploaded` entscheidet, ob `prototypeToken.texture`
 * auf `-top.webp` zeigt. Das Feld muss deshalb genau dann wahr sein, wenn der
 * Upload einen Pfad meldet; ein fest wahres Feld liesse den Prototyp auf eine
 * Datei zeigen, die nicht da ist (der 404-Fall aus M8.3.39, den ein Kunde als
 * Fehlerregen in der Konsole gemeldet hat). Ein `continue` im Block
 * uebersprunge Journal und Actor der ganzen Variante (Kalt-Review MO-106).
 */
// Seit der Haertung (Lage I) holt die Kreatur ihre Dateien vor der
// Variantenschleife; die Draufsicht nimmt ihre Datei aus `dateien[i].top`,
// und I7 haelt, dass dieser Abruf ueber den Helfer laeuft.
const topBlock = /const topFile = dateien\[i\]\.top[^\n]*\n([\s\S]{0,900}?)topData\._beneosUploaded = /
  .exec(code)

pruefe("F1 die Draufsicht nimmt die vorgeholte Datei",
  topBlock !== null,
  topBlock === null
    ? "NICHT GEFUNDEN. Entweder holt sie wieder selbst, oder zwischen "
      + "Datei und _beneosUploaded liegen mehr als 900 Zeichen"
    : "const topFile = dateien[i].top, und das Verfuegbarkeitsfeld folgt")

pruefe("F2 zwischen Abruf und Prototypfeld steht kein continue",
  topBlock !== null && !/\bcontinue\b/.test(topBlock[1]),
  topBlock === null ? "Block nicht geschnitten"
    : /\bcontinue\b/.test(topBlock[1])
      ? "EIN continue. Dann fehlen Journal und Actor der Variante"
      : "kein continue, das Feld wird in jedem Fall gesetzt")

pruefe("F2b das Prototypfeld folgt dem Ergebnis des Uploads",
  /topData\._beneosUploaded = !!\(topUpload && topUpload\.path\)/.test(code),
  /topData\._beneosUploaded = !!\(topUpload && topUpload\.path\)/.test(code)
    ? "topData._beneosUploaded = !!(topUpload && topUpload.path)"
    : "NICHT GEFUNDEN. Ein Feld, das nicht am Upload haengt, laesst den "
      + "Prototyp auf eine Datei zeigen, die nicht da ist (M8.3.39)")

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

// Jeder Abruf ueber den Helfer kann null liefern. Die Zeile danach muss das
// abfangen, sonst bekaeme _beneosSafeUpload null als Datei. Die Draufsicht
// haelt F3; hier stehen die uebrigen elf Rufer, bei der Kreatur die drei
// Stellen, die ihre vorgeholte Datei aus `dateien[i]` nehmen.
const RIEGEL_ABRUF = /^[ \t]*(?:let |const )?(\w+) = (?:await _beneosBildDatei\(|dateien\[i\]\.)[^\n]*\n([^\n]*)/gm
const ohneRiegel = []
let abrufe = 0
for (const m of code.matchAll(RIEGEL_ABRUF)) {
  if (m[1] === "topFile") continue
  abrufe += 1
  if (!m[2].includes(`if (${m[1]})`) && !m[2].includes(`if (!${m[1]})`)) ohneRiegel.push(m[0].split("\n")[0].trim().slice(0, 72))
}
pruefe("F5 nach jedem Abruf ueber den Helfer prueft die naechste Zeile auf null",
  abrufe === 11 && ohneRiegel.length === 0,
  `${abrufe} Abruf(e) ausser der Draufsicht (erwartet 11), ohne Riegel: `
  + (ohneRiegel.length ? ohneRiegel.join(" | ") : "keiner"))

// ═══════════════════════════════════════════════════════════ Lage G ════════
//
// DIE GESAMTMENGE. Keine Schreibstelle darf uebersehen worden sein.

console.log("\nLage G, die Gesamtmenge der Schreibstellen")

/*
 * Jede Stelle, die eine Bilddatei aus einer Cloud-Antwort hochlaedt, muss sie
 * ueber den Helfer bekommen. Auf main stehen 13 Aufrufe von
 * `_beneosSafeUpload(`: die Definition und die zwoelf Schreibstellen, genau
 * so viele wie Helferaufrufe in C4. Eine dreizehnte Schreibstelle aendert
 * diese Zahl und muss hier bewusst nachgezogen werden.
 *
 * EINE STELLE MIT `new File(` IST AUSGENOMMEN und steht hier namentlich,
 * denn eine Ausnahme ohne Namen ist eine Erlaubnis: der Upload des
 * Installers fuer Dateien aus einem ZIP. Er traegt keine Bilddatei aus einer
 * Cloud-Antwort. Die zweite ist die im Helfer selbst.
 */
const uploads = (code.match(/_beneosSafeUpload\(/g) || []).length
pruefe("G1 Uploadstellen und Helferaufrufe sind gleich viele",
  uploads === 13,
  `${uploads} Aufruf(e) von _beneosSafeUpload( (erwartet 13: Definition `
  + "plus zwoelf Schreibstellen)")

// Jede Zeile mit `new File(` muss entweder im Helfer stehen oder die
// benannte Ausnahme sein. Sonst baut irgendwo wieder jemand von Hand.
const neueDateien = []
for (const zeile of code.split("\n")) {
  if (!/new File\(/.test(zeile)) continue
  neueDateien.push(zeile.trim().slice(0, 72))
}
pruefe("G2 new File() steht nur noch im Helfer und beim ZIP-Upload",
  neueDateien.length === 2,
  `${neueDateien.length} Stelle(n) mit new File(:\n       `
  + neueDateien.join("\n       "))

// ═══════════════════════════════════════════════════════════ Lage H ════════
//
// DIE WAHL DES PROTOTYPS (MO-106, nur auf main). Nach dem Upload entscheidet
// `topAssetAvailable`, ob der Prototyp auf `-top.webp` zeigt. Auf main fragte
// sie zusaetzlich nach `topData?.image64`. Mit Adressen ist das immer null:
// die Draufsicht laege auf der Platte, der Prototyp bliebe still auf 2.5D,
// und der Kunde bekaeme den Hinweis TopDownMissing fuer eine Datei, die da ist.

console.log("\nLage H, die Wahl des Prototyps haengt am Upload, nicht an den Bytes")

const wahlZeilen = code.split("\n").filter((z) => /const topAssetAvailable = /.test(z))
pruefe("H1 die Suche findet die Wahl des Prototyps genau einmal",
  wahlZeilen.length === 1,
  `${wahlZeilen.length} Zeile(n) mit const topAssetAvailable = `)

const wahl = wahlZeilen[0] ?? ""
pruefe("H2 die Wahl fragt nach dem Upload und dem Dateinamen",
  /topData\._beneosUploaded/.test(wahl) && /topData\?\.filename/.test(wahl),
  wahl.trim().slice(0, 110) || "keine Zeile")

pruefe("H3 die Wahl fragt nicht nach image64",
  wahl !== "" && !/image64/.test(wahl),
  /image64/.test(wahl)
    ? "fragt nach image64. Mit Adressen bliebe der Prototyp still auf 2.5D"
    : "ohne image64")

// GEGENPROBE zu H3: greift das Muster auf der alten Zeile von main?
pruefe("H4 die image64-Suche trifft die alte Fassung der Wahl",
  /image64/.test("const topAssetAvailable = !!(topData?.image64 && topData?.filename && topData._beneosUploaded)"),
  "in der Zeile von ca5e0302 gefunden")

// ═══════════════════════════════════════════════════════════ Lage I ════════
//
// DIE ADRESSE HAT EINE FRIST, DER ABRUF EINE GRENZE (MO-106, Kalt-Review
// Befunde 1 bis 3, Betreiberentscheid 03.12.2026 Variante A).
//
//   1. Die Adressen gelten 600 s. Der Dialog in
//      `_propagateTokenUpdateToWorld` wartet ohne Frist IN der
//      Variantenschleife; alles, was danach geholt wird, kann 403 sein.
//      Darum holt der Installer jede Datei einer Kreatur VOR der Schleife.
//   2. Scheitert ein Abruf, bleibt beim Update die alte Datei liegen. Mit der
//      neuen Signatur gespeichert, ueberspraenge jeder spaetere Lauf die
//      Kreatur. Darum wird gesammelt, gemeldet und "" gespeichert.
//   3. Ein Abruf ohne Frist kann haengen und haelt die ganze Kette an; nach
//      429 oder 503 kam der zweite Versuch ohne Pause.

console.log("\nLage I, Frist, Pause, Vorholen und Signatur")

async function holeMit(eintrag, antwortgeber, fehlend) {
  meldungen.length = 0
  fristen.length = 0
  pausen.length = 0
  const { _beneosBildDatei } = mitFetch(antwortgeber)
  return await _beneosBildDatei(eintrag, "Pruefstand", fehlend)
}

beginne("I1")
let initGesehen = null
await holeMit(ADR, async (u, init) => {
  initGesehen = init
  return { ok: true, status: 200, blob: async () => blobMit(1234) }
})
pruefe("I1 jeder Abruf einer Adresse traegt eine Frist von 60 s",
  fristen.length === 1 && fristen[0] === 60000 && initGesehen?.signal?.frist === 60000,
  `Fristen ${JSON.stringify(fristen)}, Signal ${JSON.stringify(initGesehen?.signal ?? null)}`)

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

// Quelltext: die Variantenschleife der Kreatur holt nichts mehr selbst.
const SCHLEIFE = "for (let i = 0; i < tokenData.tokenImages.length; i++) {"
const schleifeAb = code.indexOf(SCHLEIFE)
const dialogAb = schleifeAb < 0 ? -1
  : code.indexOf("_propagateTokenUpdateToWorld(fullId, imported, existingWorldActors", schleifeAb)
const imSchleifenkopf = schleifeAb < 0 || dialogAb < 0 ? null
  : (code.slice(schleifeAb, dialogAb).match(/_beneosBildDatei\(/g) || []).length
const vorSchleife = schleifeAb < 0 ? 0
  : (code.slice(Math.max(0, schleifeAb - 2500), schleifeAb).match(/await _beneosBildDatei\([^\n]*fehlend\)/g) || []).length
pruefe("I6 die Variantenschleife holt bis zum Dialog keine Datei selbst",
  imSchleifenkopf === 0,
  imSchleifenkopf === null ? "Schleife oder Dialog NICHT GEFUNDEN"
    : `${imSchleifenkopf} Abruf(e) zwischen Schleifenbeginn und Dialog. Jeder davon kann `
      + "nach 600 s Dialog 403 sein")
pruefe("I7 vor der Schleife werden die vier Ansichten geholt",
  vorSchleife === 4,
  `${vorSchleife} Abruf(e) mit Fehlliste vor der Schleife (erwartet token, journal, avatar, top)`)

// GEGENPROBE zu I6: greift die Suche auf dem alten Schleifenrumpf?
pruefe("I8 die Suche trifft einen Abruf im Schleifenrumpf, wenn einer da ist",
  (`${SCHLEIFE}\n  let file = await _beneosBildDatei(x, y)\n _propagateTokenUpdateToWorld(fullId, imported, existingWorldActors`
    .match(/_beneosBildDatei\(/g) || []).length === 1,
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
