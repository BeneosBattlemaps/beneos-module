/**
 * Pruefsatz fuer stream-umstellung.mjs, stre-T-064: der Kern der Umstellung
 * einer Bestandswelt von lokalen Dateien auf das Tor (nur umschreiben, E1).
 *
 * Gegen eine Attrappe fuer Dokumente, Kompendium, Einstellungen und Abruf.
 * Ohne Netz, ohne Foundry. Die Planung aus der echten Welt (Register,
 * Posenliste, Kartenvermerk) prueft stream-umstellung-plan.test.mjs.
 *
 *   node scripts/stream/stream-umstellung.test.mjs
 */

import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const hier = dirname(fileURLToPath(import.meta.url))
const U = await import("./stream-umstellung.mjs")
const { umstellen, zurueckstellen, leseprobe, dokumentPlan, FLAGGE_PFAD } = U

let gruen = 0
let rot = 0
function gleich(name, ist, soll) {
  if (JSON.stringify(ist) === JSON.stringify(soll)) { gruen++; console.log("  ok   " + name) }
  else { rot++; console.log("  ROT  " + name + "\n       soll " + JSON.stringify(soll) + "\n       ist  " + JSON.stringify(ist)) }
}
const wahr = (name, w) => gleich(name, Boolean(w), true)

// ---------------------------------------------------------------- Attrappe

const KEY = "TestSchluesselNurHier0123456789ab"
const TOR = "https://gate.beneos.stream"
const tor = (k, f) => `${TOR}/c/${KEY}/beneos_ct_${k}/${f}`
// Was geschrieben wird: die schluesselfreie Form wie beim Installer seit stre-T-102.
const frei = (k, f) => `beneos://c/beneos_ct_${k}/${f}`
const lokal = (k, f) => `beneos_assets/cloud/tokens/${k}/${f}`

// Eine Welt mit Streamschluessel. Ohne ihn liesse `schluesselfreiAdresse` jede
// Adresse stehen, und die Probe auf die Schreibform waere blind.
const ST = await import("./stream-settings.mjs")
let torBasis = TOR
globalThis.game = { settings: { get(_m, name) {
  if (name === ST.SETTING.key) return KEY
  if (name === ST.SETTING.base) return torBasis
  throw new Error(`Attrappe: Einstellung ${name} nicht gesetzt`)
} } }

function holen(obj, pfad) {
  return pfad.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj)
}
function setzen(obj, pfad, wert) {
  const teile = pfad.split(".")
  const letzt = teile.pop()
  let o = obj
  for (const t of teile) { if (o[t] == null || typeof o[t] !== "object") o[t] = {}; o = o[t] }
  if (letzt.startsWith("-=")) delete o[letzt.slice(2)]
  else if (wert instanceof ForcedDeletionAttrappe) delete o[letzt]
  else o[letzt] = wert
}
// Der Loeschoperator von Foundry 14 (common/data/operators.mjs), als Attrappe.
// Foundry 13 kennt ihn nicht und loescht mit dem Schluessel "-=".
class ForcedDeletionAttrappe {}
const RAUM = "umstellung"
const ohneRest = (o) => !Object.hasOwn(o?.flags?.["beneos-module"] ?? {}, RAUM)

let updates = 0
let wirfBei = 0 // wirft beim n-ten update, 0 = nie
function zaehleUpdate() {
  updates++
  if (wirfBei && updates === wirfBei) throw new Error("Attrappe: update scheitert")
}

class Dok {
  constructor(data, { pack = null, embedded = {} } = {}) {
    this.data = structuredClone(data)
    this.pack = pack
    this.constructor_ = { metadata: { embedded } }
  }
  get id() { return this.data._id }
  toObject() { return structuredClone(this.data) }
  async update(aenderung) {
    zaehleUpdate()
    for (const [p, w] of Object.entries(aenderung)) setzen(this.data, p, w)
    return this
  }
  async updateEmbeddedDocuments(typ, liste) {
    zaehleUpdate()
    const feld = this.constructor_.metadata.embedded[typ]
    for (const a of liste) {
      const ziel = this.data[feld].find((e) => e._id === a._id)
      for (const [p, w] of Object.entries(a)) if (p !== "_id") setzen(ziel, p, w)
    }
    return []
  }
}
// Foundry liest das Metadatum vom Konstruktor; die Attrappe reicht es durch.
Object.defineProperty(Dok.prototype, "constructor", { get() { return this.constructor_ } })

function abrufAttrappe(sonder = {}) {
  const aufrufe = []
  const fn = async (url) => {
    aufrufe.push(url)
    const s = sonder[url]
    if (s === "wirft") throw new TypeError("Failed to fetch")
    const kopf = new Map(Object.entries(s?.kopf || {}))
    const bytes = s?.bytes ?? new Uint8Array(100).fill(7)
    return {
      ok: (s?.status ?? 200) < 400, status: s?.status ?? 200,
      headers: { get: (n) => kopf.get(n.toLowerCase()) ?? null },
      arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    }
  }
  fn.aufrufe = aufrufe
  return fn
}
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex")

function umgebung({ abruf = abrufAttrappe(), signal = null, trocken = false, register = {} } = {}) {
  const u = {
    stand: null, riegelGesetzt: false, paketOffen: false, paketAufrufe: 0,
    reg: structuredClone(register), regSchreiben: 0,
    fortschritt: { lesen: async () => structuredClone(u.stand), schreiben: async (s) => { u.stand = structuredClone(s) } },
    riegel: { nehmen: async () => (u.riegelGesetzt ? false : (u.riegelGesetzt = true)), geben: async () => { u.riegelGesetzt = false } },
    paket: { oeffnen: async () => { u.paketOffen = true; u.paketAufrufe++ }, schliessen: async () => { u.paketOffen = false } },
    register: { lesen: async () => structuredClone(u.reg), schreiben: async (r) => { u.reg = structuredClone(r); u.regSchreiben++ } },
    abruf, signal, trocken,
  }
  return u
}

