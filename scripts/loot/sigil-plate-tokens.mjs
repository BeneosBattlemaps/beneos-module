// Sigil Plate: tokens shared by the module's ports of the Card Creator icon
// renderer (beneos_card_creator_v1, foundry-icon-generator.js, commit fe59bb6f).
//
// Two ports draw this plate inside the module: the Forge item icon
// (scripts/loot/forge-icon.mjs, Canvas 2D) and the spell plate of the
// "What's new" window (scripts/cloud-v2/home/spell-plate.mjs, inline SVG).
// What both need word for word lives here, so a change to the plate is made
// once. forge-icon.mjs still carries its own copies; moving it onto this file
// is a follow-up of MO-177 (its plate stops come from the dead PLATE_TOP and
// PLATE_BOT constants, see plateStops below).

// Card Creator internal viewBox (generator :71-74 draws in 1024 space).
export const VB = 1024
// Corner radius of the plate clip and the hairline (generator :279, :290).
export const PLATE_RADIUS = 140
// Hairline edge (generator :57).
export const HAIRLINE = "rgba(233,199,123,0.18)"
// Base colour of the plate in the default design (card-designs.json :193,
// generator :137 ICON_BG_DEFAULT).
export const ICON_BG = "#150f0a"
// Glyph fill in the default design (card-designs.json :194, generator :138).
export const ICON_COLOR = "#f0e4cb"

/** normalizeKey from the Card Creator (generator :84-86, forge-icon.mjs :37-39). */
export function normalizeKey(s) {
  return String(s || "").toLowerCase().replace(/[\s_'-]/g, "")
}

function hexToRgb(h) {
  h = String(h).replace("#", "")
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
}

function rgbToHex(r, g, b) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")
  return "#" + c(r) + c(g) + c(b)
}

/** Scale the brightness of a hex colour (generator :28-30). */
export function shade(hex, f) {
  if (!/^#[0-9a-fA-F]{6}$/.test(String(hex))) return hex
  const [r, g, b] = hexToRgb(hex)
  return rgbToHex(r * f, g * f, b * f)
}

/**
 * The three stops of the plate gradient, derived from the base colour the way
 * the generator really does it (:259). The PLATE_TOP and PLATE_BOT constants
 * the generator also defines (:54, :56) are never read there; a port that
 * copies them gets a slightly different plate.
 */
export function plateStops(iconBg = ICON_BG) {
  return [shade(iconBg, 1.6), iconBg, shade(iconBg, 0.55)]
}
