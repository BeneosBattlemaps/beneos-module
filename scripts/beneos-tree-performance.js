/**
 * Sidebar folder tree performance for large worlds.
 *
 * Foundry rebuilds a collection's entire folder tree on every change to a
 * top-level document of that collection. See DirectoryCollectionMixin in
 * foundry.mjs:
 *
 *     _onModifyContents(action, documents, result, operation, user) {
 *       if ( !operation.parent ) this.initializeTree();
 *
 * Embedded documents (tokens, tiles, drawings, journal pages) are exempt, but
 * every scene.update() and every scene.setFlag() triggers a full rebuild.
 *
 * The core builder is O(folders x entries): #classifyFolderContent re-partitions
 * the complete remaining folder and entry arrays once per folder, allocating two
 * fresh arrays each time, and sorts the contents with localeCompare.
 *
 * Measured in the Beneos Universe world (2124 scenes in 1206 folders, 5856
 * journal entries in 342 folders):
 *
 *     game.scenes.initializeTree()    1035 to 1129 ms
 *     game.journal.initializeTree()   1112 to 1135 ms
 *
 * Activating a scene writes a scene document, and deactivating the previous one
 * writes a second, so a plain scene switch froze the interface for about two
 * seconds. Recording the same world at the network layer showed HEAD responses
 * that the server answered in 3 ms arriving in JavaScript 1.4 to 2.3 seconds
 * later, which is that rebuild blocking the main thread.
 *
 * This file replaces the builder with an equivalent grouping pass that indexes
 * folders and entries by their parent once, then walks the tree, which is
 * O(folders + entries). The resulting tree is structurally identical to the one
 * the core builder produces, including the less obvious details:
 *
 *   - folders whose parent is missing, and folders below maxFolderDepth, are
 *     never linked into the tree, yet they still consume their entries, so those
 *     entries vanish from the sidebar rather than falling back to the root
 *   - the deepest allowed level receives entries but no children
 *   - each node sorts by its own folder's sorting mode, and the root is then
 *     re-sorted by the collection's sorting mode
 *
 * Correctness is not asserted, it is checked: game.beneos.treePerf.verify()
 * builds both trees on the live world and deep-compares them.
 *
 * Most of those rebuilds are not needed at all. midi-qol writes action flags
 * on several actors per attack and updates its chat card several times, and
 * each of these rebuilt the actor or message tree (MO-085: about 14 rebuilds
 * and 73 to 122 ms in one attack turn on the GM). An update that touches none
 * of the TREE_KEYS is therefore passed to core with the rebuild skipped.
 *
 * Two safety valves keep the risk contained. Small collections stay on the core
 * builder untouched, and any unexpected shape or thrown error falls back to the
 * core builder for that call.
 *
 * A direct prototype patch is used rather than libWrapper because the target is
 * a mixin-produced prototype that has no stable dotted path, and because the
 * accessor `tree` has to be replaced together with the method that fills it.
 */

const MODULE_ID = "beneos-module";

/** Where the replacement tree is parked. The `tree` accessor prefers it. */
const FAST_TREE = Symbol("beneosFastTree");

/** Marks the prototype as patched so a double import cannot stack wrappers. */
const PATCHED = Symbol("beneosTreePatched");

/** Set on a collection while core runs an update that cannot change its tree. */
const SKIP_REBUILD = Symbol("beneosSkipRebuild");

/** The ids of the visible entries at the last build, see buildWithCore. */
const VISIBLE_IDS = Symbol("beneosVisibleIds");

/**
 * Below this many folder-times-entry comparisons the core builder is kept, so
 * small worlds keep stock behaviour exactly.
 *
 * The core builder is not free below this bound. Measured on Foundry 14.371
 * (MO-085, CPU profile of a GM turn, world with 283 actors and 2067 chat
 * messages): 7 to 12 ms per call for the actors, 3 to 7 ms for the messages.
 * Each comparison reads `entry.folder`, and that field resolves its folder
 * through Folder.get on every read. The bound stays as it is because
 * TREE_KEYS below removes most calls instead: an update that cannot change the
 * tree no longer rebuilds it. Lowering the bound is a separate decision.
 */
