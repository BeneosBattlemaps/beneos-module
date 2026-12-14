/**
 * stream-offline-vorschau-stil.test.mjs: ist jede Textstelle der Ordnervorschau
 * ("Keep this folder offline?") lesbar? Seit stre-T-857.
 *
 * Foundry legt unter jeden V1-Dialog im Spiel Pergament mit dunkler Schrift
 * (foundry2.css, `body.game .app.window-app .window-content`). Die Vorschau
 * rechnet mit den dunklen Beneos-Token. Setzt ihr Container Grund und Schrift
 * nicht selbst, erbt der Kartenname das Foundry-Schwarz und verschwindet auf
 * der dunklen geraden Zeile (Bild rg65-ordnerdialog.png, stre-T-068).
 *
 * Geprueft wird der echte Stilblock aus stream-scene-ui.mjs gegen die echten
 * Token aus css/beneos-cloud-tokens.css. Die Kaskade ist bewusst einfach:
 * eigene Regel, sonst Zeile, sonst Container. Was der Container nicht setzt,
 * kommt von Foundry und gilt hier als unbestimmt, also als nicht lesbar.
 *
 * Aufruf: node scripts/stream/stream-offline-vorschau-stil.test.mjs
 */
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { pruefstand } from "../../tools/lib/foundry-attrappe.mjs"

const { gleich, struktur, abschnitt, ende } = pruefstand("stream-offline-vorschau-stil, Kontrast der Ordnervorschau")

const wurzel = fileURLToPath(new URL("../../", import.meta.url))
const quelle = readFileSync(`${wurzel}scripts/stream/stream-scene-ui.mjs`, "utf8")
const tokenCss = readFileSync(`${wurzel}css/beneos-cloud-tokens.css`, "utf8")

/* ---------- Kontrast nach WCAG 2.2 ---------- */

