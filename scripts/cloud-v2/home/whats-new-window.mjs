/* "What's new" popup shown once per world start when something has been
   released since the window was last confirmed.

   Two buckets are shown one after the other, never side by side: what the
   account gained through its Patreon support, and what it gained by buying in
   the shop. They read very differently to the customer, so each gets its own
   headline and its own reveal.

   The window does not only show what the account holds. Beneos runs two Patreon
   campaigns and most customers support one of them, so a window filtered by
   ownership would hide half of every release week from exactly the people worth
   telling. Everything released is shown; what the account cannot reach carries a
   lock mark, and its group heading carries the button that would fix that. A
   world with no account at all sees the same list under a neutral headline.

   The cursor lives on the server (users.last_whatsnew_seen_at) and is only
   moved when the user actually confirms the last card. Closing the window with
   the X leaves it untouched, so the announcement comes back next time. */

import { BeneosUtility } from "../../beneos_utility.js"
import { BeneosCloudLogin } from "../../beneos_cloud.js"
import { ackWhatsNew, fetchWhatsNew } from "../services/whats-new-api.mjs"
import { SPELL_SCHOOL_ICONS, spellPlateSpec, spellPlateSvg } from "./spell-plate.mjs"

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api

const SETTING_ENABLED = "beneos-whatsnew-enabled"
// One sound when the window arrives, one per unlock as it lands. The opening
// note is a swoosh rather than a notification chime: the window is a reward,
// not an alert, and a chime on top of the run of unlock notes was too much.
// Each file is probed once per session, because a missing file would otherwise
// make Foundry's audio helper log an error on every single card.
const SFX_OPEN = "modules/beneos-module/ui/sfx/beneos_swoosh.ogg"
const SFX_SPAWN = "modules/beneos-module/ui/sfx/beneos_achievement.ogg"
// Both turned down by a fifth from where they started. The spawn note sits
// lower again because it fires once per unlock.
const SFX_VOLUME_OPEN = 0.4
const SFX_VOLUME_SPAWN = 0.24
const sfxAvailable = new Map()

// Same CDN roots and lookup chain the Home rails use (home-controller.mjs
// thumbnailFor). Battlemaps are the exception: their cover is served from the
// cloud under a stable unsigned path, and the server sends that URL along.
const THUMB_BASE = {
  token: "https://www.beneos-database.com/data/tokens/thumbnails_v2/",
  bmap: "https://www.beneos-database.com/data/battlemaps/thumbnails/",
  item: "https://www.beneos-database.com/data/items/thumbnails/",
  spell: "https://www.beneos-database.com/data/spells/thumbnails/"
}

const TYPE_LABEL_KEY = {
  token: "BENEOS.Cloud.Tab.Tokens",
  bmap: "BENEOS.Cloud.Tab.Maps",
  item: "BENEOS.Cloud.Tab.Items",
  spell: "BENEOS.Cloud.Tab.Spells"
}

// The two Patreon campaigns, and where a group has to send someone who is not
// in the right one. Creatures, loot and spells all come out of the same
// campaign, so they share a key and a destination.
const CAMPAIGN_URL = {
  battlemaps: "https://www.patreon.com/cw/BeneosBattlemaps",
  tokens: "https://www.patreon.com/cw/BeneosTokens"
}

// Reveal order. Maps lead because their cover is the strongest thing the window
// has to show; each group announces itself before its entries arrive.
// `wide` gets the big 16:9 card, everything else a square tile.
const GROUPS = [
  { type: "bmap", wide: true, campaign: "battlemaps", titleKey: "BENEOS.Cloud.WhatsNew.GroupMaps" },
  { type: "token", wide: false, campaign: "tokens", titleKey: "BENEOS.Cloud.WhatsNew.GroupCreatures" },
  { type: "item", wide: false, campaign: "tokens", titleKey: "BENEOS.Cloud.WhatsNew.GroupItems" },
  { type: "spell", wide: false, campaign: "tokens", titleKey: "BENEOS.Cloud.WhatsNew.GroupSpells" }
]

