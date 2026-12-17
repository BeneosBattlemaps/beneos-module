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
const { zahlform } = await import("../zahlform.mjs")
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

/*
 * DER UPDATE-DIALOG IN beneos_cloud.js (stre-T-872). Dieselbe Luecke wie im
 * Ordnerdialog: "Masz już 3 kopii" (pl) und "máš 3 kopií" (cs) standen in der
 * Form fuer fuenf, ru dagegen trug in der Mehrzahl die Form fuer zwei bis vier
 * ("копии") und las bei 5 falsch. Seit T-872 waehlt `zahlform` die Form, und
 * ru hat eine eigene Mehrzahl ("копий"), Betreiber-Auftrag AN-18:30:30.
 */
const DETAIL = "BENEOS.Cloud.Update.IntroDetail"
const DETAIL_MEHR = "BENEOS.Cloud.Update.IntroDetailPlural"
const DETAIL_FEW = "BENEOS.Cloud.Update.IntroDetailFew"
const detailSchluessel = { eins: DETAIL, wenige: DETAIL_FEW, viele: DETAIL_MEHR }
const detail = (code, n) => fuelle(sprachen[code][detailSchluessel[zahlform(n, code)] ?? DETAIL_MEHR], { actorCount: n, name: "Ogre" })

abschnitt("zahlform: eins, wenige, viele")
gleich("pl 1, 3, 5, 12, 22", [1, 3, 5, 12, 22].map(n => zahlform(n, "pl")).join(" "), "eins wenige viele viele wenige")
gleich("cs 1, 3, 5, 22", [1, 3, 5, 22].map(n => zahlform(n, "cs")).join(" "), "eins wenige viele viele")
gleich("ru 1, 3, 5, 21, 22", [1, 3, 5, 21, 22].map(n => zahlform(n, "ru")).join(" "), "eins wenige viele viele wenige")
gleich("en 1, 3", [1, 3].map(n => zahlform(n, "en")).join(" "), "eins viele")
gleich("unbekannte Sprache 3", zahlform(3, "xx-unbekannt"), "viele")

abschnitt("Update-Dialog: Polnisch, Tschechisch, Russisch")
// Verglichen wird der Satzanfang bis hinter den Namen, in der Laenge der Erwartung.
const anfang = (code, n, soll) => gleich(`Update ${code} ${n}`, detail(code, n).slice(0, soll.length), soll)
anfang("pl", 1, "Masz już 1 kopię 'Ogre'")
anfang("pl", 3, "Masz już 3 kopie „Ogre”")
anfang("pl", 5, "Masz już 5 kopii „Ogre”")
anfang("pl", 22, "Masz już 22 kopie „Ogre”")
anfang("cs", 3, "Ve svém světě už máš 3 kopie 'Ogre'")
anfang("cs", 5, "Ve svém světě už máš 5 kopií 'Ogre'")
anfang("cs", 22, "Ve svém světě už máš 22 kopií 'Ogre'")
anfang("ru", 3, "У тебя уже есть 3 копии «Ogre»")
anfang("ru", 5, "У тебя уже есть 5 копий «Ogre»")
// Restluecke, festgehalten: CLDR nennt 21 "one", die Einzahl haengt aber an
// n === 1. ru 21 liest deshalb die Mehrzahl "копий" statt "копия".
anfang("ru", 21, "У тебя уже есть 21 копий «Ogre»")
anfang("en", 3, "You already have 3 copies of 'Ogre'")

abschnitt("Update-Dialog: beneos_cloud.js waehlt ueber zahlform")
const cloud = readFileSync(`${wurzel}scripts/beneos_cloud.js`, "utf8")
gleich("beneos_cloud.js importiert zahlform aus zahlform.mjs", /import\s*\{[^}]*\bzahlform\b[^}]*\}\s*from\s*"\.\/zahlform\.mjs"/.test(cloud), true)
gleich("beneos_cloud.js laedt stream-scene-ui.mjs nicht", /from\s*"\.\/stream\/stream-scene-ui\.mjs"/.test(cloud), false)
const zahlformQuelle = readFileSync(`${wurzel}scripts/zahlform.mjs`, "utf8")
gleich("zahlform.mjs hat keine Importe", /^\s*import\s/m.test(zahlformQuelle), false)
gleich("stream-scene-ui.mjs nimmt zahlform aus zahlform.mjs", /import\s*\{\s*zahlform\s*\}\s*from\s*"\.\.\/zahlform\.mjs"/.test(readFileSync(`${wurzel}scripts/stream/stream-scene-ui.mjs`, "utf8")), true)
gleich("die Schluesselwahl haengt an zahlform(updatable.length)", /zahlform\(updatable\.length\)/.test(cloud), true)
gleich("die Schluesselwahl ruft IntroDetailFew", cloud.includes(`"${DETAIL_FEW}"`), true)
gleich("kein Zwei-Wege-Schluessel mehr", /updatable\.length === 1\s*\?\s*"BENEOS\.Cloud\.Update\.IntroDetail"/.test(cloud), false)

