/**
 * antwort-lage.mjs
 *
 * MO-140: liest eine Absage von foundry-manager.php am Feld `reason`, nicht am
 * Text. Seit clou-T-845, clou-T-853 und clou-T-858 nennt die Cloud den Grund
 * (foundry-manager.php fm_nutzer_fehlt und das published-Gate):
 *
 *   reason not_published  403, Asset ist ein Entwurf
 *   reason binding_lost   200, die Cloud kennt die Foundry-Kennung nicht mehr
 *   reason quarantined    200, die Bindung wurde serverseitig geloest; eine
 *                         neue Anmeldung hebt das auf, fuer das Modul also
 *                         dasselbe wie binding_lost
 *   reason device_key     200, die Bindung verlangt einen Geraeteschluessel und
 *                         die Anfrage hat keinen gueltigen (clou-T-206, code
 *                         device-key-*); Weg zurueck ist eine neue Anmeldung,
 *                         einen Schluessel liefert sie erst mit otpv=4
 *   reason temporary      503, die Pruefung der Kennung ist gescheitert; das
 *                         sagt nichts ueber die Bindung
 *
 * Fehlt `reason` (eine aeltere Serverantwort), gilt der alte Wortlaut:
 * "User not found" bzw. "Asset not published". So versteht das Modul auch
 * einen Server, der auf den alten Stand zurueckgeht. Ist ein `reason` da,
 * entscheidet nur er; ein unbekannter Wert ist eine gewoehnliche Absage.
 *
 * Genutzt ueber anmeldungUnbekannt (anmeldung-verloren.mjs) und
 * nichtVeroeffentlicht (nicht-veroeffentlicht.mjs) sowie direkt beim
 * Weltstart und in den Importen von beneos_cloud.js.
 */

/** @typedef {"ok"|"bindung"|"nicht_veroeffentlicht"|"voruebergehend"|"abgelehnt"} AntwortLage */

/**
 * @param {object|null|undefined} daten  die JSON-Antwort der Cloud
 * @param {number} [status]              HTTP-Status, wenn bekannt
 * @returns {AntwortLage}
 */
export function antwortLage(daten, status) {
  if (String(daten?.result || "").toUpperCase() === "OK") return "ok"
  const reason = String(daten?.reason || "")
  if (reason) {
    if (reason === "binding_lost" || reason === "quarantined" || reason === "device_key") return "bindung"
    if (reason === "not_published") return "nicht_veroeffentlicht"
    if (reason === "temporary") return "voruebergehend"
    return "abgelehnt"
  }
  const information = String(daten?.information || "")
  if (information.startsWith("User not found")) return "bindung"
  if (information === "Asset not published") return "nicht_veroeffentlicht"
  // Ein 5xx ohne Grund (Altserver, Proxy) ist ebenso voruebergehend.
  if (typeof status === "number" && status >= 500 && status < 600) return "voruebergehend"
  return "abgelehnt"
}
