/**
 * beneos-html-media.mjs
 *
 * Reads and rewrites the src of media elements (img, video, source, audio) in
 * stored journal page HTML. The asset watcher, the path repair and the scene
 * packer all need the same answer to "which file does this page load".
 *
 * Attributes are read one by one, the way the HTML parser reads them. Only an
 * attribute named exactly "src" counts, and only the first one: "data-src"
 * loads nothing in a journal page, and a second src is ignored by the browser.
 * A regex that looks for "src=" anywhere in the tag also hits data-src and
 * text inside an alt value (MO-079).
 *
 * Only quoted src values are read and rewritten; the editor always writes
 * quotes. A quote opens a value only right after "=", as in the parser, so an
 * apostrophe inside an unquoted value does not swallow the next element.
 *
 * No imports, so every module can use it without an import cycle.
 */

// Each step is atomic (lookahead plus backreference): either "=" with a quoted
// value, or one character that is not ">". Without that, a tag that never
// closes would backtrack through every way of splitting its quoted values.
// The tag name ends only at whitespace, "/" or ">", so `<img"src=..>` is no img.
const TAG_RE = /<(?:img|video|source|audio)(?=[\s\/>])(?:(?=(=\s*(?:"[^"]*"|'[^']*')|[^>]))\1)*>/gi;
// As in the HTML tokenizer, a name may start with a quote or "=" (so `"src`
// is not src) and an unquoted value runs to whitespace or ">".
const ATTR_RE = /([^\s\/>][^\s\/>=]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;

// Offsets of the first src value inside one tag, or null.
const _srcIn = (tag) => {
  // Skip "<name" so the element name is not read as an attribute.
  ATTR_RE.lastIndex = tag.search(/[\s\/]/) + 1 || tag.length;
  let m;
  while ((m = ATTR_RE.exec(tag)) !== null) {
    if (m[1].toLowerCase() !== "src") continue;
    const value = m[2] ?? m[3];
    if (!value) return null;
    // The quoted value ends one character before the end of the match.
    const end = m.index + m[0].length - 1;
    return { value, quote: m[2] !== undefined ? '"' : "'", start: end - value.length, end };
  }
  return null;
};

/** Every media src in the HTML, in document order. */
export function htmlMediaSrcs(html) {
  if (typeof html !== "string" || !html) return [];
  const out = [];
  for (const [tag] of html.matchAll(TAG_RE)) {
    const src = _srcIn(tag);
    if (src) out.push(src.value);
  }
  return out;
}

// The new value goes into the old quotes. The value read keeps its entities
// ("&amp;" stays as written), so only the closing quote character needs one.
const _escapeQuote = (value, quote) =>
  String(value).replaceAll(quote, quote === '"' ? "&quot;" : "&#39;");

/**
 * Replaces each media src for which `fn(src)` returns a new value. A null or
 * undefined return leaves that element as it is.
 */
export function replaceHtmlMediaSrcs(html, fn) {
  if (typeof html !== "string" || !html) return { html, count: 0 };
  let count = 0;
  const out = html.replace(TAG_RE, (tag) => {
    const src = _srcIn(tag);
    if (!src) return tag;
    const next = fn(src.value);
    if (next == null) return tag;
    count++;
    return tag.slice(0, src.start) + _escapeQuote(next, src.quote) + tag.slice(src.end);
  });
  return { html: out, count };
}

/**
 * Removes each media element whose src is in `wanted` (a Set of values as
 * written). A video or audio goes with its content up to the closing tag; a
 * source inside one goes alone. Reads tags exactly like htmlMediaSrcs, so a
 * file the watcher reports is the file this removes.
 */
export function stripHtmlMediaBySrc(html, wanted) {
  if (typeof html !== "string" || !html) return { html, removed: 0 };
  let out = "", from = 0, removed = 0;
  for (const m of html.matchAll(TAG_RE)) {
    if (m.index < from) continue; // inside a video or audio already removed
    const src = _srcIn(m[0]);
    if (!src || !wanted.has(src.value)) continue;
    let end = m.index + m[0].length;
    const name = /^<(video|audio)\b/i.exec(m[0])?.[1];
    if (name) {
      const close = new RegExp(`</${name}\\s*>`, "i").exec(html.slice(end));
      if (close) end += close.index + close[0].length;
    }
    out += html.slice(from, m.index);
    from = end;
    removed++;
  }
  return { html: out + html.slice(from), removed };
}