function leuchte(hex) {
  const k = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * k[0] + 0.7152 * k[1] + 0.0722 * k[2]
}
function kontrast(a, b) {
  if (!/^#[0-9a-f]{6}$/i.test(a ?? "") || !/^#[0-9a-f]{6}$/i.test(b ?? "")) return NaN
  const x = leuchte(a), y = leuchte(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/* ---------- Token und Stilblock lesen ---------- */

const token = {}
for (const [, name, wert] of tokenCss.matchAll(/(--bc-[\w-]+)\s*:\s*(#[0-9a-fA-F]{6})\b/g)) token[name] = wert.toLowerCase()
const aufloesen = wert => {
  if (!wert) return undefined
  const v = /var\((--bc-[\w-]+)\)/.exec(wert)
  return v ? token[v[1]] : (/^#[0-9a-f]{6}$/i.test(wert.trim()) ? wert.trim().toLowerCase() : undefined)
}

const block = /style\.textContent = `([\s\S]*?)`/.exec(quelle)?.[1] ?? ""
const regeln = {}
for (const [, sel, rumpf] of block.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
  const decl = {}
  for (const [, k, v] of rumpf.matchAll(/([\w-]+)\s*:\s*([^;]+)/g)) decl[k.trim()] = v.trim()
  for (const s of sel.split(",").map(x => x.trim().replace(/\s+/g, " "))) regeln[s] = { ...(regeln[s] ?? {}), ...decl }
}
const W = ".beneos-offline-vorschau"
const farbe = sel => aufloesen(regeln[sel]?.color)
const grund = sel => aufloesen(regeln[sel]?.background ?? regeln[sel]?.["background-color"])

/* ---------- Kaskade: eigene Regel, sonst Zeile, sonst Container ---------- */

const behaelter = { fg: farbe(W), bg: grund(W) }
const zeileUngerade = { fg: farbe(`${W} .bo-liste li`) ?? behaelter.fg, bg: grund(`${W} .bo-liste li`) ?? behaelter.bg }
const zeileGerade = {
  fg: farbe(`${W} .bo-liste li:nth-child(even)`) ?? zeileUngerade.fg,
  bg: grund(`${W} .bo-liste li:nth-child(even)`) ?? zeileUngerade.bg,
}
const summe = { fg: farbe(`${W} .bo-summe`) ?? behaelter.fg, bg: grund(`${W} .bo-summe`) ?? behaelter.bg }
const stellen = [
  ["Kartenname, ungerade Zeile", zeileUngerade.fg, zeileUngerade.bg],
  ["Kartenname, gerade Zeile", zeileGerade.fg, zeileGerade.bg],
  ["Groesse, ungerade Zeile", farbe(`${W} .bo-menge`) ?? zeileUngerade.fg, zeileUngerade.bg],
  ["Groesse, gerade Zeile", farbe(`${W} .bo-menge`) ?? zeileGerade.fg, zeileGerade.bg],
  ["Summe", farbe(`${W} .bo-summe strong`) ?? summe.fg, summe.bg],
  ["freier Platz neben der Summe", farbe(`${W} .bo-summe span`) ?? summe.fg, summe.bg],
  ["Hinweis", farbe(`${W} .bo-hinweis`) ?? behaelter.fg, grund(`${W} .bo-hinweis`) ?? behaelter.bg],
  ["Warnung", farbe(`${W} .bo-warnung`) ?? behaelter.fg, grund(`${W} .bo-warnung`) ?? behaelter.bg],
]

/* ---------- Proben ---------- */

abschnitt("Die Kontrastrechnung selbst (Zwei-Werte-Probe)")
gleich("Schwarz auf Weiss ergibt 21:1", Math.round(kontrast("#000000", "#ffffff")), 21)
gleich("gleiche Farben ergeben 1:1", kontrast("#15120e", "#15120e"), 1)
gleich("ohne Farbe gibt es keinen Kontrast", Number.isNaN(kontrast(undefined, "#15120e")), true)

abschnitt("Lesestoff: Stilblock und Token sind gefunden")
gleich("der Stilblock enthaelt die Ordnervorschau", block.includes(".beneos-offline-vorschau .bo-liste li"), true)
gleich("die Token kennen den Fenstergrund", token["--bc-bg-panel"], "#15120e")

abschnitt("Der Container setzt Grund und Schrift selbst, nicht Foundrys Pergament")
gleich("der Container setzt einen Beneos-Grund", Boolean(behaelter.bg), true)
gleich("der Container setzt eine Beneos-Schrift", Boolean(behaelter.fg), true)

abschnitt("Jede Textstelle hat mindestens 4.5:1")
for (const [name, fg, bg] of stellen) {
  const k = kontrast(fg, bg)
  gleich(`${name}: ${fg ?? "Foundry"} auf ${bg ?? "Pergament"} ${Number.isNaN(k) ? "unbestimmt" : k.toFixed(2)}:1 >= 4.5`, k >= 4.5, true)
}

/*
 * DER RAHMEN (stre-T-857, Betreiberurteil zum Bild von b57a2a31: "der Rahmen
 * sollte aber ebenfalls CI-konform sein und nicht Windows-grau"). Die Linie um
 * die Kartenliste grenzt einen Scrollbereich ab und braucht als Nicht-Text
 * mindestens 3:1 (WCAG 1.4.11, Standard COL-10), gegen den Grund aussen und
 * gegen die dunklere gerade Zeile innen. Die Haarlinie --bc-border (1.2:1)
 * verschwand auf dem Grund.
 */
abschnitt("Der Rahmen der Kartenliste hat mindestens 3:1 (WCAG 1.4.11)")
const rahmen = aufloesen(/solid\s+(var\(--bc-[\w-]+\))/.exec(regeln[`${W} .bo-liste`]?.border ?? "")?.[1])
gleich("der Rahmen ist ein Beneos-Token", Boolean(rahmen), true)
for (const [name, bg] of [["gegen den Grund der Vorschau", behaelter.bg], ["gegen die gerade Zeile", zeileGerade.bg], ["gegen die ungerade Zeile", zeileUngerade.bg]]) {
  const k = kontrast(rahmen, bg)
  gleich(`Rahmen ${rahmen ?? "unbestimmt"} ${name} ${bg ?? "unbestimmt"} ${Number.isNaN(k) ? "unbestimmt" : k.toFixed(2)}:1 >= 3`, k >= 3, true)
}

/*
 * DER DIALOG SELBST. Foundrys V1-Dialog bringt grauen Denim-Rahmen, Pergament
 * und graue Knoepfe. Das Modul hat dafuer den Beneos-Bestaetigungsdialog
 * (DialogV2 mit `.beneos-confirm`, css/beneos-cloud.css): Rahmen, Kopf und
 * Knopfleiste aus den Token, die Hauptaktion in Gold. Beide Ordnerdialoge
 * benutzen ihn; ein V1-`Dialog.confirm` bleibt nicht zurueck.
 */
abschnitt("Die Ordnerdialoge laufen im Beneos-Bestaetigungsdialog")
const cloudCss = readFileSync(`${wurzel}css/beneos-cloud.css`, "utf8")
struktur("kein V1-Dialog.confirm mehr in stream-scene-ui.mjs", /(^|[^.\w])Dialog\.confirm\(/m.test(quelle), false)
const aufrufe = [...quelle.matchAll(/DialogV2\.confirm\(\{([\s\S]*?)\n  \}\)/g)].map(m => m[1])
struktur("zwei Ordnerdialoge rufen DialogV2.confirm", aufrufe.length, 2)
const klassen = /const BESTAETIGUNG = (\[[^\]]*\])/.exec(quelle)?.[1] ?? ""
struktur("die Klassenliste traegt beneos-cloud-app und beneos-confirm", /"beneos-cloud-app"[^\]]*"beneos-confirm"/.test(klassen), true)
struktur("beide tragen die Klassen des Beneos-Bestaetigungsdialogs",
  aufrufe.length > 0 && aufrufe.every(a => /classes:\s*BESTAETIGUNG\b/.test(a)), true)
struktur("beide lassen Nein den Standard sein",
  aufrufe.length > 0 && aufrufe.every(a => /no:\s*\{\s*default:\s*true\b/.test(a)), true)
struktur("bei beiden ist Ja nicht der Standard",
  aufrufe.length > 0 && aufrufe.every(a => /yes:\s*\{\s*default:\s*false\b/.test(a)), true)
/*
 * KEINE ICONS NEBEN DER BESCHRIFTUNG (Betreiberabnahme zum Bild 11f145d5,
 * Icon-Regel: verboten neben Text). DialogV2.confirm setzt fuer Ja
 * "fa-solid fa-check" und fuer Nein "fa-solid fa-xmark" ein und haengt ein
 * <i> nur an, wenn `icon` wahr ist (dialog.mjs `if ( icon )`, v13 und v14).
 * Nachgebildet wird genau dieses Zusammenfuehren: Vorgabe, darueber das
 * Objekt aus dem Aufruf. Ein leerer Wert schaltet das Icon ab, ein fehlender
 * laesst die Vorgabe stehen.
 */
const VORGABE_ICON = { yes: "fa-solid fa-check", no: "fa-solid fa-xmark" }
const knopfIcon = (aufruf, knopf) => {
  const m = new RegExp(`${knopf}:\\s*\\{([^}]*)\\}`).exec(aufruf)
  if (!m) return VORGABE_ICON[knopf]
  const icon = /\bicon:\s*(["'`])(.*?)\1/.exec(m[1])
  return icon ? icon[2] : VORGABE_ICON[knopf]
}
for (const knopf of ["yes", "no"]) {
  const icons = aufrufe.map(a => knopfIcon(a, knopf))
  struktur(`${knopf === "yes" ? "Ja" : "Nein"} traegt in beiden Ordnerdialogen kein Icon (${icons.map(i => i || "keins").join(", ")})`,
    aufrufe.length === 2 && icons.every(i => !i), true)
}
/*
 * Passt der Ordner nicht ins Kontingent, ist Ja gesperrt (Kopfkommentar von
 * ordnerDialog). Ohne Sperre bliebe der goldene Knopf klickbar und kehrte
 * still zurueck. Beide Dialoge haengen vor dem Oeffnen den eigenen Stil ein,
 * denn ohne ihn hat die Vorschau weder Grund noch Abstand.
 */
const rumpf = name => new RegExp(`async function ${name}\\([\\s\\S]*?\\r?\\n}\\r?\\n`).exec(quelle)?.[0] ?? ""
const dialogRumpf = rumpf("ordnerDialog"), freigabeRumpf = rumpf("ordnerFreigeben")
struktur("der Offline-Dialog sperrt Ja, wenn der Ordner nicht passt",
  /yes:\s*\{[^}]*disabled:\s*!v\.passt\b/.test(dialogRumpf), true)
for (const [name, r] of [["ordnerDialog", dialogRumpf], ["ordnerFreigeben", freigabeRumpf]]) {
  const stil = r.indexOf("ensureStyle()"), auf = r.indexOf("DialogV2.confirm(")
  struktur(`${name} haengt den Stil vor dem Oeffnen ein`, stil >= 0 && auf > stil, true)
}

const cssRegel = sel => {
  const decl = {}
  const kern = cloudCss.replace(/\/\*[\s\S]*?\*\//g, "")
  for (const [, s, rumpf] of kern.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!s.split(",").map(x => x.trim().replace(/\s+/g, " ")).includes(sel)) continue
    for (const [, k, v] of rumpf.matchAll(/([\w-]+)\s*:\s*([^;]+)/g)) decl[k.trim()] = v.replace(/!important/, "").trim()
  }
  return decl
}
const D = ".application.beneos-cloud-app.beneos-confirm"
const tokenAus = wert => aufloesen(/var\(--bc-[\w-]+\)/.exec(wert ?? "")?.[0])
const fenster = cssRegel(D)
gleich("der Fensterrand ist der kraeftige Rahmen der Palette", /solid\s+var\(--bc-border-strong\)/.test(fenster.border ?? ""), true)
gleich("die Fensterkante ist 0 oder 2px", fenster["border-radius"], "var(--bc-edge)")
gleich("die Fensterflaeche ist ein Beneos-Grund", Boolean(tokenAus(fenster.background)), true)
const knopf = cssRegel(`${D} .form-footer > button[data-action]`)
const ja = cssRegel(`${D} .form-footer > button[data-action="yes"]`)
const kKnopf = kontrast(tokenAus(knopf.border), tokenAus(knopf.background))
gleich(`Knopfrand gegen Knopfflaeche ${Number.isNaN(kKnopf) ? "unbestimmt" : kKnopf.toFixed(2)}:1 >= 3`, kKnopf >= 3, true)
const kJa = kontrast(tokenAus(ja.color), tokenAus(ja.background))
gleich(`Beschriftung der Hauptaktion auf Gold ${Number.isNaN(kJa) ? "unbestimmt" : kJa.toFixed(2)}:1 >= 4.5`, kJa >= 4.5, true)
/* Ein gesperrter Ja-Knopf darf nicht nach Hauptaktion aussehen: kein Gold, auch
   nicht im Hover, und der Zeiger sagt "nicht klickbar". */
for (const sel of [`${D} .form-footer > button:disabled`, `${D} .form-footer > button:disabled:hover`]) {
  const r = cssRegel(sel)
  gleich(`${sel.slice(D.length + 1)}: Flaeche ist ein Grund, kein Gold`, Boolean(tokenAus(r.background)) && !/--bc-accent\b/.test(r.background ?? ""), true)
  gleich(`${sel.slice(D.length + 1)}: Zeiger not-allowed`, r.cursor, "not-allowed")
}

ende()
