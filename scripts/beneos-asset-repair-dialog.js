/**
 * Beneos Asset Repair Dialog
 *
 * Dynamic-imported by:
 *   - beneos-asset-watcher.js::showDialog          (Repair button)
 *   - beneos-scenepacker.js::showInstallProblemDialog / showPostInstallDialog
 *   - beneos-asset-watcher.js::init via registerMenu (settings entry)
 *
 * Phases:
 *   A. Scope picker (skipped when initialScope is "scene"/"world")
 *   B. Scan      — runs scanAllEntities (world) or scanSceneSilent (scene)
 *                  + scanForMappings, both with a visible progress bar
 *   C. Preview   — lists resolved mappings + unresolved entries, Apply gate
 *   D. Apply     — calls applyMappings with progress, post-scan verification
 *   E. Result    — summary + per-path source list with three action buttons
 *                  per source (Delete entity / Remove asset / Ignore) +
 *                  Discord link + Troubleshooting Report copy
 *
 * No CSS injection — reuses `.beneos-asset-watcher-dialog` from
 * beneos-asset-watcher.js which is loaded at module init.
 */
import {
  scanSceneSilent,
  scanAllEntities,
  collectBeneosRefs,
  escapeHTML as escapeHtml,
  _basename
} from "./beneos-asset-watcher.js";
import {
  scanForMappings,
  applyMappings,
  findReferenceSources,
  _parseBrokenPath as _parseBrokenPathInternal
} from "./beneos-asset-path-repair.js";
import { stripMarkdownMediaBySrc } from "./beneos-html-media.mjs";

const MODULE_ID = "beneos-module";
const FLAG_DISMISSED = "dismissedMissingAssets";
const BENEOS_DISCORD_URL = "https://discord.gg/R2yBH557Wk";
const DEFAULT_ITEM_ICON = "icons/svg/item-bag.svg";
const DEFAULT_TOKEN_ICON = "icons/svg/mystery-man.svg";
const DEFAULT_EFFECT_ICON = "icons/svg/aura.svg";
// Core defaults: Note.DEFAULT_ICON and CONFIG.RollTable.resultIcon.
const DEFAULT_NOTE_ICON = "icons/svg/book.svg";
const DEFAULT_RESULT_ICON = "icons/svg/d20-black.svg";
// Core default for a RollTable's own picture: RollTable.DEFAULT_ICON (v13, v14).
const DEFAULT_TABLE_ICON = "icons/svg/d20-grey.svg";
// Fallback for CONST.JOURNAL_ENTRY_PAGE_FORMATS.MARKDOWN (2 in v13 and v14).
const MARKDOWN_FORMAT = 2;
const PROGRESS_BAR_ID = "beneos-repair-progress";

const _l = (key, fallback) => {
  if (game.i18n.has?.(key)) return game.i18n.localize(key);
  return fallback ?? key;
};

const _kindLabel = (kind) =>
  _l(`BENEOS.AssetWatcher.Dialog.Kind.${kind}`, kind);

const _entityTypeLabel = (type) =>
  _l(`BENEOS.AssetWatcher.Dialog.EntityType.${type}`, type);

// A scene field the watcher keyed to a Level: "levels.<levelId>.<path>", or
// the older "firstLevel.<path>" (levelId null). Anything else is a Scene field.
const _parseLevelField = (field) => {
  if (typeof field !== "string") return null;
  const byId = /^levels\.([^.]+)\.(.+)$/.exec(field);
  if (byId) return { levelId: byId[1], path: byId[2] };
  if (field.startsWith("firstLevel.")) return { levelId: null, path: field.slice("firstLevel.".length) };
  return null;
};

// Scene name with the Level appended, for scenes with more than one Level.
// The Level name is user content, so no translation key is involved.
const _withLevelName = (sceneName, levelName) =>
  levelName ? `${sceneName} (${levelName})` : sceneName;

// The core can drop a write without throwing: a preUpdate or preDelete hook
// that returns false, a path outside the schema, an update that changes
// nothing. So success is read off the document after the write, never taken
// from the call returning. The core has applied an accepted update to the
// document before the await resolves.
const _valueAt = (doc, path) =>
  String(path ?? "").split(".").reduce((o, k) => (o == null ? undefined : o[k]), doc);

const _isEmpty = (v) => v === null || v === undefined || v === "";

// deleteEmbeddedDocuments resolves to the deleted documents, Document#delete
// to the deleted document. A vetoed delete resolves to none of them.
const _wasDeleted = (result, id) =>
  Array.isArray(result) ? result.some(d => (d?.id ?? d?._id) === id) : Boolean(result);

// The write did not land: say so and keep the row, the file is still in use.
const _notApplied = (fileName) => {
  ui.notifications?.warn(game.i18n.format("BENEOS.AssetWatcher.Repair.ActionNotApplied", { fileName }));
  return false;
};

const _scopeLabel = (scope) =>
  scope === "scene"
    ? _l("BENEOS.AssetWatcher.Repair.ScopeValueScene", "this scene")
    : _l("BENEOS.AssetWatcher.Repair.ScopeValueWorld", "entire world");

// HTML snippet for the progress bar; the caller is responsible for
// re-rendering current/total via `_updateProgress`. Three outputs:
// a label, a <progress> bar, a small status line, and an optional
// long-running-hint paragraph (hidden until _showProgressHint flips it).
const PROGRESS_HINT_ID = `${PROGRESS_BAR_ID}-hint`;
const _renderProgressBar = (label) => `
  <p class="beneos-rd-progress-label">${escapeHtml(label)}</p>
  <progress id="${PROGRESS_BAR_ID}" max="100" value="0" style="width:100%;height:14px;"></progress>
  <p id="${PROGRESS_BAR_ID}-text" class="beneos-rd-progress-text" style="margin:4px 0 0;font-size:0.9em;color:var(--bc-text-muted);">…</p>
  <p id="${PROGRESS_HINT_ID}" class="beneos-rd-progress-hint" style="display:none;margin:6px 0 0;font-size:12px;color:var(--bc-text-muted);font-style:italic;"></p>
`;

const _updateProgress = (current, total, statusText) => {
  try {
    const bar = document.getElementById(PROGRESS_BAR_ID);
    const txt = document.getElementById(`${PROGRESS_BAR_ID}-text`);
    if (bar && total > 0) {
      bar.max = total;
      bar.value = current;
    }
    if (txt) txt.textContent = statusText;
  } catch (e) {}
};

const _showProgressHint = (hintText) => {
  try {
    const el = document.getElementById(PROGRESS_HINT_ID);
    if (!el) return;
    el.textContent = hintText;
    el.style.display = "block";
  } catch (e) {}
};

export class BeneosRepairDialog {
  static async open({
    scene = null,
    missingPaths = [],
    missingRefs = [],
    initialScope = "ask"
  } = {}) {
    if (!game.user?.isGM) {
      ui.notifications?.warn(_l("BENEOS.AssetWatcher.Repair.NotGM"));
      return;
    }
    if (initialScope === "scene" || initialScope === "world") {
      return this._runScan({ scene, missingPaths, missingRefs, scope: initialScope });
    }
    return this._renderScopePicker({ scene, missingPaths, missingRefs });
  }

