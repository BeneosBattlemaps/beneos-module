# Wachen der Domaene basis, geladen vom Kern tools/haken/pre-commit
# (stre-T-070).
#
# KEIN EIGENSTAENDIGES SKRIPT. Der Kern laedt diese Datei mit `.`, und sie
# braucht seine Helfer `fahre`, `fahre_weich`, `werte_aus`, `meld`, dazu
# `$TMP` und `ROT`. Geladen wird nur die vorgemerkte Fassung.
#
# BESITZ. Diese drei Saetze faehrt auch der Haken auf main, und der gehoert dem
# Tab modu; die Form dort kann abweichen. Mit stre-T-070 sind sie hier nur
# umgezogen; seit MO-086 fragen sie vor dem Lauf `waehle`.
#
# KOPPLUNG. `anker.test.mjs` steht hier und nicht in der Sammlung von
# wachen/stre.sh, die ihn ausnimmt; wer ihn hier entfernt, nimmt ihn aus dem
# ganzen Tor.
#
# SEIT MO-086 (G11) laeuft jeder Satz hier nach seiner gemessenen Lesemenge
# (`waehle`, Kern tools/haken/pre-commit, Abschnitt Lesemenge). anker und
# unit liefen bis dahin auf jeden Commit, der Katalog an zwei Dateien; der
# Katalog liest gemessen 30 Pfade, 28 davon lagen ausserhalb des alten
# Ausloesers. Die Pfade hinter `waehle` sind der alte Ausloeser und gelten nur,
# wenn die Lesemenge unbestimmt oder nicht da ist. Was hier nicht laeuft, faehrt
# `tools/regression.mjs`.

# OHNE waehle LAEUFT KEIN SATZ (MO-086, Kalt-Review). Der Kern kommt von der
# Platte, diese Datei aus dem Index. Ist der Kern aelter als die Auswahl nach
# Lesemenge (Teil-Commit, Port auf einen Zweig ohne sie), ist jedes
# `if waehle` falsch, kein Satz laeuft, und der Haken endete gruen.
if ! command -v waehle >/dev/null 2>&1; then
  meld ""
  meld "pre-commit: ROT  Kern ohne waehle, die Saetze dieser Wachendatei laufen nicht (MO-086)"
  ROT=$((ROT + 1))
fi

if waehle "scripts/creature-installer/anker.test.mjs"; then
  fahre "scripts/creature-installer/anker.test.mjs" "anker.test.mjs, 22 Saetze"
fi
if waehle "tools/v14-import-bench/unit.mjs"; then
  fahre "tools/v14-import-bench/unit.mjs"           "v14-import unit.mjs, 53 Saetze"
fi

# Die teure (rund 10 s) nur, wenn ihre Lesemenge angefasst wird.
if waehle "tools/pruefe-katalog-offline.mjs" \
     scripts/beneos_search_engine.js scripts/beneos_utility.js
then
  meld "pre-commit: Lesemenge des Katalogs vorgemerkt, die 10s-Pruefung laeuft mit"
  fahre "tools/pruefe-katalog-offline.mjs" "pruefe-katalog-offline.mjs, 7 Saetze"
fi
