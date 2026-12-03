# bildform-adresse-bench

Hält den Bildweg des Installers in `scripts/beneos_cloud.js` fest. Läuft ohne
Foundry und ohne Netz:

```
node tools/bildform-adresse-bench/bench.mjs
```

Rückgabe 0 heisst alle Sätze grün, 1 heisst mindestens einer rot. Läuft im
pre-commit bei jeder Änderung an `scripts/beneos_cloud.js`, an
`scripts/cloud-v2/anmelde-anfrage.mjs` und an `bench.mjs` selbst
(`NACH_GEGENSTAND`, Auswahl über `tools/haken/betroffen.mjs`).

Auf main seit MO-106 (03.12.2026), übertragen von stream-beta ohne die
Stream-Zweige. Das Feld der Draufsicht heisst hier `_beneosUploaded`, und
Lage H hält die Wahl des Prototyps (`topAssetAvailable`), die es nur auf main
gibt.

## Warum er entstanden ist

`OP-PRJ-146`, 08.11.2026. Der Installer las jede Bilddatei als base64 **aus
dem JSON**. Gemessen auf der Serverseite: Median 1,19 MB je Kreatur, Maximum
**20,4 MB in einer Antwort**, ohne `Cache-Control` und ohne CDN.

`OP-PRJ-190` hat gemessen, dass `030-commoner_male` mit zwanzig Varianten sich
**nicht installieren lässt** und dass die Ursache nach vier einzeln gemessenen
Ausschlüssen nicht auffindbar ist: sie liegt auf dem Weg zwischen Hoster und
Anschluss des Kunden, wo von beiden Enden aus niemand messen kann. Eine
einzelne Antwort von 19 MB ist auf einem schlechten Weg zerbrechlich.

Der Server liefert die Dateien auf `?bildform=adresse` je Datei als Adresse,
gebaut in `9f0a9cf` in `beneos-cloud-server`.

## Der gefährlichste Teil ist nicht der Abruf

Drei Stellen fragten vor dem Hochladen `if (!X.image64) continue`. Mit
Adressen ist `image64` dort **immer** `null`, und die Bedingung wäre immer
wahr gewesen: der Installer hätte jede Datei übersprungen, **ohne eine Zeile
zu meckern**. Eine Reparatur hätte "nichts zu reparieren" gemeldet, eine
Installation wäre leer durchgelaufen, und der Kunde hätte eine Kreatur ohne
Bilder bekommen.

Darum zählt Lage C die Vorkommen von `image64` im Quelltext nach. **Die Zahl
ist der Satz, nicht die Abwesenheit:** eine Suche, die nichts findet, ist von
einer kaputten Suche nicht zu unterscheiden.

## Was am Verhalten gemessen wird und was nur am Quelltext

| Lage | Was | Wie |
|---|---|---|
| A | der Schalter und sein Anhang | Quelltext |
| B | die drei Anfragen tragen den Parameter | Quelltext |
| C | base64 liegt nur noch an einer Stelle, und die Zahl der Rufe stimmt | Quelltext |
| D | `_beneosBildDa()`, 14 Fälle | **gefahren** |
| E | `_beneosBildDatei()`, elf Fälle | **gefahren** |
| F | die Draufsicht überspringt nicht, ihr Feld folgt dem Upload, jeder Abruf prüft auf null | Quelltext |
| G | die Gesamtmenge der Schreibstellen, genau gezählt | Quelltext |
| H | die Wahl des Prototyps hängt am Upload, nicht an `image64` | Quelltext |
| I | Frist 60 s und Pause 1 s nach 429/503 (**gefahren**), Fehlliste (**gefahren**), Vorholen vor der Variantenschleife, Signatur nur ohne Fehlschlag, Meldung | gemischt |

Beide Helfer werden aus der Datei **geschnitten** und mit nachgebautem `fetch`
und `File` wirklich gefahren. Ein `import` wäre falsch: die Datei ruft beim
Laden Foundry-Globale.

## Der Schalter, und warum `A2` scharf ist

