/**
 * Pruefsatz fuer den Ersthinweis "How Beneos streaming works now", stre-T-838.
 *
 * Der Schlusssatz des Streamwegs nennt den Eintrag, ueber den eine Welt mit
 * schon installierten Inhalten umgestellt wird. Der Name kommt aus
 * BENEOS.Stream.Umstellung.MenuName und wird nicht ein zweites Mal gepflegt.
 *
 *   node scripts/stream/stream-intro.test.mjs
 */

import { readFileSync } from "node:fs"
import { pruefstand, installiereFoundry } from "../../tools/lib/foundry-attrappe.mjs"

const { gleich, abschnitt, ende } = pruefstand("stream-intro, Ersthinweis nennt den Umstellungseintrag")

const lies = (p) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), "utf8"))
const modul = lies("module.json")
const en = lies("lang/en.json")

const { SETTING } = await import("./stream-settings.mjs")
const { einstellungen } = installiereFoundry({ einstellungen: {
  [SETTING.introSeen]: false, [SETTING.installMode]: "stream", [SETTING.mode]: true,
} })
// Echte englische Texte, Platzhalter wie in Foundry ersetzt.
globalThis.game.i18n.localize = (k) => en[k] ?? k
globalThis.game.i18n.format = (k, d = {}) => (en[k] ?? k).replace(/\{(\w+)\}/g, (m, n) => (n in d ? String(d[n]) : m))

let inhalt = null
globalThis.foundry.applications.api.DialogV2 = { prompt: async (o) => { inhalt = o.content; return true } }

const { explainOnce } = await import("./stream-intro.mjs")
const menu = en["BENEOS.Stream.Umstellung.MenuName"]

abschnitt("Streamweg")
{
  inhalt = null
  await explainOnce()
  gleich("Vorbedingung: der Dialog wurde gezeigt", typeof inhalt, "string")
  gleich("I1 der Hinweis nennt den Eintrag aus MenuName", String(inhalt).includes(menu), true)
  gleich("I2 kein roher Platzhalter im Hinweis", /\{menu\}/.test(String(inhalt)), false)
  gleich("I3 der Vermerk ist danach gesetzt", einstellungen[SETTING.introSeen], true)
}

abschnitt("Downloadweg")
{
  einstellungen[SETTING.introSeen] = false
  einstellungen[SETTING.installMode] = "download"
  inhalt = null
  await explainOnce()
  gleich("Vorbedingung: der Downloaddialog wurde gezeigt", typeof inhalt, "string")
  gleich("I4 der Downloadtext nennt die Umstellung nicht", String(inhalt).includes(menu), false)
}

abschnitt("Sprachen")
{
  const schluessel = "BENEOS.Stream.Intro.Existing"
  const fehler = []
  for (const { lang, path } of modul.languages) {
    const wert = lies(path)[schluessel]
    if (typeof wert !== "string" || !wert.trim()) fehler.push(`${lang} fehlt`)
    else if (/[–—]/.test(wert)) fehler.push(`${lang} Gedankenstrich`)
    else if (!wert.includes("{menu}")) fehler.push(`${lang} ohne {menu}`)
    else if (lang !== "en" && wert === en[schluessel]) fehler.push(`${lang} unuebersetzt`)
  }
  gleich(`I5 ${schluessel} in allen ${modul.languages.length} Dateien mit {menu}`, fehler.join(", "), "")
}

ende()
