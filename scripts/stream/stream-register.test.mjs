/**
 * stream-register.test.mjs
 *
 * Pruefsatz zu stre-T-687: DAS KREATURENREGISTER STEHT SCHLUESSELFREI IN DER
 * WELT.
 *
 *   node scripts/stream/stream-register.test.mjs
 *
 * Rueckgabewert 0 heisst alle Faelle gruen, 1 heisst mindestens einer rot.
 * Jede Probe ist im Sabotagelaeufer bewacht (`tools/stream-sabotagen.mjs`,
 * Satz `register`).
 *
 * WARUM. Beta-Installationen vom 05.11. bis 15.11.2026, also vor stre-T-102,
 * schrieben in `beneos-json-tokenconfig` je Kreatur `token` und `topDown` als
 * Toradresse mit Schluessel. Seit T-102 schreibt der Installer die
 * schluesselfreie Form. `registerUmstellen` zieht den Altbestand nach.
 *
 * DIE FAELLE (Plan stre-T-687, Abschnitt 4):
 *   Z1  Toradresse in token und topDown wird schluesselfrei, Speicher und
 *       Einstellung gleich, das Speicherobjekt wird nicht ersetzt
 *   Z2  Register ohne Toradresse bleibt zeichengleich, kein Schreiben
 *   Z3  ohne Schluessel und ohne Spielleitung kein Schreiben
 *   Z4  ein zweiter Lauf schreibt nichts
 *   Z5  fremder Host und avatar bleiben stehen und zaehlen als Rest
 *   Z6  ein Wert, der sich zwischen Zaehlen und Schreiben aendert, bleibt
 *   Z7  kein Schluessel in einer Konsolenzeile oder im Bericht, auch im Fehlerfall
 *   Z8  die Leseseite macht daraus die Toradresse mit dem Schluessel von heute
 *   Z10 ein zweiter Client schreibt das alte Register zurueck; der naechste
 *       Start heilt es (Review B4: keine Weltmarke)
 *   Z11 ein Eintrag, den der Installer waehrend des Schreibens anlegt, bleibt
 *   Z12 der Eintrag eines zweiten GM, der nach dem Laden dieses Clients
 *       installiert hat, bleibt in der Einstellung (Kalt-Review RG-24, W1)
 * Z9, die Folge im echten Weltstart, steht in stream-einbau.test.mjs.
 */
import { installiereFoundry, pruefstand } from "../../tools/lib/foundry-attrappe.mjs"

const settings = await import("./stream-settings.mjs")
const { SETTING, assetUrl, platzhalterAdresse, leinwandAdresse, KREATUR_PRAEFIX, MODULE_ID } = settings

const GATE = "https://stream.beneos-battlemaps.com"
const SCHLUESSEL = "pk_pruefsatz_register_heute"
const SCHLUESSEL_ALT = "pk_pruefsatz_register_frueher"
const REGISTER = "beneos-json-tokenconfig"
let schluessel = SCHLUESSEL

const einstellungen = {
  get [SETTING.key]() { return schluessel },
  [SETTING.base]: GATE,
  [SETTING.mode]: true,
  [SETTING.nachzugRiegel]: "",
  [REGISTER]: "",
}
installiereFoundry({ einstellungen })

let registerUmstellen = null
try {
  ({ registerUmstellen } = await import("./stream-register.mjs"))
} catch (_e) {
  registerUmstellen = null
}

const t = pruefstand("stre-T-687: Kreaturenregister schluesselfrei")

const json = (x) => JSON.stringify(x)
const REL = (k) => `${KREATUR_PRAEFIX}${k}`
const MIT = (k, datei) => assetUrl(REL(k), "", datei)
const FREI = (k, datei) => platzhalterAdresse(REL(k), "", datei)
const MIT_ALT = (k, datei) => { schluessel = SCHLUESSEL_ALT; try { return assetUrl(REL(k), "", datei) } finally { schluessel = SCHLUESSEL } }
const FREMD = "https://fremd.example/c/pk_fremder_schluessel_xyz/beneos_ct_x/x.webp"
const LOKAL = "beneos_assets/cloud/tokens/troll_ironhead_1/troll_ironhead_1-token.webp"

