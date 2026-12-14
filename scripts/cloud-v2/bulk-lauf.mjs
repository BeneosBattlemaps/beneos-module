/**
 * Installiert die Treffer einer Bulk-Installation des Cloud-Fensters
 * nacheinander. Jeder Import wird abgewartet, damit der Sperr- und
 * Entsperrzyklus des Kompendiums fertig ist, bevor der naechste beginnt
 * (Wave B-9-fix-47). Vor jedem Schluessel wird der Abbruch durch den Nutzer
 * geprueft (Stage 14); ein laufender Import bleibt dabei unteilbar.
 *
 * Aus #onBulkInstallClick und #installSelected (cloud-window-v2.mjs)
 * herausgezogen, damit der Lauf ohne Fenster pruefbar ist
 * (bindung-verloren.test.mjs). #installSelected kennt keinen Abbruch.
 *
 * MO-142: Verliert die Welt waehrend des Laufs ihre Anmeldung, bricht der
 * Lauf ab; jeder weitere Import scheiterte sonst einzeln. Eine Welt, die
 * schon vor dem Lauf nicht angemeldet war, laeuft wie bisher durch.
 *
 * @param {object}   p
 * @param {string[]} p.keys         Schluessel in Installationsreihenfolge
 * @param {"token"|"item"|"spell"} p.type
 * @param {object}   p.cloud        game.beneos.cloud
 * @param {object}   p.kontext      Erwerbskontext fuer die Importe
 * @param {() => boolean} p.abgebrochen  true, sobald der Nutzer abbricht
 * @param {(key: string) => void} p.beiStart  vor jedem Import
 * @param {() => void} p.beiTick    nach jedem Import
 */
export async function installiereNacheinander({ keys, type, cloud, kontext, abgebrochen, beiStart, beiTick }) {
  const warAngemeldet = !!cloud.isLoggedIn?.()
  for (const key of keys) {
    if (abgebrochen()) break
    if (warAngemeldet && !cloud.isLoggedIn?.()) break
    beiStart(key)
    if (type === "token") await cloud.importTokenFromCloud?.(key, undefined, false, kontext)
    else if (type === "item")  await cloud.importItemFromCloud?.(key, undefined, false, kontext)
    else if (type === "spell") await cloud.importSpellsFromCloud?.(key, undefined, false, kontext)
    beiTick()
  }
}
