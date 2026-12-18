import './style.css';
import * as THREE from 'three';
import { buildWorld } from './worldBuilder.js';
import { EMPTY_BASE_TERRAIN } from './mapConfig.js';
import { getSurfaceInfo, getTerrainHeight, resolveCollisions, WORLD_SIZE, WATER_LEVEL, boxColliders, orientedBoxColliders, circleColliders } from './worldData.js';
import { FreeFlyController } from './freeFly.js';
import { Vehicle, VEHICLE_PRESETS, ParticleSystem } from './vehicles.js';
import { PlayerCharacter } from './player.js';
import { TrafficAndPlanes } from './trafficAndPlanes.js';
import { Minimap } from './minimap.js';
import { GarageSystem, GARAGES } from './garageAndUpgrades.js';
import { GasStationSystem, GAS_STATIONS } from './gasStations.js';
import { RaceSystem, RACES } from './races.js';
import { PropertiesAndDealerSystem, DEALER_LOC, HOUSES } from './propertiesAndDealer.js';
import { JobsAndStuntsSystem, WeatherSystem, TAXI_STOPS, COURIER_HUBS } from './jobsAndWeather.js';
import { SaveManager } from './saveManager.js';
import { DayNightSystem } from './dayNightSystem.js';
import { PoliceSystem, POLICE_STATION } from './policeSystem.js';
import { PedestrianSystem } from './pedestrians.js';
import { TowServiceSystem } from './towService.js';
import { TimeTrialSystem, TIME_TRIALS } from './timeTrials.js';
import { CollectibleSystem, TOTAL_COLLECTIBLES } from './collectibles.js';
import { t, cycleLang, setLang, onLangChange, getLang } from './i18n.js';
import { sound } from './audio.js';

// Renderer & Scene
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.FogExp2(0x87ceeb, 0.00042);

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.25, 2800);

// Toast helper
const elToast = document.getElementById('toast-banner');
let toastTimeout = null;
function showToast(msg) {
  elToast.textContent = msg;
  elToast.classList.remove('hidden');
  if (toastTimeout) clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => elToast.classList.add('hidden'), 3800);
}

// Persistent Save Manager
const saveManager = new SaveManager();

// Build World & All Modular Systems
const world = buildWorld(scene);
const worldBoxColCount = boxColliders.length;
const worldOBoxColCount = orientedBoxColliders.length;
const worldCircleColCount = circleColliders.length;
const propScene = EMPTY_BASE_TERRAIN ? new THREE.Group() : scene;
const dayNight = new DayNightSystem(scene, 10.5, saveManager.data.preferences.timeSpeed ?? 1);
const particles = new ParticleSystem(scene, 240);
const vehicles = VEHICLE_PRESETS.map((p) => new Vehicle(scene, p));
const player = new PlayerCharacter(scene);
const trafficAndPlanes = new TrafficAndPlanes(propScene);
const pedestrians = new PedestrianSystem(propScene);
const garageSystem = new GarageSystem(propScene, vehicles, saveManager);
const gasSystem = new GasStationSystem(propScene, garageSystem);
const raceSystem = new RaceSystem(propScene, garageSystem, saveManager);
const minimap = new Minimap(
  document.getElementById('minimap'),
  world.buildingPositions,
  scene,
  document.getElementById('bigmap-canvas')
);
const jobsSystem = new JobsAndStuntsSystem(propScene, garageSystem, minimap, showToast, saveManager);
const policeSystem = new PoliceSystem(propScene, garageSystem, minimap, showToast, saveManager);
const towSystem = new TowServiceSystem(propScene, garageSystem, minimap, showToast, saveManager);
const timeTrialSystem = new TimeTrialSystem(propScene, garageSystem, minimap, showToast, saveManager);
const collectibleSystem = new CollectibleSystem(propScene, garageSystem, saveManager, showToast);
const weatherSystem = new WeatherSystem(scene);

// Hydrate from Electron desktop save file if available & newer
saveManager.hydrateFromDesktopFile(() => {
  garageSystem.syncFromSave();
  collectibleSystem.syncFromSave();
  dayNight.setTimeSpeed(saveManager.data.preferences.timeSpeed ?? 1);
});

// Game state: Start in owned A-Klasse!
let activeVehicle = vehicles.find((v) => v.preset.id === 'aklasse') || vehicles[0];
let cameraMode = 0; // 0 = Follow, 1 = Wide, 2 = Cockpit Interior
let firstPersonOnFoot = false;
let started = false;
let bigMapOpen = false;
let settingsOpen = false;
let lastBlinkerPhase = false;

const propsSystem = new PropertiesAndDealerSystem(propScene, vehicles, garageSystem, {
  onSpawnVehicle: (veh, posOverride) => {
    if (posOverride) {
      veh.pos.set(posOverride.x, getTerrainHeight(posOverride.x, posOverride.z), posOverride.z);
      veh.vel.set(0, 0, 0);
      veh.speed = 0;
      veh.group.position.copy(veh.pos);
    } else {
      veh.spawnOnNearestRoad(activeVehicle ? activeVehicle.pos : player.pos);
    }
    activeVehicle = veh;
    player.hide();
  },
  onSleep: () => {
    dayNight.advanceTime(8);
  },
  onToast: showToast,
  onStartVipJob: () => {
    const v = activeVehicle || vehicles.find((vh) => garageSystem.isVehicleOwned(vh.preset.id));
    jobsSystem.startVipJob(v);
  },
  getActiveVehicle: () => activeVehicle || findNearestVehicle(player.pos, 25) || vehicles.find((vh) => garageSystem.isVehicleOwned(vh.preset.id)),
  onCoffeeBoost: () => player.activateCoffeeBoost(),
});

// Keep Zone 1 colliders from buildWorld, strip only colliders added by detached legacy systems
if (EMPTY_BASE_TERRAIN) {
  boxColliders.length = worldBoxColCount;
  orientedBoxColliders.length = worldOBoxColCount;
  circleColliders.length = worldCircleColCount;
}

// Mouse camera orbit state
let camYaw = activeVehicle.yaw + Math.PI;
let camPitch = 0.25;
let camDistZoom = 1.0;
let lastMouseMoveTime = -10;
let isDraggingMouse = false;
let lastDragX = 0;
let lastDragY = 0;

const input = {
  forward: false,
  backward: false,
  left: false,
  right: false,
  handbrake: false,
  boost: false,
  refuel: false,
};