const MIN_WORK = 20000;

/**
 * The document fields a top-level update has to touch before the folder tree
 * can change. Core rebuilds the tree on every top-level update
 * (DirectoryCollectionMixin#_onModifyContents in foundry.mjs); an update
 * outside these paths, whose visible entries are also unchanged, is passed on
 * to core with the rebuild skipped.
 *
 * The tree depends on where an entry is filed, how it sorts and whether it is
 * visible to the current user (core's _getVisibleTreeContents filters by
 * `visible`, systems may filter further).
 * Every path below is one of those inputs, read from Foundry 14.371:
 *
 *   folder, name, sort    filing and the "a" and "m" sorting modes
 *   ownership             `visible` of every document that does not override it
 *                         (ClientDocumentMixin, LIMITED) and of JournalEntry
 *                         (OBSERVER)
 *   playing               `visible` of Playlist (isOwner || playing)
 *   whisper, author,      `visible` of ChatMessage (whisper, isAuthor, isRoll)
 *   rolls
 *   flags.midi-qol.       midi-qol 14.6 overrides ChatMessage `visible` and
 *   messageType           `isRoll` on this flag; dnd5e 6.0.6 overrides neither
 *
 * The visibility paths are a shortcut, not the safeguard. Systems also filter
 * in their own _getVisibleTreeContents (dnd5e 6.0.6 drops items that sit in a
 * container), and a visibility change need not touch the updated document at
 * all. That is caught by comparing the visible entries before skipping, see
 * the _onModifyContents wrapper in install(). Filing and order cannot be
 * caught that way, so folder, name and sort are the paths that must be here.
 */
const TREE_KEYS = [
  ["folder"],
  ["name"],
  ["sort"],
  ["ownership"],
  ["playing"],
  ["whisper"],
  ["author"],
  ["rolls"],
  ["flags", "midi-qol", "messageType"]
];

const state = {
  enabled: true,
  core: null,
  counts: { rebuilt: 0, skipped: 0 }
};

const warn = (...args) => console.warn(`${MODULE_ID} | tree-performance |`, ...args);

/* -------------------------------------------- */

/**
 * The parent folder id a document is filed under, or null for the root.
 *
 * Mirrors the core #classifyFolderContent matcher, which accepts a Folder
 * document, a raw id string, or nothing at all:
 *
 *     if ( entry.folder?._id ) return entry.folder._id === folder?._id;
 *     return (entry.folder === folder) || (entry.folder === folder?._id);
 *
 * @param {object} doc
 * @returns {string|null}
 */
function parentKey(doc) {
  const folder = doc.folder;
  if (folder?._id) return folder._id;
  if ((folder === null) || (folder === undefined)) return null;
  return (typeof folder === "string") ? folder : null;
}

/**
 * Whether every document can be grouped by a plain key. Anything else would have
 * to be matched by object identity, which the core builder does but grouping
 * cannot, so those collections stay on the core builder.
 * @param {object[]} docs
 * @returns {boolean}
 */
function isGroupable(docs) {
  for (const doc of docs) {
    const folder = doc.folder;
    if ((folder === null) || (folder === undefined)) continue;
    if (typeof folder === "string") continue;
    if ((typeof folder === "object") && folder._id) continue;
    return false;
  }
  return true;
}

function pushInto(map, key, value) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

/* -------------------------------------------- */

/**
 * Build the folder tree in O(folders + entries).
 * @param {DocumentCollection} collection
 * @param {Folder[]} folders            Same input the core builder receives.
 * @param {object[]} entries            Same input the core builder receives.
 * @returns {object}                    A tree node structure identical to core's.
 */
