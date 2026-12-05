# Prüfstand: Streaming-Texte in allen dreizehn Sprachen

Misst `lang/*.json` gegen `templates/stream/*.hbs`.

## Ausführen

```
node bench.mjs
node bench.mjs --liste
```

Kein Foundry und kein Netz nötig.

## Worum es geht

Betreibervorgabe vom 29.10.2026: **zum Release müssen alle Strings in allen Sprachen vorliegen.** Dieser Stand ist die Messung dazu.

Der Anlass war `templates/stream/offline-vorrat.hbs`. Das Fenster, das den Offline-Vorrat zeigt, trug deutsche Festtexte, in einem Produkt mit dreizehn Sprachdateien. Ein Engländer las dort "Die Frist ist abgelaufen."

Beim Nachzählen kamen zwei weitere Lücken heraus, die niemand gemeldet hatte, weil nichts danach sah:

| Lücke | Umfang |
|---|---|
| `BENEOS.Stream.KeyRotated.*` fehlte ganz | 3 Schlüssel in 12 Dateien |
| Die komplette Erklärung beim ersten Weltstart stand auf Englisch | 11 Schlüssel in 12 Dateien |

Das war ausgerechnet der wichtigste Kundentext des ganzen Rollouts.

## Die sechs Aussagen

**Die Kopfzeile dieses Abschnitts hiess bis zum 08.11.2026 "Die drei Aussagen", während der Stand schon fünf Abschnitte fuhr.** Eine Zahl in einer Überschrift veraltet zuerst und wird zuerst gelesen; sie steht hier als Zahl, damit die Abweichung beim nächsten Zuwachs wieder auffällt. **Und sie ist am 09.11.2026 zum zweiten Mal aufgefallen**, als Aussage sechs dazukam. Das ist der Zweck der Zahl und kein Mangel: eine Überschrift ohne Zahl hätte beide Male nichts gesagt.

1. **Jeder Schlüssel, den eine Streaming-Vorlage oder eine Vorlage des Cloud-Fensters (`templates/cloud-v2`, seit stre-T-874) ruft, steht in `en.json`.** Ein Tippfehler im Schlüssel zeigt sonst den Schlüssel selbst auf dem Bildschirm. Gelesen werden beide Anführungszeichen, im Cloud-Fenster stehen 129 von 440 Aufrufen als `localize 'K'`. Für das Cloud-Fenster genügt die Existenz in `en.json`, denn dass jede Sprache genau die Schlüssel von `en.json` trägt, erzwingt schon `tools/sprachschluessel.test.mjs`. Aussage 3 gilt dort bewusst nicht: Sie träfe am 05.12.2026 genau das Abzeichen "TOP", und ob das übersetzt gehört, ist eine Produktfrage.
2. **Jeder `BENEOS.Stream.*`-Schlüssel steht in allen dreizehn Dateien.** Dazu `BENEOS.Cloud.Bmap.Quota*`, weil die Speicherleiste zum selben Merkmal gehört.
3. **Keine Streaming-Vorlage trägt einen festen Text.** Zwei Leser, weil einer allein nicht reicht: Umlaute finden deutsche Festtexte, sichtbarer Rohtext zwischen zwei Tags findet auch englische.
4. **Jeder ausgelieferte Textbaustein steht in der Schreibweise seiner Sprache.** Nicht nur die des Streamings: gemessen am 08.11.2026 standen 20 Werte ausserhalb in ASCII-Ersatzform, `OP-PRJ-201`. Ausgenommen sind die Suchbegriffe, denn die stehen absichtlich in beiden Formen.
5. **Jeder Platzhalter steht in jeder Sprache zeichengleich.** Beide Formen: die geschweifte von Foundry mit 198 Schlüsseln und die ältere Prozentform mit 6. Das verlangte `OP-PRJ-151` von Anfang an, geprüft hat es bis zum 08.11.2026 niemand, und die Lage war dabei sauber. Ein falscher Platzhalter lässt den Satz richtig aussehen und zeigt an der Stelle des Werts wörtlich `{name}`, oder gar nichts: `format()` ersetzt nur, was es kennt.
6. **Jeder Platzhalter wird von seinem Aufrufer gefüllt.** Das ist die andere Richtung von Aussage 5, und sie schliesst deren eigene Deckungslücke: Aussage 5 vergleicht die dreizehn Übersetzungen gegeneinander, steht also ein `{seconds}` in allen dreizehn und füllt es niemand, ist sie grün und der Kunde liest `{seconds}`. Gemessen am 09.11.2026: **166 Schlüssel geprüft, 0 Befunde**, dazu 32 ohne erkannten Aufrufer, die ausdrücklich nicht mitgezählt werden. **Drei Messwege haben vorher falsch gemessen**, und alle drei stehen im Quelltext: ein Muster nur für `.format(` meldete 69 Fehlalarme, weil das Modul über eigene Helfer ruft; ein Namensleser mit Doppelpunktzwang meldete 22, weil die Kurzschreibweise `{ name }` keinen trägt; und ein Leser ohne Handlebars meldete zwölf, weil `{{localize "K" used=a}}` über Hash-Angaben füllt.

## Warum "gleich wie Englisch" nur ein Hinweis ist

Kurze Wörter sind in mehreren Sprachen wirklich gleich. "Offline" heisst auf Französisch "Offline", und ein harter Fehler darauf wäre ein Fehlalarm, den irgendwann niemand mehr liest.

Ein **langer** englischer Satz in einer deutschen Datei ist dagegen nie eine Übersetzung, sondern eine vergessene. Die Grenze liegt deshalb bei der Länge, bei 25 Zeichen, und nicht bei der Gleichheit.

## Rot gesehen

Beim ersten Lauf von selbst: 36 fehlende Schlüssel und 96 unübersetzte Sätze. Dazu absichtlich, mit einem deutschen Festtext in der Vorlage:

```
FAIL kein sichtbarer Text steht roh zwischen zwei Tags
     offline-vorrat.hbs:41 "Noch keine Karte offline gestellt."
```

Dieser Satz trägt keinen Umlaut. Die Umlautprobe allein hätte ihn durchgelassen, und genau dafür gibt es die zweite.

## Wenn du einen Text änderst

Schlüssel in `lang/en.json` ändern, dann die zwölf anderen nachziehen. Dieser Stand sagt dir, welche fehlen.