// HUD Elements
const elCrosshair = document.getElementById('crosshair');
const elMoney = document.getElementById('money-display');
const elPrompt = document.getElementById('prompt');
const elPromptText = document.getElementById('prompt-text');
const elSpeedVal = document.getElementById('speed-value');
const elTachoNeedle = document.getElementById('tacho-needle');
const elVehicleGauges = document.getElementById('vehicle-gauges');
const elFuelText = document.getElementById('fuel-text');
const elFuelBar = document.getElementById('fuel-bar');
const elTurboText = document.getElementById('turbo-text');
const elTurboBar = document.getElementById('turbo-bar');
const elIntegrityText = document.getElementById('integrity-text');
const elIntegrityBar = document.getElementById('integrity-bar');
const elRoutePill = document.getElementById('route-pill');
const elRouteStatus = document.getElementById('route-status');
const elRouteClear = document.getElementById('route-clear-btn');
const elBigMapOverlay = document.getElementById('bigmap-overlay');
const elBigMapRouteBadge = document.getElementById('bigmap-route-badge');
const elJobHud = document.getElementById('job-hud');
const startOverlay = document.getElementById('start-overlay');
const startBtn = document.getElementById('start-btn');
const elFreeFlyHud = document.getElementById('freefly-hud');
const elFreeFlyToggleBtn = document.getElementById('freefly-toggle-btn');
const elFreeFlyToggleLabel = document.getElementById('freefly-toggle-label');
const elFreeFlyNoclipBtn = document.getElementById('freefly-noclip-btn');
const elFreeFlyLandBtn = document.getElementById('freefly-land-btn');
const elFreeFlyTelemetry = document.getElementById('freefly-telemetry');

// Build crisp circular 0-300 km/h analog speedometer scale (matching target HUD design)
(function initSpeedometerDial() {
  const ns = 'http://www.w3.org/2000/svg';
  const cx = 100;
  const cy = 100;
  const startDeg = -135;
  const sweepDeg = 270;

  const polar = (r, deg) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
  };

  const arcPath = (r, a1, a2) => {
    const [x1, y1] = polar(r, a1);
    const [x2, y2] = polar(r, a2);
    const largeArc = a2 - a1 > 180 ? 1 : 0;
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  };

  const rim = document.getElementById('speedo-rim');
  const redline = document.getElementById('speedo-redline');
  const innerRim = document.getElementById('speedo-inner-rim');
  const ticksGroup = document.getElementById('speedo-ticks');
  if (!rim || !redline || !innerRim || !ticksGroup) return;

  const redStartDeg = startDeg + (240 / 300) * sweepDeg;
  rim.setAttribute('d', arcPath(86, startDeg, redStartDeg));
  redline.setAttribute('d', arcPath(86, redStartDeg, startDeg + sweepDeg));
  innerRim.setAttribute('d', arcPath(56, startDeg, startDeg + sweepDeg));

  const majorLabels = new Set([0, 40, 80, 120, 150, 180, 240, 270, 300]);
  for (let v = 0; v <= 300; v += 10) {
    const deg = startDeg + (v / 300) * sweepDeg;
    const isMajor = v % 30 === 0 || majorLabels.has(v);
    const isRed = v >= 240;
    const [x1, y1] = polar(84.5, deg);
    const [x2, y2] = polar(isMajor ? 75 : 79.5, deg);
    const tick = document.createElementNS(ns, 'line');
    tick.setAttribute('x1', x1.toFixed(2));
    tick.setAttribute('y1', y1.toFixed(2));
    tick.setAttribute('x2', x2.toFixed(2));
    tick.setAttribute('y2', y2.toFixed(2));
    tick.setAttribute('stroke', isRed ? '#ef4444' : isMajor ? '#f1f5f9' : 'rgba(203,213,225,0.55)');
    tick.setAttribute('stroke-width', isMajor ? '2' : '1.2');
    tick.setAttribute('stroke-linecap', 'round');
    ticksGroup.appendChild(tick);

    if (majorLabels.has(v)) {
      const [lx, ly] = polar(65, deg);
      const txt = document.createElementNS(ns, 'text');
      txt.setAttribute('x', lx.toFixed(2));
      txt.setAttribute('y', (ly + 3.5).toFixed(2));
      txt.setAttribute('text-anchor', 'middle');
      txt.setAttribute('fill', isRed ? '#fca5a5' : '#f1f5f9');
      txt.setAttribute('font-size', '10.5');
      txt.setAttribute('font-weight', '700');
      txt.textContent = String(v);
      ticksGroup.appendChild(txt);
    }
  }

  // Subtle inner secondary scale (0..190) for realistic cluster depth
  for (let mph = 0; mph <= 180; mph += 20) {
    const deg = startDeg + (mph / 190) * sweepDeg;
    const [x1, y1] = polar(55.5, deg);
    const [x2, y2] = polar(51.5, deg);
    const tick = document.createElementNS(ns, 'line');
    tick.setAttribute('x1', x1.toFixed(2));
    tick.setAttribute('y1', y1.toFixed(2));
    tick.setAttribute('x2', x2.toFixed(2));
    tick.setAttribute('y2', y2.toFixed(2));
    tick.setAttribute('stroke', 'rgba(148,163,184,0.35)');
    tick.setAttribute('stroke-width', '1');
    ticksGroup.appendChild(tick);

    if (mph % 40 === 0 || mph === 180) {
      const [lx, ly] = polar(44, deg);
      const txt = document.createElementNS(ns, 'text');
      txt.setAttribute('x', lx.toFixed(2));
      txt.setAttribute('y', (ly + 2.5).toFixed(2));
      txt.setAttribute('text-anchor', 'middle');
      txt.setAttribute('fill', 'rgba(148,163,184,0.52)');
      txt.setAttribute('font-size', '7');
      txt.setAttribute('font-weight', '600');
      txt.textContent = String(mph);
      ticksGroup.appendChild(txt);
    }
  }
})();

// Settings Modal Elements
const settingsOverlay = document.getElementById('settings-overlay');
const weatherToggleBtn = document.getElementById('weather-toggle-btn');
const weatherToggleState = document.getElementById('weather-toggle-state');
const fullscreenToggleBtn = document.getElementById('fullscreen-toggle-btn');
const audioToggleBtn = document.getElementById('audio-toggle-btn');
const audioToggleState = document.getElementById('audio-toggle-state');
const volMaster = document.getElementById('vol-master');
const volMasterVal = document.getElementById('vol-master-val');
const volEngine = document.getElementById('vol-engine');
const volEngineVal = document.getElementById('vol-engine-val');
const volSfx = document.getElementById('vol-sfx');
const volSfxVal = document.getElementById('vol-sfx-val');
const elStatsGrid = document.getElementById('settings-stats-grid');
const langOptBtns = [
  document.getElementById('lang-opt-de'),
  document.getElementById('lang-opt-en'),
  document.getElementById('lang-opt-fr'),
];
const timeSpeedBtns = [
  document.getElementById('time-speed-0'),
  document.getElementById('time-speed-1'),
  document.getElementById('time-speed-3'),
];
const timePresetBtns = [
  document.getElementById('time-preset-dawn'),
  document.getElementById('time-preset-noon'),
  document.getElementById('time-preset-sunset'),
  document.getElementById('time-preset-night'),
];

