/**
 * The streaming mode of the release installer.
 *
 * Today an install copies roughly 170 files into the world and then rewrites the
 * document paths to match. In streaming mode the heavy files are not copied at
 * all: the documents carry the address of the gate instead, and the browser
 * fetches the bytes the first time a scene is actually opened.
 *
 * The split is not decided here. Every manifest entry carries the role it was
 * given when the release was prepared, and this file only obeys it. Five roles
 * occur, and the module treats each differently:
 *
 *   edge    an address per release, behind the key check
 *   shared  one address for content several releases have in common, no key
 *   local   downloaded into the world. Two kinds of picture end up here: the
 *           ones a failed edge must not take, and, since 2026-08-28, everything
 *           an Actor or Item document names. The second kind is not about size
 *           but about where it is shown: a portrait in a sidebar directory is a
 *           plain <img>, and a plain <img> never passes this module.
 *           Since 2026-11-08 that second kind has a second lock, on this side:
 *           `FELDER_NIE` refuses a gate address for an `img` field even when
 *           the manifest asks for one, and says so. See `OP-PRJ-149`.
 *   doc     the document collections
 *   skip    not downloaded and not rewritten: the client already has the file
 *
 * Measured over the fifteen beta releases: 18.98 GB moves to the edge, 0.03 GB
 * collapses into the shared space, 0.38 GB stays on the customer's disk, and
 * 0.01 GB is not shipped at all.
 *
 * Two things are deliberately NOT done here.
 *
 * The existing rewrite is left alone. `remapAssetString` returns early after its
 * prefix swap, so a battlemap path never reaches the exact-match table, and
 * bending that function would put a beta concern into the middle of the live
 * install path. Instead the addresses are applied in a second pass afterwards,
 * against the very paths the first pass produced.
 *
 * Nothing is touched that is not in the pack list. A customer's own picture
 * appears in no manifest, so it cannot be rewritten by accident.
 */

import { MODULE_ID, assetUrl, downloadMode, istFremdLeser, pinStillsEnabled, schluesselfreiAdresse, streamBase, streamEnabled, streamKey } from "./stream-settings.mjs"
// Die Gegenrichtung gibt es nicht: stream-fetch kennt weder diese Datei noch
// `assetUrl`, deshalb kann kein Ladekreis entstehen.
import { merkePruefsummen } from "./stream-fetch.mjs"
import { istZeichenAdresse, schluesselAdresse, zeichenAbgewiesen, zeichenAdresse, zeichenVerwerfen } from "./stream-zeichen.mjs"
import { htmlSchluesselfrei, textSchluesselfrei } from "./stream-html.mjs"

const PACK_SOURCE_PREFIX = "beneos_assets/beneos_battlemaps/"
const CLOUD_INSTALL_PREFIX = "beneos_assets/cloud/battlemaps/"
const PACKAGED_INSTALL_PREFIX = "beneos_assets/cloud/packaged/"
const DOC_DIR = "_docs/"

const stripLeadSlash = (p) => String(p).replace(/^\/+/, "")

/**
 * Where a packed asset ends up in the world. Mirrors the installer's own rule,
 * both halves of it (beneos-native-installer.mjs:755-770).
 *
 * The second half matters now and did not before. Anything that does not land
 * in a `beneos_assets/` namespace is relocated under the packaged prefix,
 * because writing it back into `modules/` or `icons/` would be overwritten by
 * the next package update. While only video and sound were streamed the point
 * never came up, since both always sit under `beneos_assets/`. With pictures
 * streamed it comes up at once: the scene thumbnails under `worlds/` would get
 * a key that matches nothing after the rewrite, and the second pass would walk
 * silently past them.
 */
function installedPath(inWorld) {
  const swapped = inWorld.includes(PACK_SOURCE_PREFIX)
    ? inWorld.split(PACK_SOURCE_PREFIX).join(CLOUD_INSTALL_PREFIX)
    : inWorld
  return /^beneos_assets\//i.test(swapped)
    ? swapped
    : PACKAGED_INSTALL_PREFIX + stripLeadSlash(swapped)
}

