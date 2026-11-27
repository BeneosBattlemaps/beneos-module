// Counts catalogue scenes with a fog overlay (V13 fog.overlay, V14 levels[].fog.src); run `node check.mjs [zip folder]`, exit 1 means at least one pack ships an overlay and MO-074 (path repair, scene packer and watcher ignore it) must be picked up again.
import fs from "node:fs"
import path from "node:path"
import url from "node:url"
import { execFileSync } from "node:child_process"

const DEFAULT_ZIP_DIR = "F:/_beneos_cloud_uploads/zip"

// Same reader as tools/v14-import-bench: node ships no ZIP reader, Python's
// zipfile does and also handles ZIP64. The archive path is an argument, never
// part of the source; python -I ignores a zipfile.py in the working directory.
// Reads exactly data/Scene.json, the entry beneos-zip-importer.mjs requires, and
// prints nothing when the pack has none. The raw bytes go to stdout.buffer: a
// text write would re-encode them as cp1252 on Windows and fail on characters
// such as U+25B6, measured on 26 catalogue packs.
const ZIP_READER = `
import zipfile, sys
z = zipfile.ZipFile(sys.argv[1])
names = [n for n in z.namelist() if n.replace(chr(92), "/") == "data/Scene.json"]
sys.stdout.buffer.write(z.read(names[0]) if names else b"")
`

/**
 * The scene list of a pack, read the way the installer reads it: an array, or
 * an object keyed by id (beneos-native-installer.mjs). Anything else is malformed.
 * @returns {object[]|null}  null when the data holds no scene list
 */
export function sceneList(data) {
  const list = Array.isArray(data) ? data : (data && typeof data === "object" ? Object.values(data) : null)
  return list ? list.filter((s) => s && typeof s === "object") : null
}

/**
 * Every fog overlay image the scenes reference. Pure.
 * @param {object[]} scenes  scene documents as stored in a pack
 * @returns {{name: string, src: string, where: "scene"|"level"}[]}
 */
export function findOverlays(scenes) {
  const out = []
  for (const scene of scenes ?? []) {
    if (!scene || typeof scene !== "object") continue
    const name = String(scene.name ?? "")
    const overlay = scene.fog?.overlay
    if (typeof overlay === "string" && overlay) out.push({ name, src: overlay, where: "scene" })
    for (const level of Array.isArray(scene.levels) ? scene.levels : []) {
      const src = level?.fog?.src
      if (typeof src === "string" && src) out.push({ name, src, where: "level" })
    }
  }
  return out
}

// One output line per hit; a newline or "|" in a name must not forge another.
const field = (v) => JSON.stringify(String(v))

function python() {
  for (const exe of ["python", "python3"]) {
    try { execFileSync(exe, ["--version"], { stdio: "ignore" }); return exe } catch (_) { /* try the next name */ }
  }
  return null
}

function main(dir) {
  if (!fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory()) { console.error(`not a folder: ${dir}`); return 2 }
  const exe = python()
  if (!exe) { console.error("ZIP archives need Python on PATH."); return 2 }
  const zips = fs.readdirSync(dir).filter((n) => n.toLowerCase().endsWith(".zip")).sort()
  let packs = 0, noScene = 0, scenes = 0, unreadable = 0
  const hits = []
  for (const zip of zips) {
    let list
    try {
      const text = execFileSync(exe, ["-I", "-c", ZIP_READER, path.join(dir, zip)],
        { maxBuffer: 1 << 30, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
      if (!text) { noScene++; continue }
      list = sceneList(JSON.parse(text.replace(/^\uFEFF/, "")))
      if (!list) throw new Error("data/Scene.json holds no scene list")
    } catch (e) {
      unreadable++
      const last = String(e.stderr || e.message).trim().split(/\r?\n/).pop()
      console.warn(`  unreadable: ${zip}: ${last.slice(0, 160)}`)
      continue
    }
    packs++
    scenes += list.length
    for (const hit of findOverlays(list)) hits.push({ zip, ...hit })
  }
  console.log(`zips=${zips.length} packs=${packs} noScene=${noScene} scenes=${scenes} overlays=${hits.length} unreadable=${unreadable}`)
  for (const h of hits) console.log(`  ${field(h.zip)} | ${field(h.name)} | ${h.where} | ${field(h.src)}`)
  // "No overlay" must not look like "nothing measured" or "measured in part".
  if (hits.length) return 1
  if (!scenes) { console.error("nothing measured: no scene found"); return 2 }
  if (unreadable) { console.error(`incomplete: ${unreadable} archive(s) unreadable`); return 2 }
  return 0
}

// import.meta.url is the realpath, argv[1] is not: started through a junction or
// symlink, a plain comparison would skip main() and end with a silent exit 0.
const realpath = (p) => { try { return fs.realpathSync(p) } catch (_) { return null } }
if (process.argv[1] && realpath(path.resolve(process.argv[1])) === realpath(url.fileURLToPath(import.meta.url))) {
  try {
    process.exitCode = main(process.argv[2] ?? DEFAULT_ZIP_DIR)
  } catch (e) {
    // Exit 1 is reserved for "overlay found"; any crash means "not measured".
    console.error(String(e?.stack ?? e))
    process.exitCode = 2
  }
}
