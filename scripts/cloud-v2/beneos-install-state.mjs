/**
 * Plan §33.6 — world-scoped install-state for battlemap releases.
 *
 * The Foundry-module records every cloud-installed release in the world
 * setting "battlemap-installs". The cloud window reads it to surface the
 * green installed-badge and the gold update-available badge, and the
 * pre-install dialog uses it to detect re-install + variant-switch attempts.
 *
 * No auto-scan: a world that imported a release before this feature shipped
 * starts blank. Re-installing through the module fills the record. Plan §33.10
 * pins this as the V1 decision (auto-scan via scene.background.src is V2).
 */

import { BeneosUtility } from "../beneos_utility.js"
import { beneosReleaseAlias } from "./beneos-release-aliases.mjs"
import { naechsteLuecken } from "./transfer-drossel.mjs"

const SETTING_KEY = "battlemap-installs"

/**
 * Der Kern eines Release-Schluessels: alles bis einschliesslich seiner Nummer.
 *
 * WARUM ES DEN KERN BRAUCHT
 *
 * Der Vermerk traegt zwei Schreibweisen desselben Release. Aeltere Eintraege
 * stehen kurz als `bm_0006`, neuere lang als
 * `beneos_bm_0111_giant_turtle_island`.
 *
 * Der Katalog fuehrt in `release_dir` die KURZFORM; die Langform steht dort in
 * `variant_dirs`. Hier stand bis zum 2026-09-06 das Gegenteil. Gemessen in der
 * V14-Pruefwelt gegen den Livekatalog: von zehn Vermerken loesten genau die
 * fuenf mit Langform nicht auf, und alle fuenf Kurzformen kannte der Katalog.
 *
 * Gemessen am 2026-08-30 in der V14-Pruefwelt: sechs von sechzehn Vermerken
 * fanden sich im Offline-Reiter nicht wieder, obwohl ihre Szenen in der Welt
 * lagen. Fuer den Kunden sieht das aus, als sei ein Release verschwunden.
 *
 * DIE NUMMER ALLEIN REICHT NICHT. `bm_extras_0002` und ein gedachtes `bm_0002`
 * traegen dieselbe Zahl und sind verschiedene Releases; ebenso trennt nur der
 * angehaengte Buchstabe die Varianten `0057`, `0057b` und `0057c`. Deshalb
 * bleibt alles vor der Nummer stehen und der Buchstabe dahinter gehoert dazu.
 *
 * `beneos_` faellt weg, weil genau dieses Wort die beiden Schreibweisen
 * unterscheidet.
 *
 * @param {string} releaseDir
 * @returns {string} etwa "bm_0111", "bm_extras_0002", oder "" ohne Nummer
 */
export function releaseKern(releaseDir) {
  const teile = String(releaseDir || "").toLowerCase().split("_").filter(Boolean)
  if (teile[0] === "beneos") teile.shift()
  const bis = teile.findIndex(t => /^\d+[a-z]?$/.test(t))
  if (bis < 0) return ""
  return teile.slice(0, bis + 1).join("_")
}

/**
 * Die Paketkennung eines Vermerks, aus der Katalogliste `listReleases()`.
 *
 * Herausgeloest aus `#packageIdFor` im Uninstaller (stre-T-064), weil die
 * Umstellung einer Bestandswelt dieselbe Frage stellt. Regeln unveraendert:
 * erst der volle Verzeichnisname, dann der Kern aus `releaseKern`; die
 * Variante ohne Ruecksicht auf Gross und Klein, ein Rueckfall auf 4K, HD oder
 * die erste nur, wo keine Variante gefordert war oder sie fehlt.
 *
 * @param {Array<object>} releases  Zeilen aus `listReleases()`
 * @returns {string|null}
 */
export function paketKennungAus(releases, releaseDir, variant) {
  const name = String(releaseDir)
  let row = (releases || []).find(r => String(r.release_dir || r.filename) === name)
  if (!row) {
    const kern = releaseKern(name)
    if (kern) row = (releases || []).find(r => releaseKern(r.release_dir || r.filename) === kern)
  }
  if (!row) return null
  const dirs = row.variant_dirs || {}
  if (variant) {
    const treffer = Object.keys(dirs).find(k => k.toLowerCase() === String(variant).toLowerCase())
    if (treffer) return dirs[treffer]
  }
  return dirs["4K"] || dirs["HD"] || Object.values(dirs)[0] || null
}

/**
 * Ein lesbarer Name aus dem Verzeichnisnamen, fuer Vermerke ohne eigenen.
 *
 * Nur ein Rueckfall. Der echte Name steht seit dieser Fassung im Vermerk; hier
 * geht es um die Eintraege, die vorher entstanden sind. Sie sonst mit
 * `beneos_bm_0113_arasek_stockyard` zu beschriften waere zwar ehrlich, aber
 * fuer den Kunden unbrauchbar.
 *
 * `beneos_bm_0113_arasek_stockyard` gibt "Arasek Stockyard (0113)".
 * `bm_0006` gibt "Release 0006", weil dort schlicht kein Titel steht.
 *
 * @param {string} releaseDir
 */
export function anzeigename(releaseDir) {
  const teile = String(releaseDir || "").split("_").filter(Boolean)
  if (teile[0]?.toLowerCase() === "beneos") teile.shift()
  const i = teile.findIndex(t => /^\d+[a-z]?$/.test(t))
  if (i < 0) return String(releaseDir || "")
  const nummer = teile[i]
  const rest = teile.slice(i + 1).filter(t => t.toLowerCase() !== "foundry")
  if (!rest.length) return `Release ${nummer}`
  const titel = rest.map(t => t.charAt(0).toUpperCase() + t.slice(1)).join(" ")
  return `${titel} (${nummer})`
}

/**
 * Static accessor — Foundry's settings storage is the source of truth; we
 * never cache to avoid stale reads across re-renders.
 */
export class BeneosInstallState {
  static getAll() {
    try {
      const v = game.settings.get(BeneosUtility.moduleID(), SETTING_KEY)
      return (v && typeof v === "object") ? v : {}
    } catch (_e) {
      return {}
    }
  }

