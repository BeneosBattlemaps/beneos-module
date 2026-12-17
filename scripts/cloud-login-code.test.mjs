/**
 * cloud-login-code.test.mjs
 *
 * Pruefsatz zu tick-T-050 mit T-051: die Code-Anmeldung auf Stufe otpv=3.
 *
 *   node scripts/cloud-login-code.test.mjs
 *
 * Rueckgabewert 0 heisst alle Faelle gruen, 1 heisst mindestens einer rot.
 * Jede Probe ist im Sabotagelaeufer bewacht (`tools/stream-sabotagen.mjs`,
 * Satz `anmeldecode`). Kein Netz: `sende` und `frage` sind Attrappen.
 */
import { pruefstand } from "../tools/lib/foundry-attrappe.mjs"

let modul = null
try { modul = await import("./cloud-login-code.mjs") } catch (_e) { modul = null }
const anfrageAbruf = modul?.anfrageAbruf ?? (() => ({}))
const pruefAbruf = modul?.pruefAbruf ?? (() => ({}))
const anfrageStufe = modul?.anfrageStufe ?? (() => ({}))
const pruefen = modul?.pruefenMitRueckfrage ?? (async () => ({ daten: {}, kennung: "", wahl: null }))
const ausgang = modul?.ausgangNachPruefung ?? (() => "")
const htmlSicher = modul?.htmlSicher ?? ((s) => s)
const kontoschritt = modul?.anmeldenMitKontoadresse ?? (async () => ({ status: "", kennung: "" }))

const t = pruefstand("tick-T-050: Code-Anmeldung otpv=3")

const BASIS = "https://cloud.example"
const ALT = "kennungalt000000000000000000001"
const NEU = "kennungneu000000000000000000002"
const NEUKONTO = { result: "new_account" }

/** Eine Cloud-Attrappe: Antworten der Reihe nach, jeder Ruf merkt Kennung und Bestaetigung. */
function cloud(...antworten) {
  const rufe = []
  const sende = async (kennung, bestaetigt) => { rufe.push({ kennung, bestaetigt: !!bestaetigt }); return antworten[rufe.length - 1] ?? { result: "error" } }
  return { sende, rufe }
}
/** Eine Rueckfrage-Attrappe, die zaehlt, wie oft sie gestellt wurde. */
function fragt(wahl) {
  const f = async () => { f.mal += 1; return wahl }
  f.mal = 0
  return f
}
const wuerfle = () => NEU

t.abschnitt("Vorbedingung")
t.gleich("das Modul laesst sich laden", modul !== null, true)

t.abschnitt("Abrufe")
// stre-T-494 (nach MO-054): alle Felder im POST-Rumpf, keines in der Adresse.
// Der Server liest entweder nur den Rumpf oder nur die Adresse; ein Feld in der
// Adresse ginge verloren (lib/anfrage-quelle.php).
{
  const felder = (x) => (x?.init?.body instanceof URLSearchParams ? Object.fromEntries(x.init.body) : {})
  const a = anfrageAbruf(BASIS, "a+b@x.example", "k1", false)
  t.gleich("Anfrage geht per POST, kein Feld in der Adresse", `${a.init?.method} ${a.url}`, `POST ${BASIS}/foundry-otp-request.php`)
  t.gleich("Anfrage traegt Adresse, Kennung und otpv=3 im Rumpf", JSON.stringify(felder(a)), JSON.stringify({ email: "a+b@x.example", foundryId: "k1", otpv: "3" }))
  t.gleich("Anfrage ohne Bestaetigung traegt kein confirmCreate", "confirmCreate" in felder(a), false)
  const ab = anfrageAbruf(BASIS, "a@x", "k1", true)
  t.gleich("Anfrage mit Bestaetigung traegt confirmCreate=1", felder(ab).confirmCreate, "1")
  t.gleich("Anfrage mit Bestaetigung: kein Feld in der Adresse", ab.url, `${BASIS}/foundry-otp-request.php`)
  const p = pruefAbruf(BASIS, "a@x", "123456", "k1", false)
  t.gleich("Pruefung geht per POST, kein Feld in der Adresse", `${p.init?.method} ${p.url}`, `POST ${BASIS}/foundry-otp-verify.php`)
  t.gleich("Pruefung traegt Adresse, Code, Kennung und otpv=3 im Rumpf", JSON.stringify([felder(p).email, felder(p).code, felder(p).foundryId, felder(p).otpv]), JSON.stringify(["a@x", "123456", "k1", "3"]))
  t.gleich("Pruefung traegt faehig=1", felder(p).faehig, "1")
  t.gleich("Pruefung ohne Bestaetigung traegt kein confirmCreate", "confirmCreate" in felder(p), false)
  const pb = pruefAbruf(BASIS, "a@x", "123456", "k1", true)
  t.gleich("Pruefung mit Bestaetigung traegt confirmCreate=1", felder(pb).confirmCreate, "1")
  t.gleich("Pruefung mit Bestaetigung: kein Feld in der Adresse", pb.url, `${BASIS}/foundry-otp-verify.php`)
}

