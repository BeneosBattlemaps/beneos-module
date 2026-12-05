/**
 * stream-ordner-einleitung.test.mjs: nennt der Ordnerdialog ("Keep this folder
 * offline?") eine einzelne Karte in der Einzahl? Seit stre-T-870.
 *
 * Bis dahin stand dort fuer jede Zahl derselbe Satz, und ein Ordner mit einer
 * Karte las "1 maps will be fetched for offline use." (Bild t861-2-ordnerdialog,
 * 05.12.2026). Das Modul trennt Einzahl und Mehrzahl schon an anderer Stelle mit
 * einem Grundschluessel und einem Schluessel mit `Plural` dahinter
 * (`BENEOS.Cloud.Update.IntroDetail`, beneos_cloud.js). Dasselbe Muster gilt hier.
 *
 * Gefahren wird die echte `ordnerEinleitung` aus stream-scene-ui.mjs, einmal
 * mit den echten englischen Texten aus lang/en.json und einmal ohne Sprachdatei
 * (Ersatztext). Dazu die Vollstaendigkeit beider Schluessel in allen
 * Sprachdateien.
 *
 * Aufruf: node scripts/stream/stream-ordner-einleitung.test.mjs
 */
import { readFileSync, readdirSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { pruefstand, installiereFoundry } from "../../tools/lib/foundry-attrappe.mjs"

const { gleich, abschnitt, ende } = pruefstand("stream-ordner-einleitung, Einzahl und Mehrzahl im Ordnerdialog")

const wurzel = fileURLToPath(new URL("../../", import.meta.url))
const EINZAHL = "BENEOS.Stream.Offline.FolderIntro"
const MEHRZAHL = "BENEOS.Stream.Offline.FolderIntroPlural"
const sprachen = Object.fromEntries(readdirSync(`${wurzel}lang`).filter(d => d.endsWith(".json"))
  .map(d => [d.replace(/\.json$/, ""), JSON.parse(readFileSync(`${wurzel}lang/${d}`, "utf8"))]))

installiereFoundry()
const SU = await import("./stream-scene-ui.mjs")
const fuelle = (text, werte) => String(text).replace(/\{(\w+)\}/g, (_, k) => String(werte?.[k] ?? ""))
const mitSprache = (texte) => {
  globalThis.game.i18n = {
    localize: k => texte[k] ?? k,
    format: (k, werte) => (k in texte ? fuelle(texte[k], werte) : k),
  }
}

abschnitt("Englisch aus lang/en.json (Zwei-Werte-Probe)")
mitSprache(sprachen.en)
gleich("eine Karte: Einzahl", SU.ordnerEinleitung(1), "1 map will be fetched for offline use.")
gleich("zwei Karten: Mehrzahl", SU.ordnerEinleitung(2), "2 maps will be fetched for offline use.")
gleich("null Karten: Mehrzahl", SU.ordnerEinleitung(0), "0 maps will be fetched for offline use.")

abschnitt("Ohne Sprachdatei greift der Ersatztext, ebenfalls getrennt")
mitSprache({})
gleich("Ersatz, eine Karte", SU.ordnerEinleitung(1), "1 map will be fetched for offline use.")
gleich("Ersatz, zwei Karten", SU.ordnerEinleitung(2), "2 maps will be fetched for offline use.")

/*
 * DIE FORM FUER ZWEI BIS VIER (stre-T-871). Polnisch und Tschechisch beugen
 * das Nomen nach 2 bis 4 anders als nach 5: "3 mapy", aber "5 map". Bis
 * stre-T-871 stand dort fuer jede Zahl ausser 1 die Form fuer fuenf, also
 * "Zostanie pobranych 3 map". Welche Zahl welche Form nimmt, sagt
 * Intl.PluralRules (CLDR): pl kennt "few" auch bei 22 bis 24, cs nur bei 2
 * bis 4, deshalb steht cs 22 in der Form fuer fuenf.
 */
const FEW = "BENEOS.Stream.Offline.FolderIntroFew"
const sprache = (code) => { mitSprache(sprachen[code]); globalThis.game.i18n.lang = code }

abschnitt("Polnisch: eine, wenige, viele Karten")
sprache("pl")
gleich("pl 1", SU.ordnerEinleitung(1), "Zostanie pobrana 1 mapa do użytku offline.")
gleich("pl 3", SU.ordnerEinleitung(3), "Zostaną pobrane 3 mapy do użytku offline.")
gleich("pl 5", SU.ordnerEinleitung(5), "Zostanie pobranych 5 map do użytku offline.")
gleich("pl 22", SU.ordnerEinleitung(22), "Zostaną pobrane 22 mapy do użytku offline.")
gleich("pl 12 (nicht few)", SU.ordnerEinleitung(12), "Zostanie pobranych 12 map do użytku offline.")

abschnitt("Tschechisch: eine, wenige, viele Karten")
sprache("cs")
gleich("cs 1", SU.ordnerEinleitung(1), "Stáhne se 1 mapa pro offline použití.")
gleich("cs 3", SU.ordnerEinleitung(3), "Stáhnou se 3 mapy pro offline použití.")
gleich("cs 5", SU.ordnerEinleitung(5), "Stáhne se 5 map pro offline použití.")
gleich("cs 22 (CLDR other)", SU.ordnerEinleitung(22), "Stáhne se 22 map pro offline použití.")

abschnitt("Englisch und Russisch bleiben, wie sie waren")
sprache("en")
gleich("en 3", SU.ordnerEinleitung(3), "3 maps will be fetched for offline use.")
sprache("ru")
gleich("ru 3 gleich der Mehrzahl", SU.ordnerEinleitung(3), fuelle(sprachen.ru[MEHRZAHL], { n: 3 }))
gleich("ru 21 gleich der Mehrzahl", SU.ordnerEinleitung(21), fuelle(sprachen.ru[MEHRZAHL], { n: 21 }))

abschnitt("Fehlt der Schluessel fuer wenige, faellt der Satz auf die Mehrzahl")
const plOhneFew = { ...sprachen.pl }; delete plOhneFew[FEW]
mitSprache(plOhneFew); globalThis.game.i18n.lang = "pl"
gleich("pl 3 ohne FolderIntroFew", SU.ordnerEinleitung(3), "Zostanie pobranych 3 map do użytku offline.")
mitSprache(sprachen.en); globalThis.game.i18n.lang = "xx-unbekannt"
gleich("unbekannte Sprache, 3", SU.ordnerEinleitung(3), "3 maps will be fetched for offline use.")

abschnitt("Der Dialog benutzt die Einleitung und nicht mehr den alten Einheitssatz")
const quelle = readFileSync(`${wurzel}scripts/stream/stream-scene-ui.mjs`, "utf8")
const dialog = /async function ordnerDialog\([\s\S]*?\r?\n}\r?\n/.exec(quelle)?.[0] ?? ""
gleich("ordnerDialog ruft ordnerEinleitung mit der Zahl offener Karten", /ordnerEinleitung\(v\.offen\)/.test(dialog), true)
gleich("ordnerDialog formatiert FolderIntro nicht mehr selbst", dialog.includes(EINZAHL), false)

/*
 * DER KREATUREN-SATZ FAELLT WEG (stre-T-870, Betreiberentscheid 05.12.2026
 * 17:05). Kreaturen kosten weiter kein Kontingent und werden beim Offline-Halten
 * still mitgeladen; der Dialog sagt dazu nichts mehr. Die Rechnung selbst
 * (`kreaturBytes` in `szenenVorschau`) bleibt und steht im Satz offline-kreatur.
 */
abschnitt("Der Ordnerdialog nennt die Kreaturen nicht mehr")
const CREATURES = "BENEOS.Stream.Offline.FolderCreatures"
gleich("ordnerDialog nimmt keinen Kreaturen-Hinweis auf", dialog.includes(CREATURES), false)
gleich("ordnerDialog nennt die Kreaturbytes nicht", /kreaturBytes/.test(dialog), false)
gleich("der Ersatztext des Kreaturen-Satzes steht nirgends im Modul", /creatures on these maps/.test(quelle), false)
for (const [sprache, texte] of Object.entries(sprachen)) {
  gleich(`${sprache}: kein Schluessel ${CREATURES}`, CREATURES in texte, false)
}

abschnitt("Beide Schluessel in jeder Sprachdatei, mit Platzhalter {n}")
gleich("es gibt Sprachdateien", Object.keys(sprachen).length >= 13, true)
for (const [sprache, texte] of Object.entries(sprachen)) {
  gleich(`${sprache}: Einzahl vorhanden mit {n}`, String(texte[EINZAHL] ?? "").includes("{n}"), true)
  gleich(`${sprache}: Mehrzahl vorhanden mit {n}`, String(texte[MEHRZAHL] ?? "").includes("{n}"), true)
}
// Sprachen ohne grammatische Zahl am Nomen (ja, ko, zh-TW) duerfen gleich bleiben;
// jede andere muss sich unterscheiden, sonst ist die Trennung nur Schein.
for (const sprache of Object.keys(sprachen).filter(s => !["ja", "ko", "zh-TW"].includes(s))) {
  gleich(`${sprache}: Einzahl und Mehrzahl unterscheiden sich`, sprachen[sprache][EINZAHL] !== sprachen[sprache][MEHRZAHL], true)
}
// Die Form fuer wenige steht in jeder Datei (sprachschluessel.test.mjs verlangt
// gleiche Schluessel). Nur pl und cs haben eine eigene; jede andere Sprache
// traegt ihre Mehrzahl, damit ru, das "few" kennt, unveraendert bleibt.
for (const [sprache, texte] of Object.entries(sprachen)) {
  gleich(`${sprache}: Form fuer wenige vorhanden mit {n}`, String(texte[FEW] ?? "").includes("{n}"), true)
  const eigene = ["pl", "cs"].includes(sprache)
  gleich(`${sprache}: Form fuer wenige ${eigene ? "eigen" : "gleich der Mehrzahl"}`, texte[FEW] !== texte[MEHRZAHL], eigene)
}

ende()
