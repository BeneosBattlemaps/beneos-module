# Probe: Ordnerbaum nur bei baurelevanten Updates neu (MO-085)

Misst `scripts/beneos-tree-performance.js` in einem echten Foundry 14.371, zweimal in derselben Welt: als Stand `vor` (`origin/stream-beta`) und als Stand `nach` (Arbeitsstand).

```
node tools/tree-rebuild-probe/probe.mjs [--root <ordner>] [--port <n>] [--behalten] [--out <datei>]
```

Rückgabe 0, wenn beide Werte stimmen, 2, wenn einer abweicht, 1 bei einem Fehler im Ablauf.

## Die zwei Werte

| Wert | Was | soll vor | soll nach |
|---|---|---|---|
| 1, muss sich ändern | 20 Flag-Updates an einem Actor | 20 Neuaufbauten | 0 |
| 2, darf sich nicht ändern | ein Actor wechselt den Ordner | 1 Neuaufbau, Actor im neuen Ordner, `verify()` identical | dasselbe |

Ein Neuaufbau zählt, wenn `game.actors.tree` danach ein anderes Objekt ist. Das gilt für den Kern-Aufbau und den schnellen Aufbau gleich, deshalb misst es beide Stände auf dieselbe Art.

## Die Wegwerf-Instanz

- Die Datenwurzel ist eigen, standardmässig `D:\PNP_Game\Foundry VTT\FoundryVTT\_wegwerf-mo085`. Ihr Name muss mit `_wegwerf` beginnen. Gibt es den Ordner schon, bricht die Probe ab.
- Der Port ist eigen, standardmässig 30085. Die Ports 30000 bis 30005 lehnt die Probe ab.
- Programm ist `Foundry Virtual Tabletop V14-371`. Foundry 14.371 verlangt Node 24, also läuft der Server mit der Electron-Datei des Programms als reines Node (`ELECTRON_RUN_AS_NODE=1`). `ohne-electron.mjs` verhindert dabei, dass `main.mjs` die Oberfläche startet; sie würde das Verzeichnis `ElectronData` mit der laufenden Instanz auf 30001 teilen.
- Die Lizenzdatei ist eine Kopie aus `v14Data\Config`. Ihr sha256 steht im Ergebnis.
- Es läuft ein Minimal-System ohne Kompendien, ohne Module. Die Datei des Moduls lädt der Browser über eine Route und importiert sie nach dem Weltstart. So braucht die Probe weder beneos-module mit seinen Pflichtmodulen noch eine Kopie von dnd5e, und kein Kompendium wird geöffnet.
- Die Welt hat 300 Actors in 30 Ordnern. v13test3 hat 283 Actors.
- Am Ende wird der Server beendet und die Datenwurzel gelöscht, ausser mit `--behalten`.

## Gemessen am 29.11.2026

```
vor   rebuiltFlag 20  msFlag 88.0  rebuiltFolder 1  inNewFolder true  identical true
nach  rebuiltFlag  0  msFlag  0.1  rebuiltFolder 1  inNewFolder true  identical true  current true
```

Die Millisekunden schwanken von Lauf zu Lauf und sind kein Prüfwert. Prüfwerte sind die Zahl der Neuaufbauten und die drei Wahrheitswerte.

## Was die Probe nicht misst

- Den Angriffszug mit midi-qol und dnd5e. Dort ist es mehr als ein Flag-Update je Zug, und die Chatkarten kommen dazu. Das misst der Vergleichslauf der fx-Stufe (FX-200).
- Den Schlüssel `flags.midi-qol.messageType`. midi-qol ist hier nicht aktiv. Den Fall deckt `tools/tree-rebuild.test.mjs` ab, Fall 3.
