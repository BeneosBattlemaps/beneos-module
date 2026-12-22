import { antwortLage } from "./antwort-lage.mjs"

/**
 * nicht-veroeffentlicht.mjs
 *
 * MO-133: Die Cloud verweigert ein Asset, dessen Spalte `published` auf 0
 * steht, mit 403 und `{result:"error", information:"Asset not published"}`
 * (foundry-manager.php get_token, get_item, get_spell, get_asset_pdf). Ein
 * `reason` fehlt dort bis clou-T-845; danach kommt `reason: "not_published"`.
 * Beide Formen werden erkannt, damit der Wechsel auf dem Server ohne
 * Modul-Update greift. T-845 ist live; seit MO-140 entscheidet `reason`, der
 * Textvergleich gilt nur noch fuer eine Antwort ohne `reason`.
 *
 * Genutzt von _beneosRefusalMessage (Token, Item, Spell) und vom PDF-Abruf
 * im Codex, damit alle vier Wege denselben Kundentext zeigen.
 */
export function nichtVeroeffentlicht(daten) {
  // MO-140: reason zuerst, der Wortlaut nur ohne reason (antwort-lage.mjs).
  return antwortLage(daten) === "nicht_veroeffentlicht"
}
