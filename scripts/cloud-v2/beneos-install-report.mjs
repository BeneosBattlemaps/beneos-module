/**
 * Beneos Install Report
 *
 * Transparent post-install report for the native battlemap installer. When any
 * asset or document fails to transfer, BeneosNativeBattlemapInstaller opens this
 * dialog so the user is told clearly WHAT failed, WHY (a classified category
 * with host-specific guidance), WHERE (the exact paths), and WHAT to do next
 * (retry, copy a diagnostic report, ask on Discord). Never a silent miss.
 *
 * Reuses the shared `.beneos-asset-watcher-dialog` styling (injected by
 * beneos-asset-watcher.js at init) so no extra CSS is needed.
 */

const DISCORD_URL = "https://discord.gg/R2yBH557Wk"
const FAQ_URL     = "https://beneos-battlemaps.com/pages/beneos-faq-black-screen-error"

// Asset impact priority (mirrors beneos-scenepacker.js): the battlemap video
// matters most, then static maps, then images, audio, pdf.
function priorityOf(path) {
  const p = String(path || "").toLowerCase()
  if (p.endsWith(".webm")) return 1
  if (p.endsWith(".webp")) return 2
  if (/\.(jpe?g|png|gif|svg)$/.test(p)) return 3
  if (/\.(ogg|mp3|m4a|wav)$/.test(p)) return 4
  if (p.endsWith(".pdf")) return 5
  return 9
}

// Order used to pick the dominant (most actionable) category on ties.
// "toolarge" leads: it is the only host failure whose exact cause and exact
// remedy we know, and it must never be hidden behind a vaguer category that
// happened to hit more files.
const CATEGORY_PRIORITY = ["toolarge", "localread", "permission", "quota", "signature", "server", "network", "timeout", "verify", "notfound", "unknown"]

function _l(key, fallback) {
  try { if (game.i18n?.has?.(key)) return game.i18n.localize(key) } catch (_) {}
  return fallback ?? key
}
function _f(key, data, fallback) {
  try { if (game.i18n?.has?.(key)) return game.i18n.format(key, data) } catch (_) {}
  let s = fallback ?? key
  for (const [k, v] of Object.entries(data || {})) s = s.split(`{${k}}`).join(String(v))
  return s
}
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]))
}

/**
 * Die Szenen, die das Release nicht mehr enthaelt (MO-091), als Block fuer den
 * Bericht: `html` maskiert, `zeilen` fuer den kopierbaren Text. Ohne Szenen
 * beides leer.
 */
export function zurueckgezogenBlock(result) {
  const namen = (Array.isArray(result?.withdrawnScenes) ? result.withdrawnScenes : [])
    .map(s => String(s?.name || "")).filter(Boolean)
  if (!namen.length) return { html: "", zeilen: [] }
  const satz = _f("BENEOS.Cloud.Install.WithdrawnScenes", { names: namen.join(", ") },
    "This release no longer contains: {names}. Your copies stay in your world.")
  return {
    html: `<p style="background:var(--bc-card);border-left:2px solid var(--bc-border-control);padding:8px;border-radius:var(--bc-edge);font-size:max(12px, 0.9em);">${esc(satz)}</p>`,
    zeilen: ["", `Withdrawn scenes: ${namen.join(", ")}`],
  }
}

