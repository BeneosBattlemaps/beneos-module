/**
 * Waits for the OUTCOME of the cloud sign-in that runs at world start.
 *
 * Why (MO-177): the What's New window and the country question asked
 * isLoggedIn() every 500 ms for at most 15 seconds by the wall clock. Measured
 * on 2026-12-17: the page was blocked for 33.7 s after ready, the server had
 * answered in 0.56 s, and the wall clock ran the 15 seconds out during the
 * block. The window stayed closed although the sign-in succeeded. "Not yet
 * logged in" meant three things at once: still running, failed, never sent.
 *
 * BeneosCloud.loginAttempt() now publishes one promise per attempt
 * (`anmeldungEntschieden`, true or false, never rejects). This waits for it.
 *
 * Two invariants, both from the callers:
 * - A: the wait always ends. Steps are timers, not the promise, so a fetch
 *   that never answers still ends it; a hard limit by performance.now() ends it
 *   in a throttled background tab.
 * - B: a world with an account never gets the account-free view. Anything but
 *   a confirmed sign-in answers false, and the callers then stay quiet.
 *
 * Imported by beneos_cloud.js (BeneosCloud.warteAufAnmeldung). Not an entry in
 * module.json esmodules.
 */

const STEP = Symbol("step")
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * @param {object} cloud  the BeneosCloud instance (isLoggedIn, anmeldungEntschieden)
 * @param {object} [options]
 * @param {number} [options.schritte=120]   steps before giving up; each counts 1, however late it fires
 * @param {number} [options.schrittMs=500]  length of one step
 * @param {number} [options.hartMs=180000]  hard limit by performance.now(), checked between steps
 * @param {() => boolean} [options.istOffline]  the caller's own offline test; true ends the wait
 * @returns {Promise<boolean>} true only for a confirmed sign-in
 */
export async function warteAufAnmeldung(cloud, { schritte = 120, schrittMs = 500, hartMs = 180000, istOffline = () => false } = {}) {
  if (!cloud) return false
  const angemeldet = () => cloud.isLoggedIn?.() === true
  if (angemeldet()) return true
  if (istOffline()) return false
  const start = performance.now()

  // Foundry runs every ready hook in one synchronous loop (Hooks.callAll), and
  // the module's ready hook starts loginAttempt() inside it. One macrotask
  // later the attempt exists, whichever hook ran first. If it still does not,
  // no sign-in is coming at this world start.
  if (!cloud.anmeldungEntschieden) {
    await pause(0)
    if (angemeldet()) return true
    if (!cloud.anmeldungEntschieden) return false
  }

  const versuch = cloud.anmeldungEntschieden
  let ausgang = null
  versuch.then((wert) => { ausgang = wert === true })
  for (let i = 0; i < schritte; i++) {
    const erstes = await Promise.race([versuch, pause(schrittMs).then(() => STEP)])
    if (erstes !== STEP) return erstes === true || angemeldet()
    if (angemeldet()) return true
    if (istOffline()) return false
    if (performance.now() - start >= hartMs) break
  }
  // A fresh timer runs only after every task queued before it. An answer that
  // arrived during a block waits there with its whole chain (response, json,
  // setLoginStatus); one more step lets it finish before the verdict.
  await pause(schrittMs)
  return ausgang === true || angemeldet()
}