// Eine Kreatur als Einheit: Kompendiumsactor, Weltactor, Szene mit Tokens.
function kreatur(k, { mitSzene = true } = {}) {
  const tok = `${k}-1-token.webp`, top = `${k}-1-top.webp`
  const map = new Map([
    [lokal(k, tok), tor(k, tok)],
    [lokal(k, top), tor(k, top)],
  ])
  const pack = new Dok({ _id: `p${k}`, img: lokal(k, `${k}-1-avatar.webp`), prototypeToken: { texture: { src: lokal(k, tok) } } }, { pack: "world.beneos_module_actors" })
  const welt = new Dok({ _id: `w${k}`, img: lokal(k, tok), prototypeToken: { texture: { src: lokal(k, top) } } })
  const dokumente = [pack, welt]
  let szene = null
  if (mitSzene) {
    szene = new Dok({
      _id: `s${k}`, background: { src: "beneos_assets/x/map.webp" },
      tokens: [
        { _id: "t1", texture: { src: lokal(k, tok) }, delta: { img: lokal(k, tok) }, flags: { x: lokal(k, tok) } },
        { _id: "t2", texture: { src: lokal(k, top) } },
      ],
    }, { embedded: { Token: "tokens" } })
    dokumente.push(szene)
  }
  return {
    einheit: { id: `kreatur:${k}`, art: "kreatur", map, proben: [{ url: tor(k, tok) }, { url: tor(k, top) }], dokumente, fullIds: [`full-${k}`] },
    pack, welt, szene,
  }
}

const allesStrings = (x) => JSON.stringify(x)
function keinSchluessel(name, wert) {
  const s = allesStrings(wert)
  let teil = 0
  for (let i = 0; i + 8 <= KEY.length; i++) if (s.includes(KEY.slice(i, i + 8))) teil++
  gleich(name, teil, 0)
}

// ======================================================= 1 Leseprobe
console.log("Leseprobe")
{
  const gif = new Uint8Array(42); gif.set([0x47, 0x49, 0x46, 0x38, 0x39, 0x61])
  const gut = new Uint8Array(100).fill(1)
  const a = abrufAttrappe({
    "u:abgewiesen": { kopf: { "x-beneos-denied": "1" } },
    "u:status": { status: 403 },
    "u:offline": { kopf: { "x-beneos-offline": "1" } },
    "u:stummel": { bytes: new Uint8Array(8) },
    "u:gif": { bytes: gif },
    "u:wirft": "wirft",
    "u:gut": { bytes: gut },
  })
  gleich("abgewiesen am Kopf", await leseprobe({ url: "u:abgewiesen" }, a), "abgewiesen")
  gleich("abgewiesen am Status", await leseprobe({ url: "u:status" }, a), "abgewiesen")
  gleich("offline am Kopf", await leseprobe({ url: "u:offline" }, a), "offline")
  gleich("Stummel bis 8 Byte", await leseprobe({ url: "u:stummel" }, a), "stummel")
  gleich("42-Byte-GIF ist ein Stummel", await leseprobe({ url: "u:gif" }, a), "stummel")
  gleich("Netzfehler gilt als offline", await leseprobe({ url: "u:wirft" }, a), "offline")
  gleich("gute Datei ohne Pruefsumme", await leseprobe({ url: "u:gut" }, a), "ok")
  gleich("gute Datei mit passender Pruefsumme", await leseprobe({ url: "u:gut", sha256: sha(gut) }, a), "ok")
  gleich("falsche Pruefsumme", await leseprobe({ url: "u:gut", sha256: "0".repeat(64) }, a), "falsch")
}

// ======================================================= 2 Nur benannte Felder
console.log("Nur benannte Felder")
{
  const k = "wolf", tok = `${k}-1-token.webp`
  const map = new Map([[lokal(k, tok), tor(k, tok)]])
  const actor = new Dok({
    _id: "a", img: lokal(k, tok), name: lokal(k, tok),
    prototypeToken: { texture: { src: lokal(k, tok) } },
    // Ein Feld mit erlaubtem Namen in Item und Effekt: nur NIE haelt es auf.
    items: [{ _id: "i", img: lokal(k, tok), texture: { src: lokal(k, tok) } }],
    effects: [{ _id: "e", img: lokal(k, tok), texture: { src: lokal(k, tok) } }],
    system: { details: { bild: lokal(k, tok) } },
    flags: { welt: { bild: lokal(k, tok) } },
    beschreibung: `<img src="${lokal(k, tok)}">`,
    liste: [lokal(k, tok)],
  }, { embedded: { Item: "items", ActiveEffect: "effects" } })
  const p = dokumentPlan(actor, map)
  gleich("genau ein Feld: die Prototyp-Textur", p.felder.map((f) => f.pfad), ["prototypeToken.texture.src"])
  gleich("Treffer in name und in einer losen Liste gezaehlt, nicht geschrieben", p.uebersprungen, 2)
  await umstellen([{ id: "x", map, proben: [{ url: tor(k, tok) }], dokumente: [actor], fullIds: [] }], umgebung())
  const d = actor.data
  gleich("img bleibt", d.img, lokal(k, tok))
  gleich("items[].img bleibt", d.items[0].img, lokal(k, tok))
  gleich("eingebettetes Item wird nicht betreten", d.items[0].texture.src, lokal(k, tok))
  gleich("eingebetteter Effekt wird nicht betreten", d.effects[0].texture.src, lokal(k, tok))
  gleich("system bleibt", d.system.details.bild, lokal(k, tok))
  gleich("flags bleibt", d.flags.welt.bild, lokal(k, tok))
  gleich("HTML bleibt", d.beschreibung, `<img src="${lokal(k, tok)}">`)
  gleich("lose Liste bleibt", d.liste, [lokal(k, tok)])
  gleich("Prototyp-Textur aufs Tor", d.prototypeToken.texture.src, frei(k, tok))
}

// ======================================================= 3 Normalisierung
console.log("Normalisierung wie gateAdresseFuer")
{
  const k = "wolf", tok = `${k}-1-token.webp`, pfad = lokal(k, tok)
  const map = new Map([[pfad, tor(k, tok)]])
  const formen = {
    gleich: pfad,
    schraeg: "/" + pfad,
    kodiert: pfad.replace("cloud", "cl%6Fud"),
    abfrage: pfad + "?v=2",
    voll: "https://welt.example/" + pfad,
  }
  const szene = new Dok({ _id: "s", tokens: Object.entries(formen).map(([id, src]) => ({ _id: id, texture: { src } })) }, { embedded: { Token: "tokens" } })
  await umstellen([{ id: "n", map, proben: [{ url: tor(k, tok) }], dokumente: [szene], fullIds: [] }], umgebung())
  const src = (id) => szene.data.tokens.find((t) => t._id === id).texture.src
  gleich("gleicher Pfad ersetzt", src("gleich"), frei(k, tok))
  gleich("fuehrender Schraegstrich ersetzt", src("schraeg"), frei(k, tok))
  gleich("kodiert ersetzt", src("kodiert"), frei(k, tok))
  gleich("mit Abfrage bleibt", src("abfrage"), formen.abfrage)
  gleich("volle Adresse bleibt", src("voll"), formen.voll)
  gleich("Rueckweg-Flagge haelt den Wert wie er stand", holen(szene.data.tokens.find((t) => t._id === "schraeg"), FLAGGE_PFAD)[0].lokal, "/" + pfad)
}