// Built-in English fallbacks, keyed by failure category.
//
// Since 2026-09-06 every one of these has a matching key in lang/en.json, so
// the fallback is a safety net rather than the normal path. It stays because a
// language file can be edited by a user, and a report that goes blank in the
// one moment a customer needs it would be worse than one that speaks English.
//
// The other twelve language files do NOT carry these keys yet. That is a
// deliberate order of work, not an oversight: the English wording is settled
// first, and translating it is the last step.
const HEADLINE_FALLBACK = {
  permission: "Your server blocked writing files to beneos_assets/cloud/battlemaps/.",
  toolarge:   "A proxy in front of your Foundry server rejected the files because they are too big (HTTP 413).",
  quota:      "Your server ran out of storage space (quota exceeded).",
  signature:  "Some download links expired during a very slow install.",
  server:     "Beneos Cloud returned temporary errors during the transfer.",
  network:    "The connection dropped while downloading some files.",
  timeout:    "Some downloads stalled and timed out.",
  notfound:   "Some files could not be found on Beneos Cloud.",
  verify:     "Some files were uploaded successfully, but your server does not hand them back.",
  localread:  "Foundry could no longer read the files it had already downloaded to this computer.",
  unknown:    "Some files could not be installed.",
  // The Forge has no reverse proxy of the customer's in the path, so the
  // self-hosted wording below would send them to settings they do not have.
  // The number is theirs, read from their own account at install time.
  toolarge_forge: "The Forge refused these files: they are larger than the {limit} MB per-file limit of your Forge plan.",
  // Same cause, but the limit could not be read this time. Falling back to the
  // self-hosted wording would send a Forge customer to nginx settings they do
  // not have, while the Retry button is already gone.
  toolarge_forge_nolimit: "The Forge refused these files because they are larger than your Forge plan allows for a single file.",
}
const GUIDANCE_FALLBACK = {
  permission: "Check that Foundry is allowed to write files (on The Forge: Assets settings; self-host: folder permissions / read-only mounts). Then click Retry.",
  toolarge:   "This is a setting of your own reverse proxy, not of Foundry and not of Beneos. Retrying cannot help until it is raised. nginx or Nginx Proxy Manager: set 'client_max_body_size 0;' for the Foundry site (in Nginx Proxy Manager it goes into the Advanced tab), then reload nginx. Caddy: 'request_body { max_size 0 }'. Apache: 'LimitRequestBody 0'. If your traffic also runs through a Cloudflare proxy or tunnel, note that Free and Pro cap uploads at 100 MB and that limit cannot be raised; almost all Beneos assets stay well below it, only a few HD bonus videos do not. Once the limit is raised, reopen the Beneos cloud window and install this release again; everything already on disk is kept and only the missing files are fetched.",
  quota:      "Free up disk space or raise your hosting storage quota, then click Retry.",
  signature:  "Just click Retry , the installer refreshes the download links automatically.",
  server:     "Wait a moment and click Retry. If it keeps happening, send us the report on Discord.",
  network:    "Check your internet connection and click Retry. Large packs on slow lines may need a second attempt.",
  timeout:    "Click Retry. On a very slow connection, a large battlemap video can take a while.",
  notfound:   "Please send us the copied report on Discord so we can fix the catalog entry.",
  verify:     "This is almost always another module rewriting uploads (an image optimizer such as Media Optimizer converts every .svg into a .webp), or a host that refuses to serve .svg as an image. Disable image optimizer modules, click Retry, then enable them again. If none are active, send us the copied report on Discord.",
  localread:  "This happens on your own computer, not on the server and not in the pack. The Foundry app, like a browser, keeps large downloads in a temporary area on your disk, and this usually means that disk is nearly full. Free up a few GB on your system drive, restart the Foundry app (or your browser, if you play in one), then click Retry. If space stays tight, the HD version of this release is much smaller. Everything already installed is kept, so a second install only fetches what is missing.",
  unknown:    "Click Retry. If it persists, send us the copied report on Discord.",
  toolarge_forge: "This is a limit of your Forge subscription, not of Foundry and not of Beneos. Your current limit is {limit} MB per file, and you can see it in your Forge account under quotas. Retrying cannot help until it is raised. Two ways forward: raise your Forge plan, or install this release in its HD version instead. HD files are much smaller: almost all stay below 50 MB, only a few HD bonus videos are larger. Everything already installed is kept, so a second install only fetches what is missing.",
  toolarge_forge_nolimit: "This is a limit of your Forge subscription, not of Foundry and not of Beneos. You can see your own per-file limit in your Forge account under quotas. Retrying cannot help until it is raised. Two ways forward: raise your Forge plan, or install this release in its HD version instead. HD files are much smaller: almost all stay below 50 MB, only a few HD bonus videos are larger. Everything already installed is kept, so a second install only fetches what is missing.",
}

