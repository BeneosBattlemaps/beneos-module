/********************************************************************************* */
// Beneos Analytics - client-side telemetry collector.
//
// Pseudonymous, GM-only, opt-out (default on). Events are queued in memory,
// flushed to https://beneos.cloud/api-analytics.php in batches every 15 minutes
// (or when the queue grows past 50 events, or on tab-unload via a keepalive
// request; the interval said 5 minutes here long after it had become 15).
// A localStorage backup guards against hard world-closes. Every call path is
// wrapped so a telemetry failure can never break the world.
//
// Identity: each batch carries the world-scoped `beneos-cloud-foundry-id`
// (a random pseudonym) in the JSON body, never in the address (MO-064). The server resolves the cloud user_id when the GM is
// logged in, so several worlds of one person can be correlated without PII.
/********************************************************************************* */

import { BeneosUtility } from "./beneos_utility.js";
import { sceneMainLevel } from "./beneos-scene-levels.mjs";
// Resolves a scene id back to the asset it was installed from. No import
// cycle: install-state pulls in beneos_utility, and nothing in that chain
// reaches back here.
import { BeneosInstallState } from "./cloud-v2/beneos-install-state.mjs";
import { beneosReleaseAlias } from "./cloud-v2/beneos-release-aliases.mjs";

const ANALYTICS_ENDPOINT = "https://beneos.cloud/api-analytics.php";
// 15 min instead of 5: the ingest is the most frequent recurring request per
// world and events are not time-critical (OVH DB budget, plan 2026-07-04).
const FLUSH_INTERVAL_MS = 15 * 60 * 1000;
const SESSION_SAMPLE_MS = 60 * 1000;
const QUEUE_FLUSH_THRESHOLD = 50;
const MAX_BATCH = 50;
// fetch with keepalive caps the request body at 64 KB. MAX_BATCH events at
// PAYLOAD_MAX each stay under that, but only just, and going over makes fetch
// throw and take the batch with it. Leave a margin and shrink rather than lose.
const KEEPALIVE_MAX_BYTES = 60 * 1024;
// Der Weg beim Verstecken des Reiters haengt an keinem Takt: er feuert bei
// jedem Alt-Tab. Ohne Mindestabstand ist das ein Fremdaufruf je Reiterwechsel.
const KEEPALIVE_MIN_GAP_MS = 60 * 1000;
const MAX_BACKUP = 200;
const MAX_QUEUE = 300;          // hard cap on the in-memory queue
const MAX_FLUSH_FAILURES = 3;   // consecutive failures before the session circuit-breaks
const ERROR_THROTTLE_MS = 60 * 1000;
// How far down an error's `cause` chain we look. Three is enough for Foundry's
// single wrapping layer plus room to spare, and it is a hard stop: `cause` is
// caller-supplied and can be cyclic or arbitrarily deep.
const ERROR_CAUSE_MAX_LINKS = 3;
// The location Foundry passes for BOTH canvas failure branches
// (`client/canvas/board.mjs`, texture loading at :1193 and group draw at :1219
// in V14). Measured, not assumed: they share the location and differ only in
// the message.
const CANVAS_DRAW_LOCATION = "Canvas#draw";
// A failed canvas draw repeats for the rest of the session, so the 60-second
// throttle alone would keep sending it for hours. Three is enough to see that
// it happened and that it kept happening; the fourth would tell us nothing new
// and it is a foreign world's failure travelling on our budget.
const CANVAS_ERRORS_PER_SESSION = 3;
const ACTOR_MODIFY_THROTTLE_MS = 30 * 1000;
const BACKUP_KEY = "beneos-analytics-queue-backup";
const BREADCRUMB_MAX = 5;                         // last N event types kept for error context
const CODEX_THROTTLE_MS = 10 * 60 * 1000;         // same creature+section max once per 10 min
const SPELL_CAST_SESSION_CAP = 20;                // per spell key per session (macro-spam guard)
const ITEM_ADD_WINDOW_MS = 5 * 1000;              // bulk-import aggregation window
const SCENE_TIME_MIN_S = 60;                      // ignore sub-minute visits
const SCENE_TIME_CAP_S = 6 * 3600;                // idle/overnight cap per visit
// Actor types that count as a player character, lowercased. Not a guess: every
// entry beyond "character" was observed in the field on a player-owned actor in
// a world that reported party_size 0. See _partySnapshot.
const PC_ACTOR_TYPES = new Set([
  "character", "player", "playercharacter", "pc", "hero", "protagonist",
  "vampire", "mortal", "werewolf", "mage"
]);

const MODINV_INTERVAL_MS = 7 * 24 * 3600 * 1000;  // module inventory at most weekly
// Chunk budget for the module inventory.
//
// This said 1800 and the comment said "stay under the server payload cap",
// which was true of the SERVER cap (2000) and wrong about the CLIENT one
// (PAYLOAD_MAX, 1000). Every chunk that actually filled up was therefore
// discarded before it was ever sent. Measured on 2026-08-17: 476 of 751
// module_inventory events arrived empty, 63 percent.
const MODINV_CHUNK_JSON_MAX = 900;                // must stay under PAYLOAD_MAX
// Events suppressed while the getting-started tour auto-installs its creature,
// so the scripted install does not read as organic play.
const TOUR_SUPPRESSED_EVENTS = new Set([
  "canvas_drop_local", "canvas_drop_cloud", "combat_add", "combat_remove",
  "actor_modify_name", "actor_modify_stats", "install_initiated"
]);

export class BeneosAnalytics {

  static queue = []
  static _started = false
  static _worldIdHash = ""
  static _flushTimer = null
  static _sessionSampler = null
  static _sessionStart = 0
  static _maxPlayerCount = 0
  static _distinctScenes = new Set()
  static _errorThrottle = new Map()       // fingerprint -> last emit ts
  static _canvasErrorsSent = 0            // canvas-draw failures sent this session, see CANVAS_ERRORS_PER_SESSION
  static _actorModifyThrottle = new Map() // actorId -> last emit ts
  static _flushing = false
  static _consecutiveFailures = 0
  static _disabledForSession = false
  static _unloadDone = false               // Sitzungsabschluss genau einmal
  static _breadcrumbs = []                 // last N {t, ts} event types (error context)
  static _codexThrottle = new Map()        // "tokenKey|section" -> last emit ts
  static _spellCastCounts = new Map()      // spellKey -> casts this session
  static _itemAddBuffer = new Map()        // "slug|parentType" -> count (5s window)
  static _itemAddTimer = null
  static _combats = new Map()              // combatId -> { battlemapKey, roster: Map }
  static _currentScene = null              // { key, assetId, ts } for time-on-map deltas
  static _activeSceneHash = null           // hash of the active scene, for mid-play events
  static suppressTourTracking = false      // set by the tour auto-install

  /********************************************************************************** */
  static moduleId() { return BeneosUtility.moduleID() }

  static moduleVersion() {
    try { return game.modules.get(this.moduleId())?.version || "" } catch (_) { return "" }
  }

  static getFoundryId() {
    try { return game.settings.get(this.moduleId(), "beneos-cloud-foundry-id") || "" } catch (_) { return "" }
  }

  /**
   * Die Kennung, unter der ein Stapel gesendet wird.
   *
   * Angemeldet: die echte Cloud-Kennung, unveraendert wie bisher.
   * Nicht angemeldet: `anon:` plus eine gewuerfelte, in der Welt abgelegte
   * Kette.
   *
   * WARUM DAS PRAEFIX. Eine anonyme Kennung darf niemals zufaellig auf ein
   * echtes Konto treffen, und beide Arten muessen auf den ersten Blick
   * unterscheidbar sein, ohne dass jemand nachschlagen muss. Der Server
   * ueberspringt fuer `anon:` die Kontoaufloesung ganz, statt sie ins Leere
   * laufen zu lassen: sonst waechst dort spaeter eine Ersatzregel und ordnet
   * die Zeilen doch jemandem zu.
   *
   * WARUM SIE ERHALTEN BLEIBT. Ohne Ablage in der Welt zaehlte dieselbe Welt
   * jeden Abend als neue, und die Zahl "wie viele Welten laufen ohne Konto"
   * waere die Zahl der Sitzungen. Die Kennung wird beim Anmelden NICHT
   * geloescht: eine spaetere Anmeldung soll die anonyme Zeit derselben Welt
   * zuordenbar machen (so entschieden am 2026-08-24), und dafuer muss sie
   * ueberleben.
   *
   * Gibt "" nur zurueck, wenn das Setting nicht erreichbar ist. Dann bleibt
   * der Stapel liegen wie zuvor.
   */
  static getSendeKennung() {
    const echt = this.getFoundryId()
    if (echt) return echt
    try {
      let anon = game.settings.get(this.moduleId(), "beneos-analytics-anon-id") || ""
      if (!anon) {
        anon = foundry.utils.randomID(32)
        // Nicht abgewartet: die Kennung liegt bereits in der Variablen, und
        // der Stapel soll nicht auf einen Datenbankschreibvorgang warten.
        // Schlaegt das Schreiben fehl, wuerfelt die naechste Sitzung neu; das
        // kostet eine doppelt gezaehlte Welt, keinen verlorenen Stapel.
        game.settings.set(this.moduleId(), "beneos-analytics-anon-id", anon)
          .catch(() => {})
      }
      return `anon:${anon}`
    } catch (_) { return "" }
  }

  static isEnabled() {
    try {
      if (!game.user?.isGM) return false
      // Dev instances run the internal beneos-dev tools module (only developers
      // have it). Never send telemetry from such a world, so development noise and
      // deliberately provoked errors stay out of the production analytics.
      if (game.modules?.get("beneos-dev")?.active) return false
      // Same reasoning for the streaming beta: a world running it produces
      // errors and timings that describe the beta, not the product, and mixing
      // them into the live figures would corrupt exactly the numbers the beta
      // is meant to be judged against.
      if (globalThis.BeneosStream?.enabled()) return false
      return !!game.settings.get(this.moduleId(), "beneos-analytics-enabled")
    } catch (_) { return false }
  }

