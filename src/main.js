import * as THREE from 'three';
import { buildWorld } from './worldBuilder.js';
import { getSurfaceInfo } from './worldData.js';
import { Vehicle, VEHICLE_PRESETS, ParticleSystem } from './vehicles.js';
import { PlayerCharacter } from './player.js';
import { TrafficAndPlanes } from './trafficAndPlanes.js';
import { Minimap } from './minimap.js';
import { GarageSystem, GARAGES } from './garageAndUpgrades.js';
import { GasStationSystem, GAS_STATIONS } from './gasStations.js';
import { RaceSystem, RACES } from './races.js';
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

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.25, 820);

// Lighting (Day/Night Cycle)
const hemiLight = new THREE.HemisphereLight(0xbbe1ff, 0x3b4d3b, 0.9);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff5dc, 1.6);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 10;
sunLight.shadow.camera.far = 290;
const dShadow = 95;
sunLight.shadow.camera.left = -dShadow;
sunLight.shadow.camera.right = dShadow;
sunLight.shadow.camera.top = dShadow;
sunLight.shadow.camera.bottom = -dShadow;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);
scene.add(sunLight.target);

const sunOrb = new THREE.Mesh(
  new THREE.SphereGeometry(14, 16, 16),
  new THREE.MeshBasicMaterial({ color: 0xfff3b0 })
);
scene.add(sunOrb);

const moonOrb = new THREE.Mesh(
  new THREE.SphereGeometry(9, 16, 16),
  new THREE.MeshBasicMaterial({ color: 0xe2e8f0 })
);
scene.add(moonOrb);

// Build World, 5 New Vehicles, Player, Traffic, Garages, Gas Stations, Races, Minimap
const world = buildWorld(scene);
const particles = new ParticleSystem(scene, 200);
const vehicles = VEHICLE_PRESETS.map((p) => new Vehicle(scene, p));
const player = new PlayerCharacter(scene);
const trafficAndPlanes = new TrafficAndPlanes(scene);
const garageSystem = new GarageSystem(scene, vehicles);
const gasSystem = new GasStationSystem(scene, garageSystem);
const raceSystem = new RaceSystem(scene, garageSystem);
const minimap = new Minimap(document.getElementById('minimap'), world.buildingPositions, scene);

// Game state
let activeVehicle = vehicles[0]; // Start in the new Sportwagen!
let timeOfDay = 10.5;
let cameraMode = 0;
let started = false;
let carMenuOpen = false;
let settingsOpen = false;
let lastBlinkerPhase = false;

// Mouse camera orbit state (free cursor + drag on canvas)
let camYaw = activeVehicle.yaw + Math.PI;
let camPitch = 0.3;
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
};

// HUD Elements
const elBiome = document.getElementById('biome-badge');
const elSurface = document.getElementById('surface-tag');
const elTime = document.getElementById('time-display');
const elMode = document.getElementById('mode-display');
const elMoney = document.getElementById('money-display');
const elPrompt = document.getElementById('prompt');
const elPromptText = document.getElementById('prompt-text');
const elVehicleName = document.getElementById('vehicle-name');
const elSpeedVal = document.getElementById('speed-value');
const elTachoNeedle = document.getElementById('tacho-needle');
const elTachoArc = document.getElementById('tacho-arc');
const elVehicleGauges = document.getElementById('vehicle-gauges');
const elFuelText = document.getElementById('fuel-text');
const elFuelBar = document.getElementById('fuel-bar');
const elIntegrityText = document.getElementById('integrity-text');
const elBlinkL = document.getElementById('blinker-left-ind');
const elBlinkR = document.getElementById('blinker-right-ind');
const elLights = document.getElementById('lights-indicator');
const elMud = document.getElementById('mud-indicator');
const elFuelWarn = document.getElementById('fuel-warning');
const elDamage = document.getElementById('damage-indicator');
const elRouteStatus = document.getElementById('route-status');
const elRouteClear = document.getElementById('route-clear-btn');
const startOverlay = document.getElementById('start-overlay');
const startBtn = document.getElementById('start-btn');

