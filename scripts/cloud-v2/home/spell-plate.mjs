// Spell plate for the "What's new" window: an inline SVG rebuild of the spell
// preview the Card Creator renders (beneos_card_creator_v1,
// foundry-icon-generator.js, commit fe59bb6f, "Sigil Plate" design).
//
// Rebuilt rather than shown as the finished WebP so the window can assemble it
// piece by piece: glyph, then the ring segment by segment, then the level. Every
// segment and the badge are their own element with a class the CSS animates.
//
// Pure functions, no Foundry. Nothing from the catalog reaches the markup as
// text: the school goes through a fixed list and the level through parseInt
// with a clamp, so the window may insert the result unescaped.

import { VB, PLATE_RADIUS, HAIRLINE, ICON_BG, normalizeKey, plateStops } from "../../loot/sigil-plate-tokens.mjs"

// School colours (generator :33-42, equal to the default design,
// card-designs.json :167-176).
const SCHOOL_COLOR = {
  evocation: "#E07A4F",
  necromancy: "#9B7BD4",
  enchantment: "#E58CA8",
  conjuration: "#5BAE7A",
  transmutation: "#5DC4B8",
  abjuration: "#5BA8D9",
  divination: "#E9B658",
  illusion: "#A88BD9"
}

// School glyphs, rasterised once from the Card Creator's spell_source/*.svg by
// tools/spell-school-icons.mjs (vector path of the generator, :302, :427-431).
export const SPELL_SCHOOL_ICONS = Object.fromEntries(
  Object.keys(SCHOOL_COLOR).map((s) => [s, `modules/beneos-module/icons/spell-schools/${s}.webp`])
)

// Ring inside the 1024 viewBox (generator :71-74).
const RING_CX = 512, RING_CY = 512
const RING_R_OUTER = 478, RING_R_INNER = 386
const SEGS = 9, GAP_DEG = 6
// Glyph at 50 % of the plate, centred (generator :360, :404-406).
const GLYPH_RATIO = 0.5