export function buildFastTree(collection, folders, entries) {
  const cls = collection.constructor;
  const sortAlphabetical = cls._sortAlphabetical;
  const sortStandard = cls._sortStandard;
  const maxFolderDepth = collection.maxFolderDepth;

  // Single indexing pass. This is what replaces the repeated partitioning.
  const foldersByParent = new Map();
  const entriesByFolder = new Map();
  for (const folder of folders) pushInto(foldersByParent, parentKey(folder), folder);
  for (const entry of entries) pushInto(entriesByFolder, parentKey(entry), entry);

  const createNode = (root, folder, depth) => ({ root, folder, depth, visible: false, children: [], entries: [] });
  const tree = createNode(true, null, 0);

  // Breadth-first by depth, mirroring the core loop bound of maxFolderDepth + 1
  // and its `handled` guard against folder cycles.
  const handled = new Set();
  const claimedFolders = new Set();
  const claimedEntries = new Set();
  let level = [tree];

  for (let depth = 1; depth <= maxFolderDepth + 1; depth++) {
    if (!level.length) break;
    const allowChildren = depth <= maxFolderDepth;
    const next = [];

    for (const node of level) {
      if (!node.root) {
        if (handled.has(node.folder.id)) continue;
        handled.add(node.folder.id);
      }
      const key = node.root ? null : node.folder._id;
      const sort = (node.folder?.sorting === "a") ? sortAlphabetical : sortStandard;

      const contents = entriesByFolder.get(key);
      if (contents) {
        node.entries = contents.slice().sort(sort);
        for (const entry of contents) claimedEntries.add(entry);
      }

      if (allowChildren) {
        const subfolders = foldersByParent.get(key);
        if (subfolders) {
          const sorted = subfolders.slice().sort(sort);
          node.children = sorted.map(folder => createNode(false, folder, depth));
          for (const folder of sorted) claimedFolders.add(folder);
          next.push(...node.children);
        }
      }
    }
    level = next;
  }

  // Folders the walk never reached: their parent is gone, or they sit below the
  // depth limit. Core creates a throwaway node for each, lets it swallow its
  // entries, and then drops the node without linking it in. Those entries are
  // therefore absent from the sidebar, and that is reproduced here deliberately
  // so the two builders agree.
  for (const folder of folders) {
    if (claimedFolders.has(folder)) continue;
    const contents = entriesByFolder.get(folder._id);
    if (contents) for (const entry of contents) claimedEntries.add(entry);
  }

  // Whatever is still unclaimed belongs to the root.
  const leftovers = [];
  for (const entry of entries) if (!claimedEntries.has(entry)) leftovers.push(entry);
  if (leftovers.length) tree.entries.push(...leftovers);

  // The root is re-sorted by the collection's mode, not by a folder's.
  const rootSort = (collection.sortingMode === "a") ? sortAlphabetical : sortStandard;
  tree.entries.sort(rootSort);
  tree.children.sort((a, b) => rootSort(a.folder, b.folder));

  // Identical to core: prune invisible branches bottom-up and stamp the folder
  // documents that the sidebar templates read.
  const isGM = game.user.isGM;
  const filterChildren = node => {
    node.children = node.children.filter(child => {
      filterChildren(child);
      return child.visible;
    });
    node.visible = node.root || isGM || ((node.children.length + node.entries.length) > 0);
    if (node.folder) {
      node.folder.displayed = node.visible;
      node.folder.depth = node.depth;
      node.folder.children = node.children;
    }
  };
  filterChildren(tree);

  return tree;
}

/* -------------------------------------------- */

/**
 * A plain object literal, as the keys of an update diff are. Foundry 14 puts
 * deletions and replacements into the diff as operator objects (ForcedDeletion,
 * a ForcedReplacement proxy) rather than as "-=" or "==" keys; their prototype
 * is not Object.prototype, so they count as "set to something other than an
 * object" and rebuild.
 */
const isPlainObject = value => (value !== null) && (typeof value === "object")
  && [Object.prototype, null].includes(Object.getPrototypeOf(value));

/** The ids of a list of entries, as one comparable string. */
const idsOf = entries => entries.map(entry => entry.id ?? entry._id).join(",");

