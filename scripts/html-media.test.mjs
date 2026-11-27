/**
 * html-media.test.mjs
 *
 *   node --test scripts/html-media.test.mjs
 *
 * MO-079: Watcher, Pfadreparatur und Scenepacker lasen das src von Medien im
 * Seitentext mit derselben Regex. Sie traf auch data-src, nahm bei mehreren
 * Treffern den letzten und schrieb in der Pfadreparatur den ersten gleichen
 * Wert im Tag um. Gelesen wird jetzt Attribut fuer Attribut, so wie der
 * HTML-Parser: das erste Attribut mit dem Namen src zaehlt, sonst keins.
 */
import { test } from "node:test"
import assert from "node:assert/strict"

const { htmlMediaSrcs, replaceHtmlMediaSrcs, markdownMediaSrcs, replaceMarkdownMediaSrcs, stripMarkdownMediaBySrc } = await import(new URL("./beneos-html-media.mjs", import.meta.url))

test("data-src zaehlt nicht, das echte src schon, egal in welcher Reihenfolge", () => {
  assert.deepEqual(htmlMediaSrcs(`<img data-src="B">`), [])
  assert.deepEqual(htmlMediaSrcs(`<img src="A" data-src="B">`), ["A"])
  assert.deepEqual(htmlMediaSrcs(`<img data-src="B" src="A">`), ["A"])
})

test("bei zwei src zaehlt das erste, wie beim HTML-Parser", () => {
  assert.deepEqual(htmlMediaSrcs(`<img src="A" src="B">`), ["A"])
})

test("Attribute ohne Leerzeichen dazwischen und mit Schraegstrich", () => {
  assert.deepEqual(htmlMediaSrcs(`<img alt="x"src="A">`), ["A"])
  assert.deepEqual(htmlMediaSrcs(`<img/src="A">`), ["A"])
  assert.deepEqual(htmlMediaSrcs(`<img\nsrc='A'\n/>`), ["A"])
})

test("src-Text in einem anderen Attributwert wird nicht gelesen", () => {
  assert.deepEqual(htmlMediaSrcs(`<img alt='x src="Z"' src="A">`), ["A"])
  assert.deepEqual(htmlMediaSrcs(`<img alt="a > b" src="A">`), ["A"])
  assert.deepEqual(htmlMediaSrcs(`<img title=nur src="A">`), ["A"])
})

test("Name ohne Rücksicht auf Gross- und Kleinschreibung, nur die vier Medien-Tags", () => {
  assert.deepEqual(htmlMediaSrcs(`<IMG SRC="A">`), ["A"])
  assert.deepEqual(htmlMediaSrcs(`<video src="V"><source src="S"></video><audio src="O">`), ["V", "S", "O"])
  assert.deepEqual(htmlMediaSrcs(`<iframe src="F"><imgx src="X"><a src="L">`), [])
})

test("ungequotetes oder leeres src wird nicht gelesen, wie bisher", () => {
  assert.deepEqual(htmlMediaSrcs(`<img src=A>`), [])
  assert.deepEqual(htmlMediaSrcs(`<img src="">`), [])
  assert.deepEqual(htmlMediaSrcs(`<img src>`), [])
})

test("kein Text, kein String", () => {
  assert.deepEqual(htmlMediaSrcs(""), [])
  assert.deepEqual(htmlMediaSrcs(null), [])
  assert.deepEqual(htmlMediaSrcs(undefined), [])
})

test("mehrere Aufrufe hintereinander liefern dasselbe", () => {
  const html = `<img src="A"><img src="B">`
  assert.deepEqual(htmlMediaSrcs(html), ["A", "B"])
  assert.deepEqual(htmlMediaSrcs(html), ["A", "B"])
})

test("Ersetzen trifft genau den src-Wert, data-src mit gleichem Wert bleibt", () => {
  const { html, count } = replaceHtmlMediaSrcs(`<p>x</p><img data-src="A" alt="A" src="A"><img data-src="A">`,
    (src) => (src === "A" ? "N" : null))
  assert.equal(count, 1)
  assert.equal(html, `<p>x</p><img data-src="A" alt="A" src="N"><img data-src="A">`)
})

test("Ersetzen behaelt das Anfuehrungszeichen und laesst Treffer ohne neuen Wert stehen", () => {
  const { html, count } = replaceHtmlMediaSrcs(`<img src='A'><img src="B">`, (src) => (src === "A" ? "N" : null))
  assert.equal(count, 1)
  assert.equal(html, `<img src='N'><img src="B">`)
})

