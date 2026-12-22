/**
 * Pruefsatz fuer den Melder `stream-report.mjs`, seit stre-T-781.
 *
 * WARUM ES DIESEN SATZ GIBT. Bis stre-T-781 setzte jede Meldung einen eigenen
 * `setTimeout(flush, 3000)`, und `flushing` verhinderte nur gleichzeitige
 * POSTs. Ein Schwall schickte damit mehrere POSTs je Sekunde auf denselben
 * KV-Schluessel des Tores (`report:<minute>:<welt>`), und KV nimmt etwa einen
 * Schreibvorgang je Sekunde und Schluessel. Das Tor antwortet darauf seit
 * stre-T-778 mit 503 store-busy, und der Melder las den Status nicht: der
 * Stapel galt als zugestellt. Dazu kamen eine gestrandete Meldung, wenn ein
 * Zeitgeber waehrend eines laufenden POST feuerte, ein Stapel ueber dem Deckel
 * des Tores von 50 Eintraegen je Welt und Minute, und kein Versand beim
 * Entladen der Seite.
 *
 * Masken und Schluessel prueft `stream-maske.test.mjs`. Dieser Satz prueft nur
 * das Zeitverhalten und den Umgang mit der Antwort.
 *
 * WIE. Uhr, Zeitgeber, Zufall und `fetch` sind Attrappen. Jeder Fall laedt den
 * Melder neu (`?fall=<n>`), damit Schlange, Entdopplung und Zeitgeber eines
 * Falles den naechsten nicht beruehren. Ohne Netz, ohne Geheimnis.
 *
 * Aufruf:   node scripts/stream/stream-report.test.mjs
 * Rueckgabe 0 alle gruen, 1 ein Befund.
 */

/* ------------------------------------------------------------- Attrappen */

const einstellungen = new Map();
globalThis.game = {
  settings: {
    get(modul, schluessel) {
      const name = `${modul}.${schluessel}`;
      if (!einstellungen.has(name)) throw new Error(`nicht registriert: ${name}`);
      return einstellungen.get(name);
    },
  },
  world: { id: "pruefwelt" },
  version: "13.351",
};
Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true, writable: true });

// Die Uhr. `Date.now` und `new Date()` ohne Argument lesen dieselbe Zeit.
const START = Date.UTC(2026, 11, 2, 10, 0, 5);
let jetzt = START;
const EchtesDate = Date;
class UhrDate extends EchtesDate {
  constructor(...a) { if (a.length) super(...a); else super(jetzt); }
  static now() { return jetzt; }
}
globalThis.Date = UhrDate;

// Die Zeitgeber. Gefahren werden sie nur von `laufeBis`.
let zeitgeber = [];
let naechsteId = 1;
globalThis.setTimeout = (fn, ms = 0) => {
  const id = naechsteId++;
  zeitgeber.push({ id, wann: jetzt + Math.max(0, Number(ms) || 0), fn });
  return id;
};
globalThis.clearTimeout = (id) => { zeitgeber = zeitgeber.filter((z) => z.id !== id); };

// Der Zufall, einspeisbar.
let zufall = 0;
Math.random = () => zufall;

// Der Abruf. `antwort` entscheidet je POST; ein Versprechen haelt den POST offen.
let posts = [];
let antwort = () => ({ status: 200 });
globalThis.fetch = async (adresse, opt = {}) => {
  const a = String(adresse);
  if (!a.endsWith("/report")) return { status: 200, ok: true }; // Sonden von stream-online
  const post = { zeit: jetzt, body: JSON.parse(opt.body), keepalive: opt.keepalive === true,
    begrenzt: opt.signal instanceof AbortSignal };
  posts.push(post);
  const r = await antwort(post, posts.length);
  if (r && r.wurf) throw new Error("Netzfehler");
  return {
    status: r.status,
    ok: r.status >= 200 && r.status < 300,
    // Ohne `body` bleibt der Koerper leer, wie bei den aelteren Faellen.
    json: async () => {
      if (r.unlesbar) throw new SyntaxError("kein JSON");
      return r.body;
    },
  };
};

// Der Entlade-Hoerer.
let hoerer = new Map();
globalThis.addEventListener = (art, fn) => { hoerer.set(art, fn); };

// console.warn wird mitgeschrieben, um zu pruefen, dass keine Adresse darin steht.
let warnungen = [];
const echteWarnung = console.warn;
console.warn = (...t) => { warnungen.push(t.map(String).join(" ")); };

