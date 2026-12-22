/**
 * install-vorhanden.mjs
 *
 * MO-159 N1 (tick-T-172): Ein Neuversuch nach einem haengengebliebenen Lauf
 * hat keinen Installationsvermerk und laedt deshalb alles neu, auch die
 * grossen Videos, die schon vollstaendig auf dem Server liegen. Hier steht,
 * wann eine solche Datei liegen bleiben darf.
 *
 * Die Sollgroesse kommt aus dem Manifest des Packs (get_manifest, Feld s,
 * unkomprimierte Bytes), die Istgroesse aus einer Kopfanfrage an den eigenen
 * Foundry-Server. Foundry komprimiert eine Kopfanfrage nie (compression
 * laesst HEAD aus), Content-Length ist dort also die Dateigroesse. Jede
 * Antwort, die das nicht sicher sagt, heisst "laden".
 *
 * Nur Dateien ab GROSSE_DATEI_BYTES: kleine Dateien sind billig, und bei
 * ihnen ist eine gleiche Groesse bei anderem Inhalt am ehesten moeglich.
 * Die Pruefsumme h aus dem Manifest wird nicht genutzt, sie verlangte, die
 * ganze lokale Datei in den Speicher des Browsers zu lesen.
 */
import { FORTSCHRITT_AB_BYTES } from "./install-fortschritt.mjs"

/** Dieselbe Schwelle wie die Fortschrittszeile aus F1: "grosse Datei". */
export const GROSSE_DATEI_BYTES = FORTSCHRITT_AB_BYTES

/**
 * Sollgroessen der grossen Dateien aus einem get_manifest-Manifest.
 * Ein fehlendes oder fremdes Manifest gibt eine leere Liste, dann wird alles
 * geladen.
 *
 * @param {object|null} manifest  {files:[{p, s, ...}]}
 * @returns {Map<string, number>} relPath -> Bytes
 */
export function groessenAusManifest(manifest) {
  const groessen = new Map()
  if (!Array.isArray(manifest?.files)) return groessen
  for (const f of manifest.files) {
    const s = Number(f?.s)
    if (typeof f?.p === "string" && Number.isSafeInteger(s) && s >= GROSSE_DATEI_BYTES) groessen.set(f.p, s)
  }
  return groessen
}

/**
 * Liegt die Datei laut Kopfantwort vollstaendig auf dem Server?
 *
 * @param {Response} antwort  Antwort auf HEAD an die eigene Datei
 * @param {number} soll       Bytes laut Manifest
 */
export function liegtGleich(antwort, soll) {
  if (!antwort?.ok) return false
  const kopf = (k) => antwort.headers?.get(k) ?? null
  if (kopf("content-encoding")) return false
  // Manche Hoster beantworten eine fehlende Datei mit einer HTML-Seite.
  if (/text\/html/i.test(kopf("content-type") || "")) return false
  const roh = kopf("content-length")
  if (roh === null || roh === "") return false
  return Number(roh) === soll
}