  /**
   * Find any installed variants of a release. Returns an array because
   * V2 may legitimately have both 4K and HD installed in the same world
   * (the dialog warns against it but doesn't enforce); V1 we tolerate
   * the corner case so the badge logic stays honest.
   */
  static findByReleaseDir(releaseDir) {
    if (!releaseDir) return []
    const all = this.getAll()
    const out = []
    for (const [, entry] of Object.entries(all)) {
      if (!entry || typeof entry !== "object") continue
      if (entry.releaseDir === releaseDir) out.push(entry)
    }
    if (out.length) return out

    // ERST WENN DIE GENAUE SCHREIBWEISE NICHTS FINDET, WIRD ueBER DIE NUMMER
    // GESUCHT, UND NIE DANEBEN.
    //
    // Der Vermerk traegt zwei Schreibweisen desselben Release, der Katalog nur
    // eine. Ein Eintrag aus der Kurzform faende sich sonst nie wieder, obwohl
    // seine Szenen in der Welt liegen; im Offline-Reiter fehlten dadurch sechs
    // von sechzehn Releases. Siehe `releaseKern` oben.
    //
    // Die Reihenfolge ist die Aussage: passt die Schreibweise, gilt sie. Der
    // Kern ist der Rueckfall, nicht die Regel, damit eine genaue Uebereinstimmung
    // nie von einer ungenauen verdraengt wird.
    const kern = releaseKern(releaseDir)
    if (kern) {
      for (const [, entry] of Object.entries(all)) {
        if (!entry || typeof entry !== "object" || !entry.releaseDir) continue
        if (releaseKern(entry.releaseDir) === kern) out.push(entry)
      }
      if (out.length) return out
    }

    // DRITTER UND LETZTER RUECKFALL: DER ALIAS.
    //
    // Dreizehn Legacy-Releases mit Buchstabensuffix wandern auf das Band ab
    // 9100. Waehrend dieser Wanderung stehen der Vermerk in der Welt und der
    // Name im Katalog voruebergehend auf verschiedenen Seiten: die Welt kennt
    // `bm_0093b`, der Katalog schon `bm_9113`, oder umgekehrt.
    //
    // Der Kern oben hilft hier nicht: er raeumt nur die Schreibweise auf,
    // `bm_9113` und `bm_0093b` haben verschiedene Kerne.
    //
    // DER VERGLEICH LAEUFT AUF BEIDEN SEITEN DURCH DEN ALIAS, NICHT NUR AUF
    // EINER. Nur so traegt er in BEIDE Richtungen:
    //
    //   Frage bm_9113  -> bm_9113 , Vermerk bm_0093b -> bm_9113   gefunden
    //   Frage bm_0093b -> bm_9113 , Vermerk bm_9113  -> bm_9113   gefunden
    //
    // Eine einseitige Aufloesung haette genau den ersten Fall verloren, und das
    // ist der haeufigere: der Katalog wird vor den Kundenwelten umgestellt.
    //
    // Der Durchlauf kostet nur dort, wo die genaue Schreibweise nichts fand.
    // Fuer jedes nicht umbenannte Release gibt der Alias seine Eingabe
    // unveraendert zurueck, der Vergleich ist dann der alte.
    const ziel = beneosReleaseAlias(releaseDir)
    for (const [, entry] of Object.entries(all)) {
      if (!entry || typeof entry !== "object" || !entry.releaseDir) continue
      if (beneosReleaseAlias(entry.releaseDir) === ziel) out.push(entry)
    }
    return out
  }

  /**
   * Meinen zwei Releasenamen dasselbe Release? Der Vergleich fuer jede Stelle,
   * die einen Namen aus dem Vermerk dieser Welt gegen einen Namen aus dem
   * Katalog haelt (MO-039).
   *
   * Beide Seiten laufen durch den Alias, aus demselben Grund wie in
   * `findByReleaseDir`: der Katalog kennt nach der Umbenennung nur `bm_9108`,
   * der Vermerk einer Welt, die vorher installiert hat, weiter `bm_0057b`. Der
   * Vorsatz `beneos_` faellt vorher weg, weil aeltere Vermerke ihn tragen.
   *
   * Leer ist nie gleich. "Nicht bekannt" auf beiden Seiten darf kein Treffer
   * sein, sonst gehoerte eine Szene ohne Vermerk zu jedem Release ohne Namen.
   *
   * @param {string} a
   * @param {string} b
   * @returns {boolean}
   */
  static gleichesRelease(a, b) {
    const norm = (s) => beneosReleaseAlias(String(s || "").trim().replace(/^beneos_/i, ""))
    const na = norm(a), nb = norm(b)
    return !!na && na === nb
  }

  /**
   * Every scene id this world installed from a release, across all variants.
   *
   * WHY THE UNION AND NOT THE FIRST ROW
   *
   * findByReleaseDir may legitimately return two rows for one release (4K and
   * HD side by side). Scene ids come out of the pack and are identical in both
   * variants, so the union deduplicates by itself and is the only reading that
   * survives a variant switch mid-campaign.
   *
   * WHY THIS EXISTS AT ALL
   *
   * A row in this registry says "this release was installed here". It does NOT
   * say the whole release arrived: a scene-scoped install writes the release
   * dir with a single scene id (beneos-native-installer #recordInstallIfAny).
   * Every caller that wants to know whether ONE PARTICULAR scene is present
   * has to look at the ids, not at the row count. Reading the row count alone
   * is what made the POI teleporter tell users a release was broken when they
   * had simply installed one map out of fourteen.
   *
   * Returns an empty Set for unknown releases and for worlds that installed
   * before this registry existed. That is "not known", never "not installed".
   */
  static installedSceneIds(releaseDir) {
    const out = new Set()
    for (const entry of this.findByReleaseDir(releaseDir)) {
      if (!Array.isArray(entry.sceneIds)) continue
      for (const id of entry.sceneIds) {
        const s = String(id || "")
        if (s) out.add(s)
      }
    }
    return out
  }

  /** Did any install of this release bring that particular scene? */
  static hasScene(releaseDir, sceneId) {
    if (!releaseDir || !sceneId) return false
    return this.installedSceneIds(releaseDir).has(String(sceneId))
  }

  /**
   * Die vermerkten Szenen, die es in dieser Welt WIRKLICH noch gibt.
   *
   * `installedSceneIds` beantwortet "was wurde damals angelegt". Das ist eine
   * Erinnerung. Diese Funktion beantwortet "was steht jetzt da", und nur die
   * zweite Antwort taugt fuer die Aussage "installiert".
   *
   * Der Unterschied entsteht in Sekunden: die Spielleitung loescht einen
   * Szenenordner, und das Modul behauptet weiter, das Release sei installiert.
   * Dass die Quelldateien noch im Cloud-Ordner auf der Platte liegen, aendert
   * daran nichts; installiert ist, was in der Welt steht.
   */
  static vorhandeneSceneIds(releaseDir) {
    const out = new Set()
    for (const id of this.installedSceneIds(releaseDir)) {
      try { if (game.scenes?.get?.(id)) out.add(id) } catch (_e) { /* Welt nicht bereit */ }
    }
    return out
  }

