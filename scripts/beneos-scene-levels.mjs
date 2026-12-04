/**
 * beneos-scene-levels.mjs
 *
 * Foundry V14 keeps a scene's background and foreground on its Levels
 * (embedded documents). V13 scenes have no levels and keep both on the scene.
 *
 * scene.firstLevel is only the Level created first (core 14 common/documents/
 * scene.mjs), not the lowest one and not the one a scene opens on. The scene
 * opens on scene.initialLevel, which falls back to firstLevel.
 *
 * No imports, so every module can use it without an import cycle.
 */

/** The Level a scene opens on, or null on a V13 scene without levels. */
export function sceneMainLevel(scene) {
  return scene?.initialLevel ?? scene?.firstLevel ?? null;
}

/**
 * Every Level of a V14 scene, main Level first, the rest by sort order.
 * Empty on a V13 scene, which callers treat as "use the scene fields".
 */
export function sceneLevels(scene) {
  const levels = scene?.levels;
  if (!levels?.size) return [];
  const main = sceneMainLevel(scene);
  const ordered = levels.sorted ?? [...levels.values()];
  return main ? [main, ...ordered.filter((l) => l !== main)] : [...ordered];
}