  /* ------------------------------------------------------------ */
  /*  Phase A — Scope picker                                       */
  /* ------------------------------------------------------------ */
  static _renderScopePicker({ scene, missingPaths, missingRefs }) {
    const hasScene = !!scene;
    const sceneCount = missingPaths.length;
    const sceneLabel = game.i18n.format("BENEOS.AssetWatcher.Repair.ScopeThisScene", {
      count: sceneCount
    });
    const worldLabel = _l("BENEOS.AssetWatcher.Repair.ScopeEntireWorld");
    const intro = _l("BENEOS.AssetWatcher.Repair.ScopeIntro");

    const sceneRow = hasScene
      ? `<label class="beneos-aw-report-row">
           <input type="radio" name="beneos-repair-scope" value="scene" checked>
           <span>${escapeHtml(sceneLabel)}</span>
         </label>`
      : "";
    const worldRow = `<label class="beneos-aw-report-row">
        <input type="radio" name="beneos-repair-scope" value="world" ${hasScene ? "" : "checked"}>
        <span>${escapeHtml(worldLabel)}</span>
      </label>`;

    // DER KNOPF FUER DIE KOMPENDIEN, und er steht AUS.
    //
    // Gemessen am 06.11.2026 am Teststand 30003 mit 239 Kreaturen und 233
    // Journalen: die vier Beneos-Kompendien zu laden kostet 79,6 Sekunden. Die
    // Lage, in der es sich lohnt, ist selten: in der Welt darf GAR NICHTS
    // kaputt sein und gleichzeitig eine Kompendiumdatei fehlen. Steht in der
    // Welt auch nur eine kaputte Stelle, laeuft das Fenster durch, und der
    // Nachtrag in Phase D findet die Kompendiumstelle ohnehin, weil er die
    // gesuchten Pfade dann schon kennt.
    //
    // Betreiberentscheid 07.11.2026, `OP-PRJ-194`: eigener Knopf, Vorgabe aus.
    // Damit zahlt nur, wer ihn drueckt.
    const packRow = `<label class="beneos-aw-report-row">
        <input type="checkbox" name="beneos-repair-packs">
        <span>${escapeHtml(_l("BENEOS.AssetWatcher.Repair.ScopePacks"))}</span>
      </label>
      <p class="notes">${escapeHtml(_l("BENEOS.AssetWatcher.Repair.ScopePacksHint"))}</p>`;

    const content = `
      <p>${escapeHtml(intro)}</p>
      <p><strong>${escapeHtml(_l("BENEOS.AssetWatcher.Repair.ScopeChoose"))}</strong></p>
      ${sceneRow}
      ${worldRow}
      ${packRow}
    `;

    const dlg = new Dialog({
      title: _l("BENEOS.AssetWatcher.Repair.ScopeDialogTitle"),
      content,
      buttons: {
        scan: {
          icon: '<i class="fas fa-search"></i>',
          label: _l("BENEOS.AssetWatcher.Repair.ButtonScan"),
          callback: (html) => {
            const root = html?.jquery ? html[0] : html;
            const picked = root?.querySelector?.('input[name="beneos-repair-scope"]:checked');
            const scope = picked?.value ?? (hasScene ? "scene" : "world");
            // Der Haken wirkt nur im Weltumfang. Bei einer einzelnen Szene gibt
            // es keine Kompendiumfrage, und ihn dort wirken zu lassen hiesse,
            // achtzig Sekunden fuer eine Suche zu zahlen, die eine Szene meint.
            const packs = scope === "world"
              && Boolean(root?.querySelector?.('input[name="beneos-repair-packs"]')?.checked);
            this._runScan({ scene, missingPaths, missingRefs, scope, packs });
          }
        },
        cancel: {
          icon: '<i class="fas fa-times"></i>',
          label: _l("BENEOS.AssetWatcher.Repair.ButtonCancel")
        }
      },
      default: "scan"
    }, { classes: ["beneos-asset-watcher-dialog"] });
    dlg.render(true);
  }

  /* ------------------------------------------------------------ */
  /*  Phase B — Scan with progress                                */
  /* ------------------------------------------------------------ */
  static async _runScan({ scene, missingPaths, missingRefs, scope, packs = false }) {
    if (scope === "scene" && !scene) {
      ui.notifications?.warn(_l("BENEOS.AssetWatcher.Repair.MenuNoScene"));
      return;
    }

    const scanning = new Dialog({
      title: _l("BENEOS.AssetWatcher.Repair.ScopeDialogTitle"),
      content: _renderProgressBar(_l("BENEOS.AssetWatcher.Repair.Scanning")),
      buttons: {}
    }, { classes: ["beneos-asset-watcher-dialog"] });
    scanning.render(true);

    // Wait one frame so the progress DOM exists before we start updating it.
    await new Promise(r => setTimeout(r, 50));

    let allMissing = Array.isArray(missingPaths) ? [...missingPaths] : [];
    let allMissingRefs = Array.isArray(missingRefs) ? [...missingRefs] : [];

    try {
      if (scope === "scene") {
        _updateProgress(0, 1, scene.name);
        const r = await scanSceneSilent(scene);
        // Always overwrite with fresh scan results — the cached missingRefs
        // from the watcher dialog may be stale by now (especially after the
        // user clicked Repair and then cancelled mid-flow once before).
        allMissing = r.missing ?? [];
        allMissingRefs = r.missingRefs ?? [];
        _updateProgress(1, 1, scene.name);
      } else if (scope === "world") {
        if (packs) _showProgressHint(_l("BENEOS.AssetWatcher.Repair.ScopePacksHint"));
        const summary = await scanAllEntities((p) => {
          _updateProgress(p.current, p.total, p.label);
        }, { kompendien: packs });
        allMissing = summary?.missing ?? [];
        allMissingRefs = summary?.missingRefs ?? [];
      }
    } catch (e) {
      console.warn("Beneos Asset Repair | scan failed:", e);
    }

    if (!allMissing.length) {
      try { scanning.close(); } catch (e) {}
      ui.notifications?.info(_l("BENEOS.AssetWatcher.Repair.NothingToRepair"));
      return;
    }

    // Mapping resolution — also show progress for big multi-pack worlds.
    // Has three phases internally: tier1 (sibling probe), index (recursive
    // moulinette walk if tier1 leaves any group unresolved), tier2 (basename
    // lookup for those leftover groups). Distinct labels keep the user
    // oriented for the long index step.
    let result;
    try {
      _updateProgress(0, 1, _l("BENEOS.AssetWatcher.Repair.MappingProgress"));
      let hintShown = false;
      result = await scanForMappings(allMissing, (p) => {
        if (p.phase === "index") {
          if (!hintShown) {
            _showProgressHint(_l("BENEOS.AssetWatcher.Repair.DeepScanningHint"));
            hintShown = true;
          }
          _updateProgress(
            p.dirsScanned,
            p.dirsScanned + p.queueLength,
            game.i18n.format("BENEOS.AssetWatcher.Repair.DeepScanning", {
              dirs: p.dirsScanned,
              dir: p.currentDir || "/"
            })
          );
        } else if (p.phase === "tier2") {
          _updateProgress(p.current, p.total, `${_l("BENEOS.AssetWatcher.Repair.ScanTier2Reason")}: ${p.currentPrefix}`);
        } else {
          _updateProgress(p.current, p.total, p.currentPrefix);
        }
      });
    } catch (e) {
      console.error("Beneos Asset Repair | scanForMappings failed:", e);
      result = {
        mappings: [],
        directReplacements: [],
        unresolved: [],
        stats: { groupsProbed: 0, mappingsFound: 0, directReplacementsFound: 0, unresolvedCount: 0, totalPaths: allMissing.length }
      };
    }

    try { scanning.close(); } catch (e) {}
    this._renderPreview({
      scene,
      scope,
      allMissing,
      missingRefs: allMissingRefs,
      ...result
    });
  }

