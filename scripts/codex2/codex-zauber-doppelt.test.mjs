/**
 * DER CODEX ZEIGT JEDEN ZAUBER NUR EINMAL (MO-153, clou-T-927).
 *
 * dnd5e 5.x legt fuer jede Cast-Aktivitaet eine Kopie des Zaubers als Item an
 * (flags.dnd5e.cachedFor). Das Foundry-Blatt zeigt eine solche Kopie nur, wenn
 * die Aktivitaet sie ins Zauberbuch stellt (dnd5e 5.3.3, dnd5e.mjs:56279). Der
 * Codex listete jede Kopie als eigene Karte. Gemessen im Token-Bestand am
 * 14.12.2026: vier Formen doppelter Karten, D1 18 Faelle, D2 3, D3 12, D4 1.
 *
 * Regel (Betreiberentscheid Weg C), nur fuer Items mit cachedFor:
 * - eine Kopie bekommt eine Karte nur bei linkedActivity.spell.spellbook true,
 * - und nur, wenn noch keine sichtbare Karte gleichen Namens dasteht.
 * Items ohne cachedFor (echte Zauber, Feats, Waffen) bleiben unberuehrt.
 *
 * Nachfix Weg 3 (clou-T-927a, 15.12.2026): faellt eine Kopie wegen einer
 * sichtbaren Karte gleichen Namens weg, uebernimmt diese Karte die Chips der
 * Kopie, ohne doppelte Beschriftung, ihre eigenen zuerst. Gemessen fehlte sonst
 * der SG-Chip bei Slow (SRD stone golem) und Sleep (SRD dust mephit). Die Chips
 * gehen nur an den Sender der Kopie (cachedFor) oder an eine Kopie desselben
 * Senders, nie an einen fremden Zauber gleichen Namens. Eine Kopie mit
 * spellbook=false bekommt keine Karte; ihre Chips gehen an ihren Sender, denn
 * das dnd5e-Blatt zeigt ihren Rettungswurf an dessen Cast-Aktivitaet (Entscheid
 * orch 15.12., Beispiel SRD Sonic Boom mit verborgener Shatter-Kopie).
 *
 * DIESER SATZ FAEHRT DEN ECHTEN CODE: _collectAbilities und seine reinen Helfer
 * werden aus creature-codex.mjs geschnitten (tools/lib/extract-method.mjs), weil
 * das Modul Foundry-Module hereinzieht, die Node nicht laden kann. Die Kreaturen
 * sind erfunden; system.linkedActivity ist so gesetzt, wie dnd5e den Getter
 * liefert.
 *
 * Lauf:  node --test scripts/codex2/codex-zauber-doppelt.test.mjs
 */

import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { extractMethod } from "../../tools/lib/extract-method.mjs"

const QUELLE = readFileSync(new URL("./creature-codex.mjs", import.meta.url), "utf8")
const PFLICHT = ["_collectAbilities", "_mapActivationToFilter", "_categoriesToFilter",
  "_legacyTypeToFilter", "_beneosAbilityFor", "_matchBeneosAbility"]
// Helfer, die erst mit MO-153 entstehen. Fehlen sie (Stand vor dem Fix), laeuft
// der Satz trotzdem, damit er dort rot an den Doppeln wird und nicht am Schnitt.
const NEU = ["_istVerborgenerCache", "_chipsUebernehmen", "_senderDerKopie"]
const schnitte = [
  ...PFLICHT.map((n) => extractMethod(QUELLE, n, { minZeilen: 1, maxZeilen: 160 })),
  ...NEU.flatMap((n) => { try { return [extractMethod(QUELLE, n, { minZeilen: 1, maxZeilen: 40 })] } catch { return [] } }),
]
const ATTRAPPEN = `
  const _firstLine = (s) => String(s ?? "").split("\\n")[0];
  const _entschaerfeMarken = (s) => s;
  const _stripHtml = (s) => String(s ?? "");
  const _filterLabel = (k) => k;
  const tokenizeV13ToTacText = () => [];
  const buildHeaderPills = (item) => (item._pills ?? []).map((p) => ({ ...p }));
  const buildDamageLine = () => "";
`
const collect = new Function(`${ATTRAPPEN}\n${schnitte.join("\n")}\nreturn _collectAbilities;`)()

