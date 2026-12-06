/**
 * sichtbarkeit.mjs (MO-149)
 *
 * The single rule that decides whether a catalog entry may be shown. The
 * static catalog on beneos-database.com also carries drafts (published = 0);
 * every reader that lists catalog entries goes through this rule:
 * BeneosDatabaseHolder.getAll, the newest-wave date behind the NEW chip, and
 * the Loot and Magic Shop generators.
 *
 * Visible is what
 *   1. is in the account's own catalog (availableContent). The server puts only
 *      published assets there, including tierless shop and reward assets that
 *      the published list leaves out;
 *   2. is in the cloud Free tier;
 *   3. is on the published list (isPublished, which also falls back to the list
 *      saved for this world and stays open when no list is known at all).
 *
 * Battlemaps are not filtered here (operator decision 06.12.2026): they have
 * their own release and campaign logic.
 *
 * No state of its own. Lookups by a single key (codex, actor links) stay
 * unfiltered on purpose: they show data for an asset that is already known.
 */

const LISTE = { token: "tokens", item: "items", spell: "spells" }

const norm = (k) => String(k).toLowerCase().replaceAll("-", "_")

/**
 * Builds the check for one type once, so a whole catalog is filtered with one
 * pass over availableContent instead of one pass per entry.
 * @returns {(key: string) => boolean}
 */
export function sichtbarkeitsPruefer(type, cloud = globalThis.game?.beneos?.cloud) {
  const liste = LISTE[type]
  if (!liste || !cloud) return () => true
  const eigene = new Set()
  const content = cloud.availableContent?.[liste]
  if (Array.isArray(content)) {
    for (const el of content) if (typeof el?.key === "string") eigene.add(norm(el.key))
  }
  return (key) => {
    if (typeof key !== "string" || !key) return true
    if (eigene.has(norm(key))) return true
    if (cloud.isFreeAsset?.(type, key) === true) return true
    return cloud.isPublished?.(type, key) !== false
  }
}

export function istSichtbar(type, key, cloud = globalThis.game?.beneos?.cloud) {
  return sichtbarkeitsPruefer(type, cloud)(key)
}

/** Filters [key, data] pairs; battlemaps and unknown types pass unchanged. */
export function sichtbareEintraege(type, entries, cloud = globalThis.game?.beneos?.cloud) {
  const pruefer = sichtbarkeitsPruefer(type, cloud)
  return entries.filter(([key]) => pruefer(key))
}