// Reveal timing in milliseconds. The card wipes in first, then the sequence
// runs: heading, then its entries one every REVEAL_STEP. Half a second between
// unlocks is deliberate and set by hand. It is slow enough to watch each one
// land instead of seeing a list assemble itself, which is the whole point of
// the window. The confirm button works throughout, so a long haul never traps
// anyone behind the animation.
// Late enough that the window has faded up and the card has finished wiping in
// before the first heading appears, so the opening note gets an empty card to
// itself.
const REVEAL_START = 900
const REVEAL_TITLE_HOLD = 400
const REVEAL_STEP = 500

// A spell shown as a plate assembles itself (glyph, ring, level), which needs
// more room than a pop. Operator decision 16.12.2026: one second each up to
// eight plates, beyond that the plates share eight seconds, but never less
// than 0.4 s each, and the floor wins. Twenty-four plates therefore take 9.6 s.
// Entries without a plate keep REVEAL_STEP, so a card where the catalog came
// too late does not stall between two pops.
const PLATE_STEP = 1000
const PLATE_BUDGET = 8000
const PLATE_STEP_FLOOR = 400

// How long the window waits for the spell catalog before it renders, and only
// when it needs the catalog at all (see present()).
const CATALOG_WAIT_MS = 5000

// Ids inside the inline plates must be unique across the document.
let plateSerial = 0

/** Server asset type to the type string the module's catalog and tabs use. */
function toModuleType(serverType) {
  return String(serverType) === "battlemap" ? "bmap" : String(serverType)
}

/** "0163_fracture_focus" to "Fracture Focus": number prefix off, words capitalised. */
function nameFromKey(key) {
  return String(key ?? "")
    .replace(/^\d+_/, "")
    .split("_")
    .filter(Boolean)
    .map(word => word[0].toUpperCase() + word.slice(1))
    .join(" ")
}

/**
 * The name an entry shows, one rule for every type. The server sends the asset
 * name, and for spells that is the folder name ("0163_fracture_focus"). Only
 * that known wrong case is replaced: a name that is empty or equal to the key
 * gives way to the catalog name, then to one built from the key. Any other
 * server name stays as it is, even where the catalog spells it differently.
 */
function displayName(entry, catalogEntry) {
  const key = String(entry.key ?? "")
  const server = String(entry.name ?? "")
  if (server && server !== key) return server
  const fromCatalog = String(catalogEntry?.name ?? "")
  if (fromCatalog && fromCatalog !== key) return fromCatalog
  return nameFromKey(key) || key
}

export class BeneosWhatsNewWindow extends HandlebarsApplicationMixin(ApplicationV2) {

  static DEFAULT_OPTIONS = {
    id: "beneos-whatsnew-window",
    classes: ["beneos-cloud-app", "beneos_module", "beneos-whatsnew-window"],
    tag: "section",
    window: {
      title: "BENEOS.Cloud.WhatsNew.Title",
      // No icon in the title bar. The logo in the card already says who this is
      // from, and a second mark beside it was one too many.
      icon: false,
      resizable: false,
      minimizable: false
    },
    // Wide enough for a full-width 16:9 release cover: the cover is the selling
    // point, so it gets the room and is never cut to fit.
    position: { width: 720, height: 760 },
    actions: {
      whatsNewAdvance: BeneosWhatsNewWindow._onAdvance,
      whatsNewOpen: BeneosWhatsNewWindow._onOpenEntry,
      whatsNewJoin: BeneosWhatsNewWindow._onJoinCampaign,
      whatsNewLogin: BeneosWhatsNewWindow._onLogin
    }
  }

  static PARTS = {
    body: { template: "modules/beneos-module/templates/cloud-v2/home/whats-new.hbs" }
  }

  constructor(payload, options = {}) {
    super(options)
    this.payload = payload
    this.cardIndex = 0
    // Only non-empty buckets become cards, so a pure shop unlock never shows an
    // empty Patreon page first. Patreon leads because it is the recurring case.
    this.cards = []
    if (payload?.patreon?.items?.length) this.cards.push({ kind: "patreon", bucket: payload.patreon })
    if (payload?.shop?.items?.length) this.cards.push({ kind: "shop", bucket: payload.shop })
    this.acknowledged = false
  }

