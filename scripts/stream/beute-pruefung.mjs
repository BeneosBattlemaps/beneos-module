/**
 * Was nach der Installation eines Gegenstands oder Zaubers auf der Platte
 * liegen muss (stre-T-785).
 *
 * Die Pruefung darf nur fordern, was der Installer auf die Platte geschrieben
 * hat. Im Streambetrieb laedt der Item-Installer eine Kartenseite, die am Tor
 * liegt, nicht hoch; ihr Feld in `flags.beneos-module.loot.render` traegt
 * dann die Toradresse. Diese Seite hier zu fordern meldete bei jeder
 * Installation "2/3 aspect(s) missing", und der Reparaturlauf lud beide
 * Seiten doch noch herunter. Dasselbe Muster gilt fuer die Kreaturen in
 * `_beneosValidateInstalledAsset()`.
 *
 * `amTor` nennt die Seiten, die der Installer dem Tor ueberlassen hat. Nur
 * `front` und `back` koennen dort liegen; das Icon wird immer oertlich
 * geschrieben (Begruendung im Kopf von `_beneosBeuteStreamt()`). Zauber haben
 * keinen Streamzweig, fuer sie gilt `amTor` nicht.
 *
 * Ohne Foundry-Globale, damit `beute-pruefung.test.mjs` sie mit node faehrt.
 */
const TOR_FAEHIG = new Set(["front", "back"])

export function beuteErwartung(kind, key, source, { amTor = [] } = {}) {
  if (kind !== "item" && kind !== "spell") return []
  const folder = `beneos_assets/cloud/${kind === "item" ? "items" : "spells"}/${key}`
  const bag = (source && typeof source === "object" && !Array.isArray(source)) ? source : null
  const torSeiten = kind === "item" ? new Set(amTor.filter((s) => TOR_FAEHIG.has(s))) : new Set()
  const expected = []
  for (const aspect of ["icon", "front", "back"]) {
    if (torSeiten.has(aspect)) continue
    const data = bag?.[aspect]
    expected.push({ folder, file: data?.filename || `${key}-${aspect}.webp`, label: aspect, data })
  }
  return expected
}
