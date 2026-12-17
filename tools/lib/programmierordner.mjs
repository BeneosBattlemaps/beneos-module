/**
 * DER PROGRAMMIERORDNER: wo die Nachbarklone dieses Repositoriums liegen (MO-101).
 *
 * Die Klone der Beneos-Bestaende liegen als Geschwister in einem Ordner. Bis zum
 * Umzug im Dezember 2026 lag er auf einem anderen Laufwerk, und sechs Stellen
 * trugen seinen Pfad fest eingetragen. Nach dem Umzug zeigten sie
 * ins Leere: die Vertragssaetze meldeten NICHT GEMESSEN, und die G10-Sperre im
 * commit-msg-Haken fiel still aus. Deshalb steht die Regel hier einmal.
 *
 * Die Regel, in dieser Reihenfolge:
 *   1. Umgebungsvariable BENEOS_PROGRAMMING, wenn gesetzt.
 *   2. Sonst der Elternordner des Haupt-Klons: zweimal dirname auf
 *      `git rev-parse --path-format=absolute --git-common-dir`. Das trifft den
 *      Haupt-Klon, jeden verknuepften Arbeitsbaum (der teilt das Git-Verzeichnis
 *      des Haupt-Klons) und einen eigenstaendigen Klon daneben.
 *   3. Sonst null. Der Aufrufer meldet dann NICHT GEMESSEN, nie gruen.
 *
 * Dieselbe Regel steht in sh in den Haken `tools/haken/commit-msg` und
 * `tools/haken/pre-commit` (Abschnitt Indexkopie, MO-136); aendert sich eine,
 * muessen die anderen mit.
 *
 * git laeuft ohne die GIT_*-Umgebung: aus einem Haken heraus zeigten GIT_DIR und
 * GIT_INDEX_FILE sonst auf das Repositorium des Aufrufers statt auf `wurzel`.
 */
import { execFileSync } from "node:child_process"
import path from "node:path"

const OHNE_GIT = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_")))

/** Der Programmierordner zu einem Pfad im Repositorium, oder null. */
export function programmierordner(wurzel) {
  const gesetzt = process.env.BENEOS_PROGRAMMING
  if (gesetzt) return gesetzt.replace(/\\/g, "/")
  let gemeinsam
  try {
    gemeinsam = execFileSync("git", ["-C", wurzel, "rev-parse", "--path-format=absolute", "--git-common-dir"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], env: OHNE_GIT }).trim()
  } catch {
    return null
  }
  if (!gemeinsam) return null
  return path.dirname(path.dirname(gemeinsam)).replace(/\\/g, "/")
}

/** Pfad des Nachbarn `name` im Programmierordner, oder null ohne Ordner. */
export function nachbar(wurzel, name) {
  const ordner = programmierordner(wurzel)
  return ordner ? `${ordner}/${name}` : null
}
