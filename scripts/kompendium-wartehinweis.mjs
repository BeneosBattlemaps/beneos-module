import { dialogeNachVorn } from "./kompendium-riegel.mjs"

/**
 * Der Hinweis an den Kunden, wenn ein Schreibweg hinter einem laufenden
 * Auftrag der Kompendium-Kette warten muss (stre-T-485). Getrennt vom Riegel,
 * weil `scripts/kompendium-riegel.mjs` keine Foundry-Globale nennt, damit der
 * Bench es ohne Foundry fahren kann.
 *
 * Gerufen ueber `inDerKette(job, { beimWarten: wartehinweis })`. Der Riegel
 * kennt die Art des laufenden Auftrags nicht (Installation, Entfernen,
 * Startpruefung, Nachzug), also nennt der Text keine. Steht der laufende
 * Auftrag in einem Dialog, der auf den Kunden wartet, sagt der Hinweis das,
 * denn dann wartet der Kunde in Wahrheit auf sich selbst.
 */
export function wartehinweis({ dialogOffen } = {}) {
  if (dialogOffen) dialogeNachVorn()
  const schluessel = dialogOffen
    ? "BENEOS.Cloud.Notification.WaitingForDialog"
    : "BENEOS.Cloud.Notification.WaitingForTask"
  ui.notifications?.info?.(game.i18n.localize(schluessel))
}

/**
 * Der Hinweis fuer Installationen (stre-T-685). Ohne offenen Dialog bleibt er
 * still, denn in der Sammelinstallation wartet jeder Eintrag regulaer hinter
 * dem vorigen. Mit offenem Dialog holt er ihn bei jedem Klick nach vorn, der
 * Text kommt aber nur einmal je Dialog, auch wenn eine Sammelinstallation
 * viele Eintraege dahinter einreiht.
 */
export function installWartehinweis({ dialogOffen } = {}) {
  if (!dialogOffen) return
  if (dialogeNachVorn() > 0) {
    ui.notifications?.info?.(game.i18n.localize("BENEOS.Cloud.Notification.WaitingForDialog"))
  }
}

/**
 * Ein Hinweis je Kundenvorgang. Ein Vorgang aus mehreren Kettenaufrufen
 * (Entfernen: Kreatur und Journal; Nachzug: eine Familie je Kompendium)
 * reicht denselben Geber an jeden Aufruf weiter und zeigt hoechstens einen.
 */
export function einmalHinweis(zeige = wartehinweis) {
  let gezeigt = false
  return (info) => {
    if (gezeigt) return
    gezeigt = true
    zeige(info)
  }
}
