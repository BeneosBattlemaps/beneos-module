/**
 * Das Fenster zur Umstellung einer Bestandswelt aufs Tor, stre-T-064.
 *
 * Verdrahtet den Kern (stream-umstellung.mjs) und die Planung
 * (stream-umstellung-plan.mjs) mit der echten Welt: Register, Kompendium
 * world.beneos_module_actors, Kartenvermerk, Katalog, Einstellungen. Nur fuer
 * die Spielleitung (restricted), und nur in einer Welt, die streamt.
 *
 * Beim Oeffnen zaehlt das Fenster trocken: wie viele Kreaturen und Karten, wie
 * viele Stellen, was lokal bleibt und warum. Geschrieben wird erst auf Start.
 */

import { umstellen, zurueckstellen } from "./stream-umstellung.mjs"
import { buildStreamPack, loadStreamManifest } from "./stream-install.mjs"
import { abrufAmVorratVorbei } from "./stream-fetch.mjs"
import { entsperre, inDerKette, sperre } from "../kompendium-riegel.mjs"
import { wartehinweis } from "../kompendium-wartehinweis.mjs"
import {
  assetUrl, downloadMode, KREATUR_PRAEFIX, lieferungStreamt, MODULE_ID, riegelEntscheid, SETTING,
} from "./stream-settings.mjs"

// Posen, Vermerk und Planung werden erst geladen, wenn das Fenster zaehlt.
// Dieses Modul haengt schon in `init` am Menue, und ein statischer Import von
// beneos-install-state.mjs zoege beneos_utility.js in die Ladekette des
// Streamkerns.
const spaeter = () => Promise.all([
  import("./stream-umstellung-plan.mjs"),
  import("./stream-posen.mjs"),
  import("../cloud-v2/beneos-install-state.mjs"),
])

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications?.api ?? {}

const PAKET = "world.beneos_module_actors"
const REGISTER = "beneos-json-tokenconfig"
const T = (k) => game.i18n.localize(`BENEOS.Stream.Umstellung.${k}`)

/** Wie lange auf die Verteilung der eigenen Riegelmarke gewartet wird, wie beim Nachzug. */
const RIEGEL_WARTE_MS = 1500

/**
 * Ein schreibender Lauf in der gemeinsamen Kette des Kompendium-Riegels
 * (stre-T-233). Umstellung und Rueckweg schreiben in dasselbe Kompendium und
 * dasselbe Register wie Installation und Startpruefung; liefen sie
 * ineinander, verwarf die Pruefung einen Registereintrag, den die Umstellung
 * gerade schrieb. Muss ein Lauf warten, zeigt `wartehinweis` es an. Der
 * Trockenlauf beim Oeffnen schreibt nicht und bleibt ausserhalb.
 */
function imRiegel(lauf) {
  return inDerKette(lauf, { beimWarten: wartehinweis })
}

function lies(name, vorgabe) {
  try { return game.settings.get(MODULE_ID, name) } catch (_) { return vorgabe }
}

function bu() {
  return globalThis.BeneosUtility ?? game.beneos?.BeneosUtility
}

/**
 * Die Umgebung des Kerns aus der echten Welt.
 *
 * DER RIEGEL SAGT AB, WENN ER NICHT STEHT. Anders als beim Adressnachzug, der
 * ohne Riegel laeuft: dort ist ein Lauf zu viel harmlos, hier schrieben zwei
 * Laeufe dieselben Flaggen und Registerwerte durcheinander. Die Marke wird bei
 * jedem Durchlauf des Kerns erneuert, damit ein langer Lauf nicht nach der
 * Frist von `riegelEntscheid` als abgelaufen gilt.
 */
