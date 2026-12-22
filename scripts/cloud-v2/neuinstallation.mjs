/**
 * neuinstallation.mjs
 *
 * Was eine Neuinstallation eines Items oder Zaubers als ALTE Fassung erkennt
 * (MO-172) und was dabei mit einer Kopie in der Welt geschieht (MO-169). Reine
 * Funktionen ohne Foundry, gefahren in weltkopie-ersetzen.test.mjs.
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

/** Die Bildadressen, an denen man den Lieferweg eines Items erkennt. */
function bildAdressen(daten) {
  const karten = daten.flags?.["beneos-module"]?.loot?.render
  return [daten.img, karten?.frontCardWebp, karten?.backCardWebp]
}

/**
 * Was mit EINER Kopie in der Welt geschieht.
 *
 * "gleich": derselbe Inhalt auf demselben Lieferweg, nichts schreiben. Die
 * Signatur allein genuegt nicht, sie sagt nichts ueber Stream oder Download.
 * "umbenannt": der Name gehoert dem Spielleiter, die Kopie bleibt unberuehrt.
 * Altbestand ohne originalName gilt als unbenannt, wenn er einen Namen traegt,
 * den Beneos selbst vergeben hat.
 * "ersetzen": sonst.
 *
 * @param {object} kopie  Daten der Weltkopie
 * @param {object} neu    Daten des neuen Kompendiumseintrags
 * @param {object} umfeld { altNamen: Namen der ersetzten Eintraege,
 *                          adressForm: (adresse) => Lieferweg }
 */
export function weltkopieLage(kopie, neu, { altNamen, adressForm }) {
  const alt = kopie.flags?.world?.beneos ?? {}
  const signatur = neu.flags?.world?.beneos?.contentSignature
  const weg = (daten) => bildAdressen(daten).map((a) => (a ? adressForm(a) : "")).join()
  if (signatur && alt.contentSignature === signatur && weg(kopie) === weg(neu)) return "gleich"
  const eigeneNamen = alt.originalName ? [alt.originalName] : [...altNamen, neu.name]
  return eigeneNamen.includes(kopie.name) ? "ersetzen" : "umbenannt"
}
