/**
 * stream-dialog.mjs
 *
 * Gemeinsame Bausteine fuer die Rueckfragen des Streamteils im
 * Beneos-Bestaetigungsdialog (stre-T-868).
 *
 * DIE KLASSEN. Rahmen, Kopf und Knopfleiste kommen aus `.beneos-confirm` in
 * css/beneos-cloud.css, wie bei den Ordnerdialogen (stre-T-857). Die Liste
 * gleicht deren Konstante `BESTAETIGUNG`. `app` und `window-app` bleiben
 * vorerst darin: sie ziehen Foundrys V1-Regeln mit (feste Kopfhoehe, Formular
 * im hellen Thema), und ihr Wegfall braucht einen Bildvergleich, der ein
 * eigener Punkt ist (Analyse stre-T-868, Abschnitt 2).
 *
 * KEIN ICON NEBEN DER BESCHRIFTUNG. `DialogV2.confirm` und `prompt` setzen von
 * sich aus ein Icon vor Ja, Nein und OK (Foundry v13 dialog.mjs:317-341, V14
 * :348-372). Die Betreiberregel verbietet ein Icon neben einer Beschriftung
 * (Entscheid zu stre-T-857 vom 05.12.2026). `icon: ""` ueberschreibt die
 * Vorgabe; Foundry baut das `<i>` nur, wenn `icon` wahr ist.
 *
 * DER INHALT. `.beneos-confirm` nimmt dem Fensterinhalt jeden Abstand. Den
 * Abstand und die linksbuendigen Absaetze bringt `.beneos-stream-dialog`, als
 * Stil eingehaengt vor dem Oeffnen, wie `ensureStyle` der Ordnerdialoge.
 */

export const BESTAETIGUNG = ["dialog", "app", "window-app", "beneos-cloud-app", "beneos-confirm"]

/** Die Klasse fuer den Inhalt der Rueckfrage. */
export const INHALT = "beneos-stream-dialog"

/** Ein Knopf von `confirm` oder `prompt`, ohne Foundrys Icon. */
export function knopf(angaben = {}) {
  return { ...angaben, icon: "" }
}

const STIL_ID = "beneos-stream-dialog-stil"

/** Den Stil fuer `.beneos-stream-dialog` einmal je Seite einhaengen. */
export function dialogStil() {
  if (typeof document === "undefined" || document.getElementById(STIL_ID)) return
  const style = document.createElement("style")
  style.id = STIL_ID
  style.textContent = `
    .${INHALT} {
      padding: var(--bc-space-3) var(--bc-space-4);
      color: var(--bc-text);
      text-align: left;
      line-height: 1.5;
    }
    .${INHALT} p { margin: 0 0 var(--bc-space-2); }
    .${INHALT} p:last-child { margin-bottom: 0; }
  `
  document.head?.appendChild(style)
}
