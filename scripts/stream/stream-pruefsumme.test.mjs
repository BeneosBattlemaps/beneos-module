/**
 * Pruefsatz fuer die Pruefsumme im Gemeinschaftsvorrat (stre-T-174).
 *
 * Beim Weltstart ist kein Manifest geladen, die Pruefsumme einer geteilten
 * Datei also unbekannt. Bis stre-T-174 hielt `verwaisteLoesen` deshalb bei
 * Schalter AN jede gehaltene geteilte Datei, deren NAME eine Deckung traegt,
 * auch wenn ihre Pruefsumme fremd war (Kalt-Review stre-T-081, Befund 2).
 *
 * Seit stre-T-174 schreibt der Gemeinschaftsvorrat die Pruefsumme mit, und ein
 * Eintrag mit Pruefsumme deckt genau seine Datei. Die Namensregel bleibt nur
 * fuer Alteintraege ohne Pruefsumme, damit kein Kunde Bestand verliert.
 *
 * Die Zwei-Werte-Probe:
 *   - gleicher Name, fremde Pruefsumme: wird geloest;
 *   - gleiche Pruefsumme: bleibt.
 *
 *   node scripts/stream/stream-pruefsumme.test.mjs
 */
import { createHash } from "node:crypto"
import { pruefstand, installiereFoundry, netz } from "../../tools/lib/foundry-attrappe.mjs"

const { gleich, abschnitt, ende } = pruefstand("stream-pruefsumme, Pruefsumme im Gemeinschaftsvorrat")

const BASIS = "https://gate.beneos.stream"
const SCHLUESSEL = "k-attrappe-0001"
const { einstellungen } = installiereFoundry({
  einstellungen: {
    "beneos-stream-mode": true,
    "beneos-stream-key": SCHLUESSEL,
    "beneos-stream-base": BASIS,
    "beneos-stream-offline-held": {},
    "beneos-stream-offline-shared": {},
  },
})

// Ein Cache Storage im Speicher, wie in stream-zusage.test.mjs.
{
  const ablage = new Map()
  const schl = (anfrage, ohneSuche) => {
    const u = new URL(typeof anfrage === "string" ? anfrage : anfrage.url)
    if (ohneSuche) u.search = ""
    return u.href
  }
  const store = {
    async match(anfrage, opt) {
      const k = schl(anfrage, opt?.ignoreSearch)
      for (const [s, r] of ablage) if (schl(s, opt?.ignoreSearch) === k) return r.clone()
      return undefined
    },
    async put(anfrage, antwort) { ablage.set(schl(anfrage, false), antwort.clone()) },
    async delete(anfrage, opt) {
      const k = schl(anfrage, opt?.ignoreSearch)
      let weg = false
      for (const s of [...ablage.keys()]) if (schl(s, opt?.ignoreSearch) === k) { ablage.delete(s); weg = true }
      return weg
    },
    async keys() { return [...ablage.keys()].map((s) => new Request(s)) },
  }
  globalThis.caches = { async open() { return store }, async delete() { ablage.clear(); return true } }
}

const f = await import("./stream-fetch.mjs")
const { karteZusagen } = await import("./stream-offline.mjs")

const SHA_A = "a".repeat(64)
const SHA_B = "b".repeat(64)
const SHA_C = "c".repeat(64)
const URSPRUNG = "https://beneos-stream.invalid"
const geteilterSchluessel = (sha, name) => `${URSPRUNG}/a/shared/${sha}/${name}`
const KENNUNG = "beneos_bm_0113|4k|map_assets/kompass.webp"
const gehalten = (schluessel) => ({ url: schluessel, schluessel, bytes: 1 })
const namen = (liste) => JSON.stringify(liste.map((g) => g.schluessel))

/*
 * DIE DECKUNG KOMMT AUS DER GESPEICHERTEN FORM des Gemeinschaftsvorrats, wie
 * `liesGeteilt` ihn liefert: Adresse oder Kennung auf Eintrag. Fehlt
 * `deckungDesVorrats` (Stand vor stre-T-174), nimmt die Probe den alten Weg
 * von `verwaisteLoesen` und `geteilteLuecken`: nur die Schluessel des Vorrats.
 * So bekommt der alte Code dieselben Daten, und rot heisst: er hat sie falsch
 * behandelt, nicht: er kannte die Eingabeform nicht.
 */
