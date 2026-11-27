// Tests for check.mjs: the pure helpers on fixture scenes, and the CLI end to end
// on mini ZIP archives that Python writes into a temporary folder.
import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import url from "node:url"
import { execFileSync, spawnSync } from "node:child_process"
import { findOverlays, sceneList } from "./check.mjs"

const CHECK = path.join(path.dirname(url.fileURLToPath(import.meta.url)), "check.mjs")

const v13Scene = (name, overlay) => ({ name, fog: { exploration: true, overlay } })
const v14Scene = (name, levels) => ({ name, fog: { mode: 1 }, levels })

test("findOverlays reports a V13 scene fog.overlay", () => {
  assert.deepEqual(findOverlays([v13Scene("Cave", "beneos_assets/x/fog.webp")]),
    [{ name: "Cave", src: "beneos_assets/x/fog.webp", where: "scene" }])
})

test("findOverlays reports every V14 level fog.src", () => {
  const scene = v14Scene("Keep", [
    { _id: "a", fog: { src: "beneos_assets/x/a.webp" } },
    { _id: "b", fog: { src: null } },
    { _id: "c", fog: { src: "beneos_assets/x/c.webp" } }
  ])
  assert.deepEqual(findOverlays([scene]), [
    { name: "Keep", src: "beneos_assets/x/a.webp", where: "level" },
    { name: "Keep", src: "beneos_assets/x/c.webp", where: "level" }
  ])
})

test("findOverlays stays silent on scenes without an overlay", () => {
  const scenes = [v13Scene("Null", null), v13Scene("Empty", ""), { name: "NoFog" }, v14Scene("Plain", [{ _id: "a" }]), null]
  assert.deepEqual(findOverlays(scenes), [])
})

test("sceneList reads an array or an id-keyed object like the installer, nothing else", () => {
  const a = v13Scene("A", null), b = v13Scene("B", "x.webp")
  assert.deepEqual(sceneList([a, null, 3, b]), [a, b])
  assert.deepEqual(sceneList({ id1: a, id2: b }), [a, b])
  assert.deepEqual(sceneList({}), [])
  for (const bad of [42, "x", null, true]) assert.equal(sceneList(bad), null)
})

function python() {
  for (const exe of ["python", "python3"]) {
    try { execFileSync(exe, ["--version"], { stdio: "ignore" }); return exe } catch (_) { /* next */ }
  }
  return null
}

// Python writes the archive, so the test needs no ZIP library either.
// Argument: JSON list of [entry name, text, with BOM].
const ZIP_WRITER = `
import zipfile, sys, json
with zipfile.ZipFile(sys.argv[1], "w") as z:
    for name, text, bom in json.loads(sys.argv[2]):
        z.writestr(name, (b"\\xef\\xbb\\xbf" if bom else b"") + text.encode("utf-8"))
`

const PY = python()
const NO_PY = PY ? false : "Python not on PATH"

function withTmp(fn) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "fog-overlay-check-"))
  try { fn(tmp) } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
}
function pack(dir, file, entries) {
  fs.mkdirSync(dir, { recursive: true })
  execFileSync(PY, ["-c", ZIP_WRITER, path.join(dir, file), JSON.stringify(entries)])
}
const scenes = (...list) => JSON.stringify(list)
const run = (dir, env) => spawnSync(process.execPath, [CHECK, dir], { encoding: "utf8", env: env ?? process.env })

test("CLI on mini ZIPs: exit 1 with overlay, 0 without, 2 when nothing is measured", { skip: NO_PY }, () => withTmp((tmp) => {
  const withDir = path.join(tmp, "with"), withoutDir = path.join(tmp, "without"), emptyDir = path.join(tmp, "empty")
  fs.mkdirSync(emptyDir)
  // A non-ASCII name: Python on Windows writes stdout as cp1252 unless told otherwise.
  const plain = scenes(v13Scene("Plain ▶ œ", null))
  pack(withDir, "a_foundry_4k.zip", [["data/Scene.json", plain, false]])
  pack(withDir, "b_foundry_4k.zip", [["data/Scene.json", scenes(v13Scene("Fogged", "beneos_assets/x/fog.webp")), false]])
  pack(withoutDir, "a_foundry_4k.zip", [["data/Scene.json", plain, false]])
  pack(withoutDir, "c_free.zip", [["map.webp", "img", false]])

  const hit = run(withDir)
  assert.equal(hit.status, 1, hit.stdout + hit.stderr)
  assert.match(hit.stdout, /scenes=2 overlays=1/)
  assert.match(hit.stdout, /"b_foundry_4k\.zip" \| "Fogged" \| scene \| "beneos_assets\/x\/fog\.webp"/)

  const clean = run(withoutDir)
  assert.equal(clean.status, 0, clean.stdout + clean.stderr)
  assert.match(clean.stdout, /packs=1 noScene=1 scenes=1 overlays=0 unreadable=0/)

  assert.equal(run(emptyDir).status, 2)

  // An unreadable archive makes the run incomplete: never a clean exit 0.
  fs.writeFileSync(path.join(withoutDir, "broken_foundry_4k.zip"), "not a zip")
  const partial = run(withoutDir)
  assert.equal(partial.status, 2, partial.stdout + partial.stderr)
  assert.match(partial.stdout, /unreadable=1/)
}))