/**
 * Eine erfundene Kreatur. `items`: { id, name, type, act, casts:[{id, spellbook}], cache:[quelleId, aktId], pills:[label] }.
 * Ein cast ohne `spellbook` traegt den Schluessel nicht (Rohform wie aus einer alten Datei).
 */
function kreatur(items) {
  const roh = items.map((x) => {
    const activities = {}
    for (const c of x.casts ?? []) {
      activities[c.id] = { _id: c.id, type: "cast", activation: { type: x.act ?? "action" }, spell: "spellbook" in c ? { spellbook: c.spellbook } : {} }
    }
    return {
      id: x.id, name: x.name, type: x.type, img: "",
      system: { activation: { type: x.act ?? "action" }, description: { value: "" }, activities },
      flags: x.cache ? { dnd5e: { cachedFor: `.Item.${x.cache[0]}.Activity.${x.cache[1]}` } } : {},
      _cache: x.cache,
      _pills: (x.pills ?? []).map((label) => ({ label, kind: label.startsWith("DC ") ? "save" : "recharge" })),
    }
  })
  for (const it of roh) {
    const akt = it._cache ? roh.find((q) => q.id === it._cache[0])?.system.activities[it._cache[1]] ?? null : null
    it.system.linkedActivity = akt
    delete it._cache
  }
  return { flags: {}, items: roh }
}
const karten = (a) => collect(a, {}, null)
const anzahl = (a, name) => karten(a).filter((k) => k.name === name).length
const chips = (a, id) => karten(a).find((k) => k.id === id)?.pills.map((p) => p.label)

/**
 * Die Laufzeitform einer Aktivitaet, wie Foundry sie baut: ActivityField.initialize
 * macht ein DataModel (dnd5e 5.3.3, dnd5e.mjs:12694), dessen Konstruktor cleanData
 * faehrt (Foundry v13 common/abstract/data.mjs:266), und ein fehlendes Feld bekommt
 * seinen Anfangswert (common/data/fields.mjs:201). spell.spellbook hat initial true
 * (dnd5e.mjs:15595).
 */
function laufzeitform(a) {
  for (const it of a.items) {
    for (const akt of Object.values(it.system.activities ?? {})) {
      if (akt.type !== "cast") continue
      akt.spell ??= {}
      if (!("spellbook" in akt.spell)) akt.spell.spellbook = true
    }
  }
  return a
}

test("D1: Kopie mit spellbook=false neben sichtbarem Zwilling ergibt eine Karte", () => {
  const a = kreatur([
    { id: "f1", name: "Spellcasting", type: "feat", casts: [{ id: "a1", spellbook: true }] },
    { id: "f2", name: "Holy Light", type: "feat", casts: [{ id: "a2", spellbook: false }] },
    { id: "s1", name: "Guiding Bolt", type: "spell", cache: ["f1", "a1"] },
    { id: "s2", name: "Guiding Bolt", type: "spell", cache: ["f2", "a2"] },
  ])
  assert.equal(anzahl(a, "Guiding Bolt"), 1)
})

test("D1: ausgeblendet wird die Kopie mit spellbook=false, nicht ihr sichtbarer Zwilling", () => {
  // Die verborgene Kopie steht zuerst, damit die Namensregel allein sie nicht traefe.
  const a = kreatur([
    { id: "f2", name: "Holy Light", type: "feat", casts: [{ id: "a2", spellbook: false }] },
    { id: "s2", name: "Guiding Bolt", type: "spell", cache: ["f2", "a2"] },
    { id: "f1", name: "Spellcasting", type: "feat", casts: [{ id: "a1", spellbook: true }] },
    { id: "s1", name: "Guiding Bolt", type: "spell", cache: ["f1", "a1"] },
  ])
  assert.deepEqual(karten(a).filter((k) => k.name === "Guiding Bolt").map((k) => k.id), ["s1"])
})

test("D2: zwei Kopien gleichen Namens, beide im Zauberbuch, ergeben eine Karte", () => {
  const a = kreatur([
    { id: "f1", name: "Spellcasting", type: "feat", casts: [{ id: "a1", spellbook: true }, { id: "a2", spellbook: true }] },
    { id: "s1", name: "Fear", type: "spell", cache: ["f1", "a1"] },
    { id: "s2", name: "Fear", type: "spell", cache: ["f1", "a2"] },
  ])
  assert.equal(anzahl(a, "Fear"), 1)
})

