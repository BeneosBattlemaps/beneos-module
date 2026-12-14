/**
 * stream-offline-leiste.test.mjs - steht in der Offline-Leiste des
 * Kartenfensters das Wort "Offline" statt des Festplatten-Icons? Seit stre-T-873.
 *
 * Betreiberentscheid 05.12.2026: Ein Icon neben einer Zahl ist Dekoration, das
 * Wort sagt, wofuer die Zahl steht. Das Wort steht in der Vorlage und nicht im
 * Kurztext von `vorratsanzeige`, denn die Funktion rechnet nur und kennt keine
 * Sprache. Der Schluessel steht woertlich im Aufruf, damit diese Probe ihn
 * findet. Die Sprachwache (tools/stream-sprachen-bench) prueft nur, dass er in
 * allen 14 Sprachdateien steht; den Aufruf in templates/cloud-v2 liest sie
 * nicht (sie liest Aufrufe nur aus templates/stream).
 *
 * Zwei Werte: Die Leiste aendert sich (Wort da, Icon weg), die Kartenabzeichen
 * und der Kurztext aendern sich nicht. Handlebars gibt es in Node nicht; die
 * Vorlage wird am Text geprueft.
 *
 * Aufruf: node scripts/stream/stream-offline-leiste.test.mjs
 */
import { readFileSync, readdirSync } from "node:fs"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"
import { pruefstand, installiereFoundry } from "../../tools/lib/foundry-attrappe.mjs"

const HIER = dirname(fileURLToPath(import.meta.url))
const WURZEL = join(HIER, "..", "..")
const { gleich, struktur, abschnitt, ende } = pruefstand("stream-offline-leiste, Wort statt Icon")

const SCHLUESSEL = "BENEOS.Stream.Offline.BarLabel"
const vorlage = readFileSync(join(WURZEL, "templates/cloud-v2/parts/results-pane.hbs"), "utf8")

abschnitt("Wert 1: die Leiste traegt das Wort und kein Icon")
{
  const start = vorlage.indexOf('class="bc-offline-bar"')
  const leiste = start < 0 ? "" : vorlage.slice(start, vorlage.indexOf("</button>", start))
  struktur("die Leiste steht in der Vorlage", start >= 0, true)
  struktur("kein Icon in der Leiste", /<i\b|fa-/.test(leiste), false)
  const wort = leiste.indexOf(`{{localize "${SCHLUESSEL}"}}`)
  const zahl = leiste.indexOf("offlineVorrat.kurzText")
  struktur("das Wort steht woertlich als localize-Aufruf", wort >= 0, true)
  struktur("das Wort steht vor der Zahl", wort >= 0 && zahl > wort, true)
  struktur("aria-label bleibt", leiste.includes('aria-label="{{localize "BENEOS.Stream.Doku.Summary"}}"'), true)
  struktur("Tooltip bleibt", leiste.includes('data-tooltip="{{offlineVorrat.hinweis}}"'), true)
}

abschnitt("Wert 2: Kartenabzeichen und Kurztext bleiben, wie sie sind")
{
  // Die Kartenabzeichen gehoeren MO-145. Ihr Icon pinnt die Probe nicht, denn
  // MO-145 darf es aendern; sie prueft nur, dass das Wort nicht dorthin wandert.
  struktur("Kartenabzeichen: offlineText zweimal",
    (vorlage.match(/\{\{card\.offlineText\}\}/g) || []).length, 2)
  struktur("das Wort steht genau einmal in der Vorlage, nur in der Leiste",
    vorlage.split(SCHLUESSEL).length - 1, 1)
  installiereFoundry()
  const { vorratsanzeige } = await import("./stream-offline.mjs")
  gleich("Kurztext ohne Wort", vorratsanzeige(1.2 * 1073741824, 5 * 1073741824).kurzText, "1.2 / 5 GB")
}

abschnitt("Sprachen: jede Datei traegt das Wort in eigener Uebersetzung")
{
  const ordner = join(WURZEL, "lang")
  const dateien = readdirSync(ordner).filter((n) => n.endsWith(".json")).sort()
  struktur("vierzehn Sprachdateien", dateien.length, 14)
  const wert = {}
  const fehlt = []
  const strich = []
  const abweichend = []
  for (const n of dateien) {
    const j = JSON.parse(readFileSync(join(ordner, n), "utf8"))
    const w = j[SCHLUESSEL]
    wert[n] = w
    if (typeof w !== "string" || w.trim() === "") fehlt.push(n)
    else if (/[–—]/.test(w)) strich.push(n)
    // Dieselbe Leiste traegt den Reiter "Offline" (BENEOS.Cloud.Bmap.Offline).
    // Das Wort vor der Zahl heisst in jeder Sprache genauso, sonst stehen in
    // einer Zeile zwei Begriffe fuer dieselbe Sache, oder das englische Wort
    // rutscht in eine Sprache mit eigenem Wort.
    if (w !== j["BENEOS.Cloud.Bmap.Offline"]) abweichend.push(n)
  }
  struktur("kein Schluessel fehlt oder ist leer", fehlt.join(","), "")
  struktur("kein Gedankenstrich", strich.join(","), "")
  gleich("en: Offline", wert["en.json"], "Offline")
  gleich("jede Sprache: dasselbe Wort wie der Reiter Offline", abweichend.join(","), "")
}

ende()