  /* ------------------------------------------------------------ */
  /*  Phase C — Preview                                           */
  /* ------------------------------------------------------------ */
  static _renderPreview({ scene, scope, allMissing, missingRefs, mappings, directReplacements = [], unresolved, stats }) {
    const totalFixCount = (mappings.length ? mappings.reduce((s, m) => s + (m.count ?? 0), 0) : 0) + directReplacements.length;
    const intro = totalFixCount
      ? game.i18n.format("BENEOS.AssetWatcher.Repair.PreviewIntro", { count: mappings.length + directReplacements.length })
      : _l("BENEOS.AssetWatcher.Repair.PreviewNoMappings");

    const mappingItems = mappings.map(m => `
      <li>
        <code>${escapeHtml(m.brokenPrefix)}</code>
        <span class="beneos-rd-arrow"> → </span>
        <code>${escapeHtml(m.actualPrefix)}</code>
        <br><small>${escapeHtml(game.i18n.format("BENEOS.AssetWatcher.Repair.PreviewMappingLine", {
          count: m.count,
          pct: Math.round((m.confidence ?? 0) * 100)
        }))}${m.tier === 2 ? ` · <em>${escapeHtml(_l("BENEOS.AssetWatcher.Repair.ScanTier2Reason"))}</em>` : ""}</small>
      </li>
    `).join("");

    const directBlock = directReplacements.length ? `
      <details>
        <summary>${escapeHtml(game.i18n.format("BENEOS.AssetWatcher.Repair.PreviewDirectReplacements", { count: directReplacements.length }))}</summary>
        <ul class="beneos-aw-pathlist">
          ${directReplacements.map(d => {
            const fileName = (d.brokenPath ?? "").split("/").pop();
            const actualDir = (d.actualPath ?? "").split("/").slice(0, -1).join("/") + "/";
            return `<li title="${escapeHtml(d.brokenPath)}\n→\n${escapeHtml(d.actualPath)}"><code>${escapeHtml(fileName)}</code> → <code>${escapeHtml(actualDir)}</code></li>`;
          }).join("")}
        </ul>
      </details>
    ` : "";

    const _unresolvedReasonLabel = (reason) =>
      _l(`BENEOS.AssetWatcher.Repair.UnresolvedReason.${reason}`, reason);

    const unresolvedBlock = unresolved.length ? `
      <details>
        <summary>${escapeHtml(game.i18n.format("BENEOS.AssetWatcher.Repair.PreviewUnresolvedSummary", { count: unresolved.length }))}</summary>
        <ul class="beneos-aw-pathlist">
          ${unresolved.map(u => `<li><code>${escapeHtml(u.brokenPrefix)}</code>: ${escapeHtml(_unresolvedReasonLabel(u.reason))} (${u.count})</li>`).join("")}
        </ul>
      </details>
    ` : "";

    const scopeLine = `<p><strong>${escapeHtml(_l("BENEOS.AssetWatcher.Repair.ScopeLabel"))}:</strong> ${escapeHtml(_scopeLabel(scope))}</p>`;

    const content = `
      <p>${escapeHtml(intro)}</p>
      ${mappings.length ? `<ul class="beneos-aw-pathlist">${mappingItems}</ul>` : ""}
      ${directBlock}
      ${unresolvedBlock}
      ${scopeLine}
    `;

    const report = this._buildReport({ scope, mappings, directReplacements, unresolved, stats });

    const buttons = {};
    const hasFixes = mappings.length > 0 || directReplacements.length > 0;
    if (hasFixes) {
      buttons.apply = {
        icon: '<i class="fas fa-wrench"></i>',
        label: _l("BENEOS.AssetWatcher.Repair.ButtonApply"),
        callback: () => this._runApply({ scene, scope, mappings, directReplacements, allMissing, missingRefs, unresolved, stats })
      };
    }
    buttons.copy = {
      icon: '<i class="fas fa-copy"></i>',
      label: _l("BENEOS.AssetWatcher.Repair.ButtonCopyReport"),
      callback: async () => {
        try {
          await navigator.clipboard.writeText(report);
          ui.notifications?.info(_l("BENEOS.AssetWatcher.Repair.ReportCopied"));
        } catch (e) {
          console.warn("Beneos Asset Repair | clipboard copy failed:", e);
        }
      }
    };
    buttons.cancel = {
      icon: '<i class="fas fa-times"></i>',
      label: _l("BENEOS.AssetWatcher.Repair.ButtonCancel")
    };

    const dlg = new Dialog({
      title: _l("BENEOS.AssetWatcher.Repair.PreviewTitle"),
      content,
      buttons,
      default: hasFixes ? "apply" : "cancel"
    }, { classes: ["beneos-asset-watcher-dialog"] });
    dlg.render(true);
  }

  static _buildReport({ scope, mappings, directReplacements = [], unresolved, stats }) {
    const lines = [
      "Beneos repair report",
      `Scope: ${scope}`,
      `Groups probed: ${stats?.groupsProbed ?? 0}`,
      `Mappings: ${mappings.length}, direct replacements: ${directReplacements.length}, unresolved: ${unresolved.length}, total paths: ${stats?.totalPaths ?? 0}`,
      `Tier-2 index scanned ${stats?.tier2IndexDirs ?? 0} folder(s)`,
      "",
      "Resolved mappings:"
    ];
    for (const m of mappings) {
      const tier = m.tier === 2 ? " [tier-2/deep]" : "";
      lines.push(`  ${m.brokenPrefix} -> ${m.actualPrefix}  [${m.count} refs, conf ${Math.round((m.confidence ?? 0) * 100)}%${tier}]`);
    }
    if (directReplacements.length) {
      lines.push("", "Direct replacements (deep search):");
      for (const d of directReplacements) {
        lines.push(`  ${d.brokenPath} -> ${d.actualPath}`);
      }
    }
    if (unresolved.length) {
      lines.push("", "Unresolved:");
      for (const u of unresolved) {
        lines.push(`  ${u.brokenPrefix}  [${u.count} refs, reason: ${u.reason}${u.confidence != null ? `, conf ${Math.round(u.confidence * 100)}%` : ""}]`);
      }
    }
    return lines.join("\n");
  }

  /* ------------------------------------------------------------ */
  /*  Phase D — Apply with progress                               */
  /* ------------------------------------------------------------ */
  static async _runApply({ scene, scope, mappings, directReplacements = [], allMissing, missingRefs, unresolved, stats }) {
    const progress = new Dialog({
      title: _l("BENEOS.AssetWatcher.Repair.PreviewTitle"),
      content: _renderProgressBar(_l("BENEOS.AssetWatcher.Repair.ResultTitle")),
      buttons: {}
    }, { classes: ["beneos-asset-watcher-dialog"] });
    progress.render(true);
    await new Promise(r => setTimeout(r, 50));

    const progressCb = (info) => {
      _updateProgress(info.current, info.total, info.docName);
    };

    let result;
    try {
      result = await applyMappings({ mappings, directReplacements }, scope, scope === "scene" ? scene : null, progressCb);
      // Telemetry: broken asset paths existed and the module repaired them
      // (feeds the delivery-error rate; throttled per reason).
      try { game.beneos?.analytics?.trackSelfRepair?.(null, "missing_file"); } catch (_) {}
    } catch (e) {
      console.error("Beneos Asset Repair | applyMappings failed:", e);
      try { progress.close(); } catch (er) {}
      ui.notifications?.error(String(e));
      return;
    }

    const { stillMissingPaths, stillMissingRefs } = await this._nachApplyScan(scope, scene);

    try { progress.close(); } catch (e) {}

    ui.notifications?.info(game.i18n.format("BENEOS.AssetWatcher.Repair.AppliedToast", { count: result.updated }));
    this._renderResult({
      scene,
      scope,
      result,
      stillMissingPaths,
      stillMissingRefs,
      mappings,
      directReplacements,
      unresolved,
      stats
    });
  }