test("D3: Faehigkeit und ihre Zauberkopie gleichen Namens ergeben eine Karte, die der Faehigkeit", () => {
  const a = kreatur([
    { id: "s1", name: "Misty Step", type: "spell", act: "bonus", cache: ["f1", "a1"] },
    { id: "f1", name: "Misty Step", type: "feat", act: "bonus", casts: [{ id: "a1", spellbook: true }] },
  ])
  assert.deepEqual(karten(a).filter((k) => k.name === "Misty Step").map((k) => k.id), ["f1"])
})

test("D4: echter Zauber und Kopie gleichen Namens ergeben eine Karte, die des echten Zaubers", () => {
  const a = kreatur([
    { id: "f1", name: "Protective Magic", type: "feat", act: "reaction", casts: [{ id: "a1", spellbook: true }] },
    { id: "s1", name: "Shield", type: "spell", act: "reaction", cache: ["f1", "a1"] },
    { id: "s2", name: "Shield", type: "spell", act: "reaction" },
  ])
  assert.deepEqual(karten(a).filter((k) => k.name === "Shield").map((k) => k.id), ["s2"])
})

test("D1: eine Kopie ohne Aktivitaet (linkedActivity null) bekommt keine Karte", () => {
  const a = kreatur([{ id: "s1", name: "Bane", type: "spell", cache: ["fx", "ax"] }])
  assert.deepEqual(karten(a), [])
})

test("D3: Namen, die sich nur in Gross- und Kleinschreibung unterscheiden, gelten als gleich", () => {
  const a = kreatur([
    { id: "f1", name: "Misty step", type: "feat", act: "bonus", casts: [{ id: "a1", spellbook: true }] },
    { id: "s1", name: "Misty Step", type: "spell", act: "bonus", cache: ["f1", "a1"] },
  ])
  assert.deepEqual(karten(a).map((k) => k.id), ["f1"])
})

test("Namen in anderer Schrift oder ohne Namen werden nicht zusammengelegt", () => {
  const a = kreatur([
    { id: "f1", name: "Колдовство", type: "feat", casts: [{ id: "a1", spellbook: true }, { id: "a2", spellbook: true }, { id: "a3", spellbook: true }, { id: "a4", spellbook: true }] },
    { id: "s1", name: "Щит", type: "spell", cache: ["f1", "a1"] },
    { id: "s2", name: "火球", type: "spell", cache: ["f1", "a2"] },
    { id: "s3", name: "", type: "spell", cache: ["f1", "a3"] },
    { id: "s4", name: "", type: "spell", cache: ["f1", "a4"] },
  ])
  assert.deepEqual(karten(a).map((k) => k.id), ["f1", "s1", "s2", "s3", "s4"])
})

test("D2 in anderer Schrift: zwei Kopien gleichen Namens ergeben eine Karte", () => {
  const a = kreatur([
    { id: "f1", name: "Колдовство", type: "feat", casts: [{ id: "a1", spellbook: true }, { id: "a2", spellbook: true }] },
    { id: "s1", name: "Страх", type: "spell", cache: ["f1", "a1"] },
    { id: "s2", name: "Страх", type: "spell", cache: ["f1", "a2"] },
  ])
  assert.deepEqual(karten(a).map((k) => k.id), ["f1", "s1"])
})

test("G1: echte Zauber ohne Cast-Aktivitaet bleiben je genau einmal", () => {
  const a = kreatur([
    { id: "s1", name: "Bless", type: "spell" },
    { id: "s2", name: "Cure Wounds", type: "spell" },
    { id: "s3", name: "Sacred Flame", type: "spell" },
  ])
  assert.deepEqual(karten(a).map((k) => k.name), ["Bless", "Cure Wounds", "Sacred Flame"])
})

test("G2: Kopie unter einer Sammel-Faehigkeit ohne Zwilling bleibt sichtbar", () => {
  const a = kreatur([
    { id: "f1", name: "Spellcasting", type: "feat", casts: [{ id: "a1", spellbook: true }] },
    { id: "s1", name: "Lightning Bolt", type: "spell", cache: ["f1", "a1"] },
  ])
  assert.deepEqual(karten(a).map((k) => k.name), ["Spellcasting", "Lightning Bolt"])
})

