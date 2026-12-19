/**
 * Offline schalten, und sehen was offline liegt: der Rechtsklick auf eine
 * Szene und die Markierung in der Szenenliste.
 *
 * WARUM EIN EIGENER HOOK NEBEN DEM VORHANDENEN
 *
 * `beneos_module.js` registriert bereits `getSceneContextOptions` fuer die
 * Umschaltung zwischen statischer und animierter Karte. Foundry erlaubt
 * mehrere Registrierungen auf dasselbe Ereignis, und eine eigene haelt alles
 * Streaming-bezogene an einem Ort, statt es in eine 5.000-Zeilen-Datei zu
 * legen, die mit dem Vorhaben nichts zu tun hat.
 *
 * ZWEI EIGENHEITEN VON FOUNDRY, DIE DEN AUFBAU BESTIMMEN
 *
 * Erstens fragt das Kontextmenue seine `condition` synchron, und die
 * Szenenliste wartet beim Zeichnen auf niemanden. Welche Karte zu einer Szene
 * gehoert, braucht dagegen das Manifest, also einen Abruf. Deshalb liest beides
 * hier nur aus dem vorgewaermten Zustand (`zustandAusCache`) und stoesst
 * niemals selbst einen Abruf an.
 *
 * Zweitens zeichnet Foundry die Szenenliste IMMER vollstaendig neu und kennt
 * kein Zeichnen einzelner Eintraege: jede Aenderung an einem Szenendokument
 * rendert die ganze App. Eine ins DOM geschriebene Klasse ist danach weg,
 * also wird sie bei jedem Zeichnen neu gesetzt.
 */

import { streamEnabled, offlineVorratAus, offlineSchreibrecht } from "./stream-settings.mjs"
import { zahlform } from "../zahlform.mjs"
import {
  zustandAusCache, schalteKarte, warmeZustaende, ordnerNochKalt,
  szenenVorschau, szenenZusagen, szenenLoesen, szenenImOrdner, DOWNLOAD_WELT_TEXT,
} from "./stream-offline.mjs"

const KLASSE = "beneos-offline-held"

const mb = n => Math.round((Number(n) || 0) / 1048576)
/** Ueber einem Gigabyte wird in GB gerundet: "1843 MB" liest niemand als Menge. */
const menge = n => {
  const m = mb(n)
  return m >= 1024 ? `${(m / 1024).toFixed(1)} GB` : `${m} MB`
}

/**
 * Die Kennung der Szene am Menueeintrag.
 *
 * Die Navigationsleiste markiert ihr Element mit `data-scene-id`, die
 * Seitenleiste mit `data-entry-id`. ContextMenu laeuft ab Foundry 13 ohne
 * jQuery, und in Version 15 verschwindet es ganz, also wird direkt am Element
 * gelesen. Dasselbe tut `beneosSceneIdFromMenuTarget` in `beneos_module.js`;
 * die Doppelung ist Absicht, damit diese Datei ohne jenen Modulteil laeuft.
 */
function szeneAusMenue(li) {
  const el = (li instanceof HTMLElement) ? li : li?.[0]
  if (!el) return null
  return el.dataset?.sceneId || el.dataset?.entryId
    || el.closest?.("[data-scene-id]")?.dataset?.sceneId
    || el.closest?.("[data-entry-id]")?.dataset?.entryId
    || null
}

function localize(key, fallback) {
  try { const t = game.i18n.localize(key); return (t && t !== key) ? t : fallback }
  catch (_) { return fallback }
}

/**
 * Wie `localize`, nur mit Werten, und mit einem Ersatztext, der dieselben
 * Platzhalter kennt.
 *
 * Foundrys `format` gibt bei einem unbekannten Schluessel den Schluessel
 * zurueck, nicht den Ersatztext. Ein Modul, dessen Sprachdatei einen Eintrag
 * noch nicht traegt, zeigte dem Kunden dann `BENEOS.Stream.Offline.FolderIntro`
 * statt eines Satzes. Deshalb wird der Ersatztext hier selbst gefuellt, mit
 * derselben geschweiften Schreibweise, die Foundry benutzt.
 */
