/**
 * cloud-login-code.mjs
 *
 * Die Code-Anmeldung, Stufe otpv=3 (tick-T-050 mit T-051).
 *
 * WARUM. Bis otpv=2 antwortete die Cloud schon beim Anfordern des Codes
 * verschieden, je nachdem ob es zur Adresse ein Konto gibt (new_account) oder
 * ob die Adresse gesperrt ist. Daran liess sich ablesen, wer Kunde ist. Mit
 * otpv=3 antwortet die Cloud beim Anfordern fuer jede Adresse gleich (OK,
 * ausser rate_limited, das an der Sendeachse haengt). Die Frage "neues Konto
 * anlegen?" kommt erst beim Pruefen des Codes, also nur zu jemandem, der das
 * Postfach liest. Die Cloud verbraucht den Code dabei nicht, derselbe Code
 * legt nach der Rueckfrage mit confirmCreate=1 an.
 *
 * Ein Server ohne diesen Bau behandelt otpv=3 wie otpv=2 und kann beim
 * Anfordern noch new_account melden; das Modul fragt dann wie bisher dort und
 * schickt die Bestaetigung beim Pruefen mit.
 *
 * Pruefsatz: `cloud-login-code.test.mjs`, Sabotagen im Satz `anmeldecode`.
 */

import { anmeldenMitKennung, mitFaehig } from "./cloud-login-kennung.mjs"
import { anmeldeAnfrage } from "./cloud-v2/anmelde-anfrage.mjs"

/** Die Stufe, die dieses Modul der Cloud meldet. */
export const OTP_STUFE = 3

/*
 * stre-T-494 (nach MO-054): beide Abrufe tragen ALLE Felder im POST-Rumpf und
 * keines in der Adresse. Der Server waehlt die Quelle als Ganzes (Rumpf oder
 * Adresse, lib/anfrage-quelle.php); ein einzelnes Feld in der Adresse ginge
 * verloren. Rueckgabe { url, init } fuer fetch(url, init).
 */

/** Abruf zum Anfordern eines Codes. */
export function anfrageAbruf(basis, email, kennung, bestaetigt) {
  return anmeldeAnfrage(basis, "foundry-otp-request.php", {
    email, foundryId: kennung, otpv: OTP_STUFE, confirmCreate: bestaetigt ? "1" : undefined,
  })
}

/** Abruf zum Pruefen eines Codes, mit `faehig=1` fuer die Weltkennung. */
export function pruefAbruf(basis, email, code, kennung, bestaetigt) {
  return anmeldeAnfrage(basis, "foundry-otp-verify.php", mitFaehig({
    email, code, foundryId: kennung, otpv: OTP_STUFE, confirmCreate: bestaetigt ? "1" : undefined,
  }))
}

/**
 * Ordnet die Antwort auf das Anfordern einer Stufe zu. `meldung` ist der
 * Sprachschluessel, den der Aufrufer zeigt, oder null.
 *
 * @returns {{status:'ok'|'new_account'|'rate_limited'|'undeliverable'|'error', ttl:number, retryAfter:number, meldung:string|null}}
 */
export function anfrageStufe(daten) {
  const r = daten?.result
  if (r === "OK") return { status: "ok", ttl: Number(daten.ttl) || 600, retryAfter: 0, meldung: null }
  if (r === "new_account") return { status: "new_account", ttl: 0, retryAfter: 0, meldung: null }
  if (r === "rate_limited") return { status: "rate_limited", ttl: 0, retryAfter: Number(daten.retry_after) || 0, meldung: "BENEOS.Cloud.Notification.CodeRateLimited" }
  if (r === "undeliverable") return { status: "undeliverable", ttl: 0, retryAfter: 0, meldung: "BENEOS.Cloud.Notification.CodeUndeliverable" }
  // T-051: der Versand ist gescheitert, die Zugangsdaten sind nicht schuld.
  if (r === "send_failed") return { status: "error", ttl: 0, retryAfter: 0, meldung: "BENEOS.Cloud.Notification.CodeSendFailed" }
  return { status: "error", ttl: 0, retryAfter: 0, meldung: "BENEOS.Cloud.Notification.LoginFailed" }
}

