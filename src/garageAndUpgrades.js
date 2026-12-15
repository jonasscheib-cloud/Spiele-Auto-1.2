import * as THREE from 'three';
import { addBoxCollider, getTerrainHeight } from './worldData.js';

const STORAGE_KEY = 'spile_auto_save_v1';

export const GARAGES = [
  {
    id: 'city-garage',
    name: 'Stadt-Werkstatt',
    x: -135,
    z: -114,
    padX: -135,
    padZ: -102,
    yaw: 0,
  },
  {
    id: 'airport-garage',
    name: 'Autobahn-Werkstatt',
    x: 68,
    z: 42,
    padX: 68,
    padZ: 30,
    yaw: Math.PI,
  },
];

export const UPGRADE_CATALOG = [
  {
    key: 'engine',
    name: 'Motor-Tuning',
    desc: '+12% Höchstgeschwindigkeit pro Stufe',
    maxLevel: 3,
    costs: [300, 650, 1200],
  },
  {
    key: 'turbo',
    name: 'Turbo & Boost',
    desc: '+16% Beschleunigung & stärkerer Boost',
    maxLevel: 3,
    costs: [250, 550, 1000],
  },
  {
    key: 'handling',
    name: 'Sport-Reifen & Lenkung',
    desc: '+14% Kurvenkontrolle & Bremskraft',
    maxLevel: 3,
    costs: [250, 500, 950],
  },
  {
    key: 'offroad',
    name: 'Offroad-Fahrwerk',
    desc: 'Viel schneller durch Matsch & Wüstensand',
    maxLevel: 3,
    costs: [300, 600, 1100],
  },
];

export const PAINT_COLORS = [
  { name: 'Rot', hex: 0xdc2626, css: '#dc2626' },
  { name: 'Blau', hex: 0x2563eb, css: '#2563eb' },
  { name: 'Grün', hex: 0x16a34a, css: '#16a34a' },
  { name: 'Gelb', hex: 0xeab308, css: '#eab308' },
  { name: 'Orange', hex: 0xf97316, css: '#f97316' },
  { name: 'Lila', hex: 0x9333ea, css: '#9333ea' },
  { name: 'Weiß', hex: 0xf1f5f9, css: '#f1f5f9' },
  { name: 'Schwarz', hex: 0x18181b, css: '#18181b' },
];

export class GarageSystem {
  constructor(scene, vehicles) {
    this.vehicles = vehicles;
    this.money = 300; // Starting cash
    this.upgrades = {}; // { [vehicleId]: { engine, turbo, handling, offroad, colorHex } }
    this.padRings = [];
    this.emblems = [];
    this.isOpen = false;
    this.currentVehicle = null;
    this.onCloseCallback = null;

    this._loadSave();
    this._applyAllUpgrades();
    this._build3DGarages(scene);
    this._bindUI();
  }