  /**
   * Das eine Urteil ueber ein Release, das alle Aufrufer teilen.
   *
   * Vorher hatten fuenf Stellen ihre eigene Meinung, und die meisten lauteten
   * `findByReleaseDir(dir).length > 0`, also "es gibt eine Zeile". Genau das
   * ist die Erinnerung und nicht die Gegenwart.
   *
   * Vier Zustaende, und der erste ist der wichtigste:
   *
   *   unbekannt     Die Zeile traegt KEINE Szenenkennungen. Welten, die vor der
   *                 Kennungsfuehrung installiert haben. Sie gelten weiter als
   *                 installiert, werden nie herabgestuft und nie geraeumt.
   *                 Diese Zeile ist die Bremse des ganzen Vorhabens: ohne sie
   *                 wuerde ein Altbestand schlagartig als nicht installiert
   *                 gelten. Siehe die Begruendung an `installedSceneIds`.
   *   verschwunden  Kennungen sind da, aber KEINE einzige loest auf.
   *   teilweise     Einige loesen auf, andere nicht.
   *   vollstaendig  Alle loesen auf.
   *
   * `keine` heisst: es gibt ueberhaupt keine Zeile zu diesem Release.
   *
   * @returns {{zustand: string, vermerkt: number, vorhanden: number, zeilen: number}}
   */
  static weltbefund(releaseDir) {
    const zeilen = this.findByReleaseDir(releaseDir)
    if (!zeilen.length) return { zustand: "keine", vermerkt: 0, vorhanden: 0, zeilen: 0 }
    const vermerkt = this.installedSceneIds(releaseDir)
    if (!vermerkt.size) {
      return { zustand: "unbekannt", vermerkt: 0, vorhanden: 0, zeilen: zeilen.length }
    }
    const vorhanden = this.vorhandeneSceneIds(releaseDir)
    let zustand = "teilweise"
    if (vorhanden.size === 0) zustand = "verschwunden"
    else if (vorhanden.size >= vermerkt.size) zustand = "vollstaendig"
    return { zustand, vermerkt: vermerkt.size, vorhanden: vorhanden.size, zeilen: zeilen.length }
  }

  /**
   * Gilt dieses Release als installiert?
   *
   * Die eine Frage, die die Oberflaeche wirklich stellt. `unbekannt` zaehlt
   * als installiert, `verschwunden` nicht.
   */
  static istInstalliert(releaseDir) {
    const b = this.weltbefund(releaseDir)
    return b.zustand === "vollstaendig" || b.zustand === "teilweise" || b.zustand === "unbekannt"
  }

  /**
   * Zeilen entfernen, deren Szenen es alle nicht mehr gibt.
   *
   * VIER BEDINGUNGEN, UND JEDE EINZELNE VERHINDERT EINEN DATENVERLUST.
   *
   * 1. Die Welt muss geladen sein. Eine halb geladene Welt hat noch keine
   *    Szenen und sieht deshalb aus wie eine leere. Ohne diese Bedingung
   *    raeumte der erste Blick nach dem Weltstart das ganze Register weg.
   * 2. Nur die Spielleitung. Das Register ist weltweit gespeichert; ein
   *    Spieler darf nicht schreiben und soll es nicht versuchen.
   * 3. Nur `verschwunden`. Eine Teilinstallation bleibt stehen, sie ist ja
   *    noch da, nur unvollstaendig.
   * 4. Nur Zeilen mit Kennungen. `unbekannt` ist kein Befund, sondern das
   *    Eingestaendnis, dass wir es nicht wissen.
   *
   * Betreiberentscheidung vom 02.09.2026: geraeumt wird, nicht nur angezeigt.
   * Der Preis steht dort ausdruecklich: eine zurueckgespielte Sicherung bringt
   * die Szenen wieder, aber nicht den Vermerk, und damit sind
   * Installationsdatum und Signatur verloren.
   *
   * @param {(releaseDir: string) => Promise<void>} [nachRaeumen]
   *        Wird je geraeumtem Release aufgerufen, bevor geschrieben wird.
   *        Der Streaming-Zweig loest darueber die Offline-Zusage.
   * @returns {Promise<{geprueft: number, geraeumt: string[], grund: string}>}
   */
  static async raeumeVerschwundene(nachRaeumen = null) {
    const nichts = (grund) => ({ geprueft: 0, geraeumt: [], grund })
    try {
      if (!game?.ready) return nichts("Welt nicht bereit")
      if (!game.scenes?.size) return nichts("keine Szenen geladen")
      if (!game.user?.isGM) return nichts("nicht die Spielleitung")
    } catch (_e) { return nichts("Spielzustand nicht lesbar") }

    const alle = this.getAll()
    const schluessel = Object.keys(alle)
    if (!schluessel.length) return nichts("Register leer")

    // Je Release EINMAL urteilen, nicht je Zeile: zwei Varianten desselben
    // Release teilen sich ihre Szenenkennungen, und ein Urteil je Zeile wuerde
    // dieselbe Frage doppelt stellen.
    const urteile = new Map()
    const weg = []
    for (const k of schluessel) {
      const dir = String(alle[k]?.releaseDir || "")
      if (!dir) continue
      if (!urteile.has(dir)) urteile.set(dir, this.weltbefund(dir))
      if (urteile.get(dir).zustand === "verschwunden") weg.push(k)
    }
    if (!weg.length) return { geprueft: urteile.size, geraeumt: [], grund: "nichts verschwunden" }

    const geraeumt = []
    for (const k of weg) {
      const dir = String(alle[k]?.releaseDir || "")
      if (typeof nachRaeumen === "function") {
        // Ein Fehler beim Freigeben darf das Raeumen nicht aufhalten, aber er
        // wird genannt. Stilles Verschlucken hiesse, ein Kontingent haengt und
        // niemand erfaehrt warum.
        try { await nachRaeumen(dir) }
        catch (e) { console.warn(`BeneosInstallState | Nacharbeit fuer ${dir} fehlgeschlagen`, e) }
      }
      delete alle[k]
      geraeumt.push(dir)
    }
    try {
      await game.settings.set(BeneosUtility.moduleID(), SETTING_KEY, alle)
    } catch (e) {
      console.warn("BeneosInstallState | Register nicht geschrieben", e)
      return { geprueft: urteile.size, geraeumt: [], grund: "Schreiben fehlgeschlagen" }
    }
    console.log(`BeneosInstallState | ${geraeumt.length} Zeile(n) geraeumt, deren Szenen es nicht mehr gibt: ${geraeumt.join(", ")}`)
    return { geprueft: urteile.size, geraeumt, grund: "" }
  }

  /**
   * Resolve a Foundry scene id back to the asset it was installed from.
   *
   * WHY THIS EXISTS
   *
   * Analytics ships `battlemap_key` with every scene event, and that key is a
   * fragment cut out of the background path. Its meaning changed with the
   * client: up to 14.3.0 it was the file name, from 14.4.0 the folder name.
   * Old clients therefore send values like `4k_bm.webm`, which are identical
   * across releases and cannot be resolved. Measured in the Data Lake on
   * 2026-08-19: only 54 percent of scene activations carry a key that maps to
   * a release at all.
   *
   * The mapping was here the whole time. recordInstall already stores the
   * assetId next to the scene ids it created; nothing new has to be captured,
   * only read back.
   *
   * NO CACHE, ON PURPOSE. This class states at the top that settings storage
   * is the source of truth and that we never cache to avoid stale reads. A
   * scene switch happens a few times per session, and the scan walks a handful
   * of releases with a few dozen ids each. Caching would trade a cost nobody
   * can measure for a class of bug that is hard to see: a world that installs
   * a release mid-session would keep reporting the old mapping.
   *
   * Returns "" when the scene is unknown, which is the normal case for worlds
   * that imported a release before this feature shipped, and for battlemaps
   * copied in by hand. Callers must treat "" as "not known", never as "not a
   * Beneos scene".
   */
  static findAssetIdByScene(sceneId) {
    if (!sceneId) return ""
    const all = this.getAll()
    for (const entry of Object.values(all)) {
      if (!entry || typeof entry !== "object") continue
      if (!Array.isArray(entry.sceneIds)) continue
      if (entry.sceneIds.includes(sceneId)) return String(entry.assetId || "")
    }
    return ""
  }

