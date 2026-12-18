/**
 * DIE KOEPFE DER BANKZEILEN (stre-T-880).
 *
 * Beide Sabotagebaenke schreiben je Eintrag eine Zeile "<Art> <kopf>: <text>"
 * (ok, BEFUND, NICHT PRUEFBAR). `urteil()` in tools/regression.mjs liest die
 * Koepfe als Text, um einen Ankerfehler als rot zu werten (stre-T-852). Bis
 * hierher baute jede Bank ihren Kopf im Code selbst, und kein Test hielt die
 * Form fest: eine neue Kopfform haette einen Ankerbruch wieder still als
 * "nicht gemessen" gemeldet. Die Baenke und tools/haken/wachen.test.mjs
 * nehmen den Kopf jetzt von hier.
 */

/** Stream-Bank: S mit drei Ziffern und dem Satz, etwa "S071 geteilt". */
export function sabotageKopf(nr, satz) {
  return `S${String(nr).padStart(3, "0")} ${satz}`
}

/**
 * `--nur-nr` der Stream-Bank (stre-T-1144): die Laufnummern aus einer
 * Komma-Liste mit Bereichen, etwa "175,S176,180-182". Praefix S und
 * fuehrende Nullen wie im Kopf sind erlaubt, doppelte Nummern zaehlen einmal.
 * Ohne Schalter (null) null. Leer, Unsinn, 0, ein umgekehrter Bereich oder
 * eine Nummer ueber `anzahl` werfen einen RangeError mit Meldung.
 */
export function nurNrAus(roh, anzahl) {
  if (roh === null || roh === undefined) return null
  const fehler = (warum) => new RangeError(`--nur-nr ${JSON.stringify(roh)}: ${warum}; expected run numbers like 175,S176,180-182 between 1 and ${anzahl}`)
  const nr = (t) => {
    const m = /^[Ss]?(\d+)$/.exec(t)
    if (!m) throw fehler(`"${t}" is not a run number`)
    const n = Number(m[1])
    if (n < 1 || n > anzahl) throw fehler(`${n} is out of range`)
    return n
  }
  const raus = new Set()
  for (const teil of String(roh).split(",")) {
    const t = teil.trim()
    const b = /^([^-]+)-(.*)$/.exec(t)
    if (!b) { raus.add(nr(t)); continue }
    const von = nr(b[1].trim())
    const bis = nr(b[2].trim())
    if (bis < von) throw fehler(`range ${von}-${bis} runs backwards`)
    for (let n = von; n <= bis; n++) raus.add(n)
  }
  return raus
}

/** Bench-Bank: B mit der Nummer und dem Bench, etwa "B12 paket-grenze". */
export function benchKopf(nr, bench) {
  return `B${nr} ${bench}`
}

/** Aufrufprobe der Bench-Bank: Bench, Argumente und Umgebung als K=V. */
export function aufrufKopf(bench, args, env = {}) {
  return `Aufruf ${bench} ${[...args, ...Object.keys(env).map((k) => `${k}=${env[k]}`)].join(" ")}`
}
