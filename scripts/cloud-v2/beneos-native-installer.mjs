/**
 * Beneos Native Battlemap Installer (in-house, no scene-packer/moulinette).
 *
 * Engine that owns the entire download + import pipeline. Drives a
 * BeneosBattlemapInstallProgress window for the user-facing UI and opens a
 * BeneosInstallReport dialog when anything fails.
 *
 * Pipeline:
 *   1. get_packinfo: list of every file in the pack with signed URLs (2h TTL)
 *   2. Pre-flight: probe-write into beneos_assets/cloud/battlemaps/ so a host
 *      that blocks writes fails fast with a clear message (not 195 errors)
 *   3. Asset download: every "data/assets/<path>" file is fetched and uploaded
 *      to beneos_assets/cloud/battlemaps/<path> (Forge: forgevtt source)
 *   4. Document create: parse "data/<Type>.json", call <Type>.createDocuments()
 *      in Foundry order (Folders, Scene, Actor, JournalEntry, Item, Macro,
 *      Playlist, Cards, RollTable), relocating asset refs into the cloud namespace
 *   5. Verify + auto-repair: HEAD-check every written asset, re-fetch misses
 *
 * Robustness (extraordinary-robustness brief): every network transfer goes
 * through #fetchAsset (inactivity-timeout + exponential backoff + signed-URL
 * refresh on 403) and #safeUpload (catches throws AND silent no-path failures,
 * which is also the Forge success signal). Failures are classified
 * (permission/quota/timeout/network/signature/notfound/server/verify) and surfaced in
 * a transparent report instead of a silent miss.
 */

import { BeneosInstallState, BeneosPreInstallDialog, beneosLogModuleInstall } from "./beneos-install-state.mjs"
import { packNeedsV14Migration, migrateSceneForV14, migrateActorForV14 } from "./beneos-v14-scene-migration.mjs"
import { zuInstallierendeSchluessel } from "../creature-installer/alternativen.mjs"
import { tokenUpdatesAufteilen } from "./token-delta.mjs"
import { routeAdresse } from "../beneos-asset-watcher.js"
import { frischeUrteil, packStand, vermerkStand } from "./install-frische.mjs"
import { leinwandFreigeben, wirfAusTexturCache, zeigeWieder } from "./install-textur-cache.mjs"
import { Bahnsteuerung, runPool, retryAfterMs, entscheide429, reparaturKandidaten } from "./transfer-drossel.mjs"
import { PACK_SOURCE_PREFIX, CLOUD_INSTALL_PREFIX, stripLeadSlash, toCloudAssetPath, installZiel } from "./install-ziel.mjs"
import { mitFrist, fristNachGroesse, FRIST_FEHLER } from "./install-frist.mjs"
import { GrosseDateien, anzeigeName } from "./install-fortschritt.mjs"
import { groessenAusManifest, liegtGleich } from "./install-vorhanden.mjs"

// ---- Transfer config -------------------------------------------------------
const FETCH_MAX_ATTEMPTS  = 3            // transient retries per asset
const FETCH_BACKOFF_MS    = [500, 1500, 4000]
const FETCH_INACTIVITY_MS = 30000       // abort if no bytes received for 30s
const FETCH_INACTIVITY_CHECK_MS = 5000  // how often the single inactivity watcher polls
const FETCH_TOTAL_MS      = 300000      // floor for the per-attempt safety cap (5 min)
const FETCH_HEADER_MS     = 60000       // budget until the response headers arrive
const FETCH_TOTAL_MAX_MS  = 1800000     // ceiling for the per-attempt safety cap (30 min)
const FETCH_MIN_RATE_BPS  = 5 * 1024    // slowest line we still wait out (5 KB/s)
// MO-159: budget for one scene preview (render or shrink). Measured 23 to 505 ms
// for a shrink; a render that takes a minute is stuck, not slow.
const SZENEN_FRIST_MS     = 60000
// Langsamste Leitung, auf die ein Upload wartet: der Deckel waechst damit mit
// der Dateigroesse, sonst wuerde ein langsamer, aber laufender Upload beendet.
const UPLOAD_MIN_RATE_BPS = 64 * 1024
const MANIFEST_MAX_REFRESH = 2          // signed-URL refreshes per install
const DOWNLOAD_CONCURRENCY = 6          // parallel asset transfers (moderate: gentle on the shared-hosting origin)
// Adaptive concurrency: six lanes split a thin pipe into six trickles, which
// keeps every single connection open for minutes and makes large files far more
// likely to die mid-body. We only ever reduce, never raise, so a healthy line
// behaves exactly as before.
const ADAPTIVE_MIN_BYTES  = 4 * 1024 * 1024  // judge throughput only after this much moved
const ADAPTIVE_SAMPLE_MIN = 512 * 1024       // ignore transfers this small: latency, not bandwidth, dominates them
const ADAPTIVE_SLOW_BPS   = 80 * 1024        // below this PER-LANE rate, thin the pool
const ADAPTIVE_MIN_LANES  = 2                // floor: never serialize a healthy install
// Uninstall stubs: Foundry exposes no file-delete API to modules, so the
// uninstaller reclaims disk space by overwriting assets with a 1-byte file.
// Anything this small is a stub (or a corpse), never a real asset.
export const STUB_MAX_BYTES = 8
// Size of the pre-flight body probe. Above nginx's 1 MB default so a proxy
// that would refuse every asset is caught before the first download, and small
// enough that paying it once per install is not felt.
const PREFLIGHT_SIZE_PROBE_BYTES = 2 * 1024 * 1024
// How often a single run may ask the server about its request-size ceiling.
// The answer is a server setting, so it does not change between assets; a
// second ask only repeats what the first already returned.
const MAX_SIZE_PROBES = 2
// Ceiling on waiting for The Forge's own API. It answers in well under a
// second in practice; this only exists so a stalled answer cannot hold a
// transfer lane open for the rest of the run.
const FORGE_STATUS_TIMEOUT_MS = 10000
// Content types a CDN compresses in transit. For these, Content-Length carries
// the ENCODED size while the body reader yields DECODED bytes, so the two must
// never be compared. Content-Encoding would state this outright, but it is not
// a CORS-safelisted response header: cross-origin it reads as empty even when
// the server compresses. Content-Type is safelisted, and it is also what
// decides whether a CDN compresses at all, so it is the only honest signal we
// have. Binary assets (webm/webp/ogg) are already compressed and pass through
// untouched, which is exactly where the size arithmetic stays trustworthy.
const COMPRESSIBLE_TYPE = /^(?:text\/|application\/(?:json|javascript|x-javascript|xml)|image\/svg\+xml)/i

// Failure categories. Kept as plain strings so the report module can map them
// to headlines/guidance without importing this module (avoids a load cycle).
export const INSTALL_ERROR = {
  PERMISSION: "permission",
  QUOTA:      "quota",
  TIMEOUT:    "timeout",
  NETWORK:    "network",
  SIGNATURE:  "signature",
  NOTFOUND:   "notfound",
  SERVER:     "server",
  // The user's own delivery chain refused the upload because of its SIZE, not
  // its content: a reverse proxy in front of Foundry answers HTTP 413. nginx
  // ships with client_max_body_size 1m, and a Cloudflare proxy or tunnel on
  // Free/Pro caps request bodies at 100 MB. The Foundry server itself never
  // sends this. Kept apart from PERMISSION because the fix is a different
  // config file, and apart from UNKNOWN because it is the one host failure we
  // can name exactly. Not retryable: the same bytes are refused every time.
  TOOLARGE:   "toolarge",
  // Download and upload both reported success, but reading the file back from
  // the data store afterwards fails. Never produced by classifyTransferError:
  // it is the verify pass telling us the transfer layer was lied to. Real
  // causes are third-party upload converters and hosts that refuse to serve
  // .svg as an image, so it must not be filed under UNKNOWN.
  VERIFY:     "verify",
  // The customer's own Foundry client can no longer read data it already holds
  // (Chrome's NotReadableError). Most customers run the Foundry desktop app,
  // which is Electron and therefore Chromium: it behaves like a browser here.
  // Large downloads are kept on disk by the client, and when that disk runs full or the temporary copy is lost, every
  // later read fails. Nothing on the server or in the pack is wrong, so the
  // advice is about the customer's computer. SR-2026-0012: 57 files went
  // through, then 121 failed as "unknown" and the report said retry.
  LOCALREAD:  "localread",
  UNKNOWN:    "unknown",
}

/** Carries a classified category + optional HTTP status through the transfer layer. */
/*
 * DER FRISCHE KATALOG FUER DEN FRISCHEVERGLEICH (MO-103).
 *
 * Nur der Rueckfall braucht ihn, wenn die packInfo kein v traegt; im Streaming
 * ist das der Normalfall. Drei Dinge, damit er die Installation nicht aufhaelt:
 *
 * - Frist. `listReleases` ruft fetch ohne Zeitgrenze. Haengt die Cloud-API,
 *   stuende der Lauf vor dem Dialog bei "Loading manifest", bis der Browser
 *   aufgibt. Nach KATALOG_FRIST_MS gilt der Abruf als gescheitert, und der
 *   Lauf laedt, statt zu warten.
 * - Merker. Ein Buendel mit neun Releases holte sonst neunmal den ganzen
 *   Katalog (gemessen 1,1 bis 2,1 s und 170 KB je Abruf). Ein Abruf, der
 *   juenger als KATALOG_MERKER_MS ist, gilt fuer alle.
 * - Der Manager wird bei Bedarf angelegt (`ensureBeneosScenePacker`), wie an
 *   den anderen Stellen. Wer sich nach dem Weltstart anmeldet, hat sonst keinen.
 */
const KATALOG_FRIST_MS  = 8000
const KATALOG_MERKER_MS = 60000
let _katalogMerker = null   // { zeit, liste: Promise<Array> }

async function frischerKatalog() {
  if (_katalogMerker && Date.now() - _katalogMerker.zeit < KATALOG_MERKER_MS) return _katalogMerker.liste
  const mgr = window.BeneosScenePacker || await window.ensureBeneosScenePacker?.()
  if (!mgr?.listReleases) throw new Error("scene packer unavailable")
  let uhr = null
  const frist = new Promise((_, nein) => { uhr = setTimeout(() => nein(new Error("catalog timeout")), KATALOG_FRIST_MS) })
  const liste = Promise.race([mgr.listReleases({ refresh: true }), frist]).finally(() => clearTimeout(uhr))
  const merker = { zeit: Date.now(), liste }
  _katalogMerker = merker
  // Ein gescheiterter Abruf wird nicht gemerkt; der naechste Lauf versucht es neu.
  liste.catch(() => { if (_katalogMerker === merker) _katalogMerker = null })
  return liste
}

class TransferError extends Error {
  constructor(message, category, status = null) {
    super(message)
    this.name = "TransferError"
    this.category = category
    this.status = status
  }
}

/** Map an error + optional HTTP status to a failure category. */
export function classifyTransferError(err, status = null) {
  const msg = String(err?.message || err || "").toLowerCase()
  // First, because no status can explain it: the bytes never left the browser.
  // The name survives where the DOMException itself reaches us; the text is
  // Chrome's wording for the same error and catches it where only the message
  // was kept.
  if (err?.name === "NotReadableError" || /could not be read, typically due to permission problems/.test(msg)) return INSTALL_ERROR.LOCALREAD
  // Ahead of every status test on purpose. A proxy that refuses a body for its
  // size does not always say 413: some answer 400, some 500, and only the page
  // body names the cause. Behind the status tests, such a 500 would be read as
  // a temporary server fault and retried forever against a limit that never
  // moves. The wordings are the ones nginx, Apache, Caddy and Cloudflare
  // actually emit, including nginx's "client intended to send too large body".
  // "above acceptable limits" is The Forge's own wording, measured against
  // their assets/create endpoint on 2026-09-09. Their FilePicker swallows the
  // text before we see it, so this only fires where an error text does reach
  // us; it costs one alternative and removes a whole class of blind spot.
  if (/entity too large|content too large|payload too large|too large body|request body too large|body exceeded|above acceptable limits/.test(msg)) return INSTALL_ERROR.TOOLARGE
  if (status === 413) return INSTALL_ERROR.TOOLARGE
  if (status === 404) return INSTALL_ERROR.NOTFOUND
  if (status === 401 || status === 403) return INSTALL_ERROR.SIGNATURE
  if (status === 429) return INSTALL_ERROR.SERVER
  if (typeof status === "number" && status >= 500) return INSTALL_ERROR.SERVER
  // Ein fehlendes Paket erreicht uns nicht als 404. `sp_fail()` in
  // api-scenepacker.php antwortet mit HTTP 200 und schreibt den Fehler in den
  // Rumpf, und `getPackInfo()` in beneos-scenepacker.js liest den Statuscode
  // ueberhaupt nicht: es parst die Antwort, wirft `new Error(data.message)`,
  // und dieser Error traegt kein `status`. Die Statuszeile oben kann den Fall
  // also nie sehen, egal was der Server sendet.
  //
  // Am 30.08.2026 kostete das die einzige Kategorie mit hartem Alarm. Ein Kunde
  // bekam bei 77 verschiedenen Battlemaps in acht Sekunden "Package not found";
  // alle 77 wurden als `unknown` gemeldet, und die Grenze fuer `notfound` (drei,
  // bei Grundlinie null) blieb bei null stehen. Der Melder schlug erst ueber den
  // Mengenfaktor an, zwei Tage spaeter und ohne die Ursache zu nennen.
  //
  // Am 01.09.2026 in `analytics_events` nachgezaehlt: 78 solcher Meldungen in
  // sieben Tagen, 77 davon in einer einzigen Welt in acht Sekunden, alle unter
  // `unknown`.
  //
  // Der Unterstrich fehlt im Muster mit Absicht. Chromiums Netzfehler heissen
  // `ERR_FILE_NOT_FOUND` und `ERR_NAME_NOT_RESOLVED`, also `not_found` mit
  // Unterstrich; sie sollen weiter unten `network` bleiben und tun das auch.
  if (/not found|notfound|no such file|enoent/.test(msg))                          return INSTALL_ERROR.NOTFOUND
  if (/permission|forbidden|not allowed|eacces|read-?only|erofs|denied/.test(msg)) return INSTALL_ERROR.PERMISSION
  if (/quota|enospc|no space|disk full|insufficient storage|\b507\b/.test(msg))    return INSTALL_ERROR.QUOTA
  if (/abort|timed out|timeout/.test(msg))                                         return INSTALL_ERROR.TIMEOUT
  if (/network|failed to fetch|networkerror|err_|load failed|connection/.test(msg)) return INSTALL_ERROR.NETWORK
  return INSTALL_ERROR.UNKNOWN
}

/**
 * English fallbacks for the pre-flight abort message, keyed by failure
 * category. The i18n keys BENEOS.Cloud.Install.PreflightFailed.<category> take
 * precedence, but none of them exists in any of the 13 language files, so until
 * they do this table IS the message the customer reads. Before it, every one of
 * the eight causes produced the same "check write permissions" line, which
 * points in the wrong direction for seven of them.
 */
const PREFLIGHT_MESSAGE_FALLBACK = {
  permission: "Your server refused to let Foundry write files. Check folder permissions and read-only mounts (on The Forge: your Assets settings).",
  toolarge:   "A proxy in front of your Foundry server rejects uploads over a size limit (HTTP 413), so no battlemap could be written. This is a setting of your own reverse proxy. In nginx or Nginx Proxy Manager set 'client_max_body_size 0;' for the Foundry site and reload nginx.",
  quota:      "Your server has no free storage left. Free up disk space or raise your hosting quota, then try again.",
  timeout:    "Your server did not answer the write test in time. Try again in a moment.",
  network:    "The connection to your Foundry server dropped during the write test. Check your connection and try again.",
  signature:  "Your server rejected the write as unauthorised. Log out and back in, then try again.",
  notfound:   "The target folder for Beneos assets could not be created on your server.",
  server:     "Your Foundry server returned an error during the write test. Check its console log.",
  unknown:    "Beneos Cloud could not write files to this server. Check write permissions or hosting policy.",
}

/**
 * Shorten an error response body to something a log line and the copied report
 * can carry. Proxies answer with a full HTML page, so tags are dropped and the
 * result is capped: we only ever want the sentence that names the cause
 * ("client intended to send too large body", "Request Entity Too Large").
 */
function errorBodyExcerpt(text) {
  return String(text || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 160)
}

/**
 * A pathless answer from FilePicker.upload, told apart by its shape. Foundry
 * has three distinct exits and they mean three different things, but all three
 * used to arrive here as the single sentence "upload returned no path".
 *
 *   false      the host answered with {error}. Foundry showed that text as a
 *              red notification and then discarded it, so the cause is on the
 *              customer's screen and never in our hands. The Forge's own
 *              FilePicker takes this exit for EVERY failure (measured
 *              2026-09-09 against forgevtt-module.js), and it ignores
 *              options.notify while doing so.
 *   undefined  HTTP 200, valid JSON, no path and no error.
 *   {}         response.json() threw, so a proxy answered with an HTML page.
 *
 * The wording for `undefined` is deliberately unchanged: it is the sentence
 * customers have been quoting to us in reports.
 */
/**
 * Why this says bytes and not MB: the two numbers can be one byte apart, and
 * that is not a corner case here, it is THE case. Rounded to MB, a file of
 * `limit + 1` produces "250 MB is over the 250 MB limit", which reads as a bug
 * in our code rather than a limit in the plan. The MB figure stays as an aside
 * for readability, taken from the limit alone, where rounding cannot lie.
 *
 * Pure on purpose: the bench measures the wording, not just the category.
 */
export function forgeSizeRefusalMessage(bytes, limit) {
  return `upload refused: ${bytes} bytes is over this Forge plan's per-file limit of ${limit} bytes (about ${Math.round(limit / (1024 * 1024))} MB)`
}

/**
 * Category of a whole document group that could not be read. The transfer
 * layer's own category wins. A NotReadableError from blob.text() carries none
 * of ours, and it is the one uncategorised cause we can name (SR-2026-0012:
 * all four groups failed with Chrome's text). Everything else stays UNKNOWN,
 * on purpose not the full classifier: a broken JSON file or any other text
 * must not be renamed into a transfer cause it never had.
 */
export function docFailureCategory(err) {
  if (err?.category) return err.category
  return classifyTransferError(err, null) === INSTALL_ERROR.LOCALREAD ? INSTALL_ERROR.LOCALREAD : INSTALL_ERROR.UNKNOWN
}

export function uploadFailureMessage(result) {
  if (result === false) return "upload refused by host (the reason is in Foundry's notifications and console)"
  if (result === undefined || result === null) return "upload returned no path"
  return "upload response could not be read"
}

// Install namespaces (PACK_SOURCE_PREFIX, CLOUD_INSTALL_PREFIX,
// PACKAGED_INSTALL_PREFIX) and the per-entry install target live in
// install-ziel.mjs, shared by #classifyPack and #doRefreshManifest (MO-011).

/**
 * Map a single asset-reference string to where the file was actually installed:
 *  1. beneos_assets/beneos_battlemaps/ -> beneos_assets/cloud/battlemaps/ (prefix swap)
 *  2. any non-beneos path that was bundled+relocated -> its packaged target,
 *     via an EXACT lookup in `remap` (keyed by the decoded, slash-stripped path).
 *  3. either result -> its converted filename via `uploadRemap`, when a
 *     third-party upload converter (e.g. Media Optimizer turning .svg into
 *     .webp) wrote the file under a different name than we sent.
 * The exact lookups mean only strings whose file was packed get rewritten:
 * non-asset strings (journal HTML, flags) and the separate token/spell/item
 * refs under beneos_assets/ are never touched.
 */
function remapAssetString(s, remap, uploadRemap) {
  // Empty strings are never asset refs. Guard hard so a bogus remap entry
  // keyed "" (e.g. from a ZIP directory entry) can never rewrite empty fields.
  if (typeof s !== "string" || s === "") return s
  const swapped = toCloudAssetPath(s)
  if (swapped !== s) {
    const converted = (uploadRemap && uploadRemap.size) ? uploadRemap.get(stripLeadSlash(swapped)) : null
    if (!converted) return swapped
    return swapped.startsWith("/") ? "/" + converted : converted
  }
  if (remap && remap.size) {
    let key = stripLeadSlash(s)
    try { key = stripLeadSlash(decodeURIComponent(s)) } catch (_) { /* keep raw key */ }
    let target = remap.get(key)
    if (target) {
      if (uploadRemap && uploadRemap.size) target = uploadRemap.get(target) || target
      return s.startsWith("/") ? "/" + target : target
    }
  }
  return s
}

/**
 * Deep-walk a parsed document and relocate every bundled asset reference to its
 * installed location (battlemaps namespace + the packaged namespace via `remap`).
 * Mutates in place. Scoped so tokens/spells/items refs under beneos_assets/ and
 * non-asset strings stay untouched.
 */
function rewriteDocAssetPaths(value, remap, uploadRemap) {
  if (typeof value === "string") return remapAssetString(value, remap, uploadRemap)
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) value[i] = rewriteDocAssetPaths(value[i], remap, uploadRemap)
    return value
  }
  if (value && typeof value === "object") {
    for (const k of Object.keys(value)) value[k] = rewriteDocAssetPaths(value[k], remap, uploadRemap)
    return value
  }
  return value
}

/**
 * Die eingebetteten Sammlungen einer Szene, als Feldname im Pack-JSON auf den
 * Foundry-Dokumentnamen.
 *
 * WIRD ZUR LAUFZEIT VON FOUNDRY ERFRAGT, nicht hier festgeschrieben. Eine fest
 * verdrahtete Tabelle ist je Foundry-Generation anders falsch: V14 fuehrt
 * `levels` zusaetzlich und kennt `templates` nicht mehr. Eine fehlende Zeile
 * waere beim schonenden Update unsichtbar, es wuerde also weder Beneos-Inhalt
 * aktualisiert noch Kundeninhalt geschuetzt, und eine ueberzaehlige Zeile wirft
 * beim Schreiben. `Document.metadata.embedded` ist die Auskunft der laufenden
 * Fassung ueber sich selbst und damit die einzige Quelle, die nicht veraltet.
 *
 * Die Liste unten ist nur der Rueckfall, falls die Auskunft fehlt.
 */
const SZENEN_EMBEDS_RUECKFALL = {
  tokens:    "Token",
  tiles:     "Tile",
  walls:     "Wall",
  lights:    "AmbientLight",
  sounds:    "AmbientSound",
  notes:     "Note",
  drawings:  "Drawing",
  regions:   "Region",
  templates: "MeasuredTemplate",
}

let _szenenEmbedsCache = null
export function szenenEmbeds() {
  if (_szenenEmbedsCache) return _szenenEmbedsCache
  const meta = globalThis.Scene?.metadata?.embedded
  const raus = {}
  if (meta && typeof meta === "object") {
    // metadata.embedded ist Dokumentname -> Feldname, hier wird gedreht.
    for (const [docName, feld] of Object.entries(meta)) {
      if (typeof feld === "string" && feld && typeof docName === "string" && docName) raus[feld] = docName
    }
  }
  _szenenEmbedsCache = Object.keys(raus).length ? raus : { ...SZENEN_EMBEDS_RUECKFALL }
  return _szenenEmbedsCache
}

/**
 * Szenenfelder, die dem Kunden gehoeren und beim schonenden Update NICHT aus
 * dem Paket gesetzt werden.
 *
 * `navigation`, `navName`, `navOrder`, `folder` und `sort` sind seine Ordnung
 * in der Szenenliste. `ownership` ist, wer die Szene sehen darf. `active` ist
 * die gerade offene Szene, und ein Update darf den Tisch nicht umschalten.
 *
 * `name` steht hier, weil #istUnsereSzene eine umbenannte Szene ausdruecklich
 * wiedererkennt. Die Schleife in #mergeEineSzene setzt ihn deshalb nie blind.
 * Einen neuen Paketnamen schreibt allein `szenenNameNachUpdate`, und nur, wenn
 * die Szene noch den Namen traegt, den der Merker beim letzten Lauf gemerkt hat
 * (MO-091).
 *
 * `thumb` steht NICHT hier. Das Paket setzt es auf null (#importDocuments), und
 * genau daran erkennt #regenerateSceneThumbs, dass ein neues Vorschaubild
 * faellig ist. Als Kundenfeld behielte eine zusammengefuehrte Szene dauerhaft
 * das Vorschaubild der alten Karte.
 *
 * Alles andere kommt aus dem Paket: Hintergrund, Vordergrund, Abmessungen,
 * Gitter, Beleuchtung, Nebel. Genau dafuer gibt es ein Karten-Update.
 */
const SZENE_KUNDENFELDER = new Set([
  "navigation", "navName", "navOrder", "ownership", "folder", "sort", "active", "name",
])

/**
 * Das Urteil des schonenden Szenen-Updates fuer EINE eingebettete Sammlung.
 * Reine Rechnung ueber drei Mengen, ohne Foundry und ohne Seitenwirkung, damit
 * sie ohne laufende Welt geprueft werden kann.
 *
 * @param {Array<object>} packListe  Eintraege dieser Sammlung im neuen Paket
 * @param {Set<string>}   vorhanden  Kennungen, die jetzt in der Welt stehen
 * @param {Set<string>}   frueher    Kennungen, die beim letzten Mal aus dem
 *                                   Paket kamen. Leer heisst "nicht bekannt",
 *                                   und dann wird NICHTS geloescht.
 * @returns {{anlegen:Array, aktualisieren:Array, loeschen:string[], fremd:number}}
 */
export function szenenSammlungAbgleich(packListe, vorhanden, frueher) {
  const liste = (Array.isArray(packListe) ? packListe : []).filter(e => e?._id)
  const packIds = new Set(liste.map(e => String(e._id)))
  const anlegen = [], aktualisieren = []
  for (const e of liste) {
    if (vorhanden.has(String(e._id))) aktualisieren.push(e)
    else anlegen.push(e)
  }
  // Geloescht wird ausschliesslich, was NACHWEISLICH aus einem frueheren Paket
  // stammt und im neuen nicht mehr vorkommt. Alles andere in der Welt hat der
  // Kunde gelegt und bleibt unangetastet.
  const loeschen = []
  let fremd = 0
  for (const vid of vorhanden) {
    if (packIds.has(vid)) continue
    if (frueher.has(vid)) loeschen.push(vid)
    else fremd += 1
  }
  return { anlegen, aktualisieren, loeschen, fremd }
}

/**
 * Gehoert die vorhandene Szene zu DIESEM Release? Zwei Belege, jeder reicht,
 * und jeder bindet an dieses Release statt nur an Beneos.
 *
 * Der Namensvergleich ist der alte Test und bleibt der haeufigste Fall. Er
 * allein genuegt nicht: ein Kunde, der die Szene umbenannt hat, bekaeme sonst
 * nie wieder ein Update, und Umbenennen ist genau die Art Aenderung, die
 * dieser Weg schuetzen soll.
 *
 * Der Merker zaehlt nur mit passendem `releaseDir`. Sein blosses Vorhandensein
 * hiesse "irgendein Beneos-Paket war hier", und damit haette ein Release Y
 * eine umbenannte Szene aus Release X uebernommen und nach dem Merker von X
 * darin geloescht. Genau den Kollisionsfall faengt der Zweig ab, der diese
 * Frage stellt.
 *
 * Der Merker wird ueber den Alias verglichen (MO-039). Eine Welt,
 * die vor der Umbenennung installiert hat, traegt `bm_0057b`, der Lauf kommt
 * mit dem Katalogschluessel `bm_9108`. Roh verglichen, galt eine umbenannte
 * Szene dann als fremd und bekam statt des Updates eine Kollisionsmeldung.
 * Der Kollisionsschutz bleibt: ein ANDERES umbenanntes Release loest auf eine
 * andere Nummer auf und trifft nicht.
 *
 * Der Install-Vermerk ist KEIN Beleg (MO-095, Betreiberentscheid 01.12.2026,
 * Variante A). Er nennt jede Kennung, die ein Lauf aus dem Paket gelesen hat,
 * und bis 14.4.13 auch eine fremde Szene, die als Kollision abgewiesen wurde.
 * Der naechste Lauf hielt sie damit fuer eine eigene und fuehrte sie zusammen.
 * Preis: eine eigene Szene ohne Merker (installiert vor 14.4.10 und seither
 * nie aktualisiert), deren Name nicht mehr dem Paket gleicht, gilt als fremd.
 * Das trifft eine vom Kunden umbenannte Szene ebenso wie eine, die das Paket
 * seither umbenannt hat. Sie wird gemeldet statt aktualisiert, beim Neubau
 * nicht ersetzt und beim Deinstallieren samt ihren Dateien stehen gelassen;
 * verloren geht nichts. Sie verlaesst aber den Install-Vermerk, und damit
 * entfaellt fuer die Auswertung ihre Zuordnung zum Release.
 *
 * Mit Oberflaeche fragt der Lauf vor dem Schreiben nach, ob solche Szenen
 * ueberschrieben werden sollen (#fremdeSzenenErfragen); nur ein Ja behandelt
 * sie wie unsere.
 *
 * Grenze: eine fremde Szene, die eine Version bis 14.4.13 schon einmal
 * zusammengefuehrt hat, traegt seither den Merker dieses Release. Sie ist von
 * einer eigenen, vom Kunden umbenannten Szene nicht mehr zu unterscheiden und
 * gilt weiter als unsere (kollisionsschutz.test.mjs haelt das fest).
 *
 * Eine Modulfunktion und keine private Methode, damit
 * release-alias-vergleich.test.mjs die echte Entscheidung faehrt.
 *
 * @param {object} cur        die Szene in der Welt
 * @param {object} d          die Szene aus dem Paket
 * @param {string} releaseDir der Katalogschluessel dieses Laufs
 */