// Settings Modal Elements
const settingsOverlay = document.getElementById('settings-overlay');
const audioToggleBtn = document.getElementById('audio-toggle-btn');
const audioToggleState = document.getElementById('audio-toggle-state');
const volMaster = document.getElementById('vol-master');
const volMasterVal = document.getElementById('vol-master-val');
const volEngine = document.getElementById('vol-engine');
const volEngineVal = document.getElementById('vol-engine-val');
const volSfx = document.getElementById('vol-sfx');
const volSfxVal = document.getElementById('vol-sfx-val');
const langOptBtns = [
  document.getElementById('lang-opt-de'),
  document.getElementById('lang-opt-en'),
  document.getElementById('lang-opt-fr'),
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

function renderSettingsUI() {
  const curLang = getLang();
  for (const btn of langOptBtns) {
    btn.classList.toggle('active', btn.getAttribute('data-lang') === curLang);
  }
  const s = sound.settings;
  audioToggleState.textContent = s.enabled ? t('soundOn') : t('soundOff');
  volMaster.value = Math.round(s.master * 100);
  volMasterVal.textContent = `${volMaster.value}%`;
  volEngine.value = Math.round(s.engine * 100);
  volEngineVal.textContent = `${volEngine.value}%`;
  volSfx.value = Math.round(s.sfx * 100);
  volSfxVal.textContent = `${volSfx.value}%`;
}

function openSettings() {
  if (garageSystem.isOpen || gasSystem.isOpen) return;
  if (carMenuOpen) closeCarMenu();
  settingsOpen = true;
  renderSettingsUI();
  settingsOverlay.classList.remove('hidden');
}

function closeSettings() {
  settingsOpen = false;
  settingsOverlay.classList.add('hidden');
}

// Apply DE / EN / FR translations across all static [data-i18n] nodes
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
  if (carMenuOpen) renderCarMenu();
  if (settingsOpen) renderSettingsUI();
}

onLangChange(applyLanguage);
applyLanguage();

// Unlock Web Audio + subtle UI click sound on button presses
document.addEventListener('click', (e) => {
  sound.unlock();
  if (e.target && e.target.closest('button')) {
    sound.playUiClick();
  }
});

document.getElementById('lang-btn').addEventListener('click', (e) => {
  cycleLang();
  e.currentTarget.blur();
});
document.getElementById('start-lang-btn').addEventListener('click', (e) => {
  cycleLang();
  e.currentTarget.blur();
});
document.getElementById('settings-btn').addEventListener('click', (e) => {
  openSettings();
  e.currentTarget.blur();
});
document.getElementById('start-settings-btn').addEventListener('click', (e) => {
  openSettings();
  e.currentTarget.blur();
});
document.getElementById('settings-close').addEventListener('click', closeSettings);
document.getElementById('settings-x').addEventListener('click', closeSettings);

for (const btn of langOptBtns) {
  btn.addEventListener('click', () => {
    setLang(btn.getAttribute('data-lang'));
  });
}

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

elRouteClear.addEventListener('click', (e) => {
  minimap.clearRoute();
  e.currentTarget.blur();
});

function getTargetVehicleForMenu() {
  if (activeVehicle) return activeVehicle;
  return findNearestVehicle(player.pos, 15) || vehicles[0];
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
    const btn = document.createElement('button');
    btn.className = 'spawn-car-btn';
    btn.textContent = t(`vehicles.${veh.preset.id}`);
    btn.addEventListener('click', () => {
      const refPos = activeVehicle ? activeVehicle.pos : player.pos;
      veh.spawnOnNearestRoad(refPos);
      activeVehicle = veh;
      player.hide();
      closeCarMenu();
    });
    spawnVehicleList.appendChild(btn);
  }
}

function openCarMenu() {
  if (!started || garageSystem.isOpen || gasSystem.isOpen) return;
  carMenuOpen = true;
  renderCarMenu();
  carMenuOverlay.classList.remove('hidden');
}

function closeCarMenu() {
  carMenuOpen = false;
  carMenuOverlay.classList.add('hidden');
}

menuLightsBtn.addEventListener('click', () => {
  const v = getTargetVehicleForMenu();
  v.cycleLights();
  renderCarMenu();
});