function formatiere(key, werte, fallback) {
  try {
    const t = game.i18n.format(key, werte)
    if (t && t !== key) return t
  } catch (_) { /* faellt durch */ }
  return String(fallback).replace(/\{(\w+)\}/g, (_, n) => String(werte?.[n] ?? ""))
}

/**
 * Der Einleitungssatz des Ordnerdialogs, Einzahl und Mehrzahl getrennt
 * (stre-T-870). Bis dahin las ein Ordner mit einer Karte "1 maps will be
 * fetched".
 *
 * Dasselbe Muster wie `BENEOS.Cloud.Update.IntroDetail` und
 * `...IntroDetailPlural` in beneos_cloud.js: der Grundschluessel traegt die
 * Einzahl, der mit `Plural` jede andere Zahl.
 *
 * Dazu die Form fuer wenige (stre-T-871): pl und cs beugen nach 2 bis 4 anders
 * als nach 5 ("3 mapy", "5 map"). Welche Zahl das ist, sagt Intl.PluralRules
 * mit der Kategorie "few"; pl nimmt sie auch bei 22 bis 24, cs nicht. Der
 * Schluessel `FolderIntroFew` steht in jeder Sprachdatei, eigen nur in pl und
 * cs, sonst mit dem Text der Mehrzahl, damit ru, das "few" ebenfalls kennt,
 * unveraendert bleibt. Fehlt er, faellt der Satz auf die Mehrzahl zurueck.
 * Die Einzahl bleibt an n === 1 und nicht an "one", sonst laese ru bei 21 die
 * Einzahl.
 */
export function ordnerEinleitung(n, sprache = globalThis.game?.i18n?.lang) {
  const form = zahlform(n, sprache)
  if (form === "eins") return formatiere("BENEOS.Stream.Offline.FolderIntro", { n }, "{n} map will be fetched for offline use.")
  const mehrzahl = formatiere("BENEOS.Stream.Offline.FolderIntroPlural", { n }, "{n} maps will be fetched for offline use.")
  return form === "wenige" ? formatiere("BENEOS.Stream.Offline.FolderIntroFew", { n }, mehrzahl) : mehrzahl
}

let stilGesetzt = false

/**
 * Die Markierung, in der Zustandsfarbe des Hauses.
 *
 * Ein Streifen links statt eines Rahmens: die Zeilen der Seitenleiste stehen
 * dicht, und ein umlaufender Rahmen laesst eine markierte Zeile groesser
 * wirken als ihre Nachbarn, was die Liste beim Blaettern unruhig macht. Der
 * Farbton ist derselbe, den das Cloud-Fenster fuer installierte Zeilen
 * benutzt (`beneos-cloud.css`, `.bc-bundle-member.is-installed`).
 */