export function istUnsereSzene(cur, d, releaseDir) {
  if (String(cur?.name || "") === String(d?.name || "")) return true
  const meins = String(releaseDir || "")
  if (!meins) return false
  return BeneosInstallState.gleichesRelease(cur?.getFlag?.("beneos-module", "packEmbedIds")?.releaseDir, meins)
}

/**
 * Der Inhalt des Merkers packEmbedIds fuer ein Pack-Szenendokument: welche
 * eingebetteten Kennungen aus dem Paket kamen, aus welchem Release, und unter
 * welchem Namen (MO-091).
 *
 * @param {object} d          die Szene aus dem Paket
 * @param {string} releaseDir der Katalogschluessel dieses Laufs
 */
export function packEmbedIdsMerker(d, releaseDir) {
  const ids = {}
  for (const feld of Object.keys(szenenEmbeds())) {
    ids[feld] = (Array.isArray(d?.[feld]) ? d[feld] : [])
      .map(e => String(e?._id || "")).filter(Boolean)
  }
  // Getrimmt wie Foundrys Szenenname (StringField trim), sonst gaelte ein
  // Paketname mit Leerraum am Rand dauerhaft als Kundenumbenennung.
  return { releaseDir: String(releaseDir || ""), ids, name: String(d?.name || "").trim() }
}

/**
 * Welcher Name nach dem schonenden Update an der Szene stehen soll, oder
 * `null` fuer "Name bleibt" (MO-091).
 *
 * Ein neuer Paketname kommt nur an, wenn die Szene noch genau den Namen
 * traegt, den der Merker DIESES Release beim letzten Lauf gemerkt hat. Weicht
 * sie davon ab, hat der Kunde umbenannt, und sein Name bleibt.
 *
 * Ohne Namen im Merker bleibt der Name immer (Betreiberentscheid 01.12.2026,
 * Variante A): ob eine Szene frueher vom Paket oder vom Kunden umbenannt
 * wurde, ist dann nicht zu unterscheiden, und ein Kundenname geht vor. Der
 * Merker, den dieser Lauf schreibt, traegt den Paketnamen. Traegt die Szene
 * in diesem Lauf denselben Namen, wirkt ab da jede weitere Umbenennung.
 * Traegt sie einen anderen, weil ein frueheres Release schon umbenannt hatte
 * oder das erste Update nach dem Modulupdate umbenennt, gilt ihr Name ab da
 * als Kundenname und bleibt auch bei jeder spaeteren Umbenennung stehen. Das
 * ist der Preis von Variante A.
 *
 * Der Merker eines anderen Release zaehlt nicht, derselbe unter altem Namen
 * (Alias) schon, wie in `istUnsereSzene`.
 */
export function szenenNameNachUpdate(kundenName, packName, merker, releaseDir) {
  const gemerkt = typeof merker?.name === "string" ? merker.name.trim() : ""
  if (!gemerkt) return null
  if (!BeneosInstallState.gleichesRelease(merker?.releaseDir, releaseDir)) return null
  const paket = String(packName || "").trim()
  if (!paket || paket === gemerkt) return null
  if (String(kundenName || "").trim() !== gemerkt) return null
  return paket
}

/**
 * Die Szenen dieses Release, die das neue Paket nicht mehr enthaelt (MO-091).
 * Reine Rechnung; geloescht wird nichts, die Liste wird nur genannt.
 *
 * Eine Szene zaehlt nur mit BEIDEN Belegen, denn jeder allein trifft auch
 * Szenen, die nicht zurueckgezogen sind (Kalt-Review MO-091):
 *   - ihre Kennung steht im Install-Vermerk des Release. Eine Kopie per
 *     "Duplicate" erbt den Merker, bekommt aber eine neue Kennung.
 *   - sie traegt den Merker desselben Release. Eine fremde Szene mit gleicher
 *     Kennung, die als Kollision abgewiesen wurde, steht trotzdem im Vermerk.
 * Eine leere Paketliste heisst "nicht gelesen" und nennt nichts.
 *
 * @param {Array<{id:string,name:string,merkerReleaseDir:string|null}>} weltSzenen
 * @param {Array<string>} packIds    Szenenkennungen des Pakets in diesem Lauf
 * @param {Set<string>}   vermerkIds Kennungen aus dem Vermerk dieses Release
 * @param {string}        releaseDir der Katalogschluessel dieses Laufs
 * @returns {Array<{id:string,name:string}>} nach Name sortiert
 */
export function zurueckgezogeneSzenen(weltSzenen, packIds, vermerkIds, releaseDir) {
  const paket = new Set((Array.isArray(packIds) ? packIds : []).map(String).filter(Boolean))
  if (!paket.size || !String(releaseDir || "")) return []
  const vermerk = vermerkIds instanceof Set ? vermerkIds : new Set()
  const out = []
  for (const s of (Array.isArray(weltSzenen) ? weltSzenen : [])) {
    const id = String(s?.id || "")
    if (!id || paket.has(id) || !vermerk.has(id)) continue
    if (!BeneosInstallState.gleichesRelease(s?.merkerReleaseDir, releaseDir)) continue
    out.push({ id, name: String(s?.name || "") })
  }
  return out.sort((a, b) => a.name.localeCompare(b.name))
}

/** Der Satz fuer die Abschlussmeldung, leer ohne zurueckgezogene Szenen. */
export function zurueckgezogenSatz(szenen, format) {
  const namen = (Array.isArray(szenen) ? szenen : []).map(s => String(s?.name || "")).filter(Boolean)
  if (!namen.length) return ""
  return format("BENEOS.Cloud.Install.WithdrawnScenes", { names: namen.join(", ") })
}

/**
 * MO-095 B1: der Satz fuer die Szenen, die der Kunde in der Rueckfrage mit
 * "Keep mine" behalten hat. Leer ohne solche Szenen.
 */
export function behaltenSatz(szenen, format) {
  const namen = (Array.isArray(szenen) ? szenen : []).map(s => String(s?.name || "")).filter(Boolean)
  if (!namen.length) return ""
  return format("BENEOS.Cloud.Install.KeptOwnScenes", { names: namen.join(", ") })
}

const JSON_FILE_TO_PHASE = {
  "data/folders.json":      { phaseKey: "data",       collection: "folders",   docClass: () => globalThis.Folder },
  "data/Scene.json":        { phaseKey: "scenes",     collection: "scenes",    docClass: () => globalThis.Scene },
  "data/Actor.json":        { phaseKey: "actors",     collection: "actors",    docClass: () => globalThis.Actor },
  "data/JournalEntry.json": { phaseKey: "journals",   collection: "journal",   docClass: () => globalThis.JournalEntry },
  "data/Item.json":         { phaseKey: "items",      collection: "items",     docClass: () => globalThis.Item },
  "data/Macro.json":        { phaseKey: "macros",     collection: "macros",    docClass: () => globalThis.Macro },
  "data/Playlist.json":     { phaseKey: "playlists",  collection: "playlists", docClass: () => globalThis.Playlist },
  "data/Cards.json":        { phaseKey: "cards",      collection: "cards",     docClass: () => globalThis.Cards },
  "data/RollTable.json":    { phaseKey: "rolltables", collection: "tables",    docClass: () => globalThis.RollTable },
}

/**
 * Liest die Hintergrundadresse eines fertigen Szenendokuments aus dem Rohsatz.
 *
 * Foundry 14 verschiebt den Hintergrund nach `levels[0].background`; das obere
 * `Scene#background` loest zwar noch auf, warnt dabei aber und verschwindet in
 * V16. `_source` umgeht die Warnung, und die Betreibervorgabe vom 24.08.2026
 * verlangt null Warnungen im Konsolenlog.
 */
/** Videodateien, zu denen das Modul sein Standbild ueber den Namen ableitet. */
const VIDEO_ENDUNG = /\.(webm|mp4|m4v|ogv)$/i

function hintergrundQuelle(scene) {
  const src = scene?._source
  return src?.levels?.[0]?.background?.src || src?.background?.src || ""
}

/**
 * Das Standbild einer Szene, deren Hintergrund leer ist.
 *
 * Gemessen am 27.08.2026 an `bm_0011`: von 26 Szenen haben zwei gar keinen
 * Hintergrund, beide "Player Intro". Bei ihnen sitzt das Video in einer Kachel,
 * und das dazugehoerige Standbild steht nicht im Hintergrund, sondern als
 * `partner` in der Markierung dieser Kachel. Ohne diesen Zweig blieben genau
 * diese Szenen ohne Vorschaubild, obwohl ihr Standbild bekannt ist.
 *
 * Ein leerer `partner` bedeutet, dass es kein Standbild gibt (Aufgabe 48, die
 * Flaeche bekommt dann einen Ladehinweis). Dann bleibt es beim leeren Ergebnis.
 */
function standbildAusKachel(scene) {
  for (const tile of scene?._source?.tiles || []) {
    const flag = tile?.flags?.["beneos-module"]?.stream
    if (flag?.role === "stream-video" && flag.partner) return flag.partner
  }
  return ""
}

export class BeneosNativeBattlemapInstaller {

  constructor({ packageId, label = "", coverUrl = null, sceneSlugs = null, overwrite = false, record = null, source = null, progress = null, kreaturenLauf = null, schonen = true, nachLauf = null, rueckfrage = false } = {}) {
    if (!packageId) throw new Error("BeneosNativeBattlemapInstaller: packageId is required")
    this.packageId = packageId
    this.label     = label || packageId
    // Die Argumente dieses Aufrufs, damit der Retry im Bericht DASSELBE Paket
    // repariert. Vorher rief er install() nur mit packageId, label und coverUrl
    // auf: ohne record galt der Lauf als neu, ohne sceneSlugs wurde aus einer
    // Einzel-Szene das ganze Release, und der Lauf wurde nicht vermerkt.
    // `overwrite` wird bewusst NICHT vererbt, weder aus dem Dialog noch als
    // Aufrufargument (ein Bundle-Lauf bringt seine Dialogwahl so mit): ein
    // Retry soll Dateien reparieren und vor dem Ueberschreiben vorhandener
    // Szenen fragen, denn der Kunde kann sie seit dem Bericht geaendert haben.
    // `nachLauf` reist mit, damit ein Retry dasselbe Nachspiel bekommt wie der
    // erste Lauf (MO-012): Releasekarte neu zeichnen, beneos.releaseInstalled.
    this._aufruf   = { packageId, label, coverUrl, sceneSlugs, record, source, nachLauf, rueckfrage }
    // MO-095: darf dieser Lauf den Kunden fragen, ob fremd eingestufte Szenen
    // ueberschrieben werden? Nur ein Lauf mit Oberflaeche; ohne die Option
    // (Hintergrund, Release-Install-API) wird nie gefragt und nie ueberschrieben.
    this.rueckfrage = rueckfrage === true
    // Kreaturen, die in DIESEM Lauf schon betrachtet wurden. Ein Bundle baut je
    // Paket einen eigenen Installer, und Releases teilen sich Kreaturen: die
    // sieben Pakete von "Castle Ravenloft" nannten dieselben Kreaturen mehrfach.
    // Ohne gemeinsames Set fragt jedes Paket erneut nach, was das vorige gerade
    // geholt hat. Null bei einem Einzelrelease, dort deckt das Set je Lauf ab.
    this.kreaturenLauf = (kreaturenLauf instanceof Set) ? kreaturenLauf : null
    // Kennung dieses Installationslaufs. Ein Release bringt Karten UND die
    // Kreaturen mit, die auf ihnen stehen; das ist EINE Handlung des Nutzers.
    // Ohne gemeinsame Kennung stuende jede mitgelieferte Kreatur als eigener
    // Griff in der Auswertung.
    this.erwerbsvorgang = (globalThis.game?.beneos?.cloud?.neuerErwerbsvorgang?.())
      || foundry.utils.randomID(32).toLowerCase().replace(/[^a-f0-9]/g, "0")
    this.coverUrl  = coverUrl
    // Pack source: cloud (default — signed URLs via BeneosScenePacker.getPackInfo)
    // or a local ZIP ({ kind:"zip", entries: Map<relPath, Uint8Array> }) for the
    // manual importer. Both feed the identical download/import pipeline, so the
    // unpack + storage are byte-identical regardless of source.
    this.source    = source || { kind: "cloud" }
    this._zipEntries = null   // set in #loadPackInfo when source.kind === "zip"
    // Teil 2: when true, every pack document (except folders) is replaced by
    // _id instead of skipped — set after the user confirms the world-overwrite
    // dialog. `record` carries the release metadata the installer needs to
    // detect staleness, decide source re-download, and persist the install.
    this.overwrite = !!overwrite
    // Schonmodus: eine vorhandene Szene wird zusammengefuehrt statt geloescht
    // und neu gebaut, siehe #mergeScenes. Vorgabe ist an, Betreiberentscheid
    // vom 18.09.2026. Aus geht er nur, wenn der Nutzer im Update-Dialog
    // ausdruecklich den Neubau waehlt.
    this.schonen   = schonen !== false
    this.record    = record || null
    // Punkt 7: optional scene scope. When set, only the named scenes (by
    // cloud_scene_slug) and their assets are installed from the release pack,
    // not the whole release. The pack ships a per-scene manifest at
    // `.scenes/<slug>.json` carrying that scene's Foundry document id + the
    // exact list of asset files, so we never have to guess. An empty/unknown
    // scope falls back to the full release so the user never gets nothing.
    this.sceneSlugs = (Array.isArray(sceneSlugs) && sceneSlugs.length) ? sceneSlugs.filter(Boolean) : null
    this.progress  = null
    // Ein von aussen gereichtes Fortschrittsfenster. Beim Buendellauf gehoert
    // es dem Aufrufer: er hat es geoeffnet, er fuellt seine Releaseliste, er
    // schliesst es. Ohne das oeffnete jedes Mitglied sein eigenes, und `open()`
    // schloss dabei das vorige, also blitzten bei neun Releases neun Fenster auf.
    this._fremdesFenster = progress || null
    // Rolling PER-CONNECTION download throughput, used to thin the transfer
    // pool on a slow line (see #maybeThrottleLanes). Counts only time a fetch
    // was actually streaming, so the upload half of the transfer never drags
    // the measurement down. Reset at the start of the asset phase.
    this._netBytes = 0
    this._netMs    = 0
    this._manifestRefreshes = 0
    this._urlByTarget = new Map() // target/relPath -> current signed URL (refreshable)
    this._packagedRemap = new Map() // original asset path -> packaged install target (self-contained relocation)
    this._uploadRemap = new Map()   // install target -> path actually written (third-party upload converters, e.g. Media Optimizer)
    this._dirPromises = new Map() // dir -> in-flight #ensureDir promise (dedupe under parallel transfers)
    this._refreshInFlight = null  // shared in-flight signed-URL refresh (dedupe concurrent 403s)
    this._toolargeMinBytes = Infinity // smallest upload this server refused for its size; Infinity until measured
    this._sizeProbesLeft = MAX_SIZE_PROBES // budget for asking the server about its request-size ceiling
    this._forgeLimitPromise = null // shared in-flight read of The Forge's per-file ceiling (one per run, lazily)
    this._sceneScope  = null      // { assetRelPaths:Set, sceneIds:Set } when scene-scoped
    this._sceneDocs   = null      // Merker fuer data/Scene.json, siehe #szenenDokumente
    this._creatureKeys = null     // Beneos-Kreaturen dieser Installation, siehe #collectBeneosCreatureKeys
    // HTTP 429: gemeinsame Pause und Bahnzahl aller Uebertragungen dieses Laufs
    // (transfer-drossel.mjs, TICK-17). Die Duenn-Leitungs-Drossel senkt hier die Decke.
    this._drossel     = new Bahnsteuerung({ decke: DOWNLOAD_CONCURRENCY })
    // Was dieser Lauf uebertragen oder als vorhanden geprueft hat, und die
    // Luecken, die der vorige Lauf derselben Variante hinterliess. Beides ergibt
    // die missingTargets des neuen Vermerks.
    this._erledigt    = new Set()
    this._vorigeLuecken = []
    this._laufZiele   = null
    this._pauseGemeldet = false
    this._phasenStatus  = ""
    // Wie der Lauf endete, fuer jeden Aufrufer unterscheidbar (MO-020):
    // "fertig" (durchgelaufen, auch mit Teilfehlern), "abgebrochen" (Nutzer im
    // Ueberschreib-Dialog), "vorpruefung" (Host verweigert Schreiben, nichts
    // installiert), "fehler" (Lauf hat geworfen). null, solange er laeuft.
    this.ausgang = null
  }

  /**
   * One-shot install + UI. Returns the installer instance so callers can read
   * the result (imported scenes, totals, whether the user cancelled). The
   * caller's follow-up (the cloud window refreshes the installed-marker) goes in
   * as `nachLauf`, so the report's Retry runs it too.
   */
  static async install({ packageId, label, coverUrl, sceneSlugs, overwrite = false, record = null, source = null, progress = null, kreaturenLauf = null, schonen = true, nachLauf = null, rueckfrage = false } = {}) {
    const inst = new BeneosNativeBattlemapInstaller({ packageId, label, coverUrl, sceneSlugs, overwrite, record, source, progress, kreaturenLauf, schonen, nachLauf, rueckfrage })
    await inst.run()
    // Here and not at the caller: the report's Retry calls install() again. The
    // follow-up runs only after a run that reached its end ("fertig"); a cancel,
    // a refused pre-flight and a throw get none (MO-012, MO-020).
    if (inst.ausgang === "fertig" && typeof nachLauf === "function") {
      try { await nachLauf(inst) } catch (e) { console.warn("BeneosNativeInstaller | follow-up after install failed", e) }
    }
    return inst
  }

  /**
   * Read-only view of what a release consists of: every asset's install target
   * and the URL map for the document collections. Writes nothing, touches no
   * world document, opens no UI.
   *
   * The uninstaller needs exactly this to work out what belongs to a release,
   * and it must be the SAME derivation the installer uses, or the two would
   * drift apart and uninstall would start missing files. Hence a thin static
   * wrapper around the existing classification instead of a second copy of it.
   *
   * @returns {Promise<{assets: Array, jsons: Object, packInfo: Object}>}
   */
  static async describePack({ packageId, source = null, mode = "" } = {}) {
    const inst = new BeneosNativeBattlemapInstaller({ packageId, source })
    // #classifyPack counts packaged assets into _result, which run() normally
    // creates. Give it a throwaway so the read-only path does not depend on the
    // install lifecycle.
    inst._result = { totals: {} }
    // Describe the release AS IT WAS INSTALLED, not as today's switch would
    // install it. Setting the field at all (even to "") is what marks this as
    // a description run; an install leaves it undefined and keeps asking the
    // switch. See #loadPackInfo and BeneosInstallState.recordInstall.
    inst._describeMode = mode === "stream" || mode === "download" ? mode : ""
    const packInfo = await inst.#loadPackInfo()
    const { assets, jsons } = inst.#classifyPack(packInfo)
    return { assets, jsons, packInfo }
  }