t.abschnitt("Antworten beim Anfordern")
{
  t.gleich("OK: Stufe ok mit ttl", JSON.stringify(anfrageStufe({ result: "OK", ttl: 300 })), JSON.stringify({ status: "ok", ttl: 300, retryAfter: 0, meldung: null }))
  t.gleich("OK ohne ttl: 600", anfrageStufe({ result: "OK" }).ttl, 600)
  t.gleich("send_failed: eigene Meldung CodeSendFailed", anfrageStufe({ result: "send_failed" }).meldung, "BENEOS.Cloud.Notification.CodeSendFailed")
  t.gleich("send_failed: Stufe error", anfrageStufe({ result: "send_failed" }).status, "error")
  t.gleich("unbekannte Antwort: LoginFailed wie bisher", anfrageStufe({ result: "error" }).meldung, "BENEOS.Cloud.Notification.LoginFailed")
  t.gleich("rate_limited: retry_after kommt mit", anfrageStufe({ result: "rate_limited", retry_after: 42 }).retryAfter, 42)
  t.gleich("new_account beim Anfordern (alter Server): keine Meldung", anfrageStufe({ result: "new_account" }).meldung, null)
  t.gleich("undeliverable: Meldung wie bisher", anfrageStufe({ result: "undeliverable" }).meldung, "BENEOS.Cloud.Notification.CodeUndeliverable")
}

