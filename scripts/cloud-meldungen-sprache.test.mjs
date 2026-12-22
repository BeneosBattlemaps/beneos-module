/**
 * Meldungen aus beneos_cloud.js und dem ZIP-Import erscheinen in der Sprache
 * des Kunden (MO-162).
 *
 * Bis MO-162 standen neun Meldungen an den GM, der Name einer neuen Kopie und
 * die fuenf Meldungen des ZIP-Imports fest englisch im Code; ein Kunde las sie
 * in jeder Foundry-Sprache englisch. In den Meldungen ueber fehlende Teile
 * standen Art und Teile als englische Rohwerte. Dazu standen nach sieben
 * `game.i18n.format`-Aufrufen tote englische Rueckfalltexte
 * (`|| \`Beneos: ...\``), die Foundry nie erreichen, weil format immer einen
 * Text liefert, die aber als Kundentext im Code standen.
 *
 * Je Fundstelle schneidet die Probe die Anweisung WOERTLICH aus dem Code: die
 * erste `ui.notifications...(...)` (bzw. `additionalCopy.update(`) nach einem
 * Anker, der beim Fix stehen bleibt, meist die englische console-Zeile davor.
 * Die Anweisung laeuft mit einer i18n-Attrappe einmal je Sprachdatei aus
 * module.json. Rot ist eine Stelle, wenn ihre Meldung
 *   - in einer Sprache gleich der englischen ist,
 *   - in einer Sprache einen rohen Schluessel zeigt (Schluessel fehlt dort),
 *   - bei einem Fehler ohne Nachricht ein englisches "unknown" traegt,
 *   - einen englischen Text "Beneos..." im Code traegt, oder
 *   - (Art und Teile) die rohe Art oder eine rohe Teilbezeichnung zeigt.
 * Die sieben toten Rueckfalltexte prueft die Probe nur am Code-Text: ihre
 * Anweisungen nutzen Werte (kind, missing, errs), die die Attrappe nicht kennt.
 *
 * Die console-Zeilen bleiben englisch, sie sind Entwicklerprotokoll. Die
 * Rohwerte der fehlenden Teile bleiben ebenfalls englisch, denn Reparaturlauf
 * und Analytics lesen sie als Kennung; uebersetzt wird nur die Anzeige.
 * Probennamen tragen keine Zeilennummern, damit eine Verschiebung im Code
 * keine neue Probe erzeugt; die Werte stehen in der Detailzeile.
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { pruefstand } from "../tools/lib/foundry-attrappe.mjs"

// Die Anzeigehilfe fuer Art und Teile. Fehlt sie (Stand vor MO-162), laufen die Anweisungen mit den
// Rohwerten weiter und die Proben werden rot, statt dass der Satz beim Laden abbricht.
let hilfe = {}
try { hilfe = await import("./cloud-v2/aspekt-text.mjs") } catch { hilfe = {} }
const artText = hilfe.artText ?? ((kind) => String(kind))
const aspekteText = hilfe.aspekteText ?? ((liste) => liste.join(", "))

const WURZEL = join(fileURLToPath(new URL(".", import.meta.url)), "..")
const lies = (pfad) => readFileSync(join(WURZEL, pfad), "utf8")
const CLOUD = lies("scripts/beneos_cloud.js")
const ZIP = lies("scripts/cloud-v2/beneos-zip-importer.mjs")
const modul = JSON.parse(lies("module.json"))
const sprachen = (modul.languages || []).map((l) => [l.lang, JSON.parse(lies(l.path))])
const woerterbuch = Object.fromEntries(sprachen)
const en = woerterbuch.en
const ENGLISCH_IM_CODE = /[`"]Beneos[ :]/

/** Die erste Anweisung `start(...)` nach `anker` in `Q`, mit Klammerzaehlung ueber Zeichenketten und Vorlagen. */
function anweisungNach(Q, anker, start = "ui.notifications") {
  const n = Q.split(anker).length - 1
  if (n !== 1) throw new Error(`Anker ${JSON.stringify(anker)} ${n}x gefunden`)
  const a = Q.indexOf(start, Q.indexOf(anker) + anker.length)
  if (a < 0) throw new Error(`${start} nach dem Anker nicht gefunden`)
  let tiefe = 0
  let i = Q.indexOf("(", a)
  const stapel = []
  for (; i < Q.length; i++) {
    const c = Q[i]
    const oben = stapel.at(-1)
    if (oben === "'" || oben === '"') { if (c === "\\") i++; else if (c === oben) stapel.pop(); continue }
    if (oben === "`") {
      if (c === "\\") i++
      else if (c === "`") stapel.pop()
      else if (c === "$" && Q[i + 1] === "{") { stapel.push("${"); i++ }
      continue
    }
    if (c === "'" || c === '"' || c === "`") { stapel.push(c); continue }
    if (oben === "${" && c === "}") { stapel.pop(); continue }
    if (c === "{") { stapel.push("{"); continue }
    if (c === "}" && oben === "{") { stapel.pop(); continue }
    if (c === "(") tiefe++
    if (c === ")" && --tiefe === 0) break
  }
  return Q.slice(a, i + 1)
}

