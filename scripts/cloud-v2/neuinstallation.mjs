/**
 * neuinstallation.mjs
 *
 * Was eine Neuinstallation eines Items oder Zaubers als ALTE Fassung erkennt
 * (MO-172) und was dabei mit einer Kopie in der Welt geschieht (MO-169). Reine
 * Funktionen ohne Foundry, gefahren in weltkopie-ersetzen.test.mjs.
 */

/**
 * Traegt das Dokument einen anderen Namen als den, den Beneos ihm gegeben hat?
 * Massstab ist der Stempel `originalName`; `ersatzNamen` gilt nur ohne Stempel.
 * Dieselbe Regel fuer Kompendium (MO-172) und Welt (MO-169).
 */
function istUmbenannt(daten, ersatzNamen = []) {
  const stempel = daten.flags?.world?.beneos?.originalName
  return !(stempel ? [stempel] : ersatzNamen).includes(daten.name)
}

/**
 * Die Eintraege im Beneos-Kompendium, die die neue Fassung ersetzt.
 *
 * Ein Eintrag mit dem Flag eines ANDEREN Schluessels faellt nie heraus.
 * Mit Stempel entscheidet allein er: derselbe Schluessel und der Name noch der
 * gestempelte. Eine Abwandlung mit anderem Namen bleibt, auch wenn die Registry
 * sie kennt.
 * Ohne Stempel (Altbestand) wird ersetzt, was die Registry als eingespielten
 * Eintrag kennt, oder was in Name UND Bild dem neuen Eintrag gleicht.
 * Grenzen: alte Dubletten mit anderem Namen oder Bild bleiben stehen, und ein
 * eingespielter Eintrag ohne Stempel wird auch dann ersetzt, wenn ihn jemand
 * selbst umbenannt hat.
 *
 * @param {Iterable} index  Kompendiumsindex, gelesen mit `flags.world.beneos`
 * @param {object} neu      { feld: "itemKey"|"spellKey", schluessel, registryId, name, img }
 */
export function alteEintraege(index, { feld, schluessel, registryId, name, img }) {
  return Array.from(index).filter((eintrag) => {
    const flag = eintrag.flags?.world?.beneos
    const eigener = flag?.[feld]
    if (eigener && eigener !== schluessel) return false
    if (flag?.originalName) return eigener === schluessel && !istUmbenannt(eintrag)
    if (registryId && eintrag._id === registryId) return true
    return (eigener || !flag) && eintrag.name === name && eintrag.img === img
  })
}

/**
 * Die Kopie in der Welt, die fuer den Schluessel steht: zuerst die gestempelte
 * unter ihrem Namen, sonst eine ohne Stempel. Eine umbenannte nie; ohne Stempel
 * gilt `beneosName` (der Registry-Name) als Massstab, wenn er bekannt ist.
 */
export function unveraenderteKopie(dokumente, feld, schluessel, beneosName) {
  const treffer = Array.from(dokumente ?? []).filter((d) => d.flags?.world?.beneos?.[feld] === schluessel)
  return treffer.find((d) => d.flags.world.beneos.originalName && !istUmbenannt(d))
    ?? treffer.find((d) => !d.flags.world.beneos.originalName && (!beneosName || d.name === beneosName))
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
  return istUmbenannt(kopie, [...altNamen, neu.name]) ? "umbenannt" : "ersetzen"
}
