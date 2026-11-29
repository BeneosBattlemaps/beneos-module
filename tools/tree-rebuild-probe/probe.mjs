/**
 * tree-rebuild-probe/probe.mjs  (MO-085)
 *
 *   node tools/tree-rebuild-probe/probe.mjs [--root <ordner>] [--port <n>] [--behalten] [--out <datei>]
 *
 * Zwei-Werte-Probe in einem echten Foundry, in einer Wegwerf-Instanz. Gemessen
 * wird scripts/beneos-tree-performance.js zweimal in derselben Welt, als
 * "vor" (origin/stream-beta) und als "nach" (Arbeitsstand):
 *
 *   Wert 1, muss sich aendern:  N Flag-Updates an einem Actor. Vorher baut jedes
 *                               den Actor-Baum neu (N), nachher keines (0).
 *   Wert 2, darf sich nicht     Ein Actor wechselt den Ordner. Vorher und nachher
 *           aendern:            genau ein Neuaufbau, der Actor steht im neuen
 *                               Ordner, und verify() meldet identical: true.
 *
 * Ein Neuaufbau zaehlt, wenn game.actors.tree danach ein anderes Objekt ist.
 * Das gilt fuer den Kern-Aufbau und den schnellen Aufbau gleich und braucht
 * nichts aus dem Modul selbst, deshalb misst es beide Staende auf dieselbe Art.
 *
 * Die Instanz ist ganz eigen und wird am Ende geloescht (ohne --behalten):
 *   - eigene Datenwurzel (Name beginnt mit _wegwerf), eigener Port, nie 30000 bis 30005
 *   - Programm Foundry 14.371, Lizenzdatei als Kopie aus v14Data/Config (sha256 im Ergebnis)
 *   - ein Minimal-System ohne Kompendien, keine Module. Die Datei wird nach dem
 *     Weltstart ueber eine Browser-Route geladen und importiert, so braucht es
 *     weder beneos-module mit seinen Pflichtmodulen noch eine Kopie von dnd5e.
 *   - 300 Actors in 30 Ordnern, angelegt beim ersten Lauf (v13test3 hat 283 Actors)
 *
 * Grenze: Die Probe misst das Modul ohne midi-qol und ohne dnd5e. Wie sich das
 * im Angriffszug auswirkt, misst der Vergleichslauf der fx-Stufe (FX-200).
 */

import { execFileSync, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const FVTT = "D:/PNP_Game/Foundry VTT/FoundryVTT";
const APP_MAIN = `${FVTT}/Foundry Virtual Tabletop V14-371/App/resources/app/main.js`;
// Foundry 14.371 verlangt Node 24. Die Electron-Datei des Programms bringt es mit
// (gemessen v24.22.3) und laeuft mit ELECTRON_RUN_AS_NODE=1 als reines Node.
const APP_EXE = `${FVTT}/Foundry Virtual Tabletop V14-371/App/Foundry Virtual Tabletop.exe`;
const LICENSE_FROM = `${FVTT}/v14Data/Config/license.json`;
const CHROME = `${process.env.LOCALAPPDATA}/ms-playwright/chromium-1223/chrome-win64/chrome.exe`;
const WORLD = "mo085-probe";
const SYSTEM = "mo085-probe";
const FLAG_UPDATES = 20;

const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return (i > 0) ? process.argv[i + 1] : fallback;
};
const root = path.resolve(arg("--root", `${FVTT}/_wegwerf-mo085`));
const port = Number(arg("--port", "30085"));
const keep = process.argv.includes("--behalten");
const out = arg("--out", null);

/* ---------- Schranken ---------- */

if (!path.basename(root).startsWith("_wegwerf")) throw new Error(`Datenwurzel ${root}: Name muss mit _wegwerf beginnen`);
if ((port >= 30000) && (port <= 30005)) throw new Error(`Port ${port} gehoert einer festen Instanz`);
if (fs.existsSync(root)) throw new Error(`Datenwurzel ${root} gibt es schon; eine Wegwerf-Instanz beginnt leer`);