function ensureStyle() {
  if (stilGesetzt) return
  stilGesetzt = true
  const style = document.createElement("style")
  style.textContent = `
    .${KLASSE} {
      box-shadow: inset 3px 0 0 0 var(--bc-success);
    }
    /* Der Eintrag, der nicht mehr ins Kontingent passt: sichtbar, aber
       erkennbar nicht zum Klicken. Der Klick fuehrt trotzdem irgendwohin,
       naemlich zu einer Erklaerung mit Zahlen. */
    #context-menu li.beneos-offline-voll,
    .beneos-offline-voll {
      color: var(--bc-text-muted);
    }
    /* Die Regel fuer das Symbol im Eintrag ist weg, weil die Eintraege seit
       dem 2026-08-31 keines mehr tragen. */

    .${KLASSE} .entry-name::after,
    .${KLASSE} .scene-name::after {
      content: "";
      display: inline-block;
      width: 6px; height: 6px;
      margin-left: 6px;
      vertical-align: 1px;
      border-radius: 50%;
      background: var(--bc-success);
    }

    /* Die Vorschau vor dem Ordnergriff. Bewusst schmucklos: sie hat genau eine
       Aufgabe, naemlich eine Zahl zu zeigen, bevor Gigabyte fliessen.
       Grund und Schrift setzt sie selbst (stre-T-857): die Token unten sind
       fuer dunklen Grund gemacht, und unter einem V1-Dialog erbte der
       Kartenname Foundrys Schwarz auf Pergament. Seit dem Wechsel auf den
       Beneos-Bestaetigungsdialog bleibt die Regel, damit die Vorschau in
       keinem Fenster vom Grund des Fensters abhaengt. */
    .beneos-offline-vorschau {
      background: var(--bc-bg-panel); color: var(--bc-text);
      padding: var(--bc-space-2) var(--bc-space-3); border-radius: var(--bc-edge);
    }
    .beneos-offline-vorschau .bo-liste {
      list-style: none; margin: 6px 0; padding: 0;
      max-height: 220px; overflow-y: auto;
      scrollbar-width: thin; scrollbar-color: var(--bc-border-control) transparent;
      /* Der Rahmen eines Scrollbereichs ist Nicht-Text und braucht 3:1
         (stre-T-857); die Haarlinie --bc-border hatte 1.2:1. */
      border: 1px solid var(--bc-border-control); border-radius: var(--bc-edge);
    }
    .beneos-offline-vorschau .bo-liste li {
      display: flex; justify-content: space-between; gap: 12px;
      padding: 3px 8px; font-size: 0.92em;
    }
    .beneos-offline-vorschau .bo-liste li:nth-child(even) {
      background: var(--bc-card);
    }
    /* Ziffern in einer Spalte muessen untereinander stehen, sonst laesst sich
       die Liste nicht ueberfliegen. */
    .beneos-offline-vorschau .bo-menge {
      font-variant-numeric: tabular-nums; color: var(--bc-text-muted); white-space: nowrap;
    }
    .beneos-offline-vorschau .bo-summe {
      display: flex; align-items: baseline; gap: 8px; margin: 8px 0 4px;
    }
    .beneos-offline-vorschau .bo-summe strong { font-size: 1.15em; }
    .beneos-offline-vorschau .bo-summe span { color: var(--bc-text-muted); font-size: 0.92em; }
    .beneos-offline-vorschau .bo-hinweis { margin: 2px 0; font-size: 0.88em; color: var(--bc-text-muted); }
    .beneos-offline-vorschau .bo-warnung {
      margin: 6px 0 0; padding: 5px 8px; font-size: 0.9em;
      color: var(--bc-error);
      background: var(--bc-error-bg);
    }
  `
  document.head.appendChild(style)
}

/**
 * Die Markierung an allen Eintraegen setzen, die dieser Aufruf sieht.
 *
 * Bewusst tolerant gegenueber der Form des zweiten Hook-Arguments: Foundry
 * reicht es je nach Fassung und App als Element, als jQuery-Objekt oder gar
 * nicht durch. Fehlt es, wird das ganze Dokument abgesucht, was bei einer
 * Handvoll Listeneintraegen nicht ins Gewicht faellt.
 */