export class BeneosInstallReport {

  /**
   * @param {object} result   the installer result object
   * @param {object} [opts]
   * @param {Function} [opts.onRetry]  re-run the install (idempotent)
   */
  static show(result, opts = {}) {
    if (!result) return
    const assetFailures = Array.isArray(result.assetFailures) ? result.assetFailures.slice() : []
    const docFailures   = Array.isArray(result.docFailures) ? result.docFailures.slice() : []
    const dominant      = this.#dominantCategory(result)

    assetFailures.sort((a, b) => (priorityOf(a.target) - priorityOf(b.target)) || String(a.target).localeCompare(String(b.target)))

    const reportText = this.#buildReportText(result, assetFailures, docFailures, dominant)
    const content    = this.#buildContent(result, assetFailures, docFailures, dominant)

    const buttons = {}
    if (typeof opts.onRetry === "function" && !this.#retryIsPointless(result, assetFailures, docFailures)) {
      buttons.retry = {
        icon: '<i class="fas fa-rotate-right"></i>',
        label: _l("BENEOS.Cloud.Install.Report.Retry", "Retry install"),
        callback: () => { try { opts.onRetry() } catch (e) { console.warn("Beneos Install Report | retry failed", e) } },
      }
    }
    buttons.copy = {
      icon: '<i class="fas fa-copy"></i>',
      label: _l("BENEOS.Cloud.Install.Report.CopyReport", "Copy report"),
      callback: async () => {
        try {
          await navigator.clipboard.writeText(reportText)
          ui.notifications?.info(_l("BENEOS.Cloud.Install.Report.ReportCopied", "Report copied to clipboard."))
        } catch (e) { console.warn("Beneos Install Report | clipboard copy failed", e) }
      },
    }
    buttons.discord = {
      icon: '<i class="fab fa-discord"></i>',
      label: _l("BENEOS.Cloud.Install.Report.Discord", "Ask on Discord"),
      callback: () => { try { window.open(DISCORD_URL, "_blank", "noopener,noreferrer") } catch (_) {} },
    }
    buttons.close = {
      icon: '<i class="fas fa-xmark"></i>',
      label: _l("BENEOS.Cloud.Install.Report.Close", "Close"),
    }

    const dlg = new Dialog({
      title: _l("BENEOS.Cloud.Install.Report.Title", "Battlemap install report"),
      content,
      buttons,
      default: buttons.retry ? "retry" : "close",
    }, { classes: ["beneos-asset-watcher-dialog"], width: 560 })
    dlg.render(true)
    return dlg
  }

