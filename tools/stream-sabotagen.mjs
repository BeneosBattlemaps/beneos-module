/**
 * stream-sabotagen.mjs - werden die Stream-Pruefsaetze rot, wenn der Code an
 * ihrer Stelle falsch ist? Und waren die alten Saetze dort blind?
 * Seit 14.11.2026, stre-T-017.
 *
 * WARUM ES DIESEN LAEUFER GIBT. Ein gruener Pruefsatz sagt nur, dass seine
 * Proben heute stimmen. Ob er eine kaputte Stelle BEMERKT, zeigt erst eine
 * Sabotage: eine einzige Textersetzung im Modulcode, danach muss genau die
 * benannte Probe rot sein. Die Lehre aus stre-T-016 (Worker, Commit 91d8701):
 * eine Probe gilt erst als bewacht, wenn eine Sabotage sie als ZIEL nennt und
 * rot macht; nebenbei rot zaehlt nicht, denn niemand hat dann geprueft, ob sie
 * aus dem richtigen Grund rot wird.
 *
 * DER ALTE SATZ ALS ZEUGE. Mit `--alt` faehrt der Laeufer zusaetzlich den
 * Stand des Satzes vor dem Umbau (Basis 75555bb) gegen jede Sabotage, die als
 * `luecke` markiert ist. Bleibt der alte Satz dort gruen, ist die Luecke
 * belegt, die der Umbau schliesst. Wird er rot, war es keine Luecke, und das
 * ist ein Befund gegen diese Markierung. `--alt` ist der Beleg fuer stre-T-017
 * und an diese Basis gebunden: aendert sich stream-fetch.mjs oder
 * stream-bilder.mjs spaeter weiter, ist die Altkopie ein Mischstand. Der Lauf
 * ohne `--alt` bleibt das dauerhafte Werkzeug.
 *
 * SEIT stre-T-108 (15.11.2026) ACHT SAETZE. Dazu kamen `weiche` (die
 * Auslieferungsweiche samt Vorabsonde des Installers) und `blatt`
 * (`scripts/loot/item-sheet-extender.test.mjs`, Hakenname und Riegel am
 * Gegenstandsblatt). Beide lasen bis dahin Quelltext. Ihre Pruefdateien und
 * die Moduldateien, die sie fahren, sind seit 75555bb unveraendert, also gilt
 * `--alt` auch fuer sie an derselben Basis. Ausnahme seit stre-T-112:
 * `item-sheet-extender.mjs` traegt am `_inject`-Ruf ein `.catch`. Die
 * Altkopie faehrt den alten Satz `blatt` also gegen den neuen Stand dieser
 * Datei; die Sabotagen am `.catch` haben in der Basis keinen Anker.
 *
 * SEIT stre-T-113 NEUN SAETZE. `bonustab`
 * (`scripts/loot/actor-set-bonus-tab.test.mjs`) bewacht das `.catch` am
 * `_inject`-Ruf des Akteursblattes. Den Satz gab es an der Basis nicht; mit
 * `--alt` laesst die Altkopie ihn aus (`mitBasis`).
 *
 * SEIT stre-T-102 ELF SAETZE. Dazu kamen `heilung`, die Praefix-Heilung in
 * `beneos-asset-path-repair.js`, und `leinwand`, die Toradresse beim
 * Vorbereiten samt Gegenrichtung und den Lesern in `stream-online.mjs`. Beide
 * gibt es an der Basis nicht, und `--alt` laesst sie ueber `mitBasis` aus.
 * Jede der 166 Proben von `leinwand` ist Ziel einer Sabotage, auch die des
 * Schreibnetzes samt eingebetteter Listen (Kalt-Review 16.11.2026, zwei
 * Leser); Eigenproben braucht der Satz keine.
 *
 * ZWOELF SAETZE seit dem zweiten Kaltleser zu stre-T-102. `basis`
 * (`erlaubteBasis`, OP-PRJ-176) lief bis dahin nur in `--alle-saetze` und
 * damit ohne Beleg, dass eine Probe rot werden kann. Seit dem Pfadriegel
 * traegt er eine Entscheidung, die der Schreibweg braucht.
 *
 * DREIZEHN SAETZE seit dem Nebenbefund zu stre-T-102. `umschalter` haelt
 * `isAbsoluteRef` fest: die schluesselfreie Form `beneos://` gilt als absolut,
 * der Umschalter probt sie nicht und verwirft sie beim Laden des Speichers.
 * Dazu der Asset-Waechter (`isBeneosPath`, `headCheck`, `scanSceneSilent`):
 * bei Modus aus meldete er jede schluesselfreie Karte als fehlend.
 *
 * VIERZEHN SAETZE seit dem Betreiberentscheid "Weiter laden" vom 16.11.2026.
 * `einbau` laedt `beneos-stream.mjs` in der Attrappe und haelt fest, dass
 * Leinwand, Schreibnetz und Konsolenmaske bei Modus aus mit Schluessel
 * eingebaut sind und der fetch-Ersatz nicht. Leinwand und Schreibseite haengen
 * seitdem am Schluessel statt an `streamEnabled()`; die Anker der Sabotagen
 * dazu folgen dem.
 *
 * FUENFZEHN SAETZE seit stre-T-119. `klang` haelt fest, dass ein
 * Playlist-Klang mit `beneos://`-Quelle nach einem Schluesselwechsel neu
 * aufgebaut wird, ein Klang ohne Streamadresse und ein laufender Klang aber
 * nicht. Den Satz gibt es an der Basis nicht, `--alt` laesst ihn ueber
 * `mitBasis` aus. Dazu wurde die Probe "das Neuvorbereiten haengt" in
 * `einbau` auf die Wirkung umgestellt: der zweite `updateSetting`-Haken hatte
 * sie gegen die Sabotage blind gemacht.
 *
 * SECHZEHN SAETZE seit stre-T-113, Stellen 2 und 3. `hakenfehler` faehrt den
 * ready-Behandler in `beneos-stream.mjs`, den canvasReady-Behandler und den
 * Abspielwunsch in `stream-canvas.mjs` mit gestellten Wuerfen und haelt fest,
 * dass jeder Fehler genau einmal als Warnung ankommt und keiner unbehandelt
 * bleibt. Den Satz gibt es an der Basis nicht, `--alt` laesst ihn aus.
 *
 * SIEBZEHN SAETZE seit stre-T-116 mit dem Satz `html`.
 *
 * ACHTZEHN SAETZE seit stre-T-115. `rueckfall` haelt fest, dass die
 * Release-Liste bei jedem Fehlschlag des Stream-Katalogs aus der Cloud kommt,
 * mit Langform, installierbar und ohne Freischalt-Hinweis, dass ein Hinweis
 * ohne Icon erscheint und dass eine Abweisung des Tors beim Manifest einen
 * lokalisierten Text wirft. Dafuer kopiert die Wegwerfkopie jetzt auch
 * `templates`. Den Satz gibt es an der Basis nicht, `--alt` laesst ihn aus.
 *
 * NEUNZEHN SAETZE seit stre-T-128. `fremdflaggen` haelt fest, dass Werte unter
 * dem Flag eines fremden Moduls die Toradresse behalten, und bewacht den
 * einmaligen Ruecklauf je Welt. Auch ihn gibt es an der Basis nicht.
 *
 * ZWANZIG SAETZE seit stre-T-122. `flaggen` haelt fest, dass die eigenen
 * Flags mit Adresse (Kachel `stream`, Szene `creatureInstaller`) im Netz und
 * im einmaligen Lauf je Welt schluesselfrei werden, fremde Flags nicht, und
 * dass die Kreaturenlade keine gestreamte Adresse als Bild waehlt.
 *
 * EINUNDZWANZIG SAETZE seit stre-T-134. `export` haelt fest, dass kein
 * Export (toCompendium, exportToJSON, Abenteuer) den Schluessel traegt und
 * dass die Spielleitung beim Hereinkommen fremde Flags auf die Toradresse
 * zurueckheilt. Den Satz gibt es an der Basis nicht.
 *
 * ZWEIUNDZWANZIG SAETZE seit stre-T-120. `kaufknopf` haelt fest, dass der
 * Kaufknopf nur bei shop_url_kind "bundle" "Buy bundle" heisst, dass beide
 * Karten den Kauflink ueber kaufKnopf bilden, dass die Vorlage die Schluessel
 * woertlich hinter einer Weiche nennt und dass alle Sprachen sie tragen. Den
 * Satz gibt es an der Basis nicht.
 *
 * DREIUNDZWANZIG SAETZE seit stre-T-137. `zusage` haelt fest, dass das Modul
 * eine Offline-Karte per POST zusagt, nicht per GET, an die Kartenadresse ohne
 * /release, und dass Kontingent, kein Netz und Freigabe sich nicht aendern.
 * Seit stre-T-145 haelt er ausserdem fest, dass ohne Speicher nichts zugesagt
 * wird und eine Zusage, deren Holen am Speicher scheitert, beim Tor
 * zurueckgegeben wird. Seit stre-T-146 haelt er fest, dass das Heilen nur
 * Karten zaehlt, deren Dateien wirklich liegen, und dass die Heilmeldung ohne
 * Datei keinen Erfolg nennt. Den Satz gibt es an der Basis nicht.
 *
 * Seit tick-T-050 dazu `anmeldecode` (`scripts/cloud-login-code.test.mjs`):
 * die Code-Anmeldung meldet otpv=3, fragt bei new_account erst beim Pruefen
 * und schickt denselben Code mit confirmCreate an dieselbe Kennung, send_failed
 * hat eine eigene Meldung in jeder Sprache. An der Basis gibt es ihn nicht.
 *
 * VIERUNDZWANZIG SAETZE seit stre-T-135. `kennung` haelt fest, dass die
 * Anmeldung bei einer gesperrten Weltkennung genau einmal neu wuerfelt und
 * eine saubere `foundry_id` aus der Antwort uebernimmt. Auch ihn gibt es an
 * der Basis nicht.
 *
 * SIEBENUNDZWANZIG SAETZE seit stre-T-015. `riegel` (TC-271) haelt den
 * Nachzugsriegel fest, `sperre` (TC-274) die Offline-Sperre und
 * `platzhalter` (TC-301) die schluesselfreie Form `beneos://`. Ihre
 * Sabotagen standen bis dahin nur als Erzaehlung im Wiki. Alle drei Saetze
 * gibt es schon an der Basis, `--alt` faehrt ihren Grundlauf also mit; das
 * kostet rund 14 s mehr, weil `riegel` je Lauf sechsmal 1,5 s echt wartet.
 * Kein Eintrag traegt `luecke`: T-015 belegt keine Luecke eines Umbaus,
 * sondern die fehlende Wiederholbarkeit.
 *
 * Seit stre-T-157 dazu `doppelwache` (`tools/haken/vorhaken.test.mjs`): der
 * Vorhaken laesst die Doppelnamen- und die Globalenwache gegen den Index
 * laufen, und ein Parserfehler zaehlt nicht als Doppelname (stre-T-158). Der
 * Satz faehrt den Haken gegen einen eigenen Index ueber dem Repositorium
 * dieses Arbeitsbaums (`VORHAKEN_GIT_DIR`) und hat eine eigene Zeitgrenze.
 * An der Basis gibt es ihn nicht. Er laeuft nur auf Zuruf
 * (`--satz doppelwache`), nicht im vollen Lauf; Grund bei `NUR_AUF_ZURUF`.
 *
 * Seit stre-T-165/T-166 dazu `hinweis` (`scripts/stream/stream-hinweis.test.mjs`):
 * je Sitzung und Grund eine Meldung, das Kartenschild mit Link, die
 * Anschlussstellen in Fetch, Szenen- und Klangwache und die neuen Sprachwerte
 * in allen Sprachdateien. An der Basis gibt es ihn nicht.
 *
 * Seit stre-T-172 dazu `klangwache` (`scripts/stream/stream-klangwache.test.mjs`):
 * ein online gescheiterter Torklang meldet "nicht im Zugang" nur, wenn das
 * Tor auf eine HEAD-Nachfrage den denied-Kopf schickt; je Adresse einmal, mit
 * eigener Zeitgrenze, ohne den Klang aufzuhalten. An der Basis gibt es ihn nicht.
 *
 * Seit stre-T-081 dazu `vorrat` (`scripts/stream/stream-vorrat.test.mjs`): der
 * Abgleich gehaltener Dateien vergleicht im Raum der Vorratsschluessel, ein
 * eigener Schluessel ohne Toradresse laesst sich loesen, ein fremder Ursprung
 * nicht, und eine geteilte Kennung findet ihren Traeger. An der Basis gibt es
 * ihn nicht.
 *
 * Seit stre-T-173 dazu `traeger` (`scripts/stream/stream-traeger.test.mjs`):
 * nach der Abweisung einer `/s/`-Adresse nimmt der Rueckweg den naechsten
 * Traeger, `offlineHalten` holt die Datei ueber ihn, und mit einem einzigen
 * Traeger bleibt alles wie vorher. An der Basis gibt es ihn nicht.
 *
 * Seit stre-T-174 dazu `pruefsumme` (`scripts/stream/stream-pruefsumme.test.mjs`):
 * der Gemeinschaftsvorrat schreibt die Pruefsumme mit, ein Eintrag mit
 * Pruefsumme deckt bei AN genau seine Datei, die Namensregel bleibt nur fuer
 * Alteintraege, und bei AUS bleibt alles wie vorher. An der Basis gibt es ihn
 * nicht.
 *
 * Seit stre-T-175 dazu `offline-geteilt`
 * (`scripts/stream/stream-offline-geteilt.test.mjs`): bei AN ohne Manifest
 * findet der Lesepfad eine gehaltene geteilte Datei ueber die Pruefsumme im
 * Gemeinschaftsvorrat, das Manifest hat Vorrang, Schreiber bleiben ohne
 * Rueckfall, und bei AUS bleibt alles wie vorher. An der Basis gibt es ihn
 * nicht.
 *
 * Seit stre-T-839 dazu `offline-kreatur`
 * (`scripts/stream/stream-offline-kreatur.test.mjs`): wer eine Karte offline
 * haelt, bekommt die Kreaturen ihrer Szenen mit, beide Ansichten und das Bild
 * im Ring, ein oertliches Token-Bild nicht. Bytes je Datei, spaeter gesetzte
 * Kreaturen per Nachziehen, Freigabe erst mit der letzten Karte, und die
 * Szenenwache bleibt ohne Token. An der Basis gibt es ihn nicht.
 *
 * Seit stre-T-028 dazu `vorpush` (`tools/haken/vorpush.test.mjs`): der
 * Push-Riegel auf stream-beta laesst einen Push ohne Versionssprung durch und
 * sperrt einen, der ausliefern wuerde, ohne dass Version, Tag und Adressen in
 * module.json zusammenpassen. Der Satz pusht in Wegwerfdepots wirklich und
 * gehoert zu den langsamen. An der Basis gibt es ihn nicht.
 *
 * Seit stre-T-047 dazu `betreffkennung` (`tools/haken/commit-msg.test.mjs`):
 * der Kennungsriegel sperrt auf dem Stand von stream-beta jeden Commit ohne
 * gueltige Kennung in der Klammer des Betreffs, mit Notweg, und laesst main
 * und Merges durch. Der Satz committet in Wegwerfdepots wirklich. Der Name
 * `kennung` ist an cloud-login-kennung vergeben. An der Basis gibt es ihn nicht.
 *
 * Ebenfalls seit stre-T-028 `betazip` (`tools/pruefe-beta-zip.test.mjs`): das
 * Messwerkzeug fuer das Tag-ZIP der Beta meldet jede Abweichung zwischen
 * Manifest, Tag-ZIP und der module.json darin. Ohne Netz, mit einer Attrappe
 * fuer fetch. An der Basis gibt es ihn nicht.
 *
 * Seit stre-T-494 dazu `anmeldung` (`scripts/cloud-v2/anmelde-anfrage.test.mjs`):
 * die Code-Anmeldung schickt E-Mail, Code, Weltkennung, otpv, confirmCreate
 * und `faehig` als POST-Rumpf und nichts davon in der Adresse, und es gibt
 * keinen Passwortweg an foundry-login.php mehr. An der Basis gibt es ihn nicht.
 *
 * Seit stre-T-230 dazu `schluesselsperre`
 * (`scripts/stream/stream-schluesselsperre.test.mjs`): antwortet
 * get_stream_key mit 409, reicht ensureStreamKey den Servertext genau einmal
 * an clearStaleEntitlement weiter, behaelt Schluessel und Kennung und fragt
 * nicht ein zweites Mal; 200 und andere Status bleiben wie bisher. Traegt die
 * 409 reason "busy" (clou-T-531), bleibt es bei einer Konsolenzeile mit dem
 * Servertext; "withheld", kein reason und ein unbekannter Wert fuehren wie
 * bisher zum neuen Anmelden. An der Basis gibt es ihn nicht.
 *
 * Seit stre-T-124 Teil M dazu `zeichen`
 * (`scripts/stream/stream-zeichen.test.mjs`): mit Sitzungszeichen steht der
 * Schluessel in keiner Adresse, die Browser oder Netz sehen; ohne Antwort von
 * /zeichen bleibt der Schluessel ohne Absturz; eine Abweisung holt einmal mit
 * Schluessel; das Schreibnetz haelt jedes Zeichen von der Platte; Spieler
 * holen ein eigenes Zeichen; fremde Flags bleiben in Schluesselform; erneuert
 * wird ab der halben Restlaufzeit. An der Basis gibt es ihn nicht.
 *
 * Alles laeuft in Wegwerfkopien unter dem Temp-Verzeichnis. Kein Netz.
 *
 * Aufruf:   node tools/stream-sabotagen.mjs [--satz <name>] [--alt] [--zeig] [--zeitgrenze <ms>] [--grundgrenze <ms>]
 *           node tools/stream-sabotagen.mjs --alle-saetze
 * Rueckgabe 0 alles belegt, 1 ein Befund, 2 nicht pruefbar.
 * --grundgrenze gilt ohne --satz fuer den Grundlauf JEDES Satzes, auch fuer
 * Saetze mit hoeherem Tabellenwert; darum zusammen mit --satz setzen.
 * Ungueltiger oder fehlender Wert: Austritt 64.
 */

import { readFileSync, writeFileSync, mkdtempSync, cpSync, rmSync, readdirSync, existsSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { programmierordner } from "./lib/programmierordner.mjs";
import { fahreKind, einordnen, erklaere, maskiere, ZEITGRENZE_MS, grundGrenze, laufGrenze, markiere, raeume, nachlese, dauerZeile, toete } from "./lib/kindlauf.mjs";
import { ersetze } from "./lib/ersetze.mjs";

// Jede Ausgabe dieses Laeufers geht durch die Maske (stre-T-126). Proben- und
const WURZEL = join(dirname(fileURLToPath(import.meta.url)), "..");
const BASIS = "75555bb";

// DIE UMGEBUNG DES LAUFS (seit MO-126 erst im Hauptprogramm). Der Satz
// `tools/haken/sabotage-anker.test.mjs` importiert diese Datei fuer die
// Tabelle; beim Import darf weder console.log umgebogen noch git gestartet
// werden.
function laufumgebung() {
  // Zielnamen kommen aus stdout der Saetze und aus SABOTAGEN, und einige tragen
  // einen Attrappenschluessel woertlich. An der Ausgabe maskiert, nicht beim
  // Einlesen: sonst passten die Ziele nicht mehr auf die Probennamen.
  const rohLog = console.log;
  console.log = (...teile) => rohLog(...teile.map((t) => (typeof t === "string" ? maskiere(t) : t)));

  // Der Satz `doppelwache` faehrt den Vorhaken gegen einen eigenen Index und
  // braucht dafuer das Repositorium; die Wegwerfkopie traegt kein `.git`. Die
  // Kinder erben die Umgebung (execFile in `tools/lib/kindlauf.mjs`).
  try {
    process.env.VORHAKEN_GIT_DIR = execFileSync("git", ["-C", WURZEL, "rev-parse", "--absolute-git-dir"], { encoding: "utf8" }).trim();
  } catch {
    // Ohne Repositorium meldet der Satz selbst NICHT MESSBAR.
  }
  // Aus demselben Grund findet ein Satz in der Kopie den Programmierordner nicht
  // selbst (Hub, Nachbarklone; MO-101). Er wird hier aus dem Repositorium
  // bestimmt und vererbt, ausser er ist schon gesetzt.
  if (!process.env.BENEOS_PROGRAMMING) {
    const ordner = programmierordner(WURZEL);
    if (ordner) process.env.BENEOS_PROGRAMMING = ordner;
  }
}
// The limit of every run of a set comes from `grundGrenze` (base run) and
// `laufGrenze` (sabotage run) in `tools/lib/kindlauf.mjs`, together with the
// table of slow sets and why each one is slow (MO-099).

// Ein Satz liegt unter scripts/stream, ausser er steht in dieser Tabelle.
const SATZ_AUSSERHALB = {
  blatt: "scripts/loot/item-sheet-extender.test.mjs",
  bonustab: "scripts/loot/actor-set-bonus-tab.test.mjs",
  kaufknopf: "scripts/cloud-v2/cloud-kaufknopf.test.mjs",
  kennung: "scripts/cloud-login-kennung.test.mjs",
  anmeldung: "scripts/cloud-v2/anmelde-anfrage.test.mjs",
  anmeldecode: "scripts/cloud-login-code.test.mjs",
  kodexreiter: "scripts/codex2/codex-sheet-wiring.test.mjs",
  doppelwache: "tools/haken/vorhaken.test.mjs",
  vorpush: "tools/haken/vorpush.test.mjs",
  betazip: "tools/pruefe-beta-zip.test.mjs",
  betreffkennung: "tools/haken/commit-msg.test.mjs",
  wachen: "tools/haken/wachen.test.mjs",
  lesemenge: "tools/haken/lesemenge.test.mjs",
  // Unter scripts/stream, aber unter anderem Namen: der Satz heisst nach dem
  // Melder, die Datei nach dem Modul `stream-report.mjs` (stre-T-781).
  melder: "scripts/stream/stream-report.test.mjs",
  // Die Ankerpruefung des Vorhakens ueber beide Baenke (MO-126).
  ankerbank: "tools/haken/sabotage-anker.test.mjs",
  planen: "tools/regression-planen.test.mjs",
};
const SATZDATEI = (satz) => SATZ_AUSSERHALB[satz] ?? `scripts/stream/stream-${satz}.test.mjs`;

/*
 * DIE SABOTAGEN. Je Eintrag:
 *   satz    welcher Pruefsatz rot werden muss
 *   ziel    die Proben, die rot werden muessen (Name wie in der Ausgabe)
 *   luecke  true: der alte Satz (Basis) bleibt gegen diese Sabotage gruen
 *   ersetze [[datei, anker, ersatz, anzahl = 1, nr = 1], ...]
 * Der Anker muss genau `anzahl` mal in der Datei stehen, ersetzt wird die
 * Stelle `nr`. LF im Anker wird auf das Zeilenende der Datei umgesetzt.
 * Anker `null` legt die Datei mit dem Ersatz als Inhalt NEU an; sie darf im
 * Arbeitsbaum nicht liegen und wird nach dem Lauf wieder entfernt. So ist eine
 * Strukturprobe ueber einen Dateibestand bewachbar.
 */
const REPORT = "scripts/stream/stream-report.mjs";
const SETTINGS = "scripts/stream/stream-settings.mjs";
const FETCH = "scripts/stream/stream-fetch.mjs";
const OFFLINE = "scripts/stream/stream-offline.mjs";
const BILDER = "scripts/stream/stream-bilder.mjs";
const GEN = "tools/ersatzbilder.py";
// Die zwei Modulcodedateien, die stre-T-017 um Naehte erweitert (E2).
const NAEHTE = [FETCH, BILDER];
const basisText = {};
const POSEN = "scripts/stream/stream-posen.mjs";
const UTIL = "scripts/beneos_utility.js";
const MODUL = "scripts/beneos_module.js";
const SZENENUI = "scripts/stream/stream-scene-ui.mjs";
const WAECHTER = "scripts/beneos-asset-watcher.js";
const CLOUD = "scripts/beneos_cloud.js";
const KARTEN = "scripts/stream/stream-karten.mjs";
const MERKER = "scripts/stream/stream-merker.mjs";
const SHEET = "scripts/loot/item-sheet-extender.mjs";
const BONUSTAB = "scripts/loot/actor-set-bonus-tab.mjs";
const COMP = "scripts/codex2/item-companion.mjs";
const INSTALL = "scripts/stream/stream-install.mjs";
const NATIV = "scripts/cloud-v2/beneos-native-installer.mjs";
const REPARATUR = "scripts/beneos-asset-path-repair.js";
const LEINWAND = "scripts/stream/stream-leinwand.mjs";
const ONLINE = "scripts/stream/stream-online.mjs";
const EINSTIEG = "scripts/stream/beneos-stream.mjs";
const KLANG = "scripts/stream/stream-klang.mjs";
const ZEICHEN = "scripts/stream/stream-zeichen.mjs";
const HTML = "scripts/stream/stream-html.mjs";
const CANVAS = "scripts/stream/stream-canvas.mjs";
const FENSTER = "scripts/cloud-v2/cloud-window-v2.mjs";
const KAUF = "scripts/cloud-v2/cloud-kaufknopf.mjs";
const VORLAGE = "templates/cloud-v2/parts/results-pane.hbs";
const FREMD = "scripts/stream/stream-fremdflaggen.mjs";
const FLAGG = "scripts/stream/stream-flaggen.mjs";
const HEILF = "scripts/stream/stream-felderheilen.mjs";
const REGIST = "scripts/stream/stream-register.mjs";
const KREATUR = "scripts/creature-installer/creature-installer.mjs";
const EXPORT = "scripts/stream/stream-export.mjs";
// stre-T-142 B2: maskiere und wandle zogen aus stream-export hierher um.
const TORMASKE = "scripts/stream/stream-tormaske.mjs";
const KENNUNG = "scripts/cloud-login-kennung.mjs";
const ANMELDECODE = "scripts/cloud-login-code.mjs";
const ANMELDE = "scripts/cloud-v2/anmelde-anfrage.mjs";
const KODEX = "scripts/codex2/codex-sheet-wiring.mjs";
const TOUR = "scripts/beneos_tours.js";
const HAKEN = "tools/haken/pre-commit";
// Die Wachen des Hakens je Domaene (stre-T-070). Der Kern oben laedt sie.
const WACHE_BASIS = "tools/haken/wachen/basis.sh";
const WACHE_MODUL = "tools/haken/wachen/modul.sh";
const WACHE_STRE = "tools/haken/wachen/stre.sh";
const ERSETZE_LIB = "tools/lib/ersetze.mjs";
const BANK_SELBST = "tools/stream-sabotagen.mjs";
const WACHEN_TEST = "tools/haken/wachen.test.mjs";
const REGRESSION = "tools/regression.mjs";
const LESEMENGE = "tools/haken/lesemenge.mjs";
const LESESPUR = "tools/haken/lesespur.mjs";
const COMMITMSG = "tools/haken/commit-msg";
const HINWEIS = "scripts/stream/stream-hinweis.mjs";
const SPEICHER = "scripts/stream/stream-ersatz-speicher.mjs";
const TEST = "scripts/stream/stream-hinweis.test.mjs";
const DOPPELBENCH = "tools/doppelnamen-bench/bench.mjs";
const DOPPELCONFIG = "tools/doppelnamen-bench/eslint.doppelnamen.mjs";
const LADEFORM = "tools/haken/ladeform.mjs";
const VORHAKEN = "tools/haken/vorhaken.test.mjs";
const PREPUSH = "tools/haken/pre-push.mjs";
const PREPUSH_SH = "tools/haken/pre-push";
const BRUECKE_PUSH = "tools/haken/bruecke-pre-push";
const MODULJSON = "module.json";
const BETAZIP = "tools/pruefe-beta-zip.mjs";
const VORPUSH_SATZ = "tools/haken/vorpush.test.mjs";
const KMSG = "tools/haken/commit-msg.mjs";
const KMSG_SH = "tools/haken/commit-msg";
const BRUECKE_KMSG = "tools/haken/bruecke-commit-msg";
const KENNUNG_SATZ = "tools/haken/commit-msg.test.mjs";
const PLANEN = "tools/regression-planen.ps1";
const PLANEN_SATZ = "tools/regression-planen.test.mjs";
const DEINST = "scripts/cloud-v2/beneos-native-uninstaller.mjs";
const KREATURKODEX = "scripts/codex2/creature-codex.mjs";
const KODEXFENSTER = "scripts/codex2/beneos-codex.mjs";
const SCHMIEDE = "scripts/cloud-v2/forge-generator.mjs";
const PDFFENSTER = "scripts/codex2/pdf-viewer-window.mjs";
const PACKER = "scripts/beneos-scenepacker.js";
const BFX = "scripts/beneosfx.js";
const CSS_JOURNAL = "css/beneos-journal.css";
const CSS_BOGEN = "css/beneos-character-sheet.css";
const CSS_WIKI = "css/beneos-wiki.css";
const CSS_BENEOS = "css/beneos.css";

// vertrag-manifest (stre-T-021): die Probennamen tragen die Vorlage vorn. Die
// Namen der /2-Manifeste stehen in der Vorlage von beneos-stream-beta; aendert
// sie sich, meldet der Laeufer "Ziel ist keine Probe des Satzes".
const VM_ZWEI = ["/2 beneos_bm_0001_markt/4k", "/2 beneos_bm_0002_hafen/4k"];
const VM_PROBE = (text, vorlagen = ["/4", ...VM_ZWEI]) => vorlagen.map((v) => `${v}: ${text}`);
// Welche Vorlage welchen Zweig der Weiche erreicht, steht in ihren Eintraegen:
// ungepinnte Randeintraege tragen /4 und markt, gepinnte /4 und hafen, geteilte
// nur die beiden /2. Je Zweig eine Sabotage, damit jede Vorlage bewacht ist.
const VM_KANTE = ["/4", VM_ZWEI[0]];
const VM_PIN = ["/4", VM_ZWEI[1]];
// vertrag-adresse (stre-T-021). Die drei Zeilen in stream-settings.mjs, die
// eine Kartenadresse bauen, und die Faelle, die das Tor annehmen muss.
const VA_CLEAN = "  const clean = String(path).replace(/^\\/+/, \"\").split(\"/\").map(encodeURIComponent).join(\"/\")";
const VA_RET = "  return [\"a\", encodeURIComponent(release), encodeURIComponent(variant), clean]";
const VA_URL = "  return `${streamBase()}/${teile[0]}/${schluessel}/${teile.slice(1).join(\"/\")}`";
const VA_NAMEN = ["Leerzeichen", "Klammern", "Apostroph", "Plus", "Prozent", "Umlaut", "Unterordner", "Bindestrich"];
// Die drei anderen Raeume (stre-T-183): die Zeilen in adressSegmente, die
// /c/, /l/ und /s/ bauen, und die Proben je Raum. Die H6-Faelle aller Raeume
// haengen an VA_CLEAN, weil alle Raeume dieselbe Pfadkodierung nehmen.
const VA_C = "    return [\"c\", encodeURIComponent(release), clean]";
const VA_L = "    return [\"l\", encodeURIComponent(release), clean]";
const VA_S = "    return [\"s\", traeger.release, traeger.variant, GETEILT_RAUM, encodeURIComponent(variant), clean]";
const VA_H6 = ["Ausrufezeichen", "Stern", "Tilde"];
const VA_ANGENOMMEN = (r) => ["schlichter Name", ...VA_NAMEN].flatMap((n) => [`/${r}/ ${n}: 200`, `/${r}/ ${n}: genau eine Unteranfrage an den Spiegel`])
  .concat(VA_NAMEN.map((n) => `/${r}/ ${n}: der Spiegel bekommt genau diesen Pfad`))
  .concat([`/${r}/ die Moduladresse ist eine /${r}/-Adresse mit Schluessel`, `/${r}/ schlichter Name: Praefix ist der Raumordner`,
    `/${r}/ Releasename mit Leerzeichen: die Adresse bleibt im Raum`,
    `/${r}/ Releasename mit Punkt: 200`, `/${r}/ Releasename mit Punkt: der eigene Ordner`, `/${r}/ Releasename mit Bindestrich: 200`,
    `/${r}/ Releasename mit Bindestrich: genau eine Unteranfrage an den Spiegel`]);
// Die Pfadproben eines Namens in allen vier Raeumen; /s/ nennt sie "Namen".
const VA_PFAD = (namen) => ["", "/c/ ", "/l/ "].flatMap((r) => namen.map((n) => `${r}${n}: der Spiegel bekommt genau diesen Pfad`))
  .concat(namen.map((n) => `/s/ ${n}: der Spiegel bekommt genau diesen Namen`));
const VA_S_FLACH = VA_NAMEN.filter((n) => n !== "Unterordner");
const SABOTAGEN = [
  // ---------------------------------------------------------------- maske
  { satz: "maske", ziel: ["Kartenroute, nackte Adresse","Kreaturenroute","die gemessene Zeile des Kerns","Abfragezeichenkette dahinter bleibt","zwei Adressen in einer Zeile, beide maskiert","in Anfuehrungszeichen, der Schluessel endet am Zeichen","in spitzen Klammern","im Text: zweimal maskieren aendert nichts mehr","Schluessel direkt vor dem Anfuehrungszeichen, das Zeichen bleibt","Schluessel direkt vor der spitzen Klammer, die Klammer bleibt","Beute, nackte Adresse","Beute, die gemessene Zeile des Kerns","geteilt, nackte Adresse","geteilt, die gemessene Zeile des Kerns","alle vier Raeume in einer Zeile","Raum karte (/a/): der Schluessel steht nicht mehr darin","Raum karte (/a/): der Buchstabe steht noch darin","Raum kreatur (/c/): der Schluessel steht nicht mehr darin","Raum kreatur (/c/): der Buchstabe steht noch darin","Raum beute (/l/): der Schluessel steht nicht mehr darin","Raum beute (/l/): der Buchstabe steht noch darin","Raum geteilt (/s/): der Schluessel steht nicht mehr darin","Raum geteilt (/s/): der Buchstabe steht noch darin","Fliesstext an ohneSchluessel: der Schluessel faellt (Textmaske)","Fliesstext an ohneSchluessel: der Rest bleibt stehen"], ersetze: [[REPORT, "  return s.replace(maskeCache.muster, (_, raum) => `${basis}/${raum}/-`)", "  return s"]] },
  { satz: "maske", ziel: ["Schluessel direkt vor dem Anfuehrungszeichen, das Zeichen bleibt","Schluessel direkt vor der spitzen Klammer, die Klammer bleibt"], ersetze: [[REPORT, '"\'<>]+`, "g")', ']+`, "g")']] },
  { satz: "maske", ziel: ["die Maske laesst die Platzhalterform des Raumes \"karte\" stehen","die Platzhalterform verliert ihre Abfrage, Raum \"karte\"","die Maske laesst die Platzhalterform des Raumes \"kreatur\" stehen","die Platzhalterform verliert ihre Abfrage, Raum \"kreatur\"","die Maske laesst die Platzhalterform des Raumes \"beute\" stehen","die Platzhalterform verliert ihre Abfrage, Raum \"beute\"","die Maske laesst die Platzhalterform des Raumes \"geteilt\" stehen","die Platzhalterform verliert ihre Abfrage, Raum \"geteilt\""], ersetze: [[REPORT, "  if (istPlatzhalter(roh)) return roh\n", "\n"]] },
  { satz: "maske", ziel: ["die alte geteilte Form verliert den Schluessel trotzdem","die alte geteilte Form unter fremdem Host verliert den Schluessel","eine Kartenadresse mit zu wenig Segmenten verliert den Schluessel","und genau das ist der Grund fuer den naechsten Satz: ein Buchstabe AUS der Tabelle verliert ihn","Fliesstext an ohneSchluessel: der Schluessel faellt (Textmaske)","Fliesstext an ohneSchluessel: der Rest bleibt stehen","fremder Host, nicht zerlegbar, an ohneSchluessel: der Schluessel faellt (hostunabhaengig)","fremder Host, nicht zerlegbar, mit Abfrage: die Abfrage faellt mit"], ersetze: [[REPORT, "  if (!buchstabe) return ohneSchluesselOhneZerlegung(roh)", "  if (!buchstabe) return roh"]] },
  { satz: "maske", ziel: ["Fliesstext an ohneSchluessel: der Schluessel faellt (Textmaske)","Fliesstext an ohneSchluessel: der Rest bleibt stehen"], luecke: true, ersetze: [[REPORT, "  try { u = new URL(text) } catch { return text }", "  try { u = new URL(text) } catch { return roh }"]] },
  { satz: "maske", ziel: ["die alte geteilte Form unter fremdem Host verliert den Schluessel","fremder Host, nicht zerlegbar, an ohneSchluessel: der Schluessel faellt (hostunabhaengig)","fremder Host, nicht zerlegbar, mit Abfrage: die Abfrage faellt mit"], ersetze: [[REPORT, '    teile[2] = "-"', "    teile[2] = teile[2]"]] },
  { satz: "maske", ziel: ["ein Raumbuchstabe, den die Tabelle nicht kennt, bleibt unberuehrt"], ersetze: [[REPORT, "RAUM_BUCHSTABEN.includes(teile[1])", "true"]] },
  { satz: "maske", ziel: ["geteilt steht unter /s/ und behaelt seine Pruefsumme"], ersetze: [[REPORT, "  const mitte = t.traeger\n", "  const mitte = false\n"]] },
  { satz: "maske", ziel: ["Kreatur hat keine Variante und bekommt kein leeres Stueck","Beute steht unter /l/ und nicht unter /a/","an der Adresse: zweimal maskieren aendert nichts mehr"], ersetze: [[REPORT, "    : (t.variant ? `${t.release}/${t.variant}` : t.release)", "    : `${t.release}/${t.variant}`"]] },
  { satz: "maske", ziel: ["Karte behaelt ihre Variante","Kreatur hat keine Variante und bekommt kein leeres Stueck","Beute steht unter /l/ und nicht unter /a/","geteilt steht unter /s/ und behaelt seine Pruefsumme","die Abfragezeichenkette fliegt weg, weil der Vergleich am Pfad haengt","an der Adresse: zweimal maskieren aendert nichts mehr"], ersetze: [[REPORT, "  return `${streamBase()}/${buchstabe}/-/${mitte}/${t.pfad}`", "  return `${streamBase()}/${buchstabe}/x/${mitte}/${t.pfad}`"]] },
  { satz: "maske", ziel: ["die Platzhalterform verliert ihre Abfrage, Raum \"karte\"","die Platzhalterform verliert ihre Abfrage, Raum \"kreatur\"","die Platzhalterform verliert ihre Abfrage, Raum \"beute\"","die Platzhalterform verliert ihre Abfrage, Raum \"geteilt\""], ersetze: [[REPORT, '  const roh = String(url || "").split("?")[0]', '  const roh = String(url || "")']] },
  { satz: "maske", ziel: ["Beute, nackte Adresse","Beute, die gemessene Zeile des Kerns","alle vier Raeume in einer Zeile","Beute steht unter /l/ und nicht unter /a/","an der Adresse: zweimal maskieren aendert nichts mehr","[Struktur] und es sind dieselben","beide Bauer nennen fuer \"beute\" den Buchstaben der Tabelle","kein Buchstabe steht doppelt in der Tabelle"], ersetze: [[SETTINGS, '  beute: "l",', '  beute: "a",']] },
  { satz: "maske", ziel: ["[Struktur] und es sind dieselben","beide Bauer nennen fuer \"kreatur\" den Buchstaben der Tabelle","zerlegeAdresse liest den Raum \"kreatur\" unter seinem Tabellennamen zurueck"], ersetze: [[SETTINGS, '    return ["c", encodeURIComponent(release), clean]', '    return ["k", encodeURIComponent(release), clean]']] },
  { satz: "maske", ziel: ["[Struktur] die Tabellenschluessel sind die Raumnamen aus zerlegeAdresse","zerlegeAdresse liest den Raum \"beute\" unter seinem Tabellennamen zurueck"], ersetze: [[SETTINGS, '        raum: "beute",', '        raum: "loot",']] },
  { satz: "maske", ziel: ["und dieselbe Datei in beiden Formen, Raum \"karte\"","und dieselbe Datei in beiden Formen, Raum \"kreatur\"","und dieselbe Datei in beiden Formen, Raum \"beute\"","und dieselbe Datei in beiden Formen, Raum \"geteilt\""], ersetze: [[SETTINGS, '  return `${PLATZHALTER_SCHEMA}//${teile.join("/")}`', '  return `${PLATZHALTER_SCHEMA}//${teile.slice(0, -1).join("/")}`']] },
  { satz: "maske", ziel: ["istPlatzhalter erkennt die Platzhalterform, Raum \"karte\"","istPlatzhalter erkennt die Platzhalterform, Raum \"kreatur\"","istPlatzhalter erkennt die Platzhalterform, Raum \"beute\"","istPlatzhalter erkennt die Platzhalterform, Raum \"geteilt\""], ersetze: [[SETTINGS, '    === PLATZHALTER_SCHEMA + "//"', '    === "nie//"']] },
  // Strukturproben: die Maske liest ihre Buchstaben aus der Tabelle.
  { satz: "maske", ziel: ["[Struktur] die Maske nennt STREAM_RAUM_BUCHSTABE"], ersetze: [[REPORT, "const RAUM_BUCHSTABEN = Object.values(STREAM_RAUM_BUCHSTABE)", 'const RAUM_BUCHSTABEN = ["a", "c", "l", "s"]'], [REPORT, "  const buchstabe = t ? STREAM_RAUM_BUCHSTABE[t.raum] : \"\"", '  const buchstabe = t ? ({ karte: "a", kreatur: "c", beute: "l", geteilt: "s" })[t.raum] : ""'], [REPORT, "zerlegeAdresse,\n  STREAM_RAUM_BUCHSTABE } from", "zerlegeAdresse } from"]] },
  { satz: "maske", ziel: ["[Struktur] kein festgeschriebenes (a|c) mehr im Code"], ersetze: [[REPORT, "const RAUM_BUCHSTABEN = Object.values(STREAM_RAUM_BUCHSTABE)", 'const RAUM_BUCHSTABEN = Object.values(STREAM_RAUM_BUCHSTABE)\nconst ALT = "(a|c)"']] },
  { satz: "maske", ziel: ["[Struktur] ohneSchluessel entscheidet nicht mehr zweiteilig am Raumnamen"], ersetze: [[REPORT, "const RAUM_BUCHSTABEN = Object.values(STREAM_RAUM_BUCHSTABE)", 'const RAUM_BUCHSTABEN = Object.values(STREAM_RAUM_BUCHSTABE)\nconst ALT = (raum) => raum === "kreatur"']] },
  // Gegenfaelle: die Maske greift zu weit.
  { satz: "maske", ziel: ["ein fremder Host mit derselben Pfadform","ein oertlicher Pfad des Kunden","ein Windowspfad mit a im Ordnernamen","die alte geteilte Form unter fremdem Host verliert den Schluessel","und auch im Fliesstext, Raum \"karte\"","und auch im Fliesstext, Raum \"kreatur\"","und auch im Fliesstext, Raum \"beute\"","und auch im Fliesstext, Raum \"geteilt\"","fremder Host, nicht zerlegbar, an ohneSchluessel: der Schluessel faellt (hostunabhaengig)","fremder Host, nicht zerlegbar, mit Abfrage: die Abfrage faellt mit","fremder Host an ohneSchluesselImText: bleibt stehen"], ersetze: [[REPORT, "`${roh}/(", "`(?:${roh})?/("]] },
  { satz: "maske", ziel: ["ein Satz ohne jede Adresse","die Basis allein, ohne Raum","der Freiweg traegt keinen Schluessel und bleibt unberuehrt","null wird zu der Zeichenkette null, nicht zu einem Absturz","eine Zahl kommt als Text zurueck","ein oertlicher Pfad bleibt, wie er ist","ein Raumbuchstabe, den die Tabelle nicht kennt, bleibt unberuehrt"], ersetze: [[REPORT, "  if (!RAUM_TEILSTRINGE.some((t) => s.includes(t))) return s", "  if (!RAUM_TEILSTRINGE.some((t) => s.includes(t))) return \"\""]] },
  { satz: "maske", ziel: ["leere Zeichenkette","null wird zu der Zeichenkette null, nicht zu einem Absturz","leere Eingabe wird eine leere Zeichenkette"], ersetze: [[REPORT, "  const s = String(text)\n", "  const s = String(text || \"-\")\n"]] },
  { satz: "maske", ziel: ["Kartenroute, nackte Adresse","Kreaturenroute","die gemessene Zeile des Kerns","Abfragezeichenkette dahinter bleibt","zwei Adressen in einer Zeile, beide maskiert","in Anfuehrungszeichen, der Schluessel endet am Zeichen","in spitzen Klammern","im Text: zweimal maskieren aendert nichts mehr","Schluessel direkt vor dem Anfuehrungszeichen, das Zeichen bleibt","Schluessel direkt vor der spitzen Klammer, die Klammer bleibt","die Maskierung ist idempotent am schon maskierten Text","Beute, nackte Adresse","Beute, die gemessene Zeile des Kerns","geteilt, nackte Adresse","geteilt, die gemessene Zeile des Kerns","alle vier Raeume in einer Zeile","Fliesstext an ohneSchluessel: der Rest bleibt stehen"], ersetze: [[REPORT, "  return s.replace(maskeCache.muster, (_, raum) => `${basis}/${raum}/-`)", "  return s.replace(maskeCache.muster, (_, raum) => `${basis}/${raum}/-/-`)"]] },
  { satz: "maske", ziel: ["leere Eingabe wird eine leere Zeichenkette"], ersetze: [[REPORT, '  const roh = String(url || "").split("?")[0]', '  const roh = String(url).split("?")[0]']] },
  { satz: "maske", ziel: ["ein oertlicher Pfad bleibt, wie er ist","Fliesstext an ohneSchluessel: der Rest bleibt stehen"], ersetze: [[REPORT, "  try { u = new URL(text) } catch { return text }", "  try { u = new URL(text) } catch { return \"\" }"]] },
  // Die beiden Bauer und das Zuruecklesen.
  { satz: "maske", ziel: ["beide Bauer nennen fuer \"karte\" den Buchstaben der Tabelle","und dieselbe Datei in beiden Formen, Raum \"karte\"","beide Bauer nennen fuer \"kreatur\" den Buchstaben der Tabelle","und dieselbe Datei in beiden Formen, Raum \"kreatur\"","beide Bauer nennen fuer \"beute\" den Buchstaben der Tabelle","und dieselbe Datei in beiden Formen, Raum \"beute\"","beide Bauer nennen fuer \"geteilt\" den Buchstaben der Tabelle","und dieselbe Datei in beiden Formen, Raum \"geteilt\"","zerlegeAdresse liest den Raum \"karte\" unter seinem Tabellennamen zurueck","zerlegeAdresse liest den Raum \"kreatur\" unter seinem Tabellennamen zurueck","zerlegeAdresse liest den Raum \"beute\" unter seinem Tabellennamen zurueck","zerlegeAdresse liest den Raum \"geteilt\" unter seinem Tabellennamen zurueck"], ersetze: [[SETTINGS, "  const teile = adressSegmente(release, variant, path, traeger)\n", "  const teile = adressSegmente(release, variant, path, traeger)\n  if (teile) teile[0] = teile[0].toUpperCase()\n", 2, 1]] },
  { satz: "maske", ziel: ["[Struktur] die Tabellenschluessel sind die Raumnamen aus zerlegeAdresse","zerlegeAdresse liest den Raum \"karte\" unter seinem Tabellennamen zurueck"], ersetze: [[SETTINGS, '        raum: "karte",', '        raum: "map",']] },
  { satz: "maske", ziel: ["[Struktur] die Tabellenschluessel sind die Raumnamen aus zerlegeAdresse","zerlegeAdresse liest den Raum \"geteilt\" unter seinem Tabellennamen zurueck"], ersetze: [[SETTINGS, '        raum: "geteilt",', '        raum: "shared",']] },
  // Strukturproben: die rohe Zaehlung selbst.
  { satz: "maske", ziel: ["[Struktur] die rohe Zaehlung findet ueberhaupt Buchstaben","[Struktur] adressSegmente baut genau so viele Raeume, wie die Tabelle nennt","[Struktur] und es sind dieselben"], ersetze: [[SETTINGS, "export function adressSegmente(", "export function segmenteDerAdresse("], [SETTINGS, "  const teile = adressSegmente(release, variant, path, traeger)", "  const teile = segmenteDerAdresse(release, variant, path, traeger)", 2, 1], [SETTINGS, "  const teile = adressSegmente(release, variant, path, traeger)", "  const teile = segmenteDerAdresse(release, variant, path, traeger)"]] },
  { satz: "maske", ziel: ["[Struktur] adressSegmente baut genau so viele Raeume, wie die Tabelle nennt"], ersetze: [[SETTINGS, "    return [\"c\", encodeURIComponent(release), clean]", "    if (clean === \"nie\") return [\"c\", encodeURIComponent(release), clean]\n    return [\"c\", encodeURIComponent(release), clean]"]] },
  { satz: "maske", ziel: ["[Struktur] der Schnitt endet vor dem naechsten Export"], ersetze: [[SETTINGS, "\nexport function assetUrl(", "\n export function assetUrl("]] },
  { satz: "maske", ziel: ["[Struktur] die rohe Zaehlung findet ueberhaupt Raumnamen","[Struktur] die Tabellenschluessel sind die Raumnamen aus zerlegeAdresse"], ersetze: [[SETTINGS, 'raum: "', '"raum": "', 4, 1], [SETTINGS, 'raum: "', '"raum": "', 3, 1], [SETTINGS, 'raum: "', '"raum": "', 2, 1], [SETTINGS, 'raum: "', '"raum": "']] },
  // ---------------------------------------------------------------- geteilt
  // Der Umrechner, ueber die Naht mit dem Schalter AN.
  { satz: "geteilt", ziel: ["mit Pruefsumme, Schalter AN: der geteilte Schluessel","bei AN idempotent: ein Schluessel bleibt ein Schluessel","bei AN haengt der Vergleich am Pfad, eine Abfrage stoert nicht"], ersetze: [[FETCH, "  const g = geteilterDreiklang(s, t, an)\n", "  const g = null\n"]] },
  { satz: "geteilt", ziel: ["mit Pruefsumme, Schalter AUS (ausgeliefert): der Kartenschluessel bleibt","eine Karte kommt zurueck wie vorher (Legacy, byte-gleich)"], ersetze: [[FETCH, "  return vorratsSchluesselBei(url, GETEILTER_VORRAT_AN)", "  return vorratsSchluesselBei(url, true)"]] },
  { satz: "geteilt", ziel: ["ein geteilter Dreiklang wird nicht zweimal umgerechnet"], ersetze: [[FETCH, "  if (t.raum === \"geteilt\") return null\n", "\n"]] },
  { satz: "geteilt", ziel: ["eine Szenendatei mit bekannter Pruefsumme ist nicht geteilt","und behaelt bei AN ihren Kartenschluessel"], ersetze: [[FETCH, "  if (!istGeteilteDatei(url)) return null\n", "\n"]] },
  { satz: "geteilt", ziel: ["ohne bekannte Pruefsumme: kein Dreiklang, auch bei AN","ohne bekannte Pruefsumme: der Kartenschluessel, auch bei AN"], ersetze: [[FETCH, "  const sha = shaZuAdresse.get(ohneAbfrage(url))\n  if (!sha) return null", "  const sha = shaZuAdresse.get(ohneAbfrage(url)) || \"0\".repeat(64)\n  if (!sha) return null"]] },
  { satz: "geteilt", ziel: ["bei AN haengt der Vergleich am Pfad, eine Abfrage stoert nicht"], ersetze: [[FETCH, "  const sha = shaZuAdresse.get(ohneAbfrage(url))\n  if (!sha) return null", "  const sha = shaZuAdresse.get(url)\n  if (!sha) return null"]] }, // Anker mit Folgezeile: seit MO-103 steht die Abrufzeile dreimal in stream-fetch
  { satz: "geteilt", ziel: ["mit Pruefsumme, Schalter AN: der geteilte Schluessel","bei AN idempotent: ein Schluessel bleibt ein Schluessel","bei AN haengt der Vergleich am Pfad, eine Abfrage stoert nicht","der Dreiklang: Raum, Raumname, Pruefsumme und der Basisname","200 Zeichen gehen noch","aus Unterordnern bleibt nur der Basisname","ein Punkt mitten im Namen ist erlaubt","Bindestrich und Unterstrich sind erlaubt"], ersetze: [[FETCH, "  const name = String(pfad).split(\"/\").pop()", "  const name = String(pfad)"]] },
  { satz: "geteilt", ziel: ["201 Zeichen: kein Dreiklang"], luecke: true, ersetze: [[FETCH, "name.length > 200", "name.length > 201"]] },
  { satz: "geteilt", ziel: ["200 Zeichen gehen noch"], ersetze: [[FETCH, "name.length > 200", "name.length > 199"]] },
  { satz: "geteilt", ziel: ["ein Name mit Nicht-ASCII-Zeichen: kein Dreiklang"], ersetze: [[FETCH, "!/^[A-Za-z0-9._-]+$/.test(name)", "!/^\\S+$/.test(name)"]] },
  { satz: "geteilt", ziel: ["200 Zeichen gehen noch","ein Punkt mitten im Namen ist erlaubt","Bindestrich und Unterstrich sind erlaubt"], ersetze: [[FETCH, "!/^[A-Za-z0-9._-]+$/.test(name)", "!/^[A-Za-z0-9_]+\\.[a-z]+$/.test(name)"]] },
  { satz: "geteilt", ziel: ["ein fuehrender Punkt: kein Dreiklang"], ersetze: [[FETCH, "  if (name[0] === \".\") return \"\"\n", "\n"]] },
  { satz: "geteilt", ziel: ["ein Schluessel bleibt ein Schluessel"], ersetze: [[FETCH, "  if (s.startsWith(VORRAT_URSPRUNG)) return s\n  const t = zerlegeAdresse(s)\n  if (!t) return s\n  const g", "  const t = zerlegeAdresse(s)\n  if (!t) return s\n  const g"]] },
  { satz: "geteilt", ziel: ["mit Pruefsumme, Schalter AN: der geteilte Schluessel","bei AN idempotent: ein Schluessel bleibt ein Schluessel","bei AN haengt der Vergleich am Pfad, eine Abfrage stoert nicht"], ersetze: [[FETCH, "  const quelle = g || t\n", "  const quelle = t\n"]] },
  // Der Rueckweg und das Sammeln.
  { satz: "geteilt", ziel: ["mit Manifest wird daraus die siebenteilige Adresse des Traegers"], ersetze: [[FETCH, "      return geteilteAdresse(sha, name, adressenZuSha.get(sha), abgewieseneTraeger) || s", "      return s"]] },
  { satz: "geteilt", ziel: ["ohne Manifest bleibt der geteilte Schluessel, wie er ist"], ersetze: [[FETCH, "      return geteilteAdresse(sha, name, adressenZuSha.get(sha), abgewieseneTraeger) || s", "      return geteilteAdresse(sha, name, adressenZuSha.get(sha), abgewieseneTraeger)"]] },
  { satz: "geteilt", ziel: ["eine geteilte Adresse sammelt unter ihrem Traeger"], ersetze: [[FETCH, "  if (t.traeger) return `${t.traeger.release}/${t.traeger.variant}`", "  if (t.traeger) return t.release"]] },
  { satz: "geteilt", ziel: ["eine Karte sammelt wie vorher (Legacy, byte-gleich)"], ersetze: [[FETCH, "  return t.variant ? `${t.release}/${t.variant}` : t.release\n}", "  return t.release\n}"]] },
  // Die Adresse: Bau, Traeger, Zerlegung.
  { satz: "geteilt", ziel: ["der Raumname in Grossbuchstaben ist ein anderer Name"], ersetze: [[SETTINGS, "  return String(release || \"\") === GETEILT_RAUM\n", "  return String(release || \"\").toLowerCase() === GETEILT_RAUM\n"]] },
  { satz: "geteilt", ziel: ["Grossbuchstaben fallen"], ersetze: [[SETTINGS, "      && /^[a-f0-9]{64}$/.test(String(variant || \"\"))\n}", "      && /^[a-fA-F0-9]{64}$/.test(String(variant || \"\"))\n}"]] },
  { satz: "geteilt", ziel: ["Raumname mit 63 Zeichen faellt"], ersetze: [[SETTINGS, "      && /^[a-f0-9]{64}$/.test(String(variant || \"\"))\n}", "      && /^[a-f0-9]{1,64}$/.test(String(variant || \"\"))\n}"]] },
  { satz: "geteilt", ziel: ["map_assets nur als ganzer Ordner, nicht im Dateinamen"], ersetze: [[SETTINGS, "  return /\\/map_assets\\//.test(String(url || \"\"))", "  return /map_assets/.test(String(url || \"\"))"]] },
  { satz: "geteilt", ziel: ["Traeger ohne Variante: leer","Kreatur als Traeger: leer","Beute als Traeger: leer","der Raumname als Traeger: leer","ein Traeger mit Schraegstrich: leer","Variante \".\": keine Adresse","Variante \"..\": keine Adresse"], ersetze: [[SETTINGS, "    if (!istTraeger(traeger)) return null\n    return [\"s\"", "    if (!traeger) return null\n    return [\"s\""]] },
  { satz: "geteilt", ziel: ["Kreatur als Traeger: leer","Beute als Traeger: leer","der Raumname als Traeger: leer","eine Kreatur als Traeger wird abgewiesen"], ersetze: [[SETTINGS, "  return r.startsWith(KARTE_PRAEFIX) && segment.test(r) && segment.test(v) && !/^\\.{1,2}$/.test(v)", "  return segment.test(r) && segment.test(v) && !/^\\.{1,2}$/.test(v)"]] },
  { satz: "geteilt", ziel: ["Variante \".\": keine Adresse","Variante \".\": der Platzhalter wird nicht zerlegt","Variante \"..\": keine Adresse","Variante \"..\": der Platzhalter wird nicht zerlegt"], ersetze: [[SETTINGS, "  return r.startsWith(KARTE_PRAEFIX) && segment.test(r) && segment.test(v) && !/^\\.{1,2}$/.test(v)", "  return r.startsWith(KARTE_PRAEFIX) && segment.test(r) && segment.test(v)"]] },
  { satz: "geteilt", ziel: ["Traeger ohne Variante: leer","geteilteAdresse: eine Karte mit unbrauchbarer Variante wird uebersprungen"], ersetze: [[SETTINGS, "  return r.startsWith(KARTE_PRAEFIX) && segment.test(r) && segment.test(v) && !/^\\.{1,2}$/.test(v)", "  return r.startsWith(KARTE_PRAEFIX) && segment.test(r) && !/^\\.{1,2}$/.test(v)"]] },
  { satz: "geteilt", ziel: ["ein Traeger mit Schraegstrich: leer","geteilteAdresse: eine Karte mit unbrauchbarer Variante wird uebersprungen"], ersetze: [[SETTINGS, "  const segment = /^[A-Za-z0-9_.-]{1,120}$/\n", "  const segment = /^[^]{1,120}$/\n"]] },
  { satz: "geteilt", ziel: ["die Adresse hat die Form der Route","genau sieben Segmente nach dem Host","beide Traeger zerlegen sich zu derselben Kennung","der Raum heisst geteilt","release ist der Raumname","variant ist die Pruefsumme","pfad ist der Dateiname","der Traeger wird mitgegeben","hin und zurueck ergibt dasselbe","und wieder zur selben Adresse","eine geteilte Adresse ergibt den geteilten Schluessel","zwei Traeger, ein Vorratsschluessel","und er nennt kein Release","eine geteilte Adresse sammelt unter ihrem Traeger"], ersetze: [[SETTINGS, "    return [\"s\", traeger.release, traeger.variant, GETEILT_RAUM, encodeURIComponent(variant), clean]", "    return [\"s\", traeger.release, GETEILT_RAUM, encodeURIComponent(variant), clean]"]] },
  { satz: "geteilt", ziel: ["die Adresse hat die Form der Route","beide Traeger zerlegen sich zu derselben Kennung","der Raum heisst geteilt","release ist der Raumname","variant ist die Pruefsumme","pfad ist der Dateiname","der Traeger wird mitgegeben","hin und zurueck ergibt dasselbe","und wieder zur selben Adresse","eine geteilte Adresse ergibt den geteilten Schluessel","zwei Traeger, ein Vorratsschluessel","und er nennt kein Release","eine geteilte Adresse sammelt unter ihrem Traeger"], ersetze: [[SETTINGS, "    return [\"s\", traeger.release, traeger.variant, GETEILT_RAUM, encodeURIComponent(variant), clean]", "    return [\"s\", traeger.variant, traeger.release, GETEILT_RAUM, encodeURIComponent(variant), clean]"]] },
  { satz: "geteilt", ziel: ["die Adresse hat die Form der Route","genau sieben Segmente nach dem Host","ohne Traeger: leere Zeichenkette","Traeger ohne Variante: leer","Kreatur als Traeger: leer","Beute als Traeger: leer","der Raumname als Traeger: leer","ein Traeger mit Schraegstrich: leer","ohne Traeger auch keine Platzhalterform","anderer Traeger, andere Adresse","der Raum heisst geteilt","der Traeger wird mitgegeben","hin und zurueck ergibt dasselbe","eine geteilte Adresse sammelt unter ihrem Traeger","Variante \".\": keine Adresse","Variante \"..\": keine Adresse"], ersetze: [[SETTINGS, "  if (istGeteilterRaum(release, variant)) {", "  if (false) {"]] },
  { satz: "geteilt", ziel: ["acht Segmente werden abgewiesen","sechs Segmente werden abgewiesen"], ersetze: [[SETTINGS, "    if (teile[0] === \"s\" && teile[4] === GETEILT_RAUM && teile.length === 7) {", "    if (teile[0] === \"s\" && teile[4] === GETEILT_RAUM && teile.length >= 6) {"]] },
  { satz: "geteilt", ziel: ["ein falscher Raumname wird abgewiesen"], ersetze: [[SETTINGS, "    if (teile[0] === \"s\" && teile[4] === GETEILT_RAUM && teile.length === 7) {", "    if (teile[0] === \"s\" && teile.length === 7) {"]] },
  { satz: "geteilt", ziel: ["Grossbuchstaben in der Pruefsumme werden abgewiesen"], ersetze: [[SETTINGS, "      const sha = decodeURIComponent(teile[5])\n      if (!/^[a-f0-9]{64}$/.test(sha)) return null", "      const sha = decodeURIComponent(teile[5])\n      if (!/^[a-fA-F0-9]+$/.test(sha)) return null"]] },
  { satz: "geteilt", ziel: ["eine Kreatur als Traeger wird abgewiesen","ein leerer Traeger wird abgewiesen","Variante \".\": der Platzhalter wird nicht zerlegt","Variante \"..\": der Platzhalter wird nicht zerlegt"], ersetze: [[SETTINGS, "      if (!istTraeger(traeger)) return null\n      return {\n        raum: \"geteilt\",", "      return {\n        raum: \"geteilt\","]] },
  { satz: "geteilt", ziel: ["der Traeger wird mitgegeben","hin und zurueck ergibt dasselbe","und wieder zur selben Adresse","eine geteilte Adresse sammelt unter ihrem Traeger"], ersetze: [[SETTINGS, "        pfad: decodeURIComponent(teile[6]),\n        traeger,\n", "        pfad: decodeURIComponent(teile[6]),\n"]] },
  { satz: "geteilt", ziel: ["geteilteAdresse: eine Karte mit unbrauchbarer Variante wird uebersprungen"], ersetze: [[SETTINGS, "    const traeger = { release: t.release, variant: t.variant }\n    if (!istTraeger(traeger)) continue\n", "    const traeger = { release: t.release, variant: t.variant }\n"]] },
  { satz: "geteilt", ziel: ["geteilteAdresse: andere erste Karte, anderer Traeger","mit Manifest wird daraus die siebenteilige Adresse des Traegers"], ersetze: [[SETTINGS, "  for (const a of kartenAdressen || []) {", "  for (const a of (kartenAdressen || []).slice(1)) {"]] },
  { satz: "geteilt", ziel: ["der Raum heisst shared","die Adresse hat die Form der Route","ein falscher Raumname wird abgewiesen","eine geteilte Adresse ergibt den geteilten Schluessel"], ersetze: [[SETTINGS, "export const GETEILT_RAUM = ", "export const GETEILT_RAUM = \"geteilt\" || "]] },
  // Strukturproben.
  { satz: "geteilt", ziel: ["[Struktur] die Regel ist genau einmal definiert","[Struktur] stream-offline.mjs importiert sie","[Struktur] das Muster map_assets steht im Code nur an der einen Stelle"], ersetze: [[OFFLINE, "streamBase, VIDEO_EXT, istGeteilteDatei, leinwandAdresse } from \"./stream-settings.mjs\"", "streamBase, VIDEO_EXT, leinwandAdresse } from \"./stream-settings.mjs\"\nfunction istGeteilteDatei(url) { return /\\/map_assets\\//.test(String(url || \"\")) }"]] },
  { satz: "geteilt", ziel: ["[Struktur] der Raumname ist genau einmal gesetzt","[Struktur] stream-fetch.mjs importiert ihn"], ersetze: [[FETCH, "downloadMode, GETEILT_RAUM, geteilteAdresse", "downloadMode, geteilteAdresse"], [FETCH, "const GETEILTER_VORRAT_AN = false\n", "const GETEILTER_VORRAT_AN = false\nconst GETEILT_RAUM = \"shared\"\n"]] },
  // ---------------------------------------------------------------- geteilt, zweite Welle
  { satz: "geteilt", ziel: ["kein Kreaturenrelease heisst shared","die Adresse hat die Form der Route","genau sieben Segmente nach dem Host","ohne Traeger: leere Zeichenkette","Traeger ohne Variante: leer","Kreatur als Traeger: leer","Beute als Traeger: leer","der Raumname als Traeger: leer","ein Traeger mit Schraegstrich: leer","ohne Traeger auch keine Platzhalterform","anderer Traeger, andere Adresse","beide Traeger zerlegen sich zu derselben Kennung","ohne Pruefsumme kommt die Kartenadresse","der Raum heisst geteilt","variant ist die Pruefsumme","der Traeger wird mitgegeben","hin und zurueck ergibt dasselbe","eine geteilte Adresse ergibt den geteilten Schluessel","und er nennt kein Release","mit Manifest wird daraus die siebenteilige Adresse des Traegers","eine geteilte Adresse sammelt unter ihrem Traeger","Variante \".\": keine Adresse","Variante \"..\": keine Adresse"], ersetze: [[SETTINGS, "  return String(release || \"\").startsWith(KREATUR_PRAEFIX)\n", "  return String(release || \"\").startsWith(KREATUR_PRAEFIX) || release === \"shared\"\n"]] },
  { satz: "geteilt", ziel: ["kein Beuterelease heisst shared","die Adresse hat die Form der Route","genau sieben Segmente nach dem Host","ohne Traeger: leere Zeichenkette","Traeger ohne Variante: leer","Kreatur als Traeger: leer","Beute als Traeger: leer","der Raumname als Traeger: leer","ein Traeger mit Schraegstrich: leer","ohne Traeger auch keine Platzhalterform","anderer Traeger, andere Adresse","beide Traeger zerlegen sich zu derselben Kennung","ohne Pruefsumme kommt die Kartenadresse","der Raum heisst geteilt","variant ist die Pruefsumme","der Traeger wird mitgegeben","hin und zurueck ergibt dasselbe","eine geteilte Adresse ergibt den geteilten Schluessel","und er nennt kein Release","mit Manifest wird daraus die siebenteilige Adresse des Traegers","eine geteilte Adresse sammelt unter ihrem Traeger","Variante \".\": keine Adresse","Variante \"..\": keine Adresse"], ersetze: [[SETTINGS, "  return String(release || \"\").startsWith(BEUTE_PRAEFIX)\n", "  return String(release || \"\").startsWith(BEUTE_PRAEFIX) || release === \"shared\"\n"]] },
  { satz: "geteilt", ziel: ["Raumname plus Pruefsumme","die Adresse hat die Form der Route","genau sieben Segmente nach dem Host","ohne Traeger: leere Zeichenkette","Traeger ohne Variante: leer","Kreatur als Traeger: leer","Beute als Traeger: leer","der Raumname als Traeger: leer","ein Traeger mit Schraegstrich: leer","ohne Traeger auch keine Platzhalterform","anderer Traeger, andere Adresse","der Raum heisst geteilt","der Traeger wird mitgegeben","hin und zurueck ergibt dasselbe","eine geteilte Adresse sammelt unter ihrem Traeger","Variante \".\": keine Adresse","Variante \"..\": keine Adresse"], ersetze: [[SETTINGS, "export function istGeteilterRaum(release, variant) {\n", "export function istGeteilterRaum(release, variant) {\n  if (variant !== \"\") return false\n"]] },
  { satz: "geteilt", ziel: ["Raumname ohne Pruefsumme faellt","Raumname mit 63 Zeichen faellt","Raumname mit 65 Zeichen faellt","Grossbuchstaben fallen","ohne Pruefsumme kommt die Kartenadresse","und nicht die geteilte"], ersetze: [[SETTINGS, "export function istGeteilterRaum(release, variant) {\n", "export function istGeteilterRaum(release, variant) {\n  if (String(release || \"\") === GETEILT_RAUM) return true\n"]] },
  { satz: "geteilt", ziel: ["der Raumname in Grossbuchstaben ist ein anderer Name","Pruefsumme ohne Raumnamen faellt"], ersetze: [[SETTINGS, "export function istGeteilterRaum(release, variant) {\n", "export function istGeteilterRaum(release, variant) {\n  if (/^[a-f0-9]{64}$/.test(String(variant || \"\"))) return true\n"]] },
  { satz: "geteilt", ziel: ["leer faellt","undefined faellt"], ersetze: [[SETTINGS, "export function istGeteilterRaum(release, variant) {\n", "export function istGeteilterRaum(release, variant) {\n  if (!release) return true\n"]] },
  { satz: "geteilt", ziel: ["map_assets wird erkannt","mit Pruefsumme, Schalter AN: der geteilte Schluessel","bei AN idempotent: ein Schluessel bleibt ein Schluessel","bei AN haengt der Vergleich am Pfad, eine Abfrage stoert nicht","der Dreiklang: Raum, Raumname, Pruefsumme und der Basisname","200 Zeichen gehen noch","aus Unterordnern bleibt nur der Basisname","ein Punkt mitten im Namen ist erlaubt","Bindestrich und Unterstrich sind erlaubt"], ersetze: [[SETTINGS, "  return /\\/map_assets\\//.test(String(url || \"\"))", "  return /\\/map_assets\\//.test(String(url || \"\")) && false"]] },
  { satz: "geteilt", ziel: ["eine Kartendatei nicht","map_assets nur als ganzer Ordner, nicht im Dateinamen","eine Szenendatei mit bekannter Pruefsumme ist nicht geteilt","und behaelt bei AN ihren Kartenschluessel"], ersetze: [[SETTINGS, "  return /\\/map_assets\\//.test(String(url || \"\"))", "  return /\\/(map_assets|scenes)\\//.test(String(url || \"\"))"]] },
  { satz: "geteilt", ziel: ["leer nicht","undefined nicht"], ersetze: [[SETTINGS, "  return /\\/map_assets\\//.test(String(url || \"\"))", "  return !url || /\\/map_assets\\//.test(String(url || \"\"))"]] },
  { satz: "geteilt", ziel: ["[Struktur] die Regel ist genau einmal definiert","[Struktur] und sie steht in stream-settings.mjs","[Struktur] der Trenner laesst Code stehen"], ersetze: [[SETTINGS, "export function istGeteilteDatei(url) {", "export { istGeteilteDateiIntern as istGeteilteDatei }\nfunction istGeteilteDateiIntern(url) {"]] },
  { satz: "geteilt", ziel: ["[Struktur] und wirft Kommentare weg"], ersetze: [[SETTINGS, "UMGEZOGEN AM 2026-11-08", "umgezogen am 2026-11-08"]] },
  { satz: "geteilt", ziel: ["die Adresse hat die Form der Route","der Schluessel steht drin","Kartenadresse byte-gleich","Kreaturadresse byte-gleich","Beuteadresse byte-gleich","eine Karte kommt zurueck wie vorher (Legacy, byte-gleich)"], ersetze: [[SETTINGS, "  const schluessel = encodeURIComponent(streamKey())\n", "  const schluessel = \"-\"\n"]] },
  { satz: "geteilt", ziel: ["geteilteAdresse: erste Kartenadresse ist der Traeger","geteilteAdresse: andere erste Karte, anderer Traeger"], ersetze: [[SETTINGS, "  for (const a of kartenAdressen || []) {", "  for (const a of [...(kartenAdressen || [])].reverse()) {"]] },
  { satz: "geteilt", ziel: ["geteilteAdresse: ohne Kartenadresse leer","geteilteAdresse: ohne Verzeichnis leer","ohne Manifest bleibt der geteilte Schluessel, wie er ist"], ersetze: [[SETTINGS, "    if (!erster) erster = adresse\n  }\n  return erster\n", "    if (!erster) erster = adresse\n  }\n  return erster || assetUrl(GETEILT_RAUM, sha, name, { release: \"beneos_bm_0001\", variant: \"4k\" })\n"]] },
  { satz: "geteilt", ziel: ["ohne Pruefsumme kommt die Kartenadresse","und nicht die geteilte"], ersetze: [[SETTINGS, "  if (istGeteilterRaum(release, variant)) {", "  if (String(release) === GETEILT_RAUM) {"]] },
  { satz: "geteilt", ziel: ["eine Karte bleibt eine Karte","Kartenadresse byte-gleich","Kartenplatzhalter byte-gleich","eine Kartenadresse bleibt eine Karte","eine geteilte Datei behaelt bei AUS den Kartenschluessel","eine Karte kommt zurueck wie vorher (Legacy, byte-gleich)"], ersetze: [[SETTINGS, "  if (istGeteilterRaum(release, variant)) {", "  if (istGeteilterRaum(release, variant) || String(release).startsWith(\"beneos_bm\")) {"]] },
  { satz: "geteilt", ziel: ["eine Kreatur bleibt eine Kreatur","Kreaturadresse byte-gleich","eine Kreaturenadresse bleibt eine Kreatur"], ersetze: [[SETTINGS, "  if (istKreatur(release)) {\n    return [\"c\"", "  if (istKreatur(release) && false) {\n    return [\"c\""]] },
  { satz: "geteilt", ziel: ["ein Gegenstand bleibt ein Gegenstand","Beuteadresse byte-gleich","eine Beuteadresse bleibt Beute"], ersetze: [[SETTINGS, "  if (istBeute(release)) {\n    return [\"l\"", "  if (istBeute(release) && false) {\n    return [\"l\""]] },
  { satz: "geteilt", ziel: ["geteilteAdresse: erste Kartenadresse ist der Traeger","geteilteAdresse: andere erste Karte, anderer Traeger","geteilteAdresse: eine Karte mit unbrauchbarer Variante wird uebersprungen","eine Kartenadresse bleibt eine Karte","eine geteilte Datei behaelt bei AUS den Kartenschluessel"], ersetze: [[SETTINGS, "    if (teile[0] === \"a\" && teile.length >= 5) {", "    if (teile[0] === \"x\" && teile.length >= 5) {"]] },
  { satz: "geteilt", ziel: ["eine Kreaturenadresse bleibt eine Kreatur"], ersetze: [[SETTINGS, "    if (teile[0] === \"c\" && teile.length >= 4) {", "    if (teile[0] === \"x\" && teile.length >= 4) {"]] },
  { satz: "geteilt", ziel: ["eine Beuteadresse bleibt Beute"], ersetze: [[SETTINGS, "    if (teile[0] === \"l\" && teile.length >= 4) {", "    if (teile[0] === \"x\" && teile.length >= 4) {"]] },
  { satz: "geteilt", ziel: ["die alte Form ohne Release wird abgewiesen","acht Segmente werden abgewiesen","sechs Segmente werden abgewiesen","eine Variante ohne Pruefsummenform wird abgewiesen","Grossbuchstaben in der Pruefsumme werden abgewiesen","eine Kreatur als Traeger wird abgewiesen","ein leerer Traeger wird abgewiesen","eine fremde Adresse bekommt null","eine fremde Adresse in der neuen Form ohne Pruefsumme bekommt null","Variante \".\": der Platzhalter wird nicht zerlegt","Variante \"..\": der Platzhalter wird nicht zerlegt"], ersetze: [[SETTINGS, "    if (teile[0] === \"s\" && teile[4] === GETEILT_RAUM && teile.length === 7) {", "    if (teile[0] === \"s\" && teile.includes(GETEILT_RAUM)) {"], [SETTINGS, "      if (!/^[a-f0-9]{64}$/.test(sha)) return null\n      const traeger", "      if (!/^.+$/.test(sha)) return null\n      const traeger"], [SETTINGS, "      if (!istTraeger(traeger)) return null\n      return {\n        raum: \"geteilt\",", "      return {\n        raum: \"geteilt\","]] },
  { satz: "geteilt", ziel: ["eine Variante ohne Pruefsummenform wird abgewiesen","Grossbuchstaben in der Pruefsumme werden abgewiesen"], ersetze: [[SETTINGS, "      if (!/^[a-f0-9]{64}$/.test(sha)) return null\n      const traeger", "      if (!/^.+$/.test(sha)) return null\n      const traeger"]] },
  { satz: "geteilt", ziel: ["keine Kundeneinstellung nennt den Vorrat"], ersetze: [[SETTINGS, "  offlineGeteilt: \"beneos-stream-offline-shared\",\n", "  offlineGeteilt: \"beneos-stream-offline-shared\",\n  geteilterVorrat: \"beneos-stream-shared-store\",\n"]] },
  { satz: "geteilt", ziel: ["[Struktur] die Abrufschicht liest keine Einstellung zum Vorrat"], ersetze: [[FETCH, "const GETEILTER_VORRAT_AN = false\n", "const GETEILTER_VORRAT_AN = false\nconst vorratLesen = () => SETTING.geteiltVorrat\n"]] },
  { satz: "geteilt", ziel: ["eine geteilte Datei behaelt bei AUS den Kartenschluessel","eine geteilte Adresse ergibt den geteilten Schluessel","ohne bekannte Pruefsumme: der Kartenschluessel, auch bei AN","mit Pruefsumme, Schalter AUS (ausgeliefert): der Kartenschluessel bleibt","mit Pruefsumme, Schalter AN: der geteilte Schluessel","bei AN idempotent: ein Schluessel bleibt ein Schluessel","bei AN haengt der Vergleich am Pfad, eine Abfrage stoert nicht","und behaelt bei AN ihren Kartenschluessel","und er nennt kein Release","eine Kartenadresse behaelt ihren Schluessel (Legacy, byte-gleich)","mit Manifest wird daraus die siebenteilige Adresse des Traegers","eine Karte kommt zurueck wie vorher (Legacy, byte-gleich)"], ersetze: [[FETCH, "  return `${VORRAT_URSPRUNG}/a/${encodeURIComponent(quelle.release)}", "  return `${VORRAT_URSPRUNG}/k/${encodeURIComponent(quelle.release)}"]] },
  { satz: "geteilt", ziel: ["ein Name mit Leerzeichen: kein Dreiklang"], ersetze: [[FETCH, "!/^[A-Za-z0-9._-]+$/.test(name)", "!/^[A-Za-z0-9._ -]+$/.test(name)"]] },
  // ---------------------------------------------------------------- bilder
  // Die Flaechenliste.
  { satz: "bilder", ziel: ["die sechs render-Haken sind die gemessenen","der stumme Name renderItemSheetV2 ist nicht angemeldet"], ersetze: [[BILDER, "  [\"renderItemSheet5e\", \"closeItemSheet5e\"],", "  [\"renderItemSheetV2\", \"closeItemSheetV2\"],"]] },
  { satz: "bilder", ziel: ["renderImagePopout hat seinen Schliesshaken"], ersetze: [[BILDER, "  [\"renderImagePopout\", \"closeImagePopout\"],", "  [\"renderImagePopout\", \"closeImagePopoutV2\"],"]] },
  { satz: "bilder", ziel: ["genau zwoelf Haken","sechs davon render, sechs schliessen","die sechs render-Haken sind die gemessenen"], ersetze: [[BILDER, "  [\"renderActorSheetV2\", \"closeActorSheetV2\"],", ""]] },
  { satz: "bilder", ziel: ["genau zwoelf Haken","sechs davon render, sechs schliessen","die sechs render-Haken sind die gemessenen","kein Name steht zweimal"], ersetze: [[BILDER, "  [\"renderActorSheetV2\", \"closeActorSheetV2\"],", "  [\"renderActorSheetV2\", \"closeActorSheetV2\"],\n  [\"renderActorSheetV2\", \"closeActorSheetV2\"],"]] },
  { satz: "bilder", ziel: ["genau zwoelf Haken","sechs davon render, sechs schliessen","die sechs render-Haken sind die gemessenen","der stumme Name renderActorSheet ist nicht angemeldet"], ersetze: [[BILDER, "  [\"renderActorSheetV2\", \"closeActorSheetV2\"],", "  [\"renderActorSheetV2\", \"closeActorSheetV2\"],\n  [\"renderActorSheet\", \"closeActorSheet\"],"]] },
  { satz: "bilder", ziel: ["genau zwoelf Haken","sechs davon render, sechs schliessen","die sechs render-Haken sind die gemessenen","renderDocumentSheetV2 ist nicht angemeldet, es doppelte die anderen Zeilen"], ersetze: [[BILDER, "  [\"renderActorSheetV2\", \"closeActorSheetV2\"],", "  [\"renderActorSheetV2\", \"closeActorSheetV2\"],\n  [\"renderDocumentSheetV2\", \"closeDocumentSheetV2\"],"]] },
  { satz: "bilder", ziel: ["die sechs render-Haken sind die gemessenen","der stumme Name renderJournalSheet ist nicht angemeldet","die Toradresse wird eine Blob-Adresse","die Platzhalterform wird eine Blob-Adresse","abgerufen wird die Toradresse von heute, auch fuer die Platzhalterform","zwei Bilder gehalten"], ersetze: [[BILDER, "  [\"renderJournalEntrySheet\", \"closeJournalEntrySheet\"],", "  [\"renderJournalSheet\", \"closeJournalSheet\"],"]] },
  { satz: "bilder", ziel: ["renderJournalEntrySheet hat seinen Schliesshaken","kein Name steht zweimal","der close-Haken gibt beide frei"], ersetze: [[BILDER, "  [\"renderJournalEntrySheet\", \"closeJournalEntrySheet\"],", "  [\"renderJournalEntrySheet\", \"closeJournalEntryPageSheet\"],"]] },
  { satz: "bilder", ziel: ["renderActorSheetV2 hat seinen Schliesshaken","renderItemSheet5e hat seinen Schliesshaken","renderJournalEntryPageSheet hat seinen Schliesshaken"], ersetze: [[BILDER, "  [\"renderJournalEntryPageSheet\", \"closeJournalEntryPageSheet\"],", "  [\"renderJournalEntryPageSheet\", \"closeJournalPageSheet\"],"], [BILDER, "  [\"renderActorSheetV2\", \"closeActorSheetV2\"],", "  [\"renderActorSheetV2\", \"closeActorSheet\"],"], [BILDER, "  [\"renderItemSheet5e\", \"closeItemSheet5e\"],", "  [\"renderItemSheet5e\", \"closeItemSheet\"],"]] },
  { satz: "bilder", ziel: ["genau zwoelf Haken","sechs davon render, sechs schliessen","die sechs render-Haken sind die gemessenen","der stumme Name renderItemSheet ist nicht angemeldet","renderApplicationV2 ist nicht angemeldet, es doppelte die anderen Zeilen","renderHandlebarsApplication ist nicht angemeldet, es doppelte die anderen Zeilen","renderDocumentSheet5e ist nicht angemeldet, es doppelte die anderen Zeilen"], ersetze: [[BILDER, "  [\"renderImagePopout\", \"closeImagePopout\"],", "  [\"renderImagePopout\", \"closeImagePopout\"],\n  [\"renderItemSheet\", \"closeItemSheet\"],\n  [\"renderApplicationV2\", \"closeApplicationV2\"],\n  [\"renderHandlebarsApplication\", \"closeHandlebarsApplication\"],\n  [\"renderDocumentSheet5e\", \"closeDocumentSheet5e\"],"]] },
  { satz: "bilder", ziel: ["die Naht ist da"], ersetze: [[BILDER, "export const flaechenRiegelFuerPruefsatz = flaechenRiegel", "const flaechenRiegelFuerPruefsatz = flaechenRiegel"]] },
  // Der Riegel.
  { satz: "bilder", ziel: ["genau zwoelf Haken","sechs davon render, sechs schliessen","die sechs render-Haken sind die gemessenen","renderImagePopout hat seinen Schliesshaken","renderImagePopout faellt nicht unter den Riegel"], ersetze: [[BILDER, "const VERBOTEN = /Directory|Sidebar|FilePicker/i", "const VERBOTEN = /Directory|Sidebar|FilePicker|Popout/i"]] },
  { satz: "bilder", ziel: ["der Riegel weist renderItemDirectory5e ab","der Riegel weist renderActorDirectory ab","der Riegel prueft auch den close-Namen","Gross und klein sind fuer den Riegel gleich"], ersetze: [[BILDER, "const VERBOTEN = /Directory|Sidebar|FilePicker/i", "const VERBOTEN = /Sidebar|FilePicker/i"]] },
  { satz: "bilder", ziel: ["Gross und klein sind fuer den Riegel gleich"], ersetze: [[BILDER, "const VERBOTEN = /Directory|Sidebar|FilePicker/i", "const VERBOTEN = /Directory|Sidebar|FilePicker/"]] },
  { satz: "bilder", ziel: ["der Riegel weist renderSidebarTab ab"], ersetze: [[BILDER, "const VERBOTEN = /Directory|Sidebar|FilePicker/i", "const VERBOTEN = /Directory|FilePicker/i"]] },
  { satz: "bilder", ziel: ["der Riegel weist renderFilePicker ab"], ersetze: [[BILDER, "const VERBOTEN = /Directory|Sidebar|FilePicker/i", "const VERBOTEN = /Directory|Sidebar/i"]] },
  { satz: "bilder", ziel: ["genau zwoelf Haken","sechs davon render, sechs schliessen","die sechs render-Haken sind die gemessenen","renderActorSheetV2 hat seinen Schliesshaken","renderItemSheet5e hat seinen Schliesshaken","renderJournalEntryPageSheet hat seinen Schliesshaken","renderJournalEntrySheet hat seinen Schliesshaken","renderActorSheetV2 faellt nicht unter den Riegel","renderItemSheet5e faellt nicht unter den Riegel","renderJournalEntryPageSheet faellt nicht unter den Riegel","renderJournalEntrySheet faellt nicht unter den Riegel","die Toradresse wird eine Blob-Adresse","die Platzhalterform wird eine Blob-Adresse","abgerufen wird die Toradresse von heute, auch fuer die Platzhalterform","zwei Bilder gehalten"], ersetze: [[BILDER, "const VERBOTEN = /Directory|Sidebar|FilePicker/i", "const VERBOTEN = /Directory|Sidebar|FilePicker|Sheet/i"]] },
  { satz: "bilder", ziel: ["der Riegel prueft auch den close-Namen"], ersetze: [[BILDER, "  return VERBOTEN.test(renderHaken) || VERBOTEN.test(schliessHaken)", "  return VERBOTEN.test(renderHaken)"]] },
  { satz: "bilder", ziel: ["[Struktur] der Einbau fragt den Riegel je Paar, bevor er anmeldet"], ersetze: [[BILDER, "    if (flaechenRiegel(renderHaken, schliessHaken)) {", "    if (false) {"]] },
  // Was ein gefeuerter Haken tut.
  { satz: "bilder", ziel: ["die Toradresse wird eine Blob-Adresse","die Platzhalterform wird eine Blob-Adresse","abgerufen wird die Toradresse von heute, auch fuer die Platzhalterform","zwei Bilder gehalten"], ersetze: [[BILDER, "      beneosBildAusVorrat(wurzel, app).catch(", "      Promise.resolve().catch("]] },
  { satz: "bilder", ziel: ["der close-Haken gibt beide frei"], ersetze: [[BILDER, "    Hooks.on(schliessHaken, (app) => { allesLoslassen(app) })", "    Hooks.on(schliessHaken, (app) => { })"]] },
  { satz: "bilder", ziel: ["die Platzhalterform wird eine Blob-Adresse","abgerufen wird die Toradresse von heute, auch fuer die Platzhalterform","zwei Bilder gehalten"], ersetze: [[BILDER, "  if (istPlatzhalter(adresse)) return !!zerlegeAdresse(adresse)\n", "  if (istPlatzhalter(adresse)) return false\n"]] },
  { satz: "bilder", ziel: ["eine fremde Adresse bleibt, wie sie ist","abgerufen wird die Toradresse von heute, auch fuer die Platzhalterform","zwei Bilder gehalten"], ersetze: [[BILDER, "  return ours(adresse) && !!zerlegeAdresse(adresse)", "  return !!zerlegeAdresse(adresse)"]] },
  { satz: "bilder", ziel: ["die Platzhalterform wird eine Blob-Adresse","abgerufen wird die Toradresse von heute, auch fuer die Platzhalterform","zwei Bilder gehalten"], ersetze: [[BILDER, "    const abrufen = t ? assetUrl(t.release, t.variant, t.pfad, t.traeger) : adresse", "    const abrufen = adresse"]] },
  { satz: "bilder", ziel: ["die Toradresse wird eine Blob-Adresse","die Platzhalterform wird eine Blob-Adresse","zwei Bilder gehalten"], ersetze: [[BILDER, "const BILDARTEN = /^image\\/(webp|png|jpe?g|gif|avif)$/i", "const BILDARTEN = /^image\\/(png|jpe?g)$/i"]] },
  { satz: "bilder", ziel: ["der close-Haken gibt beide frei"], ersetze: [[BILDER, "      try { URL.revokeObjectURL(eintrag.blob) } catch (_) { /* schon weg */ }\n    }\n    bildBlobs.delete(adresse)\n", "      try { URL.revokeObjectURL(eintrag.blob) } catch (_) { /* schon weg */ }\n    }\n"]] },
  // Der Kopf (Dokumentproben).
  { satz: "bilder", ziel: ["[Dokument] der Kopf behauptet nicht mehr, Klappkarten seien aussen vor","[Dokument] der Kopf nennt stattdessen, seit wann sie mitgehen"], ersetze: [[BILDER, " * **Klappkarten gehen seit dem 08.11.2026 mit", " * **Keine Klappkarten. Sie gehen seit dem 08.11.2026 mit"]] },
  { satz: "bilder", ziel: ["[Dokument] der Kopf nennt stattdessen, seit wann sie mitgehen"], ersetze: [[BILDER, " * **Klappkarten gehen seit dem 08.11.2026 mit", " * **Klappkarten gehen seit dem 09.11.2026 mit"]] },
  { satz: "bilder", ziel: ["[Dokument] der Kopf nennt die Grenze \"Kein `<video>`\" weiter"], ersetze: [[BILDER, " * **Kein `<video>`:**", " * **Kein Video:**"]] },
  { satz: "bilder", ziel: ["[Dokument] der Kopf nennt die Grenze \"Keine Listen\" weiter"], ersetze: [[BILDER, " * **Keine Listen**", " * **Listen nicht**"]] },
  { satz: "bilder", ziel: ["[Dokument] der Kopf nennt die Grenze \"Keine Bearbeitenflaeche\" weiter"], ersetze: [[BILDER, " * **Keine Bearbeitenflaeche**", " * **Kein Editor**"]] },
  // ersatzbild: der Abrufersatz in stream-fetch.mjs, die Dateien unter ui/, der Erzeuger.
  { satz: "ersatzbild", ziel: ["denied journal: es kommen die Bytes von beneos_stream_denied_journal.webp","offline journal: es kommen die Bytes von beneos_stream_offline_journal.webp","denied/journal: die Lage passt zur Rolle","offline/journal: die Lage passt zur Rolle","[Dokument] die Formentabelle des Erzeugers nennt fuer journal die gelieferten Masse"], luecke: true, ersetze: [[FETCH, '  if (/-journal\\.(webp|png|jpe?g)$/.test(pfad)) return "journal"', '  if (/-journal\\.(webp|png|jpe?g)$/.test(pfad)) return "card"']] },
  { satz: "ersatzbild", ziel: ["denied card: es kommen die Bytes von beneos_stream_denied_card.webp","offline card: es kommen die Bytes von beneos_stream_offline_card.webp","kreatur-back.webp bekommt die Form card","kreatur_card.jpg bekommt die Form card","offline: es sind die Bytes von beneos_stream_offline_card.webp","denied/card: die Lage passt zur Rolle","offline/card: die Lage passt zur Rolle","[Dokument] die Formentabelle des Erzeugers nennt fuer card die gelieferten Masse"], ersetze: [[FETCH, '  if (/[-_](front|back|card)\\.(webp|png|jpe?g)$/.test(pfad)) return "card"', '  if (/[-_](front|back|card)\\.(webp|png|jpe?g)$/.test(pfad)) return "journal"']] },
  { satz: "ersatzbild", ziel: ["kreatur-back.webp bekommt die Form card"], luecke: true, ersetze: [[FETCH, "(front|back|card)", "(front|card)"]] },
  { satz: "ersatzbild", ziel: ["kreatur_avatar.webp bekommt die Form token"], luecke: true, ersetze: [[FETCH, "(token|top|avatar|icon)", "(token|top|icon)"]] },
  { satz: "ersatzbild", ziel: ["kreatur-icon.jpeg bekommt die Form token"], luecke: true, ersetze: [[FETCH, '  if (/[-_](token|top|avatar|icon)\\.(webp|png|jpe?g)$/.test(pfad)) return "token"', '  if (/[-_](token|top|avatar|icon)\\.(webp|png)$/.test(pfad)) return "token"']] },
  { satz: "ersatzbild", ziel: ["KREATUR-TOKEN.WEBP bekommt die Form token"], luecke: true, ersetze: [[FETCH, '  const pfad = String(url).split("?")[0].toLowerCase()', '  const pfad = String(url).split("?")[0]']] },
  { satz: "ersatzbild", ziel: ["kreatur-token.webp?v=2 bekommt die Form token"], luecke: true, ersetze: [[FETCH, '  const pfad = String(url).split("?")[0].toLowerCase()', '  const pfad = String(url).toLowerCase()']] },
  { satz: "ersatzbild", ziel: ["karte.webp bekommt die Form journal"], luecke: true, ersetze: [[FETCH, '  return "journal"\n}\n\n/**\n * Bekommt diese Adresse', '  return "token"\n}\n\n/**\n * Bekommt diese Adresse']] },
  { satz: "ersatzbild", ziel: ["kreatur_card.jpg bekommt die Form card","kreatur-icon.jpeg bekommt die Form token"], luecke: true, ersetze: [[FETCH, "  return /\\.(webp|png|jpe?g|svg)(\\?|$)/i.test(String(url))", "  return /\\.(webp|png|svg)(\\?|$)/i.test(String(url))"]] },
  { satz: "ersatzbild", ziel: ["liegt die Datei wieder da, kommt sie beim naechsten Abruf an","denied journal: Inhaltstyp image/webp","denied journal: es kommen die Bytes von beneos_stream_denied_journal.webp","denied card: Inhaltstyp image/webp","denied card: es kommen die Bytes von beneos_stream_denied_card.webp","denied token: Inhaltstyp image/webp","denied token: es kommen die Bytes von beneos_stream_denied_token.webp","offline journal: Inhaltstyp image/webp","offline journal: es kommen die Bytes von beneos_stream_offline_journal.webp","offline card: Inhaltstyp image/webp","offline card: es kommen die Bytes von beneos_stream_offline_card.webp","offline token: Inhaltstyp image/webp","offline token: es kommen die Bytes von beneos_stream_offline_token.webp","der Ersatz liegt im Vorrat: ein zweites Journalbild holt die Datei nicht neu","kreatur-back.webp bekommt die Form card","kreatur_card.jpg bekommt die Form card","kreatur-top.png bekommt die Form token","kreatur_avatar.webp bekommt die Form token","kreatur-icon.jpeg bekommt die Form token","KREATUR-TOKEN.WEBP bekommt die Form token","kreatur-token.webp?v=2 bekommt die Form token","karte.webp bekommt die Form journal","offline: es sind die Bytes von beneos_stream_offline_card.webp","denied/journal: WebP in der Form VP8X oder VP8L","denied/journal: traegt einen Alphakanal","denied/journal: traegt ein Bild und nicht nur einen Kopf","denied/journal: die Lage passt zur Rolle","denied/card: WebP in der Form VP8X oder VP8L","denied/card: traegt einen Alphakanal","denied/card: traegt ein Bild und nicht nur einen Kopf","denied/card: die Lage passt zur Rolle","denied/token: WebP in der Form VP8X oder VP8L","denied/token: traegt einen Alphakanal","denied/token: traegt ein Bild und nicht nur einen Kopf","offline/journal: WebP in der Form VP8X oder VP8L","offline/journal: traegt einen Alphakanal","offline/journal: traegt ein Bild und nicht nur einen Kopf","offline/journal: die Lage passt zur Rolle","offline/card: WebP in der Form VP8X oder VP8L","offline/card: traegt einen Alphakanal","offline/card: traegt ein Bild und nicht nur einen Kopf","offline/card: die Lage passt zur Rolle","offline/token: WebP in der Form VP8X oder VP8L","offline/token: traegt einen Alphakanal","offline/token: traegt ein Bild und nicht nur einen Kopf","[Dokument] die Formentabelle des Erzeugers nennt fuer journal die gelieferten Masse","[Dokument] die Formentabelle des Erzeugers nennt fuer card die gelieferten Masse","[Dokument] die Formentabelle des Erzeugers nennt fuer token die gelieferten Masse"], ersetze: [[FETCH, "const ERSATZ_PFAD = `modules/${MODULE_ID}/ui/beneos_stream_`", "const ERSATZ_PFAD = `modules/${MODULE_ID}/ui/stream_`"]] },
  { satz: "ersatzbild", ziel: ["liegt die Datei wieder da, kommt sie beim naechsten Abruf an","denied journal: Inhaltstyp image/webp","denied journal: es kommen die Bytes von beneos_stream_denied_journal.webp","denied card: Inhaltstyp image/webp","denied card: es kommen die Bytes von beneos_stream_denied_card.webp","denied token: Inhaltstyp image/webp","denied token: es kommen die Bytes von beneos_stream_denied_token.webp","offline journal: Inhaltstyp image/webp","offline journal: es kommen die Bytes von beneos_stream_offline_journal.webp","offline card: Inhaltstyp image/webp","offline card: es kommen die Bytes von beneos_stream_offline_card.webp","offline token: Inhaltstyp image/webp","offline token: es kommen die Bytes von beneos_stream_offline_token.webp","der Ersatz liegt im Vorrat: ein zweites Journalbild holt die Datei nicht neu","kreatur-back.webp bekommt die Form card","kreatur_card.jpg bekommt die Form card","kreatur-top.png bekommt die Form token","kreatur_avatar.webp bekommt die Form token","kreatur-icon.jpeg bekommt die Form token","KREATUR-TOKEN.WEBP bekommt die Form token","kreatur-token.webp?v=2 bekommt die Form token","karte.webp bekommt die Form journal","offline: es sind die Bytes von beneos_stream_offline_card.webp","denied/journal: WebP in der Form VP8X oder VP8L","denied/journal: traegt einen Alphakanal","denied/journal: traegt ein Bild und nicht nur einen Kopf","denied/journal: die Lage passt zur Rolle","denied/card: WebP in der Form VP8X oder VP8L","denied/card: traegt einen Alphakanal","denied/card: traegt ein Bild und nicht nur einen Kopf","denied/card: die Lage passt zur Rolle","denied/token: WebP in der Form VP8X oder VP8L","denied/token: traegt einen Alphakanal","denied/token: traegt ein Bild und nicht nur einen Kopf","offline/journal: WebP in der Form VP8X oder VP8L","offline/journal: traegt einen Alphakanal","offline/journal: traegt ein Bild und nicht nur einen Kopf","offline/journal: die Lage passt zur Rolle","offline/card: WebP in der Form VP8X oder VP8L","offline/card: traegt einen Alphakanal","offline/card: traegt ein Bild und nicht nur einen Kopf","offline/card: die Lage passt zur Rolle","offline/token: WebP in der Form VP8X oder VP8L","offline/token: traegt einen Alphakanal","offline/token: traegt ein Bild und nicht nur einen Kopf","[Dokument] die Formentabelle des Erzeugers nennt fuer journal die gelieferten Masse","[Dokument] die Formentabelle des Erzeugers nennt fuer card die gelieferten Masse","[Dokument] die Formentabelle des Erzeugers nennt fuer token die gelieferten Masse"], luecke: true, ersetze: [[FETCH, "${ERSATZ_PFAD}${ursache}_${form}.webp", "${ERSATZ_PFAD}${form}_${ursache}.webp"]] },
  { satz: "ersatzbild", ziel: ["fehlt die Ersatzdatei, kommt ein GIF statt WebP","der Bildpunkt ist das GIF von 42 Byte","liegt die Datei wieder da, kommt sie beim naechsten Abruf an","denied token: es kommen die Bytes von beneos_stream_denied_token.webp","kreatur-top.png bekommt die Form token","kreatur_avatar.webp bekommt die Form token","kreatur-icon.jpeg bekommt die Form token","KREATUR-TOKEN.WEBP bekommt die Form token","kreatur-token.webp?v=2 bekommt die Form token","denied/token: WebP in der Form VP8X oder VP8L","denied/token: traegt einen Alphakanal","denied/token: traegt ein Bild und nicht nur einen Kopf","denied und offline token haben dieselben Masse","[Dokument] die Formentabelle des Erzeugers nennt fuer token die gelieferten Masse"], luecke: true, ersetze: [[FETCH, "    if (!antwort.ok) throw new Error(`HTTP ${antwort.status}`)\n", "\n"]] },
  { satz: "ersatzbild", ziel: ["liegt die Datei wieder da, kommt sie beim naechsten Abruf an","denied token: Inhaltstyp image/webp","denied token: es kommen die Bytes von beneos_stream_denied_token.webp","kreatur-top.png bekommt die Form token","kreatur_avatar.webp bekommt die Form token","kreatur-icon.jpeg bekommt die Form token","KREATUR-TOKEN.WEBP bekommt die Form token","kreatur-token.webp?v=2 bekommt die Form token","denied/token: WebP in der Form VP8X oder VP8L","denied/token: traegt einen Alphakanal","denied/token: traegt ein Bild und nicht nur einen Kopf","denied und offline token haben dieselben Masse","[Dokument] die Formentabelle des Erzeugers nennt fuer token die gelieferten Masse"], luecke: true, ersetze: [[FETCH, "  liegt.catch(() => { ersatzVorrat.delete(schluessel) })", "  liegt.catch(() => {})"]] },
  { satz: "ersatzbild", ziel: ["der Ersatz liegt im Vorrat: ein zweites Journalbild holt die Datei nicht neu"], luecke: true, ersetze: [[FETCH, "  if (liegt) return liegt\n", "\n"]] },
  { satz: "ersatzbild", ziel: ["auch dann traegt die Antwort die Ursache","denied journal: Kopfzeile x-beneos-ersatz","denied card: Kopfzeile x-beneos-ersatz","denied token: Kopfzeile x-beneos-ersatz","offline journal: Kopfzeile x-beneos-ersatz","offline card: Kopfzeile x-beneos-ersatz","offline token: Kopfzeile x-beneos-ersatz","offline: ein Bild bekommt das Ersatzbild offline"], luecke: true, ersetze: [[FETCH, '    "x-beneos-ersatz": ursache,', '    "x-beneos-ersatz": "1",']] },
  { satz: "ersatzbild", ziel: ["denied journal: Kopfzeile x-beneos-denied","denied journal: keine Kopfzeile x-beneos-offline","denied card: Kopfzeile x-beneos-denied","denied card: keine Kopfzeile x-beneos-offline","denied token: Kopfzeile x-beneos-denied","denied token: keine Kopfzeile x-beneos-offline"], ersetze: [[FETCH, '    [ursache === "offline" ? "x-beneos-offline" : "x-beneos-denied"]: "1",', '    "x-beneos-offline": "1",']] },
  { satz: "ersatzbild", ziel: ["denied journal: Inhaltstyp image/webp","denied card: Inhaltstyp image/webp","denied token: Inhaltstyp image/webp","offline journal: Inhaltstyp image/webp","offline card: Inhaltstyp image/webp","offline token: Inhaltstyp image/webp"], ersetze: [[FETCH, '    "Content-Type": "image/webp",\n    "x-beneos-ersatz"', '    "Content-Type": "image/png",\n    "x-beneos-ersatz"']] },
  { satz: "ersatzbild", ziel: ["fehlt die Ersatzdatei, kommt ein GIF statt WebP"], luecke: true, ersetze: [[FETCH, '      headers: { ...kopf, "Content-Type": "image/gif" },', "      headers: kopf,"]] },
  { satz: "ersatzbild", ziel: ["auch dann HTTP 200, damit PIXI kein Gefahrensymbol malt"], luecke: true, ersetze: [[FETCH, '    return new Response(PIXEL, {\n      status: 200,\n      headers: { ...kopf', '    return new Response(PIXEL, {\n      status: 404,\n      headers: { ...kopf']] },
  { satz: "ersatzbild", ziel: ["offline journal: nichts geworfen","offline journal: Inhaltstyp image/webp","offline journal: Kopfzeile x-beneos-ersatz","offline journal: Kopfzeile x-beneos-offline","offline journal: keine Kopfzeile x-beneos-denied","offline journal: es kommen die Bytes von beneos_stream_offline_journal.webp","offline card: nichts geworfen","offline card: Inhaltstyp image/webp","offline card: Kopfzeile x-beneos-ersatz","offline card: Kopfzeile x-beneos-offline","offline card: keine Kopfzeile x-beneos-denied","offline card: es kommen die Bytes von beneos_stream_offline_card.webp","offline token: nichts geworfen","offline token: Inhaltstyp image/webp","offline token: Kopfzeile x-beneos-ersatz","offline token: Kopfzeile x-beneos-offline","offline token: keine Kopfzeile x-beneos-denied","offline token: es kommen die Bytes von beneos_stream_offline_token.webp","offline/journal: WebP in der Form VP8X oder VP8L","offline/journal: traegt einen Alphakanal","offline/journal: traegt ein Bild und nicht nur einen Kopf","offline/journal: die Lage passt zur Rolle","offline/card: WebP in der Form VP8X oder VP8L","offline/card: traegt einen Alphakanal","offline/card: traegt ein Bild und nicht nur einen Kopf","offline/card: die Lage passt zur Rolle","offline/token: WebP in der Form VP8X oder VP8L","offline/token: traegt einen Alphakanal","offline/token: traegt ein Bild und nicht nur einen Kopf","denied und offline journal haben dieselben Masse","denied und offline card haben dieselben Masse","denied und offline token haben dieselben Masse"], luecke: true, ersetze: [[FETCH, '          return await ersatzAntwort(url, "offline", init)\n        }\n        throw err', '          throw err\n        }\n        throw err']] },
  { satz: "ersatzbild", ziel: ["ein Netzfehler bei einer Steuerdatei wird geworfen"], luecke: true, ersetze: [[FETCH, '        if (!measuring && istBild(url)) {\n          count("ersatz-netz")', '        if (!measuring) {\n          count("ersatz-netz")']] },
  // stre-T-220: der Netzfehler-Zweig ruft die Meldestelle, nur fuer Bilder und nie im Messmodus.
  { satz: "ersatzbild", ziel: ["Netzfehler auf einem Bild: ein Hinweis","neue Szene, erstes Netzfehler-Ersatzbild: wieder ein Hinweis","Gegenprobe nach dem Messmodus: derselbe Netzfehler meldet wieder"], ersetze: [[FETCH, '          meldeAusfall("netz", url)\n', '']] },
  { satz: "ersatzbild", ziel: ["Netzfehler auf einem Video: kein Hinweis"], ersetze: [[FETCH, '        if (!measuring && istBild(url)) {\n          count("ersatz-netz")\n', '        meldeAusfall("netz", url)\n        if (!measuring && istBild(url)) {\n          count("ersatz-netz")\n']] },
  { satz: "ersatzbild", ziel: ["Netzfehler auf einer Steuerdatei: kein Hinweis"], ersetze: [[FETCH, '        if (!measuring && istBild(url)) {\n          count("ersatz-netz")\n', '        if (!measuring && (istBild(url) || url.includes(".json"))) {\n          count("ersatz-netz")\n']] },
  { satz: "ersatzbild", ziel: ["Messmodus: kein Hinweis"], ersetze: [[FETCH, '        if (!measuring && istBild(url)) {\n          count("ersatz-netz")\n', '        if (istBild(url)) {\n          count("ersatz-netz")\n']] },
  { satz: "ersatzbild", ziel: ["keine Meldung offline auf diesem Weg"], ersetze: [[FETCH, '          meldeAusfall("netz", url)\n', '          meldeAusfall("offline", url)\n']] },
  { satz: "ersatzbild", ziel: ["zweites Netzfehler-Ersatzbild derselben Szene: kein weiterer Hinweis"], ersetze: [[HINWEIS, "  if (gemeldet.has(grund)) return false\n", "\n"]] },
  { satz: "ersatzbild", ziel: ["neue Szene, erstes Netzfehler-Ersatzbild: wieder ein Hinweis"], ersetze: [[HINWEIS, '    gemeldet.delete("netz")\n', '']] },
  { satz: "ersatzbild", ziel: ["Spieler: kein Hinweis"], ersetze: [[HINWEIS, '  if (grund === "netz" && !globalThis.game?.user?.isGM) return false\n', '']] },
  // stre-T-222: der Abrufersatz merkt das Ersatzbild offline zum Verwerfen, nie denied, Video, Steuerdatei, Messmodus.
  { satz: "ersatzbild", ziel: ["Netzfehler auf einem Bild: gemerkt"], ersetze: [[FETCH, '          if (!fuerOberflaeche(init)) merkeErsatz(url)\n', '']] },
  { satz: "ersatzbild", ziel: ["offline: das Ersatzbild wird zum Verwerfen gemerkt (stre-T-222)"], ersetze: [[FETCH, '      if (!measuring && isOffline() && istBild(url) && !fuerOberflaeche(init)) merkeErsatz(url)\n', '']] },
  { satz: "ersatzbild", ziel: ["Abweisung (denied): nicht gemerkt"], ersetze: [[FETCH, '          return await ersatzAntwort(url, "denied", init)\n', '          merkeErsatz(url)\n          return await ersatzAntwort(url, "denied", init)\n']] },
  { satz: "ersatzbild", ziel: ["Netzfehler auf einem Video: nicht gemerkt","Netzfehler auf einer Steuerdatei: nicht gemerkt","Netzfehler im Messmodus: nicht gemerkt"], ersetze: [[FETCH, '        if (!measuring && istBild(url)) {\n          count("ersatz-netz")\n', '        merkeErsatz(url)\n        if (!measuring && istBild(url)) {\n          count("ersatz-netz")\n']] },
  // stre-T-222: stream-bilder verwendet ein Ersatzbild offline nicht wieder, ausser die Sitzung ist offline.
  { satz: "bilder", ziel: ["Ersatzbild, Sitzung nicht offline: der naechste Render holt frisch"], ersetze: [[BILDER, "  if (vorhanden?.ersatz && !isOffline()) {\n", "  if (false) {\n"]] },
  { satz: "bilder", ziel: ["Ersatzbild, Sitzung nicht offline: der naechste Render holt frisch"], ersetze: [[BILDER, "    eintrag.ersatz = ersatz\n", "\n"]] },
  { satz: "bilder", ziel: ["Ersatzbild, Sitzung offline: kein neuer Abruf"], ersetze: [[BILDER, "  if (vorhanden?.ersatz && !isOffline()) {\n", "  if (vorhanden?.ersatz) {\n"]] },
  { satz: "bilder", ziel: ["echtes Bild: der naechste Render holt nichts"], ersetze: [[BILDER, '    ersatz = !!antwort.headers?.get?.("x-beneos-offline")\n', "    ersatz = true\n"]] },
  // stre-T-222: stream-ersatz-speicher, Verwerfen beim Szenenabbau und bei der Rueckkehr aus offline.
  { satz: "ersatz-speicher", ziel: ["canvasTearDown: Ersatz wird entladen","canvasTearDown: danach zaehlt nichts mehr"], ersetze: [[SPEICHER, '  hooks.on("canvasTearDown", () => { verwirfErsatz() })\n', "\n"]] },
  { satz: "ersatz-speicher", ziel: ["canvasTearDown: danach zaehlt nichts mehr","zweiter Abbau ohne neuen Ersatz: das echte Bild bleibt geladen"], ersetze: [[SPEICHER, "  gemerkt.clear()\n", "\n"]] },
  { satz: "ersatz-speicher", ziel: ["Journalbild allein: kein Entladen ins Leere"], ersetze: [[SPEICHER, "    if (!inPixi(assets, url)) continue\n", "\n"]] },
  { satz: "ersatz-speicher", ziel: ["Journalbild ohne PIXI-Eintrag zaehlt nicht","Journalbild allein: kein Neuzeichnen"], ersetze: [[SPEICHER, "  for (const url of gemerkt) if (inPixi(assets, url)) n += 1\n", "  for (const url of gemerkt) n += 1\n"]] },
  { satz: "ersatz-speicher", ziel: ["degraded nach online pendelnd: kein Neuzeichnen","unbekannt nach online (Weltstart): kein Neuzeichnen"], ersetze: [[SPEICHER, '    if (next !== "online" || war !== "offline") {\n', '    if (next !== "online") {\n']] },
  { satz: "ersatz-speicher", ziel: ["Wechsel nach offline und degraded: kein Neuzeichnen"], ersetze: [[SPEICHER, '    if (next !== "online" || war !== "offline") {\n', '    if (war !== "offline") {\n']] },
  { satz: "ersatz-speicher", ziel: ["offline ueber degraded nach online: genau ein Neuzeichnen"], ersetze: [[SPEICHER, '      if (next === "degraded" && war === "offline") vorher = "offline"\n', "\n"]] },
  { satz: "ersatz-speicher", ziel: ["offline nach online ohne Ersatz: kein Neuzeichnen"], ersetze: [[SPEICHER, "    if (!ersatzZahl()) return\n", "\n"]] },
  { satz: "ersatz-speicher", ziel: ["Leinwand nicht bereit: noch kein Neuzeichnen"], ersetze: [[SPEICHER, "    if (!c?.ready) {\n", "    if (false) {\n"]] },
  { satz: "ersatz-speicher", ziel: ["nach canvasReady: das Neuzeichnen wird nachgeholt"], ersetze: [[SPEICHER, '      hooks.once("canvasReady", () => { wartet = false; zeichne() })\n', "\n"]] },
  { satz: "ersatz-speicher", ziel: ["zwei Rueckkehren waehrend des Zeichnens: nur ein Neuzeichnen"], ersetze: [[SPEICHER, "      if (wartet) return\n", "\n"]] },
  { satz: "ersatz-speicher", ziel: ["keine unbehandelte Ablehnung"], ersetze: [[SPEICHER, '      .catch((e) => console.warn("Beneos Stream | Ersatzbild nicht entladen:", String(e).slice(0, 120)))\n', "\n"]] },
  { satz: "ersatz-speicher", ziel: ["keine unbehandelte Ablehnung"], ersetze: [[SPEICHER, '      .catch((e) => console.warn("Beneos Stream | Neuzeichnen nach der Rueckkehr abgebrochen:", String(e).slice(0, 120)))\n', "\n"]] },
  { satz: "ersatz-speicher", ziel: ["ohne PIXI und ohne Einbau wirft nichts"], ersetze: [[SPEICHER, "  try { return !!assets?.loader?.promiseCache?.[url] } catch (_) { return false }\n", "  return !!assets.loader.promiseCache[url]\n"]] },
  { satz: "ersatz-speicher", ziel: ["[Struktur] stream-online.mjs fuehrt die Zustaende online, offline und degraded unter diesen Namen"], ersetze: [[ONLINE, 'offline: "offline"', 'offline: "getrennt"']] },
  { satz: "bilder", ziel: ["abgeloestes Ersatz-Blob: widerrufen, sobald sein Fenster schliesst"], ersetze: [[BILDER, "  abgeloest.add(eintrag)\n", "\n"]] },
  { satz: "bilder", ziel: ["abgeloestes Ersatz-Blob: widerrufen, sobald sein Fenster schliesst"], ersetze: [[BILDER, "      if (alt.halter.size) continue\n", "\n"]] },
  { satz: "bilder", ziel: ["abgeloestes Ersatz-Blob: widerrufen, sobald sein Fenster schliesst"], ersetze: [[BILDER, "    if (alt.halter.has(fenster) && !betroffen.includes(alt.adresse)) betroffen.push(alt.adresse)\n", "\n"]] },
  { satz: "ersatz-speicher", ziel: ["gemerkter Ersatz zaehlt 1","canvasTearDown: Ersatz wird entladen","offline nach online mit Ersatz: genau ein Neuzeichnen"], ersetze: [[SPEICHER, "  if (url) gemerkt.add(String(url))\n", "\n"]] },
  { satz: "ersatz-speicher", ziel: ["ohne gemerkten Ersatz: kein Entladen, auch wenn PIXI die Adresse kennt"], ersetze: [[SPEICHER, "  for (const url of gemerkt) {\n", "  for (const url of Object.keys(assets?.loader?.promiseCache || {})) {\n"]] },
  { satz: "ersatz-speicher", ziel: ["offline nach online mit Ersatz: genau ein Neuzeichnen","offline ueber degraded nach online: genau ein Neuzeichnen"], ersetze: [[SPEICHER, "    zeichne()\n  })\n", "  })\n"]] },
  { satz: "ersatz-speicher", ziel: ["zweites canvasReady: nicht noch einmal"], ersetze: [[SPEICHER, '      hooks.once("canvasReady", ', '      hooks.on("canvasReady", ']] },
  { satz: "ersatz-speicher", ziel: ["ein abgewiesenes Entladen haelt das naechste nicht auf"], ersetze: [[SPEICHER, "      .then(() => assets.unload(url))\n", "      .then(() => assets.unload([...gemerkt]))\n"]] },
  { satz: "ersatz-speicher", ziel: ["abgelehntes Neuzeichnen wird versucht","offline nach online mit Ersatz: genau ein Neuzeichnen"], ersetze: [[SPEICHER, "      .then(() => c.draw())\n", "      .then(() => null)\n"]] },
  { satz: "ersatzbild", ziel: ["ein gutes Bild: nicht gemerkt"], ersetze: [[FETCH, "    globalThis.fetch = async function beneosStreamFetch(input, init) {\n", "    globalThis.fetch = async function beneosStreamFetch(input, init) {\n      merkeErsatz(String(input?.url ?? input))\n"]] },
  // stre-T-222, Kalt-Review zum Diff: Oberflaechenabrufe nicht merken, Weltstart offline.
  { satz: "ersatzbild", ziel: ["offline: ein Video wird nicht gemerkt (stre-T-222)"], ersetze: [[FETCH, " && isOffline() && istBild(url) && !fuerOberflaeche(init)) merkeErsatz(url)\n", " && isOffline() && !fuerOberflaeche(init)) merkeErsatz(url)\n"]] },
  { satz: "ersatzbild", ziel: ["offline: ein Oberflaechenbild bekommt Ersatz, gemerkt wird es nicht (stre-T-222)"], ersetze: [[FETCH, " && istBild(url) && !fuerOberflaeche(init)) merkeErsatz(url)\n", " && istBild(url)) merkeErsatz(url)\n"]] },
  { satz: "ersatzbild", ziel: ["Netzfehler auf einem Oberflaechenbild: Ersatz ja, gemerkt nein"], ersetze: [[FETCH, "          if (!fuerOberflaeche(init)) merkeErsatz(url)\n", "          merkeErsatz(url)\n"]] },
  { satz: "ersatzbild", ziel: ["Netzfehler auf einem Oberflaechenbild: Ersatz ja, gemerkt nein","offline: ein Oberflaechenbild bekommt Ersatz, gemerkt wird es nicht (stre-T-222)"], ersetze: [[FETCH, "  return init?.beneosOberflaeche === true\n", "  return false\n"]] },
  { satz: "bilder", ziel: ["der Abruf eines Blattbildes traegt die Marke beneosOberflaeche"], ersetze: [[BILDER, "fetch(abrufen, { beneosOberflaeche: true })", "fetch(abrufen)"]] },
  { satz: "ersatz-speicher", ziel: ["Weltstart offline, dann Rueckkehr: genau ein Neuzeichnen"], ersetze: [[SPEICHER, "  let vorher = zustand()\n", "  let vorher = null\n"]] },
  { satz: "ersatzbild", ziel: ["ein abgewiesenes Video bekommt kein Ersatzbild","ein abgewiesenes Video behaelt die Antwort des Tores"], luecke: true, ersetze: [[FETCH, "        if (istBild(url)) {\n          beenden(0)", "        if (true) {\n          beenden(0)"]] },
  { satz: "ersatzbild", ziel: ["auch dann traegt die Antwort die Ursache","liegt die Datei wieder da, kommt sie beim naechsten Abruf an","denied journal: Kopfzeile x-beneos-ersatz","denied journal: Kopfzeile x-beneos-denied","denied journal: keine Kopfzeile x-beneos-offline","denied journal: es kommen die Bytes von beneos_stream_denied_journal.webp","denied card: Kopfzeile x-beneos-ersatz","denied card: Kopfzeile x-beneos-denied","denied card: keine Kopfzeile x-beneos-offline","denied card: es kommen die Bytes von beneos_stream_denied_card.webp","denied token: Kopfzeile x-beneos-ersatz","denied token: Kopfzeile x-beneos-denied","denied token: keine Kopfzeile x-beneos-offline","denied token: es kommen die Bytes von beneos_stream_denied_token.webp","kreatur-back.webp bekommt die Form card","kreatur_card.jpg bekommt die Form card","kreatur-top.png bekommt die Form token","kreatur_avatar.webp bekommt die Form token","kreatur-icon.jpeg bekommt die Form token","KREATUR-TOKEN.WEBP bekommt die Form token","kreatur-token.webp?v=2 bekommt die Form token","karte.webp bekommt die Form journal"], luecke: true, ersetze: [[FETCH, '          return await ersatzAntwort(url, "denied", init)', '          return await ersatzAntwort(url, "offline", init)']] },
  { satz: "ersatzbild", ziel: ["fehlt die Ersatzdatei, kommt ein GIF statt WebP","auch dann traegt die Antwort die Ursache","der Bildpunkt ist das GIF von 42 Byte","liegt die Datei wieder da, kommt sie beim naechsten Abruf an","denied journal: Kopfzeile x-beneos-ersatz","denied journal: es kommen die Bytes von beneos_stream_denied_journal.webp","denied card: Kopfzeile x-beneos-ersatz","denied card: es kommen die Bytes von beneos_stream_denied_card.webp","denied token: Kopfzeile x-beneos-ersatz","denied token: es kommen die Bytes von beneos_stream_denied_token.webp","kreatur-back.webp bekommt die Form card","kreatur_card.jpg bekommt die Form card","kreatur-top.png bekommt die Form token","kreatur_avatar.webp bekommt die Form token","kreatur-icon.jpeg bekommt die Form token","KREATUR-TOKEN.WEBP bekommt die Form token","kreatur-token.webp?v=2 bekommt die Form token","karte.webp bekommt die Form journal","denied/journal: WebP in der Form VP8X oder VP8L","denied/journal: traegt einen Alphakanal","denied/journal: traegt ein Bild und nicht nur einen Kopf","denied/journal: die Lage passt zur Rolle","denied/card: WebP in der Form VP8X oder VP8L","denied/card: traegt einen Alphakanal","denied/card: traegt ein Bild und nicht nur einen Kopf","denied/card: die Lage passt zur Rolle","denied/token: WebP in der Form VP8X oder VP8L","denied/token: traegt einen Alphakanal","denied/token: traegt ein Bild und nicht nur einen Kopf","denied und offline journal haben dieselben Masse","denied und offline card haben dieselben Masse","denied und offline token haben dieselben Masse","[Dokument] die Formentabelle des Erzeugers nennt fuer journal die gelieferten Masse","[Dokument] die Formentabelle des Erzeugers nennt fuer card die gelieferten Masse","[Dokument] die Formentabelle des Erzeugers nennt fuer token die gelieferten Masse"], luecke: true, ersetze: [[FETCH, '      } else if (response.headers.get("x-beneos-denied")) {', '      } else if (response.headers.get("x-beneos-abgewiesen")) {']] },
  { satz: "ersatzbild", ziel: ["offline: ein Bild bekommt das Ersatzbild offline","offline: es sind die Bytes von beneos_stream_offline_card.webp"], luecke: true, ersetze: [[FETCH, '  if (istBild(url)) return await ersatzAntwort(url, "offline", init)\n', "\n"]] },
  { satz: "ersatzbild", ziel: ["offline: ein Bild bekommt das Ersatzbild offline","offline: es sind die Bytes von beneos_stream_offline_card.webp","offline: das Tor wird fuer das Bild nicht gefragt","offline: ein Video bekommt den Bildpunkt","offline: eine Steuerdatei bekommt HTTP 503 statt eines Bildes"], luecke: true, ersetze: [[FETCH, "      if (!measuring && isOffline()) return offlineAntwort(url, init)\n", "\n"]] },
  { satz: "ersatzbild", ziel: ["offline: eine Steuerdatei bekommt HTTP 503 statt eines Bildes"], luecke: true, ersetze: [[FETCH, "      status: 503,", "      status: 200,"]] },
  { satz: "ersatzbild", ziel: ["[Struktur] es liegen genau die erwarteten Dateien und keine weitere"], ersetze: [["ui/beneos_stream_denied_banner.webp", null, "RIFF"]] },
  { satz: "ersatzbild", ziel: ["[Dokument] die Formentabelle des Erzeugers nennt fuer token die gelieferten Masse"], ersetze: [[GEN, '    "token": (512, 512),', '    "token": (512, 513),']] },
  { satz: "ersatzbild", ziel: ["[Dokument] die Formentabelle des Erzeugers nennt fuer card die gelieferten Masse"], ersetze: [[GEN, '    "card": (512, 768),', '    "card": (768, 512),']] },
  { satz: "ersatzbild", ziel: ["[Dokument] die Formentabelle kennt genau drei Formen"], ersetze: [[GEN, '    "journal": (960, 540),', '    "journal": (960, 540),\n    "banner": (960, 200),']] },
  { satz: "ersatzbild", ziel: ["[Dokument] SCHEIBE traegt den Wert aus der Palette"], ersetze: [[GEN, "SCHEIBE = (0x0E, 0x0D, 0x0A, 220)", "SCHEIBE = (0x0C, 0x0C, 0x0A, 220)"]] },
  { satz: "ersatzbild", ziel: ["[Dokument] RAND traegt den Wert aus der Palette"], ersetze: [[GEN, "RAND = (0x46, 0x3B, 0x2C, 255)", "RAND = (0x46, 0x3B, 0x2D, 255)"]] },
  { satz: "ersatzbild", ziel: ["[Dokument] SYMBOL traegt den Wert aus der Palette"], ersetze: [[GEN, "SYMBOL = (0xA7, 0xA5, 0x96, 255)", "SYMBOL = (0xA7, 0xA5, 0x97, 255)"]] },
  { satz: "ersatzbild", ziel: ["[Dokument] der Kopf nennt die Farben mit ihrem Token aus der Bone-Palette"], ersetze: [[GEN, "    Scheibe  --color-bg-base ", "    Scheibe  --color-bg-main "]] },
  { satz: "ersatzbild", ziel: ["[Dokument] der Kopf nennt den Rand als --color-border-strong"], ersetze: [[GEN, "    Rand     --color-border-strong", "    Rand     --color-border-heavy"]] },
  { satz: "ersatzbild", ziel: ["[Dokument] der Kopf nennt das Symbol als Nebentext und keine Zustandsfarbe"], ersetze: [[GEN, "    Symbol   --color-text-secondary", "    Symbol   --color-text-muted"]] },
  { satz: "ersatzbild", ziel: ["[Dokument] der Kopf nennt den Vertrag der Dateinamen"], ersetze: [[GEN, "    ui/beneos_stream_<ursache>_<form>.webp", "    ui/beneos_stream_<form>.webp"]] },
  { satz: "ersatzbild", ziel: ["[Dokument] der Kopf nennt dass er eine Neuschrift und kein Fund ist"], ersetze: [[GEN, "eine NEUSCHRIFT nach", "eine Neufassung nach"]] },
  { satz: "ersatzbild", ziel: ["denied journal: HTTP 200","denied card: HTTP 200","denied token: HTTP 200"], luecke: true, ersetze: [[FETCH, "    return new Response(bytes, { status: 200, headers: kopf })", "    return new Response(bytes, { status: 203, headers: kopf })"]] },
  { satz: "ersatzbild", ziel: ["ohne Abweisung und ohne Fehler: keine Kopfzeile x-beneos-ersatz","ohne Abweisung und ohne Fehler: die Bytes des Tores"], luecke: true, ersetze: [[FETCH, '      } else if (response.headers.get("x-beneos-denied")) {', "      } else if (true) {"]] },
  { satz: "ersatzbild", ziel: ["offline: ein Video bekommt kein Ersatzbild","offline: ein Video bekommt den Bildpunkt"], luecke: true, ersetze: [[FETCH, '  if (istBild(url)) return await ersatzAntwort(url, "offline", init)', '  if (istMedium(url)) return await ersatzAntwort(url, "offline", init)']] },
  { satz: "ersatzbild", ziel: ["liegt die Datei wieder da, kommt sie beim naechsten Abruf an","denied token: es kommen die Bytes von beneos_stream_denied_token.webp","offline token: es kommen die Bytes von beneos_stream_offline_token.webp","kreatur-top.png bekommt die Form token","kreatur_avatar.webp bekommt die Form token","kreatur-icon.jpeg bekommt die Form token","KREATUR-TOKEN.WEBP bekommt die Form token","kreatur-token.webp?v=2 bekommt die Form token","denied/token: die Lage passt zur Rolle","offline/token: die Lage passt zur Rolle","[Dokument] die Formentabelle des Erzeugers nennt fuer token die gelieferten Masse"], ersetze: [[FETCH, '  if (/[-_](token|top|avatar|icon)\\.(webp|png|jpe?g)$/.test(pfad)) return "token"', '  if (/[-_](token|top|avatar|icon)\\.(webp|png|jpe?g)$/.test(pfad)) return "card"']] },
  // posen: stream-posen.mjs, die Rufstellen in beneos_utility.js und beneos_cloud.js, die Sprachen.
  { satz: "posen", ziel: ["eine leere Summe ebenso","und keiner der drei Faelle hat etwas abgerufen"], ersetze: [[POSEN, "  if (!src || !soll) return null", "  if (!src) return null"]] },
  { satz: "posen", ziel: ["drei Fragen, EIN Abruf","dieselbe Adresse mit Abfrage trifft denselben Eintrag","ein Misserfolg wird genauso gemerkt"], ersetze: [[POSEN, "    geprueft.set(schluessel, wert)\n", "\n"]] },
  { satz: "posen", ziel: ["dieselbe Adresse mit Abfrage trifft denselben Eintrag"], ersetze: [[POSEN, "  return `${ohneAbfrage(src)}|${soll}`", "  return `${src}|${soll}`"]] },
  { satz: "posen", ziel: ["andere Soll-Summe ist eine neue Frage"], ersetze: [[POSEN, "  return `${ohneAbfrage(src)}|${soll}`", "  return `${ohneAbfrage(src)}`"]] },
  { satz: "posen", ziel: ["sie nennt den Grund crypto.subtle"], ersetze: [[POSEN, "      if (typeof crypto === \"undefined\" || !crypto?.subtle?.digest) {", "      if (false) {"]] },
  { satz: "posen", ziel: ["sie nennt den Grund crypto.subtle"], ersetze: [[POSEN, "        meldeNichtPruefbar(\"crypto.subtle fehlt\")", "        meldeNichtPruefbar(\"kein Kontext\")"]] },
  { satz: "posen", ziel: ["drei nicht pruefbare Ansichten melden sich EINMAL"], ersetze: [[POSEN, "  if (nichtPruefbarGemeldet) return\n", "\n"]] },
  { satz: "posen", ziel: ["ohne sicheren Kontext kommt genau eine Meldung","sie nennt den Grund crypto.subtle","sie nennt HTTPS als haeufigste Ursache","sie sagt, dass die Bilder trotzdem laden","drei nicht pruefbare Ansichten melden sich EINMAL","und die Meldung sagt, dass sie nicht wiederkommt"], ersetze: [[POSEN, "  geprueft.clear()\n  nichtPruefbarGemeldet = false", "  geprueft.clear()"]] },
  { satz: "posen", ziel: ["eine Abweisung am Tor gibt null, nicht false"], ersetze: [[POSEN, "        if (!antwort.ok || antwort.headers.get(\"x-beneos-denied\")\n", "        if (!antwort.ok\n"]] },
  { satz: "posen", ziel: ["eine Offline-Antwort gibt null, nicht false"], ersetze: [[POSEN, "            || antwort.headers.get(\"x-beneos-offline\")) {\n          // Kein Recht", ") {\n          // Kein Recht"]] },
  { satz: "posen", ziel: ["anderer Inhalt gibt false","falscher Inhalt meldet sich genau einmal","die Meldung nennt die Datei","sie nennt die Soll-Summe","sie sagt, dass nichts geschrieben wird","falscher Inhalt: KEINE Adresse","Pruefung false","und der Zustand faellt mit","falsche Summe: nichts wird geschrieben","falsche Summe: die Warnung ist der Inhaltstext und nicht der Fehlt-Text","falsche Summe: geschrieben wird 2.5D und nicht die falsche Draufsicht, schluesselfrei","falsche Summe: mit dem Inhaltstext","falsche Summe: die Figur kommt als 2.5D ohne Draufsichtadresse"], ersetze: [[POSEN, "          wert = ist === soll", "          wert = true"]] },
  { satz: "posen", ziel: ["gleicher Inhalt gibt true","anderer Inhalt gibt false","nach dem Zuruecksetzen prueft es wieder","nach der Ausnahme prueft es wieder","falscher Inhalt meldet sich genau einmal","die Meldung nennt die Datei","sie nennt die Soll-Summe","sie sagt, dass nichts geschrieben wird","ein richtiger Inhalt meldet nichts","nach pruefungenVergessen meldet es wieder","gutes Bild: die schluesselfreie Adresse kommt heraus","und die Pruefung sagt true","und der Zustand bleibt true","falscher Inhalt: KEINE Adresse","Pruefung false","und der Zustand faellt mit","gute Summe: das Token bekommt die Draufsicht, schluesselfrei","gute Summe: keine Warnung","falsche Summe: nichts wird geschrieben","falsche Summe: die Warnung ist der Inhaltstext und nicht der Fehlt-Text","gute Summe: die Draufsicht der Variante wird geschrieben","falsche Summe: geschrieben wird 2.5D und nicht die falsche Draufsicht, schluesselfrei","falsche Summe: mit dem Inhaltstext","gute Summe: die Figur kommt als Draufsicht","falsche Summe: die Figur kommt als 2.5D ohne Draufsichtadresse"], ersetze: [[POSEN, "          wert = ist === soll", "          wert = ist !== soll"]] },
  { satz: "posen", ziel: ["falscher Inhalt meldet sich genau einmal","die Meldung nennt die Datei","sie nennt die Soll-Summe","sie sagt, dass nichts geschrieben wird"], ersetze: [[POSEN, "          if (wert === false) {\n            console.warn(", "          if (false) {\n            console.warn("]] },
  { satz: "posen", ziel: ["sie sagt, dass nichts geschrieben wird"], ersetze: [[POSEN, "Sie wird NICHT geschrieben. ", "Sie wird geschrieben. "]] },
  { satz: "posen", ziel: ["sie nennt die Soll-Summe"], ersetze: [[POSEN, "${soll.slice(0, 12)}..., ", "${ist.slice(0, 12)}..., "]] },
  { satz: "posen", ziel: ["die Meldung nennt die Datei"], ersetze: [[POSEN, "${ohneAbfrage(src).split(\"/\").pop()}: Soll", "datei: Soll"]] },
  { satz: "posen", ziel: ["eine Ausnahme beim Rechnen gibt null, nicht true"], ersetze: [[POSEN, "      wert = null\n    }\n    geprueft.set", "      wert = true\n    }\n    geprueft.set"]] },
  { satz: "posen", ziel: ["sie nennt HTTPS als haeufigste Ursache"], ersetze: [[POSEN, "Haeufigste Ursache ist ein Foundry ohne HTTPS im ", "Haeufigste Ursache ist ein Foundry ohne Zertifikat im "]] },
  { satz: "posen", ziel: ["sie sagt, dass die Bilder trotzdem laden"], ersetze: [[POSEN, "Die Bilder laden wie bisher, aber ", "Die Bilder laden nicht, und "]] },
  { satz: "posen", ziel: ["und die Meldung sagt, dass sie nicht wiederkommt"], ersetze: [[POSEN, "Weitere Ansichten werden nicht mehr einzeln gemeldet.", "Weitere folgen."]] },
  { satz: "posen", ziel: ["und der Zustand faellt mit"], ersetze: [[POSEN, "  if (ok === false) return { zustand: false, src: null, pruefung: false }", "  if (ok === false) return { zustand: a.zustand, src: null, pruefung: false }"]] },
  { satz: "posen", ziel: ["falscher Inhalt: KEINE Adresse","falsche Summe: geschrieben wird 2.5D und nicht die falsche Draufsicht, schluesselfrei","falsche Summe: die Figur kommt als 2.5D ohne Draufsichtadresse"], ersetze: [[POSEN, "  if (ok === false) return { zustand: false, src: null, pruefung: false }", "  if (ok === false) return { zustand: false, src: a.src, pruefung: false }"]] },
  { satz: "posen", ziel: ["Pruefung false","falsche Summe: die Warnung ist der Inhaltstext und nicht der Fehlt-Text","falsche Summe: mit dem Inhaltstext"], ersetze: [[POSEN, "  if (ok === false) return { zustand: false, src: null, pruefung: false }", "  if (ok === false) return { zustand: false, src: null, pruefung: null }"]] },
  { satz: "posen", ziel: ["null in der Liste: gibt es nicht","Ansicht gibt es nicht: nichts wird geschrieben","Ansicht gibt es nicht: die Warnung ist der Fehlt-Text"], ersetze: [[POSEN, "    if (!eintrag || !eintrag.pfad) return { zustand: false, src: null, sha256: null }", "    if (!eintrag || !eintrag.pfad) return { zustand: null, src: null, sha256: null }"]] },
  { satz: "posen", ziel: ["eine Liste ohne tokenbilder: nicht geprueft statt gibt es nicht","ohne Liste am Tor: der Textersatz wird geschrieben, schluesselfrei","ohne Liste am Tor: keine Fehlt-Warnung"], luecke: true, ersetze: [[POSEN, "    if (!liste) return offen\n", "    if (!liste) return { zustand: false, src: null, sha256: null }\n"]] },
  { satz: "posen", ziel: ["oertlich gibt es keine Soll-Summe"], ersetze: [[POSEN, "  return { zustand: liegt, src: liegt ? kandidat : null, sha256: null }", "  return { zustand: liegt, src: liegt ? kandidat : null, sha256: \"0\".repeat(64) }"]] },
  { satz: "posen", ziel: ["Soll-Summe \"AAAAAAAAAAA (Laenge 64): es wird nichts geprueft und nichts gemeldet","Soll-Summe \"AAAAAAAAAAA (Laenge 64) faellt auf nicht pruefbar","Soll-Summe \"AAAAAAAAAAA (Laenge 64): die Adresse kommt trotzdem"], ersetze: [[POSEN, "/^[a-f0-9]{64}$/.test(eintrag.sha256)", "/^[a-fA-F0-9]{64}$/.test(eintrag.sha256)", 3, 3]] },
  { satz: "posen", ziel: ["Soll-Summe \"aaaaaaaaaaa (Laenge 63): es wird nichts geprueft und nichts gemeldet","Soll-Summe \"aaaaaaaaaaa (Laenge 63) faellt auf nicht pruefbar","Soll-Summe \"aaaaaaaaaaa (Laenge 63): die Adresse kommt trotzdem","Soll-Summe \"aaaaaaaaaaa (Laenge 65): es wird nichts geprueft und nichts gemeldet","Soll-Summe \"aaaaaaaaaaa (Laenge 65) faellt auf nicht pruefbar","Soll-Summe \"aaaaaaaaaaa (Laenge 65): die Adresse kommt trotzdem"], ersetze: [[POSEN, "/^[a-f0-9]{64}$/.test(eintrag.sha256)", "/^[a-f0-9]{63,65}$/.test(eintrag.sha256)", 3, 3]] },
  { satz: "posen", ziel: ["Soll-Summe 42 (Laenge 2): es wird nichts geprueft und nichts gemeldet"], luecke: true, ersetze: [[POSEN, "typeof eintrag.sha256 === \"string\" && /^[a-f0-9]{64}$/.test(eintrag.sha256)", "/^[a-f0-9]{64}$/.test(String(eintrag.sha256).repeat(1)) || eintrag.sha256 === 42", 3, 3]] },
  { satz: "posen", ziel: ["eine Liste ohne tokenbilder: nicht geprueft statt gibt es nicht"], luecke: true, ersetze: [[POSEN, "        if (gelesen && typeof gelesen === \"object\" && gelesen.tokenbilder) wert = gelesen", "        if (gelesen) wert = { tokenbilder: {}, ...gelesen }"]] },
  { satz: "posen", ziel: ["Journal: ein Feld, das kein Objekt ist: nicht geprueft"], ersetze: [[POSEN, "  if (!satz || typeof satz !== \"object\") return offen", "  if (!satz) return offen", 2, 1]] },
  { satz: "posen", ziel: ["Journal: eine Liste ohne das Feld: nicht geprueft, denn der Serverstand ist aelter als das Feld","Journal: ein Feld, das kein Objekt ist: nicht geprueft"], ersetze: [[POSEN, "  if (!satz || typeof satz !== \"object\") return offen", "  if (!satz || typeof satz !== \"object\") return { zustand: false, pfad: null, sha256: null }", 2, 1]] },
  { satz: "posen", ziel: ["Journal: ein Eintrag ohne Pfad gilt nicht","Journal: ein leerer Pfad gilt auch nicht"], ersetze: [[POSEN, "  if (!eintrag || typeof eintrag !== \"object\" || !eintrag.pfad) {", "  if (!eintrag || typeof eintrag !== \"object\") {", 2, 1]] },
  { satz: "posen", ziel: ["Journal: und gibt den Namen AUS DER LISTE","Journal: und der Pfad bleibt"], ersetze: [[POSEN, "    pfad: String(eintrag.pfad),", "    pfad: String(eintrag.pfad).toUpperCase(),", 2, 1]] },
  { satz: "posen", ziel: ["Journal: und ihre Pruefsumme ist null, nicht undefined","Journal: und die Pruefsumme wird null"], ersetze: [[POSEN, "/^[a-f0-9]{64}$/.test(eintrag.sha256)\n      ? eintrag.sha256 : null,", "/^[a-f0-9]{64}$/.test(eintrag.sha256)\n      ? eintrag.sha256 : undefined,", 2, 1]] },
  { satz: "posen", ziel: ["Journal: und die Pruefsumme wird null"], ersetze: [[POSEN, "/^[a-f0-9]{64}$/.test(eintrag.sha256)\n      ? eintrag.sha256 : null,", "/^[a-z0-9]+$/.test(eintrag.sha256)\n      ? eintrag.sha256 : null,", 2, 1]] },
  { satz: "posen", ziel: ["Journal: keine Liste: nicht geprueft","Journal: die drei Antworten sind drei verschiedene"], ersetze: [[POSEN, "  if (!liste || typeof liste !== \"object\") return offen", "  if (!liste) return { zustand: false, pfad: null, sha256: null }", 2, 1]] },
  { satz: "posen", ziel: ["Waise: ein Feld, das kein Objekt ist: nicht geprueft"], ersetze: [[POSEN, "  if (!satz || typeof satz !== \"object\") return offen", "  if (!satz) return offen", 2, 2]] },
  { satz: "posen", ziel: ["Waise: eine Liste ohne das Feld: nicht geprueft","Waise: ein Feld, das kein Objekt ist: nicht geprueft"], ersetze: [[POSEN, "  if (!satz || typeof satz !== \"object\") return offen", "  if (!satz || typeof satz !== \"object\") return { zustand: false, pfad: null, sha256: null }", 2, 2]] },
  { satz: "posen", ziel: ["Waise: ein Eintrag ohne Pfad gilt nicht","Waise: ein leerer Pfad im Eintrag gilt auch nicht"], ersetze: [[POSEN, "  if (!eintrag || typeof eintrag !== \"object\" || !eintrag.pfad) {", "  if (!eintrag || typeof eintrag !== \"object\") {", 2, 2]] },
  { satz: "posen", ziel: ["Waise: und gibt den Namen AUS DER LISTE","Waise: und der Aufrufer bekommt den Namen der LISTE, nicht seinen eigenen","Waise: und der Pfad bleibt"], ersetze: [[POSEN, "    pfad: String(eintrag.pfad),", "    pfad: String(eintrag.pfad).toUpperCase(),", 2, 2]] },
  { satz: "posen", ziel: ["Waise: und ihre Pruefsumme ist null, nicht undefined","Waise: und die Pruefsumme wird null","Waise: eine zu kurze Summe aus reinen Hexzeichen gilt nicht"], ersetze: [[POSEN, "/^[a-f0-9]{64}$/.test(eintrag.sha256)\n      ? eintrag.sha256 : null,", "/^[a-f0-9]{64}$/.test(eintrag.sha256)\n      ? eintrag.sha256 : undefined,", 2, 2]] },
  { satz: "posen", ziel: ["Waise: und die Pruefsumme wird null","Waise: eine zu kurze Summe aus reinen Hexzeichen gilt nicht"], ersetze: [[POSEN, "/^[a-f0-9]{64}$/.test(eintrag.sha256)\n      ? eintrag.sha256 : null,", "/^[a-z0-9]+$/.test(eintrag.sha256)\n      ? eintrag.sha256 : null,", 2, 2]] },
  { satz: "posen", ziel: ["ohne Liste am Tor: nichts wird vorgelegt","und wird nicht als fehlend vorgelegt","Waise: keine Liste: nicht geprueft","Waise: die drei Antworten sind drei verschiedene"], ersetze: [[POSEN, "  if (!liste || typeof liste !== \"object\") return offen", "  if (!liste) return { zustand: false, pfad: null, sha256: null }", 2, 2]] },
  { satz: "posen", ziel: ["Waise: dieselbe Variante als Draufsicht steht als null drin, also false"], ersetze: [[POSEN, "  const eintrag = satz[wer.variante]?.[wer.stil]", "  const eintrag = satz[wer.variante]?.tokenized"]] },
  { satz: "posen", ziel: ["Waise: ein Pfad ohne Variantennummer: nicht geprueft","Waise: ein leerer Pfad: nicht geprueft","Waise: eine KARTENadresse: nicht geprueft, denn sie ist keine Kreatur"], ersetze: [[POSEN, "  if (!wer) return offen\n  const eintrag", "  if (!wer) return { zustand: false, pfad: null, sha256: null }\n  const eintrag"]] },
  { satz: "posen", ziel: ["Waise: eine KARTENadresse: nicht geprueft, denn sie ist keine Kreatur"], ersetze: [[POSEN, "  if (tor && tor.raum !== \"kreatur\") return null\n", "\n"]] },
  { satz: "posen", ziel: ["falsche Summe: nichts wird geschrieben","falsche Summe: die Warnung ist der Inhaltstext und nicht der Fehlt-Text","falsche Summe: geschrieben wird 2.5D und nicht die falsche Draufsicht, schluesselfrei","falsche Summe: mit dem Inhaltstext"], luecke: true, ersetze: [[UTIL, "import { ansichtGeprueft, ansichtGibtEs } from \"./stream/stream-posen.mjs\";", "import { ansicht as ansichtGeprueft, ansichtGibtEs } from \"./stream/stream-posen.mjs\";"]] },
  { satz: "posen", ziel: ["falsche Summe: die Warnung ist der Inhaltstext und nicht der Fehlt-Text"], luecke: true, ersetze: [[UTIL, "        || \"Beneos: that view did not match its checksum and was not applied\")\n      return\n    }", "        || \"Beneos: that view did not match its checksum and was not applied\")\n    }"]] },
  { satz: "posen", ziel: ["falsche Summe: die Warnung ist der Inhaltstext und nicht der Fehlt-Text"], ersetze: [[UTIL, "    if (auskunft.pruefung === false) {\n      ui.notifications?.warn(game.i18n.localize(\"BENEOS.TokenMenu.ViewContentMismatch\")", "    if (false) {\n      ui.notifications?.warn(game.i18n.localize(\"BENEOS.TokenMenu.ViewContentMismatch\")"]] },
  { satz: "posen", ziel: ["Ansicht gibt es nicht: nichts wird geschrieben","Ansicht gibt es nicht: die Warnung ist der Fehlt-Text"], luecke: true, ersetze: [[UTIL, "    if (!newSrc && auskunft.zustand === false) {\n      ui.notifications?.warn(game.i18n.localize(\"BENEOS.TokenMenu.TopDownAssetMissing\")", "    if (!newSrc && auskunft.zustand === \"nie\") {\n      ui.notifications?.warn(game.i18n.localize(\"BENEOS.TokenMenu.TopDownAssetMissing\")"]] },
  { satz: "posen", ziel: ["falsche Summe: mit dem Inhaltstext"], ersetze: [[UTIL, "        if (auskunft.pruefung === false) {\n          ui.notifications?.warn(game.i18n.localize(\"BENEOS.TokenMenu.ViewContentMismatch\")", "        if (false) {\n          ui.notifications?.warn(game.i18n.localize(\"BENEOS.TokenMenu.ViewContentMismatch\")"]] },
  { satz: "posen", ziel: ["falsche Summe: geschrieben wird 2.5D und nicht die falsche Draufsicht, schluesselfrei"], luecke: true, ersetze: [[UTIL, "      newImage = ziel || tokenData.token", "      newImage = ziel || currentSrc"]] },
  { satz: "posen", ziel: ["[Struktur] beneos_utility.js ruft die ungepruefte Form nicht"], ersetze: [[UTIL, "    const auskunft = await ansichtGeprueft(currentSrc, newStyle)", "    const auskunft = await ansichtGeprueft(currentSrc, newStyle) ?? ansicht(currentSrc)"]] },
  { satz: "posen", ziel: ["falsche Summe: die Figur kommt als 2.5D ohne Draufsichtadresse"], luecke: true, ersetze: [[CLOUD, "import {\n  ansichtGeprueft,\n", "import {\n  ansicht as ansichtGeprueft,\n"]] },
  { satz: "posen", ziel: ["falsche Summe: die Figur kommt als 2.5D ohne Draufsichtadresse"], luecke: true, ersetze: [[CLOUD, "        topSrc = auskunft.src\n", "        topSrc = auskunft.src || protoSrc.replace(\"-token.webp\", \"-top.webp\")\n"]] },
  { satz: "posen", ziel: ["falsche Summe: die Figur kommt als 2.5D ohne Draufsichtadresse"], luecke: true, ersetze: [[CLOUD, "          effectiveStyle = \"tokenized\"\n        }", "        }"]] },
  { satz: "posen", ziel: ["[Struktur] beneos_cloud.js ruft die ungepruefte Form nicht"], ersetze: [[CLOUD, "          auskunft = await ansichtGeprueft(protoSrc, \"topdown\")", "          auskunft = await ansichtGeprueft(protoSrc, \"topdown\") ?? ansicht(protoSrc)"]] },
  { satz: "posen", ziel: ["ohne Liste am Tor: nichts wird vorgelegt","und wird nicht als fehlend vorgelegt"], ersetze: [[CLOUD, "        if (tokenbildImSpiegel(liste, protoSrc).zustand === false) {", "        if (tokenbildImSpiegel(liste, protoSrc).zustand !== true) {"]] },
  { satz: "posen", ziel: ["die Liste nennt die Variante nicht: als fehlend vorgelegt"], ersetze: [[CLOUD, "        if (tokenbildImSpiegel(liste, protoSrc).zustand === false) {", "        if (false) {"]] },
  { satz: "posen", ziel: ["eine Kartenadresse fragt keine Posenliste"], ersetze: [[CLOUD, "        const liste = tor?.raum === \"kreatur\" ? await posenliste(tor.release) : null", "        const liste = await posenliste(tor.release)"], [POSEN, "  if (!schluessel.startsWith(KREATUR_PRAEFIX)) return null\n  const da", "  const da"]] },
  { satz: "posen", ziel: ["[Struktur] die Pruefung haengt NICHT in der allgemeinen Abrufschicht"], ersetze: [[FETCH, "const ERSATZ_PFAD = ", "const ansichtInhaltOk = null\nconst ERSATZ_PFAD = "]] },
  { satz: "posen", ziel: ["[Struktur] der Kommentarfilter laesst Code stehen"], ersetze: [[POSEN, "export async function ansichtGeprueft(", "export async function  ansichtGeprueft("]] },
  { satz: "posen", ziel: ["[Struktur] der Kommentarfilter nimmt Kommentare weg"], ersetze: [[POSEN, "const FRIST_LISTE_MS = 5 * 60 * 1000\n", "const FRIST_LISTE_MS = 5 * 60 * 1000\nconst HINWEIS = \"zweite Wahrheit\"\n"]] },
  { satz: "posen", ziel: ["der Textbaustein steht in en.json"], ersetze: [["lang/en.json", "\"BENEOS.TokenMenu.ViewContentMismatch\":", "\"BENEOS.TokenMenu.ViewContentMismatchAlt\":"]] },
  { satz: "posen", ziel: ["de traegt den Textbaustein"], ersetze: [["lang/de.json", "\"BENEOS.TokenMenu.ViewContentMismatch\":", "\"BENEOS.TokenMenu.ViewContentMismatchAlt\":"]] },
  { satz: "posen", ziel: ["fr traegt den Textbaustein"], ersetze: [["lang/fr.json", "\"BENEOS.TokenMenu.ViewContentMismatch\":", "\"BENEOS.TokenMenu.ViewContentMismatchAlt\":"]] },
  { satz: "posen", ziel: ["es traegt den Textbaustein"], ersetze: [["lang/es.json", "\"BENEOS.TokenMenu.ViewContentMismatch\":", "\"BENEOS.TokenMenu.ViewContentMismatchAlt\":"]] },
  { satz: "posen", ziel: ["it traegt den Textbaustein"], ersetze: [["lang/it.json", "\"BENEOS.TokenMenu.ViewContentMismatch\":", "\"BENEOS.TokenMenu.ViewContentMismatchAlt\":"]] },
  { satz: "posen", ziel: ["pt-BR traegt den Textbaustein"], ersetze: [["lang/pt-BR.json", "\"BENEOS.TokenMenu.ViewContentMismatch\":", "\"BENEOS.TokenMenu.ViewContentMismatchAlt\":"]] },
  { satz: "posen", ziel: ["pt-PT traegt den Textbaustein"], ersetze: [["lang/pt-PT.json", "\"BENEOS.TokenMenu.ViewContentMismatch\":", "\"BENEOS.TokenMenu.ViewContentMismatchAlt\":"]] },
  { satz: "posen", ziel: ["pl traegt den Textbaustein"], ersetze: [["lang/pl.json", "\"BENEOS.TokenMenu.ViewContentMismatch\":", "\"BENEOS.TokenMenu.ViewContentMismatchAlt\":"]] },
  { satz: "posen", ziel: ["cs traegt den Textbaustein"], ersetze: [["lang/cs.json", "\"BENEOS.TokenMenu.ViewContentMismatch\":", "\"BENEOS.TokenMenu.ViewContentMismatchAlt\":"]] },
  { satz: "posen", ziel: ["ca traegt den Textbaustein"], ersetze: [["lang/ca.json", "\"BENEOS.TokenMenu.ViewContentMismatch\":", "\"BENEOS.TokenMenu.ViewContentMismatchAlt\":"]] },
  { satz: "posen", ziel: ["ja traegt den Textbaustein"], ersetze: [["lang/ja.json", "\"BENEOS.TokenMenu.ViewContentMismatch\":", "\"BENEOS.TokenMenu.ViewContentMismatchAlt\":"]] },
  { satz: "posen", ziel: ["ko traegt den Textbaustein"], ersetze: [["lang/ko.json", "\"BENEOS.TokenMenu.ViewContentMismatch\":", "\"BENEOS.TokenMenu.ViewContentMismatchAlt\":"]] },
  { satz: "posen", ziel: ["zh-TW traegt den Textbaustein"], ersetze: [["lang/zh-TW.json", "\"BENEOS.TokenMenu.ViewContentMismatch\":", "\"BENEOS.TokenMenu.ViewContentMismatchAlt\":"]] },
  { satz: "posen", ziel: ["ru traegt den Textbaustein"], ersetze: [["lang/ru.json", "\"BENEOS.TokenMenu.ViewContentMismatch\":", "\"BENEOS.TokenMenu.ViewContentMismatchAlt\":"]] },
  { satz: "posen", ziel: ["und er sagt etwas anderes als der Fehlt-Text"], ersetze: [["lang/en.json", "\"BENEOS.TokenMenu.ViewContentMismatch\": \"", "\"BENEOS.TokenMenu.ViewContentMismatch\": \"Top-Down asset missing, click or drag to refetch from cloud.\", \"BENEOS.Alt\": \""]] },
  { satz: "posen", ziel: ["ohne crypto.subtle gibt es null, nicht false","auch ein subtle ohne digest gibt null","alle drei gaben null zurueck"], ersetze: [[POSEN, "        meldeNichtPruefbar(\"crypto.subtle fehlt\")\n", "        meldeNichtPruefbar(\"crypto.subtle fehlt\")\n        wert = false\n"]] },
  { satz: "posen", ziel: ["eine Datei, die nicht kommt, gibt null","eine Abweisung am Tor gibt null, nicht false","eine Offline-Antwort gibt null, nicht false"], ersetze: [[POSEN, "          meldeNichtPruefbar(\"die Datei kam nicht\")\n", "          meldeNichtPruefbar(\"die Datei kam nicht\")\n          wert = false\n"]] },
  { satz: "posen", ziel: ["eine leere Summe ebenso","und keiner der drei Faelle hat etwas abgerufen"], ersetze: [[POSEN, "  if (!src || !soll) return null", "  if (!src && !soll) return null"]] },
  { satz: "posen", ziel: ["ohne Summe in der Liste: Adresse kommt","Pruefung null","Zustand bleibt true","Soll-Summe \"ja\" (Laenge 2) faellt auf nicht pruefbar","Soll-Summe \"ja\" (Laenge 2): die Adresse kommt trotzdem","Soll-Summe \"AAAAAAAAAAA (Laenge 64) faellt auf nicht pruefbar","Soll-Summe \"AAAAAAAAAAA (Laenge 64): die Adresse kommt trotzdem","Soll-Summe \"aaaaaaaaaaa (Laenge 63) faellt auf nicht pruefbar","Soll-Summe \"aaaaaaaaaaa (Laenge 63): die Adresse kommt trotzdem","Soll-Summe \"aaaaaaaaaaa (Laenge 65) faellt auf nicht pruefbar","Soll-Summe \"aaaaaaaaaaa (Laenge 65): die Adresse kommt trotzdem","Soll-Summe 42 (Laenge 2) faellt auf nicht pruefbar","Soll-Summe 42 (Laenge 2): die Adresse kommt trotzdem","und das ist KEIN Pruefsummenfall","eine Liste ohne tokenbilder: nicht geprueft statt gibt es nicht","Ansicht gibt es nicht: die Warnung ist der Fehlt-Text","ohne Summe in der Liste: die Draufsicht wird geschrieben","ohne Liste am Tor: der Textersatz wird geschrieben, schluesselfrei","ohne Liste am Tor: keine Fehlt-Warnung"], ersetze: [[POSEN, "  if (!a.src || !a.sha256) return { zustand: a.zustand, src: a.src, pruefung: null }", "  if (!a.src || !a.sha256) return { zustand: false, src: null, pruefung: false }"]] },
  { satz: "posen", ziel: ["und das ist KEIN Pruefsummenfall","Ansicht gibt es nicht: die Warnung ist der Fehlt-Text"], ersetze: [[POSEN, "  if (!a.src || !a.sha256) return { zustand: a.zustand, src: a.src, pruefung: null }", "  if (!a.src || !a.sha256) return { zustand: a.zustand, src: a.src, pruefung: a.zustand === false ? false : null }"]] },
  { satz: "posen", ziel: ["Soll-Summe \"ja\" (Laenge 2): es wird nichts geprueft und nichts gemeldet","Soll-Summe \"ja\" (Laenge 2) faellt auf nicht pruefbar","Soll-Summe \"ja\" (Laenge 2): die Adresse kommt trotzdem","Soll-Summe \"AAAAAAAAAAA (Laenge 64): es wird nichts geprueft und nichts gemeldet","Soll-Summe \"AAAAAAAAAAA (Laenge 64) faellt auf nicht pruefbar","Soll-Summe \"AAAAAAAAAAA (Laenge 64): die Adresse kommt trotzdem","Soll-Summe \"aaaaaaaaaaa (Laenge 63): es wird nichts geprueft und nichts gemeldet","Soll-Summe \"aaaaaaaaaaa (Laenge 63) faellt auf nicht pruefbar","Soll-Summe \"aaaaaaaaaaa (Laenge 63): die Adresse kommt trotzdem","Soll-Summe \"aaaaaaaaaaa (Laenge 65): es wird nichts geprueft und nichts gemeldet","Soll-Summe \"aaaaaaaaaaa (Laenge 65) faellt auf nicht pruefbar","Soll-Summe \"aaaaaaaaaaa (Laenge 65): die Adresse kommt trotzdem","Soll-Summe 42 (Laenge 2): es wird nichts geprueft und nichts gemeldet"], ersetze: [[POSEN, "        ? eintrag.sha256 : null,", "        ? eintrag.sha256 : (eintrag.sha256 ?? null),"]] },
  { satz: "posen", ziel: ["und die Pruefung sagt true","falscher Inhalt: KEINE Adresse","Pruefung false","und der Zustand faellt mit","sha256 steht im Ergebnis","falsche Summe: nichts wird geschrieben","falsche Summe: die Warnung ist der Inhaltstext und nicht der Fehlt-Text","falsche Summe: geschrieben wird 2.5D und nicht die falsche Draufsicht, schluesselfrei","falsche Summe: mit dem Inhaltstext","falsche Summe: die Figur kommt als 2.5D ohne Draufsichtadresse"], ersetze: [[POSEN, "        ? eintrag.sha256 : null,", "        ? null : null,"]] },
  { satz: "posen", ziel: ["keine Adresse","Ansicht gibt es nicht: nichts wird geschrieben","Ansicht gibt es nicht: die Warnung ist der Fehlt-Text"], ersetze: [[POSEN, "    if (!eintrag || !eintrag.pfad) return { zustand: false, src: null, sha256: null }", "    if (!eintrag || !eintrag.pfad) return { zustand: false, src: assetUrl(wer.release, \"\", \"x.webp\"), sha256: null }"]] },
  { satz: "posen", ziel: ["die Liste nennt die Variante: nichts wird vorgelegt"], ersetze: [[CLOUD, "        if (tokenbildImSpiegel(liste, protoSrc).zustand === false) {", "        if (tokenbildImSpiegel(liste, protoSrc).zustand !== null) {"]] },
  { satz: "posen", ziel: ["Journal: die Liste nennt Variante 1","Journal: Variante 2 ohne Pruefsumme ist trotzdem da","Journal: die Nummer wird als Text gesucht, 1 und \"1\" sind dasselbe","Journal: eine kaputte Pruefsumme laesst den Eintrag gueltig","Journal: die drei Antworten sind drei verschiedene"], ersetze: [[POSEN, "    zustand: true,", "    zustand: \"ja\",", 3, 1]] },
  { satz: "posen", ziel: ["Journal: Variante 3 steht nicht drin, also false","Journal: ein leeres Feld ist eine Aussage, naemlich false","Journal: ein Eintrag ohne Pfad gilt nicht","Journal: ein leerer Pfad gilt auch nicht","Journal: die drei Antworten sind drei verschiedene"], ersetze: [[POSEN, "    return { zustand: false, pfad: null, sha256: null }", "    return { zustand: null, pfad: null, sha256: null }", 2, 1]] },
  { satz: "posen", ziel: ["Journal: und die Pruefsumme"], ersetze: [[POSEN, "      ? eintrag.sha256 : null,", "      ? null : null,", 3, 1]] },
  { satz: "posen", ziel: ["Journal: Variante 2 ohne Pruefsumme ist trotzdem da"], ersetze: [[POSEN, "  if (!eintrag || typeof eintrag !== \"object\" || !eintrag.pfad) {", "  if (!eintrag || typeof eintrag !== \"object\" || !eintrag.pfad || !eintrag.sha256) {", 2, 1]] },
  { satz: "posen", ziel: ["Journal: eine kaputte Pruefsumme laesst den Eintrag gueltig","Journal: und der Pfad bleibt"], ersetze: [[POSEN, "  if (!eintrag || typeof eintrag !== \"object\" || !eintrag.pfad) {", "  if (!eintrag || typeof eintrag !== \"object\" || !eintrag.pfad || (eintrag.sha256 && !/^[a-f0-9]{64}$/.test(eintrag.sha256))) {", 2, 1]] },
  { satz: "posen", ziel: ["Journal: ein leeres Feld ist eine Aussage, naemlich false"], ersetze: [[POSEN, "  if (!satz || typeof satz !== \"object\") return offen\n", "  if (!satz || typeof satz !== \"object\") return offen\n  if (!Object.keys(satz).length) return offen\n", 2, 1]] },
  { satz: "posen", ziel: ["Waise: die Liste nennt Variante 1 in 2.5D","Waise: Variante 2 ohne Pruefsumme ist trotzdem da","Waise: ein anderer Dateiname derselben Variante gilt trotzdem","Waise: eine kaputte Pruefsumme laesst den Eintrag gueltig","Waise: ein oertlicher Pfad wird nach derselben Namensregel gelesen","Waise: die drei Antworten sind drei verschiedene"], ersetze: [[POSEN, "    zustand: true,", "    zustand: \"ja\",", 3, 2]] },
  { satz: "posen", ziel: ["die Liste nennt die Variante nicht: als fehlend vorgelegt","Waise: dieselbe Variante als Draufsicht steht als null drin, also false","Waise: eine Variante, die es gar nicht gibt, ist false","Waise: ein leeres Feld ist eine Aussage, naemlich false","Waise: ein Eintrag ohne Pfad gilt nicht","Waise: ein leerer Pfad im Eintrag gilt auch nicht","Waise: die drei Antworten sind drei verschiedene"], ersetze: [[POSEN, "    return { zustand: false, pfad: null, sha256: null }", "    return { zustand: null, pfad: null, sha256: null }", 2, 2]] },
  { satz: "posen", ziel: ["Waise: und die Pruefsumme"], ersetze: [[POSEN, "      ? eintrag.sha256 : null,", "      ? null : null,", 3, 2]] },
  { satz: "posen", ziel: ["Waise: Variante 2 ohne Pruefsumme ist trotzdem da"], ersetze: [[POSEN, "  if (!eintrag || typeof eintrag !== \"object\" || !eintrag.pfad) {", "  if (!eintrag || typeof eintrag !== \"object\" || !eintrag.pfad || !eintrag.sha256) {", 2, 2]] },
  { satz: "posen", ziel: ["Waise: eine kaputte Pruefsumme laesst den Eintrag gueltig","Waise: und der Pfad bleibt"], ersetze: [[POSEN, "  if (!eintrag || typeof eintrag !== \"object\" || !eintrag.pfad) {", "  if (!eintrag || typeof eintrag !== \"object\" || !eintrag.pfad || (eintrag.sha256 && !/^[a-f0-9]{64}$/.test(eintrag.sha256))) {", 2, 2]] },
  { satz: "posen", ziel: ["die Liste nennt die Variante nicht: als fehlend vorgelegt","Waise: ein leeres Feld ist eine Aussage, naemlich false"], ersetze: [[POSEN, "  if (!satz || typeof satz !== \"object\") return offen\n", "  if (!satz || typeof satz !== \"object\") return offen\n  if (!Object.keys(satz).length) return offen\n", 2, 2]] },
  { satz: "posen", ziel: ["Journal: die Nummer wird als Text gesucht, 1 und \"1\" sind dasselbe"], ersetze: [[POSEN, "  const eintrag = satz[String(variante)]", "  const eintrag = satz[typeof variante === \"string\" ? `v${variante}` : variante]"]] },
  { satz: "posen", ziel: ["Waise: ein anderer Dateiname derselben Variante gilt trotzdem","Waise: und der Aufrufer bekommt den Namen der LISTE, nicht seinen eigenen","Waise: eine kaputte Pruefsumme laesst den Eintrag gueltig","Waise: und der Pfad bleibt"], ersetze: [[POSEN, "  const eintrag = satz[wer.variante]?.[wer.stil]", "  const eintrag = [satz[wer.variante]?.[wer.stil]].find((e) => !e || !e.pfad || ohneAbfrage(pfad).endsWith(e.pfad))"]] },
  { satz: "posen", ziel: ["Waise: ein oertlicher Pfad wird nach derselben Namensregel gelesen"], ersetze: [[POSEN, "  if (tor && tor.raum !== \"kreatur\") return null", "  if (!tor || tor.raum !== \"kreatur\") return null"]] },
  { satz: "posen", ziel: ["ohne Soll-Summe gibt es null","eine leere Summe ebenso","ohne Adresse ebenso"], ersetze: [[POSEN, "  if (!src || !soll) return null", "  if (!src || !soll) return false"]] },
  // beute: stream-karten.mjs, der Merker, die zwei Blattflaechen, der Item-Installer.
  { satz: "beute", ziel: ["die Liste sagt nein, also kommt null","der oertliche Pfad springt NICHT ein","item-sheet-extender: hinten die Toradresse aus der Liste","item-sheet-extender: die Liste kennt hinten nichts, also keine Rueckseite","item-companion: hinten die Toradresse aus der Liste","item-companion: die Liste kennt hinten nichts, also keine Rueckseite","Streamen an: hinten steht der Platzhalter","hochgeladen wird nur das Symbol","ohne Vorderseite am Tor: hinten der Platzhalter","ohne Vorderseite am Tor: die Vorderseite wird hochgeladen","ein Name mit Leerzeichen: hinten weiter der Platzhalter","ein Name mit Leerzeichen: er wird hochgeladen"], ersetze: [[KARTEN, "/^(.+)-(front|back|icon)\\.webp$/i", "/^(.+)-(front|icon)\\.webp$/i"]] },
  { satz: "beute", ziel: ["ein PNG ist keine gelistete Seite"], ersetze: [[KARTEN, "/^(.+)-(front|back|icon)\\.webp$/i", "/^(.+)-(front|back|icon)\\.(webp|png)$/i"]] },
  { satz: "beute", ziel: ["eine Kreaturenadresse wird abgewiesen","eine Kartenadresse wird abgewiesen"], ersetze: [[KARTEN, "  if (tor && tor.raum !== \"beute\") return null\n", "\n"]] },
  { satz: "beute", ziel: ["eine grossgeschriebene Rolle wird klein gelesen"], luecke: true, ersetze: [[KARTEN, "    rolle: treffer[2].toLowerCase(),", "    rolle: treffer[2],"]] },
  { satz: "beute", ziel: ["Tor: ein abweichender Releasename wird GELESEN, nicht gebildet"], ersetze: [[KARTEN, "    release: tor ? tor.release : `${BEUTE_PRAEFIX}${treffer[1]}`,", "    release: `${BEUTE_PRAEFIX}${treffer[1]}`,"]] },
  { satz: "beute", ziel: ["oertlich: nicht ueber das Tor","oertlich: nicht geprueft","oertlich: keine Adresse","oertlich: kein Abruf","die Oberflaeche bietet sie damit nicht an","ein oertlicher gespeicherter Pfad laesst den Vorrang wie er war","und die Masse bleiben offen, denn ueber eine Platte weiss diese Datei nichts","ohne oertlichen Pfad bleibt der gespeicherte"], ersetze: [[KARTEN, "    ueberTor: !!tor,", "    ueberTor: true,"]] },
  { satz: "beute", ziel: ["ein Cache-Brecher stoert nicht"], ersetze: [[KARTEN, "  const rein = ohneAbfrage(pfad)", "  const rein = String(pfad)"]] },
  { satz: "beute", ziel: ["eine Kreatur hat hier keine Liste","und erzeugt keinen Abruf"], ersetze: [[KARTEN, "  if (!istBeute(schluessel)) return null\n", "\n"]] },
  { satz: "beute", ziel: ["drei Aufrufe, weiter ein Abruf","zehn gleichzeitige Aufrufe, ein zusaetzlicher Abruf"], ersetze: [[KARTEN, "const FRIST_LISTE_MS = 5 * 60 * 1000", "const FRIST_LISTE_MS = 0"]] },
  { satz: "beute", ziel: ["ohne Schluessel keine Liste","ohne Schluessel auch kein Abruf"], ersetze: [[KARTEN, "  if (!streamKey()) return merken(listen, schluessel, null, FRIST_LISTE_MS)\n", "\n"]] },
  { satz: "beute", ziel: ["zehn gleichzeitige Aufrufe, ein zusaetzlicher Abruf","alle zehn bekommen dieselbe Liste"], ersetze: [[KARTEN, "  return await einmal(`karten:${schluessel}`, async () => {", "  return await einmal(`karten:${Math.random()}`, async () => {"]] },
  { satz: "beute", ziel: ["die Liste kommt an","und zwar auf `_karten.json` im eigenen Raum","Vorderseite: vorhanden","Vorderseite: Adresse","Vorderseite: Breite","Vorderseite: Hoehe","Symbol: quadratisch gelistet","Rueckseite aus dem Vorderseitenpfad gefragt"], ersetze: [[KARTEN, "assetUrl(schluessel, \"\", \"_karten.json\")", "assetUrl(schluessel, \"\", \"_posen.json\")"]] },
  { satz: "beute", ziel: ["eine Abweisung am Tor","ohne Liste: nicht geprueft statt gibt es nicht"], ersetze: [[KARTEN, "      if (antwort.ok && !antwort.headers.get(\"x-beneos-denied\")\n", "      if (antwort.ok\n"]] },
  { satz: "beute", ziel: ["eine Antwort ohne Verbindung"], ersetze: [[KARTEN, "          && !antwort.headers.get(\"x-beneos-offline\")) {", "          ) {"]] },
  { satz: "beute", ziel: ["eine Fehlseite als JSON","karten ist kein Objekt"], ersetze: [[KARTEN, "            && gelesen.karten && typeof gelesen.karten === \"object\") {", "            ) {"]] },
  { satz: "beute", ziel: ["ein Netzfehler ist keine Liste","Tor wirft: vorne der oertliche Pfad","Tor wirft: hinten der oertliche Pfad"], luecke: true, ersetze: [[KARTEN, "      // keine Liste. Der Aufrufer bekommt dann \"nicht geprueft\".\n      wert = null\n", "      // keine Liste. Der Aufrufer bekommt dann \"nicht geprueft\".\n      wert = { karten: { front: { pfad: \"x-front.webp\" }, back: { pfad: \"x-back.webp\" } } }\n"]] },
  { satz: "beute", ziel: ["eine Rolle, die es nicht gibt, bleibt offen","eine unbekannte Rolle faellt in den dritten Ausgang","und loest keinen Abruf aus"], ersetze: [[KARTEN, "  const ziel = ROLLEN[String(rolle || \"\").toLowerCase()]", "  const ziel = ROLLEN[String(rolle || \"\").toLowerCase()] || \"front\""]] },
  { satz: "beute", ziel: ["eine grossgeschriebene Rolle ist dieselbe Rolle"], luecke: true, ersetze: [[KARTEN, "  const ziel = ROLLEN[String(rolle || \"\").toLowerCase()]", "  const ziel = ROLLEN[String(rolle || \"\")]"]] },
  { satz: "beute", ziel: ["oertlich: nicht geprueft","oertlich: keine Adresse","oertlich: kein Abruf","die Oberflaeche bietet sie damit nicht an","ein oertlicher gespeicherter Pfad laesst den Vorrang wie er war","und die Masse bleiben offen, denn ueber eine Platte weiss diese Datei nichts","ohne oertlichen Pfad bleibt der gespeicherte"], ersetze: [[KARTEN, "  if (!wer.ueberTor) return offen\n", "\n"]] },
  { satz: "beute", ziel: ["ohne Liste: nicht geprueft statt gibt es nicht"], luecke: true, ersetze: [[KARTEN, "  if (!liste) return offen\n", "  if (!liste) return { zustand: false, src: null, breite: null, hoehe: null }\n"]] },
  { satz: "beute", ziel: ["Rueckseite: gibt es nicht","die Liste sagt nein, also kommt null","der oertliche Pfad springt NICHT ein","item-sheet-extender: die Liste kennt hinten nichts, also keine Rueckseite","item-companion: die Liste kennt hinten nichts, also keine Rueckseite"], ersetze: [[KARTEN, "  if (eintrag === null) return { zustand: false, src: null, breite: null, hoehe: null }", "  if (eintrag === null) return offen"]] },
  { satz: "beute", ziel: ["ein Eintrag ohne Pfad: nicht geprueft","ein Eintrag als blosse Zeichenkette: nicht geprueft"], luecke: true, ersetze: [[KARTEN, "  if (!eintrag || typeof eintrag !== \"object\" || typeof eintrag.pfad !== \"string\"\n      || !eintrag.pfad) {", "  if (!eintrag) {"]] },
  { satz: "beute", ziel: ["freier Listenname: die Vorderseite traegt den Namen aus der Liste","freier Listenname: die Rueckseite traegt den Namen aus der Liste"], ersetze: [[KARTEN, "    src: zeichenAdresse(assetUrl(wer.release, \"\", eintrag.pfad)),", "    src: zeichenAdresse(assetUrl(wer.release, \"\", `${wer.kennung}-${ziel}.webp`)),"]] },
  { satz: "beute", ziel: ["Vorderseite: Breite","und die Masse kommen aus der Liste"], ersetze: [[KARTEN, "    breite: Number.isFinite(eintrag.breite) ? eintrag.breite : null,", "    breite: Number.isFinite(eintrag.breite) ? eintrag.hoehe : null,"]] },
  { satz: "beute", ziel: ["Vorderseite: Hoehe","Symbol: quadratisch gelistet","und die Masse kommen aus der Liste"], ersetze: [[KARTEN, "    hoehe: Number.isFinite(eintrag.hoehe) ? eintrag.hoehe : null,", "    hoehe: null,"]] },
  { satz: "beute", ziel: ["ein oertlicher gespeicherter Pfad laesst den Vorrang wie er war","eine unbekannte Rolle faellt in den dritten Ausgang"], ersetze: [[KARTEN, "    src: oertlich || gespeichert || null,", "    src: gespeichert || oertlich || null,"]] },
  { satz: "beute", ziel: ["ohne oertlichen Pfad bleibt der gespeicherte"], luecke: true, ersetze: [[KARTEN, "    src: oertlich || gespeichert || null,", "    src: oertlich || null,"]] },
  { satz: "beute", ziel: ["die Liste sagt nein, also kommt null","der oertliche Pfad springt NICHT ein","item-sheet-extender: die Liste kennt hinten nichts, also keine Rueckseite","item-companion: die Liste kennt hinten nichts, also keine Rueckseite"], ersetze: [[KARTEN, "    return { src: null, breite: null, hoehe: null, platzhalter: null }", "    return { src: oertlich, breite: null, hoehe: null, platzhalter: null }"]] },
  { satz: "beute", ziel: ["und die Masse kommen aus der Liste"], ersetze: [[KARTEN, "    return { src: befund.src, breite: befund.breite, hoehe: befund.hoehe, platzhalter }", "    return { src: befund.src, breite: null, hoehe: null, platzhalter }"]] },
  { satz: "beute", ziel: ["die Oberflaeche bietet sie damit nicht an","Tor wirft: vorne der oertliche Pfad","Tor wirft: hinten der oertliche Pfad"], ersetze: [[KARTEN, "  return befund.zustand === true\n", "  return befund.zustand !== false\n"]] },
  { satz: "beute", ziel: ["vergessen heisst vergessen","und danach wird neu geholt","danach ist der Kartenmerker geleert"], ersetze: [[KARTEN, "  listen.delete(String(release))", "  listen.has(String(release))"]] },
  { satz: "beute", ziel: ["zehn gleichzeitige Aufrufe, ein zusaetzlicher Abruf","eine Abweisung am Tor","eine Antwort ohne Verbindung","eine Fehlseite als JSON","karten ist kein Objekt","gar kein JSON","ein Netzfehler ist keine Liste","ohne Schluessel keine Liste","Rueckseite: gibt es nicht","Rueckseite: keine Adresse","die Oberflaeche darf sie nicht anbieten","ohne Liste: nicht geprueft statt gibt es nicht","ein Eintrag ohne Pfad: nicht geprueft","ein Eintrag als blosse Zeichenkette: nicht geprueft","und welche Rollen liegen","und danach wird neu geholt","dafuer wurde die Liste geholt","und es wurde NICHTS geholt","item-sheet-extender: hinten die Toradresse aus der Liste","item-companion: hinten die Toradresse aus der Liste","danach ist der Kartenmerker geleert"], ersetze: [[KARTEN, "  if (release === undefined || release === null) { listen.clear(); return }", "  if (release === undefined || release === null) { return }"]] },
  { satz: "beute", ziel: ["und welche Rollen liegen"], ersetze: [[KARTEN, "      for (const r of Object.keys(ROLLEN)) rollen[r] = !!e.wert.karten[r]", "      for (const r of Object.keys(ROLLEN)) rollen[r] = true"]] },
  { satz: "beute", ziel: ["der Bericht nennt das Release"], ersetze: [[KARTEN, "    je.push({ release, liste: !!e.wert, rollen, alter_ms: Date.now() - e.stand })", "    je.push({ release: \"?\", liste: !!e.wert, rollen, alter_ms: Date.now() - e.stand })"]] },
  // stre-T-208: zwei Eintraege entfernt, beide gleichwertige Mutanten. `eintrag["pfad"]`
  // statt `eintrag.pfad` und ein ungenutzter Export `muster` aendern kein Verhalten;
  // gemessen gegen den Satz beute rot nur an den entfernten Quelltextproben, sonst 0.
  { satz: "beute", ziel: ["[Struktur] stream-karten holt den Merker"], ersetze: [[KARTEN, "import { einmal, frisch, merken, ohneAbfrage } from \"./stream-merker.mjs\"", "import { einmal, frisch, merken, ohneAbfrage } from \"./stream-merker.mjs?eigen\""]] },
  { satz: "beute", ziel: ["[Struktur] stream-posen holt denselben Merker"], ersetze: [[POSEN, "import { einmal, frisch, merken, ohneAbfrage } from \"./stream-merker.mjs\"", "import { einmal, frisch, merken, ohneAbfrage } from \"./stream-merker.mjs?eigen\""]] },
  { satz: "beute", ziel: ["[Struktur] keine der beiden Dateien hat einen eigenen Merker"], ersetze: [[KARTEN, "import { einmal, frisch, merken, ohneAbfrage } from \"./stream-merker.mjs\"", "import { einmal, frisch, merken as merkenGeteilt, ohneAbfrage } from \"./stream-merker.mjs\"\nfunction merken(...a) { return merkenGeteilt(...a) }"]] },
  { satz: "beute", ziel: ["viele Releases: gemerkt bleiben hoechstens KARTE_MAX"], ersetze: [[MERKER, "  while (karte.size >= KARTE_MAX) {", "  while (karte.size >= KARTE_MAX * 2) {"]] },
  { satz: "beute", ziel: ["Beutepraefix"], ersetze: [[SETTINGS, "export const BEUTE_PRAEFIX = \"beneos_lt_\"", "export const BEUTE_PRAEFIX = \"beneos_lo_\""]] },
  { satz: "beute", ziel: ["Praefix in der Mitte ist keine Beute"], ersetze: [[SETTINGS, "  return String(release || \"\").startsWith(BEUTE_PRAEFIX)", "  return String(release || \"\").includes(BEUTE_PRAEFIX)"]] },
  { satz: "beute", ziel: ["ein Beutename ist keine Kreatur","die Beuteadresse","eine Battlemap behaelt ihre Variante","Tor: Rolle","Tor: ueber das Tor","Tor: Release aus dem Pfad","und zwar auf `_karten.json` im eigenen Raum","Vorderseite: vorhanden","Vorderseite: Adresse","Vorderseite: Breite","Vorderseite: Hoehe","Symbol: quadratisch gelistet","Rueckseite aus dem Vorderseitenpfad gefragt"], ersetze: [[SETTINGS, "  return String(release || \"\").startsWith(KREATUR_PRAEFIX)", "  return String(release || \"\").includes(\"beneos_\")"]] },
  { satz: "beute", ziel: ["item-sheet-extender: vorne die Toradresse aus der Liste","item-sheet-extender: die Vorderseite kommt weiter","item-sheet-extender: ohne gespeicherte Adresse kommt vorne der oertliche Pfad"], ersetze: [[SHEET, "    const vorne = await karteFuerBlatt(\n      loot.render?.frontCardWebp || null, cloudCards.front, \"front\");", "    const vorne = karteFuerBlatt(\n      loot.render?.frontCardWebp || null, cloudCards.front, \"front\");"]] },
  { satz: "beute", ziel: ["item-sheet-extender: ohne gespeicherte Adresse kommt vorne der oertliche Pfad"], ersetze: [[SHEET, "    const vorne = await karteFuerBlatt(\n      loot.render?.frontCardWebp || null, cloudCards.front, \"front\");", "    const vorne = await karteFuerBlatt(\n      loot.render?.frontCardWebp || null, null, \"front\");"]] },
  { satz: "beute", ziel: ["item-companion: vorne die Toradresse aus der Liste","item-companion: die Vorderseite kommt weiter","item-companion: ohne gespeicherte Adresse kommt vorne der oertliche Pfad"], ersetze: [[COMP, "    const vorne = await karteFuerBlatt(\n      render.frontCardWebp || null, cloudCards.front, \"front\");", "    const vorne = karteFuerBlatt(\n      render.frontCardWebp || null, cloudCards.front, \"front\");"]] },
  { satz: "beute", ziel: ["item-companion: ohne gespeicherte Adresse kommt vorne der oertliche Pfad"], ersetze: [[COMP, "    const vorne = await karteFuerBlatt(\n      render.frontCardWebp || null, cloudCards.front, \"front\");", "    const vorne = await karteFuerBlatt(\n      render.frontCardWebp || null, null, \"front\");"]] },
  { satz: "beute", ziel: ["item-sheet-extender: hinten die Toradresse aus der Liste","item-sheet-extender: die Liste kennt hinten nichts, also keine Rueckseite","item-sheet-extender: und hinten ebenso"], ersetze: [[SHEET, "    const hinten = await karteFuerBlatt(\n      loot.render?.backCardWebp || null, cloudCards.back, \"back\");", "    const hinten = karteFuerBlatt(\n      loot.render?.backCardWebp || null, cloudCards.back, \"back\");"]] },
  { satz: "beute", ziel: ["item-sheet-extender: und hinten ebenso"], ersetze: [[SHEET, "    const hinten = await karteFuerBlatt(\n      loot.render?.backCardWebp || null, cloudCards.back, \"back\");", "    const hinten = await karteFuerBlatt(\n      loot.render?.backCardWebp || null, null, \"back\");"]] },
  { satz: "beute", ziel: ["item-sheet-extender: hinten die Toradresse aus der Liste","item-sheet-extender: die Liste kennt hinten nichts, also keine Rueckseite"], luecke: true, ersetze: [[SHEET, "    const hinten = await karteFuerBlatt(\n      loot.render?.backCardWebp || null, cloudCards.back, \"back\");", "    const hinten = await karteFuerBlatt(\n      loot.render?.backCardWebp || null, cloudCards.back, \"front\");"]] },
  { satz: "beute", ziel: ["item-companion: hinten die Toradresse aus der Liste","item-companion: die Liste kennt hinten nichts, also keine Rueckseite","item-companion: und hinten ebenso"], ersetze: [[COMP, "    const hinten = await karteFuerBlatt(\n      render.backCardWebp || null, cloudCards.back, \"back\");", "    const hinten = karteFuerBlatt(\n      render.backCardWebp || null, cloudCards.back, \"back\");"]] },
  { satz: "beute", ziel: ["item-companion: und hinten ebenso"], ersetze: [[COMP, "    const hinten = await karteFuerBlatt(\n      render.backCardWebp || null, cloudCards.back, \"back\");", "    const hinten = await karteFuerBlatt(\n      render.backCardWebp || null, null, \"back\");"]] },
  { satz: "beute", ziel: ["item-companion: hinten die Toradresse aus der Liste","item-companion: die Liste kennt hinten nichts, also keine Rueckseite"], luecke: true, ersetze: [[COMP, "    const hinten = await karteFuerBlatt(\n      render.backCardWebp || null, cloudCards.back, \"back\");", "    const hinten = await karteFuerBlatt(\n      render.backCardWebp || null, cloudCards.back, \"front\");"]] },
  { satz: "beute", ziel: ["item-sheet-extender: hinten die Toradresse aus der Liste","item-sheet-extender: die Liste kennt hinten nichts, also keine Rueckseite"], ersetze: [[SHEET, "    const backCard  = hinten.src;", "    const backCard  = cloudCards.back || hinten.src;"]] },
  { satz: "beute", ziel: ["item-companion: hinten die Toradresse aus der Liste","item-companion: die Liste kennt hinten nichts, also keine Rueckseite"], ersetze: [[COMP, "    const backCard  = hinten.src;", "    const backCard  = cloudCards.back || hinten.src;"]] },
  { satz: "beute", ziel: ["Streamen an: vorne steht der Platzhalter","kein Kartenfeld traegt den Schluessel","ohne Rueckseite am Tor: vorne der Platzhalter"], ersetze: [[CLOUD, "          lootRender.frontCardWebp = _beneosBeutePlatzhalter(itemKey, frontRoh)", "          lootRender.frontCardWebp = assetUrl(`${BEUTE_PRAEFIX}${itemKey}`, \"\", frontRoh)"]] },
  { satz: "beute", ziel: ["Streamen an: hinten steht der Platzhalter","kein Kartenfeld traegt den Schluessel","ohne Vorderseite am Tor: hinten der Platzhalter","ein Name mit Leerzeichen: hinten weiter der Platzhalter"], ersetze: [[CLOUD, "          lootRender.backCardWebp = _beneosBeutePlatzhalter(itemKey, backRoh)", "          lootRender.backCardWebp = assetUrl(`${BEUTE_PRAEFIX}${itemKey}`, \"\", backRoh)"]] },
  { satz: "beute", ziel: ["ohne Rueckseite am Tor: hinten der oertliche Pfad","ohne Rueckseite am Tor: die Rueckseite wird hochgeladen","ohne Vorderseite am Tor: hinten der Platzhalter","ohne Vorderseite am Tor: die Vorderseite wird hochgeladen"], ersetze: [[CLOUD, "        && await _beneosBeuteKarteAmTor(itemKey, backRoh, \"back\")", "        && await _beneosBeuteKarteAmTor(itemKey, backRoh, \"front\")"]] },
  { satz: "beute", ziel: ["ohne Rueckseite am Tor: vorne der Platzhalter","ohne Rueckseite am Tor: die Rueckseite wird hochgeladen","ohne Vorderseite am Tor: vorne der oertliche Pfad","ohne Vorderseite am Tor: die Vorderseite wird hochgeladen"], ersetze: [[CLOUD, "        && await _beneosBeuteKarteAmTor(itemKey, frontRoh, \"front\")", "        && await _beneosBeuteKarteAmTor(itemKey, backRoh, \"back\")"]] },
  { satz: "beute", ziel: ["hochgeladen wird nur das Symbol","ohne Rueckseite am Tor: die Rueckseite wird hochgeladen"], ersetze: [[CLOUD, "      if (!frontStreamt) {\n", "      if (true) {\n"]] },
  { satz: "beute", ziel: ["hochgeladen wird nur das Symbol","ohne Vorderseite am Tor: die Vorderseite wird hochgeladen","ein Name mit Leerzeichen: er wird hochgeladen"], ersetze: [[CLOUD, "      if (!backStreamt) {\n", "      if (true) {\n"]] },
  { satz: "beute", ziel: ["ohne Kartenfelder: alle drei Bilder werden hochgeladen","ohne Kartenfelder: es wird gewarnt"], ersetze: [[CLOUD, "      const hatKartenfelder = !!kartenfelder && typeof kartenfelder === \"object\"", "      const hatKartenfelder = true"]] },
  { satz: "beute", ziel: ["Streamen aus: vorne der oertliche Pfad","Streamen aus: hinten der oertliche Pfad","Streamen aus: alle drei Bilder werden hochgeladen","Streamen aus: das Tor wird nicht gefragt"], luecke: true, ersetze: [[CLOUD, "function _beneosBeuteStreamt() {\n  return lieferungStreamt()", "function _beneosBeuteStreamt() {\n  return true"]] },
  { satz: "beute", ziel: ["ein Zeichen ausserhalb der Liste: vorne der oertliche Pfad"], ersetze: [[CLOUD, "  return /^[A-Za-z0-9._-]+\\.webp$/.test(String(filename || \"\"))", "  return /^.+\\.webp$/.test(String(filename || \"\"))"]] },
  { satz: "beute", ziel: ["danach ist der Kartenmerker geleert"], ersetze: [[CLOUD, "      if (frontStreamt || backStreamt) kartenVergessen(`${BEUTE_PRAEFIX}${itemKey}`)\n", "\n"]] },
  { satz: "beute", ziel: ["das Symbolfeld bekommt keine Adresse, nur den neuen Ordner","ohne Rueckseite am Tor: hinten der oertliche Pfad","ohne Vorderseite am Tor: vorne der oertliche Pfad","Streamen aus: vorne der oertliche Pfad","Streamen aus: hinten der oertliche Pfad","ein Name mit Leerzeichen: vorne der oertliche Pfad","ein Zeichen ausserhalb der Liste: vorne der oertliche Pfad","Tor wirft: vorne der oertliche Pfad","Tor wirft: hinten der oertliche Pfad"], luecke: true, ersetze: [[CLOUD, "            lootRender[k] = lootRender[k].replaceAll(\"beneos_assets/beneos_items/\", \"beneos_assets/cloud/items/\")", "            lootRender[k] = lootRender[k]"]] },
  { satz: "beute", ziel: ["das Bild des Gegenstands bleibt der oertliche Pfad"], ersetze: [[CLOUD, "      itemObjectData.img = `${finalFolder}/${itemData.itemImage.icon.filename}`", "      itemObjectData.img = _beneosBeutePlatzhalter(itemKey, itemData.itemImage.icon.filename)"]] },
  { satz: "beute", ziel: ["das Symbolfeld bekommt keine Adresse, nur den neuen Ordner"], ersetze: [[CLOUD, "          lootRender.backCardWebp = _beneosBeutePlatzhalter(itemKey, backRoh)\n        }\n", "          lootRender.backCardWebp = _beneosBeutePlatzhalter(itemKey, backRoh)\n        }\n        lootRender.iconWebp = _beneosBeutePlatzhalter(itemKey, \"x-icon.webp\")\n"]] },
  { satz: "beute", ziel: ["ohne Kartenfelder: es wird gewarnt"], luecke: true, ersetze: [[CLOUD, "      if (beuteStreamt && !hatKartenfelder) {\n        console.warn(", "      if (false) {\n        console.warn("]] },
  { satz: "beute", ziel: ["Kreaturenpraefix unveraendert","eine Kreatur bleibt auf /c/"], ersetze: [[SETTINGS, "export const KREATUR_PRAEFIX = \"beneos_ct_\"", "export const KREATUR_PRAEFIX = \"beneos_kt_\""]] },
  { satz: "beute", ziel: ["ein Kreaturenname ist keine Beute","ein Kartenname ist keine Beute","eine Battlemap behaelt ihre Variante","eine Kreatur hat hier keine Liste","und erzeugt keinen Abruf"], ersetze: [[SETTINGS, "  return String(release || \"\").startsWith(BEUTE_PRAEFIX)", "  return String(release || \"\").startsWith(\"beneos_\")"]] },
  { satz: "beute", ziel: ["leer ist keine Beute","undefined ist keine Beute"], ersetze: [[SETTINGS, "  return String(release || \"\").startsWith(BEUTE_PRAEFIX)", "  return !release || String(release).startsWith(BEUTE_PRAEFIX)"]] },
  { satz: "beute", ziel: ["eine mitgegebene Variante faellt weg"], ersetze: [[SETTINGS, "    return [\"l\", encodeURIComponent(release), clean]", "    return variant ? [\"l\", encodeURIComponent(release), encodeURIComponent(variant), clean] : [\"l\", encodeURIComponent(release), clean]"]] },
  { satz: "beute", ziel: ["eine Kreatur bleibt auf /c/"], ersetze: [[SETTINGS, "    return [\"c\", encodeURIComponent(release), clean]", "    return [\"l\", encodeURIComponent(release), clean]"]] },
  { satz: "beute", ziel: ["Raum","Tor: Rolle","Tor: ueber das Tor","Tor: Release aus dem Pfad","Tor: ein abweichender Releasename wird GELESEN, nicht gebildet","Vorderseite: vorhanden","Vorderseite: Adresse","Vorderseite: Breite","Vorderseite: Hoehe","Symbol: quadratisch gelistet","Rueckseite aus dem Vorderseitenpfad gefragt"], ersetze: [[SETTINGS, "        raum: \"beute\",\n", "        raum: \"kreatur\",\n"]] },
  { satz: "beute", ziel: ["Release","der Schluessel steht in keinem Feld","hin und zurueck, Release","Tor: Release aus dem Pfad","Tor: ein abweichender Releasename wird GELESEN, nicht gebildet","Vorderseite: vorhanden","Vorderseite: Adresse","Vorderseite: Breite","Vorderseite: Hoehe","Symbol: quadratisch gelistet","Rueckseite aus dem Vorderseitenpfad gefragt"], ersetze: [[SETTINGS, "        raum: \"beute\",\n        release: decodeURIComponent(teile[2]),", "        raum: \"beute\",\n        release: decodeURIComponent(teile[1]),"]] },
  { satz: "beute", ziel: ["Variante ist die leere Aussage"], ersetze: [[SETTINGS, "        raum: \"beute\",\n        release: decodeURIComponent(teile[2]),\n        variant: \"\",", "        raum: \"beute\",\n        release: decodeURIComponent(teile[2]),\n        variant: undefined,"]] },
  { satz: "beute", ziel: ["Pfad","hin und zurueck, Pfad"], ersetze: [[SETTINGS, "        variant: \"\",\n        pfad: teile.slice(3).map(decodeURIComponent).join(\"/\"),\n      }\n    }\n    /*", "        variant: \"\",\n        pfad: teile.slice(2).map(decodeURIComponent).join(\"/\"),\n      }\n    }\n    /*"]] },
  { satz: "beute", ziel: ["der Schluessel steht in keinem Feld"], ersetze: [[SETTINGS, "        raum: \"beute\",\n", "        raum: \"beute\", schluessel: teile[1],\n"]] },
  { satz: "beute", ziel: ["drei Segmente ergeben nichts"], ersetze: [[SETTINGS, "    if (teile[0] === \"l\" && teile.length >= 4) {", "    if (teile[0] === \"l\" && teile.length >= 3) {"]] },
  { satz: "beute", ziel: ["ein vierter Buchstabe ergibt nichts"], ersetze: [[SETTINGS, "    if (teile[0] === \"l\" && teile.length >= 4) {", "    if ((teile[0] === \"l\" || teile[0] === \"x\") && teile.length >= 4) {"]] },
  { satz: "beute", ziel: ["oertlich: Kennung"], ersetze: [[KARTEN, "    kennung: treffer[1],", "    kennung: treffer[2],"]] },
  { satz: "beute", ziel: ["oertlich: Rolle","Tor: Rolle","ein Cache-Brecher stoert nicht","eine grossgeschriebene Rolle wird klein gelesen"], ersetze: [[KARTEN, "    rolle: treffer[2].toLowerCase(),", "    rolle: treffer[1].toLowerCase(),"]] },
  { satz: "beute", ziel: ["oertlich: Release wird gebildet"], ersetze: [[KARTEN, "release: tor ? tor.release : `${BEUTE_PRAEFIX}${treffer[1]}`,", "release: tor ? tor.release : `${treffer[1]}`,"]] },
  { satz: "beute", ziel: ["eine fremde Rolle ist keine Seite"], ersetze: [[KARTEN, "/^(.+)-(front|back|icon)\\.webp$/i", "/^(.+)-([a-z]+)\\.webp$/i"]] },
  { satz: "beute", ziel: ["eine fremde Rolle ist keine Seite","ein nackter Name ohne Rolle ist nichts"], ersetze: [[KARTEN, "/^(.+)-(front|back|icon)\\.webp$/i", "/^(.+?)(?:-(front|back|icon))?\\.webp$/i"], [KARTEN, "    rolle: treffer[2].toLowerCase(),", "    rolle: (treffer[2] || \"front\").toLowerCase(),"]] },
  { satz: "beute", ziel: ["ein Abruf","drei Aufrufe, weiter ein Abruf","zehn gleichzeitige Aufrufe, ein zusaetzlicher Abruf","und danach wird neu geholt","dafuer wurde die Liste geholt","und es wurde NICHTS geholt"], ersetze: [[KARTEN, "      const antwort = await fetch(assetUrl(schluessel, \"\", \"_karten.json\"))", "      await fetch(assetUrl(schluessel, \"\", \"_karten.json\"))\n      const antwort = await fetch(assetUrl(schluessel, \"\", \"_karten.json\"))"]] },
  { satz: "beute", ziel: ["und ihre Adresse traegt die Rueckseite","item-sheet-extender: hinten die Toradresse aus der Liste","item-companion: hinten die Toradresse aus der Liste","freier Listenname: die Rueckseite traegt den Namen aus der Liste","ohne Vorderseite am Tor: hinten der Platzhalter","ohne Vorderseite am Tor: die Vorderseite wird hochgeladen"], ersetze: [[KARTEN, "    src: zeichenAdresse(assetUrl(wer.release, \"\", eintrag.pfad)),", "    src: zeichenAdresse(assetUrl(wer.release, \"\", liste.karten.front.pfad)),"]] },
  { satz: "beute", ziel: ["die Vorderseite gibt es weiter","die Vorderseite derselben Liste kommt weiter","item-sheet-extender: die Vorderseite kommt weiter","item-companion: die Vorderseite kommt weiter","ohne Rueckseite am Tor: vorne der Platzhalter","ohne Rueckseite am Tor: die Rueckseite wird hochgeladen"], ersetze: [[KARTEN, "  if (eintrag === null) return", "  if (eintrag === null || liste.karten.back === null) return"]] },
  { satz: "beute", ziel: ["eine Liste gemerkt","viele Releases: gemerkt bleiben hoechstens KARTE_MAX"], ersetze: [[KARTEN, "  return { listen: listen.size, je }", "  return { listen: listen.size * 2, je }"]] },
  { satz: "beute", ziel: ["eine Toradresse schlaegt den oertlichen Pfad","und die Masse kommen aus der Liste","item-sheet-extender: vorne die Toradresse aus der Liste","item-sheet-extender: hinten die Toradresse aus der Liste","item-sheet-extender: die Vorderseite kommt weiter","item-companion: vorne die Toradresse aus der Liste","item-companion: hinten die Toradresse aus der Liste","item-companion: die Vorderseite kommt weiter"], ersetze: [[KARTEN, "  if (befund.zustand === true) {\n    return { src: befund.src,", "  if (befund.zustand === true && !oertlich) {\n    return { src: befund.src,"]] },
  { satz: "beute", ziel: ["ein oertlicher gespeicherter Pfad laesst den Vorrang wie er war","ohne gespeicherten Wert bleibt der oertliche Pfad","eine unbekannte Rolle faellt in den dritten Ausgang","item-sheet-extender: ohne gespeicherte Adresse kommt vorne der oertliche Pfad","item-sheet-extender: und hinten ebenso","item-companion: ohne gespeicherte Adresse kommt vorne der oertliche Pfad","item-companion: und hinten ebenso"], ersetze: [[KARTEN, "    src: oertlich || gespeichert || null,", "    src: gespeichert || null,"]] },
  { satz: "beute", ziel: ["ohne beides kommt null und keine gebildete Adresse"], ersetze: [[KARTEN, "    src: oertlich || gespeichert || null,", "    src: oertlich || gespeichert || \"\","]] },
  { satz: "beute", ziel: ["oertlich: nicht geprueft","oertlich: keine Adresse","oertlich: kein Abruf","die Oberflaeche bietet sie damit nicht an","ein oertlicher gespeicherter Pfad laesst den Vorrang wie er war","und die Masse bleiben offen, denn ueber eine Platte weiss diese Datei nichts","ohne gespeicherten Wert bleibt der oertliche Pfad","ohne oertlichen Pfad bleibt der gespeicherte","item-sheet-extender: ohne gespeicherte Adresse kommt vorne der oertliche Pfad","item-sheet-extender: und hinten ebenso","item-sheet-extender: dafuer wird nichts geholt","item-companion: ohne gespeicherte Adresse kommt vorne der oertliche Pfad","item-companion: und hinten ebenso","item-companion: dafuer wird nichts geholt"], ersetze: [[KARTEN, "  if (!wer.ueberTor) return offen\n", "\n"], [KARTEN, "  const befund = await karte(gespeichert, rolle)", "  const befund = await karte(gespeichert || oertlich, rolle)"]] },
  { satz: "beute", ziel: ["der Lauf erreicht die Dokumentklasse","Streamen an: vorne steht der Platzhalter","Streamen an: hinten steht der Platzhalter","das Symbolfeld bekommt keine Adresse, nur den neuen Ordner","das Bild des Gegenstands bleibt der oertliche Pfad","hochgeladen wird nur das Symbol","danach ist der Kartenmerker geleert","ohne Rueckseite am Tor: vorne der Platzhalter","ohne Rueckseite am Tor: hinten der oertliche Pfad","ohne Rueckseite am Tor: die Rueckseite wird hochgeladen","ohne Vorderseite am Tor: vorne der oertliche Pfad","ohne Vorderseite am Tor: hinten der Platzhalter","ohne Vorderseite am Tor: die Vorderseite wird hochgeladen","Streamen aus: vorne der oertliche Pfad","Streamen aus: hinten der oertliche Pfad","Streamen aus: alle drei Bilder werden hochgeladen","ohne Kartenfelder: alle drei Bilder werden hochgeladen","ein Name mit Leerzeichen: vorne der oertliche Pfad","ein Name mit Leerzeichen: hinten weiter der Platzhalter","ein Name mit Leerzeichen: er wird hochgeladen","ein Zeichen ausserhalb der Liste: vorne der oertliche Pfad","Tor wirft: vorne der oertliche Pfad","Tor wirft: hinten der oertliche Pfad"], luecke: true, ersetze: [[CLOUD, "      itemObjectData.system.description.value = itemObjectData.system.description.value.replaceAll", "      itemObjectData.system.beschreibung.value = itemObjectData.system.description.value.replaceAll"]] },
  { satz: "beute", ziel: ["die Liste wurde am Tor gefragt","ohne Rueckseite am Tor: hinten der oertliche Pfad","ohne Rueckseite am Tor: die Rueckseite wird hochgeladen","ohne Vorderseite am Tor: vorne der oertliche Pfad","ohne Vorderseite am Tor: die Vorderseite wird hochgeladen","Tor wirft: vorne der oertliche Pfad","Tor wirft: hinten der oertliche Pfad"], ersetze: [[CLOUD, "        && await _beneosBeuteKarteAmTor(itemKey, frontRoh, \"front\")", "        && true"], [CLOUD, "        && await _beneosBeuteKarteAmTor(itemKey, backRoh, \"back\")", "        && true"]] },
  { satz: "geteilt", ziel: ["[Struktur] keine Moduldatei ruft eine Pruefsatznaht"], ersetze: [["scripts/stream/zz-naht-rufer.mjs", null, "import { vorratsSchluesselMitVorratFuerPruefsatz } from \"./stream-fetch.mjs\"\nexport const schluessel = (u) => vorratsSchluesselMitVorratFuerPruefsatz(u)\n"]] },
  { satz: "beute", ziel: ["item-sheet-extender: die Vorlage bekommt den fertigen Kontext mit der Toradresse"], ersetze: [[SHEET, "    const ctx = await ItemSheetExtender._buildContext(loot, item);", "    const ctx = ItemSheetExtender._buildContext(loot, item);"]] },
  { satz: "beute", ziel: ["item-companion: die Vorlage bekommt den fertigen Kontext mit der Toradresse"], ersetze: [[COMP, "    const ctx = await this._context();", "    const ctx = this._context();"]] },
  { satz: "bilder", ziel: ["das erste Fenster zu: die Adresse des zweiten bleibt gehalten"], ersetze: [[BILDER, "    if (eintrag.halter.size) continue\n", "\n"]] },
  { satz: "beute", ziel: ["item-sheet-extender: der Rufer erreicht die Vorlage","item-sheet-extender: die Vorlage bekommt den fertigen Kontext mit der Toradresse"], ersetze: [[SHEET, "    if (!(root instanceof HTMLElement) && !(root instanceof DocumentFragment)) return;", "    if (!(root instanceof DocumentFragment)) return;"]] },
  { satz: "beute", ziel: ["item-companion: der Rufer erreicht die Vorlage","item-companion: die Vorlage bekommt den fertigen Kontext mit der Toradresse"], ersetze: [[COMP, "    const renderFn = foundry.applications.handlebars?.renderTemplate ?? globalThis.renderTemplate;", "    const renderFn = globalThis.renderTemplate;"]] },
  { satz: "bilder", ziel: ["und holt die Adresse kein zweites Mal"], ersetze: [[BILDER, "  if (vorhanden) return vorhanden.versprechen\n", "\n"]] },
  { satz: "bilder", ziel: ["ein zweites Fenster mit derselben Adresse bekommt ein Blob"], ersetze: [[BILDER, "  if (vorhanden) return vorhanden.versprechen\n", "  if (vorhanden) return null\n"]] },
  // ---------------------------------------------------------------- weiche
  // Seit stre-T-108. Die Auslieferungsweiche, die Feldsperre und die Vorabsonde
  // des Installers, die der Satz bis zur Sonde faehrt.
  { satz: "weiche", ziel: ["drei lokale Dateien: das Maximum ist 500","das Maximum steht vorne und bleibt 500","eine einzige Datei: Summe und Maximum sind dieselbe Zahl","Zweig 1, Pin: gezaehlt","Zweig 2, Download-Modus: gezaehlt","Zweig 3, Rolle local: gezaehlt","Zweig 4, unbekannte Rolle: gezaehlt","Zweig 4, Rolle fehlt ganz: gezaehlt","Groesse ist Unfug: das Maximum bleibt die echte Datei","Groesse als Zeichenkette wird gelesen","Download-Modus schlaegt den Pin-Zweig: trotzdem lokal gezaehlt","das Maximum ist das groesste EINZELNE Stueck","die Sonde fragt nach dem groessten lokalen Stueck, 310 KB","eine abgewiesene Sonde haelt die Installation vor dem Schreiben an","ueber 2 MB fragt sie nach genau der Obergrenze von 2 MB"], ersetze: [[INSTALL,"    if (b > localMaxBytes) localMaxBytes = b","    void b"]] },
  { satz: "weiche", ziel: ["drei lokale Dateien: das Maximum ist 500","das Maximum steht vorne und bleibt 500","eine negative Groesse hebt das Maximum nicht unter null"], ersetze: [[INSTALL,"    if (b > localMaxBytes) localMaxBytes = b","    localMaxBytes = b"]] },
  { satz: "weiche", ziel: ["eine negative Groesse hebt das Maximum nicht unter null"], ersetze: [[INSTALL,"    if (b > localMaxBytes) localMaxBytes = b","    if (b > localMaxBytes || b < 0) localMaxBytes = b"]] },
  { satz: "weiche", ziel: ["drei lokale Dateien: die Summe ist 800","die Summe des Lokalen: Pin plus zwei Portraits"], ersetze: [[INSTALL,"    localBytes += b","    localBytes = b"]] },
  { satz: "weiche", ziel: ["Groesse fehlt: Summe bleibt 0 und nicht NaN","Groesse ist Unfug: die Summe bleibt eine Zahl"], ersetze: [[INSTALL,"    const b = Number(n) || 0","    const b = Number(n)"]] },
  { satz: "weiche", ziel: ["Groesse als Zeichenkette wird gelesen"], ersetze: [[INSTALL,"    const b = Number(n) || 0","    const b = (typeof n === \"number\" ? n : 0) || 0"]] },
  { satz: "weiche", ziel: ["Zweig 1, Pin: gezaehlt","die Summe des Lokalen: Pin plus zwei Portraits"], ersetze: [[INSTALL,"zaehleLokal(entry.bytes)","void entry.bytes",4,1]] },
  { satz: "weiche", ziel: ["Zweig 2, Download-Modus: gezaehlt","Download-Modus schlaegt den Pin-Zweig: trotzdem lokal gezaehlt"], ersetze: [[INSTALL,"zaehleLokal(entry.bytes)","void entry.bytes",4,2]] },
  { satz: "weiche", ziel: ["drei lokale Dateien: die Summe ist 800","drei lokale Dateien: das Maximum ist 500","das Maximum steht vorne und bleibt 500","eine einzige Datei: Summe und Maximum sind dieselbe Zahl","Zweig 3, Rolle local: gezaehlt","Groesse ist Unfug: die Summe bleibt eine Zahl","Groesse ist Unfug: das Maximum bleibt die echte Datei","Groesse als Zeichenkette wird gelesen","die Summe des Lokalen: Pin plus zwei Portraits","das Maximum ist das groesste EINZELNE Stueck","die Sonde fragt nach dem groessten lokalen Stueck, 310 KB","eine abgewiesene Sonde haelt die Installation vor dem Schreiben an","ueber 2 MB fragt sie nach genau der Obergrenze von 2 MB"], ersetze: [[INSTALL,"zaehleLokal(entry.bytes)","void entry.bytes",4,3]] },
  { satz: "weiche", ziel: ["Zweig 4, unbekannte Rolle: gezaehlt","Zweig 4, Rolle fehlt ganz: gezaehlt"], ersetze: [[INSTALL,"zaehleLokal(entry.bytes)","void entry.bytes",4,4]] },
  { satz: "weiche", ziel: ["ein Dokument von 9 MB hebt das Maximum NICHT","die Summe des Lokalen: Pin plus zwei Portraits","das Maximum ist das groesste EINZELNE Stueck"], ersetze: [[INSTALL,"      packInfo[`data/${key.slice(DOC_DIR.length)}`] =","      zaehleLokal(entry.bytes)\n      packInfo[`data/${key.slice(DOC_DIR.length)}`] ="]] },
  { satz: "weiche", ziel: ["und es ist trotzdem im Pack, sonst waere die Null ein Verlust","Dokumente tragen einen Cache-Brecher, damit kein alter Randstand kommt","vier Posten werden geschrieben: Dokument, Pin und zwei Portraits"], ersetze: [[INSTALL,"    if (key.startsWith(DOC_DIR)) {","    if (key.startsWith(DOC_DIR)) { continue"]] },
  { satz: "weiche", ziel: ["Dokumente tragen einen Cache-Brecher, damit kein alter Randstand kommt"], ersetze: [[INSTALL,"        `${assetUrl(release, variant, key)}?t=${Date.now()}`","        `${assetUrl(release, variant, key)}`"]] },
  { satz: "weiche", ziel: ["ein fuehrender Schraegstrich faellt weg"], ersetze: [[INSTALL,"    const key = stripLeadSlash(entry.key)","    const key = String(entry.key)"]] },
  { satz: "weiche", ziel: ["nur nicht ausgelieferte Dateien: als uebergangen verbucht","ein Eintrag wurde uebergangen"], ersetze: [[INSTALL,"      skipped += 1","      skipped += 0"]] },
  { satz: "weiche", ziel: ["nur nicht ausgelieferte Dateien: Maximum 0","nur nicht ausgelieferte Dateien: als uebergangen verbucht","nur nicht ausgelieferte Dateien: packInfo bleibt leer","die Summe des Lokalen: Pin plus zwei Portraits","ein Eintrag wurde uebergangen","vier Posten werden geschrieben: Dokument, Pin und zwei Portraits","und keine Rolle war unbekannt"], ersetze: [[INSTALL,"    if (entry.role === \"skip\") {","    if (entry.role === \"skip-nie\") {"]] },
  { satz: "weiche", ziel: ["Zweig 1, Pin: als Pin verbucht","ein Eintrag ist ein Pin"], ersetze: [[INSTALL,"      pinned += 1","      pinned += 0"]] },
  { satz: "weiche", ziel: ["Pin-Schalter aus: das Standbild bleibt am Rand","Pin-Schalter aus: und es wird nicht lokal gezaehlt","Pin-Schalter aus: es steht als entferntes Ziel"], ersetze: [[INSTALL,"    if (!download && entry.pin && pinStillsEnabled()) {","    if (!download && entry.pin) {"]] },
  { satz: "weiche", ziel: ["Download-Modus schlaegt den Pin-Zweig: nicht als Pin verbucht"], ersetze: [[INSTALL,"    if (!download && entry.pin && pinStillsEnabled()) {","    if (entry.pin && pinStillsEnabled()) {"]] },
  { satz: "weiche", ziel: ["Zweig 4, unbekannte Rolle: sie wird GESAGT, nicht verschluckt","Zweig 4, Rolle fehlt ganz: auch das wird gesagt","ein reiner Streamlauf schreibt nichts: Maximum 0","ein reiner Streamlauf schreibt nichts: Summe 0","und trotzdem sind beide Dateien am Rand verbucht","und trotzdem stehen beide als entfernte Ziele","edge: steht als entferntes Ziel","edge: steht NICHT in packInfo, sonst wuerde er geholt","shared: nimmt die Adresse aus dem Manifest","shared: am geteilten Raum verbucht","shared ohne Adresse: faellt auf die Release-Adresse","Schalter an, aber die Datei ist kein Standbild: bleibt am Rand","der Autorenpfad wird auf den Installationsort umgeschrieben","was ausserhalb von beneos_assets liegt, kommt unter den Paketordner","was schon am Ziel liegt, bleibt unveraendert","ein fuehrender Schraegstrich faellt weg","die Summe des Lokalen: Pin plus zwei Portraits","das Maximum ist das groesste EINZELNE Stueck","der Rand traegt nur die Karte","der geteilte Raum traegt nur den Ton","ein Eintrag ist ein Pin","zwei Dateien bleiben entfernt: Karte und Ton","vier Posten werden geschrieben: Dokument, Pin und zwei Portraits","Nutzen in einem Satz: die Sonde fragt nach 310 KB statt nach 2 MB","die Sonde fragt nach dem groessten lokalen Stueck, 310 KB","eine abgewiesene Sonde haelt die Installation vor dem Schreiben an","ein Lauf ohne lokales Stueck sondiert nicht","und seine Vorabpruefung ist bestanden"], ersetze: [[INSTALL,"    if (!download && entry.pin && pinStillsEnabled()) {","    if (!download && pinStillsEnabled()) {"]] },
  { satz: "weiche", ziel: ["Zweig 1, Pin: landet in packInfo","vier Posten werden geschrieben: Dokument, Pin und zwei Portraits"], ersetze: [[INSTALL,"packInfo[`data/assets/${key}`] = assetUrl(release, variant, key)","void 0",3,1]] },
  { satz: "weiche", ziel: ["Zweig 2, Download-Modus: gezaehlt","Zweig 2, Download-Modus: nichts bleibt entfernt","Zweig 2, Download-Modus: der Schalter steht in der Rueckgabe","Download-Modus schlaegt den Pin-Zweig: nicht als Pin verbucht","Download-Modus: shared wird von seiner eigenen Adresse geholt","Download-Modus: shared ohne Adresse faellt auf die des Release"], ersetze: [[INSTALL,"  const download = downloadMode()","  const download = false"]] },
  { satz: "weiche", ziel: ["Download-Modus: shared wird von seiner eigenen Adresse geholt"], ersetze: [[INSTALL,"        ? (entry.url || assetUrl(release, variant, key))","        ? (assetUrl(release, variant, key))"]] },
  { satz: "weiche", ziel: ["Download-Modus: shared ohne Adresse faellt auf die des Release"], ersetze: [[INSTALL,"        ? (entry.url || assetUrl(release, variant, key))","        ? (entry.url || \"\")"]] },
  { satz: "weiche", ziel: ["Zweig 2, Download-Modus: der Schalter steht in der Rueckgabe"], ersetze: [[INSTALL,"pinned, download }","pinned, download: false }"]] },
  { satz: "weiche", ziel: ["und trotzdem sind beide Dateien am Rand verbucht","der Rand traegt nur die Karte"], ersetze: [[INSTALL,"      edgeBytes += entry.bytes || 0","      edgeBytes += 0"]] },
  { satz: "weiche", ziel: ["ein reiner Streamlauf schreibt nichts: Maximum 0","ein reiner Streamlauf schreibt nichts: Summe 0","und trotzdem sind beide Dateien am Rand verbucht","und trotzdem stehen beide als entfernte Ziele","edge: steht als entferntes Ziel","edge: steht NICHT in packInfo, sonst wuerde er geholt","Pin-Schalter aus: und es wird nicht lokal gezaehlt","Pin-Schalter aus: es steht als entferntes Ziel","der Autorenpfad wird auf den Installationsort umgeschrieben","was ausserhalb von beneos_assets liegt, kommt unter den Paketordner","was schon am Ziel liegt, bleibt unveraendert","ein fuehrender Schraegstrich faellt weg","die Summe des Lokalen: Pin plus zwei Portraits","das Maximum ist das groesste EINZELNE Stueck","der Rand traegt nur die Karte","zwei Dateien bleiben entfernt: Karte und Ton","vier Posten werden geschrieben: Dokument, Pin und zwei Portraits","und keine Rolle war unbekannt","Nutzen in einem Satz: die Sonde fragt nach 310 KB statt nach 2 MB","die Sonde fragt nach dem groessten lokalen Stueck, 310 KB","eine abgewiesene Sonde haelt die Installation vor dem Schreiben an","ein Lauf ohne lokales Stueck sondiert nicht","und seine Vorabpruefung ist bestanden"], ersetze: [[INSTALL,"    if (entry.role === \"edge\") {","    if (entry.role === \"edge-nie\") {"]] },
  { satz: "weiche", ziel: ["und trotzdem stehen beide als entfernte Ziele","edge: steht als entferntes Ziel","Pin-Schalter aus: es steht als entferntes Ziel","der Autorenpfad wird auf den Installationsort umgeschrieben","was ausserhalb von beneos_assets liegt, kommt unter den Paketordner","was schon am Ziel liegt, bleibt unveraendert","ein fuehrender Schraegstrich faellt weg","zwei Dateien bleiben entfernt: Karte und Ton"], ersetze: [[INSTALL,"      streamTargets.set(stripLeadSlash(installedPath(key)),","      void (stripLeadSlash(installedPath(key)),",2,1]] },
  { satz: "weiche", ziel: ["shared: nimmt die Adresse aus dem Manifest"], ersetze: [[INSTALL,"      const url = entry.url || assetUrl(release, variant, key)","      const url = assetUrl(release, variant, key)"]] },
  { satz: "weiche", ziel: ["shared ohne Adresse: faellt auf die Release-Adresse"], ersetze: [[INSTALL,"      const url = entry.url || assetUrl(release, variant, key)","      const url = entry.url || \"\""]] },
  { satz: "weiche", ziel: ["shared: am geteilten Raum verbucht","shared: nicht am Rand verbucht","der Rand traegt nur die Karte","der geteilte Raum traegt nur den Ton"], ersetze: [[INSTALL,"      sharedBytes += entry.bytes || 0","      edgeBytes += entry.bytes || 0"]] },
  { satz: "weiche", ziel: ["shared: nimmt die Adresse aus dem Manifest","shared ohne Adresse: faellt auf die Release-Adresse","zwei Dateien bleiben entfernt: Karte und Ton"], ersetze: [[INSTALL,"      streamTargets.set(stripLeadSlash(installedPath(key)), url)","      void url"]] },
  { satz: "weiche", ziel: ["und keine Rolle war unbekannt"], ersetze: [[INSTALL,"    if (entry.role === \"local\") {","    if (entry.role === \"lokal\") {"]] },
  { satz: "weiche", ziel: ["vier Posten werden geschrieben: Dokument, Pin und zwei Portraits"], ersetze: [[INSTALL,"packInfo[`data/assets/${key}`] = assetUrl(release, variant, key)","void 0",3,2]] },
  { satz: "weiche", ziel: ["Zweig 4, unbekannte Rolle: landet in packInfo"], ersetze: [[INSTALL,"packInfo[`data/assets/${key}`] = assetUrl(release, variant, key)","void 0",3,3]] },
  { satz: "weiche", ziel: ["Zweig 4, unbekannte Rolle: sie wird GESAGT, nicht verschluckt","Zweig 4, Rolle fehlt ganz: auch das wird gesagt"], ersetze: [[INSTALL,"    console.warn(`Beneos Stream | unbekannte Rolle","    console.debug(`Beneos Stream | unbekannte Rolle"]] },
  { satz: "weiche", ziel: ["der Autorenpfad wird auf den Installationsort umgeschrieben"], ersetze: [[INSTALL,"  const swapped = inWorld.includes(PACK_SOURCE_PREFIX)","  const swapped = false"]] },
  { satz: "weiche", ziel: ["der Autorenpfad wird auf den Installationsort umgeschrieben","was schon am Ziel liegt, bleibt unveraendert","ein fuehrender Schraegstrich faellt weg"], ersetze: [[INSTALL,"    ? swapped\n","    ? PACKAGED_INSTALL_PREFIX + swapped\n"]] },
  { satz: "weiche", ziel: ["was ausserhalb von beneos_assets liegt, kommt unter den Paketordner"], ersetze: [[INSTALL,"    : PACKAGED_INSTALL_PREFIX + stripLeadSlash(swapped)","    : swapped"]] },
  { satz: "weiche", ziel: ["ein fuehrender Schraegstrich faellt weg"], ersetze: [[INSTALL,"const stripLeadSlash = (p) => String(p).replace(/^\\/+/, \"\")","const stripLeadSlash = (p) => String(p)"]] },
  { satz: "weiche", ziel: ["das Portrait in `img` bleibt der oertliche Pfad","das Symbol eines eingebetteten Gegenstands ebenso","die Sperre meldet sich genau einmal","und nennt das Feld","und nennt den Pfad der Datei","dieselbe Datei meldet sich nicht zweimal","gesperrt wird sie trotzdem","ein `img`-Feld mit HTML darin bleibt ganz unberuehrt","Feldliste: `img` bleibt oertlich","`img` zwei Ebenen tief bleibt oertlich","ein Array unter `img` gibt sein Feld an jeden Eintrag weiter"], ersetze: [[INSTALL,"const FELDER_NIE = new Set([\"img\"])","const FELDER_NIE = new Set([])"]] },
  { satz: "weiche", ziel: ["das Leinwandbild in `texture.src` geht ans Tor, schluesselfrei","die Sperre meldet sich genau einmal","dieselbe Datei meldet sich nicht zweimal","`src` geht ans Tor","`background.src` geht ans Tor","`src` einer Journalseite geht ans Tor","dabei meldet sich die Sperre nicht","dabei meldet sich die Sperre weiterhin nicht","Feldliste: `src` geht ans Tor","daneben geht `src` auf derselben Ebene ans Tor"], ersetze: [[INSTALL,"const FELDER_NIE = new Set([\"img\"])","const FELDER_NIE = new Set([\"img\", \"src\"])"]] },
  { satz: "weiche", ziel: ["`thumb` geht ans Tor","dabei meldet sich die Sperre nicht","dabei meldet sich die Sperre weiterhin nicht","Feldliste: `thumb` geht ans Tor"], ersetze: [[INSTALL,"const FELDER_NIE = new Set([\"img\"])","const FELDER_NIE = new Set([\"img\", \"thumb\"])"]] },
  { satz: "weiche", ziel: ["Feldliste: `path` geht ans Tor"], ersetze: [[INSTALL,"const FELDER_NIE = new Set([\"img\"])","const FELDER_NIE = new Set([\"img\", \"path\"])"]] },
  { satz: "weiche", ziel: ["Feldliste: `texture` geht ans Tor"], ersetze: [[INSTALL,"const FELDER_NIE = new Set([\"img\"])","const FELDER_NIE = new Set([\"img\", \"texture\"])"]] },
  { satz: "weiche", ziel: ["Feldliste: `background` geht ans Tor"], ersetze: [[INSTALL,"const FELDER_NIE = new Set([\"img\"])","const FELDER_NIE = new Set([\"img\", \"background\"])"]] },
  { satz: "weiche", ziel: ["Feldliste: `sound` geht ans Tor"], ersetze: [[INSTALL,"const FELDER_NIE = new Set([\"img\"])","const FELDER_NIE = new Set([\"img\", \"sound\"])"]] },
  { satz: "weiche", ziel: ["Feldliste: `video` geht ans Tor"], ersetze: [[INSTALL,"const FELDER_NIE = new Set([\"img\"])","const FELDER_NIE = new Set([\"img\", \"video\"])"]] },
  { satz: "weiche", ziel: ["Feldliste: `file` geht ans Tor"], ersetze: [[INSTALL,"const FELDER_NIE = new Set([\"img\"])","const FELDER_NIE = new Set([\"img\", \"file\"])"]] },
  { satz: "weiche", ziel: ["Feldliste: `icon` geht ans Tor"], ersetze: [[INSTALL,"const FELDER_NIE = new Set([\"img\"])","const FELDER_NIE = new Set([\"img\", \"icon\"])"]] },
  ...["foreground", "overlay", "avatar", "image", "pruefsatzFeld"].map((f) => (
    { satz: "weiche", ziel: [`Feldliste: \`${f}\` geht ans Tor`], ersetze: [[INSTALL, "const FELDER_NIE = new Set([\"img\"])", `const FELDER_NIE = new Set(["img", "${f}"])`]] })),
  { satz: "weiche", ziel: ["das Portrait in `img` bleibt der oertliche Pfad","das Symbol eines eingebetteten Gegenstands ebenso","die Sperre meldet sich genau einmal","und nennt das Feld","und nennt den Pfad der Datei","dieselbe Datei meldet sich nicht zweimal","gesperrt wird sie trotzdem","ein `img`-Feld mit HTML darin bleibt ganz unberuehrt","Feldliste: `img` bleibt oertlich","`img` zwei Ebenen tief bleibt oertlich","ein Array unter `img` gibt sein Feld an jeden Eintrag weiter"], ersetze: [[INSTALL,"      value[k] = applyStreamAddresses(value[k], streamTargets, k, fremd)","      value[k] = applyStreamAddresses(value[k], streamTargets, null, fremd)"]] },
  { satz: "weiche", ziel: ["ein Array unter `img` gibt sein Feld an jeden Eintrag weiter"], ersetze: [[INSTALL,"      value[i] = applyStreamAddresses(value[i], streamTargets, feld, fremd)","      value[i] = applyStreamAddresses(value[i], streamTargets, null, fremd)"]] },
  { satz: "weiche", ziel: ["die Sperre meldet sich genau einmal","dieselbe Datei meldet sich nicht zweimal"], ersetze: [[INSTALL,"        if (!gesperrtGemeldet.has(schluessel)) {","        if (true) {"]] },
  { satz: "weiche", ziel: ["die Meldung traegt den Streamschluessel NICHT","und auch nicht die gebildete Toradresse"], ersetze: [[INSTALL,"          console.warn(`Beneos Stream | ${schluessel} ist als Toradresse fuer `","          console.warn(`Beneos Stream | ${waere} ist als Toradresse fuer `"]] },
  { satz: "weiche", ziel: ["und nennt das Feld"], ersetze: [[INSTALL,"            + `das Feld \"${feld}\" angekommen und bleibt oertlich. Ein `","            + `das Feld angekommen und bleibt oertlich. Ein `"]] },
  { satz: "weiche", ziel: ["ein `img`-Feld mit HTML darin bleibt ganz unberuehrt"], ersetze: [[INSTALL,"    if (feld !== null && FELDER_NIE.has(feld)) {","    if (feld !== null && FELDER_NIE.has(feld) && !value.includes(\"<\")) {"]] },
  { satz: "weiche", ziel: ["das Leinwandbild in `texture.src` geht ans Tor, schluesselfrei","`src` geht ans Tor","`thumb` geht ans Tor","`background.src` geht ans Tor","`src` einer Journalseite geht ans Tor","Feldliste: `src` geht ans Tor","Feldliste: `thumb` geht ans Tor","Feldliste: `path` geht ans Tor","Feldliste: `texture` geht ans Tor","Feldliste: `background` geht ans Tor","Feldliste: `sound` geht ans Tor","Feldliste: `video` geht ans Tor","Feldliste: `file` geht ans Tor","Feldliste: `icon` geht ans Tor","daneben geht `src` auf derselben Ebene ans Tor"], ersetze: [[INSTALL,"    if (target) return fremd && !istFremdLeser(fremd) ? target : schluesselfreiAdresse(target)","    if (target) return value"]] },
  { satz: "weiche", ziel: ["und die Adresse im eingebetteten HTML auch, als Form (a) ohne Schluessel"], ersetze: [[INSTALL,"    if (!value.includes(\"<\") || !value.includes(\"src=\")) return value","    return value"]] },
  { satz: "weiche", ziel: ["Zweig 1, Pin: NICHT am Rand gezaehlt","der Rand traegt nur die Karte"], ersetze: [[INSTALL,"      pinned += 1","      pinned += 1\n      edgeBytes += entry.bytes || 0"]] },
  { satz: "weiche", ziel: ["drei lokale Dateien: das Maximum ist 500","das Maximum steht vorne und bleibt 500","eine einzige Datei: Summe und Maximum sind dieselbe Zahl","Zweig 1, Pin: gezaehlt","Zweig 2, Download-Modus: gezaehlt","Zweig 3, Rolle local: gezaehlt","Zweig 4, unbekannte Rolle: gezaehlt","Zweig 4, Rolle fehlt ganz: gezaehlt","ein reiner Streamlauf schreibt nichts: Maximum 0","leeres Manifest: Maximum 0","leeres Manifest: und es ist eine ZAHL, kein undefined","nur nicht ausgelieferte Dateien: Maximum 0","ein Dokument von 9 MB hebt das Maximum NICHT","Groesse fehlt: Maximum 0","Groesse ist Unfug: das Maximum bleibt die echte Datei","Groesse als Zeichenkette wird gelesen","eine negative Groesse hebt das Maximum nicht unter null","Pin-Schalter aus: und es wird nicht lokal gezaehlt","Download-Modus schlaegt den Pin-Zweig: trotzdem lokal gezaehlt","das Maximum ist das groesste EINZELNE Stueck","Nutzen in einem Satz: die Sonde fragt nach 310 KB statt nach 2 MB","die Sonde fragt nach dem groessten lokalen Stueck, 310 KB","eine abgewiesene Sonde haelt die Installation vor dem Schreiben an","ueber 2 MB fragt sie nach genau der Obergrenze von 2 MB"], ersetze: [[INSTALL,"  let localMaxBytes = 0","  let localMaxBytes"]] },
  { satz: "weiche", ziel: ["Groesse fehlt: Maximum 0","Groesse fehlt: Summe bleibt 0 und nicht NaN"], ersetze: [[INSTALL,"    const b = Number(n) || 0","    const b = Number(n ?? 1) || 0"]] },
  { satz: "weiche", ziel: ["und nennt den Pfad der Datei"], ersetze: [[INSTALL,"          console.warn(`Beneos Stream | ${schluessel} ist als Toradresse fuer `","          console.warn(`Beneos Stream | eine Datei ist als Toradresse fuer `"]] },
  { satz: "weiche", ziel: ["das Symbol eines eingebetteten Gegenstands ebenso","gesperrt wird sie trotzdem","`img` zwei Ebenen tief bleibt oertlich","ein Array unter `img` gibt sein Feld an jeden Eintrag weiter"], ersetze: [[INSTALL,"        if (!gesperrtGemeldet.has(schluessel)) {","        if (gesperrtGemeldet.has(schluessel)) return waere\n        if (!gesperrtGemeldet.has(schluessel)) {"]] },
  { satz: "weiche", ziel: ["die Sonde fragt nach dem groessten lokalen Stueck, 310 KB","eine abgewiesene Sonde haelt die Installation vor dem Schreiben an","eine Weiche, die 123456 meldet, ergibt eine Probe von 123456"], ersetze: [[NATIV,"      ? Math.min(gemessen, PREFLIGHT_SIZE_PROBE_BYTES)","      ? PREFLIGHT_SIZE_PROBE_BYTES"]] },
  { satz: "weiche", ziel: ["ueber 2 MB fragt sie nach genau der Obergrenze von 2 MB"], ersetze: [[NATIV,"      ? Math.min(gemessen, PREFLIGHT_SIZE_PROBE_BYTES)","      ? gemessen"]] },
  { satz: "weiche", ziel: ["die Sonde fragt nach dem groessten lokalen Stueck, 310 KB","eine Weiche, die 123456 meldet, ergibt eine Probe von 123456"], luecke: true, ersetze: [[NATIV,"    if (!(await this.#serverRefusesSize(dir, groesse))) return { ok: true }","    if (!(await this.#serverRefusesSize(dir, PREFLIGHT_SIZE_PROBE_BYTES))) return { ok: true }"]] },
  { satz: "weiche", ziel: ["ein Lauf ohne lokales Stueck sondiert nicht","und seine Vorabpruefung ist bestanden"], ersetze: [[NATIV,"    if (bekannt && gemessen === 0) return { ok: true }","    void bekannt"]] },
  { satz: "weiche", ziel: ["die Sonde fragt nach dem groessten lokalen Stueck, 310 KB","eine abgewiesene Sonde haelt die Installation vor dem Schreiben an","eine Weiche, die 123456 meldet, ergibt eine Probe von 123456"], luecke: true, ersetze: [[NATIV,"      this._localMaxBytes = built.localMaxBytes || 0","      this._localMaxBytes = built.localMaxBytes || 0\n      this._localMaxBytes = built.localBytes || 0"]] },
  { satz: "weiche", ziel: ["ueber 2 MB fragt sie nach genau der Obergrenze von 2 MB","ein ZIP-Lauf kennt sein groesstes Stueck nicht und fragt nach 2 MB"], ersetze: [[NATIV,"const PREFLIGHT_SIZE_PROBE_BYTES = 2 * 1024 * 1024","const PREFLIGHT_SIZE_PROBE_BYTES = 4 * 1024 * 1024"]] },
  { satz: "weiche", ziel: ["die Sonde fragt nach dem groessten lokalen Stueck, 310 KB","eine abgewiesene Sonde haelt die Installation vor dem Schreiben an","ein Lauf ohne lokales Stueck sondiert nicht","und seine Vorabpruefung ist bestanden","eine Weiche, die 123456 meldet, ergibt eine Probe von 123456"], luecke: true, ersetze: [[NATIV,"    const bekannt = typeof this._localMaxBytes === \"number\"","    const bekannt = false"]] },
  { satz: "weiche", ziel: ["eine abgewiesene Sonde haelt die Installation vor dem Schreiben an"], luecke: true, ersetze: [[NATIV,"      category: INSTALL_ERROR.TOOLARGE,","      category: \"anders\",",3,3]] },
  { satz: "weiche", ziel: ["die Sonde fragt nach dem groessten lokalen Stueck, 310 KB","eine abgewiesene Sonde haelt die Installation vor dem Schreiben an","die Sonde ist der einzige Abruf","ueber 2 MB fragt sie nach genau der Obergrenze von 2 MB","ein ZIP-Lauf kennt sein groesstes Stueck nicht und fragt nach 2 MB","eine Weiche, die 123456 meldet, ergibt eine Probe von 123456"], luecke: true, ersetze: [[NATIV,"      res = await fetch(this._fp.uploadURL, { method: \"POST\", body: fd })","      res = await fetch(this._fp.uploadURL + \"?probe\", { method: \"POST\", body: fd })"]] },
  // ---------------------------------------------------------------- blatt
  // Seit stre-T-108. Hakenname, Riegel und Doppelschutz am Gegenstandsblatt,
  // dazu der Nachbar item-companion als zweite Quelle fuer den Namen.
  { satz: "blatt", ziel: ["und er heisst renderItemSheet5e","ein Item-Blatt auf renderItemSheet5e ruft _inject","dasselbe Blatt auf renderItemSheet ruft _inject nicht","der Nachbar haengt sich an denselben Namen wie dieses Blatt"], ersetze: [[SHEET,"const HAKEN = \"renderItemSheet5e\";","const HAKEN = \"renderItemSheet\";"]] },
  { satz: "blatt", ziel: ["und er heisst renderItemSheet5e","ein Item-Blatt auf renderItemSheet5e ruft _inject","dasselbe Blatt auf renderItemSheetV2 ruft _inject nicht","der Nachbar haengt sich an denselben Namen wie dieses Blatt"], ersetze: [[SHEET,"const HAKEN = \"renderItemSheet5e\";","const HAKEN = \"renderItemSheetV2\";"]] },
  { satz: "blatt", ziel: ["und er heisst renderItemSheet5e","ein Item-Blatt auf renderItemSheet5e ruft _inject","dasselbe Blatt auf renderActorSheet ruft _inject nicht","der Nachbar haengt sich an denselben Namen wie dieses Blatt"], ersetze: [[SHEET,"const HAKEN = \"renderItemSheet5e\";","const HAKEN = \"renderActorSheet\";"]] },
  { satz: "blatt", ziel: ["und er heisst renderItemSheet5e","ein Item-Blatt auf renderItemSheet5e ruft _inject","dasselbe Blatt auf renderJournalSheet ruft _inject nicht","der Nachbar haengt sich an denselben Namen wie dieses Blatt"], ersetze: [[SHEET,"const HAKEN = \"renderItemSheet5e\";","const HAKEN = \"renderJournalSheet\";"]] },
  { satz: "blatt", ziel: ["und er heisst renderItemSheet5e","ein Item-Blatt auf renderItemSheet5e ruft _inject","dasselbe Blatt auf renderDocumentSheetV2 ruft _inject nicht","der Nachbar haengt sich an denselben Namen wie dieses Blatt"], ersetze: [[SHEET,"const HAKEN = \"renderItemSheet5e\";","const HAKEN = \"renderDocumentSheetV2\";"]] },
  { satz: "blatt", ziel: ["und er heisst renderItemSheet5e","ein Item-Blatt auf renderItemSheet5e ruft _inject","dasselbe Blatt auf renderApplicationV2 ruft _inject nicht","der Nachbar haengt sich an denselben Namen wie dieses Blatt"], ersetze: [[SHEET,"const HAKEN = \"renderItemSheet5e\";","const HAKEN = \"renderApplicationV2\";"]] },
  { satz: "blatt", ziel: ["und er heisst renderItemSheet5e","ein Item-Blatt auf renderItemSheet5e ruft _inject","dasselbe Blatt auf renderHandlebarsApplication ruft _inject nicht","der Nachbar haengt sich an denselben Namen wie dieses Blatt"], ersetze: [[SHEET,"const HAKEN = \"renderItemSheet5e\";","const HAKEN = \"renderHandlebarsApplication\";"]] },
  { satz: "blatt", ziel: ["und er heisst renderItemSheet5e","ein Item-Blatt auf renderItemSheet5e ruft _inject","dasselbe Blatt auf renderDocumentSheet5e ruft _inject nicht","der Nachbar haengt sich an denselben Namen wie dieses Blatt"], ersetze: [[SHEET,"const HAKEN = \"renderItemSheet5e\";","const HAKEN = \"renderDocumentSheet5e\";"]] },
  { satz: "blatt", ziel: ["register() meldet genau einen Haken an"], ersetze: [[SHEET,"    Hooks.on(HAKEN, (sheet, htmlOrJq, _data) => {","    Hooks.on(HAKEN, (sheet, htmlOrJq, _data) => {});\n    Hooks.on(HAKEN, (sheet, htmlOrJq, _data) => {"]] },
  { satz: "blatt", ziel: ["ein Actor-Blatt ruft _inject nicht"], luecke: true, ersetze: [[SHEET,"        if (doc?.documentName !== \"Item\") return;","        if (doc?.documentName !== \"Item\") {}"]] },
  { satz: "blatt", ziel: ["ein Blatt, das sein Item unter object fuehrt, ruft _inject"], luecke: true, ersetze: [[SHEET,"        const doc = sheet?.document ?? sheet?.object ?? sheet?.item;","        const doc = sheet?.document ?? sheet?.item;"]] },
  { satz: "blatt", ziel: ["ein Blatt, das sein Item unter item fuehrt, ruft _inject"], luecke: true, ersetze: [[SHEET,"        const doc = sheet?.document ?? sheet?.object ?? sheet?.item;","        const doc = sheet?.document ?? sheet?.object;"]] },
  { satz: "blatt", ziel: ["ein synchroner Wurf in _inject wird im Haken gefangen","und als Warnung gemeldet"], luecke: true, ersetze: [[SHEET,"        console.warn(\"Beneos | ItemSheetExtender inject failed:\", e);","        throw e;"]] },
  { satz: "blatt", ziel: ["und als Warnung gemeldet"], luecke: true, ersetze: [[SHEET,"        console.warn(\"Beneos | ItemSheetExtender inject failed:\", e);","        void e;"]] },
  { satz: "blatt", ziel: ["steht die Flaeche schon in der Wurzel, entsteht keine zweite Vorlage"], luecke: true, ersetze: [[SHEET,"    if (root.querySelector(\":scope .beneos-loot-extras[data-beneos-loot]\")) return;","    if (root.querySelector(\":scope .beneos-loot-extras[data-beneos-loot]\")) {}"]] },
  { satz: "blatt", ziel: ["document wird vor item gelesen"], ersetze: [[SHEET,"    const item = sheet?.document ?? sheet?.item ?? sheet?.object;","    const item = sheet?.item ?? sheet?.document ?? sheet?.object;"]] },
  { satz: "blatt", ziel: ["ein Item ohne Beute-Vermerk rendert nichts"], luecke: true, ersetze: [[SHEET,"    if (!loot) return;","    if (!loot) {}"]] },
  { satz: "blatt", ziel: ["ein Item mit Beute-Vermerk und leerer Wurzel rendert genau eine Vorlage","document wird vor item gelesen"], luecke: true, ersetze: [[SHEET,"    const ctx = await ItemSheetExtender._buildContext(loot, item);","    return;\n    const ctx = await ItemSheetExtender._buildContext(loot, item);"]] },
  { satz: "blatt", ziel: ["der Nachbar haengt sich an denselben Namen wie dieses Blatt","ein Item-Blatt haengt ihn an"], ersetze: [[COMP,"const ATTACH_HOOKS = [\"renderItemSheet5e\"];","const ATTACH_HOOKS = [\"renderItemSheetV2\"];"]] },
  { satz: "blatt", ziel: ["und haengt sich an closeItemSheet5e ab","ein Item-Blatt haengt ihn ab"], luecke: true, ersetze: [[COMP,"const DETACH_HOOKS = [\"closeItemSheet5e\"];","const DETACH_HOOKS = [\"closeItemSheet\"];"]] },
  { satz: "blatt", ziel: ["ein Actor-Blatt haengt den Begleiter nicht an"], luecke: true, ersetze: [[COMP,"    if (doc?.documentName !== \"Item\") return;","    if (doc?.documentName !== \"Item\") {}",2,1]] },
  { satz: "blatt", ziel: ["ein Actor-Blatt haengt den Begleiter nicht ab"], luecke: true, ersetze: [[COMP,"    if (doc?.documentName !== \"Item\") return;","    if (doc?.documentName !== \"Item\") {}",2,2]] },
  { satz: "blatt", ziel: ["ein Item-Blatt haengt ihn an"], luecke: true, ersetze: [[COMP,"    ItemCompanion.attach(app, html).catch(","    Promise.resolve().catch("]] },
  { satz: "blatt", ziel: ["ein Item-Blatt haengt ihn ab"], luecke: true, ersetze: [[COMP,"    ItemCompanion.detach(app);","    void app;"]] },
  // Nachtrag nach der Kaltdurchsicht vom 15.11.2026: die Argumente der Rufe, beide Riegel zugleich.
  { satz: "blatt", ziel: ["und gibt die Wurzel des Blattes weiter"], luecke: true, ersetze: [[SHEET, "        ItemSheetExtender._inject(sheet, htmlOrJq).catch(", "        ItemSheetExtender._inject(sheet).catch("]] },
  // stre-T-112: der Fehler des asynchronen _inject kommt als Warnung an, nicht als unbehandelte Ablehnung.
  { satz: "blatt", ziel: ["ein Wurf im async _inject wird keine unbehandelte Ablehnung", "ein Wurf im async _inject wird genau einmal als Warnung gemeldet"], luecke: true, ersetze: [[SHEET, "        ItemSheetExtender._inject(sheet, htmlOrJq).catch((e) => console.warn(\"Beneos | ItemSheetExtender inject failed:\", e));", "        ItemSheetExtender._inject(sheet, htmlOrJq);"]] },
  { satz: "blatt", ziel: ["ein Wurf im async _inject wird genau einmal als Warnung gemeldet"], luecke: true, ersetze: [[SHEET, ".catch((e) => console.warn(\"Beneos | ItemSheetExtender inject failed:\", e));", ".catch(() => {});"]] },
  { satz: "blatt", ziel: ["ein intaktes async _inject meldet keine Warnung"], luecke: true, ersetze: [[SHEET, ".catch((e) => console.warn(\"Beneos | ItemSheetExtender inject failed:\", e));", ".then(() => console.warn(\"Beneos | ItemSheetExtender inject failed:\", null), (e) => console.warn(\"Beneos | ItemSheetExtender inject failed:\", e));"]] },
  { satz: "blatt", ziel: ["und hinterlaesst keine unbehandelte Ablehnung"], luecke: true, ersetze: [[SHEET, ".catch((e) => console.warn(\"Beneos | ItemSheetExtender inject failed:\", e));", ".then(() => { throw new Error(\"Sabotage\"); }, (e) => console.warn(\"Beneos | ItemSheetExtender inject failed:\", e));"]] },
  { satz: "blatt", ziel: ["und gibt ihm das HTML des Blattes"], luecke: true, ersetze: [[COMP, "    ItemCompanion.attach(app, html).catch(", "    ItemCompanion.attach(app).catch("]] },
  { satz: "blatt", ziel: ["ein Item ohne Beute-Vermerk rendert nichts", "ein Blatt ohne Dokument rendert nichts"], ersetze: [[SHEET, "    if (!item) return;", "    if (!item) {}"], [SHEET, "    if (!loot) return;", "    if (!loot) {}"]] },
  // ------------------------------------------------------------- bonustab
  // stre-T-113: der Fehler des asynchronen _inject am Akteursblatt kommt als
  // Warnung an. Der Satz ist neu, also gibt es keinen alten Satz als Zeugen
  // und keine Markierung `luecke`.
  { satz: "bonustab", ziel: ["der Haken ruft _inject"], ersetze: [[BONUSTAB, "        ActorSetBonusTab._inject(sheet, htmlOrJq).catch(", "        Promise.resolve().catch("]] },
  { satz: "bonustab", ziel: ["ein Wurf im async _inject wird keine unbehandelte Ablehnung", "ein Wurf im async _inject wird genau einmal als Warnung gemeldet"], ersetze: [[BONUSTAB, "        ActorSetBonusTab._inject(sheet, htmlOrJq).catch((e) => console.warn(\"Beneos | ActorSetBonusTab inject failed:\", e));", "        ActorSetBonusTab._inject(sheet, htmlOrJq);"]] },
  { satz: "bonustab", ziel: ["ein Wurf im async _inject wird genau einmal als Warnung gemeldet"], ersetze: [[BONUSTAB, ".catch((e) => console.warn(\"Beneos | ActorSetBonusTab inject failed:\", e));", ".catch(() => {});"]] },
  { satz: "bonustab", ziel: ["ein intaktes async _inject meldet keine Warnung"], ersetze: [[BONUSTAB, ".catch((e) => console.warn(\"Beneos | ActorSetBonusTab inject failed:\", e));", ".then(() => console.warn(\"Beneos | ActorSetBonusTab inject failed:\", null), (e) => console.warn(\"Beneos | ActorSetBonusTab inject failed:\", e));"]] },
  // Nachtrag nach der Kaltdurchsicht a04dfbfd: zweiter Aufruf, Argumente, Doppelmeldung.
  { satz: "bonustab", ziel: ["der Haken ruft auch das intakte _inject"], ersetze: [[BONUSTAB, "    Hooks.on(\"renderCharacterActorSheet\", onRender);", "    Hooks.once(\"renderCharacterActorSheet\", onRender);"]] },
  { satz: "bonustab", ziel: ["und gibt Blatt und Wurzel des Blattes weiter"], ersetze: [[BONUSTAB, "        ActorSetBonusTab._inject(sheet, htmlOrJq).catch(", "        ActorSetBonusTab._inject(sheet).catch("]] },
  { satz: "bonustab", ziel: ["ein Wurf im async _inject wird genau einmal als Warnung gemeldet"], ersetze: [[BONUSTAB, ".catch((e) => console.warn(\"Beneos | ActorSetBonusTab inject failed:\", e));", ".catch((e) => { console.warn(\"Beneos | ActorSetBonusTab inject failed:\", e); console.warn(\"Beneos | ActorSetBonusTab inject failed:\", e); });"]] },
  // Nachtrag nach der Kaltdurchsicht 9a927964: Inhalt der Warnung, die zwei anderen Hakennamen.
  { satz: "bonustab", ziel: ["und die Warnung nennt den Fehler"], ersetze: [[BONUSTAB, ".catch((e) => console.warn(\"Beneos | ActorSetBonusTab inject failed:\", e));", ".catch(() => console.warn(\"Beneos | ActorSetBonusTab inject failed:\"));"]] },
  { satz: "bonustab", ziel: ["auch renderNPCActorSheet ruft _inject"], ersetze: [[BONUSTAB, "    Hooks.on(\"renderNPCActorSheet\", onRender);", "    void onRender;"]] },
  { satz: "bonustab", ziel: ["auch renderActorSheet ruft _inject"], ersetze: [[BONUSTAB, "    Hooks.on(\"renderActorSheet\", onRender);", "    void onRender;"]] },
  // Nachtrag nach der Kaltdurchsicht 24fa8a31: eigener Handler an den zwei anderen Namen.
  { satz: "bonustab", ziel: ["renderNPCActorSheet: der Wurf wird eine Warnung mit Ursache"], ersetze: [[BONUSTAB, "    Hooks.on(\"renderNPCActorSheet\", onRender);", "    Hooks.on(\"renderNPCActorSheet\", (s, h) => { ActorSetBonusTab._inject(s, h); });"]] },
  { satz: "bonustab", ziel: ["renderNPCActorSheet gibt Blatt und Wurzel weiter"], ersetze: [[BONUSTAB, "    Hooks.on(\"renderNPCActorSheet\", onRender);", "    Hooks.on(\"renderNPCActorSheet\", (s) => { ActorSetBonusTab._inject(s).catch((e) => console.warn(\"Beneos | ActorSetBonusTab inject failed:\", e)); });"]] },
  { satz: "bonustab", ziel: ["renderActorSheet: der Wurf wird eine Warnung mit Ursache"], ersetze: [[BONUSTAB, "    Hooks.on(\"renderActorSheet\", onRender);", "    Hooks.on(\"renderActorSheet\", (s, h) => { ActorSetBonusTab._inject(s, h); });"]] },
  { satz: "bonustab", ziel: ["renderActorSheet gibt Blatt und Wurzel weiter"], ersetze: [[BONUSTAB, "    Hooks.on(\"renderActorSheet\", onRender);", "    Hooks.on(\"renderActorSheet\", (s) => { ActorSetBonusTab._inject(s).catch((e) => console.warn(\"Beneos | ActorSetBonusTab inject failed:\", e)); });"]] },
  { satz: "bonustab", ziel: ["und hinterlaesst keine unbehandelte Ablehnung"], ersetze: [[BONUSTAB, ".catch((e) => console.warn(\"Beneos | ActorSetBonusTab inject failed:\", e));", ".then(() => { throw new Error(\"Sabotage\"); }, (e) => console.warn(\"Beneos | ActorSetBonusTab inject failed:\", e));"]] },
  { satz: "weiche", ziel: ["und der Installer geht danach keinen Schritt weiter"], luecke: true, ersetze: [[NATIV, "        await this.#showReport(result)\n        return this.progress\n      }\n      result.preflight = { ok: true }", "        await this.#showReport(result)\n      }\n      result.preflight = { ok: true }"]] },
  { satz: "weiche", ziel: ["also geht der Installer zum naechsten Schritt"], luecke: true, ersetze: [[NATIV, "      result.preflight = { ok: true }", "      result.preflight = { ok: true }\n      return this.progress"]] },
  // ------------------------------------------- stre-T-102, schluesselfrei
  // Was ins Dokument geht, ist die schluesselfreie Form; abgerufen wird mit
  // Schluessel. Je Richtung eine Sabotage.
  { satz: "posen", ziel: ["gutes Bild: die schluesselfreie Adresse kommt heraus","und sie traegt keinen Schluessel"], ersetze: [[POSEN, "      src: schluesselfreiAdresse(assetUrl(wer.release, \"\", eintrag.pfad)),", "      src: assetUrl(wer.release, \"\", eintrag.pfad),"]] },
  { satz: "posen", ziel: ["und die Pruefung sagt true"], ersetze: [[POSEN, "        const antwort = await fetch(leinwandAdresse(src))", "        const antwort = await fetch(src)"]] },
  { satz: "weiche", ziel: ["das Leinwandbild in `texture.src` geht ans Tor, schluesselfrei","und im ganzen Dokument steht kein Streamschluessel","`src` geht ans Tor"], ersetze: [[INSTALL, "    if (target) return fremd && !istFremdLeser(fremd) ? target : schluesselfreiAdresse(target)", "    if (target) return target"]] },
  { satz: "weiche", ziel: ["und die Adresse im eingebetteten HTML auch, als Form (a) ohne Schluessel"], ersetze: [[INSTALL, "      const ziel = gateAdresseFuer(src, streamTargets)", "      const ziel = schluesselfreiAdresse(gateAdresseFuer(src, streamTargets))"]] },
  { satz: "weiche", ziel: ["Gegenprobe: das Ziel in der Liste traegt den Schluessel"], ersetze: [[SETTINGS, "  const schluessel = encodeURIComponent(streamKey())", "  const schluessel = \"-\""]] },
  // Der Fang an den Schreibstellen: ohne ihn schreibt der Rueckfall den
  // Tagesschluessel aus dem vorbereiteten Dokument zurueck.
  { satz: "posen", ziel: ["ohne Liste am Tor: der Textersatz wird geschrieben, schluesselfrei"], ersetze: [[UTIL, "        \"texture.src\": schluesselfreiAdresse(newSrc),", "        \"texture.src\": newSrc,"]] },
  { satz: "posen", ziel: ["ohne Liste am Tor: der Prototyp bekommt dieselbe schluesselfreie Form"], ersetze: [[UTIL, "        \"prototypeToken.texture.src\": schluesselfreiAdresse(newSrc),", "        \"prototypeToken.texture.src\": newSrc,"]] },
  { satz: "posen", ziel: ["falsche Summe: geschrieben wird 2.5D und nicht die falsche Draufsicht, schluesselfrei"], ersetze: [[UTIL, "        \"texture.src\": schluesselfreiAdresse(newImage),", "        \"texture.src\": newImage,"]] },
  // Die Praefix-Heilung, je Richtung eine Sabotage.
  { satz: "heilung", ziel: ["und zwar schluesselfrei"], ersetze: [[REPARATUR, "    updates.push({ _id: tile.id, \"texture.src\": schluesselfreiAdresse(soll + src.slice(ist.length)) });", "    updates.push({ _id: tile.id, \"texture.src\": soll + src.slice(ist.length) });"]] },
  { satz: "heilung", ziel: ["gleicher Schluessel: nichts wird geschrieben"], ersetze: [[REPARATUR, "    if (ist === null || ist === soll) continue;", "    if (ist === null) continue;"]] },
  { satz: "heilung", ziel: ["aelterer Schluessel im Hintergrund: die Kachel wird geschrieben","und zwar schluesselfrei","fremder Host: die Heilung schreibt den Praefix des Hintergrunds unveraendert"], ersetze: [[REPARATUR, "  if (!updates.length) return;\n\n  await scene.updateEmbeddedDocuments(\"Tile\", updates);", "  if (!updates.length) return;\n\n  return;"]] },
  { satz: "heilung", ziel: ["schluesselfreier Hintergrund: nichts wird geschrieben"], ersetze: [[REPARATUR, "  if (typeof hintergrund !== \"string\" || !ABSOLUTE_RE.test(hintergrund)) return;", "  if (typeof hintergrund !== \"string\") return;"]] },
  // ---------------------------------------------------------------- leinwand
  // leinwandAdresse: schluesselfrei wird Toradresse, alles andere bleibt.
  { satz: "leinwand", ziel: ["\"karte\": die schluesselfreie Form wird zur Toradresse von heute","\"kreatur\": die schluesselfreie Form wird zur Toradresse von heute","\"beute\": die schluesselfreie Form wird zur Toradresse von heute","\"geteilt\": die schluesselfreie Form wird zur Toradresse von heute","\"unterpfad\": die schluesselfreie Form wird zur Toradresse von heute","das Ergebnis traegt den Schluessel","?cors-retry= faellt weg","ein Anker faellt weg","ein kodiertes Fragezeichen im Namen bleibt Teil des Pfades","Gegenprobe: mit beidem wird sie umgeschrieben","Tile: alle Felder umgeschrieben","Tile: vorbereitet steht die Toradresse","Token: alle Felder umgeschrieben","Token: vorbereitet steht die Toradresse","Note: alle Felder umgeschrieben","Note: vorbereitet steht die Toradresse","Drawing: alle Felder umgeschrieben","Drawing: vorbereitet steht die Toradresse","AmbientSound: alle Felder umgeschrieben","AmbientSound: vorbereitet steht die Toradresse","PlaylistSound: alle Felder umgeschrieben","PlaylistSound: vorbereitet steht die Toradresse","Scene: alle Felder umgeschrieben","Scene: vorbereitet steht die Toradresse","Level: alle Felder umgeschrieben","Level: vorbereitet steht die Toradresse","Actor: alle Felder umgeschrieben","Actor: vorbereitet steht die Toradresse","und laesst die Toradresse stehen","\"karte\": und der Umlauf trifft die Toradresse von heute","\"kreatur\": und der Umlauf trifft die Toradresse von heute","\"beute\": und der Umlauf trifft die Toradresse von heute","\"geteilt\": und der Umlauf trifft die Toradresse von heute","\"unterpfad\": und der Umlauf trifft die Toradresse von heute","schluesselfrei auf der Platte: dieselbe Liste, mit dem Schluessel von heute","schluesselfrei: haengt am Tor","offline: schluesselfreie Form gesperrt","Huelle: vorbereitet steht die Toradresse von heute","Szene wie Foundry 14: das Vorschaubild wird vorbereitet, auch bei schluesselfreiem Vordergrund"], ersetze: [[SETTINGS, "  if (!istPlatzhalter(src) || !streamKey()) return src", "  return src"]] },
  { satz: "leinwand", ziel: ["Szene mit alter Toradresse: nichts umgeschrieben","und die alte Toradresse steht unveraendert"], ersetze: [[SETTINGS, "  if (!istPlatzhalter(src) || !streamKey()) return src", "  if (!streamKey()) return src"]] },
  { satz: "leinwand", ziel: ["\"karte\": die alte Toradresse bleibt zeichengleich","\"kreatur\": die alte Toradresse bleibt zeichengleich","\"beute\": die alte Toradresse bleibt zeichengleich","\"geteilt\": die alte Toradresse bleibt zeichengleich","\"unterpfad\": die alte Toradresse bleibt zeichengleich","Szene mit alter Toradresse: nichts umgeschrieben","und die alte Toradresse steht unveraendert","ein zweiter Lauf findet nichts mehr","und laesst die Toradresse stehen","Altwelt: dieselbe Liste wie vor T-102, Toradressen unveraendert","Altwelt: haengt am Tor","offline: Toradresse gesperrt, wie heute"], ersetze: [[SETTINGS, "  if (!istPlatzhalter(src) || !streamKey()) return src", "  if (!istPlatzhalter(src) || !streamEnabled()) return schluesselfreiAdresse(src)"]] },
  { satz: "leinwand", ziel: ["null bleibt null","undefined bleibt undefined","eine Zahl bleibt eine Zahl","Szene mit alter Toradresse: nichts umgeschrieben"], ersetze: [[SETTINGS, "  if (!istPlatzhalter(src) || !streamKey()) return src", "  if (!istPlatzhalter(src) || !streamEnabled()) return String(src ?? \"\")"]] },
  { satz: "leinwand", ziel: ["unveraendert: \"\"","undefined bleibt undefined","Szene mit alter Toradresse: nichts umgeschrieben","ein leeres Feld bleibt leer"], ersetze: [[SETTINGS, "  if (!istPlatzhalter(src) || !streamKey()) return src", "  if (!istPlatzhalter(src) || !streamKey()) return src || null"]] },
  // Betreiberentscheid 16.11.2026 ("Weiter laden"): am Schluessel, nicht am Modus.
  { satz: "leinwand", ziel: ["Modus aus, Schluessel da: die Toradresse von heute"], ersetze: [[SETTINGS, "  if (!istPlatzhalter(src) || !streamKey()) return src", "  if (!istPlatzhalter(src) || !streamEnabled()) return src"]] },
  { satz: "leinwand", ziel: ["Modus aus, kein Schluessel: bleibt stehen","Modus an, kein Schluessel: bleibt stehen"], ersetze: [[SETTINGS, "  if (!istPlatzhalter(src) || !streamKey()) return src", "  if (!istPlatzhalter(src)) return src"]] },
  { satz: "leinwand", ziel: ["Modus an, kein Schluessel: bleibt stehen"], ersetze: [[SETTINGS, "  if (!istPlatzhalter(src) || !streamKey()) return src", "  if (!istPlatzhalter(src) || !streamMode()) return src"]] },
  // Punkt 5: eine alte Toradresse bleibt in jedem Zustand zeichengleich.
  { satz: "leinwand", ziel: ["alte Toradresse, Modus an, mit Schluessel: zeichengleich","alte Toradresse, Modus aus, mit Schluessel: zeichengleich"], ersetze: [[SETTINGS, "  if (!istPlatzhalter(src) || !streamKey()) return src", "  if (!istPlatzhalter(src) || !streamKey()) return streamKey() ? schluesselfreiAdresse(src) : src"]] },
  { satz: "leinwand", ziel: ["alte Toradresse, Modus aus, ohne Schluessel: zeichengleich","alte Toradresse, Modus an, ohne Schluessel: zeichengleich"], ersetze: [[SETTINGS, "  if (!istPlatzhalter(src) || !streamKey()) return src", "  if (!istPlatzhalter(src) && streamKey()) return src\n  if (!streamKey()) return String(src).replace(/^https:/, \"http:\")"]] },
  { satz: "leinwand", ziel: ["?cors-retry= faellt weg","ein Anker faellt weg"], ersetze: [[SETTINGS, "  const t = zerlegeAdresse(String(src).replace(/[?#].*$/, \"\"))", "  const t = zerlegeAdresse(String(src))"]] },
  { satz: "leinwand", ziel: ["ein kodiertes Fragezeichen im Namen bleibt Teil des Pfades"], ersetze: [[SETTINGS, "  const t = zerlegeAdresse(String(src).replace(/[?#].*$/, \"\"))", "  const t = zerlegeAdresse(decodeURIComponent(String(src)).replace(/[?#].*$/, \"\"))"]] },
  { satz: "leinwand", ziel: ["unveraendert: \"beneos://\"","unveraendert: \"beneos://C/beneos_ct_x/y.webp\""], ersetze: [[SETTINGS, "  if (!t) return src\n  return assetUrl(", "  if (!t) return \"\"\n  return assetUrl("]] },
  { satz: "leinwand", ziel: ["unveraendert: \"https://fremd.example/a/x/y/z.webp\"","unveraendert: \"modules/beneos-module/icons/x.webp\"","unveraendert: \"beneos_assets/cloud/tokens/x/y.webp\"","unveraendert: \"beneos:/c/beneos_ct_x/y.webp\"","unveraendert: \"beneos://\"","unveraendert: \"beneos://C/beneos_ct_x/y.webp\"","null bleibt null","undefined bleibt undefined","eine Zahl bleibt eine Zahl","Szene mit alter Toradresse: nichts umgeschrieben","und die alte Toradresse steht unveraendert"], ersetze: [[SETTINGS, "  if (!istPlatzhalter(src) || !streamKey()) return src", "  if (!streamKey()) return src"], [SETTINGS, "  if (!t) return src\n  return assetUrl(", "  if (!t) return \"\"\n  return assetUrl("]] },
  { satz: "leinwand", ziel: ["unveraendert: \"beneos://C/beneos_ct_x/y.webp\""], ersetze: [[SETTINGS, "      const roh = String(url).slice(PLATZHALTER_SCHEMA.length + 2)", "      const roh = String(url).slice(PLATZHALTER_SCHEMA.length + 2).toLowerCase()"]] },
  // leinwandFelder und die Tabelle.
  { satz: "leinwand", ziel: ["Item: _source traegt keinen Schluessel","Item: _source traegt weiter die schluesselfreie Form","ActiveEffect: _source traegt keinen Schluessel","ActiveEffect: _source traegt weiter die schluesselfreie Form","Macro: _source traegt keinen Schluessel","Macro: _source traegt weiter die schluesselfreie Form","RollTable: _source traegt keinen Schluessel","RollTable: _source traegt weiter die schluesselfreie Form","TableResult: _source traegt keinen Schluessel","TableResult: _source traegt weiter die schluesselfreie Form","User: _source traegt keinen Schluessel","User: _source traegt weiter die schluesselfreie Form","Tile: _source traegt keinen Schluessel","Tile: _source traegt weiter die schluesselfreie Form","Token: _source traegt keinen Schluessel","Token: _source traegt weiter die schluesselfreie Form","Note: _source traegt keinen Schluessel","Note: _source traegt weiter die schluesselfreie Form","Drawing: _source traegt keinen Schluessel","Drawing: _source traegt weiter die schluesselfreie Form","AmbientSound: _source traegt keinen Schluessel","AmbientSound: _source traegt weiter die schluesselfreie Form","PlaylistSound: _source traegt keinen Schluessel","PlaylistSound: _source traegt weiter die schluesselfreie Form","Scene: _source traegt keinen Schluessel","Scene: _source traegt weiter die schluesselfreie Form","Level: _source traegt keinen Schluessel","Level: _source traegt weiter die schluesselfreie Form","Actor: _source traegt keinen Schluessel","Actor: _source traegt weiter die schluesselfreie Form","Huelle: _source bleibt schluesselfrei"], ersetze: [[LEINWAND, "        ziel[letztes] = nachher\n", "        ziel[letztes] = nachher\n        let q = doc._source\n        for (const t of teile) q = q?.[t]\n        if (q && typeof q === \"object\") q[letztes] = nachher\n"]] },
  { satz: "leinwand", ziel: ["Tile: alle Felder umgeschrieben","Tile: vorbereitet steht die Toradresse","Huelle: vorbereitet steht die Toradresse von heute"], ersetze: [[LEINWAND, "  \"Tile\": [\"texture.src\"],", "  \"Tile\": [],"]] },
  { satz: "leinwand", ziel: ["Token: alle Felder umgeschrieben","Token: vorbereitet steht die Toradresse"], ersetze: [[LEINWAND, "  \"Token\": [\"texture.src\", \"ring.subject.texture\"],", "  \"Token\": [\"ring.subject.texture\"],"]] },
  { satz: "leinwand", ziel: ["Note: alle Felder umgeschrieben","Note: vorbereitet steht die Toradresse"], ersetze: [[LEINWAND, "  \"Note\": [\"texture.src\"],", "  \"Note\": [],"]] },
  { satz: "leinwand", ziel: ["Drawing: alle Felder umgeschrieben","Drawing: vorbereitet steht die Toradresse"], ersetze: [[LEINWAND, "  \"Drawing\": [\"texture\"],", "  \"Drawing\": [],"]] },
  { satz: "leinwand", ziel: ["AmbientSound: alle Felder umgeschrieben","AmbientSound: vorbereitet steht die Toradresse"], ersetze: [[LEINWAND, "  \"AmbientSound\": [\"path\"],", "  \"AmbientSound\": [],"]] },
  { satz: "leinwand", ziel: ["PlaylistSound: alle Felder umgeschrieben","PlaylistSound: vorbereitet steht die Toradresse"], ersetze: [[LEINWAND, "  \"PlaylistSound\": [\"path\"],", "  \"PlaylistSound\": [],"]] },
  { satz: "leinwand", ziel: ["Scene: alle Felder umgeschrieben","Scene: vorbereitet steht die Toradresse","Szene wie Foundry 14: das Vorschaubild wird vorbereitet, auch bei schluesselfreiem Vordergrund"], ersetze: [[LEINWAND, "  \"Scene\": [\"background.src\", \"foreground\", \"thumb\"],", "  \"Scene\": [\"background.src\", \"foreground\"],"]] },
  { satz: "leinwand", ziel: ["Level: alle Felder umgeschrieben","Level: vorbereitet steht die Toradresse"], ersetze: [[LEINWAND, "  \"Level\": [\"background.src\", \"foreground.src\"],", "  \"Level\": [\"background.src\"],"]] },
  { satz: "leinwand", ziel: ["Actor: alle Felder umgeschrieben","Actor: vorbereitet steht die Toradresse","und laesst die Toradresse stehen"], ersetze: [[LEINWAND, "  \"Actor\": [\"img\"],", "  \"Actor\": [],"]] },
  { satz: "leinwand", ziel: ["die Tabelle nennt genau diese Arten","eine fremde Art bleibt unberuehrt"], ersetze: [[LEINWAND, "  \"User\": [\"avatar\"],", "  \"User\": [\"avatar\"],\n  \"Card\": [\"img\"],"]] },
  { satz: "leinwand", ziel: ["eine fremde Art bleibt unberuehrt"], ersetze: [[LEINWAND, "export function leinwandFelder(art, doc, felder = LEINWAND_FELDER[art]) {", "export function leinwandFelder(art, doc, felder = LEINWAND_FELDER[art] ?? [\"img\"]) {"]] },
  { satz: "leinwand", ziel: ["Szene mit alter Toradresse: nichts umgeschrieben","ein zweiter Lauf findet nichts mehr"], ersetze: [[LEINWAND, "      if (nachher !== vorher) {", "      if (nachher) {", 2, 1]] },
  // Drei Schutzschichten, die einander decken: nur zusammen entfernt wirft es.
  { satz: "leinwand", ziel: ["ein fehlendes Feld wirft nicht","ein Teilobjekt null wirft nicht","kein Dokument wirft nicht"], ersetze: [[LEINWAND, "  if (!felder || !doc || typeof doc !== \"object\") return 0", "  if (!felder) return 0"], [LEINWAND, "      if (!ziel || typeof ziel !== \"object\") continue\n", "\n"], [LEINWAND, "    } catch (_) { /* naechstes Feld */ }", "    } finally { /* Sabotage */ }", 2, 1]] },
  // Die Huelle um prepareBaseData.
  { satz: "leinwand", ziel: ["Huelle: vorbereitet steht die Toradresse von heute","Szene wie Foundry 14: das Vorschaubild wird vorbereitet, auch bei schluesselfreiem Vordergrund"], ersetze: [[LEINWAND, "      try { leinwandFelder(art, this, felder) } catch (_) {", "      try { void felder } catch (_) {"]] },
  { satz: "leinwand", ziel: ["Huelle: _source bleibt schluesselfrei"], ersetze: [[LEINWAND, "      try { leinwandFelder(art, this, felder) } catch (_) {", "      try { leinwandFelder(art, this, felder); leinwandFelder(art, this._source, felder) } catch (_) {"]] },
  { satz: "leinwand", ziel: ["Szene wie Foundry 14: die veralteten Getter werden nicht gelesen"], ersetze: [[LEINWAND, "  return felder.filter((pfad) => !!schema.getField(pfad.split(\".\")[0]))", "  return felder"]] },
  { satz: "leinwand", ziel: ["Szene wie Foundry 14: das Vorschaubild wird vorbereitet, auch bei schluesselfreiem Vordergrund","Szene wie Foundry 14: die veralteten Getter werden nicht gelesen"], ersetze: [[LEINWAND, "  return felder.filter((pfad) => !!schema.getField(pfad.split(\".\")[0]))", "  return felder"], [LEINWAND, "    } catch (_) { /* naechstes Feld */ }", "    } catch (e) { throw e }", 2, 1]] },
  { satz: "leinwand", ziel: ["Schluesselwechsel: neu vorbereitet"], ersetze: [[LEINWAND, "[SETTING.key, SETTING.base, SETTING.mode]", "[SETTING.base, SETTING.mode]"]] },
  { satz: "leinwand", ziel: ["Basiswechsel: neu vorbereitet"], ersetze: [[LEINWAND, "[SETTING.key, SETTING.base, SETTING.mode]", "[SETTING.key, SETTING.mode]"]] },
  { satz: "leinwand", ziel: ["fremde Einstellung: nicht neu vorbereitet"], ersetze: [[LEINWAND, "    if (!EINSTELLUNGEN.has(setting?.key)) return", "    if (!String(setting?.key).startsWith(MODULE_ID)) return"]] },
  // stre-T-834: ein doppelter Behandler leitet zweimal dasselbe ab und zaehlt kein reset() mehr; sichtbar bleibt der doppelte Netzhaken.
  { satz: "leinwand", ziel: ["zweimal eingebaut: ein Netzhaken je Art"], ersetze: [[LEINWAND, "  if (hakenGesetzt) return\n", "\n"]] },
  // schluesselfreiAdresse, die Gegenrichtung.
  { satz: "leinwand", ziel: ["\"karte\": aus der Toradresse wird die schluesselfreie Form","\"karte\": und der Umlauf trifft die Toradresse von heute","\"kreatur\": aus der Toradresse wird die schluesselfreie Form","\"kreatur\": und der Umlauf trifft die Toradresse von heute","\"beute\": aus der Toradresse wird die schluesselfreie Form","\"beute\": und der Umlauf trifft die Toradresse von heute","\"geteilt\": aus der Toradresse wird die schluesselfreie Form","\"geteilt\": und der Umlauf trifft die Toradresse von heute","\"unterpfad\": aus der Toradresse wird die schluesselfreie Form","\"unterpfad\": und der Umlauf trifft die Toradresse von heute","eine Anfrage faellt weg","ein alter Schluessel faellt genauso weg"], ersetze: [[SETTINGS, "  return platzhalterAdresse(t.release, t.variant, t.pfad, t.traeger) || url", "  return url.replace(streamBase(), PLATZHALTER_SCHEMA + \"/\")"]] },
  { satz: "leinwand", ziel: ["\"karte\": die schluesselfreie Form bleibt, wie sie ist","\"kreatur\": die schluesselfreie Form bleibt, wie sie ist","\"beute\": die schluesselfreie Form bleibt, wie sie ist","\"geteilt\": die schluesselfreie Form bleibt, wie sie ist","\"unterpfad\": die schluesselfreie Form bleibt, wie sie ist"], ersetze: [[SETTINGS, "  if (typeof url !== \"string\" || istPlatzhalter(url)) return url", "  if (typeof url !== \"string\") return url\n  if (istPlatzhalter(url)) return leinwandAdresse(url)"]] },
  { satz: "leinwand", ziel: ["schreibend unveraendert: \"https://fremd.example/c/pk_x/beneos_ct_000-wolf/000-wolf-1-top.webp\"","schreibend unveraendert: \"https://fremd.example/a/pk_pruefsatz_geheim/beneos_bm_0113/4k/karte.webp\""], ersetze: [[SETTINGS, "  if (!host || (host !== streamHost() && !(zone && erlaubteBasis(`https://${host}`)))) return url", "  if (!host) return url"]] },
  { satz: "leinwand", ziel: ["schreibend unveraendert: \"https://fremd.example/c/pk_x/beneos_ct_000-wolf/000-wolf-1-top.webp\"","schreibend unveraendert: \"https://fremd.example/a/pk_pruefsatz_geheim/beneos_bm_0113/4k/karte.webp\"","schreibend unveraendert: \"https://assets.forge-vtt.com/0123abcd/beneos_assets/cloud/tokens/x/y.webp\"","schreibend unveraendert: \"http://192.168.1.10:30000/beneos_assets/x.webp\""], ersetze: [[SETTINGS, "  if (!host || (host !== streamHost() && !(zone && erlaubteBasis(`https://${host}`)))) return url", "  if (!host) return url"], [SETTINGS, "  const t = zerlegeAdresse(url)\n  if (!t) return url", "  const t = zerlegeAdresse(url)\n  if (!t) return \"\""]] },
  { satz: "leinwand", ziel: ["schreibend unveraendert: \"modules/x/y.webp\"","schreibend unveraendert: \"beneos_assets/cloud/tokens/x/y.webp\"","schreibend unveraendert: \"\""], ersetze: [[SETTINGS, "  try { host = new URL(url).host } catch (_) { return url }", "  try { host = new URL(url).host } catch (_) { return null }"]] },
  { satz: "leinwand", ziel: ["schreibend: null bleibt null"], ersetze: [[SETTINGS, "  if (typeof url !== \"string\" || istPlatzhalter(url)) return url", "  if (typeof url !== \"string\" || istPlatzhalter(url)) return url ?? \"\""]] },
  // Kalt-Review 16.11.2026: ohne Streaming schreibt die Gegenrichtung nichts um,
  // und das Schreibnetz an preCreate/preUpdate.
  { satz: "leinwand", ziel: ["schreibend, Modus aus ohne Schluessel: die Toradresse bleibt stehen","schreibend, kein Schluessel: die Toradresse bleibt stehen"], ersetze: [[SETTINGS, "  if (!streamKey()) return url\n  if (typeof url", "  if (typeof url"]] },
  // Betreiberentscheid 16.11.2026 ("Weiter laden"): die Schreibseite haengt am
  // Schluessel wie die Leseseite. Zurueck auf streamEnabled heisst: bei Modus
  // aus kaeme der vorbereitete Wert mit Schluessel auf die Platte.
  { satz: "leinwand", ziel: ["schreibend, Modus aus mit Schluessel: schluesselfrei","Netz, Modus aus mit Schluessel: img wird schluesselfrei","Netz, Modus aus mit Schluessel, beim Anlegen: schluesselfrei","Netz, Modus aus mit Schluessel, beim Aendern: schluesselfrei"], ersetze: [[SETTINGS, "  if (!streamKey()) return url\n  if (typeof url", "  if (!streamEnabled()) return url\n  if (typeof url"]] },
  { satz: "posen", ziel: ["Modus aus mit Schluessel: die schluesselfreie Form kommt heraus"], ersetze: [[SETTINGS, "  if (!streamKey()) return url\n  if (typeof url", "  if (!streamEnabled()) return url\n  if (typeof url"]] },
  { satz: "leinwand", ziel: ["Netz, Modus aus mit Schluessel: img wird schluesselfrei","Netz, Modus aus mit Schluessel, beim Aendern: schluesselfrei"], ersetze: [[LEINWAND, "leinwandAdresse, streamKey, MODULE_ID", "leinwandAdresse, streamKey, streamEnabled, MODULE_ID"], [LEINWAND, "    Hooks.on(`preUpdate${art}`, (_doc, aenderung) => {\n      if (!streamKey()) return\n", "    Hooks.on(`preUpdate${art}`, (_doc, aenderung) => {\n      if (!streamEnabled()) return\n"]] },
  { satz: "leinwand", ziel: ["Netz, Modus aus mit Schluessel, beim Anlegen: schluesselfrei"], ersetze: [[LEINWAND, "leinwandAdresse, streamKey, MODULE_ID", "leinwandAdresse, streamKey, streamEnabled, MODULE_ID"], [LEINWAND, "    Hooks.on(`preCreate${art}`, (doc) => {\n      if (!streamKey()) return\n", "    Hooks.on(`preCreate${art}`, (doc) => {\n      if (!streamEnabled()) return\n"]] },
  // Seit dem dritten Kaltleser steigt das Netz ohne Schluessel selbst aus; die
  // Netzproben ohne Schluessel werden erst rot, wenn beide Riegel fehlen.
  { satz: "leinwand", ziel: ["Netz, kein Schluessel: die Toradresse bleibt","B1 Netz, kein Schluessel: Gegenstand bleibt","B1 Netz, kein Schluessel: items[] bleibt","T-855 Gegenprobe: ohne Schluessel bleibt der Wert","Netz, Modus aus, kein Schluessel, beim Anlegen: die Quelle wird nicht gelesen","Netz, Modus aus, kein Schluessel, beim Anlegen: nichts gesetzt","Netz, Modus aus, kein Schluessel, beim Aendern: die Aenderung wird nicht gelesen","Netz, Modus an, kein Schluessel, beim Anlegen: die Quelle wird nicht gelesen","Netz, Modus an, kein Schluessel, beim Anlegen: nichts gesetzt","Netz, Modus an, kein Schluessel, beim Aendern: die Aenderung wird nicht gelesen"], ersetze: [[SETTINGS, "  if (!streamKey()) return url\n  if (typeof url", "  if (typeof url"], [LEINWAND, "    Hooks.on(`preCreate${art}`, (doc) => {\n      if (!streamKey()) return\n", "    Hooks.on(`preCreate${art}`, (doc) => {\n"], [LEINWAND, "    Hooks.on(`preUpdate${art}`, (_doc, aenderung) => {\n      if (!streamKey()) return\n", "    Hooks.on(`preUpdate${art}`, (_doc, aenderung) => {\n"]] },
  { satz: "leinwand", ziel: ["Netz, Akteur: img mit Schluessel wird schluesselfrei","Netz, Akteur: der Prototyp verschachtelt","Netz, Akteur: der Prototyp als flacher Schluessel","Netz, Akteur: der Prototyp halb flach","Netz, Kachel: texture.src wird schluesselfrei","Netz, Kachel: auch als flacher Schluessel","Netz, Klang: path wird schluesselfrei","Netz, Szene wie Foundry 14: das Vorschaubild"], ersetze: [[LEINWAND, "    try { zahl += schreibFelder(daten, felderJe[art] ?? []) } catch (_) { /* das Speichern geht vor */ }", "    void daten"]] },
  { satz: "leinwand", ziel: ["Netz, Akteur: der Prototyp verschachtelt","Netz, Akteur: der Prototyp als flacher Schluessel","Netz, Akteur: der Prototyp halb flach"], ersetze: [[LEINWAND, "  \"Actor\": [...LEINWAND_FELDER.Actor, \"prototypeToken.texture.src\", \"prototypeToken.ring.subject.texture\"],", "  \"Actor\": [...LEINWAND_FELDER.Actor, \"prototypeToken.ring.subject.texture\"],"]] },
  { satz: "leinwand", ziel: ["Netz, Akteur: der Prototyp verschachtelt","Netz, Akteur: der Prototyp halb flach","Netz, Kachel: texture.src wird schluesselfrei"], ersetze: [[LEINWAND, "  for (let i = teile.length; i >= 1; i--) {", "  for (let i = teile.length; i >= teile.length; i--) {"]] },
  { satz: "leinwand", ziel: ["Netz, Akteur: der Prototyp als flacher Schluessel","Netz, Akteur: der Prototyp halb flach","Netz, Kachel: auch als flacher Schluessel","Netz, Anlegen: die Quelle bekommt die schluesselfreie Form"], ersetze: [[LEINWAND, "  for (let i = teile.length; i >= 1; i--) {", "  for (let i = 1; i >= 1; i--) {"]] },
  { satz: "leinwand", ziel: ["Netz, Akteur: img mit Schluessel wird schluesselfrei","Netz, Akteur: der Prototyp verschachtelt","Netz, Akteur: der Prototyp als flacher Schluessel","Netz, Akteur: der Prototyp halb flach","Netz, Kachel: texture.src wird schluesselfrei","Netz, Kachel: auch als flacher Schluessel","Netz, Klang: path wird schluesselfrei","Netz, Szene wie Foundry 14: das Vorschaubild","Netz, Anlegen: die Quelle bekommt die schluesselfreie Form"], ersetze: [[LEINWAND, "      if (nachher !== vorher) {", "      if (false) {", 2, 2]] },
  { satz: "leinwand", ziel: ["Netz, Akteur: der Prototyp verschachtelt","Netz, Akteur: der Prototyp als flacher Schluessel","Netz, Akteur: der Prototyp halb flach"], ersetze: [[LEINWAND, ".filter((p) => vorbereitet.includes(p) || !LEINWAND_FELDER[art].includes(p))", ".filter((p) => vorbereitet.includes(p))"]] },
  { satz: "leinwand", ziel: ["Netz, Anlegen: die Quelle bekommt die schluesselfreie Form","Netz, Anlegen einer Szene: die Kachel wird schluesselfrei, nur die geaenderte Liste","Netz, Anlegen einer Playlist: der Klang wird schluesselfrei"], ersetze: [[LEINWAND, "doc.updateSource(neu)", "void neu"]] },
  { satz: "leinwand", ziel: ["Netz, Anlegen: schon schluesselfrei, nichts gesetzt","Netz, Anlegen einer Szene: schon schluesselfrei, nichts gesetzt"], ersetze: [[LEINWAND, "        if (Object.keys(neu).length > 0) doc.updateSource(neu)", "        doc.updateSource(neu)"]] },
  { satz: "leinwand", ziel: ["Netz, Anlegen: die Quelle bekommt die schluesselfreie Form","Netz, Anlegen einer Szene: die Kachel wird schluesselfrei, nur die geaenderte Liste","Netz, Anlegen einer Playlist: der Klang wird schluesselfrei","Netz, Anlegen mit _id: nur das geaenderte Element, als Teilobjekt","Netz, Anlegen mit doppelter _id: kein Element faellt weg"], ersetze: [[LEINWAND, "    schreibFelder(kopie, felder)\n", "\n"]] },
  // Zweiter Kaltleser 16.11.2026: die eingebetteten Listen im Elterndokument.
  { satz: "leinwand", ziel: ["Netz, Szene: levels[] Hintergrund wird schluesselfrei","Netz, Szene: levels[] Vordergrund wird schluesselfrei"], ersetze: [[LEINWAND, "    levels: \"Level\", tiles", "    tiles"]] },
  { satz: "leinwand", ziel: ["Netz, Szene: tiles[] wird schluesselfrei","Netz, Anlegen einer Szene: die Kachel wird schluesselfrei, nur die geaenderte Liste"], ersetze: [[LEINWAND, " tiles: \"Tile\",", ""]] },
  { satz: "leinwand", ziel: ["Netz, Szene: tokens[] wird schluesselfrei"], ersetze: [[LEINWAND, " tokens: \"Token\",", ""]] },
  { satz: "leinwand", ziel: ["Netz, Szene: sounds[] wird schluesselfrei"], ersetze: [[LEINWAND, " sounds: \"AmbientSound\",", ""]] },
  { satz: "leinwand", ziel: ["Netz, Playlist: sounds[] wird schluesselfrei","Netz, Anlegen einer Playlist: der Klang wird schluesselfrei"], ersetze: [[LEINWAND, "  \"Playlist\": Object.freeze({ sounds: \"PlaylistSound\" }),\n", "\n"]] },
  { satz: "leinwand", ziel: ["Netz, Playlist: sounds[] wird schluesselfrei","Netz, Anlegen einer Playlist: der Klang wird schluesselfrei"], ersetze: [[LEINWAND, "new Set([...Object.keys(SCHREIB_FELDER), ...Object.keys(EINGEBETTET), ...artenMitKlasse()])", "new Set(Object.keys(SCHREIB_FELDER))"]] },
  { satz: "leinwand", ziel: ["Netz, Szene: levels[] Hintergrund wird schluesselfrei","Netz, Szene: levels[] Vordergrund wird schluesselfrei","Netz, Szene: tiles[] wird schluesselfrei","Netz, Szene: tokens[] wird schluesselfrei","Netz, Szene: sounds[] wird schluesselfrei","Netz, Playlist: sounds[] wird schluesselfrei"], ersetze: [[LEINWAND, "    try { zahl += eingebettet(art, daten, tiefe) } catch (_) { /* das Speichern geht vor */ }", "    void eingebettet"]] },
  { satz: "leinwand", ziel: ["Netz, Szene: levels[] Hintergrund wird schluesselfrei","Netz, Szene: tiles[] wird schluesselfrei","Netz, Playlist: sounds[] wird schluesselfrei"], ersetze: [[LEINWAND, "      for (const element of liste) zahl += netz(kind, element, tiefe + 1)\n", "      for (const element of liste) zahl += netz(art, element, tiefe + 1)\n"]] },
  { satz: "leinwand", ziel: ["Netz, Szene: ein Element ohne Adressfeld bleibt"], ersetze: [[LEINWAND, "      for (const element of liste) zahl += netz(kind, element, tiefe + 1)\n", "      for (const element of liste) zahl += netz(kind, element, tiefe + 1) + schreibFelder(element, [\"name\"])\n"]] },
  { satz: "leinwand", ziel: ["Netz, Anlegen einer Szene: die Kachel wird schluesselfrei, nur die geaenderte Liste","Netz, Anlegen einer Szene: schon schluesselfrei, nichts gesetzt"], ersetze: [[LEINWAND, "      if (teile.every((t) => Object.keys(t).length === 0)) continue\n", "\n"]] },
  // Dritter Kaltleser: Teilobjekt mit _id (W1), Rueckfall bei doppelter _id (F3),
  // frueher Ausstieg ohne Streaming (W1), ForcedReplacement (F2).
  { satz: "leinwand", ziel: ["Netz, Anlegen mit _id: nur das geaenderte Element, als Teilobjekt"], ersetze: [[LEINWAND, "      neu[feld] = eindeutig\n", "      neu[feld] = false\n"]] },
  { satz: "leinwand", ziel: ["Netz, Anlegen mit doppelter _id: kein Element faellt weg"], ersetze: [[LEINWAND, " && new Set(ids).size === ids.length", ""]] },
  { satz: "leinwand", ziel: ["Netz, Anlegen mit _id: nur das geaenderte Element, als Teilobjekt"], ersetze: [[LEINWAND, "(Object.keys(t).length ? [verschachtelt(t, { _id: ids[i] })] : [])", "[verschachtelt(t, { _id: ids[i] })]"]] },
  { satz: "leinwand", ziel: ["Netz, Modus aus, kein Schluessel, beim Anlegen: die Quelle wird nicht gelesen","Netz, Modus an, kein Schluessel, beim Anlegen: die Quelle wird nicht gelesen"], ersetze: [[LEINWAND, "    Hooks.on(`preCreate${art}`, (doc) => {\n      if (!streamKey()) return\n", "    Hooks.on(`preCreate${art}`, (doc) => {\n"]] },
  { satz: "leinwand", ziel: ["Netz, Modus aus, kein Schluessel, beim Aendern: die Aenderung wird nicht gelesen","Netz, Modus an, kein Schluessel, beim Aendern: die Aenderung wird nicht gelesen"], ersetze: [[LEINWAND, "    Hooks.on(`preUpdate${art}`, (_doc, aenderung) => {\n      if (!streamKey()) return\n", "    Hooks.on(`preUpdate${art}`, (_doc, aenderung) => {\n"]] },
  { satz: "leinwand", ziel: ["Netz, Szene: levels als ForcedReplacement wird schluesselfrei"], ersetze: [[LEINWAND, "    const innen = typeof operator?.get === \"function\" ? operator.get(wert) : wert\n", "    const innen = wert\n"]] },
  { satz: "leinwand", ziel: ["Netz, Szene: der Operator bleibt stehen"], ersetze: [[LEINWAND, "      for (const element of liste) zahl += netz(kind, element, tiefe + 1)\n", "      for (const element of liste) zahl += netz(kind, element, tiefe + 1)\n      if (liste !== daten[feld]) daten[feld] = liste\n"]] },
  { satz: "leinwand", ziel: ["zweimal eingebaut: prepareBaseData einmal gewickelt"], ersetze: [[LEINWAND, "    if (!Object.hasOwn(proto, MARKE)) {", "    if (true) {"]] },
  { satz: "leinwand", ziel: ["schreibend, Kreatur unter /a/: bleibt stehen, sonst ein anderes Ziel"], ersetze: [[SETTINGS, "  if (ohneLeere(eingabe) !== ohneLeere(teile)) return url\n", "\n"]] },
  { satz: "leinwand", ziel: ["schreibend, Klammer im Dateinamen: dekodiert verglichen"], ersetze: [[SETTINGS, ".split(\"/\").filter(Boolean).map(klar).join(\"/\")", ".split(\"/\").filter(Boolean).join(\"/\")"]] },
  { satz: "leinwand", ziel: ["schreibend, leeres Stueck nach der Variante: dasselbe Ziel, schluesselfrei"], ersetze: [[SETTINGS, ".split(\"/\").filter(Boolean).map(klar).join(\"/\")", ".split(\"/\").map(klar).join(\"/\")"]] },
  { satz: "leinwand", ziel: ["schreibend, leeres Stueck im Pfad: dasselbe Ziel, schluesselfrei"], ersetze: [[SETTINGS, "  if (ohneLeere(eingabe) !== ohneLeere(teile)) return url", "  if (ohneLeere(eingabe) !== teile.map(klar).join(\"/\")) return url"]] },
  // Der Basissatz, erlaubteBasis (OP-PRJ-176, Pfadriegel zweiter Kaltleser 16.11.2026).
  { satz: "basis", ziel: ["das Tor selbst","Schraegstrich am Ende fallen gelassen","mehrere Schraegstriche am Ende","Leerraum rundherum","ein zweites Tor derselben Zone","die Zone selbst","Grossschreibung im Host","die Vorgabe ist selbst erlaubt","Basis mit Port bleibt zeichengleich"], ersetze: [[SETTINGS, "  if (adresse.pathname !== \"/\" || adresse.search || adresse.hash || /[?#]/.test(sauber)) return \"\"\n  return sauber\n", "  return \"\"\n"]] },
  // Dritter Kaltleser, W2: `origin` statt `sauber` aendert eine gueltige Basis.
  { satz: "basis", ziel: ["Grossschreibung im Host","Basis mit Port bleibt zeichengleich"], ersetze: [[SETTINGS, "/.test(sauber)) return \"\"\n  return sauber\n", "/.test(sauber)) return \"\"\n  return adresse.origin\n"]] },
  { satz: "basis", ziel: ["Basis mit leerer Anfrage","Basis mit Schraegstrich und leerer Anfrage","Basis mit leerem Anker"], ersetze: [[SETTINGS, " || /[?#]/.test(sauber)) return \"\"", ") return \"\""]] },
  { satz: "basis", ziel: ["Basis mit leerer Anfrage","Basis mit Schraegstrich und leerer Anfrage"], ersetze: [[SETTINGS, " || /[?#]/.test(sauber)) return \"\"", " || /[#]/.test(sauber)) return \"\""]] },
  { satz: "basis", ziel: ["Basis mit leerem Anker"], ersetze: [[SETTINGS, " || /[?#]/.test(sauber)) return \"\"", " || /[?]/.test(sauber)) return \"\""]] },
  { satz: "basis", ziel: ["Schraegstrich am Ende fallen gelassen","mehrere Schraegstriche am Ende"], ersetze: [[SETTINGS, "String(wert == null ? \"\" : wert).trim().replace(/\\/+$/, \"\")", "String(wert == null ? \"\" : wert).trim()"]] },
  { satz: "basis", ziel: ["mehrere Schraegstriche am Ende"], ersetze: [[SETTINGS, "String(wert == null ? \"\" : wert).trim().replace(/\\/+$/, \"\")", "String(wert == null ? \"\" : wert).trim().replace(/\\/$/, \"\")"]] },
  { satz: "basis", ziel: ["Leerraum rundherum"], ersetze: [[SETTINGS, "String(wert == null ? \"\" : wert).trim().replace(/\\/+$/, \"\")", "String(wert == null ? \"\" : wert).replace(/\\/+$/, \"\")"]] },
  { satz: "basis", ziel: ["ohne Verschluesselung"], ersetze: [[SETTINGS, "  if (adresse.protocol !== \"https:\") return \"\"\n", "\n"]] },
  { satz: "basis", ziel: ["mit Benutzernamen im Ursprung"], ersetze: [[SETTINGS, "  if (adresse.username || adresse.password) return \"\"\n", "\n"]] },
  { satz: "basis", ziel: ["fremder Host","fremder Host mit unserem Namen davor","Host, der nur aehnlich endet"], ersetze: [[SETTINGS, "  if (host !== GATE_ZONE && !host.endsWith(\".\" + GATE_ZONE)) return \"\"", "  if (false) return \"\""]] },
  { satz: "basis", ziel: ["Host, der nur aehnlich endet"], ersetze: [[SETTINGS, "!host.endsWith(\".\" + GATE_ZONE)", "!host.endsWith(GATE_ZONE)"]] },
  { satz: "basis", ziel: ["fremder Host mit unserem Namen als Pfad","javascript-Weg","Datenweg"], ersetze: [[SETTINGS, "  if (host !== GATE_ZONE && !host.endsWith(\".\" + GATE_ZONE)) return \"\"", "  if (false) return \"\""], [SETTINGS, "  if (adresse.pathname !== \"/\" || adresse.search || adresse.hash || /[?#]/.test(sauber)) return \"\"\n", "\n"], [SETTINGS, "  if (adresse.protocol !== \"https:\") return \"\"\n", "\n"]] },
  { satz: "basis", ziel: ["keine Adresse","Unfug"], ersetze: [[SETTINGS, "  try { adresse = new URL(sauber) } catch (_) { return \"\" }", "  try { adresse = new URL(sauber) } catch (_) { return sauber }"]] },
  { satz: "basis", ziel: ["leer","fehlt ganz"], ersetze: [[SETTINGS, "  if (!sauber) return \"\"\n  let adresse", "  if (!sauber) return GATE_ZONE\n  let adresse"]] },
  { satz: "basis", ziel: ["Basis mit Pfad","Basis mit Anfrage","Basis mit Anker","Basis mit leerer Anfrage","Basis mit Schraegstrich und leerer Anfrage","Basis mit leerem Anker"], ersetze: [[SETTINGS, "  if (adresse.pathname !== \"/\" || adresse.search || adresse.hash || /[?#]/.test(sauber)) return \"\"\n", "\n"]] },
  { satz: "basis", ziel: ["Basis mit Pfad"], ersetze: [[SETTINGS, "adresse.pathname !== \"/\" || adresse.search", "adresse.search"]] },
  { satz: "basis", ziel: ["Basis mit Anfrage"], ersetze: [[SETTINGS, " || adresse.search || adresse.hash || /[?#]/", " || adresse.hash || /[#]/"]] },
  { satz: "basis", ziel: ["Basis mit Anker"], ersetze: [[SETTINGS, " || adresse.search || adresse.hash || /[?#]/", " || adresse.search || /[?]/"]] },
  // Der Umschalter probt nur Pfade der eigenen Welt (stre-T-102, isAbsoluteRef).
  { satz: "umschalter", ziel: ["beneos:// gilt als absolut","BENEOS:// in Grossschreibung gilt als absolut","schluesselfreier Hintergrund und Kachel: kein Ziel","gemischt: nur die oertliche Kachel","schluesselfreie Szene: kein Probeneintrag","Laden: nur der oertliche Eintrag","Laden: alter beneos://-Eintrag verworfen"], ersetze: [[UTIL, " || /^beneos:\\/\\//i.test(src))", ")"]] },
  // Die Abfrage selbst haelt seit AG-12:28:21 auch headCheck auf; rot erst ohne beide Riegel.
  { satz: "umschalter", ziel: ["schluesselfreie Szene: keine Abfrage"], ersetze: [[UTIL, " || /^beneos:\\/\\//i.test(src))", ")"], [WAECHTER, " || /^data:/i.test(path) || /^beneos:\\/\\//i.test(path)) {", " || /^data:/i.test(path)) {"]] },
  { satz: "umschalter", ziel: ["BENEOS:// in Grossschreibung gilt als absolut"], ersetze: [[UTIL, " || /^beneos:\\/\\//i.test(src))", " || /^beneos:\\/\\//.test(src))"]] },
  { satz: "umschalter", ziel: ["Pfad mit beneos im Namen bleibt oertlich"], ersetze: [[UTIL, " || /^beneos:\\/\\//i.test(src))", " || /beneos:\\/\\//i.test(src))"]] },
  { satz: "umschalter", ziel: ["Toradresse gilt weiter als absolut"], ersetze: [[UTIL, "(/^(https?:)?\\/\\//i.test(src) || /^data:/i.test(src) || /^beneos", "(/^data:/i.test(src) || /^beneos"]] },
  { satz: "umschalter", ziel: ["oertlicher Pfad bleibt oertlich","Pfad mit beneos im Namen bleibt oertlich","oertlicher Hintergrund und Kachel: zwei Ziele","gemischt: nur die oertliche Kachel","oertliche Szene: eine Abfrage","oertliche Szene: auf das Standbild","Laden: nur der oertliche Eintrag"], ersetze: [[UTIL, "    return typeof src === \"string\" && (/^(https?:)?\\/\\//i.test(src) || /^data:/i.test(src) || /^beneos:\\/\\//i.test(src))", "    return true"]] },
  { satz: "umschalter", ziel: ["oertliche Szene: auf das Standbild"], ersetze: [[UTIL, "static toStaticPath(src) { return String(src).replace(/\\.webm$/i, \".webp\") }", "static toStaticPath(src) { return String(src) }"]] },
  // Der Asset-Waechter (Auftrag AG-12:28:21): beneos:// ist nicht seine Sache.
  { satz: "umschalter", ziel: ["isBeneosPath: schluesselfreie Karte ist nicht seine Sache","scanSceneSilent: schluesselfreie Szene meldet nichts als fehlend","scanSceneSilent: ein fehlender oertlicher Pfad wird weiter gemeldet"], ersetze: [[WAECHTER, "  if (/^https?:\\/\\//i.test(src) || /^beneos:\\/\\//i.test(src)) return false;", "  if (/^https?:\\/\\//i.test(src)) return false;"]] },
  { satz: "umschalter", ziel: ["headCheck: schluesselfreie Karte wird nicht abgefragt"], ersetze: [[WAECHTER, " || /^data:/i.test(path) || /^beneos:\\/\\//i.test(path)) {", " || /^data:/i.test(path)) {"]] },
  { satz: "umschalter", ziel: ["scanSceneSilent: schluesselfreie Szene fragt nichts ab"], ersetze: [[WAECHTER, "  if (/^https?:\\/\\//i.test(src) || /^beneos:\\/\\//i.test(src)) return false;", "  if (/^https?:\\/\\//i.test(src)) return false;"], [WAECHTER, " || /^data:/i.test(path) || /^beneos:\\/\\//i.test(path)) {", " || /^data:/i.test(path)) {"]] },
  // Betreiberentscheid 16.11.2026: bei Modus aus mit Schluessel steht im
  // vorbereiteten Feld die Toradresse. Waechter und Umschalter lassen sie aus.
  { satz: "umschalter", ziel: ["isBeneosPath: Toradresse ist nicht seine Sache","scanSceneSilent: Toradresse meldet nichts als fehlend"], ersetze: [[WAECHTER, "  if (/^https?:\\/\\//i.test(src) || /^beneos:\\/\\//i.test(src)) return false;", "  if (/^beneos:\\/\\//i.test(src)) return false;"]] },
  { satz: "umschalter", ziel: ["headCheck: Toradresse wird nicht abgefragt"], ersetze: [[WAECHTER, "    if (/^(https?:)?\\/\\//i.test(path) || /^data:/i.test(path)", "    if (/^data:/i.test(path)"]] },
  { satz: "umschalter", ziel: ["scanSceneSilent: Toradresse fragt nichts ab"], ersetze: [[WAECHTER, "  if (/^https?:\\/\\//i.test(src) || /^beneos:\\/\\//i.test(src)) return false;", "  if (/^beneos:\\/\\//i.test(src)) return false;"], [WAECHTER, "    if (/^(https?:)?\\/\\//i.test(path) || /^data:/i.test(path)", "    if (/^data:/i.test(path)"]] },
  { satz: "umschalter", ziel: ["Umschalter: Toradresse in Hintergrund und Kachel ist kein Ziel"], ersetze: [[UTIL, "(/^(https?:)?\\/\\//i.test(src) || /^data:/i.test(src) || /^beneos", "(/^data:/i.test(src) || /^beneos"]] },
  // Die Aufwaermprobe laeuft ueber `headCheck` des Waechters, der absolute
  // Adressen selbst auslaesst: erst ohne beide Riegel wird sie rot.
  { satz: "umschalter", ziel: ["Umschalter: Toradresse wird beim Aufwaermen nicht geprobt"], ersetze: [[UTIL, "(/^(https?:)?\\/\\//i.test(src) || /^data:/i.test(src) || /^beneos", "(/^data:/i.test(src) || /^beneos"], [WAECHTER, "    if (/^(https?:)?\\/\\//i.test(path) || /^data:/i.test(path)", "    if (/^data:/i.test(path)"]] },
  { satz: "umschalter", ziel: ["isBeneosPath: oertlicher Beneos-Pfad bleibt seine Sache","scanSceneSilent: ein fehlender oertlicher Pfad wird weiter gemeldet"], ersetze: [[WAECHTER, "  return BENEOS_PATH_RE.test(src);\n};", "  return false;\n};"]] },
  { satz: "leinwand", ziel: ["Netz, Akteur: ein anderes Feld bleibt"], ersetze: [[LEINWAND, "    try { zahl += schreibFelder(daten, felderJe[art] ?? []) } catch", "    try { zahl += schreibFelder(daten, [...(felderJe[art] ?? []), \"name\"]) } catch"]] },
  { satz: "bilder", ziel: ["ein Bild mit data-edit behaelt seine Adresse"], ersetze: [[BILDER, "    if (el.hasAttribute?.(\"data-edit\")) { uebersprungen++; continue }", ""]] },
  { satz: "bilder", ziel: ["die Toradresse wird eine Blob-Adresse","die Platzhalterform wird eine Blob-Adresse","abgerufen wird die Toradresse von heute, auch fuer die Platzhalterform","zwei Bilder gehalten","ein zweites Fenster mit derselben Adresse bekommt ein Blob","das erste Fenster zu: die Adresse des zweiten bleibt gehalten","das Bild daneben wird weiter getauscht"], ersetze: [[BILDER, "    if (el.hasAttribute?.(\"data-edit\")) { uebersprungen++; continue }", "    if (true) { uebersprungen++; continue }"]] },
  { satz: "leinwand", ziel: ["schreibend, Gegenprobe mit beidem: schluesselfrei"], ersetze: [[SETTINGS, "  return platzhalterAdresse(t.release, t.variant, t.pfad, t.traeger) || url", "  return url.replace(streamBase(), PLATZHALTER_SCHEMA + \"/\")"]] },
  { satz: "leinwand", ziel: ["Netz, Akteur: eine fremde Adresse bleibt","B1 Netz, Gegenstand: eine fremde Adresse bleibt","B1 Anlegen: fremde Adresse, nichts gesetzt"], ersetze: [[SETTINGS, "  if (!host || (host !== streamHost() && !(zone && erlaubteBasis(`https://${host}`)))) return url", "  if (!host) return url"]] },
  // Die Leser in stream-online.mjs.
  { satz: "leinwand", ziel: ["schluesselfrei auf der Platte: dieselbe Liste, mit dem Schluessel von heute"], ersetze: [[ONLINE, "  const remote = (src) => typeof src === \"string\" && leinwandAdresse(src).includes(host)", "  const remote = (src) => typeof src === \"string\" && src.includes(host)", 2, 1]] },
  { satz: "leinwand", ziel: ["schluesselfrei: haengt am Tor"], ersetze: [[ONLINE, "  const remote = (src) => typeof src === \"string\" && leinwandAdresse(src).includes(host)", "  const remote = (src) => typeof src === \"string\" && src.includes(host)", 2, 2]] },
  { satz: "leinwand", ziel: ["Altwelt: dieselbe Liste wie vor T-102, Toradressen unveraendert"], ersetze: [[ONLINE, "  const remote = (src) => typeof src === \"string\" && leinwandAdresse(src).includes(host)", "  const remote = (src) => typeof src === \"string\" && src.startsWith(\"beneos://\")", 2, 1]] },
  { satz: "leinwand", ziel: ["Altwelt: haengt am Tor"], ersetze: [[ONLINE, "  const remote = (src) => typeof src === \"string\" && leinwandAdresse(src).includes(host)", "  const remote = (src) => typeof src === \"string\" && src.startsWith(\"beneos://\")", 2, 2]] },
  { satz: "leinwand", ziel: ["oertlich: leere Liste"], ersetze: [[ONLINE, "  const remote = (src) => typeof src === \"string\" && leinwandAdresse(src).includes(host)", "  const remote = (src) => typeof src === \"string\" && src.length > 0", 2, 1]] },
  { satz: "leinwand", ziel: ["oertlich: haengt nicht am Tor"], ersetze: [[ONLINE, "  const remote = (src) => typeof src === \"string\" && leinwandAdresse(src).includes(host)", "  const remote = (src) => typeof src === \"string\" && src.length > 0", 2, 2]] },
  { satz: "leinwand", ziel: ["schluesselfrei auf der Platte: dieselbe Liste, mit dem Schluessel von heute"], ersetze: [[ONLINE, "  const nimm = (s) => { if (remote(s)) raus.push(schluesselAdresse(leinwandAdresse(s))) }", "  const nimm = (s) => { if (remote(s)) raus.push(schluesselAdresse(s)) }"]] },
  { satz: "leinwand", ziel: ["online: nichts gesperrt"], ersetze: [[ONLINE, "  if (!streamEnabled() || !isOffline()) return false\n  const tor = hostVomTor()", "  if (!streamEnabled()) return false\n  const tor = hostVomTor()"]] },
  { satz: "leinwand", ziel: ["offline: schluesselfreie Form gesperrt"], ersetze: [[ONLINE, "  return String(leinwandAdresse(src) || \"\").includes(tor)", "  return String(src || \"\").includes(tor)"]] },
  { satz: "leinwand", ziel: ["offline: Toradresse gesperrt, wie heute"], ersetze: [[ONLINE, "  return String(leinwandAdresse(src) || \"\").includes(tor)", "  return String(src || \"\").startsWith(\"beneos://\")"]] },
  { satz: "leinwand", ziel: ["offline: oertlicher Pfad frei"], ersetze: [[ONLINE, "  return String(leinwandAdresse(src) || \"\").includes(tor)", "  return String(leinwandAdresse(src) || \"\").length > 0"]] },
  // ------------------------------------------------------------------ einbau
  // Betreiberentscheid 16.11.2026 ("Weiter laden"): Leinwand, Schreibnetz und
  // Konsolenmaske vor dem Modus-Riegel, der fetch-Ersatz dahinter.
  { satz: "einbau", ziel: ["Modus aus mit Schluessel: die Konsole ist maskiert"], ersetze: [[EINSTIEG, "  installKonsolenMaske()\n  // stre-T-124 Teil M", "  // stre-T-124 Teil M"], [EINSTIEG, "  installStreamBilder()\n  if (streamMode()) {\n", "  installStreamBilder()\n  if (streamMode()) {\n    installKonsolenMaske()\n"]] },
  { satz: "einbau", ziel: ["Modus aus mit Schluessel: prepareBaseData ist gewickelt","Modus aus mit Schluessel: das Schreibnetz haengt","Modus aus mit Schluessel: das Neuvorbereiten haengt","Modus aus mit Schluessel: vorbereitet steht die Toradresse"], ersetze: [[EINSTIEG, "  installZeichen()\n  installStreamLeinwand()\n", "  installZeichen()\n"], [EINSTIEG, "  installStreamBilder()\n  if (streamMode()) {\n", "  installStreamBilder()\n  if (streamMode()) {\n    installStreamLeinwand()\n"]] },
  { satz: "einbau", ziel: ["Modus aus: der fetch-Ersatz ist NICHT eingebaut"], ersetze: [[FETCH, "    if (installed || !streamMode()) return\n", "    if (installed) return\n"], [EINSTIEG, "  installStreamBilder()\n  if (streamMode()) {\n", "  installStreamBilder()\n  installStreamFetch()\n  if (streamMode()) {\n"]] },
  { satz: "einbau", ziel: ["init laeuft in der Attrappe durch"], ersetze: [[EINSTIEG, "  installZeichen()\n  installStreamLeinwand()\n", "  installZeichen()\n  installStreamLeinwand()\n  throw new Error(\"Sabotage im init\")\n"]] },
  { satz: "einbau", ziel: ["Modus aus mit Schluessel: _source bleibt schluesselfrei"], ersetze: [[LEINWAND, "      try { leinwandFelder(art, this, felder) } catch (_) {", "      try { leinwandFelder(art, this, felder); leinwandFelder(art, this._source, felder) } catch (_) {"]] },
  { satz: "einbau", ziel: ["Modus aus mit Schluessel: die Konsolenzeile bleibt erhalten"], ersetze: [[FETCH, "(a) => (typeof a === \"string\" ? ohneSchluesselImText(a) : a)", "(a) => (typeof a === \"string\" ? \"\" : a)"]] },
  // stre-T-119: Klangneubau nach einem Schluesselwechsel.
  { satz: "klang", ziel: ["stream-klang.mjs liefert installStreamKlang"], ersetze: [[KLANG, "export function installStreamKlang() {", "function installStreamKlang() {"]] },
  { satz: "klang", ziel: ["stream-klang.mjs liefert klangNachziehen"], ersetze: [[KLANG, "export async function klangNachziehen(ps) {", "async function klangNachziehen(ps) {"]] },
  { satz: "klang", ziel: ["ein zweiter Einbau setzt den Haken nicht doppelt"], ersetze: [[KLANG, "  if (hakenGesetzt) return\n", ""]] },
  { satz: "klang", ziel: ["Kern: das Klangobjekt ist ersetzt","Kern: das neue Objekt traegt B","Kern: es spielt (autoplay)","LOADING: das neue Objekt traegt B","veraltet: reset gerufen und B im neuen Objekt","werfend: der zweite Klang traegt B"], ersetze: [[KLANG, "  ps.sound = ps._createSound()\n", ""]] },
  { satz: "klang", ziel: ["Kern: es spielt (autoplay)"], ersetze: [[KLANG, "  ps.sync()\n  return \"neu\"", "  return \"neu\""]] },
  { satz: "klang", ziel: ["Zweiwert 1: Ausgang ohne Streamadresse","Zweiwert 1: fremder Umschreiber, Ausgang","Zweiwert 1: fremder Umschreiber, dasselbe Objekt und kein reset"], ersetze: [[KLANG, "  if (!quelle.startsWith(PRAEFIX)) return \"unberuehrt\"", "  if (!quelle) return \"unberuehrt\""]] },
  { satz: "klang", ziel: ["Zweiwert 1: dasselbe Objekt"], ersetze: [[KLANG, "  if (!quelle.startsWith(PRAEFIX)) return \"unberuehrt\"", "  if (!quelle) return \"unberuehrt\""], [KLANG, "  if (ps.sound.src === soll) return \"gleich\"", "  if (false) return \"gleich\""]] },
  { satz: "klang", ziel: ["Zweiwert 2: dasselbe Objekt, nicht gestoppt"], ersetze: [[KLANG, "  if (objekt.playing) {\n    nachDemStoppNeu(objekt, {\n      ereignisse: [\"stop\", \"end\"],", "  if (false) {\n    nachDemStoppNeu(objekt, {\n      ereignisse: [\"stop\", \"end\"],"]] },
  { satz: "klang", ziel: ["LOADING: waehrend des Ladens kein zweites Objekt"], ersetze: [[KLANG, "    try { await objekt.load() } catch (_) { /* gescheitert ist hier ein Ergebnis */ }\n    // Hat Foundry", "    // Hat Foundry"]] },
  { satz: "klang", ziel: ["LOADING: nach dem Scheitern neu gebaut","veraltet: Ausgang"], ersetze: [[KLANG, "  if (!ps.sound) return \"ohne-klang\"", "  if (ps.sound) return \"ohne-klang\""]] },
  { satz: "klang", ziel: ["derselbe Schluessel erneut: dasselbe Objekt"], ersetze: [[KLANG, "  if (ps.sound.src === soll) return \"gleich\"", "  if (false) return \"gleich\""]] },
  { satz: "klang", ziel: ["fremde Einstellung: dasselbe Objekt","Szenenklang fremde Einstellung: dasselbe Objekt"], ersetze: [[KLANG, "    if (!EINSTELLUNGEN.has(setting?.key)) return\n", ""]] },
  { satz: "klang", ziel: ["veraltet: reset gerufen und B im neuen Objekt"], ersetze: [[KLANG, "  if (ps.path !== soll) ps.reset()\n", ""]] },
  { satz: "klang", ziel: ["werfend: der zweite Klang traegt B"], ersetze: [[KLANG, "      try { ausgang = await klangNachziehen(ps) }\n      catch (e) {", "      { ausgang = await klangNachziehen(ps) }\n      if (false) { const e = null"]] },
  { satz: "klang", ziel: ["werfend: der Haken wirft nicht"], ersetze: [[KLANG, "      try { ausgang = await klangNachziehen(ps) }\n      catch (e) {", "      { ausgang = await klangNachziehen(ps) }\n      if (false) { const e = null"], [KLANG, "      klaengeNachziehen().catch(gescheitert),", "      klaengeNachziehen(),"]] },
  { satz: "einbau", ziel: ["Modus aus mit Schluessel: ein gescheiterter Klang wird neu aufgebaut","Modus aus mit Schluessel: ein gescheiterter Szenenklang wird neu aufgebaut"], ersetze: [[EINSTIEG, "  installStreamKlang()\n", ""]] },
  { satz: "klang", ziel: ["ohne Klangobjekt: Ausgang ohne-klang, es bleibt keines"], ersetze: [[KLANG, "  if (!ps.sound) return \"ohne-klang\"\n", ""]] },
  { satz: "klang", ziel: ["Basiswechsel: das neue Objekt traegt die neue Basis"], ersetze: [[KLANG, "new Set([SETTING.key, SETTING.base].map(", "new Set([SETTING.key].map("]] },
  { satz: "klang", ziel: ["Zweiwert 2: nach dem Stopp ein neues Objekt mit B","Zweiwert 2: nach dem Ende ersetzt, aber kein Neustart"], ersetze: [[KLANG, "      ereignisse: [\"stop\", \"end\"],", "      ereignisse: [],"]] },
  { satz: "klang", ziel: ["Zweiwert 2: nach dem Stopp kein Neustart","Zweiwert 2: nach dem Ende ersetzt, aber kein Neustart"], ersetze: [[KLANG, "      ersetze: () => { ps.sound = ps._createSound() },", "      ersetze: () => { ps.sound = ps._createSound(); ps.sound.load({ autoplay: true }) },"]] },
  { satz: "klang", ziel: ["Zweiwert 2: Stopp mit aktueller Adresse, dasselbe Objekt","Szenenklang: Stopp mit aktueller Adresse, dasselbe Objekt, nichts erzeugt"], ersetze: [[KLANG, "    if (objekt.src === medienAdresse(quelle)) return\n", ""]] },
  // Kalt-Review 17.11.2026: Adresse erst beim Stopp vergleichen (A, B, A) und einen Takt spaeter entscheiden.
  { satz: "klang", ziel: ["Zweiwert 2: A, B, A und Stopp, dasselbe Objekt"], ersetze: [[KLANG, "  const entscheide = () => {\n    if (!zustaendig() || objekt.playing) return\n    if (objekt.src === medienAdresse(quelle)) return", "  const frueh = medienAdresse(quelle)\n  const entscheide = () => {\n    if (!zustaendig() || objekt.playing) return\n    if (objekt.src === frueh) return"]] },
  { satz: "klang", ziel: ["Szenenklang Loeschen: gestoppt und im selben Takt zerstoert, nichts erzeugt"], ersetze: [[KLANG, "  const nachholen = () => { setTimeout(entscheide, 0) }", "  const nachholen = entscheide"]] },
  // stre-T-123: Szenenklaenge (AmbientSound) nach einem Schluesselwechsel.
  { satz: "klang", ziel: ["stream-klang.mjs liefert szenenklangNachziehen"], ersetze: [[KLANG, "export async function szenenklangNachziehen(pl) {", "async function szenenklangNachziehen(pl) {"]] },
  { satz: "klang", ziel: ["Szenenklang Zweiwert 1: Ausgang ohne Streamadresse"], ersetze: [[KLANG, "  if (!quelle.startsWith(PRAEFIX) || pl.destroyed) return \"unberuehrt\"", "  if (!quelle || pl.destroyed) return \"unberuehrt\""]] },
  { satz: "klang", ziel: ["Szenenklang Zweiwert 1: dasselbe Objekt"], ersetze: [[KLANG, "  if (!quelle.startsWith(PRAEFIX) || pl.destroyed) return \"unberuehrt\"", "  if (!quelle || pl.destroyed) return \"unberuehrt\""], [KLANG, "  if (objekt.src === soll) return \"gleich\"", "  if (false) return \"gleich\""]] },
  { satz: "klang", ziel: ["Szenenklang zerstoert: Ausgang unberuehrt, dasselbe Objekt"], ersetze: [[KLANG, " || pl.destroyed) return \"unberuehrt\"", ") return \"unberuehrt\""]] },
  { satz: "klang", ziel: ["Szenenklang ohne Klangobjekt: Ausgang ohne-klang, es bleibt keines"], ersetze: [[KLANG, "  if (!pl.sound) return \"ohne-klang\"\n", ""]] },
  { satz: "klang", ziel: ["Szenenklang LOADING: waehrend des Ladens kein zweites Objekt"], ersetze: [[KLANG, "    try { await objekt.load() } catch (_) { /* gescheitert ist hier ein Ergebnis */ }\n    // Abgebaut", "    // Abgebaut"]] },
  { satz: "klang", ziel: ["Szenenklang LOADING: von Foundry neu gebautes Objekt bleibt"], ersetze: [[KLANG, "    if (pl.destroyed || pl.sound !== objekt) return szenenklangNachziehen(pl)\n", "    if (pl.destroyed) return szenenklangNachziehen(pl)\n"]] },
  { satz: "klang", ziel: ["Szenenklang LOADING: nach dem Scheitern neu gebaut"], ersetze: [[KLANG, "    if (pl.destroyed || pl.sound !== objekt) return szenenklangNachziehen(pl)\n", "    return \"gleich\"\n"]] },
  { satz: "klang", ziel: ["Szenenklang LOADING: waehrend des Wartens zerstoert, kein neues Objekt"], ersetze: [[KLANG, "    if (pl.destroyed || pl.sound !== objekt) return szenenklangNachziehen(pl)\n", "    if (pl.sound !== objekt) return szenenklangNachziehen(pl)\n"]] },
  { satz: "klang", ziel: ["Szenenklang Zweiwert 2: dasselbe Objekt, nicht gestoppt"], ersetze: [[KLANG, "  if (objekt.playing) {\n    nachDemStoppNeu(objekt, {\n      ereignisse: [\"stop\"],", "  if (false) {\n    nachDemStoppNeu(objekt, {\n      ereignisse: [\"stop\"],"]] },
  { satz: "klang", ziel: ["Szenenklang Zweiwert 2: nach dem Stopp ein neues Objekt mit B","Szenenklang Zweiwert 2: wieder hoerbar spielt er mit B"], ersetze: [[KLANG, "      ereignisse: [\"stop\"],", "      ereignisse: [],"]] },
  { satz: "klang", ziel: ["Szenenklang Abbau: zerstoertes Placeable bekommt kein neues Objekt"], ersetze: [[KLANG, "      zustaendig: () => !pl.destroyed && pl.sound === objekt,", "      zustaendig: () => pl.sound === objekt,"]] },
  { satz: "klang", ziel: ["Szenenklang Zweiwert 2: von Foundry ersetzt, der Stopp des alten baut nichts"], ersetze: [[KLANG, "      zustaendig: () => !pl.destroyed && pl.sound === objekt,", "      zustaendig: () => !pl.destroyed,"]] },
  { satz: "klang", ziel: ["Szenenklang Zweiwert 2: nach dem Stopp kein Neustart"], ersetze: [[KLANG, "      ersetze: () => { pl.sound = pl._createSound() },", "      ersetze: () => { pl.sound = pl._createSound(); pl.sound.load({ autoplay: true }) },"]] },
  { satz: "klang", ziel: ["Szenenklang: Stopp mit aktueller Adresse, dasselbe Objekt, nichts erzeugt"], ersetze: [[KLANG, "      quelle,\n      // `_manager`", "      quelle: quelle + \"x\",\n      // `_manager`"]] },
  { satz: "klang", ziel: ["Szenenklang derselbe Schluessel erneut: dasselbe Objekt, nichts erzeugt","Szenenklang derselbe Schluessel erneut: kein refresh"], ersetze: [[KLANG, "  if (objekt.src === soll) return \"gleich\"", "  if (false) return \"gleich\""]] },
  { satz: "klang", ziel: ["Szenenklang veraltet: reset gerufen und B im neuen Objekt"], ersetze: [[KLANG, "  if (pl.document.path !== soll) pl.document.reset()\n", ""]] },
  { satz: "klang", ziel: ["Szenenklang Kern: das alte Objekt hat keinen Verwalter mehr"], ersetze: [[KLANG, "  objekt._manager = null\n  pl.sound = pl._createSound()\n  return \"neu\"", "  pl.sound = pl._createSound()\n  return \"neu\""]] },
  { satz: "klang", ziel: ["Szenenklang Kern: das Objekt ist ersetzt","Szenenklang Kern: das neue Objekt traegt B","Szenenklang veraltet: reset gerufen und B im neuen Objekt","Szenenklang werfend: der zweite traegt B","Szenenklang nebeneinander: ersetzt, waehrend der Playlist-Titel noch laedt"], ersetze: [[KLANG, "  pl.sound = pl._createSound()\n  return \"neu\"", "  return \"neu\""]] },
  { satz: "klang", ziel: ["Szenenklang veraltet: Ausgang"], ersetze: [[KLANG, "  pl.sound = pl._createSound()\n  return \"neu\"", "  pl.sound = pl._createSound()\n  return \"gleich\""]] },
  { satz: "klang", ziel: ["Szenenklang Kern: genau ein refresh","Szenenklang Kern: es spielt danach"], ersetze: [[KLANG, "    try { ebene.refresh() }\n", "    try { }\n"]] },
  { satz: "klang", ziel: ["Szenenklang derselbe Schluessel erneut: kein refresh"], ersetze: [[KLANG, "    if (ausgang !== \"neu\") return\n", ""]] },
  { satz: "klang", ziel: ["Szenenklang nebeneinander: ein ladender haelt den naechsten nicht auf"], ersetze: [[KLANG, "  await Promise.all([...(ebene?.placeables ?? [])].map(einer))", "  for (const pl of ebene?.placeables ?? []) await einer(pl)"]] },
  { satz: "klang", ziel: ["Szenenklang refresh wirft: der Neubau wird gemeldet"], ersetze: [[KLANG, "    try { ebene.refresh() }\n    catch (e) { console.warn(\"Beneos Stream | Szenenklaenge nicht abgeglichen:\", e?.message || e) }", "    ebene.refresh()"]] },
  { satz: "klang", ziel: ["Szenenklang werfend: der Lauf zaehlt den Fehler, statt zu werfen"], ersetze: [[KLANG, "    try { ausgang = await szenenklangNachziehen(pl) }\n    catch (e) {", "    { ausgang = await szenenklangNachziehen(pl) }\n    if (false) { const e = null"]] },
  { satz: "klang", ziel: ["Szenenklang werfend: der Haken wirft nicht","Szenenklang refresh wirft: der Haken wirft nicht, das Objekt traegt B"], ersetze: [[KLANG, "    try { ausgang = await szenenklangNachziehen(pl) }\n    catch (e) {", "    { ausgang = await szenenklangNachziehen(pl) }\n    if (false) { const e = null"], [KLANG, "    try { ebene.refresh() }\n    catch (e) { console.warn(\"Beneos Stream | Szenenklaenge nicht abgeglichen:\", e?.message || e) }", "    ebene.refresh()"], [KLANG, "      szenenklaengeNachziehen().catch(gescheitert),", "      szenenklaengeNachziehen(),"]] },
  { satz: "klang", ziel: ["Szenenklang Kern: das Objekt ist ersetzt"], ersetze: [[KLANG, "      szenenklaengeNachziehen().catch(gescheitert),\n", ""]] },
  { satz: "klang", ziel: ["Szenenklang nebeneinander: ersetzt, waehrend der Playlist-Titel noch laedt"], ersetze: [[KLANG, "    return Promise.all([\n      klaengeNachziehen().catch(gescheitert),\n      szenenklaengeNachziehen().catch(gescheitert),\n    ])", "    return klaengeNachziehen().catch(gescheitert).then(() => szenenklaengeNachziehen().catch(gescheitert))"]] },
  { satz: "klang", ziel: ["LOADING: von Foundry neu gebautes Objekt bleibt"], ersetze: [[KLANG, "    if (ps.sound !== objekt) return klangNachziehen(ps)\n", ""]] },
  { satz: "einbau", ziel: ["Modus aus mit Schluessel: ein gescheiterter Klang wird neu aufgebaut","Modus aus mit Schluessel: ein gescheiterter Szenenklang wird neu aufgebaut"], ersetze: [[EINSTIEG, "  installStreamKlang()\n", ""], [EINSTIEG, "    installStreamFetch()\n", "    installStreamFetch()\n    installStreamKlang()\n"]] },
  // ------------------------------------------------------------------ html
  // stre-T-116: kein Streamschluessel im HTML der Kundendokumente.
  { satz: "html", ziel: ["H0 Platzhalter ohne ;base64 und ohne Anfuehrungszeichen"], ersetze: [[HTML, "  \"data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%221%22%20height=%221%22/%3E\"", "  \"data:image/png;base64,iVBORw0KGgo=\""]] },
  { satz: "html", ziel: ["H1 fremde Basis bytegleich"], ersetze: [[SETTINGS, "  if (!host || (host !== streamHost() && !(zone && erlaubteBasis(`https://${host}`)))) return url", "  if (!host) return url"]] },
  { satz: "html", ziel: ["H1 Text davor bleibt"], ersetze: [[HTML, "  const neu = html.replace(IMG_RE, (tag) => {", "  const neu = html.replace(/[\\s\\S]*?(<img\\b[^>]*>)/g, (_g, tag) => {"]] },
  { satz: "html", ziel: ["H5 HTML bytegleich","H5 Seite bleibt","H5 Aenderung leer","H9 ohne Schluessel: Netz tut nichts","H10 ohne Schluessel: nichts"], ersetze: [[SETTINGS, "export function schluesselfreiAdresse(url, { zone = false } = {}) {\n  if (!streamKey()) return url\n", "export function schluesselfreiAdresse(url, { zone = false } = {}) {\n"], [HTML, "  if (!streamKey() || !kandidat(html)) return { html, zahl: 0, heil: 0, andere: 0 }", "  if (!kandidat(html)) return { html, zahl: 0, heil: 0, andere: 0 }"], [HTML, "  if (typ !== \"image\" || typeof src !== \"string\" || !streamKey()) return undefined", "  if (typ !== \"image\" || typeof src !== \"string\") return undefined"], [HTML, "  if (!streamKey() || !globalThis.game?.user?.isGM) return bericht", "  if (!globalThis.game?.user?.isGM) return bericht"], [HTML, "      if (!streamKey()) return\n      try { htmlTiefSchluesselfrei", "      try { htmlTiefSchluesselfrei"]] },
  { satz: "html", ziel: ["H23 img src: Altseiten-Pruefung gilt","H23 img Fragment: Altseiten-Pruefung gilt","H23 img data-beneos-src: Altseiten-Pruefung gilt","H23 source srcset: Altseiten-Pruefung gilt","H6 Schluessel ueberall weg","H9 Update Seite: Form (a)","H9 Update Chat: Form (a)"], ersetze: [[HTML, "      if (r.zahl) { wert[k] = r.neu; zahl += r.zahl }", "      if (r.zahl) { zahl += r.zahl }"]] },
  { satz: "html", ziel: ["H6 zwei gewandelt"], ersetze: [[HTML, "      zahl += htmlTiefSchluesselfrei(v, _tiefe + 1, name(k))\n", ""]] },
  { satz: "html", ziel: ["H6 Zahl bleibt"], ersetze: [[HTML, "    if (typeof v === \"string\") {\n      const r = stringSchluesselfrei(v, name(k))\n", "    if (typeof v === \"number\") wert[k] = String(v)\n    if (typeof v === \"string\") {\n      const r = stringSchluesselfrei(v, name(k))\n"]] },
  { satz: "html", ziel: ["H7 Videoseite bleibt","H7 PDF-Seite bleibt","H8 Videoseite nicht in der Aenderung","H9 Update Videoseite bleibt"], ersetze: [[HTML, "  if (typ !== \"image\" || typeof src !== \"string\" || !streamKey()) return undefined", "  if (typeof src !== \"string\" || !streamKey()) return undefined"]] },
  { satz: "html", ziel: ["H7 Bildseite wird frei"], ersetze: [[HTML, "  const frei = schluesselfreiAdresse(src)\n  return frei === src ? undefined : frei", "  return undefined"]] },
  { satz: "html", ziel: ["H8 nur p1 und p3"], ersetze: [[HTML, "    if (eindeutig) return teile.flatMap(", "    if (false) return teile.flatMap("]] },
  { satz: "html", ziel: ["H8 Liste ohne _id geht ganz"], ersetze: [[HTML, "    return wert.map((e, i) => (teile[i] === undefined ? kopie(e)", "    return wert.map((e, i) => (teile[i] === undefined ? {}"]] },
  { satz: "html", ziel: ["H8 zwei Adressen","H8 nur p1 und p3","H10 trocken: 2 Dokumente, 4 Adressen","H10 Lauf: 2 Dokumente, 4 Adressen, 0 Fehler","H10 Journal: nur Seiten p1 und p2","H10 Schluessel aus allen Quellen weg"], ersetze: [[HTML, "    if (src !== undefined) { aus.src = src; zaehler.zahl++ }\n", ""]] },
  { satz: "html", ziel: ["H8 kein name"], ersetze: [[HTML, "unten, unten, k)\n      if (t !== undefined) aus[k] = t\n", "unten, unten, k)\n      aus[k] = t === undefined ? v : t\n"]] },
  { satz: "html", ziel: ["H8 Schluessel weg"], ersetze: [[HTML, "    if (eindeutig) return teile.flatMap((t, i) => (t === undefined ? [] : [{ ...t, _id: ids[i] }]))", "    if (eindeutig) return teile.flatMap((t, i) => (t === undefined ? [] : [{ ...wert[i], _id: ids[i] }]))"]] },
  { satz: "html", ziel: ["H9 preUpdateJournalEntry und preCreateJournalEntry gesetzt","H9 preUpdateJournalEntryPage und preCreateJournalEntryPage gesetzt","H9 preUpdateActor und preCreateActor gesetzt","H9 preUpdateItem und preCreateItem gesetzt","H9 preUpdateChatMessage und preCreateChatMessage gesetzt","H9 preUpdateRollTable und preCreateRollTable gesetzt","H9 preUpdateCards und preCreateCards gesetzt"], ersetze: [[HTML, "    Hooks.on(`preCreate${art}`, (doc) => {", "    Hooks.on(`preCreateX${art}`, (doc) => {"]] },
  { satz: "html", ziel: ["H9 zweiter Einbau setzt keinen Haken doppelt"], ersetze: [[HTML, "  if (netzGesetzt) return\n", ""]] },
  { satz: "html", ziel: ["H9 Update Seite: Form (a)","H9 Update Chat: Form (a)"], ersetze: [[HTML, "      try { htmlTiefSchluesselfrei(aenderung) } catch", "      try { void aenderung } catch"]] },
  { satz: "html", ziel: ["H9 Update Bildseite src frei","H9 Update Journal: eingebettete Bildseite frei"], ersetze: [[HTML, "      try { seitenImUpdate(art, doc, aenderung) } catch", "      try { void seitenImUpdate } catch"]] },
  { satz: "html", ziel: ["H9 Update Bildseite src frei"], ersetze: [[HTML, "    const typ = aenderung.type ?? doc?.type\n", "    const typ = aenderung.type\n"]] },
  { satz: "html", ziel: ["H9 Update Journal: eingebettete Bildseite frei"], ersetze: [[HTML, "      const typ = seite.type ?? doc?.pages?.get?.(seite._id)?.type\n", "      const typ = seite.type\n"]] },
  { satz: "html", ziel: ["H9 Anlegen Journal: updateSource mit _id"], ersetze: [[HTML, "        if (aenderung) doc.updateSource(aenderung)\n", ""]] },
  { satz: "html", ziel: ["H10 trocken: nichts geschrieben"], ersetze: [[HTML, "        if (trocken) continue\n", ""]] },
  { satz: "html", ziel: ["H10 Lauf: 2 Dokumente, 4 Adressen, 0 Fehler","H10 trocken: 2 Dokumente, 4 Adressen"], ersetze: [[HTML, "        bericht.adressen += zahl + kinderZahl\n", "        bericht.adressen += zahl\n"]] },
  { satz: "html", ziel: ["H10 Journal: kein update am Eintrag selbst","H10 Actor: nur die Biografie"], ersetze: [[HTML, "        for (const feld of Object.values(eingebettet)) delete eigen[feld]\n", ""]] },
  { satz: "html", ziel: ["H10 Journal: nur Seiten p1 und p2","H10 Actor: Gegenstand eingebettet","H10 Schluessel aus allen Quellen weg"], ersetze: [[HTML, "        for (const [klasse, teile] of kinder) await doc.updateEmbeddedDocuments(klasse, teile)\n", ""]] },
  { satz: "html", ziel: ["H10 zweiter Lauf schreibt nichts"], ersetze: [[HTML, "        if (!aenderung && !kinder.length) continue\n", ""]] },
  { satz: "html", ziel: ["H10 als Spieler: nichts"], ersetze: [[HTML, "  if (!streamKey() || !globalThis.game?.user?.isGM) return bericht", "  if (!streamKey()) return bericht"]] },
  { satz: "html", ziel: ["H10 ein kaputtes Dokument haelt die anderen nicht auf"], ersetze: [[HTML, "      } catch (_) {\n        bericht.fehler++\n", "      } catch (_) {\n        break\n"]] },
  { satz: "weiche", ziel: ["und die Adresse im eingebetteten HTML auch, als Form (a) ohne Schluessel","und im ganzen Dokument steht kein Streamschluessel"], ersetze: [[INSTALL, "    return fremd ? mitTor : textSchluesselfrei(htmlSchluesselfrei(mitTor).html).text", "    return mitTor"]] },
  { satz: "weiche", ziel: ["ohne Schluessel bleibt im HTML die Toradresse wie bisher"], ersetze: [[SETTINGS, "export function schluesselfreiAdresse(url, { zone = false } = {}) {\n  if (!streamKey()) return url\n", "export function schluesselfreiAdresse(url, { zone = false } = {}) {\n"], [HTML, "  if (!streamKey() || !kandidat(html)) return { html, zahl: 0, heil: 0, andere: 0 }", "  if (!kandidat(html)) return { html, zahl: 0, heil: 0, andere: 0 }"]] },
  { satz: "weiche", ziel: ["ein Video im HTML: Form (m), kein Schluessel"], ersetze: [[HTML, "const IMG_RE = /<img\\b(?:", "const IMG_RE = /<(?:img|video)\\b(?:"]] },
  // stre-T-116: die Journalheilung schreibt Form (a), am Schluessel.
  { satz: "heilung", ziel: ["ohne Schluessel: kein Lauf"], ersetze: [[REPARATUR, "  if (!game.user?.isGM || !streamKey()) return bericht;", "  if (!game.user?.isGM) return bericht;"]] },
  { satz: "heilung", ziel: ["Massstab Toradresse: Seite in Form (a)","Massstab beneos:// aus page.src: Seite in Form (a)","Massstab aus data-beneos-src: Seite in Form (a)"], ersetze: [[REPARATUR, "      const endHtml = htmlSchluesselfrei(neu).html;", "      const endHtml = neu;"]] },
  { satz: "heilung", ziel: ["Massstab beneos:// aus page.src: Seite in Form (a)","Massstab aus data-beneos-src: Seite in Form (a)"], ersetze: [[REPARATUR, "\n    ?? adresse.match(/^(beneos:\\/\\/a\\/[^/]+\\/[^/]+\\/)/);", ";"]] },
  { satz: "heilung", ziel: ["Massstab aus data-beneos-src: Seite in Form (a)"], ersetze: [[REPARATUR, "[...html.matchAll(MASSSTAB_ATTR_RE), ...html.matchAll(DATA_SRC_RE)]", "[...html.matchAll(MASSSTAB_ATTR_RE)]"]] },
  { satz: "heilung", ziel: ["fremde Basis: nichts geschrieben, gezaehlt","W2 (Toradresse): doppeltes src bleibt lokal, gezaehlt, nicht abgelehnt","W2 (beneos://): doppeltes src bleibt lokal, gezaehlt, nicht abgelehnt"], ersetze: [[REPARATUR, "{ bericht.fremdeBasis++; return ganz; }", "{ return ganz; }"]] },
  { satz: "heilung", ziel: ["Massstab beneos:// aus page.src: Seite in Form (a)"], ersetze: [[REPARATUR, "        const tor = schluesselfrei ? leinwandAdresse(praefix + schluessel) : praefix + schluessel;", "        const tor = praefix + schluessel;"]] },
  { satz: "heilung", ziel: ["Massstab Toradresse: eine Adresse gezaehlt"], ersetze: [[REPARATUR, "      bericht.adressen += getroffen;\n", ""]] },
  { satz: "heilung", ziel: ["Massstab Toradresse: Seite in Form (a)"], ersetze: [[REPARATUR, "        return getauscht;\n", "        return ganz;\n"]] },
  { satz: "heilung", ziel: ["ohne Massstab: nichts geschrieben, benannt"], ersetze: [[REPARATUR, "    if (!praefix) { bericht.ohneMassstab.push(journal.name); continue; }", "    if (!praefix) { continue; }"]] },
  // stre-T-116: HTML-Netz, Bildertausch und Altseiten am Schluessel.
  { satz: "einbau", ziel: ["Modus aus mit Schluessel: ein Bild in Form (a) wird angefasst"], ersetze: [[EINSTIEG, "  installHtmlNetz()\n  installStreamBilder()\n  if (streamMode()) {\n", "  installHtmlNetz()\n  if (streamMode()) {\n    installStreamBilder()\n"]] },
  { satz: "einbau", ziel: ["Modus aus mit Schluessel: das HTML-Netz macht Form (a)"], ersetze: [[EINSTIEG, "  installHtmlNetz()\n  installStreamBilder()\n", "  installStreamBilder()\n"]] },
  { satz: "einbau", ziel: ["Modus aus mit Schluessel: ready stellt Altseiten auf Form (a) um, einmal"], ersetze: [[EINSTIEG, "  await schluesselLaeufe()\n  // Am Modus, nicht an streamEnabled()", "  // Am Modus, nicht an streamEnabled()"]] },
  { satz: "einbau", ziel: ["Modus aus mit Schluessel: ready stellt Altseiten auf Form (a) um, einmal"], ersetze: [[EINSTIEG, "  if (schluesselGelaufen || !game.user?.isGM", "  if (!game.user?.isGM"]] },
  { satz: "bilder", ziel: ["Modus aus mit Schluessel: Form (a) wird getauscht"], ersetze: [[BILDER, "  if (!wurzel || !streamKey()) return leer", "  if (!wurzel || !streamMode()) return leer"]] },
  { satz: "bilder", ziel: ["ohne Schluessel: Form (a) bleibt der Platzhalter, nichts abgerufen"], ersetze: [[BILDER, "  if (!wurzel || !streamKey()) return leer", "  if (!wurzel) return leer"]] },
  { satz: "bilder", ziel: ["Chat: nicht eingefuegt, Nachricht lebt: das Bild wird gesetzt"], ersetze: [[BILDER, "(!el.isConnected && !lebendeNachricht(fenster))", "!el.isConnected"]] },
  { satz: "bilder", ziel: ["Chat: Nachricht schon weg: nichts gesetzt, nichts gehalten"], ersetze: [[BILDER, " && !!globalThis.game?.messages?.has?.(halter.id)", ""]] },
  { satz: "bilder", ziel: ["genau zwoelf Haken","sechs davon render, sechs schliessen","die sechs render-Haken sind die gemessenen","renderChatMessageHTML hat seinen Schliesshaken","Chat: nicht eingefuegt, Nachricht lebt: das Bild wird gesetzt"], ersetze: [[BILDER, "  [\"renderChatMessageHTML\", \"deleteChatMessage\"],\n", ""]] },
  { satz: "bilder", ziel: ["Chat: deleteChatMessage laesst los","renderChatMessageHTML hat seinen Schliesshaken"], ersetze: [[BILDER, "  [\"renderChatMessageHTML\", \"deleteChatMessage\"],\n", "  [\"renderChatMessageHTML\", \"closeChatMessage\"],\n"]] },
  { satz: "bilder", ziel: ["Abruf scheitert: die Anzeige laedt die Toradresse direkt"], ersetze: [[BILDER, "        if (tor !== adresse) el.setAttribute(\"src\", tor)", ""]] },
  { satz: "bilder", ziel: ["Form (a): data-beneos-src bleibt am Element"], ersetze: [[BILDER, "      el.setAttribute(\"src\", blobAdresse)   // erst setzen", "      el.setAttribute(\"src\", blobAdresse); el.setAttribute(\"data-beneos-src\", \"\")   // erst setzen"]] },
  { satz: "bilder", ziel: ["Abruf scheitert: data-beneos-src bleibt"], ersetze: [[BILDER, "        if (tor !== adresse) el.setAttribute(\"src\", tor)", "        if (tor !== adresse) { el.setAttribute(\"src\", tor); el.setAttribute(\"data-beneos-src\", tor) }"]] },
  { satz: "bilder", ziel: ["renderChatMessageHTML faellt nicht unter den Riegel"], ersetze: [[BILDER, "const VERBOTEN = /Directory|Sidebar|FilePicker/i", "const VERBOTEN = /Directory|Sidebar|FilePicker|Chat/i"]] },
  // stre-T-116, Bau 6: das echte Bild im Editor nur in der Ansicht.
  { satz: "bilder", ziel: ["Editor: der Haken createProseMirrorEditor ist angemeldet","Editor: das Plugin traegt eine Ansicht fuer den Knoten image"], ersetze: [[BILDER, "  Hooks.on(\"createProseMirrorEditor\", (_uuid, plugins) => {", "  Hooks.on(\"createProseMirrorEditorX\", (_uuid, plugins) => {"]] },
  { satz: "bilder", ziel: ["Editor: ohne Schluessel kein Plugin"], ersetze: [[BILDER, "    if (!streamKey()) return\n    const Plugin", "    const Plugin"]] },
  { satz: "bilder", ziel: ["Editor: die Ansicht zeigt ein Blob"], ersetze: [[BILDER, "      dom.setAttribute(\"src\", blobAdresse)\n    }).catch", "    }).catch"]] },
  { satz: "bilder", ziel: ["Editor: der Knoten im Dokument bleibt unberuehrt"], ersetze: [[BILDER, "      dom.setAttribute(\"src\", blobAdresse)\n    }).catch", "      dom.setAttribute(\"src\", blobAdresse); node.attrs.src = blobAdresse\n    }).catch"]] },
  { satz: "bilder", ziel: ["Editor: Alt-Text und data-beneos-src stehen in der Ansicht","Editor: die Ansicht zeigt ein Blob"], ersetze: [[BILDER, "node.type.spec.toDOM(node))", "[\"img\", { src: node.attrs.src }])"]] },
  { satz: "bilder", ziel: ["Editor: eine Attributaenderung der Ansicht wird nicht ins Dokument gelesen"], ersetze: [[BILDER, "    ignoreMutation: (m) => m?.type === \"attributes\",", "    ignoreMutation: () => false,"]] },
  { satz: "bilder", ziel: ["Editor: eine Auswahl wird weiter gelesen"], ersetze: [[BILDER, "    ignoreMutation: (m) => m?.type === \"attributes\",", "    ignoreMutation: () => true,"]] },
  { satz: "bilder", ziel: ["Editor: gehalten, solange die Ansicht lebt"], ersetze: [[BILDER, "      eintrag.halter.add(halter)\n      gehalten = true", "      gehalten = true"]] },
  { satz: "bilder", ziel: ["Editor: destroy laesst los"], ersetze: [[BILDER, "      if (gehalten) loslassen(halter, [adresse])\n", ""]] },
  // stre-T-116, Kalt-Review-Behebung: Fragment, Tag-Zerlegung, Entitaeten, Listen, Arten.
  { satz: "html", ziel: ["H11 formAAdresse liest das Fragment","H11 Bilddialog: data-beneos-src kommt zurueck","H11 Bilddialog: als Heilung gezaehlt","H11 Bild im Link: data-beneos-src kommt zurueck"], ersetze: [[HTML, "    return rest.startsWith(\"#beneos://\") ? rest.slice(1) : null", "    return null"]] },
  { satz: "html", ziel: ["H11 formAAdresse: fremdes Fragment ist nicht Form (a)","H11 Platzhalter mit fremdem Fragment bleibt bytegleich"], ersetze: [[HTML, "    return rest.startsWith(\"#beneos://\") ? rest.slice(1) : null", "    return rest.startsWith(\"#\") ? rest.slice(1) : null"]] },
  { satz: "html", ziel: ["H11 formAAdresse: data-beneos-src geht vor","H11 Platzhalter ohne Fragment bekommt es"], ersetze: [[HTML, "    if (d) return d\n    const rest", "    const rest"]] },
  { satz: "html", ziel: ["H11 formAAdresse: blob und fehlendes src mit Attribut","H11 kopiertes Bild mit blob-src: Platzhalter zurueck","H11 src verworfen: Platzhalter kommt dazu"], ersetze: [[HTML, "  if (!s || s.startsWith(\"blob:\")) return d\n", ""]] },
  { satz: "html", ziel: ["H11 formAAdresse: fremdes src ist nicht Form (a)","H11 fremdes src neben data-beneos-src bleibt bytegleich"], ersetze: [[HTML, "  if (s.startsWith(PLATZHALTER_BILD)) {", "  if (s) {"]] },
  { satz: "html", ziel: ["H11 formAAdresse: ein data-beneos-src ohne beneos:// zaehlt nicht"], ersetze: [[HTML, "const d = typeof daten === \"string\" && daten.startsWith(\"beneos://\") ? daten : null", "const d = typeof daten === \"string\" ? daten : null"]] },
  { satz: "html", ziel: ["H1 src ist der Platzhalter mit der freien Adresse als Fragment","H2 einfache Anfuehrung bleibt einfach","H3 Form (a) bleibt bytegleich","H11 platzhalterMit baut das src der Form (a)","H11 Bilddialog: data-beneos-src kommt zurueck","H11 kopiertes Bild mit blob-src: Platzhalter zurueck","H11 src verworfen: Platzhalter kommt dazu","H11 Platzhalter ohne Fragment bekommt es","H12 '>' in einem Attribut davor: gewandelt","H12 src ohne Anfuehrung: gewandelt","H12 data-src davor: src gewandelt, data-src frei"], ersetze: [[HTML, "  return `${PLATZHALTER_BILD}#${frei}`", "  return PLATZHALTER_BILD"]] },
  { satz: "html", ziel: ["H12 '>' in einem Attribut davor: gewandelt"], ersetze: [[HTML, "const IMG_RE = /<img\\b(?:[^>\"']|\"[^\"]*\"|'[^']*')*>/gi", "const IMG_RE = /<img\\b[^>]*>/gi"]] },
  { satz: "html", ziel: ["H12 src ohne Anfuehrung: gewandelt"], ersetze: [[HTML, "|'([^']*)'|([^\\s\"'=<>`]+)))?/g", "|'([^']*)'))?/g"]] },
  { satz: "html", ziel: ["H12 Apostroph im Pfad: gewandelt"], ersetze: [[HTML, "(?:\"([^\"]*)\"|'", "(?:\"([^\"']*)\"|'"]] },
  { satz: "html", ziel: ["H12 Grossschreibung: gewandelt"], ersetze: [[HTML, "      name: m[1].toLowerCase(),", "      name: m[1],"]] },
  { satz: "html", ziel: ["H9 preUpdateTableResult und preCreateTableResult gesetzt","H9 preUpdateCard und preCreateCard gesetzt","H9 preUpdateActiveEffect und preCreateActiveEffect gesetzt"], ersetze: [[HTML, "  for (const art of HTML_ARTEN) {\n    Hooks.on(`preUpdate", "  for (const art of HTML_ARTEN.filter((a) => ![\"TableResult\", \"Card\", \"ActiveEffect\"].includes(a))) {\n    Hooks.on(`preUpdate"]] },
  { satz: "html", ziel: ["H12 Grossschreibung: gewandelt"], ersetze: [[HTML, "!/src/i.test(text)", "!text.includes(\"src\")"]] },
  { satz: "html", ziel: ["H13 und im Wert wieder als Entitaet","H13 &#39; im doppelt gefassten src: gewandelt"], ersetze: [[HTML, "  if (!s.includes(\"&\")) return s\n", "  return s\n"]] },
  { satz: "html", ziel: ["H13 und im Wert wieder als Entitaet"], ersetze: [[HTML, "parseInt(hex, 16)", "Number(hex)"]] },
  { satz: "html", ziel: ["H13 und im Wert wieder als Entitaet"], ersetze: [[HTML, "w.replace(/'/g, \"&#39;\")", "w"]] },
  { satz: "html", ziel: ["H12 srcset mit Toradresse faellt weg","H14 srcset direkt hinter <img ohne src: Tag heil, Schluessel weg"], ersetze: [[HTML,"      if (!srcsetMitTor(g.wert)) continue\n","      continue\n"]] },
  { satz: "html", ziel: ["H12 fremdes srcset bleibt"], ersetze: [[HTML,"  return (String(wert ?? \"\").match(TOR_IM_TEXT) ?? []).some((a) => wandle(a) !== a)","  return true"]] },
  { satz: "html", ziel: ["H12 data-src davor: src gewandelt, data-src frei","H12 data-src mit Schluessel neben fremdem src: nur data-src frei"], ersetze: [[HTML, "    if (f !== a.wert) weitere.push([a.anfang, a.ende, attributText(a.name, f, a.anfuehrung || '\"')])\n", ""]] },
  { satz: "html", ziel: ["H12 data-src davor: src gewandelt, data-src frei"], ersetze: [[HTML, "  const src = ganzerWert(tag, attr.find((a) => a.name === \"src\"))\n  const daten", "  const src = ganzerWert(tag, attr.find((a) => a.name.endsWith(\"src\") && a.name !== \"data-beneos-src\"))\n  const daten"]] },
  { satz: "html", ziel: ["H11 Bilddialog: als Heilung gezaehlt"], ersetze: [[HTML, "heil: geheilt ? 1 : 0 }", "heil: 0 }"]] },
  { satz: "html", ziel: ["H3 Form (a) bleibt bytegleich","H10 zweiter Lauf schreibt nichts","H10 als Spieler: nichts","H10 ohne Schluessel: nichts","H10 ein kaputtes Dokument haelt die anderen nicht auf"], ersetze: [[HTML, "    const schonFormA = !!frei && src?.wert === platzhalterMit(frei) && daten?.wert === frei\n", "    const schonFormA = false\n"]] },
  { satz: "html", ziel: ["H3 dahinter: genau ein data-beneos-src, nachgezogen"], ersetze: [[HTML, "  if (daten) tausch.push([daten.anfang, daten.ende, datenText])\n", ""]] },
  { satz: "html", ziel: ["H3 davor: genau ein data-beneos-src","H3 dahinter: genau ein data-beneos-src, nachgezogen","H11 kopiertes Bild mit blob-src: Platzhalter zurueck","H11 Platzhalter ohne Fragment bekommt es"], ersetze: [[HTML, "daten ? srcText : `${srcText} ${datenText}`", "`${srcText} ${datenText}`"]] },
  { satz: "html", ziel: ["H11 src verworfen: Platzhalter kommt dazu"], ersetze: [[HTML, "  else tausch.push([4, 4, ` ${srcText}`])\n", ""]] },
  { satz: "html", ziel: ["H3 dahinter: genau ein data-beneos-src, nachgezogen","H11 kopiertes Bild mit blob-src: Platzhalter zurueck","H11 src verworfen: Platzhalter kommt dazu","H11 Platzhalter ohne Fragment bekommt es","H12 srcset mit Toradresse faellt weg"], ersetze: [[HTML, "[...tausch].sort((a, b) => b[0] - a[0] || b[1] - a[1])", "[...tausch].sort((a, b) => a[0] - b[0] || b[1] - a[1])"]] },
  { satz: "html", ziel: ["H2 einfache Anfuehrung bleibt einfach","H13 und im Wert wieder als Entitaet"], ersetze: [[HTML, "  const anfuehrung = src?.anfuehrung || daten?.anfuehrung || '\"'", "  const anfuehrung = '\"'"]] },
  { satz: "html", ziel: ["H11 Bilddialog: data-beneos-src kommt zurueck","H11 Bilddialog: als Heilung gezaehlt","H11 Bild im Link: data-beneos-src kommt zurueck","H11 kopiertes Bild mit blob-src: Platzhalter zurueck","H11 src verworfen: Platzhalter kommt dazu","H11 Platzhalter ohne Fragment bekommt es"], ersetze: [[HTML, "text.includes(\"data-beneos-src\") || text.includes(PLATZHALTER_BILD) || ", ""]] },
  { satz: "html", ziel: ["H11 ohne Schluessel keine Heilung"], ersetze: [[HTML, "  if (!streamKey() || !kandidat(html)) return { html, zahl: 0, heil: 0, andere: 0 }", "  if (!kandidat(html)) return { html, zahl: 0, heil: 0, andere: 0 }"]] },
  { satz: "html", ziel: ["H1 width, height, alt, class bleiben","H2 einfache Anfuehrung bleibt einfach","H11 Bilddialog: data-beneos-src kommt zurueck","H11 src verworfen: Platzhalter kommt dazu","H12 '>' in einem Attribut davor: gewandelt","H12 src ohne Anfuehrung: gewandelt","H12 fremdes srcset bleibt","H12 data-src davor: src gewandelt, data-src frei","H13 und im Wert wieder als Entitaet","H13 Entitaet in einem anderen Attribut bleibt"], ersetze: [[HTML, "  return { tag: ersetze(tag, tausch), zahl: 1, heil: geheilt ? 1 : 0 }", "  return { tag: `<img src=\"${platzhalterMit(frei)}\" data-beneos-src=\"${frei}\">`, zahl: 1, heil: geheilt ? 1 : 0 }"]] },
  { satz: "html", ziel: ["H1 Text davor bleibt","H1 fremder Host bytegleich","H11 Bilddialog: data-beneos-src kommt zurueck","H12 '>' in einem Attribut davor: gewandelt"], ersetze: [[HTML, "  const neu = html.replace(IMG_RE, (tag) => {", "  const neu = html.replace(/[\\s\\S]*?(<img\\b[^>]*>)/g, (_g, tag) => {"]] },
  { satz: "html", ziel: ["H4 video bytegleich"], ersetze: [[HTML, "const IMG_RE = /<img\\b(?:", "const IMG_RE = /<(?:img|video)\\b(?:"]] },
  { satz: "html", ziel: ["H4 video gezaehlt"], ersetze: [[HTML, "    if (src && schluesselfreiAdresse(src.wert) !== src.wert) andere++\n", ""]] },
  { satz: "html", ziel: ["H8 Liste mit _id unter system geht ganz","H8 eingebettet bleibt Teil, darunter geht ganz","H8 Liste ohne _id am Dokument: darunter geht ganz"], ersetze: [[HTML, "const eindeutig = dokument && ids.length", "const eindeutig = ids.length"]] },
  { satz: "html", ziel: ["H8 Liste ohne _id am Dokument: darunter geht ganz"], ersetze: [[HTML, "differenz(e, zaehler, tiefe + 1, eindeutig, dokument, schluessel)", "differenz(e, zaehler, tiefe + 1, dokument, dokument, schluessel)"]] },
  { satz: "html", ziel: ["H8 Liste mit _id unter system geht ganz","H8 eingebettet bleibt Teil, darunter geht ganz","H8 type und src unter system sind keine Seite"], ersetze: [[HTML, "      const unten = dokument && Array.isArray(v)\n", "      const unten = dokument\n"]] },
  { satz: "html", ziel: ["H8 type und src unter system sind keine Seite"], ersetze: [[HTML, "    if (seite) {\n      const src = seitenSrc", "    if (true) {\n      const src = seitenSrc"]] },
  { satz: "html", ziel: ["H8 Quelle unberuehrt","H8 zwei Adressen","H8 nur p1 und p3","H8 Liste ohne _id geht ganz","H8 Liste mit _id unter system geht ganz","H8 eingebettet bleibt Teil, darunter geht ganz","H8 Liste ohne _id am Dokument: darunter geht ganz","H9 Anlegen Journal: updateSource mit _id","H10 trocken: 2 Dokumente, 4 Adressen","H10 Lauf: 2 Dokumente, 4 Adressen, 0 Fehler","H10 Journal: nur Seiten p1 und p2","H10 Actor: nur die Biografie","H10 Actor: Gegenstand eingebettet","H10 Schluessel aus allen Quellen weg","H10 ein kaputtes Dokument haelt die anderen nicht auf"], ersetze: [[HTML, "  const d = differenz(quelle, zaehler, 0, true)\n", "  htmlTiefSchluesselfrei(quelle)\n  const d = differenz(quelle, zaehler, 0, true)\n"]] },
  { satz: "html", ziel: ["H9 TableResult, Card und ActiveEffect im Netz (Kalt-Review W4)"], ersetze: [[HTML, "  \"TableResult\", \"Cards\", \"Card\", \"ActiveEffect\"])", "  \"Cards\"])"]] },
  { satz: "html", ziel: ["H12 srcset mit Toradresse faellt weg"], ersetze: [[HTML, "    if (a.name === \"srcset\") {", "    if (a.name === \"srcsetX\") {"]] },
  // stre-T-116, Kalt-Review-Behebung: Fragment, kopierte Bilder, Bildseite bei Modus aus, Heilung.
  { satz: "bilder", ziel: ["Fragment ohne data-beneos-src: das Bild wird getauscht","Fragment ohne data-beneos-src: abgerufen wird die Toradresse von heute","fremdes src neben data-beneos-src bleibt"], ersetze: [[BILDER, "    const formA = formAAdresse(src, daten)", "    const formA = daten"]] },
  { satz: "bilder", ziel: ["Form (a) wird eine Blob-Adresse","Form (a): abgerufen wird die Toradresse von heute","Form (a): ein zweiter Render haelt das Bild und holt nichts","Modus aus mit Schluessel: Form (a) wird getauscht","Chat: nicht eingefuegt, Nachricht lebt: das Bild wird gesetzt","Abruf scheitert: die Anzeige laedt die Toradresse direkt","Fragment ohne data-beneos-src: das Bild wird getauscht","Fragment ohne data-beneos-src: abgerufen wird die Toradresse von heute","kopiertes Bild ohne src: getauscht","kopiertes Bild mit fremdem blob: getauscht"], ersetze: [[BILDER, "    const formA = formAAdresse(src, daten)", "    const formA = null"]] },
  { satz: "bilder", ziel: ["Form (a): ein zweiter Render haelt das Bild und holt nichts"], ersetze: [[BILDER, "      if (adresse) { if (lebt(el)) schonGesetzt.add(adresse); continue }", "      if (adresse) { continue }"]] },
  { satz: "bilder", ziel: ["kopiertes Bild mit fremdem blob: getauscht"], ersetze: [[BILDER, "      if (!daten) continue\n", "      continue\n"]] },
  { satz: "bilder", ziel: ["kopiertes Bild ohne src: getauscht"], ersetze: [[BILDER, "    if (!formA && (typeof src !== \"string\" || !src)) continue", "    if (typeof src !== \"string\" || !src) continue"]] },
  { satz: "bilder", ziel: ["Modus aus mit Schluessel: die Platzhalterform wird getauscht","Modus aus: eine Bildseite mit beneos:// wird getauscht","Modus aus: scheitert der Abruf einer Bildseite, laedt die Toradresse direkt"], ersetze: [[BILDER, "    if (nurFormA && !formA && !istPlatzhalter(src)) continue", "    if (nurFormA && !formA) continue"]] },
  { satz: "bilder", ziel: ["Modus aus mit Schluessel: die Toradresse bleibt","Modus aus mit Schluessel: die alte Toradresse bleibt wie vorher"], ersetze: [[BILDER, "  const nurFormA = !streamMode()", "  const nurFormA = false"]] },
  { satz: "bilder", ziel: ["ohne Schluessel bleibt auch die Platzhalterform","und es wird nichts abgerufen","ohne Schluessel: Form (a) bleibt der Platzhalter, nichts abgerufen","Chat: deleteChatMessage laesst los","Chat: Nachricht schon weg: nichts gesetzt, nichts gehalten","Fragment ohne data-beneos-src: abgerufen wird die Toradresse von heute","Editor: gehalten, solange die Ansicht lebt","Editor: destroy laesst los"], ersetze: [[BILDER, "  if (!wurzel || !streamKey()) return leer", "  if (!wurzel) return leer"]] },
  { satz: "bilder", ziel: ["Editor: nach dem Bilddialog zeigt die Ansicht ein Blob aus dem Fragment"], ersetze: [[BILDER, "  const adresse = formAAdresse(dom?.getAttribute?.(\"src\"), dom?.getAttribute?.(\"data-beneos-src\"))", "  const adresse = dom?.getAttribute?.(\"data-beneos-src\")"]] },
  { satz: "bilder", ziel: ["Editor: ein Bild ohne data-beneos-src bleibt, wie es ist"], ersetze: [[BILDER, "  const adresse = formAAdresse(dom?.getAttribute?.(\"src\"), dom?.getAttribute?.(\"data-beneos-src\"))", "  const adresse = formAAdresse(dom?.getAttribute?.(\"src\"), dom?.getAttribute?.(\"data-beneos-src\")) || \"beneos://a/beneos_bm_0042/4k/map_assets/handout.webp\""]] },
  { satz: "bilder", ziel: ["Modus aus: scheitert der Abruf einer Bildseite, laedt die Toradresse direkt"], ersetze: [[BILDER, "formA: !!formA || istPlatzhalter(quelle) })", "formA: !!formA })"]] },
  { satz: "bilder", ziel: ["ohne Schluessel bleibt die Toradresse","ohne Schluessel bleibt auch die Platzhalterform","und es wird nichts abgerufen","Modus aus mit Schluessel: die Toradresse bleibt","Modus aus mit Schluessel: die alte Toradresse bleibt wie vorher","ohne Schluessel: Form (a) bleibt der Platzhalter, nichts abgerufen","Chat: deleteChatMessage laesst los","Chat: Nachricht schon weg: nichts gesetzt, nichts gehalten","Fragment ohne data-beneos-src: abgerufen wird die Toradresse von heute","Editor: gehalten, solange die Ansicht lebt","Editor: destroy laesst los"], ersetze: [[BILDER, "  if (!wurzel || !streamKey()) return leer", "  if (!wurzel) return leer"], [BILDER, "  const nurFormA = !streamMode()", "  const nurFormA = false"]] },
  { satz: "heilung", ziel: ["Massstab aus dem Fragment des Platzhalters: Seite in Form (a)"], ersetze: [[REPARATUR, "praefix = _gatePraefix(treffer[2]) ?? _gatePraefix(formAAdresse(treffer[2], null));", "praefix = _gatePraefix(treffer[2]);"]] },
  { satz: "heilung", ziel: ["Massstab beneos://: ein Video bleibt lokal, ungezaehlt, das Bild wird Form (a)","Massstab Toradresse: ein Video bleibt lokal, ungezaehlt, das Bild wird Form (a)","Massstab Toradresse: audio und source bleiben lokal, ungezaehlt, das Bild wird Form (a)"], ersetze: [[REPARATUR, "        if (!/^<img\\b/i.test(ganz)) return ganz;\n", ""]] },
  { satz: "heilung", ziel: ["T153: fruehere Basis der Zone: nichts geschrieben, gezaehlt","W2 (Toradresse): doppeltes src bleibt lokal, gezaehlt, nicht abgelehnt","W2 (beneos://): doppeltes src bleibt lokal, gezaehlt, nicht abgelehnt","fremde Basis: nichts geschrieben, gezaehlt","Endkontrolle /a/: das Tag bleibt lokal, gezaehlt","Endkontrolle /c/: das Tag bleibt lokal, gezaehlt","Endkontrolle /s/: das Tag bleibt lokal, gezaehlt"], ersetze: [[REPARATUR, "        if (schluesselfreiAdresse(tor) === tor || schluesselStellen(htmlSchluesselfrei(`${getauscht}>`).html)) { bericht.fremdeBasis++; return ganz; }\n", ""]] },
  { satz: "heilung", ziel: ["W2 (Toradresse): doppeltes src bleibt lokal, gezaehlt, nicht abgelehnt","W2 (beneos://): doppeltes src bleibt lokal, gezaehlt, nicht abgelehnt","fremde Basis: nichts geschrieben, gezaehlt","ueber den ganzen Satz: nicht mehr Schluesselstellen als vorher"], ersetze: [[REPARATUR, "        if (schluesselfreiAdresse(tor) === tor || schluesselStellen(htmlSchluesselfrei(`${getauscht}>`).html)) { bericht.fremdeBasis++; return ganz; }\n", ""], [REPARATUR, "      if (!gueltig || nachher > vorher) {", "      if (!gueltig) {"],[HTML,"    if (mitSchluessel(neuSrc) || mitSchluessel(daten)) return false\n",""],[HTML,"      if (neuSrc !== altSrc && neuSrc !== maskeVon(altSrc)) return false\n",""]] },
  { satz: "heilung", ziel: ["Y: gleicher Wert vor dem src: nicht geschrieben, abgelehnt"], ersetze: [[REPARATUR, "      if (!gueltig || nachher > vorher) {", "      if (nachher > vorher) {"]] },
  // stre-T-131: Vorfilter ohne Ruecksicht auf Gross- und Kleinschreibung, und das echte `src` statt dem in `data-src`.
  { satz: "heilung", ziel: ["T131-A: IMG SRC gross: das Bild wird Form (a), ohne Schluessel"], ersetze: [[REPARATUR, "const HAT_SRC_RE = /src\\s*=/i;", "const HAT_SRC_RE = /src\\s*=/;"]] },
  { satz: "heilung", ziel: ["T131-B: data-src mit Toradresse hinter dem lokalen src: src wird Form (a), kein Schluessel","H: data-src hinter dem lokalen src: src wird Form (a), data-src bleibt lokal"], ersetze: [[REPARATUR, "[^>]*(?<![\\w-])src\\s*=", "[^>]*\\bsrc\\s*="]] },
  { satz: "heilung", ziel: ["xsrc hinter dem lokalen src: src wird Form (a), xsrc bleibt"], ersetze: [[REPARATUR, "[^>]*(?<![\\w-])src\\s*=", "[^>]*(?<!-)src\\s*="]] },
  { satz: "heilung", ziel: ["M2: Massstab nur in data-src: das Bild wird Form (a), kein Schluessel"], ersetze: [[REPARATUR, "[...html.matchAll(MASSSTAB_ATTR_RE), ...html.matchAll(DATA_SRC_RE)]", "[...html.matchAll(HTML_SRC_RE), ...html.matchAll(DATA_SRC_RE)]"]] },
  { satz: "heilung", ziel: ["W2: alter Schluessel nur in data-src: die Wurzel wird gefunden","W5: alter Schluessel nur im srcset: die Wurzel wird gefunden"], ersetze: [[REPARATUR, "for (const treffer of html.matchAll(/https?:\\/\\/[^\\s\"'<>]+/gi)) merke(treffer[0]);", "for (const treffer of html.matchAll(HTML_SRC_RE)) merke(treffer[2]);"]] },
  { satz: "heilung", ziel: ["T131-A Gegenwert: IMG SRC gross mit fremder lokaler Adresse: nichts geschrieben"], ersetze: [[REPARATUR, "if (_manifestSchluessel(stripLeadSlashLocal(treffer[2]))) { offen = true; break; }", "{ offen = true; break; }"], [REPARATUR, "const schluessel = _manifestSchluessel(stripLeadSlashLocal(src));", "const schluessel = _manifestSchluessel(stripLeadSlashLocal(src)) ?? stripLeadSlashLocal(src);"]] },
  { satz: "heilung", ziel: ["J: ein getauschtes Bild bleibt, das andere wird Form (a), nicht abgelehnt"], ersetze: [[REPARATUR, "endHtml, { nurGeaenderte: true });", "endHtml, {});"]] },
  { satz: "heilung", ziel: ["J: ein getauschtes Bild bleibt, das andere wird Form (a), nicht abgelehnt"], ersetze: [[HTML, "    if (nurGeaenderte && altTags[i] === tag) continue\n", ""]] },
  { satz: "heilung", ziel: ["G: srcset faellt weg, das Bild wird Form (a), nicht abgelehnt"], ersetze: [[REPARATUR, "nurBildadressenGetauscht(htmlSchluesselfrei(html).html, endHtml", "nurBildadressenGetauscht(html, endHtml"]] },
  { satz: "heilung", ziel: ["M: Video mit Toradresse bleibt, nicht mehr Schluesselstellen als vorher","P: frueherer Host bleibt, nicht mehr Schluesselstellen als vorher"], ersetze: [[REPARATUR, "      if (!gueltig || nachher > vorher) {", "      if (!gueltig || nachher > 0) {"]] },
  { satz: "heilung", ziel: ["kein Schluessel im Geschriebenen","Massstab Toradresse: Seite in Form (a)"], ersetze: [[REPARATUR, "      const endHtml = htmlSchluesselfrei(neu).html;", "      const endHtml = neu;"], [REPARATUR, "      if (!gueltig || nachher > vorher) {", "      if (!gueltig) {"],[HTML,"    if (mitSchluessel(neuSrc) || mitSchluessel(daten)) return false\n",""],[HTML,"      if (neuSrc !== altSrc && neuSrc !== maskeVon(altSrc)) return false\n",""]] },
  { satz: "heilung", ziel: ["keine Warnung nennt einen Schluessel"], ersetze: [[REPARATUR, "        console.warn(`Beneos Stream | Journalheilung: eine Seite", "        console.warn(praefix + `Beneos Stream | Journalheilung: eine Seite"]] },
  { satz: "heilung", ziel: ["K: Basis HTTPS://Gate.Beneos.Stream: das Bild wird Form (a), ohne Schluessel","V: Basis https://Gate.Beneos.Stream: das Bild wird Form (a), ohne Schluessel","X: Massstab mit grossgeschriebenem Host: das Bild wird Form (a)","kandidat: grossgeschriebener Torhost wird Form (a), fremder Host bleibt"], ersetze: [[HTML, "\"\\\\$&\"), \"i\") : null", "\"\\\\$&\")) : null"], [HTML, "const ZONE_WOERTLICH = new RegExp(GATE_ZONE.replace(/\\./g, \"\\\\.\"), \"i\")", "const ZONE_WOERTLICH = new RegExp(GATE_ZONE.replace(/\\./g, \"\\\\.\"))"]] },
  { satz: "heilung", ziel: ["nurBildadressenGetauscht: Host klein und gross gleich abgelehnt"], ersetze: [[HTML, "(host && daten.toLowerCase().includes(host))", "(host && daten.includes(host))"]] },
  // --------------------------------------------------------- hakenfehler
  // stre-T-113 Stellen 2 und 3. Je Stelle: Fang entfernt, Warnung ohne den
  // Fehler, doppelte Warnung, Warnung auch im heilen Lauf, Ablehnung im heilen
  // Lauf, Behandler an einem anderen Haken. Beim Abspielen dazu der Filter
  // fuer die Nutzergeste (fehlt / faengt alles) und der synchrone Wurf.
  { satz: "hakenfehler", ziel: ["ready: ein Wurf wird keine unbehandelte Ablehnung","ready: der Wurf wird genau einmal gemeldet","ready: die Warnung nennt den Fehler"], ersetze: [[EINSTIEG, "  weltstartStream().catch((e) => console.warn(\"Beneos Stream | Weltstart abgebrochen:\", e))", "  weltstartStream()"]] },
  { satz: "hakenfehler", ziel: ["ready: die Warnung nennt den Fehler"], ersetze: [[EINSTIEG, "console.warn(\"Beneos Stream | Weltstart abgebrochen:\", e)", "console.warn(\"Beneos Stream | Weltstart abgebrochen:\")"]] },
  { satz: "hakenfehler", ziel: ["ready: der Wurf wird genau einmal gemeldet"], ersetze: [[EINSTIEG, "console.warn(\"Beneos Stream | Weltstart abgebrochen:\", e)", "(console.warn(\"Beneos Stream | Weltstart abgebrochen:\", e), console.warn(\"Beneos Stream | Weltstart abgebrochen:\", e))"]] },
  { satz: "hakenfehler", ziel: ["ready, ohne Schluessel: keine Warnung"], ersetze: [[EINSTIEG, "  weltstartStream().catch(", "  weltstartStream().then(() => console.warn(\"Beneos Stream | Weltstart abgebrochen:\", null)).catch("]] },
  { satz: "hakenfehler", ziel: ["ready, ohne Schluessel: keine unbehandelte Ablehnung"], ersetze: [[EINSTIEG, "  weltstartStream().catch((e) => console.warn(\"Beneos Stream | Weltstart abgebrochen:\", e))", "  weltstartStream().catch((e) => console.warn(\"Beneos Stream | Weltstart abgebrochen:\", e)).then(() => Promise.reject(new Error(\"Sabotage\")))"]] },
  { satz: "hakenfehler", ziel: ["der ready-Behandler ist angemeldet"], ersetze: [[EINSTIEG, "Hooks.once(\"ready\", () => {", "Hooks.once(\"setup\", () => {"]] },
  { satz: "hakenfehler", ziel: ["canvasReady: ein Wurf wird keine unbehandelte Ablehnung","canvasReady: der Wurf wird genau einmal gemeldet","canvasReady: die Warnung nennt den Fehler"], ersetze: [[CANVAS, "    fillInVideos().catch((e) => console.warn(\"Beneos Stream | Videos nachladen abgebrochen:\", e))", "    fillInVideos()"]] },
  { satz: "hakenfehler", ziel: ["canvasReady: die Warnung nennt den Fehler"], ersetze: [[CANVAS, "console.warn(\"Beneos Stream | Videos nachladen abgebrochen:\", e)", "console.warn(\"Beneos Stream | Videos nachladen abgebrochen:\")"]] },
  { satz: "hakenfehler", ziel: ["canvasReady: der Wurf wird genau einmal gemeldet"], ersetze: [[CANVAS, "console.warn(\"Beneos Stream | Videos nachladen abgebrochen:\", e)", "(console.warn(\"Beneos Stream | Videos nachladen abgebrochen:\", e), console.warn(\"Beneos Stream | Videos nachladen abgebrochen:\", e))"]] },
  { satz: "hakenfehler", ziel: ["canvasReady, Szene ohne Videos: keine Warnung"], ersetze: [[CANVAS, "    fillInVideos().catch(", "    fillInVideos().then(() => console.warn(\"Beneos Stream | Videos nachladen abgebrochen:\", null)).catch("]] },
  { satz: "hakenfehler", ziel: ["canvasReady, Szene ohne Videos: keine unbehandelte Ablehnung"], ersetze: [[CANVAS, "    fillInVideos().catch((e) => console.warn(\"Beneos Stream | Videos nachladen abgebrochen:\", e))", "    fillInVideos().catch((e) => console.warn(\"Beneos Stream | Videos nachladen abgebrochen:\", e)).then(() => Promise.reject(new Error(\"Sabotage\")))"]] },
  { satz: "hakenfehler", ziel: ["der canvasReady-Behandler ist angemeldet"], ersetze: [[CANVAS, "  Hooks.on(\"canvasReady\", () => {", "  Hooks.on(\"canvasInit\", () => {"]] },
  { satz: "hakenfehler", ziel: ["die Naht fuehreAbspielwunschAus ist exportiert"], ersetze: [[CANVAS, "export function fuehreAbspielwunschAus", "function fuehreAbspielwunschAus"]] },
  { satz: "hakenfehler", ziel: ["Abspielen: eine Ablehnung wird keine unbehandelte Ablehnung","Abspielen: die Ablehnung wird genau einmal gemeldet","Abspielen: die Warnung nennt den Fehler","Abspielen ohne Nutzergeste: keine unbehandelte Ablehnung","Abspielen: ein synchroner Wurf entkommt nicht","Abspielen: ein synchroner Wurf wird gemeldet"], ersetze: [[CANVAS, "  })).catch((e) => {\n    if (e?.name === \"NotAllowedError\") return\n    console.warn(\"Beneos Stream | Abspielen abgebrochen:\", e)\n  })\n", "  }))\n"]] },
  { satz: "hakenfehler", ziel: ["Abspielen: ein synchroner Wurf entkommt nicht","Abspielen: ein synchroner Wurf wird gemeldet"], ersetze: [[CANVAS, "Promise.resolve().then(() => game.video?.play?.(el, {", "Promise.resolve(game.video?.play?.(el, {"]] },
  { satz: "hakenfehler", ziel: ["Abspielen ohne Nutzergeste: still, keine Warnung"], ersetze: [[CANVAS, "    if (e?.name === \"NotAllowedError\") return\n", ""]] },
  { satz: "hakenfehler", ziel: ["Abspielen: die Ablehnung wird genau einmal gemeldet","Abspielen: die Warnung nennt den Fehler"], ersetze: [[CANVAS, "if (e?.name === \"NotAllowedError\") return", "if (e) return"]] },
  { satz: "hakenfehler", ziel: ["Abspielen: die Warnung nennt den Fehler","Abspielen: ein synchroner Wurf wird gemeldet"], ersetze: [[CANVAS, "console.warn(\"Beneos Stream | Abspielen abgebrochen:\", e)", "console.warn(\"Beneos Stream | Abspielen abgebrochen:\")"]] },
  { satz: "hakenfehler", ziel: ["Abspielen: die Ablehnung wird genau einmal gemeldet"], ersetze: [[CANVAS, "console.warn(\"Beneos Stream | Abspielen abgebrochen:\", e)", "(console.warn(\"Beneos Stream | Abspielen abgebrochen:\", e), console.warn(\"Beneos Stream | Abspielen abgebrochen:\", e))"]] },
  { satz: "hakenfehler", ziel: ["Abspielen intakt: play wird mit dem Element gerufen"], ersetze: [[CANVAS, "game.video?.play?.(el, {", "game.video?.play?.(null, {"]] },
  // Nach dem Kalt-Review: das Fehlerobjekt selbst statt nur seines Textes, und
  // der Ruf an game.video als Methode mit den Optionen des Dokuments.
  { satz: "hakenfehler", ziel: ["ready: die Warnung traegt das Fehlerobjekt"], ersetze: [[EINSTIEG, "console.warn(\"Beneos Stream | Weltstart abgebrochen:\", e)", "console.warn(\"Beneos Stream | Weltstart abgebrochen:\", String(e?.message || e))"]] },
  { satz: "hakenfehler", ziel: ["canvasReady: die Warnung traegt das Fehlerobjekt"], ersetze: [[CANVAS, "console.warn(\"Beneos Stream | Videos nachladen abgebrochen:\", e)", "console.warn(\"Beneos Stream | Videos nachladen abgebrochen:\", String(e?.message || e))"]] },
  { satz: "hakenfehler", ziel: ["Abspielen: die Warnung traegt das Fehlerobjekt"], ersetze: [[CANVAS, "console.warn(\"Beneos Stream | Abspielen abgebrochen:\", e)", "console.warn(\"Beneos Stream | Abspielen abgebrochen:\", String(e?.message || e))"]] },
  { satz: "hakenfehler", ziel: ["Abspielen intakt: play wird an game.video gerufen"], ersetze: [[CANVAS, "game.video?.play?.(el, {", "(0, game.video?.play)?.(el, {"]] },
  { satz: "hakenfehler", ziel: ["Abspielen intakt: die Optionen kommen an"], ersetze: [[CANVAS, "    offset: options?.offset,\n", "    offset: undefined,\n"]] },
  { satz: "hakenfehler", ziel: ["Abspielen intakt: die Optionen kommen an"], ersetze: [[CANVAS, "    loop: cfg.loop !== false,\n", "    loop: false,\n"]] },
  { satz: "hakenfehler", ziel: ["Abspielen intakt: keine Warnung"], ersetze: [[CANVAS, "  })).catch((e) => {\n", "  })).then(() => console.warn(\"Beneos Stream | Abspielen abgebrochen:\", null)).catch((e) => {\n"]] },
  // stre-T-125: Haken in beneos_module.js, ihre Wurzeln in beneos_utility.js
  // und die Klickwege der Szenenleiste. Je Stelle: Fang entfernt, Warnung ohne
  // Fehlerobjekt; beim Token-HUD dazu der Haken, der wieder selbst async ist.
  { satz: "hakenfehler", ziel: ["ready Freigabelisten: keine unbehandelte Ablehnung","ready Freigabelisten: genau einmal gemeldet"], ersetze: [[MODUL, ".catch((e) => console.warn(\"Beneos | public allowlists load failed:\"", ".then((e) => console.warn(\"Beneos | public allowlists load failed:\""]] },
  { satz: "hakenfehler", ziel: ["ready Freigabelisten: traegt das Fehlerobjekt"], ersetze: [[MODUL, "console.warn(\"Beneos | public allowlists load failed:\", e)", "console.warn(\"Beneos | public allowlists load failed:\")"]] },
  { satz: "hakenfehler", ziel: ["ready Suchmaschine: keine unbehandelte Ablehnung","ready Suchmaschine: genau einmal gemeldet"], ersetze: [[MODUL, ".catch((e) => console.warn(\"Beneos | search engine reload flag reset failed:\"", ".then((e) => console.warn(\"Beneos | search engine reload flag reset failed:\""]] },
  { satz: "hakenfehler", ziel: ["ready Suchmaschine: traegt das Fehlerobjekt"], ersetze: [[MODUL, "console.warn(\"Beneos | search engine reload flag reset failed:\", e)", "console.warn(\"Beneos | search engine reload flag reset failed:\")"]] },
  { satz: "hakenfehler", ziel: ["T-132 Spieler: kein Zeitgeber fuer das Suchfenster","T-132 Spieler: das Flag wird nicht geschrieben","T-132 Spieler: das Cloud-Fenster oeffnet nicht","T-132 Spieler: keine Warnung"], ersetze: [[MODUL, "if (game.user.isGM && game.settings.get(", "if (game.settings.get("]] },
  { satz: "hakenfehler", ziel: ["T-132 Spieler: keine unbehandelte Ablehnung"], ersetze: [[MODUL, "if (game.user.isGM && game.settings.get(", "if ((game.user.isGM || game.user.isGM.fehlt.hier) && game.settings.get("]] },
  { satz: "hakenfehler", ziel: ["T-132 GM: Flag und Fenster erst im Zeitgeber"], ersetze: [[MODUL, "    setTimeout(() => {\n      game.settings.set(", "    setTimeout(() => {}, 4000); {\n      game.settings.set("], [MODUL, "    }, 4000)\n  }\n", "    }\n  }\n"]] },
  { satz: "hakenfehler", ziel: ["T-132 GM: das Cloud-Fenster mit force"], ersetze: [[MODUL, "new BeneosCloudWindowV2().render({ force: true })\n        .catch((e) => console.warn(\"Beneos | search engine reopen", "new BeneosCloudWindowV2().render()\n        .catch((e) => console.warn(\"Beneos | search engine reopen"]] },
  { satz: "hakenfehler", ziel: ["T-132 GM ohne Flag: keine unbehandelte Ablehnung"], ersetze: [[MODUL, "if (game.user.isGM && game.settings.get(BeneosUtility.moduleID(), \"beneos-reload-search-engine\")) {", "if (game.user.isGM === true && !game.settings.get(BeneosUtility.moduleID(), \"beneos-reload-search-engine\")) null.x\n  if (game.user.isGM && game.settings.get(BeneosUtility.moduleID(), \"beneos-reload-search-engine\")) {"]] },
  { satz: "hakenfehler", ziel: ["T-132 GM: keine unbehandelte Ablehnung"], ersetze: [[MODUL, "if (game.user.isGM && game.settings.get(BeneosUtility.moduleID(), \"beneos-reload-search-engine\")) {", "if (game.user.isGM === true && game.settings.get(BeneosUtility.moduleID(), \"beneos-reload-search-engine\")) null.x\n  if (game.user.isGM && game.settings.get(BeneosUtility.moduleID(), \"beneos-reload-search-engine\")) {"]] },
  { satz: "hakenfehler", ziel: ["T-132 GM: ein Zeitgeber mit 4000 ms"], ersetze: [[MODUL, "}, 4000)", "}, 4001)"]] },
  { satz: "hakenfehler", ziel: ["T-132 GM: das Flag wird einmal auf false gesetzt"], ersetze: [[MODUL, "\"beneos-reload-search-engine\", false)", "\"beneos-reload-search-engine\", true)"]] },
  { satz: "hakenfehler", ziel: ["T-132 GM: das Cloud-Fenster oeffnet einmal"], ersetze: [[MODUL, "new BeneosCloudWindowV2().render({ force: true })\n        .catch((e) => console.warn(\"Beneos | search engine reopen failed:\", e))", "Promise.resolve()\n        .catch((e) => console.warn(\"Beneos | search engine reopen failed:\", e))"]] },
  { satz: "hakenfehler", ziel: ["T-132 GM: keine Warnung"], ersetze: [[MODUL, "\"beneos-reload-search-engine\", false)\n", "\"beneos-reload-search-engine\", false).then(() => console.warn(\"Beneos | search engine reload flag reset failed:\", null))\n"]] },
  { satz: "hakenfehler", ziel: ["T-132 GM ohne Flag: kein Zeitgeber","T-132 GM ohne Flag: das Cloud-Fenster bleibt zu"], ersetze: [[MODUL, "if (game.user.isGM && game.settings.get(BeneosUtility.moduleID(), \"beneos-reload-search-engine\")) {", "if (game.user.isGM && (game.settings.get(BeneosUtility.moduleID(), \"beneos-reload-search-engine\") || true)) {"]] },
  { satz: "hakenfehler", ziel: ["Tokenmenue pf2e: keine unbehandelte Ablehnung","Tokenmenue pf2e: genau einmal gemeldet","Tokenmenue npc-sheet-2: keine unbehandelte Ablehnung","Tokenmenue npc-sheet-2: genau einmal gemeldet","Tokenmenue Profil: keine unbehandelte Ablehnung","Tokenmenue Profil: genau einmal gemeldet"], ersetze: [[MODUL, ".catch((err) => console.warn(\"Beneos | token menu failed:\"", ".then((err) => console.warn(\"Beneos | token menu failed:\""]] },
  { satz: "hakenfehler", ziel: ["Tokenmenue pf2e: traegt das Fehlerobjekt","Tokenmenue npc-sheet-2: traegt das Fehlerobjekt","Tokenmenue Profil: traegt das Fehlerobjekt"], ersetze: [[MODUL, "console.warn(\"Beneos | token menu failed:\", err)", "console.warn(\"Beneos | token menu failed:\")"]] },
  { satz: "hakenfehler", ziel: ["Token-HUD: keine unbehandelte Ablehnung","Token-HUD: genau einmal gemeldet"], ersetze: [[MODUL, ".catch((e) => console.warn(\"Beneos | token HUD failed:\"", ".then((e) => console.warn(\"Beneos | token HUD failed:\""]] },
  { satz: "hakenfehler", ziel: ["Token-HUD: traegt das Fehlerobjekt"], ersetze: [[MODUL, "console.warn(\"Beneos | token HUD failed:\", e)", "console.warn(\"Beneos | token HUD failed:\")"]] },
  { satz: "hakenfehler", ziel: ["Variantenwechsel: keine unbehandelte Ablehnung","Variantenwechsel: genau einmal gemeldet"], ersetze: [[MODUL, ".catch((e) => console.warn(\"Beneos | variant switch failed:\"", ".then((e) => console.warn(\"Beneos | variant switch failed:\""]] },
  { satz: "hakenfehler", ziel: ["Variantenwechsel: traegt das Fehlerobjekt"], ersetze: [[MODUL, "console.warn(\"Beneos | variant switch failed:\", e)", "console.warn(\"Beneos | variant switch failed:\")"]] },
  { satz: "hakenfehler", ziel: ["Stilwechsel: keine unbehandelte Ablehnung","Stilwechsel: genau einmal gemeldet"], ersetze: [[MODUL, ".catch((err) => console.warn(\"Beneos | style switch failed:\"", ".then((err) => console.warn(\"Beneos | style switch failed:\""]] },
  { satz: "hakenfehler", ziel: ["Stilwechsel: traegt das Fehlerobjekt"], ersetze: [[MODUL, "console.warn(\"Beneos | style switch failed:\", err)", "console.warn(\"Beneos | style switch failed:\")"]] },
  { satz: "hakenfehler", ziel: ["Leinwandablage: keine unbehandelte Ablehnung","Leinwandablage: genau einmal gemeldet"], ersetze: [[MODUL, ".catch((e) => console.warn(\"Beneos | cloud canvas drop failed:\"", ".then((e) => console.warn(\"Beneos | cloud canvas drop failed:\""]] },
  { satz: "hakenfehler", ziel: ["Leinwandablage: traegt das Fehlerobjekt"], ersetze: [[MODUL, "console.warn(\"Beneos | cloud canvas drop failed:\", e)", "console.warn(\"Beneos | cloud canvas drop failed:\")"]] },
  { satz: "hakenfehler", ziel: ["Blattablage: keine unbehandelte Ablehnung","Blattablage: genau einmal gemeldet"], ersetze: [[MODUL, ".catch((e) => console.warn(\"Beneos | cloud item drop failed:\"", ".then((e) => console.warn(\"Beneos | cloud item drop failed:\""]] },
  { satz: "hakenfehler", ziel: ["Blattablage: traegt das Fehlerobjekt"], ersetze: [[MODUL, "console.warn(\"Beneos | cloud item drop failed:\", e)", "console.warn(\"Beneos | cloud item drop failed:\")"]] },
  { satz: "hakenfehler", ziel: ["Abrufmarke: keine unbehandelte Ablehnung","Abrufmarke: genau einmal gemeldet"], ersetze: [[MODUL, ".catch((e) => console.warn(\"Beneos | content fetch cursor reset failed:\"", ".then((e) => console.warn(\"Beneos | content fetch cursor reset failed:\""]] },
  { satz: "hakenfehler", ziel: ["Abrufmarke: traegt das Fehlerobjekt"], ersetze: [[MODUL, "console.warn(\"Beneos | content fetch cursor reset failed:\", e)", "console.warn(\"Beneos | content fetch cursor reset failed:\")"]] },
  { satz: "hakenfehler", ziel: ["Kartenwechsel: keine unbehandelte Ablehnung","Kartenwechsel: genau einmal gemeldet"], ersetze: [[MODUL, ".catch((e) => console.warn(\"Beneos | map switch failed:\"", ".then((e) => console.warn(\"Beneos | map switch failed:\""]] },
  { satz: "hakenfehler", ziel: ["Kartenwechsel: traegt das Fehlerobjekt"], ersetze: [[MODUL, "console.warn(\"Beneos | map switch failed:\", e)", "console.warn(\"Beneos | map switch failed:\")"]] },
  { satz: "hakenfehler", ziel: ["Standbildliste: keine unbehandelte Ablehnung","Standbildliste: genau einmal gemeldet"], ersetze: [[MODUL, ".catch((e) => console.warn(\"Beneos | static switch refresh failed:\"", ".then((e) => console.warn(\"Beneos | static switch refresh failed:\""]] },
  { satz: "hakenfehler", ziel: ["Standbildliste: traegt das Fehlerobjekt"], ersetze: [[MODUL, "console.warn(\"Beneos | static switch refresh failed:\", e)", "console.warn(\"Beneos | static switch refresh failed:\")"]] },
  { satz: "hakenfehler", ziel: ["Todeseffekt setzen: keine unbehandelte Ablehnung","Todeseffekt setzen: genau einmal gemeldet"], ersetze: [[UTIL, ".catch((e) => console.warn(\"Beneos | dead FX apply failed:\"", ".then((e) => console.warn(\"Beneos | dead FX apply failed:\""]] },
  { satz: "hakenfehler", ziel: ["Todeseffekt setzen: traegt das Fehlerobjekt"], ersetze: [[UTIL, "console.warn(\"Beneos | dead FX apply failed:\", e)", "console.warn(\"Beneos | dead FX apply failed:\")"]] },
  { satz: "hakenfehler", ziel: ["Todeseffekt loesen: keine unbehandelte Ablehnung","Todeseffekt loesen: genau einmal gemeldet"], ersetze: [[UTIL, ".catch((e) => console.warn(\"Beneos | dead FX removal failed:\"", ".then((e) => console.warn(\"Beneos | dead FX removal failed:\""]] },
  { satz: "hakenfehler", ziel: ["Todeseffekt loesen: traegt das Fehlerobjekt"], ersetze: [[UTIL, "console.warn(\"Beneos | dead FX removal failed:\", e)", "console.warn(\"Beneos | dead FX removal failed:\")"]] },
  { satz: "hakenfehler", ziel: ["Tokenschluessel: keine unbehandelte Ablehnung","Tokenschluessel: genau einmal gemeldet"], ersetze: [[UTIL, ".catch((e) => console.warn(\"Beneos | token fullKey flag write failed:\"", ".then((e) => console.warn(\"Beneos | token fullKey flag write failed:\""]] },
  { satz: "hakenfehler", ziel: ["Tokenschluessel: traegt das Fehlerobjekt"], ersetze: [[UTIL, "console.warn(\"Beneos | token fullKey flag write failed:\", e)", "console.warn(\"Beneos | token fullKey flag write failed:\")"]] },
  { satz: "hakenfehler", ziel: ["Videozufall: keine unbehandelte Ablehnung","Videozufall: genau einmal gemeldet"], ersetze: [[UTIL, ".catch((e) => console.warn(\"Beneos | token randomizeVideo flag write failed:\"", ".then((e) => console.warn(\"Beneos | token randomizeVideo flag write failed:\""]] },
  { satz: "hakenfehler", ziel: ["Videozufall: traegt das Fehlerobjekt"], ersetze: [[UTIL, "console.warn(\"Beneos | token randomizeVideo flag write failed:\", e)", "console.warn(\"Beneos | token randomizeVideo flag write failed:\")"]] },
  { satz: "hakenfehler", ziel: ["Tokenregister: keine unbehandelte Ablehnung","Tokenregister: genau einmal gemeldet"], ersetze: [[UTIL, ".catch((e) => console.warn(\"Beneos | token registry save failed:\"", ".then((e) => console.warn(\"Beneos | token registry save failed:\""]] },
  { satz: "hakenfehler", ziel: ["Tokenregister: traegt das Fehlerobjekt"], ersetze: [[UTIL, "console.warn(\"Beneos | token registry save failed:\", e)", "console.warn(\"Beneos | token registry save failed:\")"]] },
  { satz: "hakenfehler", ziel: ["Gegenstandsregister: keine unbehandelte Ablehnung","Gegenstandsregister: genau einmal gemeldet"], ersetze: [[UTIL, ".catch((e) => console.warn(\"Beneos | item registry save failed:\"", ".then((e) => console.warn(\"Beneos | item registry save failed:\""]] },
  { satz: "hakenfehler", ziel: ["Gegenstandsregister: traegt das Fehlerobjekt"], ersetze: [[UTIL, "console.warn(\"Beneos | item registry save failed:\", e)", "console.warn(\"Beneos | item registry save failed:\")"]] },
  { satz: "hakenfehler", ziel: ["Zauberregister: keine unbehandelte Ablehnung","Zauberregister: genau einmal gemeldet"], ersetze: [[UTIL, ".catch((e) => console.warn(\"Beneos | spell registry save failed:\"", ".then((e) => console.warn(\"Beneos | spell registry save failed:\""]] },
  { satz: "hakenfehler", ziel: ["Zauberregister: traegt das Fehlerobjekt"], ersetze: [[UTIL, "console.warn(\"Beneos | spell registry save failed:\", e)", "console.warn(\"Beneos | spell registry save failed:\")"]] },
  { satz: "hakenfehler", ziel: ["Szene offline schalten: keine unbehandelte Ablehnung","Szene offline schalten: genau einmal gemeldet"], ersetze: [[SZENENUI, ".catch((e) => console.warn(\"Beneos Stream | Offline schalten abgebrochen:\"", ".then((e) => console.warn(\"Beneos Stream | Offline schalten abgebrochen:\""]] },
  { satz: "hakenfehler", ziel: ["Szene offline schalten: traegt das Fehlerobjekt"], ersetze: [[SZENENUI, "console.warn(\"Beneos Stream | Offline schalten abgebrochen:\", e)", "console.warn(\"Beneos Stream | Offline schalten abgebrochen:\")"]] },
  { satz: "hakenfehler", ziel: ["Ordner offline nehmen: keine unbehandelte Ablehnung","Ordner offline nehmen: genau einmal gemeldet"], ersetze: [[SZENENUI, ".catch((e) => console.warn(\"Beneos Stream | Ordner offline nehmen abgebrochen:\"", ".then((e) => console.warn(\"Beneos Stream | Ordner offline nehmen abgebrochen:\""]] },
  { satz: "hakenfehler", ziel: ["Ordner offline nehmen: traegt das Fehlerobjekt"], ersetze: [[SZENENUI, "console.warn(\"Beneos Stream | Ordner offline nehmen abgebrochen:\", e)", "console.warn(\"Beneos Stream | Ordner offline nehmen abgebrochen:\")"]] },
  { satz: "hakenfehler", ziel: ["Ordner freigeben: keine unbehandelte Ablehnung","Ordner freigeben: genau einmal gemeldet"], ersetze: [[SZENENUI, ".catch((e) => console.warn(\"Beneos Stream | Ordner freigeben abgebrochen:\"", ".then((e) => console.warn(\"Beneos Stream | Ordner freigeben abgebrochen:\""]] },
  { satz: "hakenfehler", ziel: ["Ordner freigeben: traegt das Fehlerobjekt"], ersetze: [[SZENENUI, "console.warn(\"Beneos Stream | Ordner freigeben abgebrochen:\", e)", "console.warn(\"Beneos Stream | Ordner freigeben abgebrochen:\")"]] },
  { satz: "hakenfehler", ziel: ["Token-HUD: keine unbehandelte Ablehnung","Token-HUD: genau einmal gemeldet"], ersetze: [[MODUL, "Hooks.on('renderTokenHUD', (hud, html, token) => {\n  tokenHudAufbauen(hud, html, token).catch((e) => console.warn(\"Beneos | token HUD failed:\", e))", "Hooks.on('renderTokenHUD', async (hud, html, token) => {\n  await tokenHudAufbauen(hud, html, token)"]] },
  { satz: "hakenfehler", ziel: ["Leinwandablage: Foundrys eigene Ablage bleibt unterdrueckt"], ersetze: [[MODUL, "  Promise.resolve(game.beneos?.cloud?.handlePendingCanvasDrop", "  return Promise.resolve(game.beneos?.cloud?.handlePendingCanvasDrop"]] },
  { satz: "hakenfehler", ziel: ["Blattablage: Foundrys eigene Ablage bleibt unterdrueckt"], ersetze: [[MODUL, "  Promise.resolve(game.beneos?.cloud?.handlePendingItemDrop", "  return Promise.resolve(game.beneos?.cloud?.handlePendingItemDrop"]] },
  // stre-T-125 nach dem Kalt-Review: W1 bis W3 und der Schnitt mit Syntaxpruefung.
  { satz: "hakenfehler", ziel: ["ready Ergebnisliste: keine unbehandelte Ablehnung","ready Ergebnisliste: genau einmal gemeldet"], ersetze: [[MODUL, ".catch((e) => console.warn(\"Beneos | results re-render failed:\"", ".then((e) => console.warn(\"Beneos | results re-render failed:\""]] },
  { satz: "hakenfehler", ziel: ["ready Ergebnisliste: traegt das Fehlerobjekt"], ersetze: [[MODUL, "console.warn(\"Beneos | results re-render failed:\", e)", "console.warn(\"Beneos | results re-render failed:\")"]] },
  { satz: "hakenfehler", ziel: ["ready Suchfenster: keine unbehandelte Ablehnung","ready Suchfenster: genau einmal gemeldet"], ersetze: [[MODUL, ".catch((e) => console.warn(\"Beneos | search engine reopen failed:\"", ".then((e) => console.warn(\"Beneos | search engine reopen failed:\""]] },
  { satz: "hakenfehler", ziel: ["ready Suchfenster: traegt das Fehlerobjekt"], ersetze: [[MODUL, "console.warn(\"Beneos | search engine reopen failed:\", e)", "console.warn(\"Beneos | search engine reopen failed:\")"]] },
  { satz: "hakenfehler", ziel: ["Offline-Menue: keine unbehandelte Ablehnung","Offline-Menue: genau einmal gemeldet"], ersetze: [[FENSTER, ".catch((e) => console.warn(\"Beneos | release offline menu failed:\"", ".then((e) => console.warn(\"Beneos | release offline menu failed:\""]] },
  { satz: "hakenfehler", ziel: ["Offline-Menue: traegt das Fehlerobjekt"], ersetze: [[FENSTER, "console.warn(\"Beneos | release offline menu failed:\", e)", "console.warn(\"Beneos | release offline menu failed:\")"]] },
  { satz: "hakenfehler", ziel: ["Release freigeben: keine unbehandelte Ablehnung","Release freigeben: genau einmal gemeldet"], ersetze: [[FENSTER, "    try { await releaseOfflineSchalten(szenen, \"loesen\") } catch (e) {\n      console.warn(\"Beneos | release offline data removal failed:\", e)\n    }\n", "    await releaseOfflineSchalten(szenen, \"loesen\")\n"]] },
  { satz: "hakenfehler", ziel: ["Release freigeben: traegt das Fehlerobjekt"], ersetze: [[FENSTER, "console.warn(\"Beneos | release offline data removal failed:\", e)", "console.warn(\"Beneos | release offline data removal failed:\")"]] },
  { satz: "hakenfehler", ziel: ["Offline-Menue: keine unbehandelte Ablehnung","Offline-Menue: genau einmal gemeldet"], ersetze: [[FENSTER, "Promise.resolve().then(fn).catch(", "fn().then("]] },
  { satz: "hakenfehler", ziel: ["extractHaken: ein abgeschnittener Rueckruf bricht mit Meldung ab"], ersetze: [["tools/lib/extract-method.mjs", "  try { new Function(`return (${cut})`) } catch (e) {", "  try { } catch (e) {"]] },
  // stre-T-116, Bedingung orch P-12:54:43: nie Schluessel oder Toradresse im Fragment oder Attribut.
  { satz: "html", ziel: ["H1 eine Adresse gezaehlt","H1 Schluessel weg","H1 src ist der Platzhalter mit der freien Adresse als Fragment","H1 data-beneos-src traegt die freie Form","H1 fremder Host bytegleich","H1 fremde Basis bytegleich","H2 einfache Anfuehrung bleibt einfach","H3 davor: Schluessel weg","H3 dahinter: Schluessel weg","H3 dahinter: genau ein data-beneos-src, nachgezogen","H3 Form (a) bleibt bytegleich","H11 Toradresse im Fragment wird frei","H11 Toradresse in data-beneos-src ohne src wird frei","H12 '>' in einem Attribut davor: gewandelt","H12 Grossschreibung: gewandelt","H12 src ohne Anfuehrung: gewandelt","H12 Apostroph im Pfad: gewandelt","H12 srcset mit Toradresse faellt weg","H12 data-src davor: src gewandelt, data-src frei","H13 &#x27; im einfach gefassten src: gewandelt","H13 und im Wert wieder als Entitaet","H13 &#39; im doppelt gefassten src: gewandelt","H6 zwei gewandelt","H6 Schluessel ueberall weg","H8 zwei Adressen","H8 nur p1 und p3","H8 Liste ohne _id geht ganz","H8 Liste mit _id unter system geht ganz","H8 eingebettet bleibt Teil, darunter geht ganz","H8 Liste ohne _id am Dokument: darunter geht ganz","H9 Update Seite: Form (a)","H9 Update Chat: Form (a)","H9 Gegenprobe: fremdes HTML bleibt","H9 Anlegen Journal: updateSource mit _id","H10 trocken: 2 Dokumente, 4 Adressen","H10 Lauf: 2 Dokumente, 4 Adressen, 0 Fehler","H10 Journal: nur Seiten p1 und p2","H10 Actor: nur die Biografie","H10 Actor: Gegenstand eingebettet","H10 Schluessel aus allen Quellen weg","H10 ein kaputtes Dokument haelt die anderen nicht auf"], ersetze: [[HTML, "    if (f !== adresse) frei = f\n", ""],[HTML,"      if (!frei) weitere.push(...bildMaske(tag, src, fragment, daten))\n",""]] },
  { satz: "html", ziel: ["H23 img src: zweiter Lauf aendert nichts","H23 img Fragment: zweiter Lauf aendert nichts","H23 img data-src: zweiter Lauf aendert nichts","H23 img data-beneos-src: zweiter Lauf aendert nichts","H23 img srcset: zweiter Lauf aendert nichts","H1 fremder Host bytegleich","H1 fremde Basis bytegleich","H3 Form (a) bleibt bytegleich","H11 Bilddialog: data-beneos-src kommt zurueck","H11 Bilddialog: als Heilung gezaehlt","H11 Bild im Link: data-beneos-src kommt zurueck","H11 kopiertes Bild mit blob-src: Platzhalter zurueck","H11 Platzhalter ohne Fragment bekommt es","H11 fremdes src neben data-beneos-src bleibt bytegleich","H11 Platzhalter mit fremdem Fragment bleibt bytegleich","H11 Toradresse im Fragment wird frei","H11 Toradresse in data-beneos-src wird frei","H9 Gegenprobe: fremdes HTML bleibt","H10 ein kaputtes Dokument haelt die anderen nicht auf"], ersetze: [[HTML, "    if (f !== adresse) frei = f\n", "    frei = f\n"]] },
  { satz: "html", ziel: ["H11 Toradresse im Fragment wird frei"], ersetze: [[HTML, "  for (const adresse of [src?.wert, fragment, daten?.wert]) {", "  for (const adresse of [src?.wert, daten?.wert]) {"]] },
  { satz: "html", ziel: ["H11 Toradresse in data-beneos-src ohne src wird frei"], ersetze: [[HTML, "  for (const adresse of [src?.wert, fragment, daten?.wert]) {", "  for (const adresse of [src?.wert, fragment]) {"]] },
  // stre-T-116, Nachpruefung 17.11.2026 und Auflagen 1 und 2 (orch P-13:25).
  { satz: "html", ziel: ["H14 Anlegen Journal ohne Seiten-_id: Bildseite frei","H14 preCreateJournalEntry ohne Seiten-_id: updateSource ohne Schluessel"], ersetze: [[HTML, "differenz(e, zaehler, tiefe + 1, eindeutig, dokument, schluessel)", "differenz(e, zaehler, tiefe + 1, eindeutig, eindeutig, schluessel)"]] },
  { satz: "html", ziel: ["H14 srcset direkt hinter <img ohne src: Tag heil, Schluessel weg"], ersetze: [[HTML, "b[0] - a[0] || b[1] - a[1])", "b[0] - a[0] || a[1] - b[1])"]] },
  { satz: "html", ziel: ["H15 Lauf: Seite mit srcset nicht geschrieben","H15 Lauf: eigenes Feld mit srcset nicht geschrieben","H15 Lauf: zwei Fehler gezaehlt","H15 Lauf: Meldung nennt die Kennungen, ohne Schluessel","H15 trocken: dieselben Fehler, nichts geschrieben"], ersetze: [[HTML, "    if (zaehler.streng && !nurBildadressenGetauscht(wert, r.neu)) zaehler.abweichung = true\n", ""]] },
  { satz: "html", ziel: ["H23 img data-src: Altseiten-Pruefung lehnt ab (Auflage 1)","H23 img srcset: Altseiten-Pruefung lehnt ab (Auflage 1)","H15 ein Textzeichen anders: abgelehnt","H15 ein anderes Attribut anders: abgelehnt","H15 entferntes srcset: abgelehnt","H15 Lauf: Seite mit srcset nicht geschrieben","H15 Lauf: zwei Fehler gezaehlt"], ersetze: [[HTML, "  if (ohneAdressen(alt) !== ohneAdressen(neu)) return false\n", ""]] },
  { satz: "html", ziel: ["H15 data-beneos-src mit Toradresse: abgelehnt"], ersetze: [[HTML, "    if (!daten.startsWith(\"beneos://\") || (host && daten.toLowerCase().includes(host)) || schluesselfreiAdresse(daten) !== daten) return false\n", ""],[HTML,"    if (mitSchluessel(neuSrc) || mitSchluessel(daten)) return false\n",""],[HTML,"      if (neuSrc !== altSrc && neuSrc !== maskeVon(altSrc)) return false\n",""]] },
  { satz: "html", ziel: ["H15 src ohne Fragment der freien Adresse: abgelehnt"], ersetze: [[HTML, "    if (attr.find((a) => a.name === \"src\")?.wert !== platzhalterMit(daten)) return false\n", ""]] },
  { satz: "html", ziel: ["H23 a href: Altseiten-Pruefung gilt","H23 Fliesstext: Altseiten-Pruefung gilt","H23 Fliesstext, Host gross: Altseiten-Pruefung gilt","H23 Fliesstext, Host prozentkodiert: Altseiten-Pruefung gilt","H23 Fliesstext, Host in Vollbreite: Altseiten-Pruefung gilt","H15 echte Wandlung gilt","H15 Heilung ohne src gilt"], ersetze: [[HTML, "  if (typeof alt !== \"string\" || typeof neu !== \"string\") return false\n", "  return false\n"]] },
  { satz: "html", ziel: ["H15 echte Wandlung gilt","H10 Lauf: 2 Dokumente, 4 Adressen, 0 Fehler"], ersetze: [[HTML, "  return { html: zahl ? neu : html, zahl, heil, andere }", "  return { html: zahl ? neu.replace(/<img/g, \"<img \") : html, zahl, heil, andere }"]] },
  { satz: "html", ziel: ["H15 Lauf: eigenes Feld mit srcset nicht geschrieben"], ersetze: [[HTML, "{ abgewiesen(\"\"); aenderung = null; zahl = 0 }", "{ abgewiesen(\"\") }"]] },
  { satz: "html", ziel: ["H15 Lauf: Meldung nennt die Kennungen, ohne Schluessel"], ersetze: [[HTML, "          console.warn(`Beneos Stream | Altseiten:", "          void (`Beneos Stream | Altseiten:"]] },
  { satz: "html", ziel: ["H10 Journal: nur Seiten p1 und p2"], ersetze: [[HTML, "            if (!r.aenderung) continue\n", ""]] },
  { satz: "einbau", ziel: ["Modus aus mit Schluessel: Trockenlauf ueber game.beneos.stream zaehlt und schreibt nichts"], ersetze: [[EINSTIEG, "    altseitenUmstellen: (optionen) => altseitenUmstellen(optionen),\n", ""]] },
  { satz: "einbau", ziel: ["Modus aus mit Schluessel: Trockenlauf ueber game.beneos.stream zaehlt und schreibt nichts"], ersetze: [[EINSTIEG, "    altseitenUmstellen: (optionen) => altseitenUmstellen(optionen),\n", "    altseitenUmstellen: () => altseitenUmstellen(),\n"]] },
  { satz: "html", ziel: ["H15 Zeilenumbruch vor src bleibt gueltig", "H15 echte Wandlung gilt"], ersetze: [[HTML, "? a.anfang - 1 : a.anfang\n", "? a.anfang : a.anfang\n"]] },
  { satz: "html", ziel: ["H15 Leerzeichen im Tag dazu: abgelehnt"], ersetze: [[HTML, "      const anfang = a.anfang > 0 && /\\s/.test(t[a.anfang - 1]) ? a.anfang - 1 : a.anfang\n", "      let anfang = a.anfang\n      while (anfang > 0 && /\\s/.test(t[anfang - 1])) anfang--\n"]] },
  // --------------------------------------------------------- rueckfall
  // stre-T-115: Cloud-Liste, wenn der Stream-Katalog scheitert.
  { satz: "rueckfall", ziel: ["Tor 403: die Cloud-Liste","Tor 403: Quelle cloud","Tor 502: die Cloud-Liste","Tor 502: Quelle cloud","Netzfehler: die Cloud-Liste","unlesbare Antwort: die Cloud-Liste","genau eine Warnung zum Rueckfall"], ersetze: [[FENSTER, "      try {\n        const liste = await stream.listReleases()", "      {\n        const liste = await stream.listReleases()"], [FENSTER, "      } catch (e) {\n        console.warn(`BeneosCloudWindowV2 | ${e?.message || e}, showing", "      } if (false) { const e = null\n        console.warn(`BeneosCloudWindowV2 | ${e?.message || e}, showing"]] },
  { satz: "rueckfall", ziel: ["Tor 200: Quelle tor"], ersetze: [[FENSTER, "        this._releaseQuelle = \"tor\"\n", ""]] },
  { satz: "rueckfall", ziel: ["Tor 403: Quelle cloud","Tor 502: Quelle cloud","Retry setzt die Quelle zurueck"], ersetze: [[FENSTER, "        this._releaseQuelle = \"cloud\"\n", ""]] },
  { satz: "rueckfall", ziel: ["Tor 403: die Zeilen gehen durch den Rueckfall","Tor 502: die Zeilen gehen durch den Rueckfall"], ersetze: [[FENSTER, "        return rueckfallZeilen(await this.#cloudReleasesWithBackoff())", "        return await this.#cloudReleasesWithBackoff()"]] },
  { satz: "rueckfall", ziel: ["Tor 200: die Tor-Liste","Tor 200: die Cloud wird nicht gefragt"], ersetze: [[FENSTER, "        this._releaseQuelle = \"tor\"\n        return liste\n", "        this._releaseQuelle = \"tor\"\n        return await this.#cloudReleasesWithBackoff()\n"]] },
  { satz: "rueckfall", ziel: ["Tor 403: genau ein Torabruf","Tor 502: genau ein Torabruf"], ersetze: [[FENSTER, "        this._releaseQuelle = \"cloud\"\n", "        try { await stream.listReleases() } catch (_) {}\n        this._releaseQuelle = \"cloud\"\n"]] },
  { satz: "rueckfall", ziel: ["genau eine Warnung zum Rueckfall"], ersetze: [[FENSTER, "        console.warn(`BeneosCloudWindowV2 | ${e?.message || e}, showing the Beneos Cloud list instead`)\n", ""]] },
  { satz: "rueckfall", ziel: ["Warnung ohne Adresse und ohne Schluessel"], ersetze: [[FENSTER, "console.warn(`BeneosCloudWindowV2 | ${e?.message || e}, showing", "console.warn(`BeneosCloudWindowV2 | https://gate.beneos.stream/catalog/x ${e?.message || e}, showing"]] },
  { satz: "rueckfall", ziel: ["ohne Manager: BENEOS_NEEDS_LOGIN wie heute","Cloud scheitert dreimal: ihr Fehler wird geworfen"], ersetze: [[FENSTER, "        return rueckfallZeilen(await this.#cloudReleasesWithBackoff())", "        try { return rueckfallZeilen(await this.#cloudReleasesWithBackoff()) } catch (_) { throw e }"]] },
  { satz: "rueckfall", ziel: ["Modus aus: das Tor wird nicht gefragt"], ersetze: [[FENSTER, "    if (stream?.enabled() && typeof stream.listReleases === \"function\") {", "    if (stream && typeof stream.listReleases === \"function\") {"]] },
  { satz: "rueckfall", ziel: ["Modus aus: keine Rueckfall-Quelle"], ersetze: [[FENSTER, "    this._releaseQuelle = null\n    return await this.#cloudReleasesWithBackoff()", "    this._releaseQuelle = \"cloud\"\n    return await this.#cloudReleasesWithBackoff()"]] },
  { satz: "rueckfall", ziel: ["Modus aus: die Cloud-Liste unveraendert"], ersetze: [[FENSTER, "    this._releaseQuelle = null\n    return await this.#cloudReleasesWithBackoff()", "    this._releaseQuelle = null\n    return rueckfallZeilen(await this.#cloudReleasesWithBackoff())"]] },
  { satz: "rueckfall", ziel: ["Retry setzt die Quelle zurueck"], ersetze: [[FENSTER, "    this._releaseQuelle     = null   // stre-T-115: zuerst wieder das Tor\n", ""]] },
  { satz: "rueckfall", ziel: ["Retry laedt neu"], ersetze: [[FENSTER, "    this.#renderResults([\"results\"])\n    this.#ensureReleasesLoaded()\n  }\n\n  // Plan §15.1", "    this.#renderResults([\"results\"])\n  }\n\n  // Plan §15.1"]] },
  { satz: "rueckfall", ziel: ["installierbar","Tor 403: die Zeilen gehen durch den Rueckfall","Tor 502: die Zeilen gehen durch den Rueckfall"], ersetze: [[FENSTER, "{ ...zeile, can_install: true, unlock_hint: null }", "{ ...zeile, unlock_hint: null }"]] },
  { satz: "rueckfall", ziel: ["kein Freischalt-Hinweis"], ersetze: [[FENSTER, "{ ...zeile, can_install: true, unlock_hint: null }", "{ ...zeile, can_install: true }"]] },
  { satz: "rueckfall", ziel: ["die Eingabeliste bleibt unveraendert"], ersetze: [[FENSTER, "    const kopie = { ...zeile, can_install: true, unlock_hint: null }", "    const kopie = Object.assign(zeile, { can_install: true, unlock_hint: null })"]] },
  { satz: "rueckfall", ziel: ["variant_dirs bleiben"], ersetze: [[FENSTER, "{ ...zeile, can_install: true, unlock_hint: null }", "{ release_dir: zeile.release_dir, can_install: true, unlock_hint: null }"]] },
  { satz: "rueckfall", ziel: ["4K/HD: Langform aus variant_dirs","Landing 4K/HD: Langform aus variant_dirs","Tor 403: die Zeilen gehen durch den Rueckfall","Tor 502: die Zeilen gehen durch den Rueckfall"], ersetze: [[FENSTER, " kopie.release_dir = lang\n", " void lang\n"]] },
  { satz: "rueckfall", ziel: ["anderer Kern: die Kurzform bleibt"], ersetze: [[FENSTER, "    if (lang && releaseKern(lang) === releaseKern(zeile.release_dir)) kopie.release_dir = lang", "    if (lang) kopie.release_dir = lang"]] },
  { satz: "rueckfall", ziel: ["ohne _foundry_-Endung: die Kurzform bleibt"], ersetze: [[FENSTER, "/^(.+)_foundry_[a-z0-9]+$/", "/^(.+?)(?:_foundry_[a-z0-9]+)?$/"]] },
  // SINGLE steht nur beim Tor und endet auf `_foundry` ohne Variante (gemessen 17.11.2026).
  { satz: "rueckfall", ziel: ["SINGLE in Torform: die Kurzform bleibt"], ersetze: [[FENSTER, "/^(.+)_foundry_[a-z0-9]+$/", "/^(.+)_foundry(?:_[a-z0-9]+)?$/"]] },
  { satz: "rueckfall", ziel: ["ohne Ableitung bleibt die Kurzform"], ersetze: [[FENSTER, "    if (treffer) return treffer[1]\n  }\n  return \"\"\n", "    if (treffer) return treffer[1]\n  }\n  return \"beneos_bm_0007_leer\"\n"]] },
  { satz: "rueckfall", ziel: ["keine Liste: unveraendert zurueck"], ersetze: [[FENSTER, "  if (!Array.isArray(liste)) return liste\n", ""]] },
  { satz: "rueckfall", ziel: ["leere Zeile: unveraendert zurueck"], ersetze: [[FENSTER, "    if (!zeile || typeof zeile !== \"object\") return zeile\n", ""]] },
  { satz: "rueckfall", ziel: ["Hinweis: Quelle cloud mit Index"], ersetze: [[FENSTER, "    return this.searchMode === \"bmap\" && this._releaseQuelle === \"cloud\" && !!this._releaseIndex", "    return false"]] },
  { satz: "rueckfall", ziel: ["kein Hinweis: Quelle tor"], ersetze: [[FENSTER, " && this._releaseQuelle === \"cloud\" && !!this._releaseIndex", " && !!this._releaseQuelle && !!this._releaseIndex"]] },
  { satz: "rueckfall", ziel: ["kein Hinweis: ohne Index"], ersetze: [[FENSTER, " && this._releaseQuelle === \"cloud\" && !!this._releaseIndex", " && this._releaseQuelle === \"cloud\""]] },
  { satz: "rueckfall", ziel: ["kein Hinweis: anderer Reiter"], ersetze: [[FENSTER, "    return this.searchMode === \"bmap\" && this._releaseQuelle", "    return this._releaseQuelle"]] },
  { satz: "rueckfall", ziel: ["[Struktur] der Kontext reicht bmapReleasesAusCloud durch"], ersetze: [[FENSTER, "        bmapReleasesAusCloud: this.#releasesAusCloud(),", "        bmapReleasesAusCloud: false,"]] },
  { satz: "rueckfall", ziel: ["[Struktur] cloud-window-v2.mjs: alle geschnittenen Stellen vorhanden"], ersetze: [[FENSTER, "  #releasesAusCloud() {", "  #releasesAusCloudAlt() {"], [FENSTER, "this.#releasesAusCloud(),", "this.#releasesAusCloudAlt(),"]] },
  { satz: "rueckfall", ziel: ["[Struktur] die Vorlage zeigt den Hinweis im Battlemap-Block","[Struktur] der Hinweis steht unter der Ergebnisleiste, nicht in ihr"], ersetze: [[VORLAGE, "    {{#if bmapReleasesAusCloud}}\n    <p class=\"bc-bmap-source-hint\">{{#if bmapRueckfallAbgewiesen}}{{localize \"BENEOS.Cloud.Bmap.ReleasesFromCloudDenied\"}}{{else}}{{localize \"BENEOS.Cloud.Bmap.ReleasesFromCloud\"}}{{/if}}</p>\n    {{/if}}\n", ""]] },
  // Kalt-Review 17.11.2026: Die alte Probe blieb gruen, wenn der Hinweis hinter jedem isBmap-Block stand.
  { satz: "rueckfall", ziel: ["[Struktur] die Vorlage zeigt den Hinweis im Battlemap-Block"], ersetze: [[VORLAGE, "    {{#if isBmap}}\n    {{#if bmapReleasesAusCloud}}\n", "    {{#if bmapReleasesAusCloud}}\n"], [VORLAGE, "ReleasesFromCloud\"}}{{/if}}</p>\n    {{/if}}\n    {{/if}}\n", "ReleasesFromCloud\"}}{{/if}}</p>\n    {{/if}}\n"]] },
  // Kalt-Review 17.11.2026: In der Flex-Leiste staucht der Satz die Leiste (gemessen 47 auf 81 px bei 860 px).
  { satz: "rueckfall", ziel: ["[Struktur] der Hinweis steht unter der Ergebnisleiste, nicht in ihr"], ersetze: [[VORLAGE, "          </div>\n        </details>\n      {{/if}}\n    </div>\n    {{!-- stre-T-115", "          </div>\n        </details>\n      {{/if}}\n    {{!-- stre-T-115"], [VORLAGE, "ReleasesFromCloud\"}}{{/if}}</p>\n    {{/if}}\n    {{/if}}\n  {{/if}}", "ReleasesFromCloud\"}}{{/if}}</p>\n    {{/if}}\n    {{/if}}\n    </div>\n  {{/if}}"]] },
  { satz: "rueckfall", ziel: ["Tor 200 leer: die Cloud-Liste","Tor 200 leer: Quelle cloud"], ersetze: [[FENSTER, "        if (!Array.isArray(liste) || liste.length === 0) throw new Error(\"stream catalogue empty\")\n", ""]] },
  { satz: "rueckfall", ziel: ["Tor 200 leer: die Cloud-Liste","Tor 200 leer: Quelle cloud"], ersetze: [[FENSTER, "!Array.isArray(liste) || liste.length === 0)", "!Array.isArray(liste))"]] },
  { satz: "rueckfall", ziel: ["[Struktur] der Hinweis steht ohne Icon"], ersetze: [[VORLAGE, "<p class=\"bc-bmap-source-hint\">{{#if", "<p class=\"bc-bmap-source-hint\"><i class=\"fas fa-cloud\"></i> {{#if"]] },
  { satz: "rueckfall", ziel: ["BENEOS.Stream.ManifestDenied: in jeder Sprache, nicht leer, ohne Gedankenstrich"], ersetze: [["lang/de.json", "\"BENEOS.Stream.ManifestDenied\": \"Streaming ist", "\"BENEOS.Stream.ManifestDenied\": \"\", \"x\": \"Streaming ist"]] },
  { satz: "rueckfall", ziel: ["BENEOS.Cloud.Bmap.ReleasesFromCloud: in jeder Sprache, nicht leer, ohne Gedankenstrich"], ersetze: [["lang/en.json", "\"BENEOS.Cloud.Bmap.ReleasesFromCloud\": \"The streaming catalogue is not answering right now, so", "\"BENEOS.Cloud.Bmap.ReleasesFromCloud\": \"The streaming catalogue is not answering right now \u2014 so"]] },
  { satz: "rueckfall", ziel: ["abgewiesen: der lokalisierte Text"], ersetze: [[INSTALL, "  if (response.headers?.get?.(\"x-beneos-denied\") === \"1\") {\n", "  if (false) {\n"]] },
  { satz: "rueckfall", ziel: ["ohne Abweisung: das Manifest wird gelesen wie heute"], ersetze: [[INSTALL, "  if (response.headers?.get?.(\"x-beneos-denied\") === \"1\") {\n", "  if (response.headers?.get?.(\"x-beneos-denied\") !== \"0\") {\n"]] },
  // stre-T-130: bei 403 ein eigener Hinweistext, alle anderen Rueckfallgruende behalten den alten.
  { satz: "rueckfall", ziel: ["403: Meldung unveraendert, Status 403","502: Meldung unveraendert, Status 502"], ersetze: [[INSTALL, "    throw Object.assign(new Error(`stream catalogue unavailable (${response.status})`), { status: response.status })", "    throw new Error(`stream catalogue unavailable (${response.status})`)"]] },
  { satz: "rueckfall", ziel: ["403 zeigt den 403-Text"], ersetze: [[FENSTER, "        this._rueckfallStatus = e?.status ?? null\n", ""]] },
  // Kalt-Review 17.11.2026: eine Huelle im api-Objekt, die neu wirft, verliert den Status.
  // stre-T-208: frueher Strukturprobe in `rueckfall`, jetzt am api-Objekt nach `ready` gefahren.
  { satz: "einbau", ziel: ["api.listReleases: ein 403 kommt mit Status 403 beim Fenster an","api.listReleases: ein 502 kommt mit Status 502 beim Fenster an"], ersetze: [[EINSTIEG, "\n    listReleases,\n", "\n    listReleases: async () => { try { return await listReleases() } catch (e) { throw new Error(e?.message) } },\n"]] },
  { satz: "rueckfall", ziel: ["403, dann 502 im selben Fenster: der alte Text"], ersetze: [[FENSTER, "        this._rueckfallStatus = e?.status ?? null\n", "        this._rueckfallStatus ??= e?.status ?? null\n"]] },
  { satz: "rueckfall", ziel: ["Ausfall/404 zeigt weiter den alten Text","403, dann 502 im selben Fenster: der alte Text"], ersetze: [[FENSTER, "this._rueckfallStatus === 403", "this._rueckfallStatus >= 400"]] },
  { satz: "rueckfall", ziel: ["Ausfall/404 zeigt weiter den alten Text"], ersetze: [[FENSTER, "this._rueckfallStatus === 403", "this._rueckfallStatus !== 502"]] },
  { satz: "rueckfall", ziel: ["Quelle tor: kein 403-Text"], ersetze: [[FENSTER, "    return this.#releasesAusCloud() && this._rueckfallStatus === 403", "    return this._rueckfallStatus === 403"]] },
  { satz: "rueckfall", ziel: ["[Struktur] der Kontext reicht bmapRueckfallAbgewiesen durch"], ersetze: [[FENSTER, "        bmapRueckfallAbgewiesen: this.#rueckfallAbgewiesen(),", "        bmapRueckfallAbgewiesen: false,"]] },
  { satz: "rueckfall", ziel: ["[Struktur] cloud-window-v2.mjs: alle geschnittenen Stellen vorhanden"], ersetze: [[FENSTER, "  #rueckfallAbgewiesen() {", "  #rueckfallAbgewiesenAlt() {"], [FENSTER, "this.#rueckfallAbgewiesen(),", "this.#rueckfallAbgewiesenAlt(),"]] },
  { satz: "rueckfall", ziel: ["[Struktur] die Vorlage waehlt den 403-Text im Hinweisblock"], ersetze: [[VORLAGE, "{{#if bmapRueckfallAbgewiesen}}{{localize \"BENEOS.Cloud.Bmap.ReleasesFromCloudDenied\"}}{{else}}{{localize \"BENEOS.Cloud.Bmap.ReleasesFromCloud\"}}", "{{#if bmapRueckfallAbgewiesen}}{{localize \"BENEOS.Cloud.Bmap.ReleasesFromCloud\"}}{{else}}{{localize \"BENEOS.Cloud.Bmap.ReleasesFromCloudDenied\"}}"]] },
  { satz: "rueckfall", ziel: ["BENEOS.Cloud.Bmap.ReleasesFromCloudDenied: in jeder Sprache, nicht leer, ohne Gedankenstrich","en: der 403-Text im Wortlaut des Betreibers"], ersetze: [["lang/en.json", "\"BENEOS.Cloud.Bmap.ReleasesFromCloudDenied\": \"Your streaming", "\"BENEOS.Cloud.Bmap.ReleasesFromCloudDenied\": \"\", \"x\": \"Your streaming"]] },
  { satz: "rueckfall", ziel: ["403-Text und alter Text unterscheiden sich in jeder Sprache"], ersetze: [["lang/de.json", "\"BENEOS.Cloud.Bmap.ReleasesFromCloudDenied\": \"Dein Streaming-Zugang konnte nicht bestätigt werden,", "\"BENEOS.Cloud.Bmap.ReleasesFromCloudDenied\": \"Der Streaming-Katalog antwortet gerade nicht,"]] },
  // stre-T-128: fremde Flags beim Einbau. stre-T-686: die geprueften fremden
  // Leser falten, der Startlauf nimmt den Schluessel bei jedem Start heraus.
  { satz: "fremdflaggen", ziel: ["das Ziel in der Liste traegt den Schluessel"], ersetze: [[SETTINGS, "  const schluessel = encodeURIComponent(streamKey())\n", "  const schluessel = \"-\"\n"]] },
  { satz: "fremdflaggen", ziel: ["eigenes Flag stream.video wird schluesselfrei", "eigenes Flag einer eingebetteten Kachel wird schluesselfrei"], ersetze: [[INSTALL, "streamTargets, ns, fremd || (ns !== MODULE_ID ? ns : false))", "streamTargets, ns, ns)"]] },
  { satz: "fremdflaggen", ziel: ["ein fremdes Flag ausserhalb der Liste behaelt die Toradresse", "ein fremdes Flag ausserhalb der Liste: auch in einer Liste die Toradresse", "HTML unter einem fremden Flag bekommt die Toradresse, nicht Form (a)", "fremdes Flag der Szene behaelt die Toradresse", "fremdes Flag einer eingebetteten Kachel behaelt die Toradresse"], ersetze: [[INSTALL, "streamTargets, ns, fremd || (ns !== MODULE_ID ? ns : false))", "streamTargets, ns, fremd)"]] },
  { satz: "fremdflaggen", ziel: ["audiofile unter monks-active-tiles wird schluesselfrei"], ersetze: [[INSTALL, "    if (target) return fremd && !istFremdLeser(fremd) ? target : schluesselfreiAdresse(target)", "    if (target) return fremd ? target : schluesselfreiAdresse(target)"]] },
  { satz: "fremdflaggen", ziel: ["ein fremdes Flag ausserhalb der Liste behaelt die Toradresse", "fremdes Flag der Szene behaelt die Toradresse", "fremdes Flag einer eingebetteten Kachel behaelt die Toradresse"], ersetze: [[INSTALL, "    if (target) return fremd && !istFremdLeser(fremd) ? target : schluesselfreiAdresse(target)", "    if (target) return schluesselfreiAdresse(target)"]] },
  { satz: "fremdflaggen", ziel: ["eigenes Flag stream.video wird schluesselfrei", "gewoehnliches Feld texture.src wird schluesselfrei", "eigenes Flag einer eingebetteten Kachel wird schluesselfrei", "audiofile unter monks-active-tiles wird schluesselfrei"], ersetze: [[INSTALL, "    if (target) return fremd && !istFremdLeser(fremd) ? target : schluesselfreiAdresse(target)", "    if (target) return target"]] },
  { satz: "fremdflaggen", ziel: ["HTML unter einem fremden Flag bekommt die Toradresse, nicht Form (a)"], ersetze: [[INSTALL, "    return fremd ? mitTor : textSchluesselfrei(htmlSchluesselfrei(mitTor).html).text", "    return textSchluesselfrei(htmlSchluesselfrei(mitTor).html).text"]] },
  { satz: "fremdflaggen", ziel: ["ein fremdes Flag ausserhalb der Liste: auch in einer Liste die Toradresse"], ersetze: [[INSTALL, "value[i] = applyStreamAddresses(value[i], streamTargets, feld, fremd)", "value[i] = applyStreamAddresses(value[i], streamTargets, feld)"]] },
  { satz: "fremdflaggen", ziel: ["ein fremdes Flag ausserhalb der Liste behaelt die Toradresse", "fremdes Flag einer eingebetteten Kachel behaelt die Toradresse"], ersetze: [[INSTALL, "value[k] = applyStreamAddresses(value[k], streamTargets, k, fremd)", "value[k] = applyStreamAddresses(value[k], streamTargets, k)"]] },
  { satz: "fremdflaggen", ziel: ["das img-Feld bleibt auch unter einem fremden Flag oertlich"], ersetze: [[INSTALL, "    if (feld !== null && FELDER_NIE.has(feld)) {", "    if (!fremd && feld !== null && FELDER_NIE.has(feld)) {"]] },
  { satz: "fremdflaggen", ziel: ["Flags null brechen den Einbau nicht ab"], ersetze: [[INSTALL, "if (k === \"flags\" && value[k] && typeof value[k]", "if (k === \"flags\" && typeof value[k]"]] },
  { satz: "fremdflaggen", ziel: ["W6: unter einem fremden Flag bleibt auch ein tieferes eigenes Flag fremd"], ersetze: [[INSTALL, "fremd || (ns !== MODULE_ID ? ns : false)", "(ns !== MODULE_ID ? ns : false)"]] },
  { satz: "fremdflaggen", ziel: ["W6: eine Liste im img-Feld bleibt oertlich"], ersetze: [[INSTALL, "      value[i] = applyStreamAddresses(value[i], streamTargets, feld, fremd)\n", "      value[i] = applyStreamAddresses(value[i], streamTargets, null, fremd)\n"]] },
  // Der Startlauf (stre-T-686).
  { satz: "fremdflaggen", ziel: ["trocken: nichts geschrieben", "trocken: die alte Marke bleibt, wie sie ist"], ersetze: [[FREMD, "  if (trocken) {\n    await durchlaufen(bericht, true)\n", "  if (false) {\n    await durchlaufen(bericht, true)\n"]] },
  { satz: "fremdflaggen", ziel: ["trocken: nichts geschrieben"], ersetze: [[FREMD, "    if (teile.length && !trocken) await doc.updateEmbeddedDocuments(klasse, teile)\n", "    if (teile.length) await doc.updateEmbeddedDocuments(klasse, teile)\n"]] },
  { satz: "fremdflaggen", ziel: ["F-11b trocken schreibt nichts, der Lauf den Akteur genau einmal"], ersetze: [[FREMD, "      if (!trocken) await doc.update(eigen)\n", "      await doc.update(eigen)\n"]] },
  { satz: "fremdflaggen", ziel: ["trocken: eine Adresse gezaehlt", "der Bericht zaehlt eine Adresse", "Kachel: audiofile wird beneos://, das eigene Feld daneben bleibt", "F-11b zwei Adressen gezaehlt, Prototyp-Token und Effekt"], ersetze: [[FREMD, "  if (neu !== wert) { zahl.adressen++; return neu }\n", "  if (neu !== wert) { return neu }\n"]] },
  { satz: "fremdflaggen", ziel: ["trocken: HTML und der Namensraum ausserhalb der Liste als Rest gezaehlt", "nichts umzustellen: der Rest wird gezaehlt"], ersetze: [[FREMD, "  zahl.rest += schluesselStellen(wert)\n", ""]] },
  { satz: "fremdflaggen", ziel: ["trocken: HTML und der Namensraum ausserhalb der Liste als Rest gezaehlt"], ersetze: [[FREMD, "          if (!istFremdLeser(ns)) { bericht.rest += schluesselStellen(JSON.stringify(inhalt ?? null)); continue }\n", "          if (!istFremdLeser(ns)) continue\n"]] },
  { satz: "fremdflaggen", ziel: ["trocken: HTML und der Namensraum ausserhalb der Liste als Rest gezaehlt"], ersetze: [[FREMD, "of Object.entries(v)) {\n          if (ns === MODULE_ID) continue\n", "of Object.entries(v)) {\n"]] },
  { satz: "fremdflaggen", ziel: ["F-11b Kompendium und Vorlagen werden nicht geschrieben"], ersetze: [[FREMD, "  bericht.rest += vorlagenRest()\n", "  bericht.rest += vorlagenRest()\n  for (const pack of globalThis.game?.packs ?? []) for (const doc of await pack.getDocuments()) await dokumentLauf(doc, bericht, false)\n"]] },
  { satz: "fremdflaggen", ziel: ["Kachel: das eigene Flag wird nicht geschrieben", "W2: eigenes Flag im Prototyp-Token wird nicht geschrieben"], ersetze: [[FREMD, "          if (!istFremdLeser(ns)) { bericht", "          if (!istFremdLeser(ns) && ns !== MODULE_ID) { bericht"], [FREMD, "of Object.entries(v)) {\n          if (ns === MODULE_ID) continue\n", "of Object.entries(v)) {\n"]] },
  { satz: "fremdflaggen", ziel: ["Kachel: audiofile wird beneos://, das eigene Feld daneben bleibt", "das Geschriebene traegt keinen Schluessel"], ersetze: [[FREMD, "          aenderung[`${pfad}flags.${ns}`] = neu\n", "          aenderung[`${pfad}flags.${ns}`] = inhalt\n"]] },
  { satz: "fremdflaggen", ziel: ["Kachel: die Kennung steht im Teil", "F-11b Tiefe 3: er traegt seine Kennung"], ersetze: [[FREMD, "      teile.push({ ...a, _id: kind.id })\n", "      teile.push({ ...a })\n"]] },
  { satz: "fremdflaggen", ziel: ["Szene: nichts geschrieben, HTML und der andere Namensraum bleiben"], ersetze: [[FREMD, "          if (!zahl.adressen) continue\n", ""]] },
  { satz: "fremdflaggen", ziel: ["die alte Marke steht danach auf true", "nichts umzustellen: die alte Marke wird ohne Riegel gesetzt"], ersetze: [[FREMD, "    await alteMarkeSetzen(bericht)\n", ""]] },
  { satz: "fremdflaggen", ziel: ["die alte Marke steht danach auf true", "nichts umzustellen: die alte Marke wird ohne Riegel gesetzt"], ersetze: [[FREMD, "    await game.settings.set(MODULE_ID, SETTING.fremdflaggenZurueck, true)\n", ""]] },
  { satz: "fremdflaggen", ziel: ["die Zaehlzeile nennt keinen Schluessel und keine Adresse"], ersetze: [[FREMD, "${bericht.fehler} Fehler`)", "${bericht.fehler} Fehler ${streamKey()}`)"]] },
  { satz: "fremdflaggen", ziel: ["die Zaehlzeile steht da"], ersetze: [[FREMD, "  console.log(`Beneos Stream | Fremde Flags", "  console.debug(`Beneos Stream | Fremde Flags"]] },
  { satz: "fremdflaggen", ziel: ["der Riegel ist danach wieder frei"], ersetze: [[FREMD, "        await nachzugRiegelLoesen(marke)\n", ""]] },
  // Eine Weltmarke, die "erledigt" meldet, liesse den Rueckschrieb einer aelteren Fassung stehen.
  { satz: "fremdflaggen", ziel: ["zweiter Start: wieder gefaltet", "zweiter Start: gelaufen, nicht erledigt"], ersetze: [[FREMD, "  if (!streamKey()) { bericht.grund = \"ohne schluessel\"; return bericht }\n", "  if (!streamKey()) { bericht.grund = \"ohne schluessel\"; return bericht }\n  if (game.settings.get(MODULE_ID, SETTING.fremdflaggenZurueck) === true) { bericht.grund = \"erledigt\"; return bericht }\n"]] },
  { satz: "fremdflaggen", ziel: ["nichts umzustellen: Grund genannt", "W4: nur Fehler: der Riegel wird nicht genommen"], ersetze: [[FREMD, "    if (vorab.adressen === 0) {\n", "    if (false) {\n"]] },
  { satz: "fremdflaggen", ziel: ["nichts umzustellen: der Rest wird gezaehlt"], ersetze: [[FREMD, "      bericht.rest = vorab.rest\n", ""]] },
  { satz: "fremdflaggen", ziel: ["unlesbares Dokument: als Fehler gezaehlt"], ersetze: [[FREMD, "      bericht.fehler += vorab.fehler\n", ""]] },
  { satz: "fremdflaggen", ziel: ["Fehlschlag: als Fehler gezaehlt"], ersetze: [[FREMD, "    bericht.fehler++\n    console.warn(`Beneos Stream | Fremde Flags: ${wer(doc)} nicht geschrieben`)\n", "    console.warn(`Beneos Stream | Fremde Flags: ${wer(doc)} nicht geschrieben`)\n"]] },
  { satz: "fremdflaggen", ziel: ["W3: der Fehlschlag nennt Art und Kennung"], ersetze: [[FREMD, "    console.warn(`Beneos Stream | Fremde Flags: ${wer(doc)} nicht geschrieben`)\n", ""]] },
  { satz: "fremdflaggen", ziel: ["W3: die Meldung traegt nicht den Fehlertext"], ersetze: [[FREMD, "${wer(doc)} nicht geschrieben`)", "${wer(doc)} nicht geschrieben`, _e?.message)"]] },
  { satz: "fremdflaggen", ziel: ["Spieler: nichts geschrieben", "Spieler: Grund genannt", "Spieler: die alte Marke bleibt"], ersetze: [[FREMD, "  if (!globalThis.game?.user?.isGM) { bericht.grund = \"kein gm\"; return bericht }\n", ""]] },
  { satz: "fremdflaggen", ziel: ["Riegel besetzt: nichts geschrieben", "Riegel besetzt: Grund genannt"], ersetze: [[FREMD, "      if (!marke) { bericht.grund = \"riegel\"; return bericht }\n", ""]] },
  { satz: "fremdflaggen", ziel: ["ohne Schluessel: die alte Marke bleibt", "ohne Schluessel: Grund genannt"], ersetze: [[FREMD, "  if (!streamKey()) { bericht.grund = \"ohne schluessel\"; return bericht }\n", ""]] },
  { satz: "fremdflaggen", ziel: ["ohne Schluessel: nichts geschrieben"], ersetze: [[FREMD, "  if (!streamKey()) { bericht.grund = \"ohne schluessel\"; return bericht }\n", ""], [SETTINGS, "  if (!streamKey()) return url\n  if (typeof url !== \"string\" || istPlatzhalter(url)) return url\n", "  if (typeof url !== \"string\" || istPlatzhalter(url)) return url\n"]] },
  { satz: "fremdflaggen", ziel: ["fremdflaggenZurueck: nichts geschrieben", "fremdflaggenZurueck: als Trockenlauf"], ersetze: [[FREMD, "  return fremdflaggenFalten({ trocken: true })\n", "  return fremdflaggenFalten()\n"]] },
  { satz: "fremdflaggen", ziel: ["W2: fremdes Flag im Prototyp-Token wird beneos://"], ersetze: [[FREMD, "besuche(v, `${pfad}${k}.`, inListe", "besuche(v, ``, inListe"]] },
  { satz: "fremdflaggen", ziel: ["W2: fremdes Flag im Prototyp-Token wird beneos://", "F-11b zwei Adressen gezaehlt, Prototyp-Token und Effekt", "F-11b Lauf: Liste und Vorlage zaehlen als Rest"], ersetze: [[FREMD, "      besuche(v, `${pfad}${k}.`, inListe, tiefe + 1)\n", ""]] },
  { satz: "fremdflaggen", ziel: ["W2: ein fremdes Flag in einer Liste wird nicht geschrieben", "F-11b Lauf: Liste und Vorlage zaehlen als Rest"], ersetze: [[FREMD, "          if (inListe) { bericht.rest += zahl.adressen; continue }\n", ""]] },
  { satz: "fremdflaggen", ziel: ["F-11b Lauf: Liste und Vorlage zaehlen als Rest"], ersetze: [[FREMD, "if (Array.isArray(wert)) { for (const w of wert) besuche(w, pfad, true, tiefe + 1); return }", "if (Array.isArray(wert)) return"]] },
  { satz: "fremdflaggen", ziel: ["F-11b Tiefe 3: der Effekt unter dem Gegenstand wird beneos://", "F-11b Tiefe 3: er traegt seine Kennung"], ersetze: [[FREMD, "  if (tiefe >= TIEFE_KINDER) return\n", "  if (tiefe >= 1) return\n"]] },
  { satz: "fremdflaggen", ziel: ["F-11b Tiefe 3: der Effekt unter dem Gegenstand wird beneos://"], ersetze: [[FREMD, "    for (const kind of kinder) await kinderLauf(kind, bericht, trocken, tiefe + 1)\n", ""]] },
  { satz: "fremdflaggen", ziel: ["F-11b Lauf: Liste und Vorlage zaehlen als Rest"], ersetze: [[FREMD, "  bericht.rest += vorlagenRest()\n", ""]] },
  { satz: "fremdflaggen", ziel: ["F-11b Lauf: Liste und Vorlage zaehlen als Rest"], ersetze: [[FREMD, "const VORLAGEN = [\"monks-active-tiles\", \"tile-templates\"]", "const VORLAGEN = [\"monks-active-tiles\", \"tile-vorlagen\"]"]] },
  { satz: "fremdflaggen", ziel: ["F-11b trocken: dazu das Kompendium", "Kompendium nicht lesbar: als Fehler gezaehlt", "Kompendium nicht lesbar: die Warnung nennt das Kompendium"], ersetze: [[FREMD, "    await kompendienRest(bericht)\n", ""]] },
  // Kalt-Review W3: ein unlesbares Kompendium zaehlt als Fehler, mit Name, ohne Fehlertext.
  { satz: "fremdflaggen", ziel: ["Kompendium nicht lesbar: als Fehler gezaehlt"], ersetze: [[FREMD, "      bericht.fehler++\n      console.warn(`Beneos Stream | Fremde Flags: Kompendium", "      console.warn(`Beneos Stream | Fremde Flags: Kompendium"]] },
  { satz: "fremdflaggen", ziel: ["Kompendium nicht lesbar: die Warnung nennt das Kompendium"], ersetze: [[FREMD, "Kompendium ${pack?.collection ?? \"?\"} nicht gelesen`)", "Kompendium nicht gelesen`)"]] },
  { satz: "fremdflaggen", ziel: ["Kompendium nicht lesbar: kein Fehlertext in der Konsole"], ersetze: [[FREMD, "Kompendium ${pack?.collection ?? \"?\"} nicht gelesen`)", "Kompendium ${pack?.collection ?? \"?\"} nicht gelesen`, _e?.message)"]] },
  { satz: "fremdflaggen", ziel: ["W6: Kachel ohne Kennung wird nicht geschrieben", "W6: Kachel ohne Kennung zaehlt als Fehler"], ersetze: [[FREMD, "      if (!kind?.id) {\n", "      if (false) {\n"]] },
  { satz: "fremdflaggen", ziel: ["W3: die Kachel ohne Kennung wird mit dem Dokument gemeldet"], ersetze: [[FREMD, "        console.warn(`Beneos Stream | Fremde Flags: ${wer(doc)}, ${klasse} ohne Kennung nicht geschrieben`)\n", ""]] },
  // Einbau: Schritt 3 ruft den Startlauf (F-15) und loggt ohne Text (F-18).
  { satz: "einbau", ziel: ["ready: die Schluessellaeufe laufen je einmal, Altseiten, fremde Flags, eigene Flags, Register, Adressfelder", "F-18 Schritt 3 wirft: die Zeile traegt keinen Fehlertext"], ersetze: [[EINSTIEG, "    await fremdflaggenFalten()\n", ""]] },
  { satz: "einbau", ziel: ["ready: die Schluessellaeufe laufen je einmal, Altseiten, fremde Flags, eigene Flags, Register, Adressfelder", "F-18 Schritt 3 wirft: die Zeile traegt keinen Fehlertext"], ersetze: [[EINSTIEG, "    await fremdflaggenFalten()\n", "    await fremdflaggenZurueck()\n"]] },
  { satz: "einbau", ziel: ["ready: die Schluessellaeufe laufen je einmal, Altseiten, fremde Flags, eigene Flags, Register, Adressfelder"], ersetze: [[EINSTIEG, "    await altseitenUmstellen()\n", "    await flaggenUmstellen()\n    await altseitenUmstellen()\n"]] },
  { satz: "einbau", ziel: ["F-18 Schritt 3 wirft: die Zeile traegt keinen Fehlertext"], ersetze: [[EINSTIEG, "    console.log(\"Beneos Stream | Fremde Flags uebersprungen\")\n", "    console.log(`Beneos Stream | Fremde Flags uebersprungen: ${String(_err).slice(0, 140)}`)\n"]] },
  // zeichen: der Startlauf schreibt nie eine Toradresse zurueck.
  { satz: "zeichen", ziel: ["fremde Leser: der Startlauf schreibt keine Toradresse"], ersetze: [[FREMD, "  if (neu !== wert) { zahl.adressen++; return neu }\n", "  if (neu !== wert || wert.includes(\"://\")) { zahl.adressen++; return wert }\n"]] },
  // stre-T-686, Satz fremdleser: die Huelle beim Vorbereiten, das Schreibnetz, der Installer.
  { satz: "fremdleser", ziel: ["die Liste nennt monks-active-tiles und pin-cushion", "F-3 pin-cushion an der Notiz: vorbereitet Toradresse", "F-7 pin-cushion an der Notiz: gespeichert beneos://", "F-10 pin-cushion: beneos://"], ersetze: [[SETTINGS, "export const FREMD_LESER = Object.freeze([\"monks-active-tiles\", \"pin-cushion\"])", "export const FREMD_LESER = Object.freeze([\"monks-active-tiles\"])"]] },
  { satz: "fremdleser", ziel: ["F-1 vorbereitet: Toradresse mit dem Schluessel von heute", "T-810 Vorbedingung D: die Kachelaktion traegt vorbereitet den Schluessel", "F-3 files[].name: vorbereitet Toradresse", "F-3 pin-cushion an der Notiz: vorbereitet Toradresse", "F-3 Gegenstand: vorbereitet Toradresse", "F-3 Effekt: vorbereitet Toradresse", "F-3 eine Art ohne Leinwandfelder: vorbereitet Toradresse", "F-6 nach reset: der neue Schluessel", "F-14c alter Schluessel in der Quelle: vorbereitet der von heute", "F-9 getFlag liefert die Toradresse", "F-17 das Nachbardokument wird vorbereitet"], ersetze: [[LEINWAND, "  installFremdLeser()\n", ""]] },
  { satz: "fremdleser", ziel: ["F-14c alter Schluessel in der Quelle: vorbereitet der von heute"], ersetze: [[LEINWAND, "      const neu = leinwandAdresse(schluesselfreiAdresse(wert))\n", "      const neu = leinwandAdresse(wert)\n"]] },
  { satz: "fremdleser", ziel: ["F-2 ohne Schluessel: vorbereitet bleibt beneos://"], ersetze: [[SETTINGS, "  if (!istPlatzhalter(src) || !streamKey()) return src\n", "  if (!istPlatzhalter(src)) return src\n"]] },
  { satz: "fremdleser", ziel: ["F-5 lokaler Pfad unter monks-active-tiles bleibt", "F-5 HTML unter monks-active-tiles bleibt", "F-5 fremder Host unter monks-active-tiles bleibt"], ersetze: [[LEINWAND, "      const neu = leinwandAdresse(schluesselfreiAdresse(wert))\n", "      const neu = leinwandAdresse(\"beneos://\" + schluesselfreiAdresse(wert).split(\"://\").pop())\n"]] },
  { satz: "fremdleser", ziel: ["F-1 _source bleibt beneos://", "F-1 toObject traegt keinen Schluessel", "F-3 files[].name: Quelle frei", "F-3 pin-cushion: Quelle frei", "F-14c die Quelle bleibt bis zum Startlauf", "F-9 JSON von toObject ohne Schluessel"], ersetze: [[LEINWAND, "      if (flaggen[ns] === doc?._source?.flags?.[ns]) continue\n      setzeEin(flaggen, ns, 0)\n", "      setzeEin(doc._source?.flags ?? flaggen, ns, 0)\n"]] },
  { satz: "fremdleser", ziel: ["F-1 geteiltes Objekt: die Quelle bekommt keinen Schluessel"], ersetze: [[LEINWAND, "      if (flaggen[ns] === doc?._source?.flags?.[ns]) continue\n", ""]] },
  { satz: "fremdleser", ziel: ["F-1 vorbereitet: Toradresse mit dem Schluessel von heute", "F-3 files[].name: vorbereitet Toradresse", "F-9 getFlag liefert die Toradresse"], ersetze: [[LEINWAND, "    if (!wert || typeof wert !== \"object\") return\n    for (const kind of Object.keys(wert)) setzeEin(wert, kind, tiefe + 1)\n", "    if (!wert || typeof wert !== \"object\" || Array.isArray(wert)) return\n    for (const kind of Object.keys(wert)) setzeEin(wert, kind, tiefe + 1)\n"]] },
  { satz: "fremdleser", ziel: ["F-3 pin-cushion an der Notiz: vorbereitet Toradresse", "F-3 Gegenstand: vorbereitet Toradresse", "F-3 Effekt: vorbereitet Toradresse", "F-3 eine Art ohne Leinwandfelder: vorbereitet Toradresse"], ersetze: [[LEINWAND, "  for (const art of artenMitKlasse()) {\n    const proto", "  for (const art of artenMitKlasse().filter((a) => a in FLAGGEN_FELDER)) {\n    const proto"]] },
  { satz: "fremdleser", ziel: ["F-4 fremder Namensraum ausserhalb der Liste: vorbereitet unveraendert", "F-5 eigenes Flag: die fremde Huelle laesst es stehen"], ersetze: [[LEINWAND, "  for (const ns of FREMD_LESER) {\n    // Je Namensraum gefangen", "  for (const ns of Object.keys(doc?.flags ?? {})) {\n    // Je Namensraum gefangen"]] },
  { satz: "fremdleser", ziel: ["F-17 der Wurf bleibt in der Huelle", "F-17 das Nachbardokument wird vorbereitet"], ersetze: [[LEINWAND, "      try { fremdLeserVorbereiten(this) } catch (_) { /* das Vorbereiten geht vor */ }\n", "      fremdLeserVorbereiten(this)\n"], [LEINWAND, "  for (const ns of FREMD_LESER) {\n    // Je Namensraum gefangen: einer, der wirft, darf den anderen nicht mitnehmen.\n    try {\n      const flaggen = doc?.flags\n", "  const flaggen = doc?.flags\n  for (const ns of FREMD_LESER) {\n    try {\n"]] },
  { satz: "fremdleser", ziel: ["F-17 kein Fehlertext in der Konsole"], ersetze: [[LEINWAND, "      try { fremdLeserVorbereiten(this) } catch (_) { /* das Vorbereiten geht vor */ }\n", "      try { fremdLeserVorbereiten(this) } catch (_) { console.warn(\"Beneos Stream |\", String(_)) }\n"], [LEINWAND, "  for (const ns of FREMD_LESER) {\n    // Je Namensraum gefangen: einer, der wirft, darf den anderen nicht mitnehmen.\n    try {\n      const flaggen = doc?.flags\n", "  const flaggen = doc?.flags\n  for (const ns of FREMD_LESER) {\n    try {\n"]] },
  { satz: "fremdleser", ziel: ["F-7 verschachtelt: gespeichert beneos://", "F-7 flach: gespeichert beneos://", "F-7 halb flach: gespeichert beneos://", "F-7 mit ==: gespeichert beneos://", "F-7 pin-cushion an der Notiz: gespeichert beneos://", "F-7 eine Art ohne Leinwandfelder: gespeichert beneos://", "F-7 Kachel in der Szenenaenderung: gespeichert beneos://", "F-7 alter Schluessel in der Aenderung: gespeichert beneos://"], ersetze: [[LEINWAND, "    ...FREMD_LESER.map((ns) => [\"flags\", ns]),\n", ""]] },
  { satz: "fremdleser", ziel: ["F-8 fremder Namensraum ausserhalb der Liste: bleibt Toradresse"], ersetze: [[LEINWAND, "    ...FREMD_LESER.map((ns) => [\"flags\", ns]),\n", "    [\"flags\"],\n"]] },
  { satz: "fremdleser", ziel: ["F-7 flach: gespeichert beneos://", "F-7 halb flach: gespeichert beneos://"], ersetze: [[LEINWAND, "      const teile = k.split(\".\")\n", "      const teile = [k]\n"]] },
  { satz: "fremdleser", ziel: ["F-7 mit ==: gespeichert beneos://"], ersetze: [[LEINWAND, "const neu = [...pfad, ...teile.map((s) => (s.startsWith(\"==\") ? s.slice(2) : s))]", "const neu = [...pfad, ...teile]"]] },
  { satz: "fremdleser", ziel: ["F-7 Gegenwert: lokaler Pfad bleibt lokal"], ersetze: [[LEINWAND, "    const neu = schluesselfreiAdresse(wert, { zone: true })\n    if (neu === wert) return 0\n", "    const neu = wert.includes(\"://\") ? schluesselfreiAdresse(wert, { zone: true }) : `beneos://${wert}`\n    if (neu === wert) return 0\n"]] },
  { satz: "fremdleser", ziel: ["F-7 eine Art ohne Leinwandfelder: gespeichert beneos://", "F-7 Anlegen: monks-active-tiles wird beneos://"], ersetze: [[LEINWAND, "...Object.keys(EINGEBETTET), ...artenMitKlasse()])", "...Object.keys(EINGEBETTET)])"]] },
  { satz: "fremdleser", ziel: ["F-7 Anlegen: monks-active-tiles wird beneos://"], ersetze: [[LEINWAND, "  for (const ns of FREMD_LESER) falte(`flags.${ns}`, daten?.flags?.[ns])\n", ""]] },
  { satz: "fremdleser", ziel: ["F-7 Anlegen: der andere Namensraum bleibt aussen vor"], ersetze: [[LEINWAND, "  for (const ns of FREMD_LESER) falte(`flags.${ns}`, daten?.flags?.[ns])\n", "  for (const ns of Object.keys(daten?.flags ?? {})) falte(`flags.${ns}`, daten?.flags?.[ns])\n"]] },
  { satz: "fremdleser", ziel: ["F-10 monks-active-tiles: beneos://", "F-10 pin-cushion: beneos://", "F-10 unter monks-active-tiles bleibt es schluesselfrei, auch tiefer"], ersetze: [[INSTALL, "    if (target) return fremd && !istFremdLeser(fremd) ? target : schluesselfreiAdresse(target)", "    if (target) return fremd ? target : schluesselfreiAdresse(target)"]] },
  { satz: "fremdleser", ziel: ["F-10 anderer fremder Namensraum: Toradresse"], ersetze: [[INSTALL, "    if (target) return fremd && !istFremdLeser(fremd) ? target : schluesselfreiAdresse(target)", "    if (target) return schluesselfreiAdresse(target)"]] },
  { satz: "fremdleser", ziel: ["F-10 unter monks-active-tiles bleibt es schluesselfrei, auch tiefer"], ersetze: [[INSTALL, "fremd || (ns !== MODULE_ID ? ns : false)", "(ns !== MODULE_ID ? ns : false) || fremd"]] },
  // stre-T-802: der Schluesselwechsel bereitet alle Weltsammlungen neu vor.
  { satz: "fremdleser", ziel: ["T-802 nach dem Wechsel: Tagebuch, Karten und Nachricht tragen den neuen Schluessel","T-802 nach dem Wechsel: der alte steht nicht mehr darin","T-802 ohne Schluessel: vorbereitet wieder beneos://","T-802 Download-Betrieb: der Wechsel bereitet genauso neu vor"], ersetze: [[LEINWAND, "    for (const sammlung of [...weltSammlungen(), game.users]) {", "    for (const sammlung of [game.scenes, game.actors, game.playlists, game.items, game.tables, game.macros, game.users]) {"]] }, // eigene Siebenerliste statt weltSammlungen
  { satz: "fremdleser", ziel: ["T-802 nach dem Wechsel: Tagebuch, Karten und Nachricht tragen den neuen Schluessel","T-802 nach dem Wechsel: der alte steht nicht mehr darin","T-802 ohne Schluessel: vorbereitet wieder beneos://","T-802 Download-Betrieb: der Wechsel bereitet genauso neu vor"], ersetze: [[SETTINGS, "  return [g.journal, g.actors, g.items, g.tables, g.cards, g.messages, g.scenes, g.playlists, g.macros]", "  return [g.actors, g.items, g.tables, g.scenes, g.playlists, g.macros]"]] }, // Tagebuch, Karten, Nachrichten fehlen in der Liste
  { satz: "fremdleser", ziel: ["T-802 eine fremde Einstellung: nichts neu vorbereitet, der alte Schluessel bleibt","T-808 eine fremde Einstellung: Synth und Kompendium behalten den alten Schluessel"], ersetze: [[LEINWAND, "    if (!EINSTELLUNGEN.has(setting?.key)) return\n    for (const sammlung", "    for (const sammlung"]] }, // jede Einstellung setzt zurueck
  // stre-T-808: neuVorbereiten setzt synthetische Akteure und geladene Kompendien zurueck.
  { satz: "fremdleser", ziel: ["T-808 unverknuepfter Token: der synthetische Akteur traegt den neuen Schluessel","T-808 unverknuepfter Token: der alte steht nicht mehr darin","T-808 S-Weg: nach dem Basiswechsel traegt der synthetische Akteur die neue Basis","T-808 Menge: jeder der 2000 unverknuepften Token einmal zurueckgesetzt","T-808 ohne Schluessel: Synth und Kompendium vorbereitet wieder beneos://","T-808 Download-Betrieb: Synth und Kompendium genauso neu vorbereitet"], ersetze: [[LEINWAND, "        try { if (!t.isLinked && !t.isLazyDelta) t.delta?.reset() } catch (_) { fehler++ }", "        /* stre-T-808 sabotiert: kein Delta-Reset */"]] }, // kein Delta-Reset
  { satz: "fremdleser", ziel: ["T-808 Kompendium: das geladene Dokument traegt den neuen Schluessel","T-808 Kompendium: der alte steht nicht mehr darin"], ersetze: [[LEINWAND, "    for (const pack of game.packs ?? []) {", "    for (const pack of []) {"]] }, // kein Kompendium-Reset
  { satz: "fremdleser", ziel: ["T-808 Gegenprobe verknuepfter Token: kein Delta-Reset, nur der unverknuepfte"], ersetze: [[LEINWAND, "        try { if (!t.isLinked && !t.isLazyDelta) t.delta?.reset() } catch (_) { fehler++ }", "        try { t.delta?.reset() } catch (_) { fehler++ }"]] }, // auch verknuepfte Token
  { satz: "fremdleser", ziel: ["T-808 Vorbedingung: der synthetische Akteur traegt vorbereitet den Schluessel","T-810 Vorbedingung: das Formular traegt den Schluessel unter der alten Basis","T-810 Vorbedingung: der Akteur ist neu vorbereitet (neue Basis)"], ersetze: [[LEINWAND, "  \"Actor\": [\"img\"],", "  \"Actor\": [],"]] }, // Akteursbild nicht vorbereitet
  { satz: "fremdleser", ziel: ["T-810 fremd bytegleich: fremder Host","T-810 fremd bytegleich: Doppelgaenger der Zone"], ersetze: [[SETTINGS, "  if (!host || (host !== streamHost() && !(zone && erlaubteBasis(`https://${host}`)))) return url", "  if (!host) return url"]] }, // Netz faltet auch fremde Hosts
  { satz: "fremdleser", ziel: ["T-810 A: altes Formular nach Basiswechsel wird beneos://","T-810 B: Basis und Schluessel gewechselt, altes Formular wird beneos://","T-810 D: alte Kachelaktion nach Basiswechsel wird beneos://","T-808 S-Weg: der alte vorbereitete Wert wird im Netz gefaltet (stre-T-810)"], ersetze: [[SETTINGS, "  if (!host || (host !== streamHost() && !(zone && erlaubteBasis(`https://${host}`)))) return url", "  if (!host || host !== streamHost()) return url"]] }, // stre-T-810 Zonen-Schalter ignoriert
  { satz: "fremdleser", ziel: ["T-810 A: altes Formular nach Basiswechsel wird beneos://","T-810 B: Basis und Schluessel gewechselt, altes Formular wird beneos://","T-808 S-Weg: der alte vorbereitete Wert wird im Netz gefaltet (stre-T-810)"], ersetze: [[LEINWAND, "      const nachher = schluesselfreiAdresse(vorher, { zone: true })", "      const nachher = schluesselfreiAdresse(vorher)"]] }, // stre-T-810 schreibFelder ohne Zone
  { satz: "fremdleser", ziel: ["T-810 A: altes Formular nach Basiswechsel wird beneos://","T-810 B: Basis und Schluessel gewechselt, altes Formular wird beneos://","T-810 Gegenprobe A: frisches Formular wird beneos://","T-810 Gegenprobe C: nur Schluesselwechsel, altes Formular wird beneos://","T-808 S-Weg: das Netz faltet den gespeicherten Wert, kein Schluessel","T-808 S-Weg: gespeichert wird beneos://"], ersetze: [[LEINWAND, "      const nachher = schluesselfreiAdresse(vorher, { zone: true })", "      const nachher = vorher"]] }, // stre-T-810 Feldnetz faltet nicht
  { satz: "fremdleser", ziel: ["T-810 D: alte Kachelaktion nach Basiswechsel wird beneos://"], ersetze: [[LEINWAND, "    const neu = schluesselfreiAdresse(wert, { zone: true })", "    const neu = schluesselfreiAdresse(wert)"]] }, // stre-T-810 falteAlles ohne Zone
  { satz: "fremdleser", ziel: ["T-810 fremd bytegleich: Doppelgaenger der Zone"], ersetze: [[SETTINGS, "  if (!host || (host !== streamHost() && !(zone && erlaubteBasis(`https://${host}`)))) return url", "  if (!host || (host !== streamHost() && !(zone && host.toLowerCase().includes(\"beneos.stream\")))) return url"]] }, // stre-T-810 Zone als Teilzeichenkette statt erlaubteBasis
  { satz: "fremdleser", ziel: ["T-810 fremd bytegleich: Nachbar ohne Punkt"], ersetze: [[SETTINGS, "  if (!host || (host !== streamHost() && !(zone && erlaubteBasis(`https://${host}`)))) return url", "  if (!host || (host !== streamHost() && !(zone && host.toLowerCase().endsWith(GATE_ZONE)))) return url"]] }, // stre-T-810 Endung ohne Punktgrenze (Kalt-Review)
  { satz: "html", ziel: ["H22b fruehere Basis neben wandelbarem Eintrag: Altseiten-Pruefung gilt","H22b fruehere Basis: data-beneos-srcset traegt fuer sie die Maske","H23 a href: Altseiten-Pruefung gilt","H23 source srcset: Altseiten-Pruefung gilt","H23 img src: die Maske, kein data-beneos-src","H23 img Fragment: die Maske, kein data-beneos-src","H23 img data-beneos-src: faellt weg, src bleibt"], ersetze: [[SETTINGS, "export function schluesselfreiAdresse(url, { zone = false } = {}) {", "export function schluesselfreiAdresse(url, { zone = true } = {}) {"]] }, // stre-T-810 Vorgabe an: HTML-Netz faltet still mit (T-153)
  { satz: "fremdleser", ziel: ["T-808 Menge: jeder der 2000 unverknuepften Token einmal zurueckgesetzt"], ersetze: [[LEINWAND, "    for (const szene of game.scenes ?? []) {", "    for (const szene of [...(game.scenes ?? []).slice(0, 1), ...(game.scenes ?? []).slice(0, -1)]) {"]] }, // erste Szene doppelt, letzte fehlt, Summe bleibt 2000
  { satz: "fremdleser", ziel: ["T-808 Fehlschlaege: genau eine Warnung mit der Zahl 3"], ersetze: [[LEINWAND, "    if (fehler > 0) console.warn(`Beneos Stream | Neuvorbereiten: ${fehler} Dokumente oder Token nicht neu vorbereitet`)", "    /* stre-T-808 sabotiert: keine Zaehlung gemeldet */"]] }, // Zaehlung entfernt
  { satz: "fremdleser", ziel: ["T-808 Fehlschlaege: ohne Fehlschlag keine Warnung"], ersetze: [[LEINWAND, "    if (fehler > 0) console.warn(`Beneos Stream | Neuvorbereiten: ${fehler} Dokumente oder Token nicht neu vorbereitet`)", "    if (fehler >= 0) console.warn(`Beneos Stream | Neuvorbereiten: ${fehler} Dokumente oder Token nicht neu vorbereitet`)"]] }, // Warnung auch ohne Fehlschlag
  { satz: "fremdleser", ziel: ["T-811 neues Zeichen: der synthetische Akteur zieht nach","T-811 Abweisung: der synthetische Akteur faellt auf den Schluessel"], ersetze: [[LEINWAND, "      try { if (!tk.isLinked && !tk.isLazyDelta && tk.delta?.syntheticActor) besuche(\"Actor\", tk.delta.syntheticActor) } catch (_) { /* naechster Token */ }\n", ""]] }, // stre-T-811 Synth-Schleife weg
  { satz: "fremdleser", ziel: ["T-811 neues Zeichen: das geladene Kompendiumdokument zieht nach","T-811 Abweisung: das Kompendiumdokument faellt auf den Schluessel"], ersetze: [[LEINWAND, "    for (const d of pack?.contents ?? []) besuche(d?.documentName ?? pack?.documentName, d)\n", ""]] }, // stre-T-811 Pack-Schleife weg
  { satz: "fremdleser", ziel: ["T-811 ein nicht geladenes Pack wird vom Zeichentakt nicht geladen"], ersetze: [[LEINWAND, "    for (const d of pack?.contents ?? []) besuche(d?.documentName ?? pack?.documentName, d)\n", "    for (const d of (pack?.getDocuments?.(), pack?.contents ?? [])) besuche(d?.documentName ?? pack?.documentName, d)\n"]] }, // stre-T-811 Pack wird geladen
  { satz: "fremdleser", ziel: ["T-811 ein noch nicht gebautes Delta (Foundry 14) baut der Zeichentakt nicht"], ersetze: [[LEINWAND, "if (!tk.isLinked && !tk.isLazyDelta && tk.delta?.syntheticActor)", "if (!tk.isLinked && tk.delta?.syntheticActor)"]] }, // stre-T-811 lazy Delta im Takt gebaut
  { satz: "fremdleser", ziel: ["T-811 ein noch nicht gebautes Delta baut auch das Neuvorbereiten nicht"], ersetze: [[LEINWAND, "if (!t.isLinked && !t.isLazyDelta) t.delta?.reset()", "if (!t.isLinked) t.delta?.reset()"]] }, // stre-T-811 lazy Delta im Neuvorbereiten gebaut
  { satz: "fremdleser", ziel: ["T-811 Gegenprobe: der Weltakteur zieht auf das neue Zeichen nach"], ersetze: [[LEINWAND, "    for (const doc of sammlung ?? []) besuche(art, doc)\n", ""]] }, // stre-T-811 Weltsammlungen weg
  // stre-T-834: der Wechsel leitet die Adressen aus `_source` neu ab, ohne reset().
  { satz: "fremdleser", ziel: ["T-834 Tempo Schluessel A nach B: kein reset() an Welt- und Kompendiumdokumenten","T-834 Tempo Basis gate nach gate2: kein reset() an Welt- und Kompendiumdokumenten","T-834 Tempo Schluessel entfernt: kein reset() an Welt- und Kompendiumdokumenten","T-834 Tempo Download-Betrieb: kein reset() an Welt- und Kompendiumdokumenten"], ersetze: [[LEINWAND, "      for (const d of sammlung ?? []) fehler += neuAbleiten(d)\n", "      for (const d of sammlung ?? []) { try { d.reset() } catch (_) { fehler++ } }\n"]] }, // stre-T-834 Welt wieder per reset()
  { satz: "fremdleser", ziel: ["T-834 Tempo Schluessel A nach B: kein reset() an Welt- und Kompendiumdokumenten","T-834 Tempo Basis gate nach gate2: kein reset() an Welt- und Kompendiumdokumenten"], ersetze: [[LEINWAND, "      for (const d of pack?.contents ?? []) fehler += neuAbleiten(d, d?.documentName ?? pack?.documentName)\n", "      for (const d of pack?.contents ?? []) { try { d.reset() } catch (_) { fehler++ } }\n"]] }, // stre-T-834 Kompendium wieder per reset()
  { satz: "fremdleser", ziel: ["T-834 Gleichwert Basis gate nach gate2: Welt und Kompendium wie nach reset()"], ersetze: [[LEINWAND, "      for (const d of pack?.contents ?? []) fehler += neuAbleiten(d, d?.documentName ?? pack?.documentName)\n", ""]] }, // stre-T-834 Kompendium faellt aus
  { satz: "fremdleser", ziel: ["T-834 Gleichwert Basis gate nach gate2: Welt und Kompendium wie nach reset()","T-834 Gleichwert Schluessel entfernt: Welt und Kompendium wie nach reset()","T-834 eingebettet Basis: Kachel und Gegenstand tragen die neue Basis"], ersetze: [[LEINWAND, "      ziel[letztes] = q[letztes]\n", ""]] }, // stre-T-834 kein Wiederherstellen aus _source
  { satz: "fremdleser", ziel: ["T-834 Gleichwert Basis gate nach gate2: Welt und Kompendium wie nach reset()","T-834 eingebettet Basis: Kachel und Gegenstand tragen die neue Basis"], ersetze: [[LEINWAND, "      flaggen[ns] = tiefeKopie(quelle.flags[ns])\n", ""]] }, // stre-T-834 fremde Flags nicht neu kopiert
  { satz: "fremdleser", ziel: ["T-834 eingebettet Schluessel: Kachel und Gegenstand tragen den neuen","T-834 eingebettet Basis: Kachel und Gegenstand tragen die neue Basis"], ersetze: [[LEINWAND, "    for (const kind of kinder) fehler += neuAbleiten(kind, kind?.documentName ?? unterart, tiefe + 1)\n", ""]] }, // stre-T-834 eingebettete Dokumente fehlen
  { satz: "fremdleser", ziel: ["T-834 Gleichwert Schluessel A nach B: Welt und Kompendium wie nach reset()","T-834 Gleichwert Download-Betrieb: Welt und Kompendium wie nach reset()"], ersetze: [[LEINWAND, "    if (felder?.length) leinwandFelder(art, doc, felder)\n", ""]] }, // stre-T-834 die Huelle laeuft nach dem Wiederherstellen nicht
  { satz: "fremdleser", ziel: ["T-834 Tempo Schluessel A nach B: kein reset() an Welt- und Kompendiumdokumenten","T-834 Tempo Schluessel entfernt: kein reset() an Welt- und Kompendiumdokumenten"], ersetze: [[LEINWAND, "  if (istPlatzhalter(wert)) return true\n", ""]] }, // stre-T-834 die schluesselfreie Form gilt nicht als Adresse, jedes Dokument faellt auf reset()
  { satz: "fremdleser", ziel: ["T-834 Vorbedingung eingebettet: Kachel und Gegenstand tragen den alten Schluessel"], ersetze: [[LEINWAND, "  \"Item\": [\"img\"],", "  \"Item\": [],"]] }, // stre-T-834 Gegenstandsbild nicht vorbereitet
  { satz: "fremdleser", ziel: ["T-834 Foundry 14: ein noch nicht gebautes Delta baut auch das Neuableiten nicht"], ersetze: [[LEINWAND, "    if (unterart === \"ActorDelta\") continue\n", ""]] }, // stre-T-834 Delta beim Neuableiten gelesen
  { satz: "fremdleser", ziel: ["T-834 abgeleitet: ein Feld ohne Adresse in der Quelle bleibt bytegleich"], ersetze: [[LEINWAND, "        if (istAdresse(vorbereitet)) abgeleitet = true\n        continue\n", ""], [LEINWAND, "      if (vorbereitet !== q[letztes] && !istAdresse(vorbereitet)) continue\n", ""]] }, // stre-T-834 jeder Quellwert wird zurueckgeschrieben
  { satz: "fremdleser", ziel: ["T-834 Foundry 14: ein faules Token mit abgeleiteter Ringadresse wird nicht zurueckgesetzt"], ersetze: [[LEINWAND, "    if (abgeleitet && doc.isLazyDelta !== true) {", "    if (abgeleitet) {"]] }, // stre-T-834 faules Delta ueber reset() gebaut
  { satz: "fremdleser", ziel: ["T-834 Effekt: ein vorbereiteter Wert ohne Adresse ueber einer Adressquelle bleibt stehen"], ersetze:[[LEINWAND, "      if (vorbereitet !== q[letztes] && !istAdresse(vorbereitet)) continue\n", ""]] }, // stre-T-834 Effektwert wird ueberschrieben
  { satz: "fremdleser", ziel: ["T-834 abgeleitete Adresse Schluessel A nach B: der Avatar gleicht dem reset()-Zwilling","T-834 abgeleitete Adresse Basis gate nach gate2: der Avatar gleicht dem reset()-Zwilling","T-834 abgeleitete Adresse Schluessel entfernt: der Avatar gleicht dem reset()-Zwilling"], ersetze: [[LEINWAND, "        if (istAdresse(vorbereitet)) abgeleitet = true\n", ""]] }, // stre-T-834 abgeleitete Adresse ohne reset()
  { satz: "fremdleser", ziel: ["T-834 fremde Einstellung: Kachel und Gegenstand behalten den alten Schluessel"], ersetze: [[LEINWAND, "    if (!EINSTELLUNGEN.has(setting?.key)) return\n    for (const sammlung", "    for (const sammlung"]] }, // stre-T-834 jede Einstellung leitet neu ab
  { satz: "fremdleser", ziel: [
    ...["Schluessel A nach B", "Basis gate nach gate2", "Schluessel entfernt"].flatMap((fall) => ["frei", "altSchluessel"].flatMap((form) => [
      `T-854 Effektadresse ${form}, ${fall}: der Akteur gleicht dem reset()-Zwilling`,
      `T-854 Verzauberung ${form}, ${fall}: der eingebettete Gegenstand gleicht dem reset()-Zwilling`])),
    "T-854 Wurf beim Lesen von overrides: genau ein reset(), gleich dem Zwilling","T-854 Token mit Effekt: das Bild bleibt der Effektwert"], ersetze: [[LEINWAND, "    if (doc.isLazyDelta !== true && effektAufLeinwand(doc, art)) {", "    if (false) {"]] }, // stre-T-854 Effektadresse wird mit der Quelle ueberschrieben
  { satz: "fremdleser", ziel: ["T-854 faules Delta mit Effekt auf img: kein reset()"], ersetze: [[LEINWAND, "    if (doc.isLazyDelta !== true && effektAufLeinwand(doc, art)) {", "    if (effektAufLeinwand(doc, art)) {"]] }, // stre-T-854 faules Delta ueber den Effektzweig gebaut
  { satz: "fremdleser", ziel: ["T-854 Verzauberung frei, Schluessel A nach B: der eingebettete Gegenstand gleicht dem reset()-Zwilling","T-854 Verzauberung altSchluessel, Basis gate nach gate2: der eingebettete Gegenstand gleicht dem reset()-Zwilling"], ersetze: [[LEINWAND, "const unterarten = EFFEKT_DURCH_ELTERN[art] ?? []", "const unterarten = []"]] }, // stre-T-854 Verzauberung zaehlt nicht beim Akteur
  { satz: "fremdleser", ziel: ["T-854 Token mit Effekt: die Szene bekommt kein reset(), nur das Token, und kein faules Delta wird gebaut"], ersetze: [[LEINWAND, "Object.freeze({ \"Actor\": Object.freeze([\"Item\"]) })", "Object.freeze({ \"Actor\": Object.freeze([\"Item\"]), \"Scene\": Object.freeze([\"Token\"]) })"]] }, // stre-T-854 Token-Effekt setzt die ganze Szene zurueck
  { satz: "fremdleser", ziel: ["T-854 Gegenwert: eine Verzauberung ohne Adresse fuehrt nicht in reset()"], ersetze: [[LEINWAND, "    if (istAdresse(anPfad(doc._source, pfad)) || istAdresse(anPfad(doc, pfad))) return true\n", "    return true\n"]] }, // stre-T-854 jede Verzauberung fuehrt in reset()
  { satz: "fremdleser", ziel: ["T-854 Wurf beim Lesen von overrides: genau ein reset(), gleich dem Zwilling"], ersetze: [[LEINWAND, "  } catch (_) { return true }\n", "  } catch (_) { return false }\n"]] }, // stre-T-854 Wurf zaehlt als kein Effekt
  { satz: "fremdleser", ziel: ["T-854 Gegenwert: ein Effekt auf einem Feld ohne Leinwand fuehrt nicht in reset()"], ersetze: [[LEINWAND, "  if (!ueber || typeof ueber !== \"object\") return false\n", "  if (ueber && typeof ueber === \"object\" && Object.keys(ueber).length) return true\n  if (!ueber || typeof ueber !== \"object\") return false\n"]] }, // stre-T-854 jeder Effekt fuehrt in reset()
  { satz: "fremdleser", ziel: ["T-854 Gegenwert: das Bild traegt trotzdem den neuen Schluessel"], ersetze: [[LEINWAND, "      doc.reset()\n      return 0\n    }\n    const klasse = doc.constructor", "      doc.reset()\n      return 0\n    }\n    if (doc.overrides && Object.keys(doc.overrides).length) return 0\n    const klasse = doc.constructor"]] }, // stre-T-854 ein Effekt ohne Leinwandtreffer haelt das Neuableiten an
  { satz: "fremdleser", ziel: ["T-854 lokale Quelle, Verzauberung mit Adresse: der Gegenstand gleicht dem reset()-Zwilling"], ersetze: [[LEINWAND, " || istAdresse(anPfad(doc, pfad))) return true\n", ") return true\n"]] }, // stre-T-854 nur die Quelle zaehlt, die Verzauberung mit Adresse faellt
  { satz: "fremdleser", ziel: ["T-854 Gegenwert: die Verzauberung ohne Adresse bleibt stehen"], ersetze: [[LEINWAND, "    if (istAdresse(anPfad(doc._source, pfad)) || istAdresse(anPfad(doc, pfad))) return true\n", "    return true\n"], [LEINWAND, "const unterarten = EFFEKT_DURCH_ELTERN[art] ?? []", "const unterarten = []"]] }, // stre-T-854 der Gegenstand allein bekommt reset() und verliert die Verzauberung
  { satz: "fremdleser", ziel: ["T-855 Effekthuelle: ein Effekt mit Platzhalter auf img traegt vorbereitet die Toradresse","T-855 zwei Phasen wie Foundry 14: die zweite laesst die Toradresse stehen","T-855 Schluessel A nach B: der Effektwert traegt den neuen Schluessel"], ersetze: [[LEINWAND, "        try { effektFelder(art, this, felder) } catch", "        try { 0 } catch"]] }, // stre-T-855 Effekthuelle aus
  { satz: "fremdleser", ziel: ["T-855 Effekthuelle: ein Effekt mit Platzhalter auf img traegt vorbereitet die Toradresse"], ersetze: [[LEINWAND, "        const r = effekteVorher.apply(this, args)\n        try { effektFelder(art, this, felder) } catch (_) { /* ein Feld darf die Vorbereitung nicht aufhalten */ }\n", "        try { effektFelder(art, this, felder) } catch (_) { /* ein Feld darf die Vorbereitung nicht aufhalten */ }\n        const r = effekteVorher.apply(this, args)\n"]] }, // stre-T-855 Huelle vor den Effekten statt danach
  { satz: "fremdleser", ziel: ["T-855 Effekthuelle: ein Effekt mit Platzhalter auf img traegt vorbereitet die Toradresse"], ersetze: [[LEINWAND, "    if (typeof proto.applyActiveEffects === \"function\" && !Object.hasOwn(proto, MARKE_EFFEKT)) {", "    if (false) {"]] }, // stre-T-855 keine Klasse gewickelt
  // stre-T-686 im Satz export: unter den geprueften fremden Lesern falten statt heilen.
  { satz: "export", ziel: ["F-14 monks-active-tiles mit beneos:// wird nicht geheilt", "F-14b fremder Schluessel: gespeichert beneos://", "F-14b eigener Schluessel: gespeichert beneos://", "F-14b die eingebettete Kachel faltet mit", "F-14b nur eigener Schluessel: auch dann gefaltet"], ersetze: [[EXPORT, "istFremdLeser(ns) ? falteWert(inhalt, zahl, 0) : heileWert(inhalt, zahl, 0)", "heileWert(inhalt, zahl, 0)"]] },
  { satz: "export", ziel: ["F-14 der andere fremde Namensraum heilt wie bisher"], ersetze: [[EXPORT, "istFremdLeser(ns) ? falteWert(inhalt, zahl, 0) : heileWert(inhalt, zahl, 0)", "falteWert(inhalt, zahl, 0)"]] },
  { satz: "export", ziel: ["F-14b nur eigener Schluessel: auch dann gefaltet"], ersetze: [[EXPORT, "    return zahl.n > 0 || schluesselStellen(JSON.stringify(wert)) > 0\n", "    return zahl.n > 0\n"]] },
  { satz: "export", ziel: ["F-14b der lokale Pfad daneben bleibt"], ersetze: [[EXPORT, "    const neu = schluesselfreiAdresse(wert)\n    if (neu !== wert) { zahl.n++; return neu }\n", "    const neu = wert.includes(\"://\") ? schluesselfreiAdresse(wert) : `beneos://${wert}`\n    if (neu !== wert) { zahl.n++; return neu }\n"]] },
  { satz: "export", ziel: ["F-14b das zweite update schreibt nichts (kein Pingpong)"], ersetze: [[EXPORT, "    if (neu !== wert) { zahl.n++; return neu }\n    if (istPlatzhalter(wert)) return wert\n", "    zahl.n++\n    if (neu !== wert) return neu\n    if (istPlatzhalter(wert)) return wert\n"]] },
  // Kalt-Review W1: HTML unter einem geprueften fremden Leser heilt, ganze Werte bleiben gefaltet.
  { satz: "export", ziel: ["fremder Leser: HTML nach dem Rundlauf wie vorher", "fremder Leser: der ganze Wert daneben bleibt beneos://"], ersetze: [[EXPORT, "    return heileWert(wert, zahl, tiefe)\n  }\n  if (tiefe > 40", "    return wert\n  }\n  if (tiefe > 40"]] },
  { satz: "export", ziel: ["fremder Leser: der ganze Wert daneben bleibt beneos://"], ersetze: [[EXPORT, "    if (istPlatzhalter(wert)) return wert\n", ""]] },
  { satz: "fremdflaggen", ziel: ["W5: der Ruecklauf haelt den Riegel unter seinem Zweck"], ersetze: [[FREMD, "nachzugRiegelNehmen(RUECKLAUF_ZWECK)", "nachzugRiegelNehmen()"]] },
  { satz: "fremdflaggen", ziel: ["W5: der Ruecklauf haelt den Riegel unter seinem Zweck"], ersetze: [[SETTINGS, "${zweck ? `|${zweck}` : \"\"}", ""]] },
  { satz: "fremdflaggen", ziel: ["W5: das Abwarten ist exportiert"], ersetze: [[SETTINGS, "export async function nachzugRiegelNehmenNachRuecklauf(", "async function nachzugRiegelNehmenNachRuecklauf("]] },
  { satz: "fremdflaggen", ziel: ["W5: haelt der Ruecklauf den Riegel, bekommt der Nachzug ihn danach"], ersetze: [[SETTINGS, "  while (riegelZweck(lies()) === RUECKLAUF_ZWECK && Date.now() - beginn < frist) {\n", "  while (false) {\n"]] },
  { satz: "fremdflaggen", ziel: ["W5: die Frist begrenzt das Warten"], ersetze: [[SETTINGS, "Date.now() - beginn < frist) {\n", "Date.now() - beginn < frist + 2000) {\n"]] },
  { satz: "fremdflaggen", ziel: ["W5: haelt ein anderer Nachzug den Riegel, wird nur einmal gefragt"], ersetze: [[SETTINGS, "  if (riegelZweck(lies()) !== RUECKLAUF_ZWECK) return \"\"\n", ""]] },
  { satz: "fremdflaggen", ziel: ["W5: haelt ein anderer Nachzug den Riegel, bleibt es beim Absagen"], ersetze: [[SETTINGS, "  if (riegelZweck(lies()) !== RUECKLAUF_ZWECK) return \"\"\n", "  if (riegelZweck(lies()) !== RUECKLAUF_ZWECK) return \"sabotiert\"\n"]] },
  { satz: "fremdflaggen", ziel: ["W5: endet der Ruecklauf nicht in der Frist, sagt der Nachzug ab"], ersetze: [[SETTINGS, "gab den Riegel nicht frei\")\n    return \"\"\n", "gab den Riegel nicht frei\")\n    return \"sabotiert\"\n"]] },
  { satz: "fremdflaggen", ziel: ["W5: das Ende der Frist wird gemeldet"], ersetze: [[SETTINGS, "    console.warn(\"Beneos Stream | Adressnachzug: der Ruecklauf der fremden Flags gab den Riegel nicht frei\")\n", ""]] },
  { satz: "fremdflaggen", ziel: ["W7: der Nachzug wartet den Ruecklauf ab und nimmt danach den Riegel"], ersetze: [[SETTINGS, "  const marke = await nachzugRiegelNehmenNachRuecklauf()\n", "  const marke = await nachzugRiegelNehmen()\n"]] },
  { satz: "fremdflaggen", ziel: ["W7: der Schluesselwechsel startet den Nachzug"], ersetze: [[SETTINGS, "await game.settings.set(MODULE_ID, SETTING.key, String(daten.stream_key))", "void 0"]] },
  // stre-T-801: der billige Vorabtest beim Start, ohne den Schutz zu schwaechen.
  { satz: "fremdflaggen", ziel: ["T-801 ohne Fund: kein Klon an Dokument und Kind"], ersetze: [[FREMD, "  rohZaehlen(doc._source ?? doc.toObject(), zahl, ohne)\n", "  rohZaehlen(doc.toObject(), zahl, ohne)\n"]] }, // V1 Vorabtest klont wieder
  { satz: "fremdflaggen", ziel: ["T-801 ohne Doppelpunkt: kein URL gebaut"], ersetze: [[FREMD, "  if (!wert.includes(\":\")) return wert\n", ""]] }, // V2 ohne Doppelpunkt-Vorbedingung
  { satz: "fremdflaggen", ziel: ["T-801 Toradresse ohne Schraegstriche wird gefunden und schluesselfrei"], ersetze: [[FREMD, "if (!wert.includes(\":\")) return wert", "if (!wert.includes(\"://\")) return wert"]] }, // V3 Vorbedingung zu streng
  { satz: "fremdflaggen", ziel: ["T-801 Adresse in einer Liste ohne Punktpfad: Rest, kein Riegel, nichts geschrieben"], ersetze: [[FREMD, "  if (Array.isArray(wert)) { for (const w of wert) rohZaehlen(w, zahl, ohne, true, tiefe + 1); return }", "  if (Array.isArray(wert)) return"]] }, // V4 Vorabtest ueberspringt Listen
  { satz: "fremdflaggen", ziel: ["T-801 Kachel mit Schluessel: beide Kacheln werden beneos://","T-801 Kachel mit Schluessel: zwei Adressen","T-801 frueherer Schluessel im Effekt (Tiefe 3) wird beneos://","T-801 Tiefe 3: eine Adresse"], ersetze: [[FREMD, "        zaehle(v[ns], z)", "        void zaehle"]] }, // V5 geprueften Leser nicht gezaehlt
  { satz: "fremdflaggen", ziel: ["T-801 Kachel mit Schluessel: beide Kacheln werden beneos://"], ersetze: [[FREMD, "  if (Array.isArray(wert)) { for (const w of wert) zaehle(w, zahl, tiefe + 1); return }", "  if (Array.isArray(wert)) return"]] }, // V6 Zaehlgang ueberspringt Listen im Flag
  { satz: "fremdflaggen", ziel: ["unlesbares Dokument: als Fehler gezaehlt"], ersetze: [[FREMD, "        zahl.fehler++\n        console.warn(`Beneos Stream | Fremde Flags: ${wer(doc)} nicht gelesen`)", "        console.warn(`Beneos Stream | Fremde Flags: ${wer(doc)} nicht gelesen`)"]] }, // V7 unlesbares Dokument still
  { satz: "fremdflaggen", ziel: ["T-801 ohne Fund: nichts geschrieben, gelaufen","T-801 Kachel schluesselfrei: nichts geschrieben, Riegel nicht gebraucht"], ersetze: [[FREMD, "        rohDokument(doc, zahl, 0)\n", "        rohDokument(doc, zahl, 0)\n        zahl.adressen++\n"]] }, // V8 falscher Fund
  { satz: "fremdflaggen", ziel: ["T-801 der Vorabtest laesst die rohe Quelle unveraendert"], ersetze: [[FREMD, "        zaehle(v[ns], z)", "        v[ns] = falte(v[ns], z)"]] }, // V9 Vorabtest schreibt in die rohe Quelle
  { satz: "fremdflaggen", ziel: ["T-801 Download-Betrieb: gefaltet wie im Streambetrieb"], ersetze: [[FREMD, "  if (!streamKey()) { bericht.grund = \"ohne schluessel\"; return bericht }", "  if (!streamKey() || !globalThis.game.settings.get(MODULE_ID, SETTING.mode)) { bericht.grund = \"ohne schluessel\"; return bericht }"]] }, // V10 Lauf nur im Streambetrieb
  { satz: "fremdflaggen", ziel: ["nichts umzustellen: der Rest wird gezaehlt"], ersetze: [[FREMD, "if (!Object.hasOwn(v, ns) || ns === MODULE_ID) continue", "if (!Object.hasOwn(v, ns)) continue"]] }, // V11 Vorabtest zaehlt das eigene Flag
  { satz: "fremdflaggen", ziel: ["nichts umzustellen: der Rest wird gezaehlt"], ersetze: [[FREMD, "{ zahl.rest += schluesselStellen(JSON.stringify(v[ns] ?? null)); continue }", "continue"]] }, // V12 Vorabtest ohne Rest der anderen Namensraeume
  { satz: "fremdflaggen", ziel: ["unlesbares Dokument: kein Fehlertext in der Konsole"], ersetze: [[FREMD, "${wer(doc)} nicht gelesen`)", "${wer(doc)} nicht gelesen`, _e?.message)"]] }, // V13 Vorabtest meldet den Fehlertext
  { satz: "fremdflaggen", ziel: ["T-801 Kachel mit Schluessel: beide Kacheln werden beneos://","T-801 Kachel mit Schluessel: zwei Adressen","T-801 frueherer Schluessel im Effekt (Tiefe 3) wird beneos://","T-801 Tiefe 3: eine Adresse","T-801 Flag tief im Gegenstand (Tiefe 39) wird gefunden und schluesselfrei"], ersetze: [[FREMD, "    for (const kind of sammlung) rohDokument(kind, zahl, tiefe + 1)\n", ""]] }, // V14 Kinder nicht als eigene Dokumente besucht (Befund 1)
  { satz: "fremdflaggen", ziel: ["T-801 Flag tief im Gegenstand (Tiefe 39) wird gefunden und schluesselfrei"], ersetze: [[FREMD, "  rohZaehlen(doc._source ?? doc.toObject(), zahl, ohne)\n", "  rohZaehlen(doc._source ?? doc.toObject(), zahl, new Set())\n"], [FREMD, "    for (const kind of sammlung) rohDokument(kind, zahl, tiefe + 1)\n", ""]] }, // V15 alte Tiefe ueber Dokumentgrenzen (Befund 1)
  { satz: "fremdflaggen", ziel: ["T-801 frueherer Schluessel im Effekt (Tiefe 3) wird beneos://","T-801 Tiefe 3: eine Adresse"], ersetze: [[FREMD, "  if (tiefe >= TIEFE_KINDER || !ohne.size) return", "  if (tiefe >= 1 || !ohne.size) return"]] }, // V16 Kinderlauf zu flach
  { satz: "fremdflaggen", ziel: ["T-801 Adresse in einer Liste ohne Punktpfad: Rest, kein Riegel, nichts geschrieben"], ersetze: [[FREMD, "if (inListe) zahl.rest += z.adressen\n        else zahl.adressen += z.adressen", "zahl.adressen += z.adressen"]] }, // V17 Adresse in Liste als Fund (Befund 2)
  { satz: "fremdflaggen", ziel: ["T-801 Adresse in einer Liste ohne Punktpfad: Rest, kein Riegel, nichts geschrieben"], ersetze: [[FREMD, "rohZaehlen(w, zahl, ohne, true, tiefe + 1)", "rohZaehlen(w, zahl, ohne, inListe, tiefe + 1)"]] }, // V18 Liste nicht gemerkt (Befund 2)
  { satz: "fremdflaggen", ziel: ["T-801 Toradresse mit grossem Schema wird gefunden und schluesselfrei"], ersetze: [[FREMD, "if (!wert.includes(\":\")) return wert", "if (!wert.includes(\"http\")) return wert"]] }, // V19 Vorbedingung auf http (Befund 5)
  { satz: "fremdflaggen", ziel: ["T-801 geerbte Schluessel am Object.prototype zaehlen nicht"], ersetze: [[FREMD, "if (!Object.hasOwn(wert, k) || (tiefe === 0", "if ((tiefe === 0"]] }, // V20 geerbter Schluessel im Gang (Befund 6)
  { satz: "fremdflaggen", ziel: ["T-801 geerbte Schluessel am Object.prototype zaehlen nicht"], ersetze: [[FREMD, "if (!Object.hasOwn(v, ns) || ns === MODULE_ID)", "if (ns === MODULE_ID)"]] }, // V21 geerbter Namensraum (Befund 6)
  { satz: "fremdflaggen", ziel: ["T-801 geerbte Schluessel am Object.prototype zaehlen nicht"], ersetze: [[FREMD, "for (const k in wert) if (Object.hasOwn(wert, k)) zaehle", "for (const k in wert) zaehle"]] }, // V22 geerbter Schluessel im Zaehlgang (Befund 6)
  { satz: "fremdflaggen", ziel: ["T-801 ein Kind zaehlt genau einmal als Rest"], ersetze: [[FREMD, "|| (tiefe === 0 && ohne.has(k))", "|| false"]] }, // V23 Kinder auch in der Liste des Eltern
  { satz: "fremdflaggen", ziel: ["T-801 ein Kind zaehlt genau einmal als Rest"], ersetze: [[FREMD, "OHNE_JE_KLASSE.get(embedded)", "OHNE_JE_KLASSE.get(OHNE_JE_KLASSE)"], [FREMD, "OHNE_JE_KLASSE.set(embedded, ohne)", "OHNE_JE_KLASSE.set(OHNE_JE_KLASSE, ohne)"]] }, // V24 Zwischenspeicher ohne Klasse
  // stre-T-230: 409 aus get_stream_key wird dem Kunden gezeigt (Satz schluesselsperre).
  { satz: "schluesselsperre", ziel: ["409: genau eine Meldung", "409: die Meldung traegt den Servertext", "409: die Konsole nennt den Grund"], ersetze: [[SETTINGS, "    if (antwort.status === 409) {\n", "    if (antwort.status === 400) {\n"]] },
  { satz: "schluesselsperre", ziel: ["409: genau eine Meldung", "409: die Meldung traegt den Servertext"], ersetze: [[SETTINGS, "      await game.beneos?.cloud?.clearStaleEntitlement?.(daten?.message)\n", ""]] },
  { satz: "schluesselsperre", ziel: ["409: die Meldung traegt den Servertext"], ersetze: [[SETTINGS, "clearStaleEntitlement?.(daten?.message)", "clearStaleEntitlement?.()"]] },
  { satz: "schluesselsperre", ziel: ["409: die Konsole nennt den Grund"], ersetze: [[SETTINGS, "Schluessel zurueckgehalten:\", daten?.message || 409)", "Schluessel zurueckgehalten:\", 409)"]] },
  { satz: "schluesselsperre", ziel: ["409: der vorhandene Schluessel kommt zurueck", "409 ohne Cloud: der vorhandene Schluessel kommt zurueck"], ersetze: [[SETTINGS, "clearStaleEntitlement?.(daten?.message)\n      return vorhanden\n", "clearStaleEntitlement?.(daten?.message)\n      return \"\"\n"]] },
  { satz: "schluesselsperre", ziel: ["409: der Schluessel bleibt stehen", "409: keine Einstellung wird geschrieben"], ersetze: [[SETTINGS, "clearStaleEntitlement?.(daten?.message)\n      return vorhanden\n", "clearStaleEntitlement?.(daten?.message)\n      await game.settings.set(MODULE_ID, SETTING.key, \"\")\n      return vorhanden\n"]] },
  { satz: "schluesselsperre", ziel: ["409: die Kennung bleibt stehen", "409: keine Einstellung wird geschrieben"], ersetze: [[SETTINGS, "clearStaleEntitlement?.(daten?.message)\n      return vorhanden\n", "clearStaleEntitlement?.(daten?.message)\n      await game.settings.set(MODULE_ID, \"beneos-cloud-foundry-id\", \"\")\n      return vorhanden\n"]] },
  { satz: "schluesselsperre", ziel: ["409: kein zweiter Abruf"], ersetze: [[SETTINGS, "clearStaleEntitlement?.(daten?.message)\n      return vorhanden\n", "clearStaleEntitlement?.(daten?.message)\n      await fetch(`${basis}/api-scenepacker.php`, { method: \"POST\", body, credentials: \"omit\" })\n      return vorhanden\n"]] },
  { satz: "schluesselsperre", ziel: ["500: keine Meldung", "500: die Konsole meldet wie bisher", "403: keine Meldung", "403: die Konsole meldet wie bisher"], ersetze: [[SETTINGS, "    if (antwort.status === 409) {\n", "    if (antwort.status !== 200) {\n"]] },
  { satz: "schluesselsperre", ziel: ["200: keine Meldung"], ersetze: [[SETTINGS, "    if (antwort.status === 409) {\n", "    if (antwort.status < 600) {\n"]] },
  { satz: "schluesselsperre", ziel: ["409 ohne Cloud: kein Fehlerweg"], ersetze: [[SETTINGS, "game.beneos?.cloud?.clearStaleEntitlement?.(", "game.beneos.cloud.clearStaleEntitlement("]] },
  // stre-T-230 Nachbau: reason "busy" fuehrt nicht zum neuen Anmelden, alles andere schon.
  { satz: "schluesselsperre", ziel: ["409 busy: keine Meldung", "409 busy: die Konsole nennt den Servertext"], ersetze: [[SETTINGS, "      if (daten?.reason === \"busy\") {\n", "      if (daten?.reason === \"nie\") {\n"]] },
  { satz: "schluesselsperre", ziel: ["409: genau eine Meldung", "409 unbekannter Grund: genau eine Meldung"], ersetze: [[SETTINGS, "      if (daten?.reason === \"busy\") {\n", "      if (daten?.reason !== \"withheld\") {\n"]] },
  { satz: "schluesselsperre", ziel: ["409 withheld: genau eine Meldung", "409 withheld: die Meldung traegt den Servertext"], ersetze: [[SETTINGS, "      if (daten?.reason === \"busy\") {\n", "      if (daten?.reason !== undefined) {\n"]] },
  { satz: "schluesselsperre", ziel: ["409 busy: die Konsole nennt den Servertext"], ersetze: [[SETTINGS, "vorlaeufig nicht verfuegbar:\", daten?.message || 409)", "vorlaeufig nicht verfuegbar:\", 409)"]] },
  { satz: "schluesselsperre", ziel: ["409 busy: der vorhandene Schluessel kommt zurueck"], ersetze: [[SETTINGS, "daten?.message || 409)\n        return vorhanden\n", "daten?.message || 409)\n        return \"\"\n"]] },
  { satz: "schluesselsperre", ziel: ["409 busy: Schluessel und Kennung bleiben stehen", "409 busy: keine Einstellung wird geschrieben"], ersetze: [[SETTINGS, "daten?.message || 409)\n        return vorhanden\n", "daten?.message || 409)\n        await game.settings.set(MODULE_ID, SETTING.key, \"\")\n        return vorhanden\n"]] },
  { satz: "schluesselsperre", ziel: ["409 busy: kein zweiter Abruf"], ersetze: [[SETTINGS, "daten?.message || 409)\n        return vorhanden\n", "daten?.message || 409)\n        await fetch(`${basis}/api-scenepacker.php`, { method: \"POST\", body, credentials: \"omit\" })\n        return vorhanden\n"]] },
  { satz: "schluesselsperre", ziel: ["409 busy: keine Meldung"], ersetze: [[SETTINGS, "daten?.message || 409)\n        return vorhanden\n", "daten?.message || 409)\n        await game.beneos?.cloud?.clearStaleEntitlement?.(daten?.message)\n        return vorhanden\n"]] },
  // stre-T-122 A bis E: eigene Flags schluesselfrei (Satz flaggen).
  { satz: "flaggen", ziel: ["FLAGGEN_FELDER ist exportiert"], ersetze: [[LEINWAND, "export const FLAGGEN_FELDER = ", "export const FLAGGEN_FELDER_ALT = "], [FLAGG, "import { falteWerte, FLAGGEN_FELDER } from", "import { falteWerte, FLAGGEN_FELDER_ALT as FLAGGEN_FELDER } from"]] },
  { satz: "flaggen", ziel: ["falteWerte ist exportiert"], ersetze: [[LEINWAND, "export function falteWerte(", "export function falteWerteAlt("], [LEINWAND, "...falteWerte(art, quelle)", "...falteWerteAlt(art, quelle)"], [FLAGG, "import { falteWerte, FLAGGEN_FELDER } from", "import { falteWerteAlt as falteWerte, FLAGGEN_FELDER } from"]] },
  { satz: "flaggen", ziel: ["schreibFlaggen ist exportiert"], ersetze: [[LEINWAND, "export function schreibFlaggen(", "function schreibFlaggen("]] },
  { satz: "flaggen", ziel: ["A Kachel: stream wird schluesselfrei, die Rolle bleibt", "B preUpdateTile: video und partner werden schluesselfrei", "B preCreateTile: updateSource bekommt das gefaltete Flag", "E: nur die Kachel mit Toradresse geht mit, mit Kennung"], ersetze: [[LEINWAND, "  \"Tile\": Object.freeze([\"stream\"]),", "  \"Tile\": Object.freeze([]),"]] },
  { satz: "flaggen", ziel: ["A Szene: art der Kreaturenlade wird schluesselfrei", "A Szene: positions[].texture.src wird schluesselfrei", "B preUpdateScene: die Kreaturenlade wird schluesselfrei", "C Szene: die ganze Kreaturenlade ohne Schluessel", "E: die Kreaturenlade der Szene wird geschrieben"], ersetze: [[LEINWAND, "  \"Scene\": Object.freeze([\"creatureInstaller\"]),", "  \"Scene\": Object.freeze([]),"]] },
  { satz: "flaggen", ziel: ["A Kachel: nur stream kommt zurueck, kein fremdes und kein anderes eigenes Flag"], ersetze: [[LEINWAND, "if (falteAlles(huelle, \"wert\", 0) > 0) neu[pfad] = huelle.wert", "if (falteAlles(huelle, \"wert\", 0) > 0) { neu[pfad] = huelle.wert; neu.flags = daten.flags }"]] },
  { satz: "flaggen", ziel: ["A Kachel: das Quellobjekt bleibt unberuehrt"], ersetze: [[LEINWAND, "const huelle = { wert: JSON.parse(JSON.stringify(wert)) }", "const huelle = { wert }"]] },
  { satz: "flaggen", ziel: ["A Szene: ein lokaler Pfad bleibt"], ersetze: [[LEINWAND, "    const neu = schluesselfreiAdresse(wert, { zone: true })\n", "    const neu = wert.startsWith(\"modules/\") ? `beneos://${wert}` : schluesselfreiAdresse(wert, { zone: true })\n"]] },
  { satz: "flaggen", ziel: ["A: nichts zu falten gibt ein leeres Objekt", "A: ein fremder Host bleibt, nichts kommt zurueck", "B preCreateTile: nichts zu falten, kein updateSource"], ersetze: [[LEINWAND, "if (falteAlles(huelle, \"wert\", 0) > 0) neu", "if (falteAlles(huelle, \"wert\", 0) >= 0) neu"]] },
  { satz: "flaggen", ziel: ["A: eine Art ohne Flaggenfelder gibt ein leeres Objekt"], ersetze: [[LEINWAND, "  for (const k of FLAGGEN_FELDER[art] ?? []) falte(", "  for (const k of FLAGGEN_FELDER[art] ?? [\"stream\"]) falte("]] },
  { satz: "flaggen", ziel: ["eine Art ohne Flaggenfelder bleibt"], ersetze: [[LEINWAND, "    ...(FLAGGEN_FELDER[art] ?? [])", "    ...(FLAGGEN_FELDER[art] ?? [\"stream\"])"]] },
  { satz: "flaggen", ziel: ["A ohne Schluessel: nichts kommt zurueck"], ersetze: [[LEINWAND, "    const neu = schluesselfreiAdresse(wert, { zone: true })\n", "    const neu = streamKey() ? schluesselfreiAdresse(wert, { zone: true }) : wert.replace(/\\/[acs]\\/[^/]+\\//, \"/a/-/\")\n"]] },
  { satz: "flaggen", ziel: ["B ohne Schluessel: das Netz laesst alles stehen"], ersetze: [[LEINWAND, "    const neu = schluesselfreiAdresse(wert, { zone: true })\n", "    const neu = streamKey() ? schluesselfreiAdresse(wert, { zone: true }) : wert.replace(/\\/[acs]\\/[^/]+\\//, \"/a/-/\")\n"], [LEINWAND, "    Hooks.on(`preUpdate${art}`, (_doc, aenderung) => {\n      if (!streamKey()) return\n", "    Hooks.on(`preUpdate${art}`, (_doc, aenderung) => {\n"]] },
  { satz: "flaggen", ziel: ["verschachtelt: video wird schluesselfrei, Zahl 1", "halb flach"], ersetze: [[LEINWAND, "        besuche(operatorWert(obj[k]), neu, tiefe + 1)\n", "        void neu\n"]] },
  { satz: "flaggen", ziel: ["ganz flach", "halb flach"], ersetze: [[LEINWAND, "      const teile = k.split(\".\")\n", "      const teile = [k]\n"]] },
  { satz: "flaggen", ziel: ["ersetzend mit =="], ersetze: [[LEINWAND, "(s.startsWith(\"==\") ? s.slice(2) : s)", "s"]] },
  { satz: "flaggen", ziel: ["ein anderes eigenes Flag bleibt, -= bleibt stehen"], ersetze: [[LEINWAND, "if (ziele.some((z) => z.every((s, i) => neu[i] === s)))", "if (ziele.some((z) => z.slice(0, 2).every((s, i) => neu[i] === s)))"]] },
  { satz: "flaggen", ziel: ["fremdes Flag behaelt die Toradresse, das eigene wird schluesselfrei", "B preUpdateTile: fremdes Flag behaelt die Toradresse", "C Kachel: eigenes Flag schluesselfrei, fremdes behaelt die Toradresse"], ersetze: [[LEINWAND, ".map((k) => [\"flags\", MODULE_ID, k])", ".map((k) => [\"flags\"])"]] },
  { satz: "flaggen", ziel: ["Operatorhuelle um das Flag: der Wert darin wird schluesselfrei, die Huelle bleibt", "Operatorhuelle um die Adresse: der Wert darin wird schluesselfrei, Zahl 2"], ersetze: [[LEINWAND, "  return typeof operator?.get === \"function\" ? operator.get(wert) : wert\n", "  return wert\n"]] },
  { satz: "flaggen", ziel: ["Operatorhuelle um die Adresse: der Wert darin wird schluesselfrei, Zahl 2"], ersetze: [[LEINWAND, "    else globalThis.foundry.data.operators.DataFieldOperator.set(roh, neu)\n", "    else behaelter[k] = neu\n"]] },
  { satz: "flaggen", ziel: ["B preUpdateTile: video und partner werden schluesselfrei", "B preUpdateScene: die Kreaturenlade wird schluesselfrei"], ersetze: [[LEINWAND, "    try { zahl += schreibFlaggen(daten, art) } catch (_) { /* das Speichern geht vor */ }\n", "\n"]] },
  { satz: "flaggen", ziel: ["B preUpdateScene: die Kachel in der Szenenaenderung wird schluesselfrei"], ersetze: [[LEINWAND, "    try { zahl += schreibFlaggen(daten, art) } catch (_) {", "    try { if (tiefe === 0) zahl += schreibFlaggen(daten, art) } catch (_) {"]] },
  { satz: "flaggen", ziel: ["B preCreateTile: updateSource bekommt das gefaltete Flag"], ersetze: [[LEINWAND, "...geaendert(quelle, felderJe[art] ?? []), ...falteWerte(art, quelle) }", "...geaendert(quelle, felderJe[art] ?? []), ...(tiefe > 0 ? falteWerte(art, quelle) : {}) }"]] },
  { satz: "flaggen", ziel: ["B preCreateScene: nur die Kachel mit Flag geht mit, mit Kennung"], ersetze: [[LEINWAND, "...geaendert(quelle, felderJe[art] ?? []), ...falteWerte(art, quelle) }", "...geaendert(quelle, felderJe[art] ?? []), ...(tiefe === 0 ? falteWerte(art, quelle) : {}) }"]] },
  { satz: "flaggen", ziel: ["D: Toradresse und beneos:// werden uebersprungen, der lokale Pfad gewinnt", "D: nur gestreamte Adressen ergeben null"], ersetze: [[SETTINGS, "    if (typeof w === \"string\" && w && !zerlegeAdresse(w)) return w\n", "    if (typeof w === \"string\" && w) return w\n"]] },
  { satz: "flaggen", ziel: ["D: der erste lokale Pfad gewinnt"], ersetze: [[SETTINGS, "  for (const w of werte) {\n    if (typeof w === \"string\"", "  for (const w of [...werte].reverse()) {\n    if (typeof w === \"string\""]] },
  { satz: "flaggen", ziel: ["ersteLokaleAdresse ist exportiert"], ersetze: [[SETTINGS, "export function ersteLokaleAdresse(", "function ersteLokaleAdresse("]] },
  { satz: "flaggen", ziel: ["D Installer: ohne Premium gewinnt die lokale Datei aus dem Prototyp"], ersetze: [[KREATUR, "      ({ img, imgFallback } = scheibenBild(\n        [entry.art, actor?.prototypeToken?.texture?.src, actor?.img],", "      ({ img, imgFallback } = scheibenBild(\n        [entry.art || actor?.img],"]] },
  { satz: "flaggen", ziel: ["D Installer Gegenwert: ist auch der Prototyp gestreamt, zieht die Scheibe auf die Miniatur"], ersetze: [[KREATUR, "entry.thumbnail ? TOKEN_THUMB_BASE + entry.thumbnail : null,", "null,"]] },
  { satz: "flaggen", ziel: ["die Funktion ist exportiert"], ersetze: [[FLAGG, "export async function flaggenUmstellen(", "async function flaggenUmstellen("]] },
  { satz: "flaggen", ziel: ["E trocken: nichts geschrieben"], ersetze: [[FLAGG, "      if (trocken || (!hatEigen && !kacheln.length)) continue\n", "      if (!hatEigen && !kacheln.length) continue\n"]] },
  { satz: "flaggen", ziel: ["E trocken: die Marke bleibt ungesetzt"], ersetze: [[FLAGG, "  if (trocken) {\n    await durchlaufen(bericht, true)\n", "  if (trocken) {\n    await durchlaufen(bericht, true)\n    await markeSetzen(bericht)\n"]] },
  { satz: "flaggen", ziel: ["E trocken: drei Dokumente gezaehlt (Szene 1, zwei Kacheln)", "E: der Bericht zaehlt drei Dokumente"], ersetze: [[FLAGG, "bericht.dokumente += (hatEigen ? 1 : 0) + kacheln.length", "bericht.dokumente += kacheln.length"]] },
  { satz: "flaggen", ziel: ["E: nichts Geschriebenes traegt den Schluessel", "E: nur die Kachel mit Toradresse geht mit, mit Kennung"], ersetze: [[FLAGG, "kacheln.push({ _id: kachel._id, ...neu })", "kacheln.push({ _id: kachel._id, ...neu, flags: kachel.flags })"]] },
  { satz: "flaggen", ziel: ["E: nur die Kachel mit Toradresse geht mit, mit Kennung"], ersetze: [[FLAGG, "        if (!Object.keys(neu).length) continue\n", "\n"]] },
  { satz: "flaggen", ziel: ["E: das fremde Flag wird nicht geschrieben", "E: nichts Geschriebenes traegt den Schluessel"], ersetze: [[FLAGG, "      if (hatEigen) await szene.update(eigen)\n", "      if (hatEigen) await szene.update({ ...eigen, \"flags.monks-x\": quelle.flags[\"monks-x\"] })\n"]] },
  { satz: "flaggen", ziel: ["E Rest: fremder Host bleibt stehen und wird gezaehlt"], ersetze: [[FLAGG, "        bericht.rest += rest(\"Tile\", kachel, neu)\n", "\n"]] },
  { satz: "flaggen", ziel: ["E: die angezeigte Szene wird zuletzt geschrieben"], ersetze: [[FLAGG, "  if (i >= 0) alle.push(...alle.splice(i, 1))\n", "\n"]] },
  { satz: "flaggen", ziel: ["E: ohne Fehlschlag wird die Marke gesetzt", "E zweiter Start: die Marke steht, nichts geschrieben"], ersetze: [[FLAGG, "        if (bericht.fehler === 0) await markeSetzen(bericht)\n", "\n"]] },
  { satz: "flaggen", ziel: ["E Fehlschlag: die Marke bleibt offen"], ersetze: [[FLAGG, "        if (bericht.fehler === 0) await markeSetzen(bericht)\n", "        await markeSetzen(bericht)\n"]] },
  { satz: "flaggen", ziel: ["E: die Zaehlzeile steht da"], ersetze: [[FLAGG, "  console.log(`Beneos Stream | Eigene Flags${", "  console.log(`Beneos Stream | Flags${"]] },
  { satz: "flaggen", ziel: ["E: keine Zeile nennt Schluessel oder Adresse"], ersetze: [[FLAGG, "+ `schluesselfrei, ${bericht.rest} Stellen belassen, ${bericht.fehler} Fehler`)", "+ `schluesselfrei, ${bericht.rest} Stellen belassen, ${bericht.fehler} Fehler ${JSON.stringify(globalThis.game.scenes[1]?.toObject())}`)"]] },
  { satz: "flaggen", ziel: ["E Fehlschlag: die Warnung nennt keinen Schluessel"], ersetze: [[FLAGG, "      console.warn(`Beneos Stream | Eigene Flags: ${wer} nicht geschrieben`)\n", "      console.warn(`Beneos Stream | Eigene Flags: ${wer} nicht geschrieben ${_e}`)\n"]] },
  { satz: "flaggen", ziel: ["E: der Riegel ist danach wieder frei", "E Fehlschlag: der Riegel ist wieder frei"], ersetze: [[FLAGG, "        await nachzugRiegelLoesen(marke)\n", "\n"]] },
  { satz: "flaggen", ziel: ["E ohne Schluessel: kein Lauf"], ersetze: [[FLAGG, "  if (!streamKey()) { bericht.grund = \"ohne schluessel\"; return bericht }\n", "\n"]] },
  { satz: "flaggen", ziel: ["E ohne Spielleitung: kein Lauf"], ersetze: [[FLAGG, "  if (!globalThis.game?.user?.isGM) { bericht.grund = \"kein gm\"; return bericht }\n", "\n"]] },
  { satz: "flaggen", ziel: ["E leere Welt: Marke gesetzt, Riegel nicht genommen"], ersetze: [[FLAGG, "    if (vorab.dokumente === 0) {\n", "    if (false) {\n"]] },
  { satz: "flaggen", ziel: ["E leere Welt: Marke gesetzt, Riegel nicht genommen"], ersetze: [[FLAGG, "      if (vorab.fehler === 0) await markeSetzen(bericht)\n", "\n"]] },
  // ---------------------------------------------------------------- flaggen, Kalt-Review T-122 (Befunde 1 bis 4)
  { satz: "flaggen", ziel: ["scheibenBild ist exportiert"], ersetze: [[SETTINGS, "export function scheibenBild(", "function scheibenBild("]] },
  { satz: "flaggen", ziel: ["D scheibenBild: ein lokaler Pfad gewinnt vor Miniatur und Vorschau"], ersetze: [[SETTINGS, "  if (lokal || !kandidaten.some(Boolean)) return", "  if (!kandidaten.some(Boolean)) return"]] },
  { satz: "flaggen", ziel: ["D scheibenBild: ohne jeden Kandidaten kein Bild"], ersetze: [[SETTINGS, "  if (lokal || !kandidaten.some(Boolean)) return", "  if (lokal) return"]] },
  { satz: "flaggen", ziel: ["D scheibenBild: nur gestreamt, Miniatur mit Vorschau als Rueckfall"], ersetze: [[SETTINGS, "imgFallback: (cdn && embedded) || null }", "imgFallback: null }"]] },
  { satz: "flaggen", ziel: ["D scheibenBild: nur gestreamt, ohne Miniatur die Vorschau"], ersetze: [[SETTINGS, "img: cdn || embedded || SCHEIBE_PLATZHALTER", "img: cdn || SCHEIBE_PLATZHALTER"]] },
  { satz: "flaggen", ziel: ["D scheibenBild: nur gestreamt, weder Miniatur noch Vorschau ergibt den Platzhalter"], ersetze: [[SETTINGS, "img: cdn || embedded || SCHEIBE_PLATZHALTER", "img: cdn || embedded || null"]] },
  { satz: "flaggen", ziel: ["E Rest zaehlt jeden Raum, auch /l/"], ersetze: [[SETTINGS, "(?:${Object.values(STREAM_RAUM_BUCHSTABE).join(\"|\")})", "[acs]"]] },
  { satz: "flaggen", ziel: ["E Riegel besetzt: nichts geschrieben, Grund riegel", "E Riegel besetzt: die Marke bleibt ungesetzt"], ersetze: [[FLAGG, "      if (!marke) { bericht.grund = \"riegel\"; return bericht }\n", "\n"]] },
  { satz: "flaggen", ziel: ["E Riegel besetzt: die fremde Riegelmarke bleibt"], ersetze: [[SETTINGS, "    if (entscheid === \"besetzt\") {\n", "    if (false) {\n"]] },
  { satz: "flaggen", ziel: ["E: haelt den Riegel unter RUECKLAUF_ZWECK"], ersetze: [[FLAGG, "nachzugRiegelNehmen(RUECKLAUF_ZWECK)", "nachzugRiegelNehmen()"]] },
  { satz: "flaggen", ziel: ["E Vorabfehler: Marke ungesetzt, Riegel nicht genommen, Fehler gezaehlt"], ersetze: [[FLAGG, "      if (vorab.fehler === 0) await markeSetzen(bericht)\n", "      await markeSetzen(bericht)\n"]] },
  { satz: "felderheilen", ziel: ["der Merker ist registriert"], ersetze: [[SETTINGS, "  felderGeheilt: \"beneos-stream-felder-geheilt\",\n", ""]] }, // stre-T-825 Merker nicht registriert
  { satz: "felderheilen", ziel: ["felderHeilen ist exportiert"], ersetze: [[HEILF, "export async function felderHeilen(", "export async function felderHeilenAlt("]] }, // stre-T-825 Lauf nicht exportiert
  { satz: "felderheilen", ziel: ["Akteursbild wird schluesselfrei","Prototyp-Token wird schluesselfrei","Szenenhintergrund wird schluesselfrei","Kachel mit Schluessel wird schluesselfrei","Token der Szene wird schluesselfrei","Umgebungsklang wird schluesselfrei","Playlist-Klang wird schluesselfrei","keine Quelle traegt danach den Schluessel","mehrere Scheiben: ein Lauf heilt alles","ein Fehler haelt die uebrigen nicht auf"], ersetze: [[HEILF, "const teil = rechne(art, doc?._source)", "const teil = {}"]] }, // stre-T-825 Faltung weg
  { satz: "felderheilen", ziel: ["schluesselfreier, fremder und lokaler Akteur bleiben bytegleich","schluesselfreie und fremde Kachel bleiben bytegleich","lokaler Klang und freier Playlist-Klang bleiben"], ersetze: [[LEINWAND, "const nachher = schluesselfreiAdresse(vorher, { zone: true })", "const nachher = typeof vorher === \"string\" ? \"beneos://x\" : vorher"]] }, // stre-T-825 Faltung zu weit
  { satz: "felderheilen", ziel: ["die drei unveraenderten Akteure werden nicht geschrieben","ein zweiter Lauf auf geheilter Welt schreibt nichts","ein zweiter Lauf ohne Fund nimmt keinen Riegel"], ersetze: [[HEILF, "if (!Object.keys(teil).length) continue", "if (false) continue"], [HEILF, "if (Object.keys(eigen).length) await doc.update(eigen)", "await doc.update(eigen)"]] }, // stre-T-825 auch Dokumente ohne Fund geschrieben
  { satz: "felderheilen", ziel: ["das Szenen-Update traegt keine eingebettete Liste"], ersetze: [[HEILF, "if (!(k in eingebettet)) eigen[k] = v", "eigen[k] = v"]] }, // stre-T-825 eingebettete Liste im Elternupdate
  { satz: "felderheilen", ziel: ["die Kacheln gehen als eingebettete Teilaenderung, nur k1","Umgebungs- und Playlist-Klang gehen als eingebettete Teilaenderung","Kachel mit Schluessel wird schluesselfrei"], ersetze: [[HEILF, "await doc.updateEmbeddedDocuments(klasse, teile)", "void 0"]] }, // stre-T-825 eingebettete Elemente nicht geschrieben
  { satz: "felderheilen", ziel: ["nichts Geschriebenes traegt den Schluessel"], ersetze: [[HEILF, "if (Object.keys(eigen).length) await doc.update(eigen)", "if (Object.keys(eigen).length) await doc.update(JSON.parse(JSON.stringify(doc._source)))"]] }, // stre-T-825 Quelle statt Teilaenderung geschrieben
  { satz: "felderheilen", ziel: ["der Merker traegt die Fassung","ein zweiter Lauf ohne Fund setzt den Merker","mehrere Scheiben: der Merker traegt am Ende die Fassung"], ersetze: [[HEILF, "await merkerSetzen(fehlerFrueher || bericht.fehler > 0 ? \"\" : fassung, bericht)", "await merkerSetzen(\"\", bericht)"]] }, // stre-T-825 Merker nie gesetzt
  { satz: "felderheilen", ziel: ["mit Fehler bleibt der Merker ungesetzt","Fehler in Scheibe 1: der Merker bleibt am Ende leer"], ersetze: [[HEILF, "await merkerSetzen(fehlerFrueher || bericht.fehler > 0 ? \"\" : fassung, bericht)", "await merkerSetzen(fassung, bericht)"]] }, // stre-T-825 Merker trotz Fehler gesetzt
  { satz: "felderheilen", ziel: ["Merker auf dieser Fassung: nichts geschrieben, Grund erledigt"], ersetze: [[HEILF, "if (!trocken && merker.fertig && merker.fassung === fassung)", "if (false)"]] }, // stre-T-825 Merker nicht gelesen
  { satz: "felderheilen", ziel: ["Merker einer anderen Fassung: der Lauf laeuft wieder","danach traegt der Merker die neue Fassung"], ersetze: [[HEILF, "if (!trocken && merker.fertig && merker.fassung === fassung)", "if (!trocken && merker.fertig)"]] }, // stre-T-825 Fassung im Merker ignoriert
  { satz: "felderheilen", ziel: ["der Riegel ist danach wieder frei","mit Fehler ist der Riegel danach wieder frei","mehrere Scheiben: der Riegel ist danach frei"], ersetze: [[HEILF, "    if (lauf.riegel.marke) await nachzugRiegelLoesen(lauf.riegel.marke)\n", ""]] }, // stre-T-825 Riegel am Ende nicht geloest
  { satz: "felderheilen", ziel: ["Riegel besetzt: nichts geschrieben, Grund riegel","Riegel besetzt: kein Merker","Nachzug in der Pause: der Heillauf haelt an","Nachzug in der Pause: der Merker traegt die Fortsetzung","Nachzug in der Pause: der Rest wartet auf den naechsten Start"], ersetze: [[HEILF, "if (!riegel.marke) return { weiter: [s, doc?.id ?? \"\"], riegelBesetzt: true }", "void 0"]] }, // stre-T-825 besetzter Riegel uebergangen
  { satz: "felderheilen", ziel: ["Riegel besetzt: die fremde Riegelmarke bleibt"], ersetze: [[SETTINGS, "    if (entscheid === \"besetzt\") {\n", "    if (false) {\n"]] }, // stre-T-825 fremde Riegelmarke ueberschrieben
  { satz: "felderheilen", ziel: ["ohne Spielleitung: nichts geschrieben, kein Merker"], ersetze: [[HEILF, "if (!globalThis.game?.user?.isGM) {", "if (false) {"]] }, // stre-T-825 ohne GM-Pruefung
  { satz: "felderheilen", ziel: ["ohne Schluessel: nichts geschrieben, kein Merker"], ersetze: [[HEILF, "if (!streamKey()) { bericht.grund = \"ohne schluessel\"", "if (false) { bericht.grund = \"ohne schluessel\""]] }, // stre-T-825 ohne Schluesselpruefung
  { satz: "felderheilen", ziel: ["trocken: nichts geschrieben, kein Merker"], ersetze: [[HEILF, "if (trocken) continue", "void 0"]] }, // stre-T-825 trocken schreibt
  { satz: "felderheilen", ziel: ["der Bericht zaehlt vier Dokumente (a1, s1, p1, n1)","trocken: die Dokumente werden gezaehlt"], ersetze: [[HEILF, "bericht.dokumente++", "void 0"]] }, // stre-T-825 Dokumente nicht gezaehlt
  { satz: "felderheilen", ziel: ["mehrere Scheiben: vier Scheiben, drei Pausen","Abbruch: der Merker traegt die Fortsetzung schon vor der Pause","Abbruch: noch nicht alles geheilt"], ersetze: [[HEILF, "if (!trocken && !erstes && jetzt - beginn > budgetMs)", "if (false)"]] }, // stre-T-825 Budget je Scheibe weg
  { satz: "felderheilen", ziel: ["Budget 0: jede Scheibe nimmt ein Dokument, der Lauf kommt an"], ersetze: [[HEILF, "if (!trocken && !erstes && jetzt - beginn > budgetMs)", "if (!trocken && jetzt - beginn > budgetMs)"]] }, // stre-T-825 Scheibe ohne Dokument steht still
  { satz: "felderheilen", ziel: ["Abbruch: der naechste Start schreibt a1 nicht noch einmal","Abbruch: der naechste Start beginnt an der Marke"], ersetze: [[HEILF, "let ab = (!trocken && merker.fassung === fassung && merker.weiter) || [0, \"\"]", "let ab = [0, \"\"]"]] }, // stre-T-825 Fortsetzung beim Start vergessen
  { satz: "felderheilen", ziel: ["Abbruch: der naechste Start schreibt a1 nicht noch einmal","Abbruch: der naechste Start beginnt an der Marke"], ersetze: [[HEILF, "const anfang = s === ab[0] && ab[1] ?", "const anfang = false ?"]] }, // stre-T-825 Fortsetzung in der Sammlung vergessen
  { satz: "felderheilen", ziel: ["geloeschtes Dokument davor: das nachgerueckte wird trotzdem geheilt"], ersetze: [[HEILF, "Math.max(0, dokumente.findIndex((d) => d?.id === ab[1]))", "Math.max(0, dokumente.findIndex((d) => d?.id === ab[1]) + 1)"]] }, // stre-T-825 Fortsetzung eins zu weit (W1)
  { satz: "felderheilen", ziel: ["geloeschtes Dokument: die Fortsetzung merkt die Kennung","Abbruch: der Merker traegt die Fortsetzung schon vor der Pause"], ersetze: [[HEILF, "return { weiter: [s, dokumente[i]?.id ?? \"\"] }", "return { weiter: [s, String(i)] }"]] }, // stre-T-825 Fortsetzung als Position (W1)
  { satz: "felderheilen", ziel: ["der Nutzer-Avatar wird schluesselfrei","der Bericht zaehlt vier Dokumente (a1, s1, p1, n1)"], ersetze: [[HEILF, "return [...weltSammlungen(), globalThis.game?.users]", "return weltSammlungen()"]] }, // stre-T-825 Nutzer fehlen (W2)
  { satz: "felderheilen", ziel: ["der Bericht zaehlt genau die geaenderten Stellen","trocken: die Stellen werden gezaehlt"], ersetze: [[HEILF, "if (typeof teil === \"string\") return teil === quelle ? 0 : 1", "if (typeof teil === \"string\") return 1"]] }, // stre-T-825 unveraenderte Stellen gezaehlt (W4)
  { satz: "felderheilen", ziel: ["doppelte Kennung: keine Kachelliste geschrieben","doppelte Kennung: als Fehler gezaehlt, Merker leer"], ersetze: [[HEILF, " || new Set(ids).size !== ids.length", ""]] }, // stre-T-825 doppelte Kennung durchgelassen
  { satz: "felderheilen", ziel: ["eine werfende Sammlung haelt die uebrigen nicht auf"], ersetze: [[HEILF, "fehlerMelden(bericht, \"Sammlung\", s, e); continue }", "fehlerMelden(bericht, \"Sammlung\", s, e); break }"]] }, // stre-T-825 werfende Sammlung bricht ab
  { satz: "felderheilen", ziel: ["eine werfende Sammlung wird als Fehler gezaehlt"], ersetze: [[HEILF, "fehlerMelden(bericht, \"Sammlung\", s, e); continue }", "continue }"]] }, // stre-T-825 werfende Sammlung nicht gezaehlt
  { satz: "felderheilen", ziel: ["der Fehler wird gezaehlt","mit Fehler bleibt der Merker ungesetzt"], ersetze: [[HEILF, "  bericht.fehler++\n  const text = maskierterText(fehler)", "  const text = maskierterText(fehler)"]] }, // stre-T-825 Fehler nicht gezaehlt
  { satz: "felderheilen", ziel: ["ein Fehler haelt die uebrigen nicht auf","die anderen Dokumente wurden geschrieben","Fehler in Scheibe 1: der Rest wird trotzdem geheilt"], ersetze: [[HEILF, "fehlerMelden(bericht, doc?.documentName ?? \"Dokument\", doc?.id ?? \"?\", e)\n", "fehlerMelden(bericht, doc?.documentName ?? \"Dokument\", doc?.id ?? \"?\", e)\n        return { weiter: null }\n"]] }, // stre-T-825 Fehler bricht den Lauf ab
  { satz: "felderheilen", ziel: ["der Fehlertext traegt weder heutigen noch alten Schluessel","die Fehlerzeile traegt keinen Schluessel","der Fehlertext behaelt die maskierte Adresse"], ersetze: [[HEILF, "  const text = maskierterText(fehler)", "  const text = String(fehler?.message ?? fehler)"]] }, // stre-T-825 B1 Fehlertext unmaskiert
  { satz: "felderheilen", ziel: ["der Fehlertext traegt weder heutigen noch alten Schluessel","die Fehlerzeile traegt keinen alten Schluessel"], ersetze: [[HEILF, "text = text.replace(TOR_IM_TEXT, (adresse) => maskiere(adresse))", "void 0"]] }, // stre-T-825 B1 Zonenmaske weg (P5)
  { satz: "felderheilen", ziel: ["der Fehlertext traegt weder heutigen noch alten Schluessel","die Fehlerzeile traegt keinen Schluessel"], ersetze: [[HEILF, "text = text.split(form).join(\"-\")", "void 0"]] }, // stre-T-825 B1 roher Schluessel bleibt im Text
  { satz: "felderheilen", ziel: ["der Bericht nennt den Fehlertext"], ersetze: [[HEILF, "if (bericht.fehlerTexte.length < FEHLERTEXTE_MAX) bericht.fehlerTexte.push({ art, id, text })", "void 0"]] }, // stre-T-825 B1 Fehlertext nicht im Bericht
  { satz: "felderheilen", ziel: ["die Fehlerzeile nennt den Text"], ersetze: [[HEILF, "nicht geschrieben: ${text}`", "nicht geschrieben`"]] }, // stre-T-825 B1 Fehlertext nicht in der Zeile
  { satz: "felderheilen", ziel: ["die Fehlerzeile nennt die Kennung"], ersetze: [[HEILF, "${art} ${id} nicht geschrieben", "${art} nicht geschrieben"]] }, // stre-T-825 Kennung fehlt in der Fehlerzeile
  { satz: "felderheilen", ziel: ["die Zaehlzeile steht da"], ersetze: [[HEILF, "`Beneos Stream | Adressfelder${trocken", "`Beneos Stream | Felder${trocken"]] }, // stre-T-825 Zaehlzeile umbenannt
  { satz: "felderheilen", ziel: ["keine Zeile nennt Schluessel oder Adresse"], ersetze: [[HEILF, "`Beneos Stream | Adressfelder${trocken", "`Beneos Stream | Adressfelder ${streamKey()}${trocken"]] }, // stre-T-825 Schluessel in der Zaehlzeile
  { satz: "felderheilen", ziel: ["Abbruch: der Merker traegt die Fortsetzung schon vor der Pause","geloeschtes Dokument: die Fortsetzung merkt die Kennung"], ersetze: [[HEILF, "await merkerSetzen(`${fassung}|${ergebnis.weiter[0]}", "void (`${fassung}|${ergebnis.weiter[0]}"]] }, // stre-T-825 Fortsetzung erst nach der Pause gemerkt
  { satz: "felderheilen", ziel: ["mehrere Scheiben: ein Lauf heilt alles","mehrere Scheiben: vier Scheiben, drei Pausen"], ersetze: [[HEILF, "      if (!ergebnis.weiter) break\n", "      break\n"]] }, // stre-T-825 nur eine Scheibe je Aufruf
  { satz: "felderheilen", ziel: ["mehrere Scheiben: vier Scheiben, drei Pausen","Nachzug in der Pause: er bekommt den Riegel"], ersetze: [[HEILF, "await pause(PAUSE_MS)", "void 0"]] }, // stre-T-825 keine Pause zwischen den Scheiben
  { satz: "felderheilen", ziel: ["Abbruch: der Riegel ist in der Pause frei","Nachzug in der Pause: er bekommt den Riegel"], ersetze: [[HEILF, "if (lauf.riegel.marke) { await nachzugRiegelLoesen(lauf.riegel.marke); lauf.riegel.marke = \"\" }", "void 0"]] }, // stre-T-825 Riegel ueber die Pause gehalten (P1)
  { satz: "felderheilen", ziel: ["die Pause ist laenger als der Takt des Nachzugs"], ersetze: [[HEILF, "const PAUSE_MS = 2500", "const PAUSE_MS = 250"]] }, // stre-T-825 Pause kuerzer als der Nachzugstakt (P1)
  { satz: "felderheilen", ziel: ["ohne Fund gibt die Scheibe den Thread frei"], ersetze: [[HEILF, "if (jetzt - frei > FREIGABE_MS) { await freigeben(); frei = jetzt }", "void 0"]] }, // stre-T-825 keine Freigabe in der Scheibe
  { satz: "felderheilen", ziel: ["Doppellauf: ein zweiter Lauf derselben Sitzung schreibt nichts"], ersetze: [[HEILF, "if (!trocken && laufend) { bericht.grund = \"laeuft\"; return bericht }", "void 0"]] }, // stre-T-825 Doppellauf zugelassen
  { satz: "felderheilen", ziel: ["Doppellauf: ein Trockenlauf bleibt frei"], ersetze: [[HEILF, "if (!trocken && laufend)", "if (laufend)"]] }, // stre-T-825 Trockenlauf vom Doppellauf gesperrt
  { satz: "felderheilen", ziel: ["mehrere Scheiben: vier Scheiben, drei Pausen","mehrere Scheiben: die Zaehlzeile nennt die Scheiben"], ersetze: [[HEILF, "bericht.scheiben.push({ ms: Date.now() - t0, dokumente: bericht.dokumente - vorher })", "void 0"]] }, // stre-T-825 Scheiben nicht gemessen
  { satz: "felderheilen", ziel: ["mehrere Scheiben: der Bericht misst jede Pause"], ersetze: [[HEILF, "bericht.pausen.push(Date.now() - p0)", "void 0"]] }, // stre-T-825 Pausen nicht gemessen
  { satz: "felderheilen", ziel: ["Nachzug in der Pause: der Heillauf haelt an"], ersetze: [[HEILF, "bericht.offen = bericht.scheiben.length > 1", "bericht.offen = false"]] }, // stre-T-825 Halt am Riegel nicht offen
  { satz: "felderheilen", ziel: ["Startlauf: kehrt ohne Versprechen zurueck"], ersetze: [[HEILF, "  return { lauf }\n", "  return lauf\n"]] }, // stre-T-825 Startlauf gibt das Versprechen zurueck
  { satz: "felderheilen", ziel: ["Startlauf: der Lauf laeuft danach weiter"], ersetze: [[HEILF, "const lauf = felderHeilen(optionen).catch(() => {", "const lauf = Promise.resolve().catch(() => {"]] }, // stre-T-825 Startlauf stoesst nichts an
  { satz: "felderheilen", ziel: ["mehrere Scheiben: der Lauf meldet nicht offen"], ersetze: [[HEILF, "bericht.grund = \"gelaufen\"", "bericht.grund = \"gelaufen\"; bericht.offen = true"]] }, // stre-T-825 fertiger Lauf meldet offen
  { satz: "felderheilen", ziel: ["Abbruch: der naechste Start heilt den Rest","Abbruch: der naechste Start setzt den Merker"], ersetze: [[HEILF, "if (!trocken && laufend) { bericht.grund = \"laeuft\"; return bericht }", "if (!trocken && (laufend || merker.weiter)) { bericht.grund = \"laeuft\"; return bericht }"]] }, // stre-T-825 Fortsetzung beim naechsten Start gesperrt
  { satz: "felderheilen", ziel: ["Nachzug in der Pause: der Riegel bleibt beim Nachzug"], ersetze: [[HEILF, "riegel.marke = await nachzugRiegelNehmen(RUECKLAUF_ZWECK)", "riegel.marke = (await nachzugRiegelLoesen(String(globalThis.game.settings.get(MODULE_ID, SETTING.nachzugRiegel))), await nachzugRiegelNehmen(RUECKLAUF_ZWECK))"]] }, // stre-T-825 Riegel des Nachzugs uebernommen
  { satz: "heilung", ziel: ["Endkontrolle /l/: das Tag bleibt lokal, gezaehlt"], ersetze: [[SETTINGS, "(?:${Object.values(STREAM_RAUM_BUCHSTABE).join(\"|\")})", "[acs]"]] },
  // stre-T-208: frueher Strukturprobe in flaggen.
  { satz: "einbau", ziel: ["ready: die Schluessellaeufe laufen je einmal, Altseiten, fremde Flags, eigene Flags, Register, Adressfelder"], ersetze: [[EINSTIEG, "    await flaggenUmstellen()\n", "    void 0\n"]] },
  // stre-T-687: das Kreaturenregister schluesselfrei (stream-register.mjs).
  { satz: "register", ziel: ["Z1: Speicher und Einstellung sind gleich","Z4: der zweite Lauf schreibt nichts","Z6: die uebrigen Felder werden geschrieben"], ersetze: [[REGIST, "        const lebend = registerLebend()\n", "        const lebend = structuredClone(registerLebend())\n"]] },
  { satz: "register", ziel: ["Z1: das Speicherobjekt ist dasselbe, nicht ersetzt","Z11: der waehrend des Schreibens angelegte Eintrag bleibt im Speicher","Z11: der Speicher ist dasselbe Objekt"], ersetze: [[REGIST, "        const lebend = registerLebend()\n", "        const lebend = structuredClone(registerLebend())\n"], [REGIST, "          bericht.felder = gesetzt\n", "          bericht.felder = gesetzt\n          if (bu()) bu().beneosTokens = lebend\n"]] },
  { satz: "register", ziel: ["Z3: ohne Schluessel kein Schreiben"], ersetze: [[REGIST, "  if (!streamKey()) { bericht.grund = \"ohne schluessel\"; return bericht }\n", ""]] },
  { satz: "register", ziel: ["Z3: ohne Spielleitung kein Schreiben"], ersetze: [[REGIST, "  if (!globalThis.game?.user?.isGM) { bericht.grund = \"kein gm\"; return bericht }\n", ""]] },
  { satz: "register", ziel: ["Z6: der zwischendurch gesetzte Wert bleibt","Z6: die uebrigen Felder werden geschrieben"], ersetze: [[REGIST, "if (eintrag && eintrag[t.feld] === t.alt)", "if (eintrag)"]] },
  { satz: "register", ziel: ["Z2: der Bericht zaehlt null Felder","Z5: Reste werden gezaehlt, die Felder trotzdem geschrieben","Z6: der zwischendurch gesetzte Wert bleibt","Z6: die uebrigen Felder werden geschrieben","Z11: der waehrend des Schreibens angelegte Eintrag bleibt im Speicher","Z10: der naechste Start findet das Zurueckgeschriebene und heilt es","ohne Speicher: die Einstellung wird schluesselfrei","Riegel besetzt: nichts geschrieben, Grund riegel","Z7 Fehler: gezaehlt, ohne Felder","kaputtes Register: nichts geschrieben"], ersetze: [[REGIST, "  if (!streamKey()) { bericht.grund = \"ohne schluessel\"; return bericht }\n", "  if (!streamKey()) { bericht.grund = \"ohne schluessel\"; return bericht }\n  if (globalThis.registerErledigt && !trocken) { bericht.grund = \"erledigt\"; return bericht }\n"], [REGIST, "          bericht.felder = gesetzt\n", "          bericht.felder = gesetzt\n          globalThis.registerErledigt = true\n"]] },
  { satz: "register", ziel: ["Z5: avatar bleibt stehen, auch als Toradresse","Z5: Reste werden gezaehlt, die Felder trotzdem geschrieben"], ersetze: [[REGIST, "const FELDER = [\"token\", \"topDown\"]", "const FELDER = [\"token\", \"topDown\", \"avatar\"]"]] },
  { satz: "register", ziel: ["Z5: Reste werden gezaehlt, die Felder trotzdem geschrieben"], ersetze: [[REGIST, "    rest += schluesselStellen(JSON.stringify(nachher))\n", "    rest += 0\n"]] },
  { satz: "register", ziel: ["Riegel besetzt: nichts geschrieben, Grund riegel"], ersetze: [[REGIST, "      if (!marke) { bericht.grund = \"riegel\"; return bericht }\n", ""]] },
  { satz: "register", ziel: ["Z7 Fehler: keine Zeile nennt einen Schluessel"], ersetze: [[REGIST, "        console.warn(\"Beneos Stream | Register nicht geschrieben\")\n", "        console.warn(\"Beneos Stream | Register nicht geschrieben\", String(_e))\n"]] },
  { satz: "register", ziel: ["Z1: der Riegel ist danach wieder frei","Z10: der naechste Start findet das Zurueckgeschriebene und heilt es","Z7 Fehler: der Riegel ist wieder frei"], ersetze: [[REGIST, "        await nachzugRiegelLoesen(marke)\n", "\n"]] },
  { satz: "register", ziel: ["trocken: zaehlt und schreibt nichts"], ersetze: [[REGIST, "    if (trocken) {\n", "    if (false) {\n"]] },
  { satz: "register", ziel: ["ohne Speicher: die Einstellung wird schluesselfrei"], ersetze: [[REGIST, "  if (roh && typeof roh === \"object\") return roh\n", "  if (roh && typeof roh === \"object\") return roh\n  return null\n"]] },
  { satz: "register", ziel: ["kaputtes Register: nichts geschrieben"], ersetze: [[REGIST, "  } catch (_e) {\n    return null\n  }", "  } catch (_e) {\n    return {}\n  }"]] },
  { satz: "register", ziel: ["Z7: die Zaehlzeile steht da"], ersetze: [[REGIST, "  console.log(`Beneos Stream | Register${trocken ? \" (trocken)\" : \"\"}: ${bericht.felder} Felder `", "  void (`${bericht.felder} Felder `"]] },
  { satz: "register", ziel: ["die Funktion ist exportiert"], ersetze: [[REGIST, "export async function registerUmstellen(", "async function registerUmstellen("]] },
  { satz: "register", ziel: ["Z1: token mit altem Schluessel wird schluesselfrei","Z1: topDown wird schluesselfrei","Z1: token mit heutigem Schluessel wird schluesselfrei","Z1: die Einstellung traegt keinen Schluessel mehr","Z1: genau ein Schreibzugriff auf das Register","Z1: der Bericht zaehlt drei Felder","Z8: die Leseseite macht daraus die Toradresse mit dem Schluessel von heute","Z5: Reste werden gezaehlt, die Felder trotzdem geschrieben","trocken: zaehlt und schreibt nichts","Z6: der zwischendurch gesetzte Wert bleibt","Z6: die uebrigen Felder werden geschrieben","Z11: der waehrend des Schreibens angelegte Eintrag bleibt im Speicher","Z10: der naechste Start findet das Zurueckgeschriebene und heilt es","ohne Speicher: die Einstellung wird schluesselfrei","Riegel besetzt: nichts geschrieben, Grund riegel","Z7 Fehler: gezaehlt, ohne Felder"], ersetze: [[REGIST, "      const neu = schluesselfreiAdresse(alt)\n", "      const neu = alt\n"]] },
  { satz: "register", ziel: ["Z1: token mit altem Schluessel wird schluesselfrei","Z1: topDown wird schluesselfrei","Z1: token mit heutigem Schluessel wird schluesselfrei","Z1: der Bericht zaehlt drei Felder","Z1: lokale und freie Eintraege bleiben","Z8: die Leseseite macht daraus die Toradresse mit dem Schluessel von heute","Z2: ohne Toradresse kein Schreibzugriff","Z2: die Einstellung bleibt zeichengleich","Z2: der Speicher bleibt gleich","Z2: der Bericht zaehlt null Felder","Z5: Reste werden gezaehlt, die Felder trotzdem geschrieben","trocken: zaehlt und schreibt nichts","Z6: die uebrigen Felder werden geschrieben","Z10: der naechste Start findet das Zurueckgeschriebene und heilt es","ohne Speicher: die Einstellung wird schluesselfrei"], ersetze: [[REGIST, "      const neu = schluesselfreiAdresse(alt)\n", "      const neu = schluesselfreiAdresse(alt).replace(\"beneos://c/\", \"beneos://a/\")\n"]] },
  { satz: "register", ziel: ["Z1: token mit altem Schluessel wird schluesselfrei","Z1: topDown wird schluesselfrei","Z1: token mit heutigem Schluessel wird schluesselfrei","Z1: die Einstellung traegt keinen Schluessel mehr","Z1: Speicher und Einstellung sind gleich","Z1: genau ein Schreibzugriff auf das Register","Z8: die Leseseite macht daraus die Toradresse mit dem Schluessel von heute","Z11: der waehrend des Schreibens angelegte Eintrag bleibt im Speicher","Z10: der naechste Start findet das Zurueckgeschriebene und heilt es","ohne Speicher: die Einstellung wird schluesselfrei","Z7 Fehler: gezaehlt, ohne Felder"], ersetze: [[REGIST, "          await game.settings.set(MODULE_ID, REGISTER, JSON.stringify(lebend))\n", "\n"]] },
  { satz: "register", ziel: ["Z7: keine Zeile nennt einen Schluessel","Z7 Fehler: keine Zeile nennt einen Schluessel"], ersetze: [[REGIST, "eintrag[t.feld] = t.neu; gesetzt++ }\n", "eintrag[t.feld] = t.neu; gesetzt++; console.log(t.alt) }\n"]] },
  { satz: "register", ziel: ["Z7: der Bericht nennt keinen Schluessel"], ersetze: [[REGIST, "    bericht.rest = vorab.rest\n", "    bericht.rest = vorab.rest\n    bericht.liste = vorab.treffer\n"]] },
  { satz: "register", ziel: ["Z1: Speicher und Einstellung sind gleich","Z4: der zweite Lauf schreibt nichts","Z2: ohne Toradresse kein Schreibzugriff","Z2: die Einstellung bleibt zeichengleich"], ersetze: [[REGIST, "    } else if (vorab.treffer.length) {\n", "    } else if (true) {\n"], [REGIST, "        if (gesetzt) {\n", "        if (true) {\n"], [REGIST, "JSON.stringify(lebend))", "JSON.stringify(lebend, null, 1))"]] },
  { satz: "register", ziel: ["Z7 Fehler: gezaehlt, ohne Felder"], ersetze: [[REGIST, "        bericht.fehler++\n", "\n"]] },
  { satz: "register", ziel: ["Z4: der zweite Lauf schreibt nichts","Z2: der Bericht zaehlt null Felder","Z7 Fehler: gezaehlt, ohne Felder"], ersetze: [[REGIST, "    bericht.grund = \"gelaufen\"\n", "    bericht.grund = \"gelaufen\"\n    bericht.felder ||= 1\n"]] },
  { satz: "register", ziel: ["Z12: der Eintrag des zweiten GM bleibt in der Einstellung","Z12: sein token steht schluesselfrei","Z12: sein topDown bleibt wie er war","Z12: der Speicher kennt den Eintrag jetzt auch, als dasselbe Objekt"], ersetze: [[REGIST, "          uebernehmeFremde(lebend)\n", "\n"]] },
  { satz: "register", ziel: ["Z12: sein token steht schluesselfrei","Z12: die Einstellung traegt keinen Schluessel"], ersetze: [[REGIST, "      if (typeof frei[feld] === \"string\") frei[feld] = schluesselfreiAdresse(frei[feld])\n", "\n"]] },
  { satz: "register", ziel: ["Z12: der Speicher kennt den Eintrag jetzt auch, als dasselbe Objekt","Z12: Speicher und Einstellung sind gleich"], ersetze: [[REGIST, "          uebernehmeFremde(lebend)\n          await game.settings.set(MODULE_ID, REGISTER, JSON.stringify(lebend))\n", "          const kopie = structuredClone(lebend)\n          uebernehmeFremde(kopie)\n          await game.settings.set(MODULE_ID, REGISTER, JSON.stringify(kopie))\n"]] },
  { satz: "register", ziel: ["Z12: der Bericht zaehlt nur die eigenen Felder"], ersetze: [[REGIST, "    lebend[id] = frei\n  }\n}\n", "    lebend[id] = frei\n  }\n  return 1\n}\n"], [REGIST, "          uebernehmeFremde(lebend)\n", "          gesetzt += uebernehmeFremde(lebend) ?? 0\n"]] },
  { satz: "register", ziel: ["Z1: uebrige Felder des Goblin-Eintrags bleiben","Z1: uebrige Felder des Troll-Eintrags bleiben"], ersetze: [[REGIST, "{ eintrag[t.feld] = t.neu; gesetzt++ }", "{ eintrag[t.feld] = t.neu; delete eintrag.actorName; eintrag.avatar = t.neu; gesetzt++ }"]] },
  { satz: "register", ziel: ["Z1: Speicher und Einstellung sind gleich"], ersetze: [[REGIST, "  return globalThis.BeneosUtility ?? globalThis.game?.beneos?.BeneosUtility\n", "  return globalThis.BeneosUtility\n"]] },
  { satz: "einbau", ziel: ["ready: die Schluessellaeufe laufen je einmal, Altseiten, fremde Flags, eigene Flags, Register, Adressfelder"], ersetze: [[EINSTIEG, "    await registerUmstellen()\n", "    void 0\n"]] },
  { satz: "einbau", ziel: ["Modus aus mit Schluessel: Register-Trockenlauf ueber game.beneos.stream laeuft nur zaehlend"], ersetze: [[EINSTIEG, "    registerUmstellen: (optionen) => registerUmstellen(optionen),\n", "    registerUmstellen: () => registerUmstellen(),\n"]] },
  { satz: "einbau", ziel: ["ready: die Schluessellaeufe laufen je einmal, Altseiten, fremde Flags, eigene Flags, Register, Adressfelder"], ersetze: [[EINSTIEG, "  felderHeilenStarten()\n", "  void 0\n"]] }, // stre-T-825 Feldheilung nicht angestossen (W5)
  { satz: "einbau", ziel: ["[Struktur] der Weltstart stoesst die Feldheilung ohne Warten an"], ersetze: [[EINSTIEG, "  felderHeilenStarten()\n", "  await felderHeilen()\n"]] }, // stre-T-825 Weltstart wartet wieder auf die Feldheilung
  { satz: "einbau", ziel: ["Modus aus mit Schluessel: Feldheilung-Trockenlauf ueber game.beneos.stream laeuft nur zaehlend"], ersetze: [[EINSTIEG, "    felderHeilen: (optionen) => felderHeilen(optionen),\n", "    felderHeilen: () => felderHeilen(),\n"]] }, // stre-T-825 api ohne trocken (W6)
  // ---------------------------------------------------------------- html, fremde Flags (Kalt-Review W1)
  { satz: "html", ziel: ["H16 Update mit Punktpfad: fremdes Flag bleibt"], ersetze: [[HTML, "  for (const k of Object.keys(wert)) {\n    if (fremderFlagpfad(k)) continue\n", "  for (const k of Object.keys(wert)) {\n"]] },
  { satz: "html", ziel: ["H16 Aenderung mit Punktpfad: fremdes Flag bleibt"], ersetze: [[HTML, "    for (const [k, v] of Object.entries(wert)) {\n      if (fremderFlagpfad(k)) continue\n", "    for (const [k, v] of Object.entries(wert)) {\n"]] },
  { satz: "html", ziel: ["H16 Update verschachtelt: fremdes Flag bleibt", "H16 Update mit Punktpfad bis flags: fremdes Flag bleibt", "H17 fremdes Flag bleibt"], ersetze: [[HTML, "    if (istFlagsSchluessel(k) && isObj(v)) {\n      // Eine Huelle", "    if (false) {\n      // Eine Huelle"]] },
  { satz: "html", ziel: ["H16 Anlegen: nur das eigene Feld wird gewandelt", "H16 Altseiten: fremde Flags werden nicht geschrieben", "H16 unter einem fremden Flag bleibt auch ein tieferes eigenes Flag unberuehrt"], ersetze: [[HTML, "      if (istFlagsSchluessel(k) && isObj(v)) {\n        const t = differenz(nurEigeneFlags(v)", "      if (false) {\n        const t = differenz(nurEigeneFlags(v)"]] },
  { satz: "html", ziel: ["H16 Gegenprobe Update: das eigene Flag wird Form (a)", "H16 Gegenprobe Update: ein eigenes Flag als Text wird Form (a)"], ersetze: [[HTML, "  if (MODULE_ID in flags) aus[MODULE_ID] = flags[MODULE_ID]\n", ""]] },
  { satz: "html", ziel: ["H16 Gegenprobe Update: ein eigenes Flag als Text wird Form (a)"], ersetze: [[HTML, "      Object.assign(v, huelle)\n", ""]] },
  { satz: "html", ziel: ["H16 Update verschachtelt: fremdes Flag bleibt", "H16 Anlegen: nur das eigene Feld wird gewandelt"], ersetze: [[HTML, "  if (MODULE_ID in flags) aus[MODULE_ID] = flags[MODULE_ID]\n", "  Object.assign(aus, flags)\n"]] },
  { satz: "html", ziel: ["H16 Gegenprobe Update mit Punktpfad: das eigene Flag wird Form (a)"], ersetze: [[HTML, "  return !!m && m[1] !== MODULE_ID\n", "  return !!m\n"]] },
  { satz: "html", ziel: ["H16 Update mit Punktpfad bis flags: fremdes Flag bleibt"], ersetze: [[HTML, "return k === \"flags\" || k.endsWith(\".flags\")", "return k === \"flags\""]] },
  // ---------------------------------------------------------------- export (stre-T-134)
  { satz: "export", ziel: ["das Modul laesst sich laden"], ersetze: [[EXPORT, "const MARKE = Symbol.for(\"beneos.stream.export\")\n", "const MARKE = Symbol.for(\"beneos.stream.export\")\nthrow new Error(\"sabotiert\")\n"]] },
  { satz: "export", ziel: ["mit Huelle: toCompendium traegt den Schluessel 0 Mal","mit Huelle: exportToJSON traegt den Schluessel 0 Mal","fremdes audiofile wird beneos://","eigenes HTML: das Bild wird Form (a)","fremder Text: der Satz bleibt zeichengleich","nicht rundlaufende Toradresse: 0 Mal","nackter Schluessel im Text: 0 Mal","Abenteuerexport mit clearFlags:false: 0 Mal","Unterklasse haengt nach super eine Toradresse an: 0 Mal","die fremde Huelle davor: ihr Wert bleibt, ohne Schluessel","Vertraeglichkeit: 0 Mal","geerbte Methode: 0 Mal","fremdes HTML im Export: 0 Mal"], ersetze: [[EXPORT, "    wickleExport(klasse.prototype)\n", "\n"]] },
  { satz: "export", ziel: ["das Original laeuft genau einmal"], ersetze: [[EXPORT, "    const daten = (eigen ?? eltern.toCompendium).apply(this, args)\n", "    ;(eigen ?? eltern.toCompendium).apply(this, args)\n    const daten = (eigen ?? eltern.toCompendium).apply(this, args)\n"]] },
  { satz: "export", ziel: ["Szene: was nach super kommt, bleibt","das Original laeuft genau einmal","die fremde Huelle davor: ihr Wert bleibt, ohne Schluessel"], ersetze: [[EXPORT, "  const eigen = Object.hasOwn(proto, \"toCompendium\") ? proto.toCompendium : null\n", "  const eigen = null\n"]] },
  { satz: "export", ziel: ["_source behaelt die Toradresse (die Welt spielt wie vorher)"], ersetze: [[EXPORT, "      exportSchluesselfrei(daten)\n", "      exportSchluesselfrei(daten)\n      exportSchluesselfrei(this._source)\n"]] },
  { satz: "export", ziel: ["eigenes schluesselfreies Feld bleibt bytegleich","eigenes Flag bleibt bytegleich"], ersetze: [[EXPORT, "  let neu = text.replace(TOR_IM_TEXT, (a) => (istMaskiert(a) ? a : wandle(a)))\n", "  let neu = text.replace(/^beneos:\\/\\//, \"-\").replace(TOR_IM_TEXT, wandle)\n"]] },
  { satz: "export", ziel: ["das Kommando daneben bleibt","Abenteuerexport: die Kennung bleibt"], ersetze: [[EXPORT, "  let neu = text.replace(TOR_IM_TEXT, (a) => (istMaskiert(a) ? a : wandle(a)))\n", "  let neu = /:\\/\\//.test(text) ? text.replace(TOR_IM_TEXT, wandle) : \"-\"\n"]] },
  { satz: "export", ziel: ["eigenes HTML: das Bild wird Form (a)"], ersetze: [[EXPORT, "  if (streamKey()) htmlTiefSchluesselfrei(daten)\n", "\n"]] },
  { satz: "export", ziel: ["fremder Text: der Satz bleibt zeichengleich","alter Schluessel unter dem heutigen Tor: wird beneos://","alter Schluessel unter frueherem Tor der Zone: 0 Mal"], ersetze: [[EXPORT, "  let neu = text.replace(TOR_IM_TEXT, (a) => (istMaskiert(a) ? a : wandle(a)))\n", "  let neu = text\n"]] },
  { satz: "export", ziel: ["eigenes HTML mit zwei Adressen: 0 Mal","fremder Text mit zwei Adressen: 0 Mal","nackter Schluessel im Text: 0 Mal","nicht rundlaufende Toradresse: 0 Mal"], ersetze: [[EXPORT, "  let neu = text.replace(TOR_IM_TEXT, (a) => (istMaskiert(a) ? a : wandle(a)))\n", "  let neu = text\n"], [EXPORT, "  for (const form of formen) if (neu.includes(form)) neu = neu.split(form).join(\"-\")\n", "\n"]] },
  { satz: "export", ziel: ["nackter Schluessel im Text: 0 Mal"], ersetze: [[EXPORT, "  for (const form of formen) if (neu.includes(form)) neu = neu.split(form).join(\"-\")\n", "\n"]] },
  { satz: "export", ziel: ["kodierter Schluessel mit Sonderzeichen im Text: 0 Mal"], ersetze: [[EXPORT, "  return [...new Set([k, encodeURIComponent(k)])]\n", "  return [k]\n"]] },
  { satz: "export", ziel: ["nicht rundlaufende Toradresse: maskiert statt umgedeutet"], ersetze: [[TORMASKE, "  return frei !== adresse ? frei : maskiere(adresse)\n", "  return frei\n"], [EXPORT, "  for (const form of formen) if (neu.includes(form)) neu = neu.split(form).join(\"-\")\n", "\n"]] },
  { satz: "export", ziel: ["alter Schluessel unter frueherem Tor der Zone: 0 Mal","ohne Schluessel: die Toradresse wird maskiert"], ersetze: [[TORMASKE, "  return frei !== adresse ? frei : maskiere(adresse)\n", "  return frei\n"]] },
  { satz: "export", ziel: ["fremdes audiofile wird beneos://","alter Schluessel unter dem heutigen Tor: wird beneos://","die fremde Huelle davor: ihr Wert bleibt, ohne Schluessel"], ersetze: [[TORMASKE, "  return frei !== adresse ? frei : maskiere(adresse)\n", "  return maskiere(adresse)\n"]] },
  { satz: "export", ziel: ["fremder Host ausserhalb der Zone bleibt bytegleich"], ersetze: [["scripts/stream/stream-tormaske.mjs", "  if (!erlaubteBasis(`https://${t[2]}`)) return adresse\n", "\n"]] },
  { satz: "export", ziel: ["fremde Nicht-Beneos-Adresse bleibt bytegleich","fremder Host ausserhalb der Zone bleibt bytegleich"], ersetze: [["scripts/stream/stream-tormaske.mjs", "  if (!erlaubteBasis(`https://${t[2]}`)) return adresse\n", "\n"], ["scripts/stream/stream-tormaske.mjs", "const TOR_IM_TEXT = new RegExp(`https?://[^/\\\\s\"'<>]+/(?:${RAEUME})/(?:(?!https?://)[^\\\\s\"'<>])+`, \"gi\")", "const TOR_IM_TEXT = new RegExp(`https?://[^/\\\\s\"'<>]+/[^/\\\\s\"'<>]+/[^\\\\s\"'<>]+`, \"gi\")"], ["scripts/stream/stream-tormaske.mjs", "const SCHLUESSELSTUECK = new RegExp(`^(https?://([^/\\\\s\"'<>]+))/(${RAEUME})/", "const SCHLUESSELSTUECK = new RegExp(`^(https?://([^/\\\\s\"'<>]+))/([^/\\\\s\"'<>]+)/"]] },
  { satz: "export", ziel: ["fremdes audiofile wird beneos://","fremder Text mit zwei Adressen: 0 Mal"], ersetze: [[EXPORT, "      tief(v, formen, tiefe + 1, zahl)\n", "\n"]] },
  { satz: "export", ziel: ["zweimal gewandelt aendert nichts mehr"], ersetze: [[EXPORT, "      if (neu !== v) { wert[k] = neu; zahl.n++ }\n", "      wert[k] = neu; zahl.n++\n"]] },
  { satz: "export", ziel: ["Unterklasse haengt nach super eine Toradresse an: 0 Mal"], ersetze: [[EXPORT, "  if (!proto || Object.hasOwn(proto, MARKE)) return\n", "  if (!proto || MARKE in proto) return\n"]] },
  { satz: "export", ziel: ["ein zweiter Einbau wickelt nicht doppelt"], ersetze: [[EXPORT, "  if (!proto || Object.hasOwn(proto, MARKE)) return\n", "  if (!proto) return\n"]] },
  { satz: "export", ziel: ["die Wandlung wirft: der Export wirft auch"], ersetze: [[EXPORT, "      throw new Error(\"Beneos Stream | Export angehalten, die Daten liessen sich nicht schluesselfrei machen\")\n", "      return daten\n"]] },
  { satz: "export", ziel: ["die Fehlermeldung traegt den Schluessel 0 Mal"], ersetze: [[EXPORT, "      throw new Error(\"Beneos Stream | Export angehalten, die Daten liessen sich nicht schluesselfrei machen\")\n", "      throw _e\n"]] },
  { satz: "export", ziel: ["create: genau ein update"], ersetze: [[EXPORT, "    if (BEHORCHT.has(art)) continue\n", "\n"]] },
  { satz: "export", ziel: ["create: genau ein update","create: das fremde audiofile wird Toradresse","Abenteuerimport, neue Szene: die Kachel heilt","Haken createTile gesetzt"], ersetze: [[EXPORT, "    globalThis.Hooks.on(`create${art}`", "    globalThis.Hooks.on(`erzeugt${art}`"]] },
  { satz: "export", ziel: ["JSON-Import (noHook): das fremde Flag der Szene wird Toradresse","JSON-Import (noHook): die eingebettete Kachel heilt mit","JSON-Import (noHook): die Kachel traegt ihre Kennung","Abenteuerimport, vorhandene Szene (noHook): die Kachel heilt","Haken updateScene gesetzt"], ersetze: [[EXPORT, "    globalThis.Hooks.on(`update${art}`", "    globalThis.Hooks.on(`geaendert${art}`"]] },
  { satz: "export", ziel: ["JSON-Import (noHook): das fremde Flag der Szene wird Toradresse","Einzelkind: die Marke heilt"], ersetze: [[EXPORT, "  if (eigen) { await doc.update(eigen); schreibe++ }\n", "\n"]] },
  { satz: "export", ziel: ["JSON-Import (noHook): die eingebettete Kachel heilt mit","JSON-Import (noHook): die Kachel traegt ihre Kennung","Abenteuerimport, neue Szene: die Kachel heilt","Abenteuerimport, vorhandene Szene (noHook): die Kachel heilt","Kind: der Gegenstand heilt"], ersetze: [[EXPORT, "    if (teile.length) { await doc.updateEmbeddedDocuments(klasse, teile); schreibe++ }\n", "\n"]] },
  { satz: "export", ziel: ["JSON-Import (noHook): die Kachel traegt ihre Kennung","Enkel: er traegt seine Kennung"], ersetze: [[EXPORT, "      if (a) teile.push({ ...a, _id: kind.id })\n", "      if (a) teile.push({ ...a })\n"]] },
  { satz: "export", ziel: ["ohne beneos://: kein update"], ersetze: [[EXPORT, "        if (!zahl.n) continue\n", "\n"]] },
  { satz: "export", ziel: ["beneos:// nur im eigenen Flag: kein update","create: das eigene Flag wird nicht geschrieben"], ersetze: [[EXPORT, "        if (ns === MODULE_ID) continue\n", "\n"]] },
  { satz: "export", ziel: ["Spieler: kein update"], ersetze: [[EXPORT, "  if (!globalThis.game?.user?.isGM) return false\n", "\n"]] },
  { satz: "export", ziel: ["fremder Nutzer: kein update"], ersetze: [[EXPORT, "  if (userId !== globalThis.game.user.id) return false\n", "\n"]] },
  { satz: "export", ziel: ["Kompendiumsdokument: kein update"], ersetze: [[EXPORT, "  if (!doc || doc.pack || doc.parent?.pack) return false\n", "  if (!doc || doc.parent?.pack) return false\n"]] },
  { satz: "export", ziel: ["eingebettet im Kompendium: kein update"], ersetze: [[EXPORT, "  if (!doc || doc.pack || doc.parent?.pack) return false\n", "  if (!doc || doc.pack) return false\n"]] },
  { satz: "export", ziel: ["update ohne beneos:// in der Aenderung: kein update"], ersetze: [[EXPORT, "      if (!darfHeilen(doc, userId) || !traegtPlatzhalter(aenderung)) return undefined\n", "      if (!darfHeilen(doc, userId)) return undefined\n"]] },
  { satz: "export", ziel: ["fremde Huelle spaeter an der Elternklasse: genau ein Ruf","fremde Huelle spaeter an der Elternklasse: ihr Flag bleibt"], ersetze: [[EXPORT, "  const eigen = Object.hasOwn(proto, \"toCompendium\") ? proto.toCompendium : null\n", "  const eigen = proto.toCompendium\n"]] },
  { satz: "export", ziel: ["Schluessel im Eigenschaftsnamen: der Export wirft","Schluessel tiefer als 40: der Export wirft"], ersetze: [[EXPORT, "  if (formen.some((form) => rest.includes(form))) throw new Error(\"Beneos Stream | Schluessel nach der Wandlung\")\n", "\n"]] },
  { satz: "export", ziel: ["ohne Schluessel im Ergebnis: der Export wirft nicht"], ersetze: [[EXPORT, "  if (formen.some((form) => rest.includes(form))) throw new Error(\"Beneos Stream | Schluessel nach der Wandlung\")\n", "  if (formen.length) throw new Error(\"Beneos Stream | Schluessel nach der Wandlung\")\n"]] },
  { satz: "export", ziel: ["fremdes HTML nach dem Rundlauf: wie vorher"], ersetze: [[EXPORT, "const PLATZHALTER_IM_TEXT = /beneos:\\/\\/[^\\s\"'<>]+/gi\n", "const PLATZHALTER_IM_TEXT = /^beneos:\\/\\/[^\\s\"'<>]+$/gi\n"]] },
  { satz: "export", ziel: ["Enkel: der Effekt heilt","Enkel: er traegt seine Kennung"], ersetze: [[EXPORT, "    for (const kind of kinder) schreibe += await heileKinder(kind, tiefe + 1)\n", "\n"]] },
  { satz: "export", ziel: ["Enkel: der Effekt heilt"], ersetze: [[EXPORT, "  if (tiefe > 4) return 0\n", "  if (tiefe > 0) return 0\n"]] },
  { satz: "export", ziel: ["Einzelkind: das Heilen wirft nicht"], ersetze: [[EXPORT, "    if (typeof sammlung?.[Symbol.iterator] !== \"function\") continue\n", "\n"]] },
  { satz: "export", ziel: ["Einzelkind: das Delta steht nicht im Update der Marke"], ersetze: [[EXPORT, "      if (tiefe === 0 && ohne.has(k)) continue\n", "\n"]] },
  // stre-T-135 E2: fremder Schluessel wird der eigene.
  { satz: "export", ziel: ["create: fremder Schluessel wird der eigene","update: fremder Schluessel in der Aenderung heilt","mitten im Text: fremder Schluessel wird der eigene"], ersetze: [[EXPORT, "    if (!neu.includes(\"://\")) return neu\n", "    return neu\n"]] },
  { satz: "export", ziel: ["maskierter Schluessel (-) bleibt (kein update)"], ersetze: [[EXPORT, "  if (k === \"-\" || k.startsWith(\"z.\")) return adresse\n", "  if (k.startsWith(\"z.\")) return adresse\n"]] },
  { satz: "export", ziel: ["Form z. bleibt (kein update)"], ersetze: [[EXPORT, "  if (k === \"-\" || k.startsWith(\"z.\")) return adresse\n", "  if (k === \"-\") return adresse\n"]] },
  { satz: "export", ziel: ["update: fremder Schluessel in der Aenderung heilt"], ersetze: [[EXPORT, "    return zahl.n > 0 || schluesselStellen(JSON.stringify(wert)) > 0\n", "    return false\n"]] },
  { satz: "export", ziel: ["create: fremder Host bleibt (kein update)"], ersetze: [[EXPORT, "  const frei = schluesselfreiAdresse(adresse)\n  if (frei === adresse) return adresse\n", "  const frei = schluesselfreiAdresse(adresse.replace(/^https?:\\/\\/[^/]+/, \"https://gate.beneos.stream\"))\n  if (frei === adresse) return adresse\n"]] },
  { satz: "export", ziel: ["mitten im Text: fremder Schluessel wird der eigene"], ersetze: [[EXPORT, "    return ersetzeFrei(neu, TOR_IM_TEXT, eigenerSchluessel, zahl)\n", "    return ersetzeFrei(neu, new RegExp(`^${TOR_IM_TEXT.source}$`, \"gi\"), eigenerSchluessel, zahl)\n"]] },
  { satz: "export", ziel: ["create: eigener Schluessel bleibt zeichengleich (kein update)"], ersetze: [[EXPORT, "    if (e !== a) zahl.n++\n", "    zahl.n++\n"]] },
  // Nachpruefung T-135: freie Treffer, https, Zerleger, Vorfilter auf den Werten.
  { satz: "export", ziel: ["in der Anfrage einer fremden Adresse: kein update","im Pfad einer fremden Adresse: kein update","im Attribut einer fremden Adresse mit Leerraum: kein update","beneos:// in der Anfrage einer fremden Adresse: kein update"], ersetze: [[EXPORT, "    if (!frei) return a\n", "\n"]] },
  { satz: "export", ziel: ["hinter einem Host ohne Schema: kein update"], ersetze: [[EXPORT, "  return !/[/\\\\]|:\\S/.test(text.slice(i, off))\n", "  return !/[\\\\]|:\\S/.test(text.slice(i, off))\n"]] },
  { satz: "export", ziel: ["hinter einem Schema ohne Schraegstrich: kein update"], ersetze: [[EXPORT, "  return !/[/\\\\]|:\\S/.test(text.slice(i, off))\n", "  return !/[/\\\\]/.test(text.slice(i, off))\n"]] },
  { satz: "export", ziel: ["hinter einem Windows-Pfad: kein update"], ersetze: [[EXPORT, "  return !/[/\\\\]|:\\S/.test(text.slice(i, off))\n", "  return !/[/]|:\\S/.test(text.slice(i, off))\n"]] },
  { satz: "export", ziel: ["Gegenprobe: je Absatz eine fremde Adresse, beide heilen"], ersetze: [[EXPORT, "const GRENZE_LINKS = /[<>\"'\\n\\r]/\n", "const GRENZE_LINKS = /[\\n\\r]/\n"]] },
  { satz: "export", ziel: ["Gegenprobe: ganzer Attributwert heilt"], ersetze: [[EXPORT, "const GRENZE_LINKS = /[<>\"'\\n\\r]/\n", "const GRENZE_LINKS = /[<>'\\n\\r]/\n"]] },
  { satz: "export", ziel: ["mitten im Text: fremder Schluessel wird der eigene"], ersetze: [[EXPORT, "    ab = off + a.length\n", "\n"]] },
  { satz: "export", ziel: ["http mit fremdem Schluessel: kein update"], ersetze: [[EXPORT, "  if (!/^https:\\/\\//i.test(adresse)) return adresse\n", "\n"]] },
  { satz: "export", ziel: ["eigener Schluessel mit Rueckstrich: kein update"], ersetze: [[EXPORT, "  if (seg[1] !== t[3] || seg[2] !== k) return adresse\n", "\n"]] },
  { satz: "export", ziel: ["update: fremde Adresse im HTML-Attribut heilt","update: fremde Adresse vor Zeilenumbruch heilt","update: fremde Adresse vor Tabulator heilt"], ersetze: [[EXPORT, "    return zahl.n > 0 || schluesselStellen(JSON.stringify(wert)) > 0\n", "    return false\n"]] },
  { satz: "export", ziel: ["eigenes Flag mit fremdem Schluessel: kein update"], ersetze: [[EXPORT, "        if (ns === MODULE_ID) continue\n", "\n"]] },
  { satz: "export", ziel: ["eigener Schluessel mit Komma danach: kein update","eigener Schluessel mit Entitaet danach: kein update","eigener Schluessel mit Anfrage: kein update","fremder Schluessel mit Komma danach: nur der Schluessel wechselt"], ersetze: [[EXPORT, "  if (!tor || tor[4] === k) return adresse\n  return `${t[1]}/${t[3]}/${tor[4]}${adresse.slice(t[0].length)}`\n", "  if (!tor) return adresse\n  return leinwandAdresse(frei)\n"]] },
  { satz: "export", ziel: ["eigener Schluessel mit Komma danach: kein update","create: eigener Schluessel bleibt zeichengleich (kein update)"], ersetze: [[EXPORT, "  if (!tor || tor[4] === k) return adresse\n", "  if (!tor) return adresse\n  if (tor[4] === k) return adresse + \" \"\n"]] },
  { satz: "export", ziel: ["fremder Schluessel mit Anfrage: nur der Schluessel wechselt"], ersetze: [[EXPORT, "${adresse.slice(t[0].length)}`\n", "${adresse.slice(t[0].length).replace(/[?#].*$/, \"\")}`\n"]] },
  // stre-T-135 R26: Anmeldung mit der Weltkennung (weiche Sperre).
  { satz: "kennung", ziel: ["das Modul laesst sich laden"], ersetze: [[KENNUNG, "export const SPERRCODE = \"foundry-id-revoked\"\n", "throw new Error(\"Sabotage\")\nexport const SPERRCODE = \"foundry-id-revoked\"\n"]] },
  { satz: "kennung", ziel: ["gesperrt: genau ein Neuwuerfeln","gesperrt: genau zwei Rufe","gesperrt: der zweite Ruf traegt die neue Kennung","gesperrt: danach gilt die neue Kennung","gesperrt: die Antwort des zweiten Rufs kommt zurueck","zweimal gesperrt: keine Schleife, zwei Rufe","zweimal gesperrt: ein Neuwuerfeln"], ersetze: [[KENNUNG, "  if (daten?.result === \"error\" && daten?.code === SPERRCODE) {\n", "  if (false) {\n"]] },
  { satz: "kennung", ziel: ["zweimal gesperrt: keine Schleife, zwei Rufe","zweimal gesperrt: ein Neuwuerfeln","zweimal gesperrt: der Fehler kommt zurueck"], ersetze: [[KENNUNG, "  if (daten?.result === \"error\" && daten?.code === SPERRCODE) {\n", "  while (daten?.result === \"error\" && daten?.code === SPERRCODE) {\n"]] },
  { satz: "kennung", ziel: ["gesperrt: der zweite Ruf traegt die neue Kennung","gesperrt: danach gilt die neue Kennung"], ersetze: [[KENNUNG, "    kennung = wuerfle()\n", "    wuerfle()\n"]] },
  { satz: "kennung", ziel: ["gesperrt: die Antwort des zweiten Rufs kommt zurueck"], ersetze: [[KENNUNG, "    daten = await sende(kennung)\n", "    await sende(kennung)\n"]] },
  { satz: "kennung", ziel: ["OK ohne foundry_id: ein Ruf","OK ohne foundry_id: die Kennung bleibt","OK ohne foundry_id: kein Neuwuerfeln"], ersetze: [[KENNUNG, "  if (daten?.result === \"error\" && daten?.code === SPERRCODE) {\n", "  if (daten?.result !== \"error\" || daten?.code === SPERRCODE) {\n"]] },
  { satz: "kennung", ziel: ["anderer Fehler: ein Ruf, kein Neuwuerfeln","anderer Fehler: die Kennung bleibt","fremder Fehlercode: kein zweiter Ruf"], ersetze: [[KENNUNG, "  if (daten?.result === \"error\" && daten?.code === SPERRCODE) {\n", "  if (daten?.result === \"error\") {\n"]] },
  { satz: "kennung", ziel: ["OK mit abweichender foundry_id: sie wird uebernommen"], ersetze: [[KENNUNG, "  if (typeof gebunden === \"string\" && SAUBER.test(gebunden)) kennung = gebunden\n", "\n"]] },
  { satz: "kennung", ziel: ["Fehler mit foundry_id: sie wird nicht uebernommen"], ersetze: [[KENNUNG, "  const gebunden = daten?.result === \"OK\" ? daten.foundry_id : null\n", "  const gebunden = daten?.foundry_id\n"]] },
  { satz: "kennung", ziel: ["OK mit unsauberer foundry_id: sie wird nicht uebernommen"], ersetze: [[KENNUNG, "const SAUBER = /^[A-Za-z0-9]{1,64}$/\n", "const SAUBER = /^[A-Za-z0-9&=]{1,64}$/\n"]] },
  { satz: "kennung", ziel: ["OK mit zu langer foundry_id: sie wird nicht uebernommen"], ersetze: [[KENNUNG, "const SAUBER = /^[A-Za-z0-9]{1,64}$/\n", "const SAUBER = /^[A-Za-z0-9]{1,65}$/\n"]] },
  { satz: "kennung", ziel: ["[Struktur] die Codeanmeldung meldet sich ueber pruefenMitRueckfrage an"], ersetze: [[CLOUD, "await pruefenMitRueckfrage(sende, userId, () => foundry.utils.randomID(32)", "await pruefenMitRueckfrage(sende, this.foundryId ?? userId, () => foundry.utils.randomID(32)"]] },
  { satz: "kennung", ziel: ["[Struktur] die Codeanmeldung pollt mit der Kennung aus der Anmeldung","[Struktur] kein Weg pollt mit der alten Kennung"], ersetze: [[CLOUD, "        this.pollForAccess(kennung)\n", "        this.pollForAccess(userId)\n"]] },
  // stre-T-494: der Passwortweg ist fort (MO-036); kehrt eine Adresse an foundry-login.php zurueck, wird es rot.
  { satz: "kennung", ziel: ["[Struktur] es gibt keinen Passwortweg mehr"], ersetze: [[CLOUD, "    if (loginData.mode === \"otp\") {\n", "    if (loginData.password) fetch(`${BeneosUtility.cloudBase()}/foundry-login.php`)\n    if (loginData.mode === \"otp\") {\n"]] },
  { satz: "kennung", ziel: ["[Struktur] die Codeanmeldung traegt faehig=1"], ersetze: [[CLOUD, "const verify = pruefAbruf(BeneosUtility.cloudBase()", "const verify = anfrageAbruf(BeneosUtility.cloudBase()"]] },
  { satz: "kennung", ziel: ["[Struktur] pruefAbruf setzt faehig ueber mitFaehig"], ersetze: [[ANMELDECODE, "anmeldeAnfrage(basis, \"foundry-otp-verify.php\", mitFaehig({", "anmeldeAnfrage(basis, \"foundry-otp-verify.php\", ({"]] },
  { satz: "kennung", ziel: ["die Felder bekommen faehig=1"], ersetze: [[KENNUNG, "  return { ...felder, faehig: \"1\" }\n", "  return { ...felder }\n"]] },
  { satz: "kennung", ziel: ["die uebergebenen Felder bleiben unveraendert"], ersetze: [[KENNUNG, "  return { ...felder, faehig: \"1\" }\n", "  felder.faehig = \"1\"\n  return felder\n"]] },
  // ---------------------------------------------------------------- anmeldung (stre-T-494)
  // Code-Anmeldung per POST-Rumpf (nach MO-054, auf otpv=3 aus tick-T-050) und kein Passwortweg (nach MO-036).
  { satz: "anmeldung", ziel: ["Helfer: Methode POST","requestCode: POST an foundry-otp-request.php ohne Adresswerte","requestCode mit Bestaetigung: POST ohne Adresswerte","verify: POST an foundry-otp-verify.php ohne Adresswerte","gesperrt: auch der zweite Ruf ist ein POST ohne Adresswerte","neues Konto: der Bestaetigungsruf ist ein POST ohne Adresswerte","status: POST an foundry-otp-status.php ohne Adresswerte"], ersetze: [[ANMELDE, "init: { method: \"POST\", body: formRumpf(felder), credentials: \"same-origin\" },", "init: { method: \"GET\", body: formRumpf(felder), credentials: \"same-origin\" },"]] },
  { satz: "anmeldung", ziel: ["Helfer: die Adresse ist der nackte Endpunkt","Zwei Werte: die Adresse bleibt dieselbe","requestCode: POST an foundry-otp-request.php ohne Adresswerte","requestCode mit Bestaetigung: POST ohne Adresswerte","verify: POST an foundry-otp-verify.php ohne Adresswerte","gesperrt: auch der zweite Ruf ist ein POST ohne Adresswerte","neues Konto: der Bestaetigungsruf ist ein POST ohne Adresswerte","status: POST an foundry-otp-status.php ohne Adresswerte"], ersetze: [[ANMELDE, "    url: `${basis}/${endpunkt}`,", "    url: `${basis}/${endpunkt}?${formRumpf(felder)}`,"]] },
  { satz: "anmeldung", ziel: ["Helfer: credentials same-origin wie vorher"], ersetze: [[ANMELDE, "credentials: \"same-origin\" },", "credentials: \"include\" },"]] },
  { satz: "anmeldung", ziel: ["Helfer: undefined, null und leer fallen weg"], ersetze: [[ANMELDE, "    if (wert === undefined || wert === null || wert === \"\") continue", "    if (wert === undefined) continue"]] },
  { satz: "anmeldung", ziel: ["Zwei Werte: faehig=1 steht im Rumpf","verify: email, code, Kennung, otpv=3 und faehig=1 im Rumpf","gesperrt: auch der zweite Ruf traegt faehig=1","neues Konto: der Bestaetigungsruf traegt alle Felder im Rumpf"], ersetze: [[ANMELDE, "    if (wert === undefined || wert === null || wert === \"\") continue", "    if (wert === undefined || wert === null || wert === \"\" || name === \"faehig\") continue"]] },
  { satz: "anmeldung", ziel: ["Helfer: der Rumpf traegt alle Felder","Zwei Werte: eine andere Kennung aendert den Rumpf"], ersetze: [[ANMELDE, "    body.append(name, String(wert))", "    if (name !== \"foundryId\") body.append(name, String(wert))"]] },
  { satz: "anmeldung", ziel: ["Helfer: Sonderzeichen werden einmal formularkodiert"], ersetze: [[ANMELDE, "    body.append(name, String(wert))", "    body.append(name, encodeURIComponent(String(wert)))"]] },
  { satz: "anmeldung", ziel: ["verify: email, code, Kennung, otpv=3 und faehig=1 im Rumpf","gesperrt: auch der zweite Ruf traegt faehig=1","neues Konto: der Bestaetigungsruf traegt alle Felder im Rumpf"], ersetze: [[ANMELDECODE, "anmeldeAnfrage(basis, \"foundry-otp-verify.php\", mitFaehig({", "anmeldeAnfrage(basis, \"foundry-otp-verify.php\", ({"]] },
  { satz: "anmeldung", ziel: ["gesperrt: der zweite Ruf traegt die neu gewuerfelte Kennung"], ersetze: [[CLOUD, "const verify = pruefAbruf(BeneosUtility.cloudBase(), email, code, kennung, mitBestaetigung)", "const verify = pruefAbruf(BeneosUtility.cloudBase(), email, code, userId, mitBestaetigung)"]] },
  { satz: "anmeldung", ziel: ["verify: genau ein Abruf"], ersetze: [[CLOUD, "      const resp = await fetch(verify.url, verify.init)", "      await fetch(verify.url, verify.init)\n      const resp = await fetch(verify.url, verify.init)"]] },
  { satz: "anmeldung", ziel: ["verify: gepollt wird mit der Kennung der Welt","gesperrt: gepollt wird mit der neuen Kennung"], ersetze: [[CLOUD, "        this.pollForAccess(kennung)\n", "        this.pollForAccess(kennung + \"x\")\n"]] },
  { satz: "anmeldung", ziel: ["gesperrt: zwei verify-Rufe"], ersetze: [[KENNUNG, "  if (daten?.result === \"error\" && daten?.code === SPERRCODE) {\n", "  if (false) {\n"]] },
  { satz: "anmeldung", ziel: ["gesperrt: der erste Ruf traegt die Kennung der Welt"], ersetze: [[KENNUNG, "  let daten = await sende(kennung)\n", "  let daten = await sende(wuerfle())\n"]] },
  { satz: "anmeldung", ziel: ["requestCode: genau ein Abruf"], ersetze: [[CLOUD, "      const resp = await fetch(anfrage.url, anfrage.init)", "      await fetch(anfrage.url, anfrage.init)\n      const resp = await fetch(anfrage.url, anfrage.init)"]] },
  { satz: "anmeldung", ziel: ["requestCode: email, foundryId und otpv=3 im Rumpf, kein confirmCreate"], ersetze: [[ANMELDECODE, "    email, foundryId: kennung, otpv: OTP_STUFE, confirmCreate: bestaetigt ? \"1\" : undefined,", "    email, foundryId: kennung, otpv: OTP_STUFE, confirmCreate: bestaetigt ? \"1\" : \"0\","]] },
  { satz: "anmeldung", ziel: ["requestCode mit Bestaetigung: confirmCreate ist der Text 1"], ersetze: [[ANMELDECODE, "    email, foundryId: kennung, otpv: OTP_STUFE, confirmCreate: bestaetigt ? \"1\" : undefined,", "    email, foundryId: kennung, otpv: OTP_STUFE, confirmCreate: bestaetigt ? true : undefined,"]] },
  // orch-tick-1: ein einziges Feld in der Adresse muss rot werden, der Server liest dann nur die Adresse.
  { satz: "anmeldung", ziel: ["requestCode: POST an foundry-otp-request.php ohne Adresswerte","requestCode mit Bestaetigung: POST ohne Adresswerte","[Struktur] Anfrage und Pruefung gehen ueber anmeldeAnfrage","[Struktur] kein Anmelde-Endpunkt mit Query-String in cloud-login-code.mjs"], ersetze: [[ANMELDECODE, "anmeldeAnfrage(basis, \"foundry-otp-request.php\", {", "anmeldeAnfrage(basis, `foundry-otp-request.php?otpv=${OTP_STUFE}`, {"]] },
  { satz: "anmeldung", ziel: ["requestCode mit Bestaetigung: POST ohne Adresswerte","requestCode mit Bestaetigung: confirmCreate ist der Text 1"], ersetze: [[ANMELDECODE, "anmeldeAnfrage(basis, \"foundry-otp-request.php\", {", "anmeldeAnfrage(basis, bestaetigt ? \"foundry-otp-request.php?confirmCreate=1\" : \"foundry-otp-request.php\", {"], [ANMELDECODE, "    email, foundryId: kennung, otpv: OTP_STUFE, confirmCreate: bestaetigt ? \"1\" : undefined,", "    email, foundryId: kennung, otpv: OTP_STUFE, confirmCreate: undefined,"]] },
  { satz: "anmeldung", ziel: ["verify: POST an foundry-otp-verify.php ohne Adresswerte","gesperrt: auch der zweite Ruf ist ein POST ohne Adresswerte","neues Konto: der Bestaetigungsruf ist ein POST ohne Adresswerte"], ersetze: [[ANMELDECODE, "anmeldeAnfrage(basis, \"foundry-otp-verify.php\", mitFaehig({", "anmeldeAnfrage(basis, `foundry-otp-verify.php?code=${encodeURIComponent(code)}`, mitFaehig({"]] },
  { satz: "anmeldung", ziel: ["neues Konto: der Bestaetigungsruf ist ein POST ohne Adresswerte","neues Konto: der Bestaetigungsruf traegt alle Felder im Rumpf"], ersetze: [[ANMELDECODE, "anmeldeAnfrage(basis, \"foundry-otp-verify.php\", mitFaehig({", "anmeldeAnfrage(basis, bestaetigt ? \"foundry-otp-verify.php?confirmCreate=1\" : \"foundry-otp-verify.php\", mitFaehig({"], [ANMELDECODE, "    email, code, foundryId: kennung, otpv: OTP_STUFE, confirmCreate: bestaetigt ? \"1\" : undefined,", "    email, code, foundryId: kennung, otpv: OTP_STUFE, confirmCreate: undefined,"]] },
  { satz: "anmeldung", ziel: ["neues Konto: zwei verify-Rufe"], ersetze: [[CLOUD, "() => this.confirmNewAccountDialog(email), confirmed)", "async () => null, confirmed)"]] },
  { satz: "anmeldung", ziel: ["neues Konto: der erste Ruf traegt kein confirmCreate"], ersetze: [[ANMELDECODE, "    email, code, foundryId: kennung, otpv: OTP_STUFE, confirmCreate: bestaetigt ? \"1\" : undefined,", "    email, code, foundryId: kennung, otpv: OTP_STUFE, confirmCreate: \"1\","]] },
  { satz: "anmeldung", ziel: ["status: POST an foundry-otp-status.php ohne Adresswerte","status: nur email im Rumpf","[Struktur] kein Anmelde-Endpunkt mit Query-String","[Struktur] der Zustellstatus geht ueber anmeldeAnfrage"], ersetze: [[CLOUD, "const status = anmeldeAnfrage(BeneosUtility.cloudBase(), \"foundry-otp-status.php\", { email })", "const status = { url: `${BeneosUtility.cloudBase()}/foundry-otp-status.php?email=${encodeURIComponent(email)}`, init: {} }"]] },
  { satz: "anmeldung", ziel: ["Passwortdialog: kein Abruf traegt das Passwort","Passwortdialog: kein Abruf an foundry-login.php","[Struktur] kein password= im Modul","[Struktur] kein foundry-login im Modul"], ersetze: [[CLOUD, "    if (loginData.mode === \"otp\") {\n", "    if (loginData.password) fetch(`${BeneosUtility.cloudBase()}/foundry-login.php?password=${loginData.password}`)\n    if (loginData.mode === \"otp\") {\n"]] },
  // ---------------------------------------------------------------- anmeldecode (tick-T-050)
  { satz: "anmeldecode", ziel: ["das Modul laesst sich laden"], ersetze: [[ANMELDECODE, "export const OTP_STUFE = 3\n", "throw new Error(\"Sabotage\")\nexport const OTP_STUFE = 3\n"]] },
  { satz: "anmeldecode", ziel: ["Anfrage traegt Adresse, Kennung und otpv=3 im Rumpf","Pruefung traegt Adresse, Code, Kennung und otpv=3 im Rumpf"], ersetze: [[ANMELDECODE, "export const OTP_STUFE = 3\n", "export const OTP_STUFE = 2\n"]] },
  { satz: "anmeldecode", ziel: ["Anfrage ohne Bestaetigung traegt kein confirmCreate"], ersetze: [[ANMELDECODE, "    email, foundryId: kennung, otpv: OTP_STUFE, confirmCreate: bestaetigt ? \"1\" : undefined,", "    email, foundryId: kennung, otpv: OTP_STUFE, confirmCreate: \"1\","]] },
  { satz: "anmeldecode", ziel: ["Anfrage mit Bestaetigung traegt confirmCreate=1"], ersetze: [[ANMELDECODE, "    email, foundryId: kennung, otpv: OTP_STUFE, confirmCreate: bestaetigt ? \"1\" : undefined,", "    email, foundryId: kennung, otpv: OTP_STUFE, confirmCreate: undefined,"]] },
  // stre-T-494: ein einziges Feld in der Adresse ginge beim Server verloren (er liest nur eine Quelle).
  { satz: "anmeldecode", ziel: ["Anfrage geht per POST, kein Feld in der Adresse"], ersetze: [[ANMELDECODE, "anmeldeAnfrage(basis, \"foundry-otp-request.php\", {", "anmeldeAnfrage(basis, `foundry-otp-request.php?otpv=${OTP_STUFE}`, {"]] },
  { satz: "anmeldecode", ziel: ["Anfrage mit Bestaetigung: kein Feld in der Adresse"], ersetze: [[ANMELDECODE, "anmeldeAnfrage(basis, \"foundry-otp-request.php\", {", "anmeldeAnfrage(basis, bestaetigt ? \"foundry-otp-request.php?confirmCreate=1\" : \"foundry-otp-request.php\", {"], [ANMELDECODE, "    email, foundryId: kennung, otpv: OTP_STUFE, confirmCreate: bestaetigt ? \"1\" : undefined,", "    email, foundryId: kennung, otpv: OTP_STUFE, confirmCreate: undefined,"]] },
  { satz: "anmeldecode", ziel: ["Pruefung geht per POST, kein Feld in der Adresse"], ersetze: [[ANMELDECODE, "anmeldeAnfrage(basis, \"foundry-otp-verify.php\", mitFaehig({", "anmeldeAnfrage(basis, `foundry-otp-verify.php?code=${encodeURIComponent(code)}`, mitFaehig({"]] },
  { satz: "anmeldecode", ziel: ["Pruefung mit Bestaetigung: kein Feld in der Adresse"], ersetze: [[ANMELDECODE, "anmeldeAnfrage(basis, \"foundry-otp-verify.php\", mitFaehig({", "anmeldeAnfrage(basis, bestaetigt ? \"foundry-otp-verify.php?confirmCreate=1\" : \"foundry-otp-verify.php\", mitFaehig({"], [ANMELDECODE, "    email, code, foundryId: kennung, otpv: OTP_STUFE, confirmCreate: bestaetigt ? \"1\" : undefined,", "    email, code, foundryId: kennung, otpv: OTP_STUFE, confirmCreate: undefined,"]] },
  { satz: "anmeldecode", ziel: ["Pruefung ohne Bestaetigung traegt kein confirmCreate"], ersetze: [[ANMELDECODE, "    email, code, foundryId: kennung, otpv: OTP_STUFE, confirmCreate: bestaetigt ? \"1\" : undefined,", "    email, code, foundryId: kennung, otpv: OTP_STUFE, confirmCreate: \"1\","]] },
  { satz: "anmeldecode", ziel: ["Pruefung mit Bestaetigung traegt confirmCreate=1"], ersetze: [[ANMELDECODE, "    email, code, foundryId: kennung, otpv: OTP_STUFE, confirmCreate: bestaetigt ? \"1\" : undefined,", "    email, code, foundryId: kennung, otpv: OTP_STUFE, confirmCreate: undefined,"]] },
  { satz: "anmeldecode", ziel: ["Pruefung traegt faehig=1"], ersetze: [[ANMELDECODE, "anmeldeAnfrage(basis, \"foundry-otp-verify.php\", mitFaehig({", "anmeldeAnfrage(basis, \"foundry-otp-verify.php\", ({"]] },
  { satz: "anmeldecode", ziel: ["OK: Stufe ok mit ttl"], ersetze: [[ANMELDECODE, "ttl: Number(daten.ttl) || 600,", "ttl: 600,"]] },
  { satz: "anmeldecode", ziel: ["OK ohne ttl: 600"], ersetze: [[ANMELDECODE, "ttl: Number(daten.ttl) || 600,", "ttl: Number(daten.ttl) || 0,"]] },
  { satz: "anmeldecode", ziel: ["send_failed: eigene Meldung CodeSendFailed"], ersetze: [[ANMELDECODE, "  if (r === \"send_failed\") return", "  if (false) return"]] },
  { satz: "anmeldecode", ziel: ["send_failed: Stufe error"], ersetze: [[ANMELDECODE, "if (r === \"send_failed\") return { status: \"error\"", "if (r === \"send_failed\") return { status: \"ok\""]] },
  { satz: "anmeldecode", ziel: ["unbekannte Antwort: LoginFailed wie bisher"], ersetze: [[ANMELDECODE, "  return { status: \"error\", ttl: 0, retryAfter: 0, meldung: \"BENEOS.Cloud.Notification.LoginFailed\" }\n", "  return { status: \"error\", ttl: 0, retryAfter: 0, meldung: \"BENEOS.Cloud.Notification.CodeSendFailed\" }\n"]] },
  { satz: "anmeldecode", ziel: ["rate_limited: retry_after kommt mit"], ersetze: [[ANMELDECODE, "retryAfter: Number(daten.retry_after) || 0,", "retryAfter: 0,"]] },
  { satz: "anmeldecode", ziel: ["new_account beim Anfordern (alter Server): keine Meldung"], ersetze: [[ANMELDECODE, "status: \"new_account\", ttl: 0, retryAfter: 0, meldung: null }", "status: \"new_account\", ttl: 0, retryAfter: 0, meldung: \"BENEOS.Cloud.Notification.LoginFailed\" }"]] },
  { satz: "anmeldecode", ziel: ["undeliverable: Meldung wie bisher"], ersetze: [[ANMELDECODE, "meldung: \"BENEOS.Cloud.Notification.CodeUndeliverable\"", "meldung: \"BENEOS.Cloud.Notification.LoginFailed\""]] },
  { satz: "anmeldecode", ziel: ["Konto: ein Ruf, keine Rueckfrage","Konto: die Antwort kommt zurueck"], ersetze: [[ANMELDECODE, "if (daten?.result !== \"new_account\" || bestaetigt) return", "if (bestaetigt) return"]] },
  { satz: "anmeldecode", ziel: ["neu und anlegen: genau eine Rueckfrage","neu und anlegen: zwei Rufe","neu und anlegen: erster Ruf ohne, zweiter mit Bestaetigung","neu und anlegen: beide Rufe mit derselben Kennung","neu und anlegen: die Antwort des zweiten Rufs kommt zurueck","neu und anlegen: die Wahl kommt zurueck","neu und pruefen: die Wahl kommt zurueck"], ersetze: [[ANMELDECODE, "if (daten?.result !== \"new_account\" || bestaetigt) return { daten, kennung: k, wahl: null }", "return { daten, kennung: k, wahl: null }"]] },
  { satz: "anmeldecode", ziel: ["schon bestaetigt und new_account: keine zweite Rueckfrage"], ersetze: [[ANMELDECODE, "if (daten?.result !== \"new_account\" || bestaetigt) return", "if (daten?.result !== \"new_account\") return"]] },
  { satz: "anmeldecode", ziel: ["schon bestaetigt: Ruf mit Bestaetigung, keine Rueckfrage"], ersetze: [[ANMELDECODE, "(x) => sende(x, bestaetigt)", "(x) => sende(x, false)"]] },
  { satz: "anmeldecode", ziel: ["neu und anlegen: erster Ruf ohne, zweiter mit Bestaetigung"], ersetze: [[ANMELDECODE, "(x) => sende(x, true), k, wuerfle)", "(x) => sende(x, false), k, wuerfle)"]] },
  { satz: "anmeldecode", ziel: ["gesperrt, dann neu: der Bestaetigungsruf traegt die neue Kennung","gesperrt, dann neu: die neue Kennung kommt zurueck"], ersetze: [[ANMELDECODE, "(x) => sende(x, true), k, wuerfle)", "(x) => sende(x, true), kennung, wuerfle)"]] },
  { satz: "anmeldecode", ziel: ["neu und pruefen: kein zweiter Ruf"], ersetze: [[ANMELDECODE, "if (wahl !== \"create\") return", "if (wahl === null) return"]] },
  { satz: "anmeldecode", ziel: ["neu und geschlossen: kein zweiter Ruf","neu und geschlossen: new_account bleibt die Antwort"], ersetze: [[ANMELDECODE, "if (wahl !== \"create\") return", "if (wahl === \"check\") return"]] },
  { satz: "anmeldecode", ziel: ["[Struktur] keine Anfrage mehr mit otpv=2","[Struktur] die Anfrage baut ihren Abruf ueber anfrageAbruf"], ersetze: [[CLOUD, "const anfrage = anfrageAbruf(BeneosUtility.cloudBase(), email, userId, confirmCreate)", "const anfrage = { url: `${BeneosUtility.cloudBase()}/foundry-otp-request.php?email=${encodeURIComponent(email)}&foundryId=${encodeURIComponent(userId)}&otpv=2`, init: {} }"]] },
  { satz: "anmeldecode", ziel: ["[Struktur] die Pruefung baut ihren Abruf ueber pruefAbruf"], ersetze: [[CLOUD, "      const resp = await fetch(verify.url, verify.init)", "      const resp = await fetch(verify.url, { credentials: 'same-origin' })"]] },
  { satz: "anmeldecode", ziel: ["[Struktur] die Anfrage wertet ueber anfrageStufe aus"], ersetze: [[CLOUD, "anfrageStufe(await resp.json())", "anfrageStufe({ result: \"OK\" })"]] },
  { satz: "anmeldecode", ziel: ["[Struktur] die Pruefung fragt bei new_account ueber confirmNewAccountDialog"], ersetze: [[CLOUD, "() => this.confirmNewAccountDialog(email), confirmed)", "async () => null, confirmed)"]] },
  { satz: "anmeldecode", ziel: ["[Struktur] der Codedialog zeigt die Adresse von Anfang an"], ersetze: [[CLOUD, "<p class=\"bc-login-form__email\">${safeEmail}</p>\n        <button type=\"button\" class=\"bc-login-form__resend\" data-bc-change-email>", "<button type=\"button\" class=\"bc-login-form__resend\" data-bc-change-email>"]] },
  { satz: "anmeldecode", ziel: ["[Struktur] der Knopf Adresse aendern schliesst mit Adresswechsel"], ersetze: [[CLOUD, "?.addEventListener(\"click\", () => {\n            wantsEmailChange = true\n", "?.addEventListener(\"click\", () => {\n            wantsEmailChange = false\n"]] },
  // Kalt-Review M2: die Sperre beim Bestaetigungsruf wuerfelt keine neue Kennung.
  { satz: "anmeldecode", ziel: ["gesperrt beim Bestaetigen: erst alte, dann neue Kennung, beide bestaetigt","gesperrt beim Bestaetigen: die neue Kennung kommt zurueck"], ersetze: [[ANMELDECODE, "(x) => sende(x, true), k, wuerfle)", "(x) => sende(x, true), k, () => k)"]] },
  { satz: "anmeldecode", ziel: ["gesperrt beim Bestaetigen: drei Rufe","gesperrt beim Bestaetigen: die neue Kennung kommt zurueck"], ersetze: [[ANMELDECODE, ";({ daten, kennung: k } = await anmeldenMitKennung((x) => sende(x, true), k, wuerfle))", "daten = await sende(k, true)"]] },
  // Kalt-Review M1: der Ausgang nach dem Pruefen, je Zweig.
  { satz: "anmeldecode", ziel: ["HTTP-Fehler: nichts weiter, auch nach check"], ersetze: [[ANMELDECODE, "  if (daten?.result === \"http\") return \"http\"\n", ""]] },
  { satz: "anmeldecode", ziel: ["check: zurueck zum Formular"], ersetze: [[ANMELDECODE, "  if (wahl === \"check\") return \"zurueck\"\n", ""]] },
  { satz: "anmeldecode", ziel: ["Rueckfrage geschlossen: still"], ersetze: [[ANMELDECODE, "&& wahl !== \"create\") return \"still\"", "&& wahl === \"nie\") return \"still\""]] },
  { satz: "anmeldecode", ziel: ["OK: anmelden, auch nach create"], ersetze: [[ANMELDECODE, "if (daten?.result === \"OK\") return \"anmelden\"", "if (daten?.result === \"OK\" && wahl === null) return \"anmelden\""]] },
  { satz: "anmeldecode", ziel: ["Fehler oder new_account nach create: ungueltig"], ersetze: [[ANMELDECODE, "  return \"ungueltig\"\n}", "  return \"anmelden\"\n}"]] },
  // Kalt-Review M3: die Adresse im Codedialog wird maskiert.
  { satz: "anmeldecode", ziel: ["htmlSicher maskiert < > & und Anfuehrungszeichen"], ersetze: [[ANMELDECODE, "replace(/[&<>\"]/g,", "replace(/[&<>]/g,"]] },
  { satz: "anmeldecode", ziel: ["[Struktur] der Codedialog maskiert die Adresse ueber htmlSicher"], ersetze: [[CLOUD, "const safeEmail = htmlSicher(email)", "const safeEmail = email"]] },
  { satz: "anmeldecode", ziel: ["[Struktur] connectWithCode verzweigt ueber ausgangNachPruefung"], ersetze: [[CLOUD, "const ausgang = ausgangNachPruefung(data, wahl)", "const ausgang = ausgangNachPruefung(data, null)"]] },
  { satz: "anmeldecode", ziel: ["[Struktur] die Rueckfrage beim Anfordern merkt die Bestaetigung"], ersetze: [[CLOUD, "      confirmed = true\n      first = await this.requestCode(email, userId, true)", "      first = await this.requestCode(email, userId, true)"]] },
  { satz: "anmeldecode", ziel: ["[Struktur] Adresse aendern fuehrt mit vorbefuellter Adresse zurueck"], ersetze: [[CLOUD, "if (codeData && codeData.changeEmail) { return this.loginRequest(null, email) }", "if (codeData && codeData.changeEmail) { return this.loginRequest() }"]] },
  // Kalt-Review M6: eine verwaiste Resend-Rueckfrage sendet doch.
  { satz: "anmeldecode", ziel: ["[Struktur] eine verwaiste Resend-Rueckfrage sendet nicht"], ersetze: [[CLOUD, "if (wantsEmailChange || !root.isConnected) return", "if (!root.isConnected) return"]] },
  { satz: "anmeldecode", ziel: ["englischer Wortlaut nach Betreiberentscheid E3","jede Sprache traegt CodeSendFailed"], ersetze: [["lang/en.json", "  \"BENEOS.Cloud.Notification.CodeSendFailed\": \"We could not send the code right now. Please try again in a moment.\",\n", ""]] },
  { satz: "anmeldecode", ziel: ["jede Sprache traegt CodeSendFailed"], ersetze: [["lang/ja.json", "  \"BENEOS.Cloud.Notification.CodeSendFailed\": ", "  \"BENEOS.Cloud.Notification.CodeSendFailedX\": "]] },
  // ---------------------------------------------------------------- kodexreiter (stre-T-156)
  { satz: "kodexreiter", ziel: ["[Struktur] ein V2-Bogen bekommt am renderActorSheet keinen Reiter"], ersetze: [[KODEX, "  if (sheet instanceof foundry.applications.api.ApplicationV2) return\n", ""]] },
  { satz: "kodexreiter", ziel: ["[Struktur] ein V1-Bogen einer Beneos-Kreatur bekommt genau einen Reiter"], ersetze: [[KODEX, "  haengeKodexReiter(sheet, html)\n})", "  void haengeKodexReiter\n})"]] },
  { satz: "kodexreiter", ziel: ["[Struktur] ein zweiter Render haengt keinen zweiten Reiter an"], ersetze: [[KODEX, "  if (!nav || nav.querySelector('.beneos-sheet-codex-tab')) return\n", "  if (!nav) return\n"]] },
  { satz: "kodexreiter", ziel: ["[Struktur] eine fremde Kreatur bekommt keinen Reiter"], ersetze: [[KODEX, "  if (!actor || !BeneosUtility.checkIsBeneosToken(actor)) return\n", "  if (!actor) return\n"]] },
  { satz: "kodexreiter", ziel: ["[Struktur] ein V2-Bogen einer Beneos-Kreatur bekommt am V2-Haken genau einen Reiter"], ersetze: [[MODUL, "Hooks.on('renderActorSheetV2', (sheet, html) => {\n  haengeKodexReiter(sheet, html)\n})", "Hooks.on('renderActorSheetV2', (sheet, html) => {\n  void haengeKodexReiter\n})"]] },
  // ---------------------------------------------------------------- unterpfad (stre-T-159, stre-T-160)
  // Adressen unter einem Unterpfad (ROUTE_PREFIX) und die gespeicherte
  // Kacheladresse der Tour. Den Satz gibt es an der Basis nicht.
  { satz: "unterpfad", ziel: ["mit Praefix traegt die Adresse den Unterpfad"], ersetze: [[WAECHTER, "  try { return foundry.utils.getRoute(p) } catch (_) { return p }", "  return p"]] },
  { satz: "unterpfad", ziel: ["ohne Praefix bleibt die Adresse wie vorher"], ersetze: [[WAECHTER, "  try { return foundry.utils.getRoute(p) } catch (_) { return p }", "  try { return foundry.utils.getRoute(p, { prefix: \"x\" }) } catch (_) { return p }"]] },
  { satz: "unterpfad", ziel: ["ohne Foundry bleibt es bei genau einem Schraegstrich"], ersetze: [[WAECHTER, "  const p = \"/\" + s.replace(/^\\/+/, \"\")", "  const p = \"/\" + s"]] },
  // stre-T-164: erweiterter Vertrag von routeAdresse, Importe, Todesmarker, CSS.
  { satz: "unterpfad", ziel: ["//host/x bleibt mit Praefix stehen", "//host/x bleibt ohne Praefix stehen"], ersetze: [[WAECHTER, "  if (/^[a-z][a-z0-9+.-]*:/i.test(s) || /^\\/\\/[^/]/.test(s)) return s", "  if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return s"]] },
  { satz: "unterpfad", ziel: ["https://h/x bleibt mit Praefix stehen", "https://h/x bleibt ohne Praefix stehen"], ersetze: [[WAECHTER, "  if (/^[a-z][a-z0-9+.-]*:/i.test(s) || /^\\/\\/[^/]/.test(s)) return s", "  if (/^\\/\\/[^/]/.test(s)) return s"]] },
  { satz: "unterpfad", ziel: ["///x mit Praefix", "///x ohne Praefix"], ersetze: [[WAECHTER, "/^\\/\\/[^/]/.test(s)", "/^\\/\\//.test(s)"]] },
  { satz: "unterpfad", ziel: ["/x mit Praefix", "///x mit Praefix", "scene-packer mit Praefix unter dem Unterpfad"], ersetze: [[WAECHTER, "  try { return foundry.utils.getRoute(p) } catch (_) { return p }", "  try { return foundry.utils.getRoute(p, { prefix: null }) } catch (_) { return p }"]] },
  { satz: "unterpfad", ziel: ["/x ohne Praefix", "///x ohne Praefix", "scene-packer ohne Praefix wie heute"], ersetze: [[WAECHTER, "  try { return foundry.utils.getRoute(p) } catch (_) { return p }", "  try { return foundry.utils.getRoute(\"/x\" + p) } catch (_) { return p }"]] },
  { satz: "unterpfad", ziel: ["[Struktur] beneos-scenepacker importiert scene-packer ueber routeAdresse"], ersetze: [[PACKER, "import(routeAdresse(\"modules/scene-packer/scripts/export-import/moulinette-importer.js\"))", "import(\"/modules/scene-packer/scripts/export-import/moulinette-importer.js\")"]] },
  { satz: "unterpfad", ziel: ["[Struktur] beneos-scenepacker bindet routeAdresse ein"], ersetze: [[PACKER, ", mapWithConcurrency, routeAdresse }", ", mapWithConcurrency }"]] },
  { satz: "unterpfad", ziel: ["[Struktur] beneos_tours importiert scene-packer ueber routeAdresse"], ersetze: [[TOUR, "import(routeAdresse(\"modules/scene-packer/scripts/export-import/moulinette-importer.js\"))", "import(\"/modules/scene-packer/scripts/export-import/moulinette-importer.js\")"]] },
  { satz: "unterpfad", ziel: ["Todesmarker mit Praefix unter dem Unterpfad"], ersetze: [[BFX, "imagePath: \"modules/beneos-module/icons/", "imagePath: \"/modules/beneos-module/icons/"]] },
  { satz: "unterpfad", ziel: ["Todesmarker ohne Praefix wie heute"], ersetze: [[BFX, "imagePath: \"modules/beneos-module/icons/", "imagePath: \"modules/beneos-module/x/icons/"]] },
  { satz: "unterpfad", ziel: ["[Struktur] beneos-journal.css: kein url() an der Serverwurzel", "beneos-journal.css: mit Praefix unter dem Unterpfad"], ersetze: [[CSS_JOURNAL, "url(\"../icons/", "url(\"/modules/beneos-module/icons/", 7, 1]] },
  { satz: "unterpfad", ziel: ["beneos-journal.css: ohne Praefix wie heute"], ersetze: [[CSS_JOURNAL, "url(\"../icons/", "url(\"../../icons/", 7, 7]] },
  { satz: "unterpfad", ziel: ["beneos-journal.css: Bildadressen gefunden"], ersetze: [7, 6, 5, 4, 3, 2, 1].map((n) => [CSS_JOURNAL, "url(\"../icons/", "url(\"../bilder/", n, 1]) },
  { satz: "unterpfad", ziel: ["[Struktur] beneos-character-sheet.css: kein url() an der Serverwurzel", "beneos-character-sheet.css: mit Praefix unter dem Unterpfad"], ersetze: [[CSS_BOGEN, "url(\"../icons/", "url(\"/modules/beneos-module/icons/", 2, 1]] },
  { satz: "unterpfad", ziel: ["beneos-character-sheet.css: ohne Praefix wie heute"], ersetze: [[CSS_BOGEN, "url(\"../icons/", "url(\"../../icons/", 2, 2]] },
  { satz: "unterpfad", ziel: ["beneos-character-sheet.css: Bildadressen gefunden"], ersetze: [2, 1].map((n) => [CSS_BOGEN, "url(\"../icons/", "url(\"../bilder/", n, 1]) },
  { satz: "unterpfad", ziel: ["[Struktur] beneos-wiki.css: kein url() an der Serverwurzel", "beneos-wiki.css: mit Praefix unter dem Unterpfad"], ersetze: [[CSS_WIKI, "url(\"../icons/", "url(\"/modules/beneos-module/icons/", 2, 1]] },
  { satz: "unterpfad", ziel: ["beneos-wiki.css: ohne Praefix wie heute"], ersetze: [[CSS_WIKI, "url(\"../icons/", "url(\"../../icons/", 2, 2]] },
  { satz: "unterpfad", ziel: ["beneos-wiki.css: Bildadressen gefunden"], ersetze: [2, 1].map((n) => [CSS_WIKI, "url(\"../icons/", "url(\"../bilder/", n, 1]) },
  { satz: "unterpfad", ziel: ["[Struktur] beneos.css: kein url() an der Serverwurzel", "beneos.css: mit Praefix unter dem Unterpfad"], ersetze: [[CSS_BENEOS, "url('../icons/", "url('/modules/beneos-module/icons/"]] },
  { satz: "unterpfad", ziel: ["beneos.css: ohne Praefix wie heute"], ersetze: [[CSS_BENEOS, "url('../icons/", "url('../../icons/"]] },
  { satz: "unterpfad", ziel: ["beneos.css: Bildadressen gefunden"], ersetze: [[CSS_BENEOS, "url('../icons/", "url('../bilder/"]] },
  { satz: "unterpfad", ziel: ["fuehrende Schraegstriche werden zu genau einem"], ersetze: [[WAECHTER, "  try { return foundry.utils.getRoute(p) } catch (_) { return p }", "  return \"/\" + p"]] },
  { satz: "unterpfad", ziel: ["eine absolute Adresse loest keinen Abruf aus", "und liefert keinen Inhalt"], ersetze: [[TOUR, "  if (/^[a-z][a-z0-9+.-]*:|^\\/\\//i.test(String(path))) return null;\n", ""]] },
  { satz: "unterpfad", ziel: ["ein oertlicher Pfad wird unter dem Praefix abgerufen"], ersetze: [[TOUR, "  return fetch(routeAdresse(path));", "  return fetch(\"/\" + path);"]] },
  { satz: "unterpfad", ziel: ["[Struktur] der Rot Cerf holt seinen Inhalt ueber beneosTourJsonAbrufen"], ersetze: [[TOUR, "const resp = await beneosTourJsonAbrufen(await beneosResolveTourAssetPath(", "const resp = await fetch(\"/\" + await beneosResolveTourAssetPath("]] },
  { satz: "unterpfad", ziel: ["Installer #headCheck: mit Praefix unter dem Unterpfad"], ersetze: [[NATIV, "      const url = routeAdresse(target) + \"?_b=\" + Date.now()", "      const url = \"/\" + String(target).replace(/^\\/+/, \"\") + \"?_b=\" + Date.now()"]] },
  { satz: "unterpfad", ziel: ["Installer #headCheck: ohne Praefix wie vorher"], ersetze: [[NATIV, "      const url = routeAdresse(target) + \"?_b=\" + Date.now()", "      const url = routeAdresse(\"x/\" + target) + \"?_b=\" + Date.now()"]] },
  { satz: "unterpfad", ziel: ["Deinstaller #sizeOf: mit Praefix unter dem Unterpfad"], ersetze: [[DEINST, "fetch(routeAdresse(target) + \"?_b=\"", "fetch(\"/\" + String(target).replace(/^\\/+/, \"\") + \"?_b=\""]] },
  { satz: "unterpfad", ziel: ["Deinstaller #sizeOf: ohne Praefix wie vorher"], ersetze: [[DEINST, "fetch(routeAdresse(target) + \"?_b=\"", "fetch(routeAdresse(\"x/\" + target) + \"?_b=\""]] },
  { satz: "unterpfad", ziel: ["B1 relativer Pfad mit Praefix"], ersetze: [[KREATURKODEX, "? routeAdresse(u) : u;", "? \"/\" + u.replace(/^\\/+/, \"\") : u;"]] },
  { satz: "unterpfad", ziel: ["B1 relativer Pfad ohne Praefix wie vorher"], ersetze: [[KREATURKODEX, "? routeAdresse(u) : u;", "? routeAdresse(\"x/\" + u) : u;"]] },
  { satz: "unterpfad", ziel: ["B1 eine absolute Adresse bleibt stehen"], ersetze: [[KREATURKODEX, "(u && !/^([a-z]+:|\\/)/i.test(u))", "(u)"], [WAECHTER, "  if (/^[a-z][a-z0-9+.-]*:/i.test(s) || /^\\/\\/[^/]/.test(s)) return s", "  if (/^\\/\\/[^/]/.test(s)) return s"]] },
  { satz: "unterpfad", ziel: ["[Struktur] beneos-codex iconBw: 2 Stellen gefunden"], ersetze: [[KODEXFENSTER, "iconBw: meta.image ? routeAdresse(meta.image) : null,", "iconBw: null,", 2, 2]] },
  { satz: "unterpfad", ziel: ["beneos-codex iconBw: mit Praefix unter dem Unterpfad"], ersetze: [[KODEXFENSTER, "iconBw: meta.image ? routeAdresse(meta.image) : null,", "iconBw: meta.image ? \"/\" + meta.image : null,", 2, 1]] },
  { satz: "unterpfad", ziel: ["beneos-codex iconBw: ohne Praefix gleich dem alten \"/\" + image"], ersetze: [[KODEXFENSTER, "iconBw: meta.image ? routeAdresse(meta.image) : null,", "iconBw: meta.image ? routeAdresse(\"x/\" + meta.image) : null,", 2, 2]] },
  { satz: "unterpfad", ziel: ["[Struktur] forge-generator iconMask: 2 Stellen gefunden"], ersetze: [[SCHMIEDE, "ctx.originIconMask = originMeta.image ? routeAdresse(originMeta.image) : null;", "ctx.originIconMask = null;"]] },
  { satz: "unterpfad", ziel: ["forge-generator iconMask: mit Praefix unter dem Unterpfad"], ersetze: [[SCHMIEDE, "iconMask: meta.image ? routeAdresse(meta.image) : null,", "iconMask: meta.image ? \"/\" + meta.image : null,"]] },
  { satz: "unterpfad", ziel: ["forge-generator iconMask: ohne Praefix gleich dem alten \"/\" + image"], ersetze: [[SCHMIEDE, "ctx.originIconMask = originMeta.image ? routeAdresse(originMeta.image) : null;", "ctx.originIconMask = originMeta.image ? routeAdresse(\"x/\" + originMeta.image) : null;"]] },
  { satz: "unterpfad", ziel: ["B4 mit Praefix, kodiert", "B4 Erzeugerpfad mit Praefix"], ersetze: [[PDFFENSTER, ": routeAdresse(this._filePath);", ": \"/\" + this._filePath.replace(/^\\/+/, \"\");"]] },
  { satz: "unterpfad", ziel: ["B4 Erzeugerpfad mit Praefix"], ersetze: [[PDFFENSTER, "/^[a-z][a-z0-9+.-]*:/i.test(this._filePath) ? this._filePath", "this._filePath.startsWith(\"/\") ? this._filePath"]] },
  { satz: "unterpfad", ziel: ["B4 eine Adresse mit Schema bleibt stehen"], ersetze: [[PDFFENSTER, "/^[a-z][a-z0-9+.-]*:/i.test(this._filePath) ? this._filePath", "false ? this._filePath"], [WAECHTER, "  if (/^[a-z][a-z0-9+.-]*:/i.test(s) || /^\\/\\/[^/]/.test(s)) return s", "  if (/^\\/\\/[^/]/.test(s)) return s"]] },
  { satz: "unterpfad", ziel: ["B4 Erzeugerpfad ohne Praefix wie vorher"], ersetze: [[PDFFENSTER, ": routeAdresse(this._filePath);", ": routeAdresse(\"x/\" + this._filePath);"]] },
  { satz: "unterpfad", ziel: ["B4 ohne Praefix wie vorher, kodiert"], ersetze: [[PDFFENSTER, "file=${encodeURIComponent(file)}", "file=${file}"]] },
  { satz: "unterpfad", ziel: ["status -2 (ungeprueft, etwa beneos://) wird behalten"], ersetze: [[TOUR, "  return antwort?.ok === true || antwort?.status === -2;", "  return antwort?.ok === true;"]] },
  { satz: "unterpfad", ziel: ["404 wird ersetzt"], ersetze: [[TOUR, "  return antwort?.ok === true || antwort?.status === -2;", "  return true;"]] },
  { satz: "unterpfad", ziel: ["200 wird behalten"], ersetze: [[TOUR, "  return antwort?.ok === true || antwort?.status === -2;", "  return antwort?.status === -2;"]] },
  { satz: "unterpfad", ziel: ["[Struktur] intro-complete prueft die gespeicherte Adresse mit beneosTourAdresseBehalten"], ersetze: [[TOUR, "(savedIconSrc && await beneosTourAdresseBehalten(savedIconSrc))", "(savedIconSrc && await beneosTourFileExists(savedIconSrc))"]] },
  // ---------------------------------------------------------------- kaufknopf (stre-T-120)
  { satz: "kaufknopf", ziel: ["bundle: isBundle"], ersetze: [[KAUF, "    isBundle: release?.shop_url_kind === \"bundle\",\n", "    isBundle: false,\n"]] },
  { satz: "kaufknopf", ziel: ["pack: kein Bundle","Art null: kein Bundle","alter Server ohne Feld: kein Bundle","unbekannte Art: kein Bundle","ohne Release: kein Bundle"], ersetze: [[KAUF, "    isBundle: release?.shop_url_kind === \"bundle\",\n", "    isBundle: true,\n"]] },
  { satz: "kaufknopf", ziel: ["pack: kein Bundle","unbekannte Art: kein Bundle"], ersetze: [[KAUF, "    isBundle: release?.shop_url_kind === \"bundle\",\n", "    isBundle: !!release?.shop_url_kind,\n"]] },
  { satz: "kaufknopf", ziel: ["Art null: kein Bundle","alter Server ohne Feld: kein Bundle","unbekannte Art: kein Bundle","ohne Release: kein Bundle"], ersetze: [[KAUF, "    isBundle: release?.shop_url_kind === \"bundle\",\n", "    isBundle: release?.shop_url_kind !== \"pack\",\n"]] },
  { satz: "kaufknopf", ziel: ["bundle: Adresse unveraendert","pack: Adresse unveraendert"], ersetze: [[KAUF, "    url: release?.shop_url || null,\n", "    url: null,\n"]] },
  { satz: "kaufknopf", ziel: ["ohne shop_url: keine Adresse","ohne Release: keine Adresse"], ersetze: [[KAUF, "    url: release?.shop_url || null,\n", "    url: release?.shop_url ?? \"\",\n"]] },
  { satz: "kaufknopf", ziel: ["[Struktur] Fenster importiert kaufKnopf"], ersetze: [[FENSTER, "import { kaufKnopf } from \"./cloud-kaufknopf.mjs\"\n", "\n"]] },
  { satz: "kaufknopf", ziel: ["[Struktur] Fenster liest shop_url nirgends selbst","[Struktur] Release-Karte: Kauflink aus kauf"], ersetze: [[FENSTER, "        shopUrl:              kauf.url,\n", "        shopUrl:              r?.shop_url || null,\n"]] },
  { satz: "kaufknopf", ziel: ["[Struktur] Release-Karte: Kauflink aus kauf"], ersetze: [[FENSTER, "        shopUrl:              kauf.url,\n", "        shopUrl:              null,\n"]] },
  { satz: "kaufknopf", ziel: ["[Struktur] Szenenkarte: Kauflink aus bmapKauf"], ersetze: [[FENSTER, "      shopUrl: bmapKauf.url,\n", "      shopUrl: null,\n"]] },
  { satz: "kaufknopf", ziel: ["[Struktur] Szenenkarte: kaufKnopf am Eltern-Release"], ersetze: [[FENSTER, "    const bmapKauf = kaufKnopf(bmapRelease)\n", "    const bmapKauf = kaufKnopf(null)\n"]] },
  { satz: "kaufknopf", ziel: ["[Struktur] Release-Karte: kaufKnopf am Release"], ersetze: [[FENSTER, "      const kauf = kaufKnopf(r)\n", "      const kauf = kaufKnopf(null)\n"]] },
  { satz: "kaufknopf", ziel: ["[Struktur] Szenenkarte: Bundle-Weiche aus bmapKauf"], ersetze: [[FENSTER, "      shopIsBundle: bmapKauf.isBundle,\n", "\n"]] },
  { satz: "kaufknopf", ziel: ["[Struktur] Release-Karte: Bundle-Weiche aus kauf"], ersetze: [[FENSTER, "        shopIsBundle:         kauf.isBundle,\n", "\n"]] },
  { satz: "kaufknopf", ziel: ["[Struktur] Szenenkarte: Bundle-Weiche aus bmapKauf","[Struktur] Release-Karte: Bundle-Weiche aus kauf"], ersetze: [[FENSTER, "      shopIsBundle: bmapKauf.isBundle,\n", "      shopIsBundle: kauf.isBundle,\n"]] },
  { satz: "kaufknopf", ziel: ["[Struktur] Szenenkarte: Bundle-Weiche aus bmapKauf","[Struktur] Release-Karte: Bundle-Weiche aus kauf"], ersetze: [[FENSTER, "        shopIsBundle:         kauf.isBundle,\n", "        shopIsBundle:         bmapKauf.isBundle,\n"]] },
  { satz: "kaufknopf", ziel: ["[Struktur] vier Kaufknoepfe"], ersetze: [[VORLAGE, "<a class=\"bc-card-button bc-card-button-buy-pack\"", "<a class=\"bc-card-button bc-card-button-buy\"", 4, 4]] },
  { satz: "kaufknopf", ziel: ["[Struktur] jeder Knopf: Beschriftung mit Bundle-Weiche","[Struktur] kein Knopf mit fester Pack-Beschriftung ohne Weiche"], ersetze: [[VORLAGE, "<span>{{#if drawer.asset.shopIsBundle}}{{localize \"BENEOS.Cloud.Card.BuyBundle\"}}{{else}}{{localize \"BENEOS.Cloud.Card.BuyPack\"}}{{/if}}</span>", "<span>{{localize \"BENEOS.Cloud.Card.BuyPack\"}}</span>", 2, 2]] },
  { satz: "kaufknopf", ziel: ["[Struktur] jeder Knopf: Tooltip mit Bundle-Weiche"], ersetze: [[VORLAGE, "data-tooltip=\"{{#if card.shopIsBundle}}{{localize 'BENEOS.Cloud.Card.BuyBundleTooltip'}}{{else}}{{localize 'BENEOS.Cloud.Card.BuyPackTooltip'}}{{/if}}\">", "data-tooltip=\"{{localize 'BENEOS.Cloud.Card.BuyPackTooltip'}}\">", 2, 1]] },
  { satz: "kaufknopf", ziel: ["[Struktur] vierzehn Sprachdateien"], ersetze: [["lang/xx.json", null, "{}\n"]] },
  { satz: "kaufknopf", ziel: ["[Struktur] kein Schluessel fehlt oder ist leer"], ersetze: [["lang/fr.json", "  \"BENEOS.Cloud.Card.BuyBundle\": \"Acheter le lot\",\n", "\n"]] },
  { satz: "kaufknopf", ziel: ["[Struktur] kein Gedankenstrich"], ersetze: [["lang/fr.json", "  \"BENEOS.Cloud.Card.BuyBundle\": \"Acheter le lot\",\n", "  \"BENEOS.Cloud.Card.BuyBundle\": \"Acheter \u2013 le lot\",\n"]] },
  { satz: "kaufknopf", ziel: ["en: Buy bundle"], ersetze: [["lang/en.json", "  \"BENEOS.Cloud.Card.BuyBundle\": \"Buy bundle\",\n", "  \"BENEOS.Cloud.Card.BuyBundle\": \"Buy pack\",\n"]] },
  { satz: "kaufknopf", ziel: ["en: Buy pack unveraendert"], ersetze: [["lang/en.json", "  \"BENEOS.Cloud.Card.BuyPack\": \"Buy pack\",\n", "  \"BENEOS.Cloud.Card.BuyPack\": \"Buy bundle\",\n"]] },
  { satz: "kaufknopf", ziel: ["en: Pack-Tooltip nach Betreiberwahl"], ersetze: [["lang/en.json", "  \"BENEOS.Cloud.Card.BuyPackTooltip\": \"Buy this map pack\",\n", "  \"BENEOS.Cloud.Card.BuyPackTooltip\": \"Buy once, keep it forever. No subscription needed.\",\n"]] },
  { satz: "kaufknopf", ziel: ["en: Bundle-Tooltip"], ersetze: [["lang/en.json", "  \"BENEOS.Cloud.Card.BuyBundleTooltip\": \"Buy the bundle with this map pack\",\n", "  \"BENEOS.Cloud.Card.BuyBundleTooltip\": \"Buy this map pack\",\n"]] },
  { satz: "zusage", ziel: ["die Zusage geht als POST"], ersetze: [[OFFLINE,"  const zusage = await torFragen(kartenWeg(release, variant, karte), \"POST\")\n","  const zusage = await torFragen(kartenWeg(release, variant, karte), \"GET\")\n"]] },
  { satz: "zusage", ziel: ["die Zusage geht als POST"], ersetze: [[OFFLINE,"async function torFragen(weg, methode = \"POST\") {\n","async function torFragen(weg, methode = \"GET\") {\n"],[OFFLINE,"  const zusage = await torFragen(kartenWeg(release, variant, karte), \"POST\")\n","  const zusage = await torFragen(kartenWeg(release, variant, karte))\n"]] },
  { satz: "zusage", ziel: ["genau ein Abruf beim Tor"], ersetze: [[OFFLINE,"  const zusage = await torFragen(kartenWeg(release, variant, karte), \"POST\")\n","  const zusage = await torFragen(kartenWeg(release, variant, karte), \"POST\")\n  void await torFragen(kartenWeg(release, variant, karte), \"POST\")\n"]] },
  { satz: "zusage", ziel: ["die Zusage geht an die Kartenadresse ohne /release"], ersetze: [[OFFLINE,"  const zusage = await torFragen(kartenWeg(release, variant, karte), \"POST\")\n","  const zusage = await torFragen(kartenWeg(release, variant, karte) + \"/release\", \"POST\")\n"]] },
  { satz: "zusage", ziel: ["409 quota ergibt grund kontingent"], ersetze: [[OFFLINE,"    if (zusage.status === 409 && zusage.inhalt?.reason === \"quota\") {\n","    if (false) {\n"]] },
  { satz: "zusage", ziel: ["409 quota traegt die Zahlen des Tors"], ersetze: [[OFFLINE,"        belegt: zusage.inhalt.used, grenze: zusage.inhalt.quota,\n","        belegt: zusage.inhalt.quota, grenze: zusage.inhalt.used,\n"]] },
  { satz: "zusage", ziel: ["Netzfehler ergibt grund kein-netz"], ersetze: [[OFFLINE,"    return { ok: false, grund: \"kein-netz\" }\n","    throw new Error(\"kein-netz\")\n"]] },
  { satz: "zusage", ziel: ["Zusage mit ok des Tors gelingt", "Zusage vor dem stummen Loesen gelingt"], ersetze: [[OFFLINE,"    return { ok: Boolean(inhalt && inhalt.ok), status: r.status, inhalt }\n","    return { ok: false, status: r.status, inhalt }\n"]] },
  { satz: "zusage", ziel: ["Loesen gelingt"], ersetze: [[OFFLINE,"export async function karteLoesen(release, variant, karte) {\n  const alle = lies()\n  const id = karteId(release, variant, karte)\n","export async function karteLoesen(release, variant, karte) {\n  const alle = lies()\n  const id = karteId(release, karte, variant)\n"]] },
  { satz: "zusage", ziel: ["Loesen gelingt auch ohne Tor"], ersetze: [[OFFLINE,"  return { ok: true, beimTor: beimTor.ok, geteilt }\n","  return { ok: beimTor.ok, beimTor: beimTor.ok, geteilt }\n"]] },
  { satz: "zusage", ziel: ["genau ein Abruf beim Tor beim Loesen"], ersetze: [[OFFLINE,"  const beimTor = await torFragen(kartenWeg(release, variant, karte) + \"/release\", \"POST\")\n","  const beimTor = await torFragen(kartenWeg(release, variant, karte) + \"/release\", \"POST\")\n  void await torFragen(kartenWeg(release, variant, karte) + \"/release\", \"POST\")\n"]] },
  { satz: "zusage", ziel: ["die Freigabe geht an /release"], ersetze: [[OFFLINE,"  const beimTor = await torFragen(kartenWeg(release, variant, karte) + \"/release\", \"POST\")\n","  const beimTor = await torFragen(kartenWeg(release, variant, karte), \"POST\")\n"]] },
  { satz: "zusage", ziel: ["die Freigabe geht als POST"], ersetze: [[OFFLINE,"  const beimTor = await torFragen(kartenWeg(release, variant, karte) + \"/release\", \"POST\")\n","  const beimTor = await torFragen(kartenWeg(release, variant, karte) + \"/release\", \"GET\")\n"]] },
  { satz: "zusage", ziel: ["die Zusage holt die Kartendatei"], ersetze: [[OFFLINE,"  const ergebnis = await offlineHalten(liste, onProgress)\n","  const ergebnis = await offlineHalten([], onProgress)\n"]] },
  { satz: "zusage", ziel: ["Speicherausfall: kein Abruf beim Tor","Cache-Schalter aus: kein Abruf beim Tor"], ersetze: [[OFFLINE,"  if (!(await speicherBereit())) return { ok: false, grund: \"speicher-aus\" }\n",""]] },
  { satz: "zusage", ziel: ["Speicherausfall: kein Abruf beim Tor"], ersetze: [[OFFLINE,"  if (!(await speicherBereit())) return { ok: false, grund: \"speicher-aus\" }\n","  if (speicherAusfallStand()) return { ok: false, grund: \"speicher-aus\" }\n"]] },
  { satz: "zusage", ziel: ["Speicherausfall ergibt grund speicher-aus"], ersetze: [[OFFLINE,"  if (!(await speicherBereit())) return { ok: false, grund: \"speicher-aus\" }\n","  if (!(await speicherBereit())) return { ok: false, grund: \"tor-abgelehnt\" }\n"]] },
  { satz: "zusage", ziel: ["Speicherausfall: kein Abruf beim Tor","Speicherausfall ergibt grund speicher-aus","Speicherausfall: kein Eintrag"], ersetze: [[OFFLINE,"  if (!(await speicherBereit())) return { ok: false, grund: \"speicher-aus\" }\n",""],[OFFLINE,"  const ergebnis = await offlineHalten(liste, onProgress)\n  if (ergebnis.speicherAus) {\n","  const ergebnis = await offlineHalten(liste, onProgress)\n  if (false) {\n"]] },
  { satz: "zusage", ziel: ["Ausfall im Holen: Zusage und Freigabe","Ausfall im Holen ergibt grund speicher-aus","Ausfall im Holen: kein Eintrag"], ersetze: [[OFFLINE,"  const ergebnis = await offlineHalten(liste, onProgress)\n  if (ergebnis.speicherAus) {\n","  const ergebnis = await offlineHalten(liste, onProgress)\n  if (false) {\n"]] },
  { satz: "zusage", ziel: ["Ausfall im Holen: Zusage und Freigabe"], ersetze: [[OFFLINE,"    // beim Deckel (stre-T-145).\n    await torFragen(kartenWeg(release, variant, karte) + \"/release\", \"POST\")\n","    // beim Deckel (stre-T-145).\n"]] },
  { satz: "zusage", ziel: ["Cache-Schalter aus: kein Abruf beim Tor"], ersetze: [[FETCH,"  if (!localCacheEnabled()) return false\n  return Boolean(await openStore())\n","  return Boolean(await openStore())\n"]] },
  { satz: "zusage", ziel: ["Fremder Ausfall im Holen: Zusage bleibt"], ersetze: [[OFFLINE,"  const ergebnis = await offlineHalten(liste, onProgress)\n  if (ergebnis.speicherAus) {\n","  const ergebnis = await offlineHalten(liste, onProgress)\n  if (speicherAusfallStand()) {\n"]] },
  { satz: "zusage", ziel: ["Schalter faellt waehrend der Zusage: Freigabe, kein Eintrag"], ersetze: [[FETCH,"  if (!localCacheEnabled()) { ergebnis.speicherAus = true; return ergebnis }\n","  if (!localCacheEnabled()) return ergebnis\n"]] },
  { satz: "zusage", ziel: ["Ausfall im Holen: Zusage und Freigabe","Ausfall im Holen ergibt grund speicher-aus","Ausfall im Holen: kein Eintrag"], ersetze: [[FETCH,"  if (!store) { ergebnis.speicherAus = true; return ergebnis }\n","  if (!store) return ergebnis\n"]] },
  { satz: "zusage", ziel: ["der Stolperer trifft wirklich einen Zugriff","Speicherausfall: kein Abruf beim Tor"], ersetze: [[FETCH,"  if (!localCacheEnabled()) return false\n  return Boolean(await openStore())\n","  if (!localCacheEnabled()) return false\n  return true\n"]] },
  { satz: "zusage", ziel: ["Heilen bei Speicherausfall: keine Karte gezaehlt","Heilen ohne Adressen: keine Karte gezaehlt"], ersetze: [[OFFLINE,"    if (liegt && !r.fehlgeschlagen && !geteiltFehlt) summe.karten++\n","    if (!r.fehlgeschlagen && !geteiltFehlt) summe.karten++\n"]] },
  { satz: "zusage", ziel: ["Heilen ohne Adressen: keine Karte gezaehlt"], ersetze: [[OFFLINE,"    const liegt = (eigene.length + geteilt.length) > 0\n      && (!eigene.length || await offlineGehalten(eigene))\n","    const liegt = (!eigene.length || await offlineGehalten(eigene))\n"]] },
  { satz: "zusage", ziel: ["Heilen bei Speicherausfall: keine Karte gezaehlt"], ersetze: [[OFFLINE,"    const liegt = (eigene.length + geteilt.length) > 0\n      && (!eigene.length || await offlineGehalten(eigene))\n","    const liegt = (eigene.length + geteilt.length) > 0\n      && (!eigene.length || true)\n"]] },
  { satz: "zusage", ziel: ["Heilen bei Speicherausfall: speicherAus gemeldet"], ersetze: [[OFFLINE,"    if (r.speicherAus && localCacheEnabled()) summe.speicherAus = true\n",""]] },
  { satz: "zusage", ziel: ["Meldung bei Speicherausfall: BlockedStorage"], ersetze: [[OFFLINE,"  } else if (speicherAus && !done) {\n","  } else if (false) {\n"]] },
  { satz: "zusage", ziel: ["Meldung mit Dateifehlschlag: RestoredPartly"], ersetze: [[OFFLINE,"  } else if (summe?.fehlgeschlagen) {\n","  } else if (false) {\n"]] },
  { satz: "zusage", ziel: ["Meldung ohne geheilte Karte: RestoredSome, kein RestoredAll"], ersetze: [[OFFLINE,"  } else if (done < total) {\n","  } else if (false) {\n"]] },
  { satz: "zusage", ziel: ["Heilen mit gesundem Speicher: Karte gezaehlt, Datei liegt"], ersetze: [[OFFLINE,"    const liegt = (eigene.length + geteilt.length) > 0\n      && (!eigene.length || await offlineGehalten(eigene))\n","    const liegt = (eigene.length + geteilt.length) > 0\n      && (!eigene.length || false)\n"]] },
  { satz: "zusage", ziel: ["Meldung mit allen Karten: RestoredAll"], ersetze: [[OFFLINE,"    ui.notifications?.info(game.i18n.format(\"BENEOS.Stream.Offline.RestoredAll\", { done })\n","    ui.notifications?.warn(game.i18n.format(\"BENEOS.Stream.Offline.RestoredAll\", { done })\n"]] },
  { satz: "zusage", ziel: ["Meldung am Deckel: RestoredQuota"], ersetze: [[OFFLINE,"  if (deckel) {\n","  if (false) {\n"]] },
  { satz: "zusage", ziel: ["Zwischenspeicher abgeschaltet: kein speicherAus, keine Karte"], ersetze: [[OFFLINE,"    if (r.speicherAus && localCacheEnabled()) summe.speicherAus = true\n","    if (r.speicherAus) summe.speicherAus = true\n"]] },
  { satz: "zusage", ziel: ["Nur geteilte Adressen, Speicher aus: speicherAus gemeldet"], ersetze: [[OFFLINE,"        if (rg.speicherAus && localCacheEnabled()) summe.speicherAus = true\n",""]] },
  { satz: "zusage", ziel: ["Meldung bei Teilerfolg vor dem Ausfall: RestoredSome"], ersetze: [[OFFLINE,"  } else if (speicherAus && !done) {\n","  } else if (speicherAus) {\n"]] },
  { satz: "zusage", ziel: ["Weltstart, Kontingent reicht fuer 1 von 2: RestoredQuota"], ersetze: [[OFFLINE,"  meldeHeilung(summe, alleFehlend.length, heilbar)\n","  meldeHeilung(summe, fehlend.length)\n"]] },
  { satz: "zusage", ziel: ["Weltstart, Kontingent reicht fuer 1 von 2: RestoredQuota"], ersetze: [[OFFLINE,"  const deckel = summe?.deckelErreicht || heilbar?.grund === \"kontingent-voll\"\n","  const deckel = summe?.deckelErreicht\n"]] },
  { satz: "zusage", ziel: ["Weltstart, alles holbar: RestoredAll"], ersetze: [[OFFLINE,"  meldeHeilung(summe, alleFehlend.length, heilbar)\n",""]] },
  { satz: "zusage", ziel: ["Weltstart, keine Verbindung: Grund statt Zahl"], ersetze: [[OFFLINE,"  if (!fehlend.length) {\n    meldeSperre(heilbar.grund)\n","  if (!fehlend.length) {\n"]] },
  { satz: "zusage", ziel: ["Fenster, keine Verbindung: Grund statt Zahl"], ersetze: [["scripts/stream/stream-offline-window.mjs","      if (!meldeSperre(heilbar.grund)) meldeHeilung({ karten: 0 }, stand.fehlend.length)\n","      meldeHeilung({ karten: 0 }, stand.fehlend.length)\n"]] },
  { satz: "zusage", ziel: ["Fenster, alles holbar: RestoredAll","Fenster, Kontingent reicht fuer 1 von 2: RestoredQuota"], ersetze: [["scripts/stream/stream-offline-window.mjs","    meldeHeilung(await vorratHeilen(holbar), stand.fehlend.length, heilbar)\n","    await vorratHeilen(holbar)\n"]] },
  // stre-T-142 B2: das Textnetz, Toradressen ausserhalb von <img>.
  { satz: "html", ziel: ["H17 die Stufe gibt es"], ersetze: [[HTML, "export function textSchluesselfrei(text, schluessel = \"\") {", "function textSchluesselfrei(text, schluessel = \"\") {"]] },
  { satz: "html", ziel: ["H17 href: Schluessel weg","H17 href ist die Maske","H17 Anlegen: href gewandelt","H17 Altseiten-Pruefung: Text und href getauscht gilt","H17 Altseiten-Lauf: die Seite wird geschrieben, ohne Schluessel"], ersetze: [[HTML, "    if (maske !== href.wert) tausch.push([href.anfang, href.ende, attributText(haupt, maske, href.anfuehrung)])\n", "\n"]] },
  { satz: "html", ziel: ["H17 data-beneos-href traegt die freie Form","H17 Anlegen: href gewandelt"], ersetze: [[HTML, "    if (daten) tausch.push([daten.anfang, daten.ende, text])\n    else if (href) tausch.push([href.ende, href.ende, ` ${text}`])\n", "\n"]] },
  { satz: "html", ziel: ["H17 class und Linktext bleiben"], ersetze: [[HTML, "  const neu = tausch.length ? ersetze(tag, tausch) : tag\n", "  const neu = tausch.length ? ersetze(tag, tausch).replace(/ class=\"[^\"]*\"/, \"\") : tag\n"]] },
  { satz: "html", ziel: ["H17 href: zweiter Lauf bytegleich"], ersetze: [[HTML, "    if (f !== daten.wert) frei = f\n", "    frei = f\n"], [HTML, "    if (daten) tausch.push([daten.anfang, daten.ende, text])\n", "    if (daten) tausch.push([daten.ende, daten.ende, \" \" + text])\n"]] },
  { satz: "html", ziel: ["H17 Textknoten: die freie Form","H17 reiner Text ohne HTML: die freie Form","H17 nicht rundlaufend: die Maske","H18 Zwei-Werte-Probe: Textknoten neben dem div wird frei","H17 Aendern: Textknoten gewandelt","H17 Altseiten-Pruefung: Text und href getauscht gilt","H17 Altseiten-Lauf: die Seite wird geschrieben, ohne Schluessel"], ersetze: [[HTML, "    if (!stueck.startsWith(\"<\")) return imText(stueck, zaehler)\n", "    if (!stueck.startsWith(\"<\")) return stueck\n"]] },
  { satz: "html", ziel: ["H17 nicht rundlaufend: die Maske"], ersetze: [[HTML, "    const neu = wandle(adresse)\n", "    const neu = schluesselfreiAdresse(adresse)\n"]] },
  { satz: "html", ziel: ["H17 fremder Host in href: bytegleich"], ersetze: [[TORMASKE, "  if (!erlaubteBasis(`https://${t[2]}`)) return adresse\n", "\n"]] },
  { satz: "html", ziel: ["H17 ganzer Wert bleibt bei der Feldliste","H18 Zwei-Werte-Probe: img nur die Toradresse bleibt","H18 Zwei-Werte-Probe: Aenderung an img nur die Toradresse: keine"], ersetze: [[HTML, "  if (!istTextfeld(schluessel) && GANZE_TORADRESSE.test(text.trim())) return { text, zahl: 0 }\n", "\n"]] },
  { satz: "html", ziel: ["H17 ohne Schluessel: nichts geaendert","H20 Zwei-Werte-Probe: ohne Schluessel bleibt das Video wie bisher"], ersetze: [[HTML, "  if (!streamKey() || !textKandidat(text)) return { text, zahl: 0 }", "  if (!textKandidat(text)) return { text, zahl: 0 }"]] },
  { satz: "html", ziel: ["H23 a href: zweiter Lauf aendert nichts","H23 Fliesstext: zweiter Lauf aendert nichts","H23 Fliesstext, Host gross: zweiter Lauf aendert nichts","H23 Fliesstext, Host prozentkodiert: zweiter Lauf aendert nichts","H23 Fliesstext, Host in Vollbreite: zweiter Lauf aendert nichts","H17 Zwei-Werte-Probe: Text ohne Toradresse bytegleich"], ersetze: [[HTML, "  return zaehler.n ? { text: neu, zahl: zaehler.n } : { text, zahl: 0 }", "  return { text: neu.replace(\"</p>\", \" </p>\"), zahl: zaehler.n + 1 }"],[HTML,"  return typeof text === \"string\" && zoneImText(text)\n","  return typeof text === \"string\"\n"]] },
  { satz: "html", ziel: ["H17 href: Schluessel weg","H17 Textknoten: die freie Form","H17 reiner Text ohne HTML: die freie Form","H17 Anlegen: href gewandelt","H17 Aendern: Textknoten gewandelt","H17 Altseiten-Lauf: die Seite wird geschrieben, ohne Schluessel"], ersetze: [[HTML, "  const t = textSchluesselfrei(neu, schluessel)\n  if (t.zahl) { neu = t.text; zahl += t.zahl }\n", "\n"]] },
  { satz: "html", ziel: ["H17 href: Schluessel weg","H17 Textknoten: die freie Form","H17 reiner Text ohne HTML: die freie Form"], ersetze: [[HTML, "      const r = stringSchluesselfrei(v, name(k))\n      if (r.zahl) { wert[k] = r.neu;", "      const r = { ...htmlSchluesselfrei(v) }; r.neu = r.html\n      if (r.zahl) { wert[k] = r.neu;"]] },
  { satz: "html", ziel: ["H17 Anlegen: href gewandelt"], ersetze: [[HTML, "    const r = stringSchluesselfrei(wert, schluessel)\n    if (!r.zahl) return undefined\n", "    const r = { ...htmlSchluesselfrei(wert) }; r.neu = r.html\n    if (!r.zahl) return undefined\n"]] },
  { satz: "html", ziel: ["H17 Altseiten-Pruefung: Text und href getauscht gilt"], ersetze: [[HTML, "  const marke = (s) => s.replace(TOR_IM_TEXT, (a) => (unterZone(a) ? \"\\u0000\" : a)).replace(FREIE_FORM_IM_TEXT, \"\\u0000\")", "  const marke = (s) => s"]] },
  { satz: "html", ziel: ["H17 Altseiten-Pruefung: Text und href getauscht gilt","H18 Zwei-Werte-Probe: eigener Link gewandelt: gilt"], ersetze: [[HTML, "    if (LINK_TAGS.has(name)) return marke(ohneAttribute(stueck, [\"data-beneos-href\"]))\n", "    if (LINK_TAGS.has(name)) return marke(stueck)\n"]] },
  { satz: "html", ziel: ["H17 Altseiten-Pruefung: ein Textzeichen anders: abgelehnt"], ersetze: [[HTML, "  if (ohneAdressen(alt) !== ohneAdressen(neu)) return false\n", "\n"]] },
  { satz: "html", ziel: ["H17 Altseiten-Pruefung: data-beneos-href mit Toradresse: abgelehnt"], ersetze: [[HTML, "      if (!istMaskiert(adresse) && schluesselfreiAdresse(adresse) !== adresse) return false\n", "\n"]] },
  { satz: "html", ziel: ["H17 Altseiten-Pruefung: Text und href getauscht gilt"], ersetze: [[HTML, "      if (!istMaskiert(adresse) && schluesselfreiAdresse(adresse) !== adresse) return false\n", "      if (schluesselfreiAdresse(adresse) !== adresse || /\\/-\\//.test(adresse)) return false\n"]] },
  { satz: "html", ziel: ["H17 Altseiten-Pruefung: Schluessel im href: abgelehnt","H17 Altseiten-Pruefung: data-beneos-href mit Toradresse: abgelehnt","H17 Altseiten-Pruefung: href mit beneos://: abgelehnt, die Bereinigung verwuerfe den Link"], ersetze: [[HTML, "  if (!nurLinkUndTextGetauscht(neu, nurGeaenderte ? new Set(alt.match(TAG_ODER_TEXT_RE) ?? []) : null)) return false\n", "\n"]] },
  { satz: "html", ziel: ["H17 Altseiten-Pruefung: href mit beneos://: abgelehnt, die Bereinigung verwuerfe den Link"], ersetze: [[HTML, "      if (ADRESS_ATTRIBUTE.has(a.name) && /^beneos:/i.test(", "      if (false && /^beneos:/i.test("], [HTML,"    if (daten && !eigenerLink(","    if (false && !eigenerLink("]] },
  // stre-T-142 C: der Chatlog-Export, ChatMessage#export.
  { satz: "export", ziel: ["Chat: Toradresse im Text, 0 Mal der Schluessel","Chat: die Adresse wird schluesselfrei","Chat: Schluessel roh und kodiert, 0 Mal"], ersetze: [[EXPORT, "    if (art === \"ChatMessage\") wickleTextExport(klasse.prototype)\n", "\n"]] },
  { satz: "export", ziel: ["Chat: die Adresse wird schluesselfrei","Zwei-Werte-Probe: Chat ohne Toradresse bytegleich","Chat ohne eigenen Schluessel: bytegleich"], ersetze: [[EXPORT, "  const eltern = Object.getPrototypeOf(proto)\n  Object.defineProperty(proto, MARKE_TEXT", "  const eltern = Object.getPrototypeOf(proto)\n  const frueh = eltern.export\n  Object.defineProperty(proto, MARKE_TEXT"], [EXPORT, "    const text = (eigen ?? eltern.export).apply(this, args)\n", "    const text = (eigen ?? frueh).apply(this, args)\n"]] },
  { satz: "export", ziel: ["Chat ohne eigenen Schluessel: bytegleich"], ersetze: [[EXPORT, "    if (typeof text !== \"string\" || !streamKey()) return text\n", "    if (typeof text !== \"string\") return text\n"]] },
  { satz: "export", ziel: ["Chat: Toradresse im Text, 0 Mal der Schluessel","Chat: die Adresse wird schluesselfrei","Chat: Schluessel roh und kodiert, 0 Mal"], ersetze: [[EXPORT, "    return textFrei(text, schluesselFormen())\n", "    return text\n"]] },
  { satz: "export", ziel: ["Chat: Schluessel roh und kodiert, 0 Mal"], ersetze: [[EXPORT, "    return textFrei(text, schluesselFormen())\n", "    return textFrei(text, [])\n"]] },
  { satz: "export", ziel: ["Zwei-Werte-Probe: Chat ohne Toradresse bytegleich","Chat: die Adresse wird schluesselfrei"], ersetze: [[EXPORT, "    return textFrei(text, schluesselFormen())\n", "    return textFrei(text, schluesselFormen()).replace(\"\\n\", \" \")\n"]] },
  // stre-T-142 B1: das Netz der einfachen Bildfelder.
  { satz: "leinwand", ziel: ["Item: alle Felder umgeschrieben","Item: vorbereitet steht die Toradresse","die Tabelle nennt genau diese Arten","B1 Netz, Gegenstand: img wird schluesselfrei","B1 Anzeige, Gegenstand: vorbereitet die Toradresse"], ersetze: [[LEINWAND,"  \"Item\": [\"img\"],\n",""]] },
  { satz: "leinwand", ziel: ["ActiveEffect: alle Felder umgeschrieben","ActiveEffect: vorbereitet steht die Toradresse","die Tabelle nennt genau diese Arten","B1 Netz, Effekt: img"], ersetze: [[LEINWAND,"  \"ActiveEffect\": [\"img\"],\n",""]] },
  { satz: "leinwand", ziel: ["Macro: alle Felder umgeschrieben","Macro: vorbereitet steht die Toradresse","die Tabelle nennt genau diese Arten","B1 Netz, Makro: img"], ersetze: [[LEINWAND,"  \"Macro\": [\"img\"],\n",""]] },
  { satz: "leinwand", ziel: ["RollTable: alle Felder umgeschrieben","RollTable: vorbereitet steht die Toradresse","die Tabelle nennt genau diese Arten","B1 Netz, Tabelle: img"], ersetze: [[LEINWAND,"  \"RollTable\": [\"img\"],\n",""]] },
  { satz: "leinwand", ziel: ["TableResult: alle Felder umgeschrieben","TableResult: vorbereitet steht die Toradresse","die Tabelle nennt genau diese Arten","B1 Netz, Tabellenergebnis: img"], ersetze: [[LEINWAND,"  \"TableResult\": [\"img\"],\n",""]] },
  { satz: "leinwand", ziel: ["User: alle Felder umgeschrieben","User: vorbereitet steht die Toradresse","die Tabelle nennt genau diese Arten","B1 Netz, Nutzer: avatar"], ersetze: [[LEINWAND,"  \"User\": [\"avatar\"],\n",""]] },
  { satz: "leinwand", ziel: ["B1 Netz, Makro: der Befehl bleibt"], ersetze: [[LEINWAND,"  \"Macro\": [\"img\"],\n","  \"Macro\": [\"img\", \"command\"],\n"]] },
  { satz: "leinwand", ziel: ["B1 Netz, Token: der Ring"], ersetze: [[LEINWAND,"  \"Token\": [\"texture.src\", \"ring.subject.texture\"],","  \"Token\": [\"texture.src\"],"]] },
  { satz: "leinwand", ziel: ["B1 Netz, Akteur: der Ring des Prototyps flach"], ersetze: [[LEINWAND,", \"prototypeToken.ring.subject.texture\"],","],"]] },
  { satz: "leinwand", ziel: ["B1 Netz, Akteur: items[] wird schluesselfrei","B1 Netz, Akteur: items[].effects[] zwei Ebenen tief","B1 Anlegen eines Akteurs: nur die geaenderten Elemente, zwei Ebenen tief","B1 Anlegen, doppelte _id: die ganze Liste, auch die innere schluesselfrei"], ersetze: [[LEINWAND,"  \"Actor\": Object.freeze({ items: \"Item\", effects: \"ActiveEffect\" }),","  \"Actor\": Object.freeze({ effects: \"ActiveEffect\" }),"]] },
  { satz: "leinwand", ziel: ["B1 Netz, Akteur: effects[] wird schluesselfrei","B1 Anlegen eines Akteurs: nur die geaenderten Elemente, zwei Ebenen tief"], ersetze: [[LEINWAND,"  \"Actor\": Object.freeze({ items: \"Item\", effects: \"ActiveEffect\" }),","  \"Actor\": Object.freeze({ items: \"Item\" }),"]] },
  { satz: "leinwand", ziel: ["B1 Netz, Gegenstand: effects[] wird schluesselfrei","B1 Netz, Akteur: items[].effects[] zwei Ebenen tief","B1 Anlegen eines Akteurs: nur die geaenderten Elemente, zwei Ebenen tief"], ersetze: [[LEINWAND,"  \"Item\": Object.freeze({ effects: \"ActiveEffect\" }),\n",""]] },
  { satz: "leinwand", ziel: ["B1 Netz, Tabelle: results[] wird schluesselfrei","B1 Anlegen einer Tabelle: das Ergebnis wird schluesselfrei"], ersetze: [[LEINWAND,"  \"RollTable\": Object.freeze({ results: \"TableResult\" }),\n",""]] },
  { satz: "leinwand", ziel: ["B1 Netz, Akteur: items[].effects[] zwei Ebenen tief","B1 Anlegen eines Akteurs: nur die geaenderten Elemente, zwei Ebenen tief","B1 Anlegen, doppelte _id: die ganze Liste, auch die innere schluesselfrei"], ersetze: [[LEINWAND,"const EBENEN = 4\n","const EBENEN = 1\n"]] },
  { satz: "leinwand", ziel: ["B1 Anlegen, doppelte _id: die ganze Liste, auch die innere schluesselfrei"], ersetze: [[LEINWAND,"const kopie = JSON.parse(JSON.stringify(element)); netz(kind, kopie, tiefe + 1); return kopie","const kopie = JSON.parse(JSON.stringify(element)); return kopie"]] },
  { satz: "leinwand", ziel: ["B1 Schluesselwechsel: Gegenstaende, Tabellen, Makros, Nutzer, Tagebuch, Karten, Nachrichten neu vorbereitet"], ersetze: [[LEINWAND, "    for (const sammlung of [...weltSammlungen(), game.users]) {", "    for (const sammlung of [game.scenes, game.actors, game.playlists]) {"]] }, // Neuvorbereiten nur Szenen, Akteure, Playlists
  { satz: "leinwand", ziel: ["B1 Schluesselwechsel: Gegenstaende, Tabellen, Makros, Nutzer, Tagebuch, Karten, Nachrichten neu vorbereitet"], ersetze: [[LEINWAND, "    for (const sammlung of [...weltSammlungen(), game.users]) {", "    for (const sammlung of [game.scenes, game.actors, game.playlists, game.items, game.tables, game.macros, game.users]) {"]] }, // stre-T-802: eigene Siebenerliste statt weltSammlungen
  { satz: "leinwand", ziel: ["B1 Schluesselwechsel: Gegenstaende, Tabellen, Makros, Nutzer, Tagebuch, Karten, Nachrichten neu vorbereitet"], ersetze: [[SETTINGS, "  return [g.journal, g.actors, g.items, g.tables, g.cards, g.messages, g.scenes, g.playlists, g.macros]", "  return [g.actors, g.items, g.tables, g.scenes, g.playlists, g.macros]"]] }, // stre-T-802: Tagebuch, Karten, Nachrichten fehlen in der Liste
  { satz: "leinwand", ziel: ["B1 Schluesselwechsel: Gegenstaende, Tabellen, Makros, Nutzer, Tagebuch, Karten, Nachrichten neu vorbereitet"], ersetze: [[LEINWAND, "    for (const sammlung of [...weltSammlungen(), game.users]) {", "    for (const sammlung of [...weltSammlungen()]) {"]] }, // stre-T-802: Nutzer fehlen
  { satz: "leinwand", ziel: ["B1 Anzeige, Gegenstand: _source bleibt schluesselfrei"], ersetze: [[LEINWAND,"      try { leinwandFelder(art, this, felder) } catch","      try { leinwandFelder(art, this, felder); leinwandFelder(art, this._source, felder) } catch"]] },
  { satz: "leinwand", ziel: ["T-855 Netz, Effekt: changes[].value auf img wird schluesselfrei","T-855 Netz, Akteur: effects[].changes[] eingebettet","T-855 Netz, Akteur: items[].effects[].changes[] zwei Ebenen tief"], ersetze: [[LEINWAND, "    if (effektWerte && art === \"ActiveEffect\") zahl += schreibEffektWerte(daten)\n", ""]] }, // stre-T-855 Netz faltet Effektwerte nicht
  { satz: "leinwand", ziel: ["T-855 Netz, Effekt: system.changes wie Foundry 14"], ersetze: [[LEINWAND, "operatorWert(daten?.system)?.changes, ", ""]] }, // stre-T-855 Foundry-14-Form fehlt
  { satz: "leinwand", ziel: ["T-855 Netz, Effekt: flaches system.changes, Ziel token.texture.src"], ersetze: [[LEINWAND, ", daten?.[\"system.changes\"]]", "]"]] }, // stre-T-855 flache Form fehlt
  { satz: "leinwand", ziel: ["T-855 Netz, Effekt: flaches system.changes, Ziel token.texture.src","T-855 Netz, Effekt: Ziel token.ring.subject.texture","T-855 Gegenprobe: texture.src ohne token. ist kein Tokenziel und bleibt"], ersetze: [[LEINWAND, "  ...(LEINWAND_FELDER.Token ?? []).map((pfad) => `token.${pfad}`),\n", "  ...(LEINWAND_FELDER.Token ?? []),\n"]] }, // stre-T-855 Token-Ziele ohne Praefix wie vor dem Kalt-Review
  { satz: "leinwand", ziel: ["T-855 Gegenprobe: ein Ziel ohne Leinwandhuelle behaelt den Wert"], ersetze: [[LEINWAND, "        if (!EFFEKT_ZIELE.includes(operatorWert(aenderung.key))) continue\n", ""]] }, // stre-T-855 jedes Ziel gefaltet
  { satz: "leinwand", ziel: ["T-855 Anlegen eines Effekts: die ganze Liste, nur der Bildwert gefaltet","T-855 Anlegen wie Foundry 14: system.changes","T-855 Anlegen eines Akteurs: Effektwerte eingebettet, zwei Ebenen"], ersetze: [[LEINWAND, "      try { Object.assign(neu, effektTeil(quelle)) } catch", "      try { } catch"]] }, // stre-T-855 Anlegen faltet Effektwerte nicht
  { satz: "leinwand", ziel: ["T-855 Anlegen wie Foundry 14: system.changes"], ersetze: [[LEINWAND, "Array.isArray(quelle?.system?.changes) ? \"system.changes\" : \"changes\"", "\"changes\""]] }, // stre-T-855 Foundry-14-Pfad beim Anlegen fehlt
  { satz: "leinwand", ziel: ["T-855 Startlauf: ein gespeicherter Effektwert wird nicht still migriert","T-855 Startlauf: eingebettet ebenso"], ersetze: [[LEINWAND, "schreibNetz({ effektWerte: false })", "schreibNetz()"]] }, // stre-T-855 stille Migration im Startlauf
  { satz: "leinwand", ziel: ["T-855 Gegenprobe: ein Effekt auf den Prototyp behaelt die Toradresse"], ersetze: [[LEINWAND, "  ...(LEINWAND_FELDER.Actor ?? []), ...(LEINWAND_FELDER.Item ?? []),\n", "  ...(SCHREIB_FELDER.Actor ?? []), ...(LEINWAND_FELDER.Item ?? []),\n"]] }, // stre-T-855 der Prototyp wird gefaltet, ohne dass eine Huelle ihn vorbereitet
  { satz: "leinwand", ziel: ["T-855 Gegenprobe: Zahl und Formel bleiben"], ersetze: [[LEINWAND, "        if (typeof operatorWert(aenderung.value) !== \"string\") continue\n", "        aenderung.value = String(aenderung.value)\n"]] }, // stre-T-855 eine Zahl wird zur Zeichenkette
  { satz: "leinwand", ziel: ["Nachzug, Szene wie Foundry 14: die veralteten Getter werden nicht gelesen"], ersetze: [[LEINWAND, "zahl += leinwandFelder(art, doc, felder(art))", "zahl += leinwandFelder(art, doc)"]] }, // stre-T-860 der Nachzug liest die volle Liste samt Verfallsgettern
  { satz: "leinwand", ziel: ["Nachzug, Szene wie Foundry 14: der Hintergrund der Stufe wird nachgezogen", "Nachzug, Szene wie Foundry 14: der Vordergrund der Stufe wird nachgezogen"], ersetze: [[LEINWAND, "zahl += leinwandFelder(art, doc, felder(art))", "zahl += leinwandFelder(art, doc, felder(\"Scene\"))"]] }, // stre-T-860 die Stufe bekommt die Szenenfelder
  { satz: "leinwand", ziel: ["Nachzug, Szene wie Foundry 14: das Vorschaubild wird nachgezogen", "Nachzug, Gegenwert Szene wie Foundry 13: Hintergrund wie bisher nachgezogen", "Nachzug, Gegenwert Szene wie Foundry 13: Vordergrund wie bisher nachgezogen"], ersetze: [[LEINWAND, "    try { zahl += leinwandFelder(art, doc, felder(art)) }", "    try { if (art !== \"Scene\") zahl += leinwandFelder(art, doc, felder(art)) }"]] }, // stre-T-860 die Szene selbst faellt aus dem Nachzug
  { satz: "fremdleser", ziel: ["T-855 Gleichwert Schluessel A nach B: Effekt-Platzhalter in Welt und Kompendium wie nach reset()","T-855 Gleichwert Basis gate nach gate2: Effekt-Platzhalter in Welt und Kompendium wie nach reset()","T-855 Gleichwert Schluessel entfernt: Effekt-Platzhalter in Welt und Kompendium wie nach reset()"], ersetze: [[LEINWAND, "    if (doc.isLazyDelta !== true && effektAufLeinwand(doc, art)) {", "    if (false) {"]] }, // stre-T-855 Effekt-Platzhalter wird beim Wechsel mit der Quelle ueberschrieben
  { satz: "fremdleser", ziel: ["T-855 Gegenprobe: ein Effektwert ohne Adresse bleibt bytegleich"], ersetze: [[LEINWAND, "  return getroffen.length ? leinwandFelder(art, doc, getroffen) : 0\n", "  for (const p of getroffen) doc[p] = medienAdresse(anPfad(doc._source, p))\n  return 0\n"]] }, // stre-T-855 die Huelle setzt die Quelle statt des Effektwerts ein
  // stre-T-142 B3: der Linkklick auf a[data-beneos-href].
  { satz: "bilder", ziel: ["B3 auxclick ist einmal an document angemeldet, in der Capture-Phase","B3 Mittelklick: oeffnet ebenso"], ersetze: [[BILDER,"for (const typ of [\"click\", \"auxclick\"]) globalThis.document.addEventListener(typ, linkKlick, true)","for (const typ of [\"click\"]) globalThis.document.addEventListener(typ, linkKlick, true)"]] },
  { satz: "bilder", ziel: ["B3 click ist einmal an document angemeldet, in der Capture-Phase","B3 Klick: die Toradresse von heute in neuem Tab, ohne Opener","B3 Klick: der Standardklick ist unterbunden"], ersetze: [[BILDER,"for (const typ of [\"click\", \"auxclick\"]) globalThis.document.addEventListener(typ, linkKlick, true)","for (const typ of [\"auxclick\"]) globalThis.document.addEventListener(typ, linkKlick, true)"]] },
  { satz: "bilder", ziel: ["B3 click ist einmal an document angemeldet, in der Capture-Phase","B3 auxclick ist einmal an document angemeldet, in der Capture-Phase"], ersetze: [[BILDER,"for (const typ of [\"click\", \"auxclick\"]) globalThis.document.addEventListener(typ, linkKlick, true)","for (const typ of [\"click\", \"auxclick\"]) globalThis.document.addEventListener(typ, linkKlick, false)"]] },
  { satz: "bilder", ziel: ["B3 Rechtsklick: oeffnet nichts, das Kontextmenue bleibt"], ersetze: [[BILDER,"    if (ereignis.type === \"click\" ? knopf !== 0 : knopf !== 1) return false\n","\n"]] },
  { satz: "bilder", ziel: ["B3 Mittelklick: oeffnet ebenso","B3 Rechtsklick: oeffnet nichts, das Kontextmenue bleibt"], ersetze: [[BILDER,"    if (ereignis.type === \"click\" ? knopf !== 0 : knopf !== 1) return false\n","    if (ereignis.type === \"click\" ? knopf !== 0 : knopf !== 2) return false\n"]] },
  { satz: "bilder", ziel: ["B3 im Editor: oeffnet nichts"], ersetze: [[BILDER,"    if (!a || imEditor(a) || !streamKey()) return false\n","    if (!a || !streamKey()) return false\n"]] },
  { satz: "bilder", ziel: ["B3 Klick: die Toradresse von heute in neuem Tab, ohne Opener","B3 Klick: der Standardklick ist unterbunden","B3 Mittelklick: oeffnet ebenso"], ersetze: [[BILDER,"    const a = ereignis.target?.closest?.(\"a[data-beneos-href]\")\n","    const a = ereignis.target?.closest?.(\"a\")\n"]] },
  { satz: "bilder", ziel: ["B3 Link ohne Attribut: unberuehrt"], ersetze: [[BILDER,"    const a = ereignis.target?.closest?.(\"a[data-beneos-href]\")\n","    const a = ereignis.target?.closest?.(\"a[data-beneos-href]\") ?? ereignis.target\n"],[BILDER,"    const roh = a.getAttribute(\"data-beneos-href\")\n","    const roh = a.getAttribute(\"data-beneos-href\") || \"beneos://a/beneos_bm_0113/4k/karte.webp\"\n"]] },
  { satz: "bilder", ziel: ["B3 fremde Adresse im Attribut: unberuehrt"], ersetze: [[BILDER,"    if (!istPlatzhalter(roh)) return false\n","    if (!roh) return false\n"],[BILDER,"    if (typeof ziel !== \"string\" || ziel === roh || !/^https:\\/\\//i.test(ziel) || !ours(ziel)) return false\n","    if (typeof ziel !== \"string\") return false\n"]] },
  { satz: "bilder", ziel: ["B3 schon unterbundener Klick: unberuehrt"], ersetze: [[BILDER,"    if (!ereignis || ereignis.defaultPrevented) return false\n","    if (!ereignis) return false\n"]] },
  { satz: "bilder", ziel: ["B3 ohne Schluessel: oeffnet nichts"], ersetze: [[BILDER,"    if (!a || imEditor(a) || !streamKey()) return false\n","    if (!a || imEditor(a)) return false\n"],[SETTINGS,"  if (!istPlatzhalter(src) || !streamKey()) return src","  if (!istPlatzhalter(src)) return src"]] },
  { satz: "bilder", ziel: ["B3 Klick: der Standardklick ist unterbunden"], ersetze: [[BILDER,"    ereignis.preventDefault()\n","\n"]] },
  { satz: "bilder", ziel: ["B3 Klick: die Toradresse von heute in neuem Tab, ohne Opener","B3 Mittelklick: oeffnet ebenso"], ersetze: [[BILDER,"    globalThis.open?.(ziel, \"_blank\", \"noopener\")\n","    globalThis.open?.(ziel, \"_blank\")\n"]] },
  // Kalt-Review stre-T-142: K1 ganzer Textwert, W3 Tags ohne Anzeigeweg, W5 Gegenprobe, W2 Link im Export.
  { satz: "html", ziel: ["H18 Chat content nur die Toradresse: die freie Form","H18 Seitentext nur die Toradresse: die freie Form","H18 flacher Pfad text.content nur die Toradresse: die freie Form","H18 flavor nur die Toradresse: die freie Form","H18 Aenderung: content nur die Toradresse wird frei"], ersetze: [[HTML,"  if (!istTextfeld(schluessel) && GANZE_TORADRESSE.test(text.trim())) return { text, zahl: 0 }\n","  if (GANZE_TORADRESSE.test(text.trim())) return { text, zahl: 0 }\n"]] },
  { satz: "html", ziel: ["H18 flacher Pfad text.content nur die Toradresse: die freie Form"], ersetze: [[HTML,"TEXT_FELDER.has(schluessel.slice(schluessel.lastIndexOf(\".\") + 1))","TEXT_FELDER.has(schluessel)"]] },
  { satz: "html", ziel: ["H18 flavor nur die Toradresse: die freie Form"], ersetze: [[HTML,"\"content\", \"flavor\", \"text\"","\"content\", \"text\""]] },
  { satz: "html", ziel: ["H18 Chat content nur die Toradresse: die freie Form","H18 Seitentext nur die Toradresse: die freie Form","H18 flacher Pfad text.content nur die Toradresse: die freie Form","H18 flavor nur die Toradresse: die freie Form"], ersetze: [[HTML,"      const r = stringSchluesselfrei(v, name(k))\n","      const r = stringSchluesselfrei(v)\n"]] },
  { satz: "html", ziel: ["H18 Aenderung: content nur die Toradresse wird frei"], ersetze: [[HTML,"      const t = differenz(v, zaehler, tiefe + 1, unten, unten, k)\n","      const t = differenz(v, zaehler, tiefe + 1, unten, unten)\n"]] },
  { satz: "html", ziel: ["H18 Aenderung: content nur die Toradresse wird frei"], ersetze: [[HTML,"    const r = stringSchluesselfrei(wert, schluessel)\n","    const r = stringSchluesselfrei(wert)\n"]] },
  { satz: "html", ziel: ["H18 Chat content nur die Toradresse: die freie Form","H18 Seitentext nur die Toradresse: die freie Form","H18 flacher Pfad text.content nur die Toradresse: die freie Form","H18 flavor nur die Toradresse: die freie Form","H18 Aenderung: content nur die Toradresse wird frei"], ersetze: [[HTML,"  const t = textSchluesselfrei(neu, schluessel)\n","  const t = textSchluesselfrei(neu)\n"]] },
  { satz: "html", ziel: ["H18 iframe src bleibt (kein Anzeigeweg)","H20 Zwei-Werte-Probe: iframe bleibt bytegleich"], ersetze: [[HTML,"    if (MEDIEN_TAGS.has(name)) return medienTag(stueck, zaehler)\n    if (TEXTNETZ_LAESST.has(name)) return stueck\n","    if (MEDIEN_TAGS.has(name)) return medienTag(stueck, zaehler)\n    if (TEXTNETZ_LAESST.has(name)) return imText(stueck, zaehler)\n"]] },
  { satz: "html", ziel: ["H18 Altseiten-Pruefung: style bleibt, Text frei: gilt"], ersetze: [[HTML,"    const werte = istTag ? attr.filter((a) => a.name !== \"style\") : [{ name: \"\", wert: stueck }]\n","    const werte = istTag ? attr : [{ name: \"\", wert: stueck }]\n"]] },
  { satz: "html", ziel: ["H18 Altseiten-Pruefung: fremder Link geaendert: abgelehnt","H18 Altseiten-Pruefung: fremde Raumadresse im Text geaendert: abgelehnt","H19 Altseiten-Pruefung: title fremd geaendert: abgelehnt"], ersetze: [[HTML,"(a) => (unterZone(a) ? \"\\u0000\" : a)","\"\\u0000\""]] },
  { satz: "html", ziel: ["H18 Altseiten-Pruefung: href entfernt: abgelehnt"], ersetze: [[HTML,"    if (LINK_TAGS.has(name)) return marke(ohneAttribute(stueck, [\"data-beneos-href\"]))\n","    if (LINK_TAGS.has(name)) return marke(ohneAttribute(stueck, [\"href\", \"data-beneos-href\"]))\n"], [HTML,"    if (daten && !eigenerLink(","    if (false && !eigenerLink("]] },
  { satz: "export", ziel: ["Link: href beginnt nicht mit beneos:"], ersetze: [[EXPORT,"  let neu = text.replace(TOR_IM_TEXT, (a) => (istMaskiert(a) ? a : wandle(a)))\n","  let neu = text.replace(TOR_IM_TEXT, wandle)\n"]] },
  { satz: "export", ziel: ["Zwei-Werte-Probe: Toradresse im Text wird frei","Zwei-Werte-Probe: Toradresse anderes Konto allein: 0 Mal"], ersetze: [[EXPORT, "  if (streamKey()) htmlTiefSchluesselfrei(daten)\n", "\n"], [EXPORT, "  let neu = text.replace(TOR_IM_TEXT, (a) => (istMaskiert(a) ? a : wandle(a)))\n", "  let neu = text\n"]] },
  { satz: "html", ziel: ["H19 p title: frei","H19 span data-tooltip: frei","H19 blockquote cite: Schluessel weg"], ersetze: [[HTML,"    return tagFrei(stueck, zaehler)\n","    return stueck\n"]] },
  { satz: "html", ziel: ["H19 Kommentar: frei","H19 Markdown-Autolink: frei","H19 Altseiten-Pruefung: Kommentar und Text: gilt"], ersetze: [[HTML,"    if (KEIN_TAG.test(stueck)) return imText(stueck, zaehler)\n","\n"]] },
  { satz: "html", ziel: ["H19 area: Maske und data-beneos-href"], ersetze: [[HTML,"const LINK_TAGS = new Set([\"a\", \"area\"])","const LINK_TAGS = new Set([\"a\"])"]] },
  { satz: "html", ziel: ["H18 style url() bleibt (kein Anzeigeweg)"], ersetze: [[HTML,"    if (a.name === \"style\" || !a.wert) continue\n","    if (!a.wert) continue\n"]] },
  { satz: "html", ziel: ["H19 blockquote cite: nicht beneos:"], ersetze: [[HTML,"    const neu = ADRESS_ATTRIBUTE.has(a.name)\n","    const neu = false\n"]] },
  { satz: "html", ziel: ["H19 a style url() bleibt"], ersetze: [[HTML,"a.name === datenName || a.name === \"style\" || lassen.includes(a.name) || !a.wert) continue","a.name === datenName || lassen.includes(a.name) || !a.wert) continue"]] },
  { satz: "html", ziel: ["H19 text.markdown nur die Toradresse: frei","H19 image.caption nur die Toradresse: frei","H19 biography.public nur die Toradresse: frei"], ersetze: [[HTML,"\"text\", \"markdown\", \"caption\", \"description\", \"public\", \"notes\"","\"text\", \"description\", \"notes\""]] },
  { satz: "html", ziel: ["H19 Liste notes Aendern: frei"], ersetze: [[HTML,"  const name = (k) => (Array.isArray(wert) ? _eltern : k)\n","  const name = (k) => k\n"]] },
  { satz: "html", ziel: ["H19 Altseiten-Pruefung: fremder Link bekommt data-beneos-href: abgelehnt","H19 Altseiten-Pruefung: data-beneos-href umgeschrieben: abgelehnt"], ersetze: [[HTML,"    if (daten && !eigenerLink(","    if (false && !eigenerLink("]] },
  { satz: "html", ziel: ["H19 Altseiten-Pruefung: title und Text: gilt"], ersetze: [[HTML,"    if (TEXTNETZ_LAESST.has(name)) return stueck\n    return marke(stueck)\n","    if (TEXTNETZ_LAESST.has(name)) return stueck\n    return stueck\n"]] },
  { satz: "html", ziel: ["H19 Altseiten-Pruefung: Schluessel im Kommentar stehen: abgelehnt"], ersetze: [[HTML,"    const istTag = stueck.startsWith(\"<\") && !KEIN_TAG.test(stueck)\n","    const istTag = stueck.startsWith(\"<\")\n"]] },
  { satz: "export", ziel: ["Maske,Toradresse anderes Konto: 0 Mal"], ersetze: [[TORMASKE, "(?:(?!https?://)[^\\\\s\"'<>])+", "[^\\\\s\"'<>]+"]] },
  { satz: "html", ziel: ["H19 Zwei-Werte-Probe: a mit style, href maskiert"], ersetze: [[HTML,"    if (maske !== href.wert) tausch.push(","    if (false) tausch.push("]] },
  { satz: "html", ziel: ["H19 Liste notes Anlegen: frei"], ersetze: [[HTML,"differenz(e, zaehler, tiefe + 1, eindeutig, dokument, schluessel)","differenz(e, zaehler, tiefe + 1, eindeutig, dokument)"]] },
  { satz: "html", ziel: ["H19 Zwei-Werte-Probe: Liste unter Bildnamen bleibt"], ersetze: [[HTML,"  const name = (k) => (Array.isArray(wert) ? _eltern : k)\n","  const name = (k) => (Array.isArray(wert) ? \"content\" : k)\n"]] },
  { satz: "html", ziel: ["H19 system value nur die Toradresse bleibt (kein Anzeigeweg)"], ersetze: [[HTML,"\"description\", \"public\"","\"description\", \"value\", \"public\""]] },
  { satz: "html", ziel: ["H19 Zwei-Werte-Probe: description.value mit Text um die Toradresse wird frei"], ersetze: [[HTML,"    if (!stueck.startsWith(\"<\")) return imText(stueck, zaehler)\n","    if (!stueck.startsWith(\"<\")) return stueck\n"]] },
  // stre-T-147: Medientags im HTML in Form (m), Schluessel nur im DOM.
  { satz: "weiche", ziel: ["ein Video im HTML: Form (m), kein Schluessel"], ersetze: [[INSTALL,"textSchluesselfrei(htmlSchluesselfrei(mitTor).html).text","htmlSchluesselfrei(mitTor).html"]] },
  { satz: "html", ziel: ["H17 video src: Form (m), kein Schluessel","H20 video Anlegen: Form (m)","H20 video Update: Form (m)","H20 audio Anlegen: Form (m)","H20 audio Update: Form (m)","H20 source: Form (m)"], ersetze: [[HTML,"    if (MEDIEN_TAGS.has(name)) return medienTag(stueck, zaehler)\n",""]] },
  { satz: "weiche", ziel: ["ein Video im HTML: Form (m), kein Schluessel"], ersetze: [[HTML,"    if (MEDIEN_TAGS.has(name)) return medienTag(stueck, zaehler)\n",""]] },
  { satz: "weiche", ziel: ["ohne Schluessel behaelt ein Video im HTML die Toradresse wie bisher"], ersetze: [[HTML,"  if (!streamKey() || !textKandidat(text)) return { text, zahl: 0 }","  if (!textKandidat(text)) return { text, zahl: 0 }"]] },
  { satz: "html", ziel: ["H20 Altseiten-Pruefung: fremdes data-beneos-src: abgelehnt"], ersetze: [[HTML,"        if (frei ? !eigenerLink(wert, frei) : ","        if (frei ? false : "]] },
  { satz: "html", ziel: ["H20 video Altseiten-Pruefung: gilt","H20 audio Altseiten-Pruefung: gilt","H21 Fragment: Altseiten-Pruefung auf eigene Wandlerausgabe: gilt"], ersetze: [[HTML,"    if (MEDIEN_TAGS.has(name)) return marke(ohneAttribute(stueck, [...MEDIEN_PAARE.map(([, d]) => d), \"data-beneos-srcset\"]))\n","    if (MEDIEN_TAGS.has(name)) return marke(stueck)\n"]] },
  { satz: "bilder", ziel: ["video src ist danach die Adresse mit Schluessel","ueber renderJournalEntryPageSheet: audio src ist die Adresse"], ersetze: [[BILDER,"      el.setAttribute(haupt, ziel + (rest.startsWith(\"?\") && ziel.includes(\"?\") ? `&${rest.slice(1)}` : rest))\n",""]] },
  { satz: "bilder", ziel: ["ueber renderJournalEntryPageSheet: audio src ist die Adresse"], ersetze: [[BILDER,"      try { medienAnzeigen(wurzel, app) } catch (_) { /* die Bilder gehen vor */ }\n","\n"]] },
  { satz: "bilder", ziel: ["im Bearbeitenmodus: 0, die Maske bleibt"], ersetze: [[BILDER,"!streamKey() || bearbeitet(fenster)) return 0","!streamKey()) return 0"]] },
  { satz: "bilder", ziel: ["ohne Schluessel: 0, die Maske bleibt"], ersetze: [[BILDER,"!wurzel?.querySelectorAll || !streamKey() || bearbeitet(fenster)) return 0","!wurzel?.querySelectorAll || bearbeitet(fenster)) return 0"], [BILDER,"if (typeof ziel !== \"string\" || ziel === roh || !/^https:\\/\\//i.test(ziel) || !ours(ziel)) continue","if (typeof ziel !== \"string\") continue"], [BILDER,"      if (jetzt !== \"\" && (anhang === null || (anhang !== \"\" && !/^[?#]/.test(anhang)))) continue\n",""]] },
  { satz: "bilder", ziel: ["source: das umgebende video laedt neu"], ersetze: [[BILDER,"    try { medium?.load?.() } catch (_) { /* das Bild der Seite geht vor */ }\n","\n"]] },
  { satz: "html", ziel: ["H20 Zwei-Werte-Probe: fremdes Video bleibt bytegleich"], ersetze: [[HTML,"    const maske = href.wert.replace(TOR_IM_TEXT, maskiere)\n","    const maske = href.wert + \"#\"\n"]] },
  { satz: "html", ziel: ["H20 Altseiten-Pruefung: altes Video ohne Form (m) bleibt zulaessig"], ersetze: [[HTML,": istMaskiert(wert) || /^beneos:/i.test(wert)) return false",": true) return false"]] },
  { satz: "bilder", ziel: ["direkt: zwei Medien bekommen die Adresse"], ersetze: [[BILDER,"      zahl++\n      if (haupt === \"src\") neuGeladen = true\n","      if (haupt === \"src\") neuGeladen = true\n"]] },
  { satz: "bilder", ziel: ["data-beneos-src bleibt schluesselfrei","poster: data-beneos-poster bleibt schluesselfrei"], ersetze: [[BILDER,"      zahl++\n      if (haupt === \"src\") neuGeladen = true\n","      el.setAttribute(datenName, ziel)\n      zahl++\n      if (haupt === \"src\") neuGeladen = true\n"]] },
  { satz: "bilder", ziel: ["zweiter Lauf aendert nichts mehr","getauschtes Video: 0, src bleibt","Fragment: zweiter Lauf aendert nichts"], ersetze: [[BILDER,"      if (jetzt !== \"\" && (anhang === null || (anhang !== \"\" && !/^[?#]/.test(anhang)))) continue\n",""]] },
  // stre-T-147 Kalt-Review: poster, Fragment, Waechter ohne freie Form, nurGeaenderte, Anzeige.
  { satz: "html", ziel: ["H21 poster: kein Schluessel","H21 poster: Maske und data-beneos-poster"], ersetze: [[HTML,"  for (const [haupt, datenName] of MEDIEN_PAARE) neu = linkTag(","  for (const [haupt, datenName] of MEDIEN_PAARE.slice(0, 1)) neu = linkTag("]] },
  { satz: "html", ziel: ["H21 poster: fremdes data-beneos-poster: abgelehnt"], ersetze: [[HTML,"      for (const [haupt, datenName] of MEDIEN_PAARE) {\n        const wert","      for (const [haupt, datenName] of MEDIEN_PAARE.slice(0, 1)) {\n        const wert"]] },
  { satz: "html", ziel: ["H21 poster: Altseiten-Pruefung auf eigene Wandlerausgabe: gilt"], ersetze: [[HTML,"[...MEDIEN_PAARE.map(([, d]) => d), \"data-beneos-srcset\"]))","[\"data-beneos-src\", \"data-beneos-srcset\"]))"]] },
  { satz: "html", ziel: ["H21 Fragment: Altseiten-Pruefung auf eigene Wandlerausgabe: gilt"], ersetze: [[HTML,"  return href === maske || (href.startsWith(maske) && /^[?#]/.test(href.slice(maske.length)))","  return href === maske"]] },
  { satz: "html", ziel: ["H21 Fragment: andere Maske vor dem Fragment: abgelehnt"], ersetze: [[HTML,"(href.startsWith(maske) && /^[?#]/.test(href.slice(maske.length)))","/[?#]/.test(href)"]] },
  { satz: "html", ziel: ["H21 Fragment: Maske behaelt #t=10, kein Schluessel"], ersetze: [[HTML,"    const maske = href.wert.replace(TOR_IM_TEXT, maskiere)\n","    const maske = href.wert.replace(/#.*$/, \"\").replace(TOR_IM_TEXT, maskiere)\n"]] },
  { satz: "html", ziel: ["H21 Waechter: Maske ohne data-beneos-src: abgelehnt"], ersetze: [[HTML,"istMaskiert(wert) || /^beneos:/i.test(wert)) return false","/^beneos:/i.test(wert)) return false"]] },
  { satz: "html", ziel: ["H21 Waechter: src beneos:// ohne data-beneos-src: abgelehnt"], ersetze: [[HTML,"istMaskiert(wert) || /^beneos:/i.test(wert)) return false","istMaskiert(wert)) return false"]] },
  { satz: "html", ziel: ["H21 Waechter: src fremd umgeleitet: abgelehnt"], ersetze: [[HTML,"    if (MEDIEN_TAGS.has(name)) return marke(ohneAttribute(stueck, [...MEDIEN_PAARE.map(([, d]) => d), \"data-beneos-srcset\"]))\n","    if (MEDIEN_TAGS.has(name)) return ohneAttribute(stueck, [...MEDIEN_PAARE.flat(), \"data-beneos-srcset\"])\n"]] },
  { satz: "html", ziel: ["H21 nurGeaenderte: unveraendertes getauschtes Video haelt die Seite nicht auf"], ersetze: [[HTML,"      if (unveraendert?.has(stueck)) continue\n",""]] },
  { satz: "html", ziel: ["H21 nurGeaenderte Zwei-Werte-Probe: streng bleibt das getauschte Video abgelehnt"], ersetze: [[HTML,"nurGeaenderte ? new Set(alt.match(TAG_ODER_TEXT_RE) ?? []) : null","new Set(alt.match(TAG_ODER_TEXT_RE) ?? [])"]] },
  { satz: "bilder", ziel: ["fremde data-beneos-src: 0, die Maske bleibt","file:-Schema: 0, die Maske bleibt"], ersetze: [[BILDER,"      if (!istPlatzhalter(roh)) continue\n",""], [BILDER,"if (typeof ziel !== \"string\" || ziel === roh || !/^https:\\/\\//i.test(ziel) || !ours(ziel)) continue","if (typeof ziel !== \"string\") continue"], [BILDER,"      if (jetzt !== \"\" && (anhang === null || (anhang !== \"\" && !/^[?#]/.test(anhang)))) continue\n",""]] },
  { satz: "bilder", ziel: ["ohne src: bekommt die Adresse"], ersetze: [[BILDER,"if (jetzt !== \"\" && (anhang === null","if ((anhang === null"]] },
  { satz: "bilder", ziel: ["Fragment: src behaelt #t=10"], ersetze: [[BILDER,"      el.setAttribute(haupt, ziel + (rest.startsWith(\"?\") && ziel.includes(\"?\") ? `&${rest.slice(1)}` : rest))\n","      el.setAttribute(haupt, ziel)\n"]] },
  { satz: "bilder", ziel: ["poster: bekommt die Adresse mit Schluessel"], ersetze: [[BILDER,"    for (const [haupt, datenName] of MEDIEN_PAARE) {\n      const roh","    for (const [haupt, datenName] of MEDIEN_PAARE.slice(0, 1)) {\n      const roh"]] },
  { satz: "bilder", ziel: ["source: das umgebende video laedt neu"], ersetze: [[BILDER,"      if (haupt === \"src\") neuGeladen = true\n",""]] },
  { satz: "bilder", ziel: ["nur poster: die Auswahl findet das Video"], ersetze: [[BILDER,", video[data-beneos-poster],",","]] },
  // stre-T-148: srcset an Medientags in Form (m), je Eintrag.
  { satz: "html", ziel: ["H22 picture source srcset: kein Schluessel nach preUpdate","H22 srcset: Maske je Eintrag, Deskriptor bleibt","H22 data-beneos-srcset: freie Form je Eintrag","H22 gemischt: fremder Eintrag bleibt in beiden Attributen","H22 Zwei-Werte-Probe: srcset mit Toradresse aendert sich","H22 Textnetz: kein Schluessel","H22b Komma ohne Leerraum zwischen zwei Toradressen: kein Schluessel","H22b Toradresse in der Deskriptorlage: kein Schluessel","H22b fremder Eintrag mit Toradresse als Deskriptor: kein Schluessel","H22b NBSP in der Adresse: kein Schluessel","H22b ohne Anfuehrung mit = im Wert: kein Schluessel","H22b ohne Anfuehrung mit &: kein Schluessel","H22b zweites data-beneos-srcset mit Toradresse: kein Schluessel","H22b Komma direkt hinter der Adresse: kein Schluessel","H22b nur nicht wandelbare Eintraege: kein Schluessel","H22b data:-Adresse mit Komma: kein Schluessel","H22b Komma ohne Leerraum: kein Schluessel","H22b mehrzeilig: kein Schluessel","H22b SRCSET gross: kein Schluessel","H22b ohne Anfuehrung: kein Schluessel","H22b einfache Anfuehrung: kein Schluessel"], ersetze: [[HTML,"  neu = medienSrcset(neu)\n",""]] },
  { satz: "html", ziel: ["H22 data-beneos-srcset: freie Form je Eintrag","H22b data:-Adresse bleibt ganz"], ersetze: [[HTML,"neu(t.adresse) + aus.slice(t.ende)","neu(t.adresse)"]] },
  { satz: "html", ziel: ["H22 srcset: Maske je Eintrag, Deskriptor bleibt","H22b Komma ohne Leerraum: Trenner bleibt"], ersetze: [[HTML,"    const maske = satz.wert.replace(TOR_IM_TEXT, maskiere)\n","    const maske = srcsetTeile(satz.wert).map((t) => maskiere(t.adresse)).join(\", \")\n"]] },
  // stre-T-148 Kalt-Review: nicht wandelbare Eintraege (K1, K2), Kandidatenregel (W3), Schreibweise (W4).
  { satz: "html", ziel: ["H22b img srcset mit nicht wandelbarer Toradresse: Schluessel weg","H22b nur nicht wandelbare Eintraege: kein Schluessel","H22b nur nicht wandelbare: srcset maskiert"], ersetze: [[HTML,".some((a) => wandle(a) !== a)",".some((a) => schluesselfreiAdresse(a) !== a)"]] },
  { satz: "html", ziel: ["H23 source srcset: zweiter Lauf aendert nichts","H22b fruehere Basis: data-beneos-srcset traegt fuer sie die Maske","H22b fruehere Basis neben wandelbarem Eintrag: kein Schluessel","H22b Kreatur im a-Raum neben wandelbarem Eintrag: kein Schluessel"], ersetze: [[HTML,"a.replace(TOR_IM_TEXT, wandle)).replace(TOR_IM_TEXT, wandle)","a.replace(TOR_IM_TEXT, schluesselfreiAdresse)).replace(TOR_IM_TEXT, schluesselfreiAdresse)"]] },
  { satz: "html", ziel: ["H22b srcsetTeile: data:-Adresse mit Komma bleibt ein Eintrag"], ersetze: [[HTML,"    while (j < s.length && !SRCSET_LEER.test(s[j])) j++\n","    while (j < s.length && !SRCSET_LEER.test(s[j]) && s[j] !== \",\") j++\n"]] },
  { satz: "html", ziel: ["H22b srcsetTeile: Komma am Adressende ohne Deskriptor trennt"], ersetze: [[HTML,"    while (ende > i && s[ende - 1] === \",\") ende--\n",""]] },
  { satz: "html", ziel: ["H22b SRCSET gross: Schreibung bleibt"], ersetze: [[HTML,"/^[^\\s\"'>\\/=]+\\s*=\\s*/.exec(roh)?.[0] ?? a.name + \"=\"","a.name + \"=\""]] },
  { satz: "html", ziel: ["H22b ohne Anfuehrung: srcset bleibt ohne Anfuehrung","H22b ohne Anfuehrung mit &: bleibt ohne Anfuehrung"], ersetze: [[HTML,"  if (!a.anfuehrung && /^[^\\s\"'=<>`]+$/.test(wert)) return kopf + wert.replace(/&/g, \"&amp;\")\n",""]] },
  { satz: "html", ziel: ["H22b zweites srcset am Tag: kein Schluessel"], ersetze: [[HTML,"  for (const a of weitere) {\n","  for (const a of []) {\n"]] },
  { satz: "html", ziel: ["H22b fruehere Basis neben wandelbarem Eintrag: Altseiten-Pruefung gilt","H22b Kreatur im a-Raum neben wandelbarem Eintrag: Altseiten-Pruefung gilt","H22b nur nicht wandelbare Eintraege: Altseiten-Pruefung gilt"], ersetze: [[HTML,"    : f.adresse === satz[i].adresse && wandle(f.adresse) === f.adresse))","    : f.adresse === satz[i].adresse && !istMaskiert(f.adresse)))"]] },
  { satz: "html", ziel: ["H22 zweiter Lauf aendert nichts","H22b fruehere Basis neben wandelbarem Eintrag: zweiter Lauf aendert nichts","H22b Kreatur im a-Raum neben wandelbarem Eintrag: zweiter Lauf aendert nichts","H22b nur nicht wandelbare Eintraege: zweiter Lauf aendert nichts","H22b data:-Adresse mit Komma: zweiter Lauf aendert nichts","H22b Komma ohne Leerraum: zweiter Lauf aendert nichts","H22b mehrzeilig: zweiter Lauf aendert nichts","H22b SRCSET gross: zweiter Lauf aendert nichts","H22b ohne Anfuehrung: zweiter Lauf aendert nichts","H22b einfache Anfuehrung: zweiter Lauf aendert nichts"], ersetze: [[HTML,"  if (satz?.wert && srcsetMitTor(satz.wert)) {\n","  if (satz?.wert) {\n"], [HTML,"    if (daten) tausch.push([daten.anfang, daten.ende, freiText])\n","    if (daten) tausch.push([daten.ende, daten.ende, \" \" + freiText])\n"]] },
  // Das fremde srcset bewachen der Vorfilter textKandidat und die Torpruefung, nur beide zusammen machen es rot.
  { satz: "html", ziel: ["H22 Zwei-Werte-Probe: fremdes srcset bleibt bytegleich"], ersetze: [[HTML,"  if (satz?.wert && srcsetMitTor(satz.wert)) {\n","  if (satz?.wert) {\n"], [HTML,"  if (!streamKey() || !textKandidat(text)) return { text, zahl: 0 }\n","  if (!streamKey()) return { text, zahl: 0 }\n"]] },
  { satz: "html", ziel: ["H22 Altseiten-Pruefung auf eigene Wandlerausgabe: gilt","H22 gemischt: Altseiten-Pruefung gilt","H22b fruehere Basis neben wandelbarem Eintrag: Altseiten-Pruefung gilt","H22b Kreatur im a-Raum neben wandelbarem Eintrag: Altseiten-Pruefung gilt","H22b nur nicht wandelbare Eintraege: Altseiten-Pruefung gilt","H22b data:-Adresse mit Komma: Altseiten-Pruefung gilt","H22b Komma ohne Leerraum: Altseiten-Pruefung gilt","H22b mehrzeilig: Altseiten-Pruefung gilt","H22b SRCSET gross: Altseiten-Pruefung gilt","H22b ohne Anfuehrung: Altseiten-Pruefung gilt","H22b einfache Anfuehrung: Altseiten-Pruefung gilt"], ersetze: [[HTML,"[...MEDIEN_PAARE.map(([, d]) => d), \"data-beneos-srcset\"]))","MEDIEN_PAARE.map(([, d]) => d)))"]] },
  { satz: "html", ziel: ["H22 fremde data-beneos-srcset: abgelehnt","H22 Deskriptor in der freien Form verschoben: abgelehnt","H22 Eintrag fehlt in der freien Form: abgelehnt","H22 Waechter: Maske ohne data-beneos-srcset: abgelehnt","H22 Waechter: srcset beneos:// ohne data-beneos-srcset: abgelehnt"], ersetze: [[HTML,"      if (!srcsetPasst(attr)) return false\n",""]] },
  { satz: "html", ziel: ["H22 Eintrag fehlt in der freien Form: abgelehnt"], ersetze: [[HTML,"  if (frei.length !== satz.length) return false\n",""]] },
  { satz: "html", ziel: ["H22 Deskriptor in der freien Form verschoben: abgelehnt"], ersetze: [[HTML,"f.rest === satz[i].rest && (","("]] },
  { satz: "html", ziel: ["H22 fremde data-beneos-srcset: abgelehnt"], ersetze: [[HTML,"    ? eigenerLink(satz[i].adresse, f.adresse)\n","    ? true\n"]] },
  { satz: "html", ziel: ["H22 gemischt: fremder Eintrag nur in der freien Form umgeleitet: abgelehnt"], ersetze: [[HTML,"    : f.adresse === satz[i].adresse && wandle(f.adresse) === f.adresse))","    : wandle(f.adresse) === f.adresse))"]] },
  // Ein umgeleitetes srcset faellt doppelt auf: im Zeichenvergleich und in der Gleichheit je Eintrag.
  { satz: "html", ziel: ["H22 gemischt: fremder Eintrag umgeleitet: abgelehnt"], ersetze: [[HTML,"    : f.adresse === satz[i].adresse && wandle(f.adresse) === f.adresse))","    : wandle(f.adresse) === f.adresse))"], [HTML,"return marke(ohneAttribute(stueck, [...MEDIEN_PAARE.map(([, d]) => d), \"data-beneos-srcset\"]))","return marke(ohneAttribute(stueck, [...MEDIEN_PAARE.map(([, d]) => d), \"data-beneos-srcset\", \"srcset\"]))"]] },
  { satz: "html", ziel: ["H22 Waechter: Maske ohne data-beneos-srcset: abgelehnt"], ersetze: [[HTML,"satz.every((t) => !istMaskiert(t.adresse) && !/^beneos:/i","satz.every((t) => !/^beneos:/i"]] },
  { satz: "html", ziel: ["H22 Waechter: srcset beneos:// ohne data-beneos-srcset: abgelehnt"], ersetze: [[HTML,"satz.every((t) => !istMaskiert(t.adresse) && !/^beneos:/i.test(t.adresse))","satz.every((t) => !istMaskiert(t.adresse))"]] },
  { satz: "bilder", ziel: ["srcset: bekommt die Adressen je Eintrag","srcset ohne Wert: bekommt die Adressen","srcset gemischt: fremder Eintrag bleibt","nur srcset: die Auswahl findet das source"], ersetze: [[BILDER,"    if (srcsetAnzeigen(el)) zahl++\n",""]] },
  { satz: "bilder", ziel: ["nur srcset: die Auswahl findet das source"], ersetze: [[BILDER,", source[data-beneos-srcset]\"","\""]] },
  { satz: "bilder", ziel: ["srcset: data-beneos-srcset bleibt schluesselfrei"], ersetze: [[BILDER,"  el.setAttribute(\"srcset\", mitSchluessel)\n","  el.setAttribute(\"srcset\", mitSchluessel)\n  el.setAttribute(\"data-beneos-srcset\", mitSchluessel)\n"]] },
  { satz: "bilder", ziel: ["srcset: zweiter Lauf aendert nichts"], ersetze: [[BILDER,"teile[i].adresse.slice(maske.length) : null","teile[i].adresse.slice(maske.length) : \"\""], [BILDER,"  if (mitSchluessel === jetzt) return false\n",""]] },
  { satz: "bilder", ziel: ["srcset getauscht: 0, bleibt"], ersetze: [[BILDER,"teile[i].adresse.slice(maske.length) : null","teile[i].adresse.slice(maske.length) : \"\""], [BILDER,"  if (teile.length !== frei.length) return false\n",""]] },
  { satz: "bilder", ziel: ["srcset mit file:-Eintrag: die Maske bleibt"], ersetze: [[BILDER,"      if (teile[i].adresse !== frei[i].adresse) return false\n",""]] },
  { satz: "bilder", ziel: ["srcset mit Anhang ?/#: Anhang geht an die Adresse"], ersetze: [[BILDER,": anhang))\n",": \"\"))\n"]] },
  { satz: "bilder", ziel: ["srcset mit fremdem Anhang: bleibt"], ersetze: [[BILDER,"    if (anhang === null || (anhang !== \"\" && !/^[?#]/.test(anhang))) return false\n","    if (anhang === null) return false\n"]] },
  { satz: "bilder", ziel: ["srcset ohne Wert: bekommt die Adressen","nur srcset: die Auswahl findet das source"], ersetze: [[BILDER,"|| srcsetTausch(roh, (a) => (ziele.has(a) ? maskiere(ziele.get(a)) : a))","|| roh"]] },
  { satz: "bilder", ziel: ["srcset: bekommt die Adressen je Eintrag"], ersetze: [[BILDER,"+ neu[i] + mitSchluessel.slice(teile[i].ende)","+ neu[i]"]] },
  // stre-T-148 Nachpruefung 19.11.2026: Toradresse an jeder Stelle des Werts, unquotierte Werte, Zerlegung.
  { satz: "html", ziel: ["H22b ohne Anfuehrung mit &: bleibt ohne Anfuehrung"], ersetze: [[HTML,"return kopf + wert.replace(/&/g, \"&amp;\")","return kopf + wert"]] },
  { satz: "html", ziel: ["H22b Komma ohne Leerraum zwischen zwei Toradressen: kein Schluessel","H22b Toradresse in der Deskriptorlage: kein Schluessel","H22b fremder Eintrag mit Toradresse als Deskriptor: kein Schluessel","H22b NBSP in der Adresse: kein Schluessel"], ersetze: [[HTML,"    const maske = satz.wert.replace(TOR_IM_TEXT, maskiere)\n","    const maske = srcsetTausch(satz.wert, maskiere)\n"]] },
  { satz: "html", ziel: ["H22b Toradresse in der Deskriptorlage: kein Schluessel","H22b fremder Eintrag mit Toradresse als Deskriptor: kein Schluessel"], ersetze: [[HTML,".replace(TOR_IM_TEXT, wandle)).replace(TOR_IM_TEXT, wandle)\n",".replace(TOR_IM_TEXT, wandle))\n"]] },
  { satz: "html", ziel: ["H22b Komma ohne Leerraum zwischen zwei Toradressen: kein Schluessel"], ersetze: [[HTML,"srcsetTausch(satz.wert, (a) => a.replace(TOR_IM_TEXT, wandle))","srcsetTausch(satz.wert, wandle)"]] },
  { satz: "html", ziel: ["H22b Komma direkt hinter der Adresse: freie Form trennt"], ersetze: [[HTML,"srcsetTausch(satz.wert, (a) => a.replace(TOR_IM_TEXT, wandle))","satz.wert"]] },
  { satz: "html", ziel: ["H22b img: Toradresse als Deskriptor: kein Schluessel","H22b fremder Eintrag mit Toradresse als Deskriptor: kein Schluessel"], ersetze: [[HTML,"  return (String(wert ?? \"\").match(TOR_IM_TEXT) ?? []).some((a) => wandle(a) !== a)","  return srcsetTeile(wert).map((t) => t.adresse).some((a) => wandle(a) !== a)"]] },
  { satz: "html", ziel: ["H22b Altseiten-Pruefung: verbliebener Schluessel in der Deskriptorlage: abgelehnt"], ersetze: [[HTML,"  if (attr.some((a) => (a.name === \"srcset\" || a.name === \"data-beneos-srcset\") && leck(a.wert))) return false\n",""]] },
  { satz: "html", ziel: ["H22b ohne Anfuehrung mit = im Wert: srcset bleibt ganz","H22b img ohne Anfuehrung mit = im srcset: Tag heil"], ersetze: [[HTML,"  return rest ? { ...a, wert: a.wert + entschluesseln(rest), ende: a.ende + rest.length } : a\n","  return a\n"]] },
  { satz: "html", ziel: ["H22b img ohne Anfuehrung mit = im srcset: Tag heil"], ersetze: [[HTML,"      weitere.push([anfang, g.ende, \"\"])","      weitere.push([anfang, a.ende, \"\"])"]] },
  { satz: "html", ziel: ["H22b ohne Anfuehrung mit = im Wert: srcset bleibt ganz"], ersetze: [[HTML,".map((a) => ganzerWert(tag, a))",""]] },
  { satz: "html", ziel: ["H22b zweites data-beneos-srcset mit Toradresse: kein Schluessel"], ersetze: [[HTML,"  for (const a of weitereDaten) {\n","  for (const a of []) {\n"]] },
  { satz: "html", ziel: ["H22b srcsetTeile: Komma in Klammern trennt nicht"], ersetze: [[HTML,"        if (s[k] === \"(\") klammer = true\n","        if (false) klammer = true\n"]] },
  { satz: "html", ziel: ["H22b srcsetTeile: NBSP trennt nicht"], ersetze: [[HTML,"const SRCSET_LEER = /[\\t\\n\\f\\r ]/","const SRCSET_LEER = /\\s/"]] },
  // stre-T-153: der Vorfilter kennt die Zone, ein Bild unter frueherer Basis wird die Maske.
  { satz: "html", ziel: ["H23 img src: kein Schluessel","H23 img data-src: kein Schluessel","H23 a href: kein Schluessel","H23 Fliesstext: kein Schluessel","H23 source srcset: kein Schluessel","H23 img srcset: kein Schluessel","H23 img src: die Maske, kein data-beneos-src","H23 a href: die Maske","H23 preUpdate: kein Schluessel","H23 preCreate: kein Schluessel","H23 Zwei-Werte-Probe: fruehere Basis aendert sich","H23 frueher Leerraum img src: kein Schluessel","H23 frueher Leerraum a href: kein Schluessel","H23 frueher &#46; a href: kein Schluessel"], ersetze: [[HTML,"zoneInFassung(text, host) || (text.includes(\"&\") && zoneInFassung(entschluesseln(text), host))","false"]] },
  { satz: "html", ziel: ["H23 Fliesstext, Host prozentkodiert: kein Schluessel","H23 Fliesstext, Host in Vollbreite: kein Schluessel"], ersetze: [[HTML,"const vielleichtZone = (s) => ZONE_WOERTLICH.test(s) || HOST_KODIERT.test(s)","const vielleichtZone = (s) => ZONE_WOERTLICH.test(s)"]] },
  { satz: "html", ziel: ["H23 Fliesstext, Host gross: kein Schluessel"], ersetze: [[HTML,"const ZONE_WOERTLICH = new RegExp(GATE_ZONE.replace(/\\./g, \"\\\\.\"), \"i\")","const ZONE_WOERTLICH = new RegExp(GATE_ZONE.replace(/\\./g, \"\\\\.\"))"]] },
  { satz: "html", ziel: ["H23 a href: kein Schluessel","H23 Fliesstext: kein Schluessel","H23 source srcset: kein Schluessel","H23 a href: die Maske","H23 Zwei-Werte-Probe: fruehere Basis aendert sich","H23 frueher Leerraum a href: kein Schluessel","H23 frueher &#46; a href: kein Schluessel"], ersetze: [[HTML,"  return typeof text === \"string\" && zoneImText(text)\n","  return typeof text === \"string\" && !!streamHost() && text.toLowerCase().includes(streamHost())\n"]] },
  { satz: "html", ziel: ["H23 img src: kein Schluessel","H23 img Fragment: kein Schluessel","H23 img data-beneos-src: kein Schluessel","H23 img src: die Maske, kein data-beneos-src","H23 img Fragment: die Maske, kein data-beneos-src","H23 img data-beneos-src: faellt weg, src bleibt","H23 frueher Leerraum img src: kein Schluessel","H23 frueher Leerraum Fragment: kein Schluessel","H23 frueher Leerraum data-beneos-src: kein Schluessel"], ersetze: [[HTML,"      if (!frei) weitere.push(...bildMaske(tag, src, fragment, daten))\n",""]] },
  { satz: "html", ziel: ["H23 img data-beneos-src: kein Schluessel","H23 img data-beneos-src: faellt weg, src bleibt"], ersetze: [[HTML,"    tausch.push([anfang, daten.ende, \"\"])\n",""]] },
  // Ohne das Fragment maskiert der Treffer im src den Schluessel trotzdem, nur der Platzhalter bliebe stehen.
  { satz: "html", ziel: ["H23 img Fragment: die Maske, kein data-beneos-src"], ersetze: [[HTML,"  const adresse = fragment ?? src?.wert\n","  const adresse = src?.wert\n"]] },
  { satz: "html", ziel: ["H23 img data-src: kein Schluessel"], ersetze: [[HTML,"    const f = wandle(a.wert)\n","    const f = schluesselfreiAdresse(a.wert)\n"]] },
  { satz: "html", ziel: ["H23 Altseiten-Pruefung: Schluessel im img src bleibt: abgelehnt","H23 Altseiten-Pruefung: Schluessel im Fragment bleibt: abgelehnt"], ersetze: [[HTML,"    if (mitSchluessel(neuSrc) || mitSchluessel(daten)) return false\n",""]] },
  // Kalt-Review 19.11.2026, W4: ohne freie Form ist src an das alte src oder seine Maske gebunden.
  { satz: "html", ziel: ["H23 Altseiten-Pruefung: anderes Ziel ohne freie Form: abgelehnt","H23 Altseiten-Pruefung: Maske eines anderen Ziels: abgelehnt"], ersetze: [[HTML,"      if (neuSrc !== altSrc && neuSrc !== maskeVon(altSrc)) return false\n",""]] },
  { satz: "html", ziel: ["H23 Altseiten-Pruefung: Fragment wird Maske: gilt","H23 img Fragment: Altseiten-Pruefung gilt"], ersetze: [[HTML,"  const w = wert.startsWith(`${PLATZHALTER_BILD}#`) ? wert.slice(PLATZHALTER_BILD.length + 1) : wert\n","  const w = wert\n"]] },
  // Kalt-Review 19.11.2026, W1: der heutige Host bleibt ein eigener Weg durch den Vorfilter.
  { satz: "html", ziel: ["H23 heute Userinfo img: kein Schluessel","H23 heute Userinfo Text: kein Schluessel","H23 heute Backslash img: kein Schluessel"], ersetze: [[HTML,"(ZONE_WOERTLICH.test(text) && hostImText(text, host)) || ",""]] },
  { satz: "html", ziel: ["H23 heute &#47; img: kein Schluessel"], ersetze: [[HTML,"(ZONE_WOERTLICH.test(text) && hostImText(text, host)) || ",""],[HTML,"(text.includes(\"&\") && zoneInFassung(entschluesseln(text), host))","false"]] },
  { satz: "html", ziel: ["H23 frueher &#46; a href: kein Schluessel"], ersetze: [[HTML,"(text.includes(\"&\") && zoneInFassung(entschluesseln(text), host))","false"]] },
  { satz: "html", ziel: ["H23 heute Tab im Host img: kein Schluessel"], ersetze: [[HTML,"  if (!ADRESSE_ZERRISSEN.test(text)) return false\n","  return false\n"]] },
  // W2: maskiere ist verankert, fuehrender Leerraum.
  { satz: "html", ziel: ["H23 frueher Leerraum img src: kein Schluessel","H23 frueher Leerraum Fragment: kein Schluessel"], ersetze: [[HTML,"attributText(\"src\", adresse.replace(TOR_IM_TEXT, maskiere), ","attributText(\"src\", maskiere(adresse), "]] },
  { satz: "html", ziel: ["H23 frueher Leerraum data-beneos-src: kein Schluessel"], ersetze: [[HTML,"  if (mitSchluessel(daten?.wert)) {\n","  if (daten?.wert && maskiere(daten.wert) !== daten.wert) {\n"]] },
  { satz: "html", ziel: ["H23 frueher Leerraum a href: kein Schluessel"], ersetze: [[HTML,"    const maske = href.wert.replace(TOR_IM_TEXT, maskiere)\n","    const maske = maskiere(href.wert)\n"]] },
  { satz: "html", ziel: ["H23 Vorfilter-Gedaechtnis: derselbe Text unter heutigem Host wird frei"], ersetze: [[HTML,"letzteFrage.text === text && letzteFrage.host === host","letzteFrage.text === text"]] },
  // stre-T-154: ohne Anfuehrung endet der Wert am `=`, die Einfuegung kaeme mitten hinein.
  { satz: "html", ziel: ["H24 a href ohne Anfuehrung mit =: href bleibt ganz","H24 a href ohne Anfuehrung mit =: wie mit Anfuehrung","H24 video src ohne Anfuehrung mit =: src bleibt ganz","H24 video src ohne Anfuehrung mit =: wie mit Anfuehrung"], ersetze: [[HTML,"  const href = ganzerWert(tag, attr.find((a) => a.name === haupt))\n","  const href = attr.find((a) => a.name === haupt)\n"]] },
  { satz: "html", ziel: ["H24 video src ohne Anfuehrung mit =: kein Schluessel","H24 img src ohne Anfuehrung mit =: kein Schluessel"], ersetze: [[HTML,"  const ja = (ZONE_WOERTLICH.test(text) && hostImText(text, host)) || ","  const ja = false && "]] },
  // Den Link wandelt eine zweite Stufe auch ohne Vorfilter; rot wird er erst ohne Maske in linkTag.
  { satz: "html", ziel: ["H24 a href ohne Anfuehrung mit =: kein Schluessel"], ersetze: [[HTML,"    const maske = href.wert.replace(TOR_IM_TEXT, maskiere)\n","    const maske = href.wert\n"]] },
  { satz: "html", ziel: ["H24 img src ohne Anfuehrung mit =: wie mit Anfuehrung"], ersetze: [[HTML,"  const src = ganzerWert(tag, attr.find((a) => a.name === \"src\"))\n","  const src = attr.find((a) => a.name === \"src\")\n"]] },
  // Zwei-Werte-Probe: der Vorfilter laesst alles durch und der Wandler maskiert ohne Blick auf die Zone.
  { satz: "html", ziel: ["H23 Zwei-Werte-Probe: fremder Host mit Zone im Pfad bleibt bytegleich","H23 Zwei-Werte-Probe: fremder Host, Zone als Endung ohne Punkt bleibt bytegleich"], ersetze: [[HTML,".some((a) => vielleichtZone(a) && unterZone(a))\n",".length > 0\n"],[HTML,"    const neu = wandle(adresse)\n    if (neu !== adresse) zaehler.n++","    const neu = adresse.replace(/(\\/[a-z]\\/)[^/]+\\//, \"$1-/\")\n    if (neu !== adresse) zaehler.n++"]] },
  // stre-T-015, TC-304: drei Textsabotagen aus dem Wiki, die hier noch fehlten. Die
  // fuenf Binaersabotagen (Datei fehlt, card quadratisch, kein Alpha, 200 Bytes,
  // VP8L ohne Alpha) kann der Laeufer nicht bauen, er ersetzt nur Text. ERSATZ_PFAD
  // steht schon oben. "Erzeuger fehlt" geht nicht als Loeschung, darum FORMEN_ALT.
  { satz: "ersatzbild", ziel: ["denied journal: Inhaltstyp image/webp","denied journal: es kommen die Bytes von beneos_stream_denied_journal.webp","offline journal: Inhaltstyp image/webp","offline journal: es kommen die Bytes von beneos_stream_offline_journal.webp","[Dokument] die Formentabelle des Erzeugers nennt fuer journal die gelieferten Masse"], ersetze: [[FETCH, "  if (/-journal\\.(webp|png|jpe?g)$/.test(pfad)) return \"journal\"", "  if (/-journal\\.(webp|png|jpe?g)$/.test(pfad)) return \"banner\""]] },
  { satz: "ersatzbild", ziel: ["offline journal: Kopfzeile x-beneos-offline","offline card: Kopfzeile x-beneos-offline","offline token: Kopfzeile x-beneos-offline"], ersetze: [[FETCH, "    [ursache === \"offline\" ? \"x-beneos-offline\" : \"x-beneos-denied\"]: \"1\",", "    ...(ursache === \"offline\" ? {} : { \"x-beneos-denied\": \"1\" }),"]] },
  { satz: "ersatzbild", ziel: ["[Dokument] die Formentabelle kennt genau drei Formen","[Dokument] die Formentabelle des Erzeugers nennt fuer journal die gelieferten Masse","[Dokument] die Formentabelle des Erzeugers nennt fuer card die gelieferten Masse","[Dokument] die Formentabelle des Erzeugers nennt fuer token die gelieferten Masse"], ersetze: [[GEN, "FORMEN = {", "FORMEN_ALT = {"]] },
  // stre-T-760: SVG-Ersatz bei Abweisung, Netzfehler und offline.
  { satz: "ersatzbild", ziel: ["T-760 Abweisung .svg: der Rumpf ist ein gueltiges SVG nach der Regel von PIXI","T-760 Abweisung .svg: Inhaltstyp image/svg+xml","T-760 Abweisung .svg: Kopfzeilen der Ursache","T-760 Netzfehler .svg: nichts geworfen, der Rumpf ist ein gueltiges SVG","T-760 Netzfehler .svg: Kopfzeilen der Ursache","T-760 offline .svg: SVG-Ersatz ohne Frage ans Tor, zum Verwerfen gemerkt"], ersetze: [[FETCH, "  return /\\.(webp|png|jpe?g|svg)(\\?|$)/i.test(String(url))", "  return /\\.(webp|png|jpe?g)(\\?|$)/i.test(String(url))"]] }, // svg wieder aus istBild
  { satz: "ersatzbild", ziel: ["T-760 Abweisung .svg: der Rumpf ist ein gueltiges SVG nach der Regel von PIXI","T-760 Abweisung .svg: Inhaltstyp image/svg+xml","T-760 Netzfehler .svg: nichts geworfen, der Rumpf ist ein gueltiges SVG","T-760 offline .svg: SVG-Ersatz ohne Frage ans Tor, zum Verwerfen gemerkt"], ersetze: [[FETCH, "  if (istSvg(url) && !fuerOberflaeche(init)) {\n    return new Response(ERSATZ_SVG", "  if (false) {\n    return new Response(ERSATZ_SVG"]] }, // SVG-Zweig in ersatzAntwort aus, .svg bekommt WebP
  { satz: "ersatzbild", ziel: ["T-760 Abweisung .svg: Kopfzeilen der Ursache","T-760 Netzfehler .svg: Kopfzeilen der Ursache","T-760 offline .svg: SVG-Ersatz ohne Frage ans Tor, zum Verwerfen gemerkt"], ersetze: [[FETCH, "headers: { ...kopf, \"Content-Type\": \"image/svg+xml\" }", "headers: { \"Content-Type\": \"image/svg+xml\" }"]] }, // SVG-Ersatz ohne Kopfzeilen der Ursache
  { satz: "ersatzbild", ziel: ["T-760 Abweisung .webp: weiter das WebP-Ersatzbild"], ersetze: [[FETCH, "  return /\\.svg(\\?|$)/i.test(String(url))", "  return true"]] }, // SVG-Zweig fuer jede Adresse
  { satz: "ersatzbild", ziel: ["T-760 nie im Vorrat: abgewiesene und vom Netzfehler ersetzte .svg liegen nicht darin"], ersetze: [[FETCH, "        if (istBild(url)) {\n          beenden(0)", "        if (istBild(url) && !istSvg(url)) {\n          beenden(0)"], [FETCH, "    if (response.headers.get(\"x-beneos-denied\")) return grund(\"abgewiesen\")\n", "\n"], [FETCH, "      if (response.ok && !response.headers.get(\"x-beneos-denied\") && store) {", "      if (response.ok && store) {"]] }, // abgewiesene .svg laeuft ohne alle drei Riegel in den Vorrat
  { satz: "ersatzbild", ziel: ["T-760 Gegenprobe Vorrat: eine berechtigte .svg liegt darin"], ersetze: [[FETCH, "    if (isControl(url)) return grund(\"steuerdatei\")\n", "    return grund(\"steuerdatei\")\n"]] }, // Vorrat nimmt nichts, Gegenprobe
  { satz: "ersatzbild", ziel: ["T-760 berechtigt .svg: das SVG des Tores unveraendert, kein Ersatz"], ersetze: [[FETCH, "      } else if (response.headers.get(\"x-beneos-denied\")) {", "      } else if (response.headers.get(\"x-beneos-denied\") || String(url).endsWith(\".svg\")) {"]] }, // berechtigte .svg wird wie eine Abweisung behandelt
  // stre-T-760, Kalt-Review: gueltiges SVG nach PIXI, Oberflaeche bekommt WebP.
  { satz: "ersatzbild", ziel: ["T-760 Abweisung .svg: der Rumpf ist ein gueltiges SVG nach der Regel von PIXI","T-760 Netzfehler .svg: nichts geworfen, der Rumpf ist ein gueltiges SVG","T-760 offline .svg: SVG-Ersatz ohne Frage ans Tor, zum Verwerfen gemerkt"], ersetze: [[FETCH, "const ERSATZ_SVG = '<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"1\" height=\"1\"/>'", "const ERSATZ_SVG = '<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"1\" height=\"1\">'"]] }, // ERSATZ_SVG nicht geschlossen
  { satz: "ersatzbild", ziel: ["T-760 Abweisung .svg: der Rumpf ist ein gueltiges SVG nach der Regel von PIXI","T-760 Netzfehler .svg: nichts geworfen, der Rumpf ist ein gueltiges SVG","T-760 offline .svg: SVG-Ersatz ohne Frage ans Tor, zum Verwerfen gemerkt"], ersetze: [[FETCH, "const ERSATZ_SVG = '<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"1\" height=\"1\"/>'", "const ERSATZ_SVG = '<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"0\" height=\"1\"/>'"]] }, // ERSATZ_SVG ohne Groesse
  { satz: "ersatzbild", ziel: ["T-760 Oberflaeche .svg abgewiesen: das WebP-Ersatzbild, weil stream-bilder kein SVG durchlaesst","T-760 Oberflaeche .svg offline: das WebP-Ersatzbild"], ersetze: [[FETCH, "  if (istSvg(url) && !fuerOberflaeche(init)) {", "  if (istSvg(url)) {"]] }, // Oberflaeche bekommt das SVG
  { satz: "ersatzbild", ziel: ["T-760 Oberflaeche .svg offline: das WebP-Ersatzbild"], ersetze: [[FETCH, "      if (!measuring && isOffline()) return offlineAntwort(url, init)", "      if (!measuring && isOffline()) return offlineAntwort(url)"]] }, // offline ohne init
  // stre-T-015, TC-313: der Schalterruf an der Rufstelle, nicht an der Definition
  // wie der Eintrag weiter oben, und der gedoppelte Ruf, den nur die Strukturprobe sieht.
  { satz: "beute", ziel: ["Streamen aus: vorne der oertliche Pfad","Streamen aus: hinten der oertliche Pfad","Streamen aus: alle drei Bilder werden hochgeladen","Streamen aus: das Tor wird nicht gefragt"], ersetze: [[CLOUD, "      const beuteStreamt = _beneosBeuteStreamt()", "      const beuteStreamt = true"]] },
  { satz: "beute", ziel: ["[Struktur] der Beuteschalter steht genau zweimal im Code, Definition und eine Rufstelle"], ersetze: [[CLOUD, "      const beuteStreamt = _beneosBeuteStreamt()", "      const beuteStreamt = _beneosBeuteStreamt() && _beneosBeuteStreamt()"]] },
  // stre-T-015, TC-271: der Nachzugsriegel (riegelEntscheid, nachzugRiegelNehmen,
  // nachzugRiegelLoesen). Jede Sabotage am 18.11.2026 im Speicher gemessen; R6 (4 rot)
  // und R7 (1 rot) passen zu den zwei Wiki-Sabotagen, belegen laesst sich das nicht.
  { satz: "riegel", ziel: ["leer heisst frei", "null heisst frei", "freie Welt gibt eine Marke", "genau eine Schreibung", "die Marke traegt die eigene Nutzerkennung", "die fremde Marke bleibt stehen", "ohne Einstellungen wird ohne Riegel gelaufen"], ersetze: [[SETTINGS, "  if (!steht) return \"frei\"", "  if (!steht) return \"besetzt\""]] }, // R1
  { satz: "riegel", ziel: ["null heisst frei"], ersetze: [[SETTINGS, "  const steht = String(stehendeMarke || \"\")", "  const steht = String(stehendeMarke)"]] }, // R2
  { satz: "riegel", ziel: ["frische fremde Marke heisst besetzt", "eine Sekunde vor der Frist noch besetzt", "frische fremde Marke sagt ab", "und es wird NICHT geschrieben", "die fremde Marke steht unberuehrt"], ersetze: [[SETTINGS, "  return alter < RIEGEL_FRIST_MS ? \"besetzt\" : \"abgelaufen\"", "  return alter < RIEGEL_FRIST_MS ? \"abgelaufen\" : \"abgelaufen\""]] }, // R3
  { satz: "riegel", ziel: ["eine Sekunde vor der Frist noch besetzt"], ersetze: [[SETTINGS, "  return alter < RIEGEL_FRIST_MS ? \"besetzt\" : \"abgelaufen\"", "  return alter < RIEGEL_FRIST_MS - 2000 ? \"besetzt\" : \"abgelaufen\""]] }, // R4
  { satz: "riegel", ziel: ["eine Sekunde nach der Frist abgelaufen"], ersetze: [[SETTINGS, "  return alter < RIEGEL_FRIST_MS ? \"besetzt\" : \"abgelaufen\"", "  return alter < RIEGEL_FRIST_MS + 2000 ? \"besetzt\" : \"abgelaufen\""]] }, // R5
  { satz: "riegel", ziel: ["Marke ohne Zeitteil gilt als abgelaufen", "Marke mit Text statt Zeit gilt als abgelaufen", "Marke mit Zeit null gilt als abgelaufen", "Marke mit negativer Zeit gilt als abgelaufen"], ersetze: [[SETTINGS, "  if (!Number.isFinite(zeit) || zeit <= 0) return \"abgelaufen\"", "  if (!Number.isFinite(zeit) || zeit <= 0) return \"besetzt\""]] }, // R6
  { satz: "riegel", ziel: ["Marke aus der Zukunft gilt als abgelaufen, nicht als besetzt"], ersetze: [[SETTINGS, "  if (alter < 0) return \"abgelaufen\"", "  if (alter < 0) return \"besetzt\""]] }, // R7
  { satz: "riegel", ziel: ["freie Welt gibt eine Marke", "genau eine Schreibung", "die Marke traegt die eigene Nutzerkennung", "abgelaufene fremde Marke wird uebernommen", "und die eigene steht danach", "die fremde Marke bleibt stehen", "ohne Einstellungen wird ohne Riegel gelaufen"], ersetze: [[SETTINGS, "    await game.settings.set(MODULE_ID, SETTING.nachzugRiegel, marke)", "    void 0"]] }, // R8
  { satz: "riegel", ziel: ["freie Welt gibt eine Marke", "die Marke steht in der Einstellung", "die Marke traegt die eigene Nutzerkennung", "nach dem Loesen steht nichts mehr", "abgelaufene fremde Marke wird uebernommen", "und die eigene steht danach"], ersetze: [[SETTINGS, "    await game.settings.set(MODULE_ID, SETTING.nachzugRiegel, marke)", "    await game.settings.set(MODULE_ID, SETTING.nachzugRiegel, marke + \"x\")"]] }, // R9
  { satz: "riegel", ziel: ["verlorenes Rennen sagt ab"], ersetze: [[SETTINGS, "    if (String(read(SETTING.nachzugRiegel, \"\") || \"\") !== marke) {", "    if (false) {"]] }, // R10
  { satz: "riegel", ziel: ["die Marke traegt die eigene Nutzerkennung"], ersetze: [[SETTINGS, "${game.userId || \"?\"}", "?"]] }, // R11
  { satz: "riegel", ziel: ["ohne Einstellungen wird ohne Riegel gelaufen", "und das Loesen tut dann nichts"], ersetze: [[SETTINGS, "    return \"ohne-riegel\"", "    return undefined"]] }, // R12
  { satz: "riegel", ziel: ["fremde Marke wird beim Loesen nicht angefasst"], ersetze: [[SETTINGS, "    if (String(read(SETTING.nachzugRiegel, \"\") || \"\") !== marke) return", "    if (false) return"]] }, // R13
  { satz: "riegel", ziel: ["nach dem Loesen steht nichts mehr"], ersetze: [[SETTINGS, "    await game.settings.set(MODULE_ID, SETTING.nachzugRiegel, \"\")", "    await game.settings.set(MODULE_ID, SETTING.nachzugRiegel, marke)"]] }, // R14
  { satz: "riegel", ziel: ["frische fremde Marke sagt ab", "und es wird NICHT geschrieben", "die fremde Marke steht unberuehrt"], ersetze: [[SETTINGS, "    if (entscheid === \"besetzt\") {", "    if (entscheid === \"nie\") {"]] }, // R15
  // stre-T-015, TC-274: die Offline-Sperre (offlineGesperrt) und ihre Eingaben in
  // SETTINGS. P1 (12 rot) und P2 (1 rot) sind die zwei Sabotagen aus dem Wiki.
  { satz: "sperre", ziel: ["ein oertlich installierter Pfad bleibt frei", "ein leerer Text sperrt nicht", "null sperrt nicht", "undefined sperrt nicht", "eine Zahl sperrt nicht", "ein fremder Host bleibt frei", "ein Foundry-eigener Pfad bleibt frei", "Schalter aus: Toradresse bleibt frei", "Schalter an, aber kein Schluessel: Toradresse bleibt frei", "Adresse des Vorgabetors ist NICHT gesperrt, diese Welt kennt es nicht", "Schalter nicht lesbar: nichts gesperrt", "Basis nicht lesbar: ein oertlicher Pfad bleibt frei"], ersetze: [[ONLINE, "export function offlineGesperrt(src) {", "export function offlineGesperrt(src) {\n  return isOffline()"]] }, // P1
  { satz: "sperre", ziel: ["eine Toradresse ist nicht gesperrt"], ersetze: [[ONLINE, "  if (!streamEnabled() || !isOffline()) return false", "  if (!streamEnabled()) return false"]] }, // P2
  { satz: "sperre", ziel: ["Schalter aus: Toradresse bleibt frei", "Schalter an, aber kein Schluessel: Toradresse bleibt frei", "Schalter nicht lesbar: nichts gesperrt"], ersetze: [[ONLINE, "  if (!streamEnabled() || !isOffline()) return false", "  if (!isOffline()) return false"]] }, // P3
  { satz: "sperre", ziel: ["eine Toradresse ist nicht gesperrt", "ein oertlicher Pfad ist nicht gesperrt", "ein oertlich installierter Pfad bleibt frei", "ein leerer Text sperrt nicht", "null sperrt nicht", "undefined sperrt nicht", "eine Zahl sperrt nicht", "ein fremder Host bleibt frei", "ein Foundry-eigener Pfad bleibt frei", "Adresse des Vorgabetors ist NICHT gesperrt, diese Welt kennt es nicht", "Basis nicht lesbar: ein oertlicher Pfad bleibt frei"], ersetze: [[ONLINE, "  if (!streamEnabled() || !isOffline()) return false", "  if (!streamEnabled()) return false\n  return true"]] }, // P4
  { satz: "sperre", ziel: ["der Anfangszustand ist nicht offline", "eine Toradresse ist nicht gesperrt"], ersetze: [[ONLINE, "let state = STATE.unbekannt", "let state = STATE.offline"]] }, // P5
  { satz: "sperre", ziel: ["der Zustand ist jetzt offline", "eine Toradresse ist GESPERRT", "Schluessel zurueck: wieder gesperrt", "Adresse des Pruefstandstors ist gesperrt", "Basis nicht lesbar: das Vorgabetor gilt und sperrt"], ersetze: [[ONLINE, "    setState(STATE.offline, \"the browser reports no network\")", "    setState(STATE.degraded, \"the browser reports no network\")"]] }, // P6
  { satz: "sperre", ziel: ["ein oertlich installierter Pfad bleibt frei", "ein fremder Host bleibt frei", "ein Foundry-eigener Pfad bleibt frei", "Adresse des Vorgabetors ist NICHT gesperrt, diese Welt kennt es nicht", "Basis nicht lesbar: ein oertlicher Pfad bleibt frei"], ersetze: [[ONLINE, "  return String(leinwandAdresse(src) || \"\").includes(tor)", "  return String(leinwandAdresse(src) || \"\").includes(\"/\")"]] }, // P7
  { satz: "sperre", ziel: ["Schalter an, aber kein Schluessel: Toradresse bleibt frei"], ersetze: [[SETTINGS, "  return Boolean(read(SETTING.mode, false)) && Boolean(read(SETTING.key, \"\"))", "  return Boolean(read(SETTING.mode, false))"]] }, // Q1
  { satz: "sperre", ziel: ["Schalter nicht lesbar: nichts gesperrt"], ersetze: [[SETTINGS, "  return Boolean(read(SETTING.mode, false)) && Boolean(read(SETTING.key, \"\"))", "  return Boolean(read(SETTING.mode, true)) && Boolean(read(SETTING.key, \"\"))"]] }, // Q2
  { satz: "sperre", ziel: ["Adresse des Pruefstandstors ist gesperrt", "Adresse des Vorgabetors ist NICHT gesperrt, diese Welt kennt es nicht"], ersetze: [[SETTINGS, "  if (sauber) return sauber", "  if (sauber) return DEFAULT_BASE"]] }, // Q3
  { satz: "sperre", ziel: ["Basis nicht lesbar: das Vorgabetor gilt und sperrt"], ersetze: [[SETTINGS, "read(SETTING.base, DEFAULT_BASE)", "read(SETTING.base, \"https://pruefstand.beneos.stream\")"]] }, // Q4
  // stre-T-015, TC-301: die schluesselfreie Form beneos:// (platzhalterAdresse,
  // zerlegeAdresse, istPlatzhalter). T1 traegt die neue Probe Raum "extra" nicht als
  // Ziel, ihr Name entsteht erst durch die Sabotage. H2 teilt Anker und Ersatz mit
  // einem maske-Eintrag und steht hier fuer den eigenen Satz.
  { satz: "platzhalter", ziel: ["vier Raeume, und ich habe fuer jeden eine Probe", "die Buchstaben der Tabelle sind die vier erwarteten"], ersetze: [[SETTINGS, "  geteilt: \"s\",", "  geteilt: \"s\",\n  extra: \"x\","]] }, // T1
  { satz: "platzhalter", ziel: ["\"kreatur\" beginnt mit dem Schema und dem Buchstaben", "\"kreatur\": die schluesselfreie Form ist zerlegbar", "und kommt dekodiert zurueck", "\"kreatur\": die Segmentliste nennt den Buchstaben zuerst"], ersetze: [[SETTINGS, "    return [\"c\", encodeURIComponent(release), clean]", "    return [\"k\", encodeURIComponent(release), clean]"]] }, // T2
  { satz: "platzhalter", ziel: ["\"beute\" beginnt mit dem Schema und dem Buchstaben", "\"beute\": die schluesselfreie Form ist zerlegbar", "\"beute\": die Segmentliste nennt den Buchstaben zuerst"], ersetze: [[SETTINGS, "    return [\"l\", encodeURIComponent(release), clean]", "    return [\"b\", encodeURIComponent(release), clean]"]] }, // T3
  { satz: "platzhalter", ziel: ["\"karte\" beginnt mit dem Schema und dem Buchstaben", "\"karte\": die schluesselfreie Form ist zerlegbar", "der Unterpfad steht ganz darin", "und er kommt beim Zerlegen zurueck", "\"karte\": die Segmentliste nennt den Buchstaben zuerst"], ersetze: [[SETTINGS, "  return [\"a\", encodeURIComponent(release), encodeURIComponent(variant), clean]", "  return [\"k\", encodeURIComponent(release), encodeURIComponent(variant), clean]"]] }, // T4
  { satz: "platzhalter", ziel: ["\"geteilt\" beginnt mit dem Schema und dem Buchstaben", "\"geteilt\": die schluesselfreie Form ist zerlegbar", "\"geteilt\": die Segmentliste nennt den Buchstaben zuerst"], ersetze: [[SETTINGS, "    return [\"s\", traeger.release,", "    return [\"g\", traeger.release,"]] }, // T5
  { satz: "platzhalter", ziel: ["\"karte\": die schluesselfreie Form ist zerlegbar"], ersetze: [[SETTINGS, "teile[0] === \"a\" && teile.length >= 5", "teile[0] === \"a\" && teile.length >= 6"]] }, // T6
  { satz: "platzhalter", ziel: ["\"kreatur\": die schluesselfreie Form ist zerlegbar", "der kleine Buchstabe dagegen schon", "und kommt dekodiert zurueck"], ersetze: [[SETTINGS, "teile[0] === \"c\" && teile.length >= 4", "teile[0] === \"c\" && teile.length >= 5"]] }, // T7
  { satz: "platzhalter", ziel: ["\"beute\": die schluesselfreie Form ist zerlegbar"], ersetze: [[SETTINGS, "teile[0] === \"l\" && teile.length >= 4", "teile[0] === \"l\" && teile.length >= 5"]] }, // T8
  { satz: "platzhalter", ziel: ["\"geteilt\": die schluesselfreie Form ist zerlegbar", "sieben Stuecke mit echter Pruefsumme gehen durch", "ein achtes Stueck nicht", "und dasselbe in der Toradressform, lang"], ersetze: [[SETTINGS, "teile.length === 7", "teile.length === 8"]] }, // T9
  { satz: "platzhalter", ziel: ["ein achtes Stueck nicht"], ersetze: [[SETTINGS, "teile.length === 7", "teile.length >= 7"]] }, // T10
  { satz: "platzhalter", ziel: ["\"karte\": und sie nennt denselben Raum"], ersetze: [[SETTINGS, "        raum: \"karte\",", "        raum: \"map\","]] }, // T11
  { satz: "platzhalter", ziel: ["\"kreatur\": und sie nennt denselben Raum", "der kleine Buchstabe dagegen schon"], ersetze: [[SETTINGS, "        raum: \"kreatur\",", "        raum: \"creature\","]] }, // T12
  { satz: "platzhalter", ziel: ["\"beute\": und sie nennt denselben Raum"], ersetze: [[SETTINGS, "        raum: \"beute\",", "        raum: \"loot\","]] }, // T13
  { satz: "platzhalter", ziel: ["\"geteilt\": und sie nennt denselben Raum"], ersetze: [[SETTINGS, "        raum: \"geteilt\",", "        raum: \"shared\","]] }, // T14
  { satz: "platzhalter", ziel: ["\"karte\": der Umlauf ergibt zeichengleich dieselbe Toradresse"], ersetze: [[SETTINGS, "        variant: decodeURIComponent(teile[3]),", "        variant: \"\",", 2, 1]] }, // U1
  { satz: "platzhalter", ziel: ["\"kreatur\": der Umlauf ergibt zeichengleich dieselbe Toradresse", "und kommt dekodiert zurueck"], ersetze: [[SETTINGS, "        pfad: teile.slice(3).map(decodeURIComponent).join(\"/\"),", "        pfad: teile.slice(3).map(decodeURIComponent).join(\"/\").toUpperCase(),", 2, 1]] }, // U2
  { satz: "platzhalter", ziel: ["\"beute\": der Umlauf ergibt zeichengleich dieselbe Toradresse"], ersetze: [[SETTINGS, "        pfad: teile.slice(3).map(decodeURIComponent).join(\"/\"),", "        pfad: teile.slice(3).map(decodeURIComponent).join(\"/\").toUpperCase(),", 2, 2]] }, // U3
  { satz: "platzhalter", ziel: ["\"geteilt\": der Umlauf ergibt zeichengleich dieselbe Toradresse"], ersetze: [[SETTINGS, "        pfad: decodeURIComponent(teile[6]),", "        pfad: decodeURIComponent(teile[6]) + \"x\","]] }, // U4
  { satz: "platzhalter", ziel: ["\"karte\": kein Streamschluessel darin", "\"kreatur\": kein Streamschluessel darin", "\"beute\": kein Streamschluessel darin", "\"geteilt\": kein Streamschluessel darin", "\"karte\": der Umlauf ergibt zeichengleich dieselbe Toradresse", "\"kreatur\": der Umlauf ergibt zeichengleich dieselbe Toradresse", "\"beute\": der Umlauf ergibt zeichengleich dieselbe Toradresse", "\"geteilt\": der Umlauf ergibt zeichengleich dieselbe Toradresse", "\"karte\": und die schluesselfreie Form ist genau diese Liste", "\"kreatur\": und die schluesselfreie Form ist genau diese Liste", "\"beute\": und die schluesselfreie Form ist genau diese Liste", "\"geteilt\": und die schluesselfreie Form ist genau diese Liste", "der Unterpfad steht ganz darin", "und er kommt beim Zerlegen zurueck", "und kommt dekodiert zurueck"], ersetze: [[SETTINGS, "  return `${PLATZHALTER_SCHEMA}//${teile.join(\"/\")}`", "  return `${PLATZHALTER_SCHEMA}//${teile.join(\"/\")}#${streamKey()}`"]] }, // C1
  { satz: "platzhalter", ziel: ["\"karte\": und auch kein Tor-Host", "\"kreatur\": und auch kein Tor-Host", "\"beute\": und auch kein Tor-Host", "\"geteilt\": und auch kein Tor-Host", "\"karte\": und die schluesselfreie Form ist genau diese Liste", "\"kreatur\": und die schluesselfreie Form ist genau diese Liste", "\"beute\": und die schluesselfreie Form ist genau diese Liste", "\"geteilt\": und die schluesselfreie Form ist genau diese Liste", "\"geteilt\": die schluesselfreie Form ist zerlegbar", "der Unterpfad steht ganz darin", "und er kommt beim Zerlegen zurueck", "und kommt dekodiert zurueck"], ersetze: [[SETTINGS, "  return `${PLATZHALTER_SCHEMA}//${teile.join(\"/\")}`", "  return `${PLATZHALTER_SCHEMA}//${teile.join(\"/\")}#${streamBase()}`"]] }, // C2
  { satz: "platzhalter", ziel: ["die echte Toradresse traegt den Schluessel, sonst sucht der Satz darueber ins Leere", "\"karte\": und die Toradresse traegt den Schluessel an zweiter Stelle", "\"kreatur\": und die Toradresse traegt den Schluessel an zweiter Stelle", "\"beute\": und die Toradresse traegt den Schluessel an zweiter Stelle", "\"geteilt\": und die Toradresse traegt den Schluessel an zweiter Stelle"], ersetze: [[SETTINGS, "  const schluessel = encodeURIComponent(streamKey())", "  const schluessel = \"-\""]] }, // C3
  { satz: "platzhalter", ziel: ["und den Host", "\"karte\": und die Toradresse traegt den Schluessel an zweiter Stelle", "\"kreatur\": und die Toradresse traegt den Schluessel an zweiter Stelle", "\"beute\": und die Toradresse traegt den Schluessel an zweiter Stelle", "\"geteilt\": und die Toradresse traegt den Schluessel an zweiter Stelle"], ersetze: [[SETTINGS, "  return `${streamBase()}/${teile[0]}/${schluessel}/", "  return `https://gate.beneos.stream/${teile[0]}/${schluessel}/"]] }, // C4
  { satz: "platzhalter", ziel: ["\"karte\": die schluesselfreie Form ist zerlegbar", "\"kreatur\": die schluesselfreie Form ist zerlegbar", "\"beute\": die schluesselfreie Form ist zerlegbar", "\"geteilt\": die schluesselfreie Form ist zerlegbar", "\"karte\": und die schluesselfreie Form ist genau diese Liste", "\"kreatur\": und die schluesselfreie Form ist genau diese Liste", "\"beute\": und die schluesselfreie Form ist genau diese Liste", "\"geteilt\": und die schluesselfreie Form ist genau diese Liste", "der Unterpfad steht ganz darin", "und er kommt beim Zerlegen zurueck", "und kommt dekodiert zurueck"], ersetze: [[SETTINGS, "  return `${PLATZHALTER_SCHEMA}//${teile.join(\"/\")}`", "  return `${PLATZHALTER_SCHEMA}//${teile.slice(0, -1).join(\"/\")}`"]] }, // H2
  { satz: "platzhalter", ziel: ["die gebaute Form", "das Schema gross geschrieben zaehlt auch", "das nackte Schema gilt als Form", "\"karte\": die schluesselfreie Form ist zerlegbar", "\"kreatur\": die schluesselfreie Form ist zerlegbar", "\"beute\": die schluesselfreie Form ist zerlegbar", "\"geteilt\": die schluesselfreie Form ist zerlegbar", "der kleine Buchstabe dagegen schon", "sieben Stuecke mit echter Pruefsumme gehen durch", "und er kommt beim Zerlegen zurueck", "und kommt dekodiert zurueck"], ersetze: [[SETTINGS, "    === PLATZHALTER_SCHEMA + \"//\"", "    === \"nie//\""]] }, // D1
  { satz: "platzhalter", ziel: ["das Schema gross geschrieben zaehlt auch"], ersetze: [[SETTINGS, ".slice(0, PLATZHALTER_SCHEMA.length + 2).toLowerCase()", ".slice(0, PLATZHALTER_SCHEMA.length + 2)"]] }, // D2
  { satz: "platzhalter", ziel: ["eine echte Toradresse ist keine", "ein einziger Schraegstrich ist nicht die Form", "ein fremdes Schema ist es nicht", "ein oertlicher Pfad ist es nicht", "die leere Zeichenkette", "nichts", "eine Zahl", "und dasselbe in der Toradressform, lang"], ersetze: [[SETTINGS, "    === PLATZHALTER_SCHEMA + \"//\"", "    !== \"nie//\""]] }, // D3
  { satz: "platzhalter", ziel: ["ein einziger Schraegstrich ist nicht die Form"], ersetze: [[SETTINGS, "    === PLATZHALTER_SCHEMA + \"//\"", "    .startsWith(PLATZHALTER_SCHEMA)"]] }, // D4
  { satz: "platzhalter", ziel: ["ist aber nicht zerlegbar", "beneos://C/... ist nicht zerlegbar", "beneos://A/... auch nicht", "die alte Form ohne Release nicht", "ein achtes Stueck nicht", "ein falscher Raumname nicht", "und dasselbe in der Toradressform, alte Form"], ersetze: [[SETTINGS, "    return null\n  } catch (_) { return null }", "    return {}\n  } catch (_) { return null }"]] }, // D5
  { satz: "platzhalter", ziel: ["beneos://C/... ist nicht zerlegbar", "beneos://A/... auch nicht"], ersetze: [[SETTINGS, "      const roh = String(url).slice(PLATZHALTER_SCHEMA.length + 2)", "      const roh = String(url).slice(PLATZHALTER_SCHEMA.length + 2).toLowerCase()"]] }, // E1
  { satz: "platzhalter", ziel: ["eine zu kurze Pruefsumme nicht", "und dasselbe in der Toradressform, kurz"], ersetze: [[SETTINGS, "/^[a-f0-9]{64}$/.test(sha)", "/^[a-f0-9]{3,64}$/.test(sha)"]] }, // F1
  { satz: "platzhalter", ziel: ["ein falscher Raumname nicht"], ersetze: [[SETTINGS, "teile[0] === \"s\" && teile[4] === GETEILT_RAUM && ", "teile[0] === \"s\" && "]] }, // F2
  { satz: "platzhalter", ziel: ["der Unterpfad steht ganz darin"], ersetze: [[SETTINGS, "  const clean = String(path).replace(/^\\/+/, \"\").split(\"/\").map(encodeURIComponent).join(\"/\")", "  const clean = encodeURIComponent(String(path).replace(/^\\/+/, \"\"))"]] }, // G1
  { satz: "platzhalter", ziel: ["und er kommt beim Zerlegen zurueck"], ersetze: [[SETTINGS, "        pfad: teile.slice(4).map(decodeURIComponent).join(\"/\"),", "        pfad: decodeURIComponent(teile[4]),"]] }, // G2
  { satz: "platzhalter", ziel: ["ein Leerzeichen wird kodiert"], ersetze: [[SETTINGS, "  const clean = String(path).replace(/^\\/+/, \"\").split(\"/\").map(encodeURIComponent).join(\"/\")", "  const clean = String(path).replace(/^\\/+/, \"\")"]] }, // G3
  { satz: "platzhalter", ziel: ["und kommt dekodiert zurueck"], ersetze: [[SETTINGS, "        pfad: teile.slice(3).map(decodeURIComponent).join(\"/\"),", "        pfad: teile.slice(3).join(\"/\"),", 2, 1]] }, // G4
  { satz: "platzhalter", ziel: ["ein fuehrender Schraegstrich im Pfad faellt"], ersetze: [[SETTINGS, "  const clean = String(path).replace(/^\\/+/, \"\")", "  const clean = String(path)"]] }, // G5
  // ---------------------------------------------------------------- doppelwache (stre-T-157, stre-T-158)
  { satz: "doppelwache", ziel: ["Doppelname nur im Index sperrt", "fremde Datei auf der Platte sperrt einen sauberen Index nicht", "Globale nur im Index sperrt", "fremde Globale auf der Platte sperrt nicht"], ersetze: [[HAKEN, "  lm_lauf \"$LM_ORT/index\" \"$datei\" \"$TMP/index/$datei\" \"$TMP/index\"", "  lm_lauf \"$WURZEL\" \"$datei\" \"$datei\""]] },
  { satz: "doppelwache", ziel: ["Globale nur im Index sperrt", "fremde Globale auf der Platte sperrt nicht", "der echte Haken faehrt die zwei Wachen echt aus dem Index"], ersetze: [[WACHE_MODUL, "  fahre_weich \"tools/v15-globale-bench/bench.mjs\" \\", "  fahre \"tools/v15-globale-bench/bench.mjs\" \\"]] },
  { satz: "doppelwache", ziel: ["Doppelname nur im Index sperrt", "fremde Datei auf der Platte sperrt einen sauberen Index nicht", "Parserfehler im Index: Doppelnamenwache nicht gemessen", "der echte Haken faehrt die zwei Wachen echt aus dem Index"], ersetze: [[WACHE_MODUL, "  fahre_weich \"tools/doppelnamen-bench/bench.mjs\" \\", "  fahre \"tools/doppelnamen-bench/bench.mjs\" \\"]] },
  { satz: "doppelwache", ziel: ["Parserfehler im Index: Doppelnamenwache nicht gemessen"], ersetze: [[HAKEN, "  elif [ \"$code\" -eq 2 ]; then", "  elif [ \"$code\" -eq 99 ]; then"]] },
  { satz: "doppelwache", ziel: ["mit skip-worktree liest die Bench den Indexinhalt"], ersetze: [[HAKEN, " --stdin --ignore-skip-worktree-bits \\", " --stdin \\"]] },
  // Die Weiche der Schleife (stre-T-021): Muster geweitet, anderer Zweig geleert.
  { satz: "doppelwache", ziel: ["der echte Haken wertet nur die Vertragssaetze ueber werte_aus"], ersetze: [[WACHE_STRE, "      scripts/stream/stream-vertrag-*.test.mjs)", "      scripts/*.test.mjs)"]] },
  { satz: "doppelwache", ziel: ["der echte Haken faehrt jeden anderen Streamsatz ueber fahre"], ersetze: [[WACHE_STRE, "      *)\n        fahre \"$datei\" \"$(basename \"$datei\")\"\n        ;;", "      *)\n        ;;"]] },
  { satz: "doppelwache", ziel: ["Doppelname mit skip-worktree im Index sperrt", "mit skip-worktree liest die Bench den Indexinhalt"], ersetze: [[HAKEN, " --stdin --ignore-skip-worktree-bits \\", " --stdin \\"], [HAKEN, "          --prefix=\"$TMP/index/\" < \"$TMP/indexliste\" 2>\"$TMP/fehler\"\n  then", "          --prefix=\"$TMP/index/\" < \"$TMP/indexliste\" 2>\"$TMP/fehler\"\n     && false\n  then"]] },
  { satz: "doppelwache", ziel: ["Parserfehler im Index: Syntaxpruefung sperrt", "Parserfehler im Index: Haken endet rot"], ersetze: [[HAKEN, "  if ! node --check \"$ziel\" 2>\"$TMP/fehler\"; then", "  if false; then"]] },
  { satz: "doppelwache", ziel: ["sauberer Index mit sauberer Platte geht durch", "sauberer Index geht durch, Globalenwache", "fremde Datei auf der Platte sperrt einen sauberen Index nicht", "fremde Globale auf der Platte sperrt nicht"], ersetze: [[HAKEN, "  if [ \"$code\" -eq 0 ]; then\n    meld \"pre-commit: ok  $name\"", "  if [ \"$code\" -eq 0 ]; then\n    meld \"pre-commit: ROT  $name\""]] },
  { satz: "doppelwache", ziel: ["sauberer Index: Haken endet gruen"], ersetze: [[HAKEN, "    meld \"pre-commit: ok  $name\"\n  elif", "    meld \"pre-commit: ok  $name\"; ROT=$((ROT + 1))\n  elif"]] },
  { satz: "doppelwache", ziel: ["Doppelname nur im Index sperrt", "Doppelname im Index und auf der Platte sperrt", "Globale nur im Index sperrt", "Globale im Index und auf der Platte sperrt"], ersetze: [[HAKEN, "    meld \"pre-commit: ROT  $name\"\n    rote_proben", "    meld \"pre-commit: ok  $name\"\n    rote_proben", 2, 2]] },
  // MO-125: die roten Proben vor dem Ende der Ausgabe.
  { satz: "doppelwache", ziel: ["Gegenwert: fahre: eine rote Zeile, keine Restzahl"], ersetze: [[HAKEN, "  [ \"$rot_n\" -gt 20 ] &&", "  [ \"$rot_n\" -gt 0 ] &&"]] },
  { satz: "doppelwache", ziel: ["[Struktur] jede Datei der Importhuelle von vorhaken.test steht in seinem Ausloeser"], ersetze: [[WACHE_STRE, " tools/lib/kindlauf.mjs tools/lib/ersetze.mjs tools/bench-sabotagen.mjs\n", " tools/lib/kindlauf.mjs tools/bench-sabotagen.mjs\n"]] },
  { satz: "doppelwache", ziel: ["Vorbedingung: der Haken faehrt anker.test ueber fahre und endet rot"], ersetze: [[HAKEN, "    meld \"pre-commit: ROT  $name\"\n    rote_proben", "    meld \"pre-commit: rot $name\"\n    rote_proben", 2, 1]] },
  { satz: "doppelwache", ziel: ["Vorbedingung: der Haken faehrt vorhaken.test ueber werte_aus und endet rot"], ersetze: [[HAKEN, "    meld \"pre-commit: ROT  $name\"\n    rote_proben", "    meld \"pre-commit: rot $name\"\n    rote_proben", 2, 2]] },
  { satz: "doppelwache", ziel: ["fahre: die fruehe rote Probe vor 40 ok-Zeilen wird genannt"], ersetze: [[HAKEN, "    meld \"pre-commit: ROT  $name\"\n    rote_proben\n", "    meld \"pre-commit: ROT  $name\"\n", 2, 1]] },
  { satz: "doppelwache", ziel: ["werte_aus: FAIL mit Einzug (Bench-Form) wird genannt", "werte_aus: FAIL ohne Einzug (scene-merge-token) wird genannt", "werte_aus: hoechstens 20 rote Zeilen, der Rest wird gezaehlt"], ersetze: [[HAKEN, "    meld \"pre-commit: ROT  $name\"\n    rote_proben\n", "    meld \"pre-commit: ROT  $name\"\n", 2, 2]] },
  { satz: "doppelwache", ziel: ["werte_aus: FAIL mit Einzug (Bench-Form) wird genannt", "[Struktur] das Rotmuster des Hakens ist genau ROT_PRAEFIXE und die rot-Listen der Benches"], ersetze: [[HAKEN, "ROT_MUSTER='^(  ROT  |  FAIL |FAIL )'", "ROT_MUSTER='^(  ROT  |FAIL )'"]] },
  { satz: "doppelwache", ziel: ["werte_aus: hoechstens 20 rote Zeilen, der Rest wird gezaehlt"], ersetze: [[HAKEN, " | sed -n '1,20p' | sed 's/^/pre-commit:   rot: /'", " | sed 's/^/pre-commit:   rot: /'"]] },
  { satz: "doppelwache", ziel: ["werte_aus: hoechstens 20 rote Zeilen, der Rest wird gezaehlt"], ersetze: [[HAKEN, "  [ \"$rot_n\" -gt 20 ] && meld \"pre-commit:   ... und $((rot_n - 20)) weitere\"\n", ""]] },
  { satz: "doppelwache", ziel: ["Gegenwert: fahre: keine ok-Zeile wird als rot genannt"], ersetze: [[HAKEN, "grep -E \"$ROT_MUSTER\" \"$TMP/lauf\" | sed -n '1,20p'", "sed -n '1,20p' \"$TMP/lauf\""]] },
  { satz: "doppelwache", ziel: ["nur ein Parserfehler: nicht messbar", "nur ein Parserfehler: Meldung nennt NICHT MESSBAR und die Datei", "nur ein Parserfehler zaehlt keinen Doppelnamen", "Doppelname neben Parserfehler zaehlt genau einen", "Parserfehler im Index: Doppelnamenwache nicht gemessen"], ersetze: [[DOPPELBENCH, "  const echte = r.befunde.filter((b) => !b.fatal)", "  const echte = r.befunde"]] },
  { satz: "doppelwache", ziel: ["nur ein Parserfehler: nicht messbar", "Parserfehler im Index: Doppelnamenwache nicht gemessen"], ersetze: [[DOPPELBENCH, "${b.text}`)\n    return 2", "${b.text}`)\n    return 1"]] },
  { satz: "doppelwache", ziel: ["Regex mit v-Flag ist kein Befund", "Regex mit v-Flag im esmodule: Doppelnamenwache misst"], ersetze: [[DOPPELCONFIG, "ecmaVersion: \"latest\"", "ecmaVersion: 2023"]] },
  { satz: "doppelwache", ziel: ["Doppelname neben Parserfehler nennt die nicht gelesene Datei"], ersetze: [[DOPPELBENCH, "  for (const b of unlesbar) console.error(`nicht gelesen: ${b.datei}:${b.zeile}  ${b.text}`)\n", ""]] },
  { satz: "doppelwache", ziel: ["Doppelname neben Parserfehler bleibt rot", "Doppelname neben Parserfehler zaehlt genau einen"], ersetze: [[DOPPELBENCH, "  if (befunde.length === 0 && unlesbar.length > 0) {", "  if (unlesbar.length > 0) {"]] },
  { satz: "doppelwache", ziel: ["ein Doppelname bleibt rot", "Doppelname neben Parserfehler bleibt rot", "Doppelname nur im Index sperrt", "Doppelname im Index und auf der Platte sperrt"], ersetze: [[DOPPELBENCH, "  if (befunde.length > 0) {", "  if (false) {"]] },
  // Nachtrag stre-T-157: Syntax in der Form, in der Foundry laedt, und Stubs nur in der Kopie.
  { satz: "doppelwache", ziel: ["Doppelparameter im esmodule sperrt","Doppelparameter im esmodule: Haken endet rot"], ersetze: [[HAKEN, "    *.js) grep -qxF \"$pfad\" \"$TMP/modulmenge\" && ziel=\"$ziel.mjs\" ;;", "    *.js) : ;;"]] },
  { satz: "doppelwache", ziel: ["Doppelparameter in der klassischen Datei: kein Syntaxbefund"], ersetze: [[HAKEN, "    *.js) grep -qxF \"$pfad\" \"$TMP/modulmenge\" && ziel=\"$ziel.mjs\" ;;", "    *.js) ziel=\"$ziel.mjs\" ;;"]] },
  { satz: "doppelwache", ziel: ["module.json kaputt: Ladeform unbekannt sperrt","module.json kaputt: Haken endet rot"], ersetze: [[HAKEN, "    meld \"pre-commit: ROT  Ladeform unbekannt, die Syntax der .js unter scripts/ ist nicht pruefbar\"\n    sed -n '1,6p' \"$TMP/fehler\" >&2\n    ROT=$((ROT + 1))\n", "    sed -n '1,6p' \"$TMP/fehler\" >&2\n"]] },
  { satz: "doppelwache", ziel: ["nur importiert, nicht gelistet: ist Modul"], ersetze: [[LADEFORM, "    offen.push(posix.normalize(posix.join(posix.dirname(pfad), m[1])))", "    void m"]] },
  { satz: "doppelwache", ziel: ["klassisch und zugleich unter esmodules: bleibt klassisch"], ersetze: [[LADEFORM, "menge.has(pfad) || klassisch.has(pfad) || !inhalt.has(pfad)", "menge.has(pfad) || !inhalt.has(pfad)"]] },
  { satz: "doppelwache", ziel: ["der echte Haken faehrt jeden Pflichtsatz per Namen"], ersetze: [[WACHE_BASIS, "  fahre \"scripts/creature-installer/anker.test.mjs\"", "  : fahre \"scripts/creature-installer/anker.test.mjs\""]] },
  { satz: "doppelwache", ziel: ["die Stubs liegen nur in der Kopie, nicht im eigenen Baum"], ersetze: [[VORHAKEN, "  for (const p of stubs) writeFileSync(join(wt, p), STUB)", "  for (const p of stubs) { writeFileSync(join(wt, p), STUB); writeFileSync(join(WURZEL, p), STUB) }"]] },
  { satz: "doppelwache", ziel: ["der Ladeform-Helfer ist in der Kopie echt","Doppelparameter im esmodule sperrt"], ersetze: [[VORHAKEN, "    .filter((p) => p !== \"tools/haken/ladeform.mjs\" && existsSync(join(wt, p)))", "    .filter((p) => existsSync(join(wt, p))).concat([\"tools/haken/ladeform.mjs\"])"]] },
  { satz: "doppelwache", ziel: ["zwei Fundorte: immer der erste nach Namen"], ersetze: [[DOPPELBENCH, "readdirSync(npxOrdner).sort()", "readdirSync(npxOrdner)"]] },
  { satz: "doppelwache", ziel: ["falsche Fassung im Zwischenspeicher: Rueckfall npx"], ersetze: [[DOPPELBENCH, "      if (JSON.parse(readFileSync(join(paket, \"package.json\"), \"utf8\")).version !== fassung) continue\n", "      JSON.parse(readFileSync(join(paket, \"package.json\"), \"utf8\"))\n"]] },
  { satz: "doppelwache", ziel: ["richtige Fassung im Zwischenspeicher: Direktstart","zwei Fundorte: immer der erste nach Namen"], ersetze: [[DOPPELBENCH, "const ESLINT_BIN = eslintAusSpeicher()", "const ESLINT_BIN = null"]] },
  { satz: "doppelwache", ziel: ["Kern und Wachendateien in der Kopie sind bytegleich mit den eigenen"], ersetze: [[VORHAKEN, "  const stubs = stubListe(wt)\n", "  const stubs = stubListe(wt)\n  writeFileSync(join(wt, \"tools/haken/pre-commit\"), HAKENTEXT + \"\\n\")\n"]] },
  // stre-T-070: ohne Wachendateien in der Liste, und ohne sie im Index der Kopie.
  { satz: "doppelwache", ziel: ["es gibt Wachendateien fuer basis, modul und stre"], ersetze: [[VORHAKEN, ".filter((n) => n.endsWith(\".sh\")).sort()", ".filter((n) => n.endsWith(\".shx\")).sort()"]] },
  { satz: "doppelwache", ziel: ["die Wachendateien der Kopie sind vorgemerkt, nicht die von HEAD"], ersetze: [[VORHAKEN, "\"tools/foundry-orte.mjs\", \"tools/haken/wachen\",", "\"tools/foundry-orte.mjs\","]] },
  // stre-T-070 Kalt-Review: die vier Lauf-Proben an den Wachendateien der Kopie, die merkeBenches vormerkt.
  { satz: "doppelwache", ziel: ["im Lauf der Kopie laedt der Kern jede Wachendatei"], ersetze: [[HAKEN, "  meld \"pre-commit: Wachen aus $wache_pfad\"", "  meld \"pre-commit: Wachen $wache_pfad\""]] },
  // Seit MO-086 (G11): anker und cloud-login-kennung nach Lesemenge, und der Kern misst in der Kopie nach.
  { satz: "doppelwache", ziel: ["der echte Haken fragt waehle vor anker und cloud-login-kennung"], ersetze: [[WACHE_BASIS, "if waehle \"scripts/creature-installer/anker.test.mjs\"; then", "if true; then"]] },
  { satz: "doppelwache", ziel: ["im Lauf der Kopie waehlt der Kern nach Lesemenge und misst nach"], ersetze: [[HAKEN, "if [ \"$LM_AN\" -eq 1 ] && [ -s \"$TMP/nachmessen\" ]; then", "if false; then"]] },
  { satz: "doppelwache", ziel: ["im Lauf der Kopie faehrt modul die Doppelnamenwache"], ersetze: [[WACHE_MODUL, "\"doppelnamen-bench, erlaubt 0\"", "\"Doppelnamen-bench, erlaubt 0\""]] },
  { satz: "doppelwache", ziel: ["der echte Haken faehrt die Streamsaetze aus dem Index"], ersetze: [[WACHE_STRE, "STAENDE=$(git ls-files -- 'scripts/*.test.mjs'", "STAENDE=$(git ls-files -- 'scripts/*.test.mjx'"]] },
  { satz: "doppelwache", ziel: ["es gibt Streamsaetze, und jeder ist in der Kopie ein Stub"], ersetze: [[VORHAKEN, "  return { wt, env, git, stubs }", "  return { wt, env, git, stubs: stubs.filter((s) => !s.startsWith(\"scripts/\")) }"]] },
  { satz: "doppelwache", ziel: ["jeder per Namen gefahrene Satz ist in der Kopie ein Stub"], ersetze: [[VORHAKEN, "  return { wt, env, git, stubs }", "  return { wt, env, git, stubs: stubs.filter((s) => !GERUFEN.includes(s)) }"]] },
  { satz: "doppelwache", ziel: ["Regex mit v-Flag im esmodule: kein Syntaxbefund","Regex mit v-Flag im esmodule: Haken endet gruen"], ersetze: [[HAKEN, "  if ! node --check \"$ziel\" 2>\"$TMP/fehler\"; then", "  if ! node --check \"$ziel\" 2>\"$TMP/fehler\" || grep -q '/v\\.' \"$ziel\"; then"]] },
  { satz: "doppelwache", ziel: ["module.json kaputt: die Meldung nennt module.json"], ersetze: [[HAKEN, "ist nicht pruefbar\"\n    sed -n '1,6p' \"$TMP/fehler\" >&2\n", "ist nicht pruefbar\"\n"]] },
  { satz: "doppelwache", ziel: ["Helfer endet mit 0"], ersetze: [[LADEFORM, "console.log([...menge].sort().join(\"\\n\"))", "console.log([...menge].sort().join(\"\\n\")); process.exit(3)"]] },
  { satz: "doppelwache", ziel: ["esmodule: ist Modul","nur importiert, nicht gelistet: ist Modul","Doppelparameter im esmodule sperrt"], ersetze: [[LADEFORM, "const offen = modul.esmodules.filter((p) => typeof p === \"string\")", "const offen = []"]] },
  { satz: "doppelwache", ziel: ["klassisch: ist kein Modul","Doppelparameter in der klassischen Datei: kein Syntaxbefund"], ersetze: [[LADEFORM, "console.log([...menge].sort().join(\"\\n\"))", "console.log([...menge, ...[...inhalt.keys()].filter((p) => p.startsWith(\"scripts/\"))].sort().join(\"\\n\"))"]] },
  // ---------------------------------------------------------------- wachen (stre-T-070)
  // W1 bis W3: je Domaene verliert ihre Datei eine Wache. W4 bis W6: der Lader im Kern.
  { satz: "wachen", ziel: ["jeder alte Satz steht in Kern oder Wachendatei", "basis.sh faehrt mindestens 3 Saetze"], ersetze: [[WACHE_BASIS, "fahre \"tools/v14-import-bench/unit.mjs\"", ": fahre \"tools/v14-import-bench/unit.mjs\""]] }, // W1
  { satz: "wachen", ziel: ["jeder alte Satz steht in Kern oder Wachendatei", "modul.sh faehrt mindestens 8 Saetze"], ersetze: [[WACHE_MODUL, "  fahre \"tools/paket-grenze-bench/bench.mjs\" \"paket-grenze-bench\"", "  : fahre \"tools/paket-grenze-bench/bench.mjs\" \"paket-grenze-bench\""]] }, // W2
  { satz: "wachen", ziel: ["jeder alte Satz steht in Kern oder Wachendatei", "stre.sh faehrt mindestens 16 Saetze"], ersetze: [[WACHE_STRE, "  fahre \"tools/waisen-adressform-bench/bench.mjs\" \"waisen-adressform-bench\"", "  : fahre \"tools/waisen-adressform-bench/bench.mjs\" \"waisen-adressform-bench\""]] }, // W3
  { satz: "wachen", ziel: ["Syntaxfehler: die Meldung nennt die Datei", "Syntaxfehler: nichts aus der Datei laeuft an"], ersetze: [[HAKEN, "  if ! sh -n \"$wache_ziel\" 2>\"$TMP/fehler\"; then", "  if false; then"]] }, // W4
  { satz: "wachen", ziel: ["alle Wachendateien laufen", "rote Wache in einer Wachendatei: Haken endet rot"], ersetze: [[HAKEN, "git ls-files -- ':(glob)tools/haken/wachen/*.sh'", "git ls-files -- ':(glob)tools/haken/wachen/basis.sh'"]] }, // W5
  { satz: "wachen", ziel: ["HEAD kennt die Wachendatei, der Index nicht: Haken endet rot", "HEAD kennt, Index nicht: die Meldung nennt die Datei"], ersetze: [[HAKEN, "  if ! grep -qxF \"$wache_pfad\" \"$TMP/wachen-index\"; then", "  if false; then"]] }, // W6
  // W7 bis W19: Erhalt, Domaenen und jede Lage des Laders; im ersten Lauf standen 20 Proben ohne Sabotage.
  { satz: "wachen", ziel: ["kein Satz steht zweimal"], ersetze: [[WACHE_STRE, "fahre \"scripts/cloud-login-kennung.test.mjs\"      \"cloud-login-kennung.test.mjs\"", "fahre \"scripts/cloud-login-kennung.test.mjs\"      \"cloud-login-kennung.test.mjs\"\nfahre \"scripts/cloud-login-kennung.test.mjs\"      \"cloud-login-kennung.test.mjs\""]] }, // W7
  { satz: "wachen", ziel: ["der Kern faehrt keine Wache selbst"], ersetze: [[HAKEN, "wache_nr=0\n", "fahre \"tools/haken/wachen.test.mjs\" \"x\"\nwache_nr=0\n"]] }, // W8
  { satz: "wachen", ziel: ["basis.sh faehrt nur Saetze seiner Domaene"], ersetze: [[WACHE_BASIS, "fahre \"scripts/creature-installer/anker.test.mjs\" \"anker.test.mjs, 22 Saetze\"", "fahre \"scripts/creature-installer/anker.test.mjs\" \"anker.test.mjs, 22 Saetze\"\nfahre \"tools/doppelnamen-bench/bench.mjs\" \"x\""]] }, // W9
  { satz: "wachen", ziel: ["modul.sh faehrt nur Saetze seiner Domaene"], ersetze: [[WACHE_MODUL, "  fahre \"tools/paket-grenze-bench/bench.mjs\" \"paket-grenze-bench\"", "  fahre \"tools/paket-grenze-bench/bench.mjs\" \"paket-grenze-bench\"\n  fahre \"scripts/creature-installer/anker.test.mjs\" \"x\""]] }, // W10
  { satz: "wachen", ziel: ["stre.sh faehrt nur Saetze seiner Domaene"], ersetze: [[WACHE_STRE, "fahre \"scripts/cloud-login-kennung.test.mjs\"      \"cloud-login-kennung.test.mjs\"", "fahre \"scripts/cloud-login-kennung.test.mjs\"      \"cloud-login-kennung.test.mjs\"\nfahre \"tools/v14-import-bench/unit.mjs\" \"x\""]] }, // W11
  { satz: "wachen", ziel: ["jeder benannte Satz faehrt nur hinter waehle mit seinem Namen"], ersetze: [[WACHE_BASIS, "if waehle \"tools/v14-import-bench/unit.mjs\"; then", "if true; then"]] }, // W12 (MO-086)
  { satz: "wachen", ziel: ["rote Wache: die Meldung nennt sie"], ersetze: [[HAKEN, "    meld \"pre-commit: ROT  $name\"\n    rote_proben", "    meld \"pre-commit: rot $name\"\n    rote_proben", 2, 1]] }, // W13
  { satz: "wachen", ziel: ["rote Wache: die andere Datei laeuft trotzdem","alle Wachendateien laufen"], ersetze: [[HAKEN, "wache_nr=0\n", "tail -n 1 \"$TMP/wachen-index\" > \"$TMP/wachen-letzte\"\nwache_nr=0\n"], [HAKEN, "done 3< \"$TMP/wachen-index\"", "done 3< \"$TMP/wachen-letzte\""]] }, // W14
  { satz: "wachen", ziel: ["ohne die rote Wache: Haken endet gruen","alle Wachendateien laufen: Haken endet gruen","geaenderte Wachendatei: Haken endet gruen"], ersetze: [[HAKEN, "  meld \"pre-commit: Wachen aus $wache_pfad\"", "  meld \"pre-commit: Wachen aus $wache_pfad\"; ROT=$((ROT + 1))"]] }, // W15
  { satz: "wachen", ziel: ["ohne die rote Wache: die gruene laeuft","geaenderte Wachendatei: die vorgemerkte Fassung laeuft","exit 0: die Datei lief wirklich","Unterordner: die Datei daneben laeuft"], ersetze: [[HAKEN, "  . \"$wache_ziel\"\n", "  :\n"]] }, // W16
  { satz: "wachen", ziel: ["Syntaxfehler: Haken endet rot"], ersetze: [[HAKEN, "    meld \"pre-commit: ROT  Syntaxfehler in der Wachendatei $wache_pfad\"\n    sed -n '1,6p' \"$TMP/fehler\" >&2\n    ROT=$((ROT + 1))\n", "    meld \"pre-commit: ROT  Syntaxfehler in der Wachendatei $wache_pfad\"\n    sed -n '1,6p' \"$TMP/fehler\" >&2\n"]] }, // W17
  { satz: "wachen", ziel: ["unverfolgte Wachendatei laeuft nicht"], ersetze: [[HAKEN, "git ls-files -- ':(glob)tools/haken/wachen/*.sh'", "ls tools/haken/wachen/*.sh"], [HAKEN, "if ! git show \":$wache_pfad\" > \"$wache_ziel\"", "if ! cat \"$wache_pfad\" > \"$wache_ziel\""]] }, // W18
  { satz: "wachen", ziel: ["geaenderte Wachendatei: die Fassung der Platte laeuft nicht","geaenderte Wachendatei: Haken endet gruen"], ersetze: [[HAKEN, "if ! git show \":$wache_pfad\" > \"$wache_ziel\"", "if ! cat \"$wache_pfad\" > \"$wache_ziel\""]] }, // W19
  // W20 und W21: seit MO-086 waehle in der Sammlung und die Zaehlung gegen e7c9bf5 (ein Git-Objekt; rot an der Zaehlung dieses Satzes).
  { satz: "wachen", ziel: ["die Sammlung fragt waehle je Satz"], ersetze: [[WACHE_STRE, "    waehle \"$datei\" scripts", "    true \"$datei\" scripts"]] }, // W20 (MO-086)
  { satz: "wachen", ziel: ["der Haken auf e7c9bf5 faehrt 23 benannte Saetze und die Sammlung"], ersetze: [[WACHEN_TEST, "(?:fahre|fahre_weich|node|spur_node)", "(?:fahre|node|spur_node)"]] }, // W21 (MO-086)
  // W22 bis W26 (Kalt-Review): die Fehlerzweige des Laders.
  { satz: "wachen", ziel: ["Index kaputt: Haken endet rot"], ersetze: [[HAKEN, "  meld \"pre-commit: ROT  Liste der Wachendateien nicht lesbar\"\n  sed -n '1,6p' \"$TMP/fehler\" >&2\n  ROT=$((ROT + 1))\n", "  meld \"pre-commit: ROT  Liste der Wachendateien nicht lesbar\"\n  sed -n '1,6p' \"$TMP/fehler\" >&2\n"]] }, // W22
  { satz: "wachen", ziel: ["Wachendatei nicht aus dem Index lesbar: Haken endet rot"], ersetze: [[HAKEN, "    meld \"pre-commit: ROT  Wachendatei $wache_pfad nicht aus dem Index lesbar\"\n    sed -n '1,6p' \"$TMP/fehler\" >&2\n    ROT=$((ROT + 1))\n", "    meld \"pre-commit: ROT  Wachendatei $wache_pfad nicht aus dem Index lesbar\"\n    sed -n '1,6p' \"$TMP/fehler\" >&2\n"]] }, // W23
  { satz: "wachen", ziel: ["ohne HEAD: Haken endet gruen"], ersetze: [[HAKEN, "if git rev-parse -q --verify HEAD > /dev/null 2>&1; then", "if true; then"]] }, // W24
  { satz: "wachen", ziel: ["exit 0 in einer Wachendatei: Haken endet rot", "exit 0: die Meldung nennt die Datei"], ersetze: [[HAKEN, "  wache_laedt=1\n", ""]] }, // W25
  { satz: "wachen", ziel: ["exit 0 in einer Wachendatei: Haken endet rot"], ersetze: [[HAKEN, "    zeit_protokoll 1\n    exit 1\n  fi", "    zeit_protokoll 1\n  fi"]] }, // W26
  { satz: "wachen", ziel: ["Unterordner: die Datei darin laeuft nicht"], ersetze: [[HAKEN, "':(glob)tools/haken/wachen/*.sh'", "'tools/haken/wachen/*.sh'"]] }, // W27
  // W29 bis W32: nach dem Kalt-Review-Umbau.
  { satz: "wachen", ziel: ["unverfolgte Wachendatei: die rote verfolgte sperrt weiter"], ersetze: [[HAKEN, "git ls-files -- ':(glob)tools/haken/wachen/*.sh'", "ls tools/haken/wachen/*.sh"], [HAKEN, "if ! git show \":$wache_pfad\" > \"$wache_ziel\"", "if ! cat \"$wache_pfad\" > \"$wache_ziel\""], [HAKEN, "    zeit_protokoll 1\n    exit 1\n  fi", "    zeit_protokoll 1\n  fi"]] }, // W29
  { satz: "wachen", ziel: ["ohne HEAD: Haken endet gruen", "ohne HEAD: die vorgemerkte Wache laeuft"], ersetze: [[HAKEN, "git ls-files -- ':(glob)tools/haken/wachen/*.sh'", "git ls-tree --name-only HEAD -- tools/haken/wachen/"]] }, // W30
  { satz: "wachen", ziel: ["nicht lesbar: die Meldung nennt die Datei"], ersetze: [[HAKEN, "nicht aus dem Index lesbar\"", "nicht lesbar\""]] }, // W31
  { satz: "wachen", ziel: ["Index kaputt: die Liste gilt als nicht lesbar"], ersetze: [[HAKEN, "Liste der Wachendateien nicht lesbar\"", "Liste nicht lesbar\""]] }, // W32
  // W33 bis W36 (MO-086): die Regression und der Kern unter G11.
  { satz: "wachen", ziel: ["jeder benannte Satz steht in der Regression"], ersetze: [[REGRESSION, "    ...saetze(WURZEL, quelle),\n", "    ...saetze(WURZEL, quelle).filter((s) => !s.satz.startsWith(\"tools/\")),\n"]] }, // W33
  { satz: "wachen", ziel: ["die Sammlung steht in der Regression, mindestens 29 Saetze unter scripts"], ersetze: [[REGRESSION, "    ...saetze(WURZEL, quelle),\n", "    ...saetze(WURZEL, quelle).filter((s) => !s.satz.startsWith(\"scripts/\")),\n"]] }, // W34
  { satz: "wachen", ziel: ["die Regression faehrt beide Sabotagebaenke"], ersetze: [[REGRESSION, "export const BAENKE = [\"tools/stream-sabotagen.mjs\", \"tools/bench-sabotagen.mjs\"]", "export const BAENKE = [\"tools/stream-sabotagen.mjs\"]"]] }, // W35
  { satz: "wachen", ziel: ["der Kern kennt waehle, spur_node und die Nachmessung"], ersetze: [[HAKEN, "--nachmessen \"$LM_ORT/nachmessen\"", "--pruefen \"$LM_ORT/nachmessen\""]] }, // W36
  { satz: "wachen", ziel: ["[Struktur] jede Wachendatei mit waehle prueft vor dem ersten Satz, ob der Kern waehle kennt"], ersetze: [[WACHE_MODUL, "if ! command -v waehle >/dev/null 2>&1; then", "if ! type waehle >/dev/null 2>&1; then"]] }, // W37
  { satz: "wachen", ziel: ["die Regression faehrt jeden Zuruf-Satz der Bank einzeln (doppelwache, vorpush, vertrag, betreffkennung)"], ersetze: [[REGRESSION, "    ...zurufSaetze().map((s) => ({ satz: `${BAENKE[0]} --satz ${s}`, art: \"bank\" })),\n", ""]] }, // W38
  { satz: "wachen", ziel: ["eine Bank mit Befunden und nicht pruefbaren Sabotagen ist rot, nicht ungemessen"], ersetze: [[REGRESSION, "  if (art === \"bank\" && /\\bBefunde [1-9]\\d*/.test(aus)) return \"rot\"\n", ""]] }, // W39
  { satz: "wachen", ziel: ["Gegenwert: eine Bank nur mit nicht pruefbaren Sabotagen ist nicht gemessen"], ersetze: [[REGRESSION, "  if (art === \"bank\" && /\\bBefunde [1-9]\\d*/.test(aus)) return \"rot\"\n", "  if (art === \"bank\") return \"rot\"\n"]] }, // W40
  { satz: "wachen", ziel: ["das Protokoll einer Bank traegt jede Befundzeile, nicht nur das Ende"], ersetze: [[REGRESSION, "  if (art !== \"bank\") return zeilen.slice(-12)\n", "  return zeilen.slice(-12)\n"]] }, // W41
  { satz: "wachen", ziel: ["mit --nachtlauf liegt die Marke im gemeinsamen git-Ordner"], ersetze: [[REGRESSION, "  return argv.includes(\"--nachtlauf\")\n", "  return false\n"]] }, // W42 (MO-090)
  { satz: "wachen", ziel: ["Gegenwert: ohne --nachtlauf liegt die Marke im eigenen Baum, auch im Hauptklon unter anderem Namen"], ersetze: [[REGRESSION, "  return argv.includes(\"--nachtlauf\")\n", "  return true\n"]] }, // W43 (MO-090)
  { satz: "wachen", ziel: ["ohne --nachtlauf liegt die Marke im git-Ordner des Paketbaums, nicht im gemeinsamen"], ersetze: [[REGRESSION, "    : path.join(gitDir, \"beneos-regression.json\")\n", "    : path.join(commonDir, \"beneos-regression.json\")\n"]] }, // W44 (MO-090)
  { satz: "wachen", ziel: ["--nachtlauf in einem Paketbaum wird abgewiesen"], ersetze: [[REGRESSION, "  if (!argv.includes(\"--nachtlauf\")) return \"\"\n", "  return \"\"\n"]] }, // W45 (MO-092)
  { satz: "wachen", ziel: ["--nachtlauf aus einem Paketbaum endet mit Austritt 1", "und nennt den Grund"], ersetze: [[REGRESSION, "  const abweisung = nachtlaufAbweisung(argv, WURZEL)\n", "  const abweisung = \"\"\n"]] }, // W46 (MO-092)
  { satz: "wachen", ziel: ["Gegenwert: --nachtlauf im Nachtbaum _wt/modu-nachtlauf gilt"], ersetze: [[REGRESSION, "  if (path.basename(voll) === \"modu-nachtlauf\" && path.basename(path.dirname(voll)) === \"_wt\") return \"\"\n", ""]] }, // W47 (MO-092)
  { satz: "wachen", ziel: ["Gegenwert: ohne --nachtlauf wird kein Baum abgewiesen"], ersetze: [[REGRESSION, "  if (!argv.includes(\"--nachtlauf\")) return \"\"\n", "  if (argv.includes(\"--liste\")) return \"\"\n"]] }, // W48 (MO-092): weist auch den Handlauf ab, --liste bleibt
  { satz: "wachen", ziel: ["ohne sh im PATH liefert shPfad einen PATH, in dem sh.exe liegt", "ein Handlauf mit nur Git\\cmd im PATH startet sh mit dem gelieferten PATH"], ersetze: [[REGRESSION, "  return `${path.win32.join(wurzel, \"mingw64\", \"bin\")};${usrBin};${alt}`\n", "  return `${path.win32.join(wurzel, \"mingw64\", \"bin\")};${alt}`\n"]] }, // W49 (MO-093)
  { satz: "wachen", ziel: ["hauptprogramm setzt den sh-Pfad nach der Abweisung und vor dem ersten Satz"], ersetze: [[REGRESSION, "  const mitSh = shPfad(process.env)\n", "  const mitSh = null\n"]] }, // W50 (MO-093)
  { satz: "wachen", ziel: ["Gegenwert: steht sh schon im PATH, liefert shPfad null"], ersetze: [[REGRESSION, "  if (shImPfad(alt, gibt)) return null\n", ""]] }, // W51 (MO-093)
  // Quelle unter dem Haken (MO-130). W52: die Wurzelsuche erbt GIT_DIR des
  // verlinkten Baums wieder, wie bis MO-130. W53: der Index des Hakens wird
  // nicht geerbt, ein Teilcommit saehe den Standardindex. W54: gelesen wird
  // von tools/haken aus; die Pfadangabe :(glob)tools/haken/wachen/*.sh gilt
  // dort relativ zu tools/haken und trifft nichts. Den relativen Index loest
  // git nach der Suche an der Wurzel auf, an ihm liegt das Rot nicht.
  // W55: ein gesetztes GIT_WORK_TREE gilt nicht mehr als Wurzel, ein
  // Arbeitsbaum ohne .git faellt auf die Platte.
  { satz: "wachen", ziel: ["verlinkter Baum mit GIT_DIR des Hakens: der Satz liest den Index", "Teilcommit im verlinkten Baum: der Satz liest den Index des Commits"], ersetze: [[WACHEN_TEST, "{ encoding: \"utf8\", env: suche, stdio: [\"ignore\", \"pipe\", \"ignore\"] }", "{ encoding: \"utf8\", stdio: [\"ignore\", \"pipe\", \"ignore\"] }"]] }, // W52 (MO-130)
  { satz: "wachen", ziel: ["Teilcommit im verlinkten Baum: der Satz liest den Index des Commits"], ersetze: [[WACHEN_TEST, "const g = (...a) => execFileSync(\"git\", [\"-C\", top, ...a], { encoding: \"utf8\" })", "const g = (...a) => execFileSync(\"git\", [\"-C\", top, ...a], { encoding: \"utf8\", env: Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== \"GIT_INDEX_FILE\")) })"]] }, // W53 (MO-130)
  { satz: "wachen", ziel: ["Gegenprobe ohne Git-Variablen: der verlinkte Baum liest den Index", "Haupt-Klon mit relativem GIT_INDEX_FILE: der Satz liest den Index"], ersetze: [[WACHEN_TEST, "const g = (...a) => execFileSync(\"git\", [\"-C\", top, ...a], { encoding: \"utf8\" })", "const g = (...a) => execFileSync(\"git\", [\"-C\", HIER, ...a], { encoding: \"utf8\" })"]] }, // W54 (MO-130)
  { satz: "wachen", ziel: ["GIT_DIR und GIT_WORK_TREE auf einen Baum ohne .git: der Satz liest den Index"], ersetze: [[WACHEN_TEST, "  if (process.env.GIT_WORK_TREE) top = resolve(process.env.GIT_WORK_TREE)\n  else try {", "  try {"]] }, // W55 (MO-130)
  // ------------------------------------------------------------- lesemenge
  // MO-086 (G11): Auswahl nach Lesemenge, Nachmessung, Sperrklinken, Spur, G10.
  { satz: "lesemenge", ziel: ["nur fremde Datei vorgemerkt: x laeuft nicht", "alter Ausloeser des unbestimmten u vorgemerkt: x laeuft nicht"], ersetze: [[HAKEN, "    lm_hat gemessen \"$w_satz\" && return 1", "    lm_hat gemessen \"$w_satz\" && return 0"]] }, // L1
  { satz: "lesemenge", ziel: ["Datei der Lesemenge vorgemerkt: x wird nachgemessen", "x liest zusaetzlich daten/c.txt: der Haken ist rot"], ersetze: [[HAKEN, "if [ \"$LM_AN\" -eq 1 ] && [ -s \"$TMP/nachmessen\" ]; then", "if false; then"]] }, // L2
  { satz: "lesemenge", ziel: ["ein unbestimmter Satz mehr: der Haken ist rot", "ein Satz mit Sabotagelaeufer mehr: der Haken ist rot", "ein unbestimmter Satz mehr: die Meldung nennt Zahl und Satz", "ein Satz mit Sabotagelaeufer mehr: die Meldung nennt Zahl und Satz"], ersetze: [[LESEMENGE, "    if (headKarte && zahl(indexKarte, feld) > zahl(headKarte, feld)) {", "    if (false) {"]] }, // L3
  { satz: "lesemenge", ziel: ["neuer Satz ohne Eintrag: der Haken ist rot", "neuer Satz ohne Eintrag: er laeuft und die Meldung nennt ihn"], ersetze: [[LESEMENGE, "      aus.push(`ROT\\t${satz} fehlt in ${DATEI}: node tools/haken/lesemenge.mjs --schreiben --nur ${satz}`)", "      void 0"]] }, // L4
  { satz: "lesemenge", ziel: ["x hat die gemessene Lesemenge daten/a.txt und lokal.txt","die bisher unverfolgte lokal.txt vorgemerkt: x laeuft und der Haken ist gruen","lokal.txt fehlt beim Nachmessen: x lief, kein Wachstum, der Haken ist gruen"], ersetze: [[LESEMENGE, "    if (rel === \".\" || rel === \".git\" || rel.startsWith(\".git/\")) return\n    menge.add(rel)", "    if (rel === \".\" || rel === \".git\" || rel.startsWith(\".git/\")) return\n    if (verfolgt.has(rel) || !existsSync(path.join(wurzel, rel))) menge.add(rel)"]] }, // L5
  { satz: "lesemenge", ziel: ["Austritt 2 beim Messen macht z unbestimmt"], ersetze: [[LESEMENGE, "  if (lauf.rc === 2) {", "  if (lauf.rc === 99) {"]] }, // L6
  { satz: "lesemenge", ziel: ["die Spur sieht benannter ESM-Import (a.txt)", "[Struktur] die Spur gleicht die ESM-Exporte ab"], ersetze: [[LESESPUR, "  module.syncBuiltinESMExports()", "  void 0"]] }, // L7
  { satz: "lesemenge", ziel: ["x hat die gemessene Lesemenge daten/a.txt und lokal.txt"], ersetze: [[LESESPUR, "    if (!e.LESESPUR_AUS) e.LESESPUR_AUS = AUS", "    e.LESESPUR_AUS = AUS"]] }, // L8
  { satz: "lesemenge", ziel: ["Merge mit neuer Testdatei ohne G10-Zeile: abgelehnt", "Merge ohne G10-Zeile: die Meldung nennt die Datei"], ersetze: [[COMMITMSG, "         node \"$G10_WERKZEUG\" \"$1\"; then", "         true; then"]] }, // L9
  { satz: "lesemenge", ziel: ["Werkzeug fehlt, Merge in stream-beta: gesperrt"], ersetze: [[COMMITMSG, "      exit 1\n      ;;\n  esac", "      exit 0\n      ;;\n  esac"]] }, // MO-101: fehlendes Werkzeug laesst wieder still durch
  { satz: "lesemenge", ziel: ["Gegenwert: Werkzeug fehlt, Merge in einen Paketzweig: geht durch"], ersetze: [[COMMITMSG, "    *\",$G10_ZWEIG,\"*)", "    *)"]] }, // MO-101: Sperre ohne Zweigpruefung
  { satz: "lesemenge", ziel: ["Werkzeug fehlt, Merge in stream-beta im verknuepften Arbeitsbaum: gesperrt"], ersetze: [[COMMITMSG, "G10_MERGE=$(git rev-parse --git-path MERGE_HEAD)", "G10_MERGE=$(git rev-parse --git-common-dir)/MERGE_HEAD"]] }, // MO-101: MERGE_HEAD aus dem gemeinsamen Git-Verzeichnis
  { satz: "lesemenge", ziel: ["Werkzeug fehlt: die Meldung nennt den gesuchten Pfad"], ersetze: [[COMMITMSG, "echo \"  gesucht: $G10_WERKZEUG\" >&2", "echo \"  gesucht: (Hub)\" >&2"]] }, // MO-101: Meldung ohne Pfad
  { satz: "lesemenge", ziel: ["Werkzeug fehlt: die Meldung nennt BENEOS_PROGRAMMING"], ersetze: [[COMMITMSG, "ein anderer Ort wird mit BENEOS_PROGRAMMING=<ordner> gesetzt.", "ein anderer Ort wird anders gesetzt."]] }, // MO-101: Meldung ohne Ausweg
  { satz: "lesemenge", ziel: ["Gegenwert: Werkzeug fehlt, gewoehnlicher Commit: geht durch"], ersetze: [[COMMITMSG, "elif G10_MERGE=$(git rev-parse --git-path MERGE_HEAD) && [ -f \"$G10_MERGE\" ]; then", "elif true; then"]] }, // MO-101: Sperre auch ohne Merge
  { satz: "lesemenge", ziel: ["--schreiben im Wegwerf-Repo endet mit 0", "Status: --schreiben endet mit 0"], ersetze: [[LESEMENGE, "    return 0\n  }\n  if (was === \"--pruefen\") {", "    return 1\n  }\n  if (was === \"--pruefen\") {"]] }, // L10
  { satz: "lesemenge", ziel: ["ein Fremdprozess im Repo macht u unbestimmt", "alter Ausloeser des unbestimmten u vorgemerkt: u laeuft"], ersetze: [[LESEMENGE, "      gruende.add(`git ${sub ?? \"ohne Unterbefehl\"} im Repo`)", "      void 0"]] }, // L11
  { satz: "lesemenge", ziel: ["Datei der Lesemenge vorgemerkt: der Haken ist gruen", "x ohne neue Lesestelle geaendert (liest weiter lokal.txt): der Haken ist gruen"], ersetze: [[LESEMENGE, "    const neuPfade = (neu.lesemenge ?? []).filter((p) => !decktLesen(alt.lesemenge ?? [], p, verfolgt))", "    const neuPfade = (neu.lesemenge ?? []).filter(() => true)"]] }, // L12
  { satz: "lesemenge", ziel: ["Datei der Lesemenge vorgemerkt: x laeuft", "Datei der Lesemenge vorgemerkt: x wird nachgemessen"], ersetze: [[LESEMENGE, "      const p = beruehrt(e.lesemenge ?? [], vorgemerkt)", "      const p = null"]] }, // L13
  { satz: "lesemenge", ziel: ["Datei der Lesemenge vorgemerkt: u laeuft nicht (alter Ausloeser nicht beruehrt)"], ersetze: [[HAKEN, "  git diff --cached --name-only --diff-filter=ACMRDT -- \"$@\" | grep -q .", "  true"]] }, // L14
  { satz: "lesemenge", ziel: ["nur fremde Datei vorgemerkt: der Haken ist gruen", "nur fremde Datei vorgemerkt: keine Sperrklinke", "Karte vorgemerkt, Zahlen unveraendert: der Haken ist gruen", "Karte vorgemerkt, Zahlen unveraendert: keine Sperrklinke"], ersetze: [[LESEMENGE, "    if (headKarte && zahl(indexKarte, feld) > zahl(headKarte, feld)) {", "    if (headKarte && zahl(indexKarte, feld) >= zahl(headKarte, feld)) {"]] }, // L15
  { satz: "lesemenge", ziel: ["x liest zusaetzlich daten/c.txt: die Meldung nennt das Wachstum und den Pfad"], ersetze: [[HAKEN, "    sed -n '1,12p' \"$TMP/befund\" >&2", "    :"]] }, // L16
  { satz: "lesemenge", ziel: ["x ohne neue Lesestelle geaendert: x lief", "x liest zusaetzlich daten/c.txt: der Haken ist rot"], ersetze: [[LESEMENGE, "    if (vorgemerkt.some((v) => v.pfad === satz)) grund = \"Satz vorgemerkt\"", "    if (false) grund = \"Satz vorgemerkt\""]] }, // L17
  { satz: "lesemenge", ziel: ["Probesatz unter der Spur endet mit 0", "die Spur sieht fs.promises.readFile (b.txt)", "Gegenprobe: ohne Abgleich sieht sie fs.promises weiter (b.txt)"], ersetze: [[LESESPUR, "  for (const n of [\"readFile\", \"stat\", \"lstat\", \"access\", \"open\", \"realpath\", \"readlink\"]) wickel(fs.promises, n, (a) => lies(a[0]))", "  for (const n of [\"readFile\", \"stat\", \"lstat\", \"access\", \"open\", \"realpath\", \"readlink\"]) wickel(fs.promises, n, () => { throw new Error(\"Sabotage L18\") })"]] }, // L18
  { satz: "lesemenge", ziel: ["die Spur sieht readdirSync (d/)"], ersetze: [[LESESPUR, "  for (const n of [\"readdirSync\", \"readdir\", \"opendirSync\", \"opendir\"]) wickel(fs, n, (a) => verzeichnis(a[0]))", "  for (const n of [\"readdirSync\", \"readdir\", \"opendirSync\", \"opendir\"]) wickel(fs, n, (a) => void a)"]] }, // L19
  { satz: "lesemenge", ziel: ["die Spur sieht benannter ESM-Import (a.txt)","die Spur sieht gelesene Datei fuer new Function (code.js)","die Spur sieht Lesestelle in new Function (e.txt)","x hat die gemessene Lesemenge daten/a.txt und lokal.txt"], ersetze: [[LESESPUR, "  const LESEN = [\"readFile\", \"exists\", ", "  const LESEN = [\"exists\", "]] }, // L20
  { satz: "lesemenge", ziel: ["die Spur sieht git show :pfad (g.txt)"], ersetze: [[LESEMENGE, "      if (sub === \"show\" || sub === \"cat-file\" || sub === \"rev-parse\") {", "      if (sub === \"cat-file\" || sub === \"rev-parse\") {"]] }, // L21
  { satz: "lesemenge", ziel: ["Gegenprobe: ohne Abgleich fehlt der benannte ESM-Import (a.txt)"], ersetze: [[LESESPUR, "  module.registerHooks({", "  module.syncBuiltinESMExports()\n  module.registerHooks({"]] }, // L22
  { satz: "lesemenge", ziel: ["Merge mit G10-Zeile: geht durch"], ersetze: [[COMMITMSG, "         node \"$G10_WERKZEUG\" \"$1\"; then", "         false; then"]] }, // L23
  { satz: "lesemenge", ziel: ["Merge mit neuer Testdatei ohne G10-Zeile: abgelehnt", "Werkzeug fehlt, Merge in stream-beta: gesperrt"], ersetze: [[COMMITMSG, "G10_ZWEIGE=\"stream-beta,main\"", "G10_ZWEIGE=\"main\""]] }, // L24, seit MO-101 auf der gemeinsamen Zweigliste
  { satz: "lesemenge", ziel: ["Kern ohne waehle: der Haken ist rot"], ersetze: [[WACHE_STRE, "  ROT=$((ROT + 1))\nfi\n\nif waehle \"scripts/cloud-login-kennung.test.mjs\"; then", "  :\nfi\n\nif waehle \"scripts/cloud-login-kennung.test.mjs\"; then"]] }, // L25
  { satz: "lesemenge", ziel: ["Kern mit waehle: der Waechter schweigt"], ersetze: [[WACHE_STRE, "if ! command -v waehle >/dev/null 2>&1; then", "if command -v waehle >/dev/null 2>&1; then"]] }, // L26
  { satz: "lesemenge", ziel: ["[Struktur] der Waechter steht in der vorgemerkten stre.sh"], ersetze: [[WACHE_STRE, "# OHNE waehle LAEUFT KEIN SATZ (MO-086, Kalt-Review).", "# Ohne Auswahl (MO-086, Kalt-Review)."]] }, // L27
  { satz: "lesemenge", ziel: ["die Spur sieht stat mit Rueckruf (h.txt)"], ersetze: [[LESESPUR, "\"exists\", \"stat\", \"lstat\"", "\"exists\", \"lstat\""]] }, // L28
  { satz: "lesemenge", ziel: ["die Spur sieht realpathSync.native (i.txt)"], ersetze: [[LESESPUR, "  for (const n of [\"realpath\", \"realpathSync\"]) wickel(fs[n], \"native\", (a) => lies(a[0]))\n", ""]] }, // L29
  { satz: "lesemenge", ziel: ["die Spur sieht fs.promises.realpath (j.txt)"], ersetze: [[LESESPUR, "\"access\", \"open\", \"realpath\", \"readlink\"]) wickel(fs.promises", "\"access\", \"open\", \"readlink\"]) wickel(fs.promises"]] }, // L30
  { satz: "lesemenge", ziel: ["Probesatz ohne Worker ist bestimmt"], ersetze: [[LESESPUR, "  {\n    const Echt = workerThreads.Worker", "  kind(\"worker_threads.Worker\", [], undefined)\n  {\n    const Echt = workerThreads.Worker"]] }, // L31
  // stre-T-798: Zeitgrenze von --schreiben
  { satz: "lesemenge", ziel: ["--zeitgrenze 2000: der 6-s-Satz ist rot mit Austritt 128", "--zeitgrenze 2000: keine Karte geschrieben"], ersetze: [[LESEMENGE, "    const lauf = messen(wurzel, satz, { zeit })", "    const lauf = messen(wurzel, satz, { zeit: 600000 })"]] }, // L42 Grenze gelesen, aber nicht angewandt
  { satz: "lesemenge", ziel: ["--zeitgrenze abc: Austritt 64 mit Meldung", "--zeitgrenze abc: kein Satz gemessen, keine Karte", "--zeitgrenze 0: Austritt 64 mit Meldung", "--zeitgrenze 1.5: Austritt 64 mit Meldung"], ersetze: [[LESEMENGE, "      console.error(`lesemenge: ${e.message}`)\n      return 64", "      zeit = 600000"]] }, // L43 stiller Rueckfall auf die Vorgabe
  { satz: "lesemenge", ziel: ["--zeitgrenze ohne Wert: Austritt 64 mit Meldung", "--zeitgrenze ohne Wert: kein Satz gemessen, keine Karte"], ersetze: [[LESEMENGE, "(argv[i + 1] ?? \"\")", "(argv[i + 1] ?? null)"]] }, // L44 Schalter ohne Wert faellt auf die Vorgabe
  { satz: "lesemenge", ziel: ["ohne Angabe: die Grenze ist 600000 ms"], ersetze: [["tools/lib/kindlauf.mjs", "betreffkennung: 600000, lesemenge: 600000 }", "betreffkennung: 600000, lesemenge: 300000 }"]] }, // L45 Vorgabe nicht aus kindlauf
  { satz: "lesemenge", ziel: ["ein Worker-Thread macht den Satz unbestimmt"], ersetze: [[LESESPUR, "        kind(\"worker_threads.Worker\", [String(datei)], undefined)\n", ""]] }, // L32
  { satz: "lesemenge", ziel: ["Ordnerform aus ls-files deckt die Datei selbst"], ersetze: [[LESEMENGE, "    const n = m.replace(/\\/$/, \"\")", "    const n = m"]] }, // L33
  { satz: "lesemenge", ziel: ["Abwesenheitsprobe in Dateiform deckt eine Datei darunter"], ersetze: [[LESEMENGE, "    return q === n || q.startsWith(`${n}/`)", "    return q === n || (m.endsWith(\"/\") && q.startsWith(`${n}/`))"]] }, // L34
  { satz: "lesemenge", ziel: ["Gegenwert: tools/a deckt tools/ab nicht"], ersetze: [[LESEMENGE, "    return q === n || q.startsWith(`${n}/`)", "    return q === n || q.startsWith(n)"]] }, // L35
  { satz: "lesemenge", ziel: ["rev-parse <rev>:<pfad> ist eine Lesestelle","die Indexstufe :0: wird abgeschnitten"], ersetze: [[LESEMENGE, "      if (LESENDE_GIT.has(sub) && !(sub === \"rev-parse\" && mitPfad.length)) continue", "      if (LESENDE_GIT.has(sub)) continue"]] }, // L36
  { satz: "lesemenge", ziel: ["die Indexstufe :0: wird abgeschnitten"], ersetze: [[LESEMENGE, "m[2].replace(/^[0-3]:/, \"\")", "m[2]"]] }, // L37
  { satz: "lesemenge", ziel: ["rev-parse ohne Pfad bleibt bestimmt","rev-parse <rev>:<pfad> ist eine Lesestelle"], ersetze: [[LESEMENGE, "      if (sub === \"show\" || sub === \"cat-file\" || sub === \"rev-parse\") {", "      if (sub === \"show\" || sub === \"cat-file\") {"]] }, // L38
  { satz: "lesemenge", ziel: ["git show HEAD ohne Pfad macht unbestimmt"], ersetze: [[LESEMENGE, "        if (sub !== \"rev-parse\" && mitPfad.length === 0 && beweglich.length) gruende.add(", "        if (false) gruende.add("]] }, // L39
  { satz: "lesemenge", ziel: ["Gegenwert: git show <fester Stand> bleibt bestimmt"], ersetze: [[LESEMENGE, "!a.includes(\":\") && !HEX.test(a))", "!a.includes(\":\"))"]] }, // L40
  { satz: "lesemenge", ziel: ["Kern ohne waehle: die Meldung nennt ihn"], ersetze: [[WACHE_STRE, "Kern ohne waehle, die Saetze dieser Wachendatei laufen nicht", "Kern alt, die Saetze dieser Wachendatei laufen nicht"]] }, // L41
  // stre-T-803: Gegenseiten der Zeitgrenze von --schreiben (Grenze genannt,
  // gruener Satz mit Karte, kein Satz bei 0 und 1.5). Marken ab L46, weil
  // 286463f3 auf einem Nachbarzweig L42 bis L45 vergibt.
  { satz: "lesemenge", ziel: ["ohne Angabe: der 6-s-Satz ist gruen und die Karte steht"], ersetze: [[LESEMENGE, "laufGrenze(\"lesemenge\", i < 0 ? null : ", "laufGrenze(\"lesemenge\", i < 0 ? \"2000\" : "]] }, // L46 Vorgabe ohne Schalter zu knapp
  { satz: "lesemenge", ziel: ["--zeitgrenze 2000: die Grenze ist 2000 ms", "--zeitgrenze 30000: die Grenze ist 30000 ms"], ersetze: [[LESEMENGE, "melde(`lesemenge: Grenze je Satz ${zeit} ms`)", "melde(\"lesemenge: Grenze je Satz 600000 ms\")"]] }, // L47 Meldung nennt die Vorgabe statt der Grenze
  { satz: "lesemenge", ziel: ["--zeitgrenze 30000: der 6-s-Satz ist gruen und die Karte steht"], ersetze: [[LESEMENGE, "    const lauf = messen(wurzel, satz, { zeit })", "    const lauf = messen(wurzel, satz, { zeit: Math.min(zeit, 5000) })"]] }, // L48 Grenze still gekappt
  { satz: "lesemenge", ziel: ["--zeitgrenze 1.5: kein Satz gemessen, keine Karte"], ersetze: [[LESEMENGE, "i < 0 ? null : (argv[i + 1] ?? \"\"))", "i < 0 ? null : (argv[i + 1] === undefined ? \"\" : String(Math.round(Number(argv[i + 1])))))"]] }, // L49 Bruch gerundet statt abgewiesen
  { satz: "lesemenge", ziel: ["--zeitgrenze 0: kein Satz gemessen, keine Karte"], ersetze: [[LESEMENGE, "i < 0 ? null : (argv[i + 1] ?? \"\"))", "i < 0 ? null : (argv[i + 1] === \"0\" ? \"1\" : (argv[i + 1] ?? \"\")))"]] }, // L50 Null auf 1 gehoben statt abgewiesen
  // MO-087: drei Formen der Lesemenge (Datei, Auflistung x/, Inhalt x/**) und
  // der Status im Haken. Eine Auflistung loest bei M nicht aus.
  { satz: "lesemenge", ziel: ["Auflistung d/, M an d/x.txt: beruehrt nicht", "Wurzelauflistung, M: beruehrt nicht", "M an liste/a.txt: l laeuft nicht"], ersetze: [[LESEMENGE, "  return menge.filter((m) => !(status === \"M\" && istAuflistung(m))).map(alsPraefix)", "  return menge.map(alsPraefix)"]] }, // L51 Auflistung bei M nicht herausgenommen
  { satz: "lesemenge", ziel: ["Auflistung d/, A d/x.txt: beruehrt", "A liste/neu.txt: l laeuft"], ersetze: [[LESEMENGE, "!(status === \"M\" && istAuflistung(m))", "!((status === \"M\" || status === \"A\") && istAuflistung(m))"]] }, // L52 A wie M behandelt
  { satz: "lesemenge", ziel: ["vorgemerktAus: R bringt den alten Pfad als D und den neuen als A"], ersetze: [[LESEMENGE, "      if (art === \"R\" && alt) aus.push({ pfad: alt, status: \"D\" })\n", ""]] }, // L53 R ohne den alten Pfad
  // cpSync liest die Dateien ueber copyFileSync selbst, k laeuft bei M also
  // auch ohne Inhaltsform; das Ziel ist die Karte, nicht der Lauf.
  { satz: "lesemenge", ziel: ["die Spur sieht cpSync eines Ordners als Inhalt (ks/**)", "k traegt die Inhaltsform kopie/**"], ersetze: [[LESESPUR, "    schreib(ordner ? \"kopie\" : \"lies\", { pfad: p })", "    schreib(ordner ? \"verzeichnis\" : \"lies\", { pfad: p })"]] }, // L54 Ordnerkopie wieder als Auflistung
  { satz: "lesemenge", ziel: ["die Spur sieht fs.cp mit Rueckruf als Inhalt (kr/**)"], ersetze: [[LESESPUR, "[\"cpSync\", \"cp\", \"copyFileSync\", \"copyFile\"]", "[\"cpSync\", \"copyFileSync\", \"copyFile\"]"]] }, // L55 fs.cp mit Rueckruf nicht gewickelt
  { satz: "lesemenge", ziel: ["die Spur sieht fs.copyFile mit Rueckruf (c.txt)"], ersetze: [[LESESPUR, "[\"cpSync\", \"cp\", \"copyFileSync\", \"copyFile\"]", "[\"cpSync\", \"cp\", \"copyFileSync\"]"]] }, // L56 fs.copyFile mit Rueckruf nicht gewickelt
  { satz: "lesemenge", ziel: ["die Spur sieht fs.opendir mit Rueckruf (or/)"], ersetze: [[LESESPUR, "[\"readdirSync\", \"readdir\", \"opendirSync\", \"opendir\"]", "[\"readdirSync\", \"readdir\", \"opendirSync\"]"]] }, // L57 fs.opendir mit Rueckruf nicht gewickelt
  { satz: "lesemenge", ziel: ["k traegt die Inhaltsform kopie/**"], ersetze: [[LESEMENGE, "      menge.add(rel === \".\" ? \"**\" : `${rel}/**`)", "      menge.add(rel === \".\" ? \"\" : `${rel}/`)"]] }, // L58 kopie in der Auswertung als Auflistung
  { satz: "lesemenge", ziel: ["k traegt die Inhaltsform kopie/**", "Gegenwert: eine Ordnerkopie ist keine Auflistung (ks/ fehlt)"], ersetze: [[LESEMENGE, "  const tragend = [...menge].filter((m) => !inhalte.some((k) => k !== m && decktLesen([k], m)))", "  const tragend = [...menge]"]] }, // L59 Lesungen der Kopie selbst bleiben stehen
  { satz: "lesemenge", ziel: ["ls-files -s ohne Pfad: Inhalt **", "ls-files -s -- x/: Inhalt x/**", "ls-files --others --exclude-standard: Inhalt **"], ersetze: [[LESEMENGE, "          ? schalter.some((s) => !NAMEN_LS_FILES.has(s))", "          ? false"]] }, // L60 Inhaltsschalter von ls-files uebersehen
  { satz: "lesemenge", ziel: ["ls-files --others --exclude-standard: Inhalt **"], ersetze: [[LESEMENGE, "\"--full-name\", \"--error-unmatch\"])", "\"--full-name\", \"--error-unmatch\", \"--others\", \"--exclude-standard\"])"]] }, // L61 --others auf der Positivliste
  { satz: "lesemenge", ziel: ["ls-tree HEAD -- x/ ohne --name-only: Inhalt x/**"], ersetze: [[LESEMENGE, "          : !schalter.some((s) => s === \"--name-only\" || s === \"--name-status\") || schalter.some((s) => !NAMEN_LS_TREE.has(s))", "          : schalter.some((s) => !NAMEN_LS_TREE.has(s))"]] }, // L62 ls-tree ohne Namensschalter als Auflistung
  { satz: "lesemenge", ziel: ["rev-parse HEAD:x/: Inhalt x/**", "cat-file -p HEAD:x/: Inhalt x/**"], ersetze: [[LESEMENGE, "          if (ordner && sub !== \"show\") menge.add(`${ordner}**`)", "          if (false) menge.add(`${ordner}**`)"]] }, // L63 Baum-Hash als Auflistung
  { satz: "lesemenge", ziel: ["Gegenwert: show HEAD:x/ bleibt Auflistung x/"], ersetze: [[LESEMENGE, "          if (ordner && sub !== \"show\") menge.add(`${ordner}**`)", "          if (ordner) menge.add(`${ordner}**`)"]] }, // L64 show eines Ordners als Inhalt
  { satz: "lesemenge", ziel: ["cat-file --batch ohne Pfad: Inhalt **"], ersetze: [[LESEMENGE, "        if (sub === \"cat-file\" && args.slice(1).some((a) => a.startsWith(\"--batch\"))) menge.add(\"**\")\n", ""]] }, // L65 cat-file --batch faellt durch
  { satz: "lesemenge", ziel: ["ls-files -- p.json (verfolgt): Auflistung p.json/"], ersetze: [[LESEMENGE, "          menge.add(form(rel === \".\" ? \"\" : `${rel.replace(/\\/$/, \"\")}/`))", "          menge.add(form(rel === \".\" ? \"\" : verfolgt?.has(rel) ? rel : `${rel.replace(/\\/$/, \"\")}/`))"]] }, // L66 Namensabfrage einer verfolgten Datei als Dateiform
  { satz: "lesemenge", ziel: ["abgleich: Auflistung d/, neu gelesen d/a.txt: Wachstum", "abgleich: Auflistung d/, neu Inhalt d/sub/**: Wachstum", "A walk/neu.txt: der Haken ist rot (Lesemenge gewachsen)", "A walk/neu.txt: die Meldung nennt den Satz und die neue Datei", "Gegenwert: abgleich: Wurzelauflistung deckt keine Datei a.txt", "Gegenwert: abgleich: opt/ deckt die Dateilesung opt/z.txt nicht"], ersetze: [[LESEMENGE, "    if (istAuflistung(m)) return istAuflistung(p) && gedeckt([m], p)", "    if (istAuflistung(m)) return gedeckt([m], p)"]] }, // L67 Auflistung deckt Datei- und Inhaltslesungen
  { satz: "lesemenge", ziel: ["M an liste/a.txt: l laeuft nicht"], ersetze: [[LESEMENGE, "vorgemerktAus(gitOder(wurzel, \"\", \"diff\", \"--cached\", \"--name-status\", \"-z\", \"--no-renames\", \"--diff-filter=ACMRDT\"))", "gitOder(wurzel, \"\", \"diff\", \"--cached\", \"--name-only\", \"--no-renames\", \"--diff-filter=ACMRDT\").split(\"\\n\").filter(Boolean)"]] }, // L68 Auswahl ohne Status
  { satz: "lesemenge", ziel: ["l traegt die Auflistung liste/ und daten/eigen.txt", "M an liste/a.txt: l laeuft nicht"], ersetze: [[LESEMENGE, "      menge.add(rel === \".\" ? \"\" : `${rel}/`)\n    } else if (e.art === \"kopie\") {", "      menge.add(rel === \".\" ? \"**\" : `${rel}/**`)\n    } else if (e.art === \"kopie\") {"]] }, // L69 readdir als Inhalt
  { satz: "lesemenge", ziel: ["A liste/neu.txt: der Haken ist gruen (kein Wachstum)", "Gegenwert: abgleich: Auflistung d/ deckt die Auflistung d/sub/"], ersetze: [[LESEMENGE, "    if (istAuflistung(m)) return istAuflistung(p) && gedeckt([m], p)", "    if (istAuflistung(m)) return false"]] }, // L70 Auflistung deckt nichts, jeder Lauf meldet Wachstum
  { satz: "lesemenge", ziel: ["Gegenwert: M an daten/eigen.txt (Dateiform): l laeuft", "M an kopie/a.txt (Inhaltsform): k laeuft", "Gegenwert: Inhalt d/**, M: beruehrt", "Gegenwert: Inhalt **, M: beruehrt", "Gegenwert: Dateiform d/x.txt, M: beruehrt"], ersetze: [[LESEMENGE, "!(status === \"M\" && istAuflistung(m))", "!(status === \"M\")"]] }, // L71 bei M faellt alles heraus
  { satz: "lesemenge", ziel: ["D liste/a.txt: l laeuft", "D des ganzen Ordners opt: o laeuft", "Auflistung d/, D d/x.txt: beruehrt", "Auflistung d/, T d/x.txt (Typwechsel): beruehrt"], ersetze: [[LESEMENGE, "!(status === \"M\" && istAuflistung(m))", "!(status !== \"A\" && status !== null && istAuflistung(m))"]] }, // L72 nur A beruehrt eine Auflistung
  { satz: "lesemenge", ziel: ["Gegenwert: M an kopie/a.txt: l laeuft nicht", "M an liste/a.txt: l laeuft nicht", "Auflistung d/, M an d/x.txt: beruehrt nicht"], ersetze: [[LESEMENGE, "  return menge.filter((m) => !(status === \"M\" && istAuflistung(m))).map(alsPraefix)", "  return menge.map((m) => (status === \"M\" && istAuflistung(m) ? \"\" : m)).map(alsPraefix)"]] }, // L73 Auflistung bei M zur Wurzel aufgeweitet
  { satz: "lesemenge", ziel: ["Gegenwert: Status unbekannt (String): Auflistung beruehrt"], ersetze: [[LESEMENGE, "{ pfad: v, status: null }", "{ pfad: v, status: \"M\" }"]] }, // L74 unbekannter Status als M
  { satz: "lesemenge", ziel: ["Inhalt d/** deckt dd/x.txt nicht"], ersetze: [[LESEMENGE, "    if (gedeckt(fuerStatus(menge, status), pfad)) return pfad", "    if (fuerStatus(menge, status).some((m) => pfad.startsWith(m.replace(/\\/$/, \"\")))) return pfad"]] }, // L75 Praefix ohne Trenner
  { satz: "lesemenge", ziel: ["vorgemerktAus: A, M, D"], ersetze: [[LESEMENGE, "    const pfad = teile[++i]\n", "    const pfad = teile[i + 1]\n"]] }, // L76 Pfad nicht weitergezaehlt
  { satz: "lesemenge", ziel: ["vorgemerktAus: C bringt nur den neuen Pfad als A", "vorgemerktAus: R bringt den alten Pfad als D und den neuen als A"], ersetze: [[LESEMENGE, "      if (neu) aus.push({ pfad: neu, status: \"A\" })", "      if (neu) aus.push({ pfad: neu, status: art })"]] }, // L77 R und C mit Wertung statt A
  { satz: "lesemenge", ziel: ["vorgemerktAus: leerer Text und Status ohne Pfad"], ersetze: [[LESEMENGE, "    if (pfad) aus.push({ pfad, status: art })", "    aus.push({ pfad, status: art })"]] }, // L78 leerer Eintrag gezaehlt
  { satz: "lesemenge", ziel: ["Gegenwert: ls-files -- x/: Auflistung x/", "Gegenwert: ls-tree --name-only HEAD -- x/: Auflistung x/"], ersetze: [[LESEMENGE, "        const form = (ordner) => (inhalt ? `${ordner}**` : ordner)", "        const form = (ordner) => `${ordner}**`"]] }, // L79 jede Namensabfrage als Inhalt
  { satz: "lesemenge", ziel: ["Gegenwert: abgleich: Inhalt d/** deckt d/a.txt"], ersetze: [[LESEMENGE, "    return gedeckt([alsPraefix(m)], p)\n", "    return gedeckt([m], p)\n"]] }, // L80 Inhalt woertlich statt als Praefix
  { satz: "lesemenge", ziel: ["Gegenwert: abgleich: Dateiform tools/kommt-noch deckt tools/kommt-noch/x.mjs"], ersetze: [[LESEMENGE, "    return gedeckt([alsPraefix(m)], p)\n", "    return alsPraefix(m) === p || (m.endsWith(\"/**\") && gedeckt([alsPraefix(m)], p))\n"]] }, // L81 Dateiform deckt nichts darunter
  { satz: "lesemenge", ziel: ["existsSync auf verfolgten Ordner x: Auflistung x/", "existsSync auf verfolgten Unterordner x/u: Auflistung x/u/", "o traegt die Auflistung opt/ (existsSync auf einen Ordner)"], ersetze: [[LESEMENGE, "      if (rel && istOrdner(rel)) menge.add(`${rel}/`)\n      else if (rel) datei(rel)", "      if (rel) datei(rel)"]] }, // L82 Lesen eines verfolgten Ordners als Dateiform
  { satz: "lesemenge", ziel: ["existsSync auf verfolgten Unterordner x/u: Auflistung x/u/"], ersetze: [[LESEMENGE, "i = v.indexOf(\"/\", i + 1)) ordnerMenge.add", "i = -1) ordnerMenge.add"]] }, // L83 nur die oberste Ordnerebene erkannt
  { satz: "lesemenge", ziel: ["rev-parse HEAD:x (verfolgter Ordner ohne /): Inhalt x/**", "Gegenwert: show HEAD:x (verfolgter Ordner ohne /): Auflistung x/"], ersetze: [[LESEMENGE, "(rel.endsWith(\"/\") || istOrdner(rel))", "rel.endsWith(\"/\")"]] }, // L84 git-Ordnerpfad ohne / als Dateiform
  { satz: "lesemenge", ziel: ["Gegenwert: Lesen einer verfolgten Datei y.txt bleibt Dateiform", "Gegenwert: Abwesenheitsprobe auf x/a bleibt Dateiform", "Gegenwert: rev-parse HEAD:y.txt bleibt Dateiform"], ersetze: [[LESEMENGE, "    return ordnerMenge.has(rel)\n", "    return [...verfolgt].some((v) => v.startsWith(rel))\n"]] }, // L85 Ordner als Praefix jedes verfolgten Pfads
  // MO-087 Kalt-Review W1 bis W3, MO-128 (--nur, neuer Satz, Weiche mit realpath)
  { satz: "lesemenge", ziel: ["abgleich: Auflistung opt/ deckt die blosse Form opt, die keine verfolgte Datei ist", "D des ganzen Ordners opt: der Haken ist gruen (kein Wachstum)"], ersetze: [[LESEMENGE, "    if (istAuflistung(m) && p === m.slice(0, -1) && verfolgt && !verfolgt.has(p)) return true\n", ""]] }, // L86 W1 blosse Ordnerform ungedeckt
  { satz: "lesemenge", ziel: ["Gegenwert: abgleich: opt ist eine verfolgte Datei: Wachstum"], ersetze: [[LESEMENGE, " && verfolgt && !verfolgt.has(p)) return true", " && verfolgt) return true"]] }, // L87 W1 deckt auch eine verfolgte Datei
  { satz: "lesemenge", ziel: ["D des ganzen Ordners opt: der Haken ist gruen (kein Wachstum)"], ersetze: [[LESEMENGE, "      const b = abgleich(satz, alt, neu, verfolgt)", "      const b = abgleich(satz, alt, neu)"]] }, // L88 W1 Nachmessung ohne verfolgt
  { satz: "lesemenge", ziel: ["T an daten/t.txt (Typwechsel): t laeuft"], ersetze: [[LESEMENGE, "\"--no-renames\", \"--diff-filter=ACMRDT\"))", "\"--no-renames\", \"--diff-filter=ACMRD\"))"]] }, // L89 W2 T nicht ausgewaehlt
  { satz: "lesemenge", ziel: ["A walk/neu.txt: der Haken nennt --schreiben --nur mit genau diesem Satz"], ersetze: [[LESEMENGE, "    if (gewachsen.length) console.log(", "    if (false) console.log("]] }, // L90 W3 Haken nennt das Kommando nicht
  { satz: "lesemenge", ziel: ["--nur: die Meldung nennt einen gemessenen Satz", "--nur mit unbekanntem Satz: Austritt 64 mit Meldung", "--nur ohne Satz: Austritt 64", "--nur ohne Karte: Austritt 1 mit Meldung"], ersetze: [[LESEMENGE, "    const nur = nurAus(argv)", "    const nur = null"]] }, // L91 W3 --nur ignoriert
  { satz: "lesemenge", ziel: ["--nur: die Eintraege der anderen Saetze bleiben gleich"], ersetze: [[LESEMENGE, "    const karte = { ...alt, ...gemessen }", "    const karte = { ...gemessen }"]] }, // L92 W3 --nur verwirft die anderen Eintraege
  { satz: "lesemenge", ziel: ["--schreiben --nur tools/w.test.mjs: Austritt 0 und w traegt walk/neu.txt", "nach --nur: A walk/neu.txt mit Karte, der Haken ist gruen"], ersetze: [[LESEMENGE, "    const karte = { ...alt, ...gemessen }", "    const karte = { ...gemessen, ...alt }"]] }, // L93 W3 alter Eintrag gewinnt
  { satz: "lesemenge", ziel: ["--nur: die Meldung nennt einen gemessenen Satz"], ersetze: [[LESEMENGE, "    if (nur && !nur.includes(satz)) continue\n", ""]] }, // L94 W3 misst trotz --nur alle
  { satz: "lesemenge", ziel: ["--nur mit unbekanntem Satz: Austritt 64 mit Meldung"], ersetze: [[LESEMENGE, "      if (fremd.length) {", "      if (false) {"]] }, // L95 W3 unbekannter Satz still
  { satz: "lesemenge", ziel: ["--nur mit --zeitgrenze dahinter: Austritt 0 unter der Grenze 30000 ms"], ersetze: [[LESEMENGE, "    if (a.startsWith(\"--\")) break\n", ""]] }, // L96 W3 Schalter als Satzname
  { satz: "lesemenge", ziel: ["--nur ohne Karte: Austritt 1 mit Meldung"], ersetze: [[LESEMENGE, "      if (!k?.saetze) {", "      if (false) {"]] }, // L97 W3 fehlende Karte ohne Meldung
  { satz: "lesemenge", ziel: ["--nur fuer den neuen Satz n: Austritt 0", "--nur fuer den neuen Satz n: Eintrag daten/eigen.txt"], ersetze: [[LESEMENGE, "      const bekannt = new Set(saetze(wurzel, \"platte\")", "      const bekannt = new Set(saetze(wurzel, \"index\")"]] }, // L98 MO-128 neuer Satz nur aus dem Index
  { satz: "lesemenge", ziel: ["ohne Aufruf ueber eine Junction: Austritt 64 wie ueber den echten Pfad"], ersetze: [[LESEMENGE, "echt(process.argv[1]) === echt(fileURLToPath(import.meta.url))", "path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)"]] }, // L99 MO-128 Weiche ohne realpath
  { satz: "lesemenge", ziel: ["ohne Aufruf ueber den echten Pfad: Austritt 64", "ohne Aufruf ueber eine Junction: Austritt 64 wie ueber den echten Pfad"], ersetze: [[LESEMENGE, "--auswahl|--nachmessen <datei>\")\n  return 64\n", "--auswahl|--nachmessen <datei>\")\n  return 0\n"]] }, // L100 MO-128 Aufruf ohne Angabe endet mit 0
  // MO-087 Nachpruefung B1 bis B5
  { satz: "lesemenge", ziel: ["--pruefen nach D des ganzen Ordners opt: kein Befund"], ersetze: [[LESEMENGE, "befunde.push(...abgleich(satz, eingetragen.saetze?.[satz], neu, verfolgt))", "befunde.push(...abgleich(satz, eingetragen.saetze?.[satz], neu))"]] }, // L101 B1 --pruefen ohne verfolgt
  { satz: "lesemenge", ziel: ["[Struktur] jeder abgleich-Aufruf in tools/regression.mjs reicht verfolgt durch (vier Argumente)"], ersetze: [[REGRESSION, "befunde = abgleich(satz, alt, neu, verfolgt)", "befunde = abgleich(satz, alt, neu)"]] }, // L102 B1 Nachtregression ohne verfolgt
  { satz: "lesemenge", ziel: ["T am alten Ausloeser daten/u.txt: u laeuft"], ersetze: [[HAKEN, "  git diff --cached --name-only --diff-filter=ACMRDT -- \"$@\" | grep -q .", "  git diff --cached --name-only --diff-filter=ACMRD -- \"$@\" | grep -q ."]] }, // L103 B2 waehle ohne T
  { satz: "lesemenge", ziel: ["neuer Satz ohne Eintrag: die Meldung nennt --schreiben --nur mit diesem Satz"], ersetze: [[LESEMENGE, "lesemenge.mjs --schreiben --nur ${satz}`)", "lesemenge.mjs --schreiben`)"]] }, // L104 B3 neuer Satz ohne --nur
  { satz: "lesemenge", ziel: ["--nachmessen ohne Spur: kein 'Lesemenge gewachsen'"], ersetze: [[LESEMENGE, "    if (gewachsen.length) console.log(", "    if (befunde.length) console.log("]] }, // L105 B4 Wachstum bei fehlender Spur
  { satz: "lesemenge", ziel: ["--nachmessen ohne Spur: Austritt 1 mit 'Spur fehlt'"], ersetze: [[LESEMENGE, "if (!existsSync(spur)) { befunde.push(", "if (!existsSync(spur)) { void ("]] }, // L106 B4 fehlende Spur still
  { satz: "lesemenge", ziel: ["--nur bei unvorgemerktem Loeschen unter walk/: Austritt 1 mit Meldung"], ersetze: [[LESEMENGE, "    if (abweichend.length) {", "    if (false) {"]] }, // L107 B5 Platte ungeprueft
  { satz: "lesemenge", ziel: ["Gegenwert: unvorgemerkte M an liste/a.txt bei --nur tools/l.test.mjs: Austritt 0"], ersetze: [[LESEMENGE, "beruehrt([satz, ...(e.lesemenge ?? [])], platte)", "beruehrt([satz, ...(e.lesemenge ?? [])], platte.map((v) => v.pfad))"]] }, // L108 B5 Status der Platte verworfen
  { satz: "lesemenge", ziel: ["--pruefen --nur: Austritt 64"], ersetze: [[LESEMENGE, "  if (argv.includes(\"--nur\") && was !== \"--schreiben\") {", "  if (false) {"]] }, // L109 --nur bei --pruefen still ignoriert
  // MO-087 zweite Nachpruefung
  { satz: "lesemenge", ziel: ["Haken ohne Spur: rot mit Kopfzeile 'Nachmessung der Lesemenge' und 'Spur fehlt'", "Haken ohne Spur: kein 'Lesemenge gewachsen'"], ersetze: [[HAKEN, "meld \"pre-commit: ROT  Nachmessung der Lesemenge:\"", "meld \"pre-commit: ROT  Lesemenge gewachsen, nachziehen mit der Zeile Nachziehen:\""]] }, // L110 Kopfzeile des Hakens wieder "gewachsen"
  { satz: "lesemenge", ziel: ["volles --schreiben bei Satzdatei nur auf der Platte geaendert: Austritt 1, Karte unveraendert"], ersetze: [[LESEMENGE, "    if (abweichend.length) {", "    if (nur && abweichend.length) {"]] }, // L111 Platte nur bei --nur geprueft
  { satz: "lesemenge", ziel: ["volles --schreiben bei Satzdatei nur auf der Platte geaendert: Austritt 1, Karte unveraendert", "--nur bei Satzdatei nur auf der Platte geaendert: Austritt 1 mit Meldung"], ersetze: [[LESEMENGE, "beruehrt([satz, ...(e.lesemenge ?? [])], platte)", "beruehrt([...(e.lesemenge ?? [])], platte)"]] }, // L112 Satzdatei nicht in der Pruefmenge
  // ---------------------------------------------------------------- hinweis
  // stre-T-165/T-166: Meldestelle, Kartenschild, Anschlussstellen und Sprachen.
  { satz: "hinweis", ziel: ["zweite Abweisung derselben Sitzung: keine weitere","zweimal offline: keine weitere"], ersetze: [[HINWEIS, "  if (gemeldet.has(grund)) return false\n", "\n"]] },
  { satz: "hinweis", ziel: ["ein unbekannter Grund meldet nichts"], ersetze: [[HINWEIS, "  if (!MELDUNG[grund]) return false", "  if (!MELDUNG[grund]) grund = \"offline\""]] },
  { satz: "hinweis", ziel: ["ein unbekannter Grund stellt kein Schild auf"], ersetze: [[HINWEIS, "  if (!MELDUNG[grund]) return false", "  if (!MELDUNG[grund]) { abgewiesen.add(ohneAbfrage(url)); pruefeSchild(); return false }"]] },
  { satz: "hinweis", ziel: ["Mitspieler: keine Meldung fuer den Zugang","Mitspieler: und keine Meldung"], ersetze: [[HINWEIS, "    if (!globalThis.game?.user?.isGM) return false", "    if (false) return false"]] },
  { satz: "hinweis", ziel: ["erste Abweisung: eine Meldung","die Meldung kommt aus dem Schluessel fuer den Zugang","ohne Video-Hinweis: die allgemeine Meldung kommt"], ersetze: [[HINWEIS, "    if (!globalThis.game?.user?.isGM) return false", "    if (globalThis.game?.user?.isGM) return false"]] },
  { satz: "hinweis", ziel: ["Mitspieler: die Meldung fuer offline","Mitspieler: und zwar die fuer offline"], ersetze: [[HINWEIS, "  if (gemeldet.has(grund)) return false\n", "  if (gemeldet.has(grund)) return false\n  if (!globalThis.game?.user?.isGM) return false\n"]] },
  { satz: "hinweis", ziel: ["Spielleitung: offline meldet auch dort","danach offline: wieder eine Meldung"], ersetze: [[HINWEIS, "  if (gemeldet.has(grund)) return false\n", "  if (gemeldet.has(grund)) return false\n  if (grund === \"offline\" && globalThis.game?.user?.isGM) return false\n"]] },
  { satz: "hinweis", ziel: ["Video-Hinweis schon gezeigt: keine allgemeine Meldung"], ersetze: [[HINWEIS, "    if (videoHinweisKam) {", "    if (false) {"]] },
  { satz: "hinweis", ziel: ["Video-Hinweis schon gezeigt: keine allgemeine Meldung"], ersetze: [[HINWEIS, "export function merkeVideoToast() {\n  videoHinweisKam = true\n}", "export function merkeVideoToast() {\n}"]] },
  { satz: "hinweis", ziel: ["offline bleibt davon unberuehrt"], ersetze: [[HINWEIS, "  if (gemeldet.has(grund)) return false\n", "  if (gemeldet.has(grund)) return false\n  if (videoHinweisKam) return false\n"]] },
  { satz: "hinweis", ziel: ["ohne Video-Hinweis: die allgemeine Meldung kommt","erste Abweisung: eine Meldung"], ersetze: [[HINWEIS, "let videoHinweisKam = false", "let videoHinweisKam = true"]] },
  { satz: "hinweis", ziel: ["ohne Uebersetzung: der englische Rueckfall, nicht der Schluessel"], ersetze: [[HINWEIS, "    if (t && t !== schluessel) return t", "    if (t) return t"]] },
  { satz: "hinweis", ziel: ["ohne Uebersetzung: Platzhalter werden gefuellt"], ersetze: [[HINWEIS, "rueckfall.replace(/\\{(\\w+)\\}/g, (_, k) => String(daten[k] ?? \"\"))", "rueckfall"]] },
  { satz: "hinweis", ziel: ["die Meldung kommt aus dem Schluessel fuer den Zugang","die zweite kommt aus dem Schluessel fuer offline","Mitspieler: und zwar die fuer offline","das Schild nennt den Grund aus dem Schluessel","online: Subscribe fuehrt auf das Patreon der Karten"], ersetze: [[HINWEIS, "    const t = daten ? i18n?.format?.(schluessel, daten) : i18n?.localize?.(schluessel)", "    const t = null"]] },
  { satz: "hinweis", ziel: ["fremde Adresse: kein Schild","eine andere Szene: kein Schild"], ersetze: [[HINWEIS, "streamAdressenVon(scene).find((a) => abgewiesen.has(ohneAbfrage(a))) ?? null", "streamAdressenVon(scene)[0] ?? null"]] },
  { satz: "hinweis", ziel: ["Adresse der Szene, mit Abfrage: Schild da"], ersetze: [[HINWEIS, "const ohneAbfrage = (u) => String(u || \"\").split(\"?\")[0]", "const ohneAbfrage = (u) => String(u || \"\")"]] },
  { satz: "hinweis", ziel: ["das Schild sitzt oben im Bedienfeld"], ersetze: [[HINWEIS, "  const ziel = doc.getElementById?.(\"ui-top\") ?? doc.body", "  const ziel = doc.body"]] },
  { satz: "hinweis", ziel: ["faellt die Verbindung, verschwindet das denied-Schild","offline erscheint das denied-Schild nie","auch nicht beim Neuaufbau"], ersetze: [[HINWEIS, "  if (isOffline()) return null\n  const el", "  const el"], [HINWEIS, "const adresse = isOffline() ? null : schildAdresse(", "const adresse = schildAdresse("]] },
  { satz: "hinweis", ziel: ["online: Subscribe fuehrt auf das Patreon der Karten","der Link oeffnet ein neues Fenster","Kreaturenadresse: Subscribe fuehrt auf das Patreon der Kreaturen"], ersetze: [[HINWEIS, "  const abo = link(doc, patreonFuer(adresse), SCHILD_ABO)\n  el.append(abo)\n", "  const abo = doc.createElement(\"span\")\n"]] },
  { satz: "hinweis", ziel: ["online: Subscribe fuehrt auf das Patreon der Karten","das Patreon der Karten ist eine Konstante"], ersetze: [[HINWEIS, "export const PATREON_KARTEN = \"https://www.patreon.com/c/BeneosBattlemaps\"", "export const PATREON_KARTEN = \"https://www.patreon.com/c/BeneosTokens\""]] },
  { satz: "hinweis", ziel: ["der Link oeffnet ein neues Fenster","Buy oeffnet ein neues Fenster"], ersetze: [[HINWEIS, "  a.target = \"_blank\"\n", ""]] },
  { satz: "hinweis", ziel: ["eine zweite Abweisung der Szene: weiter EIN Schild"], ersetze: [[HINWEIS, "  entferneSchild()\n  // Offline fehlt", "  // Offline fehlt"]] },
  { satz: "hinweis", ziel: ["Mitspieler: das Schild erscheint trotzdem"], ersetze: [[HINWEIS, "      abgewiesen.add(adresse)\n      pruefeSchild()", "      abgewiesen.add(adresse)\n      if (globalThis.game?.user?.isGM) pruefeSchild()"]] },
  { satz: "hinweis", ziel: ["Adresse der Szene, mit Abfrage: Schild da","zurueck zur abgewiesenen Szene: Schild wieder da"], ersetze: [[HINWEIS, "      abgewiesen.add(adresse)\n", "\n"]] },
  { satz: "hinweis", ziel: ["der Abbau haengt an canvasTearDown","canvasTearDown entfernt das Schild"], ersetze: [[HINWEIS, "  globalThis.Hooks?.on?.(\"canvasTearDown\", entferneSchild)\n", "\n"]] },
  { satz: "hinweis", ziel: ["zurueck zur abgewiesenen Szene: Schild wieder da"], ersetze: [[HINWEIS, "  globalThis.Hooks?.on?.(\"canvasReady\", () => pruefeSchild())", "  globalThis.Hooks?.on?.(\"canvasReady\", () => {})"]] },
  { satz: "hinweis", ziel: ["ein zweiter Einbau setzt die Haken nicht doppelt"], ersetze: [[HINWEIS, "  if (eingebaut) return\n", "\n"]] },
  { satz: "hinweis", ziel: ["canvasReady einer sauberen Szene baut ein stehendes Schild ab","faellt die Verbindung, verschwindet das denied-Schild"], ersetze: [[HINWEIS, "  if (!adresse) {\n    entferneSchild()\n    return null\n  }", "  if (!adresse) {\n    return null\n  }"]] },
  { satz: "traeger-ersatz", ziel: ["ein Hinweis an die Spielleitung","Gegenwert: eine abgewiesene Kartendatei fuehrt sie","Gegenwert: ein abgewiesenes Bild bringt die allgemeine Meldung"], ersetze: [[FETCH, "        if (endgueltig && !isControl(url)) meldeAusfall(\"denied\", url)\n", "\n"]] },
  { satz: "traeger-ersatz", ziel: ["kein Hinweis an die Spielleitung"], ersetze: [[FETCH, "        if (endgueltig) meldeVideoAbweisung(url)\n", "        meldeAusfall(\"denied\", url)\n        if (endgueltig) meldeVideoAbweisung(url)\n"]] },
  // stre-T-208: nur die Folge getauscht, Bedingungen unveraendert. Die allgemeine Meldung kommt vor dem Video-Hinweis (E3).
  { satz: "traeger-ersatz", ziel: ["Video abgewiesen: genau ein Hinweis","Video abgewiesen: es ist der Video-Hinweis, keine allgemeine Meldung"], ersetze: [[FETCH, "        if (endgueltig) meldeVideoAbweisung(url)\n", "        if (endgueltig && !isControl(url)) meldeAusfall(\"denied\", url)\n        if (endgueltig) meldeVideoAbweisung(url)\n"]] },
  { satz: "traeger-ersatz", ziel: ["offline: der Abruf bringt die Offline-Meldung"], ersetze: [[FETCH, "  meldeAusfall(\"offline\", url)\n", "\n"]] },
  { satz: "traeger-ersatz", ziel: ["Video abgewiesen: genau ein Hinweis","Video abgewiesen: es ist der Video-Hinweis, keine allgemeine Meldung"], ersetze: [[FETCH, "    merkeVideoToast()\n", "\n"]] },
  // stre-T-208: zwei frueher in hinweis gefuehrte Sabotagen (Klangwache meldet offline, Nachfrage nur online) sind
  // gleichwertig mit den klangwache-Eintraegen weiter unten ("offline: die Meldung ist die fuer offline",
  // "offline waehrend des Ladens: keine Nachfrage") und stehen nur dort.
  { satz: "klangwache", ziel: ["offline: die Meldung ist die fuer offline"], ersetze: [[ONLINE, "m.meldeAusfall(grund, src)", "m.meldeAusfall(\"denied\", src)"]] },
  { satz: "hinweis", ziel: ["[Struktur] die Szenenablehnung nimmt ihren Text aus dem Schluessel"], ersetze: [[ONLINE, "hinweisText(\"BENEOS.Stream.Scene.Offline\"", "hinweisText(\"BENEOS.Stream.Scene.Gone\""]] },
  { satz: "hinweis", ziel: ["[Struktur] kein hart geschriebener Ablehnungstext mehr"], ersetze: [[ONLINE, "      ui.notifications?.warn?.(satz)", "      ui.notifications?.warn?.(satz || \"cannot be loaded, there is no connection\")"]] },
  { satz: "einbau", ziel: ["Modus an: die Meldestelle ist eingebaut und haelt die Meldung im Szenenaufbau zurueck"], ersetze: [[EINSTIEG, "    installStreamHinweis()\n", "\n"]] },
  { satz: "einbau", ziel: ["Gegenwert Modus aus: ohne Einbau meldet sie im Szenenaufbau sofort"], ersetze: [[EINSTIEG, "  installStreamBilder()\n  if (streamMode()) {\n", "  installStreamBilder()\n  installStreamHinweis()\n  if (streamMode()) {\n"]] },
  { satz: "hinweis", ziel: ["[Struktur] kein Patreon-Link in einem Sprachwert"], ersetze: [["lang/en.json", "\"BENEOS.Stream.Notice.MapSubscribe\": \"", "\"BENEOS.Stream.Notice.MapSubscribe\": \"patreon.com/c/ "]] },
  { satz: "hinweis", ziel: ["module.json nennt 14 Sprachdateien (13 Pflichtsprachen und Englisch)"], ersetze: [["module.json", "\"path\": \"lang/it.json\" },\n", "\"path\": \"lang/it.json\" }\n  ],\n  \"_aus\": [\n"]] },
  { satz: "hinweis", ziel: ["lang/en.json: alle neuen Schluessel da","lang/en.json: Scene.Offline nennt den Namen","lang/de.json: alle neuen Schluessel da","lang/de.json: Scene.Offline nennt den Namen","lang/fr.json: alle neuen Schluessel da","lang/fr.json: Scene.Offline nennt den Namen","lang/cs.json: alle neuen Schluessel da","lang/cs.json: Scene.Offline nennt den Namen","lang/ca.json: alle neuen Schluessel da","lang/ca.json: Scene.Offline nennt den Namen","lang/ko.json: alle neuen Schluessel da","lang/ko.json: Scene.Offline nennt den Namen","lang/es.json: alle neuen Schluessel da","lang/es.json: Scene.Offline nennt den Namen","lang/pt-BR.json: alle neuen Schluessel da","lang/pt-BR.json: Scene.Offline nennt den Namen","lang/ja.json: alle neuen Schluessel da","lang/ja.json: Scene.Offline nennt den Namen","lang/zh-TW.json: alle neuen Schluessel da","lang/zh-TW.json: Scene.Offline nennt den Namen","lang/pl.json: alle neuen Schluessel da","lang/pl.json: Scene.Offline nennt den Namen","lang/pt-PT.json: alle neuen Schluessel da","lang/pt-PT.json: Scene.Offline nennt den Namen","lang/it.json: alle neuen Schluessel da","lang/it.json: Scene.Offline nennt den Namen","lang/ru.json: alle neuen Schluessel da","lang/ru.json: Scene.Offline nennt den Namen"], ersetze: [["lang/en.json", "\"BENEOS.Stream.Scene.Offline\": \"", "\"BENEOS.Stream.Scene.Gone\": \""], ["lang/de.json", "\"BENEOS.Stream.Scene.Offline\": \"", "\"BENEOS.Stream.Scene.Gone\": \""], ["lang/fr.json", "\"BENEOS.Stream.Scene.Offline\": \"", "\"BENEOS.Stream.Scene.Gone\": \""], ["lang/cs.json", "\"BENEOS.Stream.Scene.Offline\": \"", "\"BENEOS.Stream.Scene.Gone\": \""], ["lang/ca.json", "\"BENEOS.Stream.Scene.Offline\": \"", "\"BENEOS.Stream.Scene.Gone\": \""], ["lang/ko.json", "\"BENEOS.Stream.Scene.Offline\": \"", "\"BENEOS.Stream.Scene.Gone\": \""], ["lang/es.json", "\"BENEOS.Stream.Scene.Offline\": \"", "\"BENEOS.Stream.Scene.Gone\": \""], ["lang/pt-BR.json", "\"BENEOS.Stream.Scene.Offline\": \"", "\"BENEOS.Stream.Scene.Gone\": \""], ["lang/ja.json", "\"BENEOS.Stream.Scene.Offline\": \"", "\"BENEOS.Stream.Scene.Gone\": \""], ["lang/zh-TW.json", "\"BENEOS.Stream.Scene.Offline\": \"", "\"BENEOS.Stream.Scene.Gone\": \""], ["lang/pl.json", "\"BENEOS.Stream.Scene.Offline\": \"", "\"BENEOS.Stream.Scene.Gone\": \""], ["lang/pt-PT.json", "\"BENEOS.Stream.Scene.Offline\": \"", "\"BENEOS.Stream.Scene.Gone\": \""], ["lang/it.json", "\"BENEOS.Stream.Scene.Offline\": \"", "\"BENEOS.Stream.Scene.Gone\": \""], ["lang/ru.json", "\"BENEOS.Stream.Scene.Offline\": \"", "\"BENEOS.Stream.Scene.Gone\": \""]] },
  { satz: "hinweis", ziel: ["lang/en.json: kein Gedankenstrich in den neuen und geaenderten Werten","lang/de.json: kein Gedankenstrich in den neuen und geaenderten Werten","lang/fr.json: kein Gedankenstrich in den neuen und geaenderten Werten","lang/cs.json: kein Gedankenstrich in den neuen und geaenderten Werten","lang/ca.json: kein Gedankenstrich in den neuen und geaenderten Werten","lang/ko.json: kein Gedankenstrich in den neuen und geaenderten Werten","lang/es.json: kein Gedankenstrich in den neuen und geaenderten Werten","lang/pt-BR.json: kein Gedankenstrich in den neuen und geaenderten Werten","lang/ja.json: kein Gedankenstrich in den neuen und geaenderten Werten","lang/zh-TW.json: kein Gedankenstrich in den neuen und geaenderten Werten","lang/pl.json: kein Gedankenstrich in den neuen und geaenderten Werten","lang/pt-PT.json: kein Gedankenstrich in den neuen und geaenderten Werten","lang/it.json: kein Gedankenstrich in den neuen und geaenderten Werten","lang/ru.json: kein Gedankenstrich in den neuen und geaenderten Werten"], ersetze: [["lang/en.json", "\"BENEOS.Stream.Notice.MapSubscribe\": \"", "\"BENEOS.Stream.Notice.MapSubscribe\": \"\u2014 "], ["lang/de.json", "\"BENEOS.Stream.Notice.MapSubscribe\": \"", "\"BENEOS.Stream.Notice.MapSubscribe\": \"\u2014 "], ["lang/fr.json", "\"BENEOS.Stream.Notice.MapSubscribe\": \"", "\"BENEOS.Stream.Notice.MapSubscribe\": \"\u2014 "], ["lang/cs.json", "\"BENEOS.Stream.Notice.MapSubscribe\": \"", "\"BENEOS.Stream.Notice.MapSubscribe\": \"\u2014 "], ["lang/ca.json", "\"BENEOS.Stream.Notice.MapSubscribe\": \"", "\"BENEOS.Stream.Notice.MapSubscribe\": \"\u2014 "], ["lang/ko.json", "\"BENEOS.Stream.Notice.MapSubscribe\": \"", "\"BENEOS.Stream.Notice.MapSubscribe\": \"\u2014 "], ["lang/es.json", "\"BENEOS.Stream.Notice.MapSubscribe\": \"", "\"BENEOS.Stream.Notice.MapSubscribe\": \"\u2014 "], ["lang/pt-BR.json", "\"BENEOS.Stream.Notice.MapSubscribe\": \"", "\"BENEOS.Stream.Notice.MapSubscribe\": \"\u2014 "], ["lang/ja.json", "\"BENEOS.Stream.Notice.MapSubscribe\": \"", "\"BENEOS.Stream.Notice.MapSubscribe\": \"\u2014 "], ["lang/zh-TW.json", "\"BENEOS.Stream.Notice.MapSubscribe\": \"", "\"BENEOS.Stream.Notice.MapSubscribe\": \"\u2014 "], ["lang/pl.json", "\"BENEOS.Stream.Notice.MapSubscribe\": \"", "\"BENEOS.Stream.Notice.MapSubscribe\": \"\u2014 "], ["lang/pt-PT.json", "\"BENEOS.Stream.Notice.MapSubscribe\": \"", "\"BENEOS.Stream.Notice.MapSubscribe\": \"\u2014 "], ["lang/it.json", "\"BENEOS.Stream.Notice.MapSubscribe\": \"", "\"BENEOS.Stream.Notice.MapSubscribe\": \"\u2014 "], ["lang/ru.json", "\"BENEOS.Stream.Notice.MapSubscribe\": \"", "\"BENEOS.Stream.Notice.MapSubscribe\": \"\u2014 "]] },
  { satz: "hinweis", ziel: ["BENEOS.Stream.Intro.Cost: verspricht nicht mehr, dass offline gezeichnet wird","BENEOS.Stream.Doku.DropBody: verspricht nicht mehr, dass offline gezeichnet wird"], ersetze: [["lang/en.json", "\"BENEOS.Stream.Intro.Cost\": \"", "\"BENEOS.Stream.Intro.Cost\": \"a map still draws. "], ["lang/en.json", "\"BENEOS.Stream.Doku.DropBody\": \"", "\"BENEOS.Stream.Doku.DropBody\": \"the map still draws. "]] },
  { satz: "hinweis", ziel: ["Positivkontrolle: die Strichsuche findet einen Gedankenstrich"], ersetze: [[TEST, "const hatStrich = (t) => STRICHE.some((s) => t.includes(s))", "const hatStrich = (t) => STRICHE.slice(2).some((s) => t.includes(s))"]] },
  // Die allgemeine Meldung wartet waehrend des Szenenaufbaus (Foundry-Test 30003, E3).
  { satz: "hinweis", ziel: ["waehrend des Szenenaufbaus: die allgemeine Meldung wartet","Video kam nach canvasReady: keine allgemeine Meldung","und auch spaeter keine"], ersetze: [[HINWEIS, "    aufbau++\n    szeneLaedt = true\n", "    aufbau++\n"]] },
  { satz: "hinweis", ziel: ["Video kam nach canvasReady: keine allgemeine Meldung","und auch spaeter keine"], ersetze: [[HINWEIS, "  if (videoHinweisKam) {\n    gemeldet.add(\"denied\")", "  if (false) {\n    gemeldet.add(\"denied\")"]] },
  { satz: "hinweis", ziel: ["Aufbau ohne Video-Hinweis: die Meldung kommt, wenn die Videos durch sind","und zwar die fuer den Zugang","der naechste Aufbau meldet nicht noch einmal","das Ende des eigenen Aufbaus meldet"], ersetze: [[HINWEIS, "    szeneLaedt = false\n    meldeWartendes()\n  }\n}", "    szeneLaedt = false\n  }\n}"]] },
  { satz: "hinweis", ziel: ["der naechste Aufbau meldet nicht noch einmal"], ersetze: [[HINWEIS, "  gemeldet.add(grund)\n  try { globalThis.ui", "  try { globalThis.ui"]] },
  { satz: "hinweis", ziel: ["und nur einmal"], ersetze: [[HINWEIS, "  denieWartet = false\n  if (gemeldet.has(\"denied\")) return false", "  if (false) return false"]] },
  { satz: "hinweis", ziel: ["offline meldet auch waehrend des Aufbaus sofort"], ersetze: [[HINWEIS, "  return warne(grund)\n}", "  if (szeneLaedt) return false\n  return warne(grund)\n}"]] },
  { satz: "hinweis", ziel: ["der Rueckfall-Zeitgeber meldet die wartende Meldung"], ersetze: [[HINWEIS, "  if (!denieWartet) return false\n  denieWartet = false", "  return false\n  denieWartet = false"]] },
  // Betreiber-Nachtrag T-165 (Buy, Subscribe, offline getrennt) und Kalt-Review a9acf9e.
  { satz: "hinweis", ziel: ["das Patreon der Kreaturen ist eine Konstante","Kreaturenadresse: Subscribe fuehrt auf das Patreon der Kreaturen"], ersetze: [[HINWEIS, "export const PATREON_TOKEN = \"https://www.patreon.com/c/BeneosTokens\"", "export const PATREON_TOKEN = \"https://www.patreon.com/c/BeneosBattlemaps\""]] },
  { satz: "hinweis", ziel: ["online: Subscribe fuehrt auf das Patreon der Karten","Kreaturenadresse: Subscribe fuehrt auf das Patreon der Kreaturen"], ersetze: [[HINWEIS, "=== \"c\" ? PATREON_TOKEN : PATREON_KARTEN", "=== \"a\" ? PATREON_TOKEN : PATREON_KARTEN"]] },
  { satz: "hinweis", ziel: ["online: das Schild steht"], ersetze: [[HINWEIS, "  if (isOffline()) return null\n  const el", "  return null\n  const el"]] },
  { satz: "traeger-ersatz", ziel: ["Manifest abgewiesen: die Meldestelle fuehrt es nicht"], ersetze: [[FETCH, "if (endgueltig && !isControl(url)) meldeAusfall", "if (endgueltig) meldeAusfall"]] },
  { satz: "hinweis", ziel: ["faellt die Verbindung, verschwindet das denied-Schild"], ersetze: [[HINWEIS, "  onStreamState(() => pruefeSchild())\n", ""]] },
  { satz: "hinweis", ziel: ["[Struktur] der Kaufknopf im Fenster nimmt weiter kaufKnopf(bmapRelease)"], ersetze: [["scripts/cloud-v2/cloud-window-v2.mjs", "      shopUrl: bmapKauf.url,", "      shopUrl: null,"]] },
  { satz: "hinweis", ziel: ["shop_url_kind bundle: dieselbe Beschriftung wie der Kaufknopf"], ersetze: [[HINWEIS, "import { kaufKnopf } from \"../cloud-v2/cloud-kaufknopf.mjs\"", "const kaufKnopf = (r) => ({ url: r?.shop_url || null, isBundle: false })"]] },
  { satz: "hinweis", ziel: ["Release mit Shopprodukt: Buy fuehrt auf shop_url","Buy oeffnet ein neues Fenster","Buy steht vor Subscribe","nach dem Neuaufbau steht Buy wieder da","shop_url_kind bundle: dieselbe Beschriftung wie der Kaufknopf","eindeutiger Kern: Buy kommt"], ersetze: [[HINWEIS, "  ergaenzeKauf(el, abo, releaseVon(adresse))\n", ""]] },
  { satz: "hinweis", ziel: ["Buy steht vor Subscribe"], ersetze: [[HINWEIS, "    abo.remove()\n    el.append(link(doc, kauf.url, kauf.isBundle ? KAUF_BUNDLE : KAUF_PACK), abo)", "    el.append(link(doc, kauf.url, kauf.isBundle ? KAUF_BUNDLE : KAUF_PACK))"]] },
  { satz: "hinweis", ziel: ["die Liste wird je Sitzung nur einmal geholt","und keine Wiederholung"], ersetze: [[HINWEIS, "  if (kaufLaden) return kaufLaden\n", ""]] },
  { satz: "hinweis", ziel: ["ohne shop_url: kein Buy, nie ein toter Link"], ersetze: [[HINWEIS, "    if (!kauf.url) return\n", ""]] },
  { satz: "hinweis", ziel: ["eindeutiger Kern: Buy kommt"], ersetze: [[HINWEIS, " ?? index.kerne.get(index.kern(release))", ""]] },
  { satz: "hinweis", ziel: ["mehrdeutiger Kern: kein Buy"], ersetze: [[HINWEIS, "kerne.set(k, kerne.has(k) ? null : r)", "kerne.set(k, r)"]] },
  { satz: "hinweis", ziel: ["Abruf scheitert: kein Buy, Subscribe bleibt"], ersetze: [[HINWEIS, "    } catch (_) {\n      return null\n    }\n  })()", "    } catch (_) {\n      return kaufIndexAus([{ release_dir: \"beneos_battlemaps_0042\", shop_url: \"https://x.example/p\" }], () => \"\")\n    }\n  })()"]] },
  { satz: "hinweis", ziel: ["ohne Kaufquelle: kein Buy, nur Subscribe"], ersetze: [[HINWEIS, "if (typeof mgr?.listReleases !== \"function\") return null", "if (typeof mgr?.listReleases !== \"function\") return kaufIndexAus([{ release_dir: \"beneos_battlemaps_0042\", shop_url: \"https://x.example/p\" }], k)"]] },
  { satz: "hinweis", ziel: ["MapDenied sagt: nicht berechtigt","MapDenied nennt keine Mitgliedschaft als Ursache"], ersetze: [["lang/en.json", "\"BENEOS.Stream.Notice.MapDenied\": \"You are not entitled", "\"BENEOS.Stream.Notice.MapDenied\": \"Your membership does not include it"]] },
  { satz: "hinweis", ziel: ["Notice.Denied nennt keine Mitgliedschaft als Ursache"], ersetze: [["lang/en.json", "\"BENEOS.Stream.Notice.Denied\": \"Beneos Stream: ", "\"BENEOS.Stream.Notice.Denied\": \"Beneos Stream: your membership expired. "]] },
  { satz: "hinweis", ziel: ["die Offline-Meldung nennt nie fehlende Berechtigung"], ersetze: [["lang/en.json", "\"BENEOS.Stream.Notice.Offline\": \"Beneos Stream: ", "\"BENEOS.Stream.Notice.Offline\": \"Beneos Stream: no access. "]] },
  { satz: "hinweis", ziel: ["die Offline-Ablehnung der Szene nennt nie fehlende Berechtigung"], ersetze: [["lang/en.json", "\"BENEOS.Stream.Scene.Offline\": \"Beneos Stream: ", "\"BENEOS.Stream.Scene.Offline\": \"Beneos Stream: not entitled. "]] },
  { satz: "hinweis", ziel: ["Positivkontrolle: die Ursachensuche findet die Mitgliedschaft"], ersetze: [[TEST, "const URSACHE = /membership|subscri|patreon|\\btier\\b/i", "const URSACHE = /zzz/i"]] },
  // stre-T-166, zweite Foundry-Messung: das Warten endet erst nach dem Nachladen der Videos.
  { satz: "hinweis", ziel: ["canvasReady allein beendet das Warten nicht"], ersetze: [[HINWEIS, "  globalThis.Hooks?.on?.(\"canvasReady\", () => pruefeSchild())", "  globalThis.Hooks?.on?.(\"canvasReady\", () => { pruefeSchild(); szeneLaedt = false; meldeWartendes() })"]] },
  { satz: "hinweis", ziel: ["das Ende eines alten Aufbaus beendet das neue Warten nicht"], ersetze: [[HINWEIS, "    if (n !== aufbau) return\n", ""]] },
  { satz: "hinweis", ziel: ["das Ende eines alten Aufbaus beendet das neue Warten nicht"], ersetze: [[HINWEIS, "    aufbau++\n    szeneLaedt = true\n", "    szeneLaedt = true\n"]] },
  { satz: "hinweis", ziel: ["[Struktur] das Nachladen der Videos beendet das Warten, gebunden an den Aufbau vor dem Nachladen"], ersetze: [[CANVAS, ".finally(fertig)", ""]] },
  { satz: "hinweis", ziel: ["[Struktur] das Nachladen der Videos beendet das Warten, gebunden an den Aufbau vor dem Nachladen"], ersetze: [[CANVAS, "    const fertig = aufbauEnde()\n    fillInVideos().catch((e) => console.warn(\"Beneos Stream | Videos nachladen abgebrochen:\", e)).finally(fertig)", "    fillInVideos().catch((e) => console.warn(\"Beneos Stream | Videos nachladen abgebrochen:\", e)).finally(() => aufbauEnde()())"]] },
  { satz: "hinweis", ziel: ["[Struktur] stream-canvas holt aufbauEnde aus der Meldestelle"], ersetze: [[CANVAS, "import { aufbauEnde } from \"./stream-hinweis.mjs\"", "const aufbauEnde = () => () => {}"]] },
  // stre-T-165, Foundry-Messung: der Kaufindex wartet auf ready, Formen der echten Releaseliste.
  { satz: "hinweis", ziel: ["vor ready: der Manager wird noch nicht geholt", "vor ready: nur Subscribe"], ersetze: [[HINWEIS, "      if (globalThis.game?.ready === false) await new Promise((r) => globalThis.Hooks.once(\"ready\", r))\n", ""]] },
  { satz: "hinweis", ziel: ["nach ready: der Manager wird geholt","nach ready: Buy kommt","und die Liste nur einmal"], ersetze: [[HINWEIS, "        mgr = await globalThis.ensureBeneosScenePacker()\n", ""]] },
  { satz: "hinweis", ziel: ["Suffixfall: beneos_bm_0030_cos_castle_ravenloft_6f_9f findet bm_0030"], ersetze: [[HINWEIS, " ?? index.kerne.get(index.kern(release))", ""]] },
  { satz: "hinweis", ziel: ["beneos_bm_0047b_modular_city_dark findet bm_0047 nicht"], ersetze: [[HINWEIS, "index.kerne.get(index.kern(release))", "index.kerne.get(index.kern(release).replace(/b$/, \"\"))"]] },
  // stre-T-220: der Netzfehler-Hinweis, nur die Spielleitung, einmal je Szene.
  { satz: "hinweis", ziel: ["neue Szene: wieder ein Hinweis"], ersetze: [[HINWEIS, '    gemeldet.delete("netz")\n', '']] },
  { satz: "hinweis", ziel: ["canvasInit setzt offline nicht zurueck"], ersetze: [[HINWEIS, '    gemeldet.delete("netz")\n', '    gemeldet.clear()\n']] },
  { satz: "hinweis", ziel: ["Szenenwechsel ohne Ersatzbild: kein Hinweis"], ersetze: [[HINWEIS, '    gemeldet.delete("netz")\n', '    gemeldet.delete("netz")\n    meldeAusfall("netz")\n']] },
  { satz: "hinweis", ziel: ["Spieler: kein Hinweis, auch nicht in der naechsten Szene"], ersetze: [[HINWEIS, '  if (grund === "netz" && !globalThis.game?.user?.isGM) return false\n', '']] },
  { satz: "hinweis", ziel: ["nach dem Netzfehler-Hinweis meldet offline weiter"], ersetze: [[HINWEIS, '  if (grund === "netz" && !globalThis.game?.user?.isGM) return false\n', '  if (grund === "netz" && !globalThis.game?.user?.isGM) return false\n  if (grund === "netz") gemeldet.add("offline")\n']] },
  { satz: "hinweis", ziel: ["erstes Ersatzbild der Szene: ein Hinweis"], ersetze: [[HINWEIS, '  netz: ["BENEOS.Stream.Notice.NetPlaceholder",', '  netzAus: ["BENEOS.Stream.Notice.NetPlaceholder",']] },
  { satz: "hinweis", ziel: ["der Hinweis kommt aus dem Schluessel fuer den Netzfehler"], ersetze: [[HINWEIS, '  netz: ["BENEOS.Stream.Notice.NetPlaceholder",', '  netz: ["BENEOS.Stream.Notice.Offline",']] },
  { satz: "hinweis", ziel: ["zweites Ersatzbild derselben Szene: kein Hinweis"], ersetze: [[HINWEIS, "  if (gemeldet.has(grund)) return false\n", "\n"]] },
  { satz: "hinweis", ziel: ["ein Netzfehler-Hinweis stellt kein Schild auf"], ersetze: [[HINWEIS, '  if (grund === "denied") {\n    const adresse', '  if (grund === "denied" || grund === "netz") {\n    const adresse']] },
  { satz: "hinweis", ziel: ["lang/de.json: alle neuen Schluessel da"], ersetze: [["lang/de.json", '  "BENEOS.Stream.Notice.NetPlaceholder":', '  "BENEOS.Stream.Notice.NetPlaceholderAlt":']] },
  { satz: "hinweis", ziel: ["der Netzfehler-Hinweis nennt nie fehlende Berechtigung"], ersetze: [["lang/en.json", '"BENEOS.Stream.Notice.NetPlaceholder": "Beneos Stream: some images', '"BENEOS.Stream.Notice.NetPlaceholder": "Beneos Stream: some images you have no access to,']] },
  { satz: "hinweis", ziel: ["der Netzfehler-Hinweis nennt das Neuladen der Welt"], ersetze: [["lang/en.json", 'show a placeholder. Reload the world (F5) to try again."', 'show a placeholder. They will load again once the connection recovers."']] },
  // ---------------------------------------------------------------- klangwache (stre-T-172)
  { satz: "klangwache", ziel: ["Vorbedingung: der Klang laeuft ueber die Wache"], ersetze: [[ONLINE, "  wrapped.__beneosStream = true\n  Sound.prototype.load = wrapped", "  Sound.prototype.load = wrapped"]] },
  { satz: "klangwache", ziel: ["geladener Klang: keine Nachfrage"], ersetze: [[ONLINE, "&& this?.failed && !isOffline()) frageTorNach(src)", "&& !isOffline()) frageTorNach(src)"]] },
  { satz: "klangwache", ziel: ["und keine Meldung"], ersetze: [[ONLINE, "&& this?.failed && !isOffline()) frageTorNach(src)", "&& !isOffline()) meldeKlang(\"denied\", src)"]] },
  { satz: "klangwache", ziel: ["Netzfehler: keine Meldung \"nicht im Zugang\"","503 ohne Kopf: keine Meldung \"nicht im Zugang\"","200 ohne Kopf, trotzdem gescheitert: keine Meldung","abgebrochene Nachfrage: keine Meldung","gescheiterter Klang: genau eine Nachfrage"], ersetze: [[ONLINE, "&& this?.failed && !isOffline()) frageTorNach(src)", "&& this?.failed && !isOffline()) meldeKlang(\"denied\", src)"]] },
  { satz: "klangwache", ziel: ["503 ohne Kopf: keine Meldung \"nicht im Zugang\"","200 ohne Kopf, trotzdem gescheitert: keine Meldung"], ersetze: [[ONLINE, "if (antwort?.headers?.get?.(\"x-beneos-denied\")) meldeKlang(\"denied\", src)", "if (antwort) meldeKlang(\"denied\", src)"]] },
  { satz: "klangwache", ziel: ["und zwar als HEAD"], ersetze: [[ONLINE, "{ method: \"HEAD\", signal:", "{ method: \"GET\", signal:"]] },
  { satz: "klangwache", ziel: ["mit eigener Zeitgrenze","das Signal der Nachfrage stammt aus AbortSignal.timeout"], ersetze: [[ONLINE, "{ method: \"HEAD\", signal: AbortSignal.timeout(KLANG_NACHFRAGE_MS) }", "{ method: \"HEAD\" }"]] },
  { satz: "klangwache", ziel: ["derselbe Klang noch einmal, auch nach gescheiterter Nachfrage: keine zweite"], ersetze: [[ONLINE, "  if (nachgefragt.has(src)) return\n", "\n"]] },
  { satz: "klangwache", ziel: ["derselbe Klang noch einmal, auch nach gescheiterter Nachfrage: keine zweite"], ersetze: [[ONLINE, "  nachgefragt.add(src)\n", "\n"], [ONLINE, ".then((antwort) => { if (antwort", ".then((antwort) => { nachgefragt.add(src); if (antwort"]] },
  { satz: "klangwache", ziel: ["und keine unbehandelte Ablehnung"], ersetze: [[ONLINE, "\n    .catch(() => { /* Leitung, Abbruch oder Zeitgrenze: kein Grund bekannt, also keine Meldung */ })", ""]] },
  { satz: "klangwache", ziel: ["die Nachfrage haelt den Klang nicht auf"], ersetze: [[ONLINE, "&& this?.failed && !isOffline()) frageTorNach(src)", "&& this?.failed && !isOffline()) await frageTorNach(src)"], [ONLINE, "  nachgefragt.add(src)\n  Promise.resolve()", "  nachgefragt.add(src)\n  return Promise.resolve()"]] },
  { satz: "klangwache", ziel: ["und zwar die fuer den Zugang"], ersetze: [[ONLINE, "if (antwort?.headers?.get?.(\"x-beneos-denied\")) meldeKlang(\"denied\", src)", "if (antwort?.headers?.get?.(\"x-beneos-denied\")) meldeKlang(\"offline\", src)"]] },
  { satz: "klangwache", ziel: ["denied-Kopf: genau eine Meldung","und zwar die fuer den Zugang"], ersetze: [[ONLINE, "if (antwort?.headers?.get?.(\"x-beneos-denied\")) meldeKlang(\"denied\", src)", "if (antwort?.headers?.get?.(\"x-beneos-offline\")) meldeKlang(\"denied\", src)"]] },
  { satz: "klangwache", ziel: ["offline waehrend des Ladens: keine Nachfrage"], ersetze: [[ONLINE, "&& this?.failed && !isOffline()) frageTorNach(src)", "&& this?.failed) frageTorNach(src)"]] },
  { satz: "klangwache", ziel: ["offline: keine Nachfrage","offline: die Meldung ist die fuer offline"], ersetze: [[ONLINE, "if (tor && streamEnabled() && isOffline() && src.includes(tor)) {", "if (false) {"], [ONLINE, "&& this?.failed && !isOffline()) frageTorNach(src)", "&& this?.failed) frageTorNach(src)"]] },
  { satz: "klangwache", ziel: ["offline: die Meldung ist die fuer offline"], ersetze: [[ONLINE, "      meldeKlang(\"offline\", src)\n      return this", "      return this"]] },
  { satz: "klangwache", ziel: ["die Nachfrage hat eine Zeitgrenze von 1 bis 10 Sekunden"], ersetze: [[ONLINE, "const KLANG_NACHFRAGE_MS = 5000", "const KLANG_NACHFRAGE_MS = 60000"]] },
  { satz: "klangwache", ziel: ["die Nachfrage hat eine Zeitgrenze von 1 bis 10 Sekunden"], ersetze: [[ONLINE, "const KLANG_NACHFRAGE_MS = 5000", "const KLANG_NACHFRAGE_MS = 100"]] }, // stre-T-208: untere Grenze
  // ---------------------------------------------------------------- vorrat (stre-T-081)
  // Der Vergleich wieder im Adressraum, wie vor stre-T-081.
  { satz: "vorrat", ziel: ["P-A: Zusage mit der Kartenadresse deckt die Datei","P-A: Kennung aus dem Gemeinschaftsvorrat deckt die Datei","P-B: Kennung aus dem Gemeinschaftsvorrat deckt sie","Weltstart: Zusage mit der Kartenadresse deckt sie","Weltstart: Kennung in Kartenform deckt sie"], ersetze: [[FETCH, "  return (gehalten || []).filter(g => !gedecktIn(decke, gehaltenerSchluessel(g, an)))", "  return (gehalten || []).filter(g => !(gedeckt || []).map(adresseNormal).includes(adresseNormal(g.url)))"]] },
  // Der Praefix-Ausweg entfernt, und einmal ohne den Schraegstrich dahinter.
  { satz: "vorrat", ziel: ["P-B: der verwaiste Schluessel ist loesbar"], ersetze: [[FETCH, "  const eigen = u => ours(u) || u.startsWith(`${VORRAT_URSPRUNG}/a/`)", "  const eigen = u => ours(u)"]] },
  { satz: "vorrat", ziel: ["fremder Ursprung wird nicht geloest"], ersetze: [[FETCH, "u.startsWith(`${VORRAT_URSPRUNG}/a/`)", "u.startsWith(VORRAT_URSPRUNG)"]] },
  // Die Traegersuche in der Kennung entfernt (W2).
  { satz: "vorrat", ziel: ["geteilte Kennung mit bekanntem Traeger gibt die /s/-Adresse"], ersetze: [[FETCH, "    if (mitTraeger) return mitTraeger\n", "\n"]] },
  { satz: "pruefsumme", ziel: ["eine vorhandene Pruefsumme bleibt, wenn die Sitzung keine kennt"], ersetze: [[OFFLINE, "  return adresseVonKennung(kennung)\n", "  return \"\"\n"]] },
  // stre-T-208: Die zwei Sabotagen "verwaisteLoesen loest ueber die Adresse statt den Schluessel" und
  // "gehalteneAdressen ohne Schluessel" sind gleichwertige Mutanten. Gemessen: pruefsumme Teil 3b bleibt unter
  // beiden gruen, und der Rueckweg Schluessel, Adresse, Schluessel kommt fuer Karte, /a/-Datei, alten
  // Streamschluessel, Tonstueck und geteilte Datei mit und ohne Traeger zeichengleich zurueck.
  // Legacy, Schalter AUS: Schluesselform, Rueckweg, Abgleich und Filter.
  { satz: "vorrat", ziel: ["Vorratsschluessel der Karte zeichengleich","Vorratsschluessel der /a/-Datei zeichengleich","Vorratsschluessel des Tonstuecks zeichengleich","Karte: der Rueckweg gibt die Toradresse von heute","/a/-Datei: der Rueckweg gibt die Toradresse von heute","Tonstueck: der Rueckweg gibt die Toradresse von heute","Fall A: der Schluessel ist release-frei","Fall A: der Rueckweg gibt eine /s/-Adresse"], ersetze: [[FETCH, "  return `${VORRAT_URSPRUNG}/a/${encodeURIComponent(quelle.release)}", "  return `${VORRAT_URSPRUNG}/k/${encodeURIComponent(quelle.release)}"]] },
  { satz: "vorrat", ziel: ["ohneDeckung wie der alte Abgleich: alles gedeckt","ohneDeckung wie der alte Abgleich: nichts gedeckt","ohneDeckung wie der alte Abgleich: nur die Karte gedeckt","ohneDeckung wie der alte Abgleich: Deckung mit Abfrage und Anker","P-A Gegenwert: ohne Deckung ist sie verwaist","P-B Gegenwert: ohne Deckung ist sie verwaist"], ersetze: [[FETCH, "  return (gehalten || []).filter(g => !gedecktIn(decke, gehaltenerSchluessel(g, an)))", "  return (gehalten || []).filter(g => gedecktIn(decke, gehaltenerSchluessel(g, an)))"]] },
  { satz: "vorrat", ziel: ["eigeneEingaben wie der alte Filter"], ersetze: [[FETCH, "  return [...new Set((urls || []).filter(u => typeof u === \"string\" && eigen(u)))]", "  return (urls || []).filter(u => typeof u === \"string\" && eigen(u))"]] },
  // Kennung zur Adresse: Reihenfolge, fremder Traeger, und der Rueckweg ohne Traeger.
  { satz: "vorrat", ziel: ["Kennung einer Karte gibt die Toradresse wie bisher"], ersetze: [[FETCH, "  return assetUrl(release, variant, pfad)", "  return assetUrl(variant, release, pfad)"]] },
  { satz: "vorrat", ziel: ["Gegenwert: geteilte Kennung ohne Traeger bleibt leer"], ersetze: [[FETCH, "geteilteAdresse(variant, pfad, adressenZuSha.get(variant), abgewieseneTraeger)", "geteilteAdresse(variant, pfad, [...adressenZuSha.values()].flatMap(l => [...l]), abgewieseneTraeger)"]] },
  { satz: "vorrat", ziel: ["Fall B: der Rueckweg laesst den Schluessel stehen"], ersetze: [[FETCH, "return geteilteAdresse(sha, name, adressenZuSha.get(sha), abgewieseneTraeger) || s", "return geteilteAdresse(sha, name, adressenZuSha.get(sha), abgewieseneTraeger) || \"\""]] },
  { satz: "vorrat", ziel: ["Kennung shared ohne Pruefsumme: die Antwort von vorher"], ersetze: [[FETCH, "  return assetUrl(release, variant, pfad)", "  return release === GETEILT_RAUM ? \"\" : assetUrl(release, variant, pfad)"]] },
  // Kalt-Review stre-T-081: Weltstart ohne Pruefsumme, rohe Speicherschluessel, der Zwilling geteilteLuecken.
  { satz: "vorrat", ziel: ["Weltstart: Zusage mit der Kartenadresse deckt sie","Weltstart: Kennung in Kartenform deckt sie"], ersetze: [[FETCH, "  return Boolean(name && decke.namen.has(name))", "  return false"]] },
  { satz: "vorrat", ziel: ["Weltstart Gegenwert: eine andere geteilte Datei deckt sie nicht"], ersetze: [[FETCH, "  return Boolean(name && decke.namen.has(name))", "  return Boolean(name && decke.namen.size > 0)"]] },
  { satz: "vorrat", ziel: ["Weltstart Gegenwert: eine Kartendatei gleichen Namens deckt sie nicht"], ersetze: [[FETCH, "  if (!istGeteilteDatei(pfad)) return \"\"\n", "\n"]] },
  { satz: "vorrat", ziel: ["roher Speicherschluessel (Umzug gescheitert): gedeckt wie vorher"], ersetze: [[FETCH, "  return adresseNormal(vorratsSchluesselBei(adresseNormal(g?.schluessel || g?.url), an))", "  return adresseNormal(g?.schluessel || g?.url)"]] },
  { satz: "vorrat", ziel: ["gewollte Abweichung: Deckung unter frueherem Streamschluessel haelt die Datei"], ersetze: [[FETCH, "  if (/^https?:\\/\\//.test(s)) return adresseNormal(vorratsSchluesselBei(adresseNormal(s), an))", "  if (/^https?:\\/\\//.test(s)) return adresseNormal(s)"]] },
  { satz: "vorrat", ziel: ["AUS: eine gehaltene Karte gilt als gehalten","AN, Pruefsumme bekannt: die /a/-Adresse gilt als gehalten"], ersetze: [[FETCH, "    if (schluessel.has(s)) return true\n", "\n"]] },
  { satz: "vorrat", ziel: ["AN, Weltstart: der Eintrag in Kartenform ist unklar"], ersetze: [[FETCH, "    return name && namen.has(name) ? \"unklar\" : false", "    return name && namen.has(name) ? true : false"]] },
  { satz: "vorrat", ziel: ["Gegenwert: ohne gehaltene Datei fehlt der Eintrag"], ersetze: [[FETCH, "    return name && namen.has(name) ? \"unklar\" : false", "    return name ? \"unklar\" : false"]] },
  // Kalt-Review stre-T-081, Runde 2: die Namensregel nur bei AN, und "unklar" laesst den Vermerk stehen.
  { satz: "vorrat", ziel: ["AUS: ein geteilter Schluessel ist durch die Kartenform nicht gedeckt"], ersetze: [[FETCH, "    const name = an ? ungeloesterGeteilterName(e, s) : \"\"", "    const name = ungeloesterGeteilterName(e, s)"]] },
  { satz: "vorrat", ziel: ["AUS: ein geteilter Schluessel gilt fuer die Kartenform nicht als gehalten"], ersetze: [[FETCH, "    const name = an ? geteilterName(s) : \"\"", "    const name = geteilterName(s)"], [FETCH, "    const name = an ? ungeloesterGeteilterName(eintrag, s) : \"\"", "    const name = ungeloesterGeteilterName(eintrag, s)"]] },
  { satz: "vorrat", ziel: ["[Struktur] geteilteLuecken laesst einen unklaren Eintrag unberuehrt"], ersetze: [[OFFLINE, "    if (stand === \"unklar\") continue\n", "\n"]] },
  { satz: "pruefsumme", ziel: ["geteilteLuecken: die gehaltene Datei verliert ihren Fehlvermerk","geteilteLuecken: genau eine Datei fehlt"], ersetze: [[OFFLINE, "gehaltenePruefung(await gehalteneAdressen())", "gehaltenePruefung([])"]] },
  // ---------------------------------------------------------------- traeger (stre-T-173)
  { satz: "traeger", ziel: ["erster abgewiesen, der zweite wird genommen","zwei Traeger: erst der erste, dann der zweite gefragt","zwei Traeger: die Datei ist geholt","danach nennt der Rueckweg den zweiten Traeger","danach nennt die Kennung den zweiten Traeger"], ersetze: [[SETTINGS, "    if (!abgewiesen?.has?.(`${traeger.release}|${traeger.variant}`)) return adresse\n", "    return adresse\n"]] },
  { satz: "traeger", ziel: ["nur ein Traeger, abgewiesen: es bleibt derselbe","alle abgewiesen: der erste wie vorher, nie leer","ein Traeger: der Rueckweg bleibt beim selben"], ersetze: [[SETTINGS, "    if (!erster) erster = adresse\n  }\n  return erster\n", "    if (!erster) erster = adresse\n  }\n  return \"\"\n"]] },
  { satz: "traeger", ziel: ["ohne Abweisung der erste Traeger"], ersetze: [[SETTINGS, "    if (!abgewiesen?.has?.(`${traeger.release}|${traeger.variant}`)) return adresse\n", "    if (erster && !abgewiesen?.has?.(`${traeger.release}|${traeger.variant}`)) return adresse\n"]] },
  { satz: "traeger", ziel: ["ohne Menge wie vorher der erste"], ersetze: [[SETTINGS, "    if (!abgewiesen?.has?.(", "    if (!(abgewiesen ?? new Set([\"beneos_bm_0113|4k\"])).has("]] },
  { satz: "traeger", ziel: ["der Rueckweg nennt vor der Abweisung den ersten Traeger","ohne Abweisung der erste Traeger"], ersetze: [[SETTINGS, "  let erster = \"\"\n  for (const a of kartenAdressen || []) {", "  let erster = \"\"\n  for (const a of [...(kartenAdressen || [])].reverse()) {"]] },
  { satz: "traeger", ziel: ["zwei Traeger: erst der erste, dann der zweite gefragt","zwei Traeger: die Datei ist geholt","zwei Traeger: kein Fehlschlag gezaehlt","zwei Traeger: sie liegt unter dem geteilten Schluessel"], ersetze: [[FETCH, "if (abgelegt || befund.grund !== \"abgewiesen\" || !merkeTraegerAbweisung(ziel) || !naechste) break", "break"]] },
  { satz: "traeger", ziel: ["danach nennt der Rueckweg den zweiten Traeger","danach nennt die Kennung den zweiten Traeger"], ersetze: [[FETCH, "  abgewieseneTraeger.add(`${t.traeger.release}|${t.traeger.variant}`)\n", "\n"]] },
  { satz: "traeger", ziel: ["danach nennt die Kennung den zweiten Traeger"], ersetze: [[FETCH, "geteilteAdresse(variant, pfad, adressenZuSha.get(variant), abgewieseneTraeger)", "geteilteAdresse(variant, pfad, adressenZuSha.get(variant))"]] },
  { satz: "traeger", ziel: ["danach nennt der Rueckweg den zweiten Traeger"], ersetze: [[FETCH, "geteilteAdresse(sha, name, adressenZuSha.get(sha), abgewieseneTraeger)", "geteilteAdresse(sha, name, adressenZuSha.get(sha))"]] },
  { satz: "traeger", ziel: ["ein Traeger: genau ein Abruf"], ersetze: [[FETCH, "          versucht.add(roh)\n", "          versucht.add(`${roh}|${versucht.size}`)\n"], [FETCH, "  if (!a || !ta || ohne.has(`${ta.release}|${ta.variant}`)) return \"\"\n", "  if (!a || !ta) return \"\"\n"], [FETCH, "  if (a === roh || versucht?.has(a) || !ours(a)) return \"\"\n", "  if (versucht?.size > 2 || !ours(a)) return \"\"\n"]] },
  { satz: "traeger", ziel: ["ein Traeger: Fehlschlag wie vorher","ein Traeger: Grund abgewiesen wie vorher"], ersetze: [[FETCH, "        if (abgelegt) {", "        if (abgelegt || versucht.size > 0) {"]] },
  // stre-T-208: frueher Strukturprobe in `traeger`, jetzt am echten Abrufersatz gefahren.
  { satz: "traeger-ersatz", ziel: ["Abruf abgewiesen: der Rueckweg nennt den zweiten Traeger"], ersetze: [[FETCH, "        // Sitzung, der Rueckweg nimmt danach den naechsten (stre-T-173).\n        merkeTraegerAbweisung(url)\n", "\n"]] },
  { satz: "traeger-ersatz", ziel: ["Abruf angenommen: der Rueckweg bleibt beim ersten Traeger"], ersetze: [[FETCH, "      } else if (response.headers.get(\"x-beneos-denied\")) {", "      } else if (merkeTraegerAbweisung(url) && false) {\n      } else if (response.headers.get(\"x-beneos-denied\")) {"]] },
  // ---------------------------------------------------------------- pruefsumme (stre-T-174)
  { satz: "pruefsumme", ziel: ["gleicher Name, fremde Pruefsumme: wird geloest","Adresse mit Pruefsumme: fremde Pruefsumme wird geloest"], ersetze: [[FETCH, "    if (genau) { decke.schluessel.add(genau); continue }\n", "    if (genau) decke.schluessel.add(genau)\n"]] },
  { satz: "pruefsumme", ziel: ["gleiche Pruefsumme: bleibt","geteilteLuecken, mit Pruefsumme und eigen gehalten: gehalten"], ersetze: [[FETCH, "  return name ? schluesselVonKennung(GETEILT_RAUM, sha, name) : \"\"", "  return name ? schluesselVonKennung(GETEILT_RAUM, sha, `${name}x`) : \"\""]] },
  { satz: "pruefsumme", ziel: ["Alteintrag ohne Pruefsumme, gleicher Name: bleibt wie vorher","Eintrag mit unbrauchbarer Pruefsumme gilt als Alteintrag: bleibt"], ersetze: [[FETCH, "    if (name) decke.namen.add(name)\n  }\n  return decke\n", "  }\n  return decke\n"]] },
  { satz: "pruefsumme", ziel: ["Eintrag mit unbrauchbarer Pruefsumme gilt als Alteintrag: bleibt"], ersetze: [[FETCH, "  return /^[a-f0-9]{64}$/.test(s) ? s : \"\"", "  return s"]] },
  { satz: "pruefsumme", ziel: ["Datei unter dem Kartenschluessel aus der AUS-Zeit: bleibt","AUS, Kartenschluessel: mit Pruefsumme wie ohne"], ersetze: [[FETCH, "    const s = deckungsSchluessel(e, an)\n    decke.schluessel.add(s)\n", "    const s = deckungsSchluessel(e, an)\n    if (!sha) decke.schluessel.add(s)\n"]] },
  { satz: "pruefsumme", ziel: ["AUS, geteilter Schluessel: mit Pruefsumme wie ohne"], ersetze: [[FETCH, "    const genau = an ? schluesselMitSumme(e, sha) : \"\"", "    const genau = schluesselMitSumme(e, sha)"]] },
  { satz: "pruefsumme", ziel: ["geteilteLuecken, mit Pruefsumme und nur fremd gehalten: fehlt"], ersetze: [[FETCH, "    if (genau) return schluessel.has(genau)\n", "\n"]] },
  { satz: "pruefsumme", ziel: ["geteilteLuecken, Alteintrag ohne Pruefsumme: unklar wie vorher"], ersetze: [[FETCH, "    return name && namen.has(name) ? \"unklar\" : false", "    return name && namen.has(name) ? true : false"]] },
  { satz: "pruefsumme", ziel: ["AUS, Kartenschluessel: geteilteLuecken mit Pruefsumme wie ohne"], ersetze: [[FETCH, "    if (schluessel.has(s)) return true\n    // Mit Pruefsumme", "    if (!sha && schluessel.has(s)) return true\n    // Mit Pruefsumme"]] },
  { satz: "pruefsumme", ziel: ["AUS, geteilter Schluessel: geteilteLuecken mit Pruefsumme wie ohne"], ersetze: [[FETCH, "    const genau = an ? schluesselMitSumme(eintrag, sha) : \"\"", "    const genau = schluesselMitSumme(eintrag, sha)"]] },
  { satz: "pruefsumme", ziel: ["bekannte Pruefsumme wird mitgeschrieben"], ersetze: [[OFFLINE, "    const sha = pruefsummeVon(url) || (", "    const sha = ("]] },
  { satz: "pruefsumme", ziel: ["eine vorhandene Pruefsumme bleibt, wenn die Sitzung keine kennt"], ersetze: [[OFFLINE, "    const sha = pruefsummeVon(url) || (/^[a-f0-9]{64}$/.test(String(alt || \"\")) ? String(alt) : \"\")", "    const sha = pruefsummeVon(url)"]] },
  { satz: "pruefsumme", ziel: ["eine vorhandene Pruefsumme bleibt, wenn die Sitzung keine kennt"], ersetze: [[OFFLINE, "        ...(vorrat[g.url]?.sha ? { sha: vorrat[g.url].sha } : {}) }\n", "        }\n"]] },
  { satz: "pruefsumme", ziel: ["eine kaputte Pruefsumme wird nicht geschrieben"], ersetze: [[OFFLINE, "(/^[a-f0-9]{64}$/.test(String(alt || \"\")) ? String(alt) : \"\")", "String(alt || \"\")"]] },
  { satz: "pruefsumme", ziel: ["der Schluessel des Eintrags bleibt die Kennung"], ersetze: [[OFFLINE, "    sauber[kennungVon(url) || url] = sha ? { ...rest, sha } : rest\n", "    sauber[url] = sha ? { ...rest, sha } : rest\n"]] },
  { satz: "pruefsumme", ziel: ["Vorbedingung: die Zusage gelingt"], ersetze: [[OFFLINE, "    const { sha: alt, ...rest } = e\n", "    const { sha: alt, ...rest } = null\n"]] },
  { satz: "pruefsumme", ziel: ["[Struktur] verwaisteLoesen deckt den Gemeinschaftsvorrat ueber deckungDesVorrats"], ersetze: [[OFFLINE, "    for (const d of deckungDesVorrats(liesGeteilt())) gedeckt.add(d)\n", "    for (const u of Object.keys(liesGeteilt())) gedeckt.add(adresseNormal(u))\n"]] },
  { satz: "pruefsumme", ziel: ["[Struktur] geteilteLuecken fragt mit dem Eintrag"], ersetze: [[OFFLINE, "istGehalten(deckungDesVorrats({ [url]: e })[0])", "istGehalten(url)"]] },
  { satz: "pruefsumme", ziel: ["verwaisteLoesen: zwei Dateien ohne Zusage werden geloest","verwaisteLoesen: die Kartendatei ohne Zusage ist nicht mehr gehalten","verwaisteLoesen: die geteilte Datei ohne Traeger ist nicht mehr gehalten"], ersetze: [[OFFLINE, "  const erg = await offlineFreigeben(verwaist.map(v => v.schluessel || v.url))", "  const erg = await offlineFreigeben([])"]] },
  { satz: "pruefsumme", ziel: ["verwaisteLoesen Gegenwert: die zugesagte Kartendatei bleibt gehalten"], ersetze: [[OFFLINE, "      for (const u of (e.urls || [])) gedeckt.add(adresseNormal(u))\n", "\n"]] },
  { satz: "pruefsumme", ziel: ["geteilteLuecken Gegenwert: die nicht gehaltene Datei wird als fehlend vermerkt"], ersetze: [[OFFLINE, "    if (!e.fehlt) { e.fehlt = true; geaendert++ }\n", "\n"]] },
  // ---------------------------------------------------------------- traeger-ersatz (stre-T-173, Kalt-Review cab0a2e)
  // Der Rueckfall am echten Abrufersatz: eine nicht endgueltige Abweisung meldet
  // nichts an den Kunden, eine endgueltige wie vorher, und der Abfrageteil
  // fuehrt nicht zu einem zweiten Abruf desselben Traegers.
  { satz: "traeger-ersatz", ziel: ["kein Hinweis an die Spielleitung","keine Konsolenzeile 'kein Material'"], ersetze: [[FETCH, "        const endgueltig = !leiserVersuch.has(ohneAbfrage(url))\n", "        const endgueltig = true\n"]] },
  { satz: "traeger-ersatz", ziel: ["kein Hinweis an die Spielleitung","keine Konsolenzeile 'kein Material'"], ersetze: [[FETCH, "          if (naechste) leiserVersuch.add(roh)\n", "\n"]] },
  { satz: "traeger-ersatz", ziel: ["ein Hinweis an die Spielleitung","eine Konsolenzeile fuer den Traeger"], ersetze: [[FETCH, "        const endgueltig = !leiserVersuch.has(ohneAbfrage(url))\n", "        const endgueltig = false\n"]] },
  { satz: "traeger-ersatz", ziel: ["erst der erste, dann der zweite gefragt","die Datei ist geholt","kein Fehlschlag gezaehlt","sie liegt unter dem geteilten Schluessel"], ersetze: [[FETCH, "if (abgelegt || befund.grund !== \"abgewiesen\" || !merkeTraegerAbweisung(ziel) || !naechste) break", "break"]] },
  { satz: "traeger-ersatz", ziel: ["genau ein Abruf"], ersetze: [[FETCH, "          versucht.add(roh)\n", "          versucht.add(`${roh}|${versucht.size}`)\n"], [FETCH, "  if (!a || !ta || ohne.has(`${ta.release}|${ta.variant}`)) return \"\"\n", "  if (!a || !ta) return \"\"\n"], [FETCH, "  if (a === roh || versucht?.has(a) || !ours(a)) return \"\"\n", "  if (versucht?.size > 2 || !ours(a)) return \"\"\n"]] },
  { satz: "traeger-ersatz", ziel: ["ein Traeger: Fehlschlag mit Grund abgewiesen","mit Abfrageteil: Fehlschlag mit Grund abgewiesen"], ersetze: [[FETCH, "        if (abgelegt) {", "        if (abgelegt || versucht.size > 0) {"]] },
  { satz: "traeger-ersatz", ziel: ["genau ein Abruf, auch mit Abfrageteil"], ersetze: [[FETCH, "          const roh = ohneAbfrage(ziel)\n", "          const roh = ziel\n"], [FETCH, "  if (!a || !ta || ohne.has(`${ta.release}|${ta.variant}`)) return \"\"\n", "  if (!a || !ta) return \"\"\n"], [FETCH, "  if (a === roh || versucht?.has(a) || !ours(a)) return \"\"\n", "  if (a === url || versucht?.has(a) || !ours(a)) return \"\"\n"]] },
  // ----------------------------------------------------------- offline-geteilt
  { satz: "offline-geteilt", ziel: ["Kartenadresse liefert die gehaltenen Bytes","Kartenadresse mit Abfrageteil liefert sie auch","offlineGehalten meldet sie als gehalten","Alteintrag in Adressform traegt die Pruefsumme genauso","eigene und geteilte zusammen gehalten","alleImSpeicher findet die geteilte Datei","nichtGehalten nennt nur die fehlende Variante"], ersetze: [[FETCH, "  const schluessel = gehaltenerGeteilterSchluessel(url, gespeicherterVorrat)\n", "  const schluessel = \"\"\n"]] },
  { satz: "offline-geteilt", ziel: ["Manifest mit neuer Pruefsumme: keine alten Bytes","Manifest mit neuer Pruefsumme: nicht gehalten","Manifest mit neuer Pruefsumme, mit Abfrageteil: keine alten Bytes","Manifest geladen, Deckel erreicht: keine alten Bytes"], ersetze: [[FETCH, "  if (manifestGeladen.has(`${t.release}|${t.variant}`)) return \"\"\n", "\n"]] },
  { satz: "offline-geteilt", ziel: ["Manifest geladen, Deckel erreicht: keine alten Bytes"], ersetze: [[FETCH, "  if (manifestGeladen.has(`${t.release}|${t.variant}`)) return \"\"\n", "  if (shaZuAdresse.has(roh)) return \"\"\n"]] },
  { satz: "offline-geteilt", ziel: ["abgelaufener Alteintrag verdeckt die gehaltene Kopie nicht","abgelaufener Alteintrag: alleImSpeicher findet die gehaltene Kopie","abgelaufener Alteintrag: offlineGehalten meldet gehalten"], ersetze: [[FETCH, "  if (!an || hit?.headers.get(KEEP_HEADER)) return hit\n", "  if (hit || !an) return hit\n"]] },
  { satz: "zusage", ziel: ["die schon gehaltene geteilte Datei bekommt einen Eintrag fuer B"], ersetze: [[OFFLINE, "      if (!e && schonGehalten.has(g)) e = vorrat[g.url] = { bytes: Number(g.bytes) || 0, karten: [] }\n", "\n"]] },
  { satz: "zusage", ziel: ["Loesen von B laesst die Datei gehalten, die C noch braucht"], ersetze: [[OFFLINE, "  const loesen = frei.filter(u => !bleibt.has(vorratsSchluessel(u)))\n", "  const loesen = frei\n"]] },
  { satz: "zusage", ziel: ["dieselbe Ablage zaehlt im Stand einmal"], ersetze: [[OFFLINE, "    if (!je.has(s)) je.set(s, e)\n", "    je.set(`${s}|${je.size}`, e)\n"]] },
  { satz: "offline-geteilt", ziel: ["frisch, aber nicht gehalten: kein Treffer"], ersetze: [[FETCH, "  return geteilt?.headers.get(KEEP_HEADER) ? geteilt : hit\n", "  return geteilt || hit\n"]] },
  { satz: "offline-geteilt", ziel: ["Pruefsumme in falscher Form: kein Treffer"], ersetze: [[FETCH, "    if (sha) return schluesselVonKennung(GETEILT_RAUM, sha, name)\n", "    if (e?.sha) return schluesselVonKennung(GETEILT_RAUM, String(e.sha), name)\n"]] },
  { satz: "offline-geteilt", ziel: ["andere Variante, gleicher Name: kein Treffer","andere Variante, gleicher Name: nicht gehalten","nichtGehalten nennt nur die fehlende Variante"], ersetze: [[FETCH, "    if (kennung !== gesucht) continue\n", "    if (kennung.split(\"/\").pop() !== name) continue\n"]] },
  { satz: "offline-geteilt", ziel: ["AUS: offlineGehalten meldet die geteilte Datei nicht","AUS: alleImSpeicher findet die geteilte Datei nicht","AUS: nichtGehalten nennt die geteilte Datei"], ersetze: [[FETCH, "  if (!an || hit?.headers.get(KEEP_HEADER)) return hit\n", "  if (hit?.headers.get(KEEP_HEADER)) return hit\n"]] },
  { satz: "offline-geteilt", ziel: ["offlineFreigeben loest ueber die Kartenadresse nichts","unter dem Kartenschluessel entsteht keine Kopie"], ersetze: [[FETCH, "      const hit = await vMatch(store, url, { ignoreSearch: true })\n      if (!hit || !hit.headers.get(KEEP_HEADER)) continue\n", "      const hit = await vMatchLesen(store, url, { ignoreSearch: true }, true)\n      if (!hit || !hit.headers.get(KEEP_HEADER)) continue\n"]] },
  { satz: "offline-geteilt", ziel: ["Kartenadresse liefert die gehaltenen Bytes","Kartenadresse mit Abfrageteil liefert sie auch"], ersetze: [[FETCH, "    const hit = await vMatchLesen(store, url, { ignoreSearch: true }, an)\n    if (!hit) return null\n", "    const hit = await vMatchLesen(store, url, { ignoreSearch: true })\n    if (!hit) return null\n"]] },
  { satz: "offline-geteilt", ziel: ["eigene Datei der Karte bleibt erreichbar","Manifest mit gleicher Pruefsumme: dieselben Bytes","Manifest mit gleicher Pruefsumme: gehalten"], ersetze: [[FETCH, "  const hit = await store.match(vorratsSchluesselBei(url, an), opts)\n", "  const hit = an ? undefined : await store.match(vorratsSchluesselBei(url, an), opts)\n"]] },
  { satz: "offline-geteilt", ziel: ["AUS: die eigene Datei bleibt gehalten"], ersetze: [[FETCH, "  if (!an || hit?.headers.get(KEEP_HEADER)) return hit\n", "  if (!an) return undefined\n  if (hit?.headers.get(KEEP_HEADER)) return hit\n"]] },
  { satz: "offline-geteilt", ziel: ["Eintrag ohne Pruefsumme: kein Treffer","andere Variante, gleicher Name: kein Treffer"], ersetze: [[FETCH, "  if (!schluessel) return hit\n", "  if (!schluessel) {\n    const name = routenName(ohneAbfrage(url))\n    for (const r of await store.keys()) if (geteilterName(r.url) === name) return store.match(r.url, opts)\n    return hit\n  }\n"]] },
  { satz: "offline-geteilt", ziel: ["der nicht gehaltene Eintrag bleibt liegen"], ersetze: [[FETCH, "  return geteilt?.headers.get(KEEP_HEADER) ? geteilt : hit\n", "  if (geteilt && !geteilt.headers.get(KEEP_HEADER)) await store.delete(schluessel, opts)\n  return geteilt?.headers.get(KEEP_HEADER) ? geteilt : hit\n"]] },

  // ------------------------------------------------------- offline-kreatur (stre-T-839)
  { satz: "offline-kreatur", ziel: ["die Kreatur der Szene ist gehalten","die Kreatur steht im Gemeinschaftsvorrat mit der Karte als Besitzer","die Draufsicht der Kreatur ist gehalten","die Kreatur der Szenerie ist gehalten","Wolf Token 1234","der Wolf hat zwei Besitzer","der Wolf der zweiten Karte auch"], ersetze: [[OFFLINE, "    ...kreaturenDerKarte(liste).filter(u => !schonGenannt.has(u))", "    ...[].filter(u => !schonGenannt.has(u))"]] },
  { satz: "offline-kreatur", ziel: ["die Kreaturliste der Szene nennt nur Toradressen","eine Karte mit nur oertlichem Token: keine Kreaturbytes"], ersetze: [[OFFLINE, "    if (!leinwand.includes(host)) return\n    const t = zerlegeAdresse(leinwand)\n    if (t?.raum !== \"kreatur\" || !t.pfad) return\n", "    const t = zerlegeAdresse(leinwand)\n    if (t?.raum !== \"kreatur\" || !t.pfad) { raus.add(leinwand); return }\n"]] },
  { satz: "offline-kreatur", ziel: ["das Bild im Ring ist gehalten"], ersetze: [[OFFLINE, "    nimm(token?.ring?.subject?.texture)\n", "\n"]] },
  { satz: "offline-kreatur", ziel: ["die Zusage gelingt","die zweite Zusage gelingt"], ersetze: [[OFFLINE, "    nimm(token?.ring?.subject?.texture)\n", "    nimm(token.ring.subject.texture)\n"]] },
  { satz: "offline-kreatur", ziel: ["die Draufsicht der Kreatur ist gehalten","die Draufsicht steht mit Besitzer im Vorrat","ihre Draufsicht ebenso","Wolf Draufsicht 5678","Nachziehen meldet die geholten Dateien"], ersetze: [[OFFLINE, "const KREATUR_ANSICHTEN = [[\"-token.webp\", \"-top.webp\"], [\"-top.webp\", \"-token.webp\"]]\n", "const KREATUR_ANSICHTEN = []\n"]] },
  { satz: "offline-kreatur", ziel: ["die Kreatur der Szenerie ist gehalten","ihre Draufsicht ebenso","Baer Token 2000"], ersetze: [[OFFLINE, "    for (const u of kreaturAdressenVon(szene)) raus.add(u)\n  }\n", "    for (const u of kreaturAdressenVon(szene)) raus.add(u)\n    break\n  }\n"]] },
  { satz: "offline-kreatur", ziel: ["und Bytes"], ersetze: [[OFFLINE, "  const bytes = new Map(urls.map(u => [u, Number(jeDatei[u]) || 0]))\n", "  const bytes = new Map(urls.map(u => [u, Number(erg?.bytes) || 0]))\n"]] },
  { satz: "offline-kreatur", ziel: ["Wolf Token 1234","Wolf Draufsicht 5678","Baer Token 2000"], ersetze: [[OFFLINE, "Number(g.bytes) || Number(jeDatei[g.url]) || 0", "Number(g.bytes) || 0"]] },
  { satz: "offline-kreatur", ziel: ["Wolf Draufsicht 5678"], ersetze: [[FETCH, "          ergebnis.jeDatei[url] = Number(antwort.headers.get(\"content-length\") || 0)\n          ergebnis.bytes += ergebnis.jeDatei[url]\n", "          ergebnis.bytes += Number(antwort.headers.get(\"content-length\") || 0)\n          ergebnis.jeDatei[url] = ergebnis.bytes\n"]] },
  { satz: "offline-kreatur", ziel: ["pruefeVorrat meldet die Karte weiter vollstaendig"], ersetze: [[OFFLINE, "    for (const g of treffer.geteilt) raus.add(adresseVon(g) || g)\n  }\n  return [...raus]\n}\n", "    for (const g of treffer.geteilt) raus.add(adresseVon(g) || g)\n  }\n  for (const u of kreaturenDerKarte(e.urls)) raus.add(u)\n  return [...raus]\n}\n"]] },
  { satz: "offline-kreatur", ziel: ["die Kreatur einer nicht gehaltenen Karte bleibt ungehalten","kein Eintrag im Vorrat","Nachziehen nennt den Grund"], ersetze: [[OFFLINE, "  if (!karten.length) return { geholt: 0, grund: \"nicht-zugesagt\" }\n", "\n"]] },
  { satz: "offline-kreatur", ziel: ["die Kreatur einer nicht gehaltenen Karte bleibt ungehalten","kein Eintrag im Vorrat","Nachziehen nennt den Grund"], ersetze: [[OFFLINE, "    .filter(e => (e.urls || []).some(u => szenenDateien.has(kennungVon(u))))\n", "\n"]] },
  { satz: "offline-kreatur", ziel: ["Nachziehen haelt die neue Kreatur","mit Besitzer","und Bytes","Nachziehen meldet die geholten Dateien","der Dachs liegt wieder"], ersetze: [[OFFLINE, "  const { bytes } = await kreaturenHolen(zuHolen)\n", "  const bytes = new Map()\n"]] },
  { satz: "offline-kreatur", ziel: ["mit Besitzer"], ersetze: [[OFFLINE, "    e.karten = [...new Set([...(e.karten || []), ...karten])]\n", "\n"]] },
  { satz: "offline-kreatur", ziel: ["die Kreatur steht im Gemeinschaftsvorrat mit der Karte als Besitzer","die Draufsicht steht mit Besitzer im Vorrat","der Wolf hat zwei Besitzer","nach der ersten Freigabe liegt der Wolf noch"], ersetze: [[OFFLINE, "      if (!e) continue\n      e.karten = [...new Set([...(e.karten || []), meineId])]\n", "      if (!e || g.url.includes(\"beneos_ct_\")) continue\n      e.karten = [...new Set([...(e.karten || []), meineId])]\n"]] },
  { satz: "offline-kreatur", ziel: ["der nachgezogene Dachs steht nach der Zusage im Vorrat"], ersetze: [[OFFLINE, "    const nunGehalten = []\n", "    const frueh = liesGeteilt()\n    const nunGehalten = []\n"], [OFFLINE, "    const vorrat = liesGeteilt()\n    for (const g of nunGehalten) {\n", "    const vorrat = frueh\n    for (const g of nunGehalten) {\n"]] },
  { satz: "offline-kreatur", ziel: ["zusammen zwei Dateien gemeldet","der Marder wurde einmal abgerufen"], ersetze: [[OFFLINE, "  const lauf = nachziehKette.then(() => kreaturenNachziehenJetzt(scene))\n", "  const lauf = kreaturenNachziehenJetzt(scene)\n"]] },
  { satz: "offline-kreatur", ziel: ["ein oertlicher Token schreibt nichts"], ersetze: [[OFFLINE, "  if (geaendert) await schreibGeteilt(vorrat)\n  return { geholt }\n", "  await schreibGeteilt(vorrat)\n  return { geholt }\n"]] },
  { satz: "offline-kreatur", ziel: ["der Fehlvermerk ist weg"], ersetze: [[OFFLINE, "    if (e.fehlt) { delete e.fehlt; geaendert = true }\n", "\n"]] },
  { satz: "offline-kreatur", ziel: ["eigener Token: ja"], ersetze: [[OFFLINE, "  if (userId === game.user.id) return true\n", "\n"]] },
  { satz: "offline-kreatur", ziel: ["Token eines anderen Spielleiters: nein"], ersetze: [[OFFLINE, "  if (game.users?.get?.(userId)?.isGM) return false\n", "\n"]] },
  { satz: "offline-kreatur", ziel: ["Spielertoken beim aktiven Spielleiter: ja"], ersetze: [[OFFLINE, "  return game.users?.activeGM?.id === game.user.id\n", "  return false\n"]] },
  { satz: "offline-kreatur", ziel: ["Spielertoken bei einem nicht aktiven Spielleiter: nein"], ersetze: [[OFFLINE, "  return game.users?.activeGM?.id === game.user.id\n", "  return true\n"]] },
  { satz: "offline-kreatur", ziel: ["verschobener Token: nein"], ersetze: [[OFFLINE, "  if (aenderung && aenderung.texture?.src === undefined && aenderung.ring === undefined) return false\n", "\n"]] },
  { satz: "offline-kreatur", ziel: ["neuer Ring: ja"], ersetze: [[OFFLINE, "  if (aenderung && aenderung.texture?.src === undefined && aenderung.ring === undefined) return false\n", "  if (aenderung && aenderung.texture?.src === undefined) return false\n"]] },
  { satz: "offline-kreatur", ziel: ["neues Bild: ja"], ersetze: [[OFFLINE, "  if (aenderung && aenderung.texture?.src === undefined && aenderung.ring === undefined) return false\n", "  if (aenderung && aenderung.ring === undefined) return false\n"]] },
  { satz: "offline-kreatur", ziel: ["ein Spieler zieht nie nach"], ersetze: [[OFFLINE, "  if (!game.user?.isGM || !token?.parent) return false\n", "  if (!token?.parent) return false\n"]] },
  { satz: "offline-kreatur", ziel: ["der Baer der ersten Karte ist frei","nach der zweiten Freigabe ist der Wolf frei","der Vorrat ist leer"], ersetze: [[OFFLINE, "    const rest = (e.karten || []).filter(id => !weg.has(id))\n", "    const rest = (e.karten || []).filter(id => !weg.has(id) || url.includes(\"beneos_ct_\"))\n"]] },
  { satz: "offline-kreatur", ziel: ["streamAdressenVon fuehrt keine Kreatur"], ersetze: [[ONLINE, "  for (const note of scene?.notes ?? []) {\n    nimm(note?.texture?.src)\n  }\n", "  for (const note of scene?.notes ?? []) {\n    nimm(note?.texture?.src)\n  }\n  for (const token of scene?.tokens ?? []) nimm(token?.texture?.src)\n"]] },
  // stre-T-844: Kreaturbytes in der Vorschau, getrennt vom Kontingent
  { satz: "offline-kreatur", ziel: ["eine schon gehaltene Kreatur kostet in der Vorschau 0","und zaehlt keine Datei"], ersetze: [[OFFLINE, "    if (e && !e.fehlt) continue\n", "\n"]] },
  { satz: "offline-kreatur", ziel: ["ein Fehlvermerk kostet seine bekannten Bytes"], ersetze: [[OFFLINE, "    bytes += Number(e?.bytes) || kreaturSchaetzung(url)\n", "    bytes += kreaturSchaetzung(url)\n"]] },
  { satz: "offline-kreatur", ziel: ["Schaetzwert einer Draufsicht","die Vorschau nennt die Kreaturbytes, geschaetzt"], ersetze: [[OFFLINE, "String(url).split(\"?\")[0].endsWith(\"-top.webp\") ? KREATUR_SCHAETZUNG.top : KREATUR_SCHAETZUNG.token", "KREATUR_SCHAETZUNG.token"]] },
  { satz: "offline-kreatur", ziel: ["Schaetzwert eines Token-Bilds"], ersetze: [[OFFLINE, "{ top: 406 * 1024, token: 185 * 1024 }", "{ top: 406 * 1024, token: 186 * 1024 }"]] },
  { satz: "offline-kreatur", ziel: ["die Vorschau nennt die Kreaturbytes, geschaetzt","und die Zahl der Kreaturdateien"], ersetze: [[OFFLINE, "  for (const k of offen) for (const u of k.kreaturen || []) kreaturen.add(u)\n", "\n"]] },
  { satz: "offline-kreatur", ziel: ["der Zustand einer Szene fuehrt ihre Kreaturen","die Vorschau nennt die Kreaturbytes, geschaetzt"], ersetze: [[OFFLINE, "  const kreaturen = karte.urls?.length ? kreaturenDerKarte(karte.urls) : kreaturAdressenVon(scene)\n", "  const kreaturen = []\n"]] },
  { satz: "offline-kreatur", ziel: ["die Kontingentsumme bleibt die der Karte"], ersetze: [[OFFLINE, "    bytes,\n    // Getrennt ausgewiesen, damit eine Oberflaeche sagen kann", "    bytes: bytes + kreaturStand.bytes,\n    // Getrennt ausgewiesen, damit eine Oberflaeche sagen kann"]] },
  { satz: "offline-kreatur", ziel: ["die Kontingentzahl des Vorrats enthaelt keine Kreatur"], ersetze: [[OFFLINE, "    if (istKreaturDatei(url) !== kreaturen) continue\n", "    if (kreaturen && !istKreaturDatei(url)) continue\n"]] },
  { satz: "offline-kreatur", ziel: ["der Vorrat fuehrt die Kreaturbytes getrennt"], ersetze: [[OFFLINE, "  return vorratsSumme(true)\n", "  return vorratsSumme(false)\n"]] },

  // ---------------------------------------------------------------- vorpush (stre-T-028)
  { satz: "vorpush", ziel: ["der Haken selbst laesst main durch, auch ohne die Huelle"], ersetze: [[PREPUSH, "    if (fernRef !== ZWEIG) continue\n", "\n"]] },
  { satz: "vorpush", ziel: ["ein Push auf main geht durch, gleich was in module.json steht"], ersetze: [[PREPUSH, "    if (fernRef !== ZWEIG) continue\n", "\n"], [PREPUSH_SH, "  *) exit 0 ;;\n", "  *) ;;\n"]] },
  { satz: "vorpush", ziel: ["Fast-Forward ohne Versionssprung geht durch"], ersetze: [[PREPUSH, "  if (altVersion !== null && neu.version === altVersion) return gruende\n", "\n"]] },
  { satz: "vorpush", ziel: ["download auf dem Zweig-ZIP sperrt", "download auf einem anderen Tag als der Version sperrt", "der Notweg steht mit Begruendung im Log", "der Notweg nennt im Log den Sperrgrund", "Notweg ohne Begruendung sperrt", "Notweg ohne schreibbares Log sperrt"], ersetze: [[PREPUSH, "  if (neu.download !== tagZip(neu.version)) {\n", "  if (false) {\n"]] },
  { satz: "vorpush", ziel: ["unlesbare module.json sperrt"], ersetze: [[PREPUSH, "  if (!neu) return [\"[S1] module.json am gepushten Stand fehlt oder ist nicht lesbar\"]\n", "  if (!neu) return []\n"]] },
  { satz: "vorpush", ziel: ["geaendertes manifest sperrt"], ersetze: [[PREPUSH, "  if (neu.manifest !== MANIFEST) gruende.push(", "  if (false) gruende.push("]] },
  { satz: "vorpush", ziel: ["unbekannter Fernstand sperrt"], ersetze: [[PREPUSH, "    if (!bekannt(fernSha)) {\n", "    if (false) {\n"]] },
  { satz: "vorpush", ziel: ["Loeschen von stream-beta sperrt"], ersetze: [[PREPUSH, "  if (NULL.test(lokal)) return [\"[S5] stream-beta soll geloescht werden\"]\n", "  if (NULL.test(lokal)) return []\n"]] },
  { satz: "vorpush", ziel: ["niedrigere Version sperrt", "dieselbe Zahl anders geschrieben sperrt", "14.5.0 nach 14.5.0-beta.12 sperrt, Foundry saehe kein Update"], ersetze: [[PREPUSH, "  if (altVersion !== null && !istNeuer(neu.version, altVersion)) {\n", "  if (false) {\n"]] },
  { satz: "vorpush", ziel: ["dieselbe Zahl anders geschrieben sperrt"], ersetze: [[PREPUSH, "      if (p1 !== p0) return parseInt(p1) > parseInt(p0)\n", "      if (p1 !== p0) return parseInt(p1) >= parseInt(p0)\n"]] },
  { satz: "vorpush", ziel: ["14.5.0 nach 14.5.0-beta.12 sperrt, Foundry saehe kein Update"], ersetze: [[PREPUSH, "    } else if (p1 !== p0) return p1 > p0\n", "    } else if (p1 !== p0) return true\n"]] },
  { satz: "vorpush", ziel: ["Versionssprung ohne Tag sperrt"], ersetze: [[PREPUSH, "  if (!tagCommit) {\n    gruende.push(", "  if (!tagCommit) {\n    void ("]] },
  { satz: "vorpush", ziel: ["Tag auf einem Commit mit anderer Version sperrt"], ersetze: [[PREPUSH, "  } else if (modulAm(tagCommit)?.version !== neu.version) {\n", "  } else if (false) {\n"]] },
  { satz: "vorpush", ziel: ["Tag ausserhalb der gepushten Geschichte sperrt"], ersetze: [[PREPUSH, "  } else if (!vorfahr(tagCommit, lokal)) {\n", "  } else if (false) {\n"]] },
  { satz: "vorpush", ziel: ["Versionssprung mit Tag im selben Push geht durch", "von der Beta zur naechsten Freigabe ist ein Sprung", "Tag im Push auf einem Vorfahren des Kopfs geht durch"], ersetze: [[PREPUSH, "  let tagCommit = tagsPush.get(neu.version) || \"\"\n", "  let tagCommit = \"\"\n"]] },
  { satz: "vorpush", ziel: ["Versionssprung mit Tag schon auf origin geht durch", "Tag im Push, auf origin aber auf anderem Commit, sperrt"], ersetze: [[PREPUSH, "  const fern = holeTagsFern().get(neu.version)\n", "  const fern = undefined\n"]] },
  { satz: "vorpush", ziel: ["Tag im Push, auf origin aber auf anderem Commit, sperrt"], ersetze: [[PREPUSH, "  if (fern && tagCommit && fern !== tagCommit) {\n", "  if (false) {\n"]] },
  { satz: "vorpush", ziel: ["Notweg ohne Begruendung sperrt"], ersetze: [[PREPUSH, "  const notweg = String(env.BENEOS_PUSH_NOTWEG ?? \"\").trim()\n", "  const notweg = String(env.BENEOS_PUSH_NOTWEG ?? \"\")\n"]] },
  { satz: "vorpush", ziel: ["der Notweg steht mit Begruendung im Log", "der Notweg nennt im Log den Sperrgrund"], ersetze: [[PREPUSH, "    try { appendFileSync(log, zeile) } catch (e) {\n", "    try { void zeile } catch (e) {\n"]] },
  { satz: "vorpush", ziel: ["Notweg ohne schreibbares Log sperrt"], ersetze: [[PREPUSH, "Push bleibt gesperrt`)\n      return 1\n", "Push bleibt gesperrt`)\n      return 0\n"]] },
  { satz: "vorpush", ziel: ["Notweg mit Begruendung geht durch"], ersetze: [[PREPUSH, "    for (const g of gruende) console.error(`  ${g}`)\n    return 0\n", "    for (const g of gruende) console.error(`  ${g}`)\n    return 1\n"]] },
  { satz: "vorpush", ziel: ["der Notweg nennt im Log den Sperrgrund"], ersetze: [[PREPUSH, " | ${gruende.join(\"; \")} | Begruendung", " | Begruendung"]] },
  { satz: "vorpush", ziel: ["Versionssprung ohne Tag sperrt", "Loeschen von stream-beta sperrt", "Notweg ohne Begruendung sperrt"], ersetze: [[PREPUSH_SH, "printf '%s\\n' \"$EINGABE\" | node \"$(dirname \"$0\")/pre-push.mjs\" \"$@\"\n", "exit 0\n"]] },
  { satz: "vorpush", ziel: ["Versionssprung ohne Tag sperrt", "Loeschen von stream-beta sperrt"], ersetze: [[PREPUSH_SH, "  *\" refs/heads/stream-beta \"*) ;;\n", "  *\" refs/heads/anderer \"*) ;;\n"]] },
  { satz: "vorpush", ziel: ["ohne node geht ein Push auf main durch"], ersetze: [[PREPUSH_SH, "  *) exit 0 ;;\n", "  *) ;;\n"]] },
  { satz: "vorpush", ziel: ["ohne node sperrt ein Push auf stream-beta"], ersetze: [[PREPUSH_SH, "if ! command -v node >/dev/null 2>&1; then\n", "if false; then\n"]] },
  { satz: "vorpush", ziel: ["die Bruecke schweigt auf einem Stand ohne den Haken"], ersetze: [[BRUECKE_PUSH, "[ -x \"$H\" ] || exit 0\n", "\n"]] },
  { satz: "vorpush", ziel: ["die Bruecke ruft den Haken des Stands"], ersetze: [[BRUECKE_PUSH, "H=\"$(git rev-parse --show-toplevel)/tools/haken/pre-push\"", "H=\"$(git rev-parse --show-toplevel)/tools/haken/pre-commit\""]] },
  { satz: "vorpush", ziel: ["die Bruecke ruft den Haken des Stands"], ersetze: [[BRUECKE_PUSH, "exec \"$H\" \"$@\"\n", "exit 0\n"]] },
  { satz: "vorpush", ziel: ["eine geerbte GIT_DIR erreicht das echte Repositorium nicht"], ersetze: [[VORPUSH_SATZ, "\"GIT_COMMON_DIR\", \"GIT_PREFIX\"]) delete e[k]\n", "\"GIT_COMMON_DIR\", \"GIT_PREFIX\"]) void k\n"]] },
  // Die Anker tragen keine Versionsnummer, damit sie den naechsten Sprung ueberstehen.
  { satz: "vorpush", ziel: ["[Struktur] module.json: download zeigt auf das Tag-ZIP der Version"], ersetze: [[MODULJSON, "\"download\": \"https://github.com/BeneosBattlemaps/beneos-module/archive/refs/tags/", "\"download\": \"https://github.com/BeneosBattlemaps/beneos-module/archive/refs/heads/stream-beta.zip#"]] },
  { satz: "vorpush", ziel: ["[Struktur] module.json: eine Beta-Version zeigt auf das Beta-Manifest"], ersetze: [[MODULJSON, "beneos-module/stream-beta/module.json\"", "beneos-module/main/module.json\""]] },
  // ---------------------------------------------------------------- betazip (stre-T-028)
  { satz: "betazip", ziel: ["Tag-ZIP erreichbar, gleiche Version, alle Dateien: Austritt 0", "ungepacktes ZIP wird gelesen"], ersetze: [[BETAZIP, "  return { rc: befund ? 1 : 0, zeilen }\n", "  return { rc: 1, zeilen }\n"]] },
  { satz: "betazip", ziel: ["die Ausgabe nennt den HTTP-Status des ZIP"], ersetze: [[BETAZIP, "${m.download} -> HTTP ${r.status}, ", "${m.download} -> ${r.status}, "]] },
  { satz: "betazip", ziel: ["ungepacktes ZIP wird gelesen"], ersetze: [[BETAZIP, "      if (methode === 0) return roh\n", "      if (methode === 0) return Buffer.alloc(0)\n"]] },
  { satz: "betazip", ziel: ["Tag-ZIP fehlt (404): Befund"], ersetze: [[BETAZIP, "    if (!r.ok) { rot(`ZIP nicht erreichbar", "    if (false) { rot(`ZIP nicht erreichbar"]] },
  { satz: "betazip", ziel: ["download auf dem Zweig-ZIP: Befund"], ersetze: [[BETAZIP, "  if (m.download === soll) ok(", "  if (true) ok("]] },
  { satz: "betazip", ziel: ["andere Version im ZIP: Befund"], ersetze: [[BETAZIP, "  if (z.version === m.version) ok(", "  if (true) ok("]] },
  { satz: "betazip", ziel: ["andere id im ZIP: Befund"], ersetze: [[BETAZIP, "  if (z.id === \"beneos-module\") ok(", "  if (true) ok("]] },
  { satz: "betazip", ziel: ["fehlende Ladedatei im ZIP: Befund"], ersetze: [[BETAZIP, "  const fehlt = dateien.filter((d) => !eintraege.has(ordner + d))\n", "  const fehlt = []\n"]] },
  { satz: "betazip", ziel: ["ZIP ohne module.json: Befund"], ersetze: [[BETAZIP, "  if (!pfadM) { rot(\"keine module.json im ZIP\"); return { rc: 1, zeilen } }\n", "  if (!pfadM) return { rc: 0, zeilen }\n"]] },
  { satz: "betazip", ziel: ["kein ZIP: Befund"], ersetze: [[BETAZIP, "catch (e) { rot(e.message); return { rc: 1, zeilen } }", "catch (e) { return { rc: 0, zeilen } }"]] },
  { satz: "betazip", ziel: ["Manifest noch auf alter Version (--erwarte): Befund"], ersetze: [[BETAZIP, "  if (erwarte && m.version !== erwarte) rot(", "  if (false) rot("]] },
  { satz: "betazip", ziel: ["Manifest nicht erreichbar: Befund"], ersetze: [[BETAZIP, "    if (!r.ok) { rot(`Manifest nicht erreichbar", "    if (false) { rot(`Manifest nicht erreichbar"]] },
  { satz: "betazip", ziel: ["Manifest erreichbar, aber kein JSON: Befund"], ersetze: [[BETAZIP, "catch (e) { rot(`Manifest ist kein JSON: ${e.message}`); return { rc: 1, zeilen } }", "catch (e) { return { rc: 2, zeilen } }"]] },
  { satz: "betazip", ziel: ["ZIP-Abruf scheitert nach einem Befund: der Befund bleibt"], ersetze: [[BETAZIP, "    return { rc: befund ? 1 : 2, zeilen }\n", "    return { rc: 2, zeilen }\n"]] },
  { satz: "betazip", ziel: ["ZIP-Abruf scheitert ohne Befund davor: nicht messbar"], ersetze: [[BETAZIP, "    return { rc: befund ? 1 : 2, zeilen }\n", "    return { rc: 1, zeilen }\n"]] },
  { satz: "betazip", ziel: ["kein Netz: nicht messbar"], ersetze: [[BETAZIP, "    zeilen.push(`NICHT MESSBAR  Manifest: ${e.message}`)\n    return { rc: 2, zeilen }\n", "    zeilen.push(`NICHT MESSBAR  Manifest: ${e.message}`)\n    return { rc: 1, zeilen }\n"]] },
  // ---------------------------------------------------------------- betreffkennung (stre-T-047)
  // Nacharbeit stre-T-047: ein Merge-Betreff ohne MERGE_HEAD ist keine Ausnahme mehr.
  { satz: "betreffkennung", ziel: ["sperrt: Merge branch 'seite' into stream-beta", "echter Commit sperrt: Merge irgendwas ohne Kennung"], ersetze: [[KMSG, "/^(?:fixup! ", "/^(?:Merge |fixup! "]] },
  { satz: "betreffkennung", ziel: ["geht durch: fixup! fix: x", "fixup per git commit -m geht durch"], ersetze: [[KMSG, "(?:fixup! |squash! ", "(?:squash! "]] },
  { satz: "betreffkennung", ziel: ["geht durch: squash! fix: x"], ersetze: [[KMSG, "|squash! |amend! ", "|amend! "]] },
  { satz: "betreffkennung", ziel: ["geht durch: amend! fix: x"], ersetze: [[KMSG, "|amend! |Revert \")/", "|Revert \")/"]] },
  { satz: "betreffkennung", ziel: ["geht durch: Revert \"fix: x\"", "Revert per git commit -m geht durch"], ersetze: [[KMSG, "|amend! |Revert \")/", "|amend! )/"]] },
  { satz: "betreffkennung", ziel: ["ein Merge geht ohne Kennung durch", "ein echter Merge 'merge: x' im Arbeitsbaum geht durch", "ein Merge-Betreff mit MERGE_HEAD geht durch", "ein echter Merge mit Standardbetreff geht durch"], ersetze: [[KMSG, "  if (istMerge) return", "  if (false) return"]] },
  { satz: "betreffkennung", ziel: ["ohne Merge sperrt derselbe Betreff", "nach merge --squash ist der Commit kein Merge und sperrt"], ersetze: [[KMSG, "  if (istMerge) return", "  if (istMerge || b.startsWith(\"merge\")) return"]] },
  { satz: "betreffkennung", ziel: ["ein echter Merge 'merge: x' im Arbeitsbaum geht durch", "ein echter Merge mit Standardbetreff geht durch"], ersetze: [[KMSG_SH, "if [ -f \"$(git rev-parse --git-path MERGE_HEAD)\" ]; then\n", "if false; then\n"]] },
  // MERGE_HEAD am falschen Ort gesucht: im verknuepften Arbeitsbaum liegt er nicht im gemeinsamen git-Ordner.
  { satz: "betreffkennung", ziel: ["ein echter Merge 'merge: x' im Arbeitsbaum geht durch"], ersetze: [[KMSG_SH, "if [ -f \"$(git rev-parse --git-path MERGE_HEAD)\" ]; then\n", "if [ -f \"$(git rev-parse --git-common-dir)/MERGE_HEAD\" ]; then\n"]] },
  // MERGE_HEAD ueber Refaufloesung: eine Marke dieses Namens machte jeden Commit zum Merge (Nacharbeit stre-T-047).
  { satz: "betreffkennung", ziel: ["echter Commit sperrt bei einer Marke namens MERGE_HEAD"], ersetze: [[KMSG_SH, "if [ -f \"$(git rev-parse --git-path MERGE_HEAD)\" ]; then\n", "if git rev-parse -q --verify MERGE_HEAD >/dev/null 2>&1; then\n"]] },
  { satz: "betreffkennung", ziel: ["nach merge --squash ist der Commit kein Merge und sperrt"], ersetze: [[KMSG_SH, "MERGE=0\n", "MERGE=1\n"]] },
  { satz: "betreffkennung", ziel: ["sperrt: fix(stream): stre-T-154 x", "echter Commit sperrt: fix(stream): stre-T-154 x"], ersetze: [[KMSG, "  const teile = m[2].split(\",\")", "  const teile = b.split(/[\\s,()]+/)"]] },
  { satz: "betreffkennung", ziel: ["sperrt: x [stre-T-156]", "sperrt: stre-T-134: x", "sperrt: OP-PRJ-046: x", "sperrt: Fix(stre-T-047): x", "sperrt: fix(stre-T-047):x", "sperrt: fix: x", "Kommentarzeilen zaehlen nicht als Betreff", "echter Commit sperrt: fix: x"], ersetze: [[KMSG, "  if (!m) return { ok: false", "  if (!m) return { ok: true"]] },
  { satz: "betreffkennung", ziel: ["sperrt: fix(stre-T-047):x"], ersetze: [[KMSG, ")!?: [^ \\t\\n\\v\\f\\r]/", ")!?:\\s*[^ \\t\\n\\v\\f\\r]/"]] },
  { satz: "betreffkennung", ziel: ["sperrt: Fix(stre-T-047): x"], ersetze: [[KMSG, "const KOPF = /^([a-z][a-z0-9]*)", "const KOPF = /^([A-Za-z][a-z0-9]*)"]] },
  { satz: "betreffkennung", ziel: ["geht durch: i18n(stre-T-120): x"], ersetze: [[KMSG, "const KOPF = /^([a-z][a-z0-9]*)", "const KOPF = /^([a-z]+)"]] },
  { satz: "betreffkennung", ziel: ["geht durch: fix(stre-T-047)!: x"], ersetze: [[KMSG, ")!?: [^ \\t\\n\\v\\f\\r]/", "): [^ \\t\\n\\v\\f\\r]/"]] },
  { satz: "betreffkennung", ziel: ["sperrt: fix(T-056): x"], ersetze: [[KMSG, "/^(?:[a-z]{2,5}-T-", "/^(?:(?:[a-z]{2,5}-)?T-"]] },
  { satz: "betreffkennung", ziel: ["sperrt: fix(stre-T-47): x", "echter Commit sperrt: fix(stre-T-47): x"], ersetze: [[KMSG, "-T-\\d{3,}|", "-T-\\d+|"]] },
  { satz: "betreffkennung", ziel: ["sperrt: fix(stre-T-122-review): x"], ersetze: [[KMSG, "(?:-[A-Z]+)*-\\d+)$/", "(?:-[A-Z]+)*-\\d+)/"]] },
  { satz: "betreffkennung", ziel: ["sperrt: chore(version): x", "sperrt: fix(T-056): x", "sperrt: fix(stre-T-47): x", "echter Commit sperrt: chore(version): 14.5.0-beta.13"], ersetze: [[KMSG, "KENNUNG.test(t))) return { ok: false", "KENNUNG.test(t))) return { ok: true"]] },
  { satz: "betreffkennung", ziel: ["geht durch: feat(stre-T-001, stre-T-002): x"], ersetze: [[KMSG, "m[2].split(\",\")", "m[2].split(\";\")"]] },
  { satz: "betreffkennung", ziel: ["geht durch: feat(stream, stre-T-165): x"], ersetze: [[KMSG, "teile.some((t) =>", "teile.every((t) =>"]] },
  { satz: "betreffkennung", ziel: ["geht durch: fix(OP-PRJ-126): x"], ersetze: [[KMSG, "|OP-[A-Z]{2,4}-\\d+", ""]] },
  { satz: "betreffkennung", ziel: ["geht durch: fix(RG-2): x"], ersetze: [[KMSG, "|RG-\\d+", ""]] },
  { satz: "betreffkennung", ziel: ["geht durch: docs(TC-PRJ-STR-264): x"], ersetze: [[KMSG, "|TC-[A-Z]+(?:-[A-Z]+)*-\\d+", ""]] },
  { satz: "betreffkennung", ziel: ["geht durch: fix(cla-T-005): x"], ersetze: [[KMSG, "/^(?:[a-z]{2,5}-T-", "/^(?:stre-T-"]] },
  { satz: "betreffkennung", ziel: ["geht durch: fix(stre-T-047): x", "geht durch: merge(stre-T-028): x", "geht durch: chore(stre-T-047): 14.5.0-beta.13", "Commit mit Kennung geht durch"], ersetze: [[KMSG, "/^(?:[a-z]{2,5}-T-", "/^(?:[a-z]{2,3}-T-"]] },
  { satz: "betreffkennung", ziel: ["eine Kommentarzeile vor dem Betreff stoert nicht", "mit Editor geht eine Rautenzeile vor gueltigem Betreff durch"], ersetze: [[KMSG, "    if (mitEditor && zeile.startsWith(\"#\")) continue\n", "\n"]] },
  // Nacharbeit stre-T-047: ohne Editor bleibt eine Rautenzeile der gespeicherte Betreff.
  { satz: "betreffkennung", ziel: ["ohne Editor zaehlt eine Rautenzeile als Betreff", "echter Commit sperrt: #ohne Kennung"], ersetze: [[KMSG, "    if (mitEditor && zeile.startsWith(\"#\")) continue\n", "    if (zeile.startsWith(\"#\")) continue\n"]] },
  { satz: "betreffkennung", ziel: ["echter Commit sperrt: #ohne Kennung"], ersetze: [[KMSG, "const mitEditor = raeumtRauten(env)", "const mitEditor = true"]] },
  { satz: "betreffkennung", ziel: ["Commit mit Kennung geht durch", "fixup per git commit -m geht durch", "Revert per git commit -m geht durch", "ein echter Merge 'merge: x' im Arbeitsbaum geht durch"], ersetze: [[KMSG, "  if (r.ok) return 0\n", "  if (r.ok) return 1\n"]] },
  { satz: "betreffkennung", ziel: ["auf einem Stand mit main-Manifest geht ein Commit ohne Kennung durch", "nach der Freigabe geht auf main ein Commit ohne Kennung durch", "nach der Freigabe sperrt auf stream-beta ein Commit ohne Kennung"], ersetze: [[KMSG_SH, "if ! git show :module.json 2>/dev/null | grep -qF \"$MARKE\"; then\n", "if git show :module.json 2>/dev/null | grep -qF \"$MARKE\"; then\n"]] },
  { satz: "betreffkennung", ziel: ["auf einem Stand mit main-Manifest geht ein Commit ohne Kennung durch", "nach der Freigabe geht auf main ein Commit ohne Kennung durch"], ersetze: [[KMSG_SH, "MARKE='BeneosBattlemaps/beneos-module/stream-beta/module.json'\n", "MARKE='BeneosBattlemaps/beneos-module/'\n"]] },
  { satz: "betreffkennung", ziel: ["ein erster Commit ohne module.json geht durch"], ersetze: [[KMSG_SH, "if ! git show :module.json 2>/dev/null | grep", "if ! { git show :module.json 2>/dev/null || echo \"$MARKE\"; } | grep"]] },
  { satz: "betreffkennung", ziel: ["ohne node sperrt der aktive Riegel"], ersetze: [[KMSG_SH, "if ! command -v node >/dev/null 2>&1; then\n", "if false; then\n"]] },
  { satz: "betreffkennung", ziel: ["ohne node schweigt der Riegel auf einem main-Stand", "auf einem Stand mit main-Manifest geht ein Commit ohne Kennung durch"], ersetze: [[KMSG_SH, "then\n  exit 0\nfi\nif ! command -v node", "then\n  :\nfi\nif ! command -v node"]] },
  { satz: "betreffkennung", ziel: ["Notweg ohne Begruendung sperrt"], ersetze: [[KMSG, "String(env.BENEOS_COMMIT_NOTWEG ?? \"\").trim()", "String(env.BENEOS_COMMIT_NOTWEG ?? \"\")"]] },
  { satz: "betreffkennung", ziel: ["der Notweg steht mit Begruendung im Log", "der Notweg nennt im Log den Betreff"], ersetze: [[KMSG, "    try { appendFileSync(log, zeile) } catch (e) {\n", "    try { void zeile } catch (e) {\n"]] },
  { satz: "betreffkennung", ziel: ["Notweg ohne schreibbares Log sperrt"], ersetze: [[KMSG, "Commit bleibt gesperrt`)\n      return 1\n", "Commit bleibt gesperrt`)\n      return 0\n"]] },
  { satz: "betreffkennung", ziel: ["Notweg mit Begruendung geht durch"], ersetze: [[KMSG, "mitgeschrieben in ${log}`)\n    return 0\n", "mitgeschrieben in ${log}`)\n    return 1\n"]] },
  { satz: "betreffkennung", ziel: ["der Notweg nennt im Log den Betreff"], ersetze: [[KMSG, " | ${betreffAus(nachricht, mitEditor)} | ${r.grund}", " | ${r.grund}"]] },
  { satz: "betreffkennung", ziel: ["die Bruecke schweigt auf einem Stand ohne den Riegel"], ersetze: [[BRUECKE_KMSG, "  fi\n  exit 0\nfi\nH=", "  fi\n  exit 1\nfi\nH="]] },
  { satz: "betreffkennung", ziel: ["die Bruecke schweigt bei einer unversionierten Kopie des Riegels"], ersetze: [[BRUECKE_KMSG, "if ! git cat-file -e :tools/haken/commit-msg 2>/dev/null; then\n", "if false; then\n"]] },
  { satz: "betreffkennung", ziel: ["die Bruecke sperrt, wenn HEAD den Riegel kennt und der Index ihn verliert"], ersetze: [[BRUECKE_KMSG, "Commit gesperrt (stre-T-047)\" >&2\n    exit 1\n", "Commit gesperrt (stre-T-047)\" >&2\n    exit 0\n"]] },
  { satz: "betreffkennung", ziel: ["eine leere Nachricht geht durch", "eine reine Kommentarnachricht geht durch"], ersetze: [[KMSG, "  if (!b) return { ok: true", "  if (!b) return { ok: false"]] },
  { satz: "betreffkennung", ziel: ["im Arbeitsbaum steht der Notweg im gemeinsamen git-Ordner", "ein zweiter Notweg haengt an"], ersetze: [[KMSG, "git([\"rev-parse\", \"--git-common-dir\"])", "git([\"rev-parse\", \"--git-dir\"])"]] },
  { satz: "betreffkennung", ziel: ["ein zweiter Notweg haengt an"], ersetze: [[KMSG, "import { appendFileSync, readFileSync }", "import { appendFileSync, readFileSync, writeFileSync }"], [KMSG, "    try { appendFileSync(log, zeile) }", "    try { writeFileSync(log, zeile) }"]] },
  { satz: "betreffkennung", ziel: ["sperrt: fix(abcdef-T-047): x", "sperrt: fix(s-T-047): x", "sperrt: fix(STRE-T-047): x"], ersetze: [[KMSG, "/^(?:[a-z]{2,5}-T-", "/^(?:[A-Za-z]+-T-"]] },
  { satz: "betreffkennung", ziel: ["sperrt: fix(OP-P-1): x", "sperrt: fix(OP-PROJE-1): x", "sperrt: fix(OP-prj-1): x"], ersetze: [[KMSG, "|OP-[A-Z]{2,4}-\\d+", "|OP-[A-Za-z]+-\\d+"]] },
  { satz: "betreffkennung", ziel: ["sperrt: fix(RG-): x"], ersetze: [[KMSG, "|RG-\\d+", "|RG-\\d*"]] },
  { satz: "betreffkennung", ziel: ["sperrt: 1fix(stre-T-047): x"], ersetze: [[KMSG, "const KOPF = /^([a-z][a-z0-9]*)", "const KOPF = /^([a-z0-9][a-z0-9]*)"]] },
  { satz: "betreffkennung", ziel: ["sperrt: fix(stream stre-T-165): x"], ersetze: [[KMSG, "m[2].split(\",\")", "m[2].split(/[, ]+/)"]] },
  { satz: "betreffkennung", ziel: ["die Bruecke ruft den versionierten Riegel des Stands"], ersetze: [[BRUECKE_KMSG, "exec \"$H\" \"$@\"\n", "exit 0\n"]] },
  { satz: "betreffkennung", ziel: ["eine geerbte GIT_DIR erreicht das echte Repositorium nicht"], ersetze: [[KENNUNG_SATZ, "\"GIT_COMMON_DIR\", \"GIT_PREFIX\"]) delete e[k]\n", "\"GIT_COMMON_DIR\", \"GIT_PREFIX\"]) void k\n"]] },
  // Zweite Nacharbeit stre-T-047: Cleanup-Modus, Kommentarzeichen, Sperrmeldung, Gleichlauf mit Python.
  { satz: "betreffkennung", ziel: ["echter Commit mit Editor sperrt unter commit.cleanup=whitespace: Rautenzeile bleibt Betreff","echter Commit mit Editor sperrt unter commit.cleanup=verbatim: Rautenzeile bleibt Betreff"], ersetze: [[KMSG, "  return [\"\", \"default\"].includes(cleanup) && env.GIT_EDITOR !== \":\"", "  return env.GIT_EDITOR !== \":\""]] },
  { satz: "betreffkennung", ziel: ["mit Editor und commit.cleanup=default geht eine Rautenzeile vor gueltigem Betreff durch"], ersetze: [[KMSG, "return [\"\", \"default\"].includes(cleanup)", "return [\"\"].includes(cleanup)"]] },
  { satz: "betreffkennung", ziel: ["echter Commit mit Editor sperrt unter core.commentChar=;: Rautenzeile bleibt Betreff"], ersetze: [[KMSG, "  if (![\"\", \"#\"].includes(env.BENEOS_KOMMENTAR ?? \"\")) return false\n", ""]] },
  { satz: "betreffkennung", ziel: ["echter Commit mit Editor sperrt unter commit.cleanup=whitespace: Rautenzeile bleibt Betreff","echter Commit mit Editor sperrt unter commit.cleanup=verbatim: Rautenzeile bleibt Betreff"], ersetze: [[KMSG_SH, "CLEANUP=$(git config --get commit.cleanup 2>/dev/null)\n", "CLEANUP=\n"]] },
  { satz: "betreffkennung", ziel: ["echter Commit mit Editor sperrt unter core.commentChar=;: Rautenzeile bleibt Betreff"], ersetze: [[KMSG_SH, "KOMMENTAR=$(git config --get-regexp '^core\\.comment(char|string)$' 2>/dev/null | tail -n 1 | cut -d' ' -f2-)\n", "KOMMENTAR=\n"]] },
  // Dritte Runde stre-T-047, nach dem Worker be36f67: wirksames Kommentarzeichen und strip ohne Editor.
  { satz: "betreffkennung", ziel: ["der Haken sperrt unter core.commentString=## mit -e"], ersetze: [[KMSG, "if (![\"\", \"#\"].includes(env.BENEOS_KOMMENTAR ?? \"\"))", "if (!/^#*$/.test(env.BENEOS_KOMMENTAR ?? \"\"))"]] },
  { satz: "betreffkennung", ziel: ["der Haken laesst durch unter core.commentChar=; dann core.commentString=# mit -e"], ersetze: [[KMSG_SH, "KOMMENTAR=$(git config --get-regexp '^core\\.comment(char|string)$' 2>/dev/null | tail -n 1 | cut -d' ' -f2-)\n", "KOMMENTAR=\"$(git config --get core.commentChar 2>/dev/null)$(git config --get core.commentString 2>/dev/null)\"\n"]] },
  { satz: "betreffkennung", ziel: ["der Haken laesst durch unter core.commentChar=; dann core.commentString=# mit -e","der Haken sperrt unter core.commentString=# dann core.commentChar=; mit -e"], ersetze: [[KMSG_SH, "2>/dev/null | tail -n 1 | cut", "2>/dev/null | head -n 1 | cut"]] },
  { satz: "betreffkennung", ziel: ["der Haken sperrt unter core.commentString=## mit -e"], ersetze: [[KMSG_SH, "'^core\\.comment(char|string)$'", "'^core\\.commentchar$'"]] },
  { satz: "betreffkennung", ziel: ["der Haken laesst durch unter commit.cleanup=strip mit -F","der Haken laesst durch unter commit.cleanup=strip mit -m"], ersetze: [[KMSG, "  if (cleanup === \"strip\") return true\n", ""]] },
  { satz: "betreffkennung", ziel: ["der Haken laesst durch unter core.commentString=# mit -e", "der Haken laesst durch unter core.commentChar=; dann core.commentString=# mit -e"], ersetze: [[KMSG, 'if (!["", "#"].includes(env.BENEOS_KOMMENTAR ?? ""))', 'if (!["", "#"].includes(env.BENEOS_KOMMENTAR || "#") || env.BENEOS_KOMMENTAR)']] },
  { satz: "betreffkennung", ziel: ["der Haken sperrt unter core.commentChar=; dann commit.cleanup=strip mit -F"], ersetze: [[KMSG, '  if (!["", "#"].includes(env.BENEOS_KOMMENTAR ?? "")) return false\n  const cleanup = env.BENEOS_CLEANUP ?? ""\n  if (cleanup === "strip") return true\n', '  const cleanup = env.BENEOS_CLEANUP ?? ""\n  if (cleanup === "strip") return true\n  if (!["", "#"].includes(env.BENEOS_KOMMENTAR ?? "")) return false\n']] },
  { satz: "betreffkennung", ziel: ["der Haken sperrt unter core.commentChar=auto mit -e"], ersetze: [[KMSG, '  if (!["", "#"].includes(env.BENEOS_KOMMENTAR ?? "")) return false\n', '  if (!["", "#", "auto"].includes(env.BENEOS_KOMMENTAR ?? "")) return false\n']] },
  { satz: "betreffkennung", ziel: ["der Haken sperrt unter commit.cleanup=scissors mit -e"], ersetze: [[KMSG, 'return ["", "default"].includes(cleanup)', 'return ["", "default", "scissors"].includes(cleanup)']] },
  { satz: "betreffkennung", ziel: ["der Haken sperrt unter commit.cleanup=whitespace mit -F"], ersetze: [[KMSG, "if (cleanup === \"strip\")", "if ([\"strip\", \"whitespace\"].includes(cleanup))"]] },
  { satz: "betreffkennung", ziel: ["die Sperrmeldung nennt im verknuepften Arbeitsbaum dessen COMMIT_EDITMSG"], ersetze: [[KMSG, "git([\"rev-parse\", \"--git-path\", \"COMMIT_EDITMSG\"]) || \".git/COMMIT_EDITMSG\"", "\".git/COMMIT_EDITMSG\""]] },
  { satz: "betreffkennung", ziel: ["die Sperrmeldung nennt im Hauptbaum .git/COMMIT_EDITMSG", "die Sperrmeldung nennt im verknuepften Arbeitsbaum dessen COMMIT_EDITMSG"], ersetze: [[KMSG, "git([\"rev-parse\", \"--git-path\", \"COMMIT_EDITMSG\"]) || \".git/COMMIT_EDITMSG\"", "\"COMMIT_EDITMSG\""]] },
  { satz: "betreffkennung", ziel: ["Gleichlauf sperrt: Kommentarzeile mit CR, mit Editor", "Gleichlauf sperrt: Kommentarzeile mit U+2028, mit Editor", "Gleichlauf sperrt: Seitenvorschub vor dem Betreff, ohne Editor"], ersetze: [[KMSG, ".split(/\\r?\\n/)) {", ".split(/\\r\\n|[\\n\\r\\f\\u2028]/)) {"]] },
  { satz: "betreffkennung", ziel: ["Gleichlauf sperrt: Unicode-Ziffern in der Kennung"], ersetze: [[KMSG, "-T-\\d{3,}|", "-T-[0-9\\u0660-\\u0669]{3,}|"]] },
  { satz: "betreffkennung", ziel: ["Gleichlauf sperrt: Zeile nur aus BOM vor dem Betreff"], ersetze: [[KMSG, "zeile.replace(/[ \\t\\n\\v\\f\\r]+$/, \"\")", "zeile.trimEnd()"]] },
  { satz: "betreffkennung", ziel: ["Gleichlauf sperrt: Zeile nur aus BOM vor dem Betreff"], ersetze: [[KMSG, "if (/[^ \\t\\n\\v\\f\\r]/.test(z)) return z", "if (z.trim()) return z"]] },
  { satz: "betreffkennung", ziel: ["Gleichlauf geht durch: geschuetztes Leerzeichen nach dem Doppelpunkt"], ersetze: [[KMSG, ")!?: [^ \\t\\n\\v\\f\\r]/", ")!?: \\S/"]] },
  // ---- vertrag-manifest (stre-T-021): beide Manifest-Vorlagen der Erzeuger
  // durch loadStreamManifest und buildStreamPack. Nur auf Zuruf.
  { satz: "vertrag-manifest", ziel: VM_PROBE("loadStreamManifest nimmt sie an"),
    ersetze: [[INSTALL, "  const manifest = await response.json()", "  const manifest = { ...(await response.json()), entries: [] }"]] },
  { satz: "vertrag-manifest", ziel: [...VM_PROBE("keine unbekannte Rolle", VM_KANTE), ...VM_PROBE("keine unbekannte Rolle (Stills aus)")],
    ersetze: [[INSTALL, "    if (entry.role === \"edge\") {", "    if (entry.role === \"kante\") {"]] },
  { satz: "vertrag-manifest", ziel: [...VM_PROBE("jeder Eintrag landet genau einmal", VM_KANTE), ...VM_PROBE("jeder Eintrag landet genau einmal (Stills aus)")],
    ersetze: [[INSTALL, "      streamTargets.set(stripLeadSlash(installedPath(key)),\n                        assetUrl(release, variant, key))", "      void key"]] },
  { satz: "vertrag-manifest", ziel: VM_PROBE("jedes Dokument wird ein Dokument"),
    ersetze: [[INSTALL, "    if (key.startsWith(DOC_DIR)) {", "    if (key.startsWith(\"_dox/\")) {"]] },
  { satz: "vertrag-manifest", ziel: [...VM_PROBE("die Bytes der Weiche gehen auf", VM_KANTE), ...VM_PROBE("die Bytes der Weiche gehen auf (Stills aus)")],
    ersetze: [[INSTALL, "      edgeBytes += entry.bytes || 0", "      edgeBytes += 0"]] },
  { satz: "vertrag-manifest", ziel: VM_PROBE("shared streamt von der url des Eintrags", VM_ZWEI),
    ersetze: [[INSTALL, "      const url = entry.url || assetUrl(release, variant, key)", "      const url = assetUrl(release, variant, key)"]] },
  { satz: "vertrag-manifest", ziel: VM_PROBE("keine unbekannte Rolle", VM_ZWEI),
    ersetze: [[INSTALL, "    if (entry.role === \"shared\") {", "    if (entry.role === \"geteilt\") {"]] },
  { satz: "vertrag-manifest", ziel: VM_PROBE("jeder Eintrag landet genau einmal", VM_PIN),
    ersetze: [[INSTALL, "      packInfo[`data/assets/${key}`] = assetUrl(release, variant, key)\n      zaehleLokal(entry.bytes)\n      pinned += 1", "      zaehleLokal(entry.bytes)\n      pinned += 1"]] },
  { satz: "vertrag-manifest", ziel: VM_PROBE("die Bytes der Weiche gehen auf", VM_PIN),
    ersetze: [[INSTALL, "      packInfo[`data/assets/${key}`] = assetUrl(release, variant, key)\n      zaehleLokal(entry.bytes)\n      pinned += 1", "      packInfo[`data/assets/${key}`] = assetUrl(release, variant, key)\n      pinned += 1"]] },
  // local steht seit stre-T-182 in der /4-Vorlage (Actor mit Tokenbild im
  // festen Paket der Cloud). Faellt der Zweig, landet das Portrait in der
  // Warnung fuer unbekannte Rollen.
  { satz: "vertrag-manifest", ziel: [...VM_PROBE("keine unbekannte Rolle", ["/4"]), ...VM_PROBE("keine unbekannte Rolle (Stills aus)", ["/4"])],
    ersetze: [[INSTALL, "    if (entry.role === \"local\") {", "    if (entry.role === \"lokal\") {"]] },
  { satz: "vertrag-manifest", ziel: ["unbekannte Rolle: genau eine Warnung"],
    ersetze: [[INSTALL, "    console.warn(`Beneos Stream | unbekannte Rolle", "    void (`Beneos Stream | unbekannte Rolle"]] },
  // ---- vertrag-adresse (stre-T-021): dieses Modul baut /a/-Adressen, die das
  // Tor vom Integrationszweig des Workers annimmt. Nur auf `--satz vertrag-adresse`.
  { satz: "vertrag-adresse", ziel: ["die Moduladresse ist eine /a/-Adresse mit Schluessel", "schlichter Name: 200",
      "schlichter Name: genau eine Unteranfrage an den Spiegel", ...VA_NAMEN.flatMap((n) => [`${n}: 200`, `${n}: genau eine Unteranfrage an den Spiegel`]),
      "Releasename mit Punkt: 200", "Releasename mit Punkt: das eigene Paket", "Releasename mit Bindestrich: 200",
      "/c/ die Moduladresse ist eine /c/-Adresse mit Schluessel", "/l/ die Moduladresse ist eine /l/-Adresse mit Schluessel",
      "/s/ die Moduladresse ist eine /s/-Adresse mit Schluessel und Traeger"],
    ersetze: [[SETTINGS, VA_URL, "  return `${streamBase()}/${teile[0]}/${teile.slice(1).join(\"/\")}/${schluessel}`"]] },
  { satz: "vertrag-adresse", ziel: VA_PFAD(["Leerzeichen"]),
    ersetze: [[SETTINGS, VA_CLEAN, VA_CLEAN.replace(".map(encodeURIComponent)", ".map((t) => encodeURIComponent(t).replace(/%20/g, \"+\"))")]] },
  { satz: "vertrag-adresse", ziel: VA_PFAD(["Leerzeichen", "Plus", "Prozent", "Umlaut"]),
    ersetze: [[SETTINGS, VA_CLEAN, VA_CLEAN.replace(".map(encodeURIComponent)", ".map((t) => encodeURIComponent(encodeURIComponent(t)))")]] },
  { satz: "vertrag-adresse", ziel: ["", "/c/ ", "/l/ ", "/s/ "].flatMap((r) => VA_H6.flatMap((n) => [`${r}${n}: 400 bad-path (bekannt H6)`, `${r}${n}: keine Unteranfrage`])),
    ersetze: [[SETTINGS, VA_CLEAN, VA_CLEAN.replace(".map(encodeURIComponent)", ".map((t) => encodeURIComponent(t).replace(/[!'()*~]/g, (c) => \"%\" + c.charCodeAt(0).toString(16).toUpperCase()))")]] },
  { satz: "vertrag-adresse", ziel: ["schlichter Name: Praefix ist das Paket", ...VA_NAMEN.map((n) => `${n}: der Spiegel bekommt genau diesen Pfad`),
      ...["c", "l"].flatMap((r) => [`/${r}/ schlichter Name: Praefix ist der Raumordner`, ...VA_NAMEN.map((n) => `/${r}/ ${n}: der Spiegel bekommt genau diesen Pfad`)]),
      "/s/ Unterordner: die Adresse hat acht Segmente", "/s/ Unterordner: 404 no-route", "/s/ Unterordner: keine Unteranfrage"],
    ersetze: [[SETTINGS, VA_CLEAN, VA_CLEAN.replace(".replace(/^\\/+/, \"\")", ".replace(/^\\/*[^/]*\\/+/, \"\")")]] },
  { satz: "vertrag-adresse", ziel: ["Releasename mit Punkt: 200", "Releasename mit Punkt: das eigene Paket"],
    ersetze: [[SETTINGS, VA_RET, VA_RET.replace("encodeURIComponent(release)", "encodeURIComponent(release).replace(/\\./g, \"%2E\")")]] },
  { satz: "vertrag-adresse", ziel: ["Releasename mit Leerzeichen: 400 bad-path"],
    ersetze: [[SETTINGS, VA_RET, VA_RET.replace("encodeURIComponent(release)", "encodeURIComponent(release.replace(/ /g, \"_\"))")]] },
  // ---- vertrag-adresse, die drei anderen Raeume (stre-T-183).
  // Falscher Raumbuchstabe: das Tor weist das Release im fremden Raum ab.
  { satz: "vertrag-adresse", ziel: VA_ANGENOMMEN("c"), ersetze: [[SETTINGS, VA_C, VA_C.replace("\"c\"", "\"a\"")]] },
  { satz: "vertrag-adresse", ziel: VA_ANGENOMMEN("l"), ersetze: [[SETTINGS, VA_L, VA_L.replace("\"l\"", "\"c\"")]] },
  // Release anders kodiert als das Tor es kennt.
  { satz: "vertrag-adresse", ziel: ["/c/ Releasename mit Punkt: 200", "/c/ Releasename mit Punkt: der eigene Ordner"],
    ersetze: [[SETTINGS, VA_C, VA_C.replace("encodeURIComponent(release)", "encodeURIComponent(release).replace(/\\./g, \"%2E\")")]] },
  { satz: "vertrag-adresse", ziel: ["/l/ Releasename mit Punkt: 200", "/l/ Releasename mit Punkt: der eigene Ordner"],
    ersetze: [[SETTINGS, VA_L, VA_L.replace("encodeURIComponent(release)", "encodeURIComponent(release).replace(/\\./g, \"%2E\")")]] },
  { satz: "vertrag-adresse", ziel: ["/c/ Releasename mit Leerzeichen: 400 bad-path"],
    ersetze: [[SETTINGS, VA_C, VA_C.replace("encodeURIComponent(release)", "encodeURIComponent(release.replace(/ /g, \"_\"))")]] },
  { satz: "vertrag-adresse", ziel: ["/l/ Releasename mit Leerzeichen: 400 bad-path"],
    ersetze: [[SETTINGS, VA_L, VA_L.replace("encodeURIComponent(release)", "encodeURIComponent(release.replace(/ /g, \"_\"))")]] },
  // /s/: Traeger vertauscht, das Tor sieht die Variante als Release.
  { satz: "vertrag-adresse", ziel: ["/s/ die Moduladresse ist eine /s/-Adresse mit Schluessel und Traeger",
      "/s/ schlichter Name: 200", "/s/ schlichter Name: das Manifest des Traegers wird gelesen",
      "/s/ schlichter Name: genau eine Dateianfrage an den Spiegel", "/s/ schlichter Name: Praefix ist der geteilte Ordner",
      ...VA_S_FLACH.flatMap((n) => [`/s/ ${n}: 200`, `/s/ ${n}: genau eine Dateianfrage an den Spiegel`, `/s/ ${n}: der Spiegel bekommt genau diesen Namen`]),
      "/s/ Traeger mit Punkt im Release: 200", "/s/ Traeger mit Punkt im Release: genau eine Dateianfrage an den Spiegel",
      "/s/ Unterordner, derselbe Name flach: 200", "/s/ Unterordner, derselbe Name flach: der Spiegel bekommt genau diesen Namen"],
    ersetze: [[SETTINGS, VA_S, VA_S.replace("traeger.release, traeger.variant", "traeger.variant, traeger.release")]] },
  // /s/: der Unterordner wird zum Basisnamen, die Adresse hat sieben Segmente.
  { satz: "vertrag-adresse", ziel: ["/s/ Unterordner: die Adresse hat acht Segmente", "/s/ Unterordner: 404 no-route", "/s/ Unterordner: keine Unteranfrage"],
    ersetze: [[SETTINGS, VA_S, VA_S.replace("encodeURIComponent(variant), clean]", "encodeURIComponent(variant), clean.split(\"/\").pop()]")]] },
  // /s/: ohne Traegerpruefung baut das Modul eine Adresse mit Kreaturrelease.
  { satz: "vertrag-adresse", ziel: ["/s/ Kreaturrelease als Traeger: keine Adresse"],
    ersetze: [[SETTINGS, "    if (!istTraeger(traeger)) return null\n    return [\"s\"", "    if (!traeger) return null\n    return [\"s\""]] },
  // stre-T-781: der Melder. Takt, Deckel, Antwort und Entladen.
  // Ein Zeitgeber je Meldung, wie bis stre-T-781.
  { satz: "melder", ziel: ["Schwall: zwischen zwei POSTs liegen mindestens 3 s"], ersetze: [[REPORT, "  plane(Math.max(FENSTER_MS + Math.random() * VERSATZ_MS, fensterRest()))", "  setTimeout(flush, FENSTER_MS)"]] },
  // Eine Schlange, die zu klein ist, verliert im Schwall.
  { satz: "melder", ziel: ["Schwall: alle 40 Meldungen kommen an", "60: alle 60 kommen an"], ersetze: [[REPORT, "const SCHLANGE_MAX = 200", "const SCHLANGE_MAX = 10"]] },
  // Ein fester Aufschlag statt des Zufalls.
  { satz: "melder", ziel: ["Zufall 0: der erste POST nach 3 s"], ersetze: [[REPORT, "FENSTER_MS + Math.random() * VERSATZ_MS", "FENSTER_MS + (Math.random() + 0.1) * VERSATZ_MS"]] },
  // Kein Zufall.
  { satz: "melder", ziel: ["Zufall 0,5: der erste POST 500 ms spaeter"], ersetze: [[REPORT, "FENSTER_MS + Math.random() * VERSATZ_MS", "FENSTER_MS + 0 * VERSATZ_MS"]] },
  // Kein Stapeldeckel.
  { satz: "melder", ziel: ["60: kein Stapel ueber 50 Eintraegen", "60: je Minute hoechstens 50 Eintraege"], ersetze: [[REPORT, "  const stapel = queue.slice(0, Math.min(STAPEL_MAX, rest))", "  const stapel = queue.slice(0)"]] },
  // Kein Minutenbudget.
  { satz: "melder", ziel: ["60: je Minute hoechstens 50 Eintraege"], ersetze: [[REPORT, "  return MINUTE_MAX - budgetGesendet", "  return MINUTE_MAX"]] },
  // Der Stapel verlaesst die Schlange vor der Antwort, wie bis stre-T-781.
  { satz: "melder", ziel: ["503: die Eintraege kommen im naechsten POST wieder", "60: alle 60 kommen an"], ersetze: [[REPORT, "  const stapel = queue.slice(0, Math.min(STAPEL_MAX, rest))", "  const stapel = queue.splice(0, Math.min(STAPEL_MAX, rest))"]] },
  // Linearer statt verdoppelnder Abstand.
  { satz: "melder", ziel: ["503: der zweite Versuch kommt 6 s nach dem ersten", "immer 503: die Wiederholungen nach 6, 12 und 24 s"], ersetze: [[REPORT, "    planeNeu(FENSTER_MS * 2 ** versuche + Math.random() * VERSATZ_MS)", "    planeNeu(FENSTER_MS * versuche + Math.random() * VERSATZ_MS)"]] },
  // Kein Zufall auf die Wiederholung.
  { satz: "melder", ziel: ["503 mit Zufall 0,5: der zweite Versuch kommt 6,5 s nach dem ersten"], ersetze: [[REPORT, "    planeNeu(FENSTER_MS * 2 ** versuche + Math.random() * VERSATZ_MS)", "    planeNeu(FENSTER_MS * 2 ** versuche)"]] },
  // Ein Erfolg nimmt den Stapel nicht aus der Schlange: er geht wieder.
  { satz: "melder", ziel: ["503 einmal: danach kein weiterer POST"], ersetze: [[REPORT, "    queue.splice(0, stapel.length)\n    versuche = 0\n    // Waehrend des await", "    versuche = 0\n    // Waehrend des await"]] },
  // Keine Versuchsgrenze.
  { satz: "melder", ziel: ["immer 503: ein Erstversuch und drei Wiederholungen"], ersetze: [[REPORT, "const VERSUCHE_MAX = 3", "const VERSUCHE_MAX = Infinity"]] },
  // Still verwerfen.
  { satz: "melder", ziel: ["immer 503: genau eine Warnung"], ersetze: [[REPORT, "    console.warn(`Beneos Stream | ${stapel.length} failure", "    console.debug(`Beneos Stream | ${stapel.length} failure"]] },
  // Die Warnung nennt die Adresse.
  { satz: "melder", ziel: ["immer 503: die Warnung nennt weder Adresse noch Schluessel"], ersetze: [[REPORT, "and were dropped`)", "and were dropped: ${stapel[0].url}`)"]] },
  // Verworfen, aber in der Schlange gelassen.
  { satz: "melder", ziel: ["immer 503: eine spaetere Meldung geht wieder normal raus"], ersetze: [[REPORT, "    queue.splice(0, stapel.length)\n    versuche = 0\n    // Ohne Adresse", "    versuche = 0\n    // Ohne Adresse"]] },
  // Ein Wurf wird verworfen statt wiederholt.
  { satz: "melder", ziel: ["Wurf: die Meldung kommt im zweiten POST"], ersetze: [[REPORT, "const wiederholbar = (status) => status === 503 || status === 0", "const wiederholbar = (status) => status === 503"]] },
  // Jede Abweisung wird wiederholt.
  { satz: "melder", ziel: ["400: genau ein POST"], ersetze: [[REPORT, "const wiederholbar = (status) => status === 503 || status === 0", "const wiederholbar = (status) => status >= 400 || status === 0"]] },
  // Das Ende eines POST plant nicht nach: die Meldung strandet.
  { satz: "melder", ziel: ["laufender POST: die zweite Meldung geht ohne weitere Meldung raus", "60: alle 60 kommen an"], ersetze: [[REPORT, "  if (queue.length) plane(fensterRest())\n}", "}"]] },
  // Kein Hoerer beim Entladen.
  { satz: "melder", ziel: ["pagehide: sofort genau ein POST", "pagehide: mit keepalive", "pagehide: alle drei Eintraege"], ersetze: [[REPORT, "globalThis.addEventListener(\"pagehide\", beimEntladen)", "globalThis.addEventListener(\"pagehid\", beimEntladen)"]] },
  // Ohne keepalive geht der letzte POST beim Entladen verloren.
  { satz: "melder", ziel: ["pagehide: mit keepalive"], ersetze: [[REPORT, "      keepalive: true,", "      keepalive: false,"]] },
  // Der Entlade-POST laesst seine Eintraege in der Schlange.
  { satz: "melder", ziel: ["pagehide: der naechste POST traegt nur die neue Meldung"], ersetze: [[REPORT, "  queue.splice(ab, stapel.length)\n", ""]] },
  // Der Entlade-POST schickt auch, was gerade unterwegs ist.
  { satz: "melder", ziel: ["pagehide waehrend eines POST: nur die Meldung, die nicht unterwegs ist"], ersetze: [[REPORT, "  const ab = flushing ? unterwegs : 0", "  const ab = 0"]] },
  // Keine Entdopplung.
  { satz: "melder", ziel: ["dieselbe Adresse mit demselben Grund zaehlt einmal, ein anderer Grund extra"], ersetze: [[REPORT, "  if (seen.has(id)) return", "  if (false) return"]] },
  // Ohne Verbindung plant der Takt nicht weiter: die Meldung strandet.
  { satz: "melder", ziel: ["offline, dann online: die Meldung geht ohne Folgemeldung raus"], ersetze: [[REPORT, "  if (isOffline()) {\n    plane(FENSTER_MS)\n", "  if (isOffline()) {\n"]] },
  // Kein Deckel auf der Schlange.
  { satz: "melder", ziel: ["Deckel: 200 Meldungen gezaehlt, die 201. nicht"], ersetze: [[REPORT, "const SCHLANGE_MAX = 200", "const SCHLANGE_MAX = Infinity"]] },
  // Die abgewiesene Meldung landet trotzdem in seen und kommt nie wieder.
  { satz: "melder", ziel: ["Deckel: die abgewiesene Meldung findet spaeter doch Platz"], ersetze: [[REPORT, "  if (queue.length >= SCHLANGE_MAX) return\n  seen.add(id)\n", "  seen.add(id)\n  if (queue.length >= SCHLANGE_MAX) return\n"]] },
  // Gemeldet auch ohne Verbindung.
  { satz: "melder", ziel: ["offline: kein POST an /report"], ersetze: [[REPORT, "  if (isOffline()) {\n    plane(FENSTER_MS)", "  if (false) {\n    plane(FENSTER_MS)"]] },
  // stre-T-124 Teil M: das Sitzungszeichen. Jede Grenze, der Rueckweg, das Netz.
  { satz: "zeichen", ziel: ["Zaehlprobe: der Schluessel steht 0 Mal in Adressen, die Browser und Netz sehen", "Zaehlprobe: das Zeichen steht in jeder dieser Adressen", "Textur-Abruf geht mit Zeichen ans Netz", "Zusage geht mit Zeichen ans Netz", "Denied: token, zweiter Abruf mit Schluessel", "Denied: token, Zeichen verworfen"],
    ersetze: [[FETCH, "      const leitung = zeichenAdresse(url)\n", "      const leitung = url\n"]] },
  { satz: "zeichen", ziel: ["Katalog geht mit Zeichen ans Netz", "Modus aus, Zeichen angenommen: ein Abruf mit Zeichen"],
    ersetze: [[FETCH, "      const leitung = zeichenAdresse(url)\n", "      const leitung = url\n"],
              [INSTALL, "  const adresse = zeichenAdresse(`", "  const adresse = (`"]] },
  // Kalt-Review und Nachpruefung 01.12. (beide critical): den Schluessel gibt
  // es nur fuer einen ganzen https-Wert am Tor, alles andere wird `-`.
  { satz: "zeichen", ziel: ["fremd: kein Schluessel"],
    ersetze: [[ZEICHEN, " || !torHost(adresse.hostname)) return null", ") return null"]] },
  { satz: "zeichen", ziel: ["abfrage: kein Schluessel", "pfad: kein Schluessel", "protokollrelativ: kein Schluessel", "tab: kein Schluessel", "html: kein Schluessel", "json: kein Schluessel", "kodiert: kein Schluessel", "preCreate, eingebettet: kein Schluessel"],
    ersetze: [[ZEICHEN, "(_, trenner, raum) => `${trenner}${raum}${trenner}-`", "(_, trenner, raum) => `${trenner}${raum}${trenner}${encodeURIComponent(streamKey())}`"]] },
  { satz: "zeichen", ziel: ["http: kein Schluessel"],
    ersetze: [[ZEICHEN, "adresse.protocol !== \"https:\" || ", "false || "], [ZEICHEN, "/^(https:\\/\\/[^/?#]+\\/)([^/?#]+)\\/([^/?#]+)(.*)$/s.exec(text)", "/^(https?:\\/\\/[^/?#]+\\/)([^/?#]+)\\/([^/?#]+)(.*)$/s.exec(text)"]] },
  { satz: "zeichen", ziel: ["fremd: kein z. mehr", "abfrage: kein z. mehr", "pfad: kein z. mehr", "protokollrelativ: kein z. mehr", "tab: kein z. mehr", "html: kein z. mehr", "http: kein z. mehr", "json: kein z. mehr", "kodiert: kein z. mehr"],
    ersetze: [[ZEICHEN, "  return torwertMitSchluessel(text, streamKey()) ?? maskiert(text)\n", "  return torwertMitSchluessel(text, streamKey()) ?? text\n"]] },
  // Der alte Fehler der Nachpruefung: ein Muster, das nur ASCII-Hosts kennt,
  // und keine Maske dahinter. Rot erst mit beidem.
  { satz: "zeichen", ziel: ["Torhost mit Unterstrich: kein z. mehr"],
    ersetze: [[ZEICHEN, "  return torwertMitSchluessel(text, streamKey()) ?? maskiert(text)\n", "  return torwertMitSchluessel(text, streamKey()) ?? text\n"],
              [ZEICHEN, " || !torHost(adresse.hostname)) return null", " || !/^[A-Za-z0-9.-]+$/.test(adresse.hostname) || !torHost(adresse.hostname)) return null"]] },
  { satz: "zeichen", ziel: ["json: kein z. mehr", "kodiert: kein z. mehr"],
    ersetze: [[ZEICHEN, "`(\\\\/|\\\\\\\\\\\\/|%2[Ff])(${ZEICHEN_RAEUME.join(\"|\")})\\\\1z", "`(\\\\/)(${ZEICHEN_RAEUME.join(\"|\")})\\\\1z"]] },
  { satz: "zeichen", ziel: ["eigenes Tor: preUpdate tauscht in die Schluesselform", "eigenes Tor: preCreate tauscht in die Schluesselform"],
    ersetze: [[ZEICHEN, "  return h === GATE_ZONE || h.endsWith(\".\" + GATE_ZONE)\n", "  return false\n"]] },
  // ... und die drei Warnungen.
  { satz: "zeichen", ziel: ["Schluesselwechsel im Abruf: ein zweiter Abruf fuer den neuen Schluessel", "Schluesselwechsel im Abruf: danach ein Zeichen fuer den neuen"],
    ersetze: [[ZEICHEN, "    if (gefragtFuer && streamKey() && streamKey() !== gefragtFuer) void zeichenHolen()\n", ""]] },
  { satz: "zeichen", ziel: ["gueltigBis 100 Tage: Erneuerung nach hoechstens 24 h geplant"],
    ersetze: [[ZEICHEN, "Math.min(Number(inhalt?.gueltigBis) * 1000, uhr.jetzt() + HOECHSTDAUER_MS)", "Number(inhalt?.gueltigBis) * 1000"]] },
  { satz: "zeichen", ziel: ["Modus aus, Zeichen abgewiesen: der Katalog laedt mit Schluessel", "Modus aus, Zeichen abgewiesen: zweiter Abruf mit Schluessel"],
    ersetze: [[INSTALL, "  if (istZeichenAdresse(adresse) && zeichenAbgewiesen(response)) {\n", "  if (false) {\n"]] },
  { satz: "zeichen", ziel: ["vorbereitetes Feld traegt das Zeichen", "Videokachel traegt das Zeichen", "Medientag src traegt das Zeichen"],
    ersetze: [[ZEICHEN, "  return zeichenAdresse(leinwandAdresse(src))\n", "  return leinwandAdresse(src)\n"]] },
  { satz: "zeichen", ziel: ["Schild: die abgewiesene Adresse mit Zeichen findet ihre Szene"],
    ersetze: [[FETCH, "      const url = schluesselAdresse(roh)\n", "      const url = roh\n"]] },
  { satz: "zeichen", ziel: ["streamAdressenVon fuehrt die Schluesselform", "Schild: die abgewiesene Adresse mit Zeichen findet ihre Szene"],
    ersetze: [[ONLINE, "raus.push(schluesselAdresse(leinwandAdresse(s)))", "raus.push(leinwandAdresse(s))"]] },
  { satz: "zeichen", ziel: ["/zeichen per POST"], ersetze: [[ZEICHEN, "        method: \"POST\",\n", "        method: \"GET\",\n"]] },
  { satz: "zeichen", ziel: ["/zeichen traegt den Schluessel im Rumpf, nicht in der Adresse"],
    ersetze: [[ZEICHEN, "body: JSON.stringify({ key: schluessel }),", "body: JSON.stringify({ schluessel }),"]] },
  // F1: baute die Schluesselform das Zeichen ein, erbten fremde Flags es.
  { satz: "zeichen", ziel: ["leinwandAdresse bleibt in Schluesselform", "fremde Leser: vorbereitet in Schluesselform", "assetUrl bleibt in Schluesselform"],
    ersetze: [[SETTINGS, "  const schluessel = encodeURIComponent(streamKey())\n", "  const schluessel = globalThis.__beneosZeichen?.() || encodeURIComponent(streamKey())\n"],
              [ZEICHEN, "let stand = null // { zeichen, bisMs, fuer }\n", "let stand = null // { zeichen, bisMs, fuer }\nglobalThis.__beneosZeichen = () => aktuellesZeichen()\n"]] },
  { satz: "zeichen", ziel: ["preUpdateJournalEntry: kein z. mehr", "preUpdateMacro: kein z. mehr", "preUpdateSetting: kein z. mehr", "preUpdateActor: kein z. mehr", "preUpdate: zurueck in Schluesselform"],
    ersetze: [[ZEICHEN, "      try { if (enthaeltZeichen(aenderung)) tiefTauschen(aenderung) } catch (_) { /* das Schreiben geht vor */ }\n", "      void aenderung\n"]] },
  { satz: "zeichen", ziel: ["preCreate: kein z. in der Quelle"],
    ersetze: [[ZEICHEN, "        if (Object.keys(diff).length) doc.updateSource(diff)\n", "        void diff\n"]] },
  { satz: "zeichen", ziel: ["Denied: token, zweiter Abruf mit Schluessel", "Denied: token, die Antwort ist die des Schluessels", "Denied: token, Zeichen verworfen"],
    ersetze: [[FETCH, "        if (istZeichenAdresse(leitung) && zeichenAbgewiesen(response)) {\n", "        if (false) {\n"]] },
  // Der Katalog hat seit dem Kalt-Review 01.12. zwei Rueckwege, im Ersatz und
  // in listReleases selbst; rot wird er erst ohne beide.
  { satz: "zeichen", ziel: ["401 token-invalid am Katalog, zweiter Abruf mit Schluessel", "401 token-invalid am Katalog, kein Wurf"],
    ersetze: [[FETCH, "        if (istZeichenAdresse(leitung) && zeichenAbgewiesen(response)) {\n", "        if (false) {\n"],
              [INSTALL, "  if (istZeichenAdresse(adresse) && zeichenAbgewiesen(response)) {\n", "  if (false) {\n"]] },
  { satz: "zeichen", ziel: ["503: kein Wurf", "Netzfehler: kein Wurf", "Zeitueberschreitung: kein Wurf"],
    ersetze: [[ZEICHEN, "      planen(FEHLSCHLAG_WARTEN_MS)\n      return aktuellesZeichen()\n", "      throw e\n"]] },
  // F3: holte nur die Spielleitung ein Zeichen, luede der Spieler mit Schluessel.
  { satz: "zeichen", ziel: ["Spieler fragt /zeichen", "Spieler hat ein Zeichen"],
    ersetze: [[ZEICHEN, "    if (!schluessel || !basis) return \"\"\n", "    if (!schluessel || !basis || !globalThis.game?.user?.isGM) return \"\"\n"]] },
  { satz: "zeichen", ziel: ["Restlaufzeit 130 s: Erneuerung nach 65 s geplant", "Restlaufzeit 24 h: Erneuerung nach 12 h geplant"],
    ersetze: [[ZEICHEN, "      planen((bisMs - uhr.jetzt()) / 2)\n", "      planen(bisMs - uhr.jetzt() - 2 * 60 * 60 * 1000)\n"]] },
  { satz: "zeichen", ziel: ["weniger als 60 s Rest: kein Zeichen mehr, Schluessel in der Adresse"],
    ersetze: [[ZEICHEN, "  if (stand.bisMs - uhr.jetzt() <= MINDESTREST_MS) return \"\"\n", ""]] },
  { satz: "zeichen", ziel: ["der geplante Lauf holt ein neues Zeichen", "ein neues Zeichen meldet sich ueber beneosStreamZeichen", "Restlaufzeit 24 h: Erneuerung nach 12 h geplant"],
    ersetze: [[ZEICHEN, "  zeitgeber = uhr.setTimeout(() => { zeitgeber = null; return zeichenHolen() }", "  zeitgeber = uhr.setTimeout(() => { zeitgeber = null }"]] },
  { satz: "zeichen", ziel: ["ein altes Zeichen in einer Medienadresse wird das neue"],
    ersetze: [[ZEICHEN, "  if (!formen.includes(t.stelle) && !ZEICHEN_FORM.test(t.stelle)) return url\n", "  if (!formen.includes(t.stelle)) return url\n"]] },
  { satz: "zeichen", ziel: ["Konsolenzeile mit Zeichen ist maskiert"],
    ersetze: [[REPORT, "/[^/\\\\s\"'<>]+`, \"g\")", "/[A-Za-z0-9_-]{16,64}`, \"g\")"]] },
  { satz: "zeichen", ziel: ["[Struktur] stream-klang.mjs baut Klaenge ueber medienAdresse"],
    ersetze: [[KLANG, "  const soll = medienAdresse(quelle)\n", "  const soll = leinwandAdresse(quelle)\n", 2, 1]] },
  { satz: "zeichen", ziel: ["[Struktur] stream-bilder.mjs zeigt ueber medienAdresse an"],
    ersetze: [[BILDER, "const tor = medienAdresse(adresse)", "const tor = leinwandAdresse(adresse)"]] },
  { satz: "zeichen", ziel: ["[Struktur] stream-karten.mjs Kartenbild ueber zeichenAdresse"],
    ersetze: [[KARTEN, "    src: zeichenAdresse(assetUrl(wer.release, \"\", eintrag.pfad)),", "    src: assetUrl(wer.release, \"\", eintrag.pfad),"]] },
  // Klappkarten ueber den Abrufweg (stre-T-698, Befund B1 aus stre-T-062).
  { satz: "klappkarten", ziel: ["Blatt: Vorderseite ist blob:", "Blatt: Rueckseite ist blob:", "Blatt: kein Schluessel in den Karten",
    "Blatt: drei Bilder gehalten", "Blatt: die Karten wurden am Tor geholt", "Ersatz: beide Karten blob:", "Ersatz: kein Schluessel in den Karten"],
    ersetze: [[SHEET, "    beneosBildAusVorrat(root, sheet, { nachDemLaufenden: true }).catch(", "    Promise.resolve().catch("]] },
  { satz: "klappkarten", ziel: ["Begleiter: beide Karten blob:", "Begleiter: kein Schluessel in den Karten", "Begleiter: zwei Bilder gehalten"],
    ersetze: [[COMP, "    beneosBildAusVorrat(node, this, { nachDemLaufenden: true }).catch(", "    Promise.resolve().catch("]] },
  { satz: "klappkarten", ziel: ["Begleiter abgebaut: alles losgelassen"],
    ersetze: [[COMP, "    this.element = null;\n    bilderLoslassen(this);\n", "    this.element = null;\n"]] },
  { satz: "klappkarten", ziel: ["Reihe: ein Rerender ohne Karte laesst sie los"],
    ersetze: [[BILDER, "  const lauf = nachDemLaufenden && davor\n", "  const lauf = false && davor\n"]] },
  // Nachzug Kalt-Review ce49f39: W1 (Halter nach dem Schliessen), W2 (nur der
  // Nachtausch in Reihe), W3 (Set-Bonus-Reiter tauscht nach dem await).
  { satz: "klappkarten", ziel: ["Nach close: beide zu, nichts gehalten"],
    ersetze: [[BILDER, "  if (fenster?.rendered === false) {\n    allesLoslassen(fenster)\n    return leer\n  }\n", ""]] },
  { satz: "klappkarten", ziel: ["Begleiter abgebaut: nichts gehalten"],
    ersetze: [[BILDER, "  const lebt = (el) => el.isConnected || lebendeNachricht(fenster)\n", "  const lebt = () => true\n"]] },
  { satz: "klappkarten", ziel: ["Seitenwechsel: neue Seite getauscht, waehrend die alte noch laedt"],
    ersetze: [[BILDER, "  const lauf = nachDemLaufenden && davor\n", "  const lauf = davor\n"]] },
  { satz: "klappkarten", ziel: ["Reiter: das Symbol ist blob:"],
    ersetze: [[BONUSTAB, "    beneosBildAusVorrat(root, sheet, { nachDemLaufenden: true }).catch(", "    Promise.resolve().catch("]] },
  { satz: "klappkarten", ziel: ["Reihe: loslassen raeumt den Halter"],
    ersetze: [[BILDER, "  return allesLoslassen(halter)\n", "  return 0\n"]] },
  // Umstellung (stre-T-064) durch das Schreibnetz: schreibt die Umstellung die
  // Toradresse statt der schluesselfreien Form, darf das Netz den Schluessel
  // nicht durchlassen, ohne dass die Probe es merkt.
  { satz: "zeichen", ziel: ["Umstellung: Ziel ist beneos://", "Umstellung nach dem Netz: kein Schluessel"],
    ersetze: [[SETTINGS, "export function schluesselfreiAdresse(url, { zone = false } = {}) {\n  if (!streamKey()) return url\n", "export function schluesselfreiAdresse(url, { zone = false } = {}) {\n  return url\n"]] },
  // stre-T-788 (MO-124): Die Art des Manifest-Fehlers (`grund`) entscheidet den
  // Grund im Umstellfenster. Bis hierher verfaelschte keine Sabotage sie, die
  // vier T-788-Proben im Satz rueckfall standen unbewacht (M5-Nachlauf). Die
  // Eintraege stehen am Ende, damit die S-Nummern davor gleich bleiben.
  { satz: "rueckfall", ziel: ["T-788 404: Kennung fehlt","T-788 410: Kennung fehlt"], ersetze: [[INSTALL, "response.status === 410 ? \"fehlt\" : \"kaputt\")", "response.status === 410 ? \"kaputt\" : \"kaputt\")"]] }, // MO-124 a
  { satz: "rueckfall", ziel: ["T-788 500: Kennung kaputt"], ersetze: [[INSTALL, "response.status === 410 ? \"fehlt\" : \"kaputt\")", "response.status === 410 ? \"fehlt\" : \"fehlt\")"]] }, // MO-124 b
  { satz: "rueckfall", ziel: ["T-788 abgewiesen: Kennung abgewiesen, Text gleich"], ersetze: [[INSTALL, "localize(\"BENEOS.Stream.ManifestDenied\"), \"abgewiesen\")", "localize(\"BENEOS.Stream.ManifestDenied\"), \"kaputt\")"]] }, // MO-124 c
  { satz: "rueckfall", ziel: ["T-788 kaputtes Manifest: Kennung kaputt"], ersetze: [[INSTALL, "`stream manifest malformed for ${release}/${variant}`, \"kaputt\")", "`stream manifest malformed for ${release}/${variant}`, \"fehlt\")"]] }, // MO-124 d
  { satz: "rueckfall", ziel: ["T-788 abgewiesen: Kennung abgewiesen, Text gleich","T-788 404: Kennung fehlt","T-788 410: Kennung fehlt","T-788 500: Kennung kaputt","T-788 kaputtes Manifest: Kennung kaputt"], ersetze: [[INSTALL, "  return Object.assign(new Error(text), { grund })", "  return new Error(text)"]] }, // MO-124 e
  // Der 410-Arm derselben Bedingung: a und b verfaelschen nur ihr Ergebnis,
  // der Wegfall von `|| response.status === 410` blieb gruen (Kalt-Review MO-124).
  { satz: "rueckfall", ziel: ["T-788 410: Kennung fehlt"], ersetze: [[INSTALL, "response.status === 404 || response.status === 410 ? \"fehlt\"", "response.status === 404 ? \"fehlt\""]] }, // MO-124 f
  // MO-126: der Vorhaken zaehlt die Anker beider Baenke (tools/haken/sabotage-anker.test.mjs).
  // a bis d sabotieren den Zaehler, e den Fall selbst (wie 03da2f8b), f den
  // Import ohne Lauf, g die Wache im Haken.
  { satz: "ankerbank", ziel: ["alter S352-Anker gegen das heutige stream-karten.mjs meldet genau S352", "und der Befund nennt die Trefferzahl 0", "doppelter Anker meldet einen Befund", "Neuanlage auf eine liegende Datei meldet einen Befund", "eine nicht lesbare Datei meldet einen Befund statt abzubrechen"], ersetze: [[ERSETZE_LIB, "    if (r.fehler) befunde.push({ nr: i + 1, fehler: r.fehler })", "    if (false) befunde.push({ nr: i + 1, fehler: r.fehler })"]] }, // MO-126 a
  { satz: "ankerbank", ziel: ["alter S352-Anker gegen das heutige stream-karten.mjs meldet genau S352"], ersetze: [[ERSETZE_LIB, "befunde.push({ nr: i + 1,", "befunde.push({ nr: i,"]] }, // MO-126 b
  { satz: "ankerbank", ziel: ["doppelter Anker meldet einen Befund"], ersetze: [[ERSETZE_LIB, "    if (stellen.length !== anzahl) {", "    if (stellen.length < anzahl) {"]] }, // MO-126 c
  { satz: "ankerbank", ziel: ["Neuanlage auf eine liegende Datei meldet einen Befund"], ersetze: [[ERSETZE_LIB, "      if (liegt(datei)) return { fehler:", "      if (false) return { fehler:"]] }, // MO-126 d
  { satz: "ankerbank", ziel: ["Stream-Bank: kein Anker mit falscher Trefferzahl"], ersetze: [[KARTEN, "    return { src: null, breite: null, hoehe: null, platzhalter: null }", "    return { src: null, breite: null, hoehe: null, platzhalter: undefined }"]] }, // MO-126 e
  { satz: "ankerbank", ziel: ["der Import laesst console.log unveraendert"], ersetze: [[BANK_SELBST, "export { SABOTAGEN };\n", "export { SABOTAGEN };\nlaufumgebung();\n"]] }, // MO-126 f
  { satz: "wachen", ziel: ["stre.sh faehrt mindestens 16 Saetze"], ersetze: [[WACHE_STRE, "  fahre \"tools/haken/sabotage-anker.test.mjs\" \"sabotage-anker.test.mjs\"", "  : fahre \"tools/haken/sabotage-anker.test.mjs\" \"sabotage-anker.test.mjs\""]] }, // MO-126 g
  { satz: "ankerbank", ziel: ["Bench-Bank: kein Anker mit falscher Trefferzahl"], ersetze: [[CLOUD, "return zerlegeAdresse(adresse) ? \"tor\" : \"oertlich\"", "return zerlegeAdresse(adresse) ? \"tor\" : \"ortlich\""]] }, // MO-126 h: Produktcode bricht einen Bench-Anker
  { satz: "ankerbank", ziel: ["die Pruefung beider Tabellen endet unter 1000 ms seit dem Start"], ersetze: [[ERSETZE_LIB, "      r = ersetze(lies, liste, liegt)", "      r = ersetze(lies, liste, liegt); const t = Date.now(); while (Date.now() - t < 1) { /* langsam */ }"]] }, // MO-126 i: der Zaehler wird langsam
  { satz: "ankerbank", ziel: ["Gegenwert: anzahl 2 bei zwei Treffern ist kein Befund"], ersetze: [[ERSETZE_LIB, "    if (stellen.length !== anzahl) {", "    if (stellen.length !== 1) {"]] }, // MO-126 j: anzahl ignoriert
  // ---------------------------------------------------------------- planen (MO-129)
  // Der Nachtlauf startet nach dem Checkout die frische ps1 genau einmal neu
  // (MO-094). Die ps1-Sabotagen standen bis hierher nur im Aufgabenordner von
  // MO-094 (sabotage-mo094-r3.mjs); P8 ist die No-op wie bei vorpush, die dort
  // gruen blieb (Kalt-Review MO-094, W1 und W2).
  { satz: "planen", ziel: ["die frisch ausgecheckte Fassung lief", "genau ein Neustart"], ersetze: [[PLANEN, "    $ausgabe = & (Get-Process -Id $PID).Path -NoProfile -NonInteractive -File (Join-Path $Baum 'tools/regression-planen.ps1') -Laufen -Nachgezogen 2>&1\n    $rcNeustart = $LASTEXITCODE\n    if ($ausgabe) { ($ausgabe | Out-String).Trim() | Out-File -FilePath $Protokoll -Append -Encoding utf8 }\n    \"== Neustart rc $rcNeustart nach $([int]((Get-Date) - $beginn).TotalSeconds) s\" | Out-File -FilePath $Protokoll -Append -Encoding utf8\n    exit $rcNeustart\n", ""]] }, // MO-129 P1 neustart-fehlt
  { satz: "planen", ziel: ["genau ein Neustart"], ersetze: [[PLANEN, "  if (-not $Nachgezogen) {\n", "  if ($true) {\n"]] }, // MO-129 P2 schleifenschutz-fehlt
  { satz: "planen", ziel: ["der Exitcode des inneren Laufs kommt aussen an", "der Lauf endet nicht mit 0"], ersetze: [[PLANEN, "    exit $rcNeustart\n", "    exit 0\n"]] }, // MO-129 P3 rc-verschluckt
  { satz: "planen", ziel: ["die Regression lief genau einmal", "genau ein Ende im Protokoll", "die Regression lief nicht"], ersetze: [[PLANEN, "    exit $rcNeustart\n    # <<< neustart\n", "    # <<< neustart\n"]] }, // MO-129 P4 exit-fehlt
  { satz: "planen", ziel: ["das Protokoll nennt nach dem Neustart die Ursache"], ersetze: [[PLANEN, "    if ($ausgabe) { ($ausgabe | Out-String).Trim() | Out-File -FilePath $Protokoll -Append -Encoding utf8 }\n", ""]] }, // MO-129 P5 ausgabe-fehlt
  { satz: "planen", ziel: ["der Nachtbaum steht danach auf B"], ersetze: [[PLANEN, "    Git-Text $Haupt @('fetch', '-q', 'origin', 'stream-beta') | Out-Null\n    if (-not (Test-Path", "    if (-not (Test-Path"]] }, // MO-129 P6 fetch-fehlt
  { satz: "planen", ziel: ["das Protokoll nennt den Neustart mit rc"], ersetze: [[PLANEN, "    \"== Neustart rc $rcNeustart nach $([int]((Get-Date) - $beginn).TotalSeconds) s\" | Out-File -FilePath $Protokoll -Append -Encoding utf8\n", ""]] }, // MO-129 P7 neustart-zeile-fehlt
  { satz: "planen", ziel: ["eine geerbte GIT_DIR erreicht das echte Repositorium nicht", "ein geerbter GIT_INDEX_FILE erreicht den echten Index nicht"], ersetze: [[PLANEN_SATZ, "\"GIT_COMMON_DIR\", \"GIT_PREFIX\"]) delete e[k]\n", "\"GIT_COMMON_DIR\", \"GIT_PREFIX\"]) void k\n"]] }, // MO-129 P8 no-op
  { satz: "planen", ziel: ["das Protokoll nennt den Neustart"], ersetze: [[PLANEN, "    \"Neustart mit der Fassung $fassung\" | Out-File -FilePath $Protokoll -Append -Encoding utf8\n", ""]] }, // MO-129 P9
  { satz: "planen", ziel: ["das Protokoll traegt das Ende des inneren Laufs", "genau ein Ende im Protokoll"], ersetze: [[PLANEN, "\"== Ende rc $rc nach $([int]((Get-Date) - $beginn).TotalSeconds) s\" | Out-File -FilePath $Protokoll -Append -Encoding utf8\n", ""]] }, // MO-129 P10
  // P11 nennt einen falschen Schalter, P15 laesst ihn ganz weg. Im ersten Lauf
  // des Satzes hatte nur Szenario 1 eine Notbremse: ohne Schalter rief sich die
  // Fassung in Szenario 2 endlos neu auf, die Bank toetete node nach 120 s vor
  // dem finally, und ueber 1800 pwsh-Prozesse blieben verwaist (Kalt-Review
  // MO-129). Seither bremsen beide Szenarien, und P15 endet an der Zaehlung.
  { satz: "planen", ziel: ["der Neustart traegt -Nachgezogen"], ersetze: [[PLANEN, "-Laufen -Nachgezogen 2>&1\n", "-Laufen -Nachgeholt 2>&1\n"]] }, // MO-129 P11
  { satz: "planen", ziel: ["genau ein Neustart"], ersetze: [[PLANEN, "-Laufen -Nachgezogen 2>&1\n", "-Laufen 2>&1\n"]] }, // MO-129 P15
  { satz: "planen", ziel: ["[Struktur] die ps1 traegt den Anker fuer die Zaehlzeile"], ersetze: [[PLANEN, "$ErrorActionPreference = 'Stop'\n", "$ErrorActionPreference = \"Stop\"\n"]] }, // MO-129 P12
  { satz: "planen", ziel: ["[Struktur] die ps1 traegt die Parameterzeile von -Nachgezogen"], ersetze: [[PLANEN, "  [Parameter(ParameterSetName = 'lauf')][switch]$Nachgezogen,\n", "  [Parameter(ParameterSetName='lauf')][switch]$Nachgezogen,\n"]] }, // MO-129 P13
  { satz: "planen", ziel: ["das Protokoll traegt die Ausgabe des inneren Laufs"], ersetze: [[PLANEN, "    & node tools/regression.mjs --nachtlauf *>&1 | Out-File -FilePath $Protokoll -Append -Encoding utf8\n", "    & node tools/regression.mjs --nachtlauf *>&1 | Out-Null\n"]] }, // MO-129 P14
];

/*
 * PROBEN, DIE KEINE SABOTAGE AM CODE ROT MACHEN KANN, je eine Zeile Grund.
 */
const VM_VORLAGE = "Aussage ueber die Vorlage des Erzeugers, nicht ueber das Modul: keine Sabotage am Modul kann sie rot machen. Bewacht beim Erzeuger, /4 in beneos-cloud-server tests/test-vertrag-manifest.php, /2 in beneos-stream-beta test_vertrag_manifest2.py; aendert ein Erzeuger seine Form, wird sie hier rot, sobald die Vorlage auf dem Integrationszweig liegt.";
const EIGENPROBEN = {
  planen: {
    "vor dem Lauf kennt haupt nur A":
      "Vorbedingung des Aufbaus (MO-094): sie stellt fest, dass der Hauptklon B erst durch den fetch des Laufs kennt. Den fetch bewacht P6 an \"der Nachtbaum steht danach auf B\".",
    "Gegenprobe: ungefiltert landet der Eintrag im Koeder-Index":
      "Gegenprobe des Koeders (MO-094): sie stellt fest, dass der Aufruf ohne Bereinigung den Koeder-Index wirklich aendert. Die Bereinigung selbst bewacht P8 an den zwei Koederproben.",
  },
  "melder": {
    "Vorbedingung: der erste POST laeuft":
      "Vorbedingung des Falles (stre-T-781): sie stellt fest, dass die Attrappe den ersten POST offen haelt. Bewacht ist \"laufender POST: die zweite Meldung geht ohne weitere Meldung raus\".",
    "Vorbedingung: offline":
      "Vorbedingung des Falles (stre-T-781): sie misst stream-online.mjs, nicht den Melder. Bewacht ist \"offline: kein POST an /report\".",
    "Vorbedingung: wieder online":
      "Vorbedingung des Falles (stre-T-781): sie misst die Probe von stream-online.mjs, nicht den Melder. Bewacht ist \"offline, dann online: die Meldung geht ohne Folgemeldung raus\".",
  },
  klappkarten: {
    "Blatt: zwei Karten eingefuegt":
      "Vorbedingung des Abschnitts: das Einfuegen gehoert dem Blatt und ist in stream-beute.test bewacht (der Rufer erreicht die Vorlage).",
    "Blatt: das Beschreibungsbild bleibt blob:":
      "Gegenwert: das Beschreibungsbild tauscht schon der Flaechenhaken, das bewacht stream-bilder.test; hier steht nur, dass der zweite Durchlauf es nicht kaputt macht.",
    "Blatt zu: alles losgelassen":
      "Der Schliesshaken laesst los, bewacht in stream-bilder.test (der close-Haken gibt beide frei).",
    "Reihe: die Karte ist blob:":
      "Vorbedingung der Reihe-Probe: ein Tausch ohne Reihe setzt die Karte ebenso; bewacht ist der Stand danach.",
    "Begleiter: zwei Karten":
      "Vorbedingung des Abschnitts: die Vorlage des Begleiters ist in stream-beute.test bewacht.",
    "Nach close: S2 haelt das geteilte Bild noch":
      "Gegenwert der W1-Probe: zeigt, dass das Bild wirklich geteilt ist; die Freigabe je Halter bewacht stream-bilder.test (der close-Haken gibt beide frei).",
    "Seitenwechsel: zu, nichts gehalten":
      "Aufraeumen nach der W2-Probe ueber den Schliesshaken, bewacht in stream-bilder.test (der close-Haken gibt beide frei).",
    "Reiter: kein Schluessel im Symbol":
      "Gegenwert: auch ungetauscht traegt das Symbol nur die schluesselfreie Form (Form a); bewacht ist der Tausch selbst ueber die Sabotage am Reiter.",
    "Reiter zu: alles losgelassen":
      "Der Schliesshaken closeActorSheetV2 laesst los, bewacht in stream-bilder.test (closeActorSheetV2, Zeile um 250).",
  },
  zeichen: {
    "ohne Wechsel: genau ein Abruf":
      "Gegenwert der Schluesselwechsel-Probe (Kalt-Review 01.12.): eine Sabotage, die nach jedem Abruf neu holt, liefe ohne Ende; die Wechsel-Seite ist per Sabotage bewacht.",
    "Umstellung: ein Feld geplant":
      "Vorbedingung von 3d: ohne geplantes Feld prueft der Abschnitt nichts. Der Plan gehoert stre-T-064 und ist dort bewacht (stream-umstellung.test).",
    "Umstellung nach dem Netz: kein z.":
      "Das Schreibnetz setzt nie ein Zeichen ein, es nimmt nur welche heraus; eine beneos://-Adresse traegt keins. Eine Sabotage, die hier ein Zeichen einsetzt, muesste ein Verhalten erfinden, das kein Codeweg hat.",
    "Umstellung nach dem Netz: Aenderung unveraendert":
      "Das Netz fasst nur Werte mit der Zeichenform an (VERDACHT); jede Sabotage, die Werte ohne Zeichen aendert, muesste ein neues Verhalten erfinden. Die Gegenseite (ein Zeichen wird getauscht) bewachen Abschnitt 3 und 3b.",
    "[Struktur] stream-zeichen.mjs ist ladbar":
      "Vorbedingung des Satzes: ohne die Datei laeuft keine Probe. Der Laeufer kann keine Datei entfernen; bewacht ist jede Probe dahinter.",
    "503: Schluessel im vorbereiteten Feld":
      "Gegenwert der Zwei-Werte-Probe (stre-T-124 Teil M): ohne Zeichen gibt es nichts zu tauschen, eine Sabotage koennte hier nur ein erfundenes Zeichen einsetzen. Der Zeichenwert ist in Abschnitt 1 bewacht, der Ablauf in Abschnitt 7.",
    "503: Schluessel im Netzabruf":
      "Gegenwert wie oben; bewacht ist der Tausch im Ersatz ueber die Zaehlprobe in Abschnitt 1.",
    "503: kein z. irgendwo":
      "Gegenwert wie oben; ohne gueltiges Zeichen setzt keine Stelle eines ein, das bewacht Abschnitt 7 (weniger als 60 s Rest).",
    "Netzfehler: Schluessel im vorbereiteten Feld":
      "Gegenwert der Zwei-Werte-Probe (stre-T-124 Teil M): ohne Zeichen gibt es nichts zu tauschen, eine Sabotage koennte hier nur ein erfundenes Zeichen einsetzen. Der Zeichenwert ist in Abschnitt 1 bewacht, der Ablauf in Abschnitt 7.",
    "Netzfehler: Schluessel im Netzabruf":
      "Gegenwert wie oben; bewacht ist der Tausch im Ersatz ueber die Zaehlprobe in Abschnitt 1.",
    "Netzfehler: kein z. irgendwo":
      "Gegenwert wie oben; ohne gueltiges Zeichen setzt keine Stelle eines ein, das bewacht Abschnitt 7 (weniger als 60 s Rest).",
    "Zeitueberschreitung: Schluessel im vorbereiteten Feld":
      "Gegenwert der Zwei-Werte-Probe (stre-T-124 Teil M): ohne Zeichen gibt es nichts zu tauschen, eine Sabotage koennte hier nur ein erfundenes Zeichen einsetzen. Der Zeichenwert ist in Abschnitt 1 bewacht, der Ablauf in Abschnitt 7.",
    "Zeitueberschreitung: Schluessel im Netzabruf":
      "Gegenwert wie oben; bewacht ist der Tausch im Ersatz ueber die Zaehlprobe in Abschnitt 1.",
    "Zeitueberschreitung: kein z. irgendwo":
      "Gegenwert wie oben; ohne gueltiges Zeichen setzt keine Stelle eines ein, das bewacht Abschnitt 7 (weniger als 60 s Rest).",
  },
  "anmeldecode": {
    "alle Sprachdateien gelesen (mindestens 13)":
      "Vorbedingung des Abschnitts Sprachen (tick-T-050): ohne gelesene Dateien waere \"jede Sprache traegt CodeSendFailed\" leer und gruen. Der Laeufer kann keine Datei entfernen; bewacht sind die beiden Proben daneben.",
  },
  "schluesselsperre": {
    "409 ohne Cloud: kein Wurf":
      "Vorbedingung (stre-T-230): ensureStreamKey faengt jeden Wurf im eigenen catch ab, ein fehlender Griff kann also nie nach aussen werfen. Bewacht ist \"409 ohne Cloud: kein Fehlerweg\", das den catch an seiner Konsolenzeile erkennt.",
  },
  "einbau": {
    "Modus an: init laeuft in der Attrappe durch":
      "Vorbedingung der Einbauprobe (stre-T-208): ohne sie koennte ein Wurf im init mit Modus an die Meldestelle verfehlen und den Befund verdecken. Bewacht ist \"Modus an: die Meldestelle ist eingebaut und haelt die Meldung im Szenenaufbau zurueck\".",
  },
  "register": {
    "die Toradresse traegt den Schluessel":
      "Vorbedingung des Datenbilds (stre-T-687): ohne Schluessel in der Toradresse waeren die Z-Proben leer gruen. Sie prueft assetUrl, nicht stream-register.mjs; bewacht sind die Z1-Proben.",
    "die alte Toradresse traegt den alten Schluessel":
      "Vorbedingung des Datenbilds (stre-T-687): die Altadresse mit getauschtem Schluessel entsteht im Pruefsatz selbst. Bewacht ist \"Z1: token mit altem Schluessel wird schluesselfrei\".",
    "die schluesselfreie Form beginnt mit beneos://":
      "Vorbedingung des Datenbilds (stre-T-687): prueft platzhalterAdresse aus stream-settings.mjs, die der Lauf nicht baut. Bewacht ist Z8.",
    "Z1: topDown null bleibt null":
      "Gegenwert (stre-T-687): schluesselfreiAdresse laesst jede Nicht-Zeichenkette stehen, und der Lauf ueberspringt sie vorher; keine Sabotage in stream-register.mjs kann null in eine Zeichenkette verwandeln, ohne Z1 schon rot zu machen.",
    "Z3: ohne Schluessel bleibt der Speicher":
      "Gegenwert (stre-T-687): ohne Schluessel laesst schluesselfreiAdresse jede Adresse stehen, auch wenn der Riegel im Lauf faellt. Bewacht ist \"Z3: ohne Schluessel kein Schreiben\" am Grund.",
    "Z5: ein fremder Host bleibt stehen":
      "Gegenwert (stre-T-687): die Hostpruefung liegt in schluesselfreiAdresse (stream-settings.mjs), nicht in diesem Lauf. Bewacht ist die Restzahl daneben.",
    "Riegel besetzt: die fremde Riegelmarke bleibt":
      "Gegenwert (stre-T-687): die Riegelmarke schreibt nachzugRiegelNehmen in stream-settings.mjs. Bewacht ist \"Riegel besetzt: nichts geschrieben, Grund riegel\".",
  },
  "vertrag-manifest": {
    "/4: schema":
      VM_VORLAGE,
    "/4: keine Rolle shared":
      VM_VORLAGE,
    "/4: kein Eintrag traegt url":
      VM_VORLAGE,
    "/2 beneos_bm_0001_markt/4k: schema":
      VM_VORLAGE,
    "/2 beneos_bm_0002_hafen/4k: schema":
      VM_VORLAGE,
    "/2 beneos_bm_0001_markt/4k: traegt geteilte Eintraege":
      VM_VORLAGE,
    "/2 beneos_bm_0002_hafen/4k: traegt geteilte Eintraege":
      VM_VORLAGE,
    "/2: Vorlage traegt mindestens ein Manifest":
      VM_VORLAGE,
  },
  "vertrag-adresse": {
    "ueber alle Faelle: jede Unteranfrage geht an den Spiegel":
      "Aussage ueber das Tor, nicht ueber das Modul: welche Unteranfragen das Tor stellt, entscheidet allein der Worker, das Modul liefert nur den Pfad. Bewacht im Worker (tools/pruefe-vertrag-adresse.mjs mit den Sabotagen in tools/pruefe-tor-sabotagen.mjs; dort bis zum Worker-Commit von stre-T-183 nur fuer /a/); hier wird sie rot, sobald ein solches Tor auf dem Integrationszweig liegt.",
  },
  export: {
    "F-14b kein Schluessel in dem, was geschrieben wird":
      "Sammelprobe ueber die vier F-14b-Proben davor: jede Sabotage, die einen Schluessel stehen laesst, macht eine von ihnen rot. Sie haelt nur fest, dass ausser diesen Feldern nichts mit Schluessel geschrieben wird.",
    "Link: href traegt den Schluessel 0 Mal":
      "Mehrfach gedeckt (Kalt-Review stre-T-142 W2): das Textnetz maskiert den href, textFrei laesst die Maske stehen, die Schluesselformen werden zu -, und Schritt 5 haelt einen Rest an. Jede Stufe hat eigene Proben mit Sabotage; eine einzelne Sabotage kann diese Probe deshalb nicht rot machen, das ist der Zweck der Staffel.",
    "Vorbedingung: die fremde Adresse traegt den fremden Schluessel":
      "Vorbedingung des Pruefsatzes (stre-T-135): sie liest nur, was der Pruefsatz aus assetUrl baut, und stellt fest, dass die E2-Proben einen fremden Schluessel sehen.",
    "ohne eigenen Schluessel: kein update":
      "Wie \"ohne Schluessel: kein update\": ohne die Pruefung in darfHeilen schriebe der Lauf trotzdem nichts, weil leinwandAdresse ohne Schluessel keine Toradresse baut und eigenerSchluessel die Adresse dann unveraendert laesst.",
    "ohne Schluessel: kein update":
      "Die Schluesselpruefung in darfHeilen spart ohne Schluessel den Lauf ueber jedes neue Dokument. Ohne sie schriebe der Lauf trotzdem nichts, weil leinwandAdresse ohne Schluessel keine Toradresse baut; das bewacht der Satz leinwand.",
    "die Toradresse traegt den Schluessel":
      "Vorbedingung des Pruefsatzes: sie liest nur, was assetUrl baut. Diese Form bewacht der Satz maske.",
    "ohne Huelle: toCompendium traegt den Schluessel einmal":
      "Vorbedingung: sie laeuft vor installStreamExport an der Attrappe des Kerns und belegt, dass die Proben danach etwas unterscheiden.",
    "ohne Huelle: exportToJSON traegt den Schluessel einmal":
      "Vorbedingung: sie laeuft vor installStreamExport an der Attrappe des Kerns und belegt, dass die Proben danach etwas unterscheiden.",
    "die fremde Huelle danach: ihr Wert bleibt":
      "Die fremde Huelle liegt ausserhalb von stream-export.mjs und bekommt nur dessen Rueckgabe. Eine Rueckgabe ohne Objekt bricht den Pruefsatz als Ganzes ab statt diese Probe rot zu machen; den Rueckgabewert bewachen die 0-Mal-Proben.",
    "das eigene Heil-Update loest kein zweites aus":
      "Die Probe laeuft unter monks-sound-enhancements, also ueber heileWert: der eigene Schluessel bleibt zeichengleich, die Aenderung ist leer, es folgt kein zweites Update. Diese Sperre bewacht \"create: eigener Schluessel bleibt zeichengleich (kein update)\" mit eigener Sabotage; den Vorfilter bewacht \"update ohne beneos:// in der Aenderung\" (Neufassung stre-T-686 Kalt-Review W4).",
  },
  flaggen: {
    "die Toradresse traegt den Schluessel":
      "Vorbedingung des Pruefsatzes: sie liest nur, was assetUrl baut. Diese Form bewacht der Satz maske; hier stellt sie nur fest, dass die Proben danach etwas unterscheiden.",
    "die schluesselfreie Form beginnt mit beneos://":
      "Vorbedingung des Pruefsatzes: sie liest nur, was platzhalterAdresse baut. Diese Form bewacht der Satz weiche; hier stellt sie nur fest, dass die Proben danach etwas unterscheiden.",
  },
  felderheilen: {
    "die Toradresse traegt den Schluessel":
      "Vorbedingung des Pruefsatzes: sie liest nur, was assetUrl baut. Diese Form bewacht der Satz maske; hier stellt sie nur fest, dass die Proben danach etwas unterscheiden.",
    "die Toradresse steht auf der heutigen Basis":
      "Vorbedingung des Pruefsatzes: der Fund T-812 liegt auf der heutigen Basis, die Probe stellt fest, dass der Satz genau diese Klasse prueft. Die Basis bewacht der Satz basis.",
    "die schluesselfreie Form beginnt mit beneos://":
      "Vorbedingung des Pruefsatzes: sie liest nur, was platzhalterAdresse baut. Diese Form bewacht der Satz weiche.",
  },
  fremdleser: {
    "T-855 Effekthuelle: die Quelle des Effekts bleibt der Platzhalter":
      "Gegenwert der Probe davor (stre-T-855): die Effekthuelle schreibt nur vorbereitete Felder, die Quelle des Effekts liegt in keinem Leinwandpfad. Dass keine Huelle _source beschreibt, bewacht der Satz leinwand (B1 Anzeige, Gegenstand: _source bleibt schluesselfrei).",
    "T-855 Gegenprobe: ein Effekt auf system.hp, das Bild aus der Quelle bleibt vorbereitet":
      "Gegenwert (stre-T-855): das Bild aus der Quelle bereitet prepareBaseData vor, bewacht im Satz leinwand; die Effekthuelle fasst hp nie an, und ein zweites Falten des schon vorbereiteten Bildes aendert nichts. Eine einzelne Sabotage an der Effekthuelle kann diese Probe nicht rot machen.",
    "die Toradresse traegt den Schluessel":
      "Vorbedingung des Pruefsatzes: sie liest nur, was assetUrl aus dem Ziel macht. Diese Form bewacht der Satz weiche; hier stellt sie nur fest, dass die Zaehlung danach etwas unterscheidet.",
    "die schluesselfreie Form beginnt mit beneos://":
      "Vorbedingung des Pruefsatzes: die Form von platzhalterAdresse bewacht der Satz weiche.",
    "F-6 nach reset: der alte steht nicht mehr darin":
      "Gegenwert der Probe davor: eine Toradresse traegt genau einen Schluessel, und dass es der neue ist, macht F-6 davor rot. Den alten koennte nur ein doppelt gebautes Ziel tragen.",
    "T-811 Vorbedingung: Welt, Synth und Kompendium tragen vorbereitet Zeichen A":
      "Vorbedingung des Abschnitts: sie liest nur, was die Vorbereitung mit dem Zeichen macht. Die Zeichenform bewacht der Satz zeichen; hier stellt sie fest, dass die Zaehlung danach etwas unterscheidet.",
    "T-811 Vorbedingung: kein Schluessel im vorbereiteten Bild":
      "Vorbedingung des Abschnitts: mit gueltigem Zeichen steht es an der Schluesselstelle, das bewacht der Satz zeichen.",
    "F-16 toCompendium ohne Schluessel":
      "Zweifach gedeckt: die Quelle bleibt schluesselfrei (F-1 toObject und F-9 bewachen das), und die Exporthuelle heilt zusaetzlich (Satz export). Eine einzelne Sabotage kann den Schluessel nicht in den Export bringen.",
  },
  fremdflaggen: {
    "die schluesselfreie Form beginnt mit beneos://":
      "Vorbedingung des Pruefsatzes: sie liest nur, was schluesselfreiAdresse aus dem Ziel macht. Diese Form bewacht der Satz weiche; hier stellt sie nur fest, dass die Proben danach etwas unterscheiden.",
    "nichts umzustellen: nichts geschrieben":
      "Dreifach gedeckt: ohne Adresse entsteht keine Aenderung, der Vorabzweig schreibt nie, und der Riegel ist in dieser Probe besetzt. Eine einzelne Sabotage kann keine Schreibung erzeugen; die Probe haelt die Erwartung fest.",
  },
  maske: {
    "[Struktur] der Kommentarfilter nimmt wirklich etwas weg":
      "Selbstprobe des Filters: rot nur, wenn stream-report.mjs keine einzige Kommentar- oder Leerzeile mehr hat. Eine Sabotage muesste die Datei leerraeumen.",
  },
  posen: {
    "Journal: keine Liste, sondern eine Zeichenkette: nicht geprueft":
      "Die Typabfrage auf die Liste ist wirkungsgleich mit der Feldabfrage darunter: eine Zeichenkette traegt kein Feld journalbilder. Eine Sabotage an ihr bleibt unsichtbar.",
    "Waise: keine Liste, sondern eine Zeichenkette: nicht geprueft":
      "Wie oben fuer tokenbilder: die Feldabfrage faengt die Zeichenkette auch ohne Typabfrage.",
  },
  klang: {
    "Basis: mit A gescheitert":
      "Vorbedingung der Attrappe: der Klang mit dem widerrufenen Schluessel scheitert. Sie beruehrt keinen Modulcode, denn sie laeuft vor dem Einbau des Hakens.",
    "Basis: nach dem Wechsel auf B ohne Haken bleibt der Klang stumm":
      "Der heutige Fehler, nachgestellt ohne stream-klang.mjs. Er beschreibt Foundry, nicht das Modul; keine Sabotage am Modul kann ihn aendern.",
    "Zweiwert 2: laeuft vor dem Wechsel":
      "Vorbedingung der Probe danach: der Klang laeuft mit dem alten Schluessel. Sie steht vor jedem Aufruf des Moduls.",
    "Szenenklang Basis: mit A gescheitert":
      "Vorbedingung der Attrappe fuer Szenenklaenge (stre-T-123): der Szenenklang mit dem widerrufenen Schluessel scheitert, bevor ein Modulaufruf geschieht.",
    "Szenenklang Basis: nach dem Wechsel ohne Haken stumm":
      "Der gemessene Fehler am Szenenklang, nachgestellt ohne Haken. Er beschreibt Foundrys sync, nicht das Modul.",
    "Szenenklang Zweiwert 2: laeuft vor dem Wechsel":
      "Vorbedingung der Probe danach: der Szenenklang laeuft mit dem alten Schluessel, vor jedem Aufruf des Moduls.",
    "keine Ausgabezeile nennt eine Adresse oder einen Schluessel":
      "Selbstprobe des Satzes ueber seine eigenen Ausgabezeilen. Sie bewacht den Pruefsatz, nicht den Modulcode.",
  },
  rueckfall: {
    "jede Sprache aus module.json hat eine Datei":
      "Vorbedingung des Sprachteils: module.json und lang/ passen zusammen. Sie gilt vor stre-T-115 und haengt an keiner Zeile dieses Baus; eine Sabotage muesste eine Sprachdatei loeschen.",
  },
  bilder: {
    "die echte Adresse traegt den Schluessel, die Maske nicht":
      "Vorbedingung der Probe (stre-T-147): sie liest nur, was leinwandAdresse und maskiere im Pruefsatz bauen, und stellt fest, dass die Medienproben die beiden Adressen unterscheiden.",
    "B3 Vorbedingung: die Toradresse von heute traegt den Schluessel":
      "Vorbedingung der Probe: sie stellt fest, dass leinwandAdresse im Pruefsatz eine Adresse mit Schluessel liefert, damit die B3-Proben den Schluessel im geoeffneten Ziel unterscheiden koennen. Sie beruehrt stream-bilder.mjs nicht; die Leseseite bewachen die Saetze leinwand und bilder an anderer Stelle.",
  },
  html: {
    "H23 heute Userinfo img: Vorbedingung mit Schluessel":
      "Vorbedingung der Probe (stre-T-153, Kalt-Review 19.11.2026): sie liest nur die Eingabe und stellt fest, dass sie den Schluessel traegt. Sie beruehrt stream-html.mjs nicht.",
    "H23 heute Userinfo Text: Vorbedingung mit Schluessel":
      "Vorbedingung der Probe (stre-T-153, Kalt-Review 19.11.2026): sie liest nur die Eingabe und stellt fest, dass sie den Schluessel traegt. Sie beruehrt stream-html.mjs nicht.",
    "H23 heute &#47; img: Vorbedingung mit Schluessel":
      "Vorbedingung der Probe (stre-T-153, Kalt-Review 19.11.2026): sie liest nur die Eingabe und stellt fest, dass sie den Schluessel traegt. Sie beruehrt stream-html.mjs nicht.",
    "H23 Vorfilter-Gedaechtnis: unter anderem Host unberuehrt":
      "Vorbedingung der Gedaechtnisprobe (stre-T-153): unter fremdem Host laesst auch der Wandler die Adresse mit Userinfo stehen (schluesselfreiAdresse kennt den Host nicht, erlaubteBasis lehnt Userinfo ab). Keine Sabotage am Vorfilter kann sie rot machen; sie stellt nur fest, dass die Folgeaussage eine echte Neuauswertung belegt.",
    "H23 heute Backslash img: Vorbedingung mit Schluessel":
      "Vorbedingung der Probe (stre-T-153, Kalt-Review 19.11.2026): sie liest nur die Eingabe und stellt fest, dass sie den Schluessel traegt. Sie beruehrt stream-html.mjs nicht.",
    "H23 heute Tab im Host img: Vorbedingung mit Schluessel":
      "Vorbedingung der Probe (stre-T-153, Kalt-Review 19.11.2026): sie liest nur die Eingabe und stellt fest, dass sie den Schluessel traegt. Sie beruehrt stream-html.mjs nicht.",
    "H23 frueher &#46; a href: Vorbedingung mit Schluessel":
      "Vorbedingung der Probe (stre-T-153, Kalt-Review 19.11.2026): sie liest nur die Eingabe und stellt fest, dass sie den Schluessel traegt. Sie beruehrt stream-html.mjs nicht.",
    "H23 frueher Leerraum img src: Vorbedingung mit Schluessel":
      "Vorbedingung der Probe (stre-T-153, Kalt-Review 19.11.2026): sie liest nur die Eingabe und stellt fest, dass sie den Schluessel traegt. Sie beruehrt stream-html.mjs nicht.",
    "H23 frueher Leerraum Fragment: Vorbedingung mit Schluessel":
      "Vorbedingung der Probe (stre-T-153, Kalt-Review 19.11.2026): sie liest nur die Eingabe und stellt fest, dass sie den Schluessel traegt. Sie beruehrt stream-html.mjs nicht.",
    "H23 frueher Leerraum data-beneos-src: Vorbedingung mit Schluessel":
      "Vorbedingung der Probe (stre-T-153, Kalt-Review 19.11.2026): sie liest nur die Eingabe und stellt fest, dass sie den Schluessel traegt. Sie beruehrt stream-html.mjs nicht.",
    "H23 frueher Leerraum a href: Vorbedingung mit Schluessel":
      "Vorbedingung der Probe (stre-T-153, Kalt-Review 19.11.2026): sie liest nur die Eingabe und stellt fest, dass sie den Schluessel traegt. Sie beruehrt stream-html.mjs nicht.",
    "H23 Fliesstext, Host gross: Vorbedingung ohne heutigen Host":
      "Vorbedingung der Probe (stre-T-153): sie liest nur die Eingabe und stellt fest, dass sie den Schluessel und nicht den heutigen Host traegt. Sie beruehrt stream-html.mjs nicht.",
    "H23 Fliesstext, Host prozentkodiert: Vorbedingung ohne heutigen Host":
      "Vorbedingung der Probe (stre-T-153): sie liest nur die Eingabe und stellt fest, dass sie den Schluessel und nicht den heutigen Host traegt. Sie beruehrt stream-html.mjs nicht.",
    "H23 Fliesstext, Host in Vollbreite: Vorbedingung ohne heutigen Host":
      "Vorbedingung der Probe (stre-T-153): sie liest nur die Eingabe und stellt fest, dass sie den Schluessel und nicht den heutigen Host traegt. Sie beruehrt stream-html.mjs nicht.",
    "H23 Vorbedingung: ALT traegt den Schluessel, seine Maske nicht":
      "Vorbedingung der Probe (stre-T-153): sie liest nur, was assetUrl und maskiere fuer die fruehere Basis bauen, und stellt fest, dass die H23-Proben einen Schluesseltraeger pruefen. Sie beruehrt stream-html.mjs nicht.",
    "H23 img src: Vorbedingung ohne heutigen Host":
      "Vorbedingung der Probe (stre-T-153): sie liest nur die Eingabe und stellt fest, dass sie den Schluessel und nicht den heutigen Host traegt. Sie beruehrt stream-html.mjs nicht.",
    "H23 img Fragment: Vorbedingung ohne heutigen Host":
      "Vorbedingung der Probe (stre-T-153): sie liest nur die Eingabe und stellt fest, dass sie den Schluessel und nicht den heutigen Host traegt. Sie beruehrt stream-html.mjs nicht.",
    "H23 img data-src: Vorbedingung ohne heutigen Host":
      "Vorbedingung der Probe (stre-T-153): sie liest nur die Eingabe und stellt fest, dass sie den Schluessel und nicht den heutigen Host traegt. Sie beruehrt stream-html.mjs nicht.",
    "H23 img data-beneos-src: Vorbedingung ohne heutigen Host":
      "Vorbedingung der Probe (stre-T-153): sie liest nur die Eingabe und stellt fest, dass sie den Schluessel und nicht den heutigen Host traegt. Sie beruehrt stream-html.mjs nicht.",
    "H23 a href: Vorbedingung ohne heutigen Host":
      "Vorbedingung der Probe (stre-T-153): sie liest nur die Eingabe und stellt fest, dass sie den Schluessel und nicht den heutigen Host traegt. Sie beruehrt stream-html.mjs nicht.",
    "H23 Fliesstext: Vorbedingung ohne heutigen Host":
      "Vorbedingung der Probe (stre-T-153): sie liest nur die Eingabe und stellt fest, dass sie den Schluessel und nicht den heutigen Host traegt. Sie beruehrt stream-html.mjs nicht.",
    "H23 source srcset: Vorbedingung ohne heutigen Host":
      "Vorbedingung der Probe (stre-T-153): sie liest nur die Eingabe und stellt fest, dass sie den Schluessel und nicht den heutigen Host traegt. Sie beruehrt stream-html.mjs nicht.",
    "H23 img srcset: Vorbedingung ohne heutigen Host":
      "Vorbedingung der Probe (stre-T-153): sie liest nur die Eingabe und stellt fest, dass sie den Schluessel und nicht den heutigen Host traegt. Sie beruehrt stream-html.mjs nicht.",
    "H23 Zwei-Werte-Probe: ohne Toradresse bleibt bytegleich":
      "Ohne Toradresse gibt es nichts, was ein Wandler aendern koennte; der Vorfilter ist hier nur die Abkuerzung. Die Abweisung fremder Adressen bewachen die Proben fremder Host mit Zone im Pfad und Zone als Endung ohne Punkt.",
    "H23 Zwei-Werte-Probe: fremde https-Adressen bleibt bytegleich":
      "Keine der Adressen hat einen Raum im Pfad, TOR_IM_TEXT trifft sie nicht; eine Sabotage am Vorfilter aendert daran nichts. Fremde Adressen mit Raum und Schluessel bewacht die Probe fremder Host mit Zone im Pfad.",
    "H23 Zwei-Werte-Probe: heutige Basis ohne Schluessel bleibt bytegleich":
      "Form (a) ohne Schluessel: dieselbe Form bewachen H1 und H22 (Heilung, zweiter Lauf); der Vorfilter laesst sie ueber data-beneos-src schon durch.",
    "H22b Vorbedingung: ALT und KRE tragen den Schluessel und lassen sich maskieren":
      "Vorbedingung der Probe (stre-T-148): sie liest nur, was assetUrl und maskiere fuer die fruehere Basis und den a-Raum bauen, und stellt fest, dass die H22b-Proben Schluesseltraeger pruefen. Sie beruehrt stream-html.mjs nicht.",
    "H20 Maske traegt keinen Schluessel":
      "Vorbedingung der Probe (stre-T-147): sie liest nur, was maskiere aus der Toradresse baut, und stellt fest, dass die H20-Proben Maske und Toradresse unterscheiden. Die Maske bewacht der Satz maske.",
    "H17 Vorbedingung: die Maske traegt kein Schluesselstueck":
      "Vorbedingung der Probe: sie liest nur, was der Pruefsatz aus der Toradresse als Maske baut, und stellt fest, dass die H17-Proben die Maske von der Toradresse unterscheiden. Sie beruehrt stream-html.mjs nicht.",
    "H0 die Toradresse traegt den Schluessel":
      "Vorbedingung der Probe: assetUrl baut die Toradresse mit dem Wegwerfschluessel. Sie laeuft vor jedem Aufruf von stream-html.mjs.",
    "H0 die freie Form beginnt mit beneos://":
      "Vorbedingung der Probe: platzhalterAdresse liefert die freie Form, gegen die H1 bis H10 vergleichen. Sie beruehrt stream-html.mjs nicht.",
  },
  platzhalter: {
    "Raum \"karte\" hat eine Probe":
      "Selbstprobe des Satzes (stre-T-015): sie prueft, dass die Tabelle PROBEN der Testdatei den Raum kennt. Rot wuerde sie nur, wenn STREAM_RAUM_BUCHSTABE einen Raum nennt, den PROBEN nicht hat, und dann traegt die rote Probe einen neuen Namen. Die Vollstaendigkeit der Raumtabelle bewacht \"vier Raeume, und ich habe fuer jeden eine Probe\" (Sabotage T1).",
    "Raum \"kreatur\" hat eine Probe":
      "Selbstprobe des Satzes (stre-T-015): sie prueft, dass die Tabelle PROBEN der Testdatei den Raum kennt. Rot wuerde sie nur, wenn STREAM_RAUM_BUCHSTABE einen Raum nennt, den PROBEN nicht hat, und dann traegt die rote Probe einen neuen Namen. Die Vollstaendigkeit der Raumtabelle bewacht \"vier Raeume, und ich habe fuer jeden eine Probe\" (Sabotage T1).",
    "Raum \"beute\" hat eine Probe":
      "Selbstprobe des Satzes (stre-T-015): sie prueft, dass die Tabelle PROBEN der Testdatei den Raum kennt. Rot wuerde sie nur, wenn STREAM_RAUM_BUCHSTABE einen Raum nennt, den PROBEN nicht hat, und dann traegt die rote Probe einen neuen Namen. Die Vollstaendigkeit der Raumtabelle bewacht \"vier Raeume, und ich habe fuer jeden eine Probe\" (Sabotage T1).",
    "Raum \"geteilt\" hat eine Probe":
      "Selbstprobe des Satzes (stre-T-015): sie prueft, dass die Tabelle PROBEN der Testdatei den Raum kennt. Rot wuerde sie nur, wenn STREAM_RAUM_BUCHSTABE einen Raum nennt, den PROBEN nicht hat, und dann traegt die rote Probe einen neuen Namen. Die Vollstaendigkeit der Raumtabelle bewacht \"vier Raeume, und ich habe fuer jeden eine Probe\" (Sabotage T1).",
  },
  geteilt: {
    "derselbe Traeger, dieselbe Adresse":
      "Determinismus von assetUrl. Bewacht ist der Gegenwert \"anderer Traeger, andere Adresse\"; eine Sabotage, die bei gleicher Eingabe anders baut, braeuchte Zustand oder Zufall im Bauer, den es nicht gibt.",
  },
  "offline-kreatur": {
    "ihre Kontingentsumme ist die der Karte":
      "Gegenwert der Zwei-Werte-Probe (stre-T-844): eine Karte ohne Toradressen-Kreatur, ihre Kontingentsumme ist die reine Kartengroesse. Eine Sabotage, die Kreaturbytes in die Summe nimmt, aendert sie nicht, weil es keine gibt; genau das ist die Aussage. Bewacht ist die Seite mit Kreaturen, \"die Kontingentsumme bleibt die der Karte\".",
    "das oertliche Token-Bild wird nie abgerufen":
      "Folgeprobe der Zwei-Werte-Kernprobe (stre-T-839): ein oertlicher Pfad ist keine Toradresse, `offlineHalten` ruft ihn auch dann nicht ab, wenn der Filter in `kreaturAdressenVon` fehlt (gemessen: Sabotage ohne Raumfilter blieb hier gruen). Den Filter selbst bewacht \"die Kreaturliste der Szene nennt nur Toradressen\".",
    "kein Eintrag fuer das oertliche Bild":
      "Folgeprobe der Zwei-Werte-Kernprobe (stre-T-839): der Vorrat traegt nur, was `offlineGehalten` bestaetigt, und ein oertlicher Pfad wird nie gehalten, mit oder ohne Filter. Den Filter bewacht \"die Kreaturliste der Szene nennt nur Toradressen\".",
    "Vorbedingung: der Dachs liegt nicht mehr":
      "Vorbedingung der Fehlvermerk-Probe (Kalt-Review stre-T-839): sie stellt fest, dass der Pruefstand die Datei wirklich aus dem Speicher genommen hat, sonst holte das Nachziehen nichts neu. Bewacht sind \"der Dachs liegt wieder\" und \"der Fehlvermerk ist weg\".",
    "Vorbedingung: die Zusage steht mitten im Abruf":
      "Vorbedingung der Wettlauf-Probe (Kalt-Review stre-T-839): sie stellt fest, dass die Zusage wirklich am angehaltenen Abruf wartet, sonst liefe das Nachziehen nicht dazwischen. Bewacht ist \"der nachgezogene Dachs steht nach der Zusage im Vorrat\".",
    "Vorbedingung: der Dachs steht vor dem Ende der Zusage im Vorrat":
      "Vorbedingung der Wettlauf-Probe (Kalt-Review stre-T-839): das Nachziehen hat seinen Eintrag geschrieben, bevor die Zusage weiterlaeuft. Bewacht ist \"der nachgezogene Dachs steht nach der Zusage im Vorrat\".",
  },
  "offline-geteilt": {
    "das Verzeichnis steht am Deckel":
      "Vorbedingung des Pruefsatzes (stre-T-175): sie stellt fest, dass das Sitzungsverzeichnis wirklich voll ist, damit die Deckelprobe danach etwas unterscheidet. Den Rueckfall am Deckel bewacht \"Manifest geladen, Deckel erreicht: keine alten Bytes\" mit zwei Sabotagen.",
    "die Adresse hat keinen Platz mehr bekommen":
      "Vorbedingung des Pruefsatzes (stre-T-175): sie stellt fest, dass die Kartenadresse jenseits des Deckels liegt und shaZuAdresse sie nicht kennt. Den Manifestvorrang dort bewacht \"Manifest geladen, Deckel erreicht: keine alten Bytes\".",
  },
  "traeger-ersatz": {
    "online: keine Offline-Meldung":
      "Vorbedingung von Teil 6 (stre-T-208): ohne sie koennte die Offline-Meldung aus einem frueheren Teil stammen. Bewacht ist \"offline: der Abruf bringt die Offline-Meldung\".",
    "Vorbedingung: der Zustand ist offline":
      "Vorbedingung von Teil 6 (stre-T-208): sie stellt fest, dass der Pruefstand offline steht, sonst laeuft der Abruf am Offline-Zweig vorbei. Bewacht ist \"offline: der Abruf bringt die Offline-Meldung\".",
    "Abruf: vorher nennt der Rueckweg den ersten Traeger":
      "Vorbedingung von Teil 4 (stre-T-208): ohne den ersten Traeger als Ausgang sagt der Wechsel danach nichts. Die Wahl des ersten Traegers bewachen die Saetze traeger (Sabotagen an geteilteAdresse).",
    "Abruf angenommen: das Tor wurde gefragt":
      "Vorbedingung von Teil 4 (stre-T-208): sie stellt fest, dass der Abruf das Tor erreicht und nicht aus dem Vorrat bedient wird. Bewacht ist der Gegenwert \"Abruf angenommen: der Rueckweg bleibt beim ersten Traeger\".",
    "Abruf abgewiesen: das Tor wurde gefragt":
      "Vorbedingung von Teil 4 (stre-T-208): sie stellt fest, dass die Abweisung vom Tor kommt. Bewacht ist \"Abruf abgewiesen: der Rueckweg nennt den zweiten Traeger\".",
  },
  vorpush: {
    "ein Tag allein geht durch":
      "Vorbedingung des Falls \"Versionssprung mit Tag schon auf origin geht durch\" (stre-T-028): sie stellt fest, dass der Tag vor dem Zweig auf dem Ferndepot liegt. Tag-Pushes laufen am Riegel vorbei, weil nur refs/heads/stream-beta geprueft wird; diesen Fruehausgang bewacht \"ein Push auf main geht durch\".",
  },
  zusage: {
    "Zusage B gelingt":
      "Vorbedingung des Abschnitts (stre-T-175): ohne gelungene Zusage sagen die Proben zu Eintrag, Stand und Loesen nichts. Die drei Fixes bewachen je eine eigene Sabotage an diesen Proben.",
  },
  // stre-T-047, dritte Runde: die Gitverhaltensproben messen git ohne Haken.
  betreffkennung: Object.fromEntries([
    "core.commentString=## mit -e: true", "core.commentString=# mit -e: false",
    "core.commentChar=; dann core.commentString=# mit -e: false", "core.commentString=# dann core.commentChar=; mit -e: true",
    "commit.cleanup=strip mit -F: false", "commit.cleanup=strip mit -m: false", "commit.cleanup=whitespace mit -F: true",
    "core.commentChar=; dann commit.cleanup=strip mit -F: true", "core.commentChar=auto mit -e: true", "commit.cleanup=scissors mit -e: true",
  ].map((s) => [`git behaelt die Rautenzeile als Betreff unter ${s}`,
    "Aussage ueber git ohne Haken, nicht ueber den Riegel: keine Sabotage am Modul kann sie rot machen. Sie haelt den Sollwert der Riegelprobe daneben fest; aendert git sein Verhalten, wird sie hier rot."])),
};

// ------------------------------------------------------------- Hauptprogramm

/*
 * DIE TABELLE IST IMPORTIERBAR (MO-126). Der Vorhaken zaehlt ihre Anker in
 * `tools/haken/sabotage-anker.test.mjs`, ohne einen Kindprozess: ein Kind mit
 * diesem Dateinamen zaehlte als Satz mit Sabotagelaeufer, und deren Zahl darf
 * nur sinken (lesemenge.mjs). Alles ab hier laeuft deshalb nur, wenn diese
 * Datei selbst gestartet wird, wie in `tools/bench-sabotagen.mjs`.
 *
 * Die Weiche vergleicht beide Seiten nach realpath: Node startet das
 * Hauptmodul unter seinem echten Pfad, argv[1] behaelt einen Junction- oder
 * Linkpfad. Ein reiner Pfadvergleich liefe dann still mit Austritt 0 durch,
 * und regression.mjs werte das als gruen (Kalt-Review MO-126).
 *
 * Der Rumpf von `hauptlauf` ist bewusst nicht eingerueckt:
 * `tools/regression.mjs` liest `const NUR_AUF_ZURUF` per Muster am
 * Zeilenanfang aus diesem Quelltext.
 */
export { SABOTAGEN };

const echt = (p) => { try { return realpathSync(p); } catch { return null; } };
if (process.argv[1] && echt(process.argv[1]) === echt(fileURLToPath(import.meta.url))) {
  await hauptlauf();
}

async function hauptlauf() {
laufumgebung();

// ------------------------------------------------------------- Werkzeug

const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : null;
};
const mitAlt = process.argv.includes("--alt");
// --zeig: je Sabotage alle roten Proben ausgeben. Fuer den Bau neuer Sabotagen.
const zeig = process.argv.includes("--zeig");
const nurSatz = arg("--satz");

// Die Ersetzung steht seit stre-T-015 in `tools/lib/ersetze.mjs`, weil der
// Bench-Laeufer dieselbe braucht.
const liegtImBaum = (datei) => existsSync(join(WURZEL, datei));

// Die laufenden Satzprozesse. Der Signalweg beendet sie vor dem Abraeumen,
// sonst haelt unter Windows ihr Arbeitsordner die Kopie fest (EBUSY).
const kinder = new Set();

/*
 * DER LAUF STEHT SEIT stre-T-126 IN `tools/lib/kindlauf.mjs`. Vorher stand er
 * hier, setzte `rc: fehler.code ?? 1` und verwarf stderr: ein Absturz und eine
 * Toetung an der Zeitgrenze hiessen beide "rc 1 ohne rote Probe". Jetzt kommt
 * jeder Ausgang mit Art und Erklaerung zurueck, und eine Toetung zaehlt als
 * nicht pruefbar, nie als bewacht.
 */
//
// `--zeitgrenze <ms>` applies to the sabotage runs (`laufGrenze`) and to
// `--alle-saetze`. The base run never reads it and keeps the limit of its set
// (`grundGrenze`, 120 s unless the set is in the table in kindlauf.mjs). It is
// the probe that a kill ends as not checkable: with `--zeitgrenze 1` the base
// run would otherwise be killed already, and the path with an S number would
// never run. `--alle-saetze` has no base run; without the limit its path on a
// kill was unreachable and rc 2 there only read (stre-T-126 addendum). Every
// message about a run names the limit that run had (MO-099).
const zeitgrenze = Number(arg("--zeitgrenze") ?? ZEITGRENZE_MS);
// execFile setzt bei 0 keinen Zeitgeber und wirft bei NaN oder Bruch erst im
// ersten Sabotagelauf. Beides wuerde die Probe still entwerten.
if (!Number.isInteger(zeitgrenze) || zeitgrenze < 1) {
  console.log("NICHT PRUEFBAR: --zeitgrenze braucht ganze Millisekunden ab 1.");
  process.exit(2);
}
// `--grundgrenze <ms>` (stre-T-799) replaces the base run limit of the set,
// and only that: the sabotage runs keep `laufGrenze`. Given without a value it
// is "" and fails like any other bad value; an invalid value is a usage error
// before any set runs. Without it the table in kindlauf.mjs stays in force.
// Without `--satz` it sets the base limit of EVERY set, also of those whose
// table value is higher (lesemenge 600000): `--grundgrenze 300000` over all
// sets shortens them. Use it together with `--satz`.
const grundRoh = process.argv.includes("--grundgrenze") ? (arg("--grundgrenze") ?? "") : null;
try {
  grundGrenze(nurSatz ?? "", grundRoh);
} catch (e) {
  console.log(e.message);
  process.exit(64);
}
// Jede Dauer je Satzdatei, fuer die Dauerzeile unter der Satzzeile (MO-132).
const dauern = new Map();
async function fahre(verzeichnis, datei, grenze = ZEITGRENZE_MS) {
  const r = await fahreKind(verzeichnis, datei, { zeitgrenze: grenze, kinder });
  if (!dauern.has(datei)) dauern.set(datei, []);
  dauern.get(datei).push({ ms: r.ms, getoetet: r.getoetet });
  return r;
}

function kopiere(ziel) {
  // css seit stre-T-164: der Satz unterpfad liest die Stilblaetter.
  for (const teil of ["scripts", "lang", "ui", "tools", "templates", "css"]) {
    cpSync(join(WURZEL, teil), join(ziel, teil), { recursive: true });
  }
  // .gitattributes seit MO-126: der Satz ankerbank zaehlt auch die Anker der
  // Bench-Bank, und die ankert dort.
  for (const datei of ["module.json", "package.json", ".gitattributes"]) {
    if (existsSync(join(WURZEL, datei))) cpSync(join(WURZEL, datei), join(ziel, datei));
  }
}

// ------------------------------------------------------------- --alle-saetze

// Die Vertragssaetze (stre-T-021), deren Rueckgabe 2 "Nachbar fehlt" heisst.
const VERTRAGSSATZ = /(^|\/)stream-vertrag-[^/]+\.test\.mjs$/;

if (process.argv.includes("--alle-saetze")) {
  const saetze = [];
  for (const ordner of ["scripts/stream", "scripts/loot"]) {
    for (const n of readdirSync(join(WURZEL, ordner)).sort()) {
      if (n.endsWith(".test.mjs")) saetze.push(`${ordner}/${n}`);
    }
  }
  let schlecht = 0;
  let getoetet = 0;
  let nichtGemessen = 0;
  for (const s of saetze) {
    const r = await fahre(WURZEL, s, zeitgrenze);
    // Rueckgabe 2 eines Vertragssatzes heisst nicht gemessen (Nachbarklon
    // fehlt, stre-T-021): nie ein Befund, aber auch nie gruen. Wie im Haken
    // gilt das NUR fuer stream-vertrag-*; jeder andere Satz mit 2 ist schlecht.
    const ungemessen = r.rc === 2 && !r.getoetet && VERTRAGSSATZ.test(s);
    if (ungemessen) nichtGemessen += 1;
    else if (r.rc !== 0 || r.getoetet) schlecht += 1;
    if (r.getoetet) getoetet += 1;
    const warum = ungemessen
      ? ` nicht gemessen: ${r.ausgabe.filter((z) => z.includes("NICHT GEMESSEN")).slice(-1)[0] || erklaere(r, zeitgrenze)}`
      : ["absturz", "zeitgrenze"].includes(einordnen(r)) ? ` ${einordnen(r)}: ${erklaere(r, zeitgrenze)}` : "";
    console.log(`${s} rc=${r.rc} ok=${r.gruen.size} rot=${r.rot.size}${warum}`);
  }
  console.log(`saetze=${saetze.length}, davon rot oder abgebrochen: ${schlecht}, nicht gemessen: ${nichtGemessen}`);
  if (schlecht === 0 && nichtGemessen > 0) process.exit(2);
  // Eine Untergrenze wie im Haken: ein neuer Satz bricht die Zahl nicht.
  // Eine Toetung ist nicht pruefbar (2), wie im Sabotageweg, nie ein Befund.
  if (getoetet > 0) process.exit(2);
  process.exit(saetze.length >= 12 && schlecht === 0 ? 0 : 1);
}

// ------------------------------------------------------------- Lauf

// NUR AUF ZURUF (Nachtrag stre-T-157): `doppelwache` faehrt den Vorhaken in
// eigenen Kopien, hoechstens zwei zugleich, und braucht allein gemessen 204 s,
// neben anderer Last 459 s. Im vollen Lauf kaeme das je Sabotage dazu, mit
// vier Kopien zugleich ueber eine Stunde. Er laeuft mit `--satz doppelwache`
// und im Vorhaken, sobald tools/haken oder einer der Bench-Ordner vorgemerkt ist.
// `vertrag-manifest` (stre-T-021) liest die Vorlagen per git show aus zwei
// Nachbarklonen und ist ohne sie nicht messbar; der Vorgabelauf soll daran
// nicht haengen. Er laeuft mit `--satz vertrag-manifest`. Ebenso
// `vertrag-adresse` (stre-T-021): er holt das Tor per git show aus dem Worker.
// vorpush (stre-T-028) pusht je Sabotage in Wegwerfdepots und braucht allein
// ein Vielfaches eines anderen Satzes. Der Satz selbst laeuft im Vorhaken,
// sobald der Push-Riegel oder module.json vorgemerkt ist; seine Sabotagen auf
// Zuruf mit --satz vorpush.
// betreffkennung (stre-T-047) macht je Sabotage echte Commits in Wegwerfdepots,
// allein gemessen 485 s fuer 67 Sabotagen. Der Satz selbst laeuft im Vorhaken,
// sobald der Kennungsriegel oder module.json vorgemerkt ist; seine Sabotagen auf
// Zuruf mit --satz betreffkennung.
const NUR_AUF_ZURUF = ["doppelwache", "vorpush", "vertrag-manifest", "vertrag-adresse", "betreffkennung"];
const SAETZE = ["maske", "geteilt", "bilder", "ersatzbild", "posen", "beute", "weiche", "blatt", "bonustab", "heilung", "leinwand", "basis", "umschalter", "einbau", "klang", "html", "hakenfehler", "rueckfall", "fremdflaggen", "fremdleser", "flaggen", "felderheilen", "offline-kreatur", "register", "export", "kaufknopf", "zusage", "kennung", "anmeldecode", "anmeldung", "schluesselsperre", "riegel", "sperre", "platzhalter", "kodexreiter", "unterpfad", "hinweis", "ersatz-speicher", "klangwache", "vorrat", "traeger", "traeger-ersatz", "pruefsumme", "offline-geteilt", "betazip", "betreffkennung", "vorpush", "doppelwache", "vertrag-manifest", "vertrag-adresse", "wachen", "lesemenge", "zeichen", "klappkarten", "melder", "ankerbank", "planen"]
  .filter((s) => (nurSatz ? s === nurSatz : !NUR_AUF_ZURUF.includes(s)));
if (!nurSatz) console.log(`nur auf Zuruf, nicht in diesem Lauf: ${NUR_AUF_ZURUF.join(", ")}`);
if (SAETZE.length === 0) {
  console.log(`unbekannter Satz: ${nurSatz}`);
  process.exit(2);
}

/*
 * EIN SATZ, DEN ES AN DER BASIS NOCH NICHT GAB (seit stre-T-113 `bonustab`),
 * hat keinen alten Stand. `git show` wuerfe dort und braeche den Lauf mit
 * `--alt` ab. Die Altkopie laesst ihn aus; seine Sabotagen tragen kein `luecke`.
 */
const basisBekannt = new Map();
function mitBasis(satz) {
  if (!basisBekannt.has(satz)) {
    let da = true;
    try {
      execFileSync("git", ["-C", WURZEL, "cat-file", "-e", `${BASIS}:${SATZDATEI(satz)}`], { stdio: "ignore" });
    } catch {
      da = false;
    }
    basisBekannt.set(satz, da);
  }
  return basisBekannt.get(satz);
}

const PARALLEL = 4;
const kopienNeu = [];
const kopienAlt = [];
let befund = 0;
let nichtPruefbar = 0;
const t0 = Date.now();

// Jede Kopie einzeln: ein EBUSY unter Windows darf die anderen nicht liegen
// lassen. Was bleibt, wird genannt. Zweimal gerufen schadet nicht.
function raeumeAb() {
  // `raeume` nimmt auch die Besitzermarke mit (MO-132) und nennt nur, was
  // danach wirklich noch liegt; ein EBUSY fuer ein schon zum Loeschen
  // vorgemerktes Verzeichnis zaehlt nicht.
  for (const d of [...kopienNeu, ...kopienAlt]) {
    const rest = raeume(d);
    if (rest) console.log(`REST nicht abgeraeumt: ${d} (${rest})`);
  }
}
// MO-132: Wird der Laeufer selbst getoetet (unter Windows TerminateProcess,
// dann laeuft auch `abbrechen` nicht), tragen Kopien und Kind-Temps seine
// Marke; der naechste Lauf raeumt sie ab, und nur sie.
function neueKopie(praefix) {
  const d = mkdtempSync(join(tmpdir(), praefix));
  markiere(d);
  return d;
}
const nachgelesen = nachlese();
if (nachgelesen.length > 0) console.log(`NACHLESE: ${nachgelesen.length} Rest(e) getoeteter Laeufer abgeraeumt`);
// Ein Abbruch per Strg+C oder SIGTERM ueberspringt `finally`; ohne diese zwei
// Zeilen blieben bis zu acht Kopien von je rund 13 MB im Temp-Verzeichnis
// (Kaltdurchsicht 15.11.2026).
async function abbrechen(rc) {
  const enden = [...kinder].map((k) => new Promise((fertig) => {
    k.once("exit", fertig);
    toete(k);
  }));
  // Ein Kind, das nicht endet, haelt den Abbruch nicht auf.
  await Promise.race([Promise.all(enden), new Promise((r) => setTimeout(r, 3000))]);
  raeumeAb();
  process.exit(rc);
}
process.once("SIGINT", () => { abbrechen(130); });
process.once("SIGTERM", () => { abbrechen(143); });

// Ein rotes Ergebnis verlaesst den Lauf mit `break lauf`, nie mit
// process.exit: das wuerde `finally` ueberspringen und Kopien liegen lassen.
lauf: try {
  // 0. Die Kopien. Jede steht in ihrer Liste, sobald sie angelegt ist, damit
  // `finally` sie auch dann abraeumt, wenn das Kopieren selbst wirft.
  for (let i = 0; i < PARALLEL; i += 1) {
    const d = neueKopie("stream-sabotage-");
    kopienNeu.push(d);
    kopiere(d);
  }
  if (mitAlt) {
    /*
     * DER ALTE SATZ GEHOERT ZUM ALTEN CODE. Die zwei Naehte aendern Text, den
     * die alten Saetze als Text lesen (gemessen 15.11.2026: der alte
     * stream-geteilt schneidet `vorratsSchluessel` aus dem Quelltext und wird
     * am Nahtstand ohne Sabotage rot). Also liegen die Nahtdateien in der
     * Altkopie im Stand der Basis.
     */
    for (const datei of NAEHTE) {
      basisText[datei] = execFileSync("git", ["-C", WURZEL, "show", `${BASIS}:${datei}`], { encoding: "utf8" });
    }
    for (let i = 0; i < PARALLEL; i += 1) {
      const d = neueKopie("stream-sabotage-alt-");
      kopienAlt.push(d);
      kopiere(d);
      for (const satz of SAETZE) {
        if (!mitBasis(satz)) continue;
        const alt = execFileSync("git", ["-C", WURZEL, "show", `${BASIS}:${SATZDATEI(satz)}`]);
        writeFileSync(join(d, SATZDATEI(satz)), alt);
      }
      for (const datei of NAEHTE) writeFileSync(join(d, datei), basisText[datei]);
    }
  }

  // 1. Ohne Sabotage gruen, und die Probenliste je Satz.
  const proben = {};
  for (const satz of SAETZE) {
    const r = await fahre(kopienNeu[0], SATZDATEI(satz), grundGrenze(satz, grundRoh));
    proben[satz] = r.gruen;
    // Zwei Proben mit einem Namen sind fuer die Deckung eine: wird nur eine rot,
    // gaelten beide als bewacht (Kaltdurchsicht 15.11.2026, maske).
    if (r.doppelt.size > 0) {
      console.log(`NICHT PRUEFBAR: ${satz} traegt doppelte Probennamen: ${[...r.doppelt].join(" | ")}`);
      nichtPruefbar += 1;
    }
    if (r.rc !== 0 || r.rot.size > 0 || r.getoetet) {
      const art = einordnen(r);
      // Rueckgabe 2 ohne Toetung: der Satz sagt selbst, warum (NICHT GEMESSEN
      // auf stdout, etwa ein fehlender Nachbarklon); das gehoert in die Zeile.
      const selbst = r.rc === 2 && !r.getoetet ? r.ausgabe.slice(-1)[0] : "";
      const warum = art === "rot" ? `${r.rot.size} rot` : `${art}: ${erklaere(r, grundGrenze(satz, grundRoh))}${selbst ? `; ${selbst}` : ""}`;
      console.log(`NICHT PRUEFBAR: ${satz} ist schon ohne Sabotage nicht gruen (${warum}).`);
      nichtPruefbar += 1;
    }
    if (mitAlt && mitBasis(satz)) {
      const a = await fahre(kopienAlt[0], SATZDATEI(satz), grundGrenze(satz, grundRoh));
      if (a.rc !== 0 || a.getoetet) {
        console.log(`NICHT PRUEFBAR: der alte Satz ${satz} ist schon ohne Sabotage nicht gruen (${einordnen(a)}: ${erklaere(a, grundGrenze(satz, grundRoh))}).`);
        nichtPruefbar += 1;
      }
    }
  }
  if (nichtPruefbar > 0) break lauf;

  // 2. Die Sabotagen, verteilt auf die Kopien.
  const auftraege = SABOTAGEN.map((s, nr) => ({ ...s, nr: nr + 1 })).filter((s) => SAETZE.includes(s.satz));
  const ergebnisse = [];
  let naechster = 0;
  const lies = (datei) => readFileSync(join(WURZEL, datei), "utf8");
  const liesAlt = (datei) => (datei in basisText ? basisText[datei] : lies(datei));
  async function arbeiter(i) {
    while (naechster < auftraege.length) {
      const s = auftraege[naechster];
      naechster += 1;
      const e = ersetze(lies, s.ersetze, liegtImBaum);
      if (e.fehler) { ergebnisse.push({ s, fehler: e.fehler }); continue; }
      for (const [datei, text] of e.neu) writeFileSync(join(kopienNeu[i], datei), text);
      const r = await fahre(kopienNeu[i], SATZDATEI(s.satz), laufGrenze(s.satz, arg("--zeitgrenze")));
      for (const datei of e.neu.keys()) {
        if (existsSync(join(WURZEL, datei))) writeFileSync(join(kopienNeu[i], datei), lies(datei));
        else rmSync(join(kopienNeu[i], datei), { force: true });
      }
      // Der alte Satz bekommt dieselbe Sabotage, angewandt auf SEINEN Stand der
      // Nahtdateien. Fehlt der Anker dort, ist die Luecke nicht belegbar.
      let a = null;
      if (mitAlt && s.luecke) {
        const ea = ersetze(liesAlt, s.ersetze, liegtImBaum);
        if (ea.fehler) a = { fehlerAlt: ea.fehler };
        else {
          for (const [datei, text] of ea.neu) writeFileSync(join(kopienAlt[i], datei), text);
          a = await fahre(kopienAlt[i], SATZDATEI(s.satz), laufGrenze(s.satz, arg("--zeitgrenze")));
          for (const datei of ea.neu.keys()) {
            if (existsSync(join(WURZEL, datei))) writeFileSync(join(kopienAlt[i], datei), liesAlt(datei));
            else rmSync(join(kopienAlt[i], datei), { force: true });
          }
        }
      }
      ergebnisse.push({ s, r, a });
    }
  }
  await Promise.all(kopienNeu.map((_, i) => arbeiter(i)));
  ergebnisse.sort((x, y) => x.s.nr - y.s.nr);

  const bewacht = Object.fromEntries(SAETZE.map((s) => [s, new Set()]));
  const altGruen = Object.fromEntries(SAETZE.map((s) => [s, 0]));
  const luecken = Object.fromEntries(SAETZE.map((s) => [s, 0]));
  // Ziele einer getoeteten Sabotage: ungemessen, also weder bewacht noch
  // unbewacht (stre-T-126 Nachtrag, orch 17.11.2026).
  const getoetetZiele = Object.fromEntries(SAETZE.map((s) => [s, new Set()]));
  for (const { s, fehler, r, a } of ergebnisse) {
    const kopf = `S${String(s.nr).padStart(3, "0")} ${s.satz}`;
    if (fehler) {
      console.log(`  NICHT PRUEFBAR ${kopf}: ${fehler}`);
      nichtPruefbar += 1;
      continue;
    }
    if (zeig) console.log(`  ${kopf} rc ${r.rc} rot: ${[...r.rot].join(" | ")}`);
    // AN DER ZEITGRENZE GETOETET IST NICHT GEMESSEN (stre-T-126). Was der
    // Prozess bis dahin gedruckt hat, ist kein Ergebnis: seine Ziele zaehlen
    // nicht als bewacht, und der Lauf endet mit rc 2, nie gruen.
    if (r.getoetet) {
      nichtPruefbar += 1;
      for (const n of s.ziel) getoetetZiele[s.satz].add(n);
      console.log(`  NICHT PRUEFBAR ${kopf}: ${erklaere(r, laufGrenze(s.satz, arg("--zeitgrenze")))}`);
      continue;
    }
    // Ein Ziel muss eine Probe des ungestoerten Satzes sein. Traegt ein
    // Probenname einen Wert, den die Sabotage aendert, heisst die rote Probe
    // anders als die gruene, und das Ziel bewachte nichts.
    const fremdeZiele = s.ziel.filter((n) => !proben[s.satz].has(n));
    if (fremdeZiele.length > 0) {
      befund += 1;
      console.log(`  BEFUND ${kopf}: Ziel ist keine Probe des Satzes: ${fremdeZiele.join(" | ")}`);
    }
    // Ein Satz, der abbricht, ohne eine Probe rot zu melden, zeigt keine
    // Wirkung, sondern einen Absturz (gemessen an stream-geteilt, 14.11.2026:
    // `.match(...).length` auf null).
    // Seit stre-T-126 mit dem, was der Prozess auf stderr gesagt hat.
    if (einordnen(r) === "absturz") {
      befund += 1;
      console.log(`  BEFUND ${kopf}: ohne rote Probe abgebrochen, ${erklaere(r, laufGrenze(s.satz, arg("--zeitgrenze")))}`);
    }
    for (const n of s.ziel) if (r.rot.has(n) && proben[s.satz].has(n)) bewacht[s.satz].add(n);
    const verfehlt = s.ziel.filter((z) => !r.rot.has(z));
    if (r.rc === 0 || verfehlt.length > 0) {
      befund += 1;
      console.log(`  BEFUND ${kopf}: rc ${r.rc}, Ziel nicht rot: ${verfehlt.join(" | ") || "(rc 0)"}`);
    }
    if (a && a.fehlerAlt) {
      luecken[s.satz] += 1;
      nichtPruefbar += 1;
      console.log(`  NICHT PRUEFBAR ${kopf}: im alten Stand ${a.fehlerAlt}`);
    } else if (a && a.getoetet) {
      luecken[s.satz] += 1;
      nichtPruefbar += 1;
      console.log(`  NICHT PRUEFBAR ${kopf}: im alten Stand ${erklaere(a, laufGrenze(s.satz, arg("--zeitgrenze")))}`);
    } else if (a) {
      luecken[s.satz] += 1;
      if (a.rc === 0) altGruen[s.satz] += 1;
      else {
        befund += 1;
        console.log(`  BEFUND ${kopf}: als Luecke markiert, aber der alte Satz wird rot (${[...a.rot].slice(0, 2).join(" | ")})`);
      }
    }
  }

  // 3. Jede Probe als Ziel einer Sabotage rot.
  console.log("");
  for (const satz of SAETZE) {
    const eigen = EIGENPROBEN[satz] || {};
    const alle = [...proben[satz]];
    const offen = alle.filter((n) => !bewacht[satz].has(n) && !(n in eigen));
    // Eine Toetung sagt nichts ueber die Bewachung: ihre Ziele sind nicht
    // pruefbar und kein Befund. Die Toetung selbst steht schon in nichtPruefbar.
    const ungemessen = offen.filter((n) => getoetetZiele[satz].has(n));
    const unbewacht = offen.filter((n) => !getoetetZiele[satz].has(n));
    const art = (p) => alle.filter((n) => n.startsWith(p)).length;
    const zahlSab = auftraege.filter((s) => s.satz === satz).length;
    const alt = mitAlt ? `, alt gruen ${altGruen[satz]} von ${luecken[satz]} Luecken` : "";
    console.log(`${satz}: ${alle.length} Proben (Struktur ${art("[Struktur] ")}, Dokument ${art("[Dokument] ")}), `
      + `${bewacht[satz].size} per Sabotage rot belegt, ${Object.keys(eigen).length} Eigenprobe(n), `
      + `${unbewacht.length} unbewacht, ${zahlSab} Sabotagen${alt}`);
    const dauer = dauerZeile(dauern.get(SATZDATEI(satz)));
    if (dauer) console.log(`  ${dauer}`);
    for (const n of ungemessen) console.log(`  NICHT PRUEFBAR ${n}: Ziel einer getoeteten Sabotage`);
    for (const n of unbewacht) {
      befund += 1;
      console.log(`  UNBEWACHT ${n}`);
    }
  }
} finally {
  raeumeAb();
}

console.log(`\n${((Date.now() - t0) / 1000).toFixed(1)} s, Befunde ${befund}, nicht pruefbar ${nichtPruefbar}`);
process.exit(nichtPruefbar > 0 ? 2 : (befund > 0 ? 1 : 0));
}