// ======================================================= 4 Trockenlauf
console.log("Trockenlauf")
{
  updates = 0
  const ks = ["a", "b", "c"].map((k) => kreatur(k))
  const u = umgebung({ trocken: true })
  const erg = await umstellen(ks.map((x) => x.einheit), u)
  gleich("Trockenlauf: kein update", updates, 0)
  gleich("Trockenlauf: kein Abruf", u.abruf.aufrufe.length, 0)
  gleich("Trockenlauf: Stellen gezaehlt (je Kreatur 2 Actors + 2 Tokens)", erg.stellen, 12)
  gleich("Trockenlauf: kein Fortschritt geschrieben", u.stand, null)
  gleich("Trockenlauf: Paket nicht geoeffnet", u.paketAufrufe, 0)
}

// ======================================================= 5 Abbruch und Fortsetzen
console.log("Abbruch nach 10 von 50, Fortsetzen bei 11")
{
  updates = 0
  const ks = Array.from({ length: 50 }, (_, i) => kreatur(`k${i}`))
  const ctl = new AbortController()
  const u = umgebung({ signal: ctl.signal })
  let fertig = 0
  u.nachEinheit = () => { if (++fertig === 10) ctl.abort() }
  const erg = await umstellen(ks.map((x) => x.einheit), u)
  gleich("Lauf meldet Abbruch", erg.abgebrochen, true)
  gleich("10 umgestellt", ks.filter((x) => x.welt.data.prototypeToken.texture.src.startsWith("beneos://")).length, 10)
  gleich("40 lokal", ks.filter((x) => x.welt.data.prototypeToken.texture.src.startsWith("beneos_assets/")).length, 40)
  gleich("Fortschritt haelt 10", u.stand.erledigt.length, 10)
  gleich("Paket nach Abbruch zu", u.paketOffen, false)
  gleich("Riegel nach Abbruch frei", u.riegelGesetzt, false)

  const u2 = umgebung({ abruf: abrufAttrappe() })
  u2.stand = u.stand
  const erg2 = await umstellen(ks.map((x) => x.einheit), u2)
  gleich("zweiter Lauf: Leseproben nur fuer 40 Kreaturen", u2.abruf.aufrufe.length, 80)
  gleich("zweiter Lauf: 40 umgestellt", erg2.umgestellt, 40)
  gleich("alle 50 aufs Tor", ks.filter((x) => x.szene.data.tokens.every((t) => t.texture.src.startsWith("beneos://"))).length, 50)
  keinSchluessel("kein Schluesselstueck im Fortschritt", u2.stand)
}

// ======================================================= 6 Abbruch mitten in einer Einheit
console.log("Halb geschriebene Einheit")
{
  updates = 0
  const x = kreatur("halb")
  wirfBei = 2 // der Weltactor scheitert, der Kompendiumsactor ist schon geschrieben
  const u = umgebung()
  let fehler = null
  try { await umstellen([x.einheit], u) } catch (e) { fehler = e }
  wirfBei = 0
  wahr("Fehler wird durchgereicht", fehler)
  gleich("Paket nach Fehler wieder zu", u.paketOffen, false)
  gleich("Riegel nach Fehler frei", u.riegelGesetzt, false)
  gleich("Einheit nicht als erledigt vermerkt", (u.stand?.erledigt || []).length, 0)
  const erg = await umstellen([x.einheit], u)
  gleich("Wiederaufnahme stellt die Einheit fertig", erg.umgestellt, 1)
  gleich("Kompendiumsactor aufs Tor", x.pack.data.prototypeToken.texture.src, frei("halb", "halb-1-token.webp"))
  gleich("Weltactor aufs Tor", x.welt.data.prototypeToken.texture.src, frei("halb", "halb-1-top.webp"))
  gleich("Flagge des Kompendiumsactors ohne Doppel", holen(x.pack.data, FLAGGE_PFAD).length, 1)
  keinSchluessel("kein Schluesselstueck in den Flaggen", [x.pack.data.flags, x.welt.data.flags, x.szene.data.tokens.map((t) => t.flags)])
}

// ======================================================= 7 Leseprobe sperrt die Einheit
console.log("Leseprobe faellt durch: nichts geschrieben")
for (const [fall, sonder] of [
  ["abgewiesen", { kopf: { "x-beneos-denied": "1" } }],
  ["stummel", { bytes: new Uint8Array(3) }],
  ["falsch", { bytes: new Uint8Array(100) }],
]) {
  updates = 0
  const x = kreatur("p")
  if (fall === "falsch") x.einheit.proben[1].sha256 = "f".repeat(64)
  const u = umgebung({ abruf: abrufAttrappe({ [tor("p", "p-1-top.webp")]: sonder }) })
  const erg = await umstellen([x.einheit], u)
  gleich(`${fall}: kein update`, updates, 0)
  gleich(`${fall}: Grund gezaehlt`, erg.gruende[fall], 1)
  gleich(`${fall}: nicht erledigt`, u.stand.erledigt.length, 0)
}
{
  updates = 0
  const a = kreatur("o1"), b = kreatur("o2")
  const u = umgebung({ abruf: abrufAttrappe({ [tor("o1", "o1-1-token.webp")]: { kopf: { "x-beneos-offline": "1" } } }) })
  const erg = await umstellen([a.einheit, b.einheit], u)
  gleich("offline: Lauf endet", erg.offline, true)
  gleich("offline: nichts geschrieben, auch nicht die zweite Einheit", updates, 0)
  gleich("offline: zweite Einheit nicht geprobt", u.abruf.aufrufe.filter((x) => x.includes("o2")).length, 0)
}

