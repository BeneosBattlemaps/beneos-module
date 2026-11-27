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

/*
 * Markdown pages (MO-080). The server rebuilds text.content from text.markdown
 * on every text update, so a repair has to rewrite the Markdown source. A file
 * loads from three places there: inline image syntax ![alt](src "title"), the
 * definition of a reference image ![alt][label] ... [label]: src, and an
 * embedded media tag, read by the tag reader above. A plain link [x](src) and
 * a definition no image uses load nothing and stay as they are. A src inside
 * <...> keeps its brackets, and a new src with whitespace or a parenthesis
 * gets them.
 */
//
// The forms follow showdown 2.1.0, which the server uses in v13 and v14: a bare
// src may hold balanced parentheses, a reference image may be the short form
// ![label], a definition may put its address on the next line, and nothing
// inside a code span or a fenced code block is an image.
// Groups: head, src, tail (optional title and the closing parenthesis).
const MD_INLINE_RE = /(!\[[^\]\n]*\]\(\s*)(<[^>\n]*>|[^\s()]+(?:\([^\s()]*\)[^\s()]*)*)((?:\s+(?:"[^"\n]*"|'[^'\n]*'))?\s*\))/g;
// Full form ![alt][label], collapsed ![alt][] and short ![alt]; not ![alt](.
const MD_REF_USE_RE = /!\[([^\]\n]*)\](?:[ \t]?\n?[ \t]*\[([^\]\n]*)\])?(?!\()/g;
const MD_REF_DEF_RE = /^( {0,3}\[([^\]\n]+)\]:[ \t]*\n?[ \t]*)(<[^>\n]*>|\S+)/gm;
// Fenced blocks first, then code spans of any number of backticks.
const MD_CODE_RE = /^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^ {0,3}\1[ \t]*$|(?![\s\S]))|(`+)(?!`)[\s\S]*?[^`]\2(?!`)/gm;
// Code is swapped out for these markers while the image forms are read.
const MASK_OPEN = String.fromCharCode(0xE000), MASK_CLOSE = String.fromCharCode(0xE001);
const MASK_RE = new RegExp(`${MASK_OPEN}(\\d+)${MASK_CLOSE}`, "g");

const _mdLabel = (s) => s.trim().replace(/\s+/g, " ").toLowerCase();
const _unangle = (raw) => (raw.startsWith("<") && raw.endsWith(">") ? raw.slice(1, -1) : raw);

const _maskCode = (markdown) => {
  const code = [];
  const masked = markdown.replace(MD_CODE_RE, (all) => `${MASK_OPEN}${code.push(all) - 1}${MASK_CLOSE}`);
  return { masked, unmask: (s) => s.replace(MASK_RE, (_, i) => code[Number(i)]) };
};

// label -> raw address of every definition, first one wins as in showdown.
const _definitions = (masked) => {
  const defs = new Map();
  for (const m of masked.matchAll(MD_REF_DEF_RE)) {
    const label = _mdLabel(m[2]);
    if (!defs.has(label)) defs.set(label, m[3]);
  }
  return defs;
};

const _usedLabels = (masked) =>
  new Set([...masked.matchAll(MD_REF_USE_RE)].map((m) => _mdLabel(m[2] || m[1])));

// Calls fn(src) for every file the Markdown loads, in source order per kind;
// a non-null return replaces that src.
const _walkMarkdown = (markdown, fn) => {
  let count = 0;
  const swap = (raw) => {
    const angled = raw !== _unangle(raw);
    const value = _unangle(raw);
    const next = value ? fn(value) : null;
    if (next == null) return raw;
    count++;
    // Whitespace or a parenthesis ends a bare src, so such a value needs <...>.
    return angled || /[\s()]/.test(next) ? `<${next}>` : String(next);
  };
  const { masked, unmask } = _maskCode(markdown);
  const used = _usedLabels(masked);
  let out = masked.replace(MD_INLINE_RE, (_, head, raw, tail) => head + swap(raw) + tail);
  out = out.replace(MD_REF_DEF_RE, (all, head, label, raw) =>
    used.has(_mdLabel(label)) ? head + swap(raw) : all);
  const tags = replaceHtmlMediaSrcs(out, fn);
  return { markdown: unmask(tags.html), count: count + tags.count };
};

// One whole definition line with an optional title, for removal.
const MD_REF_DEF_LINE_RE = /^ {0,3}\[([^\]\n]+)\]:[ \t]*\n?[ \t]*(?:<[^>\n]*>|\S+)[^\n]*(?:\n|$)/gm;

/**
 * Removes every image and media tag of a Markdown page whose src is in `wanted`
 * (a Set of values as written). An inline image goes as a whole. A reference
 * image loses its use, and its definition goes with the last use, because
 * Foundry shows a definition nothing uses as plain text (measured on 14.371).
 */
export function stripMarkdownMediaBySrc(markdown, wanted) {
  if (typeof markdown !== "string" || !markdown) return { markdown, removed: 0 };
  const { masked, unmask } = _maskCode(markdown);
  const defs = _definitions(masked);
  let removed = 0;
  const drop = (all) => { removed++; return ""; };
  const dropped = new Set();
  let out = masked.replace(MD_INLINE_RE, (all, head, raw) => (wanted.has(_unangle(raw)) ? drop(all) : all));
  out = out.replace(MD_REF_USE_RE, (all, alt, label) => {
    const key = _mdLabel(label || alt);
    const raw = defs.get(key);
    if (raw === undefined || !wanted.has(_unangle(raw))) return all;
    dropped.add(key);
    return drop(all);
  });
  const still = _usedLabels(out);
  out = out.replace(MD_REF_DEF_LINE_RE, (all, label) =>
    dropped.has(_mdLabel(label)) && !still.has(_mdLabel(label)) ? "" : all);
  const tags = stripHtmlMediaBySrc(out, wanted);
  return { markdown: unmask(tags.html), removed: removed + tags.removed };
}

/** Every file a Markdown page loads: inline images, used reference images, media tags. */
export function markdownMediaSrcs(markdown) {
  if (typeof markdown !== "string" || !markdown) return [];
  const out = [];
  _walkMarkdown(markdown, (src) => { out.push(src); return null; });
  return out;
}

/** Like replaceHtmlMediaSrcs, for the Markdown source of a page. */
export function replaceMarkdownMediaSrcs(markdown, fn) {
  if (typeof markdown !== "string" || !markdown) return { markdown, count: 0 };
  return _walkMarkdown(markdown, fn);
}
