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

const { gleich, abschnitt, ende } = pruefstand("stream-offline-vorschau-stil, Kontrast der Ordnervorschau")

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

ende()