function isAnyModalOpen() {
  return settingsOpen || bigMapOpen || garageSystem.isOpen || gasSystem.isOpen || propsSystem.dealerOpen || propsSystem.houseOpen;
}

function isAnyActivityActive() {
  return (
    raceSystem.state !== 'idle' ||
    !!jobsSystem.activeJob ||
    !!policeSystem.activePatrolJob ||
    !!towSystem.activeTow ||
    !!timeTrialSystem.activeTrial
  );
}

function renderStatsInSettings() {
  if (!elStatsGrid) return;
  const st = saveManager.data.stats;
  const rows = [
    [t('statDistance'), `${st.distanceKm.toFixed(1)} km`],
    [t('statRacesWon'), `${st.racesWon}`],
    [t('statJobsDone'), `${st.jobsCompleted}`],
    [t('statTowDone'), `${st.towJobsCompleted}`],
    [t('statCollectibles'), `${collectibleSystem.getCollectedCount()} / ${TOTAL_COLLECTIBLES}`],
    [t('statBestJump'), `${st.bestJumpM} m`],
    [t('statBestDrift'), `${st.bestDriftPts}`],
  ];
  elStatsGrid.innerHTML = rows
    .map(([label, val]) => `<div class="stat-box"><span>${label}</span><strong>${val}</strong></div>`)
    .join('');
}

function renderSettingsUI() {
  const curLang = getLang();
  for (const btn of langOptBtns) {
    btn.classList.toggle('active', btn.getAttribute('data-lang') === curLang);
  }
  for (const btn of timeSpeedBtns) {
    btn.classList.toggle('active', Number(btn.getAttribute('data-speed')) === dayNight.timeSpeed);
  }
  weatherToggleState.textContent = weatherSystem.isRaining ? t('weatherRain') : t('weatherSunny');
  const s = sound.settings;
  audioToggleState.textContent = s.enabled ? t('soundOn') : t('soundOff');
  volMaster.value = Math.round(s.master * 100);
  volMasterVal.textContent = `${volMaster.value}%`;
  volEngine.value = Math.round(s.engine * 100);
  volEngineVal.textContent = `${volEngine.value}%`;
  volSfx.value = Math.round(s.sfx * 100);
  volSfxVal.textContent = `${volSfx.value}%`;
  renderStatsInSettings();
}

function openSettings() {
  if (garageSystem.isOpen || gasSystem.isOpen || propsSystem.dealerOpen || propsSystem.houseOpen) return;
  if (bigMapOpen) closeBigMap();
  if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
  settingsOpen = true;
  renderSettingsUI();
  settingsOverlay.classList.remove('hidden');
}

function closeSettings() {
  settingsOpen = false;
  settingsOverlay.classList.add('hidden');
}

function openBigMap() {
  if (!started || settingsOpen || garageSystem.isOpen || gasSystem.isOpen || propsSystem.dealerOpen || propsSystem.houseOpen) return;
  if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
  bigMapOpen = true;
  elBigMapOverlay.classList.remove('hidden');
}

function closeBigMap() {
  bigMapOpen = false;
  elBigMapOverlay.classList.add('hidden');
}

function applyLanguage() {
  document.documentElement.lang = getLang();
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });
  const langLabel = getLang().toUpperCase();
  const startLangBtn = document.getElementById('start-lang-btn');
  if (startLangBtn) startLangBtn.textContent = langLabel;
  garageSystem.refreshIfOpen();
  gasSystem.refreshIfOpen();
  propsSystem.refreshIfOpen();
  if (settingsOpen) renderSettingsUI();
}

onLangChange(applyLanguage);
applyLanguage();

document.addEventListener('click', (e) => {
  sound.unlock();
  if (e.target && e.target.closest('button')) {
    sound.playUiClick();
  }
});

document.getElementById('start-lang-btn')?.addEventListener('click', (e) => { cycleLang(); e.currentTarget.blur(); });
document.getElementById('settings-btn').addEventListener('click', (e) => { openSettings(); e.currentTarget.blur(); });
document.getElementById('start-settings-btn')?.addEventListener('click', (e) => { openSettings(); e.currentTarget.blur(); });
document.getElementById('settings-close').addEventListener('click', closeSettings);
document.getElementById('settings-x').addEventListener('click', closeSettings);

document.getElementById('bigmap-close').addEventListener('click', closeBigMap);
elBigMapOverlay.addEventListener('click', (e) => {
  if (e.target === elBigMapOverlay) closeBigMap();
});

for (const btn of langOptBtns) {
  btn.addEventListener('click', () => setLang(btn.getAttribute('data-lang')));
}

for (const btn of timeSpeedBtns) {
  btn.addEventListener('click', () => {
    const spd = Number(btn.getAttribute('data-speed'));
    dayNight.setTimeSpeed(spd);
    saveManager.data.preferences.timeSpeed = spd;
    saveManager.saveNow();
    renderSettingsUI();
  });
}

for (const btn of timePresetBtns) {
  btn.addEventListener('click', () => {
    dayNight.setTime(Number(btn.getAttribute('data-hour')));
  });
}

fullscreenToggleBtn.addEventListener('click', () => {
  if (window.desktopAPI && window.desktopAPI.toggleFullscreen) {
    window.desktopAPI.toggleFullscreen();
  } else if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
});

weatherToggleBtn.addEventListener('click', () => {
  weatherSystem.toggleRain();
  renderSettingsUI();
});

audioToggleBtn.addEventListener('click', () => {
  sound.setSettings({ enabled: !sound.settings.enabled });
  renderSettingsUI();
});
volMaster.addEventListener('input', () => {
  sound.setSettings({ master: Number(volMaster.value) / 100 });
  volMasterVal.textContent = `${volMaster.value}%`;
});
volEngine.addEventListener('input', () => {
  sound.setSettings({ engine: Number(volEngine.value) / 100 });
  volEngineVal.textContent = `${volEngine.value}%`;
});
volSfx.addEventListener('input', () => {
  sound.setSettings({ sfx: Number(volSfx.value) / 100 });
  volSfxVal.textContent = `${volSfx.value}%`;
});

// Save Export / Import / Reset buttons
document.getElementById('save-export-btn').addEventListener('click', async () => {
  const res = await saveManager.exportJSON();
  if (res && res.ok) showToast(t('saveExportSuccess'));
});

document.getElementById('save-import-btn').addEventListener('click', async () => {
  const res = await saveManager.importJSON();
  if (res && res.ok) {
    garageSystem.syncFromSave();
    collectibleSystem.syncFromSave();
    dayNight.setTimeSpeed(saveManager.data.preferences.timeSpeed ?? 1);
    renderSettingsUI();
    showToast(t('saveImportSuccess'));
  } else if (res && res.invalid) {
    showToast(t('saveImportInvalid'));
  }
});