/**
 * Split a package directory into release and variant.
 *
 * The stock names them `beneos_bm_<slug>_foundry_4k`, `_hd`, or plain
 * `_foundry` for the handful of single-edition packs. The bucket is laid out
 * the same way, so the address of a file is its key and nothing has to be
 * looked up.
 */
export function releaseFromPackage(packageId) {
  const m = /^(.+?)_foundry(?:_(4k|hd))?$/i.exec(String(packageId || ""))
  if (!m) return { release: String(packageId || ""), variant: "single" }
  return { release: m[1], variant: (m[2] || "single").toLowerCase() }
}

/**
 * Ein Fehler des Manifests mit seiner Art (stre-T-788): `fehlt` (404/410, das
 * Release liegt nicht am Tor), `abgewiesen` (das Tor verweigert den Zugriff) oder
 * `kaputt` (alles andere). Das Umstellfenster nennt danach dem Kunden den Grund;
 * vorher stand jede Art unter "not available on the gate". Der Text bleibt.
 */
function manifestFehler(text, grund) {
  return Object.assign(new Error(text), { grund })
}

/**
 * The file list of one release variant, as written by the preparation tool.
 * Every entry carries its role: `edge` stays an address, `local` is downloaded,
 * `doc` is a document collection.
 */
export async function loadStreamManifest(release, variant) {
  // Cache-busted on purpose. The manifest decides, per file, whether it is
  // downloaded or stays an address, and it lives at a fixed address whose
  // content changes every time a release is prepared again. Measured on
  // 2026-08-12: a re-published release installed from the previous run's
  // manifest, held at the edge, and pulled down 62 files that should have
  // stayed remote. Nothing failed and nothing was logged.
  const url = `${assetUrl(release, variant, "stream-manifest.json")}?t=${Date.now()}`
  const response = await fetch(url, { cache: "no-store" })
  if (!response.ok) {
    throw manifestFehler(`stream manifest unavailable (${response.status}) for ${release}/${variant}`,
      response.status === 404 || response.status === 410 ? "fehlt" : "kaputt")
  }
  // Weist das Tor ab, liefert es den Platzhalter mit 200 und dieser
  // Kopfzeile. Ohne die Abfrage kaeme ein roher Parserfehler beim Kunden an
  // (stre-T-115, im Rueckfall ist jede Zeile installierbar).
  if (response.headers?.get?.("x-beneos-denied") === "1") {
    throw manifestFehler(game.i18n.localize("BENEOS.Stream.ManifestDenied"), "abgewiesen")
  }
  const manifest = await response.json()
  if (!Array.isArray(manifest?.entries)) {
    throw manifestFehler(`stream manifest malformed for ${release}/${variant}`, "kaputt")
  }

  // Adressen und Pruefsummen an den Abrufweg melden.
  //
  // HIER, WEIL DIESE FUNKTION DIE EINZIGE STELLE IST, ueber die ein Manifest in
  // dieses Modul gelangt. Der Installierer laedt es, der Rechtsklick auf eine
  // Szene laedt es, und beide kommen durch diese Zeilen. Eine zweite Meldestelle
  // waere eine zweite Wahrheit.
  //
  // Damit kann `ausGleichemInhalt` eine Datei aus dem Speicher liefern, die
  // unter der Adresse eines ANDEREN Release schon liegt. Ohne Wirkung, solange
  // nur ein Release im Spiel ist; die Meldung kostet dann ein paar Kilobyte
  // Verzeichnis und sonst nichts.
  //
  // Ohne `await` und ohne Fehlerausgang: ein Verzeichnis, das nicht zustande
  // kommt, macht den Abruf langsamer, aber nicht falsch. Eine Ausnahme hier
  // wuerde dagegen jede Installation abbrechen.
  try {
    const paare = []
    for (const e of manifest.entries) {
      const key = e?.key
      const sha = e?.sha256
      if (typeof key !== "string" || typeof sha !== "string") continue
      // Dokumente tragen den Praefix `_docs/` und werden nie ueber den
      // Speicherweg geholt. Sie ins Verzeichnis zu nehmen braechte nichts.
      if (key.startsWith("_docs/")) continue
      // Die Bytes gehen mit: schreibGeteilt braucht nach einem Update die
      // Groesse der neuen Datei (stre-T-1122).
      paare.push([assetUrl(release, variant, key), sha, Number(e?.bytes) || 0])
    }
    merkePruefsummen(paare)
  } catch (_) { /* das Verzeichnis ist Kuer, das Manifest ist Pflicht */ }

  return manifest
}