/**
 * Run the core builder and remember which entries it saw as visible. Core asks
 * _getVisibleTreeContents itself; for the length of the call an own property
 * on the collection hands the class method through and keeps its result. The
 * class method is taken from the prototype chain, so system overrides such as
 * dnd5e's Items5e#_getVisibleTreeContents are the ones that run.
 * Without a recorded list the next update rebuilds, so a failure here costs a
 * rebuild and never a stale tree.
 */
function buildWithCore(collection, coreInitializeTree) {
  delete collection[VISIBLE_IDS];
  if (Object.prototype.hasOwnProperty.call(collection, "_getVisibleTreeContents")) {
    return coreInitializeTree.call(collection);
  }
  let recorded = null;
  collection._getVisibleTreeContents = function (...args) {
    const entries = Object.getPrototypeOf(this)._getVisibleTreeContents.apply(this, args);
    recorded = entries;
    return entries;
  };
  let built = false;
  try {
    const result = coreInitializeTree.call(collection);
    built = true;
    return result;
  } finally {
    delete collection._getVisibleTreeContents;
    if (built && Array.isArray(recorded)) collection[VISIBLE_IDS] = idsOf(recorded);
  }
}

/**
 * How a change path relates to TREE_KEYS: "hit" when it is a tree key or lies
 * below one, "parent" when it lies above one, "none" otherwise.
 * @param {string[]} path
 * @returns {"hit"|"parent"|"none"}
 */
function relationToTreeKeys(path) {
  let parent = false;
  for (const key of TREE_KEYS) {
    const shared = Math.min(path.length, key.length);
    let i = 0;
    while ((i < shared) && (path[i] === key[i])) i++;
    if (i < shared) continue;
    if (path.length >= key.length) return "hit";
    parent = true;
  }
  return parent ? "parent" : "none";
}

/**
 * Whether one change object of an update can affect the tree. Keys may carry
 * the deletion and replacement prefixes "-=" and "==", and may be dotted.
 * A parent of a tree key counts when it is replaced, deleted or set to
 * something other than an object, because the key below it changes with it.
 * Anything of unexpected shape counts, so doubt always rebuilds.
 * @param {*} change
 * @param {string[]} [path]
 * @returns {boolean}
 */
export function touchesTreeKey(change, path = []) {
  if (!isPlainObject(change)) return true;
  for (const [rawKey, value] of Object.entries(change)) {
    const prefixed = rawKey.startsWith("-=") || rawKey.startsWith("==");
    const key = prefixed ? rawKey.slice(2) : rawKey;
    const keyPath = path.concat(key.split("."));
    const relation = relationToTreeKeys(keyPath);
    if (relation === "hit") return true;
    if (relation === "parent") {
      if (prefixed || !isPlainObject(value)) return true;
      if (touchesTreeKey(value, keyPath)) return true;
    }
  }
  return false;
}

/**
 * Whether core's _onModifyContents call is a top-level update whose changes
 * all stay clear of TREE_KEYS. Create and delete always rebuild.
 */
function isTreeNeutralUpdate(action, documents, result, operation) {
  if (action !== "update") return false;
  if (operation?.parent) return false;
  if (!Array.isArray(documents) || !Array.isArray(result)) return false;
  if (!result.length || (result.length !== documents.length)) return false;
  return !result.some(change => touchesTreeKey(change));
}

/** Walk up from an object until the prototype that owns `initializeTree`. */
function locatePrototype() {
  // Die Einstiege werden als Funktionen gefuehrt, nicht als Werte.
  //
  // Ein Array wertet alle Eintraege aus, sobald es entsteht. Der dritte greift
  // auf das globale `Scenes` zu, und das ist seit Foundry 13 veraltet: der
  // Zugriff allein schreibt eine Warnung ins Konsolenlog, auch wenn der Wert
  // nie gebraucht wird, weil schon der erste Einstieg trifft. Gemessen am
  // 27.08.2026 auf 13.351: genau eine Warnung je Weltstart, aus dieser Zeile.
  //
  // Der Rueckfall bleibt trotzdem stehen. Er deckt Foundry 12 ab, wo es den
  // Namensraum `foundry.documents.collections` noch nicht gibt, und dort ist
  // der Zugriff nicht veraltet. Foundry 15 entfernt ihn; bis dahin ist die
  // dritte Zeile die einzige Stelle im Modul, die ihn ueberhaupt benutzt.
  const seeds = [
    () => globalThis.foundry?.documents?.collections?.Scenes?.prototype,
    () => globalThis.foundry?.documents?.collections?.Journal?.prototype,
    () => globalThis.Scenes?.prototype
  ];
  for (const gibSeed of seeds) {
    const seed = gibSeed();
    let proto = seed;
    while (proto) {
      if (Object.prototype.hasOwnProperty.call(proto, "initializeTree")) return proto;
      proto = Object.getPrototypeOf(proto);
    }
  }
  return null;
}

