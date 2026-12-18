// Spell school glyphs for the "What's new" spell plate (MO-177).
//
// Rasterises the eight school glyphs of the Card Creator into
// icons/spell-schools/<school>.webp. Same path the Card Creator takes for its
// own spell previews (foundry-icon-generator.js, USE_VECTOR_GLYPH_RASTER :302,
// :398-406): read spell_source/<School>.svg, strip comments and the style
// block, colour the color1 group with iconColor, render on a transparent
// square. The SVG twins are 775 KB together, too large to ship; the WebP are
// what the module carries.
//
// sharp is loaded from the Card Creator's node_modules, so the module itself
// needs no package.json and no dependency. This file lives under tools/ and is
// not shipped (.gitattributes: tools/ export-ignore).
//
// Usage (run from the module root):
//   node tools/spell-school-icons.mjs J:/Beneos_Adventures/Publishing/Item_Cards/beneos_card_creator_v1 icons/spell-schools
//
// Rerun after a change to the glyphs or to iconColor in the Card Creator's
// default design (card-designs.json "iconColor").
import { createRequire } from "node:module"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
// The glyph colour is shared with the inline plate (card-designs.json :194 iconColor).
import { ICON_COLOR } from "../scripts/loot/sigil-plate-tokens.mjs"

const [creatorRoot, outDir] = process.argv.slice(2)
if (!creatorRoot || !outDir) {
  console.error("usage: node tools/spell-school-icons.mjs <card-creator-root> <out-dir>")
  process.exit(2)
}

const require = createRequire(path.join(path.resolve(creatorRoot), "package.json"))
const sharp = require("sharp")

const SIZE = 512
const SCHOOLS = ["Abjuration", "Conjuration", "Divination", "Enchantment", "Evocation", "Illusion", "Necromancy", "Transmutation"]

mkdirSync(outDir, { recursive: true })
for (const school of SCHOOLS) {
  const raw = readFileSync(path.join(creatorRoot, "spell_source", `${school}.svg`), "utf8")
  const open = raw.indexOf(">", raw.indexOf("<svg"))
  const close = raw.lastIndexOf("</svg>")
  if (open < 0 || close <= open) throw new Error(`no svg body: ${school}`)
  const inner = raw.slice(open + 1, close)
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<style>[\s\S]*?<\/style>/g, "")
    .replace(/<g class="color1">/g, `<g fill="${ICON_COLOR}">`)
    .replace(/class="color1"/g, `fill="${ICON_COLOR}"`)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 2480 2480">${inner}</svg>`
  const buf = await sharp(Buffer.from(svg)).webp({ quality: 90, alphaQuality: 100 }).toBuffer()
  const out = path.join(outDir, `${school.toLowerCase()}.webp`)
  writeFileSync(out, buf)
  console.log(`${out} ${buf.length} bytes`)
}