t.abschnitt("Pruefen mit Rueckfrage")
{
  const c = cloud({ result: "OK", foundry_id: ALT })
  const f = fragt("create")
  const r = await pruefen(c.sende, ALT, wuerfle, f, false)
  t.gleich("Konto: ein Ruf, keine Rueckfrage", [c.rufe.length, f.mal].join(","), "1,0")
  t.gleich("Konto: die Antwort kommt zurueck", r.daten?.result, "OK")
}
{
  const c = cloud(NEUKONTO, { result: "OK" })
  const f = fragt("create")
  const r = await pruefen(c.sende, ALT, wuerfle, f, false)
  t.gleich("neu und anlegen: genau eine Rueckfrage", f.mal, 1)
  t.gleich("neu und anlegen: zwei Rufe", c.rufe.length, 2)
  t.gleich("neu und anlegen: erster Ruf ohne, zweiter mit Bestaetigung", c.rufe.map((x) => x.bestaetigt).join(","), "false,true")
  t.gleich("neu und anlegen: beide Rufe mit derselben Kennung", c.rufe.map((x) => x.kennung).join(","), `${ALT},${ALT}`)
  t.gleich("neu und anlegen: die Antwort des zweiten Rufs kommt zurueck", r.daten?.result, "OK")
  t.gleich("neu und anlegen: die Wahl kommt zurueck", r.wahl, "create")
}
{
  const c = cloud(NEUKONTO, { result: "OK" })
  const r = await pruefen(c.sende, ALT, wuerfle, fragt("check"), false)
  t.gleich("neu und pruefen: kein zweiter Ruf", c.rufe.length, 1)
  t.gleich("neu und pruefen: die Wahl kommt zurueck", r.wahl, "check")
}
{
  const c = cloud(NEUKONTO, { result: "OK" })
  const r = await pruefen(c.sende, ALT, wuerfle, fragt(null), false)
  t.gleich("neu und geschlossen: kein zweiter Ruf", c.rufe.length, 1)
  t.gleich("neu und geschlossen: new_account bleibt die Antwort", r.daten?.result, "new_account")
}
{
  // Ein alter Server fragte schon beim Anfordern; die Bestaetigung geht gleich mit.
  const c = cloud({ result: "OK" })
  const f = fragt("create")
  await pruefen(c.sende, ALT, wuerfle, f, true)
  t.gleich("schon bestaetigt: Ruf mit Bestaetigung, keine Rueckfrage", `${c.rufe[0]?.bestaetigt},${f.mal}`, "true,0")
}
{
  const c = cloud(NEUKONTO, { result: "OK" })
  const f = fragt("create")
  await pruefen(c.sende, ALT, wuerfle, f, true)
  t.gleich("schon bestaetigt und new_account: keine zweite Rueckfrage", `${c.rufe.length},${f.mal}`, "1,0")
}
{
  // Gesperrte Kennung vor der Rueckfrage: neu gewuerfelt, danach gilt die neue Kennung.
  const c = cloud({ result: "error", code: "foundry-id-revoked" }, NEUKONTO, { result: "OK" })
  const r = await pruefen(c.sende, ALT, wuerfle, fragt("create"), false)
  t.gleich("gesperrt, dann neu: der Bestaetigungsruf traegt die neue Kennung", c.rufe[2]?.kennung, NEU)
  t.gleich("gesperrt, dann neu: die neue Kennung kommt zurueck", r.kennung, NEU)
}

{
  // Gesperrte Kennung erst beim Bestaetigungsruf: auch dort genau einmal neu gewuerfelt.
  const c = cloud(NEUKONTO, { result: "error", code: "foundry-id-revoked" }, { result: "OK" })
  const r = await pruefen(c.sende, ALT, wuerfle, fragt("create"), false)
  t.gleich("gesperrt beim Bestaetigen: drei Rufe", c.rufe.length, 3)
  t.gleich("gesperrt beim Bestaetigen: erst alte, dann neue Kennung, beide bestaetigt", JSON.stringify(c.rufe.slice(1)), JSON.stringify([{ kennung: ALT, bestaetigt: true }, { kennung: NEU, bestaetigt: true }]))
  t.gleich("gesperrt beim Bestaetigen: die neue Kennung kommt zurueck", r.kennung, NEU)
}

t.abschnitt("Ausgang nach dem Pruefen")
t.gleich("HTTP-Fehler: nichts weiter, auch nach check", `${ausgang({ result: "http" }, null)},${ausgang({ result: "http" }, "check")}`, "http,http")
t.gleich("check: zurueck zum Formular", ausgang({ result: "new_account" }, "check"), "zurueck")
t.gleich("Rueckfrage geschlossen: still", ausgang({ result: "new_account" }, null), "still")
t.gleich("OK: anmelden, auch nach create", `${ausgang({ result: "OK" }, null)},${ausgang({ result: "OK" }, "create")}`, "anmelden,anmelden")
t.gleich("Fehler oder new_account nach create: ungueltig", `${ausgang({ result: "error" }, null)},${ausgang({ result: "new_account" }, "create")}`, "ungueltig,ungueltig")
// tick-T-151, Zwei-Wert: die fremde Adresse fuehrt in den Kontoschritt, ein falscher Code nicht.
t.gleich("patreon-email-mismatch: Schritt Kontoadresse", ausgang({ result: "error", code: "patreon-email-mismatch" }, null), "kontoadresse")
t.gleich("code-invalid bleibt ungueltig", ausgang({ result: "error", code: "code-invalid" }, null), "ungueltig")

