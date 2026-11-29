/**
 * tree-rebuild.test.mjs
 *
 *   node tools/tree-rebuild.test.mjs          prueft scripts/beneos-tree-performance.js
 *   node tools/tree-rebuild.test.mjs --alt    Gegenprobe gegen den Stand vor MO-085
 *
 * WARUM (MO-085)
 *
 * Foundry baut den Ordnerbaum einer Sammlung bei jedem Update eines Dokuments
 * der obersten Ebene neu. Im Angriffszug T9 (FX-200) waren das gemessen rund
 * 14 Neuaufbauten und 73 bis 122 ms auf dem GM, fast alle durch Flag-Updates
 * von midi-qol, die den Baum gar nicht beruehren. Seit MO-085 laesst das Modul
 * den Neuaufbau aus, wenn kein Update einen Schluessel aus TREE_KEYS beruehrt
 * UND die sichtbaren Eintraege dieselben sind wie beim letzten Aufbau. Bei
 * kleinen Sammlungen holt es Ordner und sichtbare Eintraege nicht mehr doppelt.
 *
 * Kein Foundry noetig. Der Test stellt den Kern nach, so weit das Modul ihn
 * benutzt, nach Foundry 14.371 (foundry.mjs):
 *
 *   DirectoryCollectionMixin#initializeTree        Zeile 27759
 *   DirectoryCollectionMixin#_onModifyContents     Zeile 27931
 *   WorldCollection#_getVisibleTreeContents        Zeile 40432
 *   Items5e#_getVisibleTreeContents (dnd5e 6.0.6)  dnd5e.mjs Zeile 80030
 *
 * Jede Sammlung wird nach dem Anlegen einmal aufgebaut, wie beim Weltstart
 * (Game#initializeTrees). Gezaehlt wird, wie oft der nachgestellte
 * Kern-Neuaufbau laeuft, wie oft die Sichtbarkeit gefiltert wird und ob das
 * Rendern weiter angestossen wird.
 *
 * GEGENPROBE: --alt laedt die Datei aus dem festen Stand vor MO-085 (659d3bd,
 * damals origin/stream-beta) und verlangt, dass GENAU die Faelle 1, 6 und 10
 * rot werden. Weicht die Menge ab, ist auch die Gegenprobe rot. So bleibt sie
 * aussagekraeftig, nachdem MO-085 auf stream-beta liegt.
 *
 * Rueckgabe: 0 gruen, 1 rot.
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ALT = process.argv.includes("--alt");
const ALT_COMMIT = "659d3bd";
const ALT_RED = [1, 6, 10];

/* ---------- Nachgestellter Kern ---------- */

const counts = { core: 0, visible: 0, render: 0 };

class CoreDirectoryCollection {
  constructor(entries, folders = []) {
    this.contents = entries;
    this.folders = { contents: folders };
  }

  static _sortAlphabetical(a, b) {
    return (a.name ?? "").localeCompare(b.name ?? "");
  }

  static _sortStandard(a, b) {
    return (a.sort ?? 0) - (b.sort ?? 0);
  }

  get size() {
    return this.contents.length;
  }

  get maxFolderDepth() {
    return 4;
  }

  get sortingMode() {
    return "m";
  }

  has(id) {
    return this.contents.some(entry => entry.id === id);
  }

  _getVisibleTreeContents() {
    counts.visible++;
    return this.contents.filter(entry => entry.visible);
  }

  initializeTree() {
    counts.core++;
    const folders = this.folders.contents;
    const entries = this._getVisibleTreeContents();
    this._coreTree = { root: true, folder: null, depth: 0, visible: true, children: [], entries: entries.slice(), folders: folders.length };
  }

  get tree() {
    return this._coreTree;
  }

  _onModifyContents(action, documents, result, operation, user) {
    if (!operation.parent) this.initializeTree();
    counts.render++;
  }
}

class WorldCollection extends CoreDirectoryCollection {}
class Scenes extends WorldCollection {}
class Actors extends WorldCollection {}

/** Nachbau von dnd5e 6.0.6 Items5e: Items in einem Container fehlen im Baum. */
class Items5e extends WorldCollection {
  _getVisibleTreeContents() {
    return super._getVisibleTreeContents().filter(c => !this.has(c.system?.container));
  }
}

/** Nachbau der Operatoren, die Foundry 14 in den Diff legt (foundry.mjs 9258-9281). */
class ForcedDeletion {}
class ForcedReplacement {
  constructor(value) {
    this.value = value;
  }
}

globalThis.foundry = { documents: { collections: { Scenes, Journal: Scenes } } };
globalThis.Hooks = { once() {} };
globalThis.game = { folders: { size: 2 }, user: { isGM: true }, collections: [] };

/* ---------- Modul laden ---------- */

