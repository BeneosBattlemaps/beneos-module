/**
 * Das Fenster, das den Offline-Vorrat zeigt.
 *
 * WARUM EIN EIGENES FENSTER UND KEINE LEISTE IN DER SEITENLEISTE
 *
 * Die Seitenleiste gehoert dem Spielleiter, nicht uns. Foundry-Nutzer
 * reagieren empfindlich auf Module, die sich dort ungefragt festsetzen, und
 * die Flaeche ist ohnehin umkaempft. Der laufende Stand steht deshalb im
 * Tooltip des Punktes, den das Modul ohnehin schon zeichnet; wer es genauer
 * wissen will, oeffnet dieses Fenster.
 *
 * Erreichbar ueber die Moduleinstellungen, also dort, wo ein Foundry-Nutzer
 * nach so etwas sucht.
 */

import { downloadMode, MODULE_ID, offlineSchreibrecht } from "./stream-settings.mjs"
import { alleKarten, vorratsstand, verfallsstand, kontingentMessen, VERFALL_TAGE,
         karteLoesen, pruefeVorrat, vorratHeilen, ziehKarteNach,
         heilbarkeit, meldeHeilung, meldeSperre } from "./stream-offline.mjs"
import { speicherLage } from "./stream-fetch.mjs"

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications?.api ?? {}

function gb(n) { return (Number(n || 0) / 1073741824).toFixed(2) }
function mb(n) { return Math.round(Number(n || 0) / 1048576) }

/**
 * Darf dieser Nutzer den Vorrat aendern? Ohne das Recht SETTINGS_MODIFY sagt
 * es eine Meldung und gibt falsch (MO-209). Die Knoepfe fehlen dann schon im
 * Fenster; die Wache steht trotzdem hier, weil ein offenes Fenster seine
 * Knoepfe vom letzten Zeichnen behaelt.
 */
function schreibrechtOderMelden() {
  if (offlineSchreibrecht()) return true
  ui.notifications?.warn(game.i18n.localize("BENEOS.Stream.Offline.NoSettingsRight")
    || "Only a Gamemaster who can modify configuration settings can change offline maps.")
  return false
}

/**
 * Das Aussehen bringt das Fenster selbst mit, wie es der Verbindungspunkt
 * schon tut. Das spart einen Eintrag in der `module.json` und damit einen
 * Auslieferungsschritt fuer etwas, das nur dieses eine Fenster betrifft.
 *
 * Der Gruenton ist derselbe wie an der Szenenliste und im Cloud-Fenster fuer
 * installierte Zeilen; er ist die Zustandsfarbe des Hauses und keine neue.
 */
let stilGesetzt = false
function ensureStyle() {
  if (stilGesetzt) return
  stilGesetzt = true
  const style = document.createElement("style")
  style.textContent = `
    .beneos-offline-window .window-content {
      background: var(--bc-bg-panel); color: var(--bc-text); font-family: var(--bc-font-body); font-weight: var(--bc-w-body);
      scrollbar-width: thin; scrollbar-color: var(--bc-border-control) transparent;
    }
    .beneos-ov { display: flex; flex-direction: column; gap: 12px; padding: 4px 2px; }
    .beneos-ov section { display: flex; flex-direction: column; gap: 6px; }
    .beneos-ov p { margin: 0; line-height: 1.45; }

    .beneos-ov-zahlen { display: flex; align-items: baseline; gap: 6px; }
    .beneos-ov-gross { font-size: 26px; font-family: var(--bc-font-data); font-weight: var(--bc-w-data); font-variant-numeric: tabular-nums; }
    .beneos-ov-klein { color: var(--bc-text-muted); }
    .beneos-ov-rechts { margin-left: auto; color: var(--bc-text-muted); font-variant-numeric: tabular-nums; }

    .beneos-ov-balken {
      height: 9px; border-radius: 2px; overflow: hidden;
      background: var(--bc-card); border: 1px solid var(--bc-border-control);
    }
    .beneos-ov-balken > span {
      display: block; height: 100%;
      background: var(--bc-accent);
      transition: width var(--bc-dur-base) var(--bc-ease);
    }

    .beneos-ov-frist { border-left: 3px solid var(--bc-border-strong); padding-left: 9px; }
    .beneos-ov-frist.ist-knapp { border-left-color: var(--bc-text-muted); }
    .beneos-ov-frist.ist-abgelaufen { border-left-color: var(--bc-error); }

    .beneos-ov-fehlend { border-left: 3px solid var(--bc-error); padding-left: 9px; gap: 8px; }
    .beneos-ov-fehlend button { align-self: flex-start; }

    .beneos-ov-liste { list-style: none; margin: 0; padding: 0;
      display: flex; flex-direction: column; gap: 2px; max-height: 320px; overflow-y: auto;
      scrollbar-width: thin; scrollbar-color: var(--bc-border-control) transparent; }
    .beneos-ov-liste > li {
      display: flex; align-items: center; gap: 8px;
      padding: 4px 6px; border-radius: var(--bc-edge);
      background: var(--bc-card);
    }
    .beneos-ov-liste > li.fehlt {
      background: var(--bc-error-bg);
    }
    .beneos-ov-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .beneos-ov-marke {
      font-size: 12px;
      background: var(--bc-card-hover); color: var(--bc-error); border-radius: var(--bc-edge);
      padding: 0 4px; margin-left: 6px; vertical-align: 1px;
    }
    .beneos-ov-groesse { color: var(--bc-text-muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
    .beneos-ov-weg { flex: none; width: 26px; height: 26px; line-height: 1; padding: 0; }
    .beneos-ov button {
      background: var(--bc-card); color: var(--bc-text);
      border: 1px solid var(--bc-border-control); border-radius: var(--bc-edge);
      font-family: var(--bc-font-control); font-weight: var(--bc-w-control); box-shadow: none;
      transition: background-color var(--bc-dur-fast) var(--bc-ease), border-color var(--bc-dur-fast) var(--bc-ease);
    }
    .beneos-ov button:hover { background: var(--bc-card-hover); border-color: var(--bc-accent); }
    .beneos-ov button:active { background: var(--bc-bg-pressed); }
    .beneos-ov button:focus-visible,
    .beneos-ov-doku > summary:focus-visible { outline: 2px solid var(--bc-accent); outline-offset: 2px; }

    .beneos-ov-doku { border-left: 3px solid var(--bc-border-strong); padding-left: 9px; }
    .beneos-ov-doku > summary { cursor: pointer; color: var(--bc-text-muted); }
    .beneos-ov-doku > summary:hover { color: var(--bc-text); }
    .beneos-ov-doku[open] > summary { margin-bottom: 6px; }
    .beneos-ov-doku > p { margin: 0 0 7px; font-size: 0.92em; }
    .beneos-ov-doku > p:last-child { margin-bottom: 0; }
    .beneos-ov-doku strong { display: block; }

    .beneos-ov-leer { color: var(--bc-text-muted); }
    .beneos-ov-hinweis { font-size: 0.92em; color: var(--bc-text-muted); }
    .beneos-ov-fuss { border-top: 1px solid var(--bc-border); padding-top: 9px;
      font-size: 0.88em; color: var(--bc-text-muted); }
  `
  document.head.appendChild(style)
}