// ======================================================= 8 Beide Ansichten
console.log("Beide Ansichten derselben Variante")
{
  const x = kreatur("beide")
  await umstellen([x.einheit], umgebung())
  gleich("2.5D-Token aufs Tor", x.szene.data.tokens[0].texture.src, frei("beide", "beide-1-token.webp"))
  gleich("Draufsicht-Token aufs Tor", x.szene.data.tokens[1].texture.src, frei("beide", "beide-1-top.webp"))
  gleich("Token-delta bleibt", x.szene.data.tokens[0].delta.img, lokal("beide", "beide-1-token.webp"))
  gleich("Token-flags bleiben (ausser der Umstellungsflagge)", x.szene.data.tokens[0].flags.x, lokal("beide", "beide-1-token.webp"))
}

// ======================================================= 8b Schluesselfrei wie der Installer
console.log("Geschrieben wird schluesselfrei, geprobt mit Schluessel (E5, D3)")
{
  const k = "frei", tok = `${k}-1-token.webp`, top = `${k}-1-top.webp`
  // Die Attrappe bildet die Toradresse so, wie das Fenster sie baut.
  const release = `${ST.KREATUR_PRAEFIX}${k}`
  gleich("Attrappe: tor() ist die Adresse aus assetUrl", tor(k, tok), ST.assetUrl(release, "", tok))
  gleich("E5: schluesselfreie Form der Toradresse ist die Form des Installers",
    ST.schluesselfreiAdresse(ST.assetUrl(release, "", tok)), ST.platzhalterAdresse(release, "", tok))

  const x = kreatur(k)
  const u = umgebung({ register: { [`full-${k}`]: { token: lokal(k, tok), topDown: lokal(k, top) } } })
  await umstellen([x.einheit], u)
  gleich("Kompendiumsactor traegt die Form des Installers", x.pack.data.prototypeToken.texture.src, ST.platzhalterAdresse(release, "", tok))
  gleich("Register traegt die Form des Installers", u.reg[`full-${k}`], { token: frei(k, tok), topDown: frei(k, top) })
  gleich("Flagge haelt das geschriebene Ziel", holen(x.welt.data, FLAGGE_PFAD)[0].ziel, frei(k, top))
  keinSchluessel("kein Schluesselstueck in den Dokumenten", [x.pack.data, x.welt.data, x.szene.data])
  keinSchluessel("kein Schluesselstueck im Register", u.reg)
  // Die Leseprobe fragt das Tor selbst; die schluesselfreie Form kennt nur
  // die Leinwand, ein fetch darauf kaeme nie am Tor an.
  gleich("Leseprobe fragt die Toradressen mit Schluessel", u.abruf.aufrufe, [tor(k, tok), tor(k, top)])

  const nochmal = await umstellen([x.einheit], umgebung({ trocken: true, register: u.reg }))
  gleich("zweiter Lauf findet nichts mehr zu tun", nochmal.stellen, 0)
  const zurueck = await zurueckstellen(x.einheit.dokumente, u)
  gleich("Rueckweg erkennt das schluesselfreie Ziel", [zurueck.belassen, x.pack.data.prototypeToken.texture.src, u.reg[`full-${k}`].token],
    [0, lokal(k, tok), lokal(k, tok)])
}

// ======================================================= 9 Register
console.log("Register hin und zurueck")
{
  const x = kreatur("reg")
  const reg = { "full-reg": { token: lokal("reg", "reg-1-top.webp"), topDown: lokal("reg", "reg-1-top.webp"), avatar: lokal("reg", "reg-1-avatar.webp") }, "full-anders": { token: "x" } }
  const u = umgebung({ register: reg })
  await umstellen([x.einheit], u)
  gleich("Register token aufs Tor", u.reg["full-reg"].token, frei("reg", "reg-1-top.webp"))
  gleich("Register topDown aufs Tor", u.reg["full-reg"].topDown, frei("reg", "reg-1-top.webp"))
  gleich("Register avatar bleibt", u.reg["full-reg"].avatar, lokal("reg", "reg-1-avatar.webp"))
  gleich("fremder Registereintrag bleibt", u.reg["full-anders"], { token: "x" })
  keinSchluessel("Fortschritt mit Registerwerten ohne Schluessel", u.stand)
  await zurueckstellen(x.einheit.dokumente, u)
  gleich("Register nach Rueckweg wie vorher", u.reg, reg)
}
{
  // Scheitert das Sichern des Fortschritts, darf das Register nicht schon
  // aufs Tor zeigen: sonst gaebe es keinen Rueckweg mehr.
  const x = kreatur("sicher")
  const u = umgebung({ register: { "full-sicher": { token: lokal("sicher", "sicher-1-token.webp"), topDown: null } } })
  u.fortschritt.schreiben = async () => { throw new Error("Attrappe: Fortschritt kaputt") }
  let fehler = null
  try { await umstellen([x.einheit], u) } catch (e) { fehler = e }
  gleich("Fehler beim Sichern wird durchgereicht", Boolean(fehler), true)
  gleich("Register bleibt lokal, wenn der Rueckweg nicht gesichert ist", u.reg["full-sicher"].token, lokal("sicher", "sicher-1-token.webp"))
}
{
  // Waehrend der Leseprobe schreibt ein anderer ins Register: ein neuer
  // Eintrag und eine Neuinstallation desselben Felds. Beides bleibt.
  const x = kreatur("parallel")
  const u = umgebung({ register: {
    "full-parallel": { token: lokal("parallel", "parallel-1-token.webp"), topDown: lokal("parallel", "parallel-1-top.webp") },
  } })
  const basisAbruf = u.abruf
  u.abruf = async (url, opt) => {
    u.reg["neu99"] = { token: "neu" }
    u.reg["full-parallel"].topDown = "von/anderswo.webp"
    return basisAbruf(url, opt)
  }
  u.abruf.aufrufe = basisAbruf.aufrufe
  await umstellen([x.einheit], u)
  gleich("fremder neuer Registereintrag bleibt", u.reg["neu99"], { token: "neu" })
  gleich("parallel geaendertes Feld bleibt", u.reg["full-parallel"].topDown, "von/anderswo.webp")
  gleich("eigenes unveraendertes Feld aufs Tor", u.reg["full-parallel"].token, frei("parallel", "parallel-1-token.webp"))
  gleich("Fortschritt merkt nur das geschriebene Feld", Object.keys(u.stand.register), ["full-parallel|token"])
}
{
  // Dasselbe, aber der fremde Schreiber kommt WAEHREND fortschritt.schreiben
  // (eine Serverrundreise, stre-T-695 Kalt-Review Befund 1). Das Register
  // muss danach frisch gelesen werden, sonst schreibt der Lauf einen Stand
  // zurueck, der den fremden Eintrag nicht kennt.
  const x = kreatur("imtakt")
  const u = umgebung({ register: {
    "full-imtakt": { token: lokal("imtakt", "imtakt-1-token.webp"), topDown: lokal("imtakt", "imtakt-1-top.webp") },
  } })
  const basis = u.fortschritt.schreiben
  let einmal = false
  u.fortschritt.schreiben = async (s) => {
    await basis(s)
    if (einmal || !Object.keys(s.register || {}).length) return
    einmal = true
    u.reg["neu98"] = { token: "neu" }
    u.reg["full-imtakt"].topDown = "von/anderswo.webp"
  }
  await umstellen([x.einheit], u)
  gleich("im Takt: fremder neuer Registereintrag bleibt", u.reg["neu98"], { token: "neu" })
  gleich("im Takt: parallel geaendertes Feld bleibt", u.reg["full-imtakt"].topDown, "von/anderswo.webp")
  gleich("im Takt: eigenes unveraendertes Feld aufs Tor", u.reg["full-imtakt"].token, frei("imtakt", "imtakt-1-token.webp"))
  gleich("im Takt: Fortschritt merkt nur das geschriebene Feld", Object.keys(u.stand.register), ["full-imtakt|token"])
}