function install() {
  const proto = locatePrototype();
  if (!proto) {
    warn("could not locate the collection prototype, leaving core behaviour in place");
    return false;
  }
  if (proto[PATCHED]) return true;

  const coreInitializeTree = proto.initializeTree;
  const coreTreeDescriptor = Object.getOwnPropertyDescriptor(proto, "tree");
  if ((typeof coreInitializeTree !== "function") || (typeof coreTreeDescriptor?.get !== "function")) {
    warn("unexpected shape of initializeTree or the tree accessor, leaving core behaviour in place");
    return false;
  }

  Object.defineProperty(proto, "tree", {
    configurable: true,
    enumerable: coreTreeDescriptor.enumerable,
    get() {
      const fast = this[FAST_TREE];
      return (fast !== undefined) ? fast : coreTreeDescriptor.get.call(this);
    }
  });

  proto.initializeTree = function () {
    if (this[SKIP_REBUILD]) return;
    state.counts.rebuilt++;

    // Decide on an upper bound first. this.size counts every entry, not only
    // the visible ones, and game.folders every folder, not only this type, so
    // the product can only be larger than the exact one. Below the bound the
    // exact one is below it too, and core gets the call without the folder
    // and visibility pass that it would otherwise run a second time.
    const bound = (this.size ?? 0) * (game.folders?.size ?? 0);
    if (!state.enabled || (bound < MIN_WORK)) {
      delete this[FAST_TREE];
      return buildWithCore(this, coreInitializeTree);
    }

    let folders;
    let entries;
    try {
      folders = this.folders?.contents ?? [];
      entries = this._getVisibleTreeContents();
    } catch (err) {
      delete this[FAST_TREE];
      return buildWithCore(this, coreInitializeTree);
    }

    const worthIt = state.enabled && ((folders.length * entries.length) >= MIN_WORK);
    if (!worthIt || !isGroupable(folders) || !isGroupable(entries)) {
      delete this[FAST_TREE];
      return buildWithCore(this, coreInitializeTree);
    }

    try {
      this[FAST_TREE] = buildFastTree(this, folders, entries);
      this[VISIBLE_IDS] = idsOf(entries);
    } catch (err) {
      console.error(`${MODULE_ID} | tree-performance | fast build failed, falling back to core:`, err);
      delete this[FAST_TREE];
      buildWithCore(this, coreInitializeTree);
    }
  };

  // Skip the rebuild for updates that cannot change the tree. Core's method is
  // still called, because it also hands the change on to the sidebar render.
  // Two conditions, both needed: no change touches TREE_KEYS (filing and
  // sorting), and the visible entries are the same ones as at the last build.
  // The second catches what a key list cannot: a system or module that makes
  // visibility depend on its own fields (dnd5e 6 hides items that sit in a
  // container, system.container) or on another document (pf2e party members).
  // It costs one pass of the visibility filter, without the folder work.
  const coreOnModifyContents = Object.prototype.hasOwnProperty.call(proto, "_onModifyContents")
    ? proto._onModifyContents : null;
  if (typeof coreOnModifyContents === "function") {
    proto._onModifyContents = function (action, documents, result, operation, user) {
      let neutral = false;
      try {
        neutral = state.enabled
          && isTreeNeutralUpdate(action, documents, result, operation)
          && (this[VISIBLE_IDS] !== undefined)
          && (idsOf(this._getVisibleTreeContents()) === this[VISIBLE_IDS]);
      } catch (err) {
        neutral = false;
      }
      if (neutral) {
        state.counts.skipped++;
        this[SKIP_REBUILD] = true;
        try {
          return coreOnModifyContents.call(this, action, documents, result, operation, user);
        } finally {
          delete this[SKIP_REBUILD];
        }
      }
      return coreOnModifyContents.call(this, action, documents, result, operation, user);
    };
  } else {
    warn("_onModifyContents is not where it was expected, every update keeps rebuilding the tree");
  }

  proto[PATCHED] = true;
  state.core = { proto, initializeTree: coreInitializeTree, tree: coreTreeDescriptor };
  return true;
}