const { MODULE_ID, SETTING } = await import("./stream-settings.mjs");
const setze = (k, v) => einstellungen.set(`${MODULE_ID}.${k}`, v);
const TOR = "https://gate.beneos.stream";
const SCHLUESSEL = "pk_pruefsatz_melder";
setze(SETTING.mode, true);
setze(SETTING.key, SCHLUESSEL);
setze(SETTING.base, TOR);
setze(SETTING.bench, true);

async function ruhe() {
  // Das echte setImmediate von node, nicht die Attrappe von setTimeout.
  for (let i = 0; i < 5; i += 1) await new Promise((r) => globalThis.setImmediate(r));
}

/** Faehrt alle Zeitgeber bis `ziel`, der Reihe nach, mit Uhr. */
async function laufeBis(ziel) {
  for (;;) {
    const faellig = zeitgeber.filter((z) => z.wann <= ziel).sort((a, b) => a.wann - b.wann || a.id - b.id)[0];
    if (!faellig) break;
    zeitgeber = zeitgeber.filter((z) => z !== faellig);
    jetzt = Math.max(jetzt, faellig.wann);
    faellig.fn();
    await ruhe();
  }
  jetzt = Math.max(jetzt, ziel);
  await ruhe();
}

let fallNr = 0;
async function neuerFall() {
  fallNr += 1;
  jetzt = START;
  zeitgeber = [];
  posts = [];
  warnungen = [];
  hoerer = new Map();
  zufall = 0;
  antwort = () => ({ status: 200 });
  return import(`./stream-report.mjs?fall=${fallNr}`);
}

const adresse = (n) => `${TOR}/a/${SCHLUESSEL}/beneos_bm_0001/4k/scenes/f${fallNr}-${n}.webp`;
const urlsIn = (liste) => liste.flatMap((p) => p.body.entries.map((e) => e.url));
const minuteVon = (t) => new EchtesDate(t).toISOString().slice(0, 16);

/* ------------------------------------------------------------- Werkzeuge */

let rot = 0;
let gruen = 0;
function gleich(name, ist, soll) {
  const a = JSON.stringify(ist), b = JSON.stringify(soll);
  if (a === b) { gruen++; console.log(`  ok   ${name}`); }
  else { rot++; console.log(`  ROT  ${name}\n       soll ${b}\n       ist  ${a}`); }
}
function kleinsterAbstand(liste) {
  let k = Infinity;
  for (let i = 1; i < liste.length; i += 1) k = Math.min(k, liste[i].zeit - liste[i - 1].zeit);
  return k;
}

/* ------------------------------------------------------------- die Faelle */

/*
 * Der Schwall dauert LAENGER als ein Fenster. Gemessen am 02.12.2026 gegen den
 * alten Melder: 20 Meldungen innerhalb von 3 s gingen dort in EINEM POST, denn
 * alle lagen vor dem ersten Zeitgeber. Mehrere POSTs je Sekunde entstanden
 * erst, wenn nach dem ersten Versand weitere Meldungen kamen; jede brachte
 * ihren eigenen Zeitgeber mit, 150 ms nach dem vorigen.
 */
console.log("\nSchwall: 40 Meldungen in 6 s");
{
  const m = await neuerFall();
  for (let i = 0; i < 40; i += 1) {
    jetzt = START + i * 150;
    m.reportFailure({ reason: "http-404", url: adresse(i) });
    await laufeBis(jetzt);
  }
  await laufeBis(START + 30000);
  gleich("Schwall: zwischen zwei POSTs liegen mindestens 3 s", kleinsterAbstand(posts) >= 3000, true);
  gleich("Schwall: alle 40 Meldungen kommen an", urlsIn(posts).length === 40 && new Set(urlsIn(posts)).size, 40);
}

console.log("\nDer Zufallsversatz auf den ersten Zeitgeber");
{
  const m = await neuerFall();
  zufall = 0;
  m.reportFailure({ reason: "http-404", url: adresse(1) });
  await laufeBis(START + 10000);
  const ohne = posts[0] ? posts[0].zeit - START : null;
  const m2 = await neuerFall();
  zufall = 0.5;
  m2.reportFailure({ reason: "http-404", url: adresse(1) });
  await laufeBis(START + 10000);
  const mit = posts[0] ? posts[0].zeit - START : null;
  gleich("Zufall 0: der erste POST nach 3 s", ohne, 3000);
  gleich("Zufall 0,5: der erste POST 500 ms spaeter", mit, 3500);
}