t.abschnitt("Gegenproben der Vorbedingung")
t.gleich("die Toradresse traegt den Schluessel", MIT("troll_ironhead_1", "a-token.webp").includes(SCHLUESSEL), true)
t.gleich("die alte Toradresse traegt den alten Schluessel", MIT_ALT("troll_ironhead_1", "a-token.webp").includes(SCHLUESSEL_ALT), true)
t.gleich("die schluesselfreie Form beginnt mit beneos://", FREI("troll_ironhead_1", "a-token.webp").startsWith("beneos://"), true)

/** Konsolenzeilen eines Laufs mitschneiden. */
async function mitschnitt(fn) {
  const zeilen = []
  const alt = { log: console.log, warn: console.warn, error: console.error }
  console.log = (...a) => zeilen.push(a.map(String).join(" "))
  console.warn = (...a) => zeilen.push(a.map(String).join(" "))
  console.error = (...a) => zeilen.push(a.map(String).join(" "))
  try { return { wert: await fn(), zeilen } } finally { Object.assign(console, alt) }
}

/** Ein Register wie auf 30003: zwei Kreaturen mit Toradresse, eine lokal, eine schon frei. */
function altRegister() {
  return {
    "goblin_pack_1_shrublurker_1": {
      actorName: "Shrublurker", avatar: LOKAL,
      token: MIT_ALT("goblin_pack_1_shrublurker_1", "g1-token.webp"),
      topDown: MIT_ALT("goblin_pack_1_shrublurker_1", "g1-top.webp"),
    },
    "troll_ironhead_1": {
      actorName: "Ironhead", avatar: LOKAL,
      token: MIT("troll_ironhead_1", "t1-token.webp"),
      topDown: null,
    },
    "lokal_1": { actorName: "Lokal", avatar: LOKAL, token: LOKAL, topDown: LOKAL },
    "frei_1": { actorName: "Frei", avatar: LOKAL, token: FREI("frei_1", "f-token.webp"), topDown: FREI("frei_1", "f-top.webp") },
  }
}
function sauberRegister() {
  const r = altRegister()
  delete r.goblin_pack_1_shrublurker_1
  delete r.troll_ironhead_1
  return r
}

/**
 * Der Speicher liegt wie in der Produktion unter game.beneos.BeneosUtility.
 * globalThis.BeneosUtility setzt das Modul nie (stream-settings.mjs), also
 * setzt ihn die Attrappe auch nicht (Kalt-Review RG-24, W3).
 */
function speicherSetzen(beneosTokens) {
  delete globalThis.BeneosUtility
  globalThis.game.beneos = { ...(globalThis.game.beneos ?? {}), BeneosUtility: { beneosTokens } }
  return globalThis.game.beneos.BeneosUtility
}
function speicher() { return globalThis.game.beneos?.BeneosUtility }
function speicherEntfernen() {
  delete globalThis.BeneosUtility
  if (globalThis.game.beneos) delete globalThis.game.beneos.BeneosUtility
}

/** Der Weltstart: die Einstellung wie Foundry speichert, der Speicher wie loadJsonSetting ihn baut. */
function welt(register) {
  einstellungen[REGISTER] = JSON.stringify(register)
  einstellungen[SETTING.nachzugRiegel] = ""
  return speicherSetzen(JSON.parse(einstellungen[REGISTER]))
}

/** Zaehlt die Schreibzugriffe auf das Register. */
function schreibzaehler() {
  const alt = globalThis.game.settings.set
  const zaehler = { n: 0, loesen() { globalThis.game.settings.set = alt } }
  globalThis.game.settings.set = async (m, n, w) => { if (n === REGISTER) zaehler.n++; return alt.call(globalThis.game.settings, m, n, w) }
  return zaehler
}

t.abschnitt("registerUmstellen")
t.gleich("die Funktion ist exportiert", typeof registerUmstellen, "function")