function markiere(html) {
  if (!streamEnabled()) return
  ensureStyle()
  const wurzel = (html instanceof HTMLElement) ? html
    : (html?.[0] instanceof HTMLElement) ? html[0]
    : document
  for (const li of wurzel.querySelectorAll?.("[data-entry-id], [data-scene-id]") ?? []) {
    const id = li.dataset?.entryId || li.dataset?.sceneId
    if (!id) continue
    const z = zustandAusCache(id)
    li.classList.toggle(KLASSE, Boolean(z?.zugesagt))

    // Der Streifen sagt DASS etwas offline liegt, der Tooltip sagt WAS und wie
    // viel. Ohne ihn muss der Spielleiter das Vorratsfenster oeffnen, um zu
    // erfahren, ob die gruene Markierung an dieser Zeile seine 400 MB oder
    // seine 40 kostet.
    //
    // Gesetzt wird `data-tooltip` an derselben Stelle wie die Klasse, weil
    // Foundry die Liste bei jeder Dokumentaenderung vollstaendig neu zeichnet
    // und beides sonst gemeinsam verschwaende.
    if (z?.zugesagt && z.karte) {
      li.dataset.tooltip = formatiere("BENEOS.Stream.Offline.SceneTooltip",
        { name: z.karte.name, size: menge(z.karte.bytes) },
        "Available offline: {name} ({size})")
    } else if (li.dataset?.tooltip?.startsWith?.("Available offline")
            || li.dataset?.beneosOfflineTip === "1") {
      // Nur den eigenen Tooltip zurueckziehen. Ein fremder, den Foundry oder
      // ein anderes Modul gesetzt hat, bleibt stehen.
      delete li.dataset.tooltip
    }
    if (z?.zugesagt && z.karte) li.dataset.beneosOfflineTip = "1"
    else delete li.dataset.beneosOfflineTip
  }
}

/*
 * Die Ordnerdialoge laufen im Beneos-Bestaetigungsdialog (stre-T-857): Rahmen,
 * Kopf und Knopfleiste kommen aus `.beneos-confirm` in css/beneos-cloud.css,
 * die Hauptaktion in Gold. Foundrys V1-Dialog brachte grauen Denim-Rahmen und
 * graue Knoepfe ("nicht Windows-grau", Betreiberurteil zum Bild von b57a2a31).
 * Ja und Nein tragen `icon: ""`: DialogV2.confirm setzt sonst Haken und Kreuz
 * neben die Beschriftung, und Icons neben Text sind verboten (Abnahme zum Bild
 * von 11f145d5). Ein leerer Wert reicht, Foundry haengt das <i> nur bei einem
 * wahren `icon` an.
 */
const BESTAETIGUNG = ["dialog", "app", "window-app", "beneos-cloud-app", "beneos-confirm"]

/**
 * Der Ordner, mit Vorschau vor dem Zugriff.
 *
 * DIE VORSCHAU IST DIE BEDINGUNG, NICHT DIE HOEFLICHKEIT.
 *
 * Ein Release wiegt zwischen 0,4 und 2,0 GB, das Kontingent beginnt bei drei.
 * Ein Fehlgriff raeumt damit das halbe Kontingent aus, und zurueckzunehmen
 * kostet zwar nichts, aber der zweite Griff kostet dieselben Bytes noch
 * einmal. Deshalb steht vor dem Holen, was es kostet und was danach frei ist.
 *
 * Passt es nicht, wird nicht abgebrochen, sondern die Zahl gezeigt und der
 * Knopf gesperrt: der Spielleiter soll sehen, ob eine einzige Freigabe genuegt
 * oder ob er umplanen muss.
 */