document.getElementById('save-reset-btn').addEventListener('click', () => {
  if (!window.confirm(t('saveResetConfirm'))) return;
  saveManager.resetAll();
  garageSystem.syncFromSave();
  collectibleSystem.syncFromSave();
  dayNight.setTimeSpeed(1);
  activeVehicle = vehicles.find((v) => v.preset.id === 'aklasse') || vehicles[0];
  player.hide();
  renderSettingsUI();
  showToast(t('saveResetSuccess'));
});

elRouteClear.addEventListener('click', (e) => { minimap.clearRoute(); e.currentTarget.blur(); });

function getTargetVehicleForSpawn() {
  if (activeVehicle) return activeVehicle;
  return findNearestVehicle(player.pos, 15) || vehicles.find((v) => garageSystem.isVehicleOwned(v.preset.id)) || vehicles[0];
}

let _hudLastFreeFlyTel = '';
function syncFreeFlyHud(tel) {
  if (!elFreeFlyHud || !elFreeFlyToggleBtn || !elFreeFlyToggleLabel) return;
  elFreeFlyHud.classList.toggle('hidden', !tel.active);
  elFreeFlyToggleBtn.classList.toggle('active', tel.active);
  elFreeFlyToggleLabel.textContent = tel.active ? 'FREE FLY: AN' : 'FREE FLY: AUS';
  if (elFreeFlyNoclipBtn) {
    elFreeFlyNoclipBtn.classList.toggle('active', tel.noclip);
    elFreeFlyNoclipBtn.textContent = tel.noclip ? 'NO-CLIP: AN' : 'NO-CLIP: AUS';
  }
}

function snapCameraToSubject() {
  if (activeVehicle) {
    const v = activeVehicle;
    camYaw = v.yaw + Math.PI;
    camPitch = 0.25;
    camPosSmooth.set(
      v.pos.x + Math.sin(camYaw) * Math.cos(camPitch) * 9.8,
      v.pos.y + Math.sin(camPitch) * 9.8 + 1.8,
      v.pos.z + Math.cos(camYaw) * Math.cos(camPitch) * 9.8
    );
    camLookSmooth.set(v.pos.x, v.pos.y + 1.4, v.pos.z);
  } else {
    camPosSmooth.set(
      player.pos.x + Math.sin(camYaw) * Math.cos(camPitch) * 5.6,
      player.pos.y + Math.sin(camPitch) * 5.6 + 1.6,
      player.pos.z + Math.cos(camYaw) * Math.cos(camPitch) * 5.6
    );
    camLookSmooth.set(player.pos.x, player.pos.y + 1.45, player.pos.z);
  }
}

const freeFly = new FreeFlyController({
  camera,
  canvas,
  scene,
  worldSize: WORLD_SIZE,
  waterLevel: WATER_LEVEL,
  getTerrainHeight,
  resolveCollisions,
  isBlocked: () => !started || isAnyModalOpen(),
  onStateChange: syncFreeFlyHud,
  onToast: showToast,
  onExit: ({ position, yaw, landHere }) => {
    if (landHere) {
      const safeX = THREE.MathUtils.clamp(position.x, 20, WORLD_SIZE - 20);
      const safeZ = THREE.MathUtils.clamp(position.z, 20, WORLD_SIZE - 20);
      if (activeVehicle) {
        const ref = new THREE.Vector3(safeX, getTerrainHeight(safeX, safeZ), safeZ);
        activeVehicle.spawnOnNearestRoad(ref);
        showToast('Free-Fly beendet — Fahrzeug sicher auf Straße platziert');
      } else {
        const safeY = Math.max(getTerrainHeight(safeX, safeZ), WATER_LEVEL - 1.1);
        player.pos.set(safeX, safeY, safeZ);
        resolveCollisions(player.pos, player.collisionRadius);
        player.pos.y = Math.max(getTerrainHeight(player.pos.x, player.pos.z), WATER_LEVEL - 1.1);
        player.velX = 0;
        player.velY = 0;
        player.velZ = 0;
        player.yaw = yaw;
        player.onGround = true;
        player.group.position.copy(player.pos);
        player.group.rotation.y = player.yaw;
        showToast('Free-Fly beendet — sicher am Boden gelandet');
      }
    }
    snapCameraToSubject();
  },
});

function toggleFreeFlyMode() {
  if (!started || isAnyModalOpen()) return;
  const nowActive = freeFly.toggle();
  if (nowActive) {
    // Clear vehicle/player movement keys so car/character stays put
    input.forward = false;
    input.backward = false;
    input.left = false;
    input.right = false;
    input.handbrake = false;
    input.boost = false;
    input.refuel = false;
    showToast('Free-Fly: AN (V zum Beenden · K: No-Clip · Enter: Landen)');
  } else {
    showToast('Free-Fly: AUS');
  }
}

elFreeFlyToggleBtn?.addEventListener('click', (e) => {
  toggleFreeFlyMode();
  e.currentTarget.blur();
});

elFreeFlyNoclipBtn?.addEventListener('click', (e) => {
  const nc = freeFly.toggleNoclip();
  showToast(`Free-Fly No-Clip: ${nc ? 'AN' : 'AUS (Kollision aktiv)'}`);
  e.currentTarget.blur();
});

elFreeFlyLandBtn?.addEventListener('click', (e) => {
  freeFly.exit({ landHere: true });
  e.currentTarget.blur();
});

document.getElementById('spawn-road-btn').addEventListener('click', (e) => {
  if (freeFly.active) {
    freeFly.exit({ landHere: true });
    e.currentTarget.blur();
    return;
  }
  const v = getTargetVehicleForSpawn();
  const refPos = activeVehicle ? activeVehicle.pos : player.pos;
  v.spawnOnNearestRoad(refPos);
  activeVehicle = v;
  player.hide();
  e.currentTarget.blur();
});

startBtn.addEventListener('click', () => {
  started = true;
  startOverlay.style.display = 'none';
  startBtn.blur();
});

document.getElementById('start-freefly-btn')?.addEventListener('click', (e) => {
  started = true;
  startOverlay.style.display = 'none';
  if (!freeFly.active) toggleFreeFlyMode();
  e.currentTarget.blur();
});

function safeRequestPointerLock() {
  if (!canvas.requestPointerLock) return;
  try {
    const res = canvas.requestPointerLock();
    if (res && typeof res.catch === 'function') res.catch(() => {});
  } catch {
    // fallback to mouse drag
  }
}

