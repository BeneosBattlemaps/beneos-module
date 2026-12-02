/**
 * pact-wahl.mjs (stre-T-779)
 *
 * Decides how a leveled Beneos spell lands on a Warlock. dnd5e 5.3 and later
 * (SpellData._preCreate) assigns `method` and `sourceItem` by itself whenever
 * it can name exactly one spellcasting class. For a pure Warlock that is
 * always pact, so the Pact-Magic question had no effect there, and an answer
 * of "No" was turned back into pact. Writing the answer together with an
 * explicit `sourceItem` makes dnd5e skip its own assignment.
 *
 * Pure functions without Foundry globals, tested by pact-wahl.test.mjs.
 */

// A class casts via Pact Magic if dnd5e reports the pact type (5.x, 6.x) or
// the pact progression (also 4.x, where regular casters report "leveled").
const istPact = (sc) => sc?.type === "pact" || sc?.progression === "pact"

/**
 * Splits the spellcasting classes of an actor into the Pact class and the
 * classes with regular spell slots. Both are ordered by class identifier, so
 * the result does not depend on the order of the classes on the actor.
 *
 * @param {Record<string, {spellcasting?: {type?: string, progression?: string}}>} spellcastingClasses
 * @returns {{pact: string|null, regulaer: string[]}}
 */
export function pactLage(spellcastingClasses) {
  const pact = []
  const regulaer = []
  for (const [id, cls] of Object.entries(spellcastingClasses ?? {})) {
    const sc = cls?.spellcasting
    if (!sc || sc.progression === "none") continue
    if (istPact(sc)) pact.push(id)
    else regulaer.push(id)
  }
  pact.sort()
  regulaer.sort()
  return { pact: pact[0] ?? null, regulaer }
}

/**
 * Fallback for older characters whose `spellcastingClasses` is still empty
 * while a Warlock class item exists: they count as a pure Warlock.
 */
export function mitWarlockRueckfall(lage, istWarlock) {
  if (!lage?.pact && istWarlock) return { pact: "warlock", regulaer: lage?.regulaer ?? [] }
  return lage
}

/** True only when there is a real choice: a Pact class and a class with regular slots. */
export function braucheFrage(lage) {
  return !!lage?.pact && (lage.regulaer?.length ?? 0) > 0
}

/**
 * What to do with a leveled spell on its way to an actor: "keine" leaves it
 * alone, "pact" binds it to the Pact class without a question, "frage" asks.
 * Spells cast at will or innately, and spells already bound to a source item
 * (for example by a feat advancement), are left alone, as dnd5e does in
 * SpellData._preCreate.
 *
 * @param {{pact: string|null, regulaer: string[]}} lage
 * @param {{method?: string, sourceItem?: string}} system  the spell's incoming system data
 * @returns {"keine"|"pact"|"frage"}
 */
export function pactSchritt(lage, system) {
  if (!lage?.pact) return "keine"
  if (["atwill", "innate"].includes(system?.method) || system?.sourceItem) return "keine"
  return braucheFrage(lage) ? "frage" : "pact"
}

/** Writes `felder` from pactFelder into a spell's system data and returns it. */
export function felderAnlegen(system, felder) {
  const { preparation, ...rest } = felder
  Object.assign(system, rest)
  if (preparation) system.preparation = Object.assign(system.preparation ?? {}, preparation)
  return system
}

/**
 * The `system` fields for the chosen casting. "pact" binds the spell to the
 * Pact class, anything else to the first regular class. `preparation.mode`
 * is written for "pact" only, as dnd5e 4.x and 5.0 read it instead of `method`.
 *
 * @param {"pact"|"normal"} wahl
 * @param {{pact: string|null, regulaer: string[]}} lage
 */
export function pactFelder(wahl, lage) {
  if (wahl === "pact") {
    return { method: "pact", sourceItem: `class:${lage?.pact ?? "warlock"}`, preparation: { mode: "pact" } }
  }
  const klasse = lage?.regulaer?.[0]
  return klasse ? { method: "spell", sourceItem: `class:${klasse}` } : { method: "spell" }
}