test("CLI reads the pack shapes the installer reads", { skip: NO_PY }, () => withTmp((tmp) => {
  // Object keyed by id, with a V13 and a V14 overlay.
  const obj = path.join(tmp, "obj")
  pack(obj, "o.zip", [["data/Scene.json", JSON.stringify({ id1: v13Scene("O1", "a.webp"), id2: v14Scene("O2", [{ fog: { src: "b.webp" } }]) }), false]])
  const o = run(obj)
  assert.equal(o.status, 1, o.stdout + o.stderr)
  assert.match(o.stdout, /scenes=2 overlays=2/)

  // A BOM in front of a clean scene list is readable, not "unreadable".
  const bom = path.join(tmp, "bom")
  pack(bom, "b.zip", [["data/Scene.json", scenes(v13Scene("B", null)), true]])
  const b = run(bom)
  assert.equal(b.status, 0, b.stdout + b.stderr)

  // Only the root data/Scene.json counts, a backup copy in front of it does not.
  const bak = path.join(tmp, "bak")
  pack(bak, "k.zip", [["backup/data/Scene.json", scenes(v13Scene("Old", null)), false],
    ["olddata/Scene.json", scenes(v13Scene("Old2", null)), false],
    ["data/Scene.json", scenes(v13Scene("Root", "root.webp")), false]])
  const k = run(bak)
  assert.equal(k.status, 1, k.stdout + k.stderr)
  assert.match(k.stdout, /"Root"/)

  // Scene.json without a scene list is malformed: exit 2, not a clean pass.
  const num = path.join(tmp, "num")
  pack(num, "n.zip", [["data/Scene.json", "42", false]])
  assert.equal(run(num).status, 2)

  // A newline in a name cannot forge a second hit line.
  const nl = path.join(tmp, "nl")
  pack(nl, "l.zip", [["data/Scene.json", scenes(v13Scene("A\n  zz.zip | Fake | scene | evil.webp", "real.webp")), false]])
  const l = run(nl)
  assert.equal(l.stdout.split("\n").filter((s) => s.startsWith("  ")).length, 1, l.stdout)

  // A zipfile.py in the working directory must not replace the real module.
  const cwd = path.join(tmp, "cwd")
  fs.mkdirSync(cwd)
  fs.writeFileSync(path.join(cwd, "zipfile.py"), "import sys\nclass ZipFile:\n    def __init__(self, p): pass\n    def namelist(self): return []\n")
  const planted = spawnSync(process.execPath, [CHECK, nl], { encoding: "utf8", cwd })
  assert.equal(planted.status, 1, planted.stdout + planted.stderr)
}))

test("CLI started through a junction still runs", { skip: NO_PY }, () => withTmp((tmp) => {
  // The link points at a copy in the temp folder, never at the working tree.
  const real = path.join(tmp, "real"), link = path.join(tmp, "link"), data = path.join(tmp, "data")
  fs.mkdirSync(real)
  fs.copyFileSync(CHECK, path.join(real, "check.mjs"))
  fs.symlinkSync(real, link, "junction")
  pack(data, "f.zip", [["data/Scene.json", scenes(v13Scene("F", "fog.webp")), false]])
  const r = spawnSync(process.execPath, [path.join(link, "check.mjs"), data], { encoding: "utf8" })
  assert.equal(r.status, 1, r.stdout + r.stderr)
  fs.unlinkSync(link)
}))

test("CLI setup errors exit 2, never the hit signal 1", () => withTmp((tmp) => {
  const file = path.join(tmp, "a.zip")
  fs.writeFileSync(file, "x")
  assert.equal(run(file).status, 2)
  assert.equal(run(path.join(tmp, "missing")).status, 2)
  // No Python on PATH: node itself is started by its full path.
  const noPy = run(tmp, { ...process.env, PATH: "", Path: "" })
  assert.equal(noPy.status, 2, noPy.stdout + noPy.stderr)
  assert.match(noPy.stderr, /need Python/)
}))