test("Ersetzen ohne String gibt die Eingabe zurueck", () => {
  assert.deepEqual(replaceHtmlMediaSrcs(null, () => "N"), { html: null, count: 0 })
  assert.deepEqual(replaceHtmlMediaSrcs("", () => "N"), { html: "", count: 0 })
})

test("ein Apostroph in einem Wert ohne Anfuehrungszeichen verschluckt kein Element", () => {
  assert.deepEqual(htmlMediaSrcs(`<img alt=it's src="A"><p>x</p><img src="B">`), ["A", "B"])
})

test("ein offener Tag ohne > bleibt schnell und liefert nichts", () => {
  const html = "<img " + Array.from({ length: 2000 }, (_, i) => `a${i}="v"`).join(" ")
  const t0 = Date.now()
  assert.deepEqual(htmlMediaSrcs(html), [])
  assert.ok(Date.now() - t0 < 2000, `${Date.now() - t0} ms`)
})

test("Ersetzen maskiert das Anfuehrungszeichen des Attributs im neuen Wert", () => {
  assert.equal(replaceHtmlMediaSrcs(`<img src="A">`, () => `b "x".webp`).html, `<img src="b &quot;x&quot;.webp">`)
  assert.equal(replaceHtmlMediaSrcs(`<img src='A'>`, () => `b 'x'.webp`).html, `<img src='b &#39;x&#39;.webp'>`)
  assert.deepEqual(htmlMediaSrcs(replaceHtmlMediaSrcs(`<img src="A">`, () => `b "x".webp`).html), [`b &quot;x&quot;.webp`])
})

test("ein Attributname, der mit Anfuehrungszeichen oder = beginnt, ist kein src, wie beim HTML-Parser", () => {
  assert.deepEqual(htmlMediaSrcs(`<img "src="A">`), [])
  assert.deepEqual(htmlMediaSrcs(`<img =src="A">`), [])
  assert.deepEqual(htmlMediaSrcs(`<img alt="x""src="A">`), [])
})

test("stripHtmlMediaBySrc entfernt genau die Elemente, deren erstes src gesucht ist", async () => {
  const { stripHtmlMediaBySrc } = await import(new URL("./beneos-html-media.mjs", import.meta.url))
  const want = new Set(["P"])
  assert.deepEqual(stripHtmlMediaBySrc(`a<img alt="a > b" src="P">b`, want), { html: "ab", removed: 1 })
  assert.deepEqual(stripHtmlMediaBySrc(`<img src="P"><img alt='siehe src="P"' src="Q">`, want),
    { html: `<img alt='siehe src="P"' src="Q">`, removed: 1 })
  assert.deepEqual(stripHtmlMediaBySrc(`<img data-src="P"><img src="Q" data-src="P">`, want),
    { html: `<img data-src="P"><img src="Q" data-src="P">`, removed: 0 })
  assert.deepEqual(stripHtmlMediaBySrc(`x<VIDEO src="P"><source src="Z"></Video >y`, want), { html: "xy", removed: 1 })
  assert.deepEqual(stripHtmlMediaBySrc(`x<video src="P">y`, want), { html: "xy", removed: 1 })
  assert.deepEqual(stripHtmlMediaBySrc(`<video><source src="P"></video>`, want), { html: "<video></video>", removed: 1 })
  assert.deepEqual(stripHtmlMediaBySrc(null, want), { html: null, removed: 0 })
})

test("der Tagname endet erst an Leerraum, / oder >, wie beim HTML-Parser", () => {
  assert.deepEqual(htmlMediaSrcs(`<img"src="A"><img src="B">`), ["B"])
  assert.deepEqual(htmlMediaSrcs(`<img"x src="A"><imgx src="C">`), [])
  assert.deepEqual(htmlMediaSrcs(`<img/src="A"><img>`), ["A"])
})

// MO-080: der Markdown-Leser fuer die Quelle einer Markdown-Seite.
test("Markdown: Inline-Bild mit Titel und spitzen Klammern, Link bleibt", () => {
  const up = (v) => v.toUpperCase()
  const r = replaceMarkdownMediaSrcs(`![a](x.webp "T") ![b]( <y z.webp> ) [l](x.webp)`, up)
  assert.deepEqual(r, { markdown: `![a](X.WEBP "T") ![b]( <Y Z.WEBP> ) [l](x.webp)`, count: 2 })
})