canvas.addEventListener('mousedown', (e) => {
  if (!started || isAnyModalOpen() || freeFly.active) return;
  if (!activeVehicle && firstPersonOnFoot && document.pointerLockElement !== canvas) {
    safeRequestPointerLock();
  }
  isDraggingMouse = true;
  lastDragX = e.clientX;
  lastDragY = e.clientY;
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('mouseup', () => { isDraggingMouse = false; });

window.addEventListener('mousemove', (e) => {
  if (!started || isAnyModalOpen() || freeFly.active) return;
  if (document.pointerLockElement === canvas) {
    camYaw -= e.movementX * 0.0026;
    const minPitch = !activeVehicle && firstPersonOnFoot ? -1.1 : 0.06;
    camPitch = THREE.MathUtils.clamp(camPitch + e.movementY * 0.0024, minPitch, 1.15);
    lastMouseMoveTime = performance.now() * 0.001;
  } else if (isDraggingMouse) {
    const dx = e.clientX - lastDragX;
    const dy = e.clientY - lastDragY;
    lastDragX = e.clientX;
    lastDragY = e.clientY;
    camYaw -= dx * 0.005;
    const minPitch = !activeVehicle && firstPersonOnFoot ? -1.1 : 0.06;
    camPitch = THREE.MathUtils.clamp(camPitch + dy * 0.004, minPitch, 1.15);
    lastMouseMoveTime = performance.now() * 0.001;
  }
});

window.addEventListener(
  'wheel',
  (e) => {
    if (!started || isAnyModalOpen() || freeFly.active) return;
    camDistZoom = THREE.MathUtils.clamp(camDistZoom + e.deltaY * 0.0008, 0.65, 1.7);
  },
  { passive: true }
);

function findNearestVehicle(pos, maxDist = 5.5) {
  let best = null;
  let bestD = maxDist;
  for (const v of vehicles) {
    if (!v.owned) continue;
    const d = Math.hypot(v.pos.x - pos.x, v.pos.z - pos.z);
    if (d < bestD) {
      bestD = d;
      best = v;
    }
  }
  return best;
}

function toggleEnterExit() {
  if (activeVehicle) {
    sound.playDoor(true);
    const exitPos = activeVehicle.getExitPosition();
    player.spawnAt(exitPos, activeVehicle.yaw);
    activeVehicle = null;
  } else {
    const near = findNearestVehicle(player.pos, 6.2);
    if (near) {
      sound.playDoor(false);
      activeVehicle = near;
      player.hide();
      if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
    }
  }
}

window.addEventListener('keydown', (e) => {
  sound.unlock();
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
    e.preventDefault();
  }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (!e.repeat) {
      if (settingsOpen) closeSettings();
      else if (bigMapOpen) closeBigMap();
      else if (garageSystem.isOpen) garageSystem.close();
      else if (gasSystem.isOpen) gasSystem.close();
      else if (propsSystem.dealerOpen) propsSystem.closeDealer();
      else if (propsSystem.houseOpen) propsSystem.closeHouse();
      else if (e.code === 'KeyP' || !document.pointerLockElement) openSettings();
    }
    return;
  }
  if (!started && (e.code === 'Enter' || e.code === 'Space')) {
    if (!settingsOpen) startBtn.click();
    return;
  }
  if (e.code === 'KeyV') {
    if (!e.repeat && started && !isAnyModalOpen()) {
      toggleFreeFlyMode();
    }
    return;
  }
  if (freeFly.active) {
    // Allow global utility shortcuts (map, rain, debug grid, time) while flying;
    // flight movement keys are handled by FreeFlyController.
    if (e.code === 'KeyN' && !e.repeat && started) weatherSystem.toggleRain();
    else if (e.code === 'KeyM' && !e.repeat && started) {
      if (bigMapOpen) closeBigMap();
      else openBigMap();
    } else if (e.code === 'F3') {
      e.preventDefault();
      if (!e.repeat && world.toggleDebugGrid) {
        const on = world.toggleDebugGrid();
        showToast(`Debug-Raster (500 m): ${on ? 'EIN' : 'AUS'}`);
      }
    } else if (e.code === 'KeyT') {
      dayNight.advanceTime(2);
    }
    return;
  }
  switch (e.code) {
    case 'KeyW': case 'ArrowUp': input.forward = true; break;
    case 'KeyS': case 'ArrowDown': input.backward = true; break;
    case 'KeyA': case 'ArrowLeft': input.left = true; break;
    case 'KeyD': case 'ArrowRight': input.right = true; break;
    case 'Space': input.handbrake = true; break;
    case 'ShiftLeft': case 'ShiftRight': input.boost = true; break;
    case 'KeyG': input.refuel = true; break;
    case 'KeyN':
      if (!e.repeat && started) weatherSystem.toggleRain();
      break;
    case 'KeyM':
      if (!e.repeat && started) {
        if (bigMapOpen) closeBigMap();
        else openBigMap();
      }
      break;
    case 'F3':
      e.preventDefault();
      if (!e.repeat && world.toggleDebugGrid) {
        const on = world.toggleDebugGrid();
        showToast(`Debug-Raster (500 m): ${on ? 'EIN' : 'AUS'}`);
      }
      break;
    case 'KeyE':
      if (!e.repeat && started) {
        if (bigMapOpen) { closeBigMap(); break; }
        if (garageSystem.isOpen) { garageSystem.close(); break; }
        if (gasSystem.isOpen) { gasSystem.close(); break; }
        if (propsSystem.dealerOpen) { propsSystem.closeDealer(); break; }
        if (propsSystem.houseOpen) { propsSystem.closeHouse(); break; }

        const pos = activeVehicle ? activeVehicle.pos : player.pos;

        if (raceSystem.state === 'idle') {
          if (propsSystem.findNearbyDealer(pos)) {
            propsSystem.openDealer();
            break;
          }
          const nearHouse = propsSystem.findNearbyHouse(pos);
          if (nearHouse) {
            propsSystem.openHouse(nearHouse);
            break;
          }
        }

        if (activeVehicle) {
          const nearGas = gasSystem.findNearbyStation(activeVehicle.pos);
          if (nearGas && raceSystem.state === 'idle') {
            gasSystem.open(nearGas, activeVehicle);
            break;
          }
          const nearGarage = garageSystem.findNearbyGarage(activeVehicle.pos);
          if (nearGarage && raceSystem.state === 'idle') {
            garageSystem.open(nearGarage, activeVehicle);
            break;
          }
          if (!isAnyActivityActive()) {
            const nearRace = raceSystem.findNearbyRaceStart(activeVehicle.pos);
            if (nearRace) {
              raceSystem.startRace(nearRace, activeVehicle);
              break;
            }
            const nearTrial = timeTrialSystem.findNearbyStart(activeVehicle.pos);
            if (nearTrial) {
              timeTrialSystem.startTrial(nearTrial);
              break;
            }
            const nearPolice = policeSystem.findNearbyStationPad(activeVehicle.pos);
            if (nearPolice) {
              policeSystem.startPatrolJob(activeVehicle);
              break;
            }
            const nearTow = towSystem.findNearbyBreakdown(activeVehicle.pos);
            if (nearTow) {
              towSystem.attachBreakdown(nearTow, activeVehicle);
              break;
            }
            const nearTaxi = jobsSystem.findNearbyTaxi(activeVehicle.pos);
            if (nearTaxi) {
              jobsSystem.startTaxiJob(nearTaxi, activeVehicle);
              break;
            }
            const nearCourier = jobsSystem.findNearbyCourier(activeVehicle.pos);
            if (nearCourier) {
              jobsSystem.startCourierJob(nearCourier, activeVehicle);
              break;
            }
          }
        }
        if (raceSystem.state === 'idle') toggleEnterExit();
      }
      break;
    case 'KeyF':
      if (!e.repeat && started && !isAnyModalOpen() && raceSystem.state === 'idle') {
        toggleEnterExit();
      }
      break;
    case 'KeyX':
      if (!e.repeat) {
        if (raceSystem.state !== 'idle') raceSystem.cancelRace();
        else if (jobsSystem.activeJob) jobsSystem.cancelJob();
        else if (policeSystem.activePatrolJob) policeSystem.cancelPatrolJob();
        else if (towSystem.activeTow) towSystem.cancelTow();
        else if (timeTrialSystem.activeTrial) timeTrialSystem.cancelTrial();
      }
      break;
    case 'KeyL':
      if (!e.repeat && activeVehicle) activeVehicle.cycleLights();
      break;
    case 'KeyQ':
      if (!e.repeat && activeVehicle) activeVehicle.toggleBlinker('left');
      break;
    case 'KeyY':
    case 'KeyZ':
      if (!e.repeat && activeVehicle) activeVehicle.toggleBlinker('right');
      break;
    case 'KeyH':
      if (!e.repeat && activeVehicle) activeVehicle.toggleBlinker('hazard');
      break;
    case 'KeyT':
      dayNight.advanceTime(2);
      break;
    case 'KeyC':
      if (!e.repeat && started && !isAnyModalOpen()) {
        if (activeVehicle) {
          cameraMode = (cameraMode + 1) % 3;
        } else {
          firstPersonOnFoot = !firstPersonOnFoot;
          player.setFirstPerson(firstPersonOnFoot);
          camPitch = firstPersonOnFoot ? 0 : 0.28;
          if (!firstPersonOnFoot && document.pointerLockElement && document.exitPointerLock) {
            document.exitPointerLock();
          }
        }
      }
      break;
    case 'KeyR':
      if (!e.repeat && activeVehicle) activeVehicle.resetUpright();
      break;
  }
});