/** i18n-Attrappe wie game.i18n: localize, format und die Sprachkennung. */
function attrappeI18n(lang) {
  const dict = woerterbuch[lang]
  const ersetze = (s, d = {}) => String(s).replace(/\{(\w+)\}/g, (m, k) => (k in d ? String(d[k]) : m))
  return {
    lang,
    localize: (k) => (k in dict ? dict[k] : k),
    format: (k, d) => ersetze(k in dict ? dict[k] : k, d),
  }
}

/** Fuehrt die geschnittene Anweisung mit Attrappen aus; `werte` sind weitere freie Namen der Anweisung. */
function fahre(anweisung, lang, err = { message: "E-42" }, werte = {}) {
  let meldung = null
  const fang = (m) => { meldung = String(m) }
  const frei = {
    ui: { notifications: { warn: fang, error: fang, info: fang } },
    game: { i18n: attrappeI18n(lang), user: { isGM: false } },
    err, e: err,
    imported: { name: "Goblin" },
    additionalCopy: { update: async (d) => { fang(d?.name) } },
    file: { name: "karte.zip" },
    artText, aspekteText,
    ...werte,
  }
  new Function(...Object.keys(frei), anweisung)(...Object.values(frei))
  return meldung
}

/** Leerer Text heisst sauber; sonst beschreibt der Text, was englisch blieb. */
function befund(Q, anker, start, nurCodeText) {
  const text = anweisungNach(Q, anker, start)
  const teile = []
  if (ENGLISCH_IM_CODE.test(text) || /ui\.notifications\?\.\w+\?\.\(\s*[`"](?!\$\{)[A-Z"]/.test(text)) teile.push("englischer Text im Code")
  if (nurCodeText) return teile.join("; ")
  const inEn = fahre(text, "en")
  const gleich = [], roh = [], ohneNachricht = []
  for (const [lang] of sprachen) {
    if (lang === "en") continue
    const x = fahre(text, lang)
    if (/BENEOS\.[A-Za-z]/.test(x)) roh.push(lang)
    else if (x === inEn) gleich.push(lang)
    if (/\bunknown\b/.test(fahre(text, lang, {}))) ohneNachricht.push(lang)
  }
  if (gleich.length) teile.push(`gleich wie en (${JSON.stringify(inEn)}) in ${gleich.join(",")}`)
  if (roh.length) teile.push(`roher Schluessel in ${roh.join(",")}`)
  if (ohneNachricht.length) teile.push(`englisches "unknown" ohne Fehlernachricht in ${ohneNachricht.join(",")}`)
  return teile.join("; ")
}

// Art und fehlende Teile: zwei Faelle, damit beide Wortschaetze laufen. Die Rohwerte sind dieselben,
// die Client (_beneosValidateInstalledAsset, beute-pruefung.mjs) und Server (foundry-manager.php) liefern.
const FUELLFAELLE = [
  { kind: "token", key: "goblin", missing: ["variant 1 avatar", "variant 2 journal", "variant 1 top (not named in the pose list)"] },
  { kind: "item", key: "dolch", missing: ["icon", "back"] },
]
const ganzesWort = (w) => new RegExp(`(^|[^\\p{L}])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^\\p{L}]|$)`, "u")
function fuellBefund(Q, anker) {
  const text = anweisungNach(Q, anker)
  const treffer = new Set()
  for (const f of FUELLFAELLE) {
    for (const [lang] of sprachen) {
      if (lang === "en") continue
      const x = fahre(text, lang, undefined, { ...f, missing: [...f.missing], gesamt: 4 })
      // Je als ganzes Wort: "icono" (es) und "icona" (it, ca) sind uebersetzt, ein rohes "icon" nicht.
      const rohArt = ganzesWort(f.kind).test(x)
      const rohTeil = f.missing.some((t) => ganzesWort(t).test(x)) || /not named in the pose list|\bvariant \d/.test(x) || /BENEOS\./.test(x)
      if (rohArt || rohTeil) treffer.add(`${lang}/${f.kind}`)
    }
  }
  return treffer.size ? `rohe Art oder Teile in ${[...treffer].join(",")}` : ""
}

const t = pruefstand("Meldungen aus beneos_cloud.js und dem ZIP-Import in der Sprache des Kunden (MO-162)")

t.abschnitt("Gegenwerte")
t.gleich("module.json nennt 14 Sprachen, en dabei", sprachen.length === 14 && !!en, true)
const RELINK_DONE = 'ui.notifications?.info?.(game.i18n.format("BENEOS.Cleanup.RelinkDone", { count: updates.length }))'
let relinkDone = null
try { relinkDone = anweisungNach(CLOUD, 'console.error("[Beneos Cloud] OrphanCleanup relink failed", err)', "ui.notifications?.info?.(") } catch (e) { relinkDone = `Wurf: ${e.message}` }
t.gleich("die Klammerzaehlung schneidet die RelinkDone-Anweisung woertlich", relinkDone, RELINK_DONE)
t.gleich("die Code-Text-Pruefung trifft die saubere RelinkDone-Anweisung nicht", ENGLISCH_IM_CODE.test(RELINK_DONE), false)
const relinkAbweichend = sprachen.filter(([l]) => l !== "en").filter(([l]) => {
  const m = fahre(RELINK_DONE, l, undefined, { updates: [1, 2] })
  return typeof m === "string" && m !== fahre(RELINK_DONE, "en", undefined, { updates: [1, 2] }) && !/BENEOS\./.test(m)
}).length
t.gleich("RelinkDone (schon uebersetzt) weicht in jeder Sprache von en ab", relinkAbweichend, 13)
{
  // Die Fuellwort-Erkennung sieht die Rohwerte, wenn eine Meldung sie traegt.
  const roh = fahre('ui.notifications?.warn?.(`${kind} ${missing.join(", ")}`)', "de", undefined, { ...FUELLFAELLE[0], missing: [...FUELLFAELLE[0].missing] })
  t.gleich("die Fuellwort-Erkennung sieht Rohwerte in einer Meldung", /(^|[^\p{L}])token([^\p{L}]|$)/u.test(roh) && roh.includes("variant 1 avatar"), true)
}

t.abschnitt("Meldungen an den GM")
const fahreStelle = (name, Q, anker, start, nurCodeText) => {
  let ist
  try { ist = befund(Q, anker, start, nurCodeText) } catch (e) { ist = `Wurf: ${e.message}` }
  t.gleich(name, ist, "")
}
const STELLEN = [
  ["Cloud nicht bereit", "const cloud = game.beneos?.cloud\n    if (!cloud) {"],
  ["Aufraeumen gescheitert (Menue)", 'console.error("[Beneos Cloud] OrphanCleanup failed", err)'],
  ["ZIP-Import gescheitert (Menue)", 'console.error("[Beneos] Manual ZIP import failed", err)'],
  ["neue Kopie, Import gescheitert", 'console.error("[Beneos Cloud] _installAsNewCopy importFromCompendium failed", err)'],
  ["neue Kopie ohne Aktor", "if (!additionalCopy) {"],
  ["Neuimport uebersprungen", 'console.warn("[Beneos Cloud] _resetAndReinstall missing actorPack'],
  ["Neuimport gescheitert", 'console.error("[Beneos Cloud] _resetAndReinstall fresh import failed", err)'],
  ["Neu verknuepfen gescheitert", 'console.error("[Beneos Cloud] OrphanCleanup relink failed", err)'],
  ["Loeschen gescheitert", 'console.error("[Beneos Cloud] OrphanCleanup delete failed", err)'],
  ["Name der neuen Kopie", 'console.error("[Beneos Cloud] _installAsNewCopy importFromCompendium failed", err)', "additionalCopy.update("],
]
for (const [name, anker, start] of STELLEN) fahreStelle(name, CLOUD, anker, start, false)

t.abschnitt("Meldungen des ZIP-Imports")
const ZIP_STELLEN = [
  ["ZIP-Import nur fuer GM", "if (!game.user?.isGM) {"],
  ["ZIP nicht lesbar", "zipData = new Uint8Array(await file.arrayBuffer())"],
  ["ZIP kein gueltiges Archiv", "unzipSync(zipData, { filter: (f) => { names.push(f.name)"],
  ["ZIP keine Beneos-Karte", 'if (!names.includes("data/Scene.json")) {'],
  ["ZIP-Installation gescheitert", 'console.warn("BeneosZipImporter | install failed", e)'],
]
for (const [name, anker] of ZIP_STELLEN) fahreStelle(name, ZIP, anker, undefined, false)

t.abschnitt("Art und fehlende Teile")
const FUELL_STELLEN = [
  ["Installation unvollstaendig, Art und Teile", "console.warn(`[Beneos Cloud] Post-install validation: ${kind}"],
  ["Server liefert Teile nicht, Art und Teile", "console.warn(`[Beneos Cloud] Server reports "],
]
for (const [name, anker] of FUELL_STELLEN) {
  let ist
  try { ist = fuellBefund(CLOUD, anker) } catch (e) { ist = `Wurf: ${e.message}` }
  t.gleich(name, ist, "")
}
{
  // Die Rohwerte sind Kennung fuer Reparaturlauf und Analytics: die Anzeige darf sie nicht aendern.
  const liste = [...FUELLFAELLE[0].missing]
  aspekteText(liste, attrappeI18n("de"))
  t.gleich("Eingabeliste unveraendert", JSON.stringify(liste), JSON.stringify(FUELLFAELLE[0].missing))
  t.gleich("die Art ist uebersetzt, eine unbekannte bleibt roh", `${artText("token", attrappeI18n("de"))}|${artText("scene", attrappeI18n("de"))}`, "Kreatur|scene")
  const unbekannt = aspekteText(["variant 1 cape", "cape"], attrappeI18n("de"))
  t.gleich("eine unbekannte Teilbezeichnung bleibt roh", unbekannt.includes("variant 1 cape") && unbekannt.includes("cape"), true)
  t.gleich("die Rohwort-Erkennung trifft ein rohes \"icon\", nicht \"icono\" oder \"icona\"",
    ["Faltan: icon, dorso", "Faltan: icono, dorso", "Mancano: icona e retro", "icon"].map((x) => ganzesWort("icon").test(x)).join(","), "true,false,false,true")
  // Die Liste wird nach den Regeln der Sprache verbunden (orch 15.12.), nicht mit ", " in jeder Sprache.
  const zwei = ["avatar", "icon"]
  const enText = aspekteText(zwei, attrappeI18n("en"))
  const ostasien = ["ja", "zh-TW"].map((l) => [l, aspekteText(zwei, attrappeI18n(l))])
  t.gleich("en verbindet zwei Teile mit \"and\"", enText, "Avatar and icon")
  t.gleich("ja und zh-TW verbinden die Teile nach ihrer Sprache, nicht mit \", \"",
    ostasien.filter(([, x]) => x.includes(", ")).map(([l, x]) => `${l}: ${x}`).join("; "), "")
  t.gleich("eine Sprachkennung, die ListFormat nicht kennt, faellt auf \", \" zurueck",
    aspekteText(zwei, { ...attrappeI18n("de"), lang: "x" }), "Avatar, Symbol")
}

t.abschnitt("Tote englische Rueckfalltexte nach game.i18n.format")
const TOTE_RUECKFAELLE = [
  ["Upload wirft, englischer Ersatz im Code", "console.warn(`[Beneos Cloud] FilePicker.upload threw for"],
  ["Upload ohne Pfad, englischer Ersatz im Code", "console.warn(`[Beneos Cloud] FilePicker.upload returned no path for"],
  ["Installation unvollstaendig, englischer Ersatz im Code", "console.warn(`[Beneos Cloud] Post-install validation: ${kind}"],
  ["Server liefert Teile nicht, englischer Ersatz im Code", "console.warn(`[Beneos Cloud] Server reports "],
  ["Top-Down fehlt, englischer Ersatz im Code", 'installStyle === "topdown" && !topAssetAvailable'],
  ["Stapel teilweise, englischer Ersatz im Code", 'console.warn("[Beneos Cloud] Batch errors:", errs)'],
  ["Stapel sauber, englischer Ersatz im Code", '"BENEOS.Cloud.Notification.BatchPartial"'],
]
for (const [name, anker] of TOTE_RUECKFAELLE) fahreStelle(name, CLOUD, anker, undefined, true)

t.ende()