export class BeneosOfflineWindow extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "beneos-offline-vorrat",
    tag: "section",
    classes: ["beneos-offline-window"],
    window: { title: "Beneos: Offline Maps", icon: "fa-regular fa-hard-drive", resizable: true },
    position: { width: 520, height: "auto" },
    actions: {
      releaseMap: BeneosOfflineWindow._onRelease,
      repairMissing: BeneosOfflineWindow._onRepair,
    },
  }

  static PARTS = { body: { template: "modules/beneos-module/templates/stream/offline-vorrat.hbs" } }

  static #instanz = null

  /*
   * `doku` schlaegt die Erklaerung auf, statt sie zugeklappt zu lassen.
   *
   * Der Klick auf die Speicherleiste im Maps-Reiter setzt sie, denn wer dort
   * klickt, fragt nach einer Erklaerung und nicht nach einer Liste. Der Weg
   * ueber Foundrys Einstellungen setzt sie nicht: dort geht es ums Verwalten.
   *
   * Der Wert haengt an der Instanz und nicht am Aufruf, weil `_prepareContext`
   * keine Argumente bekommt. Er bleibt bis zum naechsten `open()` stehen, und
   * das ist richtig: wer die Erklaerung aufgeschlagen bekam und das Fenster
   * neu zeichnet, soll sie nicht verlieren.
   */
  static async open({ doku = false } = {}) {
    if (!this.#instanz) this.#instanz = new BeneosOfflineWindow()
    this.#instanz.dokuOffen = Boolean(doku)
    ensureStyle()
    return this.#instanz.render(true)
  }

  /** Steht die Erklaerung offen? Vom Aufrufer gesetzt, siehe `open()`. */
  dokuOffen = false

  async _onRender(...args) {
    ensureStyle()
    return super._onRender?.(...args)
  }

  async _prepareContext() {
    const vorrat = vorratsstand()
    // stre-T-878: vorher messen, die Grenze ist der kleinere Wert aus sieben
    // Gigabyte und 0,7 x Browserspeicher.
    const grenze = await kontingentMessen()
    const frist = verfallsstand()
    const stand = await pruefeVorrat()
    const lage = await speicherLage()

    const fehlendeIds = new Set(stand.fehlend.map(e => `${e.release}|${e.variant}|${e.karte}`))
    const karten = alleKarten()
      .sort((a, b) => String(a.name).localeCompare(String(b.name)))
      .map(e => ({
        release: e.release, variant: e.variant, karte: e.karte,
        name: e.name,
        mb: mb(e.bytes),
        fehlt: fehlendeIds.has(`${e.release}|${e.variant}|${e.karte}`),
      }))

    return {
      dokuOffen: this.dokuOffen,
      // MO-209: der Loeseknopf je Karte nur mit Schreibrecht (seit MO-218 nur er).
      schreibrecht: offlineSchreibrecht(),
      leer: karten.length === 0,
      karten,
      belegtGB: gb(vorrat.bytes),
      grenzeGB: gb(grenze),
      anteil: Math.min(100, Math.round((vorrat.bytes / Math.max(1, grenze)) * 100)),
      anzahl: vorrat.karten,
      fehlend: stand.fehlend.length,
      fehlendMB: mb(stand.bytesFehlend),
      // Die Frist. `nie` heisst, dass noch keine Berechtigung gesehen wurde,
      // und das ist kein Verfall, sondern ein frischer Anfang.
      fristNie: frist.nie,
      fristTage: frist.tageOffen,
      // `imFenster`, nicht `warnen`: das Fenster zeigt einen Zustand, es
      // verbraucht keine der zwei Warnungen.
      fristKnapp: frist.imFenster,
      fristAbgelaufen: frist.abgelaufen,
      verfallTage: VERFALL_TAGE,
      // Was der Browser dazu sagt. Ohne Zusage darf er bei Plattenknappheit
      // raeumen, und der Kunde soll das wissen statt es zu erfahren.
      zusage: lage.kontingent ? null : undefined,
      browserGB: gb(lage.kontingent),
      browserBelegtGB: gb(lage.belegtGesamt),
    }
  }

  static async _onRelease(event, target) {
    if (!schreibrechtOderMelden()) return this.render()
    const { release, variant, karte } = target.dataset
    if (!release || !karte) return
    const r = await karteLoesen(release, variant || "", karte)
    if (r?.grund === "nicht-gespeichert") {
      // Die Karte bleibt offline; dieselbe Meldung wie beim Rechtsklick auf
      // die Szene (MO-164). Nachgezogen wird nichts, es hat sich nichts geaendert.
      const name = alleKarten().find((e) => e.release === release && e.karte === karte
        && String(e.variant || "").toLowerCase() === String(variant || "").toLowerCase())?.name || karte
      ui.notifications?.warn(game.i18n.format("BENEOS.Stream.Offline.ReleaseFailedNotSaved", { name })
        || `"${name}" could not be removed from offline use: the world's list of offline maps could not be saved. The map stays available offline.`)
      return this.render()
    }
    await ziehKarteNach({ release, variant: variant || "", karte })
    try { ui.scenes?.render(); ui.nav?.render() } catch (_) { }
    return this.render()
  }

  static async _onRepair() {
    // MO-218: Holen darf jeder Spielleiter, nur Loesen braucht das Schreibrecht.
    if (!game.user?.isGM) return this.render()
    const stand = await pruefeVorrat()
    if (!stand.fehlend.length) return this.render()
    // Erst fragen, was sich holen laesst, wie beim Weltstart. Ohne Speicher,
    // ohne Verbindung oder mit vollem Kontingent waere der Versuch zwecklos,
    // und die Meldung danach sagte nur eine Zahl (stre-T-146).
    const heilbar = await heilbarkeit(stand)
    const holbar = heilbar.holbar || []
    if (!holbar.length) {
      if (!meldeSperre(heilbar.grund)) meldeHeilung({ karten: 0 }, stand.fehlend.length)
      return this.render()
    }
    ui.notifications?.info(`Beneos: fetching ${holbar.length} map(s)...`)
    meldeHeilung(await vorratHeilen(holbar), stand.fehlend.length, heilbar)
    return this.render()
  }
}

