/**
 * QUELLTEXT OHNE TEXT (MO-203).
 *
 * Eine Probe, die im Quelltext nach einem Namen sucht, darf nur Code treffen.
 * Ein Kommentar, der den Namen erklaert, oder ein Sabotage-Anker, der ihn als
 * Zeichenkette traegt, ist kein Verweis. Der Zerleger stand bis MO-203 in
 * `tools/v15-globale-bench/bench.mjs` und zog von dort hierher; die Bench
 * importiert ihn. `laeuferReste` sucht damit im Sabotagenlaeufer nach der
 * Grenzentabelle, die MO-099 entfernt hat; die Probe stand bis MO-203 in
 * `tools/lib/kindlauf.test.mjs` und las dort den ganzen Text, Anker und
 * Kommentare eingeschlossen. Proben: `tools/lib/quelltext.test.mjs`.
 */

// ------------------------------------------- Teil 2: Code von Text trennen
// Ersetzt Kommentare, Zeichenketten und Regex-Literale durch Leerzeichen und
// haelt dabei die Laenge, damit die Zeilennummer stimmt. Der Inhalt einer
// Einsetzung ${...} geht rekursiv durch denselben Leser, denn dort steht
// wieder Code, und darin wieder Text.
export function nurCode(q) {
  const aus = new Array(q.length)
  let i = 0
  let zuletzt = ""
  let wort = ""
  let neuesWort = true
  const leer = (bis) => { while (i < bis) { aus[i] = q[i] === "\n" ? "\n" : " "; i++ } }
  while (i < q.length) {
    const c = q[i]
    const n = q[i + 1]
    // Ein Kommentar ist kein Wert: `zuletzt` bleibt, was vor ihm stand, sonst
    // gilt ein Regex am Anfang der naechsten Zeile als Division (B10, MO-203).
    if (c === "/" && n === "/") { const e = q.indexOf("\n", i); leer(e < 0 ? q.length : e); continue }
    if (c === "/" && n === "*") { const e = q.indexOf("*/", i + 2); leer(e < 0 ? q.length : e + 2); continue }
    if (c === '"' || c === "'") {
      let j = i + 1
      while (j < q.length && q[j] !== c) { if (q[j] === "\\") j++; j++ }
      leer(Math.min(j + 1, q.length)); zuletzt = "x"; wort = ""; continue
    }
    if (c === "`") {
      aus[i] = " "; i++
      while (i < q.length) {
        if (q[i] === "\\") { aus[i] = " "; if (i + 1 < q.length) aus[i + 1] = q[i + 1] === "\n" ? "\n" : " "; i += 2; continue }
        if (q[i] === "`") { aus[i] = " "; i++; break }
        if (q[i] === "$" && q[i + 1] === "{") {
          const start = i + 2
          let j = start, tiefe = 1
          while (j < q.length && tiefe > 0) {
            if (q[j] === "{") tiefe++
            else if (q[j] === "}") { tiefe--; if (tiefe === 0) break }
            j++
          }
          const innen = nurCode(q.slice(start, j))
          aus[i] = " "; aus[i + 1] = " "
          for (let k = 0; k < innen.length; k++) aus[start + k] = innen[k]
          if (j < q.length) aus[j] = " "
          i = j + 1
          continue
        }
        aus[i] = q[i] === "\n" ? "\n" : " "
        i++
      }
      zuletzt = "x"; wort = ""
      continue
    }
    // Ein Schraegstrich ist nur dort ein Regex, wo kein Wert davor steht.
    // Das letzte WORT entscheidet, nicht das letzte Zeichen: nach `return`
    // ist /x/ ein Regex, nach `a` eine Division.
    const nachWort = /^(return|typeof|case|in|of|new|do|else|delete|void|instanceof|yield|await)$/.test(wort)
    if (c === "/" && (nachWort || /^$|^[([{,;:=!&|?+\-*%~<>]$/.test(zuletzt))) {
      let j = i + 1, klasse = false, ok = false
      while (j < q.length) {
        const d = q[j]
        if (d === "\\") { j += 2; continue }
        if (d === "\n") break
        if (d === "[") klasse = true
        else if (d === "]") klasse = false
        else if (d === "/" && !klasse) { ok = true; break }
        j++
      }
      if (ok) {
        while (j + 1 < q.length && /[a-z]/.test(q[j + 1])) j++
        leer(j + 1); zuletzt = "x"; wort = ""; continue
      }
    }
    aus[i] = c
    if (/[\w$]/.test(c)) { wort = neuesWort ? c : wort + c; neuesWort = false }
    else { neuesWort = true; if (!/\s/.test(c)) wort = "" }
    if (!/\s/.test(c)) zuletzt = /[\w$)\]]/.test(c) ? "x" : c
    i++
  }
  return aus.join("")
}

// ------------------------------------------- Teil 3: Reste im Sabotagenlaeufer
// MO-099 hat die Grenzentabelle des Laeufers nach tools/lib/kindlauf.mjs
// gezogen. Kehrt sie als Code zurueck (eine lokale Tabelle GRENZE_SATZ oder
// ein Verweis auf grenzeFuer), haette die Nachtregression zwei Quellen fuer
// dieselbe Grenze. Gesucht wird nur im Code: ein Sabotage-Anker oder ein
// Kommentar, der den Namen nennt, ist kein Rest.
const RESTE = [/\bgrenzeFuer\b/g, /\b(?:const|let|var)\s+GRENZE_SATZ\b/g]

export function laeuferReste(text) {
  const code = nurCode(text)
  const reste = []
  for (const muster of RESTE) {
    for (const m of code.matchAll(muster)) {
      reste.push({ zeile: code.slice(0, m.index).split("\n").length, wort: m[0].replace(/\s+/g, " ") })
    }
  }
  return reste.sort((a, b) => a.zeile - b.zeile)
}
