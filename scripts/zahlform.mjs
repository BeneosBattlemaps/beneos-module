/**
 * zahlform.mjs: welche der drei Formen eines Satzes mit Zahl gilt.
 *
 * "eins" bei genau 1, "wenige" wo die Sprache nach Intl.PluralRules (CLDR) die
 * Kategorie "few" hat, sonst "viele". "few" haben unter den Modulsprachen pl,
 * cs und ru bei 2 bis 4, pl und ru auch bei 22 bis 24. Sie beugen dort anders
 * als nach 5: "3 kopie", aber "5 kopii".
 *
 * "eins" haengt an n === 1 und nicht an der Kategorie "one", weil die
 * Einzahltexte die Zahl 1 meinen; ru 21 bleibt deshalb "viele". Eine
 * unbekannte Sprache ergibt "viele".
 *
 * Ohne Importe, damit beneos_cloud.js (Update-Dialog, stre-T-872) und der
 * Ordnerdialog in stream-scene-ui.mjs (stre-T-871) dieselbe Regel nutzen,
 * ohne dass die Cloud die Stream-Module mitlaedt.
 */
export function zahlform(n, sprache = globalThis.game?.i18n?.lang) {
  if (n === 1) return "eins"
  try { return new Intl.PluralRules(sprache || "en").select(n) === "few" ? "wenige" : "viele" }
  catch (_) { return "viele" }
}