test("Weg 3, Slow: die Faehigkeit behaelt ihren Recharge-Chip und bekommt den SG-Chip ihrer Kopie", () => {
  const a = kreatur([
    { id: "f1", name: "Slow", type: "feat", act: "bonus", casts: [{ id: "a1", spellbook: true }], pills: ["Recharge 5-6"] },
    { id: "s1", name: "Slow", type: "spell", act: "bonus", cache: ["f1", "a1"], pills: ["DC 17 Wisdom Save"] },
  ])
  assert.deepEqual(karten(a).map((k) => k.id), ["f1"])
  assert.deepEqual(chips(a, "f1"), ["Recharge 5-6", "DC 17 Wisdom Save"])
})

test("Weg 3, Sleep: Daily und SG stehen auf der einen Karte", () => {
  const a = kreatur([
    { id: "s1", name: "Sleep", type: "spell", cache: ["f1", "a1"], pills: ["DC 10 Wisdom Save"] },
    { id: "f1", name: "Sleep", type: "feat", casts: [{ id: "a1", spellbook: true }], pills: ["Daily"] },
  ])
  assert.deepEqual(chips(a, "f1"), ["Daily", "DC 10 Wisdom Save"])
})

test("Weg 3: eine Kopie ohne Chips laesst die Karte unveraendert", () => {
  const a = kreatur([
    { id: "f1", name: "Misty Step", type: "feat", act: "bonus", casts: [{ id: "a1", spellbook: true }], pills: ["Daily"] },
    { id: "s1", name: "Misty Step", type: "spell", act: "bonus", cache: ["f1", "a1"] },
  ])
  assert.deepEqual(chips(a, "f1"), ["Daily"])
})

test("Weg 3: eine Beschriftung, die die Karte schon traegt, kommt nicht doppelt", () => {
  const a = kreatur([
    { id: "f1", name: "Slow", type: "feat", casts: [{ id: "a1", spellbook: true }], pills: ["DC 17 Wisdom Save", "Recharge 5-6"] },
    { id: "s1", name: "Slow", type: "spell", cache: ["f1", "a1"], pills: ["DC 17 Wisdom Save", "60 ft"] },
  ])
  assert.deepEqual(chips(a, "f1"), ["DC 17 Wisdom Save", "Recharge 5-6", "60 ft"])
})

test("Weg 3: zwei Kopien gleichen Namens, die bleibende traegt die Chips beider", () => {
  const a = kreatur([
    { id: "f1", name: "Spellcasting", type: "feat", casts: [{ id: "a1", spellbook: true }, { id: "a2", spellbook: true }] },
    { id: "s1", name: "Fear", type: "spell", cache: ["f1", "a1"] },
    { id: "s2", name: "Fear", type: "spell", cache: ["f1", "a2"], pills: ["DC 13 Wisdom Save"] },
  ])
  assert.deepEqual(chips(a, "s1"), ["DC 13 Wisdom Save"])
})

test("Weg 3: steht ein echter Zauber gleichen Namens vor dem Sender, gehen die Chips trotzdem an den Sender", () => {
  // Kalt-Review main 15.12.: die erste Karte des Namens ist nicht zwingend der Sender.
  const a = kreatur([
    { id: "s0", name: "Slow", type: "spell", pills: ["DC 15 Wisdom Save"] },
    { id: "f1", name: "Slow", type: "feat", casts: [{ id: "a1", spellbook: true }], pills: ["Recharge 5-6"] },
    { id: "s1", name: "Slow", type: "spell", cache: ["f1", "a1"], pills: ["DC 17 Wisdom Save"] },
  ])
  assert.deepEqual(karten(a).map((k) => k.id), ["s0", "f1"])
  assert.deepEqual(chips(a, "s0"), ["DC 15 Wisdom Save"])
  assert.deepEqual(chips(a, "f1"), ["Recharge 5-6", "DC 17 Wisdom Save"])
})

