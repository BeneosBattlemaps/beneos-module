/**
 * OB EINE NEUINSTALLATION DIE DATEIEN NEU LAEDT (MO-103). Rein, ohne Foundry,
 * damit node es messen kann.
 *
 * DER FALL. Underdark Dungeon Ruins (bm_0119): Die WebM wurde am 02.12.2026
 * ersetzt, der Kunde installierte erneut und sah die alte Map. Der Installer
 * hatte die Quelldateien uebersprungen, weil er die Signatur aus dem
 * Release-Katalog verglich, und den haelt der Scenepacker die ganze Sitzung
 * im Speicher. War das Cloud-Fenster vor dem Deploy offen, stand dort alt
 * gegen alt. Das Datum als zweite Sicherung greift nie, weil der Server
 * `updated_date` bestehender Releases absichtlich festhaelt.
 *
 * DER STAND KOMMT AUS DER PACKINFO DIESES LAUFS. `get_packinfo` haengt an jede
 * signierte Adresse `&v=<8 Hex>`, die ersten Zeichen des Datei-Hashes aus dem
 * Paketmanifest genau dieser Variante (Server: sp_cache_buster). Die packInfo
 * laedt der Installer ohnehin VOR der Entscheidung, frisch, auch anonym
 * (gemessen 03.12.2026: 179 von 217 Adressen mit v). Ein Fingerabdruck ueber
 * alle Paare "pfad:v" ist also der Stand der Variante, ohne einen einzigen
 * zusaetzlichen Abruf. Der Katalog-Signatur gegenueber hat er einen zweiten
 * Vorteil: die beschreibt nur EINE Variante.
 *
 * Fehlt jedes v (Schalter auf dem Server aus, ZIP, Streaming), vergleicht der
 * Aufrufer eine frisch geholte Katalog-Signatur. Gelingt auch das nicht, wird
 * geladen. Jeder Zweifel faellt in die Richtung "mehr laden", nie "weniger".
 * Dem Kunden wird ein Zweifel aber nie als "neue Version online" gemeldet,
 * siehe `frischeUrteil`.
 */

const V_FORM = /^[0-9a-f]{8,64}$/i

/** Das Versionsmerkmal `v` einer signierten Adresse, sonst "". */
export function versionVon(adresse) {
  try {
    const v = new URL(String(adresse)).searchParams.get("v") || ""
    return V_FORM.test(v) ? v.toLowerCase() : ""
  } catch (_) {
    return ""
  }
}

/*
 * FNV-1a ueber zwei 32-Bit-Haelften, 16 Hex. Kein crypto.subtle, weil Foundry
 * oft ueber http im LAN laeuft, und dort ist der Browser kein sicherer Kontext:
 * `crypto.subtle` fehlt dann ganz. Gebraucht wird ein Aenderungsmerkmal, kein
 * Schutz gegen absichtliche Kollision.
 */
function fingerabdruck(text) {
  let h1 = 0x811c9dc5, h2 = 0x01000193 ^ 0x5bd1e995
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0
    h2 = Math.imul(h2 ^ c, 0x01000193 + 2) >>> 0
  }
  return h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0")
}

/**
 * Der Stand einer Variante aus ihrer packInfo, oder "", wenn keine Adresse ein
 * Merkmal traegt. `mtte.json` ist ein Zweitname einer anderen Datei des Pakets
 * und zaehlt nicht mit.
 */
export function packStand(packInfo) {
  const zeilen = []
  for (const [pfad, adresse] of Object.entries(packInfo || {})) {
    if (pfad === "mtte.json") continue
    const v = versionVon(adresse)
    if (v) zeilen.push(`${pfad}:${v}`)
  }
  if (!zeilen.length) return ""
  zeilen.sort()
  return fingerabdruck(zeilen.join("\n"))
}

/**
 * Ueberspringen oder laden.
 *
 * @param {object} o
 * @param {object|null} o.prior            der Installationsvermerk oder null
 * @param {boolean} o.allPresent           alle Szenen des Laufs liegen in der Welt
 * @param {string}  o.packStand            Stand dieses Laufs, "" ohne Merkmale
 * @param {string}  o.frischeSignatur      frisch geholte Katalog-Signatur (Rueckfall)
 * @param {boolean} o.abrufGescheitert     der Rueckfall-Abruf ist gescheitert
 * @param {boolean} o.nachDatumVeraltet    Katalogdatum neuer als die Installation
 * @returns {{ueberspringen: boolean, grund: string}}
 */
export function entscheideQuelle({ prior, allPresent, packStand: stand, frischeSignatur, abrufGescheitert, nachDatumVeraltet }) {
  const laden = (grund) => ({ ueberspringen: false, grund })
  if (!prior) return laden("neu")
  if (!allPresent) return laden("unvollstaendig")
  if (nachDatumVeraltet) return laden("datum")
  if (stand) {
    // Ein Vermerk von vor MO-103 kennt keinen Stand. Er laedt EINMAL neu und
    // traegt danach einen; das ist die freigegebene sichere Richtung.
    if (!prior.packStand) return laden("stand-unbekannt")
    return prior.packStand === stand ? { ueberspringen: true, grund: "unveraendert" } : laden("stand-abweichend")
  }
  if (abrufGescheitert || !frischeSignatur || !prior.sourceSignature) return laden("kein-vergleich")
  return prior.sourceSignature === frischeSignatur
    ? { ueberspringen: true, grund: "unveraendert" }
    : laden("signatur-abweichend")
}

