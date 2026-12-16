import * as THREE from 'three';
import { addBoxCollider, getTerrainHeight } from './worldData.js';
import { t } from './i18n.js';
import { SPOILER_OPTIONS, RIM_OPTIONS, HEADLIGHT_OPTIONS } from './tuningParts.js';

// 3 well-distributed Drive-In Garages along main roads (City, Highway/Airport, Village/Lake)
export const GARAGES = [
  {
    id: 'city-garage',
    x: -142,
    z: -116,
    yaw: 0, // Open front faces +Z (toward z=-95 City street)
  },
  {
    id: 'highway-garage',
    x: 78,
    z: 36,
    yaw: Math.PI, // Open front faces -Z (toward Autobahn z=0)
  },
  {
    id: 'village-garage',
    x: -175,
    z: 52,
    yaw: 0, // Open front faces +Z (toward Village road z=75)
  },
];

export const UPGRADE_CATALOG = [
  { key: 'engine', maxLevel: 3, costs: [300, 650, 1200] },
  { key: 'turbo', maxLevel: 3, costs: [250, 550, 1000] },
  { key: 'handling', maxLevel: 3, costs: [250, 500, 950] },
  { key: 'offroad', maxLevel: 3, costs: [300, 600, 1100] },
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

function createCheckeredFloorTex() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#cbd5e1' : '#334155';
      ctx.fillRect(x * 32, y * 32, 32, 32);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

export class GarageSystem {
  constructor(scene, vehicles, saveManager) {
    this.vehicles = vehicles;
    this.saveManager = saveManager;
    this.money = 300;
    this.upgrades = {};
    this.ownedVehicles = ['aklasse'];
    this.ownedHouses = [];
    this.ownedAppliances = {};
    this.padRings = [];
    this.emblems = [];
    this.isOpen = false;
    this.currentGarage = null;
    this.currentVehicle = null;
    this.onCloseCallback = null;

    this.syncFromSave();
    this._build3DGarages(scene);
    this._bindUI();
  }

  syncFromSave() {
    const d = this.saveManager ? this.saveManager.data : null;
    if (d) {
      this.money = d.money;
      this.upgrades = d.upgrades;
      this.ownedVehicles = d.ownedVehicles;
      this.ownedHouses = d.ownedHouses;
      this.ownedAppliances = d.ownedAppliances;
    }
    if (!this.ownedVehicles.includes('aklasse')) {
      this.ownedVehicles.push('aklasse');
    }
    for (const v of this.vehicles) {
      const u = this.upgrades[v.preset.id];
      if (!u) {
        this.upgrades[v.preset.id] = {
          engine: 0,
          turbo: 0,
          handling: 0,
          offroad: 0,
          colorHex: v.preset.color,
          spoiler: 'none',
          rimStyle: 'stock',
          headlightColor: 'warm',
        };
      } else {
        if (!u.spoiler) u.spoiler = 'none';
        if (!u.rimStyle) u.rimStyle = 'stock';
        if (!u.headlightColor) u.headlightColor = 'warm';
        if (typeof u.colorHex !== 'number') u.colorHex = v.preset.color;
      }
    }
    this._applyAllUpgrades();
    this._syncVehicleOwnership();
    this.refreshIfOpen();
  }

  _save() {
    if (this.saveManager) {
      this.saveManager.data.money = this.money;
      this.saveManager.data.upgrades = this.upgrades;
      this.saveManager.data.ownedVehicles = this.ownedVehicles;
      this.saveManager.data.ownedHouses = this.ownedHouses;
      this.saveManager.data.ownedAppliances = this.ownedAppliances;
      this.saveManager.saveNow();
    }
  }

  _syncVehicleOwnership() {
    for (const v of this.vehicles) {
      v.setOwned(this.ownedVehicles.includes(v.preset.id));
    }
  }

  isVehicleOwned(id) {
    return this.ownedVehicles.includes(id);
  }

  buyVehicle(id, price) {
    if (this.isVehicleOwned(id)) return true;
    if (this.money < price) return false;
    this.money -= price;
    this.ownedVehicles.push(id);
    this._syncVehicleOwnership();
    this._save();
    return true;
  }

  isHouseOwned(id) {
    return this.ownedHouses.includes(id);
  }

  buyHouse(id, price) {
    if (this.isHouseOwned(id)) return true;
    if (this.money < price) return false;
    this.money -= price;
    this.ownedHouses.push(id);
    this._save();
    return true;
  }

  hasAppliance(key) {
    return !!this.ownedAppliances[key];
  }

  buyAppliance(key, price) {
    if (this.hasAppliance(key)) return true;
    if (this.money < price) return false;
    this.money -= price;
    this.ownedAppliances[key] = true;
    this._save();
    return true;
  }

  setVehiclePaintFree(vehicle, hex) {
    const u = this.upgrades[vehicle.preset.id];
    if (!u) return;
    u.colorHex = hex;
    vehicle.setBodyColor(hex);
    this._save();
  }

  addMoney(amount) {
    this.money = Math.max(0, Math.round(this.money + amount));
    this._save();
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
    v.setVisualTuning({
      spoiler: u.spoiler || 'none',
      rimStyle: u.rimStyle || 'stock',
      headlightColor: u.headlightColor || 'warm',
    });
  }

  _build3DGarages(scene) {
    const floorTex = createCheckeredFloorTex();
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.45 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.68 });
    const innerWallMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.72 });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.4,
      roughness: 0.35,
    });
    const liftMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.5, roughness: 0.4 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.3 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });
    const ceilingLightMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    const padMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
    });

    const W = 15; // Width (X)
    const D = 14; // Depth (Z), open on +Z face!
    const H = 6.2;

    for (const g of GARAGES) {
      const y = getTerrainHeight(g.x, g.z);
      const grp = new THREE.Group();
      grp.position.set(g.x, y, g.z);
      grp.rotation.y = g.yaw;

      // Checkered interior garage floor
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.6, D - 0.6), floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = 0.08;
      floor.receiveShadow = true;
      grp.add(floor);

      // Back wall (-Z), Left wall (-X), Right wall (+X) — Front (+Z) is OPEN for drive-in!
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.7), wallMat);
      backWall.position.set(0, H / 2, -D / 2 + 0.35);
      backWall.castShadow = true;
      backWall.receiveShadow = true;
      grp.add(backWall);

      const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.7, H, D), innerWallMat);
      leftWall.position.set(-W / 2 + 0.35, H / 2, 0);
      leftWall.castShadow = true;
      leftWall.receiveShadow = true;
      grp.add(leftWall);

      const rightWall = leftWall.clone();
      rightWall.position.set(W / 2 - 0.35, H / 2, 0);
      grp.add(rightWall);

      // Roof + raised rolled-up shutter header above front entrance
      const roof = new THREE.Mesh(new THREE.BoxGeometry(W + 0.6, 0.6, D + 0.6), wallMat);
      roof.position.set(0, H + 0.3, 0);
      roof.castShadow = true;
      grp.add(roof);

      const header = new THREE.Mesh(new THREE.BoxGeometry(W + 0.8, 1.35, 0.9), trimMat);
      header.position.set(0, H - 0.3, D / 2 - 0.3);
      grp.add(header);

      // === DETAILED INTERIOR ===
      // 1. Two-post red hydraulic car lift columns on left & right of center bay
      for (const lx of [-3.6, 3.6]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.6, 0.45), liftMat);
        post.position.set(lx, 2.3, -0.5);
        grp.add(post);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, 0.22), steelMat);
        arm.position.set(lx - Math.sign(lx) * 0.7, 0.35, -0.5);
        grp.add(arm);
      }

      // 2. Red Tool Cabinet & Steel Workbench along the back wall
      const bench = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.1, 1.2), steelMat);
      bench.position.set(-2.5, 0.55, -D / 2 + 1.4);
      grp.add(bench);

      const toolChest = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.6, 1.1), liftMat);
      toolChest.position.set(2.2, 0.8, -D / 2 + 1.4);
      grp.add(toolChest);

      // Tool pegboard on back wall
      const peg = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.6, 0.12), trimMat);
      peg.position.set(-2.5, 2.4, -D / 2 + 0.78);
      grp.add(peg);

      // 3. Stacked Spare Tires in the back-right corner
      const tireGeo = new THREE.TorusGeometry(0.48, 0.2, 8, 14);
      tireGeo.rotateX(Math.PI / 2);
      for (let ti = 0; ti < 4; ti++) {
        const tire = new THREE.Mesh(tireGeo, tireMat);
        tire.position.set(W / 2 - 1.5, 0.25 + ti * 0.42, -D / 2 + 1.6);
        grp.add(tire);
      }

      // 4. Overhead Fluorescent Ceiling Light Tubes + Warm Interior PointLight
      for (const lz of [-3.2, 2.0]) {
        const tube = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.14, 0.32), ceilingLightMat);
        tube.position.set(0, H - 0.1, lz);
        grp.add(tube);
      }
      const interiorLight = new THREE.PointLight(0xfff4d6, 20, 22, 1.5);
      interiorLight.position.set(0, H - 0.8, 0);
      grp.add(interiorLight);

      // 5. Floating rotating Wrench/Gear Emblem on Roof
      const emblem = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.35, 8, 16), trimMat);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.6, 0.5), trimMat);
      emblem.add(ring, bar);
      emblem.position.set(0, H + 3.2, 0);
      grp.add(emblem);
      this.emblems.push(emblem);

      // Glowing drive-in floor indicator ring INSIDE the bay
      const padRing = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.3, 28), padMat);
      padRing.rotation.x = -Math.PI / 2;
      padRing.position.set(0, 0.12, 0.5);
      grp.add(padRing);
      this.padRings.push(padRing);

      scene.add(grp);

      // Register world-space colliders ONLY for the 3 walls (Back, Left, Right) so you drive freely inside!
      const cos = Math.cos(g.yaw);
      const sin = Math.sin(g.yaw);
      const toWorld = (lx, lz) => [g.x + lx * cos + lz * sin, g.z - lx * sin + lz * cos];
      const [bx, bz] = toWorld(0, -D / 2 + 0.35);
      const [lx, lz] = toWorld(-W / 2 + 0.35, 0);
      const [rx, rz] = toWorld(W / 2 - 0.35, 0);
      addBoxCollider(bx, bz, W, 0.9);
      addBoxCollider(lx, lz, 0.9, D);
      addBoxCollider(rx, rz, 0.9, D);
    }
  }

  findNearbyGarage(pos, maxDist = 7.8) {
    for (const g of GARAGES) {
      if (Math.hypot(pos.x - g.x, pos.z - g.z) <= maxDist) {
        return g;
      }
    }
    return null;
  }

  update(dt, nowSec) {
    for (const e of this.emblems) {
      e.rotation.y += dt * 1.6;
      e.position.y = 9.4 + Math.sin(nowSec * 2.5) * 0.4;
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
    this.currentGarage = garage;
    this.currentVehicle = vehicle;
    this.onCloseCallback = onClose || null;
    if (document.pointerLockElement && document.exitPointerLock) {
      document.exitPointerLock();
    }
    this._renderUI();
    this.overlay.classList.remove('hidden');
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.overlay.classList.add('hidden');
    if (this.onCloseCallback) this.onCloseCallback();
  }

  refreshIfOpen() {
    if (this.isOpen) this._renderUI();
  }

  _renderUI() {
    const v = this.currentVehicle;
    const g = this.currentGarage;
    const u = this.upgrades[v.preset.id];
    const gName = t(`garages.${g.id}`);
    const vName = t(`vehicles.${v.preset.id}`);
    this.elTitle.textContent = `${gName} — ${vName}`;
    this.elMoney.textContent = `${this.money.toLocaleString('de-DE')} €`;

    this.elList.innerHTML = '';

    // Full repair row if engine or any part is damaged!
    if (v.engineDamaged || v.getOverallIntegrity() < 100) {
      const repRow = document.createElement('div');
      repRow.className = 'upgrade-row';
      repRow.innerHTML = `
        <div class="upgrade-info">
          <div class="upgrade-name" style="color:#f87171">${t('repairEngine')}</div>
          <div class="upgrade-desc">${t('integrityLabel')}: ${v.getOverallIntegrity()}%</div>
        </div>
        <button class="upgrade-btn">100 €</button>
      `;
      const rBtn = repRow.querySelector('button');
      rBtn.addEventListener('click', () => {
        if (this.money >= 100) {
          this.money -= 100;
          v.repairAll();
          this._save();
          this._renderUI();
        }
      });
      if (this.money < 100) rBtn.disabled = true;
      this.elList.appendChild(repRow);
    }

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
          <div class="upgrade-name">${t(`upgrades.${item.key}.name`)} <span class="lvl-pips">${bars}</span></div>
          <div class="upgrade-desc">${t(`upgrades.${item.key}.desc`)}</div>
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
        if (u.colorHex === c.hex || this.money < 100) return;
        this.money -= 100;
        u.colorHex = c.hex;
        this.applyUpgradesToVehicle(v);
        this._save();
        this._renderUI();
      });
      this.elPaints.appendChild(sw);
    }

    // Visible 3D Tuning Parts: Spoiler, Rim Variants, Headlight Color
    const elVisuals = document.getElementById('garage-visuals');
    if (elVisuals) {
      elVisuals.innerHTML = '';

      const addOptionGroup = (labelText, options, currentId, fieldKey, labelPrefix) => {
        const wrap = document.createElement('div');
        wrap.className = 'visual-group';
        const lbl = document.createElement('div');
        lbl.className = 'paint-label';
        lbl.textContent = labelText;
        wrap.appendChild(lbl);

        const row = document.createElement('div');
        row.className = 'visual-btn-row';
        for (const opt of options) {
          const active = currentId === opt.id;
          const btn = document.createElement('button');
          btn.className = 'toggle-tile compact' + (active ? ' active' : '');
          const nameTxt = t(`${labelPrefix}.${opt.id}`);
          btn.textContent = active ? `✓ ${nameTxt}` : `${nameTxt}${opt.cost > 0 ? ` (${opt.cost} €)` : ''}`;
          btn.disabled = !active && this.money < opt.cost;
          btn.addEventListener('click', () => {
            if (active || this.money < opt.cost) return;
            this.money -= opt.cost;
            u[fieldKey] = opt.id;
            this.applyUpgradesToVehicle(v);
            this._save();
            this._renderUI();
          });
          row.appendChild(btn);
        }
        wrap.appendChild(row);
        elVisuals.appendChild(wrap);
      };

      addOptionGroup(t('tuningSpoilerLabel'), SPOILER_OPTIONS, u.spoiler || 'none', 'spoiler', 'spoilers');
      addOptionGroup(t('tuningRimsLabel'), RIM_OPTIONS, u.rimStyle || 'stock', 'rimStyle', 'rims');
      addOptionGroup(t('tuningHeadlightLabel'), HEADLIGHT_OPTIONS, u.headlightColor || 'warm', 'headlightColor', 'headlights');
    }
  }
}