test("Weg 3: Sonic Boom bekommt den SG der verborgenen Shatter-Kopie", () => {
  // Kalt-Review 15.12., Befund 1 (Entscheid orch): das dnd5e-Blatt zeigt den Rettungswurf
  // einer verborgenen Kopie an der Cast-Aktivitaet ihres Senders. Die Kopie selbst bekommt
  // weiter keine Karte (Weg C); ihre Chips gehen an den Sender, ohne Doppel.
  const a = kreatur([
    { id: "f1", name: "Sonic Boom", type: "feat", act: "legendary", casts: [{ id: "a1", spellbook: false }], pills: ["Daily"] },
    { id: "s1", name: "Shatter", type: "spell", cache: ["f1", "a1"], pills: ["DC 18 Constitution Save", "Daily"] },
  ])
  assert.deepEqual(karten(a).map((k) => k.id), ["f1"])
  assert.deepEqual(chips(a, "f1"), ["Daily", "DC 18 Constitution Save"])
})

test("Weg 3: eine verborgene Kopie ohne Aktivitaet gibt nichts ab", () => {
  const a = kreatur([
    { id: "f1", name: "Sonic Boom", type: "feat", act: "legendary", casts: [{ id: "a1", spellbook: false }] },
    { id: "s1", name: "Shatter", type: "spell", cache: ["f1", "ax"], pills: ["DC 18 Constitution Save"] },
  ])
  assert.deepEqual(chips(a, "f1"), [])
})

test("Weg 3: eine Kopie mit spellbook=false gibt keine Chips an einen fremden Zwilling ab", () => {
  const a = kreatur([
    { id: "f1", name: "Spellcasting", type: "feat", casts: [{ id: "a1", spellbook: true }] },
    { id: "f2", name: "Holy Light", type: "feat", casts: [{ id: "a2", spellbook: false }] },
    { id: "s1", name: "Guiding Bolt", type: "spell", cache: ["f1", "a1"], pills: ["120 ft"] },
    { id: "s2", name: "Guiding Bolt", type: "spell", cache: ["f2", "a2"], pills: ["DC 15 Wisdom Save"] },
  ])
  assert.deepEqual(chips(a, "s1"), ["120 ft"])
})

test("Weg 3: Chips gehen nur an den Sender der Kopie oder an eine Kopie desselben Senders", () => {
  // Kalt-Review 15.12.: ein echter Zauber (DC aus dem Zauberwirken) und ein Gegenstand, der
  // denselben Zauber mit eigenem SG wirkt (dnd5e-SRD: Necklace of Fireballs, DC 15). Die
  // Karte des echten Zaubers darf den fremden SG nicht ohne Zuordnung tragen. Ebenso zwei
  // Kopien gleichen Namens von verschiedenen Sendern.
  const a = kreatur([
    { id: "s9", name: "Fireball", type: "spell", pills: ["DC 19 Dexterity Save"] },
    { id: "e1", name: "Necklace of Fireballs", type: "equipment", casts: [{ id: "a1", spellbook: true }] },
    { id: "s1", name: "Fireball", type: "spell", cache: ["e1", "a1"], pills: ["DC 15 Dexterity Save"] },
    { id: "f1", name: "Spellcasting", type: "feat", casts: [{ id: "a2", spellbook: true }] },
    { id: "f2", name: "Innate Spellcasting", type: "feat", casts: [{ id: "a3", spellbook: true }] },
    { id: "s2", name: "Fear", type: "spell", cache: ["f1", "a2"], pills: ["DC 14 Wisdom Save"] },
    { id: "s3", name: "Fear", type: "spell", cache: ["f2", "a3"], pills: ["DC 12 Wisdom Save"] },
  ])
  assert.deepEqual(karten(a).map((k) => k.id), ["s9", "e1", "f1", "f2", "s2"])
  assert.deepEqual(chips(a, "s9"), ["DC 19 Dexterity Save"])
  assert.deepEqual(chips(a, "s2"), ["DC 14 Wisdom Save"])
})

test("Schluessel spellbook fehlt: in der Laufzeitform true, die Kopie bekommt ihre Karte", () => {
  const a = laufzeitform(kreatur([
    { id: "f1", name: "Spellcasting", type: "feat", casts: [{ id: "a1" }] },
    { id: "s1", name: "Fireball", type: "spell", cache: ["f1", "a1"] },
  ]))
  assert.equal(a.items[1].system.linkedActivity.spell.spellbook, true)
  assert.deepEqual(karten(a).map((k) => k.name), ["Spellcasting", "Fireball"])
})