/**
 * Turn a manifest into what the installer expects.
 *
 * `packInfo` is shaped exactly like the one a ZIP or the cloud produces, so
 * `#classifyPack` and everything behind it stay untouched. `streamTargets` is
 * the extra part: installed path -> gate address, for the files that are never
 * copied.
 */
export function buildStreamPack(manifest, release, variant) {
  const packInfo = {}
  const streamTargets = new Map()
  const download = downloadMode()
  let edgeBytes = 0
  let localBytes = 0
  let sharedBytes = 0
  let skipped = 0
  let pinned = 0

  // Nicht nur die Summe, auch das groesste einzelne Stueck.
  //
  // Die Vorabsonde des Installers fragt einen Kunden-Proxy, ob er Koerper
  // dieser Groesse annimmt. Bisher probte sie feste 2 MB, weil das Manifest
  // angeblich keine Groessen fuehrt. Es fuehrt sie: `entry.bytes` steht seit
  // Schema 4 an jedem Eintrag. Gemessen am 2026-09-06 ueber alle 286
  // ausgelieferten Manifeste: 1.626 Eintraege mit der Rolle `local`, Mittelwert
  // 50,5 KB, P99 302 KB, groesstes Stueck 1,978 MB. Nur VIER liegen ueber
  // 1 MB, und es sind zwei Bilder in zwei Varianten desselben Release.
  //
  // Mit dieser Zahl fragt die Sonde die richtige Frage: nimmt der Server das
  // an, was dieser Lauf wirklich schreibt. Ein Kunde hinter dem
  // nginx-Standard von 1 MB wird damit nicht mehr abgewiesen, obwohl sein
  // Server jede Datei des Laufs angenommen haette.
  let localMaxBytes = 0
  const zaehleLokal = (n) => {
    const b = Number(n) || 0
    localBytes += b
    if (b > localMaxBytes) localMaxBytes = b
  }

  for (const entry of manifest.entries) {
    const key = stripLeadSlash(entry.key)

    if (key.startsWith(DOC_DIR)) {
      // Cache-busted for the same reason as the manifest. A document collection
      // is rewritten every time a release is prepared again, and it sits at a
      // fixed address; without this the edge answers with the version it has
      // been holding, and the install builds a world from documents that no
      // longer describe the package it just fetched.
      packInfo[`data/${key.slice(DOC_DIR.length)}`] =
        `${assetUrl(release, variant, key)}?t=${Date.now()}`
      continue
    }

    // Neither downloaded nor rewritten. The reference is left exactly as the
    // document wrote it, because Foundry resolves `icons/...` against its own
    // installation and the module's own icons ship with the module. Verified
    // by checksum on 2026-08-12, not assumed: all 345 module-owned files in the
    // beta packages are byte-identical to the installed ones.
    if (entry.role === "skip") {
      skipped += 1
      continue
    }

    // The cautious variant, off by default. The manifest marks per file whether
    // it is one of the pictures a scene needs in order to draw at all; with the
    // switch on those are downloaded instead of streamed. Keeping the mark in
    // the manifest rather than in the role is what lets the two forms be
    // compared by reloading rather than by preparing and publishing again.
    if (!download && entry.pin && pinStillsEnabled()) {
      packInfo[`data/assets/${key}`] = assetUrl(release, variant, key)
      zaehleLokal(entry.bytes)
      pinned += 1
      continue
    }

    // The measuring mode. Every remaining file is fetched and written into the
    // world, so the release lands on disk exactly as the cloud route lands it
    // and the two routes differ in one thing only: where the bytes came from.
    // `streamTargets` stays empty, which makes the second pass a no-op by
    // itself, and the video is put back into its tile further down.
    if (download) {
      packInfo[`data/assets/${key}`] = entry.role === "shared"
        ? (entry.url || assetUrl(release, variant, key))
        : assetUrl(release, variant, key)
      zaehleLokal(entry.bytes)
      continue
    }

    // Never enter packInfo: an entry there would be downloaded.
    if (entry.role === "edge") {
      streamTargets.set(stripLeadSlash(installedPath(key)),
                        assetUrl(release, variant, key))
      edgeBytes += entry.bytes || 0
      continue
    }
    if (entry.role === "shared") {
      // The address does not follow from release and variant, so it cannot be
      // derived and is read from the manifest. A shared entry without one is
      // dropped to the per-release address rather than guessed at.
      const url = entry.url || assetUrl(release, variant, key)
      streamTargets.set(stripLeadSlash(installedPath(key)), url)
      sharedBytes += entry.bytes || 0
      continue
    }

    // `local`: wird installiert und bleibt es. Seit dem 2026-08-28 vergibt der
    // Manifestbauer die Rolle fuer alles, was ein Actor- oder Item-Dokument als
    // Bild nennt. Grund ist nicht die Groesse, sondern der Ort: ein Portrait im
    // Verzeichnis der Seitenleiste ist ein gewoehnliches `<img>`, und ein `<img>`
    // laeuft an diesem Modul vorbei. Kein Zwischenspeicher, kein Wachhund, keine
    // Erkennung eines fehlenden Netzes, keine Behandlung einer Ablehnung. Wer
    // durch das Verzeichnis scrollt, fragt sonst je Zeile ungeschuetzt den Rand,
    // fuer Kreaturen, die er nur sieht.
    if (entry.role === "local") {
      packInfo[`data/assets/${key}`] = assetUrl(release, variant, key)
      zaehleLokal(entry.bytes)
      continue
    }

    // Eine Rolle, die dieses Modul nicht kennt. Herunterladen ist die richtige
    // Ausfallrichtung, denn eine Datei auf der Platte fehlt nie. Sie aber
    // stillschweigend zu behandeln, verschluckt einen Tippfehler im Manifest
    // genauso wie eine kuenftige Rolle, und beides gehoert gesagt.
    console.warn(`Beneos Stream | unbekannte Rolle "${entry.role}" fuer ${key}, wird heruntergeladen`)
    packInfo[`data/assets/${key}`] = assetUrl(release, variant, key)
    zaehleLokal(entry.bytes)
  }

  return { packInfo, streamTargets, edgeBytes, localBytes, localMaxBytes, sharedBytes, skipped, pinned, download }
}