const deckung = (vorrat) => typeof f.deckungDesVorrats === "function"
  ? f.deckungDesVorrats(vorrat) : Object.keys(vorrat)
const frage = (url, e) => typeof f.deckungDesVorrats === "function"
  ? f.deckungDesVorrats({ [url]: e })[0] : url
const mitSumme = (sha) => ({ bytes: 1, karten: ["beneos_bm_0113|4k|k1"], sha })
const ohneSumme = { bytes: 1, karten: ["beneos_bm_0113|4k|k1"] }

abschnitt("Teil 1: Schalter AN, Weltstart ohne Manifest")
{
  const an = { an: true }
  const fremd = gehalten(geteilterSchluessel(SHA_B, "kompass.webp"))
  const eigen = gehalten(geteilterSchluessel(SHA_A, "kompass.webp"))
  gleich("gleicher Name, fremde Pruefsumme: wird geloest",
    namen(f.ohneDeckung([fremd], deckung({ [KENNUNG]: mitSumme(SHA_A) }), an)), namen([fremd]))
  gleich("gleiche Pruefsumme: bleibt",
    namen(f.ohneDeckung([eigen], deckung({ [KENNUNG]: mitSumme(SHA_A) }), an)), "[]")
  gleich("Alteintrag ohne Pruefsumme, gleicher Name: bleibt wie vorher",
    namen(f.ohneDeckung([fremd], deckung({ [KENNUNG]: ohneSumme }), an)), "[]")
  gleich("Eintrag mit unbrauchbarer Pruefsumme gilt als Alteintrag: bleibt",
    namen(f.ohneDeckung([fremd], deckung({ [KENNUNG]: mitSumme("kaputt") }), an)), "[]")
  const MAP = `${BASIS}/a/${SCHLUESSEL}/beneos_bm_0113/4k/map_assets/kompass.webp`
  gleich("Adresse mit Pruefsumme: fremde Pruefsumme wird geloest",
    namen(f.ohneDeckung([fremd], deckung({ [MAP]: mitSumme(SHA_A) }), an)), namen([fremd]))
  const kartenform = gehalten(f.vorratsSchluessel(MAP))
  gleich("Datei unter dem Kartenschluessel aus der AUS-Zeit: bleibt",
    namen(f.ohneDeckung([kartenform], deckung({ [KENNUNG]: mitSumme(SHA_A) }), an)), "[]")

  const nurFremd = f.gehaltenePruefung([fremd], an)
  const nurEigen = f.gehaltenePruefung([eigen], an)
  gleich("geteilteLuecken, mit Pruefsumme und nur fremd gehalten: fehlt", nurFremd(frage(KENNUNG, mitSumme(SHA_A))), false)
  gleich("geteilteLuecken, mit Pruefsumme und eigen gehalten: gehalten", nurEigen(frage(KENNUNG, mitSumme(SHA_A))), true)
  gleich("geteilteLuecken, Alteintrag ohne Pruefsumme: unklar wie vorher", nurFremd(frage(KENNUNG, ohneSumme)), "unklar")
}

abschnitt("Teil 2: Schalter AUS, unveraendert")
{
  const aus = { an: false }
  const MAP = `${BASIS}/a/${SCHLUESSEL}/beneos_bm_0113/4k/map_assets/kompass.webp`
  const kartenform = gehalten(f.vorratsSchluessel(MAP))
  const geteilt = gehalten(geteilterSchluessel(SHA_A, "kompass.webp"))
  for (const [name, g] of [["Kartenschluessel", kartenform], ["geteilter Schluessel", geteilt]]) {
    gleich(`AUS, ${name}: mit Pruefsumme wie ohne`,
      namen(f.ohneDeckung([g], deckung({ [KENNUNG]: mitSumme(SHA_A) }), aus)),
      namen(f.ohneDeckung([g], [KENNUNG], aus)))
    gleich(`AUS, ${name}: geteilteLuecken mit Pruefsumme wie ohne`,
      f.gehaltenePruefung([g], aus)(frage(KENNUNG, mitSumme(SHA_A))),
      f.gehaltenePruefung([g], aus)(KENNUNG))
  }
}

