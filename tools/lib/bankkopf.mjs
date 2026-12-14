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

/** Bench-Bank: B mit der Nummer und dem Bench, etwa "B12 paket-grenze". */
export function benchKopf(nr, bench) {
  return `B${nr} ${bench}`
}

/** Aufrufprobe der Bench-Bank: Bench, Argumente und Umgebung als K=V. */
export function aufrufKopf(bench, args, env = {}) {
  return `Aufruf ${bench} ${[...args, ...Object.keys(env).map((k) => `${k}=${env[k]}`)].join(" ")}`
}
