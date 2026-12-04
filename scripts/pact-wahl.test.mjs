/**
 * pact-wahl.test.mjs
 *
 * Pruefsatz zu stre-T-779: die Antwort "No" im Pact-Magic-Dialog soll wirken.
 *
 *   node scripts/pact-wahl.test.mjs
 *
 * Rueckgabewert 0 heisst alle Faelle gruen, 1 heisst mindestens einer rot.
 * dnd5e ist eine Attrappe: `preCreateAttrappe` baut die Zuordnung aus
 * `SpellData._preCreate` nach (dnd5e 5.3.3 dnd5e.mjs:22620 bis 22659,
 * gleichlautend in 6.0.6 dnd5e.mjs:34653 bis 34692). Die Quelltextproben am
 * Ende schneiden die beiden Aufrufer aus beneos_cloud.js und beneos_module.js.
 */
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { pruefstand } from "../tools/lib/foundry-attrappe.mjs"

const HIER = dirname(fileURLToPath(import.meta.url))

let modul = null
try { modul = await import("./pact-wahl.mjs") } catch (_e) { modul = null }
const pactLage = modul?.pactLage ?? (() => ({ pact: null, regulaer: [] }))
const braucheFrage = modul?.braucheFrage ?? (() => null)
const pactFelder = modul?.pactFelder ?? (() => ({}))
const pactSchritt = modul?.pactSchritt ?? (() => null)
const mitWarlockRueckfall = modul?.mitWarlockRueckfall ?? ((lage) => lage)
const felderAnlegen = modul?.felderAnlegen ?? ((system) => system)

const t = pruefstand("stre-T-779: Pact-Magic-Wahl")

// Klassen in der Form von actor.spellcastingClasses (dnd5e 5.x und 6.x).
const WARLOCK = { spellcasting: { type: "pact", progression: "pact" } }
const WIZARD = { spellcasting: { type: "spell", progression: "full" } }
const CLERIC = { spellcasting: { type: "spell", progression: "full" } }
// dnd5e 4.x meldet regulaere Klassen als "leveled".
const WARLOCK_4 = { spellcasting: { type: "pact", progression: "pact" } }
const WIZARD_4 = { spellcasting: { type: "leveled", progression: "full" } }
const OHNE = { spellcasting: { type: "spell", progression: "none" } }

/**
 * Attrappe der dnd5e-Zuordnung beim Anlegen eines eingebetteten Zaubers.
 * `system` ist die Quelle des Zaubers und wird wie bei updateSource veraendert.
 * `listen` sind die Klassen, deren Zauberliste den Zauber fuehrt.
 */
function preCreateAttrappe(system, klassen, listen = []) {
  if (["atwill", "innate"].includes(system.method) || system.sourceItem) return system
  const ids = Object.keys(klassen)
  if (!ids.length) return system
  const setClass = (cls) => {
    system.sourceItem = `class:${cls}`
    system.method = klassen[cls].spellcasting.type
  }
  if (system.method !== "spell" && ["atwill", "innate", "ritual", "pact", "spell"].includes(system.method)) {
    const alt = ids.filter((i) => klassen[i].spellcasting.type === system.method)
    if (alt.length === 1) setClass(alt[0])
    return system
  }
  if (ids.length === 1) { setClass(ids[0]); return system }
  const schnitt = ids.filter((i) => listen.includes(i))
  if (schnitt.length === 1) setClass(schnitt[0])
  return system
}

/** Legt die Felder mit dem echten felderAnlegen auf eine Kopie der Zauberquelle. */
function anwenden(system, felder) {
  return felderAnlegen(structuredClone(system), felder)
}

const weltzauber = () => ({ level: 1, method: "spell", preparation: { mode: "prepared" } })

t.abschnitt("1 Lage am Actor")
{
  const rein = pactLage({ warlock: WARLOCK })
  t.gleich("reiner Warlock: Pact-Klasse warlock", rein.pact, "warlock")
  t.gleich("reiner Warlock: keine regulaere Klasse", rein.regulaer.length, 0)
  t.gleich("reiner Warlock: keine Frage", braucheFrage(rein), false)

  const multi = pactLage({ warlock: WARLOCK, wizard: WIZARD })
  t.gleich("Warlock mit Wizard: Pact-Klasse warlock", multi.pact, "warlock")
  t.gleich("Warlock mit Wizard: regulaer wizard", multi.regulaer.join(","), "wizard")
  t.gleich("Warlock mit Wizard: Frage", braucheFrage(multi), true)

  const alt = pactLage({ warlock: WARLOCK_4, wizard: WIZARD_4 })
  t.gleich("dnd5e 4.x: Pact ueber progression erkannt", alt.pact, "warlock")
  t.gleich("dnd5e 4.x: leveled zaehlt als regulaer", alt.regulaer.join(","), "wizard")
  const nurProgression = pactLage({ warlock: { spellcasting: { type: "leveled", progression: "pact" } } })
  t.gleich("Pact allein an der progression erkannt", nurProgression.pact, "warlock")

  const ohne = pactLage({ warlock: WARLOCK, fighter: OHNE })
  t.gleich("Klasse mit progression none zaehlt nicht", ohne.regulaer.length, 0)
  t.gleich("ohne Pact-Klasse keine Frage", braucheFrage(pactLage({ wizard: WIZARD })), false)
  t.gleich("leere Klassen ergeben keine Pact-Klasse", pactLage({}).pact, null)
}

