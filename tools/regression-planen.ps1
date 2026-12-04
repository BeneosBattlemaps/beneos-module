<#
.SYNOPSIS
  Nachtlauf der Regression von beneos-module in der Windows-Aufgabenplanung (MO-086, G11).

.DESCRIPTION
  G11 (beneos-guardian, 29.11.2026): Der Commit-Haken faehrt nur die Saetze,
  deren Lesemenge ein Commit beruehrt. Alles andere laeuft in der Regression,
  `node tools/regression.mjs`, am Ende eines Ziels und nachts. Dieses Skript
  ist der nachts-Teil.

  -Eintragen  legt die Aufgabe "beneos-module Nachtlauf" an, taeglich zur
              -Uhrzeit (Vorgabe 03:30; um 03:00 laeuft schon
              BeneosScrapeGraphTreon, und die Regression soll nicht unter
              fremder Last in ihre Zeitgrenzen laufen). Nur, wenn
              origin/stream-beta die Regression kennt und der letzte Lauf
              gruen war (Marke beneos-regression.json des Baums, ersatzweise
              beneos-nachtlauf.json, ok true). Betreiberentscheid
              MO-086: eingetragen wird erst nach gruener Regression.
  -Austragen  entfernt die Aufgabe. Der Baum bleibt liegen.
  -Laufen     das, was die Aufgabe startet: holt origin/stream-beta, zieht
              den festen Baum _wt/modu-nachtlauf mit `checkout --detach` nach
              und faehrt die Regression. Der Baum wird einmal angelegt und
              danach nur nachgezogen (LFS laedt sonst jede Nacht neu). Ist
              er nicht sauber, bricht der Lauf ab und verwirft nichts.

  -Laufen setzt vorher die sh von Git (mingw64\bin, usr\bin) vorn in den
  PATH und ruft `regression.mjs --nachtlauf` auf (MO-090). Nur so schreibt
  regression.mjs die gemeinsame Marke `<git-common-dir>/beneos-nachtlauf.json`;
  ein Handlauf schreibt `<git-dir>/beneos-regression.json`. Die Ausgabe des Laufs steht in
  `<git-common-dir>/beneos-nachtlauf.log`.

  Nach dem Checkout startet -Laufen die frisch ausgecheckte Fassung dieses
  Skripts genau einmal neu, mit -Nachgezogen (MO-094). Sonst liefe die
  Fassung weiter, die vor dem Checkout geladen war, und eine Aenderung an
  diesem Skript wirkte erst in der naechsten Nacht. Der zweite Lauf holt
  und checkt nichts aus und startet deshalb nicht noch einmal neu; sein
  Exitcode ist der Exitcode der Aufgabe, sein Protokoll steht in derselben
  Datei.

.EXAMPLE
  pwsh -NoProfile -File tools/regression-planen.ps1 -Eintragen
#>
#Requires -Version 7
# pwsh 7: `?.` und `??` unten; die Aufgabe startet ausdruecklich pwsh (Kalt-Review).
[CmdletBinding(DefaultParameterSetName = 'lauf')]
param(
  [Parameter(ParameterSetName = 'ein', Mandatory)][switch]$Eintragen,
  [Parameter(ParameterSetName = 'aus', Mandatory)][switch]$Austragen,
  [Parameter(ParameterSetName = 'lauf', Mandatory)][switch]$Laufen,
  # Kennzeichen des Neustarts nach dem Checkout (MO-094); nur das Skript selbst setzt es.
  [Parameter(ParameterSetName = 'lauf')][switch]$Nachgezogen,
  [Parameter(ParameterSetName = 'ein')][string]$Uhrzeit = '03:30'
)
$ErrorActionPreference = 'Stop'

$AufgabeName = 'beneos-module Nachtlauf'
$Zweig = 'origin/stream-beta'

# Die Argumente kommen als Array: als freie Woerter deutete PowerShell `-q`
# und `--detach` als eigene Parameter dieser Funktion.
function Git-Text([string]$Ort, [string[]]$Argumente) {
  $aus = & git -C $Ort @Argumente 2>&1
  if ($LASTEXITCODE -ne 0) { throw "git $($Argumente -join ' ') in $Ort endete mit $LASTEXITCODE`n$aus" }
  return ($aus | Out-String).Trim()
}