const sha256 = file => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const writeJson = (file, data) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
};

/* ---------- Instanz anlegen ---------- */

const licenseSha = sha256(LICENSE_FROM);
fs.mkdirSync(`${root}/Config`, { recursive: true });
fs.copyFileSync(LICENSE_FROM, `${root}/Config/license.json`);
writeJson(`${root}/Config/options.json`, { dataPath: root, port, upnp: false, world: WORLD, hotReload: false, telemetry: false });
writeJson(`${root}/Data/systems/${SYSTEM}/system.json`, {
  id: SYSTEM, title: "MO-085 Probe", version: "1.0.0",
  compatibility: { minimum: "14", verified: "14" },
  documentTypes: { Actor: { probe: {} }, Item: { probe: {} } }
});
writeJson(`${root}/Data/worlds/${WORLD}/world.json`, {
  id: WORLD, title: "MO-085 Probe", system: SYSTEM, version: "1.0.0", coreVersion: "14.371",
  compatibility: { minimum: "14", verified: "14" }
});

const sources = {
  vor: execFileSync("git", ["show", "origin/stream-beta:scripts/beneos-tree-performance.js"], { cwd: REPO, encoding: "utf8" }),
  nach: fs.readFileSync(`${REPO}/scripts/beneos-tree-performance.js`, "utf8")
};
const sourceSha = Object.fromEntries(Object.entries(sources).map(([k, v]) => [k, crypto.createHash("sha256").update(v).digest("hex")]));

/* ---------- Server ---------- */

const base = `http://localhost:${port}`;
const shim = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), "ohne-electron.mjs")).href;
const server = spawn(APP_EXE, ["--import", shim, APP_MAIN, `--dataPath=${root}`, `--port=${port}`, "--headless", "--noupnp"], {
  stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" }
});
const serverLog = [];
server.stdout.on("data", d => serverLog.push(String(d)));
server.stderr.on("data", d => serverLog.push(String(d)));

async function waitForServer() {
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(`${base}/join`, { redirect: "manual" });
      if (r.status === 200) return;
    } catch { /* not up yet */ }
    await new Promise(res => setTimeout(res, 1000));
  }
  throw new Error(`Server auf ${port} nicht bereit:\n${serverLog.join("").slice(-3000)}`);
}

/* ---------- Messung im Browser ---------- */

async function join(browser, code) {
  const context = await browser.newContext();
  await context.route(/\/mo085-probe\/tree\.js/, route => route.fulfill({ status: 200, contentType: "text/javascript", body: code }));
  const page = await context.newPage();
  await page.goto(`${base}/join`);
  await page.waitForSelector("select:has(option)", { state: "attached", timeout: 30000 });
  const users = await page.$$eval("select:has(option) option", os => os.map(o => ({ v: o.value, n: o.textContent.trim() })));
  const gm = users.find(u => u.v && /gamemaster/i.test(u.n)) ?? users.find(u => u.v);
  await page.selectOption("select:has(option)", gm.v);
  await page.click("button[name=join]");
  await page.waitForFunction(() => window.game?.ready === true, null, { timeout: 90000 });
  return { context, page };
}