t.abschnitt("2 Reihenfolge der regulaeren Klassen ist stabil")
{
  const a = pactLage({ wizard: WIZARD, warlock: WARLOCK, cleric: CLERIC })
  const b = pactLage({ cleric: CLERIC, warlock: WARLOCK, wizard: WIZARD })
  t.gleich("regulaere Klassen nach Kennung sortiert", a.regulaer.join(","), "cleric,wizard")
  t.gleich("gleiche Reihenfolge bei anderer Objektreihenfolge", b.regulaer.join(","), a.regulaer.join(","))
  t.gleich("No waehlt die erste Klasse nach Kennung", pactFelder("normal", a).sourceItem, "class:cleric")
}

t.abschnitt("3 Felder je Antwort")
{
  const multi = pactLage({ warlock: WARLOCK, wizard: WIZARD })
  const nein = pactFelder("normal", multi)
  t.gleich("No: method spell", nein.method, "spell")
  t.gleich("No: sourceItem der regulaeren Klasse", nein.sourceItem, "class:wizard")
  const ja = pactFelder("pact", multi)
  t.gleich("Yes: method pact", ja.method, "pact")
  t.gleich("Yes: sourceItem des Warlocks", ja.sourceItem, "class:warlock")
  t.gleich("Yes: preparation.mode pact fuer dnd5e 4.x", ja.preparation?.mode, "pact")
}

t.abschnitt("4 dnd5e-Attrappe, Cloud-Weg")
{
  const rein = { warlock: WARLOCK }
  t.gleich("Ursache: reiner Warlock ohne Felder wird pact (heutiges No)",
    preCreateAttrappe(weltzauber(), rein).method, "pact")
  const reinFelder = preCreateAttrappe(anwenden(weltzauber(), pactFelder("pact", pactLage(rein))), rein)
  t.gleich("reiner Warlock: pact mit Quelle warlock", `${reinFelder.method}|${reinFelder.sourceItem}`, "pact|class:warlock")

  const multi = { warlock: WARLOCK, wizard: WIZARD }
  const lage = pactLage(multi)
  // Fuehrt die Zauberliste nur den Warlock, setzt dnd5e ohne Felder pact.
  t.gleich("Ursache: Multiclass mit Warlock-Liste ohne Felder wird pact",
    preCreateAttrappe(weltzauber(), multi, ["warlock"]).method, "pact")
  const nein = preCreateAttrappe(anwenden(weltzauber(), pactFelder("normal", lage)), multi, ["warlock"])
  t.gleich("Cloud No: bleibt spell mit Quelle wizard", `${nein.method}|${nein.sourceItem}`, "spell|class:wizard")
  const ja = preCreateAttrappe(anwenden(weltzauber(), pactFelder("pact", lage)), multi, ["warlock"])
  t.gleich("Cloud Yes: pact mit Quelle warlock", `${ja.method}|${ja.sourceItem}`, "pact|class:warlock")
}

t.abschnitt("5 dnd5e-Attrappe, Hook-Weg")
{
  // Im Hook-Weg lief _preCreate schon einmal, bevor preCreateItem abbricht.
  // item.toObject() traegt dann pact und sourceItem bereits in sich.
  const multi = { warlock: WARLOCK, wizard: WIZARD }
  const lage = pactLage(multi)
  const ersterLauf = preCreateAttrappe(weltzauber(), multi, ["warlock"])
  t.gleich("Hook: erster Lauf hat schon pact gesetzt", `${ersterLauf.method}|${ersterLauf.sourceItem}`, "pact|class:warlock")
  const neu = preCreateAttrappe(anwenden({ ...ersterLauf }, pactFelder("normal", lage)), multi, ["warlock"])
  t.gleich("Hook No: nach Neuanlage spell mit Quelle wizard", `${neu.method}|${neu.sourceItem}`, "spell|class:wizard")
  const ja = preCreateAttrappe(anwenden({ ...ersterLauf }, pactFelder("pact", lage)), multi, ["warlock"])
  t.gleich("Hook Yes: nach Neuanlage pact mit Quelle warlock", `${ja.method}|${ja.sourceItem}`, "pact|class:warlock")
}