t.abschnitt("Schritt Kontoadresse und Code (tick-T-151)")
const MISMATCH = { result: "error", code: "patreon-email-mismatch" }
/** Ein Pruefer-Attrappe: Antworten der Reihe nach; `neueKennung` in einer Antwort spielt das Neuwuerfeln. */
function kontoPruefer(...antworten) {
  const rufe = []
  const pruefe = async (email, code, kennung) => {
    rufe.push({ email, code, kennung })
    const daten = antworten[rufe.length - 1] ?? { result: "error" }
    return { daten, kennung: daten.neueKennung ?? kennung, wahl: null }
  }
  return { pruefe, rufe }
}
/** Die Eingaben des Dialogs der Reihe nach; null heisst geschlossen. */
function eingaben(...liste) {
  const f = async () => { f.mal += 1; return liste[f.mal - 1] ?? null }
  f.mal = 0
  return f
}
{
  const p = kontoPruefer({ result: "OK" })
  const r = await kontoschritt(p.pruefe, eingaben({ email: " konto@x.example ", code: " 654321 " }), ALT)
  t.gleich("Kontoschritt: ein Pruefruf mit Kontoadresse, Code und Kennung, getrimmt", JSON.stringify(p.rufe), JSON.stringify([{ email: "konto@x.example", code: "654321", kennung: ALT }]))
  t.gleich("Kontoschritt OK: geprueft mit der Kontoadresse", `${r.status},${r.email},${r.daten?.result}`, "geprueft,konto@x.example,OK")
}
{
  const p = kontoPruefer({ result: "OK" })
  const f = eingaben(null)
  const r = await kontoschritt(p.pruefe, f, ALT)
  t.gleich("Kontoschritt geschlossen: kein Pruefruf", `${r.status},${p.rufe.length},${f.mal}`, "geschlossen,0,1")
}
{
  // Kalt-Review W1: Enter im Adressfeld schickt den Code leer ab; das fragt erneut statt zu schliessen.
  const p = kontoPruefer({ result: "OK" })
  const f = eingaben({ email: "konto@x.example", code: "  " }, { email: "konto@x.example", code: "654321" })
  const r = await kontoschritt(p.pruefe, f, ALT)
  t.gleich("Kontoschritt ohne Code: fragt erneut, erst dann ein Pruefruf", `${r.status},${f.mal},${JSON.stringify(p.rufe.map((x) => x.code))}`, "geprueft,2,[\"654321\"]")
}
{
  const p = kontoPruefer(MISMATCH, { result: "OK" })
  const f = eingaben({ email: "a@x", code: "111111" }, { email: "konto@x", code: "222222" })
  const r = await kontoschritt(p.pruefe, f, ALT)
  t.gleich("Kontoschritt: nach erneuter Ablehnung genau einmal neu", `${r.status},${f.mal},${p.rufe.length},${r.email}`, "geprueft,2,2,konto@x")
}
{
  const p = kontoPruefer(MISMATCH, MISMATCH, { result: "OK" })
  const f = eingaben({ email: "a@x", code: "111111" }, { email: "b@x", code: "222222" }, { email: "konto@x", code: "333333" })
  const r = await kontoschritt(p.pruefe, f, ALT)
  t.gleich("Kontoschritt: nach zwei Ablehnungen Schluss", `${r.status},${f.mal},${p.rufe.length}`, "erschoepft,2,2")
}
{
  const p = kontoPruefer({ ...MISMATCH, neueKennung: NEU }, { result: "OK" })
  await kontoschritt(p.pruefe, eingaben({ email: "a@x", code: "111111" }, { email: "konto@x", code: "222222" }), ALT)
  t.gleich("Kontoschritt: die zweite Runde traegt die Kennung der ersten", p.rufe[1]?.kennung, NEU)
}
{
  const p = kontoPruefer({ result: "error", code: "code-invalid" })
  const f = eingaben({ email: "konto@x", code: "999999" }, { email: "konto@x", code: "999998" })
  const r = await kontoschritt(p.pruefe, f, ALT)
  t.gleich("Kontoschritt: falscher Code oeffnet nicht neu", `${r.status},${f.mal},${r.daten?.code}`, "geprueft,1,code-invalid")
}