async function measure(browser, stand) {
  const { context, page } = await join(browser, sources[stand]);
  try {
    return await page.evaluate(async ({ stand, flagUpdates }) => {
      const mod = await import(`/mo085-probe/tree.js?${stand}`);

      if (!game.folders.some(f => f.name === "mo085-00")) {
        const folders = await Folder.createDocuments(Array.from({ length: 30 }, (_, i) => ({ name: `mo085-${String(i).padStart(2, "0")}`, type: "Actor" })));
        await Actor.createDocuments(Array.from({ length: 300 }, (_, i) => ({ name: `Probe ${i}`, type: "probe", folder: folders[i % 30].id })));
      }

      const actors = game.actors;
      // Wie beim Weltstart (Game#initializeTrees): einmal aufbauen, nachdem das
      // Modul geladen ist. Erst danach kennt es die sichtbaren Eintraege.
      actors.initializeTree();
      const proto = Object.getPrototypeOf(actors);
      let ms = 0;
      actors.initializeTree = function () {
        const t = performance.now();
        try { return proto.initializeTree.call(this); } finally { ms += performance.now() - t; }
      };

      try {
        const actor = actors.contents[0];

        // Wert 1: Flag-Updates
        let rebuiltFlag = 0;
        ms = 0;
        for (let i = 0; i < flagUpdates; i++) {
          const before = actors.tree;
          await actor.setFlag("world", "mo085", `${stand}-${i}`);
          if (actors.tree !== before) rebuiltFlag++;
        }
        const msFlag = ms;

        // Wert 2: Ordnerwechsel
        const target = game.folders.find(f => (f.type === "Actor") && (f.id !== actor.folder?.id));
        const before = actors.tree;
        ms = 0;
        await actor.update({ folder: target.id });
        const rebuiltFolder = (actors.tree !== before) ? 1 : 0;
        const msFolder = ms;
        const findNode = node => (node.folder?.id === target.id) ? node : node.children.map(findNode).find(Boolean);
        const node = findNode(actors.tree);
        const inNewFolder = Boolean(node?.entries.some(e => e.id === actor.id));

        const report = mod.verify({ log: false }).filter(r => r.collection === "Actor");
        return {
          stand,
          actors: actors.size,
          actorFolders: game.folders.filter(f => f.type === "Actor").length,
          flagUpdates,
          rebuiltFlag,
          msFlag: Number(msFlag.toFixed(2)),
          rebuiltFolder,
          msFolder: Number(msFolder.toFixed(2)),
          inNewFolder,
          verify: report[0] ?? null
        };
      } finally {
        delete actors.initializeTree;
      }
    }, { stand, flagUpdates: FLAG_UPDATES });
  } finally {
    await page.goto("about:blank");
    await context.close();
  }
}

/* ---------- Ablauf ---------- */

const result = { ticket: "MO-085", port, root, licenseSha, sourceSha, started: new Date().toISOString(), runs: [] };
let exit = 1;
try {
  await waitForServer();
  const require = createRequire(`${process.env.APPDATA}/npm/node_modules/@playwright/mcp/`);
  const { chromium } = require("playwright");
  const browser = await chromium.launch({ headless: true, executablePath: CHROME });
  try {
    for (const stand of ["vor", "nach"]) result.runs.push(await measure(browser, stand));
  } finally {
    await browser.close();
  }

  const [vor, nach] = result.runs;
  result.judge = {
    wert1: { soll: `vor ${FLAG_UPDATES}, nach 0`, ist: `vor ${vor.rebuiltFlag}, nach ${nach.rebuiltFlag}`, ok: (vor.rebuiltFlag === FLAG_UPDATES) && (nach.rebuiltFlag === 0) },
    wert2: {
      soll: "vor 1, nach 1, im neuen Ordner, identical",
      ist: `vor ${vor.rebuiltFolder}, nach ${nach.rebuiltFolder}, Ordner ${vor.inNewFolder}/${nach.inNewFolder}, identical ${vor.verify?.identical}/${nach.verify?.identical}`,
      ok: (vor.rebuiltFolder === 1) && (nach.rebuiltFolder === 1) && vor.inNewFolder && nach.inNewFolder && (vor.verify?.identical === true) && (nach.verify?.identical === true)
    }
  };
  exit = (result.judge.wert1.ok && result.judge.wert2.ok) ? 0 : 2;
} catch (err) {
  result.error = String(err?.stack ?? err);
} finally {
  server.kill();
  await new Promise(res => setTimeout(res, 2000));
  if (!keep) fs.rmSync(root, { recursive: true, force: true });
  result.rootRemoved = !fs.existsSync(root);
  result.ended = new Date().toISOString();
  result.exit = exit;
  const text = JSON.stringify(result, null, 2);
  if (out) fs.writeFileSync(out, text);
  console.log(text);
  process.exit(exit);
}