test("Markdown: Referenzbild, auch kurz und ohne Gross-/Kleinschreibung; ungenutzte Definition bleibt", () => {
  const md = `![Karte][Ort]
![kurz][]

[ort]: o.webp
  [Kurz]: <k.webp> "t"
[frei]: f.webp`
  assert.deepEqual(markdownMediaSrcs(md), ["o.webp", "k.webp"])
  const r = replaceMarkdownMediaSrcs(md, (v) => `n/${v}`)
  assert.equal(r.markdown, `![Karte][Ort]
![kurz][]

[ort]: n/o.webp
  [Kurz]: <n/k.webp> "t"
[frei]: f.webp`)
  assert.equal(r.count, 2)
})

test("Markdown: Tags in der Quelle liest derselbe Tag-Leser, data-src zaehlt nicht", () => {
  assert.deepEqual(markdownMediaSrcs(`<video data-src="d.webm"><source src="s.webm"></video>`), ["s.webm"])
  assert.deepEqual(replaceMarkdownMediaSrcs("", () => "x"), { markdown: "", count: 0 })
  assert.deepEqual(markdownMediaSrcs(null), [])
})

test("Markdown: ein neuer src mit Leerzeichen oder Klammer kommt in spitze Klammern", () => {
  const r = replaceMarkdownMediaSrcs(`![a](x.webp "T")\n\n[k]: k.webp\n![b][k]`, (v) => `neu (1)/${v}`)
  assert.equal(r.markdown, `![a](<neu (1)/x.webp> "T")\n\n[k]: <neu (1)/k.webp>\n![b][k]`)
  assert.deepEqual(markdownMediaSrcs(r.markdown), ["neu (1)/x.webp", "neu (1)/k.webp"])
})

// Formen, die showdown 2.1.0 auf dem Server rendert (Kalt-Review MO-080).
test("Markdown: Kurzreferenz, Klammern im Pfad, Adresse in der Folgezeile", () => {
  assert.deepEqual(markdownMediaSrcs(`![Karte]\n\n[Karte]: <k.webp>`), ["k.webp"])
  assert.deepEqual(markdownMediaSrcs(`![a](foo(1).webp "T")`), ["foo(1).webp"])
  assert.deepEqual(markdownMediaSrcs(`![a][n]\n\n[n]:\n  next.webp`), ["next.webp"])
  assert.deepEqual(markdownMediaSrcs(`[nur ein Link]\n\n[nur ein Link]: l.webp`), [])
})

test("Markdown: nichts in Code-Span oder Codeblock ist ein Bild und wird umgeschrieben", () => {
  const md = "`![a](x.webp)` und ``![b](x.webp)``\n\n```\n![c](x.webp)\n<img src=\"x.webp\">\n```\n\n~~~js\n![d](x.webp)\n~~~\n\n![e](x.webp)"
  assert.deepEqual(markdownMediaSrcs(md), ["x.webp"])
  const r = replaceMarkdownMediaSrcs(md, () => "neu.webp")
  assert.equal(r.count, 1)
  assert.equal(r.markdown, md.replace("![e](x.webp)", "![e](neu.webp)"))
})

test("Markdown entfernen: Inline-, Referenz- und Kurzbild, Tags, nichts in Code", () => {
  const md = "![a](x.webp)\n![b][k]\n![k]\n`![c](x.webp)`\n<img src=\"x.webp\">\n![bleibt](y.webp)\n\n[k]: x.webp"
  const r = stripMarkdownMediaBySrc(md, new Set(["x.webp"]))
  assert.equal(r.removed, 4)
  assert.equal(r.markdown, "\n\n\n`![c](x.webp)`\n\n![bleibt](y.webp)\n\n")
})

// Live an 14.371: eine Definition ohne Nutzung rendert als sichtbarer Text.
test("Markdown entfernen: die Definition geht mit ihrer letzten Nutzung, samt Titel", () => {
  const md = "![a][k]\nText\n\n[k]: x.webp \"Titel\"\n[frei]: x.webp\n[n]: y.webp\n![b][n]"
  const r = stripMarkdownMediaBySrc(md, new Set(["x.webp"]))
  assert.equal(r.removed, 1)
  assert.equal(r.markdown, "\nText\n\n[frei]: x.webp\n[n]: y.webp\n![b][n]")
  // Bleibt eine Nutzung im Code, ist das keine Nutzung: die Definition geht trotzdem.
  assert.equal(stripMarkdownMediaBySrc("![a][k]\n`![b][k]`\n\n[k]: x.webp", new Set(["x.webp"])).markdown, "\n`![b][k]`\n\n")
})