  /**
   * Hide Retry when every failure is a size refusal. Such a run cannot end any
   * other way until the user changes a server setting, so the button would only
   * spend the whole download again to arrive at the same report. Any other
   * failure alongside it keeps the button, because that one may well pass on a
   * second attempt.
   */
  static #retryIsPointless(result, assetFailures, docFailures) {
    if (result?.fatalCategory === "toolarge") return true   // pre-flight already proved it
    if (docFailures.length) return false
    if (!assetFailures.length) return false
    return assetFailures.every(f => f.category === "toolarge")
  }

  static #dominantCategory(result) {
    if (result.fatalCategory) return result.fatalCategory
    const counts = {}
    for (const f of (result.assetFailures || [])) counts[f.category] = (counts[f.category] || 0) + 1
    // Document failures count too, but only behind the asset ones: a transfer
    // that never delivered the bytes explains a document that never appeared,
    // and the reverse is not true. Only the whole-class failures carry a
    // category; per-document rejections are validation errors with no
    // transport cause to name.
    for (const f of (result.docFailures || [])) {
      if (f.category) counts[f.category] = (counts[f.category] || 0) + 1
    }
    const cats = Object.keys(counts)
    if (cats.length === 0) return "unknown"
    cats.sort((a, b) => (counts[b] - counts[a])
      || (CATEGORY_PRIORITY.indexOf(a) - CATEGORY_PRIORITY.indexOf(b)))
    return cats[0]
  }

  /**
   * Which wording to show. Normally the category, but a size refusal on The
   * Forge and a size refusal behind someone's own nginx have nothing in common
   * except the category: one is a subscription limit, the other a config line.
   * The named variant is only taken when the limit was actually read, so the
   * text never has to say "unknown MB". Without it there is still a Forge
   * wording, because falling back to the reverse-proxy advice would be worse
   * than saying less: a Forge customer has no nginx to change, and the Retry
   * button is already hidden by then. That path is reachable without the API
   * ever answering, since classifyTransferError also recognises The Forge's
   * own wording in an error text.
   */
  static #adviceKey(result, dominant) {
    if (dominant !== "toolarge" || result?.env?.forge !== "yes") return dominant
    const limit = Number(result?.forgeUploadLimit)
    return (Number.isFinite(limit) && limit > 0) ? "toolarge_forge" : "toolarge_forge_nolimit"
  }

  static #buildContent(result, assetFailures, docFailures, dominant) {
    const t = result.totals || {}
    const advice = this.#adviceKey(result, dominant)
    // Only toolarge_forge carries {limit}; every other fallback has no
    // placeholder and comes back unchanged.
    const limitMb = Math.round(Number(result.forgeUploadLimit || 0) / (1024 * 1024))
    const headline = _f(`BENEOS.Cloud.Install.Report.Headline.${advice}`, { limit: limitMb }, HEADLINE_FALLBACK[advice] || HEADLINE_FALLBACK.unknown)
    const guidance = _f(`BENEOS.Cloud.Install.Report.Guidance.${advice}`, { limit: limitMb }, GUIDANCE_FALLBACK[advice] || GUIDANCE_FALLBACK.unknown)

    const preflightBlock = (result.preflight && result.preflight.ok === false)
      ? `<p class="beneos-rd-forge-hint" style="background:var(--bc-error-bg);border-left:2px solid var(--bc-error);padding:8px;border-radius:var(--bc-edge);">
           ${esc(_l("BENEOS.Cloud.Install.Report.PreflightAborted", "The install stopped before downloading because the server rejected a test write."))}
         </p>`
      : ""

    const summary = _f("BENEOS.Cloud.Install.Report.Summary",
      { ok: t.ok ?? 0, assets: t.assets ?? 0, repaired: t.repaired ?? 0, failed: assetFailures.length, docs: docFailures.length },
      "{ok}/{assets} assets installed ({repaired} repaired), {failed} asset(s) and {docs} document(s) failed.")

    // Info, not a failure: a third-party module (e.g. Media Optimizer)
    // converted uploads to another format; references were adjusted.
    const convertedBlock = (t.convertedUploads > 0)
      ? `<p style="background:var(--bc-card);border-left:2px solid var(--bc-border-control);padding:8px;border-radius:var(--bc-edge);font-size:max(12px, 0.9em);">
           ${esc(_f("BENEOS.Cloud.Install.Report.ConvertedUploads", { count: t.convertedUploads },
             "{count} uploaded file(s) were converted to another format by a third-party module (such as Media Optimizer). Beneos adjusted all references automatically, this is not an error."))}
         </p>`
      : ""

    const catLabel = (c) => esc(_l(`BENEOS.Cloud.Install.Report.Cat.${c}`, c))

    const assetRows = assetFailures.map(f => {
      const name = String(f.target).split("/").pop()
      return `<li title="${esc(f.target)}${f.lastError ? "\n" + esc(f.lastError) : ""}">
          <span class="beneos-rd-kind">[${catLabel(f.category)}]</span>
          <code>${esc(name)}</code>
        </li>`
    }).join("")

    const assetBlock = assetFailures.length
      ? `<details open class="beneos-rd-missing">
           <summary>${esc(_f("BENEOS.Cloud.Install.Report.FailedAssets", { count: assetFailures.length }, "Failed assets ({count})"))}</summary>
           <ul class="beneos-aw-pathlist">${assetRows}</ul>
         </details>`
      : ""

    const docRows = docFailures.map(d =>
      `<li><span class="beneos-rd-kind">[${esc(d.type)}]</span> <code>${esc(d.id)}</code> , ${esc(d.error)}</li>`).join("")
    const docBlock = docFailures.length
      ? `<details class="beneos-rd-missing">
           <summary>${esc(_f("BENEOS.Cloud.Install.Report.FailedDocs", { count: docFailures.length }, "Failed documents ({count})"))}</summary>
           <ul class="beneos-aw-pathlist">${docRows}</ul>
         </details>`
      : ""

    const env = result.env || {}
    const envBlock = `<details class="beneos-rd-missing">
        <summary>${esc(_l("BENEOS.Cloud.Install.Report.Environment", "Environment"))}</summary>
        <ul class="beneos-aw-pathlist">
          <li>Foundry: <code>${esc(env.foundry)}</code></li>
          <li>System: <code>${esc(env.system)}</code></li>
          <li>Beneos: <code>${esc(env.module)}</code></li>
          <li>The Forge: <code>${esc(env.forge)}</code></li>
        </ul>
      </details>`

    return `
      <div class="beneos-rd-stillmissing">
        <p><strong>${esc(headline)}</strong></p>
        <p>${esc(guidance)}</p>
        ${preflightBlock}
        <p style="font-size:max(12px, 0.9em);color:var(--bc-text-muted);">${esc(summary)}</p>
        ${convertedBlock}
        ${zurueckgezogenBlock(result).html}
        ${assetBlock}
        ${docBlock}
        ${envBlock}
        <p style="font-size:max(12px, 0.85em);color:var(--bc-text-muted);margin-top:6px;">
          ${esc(_l("BENEOS.Cloud.Install.Report.CopyHint", "Use Copy report before asking on Discord , it includes everything we need."))}
        </p>
      </div>`
  }

  static #buildReportText(result, assetFailures, docFailures, dominant) {
    const env = result.env || {}
    const t = result.totals || {}
    const lines = [
      "=== Beneos Battlemap Install Report ===",
      `Pack: ${result.label} (${result.packageId})`,
      "Environment:",
      `  Foundry: ${env.foundry}`,
      `  System: ${env.system}`,
      `  Beneos module: ${env.module}`,
      `  The Forge: ${env.forge}`,
      `  World: ${env.world}`,
      // Carried in the pasted report so a support answer never has to ask the
      // customer which Forge plan they are on.
      ...(result.forgeUploadLimit ? [`  Forge upload limit: ${Math.round(result.forgeUploadLimit / (1024 * 1024))} MB per file`] : []),
      `Dominant issue: ${dominant}`,
      `Totals: assets ${t.assets ?? 0} (ok ${t.ok ?? 0}, repaired ${t.repaired ?? 0}, failed ${assetFailures.length}), documents failed ${docFailures.length}`,
    ]
    if (t.convertedUploads > 0) {
      lines.push(`Converted uploads: ${t.convertedUploads} file(s) rewritten by a third-party upload module (e.g. Media Optimizer); references adjusted automatically.`)
    }
    if (result.preflight && result.preflight.ok === false) {
      lines.push(`Pre-flight write check FAILED: ${result.preflight.category} , ${result.preflight.error || ""}`)
    }
    if (result.fatalError) lines.push(`Fatal: ${result.fatalError}`)
    if (assetFailures.length) {
      lines.push("", "Failed assets:")
      for (const f of assetFailures) lines.push(`  [${f.category}] ${f.target} (attempts ${f.attempts || 1}): ${f.lastError || ""}`)
    }
    if (docFailures.length) {
      lines.push("", "Failed documents:")
      for (const d of docFailures) lines.push(`  [${d.type}] ${d.id}: ${d.error || ""}`)
    }
    lines.push(...zurueckgezogenBlock(result).zeilen)
    return lines.join("\n")
  }
}

globalThis.BeneosInstallReport = BeneosInstallReport
