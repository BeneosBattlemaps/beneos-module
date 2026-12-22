/**
 * install-frische.test.mjs
 *
 * Gegenprobe zu `install-frische.mjs`, ohne Foundry (MO-103):
 *
 *   node scripts/cloud-v2/install-frische.test.mjs
 *
 * Jede Regel wird mit zwei Werten gemessen: einem, der das Ergebnis aendern
 * muss, und einem, der es nicht aendern darf. Rueckgabewert 0 heisst alle
 * Faelle gruen.
 */
import { entscheideQuelle, frischeUrteil, packStand, versionVon, vermerkStand } from "./install-frische.mjs"

let gruen = 0, rot = 0
function fall(name, ist, soll) {
  const a = JSON.stringify(ist), b = JSON.stringify(soll)
  if (a === b) { gruen++; return }
  rot++
  console.log(`ROT ${name}\n  ist:  ${a}\n  soll: ${b}`)
}

const url = (p, v) => `https://beneos.cloud/pack/x/${p}?exp=1&sig=ab${v ? `&v=${v}` : ""}`
const info = (vMap) => Object.fromEntries(Object.entries(vMap).map(([p, v]) => [p, url(p, v)]))

// ---- versionVon: das Merkmal aus der signierten Adresse --------------------
fall("versionVon: v aus der Adresse", versionVon(url("data/assets/a.webm", "1a2b3c4d")), "1a2b3c4d")
fall("versionVon: ohne v leer", versionVon(url("data/assets/a.webm", "")), "")
fall("versionVon: kaputte Adresse leer", versionVon("::nicht eine adresse"), "")
fall("versionVon: v in falscher Form leer", versionVon("https://x/a?v=../../etc"), "")

// ---- packStand: Fingerabdruck der Variante ---------------------------------
const alt = info({ "data/assets/a.webm": "aaaaaaaa", "data/assets/b.webp": "bbbbbbbb", "data/Scene.json": "cccccccc" })
const neu = info({ "data/assets/a.webm": "dddddddd", "data/assets/b.webp": "bbbbbbbb", "data/Scene.json": "cccccccc" })
const gleichAnders = info({ "data/Scene.json": "cccccccc", "data/assets/b.webp": "bbbbbbbb", "data/assets/a.webm": "aaaaaaaa" })
fall("packStand: eine Datei getauscht, Stand wechselt", packStand(alt) !== packStand(neu), true)
fall("packStand: gleiche Dateien anders sortiert, Stand bleibt", packStand(alt), packStand(gleichAnders))
fall("packStand: festes Format", /^[0-9a-f]{16}$/.test(packStand(alt)), true)
fall("packStand: ohne ein einziges v leer", packStand(info({ "data/assets/a.webm": "", "data/Scene.json": "" })), "")
fall("packStand: leere packInfo leer", packStand({}), "")
fall("packStand: mtte.json zaehlt nicht mit",
  packStand({ ...alt, "mtte.json": url("mtte.json", "eeeeeeee") }), packStand(alt))

// ---- entscheideQuelle: ueberspringen oder laden ----------------------------
const prior = { sourceSignature: "sigA", packStand: packStand(alt) }
const basis = { prior, allPresent: true, packStand: packStand(alt), frischeSignatur: "", abrufGescheitert: false, nachDatumVeraltet: false }
const e = (o) => entscheideQuelle({ ...basis, ...o })

fall("Stand gleich, alles da: ueberspringen", e({}), { ueberspringen: true, grund: "unveraendert" })
fall("Stand anders: laden", e({ packStand: packStand(neu) }), { ueberspringen: false, grund: "stand-abweichend" })
fall("kein Vermerk: laden", e({ prior: null }), { ueberspringen: false, grund: "neu" })
fall("nicht alles da: laden", e({ allPresent: false }), { ueberspringen: false, grund: "unvollstaendig" })
fall("Vermerk ohne packStand (vor MO-103): einmal laden",
  e({ prior: { sourceSignature: "sigA" } }), { ueberspringen: false, grund: "stand-unbekannt" })
fall("Datum neuer als Installation: laden", e({ nachDatumVeraltet: true }), { ueberspringen: false, grund: "datum" })

// Rueckfall: packInfo traegt kein v (Schalter aus, ZIP, Streaming).
const ohneV = { packStand: "" }
fall("Rueckfall, frische Signatur gleich: ueberspringen",
  e({ ...ohneV, frischeSignatur: "sigA" }), { ueberspringen: true, grund: "unveraendert" })
fall("Rueckfall, frische Signatur anders: laden",
  e({ ...ohneV, frischeSignatur: "sigB" }), { ueberspringen: false, grund: "signatur-abweichend" })
fall("Rueckfall, Abruf gescheitert: laden",
  e({ ...ohneV, abrufGescheitert: true }), { ueberspringen: false, grund: "kein-vergleich" })
