/**
 * spell-plate.test.mjs - baut spell-plate.mjs die Spell-Platte so, wie der
 * Card Creator sie zeichnet? Seit MO-177 (modu-T-177).
 *
 * ANLASS. Das Update-Fenster zeigt neue Spells als nachgebaute Platte mit
 * Aufbau (Plan MO-177 v4, Abschnitt 3 und 6). Die Platte entsteht als SVG in
 * scripts/cloud-v2/home/spell-plate.mjs, nach foundry-icon-generator.js des
 * Card Creators (Commit fe59bb6f).
 *
 * LADEN. Das Modul wird dynamisch in try/catch geladen. Fehlt es, meldet jede
 * Probe einzeln ROT mit ihrem Namen und "Modul fehlt". Vor dem Bau sind die
 * Proben damit nur als Satz rot, nicht an ihrer Aussage; ihre Schaerfe belegen
 * die Sabotagen S4 bis S7 des Satzes update-fenster in tools/stream-sabotagen.mjs.
 *
 * Aufruf: node scripts/cloud-v2/home/spell-plate.test.mjs
 */
import { existsSync } from "node:fs"
import { join, dirname } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { pruefstand } from "../../../tools/lib/foundry-attrappe.mjs"

const HIER = dirname(fileURLToPath(import.meta.url))
const REPO = join(HIER, "..", "..", "..")
const { gleich, abschnitt, ende } = pruefstand("MO-177: Spell-Platte nach dem Card Creator")

let platte = null
let fehler = ""
try {
  platte = await import(pathToFileURL(join(HIER, "spell-plate.mjs")).href)
} catch (err) {
  fehler = `Modul fehlt (${err?.code ?? err?.message ?? err})`
}

/** Fuehrt eine Probe aus; ohne Modul oder bei einem Wurf wird sie rot mit Grund. */
function probe(name, fn, soll) {
  if (!platte) { gleich(name, fehler, soll); return }
  let ist
  try { ist = fn() } catch (err) { ist = `Wurf: ${err?.message ?? err}` }
  gleich(name, ist, soll)
}

const SCHULEN = {
  abjuration: "#5BA8D9",
  conjuration: "#5BAE7A",
  divination: "#E9B658",
  enchantment: "#E58CA8",
  evocation: "#E07A4F",
  illusion: "#A88BD9",
  necromancy: "#9B7BD4",
  transmutation: "#5DC4B8"
}

const segmente = (school, level) => JSON.stringify(platte.spellPlateSpec({ school, level }).segments)

abschnitt("P1 Segmente je Stufe")
probe("P1 Stufe 3: drei voll, sechs gedimmt", () => segmente("Evocation", "3"),
  JSON.stringify([1, 1, 1, 0.18, 0.18, 0.18, 0.18, 0.18, 0.18]))
probe("P1 Stufe 0: alle 0,22", () => segmente("Evocation", "0"), JSON.stringify(Array(9).fill(0.22)))
probe("P1 Stufe 9: alle voll", () => segmente("Evocation", "9"), JSON.stringify(Array(9).fill(1)))
probe("P1 neun Segmente im SVG", () => {
  const svg = platte.spellPlateSvg(platte.spellPlateSpec({ school: "Illusion", level: "4" }), "t1-")
  return (svg.match(/class="bwn-sp-seg"/g) || []).length
}, 9)

abschnitt("P2 Farbe je Schule und Rueckfall")
for (const [schule, farbe] of Object.entries(SCHULEN)) {
  const gross = schule[0].toUpperCase() + schule.slice(1)
  probe(`P2 ${gross}`, () => platte.spellPlateSpec({ school: gross, level: "1" }).color, farbe)
}
probe("P2 leere Schule faellt auf Evocation", () => platte.spellPlateSpec({ school: "", level: "0" }).color, SCHULEN.evocation)
probe("P2 Musclemancy faellt auf Evocation", () => platte.spellPlateSpec({ school: "Musclemancy", level: "1" }).color, SCHULEN.evocation)
probe("P2 Musclemancy nimmt das Evocation-Symbol", () => platte.spellPlateSpec({ school: "Musclemancy", level: "1" }).school, "evocation")
probe("P2 ohne Katalogdaten: null", () => platte.spellPlateSpec(null), null)