function umgebungAusWelt({ signal = null, trocken = false, nachEinheit = null } = {}) {
  let marke = ""
  const zufall = String(foundry.utils?.randomID?.(8) || Math.random().toString(36).slice(2, 10))
  const neueMarke = () => `${game.userId || "?"}|${Date.now()}|${zufall}`
  const istUnsere = (steht) => Boolean(marke) && String(steht || "").split("|")[2] === zufall
  let packWarZu = false
  return {
    // Am Vorrat des Moduls vorbei: die Leseprobe fragt das Tor selbst.
    trocken, signal, abruf: (url, opt) => abrufAmVorratVorbei()(url, opt),
    fortschritt: {
      lesen: async () => { try { return JSON.parse(lies(SETTING.umstellung, "") || "null") } catch (_) { return null } },
      schreiben: async (s) => game.settings.set(MODULE_ID, SETTING.umstellung, JSON.stringify(s)),
    },
    riegel: {
      nehmen: async () => {
        try {
          if (riegelEntscheid(lies(SETTING.umstellungRiegel, "")) === "besetzt") return false
          marke = neueMarke()
          await game.settings.set(MODULE_ID, SETTING.umstellungRiegel, marke)
          await new Promise((fertig) => setTimeout(fertig, RIEGEL_WARTE_MS))
          return lies(SETTING.umstellungRiegel, "") === marke
        } catch (e) {
          console.warn("Beneos Stream | Umstellung: Riegel nicht setzbar, Lauf abgesagt:", e?.message || e)
          return false
        }
      },
      // Besitz haengt an der Sitzungskennung (drittes Feld), nicht an der
      // ganzen Marke: die Zeit darin aendert sich bei jeder Erneuerung.
      // Erneuert wird mit await, vom Kern bei jedem Durchlauf.
      erneuern: async () => {
        try {
          if (!marke || !istUnsere(lies(SETTING.umstellungRiegel, ""))) return
          marke = neueMarke()
          await game.settings.set(MODULE_ID, SETTING.umstellungRiegel, marke)
        } catch (e) { console.warn("Beneos Stream | Umstellung: Riegel nicht erneuert:", e?.message || e) }
      },
      geben: async () => {
        try {
          if (istUnsere(lies(SETTING.umstellungRiegel, ""))) await game.settings.set(MODULE_ID, SETTING.umstellungRiegel, "")
        } catch (e) { console.warn("Beneos Stream | Umstellung: Riegel nicht geloest:", e?.message || e) }
      },
    },
    // UEBER DEN ZAEHLER DES KOMPENDIUM-RIEGELS (stre-T-233), nicht direkt mit
    // configure: Installation und Startpruefung halten dasselbe Kompendium,
    // und ein eigenes Zusperren nach dem Lauf sperrte ihnen das Paket unter
    // den Fuessen zu. Der Lauf selbst steht in derselben Kette (`imRiegel`).
    paket: {
      oeffnen: async () => {
        const p = game.packs.get(PAKET)
        packWarZu = p?.locked === true
        if (packWarZu) await entsperre([p])
      },
      schliessen: async () => {
        const p = game.packs.get(PAKET)
        if (packWarZu) await sperre([p])
      },
    },
    register: {
      lesen: async () => {
        const roh = bu()?.beneosTokens
        if (roh && typeof roh === "object") return structuredClone(roh)
        try { const t = game.settings.get(MODULE_ID, REGISTER); return t ? JSON.parse(t) : {} } catch (_) { return {} }
      },
      // Erst die Einstellung, dann der Speicher, wie `_registerNachziehen`.
      schreiben: async (r) => {
        await game.settings.set(MODULE_ID, REGISTER, JSON.stringify(r))
        if (bu()) bu().beneosTokens = r
      },
    },
    nachEinheit,
  }
}

/** Alle Einheiten dieser Welt, mit den Gruenden fuer das, was lokal bleibt. */
async function einheitenAusWelt() {
  const [{ planeKreaturen, planeKarten }, { posenliste, tokenbildImSpiegel }, { BeneosInstallState, paketKennungAus }] = await spaeter()
  const pack = game.packs.get(PAKET)
  const packActors = pack ? await pack.getDocuments() : []
  const register = await umgebungAusWelt().register.lesen()
  const kreaturen = await planeKreaturen({
    register, packActors,
    weltActors: game.actors?.contents ?? [], szenen: game.scenes?.contents ?? [],
    posenliste, tokenbildImSpiegel,
    adresse: (k, f) => assetUrl(`${KREATUR_PRAEFIX}${k}`, "", f),
  })
  let katalog = null
  const karten = await planeKarten({
    vermerke: BeneosInstallState.getAll(),
    paketFuer: async (releaseDir, variant) => {
      try {
        if (!katalog) {
          if (!window.BeneosScenePacker?.listReleases && typeof window.ensureBeneosScenePacker === "function") {
            await window.ensureBeneosScenePacker()
          }
          katalog = await window.BeneosScenePacker?.listReleases?.() ?? []
        }
        return paketKennungAus(katalog, releaseDir, variant)
      } catch (_) { return null }
    },
    ladeManifest: loadStreamManifest,
    baueStreamPack: buildStreamPack,
    findDocs: (r, v) => BeneosInstallState.findDocs(r, v),
    sceneIds: (r) => BeneosInstallState.installedSceneIds(r),
    dokument: (art, id) => (art === "Scene" ? game.scenes.get(id) : game.playlists.get(id)) ?? null,
  })
  return { kreaturen, karten, alle: [...kreaturen.einheiten, ...karten.einheiten] }
}