fall("Rueckfall, Abruf gescheitert trotz gleicher Signatur: laden",
  e({ ...ohneV, abrufGescheitert: true, frischeSignatur: "sigA" }), { ueberspringen: false, grund: "kein-vergleich" })
fall("Rueckfall, Signatur leer: laden",
  e({ ...ohneV, frischeSignatur: "" }), { ueberspringen: false, grund: "kein-vergleich" })
fall("Rueckfall, Vermerk ohne Signatur: laden",
  e({ ...ohneV, prior: { packStand: "x" }, frischeSignatur: "sigA" }), { ueberspringen: false, grund: "kein-vergleich" })

// Anonymer Weg (orch 03.12.): die Adresse so, wie anonymes get_packinfo sie
// am 03.12.2026 lieferte (bm_tour_0001 HD, 179 von 217 mit v). Traegt sie v,
// entscheidet der Stand; traegt sie keins, der Rueckfall.
const anon = (p, v) => `https://pack.beneos.stream/scenepacker/beneosbattlemaps/x_hd/${p}?exp=1796306400&sig=ab12${v ? `&v=${v}` : ""}`
const anonAlt = { "data/assets/k.webm": anon("data/assets/k.webm", "11111111"), ".intro-thumbs/t.png": anon(".intro-thumbs/t.png", "") }
const anonNeu = { "data/assets/k.webm": anon("data/assets/k.webm", "22222222"), ".intro-thumbs/t.png": anon(".intro-thumbs/t.png", "") }
fall("anonym: Adresse mit v traegt einen Stand", /^[0-9a-f]{16}$/.test(packStand(anonAlt)), true)
fall("anonym: neue Datei, laden",
  e({ prior: { sourceSignature: "sigA", packStand: packStand(anonAlt) }, packStand: packStand(anonNeu) }).grund, "stand-abweichend")
fall("anonym: gleiche Datei, ueberspringen",
  e({ prior: { sourceSignature: "sigA", packStand: packStand(anonAlt) }, packStand: packStand(anonAlt) }).grund, "unveraendert")
fall("anonym: Adressen ohne v fallen in den Rueckfall",
  packStand({ ".intro-thumbs/t.png": anon(".intro-thumbs/t.png", "") }), "")

// ---- frischeUrteil: die Verdrahtung im Installer ---------------------------
const ub = { prior: { sourceSignature: "sigA", packStand: packStand(alt), variant: "HD" }, allPresent: true,
  packStand: packStand(alt), frischeSignatur: "", abrufGescheitert: false, nachDatumVeraltet: false, variante: "HD" }
const u = (o) => frischeUrteil({ ...ub, ...o })
const kurz = (r) => ({ ue: r.ueberspringen, ohne: r.ohneRueckfrage, alt: r.veraltet, tel: r.telemetrie })
fall("Urteil: unveraendert, still ueberspringen", kurz(u({})), { ue: true, ohne: true, alt: false, tel: false })
fall("Urteil: anderer Stand, fragen, veraltet, melden", kurz(u({ packStand: packStand(neu) })), { ue: false, ohne: false, alt: true, tel: true })
fall("Urteil: Vermerk ohne Stand laedt still, ohne 'newer version'",
  kurz(u({ prior: { sourceSignature: "sigA", variant: "HD" } })), { ue: false, ohne: true, alt: false, tel: false })
fall("Urteil: Katalog nicht erreichbar laedt still, ohne 'newer version'",
  kurz(u({ packStand: "", abrufGescheitert: true })), { ue: false, ohne: true, alt: false, tel: false })
fall("Urteil: Rueckfall mit anderer Signatur ist veraltet und meldet",
  kurz(u({ packStand: "", frischeSignatur: "sigB" })), { ue: false, ohne: false, alt: true, tel: true })
fall("Urteil: neu ist veraltet, ohne Vermerk keine Meldung",
  kurz(u({ prior: null })), { ue: false, ohne: false, alt: true, tel: false })
fall("Urteil: Szene fehlt verdeckt die Meldung nicht",
  kurz(u({ allPresent: false, packStand: packStand(neu) })), { ue: false, ohne: false, alt: true, tel: true })
fall("Urteil: Szene fehlt bei gleichem Stand, laden ohne Meldung",
  kurz(u({ allPresent: false })), { ue: false, ohne: false, alt: false, tel: false })
fall("Urteil: neueres Datum verdeckt die Meldung nicht",
  u({ nachDatumVeraltet: true, packStand: packStand(neu) }).telemetrie, true)
fall("Urteil: neueres Datum allein meldet nicht", u({ nachDatumVeraltet: true }).telemetrie, false)
fall("Urteil: Wechsel der Variante ist keine Reparatur",
  u({ packStand: packStand(neu), variante: "4K" }).telemetrie, false)

