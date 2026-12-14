/**
 * stream-spaeter-schluessel.test.mjs
 *
 * MO-150: EIN GM, DER SICH ERST WAEHREND DER SITZUNG ANMELDET, BEKOMMT DEN
 * STREAM-SCHLUESSEL OHNE NEULADEN.
 *
 *   node scripts/stream/stream-spaeter-schluessel.test.mjs
 *
 * Bis MO-150 holte nur der Weltstart den Schluessel (`weltstartStream` ->
 * `ensureStreamKey`). Eine Welt im Streammodus, die sich erst in der Sitzung
 * anmeldete, blieb bis zum Neuladen ohne Schluessel, und der Installer lud
 * still alles herunter. Jetzt ruft der Poll-Abschluss der Anmeldung
 * (`BeneosCloudLogin.pollForAccess`) `BeneosStream.schluesselNachAnmeldung`.
 * Das holt den Schluessel, nur beim GM, nur im Streammodus und nur, wenn noch
 * keiner steht, und zieht den Teil des Weltstarts nach, der am Schluessel
 * haengt (`einrichtungNachSchluessel`), genau einmal je Sitzung.
 *
 * Gefahren wird das ECHTE `beneos-stream.mjs` (init-Haken gefeuert, wie in
 * `stream-einbau.test.mjs`) und der ECHTE Poll-Abschluss aus `beneos_cloud.js`
 * (wie G9 in `bindung-verloren.test.mjs`). Die Riegel sind Modulzustand und
 * das Modul laedt einmal je Prozess, darum laeuft jeder Fall in einem eigenen
 * Kindprozess.
 *
 * Gemessen wird die Wirkung:
 *   - abrufe / maxOffen: Abrufe von get_stream_key, und wie viele gleichzeitig offen waren
 *   - schluessel: was danach in der Einstellung steht
 *   - aktiv: `BeneosStream.enabled()`, daran waehlt der Installer den Streamweg
 *   - einrichtung: wie oft die Zeile "Beneos Stream | active |" kam, die nur
 *     `einrichtungNachSchluessel` schreibt
 *   - listeNeu: wie oft das Cloud-Fenster seine Releaseliste neu laden sollte
 *   - heile / ord: der erste Schluessellauf (Journalheilung) und die
 *     Reihenfolge gegen die Einrichtung
 *   - abgewiesen: unbehandelte Ablehnungen im Kindprozess
 *
 * Jede Probe ist im Sabotagelaeufer bewacht (`tools/stream-sabotagen.mjs`,
 * Satz `spaeterschluessel`).
 */
import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { installiereFoundry, pruefstand, haken } from "../../tools/lib/foundry-attrappe.mjs"

const FALL = process.env.SPAET_FALL || ""
const NEU = "pk_spaet_neu_000000000000"
const ALT = "pk_spaet_alt_000000000000"
const KENNUNG = "welt-mo150"
const GATE = "https://gate.beneos.stream"
const ruhe = async (n = 60) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 2)) }