/** Alle Dokumente, die eine Umstellungsflagge tragen koennen: fuer den Rueckweg. */
async function dokumenteAusWelt() {
  const pack = game.packs.get(PAKET)
  return [
    ...(pack ? await pack.getDocuments() : []),
    ...(game.actors?.contents ?? []),
    ...(game.scenes?.contents ?? []),
    ...(game.playlists?.contents ?? []),
  ]
}

const LEER = { einheiten: [], lokal: { untauglich: 0, nichtAmTor: 0, schonStream: 0, shared: 0, video: 0, manifest: 0, abgewiesen: 0, manifestKaputt: 0, unbekannt: 0 } }

/**
 * Warum ohne streamende Lieferung nichts umgestellt wird (stre-T-759). Ohne
 * diesen Satz zeigte das Fenster drei Nullen, die wie "nichts gefunden"
 * aussehen, obwohl gar nicht gezaehlt wurde.
 */
export function grundOhneLieferung() {
  return downloadMode() ? "NothingDownload" : "NothingInactive"
}

// Ein abgewiesenes Manifest ist "access denied", ein kaputtes ein eigener
// Grund; "not available on the gate" nur, wenn das Release dort fehlt (stre-T-788).
function lokalZeilen(kreaturen, karten, gruende = {}) {
  const z = [
    ["ReasonName", kreaturen.lokal.untauglich],
    ["ReasonMissing", kreaturen.lokal.nichtAmTor + karten.lokal.manifest],
    ["ReasonShared", karten.lokal.shared],
    ["ReasonVideo", karten.lokal.video],
    ["ReasonManifest", karten.lokal.manifestKaputt || 0],
    ["ReasonUnknown", karten.lokal.unbekannt],
    ["ReasonDenied", (karten.lokal.abgewiesen || 0) + (gruende.abgewiesen || 0) + (gruende.stummel || 0) + (gruende.falsch || 0)],
  ]
  return z.filter(([, n]) => n > 0).map(([k, n]) => ({ text: T(k), n }))
}

/**
 * Das Aussehen bringt das Fenster selbst mit, wie das Offline-Fenster, mit
 * denselben Hausvariablen (--bc-*) und ohne eigene Farbe.
 */
let stilGesetzt = false
function stilSetzen() {
  if (stilGesetzt) return
  stilGesetzt = true
  const style = document.createElement("style")
  style.textContent = `
    .beneos-umstellung-window .window-content {
      padding: 12px 14px;
      background: var(--bc-bg-panel); color: var(--bc-text); font-family: var(--bc-font-body); font-weight: var(--bc-w-body);
    }
    .beneos-um h3 { color: var(--bc-text); }
    .beneos-um button {
      background: var(--bc-card); color: var(--bc-text);
      border: 1px solid var(--bc-border-control); border-radius: var(--bc-edge);
      font-family: var(--bc-font-control); font-weight: var(--bc-w-control); box-shadow: none;
      transition: background-color var(--bc-dur-fast) var(--bc-ease), border-color var(--bc-dur-fast) var(--bc-ease);
    }
    .beneos-um button:hover { background: var(--bc-card-hover); color: var(--bc-text); border-color: var(--bc-accent); }
    .beneos-um button:active { background: var(--bc-bg-pressed); }
    .beneos-um button:focus-visible { outline: 2px solid var(--bc-accent); outline-offset: 2px; }
    .beneos-um button:disabled, .beneos-um button:disabled:hover, .beneos-um button:disabled:active {
      background: var(--bc-card); color: var(--bc-text-dim); border-color: var(--bc-border); cursor: default;
    }
    .beneos-um { display: flex; flex-direction: column; gap: 10px; }
    .beneos-um p { margin: 0; }
    .beneos-um-zahlen { display: grid; grid-template-columns: 1fr auto; gap: 4px 12px; margin: 0; }
    .beneos-um-zahlen dt { color: var(--bc-text-muted); }
    .beneos-um-zahlen dd { margin: 0; color: var(--bc-text); text-align: right; font-variant-numeric: tabular-nums; }
    .beneos-um-lokal h3 { margin: 0 0 4px; font-size: 1em; }
    .beneos-um-lokal ul { margin: 0; padding-left: 18px; }
    .beneos-um-lauf { color: var(--bc-text-muted); }
    .beneos-um-hinweis { color: var(--bc-text-muted); }
    .beneos-um-knoepfe { display: flex; gap: 8px; justify-content: flex-end;
      border-top: 1px solid var(--bc-border); padding-top: 9px; }
  `
  document.head.appendChild(style)
}

