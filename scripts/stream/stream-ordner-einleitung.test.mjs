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

ende()