// ---------------------------------------------------------------- Kindprozess
if (FALL) {
  const optionen = JSON.parse(process.env.SPAET_OPTIONEN || "{}")
  const { SETTING } = await import("./stream-settings.mjs")
  const { einstellungen } = installiereFoundry({ einstellungen: {
    [SETTING.key]: optionen.schluessel ?? "",
    [SETTING.base]: GATE,
    [SETTING.mode]: optionen.modus ?? true,
    [SETTING.nachzugRiegel]: "",
    [SETTING.introSeen]: true,
    "beneos-cloud-foundry-id": optionen.kennung ?? KENNUNG,
  } })
  // Nachsichtig lesen: beneos_cloud.js und der Einstieg lesen viele
  // Einstellungen, die fuer diese Probe keine Rolle spielen.
  globalThis.game.settings.get = (_m, name) => einstellungen[name]
  globalThis.game.settings.registerMenu = () => {}
  globalThis.game.user = { isGM: optionen.gm ?? true, id: "nutzer" }
  globalThis.addEventListener ??= () => {}
  globalThis.HTMLVideoElement ??= class HTMLVideoElement {}
  globalThis.CONFIG.Tile = { documentClass: class { prepareBaseData() {} } }
  // Was beneos_cloud.js beim Laden braucht.
  for (const n of ["Tour", "Tours", "TextEditor", "FilePicker", "Folder", "Actor", "Item", "Scene", "Token", "JournalEntry", "Macro", "Playlist", "RollTable", "Cards", "Adventure"]) globalThis[n] ??= class {}
  globalThis.foundry.applications.api.DialogV2 ??= class {}
  globalThis.foundry.applications.handlebars ??= {}
  globalThis.foundry.applications.apps ??= {}
  globalThis.foundry.applications.ux ??= {}
  globalThis.window ??= globalThis
  globalThis.document.getElementById ??= () => null
  globalThis.document.createElementNS ??= globalThis.document.createElement
  globalThis.document.addEventListener ??= () => {}
  globalThis.CSS ??= { escape: (s) => s }

  // Das Netz: get_stream_key nach Vorgabe, gehalten oder sofort; check=1 OK;
  // alles andere eine leere OK-Antwort.
  let abrufe = 0
  let offen = 0
  let maxOffen = 0
  const gehalten = []
  const stromAntworten = optionen.antworten ?? [[200, { status: "ok", stream_key: NEU }]]
  const json = (status, daten) => new Response(JSON.stringify(daten), { status, headers: { "content-type": "application/json" } })
  globalThis.fetch = async (url, init) => {
    const rumpf = String(init?.body ?? "")
    if (rumpf.includes("get_stream_key")) {
      const [status, daten] = stromAntworten[Math.min(abrufe, stromAntworten.length - 1)]
      abrufe++
      offen++
      maxOffen = Math.max(maxOffen, offen)
      try {
        if (optionen.halten) await new Promise((r) => gehalten.push(r))
        return json(status, daten)
      } finally { offen-- }
    }
    if (String(url).includes("check") || rumpf.includes("check")) {
      return json(200, { result: "OK", patreon_status: "active_patron", token_patron: true, battlemap_patron: true })
    }
    return json(200, { result: "OK" })
  }
  const loslassen = async () => { while (gehalten.length) { gehalten.shift()(); await ruhe(10) } }

  // Die Einrichtungszeile zaehlen; alle anderen Zeilen schlucken.
  let einrichtung = 0
  const ord = []
  console.log = (...a) => {
    if (a.map(String).join(" ").includes("Beneos Stream | active |")) { einrichtung++; ord.push("einrichtung") }
  }
  console.warn = () => {}
  console.debug = () => {}
  console.error = () => {}
  console.info = () => {}

  let ladefehler = ""
  try {
    await import("./beneos-stream.mjs")
    for (const h of haken.liste.filter((x) => x.name === "init")) {
      try { await h.fn() } catch (e) {
        const s = String(e?.stack ?? e)
        if (s.includes("/scripts/stream/")) ladefehler = s.slice(0, 300)
      }
    }
  } catch (e) { ladefehler = String(e?.stack ?? e).slice(0, 300) }

  const { BeneosCloud, BeneosCloudLogin } = await import("../beneos_cloud.js")
  const cloud = Object.create(BeneosCloud.prototype)
  cloud.availableContent = { tokens: [], items: [], spells: [] }
  for (const n of ["startServerProbeLoop", "markServerStatus", "refreshCloudBrowseSession"]) cloud[n] = () => {}
  for (const n of ["checkAvailableContent", "uebernehmeKontoRef", "vergissAnmeldungVerloren"]) cloud[n] = async () => {}
  globalThis.game.beneos = globalThis.game.beneos || {}
  globalThis.game.beneos.cloud = cloud
  let listeNeu = 0
  globalThis.game.beneos.cloudWindowV2 = { render() {}, releasesNeuLaden() { listeNeu++ } }
  // Erster Schluessellauf (Journalheilung), gezaehlt und mit Dauer, damit die
  // Reihenfolge gegen die Einrichtung messbar ist. Nach dem Import gesetzt.
  let heile = 0
  globalThis.beneosAssetPathRepair = {
    heileJournalGateAdressen: async () => { heile++; ord.push("heil-start"); await ruhe(20); ord.push("heil-ende") },
  }
  let abgewiesen = 0
  process.on("unhandledRejection", () => { abgewiesen++ })

  const weltstart = async () => { for (const h of haken.liste.filter((x) => x.name === "ready")) h.fn() }
  const anmelden = () => {
    const [setI, clearI] = [globalThis.setInterval, globalThis.clearInterval]
    globalThis.setInterval = (fn) => { fn(); return 0 }
    globalThis.clearInterval = () => {}
    try {
      BeneosCloudLogin.prototype.pollForAccess.call(Object.create(BeneosCloudLogin.prototype), KENNUNG)
    } finally {
      globalThis.setInterval = setI
      globalThis.clearInterval = clearI
    }
  }
  const nachAnmeldung = () => globalThis.BeneosStream?.schluesselNachAnmeldung?.()

  const ergebnis = { ladefehler }
  try {
    if (FALL === "V0") {
      ergebnis.api = typeof globalThis.BeneosStream
      ergebnis.poll = typeof BeneosCloudLogin.prototype.pollForAccess
    } else if (FALL === "S1") {
      // Weltstart vor der ersten Anmeldung: keine Kennung, also kein Abruf.
      einstellungen["beneos-cloud-foundry-id"] = ""
      await weltstart(); await ruhe()
      anmelden(); await ruhe(150)
    } else if (FALL === "S4") {
      const a = nachAnmeldung(); const b = nachAnmeldung()
      await ruhe(); await loslassen(); await Promise.allSettled([a, b]); await ruhe()
    } else if (FALL === "S5" || FALL === "S6") {
      await weltstart(); await ruhe()
      if (FALL === "S5") anmelden()
      else nachAnmeldung()
      await ruhe(); await loslassen(); await ruhe(150); await loslassen(); await ruhe(150)
    } else if (FALL === "S10") {
      // Der Anmeldeweg lehnt ab: der Poll faengt es, keine unbehandelte Ablehnung.
      globalThis.BeneosStream.schluesselNachAnmeldung = () => Promise.reject(new Error("Probe S10"))
      anmelden(); await ruhe(150)
    } else if (FALL === "S11") {
      // Weltstart-Abruf (Epoche 0) haelt, zwei Anmeldungen (Epochen danach) warten.
      await weltstart(); await ruhe()
      anmelden(); await ruhe(20); anmelden(); await ruhe()
      for (let i = 0; i < 3; i++) { await loslassen(); await ruhe(150) }
    } else if (FALL === "S12") {
      // Anmeldung waehrend des Weltstart-Abrufs, der den Schluessel bringt.
      await weltstart(); await ruhe()
      anmelden(); await ruhe()
      for (let i = 0; i < 2; i++) { await loslassen(); await ruhe(150) }
    } else {
      // S2, S3, S7, S9: eine Anmeldung, ohne Weltstart.
      anmelden(); await ruhe(150)
    }
  } catch (e) { ergebnis.wurf = String(e?.message || e).slice(0, 160) }
  Object.assign(ergebnis, {
    abrufe, maxOffen, einrichtung, listeNeu, heile, abgewiesen, ord,
    schluessel: einstellungen[SETTING.key],
    aktiv: globalThis.BeneosStream?.enabled?.() ?? null,
  })
  process.stdout.write(`\nKIND-ERGEBNIS ${JSON.stringify(ergebnis)}\n`)
  process.exit(0)
}

