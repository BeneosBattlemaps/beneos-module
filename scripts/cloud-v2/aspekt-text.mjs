/**
 * Art und fehlende Teile einer Installation in der Sprache des Kunden (MO-162).
 *
 * Die Meldungen PostInstallIncomplete und ServerMissingAspects setzen die Art
 * (`token`, `item`, `spell`) und die Liste der fehlenden Teile ein. Beide sind
 * englische Rohwerte, und sie sind zugleich KENNUNG: der Reparaturlauf in
 * beneos_cloud.js vergleicht sie, beneos_analytics.js sendet sie, und der
 * Server liefert dieselben Woerter (foundry-manager.php). Darum werden sie
 * hier nur fuer die Anzeige uebersetzt; die Eingabe bleibt unveraendert.
 *
 * Eine Teilbezeichnung hat eine von drei Formen, wie Client und Server sie
 * bauen: `<teil>`, `variant <n> <teil>` und
 * `variant <n> <teil> (not named in the pose list)`. Eine Bezeichnung in
 * keiner dieser Formen oder mit einem unbekannten Teil bleibt roh, bis sie
 * einen Schluessel bekommt.
 *
 * Reine Funktionen ohne Foundry-Globale: der Aufrufer gibt `game.i18n` mit.
 * Die Datei importiert nichts, damit eine Probe sie allein laden kann.
 */

const ART = {
  token: "BENEOS.Cloud.Update.AssetCreature",
  item: "BENEOS.Cloud.Update.AssetLoot",
  spell: "BENEOS.Cloud.Update.AssetSpell",
}

const TEIL = {
  avatar: "BENEOS.Cloud.Drawer.AvatarLabel",
  token: "BENEOS.Cloud.Drawer.StyleTokenized",
  top: "BENEOS.Cloud.Drawer.StyleTopDown",
  journal: "BENEOS.Cloud.Aspect.journal",
  icon: "BENEOS.Cloud.Aspect.icon",
  front: "BENEOS.Cloud.Aspect.front",
  back: "BENEOS.Cloud.Aspect.back",
}

// Der Zusatz, den der Client an eine Pose haengt, die die Posenliste nicht nennt.
const POSENZUSATZ = " (not named in the pose list)"
const VARIANTE = /^variant (\d+) (\S+)$/

/** Die Art fuer die Anzeige; eine unbekannte Art bleibt roh. */
export function artText(kind, i18n) {
  const schluessel = ART[kind]
  return schluessel ? i18n.localize(schluessel) : String(kind)
}

function bezeichnungText(bezeichnung, i18n) {
  const roh = String(bezeichnung)
  const ohnePose = roh.endsWith(POSENZUSATZ)
  const kern = ohnePose ? roh.slice(0, -POSENZUSATZ.length) : roh
  const variante = VARIANTE.exec(kern)
  const teil = variante ? variante[2] : kern
  if (!TEIL[teil]) return roh
  const teilText = i18n.localize(TEIL[teil])
  const text = variante
    ? i18n.format("BENEOS.Cloud.Aspect.Variant", { n: variante[1], aspect: teilText })
    : teilText
  return ohnePose ? i18n.format("BENEOS.Cloud.Aspect.NotInPoseList", { aspect: text }) : text
}

/**
 * Die fehlenden Teile als ein Text, verbunden nach den Regeln der Sprache
 * (`Intl.ListFormat` mit `i18n.lang`). Nur wenn ListFormat die Sprache nicht
 * kennt und wirft, wird mit ", " verbunden. Die Eingabeliste bleibt unveraendert.
 */
export function aspekteText(liste, i18n) {
  const teile = (Array.isArray(liste) ? liste : []).map((b) => bezeichnungText(b, i18n))
  try {
    return new Intl.ListFormat(i18n?.lang, { type: "conjunction" }).format(teile)
  } catch {
    return teile.join(", ")
  }
}