t.abschnitt("Anzeige")
t.gleich("htmlSicher maskiert < > & und Anfuehrungszeichen", htmlSicher("<a>&\"b"), "&lt;a&gt;&amp;&quot;b")

t.abschnitt("Einbindung in beneos_cloud.js")
{
  const { readFileSync } = await import("node:fs")
  const quelle = readFileSync(new URL("./beneos_cloud.js", import.meta.url), "utf8")
  const zahl = (s) => quelle.split(s).length - 1
  t.gleich("[Struktur] keine Anfrage mehr mit otpv=2", zahl("otpv=2"), 0)
  t.gleich("[Struktur] die Anfrage baut ihren Abruf ueber anfrageAbruf", zahl("const anfrage = anfrageAbruf(BeneosUtility.cloudBase(), email, userId, confirmCreate)\n    try {\n      const resp = await fetch(anfrage.url, anfrage.init)"), 1)
  t.gleich("[Struktur] die Pruefung baut ihren Abruf ueber pruefAbruf", zahl("const verify = pruefAbruf(BeneosUtility.cloudBase(), email, code, kennung, mitBestaetigung)\n      const resp = await fetch(verify.url, verify.init)"), 1)
  t.gleich("[Struktur] die Anfrage wertet ueber anfrageStufe aus", zahl("anfrageStufe(await resp.json())"), 1)
  t.gleich("[Struktur] die Pruefung fragt bei new_account ueber confirmNewAccountDialog", zahl("() => this.confirmNewAccountDialog(email), confirmed)"), 1)
  t.gleich("[Struktur] der Codedialog zeigt die Adresse von Anfang an", zahl("<p class=\"bc-login-form__email\">${safeEmail}</p>\n        <button type=\"button\" class=\"bc-login-form__resend\" data-bc-change-email>"), 1)
  t.gleich("[Struktur] connectWithCode verzweigt ueber ausgangNachPruefung", zahl("const ausgang = ausgangNachPruefung(data, wahl)\n      if (ausgang === \"http\" || ausgang === \"still\") return\n      if (ausgang === \"zurueck\") return this.loginRequest(null, email)\n      if (ausgang === \"anmelden\") {"), 1)
  t.gleich("[Struktur] die Rueckfrage beim Anfordern merkt die Bestaetigung", zahl("      confirmed = true\n      first = await this.requestCode(email, userId, true)"), 1)
  t.gleich("[Struktur] Adresse aendern fuehrt mit vorbefuellter Adresse zurueck", zahl("if (codeData && codeData.changeEmail) { return this.loginRequest(null, email) }"), 1)
  t.gleich("[Struktur] der Codedialog maskiert die Adresse ueber htmlSicher", zahl("const safeEmail = htmlSicher(email)"), 1)
  t.gleich("[Struktur] eine verwaiste Resend-Rueckfrage sendet nicht", zahl("const answer = await this.confirmEmailDialog(email)\n              // tick-T-050: the confirm dialog is not modal; if the code dialog closed\n              // meanwhile (Change email, Cancel), this answer must not send anything.\n              if (wantsEmailChange || !root.isConnected) return"), 1)
  t.gleich("[Struktur] der Knopf Adresse aendern schliesst mit Adresswechsel", zahl("querySelector(\"[data-bc-change-email]\")?.addEventListener(\"click\", () => {\n            wantsEmailChange = true"), 1)
  // tick-T-151: der Kontoschritt.
  t.gleich("[Struktur] connectWithCode baut den Pruefruf ueber sendeFuer(email, code)", zahl("const sende = sendeFuer(email, code)"), 1)
  t.gleich("[Struktur] connectWithCode verzweigt bei kontoadresse in den Kontoschritt", /\} else if \(ausgang === "kontoadresse"\) \{\n(?:\s*\/\/[^\n]*\n)*\s*await this\.anmeldenMitKontoCode\(sendeFuer, kennung, data\)\n/.test(quelle), true)
  t.gleich("[Struktur] der Kontoschritt prueft ueber sendeFuer mit der getippten Adresse", zahl("pruefenMitRueckfrage(sendeFuer(mail, kode), k,"), 1)
  const anfang = quelle.indexOf("async anmeldenMitKontoCode(")
  const block = anfang < 0 ? "" : quelle.slice(anfang, quelle.indexOf("// Requests an OTP for an email.", anfang))
  const zahlIn = (s) => block.split(s).length - 1
  t.gleich("[Struktur] der Kontoschritt fordert keinen Code an und prueft keine Zustellung", `${block.includes("async kontoCodeDialog(")},${zahlIn("requestCode(")},${zahlIn("scheduleDeliveryCheck(")},${zahlIn("foundry-otp-request")}`, "true,0,0,0")
  t.gleich("[Struktur] Erfolg im Kontoschritt merkt die Kontoadresse und pollt", zahl("      this.rememberLoginEmail(r.email)\n      this.pollForAccess(r.kennung)\n"), 1)
  t.gleich("[Struktur] zwei Ablehnungen im Kontoschritt melden SignInFailed", zahl("if (r.status === \"erschoepft\") {\n      ui.notifications.error(game.i18n.localize(\"BENEOS.Cloud.Notification.SignInFailed\"))"), 1)
}