/** Eine Adresse fuer die Anzeige im Dialog, HTML-sicher. */
export function htmlSicher(text) {
  return String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]))
}

/**
 * tick-T-151: der Fehlercode, mit dem foundry-otp-verify.php eine Adresse
 * ablehnt, die nicht die eigene des Kontos ist (cloud-server tick-T-139 und
 * T-152). Der Server hat dann schon einen Modulcode an die Kontoadresse
 * geschickt; die Antwort nennt diese Adresse nicht, der Kunde tippt sie.
 */
export const KONTOADRESSE_CODE = "patreon-email-mismatch"

/**
 * Was nach dem Pruefen geschieht: "http" (Fehler schon gemeldet), "zurueck"
 * (Adresse pruefen, zum Formular), "still" (Rueckfrage geschlossen),
 * "anmelden", "kontoadresse" (Schritt Kontoadresse und Code) oder "ungueltig".
 */
export function ausgangNachPruefung(daten, wahl) {
  if (daten?.result === "http") return "http"
  if (wahl === "check") return "zurueck"
  if (daten?.result === "new_account" && wahl !== "create") return "still"
  if (daten?.result === "OK") return "anmelden"
  if (daten?.result === "error" && daten?.code === KONTOADRESSE_CODE) return "kontoadresse"
  return "ungueltig"
}

/**
 * tick-T-151: wie oft der Schritt "Kontoadresse und Code" hoechstens offen
 * ist. Einmal, und nach einer zweiten Ablehnung derselben Art einmal neu
 * (Entscheid orch-tick-1, 15.12.2026); danach SignInFailed.
 */
export const KONTOSCHRITT_RUNDEN = 2

/**
 * tick-T-151: der Schritt nach einer Ablehnung mit KONTOADRESSE_CODE.
 * `frage(runde)` liefert { email, code } oder null (geschlossen; ein leeres
 * Feld fragt in derselben Runde erneut),
 * `pruefe(email, code, kennung)` ist ein Pruefruf wie pruefenMitRueckfrage.
 * Hier wird nie ein Code angefordert: eine neue Anforderung fuer die
 * Kontoadresse ersetzte den Code, den der Server gerade geschickt hat.
 *
 * @returns {Promise<{status:'geprueft'|'geschlossen'|'erschoepft', daten?: object, kennung: string, wahl?: string|null, email?: string}>}
 */
export async function anmeldenMitKontoadresse(pruefe, frage, kennung) {
  let k = kennung
  for (let runde = 0; runde < KONTOSCHRITT_RUNDEN; runde++) {
    // Ein Absenden mit leerem Feld fragt erneut; nur Schliessen beendet den Schritt,
    // denn ein Neuanfang forderte einen Code an und ersetzte den Kontocode.
    let email = ""
    let code = ""
    while (!email || !code) {
      const eingabe = await frage(runde)
      if (!eingabe) return { status: "geschlossen", kennung: k }
      email = String(eingabe.email ?? "").trim()
      code = String(eingabe.code ?? "").trim()
    }
    const r = await pruefe(email, code, k)
    k = r.kennung
    if (ausgangNachPruefung(r.daten, r.wahl) !== "kontoadresse") return { status: "geprueft", ...r, email }
  }
  return { status: "erschoepft", kennung: k }
}

/**
 * Prueft den Code und fragt bei new_account einmal nach. `sende(kennung,
 * bestaetigt)` ist ein Pruefruf, `frage()` liefert "create", "check" oder null.
 * Nach "create" geht derselbe Code mit confirmCreate an dieselbe Kennung.
 *
 * @returns {Promise<{daten: object, kennung: string, wahl: string|null}>}
 */
export async function pruefenMitRueckfrage(sende, kennung, wuerfle, frage, bestaetigt) {
  let { daten, kennung: k } = await anmeldenMitKennung((x) => sende(x, bestaetigt), kennung, wuerfle)
  if (daten?.result !== "new_account" || bestaetigt) return { daten, kennung: k, wahl: null }
  const wahl = await frage()
  if (wahl !== "create") return { daten, kennung: k, wahl }
  ;({ daten, kennung: k } = await anmeldenMitKennung((x) => sende(x, true), k, wuerfle))
  return { daten, kennung: k, wahl }
}