abschnitt("Teil 3: der Gemeinschaftsvorrat schreibt die Pruefsumme mit")
{
  const ZUSAGE = `${BASIS}/offline/${SCHLUESSEL}/beneos_bm_0113/4k/k1`
  const MAP_A = `${BASIS}/a/${SCHLUESSEL}/beneos_bm_0113/4k/map_assets/kompass.webp`
  const MAP_U = `${BASIS}/a/${SCHLUESSEL}/beneos_bm_0113/4k/map_assets/unbekannt.webp`
  const MAP_C = `${BASIS}/a/${SCHLUESSEL}/beneos_bm_0113/4k/map_assets/alt.webp`
  // Die echte Pruefsumme des Rumpfs "bild": unter dem geteilten Schluessel legt
  // `toStore` nur passende Bytes ab (Nachtrag stre-T-056).
  const SHA_BILD = createHash("sha256").update("bild").digest("hex")
  f.merkePruefsummen([[MAP_A, SHA_BILD]])
  // Ein Alteintrag mit Pruefsumme, die diese Sitzung nicht kennt, und einer mit kaputter.
  einstellungen["beneos-stream-offline-shared"] = {
    "beneos_bm_0113|4k|map_assets/alt.webp": { bytes: 3, karten: ["x|y|z"], sha: SHA_C },
    "beneos_bm_0113|4k|map_assets/unbekannt.webp": { bytes: 3, karten: ["x|y|z"], sha: "kaputt" },
  }
  netz((adresse) => {
    if (adresse === ZUSAGE || adresse === `${ZUSAGE}/release`) return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json" } })
    if (adresse.startsWith(`${BASIS}/a/`)) return new Response("bild", { status: 200, headers: { "content-type": "image/webp" } })
    return undefined
  })
  let r
  try {
    r = await karteZusagen({
      release: "beneos_bm_0113", variant: "4k", karte: "k1", name: "Probe",
      urls: [`${BASIS}/a/${SCHLUESSEL}/beneos_bm_0113/4k/k1.webp`], bytes: 10,
      geteilt: [{ url: MAP_A, bytes: 4 }, { url: MAP_U, bytes: 4 }, { url: MAP_C, bytes: 4 }],
    })
  } catch (e) { r = { wurf: String(e?.message || e) } }
  gleich("Vorbedingung: die Zusage gelingt", r?.ok, true)
  const vorrat = einstellungen["beneos-stream-offline-shared"] || {}
  gleich("bekannte Pruefsumme wird mitgeschrieben", vorrat["beneos_bm_0113|4k|map_assets/kompass.webp"]?.sha, SHA_BILD)
  gleich("eine vorhandene Pruefsumme bleibt, wenn die Sitzung keine kennt", vorrat["beneos_bm_0113|4k|map_assets/alt.webp"]?.sha, SHA_C)
  gleich("eine kaputte Pruefsumme wird nicht geschrieben", "sha" in (vorrat["beneos_bm_0113|4k|map_assets/unbekannt.webp"] || {}), false)
  gleich("der Schluessel des Eintrags bleibt die Kennung", Object.keys(vorrat).sort().join(" "),
    ["beneos_bm_0113|4k|map_assets/alt.webp", "beneos_bm_0113|4k|map_assets/kompass.webp", "beneos_bm_0113|4k|map_assets/unbekannt.webp"].join(" "))
}

/*
 * Teil 3b, DIE ANSCHLUESSE AM WELTSTART, am Verhalten statt am Quelltext
 * (stre-T-208). `verwaisteLoesen` und `geteilteLuecken` laufen hier mit dem
 * Speicher der Attrappe und den Einstellungen, wie der Weltstart sie ruft.
 */
