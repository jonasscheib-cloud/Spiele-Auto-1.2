// Modular Save System: localStorage + Electron local file + JSON Export/Import/Reset

const STORAGE_KEY_V3 = 'spile_auto_save_v3';
const STORAGE_KEY_V2 = 'spile_auto_save_v2';

export function createDefaultStats() {
  return {
    distanceKm: 0,
    racesWon: 0,
    jobsCompleted: 0,
    towJobsCompleted: 0,
    policeJobsCompleted: 0,
    collectiblesFound: 0,
    bestJumpM: 0,
    bestDriftPts: 0,
    totalStuntBonus: 0,
  };
}

export function createDefaultSave() {
  return {
    version: 3,
    savedAt: Date.now(),
    money: 300,
    ownedVehicles: ['aklasse'],
    ownedHouses: [],
    ownedAppliances: {},
    upgrades: {},
    collectedIds: [],
    bestTimeTrials: {},
    stats: createDefaultStats(),
    preferences: {
      timeSpeed: 1,
    },
  };
}

function sanitizeSave(raw) {
  const base = createDefaultSave();
  if (!raw || typeof raw !== 'object') return base;

  if (typeof raw.money === 'number' && Number.isFinite(raw.money) && raw.money >= 0) {
    base.money = Math.round(raw.money);
  }
  if (Array.isArray(raw.ownedVehicles) && raw.ownedVehicles.length > 0) {
    base.ownedVehicles = [...new Set(raw.ownedVehicles.filter((x) => typeof x === 'string'))];
  }
  if (!base.ownedVehicles.includes('aklasse')) {
    base.ownedVehicles.unshift('aklasse');
  }
  if (Array.isArray(raw.ownedHouses)) {
    base.ownedHouses = [...new Set(raw.ownedHouses.filter((x) => typeof x === 'string'))];
  }
  if (raw.ownedAppliances && typeof raw.ownedAppliances === 'object') {
    base.ownedAppliances = { ...raw.ownedAppliances };
  }
  if (raw.upgrades && typeof raw.upgrades === 'object') {
    base.upgrades = JSON.parse(JSON.stringify(raw.upgrades));
  }
  if (Array.isArray(raw.collectedIds)) {
    base.collectedIds = [...new Set(raw.collectedIds.filter((x) => typeof x === 'string'))];
  }
  if (raw.bestTimeTrials && typeof raw.bestTimeTrials === 'object') {
    for (const [k, v] of Object.entries(raw.bestTimeTrials)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        base.bestTimeTrials[k] = v;
      }
    }
  }
  if (raw.stats && typeof raw.stats === 'object') {
    for (const key of Object.keys(base.stats)) {
      const val = raw.stats[key];
      if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
        base.stats[key] = val;
      }
    }
  }
  if (raw.preferences && typeof raw.preferences === 'object') {
    if (typeof raw.preferences.timeSpeed === 'number') {
      base.preferences.timeSpeed = raw.preferences.timeSpeed;
    }
  }
  if (typeof raw.savedAt === 'number') {
    base.savedAt = raw.savedAt;
  }
  return base;
}

export class SaveManager {
  constructor() {
    this.data = this._loadSync();
    this._saveTimer = 0;
    this._dirty = false;
  }

  _loadSync() {
    try {
      const rawV3 = localStorage.getItem(STORAGE_KEY_V3);
      if (rawV3) return sanitizeSave(JSON.parse(rawV3));
      const rawV2 = localStorage.getItem(STORAGE_KEY_V2);
      if (rawV2) return sanitizeSave(JSON.parse(rawV2));
    } catch {
      // ignore corrupted storage
    }
    return createDefaultSave();
  }

  async hydrateFromDesktopFile(onHydrated) {
    if (!window.desktopAPI || !window.desktopAPI.readLocalSave) return;
    try {
      const jsonStr = await window.desktopAPI.readLocalSave();
      if (!jsonStr) return;
      const parsed = sanitizeSave(JSON.parse(jsonStr));
      // Prefer desktop file if localStorage had no v3 save or desktop file is newer
      const hasLocal = !!localStorage.getItem(STORAGE_KEY_V3);
      if (!hasLocal || parsed.savedAt > this.data.savedAt) {
        this.data = parsed;
        this._persistLocalOnly();
        if (onHydrated) onHydrated(this.data);
      }
    } catch {
      // ignore
    }
  }

  _persistLocalOnly() {
    try {
      localStorage.setItem(STORAGE_KEY_V3, JSON.stringify(this.data));
    } catch {
      // ignore quota errors
    }
  }

  saveNow() {
    this.data.savedAt = Date.now();
    const jsonStr = JSON.stringify(this.data, null, 2);
    this._persistLocalOnly();
    if (window.desktopAPI && window.desktopAPI.writeLocalSave) {
      window.desktopAPI.writeLocalSave(jsonStr).catch(() => {});
    }
    this._dirty = false;
  }

  markDirty() {
    this._dirty = true;
  }

  update(dt) {
    if (!this._dirty) return;
    this._saveTimer += dt;
    if (this._saveTimer >= 3.0) {
      this._saveTimer = 0;
      this.saveNow();
    }
  }

  addDistance(meters) {
    if (!Number.isFinite(meters) || meters <= 0) return;
    this.data.stats.distanceKm += meters / 1000;
    this._dirty = true;
  }

  incrementStat(key, amount = 1) {
    if (typeof this.data.stats[key] === 'number') {
      this.data.stats[key] += amount;
      this.saveNow();
    }
  }

  recordMaxStat(key, value) {
    if (typeof this.data.stats[key] === 'number' && value > this.data.stats[key]) {
      this.data.stats[key] = Math.round(value);
      this.saveNow();
      return true;
    }
    return false;
  }

  recordTimeTrialBest(trialId, timeSec) {
    const prev = this.data.bestTimeTrials[trialId];
    if (!prev || timeSec < prev) {
      this.data.bestTimeTrials[trialId] = Number(timeSec.toFixed(2));
      this.saveNow();
      return true;
    }
    return false;
  }

  getTimeTrialBest(trialId) {
    return this.data.bestTimeTrials[trialId] || null;
  }

  async exportJSON() {
    this.saveNow();
    const jsonStr = JSON.stringify(this.data, null, 2);

    if (window.desktopAPI && window.desktopAPI.exportSaveFile) {
      return await window.desktopAPI.exportSaveFile(jsonStr);
    }

    // Browser fallback download
    try {
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `spiele-auto-save-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  async importJSON() {
    let rawStr = null;

    if (window.desktopAPI && window.desktopAPI.importSaveFile) {
      const res = await window.desktopAPI.importSaveFile();
      if (!res || !res.ok) return res || { ok: false, canceled: true };
      rawStr = res.data;
    } else {
      rawStr = await new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json,application/json';
        input.onchange = () => {
          const file = input.files && input.files[0];
          if (!file) {
            resolve(null);
            return;
          }
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => resolve(null);
          reader.readAsText(file);
        };
        input.click();
      });
      if (!rawStr) return { ok: false, canceled: true };
    }

    try {
      const parsed = JSON.parse(rawStr);
      if (!parsed || typeof parsed !== 'object' || typeof parsed.money !== 'number') {
        return { ok: false, invalid: true };
      }
      this.data = sanitizeSave(parsed);
      this.saveNow();
      return { ok: true, data: this.data };
    } catch {
      return { ok: false, invalid: true };
    }
  }

  resetAll() {
    this.data = createDefaultSave();
    try {
      localStorage.removeItem(STORAGE_KEY_V2);
    } catch {
      // ignore
    }
    this.saveNow();
    return this.data;
  }
}
