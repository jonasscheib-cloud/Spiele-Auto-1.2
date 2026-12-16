import './style.css';
import * as THREE from 'three';
import { buildWorld } from './worldBuilder.js';
import { getSurfaceInfo, getTerrainHeight } from './worldData.js';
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
scene.fog = new THREE.FogExp2(0x87ceeb, 0.0017);

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.15, 820);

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
const dayNight = new DayNightSystem(scene, 10.5, saveManager.data.preferences.timeSpeed ?? 1);
const particles = new ParticleSystem(scene, 240);
const vehicles = VEHICLE_PRESETS.map((p) => new Vehicle(scene, p));
const player = new PlayerCharacter(scene);
const trafficAndPlanes = new TrafficAndPlanes(scene);
const pedestrians = new PedestrianSystem(scene);
const garageSystem = new GarageSystem(scene, vehicles, saveManager);
const gasSystem = new GasStationSystem(scene, garageSystem);
const raceSystem = new RaceSystem(scene, garageSystem, saveManager);
const minimap = new Minimap(document.getElementById('minimap'), world.buildingPositions, scene);
const jobsSystem = new JobsAndStuntsSystem(scene, garageSystem, minimap, showToast, saveManager);
const policeSystem = new PoliceSystem(scene, garageSystem, minimap, showToast, saveManager);
const towSystem = new TowServiceSystem(scene, garageSystem, minimap, showToast, saveManager);
const timeTrialSystem = new TimeTrialSystem(scene, garageSystem, minimap, showToast, saveManager);
const collectibleSystem = new CollectibleSystem(scene, garageSystem, saveManager, showToast);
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
let carMenuOpen = false;
let settingsOpen = false;
let lastBlinkerPhase = false;