// Cinzel digits 0 to 9 as outlines (cinzel-digits.json of the Card Creator,
// unitsPerEm 1000), so the level renders identically everywhere without a font.
const DIGITS = {
  0: { adv: 596, y0: -714, y1: 14, path: "M298-714Q371-714 423.5-670Q476-626 504.5-544.5Q533-463 533-350Q533-237 504.5-155.5Q476-74 423.5-30Q371 14 298 14Q225 14 172.5-30Q120-74 91.5-155.5Q63-237 63-350Q63-463 91.5-544.5Q120-626 172.5-670Q225-714 298-714M298-684Q222-684 177.5-594.5Q133-505 133-350Q133-195 177.5-105.5Q222-16 298-16Q375-16 419-105.5Q463-195 463-350Q463-505 419-594.5Q375-684 298-684" },
  1: { adv: 344, y0: -714, y1: 0, path: "M67 0L284 0L284-10L263-10Q241-10 224.5-25.5Q208-41 208-63L208-714L198-714Q183-697 167-685.5Q151-674 134-667.5Q117-661 98.5-657Q80-653 60-650L60-640L98-640Q121-640 132.5-627.5Q144-615 144-591L144-64Q144-42 128-26Q112-10 89-10L68-10" },
  2: { adv: 553, y0: -714, y1: 0, path: "M102-536L92-536L74-649Q93-668 123-682.5Q153-697 187-705.5Q221-714 253-714Q319-714 368.5-690Q418-666 445-622Q472-578 472-516Q472-465 449.5-412.5Q427-360 391-309.5Q355-259 313-212.5Q271-166 231-126.5Q191-87 161-56L391-56Q421-56 440.5-64Q460-72 475.5-91Q491-110 508-141L518-141L471 0L60 0L60-10Q95-42 139.5-88.5Q184-135 229-189Q274-243 312-300Q350-357 373.5-411.5Q397-466 397-512Q397-593 358.5-639.5Q320-686 253-684Q183-683 142-645Q101-607 102-536" },
  3: { adv: 503, y0: -712.4, y1: 37.7, path: "M217-712Q278-715 322-695.5Q366-676 390-641.5Q414-607 414-563Q414-527 398-494Q382-461 356.5-437Q331-413 301.5-402.5Q272-392 245-399Q278-399 311-387.5Q344-376 372-353Q400-330 416.5-295.5Q433-261 433-216Q433-169 413.5-127Q394-85 359.5-51.5Q325-18 278 4.5Q231 27 175.5 34.5Q120 42 60 32L62 22Q122 23 175 6Q228-11 269.5-43Q311-75 334.5-120Q358-165 358-219Q358-276 331.5-312.5Q305-349 259-366.5Q213-384 153-384L155-394Q200-394 243-414Q286-434 313.5-472Q341-510 338-565Q337-595 323.5-621.5Q310-648 283.5-665Q257-682 215-682Q153-682 119-644.5Q85-607 88-548L78-548L61-641Q85-668 121.5-688.5Q158-709 217-712" },
  4: { adv: 583, y0: -714, y1: 0, path: "M351-1L351-614L406-714L416-714L416-1L351-1M40-259L406-714L416-677L115-304L459-304Q487-304 496-309Q505-314 514-324L524-324L503-249L40-249L40-259M351-64L416-64Q416-42 432.5-26Q449-10 471-10L482-10L482 0L284 0L285-10L295-10Q318-10 334.5-25.5Q351-41 351-64" },
  5: { adv: 498, y0: -729, y1: 32.8, path: "M422-729L389-624L154-609L108-451Q171-467 228.5-462.5Q286-458 331-433Q376-408 401-363.5Q426-319 423-254Q420-181 389-129.5Q358-78 311.5-44.5Q265-11 214 7Q163 25 119 30Q75 35 50 31L52 21Q77 22 113 12Q149 2 188.5-19Q228-40 262.5-72Q297-104 320.5-147.5Q344-191 348-246Q353-314 316-355.5Q279-397 213.5-407Q148-417 66-389L57-393L135-664L333-679Q365-679 383-693Q401-707 412-729" },
  6: { adv: 560, y0: -734, y1: 15, path: "M401-734L405-727Q334-704 283.5-659.5Q233-615 201.5-554.5Q170-494 155-422Q140-350 140-272Q140-197 157.5-139Q175-81 209.5-48Q244-15 295-15Q343-15 372.5-42Q402-69 416.5-111.5Q431-154 430-202Q429-252 413.5-289Q398-326 368-346.5Q338-367 295-367Q264-367 234.5-354Q205-341 185-315L179-324Q205-355 238-374.5Q271-394 306.5-400.5Q342-407 375.5-399.5Q409-392 437-370Q465-348 483-309.5Q501-271 505-216Q509-158 484.5-105.5Q460-53 411.5-19.5Q363 14 295 15Q228 16 175.5-18Q123-52 93.5-116.5Q64-181 65-272Q66-350 86.5-427.5Q107-505 148-570.5Q189-636 252-680Q315-724 401-734" },
  7: { adv: 502, y0: -700, y1: 0, path: "M63-698L35-585L45-585Q56-615 73-630Q90-645 120-645L402-645L314-414Q301-381 284.5-339Q268-297 250-250.5Q232-204 213.5-158Q195-112 179-71.5Q163-31 151 0L221 0Q229-33 242.5-78Q256-123 272-172.5Q288-222 304.5-269Q321-316 334.5-353Q348-390 355-410L463-700" },
  8: { adv: 552, y0: -714, y1: 14, path: "M96-547Q96-594 117.5-631.5Q139-669 179.5-691Q220-713 276-714Q328-715 368.5-695Q409-675 432.5-637Q456-599 456-545Q456-501 439-464.5Q422-428 389-402.5Q356-377 308-365L281-380Q319-405 340.5-433Q362-461 371.5-491.5Q381-522 381-553Q381-613 353-648.5Q325-684 277-684Q226-684 198.5-647Q171-610 171-560Q171-527 183-498Q195-469 218-445.5Q241-422 274-403Q302-387 339-369.5Q376-352 411-327.5Q446-303 469-266.5Q492-230 492-175Q492-119 465.5-76.5Q439-34 390.5-10Q342 14 276 14Q227 14 186 0Q145-14 116.5-39.5Q88-65 73-101Q58-137 60-181Q61-208 68.5-231.5Q76-255 89.5-275.5Q103-296 122.5-313.5Q142-331 167.5-346.5Q193-362 224-375L248-356Q202-328 169-283.5Q136-239 135-171Q134-100 172-58Q210-16 277-16Q326-16 356.5-37Q387-58 402-91Q417-124 417-161Q417-200 403.5-226Q390-252 368-270Q346-288 320.5-301Q295-314 271-326Q234-346 202-368.5Q170-391 146-418.5Q122-446 109-478Q96-510 96-547" },
  9: { adv: 560, y0: -712.1, y1: 37, path: "M159 37L156 30Q227 10 277-34Q327-78 358.5-139Q390-200 405-271.5Q420-343 420-418Q420-499 403-558.5Q386-618 352-650Q318-682 266-682Q219-682 188.5-656Q158-630 144-587.5Q130-545 131-495Q132-447 147.5-409Q163-371 193-350Q223-329 266-330Q297-331 326.5-343.5Q356-356 376-382L381-373Q356-341 323-322Q290-303 254-297Q218-291 183.5-299.5Q149-308 120.5-330.5Q92-353 75-390.5Q58-428 56-481Q54-552 81-603Q108-654 156.5-682.5Q205-711 266-712Q370-714 432.5-638.5Q495-563 495-424Q495-349 475-271.5Q455-194 413.5-126.5Q372-59 309-15Q246 29 159 37" }
}