t.abschnitt("Sprachen")
{
  const { readFileSync, readdirSync } = await import("node:fs")
  const dateien = readdirSync(new URL("../lang/", import.meta.url)).filter((d) => d.endsWith(".json"))
  const ohne = dateien.filter((d) => !JSON.parse(readFileSync(new URL(`../lang/${d}`, import.meta.url), "utf8"))["BENEOS.Cloud.Notification.CodeSendFailed"])
  t.gleich("alle Sprachdateien gelesen (mindestens 13)", dateien.length >= 13, true)
  t.gleich("jede Sprache traegt CodeSendFailed", ohne.join(","), "")
  const en = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8"))
  t.gleich("englischer Wortlaut nach Betreiberentscheid E3", en["BENEOS.Cloud.Notification.CodeSendFailed"], "We could not send the code right now. Please try again in a moment.")
  // tick-T-151: die Schluessel des Kontoschritts.
  const KONTO = ["BENEOS.Cloud.Notification.AccountEmailCodeSent", "BENEOS.Cloud.AccountCode.Title", "BENEOS.Cloud.AccountCode.Hint", "BENEOS.Cloud.AccountCode.EmailLabel", "BENEOS.Cloud.AccountCode.CodeLabel", "BENEOS.Cloud.AccountCode.Submit"]
  const strich = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`)
  const maengel = []
  for (const d of dateien) {
    const daten = JSON.parse(readFileSync(new URL(`../lang/${d}`, import.meta.url), "utf8"))
    for (const k of KONTO) {
      const w = daten[k]
      if (typeof w !== "string" || !w.trim() || strich.test(w)) maengel.push(`${d} ${k}`)
    }
    if (daten[KONTO[0]] !== daten[KONTO[2]]) maengel.push(`${d} Hint ungleich Meldung`)
  }
  t.gleich("jede Sprache traegt die Schluessel des Kontoschritts, nicht leer, ohne Gedankenstrich, Hinweis gleich Meldung", maengel.join(","), "")
  t.gleich("englischer Wortlaut des Kontoschritts nach Entscheid orch-tick-1 (15.12.)", JSON.stringify(KONTO.map((k) => en[k])), JSON.stringify([
    "This email is not confirmed for your Beneos account. We sent a login code to the email of your Beneos account. Enter that email and the code to sign in.",
    "Sign in with your account email",
    "This email is not confirmed for your Beneos account. We sent a login code to the email of your Beneos account. Enter that email and the code to sign in.",
    "Account email",
    "Login code",
    "Sign in",
  ]))
}

t.ende()