  /* ------------------------------------------------------------ */
  /*  Phase E — Result + still-missing actions                    */
  /* ------------------------------------------------------------ */
  static _renderResult({ scene, scope, result, stillMissingPaths, stillMissingRefs, mappings, directReplacements = [], unresolved, stats }) {
    const docs = Object.keys(result.perDocCounts ?? {}).length;
    const updatedLine = escapeHtml(game.i18n.format("BENEOS.AssetWatcher.Repair.ResultUpdated", {
      count: result.updated,
      docs
    }));
    const errLine = result.errors.length
      ? `<li>${escapeHtml(game.i18n.format("BENEOS.AssetWatcher.Repair.ResultErrors", { count: result.errors.length }))}</li>`
      : "";

    const stillMissingCount = stillMissingRefs.length || stillMissingPaths.length;
    const missingLine = stillMissingCount > 0
      ? escapeHtml(game.i18n.format("BENEOS.AssetWatcher.Repair.ResultStillMissing", { count: stillMissingCount }))
      : escapeHtml(_l("BENEOS.AssetWatcher.Repair.ResultAllFixed"));

    const errorsPanel = result.errors.length ? `
      <details>
        <summary>${escapeHtml(_l("BENEOS.AssetWatcher.Repair.ResultShowErrors"))}</summary>
        <pre>${escapeHtml(result.errors.map(e => `${e.entity}: ${e.error}`).join("\n"))}</pre>
      </details>
    ` : "";

    const forgeBlock = (typeof ForgeVTT !== "undefined" && ForgeVTT?.usingTheForge)
      ? `<p class="beneos-rd-forge-hint" style="background:var(--bc-card);padding:8px;border-radius:var(--bc-edge);">⚠ ${escapeHtml(_l("BENEOS.AssetWatcher.Repair.ForgeHint"))}</p>`
      : "";

    const stillMissingBlock = stillMissingCount > 0
      ? this._renderStillMissingBlock(stillMissingRefs.length ? stillMissingRefs : stillMissingPaths)
      : "";

    const educationBlock = stillMissingCount > 0
      ? `
        <details open class="beneos-rd-education">
          <summary><strong>${escapeHtml(_l("BENEOS.AssetWatcher.Repair.StillMissingEducationHeader"))}</strong></summary>
          <p>${escapeHtml(_l("BENEOS.AssetWatcher.Repair.StillMissingEducation"))}</p>
          <p>${escapeHtml(_l("BENEOS.AssetWatcher.Repair.StillMissingDiscord"))}</p>
        </details>`
      : "";

    const content = `
      <ul>
        <li>${updatedLine}</li>
        ${errLine}
        <li>${missingLine}</li>
      </ul>
      ${errorsPanel}
      ${forgeBlock}
      ${educationBlock}
      ${stillMissingBlock}
    `;

    const buttons = {};
    if (scope === "scene" && scene && canvas?.scene?.id === scene.id) {
      buttons.reload = {
        icon: '<i class="fas fa-rotate-right"></i>',
        label: _l("BENEOS.AssetWatcher.Repair.ButtonReloadScene"),
        callback: () => { try { canvas.draw(); } catch (e) {} }
      };
    }
    if (stillMissingCount > 0) {
      buttons.discord = {
        icon: '<i class="fab fa-discord"></i>',
        label: _l("BENEOS.AssetWatcher.Repair.ButtonDiscord"),
        callback: () => {
          try { window.open(BENEOS_DISCORD_URL, "_blank", "noopener,noreferrer"); }
          catch (e) {}
        }
      };
      buttons.report = {
        icon: '<i class="fas fa-file-export"></i>',
        label: _l("BENEOS.AssetWatcher.Repair.ButtonTroubleshootingReport"),
        callback: async () => {
          try {
            const report = this._buildTroubleshootingReport({
              scope, mappings, directReplacements, unresolved, stats, result,
              stillMissingRefs: stillMissingRefs.length ? stillMissingRefs : stillMissingPaths.map(p => ({ path: p }))
            });
            await navigator.clipboard.writeText(report);
            ui.notifications?.info(_l("BENEOS.AssetWatcher.Repair.TroubleshootingReportCopied"));
          } catch (e) {
            console.warn("Beneos Asset Repair | clipboard copy failed:", e);
          }
        }
      };
    }
    buttons.close = {
      icon: '<i class="fas fa-times"></i>',
      label: _l("BENEOS.AssetWatcher.Repair.ButtonClose")
    };

    const dlg = new Dialog({
      title: _l("BENEOS.AssetWatcher.Repair.ResultTitle"),
      content,
      buttons,
      default: buttons.reload ? "reload" : "close",
      render: (html) => {
        const root = html?.jquery ? html[0] : html;
        this._wireActionHandlers(root, dlg, { scene, scope });
      }
    }, { classes: ["beneos-asset-watcher-dialog"] });

    dlg.render(true);
  }

  /**
   * Nach dem Anwenden noch einmal suchen, was fehlt.
   *
   * Post-apply verification. Use the same broad scan as Phase B so we catch
   * leftover refs in Actors/Journals/etc., not just Scenes.
   *
   * Der Kompendiumnachtrag gehoert hierher und nicht in `_runApply`: er
   * beantwortet dieselbe Frage, naemlich was nach dem Lauf noch fehlt, nur
   * fuer die Dokumente, die nicht in der Welt stehen.
   */
  static async _nachApplyScan(scope, scene) {
    let stillMissingPaths = [];
    let stillMissingRefs = [];
    try {
      if (scope === "scene" && scene) {
        const r = await scanSceneSilent(scene);
        stillMissingPaths = r.missing ?? [];
        stillMissingRefs = r.missingRefs ?? [];
      } else if (scope === "world") {
        const summary = await scanAllEntities();
        stillMissingPaths = summary?.missing ?? [];
        stillMissingRefs = summary?.missingRefs ?? [];
      }
    } catch (e) {
      console.warn("Beneos Asset Repair | post-apply scan failed:", e);
    }
    stillMissingRefs = await this._kompendiumStellenNachtragen(stillMissingRefs, stillMissingPaths);
    return { stillMissingPaths, stillMissingRefs };
  }

  /**
   * Die Stellen in den Beneos-Kompendien nachtragen.
   *
   * DIE KOMPENDIEN SIND KEINE WELTSAMMLUNG, und `scanAllEntities` liest nur
   * Weltsammlungen. Eine installierte Beneos-Kreatur steht aber im Kompendium
   * `world.beneos_module_actors` und nicht in der Welt. Ohne diesen
   * Nachschlag meldet das Fenster fuer sie "nichts zu reparieren", obwohl die
   * Datei fehlt. Gemeldet und gemessen als `OP-PRJ-192`.
   *
   * ER KOSTET NUR DORT, WO ER NOETIG IST. `findReferenceSources` oeffnet kein
   * Kompendium, wenn unter den fehlenden Pfaden keiner im Installordner der
   * Kreaturen, Gegenstaende oder Zauber liegt. Am 06.11.2026 am Teststand
   * gemessen: 309 ms bei einer fehlenden Kartendatei, 79,6 s bei einer
   * fehlenden Kreaturendatei, bei 239 Kreaturen und 233 Journalen. Achtzig
   * Sekunden sind viel, deshalb steht die Fortschrittszeile davor und nicht
   * danach.
   *
   * EIN FEHLSCHLAG DARF DEN LAUF NICHT NEHMEN. Die Liste kommt dann
   * unveraendert zurueck; der Kunde sieht das Ergebnis des Reparaturlaufs und
   * nur den Kompendiumhinweis nicht.
   */
  static async _kompendiumStellenNachtragen(refs, pfade) {
    if (!pfade?.length) return refs;
    try {
      _updateProgress(0, 1, _l("BENEOS.AssetWatcher.Repair.SearchingCompendiums"));
      return this._kompendiumStellenEinmischen(refs, pfade, await findReferenceSources(pfade));
    } catch (e) {
      console.warn("Beneos Asset Repair | Kompendiumstellen nicht gelesen:", e);
      return refs;
    }
  }

  /**
   * Die Kompendiumstellen in die Liste der fehlenden Stellen einmischen.
   *
   * Eigene Methode, damit sie sich pruefen laesst, ohne einen Reparaturlauf
   * zu fahren. Am 06.11.2026 an sechs Lagen in der Welt geprueft.
   *
   * WIRD NICHTS GEFUNDEN, AENDERT SICH NICHTS. Die Liste kommt unveraendert
   * zurueck, auch die nackten Pfade bleiben weg. Das haelt die Aenderung auf
   * den einen Fall begrenzt, um den es geht.
   *
   * JEDER FEHLENDE PFAD MUSS WEITER ANGEZEIGT WERDEN. `_renderResult` nimmt
   * die Referenzliste, sobald sie nicht leer ist, und laesst die nackte
   * Pfadliste dann fallen. Ein Pfad, zu dem keine Stelle gefunden wurde,
   * verschwaende aus der Anzeige, sobald irgendeine Kompendiumstelle
   * dazukommt. `_renderStillMissingBlock` nimmt nackte Pfade neben
   * Referenzen an, also werden sie hier nachgetragen.
   *
   * @param {Array} refs die Stellen aus den Weltsammlungen
   * @param {string[]} pfade alle noch fehlenden Pfade
   * @param {Map<string,Array>} quellen Ergebnis von `findReferenceSources`
   * @returns {Array} Stellen und, wo keine steht, der nackte Pfad
   */
  static _kompendiumStellenEinmischen(refs, pfade, quellen) {
    const ausKompendium = [];
    for (const stellen of (quellen?.values?.() ?? [])) {
      for (const stelle of stellen) if (stelle?.ohneAktion) ausKompendium.push(stelle);
    }
    if (!ausKompendium.length) return refs;
    const zusammen = [...refs, ...ausKompendium];
    const mitStelle = new Set(zusammen.map((r) => r.path));
    for (const pfad of (pfade ?? [])) {
      if (!mitStelle.has(pfad)) zusammen.push(pfad);
    }
    return zusammen;
  }