/**
 * The streamed release listing, in the shape the cloud window's own listing has.
 *
 * There is no database behind it: the gate filters a static catalogue against
 * the key and returns the rows unchanged, so the window can render and install
 * from them without knowing where they came from.
 */
export async function listReleases() {
  // Mit Sitzungszeichen auch ohne eingebauten Ersatz (Modus aus); mit Ersatz
  // ist der Tausch dort derselbe und aendert nichts mehr (stre-T-124).
  const adresse = zeichenAdresse(`${streamBase().replace(/\/+$/, "")}/catalog/${streamKey()}`)
  let response = await fetch(adresse)
  // Ohne Ersatz (Modus aus) fehlt dessen Rueckweg: weist das Tor das Zeichen
  // ab, einmal mit Schluessel (Kalt-Review 01.12.). Mit Ersatz kommt hier nie
  // eine Abweisung an, der Ersatz hat schon getauscht.
  if (istZeichenAdresse(adresse) && zeichenAbgewiesen(response)) {
    zeichenVerwerfen()
    response = await fetch(schluesselAdresse(adresse))
  }
  if (!response.ok) {
    // Der Status geht mit, damit das Fenster 403 (abgewiesen) vom Ausfall
    // unterscheiden kann (stre-T-130). Die Meldung bleibt, wie sie war.
    throw Object.assign(new Error(`stream catalogue unavailable (${response.status})`), { status: response.status })
  }
  const body = await response.json()
  if (!Array.isArray(body?.releases)) {
    throw new Error("stream catalogue malformed")
  }
  return body.releases
}