# Das gemeinsame .git des Hauptklons, gleich aus welchem Baum das Skript laeuft.
$GitGemeinsam = Git-Text $PSScriptRoot @('rev-parse', '--path-format=absolute', '--git-common-dir')
$Haupt = Split-Path $GitGemeinsam -Parent
$Baum = Join-Path (Split-Path $Haupt -Parent) '_wt/modu-nachtlauf'
$Marke = Join-Path $GitGemeinsam 'beneos-nachtlauf.json'
$Protokoll = Join-Path $GitGemeinsam 'beneos-nachtlauf.log'

if ($Austragen) {
  if (Get-ScheduledTask -TaskName $AufgabeName -ErrorAction SilentlyContinue) {
    Unregister-ScheduledTask -TaskName $AufgabeName -Confirm:$false
    Write-Output "ausgetragen: $AufgabeName (der Baum $Baum bleibt liegen)"
  } else {
    Write-Output "nicht eingetragen: $AufgabeName"
  }
  exit 0
}

if ($Eintragen) {
  Git-Text $Haupt @('fetch', '-q', 'origin', 'stream-beta') | Out-Null
  & git -C $Haupt cat-file -e "${Zweig}:tools/regression.mjs" 2>$null
  if ($LASTEXITCODE -ne 0) {
    Write-Error "$Zweig kennt tools/regression.mjs nicht. Erst nach dem Merge eintragen."
    exit 1
  }
  # Ein Handlauf schreibt seit MO-090 die Marke seines eigenen Baums; die
  # gemeinsame gilt ebenso, damit ein zweites Eintragen (neue Uhrzeit) ohne
  # neuen Handlauf geht. Es zaehlt die juengere nach `zeit`: eine alte gruene
  # Handlauf-Marke darf eine juengere rote Nacht nicht ueberdecken (Kalt-Review).
  $eigeneMarke = Join-Path (Git-Text $PSScriptRoot @('rev-parse', '--path-format=absolute', '--git-dir')) 'beneos-regression.json'
  $gelesen = @($eigeneMarke, $Marke) | Where-Object { Test-Path $_ } |
    Sort-Object { [datetimeoffset](Get-Content $_ -Raw | ConvertFrom-Json).zeit } -Descending | Select-Object -First 1
  if (-not $gelesen) {
    Write-Error "Keine Marke $eigeneMarke und keine $Marke. Erst node tools/regression.mjs gruen fahren."
    exit 1
  }
  $m = Get-Content $gelesen -Raw | ConvertFrom-Json
  if ($m.ok -ne $true) {
    Write-Error "Letzte Regression nicht gruen (Marke $gelesen, kopf $($m.kopf), rot: $($m.rot -join ', ')). Eingetragen wird erst nach gruener Regression."
    exit 1
  }
  # Eine gruene Marke aus einem Paketbaum sagt nichts ueber stream-beta: sie
  # zaehlt nur, wenn ihr Kopf dort schon liegt (Kalt-Review MO-086).
  & git -C $Haupt merge-base --is-ancestor "$($m.kopf)" $Zweig 2>$null
  if ($LASTEXITCODE -ne 0) {
    Write-Error "Die gruene Marke stammt von $($m.kopf) (Baum $($m.baum)), der nicht auf $Zweig liegt. Erst auf einem Stand von $Zweig gruen fahren."
    exit 1
  }
  $shell = (Get-Command pwsh).Source
  # Die Aufgabe startet das Skript aus dem Nachtbaum: es zieht sich dort mit
  # jedem Lauf selbst nach, und kein Arbeitsbaum eines Pakets muss stehen bleiben.
  # Beim ersten Lauf fehlt der Baum noch; deshalb hier anlegen.
  if (-not (Test-Path (Join-Path $Baum '.git'))) {
    Git-Text $Haupt @('worktree', 'add', '-q', '--detach', $Baum, $Zweig) | Out-Null
  }
  $aktion = New-ScheduledTaskAction -Execute $shell `
    -Argument "-NoProfile -NonInteractive -File `"$(Join-Path $Baum 'tools/regression-planen.ps1')`" -Laufen" `
    -WorkingDirectory $Baum
  $ausloeser = New-ScheduledTaskTrigger -Daily -At $Uhrzeit
  $einstellung = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 6) -MultipleInstances IgnoreNew
  # -Force: ein zweites -Eintragen (neue Uhrzeit) ersetzt die Aufgabe statt abzubrechen.
  Register-ScheduledTask -Force -TaskName $AufgabeName -Action $aktion -Trigger $ausloeser -Settings $einstellung `
    -Description 'MO-086 (G11): node tools/regression.mjs auf origin/stream-beta. Austragen: tools/regression-planen.ps1 -Austragen' | Out-Null
  Write-Output "eingetragen: $AufgabeName, taeglich $Uhrzeit, Baum $Baum"
  exit 0
}

# ------------------------------------------------------------------ -Laufen
$beginn = Get-Date
$art = if ($Nachgezogen) { 'Nachtlauf (nachgezogen)' } else { 'Nachtlauf' }
"== $($beginn.ToString('s')) $art" | Out-File -FilePath $Protokoll -Append -Encoding utf8
try {
  if (-not $Nachgezogen) {
    Git-Text $Haupt @('fetch', '-q', 'origin', 'stream-beta') | Out-Null
    if (-not (Test-Path (Join-Path $Baum '.git'))) {
      Git-Text $Haupt @('worktree', 'add', '-q', '--detach', $Baum, $Zweig) | Out-Null
    }
    $schmutz = Git-Text $Baum @('status', '--porcelain')
    if ($schmutz) {
      throw "Der Nachtbaum $Baum ist nicht sauber; nichts wird verworfen.`n$schmutz"
    }
    Git-Text $Baum @('checkout', '-q', '--detach', $Zweig) | Out-Null
    # >>> neustart
    # Ab hier laeuft die frisch ausgecheckte Fassung (MO-094). Sie startet mit
    # -Nachgezogen, holt und checkt deshalb nichts aus und startet nicht noch
    # einmal neu. Ihr Exitcode wird der Exitcode der Aufgabe; Kopf- und
    # Endzeile schreibt sie selbst ins Protokoll.
    # Kommt sie gar nicht erst in Gang (Parameter unbekannt, Parse-Fehler),
    # schreibt sie nichts, und ihre Meldung steht nur auf der Konsole, die die
    # Aufgabenplanung verwirft. Deshalb haengt dieser Lauf ihre Ausgabe nach
    # ihrem Ende ans Protokoll; beide schreiben also nie zugleich. Die Zeile
    # "== Neustart rc" schliesst die Nacht auch dann ab, wenn die frische
    # Fassung kein "== Ende rc" schreibt (Kalt-Review MO-094, W3).
    $fassung = Git-Text $Baum @('rev-parse', '--short=12', 'HEAD')
    "Neustart mit der Fassung $fassung" | Out-File -FilePath $Protokoll -Append -Encoding utf8
    $ausgabe = & (Get-Process -Id $PID).Path -NoProfile -NonInteractive -File (Join-Path $Baum 'tools/regression-planen.ps1') -Laufen -Nachgezogen 2>&1
    $rcNeustart = $LASTEXITCODE
    if ($ausgabe) { ($ausgabe | Out-String).Trim() | Out-File -FilePath $Protokoll -Append -Encoding utf8 }
    "== Neustart rc $rcNeustart nach $([int]((Get-Date) - $beginn).TotalSeconds) s" | Out-File -FilePath $Protokoll -Append -Encoding utf8
    exit $rcNeustart
    # <<< neustart
  }
  # >>> sh-pfad
  # Die Aufgabe erbt den PATH aus Machine und User, darin steht nur Git\cmd.
  # Die Haken-Saetze starten aber `sh` (MO-090: in der Nacht zum 01.12.2026
  # acht Saetze "sh nicht gefunden"). Vorn kommt, was Git Bash vorn hat,
  # mingw64\bin und usr\bin; mit Git\bin faende sich eine andere sh.exe.
  $gitWurzel = Split-Path (Split-Path (Split-Path (& git --exec-path) -Parent) -Parent) -Parent
  if (-not (Test-Path (Join-Path $gitWurzel 'usr\bin\sh.exe'))) {
    throw "Keine sh unter $gitWurzel\usr\bin (abgeleitet aus git --exec-path); die Haken-Saetze koennen nicht laufen."
  }
  $env:Path = "$(Join-Path $gitWurzel 'mingw64\bin');$(Join-Path $gitWurzel 'usr\bin');$env:Path"
  # <<< sh-pfad
  Push-Location $Baum
  try {
    & node tools/regression.mjs --nachtlauf *>&1 | Out-File -FilePath $Protokoll -Append -Encoding utf8
    $rc = $LASTEXITCODE
  } finally { Pop-Location }
} catch {
  "FEHLER $($_.Exception.Message)" | Out-File -FilePath $Protokoll -Append -Encoding utf8
  $rc = 1
}
"== Ende rc $rc nach $([int]((Get-Date) - $beginn).TotalSeconds) s" | Out-File -FilePath $Protokoll -Append -Encoding utf8
exit $rc