async function ordnerDialog(szenen, { titelSchluessel, titelErsatz } = {}) {
  // In einer Download-Welt gibt es keinen Vorrat (stre-T-056 Teil D). Der
  // Hinweis kommt VOR der Vorschau: sonst saehe der Spielleiter erst MB-Zahlen
  // und einen Ja-Knopf und danach "0 of n". Deckt Ordner und Release-Kachel.
  if (offlineVorratAus()) {
    ui.notifications?.warn(localize("BENEOS.Stream.Offline.DownloadWorld", DOWNLOAD_WELT_TEXT))
    return
  }
  // Der Bestaetigungsdialog nimmt dem Inhalt jeden Abstand; Grund, Abstand und
  // Listenstil kommen nur aus diesem Stil, also vor dem Oeffnen einhaengen.
  ensureStyle()
  const v = await szenenVorschau(szenen)
  if (!v.karten.length) {
    ui.notifications?.info(localize("BENEOS.Stream.Offline.FolderEmpty",
      "No streamed Beneos maps in this folder."))
    return
  }

  const zeilen = v.karten.filter(k => !k.zugesagt)
    .sort((a, b) => (b.bytes || 0) - (a.bytes || 0))
    .map(k => `<li><span>${foundry.utils.escapeHTML?.(k.name) ?? k.name}</span>`
            + `<span class="bo-menge">${menge(k.bytes)}</span></li>`).join("")

  const hinweise = []
  if (v.schonDa > 0) {
    hinweise.push(formatiere("BENEOS.Stream.Offline.FolderAlready", { n: v.schonDa },
      "{n} of them are already offline and cost nothing more."))
  }
  // Kein Hinweis zu den Kreaturen: sie kosten kein Kontingent und werden still
  // mitgeladen (Betreiberentscheide 04.12. und 05.12.2026, stre-T-844 und
  // stre-T-870). Die Vorschau rechnet die Kreaturen weiter, der Dialog nennt sie nicht.
  if (v.ohneKarte > 0) {
    // Szenen ohne bekannte Karte sind der Normalfall bei allem, was nicht von
    // Beneos kommt. Sie zu verschweigen liesse den Spielleiter raten, warum
    // die Zahl nicht zu seinem Ordner passt.
    hinweise.push(formatiere("BENEOS.Stream.Offline.FolderSkipped", { n: v.ohneKarte },
      "{n} scenes are not streamed Beneos maps and stay untouched."))
  }

  const inhalt = `
    <div class="beneos-offline-vorschau">
      <p>${ordnerEinleitung(v.offen)}</p>
      <ul class="bo-liste">${zeilen}</ul>
      <p class="bo-summe">
        <strong>${menge(v.bytes)}</strong>
        <span>${formatiere("BENEOS.Stream.Offline.FolderFree", { free: menge(v.frei) }, "of {free} free")}</span>
      </p>
      ${hinweise.map(h => `<p class="bo-hinweis">${h}</p>`).join("")}
      ${v.passt ? "" : `<p class="bo-warnung">${localize("BENEOS.Stream.Offline.FolderTooBig",
        "This does not fit your offline quota. Remove other maps first.")}</p>`}
    </div>`

  const bestaetigt = await foundry.applications.api.DialogV2.confirm({
    window: { title: localize(titelSchluessel || "BENEOS.Stream.Offline.FolderTitle",
      titelErsatz || "Keep this folder offline?") },
    classes: BESTAETIGUNG,
    content: inhalt,
    // Passt der Ordner nicht ins Kontingent, ist Ja gesperrt (Kopfkommentar);
    // die Wache unten bleibt fuer den Fall, dass Foundry die Sperre nicht kennt.
    yes: { default: false, disabled: !v.passt, icon: "" }, no: { default: true, icon: "" },
  })
  if (!bestaetigt) return
  if (!v.passt) return   // Der Knopf laesst sich klicken, die Grenze bleibt.

  let zaehler = 0
  const bericht = await szenenZusagen(szenen, {
    onProgress: ({ index, gesamt, name }) => {
      // Eine Meldung je Karte waere bei dreissig Karten eine Lawine. Nur jede
      // fuenfte, und die erste immer, damit der Spielleiter sieht, dass etwas
      // laeuft.
      if (index === 0 || ++zaehler % 5 === 0) {
        ui.notifications?.info(formatiere("BENEOS.Stream.Offline.FolderProgress",
          { i: index + 1, n: gesamt, name },
          "Fetching {i} of {n}: {name}"))
      }
    },
  })

  if (bericht.abbruch) {
    // Scheiterte nur eine Welteinstellung (Verzeichnis oder Gemeinschaftsvorrat),
    // sagt der Abbruch allein nicht, warum die Karte fehlt; ein zweiter Versuch
    // kann gelingen (MO-163), sonst hilft ein Spielleiter mit dem Recht (MO-201).
    if (bericht.abbruch.grund === "nicht-gespeichert") {
      ui.notifications?.warn(formatiere("BENEOS.Stream.Offline.KeepFailedNotSaved",
        { name: bericht.abbruch.name },
        "\"{name}\" was not kept: this world's offline settings could not be saved. Try again, or ask a Gamemaster who can modify configuration settings."))
    }
    ui.notifications?.warn(formatiere("BENEOS.Stream.Offline.FolderPartial",
      { name: bericht.abbruch.name, n: bericht.geholt, g: bericht.gesamt, size: menge(bericht.bytes) },
      "Stopped at '{name}'. {n} of {g} maps are offline ({size})."))
    return
  }
  ui.notifications?.info(formatiere("BENEOS.Stream.Offline.FolderDone",
    { n: bericht.geholt, size: menge(bericht.bytes) },
    "{n} maps are available offline ({size})."))
}