let modulePath = path.join(ROOT, "scripts", "beneos-tree-performance.js");
if (ALT) {
  const old = execFileSync("git", ["show", `${ALT_COMMIT}:scripts/beneos-tree-performance.js`], { cwd: ROOT });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mo085-alt-"));
  modulePath = path.join(dir, "beneos-tree-performance.mjs");
  fs.writeFileSync(modulePath, old);
}
const mod = await import(pathToFileURL(modulePath).href);
if (ALT) fs.rmSync(path.dirname(modulePath), { recursive: true, force: true });

/* ---------- Faelle ---------- */

const doc = (id, extra = {}) => ({ id, _id: id, name: id, folder: null, sort: 0, visible: true, ...extra });

/** Eine Sammlung, einmal aufgebaut wie beim Weltstart. */
function built(Cls, entries, folders = []) {
  const c = new Cls(entries, folders);
  c.initializeTree();
  return c;
}
const actors = () => built(Actors, [doc("a1"), doc("a2"), doc("a3")]);

const results = [];
function check(nr, label, fn) {
  let ok;
  let detail;
  try {
    [ok, detail] = fn();
  } catch (err) {
    ok = false;
    detail = `Fehler: ${err.message}`;
  }
  results.push({ nr, ok });
  console.log(`${ok ? "gruen" : "ROT  "}  Fall ${String(nr).padStart(2)}  ${label}${detail ? `  (${detail})` : ""}`);
}

/** Ein Update ueber den nachgestellten Kernweg, Rueckgabe: Kern-Neuaufbauten und Renderaufrufe. */
function update(collection, changes, operation = {}) {
  const docs = changes.map((_, i) => collection.contents[i]);
  const before = { core: counts.core, render: counts.render };
  collection._onModifyContents("update", docs, changes, operation, null);
  return { rebuilds: counts.core - before.core, renders: counts.render - before.render };
}

check(1, "Flag- und Systemupdates ohne Baumschluessel bauen nicht neu", () => {
  const c = actors();
  const faelle = [
    [{ _id: "a1", flags: { "midi-qol": { actions: { reaction: true } } } }],
    [{ _id: "a1", system: { attributes: { hp: { value: 3 } } } }],
    [{ _id: "a1", _stats: { modifiedTime: 1 }, flags: { dae: { x: 1 } } }],
    [{ _id: "a1", flags: { "midi-qol": { "-=actions": null } } }],
    [{ _id: "a1", flags: { "midi-qol": { actions: {} } } }, { _id: "a2", flags: { "midi-qol": { actions: {} } } }]
  ];
  const r = faelle.map(changes => update(c, changes));
  const rebuilds = r.reduce((s, x) => s + x.rebuilds, 0);
  const renders = r.reduce((s, x) => s + x.renders, 0);
  return [(rebuilds === 0) && (renders === faelle.length), `Neuaufbauten ${rebuilds} (soll 0), Rendern ${renders} (soll ${faelle.length})`];
});

check(2, "name, folder, sort und ownership bauen genau einmal neu", () => {
  const c = actors();
  const faelle = [
    [{ _id: "a1", name: "x" }],
    [{ _id: "a1", folder: "f1" }],
    [{ _id: "a1", sort: 100 }],
    [{ _id: "a1", ownership: { default: 2 } }],
    [{ _id: "a1", "==ownership": { default: 0 } }],
    [{ _id: "a1", flags: { dae: { x: 1 } } }, { _id: "a2", name: "y" }]
  ];
  const r = faelle.map(changes => update(c, changes).rebuilds);
  return [r.every(n => n === 1), `Neuaufbauten je Update ${r.join(",")} (soll je 1)`];
});

check(3, "Sichtbarkeit von ChatMessage, Playlist und midi-qol messageType baut neu", () => {
  const c = actors();
  const faelle = [
    [{ _id: "a1", whisper: ["u1"] }],
    [{ _id: "a1", author: "u2" }],
    [{ _id: "a1", rolls: [] }],
    [{ _id: "a1", playing: true }],
    [{ _id: "a1", flags: { "midi-qol": { messageType: "attack" } } }],
    [{ _id: "a1", "flags.midi-qol.messageType": "attack" }],
    [{ _id: "a1", "-=flags": null }],
    [{ _id: "a1", flags: { "-=midi-qol": null } }],
    [{ _id: "a1", flags: { "==midi-qol": { actions: {} } } }],
    [{ _id: "a1", flags: null }]
  ];
  const r = faelle.map(changes => update(c, changes).rebuilds);
  return [r.every(n => n === 1), `Neuaufbauten je Update ${r.join(",")} (soll je 1)`];
});

check(4, "create und delete bauen immer neu", () => {
  const c = actors();
  const before = counts.core;
  c._onModifyContents("create", [c.contents[0]], [{ _id: "a1", flags: {} }], {}, null);
  c._onModifyContents("delete", [c.contents[0]], ["a1"], {}, null);
  const rebuilds = counts.core - before;
  return [rebuilds === 2, `Neuaufbauten ${rebuilds} (soll 2)`];
});