  static _renderStillMissingBlock(refsOrPaths) {
    // Build a path → refs[] map. If the caller passed plain strings (we
    // only have paths, no refs), wrap them in synthetic refs so the
    // renderer can still produce something useful, but without action
    // buttons (no entity context = nothing to delete).
    const byPath = new Map();
    for (const item of refsOrPaths) {
      const ref = (typeof item === "string") ? { path: item, _stub: true } : item;
      const arr = byPath.get(ref.path) ?? [];
      arr.push(ref);
      byPath.set(ref.path, arr);
    }
    const blocks = [];
    for (const [path, refs] of byPath) {
      const fileName = refs[0]?.fileName || _basename(path);
      const sourceRows = refs.map((ref, idx) => this._renderSourceRow(ref, path, idx)).join("");
      blocks.push(`
        <details open class="beneos-rd-missing">
          <summary>
            <code>${escapeHtml(fileName)}</code>
            <button type="button" class="beneos-aw-copy beneos-rd-show-path" data-path="${escapeHtml(path)}" title="${escapeHtml(_l("BENEOS.AssetWatcher.Repair.StillMissingShowPath"))}">
              <i class="fas fa-link"></i>
            </button>
          </summary>
          <div class="beneos-rd-path" style="font-size:12px;font-family:var(--bc-font-data);font-weight:var(--bc-w-data);color:var(--bc-text-muted);padding:0.25em 0 0.5em;word-break:break-all;">${escapeHtml(path)}</div>
          ${sourceRows}
        </details>
      `);
    }
    return `
      <div class="beneos-rd-stillmissing">
        <h3>${escapeHtml(game.i18n.format("BENEOS.AssetWatcher.Repair.StillMissingTitle", { count: refsOrPaths.length }))}</h3>
        ${blocks.join("")}
      </div>`;
  }

  /**
   * Eine Stelle in einem Kompendium: Zeile ohne Knoepfe.
   *
   * EINE STELLE IN EINEM KOMPENDIUM BEKOMMT KEINE KNOEPFE. Die drei Aktionen
   * loesen ihr Dokument ueber `game.actors?.get(...)` und Geschwister auf
   * (`_entityFor()`, `_actionResetIcon()`). Fuer eine Kompendiumkennung
   * liefert das still nichts: der Kunde druecke, nichts geschehe, und keine
   * Meldung erklaere es. Eine Zeile ohne Knopf sagt wenigstens, WO die Stelle
   * steht, und nennt den einen Weg, der traegt.
   *
   * Woher die Stelle kommt: `findReferenceSources()` in
   * `beneos-asset-path-repair.js` liest seit `OP-PRJ-192` auch die
   * Beneos-Kompendien, weil eine installierte Kreatur dort steht und nicht in
   * der Welt.
   */
  static _renderKompendiumRow(ref, idx) {
    const stelle = game.i18n.format("BENEOS.AssetWatcher.Repair.SourceInCompendium", {
      type: _entityTypeLabel(ref.entityType),
      name: ref.entityName || "-",
      pack: ref.kompendium ?? ""
    });
    return `
      <div class="beneos-rd-source beneos-rd-source-stub" data-source-idx="${idx}">
        <div class="beneos-rd-source-line">${escapeHtml(stelle)} - <span class="beneos-rd-kind">${escapeHtml(_kindLabel(ref.kind))}</span></div>
        <div class="beneos-rd-source-line"><em>${escapeHtml(_l("BENEOS.AssetWatcher.Repair.CompendiumHint"))}</em></div>
      </div>`;
  }

  static _renderSourceRow(ref, path, idx) {
    if (ref._stub || !ref.entityType) {
      return `
        <div class="beneos-rd-source beneos-rd-source-stub">
          <em>${escapeHtml(_l("BENEOS.AssetWatcher.Repair.NothingToRepair"))}</em>
        </div>`;
    }
    if (ref.ohneAktion) return this._renderKompendiumRow(ref, idx);
    const ownerLine = ref.ownerName
      ? game.i18n.format("BENEOS.AssetWatcher.Repair.SourceLineWithChild", {
          type: _entityTypeLabel(ref.ownerType),
          name: ref.ownerName,
          childType: _entityTypeLabel(ref.entityType),
          childName: ref.entityName || "-"
        })
      : game.i18n.format("BENEOS.AssetWatcher.Repair.SourceLine", {
          type: _entityTypeLabel(ref.entityType),
          name: _withLevelName(ref.entityName || "-", ref.levelName)
        });
    const kindLine = _kindLabel(ref.kind);

    const actionData = {
      path,
      kind: ref.kind,
      entityType: ref.entityType,
      entityId: ref.entityId ?? "",
      entityName: ref.entityName ?? "",
      field: ref.field ?? "",
      fileName: ref.fileName ?? "",
      ownerType: ref.ownerType ?? "",
      ownerId: ref.ownerId ?? "",
      ownerName: ref.ownerName ?? "",
      rootType: ref.rootType ?? "",
      rootId: ref.rootId ?? "",
      rootName: ref.rootName ?? "",
      levelName: ref.levelName ?? ""
    };
    // HTML data-* attributes are lowercased by the parser; the dataset
    // API maps dash-case to camelCase. Without this conversion,
    // `data-entityType="..."` lands as `data-entitytype` in the DOM and
    // `btn.dataset.entityType` returns undefined — which is what broke
    // every action handler ("entity not found: undefined:undefined").
    const _toDashCase = (s) => s.replace(/([A-Z])/g, "-$1").toLowerCase();
    const ds = Object.entries(actionData)
      .map(([k, v]) => `data-${_toDashCase(k)}="${escapeHtml(String(v))}"`)
      .join(" ");

    const actions = this._actionsForRef(ref);
    const buttons = actions.map(a => `
      <button type="button" class="beneos-rd-action" data-action="${a.id}" ${ds}>
        <i class="fas ${a.icon}"></i> ${escapeHtml(a.label)}
      </button>
    `).join("");

    return `
      <div class="beneos-rd-source" data-source-idx="${idx}">
        <div class="beneos-rd-source-line">${escapeHtml(ownerLine)} - <span class="beneos-rd-kind">${escapeHtml(kindLine)}</span></div>
        <div class="beneos-rd-source-actions">${buttons}</div>
      </div>`;
  }

  // For each ref kind, pick the three appropriate actions. The middle
  // action removes only the reference: Tiles and sounds are the file itself
  // and get deleted, Scene and page fields get cleared, a file inside page
  // text is cut out of the text, and documents that stay useful without
  // their picture (items, effects, tokens, map notes, roll tables and their
  // results) get a default icon.
  static _actionsForRef(ref) {
    const delIgnore = () => [
      { id: "delete-entity", icon: "fa-trash-alt", label: this._deleteEntityLabel(ref) },
      { id: "remove-asset",  icon: "fa-eraser",   label: _l("BENEOS.AssetWatcher.Repair.Action.RemoveAsset") },
      { id: "ignore",        icon: "fa-eye-slash", label: _l("BENEOS.AssetWatcher.Repair.Action.Ignore") }
    ];
    const itemEffect = () => [
      { id: "delete-entity", icon: "fa-trash-alt", label: _l("BENEOS.AssetWatcher.Repair.Action.DeleteActor") },
      { id: "reset-icon",    icon: "fa-undo",      label: _l("BENEOS.AssetWatcher.Repair.Action.ResetIcon") },
      { id: "ignore",        icon: "fa-eye-slash", label: _l("BENEOS.AssetWatcher.Repair.Action.Ignore") }
    ];
    const delResetIgnore = () => [
      { id: "delete-entity", icon: "fa-trash-alt", label: this._deleteEntityLabel(ref) },
      { id: "reset-icon",    icon: "fa-undo",      label: _l("BENEOS.AssetWatcher.Repair.Action.ResetIcon") },
      { id: "ignore",        icon: "fa-eye-slash", label: _l("BENEOS.AssetWatcher.Repair.Action.Ignore") }
    ];
    switch (ref.kind) {
      case "item-img":
      case "effect-icon":
      case "item-effect-icon":
        return itemEffect();
      case "token":
      case "note-texture":
      case "note-icon":
      case "table-result":
      case "table-img":
        return delResetIgnore();
      default:
        return delIgnore();
    }
  }

  static _deleteEntityLabel(ref) {
    const parent = ref.ownerType || ref.entityType;
    switch (parent) {
      case "Scene":        return _l("BENEOS.AssetWatcher.Repair.Action.DeleteScene");
      case "Actor":        return _l("BENEOS.AssetWatcher.Repair.Action.DeleteActor");
      case "JournalEntry": return _l("BENEOS.AssetWatcher.Repair.Action.DeleteJournal");
      case "Playlist":     return _l("BENEOS.AssetWatcher.Repair.Action.DeletePlaylist");
      case "RollTable":    return _l("BENEOS.AssetWatcher.Repair.Action.DeleteTable");
      default:             return _l("BENEOS.AssetWatcher.Repair.Action.DeleteScene");
    }
  }