console.log("Fehlerpfade am Ende des Laufs")
{
  // Befund 5: am Ende wird IMMER gesichert, auch nach einem Fehler. Drei
  // Kreaturen, die dritte scheitert beim Schreiben; die ersten beiden
  // muessen danach in Fortschritt und Register stehen.
  const ks = ["fa", "fb", "fc"].map((k) => kreatur(k, { mitSzene: false }))
  const reg = Object.fromEntries(ks.map((_, i) => {
    const k = ["fa", "fb", "fc"][i]
    return [`full-${k}`, { token: lokal(k, `${k}-1-token.webp`), topDown: null }]
  }))
  const u = umgebung({ register: reg })
  updates = 0
  wirfBei = 5 // je Kreatur zwei updates (Kompendium, Welt): das fuenfte ist die dritte
  let f = null
  try { await umstellen(ks.map((x) => x.einheit), u) } catch (e) { f = e } finally { wirfBei = 0 }
  gleich("Fehler der dritten Einheit wird durchgereicht", f?.message, "Attrappe: update scheitert")
  gleich("nach dem Fehler gesichert: Fortschritt kennt die ersten beiden", u.stand?.erledigt, ["kreatur:fa", "kreatur:fb"])
  gleich("nach dem Fehler gesichert: Register der ersten beiden aufs Tor", [u.reg["full-fa"].token, u.reg["full-fb"].token], [frei("fa", "fa-1-token.webp"), frei("fb", "fb-1-token.webp")])
  gleich("nach dem Fehler: dritte bleibt lokal", u.reg["full-fc"].token, lokal("fc", "fc-1-token.webp"))
  gleich("nach dem Fehler: Paket zu", u.paketOffen, false)
  gleich("nach dem Fehler: Riegel frei", u.riegelGesetzt, false)
}
{
  // Befund 2: eine Einheit scheitert, danach scheitert auch paket.schliessen.
  // Weitergereicht wird der ERSTE Fehler, und der Riegel ist frei.
  const x = kreatur("schl", { mitSzene: false })
  const u = umgebung()
  u.paket.schliessen = async () => { throw new Error("Attrappe: schliessen scheitert") }
  updates = 0
  wirfBei = 2 // das Kompendium ist geschrieben und das Paket offen
  let f = null
  try { await umstellen([x.einheit], u) } catch (e) { f = e } finally { wirfBei = 0 }
  gleich("schliessen scheitert: der erste Fehler wird weitergereicht", f?.message, "Attrappe: update scheitert")
  gleich("schliessen scheitert: Riegel frei", u.riegelGesetzt, false)
}
{
  // Befund 2, Zwilling: riegel.geben scheitert nach einem Einheitenfehler.
  const x = kreatur("geb", { mitSzene: false })
  const u = umgebung()
  u.riegel.geben = async () => { throw new Error("Attrappe: geben scheitert") }
  updates = 0
  wirfBei = 2
  let f = null
  try { await umstellen([x.einheit], u) } catch (e) { f = e } finally { wirfBei = 0 }
  gleich("geben scheitert: der erste Fehler wird weitergereicht", f?.message, "Attrappe: update scheitert")
}
{
  // Befund 3: im Rueckweg scheitert paket.schliessen. Der Riegel wird
  // trotzdem freigegeben, der Fehler wird weitergereicht.
  const x = kreatur("rschl", { mitSzene: false })
  const u = umgebung()
  await umstellen([x.einheit], u)
  u.paket.schliessen = async () => { throw new Error("Attrappe: schliessen scheitert") }
  let f = null
  try { await zurueckstellen(x.einheit.dokumente, u) } catch (e) { f = e }
  gleich("Rueckweg, schliessen scheitert: Fehler weitergereicht", f?.message, "Attrappe: schliessen scheitert")
  gleich("Rueckweg, schliessen scheitert: Riegel frei", u.riegelGesetzt, false)
}
{
  // Der Spielleiter installiert die Kreatur danach neu: das Register traegt
  // ein anderes Ziel. Der Rueckweg laesst diesen Wert stehen.
  const x = kreatur("neu")
  const u = umgebung({ register: { "full-neu": { token: lokal("neu", "neu-1-token.webp"), topDown: null } } })
  await umstellen([x.einheit], u)
  u.reg["full-neu"].token = tor("neu", "neu-2-token.webp")
  const erg = await zurueckstellen(x.einheit.dokumente, u)
  gleich("geaenderter Registerwert bleibt", u.reg["full-neu"].token, tor("neu", "neu-2-token.webp"))
  gleich("Registerwert als belassen gezaehlt", erg.belassen, 1)
}