abschnitt("Teil 3b: Weltstart-Abgleich am Speicher")
{
  const { verwaisteLoesen, geteilteLuecken } = await import("./stream-offline.mjs")
  const store = await caches.open("x")
  await caches.delete()
  const gehaltenImSpeicher = async (schluessel) => {
    const r = await store.match(schluessel)
    return Boolean(r?.headers.get("x-beneos-keep"))
  }
  const lege = (schluessel) => store.put(schluessel, new Response("bild", {
    status: 200, headers: { "x-beneos-keep": "1", "content-type": "image/webp", "content-length": "4" } }))

  const KARTE_V = `${BASIS}/a/${SCHLUESSEL}/beneos_bm_0120/4k/karte.webp`
  const VERWAIST = f.vorratsSchluessel(KARTE_V)
  const ZUGESAGT_V = `${BASIS}/a/${SCHLUESSEL}/beneos_bm_0121/4k/karte.webp`
  const ZUGESAGT = f.vorratsSchluessel(ZUGESAGT_V)
  const OHNE_TRAEGER = geteilterSchluessel("d".repeat(64), "ohne.webp")
  await lege(VERWAIST)
  await lege(ZUGESAGT)
  await lege(OHNE_TRAEGER)
  einstellungen["beneos-stream-offline-held"] = {
    "beneos_bm_0121|4k|z": { release: "beneos_bm_0121", variant: "4k", karte: "z", dateien: ["karte.webp"], bytes: 4 },
  }
  einstellungen["beneos-stream-offline-shared"] = {}
  let r
  try { r = await verwaisteLoesen() } catch (e) { r = { wurf: String(e?.message || e) } }
  gleich("verwaisteLoesen: zwei Dateien ohne Zusage werden geloest", r?.geloest, 2)
  gleich("verwaisteLoesen: die Kartendatei ohne Zusage ist nicht mehr gehalten", await gehaltenImSpeicher(VERWAIST), false)
  gleich("verwaisteLoesen: die geteilte Datei ohne Traeger ist nicht mehr gehalten", await gehaltenImSpeicher(OHNE_TRAEGER), false)
  gleich("verwaisteLoesen Gegenwert: die zugesagte Kartendatei bleibt gehalten", await gehaltenImSpeicher(ZUGESAGT), true)

  await caches.delete()
  const DA_V = `${BASIS}/a/${SCHLUESSEL}/beneos_bm_0122/4k/map_assets/da.webp`
  await lege(f.vorratsSchluessel(DA_V))
  einstellungen["beneos-stream-offline-shared"] = {
    "beneos_bm_0122|4k|map_assets/da.webp": { bytes: 4, karten: ["x|y|z"], fehlt: true },
    "beneos_bm_0122|4k|map_assets/weg.webp": { bytes: 4, karten: ["x|y|z"] },
  }
  try { r = await geteilteLuecken() } catch (e) { r = { wurf: String(e?.message || e) } }
  const nachher = einstellungen["beneos-stream-offline-shared"] || {}
  gleich("geteilteLuecken: die gehaltene Datei verliert ihren Fehlvermerk",
    "fehlt" in (nachher["beneos_bm_0122|4k|map_assets/da.webp"] || {}), false)
  gleich("geteilteLuecken Gegenwert: die nicht gehaltene Datei wird als fehlend vermerkt",
    nachher["beneos_bm_0122|4k|map_assets/weg.webp"]?.fehlt, true)
  gleich("geteilteLuecken: genau eine Datei fehlt", r?.fehlend, 1)

  /*
   * DER AUSGELIEFERTE SCHALTER (stre-T-056). Seit `GETEILTER_VORRAT_AN` auf
   * true steht, wirken die Pruefsumme des Eintrags und die Namensregel im Weg,
   * den der Weltstart nimmt. Die Proben unten laufen deshalb ohne Naht und
   * ersetzen die frueheren Strukturproben, die nur den Quelltext lasen.
   */
  await caches.delete()
  const FREMD = geteilterSchluessel(SHA_B, "turm.webp")
  const EIGEN = geteilterSchluessel(SHA_A, "tor.webp")
  await lege(FREMD)
  await lege(EIGEN)
  einstellungen["beneos-stream-offline-held"] = {}
  einstellungen["beneos-stream-offline-shared"] = {
    "beneos_bm_0124|4k|map_assets/turm.webp": { bytes: 4, karten: ["x|y|z"], sha: SHA_A },
    "beneos_bm_0124|4k|map_assets/tor.webp": { bytes: 4, karten: ["x|y|z"], sha: SHA_A },
  }
  try { r = await verwaisteLoesen() } catch (e) { r = { wurf: String(e?.message || e) } }
  gleich("verwaisteLoesen, Schalter AN: gleicher Name, fremde Pruefsumme wird geloest",
    await gehaltenImSpeicher(FREMD), false)
  gleich("verwaisteLoesen Gegenwert: gleiche Pruefsumme bleibt gehalten",
    await gehaltenImSpeicher(EIGEN), true)

  await caches.delete()
  await lege(geteilterSchluessel(SHA_B, "brunnen.webp"))
  await lege(geteilterSchluessel(SHA_B, "mauer.webp"))
  einstellungen["beneos-stream-offline-shared"] = {
    // Alteintrag ohne Pruefsumme, gleicher Name gehalten: unklar.
    "beneos_bm_0125|4k|map_assets/brunnen.webp": { bytes: 4, karten: ["x|y|z"], fehlt: true },
    // Mit Pruefsumme, nur eine fremde Datei gleichen Namens gehalten: fehlt.
    "beneos_bm_0125|4k|map_assets/mauer.webp": { bytes: 4, karten: ["x|y|z"], sha: SHA_A },
    // Nichts gehalten: fehlt.
    "beneos_bm_0125|4k|map_assets/quelle.webp": { bytes: 4, karten: ["x|y|z"] },
  }
  try { r = await geteilteLuecken() } catch (e) { r = { wurf: String(e?.message || e) } }
  const spaeter = einstellungen["beneos-stream-offline-shared"] || {}
  gleich("geteilteLuecken, Schalter AN: ein unklarer Eintrag behaelt seinen Fehlvermerk",
    spaeter["beneos_bm_0125|4k|map_assets/brunnen.webp"]?.fehlt, true)
  gleich("geteilteLuecken, Schalter AN: mit Pruefsumme deckt eine fremde Datei gleichen Namens nicht",
    spaeter["beneos_bm_0125|4k|map_assets/mauer.webp"]?.fehlt, true)
  gleich("geteilteLuecken, Schalter AN: der unklare Eintrag zaehlt nicht als fehlend", r?.fehlend, 2)

  /*
   * DIE DOPPELTE KOPIE NACH DEM UMSCHALTEN (Kalt-Review stre-T-056, B1). Ein
   * Kunde haelt eine geteilte Datei aus der Zeit vor dem Schalter unter dem
   * Kartenschluessel. Mit AN wird sie einmal neu geholt und liegt dann unter dem
   * geteilten Schluessel. Die alte Kopie muss ihren Dauerstempel verlieren, sonst
   * zaehlt sie dauerhaft doppelt gegen das Kontingent. Die Gegenprobe: eine
   * Kartenkopie OHNE geteilte Kopie bleibt gehalten.
   */
  const kartenSchluessel = (rel, name) => `${URSPRUNG}/a/${rel}/4k/map_assets/${name}`
  await caches.delete()
  const DOPPELT_KARTE = kartenSchluessel("beneos_bm_0126", "laterne.webp")
  const DOPPELT_GETEILT = geteilterSchluessel(SHA_A, "laterne.webp")
  const EINZELN_KARTE = kartenSchluessel("beneos_bm_0126", "fass.webp")
  await lege(DOPPELT_KARTE)
  await lege(DOPPELT_GETEILT)
  await lege(EINZELN_KARTE)
  einstellungen["beneos-stream-offline-held"] = {
    "beneos_bm_0126|4k|z": { release: "beneos_bm_0126", variant: "4k", karte: "z",
      dateien: ["map_assets/laterne.webp", "map_assets/fass.webp"], bytes: 8 },
  }
  einstellungen["beneos-stream-offline-shared"] = {
    "beneos_bm_0126|4k|map_assets/laterne.webp": { bytes: 4, karten: ["beneos_bm_0126|4k|z"], sha: SHA_A },
    "beneos_bm_0126|4k|map_assets/fass.webp": { bytes: 4, karten: ["beneos_bm_0126|4k|z"], sha: SHA_B },
  }
  try { r = await verwaisteLoesen() } catch (e) { r = { wurf: String(e?.message || e) } }
  gleich("verwaisteLoesen, Schalter AN: die Kartenkopie neben der geteilten Kopie wird geloest",
    await gehaltenImSpeicher(DOPPELT_KARTE), false)
  gleich("verwaisteLoesen: die geteilte Kopie bleibt gehalten", await gehaltenImSpeicher(DOPPELT_GETEILT), true)
  gleich("verwaisteLoesen Gegenprobe: eine Kartenkopie ohne geteilte Kopie bleibt gehalten",
    await gehaltenImSpeicher(EINZELN_KARTE), true)

  // Beim Holen: die Zusage holt die geteilte Datei, die alte Kartenkopie faellt.
  await caches.delete()
  const HOLEN = `${BASIS}/a/${SCHLUESSEL}/beneos_bm_0127/4k/map_assets/eimer.webp`
  const HOLEN_KARTE = kartenSchluessel("beneos_bm_0127", "eimer.webp")
  const ZUSAGE_H = `${BASIS}/offline/${SCHLUESSEL}/beneos_bm_0127/4k/k9`
  await lege(HOLEN_KARTE)
  // Der Rumpf als Variable: stream-sprachen-bench zaehlt einen Aufruf mit
  // Wortliteral und Objekt dahinter sonst als Aufrufstelle einer Uebersetzung
  // (Fehltreffer, stre-T-056).
  const EIMER_RUMPF = "eimer"
  // Die echte Pruefsumme des Rumpfs: seit dem Nachtrag zu stre-T-056 legt
  // `toStore` unter dem geteilten Schluessel nur Bytes ab, deren sha256 zum
  // Schluessel passt.
  const SHA_EIMER = createHash("sha256").update(EIMER_RUMPF).digest("hex")
  f.merkePruefsummen([[HOLEN, SHA_EIMER]])
  einstellungen["beneos-stream-offline-held"] = {}
  einstellungen["beneos-stream-offline-shared"] = {}
  netz((adresse) => {
    if (adresse === ZUSAGE_H || adresse === `${ZUSAGE_H}/release`) return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json" } })
    if (adresse.startsWith(`${BASIS}/a/`) || adresse.startsWith(`${BASIS}/s/`)) return new Response(EIMER_RUMPF, { status: 200, headers: { "content-type": "image/webp" } })
    return undefined
  })
  try {
    r = await karteZusagen({
      release: "beneos_bm_0127", variant: "4k", karte: "k9", name: "Probe",
      urls: [`${BASIS}/a/${SCHLUESSEL}/beneos_bm_0127/4k/k9.webp`], bytes: 10,
      geteilt: [{ url: HOLEN, bytes: 4 }],
    })
  } catch (e) { r = { wurf: String(e?.message || e) } }
  gleich("Holen, Vorbedingung: die Zusage gelingt", r?.ok, true)
  gleich("Holen, Schalter AN: die geteilte Kopie ist gehalten",
    await gehaltenImSpeicher(geteilterSchluessel(SHA_EIMER, "eimer.webp")), true)
  gleich("Holen, Schalter AN: die alte Kartenkopie ist geloest", await gehaltenImSpeicher(HOLEN_KARTE), false)
  // Gegenwert: eine Datei ohne geteilten Schluessel (die Szenendatei der Karte)
  // liegt unter ihrem Kartenschluessel und darf sich beim Ablegen nicht selbst loesen.
  gleich("Holen Gegenwert: die Szenendatei bleibt nach dem Ablegen gehalten",
    await gehaltenImSpeicher(`${URSPRUNG}/a/beneos_bm_0127/4k/k9.webp`), true)

  /*
   * Befund (b) aus dem Pruefstand stre-T-056: Bytes, deren sha256 nicht zum
   * geteilten Schluessel passt, duerfen dort nicht landen. Sonst bekaeme jede
   * Karte, die diese Datei teilt, den falschen Inhalt. Dieselbe Zusage wie
   * oben, nur mit einer Pruefsumme, die der Rumpf nicht hat.
   */
  await caches.delete()
  const FALSCH = `${BASIS}/a/${SCHLUESSEL}/beneos_bm_0128/4k/map_assets/eimer.webp`
  const ZUSAGE_F = `${BASIS}/offline/${SCHLUESSEL}/beneos_bm_0128/4k/k10`
  f.merkePruefsummen([[FALSCH, SHA_C]])
  einstellungen["beneos-stream-offline-held"] = {}
  einstellungen["beneos-stream-offline-shared"] = {}
  netz((adresse) => {
    if (adresse === ZUSAGE_F || adresse === `${ZUSAGE_F}/release`) return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json" } })
    if (adresse.startsWith(`${BASIS}/a/`) || adresse.startsWith(`${BASIS}/s/`)) return new Response(EIMER_RUMPF, { status: 200, headers: { "content-type": "image/webp" } })
    return undefined
  })
  const warnungen = []
  const warnAlt = console.warn
  console.warn = (...teile) => { warnungen.push(teile.join(" ")) }
  try {
    r = await karteZusagen({
      release: "beneos_bm_0128", variant: "4k", karte: "k10", name: "Probe",
      urls: [`${BASIS}/a/${SCHLUESSEL}/beneos_bm_0128/4k/k10.webp`], bytes: 10,
      geteilt: [{ url: FALSCH, bytes: 4 }],
    })
  } catch (e) { r = { wurf: String(e?.message || e) } } finally { console.warn = warnAlt }
  gleich("falsche Pruefsumme: die Bytes landen nicht unter dem geteilten Schluessel",
    await gehaltenImSpeicher(geteilterSchluessel(SHA_C, "eimer.webp")), false)
  gleich("falsche Pruefsumme: genau ein Warnhinweis, ohne Pfad",
    JSON.stringify(warnungen.map((w) => /checksum/i.test(w) && !w.includes("eimer") && !w.includes(BASIS))), "[true]")
  gleich("falsche Pruefsumme Gegenwert: die Szenendatei liegt trotzdem unter ihrem Kartenschluessel",
    await gehaltenImSpeicher(`${URSPRUNG}/a/beneos_bm_0128/4k/k10.webp`), true)
}