  /* ------------------------------------------------------------ */
  /*  Action handlers                                             */
  /* ------------------------------------------------------------ */
  static _wireActionHandlers(root, dialog, ctx) {
    if (!root) return;

    // Path-copy buttons inside summaries
    root.querySelectorAll(".beneos-rd-show-path").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const p = btn.dataset.path;
        if (!p) return;
        try {
          await navigator.clipboard.writeText(p);
          const old = btn.innerHTML;
          btn.innerHTML = `<i class="fas fa-check"></i>`;
          setTimeout(() => { btn.innerHTML = old; }, 1200);
        } catch (e) {}
      });
    });

    // Action buttons
    root.querySelectorAll(".beneos-rd-action").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const action = btn.dataset.action;
        const data = { ...btn.dataset };
        const sourceEl = btn.closest(".beneos-rd-source");
        try {
          const handled = await this._handleAction(action, data, ctx);
          if (!handled) return;
          // Live-refresh: remove this source row. If the parent <details>
          // has no remaining rows, remove it too.
          const parentDetails = sourceEl?.closest("details.beneos-rd-missing");
          sourceEl?.remove();
          if (parentDetails && !parentDetails.querySelector(".beneos-rd-source")) {
            parentDetails.remove();
          }
          // If nothing left at all → swap in "All clean now."
          const container = root.querySelector(".beneos-rd-stillmissing");
          if (container && !container.querySelector(".beneos-rd-source")) {
            container.innerHTML = `<p><i class="fas fa-check"></i> ${escapeHtml(_l("BENEOS.AssetWatcher.Repair.AllClean"))}</p>`;
          }
        } catch (e) {
          console.error("Beneos Asset Repair | action failed:", e);
          ui.notifications?.error(game.i18n.format("BENEOS.AssetWatcher.Repair.ActionFailed", { error: String(e) }));
        }
      });
    });
  }

  // Returns true iff the action succeeded (so the caller removes the row).
  static async _handleAction(action, data, ctx) {
    switch (action) {
      case "delete-entity": return await this._actionDeleteEntity(data);
      case "remove-asset":  return await this._actionRemoveAsset(data);
      case "reset-icon":    return await this._actionResetIcon(data);
      case "ignore":        return await this._actionIgnore(data);
      default:              return false;
    }
  }

  static async _confirm(messageKey, vars, icon = "fa-question") {
    // game.i18n.format inserts values raw, and the result is HTML. Every value
    // here is plain text (names, file names, labels), and names come from
    // world content, so all of them are escaped before insertion.
    const safeVars = Object.fromEntries(
      Object.entries(vars ?? {}).map(([k, v]) => [k, escapeHtml(v)])
    );
    return new Promise(resolve => {
      const dlg = new Dialog({
        title: _l("BENEOS.AssetWatcher.Repair.ConfirmTitle"),
        content: `<p><i class="fas ${icon}"></i> ${game.i18n.format(messageKey, safeVars)}</p>`,
        buttons: {
          yes: {
            icon: '<i class="fas fa-check"></i>',
            label: _l("BENEOS.AssetWatcher.Repair.ConfirmYes"),
            callback: () => resolve(true)
          },
          no: {
            icon: '<i class="fas fa-times"></i>',
            label: _l("BENEOS.AssetWatcher.Repair.ConfirmNo"),
            callback: () => resolve(false)
          }
        },
        default: "no",
        close: () => resolve(false)
      }, { classes: ["beneos-asset-watcher-dialog"] });
      dlg.render(true);
    });
  }

  static _ownerOrSelf(data) {
    // For embedded refs (Tile/Token/Item/Effect/etc.), "delete the
    // containing entity" means delete the world document that holds them
    // (Scene or Actor); for top-level refs (Scene.background, Actor.img),
    // delete the entity itself. An item effect has the Item as owner, so the
    // Actor comes from rootId, or for a ref without it from the actor scan.
    if (data.rootId && data.rootType) {
      return { type: data.rootType, id: data.rootId, name: data.rootName };
    }
    if (data.ownerType === "Item") {
      const actor = this._actorHolding(data.ownerId, data.entityId);
      return { type: "Actor", id: actor?.id ?? "", name: actor?.name ?? "" };
    }
    if (data.ownerId && data.ownerType) {
      return { type: data.ownerType, id: data.ownerId, name: data.ownerName };
    }
    return { type: data.entityType, id: data.entityId, name: data.entityName };
  }

  // The one Actor that holds this Item and Effect. Duplicated actors keep the
  // ids of their embedded documents, so more than one match is no answer:
  // acting on a guess could delete or change the wrong actor.
  static _actorHolding(itemId, effectId) {
    const hits = [];
    for (const actor of game.actors ?? []) {
      if (actor.items?.get(itemId)?.effects?.get(effectId)) hits.push(actor);
    }
    return hits.length === 1 ? hits[0] : null;
  }

  static _resolveDoc(type, id) {
    if (!id) return null;
    switch (type) {
      case "Scene":        return game.scenes?.get(id);
      case "Actor":        return game.actors?.get(id);
      case "JournalEntry": return game.journal?.get(id);
      case "Playlist":     return game.playlists?.get(id);
      case "RollTable":    return game.tables?.get(id);
      default:             return null;
    }
  }

  static async _actionDeleteEntity(data) {
    const target = this._ownerOrSelf(data);
    const doc = this._resolveDoc(target.type, target.id);
    if (!doc) {
      ui.notifications?.warn(`Beneos Asset Repair | entity not found: ${target.type}:${target.id}`);
      return false;
    }
    // The language files name two types shorter than Foundry does (MO-151):
    // ConfirmDeleteJournal and ConfirmDeleteTable. Other types use their name.
    const suffix = { JournalEntry: "Journal", RollTable: "Table" }[target.type] ?? target.type;
    const confirmKey = `BENEOS.AssetWatcher.Repair.ConfirmDelete${suffix}`;
    const ok = await this._confirm(confirmKey, { name: target.name }, "fa-trash-alt");
    if (!ok) return false;
    if (!_wasDeleted(await doc.delete(), doc.id)) return _notApplied(data.fileName);
    ui.notifications?.info(game.i18n.format("BENEOS.AssetWatcher.Repair.ActionDoneDelete", { name: target.name }));
    return true;
  }

  // Removes every img, video, audio and source element whose src is exactly
  // `src` from an HTML fragment. The watcher reads the raw attribute, so a
  // path with "&amp;" matches in both its raw and its decoded form. A video or
  // audio element left without any source goes with it. A template element
  // parses inertly: no script runs and no media starts loading.
  static _stripMediaBySrc(html, src) {
    const decode = document.createElement("textarea");
    decode.innerHTML = src;
    const wanted = new Set([src, decode.value]);
    const tpl = document.createElement("template");
    tpl.innerHTML = String(html ?? "");
    let removed = 0;
    for (const el of [...tpl.content.querySelectorAll("img[src], video[src], audio[src], source[src]")]) {
      if (!wanted.has(el.getAttribute("src"))) continue;
      const media = el.tagName === "SOURCE" ? el.parentElement : null;
      el.remove();
      removed++;
      if (media && /^(VIDEO|AUDIO)$/.test(media.tagName)
          && !media.hasAttribute("src") && !media.querySelector("source")) {
        media.remove();
      }
    }
    return { html: tpl.innerHTML, removed };
  }

  // The same for the Markdown source of a page. The shared Markdown reader
  // (MO-080) decides what loads, so this removes exactly what the path repair
  // rewrites: inline and reference images and embedded media tags. The
  // watcher reads the path from the rendered HTML, where "&" is "&amp;".
  static _stripMarkdownBySrc(markdown, src) {
    const r = stripMarkdownMediaBySrc(String(markdown ?? ""), new Set([src, src.replace(/&amp;/g, "&")]));
    return { markdown: r.markdown, removed: r.removed };
  }

  static async _actionRemoveAsset(data) {
    // Tokens, map notes, roll tables and table results stay useful without
    // their picture, so they get a default icon; a dialog rendered before that
    // change still sends "remove-asset" for them. Tiles and ambient sounds are the file
    // itself, so the embedded document goes. Scene-level fields are cleared.
    // On a journal page only the file goes, never the page.
    if (["Token", "Note", "RollTable", "TableResult"].includes(data.entityType)) {
      return this._actionResetIcon(data);
    }
    const sceneId = data.ownerType === "Scene" ? data.ownerId : (data.entityType === "Scene" ? data.entityId : null);
    if (data.entityType === "Tile" || data.entityType === "AmbientSound") {
      const scene = game.scenes?.get(sceneId);
      if (!scene) {
        ui.notifications?.warn(`Beneos Asset Repair | scene not found: ${sceneId}`);
        return false;
      }
      const ok = await this._confirm("BENEOS.AssetWatcher.Repair.ConfirmRemoveAsset", {
        kind: _kindLabel(data.kind),
        fileName: data.fileName,
        parentName: data.ownerName || scene.name,
        parentType: _entityTypeLabel(data.ownerType || "Scene")
      }, "fa-eraser");
      if (!ok) return false;
      if (!_wasDeleted(await scene.deleteEmbeddedDocuments(data.entityType, [data.entityId]), data.entityId)) {
        return _notApplied(data.fileName);
      }
      ui.notifications?.info(game.i18n.format("BENEOS.AssetWatcher.Repair.ActionDoneRemove", { fileName: data.fileName }));
      return true;
    }
    if (data.entityType === "Scene") {
      const scene = game.scenes?.get(data.entityId);
      if (!scene) return false;
      // On V14 the watcher stores "levels.<levelId>.<path>"; older dialogs
      // stored "firstLevel.<path>". Both name a Level field, not a Scene
      // field, so they are cleared on that Level (its file path fields are
      // nullable). A Level that no longer exists clears nothing.
      const levelField = _parseLevelField(data.field);
      const level = levelField && (levelField.levelId
        ? scene.levels?.get(levelField.levelId)
        : scene.firstLevel);
      if (levelField && !level) {
        ui.notifications?.warn(`Beneos Asset Repair | scene level not found: ${scene.name}`);
        return false;
      }
      const ok = await this._confirm("BENEOS.AssetWatcher.Repair.ConfirmClearField", {
        kind: _kindLabel(data.kind),
        parentName: _withLevelName(scene.name, data.levelName),
        parentType: _entityTypeLabel("Scene")
      }, "fa-eraser");
      if (!ok) return false;
      if (levelField) {
        await level.update({ [levelField.path]: null });
        if (!_isEmpty(_valueAt(level, levelField.path))) return _notApplied(data.fileName);
      } else {
        await scene.update({ [data.field]: "" });
        if (!_isEmpty(_valueAt(scene, data.field))) return _notApplied(data.fileName);
      }
      ui.notifications?.info(game.i18n.format("BENEOS.AssetWatcher.Repair.ActionDoneRemove", { fileName: data.fileName }));
      return true;
    }
    if (data.entityType === "JournalEntryPage") {
      const journal = game.journal?.get(data.ownerId);
      const page = journal?.pages?.get(data.entityId);
      if (!page) {
        ui.notifications?.warn(`Beneos Asset Repair | journal page not found: ${data.ownerId}.${data.entityId}`);
        return false;
      }
      // A file in the page text is cut out of the text; an image page keeps
      // its caption and loses only its src (a nullable field). Both are
      // checked again after the prompt: the page may have changed meanwhile.
      const inText = data.field === "text.content";
      const strip = () => this._stripMediaBySrc(page.text?.content, data.path);
      const stillThere = () => (inText ? strip().removed > 0 : page.src === data.path);
      if (!stillThere()) return _notApplied(data.fileName);
      const ok = await this._confirm("BENEOS.AssetWatcher.Repair.ConfirmRemoveFromPage", {
        fileName: data.fileName,
        pageName: data.entityName || page.name,
        parentName: data.ownerName || journal.name
      }, "fa-eraser");
      if (!ok) return false;
      if (!stillThere()) return _notApplied(data.fileName);
      const markdown = globalThis.CONST?.JOURNAL_ENTRY_PAGE_FORMATS?.MARKDOWN ?? MARKDOWN_FORMAT;
      if (inText && page.text?.format === markdown) {
        // The server rebuilds text.content from text.markdown on every text
        // update, so the file has to leave the Markdown source.
        const md = this._stripMarkdownBySrc(page.text?.markdown, data.path);
        if (md.removed === 0) return _notApplied(data.fileName);
        await page.update({ "text.markdown": md.markdown });
      } else if (inText) {
        await page.update({ "text.content": strip().html });
      } else {
        await page.update({ src: null });
      }
      if (stillThere()) return _notApplied(data.fileName);
      ui.notifications?.info(game.i18n.format("BENEOS.AssetWatcher.Repair.ActionDoneRemove", { fileName: data.fileName }));
      return true;
    }
    if (data.entityType === "PlaylistSound") {
      const playlist = game.playlists?.get(data.ownerId);
      if (!playlist) return false;
      const ok = await this._confirm("BENEOS.AssetWatcher.Repair.ConfirmRemoveAsset", {
        kind: _kindLabel(data.kind),
        fileName: data.fileName,
        parentName: data.ownerName || playlist.name,
        parentType: _entityTypeLabel("Playlist")
      }, "fa-eraser");
      if (!ok) return false;
      if (!_wasDeleted(await playlist.deleteEmbeddedDocuments("PlaylistSound", [data.entityId]), data.entityId)) {
        return _notApplied(data.fileName);
      }
      ui.notifications?.info(game.i18n.format("BENEOS.AssetWatcher.Repair.ActionDoneRemove", { fileName: data.fileName }));
      return true;
    }
    if (data.entityType === "Actor") {
      // For actor.img / prototypeToken — clear the field to default.
      const actor = game.actors?.get(data.entityId);
      if (!actor) return false;
      const ok = await this._confirm("BENEOS.AssetWatcher.Repair.ConfirmClearField", {
        kind: _kindLabel(data.kind),
        parentName: actor.name,
        parentType: _entityTypeLabel("Actor")
      }, "fa-eraser");
      if (!ok) return false;
      // actor.img and prototypeToken.texture.src both fall back to the
      // generic token placeholder. If we later need a distinct fallback
      // for the portrait vs the token, branch here.
      await actor.update({ [data.field]: DEFAULT_TOKEN_ICON });
      if (_valueAt(actor, data.field) !== DEFAULT_TOKEN_ICON) return _notApplied(data.fileName);
      ui.notifications?.info(game.i18n.format("BENEOS.AssetWatcher.Repair.ActionDoneRemove", { fileName: data.fileName }));
      return true;
    }
    ui.notifications?.warn(`Beneos Asset Repair | unsupported entity type for Remove Asset: ${data.entityType}`);
    return false;
  }

  static async _actionResetIcon(data) {
    // A roll table's own picture is the only top-level row here; every other
    // one sits inside a scene, an actor or a table.
    if (!data.entityId || (!data.ownerId && data.kind !== "table-img")) return false;
    // The row can be older than the document: a picture set by hand since the
    // scan is not the missing file and must not be overwritten.
    const target = () => this._resetIconTarget(data);
    const stillMissing = (t) => t.doc && _valueAt(t.doc, t.field) === data.path;
    if (!stillMissing(target())) return _notApplied(data.fileName);
    // Tokens, map notes and table results often have no name of their own, so
    // their prompt names the file and the scene or table instead. A roll
    // table's own picture names the table.
    const byFile = ["token", "note-texture", "note-icon", "table-result", "table-img"].includes(data.kind);
    const ok = byFile
      ? await this._confirm("BENEOS.AssetWatcher.Repair.ConfirmResetPlaceholder", {
          fileName: data.fileName,
          parentName: data.ownerName || data.entityName
        }, "fa-undo")
      : await this._confirm("BENEOS.AssetWatcher.Repair.ConfirmResetIcon", {
          name: data.entityName,
          kind: _kindLabel(data.kind)
        }, "fa-undo");
    if (!ok) return false;
    const { doc, field, icon } = target();
    if (!stillMissing({ doc, field })) return _notApplied(data.fileName);
    await doc.update({ [field]: icon });
    if (_valueAt(doc, field) !== icon) return _notApplied(data.fileName);
    ui.notifications?.info(game.i18n.format("BENEOS.AssetWatcher.Repair.ActionDoneRemove", { fileName: data.fileName }));
    return true;
  }

  // The document, field and default icon a Reset Icon row points at.
  static _resetIconTarget(data) {
    let doc = null;
    let field = null;
    let icon = null;
    if (data.kind === "item-img") {
      doc = game.actors?.get(data.ownerId)?.items?.get(data.entityId);
      field = "img";
      icon = DEFAULT_ITEM_ICON;
    } else if (data.kind === "effect-icon") {
      doc = game.actors?.get(data.ownerId)?.effects?.get(data.entityId);
      field = data.field === "img" ? "img" : "icon";
      icon = DEFAULT_EFFECT_ICON;
    } else if (data.kind === "item-effect-icon") {
      // ownerType is Item here; the Actor comes from rootId, or for a ref
      // without it from the unique match in game.actors.
      const actor = data.rootId
        ? game.actors?.get(data.rootId)
        : this._actorHolding(data.ownerId, data.entityId);
      doc = actor?.items?.get(data.ownerId)?.effects?.get(data.entityId) ?? null;
      field = data.field === "img" ? "img" : "icon";
      icon = DEFAULT_EFFECT_ICON;
    } else if (data.kind === "token") {
      doc = game.scenes?.get(data.ownerId)?.tokens?.get(data.entityId) ?? null;
      field = "texture.src";
      icon = DEFAULT_TOKEN_ICON;
    } else if (data.kind === "note-texture" || data.kind === "note-icon") {
      // Since v12 a Note has no icon field, only texture.src; "note-icon"
      // comes from legacy data and is reset on the field the core keeps.
      doc = game.scenes?.get(data.ownerId)?.notes?.get(data.entityId) ?? null;
      field = "texture.src";
      icon = DEFAULT_NOTE_ICON;
    } else if (data.kind === "table-result") {
      doc = game.tables?.get(data.ownerId)?.results?.get(data.entityId) ?? null;
      field = "img";
      icon = CONFIG.RollTable?.resultIcon ?? DEFAULT_RESULT_ICON;
    } else if (data.kind === "table-img") {
      doc = game.tables?.get(data.entityId) ?? null;
      field = "img";
      icon = CONFIG.RollTable?.documentClass?.DEFAULT_ICON ?? DEFAULT_TABLE_ICON;
    }
    return { doc: doc ?? null, field, icon };
  }

  static async _actionIgnore(data) {
    const target = this._ownerOrSelf(data);
    const ok = await this._confirm("BENEOS.AssetWatcher.Repair.ConfirmIgnore", {
      fileName: data.fileName,
      parentType: _entityTypeLabel(target.type)
    }, "fa-eye-slash");
    if (!ok) return false;
    // For scene-rooted refs, persist on the scene flag (watcher's mechanism).
    // For non-scene refs we have no per-entity dismiss yet — silently accept
    // and rely on the user being aware.
    const sceneId = (target.type === "Scene") ? target.id : null;
    const scene = sceneId ? game.scenes?.get(sceneId) : null;
    if (scene) {
      try {
        const existing = scene.getFlag(MODULE_ID, FLAG_DISMISSED) ?? [];
        const merged = Array.from(new Set([...existing, data.path]));
        await scene.setFlag(MODULE_ID, FLAG_DISMISSED, merged);
      } catch (e) {
        console.warn("Beneos Asset Repair | could not persist ignore flag:", e);
      }
      // Without the flag the next scan lists the file again, so the row stays.
      if (!(scene.getFlag(MODULE_ID, FLAG_DISMISSED) ?? []).includes(data.path)) return _notApplied(data.fileName);
    }
    ui.notifications?.info(game.i18n.format("BENEOS.AssetWatcher.Repair.ActionDoneIgnore", { fileName: data.fileName }));
    return true;
  }

  /* ------------------------------------------------------------ */
  /*  Troubleshooting report                                      */
  /* ------------------------------------------------------------ */
  static _buildTroubleshootingReport({ scope, mappings, directReplacements = [], unresolved, stats, result, stillMissingRefs }) {
    const lines = [
      "=== Beneos Asset Repair, Troubleshooting Report ===",
      `Generated: ${new Date().toISOString()}`,
      "",
      "Environment:",
      `  Foundry: ${game.version ?? "?"}`,
      `  System: ${game.system?.id ?? "?"}@${game.system?.version ?? "?"}`,
      `  Beneos module: ${game.modules?.get("beneos-module")?.version ?? "?"}`,
      `  ScenePacker: ${game.modules?.get("scene-packer")?.version ?? "not installed"}`,
      `  Moulinette: ${game.modules?.get("moulinette")?.version ?? "not installed"}`,
      `  Forge: ${(typeof ForgeVTT !== "undefined" && ForgeVTT?.usingTheForge) ? "yes" : "no"}`,
      `  World: ${game.world?.id ?? "?"}`,
      "",
      `Repair run:`,
      `  Scope: ${scope}`,
      `  Groups probed: ${stats?.groupsProbed ?? 0}`,
      `  Tier-2 index scanned ${stats?.tier2IndexDirs ?? 0} folder(s)`,
      `  Mappings resolved: ${mappings.length}`
    ];
    for (const m of mappings) {
      const tierTag = m.tier === 2 ? " [tier-2/deep]" : "";
      lines.push(`    - ${m.brokenPrefix} -> ${m.actualPrefix}  [${m.count} refs, conf ${Math.round((m.confidence ?? 0) * 100)}%${tierTag}]`);
    }
    lines.push(`  Direct replacements (deep search): ${directReplacements.length}`);
    for (const d of directReplacements) {
      lines.push(`    - ${d.brokenPath} -> ${d.actualPath}`);
    }
    lines.push(`  Unresolved: ${unresolved.length}`);
    for (const u of unresolved) {
      lines.push(`    - ${u.brokenPrefix}  [${u.count} refs, reason: ${u.reason}]`);
    }
    lines.push(`  Total rewritten: ${result?.updated ?? 0}`);
    lines.push(`  Errors during apply: ${result?.errors?.length ?? 0}`);
    lines.push(`  Still missing after repair: ${stillMissingRefs.length}`);
    for (const ref of stillMissingRefs) {
      const owner = ref.ownerName ? ` (in ${ref.ownerType}: ${ref.ownerName} → ${ref.entityType}: ${ref.entityName})` : (ref.entityType ? ` (in ${ref.entityType}: ${ref.entityName})` : "");
      lines.push(`    - ${ref.path}${owner}`);
    }
    // Identified packs (heuristic from world segment in broken-prefix
    // OR from the parsed broken-path of each direct replacement).
    const packs = new Set();
    for (const m of mappings) {
      const parsed = _parseBrokenPathInternal?.(`${m.brokenPrefix}placeholder`);
      if (parsed?.world) packs.add(parsed.world);
    }
    for (const d of directReplacements) {
      const parsed = _parseBrokenPathInternal?.(d.brokenPath ?? "");
      if (parsed?.world) packs.add(parsed.world);
    }
    for (const u of unresolved) {
      const parsed = _parseBrokenPathInternal?.(`${u.brokenPrefix}placeholder`);
      if (parsed?.world) packs.add(parsed.world);
    }
    if (packs.size) {
      lines.push("", "Identified packs:");
      for (const p of packs) lines.push(`  - ${p}`);
    }
    return lines.join("\n");
  }
}

