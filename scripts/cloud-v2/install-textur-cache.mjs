/**
 * Ersetzte Quelldateien aus Foundrys Textur-Cache werfen (MO-103 Ziel 2, Weg 2B).
 *
 * WARUM
 *
 * Eine Installation, die eine Karte ersetzt, schreibt die neue Datei unter
 * denselben Pfad. Der Browser holt sie danach richtig: Foundry liefert die
 * Datenwurzel mit `Cache-Control: no-store` und ETag aus (gemessen am
 * 03.12.2026 auf 13.351). Die Leinwand aber fragt gar nicht nach. Foundry haelt
 * jede geladene Textur in `PIXI.Assets.cache`, unter dem Pfad aus dem Dokument
 * und unter der absoluten Adresse, und zeichnet die alte, bis die Seite neu
 * geladen wird. Ein Kunde, der nach dem Update seine Karte oeffnet, sieht also
 * weiter die alte und haelt das Update fuer kaputt.
 *
 * Betreiberentscheid vom 03.12.2026: kein `?v=` am Szenenpfad, denn den lesen
 * sechs Stellen als Dateipfad. Stattdessen wirft der Installer nach einem Lauf
 * genau die Pfade, die er geschrieben hat, und nur im eigenen Client.
 *
 * Rein bis auf die uebergebenen Objekte, damit der Satz
 * `install-textur-cache.test.mjs` es ohne Foundry misst.
 */

/**
 * Die Schreibweisen, unter denen ein Pfad im Cache stehen kann: wie im Dokument,
 * URI-kodiert (ein Pfad mit Leerzeichen) und absolut. `PIXI.Assets.unload` mit
 * einer davon entfernt die anderen mit (gemessen am 03.12.2026), geprueft wird
 * trotzdem jede, weil nicht jede Fassung beide fuehrt.
 */
function formenVon(pfad, herkunft) {
  const formen = [pfad]
  const kodiert = encodeURI(pfad)
  if (kodiert !== pfad) formen.push(kodiert)
  try { formen.push(new URL(kodiert, herkunft).href) } catch (_) { /* ohne Herkunft nur die relativen */ }
  return formen
}

/**
 * Wirft die Texturen dieser Pfade aus dem Cache.
 *
 * @param {string[]} pfade        Die Pfade, die der Lauf geschrieben hat.
 * @param {object}   umgebung
 * @param {object}   umgebung.assets    `PIXI.Assets` (cache.has, unload).
 * @param {string}   umgebung.herkunft  Die Basis fuer die absolute Form, `document.baseURI`.
 * @returns {Promise<string[]>} Die Pfade, deren Textur wirklich im Cache lag und
 *   jetzt geworfen ist. Was nicht im Cache lag, zeigt auch keine Leinwand.
 */
export async function wirfAusTexturCache(pfade, { assets, herkunft } = {}) {
  if (!assets?.cache?.has || typeof assets.unload !== "function") return []
  const geworfen = []
  for (const pfad of new Set((pfade || []).filter((p) => typeof p === "string" && p))) {
    const formen = formenVon(pfad, herkunft)
    let getroffen = false
    try {
      for (const form of formen) {
        if (!assets.cache.has(form)) continue
        await assets.unload(form)
        getroffen = true
      }
    } catch (_) {
      // Ein Pfad, der sich nicht werfen laesst, darf die uebrigen nicht
      // aufhalten. Er zeigt dann bis zum Neuladen die alte Fassung, wie vorher.
      getroffen = false
    }
    if (getroffen) geworfen.push(pfad)
  }
  return geworfen
}

/**
 * Gibt die Leinwand frei, bevor ihre Texturen geworfen werden.
 *
 * `PIXI.Assets.unload` zerstoert die Textur. Zeigt die Leinwand sie gerade, haelt
 * ihr Netz danach eine Textur ohne Quelle, und Foundrys Abbau beim naechsten
 * Zeichnen bricht daran ab (gemessen am 03.12.2026 auf 13.351 in der
 * Wegwerf-Instanz: "Cannot read properties of null (reading 'source')" im
 * TilesLayer, danach "reading 'pause'" beim Hintergrund, die Leinwand bleibt
 * leer). Darum zuerst eine leere Leinwand zeichnen, die alles sauber abbaut,
 * und erst danach werfen. Gezeigt wird die Szene wieder mit `zeigeWieder`.
 *
 * @param {string[]} pfade
 * @param {object}   umgebung
 * @param {object}   umgebung.leinwand  Foundrys `canvas` (ready, scene, draw).
 * @param {string}   umgebung.herkunft
 * @returns {Promise<string|null>} Die Kennung der freigegebenen Szene, sonst null.
 */
export async function leinwandFreigeben(pfade, { leinwand, herkunft } = {}) {
  const szene = leinwand?.ready ? leinwand.scene : null
  if (!szene || !szeneNutzt(szene.toObject?.() ?? szene, pfade, herkunft)) return null
  await leinwand.draw(null)
  return szene.id ?? null
}

/**
 * Zeigt die freigegebene Szene wieder, als frisch gewaehlte Ansicht.
 *
 * `Scene#view` statt `canvas.draw`: die leere Leinwand hat die Ansicht der
 * Szene abgemeldet, und nur `view` meldet sie fuer Navigation und Szenenliste
 * wieder an. Die Szene wird neu nachgeschlagen, weil der Import sie unter
 * derselben Kennung ersetzt haben kann. Gibt es sie nicht mehr, bleibt die
 * Leinwand leer, wie nach dem Loeschen einer angezeigten Szene.
 *
 * @returns {Promise<boolean>} Ob eine Szene wieder gezeigt wurde.
 */
export async function zeigeWieder(szenenId, { szenen } = {}) {
  const szene = szenenId ? szenen?.get?.(szenenId) : null
  if (!szene) return false
  await szene.view()
  return true
}

/**
 * Zeigt diese Szene einen der Pfade?
 *
 * Verglichen wird jeder Zeichenkettenwert des Dokuments als ganzer Pfad (ohne
 * Abfrageteil), nicht als Teilstring: ein Szenenname, der zufaellig einen
 * Dateinamen enthaelt, loest kein Neuzeichnen aus.
 *
 * @param {object}   szene     Die Quelle der Szene (`scene.toObject()`).
 * @param {string[]} pfade
 * @param {string}   herkunft
 */
export function szeneNutzt(szene, pfade, herkunft) {
  if (!szene || !pfade?.length) return false
  const gesucht = new Set()
  for (const p of pfade) for (const f of formenVon(p, herkunft)) gesucht.add(f)
  const offen = [szene]
  while (offen.length) {
    const wert = offen.pop()
    if (typeof wert === "string") {
      if (gesucht.has(wert.split("?")[0])) return true
    } else if (wert && typeof wert === "object") {
      for (const kind of Object.values(wert)) offen.push(kind)
    }
  }
  return false
}