  /**
   * The release a scene was installed from, in catalogue spelling, or "".
   *
   * WHY THIS EXISTS NEXT TO findAssetIdByScene
   *
   * The asset id is a cloud hash like `6a3a4c16ea600`. It is exact, but it
   * says nothing to anyone reading a report, and it does not join against the
   * catalogue, which is keyed on `bm_0113_arasek_stockyard`. Telemetry needs
   * the readable one.
   *
   * THE VARIANT IS THE RESOLUTION, NOT THE PRODUCT. DO NOT APPEND IT.
   *
   * This was written the other way round first, on the assumption that
   * `variant` might carry the product letter of `bm_0057b` vs `bm_0057c`.
   * Measured in a live world on 2026-08-24 across all eleven install records:
   * `variant` is "HD" or "4K" every single time. The product letter lives in
   * `releaseDir` itself (`bm_0078b`). Appending the variant would have turned
   * `bm_0078b` into `bm_0078b_4K`, which matches nothing in the catalogue.
   *
   * THE `beneos_` PREFIX IS OPTIONAL AND MUST GO
   *
   * The same world holds both spellings side by side, depending on how old
   * the install is: `bm_0112` and `beneos_bm_0048_dourcrag_castle_day`. The
   * catalogue keys on `bm_0048_dourcrag_castle_day`, so the prefix is
   * stripped. What remains matches the catalogue either exactly or as a
   * prefix (`bm_0112` -> `bm_0112_dia_mirror_of_mephistar`), and the special
   * namespaces `bm_tour_`, `bm_single_map_` and `bm_extras_` survive that
   * unharmed because nothing about them is rewritten.
   *
   * Returns "" for worlds that installed before the install-state existed and
   * for hand-copied battlemaps. Callers must treat "" as "not known", never
   * as "not a Beneos scene". There is deliberately no fallback: see
   * `_beneosBattlemapDir` in beneos_analytics.js for why the path cannot
   * stand in for this.
   */
  static findReleaseDirByScene(sceneId) {
    if (!sceneId) return ""
    const all = this.getAll()
    for (const entry of Object.values(all)) {
      if (!entry || typeof entry !== "object") continue
      if (!Array.isArray(entry.sceneIds)) continue
      if (!entry.sceneIds.includes(sceneId)) continue
      const dir = String(entry.releaseDir || "").replace(/^beneos_/, "")
      return dir
    }
    return ""
  }

  /**
   * Die Karte, zu der eine Szene gehoert, aus dem Vermerk statt vom Tor.
   *
   * WARUM DAS HIER STEHT UND NICHT IM MANIFEST
   *
   * `stream-offline.mjs` fragt fuer jeden Rechtsklick das Tor nach dem
   * Manifest, um von der Szene zur Karte zu kommen. Ohne Verbindung scheitert
   * das, und damit fehlt der Menueeintrag genau dann, wenn ein Spielleiter ihn
   * am ehesten sucht: beim Vorbereiten ohne Netz.
   *
   * Die Angabe stand beim Installieren ohnehin zur Verfuegung. Sie wird jetzt
   * mitgeschrieben, in einer bewusst schmalen Form: Kennung, Name, Groesse und
   * die Szenen, aus denen die Karte besteht. **Keine Dateipfade.** Die braucht
   * erst das Holen, und wer holt, ist ohnehin online. Gemessen ueber vier
   * Releases: die Pfade machen drei Viertel der Groesse aus, und der Vermerk
   * liegt in einer Welt-Einstellung, die bei jedem Start mitgelesen wird.
   *
   * Gibt `null` zurueck, wenn die Szene unbekannt ist ODER der Vermerk aus der
   * Zeit vor diesem Feld stammt. Beides heisst fuer den Aufrufer dasselbe:
   * frag das Tor. Ein leeres Ergebnis waere die falsche Antwort, weil es wie
   * "gehoert zu keiner Karte" aussaehe.
   */
  static findKarteByScene(sceneId) {
    if (!sceneId) return null
    const all = this.getAll()
    for (const [key, entry] of Object.entries(all)) {
      if (!entry || typeof entry !== "object" || !Array.isArray(entry.karten)) continue
      for (const k of entry.karten) {
        if (!k || !Array.isArray(k.scenes) || !k.scenes.includes(sceneId)) continue
        return {
          release: String(entry.releaseDir || ""),
          variant: String(entry.variant || "").toLowerCase(),
          karte:   String(k.id || ""),
          name:    String(k.name || k.id || ""),
          bytes:   Number(k.bytes) || 0,
          scenes:  k.scenes.slice(0),
        }
      }
    }
    return null
  }

  /**
   * Die lokalen Zielpfade eines Release, wie beim Installieren aufgezeichnet.
   *
   * Der Deinstallierer beschreibt ein Release sonst ueber `describePack`, und
   * das holt das Manifest vom Tor. Ohne Verbindung bricht das Entfernen
   * deshalb ab, obwohl die Dateien lokal liegen und lokal wegkoennen.
   *
   * Gibt `null` fuer Vermerke aus der Zeit vor diesem Feld. Der Aufrufer muss
   * das von einer leeren Liste unterscheiden: ein gestreamtes Release hat
   * legitim wenige oder gar keine schweren lokalen Dateien, und diese Null
   * bedeutet nicht "nichts zu tun", sondern "ich weiss es nicht".
   */
  /**
   * Der Schluessel, unter dem dieses Release in DIESER Welt wirklich vermerkt
   * ist, nicht der, den der Katalog erwarten liesse.
   *
   * WARUM DAS AUSEINANDERFAELLT
   *
   * Der Vermerk ist auf `<releaseDir>_<variant>` geschluesselt. Waehrend der
   * Wanderung der dreizehn Buchstabenreleases auf das Band ab 9100 heisst
   * dasselbe Release auf beiden Seiten verschieden: die Welt kennt noch
   * `bm_0093b_4K`, der Katalog schon `bm_9113`.
   *
   * `findByReleaseDir` loest das ueber den Alias auf und ist damit blind
   * gegenueber der Schreibweise. Fuenf Stellen arbeiten aber nicht mit der
   * Zeile, sondern mit ihrem SCHLUESSEL, und die brauchen diese Aufloesung:
   *
   *   findTargets, findDocs   lesen Dateien und Dokumente des Vermerks
   *   forget                  loescht nach Schluessel
   *   recordInstall           schreibt nach Schluessel
   *   Deinstallierer          nimmt sich ueber den Schluessel selbst von den
   *                           "anderen Installationen" aus
   *
   * Die ersten beiden wiegen im Streaming-Zweig besonders schwer. Gibt
   * `findTargets` null, liest der Deinstallierer das als "ich weiss nicht, was
   * hier liegt" und bricht ohne Netz ab. Ein nicht aufgeloester Schluessel
   * machte ein umbenanntes Release also offline unentfernbar.
   *
   * Der dritte ist der gefaehrlichste. Trifft er seinen eigenen Schluessel
   * nicht, haelt er sich fuer eine fremde Installation, beansprucht seine
   * eigenen Dateien und raeumt sie deshalb nicht weg.
   *
   * ES WIRD NICHTS UMGESCHRIEBEN, NUR NACHGESCHLAGEN. Eine einmalige Wanderung
   * der Weltvermerke waere der naheliegende Weg gewesen und ist verworfen: sie
   * liefe beim Weltstart, also lange bevor der Katalog den neuen Namen fuehrt,
   * und genau dann fiele der Deinstallierer in den eben beschriebenen Fall.
   *
   * Findet sich nichts, kommt die genaue Schreibweise zurueck. Ein Neueintrag
   * entsteht damit wie bisher.
   *
   * @returns {string} vorhandener Schluessel, sonst die genaue Schreibweise
   */
  static vermerkSchluessel(releaseDir, variant) {
    const v = String(variant || "")
    const genau = v ? `${releaseDir}_${v}` : String(releaseDir || "")
    if (!releaseDir) return genau
    const all = this.getAll()
    if (all[genau]) return genau
    const ziel = beneosReleaseAlias(releaseDir)
    for (const [key, entry] of Object.entries(all)) {
      if (!entry || typeof entry !== "object" || !entry.releaseDir) continue
      // Die Variante muss stimmen. 4K und HD desselben Release sind zwei
      // Zeilen, und die falsche zu treffen hiesse, dem Kunden die andere
      // Aufloesung wegzuraeumen.
      if (String(entry.variant || "") !== v) continue
      if (beneosReleaseAlias(entry.releaseDir) === ziel) return key
    }
    return genau
  }