/**
 * What the plate shows for one catalog entry, or null without catalog data.
 * An unknown school falls back to Evocation for colour and glyph, and the level
 * goes through parseInt like the generator (:355-358), clamped to 0..9.
 */
export function spellPlateSpec(data) {
  if (!data || typeof data !== "object") return null
  const key = normalizeKey(data.school)
  const school = Object.hasOwn(SCHOOL_COLOR, key) ? key : "evocation"
  const parsed = parseInt(data.level, 10) || 0
  const level = Math.min(9, Math.max(0, parsed))
  // buildRingPaths (:182-198): cantrips dim every segment, otherwise the
  // segments up to the level are full and the rest dimmed.
  const segments = []
  for (let i = 1; i <= SEGS; i++) segments.push(level === 0 ? 0.22 : (i <= level ? 1 : 0.18))
  return {
    school,
    color: SCHOOL_COLOR[school],
    glyph: SPELL_SCHOOL_ICONS[school],
    level,
    segments,
    plateStops: plateStops(ICON_BG)
  }
}

// polar and arcSegment (generator :168-180).
function polar(cx, cy, r, deg) {
  const rad = (deg - 90) * Math.PI / 180
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)]
}

function arcSegment(cx, cy, rO, rI, a0, a1) {
  const f = (v) => v.toFixed(2)
  const [x0o, y0o] = polar(cx, cy, rO, a0)
  const [x1o, y1o] = polar(cx, cy, rO, a1)
  const [x0i, y0i] = polar(cx, cy, rI, a0)
  const [x1i, y1i] = polar(cx, cy, rI, a1)
  const large = (a1 - a0) > 180 ? 1 : 0
  return `M ${f(x0o)} ${f(y0o)} A ${rO} ${rO} 0 ${large} 1 ${f(x1o)} ${f(y1o)} L ${f(x1i)} ${f(y1i)} A ${rI} ${rI} 0 ${large} 0 ${f(x0i)} ${f(y0i)} Z`
}

function ringPaths(spec) {
  const segArc = 360 / SEGS
  const start = -segArc / 2
  return spec.segments.map((opacity, i) => {
    const a0 = start + i * segArc + GAP_DEG / 2
    const a1 = start + (i + 1) * segArc - GAP_DEG / 2
    const d = arcSegment(RING_CX, RING_CY, RING_R_OUTER, RING_R_INNER, a0, a1)
    return `<path class="bwn-sp-seg" style="--i: ${i}" d="${d}" fill="${spec.color}" opacity="${opacity}"/>`
  }).join("")
}