  _loadSave() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed.money === 'number' && Number.isFinite(parsed.money)) {
          this.money = parsed.money;
        }
        if (parsed.upgrades && typeof parsed.upgrades === 'object') {
          this.upgrades = parsed.upgrades;
        }
      }
    } catch {
      // localStorage might be disabled in some private browser modes
    }
    for (const v of this.vehicles) {
      if (!this.upgrades[v.preset.id]) {
        this.upgrades[v.preset.id] = {
          engine: 0,
          turbo: 0,
          handling: 0,
          offroad: 0,
          colorHex: v.preset.color,
        };
      }
    }
  }

  _save() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ money: this.money, upgrades: this.upgrades })
      );
    } catch {
      // Ignore storage quota errors
    }
  }

  addMoney(amount) {
    this.money = Math.max(0, Math.round(this.money + amount));
    this._save();
  }

  getUpgradesFor(vehicle) {
    return this.upgrades[vehicle.preset.id];
  }

  _applyAllUpgrades() {
    for (const v of this.vehicles) {
      this.applyUpgradesToVehicle(v);
    }
  }

  applyUpgradesToVehicle(v) {
    const u = this.upgrades[v.preset.id];
    if (!u) return;
    v.setUpgradeStats({
      speedMult: 1 + u.engine * 0.12,
      accelMult: 1 + u.turbo * 0.16,
      boostBonus: u.turbo * 0.08,
      handlingMult: 1 + u.handling * 0.14,
      mudBonus: u.offroad * 0.25,
      sandBonus: u.offroad * 0.12,
    });
    if (typeof u.colorHex === 'number') {
      v.setBodyColor(u.colorHex);
    }
  }

  _build3DGarages(scene) {
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.35,
      roughness: 0.4,
    });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 });
    const padMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });

    for (const g of GARAGES) {
      const y = getTerrainHeight(g.x, g.z);
      const grp = new THREE.Group();
      grp.position.set(g.x, y, g.z);

      // Main workshop building behind the drive-in pad
      const body = new THREE.Mesh(new THREE.BoxGeometry(16, 6.2, 10), wallMat);
      body.position.set(0, 3.1, 0);
      body.castShadow = true;
      body.receiveShadow = true;
      grp.add(body);

      // Orange roof fascia / sign board
      const fascia = new THREE.Mesh(new THREE.BoxGeometry(16.8, 1.3, 10.8), trimMat);
      fascia.position.set(0, 6.5, 0);
      grp.add(fascia);

      const roof = new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.5, 10.4), roofMat);
      roof.position.set(0, 7.25, 0);
      grp.add(roof);

      // Floating rotating wrench/gear emblem above the garage
      const emblem = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.35, 8, 16), trimMat);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.6, 0.5), trimMat);
      emblem.add(ring, bar);
      emblem.position.set(0, 10.0, 0);
      grp.add(emblem);
      this.emblems.push(emblem);

      scene.add(grp);
      addBoxCollider(g.x, g.z, 16.2, 10.2);

      // Glowing drive-in tuning pad in front of the garage
      const padY = getTerrainHeight(g.padX, g.padZ) + 0.08;
      const padRing = new THREE.Mesh(new THREE.RingGeometry(4.2, 5.4, 28), padMat);
      padRing.rotation.x = -Math.PI / 2;
      padRing.position.set(g.padX, padY, g.padZ);
      scene.add(padRing);
      this.padRings.push(padRing);
    }
  }

  findNearbyGarage(pos, maxDist = 7.5) {
    for (const g of GARAGES) {
      if (Math.hypot(pos.x - g.padX, pos.z - g.padZ) <= maxDist) {
        return g;
      }
    }
    return null;
  }

  update(dt, nowSec) {
    for (const e of this.emblems) {
      e.rotation.y += dt * 1.6;
      e.position.y = 9.8 + Math.sin(nowSec * 2.5) * 0.45;
    }
    const pulse = 1 + Math.sin(nowSec * 4) * 0.05;
    for (const r of this.padRings) {
      r.scale.setScalar(pulse);
    }
  }

  _bindUI() {
    this.overlay = document.getElementById('garage-overlay');
    this.elTitle = document.getElementById('garage-title');
    this.elMoney = document.getElementById('garage-money');
    this.elList = document.getElementById('garage-upgrades');
    this.elPaints = document.getElementById('garage-paints');
    document.getElementById('garage-close').addEventListener('click', () => this.close());
  }

  open(garage, vehicle, onClose) {
    if (!vehicle) return;
    this.isOpen = true;
    this.currentVehicle = vehicle;
    this.onCloseCallback = onClose || null;
    if (document.pointerLockElement && document.exitPointerLock) {
      document.exitPointerLock();
    }
    this.elTitle.textContent = `${garage.name} — ${vehicle.name}`;
    this._renderUI();
    this.overlay.classList.remove('hidden');
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.overlay.classList.add('hidden');
    if (this.onCloseCallback) this.onCloseCallback();
  }

  _renderUI() {
    const v = this.currentVehicle;
    const u = this.upgrades[v.preset.id];
    this.elMoney.textContent = `${this.money.toLocaleString('de-DE')} €`;

    this.elList.innerHTML = '';
    for (const item of UPGRADE_CATALOG) {
      const lvl = u[item.key] || 0;
      const isMax = lvl >= item.maxLevel;
      const cost = isMax ? 0 : item.costs[lvl];
      const canAfford = !isMax && this.money >= cost;

      const row = document.createElement('div');
      row.className = 'upgrade-row';

      const bars = Array.from({ length: item.maxLevel }, (_, i) =>
        `<span class="lvl-pip ${i < lvl ? 'filled' : ''}"></span>`
      ).join('');

      row.innerHTML = `
        <div class="upgrade-info">
          <div class="upgrade-name">${item.name} <span class="lvl-pips">${bars}</span></div>
          <div class="upgrade-desc">${item.desc}</div>
        </div>
        <button class="upgrade-btn" ${isMax || !canAfford ? 'disabled' : ''}>
          ${isMax ? 'MAX' : `${cost} €`}
        </button>
      `;

      const btn = row.querySelector('button');
      if (!isMax && canAfford) {
        btn.addEventListener('click', () => {
          if (this.money >= cost) {
            this.money -= cost;
            u[item.key] = lvl + 1;
            this.applyUpgradesToVehicle(v);
            this._save();
            this._renderUI();
          }
        });
      }
      this.elList.appendChild(row);
    }

    // Paint swatches (100 €)
    this.elPaints.innerHTML = '';
    for (const c of PAINT_COLORS) {
      const sw = document.createElement('button');
      sw.className = 'paint-swatch' + (u.colorHex === c.hex ? ' selected' : '');
      sw.style.background = c.css;
      sw.title = `${c.name} (100 €)`;
      sw.addEventListener('click', () => {
        if (u.colorHex === c.hex) return;
        if (this.money < 100) return;
        this.money -= 100;
        u.colorHex = c.hex;
        this.applyUpgradesToVehicle(v);
        this._save();
        this._renderUI();
      });
      this.elPaints.appendChild(sw);
    }
  }
}