if (typeof registerUmstellen === "function") {
  {
    const bu = welt(altRegister())
    const vorher = bu.beneosTokens
    const z = schreibzaehler()
    const { wert: b, zeilen } = await mitschnitt(() => registerUmstellen())
    z.loesen()
    const neu = JSON.parse(einstellungen[REGISTER])
    t.gleich("Z1: token mit altem Schluessel wird schluesselfrei",
      neu.goblin_pack_1_shrublurker_1.token, FREI("goblin_pack_1_shrublurker_1", "g1-token.webp"))
    t.gleich("Z1: topDown wird schluesselfrei",
      neu.goblin_pack_1_shrublurker_1.topDown, FREI("goblin_pack_1_shrublurker_1", "g1-top.webp"))
    t.gleich("Z1: token mit heutigem Schluessel wird schluesselfrei", neu.troll_ironhead_1.token, FREI("troll_ironhead_1", "t1-token.webp"))
    t.gleich("Z1: topDown null bleibt null", neu.troll_ironhead_1.topDown, null)
    t.gleich("Z1: die Einstellung traegt keinen Schluessel mehr",
      einstellungen[REGISTER].includes(SCHLUESSEL) || einstellungen[REGISTER].includes(SCHLUESSEL_ALT), false)
    t.gleich("Z1: Speicher und Einstellung sind gleich", json(bu.beneosTokens), einstellungen[REGISTER])
    t.gleich("Z1: das Speicherobjekt ist dasselbe, nicht ersetzt", bu.beneosTokens === vorher, true)
    t.gleich("Z1: genau ein Schreibzugriff auf das Register", z.n, 1)
    t.gleich("Z1: der Bericht zaehlt drei Felder", `${b.felder}|${b.fehler}|${b.grund}`, "3|0|gelaufen")
    const ohneZiel = (e) => json({ ...e, token: 0, topDown: 0 })
    t.gleich("Z1: uebrige Felder des Goblin-Eintrags bleiben",
      ohneZiel(neu.goblin_pack_1_shrublurker_1), ohneZiel(altRegister().goblin_pack_1_shrublurker_1))
    t.gleich("Z1: uebrige Felder des Troll-Eintrags bleiben",
      ohneZiel(neu.troll_ironhead_1), ohneZiel(altRegister().troll_ironhead_1))
    t.gleich("Z1: lokale und freie Eintraege bleiben",
      json([neu.lokal_1, neu.frei_1]), json([altRegister().lokal_1, altRegister().frei_1]))
    t.gleich("Z1: der Riegel ist danach wieder frei", einstellungen[SETTING.nachzugRiegel], "")
    t.gleich("Z7: keine Zeile nennt einen Schluessel",
      zeilen.some((z) => z.includes(SCHLUESSEL) || z.includes(SCHLUESSEL_ALT) || z.includes("pk_")), false)
    t.gleich("Z7: die Zaehlzeile steht da", zeilen.filter((z) => z.includes("Register:")).length, 1)
    t.gleich("Z7: der Bericht nennt keinen Schluessel", json(b).includes("pk_"), false)
    t.gleich("Z8: die Leseseite macht daraus die Toradresse mit dem Schluessel von heute",
      leinwandAdresse(neu.goblin_pack_1_shrublurker_1.token), MIT("goblin_pack_1_shrublurker_1", "g1-token.webp"))

    // Z4: derselbe Speicher, zweiter Lauf
    const z2 = schreibzaehler()
    const { wert: c } = await mitschnitt(() => registerUmstellen())
    z2.loesen()
    t.gleich("Z4: der zweite Lauf schreibt nichts", `${z2.n}|${c.felder}`, "0|0")
  }
  {
    const register = sauberRegister()
    const bu = welt(register)
    const text = einstellungen[REGISTER]
    const z = schreibzaehler()
    const { wert: b } = await mitschnitt(() => registerUmstellen())
    z.loesen()
    t.gleich("Z2: ohne Toradresse kein Schreibzugriff", z.n, 0)
    t.gleich("Z2: die Einstellung bleibt zeichengleich", einstellungen[REGISTER], text)
    t.gleich("Z2: der Speicher bleibt gleich", json(bu.beneosTokens), json(register))
    t.gleich("Z2: der Bericht zaehlt null Felder", `${b.felder}|${b.grund}`, "0|gelaufen")
  }
  {
    welt(altRegister())
    const text = einstellungen[REGISTER]
    schluessel = ""
    const z = schreibzaehler()
    const { wert: b } = await mitschnitt(() => registerUmstellen())
    z.loesen()
    schluessel = SCHLUESSEL
    t.gleich("Z3: ohne Schluessel kein Schreiben", `${z.n}|${einstellungen[REGISTER] === text}|${b.grund}`, "0|true|ohne schluessel")
    t.gleich("Z3: ohne Schluessel bleibt der Speicher", json(speicher().beneosTokens), text)
  }
  {
    welt(altRegister())
    const text = einstellungen[REGISTER]
    globalThis.game.user.isGM = false
    const z = schreibzaehler()
    const { wert: b } = await mitschnitt(() => registerUmstellen())
    z.loesen()
    globalThis.game.user.isGM = true
    t.gleich("Z3: ohne Spielleitung kein Schreiben", `${z.n}|${einstellungen[REGISTER] === text}|${b.grund}`, "0|true|kein gm")
  }
  {
    const r = altRegister()
    r.fremd_1 = { actorName: "Fremd", avatar: MIT("fremd_1", "avatar.webp"), token: FREMD, topDown: FREMD }
    const bu = welt(r)
    const { wert: b } = await mitschnitt(() => registerUmstellen())
    t.gleich("Z5: ein fremder Host bleibt stehen", `${bu.beneosTokens.fremd_1.token === FREMD}|${bu.beneosTokens.fremd_1.topDown === FREMD}`, "true|true")
    t.gleich("Z5: avatar bleibt stehen, auch als Toradresse", bu.beneosTokens.fremd_1.avatar, MIT("fremd_1", "avatar.webp"))
    t.gleich("Z5: Reste werden gezaehlt, die Felder trotzdem geschrieben", `${b.rest}|${b.felder}`, "3|3")
  }
  {
    welt(altRegister())
    const text = einstellungen[REGISTER]
    const z = schreibzaehler()
    const { wert: b } = await mitschnitt(() => registerUmstellen({ trocken: true }))
    z.loesen()
    t.gleich("trocken: zaehlt und schreibt nichts", `${b.felder}|${b.trocken}|${z.n}|${einstellungen[REGISTER] === text}`, "3|true|0|true")
  }
  {
    // Z6: zwischen Zaehlen und Schreiben setzt der Installer einen Wert neu.
    const bu = welt(altRegister())
    const neuInstalliert = FREI("troll_ironhead_1", "t1-neu-token.webp")
    const alt = globalThis.game.settings.set
    globalThis.game.settings.set = async (m, n, w) => {
      if (n === SETTING.nachzugRiegel && w) bu.beneosTokens.troll_ironhead_1.token = neuInstalliert
      return alt.call(globalThis.game.settings, m, n, w)
    }
    const { wert: b } = await mitschnitt(() => registerUmstellen())
    globalThis.game.settings.set = alt
    t.gleich("Z6: der zwischendurch gesetzte Wert bleibt", bu.beneosTokens.troll_ironhead_1.token, neuInstalliert)
    t.gleich("Z6: die uebrigen Felder werden geschrieben",
      `${b.felder}|${bu.beneosTokens.goblin_pack_1_shrublurker_1.token === FREI("goblin_pack_1_shrublurker_1", "g1-token.webp")}`, "2|true")
  }
  {
    // Z11: waehrend das Register geschrieben wird, legt der Installer einen Eintrag an.
    const bu = welt(altRegister())
    const vorher = bu.beneosTokens
    const alt = globalThis.game.settings.set
    globalThis.game.settings.set = async (m, n, w) => {
      const r = await alt.call(globalThis.game.settings, m, n, w)
      if (n === REGISTER) speicher().beneosTokens.neu_1 = { actorName: "Neu", token: FREI("neu_1", "n.webp") }
      return r
    }
    await mitschnitt(() => registerUmstellen())
    globalThis.game.settings.set = alt
    t.gleich("Z11: der waehrend des Schreibens angelegte Eintrag bleibt im Speicher", bu.beneosTokens.neu_1?.actorName ?? "fehlt", "Neu")
    t.gleich("Z11: der Speicher ist dasselbe Objekt", bu.beneosTokens === vorher, true)
  }
  {
    // Z12: ein zweiter GM installiert, nachdem dieser Client geladen hat. Die
    // Einstellung waechst um seinen Eintrag, der Speicher hier kennt ihn nicht
    // (Kalt-Review RG-24, W1).
    const bu = welt(altRegister())
    const vorher = bu.beneosTokens
    const vonB = JSON.parse(einstellungen[REGISTER])
    vonB.vonB_1 = { actorName: "VonB", avatar: LOKAL, token: MIT("vonB_1", "b-token.webp"), topDown: FREI("vonB_1", "b-top.webp") }
    einstellungen[REGISTER] = JSON.stringify(vonB)
    const { wert: b } = await mitschnitt(() => registerUmstellen())
    const neu = JSON.parse(einstellungen[REGISTER])
    t.gleich("Z12: der Eintrag des zweiten GM bleibt in der Einstellung", neu.vonB_1?.actorName ?? "fehlt", "VonB")
    t.gleich("Z12: sein token steht schluesselfrei", neu.vonB_1?.token, FREI("vonB_1", "b-token.webp"))
    t.gleich("Z12: sein topDown bleibt wie er war", neu.vonB_1?.topDown, FREI("vonB_1", "b-top.webp"))
    t.gleich("Z12: die Einstellung traegt keinen Schluessel", einstellungen[REGISTER].includes("pk_"), false)
    t.gleich("Z12: der Speicher kennt den Eintrag jetzt auch, als dasselbe Objekt",
      `${bu.beneosTokens === vorher}|${bu.beneosTokens.vonB_1?.actorName}`, "true|VonB")
    t.gleich("Z12: Speicher und Einstellung sind gleich", json(bu.beneosTokens), einstellungen[REGISTER])
    t.gleich("Z12: der Bericht zaehlt nur die eigenen Felder", `${b.felder}|${b.fehler}`, "3|0")
  }
  {
    // Z10: ein zweiter Client mit altem Speicher schreibt nach dem Lauf alles zurueck.
    welt(altRegister())
    await mitschnitt(() => registerUmstellen())
    einstellungen[REGISTER] = JSON.stringify(altRegister())
    // naechster Start: loadJsonSetting baut den Speicher aus der Einstellung
    speicherSetzen(JSON.parse(einstellungen[REGISTER]))
    const { wert: b } = await mitschnitt(() => registerUmstellen())
    t.gleich("Z10: der naechste Start findet das Zurueckgeschriebene und heilt es",
      `${b.felder}|${einstellungen[REGISTER].includes("pk_")}`, "3|false")
  }
  {
    // Kein Speicher (BeneosUtility fehlt): die Einstellung wird gelesen und geschrieben.
    welt(altRegister())
    speicherEntfernen()
    const { wert: b } = await mitschnitt(() => registerUmstellen())
    t.gleich("ohne Speicher: die Einstellung wird schluesselfrei", `${b.felder}|${einstellungen[REGISTER].includes("pk_")}`, "3|false")
  }
  {
    welt(altRegister())
    const text = einstellungen[REGISTER]
    const fremd = `fremd|${Date.now()}|x`
    einstellungen[SETTING.nachzugRiegel] = fremd
    const z = schreibzaehler()
    const { wert: b } = await mitschnitt(() => registerUmstellen())
    z.loesen()
    t.gleich("Riegel besetzt: nichts geschrieben, Grund riegel", `${z.n}|${einstellungen[REGISTER] === text}|${b.grund}`, "0|true|riegel")
    t.gleich("Riegel besetzt: die fremde Riegelmarke bleibt", einstellungen[SETTING.nachzugRiegel], fremd)
    einstellungen[SETTING.nachzugRiegel] = ""
  }
  {
    // Z7 im Fehlerfall: das Schreiben wirft mit einer Adresse im Text.
    welt(altRegister())
    const alt = globalThis.game.settings.set
    globalThis.game.settings.set = async (m, n, w) => {
      if (n === REGISTER) throw new Error(`abgelehnt ${MIT("troll_ironhead_1", "t1-token.webp")}`)
      return alt.call(globalThis.game.settings, m, n, w)
    }
    const { wert: b, zeilen } = await mitschnitt(() => registerUmstellen())
    globalThis.game.settings.set = alt
    t.gleich("Z7 Fehler: gezaehlt, ohne Felder", `${b.fehler}|${b.felder}`, "1|0")
    t.gleich("Z7 Fehler: keine Zeile nennt einen Schluessel", zeilen.some((z) => z.includes("pk_")), false)
    t.gleich("Z7 Fehler: der Riegel ist wieder frei", einstellungen[SETTING.nachzugRiegel], "")
  }
  {
    // Ein kaputtes Register: nichts geschrieben, ein Fehler, keine Ausnahme.
    einstellungen[REGISTER] = "{kaputt"
    speicherEntfernen()
    const z = schreibzaehler()
    const { wert: b } = await mitschnitt(() => registerUmstellen())
    z.loesen()
    t.gleich("kaputtes Register: nichts geschrieben", `${z.n}|${b.felder}|${b.grund}`, "0|0|kein register")
  }
}

t.ende()