// buildSpellBadgeSvg (generator :201-236), single digit.
function badge(spec) {
  const size = VB * 0.22, x = VB * 0.04, y = VB * 0.04, r = VB * 0.05, fs = VB * 0.155
  const g = DIGITS[spec.level]
  const scale = fs / 1000
  const baselineY = (y + size / 2) - ((g.y0 + g.y1) / 2) * scale
  const startX = (x + size / 2) - (g.adv * scale) / 2
  return `<g class="bwn-sp-badge">`
    + `<rect x="${x - 12}" y="${y - 12}" width="${size + 24}" height="${size + 24}" rx="${r + 12}" ry="${r + 12}" fill="#0E0905"/>`
    + `<rect x="${x - 4}" y="${y - 4}" width="${size + 8}" height="${size + 8}" rx="${r + 4}" ry="${r + 4}" fill="${spec.color}" opacity="0.4"/>`
    + `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${r}" ry="${r}" fill="${spec.color}"/>`
    + `<g transform="translate(${startX.toFixed(2)},${baselineY.toFixed(2)}) scale(${scale.toFixed(5)})"><path d="${g.path}" fill="#1A1108"/></g>`
    + `</g>`
}

/**
 * The plate as one SVG string. `idPrefix` makes every gradient and clip id
 * unique, so two dozen plates in one document each reference their own
 * definitions (a shared id would give every plate the glow of the first one).
 */
export function spellPlateSvg(spec, idPrefix = "bwn-sp-") {
  if (!spec) return ""
  const p = String(idPrefix).replace(/[^A-Za-z0-9_-]/g, "")
  const [top, mid, bot] = spec.plateStops
  const g = VB * GLYPH_RATIO
  const offset = (VB - g) / 2
  // buildPlateSvg (generator :254-291).
  return `<svg class="bwn-sp" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VB} ${VB}" width="100%" height="100%" aria-hidden="true" focusable="false">`
    + `<defs>`
    + `<linearGradient id="${p}body" x1="0" y1="0" x2="1" y2="1" gradientTransform="rotate(20 .5 .5)">`
    + `<stop offset="0%" stop-color="${top}"/><stop offset="60%" stop-color="${mid}"/><stop offset="100%" stop-color="${bot}"/>`
    + `</linearGradient>`
    + `<radialGradient id="${p}accentGlow" cx="50%" cy="60%" r="55%">`
    + `<stop offset="0%" stop-color="${spec.color}" stop-opacity="0.16"/><stop offset="70%" stop-color="${spec.color}" stop-opacity="0"/>`
    + `</radialGradient>`
    + `<linearGradient id="${p}innerHi" x1="0" y1="0" x2="0" y2="1">`
    + `<stop offset="0%" stop-color="rgba(255,235,200,0.06)"/><stop offset="3%" stop-color="rgba(0,0,0,0)"/>`
    + `<stop offset="97%" stop-color="rgba(0,0,0,0)"/><stop offset="100%" stop-color="rgba(0,0,0,0.5)"/>`
    + `</linearGradient>`
    + `<clipPath id="${p}plateClip"><rect x="0" y="0" width="${VB}" height="${VB}" rx="${PLATE_RADIUS}" ry="${PLATE_RADIUS}"/></clipPath>`
    + `</defs>`
    + `<g clip-path="url(#${p}plateClip)">`
    + `<rect x="0" y="0" width="${VB}" height="${VB}" fill="url(#${p}body)"/>`
    + `<rect x="0" y="0" width="${VB}" height="${VB}" fill="url(#${p}accentGlow)"/>`
    + `<rect x="0" y="0" width="${VB}" height="${VB}" fill="url(#${p}innerHi)"/>`
    + `<image class="bwn-sp-glyph" href="${spec.glyph}" x="${offset}" y="${offset}" width="${g}" height="${g}"/>`
    + ringPaths(spec)
    + badge(spec)
    + `</g>`
    + `<rect x="0.5" y="0.5" width="${VB - 1}" height="${VB - 1}" rx="${PLATE_RADIUS}" ry="${PLATE_RADIUS}" fill="none" stroke="${HAIRLINE}" stroke-width="1"/>`
    + `</svg>`
}