// ---------------------------------------------------------------- Elternprozess
const t = pruefstand("MO-150: Schluessel nach spaeter Anmeldung")

function kind(fall, optionen = {}) {
  try {
    const aus = execFileSync(process.execPath, [fileURLToPath(import.meta.url)], {
      encoding: "utf8", timeout: 60000,
      env: { ...process.env, SPAET_FALL: fall, SPAET_OPTIONEN: JSON.stringify(optionen) },
      stdio: ["ignore", "pipe", "pipe"],
    })
    const z = aus.split("\n").find((x) => x.startsWith("KIND-ERGEBNIS "))
    return z ? JSON.parse(z.slice("KIND-ERGEBNIS ".length)) : { wurf: "kein Ergebnis" }
  } catch (e) { return { wurf: String(e?.message || e).slice(0, 160) } }
}

const WITHHELD = [409, { status: "error", message: "Stream key withheld.", reason: "withheld" }]
const OK = [200, { status: "ok", stream_key: NEU }]

{
  const r = kind("V0")
  t.gleich("V0 init laeuft in der Attrappe durch", r.ladefehler, "")
  t.gleich("V0 die api des Einstiegs steht", r.api, "object")
  t.gleich("V0 der Poll-Abschluss ist erreichbar", r.poll, "function")
}