// ======================================================= 10 Rueckweg
console.log("Rueckweg nur bei unveraendertem Ziel")
{
  const ks = Array.from({ length: 10 }, (_, i) => kreatur(`r${i}`))
  const u = umgebung()
  await umstellen(ks.map((x) => x.einheit), u)
  // Der Spielleiter aendert danach ein Token von Hand.
  ks[3].szene.data.tokens[0].texture.src = "eigenes/bild.webp"
  // Ohne Planung: nur die Dokumente, Szenen doppelt wie in der echten Welt.
  const erg = await zurueckstellen(ks.flatMap((x) => [...x.einheit.dokumente, x.szene]), u)
  gleich("alle Weltactors wieder lokal", ks.every((x) => x.welt.data.prototypeToken.texture.src.startsWith("beneos_assets/")), true)
  gleich("Kompendium wieder lokal", ks.every((x) => x.pack.data.prototypeToken.texture.src === lokal(x.pack.data._id.slice(1), `${x.pack.data._id.slice(1)}-1-token.webp`)), true)
  gleich("vom SL geaendertes Token bleibt", ks[3].szene.data.tokens[0].texture.src, "eigenes/bild.webp")
  gleich("ein Feld als geaendert gezaehlt", erg.belassen, 1)
  gleich("Flaggen weg", ks.every((x) => !Array.isArray(holen(x.welt.data, FLAGGE_PFAD))), true)
  gleich("Flagge ganz geloescht, kein Stummel am Weltactor", ks.every((x) => ohneRest(x.welt.data)), true)
  gleich("Flagge ganz geloescht, kein Stummel am Kompendiumsactor", ks.every((x) => ohneRest(x.pack.data)), true)
  gleich("Flagge ganz geloescht, kein Stummel an Tokens", ks.every((x) => x.szene.data.tokens.every(ohneRest)), true)
  gleich("Fortschritt leer", u.stand.erledigt.length, 0)
  gleich("Paket nach Rueckweg zu", u.paketOffen, false)
}
{
  // Die Welt zieht nach der Umstellung auf einen anderen Torhost um. Die
  // geschriebene Form traegt keinen Host, der Rueckweg erkennt sie weiter.
  const x = kreatur("host")
  const u = umgebung()
  await umstellen([x.einheit], u)
  torBasis = "https://tor2.beneos.stream"
  try { await zurueckstellen(x.einheit.dokumente, u) } finally { torBasis = TOR }
  gleich("Rueckweg erkennt das Ziel auch unter neuem Host", x.welt.data.prototypeToken.texture.src, lokal("host", "host-1-top.webp"))
}

{
  // Ein Ziel, das als Toradresse stehen bleibt: die Map zeigt auf einen Host,
  // der nicht die Basis dieser Welt ist, darum laesst schluesselfreiAdresse
  // sie stehen. Die Flagge haelt sie maskiert unter der damaligen Basis
  // (ohneSchluessel setzt den Host der Basis). Zieht die Welt danach auf
  // eine andere Basis um, ist die maskierte Form eine andere, und der
  // Rueckweg erkennt das Ziel nur noch am Pfad.
  const ALT = "https://tor-alt.beneos.stream"
  const x = kreatur("pfad")
  x.einheit.map = new Map([...x.einheit.map].map(([l, t]) => [l, t.replace(TOR, ALT)]))
  x.einheit.proben = x.einheit.proben.map((p) => ({ url: p.url.replace(TOR, ALT) }))
  const u = umgebung()
  await umstellen([x.einheit], u)
  gleich("fremder Host: Toradresse bleibt stehen", x.welt.data.prototypeToken.texture.src, tor("pfad", "pfad-1-top.webp").replace(TOR, ALT))
  torBasis = "https://tor2.beneos.stream"
  let erg
  try { erg = await zurueckstellen(x.einheit.dokumente, u) } finally { torBasis = TOR }
  gleich("Rueckweg erkennt eine Toradresse am Pfad, auch unter neuem Host",
    [x.welt.data.prototypeToken.texture.src, erg.belassen], [lokal("pfad", "pfad-1-top.webp"), 0])
}

// ======================================================= 10b Trockenlauf und Lauf, dieselbe Regel
console.log("Trockenlauf und Lauf zaehlen gleich")
{
  const x = kreatur("nach")
  const u = umgebung()
  await umstellen([x.einheit], u)
  // Nach dem Lauf kommt eine Szene mit lokalem Pfad dazu (Sicherung, Import).
  const spaet = new Dok({ _id: "spaet", tokens: [{ _id: "t", texture: { src: lokal("nach", "nach-1-token.webp") } }] }, { embedded: { Token: "tokens" } })
  x.einheit.dokumente.push(spaet)
  const z = await umstellen([x.einheit], umgebung({ trocken: true }))
  const erg = await umstellen([x.einheit], u)
  gleich("Trockenlauf zaehlt die neue Stelle", z.stellen, 1)
  gleich("der Lauf schreibt sie auch", [erg.stellen, spaet.data.tokens[0].texture.src], [1, frei("nach", "nach-1-token.webp")])
  gleich("erledigt ohne Doppel", u.stand.erledigt, ["kreatur:nach"])
}

// ======================================================= 10c Riegel je Durchlauf erneuert
console.log("Riegel wird bei jedem Durchlauf erneuert")
{
  const ks = ["e1", "e2", "e3"].map((k) => kreatur(k))
  const u = umgebung({ abruf: abrufAttrappe(Object.fromEntries(["e1", "e2"].map((k) => [tor(k, `${k}-1-token.webp`), { kopf: { "x-beneos-denied": "1" } }]))) })
  let erneuert = 0
  u.riegel.erneuern = async () => { erneuert++ }
  await umstellen(ks.map((x) => x.einheit), u)
  gleich("dreimal erneuert, auch nach zwei Absagen", erneuert, 3)
}