  async run() {
    // Ohne Netz gar nicht erst anfangen.
    //
    // Jede Uebertragung hier laeuft durch #fetchAsset, und das ist auf
    // Ausdauer gebaut: drei Versuche, dazwischen Wartezeiten, und eine
    // Sicherheitsgrenze, die bei FETCH_TOTAL_MS beginnt, also bei fuenf
    // Minuten je Versuch. Das ist richtig fuer eine schwache Leitung und
    // falsch fuer gar keine.
    //
    // Gemessen am 27.08.2026 als TC-PRJ-STR-041 auf Foundry 13.351: eine
    // Installation ohne Netz lief **ueber drei Minuten** ohne Abbruch, ohne
    // eine einzige Meldung und ohne Wurf. Die Welt blieb dabei unversehrt,
    // 71 Szenen vorher wie nachher, aber der Kunde sass vor einem
    // Fortschrittsfenster, das nichts sagte.
    //
    // `navigator.onLine` ist nur in einer Richtung verlaesslich, und genau die
    // wird hier benutzt: sagt der Browser "kein Netz", dann stimmt das. Sagt er
    // "Netz", kann trotzdem die Route nach draussen fehlen; dafuer bleibt die
    // gewoehnliche Fehlerbehandlung zustaendig, die nach dem ersten
    // fehlgeschlagenen Abruf greift.
    if (navigator.onLine === false) {
      const label = this.label || this.packageId
      const text = game.i18n?.has?.("BENEOS.InstallNoNetwork")
        ? game.i18n.format("BENEOS.InstallNoNetwork", { label })
        : `Beneos: "${label}" cannot be installed, there is `
          + "no network connection. Nothing was written to your world.";
      ui.notifications?.warn?.(text)
      console.debug(`Beneos Installer | ${this.packageId}: aborted before start, browser reports no network`)
      return this.#newResult()
    }

    const ProgressWindow = globalThis.BeneosBattlemapInstallProgress
    if (!ProgressWindow) throw new Error("BeneosBattlemapInstallProgress not loaded")

    // Beim Buendellauf gehoert das Fenster dem Aufrufer. Ein eigenes zu oeffnen
    // wuerde seines schliessen, denn `open()` raeumt ein vorhandenes weg.
    this.progress = this._fremdesFenster || await ProgressWindow.open({
      label:     this.label,
      coverUrl:  this.coverUrl,
      packageId: this.packageId,
    })

    const result = this.#newResult()
    this._result = result
    this._startedAt = Date.now()
    this._importedScenes = []   // Task E: {id,name} of imported scenes
    // Die Pfade, die dieser Lauf geschrieben hat, und die davon aus dem
    // Textur-Cache geworfenen (MO-103 Weg 2B, siehe install-textur-cache.mjs).
    this._ersetztePfade = new Set()
    this._geworfenePfade = new Set()
    this._freigegebeneSzene = null
    // Die Dokumentkennungen des Pakets, je Datei des Manifests. Sie wandern in
    // den Installationsvermerk, damit das Entfernen ohne Netz dieselbe Liste
    // hat wie mit Netz. Siehe die Begruendung an der Fuellstelle.
    this._packDocIds = { byPath: {}, playlists: [] }
    // MO-095: Kennungen der Paketszenen, die dieser Lauf als fremd abgewiesen
    // hat. Sie stehen in _importedScenes (alles aus Scene.json), gehoeren aber
    // nicht in den Vermerk, nicht ins Open-Ziel und nicht zur Vorschaubild-Runde.
    this._abgewieseneSzenen = new Set()
    // MO-095: Kennungen, die der Kunde in der Rueckfrage zum Ueberschreiben
    // freigegeben hat. Sie gelten in diesem Lauf als unsere.
    this._fremdeFreigegeben = new Set()
    // MO-095 B1: Kennungen, die der Kunde in der Rueckfrage behalten hat (Nein
    // oder geschlossen). Sie bleiben abgewiesen, gelten aber nicht als Fehler.
    this._behalteneSzenen = new Set()
    this._fp     = foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker
    this._isForge = typeof ForgeVTT !== "undefined" && ForgeVTT.usingTheForge === true
    this._source = this._isForge ? "forgevtt" : "data"

    try {
      // Phase: manifest
      this.#setzePhasenStatus("Loading manifest and pack contents")
      const packInfo = await this.#loadPackInfo()
      const { assets, jsons } = this.#classifyPack(packInfo)

      // Punkt 7: narrow to a single scene (+ its sibling) when scene-scoped.
      // The same robustness layer applies — we just feed it a smaller, exact
      // asset list and remember which Scene documents to import.
      let installAssets = assets
      if (this.sceneSlugs) {
        const scope = await this.#resolveSceneScope(packInfo, assets)
        if (scope && scope.assets.length) {
          installAssets = scope.assets
          this._sceneScope = {
            assetRelPaths: scope.assetRelPaths, sceneIds: scope.sceneIds,
            journalIds: scope.journalIds, playlistIds: scope.playlistIds, actorIds: scope.actorIds,
            folderIds: scope.folderIds, primarySceneId: scope.primarySceneId,
          }
          this.#setzePhasenStatus(`Preparing ${this.sceneSlugs.length} scene(s)`)
        } else {
          // Manifest missing / empty -> install the full release rather than
          // risk an empty install. Transparent: logged, and the user still
          // gets a working map.
          console.warn("BeneosNativeInstaller | scene scope resolved empty, installing full release", this.sceneSlugs)
          this._sceneScope = null
        }
      }

      // Die Zielpfade dieses Laufs fuer den Installationsvermerk aufheben.
      //
      // Der Deinstallierer beschreibt ein Release sonst ueber `describePack`,
      // und das holt sich das Manifest vom Tor. Ohne Verbindung bricht das
      // Entfernen deshalb ab, obwohl die Dateien lokal liegen und lokal
      // weggeraeumt werden koennten.
      //
      // Genommen wird `installAssets`, nicht `assets`: bei einer auf eine
      // einzelne Karte verengten Installation legt der Lauf auch nur deren
      // Dateien an, und der Vermerk soll beschreiben, was wirklich geschrieben
      // wurde. `assets` waere hier die Liste des ganzen Release und behauptete
      // Dateien, die es nie gab.
      this._zielpfade = installAssets.map(a => String(a?.target || "")).filter(Boolean)

      // Teil 2: existence check. Work out which Scene documents this run will
      // create, then warn before overwriting scenes already in the world — a
      // re-install/variant-switch resets those scenes, so any placed tokens or
      // manual edits are lost. Confirm => overwrite mode; cancel => abort
      // cleanly (close the progress window, install nothing). This is what was
      // silently skipped before (bm_0011: scene already present -> no-op, green).
      const targetSceneIds = this._sceneScope?.sceneIds?.size
        ? [...this._sceneScope.sceneIds]
        : await this.#readReleaseSceneIds(jsons)
      this._targetSceneIds = targetSceneIds
      const presentIds = targetSceneIds.filter(id => game.scenes?.get?.(id))
      this._allPresent  = targetSceneIds.length > 0 && presentIds.length === targetSceneIds.length
      const prior = this.#priorRecord()
      this._prior = prior
      await this.#pruefeFrische(packInfo, prior)

      // NICHT FRAGEN, WENN SICH NICHTS GEAENDERT HAT.
      //
      // Der Dialog warnt davor, gesetzte Tokens und Handarbeit in einer Szene
      // zu verlieren. Diese Warnung ist richtig, wenn die Szenen neu
      // geschrieben werden. Sie ist sinnlos, wenn das Release unveraendert und
      // vollstaendig da ist, denn dann ersetzt der Lauf keinen Inhalt der
      // Szenen, sondern setzt nur die Beneos-Dokumente auf denselben Stand.
      //
      // Bis hierher fragte er trotzdem, weil er VOR der Signaturpruefung stand,
      // also bevor bekannt war, dass es nichts zu ueberschreiben gibt. Bei
      // einem Buendel mit neun Releases kamen so bis zu neun Rueckfragen fuer
      // neun Laeufe, die nichts taten. Betreiber am 02.09.2026: das stoert den
      // ganzen Installationsvorgang.
      //
      // Seit MO-103 entfaellt die Frage auch bei einem blossen Zweifel (Vermerk
      // von vor MO-103, Katalog nicht erreichbar): dann werden die Dateien
      // still neu geladen, aber nichts Neues behauptet. Die Regel steht in
      // `frischeUrteil`.
      if (this._frische.ohneRueckfrage) this.overwrite = true

      // Nur die GLEICHE Variante: #priorRecord faellt auf installs[0] zurueck,
      // und die Luecken einer anderen Variante gehoeren nicht zu diesem Lauf.
      const gleicheVariante = (prior && (prior.variant || "") === (this.record?.variant || "")) ? prior : null
      this._vorigeLuecken = Array.isArray(gleicheVariante?.missingTargets) ? gleicheVariante.missingTargets : []
      if (presentIds.length && !this.overwrite) {
        const wahl = await BeneosPreInstallDialog.confirmWorldOverwrite({
          scope:        this._sceneScope ? "scene" : "release",
          name:         this.label,
          presentCount: presentIds.length,
          totalCount:   targetSceneIds.length,
          installedAt:  prior?.installedAt || "",
          stale:        this._frische.veraltet,
        })
        if (wahl === "abbruch") {
          this._cancelled = true
          this.ausgang = "abgebrochen"
          // Ein fremdes Fenster gehoert dem Aufrufer und wird hier NICHT
          // geschlossen. Beim Buendellauf raeumte ein abgebrochenes Mitglied
          // sonst die Ansicht des ganzen Schubs weg.
          if (!this._fremdesFenster) { try { await this.progress.close?.() } catch (_) {} }
          return this
        }
        // Beide Wege setzen overwrite: der Unterschied liegt darin, WIE die
        // vorhandene Szene ersetzt wird, nicht ob. "neubau" ist der alte Weg
        // mit Loeschen und Neuanlage, "schonen" fuehrt zusammen (#mergeScenes).
        this.overwrite = true
        this.schonen = (wahl === "schonen")
      }
      // MO-095: fremd eingestufte Szenen erfragen, BEVOR heruntergeladen oder
      // in die Welt geschrieben wird. Ein Ja gibt sie fuer diesen Lauf frei.
      await this.#fremdeSzenenErfragen(jsons, targetSceneIds)
      // Quelldateien bleiben liegen, wenn das Release unveraendert und
      // vollstaendig da ist; dann setzt der Lauf nur die Dokumente zurueck.
      // Weicht der Stand aus der packInfo dieses Laufs vom Vermerk ab (MO-103),
      // fehlt der Vermerk, fehlen Szenen oder besteht ein Zweifel, wird alles
      // neu geladen, damit eine geaenderte Karte ankommt. Der Pruefdurchgang
      // holt fehlende Dateien in jedem Fall.
      this._skipSource = this._frische.ueberspringen
      this._unveraendert = this._skipSource

      // Phase: pre-flight write check — fail fast + clearly if the host blocks writes
      this.#setzePhasenStatus("Checking write access")
      const pre = await this.#preflightWriteCheck()
      if (!pre.ok) {
        result.preflight = { ok: false, category: pre.category, error: String(pre.error?.message || pre.error || "") }
        result.fatalCategory = pre.category
        this.progress.markFailed(this.#preflightMessage(pre.category))
        this.ausgang = "vorpruefung"
        await this.#showReport(result)
        return this.progress
      }
      result.preflight = { ok: true }

      // Task 6: compute ALL phase counts up front (assets length + folders
      // length + mtte.json document counts; scene-scope uses the scoped
      // subset). The progress window then shows every relevant phase greyed
      // out with "0 of N" from the start and fills to "N of N" as it runs ,
      // the user sees the full scope immediately. Phases with 0 stay hidden.
      this.#setzePhasenStatus("Reading pack contents")
      // Die Kreaturen VOR dem Plan sammeln, damit ihre Zeile von Anfang an eine
      // Zahl traegt. Das kostet nichts: `data/Scene.json` liegt zu diesem
      // Zeitpunkt bereits im Merker (#szenenDokumente).
      try { this._creatureKeys = await this.#collectBeneosCreatureKeys(jsons) } catch (_) { this._creatureKeys = [] }
      const phasePlan = await this.#buildPhasePlan(packInfo, installAssets)
      if (typeof this.progress.setPhasePlan === "function") this.progress.setPhasePlan(phasePlan)
      else this.progress.beginNativeRun?.()

      // Phases: download -> import -> verify/repair (scene-scoped asset set
      // when applicable; #importDocuments reads this._sceneScope to filter).
      await this.#downloadAssets(installAssets)
      // Vor dem Import und vor den Vorschaubildern: beide laden Texturen, und
      // aus dem Cache kaeme sonst die alte Fassung (MO-103).
      await this.#entladeErsetzte()
      await this.#importDocuments(jsons)
      // F1: a battlemap pack always ships scene documents. If the server
      // returned NO Scene.json at all (the entitlement gate keeps the binary
      // assets public+signed but withholds the scene documents for a caller
      // without access), the install would silently leave downloaded files with
      // zero scenes , exactly the "maps in the folder but no scenes" report.
      // Fail loudly with the existing membership message instead of half-installing.
      if (!this._importedScenes?.length && !jsons["data/Scene.json"]) {
        throw new Error(game.i18n.localize("BENEOS.Cloud.Bmap.PoiInstall.NoAccess"))
      }
      // MO-091: nur bei einem Lauf ueber das ganze Release. Ein Szenen-Lauf
      // sieht nur einen Teil des Pakets und naennte den Rest faelschlich.
      result.withdrawnScenes = this._sceneScope ? [] : this.#zurueckgezogeneSzenen()
      await this.#verifyAndRepair(installAssets)
      await this.#entladeErsetzte()
      // F5: #importDocuments nulls the author-world scene.thumb path (it would
      // 404 here), so regenerate thumbnails from the now-uploaded backgrounds.
      await this.#regenerateSceneThumbs()

      // Second install layer: the scenes' creatureInstaller flag references
      // Beneos creatures (cloud tokenKeys). Pull them from the cloud when the
      // user is an active token-patron; otherwise leave the standard import
      // untouched. Same for cloud + manual-ZIP installs.
      await this.#installBeneosCreatures()

      // Task E: tell the progress window which scene the "Open" button opens.
      const openSceneId = this.#pickOpenSceneId()
      if (openSceneId) this.progress.setOpenScene?.(openSceneId)

      // Teil 2/3: persist the install so the cloud window can render the
      // installed-marker + update-available state and future re-installs detect
      // presence. Only on a real install (>=1 scene imported).
      this.progress.revealPhase?.("finalize", { status: "active" })
      await this.#recordInstallIfAny()
      await this.#zeichneNeuNachErsatz()
      this.progress.revealPhase?.("finalize", { status: "done" })

      // Third-party upload converters (e.g. Media Optimizer) are transparent to
      // the user; tell them their files were adapted, not silently renamed.
      if (this._uploadRemap.size) {
        try { ui.notifications.info(game.i18n.format("BENEOS.Cloud.Install.ConvertedUploads", { count: this._uploadRemap.size })) } catch (_) {}
      }

      result.totals.failed = result.assetFailures.length
      const failureCount = result.assetFailures.length + result.docFailures.length

      // HIER, VOR DER VERZWEIGUNG, UND NICHT IN #showReport.
      //
      // Der Bericht oeffnet sich nur, wenn etwas schiefging. Ein sauber
      // durchgelaufener Install kam damit in keiner Telemetrie vor: es gab
      // 18.601 install_initiated und kein einziges Gegenstueck. Ein Abbruch
      // war von einem Erfolg nicht unterscheidbar, und damit war die
      // Erfolgsquote der Installation nicht berechenbar.
      //
      // Ein Teilfehler zaehlt bewusst mit. Er ist ein Abschluss, kein
      // Abbruch; wie schlimm er war, steht in `failed` und ausserdem im
      // eigenen install_error. Wer die beiden Ereignisse zusammenzaehlt,
      // wuerde sonst doppelt sehen, was einmal passiert ist.
      try {
        game.beneos?.analytics?.trackInstallCompleted?.({
          packageId: this.packageId,
          bytes:     result.totals.bytes || 0,
          durationMs: Date.now() - (this._startedAt || Date.now()),
          totals:    result.totals,
          failed:    failureCount,
          scoped:    !!this.sceneSlugs,
        })
      } catch (_) { /* swallow */ }

      if (failureCount > 0) {
        if (typeof this.progress.markCompletedWithIssues === "function") {
          this.progress.markCompletedWithIssues({ failed: failureCount })
        } else {
          this.progress.markCompleted()
        }
        await this.#showReport(result)
      } else {
        // Honest completion: if nothing was created or refreshed (everything was
        // already present), say so instead of "ready in the scene directory".
        const noChanges = (result.totals.docsCreated === 0 && result.totals.docsUpdated === 0)
        const zusatz = [this.#zurueckgezogenSatz(result), this.#behaltenSatz(result)].filter(Boolean).join(" ")
        this.progress.markCompleted({ noChanges, zusatz })
      }
      this.ausgang = "fertig"
    } catch (err) {
      this.ausgang = "fehler"
      console.error("BeneosNativeBattlemapInstaller | failure", err)
      // Eine fuer den Wurf freigegebene Szene auch nach einem Abbruch wieder zeigen.
      await this.#zeichneNeuNachErsatz()
      this.progress.markFailed(err?.message || String(err))
      result.fatalError = String(err?.message || err)
      result.fatalCategory = result.fatalCategory || classifyTransferError(err, err?.status ?? null)
      await this.#showReport(result)
      throw err
    }
    return this.progress
  }

  /**
   * Task E: which scene the "Open" button should open. Single-scene install ->
   * the clicked (primary) scene; release -> the "Start Here" welcome scene if
   * present (the Getting Started pack's intended entry point), else the
   * "Overview" scene, else the first imported scene. The pack carries no
   * active/initial-view flag, so we resolve it by scene name.
   */
  #pickOpenSceneId() {
    const primaer = this._sceneScope?.primarySceneId
    if (primaer) return this._abgewieseneSzenen?.has(String(primaer)) ? null : primaer
    const scenes = this.#eigeneImportierteSzenen()
    if (!scenes.length) return null
    const startHere = scenes.find(s => /^\s*start\s*here\s*$/i.test(s.name))
    const exact = scenes.find(s => /^\s*overview\s*$/i.test(s.name))
    const loose = scenes.find(s => /overview/i.test(s.name))
    return (startHere || exact || loose || scenes[0]).id
  }

  // ---- Teil 2: existence / overwrite / install-record helpers --------------

  /**
   * Release-scope target scene ids: read the pack's Scene.json and return every
   * scene _id. Used by the existence check when no scene scope narrows the run.
   * Best-effort — a fetch/parse failure returns [] (no false "already present").
   */
  async #readReleaseSceneIds(jsons) {
    return (await this.#szenenDokumente(jsons)).map(d => String(d?._id || "")).filter(Boolean)
  }

  /**
   * Die Szenendokumente des Pakets, einmal geholt und einmal geparst.
   *
   * `data/Scene.json` wurde vorher je Lauf mehrfach einzeln geholt: fuer die
   * Existenzpruefung, fuer die Szenen-Closure eines Einzelszenen-Installs und
   * fuer die Kreaturensammlung. Der Merker macht daraus einen Abruf und ist
   * zugleich die Voraussetzung dafuer, die Kreaturenzahl schon VOR dem
   * Phasenplan zu kennen, ohne dafuer zu bezahlen.
   *
   * Ein Fehlschlag wird gemerkt wie ein Erfolg. Alle Aufrufer lesen ein leeres
   * Ergebnis als "keine Aussage", ein zweiter Versuch kostete nur denselben
   * Fehler noch einmal.
   *
   * Bewusst NICHT von `#importDocuments` benutzt: dort werden die Dokumente an
   * Ort und Stelle umgeschrieben (Pfade, V14-Wanderung, `thumb`), und ein
   * gemerkter Satz duerfte diese Mutationen nicht tragen.
   */
  async #szenenDokumente(quelle) {
    if (this._sceneDocs) return this._sceneDocs
    const url = quelle?.["data/Scene.json"]
    if (!url) return (this._sceneDocs = [])
    try {
      const raw = JSON.parse(await (await this.#fetchAsset(url, "data/Scene.json")).text())
      this._sceneDocs = Array.isArray(raw) ? raw : (raw && typeof raw === "object" ? Object.values(raw) : [])
    } catch (e) {
      console.warn("BeneosNativeInstaller | could not read Scene.json", e?.message || e)
      this._sceneDocs = []
    }
    return this._sceneDocs
  }

  /**
   * MO-095: die Szenen aus Scene.json, je {_id, name}, fuer die Rueckfrage zu
   * fremd eingestuften Szenen. Liest ueber den Merker #szenenDokumente, also
   * ohne zweiten Abruf. Leer bei einem Lesefehler.
   */
  async #readReleaseSzenen(jsons) {
    return (await this.#szenenDokumente(jsons)).filter(d => d?._id).map(d => ({ _id: String(d._id), name: String(d?.name || "") }))
  }

  /**
   * MO-095, Rueckfrage (Betreiberentscheid 01.12.2026): Szenen dieses Laufs,
   * die in der Welt liegen, aber nach `istUnsereSzene` nicht unsere sind,
   * kommen in EINE Frage. Ein Ja traegt sie in _fremdeFreigegeben ein; dann
   * werden sie aktualisiert bzw. neu gebaut und bekommen den Merker. Ohne
   * Option `rueckfrage` wird nicht gefragt.
   */
  async #fremdeSzenenErfragen(jsons, targetSceneIds) {
    if (!this.rueckfrage) return
    const ziel = new Set((targetSceneIds || []).map(String))
    if (!ziel.size) return
    const fremde = []
    for (const d of await this.#readReleaseSzenen(jsons)) {
      if (!ziel.has(d._id)) continue
      const cur = game.scenes?.get?.(d._id)
      if (cur && !istUnsereSzene(cur, d, this.record?.releaseDir)) fremde.push({ id: d._id, name: String(cur.name || ""), packName: d.name })
    }
    if (!fremde.length) return
    const ja = await BeneosPreInstallDialog.confirmForeignScenes({ szenen: fremde, art: "overwrite" })
    for (const s of fremde) (ja ? this._fremdeFreigegeben : this._behalteneSzenen).add(s.id)
  }

  /** The stored install record for this release + variant, or null. */
  #priorRecord() {
    if (!this.record?.releaseDir) return null
    const variant = this.record.variant || ""
    const installs = BeneosInstallState.findByReleaseDir(this.record.releaseDir)
    return installs.find(e => (e.variant || "") === variant) || installs[0] || null
  }

  /**
   * Ist die lokale Installation aelter als die Variante online (MO-103)?
   *
   * Setzt `_packStand`, `_frischeSignatur` und `_frische`, das Urteil aus
   * `frischeUrteil`: ueberspringen, ohne Rueckfrage, veraltet, Telemetrie.
   *
   * Bis MO-103 verglich diese Stelle `record.contentSignature`, und die kam aus
   * dem Release-Katalog, den der Scenepacker die ganze Sitzung haelt. Nach einem
   * Deploy stand dort alt gegen alt, und die neue Datei wurde nie geladen
   * (bm_0119, 02.12.2026). Jetzt gilt der Stand aus der packInfo DIESES Laufs;
   * nur ohne Merkmale wird der Katalog frisch geholt. Begruendung im Kopf von
   * `install-frische.mjs`.
   */
  async #pruefeFrische(packInfo, prior) {
    this._packStand = packStand(packInfo)
    this._frischeSignatur = ""
    let abrufGescheitert = false
    if (!this._packStand && prior) {
      try {
        this._frischeSignatur = await this.#frischeKatalogSignatur()
      } catch (e) {
        abrufGescheitert = true
        console.warn(`BeneosNativeInstaller | ${this.packageId}: fresh catalog signature unavailable, downloading instead of skipping`, e)
      }
    }
    this._frische = frischeUrteil({
      prior, allPresent: this._allPresent, packStand: this._packStand,
      frischeSignatur: this._frischeSignatur, abrufGescheitert,
      nachDatumVeraltet: this.#nachDatumVeraltet(prior), variante: this.record?.variant || "",
    })
    if (this._frische.telemetrie) {
      // Telemetry: local install no longer matches the online release, the
      // module heals itself with a fresh download (throttled per reason).
      try { game.beneos?.analytics?.trackSelfRepair?.(this.record?.assetId || "", "signature_mismatch") } catch (_) {}
    }
    console.debug(`BeneosNativeInstaller | ${this.packageId}: source ${this._frische.ueberspringen ? "skipped" : "downloaded"} (${this._frische.grund})`)
  }