/** Gruende, die sagen: online liegt ein anderer Inhalt. Alles andere ist Zweifel oder Luecke. */
const INHALT_VERALTET = new Set(["neu", "datum", "stand-abweichend", "signatur-abweichend"])
const INHALT_ABWEICHEND = new Set(["stand-abweichend", "signatur-abweichend"])

/**
 * Das ganze Urteil fuer einen Lauf, so wie der Installer es verdrahtet.
 *
 * Drei Fragen, die bis MO-103 an einem einzigen Wert hingen und deshalb
 * auseinanderfallen konnten:
 *
 * - `ueberspringen`: bleiben die Quelldateien liegen? Nur, wenn nichts
 *   dagegen spricht. Zweifel laden.
 * - `ohneRueckfrage`: darf der Ueberschreib-Dialog entfallen? Ja, solange
 *   alles da ist und kein ANDERER Inhalt belegt ist. Ein Zweifel (Vermerk von
 *   vor MO-103, Katalog nicht erreichbar) laedt die Dateien still neu, fragt
 *   aber nicht und behauptet keine neue Version. Betreiber am 02.09.2026:
 *   nicht fragen, wenn sich nichts geaendert hat.
 * - `veraltet`: zeigt der Dialog "a newer version is online"? Nur bei einem
 *   belegten anderen Inhalt.
 *
 * `telemetrie` meldet die Selbstreparatur. Sie haengt am Inhaltsvergleich
 * allein: eine fehlende Szene oder ein neueres Katalogdatum verdecken die
 * Abweichung nicht, und ein Wechsel der Variante (4K gegen HD, deren Pfade
 * verschiedene Staende ergeben) ist keine Reparatur.
 */
export function frischeUrteil({ prior, allPresent, packStand: stand, frischeSignatur, abrufGescheitert, nachDatumVeraltet, variante }) {
  const frage = { prior, packStand: stand, frischeSignatur, abrufGescheitert, nachDatumVeraltet }
  const quelle = entscheideQuelle({ ...frage, allPresent })
  const inhalt = entscheideQuelle({ ...frage, allPresent: true })
  const veraltet = INHALT_VERALTET.has(inhalt.grund)
  const ohneRueckfrage = !!prior && !!allPresent && !veraltet
  const gleicheVariante = !!prior && String(prior.variant || "") === String(variante || "")
  const vergleich = entscheideQuelle({ ...frage, allPresent: true, nachDatumVeraltet: false })
  return {
    grund: quelle.grund,
    ueberspringen: ohneRueckfrage && quelle.ueberspringen,
    ohneRueckfrage,
    veraltet,
    telemetrie: gleicheVariante && INHALT_ABWEICHEND.has(vergleich.grund),
    // MO-159 N1: darf eine gleich grosse Datei auf dem Server liegen bleiben?
    // Nur, wenn online kein anderer Inhalt belegt ist. Haengt am
    // Inhaltsvergleich, nicht am Quellgrund: sonst verdeckte "unvollstaendig"
    // (fehlende Szene) eine Aenderung des Packs.
    groesseGenuegt: !INHALT_ABWEICHEND.has(inhalt.grund) && inhalt.grund !== "datum",
  }
}

/**
 * Was nach dem Lauf im Vermerk steht.
 *
 * Mit Stand (packInfo traegt v): der Stand entscheidet, die Signatur ist nur
 * noch der Bezug der Update-Kachel, und die vergleicht gegen den Katalog des
 * Fensters. Deshalb steht dort die Katalog-Signatur dieses Laufs, auch nach
 * einem uebersprungenen Lauf. Sonst bliebe nach einem Lauf mit altem Katalog
 * die alte Signatur stehen, die Kachel zeigte dauerhaft "Updated", und jeder
 * Klick darauf wuerde uebersprungen. Der Stand dagegen bleibt nach einem
 * uebersprungenen Lauf der alte: es wurde keine Quelldatei geschrieben.
 *
 * Eine auf einzelne Szenen verengte Installation schreibt nur deren Dateien.
 * Ihr Stand beschreibt aber das ganze Paket, also wird er nicht vermerkt; der
 * naechste volle Lauf laedt einmal mit `stand-unbekannt`. Sonst kaeme eine
 * geaenderte Datei einer anderen Szene nie an.
 *
 * Ohne Stand (Rueckfall): die Signatur entscheidet. Ein uebersprungener Lauf
 * erneuert sie nicht, sonst behauptete der Vermerk einen Inhalt, der nie auf
 * der Platte lag, und die naechste Abweichung verschwaende unbemerkt. Genau
 * das tat `#recordInstallIfAny` bis MO-103.
 */
export function vermerkStand({ prior, uebersprungen, packStand: stand, frischeSignatur, katalogSignatur, verengt }) {
  const alt = uebersprungen && prior
  if (stand) {
    return {
      sourceSignature: String(katalogSignatur || prior?.sourceSignature || ""),
      packStand: alt ? String(prior.packStand || "") : (verengt ? "" : String(stand)),
    }
  }
  if (alt) {
    return { sourceSignature: String(prior.sourceSignature || ""), packStand: String(prior.packStand || "") }
  }
  return { sourceSignature: String(frischeSignatur || katalogSignatur || ""), packStand: "" }
}