/**
 * Medienadressen in HTML. Dieselbe Regex steht seit jeher dreimal im Modul, in
 * beneos-asset-path-repair.js:626, beneos-asset-watcher.js:409 und
 * beneos-scenepacker.js:563. Sie wird hier bewusst in derselben Form benutzt,
 * damit vier Stellen dieselbe Vorstellung davon haben, was eine Medienadresse
 * in HTML ist.
 */
const HTML_SRC_RE = /<(?:img|video|source|audio)\b[^>]*\bsrc\s*=\s*(["'])([^"']+)\1/gi

/**
 * Felder, in die NIE eine Toradresse geschrieben wird, `OP-PRJ-149`.
 *
 * ─── WARUM DIESE LISTE HIER STEHT UND NICHT AUF DEM SERVER ──────────────────
 *
 * Sie steht hier ZUSAETZLICH und nicht STATTDESSEN. Der Manifestbauer vergibt
 * seit dem 2026-08-28 die Rolle `local` fuer alles, was ein Actor- oder
 * Item-Dokument als Bild nennt, und damit kommen diese Dateien gar nicht in
 * `streamTargets`. Diese Liste ist deshalb HEUTE WIRKUNGSLOS, und das ist
 * Absicht: sie ist der zweite Riegel an einer anderen Stelle.
 *
 * Gemessen am 08.11.2026 haengt der ganze Schutz an EINER Entscheidung, und
 * die faellt auf cluster031 in `tools/generate-stream-manifest.php`. Diese
 * Datei gehorcht ihr nur; ihr eigener Kopf sagt es im Wortlaut: "The split is
 * not decided here." Vergibt der Bauer eine `img`-Quelle je als `edge`, sei es
 * durch einen Fehler, eine neue Rolle oder einen Dokumenttyp, an den niemand
 * gedacht hat, dann schreibt `applyStreamAddresses()` den Streamschluessel in
 * `Actor.img` und `Item.img`. Und genau diese zwei Felder REISEN BEIM EXPORT
 * MIT, waehrend ein Szenendokument selten weitergegeben wird. Das ist die
 * Begruendung der Felderregel, Wort fuer Wort aus `OP-PRJ-149`: "Ohne die
 * Felderregel reist der Schluessel in jedem exportierten Actor mit."
 *
 * ─── WARUM DER FELDNAME UND NICHT DER PFAD ──────────────────────────────────
 *
 * `img` ist in Foundry durchgaengig das LISTENBILD: das Portrait eines Actors,
 * das Symbol eines Gegenstands. Genau diese zwei bleiben nach dem Bauplan
 * oertlich, und zwar nicht wegen ihrer Groesse, sondern wegen ihres Ortes: ein
 * Portrait im Verzeichnis der Seitenleiste ist ein gewoehnliches `<img>`, und
 * ein `<img>` laeuft an diesem Modul vorbei. Dieselbe Grenze zieht der
 * Browser-Client unabhaengig durch, dort wirft `avatarPruefen()`.
 *
 * Der Feldname faengt damit auch die eingebetteten Gegenstaende eines Actors,
 * `items[].img`, ohne dass hier ein Pfad geraten werden muss. Ein Pfad waere
 * ausserdem falsch, denn diese Funktion wird je DOKUMENT gerufen und kennt
 * seinen Typ nicht.
 *
 * NICHT gesperrt ist `texture.src` und nicht `src`. Das sind die Leinwand- und
 * die Seitenbilder, und die gehen nach Teil 3 A des Bauplans ausdruecklich ans
 * Tor. Eine Sperre dort hiesse, das Streaming auszubauen.
 */
const FELDER_NIE = new Set(["img"])

/**
 * Was die Sperre schon gefangen hat, je Sitzung einmal.
 *
 * DIE MELDUNG IST DER HALBE ZWECK. Ein stiller Riegel schuetzt und verschweigt
 * dabei, dass der Manifestbauer etwas falsch vergeben hat; dann ist der
 * Kundenexport sauber und der Fehler bleibt Jahre liegen. Gemeldet wird der
 * SCHLUESSEL DER DATEI und nicht die gebildete Toradresse, denn die trug genau
 * den Streamschluessel, um den es hier geht.
 */
const gesperrtGemeldet = new Set()

/**
 * Die Gate-Adresse zu einem installierten Pfad, oder null.
 *
 * Exportiert seit stre-T-064: die Umstellung einer Bestandswelt schlaegt mit
 * genau dieser Normalisierung nach (fuehrender Schraegstrich weg, dekodiert),
 * damit sie dieselben Werte trifft wie der Installer.
 */
export function gateAdresseFuer(wert, streamTargets) {
  let key = stripLeadSlash(wert)
  try { key = stripLeadSlash(decodeURIComponent(wert)) } catch (_) { /* keep raw key */ }
  return streamTargets.get(key) || null
}

/**
 * Second pass over a document: swap installed paths for gate addresses.
 *
 * Runs after the installer's own rewrite, on the paths that rewrite produced.
 * Exact matches only, and only against the map built from this release's file
 * list, so anything the customer put there stays as it is.
 *
 * DER ZWEITE TREFFERTYP, seit dem 25.08.2026: Adressen mitten im HTML.
 *
 * Bis dahin gab es genau einen Treffertyp, den Nachschlag auf einem GANZEN
 * Feldwert. Ein `text.content` einer Journalseite beginnt mit `<p>`, trifft nie
 * einen Schluessel und ging unveraendert durch. Gemeldet vom Betreiber an einem
 * Handout: die Bildseite zeigte auf die Cloud, die Textseite daneben, die man
 * den Spielern aufdeckt, zeigte weiter auf die Platte.
 *
 * Gemessen in der Pruefwelt: 256 von 282 Textseiten tragen ein Bild im HTML,
 * zusammen 438 Adressen. Im Download-Modus faellt das nicht auf, weil die Datei
 * dann wirklich dort liegt; nur beim Streaming zeigt sie ins Leere.
 *
 * Der Nachschlag trifft ohne Umrechnung, und das ist kein Zufall: `streamTargets`
 * ist mit dem INSTALLIERTEN Pfad verschluesselt, und `toCloudAssetPath()` im
 * Installer arbeitet mit `split/join`, tauscht den Praefix also auch mitten im
 * HTML. Beide Seiten sprechen dieselbe Form.
 *
 * FREMDE FLAGS BEHALTEN DIE TORADRESSE (stre-T-128). Alles unter
 * `flags.<x>` mit `x` ungleich dieser Modulkennung liest ein fremdes Modul,
 * etwa monks-active-tiles sein `audiofile`. Es spielt die Zeichenkette, wie
 * sie im Flag steht, und kann mit `beneos://` nichts anfangen; den Schluessel
 * setzt nur dieses Modul zur Anzeige ein. Dort steht deshalb die Toradresse,
 * im HTML ohne Form (a). Die Sperre `FELDER_NIE` gilt dort weiter.
 *
 * AUSSER BEI DEN GEPRUEFTEN FREMDEN LESERN (stre-T-686, `FREMD_LESER`). Sie
 * lesen die vorbereiteten Flags, und dort setzt `stream-leinwand.mjs` den
 * Schluessel ein. Ein ganzer Wert unter ihrem Namensraum geht deshalb
 * schluesselfrei ins Dokument; ihr HTML bleibt wie bei jedem fremden Modul.
 * Proben im Pruefsatz `stream-fremdleser.test.mjs`.
 *
 * @param {string|boolean} fremd der fremde Namensraum, unter dem der Wert
 *   liegt (der aeusserste zaehlt), sonst false
 */
export function applyStreamAddresses(value, streamTargets, feld = null, fremd = false) {
  if (!streamTargets || !streamTargets.size) return value

  if (typeof value === "string") {
    if (value === "") return value

    /*
     * DER ZWEITE RIEGEL, `OP-PRJ-149`. Begruendung bei `FELDER_NIE`.
     *
     * ER STEHT HIER UND NICHT IM ZWEIG `if (target)`, und das ist am
     * 08.11.2026 von einem eigenen Pruefsatz erzwungen worden. Dort unten
     * deckte er nur den DIREKTEN Tausch: ein `img`-Feld, das HTML enthaelt,
     * faellt an `gateAdresseFuer` vorbei, weil der ganze String kein
     * Listenschluessel ist, und landete im HTML-Umschreiben, das von dieser
     * Sperre nichts wusste. Gemessen ging die Toradresse samt Streamschluessel
     * dort durch. Ein Riegel, der einen von zwei Wegen kennt, ist von einem
     * Loch nicht zu unterscheiden.
     *
     * Ein gesperrtes Feld wird jetzt GAR NICHT angefasst, auf keinem Weg.
     */
    if (feld !== null && FELDER_NIE.has(feld)) {
      // GEMELDET WIRD NUR, WENN HIER WIRKLICH EINE TORADRESSE ENTSTANDEN
      // WAERE. Jedes Portrait laeuft durch diese Zeile, und eine Meldung je
      // Portrait waere Rauschen, in dem der eine echte Fall untergeht.
      const waere = gateAdresseFuer(value, streamTargets)
      if (waere) {
        const schluessel = stripLeadSlash(value)
        if (!gesperrtGemeldet.has(schluessel)) {
          gesperrtGemeldet.add(schluessel)
          // Gemeldet wird der Pfad der Datei, NICHT die Toradresse: die traegt
          // den Streamschluessel. Und gemeldet wird es ueberhaupt, weil ein
          // stiller Riegel den Fehler im Manifest fuer immer verdeckt.
          console.warn(`Beneos Stream | ${schluessel} ist als Toradresse fuer `
            + `das Feld "${feld}" angekommen und bleibt oertlich. Ein `
            + "Listenbild ist ein gewoehnliches <img> und laeuft an diesem "
            + "Modul vorbei; dazu reist dieses Feld beim Export mit. Die "
            + "Rolle gehoert im Manifest auf `local`, siehe OP-PRJ-149.")
        }
      }
      return value
    }

    /*
     * INS DOKUMENT GEHT DIE SCHLUESSELFREIE FORM (stre-T-102). `streamTargets`
     * haelt die Toradresse, weil der Vorwaermlauf (`streamUrlsOf`) damit
     * abruft; im Dokument stuende sie samt Schluessel in jedem Export. Den
     * Schluessel setzt zur Anzeige `stream-leinwand.mjs` beim Vorbereiten ein,
     * in Oberflaechen `blobFuer` in `stream-bilder.mjs`.
     */
    const target = gateAdresseFuer(value, streamTargets)
    if (target) return fremd && !istFremdLeser(fremd) ? target : schluesselfreiAdresse(target)

    // Der Vorfilter haelt die Regex von den zehntausenden gewoehnlichen
    // Feldwerten fern, die nie HTML sind.
    if (!value.includes("<") || !value.includes("src=")) return value
    // IM HTML STEHT FORM (a), stre-T-116: `src` ist ein neutraler
    // `data:`-Platzhalter, die Adresse steht schluesselfrei in
    // `data-beneos-src`. Ein `src` mit dem Schema `beneos://` verwirft
    // Foundrys Bereinigung (gemessen 15.11.2026), Form (a) uebersteht sie
    // (gemessen 17.11.2026). Erst die Toradresse wie bisher, dann wandelt
    // `htmlSchluesselfrei` die Bilder darunter. Ohne Schluessel tut es nichts,
    // und es bleibt die Toradresse von vor stre-T-116. `<video>`, `<audio>`
    // und `<source>` bekommen seit stre-T-147 vom Textnetz die Maske in
    // `src` und die freie Form in `data-beneos-src`; ohne Schluessel
    // bleibt auch dort die Toradresse wie bisher. Probe im Pruefsatz
    // `stream-weiche.test.mjs`.
    const mitTor = value.replace(HTML_SRC_RE, (treffer, anfuehrung, src) => {
      const ziel = gateAdresseFuer(src, streamTargets)
      if (!ziel) return treffer
      // Nur das Anfuehrungspaar tauschen, damit Attribute davor und dahinter
      // unberuehrt bleiben. Technik uebernommen aus _rewriteHtml,
      // beneos-asset-path-repair.js:628-638.
      return treffer.replace(`${anfuehrung}${src}${anfuehrung}`, `${anfuehrung}${ziel}${anfuehrung}`)
    })
    // Ein fremdes Modul zeigt sein HTML ohne unser Netz an; Form (a) waere
    // dort ein leeres Bild. Begruendung im Kopf dieser Funktion.
    return fremd ? mitTor : textSchluesselfrei(htmlSchluesselfrei(mitTor).html).text
  }
  if (Array.isArray(value)) {
    // Das Feld reist mit. `img: ["a", "b"]` kommt in Foundry nicht vor, aber
    // ein Riegel, der an einer Klammer aufgibt, ist von einem Loch nicht zu
    // unterscheiden.
    for (let i = 0; i < value.length; i++) {
      value[i] = applyStreamAddresses(value[i], streamTargets, feld, fremd)
    }
    return value
  }
  if (value && typeof value === "object") {
    for (const k of Object.keys(value)) {
      if (k === "flags" && value[k] && typeof value[k] === "object" && !Array.isArray(value[k])) {
        // Je Namensraum entscheiden: einmal fremd, immer fremd darunter, und
        // es zaehlt der aeusserste fremde Namensraum.
        for (const ns of Object.keys(value[k])) {
          value[k][ns] = applyStreamAddresses(value[k][ns], streamTargets, ns, fremd || (ns !== MODULE_ID ? ns : false))
        }
        continue
      }
      value[k] = applyStreamAddresses(value[k], streamTargets, k, fremd)
    }
    return value
  }
  return value
}

/*
 * `restoreLocalVideos` stand hier bis zum 2026-08-23 und ist ersatzlos
 * entfallen.
 *
 * Es baute den Szenenumbau fuer ein heruntergeladenes Release zurueck: Video
 * aus der Markierung zurueck in die Kachel, Markierung weg. Noetig war das,
 * weil die Aufbereitung den Umbau vorgekocht ins Paket legte und der
 * Download-Weg ihn deshalb erst wieder loswerden musste.
 *
 * Seit dem Umbau rechnet ihn `stream-scenes.mjs` beim Installieren, und zwar
 * nur im Streaming-Modus. Ein heruntergeladenes Release bekommt die
 * Originaldokumente und braucht keinen Rueckbau mehr.
 */

/** Every gate address a release variant will ever ask for. Feeds the prewarm. */
export function streamUrlsOf(streamTargets) {
  return [...streamTargets.values()]
}

export function streamModeActive() {
  return streamEnabled()
}
