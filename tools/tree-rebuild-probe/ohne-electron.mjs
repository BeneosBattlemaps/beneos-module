// MO-085: Wird vor Foundrys main.mjs geladen, wenn die Electron-Datei des Programms als reines Node laeuft
// (ELECTRON_RUN_AS_NODE=1). Ohne diese Zeile haelt main.mjs den Lauf fuer die Electron-Oberflaeche und
// verlangt das Paket "electron", das es in diesem Modus nicht gibt. Die Oberflaeche wuerde ausserdem das
// Verzeichnis ElectronData des Programms mit der laufenden Instanz auf 30001 teilen.
delete process.versions.electron;