/* ============================================================== */
/*  Settings menu hull — invoked via game.settings.registerMenu()  */
/* ============================================================== */
export class BeneosRepairMenuApp extends FormApplication {
  render() {
    BeneosRepairMenuApp.openChooser();
    return this;
  }

  static openChooser() {
    if (!game.user?.isGM) {
      ui.notifications?.warn(_l("BENEOS.AssetWatcher.Repair.NotGM"));
      return;
    }
    const hasScene = !!canvas?.scene;
    const intro = _l("BENEOS.AssetWatcher.Repair.MenuIntro");

    const content = `<p>${escapeHtml(intro)}</p>`;

    const buttons = {};
    if (hasScene) {
      buttons.scene = {
        icon: '<i class="fas fa-map"></i>',
        label: _l("BENEOS.AssetWatcher.Repair.MenuButtonScene"),
        callback: () => BeneosRepairDialog.open({
          scene: canvas.scene,
          missingPaths: [],
          initialScope: "scene"
        })
      };
    }
    buttons.world = {
      icon: '<i class="fas fa-globe"></i>',
      label: _l("BENEOS.AssetWatcher.Repair.MenuButtonWorld"),
      callback: () => BeneosRepairDialog.open({
        scene: null,
        missingPaths: [],
        initialScope: "world"
      })
    };
    buttons.cancel = {
      icon: '<i class="fas fa-times"></i>',
      label: _l("BENEOS.AssetWatcher.Repair.MenuButtonCancel")
    };

    const dlg = new Dialog({
      title: _l("BENEOS.AssetWatcher.Repair.MenuTitle"),
      content,
      buttons,
      default: hasScene ? "scene" : "world"
    }, { classes: ["beneos-asset-watcher-dialog"] });
    dlg.render(true);
  }
}