window.addEventListener('keyup', (e) => {
  switch (e.code) {
    case 'KeyW': case 'ArrowUp': input.forward = false; break;
    case 'KeyS': case 'ArrowDown': input.backward = false; break;
    case 'KeyA': case 'ArrowLeft': input.left = false; break;
    case 'KeyD': case 'ArrowRight': input.right = false; break;
    case 'Space': input.handbrake = false; break;
    case 'ShiftLeft': case 'ShiftRight': input.boost = false; break;
    case 'KeyG': input.refuel = false; break;
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const camPosSmooth = new THREE.Vector3(
  activeVehicle.pos.x + Math.sin(camYaw) * 9.8,
  activeVehicle.pos.y + 4.2,
  activeVehicle.pos.z + Math.cos(camYaw) * 9.8
);
const camLookSmooth = new THREE.Vector3(activeVehicle.pos.x, activeVehicle.pos.y + 1.4, activeVehicle.pos.z);

// Reusable camera temporaries (zero per-frame heap allocations)
const _camFwd = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _camEye = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _camDesiredPos = new THREE.Vector3();
const _camDesiredLook = new THREE.Vector3();

function updateCamera(dt, nowSec) {
  if (activeVehicle) {
    const v = activeVehicle;
    const mouseIdle = nowSec - lastMouseMoveTime > 2.2;
    if (mouseIdle && Math.abs(v.speed) > 2 && cameraMode !== 2) {
      const targetYaw = v.yaw + Math.PI;
      let diff = targetYaw - camYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      camYaw += diff * Math.min(1, dt * 3.5);
    }

    // Subtle FOV punch when Turbo-Boost is active
    const targetFov = v.isBoosting ? 70 : 62;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 7));
      camera.updateProjectionMatrix();
    }

    if (cameraMode === 2) {
      _camFwd.set(Math.sin(v.yaw), 0, Math.cos(v.yaw));
      _camRight.set(Math.cos(v.yaw), 0, -Math.sin(v.yaw));
      const eyeY = v.preset.rideHeight + v.preset.height * 0.48 + 0.36;
      _camEye.copy(v.pos);
      _camEye.y += eyeY;
      _camEye.addScaledVector(_camRight, 0.42).addScaledVector(_camFwd, -0.14);
      _camLook.copy(_camEye).addScaledVector(_camFwd, 28);
      _camLook.y -= 0.6;
      camera.position.copy(_camEye);
      camera.lookAt(_camLook);
      return;
    }

    const baseDist = (cameraMode === 1 ? 14.5 : 9.8) * camDistZoom;
    _camDesiredPos.set(
      v.pos.x + Math.sin(camYaw) * Math.cos(camPitch) * baseDist,
      v.pos.y + Math.sin(camPitch) * baseDist + 1.8,
      v.pos.z + Math.cos(camYaw) * Math.cos(camPitch) * baseDist
    );
    _camDesiredLook.set(v.pos.x, v.pos.y + 1.4, v.pos.z);

    camPosSmooth.lerp(_camDesiredPos, Math.min(1, dt * 10));
    camLookSmooth.lerp(_camDesiredLook, Math.min(1, dt * 14));
    camera.position.copy(camPosSmooth);
    camera.lookAt(camLookSmooth);
  } else if (firstPersonOnFoot) {
    _camEye.set(player.pos.x, player.pos.y + 1.72, player.pos.z);
    _camLook.set(
      _camEye.x - Math.sin(camYaw) * Math.cos(camPitch),
      _camEye.y - Math.sin(camPitch),
      _camEye.z - Math.cos(camYaw) * Math.cos(camPitch)
    );
    camera.position.copy(_camEye);
    camera.lookAt(_camLook);
  } else {
    const baseDist = 5.6 * camDistZoom;
    _camDesiredPos.set(
      player.pos.x + Math.sin(camYaw) * Math.cos(camPitch) * baseDist,
      player.pos.y + Math.sin(camPitch) * baseDist + 1.6,
      player.pos.z + Math.cos(camYaw) * Math.cos(camPitch) * baseDist
    );
    _camDesiredLook.set(player.pos.x, player.pos.y + 1.45, player.pos.z);

    camPosSmooth.lerp(_camDesiredPos, Math.min(1, dt * 12));
    camLookSmooth.lerp(_camDesiredLook, Math.min(1, dt * 16));
    camera.position.copy(camPosSmooth);
    camera.lookAt(camLookSmooth);
  }
}