t.abschnitt("5b Schritt je Actor und Zauber (Kalt-Review Befund 1)")
{
  const rein = pactLage({ warlock: WARLOCK })
  const multi = pactLage({ warlock: WARLOCK, wizard: WIZARD })
  t.gleich("Nicht-Warlock: keine Behandlung", pactSchritt(pactLage({ wizard: WIZARD }), weltzauber()), "keine")
  t.gleich("reiner Warlock: Pact ohne Frage", pactSchritt(rein, weltzauber()), "pact")
  t.gleich("Warlock mit Wizard: Schritt frage", pactSchritt(multi, weltzauber()), "frage")
  t.gleich("innate bleibt unberuehrt", pactSchritt(rein, { level: 1, method: "innate" }), "keine")
  t.gleich("atwill bleibt unberuehrt", pactSchritt(multi, { level: 1, method: "atwill" }), "keine")
  t.gleich("Zauber mit Quelle aus einem Feat bleibt unberuehrt",
    pactSchritt(rein, { level: 1, method: "spell", sourceItem: "feat:fey-touched" }), "keine")
  t.gleich("ohne Systemdaten: Pact ohne Frage", pactSchritt(rein, undefined), "pact")
}

t.abschnitt("5c Rueckfall fuer aeltere Charaktere")
{
  const leer = pactLage({})
  const r = mitWarlockRueckfall(leer, true)
  t.gleich("leerer Getter mit Warlock-Klasse: reiner Warlock", `${r.pact}|${r.regulaer.length}`, "warlock|0")
  t.gleich("leerer Getter ohne Warlock-Klasse: keine Pact-Klasse", mitWarlockRueckfall(leer, false).pact, null)
  const multi = pactLage({ warlock: WARLOCK, wizard: WIZARD })
  t.gleich("vorhandene Lage bleibt unveraendert", mitWarlockRueckfall(multi, true), multi)
  const prep = felderAnlegen({ preparation: { prepared: true } }, pactFelder("pact", multi))
  t.gleich("felderAnlegen behaelt die uebrigen preparation-Felder", `${prep.preparation.prepared}|${prep.preparation.mode}`, "true|pact")
}

t.abschnitt("6 Aufrufer im Modulcode")
{
  const cloud = readFileSync(join(HIER, "beneos_cloud.js"), "utf8")
  const start = cloud.indexOf("\n  async drainPendingItemDrops(")
  const drain = start < 0 ? "" : cloud.slice(start, cloud.indexOf("\n  async ", start + 10))
  t.struktur("drainPendingItemDrops gefunden", drain.length > 0, true)
  t.struktur("Cloud-Weg entscheidet mit pactSchritt an den eingehenden Daten",
    /const schritt = lage \? pactSchritt\(lage, itemData\.system\) : "keine"\s*if \(schritt !== "keine"\)/.test(drain), true)
  t.struktur("Cloud-Weg fragt nur beim Schritt frage", /if \(schritt === "frage"\) \{[^}]{0,700}askPactMagicChoice\(/.test(drain), true)
  t.struktur("Cloud-Weg legt die Felder der Wahl an", /applyPactMagicToSpellData\(itemData, pactFelder\(wahl, lage\)\)/.test(drain), true)

  const modulText = readFileSync(join(HIER, "beneos_module.js"), "utf8")
  const hStart = modulText.indexOf('Hooks.on("preCreateItem"')
  const hook = hStart < 0 ? "" : modulText.slice(hStart, modulText.indexOf("Hooks.on(", hStart + 10))
  t.struktur("preCreateItem-Hook gefunden", hook.length > 0, true)
  t.struktur("Hook: entscheidet an data.system, nicht an der schon geaenderten Quelle",
    /const schritt = pactSchritt\(lage, data\?\.system\);\s*if \(schritt === "keine"\) return true;/.test(hook), true)
  const ohneFrage = hook.indexOf('if (schritt === "pact")')
  t.struktur("Hook: reiner Warlock vor dem Dialog abgezweigt",
    ohneFrage >= 0 && ohneFrage < hook.indexOf("askPactMagicChoice("), true)
  t.struktur("Hook: reiner Warlock bekommt die Pact-Felder ohne Abbruch",
    /if \(schritt === "pact"\) \{\s*item\.updateSource\(\{ system: pactFelder\("pact", lage\) \}\)\s*return true/.test(hook), true)
  t.struktur("Hook: Neuanlage legt die Felder der Wahl an",
    /applyPactMagicToSpellData\(itemData, pactFelder\(wahl, lage\)\)/.test(hook), true)
}

t.ende()
