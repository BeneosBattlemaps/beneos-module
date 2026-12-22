/**
 * neuinstallation.mjs
 *
 * Was eine Neuinstallation eines Items oder Zaubers als ALTE Fassung erkennt
 * (MO-172). Reine Funktionen ohne Foundry, gefahren in
 * weltkopie-ersetzen.test.mjs.
 */

/**
 * Die Eintraege im Beneos-Kompendium, die die neue Fassung ersetzt. Drei Stufen:
 *
 * 1. Das Flag traegt denselben Schluessel. Alle Treffer, nicht nur der erste,
 *    damit auch eine Dublette von frueher verschwindet.
 * 2. Altbestand ohne Flag: die Kennung, die sich die Registry gemerkt hat.
 * 3. Altbestand ohne Flag und ohne Registry: gleicher Name und gleiches Bild.
 *    Grenze: hat der Spielleiter selbst einen solchen Eintrag in das
 *    Beneos-Kompendium gelegt, wird er ersetzt, wie schon vor MO-172.
 *
 * Ein Eintrag mit dem Flag eines ANDEREN Schluessels faellt nie heraus.
 *
 * @param {Iterable} index  Kompendiumsindex, gelesen mit `flags.world.beneos`
 * @param {object} neu      { feld: "itemKey"|"spellKey", schluessel, registryId, name, img }
 */
export function alteEintraege(index, { feld, schluessel, registryId, name, img }) {
  return Array.from(index).filter((eintrag) => {
    const flag = eintrag.flags?.world?.beneos
    const eigener = flag?.[feld]
    if (eigener) return eigener === schluessel
    if (registryId && eintrag._id === registryId) return true
    return !flag && eintrag.name === name && eintrag.img === img
  })
}