console.log("\n60 Meldungen auf einmal: der Deckel des Tores");
{
  const m = await neuerFall();
  for (let i = 0; i < 60; i += 1) m.reportFailure({ reason: "http-404", url: adresse(i) });
  await laufeBis(START + 3 * 60000);
  gleich("60: kein Stapel ueber 50 Eintraegen", Math.max(0, ...posts.map((p) => p.body.entries.length)) <= 50, true);
  gleich("60: je Minute hoechstens 50 Eintraege",
    Object.values(posts.reduce((s, p) => ({ ...s, [minuteVon(p.zeit)]: (s[minuteVon(p.zeit)] || 0) + p.body.entries.length }), {}))
      .every((n) => n <= 50), true);
  gleich("60: alle 60 kommen an", new Set(urlsIn(posts)).size, 60);
}

console.log("\nDas Tor antwortet 503: erneut senden");
{
  const m = await neuerFall();
  antwort = (_p, n) => ({ status: n === 1 ? 503 : 200 });
  m.reportFailure({ reason: "http-404", url: adresse(1) });
  m.reportFailure({ reason: "http-404", url: adresse(2) });
  await laufeBis(START + 60000);
  gleich("503: die Eintraege kommen im naechsten POST wieder", posts[1] ? urlsIn([posts[1]]).sort() : null, [adresse(1), adresse(2)].map((u) => m.ohneSchluessel(u)).sort());
  gleich("503: der zweite Versuch kommt 6 s nach dem ersten", posts.length >= 2 ? posts[1].zeit - posts[0].zeit : null, 6000);
  gleich("503 einmal: danach kein weiterer POST", posts.length, 2);
}

console.log("\nDas Tor antwortet immer 503: drei Versuche, dann verwerfen");
{
  const m = await neuerFall();
  antwort = () => ({ status: 503 });
  m.reportFailure({ reason: "http-404", url: adresse(1) });
  await laufeBis(START + 5 * 60000);
  gleich("immer 503: ein Erstversuch und drei Wiederholungen", posts.length, 4);
  gleich("immer 503: die Wiederholungen nach 6, 12 und 24 s",
    posts.slice(1).map((p, i) => p.zeit - posts[i].zeit), [6000, 12000, 24000]);
  gleich("immer 503: genau eine Warnung", warnungen.length, 1);
  gleich("immer 503: die Warnung nennt weder Adresse noch Schluessel",
    warnungen.some((w) => w.includes(SCHLUESSEL) || w.includes("/a/") || w.includes(TOR)), false);
  antwort = () => ({ status: 200 });
  m.reportFailure({ reason: "http-404", url: adresse(2) });
  await laufeBis(jetzt + 60000);
  gleich("immer 503: eine spaetere Meldung geht wieder normal raus", urlsIn(posts.slice(4)), [m.ohneSchluessel(adresse(2))]);
}

console.log("\nDer Zufallsversatz auch auf die Wiederholung");
{
  const m = await neuerFall();
  antwort = (_p, n) => ({ status: n === 1 ? 503 : 200 });
  // Der erste Zeitgeber ist mit Zufall 0 schon geplant (3 s); der Zufall
  // wirkt danach nur noch auf die Wiederholung.
  m.reportFailure({ reason: "http-404", url: adresse(1) });
  zufall = 0.5;
  await laufeBis(START + 60000);
  gleich("503 mit Zufall 0,5: der zweite Versuch kommt 6,5 s nach dem ersten",
    posts.length >= 2 ? posts[1].zeit - posts[0].zeit : null, 6500);
}

console.log("\nEin Wurf im Abruf wird wie 503 behandelt");
{
  const m = await neuerFall();
  antwort = (_p, n) => (n === 1 ? { wurf: true } : { status: 200 });
  m.reportFailure({ reason: "http-404", url: adresse(1) });
  await laufeBis(START + 60000);
  gleich("Wurf: die Meldung kommt im zweiten POST", posts[1] ? urlsIn([posts[1]]) : null, [m.ohneSchluessel(adresse(1))]);
}