  get title() {
    return game.i18n.localize("BENEOS.Cloud.WhatsNew.Title") || "New for you"
  }

  /**
   * Entry point for the world-start orchestrator. Resolves to true when a window
   * was opened, so the caller can keep its "only one Beneos window per load"
   * rule. Never throws and never notifies: if anything is missing, the world
   * simply starts without a popup.
   *
   * This window is the least important thing that happens at world start. Every
   * branch below therefore fails towards silence, and nothing here is allowed to
   * hold up the rest of the boot. An offline world never opens it and never logs
   * anything louder than a debug line.
   *
   * `optionen` ({ loginSchritte, schrittMs, hartMs }) shorten the sign-in wait
   * for tests; beneos_tours.js passes none.
   */
  static async present(optionen = {}) {
    try {
      if (!game.user?.isGM) return false
      let enabled = true
      try { enabled = game.settings.get(BeneosUtility.moduleID(), SETTING_ENABLED) !== false }
      catch (_e) { enabled = true }
      if (!enabled) return false
      // Cheapest gate first, before any waiting: no network, no window, and in
      // particular no wait for a login that cannot happen.
      if (BeneosWhatsNewWindow.#isOffline()) return false

      const storedId = BeneosWhatsNewWindow.#storedFoundryId()
      let loggedIn = false
      if (storedId) {
        // MO-177: wait for the OUTCOME of the world-start sign-in, not a wall
        // clock. Measured: the page was blocked 33.7 s after ready, and a
        // 15 second deadline by Date.now ran out although the cloud had
        // answered in 0.56 s. See cloud-v2/anmelde-warten.mjs.
        loggedIn = (await game.beneos?.cloud?.warteAufAnmeldung?.({
          schritte: optionen.loginSchritte,
          schrittMs: optionen.schrittMs,
          hartMs: optionen.hartMs,
          istOffline: () => BeneosWhatsNewWindow.#isOffline()
        })) === true
        // A world that HAS an account must never be shown the account-free
        // card. If the login is slow, expired or unreachable, the honest answer
        // is to stay quiet: guessing "not signed in" would put a stack of Join
        // Patreon buttons in front of a paying customer.
        if (!loggedIn) return false
      }

      const payload = await fetchWhatsNew({ loggedIn })
      if (!payload) return false

      const win = new BeneosWhatsNewWindow(payload)
      if (!win.cards.length) return false
      // Before the first frame, so the opening note is heard the moment the
      // window appears and every later note lands on its own unlock. The
      // catalog wait and the glyph preload run alongside, never after it.
      const hasSpells = win.#hasSpells()
      const needsCatalog = hasSpells && !game.beneos?.databaseHolder
      const started = Date.now()
      const [catalog] = await Promise.all([
        needsCatalog ? BeneosWhatsNewWindow.#waitForCatalog() : Promise.resolve("not-needed"),
        BeneosWhatsNewWindow.#preloadSfx(),
        hasSpells ? BeneosWhatsNewWindow.#preloadSchoolIcons() : Promise.resolve()
      ])
      // One line per world start, so the race with the catalog can be measured
      // (MO-177 K9) without a debugger attached.
      console.debug(`[Beneos What's New] catalog at render: ${!!game.beneos?.databaseHolder}, wait: ${catalog}, ${Date.now() - started} ms`)
      await win.render({ force: true })
      return true
    } catch (err) {
      // Debug, not warn: an unreachable cloud is an ordinary condition for this
      // window, not a fault the user needs to read about at every world start.
      console.debug("[Beneos What's New] not shown:", err?.message ?? err)
      return false
    }
  }

  /**
   * Whether there is any point in trying.
   *
   * Two independent signals, because neither alone covers the cases that
   * matter. navigator.onLine is only trusted in the negative: true means
   * "attached to a network", which a Foundry server on a LAN with no way out
   * also reports. The module's own serverOffline flag covers exactly that gap,
   * because it is set the moment one of its own requests fails at the network
   * level, and it is usually already set by the time this window is asked, the
   * login attempt having run first.
   */
  static #isOffline() {
    if (!!globalThis.navigator && globalThis.navigator.onLine === false) return true
    return game.beneos?.cloud?.serverOffline === true
  }

