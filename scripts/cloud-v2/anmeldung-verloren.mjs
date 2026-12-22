import { antwortLage } from "./antwort-lage.mjs"

/**
 * Entscheidet, ob und wie eine Welt dem GM meldet, dass Beneos Cloud ihre
 * Foundry-Kennung nicht mehr kennt (MO-046).
 *
 * WOFUER
 *
 * Die Cloud behaelt je Konto nur die 15 neuesten Foundry-Bindungen und kann
 * eine Bindung auch serverseitig loesen. Antwortet check=1 dann mit "nicht
 * gefunden", ist die Welt abgemeldet. Bis MO-046 erfuhr das nur, wer vorher
 * Patreon-Zugang gespeichert hatte, denn diese Flags dienten zugleich als
 * Merker "schon gemeldet". Ein GM ohne Patreon fand die Welt still abgemeldet,
 * auch fuer Gekauftes.
 *
 * Jetzt merkt sich die Welt die Kennung, fuer die sie gemeldet hat. Wer vorher
 * Zugang hatte, liest weiter, dass der gespeicherte Zugang geloescht wurde;
 * alle anderen bekommen einen Hinweis ohne Patreon-Bezug. Ein erfolgreicher
 * Check, die eigene Anmeldung und das Abmelden leeren den Merker, damit ein
 * spaeterer Verlust wieder gemeldet wird.
 *
 * GRENZE
 *
 * Der Merker gilt je Welt. Den Hinweis sieht der GM, der nach dem Verlust
 * zuerst laedt; ein zweiter GM nicht.
 */

/**
 * @param {object} p
 * @param {boolean} p.hatteZugang                vorher Patreon-Zugang gespeichert
 * @param {string|null|undefined} p.foundryId    Kennung dieser Welt
 * @param {string|null|undefined} p.gemeldetFuer Kennung, fuer die schon gemeldet wurde
 * @returns {{ hinweis: "patron"|"ohne"|null, merken: string|null }}
 */
export function anmeldungVerloren({ hatteZugang, foundryId, gemeldetFuer }) {
  if (!foundryId) return { hinweis: null, merken: null }
  if (hatteZugang) return { hinweis: "patron", merken: foundryId }
  if (gemeldetFuer === foundryId) return { hinweis: null, merken: null }
  return { hinweis: "ohne", merken: foundryId }
}

/**
 * Ob eine beantwortete Anfrage sagt, dass die Cloud diese Foundry-Kennung
 * nicht kennt (MO-142). check=1 antwortet "User not found in Beneos Cloud",
 * get_content, get_token, get_item und get_spell "User not found"
 * (foundry-manager.php). Eine solche Antwort allein entzieht noch nichts: das
 * Modul fragt dann frisch mit check=1 nach (BeneosCloud.bindungPruefen).
 *
 * MO-140: seit clou-T-853/T-858 entscheidet `reason` (binding_lost, quarantined
 * oder device_key); ein Fehler beim Pruefen kommt als 503 mit reason temporary
 * und zaehlt nicht. Der Wortlaut gilt nur noch, wenn `reason` fehlt (antwort-lage.mjs).
 *
 * @param {object|null|undefined} daten  die JSON-Antwort der Cloud
 * @returns {boolean}
 */
export function anmeldungUnbekannt(daten) {
  return antwortLage(daten) === "bindung"
}