menuBlinkL.addEventListener('click', () => {
  getTargetVehicleForMenu().toggleBlinker('left');
  renderCarMenu();
});

menuBlinkR.addEventListener('click', () => {
  getTargetVehicleForMenu().toggleBlinker('right');
  renderCarMenu();
});

menuBlinkH.addEventListener('click', () => {
  getTargetVehicleForMenu().toggleBlinker('hazard');
  renderCarMenu();
});

menuDoorsBtn.addEventListener('click', () => {
  getTargetVehicleForMenu().toggleDoors();
  renderCarMenu();
});

menuRepairBtn.addEventListener('click', () => {
  getTargetVehicleForMenu().repairAll();
  sound.playRepair();
  renderCarMenu();
});

document.getElementById('car-menu-btn').addEventListener('click', (e) => {
  openCarMenu();
  e.currentTarget.blur();
});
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

canvas.addEventListener('mousedown', (e) => {
  if (!started || garageSystem.isOpen || gasSystem.isOpen || carMenuOpen) return;
  isDraggingMouse = true;
  lastDragX = e.clientX;
  lastDragY = e.clientY;
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('mouseup', () => {
  isDraggingMouse = false;
});

window.addEventListener('mousemove', (e) => {
  if (!started || garageSystem.isOpen || gasSystem.isOpen || carMenuOpen) return;
  if (isDraggingMouse) {
    const dx = e.clientX - lastDragX;
    const dy = e.clientY - lastDragY;
    lastDragX = e.clientX;
    lastDragY = e.clientY;
    camYaw -= dx * 0.005;
    camPitch = THREE.MathUtils.clamp(camPitch + dy * 0.004, 0.06, 1.15);
    lastMouseMoveTime = performance.now() * 0.001;
  }
});

window.addEventListener(
  'wheel',
  (e) => {
    if (!started || garageSystem.isOpen || gasSystem.isOpen || carMenuOpen) return;
    camDistZoom = THREE.MathUtils.clamp(camDistZoom + e.deltaY * 0.0008, 0.65, 1.7);
  },
  { passive: true }
);

function findNearestVehicle(pos, maxDist = 5.5) {
  let best = null;
  let bestD = maxDist;
  for (const v of vehicles) {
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
      else openSettings();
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
          const nearRace = raceSystem.findNearbyRaceStart(activeVehicle.pos);
          if (nearRace) {
            raceSystem.startRace(nearRace, activeVehicle);
            break;
          }
        }
        if (raceSystem.state === 'idle') toggleEnterExit();
      }
      break;
    case 'KeyF':
      if (!e.repeat && started && !garageSystem.isOpen && !gasSystem.isOpen && !carMenuOpen && raceSystem.state === 'idle') {
        toggleEnterExit();
      }
      break;
    case 'KeyX':
      if (!e.repeat && raceSystem.state !== 'idle') raceSystem.cancelRace();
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
      timeOfDay = (timeOfDay + 2) % 24;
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
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Day/Night sky
const skyDay = new THREE.Color(0x7cc4f5);
const skySunset = new THREE.Color(0xf08c55);
const skyNight = new THREE.Color(0x0b132b);
const tmpSky = new THREE.Color();

function updateDayNight(dt, focusPos) {
  timeOfDay = (timeOfDay + dt * 0.1) % 24;
  const sunAngle = ((timeOfDay - 6) / 24) * Math.PI * 2;
  const sunY = Math.sin(sunAngle);
  const sunX = Math.cos(sunAngle);

  const sunDist = 155;
  sunLight.position.set(
    focusPos.x + sunX * sunDist,
    Math.max(14, Math.abs(sunY) * sunDist),
    focusPos.z + 60
  );
  sunLight.target.position.copy(focusPos);

  sunOrb.position.set(focusPos.x + sunX * 360, sunY * 290, focusPos.z - 140);
  moonOrb.position.set(focusPos.x - sunX * 360, -sunY * 290, focusPos.z - 140);

  const dayFactor = THREE.MathUtils.clamp((sunY + 0.15) / 0.55, 0, 1);
  const nightFactor = 1 - dayFactor;
  const sunsetFactor = THREE.MathUtils.clamp(1 - Math.abs(sunY) * 3.8, 0, 1);

  tmpSky.copy(skyNight).lerp(skyDay, dayFactor).lerp(skySunset, sunsetFactor * 0.65);
  scene.background.copy(tmpSky);
  scene.fog.color.copy(tmpSky);

  sunLight.intensity = 0.25 + dayFactor * 1.48;
  sunLight.color.setHex(dayFactor > 0.25 ? 0xfff4d6 : 0x93c5fd);
  hemiLight.intensity = 0.26 + dayFactor * 0.72;

  const hh = Math.floor(timeOfDay);
  const mm = Math.floor((timeOfDay - hh) * 60);
  elTime.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;

  return nightFactor;
}

const camPosSmooth = new THREE.Vector3(-40, 8, -32);
const camLookSmooth = new THREE.Vector3(-28, 2, -32);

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

    if (cameraMode === 2) {
      const fwd = new THREE.Vector3(Math.sin(v.yaw), 0, Math.cos(v.yaw));
      const desired = v.pos.clone().add(new THREE.Vector3(0, v.preset.height + 0.65, 0)).addScaledVector(fwd, 0.3);
      const look = desired.clone().addScaledVector(fwd, 25);
      camera.position.copy(desired);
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
  const nightFactor = updateDayNight(dt, focusPosPre);

  const controlsPaused =
    !started || settingsOpen || garageSystem.isOpen || gasSystem.isOpen || carMenuOpen || raceSystem.isFrozenForCountdown();
  let currentSurf = null;
  for (const v of vehicles) {
    const isCtrl = !controlsPaused && v === activeVehicle;
    const surf = v.update(dt, isCtrl ? input : null, isCtrl, particles, vehicles, nightFactor, nowSec);
    if (v === activeVehicle) currentSurf = surf;
  }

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

  if (!currentSurf) currentSurf = getSurfaceInfo(focusPos.x, focusPos.z);

  world.update(dt, nightFactor, nowSec);
  trafficAndPlanes.update(dt, nightFactor, focusPos);
  garageSystem.update(dt, nowSec);
  gasSystem.update(dt, nowSec);
  raceSystem.update(dt, nowSec, activeVehicle);
  particles.update(dt);
  updateCamera(dt, nowSec);

  // HUD updates
  elBiome.textContent = t(`biomes.${currentSurf.biomeKey}`);
  elBiome.style.background = currentSurf.badgeColor;
  elSurface.textContent = t(`surfaces.${currentSurf.surfaceKey}`);
  elMoney.textContent = `${garageSystem.money.toLocaleString('de-DE')} €`;
  elMud.classList.toggle('hidden', !currentSurf.isMud);

  const kmh = activeVehicle
    ? Math.round(Math.abs(activeVehicle.speed) * 3.6)
    : Math.round(playerSpeed * 3.6);
  elSpeedVal.textContent = kmh;

  const tachoRatio = Math.min(1, kmh / 260);
  elTachoNeedle.setAttribute('transform', `rotate(${(-90 + tachoRatio * 180).toFixed(1)} 90 92)`);
  elTachoArc.setAttribute('stroke-dashoffset', (220 * (1 - tachoRatio)).toFixed(1));
  elTachoArc.setAttribute('stroke', tachoRatio > 0.78 ? '#ef4444' : tachoRatio > 0.48 ? '#facc15' : '#38bdf8');

  if (activeVehicle) {
    elMode.textContent = t('inVehicle');
    elVehicleName.textContent = t(`vehicles.${activeVehicle.preset.id}`);
    elVehicleGauges.classList.remove('hidden');

    // Fuel gauge
    const fuelPct = Math.round((activeVehicle.fuel / activeVehicle.fuelCapacity) * 100);
    elFuelText.textContent = `${fuelPct}% (${Math.round(activeVehicle.fuel)}L)`;
    elFuelBar.style.width = `${fuelPct}%`;
    elFuelBar.classList.toggle('low', fuelPct <= 25 && fuelPct > 12);
    elFuelBar.classList.toggle('critical', fuelPct <= 12);

    if (activeVehicle.fuel <= 0) {
      elFuelWarn.textContent = t('emptyFuel');
      elFuelWarn.classList.remove('hidden');
    } else if (fuelPct <= 15) {
      elFuelWarn.textContent = t('lowFuel');
      elFuelWarn.classList.remove('hidden');
    } else {
      elFuelWarn.classList.add('hidden');
    }

    // Integrity readout
    elIntegrityText.textContent = `${activeVehicle.getOverallIntegrity()}%`;

    // Blinker arrows in HUD + relay tick sound
    const blinkOn = Math.floor(nowSec * 3.8) % 2 === 0;
    const blinkerActive = activeVehicle.blinkerMode !== 'off';
    if (blinkerActive && blinkOn !== lastBlinkerPhase) {
      sound.playBlinkerTick(blinkOn);
    }
    lastBlinkerPhase = blinkOn;
    elBlinkL.classList.toggle('on', blinkOn && (activeVehicle.blinkerMode === 'left' || activeVehicle.blinkerMode === 'hazard'));
    elBlinkR.classList.toggle('on', blinkOn && (activeVehicle.blinkerMode === 'right' || activeVehicle.blinkerMode === 'hazard'));

    // Headlights pill
    elLights.textContent = getLightLabel(activeVehicle);
    elLights.classList.toggle('active', activeVehicle.lightMode === 1 && !activeVehicle.parts.headlights.detached);
    elLights.classList.toggle('highbeam', activeVehicle.lightMode === 2 && !activeVehicle.parts.headlights.detached);
    elLights.classList.toggle('danger', activeVehicle.parts.headlights.detached);
    elLights.classList.remove('hidden');

    elDamage.classList.toggle('hidden', !activeVehicle.engineDamaged);

    // Contextual E-prompt (Gas Station > Garage > Race Start)
    if (!garageSystem.isOpen && !gasSystem.isOpen && !carMenuOpen && raceSystem.state === 'idle') {
      const nearGas = gasSystem.findNearbyStation(activeVehicle.pos);
      const nearGarage = nearGas ? null : garageSystem.findNearbyGarage(activeVehicle.pos);
      const nearRace = nearGas || nearGarage ? null : raceSystem.findNearbyRaceStart(activeVehicle.pos);
      if (nearGas) {
        elPromptText.textContent = t('gasPrompt', { name: t(`gasStations.${nearGas.id}`) });
        elPrompt.classList.remove('hidden');
      } else if (nearGarage) {
        elPromptText.textContent = t('garagePrompt', { name: t(`garages.${nearGarage.id}`) });
        elPrompt.classList.remove('hidden');
      } else if (nearRace) {
        elPromptText.textContent = t('racePrompt', {
          name: t(`races.${nearRace.id}`),
          prize: nearRace.rewards[0],
        });
        elPrompt.classList.remove('hidden');
      } else {
        elPrompt.classList.add('hidden');
      }
    } else {
      elPrompt.classList.add('hidden');
    }
  } else {
    elMode.textContent = t('onFoot');
    elVehicleName.textContent = t('onFoot');
    elVehicleGauges.classList.add('hidden');
    elLights.classList.add('hidden');
    elFuelWarn.classList.add('hidden');
    elDamage.classList.add('hidden');
    elBlinkL.classList.remove('on');
    elBlinkR.classList.remove('on');

    const near = findNearestVehicle(player.pos, 6.2);
    if (near && !carMenuOpen) {
      elPromptText.textContent = t('enterCarPrompt', { name: t(`vehicles.${near.preset.id}`) });
      elPrompt.classList.remove('hidden');
    } else {
      elPrompt.classList.add('hidden');
    }
  }

  // Minimap with garages, gas stations, races, checkpoints, opponents & GPS route
  const routeDist = minimap.draw(focusPos, focusYaw, vehicles, activeVehicle, trafficAndPlanes.traffic, trafficAndPlanes.planes, {
    garages: GARAGES,
    gasStations: GAS_STATIONS,
    races: RACES,
    nextCheckpoint: raceSystem.getNextCheckpoint(),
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