export class BeneosUmstellungWindow extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "beneos-stream-umstellung",
    tag: "section",
    classes: ["beneos-umstellung-window"],
    window: { title: "BENEOS.Stream.Umstellung.Title", icon: "fa-solid fa-cloud-arrow-down", resizable: true },
    position: { width: 480, height: "auto" },
    actions: {
      start: BeneosUmstellungWindow._onStart,
      stop: BeneosUmstellungWindow._onStop,
      revert: BeneosUmstellungWindow._onRevert,
    },
  }

  static PARTS = { body: { template: "modules/beneos-module/templates/stream/umstellung.hbs" } }

  static #instanz = null

  /**
   * Die Planung aus der Welt. Eine statische Stelle, damit der Pruefsatz eine
   * kleine Welt einsetzen kann; im Betrieb immer `einheitenAusWelt`.
   */
  static planen = () => einheitenAusWelt()

  static async open() {
    if (!this.#instanz) this.#instanz = new BeneosUmstellungWindow()
    this.#instanz.stand = null
    this.#instanz.gruende = {}
    return this.#instanz.render(true)
  }

  stand = null
  /**
   * Welcher Lauf gerade schreibt: null, "umstellung" oder "rueckweg". Nur die
   * Umstellung laesst sich anhalten; der Rueckweg kennt kein Signal und zeigt
   * darum keinen Stop-Knopf (stre-T-695).
   */
  lauf = null
  steuerung = null
  fortschritt = { done: 0, total: 0 }
  gruende = {}

  async _onRender(...args) {
    stilSetzen()
    return super._onRender?.(...args)
  }

  async _prepareContext() {
    if (!this.stand) {
      // Ohne streamende Lieferung gibt es keinen Schluessel, und jede
      // geplante Adresse waere ohne ihn gebildet. Dann wird nichts geplant.
      if (!lieferungStreamt()) {
        this.stand = { kreaturen: LEER, karten: LEER, alle: [], stellen: 0, hinweis: grundOhneLieferung() }
      } else {
        const welt = await BeneosUmstellungWindow.planen()
        const zahl = await umstellen(welt.alle, umgebungAusWelt({ trocken: true }))
        this.stand = { ...welt, stellen: zahl.stellen }
      }
    }
    const { kreaturen, karten, stellen, hinweis } = this.stand
    const laeuft = this.lauf !== null
    let status = ""
    if (this.lauf === "umstellung") {
      status = game.i18n.format("BENEOS.Stream.Umstellung.Progress", { done: this.fortschritt.done, total: this.fortschritt.total })
    } else if (this.lauf === "rueckweg") {
      status = T("Reverting")
    }
    return {
      hinweis: hinweis ? T(hinweis) : "",
      kreaturen: kreaturen.einheiten.length,
      karten: karten.einheiten.length,
      stellen,
      lokal: lokalZeilen(kreaturen, karten, this.gruende),
      laeuft,
      stopZeigen: this.lauf === "umstellung",
      status,
      kannStarten: !laeuft && stellen > 0,
    }
  }

  static async _onStart() {
    if (this.lauf || !lieferungStreamt() || !this.stand?.alle.length) return
    this.lauf = "umstellung"
    // Absagen eines frueheren Laufs gehoeren nicht zu diesem (stre-T-695 a).
    this.gruende = {}
    this.steuerung = new AbortController()
    this.fortschritt = { done: 0, total: this.stand.alle.length }
    this.render()
    try {
      // NEU PLANEN BEIM START (stre-T-695 b). Der Plan vom Oeffnen kennt kein
      // Dokument, das seitdem einen Kreaturpfad bekam, und haelt eines, das
      // seitdem geloescht wurde. Geplant wird direkt vor dem Riegel, nicht
      // darin: die Kartenplanung fragt den Szenenpacker, und ein Aufruf der
      // Kompendium-Kette aus einem Kettenauftrag heraus wartete auf sich
      // selbst. Was zwischen Plan und Riegel geschieht, faengt der Kern ab:
      // er liest das Register je Einheit frisch und schreibt nur Felder, die
      // noch den lokalen Pfad tragen.
      const welt = await BeneosUmstellungWindow.planen()
      this.stand = { ...welt, stellen: this.stand?.stellen ?? 0 }
      this.fortschritt = { done: 0, total: welt.alle.length }
      this.render()
      const erg = await imRiegel(() => umstellen(welt.alle, umgebungAusWelt({
        signal: this.steuerung.signal,
        nachEinheit: () => { this.fortschritt.done++; this.render() },
      })))
      this.gruende = erg.gruende || {}
      if (erg.verweigert) ui.notifications.warn(T("Busy"))
      else if (erg.offline) ui.notifications.error(T("Offline"))
      // Nach Stop keine Erfolgszeile (stre-T-837): sie liess einen angehaltenen
      // Lauf wie einen fertigen aussehen. Die Zahl sind die wirklich
      // umgestellten Eintraege; ein neuer Start setzt dort fort.
      else if (erg.abgebrochen) ui.notifications.warn(game.i18n.format("BENEOS.Stream.Umstellung.Stopped", { count: erg.umgestellt }))
      else ui.notifications.info(game.i18n.format("BENEOS.Stream.Umstellung.Done", { count: erg.umgestellt }))
    } catch (e) {
      console.error("Beneos Stream | Umstellung gescheitert:", e)
      ui.notifications.error(T("Failed"))
    } finally {
      this.lauf = null
      this.stand = null
      this.render()
    }
  }

  static _onStop() {
    this.steuerung?.abort()
  }

  static async _onRevert() {
    if (this.lauf) return
    this.lauf = "rueckweg"
    // Absagen eines frueheren Laufs gehoeren nicht zum Rueckweg.
    this.gruende = {}
    this.render()
    try {
      const erg = await imRiegel(async () => zurueckstellen(await dokumenteAusWelt(), umgebungAusWelt()))
      if (erg.verweigert) ui.notifications.warn(T("Busy"))
      else ui.notifications.info(game.i18n.format("BENEOS.Stream.Umstellung.Reverted", { count: erg.zurueck }))
    } catch (e) {
      console.error("Beneos Stream | Rueckweg der Umstellung gescheitert:", e)
      ui.notifications.error(T("Failed"))
    } finally {
      this.lauf = null
      this.stand = null
      this.render()
    }
  }
}