  static findTargets(releaseDir, variant) {
    if (!releaseDir) return null
    const key = this.vermerkSchluessel(releaseDir, variant)
    const entry = this.getAll()?.[key]
    if (!entry || !Array.isArray(entry.targets)) return null
    return entry.targets.slice(0)
  }

  /**
   * Die Dokumente eines Release, wie beim Installieren aufgezeichnet.
   *
   * Gegenstueck zu `findTargets`, fuer denselben Zweck und mit derselben
   * Regel: `null` heisst "ich weiss es nicht", nicht "es gibt keine". Ein
   * Vermerk aus der Zeit vor diesem Feld gibt null, und der Aufrufer muss dann
   * sagen, dass er die Dokumente nicht raeumen konnte, statt es zu verschweigen.
   *
   * @returns {{byPath: Object<string,string[]>, playlists: Array<{id:string,sounds:string[]}>}|null}
   */
  static findDocs(releaseDir, variant) {
    if (!releaseDir) return null
    const key = this.vermerkSchluessel(releaseDir, variant)
    const d = this.getAll()?.[key]?.docs
    if (!d || typeof d !== "object") return null
    return {
      byPath: (d.byPath && typeof d.byPath === "object") ? d.byPath : {},
      playlists: Array.isArray(d.playlists) ? d.playlists : [],
    }
  }

  /**
   * Persist one install. Key format: `<releaseDir>_<variant>` (variant = ""
   * for single-variant releases). Timestamp and signature always describe the
   * latest run; the scene ids ACCUMULATE.
   *
   * WHY THE IDS ARE UNIONED AND NOT REPLACED
   *
   * A run reports only the scenes it imported itself. Replacing therefore
   * turned "installed map 3 of this pack, then map 7" into a record that knows
   * about map 7 alone, and the world would keep reporting one scene out of
   * fourteen no matter how many maps the user collected one by one. Since the
   * completeness of this record now drives what the customer is told, that
   * undercount is the same class of false statement the record exists to end.
   *
   * The cost is a stale id when a repack DROPS a scene: the union keeps it and
   * the release then looks more complete than it is. That is the direction we
   * want to err in. Over-reporting completeness costs a missing hint; under-
   * reporting it accuses the customer's install of being broken.
   *
   * `mode` RECORDS HOW THIS RELEASE WAS INSTALLED, AND IT MATTERS AT REMOVAL.
   *
   * Until 2026-08-28 this record held no mode, and the uninstaller therefore
   * had to ask today's stream switch what a release installed weeks ago looks
   * like on disk. That is a different question, and it gave the wrong answer
   * in both directions: with streaming on, a downloaded release kept all its
   * heavy files while the dialog promised the space back; with streaming off,
   * a streamed release was described with a full path list that mostly does
   * not exist.
   *
   * Three values, and the third is not a defect:
   *   "download"  every file of the release lies on disk
   *   "stream"    the heavy files stay at Beneos, only light ones are local
   *   ""          unknown, written before this field existed. Callers MUST
   *               treat it as "describe the full release", never as
   *               "download", because the full list is the safe superset:
   *               files that are not there are skipped anyway.
   */
  static async recordInstall({ releaseDir, variant, assetId, sceneIds, sourceSignature, packStand, sceneCount, mode,
                               karten, targets, displayName, docs, luecken }) {
    if (!releaseDir) return
    const all = this.getAll()
    const key = variant ? `${releaseDir}_${variant}` : releaseDir
    // Der Vermerk kann unter dem alten Namen des Release liegen. Dann wandert
    // er JETZT auf den neuen, und nur jetzt: in diesem Augenblick hat der
    // Katalog den neuen Namen gerade selbst geliefert, er ist also belegt.
    // Eine Wanderung auf Verdacht beim Weltstart waere das Gegenteil davon.
    const alterKey = this.vermerkSchluessel(releaseDir, variant)
    const vereinigt = new Set(Array.isArray(all[key]?.sceneIds) ? all[key].sceneIds.map(String) : [])
    if (alterKey !== key) {
      for (const id of (Array.isArray(all[alterKey]?.sceneIds) ? all[alterKey].sceneIds : [])) {
        const s = String(id || "")
        if (s) vereinigt.add(s)
      }
    }
    for (const id of (Array.isArray(sceneIds) ? sceneIds : [])) {
      const s = String(id || "")
      if (s) vereinigt.add(s)
    }
    // Ziele, die am Ende eines Laufs fehlten, damit der naechste sie nachholt
    // (TICK-17). Vereinigt wie die sceneIds und gegen den Vermerk beim Schreiben,
    // nicht gegen den Stand vom Laufbeginn. Zwei Laeufe, deren Schreiben sich
    // selbst ueberschneidet, schuetzt das so wenig wie bei den sceneIds. Gibt
    // ein Aufrufer `luecken` nicht mit, bleibt der alte Stand stehen.
    const vorher = [
      ...(Array.isArray(all[key]?.missingTargets) ? all[key].missingTargets : []),
      ...(alterKey !== key && Array.isArray(all[alterKey]?.missingTargets) ? all[alterKey].missingTargets : []),
    ]
    const missingTargets = luecken
      ? naechsteLuecken(vorher, luecken.erledigt, luecken.fehlgeschlagen, luecken.releaseZiele ?? null)
      : naechsteLuecken(vorher, null, [])
    if (alterKey !== key) delete all[alterKey]
    all[key] = {
      releaseDir,
      variant:         variant || "",
      assetId:         String(assetId || ""),
      sceneIds:        [...vereinigt],
      // Was THIS run's size, not the record's. The two drifted apart the moment
      // the ids started accumulating, and the badge reads the ids. The passed
      // count only stands in for a run that reported no ids at all.
      sceneCount:      vereinigt.size || Number(sceneCount || 0),
      installedAt:     new Date().toISOString(),
      sourceSignature: String(sourceSignature || ""),
      mode:            mode === "stream" || mode === "download" ? mode : "",
      missingTargets,
    }
    // Die Leser unterscheiden "kenne ich nicht" von "ist leer", und nur das
    // Erste darf ins Netz ausweichen. Genau deshalb entscheidet bei `targets`
    // die ANWESENHEIT der Liste und nicht ihre Laenge.
    //
    // BIS ZUM 31.08.2026 STAND HIER `&& targets.length`, UND DAS MACHTE JEDES
    // VOLLSTAENDIG GESTREAMTE RELEASE OHNE NETZ UNENTFERNBAR.
    //
    // Ein gestreamtes Release legt fast nichts auf der Platte ab, und im
    // Grenzfall gar nichts. Die leere Liste wurde dann nicht geschrieben,
    // `findTargets` gab null, und der Deinstallierer las das als "ich weiss
    // nicht, was hier liegt" und brach mit "removing it needs a connection"
    // ab. Gemessen an `beneos_bm_single_map_0003_green_temple_boss_arena`:
    // frisch installiert, gesperrter Torhost, Entfernen abgebrochen, obwohl
    // der Vermerk alles wusste.
    //
    // Eine leere Liste ist hier eine AUSSAGE: dieses Release hat keine eigenen
    // Dateien auf der Platte. Sie gehoert aufgeschrieben.
    if (Array.isArray(karten) && karten.length) all[key].karten = karten
    if (Array.isArray(targets)) all[key].targets = targets.slice(0)
    // DER NAME GEHOERT IN DEN VERMERK, WEIL DER KATALOG OHNE NETZ NICHT KOMMT.
    //
    // Der Offline-Reiter baut seine Kacheln aus diesem Vermerk, sobald
    // `list_releases` scheitert. Alles Noetige stand schon hier, nur der Name
    // nicht, und ein Verzeichnisname ist kein Kachelname. Aeltere Vermerke
    // leiten ihn ueber `anzeigename()` aus `releaseDir` ab; das ist schlechter
    // als der echte, aber besser als eine Kachel ohne Beschriftung.
    if (displayName) all[key].displayName = String(displayName)
    // Der Stand der installierten Variante aus der packInfo (MO-103). Daran
    // entscheidet der naechste Lauf, ob die Quelldateien neu geladen werden;
    // ein Vermerk ohne ihn laedt einmal neu. Siehe `install-frische.mjs`.
    if (packStand) all[key].packStand = String(packStand)
    // Die Dokumentkennungen des Pakets. Ohne sie kann das Entfernen ohne Netz
    // Dateien freigeben, aber keine Szene, kein Journal und keinen Ordner aus
    // der Welt nehmen; genau das waere die halb entfernte Installation.
    if (docs && typeof docs === "object") all[key].docs = docs
    try {
      await game.settings.set(BeneosUtility.moduleID(), SETTING_KEY, all)
    } catch (e) {
      console.warn("BeneosInstallState | recordInstall failed", e)
    }
  }