/** Alles unter einem Ordner wieder freigeben, nach Rueckfrage. */
async function ordnerFreigeben(szenen, { titelSchluessel, titelErsatz } = {}) {
  const v = await szenenVorschau(szenen)
  const dran = v.karten.filter(k => k.zugesagt)
  if (!dran.length) return
  ensureStyle()

  const bytes = dran.reduce((s, k) => s + (Number(k.bytes) || 0), 0)
  const bestaetigt = await foundry.applications.api.DialogV2.confirm({
    window: { title: localize(titelSchluessel || "BENEOS.Stream.Offline.ReleaseFolderTitle",
      titelErsatz || "Remove offline data?") },
    classes: BESTAETIGUNG,
    content: `<div class="beneos-offline-vorschau"><p>${formatiere("BENEOS.Stream.Offline.ReleaseFolderBody",
      { n: dran.length, size: menge(bytes) },
      "{n} maps ({size}) will be removed from this browser. They keep streaming as before.")}</p></div>`,
    yes: { default: false, icon: "" }, no: { default: true, icon: "" },
  })
  if (!bestaetigt) return

  const b = await szenenLoesen(szenen)
  // Nur, wenn etwas geloest wurde. Scheitert das Speichern fuer alle Karten,
  // stuende sonst "0 maps were removed" als Erfolg neben der Warnung.
  if (b.geloest > 0) {
    ui.notifications?.info(formatiere("BENEOS.Stream.Offline.ReleaseFolderDone", { n: b.geloest },
      "{n} maps were removed and stream again."))
  }
  // Karten, die bleiben, weil das Verzeichnis der Welt nicht gespeichert
  // werden konnte. Ohne diesen Satz stuende nur die kleinere Zahl da, und der
  // Spielleiter haette keinen Grund dafuer (MO-164).
  if (b.nichtGespeichert > 0) {
    ui.notifications?.warn(formatiere("BENEOS.Stream.Offline.ReleaseFolderNotSaved", { n: b.nichtGespeichert },
      "{n} maps could not be removed: the world's list of offline maps could not be saved. They stay available offline."))
  }
}

/**
 * Der Rechtsklick auf ein Release, von aussen aufrufbar.
 *
 * Das Cloud-Fenster ruft ihn an seinen Release-Kacheln auf. Er reicht die
 * Szenen des Release in dieselben zwei Dialoge, die der Ordner benutzt: eine
 * Vorschau mit Zahlen, dann Karte fuer Karte. Ein eigener Weg fuer das
 * Cloud-Fenster waere ein zweiter Ort, an dem dasselbe Release anders
 * gerechnet werden koennte.
 *
 * @param {object[]} szenen  die Szenen des Release, aus dem Installationsvermerk
 * @param {"halten"|"loesen"} was
 */
export async function releaseOfflineSchalten(szenen, was) {
  if (!Array.isArray(szenen) || !szenen.length) {
    ui.notifications?.info(localize("BENEOS.Stream.Offline.ReleaseEmpty",
      "This release has no streamed scenes in this world."))
    return
  }
  if (was === "loesen") {
    return ordnerFreigeben(szenen, {
      titelSchluessel: "BENEOS.Stream.Offline.ReleaseFolderTitle",
      titelErsatz: "Remove offline data?",
    })
  }
  return ordnerDialog(szenen, {
    titelSchluessel: "BENEOS.Stream.Offline.ReleaseTitle",
    titelErsatz: "Keep this release offline?",
  })
}