// ======================================================= 10d Schreibmenge (stre-T-695, W2)
// Eine Welt mit Register, je Kreatur token und topDown. Fortschritt und
// Register werden im Takt geschrieben, nicht je Einheit.
const mitRegister = (namen) => Object.fromEntries(namen.map((k) => [`full-${k}`, { token: lokal(k, `${k}-1-token.webp`), topDown: lokal(k, `${k}-1-top.webp`) }]))
function zaehlend(u) {
  const z = { schreibungen: 0, bytes: 0 }
  const fs = u.fortschritt.schreiben, rs = u.register.schreiben
  u.fortschritt.schreiben = async (s) => { z.schreibungen++; z.bytes += JSON.stringify(s).length; return fs(s) }
  u.register.schreiben = async (r) => { z.schreibungen++; z.bytes += JSON.stringify(r).length; return rs(r) }
  return z
}
console.log("Schreibmenge bei 800 Kreaturen (W2)")
{
  const N = 800
  const namen = Array.from({ length: N }, (_, i) => `v${i}`)
  const ks = namen.map((k) => kreatur(k, { mitSzene: false }))
  const u = umgebung({ register: mitRegister(namen) })
  const z = zaehlend(u)
  const erg = await umstellen(ks.map((x) => x.einheit), u)
  gleich("800 umgestellt", erg.umgestellt, N)
  wahr(`Schreibungen hoechstens 2*ceil(N/25)+2 = ${2 * Math.ceil(N / 25) + 2} (ist ${z.schreibungen})`, z.schreibungen <= 2 * Math.ceil(N / 25) + 2)
  // Vor T-695 bei dieser Welt: 2400 Schreibungen, 258.5 MB (rot vor dem Bau),
  // mit Takt 25: 65 Schreibungen, 7.1 MB. Jeder Takt schreibt den ganzen
  // Stand, darum waechst die Menge weiter etwa mit N^2/50; 30 MB laesst Luft
  // ueber dem Takt 25 und faellt schon bei Takt 5.
  wahr(`Bytes unter 30 MB (ist ${(z.bytes / 1e6).toFixed(1)} MB)`, z.bytes < 30e6)
  gleich("Register vollstaendig aufs Tor", Object.values(u.reg).every((e) => e.token.startsWith("beneos://") && e.topDown.startsWith("beneos://")), true)
  gleich("Fortschritt kennt jedes Registerfeld", Object.keys(u.stand.register).length, 2 * N)
  gleich("Fortschritt kennt jede Einheit", u.stand.erledigt.length, N)
}

console.log("Abbruch mitten in einem Takt (W2)")
{
  const namen = Array.from({ length: 50 }, (_, i) => `m${i}`)
  const ks = namen.map((k) => kreatur(k))
  const reg = mitRegister(namen)
  const ctl = new AbortController()
  const u = umgebung({ signal: ctl.signal, register: reg })
  let n = 0
  u.nachEinheit = () => { if (++n === 30) ctl.abort() }
  const erg = await umstellen(ks.map((x) => x.einheit), u)
  gleich("Abbruch nach 30, mitten im zweiten Takt", [erg.abgebrochen, erg.umgestellt], [true, 30])
  gleich("Fortschritt haelt alle 30", u.stand.erledigt.length, 30)
  gleich("Register der 30 aufs Tor, der Rest lokal",
    namen.map((k) => u.reg[`full-${k}`].token.startsWith("beneos://")), namen.map((_, i) => i < 30))
  gleich("Fortschritt kennt die Registerfelder der 30", Object.keys(u.stand.register).length, 60)
  await zurueckstellen(ks.flatMap((x) => x.einheit.dokumente), u)
  gleich("Rueckweg: Register wie vorher", u.reg, reg)
  gleich("Rueckweg: alle Dokumente lokal", ks.every((x) => x.welt.data.prototypeToken.texture.src.startsWith("beneos_assets/")), true)
}