  /**
   * Nimmt Szenenkennungen aus jedem Vermerk dieses Release, in allen Varianten
   * und unter altem Namen (Alias). Fuer Szenen, die ein Lauf als nicht unsere
   * abgewiesen hat (fremde Kundenszene oder eigene ohne Merker mit anderem
   * Namen) und die bis 14.4.13 trotzdem in den Vermerk kamen (MO-095). Eine
   * Zeile ohne Szenen faellt weg: von diesem Release liegt dann nichts in der
   * Welt, wie bei einem Lauf, der alles abweist. Schreibt nur bei Aenderung.
   *
   * @param {string}        releaseDir der Katalogschluessel des Laufs
   * @param {Array<string>} ids        die abgewiesenen Kennungen
   */
  static async fremdeSzenenVergessen(releaseDir, ids) {
    const weg = new Set((Array.isArray(ids) ? ids : []).map(String).filter(Boolean))
    if (!releaseDir || !weg.size) return
    const all = this.getAll()
    let geaendert = false
    for (const [key, entry] of Object.entries(all)) {
      if (!entry || typeof entry !== "object" || !this.gleichesRelease(entry.releaseDir, releaseDir)) continue
      const alt = Array.isArray(entry.sceneIds) ? entry.sceneIds.map(String) : []
      const neu = alt.filter(id => !weg.has(id))
      if (neu.length === alt.length) continue
      if (neu.length) { entry.sceneIds = neu; entry.sceneCount = neu.length }
      else delete all[key]
      geaendert = true
    }
    if (!geaendert) return
    await game.settings.set(BeneosUtility.moduleID(), SETTING_KEY, all)
  }

  /**
   * Drop an install record. Used when the dialog confirms a variant-switch
   * and we replace the old entry. Idempotent: missing key is a no-op.
   */
  static async forget({ releaseDir, variant }) {
    if (!releaseDir) return
    const all = this.getAll()
    const key = this.vermerkSchluessel(releaseDir, variant)
    if (!(key in all)) return
    delete all[key]
    try {
      await game.settings.set(BeneosUtility.moduleID(), SETTING_KEY, all)
    } catch (e) {
      console.warn("BeneosInstallState | forget failed", e)
    }
  }
}

/**
 * Plan §33.6 — pre-install confirmation dialog.
 *
 * Three states:
 *   - new install: no dialog, install proceeds immediately.
 *   - same release + same variant: "already installed, overwriting".
 *   - same release + different variant: "switching from 4K to HD" etc.
 *
 * Returns a Promise<boolean>: true when the user confirms, false otherwise.
 * Caller aborts the install on false.
 */