/* -------------------------------------------- */

/** Reduce a tree to the parts that have to match: shape, order and visibility. */
function snapshot(node) {
  return {
    depth: node.depth,
    folder: node.folder?.id ?? null,
    visible: node.visible,
    entries: node.entries.map(entry => entry.id ?? entry._id ?? null),
    children: node.children.map(snapshot)
  };
}

/**
 * Build both trees for every collection and compare them. This is the evidence
 * that the replacement is equivalent on real data, not an assertion that it is.
 * @param {object} [options]
 * @param {boolean} [options.log=true]
 * @returns {object[]}
 */
export function verify({ log = true } = {}) {
  if (!state.core) {
    warn("not installed, nothing to verify");
    return [];
  }
  const report = [];

  for (const collection of game.collections) {
    let folders;
    let entries;
    try {
      folders = collection.folders?.contents ?? [];
      entries = collection._getVisibleTreeContents();
    } catch (err) {
      continue;
    }
    if (!folders.length && !entries.length) continue;
    if (!isGroupable(folders) || !isGroupable(entries)) {
      report.push({ collection: collection.documentName, skipped: "not groupable" });
      continue;
    }

    // The tree as it stands, before either builder runs: a rebuild skipped by
    // mistake would leave it stale, and building fresh would hide that.
    const kept = collection.tree ? snapshot(collection.tree) : null;

    // Core first, because both builders stamp folder.displayed / depth / children
    // and the fast run has to leave the final state behind.
    const coreStart = performance.now();
    state.core.initializeTree.call(collection);
    const coreMs = performance.now() - coreStart;
    const coreSnapshot = snapshot(state.core.tree.get.call(collection));

    const fastStart = performance.now();
    const fast = buildFastTree(collection, folders, entries);
    const fastMs = performance.now() - fastStart;
    collection[FAST_TREE] = fast;
    collection[VISIBLE_IDS] = idsOf(entries);
    const fastSnapshot = snapshot(fast);

    report.push({
      collection: collection.documentName,
      folders: folders.length,
      entries: entries.length,
      coreMs: Number(coreMs.toFixed(1)),
      fastMs: Number(fastMs.toFixed(1)),
      speedup: Number((coreMs / Math.max(fastMs, 0.01)).toFixed(1)),
      identical: JSON.stringify(coreSnapshot) === JSON.stringify(fastSnapshot),
      current: JSON.stringify(kept) === JSON.stringify(coreSnapshot)
    });
  }

  if (log) console.table(report);
  return report;
}

/** Hand every collection back to the core builder. */
export function disable() {
  state.enabled = false;
  if (!state.core) return;
  for (const collection of game.collections) {
    delete collection[FAST_TREE];
    try { state.core.initializeTree.call(collection); } catch (err) { /* collection has no tree */ }
  }
}

/** Re-enable the fast builder and rebuild every tree with it. */
export function enable() {
  state.enabled = true;
  for (const collection of game.collections) {
    try { collection.initializeTree(); } catch (err) { /* collection has no tree */ }
  }
}

/* -------------------------------------------- */

const installed = install();

Hooks.once("ready", () => {
  if (!installed) return;
  game.beneos = game.beneos ?? {};
  game.beneos.treePerf = { verify, enable, disable, buildFastTree, state };
});