const propsSystem = new PropertiesAndDealerSystem(scene, vehicles, garageSystem, {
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
const elBiome = document.getElementById('biome-badge');
const elSurface = document.getElementById('surface-tag');
const elRainBadge = document.getElementById('rain-badge');
const elTime = document.getElementById('time-display');
const elMode = document.getElementById('mode-display');
const elCollectible = document.getElementById('collectible-display');
const elMoney = document.getElementById('money-display');
const elPrompt = document.getElementById('prompt');
const elPromptText = document.getElementById('prompt-text');
const elVehicleName = document.getElementById('vehicle-name');
const elDrivetrainBadge = document.getElementById('drivetrain-badge');
const elSpeedVal = document.getElementById('speed-value');
const elTachoNeedle = document.getElementById('tacho-needle');
const elTachoArc = document.getElementById('tacho-arc');
const elVehicleGauges = document.getElementById('vehicle-gauges');
const elFuelText = document.getElementById('fuel-text');
const elFuelBar = document.getElementById('fuel-bar');
const elTurboText = document.getElementById('turbo-text');
const elTurboBar = document.getElementById('turbo-bar');
const elIntegrityText = document.getElementById('integrity-text');
const elBlinkL = document.getElementById('blinker-left-ind');
const elBlinkR = document.getElementById('blinker-right-ind');
const elLights = document.getElementById('lights-indicator');
const elMud = document.getElementById('mud-indicator');
const elFuelWarn = document.getElementById('fuel-warning');
const elDamage = document.getElementById('damage-indicator');
const elRouteStatus = document.getElementById('route-status');
const elRouteClear = document.getElementById('route-clear-btn');
const elJobHud = document.getElementById('job-hud');
const startOverlay = document.getElementById('start-overlay');
const startBtn = document.getElementById('start-btn');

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

// Car Menu Elements
const carMenuOverlay = document.getElementById('car-menu-overlay');
const menuLightsBtn = document.getElementById('menu-lights-btn');
const menuLightsState = document.getElementById('menu-lights-state');
const menuBlinkL = document.getElementById('menu-blink-l');
const menuBlinkH = document.getElementById('menu-blink-h');
const menuBlinkR = document.getElementById('menu-blink-r');
const menuDoorsBtn = document.getElementById('menu-doors-btn');
const menuDoorsState = document.getElementById('menu-doors-state');
const menuRepairBtn = document.getElementById('menu-repair-btn');
const menuRepairState = document.getElementById('menu-repair-state');
const spawnVehicleList = document.getElementById('spawn-vehicle-list');

function isAnyModalOpen() {
  return settingsOpen || carMenuOpen || garageSystem.isOpen || gasSystem.isOpen || propsSystem.dealerOpen || propsSystem.houseOpen;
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
  if (carMenuOpen) closeCarMenu();
  if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
  settingsOpen = true;
  renderSettingsUI();
  settingsOverlay.classList.remove('hidden');
}

function closeSettings() {
  settingsOpen = false;
  settingsOverlay.classList.add('hidden');
}

function applyLanguage() {
  document.documentElement.lang = getLang();
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });
  const langLabel = getLang().toUpperCase();
  document.getElementById('lang-btn').textContent = langLabel;
  document.getElementById('start-lang-btn').textContent = langLabel;
  garageSystem.refreshIfOpen();
  gasSystem.refreshIfOpen();
  propsSystem.refreshIfOpen();
  if (carMenuOpen) renderCarMenu();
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

document.getElementById('lang-btn').addEventListener('click', (e) => { cycleLang(); e.currentTarget.blur(); });
document.getElementById('start-lang-btn').addEventListener('click', (e) => { cycleLang(); e.currentTarget.blur(); });
document.getElementById('settings-btn').addEventListener('click', (e) => { openSettings(); e.currentTarget.blur(); });
document.getElementById('start-settings-btn').addEventListener('click', (e) => { openSettings(); e.currentTarget.blur(); });
document.getElementById('settings-close').addEventListener('click', closeSettings);
document.getElementById('settings-x').addEventListener('click', closeSettings);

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

function getTargetVehicleForMenu() {
  if (activeVehicle) return activeVehicle;
  return findNearestVehicle(player.pos, 15) || vehicles.find((v) => garageSystem.isVehicleOwned(v.preset.id)) || vehicles[0];
}

function getLightLabel(v) {
  if (v.parts.headlights.detached) return t('lightBroken');
  if (v.lightMode === 2) return t('lightHigh');
  if (v.lightMode === 1) return t('lightLow');
  return t('lightOff');
}

function renderCarMenu() {
  const v = getTargetVehicleForMenu();
  menuLightsState.textContent = getLightLabel(v);
  menuDoorsState.textContent = v.doorsOpen ? t('doorsOpen') : t('doorsClosed');
  const integrity = v.getOverallIntegrity();
  menuRepairState.textContent = integrity < 100 ? `${integrity}%` : t('repairFree');

  menuBlinkL.classList.toggle('active', v.blinkerMode === 'left');
  menuBlinkR.classList.toggle('active', v.blinkerMode === 'right');
  menuBlinkH.classList.toggle('active', v.blinkerMode === 'hazard');

  spawnVehicleList.innerHTML = '';
  for (const veh of vehicles) {
    const owned = garageSystem.isVehicleOwned(veh.preset.id);
    const btn = document.createElement('button');
    btn.className = 'spawn-car-btn' + (owned ? '' : ' locked');
    btn.disabled = !owned;
    btn.textContent = owned
      ? `${t(`vehicles.${veh.preset.id}`)} (${veh.preset.drivetrain})`
      : `🔒 ${t(`vehicles.${veh.preset.id}`)} (${t('lockedDealerHint')})`;
    if (owned) {
      btn.addEventListener('click', () => {
        const refPos = activeVehicle ? activeVehicle.pos : player.pos;
        veh.spawnOnNearestRoad(refPos);
        activeVehicle = veh;
        player.hide();
        closeCarMenu();
      });
    }
    spawnVehicleList.appendChild(btn);
  }
}

function openCarMenu() {
  if (!started || garageSystem.isOpen || gasSystem.isOpen || propsSystem.dealerOpen || propsSystem.houseOpen) return;
  if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
  carMenuOpen = true;
  renderCarMenu();
  carMenuOverlay.classList.remove('hidden');
}

function closeCarMenu() {
  carMenuOpen = false;
  carMenuOverlay.classList.add('hidden');
}

menuLightsBtn.addEventListener('click', () => { getTargetVehicleForMenu().cycleLights(); renderCarMenu(); });
menuBlinkL.addEventListener('click', () => { getTargetVehicleForMenu().toggleBlinker('left'); renderCarMenu(); });
menuBlinkR.addEventListener('click', () => { getTargetVehicleForMenu().toggleBlinker('right'); renderCarMenu(); });
menuBlinkH.addEventListener('click', () => { getTargetVehicleForMenu().toggleBlinker('hazard'); renderCarMenu(); });
menuDoorsBtn.addEventListener('click', () => { getTargetVehicleForMenu().toggleDoors(); renderCarMenu(); });
menuRepairBtn.addEventListener('click', () => { getTargetVehicleForMenu().repairAll(); sound.playRepair(); renderCarMenu(); });

document.getElementById('car-menu-btn').addEventListener('click', (e) => { openCarMenu(); e.currentTarget.blur(); });
document.getElementById('car-menu-close').addEventListener('click', closeCarMenu);
document.getElementById('car-menu-x').addEventListener('click', closeCarMenu);

document.getElementById('spawn-road-btn').addEventListener('click', (e) => {
  const v = getTargetVehicleForMenu();
  const refPos = activeVehicle ? activeVehicle.pos : player.pos;
  v.spawnOnNearestRoad(refPos);
  activeVehicle = v;
  player.hide();
  e.currentTarget.blur();
});

document.getElementById('toggle-help').addEventListener('click', (e) => {
  document.getElementById('controls-body').classList.toggle('collapsed');
  e.currentTarget.blur();
});

startBtn.addEventListener('click', () => {
  started = true;
  startOverlay.style.display = 'none';
  startBtn.blur();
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
  if (!started || isAnyModalOpen()) return;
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
  if (!started || isAnyModalOpen()) return;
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
    if (!started || isAnyModalOpen()) return;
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
      else if (carMenuOpen) closeCarMenu();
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
  switch (e.code) {
    case 'KeyW': case 'ArrowUp': input.forward = true; break;
    case 'KeyS': case 'ArrowDown': input.backward = true; break;
    case 'KeyA': case 'ArrowLeft': input.left = true; break;
    case 'KeyD': case 'ArrowRight': input.right = true; break;
    case 'Space': input.handbrake = true; break;
    case 'ShiftLeft': case 'ShiftRight': input.boost = true; break;
    case 'KeyG': input.refuel = true; break;
    case 'KeyV':
      if (!e.repeat && started && !activeVehicle && !isAnyModalOpen()) {
        firstPersonOnFoot = !firstPersonOnFoot;
        player.setFirstPerson(firstPersonOnFoot);
        camPitch = firstPersonOnFoot ? 0 : 0.28;
        if (!firstPersonOnFoot && document.pointerLockElement && document.exitPointerLock) {
          document.exitPointerLock();
        }
      }
      break;
    case 'KeyN':
      if (!e.repeat && started) weatherSystem.toggleRain();
      break;
    case 'KeyM':
      if (!e.repeat && started) {
        if (carMenuOpen) closeCarMenu();
        else openCarMenu();
      }
      break;
    case 'KeyE':
      if (!e.repeat && started) {
        if (carMenuOpen) { closeCarMenu(); break; }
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
      if (!e.repeat) cameraMode = (cameraMode + 1) % 3;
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

const camPosSmooth = new THREE.Vector3(-40, 8, -32);
const camLookSmooth = new THREE.Vector3(-32, 2, -32);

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
      const fwd = new THREE.Vector3(Math.sin(v.yaw), 0, Math.cos(v.yaw));
      const right = new THREE.Vector3(Math.cos(v.yaw), 0, -Math.sin(v.yaw));
      const eyeY = v.preset.rideHeight + v.preset.height * 0.48 + 0.36;
      const eyePos = v.pos
        .clone()
        .add(new THREE.Vector3(0, eyeY, 0))
        .addScaledVector(right, 0.42)
        .addScaledVector(fwd, -0.14);
      const look = eyePos.clone().addScaledVector(fwd, 28).add(new THREE.Vector3(0, -0.6, 0));
      camera.position.copy(eyePos);
      camera.lookAt(look);
      return;
    }

    const baseDist = (cameraMode === 1 ? 14.5 : 9.8) * camDistZoom;
    const desiredPos = new THREE.Vector3(
      v.pos.x + Math.sin(camYaw) * Math.cos(camPitch) * baseDist,
      v.pos.y + Math.sin(camPitch) * baseDist + 1.8,
      v.pos.z + Math.cos(camYaw) * Math.cos(camPitch) * baseDist
    );
    const desiredLook = new THREE.Vector3(v.pos.x, v.pos.y + 1.4, v.pos.z);

    camPosSmooth.lerp(desiredPos, Math.min(1, dt * 10));
    camLookSmooth.lerp(desiredLook, Math.min(1, dt * 14));
    camera.position.copy(camPosSmooth);
    camera.lookAt(camLookSmooth);
  } else if (firstPersonOnFoot) {
    const eyePos = new THREE.Vector3(player.pos.x, player.pos.y + 1.72, player.pos.z);
    const lookDir = new THREE.Vector3(
      -Math.sin(camYaw) * Math.cos(camPitch),
      -Math.sin(camPitch),
      -Math.cos(camYaw) * Math.cos(camPitch)
    );
    camera.position.copy(eyePos);
    camera.lookAt(eyePos.clone().add(lookDir));
  } else {
    const baseDist = 5.6 * camDistZoom;
    const desiredPos = new THREE.Vector3(
      player.pos.x + Math.sin(camYaw) * Math.cos(camPitch) * baseDist,
      player.pos.y + Math.sin(camPitch) * baseDist + 1.6,
      player.pos.z + Math.cos(camYaw) * Math.cos(camPitch) * baseDist
    );
    const desiredLook = new THREE.Vector3(player.pos.x, player.pos.y + 1.45, player.pos.z);

    camPosSmooth.lerp(desiredPos, Math.min(1, dt * 12));
    camLookSmooth.lerp(desiredLook, Math.min(1, dt * 16));
    camera.position.copy(camPosSmooth);
    camera.lookAt(camLookSmooth);
  }
}

let lastTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const nowSec = now * 0.001;

  const focusPosPre = activeVehicle ? activeVehicle.pos : player.pos;
  const nightFactor = dayNight.update(dt, focusPosPre, weatherSystem.isRaining);
  elTime.textContent = dayNight.getFormattedTime();

  const controlsPaused = !started || isAnyModalOpen() || raceSystem.isFrozenForCountdown();
  let currentSurf = null;
  for (const v of vehicles) {
    const isCtrl = !controlsPaused && v === activeVehicle;
    const surf = v.update(dt, isCtrl ? input : null, isCtrl, particles, vehicles, nightFactor, nowSec, weatherSystem.isRaining);
    if (v === activeVehicle) currentSurf = surf;
  }

  // Track distance driven for persistent stats
  if (started && activeVehicle && Math.abs(activeVehicle.speed) > 0.5) {
    saveManager.addDistance(Math.abs(activeVehicle.speed) * dt);
  }
  saveManager.update(dt);

  // Live hold-to-refuel at gas stations (key G or holding button in modal)
  gasSystem.updateRefuel(dt, activeVehicle, started && input.refuel);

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

  const focusPos = activeVehicle ? activeVehicle.pos : player.pos;
  const focusYaw = activeVehicle ? activeVehicle.yaw : player.yaw;
  const focusVel = activeVehicle ? activeVehicle.vel : null;
  if (!currentSurf) currentSurf = getSurfaceInfo(focusPos.x, focusPos.z);

  world.update(dt, nightFactor, nowSec);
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
  updateCamera(dt, nowSec);

  // Hide shared job-hud if no job/patrol/tow/time-trial is active
  if (!jobsSystem.activeJob && !policeSystem.activePatrolJob && !towSystem.activeTow && !timeTrialSystem.activeTrial) {
    elJobHud.classList.add('hidden');
  }

  // HUD updates
  elBiome.textContent = t(`biomes.${currentSurf.biomeKey}`);
  elBiome.style.background = currentSurf.badgeColor;
  elSurface.textContent = t(`surfaces.${currentSurf.surfaceKey}`);
  elRainBadge.classList.toggle('hidden', !weatherSystem.isRaining);
  elCollectible.textContent = `★ ${collectibleSystem.getCollectedCount()}/${TOTAL_COLLECTIBLES}`;
  elMoney.textContent = `${garageSystem.money.toLocaleString('de-DE')} €`;
  elMud.classList.toggle('hidden', !currentSurf.isMud);

  const showCrosshair = started && !activeVehicle && firstPersonOnFoot && !isAnyModalOpen();
  elCrosshair.classList.toggle('hidden', !showCrosshair);

  const kmh = activeVehicle
    ? Math.round(Math.abs(activeVehicle.speed) * 3.6)
    : Math.round(playerSpeed * 3.6);
  elSpeedVal.textContent = kmh;

  const tachoRatio = Math.min(1, kmh / 260);
  elTachoNeedle.setAttribute('transform', `rotate(${(-90 + tachoRatio * 180).toFixed(1)} 90 92)`);
  elTachoArc.setAttribute('stroke-dashoffset', (220 * (1 - tachoRatio)).toFixed(1));
  elTachoArc.setAttribute('stroke', tachoRatio > 0.78 ? '#ef4444' : tachoRatio > 0.48 ? '#facc15' : '#38bdf8');

  // Contextual Interaction Prompts & Crosshair Highlight
  let promptLabel = null;
  if (started && !isAnyModalOpen() && raceSystem.state === 'idle') {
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

  if (promptLabel) {
    elPromptText.textContent = promptLabel;
    elPrompt.classList.remove('hidden');
    elCrosshair.classList.add('active');
  } else {
    elPrompt.classList.add('hidden');
    elCrosshair.classList.remove('active');
  }

  if (activeVehicle) {
    elMode.textContent = t('inVehicle');
    elVehicleName.textContent = t(`vehicles.${activeVehicle.preset.id}`);
    elDrivetrainBadge.textContent = activeVehicle.preset.drivetrain || 'AWD';
    elDrivetrainBadge.className = 'drive-pill ' + (activeVehicle.preset.drivetrain || 'AWD').toLowerCase();
    elDrivetrainBadge.classList.remove('hidden');
    elVehicleGauges.classList.remove('hidden');

    const fuelPct = Math.round((activeVehicle.fuel / activeVehicle.fuelCapacity) * 100);
    elFuelText.textContent = `${fuelPct}% (${Math.round(activeVehicle.fuel)}L)`;
    elFuelBar.style.width = `${fuelPct}%`;
    elFuelBar.classList.toggle('low', fuelPct <= 25 && fuelPct > 12);
    elFuelBar.classList.toggle('critical', fuelPct <= 12);

    // Turbo-Boost HUD bar & cooldown label
    const boostPct = Math.round(activeVehicle.boostCharge * 100);
    elTurboBar.style.width = `${boostPct}%`;
    elTurboBar.classList.toggle('active', activeVehicle.isBoosting);
    elTurboBar.classList.toggle('cooldown', activeVehicle.boostCooldown > 0);
    if (activeVehicle.isBoosting) {
      elTurboText.textContent = `${t('turboActive')} ${boostPct}%`;
    } else if (activeVehicle.boostCooldown > 0) {
      elTurboText.textContent = `${t('turboCooldown')} (${activeVehicle.boostCooldown.toFixed(1)}s)`;
    } else {
      elTurboText.textContent = `${t('turboReady')} (${boostPct}%)`;
    }

    if (activeVehicle.fuel <= 0) {
      elFuelWarn.textContent = t('emptyFuel');
      elFuelWarn.classList.remove('hidden');
    } else if (fuelPct <= 15) {
      elFuelWarn.textContent = t('lowFuel');
      elFuelWarn.classList.remove('hidden');
    } else {
      elFuelWarn.classList.add('hidden');
    }

    elIntegrityText.textContent = `${activeVehicle.getOverallIntegrity()}%`;

    const blinkOn = Math.floor(nowSec * 3.8) % 2 === 0;
    const blinkerActive = activeVehicle.blinkerMode !== 'off';
    if (blinkerActive && blinkOn !== lastBlinkerPhase) {
      sound.playBlinkerTick(blinkOn);
    }
    lastBlinkerPhase = blinkOn;
    elBlinkL.classList.toggle('on', blinkOn && (activeVehicle.blinkerMode === 'left' || activeVehicle.blinkerMode === 'hazard'));
    elBlinkR.classList.toggle('on', blinkOn && (activeVehicle.blinkerMode === 'right' || activeVehicle.blinkerMode === 'hazard'));

    elLights.textContent = getLightLabel(activeVehicle);
    elLights.classList.toggle('active', activeVehicle.lightMode === 1 && !activeVehicle.parts.headlights.detached);
    elLights.classList.toggle('highbeam', activeVehicle.lightMode === 2 && !activeVehicle.parts.headlights.detached);
    elLights.classList.toggle('danger', activeVehicle.parts.headlights.detached);
    elLights.classList.remove('hidden');
    elDamage.classList.toggle('hidden', !activeVehicle.engineDamaged);
  } else {
    elMode.textContent = firstPersonOnFoot ? t('onFootFP') : t('onFoot');
    elVehicleName.textContent = t('onFoot');
    elDrivetrainBadge.classList.add('hidden');
    elVehicleGauges.classList.add('hidden');
    elLights.classList.add('hidden');
    elFuelWarn.classList.add('hidden');
    elDamage.classList.add('hidden');
    elBlinkL.classList.remove('on');
    elBlinkR.classList.remove('on');
  }

  // Minimap with ALL icons (including Police Station, Patrol Cars, Breakdowns, Time Trials & Collectibles)
  const routeDist = minimap.draw(focusPos, focusYaw, vehicles.filter((v) => v.owned), activeVehicle, trafficAndPlanes.traffic, trafficAndPlanes.planes, {
    garages: GARAGES,
    gasStations: GAS_STATIONS,
    dealer: DEALER_LOC,
    houses: HOUSES,
    isHouseOwned: (id) => garageSystem.isHouseOwned(id),
    taxiStops: TAXI_STOPS,
    courierHubs: COURIER_HUBS,
    races: RACES,
    timeTrials: TIME_TRIALS,
    policeStation: POLICE_STATION,
    policeCars: policeSystem.patrolCars,
    breakdowns: towSystem.breakdowns,
    collectibles: collectibleSystem.getUncollectedPositions(),
    nextCheckpoint: raceSystem.getNextCheckpoint() || timeTrialSystem.getNextCheckpoint(),
    opponents: raceSystem.opponents,
  });
  if (routeDist !== null) {
    elRouteStatus.textContent = `${t('routeDist')}: ${routeDist} m`;
    elRouteClear.classList.remove('hidden');
  } else {
    elRouteStatus.textContent = t('routeHint');
    elRouteClear.classList.add('hidden');
  }

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