  /** Katalogdatum neuer als die Installation. Greift selten: der Server haelt das Datum bestehender Releases fest. */
  #nachDatumVeraltet(prior) {
    const upd = String(this.record?.updatedDate || "")
    if (!upd || !prior?.installedAt) return false
    const i = Date.parse(prior.installedAt), u = Date.parse(upd)
    return Number.isFinite(i) && Number.isFinite(u) && i < u
  }

  /**
   * Die Katalog-Signatur dieses Release, frisch vom Server. Nur der Rueckfall,
   * wenn die packInfo keine Merkmale traegt. Wirft, wenn kein Wert zu haben
   * ist; der Aufrufer laedt dann.
   */
  async #frischeKatalogSignatur() {
    const liste = await frischerKatalog()
    const eintrag = (liste || []).find(r => r?.release_dir === this.record?.releaseDir)
    const sig = String(eintrag?.content_signature || "")
    if (!sig) throw new Error(`no catalog signature for ${this.record?.releaseDir}`)
    return sig
  }

  /**
   * Region-Verhalten, deren Typ diese Welt nicht kennt, aus den Szenen nehmen.
   *
   * WARUM EIN EINZELNES VERHALTEN EINE GANZE KARTE KOSTET
   *
   * `createDocuments` wirft bei einem ungueltigen Dokument nicht. Es meldet in
   * die Konsole, laesst das Dokument still fallen und legt nur den gueltigen
   * Rest an. Ein Verhalten mit einem Typ, den das System des Kunden nicht
   * anmeldet, reisst deshalb die ganze Szene mit, nicht nur die Region.
   *
   * Gemessen am 2026-09-06 auf beiden Buehnen, Foundry 13.351 und 14.367, mit
   * demselben Ergebnis. Drei Faelle, sauber getrennt, und die Gegenprobe war
   * rot: eine Szene ohne Region und eine mit angemeldetem Verhalten kamen beide
   * durch (2 von 2). Eine Szene mit nicht angemeldetem Verhalten wurde OHNE
   * diese Regel abgewiesen (0 von 1) und MIT ihr angelegt (1 von 1), danach
   * eine Region ohne Verhalten. Beim Kunden aus Aufgabe 182 trugen vier von
   * neunzehn Karten in Release 0114 ein `dnd5e.difficultTerrain`, und seine
   * Welt faehrt daggerheart: genau diese vier kamen nie an.
   *
   * WAS WEGGENOMMEN WIRD, UND WAS NICHT
   *
   * Nur das Verhalten, nie die Region. Eine Region ohne Verhalten ist eine
   * gueltige Flaeche; ihre Form, Hoehe und Sichtbarkeit bleiben erhalten, und
   * ein Kunde, der das System spaeter wechselt, sieht die Flaeche weiter.
   *
   * Geprueft wird gegen `CONFIG.RegionBehavior.dataModels`, also gegen die
   * Anmeldung der LAUFENDEN Welt, nicht gegen eine Liste im Modul. Damit deckt
   * die Regel denselben Fall auch fuer Verhalten aus Fremdmodulen ab, die der
   * Kunde nicht installiert hat, und sie braucht keine Pflege, wenn ein System
   * einen neuen Typ nachlegt.
   *
   * Ist die Anmeldung nicht lesbar, wird NICHTS angefasst. Eine unbekannte
   * Fassung darf nicht dazu fuehren, dass wir alle Verhalten wegwerfen.
   */
  #regionVerhaltenSaeubern(scenes) {
    const bekannt = CONFIG?.RegionBehavior?.dataModels
    if (!bekannt || typeof bekannt !== "object") return

    let entfernt = 0
    const arten = new Set()
    for (const scene of (scenes || [])) {
      for (const region of (Array.isArray(scene?.regions) ? scene.regions : [])) {
        const verhalten = Array.isArray(region?.behaviors) ? region.behaviors : null
        if (!verhalten?.length) continue
        const behalten = verhalten.filter(b => {
          const typ = String(b?.type || "")
          if (typ && Object.prototype.hasOwnProperty.call(bekannt, typ)) return true
          arten.add(typ || "(ohne Typ)")
          return false
        })
        if (behalten.length === verhalten.length) continue
        entfernt += verhalten.length - behalten.length
        region.behaviors = behalten
      }
    }

    if (!entfernt) return
    // Der Zaehler ist eine Beigabe. Er darf eine Installation nicht kosten,
    // falls er einmal vor `#newResult()` gerufen wird.
    const t = this._result?.totals
    if (t) t.regionBehaviorsDropped = (t.regionBehaviorsDropped || 0) + entfernt
    console.warn(
      `BeneosNativeInstaller | ${entfernt} region behaviour(s) removed, type not registered in this world: ${[...arten].join(", ")}`
    )
  }

  /**
   * Die Verdeckungsart einer Kachel auf die Nummerierung der laufenden Foundry
   * bringen.
   *
   * FOUNDRY HAT ZWISCHEN 13 UND 14 UMNUMMERIERT, und die Aufzaehlung ist an
   * beiden Buehnen abgefragt, nicht aus dem Quelltext geschlossen:
   *
   *   13.351   NONE=0, FADE=1, RADIAL=3, VISION=4
   *   14.367   NONE=0, FADE=1, SURFACE=2, RADIAL=4, VISION=8
   *
   * `TileDocument.migrateData` auf V14 schiebt `occlusion.mode` unveraendert
   * nach `occlusion.modes` als `[mode]`. Es UEBERSETZT DEN WERT NICHT. Daraus
   * entstehen zwei verschiedene Schaeden, und nur einer davon ist laut:
   *
   *   3 (RADIAL alt) ist auf V14 kein gueltiges Listenglied. Die Kachel faellt
   *     durch die Schemapruefung, und weil `createDocuments` nicht wirft,
   *     sondern still verwirft, geht die GANZE Szene verloren.
   *   4 (VISION alt) kommt auf V14 durch und heisst dort RADIAL. Kein Fehler,
   *     keine Meldung, nur ein anderes Bild als gemeint.
   *
   * Gezaehlt am 2026-09-06 ueber alle 286 ausgelieferten Pakete: 54 Kacheln mit
   * 3 in 52 Szenen und 26 Paketordnern, dazu 88 Kacheln mit 4.
   *
   * WARUM HIER UND NICHT IM PAKET
   *
   * Das Modul unterstuetzt Foundry ab 13. Ein auf die neue Nummerierung
   * umgeschriebenes Paket wuerde V13-Kunden dieselben Szenen kosten: 8 ist auf
   * 13.351 gemessen ungueltig. Nur der Installer kennt die Fassung, unter der
   * gerade installiert wird, und kann deshalb beide richtig bedienen.
   *
   * WORAN ALT UND NEU ZU UNTERSCHEIDEN SIND
   *
   * An der Feldform. Ein Dokument aus der Zeit vor V14 fuehrt `occlusion.mode`,
   * ein neueres `occlusion.modes`. Gezaehlt am 2026-09-06: 0 von 286 Paketen
   * fuehren die neue Form. Wer `modes` mitbringt, wird nicht angefasst.
   *
   * Geschrieben wird weiterhin nach `mode`. Die Umwandlung in `modes` bleibt
   * damit Foundrys eigener Wanderung ueberlassen, und der V13-Weg bleibt
   * unveraendert.
   */
  #occlusionUebersetzen(scenes) {
    const generation = Number(game.release?.generation ?? String(game.version || "").split(".")[0])
    if (!Number.isFinite(generation) || generation < 14) return

    // Alte Nummerierung links, Nummerierung ab V14 rechts. 0 und 1 stehen
    // absichtlich nicht darin: sie sind in beiden Aufzaehlungen dasselbe.
    const UEBERSETZUNG = { 3: 4, 4: 8 }

    let geaendert = 0
    for (const scene of (scenes || [])) {
      for (const kachel of (Array.isArray(scene?.tiles) ? scene.tiles : [])) {
        const o = kachel?.occlusion
        if (!o || typeof o !== "object") continue
        if (Array.isArray(o.modes)) continue          // schon neu, nicht anfassen
        if (!Object.prototype.hasOwnProperty.call(o, "mode")) continue
        const neu = UEBERSETZUNG[Number(o.mode)]
        if (neu === undefined) continue
        o.mode = neu
        geaendert++
      }
    }

    if (!geaendert) return
    const t = this._result?.totals
    if (t) t.occlusionRenumbered = (t.occlusionRenumbered || 0) + geaendert
    console.log(`BeneosNativeInstaller | ${geaendert} tile occlusion value(s) renumbered for Foundry ${generation}`)
  }

  /**
   * Regenerate scene thumbnails. Native packs strip the author-world `thumb`
   * path (it would 404 in the customer world), so imported scenes arrive with no
   * thumb.
   *
   * Im Streaming wird dafuer NICHT gerendert. `Scene#createThumbnail` laedt jede
   * sichtbare Kachel und die Hintergrundtextur in voller Aufloesung, nur um
   * daraus 300x100 zu machen. Gemessen am 27.08.2026 ueber die Manifeste:
   * `bm_0011` zieht so 37,19 MB fuer 26 Vorschaubilder, `bm_0093b` 22,07 MB fuer
   * 13. Ein Release soll gestreamt rund 7 MB kosten, das Vorschaubild allein
   * kostet also das Fuenffache des ganzen Release.
   *
   * Stattdessen zeigt `thumb` auf das Standbild, das der Szenenumbau eine Zeile
   * vorher in den Hintergrund geschrieben hat. `thumb` ist ein FilePathField und
   * prueft nur die Dateiendung, eine Gate-Adresse auf `.webp` geht also durch;
   * dieselbe Adresse steht ohnehin schon in `background.src`. Das Verzeichnis
   * traegt `loading="lazy"` (V13 wie V14), holt also nur sichtbare Zeilen, und
   * die geholten Bytes sind kein Verlust: dieselbe Datei braucht die Szene beim
   * Oeffnen.
   *
   * Ohne Streaming bleibt es beim Rendern. Dort liegen die Dateien lokal, das
   * kostet keine Leitung.
   */
  async #regenerateSceneThumbs() {
    const scenes = this.#eigeneImportierteSzenen()
      .map(s => game.scenes?.get(String(s.id)))
      .filter(sc => sc && !sc.thumb)
    if (!scenes.length) return

    const total = scenes.length
    this.progress.revealPhase?.("thumbs", { status: "active", current: 0, total })

    // Erster Durchgang: fuer jede Szene versuchen, ihr Standbild zu benennen.
    // Was hier gelingt, kostet keine Rechnung; was nicht gelingt, geht in den
    // zweiten Durchgang und wird gerendert.
    const updates = []
    const rendern = []
    let fertig = 0
    let verkleinert = 0
    for (const scene of scenes) {
      const still = await this.#standbildFuer(scene)
      if (still) {
        // Liegt das Standbild oertlich, wird daraus ein echtes kleines
        // Vorschaubild. Siehe #kleinesVorschaubild: das kostet keine Leitung und
        // nimmt der Liste den Faktor 549. MO-159: mit Frist, sonst bleibt es
        // beim Standbild.
        const klein = await mitFrist(this.#kleinesVorschaubild(scene, still), SZENEN_FRIST_MS, `thumbnail of "${scene.name}"`).catch(() => "")
        if (klein) verkleinert += 1
        updates.push({ _id: scene.id, thumb: klein || still })
        this.progress.revealPhase?.("thumbs", { status: "active", current: ++fertig, total })
      } else rendern.push(scene)
    }
    if (updates.length) {
      try {
        await Scene.implementation.updateDocuments(updates)
      } catch (e) {
        console.warn("BeneosNativeInstaller | thumbnail assignment failed", e?.message || e)
      }
    }

    // Zweiter Durchgang, best-effort und nicht fatal: ein Videohintergrund ohne
    // Standbild bleibt ohne Vorschaubild, bis der Spielleiter die Szene oeffnet.
    // MO-159: mit Frist je Szene, und erst hier zaehlt die Szene im Fortschritt.
    // Vorher stand die Leiste schon voll, waehrend dieser Teil noch lief.
    for (const scene of rendern) {
      try {
        const t = await mitFrist(scene.createThumbnail(), SZENEN_FRIST_MS, `thumbnail of "${scene.name}"`)
        if (t?.thumb) await scene.update({ thumb: t.thumb })
      } catch (e) {
        console.warn(`BeneosNativeInstaller | thumbnail regen failed for "${scene.name}"`, e?.message || e)
      }
      this.progress.revealPhase?.("thumbs", { status: "active", current: ++fertig, total })
    }
    if (rendern.length || verkleinert) {
      console.log(`BeneosNativeInstaller | ${updates.length} scene preview(s) from still images, `
        + `${verkleinert} of them shrunk to a real thumbnail, ${rendern.length} rendered`)
    }
    this.progress.revealPhase?.("thumbs", { status: "done", current: total, total })
  }

  /**
   * Aus einem OERTLICHEN Standbild ein echtes kleines Vorschaubild machen.
   *
   * Warum das lohnt, gemessen am 05.11.2026 an einem Standbild von 3612x4200
   * und 2.114.480 Byte: `ImageHelper.createThumbnail` mit 300x100 und WebP gibt
   * **3852 Byte** in 23 ms bei warmem Zwischenspeicher, 505 ms beim ersten Mal.
   * Das ist der **Faktor 549** je Zeile der Szenenliste. Foundry legt seine
   * eigenen Vorschaubilder an derselben Stelle und in derselben Groessenordnung
   * ab, gemessen 6090 und 8090 Byte.
   *
   * Vorher zeigte `thumb` auf das Standbild selbst, und die Begruendung dafuer
   * steht in `#regenerateSceneThumbs`: ein Rendern der ganzen Szene zieht alle
   * Kacheln in voller Aufloesung, `bm_0011` so 37,19 MB fuer 26 Vorschaubilder.
   * **Das gilt weiter und wird hier nicht angetastet.** Dieser Weg rendert keine
   * Szene, er laedt genau eine Datei, und auch die nur, wenn sie oertlich liegt.
   *
   * **Eine entfernte Adresse geht unveraendert zurueck**, aus zwei Gruenden: ein
   * Abruf am Tor kostet Bytes gegen das Offline-Kontingent des Kunden, und die
   * Liste holt dank `loading="lazy"` ohnehin nur sichtbare Zeilen. Mit dem
   * Schalter `pin-stills` auf seiner Vorgabe liegt das Standbild oertlich, der
   * haeufige Fall ist also der guenstige.
   *
   * Scheitert etwas, gibt die Funktion leer zurueck und der Aufrufer bleibt beim
   * Standbild. Ein fehlendes Vorschaubild ist ein Schoenheitsfehler, ein
   * abgebrochener Installationslauf waere keiner.
   */
  async #kleinesVorschaubild(scene, quelle) {
    // Entfernte Adressen nicht anfassen. Ein oertlicher Pfad traegt kein Schema.
    if (/^[a-z][a-z0-9+.-]*:/i.test(String(quelle))) return ""
    const IH = foundry?.helpers?.media?.ImageHelper
    if (typeof IH?.createThumbnail !== "function" || typeof IH?.uploadBase64 !== "function") return ""
    try {
      const klein = await IH.createThumbnail(quelle, {
        width: 300, height: 100, format: "image/webp", quality: 0.8,
      })
      if (!klein?.thumb) return ""
      // Derselbe Ordner, den Foundry selbst benutzt, und derselbe Speicherort,
      // den der Installer fuer alles andere benutzt. **Nicht hart `"data"`:** ein
      // verwalteter Hoster fuehrt seinen eigenen Speicher, und ein Schreibvorgang
      // daneben landet dort, wo der Hoster nicht ausliefert, meldet aber Erfolg.
      const ordner = `worlds/${game.world.id}/assets/scenes`
      if (!(await this.#ensureDirOnce(ordner))?.ok) return ""
      const ergebnis = await IH.uploadBase64(klein.thumb, `${scene.id}-thumb.webp`, ordner, {
        storage: this._source, type: "image", notify: false,
      })
      return ergebnis?.path || ""
    } catch (e) {
      console.warn(`BeneosNativeInstaller | thumbnail shrink failed for "${scene.name}"`, e?.message || e)
      return ""
    }
  }

  /**
   * Die Adresse des Standbilds einer Szene, oder leer.
   *
   * Zwei Formen, eine Regel. Beim Streaming steht die Adresse des Standbilds
   * schon im Hintergrund, der Szenenumbau hat sie eine Zeile vorher dorthin
   * geschrieben. Im Download-Betrieb steht dort das Video, und der Nachbar
   * heisst nach der Beneos-Namensregel wie das Video mit der Endung `.webp`.
   * Dieselbe Regel, nach der der Packer das Standbild seit dem 27.08.2026
   * mitnimmt und nach der der Leser es beim Streamen sucht.
   *
   * Die Existenz wird BELEGT, nicht angenommen: `#headCheck` fragt den
   * endgueltigen Pfad und ist damit gegen jede Umschreibung aus
   * `_packagedRemap` und `_uploadRemap` unempfindlich, anders als ein Abgleich
   * gegen die geplanten Zieladressen.
   */
  async #standbildFuer(scene) {
    const quelle = hintergrundQuelle(scene) || standbildAusKachel(scene)
    if (!quelle) return ""
    if (!VIDEO_ENDUNG.test(quelle)) return quelle
    // Beim Streaming zeigt der Hintergrund nie auf ein Video; steht dort eines,
    // ist es der lokale Download-Fall.
    if (this._streamTargets?.size) return ""
    const nachbar = quelle.replace(VIDEO_ENDUNG, ".webp")
    return (await this.#bildVorhanden(nachbar)) ? nachbar : ""
  }

  /**
   * Liegt unter dieser Adresse wirklich eine Datei?
   *
   * Auf einem Hosting kann der Uploadweg eine vollstaendige Adresse
   * zurueckgeben. Seit stre-T-164 laesst routeAdresse sie zwar stehen, aber
   * `#headCheck` haengt "?_b=" an (das braeche eine fremde Adresse mit eigener
   * Abfrage) und wertet die Stub-Groesse aus. Eine vollstaendige Adresse wird
   * deshalb roh mit HEAD geprueft.
   */
  async #bildVorhanden(pfad) {
    if (!/^(https?:)?\/\//i.test(pfad)) return this.#headCheck(pfad)
    try {
      const r = await fetch(pfad, { method: "HEAD" })
      return r.ok && !/text\/html/i.test(r.headers.get("content-type") || "")
    } catch (_) { return false }
  }

  /**
   * Die Szenen aus Scene.json ohne die, die dieser Lauf als fremd abgewiesen
   * hat (MO-095). Abgewiesen heisst: nicht als unsere belegt, also eine fremde
   * Kundenszene oder eine eigene ohne Merker mit anderem Namen.
   */
  #eigeneImportierteSzenen() {
    const ab = this._abgewieseneSzenen || new Set()
    return (this._importedScenes || []).filter(s => !ab.has(String(s.id)))
  }

  /**
   * Persist the install + ping the download log, but only when at least one
   * scene was actually imported and the caller handed us release metadata.
   */
  /**
   * Die Karten dieses Release, in der schmalen Form fuer den Vermerk.
   *
   * WARUM DIE DATEIPFADE NICHT MITKOMMEN
   *
   * Der Vermerk liegt in einer Welt-Einstellung und wird bei jedem Start
   * mitgelesen. Gemessen ueber vier Releases machen die Pfade rund drei
   * Viertel der Groesse aus: mit ihnen waegt das groesste Release 18 KB, ohne
   * sie unter 3. Gebraucht werden sie erst beim Holen, und wer holt, ist
   * ohnehin online und hat das Manifest.
   *
   * Was hier steht, reicht fuer den Rechtsklick ohne Netz: welche Karte zu
   * einer Szene gehoert, wie sie heisst, und was sie wiegt. Die Groesse ist
   * noetig, weil das Menue vorher entscheiden muss, ob die Karte ueberhaupt
   * noch ins Kontingent passt.
   *
   * KARTEN OHNE IMPORTIERTE SZENE FALLEN WEG, UND ZWAR ABSICHTLICH
   *
   * Das Manifest fuehrt die Szenenkennungen des PAKETS. Sie ueberleben den
   * Import, weil der Installer die Dokumente mit ihrer eigenen `_id` anlegt;
   * `findAssetIdByScene` arbeitet seit Wochen darauf. Sollte sich das je
   * aendern, findet der Abgleich unten nichts, `karten` bleibt leer, und der
   * Rechtsklick fragt wieder das Tor. Ein falscher Eintrag waere schlimmer als
   * gar keiner: er zeigte auf eine Szene, die es nicht gibt.
   */
  #kartenFuerVermerk(sceneIds) {
    const m = this._streamManifest
    if (!m || !Array.isArray(m.places) || !m.places.length) return []
    const vorhanden = new Set(sceneIds)
    const groesse = new Map()
    for (const e of (m.entries || [])) if (e?.key) groesse.set(String(e.key), Number(e.bytes) || 0)

    const out = []
    for (const p of m.places) {
      if (!p || !Array.isArray(p.scenes)) continue
      const meine = p.scenes.map(String).filter(id => vorhanden.has(id))
      if (!meine.length) continue
      out.push({
        id:     String(p.id || ""),
        name:   String(p.name || p.id || ""),
        bytes:  (p.files || []).reduce((s, f) => s + (groesse.get(String(f)) || 0), 0),
        scenes: meine,
      })
    }
    return out
  }

  /**
   * Die Zielpfade dieses Laufs, entdoppelt, fuer jede Installationsart.
   *
   * WARUM JETZT IMMER
   *
   * Bis zum 2026-09-06 schrieb diese Stelle die Liste nur beim Streaming, mit
   * dem Argument, ein heruntergeladenes Release beschreibe sich ohnehin ueber
   * den ScenePacker. Das stimmt nur mit Verbindung. `#packageIdFor` im
   * Deinstallierer fragt den Katalog, und das ist ein Netzaufruf; ohne Netz
   * loest KEIN fremder Vermerk auf, der Rueckfall auf `targets` findet bei
   * heruntergeladenen Releases nichts, und ein einziger solcher Vermerk setzt
   * das Dateiraeumen fuer den ganzen Lauf aus.
   *
   * Gemessen in der V14-Pruefwelt, Katalog stummgeschaltet und ein echter
   * Deinstallationslauf gefahren: alle sieben heruntergeladenen Vermerke
   * scheiterten, `filesCleared: 0`, `bytesFreed: 0`. Genau der Fall, fuer den
   * der Rueckfall gebaut wurde, und genau dort war er leer.
   *
   * DER PREIS IST GEMESSEN, NICHT GESCHAETZT. Die alte Begruendung nannte
   * "rund ein Megabyte bei fuenfzig Releases". Gemessen sind 86 Bytes je Pfad
   * und rund 11 KB je heruntergeladenem Release, also gut ein halbes Megabyte
   * bei fuenfzig. Ein gemeinsames Praefix je Release wuerde davon nur 25,5
   * Prozent sparen und dafuer ein zweites Format und eine Wanderung kosten;
   * das lohnt bei diesem Verhaeltnis nicht.
   *
   * Bei einer auf eine Karte verengten Installation beschreibt der Vermerk nur
   * diese Karte. Ein spaeterer Lauf ueber das ganze Release ueberschreibt den
   * Eintrag, weil `recordInstall` je Release-Variante einen Schluessel fuehrt
   * und nicht anhaengt: der Vermerk beschreibt den letzten Stand, nicht die
   * Summe aller Laeufe.
   */
  #zielpfadeFuerVermerk() {
    // NULL UND LEERE LISTE SIND HIER VERSCHIEDENE AUSSAGEN, UND SIE WAREN ES
    // BIS ZUM 31.08.2026 NICHT.
    //
    // Vorher gab diese Stelle in beiden Faellen `[]` zurueck. `recordInstall`
    // schrieb eine leere Liste nicht, und `findTargets` gab danach null. Fuer
    // ein heruntergeladenes Release war das richtig, denn dort ist die Liste
    // wirklich unbekannt. Fuer ein vollstaendig gestreamtes Release war es
    // falsch: seine Liste IST leer, und der Deinstallierer las das als "ich
    // weiss es nicht" und verweigerte ohne Netz die Arbeit.
    //
    // null  = unbekannt, der Deinstallierer muss das Manifest holen
    // []    = bekannt, dieses Release hat keine eigenen Dateien auf der Platte
    //
    // `_zielpfade` wird im allgemeinen Teil des Laufs gesetzt, aus
    // `installAssets` und damit aus dem, was dieser Lauf wirklich geschrieben
    // hat. Es ist also fuer beide Installationsarten gefuellt; nur die
    // Bedingung davor hat es beim Herunterladen weggeworfen.
    //
    // Bleibt `_zielpfade` ungesetzt, ist der Lauf nicht bis dorthin gekommen.
    // Dann ist die Liste ehrlich UNBEKANNT und nicht leer: eine leere Liste
    // hiesse "dieses Release haelt keine Datei", und der Deinstallierer duerfte
    // danach fremde Dateien stutzen.
    if (!Array.isArray(this._zielpfade)) return null
    return [...new Set(this._zielpfade)]
  }

  /**
   * Die Dokumente des Pakets in der Form, die der Deinstallierer braucht.
   *
   * Er baut sie sonst aus dem Manifest, und das kommt vom Tor. Diese Fassung
   * kommt aus dem Lauf, der die Dokumente angelegt hat, und braucht danach
   * keine Verbindung mehr.
   *
   * Nur Kennungen, kein Inhalt. Der Deinstallierer liest ohnehin nichts
   * anderes: er loescht Dokumente ueber ihre Kennung, raeumt Ordner nur wenn
   * sie danach leer sind, und nimmt aus einer geteilten Playlist genau die
   * Klaenge dieses Release heraus.
   *
   * Gibt `null`, wenn nichts aufgezeichnet wurde. Null heisst "ich weiss es
   * nicht" und ist nicht dasselbe wie eine leere Liste; der Leser muss
   * unterscheiden koennen, ob ein Release keine Journale hat oder ob der
   * Vermerk aus der Zeit vor diesem Feld stammt.
   */
  #dokumenteFuerVermerk() {
    const byPath = this._packDocIds?.byPath || {}
    const playlists = this._packDocIds?.playlists || []
    const pfade = Object.keys(byPath)
    if (!pfade.length && !playlists.length) return null
    const raus = { byPath: {}, playlists }
    for (const p of pfade) {
      if (byPath[p]?.length) raus.byPath[p] = byPath[p]
    }
    return raus
  }

  async #recordInstallIfAny() {
    if (!this.record?.releaseDir) return
    // MO-095: eine abgewiesene fremde Szene verlaesst den Vermerk in jeder
    // Variante dieses Release, auch wenn der Lauf sonst nichts installiert hat.
    // Bis 14.4.13 kam sie hinein, und die Vereinigung in recordInstall hielte
    // sie fuer immer fest.
    if (this._abgewieseneSzenen?.size) {
      try { await BeneosInstallState.fremdeSzenenVergessen(this.record.releaseDir, [...this._abgewieseneSzenen]) }
      catch (err) { console.warn("BeneosNativeInstaller | foreign scenes not removed from the install record", err?.message || err) }
    }
    const sceneIds = this.#eigeneImportierteSzenen().map(s => String(s.id)).filter(Boolean)
    if (!sceneIds.length) return
    try {
      // Signatur und Stand fuer den Vermerk (MO-103). Was ein uebersprungener
      // oder ein auf Szenen verengter Lauf vermerkt, regelt `vermerkStand`.
      const stand = vermerkStand({
        prior: this._prior, uebersprungen: !!this._skipSource, packStand: this._packStand,
        frischeSignatur: this._frischeSignatur, katalogSignatur: this.record.contentSignature,
        verengt: !!this._sceneScope,
      })
      // Der Modus wird an der Wirkung abgelesen, nicht am Schalter.
      //
      // `_streamTargets` fuellt sich ausschliesslich im Streaming-Zweig von
      // #loadPackInfo, und es enthaelt genau die Dateien, die NICHT auf die
      // Platte gehen. Ist es leer, liegt alles lokal, ganz gleich ob der
      // Schalter an war: die vorsichtige Variante des Streamings laedt
      // bewusst alles herunter und muss beim Entfernen wie ein gewoehnlicher
      // Download behandelt werden.
      await BeneosInstallState.recordInstall({
        releaseDir:      this.record.releaseDir,
        variant:         this.record.variant || "",
        assetId:         this.record.assetId || "",
        sceneIds,
        sourceSignature: stand.sourceSignature,
        packStand:       stand.packStand,
        sceneCount:      sceneIds.length,
        mode:            this._streamTargets?.size > 0 ? "stream" : "download",
        // Karten fuer den Rechtsklick ohne Netz, Zielpfade fuer das Entfernen
        // ohne Netz. Beide standen in diesem Lauf ohnehin zur Verfuegung und
        // waren bisher nur nicht aufgehoben worden.
        karten:          this.#kartenFuerVermerk(sceneIds),
        targets:         this.#zielpfadeFuerVermerk(),
        // Der Anzeigename, damit der Offline-Reiter ohne Katalog eine Kachel
        // beschriften kann.
        //
        // ERST DER VERMERKNAME, DANN DAS FENSTERSCHILD. `this.label` traegt
        // die Variantenklammer, weil das Fortschrittsfenster sie zeigen soll;
        // im Vermerk steht die Variante als eigenes Feld daneben, und beides
        // zusammen ergab im Offline-Reiter "Bone Brambles (0114) (4K)".
        displayName:     this.record?.displayName || this.label || "",
        // Die Dokumente des Pakets, damit das Entfernen ohne Netz nicht auf
        // halbem Weg stehenbleibt.
        docs:            this.#dokumenteFuerVermerk(),
        // Was am Laufende fehlt, damit der naechste Lauf es nachholt. Auf The
        // Forge gibt es keinen HEAD-Durchgang, ohne diesen Vermerk blieb eine
        // gescheiterte Datei dort fuer immer weg (TICK-17).
        // recordInstall vereinigt mit dem Vermerk im Augenblick des Schreibens.
        luecken: {
          erledigt:       this._erledigt,
          fehlgeschlagen: this._result.assetFailures.map(f => f.target),
          releaseZiele:   this._sceneScope ? null : this._laufZiele,
        },
      })
    } catch (e) {
      console.warn("BeneosNativeInstaller | recordInstall failed", e)
    }
    try {
      const labelVariant = this.record.variant === "HD" ? "Foundry_HD"
                         : this.record.variant === "4K" ? "Foundry_4K" : ""
      beneosLogModuleInstall({ assetId: this.record.assetId || "", variant: labelVariant,
        sceneCount: sceneIds.length, interaction: this.erwerbsvorgang })
    } catch (_) {}
  }

  // ---- Beneos-Creatures (second install layer) -----------------------------

  /**
   * Die Beneos-Kreaturen, die diese Installation aus der Cloud holt.
   *
   * Quelle ist `flags["beneos-module"].creatureInstaller.beneosCreatures[]` der
   * Zielszenen. Freie Kreaturen tragen keinen `tokenKey`, liegen als Actor im
   * Paket und kommen hier nicht vor.
   *
   * **Nur was einer freien Kreatur eins zu eins zugewiesen ist.** Alles andere
   * in der Lade ist ein Vorschlag fuer den Spielleiter und kostete Leitung und
   * Platte fuer Kreaturen, die er vielleicht nie benutzt. Wer eine haben will,
   * holt sie sich in der Lade einzeln oder ueber "Place Beneos Creatures on
   * Map", und dieser Weg installiert nach, was fehlt.
   *
   * Massstab ist `zuInstallierendeSchluessel()`. Sie ist BEWUSST enger als die
   * ALT-Markierung der Lade: die Lade beantwortet "gehoert das zum Entwurf",
   * hier zaehlt "muss das vorab auf die Platte". Warum das gefahrlos ist,
   * steht mit der Messung im Kopf von `alternativen.mjs`.
   *
   * Betreiberentscheid vom 15.09.2026. Davor nahm dieser Zweig JEDEN Eintrag
   * mit `tokenKey` mit; gemessen ueber alle 143 Pakete waren das 249
   * verschiedene Kreaturen statt 31, im Mittel 7,6 je Release statt 0,4.
   *
   * Die Vereinigung ueber die Szenen ist gewollt: eine Kreatur, die in
   * irgendeiner Zielszene zugewiesen ist, gehoert zur Installation, auch wenn
   * sie in einer anderen nur vorgeschlagen wird.
   */
  async #collectBeneosCreatureKeys(jsons) {
    const arr = await this.#szenenDokumente(jsons)
    if (!arr.length) return []
    const want = (this._targetSceneIds?.length) ? new Set(this._targetSceneIds.map(String)) : null
    const keys = new Set()
    for (const sc of arr) {
      if (want && !want.has(String(sc?._id))) continue
      const ci = sc?.flags?.["beneos-module"]?.creatureInstaller
      for (const k of zuInstallierendeSchluessel(ci)) keys.add(k)
    }
    return [...keys]
  }

  /**
   * Second install layer: import the scenes' referenced Beneos creatures from
   * the cloud when the user is an active token-patron. Non-patrons get the info
   * block (grey + red X) and the standard map import stands. Actors-only — the
   * Creature-Drawer handles placement when a scene is opened.
   */
  async #installBeneosCreatures() {
    let keys = this._creatureKeys ?? []
    if (!keys.length) return   // no creature block for releases without Beneos creatures

    const cloud = game.beneos?.cloud
    const isPatron = !!cloud?.hasCampaignAccess?.("tokens")
    this.progress.setCreatureBlock?.({ present: true, isPatron, count: keys.length, installed: 0,
      state: isPatron ? "active" : "skipped" })

    if (!isPatron || typeof cloud?.importTokenFromCloud !== "function") {
      this.progress.revealPhase?.("creatures", { status: "skipped", current: 0, total: keys.length })
      this._result.creatures = { present: true, patron: isPatron, installed: 0, total: keys.length }
      return
    }

    // Buendelweite Entdopplung, NACH der Patron-Pruefung und VOR jeder
    // weiteren Pruefung: der Hinweisblock fuer Nicht-Patrone nennt weiterhin
    // alle Kreaturen des Releases, auch wenn ein frueheres Paket dieselben
    // schon genannt hat, und was hier herausfaellt, kostet darunter keine
    // Rechte- und keine Aktualitaetspruefung mehr.
    //
    // Ohne diese Entdopplung nennt jedes der sieben Pakete eines Bundles
    // dieselbe Kreatur erneut, und jede Nennung kostet mindestens eine
    // Verzeichnisabfrage. Das Set gehoert dem Buendellauf; bei einem
    // Einzelrelease ist es null, dort deckt die Entdopplung innerhalb dieses
    // einen Pakets bereits alles ab.
    if (this.kreaturenLauf) {
      const frisch = keys.filter(k => !this.kreaturenLauf.has(k))
      if (!frisch.length) {
        this.progress.revealPhase?.("creatures", { status: "skipped", current: 0, total: 0 })
        this._result.creatures = { present: true, patron: true, installed: 0, skipped: 0,
          total: keys.length, schonImLauf: keys.length }
        this.progress.setCreatureBlock?.({ present: true, isPatron: true, count: keys.length,
          installed: keys.length, state: "done" })
        return
      }
      keys = frisch
    }

    // Zugriff je Kreatur, nicht je Konto. Der kontoweite `hasCampaignAccess`
    // sagt nur, dass ueberhaupt ein Zugang zur Kreaturen-Kampagne besteht.
    // Monatsbelohnungen haengen dagegen an dauerhaften Anrechten: ein Patron
    // ohne Anrecht bekam hier bisher eine Anfrage, die der Server zu Recht
    // ablehnte. Dieselbe Pruefung benutzt die Lade seit dem 24.08.2026.
    // Ein Uebersprungenes ist KEIN Fehlschlag und gehoert nicht in den Bericht.
    //
    // ZWEI GRUENDE, ZWEI ZAHLEN. `uebersprungen` heisst kein Anrecht,
    // `schonAktuell` heisst steht schon unveraendert in der Welt. Unter einer
    // Zahl waere nicht mehr zu sehen, ob eine Ueberspringpruefung zu viel
    // ueberspringt oder ob einem Kunden etwas fehlt.
    const holbar = []
    let uebersprungen = 0
    let schonAktuell = 0
    for (const key of keys) {
      // Schon unveraendert in der Welt: nicht holen, nicht fragen. Das spart
      // den Abruf UND den Dublettendialog, der sonst je Kreatur einmal kam.
      if (this.#kreaturAktuell(key)) { schonAktuell += 1; continue }
      let zustand = "ok"
      try { zustand = cloud.getTokenAccessState?.(key) ?? "ok" } catch (_) {}
      if (zustand === "ok") holbar.push(key)
      else uebersprungen += 1
    }
    if (uebersprungen) {
      console.log(`BeneosNativeInstaller | ${uebersprungen} Beneos creature(s) skipped: no grant for this user`)
    }
    if (schonAktuell) {
      console.log(`BeneosNativeInstaller | ${schonAktuell} Beneos creature(s) already current in this world, not fetched`)
    }

    const total = holbar.length
    this.progress.setCreatureBlock?.({ present: true, isPatron: true, count: total, installed: 0, state: "active" })
    if (!total) {
      this.progress.revealPhase?.("creatures", { status: "skipped", current: 0, total: 0 })
      this._result.creatures = { present: true, patron: true, installed: 0, total: 0, skipped: uebersprungen, aktuell: schonAktuell }
      this.progress.setCreatureBlock?.({ present: true, isPatron: true, count: 0, installed: 0, state: "done" })
      return
    }

    this.progress.revealPhase?.("creatures", { status: "active", current: 0, total })
    this.progress.handleStatusMessage?.(`Adding ${total} Beneos creature(s)`)
    let ok = 0
    for (let i = 0; i < total; i++) {
      const key = holbar[i]
      try {
        // scene_install: diese Kreatur kam mit der Karte, sie wurde nicht gesucht.
        const ergebnis = await cloud.importTokenFromCloud(key, undefined, false,
          { gated: true, surface: "scene_install", interaction: this.erwerbsvorgang })
        // Der Server hat sie als schon aktuell abgelehnt. Kein Fehlschlag,
        // und derselbe Grund wie bei `#kreaturAktuell` oben, nur eine Stufe
        // spaeter bemerkt.
        if (ergebnis?.skipped === true) schonAktuell += 1
        // Erst NACH dem Versuch vermerken. Traegt man den Schluessel vorher
        // ein, gilt eine Kreatur, die im ersten Paket scheitert, fuer die
        // restlichen sechs Pakete des Bundles als erledigt und bekommt keinen
        // zweiten Anlauf mehr.
        this.kreaturenLauf?.add(key)
      } catch (e) {
        console.warn("BeneosNativeInstaller | Beneos creature install failed", key, e?.message || e)
        this._result.docFailures.push({ type: "creature", id: key, error: String(e?.message || e) })
      }
      // Gezaehlt wird, was danach wirklich in der Welt steht. Eine Ablehnung
      // durch den Server wirft NICHT, sie loest die Zusage normal auf; wer dem
      // Rueckgabewert glaubt, meldet einen Erfolg, den es nicht gab.
      if (this.#kreaturInWelt(key)) ok += 1
      this.progress.revealPhase?.("creatures", { status: "active", current: i + 1, total })
      this.progress.setCreatureBlock?.({ present: true, isPatron: true, count: total, installed: ok, state: "active" })
    }
    if (schonAktuell > 0) {
      console.log(`BeneosNativeInstaller | creatures: ${ok} fetched, ${schonAktuell} already current`)
    }
    this.progress.revealPhase?.("creatures", { status: "done", current: total, total })
    this._result.creatures = { present: true, patron: true, installed: ok, total, skipped: uebersprungen, aktuell: schonAktuell }
    this.progress.setCreatureBlock?.({ present: true, isPatron: true, count: total, installed: ok, state: "done" })
  }

  /** Steht die Kreatur zu diesem Schluessel als Weltaktor da? */
  #kreaturInWelt(key) {
    try {
      return !!game.actors?.find(a => a.flags?.world?.beneos?.tokenKey === key)
    } catch (_) { return false }
  }

  /**
   * Liegt diese Kreatur schon unveraendert in der Welt?
   *
   * Verglichen wird die Inhaltssignatur, die der Katalog ohnehin fuehrt
   * (`getTokenHash`, aus `availableContent`, ohne einen einzigen Abruf) gegen
   * die, die beim Anlegen am Weltaktor vermerkt wurde. Sind beide gleich, gibt
   * es nichts zu holen und nichts zu fragen: die Kreatur ist dieselbe, ihre
   * Kennung ist dieselbe, und die Szene findet sie darueber.
   *
   * Betreiber am 02.09.2026: ein Ueberschreiben lohnt nur, wenn sich die
   * Kreatur unterscheidet. Sonst soll gar nicht erst geladen werden.
   *
   * VORSICHTIG IN DIE FALSCHE RICHTUNG. Fehlt eine der beiden Signaturen, ist
   * "unveraendert" nicht belegt, und dann wird geholt wie bisher. Ein
   * Altbestand ohne Signatur darf nicht stillschweigend als aktuell gelten.
   */
  #kreaturAktuell(key) {
    try {
      const cloud = game.beneos?.cloud
      const soll = String(cloud?.getTokenHash?.(key) || "")
      if (!soll) return false
      const actor = game.actors?.find(a => a.flags?.world?.beneos?.tokenKey === key)
      if (!actor) return false
      const ist = String(actor.flags?.world?.beneos?.contentSignature || "")
      if (!ist) return false
      return ist === soll
    } catch (_) { return false }
  }

  // Pack-Actors sind dnd5e-authored. In fremden Systemen (pf2e, pf1, ...)
  // wirft das 1:1-Anlegen "Failed data preparation" beim Dokument-Init
  // (z.B. system.traits.size als String "med" im pf2e-DataModel). Deshalb
  // wird der Actor dort auf ein System-Geruest reduziert: fuer pf2e das
  // generic_npc_pf2.json aus dem Cloud-Token-Pfad, sonst ein leerer Actor
  // des system-eigenen npc-Typs (Schema-Defaults fuellen den Rest).
  // _id, Name, Bild, prototypeToken (Core-Schema, systemneutral), folder
  // und flags bleiben erhalten, damit Szenen-Referenzen und das
  // creatureInstaller-Flag weiter aufloesen.
  async #swapActorsForForeignSystem(arr) {
    let template = null
    if (game.system.id === "pf2e") {
      try {
        const r = await fetch("modules/beneos-module/scripts/generic_npc_pf2.json")
        template = await r.json()
      } catch (e) {
        console.warn("BeneosNativeInstaller | generic_npc_pf2.json unavailable, falling back to bare npc", e)
      }
    }
    const types = (game.documentTypes?.Actor || []).filter(t => t !== "base")
    const npcType = template?.type || (types.includes("npc") ? "npc" : (types[0] || "npc"))
    return arr.map(src => {
      if (!src || typeof src !== "object") return src
      const out = template ? foundry.utils.deepClone(template) : {}
      out._id = src._id
      out.name = src.name
      out.type = npcType
      if (src.img) out.img = src.img
      if (src.prototypeToken) out.prototypeToken = foundry.utils.deepClone(src.prototypeToken)
      if (src.folder !== undefined) out.folder = src.folder
      if (src.flags) out.flags = foundry.utils.deepClone(src.flags)
      if (src.ownership) out.ownership = src.ownership
      if (src.sort !== undefined) out.sort = src.sort
      return out
    })
  }

  // ---- Result + environment ------------------------------------------------

  #newResult() {
    return {
      packageId: this.packageId,
      label:     this.label,
      env:       this.#envFingerprint(),
      totals:    { assets: 0, ok: 0, repaired: 0, failed: 0, docsCreated: 0, docsUpdated: 0, docsSkippedExisting: 0, docsFailed: 0, packagedAssets: 0, convertedUploads: 0, bytes: 0 },
      assetFailures: [], // {target, category, attempts, lastError}
      docFailures:   [], // {type, id, error}
      keptScenes:    [], // MO-095 B1: {id, name}, vom Kunden behalten, kein Fehler
      preflight:     null,
      fatalCategory: null,
      fatalError:    null,
      // The Forge's per-file ceiling in bytes, so the report can quote the
      // customer's OWN number instead of a plan table that may have moved.
      forgeUploadLimit: null,
    }
  }

  #envFingerprint() {
    const forge = (typeof ForgeVTT !== "undefined" && ForgeVTT?.usingTheForge) ? "yes" : "no"
    return {
      foundry: game.version ?? "?",
      system:  `${game.system?.id ?? "?"}@${game.system?.version ?? "?"}`,
      module:  game.modules?.get("beneos-module")?.version ?? "?",
      forge,
      world:   game.world?.id ?? "?",
    }
  }

  #recordAssetFailure(target, category, error) {
    let e = this._result.assetFailures.find(f => f.target === target)
    if (!e) { e = { target, category, attempts: 0, lastError: "" }; this._result.assetFailures.push(e) }
    e.category  = category
    e.attempts += 1
    e.lastError = String(error?.message || error || "")
    this.progress.handleFailureCount?.(this._result.assetFailures.length)
  }

  #clearAssetFailure(target) {
    const i = this._result.assetFailures.findIndex(f => f.target === target)
    if (i >= 0) this._result.assetFailures.splice(i, 1)
    this.progress.handleFailureCount?.(this._result.assetFailures.length)
  }

  // ---- Manifest classification + refresh -----------------------------------

  /**
   * Resolve the packInfo map for the active source.
   *  - cloud: signed-URL map from BeneosScenePacker.getPackInfo (value = URL).
   *  - zip:   value === relPath (the ZIP entry key) so #fetchAsset reads bytes
   *           straight from `this._zipEntries`. The rest of the pipeline is the
   *           same, so unpack + storage stay byte-identical to a cloud install.
   */
  async #loadPackInfo() {
    // Beneos Stream. The heavy files never enter packInfo, so nothing downloads
    // them; their addresses are applied to the documents further down
    // (#importDocuments). Ohne Schluessel oder mit abgeschaltetem Modus gibt es
    // diesen Zweig nicht. See scripts/stream/stream-install.mjs.
    const stream = globalThis.BeneosStream
    // `enabled()`, seit dem 2026-09-03. Vorher stand hier `mayRun()`, weil die
    // Beta zusaetzlich eine Zustimmung des Spielleiters verlangte. Die gibt es
    // nicht mehr: Streaming ist die normale Auslieferung, und die einzige
    // Bedingung ist, dass Modus und Schluessel stehen.
    //
    // EINE BESCHREIBUNG FRAGT DEN SCHALTER NICHT.
    //
    // Seit dem 28.08.2026 kann `describePack` sagen, wie ein Release damals
    // installiert wurde. Der Schalter von heute beantwortet eine andere Frage
    // und lag bis dahin in beide Richtungen falsch: mit eingeschaltetem
    // Streaming behielt ein heruntergeladenes Release alle schweren Dateien,
    // waehrend der Dialog den Platz versprach; ohne Streaming bekam ein
    // gestreamtes Release eine volle Pfadliste, die es so nie gab.
    //
    // Unbekannt ("") nimmt bewusst den vollen Weg. Er ist die sichere
    // Obermenge: Dateien, die nicht auf der Platte liegen, werden beim
    // Raeumen ohnehin uebersprungen.
    const beschreibt = typeof this._describeMode === "string"
    const perStream = beschreibt
      ? (this._describeMode === "stream" && Boolean(stream?.loadStreamManifest))
      : Boolean(stream?.enabled?.())
    if (perStream && this.source?.kind !== "zip") {
      const { release, variant } = stream.releaseFromPackage(this.packageId)
      const manifest = await stream.loadStreamManifest(release, variant)
      const built = stream.buildStreamPack(manifest, release, variant)
      this._streamTargets = built.streamTargets
      // Das groesste Stueck, das dieser Lauf wirklich auf die Platte schreibt.
      // Die Vorabsonde probt damit die Groesse, um die es geht, statt einer
      // festen Zahl. Siehe #preflightSizeCheck.
      this._localMaxBytes = built.localMaxBytes || 0
      // Fuer den Installationsvermerk aufheben. Hier ist die einzige Stelle im
      // ganzen Lauf, an der das Manifest vorliegt, und ohne es waere die
      // Kartenzuordnung spaeter nur noch ueber einen zweiten Abruf zu haben.
      this._streamManifest = manifest
      console.log(`Beneos Stream | ${release}/${variant} | mode ${built.download ? "download" : "stream"} | `
        + `${built.streamTargets.size} files stay remote `
        + `(${Math.round(built.edgeBytes / 1048576)} MB per release, `
        + `${Math.round((built.sharedBytes || 0) / 1048576)} MB shared), `
        + `${Math.round(built.localBytes / 1048576)} MB installed, ${built.skipped || 0} not shipped`)
      return built.packInfo
    }
    if (this.source?.kind === "zip") {
      const entries = (this.source.entries instanceof Map)
        ? this.source.entries
        : new Map(Object.entries(this.source.entries || {}))
      this._zipEntries = entries
      const packInfo = {}
      for (const relPath of entries.keys()) packInfo[relPath] = relPath
      return packInfo
    }
    const mgr = window.BeneosScenePacker
    if (!mgr) throw new Error("BeneosScenePackerManager missing")
    return await mgr.getPackInfo(this.packageId)
  }

  /**
   * Split the packInfo URL map into assets[] (binary uploads) and jsons{}
   * (document collections). Also index every URL by its target/relPath so a
   * signed-URL refresh (#refreshManifestFor) can hand back a fresh URL.
   */
  #classifyPack(packInfo) {
    const assets = []
    const jsons  = {}
    this._urlByTarget = new Map()
    this._packagedRemap = new Map()
    for (const [relPath, url] of Object.entries(packInfo)) {
      if (relPath === "mtte.json" || relPath === "beneos-pack-manifest.json") continue
      // ZIP directory entries (name ends with "/") are folders, not files: no
      // bytes to install, and "data/assets/" itself would register the empty
      // string in _packagedRemap, which then rewrites EVERY empty document
      // field into a path (real-world case: all 123 CoS landing-page actors
      // rejected by dnd5e formula validation). 99 of 282 archive ZIPs carry
      // such entries (7-Zip style packing), so skip them outright.
      if (relPath.endsWith("/")) continue
      if (relPath.startsWith("data/assets/")) {
        const { target, rawRel, gepackt } = installZiel(relPath)
        // Self-contained relocation: anything that did NOT land in a beneos_assets
        // namespace (modules/<id>/…, worlds/<author-world>/… scene thumbs,
        // icons/…, systems/…) is bundled by the pack. We must NOT write it back
        // into modules/ or systems/ (Foundry warns that's unsafe and a package
        // update would wipe it), so installZiel relocates it under the packaged
        // namespace and we remember the original->packaged mapping so
        // #importDocuments rewrites the document references to match. Shared
        // paths across releases map to the same target. A file is normally
        // uploaded again even if it already exists (#transferOne), so the
        // release installed last wins. Two cases skip: a whole release that is
        // up to date and complete (_skipSource), and on a retry a large file
        // whose size on the server matches the pack manifest (#liegtSchon).
        if (gepackt) {
          this._packagedRemap.set(stripLeadSlash(rawRel), target)
          this._result.totals.packagedAssets = (this._result.totals.packagedAssets || 0) + 1
        }
        assets.push({ url, target, relPath })
        this._urlByTarget.set(target, url)
        continue
      }
      if (relPath.startsWith("data/") && relPath.endsWith(".json")) {
        jsons[relPath] = url
        this._urlByTarget.set(relPath, url)
        continue
      }
      // thumbs/cover/other -> skipped (Foundry regenerates thumbs; cover shown by hero)
    }
    return { assets, jsons }
  }

  /**
   * Punkt 7: resolve a scene scope from the pack's per-scene manifests
   * (`.scenes/<slug>.json`). Each manifest carries the scene's Foundry
   * document id (scene_id) and the exact asset files[] for that scene. We
   * union scene + sibling, restrict the install asset list to those files,
   * and remember the scene ids so #importDocuments imports only those scenes.
   * Returns null when no manifest could be read (caller falls back to full).
   */
  async #resolveSceneScope(packInfo, assets) {
    const wantPaths = new Set()
    const sceneIds  = new Set()
    let primarySceneId = null   // Task E: the clicked scene (first slug) , Open target
    for (let si = 0; si < this.sceneSlugs.length; si++) {
      const slug = this.sceneSlugs[si]
      const rel = `.scenes/${slug}.json`
      const url = packInfo[rel]
      if (!url) { console.warn("BeneosNativeInstaller | scene manifest missing", rel); continue }
      try {
        const blob = await this.#fetchAsset(url, rel)
        const man  = JSON.parse(await blob.text())
        if (man?.scene_id) {
          sceneIds.add(String(man.scene_id))
          if (si === 0) primarySceneId = String(man.scene_id)
        }
        for (const f of (Array.isArray(man?.files) ? man.files : [])) {
          if (f?.path) wantPaths.add(String(f.path))
        }
      } catch (e) {
        console.warn("BeneosNativeInstaller | scene manifest fetch failed", rel, e?.message || e)
      }
    }
    if (!wantPaths.size && !sceneIds.size) return null

    // ---- Task F: document DEPENDENCY CLOSURE -------------------------------
    // A scene is not self-contained on its own: its Note pin icons point at
    // JournalEntry documents (POI teleporters, handouts), it may link a journal
    // + an ambient playlist, and its tokens reference actors. Installing only
    // the Scene leaves those notes/handouts dangling , a real integrity bug.
    // So we pull the closure of referenced documents, their folder chains, and
    // the assets THEY reference (e.g. handout images), on top of the scene's
    // own manifest assets.
    const loadDocs = async (rel) => {
      const url = packInfo[rel]
      if (!url) return []
      try {
        const raw = JSON.parse(await (await this.#fetchAsset(url, rel)).text())
        return Array.isArray(raw) ? raw : Object.values(raw || {})
      } catch (e) { console.warn("BeneosNativeInstaller | could not read", rel, e?.message || e); return [] }
    }

    // Ueber den Merker, nicht ueber loadDocs: dieselbe Datei holt die
    // Kreatursammlung gleich noch einmal.
    const sceneDocs = (await this.#szenenDokumente(packInfo)).filter(d => sceneIds.has(String(d?._id)))

    const journalIds = new Set(), playlistIds = new Set(), actorIds = new Set()
    for (const sc of sceneDocs) {
      for (const n of (Array.isArray(sc?.notes) ? sc.notes : [])) {
        if (n?.entryId) journalIds.add(String(n.entryId))
      }
      if (sc?.journal)  journalIds.add(String(sc.journal))
      if (sc?.playlist) playlistIds.add(String(sc.playlist))
      for (const t of (Array.isArray(sc?.tokens) ? sc.tokens : [])) {
        if (t?.actorId) actorIds.add(String(t.actorId))
      }
      // Drawer-Modell: Szenen liefern ihre Kreaturen nicht mehr als platzierte
      // Tokens, sondern im creatureInstaller-Flag. Die dort referenzierten
      // SRD-Actors gehoeren zur Szenen-Closure, sonst fehlen sie dem Drawer
      // nach einem Einzelszenen-Install.
      //
      // NUR srdCreatures. Beneos-Kreaturen gehoeren nicht ins Kartenpaket,
      // sie kommen ueber #installBeneosCreatures aus der Cloud und nur fuer
      // Unterstuetzer. Stand hier auch beneosCreatures, holte ein
      // Einzelszenen-Install einen faelschlich mitgepackten Premium-Actor in
      // die Welt - ohne Registry-Eintrag, also ohne HUD und ohne Aktualisierung.
      const ci = sc?.flags?.["beneos-module"]?.creatureInstaller
      for (const e of (Array.isArray(ci?.srdCreatures) ? ci.srdCreatures : [])) {
        if (e?.actorId) actorIds.add(String(e.actorId))
        for (const p of (Array.isArray(e?.positions) ? e.positions : [])) {
          if (p?.actorId) actorIds.add(String(p.actorId))
        }
      }
    }

    const journalDocs  = journalIds.size  ? (await loadDocs("data/JournalEntry.json")).filter(d => journalIds.has(String(d?._id)))  : []
    const playlistDocs = playlistIds.size ? (await loadDocs("data/Playlist.json")).filter(d => playlistIds.has(String(d?._id)))     : []
    const actorDocs    = actorIds.size    ? (await loadDocs("data/Actor.json")).filter(d => actorIds.has(String(d?._id)))           : []
    // Narrow id sets to docs that actually exist in the pack.
    const presentJournalIds  = new Set(journalDocs.map(d => String(d._id)))
    const presentPlaylistIds = new Set(playlistDocs.map(d => String(d._id)))
    const presentActorIds    = new Set(actorDocs.map(d => String(d._id)))

    // Asset closure: deep-walk every closure document for in-pack
    // beneos_battlemaps asset references (handout page images, note icons,
    // ambient sounds, …) and union with the scene's own manifest files.
    const closureDocs = [...sceneDocs, ...journalDocs, ...playlistDocs, ...actorDocs]
    for (const d of closureDocs) this.#collectAssetRefs(d, wantPaths)
    const scopedAssets = assets.filter(a => wantPaths.has(a.relPath))

    // Folder closure over EVERY imported document (scenes, journals, playlists,
    // actors), so only the folders that actually hold them are created.
    const folderIds = await this.#resolveFolderClosure(packInfo, closureDocs)

    return {
      assets: scopedAssets, assetRelPaths: wantPaths,
      sceneIds, journalIds: presentJournalIds, playlistIds: presentPlaylistIds, actorIds: presentActorIds,
      folderIds, primarySceneId,
    }
  }

  /** Task F: collect in-pack asset paths (beneos_battlemaps) from a document. */
  #collectAssetRefs(value, out) {
    if (typeof value === "string") {
      const i = value.indexOf(PACK_SOURCE_PREFIX)
      if (i >= 0) out.add("data/assets/" + value.substring(i))
      return
    }
    if (Array.isArray(value)) { for (const v of value) this.#collectAssetRefs(v, out); return }
    if (value && typeof value === "object") { for (const k of Object.keys(value)) this.#collectAssetRefs(value[k], out) }
  }

  /**
   * Task 5/F: resolve the folder ids needed to place a set of documents , each
   * document's own folder plus the chain of parent folders up to the root.
   * Folders are typed in folders.json (Scene/JournalEntry/…); closing over the
   * ids works across all types. Returns a Set of folder _ids.
   */
  async #resolveFolderClosure(packInfo, docs) {
    const ids = new Set()
    try {
      const fUrl = packInfo["data/folders.json"]
      if (!fUrl) return ids
      const folderArr = JSON.parse(await (await this.#fetchAsset(fUrl, "data/folders.json")).text())
      const folders = Array.isArray(folderArr) ? folderArr : Object.values(folderArr || {})
      const folderById = new Map(folders.map(f => [String(f?._id), f]))
      for (const d of docs) {
        let fid = d?.folder ? String(d.folder) : null
        let guard = 0
        while (fid && !ids.has(fid) && guard++ < 64) {
          ids.add(fid)
          const f = folderById.get(fid)
          fid = f?.folder ? String(f.folder) : null
        }
      }
    } catch (e) {
      console.warn("BeneosNativeInstaller | folder closure failed", e?.message || e)
    }
    return ids
  }

  /**
   * Task 6: pre-compute every phase's total BEFORE downloading, so the progress
   * window can show the full scope (all phases, greyed, "0 of N") immediately.
   * Document counts come from the pack's mtte.json `counts`; assets from the
   * (possibly scene-scoped) asset list; folders from data/folders.json. Scene
   * scope uses the scoped scene/folder counts and skips other doc types.
   * Returns [{ key, total }] for totals > 0.
   */
  async #buildPhasePlan(packInfo, installAssets) {
    const plan = []
    const add = (key, total) => { if (Number(total) > 0) plan.push({ key, total: Number(total) }) }
    add("assets", installAssets.length)
    // Die vier Schritte nach dem Dokumentimport. Ohne sie stand die Leiste auf
    // 100 Prozent, waehrend Pruefung, Vorschaubilder und Kreaturen noch liefen.
    // `finalize` traegt keine Zahl, nur sein Gewicht; es ist ein einzelner
    // Schritt, keine Menge.
    const nachlauf = (szenenzahl) => {
      add("verify", installAssets.length)
      add("thumbs", szenenzahl)
      add("creatures", (this._creatureKeys || []).length)
      plan.push({ key: "finalize", total: null })
    }
    if (this._sceneScope) {
      add("data",      this._sceneScope.folderIds?.size   || 0)
      add("scenes",    this._sceneScope.sceneIds?.size     || 0)
      add("journals",  this._sceneScope.journalIds?.size   || 0)
      add("playlists", this._sceneScope.playlistIds?.size  || 0)
      add("actors",    this._sceneScope.actorIds?.size     || 0)
      nachlauf(this._sceneScope.sceneIds?.size || 0)
      return plan
    }
    // Full release: folder count + document counts from mtte.json.
    try {
      const fUrl = packInfo["data/folders.json"]
      if (fUrl) {
        const arr = JSON.parse(await (await this.#fetchAsset(fUrl, "data/folders.json")).text())
        add("data", Array.isArray(arr) ? arr.length : Object.keys(arr || {}).length)
      }
    } catch (_) {}
    let szenenzahl = 0
    try {
      const mUrl = packInfo["mtte.json"]
      if (mUrl) {
        const counts = (JSON.parse(await (await this.#fetchAsset(mUrl, "mtte.json")).text()))?.counts || {}
        const MAP = { Scene: "scenes", Actor: "actors", JournalEntry: "journals", Item: "items", Macro: "macros", Playlist: "playlists", Cards: "cards", RollTable: "rolltables" }
        for (const [src, key] of Object.entries(MAP)) add(key, counts[src])
        szenenzahl = Number(counts.Scene) || 0
      }
    } catch (_) {}
    // Faellt `mtte.json` aus, tragen die Szenendokumente die Zahl. Ohne diesen
    // Rueckfall bliebe die Zeile fuer die Vorschaubilder verborgen, obwohl der
    // Schritt laeuft, und die Leiste waere wieder zu frueh voll.
    if (!szenenzahl) szenenzahl = (this._sceneDocs || []).length
    nachlauf(szenenzahl)
    return plan
  }

  /**
   * Re-mint signed URLs (signatures expire after 1h, SCENEPACKER_URL_TTL in
   * api-scenepacker.php; slow installs outrun them).
   * Deduped: under parallel transfers many 403s arrive at once, and they must share
   * ONE refresh (a single getPackInfo) instead of each burning the small
   * MANIFEST_MAX_REFRESH budget and stampeding the origin.
   */
  #refreshManifest() {
    if (this._refreshInFlight) return this._refreshInFlight
    this._refreshInFlight = this.#doRefreshManifest().finally(() => { this._refreshInFlight = null })
    return this._refreshInFlight
  }

  async #doRefreshManifest() {
    if (this._manifestRefreshes >= MANIFEST_MAX_REFRESH) return false
    this._manifestRefreshes += 1
    try {
      const mgr = window.BeneosScenePacker
      const fresh = await mgr.getPackInfo(this.packageId)
      // Same key as #classifyPack, or packaged assets keep their expired URL (MO-011).
      for (const [relPath, url] of Object.entries(fresh)) this._urlByTarget.set(installZiel(relPath).target, url)
      return true
    } catch (e) {
      console.warn("BeneosNativeInstaller | manifest refresh failed", e)
      return false
    }
  }

  async #refreshManifestFor(targetOrRelPath) {
    if (!(await this.#refreshManifest())) return null
    return this._urlByTarget.get(targetOrRelPath) || null
  }

  // ---- Transfer layer ------------------------------------------------------

  #sleep(ms) { return new Promise(r => setTimeout(r, ms)) }

  /** Parse a `Content-Range: bytes <start>-<end>/<total>` response header. */
  #parseContentRange(value) {
    const m = /^bytes\s+(\d+)-(\d+)\/(\d+|\*)$/i.exec(String(value || "").trim())
    if (!m) return null
    return { start: Number(m[1]), end: Number(m[2]), total: m[3] === "*" ? null : Number(m[3]) }
  }

  /**
   * Single fetch attempt with an INACTIVITY timeout: the request is aborted
   * only if no bytes arrive for FETCH_INACTIVITY_MS, so a genuinely slow but
   * progressing download (Raspberry Pi / slow line) is never killed.
   *
   * `carry` accumulates the bytes received across attempts: whatever arrived
   * before a mid-body failure is kept, and the next attempt asks for the rest
   * with a Range header instead of restarting at byte zero. Our delivery
   * endpoint answers those with a real 206 (scenepacker-files.php), so a
   * transfer that dies at 80% resumes at 80%.
   *
   * The total cap is armed in two stages: a short window until the headers
   * arrive, then a window derived from Content-Length. The old fixed 5 minutes
   * made large files on thin lines mathematically impossible to finish (a 24 MB
   * asset at 42 KB/s needs ~10 min), so they failed deterministically on every
   * attempt. Returns a Blob.
   */
  async #fetchOnce(url, carry) {
    const controller = new AbortController()
    const fortschrittKey = `lesen:${carry.key ?? url}`
    // Per-attempt throughput sample (see #maybeThrottleLanes). Recorded in the
    // finally block so an aborted transfer still contributes: a lane crawling
    // at 40 KB/s until it dies is precisely the signal we want.
    let attemptBytes = 0
    let streamStart  = 0
    // Inactivity guard WITHOUT per-chunk timer churn: record the timestamp of
    // the last received bytes and let a single low-frequency watcher abort if
    // the gap exceeds FETCH_INACTIVITY_MS. The previous version re-armed a
    // clearTimeout/setTimeout pair on every streamed chunk, which dominated the
    // main thread on weak hardware during large downloads (thousands of timer
    // ops). One interval keeps the exact same behaviour (abort on a genuine
    // stall, never on a slow-but-progressing line) at a fraction of the cost.
    let lastByteAt = performance.now()
    const inactivityWatch = setInterval(() => {
      if (performance.now() - lastByteAt > FETCH_INACTIVITY_MS) {
        controller.abort(new DOMException("inactivity timeout", "AbortError"))
      }
    }, FETCH_INACTIVITY_CHECK_MS)
    let total = setTimeout(() => controller.abort(new DOMException("header timeout", "AbortError")), FETCH_HEADER_MS)
    try {
      // A body known to arrive compressed cannot be resumed (see carry.noResume
      // below): drop what we hold and take it from the top.
      if (carry.noResume && carry.bytes > 0) {
        carry.chunks = []
        carry.bytes = 0
        carry.total = null
      }
      const resumeFrom = carry.bytes > 0 ? carry.bytes : 0
      const init = { signal: controller.signal }
      if (resumeFrom > 0) init.headers = { Range: `bytes=${resumeFrom}-` }
      // Nach einer 429 am Browser-Cache vorbei: das Tor reicht die 429 mit
      // "public, max-age=3600" weiter, sonst koennte der Neuversuch die
      // gespeicherte 429 bekommen, ohne das Netz zu fragen.
      if (carry.noCache) init.cache = "no-store"
      const resp = await fetch(url, init)
      // 416 on a resume means the requested range starts past the end. That is
      // only good news if we actually hold the whole file, so confirm against
      // the total size the server reports in its Content-Range before believing
      // it. Without that check a spurious 416 would pass a partial file as done.
      if (resumeFrom > 0 && resp.status === 416) {
        const totalOnly = /\/\s*(\d+)\s*$/.exec(String(resp.headers.get("content-range") || ""))
        const knownTotal = totalOnly ? Number(totalOnly[1]) : null
        if (knownTotal == null || knownTotal === carry.bytes) {
          return new Blob(carry.chunks, { type: carry.type || "application/octet-stream" })
        }
        carry.chunks = []
        carry.bytes = 0
        throw new TransferError(`range rejected at ${resumeFrom}/${knownTotal}, restarting`, INSTALL_ERROR.NETWORK, 416)
      }
      if (!resp.ok) {
        const e = new TransferError(`HTTP ${resp.status}`, classifyTransferError(null, resp.status), resp.status)
        // Nur lesbar, wenn der Server den Header per Access-Control-Expose-Headers
        // freigibt; sonst null, und die Drossel nimmt ihre eigene Folge.
        if (resp.status === 429) e.retryAfterMs = retryAfterMs(resp.headers.get("retry-after"))
        throw e
      }

      // Range safety. A server or proxy that ignores Range answers 200 with the
      // FULL body; appending that to the bytes we already hold would silently
      // produce a corrupt file that passes every later check.
      //
      // Content-Range would be the natural thing to verify against, but it is
      // NOT a CORS-safelisted response header, so cross-origin it reads as null
      // even though the server sends it (measured against beneos.cloud). Only
      // Content-Length is exposed, so the fallback check is arithmetic: what is
      // still coming plus what we already hold must equal the size the first
      // response advertised. Same-origin (ZIP-less dev setups, proxies) the
      // real header is there and takes precedence.
      if (resumeFrom > 0) {
        let sane = false
        if (resp.status === 206) {
          const cr = this.#parseContentRange(resp.headers.get("content-range"))
          if (cr) {
            sane = cr.start === resumeFrom
            if (cr.total != null) carry.total = cr.total
          } else if (carry.total != null) {
            const remaining = Number(resp.headers.get("content-length"))
            sane = Number.isFinite(remaining) && remaining > 0 && (carry.bytes + remaining === carry.total)
          }
        }
        if (!sane) {
          // Drop the partial buffer. A 200 here means the peer ignored Range and
          // is about to send the whole file, which we can simply take. A 206 we
          // could not validate must not be consumed at all, because its body is
          // a fragment: restart the asset from byte zero instead.
          carry.chunks = []
          carry.bytes = 0
          if (resp.status === 206) {
            throw new TransferError("unverifiable partial response, restarting", INSTALL_ERROR.NETWORK, 206)
          }
        }
      }

      const type = resp.headers.get("content-type") || carry.type || "application/octet-stream"
      carry.type = type

      // Was this body compressed in transit? Content-Encoding answers that
      // directly but is invisible cross-origin (see COMPRESSIBLE_TYPE), so the
      // content type has to stand in for it. Both are consulted: same-origin
      // and behind a proxy that exposes the header, the real answer wins.
      const enc = (resp.headers.get("content-encoding") || "").toLowerCase()
      const encoded = (!!enc && enc !== "identity") || COMPRESSIBLE_TYPE.test(type)

      // A Range request against a compressed body returns a fragment of the
      // gzip stream with no header, which no browser can decode: the fetch dies
      // with ERR_CONTENT_DECODING_FAILED. Such bodies are only ever taken
      // whole, so a retry restarts at zero instead of resuming.
      if (encoded) carry.noResume = true

      // Expected total size, used both for the time budget and as a truncation
      // guard. Only meaningful when the advertised length and the bytes we
      // count are measured in the same units, i.e. on an uncompressed body.
      let expected = null
      if (!encoded) {
        const cl = Number(resp.headers.get("content-length"))
        if (resp.status === 206) {
          // On a validated 206 the total is either already known from the first
          // attempt or derivable from what we hold plus what is still coming.
          expected = carry.total ?? (Number.isFinite(cl) && cl > 0 ? carry.bytes + cl : null)
        } else if (Number.isFinite(cl) && cl > 0) {
          expected = cl
          carry.total = cl   // remembered so a later resume can validate itself
        }
      }

      // Re-arm the safety cap now that the size is known: enough time to finish
      // the remaining bytes at a very slow but real rate, floored at the old
      // value and ceilinged so a wedged connection still ends eventually. The
      // inactivity watcher above remains the actual hang guard.
      clearTimeout(total)
      const budgetMs = expected != null
        ? Math.min(FETCH_TOTAL_MAX_MS, Math.max(FETCH_TOTAL_MS, ((expected - carry.bytes) / FETCH_MIN_RATE_BPS) * 1000))
        : FETCH_TOTAL_MS
      total = setTimeout(() => controller.abort(new DOMException("total timeout", "AbortError")), budgetMs)

      lastByteAt = performance.now()
      streamStart = lastByteAt
      if (!resp.body || typeof resp.body.getReader !== "function") {
        // Environment without streaming: take the whole body in one piece.
        const buf = new Uint8Array(await resp.arrayBuffer())
        carry.chunks.push(buf)
        carry.bytes += buf.length
        attemptBytes += buf.length
      } else {
        const reader = resp.body.getReader()
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          if (value) {
            carry.chunks.push(value)
            carry.bytes += value.length
            attemptBytes += value.length
            lastByteAt = performance.now()
            // MO-159 F1: Statuszeile fuer grosse Dateien, gedrosselt im Helfer.
            this.#meldeDatei(fortschrittKey, { name: carry.name ?? anzeigeName(url), art: "lesen", bytes: carry.bytes, gesamt: expected })
          }
        }
      }

      // Truncation guard: a body that ends cleanly but short used to pass as a
      // success and left a broken asset on disk. Treated as transient so the
      // retry resumes from where it stopped.
      //
      // Only a SHORT body counts. Receiving MORE than Content-Length advertised
      // means the response was compressed in transit: the header carries the
      // encoded size while the reader yields the decoded bytes. Content-Encoding
      // is not reliably visible to us cross-origin, so the byte counts are the
      // only honest signal. Measured against beneos.cloud: folders.json arrives
      // as 5609 bytes against a Content-Length of 1017, while binary assets
      // (webp/webm/ogg) match exactly. Flagging that as truncation made every
      // compressed JSON retry until its budget ran out.
      if (expected != null && carry.bytes > expected) {
        carry.total = null   // the advertised size was the encoded one: useless for resume arithmetic
      } else if (expected != null && carry.bytes < expected) {
        throw new TransferError(`incomplete body: ${carry.bytes}/${expected} bytes`, INSTALL_ERROR.NETWORK, null)
      }
      return new Blob(carry.chunks, { type })
    } catch (err) {
      if (err instanceof TransferError) throw err
      const cat = err?.name === "AbortError" ? INSTALL_ERROR.TIMEOUT : classifyTransferError(err, null)
      throw new TransferError(err?.message || String(err), cat, null)
    } finally {
      clearInterval(inactivityWatch)
      clearTimeout(total)
      this.#dateiFertig(fortschrittKey)
      // Only samples big enough to be bandwidth-bound count. A burst of tiny
      // files is dominated by round-trip latency and would make a perfectly
      // healthy connection look slow.
      if (streamStart && attemptBytes >= ADAPTIVE_SAMPLE_MIN) {
        this._netBytes += attemptBytes
        this._netMs    += Math.max(1, performance.now() - streamStart)
      }
    }
  }

  /**
   * Robust asset/JSON fetch: transient failures (network/timeout/server) retry
   * with exponential backoff; a 403 (expired signed URL) triggers one manifest
   * refresh and an immediate retry with the fresh URL; 404 is permanent.
   * Returns a Blob or throws a TransferError carrying the final category.
   */
  async #fetchAsset(initialUrl, targetOrRelPath) {
    // ZIP source: bytes come straight from the in-memory entry map (no network,
    // no signed-URL refresh). `initialUrl` is the relPath (= the entry key). The
    // value is a lazy factory (() => Uint8Array) so large packs decompress one
    // entry at a time; call it to get the bytes. Also accept a materialized
    // Uint8Array/Blob for robustness.
    if (this._zipEntries) {
      let v = this._zipEntries.get(String(initialUrl))
      if (typeof v === "function") v = await v()
      if (!v) throw new TransferError(`zip entry missing: ${initialUrl}`, INSTALL_ERROR.NOTFOUND, null)
      return (v instanceof Blob) ? v : new Blob([v])
    }
    let url = initialUrl
    let transient = 0
    // Bytes received so far, kept ACROSS attempts so a failure mid-body resumes
    // with a Range request instead of restarting at zero. Survives a signed-URL
    // refresh too: same file, same offset, only the URL changes.
    // key und name fuer die Statuszeile grosser Dateien (MO-159 F1). Der Name
    // kommt vom Ziel: die signierte Adresse heisst scenepacker-files.php.
    const ziel = String(targetOrRelPath || initialUrl)
    const carry = { chunks: [], bytes: 0, type: null, total: null, key: ziel, name: anzeigeName(ziel) }
    // `guard` is the hard upper bound on loop turns: transient failures are
    // capped by FETCH_MAX_ATTEMPTS, but a SIGNATURE refresh and a partial-body
    // resume both `continue` without bumping `transient`, so guard backstops a
    // pathological loop. Refreshes are separately capped by MANIFEST_MAX_REFRESH.
    // 429-Antworten zaehlen in ein eigenes Budget (RATE_MAX_ATTEMPTS), damit
    // eine Drossel keinen der Versuche fuer Netz- und Serverfehler verbraucht.
    let rate = 0
    for (let guard = 0; guard < 32; guard++) {
      const bytesBefore = carry.bytes
      try {
        // Eine laufende gemeinsame Pause gilt fuer jede Bahn, nicht nur fuer
        // die, die die 429 bekam, und nach der Pause duerfen nur so viele
        // Abrufe gleichzeitig laufen, wie die Drossel Bahnen erlaubt. Sonst
        // fragten alle angefangenen Dateien im selben Augenblick wieder.
        await this._drossel.erwerbe()
        this.#pauseVorbei()
        let blob
        try { blob = await this.#fetchOnce(url, carry) } finally { this._drossel.gib() }
        this._drossel.beiErfolg()
        // Das Uebertragungsvolumen eines Laufs. Die Spalte `bytes_transferred`
        // wartet seit jeher darauf und stand bei jedem Ereignis auf NULL, weil
        // keine einzige Aufrufstelle im Modul sie je uebergeben hat. Gezaehlt
        // wird der ausgelieferte Koerper, nicht die Wiederholungen: sonst
        // meldet eine schlechte Leitung ein groesseres Paket.
        try { this._result.totals.bytes = (this._result.totals.bytes || 0) + carry.bytes } catch (_) {}
        return blob
      } catch (err) {
        const cat = err.category || INSTALL_ERROR.UNKNOWN
        if (cat === INSTALL_ERROR.NOTFOUND) throw err
        if (cat === INSTALL_ERROR.SIGNATURE) {
          const fresh = await this.#refreshManifestFor(targetOrRelPath)
          if (fresh) { url = fresh; continue }
          throw err
        }
        // HTTP 429 heisst "zu viel", nicht "kaputt". Vorher lief es durch den
        // Zweig darunter: zwei Pausen von 0,5 und 1,5 s, dann aufgegeben, und
        // sechs Bahnen fragten dabei unabhaengig weiter (TICK-17).
        if (err.status === 429) {
          carry.noCache = true
          rate += 1
          const e = entscheide429(this._drossel, rate, err.retryAfterMs)
          if (e.aktion === "aufgeben") throw err
          if (e.aktion === "warten") {
            try { game.beneos?.analytics?.trackDownloadRetry?.(this.record?.assetId || "", rate, cat) } catch (_) {}
            this.#meldePause()
            continue
          }
          // "wie-5xx": Gesamtbudget der Pausen aufgebraucht, weiter wie jeder andere Serverfehler.
        }
        // An attempt that moved bytes forward is progress, not a failed try: on
        // a thin line a large asset may well need several resumes, and burning
        // the retry budget on them would reintroduce the very failure this
        // fixes. Only attempts that gained nothing count against the limit.
        //
        // A body that cannot be resumed (carry.noResume) is exempt: it restarts
        // at zero every time, so bytes received are repeated work, not ground
        // gained, and crediting them would let a dying line loop until the
        // guard runs out instead of failing after FETCH_MAX_ATTEMPTS.
        if (carry.bytes > bytesBefore && !carry.noResume) {
          // Still a real delivery interruption, so it stays in the telemetry:
          // otherwise resuming would hide exactly the per-country error rate
          // this signal exists to surface.
          // `cat` ist der Grund, nicht nur die Nummer des Versuchs. Ohne ihn
          // sind Netzabbruch, Zeitueberschreitung und Signaturfehler in einer
          // Zahl verschmolzen, und die haeufigste Frage zu diesem Ereignis
          // ("liegt es an uns oder an der Leitung") bleibt unbeantwortbar.
          try { game.beneos?.analytics?.trackDownloadRetry?.(this.record?.assetId || "", transient + 1, cat) } catch (_) {}
          continue
        }
        transient += 1
        if (transient >= FETCH_MAX_ATTEMPTS) throw err
        // Telemetry: a transient transfer failure with an actual retry ahead
        // (feeds the per-country delivery error rate; throttled per asset).
        try { game.beneos?.analytics?.trackDownloadRetry?.(this.record?.assetId || "", transient, cat) } catch (_) {}
        await this.#sleep(FETCH_BACKOFF_MS[transient - 1] || 4000)
      }
    }
    throw new TransferError("too many transfer attempts", INSTALL_ERROR.UNKNOWN, null)
  }

  /** Statuszeile waehrend einer gemeinsamen 429-Pause; der Balken bleibt stehen. */
  #meldePause() {
    const rest = this._drossel.restPauseMs()
    if (rest <= 0) return
    this._pauseGemeldet = true
    try {
      this.progress?.handleStatusMessage?.(game.i18n.format("BENEOS.Cloud.Install.RateLimited", { seconds: Math.ceil(rest / 1000) }))
    } catch (_) { /* Statuszeile ist Beiwerk */ }
  }

  /** Nach der Pause wieder die Zeile der Phase, statt eines veralteten "Waiting 30 s". */
  #pauseVorbei() {
    if (!this._pauseGemeldet || this._drossel.pausiert()) return
    this._pauseGemeldet = false
    try { if (this._phasenStatus) this.progress?.handleStatusMessage?.(this._phasenStatus) } catch (_) {}
  }

  /** MO-159 F1: die grossen Dateien dieses Laufs, siehe install-fortschritt.mjs. */
  #fortschritt() {
    return (this._grosseDateien ??= new GrosseDateien())
  }

  /** Stand einer Datei an den Helfer; zeigt dessen Zeile, wenn er eine liefert. */
  #meldeDatei(key, stand) {
    try {
      this.#zeigeDatei(this.#fortschritt().melde(key, stand))
    } catch (_) { /* Statuszeile ist Beiwerk */ }
  }

  /** Datei fertig: naechste grosse Datei zeigen oder zur Zeile der Phase zurueck. */
  #dateiFertig(key) {
    try {
      const zeile = this.#fortschritt().fertig(key)
      if (zeile !== "phase") this.#zeigeDatei(zeile)
      else if (this._phasenStatus && !this._drossel?.pausiert?.()) this.progress?.handleStatusMessage?.(this._phasenStatus)
    } catch (_) { /* Statuszeile ist Beiwerk */ }
  }

  /** Zeile einer grossen Datei zeigen; ein 429-Hinweis bleibt stehen. */
  #zeigeDatei(zeile) {
    if (!zeile || this._drossel?.pausiert?.()) return
    this.progress?.handleStatusMessage?.(game.i18n.format(zeile.key, zeile.data))
  }

  /** Statuszeile einer Phase setzen und fuer das Ende einer Pause merken. */
  #setzePhasenStatus(text) {
    this._phasenStatus = text
    this.progress.handleStatusMessage(text)
  }

  /**
   * Upload wrapper (mirrors beneos_cloud.js::_beneosSafeUpload): catches thrown
   * errors AND silent failures (FilePicker.upload resolving without a path,
   * a known Foundry quirk). The returned path is also the Forge success signal
   * since HEAD-checks don't work against the Forge Assets Library.
   */
  async #safeUpload(dir, file) {
    let result
    // MO-159 F1: FilePicker.upload meldet keinen Fortschritt, also nur Name und
    // Groesse, solange eine grosse Datei geschrieben wird.
    const fortschrittKey = `schreiben:${dir}/${file?.name}`
    this.#meldeDatei(fortschrittKey, { name: file?.name || "", art: "schreiben", gesamt: file?.size })
    try {
      // MO-159: the fetch before this is bounded, the write to the server was
      // not. A proxy that never answers held the whole run on the last asset.
      // Same floor as one fetch attempt; the verify pass retries the file.
      const maxMs = Math.max(FETCH_TOTAL_MAX_MS, ((file?.size || 0) / UPLOAD_MIN_RATE_BPS) * 1000)
      const frist = fristNachGroesse(file?.size, { minMs: FETCH_TOTAL_MS, maxMs, rateBps: FETCH_MIN_RATE_BPS })
      result = await mitFrist(this._fp.upload(this._source, dir, file, {}, { notify: false }), frist, `upload of ${file?.name}`)
    } catch (err) {
      const category = err?.name === FRIST_FEHLER ? INSTALL_ERROR.TIMEOUT : classifyTransferError(err, err?.status ?? null)
      return { ok: false, category, error: err }
    } finally {
      this.#dateiFertig(fortschrittKey)
    }
    if (result?.path) return { ok: true, path: result.path }
    return this.#diagnoseFailedUpload(dir, file, uploadFailureMessage(result))
  }

  /**
   * The Forge's per-file upload ceiling, in bytes, straight from their own API.
   *
   * Measured on beneos.forge-vtt.com, Foundry 14.365, on 2026-09-09. Their
   * FilePicker sends `assets/create` with {path, size, etag} BEFORE the bytes,
   * so the refusal is a size check on metadata and costs no transfer. Declaring
   * `quotas.upload + 1` answers "File size is above acceptable limits.";
   * declaring exactly `quotas.upload` passes. The ceiling is therefore
   * inclusive, and `>` is the correct comparison below.
   *
   * Only `quotas.upload` is read. `quotas.data` is the WORLD data quota, not the
   * Assets Library, so a full asset library is not visible here and must keep
   * ending up as UNKNOWN rather than being guessed at.
   *
   * Never throws and never guesses: no answer means no limit, and the caller
   * falls back to the behaviour that existed before.
   *
   * Call rate against the foreign system: **at most one per install run, and
   * only once an upload has actually failed.** The shared promise gives every
   * lane of the transfer pool the same answer, and a run that installs cleanly
   * asks nothing at all. Reading it eagerly at the start of the run would put
   * a foreign call with no time limit between opening the progress window and
   * the first status message, for an answer most runs never need.
   */
  async #forgeUploadLimit() {
    if (this._forgeLimitPromise) return this._forgeLimitPromise
    this._forgeLimitPromise = (async () => {
      try {
        // A hung answer must not hold a transfer lane forever. ForgeAPI.call
        // takes no abort signal, so the race is the only lever available; the
        // call itself keeps running and is simply no longer waited on.
        const status = await Promise.race([
          ForgeAPI.status(),
          new Promise(resolve => setTimeout(() => resolve(null), FORGE_STATUS_TIMEOUT_MS)),
        ])
        const limit = Number(status?.quotas?.upload)
        if (!Number.isFinite(limit) || limit <= 0) return null
        console.info(`BeneosNativeInstaller | The Forge allows ${Math.round(limit / (1024 * 1024))} MB per file on this account`)
        if (this._result) this._result.forgeUploadLimit = limit
        return limit
      } catch (err) {
        console.debug("BeneosNativeInstaller | could not read the Forge upload limit", err)
        return null
      }
    })()
    return this._forgeLimitPromise
  }

  /**
   * FilePicker.upload answered without a path, and that is the whole of what
   * Foundry tells us. It posts with plain fetch (which does not reject on a
   * 4xx), then parses the response as JSON; when a reverse proxy answered with
   * an HTML error page that parse throws, and its catch block returns an empty
   * object. Its own 413 branch tests for a foundry.utils.HttpError that cannot
   * be constructed on that path, so it is dead code. The status is therefore
   * gone before we ever see it, and every host refusal was filed as UNKNOWN.
   * A customer had to read his own browser console to find the 413 that the
   * installer already held in its hands (Discord, 2026-09-01).
   *
   * So we ask the server ourselves, once, with a THROWAWAY body of the same
   * size. The real asset is never re-sent: a managed host wraps
   * FilePicker.upload to route writes into its own storage, and posting the
   * asset directly would bypass that wrapper and put the file where the host
   * does not serve it, while reporting success. A probe file is safe to place
   * wrong. The answer is never turned into a success either; it only names the
   * cause of a failure that already happened.
   *
   * On The Forge there is no POST /upload to ask, so the probe stays off there.
   * The size question is still answerable: their ceiling is readable up front
   * (see #readForgeUploadLimit) and costs neither transfer nor quota. Before
   * that was used, every Forge refusal was filed as UNKNOWN and the report told
   * the customer to retry, which a size ceiling can never satisfy. Measured in
   * the lake on 2026-09-09: 296 failed files across 54 runs in 24 Forge worlds,
   * all UNKNOWN, not one TOOLARGE, and 35 of those runs failed on a single file
   * while 11 to 204 others went through in the same run.
   */
  async #diagnoseFailedUpload(dir, file, failureMessage = "upload returned no path") {
    const unknown  = () => ({ ok: false, category: INSTALL_ERROR.UNKNOWN, error: new Error(failureMessage) })
    const toolarge = (bytes) => ({
      ok: false,
      category: INSTALL_ERROR.TOOLARGE,
      error: new TransferError(`upload refused: ${Math.round(bytes / 1024)} KB is over this server's request size limit`, INSTALL_ERROR.TOOLARGE, 413),
    })
    // The Forge names no HTTP status (their FilePicker returns a bare `false`),
    // so this one carries none rather than borrowing the proxy's 413.
    const forgeTooLarge = (bytes, limit) => ({
      ok: false,
      category: INSTALL_ERROR.TOOLARGE,
      error: new TransferError(forgeSizeRefusalMessage(bytes, limit), INSTALL_ERROR.TOOLARGE, null),
    })
    // Can the browser still read what it was asked to upload? Foundry turns a
    // thrown fetch into an empty object and drops the error name, so this one
    // byte is the only way to tell a lost local copy from a host problem. It
    // goes first, also on The Forge: an unreadable file is not too large, it
    // is gone, and the advice for it is the customer's own disk.
    if (typeof file?.slice === "function") {
      try {
        await file.slice(0, 1).arrayBuffer()
      } catch (err) {
        if (classifyTransferError(err, null) === INSTALL_ERROR.LOCALREAD) {
          return {
            ok: false,
            category: INSTALL_ERROR.LOCALREAD,
            error: new TransferError("the downloaded data can no longer be read on this computer (NotReadableError)", INSTALL_ERROR.LOCALREAD, null),
          }
        }
      }
    }
    if (this._isForge) {
      const forgeSize = Number(file?.size)
      const limit = await this.#forgeUploadLimit()
      if (limit && Number.isFinite(forgeSize) && forgeSize > limit) return forgeTooLarge(forgeSize, limit)
      // Under the ceiling, or no ceiling readable. A full Assets Library looks
      // exactly like this and must not be renamed into a size problem.
      return unknown()
    }
    const size = Number(file?.size)
    if (!Number.isFinite(size)) return unknown()
    // A request-size ceiling belongs to the server, not to the file, so it is
    // measured once and then applied. Every later file at or above the smallest
    // size already refused is refused for the same reason, without asking again.
    if (size >= this._toolargeMinBytes) return toolarge(size)
    // Budget. A server that fails uploads for some OTHER reason (full disk,
    // exhausted quota) fails every asset, and the second probe carries no
    // information the first did not. Without this cap a 150-asset release would
    // add a full second upload attempt per file against a server already at its
    // limit.
    if (this._sizeProbesLeft <= 0) return unknown()
    this._sizeProbesLeft -= 1
    return (await this.#serverRefusesSize(dir, size)) ? toolarge(size) : unknown()
  }

  /**
   * Ask whether this server refuses a request body of `bytes`, by offering it
   * one. True only for a proven size refusal (HTTP 413, or a proxy that says so
   * in the body under another status).
   *
   * The response body of a proxy error page routinely carries server names,
   * versions and internal host names. It is written to the console for the
   * person debugging their own server, and deliberately NOT into the error
   * message, because that one travels into our telemetry as sample_message.
   */
  async #serverRefusesSize(dir, bytes) {
    const name = "beneos-size-probe.txt"
    let res
    try {
      const fd = new FormData()
      fd.set("source", this._source)
      fd.set("target", dir)
      fd.set("upload", new File([new Blob([new Uint8Array(bytes)], { type: "text/plain" })], name, { type: "text/plain" }))
      const senden = async () => {
        res = await fetch(this._fp.uploadURL, { method: "POST", body: fd })
      }
      // A probe that never answers proves no size limit: the catch below answers false.
      await mitFrist(senden(), FETCH_HEADER_MS, "size probe")
    } catch (err) {
      console.debug("BeneosNativeInstaller | size probe could not be sent", err)
      return false
    }
    if (res.ok) {
      await this.#stubProbeFile(dir, name)
      return false
    }
    const detail  = errorBodyExcerpt(await res.text().catch(() => ""))
    const refused = classifyTransferError(new Error(detail), res.status) === INSTALL_ERROR.TOOLARGE
    if (refused) {
      this._toolargeMinBytes = Math.min(this._toolargeMinBytes, bytes)
      console.warn(`BeneosNativeInstaller | this server refuses uploads at ${Math.round(bytes / 1024)} KB (HTTP ${res.status}). That is a request-size limit in your reverse proxy, not in Foundry. nginx: client_max_body_size 0; Server said: ${detail}`)
    } else {
      console.warn(`BeneosNativeInstaller | size probe rejected for another reason (HTTP ${res.status}): ${detail}`)
    }
    return refused
  }

  /**
   * Reclaim the probe file the way the uninstaller reclaims assets: Foundry
   * gives modules no file-delete, so it is overwritten with a single byte.
   * Goes through FilePicker.upload rather than #safeUpload, so a failure here
   * can never re-enter the diagnosis path that called us.
   */
  async #stubProbeFile(dir, name) {
    const stub = new File([new Blob(["x"], { type: "text/plain" })], name, { type: "text/plain" })
    try {
      const r = await mitFrist(this._fp.upload(this._source, dir, stub, {}, { notify: false }), SZENEN_FRIST_MS, "size probe cleanup")
      if (!r?.path) console.warn(`BeneosNativeInstaller | size probe left behind at ${dir}/${name}`)
    } catch (e) {
      console.warn(`BeneosNativeInstaller | size probe left behind at ${dir}/${name}`, e)
    }
  }

  /**
   * Recursive mkdir-p. Idempotent on "exists". A real failure (permission/
   * quota) is returned (not thrown) so the caller can classify it.
   */
  async #ensureDir(dir) {
    if (!dir) return { ok: true }
    const parts = dir.split("/").filter(Boolean)
    let path = ""
    for (const p of parts) {
      path = path ? `${path}/${p}` : p
      try {
        await mitFrist(this._fp.createDirectory(this._source, path, {}), SZENEN_FRIST_MS, `creating ${path}`)
      } catch (e) {
        const msg = String(e?.message || e)
        if (/exists/i.test(msg) || /eexist/i.test(msg)) continue
        console.debug("BeneosNativeInstaller | createDirectory", path, msg)
        return { ok: false, category: classifyTransferError(e, null), error: e }
      }
    }
    return { ok: true }
  }

  /**
   * Memoized #ensureDir: under parallel transfers, many files target the same
   * directory; ensure each path's mkdir-p runs ONCE (shared promise) instead of
   * firing hundreds of concurrent createDirectory calls. A failed ensure is
   * evicted so a later (sequential repair) pass can retry it.
   */
  #ensureDirOnce(dir) {
    if (!dir) return Promise.resolve({ ok: true })
    let p = this._dirPromises.get(dir)
    if (!p) {
      p = this.#ensureDir(dir).then(r => {
        if (!r.ok) this._dirPromises.delete(dir)
        return r
      })
      this._dirPromises.set(dir, p)
    }
    return p
  }

  /** Download + upload one asset. Returns {ok} or {ok:false, category, error}. */
  async #transferOne(a) {
    const dir  = a.target.includes("/") ? a.target.substring(0, a.target.lastIndexOf("/")) : ""
    const file = a.target.substring(a.target.lastIndexOf("/") + 1)
    if (dir) {
      const d = await this.#ensureDirOnce(dir)
      if (!d.ok) return { ok: false, category: d.category, error: d.error }
    }
    let blob
    try {
      // Die aktuelle URL, nicht die aus #classifyPack: nach einem Auffrischen
      // (signierte URLs gelten 1 h) loeste sonst jede noch nicht begonnene Datei
      // ein eigenes 401 aus und verbrauchte das Budget MANIFEST_MAX_REFRESH.
      blob = await this.#fetchAsset(this._urlByTarget.get(a.target) || a.url, a.target)
    } catch (err) {
      return { ok: false, category: err.category || INSTALL_ERROR.UNKNOWN, error: err }
    }
    const up = await this.#safeUpload(dir, new File([blob], file, { type: blob.type }))
    if (!up.ok) return { ok: false, category: up.category, error: up.error }
    this.#noteUploadRename(a, file, up.path)
    this._ersetztePfade?.add(this.#installedPath(a))
    this._verzeichnisse = null   // die gemerkte Dateiliste kennt die Datei noch nicht
    return { ok: true }
  }

  /**
   * Detect a third-party upload converter: modules like Media Optimizer wrap
   * FilePicker.upload and write a CONVERTED file (e.g. every .svg becomes a
   * rasterized .webp), so the name we sent never exists on the server and the
   * verify pass would fail every such asset (real case: Sqyre user, 11 svg map
   * icons, 2026-07-14). The upload response carries the path actually written;
   * when its basename differs from what we sent, record target -> actual so
   * document refs and the verify pass follow the converted file. Compared by
   * basename only: The Forge answers with a foreign URL prefix for every
   * upload, and that must not register as a rename.
   */
  #noteUploadRename(a, sentName, returnedPath) {
    if (!returnedPath) return
    let base = String(returnedPath).split("?")[0].split("/").pop()
    try { base = decodeURIComponent(base) } catch (_) { /* keep raw */ }
    if (!base || base === sentName) { this._uploadRemap.delete(a.target); return }
    const dir = a.target.includes("/") ? a.target.substring(0, a.target.lastIndexOf("/")) : ""
    const actual = dir ? `${dir}/${base}` : base
    if (this._uploadRemap.get(a.target) !== actual) {
      this._uploadRemap.set(a.target, actual)
      console.warn(`BeneosNativeInstaller | upload converted by another module: ${a.target} -> ${actual}`)
    }
    this._result.totals.convertedUploads = this._uploadRemap.size
  }

  /**
   * Die geschriebenen Pfade aus Foundrys Textur-Cache werfen (MO-103 Weg 2B).
   *
   * Laeuft nach jeder Schreibphase und leert die Liste dabei, damit der zweite
   * Aufruf nur die Nachzuegler der Reparatur sieht. Ein uebersprungener Lauf
   * hat nichts geschrieben und wirft nichts.
   */
  async #entladeErsetzte() {
    if (!this._ersetztePfade?.size) return
    const pfade = [...this._ersetztePfade]
    this._ersetztePfade.clear()
    try {
      // Zuerst die Leinwand freigeben, wenn sie eine dieser Texturen zeigt:
      // eine geworfene Textur unter einer gezeichneten Szene bricht Foundrys
      // naechstes Zeichnen (siehe leinwandFreigeben).
      const frei = await leinwandFreigeben(pfade, { leinwand: globalThis.canvas, herkunft: document.baseURI })
      if (frei) this._freigegebeneSzene = frei
      const geworfen = await wirfAusTexturCache(pfade, { assets: globalThis.PIXI?.Assets, herkunft: document.baseURI })
      for (const p of geworfen) this._geworfenePfade.add(p)
      if (geworfen.length) console.debug(`Beneos Installer | ${this.packageId}: ${geworfen.length} ersetzte Textur(en) aus dem Cache geworfen`)
    } catch (err) {
      // Ein Cache, der sich nicht leeren laesst, darf die Installation nicht
      // scheitern lassen. Die Karte zeigt dann bis zum Neuladen die alte Fassung.
      console.debug(`Beneos Installer | ${this.packageId}: Textur-Cache nicht geleert`, err)
    }
  }

  /**
   * Die Szene wieder zeigen, die `#entladeErsetzte` fuer den Wurf freigegeben hat.
   *
   * Nur dann, und einmal: eine Szene ohne ersetzte Textur bleibt unberuehrt,
   * denn ein Neuzeichnen setzt laufende Videos auf den Anfang. Laeuft auch nach
   * einem Abbruch, sonst bliebe die Leinwand leer. Ein Video startet danach
   * ueber `game.video.play`; vor der ersten Nutzergeste haelt Foundry es
   * zurueck (`game.video.locked`), und ein Kunde hat bis hier mindestens auf
   * "Install" geklickt.
   */
  async #zeichneNeuNachErsatz() {
    const id = this._freigegebeneSzene
    if (!id) return
    this._freigegebeneSzene = null
    try {
      if (await zeigeWieder(id, { szenen: globalThis.game?.scenes })) {
        console.debug(`Beneos Installer | ${this.packageId}: Szene nach Ersatz wieder gezeigt`)
      }
    } catch (err) {
      console.debug(`Beneos Installer | ${this.packageId}: Neuzeichnen nach Ersatz gescheitert`, err)
    }
  }

  /** Where an asset actually lives on the server (converted name when a third-party module renamed it). */
  #installedPath(a) {
    return this._uploadRemap.get(a.target) || a.target
  }

  /** Probe-write into the cloud namespace so a write-blocking host fails fast. */
  async #preflightWriteCheck() {
    const dir = CLOUD_INSTALL_PREFIX.replace(/\/+$/, "")
    const d = await this.#ensureDir(dir)
    if (!d.ok) return { ok: false, category: d.category, error: d.error }
    // Filename must use a Foundry-whitelisted extension (.txt) and must not
    // start with a dot, or FilePicker.upload rejects it as a disallowed type ,
    // which would be a false-positive write failure on every host.
    const probe = new File([new Blob(["beneos write ok"], { type: "text/plain" })], "beneos-write-test.txt", { type: "text/plain" })
    const up = await this.#safeUpload(dir, probe)
    if (!up.ok) return { ok: false, category: up.category, error: up.error }
    return this.#preflightSizeCheck(dir)
  }

  /**
   * Second probe, on size rather than on permission. Those 15 bytes above pass
   * on ANY server, including one whose reverse proxy caps request bodies at
   * nginx's default client_max_body_size of 1 MB. That server then refuses
   * every single real asset, and the customer paid for the whole download
   * first. Only a body above the common ceiling proves the ceiling is absent.
   *
   * Deliberately small: 2 MB catches the nginx default, which is the case that
   * actually happens, and costs one bounded write. A higher ceiling (a
   * Cloudflare proxy or tunnel stops at 100 MB on Free/Pro) is caught per file
   * by #diagnoseFailedUpload, so it does not need to be bought here.
   *
   * DIE FESTEN 2 MB WAREN IM STREAM-MODUS EIN FEHLALARM.
   *
   * Die Begruendung fuer die feste Zahl lautete, das Manifest fuehre keine
   * Groessen. Fuer den Stream-Modus stimmt das seit Schema 4 nicht mehr: jeder
   * Eintrag traegt `bytes`, und `buildStreamPack` rechnet daraus das groesste
   * Stueck aus, das dieser Lauf wirklich schreibt.
   *
   * Ohne diese Zahl fragte die Sonde nach 2 MB, obwohl der Lauf vielleicht
   * nichts ueber 70 KB schreibt. Ein Kunde hinter dem nginx-Standard von 1 MB
   * wurde damit abgewiesen, obwohl sein Server jede einzelne Datei des Laufs
   * angenommen haette. Getroffen hat es ausgerechnet den Modus, der von grossen
   * Uebertragungen befreien soll.
   *
   * Gemessen am 2026-09-06 ueber alle 286 ausgelieferten Manifeste, Rolle
   * `local`: 1.626 Eintraege, Mittel 50,5 KB, P90 68,4 KB, P99 301,9 KB,
   * groesstes 1,978 MB. Nur VIER liegen ueber 1 MB, und das sind zwei Bilder
   * in zwei Varianten desselben Release (0114, generic_plant.webp und
   * generic_undead_ghost.webp). Fuer den ganzen uebrigen Bestand probt die
   * Sonde jetzt eine Groesse weit unter jeder ueblichen Grenze.
   *
   * Die feste Zahl bleibt als OBERGRENZE stehen. Im Download-Modus ist jede
   * Datei lokal, das groesste Stueck im Bestand waegt 661 MB, und danach zu
   * fragen waere eine Uebertragung statt einer Probe.
   *
   * Bleibt eine bewusste Vereinfachung: die Sonde entfaellt, wenn dieser Lauf
   * nichts schreibt, obwohl der Nachlauf einzelne Dateien schreiben kann. Die
   * werden dann einzeln von #diagnoseFailedUpload eingeordnet.
   */
  async #preflightSizeCheck(dir) {
    // The Forge writes into the customer's paid Assets Library and has no
    // reverse proxy of theirs in the path, so the probe could only ever cost
    // them quota for an answer that cannot apply. Their ceiling is not
    // unmeasurable, only unprobeable: it is read directly in
    // #readForgeUploadLimit and applied per file. It cannot be applied here,
    // because the manifest carries no file sizes and a pre-flight would have
    // nothing to compare against.
    if (this._isForge) return { ok: true }
    if (this._skipSource) return { ok: true }   // no bulk write planned this run

    // Kennt der Lauf sein groesstes Stueck, wird danach gefragt und nicht nach
    // einer runden Zahl. Kennt er es nicht (ZIP, Cloud-Weg), bleibt es beim
    // bisherigen Verhalten.
    const bekannt = typeof this._localMaxBytes === "number"
    const gemessen = bekannt ? this._localMaxBytes : 0
    // Bekannt und null heisst: dieser Lauf schreibt keine einzige Datei. Dann
    // gibt es nichts zu proben.
    if (bekannt && gemessen === 0) return { ok: true }
    const groesse = bekannt
      ? Math.min(gemessen, PREFLIGHT_SIZE_PROBE_BYTES)
      : PREFLIGHT_SIZE_PROBE_BYTES

    if (!(await this.#serverRefusesSize(dir, groesse))) return { ok: true }
    return {
      ok: false,
      category: INSTALL_ERROR.TOOLARGE,
      error: new TransferError(`server refuses uploads at ${Math.round(groesse / 1024)} KB`, INSTALL_ERROR.TOOLARGE, 413),
    }
  }

  #preflightMessage(category) {
    const key = `BENEOS.Cloud.Install.PreflightFailed.${category}`
    try {
      const s = game.i18n.localize(key)
      if (s && s !== key) return s
    } catch (_) {}
    return PREFLIGHT_MESSAGE_FALLBACK[category] || PREFLIGHT_MESSAGE_FALLBACK.unknown
  }

  // ---- Phases --------------------------------------------------------------

  /**
   * Thin the pool once when the measured PER-LANE rate shows the line cannot
   * carry six streams. Six lanes on a 250 KB/s link give each file ~42 KB/s,
   * which holds a single connection open for minutes and is what makes large
   * assets die mid-body. Two lanes on the same link move each file 3x faster.
   *
   * Per-lane rather than aggregate on purpose: aggregate over wall-clock would
   * also count the upload half of each transfer, where no download bytes
   * arrive, and would therefore understate a healthy line by roughly half.
   *
   * Deliberately one-way: it lowers the CEILING (`decke`) of the shared
   * Bahnsteuerung, which never rises again. The 429 recovery climbs back only
   * up to that ceiling, so a thin line stays at two lanes. Judged once enough
   * bandwidth-bound bytes have moved, so a fast connection is never mistaken
   * for a slow one.
   */
  #maybeThrottleLanes(budget) {
    if (this._zipEntries) return                              // ZIP source: no network to measure
    if (!budget || budget.decke <= ADAPTIVE_MIN_LANES) return // already thinned
    if (this._netBytes < ADAPTIVE_MIN_BYTES) return           // too little data to judge
    if (this._netMs < 1000) return
    const bps = (this._netBytes / this._netMs) * 1000
    if (bps >= ADAPTIVE_SLOW_BPS) return
    budget.setzeDecke(ADAPTIVE_MIN_LANES)
    console.warn(`BeneosNativeInstaller | thin line (~${Math.round(bps / 1024)} KB/s per stream), reducing to ${budget.decke} parallel transfers`)
  }

  /**
   * MO-159 N1: Sollgroessen der grossen Dateien aus dem Manifest des Packs,
   * EIN Aufruf je Lauf. Nur im Cloud-Weg (Stream und ZIP haben eigene Pfade),
   * nicht auf der Forge (dort gibt es keine Kopfanfrage an die eigene Datei)
   * und nur, wenn online kein anderer Inhalt belegt ist. Jeder Fehler,
   * gesperrt ohne Anmeldung oder Pack ohne Manifest, gibt eine leere Liste:
   * dann wird geladen wie bisher.
   */
  async #groessenVorab() {
    if (this._isForge || !this._frische?.groesseGenuegt) return new Map()
    if (this._streamManifest || this.source?.kind === "zip") return new Map()
    const mgr = window.BeneosScenePacker
    if (!mgr?.getManifest) return new Map()
    try {
      return groessenAusManifest(await mitFrist(mgr.getManifest(this.packageId), SZENEN_FRIST_MS, "pack manifest"))
    } catch (err) {
      console.warn(`BeneosNativeInstaller | ${this.packageId}: no pack manifest, downloading everything`, err)
      return new Map()
    }
  }

  /** Liegt die grosse Datei schon vollstaendig auf dem Server? Im Zweifel nein. */
  async #liegtSchon(a, groessen) {
    const soll = groessen.get(a.relPath)
    if (!soll) return false
    try {
      const r = await fetch(routeAdresse(this.#installedPath(a)) + "?_b=" + Date.now(), { method: "HEAD", signal: AbortSignal.timeout(30000) })
      return liegtGleich(r, soll)
    } catch (_) {
      return false
    }
  }

  async #downloadAssets(assets) {
    // Alle Ziele dieses Laufs; bei einem ungescopten Lauf ist das das ganze
    // Release, und vorige Luecken ausserhalb davon fallen aus dem Vermerk.
    this._laufZiele = new Set(assets.map(a => a.target))
    const total = assets.length
    this._result.totals.assets = total
    // Teil 2 source-gating: an up-to-date, fully-present release has byte-
    // identical source files locally, so skip the download. The verify pass
    // still HEAD-checks and re-fetches anything actually missing, so a
    // partially-deleted install self-heals.
    if (this._skipSource) {
      this.#setzePhasenStatus("Scene assets already up to date")
      this.progress.revealPhase?.("assets", { status: "done", current: total, total })
      this._result.totals.ok += total
      return
    }
    // Fast first pass: download up to DOWNLOAD_CONCURRENCY assets in parallel.
    // Anything that fails here is re-fetched ONE AT A TIME in #verifyAndRepair
    // (the hardened single-stream fallback for a bad/saturated connection).
    this.#setzePhasenStatus("Downloading scene assets")
    this.progress.revealPhase?.("assets", { status: "active", current: 0, total })
    const groessen = await this.#groessenVorab()
    let done = 0
    const budget = this._drossel
    this._netBytes = 0
    this._netMs    = 0
    await runPool(assets, DOWNLOAD_CONCURRENCY, async (a) => {
      const vorhanden = await this.#liegtSchon(a, groessen)
      const res = vorhanden ? { ok: true } : await this.#transferOne(a)
      if (vorhanden) this._result.totals.vorhanden = (this._result.totals.vorhanden || 0) + 1
      if (res.ok) { this._result.totals.ok += 1; this._erledigt.add(a.target) }
      else this.#recordAssetFailure(a.target, res.category, res.error)
      done += 1
      this.progress.handleAssetProgress("Assets", total, done)
      this.progress.revealPhase?.("assets", { status: "active", current: done, total })
      // handleAssetProgress ueberschreibt die Statuszeile: eine laufende grosse
      // Datei kommt zurueck, und waehrend einer 429-Pause soll dort stehen,
      // worauf der Installer wartet.
      this.#zeigeDatei(this._grosseDateien?.aktuell())
      this.#meldePause()
      this.#maybeThrottleLanes(budget)
    }, budget)
    this.progress.revealPhase?.("assets", { status: "done", current: total, total })
  }

  /**
   * Parse each document-collection JSON and createDocuments() in Foundry order
   * (Folders first). Asset refs are relocated into the cloud namespace before
   * create. Failures (whole-type fetch or per-doc create) are recorded.
   */
  async #importDocuments(jsons) {
    const ORDERED_PATHS = [
      "data/folders.json", "data/Scene.json", "data/Actor.json", "data/JournalEntry.json",
      "data/Item.json", "data/Macro.json", "data/Playlist.json", "data/Cards.json", "data/RollTable.json",
    ]
    // Punkt 7 + Task F: when scene-scoped, import the scene structure PLUS the
    // dependency closure of the selected scenes , the journals their note pins
    // reference (POI teleporters, handouts), the scene journal, the ambient
    // playlist, and token actors , so a single-scene install is self-contained.
    // Other release-level docs (items, macros, cards, rolltables) are skipped.
    const sceneScope = this._sceneScope
    const SCENE_SCOPE_ALLOWED = new Set([
      "data/folders.json", "data/Scene.json",
      "data/JournalEntry.json", "data/Playlist.json", "data/Actor.json",
    ])

    for (const relPath of ORDERED_PATHS) {
      if (sceneScope && !SCENE_SCOPE_ALLOWED.has(relPath)) continue
      const url = jsons[relPath]
      if (!url) continue
      const meta = JSON_FILE_TO_PHASE[relPath]
      if (!meta) continue
      const docClass = meta.docClass()
      if (!docClass || typeof docClass.createDocuments !== "function") {
        console.warn("BeneosNativeInstaller | doc class missing for", relPath)
        continue
      }
      this.#setzePhasenStatus(`Importing ${meta.phaseKey}`)

      let raw
      try {
        const blob = await this.#fetchAsset(url, relPath)
        raw = JSON.parse(await blob.text())
      } catch (err) {
        console.warn(`BeneosNativeInstaller | could not fetch ${relPath}`, err)
        // Keep the category the transfer layer already worked out. Without it
        // the report has nothing to reason about and falls back to "unknown"
        // for every document failure, which is the one verdict that helps
        // nobody reading it.
        this._result.docFailures.push({
          type: meta.phaseKey, id: "(all)",
          category: docFailureCategory(err),
          error: String(err?.message || err),
        })
        continue
      }

      let arr = Array.isArray(raw) ? raw : (raw && typeof raw === "object" ? Object.values(raw) : [])
      // Scene-scope: keep only the documents in the dependency closure.
      if (sceneScope) {
        const FILTER_SET = {
          "data/Scene.json":        sceneScope.sceneIds,
          "data/JournalEntry.json": sceneScope.journalIds,
          "data/Playlist.json":     sceneScope.playlistIds,
          "data/Actor.json":        sceneScope.actorIds,
          "data/folders.json":      sceneScope.folderIds,
        }
        const want = FILTER_SET[relPath]
        if (want) arr = arr.filter(d => d?._id && want.has(String(d._id)))
      }
      // Task E: remember imported scenes (id + name) so we can offer an "Open"
      // button afterwards (Overview scene for a release, the scene itself for a
      // single-scene install).
      if (relPath === "data/Scene.json") {
        // V13 -> V14 import bridge. Foundry migrates worlds across core versions,
        // but raw createDocuments() bypasses that migration, so a V13-authored
        // pack installed into a V14 world needs the conversions applied here:
        // scene background/foreground/backgroundColor -> scene.levels[0], tile
        // occlusion.mode -> occlusion.modes, and tile top-left -> anchor-point
        // coordinates. Gated per scene on the pack origin (_stats.coreVersion), so
        // V13 installs and future V14-authored packs are byte-identical. Runs
        // BEFORE rewriteDocAssetPaths so the relocated background src (now under
        // levels[0].background.src) still gets remapped into the cloud namespace.
        // Full analysis: the internal V13/V14 scene differential of 2026-07-07.
        for (const d of arr) {
          if (!d || typeof d !== "object") continue
          // F5: drop the author-world `thumb` path (a <id>-thumb.webp that 404s in
          // the customer world). #regenerateSceneThumbs renders a fresh one after.
          d.thumb = null
          if (packNeedsV14Migration(d)) migrateSceneForV14(d)
        }
        this._importedScenes = arr.map(d => ({ id: String(d?._id), name: String(d?.name || "") }))
      }
      // The same bridge for Actors. It was wired to Scene.json only, so every
      // creature went into a V14 world unconverted: V13 keeps `detectionModes` as
      // a list, V14 as a keyed object, and V14 answers a list with an empty object.
      // Measured over the catalogue, 33 of 766 creatures lose their blindsight
      // that way. Foundry handles the rest of an Actor itself at document
      // construction, so only the prototypeToken needs us.
      if (relPath === "data/Actor.json") {
        for (const d of arr) {
          if (d && typeof d === "object" && packNeedsV14Migration(d)) migrateActorForV14(d)
        }
      }
      // A journal page whose name is an empty string costs the WHOLE journal.
      // JournalEntryPage#name is a StringField({required: true, blank: false}),
      // so Foundry's clean() turns "" into undefined and the create then fails
      // with "name: may not be undefined" , a message that points away from the
      // real cause. createDocuments() throws for the entire batch, the per-doc
      // retry below re-throws for this one, and the release installs with a note
      // pin that leads nowhere. Give the page a name instead of losing it, and
      // warn so the pack stays findable rather than being silently patched.
      if (relPath === "data/JournalEntry.json") {
        for (const d of arr) {
          if (!Array.isArray(d?.pages)) continue
          d.pages.forEach((page, idx) => {
            if (!page || typeof page !== "object") return
            if (String(page.name ?? "").trim()) return
            page.name = game.i18n.format("BENEOS.Cloud.Bmap.Install.UntitledPage", { n: idx + 1 })
            console.warn(`BeneosNativeInstaller | journal page without a name, renamed to "${page.name}"`,
              { journal: d.name, journalId: d._id, pageId: page._id, pack: this.packageId })
          })
        }
      }
      // System-Bruecke fuer Nicht-dnd5e-Welten (siehe #swapActorsForForeignSystem).
      if (relPath === "data/Actor.json" && game.system.id !== "dnd5e") {
        arr = await this.#swapActorsForForeignSystem(arr)
      }
      if (arr.length === 0) continue
      // Punkt 8: reveal this phase with its real document count.
      this.progress.revealPhase?.(meta.phaseKey, { status: "active", current: 0, total: arr.length })
      for (let i = 0; i < arr.length; i++) arr[i] = rewriteDocAssetPaths(arr[i], this._packagedRemap, this._uploadRemap)

      // Beta: Beneos Stream. Second pass over the paths the line above just
      // produced, swapping the ones that stay at the edge for their gate
      // address. Deliberately after the fact and not inside remapAssetString:
      // that function returns early after its prefix swap, so a battlemap path
      // never reaches its exact-match table, and bending it would put a beta
      // concern into the middle of the live install path.
      // Beta: Beneos Stream. The scene rebuild, seit dem 2026-08-23 hier statt
      // im Paket. Das Video verlaesst das Dokument und seine Adresse zieht in
      // eine Markierung, weil ein Video in `texture.src` in der Ladeschranke
      // der Szene haengt und Foundry dort nirgends eine Frist kennt.
      //
      // Reihenfolge ist Absicht: NACH dem Pfadumschreiben, damit hier
      // Installationspfade stehen, und VOR dem Adressenpass darunter, der
      // Standbild und geparkte Videoadresse dann gemeinsam auf das Gate zieht.
      //
      // Nur im Streaming-Modus. Ein heruntergeladenes Video liegt auf der
      // eigenen Platte, laedt in Ortsgeschwindigkeit und gehoert ins Dokument,
      // wo jede andere Foundry-Funktion es sieht. Frueher stand hier deshalb
      // ein Rueckbau; der wird nicht mehr gebraucht, weil gar nichts mehr
      // umgebaut ankommt.
      //
      // `_streamTargets` wird mitgegeben, und zwar nicht als Beiwerk: seine
      // Schluessel sind genau die Dateien, die dieses Release mitbringt. Der
      // Umbau leitete den Namen des Standbilds bis zum 2026-08-24 aus dem Video
      // ab und schrieb ihn ungeprueft ins Dokument. 337 Videos im Bestand haben
      // keins, und fuer jedes davon forderte Foundry bei JEDEM Oeffnen der
      // Szene eine Datei an, die es nicht gibt, mit einer roten Zeile im
      // Konsolenlog des Kunden. Mit der Liste faellt das weg: was nicht
      // drinsteht, wird nicht angefordert.
      if (relPath === "data/Scene.json" && this._streamTargets?.size) {
        const rebuild = globalThis.BeneosStream?.rebuildScenesForStream
        if (rebuild) await rebuild(arr, new Set(this._streamTargets.keys()))
      }

      if (this._streamTargets?.size) {
        const apply = globalThis.BeneosStream?.applyStreamAddresses
        if (apply) for (let i = 0; i < arr.length; i++) arr[i] = apply(arr[i], this._streamTargets)
      }

      if (relPath === "data/Scene.json") {
        this.#regionVerhaltenSaeubern(arr)
        this.#occlusionUebersetzen(arr)
      }

      // WAS DAS PAKET AN DOKUMENTEN MITBRINGT, WIRD HIER FESTGEHALTEN.
      //
      // Beim Entfernen liest der Deinstallierer dieselben Listen sonst noch
      // einmal aus dem Manifest, und das Manifest kommt vom Tor. Ohne
      // Verbindung blieben deshalb Szenen, Journale, Kreaturen und Ordner in
      // der Welt stehen, waehrend Dateien und Vermerk verschwanden: eine halb
      // entfernte Installation, die niemand mehr aufloesen kann.
      //
      // Aufgehoben wird `arr` und nicht `toCreate`. Gefragt ist, was dem
      // Release GEHOERT, nicht was dieser Lauf neu angelegt hat; bei einer
      // Neuinstallation ueber einen bestehenden Stand waere `toCreate` fast
      // leer und der Vermerk danach blind.
      if (relPath !== "data/Playlist.json") {
        this._packDocIds.byPath[relPath] = arr.map(d => String(d?._id || "")).filter(Boolean)
      }

      // Playlists grow, they are never replaced: the export ships each release's
      // playlist with only the few sounds that release uses (same playlist _id +
      // sound _ids). On install we MERGE — add the pack's PlaylistSound(s) not
      // already present (by _id) into the existing playlist, leaving its other
      // sounds untouched; a brand-new playlist is created whole. Never delete a
      // playlist (even in overwrite mode) so ambiences accumulate across installs.
      if (relPath === "data/Playlist.json") {
        await this.#mergePlaylists(arr, docClass, meta)
        continue
      }

      // Szenen werden zusammengefuehrt statt ersetzt, solange der Lauf im
      // Schonmodus laeuft. Siehe #mergeScenes. Der harte Neubau unten bleibt
      // erreichbar, der Nutzer waehlt ihn im Update-Dialog.
      if (relPath === "data/Scene.json" && this.schonen) {
        await this.#mergeScenes(arr, docClass, meta)
        continue
      }

      // Idempotency: a re-install or a 4K<->HD variant switch reuses the SAME
      // document _ids (verified: 4K and HD packs share scene ids). The old code
      // skipped any doc whose _id already existed and still reported success ,
      // so re-installing or switching variant silently did nothing. Fix:
      // OVERWRITE the scene itself (delete + recreate from the pack) so new asset
      // paths + layout take effect; closure docs (folders, journals, playlists,
      // actors) stay create-if-missing so shared/edited docs , and folders that
      // hold other scenes , are never clobbered.
      const coll = game[meta.collection]
      const OVERWRITE_TYPES = new Set(["data/Scene.json"])
      // Teil 2: folders are structural grouping, not user content — never
      // delete+recreate them (that would orphan unrelated scenes to the root),
      // even in full-overwrite mode. Everything else is replaced by _id.
      const NO_OVERWRITE_TYPES = new Set(["data/folders.json"])
      // Im Schonmodus kommen die Actors dazu. Foundry entfernt beim Loeschen
      // eines Actors die Tokens, die ihn referenzieren, und Scene.json wird VOR
      // Actor.json importiert: ein Encounter, das der Kunde aus Paket-Kreaturen
      // vorbereitet hat, verschwaende also unmittelbar nachdem der Szenen-Merge
      // es gerettet hat. Genau das hat der Dialog zugesagt, nicht zu tun.
      // Preis: ein Release, das einen Actor aendert, liefert ihn im Schonmodus
      // nicht nach. Der Knopf "Rebuild from scratch" tut es weiterhin.
      if (this.schonen) NO_OVERWRITE_TYPES.add("data/Actor.json")
      const exists = d => !!(d?._id && coll?.get?.(d._id))
      let toCreate = arr.filter(d => !exists(d))
      let overwritten = 0
      if (this.overwrite && !NO_OVERWRITE_TYPES.has(relPath)) {
        // User confirmed the world-overwrite dialog: replace EVERY existing
        // pack doc of this type by _id (scenes + actors + journals + playlists
        // + items …). Folders stay create-if-missing (NO_OVERWRITE_TYPES above).
        // Szenen nur, wenn sie zum Release gehoeren (MO-095): eine fremde
        // Kundenszene mit derselben Kennung bleibt stehen und wird gemeldet,
        // wie im schonenden Weg. Der Neubau loeschte sie bis 14.4.13.
        let existing = arr.filter(exists)
        let fremdeIds = new Set()
        if (relPath === "data/Scene.json") {
          fremdeIds = this.#fremdeSzenenMelden(existing.map(d => [coll.get(String(d._id)), d]), meta, "not overwritten")
          existing = existing.filter(d => !fremdeIds.has(String(d._id)))
        }
        if (existing.length) {
          try {
            await docClass.deleteDocuments(existing.map(d => String(d._id)))
            overwritten = existing.length
            // all recreated fresh from the pack, except a foreign scene that stays
            toCreate = arr.filter(d => !fremdeIds.has(String(d?._id)))
          } catch (err) {
            console.warn(`BeneosNativeInstaller | overwrite delete failed for ${relPath}`, err)
            // fall through with create-if-missing only (toCreate unchanged)
          }
        }
      } else if (OVERWRITE_TYPES.has(relPath)) {
        // Same _id and a scene of THIS release (istUnsereSzene: same name or
        // our marker) => the same scene (re-install or 4K<->HD switch) => safe
        // to overwrite (delete + recreate from the pack). Otherwise a foreign
        // scene happens to hold this id (cross-pack id collision in relinked
        // packs) => do NOT clobber it; record a conflict so the report warns
        // instead of destroying unrelated content. Seit MO-095 dieselbe Pruefung
        // wie in den anderen Wegen statt des reinen Namensvergleichs.
        const vorhanden = arr.filter(exists)
        const fremdeIds = this.#fremdeSzenenMelden(vorhanden.map(d => [coll.get(String(d._id)), d]), meta, "not overwritten")
        const sameScene = vorhanden.filter(d => !fremdeIds.has(String(d._id)))
        if (sameScene.length) {
          try {
            await docClass.deleteDocuments(sameScene.map(d => String(d._id)))
            overwritten = sameScene.length
            // After deletion the same-scenes report as missing again, so this
            // recreates fresh + just-deleted scenes and still skips foreign-id docs.
            toCreate = arr.filter(d => !exists(d))
          } catch (err) {
            console.warn(`BeneosNativeInstaller | overwrite delete failed for ${relPath}`, err)
            // fall back to create-if-missing only (toCreate stays the fresh set)
          }
        }
      }
      this._result.totals.docsSkippedExisting += (arr.length - toCreate.length)

      if (toCreate.length === 0) {
        // Nothing to add: all docs of this type already present (closure docs we
        // intentionally do not overwrite). Honest no-op, not a failure.
        this.progress.handleAssetProgress(meta.phaseKey, arr.length, arr.length)
        this.progress.revealPhase?.(meta.phaseKey, { status: "done", current: arr.length, total: arr.length })
        continue
      }
      // Foundry does NOT throw on per-document validation failures inside
      // createDocuments: invalid docs are logged to the console, silently
      // dropped, and only the valid rest is created. Count against what
      // actually came back so rejected docs land in docFailures (and the
      // report) instead of being reported as created.
      const recordRejected = (requested, created) => {
        const okIds = new Set((created || []).map(x => String(x.id)))
        for (const d of requested) {
          if (!okIds.has(String(d?._id))) {
            this._result.docFailures.push({ type: meta.phaseKey, id: d?._id || "?", name: d?.name || "", error: "Rejected during document validation (see browser console)" })
          }
        }
      }
      try {
        const created = await docClass.createDocuments(toCreate, { keepId: true })
        this._result.totals.docsCreated += created.length
        recordRejected(toCreate, created)
        if (overwritten) this._result.totals.docsUpdated += overwritten
        // Auch der harte Neubau hinterlaesst den Merker. Sonst stuende die Szene
        // danach ohne da, und das erste schonende Update nach einem Neubau
        // koennte zurueckgezogenen Beneos-Inhalt nicht erkennen und liesse ihn
        // als Leiche stehen.
        if (relPath === "data/Scene.json") await this.#stampAlleSzenen(created, toCreate)
      } catch (err) {
        console.warn(`BeneosNativeInstaller | createDocuments failed for ${relPath}`, err)
        let ok = 0
        for (const d of toCreate) {
          try {
            const cr = await docClass.createDocuments([d], { keepId: true })
            if (cr.length) {
              ok += 1
              this._result.totals.docsCreated += 1
              // Wie der Stapelweg oben (MO-095): ohne Merker gilt eine vom
              // Kunden spaeter umbenannte Szene beim naechsten Lauf als fremd.
              if (relPath === "data/Scene.json") await this.#stampAlleSzenen(cr, [d])
            } else {
              recordRejected([d], cr)
            }
          } catch (e2) {
            console.warn(`BeneosNativeInstaller | doc create skipped (${d?._id})`, e2?.message || e2)
            this._result.docFailures.push({ type: meta.phaseKey, id: d?._id || "?", name: d?.name || "", error: String(e2?.message || e2) })
          }
          this.progress.handleAssetProgress(meta.phaseKey, toCreate.length, ok)
        }
      }
      this.progress.handleAssetProgress(meta.phaseKey, arr.length, arr.length)
      this.progress.revealPhase?.(meta.phaseKey, { status: "done", current: arr.length, total: arr.length })
    }
  }

  /**
   * Schonendes Szenen-Update: nur der Beneos-Inhalt wird ersetzt, alles andere
   * auf der Szene bleibt stehen.
   *
   * WOFUER. Bisher hiess ein Karten-Update `deleteDocuments` plus Neuanlage.
   * Damit verlor der Kunde jedes Mal, was er selbst auf die Szene gelegt hatte:
   * Spieler-Tokens, ein vorbereitetes Encounter, eigene Kacheln als versteckte
   * Schaetze, eigene Notizen. Der Dialog hat das sogar angekuendigt, was das
   * Update fuer jede benutzte Szene praktisch unbrauchbar machte.
   *
   * WORAN BENEOS-INHALT ERKANNT WIRD. An der Kennung, ohne dass wir irgendetwas
   * markieren muessten. Die Szene und jedes eingebettete Dokument kommen mit
   * fester `_id` aus `data/Scene.json` und werden mit `keepId: true` angelegt.
   * Gemessen am 2026-09-18 ueber 40 Pakete, 587 Szenen und 29812 eingebettete
   * Dokumente: alle tragen eine `_id`, keine doppelt, und 4K gegen HD desselben
   * Releases ergab 824 Kennungen auf beiden Seiten ohne eine einzige
   * Abweichung. Was im Paket steht, ist unseres. Alles andere ist seines.
   *
   * Tokens werden wie jede andere Sammlung abgeglichen. Die meisten Pakete
   * bringen keine mit, einige aber schon (`00-beneos_getting_started_tour_HD`,
   * `DiA_-_00_Hellish_Landing_Page`), und deren Tokens sind Beneos-Inhalt wie
   * eine Wand auch.
   *
   * WAS GELOESCHT WIRD. Nur was beim letzten Mal aus dem Paket kam und jetzt
   * nicht mehr darin steht. Woher wir das wissen, steht im Flag
   * `beneos-module.packEmbedIds` an der Szene. Fehlt das Flag, weil die Szene
   * vor dieser Aenderung installiert wurde, wird NICHTS geloescht, nur angelegt
   * und aktualisiert. Beim naechsten Update ist das Flag gesetzt.
   *
   * WAS ZURUECKGESETZT WIRD. Eine vom Kunden verschobene Beneos-Wand oder ein
   * umgefaerbtes Beneos-Licht geht auf den Paketstand zurueck. Betreiberentscheid
   * vom 18.09.2026: sonst koennte ein Update eine fehlerhafte Wand nie mehr
   * reparieren, und genau dafuer gibt es Updates.
   */
  async #mergeScenes(arr, docClass, meta) {
    let angelegt = 0, zusammengefuehrt = 0, geschont = 0, done = 0
    for (const d of arr) {
      const r = await this.#mergeEineSzeneSicher(d, docClass, meta)
      angelegt += r.angelegt
      zusammengefuehrt += r.zusammengefuehrt
      geschont += r.geschont
      done += 1
      this.progress.handleAssetProgress(meta.phaseKey, arr.length, done)
    }
    this._result.sceneMerge = { created: angelegt, merged: zusammengefuehrt, kept: geschont }
    if (geschont > 0) {
      console.log(`BeneosNativeInstaller | scene merge kept ${geschont} of the user's own object(s) across ${zusammengefuehrt} scene(s)`)
    }
    this.progress.revealPhase?.(meta.phaseKey, { status: "done", current: arr.length, total: arr.length })
  }

  /** Eine Szene, drei Ausgaenge: neu anlegen, zusammenfuehren, oder melden. */
  async #mergeEineSzeneSicher(d, docClass, meta) {
    const leer = { angelegt: 0, zusammengefuehrt: 0, geschont: 0 }
    const id = String(d?._id || "")
    const cur = id ? game.scenes?.get?.(id) : null
    try {
      if (!cur) {
        const cr = await docClass.createDocuments([d], { keepId: true })
        if (!cr.length) {
          this._result.docFailures.push({ type: meta.phaseKey, id, name: d?.name || "",
            error: "Rejected during document validation (see browser console)" })
          return leer
        }
        this._result.totals.docsCreated += 1
        await this.#stampPackEmbedIds(cr[0], d)
        return { ...leer, angelegt: 1 }
      }
      if (!this.#istUnsereSzene(cur, d)) {
        // Gleiche Kennung, fremde Szene. Kommt bei neu verknuepften Paketen
        // vor. Nicht anfassen, sondern melden: eine fremde Szene zu
        // ueberschreiben waere schlimmer als ein nicht angekommenes Update.
        this.#fremdeSzenenMelden([[cur, d]], meta, "not merged")
        return leer
      }
      const geschont = await this.#mergeEineSzene(cur, d)
      this._result.totals.docsUpdated += 1
      return { ...leer, zusammengefuehrt: 1, geschont }
    } catch (err) {
      console.warn(`BeneosNativeInstaller | scene merge failed (${id})`, err?.message || err)
      this._result.docFailures.push({ type: meta.phaseKey, id, name: d?.name || "",
        error: String(err?.message || err) })
      return leer
    }
  }

  /**
   * Prueft Paare [Weltszene, Paketszene] mit `istUnsereSzene`. Jede fremde
   * wird als Kollision gemeldet und fuer diesen Lauf als abgewiesen vermerkt
   * (MO-095). Gibt die Kennungen der fremden zurueck.
   */
  #fremdeSzenenMelden(paare, meta, wirkung) {
    const fremde = new Set()
    for (const [cur, d] of paare) {
      if (!cur || this.#istUnsereSzene(cur, d)) continue
      const id = String(d?._id || "")
      fremde.add(id)
      this._abgewieseneSzenen.add(id)
      // B1: hat der Kunde die Szene in der Rueckfrage behalten, ist das seine
      // Entscheidung und kein Fehler: kein Bericht, kein Retry, ein Hinweis.
      if (this._behalteneSzenen?.has(id)) {
        if (!this._result.keptScenes.some(k => k.id === id)) this._result.keptScenes.push({ id, name: String(cur?.name || "") })
        continue
      }
      this._result.docFailures.push({ type: meta.phaseKey, id,
        error: `_id already used by a different scene "${cur?.name || "?"}", ${wirkung} (pack id collision)` })
    }
    return fremde
  }

  /** Siehe die Modulfunktion `istUnsereSzene`. */
  #istUnsereSzene(cur, d) {
    if (this._fremdeFreigegeben?.has(String(cur?.id || ""))) return true
    return istUnsereSzene(cur, d, this.record?.releaseDir)
  }

  /**
   * Schreibt an die Szene, welche eingebetteten Kennungen aus dem Paket kamen,
   * und aus welchem Release. Ohne diesen Merker kann das naechste Update
   * zurueckgezogenen Beneos-Inhalt nicht von Kundeninhalt unterscheiden, und die
   * Szene sammelt bei jedem Update Leichen an.
   */
  async #stampPackEmbedIds(scene, d) {
    await scene.setFlag("beneos-module", "packEmbedIds", this.#packEmbedIds(d))
  }

  /**
   * Setzt den Merker an einer Menge frisch angelegter Szenen. `created` sind die
   * Dokumente, `quelle` die Pack-Eintraege dazu; zugeordnet wird ueber die
   * Kennung, weil createDocuments die Reihenfolge nicht zusichert und abgelehnte
   * Dokumente in `created` fehlen.
   */
  async #stampAlleSzenen(created, quelle) {
    const nachId = new Map((quelle || []).map(d => [String(d?._id || ""), d]))
    for (const szene of (created || [])) {
      const d = nachId.get(String(szene?.id || ""))
      if (!d) continue
      try { await this.#stampPackEmbedIds(szene, d) }
      catch (err) { console.warn("BeneosNativeInstaller | packEmbedIds stamp failed", szene?.id, err?.message || err) }
    }
  }

  /** Der Merkerinhalt fuer ein Pack-Szenendokument. */
  #packEmbedIds(d) {
    return packEmbedIdsMerker(d, this.record?.releaseDir)
  }

  /**
   * Siehe die Modulfunktion `zurueckgezogeneSzenen`. Gelesen werden nur die
   * Szenen aus dem Vermerk, denn nur sie koennen beide Belege tragen.
   */
  #zurueckgezogeneSzenen() {
    const releaseDir = String(this.record?.releaseDir || "")
    if (!releaseDir) return []
    try {
      const vermerk = BeneosInstallState.installedSceneIds(releaseDir)
      const welt = []
      for (const id of vermerk) {
        const s = game.scenes?.get?.(id)
        if (!s) continue
        welt.push({ id, name: String(s.name || ""), merkerReleaseDir: s.getFlag?.("beneos-module", "packEmbedIds")?.releaseDir ?? null })
      }
      const packIds = (this._importedScenes || []).map(s => String(s.id))
      return zurueckgezogeneSzenen(welt, packIds, vermerk, releaseDir)
    } catch (err) {
      console.warn("BeneosNativeInstaller | withdrawn scenes not determined", err?.message || err)
      return []
    }
  }

  /** Der Satz zu result.keptScenes, uebersetzt; leer ohne Szenen. */
  #behaltenSatz(result) {
    try { return behaltenSatz(result?.keptScenes, (k, data) => game.i18n.format(k, data)) }
    catch (_) { return "" }
  }

  /** Der Satz zu result.withdrawnScenes, uebersetzt; leer ohne Szenen. */
  #zurueckgezogenSatz(result) {
    try { return zurueckgezogenSatz(result?.withdrawnScenes, (k, data) => game.i18n.format(k, data)) }
    catch (_) { return "" }
  }

  /**
   * Fuehrt EINE Szene zusammen. Gibt zurueck, wie viele fremde Objekte dabei
   * unangetastet stehen geblieben sind.
   */
  async #mergeEineSzene(cur, d) {
    const EMBEDS = szenenEmbeds()
    // Der Merker wird VOR dem Szenen-Update gelesen. Danach traegt die Szene die
    // `flags` des Pakets, und ein Paket, das selbst ein packEmbedIds-Flag
    // mitbraechte, bestimmte sonst, was gleich als "frueher aus dem Paket" gilt
    // und geloescht wird. Beim ZIP-Weg waehlt der Kunde die Datei selbst, der
    // Wert ist also nicht aus unserer Hand.
    const merkerVorher = cur.getFlag("beneos-module", "packEmbedIds") || null
    const vorher = merkerVorher?.ids || null

    // 1. Szenenebene. Alles aus dem Paket ausser den Kundenfeldern und den
    // eingebetteten Sammlungen, die Schritt 2 einzeln behandelt.
    const update = {}
    for (const [k, v] of Object.entries(d)) {
      if (k === "_id" || EMBEDS[k] || SZENE_KUNDENFELDER.has(k)) continue
      update[k] = v
    }
    // MO-091: der neue Paketname, wenn der Kunde nicht selbst umbenannt hat.
    // MO-095 B2: hat der Kunde die Szene zum Ueberschreiben freigegeben, kommt
    // die Beneos-Fassung samt Paketname, wie im Neubau.
    const freigegeben = this._fremdeFreigegeben?.has(String(cur.id))
    const neuerName = freigegeben
      ? (String(d?.name || "").trim() || null)
      : szenenNameNachUpdate(cur.name, d?.name, merkerVorher, this.record?.releaseDir)
    if (neuerName) update.name = neuerName
    // Aus demselben Grund darf der Merker des Pakets nicht mitgeschrieben werden.
    if (update.flags?.["beneos-module"]?.packEmbedIds !== undefined) {
      update.flags = foundry.utils.duplicate(update.flags)
      delete update.flags["beneos-module"].packEmbedIds
    }
    if (Object.keys(update).length) await cur.update(update)

    // 2. Eingebettete Dokumente je Sammlung.
    let fremd = 0, ohneId = 0
    for (const [feld, docName] of Object.entries(EMBEDS)) {
      const roh = Array.isArray(d?.[feld]) ? d[feld] : []
      const packListe = roh.filter(e => e?._id)
      ohneId += roh.length - packListe.length

      const vorhandenIds = new Set((cur[feld]?.map?.(x => String(x.id)) || []))
      // Ohne Merker wird NICHT geloescht: dann ist nicht unterscheidbar, ob ein
      // Objekt aus einem frueheren Paket stammt oder der Kunde es gelegt hat.
      const frueherAusPack = new Set((vorher?.[feld] || []).map(String))

      const plan = szenenSammlungAbgleich(packListe, vorhandenIds, frueherAusPack)
      fremd += plan.fremd

      if (plan.loeschen.length) await cur.deleteEmbeddedDocuments(docName, plan.loeschen)
      const { zuerst, danach } = docName === "Token"
        ? tokenUpdatesAufteilen(plan.aktualisieren, tid => !!cur[feld]?.get?.(tid)?.actorLink)
        : { zuerst: plan.aktualisieren, danach: [] }
      if (zuerst.length) await cur.updateEmbeddedDocuments(docName, zuerst)
      if (danach.length) await cur.updateEmbeddedDocuments(docName, danach)
      if (plan.anlegen.length) await cur.createEmbeddedDocuments(docName, plan.anlegen, { keepId: true })
    }

    // Ein Paketeintrag ohne Kennung kann nicht zugeordnet werden und faellt
    // hier heraus. Gemessen ueber 40 Pakete und 29812 eingebettete Dokumente
    // kam das nie vor, also wird es gemeldet und nicht stillschweigend gelebt.
    if (ohneId > 0) {
      this._result.docFailures.push({ type: "scenes", id: String(cur.id), name: String(cur.name || ""),
        error: `${ohneId} embedded document(s) in the pack have no _id and were not merged` })
    }

    await cur.setFlag("beneos-module", "packEmbedIds", this.#packEmbedIds(d))
    return fremd
  }

  /**
   * Merge playlists instead of replacing them. A new playlist is created whole
   * (with its sounds). An existing playlist (same _id) keeps its sounds and only
   * gains the pack's PlaylistSound(s) that aren't already present (matched by
   * _id), preserving the original sound _ids. So a release's ambiences are added
   * to the shared playlist, which grows with each install.
   */
  async #mergePlaylists(arr, docClass, meta) {
    const coll = game.playlists
    let created = 0, soundsAdded = 0, done = 0
    for (const pl of arr) {
      const id = String(pl?._id || "")
      // Eine Playlist gehoert dem Release nur mit IHREN Klaengen. Der
      // Deinstallierer nimmt genau diese heraus und loescht die Playlist erst,
      // wenn sie danach leer ist; ohne die Klangkennungen wuerde er entweder
      // nichts entfernen oder eine geteilte Playlist mitreissen.
      if (id) {
        this._packDocIds.playlists.push({
          id,
          sounds: (Array.isArray(pl.sounds) ? pl.sounds : [])
            .map(s => String(s?._id || "")).filter(Boolean),
        })
      }
      const existing = id ? coll?.get?.(id) : null
      try {
        if (!existing) {
          await docClass.createDocuments([pl], { keepId: true })   // whole playlist + its sounds
          created += 1
        } else {
          const have = new Set((existing.sounds?.contents ?? existing.sounds ?? []).map(s => String(s?.id ?? s?._id)))
          const missing = (Array.isArray(pl.sounds) ? pl.sounds : []).filter(s => s?._id && !have.has(String(s._id)))
          if (missing.length) {
            await existing.createEmbeddedDocuments("PlaylistSound", missing, { keepId: true })
            soundsAdded += missing.length
          }
        }
      } catch (err) {
        console.warn("BeneosNativeInstaller | playlist merge failed", id, err?.message || err)
        this._result.docFailures.push({ type: meta.phaseKey, id: id || "?", error: String(err?.message || err) })
      }
      done += 1
      this.progress.handleAssetProgress?.(meta.phaseKey, arr.length, done)
    }
    this._result.totals.docsCreated += created
    // Count merged sounds as updates so completion isn't reported as "no changes".
    if (soundsAdded) this._result.totals.docsUpdated += soundsAdded
    this.progress.revealPhase?.(meta.phaseKey, { status: "done", current: arr.length, total: arr.length })
  }

  /**
   * Post-install integrity pass. HEAD-checks every asset (non-Forge) plus the
   * known failures, and re-fetches misses through the robust transfer layer.
   * On Forge the upload's returned path is the success signal (no HEAD).
   */
  async #verifyAndRepair(assets) {
    this.#setzePhasenStatus("Verifying installed assets")
    const gesamt = assets.length
    this.progress.revealPhase?.("verify", { status: "active", current: 0, total: gesamt })
    // A file the server refused for its SIZE is refused again, byte for byte,
    // every time it is offered. Repairing it re-downloads the whole asset from
    // the cloud only to be turned away by the same proxy rule, so it is left
    // out of the repair pass entirely and keeps the category that names its
    // cause. It is missing on disk, so the HEAD pass below would otherwise
    // pick it straight back up.
    const hopeless = new Set(this._result.assetFailures.filter(f => f.category === INSTALL_ERROR.TOOLARGE).map(f => f.target))
    // Kandidaten sind die Fehlschlaege dieses Laufs UND die Luecken, die der
    // vorige Lauf im Vermerk hinterliess. Ohne die zweiten blieb eine Datei auf
    // The Forge fuer immer weg: dort gibt es keinen HEAD-Durchgang, und ein
    // vollstaendig vorhandenes Release ueberspringt den Download (TICK-17).
    const byTarget = new Map(reparaturKandidaten({
      assets, fehler: this._result.assetFailures, vorigeLuecken: this._vorigeLuecken,
      hoffnungslosKategorie: INSTALL_ERROR.TOOLARGE, erledigt: this._erledigt,
    }).map(a => [a.target, a]))
    if (!this._isForge) {
      // HEAD-checks are cheap + read-only -> run them in parallel.
      let geprueft = 0
      await runPool(assets, DOWNLOAD_CONCURRENCY, async (a) => {
        // Der Fortschritt zaehlt JEDE Datei, auch die uebersprungene: die
        // Leiste misst den Durchlauf, nicht die Zahl der Pruefungen. Wer sie
        // an den Pruefungen aufhaengt, laesst sie bei jedem zu grossen Asset
        // vor dem Ende stehenbleiben.
        if (!byTarget.has(a.target) && !hopeless.has(a.target)) {
          // TICK-17: was der HEAD-Durchgang vorfindet, gilt als erledigt und
          // faellt aus den missingTargets des neuen Vermerks.
          if (await this.#headCheck(this.#installedPath(a))) this._erledigt.add(a.target)
          else byTarget.set(a.target, a)
        }
        this.progress.revealPhase?.("verify", { status: "active", current: ++geprueft, total: gesamt })
      })
    }
    const candidates = [...byTarget.values()]
    if (candidates.length === 0) {
      this.progress.revealPhase?.("verify", { status: "done", current: gesamt, total: gesamt })
      return
    }

    // Hardened fallback: re-fetch failed/missing assets ONE AT A TIME. A single
    // stream is gentler on a bad/saturated connection than the parallel first
    // pass, so flaky transfers are far more likely to complete on this retry
    // (slower, but robust).
    this.#setzePhasenStatus(`Retrying ${candidates.length} asset(s) one at a time`)
    // Auch hier bleibt eine grosse Datei liegen, die vollstaendig da ist: ein
    // Upload kann in die Frist gelaufen und trotzdem angekommen sein.
    const groessen = await this.#groessenVorab()
    for (let i = 0; i < candidates.length; i++) {
      const a = candidates[i]
      const res = (await this.#liegtSchon(a, groessen)) ? { ok: true } : await this.#transferOne(a)
      let ok = res.ok
      if (ok && !this._isForge) ok = await this.#headCheck(this.#installedPath(a)) // confirm on disk
      if (ok) {
        this.#clearAssetFailure(a.target)
        this._erledigt.add(a.target)
        this._result.totals.repaired += 1
      } else {
        // No category means #transferOne returned ok and only the HEAD above
        // said no: that is VERIFY, not UNKNOWN. Filing it as UNKNOWN cost a
        // whole support round on 2026-08-21, because the report then names no
        // cause at all for the one failure mode whose cause we do know.
        this.#recordAssetFailure(a.target, res.category || INSTALL_ERROR.VERIFY, res.error || new Error("still missing after repair"))
      }
      this.progress.handleAssetProgress("Repair", candidates.length, i + 1)
    }
    this.progress.revealPhase?.("verify", { status: "done", current: gesamt, total: gesamt })
  }

  /**
   * Robust existence check against the data store: cache-busted HEAD that also
   * rejects hosts which answer 200 with an HTML error page for missing files,
   * and rejects uninstall stubs.
   *
   * Foundry gives modules no way to delete a file, so the uninstaller frees
   * space by overwriting each asset with a 1-byte placeholder. Such a file
   * answers 200 and would otherwise pass as a healthy asset, which would let the
   * repair pass wave a broken file through on a later reinstall. Anything at or
   * below STUB_MAX_BYTES counts as missing; no real asset is that small.
   */
  async #headCheck(target) {
    try {
      const url = routeAdresse(target) + "?_b=" + Date.now()
      const r = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(30000) })
      if (!r.ok) return false
      const len = Number(r.headers.get("content-length"))
      if (Number.isFinite(len) && len <= STUB_MAX_BYTES) return false
      // MO-159: text/html is how some hosts answer a MISSING file (a 200 error
      // page), but also how some servers deliver an SVG. The content type cannot
      // tell the two apart, the server's own file listing can: it lists the
      // file only if it exists. Real case: 9 map icons reported "still missing
      // after repair" although they were on disk.
      if (/text\/html/i.test(r.headers.get("content-type") || "")) return this._verzeichnisFuehrt(target)
      return true
    } catch (_) {
      return false
    }
  }

  /**
   * Fuehrt der Dateibrowser des Servers diese Datei? Einmal je Verzeichnis und
   * Lauf gefragt, mit Frist; jeder Fehler heisst "nein", wie vorher.
   * Nicht privat: stream-unterpfad.test schneidet #headCheck einzeln heraus,
   * ein this.#-Aufruf liesse sich dort nicht bauen.
   */
  async _verzeichnisFuehrt(target) {
    const pfad = stripLeadSlash(String(target))
    const schnitt = pfad.lastIndexOf("/")
    const dir = schnitt > 0 ? pfad.slice(0, schnitt) : ""
    const roh = (s) => { try { return decodeURIComponent(s) } catch (_) { return s } }
    const name = roh(pfad.slice(schnitt + 1))
    this._verzeichnisse ??= new Map()
    if (!this._verzeichnisse.has(dir)) {
      this._verzeichnisse.set(dir, mitFrist(this._fp.browse(this._source, dir), SZENEN_FRIST_MS, `listing of ${dir}`)
        .then(res => new Set((res?.files || []).map(f => roh(String(f).slice(String(f).lastIndexOf("/") + 1)))))
        .catch(() => new Set()))
    }
    return (await this._verzeichnisse.get(dir)).has(name)
  }

  // ---- Reporting -----------------------------------------------------------

  async #showReport(result) {
    // Telemetrie: ein Summary-Event pro fehlgeschlagenem Install-Lauf, damit
    // Installationsfehler (permission/quota/notfound/...) im Analytics-
    // Dashboard sichtbar werden und nicht nur im Client-Report-Dialog.
    try { game.beneos?.analytics?.trackInstallError?.(result) } catch (_) { /* swallow */ }
    try {
      const mod = await import("./beneos-install-report.mjs")
      const open = () => mod.BeneosInstallReport.show(result, {
        // Dieselben Argumente wie der Lauf selbst. Der Retry repariert, die
        // missingTargets des Vermerks sagen ihm, was fehlt; vor dem Ueberschreiben
        // vorhandener Szenen fragt er wie jeder andere Lauf.
        onRetry: () => BeneosNativeBattlemapInstaller.install({ ...this._aufruf }),
      })
      // Let the progress window re-open this report via its "Show report" button.
      this.progress.setReportOpener?.(open)
      open()
    } catch (e) {
      console.warn("BeneosNativeInstaller | report dialog failed", e)
      const n = (result.assetFailures.length + result.docFailures.length) || 0
      try { ui.notifications.warn(game.i18n.format("BENEOS.Cloud.Install.AssetsMissing", { count: n })) }
      catch (_) { ui.notifications.warn(`${n} asset(s) could not be installed. See console.`) }
    }
  }
}

// Expose globally so the cloud-window handler can route to it without an
// import cycle (cloud-window-v2.mjs loads ESM-only too).
globalThis.BeneosNativeBattlemapInstaller = BeneosNativeBattlemapInstaller
