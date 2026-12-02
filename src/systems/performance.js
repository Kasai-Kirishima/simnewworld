/** Device-aware quality budgets. FPS is never capped here; the display and browser set the actual refresh rate. */
export function getPerformanceProfile({
  mode = 'auto',
  viewportWidth = 1280,
  viewportHeight = 800,
  devicePixelRatio = 1,
  hardwareConcurrency = 8,
  deviceMemory = 8,
  coarsePointer = false,
} = {}) {
  const mobile = coarsePointer || Math.min(viewportWidth, viewportHeight) <= 760;
  const constrained = mobile || hardwareConcurrency <= 4 || deviceMemory <= 4;
  const tier = mode === 'battery' ? 'battery' : mode === 'quality' ? 'quality' : constrained ? 'balanced' : 'high';
  const presets = {
    battery: { pixelRatioMax: 0.72, terrainWidth: 88, terrainHeight: 44, maxOrganisms: 55, maxVisibleSpecies: 8, starCount: 0, organismRefreshMs: 30000 },
    balanced: { pixelRatioMax: mobile ? 0.82 : 0.9, terrainWidth: 112, terrainHeight: 56, maxOrganisms: 90, maxVisibleSpecies: 12, starCount: 120, organismRefreshMs: 22000 },
    high: { pixelRatioMax: 1.15, terrainWidth: 180, terrainHeight: 90, maxOrganisms: 220, maxVisibleSpecies: 24, starCount: 650, organismRefreshMs: 12000 },
    quality: { pixelRatioMax: 1.35, terrainWidth: 224, terrainHeight: 112, maxOrganisms: 280, maxVisibleSpecies: 32, starCount: 900, organismRefreshMs: 10000 },
  };
  const preset = presets[tier];
  return {
    tier,
    mobile,
    lowPower: tier === 'battery' || tier === 'balanced',
    pixelRatio: Math.max(0.65, Math.min(Number(devicePixelRatio) || 1, preset.pixelRatioMax)),
    ...preset,
  };
}

export function sampleEvenly(items, limit) {
  if (!Array.isArray(items) || limit <= 0) return [];
  if (items.length <= limit) return items.slice();
  if (limit === 1) return [items[Math.floor(items.length / 2)]];
  const sampled = [];
  const seen = new Set();
  for (let i = 0; i < limit; i += 1) {
    const index = Math.floor(i * (items.length - 1) / (limit - 1));
    if (!seen.has(index)) {
      seen.add(index);
      sampled.push(items[index]);
    }
  }
  return sampled;
}