/**
 * Im Einstellungsmenue eintragen, damit das Fenster auffindbar ist.
 *
 * `restricted` steht auf wahr: das Kontingent haengt am Konto des
 * Weltbesitzers, ein Spieler kann darin nichts entscheiden.
 */
export function registerOfflineWindow() {
  if (!ApplicationV2) return
  // Im Download-Betrieb gibt es keinen Offline-Vorrat: der Zwischenspeicher ist
  // ausgehaengt, das Kontingent greift nicht, und die Karten liegen ohnehin auf
  // der Platte. Ein Menuepunkt, der dauerhaft null Karten und null Bytes zeigt,
  // wirkt wie ein Defekt.
  //
  // EIN NEULADEN VERSPAETUNG, und das ist hier hinnehmbar. Dieser Aufruf
  // passiert in `init`, die Vorgabe des Servers kommt erst in `ready` aus
  // `ensureStreamKey`. In der Sitzung, in der ein Konto umgestellt wird, steht
  // der Punkt also noch da. Der Wechsel steht in derselben Sitzung als
  // Protokollzeile, und ab dem naechsten Weltstart stimmt die Anzeige.
  if (downloadMode()) {
    console.log("Beneos Stream | Offline-Fenster nicht eingetragen: Download-Betrieb, "
      + "es gibt keinen Vorrat zu verwalten")
    return
  }
  try {
    game.settings.registerMenu(MODULE_ID, "beneos-offline-vorrat", {
      name: "Beneos: Offline Maps",
      label: "Open",
      hint: "Which maps are kept for offline play, how much of your quota they use, "
          + "and how long they stay without a connection.",
      icon: "fa-regular fa-hard-drive",
      type: BeneosOfflineWindow,
      restricted: true,
    })
  } catch (err) {
    console.warn("Beneos Stream | Offline-Fenster nicht registrierbar", err)
  }
}