console.log("\nDas Tor antwortet 400: nicht wiederholen");
{
  const m = await neuerFall();
  antwort = () => ({ status: 400 });
  m.reportFailure({ reason: "http-404", url: adresse(1) });
  await laufeBis(START + 5 * 60000);
  gleich("400: genau ein POST", posts.length, 1);
}

console.log("\nEin Zeitgeber feuert, waehrend ein POST laeuft");
{
  const m = await neuerFall();
  let freigeben = null;
  antwort = (_p, n) => (n === 1 ? new Promise((r) => { freigeben = () => r({ status: 200 }); }) : { status: 200 });
  m.reportFailure({ reason: "http-404", url: adresse(1) });
  await laufeBis(START + 3000);
  gleich("Vorbedingung: der erste POST laeuft", posts.length, 1);
  jetzt = START + 3500;
  m.reportFailure({ reason: "http-404", url: adresse(2) });
  await laufeBis(START + 8000);
  if (freigeben) freigeben();
  await ruhe();
  await laufeBis(START + 60000);
  gleich("laufender POST: die zweite Meldung geht ohne weitere Meldung raus",
    urlsIn(posts).includes(m.ohneSchluessel(adresse(2))), true);
}

console.log("\nBeim Entladen der Seite");
{
  const m = await neuerFall();
  for (let i = 0; i < 3; i += 1) m.reportFailure({ reason: "http-404", url: adresse(i) });
  const h = hoerer.get("pagehide");
  if (h) h();
  await ruhe();
  gleich("pagehide: sofort genau ein POST", posts.length, 1);
  gleich("pagehide: mit keepalive", posts[0] ? posts[0].keepalive : null, true);
  gleich("pagehide: alle drei Eintraege", posts[0] ? posts[0].body.entries.length : null, 3);
  // Ohne Folgemeldung plant niemand nach. Erst eine neue Meldung zeigt, ob die
  // drei noch in der Schlange liegen.
  m.reportFailure({ reason: "http-404", url: adresse(9) });
  await laufeBis(START + 60000);
  gleich("pagehide: der naechste POST traegt nur die neue Meldung",
    posts[1] ? urlsIn([posts[1]]) : null, [m.ohneSchluessel(adresse(9))]);
}

console.log("\nBeim Entladen, waehrend ein POST laeuft");
{
  const m = await neuerFall();
  antwort = (_p, n) => (n === 1 ? new Promise(() => {}) : { status: 200 });
  m.reportFailure({ reason: "http-404", url: adresse(1) });
  await laufeBis(START + 3000);
  m.reportFailure({ reason: "http-404", url: adresse(2) });
  const h = hoerer.get("pagehide");
  if (h) h();
  await ruhe();
  gleich("pagehide waehrend eines POST: nur die Meldung, die nicht unterwegs ist",
    posts[1] ? urlsIn([posts[1]]) : null, [m.ohneSchluessel(adresse(2))]);
}

console.log("\nEntdopplung");
{
  const m = await neuerFall();
  m.reportFailure({ reason: "http-404", url: adresse(1) });
  m.reportFailure({ reason: "http-404", url: adresse(1) });
  m.reportFailure({ reason: "http-500", url: adresse(1) });
  await laufeBis(START + 60000);
  gleich("dieselbe Adresse mit demselben Grund zaehlt einmal, ein anderer Grund extra", urlsIn(posts).length, 2);
}

console.log("\nDer Deckel der Schlange");
{
  const m = await neuerFall();
  antwort = () => ({ status: 400 });
  // 201 Meldungen, bevor der erste Zeitgeber feuert: 200 passen hinein.
  for (let i = 0; i < 201; i += 1) m.reportFailure({ reason: "http-404", url: adresse(i) });
  gleich("Deckel: 200 Meldungen gezaehlt, die 201. nicht", m.reportedSoFar(), 200);
  await laufeBis(START + 10 * 60000);
  antwort = () => ({ status: 200 });
  const vorher = posts.length;
  m.reportFailure({ reason: "http-404", url: adresse(200) });
  await laufeBis(jetzt + 60000);
  gleich("Deckel: die abgewiesene Meldung findet spaeter doch Platz",
    urlsIn(posts.slice(vorher)), [m.ohneSchluessel(adresse(200))]);
}