abschnitt("Update-Dialog: IntroDetailFew in jeder Sprachdatei")
for (const [code, texte] of Object.entries(sprachen)) {
  gleich(`${code}: IntroDetailFew mit {actorCount} und {name}`, /\{actorCount\}/.test(texte[DETAIL_FEW] ?? "") && /\{name\}/.test(texte[DETAIL_FEW] ?? ""), true)
  const eigen = ["pl", "cs", "ru"].includes(code)
  gleich(`${code}: IntroDetailFew ${eigen ? "eigen" : "gleich der Mehrzahl"}`, texte[DETAIL_FEW] !== texte[DETAIL_MEHR], eigen)
}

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

/*
 * AUCH DIE EINFUEHRUNG SCHWEIGT UEBER DIE KREATUREN (stre-T-870, Betreiber-
 * entscheid 05.12.2026 18:01). BENEOS.Stream.Intro.Offline trug seit
 * stre-T-843/T-844 zwei Saetze dazu: dass die Speicherleiste auch die
 * Kreaturen auf den Karten haelt und dass sie nicht aufs Kontingent zaehlen.
 * Beide fallen in allen Sprachen weg, der Rest bleibt wortgleich. Der Kern
 * jedes weggefallenen Satzpaars steht hier, damit er nicht zurueckkommt.
 */
abschnitt("Die Einfuehrung nennt die Kreaturen nicht mehr")
const INTRO = "BENEOS.Stream.Intro.Offline"
const INTRO_KREATUREN = {
  ca: "criatures que hi ha", cs: "bytosti, které na nich stojí", de: "die Kreaturen, die darauf stehen",
  en: "creatures standing on them", es: "criaturas que hay en ellos", fr: "créatures qui s'y trouvent",
  it: "creature che vi si trovano", ja: "その上にいるクリーチャー", ko: "그 위에 있는 크리처",
  pl: "stworów, które na nich stoją", "pt-BR": "criaturas que estão neles", "pt-PT": "criaturas que estão neles",
  ru: "существ, которые на них стоят", "zh-TW": "站在地圖上的生物",
}
gleich("en: Einfuehrung wortgleich ohne die beiden Saetze", sprachen.en[INTRO],
  "Playing somewhere with no internet at all? The storage bar in the map list keeps whole maps on your disk for that. Click the bar to read more. Most groups never need it.")
gleich("jede Sprachdatei hat einen Kern in der Liste", Object.keys(sprachen).every(s => s in INTRO_KREATUREN), true)
for (const [sprache, texte] of Object.entries(sprachen)) {
  gleich(`${sprache}: Einfuehrung ohne Kreaturen-Satz`, String(texte[INTRO] ?? "").includes(INTRO_KREATUREN[sprache] ?? "\u0000"), false)
  gleich(`${sprache}: Einfuehrung vorhanden`, String(texte[INTRO] ?? "").length > 40, true)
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

/*
 * DOWNLOAD-WELT (stre-T-056 Teil D, Betreiberentscheid 17.12.2026 "Sperren mit
 * Hinweis", Langform). Das Verhalten von Ordner und Release-Kachel prueft
 * stream-offline-kreatur.test.mjs (dort mit Sabotage D5). Hier stehen die
 * Texte: jede Sprache hat den Hinweis, keiner traegt einen Gedankenstrich, und
 * der englische ist derselbe wie der Ersatztext im Code.
 */
abschnitt("Der Hinweis DownloadWorld steht in jeder Sprachdatei, ohne Gedankenstrich")
{
  const { DOWNLOAD_WELT_TEXT } = await import("./stream-offline.mjs")
  gleich("en: DownloadWorld gleich dem Ersatztext im Code", sprachen.en["BENEOS.Stream.Offline.DownloadWorld"], DOWNLOAD_WELT_TEXT)
}
for (const [sprache, texte] of Object.entries(sprachen)) {
  const t = String(texte["BENEOS.Stream.Offline.DownloadWorld"] ?? "")
  gleich(`${sprache}: DownloadWorld vorhanden, ohne Gedankenstrich`, t.length > 40 && !/[–—]/.test(t), true)
}

ende()