  static #storedFoundryId() {
    let storedId = ""
    try { storedId = game.settings.get(BeneosUtility.moduleID(), "beneos-cloud-foundry-id") || "" }
    catch (_e) { storedId = "" }
    return (!storedId || storedId === "anonymous") ? "" : storedId
  }

  /** Whether any card carries a spell, the only entries the catalog changes. */
  #hasSpells() {
    return this.cards.some(card => (card.bucket?.items ?? []).some(entry => toModuleType(entry.type) === "spell"))
  }

  /**
   * Wait for the spell catalog, bounded.
   *
   * Only called when the card has spells and the catalog is not there yet: it
   * gives the plates and the spell names, nothing else. The module stores the
   * whole load chain including its catch as game.beneos.databaseReady, so the
   * promise settles even when loading failed; the catch here covers anything
   * that still rejects. Without the catalog the spell tiles fall back to the
   * preview image, never to a silent window.
   *
   * Resolves to "settled", "failed", "timeout" or "missing" for the debug line.
   * "settled" only says the load is over: the module's chain never rejects, so
   * a failed load settles too. Whether the catalog arrived is the line's other
   * value, catalog at render.
   */
  static async #waitForCatalog(timeoutMs = CATALOG_WAIT_MS) {
    const ready = game.beneos?.databaseReady
    if (!ready || typeof ready.then !== "function") return "missing"
    let timer = null
    try {
      return await Promise.race([
        Promise.resolve(ready).then(() => "settled", () => "failed"),
        new Promise(resolve => { timer = setTimeout(() => resolve("timeout"), timeoutMs) })
      ])
    } catch (_e) {
      return "failed"
    } finally {
      clearTimeout(timer)
    }
  }

  /**
   * Load the eight school glyphs before the window opens.
   *
   * The glyph is an image inside the inline plate SVG, and an image there only
   * starts loading when it is inserted. On the first window after an update the
   * cache is cold, and the plate would pop in without its glyph and the glyph
   * jump in afterwards. Bounded like the sound preload, and a failure is
   * swallowed: the plate then simply loads the glyph itself.
   */
  static async #preloadSchoolIcons(timeoutMs = 1500) {
    if (typeof globalThis.Image !== "function") return
    const bounded = (src) => Promise.race([
      new Promise((resolve) => {
        const img = new globalThis.Image()
        img.onload = img.onerror = () => resolve()
        img.src = src
        img.decode?.().then(resolve, resolve)
      }),
      new Promise(resolve => setTimeout(resolve, timeoutMs))
    ]).catch(() => {})
    await Promise.all(Object.values(SPELL_SCHOOL_ICONS).map(bounded))
  }

  async _prepareContext() {
    const card = this.cards[this.cardIndex] ?? this.cards[0]
    const total = this.cards.length
    const isLast = this.cardIndex >= total - 1

    // One catalog snapshot per type per render: BeneosDatabaseHolder.getAll
    // hands out a structuredClone of the whole category, so calling it per row
    // would clone the catalog once for every line in the list.
    const catalogs = {}
    const catalogFor = (type) => {
      if (!(type in catalogs)) {
        try { catalogs[type] = game.beneos?.databaseHolder?.getAll?.(type) || {} }
        catch (_e) { catalogs[type] = {} }
      }
      return catalogs[type]
    }

    // Shop entries are paid for and therefore always reachable, whatever the
    // Patreon situation is. Only the release card can hold locked rows.
    const isShopCard = card?.kind === "shop"
    const access = this.#campaignAccess()

    const entries = (card?.bucket?.items ?? []).map(entry => {
      const type = toModuleType(entry.type)
      // The catalog is cloned per type, so it is only read where it is needed:
      // for a spell plate, or for a name the server did not really send.
      const needsCatalog = type === "spell" || !entry.name || entry.name === entry.key
      const catalogEntry = needsCatalog ? catalogFor(type)?.[entry.key] : undefined
      // A plate needs the catalog's school and level. Without them the tile
      // shows the preview image with the ordinary pop, never a guessed plate.
      const spec = type === "spell" && catalogEntry?.properties ? spellPlateSpec(catalogEntry.properties) : null
      return {
        key: entry.key,
        name: displayName(entry, catalogEntry),
        type,
        locked: !isShopCard && entry.owned !== true,
        typeLabel: game.i18n.localize(TYPE_LABEL_KEY[type] ?? ""),
        thumbnail: this.#thumbnailFor(type, entry.key, entry.thumbnailUrl, catalogFor),
        plate: spec ? { spec, svg: spellPlateSvg(spec, `bwn-sp-${++plateSerial}-`) } : null
      }
    })

    // One timeline across the whole card: every heading and every entry gets an
    // absolute delay, so the browser plays them in written order without the
    // window having to drive the sequence from JavaScript. Plates get their own
    // step (see PLATE_STEP), everything else REVEAL_STEP.
    const step = REVEAL_STEP
    const plateCount = entries.filter(e => e.plate).length
    const plateStep = plateCount <= PLATE_BUDGET / PLATE_STEP
      ? PLATE_STEP
      : Math.max(PLATE_STEP_FLOOR, Math.round(PLATE_BUDGET / plateCount))
    let clock = REVEAL_START
    const groups = []
    for (const group of GROUPS) {
      const items = entries.filter(e => e.type === group.type)
      if (!items.length) continue
      const titleDelay = clock
      clock += REVEAL_TITLE_HOLD
      for (const item of items) {
        item.delay = clock
        // The plate's phases scale with its slot (--bwn-u in the CSS).
        item.unit = item.plate ? plateStep : step
        clock += item.unit
      }
      // The campaign flag answers the common case ("you support the other
      // Patreon"); the per-entry check catches the rarer one, where someone is
      // in the right campaign but on a tier that does not cover this drop.
      const hasCampaign = isShopCard || access[group.campaign] === true
      groups.push({
        title: game.i18n.localize(group.titleKey),
        isWide: group.wide,
        titleDelay,
        items,
        showJoin: !hasCampaign || items.some(item => item.locked),
        showLogin: !isShopCard && !access.loggedIn,
        joinUrl: CAMPAIGN_URL[group.campaign]
      })
    }

    // The Patreon headline is a thank-you, and it only holds if the whole card
    // is in fact a download for this account. One locked row already makes it
    // false: a card that says "new downloads for your Patreon support" over a
    // list of covers with locks on them tells the reader the opposite of what
    // they can see.
    const thanksForSupport = access.loggedIn && !entries.some(entry => entry.locked)
    let headlineKey = "BENEOS.Cloud.WhatsNew.PublicHeadline"
    let sublineKey = "BENEOS.Cloud.WhatsNew.PublicSubline"
    if (isShopCard) {
      headlineKey = "BENEOS.Cloud.WhatsNew.ShopHeadline"
      sublineKey = "BENEOS.Cloud.WhatsNew.ShopSubline"
    } else if (thanksForSupport) {
      headlineKey = "BENEOS.Cloud.WhatsNew.PatreonHeadline"
      sublineKey = "BENEOS.Cloud.WhatsNew.PatreonSubline"
    }

    const overflow = card?.bucket?.overflow ?? 0
    return {
      kind: card?.kind ?? "patreon",
      groups,
      overflowDelay: clock,
      headline: game.i18n.localize(headlineKey),
      subline: game.i18n.localize(sublineKey),
      joinLabel: game.i18n.localize("BENEOS.Cloud.WhatsNew.JoinPatreon"),
      loginLabel: game.i18n.localize("BENEOS.Cloud.WhatsNew.LoginToDownload"),
      lockedLabel: game.i18n.localize("BENEOS.Cloud.WhatsNew.Locked"),
      overflow,
      overflowLabel: overflow > 0
        ? game.i18n.format("BENEOS.Cloud.WhatsNew.More", { count: overflow })
        : "",
      showCounter: total > 1,
      counterLabel: game.i18n.format("BENEOS.Cloud.WhatsNew.Counter", {
        current: this.cardIndex + 1, total
      }),
      buttonLabel: game.i18n.localize(isLast
        ? "BENEOS.Cloud.WhatsNew.Confirm"
        : "BENEOS.Cloud.WhatsNew.Next"),
      optOutLabel: game.i18n.localize("BENEOS.Cloud.WhatsNew.DontShowAgain"),
      hintLabel: game.i18n.localize("BENEOS.Cloud.WhatsNew.ClickHint")
    }
  }

  /**
   * Which of the two Patreon campaigns this account supports.
   *
   * Read from the module's own cloud singleton, not from the popup payload: it
   * already keeps these flags, persisted from the login response, and a second
   * source for the same fact would be a second thing to keep in step.
   *
   * Logged out forces both to false. The flags survive a restart on purpose, so
   * a world whose account signed out would otherwise still claim the support of
   * whoever was signed in last.
   */
  #campaignAccess() {
    const loggedIn = !!this.payload?.loggedIn
    const cloud = game.beneos?.cloud
    const has = (campaign) => {
      if (!loggedIn) return false
      try { return cloud?.hasCampaignAccess?.(campaign) === true }
      catch (_e) { return false }
    }
    return { loggedIn, battlemaps: has("battlemaps"), tokens: has("tokens") }
  }

  /** Server URL first (battlemaps), else the catalog lookup chain. */
  #thumbnailFor(type, key, serverUrl, catalogFor) {
    if (serverUrl) return serverUrl
    const base = THUMB_BASE[type]
    if (!base) return ""
    const data = catalogFor(type)?.[key]
    const file = data?.properties?.thumbnail
      || data?.properties?.icon
      || data?.thumbnail
      || data?.icon
      || `${key}.webp`
    return `${base}${file}`
  }

  _onRender(context, options) {
    super._onRender?.(context, options)
    try {
      const box = this.element?.querySelector?.('input[name="beneos-whatsnew-optout"]')
      if (box) {
        box.addEventListener("change", async ev => {
          try {
            await game.settings.set(BeneosUtility.moduleID(), SETTING_ENABLED, !ev.target.checked)
          } catch (err) {
            console.warn("[Beneos What's New] Could not persist opt-out:", err)
          }
        })
      }
      // A click on the card that misses every control ends the reveal. The card
      // element is replaced with every render, so the listener goes with it.
      this.element?.querySelector?.(".bwn-card")
        ?.addEventListener?.("click", event => this._onRevealSkip(event))
    } catch (err) {
      console.warn("[Beneos What's New] Render wiring failed:", err)
    }
    // Both sounds belong to the card, not to the window: they play again when
    // the second card comes up.
    BeneosWhatsNewWindow.#playSfx(SFX_OPEN, SFX_VOLUME_OPEN)
    this.#scheduleSpawnSounds()
    this.#releasePopAfterLanding()
    this.#settleScrollbar()
  }

  /**
   * One sound per unlock, fired on the same schedule the CSS uses, so the note
   * lands with the pop rather than in a burst at the end.
   *
   * The timers are owned by the window and cleared before every render and on
   * close. Without that, advancing to the shop card or closing the window early
   * would leave the previous card's notes playing into an empty screen.
   *
   * Locked entries stay silent. The note is the reward for having unlocked
   * something; sounding it over content the account cannot reach would spend the
   * reward on a disappointment, and it is what separates the two kinds of row
   * here as clearly as the lock mark does.
   */
  #scheduleSpawnSounds() {
    this.#clearSpawnSounds()
    this.spawnTimers = []
    const nodes = this.element?.querySelectorAll?.('[data-action="whatsNewOpen"]:not(.is-locked)') ?? []
    for (const node of nodes) {
      const delay = parseInt(node.style.getPropertyValue("--bwn-d"), 10)
      if (!Number.isFinite(delay)) continue
      this.spawnTimers.push(setTimeout(() => {
        // Quieter than the opening note: two dozen of these in a row should
        // read as a run of small rewards, not as an alarm.
        BeneosWhatsNewWindow.#playSfx(SFX_SPAWN, SFX_VOLUME_SPAWN)
      }, Math.max(0, delay)))
    }
  }

  /**
   * Drop the reveal class once an entry has landed.
   *
   * Two reasons, and the first is a real defect rather than housekeeping: the
   * pop runs with fill-mode both, so its final transform stays applied forever
   * and silently wins over the hover lift, which would never move. Removing the
   * class hands the element back to normal styling. It also releases the
   * compositor layer the reveal asked for, which there is no reason to keep.
   */
  #releasePopAfterLanding() {
    for (const node of this.element?.querySelectorAll?.(".bwn-pop") ?? []) {
      node.addEventListener("animationend", event => {
        // Plate tiles fade their frame in instead of popping; the plate parts
        // inside run their own animations, which must not release the tile.
        if (event.target !== node) return
        if (event.animationName !== "bwn-pop-in" && event.animationName !== "bwn-plate-in") return
        node.classList.remove("bwn-pop")
        node.style.willChange = "auto"
      }, { once: false })
    }
  }

  /**
   * Decide the scrollbar once, before the reveal starts.
   *
   * Left to `overflow-y: auto` the browser re-decides on every frame, and a
   * popping entry is briefly larger than its final size: just enough to grow
   * the scroll area, flash a scrollbar in, and shift the whole card sideways
   * for a few frames. Measured with the list clipped, so the transient size of
   * the animation cannot influence the answer, only the finished layout can.
   *
   * The entries already occupy their space while still invisible (the reveal
   * fills backwards), so the finished height is known from the first frame.
   */
  #settleScrollbar() {
    const list = this.element?.querySelector?.(".bwn-list")
    if (!list) return
    const decide = () => {
      list.classList.remove("is-scrolling")
      if (list.scrollHeight > list.clientHeight + 1) list.classList.add("is-scrolling")
    }
    decide()
    // A second pass after layout has settled: covers wrap their titles onto a
    // second line at some window widths, which changes the answer.
    requestAnimationFrame(() => requestAnimationFrame(decide))
  }

  #clearSpawnSounds() {
    for (const timer of this.spawnTimers ?? []) clearTimeout(timer)
    this.spawnTimers = []
  }

  /**
   * End the reveal on a click into empty card space (operator decision
   * 16.12.2026). A click on an entry still opens it, as the hint below the list
   * says, and so does every other control; only a click that hits none of them
   * skips ahead. The card then shows its finished state at once (is-revealed
   * in the CSS) and the unlock notes still waiting are dropped with it.
   * Escape stays with Foundry, where it closes the window.
   */
  _onRevealSkip(event) {
    const target = event?.target
    if (!target?.closest?.(".bwn-card")) return
    if (target.closest("button, a, input, label")) return
    const card = this.element?.querySelector?.(".bwn-card")
    if (!card) return
    card.classList.add("is-revealed")
    this.#clearSpawnSounds()
  }

  _onClose(options) {
    this.#clearSpawnSounds()
    super._onClose?.(options)
  }

  /**
   * Play a sound once the file has been confirmed to exist. The probe runs once
   * per file per session and the answer is remembered: without it a module build
   * that ships without a sound would log an audio error for every card, and for
   * the spawn note for every single unlock, which is a lot of noise for
   * something purely decorative.
   */
  static #playSfx(src, volume) {
    // Only a missing file silences playback, and that is decided by asking the
    // server for it, once. A failed preload must never silence anything: it can
    // fail for reasons that have nothing to do with the file being there, and
    // treating that as "missing" turned the whole window mute.
    if (sfxAvailable.get(src) === false) return
    const play = () => {
      try {
        const helper = foundry.audio?.AudioHelper
        if (helper?.play) helper.play({ src, volume, autoplay: true, loop: false }, false)
      } catch (_e) { /* no audio context yet */ }
    }
    if (sfxAvailable.get(src) === true) { play(); return }
    fetch(src, { method: "HEAD" })
      .then(response => {
        sfxAvailable.set(src, response.ok)
        if (response.ok) play()
        else console.debug(`[Beneos What's New] sound missing, staying silent: ${src}`)
      })
      .catch(() => { /* leave undecided, try again next time */ })
  }

  /**
   * Load both sounds into the audio cache before the window opens.
   *
   * Without this the notes do not follow the reveal, they arrive in a heap: the
   * first play triggers the fetch and decode, every play started while that is
   * still running waits on the same buffer, and they all fire together the
   * moment it resolves. Preloading makes each timed play immediate, which is
   * what turns the run of unlocks into a click, click, click.
   *
   * Purely an optimisation. A preload that fails says nothing about whether the
   * file exists, so it is swallowed and playback still goes ahead; the timing
   * is then merely as good as the browser manages on its own.
   *
   * Bounded, and that bound is load-bearing. Foundry keeps its audio locked
   * until the page has seen a user gesture, and a world load reaches the ready
   * hook before the user has clicked anything, so preloadSound() returns a
   * promise that simply never settles. Awaiting it without a limit hangs the
   * whole world-start chain: no window, and no update notice behind it either.
   * Waiting a moment for a nicety is fine, waiting forever is not.
   */
  static async #preloadSfx(timeoutMs = 1500) {
    const helper = foundry.audio?.AudioHelper
    if (!helper?.preloadSound) return
    const bounded = (src) => Promise.race([
      Promise.resolve().then(() => helper.preloadSound(src)),
      new Promise(resolve => setTimeout(resolve, timeoutMs))
    ]).catch(err => console.debug(`[Beneos What's New] preload skipped for ${src}:`, err?.message ?? err))
    await Promise.all([SFX_OPEN, SFX_SPAWN].map(bounded))
  }

  static async _onAdvance(event, _target) {
    event.preventDefault()
    if (this.cardIndex < this.cards.length - 1) {
      this.cardIndex += 1
      await this.render({ parts: ["body"] })
      return
    }
    // Last card confirmed: this is the only path that moves the cursor.
    this.acknowledged = true
    try { await ackWhatsNew(this.payload?.serverTime, { loggedIn: !!this.payload?.loggedIn }) }
    catch (err) { console.warn("[Beneos What's New] Acknowledge failed:", err) }
    await this.close()
  }

  /**
   * Open the Patreon campaign this group belongs to. The window stays open and
   * the cursor stays put: someone who steps out to look at a campaign page
   * should come back to the rest of the list, and should see it again next
   * world start if they never got round to confirming it.
   */
  static _onJoinCampaign(event, target) {
    event.preventDefault()
    const url = target?.dataset?.url
    if (url) window.open(url, "_blank", "noopener,noreferrer")
  }

  /** Open the cloud login. Same reasoning as above: window and cursor untouched. */
  static _onLogin(event, _target) {
    event.preventDefault()
    try { new BeneosCloudLogin("whatsNew").render(true) }
    catch (err) { console.warn("[Beneos What's New] Could not open the login:", err) }
  }

  /**
   * Open the cloud window on the clicked entry. Battlemaps focus their release
   * card directly; tokens, items and spells switch to their tab with the name
   * seeded into the text filter, which is the same route the Home rails take.
   */
  static async _onOpenEntry(event, target) {
    event.preventDefault()
    const key = target?.dataset?.entryKey
    const type = target?.dataset?.entryType
    const name = target?.dataset?.entryName || ""
    if (!key || !type) return

    // Close first: the cloud window is large and would otherwise open behind
    // this popup. Closing without confirming leaves the cursor alone on
    // purpose, so the user sees the rest of the list again next time.
    try { await this.close() } catch (_e) { /* already closing */ }

    let Win = globalThis.BeneosCloudWindowV2
    if (!Win) {
      try { Win = (await import("../cloud-window-v2.mjs"))?.BeneosCloudWindowV2 }
      catch (_e) { /* ignore */ }
    }
    if (!Win) return

    const win = game.beneos?.cloudWindowV2 ?? new Win()
    try { await win.render({ force: true }) }
    catch (_e) { try { win.render(true) } catch (_e2) { return } }

    try {
      if (type === "bmap") {
        win.searchMode = "bmap"
        win._bmapViewMode = "releases"
        win.selectedAssetKey = key
      } else {
        win.searchMode = type
        win.selectedAssetKey = null
        win._textFilter = name
      }
      await win.render({ parts: ["header", "home", "sidebar", "results"] })
    } catch (err) {
      console.warn("[Beneos What's New] Could not focus entry in cloud window:", err)
    }
  }
}