`BILDFORM_ADRESSE_AN` steht auf `true`, seit dem Betreiberentscheid zu
stre-T-063: der Serverteil ist live (c33e458 und 9f0a9cf in 1fc2e34), und der
Sichttest war grün, 80 von 80 Bildern bytegleich mit base64. Mit `false`
verhält sich der Installer Zeichen für Zeichen wie vorher.

Der Satz `A2` wird **rot**, sobald jemand ihn auf `false` zurücknimmt. Das ist
gewollt: auch die Rücknahme ist eine Betreiberentscheidung, nicht eine Zeile
im Vorbeigehen. Wer sie trifft, ändert den Satz mit und schreibt den Grund
dazu.

Verträglich ist die Form von sich aus, in beiden Richtungen. Der Schalter
trägt etwas anderes: die **Rücknahme ohne Auslieferung**. Zwölf Schreibstellen
holen jetzt je eine eigene Antwort statt einer grossen, und das sind zwölf
Gelegenheiten zu scheitern statt einer. Dass das in der Summe besser ist, ist
gerechnet und am Kundenanschluss nicht gemessen.

## Die Draufsicht ist der einzige Sonderfall

Jede andere Schreibstelle darf bei einem Fehlschlag weitergehen: die Datei
fehlt dann, und `_beneosValidateInstalledAsset` meldet sie als fehlende
Ansicht. Die Draufsicht steuert daneben den **Prototyp**:
`_beneosUploaded` entscheidet, ob `prototypeToken.texture` auf
`-top.webp` zeigt. Das Feld muss genau dem Upload folgen: ein fest wahres
Feld liesse den Prototyp auf eine Datei zeigen, die nicht da ist. Das ist der
404-Fall aus M8.3.39, den ein Kunde als Fehlerregen in der Konsole gemeldet
hat. Ein `continue` im Block übersprünge Journal und Actor der Variante.

Lage F hält das fest (`F2b` prüft den Ausdruck des Feldes), mit einer
Gegenprobe (`F4`), dass die `continue`-Suche überhaupt greift.

## Nachweis

08.11.2026 auf stream-beta: 32 Sätze gehalten, 21 Sabotagen gefangen.

03.12.2026 auf main (MO-106): **49 Sätze gehalten, 0 Befunde.** Vor dem Umbau
rot, Lage I vor der Härtung mit 8 roten Sätzen. Die Sabotagen liegen im
Aufgabenordner `.code-guardian-evidence/2026-12-03--mo106-adressweg/`
(`sabotage-mo106.mjs`), 16 von 16 gefangen: jede der vier Bedingungen zurück
auf den alten Stand, Schalter aus, Schreibstellen wieder base64 oder von Hand,
Riegel und Prototypfeld, Anfrage ohne Feld, Frist, Pause, Fehlliste, Vorholen,
Signatur und Meldung.

## Lage I, die Adresse hat eine Frist

Die Adressen gelten 600 s. Beim Update einer Kreatur wartet der Dialog in
`_propagateTokenUpdateToWorld` ohne Frist innerhalb der Variantenschleife;
alles, was danach geholt würde, könnte 403 sein. Deshalb holt der Installer
jede Datei einer Kreatur vor der Schleife. Was nicht ankommt, wird gesammelt
und einmal je Asset gemeldet (`DownloadFailed`), und die Signatur bleibt leer,
damit der nächste Lauf das Asset neu holt statt es als aktuell zu
überspringen.

Ein eigener Fehler ist beim ersten Lauf aufgefallen und steht als Kommentar im
Stand: der Funktionsschnitt liess das `async` weg, und `new Function` bekam
einen Rumpf mit `await` in einer Funktion ohne `async`. **Ein Schnitt, der ein
Schlüsselwort vor dem Namen vergisst, liefert gültig aussehenden Code, der
nicht läuft.**

## Nicht prüfbar

Ob ein echter Abruf am Tor die gemeinte Datei liefert, das braucht cluster031
mit Datenbank und Dateien. Ob ein Upload in Foundry ankommt, das braucht ein
laufendes Foundry mit Konto.

Ebenso nicht: ob zwölf kleine Abrufe auf dem nicht messbaren Weg aus
`OP-PRJ-190` wirklich besser tragen als eine grosse Antwort. Das ist
gerechnet, und dafür gibt es den Schalter.