export class BeneosPreInstallDialog {
  static async confirm({ existingInstalls, releaseDir, newVariant, releaseDisplayName }) {
    if (!Array.isArray(existingInstalls) || !existingInstalls.length) return true

    const DialogV2 = foundry?.applications?.api?.DialogV2
    if (!DialogV2?.confirm) {
      // Foundry too old for DialogV2.confirm — fall through, do not block.
      return true
    }

    const sameVariant = existingInstalls.find(e => (e.variant || "") === (newVariant || ""))
    const otherVariant = existingInstalls.find(e => (e.variant || "") !== (newVariant || ""))
    const name = releaseDisplayName || releaseDir

    let title, body, yesLabel
    if (sameVariant) {
      title = game.i18n.localize("BENEOS.Cloud.Bmap.PreInstall.ReinstallTitle") || "Release already installed"
      const fmt = game.i18n.localize("BENEOS.Cloud.Bmap.PreInstall.ReinstallBody")
        || "'%name%' (%variant%) is already installed (%count% scenes since %date%). A reinstall overwrites any manual edits on those scenes. Continue?"
      body = fmt
        .replace("%name%",    foundry.utils.escapeHTML(name))
        .replace("%variant%", foundry.utils.escapeHTML(sameVariant.variant || "single-variant"))
        .replace("%count%",   String(sameVariant.sceneCount || sameVariant.sceneIds?.length || 0))
        .replace("%date%",    this.#formatDate(sameVariant.installedAt))
      yesLabel = game.i18n.localize("BENEOS.Cloud.Bmap.PreInstall.ReinstallYes") || "Reinstall"
    } else if (otherVariant) {
      title = game.i18n.localize("BENEOS.Cloud.Bmap.PreInstall.SwitchTitle") || "Variant switch"
      const fmt = game.i18n.localize("BENEOS.Cloud.Bmap.PreInstall.SwitchBody")
        || "'%name%' is installed as %old% (%count% scenes since %date%). You are about to install %new%. The quality changes from %old% to %new%, and the existing scenes will be overwritten. Continue?"
      body = fmt
        .replace(/%name%/g,  foundry.utils.escapeHTML(name))
        .replace(/%old%/g,   foundry.utils.escapeHTML(otherVariant.variant || "the other variant"))
        .replace(/%new%/g,   foundry.utils.escapeHTML(newVariant || "single-variant"))
        .replace("%count%",  String(otherVariant.sceneCount || otherVariant.sceneIds?.length || 0))
        .replace("%date%",   this.#formatDate(otherVariant.installedAt))
      yesLabel = game.i18n.localize("BENEOS.Cloud.Bmap.PreInstall.SwitchYes") || "Switch variant"
    } else {
      return true
    }

    try {
      const proceed = await DialogV2.confirm({
        window:  { title },
        content: `<p style="line-height:1.5">${body}</p>`,
        yes:     { label: yesLabel, default: false },
        no:      { label: game.i18n.localize("BENEOS.Cloud.Bmap.PreInstall.Cancel") || "Cancel", default: true },
        rejectClose: false
      })
      return proceed === true
    } catch (_e) {
      return false
    }
  }

  /**
   * Teil 2 — world-presence overwrite confirmation. Driven by the ACTUAL
   * scenes in the world (not just the install registry), so it also fires for
   * worlds that imported a release before the registry existed.
   *
   * Three-way since 18.09.2026, because a re-install used to be all or nothing:
   *   "schonen" => merge, the user's own tokens/tiles/notes stay (the default),
   *   "neubau"  => the old behaviour, scenes are rebuilt from the pack,
   *   "abbruch" => install nothing.
   * Returns Promise<"schonen"|"neubau"|"abbruch">.
   */
  static async confirmWorldOverwrite({ scope, name, presentCount = 0, totalCount = 0, installedAt = "", stale = false }) {
    const DialogV2 = foundry?.applications?.api?.DialogV2
    // Too old to ask: never block an install, and take the option that cannot
    // destroy anything the user placed.
    if (!DialogV2?.wait) return "schonen"

    const L = (key, fallback) => {
      try { const s = game.i18n.localize(key); if (s && s !== key) return s } catch (_) {}
      return fallback
    }
    const safeName  = foundry.utils.escapeHTML(String(name || ""))
    const dateStr   = this.#formatDate(installedAt)
    const isRelease = scope === "release"

    const title = stale
      ? L("BENEOS.Cloud.Bmap.Overwrite.TitleUpdate", "Update available")
      : L("BENEOS.Cloud.Bmap.Overwrite.Title", "Already in your world")
    const subject = isRelease
      ? L("BENEOS.Cloud.Bmap.Overwrite.SubjectRelease", "This release")
      : L("BENEOS.Cloud.Bmap.Overwrite.SubjectScene", "This scene")
    const intro = stale
      ? L("BENEOS.Cloud.Bmap.Overwrite.IntroUpdate",
          "%subject% of '%name%' is already in your world (installed %date%), and a newer version is online.")
      : L("BENEOS.Cloud.Bmap.Overwrite.Intro",
          "%subject% of '%name%' is already in your world (installed %date%).")
    const keep = L("BENEOS.Cloud.Bmap.Overwrite.WarnKeep",
      "Your own tokens, tiles, notes and drawings on these scenes stay where they are. Only the Beneos content is updated.")
    const rebuild = L("BENEOS.Cloud.Bmap.Overwrite.WarnRebuild",
      "Rebuilding from scratch discards everything you placed on these scenes.")

    const body = (intro + " " + keep)
      .replace("%subject%", foundry.utils.escapeHTML(subject))
      .replace("%name%",    safeName)
      .replace("%date%",    foundry.utils.escapeHTML(dateStr))

    const keepLabel = stale
      ? L("BENEOS.Cloud.Bmap.Overwrite.YesUpdateKeep", "Update and keep my changes")
      : L("BENEOS.Cloud.Bmap.Overwrite.YesKeep", "Reinstall and keep my changes")
    const rebuildLabel = L("BENEOS.Cloud.Bmap.Overwrite.YesRebuild", "Rebuild from scratch")
    const noLabel = L("BENEOS.Cloud.Bmap.Overwrite.Cancel", "Cancel")

    const content =
      `<p style="line-height:1.5">${body}</p>` +
      `<p style="line-height:1.5;color:var(--bc-text-muted)">${foundry.utils.escapeHTML(rebuild)}</p>`

    try {
      const wahl = await DialogV2.wait({
        window:  { title },
        content,
        buttons: [
          { action: "schonen", label: keepLabel,     default: true, callback: () => "schonen" },
          { action: "neubau",  label: rebuildLabel,                 callback: () => "neubau"  },
          { action: "abbruch", label: noLabel,                      callback: () => "abbruch" },
        ],
        rejectClose: false,
      })
      // Closing the window without choosing must not install anything.
      return (wahl === "schonen" || wahl === "neubau") ? wahl : "abbruch"
    } catch (_e) {
      return "abbruch"
    }
  }

  /**
   * Bundle "install entire bundle" per-release prompt. A release already in the
   * world raises this 3-way choice so a single one never aborts the whole run:
   *   overwrite -> reinstall it; skip -> leave it, continue with the next;
   *   stop -> stop the bundle run here. The "apply to all remaining" checkbox
   * lets the caller remember the choice for the rest of the run.
   * Returns Promise<{ choice:"overwrite"|"skip"|"stop", applyAll:boolean }>.
   */
  static async confirmBundleMemberOverwrite({ name } = {}) {
    const DialogV2 = foundry?.applications?.api?.DialogV2
    const L = (key, fallback) => {
      try { const s = game.i18n.localize(key); if (s && s !== key) return s } catch (_) {}
      return fallback
    }
    // Too old to ask -> default to skip (never destroys an existing install).
    if (!DialogV2?.wait) return { choice: "skip", applyAll: false }

    const safeName = foundry.utils.escapeHTML(String(name || ""))
    const title = L("BENEOS.Cloud.Bmap.MemberOverwrite.Title", "Already in your world")
    const body  = L("BENEOS.Cloud.Bmap.MemberOverwrite.Body",
      "'%name%' is already in your world. Overwrite it, skip it, or stop the bundle?")
      .replace("%name%", safeName)
    const applyAllLabel = L("BENEOS.Cloud.Bmap.MemberOverwrite.ApplyAll",
      "Apply to all remaining already-installed releases")
    const content =
      `<p style="line-height:1.5">${body}</p>` +
      `<label style="display:flex;gap:.4rem;align-items:center;margin-top:.5rem">` +
      `<input type="checkbox" name="applyAll"> ${foundry.utils.escapeHTML(applyAllLabel)}</label>`

    // The third callback arg is the dialog instance in some Foundry builds and the
    // rendered HTMLElement in others; the clicked button shares the dialog's form.
    // Try all three so the checkbox read works regardless of the build.
    const readApplyAll = (button, dialog) => {
      try {
        const fromBtn = button?.form?.elements?.applyAll
        if (fromBtn) return !!fromBtn.checked
        const root = dialog?.element ?? dialog
        return !!root?.querySelector?.('input[name="applyAll"]')?.checked
      } catch (_) { return false }
    }
    try {
      const r = await DialogV2.wait({
        window: { title },
        content,
        buttons: [
          { action: "overwrite", label: L("BENEOS.Cloud.Bmap.MemberOverwrite.Overwrite", "Overwrite"),
            callback: (_e, b, dialog) => ({ choice: "overwrite", applyAll: readApplyAll(b, dialog) }) },
          { action: "skip", label: L("BENEOS.Cloud.Bmap.MemberOverwrite.Skip", "Skip"), default: true,
            callback: (_e, b, dialog) => ({ choice: "skip", applyAll: readApplyAll(b, dialog) }) },
          { action: "stop", label: L("BENEOS.Cloud.Bmap.MemberOverwrite.Stop", "Stop bundle"),
            callback: () => ({ choice: "stop", applyAll: false }) },
        ],
        rejectClose: false,
      })
      return r || { choice: "stop", applyAll: false }
    } catch (_e) {
      return { choice: "stop", applyAll: false }
    }
  }

  /**
   * MO-095, Rueckfrage zu Szenen, die eine Paketkennung tragen, aber nicht als
   * unsere belegt sind (Betreiberentscheid 01.12.2026). EINE Frage fuer alle,
   * mit den Namen. Nein ist die Vorgabe, Schliessen zaehlt als Nein, und ohne
   * DialogV2 wird nichts ueberschrieben oder geloescht.
   *
   * @param {Array<{name:string, packName?:string}>} szenen
   * @param {"overwrite"|"delete"} art Update/Neubau oder Deinstallation
   * @returns {Promise<boolean>} true nur bei ausdruecklichem Ja
   */
  static async confirmForeignScenes({ szenen, art = "overwrite" } = {}) {
    const liste = Array.isArray(szenen) ? szenen : []
    if (!liste.length) return false
    const DialogV2 = foundry?.applications?.api?.DialogV2
    if (!DialogV2?.confirm) return false
    const L = (key, fallback) => {
      try { const s = game.i18n.localize(key); if (s && s !== key) return s } catch (_) {}
      return fallback
    }
    const esc = (s) => foundry.utils.escapeHTML(String(s || ""))
    const names = liste.map(s => (s.packName && s.packName !== s.name)
      ? `${esc(s.name)} (${esc(s.packName)})` : esc(s.name)).join(", ")
    const loeschen = art === "delete"
    const bodyKey = loeschen ? "BENEOS.Cloud.Collision.BodyDelete" : "BENEOS.Cloud.Collision.BodyOverwrite"
    const bodyFallback = loeschen
      ? "These scenes share their ID with scenes in this release but may be your own: {names}. Delete them too?"
      : "These scenes in your world share their ID with scenes in this release but may be your own: {names}. Overwrite them with the Beneos version?"
    let body = null
    // Zwei woertliche Aufrufe statt `format(bodyKey, ...)`: so erkennt
    // tools/stream-sprachen-bench den Aufrufer und prueft den Platzhalter
    // {names} in allen Sprachen (MO-096).
    try {
      body = loeschen
        ? game.i18n.format("BENEOS.Cloud.Collision.BodyDelete", { names })
        : game.i18n.format("BENEOS.Cloud.Collision.BodyOverwrite", { names })
    } catch (_) { /* Rueckfall unten */ }
    if (!body || body === bodyKey) body = bodyFallback.replace("{names}", names)
    try {
      const ja = await DialogV2.confirm({
        window:  { title: L("BENEOS.Cloud.Collision.Title", "Scenes with the same ID") },
        // Dieselbe Scoping-Klasse wie die Regeln des Deinstall-Dialogs, siehe
        // css/beneos-cloud.css: der gefaehrliche Knopf ist rot, Nein ist Vorgabe.
        classes: ["bc-collision-confirm"],
        content: `<p style="line-height:1.5">${body}</p>`,
        yes:     { label: loeschen ? L("BENEOS.Cloud.Collision.YesDelete", "Delete") : L("BENEOS.Cloud.Collision.YesOverwrite", "Overwrite"),
                   default: false, class: "bc-danger-button" },
        no:      { label: loeschen ? L("BENEOS.Cloud.Collision.NoDelete", "Keep") : L("BENEOS.Cloud.Collision.NoOverwrite", "Keep mine"),
                   default: true },
        rejectClose: false,
      })
      return ja === true
    } catch (_) {
      return false
    }
  }

  static #formatDate(iso) {
    if (!iso) return "unknown"
    try {
      const d = new Date(iso)
      if (isNaN(d.getTime())) return "unknown"
      // Force US English (most patrons are US), e.g. "June 25, 2026".
      return d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
    } catch (_e) { return "unknown" }
  }
}

/**
 * Plan §33.6 — fire-and-forget download-log POST to api-scenepacker.php.
 * Session-cookie carries auth; we just hand the asset_id + variant + source.
 * Errors are swallowed: tracking must never block an install or surface to
 * the user (the install itself already succeeded if we reached this point).
 */
export async function beneosLogModuleInstall({ assetId, variant, sceneCount, interaction }) {
  try {
    const mgr = window.BeneosScenePacker
    const sid = mgr?.sessionId
    if (!sid || !assetId) return
    const apiEndpoint = mgr.apiEndpoint
    if (!apiEndpoint) return
    const body = new URLSearchParams({
      s:        sid,
      a:        "log_download",
      asset_id: String(assetId),
      source:   "module",
      // Ein Release ist ein Paket, auch wenn zwanzig Karten darin liegen. Die
      // Vorgangskennung stammt vom Installationslauf und ist dieselbe wie bei
      // den Kreaturen, die mit diesem Release mitkommen; beides zusammen ist
      // EINE Handlung des Nutzers.
      surface:  "scene_install",
      scope:    "pack",
    })
    if (interaction)        body.set("interaction_id", String(interaction))
    if (variant)            body.set("variant",     String(variant))
    if (sceneCount != null) body.set("scene_count", String(sceneCount))
    await fetch(apiEndpoint, {
      method:      "POST",
      headers:     { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      // Auth runs through the s= body param, not a cookie, so we must NOT send
      // credentials: the server's CDN sends Access-Control-Allow-Origin: '*',
      // which the browser rejects for a credentialed cross-origin request
      // (the CORS error seen in the install logs). "omit" keeps this call clean.
      credentials: "omit",
    })
  } catch (_e) {
    // intentional swallow — tracking is best-effort
  }
}
