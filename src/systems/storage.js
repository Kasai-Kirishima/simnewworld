const STORAGE_KEY = 'sim-new-world:saves:v1';
const SETTINGS_KEY = 'sim-new-world:settings:v1';

export function loadSaves() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

export function writeSaves(saves) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saves));
    return true;
  } catch (error) {
    console.warn('Не удалось сохранить мир:', error);
    return false;
  }
}

export function saveWorld(world) {
  const saves = loadSaves();
  const index = saves.findIndex(item => item.id === world.id);
  const record = structuredClone(world);
  record.updatedAt = Date.now();
  if (index >= 0) saves[index] = record;
  else saves.unshift(record);
  return writeSaves(saves);
}

export function deleteSave(id) {
  return writeSaves(loadSaves().filter(item => item.id !== id));
}

export function loadAppSettings() {
  try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'); } catch { return {}; }
}

export function saveAppSettings(settings) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); return true; } catch { return false; }
}

export function formatSaveDate(timestamp) {
  if (!timestamp) return 'Не сохранено';
  return new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(timestamp));
}
