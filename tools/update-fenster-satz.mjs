/**
 * update-fenster-satz.mjs - der Satz "update-fenster" der Sabotagebank
 * (tools/stream-sabotagen.mjs), seit MO-177 (modu-T-177).
 *
 * Das Update-Fenster hat zwei Pruefsaetze: whats-new-fenster.test.mjs
 * (Fenster, Name, Takt, Abbruch, Warten) und spell-plate.test.mjs (die
 * Platte selbst). Die Bank faehrt je Satz genau eine Datei, und jeder
 * Pruefsatz endet mit process.exit; darum faehrt diese Datei beide als
 * eigene Kinder hintereinander. Ihre Ausgabe geht unveraendert durch, rot ist
 * der Lauf, sobald einer der beiden rot ist.
 *
 * Kein .test.mjs: der Haken sammelt die beiden Saetze selbst, diese Datei
 * liefe dort sonst doppelt. Unter tools/ geht sie nicht an Kunden.
 *
 * Aufruf: node tools/update-fenster-satz.mjs
 */
import { spawnSync } from "node:child_process"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..")
const SAETZE = [
  "scripts/cloud-v2/home/whats-new-fenster.test.mjs",
  "scripts/cloud-v2/home/spell-plate.test.mjs"
]

let rc = 0
for (const satz of SAETZE) {
  const r = spawnSync(process.execPath, ["--no-warnings", join(REPO, satz)], { cwd: REPO, stdio: "inherit" })
  if (r.status !== 0) rc = 1
}
process.exit(rc)