  /********************************************************************************** */
  // Lifecycle. Called once from the module `ready` hook for the GM only.
  static async start() {
    if (this._started) return
    this._started = true
    try {
      const raw = window.localStorage?.getItem(BACKUP_KEY)
      if (raw) {
        const arr = JSON.parse(raw)
        if (Array.isArray(arr) && arr.length) this.queue.unshift(...arr.map(e => this._ohneFigurennamen(e)))
        window.localStorage.removeItem(BACKUP_KEY)
      }
    } catch (_) { /* corrupt backup, ignore */ }

    this._worldIdHash = await this._sha256(game.world?.id || "")
    this._sessionStart = Date.now()

    this._flushTimer = setInterval(() => this.flush(), FLUSH_INTERVAL_MS)
    this._sessionSampler = setInterval(() => this._sampleSession(), SESSION_SAMPLE_MS)
    this._sampleSession()

    // DREI HAKEN, UND ZWEI VERSCHIEDENE HANDLUNGEN. DER UNTERSCHIED IST HIER
    // DAS GANZE THEMA.
    //
    // `beforeunload` feuert beim gewollten Schliessen. Es feuert NICHT, wenn
    // der Browser einen Hintergrundtab verwirft oder Foundry abstuerzt. Genau
    // dann gehen die Ereignisse verloren, die es nur einmal je Sitzung gibt:
    // session_player_count, das letzte scene_time, ein laufendes
    // combat_encounter. `pagehide` deckt das ab.
    //
    // `visibilitychange` auf hidden feuert bei etwas voellig anderem: bei
    // jedem Reiterwechsel, jedem Minimieren, jedem Alt-Tab. Das ist KEIN
    // Sitzungsende. Wer es als eines behandelt, richtet drei Schaeden an, und
    // zwar bei jedem Spielleiter, der einmal in ein anderes Fenster schaut:
    //
    //   1. session_player_count ginge mit einer viel zu kurzen Dauer raus.
    //   2. _closeSceneTime() setzt _currentScene auf null. Danach wird bis
    //      zum naechsten canvasReady KEINE Spielzeit mehr gemessen. Bleibt
    //      der Spielleiter auf derselben Karte, ist der ganze restliche Abend
    //      weg. Ausgerechnet die Messung, um die es hier geht.
    //   3. Laufende Kaempfe wuerden abgerechnet und aus _combats entfernt,
    //      also mit den Runden bis zum Alt-Tab statt mit denen bis zum Ende.
    //
    // Deshalb: beim Verstecken wird nur GESICHERT, nicht abgeschlossen. Der
    // Abschluss bleibt den beiden Haken vorbehalten, die wirklich ein Ende
    // bedeuten.
    //
    // Was bleibt, ist der Fall, dass ein verworfener Hintergrundreiter auch
    // kein `pagehide` mehr bekommt. Dann fehlt die Sitzungszeile, aber die
    // gesammelten Ereignisse liegen in der Sicherung und gehen beim naechsten
    // Weltstart hinaus. Ein fehlender Abschluss ist verkraftbar, eine
    // erfundene zweite Sitzung nicht.
    window.addEventListener("beforeunload", () => this._onUnload())
    window.addEventListener("pagehide", () => this._onUnload())
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") this._onHide()
    })
    this._installErrorCapture()

    // Backlogged events from a previous session can flush now.
    if (this.queue.length) this.flush()
  }

  /********************************************************************************** */
  // Queue one event. `payload` may carry asset_id / asset_type / bytes which are
  // promoted to dedicated columns; everything else becomes the JSON payload.
  static track(eventType, payload = {}) {
    // `_disabledForSession` stand hier frueher mit und hat nach drei
    // Fehlversuchen auch das AUFZEICHNEN abgeschaltet, nicht nur das Senden.
    // Eine Stoerung um acht Uhr loeschte damit den ganzen Abend danach. Jetzt
    // wird weiter gesammelt, gedeckelt bei MAX_QUEUE, und beim Schliessen ins
    // Backup geschrieben; die naechste Sitzung sendet es nach.
    if (!this.isEnabled()) return
    if (this.suppressTourTracking && TOUR_SUPPRESSED_EVENTS.has(String(eventType))) return
    try {
      // Breadcrumb ring buffer: event types only (no payload), attached to
      // beneos_error so we know what happened right before a failure.
      this._breadcrumbs.push({ t: String(eventType).slice(0, 32), ts: Date.now() })
      if (this._breadcrumbs.length > BREADCRUMB_MAX) this._breadcrumbs.shift()
      this.queue.push(this._buildEvent(eventType, payload))
      // Hard-cap the in-memory queue so a stalled endpoint cannot grow it without
      // bound (the localStorage backup is already capped at MAX_BACKUP).
      if (this.queue.length > MAX_QUEUE) this.queue.splice(0, this.queue.length - MAX_QUEUE)
      if (this.queue.length >= QUEUE_FLUSH_THRESHOLD) this.flush()
    } catch (_) { /* telemetry must never throw into a hook */ }
  }

  // The client-side payload cap. The server discards anything over 2000 bytes,
  // so staying under this keeps events intact end to end.
  static PAYLOAD_MAX = 1000

  static _buildEvent(eventType, payload) {
    const p = payload || {}
    const { asset_id = null, asset_type = null, bytes = null, ...rest } = p
    let data = rest
    try {
      if (JSON.stringify(rest).length > this.PAYLOAD_MAX) data = this._shrink(rest)
    } catch (_) { data = {} }
    return {
      event_type: String(eventType).slice(0, 32),
      ts: Date.now(),
      asset_id: asset_id ? String(asset_id).slice(0, 32) : null,
      asset_type: asset_type ? String(asset_type).slice(0, 16) : null,
      bytes: (typeof bytes === "number" && isFinite(bytes)) ? Math.max(0, Math.round(bytes)) : null,
      payload: data,
      client_version: this.moduleVersion(),
      world_id_hash: this._worldIdHash
    }
  }

  // Shrink an oversized payload instead of throwing it away.
  //
  // WHY THIS EXISTS. The previous line was
  //     if (JSON.stringify(rest).length > 1000) data = { _truncated: true }
  // which replaced the ENTIRE payload with a flag. Measured in the data lake on
  // 2026-08-17: 229 of 13.561 world_party_snapshot events arrived carrying
  // nothing but `_truncated`, so their party size, classes and system were
  // gone; and 476 of 751 module_inventory chunks arrived empty, which is 63
  // percent of everything that event has ever reported.
  //
  // Scalars are what analysis needs and they are tiny. Arrays are what blows
  // the budget. So keep every scalar, then trim the arrays from the largest
  // down until it fits, and say per field how much was dropped. A short list
  // plus an honest count beats a flag that means "we had it and threw it out".
  static _shrink(rest) {
    try {
      const out = {}
      const arrays = []
      for (const [k, v] of Object.entries(rest)) {
        if (Array.isArray(v)) arrays.push([k, v])
        else out[k] = v
      }
      // Largest array first: trimming it frees the most room.
      arrays.sort((a, b) => JSON.stringify(b[1]).length - JSON.stringify(a[1]).length)
      for (const [k, v] of arrays) {
        let keep = v.length
        while (keep > 0) {
          const probe = { ...out, [k]: v.slice(0, keep) }
          if (JSON.stringify(probe).length <= this.PAYLOAD_MAX - 40) break
          keep = keep > 8 ? Math.floor(keep / 2) : keep - 1
        }
        if (keep > 0) out[k] = v.slice(0, keep)
        if (keep < v.length) out[`${k}_dropped`] = v.length - keep
      }
      out._shrunk = true
      // Last resort: even the scalars do not fit. Then say so rather than lie.
      if (JSON.stringify(out).length > this.PAYLOAD_MAX) return { _truncated: true }
      return out
    } catch (_) { return { _truncated: true } }
  }

  /********************************************************************************** */
  // Flush up to MAX_BATCH events. On success they are removed from the queue;
  // on failure they stay queued for the next interval (no retry storm).
  //
  // `final` trennt die beiden Abschlusshaken. Beim Weltschluss erreicht uns
  // keine Antwort mehr, dort wird zuversichtlich geleert. Beim Verstecken des
  // Reiters lebt die Seite weiter, dort wird die Antwort ausgewertet, sonst
  // kostet eine abgelehnte Anfrage einen ganzen Stapel je Alt-Tab.
  static async flush(useBeacon = false, final = false) {
    if (this._disabledForSession) return
    if (!this.queue.length) return
    // Frueher stand hier `getFoundryId()` und ein Abbruch, wenn sie fehlt.
    // Eine nie angemeldete Welt hat damit NIE gesendet, auch kein world_open,
    // und war in jeder Auswertung nicht von einer nicht installierten zu
    // unterscheiden. Jetzt sendet sie unter einer anonymen Kennung; nur wenn
    // auch die nicht zu beschaffen ist, bleibt der Stapel liegen.
    const foundryId = this.getSendeKennung()
    if (!foundryId) return // cannot attribute yet, keep queued

    // One writer at a time, and the guard has to sit in front of BOTH paths.
    // The queue is read with slice and written back by count, so two writers
    // would drop events that were never sent: the tab-hide path would take 50
    // and the running interval flush would then take 50 more on its own "ok".
    if (this._flushing) return

    // MO-064: the ID goes in the JSON body (clou-T-279), so it never lands in
    // an access log on the way.
    const url = `${ANALYTICS_ENDPOINT}?ingest=1`
    const batch = this.queue.slice(0, MAX_BATCH)

    if (useBeacon) return this._flushKeepalive(url, batch, final, foundryId)

    this._flushing = true
    const body = JSON.stringify({ foundryId, events: batch })
    let ok = false
    try {
      const resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
        // Spelled out on purpose. This path worked only because the default
        // happens to be "same-origin", which sends nothing cross-origin. The
        // endpoint answers with a wildcard origin and no allow-credentials,
        // so any credentialed request is refused before it is sent. Same
        // reason as in cloud-v2/beneos-install-state.mjs.
        credentials: "omit"
      })
      ok = !!resp?.ok
    } catch (_) {
      /* network/CORS down: counted as a failure below, queue kept */
    } finally {
      this._flushing = false
    }

    if (ok) {
      this._consecutiveFailures = 0
      this.queue.splice(0, batch.length)
      if (this.queue.length) setTimeout(() => this.flush(), 250)
      return
    }

    this._zaehleFehlschlag()
  }

  // Circuit-breaker: after MAX_FLUSH_FAILURES consecutive failures (unreachable
  // endpoint, CORS block, firewall) stop flushing for the rest of the session so
  // a dead endpoint can never flood the console or grow the queue. A reload
  // starts fresh and retries; if the endpoint is healthy again, it resumes.
  //
  // Its own method because the keepalive path has to count too. While that path
  // ran through sendBeacon it never reported a failure at all, so the breaker
  // could not trip on it no matter how dead the endpoint was.
  static _zaehleFehlschlag() {
    this._consecutiveFailures++
    if (this._consecutiveFailures >= MAX_FLUSH_FAILURES) this._disableForSession()
  }

  /**
   * Fit a batch into the keepalive body limit. Pure: no queue, no network,
   * no clock. Halves the batch until it fits, so an oversized batch shrinks
   * instead of being lost, and returns what should actually go out.
   *
   * fetch rejects a keepalive body over 64 KB. MAX_BATCH events at
   * PAYLOAD_MAX each stay under that, but only just.
   *
   * `foundryId` is measured with the events because it travels in the same
   * body (MO-064). The bench in tools/keepalive-fit-bench omits it.
   */
  static _fitKeepalive(batch, maxBytes = KEEPALIVE_MAX_BYTES, foundryId = undefined) {
    let sendCount = batch.length
    let sendBody = JSON.stringify({ foundryId, events: batch })
    while (sendCount > 1 && new Blob([sendBody]).size > maxBytes) {
      sendCount = Math.floor(sendCount / 2)
      sendBody = JSON.stringify({ foundryId, events: batch.slice(0, sendCount) })
    }
    return { sendCount, sendBody }
  }

  /**
   * The path for the two closing hooks. It used to run through
   * navigator.sendBeacon, which could never work against this endpoint: the
   * Beacon spec pins the credentials mode to "include" and offers no way to
   * turn it off, while beneos.cloud answers with Access-Control-Allow-Origin:
   * * and no Access-Control-Allow-Credentials. Wildcard plus credentials is
   * the one combination every browser refuses, so the preflight failed and
   * the POST was never sent at all. sendBeacon still returned true, because
   * true only means the request was queued, so the events were dropped from
   * the queue on that word and _sichern() then found nothing left to back up.
   * Every closing batch since 14.3.0 was lost that way, session_player_count
   * among them, which exists only in _onUnload and so never arrived once.
   *
   * fetch with keepalive keeps the promise sendBeacon makes, the request
   * outlives the page, and unlike sendBeacon it takes credentials: "omit",
   * which is what makes the wildcard acceptable.
   */
  static _flushKeepalive(url, batch, final, foundryId) {
    // Tab-hide fires on every alt-tab and is bound to no interval. Without a
    // minimum gap this is one call to a foreign system per tab switch.
    const now = Date.now()
    if (!final && this._lastKeepaliveAt && (now - this._lastKeepaliveAt) < KEEPALIVE_MIN_GAP_MS) return
    this._lastKeepaliveAt = now

    const { sendCount, sendBody } = this._fitKeepalive(batch, KEEPALIVE_MAX_BYTES, foundryId)
    // The catch belongs on the request itself. Without it a rejected call
    // becomes an unhandledrejection whose stack points at beneos-module,
    // _installErrorCapture() turns that into a beneos_error event, and the
    // event goes into this very queue: the transport would feed itself.
    const request = fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: sendBody,
      keepalive: true,
      credentials: "omit"
    }).catch(() => null)

    if (final) {
      // The world is closing. No answer can reach us any more, so the batch
      // goes on send rather than on confirmation. Whatever did not fit stays
      // queued and _sichern() puts it in the backup.
      this.queue.splice(0, sendCount)
      return
    }

    // The tab is only hidden, the page lives on and can read the answer.
    this._flushing = true
    request.then(resp => {
      this._flushing = false
      if (resp?.ok) {
        this._consecutiveFailures = 0
        this.queue.splice(0, sendCount)
        return
      }
      this._zaehleFehlschlag()
    })
  }

  static _disableForSession() {
    this._disabledForSession = true
    try { if (this._flushTimer) clearInterval(this._flushTimer) } catch (_) {}
    this._flushTimer = null
    // FRUEHER STAND HIER `this.queue = []` UND EIN removeItem AUF DAS BACKUP.
    //
    // Damit kostete jede unerreichbare Gegenstelle die vollstaendige Sitzung:
    // drei Fehlversuche, und alles Gemessene war weg, auch das, was lange vor
    // der Stoerung entstanden war. Ein Hotelnetz, eine Firewall oder ein
    // kurzer Ausfall unserer Seite loeschte einen Spielabend.
    //
    // Die Sorge dahinter war, dass eine tote Gegenstelle die Warteschlange
    // wachsen laesst. Das erledigt bereits die Deckelung bei MAX_QUEUE: das
    // aelteste faellt heraus, der Speicher bleibt beschraenkt. Es brauchte
    // nie eine Loeschung.
    //
    // Warteschlange und Backup bleiben also stehen. Der Sendeversuch ruht nur
    // bis zum naechsten Weltstart, und dann geht der Rueckstand raus.
    this._sichern()
    try { console.warn("Beneos | analytics endpoint unreachable, telemetry paused for this session (queued for the next one).") } catch (_) {}
  }

  /********************************************************************************** */
  // One-shot events emitted at world-open (GM session start).
  static emitSessionStartEvents() {
    if (!this.isEnabled()) return
    try {
      this.track("world_open", {
        foundry_version: String(game.version || game.data?.version || ""),
        system_id: game.system?.id || "",
        system_version: game.system?.version || "",
        module_version: this.moduleVersion()
      })
      this.track("hosting_environment", { hosting_type: this.detectHostingType() })
      this.track("companion_modules", {
        has_mlt: !!game.modules.get("multilevel-tokens")?.active,
        has_poi_teleport: !!game.modules.get("poi-teleport")?.active,
        has_tableplay: !!game.modules.get("beneos-tableplay")?.active,
        has_moulinette: !!game.modules.get("moulinette")?.active
      })
      const party = this._partySnapshot()
      if (party) this.track("world_party_snapshot", party)
      this._emitModuleInventory()
    } catch (_) { /* swallow */ }
  }

  // Full active-module list (minus Beneos modules and their required
  // dependencies), at most weekly per browser+world, chunked so no payload
  // exceeds the server cap.
  static _emitModuleInventory() {
    try {
      const stampKey = `beneos-analytics-modinv-ts:${game.world?.id || ""}`
      const last = Number(window.localStorage?.getItem(stampKey) || 0)
      if (Date.now() - last < MODINV_INTERVAL_MS) return

      // Beneos family + declared required dependencies: always present, so
      // they would only clutter the "what else do our users run" top list.
      const skip = new Set([
        "beneos-module", "beneos-tableplay", "beneos-dev",
        "multilevel-tokens", "poi-teleport", "moulinette",
        "monks-active-tiles", "fxmaster", "lib-wrapper"
      ])
      const mods = [...game.modules].filter(m => m?.active && !skip.has(m.id)).map(m => String(m.id).slice(0, 48))
      if (!mods.length) return

      // Chunk so each event's JSON stays under the server payload cap.
      const chunks = []
      let cur = []
      for (const id of mods) {
        cur.push(id)
        if (JSON.stringify(cur).length > MODINV_CHUNK_JSON_MAX - 100) { chunks.push(cur); cur = [] }
      }
      if (cur.length) chunks.push(cur)
      chunks.forEach((mds, i) => {
        this.track("module_inventory", { chunk: i + 1, chunks: chunks.length, mods: mds })
      })
      try { window.localStorage?.setItem(stampKey, String(Date.now())) } catch (_) {}
    } catch (_) { /* swallow */ }
  }

  /********************************************************************************** */
  // Best-effort hosting heuristic, cached in a world setting.
  static detectHostingType() {
    try {
      const cached = game.settings.get(this.moduleId(), "beneos-analytics-hosting-type")
      if (cached) return cached
    } catch (_) { /* not registered yet */ }

    let type = "self"
    try {
      if (typeof ForgeVTT !== "undefined" && ForgeVTT?.usingTheForge) {
        type = "forge"
      } else {
        const host = String(window.location?.hostname || "")
        if (/forge-vtt\.com|forgevtt/i.test(host)) type = "forge"
        else if (/molten/i.test(host)) type = "molten"
        else if (/amazonaws\.com|digitalocean|linode|vultr|herokuapp/i.test(host)) type = "aws"
        else type = "self"
      }
    } catch (_) { type = "unknown" }

    try { game.settings.set(this.moduleId(), "beneos-analytics-hosting-type", type) } catch (_) {}
    return type
  }

  /********************************************************************************** */
  // Anonymous class/level composition of the party. No names, no IDs, no stats.
  static _partySnapshot() {
    try {
      const sys = game.system?.id || ""
      const owned = (game.actors?.contents || []).filter(a => a.hasPlayerOwner)

      // Diagnostic: which actor types are player-owned in this system. Lets the
      // backend reveal what counts as a player character per system and surface
      // systems we do not yet detect (those show party_size 0 with a non-character
      // type here). Just type strings + counts, no names or IDs.
      const typeCounts = {}
      for (const a of owned) { const t = a.type || "?"; typeCounts[t] = (typeCounts[t] || 0) + 1 }
      const ownedActorTypes = Object.entries(typeCounts).map(([type, n]) => ({ type, n }))

      // Player characters.
      //
      // THIS USED TO BE `a.type === "character"` AND IT UNDERCOUNTED. Measured
      // in the data lake on 2026-08-17: of 2.503 snapshots reporting party_size
      // 0, the 1.025 that carry the type diagnostic split into 947 worlds with
      // genuinely no player-owned actor (real empty worlds) and 78 that DO have
      // player-owned actors we simply failed to recognise. Their types read
      // `player`, `hero`, `vampire`, and `Player` with a capital P.
      //
      // So: compare case-insensitively and accept the type names other systems
      // use. `group` and `vehicle` are deliberately absent, they are not
      // characters. ownedActorTypes above still exposes whatever we miss next.
      const actors = owned.filter(a => PC_ACTOR_TYPES.has(String(a.type || "").toLowerCase()))
      if (!actors.length) {
        return { system_id: sys, party_size: 0, party_avg_level: 0, owned_actor_types: ownedActorTypes }
      }

      let pcSheet = ""
      try { pcSheet = actors[0]?.sheet?.constructor?.name || "" } catch (_) {}

      const classes = []
      const levels = []
      for (const a of actors) {
        const { classId, level } = this._resolvePcClass(sys, a)
        if (level) levels.push(level)
        if (classId && classId !== "unknown") classes.push({ class_id: this.sanitize(classId, 32), level: level || 0 })
      }
      const avg = levels.length
        ? Math.round((levels.reduce((s, n) => s + n, 0) / levels.length) * 10) / 10
        : 0
      const snap = {
        system_id: sys,
        party_size: actors.length,
        party_avg_level: avg,
        // Was actually matched, not a hardcoded claim. Before this line said
        // "character" unconditionally, which hid exactly the mismatch above.
        pc_actor_type: [...new Set(actors.map(a => this.sanitize(String(a.type || "?"), 24)))].sort().join(","),
        pc_sheet: this.sanitize(pcSheet, 48),
        owned_actor_types: ownedActorTypes
      }
      if (classes.length) snap.party_classes = classes
      return snap
    } catch (_) { return null }
  }

  // Per-system player-character class + level resolver. Returns { classId, level }.
  // Kept system-specific because each game system models classes differently.
  static _resolvePcClass(sys, a) {
    try {
      if (sys === "dnd5e") {
        // Modern dnd5e stores classes as embedded items of type "class"; the legacy
        // a.system.classes map no longer populates, which is why class previously
        // came through as "unknown". Prefer the class items, take the highest-level
        // one as the primary class.
        const items = a.items?.contents || a.items || []
        const classItems = items.filter(i => i.type === "class")
        let classId = "unknown"
        if (classItems.length) {
          const primary = classItems.slice().sort((x, y) => (Number(y.system?.levels) || 0) - (Number(x.system?.levels) || 0))[0]
          classId = primary?.name || "unknown"
        } else if (a.system?.classes) {
          classId = Object.keys(a.system.classes)[0] || "unknown"
        }
        return { classId, level: Number(a.system?.details?.level) || 0 }
      }
      if (sys === "pf2e") {
        // pf2e: class is an embedded item of type "class". Animal companions and
        // familiars are player-owned "character" actors without a real class item,
        // so they resolve to "unknown" and drop out of the class breakdown.
        const items = a.items?.contents || a.items || []
        const classItem = items.find(i => i.type === "class")
        const classId = classItem?.name || a.system?.details?.class?.name || "unknown"
        return { classId, level: Number(a.system?.details?.level?.value) || 0 }
      }
      if (sys === "daggerheart") {
        // VERIFY these paths against a live Daggerheart system before relying on the
        // numbers: this dev environment has no Daggerheart install. Best-effort: the
        // class is most likely an embedded item of type "class"; level lives under
        // system.level(.value).
        const items = a.items?.contents || a.items || []
        const classItem = items.find(i => i.type === "class")
        const classId = classItem?.name
          || a.system?.class?.name || a.system?.class?.value || a.system?.details?.class?.name
          || "unknown"
        const level = Number(a.system?.level?.value ?? a.system?.level ?? a.system?.details?.level?.value ?? a.system?.details?.level) || 0
        return { classId, level }
      }
      // Generic fallback: best-effort level only, no class breakdown.
      const level = Number(a.system?.details?.level?.value ?? a.system?.details?.level) || 0
      return { classId: "unknown", level }
    } catch (_) { return { classId: "unknown", level: 0 } }
  }

  /********************************************************************************** */
  // Token-use helpers (called from beneos_module.js hooks).
  static beneosAssetId(doc) {
    try {
      const f = doc?.flags?.world?.beneos
            ?? doc?.actor?.flags?.world?.beneos
            ?? doc?.document?.flags?.world?.beneos
      // Prefer the cloud key (== assets.filename) so the server can resolve it
      // to the asset DB id and these events cross-reference with installs.
      return f?.tokenKey || f?.spellKey || f?.itemKey || f?.fullId || null
    } catch (_) { return null }
  }

  static shouldEmitActorModify(actorId) {
    const now = Date.now()
    const last = this._actorModifyThrottle.get(actorId) || 0
    if (now - last < ACTOR_MODIFY_THROTTLE_MS) return false
    this._actorModifyThrottle.set(actorId, now)
    return true
  }

  /********************************************************************************** */
  // Combat encounter summaries: ONE combat_encounter event per fight, carrying
  // rounds-in-initiative per Beneos creature plus the full (capped) roster for
  // co-occurrence. No figure is ever named: player characters enter the roster
  // as the literal "player-character", everything that is not a Beneos asset as
  // "npc" (MO-232; the server expects exactly these two words).
  static _combatRosterKey(combatant) {
    try {
      const actor = combatant?.actor
      // MO-158: every type in PC_ACTOR_TYPES, not only dnd5e "character"; a
      // GM-run "hero" or "pc" went out under its (shortened) name.
      if (PC_ACTOR_TYPES.has(String(actor?.type || "").toLowerCase()) || actor?.hasPlayerOwner) return "player-character"
      const token = BeneosUtility.getToken?.(combatant.tokenId) ?? combatant?.token
      const beneosKey = this.beneosAssetId(token) || this.beneosAssetId(actor)
      if (beneosKey) return { key: String(beneosKey).slice(0, 64), beneos: true }
      return { key: "npc", beneos: false }
    } catch (_) { return { key: "npc", beneos: false } }
  }

  // MO-232: a backup written by an earlier version still carries shortened
  // names of non-player characters. Only a key listed under `beneos` in the
  // same event is known to be a catalog key; everything else leaves as "npc".
  static _ohneFigurennamen(ereignis) {
    const nutzlast = ereignis?.payload
    if (ereignis?.event_type !== "combat_encounter" || nutzlast?.roster === undefined) return ereignis
    const katalog = new Set([].concat(nutzlast.beneos).map(eintrag => eintrag?.a))
    const roster = new Map()
    for (const eintrag of [].concat(nutzlast.roster)) {
      if (!eintrag?.k) continue
      const k = eintrag.k === "player-character" || katalog.has(eintrag.k) ? eintrag.k : "npc"
      const bisher = roster.get(k)
      if (!bisher) roster.set(k, { k, n: eintrag.n, r: eintrag.r })
      else { bisher.n += eintrag.n; bisher.r = Math.max(bisher.r, eintrag.r) }
    }
    return { ...ereignis, payload: { ...nutzlast, roster: [...roster.values()] } }
  }

  static combatantAdded(combatant) {
    try {
      const combatId = combatant?.combat?.id || game.combat?.id
      if (!combatId) return
      let c = this._combats.get(combatId)
      if (!c) {
        const aufKarte = this._isBeneosScene(canvas?.scene)
        c = {
          battlemapKey:  aufKarte ? this._beneosBattlemapKey(canvas.scene) : "",
          battlemapPack: aufKarte ? this._scenePack(canvas.scene) : "",
          roster: new Map()
        }
        this._combats.set(combatId, c)
      }
      const round = Number(combatant?.combat?.round ?? game.combat?.round) || 0
      const rk = this._combatRosterKey(combatant)
      const key = typeof rk === "string" ? rk : rk.key
      const isBeneos = typeof rk === "string" ? false : rk.beneos
      c.roster.set(combatant.id || `${key}:${c.roster.size}`, { key, isBeneos, addRound: round, removeRound: null })
    } catch (_) { /* swallow */ }
  }

  static combatantRemoved(combatant) {
    try {
      const combatId = combatant?.combat?.id || game.combat?.id
      const c = combatId ? this._combats.get(combatId) : null
      if (!c) return
      const entry = c.roster.get(combatant.id)
      if (entry && entry.removeRound === null) {
        entry.removeRound = Number(combatant?.combat?.round ?? game.combat?.round) || entry.addRound
      }
    } catch (_) { /* swallow */ }
  }

  static combatEnded(combat) {
    try {
      const c = combat?.id ? this._combats.get(combat.id) : null
      if (combat?.id) this._combats.delete(combat.id)
      if (!c) return
      this._emitCombatEncounter(c, Number(combat?.round) || 0)
    } catch (_) { /* swallow */ }
  }

  static _emitCombatEncounter(c, finalRound) {
    try {
      const entries = [...c.roster.values()]
      if (entries.length < 2) return                       // misclick filter
      if (!entries.some(e => e.isBeneos)) return           // only fights with Beneos creatures
      const totalRounds = Math.max(1, finalRound || 1)

      const roundsOf = (e) => {
        const add = Math.max(1, e.addRound || 1)           // round 0 = setup counts as 1
        const rem = Math.max(add, e.removeRound ?? totalRounds)
        return Math.max(1, rem - add + 1)
      }

      // Beneos creatures: rounds per asset key (max over duplicate tokens).
      const beneos = new Map()
      for (const e of entries.filter(x => x.isBeneos)) {
        const r = roundsOf(e)
        const prev = beneos.get(e.key)
        if (!prev || r > prev.r) beneos.set(e.key, { a: e.key, r })
      }

      // Roster: merged per key with count + max rounds, capped at 20 entries.
      const roster = new Map()
      for (const e of entries) {
        const r = roundsOf(e)
        const prev = roster.get(e.key)
        if (prev) { prev.n++; if (r > prev.r) prev.r = r }
        else roster.set(e.key, { k: e.key, n: 1, r })
      }
      const rosterList = [...roster.values()].sort((x, y) => y.r - x.r).slice(0, 20)

      const nutzlast = {
        battlemap_key: c.battlemapKey || "",
        total_rounds: totalRounds,
        beneos: [...beneos.values()].slice(0, 15),
        roster: rosterList
      }
      // Nur wenn ableitbar. Die Nutzlast dieses Ereignisses ist die groesste
      // im ganzen Modul, und der Server verwirft sie ab 8000 Byte
      // VOLLSTAENDIG statt zu kuerzen. Ein leeres Feld waere hier also nicht
      // nur bedeutungslos, sondern bezahlt.
      if (c.battlemapPack) nutzlast.battlemap_pack = c.battlemapPack
      this.track("combat_encounter", nutzlast)
    } catch (_) { /* swallow */ }
  }

  /********************************************************************************** */
  // Codex engagement: one event per creature+section, throttled per session.
  static trackCodexSection(tokenKey, section) {
    try {
      if (!tokenKey || !section) return
      const key = `${tokenKey}|${section}`
      const now = Date.now()
      if (now - (this._codexThrottle.get(key) || 0) < CODEX_THROTTLE_MS) return
      this._codexThrottle.set(key, now)
      this.track("codex_section", {
        asset_id: String(tokenKey).slice(0, 32),
        token_key: this.sanitize(String(tokenKey), 64),
        section: this.sanitize(String(section), 32)
      })
    } catch (_) { /* swallow */ }
  }

  // Spell casts (dnd5e activity hooks), capped per spell per session.
  static trackSpellCast(spellKey, caster) {
    try {
      if (!spellKey) return
      const n = (this._spellCastCounts.get(spellKey) || 0) + 1
      this._spellCastCounts.set(spellKey, n)
      if (n > SPELL_CAST_SESSION_CAP) return
      this.track("spell_cast", {
        asset_id: String(spellKey).slice(0, 32),
        spell_key: this.sanitize(String(spellKey), 64),
        caster: caster === "pc" ? "pc" : "npc"
      })
    } catch (_) { /* swallow */ }
  }

  // Item-added events, aggregated over a short window so a generated shop's
  // bulk import produces one event per origin instead of dozens.
  static trackItemAdded(originSlug, parentType, itemKey) {
    try {
      // Frueher stand hier `if (!originSlug) return`, und damit war jeder
      // installierte Beneos-Gegenstand ohne Loot-Herkunft still verworfen.
      // Jetzt reicht eines von beiden; nur wenn gar nichts identifiziert,
      // gibt es nichts zu melden.
      const ik = itemKey ? String(itemKey).slice(0, 32) : ""
      if (!originSlug && !ik) return
      const pt = parentType === "character" ? "character" : (parentType === "npc" ? "npc" : "other")
      const key = `${originSlug || ""}|${pt}|${ik}`
      this._itemAddBuffer.set(key, (this._itemAddBuffer.get(key) || 0) + 1)
      if (this._itemAddTimer) return
      this._itemAddTimer = setTimeout(() => {
        try {
          this._itemAddTimer = null
          const buf = this._itemAddBuffer
          this._itemAddBuffer = new Map()
          for (const [k, count] of buf) {
            const [origin_slug, parent_type, asset] = k.split("|")
            const nutzlast = { parent_type, count }
            if (origin_slug) nutzlast.origin_slug = this.sanitize(origin_slug, 48)
            // Als asset_id, nicht als Nutzlastfeld: nur so landet der Wert in
            // der eigenen Spalte und laesst sich gegen die Installationen und
            // den Katalog joinen.
            if (asset) nutzlast.asset_id = asset
            this.track("item_added", nutzlast)
          }
        } catch (_) { /* swallow */ }
      }, ITEM_ADD_WINDOW_MS)
    } catch (_) { /* swallow */ }
  }

  // Delivery self-healing signals (asset repair, signature mismatch, retries).
  static trackSelfRepair(assetId, reason) {
    try {
      const fp = `self_repair|${reason || ""}`
      const now = Date.now()
      if (now - (this._errorThrottle.get(fp) || 0) < ERROR_THROTTLE_MS) return
      this._errorThrottle.set(fp, now)
      this.track("self_repair", {
        asset_id: assetId ? String(assetId).slice(0, 32) : null,
        reason: this.sanitize(String(reason || "unknown"), 32)
      })
    } catch (_) { /* swallow */ }
  }

  // `reason` ist die INSTALL_ERROR-Kategorie des Fehlschlags, also warum
  // wiederholt wurde. Sie steht im Fingerabdruck, weil sonst die Drosselung
  // pro Asset den zweiten, andersartigen Fehler derselben Datei schluckt und
  // genau der die interessante Zeile waere.
  static trackDownloadRetry(assetId, attempt, reason) {
    try {
      const grund = this.sanitize(String(reason || "unknown"), 24)
      const fp = `download_retry|${assetId || ""}|${grund}`
      const now = Date.now()
      if (now - (this._errorThrottle.get(fp) || 0) < ERROR_THROTTLE_MS) return
      this._errorThrottle.set(fp, now)
      this.track("download_retry", {
        asset_id: assetId ? String(assetId).slice(0, 32) : null,
        attempt: Math.max(1, Number(attempt) || 1),
        reason: grund
      })
    } catch (_) { /* swallow */ }
  }

  /**
   * Ein Ereignis je abgeschlossenem Installlauf, gelungen oder mit Teilfehler.
   *
   * WARUM ES DAS BISHER NICHT GAB, UND WAS DAS GEKOSTET HAT
   *
   * Es gab `install_initiated` beim Klick und `install_error` beim Scheitern,
   * aber nichts dazwischen. Gemessen am 2026-08-24: 18.601 Anfaenge, null
   * Abschluesse. Damit war die naheliegendste Frage des ganzen Trichters nicht
   * zu beantworten, naemlich wie viele Installationen ueberhaupt ankommen.
   * Ein Nutzer, der abbricht, und einer, dem alles gelingt, sahen in den Daten
   * gleich aus.
   *
   * WARUM EIN TEILFEHLER MITZAEHLT
   *
   * Er ist ein Abschluss, kein Abbruch. Die Karte liegt im Szenenverzeichnis,
   * nur nicht vollstaendig. Wie schlimm es war, steht in `failed`, und der
   * eigene `install_error` traegt die Einzelheiten. Beide Ereignisse zaehlen
   * heisst denselben Lauf zweimal zaehlen.
   *
   * `bytes` wandert in `_buildEvent` in die eigene Spalte
   * `bytes_transferred`, die seit jeher existiert und bei jedem Ereignis auf
   * NULL stand.
   */
  static trackInstallCompleted(info) {
    try {
      if (!info) return
      const t = info.totals || {}
      this.track("install_completed", {
        asset_id: info.packageId ? String(info.packageId).slice(0, 32) : null,
        asset_type: "battlemap",
        bytes: Number(info.bytes) || 0,
        duration_ms: Math.max(0, Number(info.durationMs) || 0),
        assets: Number(t.assets) || 0,
        ok: Number(t.ok) || 0,
        repaired: Number(t.repaired) || 0,
        failed: Number(info.failed) || 0,
        docs_created: Number(t.docsCreated) || 0,
        docs_updated: Number(t.docsUpdated) || 0,
        // Ein Lauf, der nur eine einzelne Szene holt, ist etwas anderes als
        // ein ganzes Paket. Ohne diese Unterscheidung sieht ein Paket mit
        // vierzig Szenen im Mittel so aus wie vierzig kleine Installationen.
        scoped: !!info.scoped
      })
    } catch (_) { /* swallow */ }
  }

  // One summary event per failed install run (native battlemap installer).
  // Carries the classified failure picture (INSTALL_ERROR categories) so the
  // dashboard can separate our bugs (notfound/signature/server) from user
  // environments (permission/quota/network/timeout) and from third-party
  // interference (verify: uploaded fine, unreadable afterwards). One event per run, not
  // per asset: keeps well under the 50-event batch and 2000-byte payload caps.
  static trackInstallError(result) {
    try {
      if (!result) return
      const failures = Array.isArray(result.assetFailures) ? result.assetFailures : []
      const docFailed = Array.isArray(result.docFailures) ? result.docFailures.length : 0
      if (!result.fatalCategory && failures.length === 0 && docFailed === 0) return
      const fp = `install_error|${result.packageId || ""}`
      const now = Date.now()
      if (now - (this._errorThrottle.get(fp) || 0) < ERROR_THROTTLE_MS) return
      this._errorThrottle.set(fp, now)
      const docs = Array.isArray(result.docFailures) ? result.docFailures : []
      const categories = {}
      // Endungen der gescheiterten Dateien, gezaehlt.
      //
      // Der Grund ist ein Fall, der sich mit einer einzelnen Stichprobe nicht
      // klaeren liess. Gemessen am 2026-09-01 ueber 60 Tage: 16 Laeufe in 4 von
      // 82 Welten meldeten 9 bis 12 fehlende Dateien nach dem Reparaturlauf,
      // und `sample_target` nannte jedes Mal eines der beiden Kartensymbole,
      // `icon_handout.svg` oder `icon_battlemap.svg`. Im Ordner liegen 12 SVG
      // neben 8 WebP; die Zahlen passen also auf "alle SVG scheitern, sonst
      // nichts", beweisen es aber nicht, weil nur EIN Ziel mitgeschickt wird.
      //
      // Der Quelltext des Installers nennt als bekannte Ursachenklasse
      // Fremdmodule, die beim Hochladen umwandeln, und Hoster, die .svg nicht
      // als Bild ausliefern (siehe INSTALL_ERROR.VERIFY). Beide wuerden genau
      // nach Endung treffen. Eine Endungszaehlung kostet ein paar Byte und
      // beantwortet die Frage beim naechsten Vorfall, statt sie offen zu lassen.
      //
      // Nur die Endung, nie der Pfad: die Endung ist unsere, der Pfad kann in
      // die Welt des Kunden zeigen.
      const endungen = {}
      for (const f of failures) {
        const c = String(f?.category || "unknown")
        categories[c] = (categories[c] || 0) + 1
        const t = String(f?.target || "")
        const punkt = t.lastIndexOf(".")
        const e = punkt > 0 ? t.slice(punkt + 1).toLowerCase() : ""
        const key = /^[a-z0-9]{1,8}$/.test(e) ? e : "(ohne)"
        endungen[key] = (endungen[key] || 0) + 1
      }
      // Dokumentfehler zaehlen unter ihrem eigenen Schluessel mit.
      //
      // Gemessen am 2026-09-01 ueber 21 Tage: von 398 install_error tragen 47
      // in 26 Welten NUR Dokumentfehler, also assets_failed 0 und keinen
      // toedlichen Fehler. Fuer die kam bisher `categories: {}` an, weil die
      // Schleife oben ausschliesslich ueber assetFailures laeuft. Ein leerer
      // Beutel ist von "wir wissen es nicht" nicht unterscheidbar.
      //
      // Der Praefix `doc:` haelt die beiden Welten auseinander: eine
      // Zusammenfassung, die `notfound` zaehlt, meint eine Datei, keine
      // Dokumentzeile, und beide in denselben Topf zu werfen macht die
      // Fehlerquote unlesbar. Wo ein Dokumentfehler eine eigene Klassifikation
      // traegt (der Zweig, der das Dokumentbuendel gar nicht erst laden
      // konnte), wird sie uebernommen statt verworfen.
      for (const d of docs) {
        const c = `doc:${String(d?.category || d?.type || "unknown")}`
        categories[c] = (categories[c] || 0) + 1
      }

      // Die Stichprobe kommt aus den Assets, wenn es welche gibt: eine
      // Uebertragung, die die Bytes nie geliefert hat, erklaert ein Dokument,
      // das nie erschien, und umgekehrt gilt das nicht.
      //
      // Ohne Assetfehler war `sample_target` und `sample_message` bisher immer
      // NULL, in allen 47 gemessenen Faellen. Der Bericht am Bildschirm des
      // Kunden nennt Art, Kennung und Grund; die Telemetrie warf genau das weg
      // und lieferte nur eine Anzahl. Damit war jeder reine Dokumentfehler
      // nicht nachverfolgbar, auch wenn er 53 Dokumente betraf.
      const sample = failures[0] || null
      const docSample = sample ? null : (docs[0] || null)
      const sampleTarget = sample
        ? String(sample.target || "")
        : (docSample ? `${docSample.type || "doc"}/${docSample.name || docSample.id || "?"}` : "")
      // Der Kollisionszweig des Installers baut seine Meldung mit dem Namen der
      // Szene, die BEREITS in der Welt liegt: `_id already used by a different
      // scene "<Name>"`. Dieser Name gehoert dem Kunden, nicht uns, und der
      // Bericht am Bildschirm ist der richtige Ort dafuer, die Telemetrie nicht.
      // sanitize() faengt ihn nicht, es maskiert nur Zeichenketten ab 32 Stellen.
      // Deshalb faellt hier jeder Text in Anfuehrungszeichen weg. Der Rest der
      // Meldung, also der Grund, bleibt lesbar.
      const sampleMessage = sample
        ? String(sample.lastError || "")
        : (docSample ? String(docSample.error || "").replace(/"[^"]*"/g, '"<name>"') : "")

      this.track("install_error", {
        asset_id: result.packageId ? String(result.packageId).slice(0, 32) : null,
        asset_type: "battlemap",
        fatal_category: result.fatalCategory ? this.sanitize(String(result.fatalCategory), 32) : null,
        fatal_message: result.fatalError ? this.sanitize(String(result.fatalError), 200) : null,
        categories,
        failed_ext: failures.length ? endungen : null,
        assets_failed: failures.length,
        assets_ok: Number(result.totals?.ok) || 0,
        docs_failed: docFailed,
        sample_target: sampleTarget ? this.sanitize(sampleTarget, 96) : null,
        sample_message: sampleMessage ? this.sanitize(sampleMessage, 200) : null,
        system: this.sanitize(String(result.env?.system || ""), 32),
        foundry: this.sanitize(String(result.env?.foundry || ""), 16),
        forge: result.env?.forge === "yes"
      })
    } catch (_) { /* swallow */ }
  }

  /********************************************************************************** */
  // Incomplete token/item/spell install. The battlemap path has reported its
  // failures since forever; the cloud path had no counterpart, so a creature
  // that installed with a missing aspect was invisible to us and reached us
  // only if the customer happened to write on Discord. Emits the same
  // `install_error` event so both paths land in one dashboard.
  //
  // `health` is the object from _beneosValidateInstalledAsset AFTER the repair
  // pass, so what arrives here is what actually stayed broken.
  static trackAssetInstallError(kind, key, health) {
    try {
      const missing = Array.isArray(health?.aspectsMissing) ? health.aspectsMissing : []
      if (missing.length === 0) return
      const fp = `install_error|${kind}|${key || ""}`
      const now = Date.now()
      if (now - (this._errorThrottle.get(fp) || 0) < ERROR_THROTTLE_MS) return
      this._errorThrottle.set(fp, now)
      this.track("install_error", {
        asset_id: key ? String(key).slice(0, 32) : null,
        asset_type: this.sanitize(String(kind || "unknown"), 16),
        fatal_category: "verify",
        categories: { verify: missing.length },
        assets_failed: missing.length,
        assets_ok: Math.max(0, (Number(health?.aspectsExpected) || 0) - missing.length),
        docs_failed: 0,
        sample_target: this.sanitize(missing.join(", "), 96),
        sample_message: "aspect missing on disk after repair pass",
        system: this.sanitize(String(game.system?.id || ""), 32),
        foundry: this.sanitize(String(game.version || ""), 16),
        forge: typeof ForgeVTT !== "undefined" && ForgeVTT?.usingTheForge === true
      })
    } catch (_) { /* swallow */ }
  }

  /********************************************************************************** */
  /**
   * A map click that never reached the installer, because the release behind
   * it could not be resolved.
   *
   * Its OWN event name, and that is the whole point. Reusing `install_error`
   * was the first draft and it repeats a mistake this house already made and
   * already fixed: `_trigger-install-health.php` counts every row of that name
   * against a fourteen-day mean and mails on the excess, so on 2026-08-26
   * `trackAssetRefused` produced fifty runs of false alarm under it. The
   * decision on 2026-08-30 was a separate name (`asset_refused`), explicitly
   * not a higher threshold. A blocked click is no more an install failure than
   * a refusal was.
   *
   * ORDER OF DELIVERY MATTERS. `api-analytics.php` keeps a fixed allowlist and
   * drops anything else silently, with HTTP 200 (`:240`). Until
   * `install_blocked` is in that list, this call is harmless and produces no
   * data: nothing reaches the database, and nothing triggers the watch. Server
   * first, module second; the reverse order costs only the waiting time.
   *
   * Why it exists at all: this path sent nothing. Two probe entries reached
   * the published catalog on 2026-08-27 and every click on them failed until a
   * customer wrote on Discord two weeks later.
   */
  static trackInstallBlocked({ release_dir, variant, reason } = {}) {
    try {
      const grund = this.sanitize(String(reason || "unknown"), 32)
      const dir = this.sanitize(String(release_dir || ""), 64)
      const fp = `install_blocked|${grund}|${dir}`
      const now = Date.now()
      if (now - (this._errorThrottle.get(fp) || 0) < ERROR_THROTTLE_MS) return
      this._errorThrottle.set(fp, now)
      this.track("install_blocked", {
        asset_id: dir || null,
        asset_type: "battlemap",
        // The release directory is the whole point of the event: it names the
        // entry that has no release, which is what makes the fault findable.
        release_dir: dir,
        reason: grund,
        variant: this.sanitize(String(variant || ""), 16),
        system: this.sanitize(String(game.system?.id || ""), 32),
        foundry: this.sanitize(String(game.version || ""), 16),
        forge: typeof ForgeVTT !== "undefined" && ForgeVTT?.usingTheForge === true
      })
    } catch (_) { /* swallow */ }
  }

  // The server refused an asset the user asked for. Not a fault: the entitlement
  // gate did its job. It is reported because a refusal is invisible to us
  // otherwise, and a run of them means the module is offering something it
  // cannot deliver - which is exactly how the 2026-08-24 case surfaced, through
  // a Discord post rather than through us.
  //
  // `reason` is what the server sent: "loyalty" (a monthly reward this user has
  // no grant for) or "tier". Absent on pre-2026-08-24 servers.
  //
  // DER EIGENE EREIGNISNAME, SEIT DEM 30.08.2026
  //
  // Bis dahin ging diese Zeile als `install_error` hinaus. Das war bequem, weil
  // die Nutzlast dieselbe ist, sagte aber etwas anderes als der Vorgang: der
  // Kunde hat auf ein Treugeschenk geklickt, fuer das ihm die Monate fehlen,
  // und das Rechtetor hat richtig entschieden. Gescheitert ist nichts.
  //
  // Serverseitig zaehlt `_trigger-install-health.php` jede Zeile mit dem Namen
  // `install_error` und vergleicht sie gegen die vierzehn Tage davor. Weil es
  // diesen Melder in jener Grundlinie noch nicht gab, mass die Probe seine
  // Einfuehrung als Verschlechterung und meldete fuenfzig Laeufe lang einen
  // Fehler, den es nicht gibt: 59 gegen erwartete 10,1. Vor dem 26.08.2026 in
  // 26 Tagen null solche Zeilen, danach 7, 7, 8, 25, 33.
  //
  // Der Server muss `asset_refused` in `$ALLOWED_EVENTS` fuehren, sonst
  // verwirft er die Zeile STILL. Er tut es seit `c6011fd`, und dieser Deploy
  // kam bewusst zuerst.
  static trackAssetRefused(kind, key, reason) {
    try {
      const why = this.sanitize(String(reason || "unknown"), 16)
      const fp = `asset_refused|${kind}|${key || ""}`
      const now = Date.now()
      if (now - (this._errorThrottle.get(fp) || 0) < ERROR_THROTTLE_MS) return
      this._errorThrottle.set(fp, now)
      this.track("asset_refused", {
        asset_id: key ? String(key).slice(0, 32) : null,
        asset_type: this.sanitize(String(kind || "unknown"), 16),
        fatal_category: "entitlement",
        categories: { entitlement: 1 },
        assets_failed: 1,
        assets_ok: 0,
        docs_failed: 0,
        sample_target: why,
        sample_message: "server refused: not entitled",
        system: this.sanitize(String(game.system?.id || ""), 32),
        foundry: this.sanitize(String(game.version || ""), 16),
        forge: typeof ForgeVTT !== "undefined" && ForgeVTT?.usingTheForge === true
      })
    } catch (_) { /* swallow */ }
  }

  /********************************************************************************** */
  // Scene activation. Tracks distinct scenes per session (for maps/session)
  // and emits a one-time scene_activate per Beneos battlemap.
  static trackSceneActivate(scene) {
    try {
      if (!scene?.id) return
      // Time-on-map: close the previous Beneos map's visit before switching.
      this._closeSceneTime()
      if (this._isBeneosScene(scene)) {
        // Resolve the asset HERE, not when the visit closes. scene_time fires
        // on the way out, and by then canvas.scene is already the next map.
        // Carrying the id along is the only way the two events can agree on
        // which battlemap they are talking about.
        this._currentScene = {
          key:     this._beneosBattlemapKey(scene),
          pack:    this._scenePack(scene),
          dir:     this._beneosBattlemapDir(scene),
          assetId: this._sceneAssetId(scene),
          ts:      Date.now()
        }
      }
      // Den Hash der AKTIVEN Szene merken, unabhaengig davon ob sie von uns
      // ist. Ereignisse, die spaeter im Spiel feuern, etwa das Ablegen einer
      // Kreatur, koennen ihn dann ohne eigene Rechnung mitschicken. Ohne
      // diesen Merkposten muesste jede solche Stelle asynchron werden.
      this._sha256(scene.id).then(h => { this._activeSceneHash = h })
      const fresh = !this._distinctScenes.has(scene.id)
      this._distinctScenes.add(scene.id)
      if (fresh && this._isBeneosScene(scene)) {
        this._sha256(scene.id).then(hash => {
          const payload = {
            battlemap_key: this._beneosBattlemapKey(scene),
            scene_id_hash: hash
          }
          // Only when known. An empty asset_id would claim the scene has no
          // asset, and the truth is that this world installed before the
          // install-state existed.
          const assetId = this._currentScene?.assetId
          if (assetId) payload.asset_id = assetId
          // Dasselbe Prinzip: fehlt heisst "nicht ableitbar", nicht "keins".
          const pack = this._scenePack(scene)
          if (pack) payload.battlemap_pack = pack
          // Der Ordner ist kein Paket und behauptet auch keins zu sein. Er
          // geht mit, weil sich aus den Welten MIT Install-State die
          // Abbildung Ordner zu Release lernen laesst, und die hilft dann
          // den Welten ohne.
          const dir = this._beneosBattlemapDir(scene)
          if (dir) payload.battlemap_dir = dir
          this.track("scene_activate", payload)
        })
      }
    } catch (_) { /* swallow */ }
  }

  /**
   * The asset a scene was installed from, or "" when unknown.
   *
   * WHY THIS SITS NEXT TO _beneosBattlemapKey AND DOES NOT REPLACE IT
   *
   * battlemap_key is a fragment of the background path and changed meaning
   * between client versions: file name up to 14.3.0, folder name from 14.4.0.
   * Old clients therefore send `4k_bm.webm`, which is the same string across
   * releases. Measured in the Data Lake on 2026-08-19: it resolves for 54
   * percent of scene activations.
   *
   * The install-state knows the answer exactly, but only for worlds that
   * installed through the module after that feature shipped. Neither source
   * covers everything, so both ship, and the Lake prefers the exact one.
   */
  static _sceneAssetId(scene) {
    try {
      return BeneosInstallState.findAssetIdByScene(scene?.id) || ""
    } catch (_) {
      return ""
    }
  }

  /**
   * Das Paket einer Szene, oder "" wenn es nicht bekannt ist.
   *
   * EINE QUELLE, UND KEIN ERSATZ DAFUER.
   *
   * Der Install-State kennt das Release, aus dem eine Szene stammt, weil er
   * beim Installieren die Szenenkennungen mitgeschrieben hat. Er ist die
   * einzige Quelle im Modul, die das WEISS statt es aus einem Pfad zu
   * schliessen.
   *
   * Frueher stand hier ein Rueckfall auf den Pfad. Der ist gestrichen: der
   * Ordner ueber der Szene ist nicht das Release, siehe
   * `_beneosBattlemapDir`. Ein Rueckfall haette die Deckung erhoeht und die
   * Richtigkeit gesenkt, und genau diese Art Tausch hat den Fehler erzeugt,
   * der hier repariert wird.
   *
   * Leer heisst: diese Welt hat vor dem Install-State installiert, oder die
   * Karte wurde von Hand kopiert. Das ist ein Befund und keine Luecke.
   *
   * GESENDET WIRD DER HEUTIGE NAME, NICHT DER VERMERKTE (MO-038).
   *
   * Dreizehn Releases heissen seit dem 2026-09-14 anders (`bm_0057b` ->
   * `bm_9108`). Der Vermerk einer Welt, die vorher installiert hat, traegt
   * weiter den alten Namen, und der Lake verbindet ueber den heutigen
   * Katalogschluessel. Ohne Aufloesung blieben 170 Szenenzeiten ohne Asset,
   * waehrend eine frische Installation desselben Release schon `bm_9108`
   * meldet. Unbekannte Namen gibt `beneosReleaseAlias` unveraendert zurueck.
   * Aufgeloest wird hier und nicht in `findReleaseDirByScene`, weil der
   * Installer denselben Wert gegen seinen eigenen Vermerk vergleicht.
   * Pruefdatei: scripts/analytics-scene-pack.test.mjs.
   */
  static _scenePack(scene) {
    try {
      const genau = BeneosInstallState.findReleaseDirByScene(scene?.id)
      return genau ? this._pathKey(beneosReleaseAlias(genau), 96) : ""
    } catch (_) { return "" }
  }

  /**
   * Verbundene Spieler ohne den Spielleiter, oder null wenn nicht ermittelbar.
   *
   * OHNE DEN SPIELLEITER, weil er immer da ist. Wer ihn mitzaehlt, bekommt bei
   * jeder Vorbereitungssitzung eine Eins und kann sie nicht von einer Runde
   * mit einem einzigen Spieler unterscheiden. Genau diese Unterscheidung ist
   * der Zweck der Zahl.
   *
   * `null` und nicht `0` im Fehlerfall: null heisst nicht ermittelbar, null
   * hiesse niemand da.
   */
  /**
   * Der Hash der aktiven Szene, oder null.
   *
   * Er wird beim Szenenwechsel berechnet und gemerkt. Ereignisse, die
   * mittendrin feuern, holen ihn hier ab, statt selbst asynchron zu werden.
   *
   * Direkt nach einem Wechsel kann er kurz fehlen, weil die Berechnung ein
   * Versprechen ist. Dann bleibt das Feld weg. Ein leerer Hash waere
   * schlechter als keiner: er sieht aus wie eine Szene und ist keine.
   */
  static _sceneHashNow() {
    return this._activeSceneHash || null
  }

  /**
   * Ein Ereignis senden und die aktive Szene mit angeben.
   *
   * WOZU. Ereignisse wie das Ablegen einer Kreatur tragen bisher nur deren
   * Assetkennung. Damit laesst sich sagen, welche Kreaturen zusammen benutzt
   * werden, aber nicht, AUF WELCHER KARTE. Genau diese Verbindung ist die
   * Grundlage fuer einen Buendelzuschnitt: wer Death House spielt, braucht
   * welche Gegner?
   *
   * Als eigene Methode und nicht als zwei Zeilen an den Aufrufstellen, damit
   * die Regel an einem Ort steht: fehlt der Hash, faellt das Feld weg. Ein
   * leerer Hash sieht aus wie eine Szene und ist keine.
   */
  static trackOnScene(eventType, payload = {}) {
    const hash = this._sceneHashNow()
    this.track(eventType, hash ? { ...payload, scene_id_hash: hash } : payload)
  }

  static _connectedPlayers() {
    try {
      const users = game?.users
      if (!users) return null
      let n = 0
      for (const u of users) {
        if (u?.active && !u?.isGM) n++
      }
      return n
    } catch (_) {
      return null
    }
  }

  // Emit the time spent on the previously active Beneos map. Visits under a
  // minute are noise; longer than the cap means an idle/overnight tab.
  static _closeSceneTime() {
    try {
      const cur = this._currentScene
      this._currentScene = null
      if (!cur?.key) return
      let seconds = Math.round((Date.now() - cur.ts) / 1000)
      if (seconds < SCENE_TIME_MIN_S) return
      if (seconds > SCENE_TIME_CAP_S) seconds = SCENE_TIME_CAP_S
      const payload = { battlemap_key: cur.key, seconds }
      if (cur.assetId) payload.asset_id = cur.assetId
      if (cur.pack) payload.battlemap_pack = cur.pack
      if (cur.dir) payload.battlemap_dir = cur.dir
      // WAS DIE STUFE "GESPIELT" AUSMACHT.
      //
      // Ohne diese Zahl kann die Auswertung nicht zwischen einer Karte
      // unterscheiden, die zwanzig Minuten am Tisch lag, und einer, die
      // jemand allein vorbereitet hat. Die Nutzungsleiter im Data Lake fuehrt
      // die Stufe deshalb als "nicht messbar", und die einzige Naeherung ist
      // die Sitzungszeile, die nur rund 263 der 857 Welten deckt.
      //
      // Gezaehlt werden verbundene Nutzer ohne den Spielleiter selbst. Null
      // ist ein gueltiger Wert und heisst allein; es wird nicht weggelassen,
      // sonst waere spaeter nicht zu unterscheiden, ob niemand da war oder ob
      // ein alter Client die Zahl nicht schickt.
      const spieler = this._connectedPlayers()
      if (spieler !== null) payload.players_connected = spieler
      this.track("scene_time", payload)
    } catch (_) { /* swallow */ }
  }

  static _sceneBackgroundSrc(scene) {
    // V14 moved the background onto the Levels; the scene opens on its main
    // Level. Reading the deprecated top-level scene.background logs a warning
    // on every canvas draw, so only touch it on a V13-shaped scene (no levels).
    const main = sceneMainLevel(scene)
    if (main) return main.background?.src ?? scene?.img ?? ""
    return scene?.background?.src ?? scene?.img ?? ""
  }

  static _isBeneosScene(scene) {
    try {
      if (scene?.flags?.world?.beneos) return true
      const src = String(this._sceneBackgroundSrc(scene))
      return /beneos[_-]?assets|beneos[_-]battlemaps|beneos-module/i.test(src)
    } catch (_) { return false }
  }

  static _beneosBattlemapKey(scene) {
    try {
      const src = String(this._sceneBackgroundSrc(scene))
      const segs = src.split("?")[0].split("/").filter(Boolean)
      const file = segs.pop() || ""
      // The containing folder carries the release + map name (e.g.
      // beneos_bm_0031_..._barovia), whereas the bare file is often a generic
      // variant name like 4k_bm.webm that collides across releases. Prefer the
      // folder for a meaningful key; fall back to the file when there is no folder.
      const folder = segs.pop() || ""
      return this._pathKey(folder || file, 96)
    } catch (_) { return "" }
  }

  /**
   * Der ORDNER ueber dem Szenenordner. Ausdruecklich KEIN Paket.
   *
   * WARUM DIESE FUNKTION NICHT MEHR `_beneosBattlemapPack` HEISST
   *
   * Sie hiess so, und die Annahme dahinter war falsch. Der Pfad lautet
   *
   *   .../4k/48_dourcrag_castle_1f/48-01_dourcrag_1f_bright_a/<datei>
   *          \____ Ordner _______/  \______ Szene __________/
   *
   * und es lag nahe, den Ordner als Paket zu lesen und seine fuehrende Zahl
   * als Releasenummer. GEMESSEN in einer laufenden Welt am 2026-08-24:
   * dasselbe Release `bm_0048_dourcrag_castle_day` liegt in ZWEI Ordnern,
   * `48_dourcrag_castle_1f` und `49_dourcrag_castle_2f_3f`. Und
   * `bm_0049_dourcrag_castle_horror` ist ein eigenes, verkauftes Release.
   *
   * Der Pfad haette also die Obergeschosse von Dourcrag Castle Day als
   * Dourcrag Castle Horror gemeldet. Das ist derselbe Fehler, den dieses
   * Feld abschaffen sollte, nur eine Ebene hoeher.
   *
   * WAS ER TROTZDEM WERT IST
   *
   * Er ist ein stabiler, ehrlicher Ordnername. Aus den Welten, die einen
   * Install-State fuehren, laesst sich die Abbildung Ordner zu Release
   * lernen und spaeter auf die Welten anwenden, die keinen haben. Deshalb
   * geht er mit, aber unter einem Namen, der nichts verspricht:
   * `battlemap_dir`.
   *
   * Das Paket selbst kommt ausschliesslich aus dem Install-State, siehe
   * `_scenePack`. Wo der nichts weiss, wird nichts behauptet.
   */
  static _beneosBattlemapDir(scene) {
    try {
      const src = String(this._sceneBackgroundSrc(scene))
      const segs = src.split("?")[0].split("/").filter(Boolean)
      segs.pop()                       // Datei
      const folder = segs.pop() || ""  // Szenenordner, das ist battlemap_key
      const dir = segs.pop() || ""
      // Ohne Szenenordner gibt es auch nichts darueber: dann stand die Datei
      // direkt im Ordner und `folder` ist bereits er selbst.
      // Ein leerer Rueckgabewert heisst "nicht ableitbar", niemals "keiner".
      if (!folder) return ""
      // Die Zwischenstufen des Cloud-Pfads sind kein Ordner im gemeinten
      // Sinn. Ohne diesen Riegel meldet eine flach abgelegte Szene `4k`, und
      // das saehe spaeter aus wie eine Ablage mit sehr viel Spielzeit.
      if (/^(4k|hd|2k|8k|battlemaps|cloud|beneos_assets|scenes?|data|assets)$/i.test(dir)) return ""
      return this._pathKey(dir, 96)
    } catch (_) { return "" }
  }

  /**
   * Ein Pfadfragment als Schluessel, ohne die Geheimnismaskierung.
   *
   * WARUM NICHT sanitize. Dort ersetzt `[A-Za-z0-9_-]{32,}` jede lange Kette
   * durch `<id>`, damit ein versehentlich eingefuegtes Kennwort oder eine
   * Kennung aus einem Suchfeld nicht im Lake landet. Ein Battlemap-Ordnername
   * ist genau so eine Kette und genau kein Geheimnis:
   * `24-08_ravenloft_1f_grand_landing` hat exakt 32 Zeichen und wurde
   * vollstaendig durch `<id>` ersetzt, obwohl der Pfad sauber war.
   *
   * GEMESSEN im Data Lake am 2026-08-19 ueber 33.766 `scene_activate`:
   * 5.532 tragen die Maskierungsspur, also 16,4 Prozent.
   *
   * DER PUNKT SCHUETZT NICHT. Nur die Endung steht hinter ihm, die lange
   * Kette davor wird trotzdem ersetzt, und `..._grand_landing-4k_bm.webm`
   * kommt als `<id>.webm` an. Deshalb ist ausgerechnet 14.3.1 mit dem
   * Dateinamen am staerksten betroffen (29,1 Prozent), waehrend 14.4.x mit
   * dem kuerzeren Ordnernamen bei 5,5 bis 9,6 Prozent liegt. Der Fehler kam
   * NICHT mit 14.4.0; er war immer da und hat sich mit 14.4.0 verkleinert.
   *
   * Wer nur auf den vollstaendig ersetzten Wert `<id>` zaehlt, sieht 4,4
   * Prozent und unterschaetzt den Schaden um das Vierfache. Die 3.983
   * `<id>.webm` fehlen in dieser Zaehlung, und sie sind der groesste
   * Einzelposten der ganzen Rangliste.
   *
   * NUR HIER UND NICHT IN sanitize SELBST. Bei `message` ist die Maskierung
   * richtig: dort landen Fehlertexte, in die Nutzereingaben geraten koennen.
   * Der Schutz bleibt, wo er gebraucht wird, und faellt nur fuer einen Wert
   * weg, der immer aus einem Beneos-Assetpfad stammt. Nichtbeneos-Szenen
   * schicken diesen Schluessel gar nicht.
   *
   * Kappung und Zusammenziehen von Leerraum bleiben unveraendert.
   */
  static _pathKey(str, max = 96) {
    try {
      return String(str ?? "").replace(/\s+/g, " ").trim().slice(0, max)
    } catch (_) { return "" }
  }

  // Emit a battlemap_error for a broken Beneos scene (canvas/texture/tile load
  // failure). Called explicitly from guarded Beneos scene paths and from the
  // global error capture's render-failure heuristic. Throttled per (scene,
  // stack) like beneos_error so a redraw loop cannot flood the queue.
  static trackBattlemapError(scene, err) {
    try {
      if (!scene || !this._isBeneosScene(scene)) return
      const stackTop = this._stackTopLine(err)
      const fp = `battlemap|${scene.id}|${stackTop}`
      const now = Date.now()
      if (now - (this._errorThrottle.get(fp) || 0) < ERROR_THROTTLE_MS) return
      this._errorThrottle.set(fp, now)
      const assetId = this._sceneAssetId(scene)
      const pack = this._scenePack(scene)
      const dir = this._beneosBattlemapDir(scene)
      this._sha256(scene.id).then(hash => {
        this.track("battlemap_error", {
          battlemap_key: this._beneosBattlemapKey(scene),
          // Damit ein Fehler dem Release zugeordnet werden kann, aus dem die
          // Karte stammt. Ueber battlemap_key allein geht das nur bei gut der
          // Haelfte, und gerade bei einer kaputten Szene ist die Frage
          // "welches Release" die erste.
          ...(assetId ? { asset_id: assetId } : {}),
          ...(pack ? { battlemap_pack: pack } : {}),
          // Bei einem Fehler ist der Ordner die Spur zur Datei auf der
          // Platte. Er steht hier auch dann, wenn das Release unbekannt ist,
          // und genau dann braucht ihn jemand.
          ...(dir ? { battlemap_dir: dir } : {}),
          scene_id_hash: hash,
          message: this.sanitize(this._splitStackPackages(err?.message || String(err || "")).message, 200),
          stack_packages: (() => {
            const p = this._splitStackPackages(err?.message || String(err || "")).packages
            return p ? this.sanitize(p, 180) : null
          })(),
          stack_top_line: stackTop,
          module_version: this.moduleVersion(),
          ...this._errorContext()
        })
      })
    } catch (_) { /* swallow */ }
  }

  static _looksLikeBattlemapError(message) {
    try {
      return /texture|canvas|pixi|tile|wall|spritesheet|sprite|loadTexture|draw|baseTexture|video|webm/i.test(String(message || ""))
    } catch (_) { return false }
  }

  /********************************************************************************** */
  // Session sampling: maximum simultaneously-connected players (anonymous count).
  static _sampleSession() {
    try {
      const players = (game.users?.contents || game.users || []).filter(u => u?.active && !u?.isGM).length
      if (players > this._maxPlayerCount) this._maxPlayerCount = players
    } catch (_) { /* swallow */ }
  }

  /**
   * Der Reiter verschwindet aus dem Blick, die Sitzung laeuft weiter.
   *
   * Sichern und wegschicken, sonst nichts. Kein Sitzungsabschluss, keine
   * Szene geschlossen, kein Kampf abgerechnet. Siehe die Begruendung an den
   * Haken in start().
   *
   * Der Nutzen ist trotzdem gross: genau hier verliert der Browser einen
   * Reiter, wenn ihm der Speicher ausgeht, und ohne diese Sicherung waere
   * alles seit dem letzten Sendetakt weg. Der Takt sind fuenfzehn Minuten.
   */
  static _onHide() {
    if (this._unloadDone) return
    // Nicht final: die Seite lebt weiter, die Antwort wird ausgewertet.
    try { this.flush(true, false) } catch (_) {}
    this._sichern()
  }

  /**
   * Die Warteschlange in den Browserspeicher legen.
   *
   * Gekappt bei MAX_BACKUP. Die aeltesten gewinnen, weil die Warteschlange
   * bei Ueberlauf schon die neuesten behaelt; beides zusammen deckt die
   * Sitzung von beiden Enden ab.
   */
  static _sichern() {
    try {
      if (this.queue.length && window.localStorage) {
        window.localStorage.setItem(BACKUP_KEY, JSON.stringify(this.queue.slice(0, MAX_BACKUP)))
      }
    } catch (_) {}
  }

  static _onUnload() {
    // Genau einmal je Sitzung, egal welcher der beiden Abschlusshaken zuerst
    // kommt. `visibilitychange` gehoert ausdruecklich nicht dazu.
    if (this._unloadDone) return
    this._unloadDone = true
    // Close the open map visit and summarise still-running combats with the
    // rounds measured so far, so a hard world-close loses neither.
    try { this._closeSceneTime() } catch (_) {}
    try {
      for (const [id, c] of this._combats) {
        this._combats.delete(id)
        const combat = game.combats?.get?.(id)
        this._emitCombatEncounter(c, Number(combat?.round) || 0)
      }
    } catch (_) {}
    try {
      const durationMin = Math.max(0, Math.round((Date.now() - this._sessionStart) / 60000))
      this.track("session_player_count", {
        max_player_count: this._maxPlayerCount,
        session_duration_minutes: durationMin,
        distinct_scenes_loaded: this._distinctScenes.size,
        system_id: game.system?.id || "",
        hosting_type: this.detectHostingType(),
        module_version: this.moduleVersion()
      })
    } catch (_) { /* swallow */ }
    // Final: die Welt schliesst, eine Antwort erreicht uns nicht mehr.
    try { this.flush(true, true) } catch (_) {}
    this._sichern()
  }

  /********************************************************************************** */
  // Error capture (the "error cloud"). Only Beneos-originated errors are kept.
  static _installErrorCapture() {
    try {
      window.addEventListener("error", (event) => {
        try { this._vonFenster(event?.error, "window", event?.filename, event?.message) } catch (_) {}
      })
      window.addEventListener("unhandledrejection", (event) => {
        try { this._vonFenster(event?.reason, "promise") } catch (_) {}
      })
      // Foundry routes Hooks.onError(...) through the "error" hook.
      Hooks.on("error", (location, err, data) => {
        try {
          const grund = this._hookErrorReason(err, location)
          if (!grund) return
          if (grund === "canvas" && !this._canvasBudgetLeft()) return
          this._captureError(err, data?.context || String(location || "") || "hook", data?.asset_id)
        } catch (_) {}
      })
    } catch (_) { /* swallow */ }
  }

  static _isBeneosStack(stack, filename) {
    try {
      return /beneos-module/.test(String(stack || "")) || /beneos-module/.test(String(filename || ""))
    } catch (_) { return false }
  }

  /**
   * Every stack in an error's `cause` chain, outermost first.
   *
   * Foundry does not throw this class of failure, it WRAPS it. `Hooks.onError`
   * builds `new Error(\`${msg}. ${error.message}\`, { cause: error })`
   * (`hooks.mjs:184` in V14, identical in V13) and only then fires the hook.
   * The wrapper's stack points at Foundry itself; the stack that names the
   * culprit sits in `cause`.
   *
   * Testing `err.stack` alone therefore discarded EVERY wrapped error,
   * including our own. Measured in the lake on 2026-09-09: zero canvas-draw
   * failures across 3.150 error events, although Foundry reports them
   * faithfully every single time.
   *
   * Bounded and cycle-safe on purpose: `cause` is whatever the thrower put
   * there, and an error capture must never be the thing that hangs the client.
   */
  static _stackChain(err, maxLinks = ERROR_CAUSE_MAX_LINKS) {
    const stapel = []
    try {
      const gesehen = new Set()
      let aktuell = err
      for (let i = 0; i < maxLinks && aktuell && typeof aktuell === "object"; i++) {
        if (gesehen.has(aktuell)) break
        gesehen.add(aktuell)
        if (aktuell.stack) stapel.push(String(aktuell.stack))
        aktuell = aktuell.cause
      }
    } catch (_) {}
    return stapel
  }

  /** `_isBeneosStack` over the whole cause chain instead of the outermost stack. */
  static _isBeneosError(err, filename) {
    return this._isBeneosStack(this._stackChain(err).join("\n"), filename)
  }

  /**
   * Does a hooked error belong in the cloud, and on what grounds? Returns
   * `"beneos"`, `"canvas"` or null.
   *
   * Pure and named on purpose: this one comparison decides how much foreign
   * traffic we take on, so the bench measures IT rather than a copy of it.
   *
   * `"canvas"` covers both branches Foundry files under this location, the
   * texture load and the group draw (`board.mjs:1193` and `:1219`). Both are
   * kept regardless of who caused them, for two reasons: the group draw leaves
   * the board black for the rest of the session, because `Canvas#draw` chains
   * on `#drawing.finally` and replays one rejection on every later draw; and
   * the texture branch is the one that CAN be ours, since it fires on a file
   * that will not load.
   *
   * Deliberately this one location and no pattern list. Widen it and this
   * becomes a collection point for other people's noise.
   */
  static _hookErrorReason(err, location) {
    const loc = String(location || "")
    if (this._isBeneosError(err) || /beneos/i.test(loc)) return "beneos"
    if (loc === CANVAS_DRAW_LOCATION) return "canvas"
    return null
  }

  /**
   * The decision both window-level listeners take, in one place: ours goes to
   * the error cloud, and a canvas or texture flavoured failure while a Beneos
   * scene is open goes to the battlemap channel instead.
   *
   * The second branch exists because render failures from Foundry core carry
   * no beneos-module frame at all, so a broken Beneos map is only recognisable
   * by what it looks like and where it happened.
   */
  static _vonFenster(err, kontext, filename, meldung) {
    if (this._isBeneosError(err, filename)) {
      this._captureError(err || { message: meldung }, kontext)
      return
    }
    if (this._looksLikeBattlemapError(err?.message || meldung)) {
      this.trackBattlemapError(canvas?.scene, err || { message: meldung })
    }
  }

  /**
   * Budget for the foreign traffic we newly take on. True at most
   * CANVAS_ERRORS_PER_SESSION times per session.
   *
   * Its own method rather than three lines in the listener, because a cap that
   * cannot be measured is a cap nobody notices breaking: the failure it guards
   * against repeats for hours, and the 60-second throttle does not stop it.
   */
  static _canvasBudgetLeft() {
    if (this._canvasErrorsSent >= CANVAS_ERRORS_PER_SESSION) return false
    this._canvasErrorsSent += 1
    return true
  }

  static _captureError(err, context, assetId) {
    try {
      const errorClass = (err?.name || err?.constructor?.name || "Error").slice(0, 128)
      const geteilt = this._splitStackPackages(err?.message || String(err || ""))
      const message = this.sanitize(geteilt.message, 200)
      const stackTop = this._stackTopLine(err)
      const fp = `${errorClass}|${stackTop}`
      const now = Date.now()
      if (now - (this._errorThrottle.get(fp) || 0) < ERROR_THROTTLE_MS) return
      this._errorThrottle.set(fp, now)
      this.track("beneos_error", {
        error_class: errorClass,
        message,
        // Own field, so neither the 200-character cut nor the per-user
        // variation of the list can touch the message itself.
        stack_packages: geteilt.packages ? this.sanitize(geteilt.packages, 180) : null,
        stack_top_line: stackTop,
        context: context ? String(context).slice(0, 32) : null,
        asset_id: assetId || null,
        module_version: this.moduleVersion(),
        ...this._errorContext()
      })
    } catch (_) { /* swallow */ }
  }

  // Environment snapshot attached to every error: under which conditions did
  // it happen (Foundry/system versions, active Beneos map, hosting) plus the
  // last few event types as breadcrumbs. ~250 chars, stays under the payload cap.
  static _errorContext() {
    try {
      const scene = canvas?.scene
      const unsere = this._isBeneosScene(scene)
      // Einmal ermitteln, nicht zweimal: die Vorlage stand hier mit zwei
      // Aufrufen derselben Funktion, und bei jedem Fehler zaehlt jede Zeile.
      const pack = unsere ? this._scenePack(scene) : ""
      return {
        foundry_version: String(game.version || game.data?.version || "").slice(0, 16),
        system: `${game.system?.id || ""}/${game.system?.version || ""}`.slice(0, 32),
        battlemap_key: unsere ? this._beneosBattlemapKey(scene) : "",
        // Ein Fehler, der nur auf einem Release auftritt, ist ein
        // Releasefehler. Ueber battlemap_key allein war das nicht zu sehen,
        // weil dessen fuehrende Zahl die Szene meint und nicht das Release.
        ...(pack ? { battlemap_pack: pack } : {}),
        hosting: this.detectHostingType(),
        breadcrumbs: this._breadcrumbs.map(b => b.t)
      }
    } catch (_) { return {} }
  }

  /**
   * The one stack line worth carrying, taken across the whole cause chain.
   *
   * Order matters. A Beneos frame anywhere in the chain wins, because that is
   * the line one of us can act on. Only if there is none do we fall back to
   * the INNERMOST cause: the wrapper Foundry builds has frames that say
   * `hooks.mjs` and name nobody, so reading it would replace an answer with a
   * shrug.
   */
  static _stackTopLine(err) {
    try {
      const stapel = this._stackChain(err)
      if (!stapel.length) return ""
      // Only real frames. The line before them is the message, and a message
      // is free text from wherever the error came from: it can carry a token
      // or a person's name, and it would land in this field unfiltered and
      // in the throttling fingerprint on top of that.
      const istRahmen = (l) => /(^at |@).*:\d+:\d+/.test(l)
      const rahmen = (s) => String(s || "").split("\n").map(l => l.trim()).filter(istRahmen)
      for (const s of stapel) {
        const eigen = rahmen(s).find(l => l.includes("beneos-module"))
        if (eigen) return this._kuerzeStackZeile(eigen)
      }
      return this._kuerzeStackZeile(rahmen(stapel[stapel.length - 1])[0] || "")
    } catch (_) { return "" }
  }

  /**
   * Cut a stack line down to the part that identifies code, and drop the
   * origin. Two reasons, and the second one is why it has to hold for EVERY
   * line and not only for the tidy ones: frames of the same package group
   * together regardless of where the world runs, and no customer's host name
   * travels with us.
   *
   * The `modules/` and `systems/` case is the easy one. The case that matters
   * is a frame in Foundry core or in a bundled library, where neither appears
   * and the whole origin used to stay: `https://<customer>.forge-vtt.com/...`
   * is the customer's own name, and a self-hosted `https://vtt.example.de:30000/`
   * is their address. Before this change the event was not sent at all, so the
   * leak would have been introduced here.
   *
   * `sanitize` on top, because a frame is a value from outside like any other.
   */
  static _kuerzeStackZeile(line) {
    let l = String(line || "")
    const paket = l.search(/\b(modules|systems)\//)
    if (paket >= 0) l = l.slice(paket)
    else l = l.replace(/\b[a-z][a-z0-9+.-]*:\/\/[^/\s)]*/gi, "")
    return this.sanitize(l.replace(/[)(]/g, ""), 255)
  }

  /********************************************************************************** */
  // Trim to `max`, collapse whitespace, mask anything that looks like a long
  // token/secret/id pasted into a search box or surfaced in an error message.
  // Split Foundry's own package attribution off the message.
  //
  // "[Detected 2 packages: lib-wrapper(1.13.5.1), beneos-module(14.4.6)]" gets
  // appended to error messages: the packages whose code appears in the stack.
  // That is genuinely useful, and it was being destroyed twice.
  //
  // Corrected on 2026-09-09: this comment used to credit Foundry core. It is
  // libWrapper (`lib-wrapper.js`, `Detected ${n} packages:`); grep finds it
  // nowhere in Foundry's `client/` or `common/` in V13 or V14. That matters
  // for how far the attribution can be trusted: it appears only on errors that
  // travelled through a wrapper libWrapper manages, so its ABSENCE says
  // nothing at all. libWrapper is a required relationship of this module, so
  // it is present, but present is not the same as involved.
  //
  // Measured in the data lake on 2026-08-17, over 2.158 error events carrying
  // such a list:
  //
  //   - The list sits at the END of the message, and sanitize() cuts at 200
  //     characters. 297 lists arrived cut in half, closing bracket and all.
  //   - The list varies with the user's stack, so the same bug produced a
  //     different message per user. 82 of 226 distinct messages were nothing
  //     but this variation, which fragments any grouping by message.
  //
  // Both go away if the list travels in its own field: the message keeps its
  // full 200 characters for the actual error, and the attribution arrives whole.
  static _splitStackPackages(message) {
    const s = String(message || "")
    // Closed form first, then the form that Foundry itself already truncated.
    const m = s.match(/\s*\[Detected [^\]]*\]/) || s.match(/\s*\[Detected .*$/)
    if (!m) return { message: s, packages: null }
    return {
      message: (s.slice(0, m.index) + s.slice(m.index + m[0].length)).trim(),
      packages: m[0].trim()
    }
  }

  static sanitize(str, max = 200) {
    try {
      let s = String(str ?? "")
      s = s.replace(/[A-Za-z0-9_\-]{32,}/g, "<id>")
      s = s.replace(/\s+/g, " ").trim()
      return s.slice(0, max)
    } catch (_) { return "" }
  }

  static async _sha256(text) {
    try {
      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(text || "")))
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("")
    } catch (_) { return "" }
  }
}