check(5, "eingebettete Aenderungen bauen wie im Kern nicht neu", () => {
  const c = actors();
  const r = update(c, [{ items: [{ _id: "i1", name: "Schwert" }] }], { parent: c.contents[0] });
  return [(r.rebuilds === 0) && (r.renders === 1), `Neuaufbauten ${r.rebuilds} (soll 0), Rendern ${r.renders} (soll 1)`];
});

check(6, "kleine Sammlung filtert die Sichtbarkeit je Neuaufbau genau einmal", () => {
  const c = actors();
  const before = counts.visible;
  c.initializeTree();
  const calls = counts.visible - before;
  return [calls === 1, `Sichtbarkeitsfilter ${calls} (soll 1, vor MO-085 2)`];
});

check(7, "disable() schaltet das Auslassen ab", () => {
  const c = actors();
  mod.disable();
  const r = update(c, [{ _id: "a1", flags: { dae: { x: 1 } } }]);
  mod.enable();
  return [r.rebuilds === 1, `Neuaufbauten ${r.rebuilds} (soll 1)`];
});

check(8, "Foundry-14-Operatoren unter flags bauen neu", () => {
  const c = actors();
  const faelle = [
    [{ _id: "a1", flags: { "midi-qol": new ForcedDeletion() } }],
    [{ _id: "a1", flags: { "midi-qol": new ForcedReplacement({ actions: {} }) } }],
    [{ _id: "a1", flags: new ForcedReplacement({ "midi-qol": { actions: {} } }) }]
  ];
  const r = faelle.map(changes => update(c, changes).rebuilds);
  return [r.every(n => n === 1), `Neuaufbauten je Update ${r.join(",")} (soll je 1)`];
});

check(9, "Sichtbarkeit ausserhalb der Schluessel baut neu (dnd5e-Container, fremdes Dokument)", () => {
  // dnd5e: ein Welt-Item wandert in einen Welt-Container im selben Ordner, der Diff traegt nur system.container
  const items = built(Items5e, [doc("c1"), doc("i1", { system: {} })]);
  items.contents[1].system.container = "c1";
  const r1 = update(items, [{ _id: "i1", system: { container: "c1" } }]).rebuilds;
  // fremdes Dokument: a2 wird unsichtbar, das Update betrifft nur a1
  const c = actors();
  c.contents[1].visible = false;
  const r2 = update(c, [{ _id: "a1", flags: { dae: { x: 1 } } }]).rebuilds;
  const sichtbar = items.tree.entries.map(e => e.id).join(",");
  return [(r1 === 1) && (r2 === 1) && (sichtbar === "c1"), `Container ${r1} (soll 1), Baum ${sichtbar} (soll c1), fremdes Dokument ${r2} (soll 1)`];
});

check(10, "Schnellweg: grosse Sammlung baut schnell, neutrales Update laesst den Baum stehen", () => {
  game.folders.size = 200;
  try {
    const folders = Array.from({ length: 200 }, (_, i) => ({ id: `f${i}`, _id: `f${i}`, name: `f${i}`, folder: null, sorting: "m", sort: i }));
    const entries = Array.from({ length: 150 }, (_, i) => doc(`e${i}`, { folder: `f${i % 200}`, sort: i }));
    const c = built(Actors, entries, folders);
    const schnell = c.tree !== c._coreTree;
    const vorher = c.tree;
    const neutral = update(c, [{ _id: "e0", flags: { dae: { x: 1 } } }]).renders;
    const stehen = c.tree === vorher;
    c.contents[0].name = "umbenannt";
    update(c, [{ _id: "e0", name: "umbenannt" }]);
    const neu = c.tree !== vorher;
    return [schnell && (neutral === 1) && stehen && neu, `Schnellweg ${schnell}, Baum steht ${stehen}, Rendern ${neutral}, nach name neu ${neu}`];
  } finally {
    game.folders.size = 2;
  }
});

check(11, "Schranke: viele Ordner anderer Art, Sammlung bleibt beim Kern", () => {
  game.folders.size = 200;
  try {
    const entries = Array.from({ length: 150 }, (_, i) => doc(`e${i}`));
    const c = built(Actors, entries, []);
    return [c.tree === c._coreTree, `Kernbaum ${c.tree === c._coreTree} (soll true)`];
  } finally {
    game.folders.size = 2;
  }
});

/* ---------- Ergebnis ---------- */

const red = results.filter(r => !r.ok).map(r => r.nr);
const summary = `${results.length - red.length} gruen, ${red.length} rot${red.length ? ` (Fall ${red.join(", ")})` : ""}`;
if (ALT) {
  const ok = JSON.stringify(red) === JSON.stringify(ALT_RED);
  console.log(`\nGegenprobe gegen ${ALT_COMMIT}: ${summary}; erwartet rot genau Fall ${ALT_RED.join(", ")}: ${ok ? "ja" : "NEIN"}`);
  process.exit(ok ? 0 : 1);
}
console.log(`\nArbeitsstand: ${summary}`);
process.exit(red.length ? 1 : 0);