abschnitt("P3 Plattenfarben aus iconBg")
probe("P3 Verlauf #221810, #150f0a, #0c0806", () => JSON.stringify(platte.spellPlateSpec({ school: "Abjuration", level: "2" }).plateStops),
  JSON.stringify(["#221810", "#150f0a", "#0c0806"]))
probe("P3 das SVG traegt die drei Farben", () => {
  const svg = platte.spellPlateSvg(platte.spellPlateSpec({ school: "Abjuration", level: "2" }), "t3-")
  return ["#221810", "#150f0a", "#0c0806"].every((f) => svg.includes(`stop-color="${f}"`))
}, true)

abschnitt("P4 eindeutige IDs je Platte")
probe("P4 zwei Platten: keine ID doppelt, jedes url(#) zeigt in die eigene Platte", () => {
  const a = platte.spellPlateSvg(platte.spellPlateSpec({ school: "Evocation", level: "3" }), "bwn-sp-1-")
  const b = platte.spellPlateSvg(platte.spellPlateSpec({ school: "Necromancy", level: "5" }), "bwn-sp-2-")
  const ids = (s) => [...s.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])
  const refs = (s) => [...s.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1])
  const alle = [...ids(a), ...ids(b)]
  if (alle.length < 8) return `zu wenige IDs: ${alle.length}`
  if (new Set(alle).size !== alle.length) return "doppelte ID"
  const ia = new Set(ids(a)), ib = new Set(ids(b))
  if (!refs(a).length || !refs(a).every((r) => ia.has(r))) return "url in A zeigt nicht in A"
  if (!refs(b).length || !refs(b).every((r) => ib.has(r))) return "url in B zeigt nicht in B"
  return "ok"
}, "ok")

abschnitt("P5 Stufe geklammert")
probe("P5 Stufe 12 wird 9", () => platte.spellPlateSpec({ school: "Evocation", level: "12" }).level, 9)
probe("P5 Stufe -1 wird 0", () => platte.spellPlateSpec({ school: "Evocation", level: "-1" }).level, 0)
probe("P5 Stufe x wird 0", () => platte.spellPlateSpec({ school: "Evocation", level: "x" }).level, 0)

abschnitt("P6 Symbol je Schule")
for (const schule of Object.keys(SCHULEN)) {
  const gross = schule[0].toUpperCase() + schule.slice(1)
  probe(`P6 ${gross}: Pfad`, () => platte.spellPlateSpec({ school: gross, level: "1" }).glyph,
    `modules/beneos-module/icons/spell-schools/${schule}.webp`)
  // Der Pfad kommt aus der Platte selbst, nicht aus der Probe: so wird die
  // Probe rot, wenn die Platte auf eine Datei zeigt, die es nicht gibt.
  probe(`P6 ${gross}: Datei im Repo`, () => {
    const glyph = platte.spellPlateSpec({ school: gross, level: "1" }).glyph
    return existsSync(join(REPO, glyph.replace(/^modules\/beneos-module\//, "")))
  }, true)
}

abschnitt("P7 kein fremdes Markup")
probe("P7 boese Stufe und Schule erzeugen kein fremdes Markup", () => {
  const svg = platte.spellPlateSvg(platte.spellPlateSpec({ school: "<img onerror=alert(1)>", level: "<script>alert(1)</script>" }), "t7-")
  return ["<script", "<img", "onerror", "alert"].filter((s) => svg.includes(s)).join(",") || "sauber"
}, "sauber")
probe("P7 boeses Praefix wird nicht durchgereicht", () => {
  const svg = platte.spellPlateSvg(platte.spellPlateSpec({ school: "Evocation", level: "1" }), "\"><script>")
  return svg.includes("<script") ? "durchgereicht" : "sauber"
}, "sauber")

ende()