// ---- vermerkStand: was nach dem Lauf im Vermerk steht ----------------------
const vb = { prior: { sourceSignature: "sigA", packStand: packStand(alt) }, uebersprungen: false,
  packStand: packStand(neu), frischeSignatur: "", katalogSignatur: "sigB", verengt: false }
const vs = (o) => vermerkStand({ ...vb, ...o })
fall("Stand: geladen, neuer Stand und Katalog-Signatur", vs({}), { sourceSignature: "sigB", packStand: packStand(neu) })
fall("Stand: uebersprungen, alter Stand, aber Signatur des Katalogs",
  vs({ uebersprungen: true }), { sourceSignature: "sigB", packStand: packStand(alt) })
fall("Stand: uebersprungen ohne Katalog-Signatur behaelt die alte",
  vs({ uebersprungen: true, katalogSignatur: "" }), { sourceSignature: "sigA", packStand: packStand(alt) })
fall("Stand: auf Szenen verengt geladen, kein Stand", vs({ verengt: true }), { sourceSignature: "sigB", packStand: "" })
fall("Stand: geladen ohne Vermerk", vs({ prior: null }), { sourceSignature: "sigB", packStand: packStand(neu) })
fall("Rueckfall: uebersprungen behaelt Signatur und Stand",
  vs({ packStand: "", uebersprungen: true, frischeSignatur: "sigC" }), { sourceSignature: "sigA", packStand: packStand(alt) })
fall("Rueckfall: geladen nimmt die frische Signatur",
  vs({ packStand: "", frischeSignatur: "sigC" }), { sourceSignature: "sigC", packStand: "" })
fall("Rueckfall: geladen ohne frische Signatur nimmt den Katalog",
  vs({ packStand: "", frischeSignatur: "" }), { sourceSignature: "sigB", packStand: "" })

// MO-159 N1: Groesse genuegt nur, wenn online kein anderer Inhalt belegt ist.
fall("N1: ohne Vermerk genuegt die Groesse", u({ prior: null }).groesseGenuegt, true)
fall("N1: Vermerk ohne Stand genuegt", u({ prior: { sourceSignature: "sigA", variant: "HD" } }).groesseGenuegt, true)
fall("N1: Katalog nicht erreichbar genuegt", u({ packStand: "", abrufGescheitert: true }).groesseGenuegt, true)
fall("N1: anderer Stand genuegt nicht", u({ packStand: packStand(neu) }).groesseGenuegt, false)
fall("N1: andere Signatur genuegt nicht", u({ packStand: "", frischeSignatur: "sigB" }).groesseGenuegt, false)
fall("N1: neueres Katalogdatum genuegt nicht", u({ nachDatumVeraltet: true }).groesseGenuegt, false)
fall("N1: fehlende Szene verdeckt einen anderen Stand nicht", u({ allPresent: false, packStand: packStand(neu) }).groesseGenuegt, false)

// Die Folge aus dem Kalt-Review: Lauf mit altem Katalog, dann frischer Katalog.
// Die Kachel vergleicht Vermerk-Signatur gegen Katalog-Signatur. Nach dem
// zweiten, uebersprungenen Lauf muss sie still sein.
{
  const v1 = vermerkStand({ prior: { sourceSignature: "S_old" }, uebersprungen: false, packStand: "P2", frischeSignatur: "", katalogSignatur: "S_old", verengt: false })
  const r2 = frischeUrteil({ prior: { ...v1, variant: "" }, allPresent: true, packStand: "P2", frischeSignatur: "", abrufGescheitert: false, nachDatumVeraltet: false, variante: "" })
  const v2 = vermerkStand({ prior: v1, uebersprungen: r2.ueberspringen, packStand: "P2", frischeSignatur: "", katalogSignatur: "S_new", verengt: false })
  fall("Folge: zweiter Lauf wird uebersprungen", r2.ueberspringen, true)
  fall("Folge: Kachel danach still", v2.sourceSignature !== "S_new", false)
}
// Verengte Folge: Szene A einzeln mit neuem Stand, danach das ganze Release.
{
  const vA = vermerkStand({ prior: { sourceSignature: "s", packStand: "P1" }, uebersprungen: false, packStand: "P2", frischeSignatur: "", katalogSignatur: "s", verengt: true })
  const rB = frischeUrteil({ prior: { ...vA, variant: "" }, allPresent: true, packStand: "P2", frischeSignatur: "", abrufGescheitert: false, nachDatumVeraltet: false, variante: "" })
  fall("Folge verengt: danach laedt das ganze Release", rB.ueberspringen, false)
}

console.log(`${gruen} gruen, ${rot} rot`)
process.exit(rot ? 1 : 0)