export function installStreamSceneUi() {
  Hooks.on("getSceneContextOptions", (app, options) => {
    // Nur der Spielleiter, und nur mit Schluessel. Ein Spieler kann nichts
    // offline nehmen: das Kontingent haengt am Konto des Weltbesitzers. Und
    // nur mit dem Recht, Einstellungen zu aendern, denn der Vorrat steht in
    // Welteinstellungen (MO-209, `offlineSchreibrecht`).
    if (!offlineSchreibrecht()) return options

    const zustandVon = li => zustandAusCache(szeneAusMenue(li))

    // KEIN SYMBOL. Betreibervorgabe vom 31.08.2026: Icons sind in diesen
    // Menues nicht vorgesehen. Foundrys Schnittstelle verlangt das Feld
    // trotzdem, deshalb steht dort eine leere Zeichenkette und kein Bild.
    const eintrag = (schluessel, ersatz, wennZugesagt) => ({
      name: localize(schluessel, ersatz),
      label: localize(schluessel, ersatz),
      icon: "",
      condition: li => {
        if (!streamEnabled()) return false
        const z = zustandVon(li)
        return Boolean(z?.bekannt) && Boolean(z.zugesagt) === wennZugesagt
      },
      callback: li => {
        const id = szeneAusMenue(li)
        // Foundry wartet den Menuerueckruf nicht ab (stre-T-125).
        if (id) schalteKarte(id).catch((e) => console.warn("Beneos Stream | Offline schalten abgebrochen:", e))
      },
    })

    const halten = eintrag("BENEOS.Stream.Offline.Keep", "Keep offline", false)
    // "Stream again" beschrieb die Folge, nicht die Handlung, und liess offen,
    // ob dabei etwas verschwindet. "Remove Offline Data" sagt, was passiert:
    // die Dateien gehen weg, die Karte laeuft danach wieder ueber die Leitung.
    // Betreiberentscheidung vom 30.08.2026.
    const loesen = eintrag("BENEOS.Stream.Offline.Release", "Remove Offline Data", true)

    // Passt die Karte nicht mehr ins Kontingent, erscheint derselbe Eintrag
    // rot und untaetig, statt zu fehlen. Ein fehlender Eintrag sieht aus wie
    // ein Defekt; ein roter erklaert sich. Dasselbe Muster benutzt das Modul
    // schon fuer die Static-Umschaltung ohne Standbild.
    // In einer Download-Welt zaehlt das Kontingent nicht: dort steht der
    // gewoehnliche Eintrag, und sein Rueckruf sagt, warum nichts geht
    // (stre-T-056 Teil D). Der rote Eintrag naennte den falschen Grund.
    const grundBedingung = halten.condition
    halten.condition = li => grundBedingung(li) && (offlineVorratAus() || zustandVon(li)?.passt !== false)
    const zuGross = {
      name: localize("BENEOS.Stream.Offline.Keep", "Keep offline"),
      label: localize("BENEOS.Stream.Offline.Keep", "Keep offline"),
      icon: "",
      classes: "beneos-offline-voll",
      condition: li => grundBedingung(li) && !offlineVorratAus() && zustandVon(li)?.passt === false,
      callback: li => {
        const z = zustandVon(li)
        const mb = n => Math.round((n || 0) / 1048576)
        ui.notifications?.warn(game.i18n.format("BENEOS.Stream.Offline.QuotaExceeded",
          { name: z?.karte?.name || "", needs: mb(z?.karte?.bytes), free: mb(z?.frei) })
          || `This map needs ${mb(z?.karte?.bytes)} MB, but only ${mb(z?.frei)} MB of your offline `
           + `quota is free. Release another map first.`)
      },
    }

    options.push(halten, zuGross, loesen)
    return options
  })

  // Der Ordner. Zwei Eintraege, wie bei der Szene, nur fuer alles darunter.
  //
  // `getFolderContextOptions` ist ein GEMEINSAMER Hook aller Verzeichnisse:
  // er feuert auch fuer Akteure, Gegenstaende und Journale. Die Bedingung
  // prueft deshalb den Dokumenttyp des Ordners, nicht nur, ob Streaming laeuft.
  Hooks.on("getFolderContextOptions", (app, options) => {
    if (!offlineSchreibrecht()) return options

    const ordnerVon = li => {
      const el = (li instanceof HTMLElement) ? li : li?.[0]
      const id = el?.dataset?.folderId || el?.closest?.("[data-folder-id]")?.dataset?.folderId
      const f = id ? game.folders?.get(id) : null
      return (f?.type === "Scene") ? f : null
    }

    // Der Ordner traegt seinen Zustand nicht selbst; er ergibt sich aus den
    // Szenen darunter. Die stehen im vorgewaermten Zustand, also laesst sich
    // das synchron beantworten, wie die `condition` es verlangt.
    const zaehlung = folder => {
      let bekannt = 0, zugesagt = 0
      for (const s of szenenImOrdner(folder)) {
        const z = zustandAusCache(String(s.id))
        if (!z?.bekannt) continue
        bekannt++
        if (z.zugesagt) zugesagt++
      }
      return { bekannt, zugesagt }
    }

    options.push({
      name:  localize("BENEOS.Stream.Offline.KeepFolder", "Keep all offline"),
      label: localize("BENEOS.Stream.Offline.KeepFolder", "Keep all offline"),
      icon:  "",
      condition: li => {
        if (!streamEnabled()) return false
        const f = ordnerVon(li); if (!f) return false
        const z = zaehlung(f)
        // Kurz nach dem Weltstart ist der Cache noch kalt (stre-T-858). Ein
        // fehlender Punkt saehe aus wie ein Defekt; ein zu frueh gezeigter
        // schadet nicht, weil der Dialog ueber `szenenVorschau` selbst rechnet.
        return (z.bekannt > 0 && z.zugesagt < z.bekannt) || ordnerNochKalt(szenenImOrdner(f))
      },
      callback: li => {
        const f = ordnerVon(li)
        if (f) ordnerDialog(szenenImOrdner(f)).catch((e) => console.warn("Beneos Stream | Ordner offline nehmen abgebrochen:", e))
      },
    })

    options.push({
      name:  localize("BENEOS.Stream.Offline.ReleaseFolder", "Remove Offline Data"),
      label: localize("BENEOS.Stream.Offline.ReleaseFolder", "Remove Offline Data"),
      icon:  "",
      condition: li => {
        if (!streamEnabled()) return false
        const f = ordnerVon(li); if (!f) return false
        return zaehlung(f).zugesagt > 0
      },
      callback: li => {
        const f = ordnerVon(li)
        if (f) ordnerFreigeben(szenenImOrdner(f)).catch((e) => console.warn("Beneos Stream | Ordner freigeben abgebrochen:", e))
      },
    })

    return options
  })

  // Die Markierung bei jedem Zeichnen neu setzen. Beide Orte, weil dieselbe
  // Szene in der Seitenleiste und in der Navigationszeile steht.
  Hooks.on("renderSceneDirectory", (app, html) => markiere(html))
  Hooks.on("renderSceneNavigation", (app, html) => markiere(html))

  // Nach einer Installation kann eine Szene dazugekommen sein, die das Modul
  // noch nicht kennt. Der Warmlauf fasst mehrere Aufrufe selbst zusammen.
  Hooks.on("beneos.releaseInstalled", () => {
    warmeZustaende().then(() => { try { ui.scenes?.render() } catch (_) { } }).catch(() => { })
  })
}