console.log("Harter Abbruch ohne finally nach Einheit 37, Fortsetzen (W2, orch)")
{
  const N = 50
  const namen = Array.from({ length: N }, (_, i) => `h${i}`)
  const welt = () => namen.map((k) => kreatur(k))

  // Vergleichslauf ohne Abbruch.
  const ref = welt()
  const uRef = umgebung({ register: mitRegister(namen) })
  await umstellen(ref.map((x) => x.einheit), uRef)

  // Lauf 1: die Leseprobe der Einheit 38 (Index 37) kehrt nie zurueck. Der
  // Lauf haengt, sein finally laeuft nie. Gespeichert ist, was bis dahin in
  // Fortschritt, Register und Dokumenten steht.
  const ks = welt()
  const u = umgebung({ register: mitRegister(namen) })
  let haengt
  const angekommen = new Promise((r) => { haengt = r })
  const basis = abrufAttrappe()
  u.abruf = async (url, opt) => {
    if (url.includes("/beneos_ct_h37/")) { haengt(); return new Promise(() => {}) }
    return basis(url, opt)
  }
  umstellen(ks.map((x) => x.einheit), u)
  await angekommen
  gleich("Lauf 1: gesichert ist Takt 25", u.stand?.erledigt?.length, 25)
  gleich("Lauf 1: Einheiten 26 bis 37 an den Dokumenten umgestellt",
    ks.slice(25, 37).every((x) => x.welt.data.prototypeToken.texture.src.startsWith("beneos://")), true)
  gleich("Lauf 1: Register der Einheiten 26 bis 37 noch lokal",
    namen.slice(25, 37).every((k) => u.reg[`full-${k}`].token.startsWith("beneos_assets/")), true)

  // Lauf 2: frische Umgebung auf dem gesicherten Stand.
  const u2 = umgebung({ register: u.reg })
  u2.stand = structuredClone(u.stand)
  await umstellen(ks.map((x) => x.einheit), u2)
  const geprobt = [...new Set(u2.abruf.aufrufe.map((url) => /beneos_ct_(h\d+)\//.exec(url)?.[1]))]
  gleich("Lauf 2: geprobt werden genau die Einheiten 26 bis 50", geprobt, namen.slice(25))
  const flaggen = ks.flatMap((x) => [x.pack.data, x.welt.data, ...x.szene.data.tokens].map((o) => holen(o, FLAGGE_PFAD)))
  gleich("kein doppelter Eintrag in einer Flagge", flaggen.every((f) => Array.isArray(f) && new Set(f.map((e) => e.pfad)).size === f.length), true)
  keinSchluessel("kein Schluesselstueck in Dokumenten, Register und Fortschritt",
    [ks.map((x) => [x.pack.data, x.welt.data, x.szene.data]), u2.reg, u2.stand])
  gleich("Endzustand der Dokumente wie ohne Abbruch",
    ks.map((x) => [x.pack.data, x.welt.data, x.szene.data]), ref.map((x) => [x.pack.data, x.welt.data, x.szene.data]))
  gleich("Register wie ohne Abbruch", u2.reg, uRef.reg)
  gleich("Fortschritt wie ohne Abbruch", u2.stand, uRef.stand)
  await zurueckstellen(ks.flatMap((x) => x.einheit.dokumente), u2)
  gleich("Rueckweg danach: Register lokal", u2.reg, mitRegister(namen))
  gleich("Rueckweg danach: Dokumente lokal",
    ks.every((x) => x.pack.data.prototypeToken.texture.src.startsWith("beneos_assets/") && x.szene.data.tokens.every((t) => t.texture.src.startsWith("beneos_assets/"))), true)
}

// ======================================================= 10e Zaehler (stre-T-695, W3)
console.log("Zaehler zaehlt jede bearbeitete Einheit (W3)")
{
  const fertig = kreatur("schon"), nein = kreatur("nein"), gut = kreatur("gut")
  await umstellen([fertig.einheit], umgebung())
  const u = umgebung({ abruf: abrufAttrappe({ [tor("nein", "nein-1-token.webp")]: { kopf: { "x-beneos-denied": "1" } } }) })
  const gesehen = []
  u.nachEinheit = (e) => gesehen.push(e.id)
  const erg = await umstellen([fertig.einheit, nein.einheit, gut.einheit], u)
  gleich("drei Aufrufe: schon umgestellt, abgewiesen, umgestellt", gesehen, ["kreatur:schon", "kreatur:nein", "kreatur:gut"])
  gleich("umgestellt bleibt 1", erg.umgestellt, 1)

  const off = umgebung({ abruf: abrufAttrappe({ [tor("o9", "o9-1-token.webp")]: { kopf: { "x-beneos-offline": "1" } } }) })
  let n = 0
  off.nachEinheit = () => n++
  await umstellen([kreatur("o9").einheit], off)
  gleich("offline: kein Aufruf", n, 0)
}

// ======================================================= 10b Flagge ohne Rest (stre-T-777)
console.log("Rueckweg loescht die Flagge ganz")
{
  // Foundry 13: kein Operator, geloescht wird mit dem Schluessel "-=".
  const x = kreatur("v13")
  const u = umgebung()
  await umstellen([x.einheit], u)
  const gesehen = []
  const alt = Dok.prototype.update
  Dok.prototype.update = async function (a) { gesehen.push(...Object.keys(a)); return alt.call(this, a) }
  try { await zurueckstellen([...x.einheit.dokumente, x.szene], u) } finally { Dok.prototype.update = alt }
  gleich("Hin und zurueck ohne Rest (v13)", [x.welt.data, x.pack.data, ...x.szene.data.tokens].every(ohneRest), true)
  wahr("v13 loescht mit dem Schluessel -=umstellung", gesehen.includes("flags.beneos-module.-=umstellung"))
}
{
  // Foundry 14: der Operator ForcedDeletion, kein veralteter Schluessel "-=".
  const x = kreatur("v14")
  const u = umgebung()
  await umstellen([x.einheit], u)
  const gesehen = []
  const alt = Dok.prototype.update
  Dok.prototype.update = async function (a) { gesehen.push(a); return alt.call(this, a) }
  const vorher = globalThis.foundry
  globalThis.foundry = { data: { operators: { ForcedDeletion: ForcedDeletionAttrappe } } }
  try { await zurueckstellen([...x.einheit.dokumente, x.szene], u) } finally { Dok.prototype.update = alt; globalThis.foundry = vorher }
  gleich("Hin und zurueck ohne Rest (v14)", [x.welt.data, x.pack.data, ...x.szene.data.tokens].every(ohneRest), true)
  wahr("v14 loescht mit dem Operator am Namensraum", gesehen.some((a) => a["flags.beneos-module.umstellung"] instanceof ForcedDeletionAttrappe))
  gleich("v14 ohne Schluessel -=", gesehen.flatMap(Object.keys).filter((k) => k.includes("-=")), [])
}
{
  // Bestandsstummel aus einem Rueckweg vor stre-T-777: { vorher: null }.
  const stummel = { "beneos-module": { umstellung: { vorher: null } } }
  const actor = new Dok({ _id: "stumm", img: "a.webp", flags: structuredClone(stummel) })
  const sauber = new Dok({ _id: "sauber", img: "b.webp", flags: { "beneos-module": { anderes: 1 } } })
  const szene = new Dok({ _id: "sz", tokens: [{ _id: "t1", texture: { src: "x.webp" }, flags: structuredClone(stummel) }] }, { embedded: { Token: "tokens" } })
  const u = umgebung()
  updates = 0
  const erg = await zurueckstellen([actor, sauber, szene], u)
  gleich("Bestandsstummel am Actor geraeumt", ohneRest(actor.data), true)
  gleich("Bestandsstummel am Token geraeumt", ohneRest(szene.data.tokens[0]), true)
  gleich("Bestandsstummel als aufgeraeumt gezaehlt", erg.aufgeraeumt, 2)
  gleich("Bestandsstummel zaehlen nicht als zurueck", erg.zurueck, 0)
  gleich("Dokument ohne Flagge bekommt kein Update", updates, 2)
  gleich("fremde Flagge bleibt", sauber.data.flags["beneos-module"].anderes, 1)
}

// ======================================================= 11 Riegel
console.log("Zweiter Lauf parallel")
{
  const u = umgebung()
  u.riegelGesetzt = true
  updates = 0
  const erg = await umstellen([kreatur("z").einheit], u)
  gleich("verweigert", erg.verweigert, true)
  gleich("nichts geschrieben", updates, 0)
  gleich("fremder Riegel bleibt stehen", u.riegelGesetzt, true)
}

// ======================================================= 12 Keine Datei angefasst
console.log("Keine Datei angefasst (E1)")
{
  const code = readFileSync(join(hier, "stream-umstellung.mjs"), "utf8")
  gleich("kein upload", /upload/i.test(code), false)
  gleich("kein FilePicker", /FilePicker/.test(code), false)
  gleich("kein delete eines Dokuments", /\.delete\(|deleteEmbeddedDocuments/.test(code), false)
  // Die Leseprobe muss das Tor fragen, nicht den Vorrat des Moduls; der
  // gepatchte fetch antwortet aus dem Vorrat, no-store hilft dort nicht.
  const fenster = readFileSync(join(hier, "stream-umstellung-window.mjs"), "utf8")
  gleich("Fenster probt am Vorrat vorbei", /abruf: \(url, opt\) => abrufAmVorratVorbei\(\)\(url, opt\)/.test(fenster), true)
}

console.log(`\n${gruen} gruen, ${rot} rot`)
process.exit(rot ? 1 : 0)