// Reusable minimap options & HUD dirty-check cache
const _isHouseOwnedFn = (id) => garageSystem.isHouseOwned(id);
const _minimapOpts = {
  garages: GARAGES,
  gasStations: GAS_STATIONS,
  dealer: DEALER_LOC,
  houses: HOUSES,
  isHouseOwned: _isHouseOwnedFn,
  taxiStops: TAXI_STOPS,
  courierHubs: COURIER_HUBS,
  races: RACES,
  timeTrials: TIME_TRIALS,
  policeStation: POLICE_STATION,
  policeCars: policeSystem.patrolCars,
  breakdowns: towSystem.breakdowns,
  collectibles: null,
  nextCheckpoint: null,
  opponents: raceSystem.opponents,
};
const _ownedVehiclesBuf = [];
let _hudLastMoney = -1;
let _hudLastKmh = -1;
let _hudLastPrompt = null;
let _hudLastFuelText = '';
let _hudLastTurboText = '';
let _hudLastIntegrity = -1;
let _hudLastRouteText = '';

let lastTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const nowSec = now * 0.001;

  const isFreeFly = freeFly.active;
  const focusPosPre = isFreeFly ? freeFly.position : (activeVehicle ? activeVehicle.pos : player.pos);
  const nightFactor = dayNight.update(dt, focusPosPre, weatherSystem.isRaining);

  const controlsPaused = !started || isAnyModalOpen() || raceSystem.isFrozenForCountdown() || isFreeFly;
  let currentSurf = null;
  for (const v of vehicles) {
    const isCtrl = !controlsPaused && v === activeVehicle;
    const surf = v.update(dt, isCtrl ? input : null, isCtrl, particles, vehicles, nightFactor, nowSec, weatherSystem.isRaining);
    if (v === activeVehicle) currentSurf = surf;
  }

  // Track distance driven for persistent stats
  if (started && !isFreeFly && activeVehicle && Math.abs(activeVehicle.speed) > 0.5) {
    saveManager.addDistance(Math.abs(activeVehicle.speed) * dt);
  }
  saveManager.update(dt);

  // Live hold-to-refuel at gas stations (key G or holding button in modal)
  gasSystem.updateRefuel(dt, activeVehicle, started && !isFreeFly && input.refuel);

  sound.updateDriving(activeVehicle, input, controlsPaused);

  let playerSpeed = 0;
  if (!activeVehicle) {
    const res = player.update(
      dt,
      !controlsPaused ? input : { forward: false, backward: false, left: false, right: false, handbrake: false, boost: false },
      camYaw,
      vehicles
    );
    if (res) {
      currentSurf = res.surf;
      playerSpeed = res.speed;
    }
  }

  let ffTelemetry = null;
  if (isFreeFly) {
    ffTelemetry = freeFly.update(dt);
  }

  const focusPos = isFreeFly ? freeFly.position : (activeVehicle ? activeVehicle.pos : player.pos);
  const focusYaw = isFreeFly ? freeFly.getHeadingYaw() : (activeVehicle ? activeVehicle.yaw : player.yaw);
  const focusVel = isFreeFly ? freeFly.velocity : (activeVehicle ? activeVehicle.vel : null);
  if (!currentSurf) currentSurf = getSurfaceInfo(focusPos.x, focusPos.z);

  world.update(dt, nightFactor, nowSec, focusPos);
  trafficAndPlanes.update(dt, nightFactor, focusPos, policeSystem.patrolCars);
  policeSystem.update(dt, nightFactor, nowSec, focusPos, activeVehicle, trafficAndPlanes.traffic);
  pedestrians.update(dt, focusPos, focusVel);
  garageSystem.update(dt, nowSec);
  gasSystem.update(dt, nowSec);
  propsSystem.update(dt);
  jobsSystem.update(dt, activeVehicle);
  towSystem.update(dt, nowSec, activeVehicle, particles);
  timeTrialSystem.update(dt, nowSec, activeVehicle);
  collectibleSystem.update(dt, nowSec, focusPos, particles);
  weatherSystem.update(dt, focusPos);
  raceSystem.update(dt, nowSec, activeVehicle);
  particles.update(dt);
  if (!isFreeFly) {
    updateCamera(dt, nowSec);
  }

  // Hide shared job-hud if no job/patrol/tow/time-trial is active
  if (!jobsSystem.activeJob && !policeSystem.activePatrolJob && !towSystem.activeTow && !timeTrialSystem.activeTrial) {
    elJobHud.classList.add('hidden');
  }

  // HUD updates (dirty-checked to avoid redundant DOM/style recalculations)
  if (garageSystem.money !== _hudLastMoney) {
    _hudLastMoney = garageSystem.money;
    elMoney.textContent = garageSystem.money.toLocaleString('de-DE');
  }

  if (ffTelemetry && elFreeFlyTelemetry) {
    const modeTag = ffTelemetry.boost ? ' · BOOST' : ffTelemetry.slow ? ' · FEIN' : '';
    const telStr = `H: ${ffTelemetry.y} m · ${ffTelemetry.speedMultiplier.toFixed(1)}×${modeTag} · X: ${ffTelemetry.x} Z: ${ffTelemetry.z}`;
    if (telStr !== _hudLastFreeFlyTel) {
      _hudLastFreeFlyTel = telStr;
      elFreeFlyTelemetry.textContent = telStr;
    }
  }

  const showCrosshair = started && !isFreeFly && !activeVehicle && firstPersonOnFoot && !isAnyModalOpen();
  elCrosshair.classList.toggle('hidden', !showCrosshair);

  const kmh = isFreeFly && ffTelemetry
    ? ffTelemetry.speedKmh
    : activeVehicle
      ? Math.round(Math.abs(activeVehicle.speed) * 3.6)
      : Math.round(playerSpeed * 3.6);
  if (kmh !== _hudLastKmh) {
    _hudLastKmh = kmh;
    elSpeedVal.textContent = kmh;
    const tachoRatio = Math.min(1, kmh / 300);
    elTachoNeedle.setAttribute('transform', `rotate(${(-135 + tachoRatio * 270).toFixed(1)} 100 100)`);
  }

  // Contextual Interaction Prompts & Crosshair Highlight
  let promptLabel = null;
  if (started && !isFreeFly && !isAnyModalOpen() && raceSystem.state === 'idle') {
    const nearDealer = propsSystem.findNearbyDealer(focusPos);
    const nearHouse = nearDealer ? null : propsSystem.findNearbyHouse(focusPos);
    if (nearDealer) {
      promptLabel = t('dealerPrompt');
    } else if (nearHouse) {
      promptLabel = garageSystem.isHouseOwned(nearHouse.id)
        ? t('houseDoorPrompt', { name: t(`houses.${nearHouse.id}`) })
        : t('houseForSalePrompt', { name: t(`houses.${nearHouse.id}`), price: nearHouse.price.toLocaleString('de-DE') });
    } else if (activeVehicle) {
      const nearGas = gasSystem.findNearbyStation(activeVehicle.pos);
      const nearGarage = nearGas ? null : garageSystem.findNearbyGarage(activeVehicle.pos);
      if (nearGas) {
        promptLabel = t('gasPrompt', { name: t(`gasStations.${nearGas.id}`) });
      } else if (nearGarage) {
        promptLabel = t('garagePrompt', { name: t(`garages.${nearGarage.id}`) });
      } else if (!isAnyActivityActive()) {
        const nearRace = raceSystem.findNearbyRaceStart(activeVehicle.pos);
        const nearTrial = nearRace ? null : timeTrialSystem.findNearbyStart(activeVehicle.pos);
        const nearPolice = nearRace || nearTrial ? null : policeSystem.findNearbyStationPad(activeVehicle.pos);
        const nearTow = nearRace || nearTrial || nearPolice ? null : towSystem.findNearbyBreakdown(activeVehicle.pos);
        const nearTaxi = nearRace || nearTrial || nearPolice || nearTow ? null : jobsSystem.findNearbyTaxi(activeVehicle.pos);
        const nearCourier = nearRace || nearTrial || nearPolice || nearTow || nearTaxi ? null : jobsSystem.findNearbyCourier(activeVehicle.pos);

        if (nearRace) {
          promptLabel = t('racePrompt', { name: t(`races.${nearRace.id}`), prize: nearRace.rewards[0] });
        } else if (nearTrial) {
          const best = saveManager.getTimeTrialBest(nearTrial.id);
          promptLabel = t('timeTrialPrompt', {
            name: t(`timeTrials.${nearTrial.id}`),
            target: nearTrial.targetSec,
            best: best ? `${best.toFixed(1)}s` : '--',
          });
        } else if (nearPolice) {
          promptLabel = t('policePrompt');
        } else if (nearTow) {
          promptLabel = t('towPrompt', { reward: nearTow.spot.reward });
        } else if (nearTaxi) {
          promptLabel = t('taxiPrompt', { name: nearTaxi.name });
        } else if (nearCourier) {
          promptLabel = t('courierPrompt', { name: nearCourier.name });
        }
      }
    } else {
      const nearCar = findNearestVehicle(player.pos, 6.2);
      if (nearCar) promptLabel = t('enterCarPrompt', { name: t(`vehicles.${nearCar.preset.id}`) });
    }
  }

  if (promptLabel !== _hudLastPrompt) {
    _hudLastPrompt = promptLabel;
    if (promptLabel) {
      elPromptText.textContent = promptLabel;
      elPrompt.classList.remove('hidden');
      elCrosshair.classList.add('active');
    } else {
      elPrompt.classList.add('hidden');
      elCrosshair.classList.remove('active');
    }
  }

  if (activeVehicle && !isFreeFly) {
    elVehicleGauges.classList.remove('hidden');

    const fuelPct = Math.round((activeVehicle.fuel / activeVehicle.fuelCapacity) * 100);
    const fuelText = `${fuelPct}% / ${Math.round(activeVehicle.fuel)}L`;
    if (fuelText !== _hudLastFuelText) {
      _hudLastFuelText = fuelText;
      elFuelText.textContent = fuelText;
      elFuelBar.style.width = `${fuelPct}%`;
      elFuelBar.classList.toggle('low', fuelPct <= 25 && fuelPct > 12);
      elFuelBar.classList.toggle('critical', fuelPct <= 12);
    }

    // Turbo-Boost HUD bar & label
    const boostPct = Math.round(activeVehicle.boostCharge * 100);
    const turboText = activeVehicle.isBoosting
      ? `${t('turboActive')} ${boostPct}%`
      : activeVehicle.boostCooldown > 0
        ? `${t('turboCooldown')} ${activeVehicle.boostCooldown.toFixed(1)}s`
        : `${t('turboReady')} ${boostPct}%`;
    if (turboText !== _hudLastTurboText) {
      _hudLastTurboText = turboText;
      elTurboText.textContent = turboText;
      elTurboBar.style.width = `${boostPct}%`;
      elTurboBar.classList.toggle('active', activeVehicle.isBoosting);
      elTurboBar.classList.toggle('cooldown', activeVehicle.boostCooldown > 0);
    }

    const integrity = activeVehicle.getOverallIntegrity();
    if (integrity !== _hudLastIntegrity) {
      _hudLastIntegrity = integrity;
      elIntegrityText.textContent = `${integrity}%`;
      elIntegrityBar.style.width = `${integrity}%`;
      elIntegrityBar.classList.toggle('low', integrity <= 55 && integrity > 25);
      elIntegrityBar.classList.toggle('critical', integrity <= 25);
    }

    const blinkOn = Math.floor(nowSec * 3.8) % 2 === 0;
    const blinkerActive = activeVehicle.blinkerMode !== 'off';
    if (blinkerActive && blinkOn !== lastBlinkerPhase) {
      sound.playBlinkerTick(blinkOn);
    }
    lastBlinkerPhase = blinkOn;
  } else {
    elVehicleGauges.classList.add('hidden');
  }

  // Round Minimap & optional Big World Map (Key M)
  _ownedVehiclesBuf.length = 0;
  for (let i = 0; i < vehicles.length; i++) {
    if (vehicles[i].owned) _ownedVehiclesBuf.push(vehicles[i]);
  }
  _minimapOpts.collectibles = collectibleSystem.getUncollectedPositions();
  _minimapOpts.nextCheckpoint = raceSystem.getNextCheckpoint() || timeTrialSystem.getNextCheckpoint();
  _minimapOpts.opponents = raceSystem.opponents;
  const routeDist = minimap.draw(
    focusPos,
    focusYaw,
    _ownedVehiclesBuf,
    activeVehicle,
    trafficAndPlanes.traffic,
    trafficAndPlanes.planes,
    _minimapOpts,
    bigMapOpen
  );

  const routeLabel = routeDist !== null ? `${t('routeTarget')}: ${routeDist} m` : '';
  if (routeLabel !== _hudLastRouteText) {
    _hudLastRouteText = routeLabel;
    if (routeLabel) {
      elRouteStatus.textContent = routeLabel;
      elRoutePill.classList.remove('hidden');
      elBigMapRouteBadge.textContent = routeLabel;
      elBigMapRouteBadge.classList.remove('hidden');
      elRouteClear.classList.remove('hidden');
    } else {
      elRoutePill.classList.add('hidden');
      elBigMapRouteBadge.classList.add('hidden');
      elRouteClear.classList.add('hidden');
    }
  }

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
