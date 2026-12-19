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

/**
 * `--nur-kennung` der Stream-Bank (stre-T-1145): die Laufnummern zu Kennungen
 * aus dem Feld `kennung`, als Komma-Liste mit Bereichen, etwa
 * "L175,L180-L182" oder "L180-182". `bekannt` bildet jede Kennung der Tabelle
 * auf ihre Laufnummer ab. Ein Bereich waehlt die vorhandenen Kennungen und
 * nennt die fehlenden dazwischen in `fehlt`, denn gestrichene Nummern werden
 * nicht neu vergeben. Ohne Schalter (null) null. Leer, Unsinn, eine unbekannte
 * Kennung oder ein unbekanntes Bereichsende, ein umgekehrter Bereich oder zwei
 * Praefixe in einem Bereich werfen einen RangeError mit Meldung.
 * @returns {{nummern: Set<number>, fehlt: string[]}|null}
 */
export function nurKennungAus(roh, bekannt) {
  if (roh === null || roh === undefined) return null
  const fehler = (warum) => new RangeError(`--nur-kennung ${JSON.stringify(roh)}: ${warum}; expected ids like L175,L180-L182 from the field kennung`)
  const teilen = (t) => {
    const m = /^([A-Za-z]+)(\d+)$/.exec(t)
    if (!m) throw fehler(`"${t}" is not an id`)
    return { praefix: m[1].toUpperCase(), zahl: Number(m[2]) }
  }
  const nummer = (k) => {
    if (!bekannt.has(k)) throw fehler(`${k} is not in the table`)
    return bekannt.get(k)
  }
  const nummern = new Set()
  const fehlt = []
  for (const teil of String(roh).split(",")) {
    const t = teil.trim()
    const b = /^([^-]+)-(.*)$/.exec(t)
    if (!b) {
      const k = teilen(t)
      nummern.add(nummer(`${k.praefix}${k.zahl}`))
      continue
    }
    const von = teilen(b[1].trim())
    const bisRoh = b[2].trim()
    const bis = /^\d+$/.test(bisRoh) ? { praefix: von.praefix, zahl: Number(bisRoh) } : teilen(bisRoh)
    if (bis.praefix !== von.praefix) throw fehler(`range ${t} mixes ${von.praefix} and ${bis.praefix}`)
    if (bis.zahl < von.zahl) throw fehler(`range ${t} runs backwards`)
    nummer(`${von.praefix}${von.zahl}`)
    nummer(`${bis.praefix}${bis.zahl}`)
    for (let n = von.zahl; n <= bis.zahl; n++) {
      const k = `${von.praefix}${n}`
      if (bekannt.has(k)) nummern.add(bekannt.get(k))
      else if (!fehlt.includes(k)) fehlt.push(k)
    }
  }
  return { nummern, fehlt }
}

/**
 * EIGENPROBEN gegen die gemessene Probenliste (MO-213). `eigen` ist der
 * Eintrag eines Satzes, `{ name: grund }`; `proben` ist die Menge der Proben,
 * die der ungestoerte Satz meldet. `gemessen` sind die Namen mit Probe,
 * `verwaist` die ohne. Ein verwaister Name zaehlte bis hierher still als
 * Eigenprobe mit (stre-T-1147: 194 rot belegt und 6 Eigenproben bei 199 Proben).
 * @returns {{gemessen: string[], verwaist: string[]}}
 */
export function eigenAbgleich(eigen, proben) {
  const namen = Object.keys(eigen)
  return { gemessen: namen.filter((n) => proben.has(n)), verwaist: namen.filter((n) => !proben.has(n)) }
}

/**
 * Satzschluessel der ganzen EIGENPROBEN-Tabelle, die keinen Satz der Bank
 * benennen (MO-213), etwa ein Tippfehler oder ein geloeschter Satz. Solche
 * Eintraege liest sonst kein Lauf.
 */
export function unbekannteSaetze(eigen, alleSaetze) {
  return Object.keys(eigen).filter((s) => !alleSaetze.includes(s))
}

/** Bench-Bank: B mit der Nummer und dem Bench, etwa "B12 paket-grenze". */
export function benchKopf(nr, bench) {
  return `B${nr} ${bench}`
}

/** Aufrufprobe der Bench-Bank: Bench, Argumente und Umgebung als K=V. */
export function aufrufKopf(bench, args, env = {}) {
  return `Aufruf ${bench} ${[...args, ...Object.keys(env).map((k) => `${k}=${env[k]}`)].join(" ")}`
}