console.log("\nOhne Verbindung wird nicht gemeldet");
{
  const m = await neuerFall();
  const { noteResult, isOffline } = await import("./stream-online.mjs");
  globalThis.navigator.onLine = false;
  noteResult(false, "pruefsatz");
  gleich("Vorbedingung: offline", isOffline(), true);
  m.reportFailure({ reason: "http-404", url: adresse(1) });
  await laufeBis(START + 30000);
  gleich("offline: kein POST an /report", posts.length, 0);
  // Zurueck ist der Zustand nur ueber die Probe von stream-online; die fragt
  // ueber die Attrappe von fetch und bekommt 200.
  globalThis.navigator.onLine = true;
  const { ersteProbe } = await import("./stream-online.mjs");
  await ersteProbe();
  gleich("Vorbedingung: wieder online", isOffline(), false);
  await laufeBis(jetzt + 30000);
  gleich("offline, dann online: die Meldung geht ohne Folgemeldung raus",
    urlsIn(posts), [m.ohneSchluessel(adresse(1))]);
}

/* ------------------------------------------------ stre-T-1380: accepted */

const ohneAdresse = (w) => !w.includes(SCHLUESSEL) && !w.includes("/a/") && !w.includes(TOR);
const meldeViele = (m, n, ab = 0) => {
  for (let i = ab; i < ab + n; i += 1) m.reportFailure({ reason: "http-404", url: adresse(i) });
};
const stapelAlles = (post) => ({ status: 200, body: { stored: true, accepted: post.body.entries.length } });

console.log("\nDer Topf nimmt 20 von 50: der Rest in der naechsten Minute");
{
  const m = await neuerFall();
  antwort = (post, n) => (n === 1 ? { status: 200, body: { stored: true, accepted: 20 } } : stapelAlles(post));
  meldeViele(m, 50);
  await laufeBis(START + 30000);
  gleich("20 von 50: kein zweiter POST innerhalb der Minute", posts.length, 1);
  await laufeBis(START + 3 * 60000);
  gleich("20 von 50: der zweite POST liegt in der naechsten Minute",
    posts[1] ? minuteVon(posts[1].zeit) : null, minuteVon(START + 60000));
  gleich("20 von 50: er traegt die 30 uebrigen in der Reihenfolge",
    posts[1] ? urlsIn([posts[1]]) : null, urlsIn([posts[0]]).slice(20));
  gleich("20 von 50: danach kein weiterer POST", posts.length, 2);
  gleich("20 von 50: keine Warnung", warnungen.length, 0);
}

console.log("\nZwei Minuten voll, dann Platz");
{
  const m = await neuerFall();
  antwort = (post, n) => (n <= 2 ? { status: 200, body: { stored: true, accepted: 0 } } : stapelAlles(post));
  meldeViele(m, 3);
  await laufeBis(START + 10 * 60000);
  gleich("zweimal accepted 0: drei POSTs in drei Minuten",
    new Set(posts.map((p) => minuteVon(p.zeit))).size === posts.length && posts.length, 3);
  gleich("zweimal accepted 0: der dritte traegt alle drei",
    posts[2] ? posts[2].body.entries.length : null, 3);
}

console.log("\nDer Topf bleibt voll: nach fuenf Minuten verwerfen");
{
  const m = await neuerFall();
  antwort = () => ({ status: 200, body: { stored: true, accepted: 0 } });
  meldeViele(m, 3);
  await laufeBis(START + 30 * 60000);
  gleich("voll: fuenf Versuche, dann Ruhe", posts.length, 5);
  gleich("voll: je Minute ein Versuch", new Set(posts.map((p) => minuteVon(p.zeit))).size, 5);
  gleich("voll: genau eine Warnung mit der Zahl",
    warnungen.length === 1 && warnungen[0].includes("3 failure report(s)"), true);
  gleich("voll: die Warnung nennt weder Adresse noch Schluessel", warnungen.every(ohneAdresse), true);
  antwort = stapelAlles;
  meldeViele(m, 1, 9);
  await laufeBis(jetzt + 2 * 60000);
  gleich("voll: eine spaetere Meldung geht wieder raus", urlsIn(posts.slice(5)), [m.ohneSchluessel(adresse(9))]);
}