{
  const r = kind("S1")
  t.gleich("S1 spaete Anmeldung: der Schluessel steht danach", r.schluessel, NEU)
  t.gleich("S1 spaete Anmeldung: Streaming ist aktiv (Installer waehlt den Streamweg)", r.aktiv, true)
  t.gleich("S1 spaete Anmeldung: genau ein Abruf", r.abrufe, 1)
  t.gleich("S1 spaete Anmeldung: die Einrichtung laeuft genau einmal", r.einrichtung, 1)
  t.gleich("S8 nach dem neuen Schluessel laedt das Cloud-Fenster seine Liste neu", r.listeNeu, 1)
  t.gleich("S1 spaete Anmeldung: die Schluessellaeufe laufen einmal", r.heile, 1)
}

{
  const r = kind("S2", { gm: false })
  t.gleich("S2 Spieler: kein Abruf", r.abrufe, 0)
  t.gleich("S2 Spieler: die Liste wird nicht neu geladen", r.listeNeu, 0)
}

{
  const r = kind("S3", { modus: false })
  t.gleich("S3 Modus aus: kein Abruf", r.abrufe, 0)
  t.gleich("S3 Modus aus: die Liste wird nicht neu geladen", r.listeNeu, 0)
}

{
  const r = kind("S4", { halten: true })
  t.gleich("S4 zwei gleichzeitige Rufe in derselben Epoche: ein Abruf", r.abrufe, 1)
  t.gleich("S4 der Schluessel steht danach", r.schluessel, NEU)
}

{
  const r = kind("S5", { halten: true, antworten: [WITHHELD, OK] })
  t.gleich("S5 Anmeldung waehrend des Weltstart-Abrufs: ein eigener Abruf danach", r.abrufe, 2)
  t.gleich("S5 nie zwei Abrufe gleichzeitig", r.maxOffen, 1)
  t.gleich("S5 am Ende steht der Schluessel", r.schluessel, NEU)
  t.gleich("S5 die Einrichtung laeuft genau einmal", r.einrichtung, 1)
}

{
  const r = kind("S6", { halten: true })
  t.gleich("S6 Weltstart und Ruf nach der Anmeldung zugleich: die Einrichtung laeuft genau einmal", r.einrichtung, 1)
  t.gleich("S6 dabei ein Abruf", r.abrufe, 1)
}

{
  const r = kind("S7", { schluessel: ALT })
  t.gleich("S7 mit vorhandenem Schluessel: die Anmeldung holt nichts", r.abrufe, 0)
  t.gleich("S7 der vorhandene Schluessel bleibt", r.schluessel, ALT)
  t.gleich("S7 ohne neuen Schluessel: die Liste wird nicht neu geladen", r.listeNeu, 0)
}

{
  const r = kind("S9", { antworten: [[409, { status: "error", message: "busy", reason: "busy" }]] })
  t.gleich("S9 Anmeldung, Abruf busy: ein Abruf", r.abrufe, 1)
  t.gleich("S9 Anmeldung, Abruf busy: keine Einrichtung", r.einrichtung, 0)
  t.gleich("S9 Anmeldung, Abruf busy: die Liste wird nicht neu geladen", r.listeNeu, 0)
}

{
  const r = kind("S10")
  t.gleich("S10 der Anmeldeweg lehnt ab: keine unbehandelte Ablehnung", r.abgewiesen, 0)
}

{
  const r = kind("S11", { halten: true, antworten: [WITHHELD, OK, OK] })
  t.gleich("S11 Weltstart-Abruf und zwei Anmeldungen: nie zwei Abrufe gleichzeitig", r.maxOffen, 1)
  t.gleich("S11 die zweite Anmeldung holt nach dem neuen Schluessel keinen weiteren", r.abrufe, 2)
}

{
  const r = kind("S12", { halten: true })
  const ord = r.ord ?? []
  t.gleich("S12 Anmeldung waehrend des Weltstart-Abrufs: die Einrichtung erst nach den Schluessellaeufen",
    ord.includes("einrichtung") && ord.indexOf("heil-ende") >= 0 && ord.indexOf("heil-ende") < ord.indexOf("einrichtung"), true)
  t.gleich("S12 dabei ein Abruf", r.abrufe, 1)
}

t.ende()