/*
 * N1, DER NACHTRAG RG-122 AUF M1 (stre-T-056). M1 brachte das Speichern vor
 * dem Freigeben (MO-164), T-056 B2 den Schluessel aus der gespeicherten
 * Pruefsumme. Seit B2 traegt `frei` Paare [Adresse, Pruefsumme]. Die naive
 * Aufloesung der Merge-Stelle (die Seite von M1) rechnet mit einer Adressliste
 * und gibt dann stumm nichts frei: kein Wurf, keine Warnung, die Datei bleibt
 * gehalten und zaehlt weiter gegen das Kontingent. Gefahren wird der echte Weg
 * ueber `karteLoesen`, mit dem Speicher der Attrappe.
 */
abschnitt("geteiltAustragen nach M1: Schluessel aus der Pruefsumme, Speichern zuerst")
{
  const { karteLoesen } = await import("./stream-offline.mjs")
  const store = await caches.open("x")
  const gehaltenImSpeicher = async (schluessel) => Boolean((await store.match(schluessel))?.headers.get("x-beneos-keep"))
  const lege = (schluessel) => store.put(schluessel, new Response("bild", {
    status: 200, headers: { "x-beneos-keep": "1", "content-type": "image/webp", "content-length": "4" } }))
  const zusage = (rel, karte) => ({ release: rel, variant: "4k", karte, name: "Probe", urls: [], bytes: 4 })
  netz((adresse) => {
    if (adresse.startsWith(`${BASIS}/offline/`)) return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json" } })
    return undefined
  })
  const loese = async (rel, karte) => {
    try { return await karteLoesen(rel, "4k", karte) } catch (e) { return { wurf: String(e?.message || e) } }
  }

  // (a) Eintrag unter der Adresse, eine Karte traegt ihn: das Loesen gibt die
  // geteilte Datei frei, und das Verzeichnis ist gespeichert.
  await caches.delete()
  const G_A = geteilterSchluessel(SHA_A, "glocke.webp")
  await lege(G_A)
  einstellungen["beneos-stream-offline-held"] = { "beneos_bm_0130|4k|k1": zusage("beneos_bm_0130", "k1") }
  einstellungen["beneos-stream-offline-shared"] = {
    [`${BASIS}/a/${SCHLUESSEL}/beneos_bm_0130/4k/map_assets/glocke.webp`]: { bytes: 4, karten: ["beneos_bm_0130|4k|k1"], sha: SHA_A },
  }
  let r = await loese("beneos_bm_0130", "k1")
  gleich("N1 (a) letzte Karte geloest: die geteilte Datei ist nicht mehr gehalten", await gehaltenImSpeicher(G_A), false)
  gleich("N1 (a) letzte Karte geloest: gespeichert, ein Eintrag frei, Verzeichnis leer",
    JSON.stringify([r?.ok, r?.geteilt?.gespeichert, r?.geteilt?.freigegeben, Object.keys(einstellungen["beneos-stream-offline-shared"] || {}).length]),
    "[true,true,1,0]")

  // (b) Gegenwert: zwei Releases mit denselben Bytes, eine Karte wird geloest,
  // die andere braucht die Datei weiter.
  await caches.delete()
  const G_B = geteilterSchluessel(SHA_B, "fackel.webp")
  await lege(G_B)
  einstellungen["beneos-stream-offline-held"] = {
    "beneos_bm_0131|4k|k1": zusage("beneos_bm_0131", "k1"),
    "beneos_bm_0132|4k|k2": zusage("beneos_bm_0132", "k2"),
  }
  einstellungen["beneos-stream-offline-shared"] = {
    "beneos_bm_0131|4k|map_assets/fackel.webp": { bytes: 4, karten: ["beneos_bm_0131|4k|k1"], sha: SHA_B },
    "beneos_bm_0132|4k|map_assets/fackel.webp": { bytes: 4, karten: ["beneos_bm_0132|4k|k2"], sha: SHA_B },
  }
  r = await loese("beneos_bm_0131", "k1")
  gleich("N1 (b) Gegenwert: dieselbe Pruefsumme in einem anderen Release haelt die Datei",
    JSON.stringify([r?.ok, await gehaltenImSpeicher(G_B)]), "[true,true]")

  // (c) Eintrag als Kennung, ohne Manifest in der Sitzung, nur mit Pruefsumme.
  await caches.delete()
  const G_C = geteilterSchluessel(SHA_C, "kessel.webp")
  await lege(G_C)
  einstellungen["beneos-stream-offline-held"] = { "beneos_bm_0133|4k|k1": zusage("beneos_bm_0133", "k1") }
  einstellungen["beneos-stream-offline-shared"] = {
    "beneos_bm_0133|4k|map_assets/kessel.webp": { bytes: 4, karten: ["beneos_bm_0133|4k|k1"], sha: SHA_C },
  }
  r = await loese("beneos_bm_0133", "k1")
  gleich("N1 (c) ohne Manifest, nur Pruefsumme: die geteilte Datei ist nicht mehr gehalten",
    JSON.stringify([r?.geteilt?.gespeichert, await gehaltenImSpeicher(G_C)]), "[true,false]")
  einstellungen["beneos-stream-offline-held"] = {}
  einstellungen["beneos-stream-offline-shared"] = {}
  await caches.delete()
}

ende()