console.log("\nVoller Topf: wer spaeter dazukommt, faellt nicht mit");
{
  const m = await neuerFall();
  antwort = (post, n) => (n <= 5 ? { status: 200, body: { stored: true, accepted: 0 } } : stapelAlles(post));
  meldeViele(m, 3);
  await laufeBis(START + 200000);
  meldeViele(m, 47, 10);
  await laufeBis(START + 10 * 60000);
  gleich("spaeter dazu: die Warnung nennt nur die 3", warnungen.length === 1 && warnungen[0].includes("3 failure report(s)"), true);
  gleich("spaeter dazu: die 47 kommen an",
    posts[5] ? urlsIn(posts.slice(5)).length : null, 47);
}

console.log("\nVoller Topf, dann 503: der Zaehler beginnt neu");
{
  const m = await neuerFall();
  antwort = (post, n) => {
    if (n <= 4 || n === 9) return { status: 200, body: { stored: true, accepted: 0 } };
    return n <= 8 ? { status: 503 } : stapelAlles(post);
  };
  meldeViele(m, 60);
  await laufeBis(START + 20 * 60000);
  gleich("nach 503: die letzten 10 kommen an", posts[9] ? urlsIn(posts.slice(9)).length : null, 10);
}

console.log("\nStreuung am Minutenbeginn und Zeitgrenze");
{
  const m = await neuerFall();
  zufall = 0.5;
  antwort = (post, n) => (n === 1 ? { status: 200, body: { stored: true, accepted: 0 } } : stapelAlles(post));
  meldeViele(m, 1);
  await laufeBis(START + 3 * 60000);
  gleich("voller Topf mit Zufall 0,5: der zweite POST 10 s nach Minutenbeginn",
    posts[1] ? posts[1].zeit % 60000 : null, 10000);
  gleich("jeder POST traegt eine Zeitgrenze", posts.length === 2 && posts.every((p) => p.begrenzt), true);
}

console.log("\nDas Tor ohne Speicher: stored false");
{
  const m = await neuerFall();
  antwort = () => ({ status: 200, body: { stored: false, reason: "no-report-store", accepted: 0 } });
  meldeViele(m, 2);
  await laufeBis(START + 30 * 60000);
  gleich("stored false: genau ein POST", posts.length, 1);
  gleich("stored false: genau eine Warnung mit der Zahl",
    warnungen.length === 1 && warnungen[0].includes("2 failure report(s)"), true);
  gleich("stored false: die Warnung nennt weder Adresse noch Schluessel", warnungen.every(ohneAdresse), true);
}

console.log("\nAntwort ohne brauchbares accepted: wie bisher");
for (const [name, r] of [
  ["ohne accepted", { body: { stored: true } }],
  ["Koerper unlesbar", { unlesbar: true }],
  ["accepted negativ", { body: { stored: true, accepted: -1 } }],
  ["accepted groesser als der Stapel", { body: { stored: true, accepted: 4 } }],
  ["accepted keine ganze Zahl", { body: { stored: true, accepted: 1.5 } }],
  ["accepted als Text", { body: { stored: true, accepted: "1" } }],
  ["Koerper null", { body: null }],
]) {
  const m = await neuerFall();
  antwort = () => ({ status: 200, ...r });
  meldeViele(m, 3);
  await laufeBis(START + 10 * 60000);
  meldeViele(m, 1, 9);
  await laufeBis(jetzt + 60000);
  gleich(`${name}: der Stapel gilt als zugestellt`,
    posts.map((p) => p.body.entries.length), [3, 1]);
}

console.log("\nZwei Melder derselben Welt, zusammen ueber 50");
{
  const a = await neuerFall();
  const b = await import(`./stream-report.mjs?fall=${fallNr}b`);
  const toepfe = new Map();
  antwort = (post) => {
    const minute = minuteVon(post.zeit);
    const topf = toepfe.get(minute) || [];
    const frei = 50 - topf.length;
    const rein = post.body.entries.slice(0, frei);
    toepfe.set(minute, [...topf, ...rein]);
    return { status: 200, body: { stored: true, accepted: rein.length } };
  };
  meldeViele(a, 40, 0);
  meldeViele(b, 40, 100);
  await laufeBis(START + 10 * 60000);
  const gespeichert = [...toepfe.values()].flat().map((e) => e.url);
  gleich("zwei Melder: 80 Meldungen gespeichert", gespeichert.length, 80);
  gleich("zwei Melder: keine doppelt", new Set(gespeichert).size, 80);
}

console.warn = echteWarnung;
console.log(`\n${gruen} gruen, ${rot} rot`);
process.exit(rot ? 1 : 0);