/**
 * Der Menueeintrag, IN JEDEM BETRIEB. Anders als das Offline-Fenster: wechselt
 * ein Konto nach der Umstellung auf Download, muss der Rueckweg weiter
 * erreichbar sein, und er braucht kein Netz. Ob umgestellt werden darf,
 * entscheidet das Fenster selbst (`lieferungStreamt`): ohne Streaming zaehlt
 * es nichts und gibt Start nicht frei.
 */
export function registerUmstellungWindow() {
  if (!ApplicationV2) return
  try {
    game.settings.registerMenu(MODULE_ID, "beneos-stream-umstellung-menu", {
      name: "BENEOS.Stream.Umstellung.MenuName",
      label: "BENEOS.Stream.Umstellung.MenuLabel",
      hint: "BENEOS.Stream.Umstellung.MenuHint",
      icon: "fa-solid fa-cloud-arrow-down",
      type: BeneosUmstellungWindow,
      restricted: true,
    })
  } catch (err) {
    console.warn("Beneos Stream | Umstellungsfenster nicht registrierbar", err)
  }
}

/** Fuer die API: nur fuer die Spielleitung; Start prueft die Lieferung selbst. */
export function umstellungOeffnen() {
  if (!game.user?.isGM) return null
  return BeneosUmstellungWindow.open()
}
