import * as THREE from 'three';
import { addBoxCollider, getTerrainHeight } from './worldData.js';
import { PAINT_COLORS } from './garageAndUpgrades.js';
import { t } from './i18n.js';
import { SPECIAL_BUILDINGS } from './mapConfig.js';
import { sound } from './audio.js';

export const DEALER_LOC = {
  poiId: SPECIAL_BUILDINGS.dealership.id,
  x: SPECIAL_BUILDINGS.dealership.x,
  z: SPECIAL_BUILDINGS.dealership.z,
  padX: SPECIAL_BUILDINGS.dealership.padX,
  padZ: SPECIAL_BUILDINGS.dealership.padZ,
  spawnX: SPECIAL_BUILDINGS.dealership.spawnX,
  spawnZ: SPECIAL_BUILDINGS.dealership.spawnZ,
};

export const HOUSES = [
  {
    id: 'lake-cabin',
    price: 1800,
    x: -760,
    z: 660,
    yaw: Math.PI,
    wallColor: 0x925e33,
    roofColor: 0x5c2c16,
  },
  {
    id: 'forest-chalet',
    price: 3200,
    x: -380,
    z: -860,
    yaw: Math.PI / 2,
    wallColor: 0xd6bfa2,
    roofColor: 0x7c2d12,
  },
  {
    id: 'city-townhouse',
    price: 4200,
    x: -50,
    z: -130,
    yaw: 0,
    wallColor: 0xe2e8f0,
    roofColor: 0x334155,
  },
  {
    id: 'beach-villa',
    price: 8500,
    x: 1080,
    z: 1180,
    yaw: -Math.PI * 0.25,
    wallColor: 0xf8fafc,
    roofColor: 0x0284c7,
    modern: true,
  },
];

export const APPLIANCES = [
  { key: 'bed', price: 300, nameKey: 'appBed', descKey: 'appBedDesc' },
  { key: 'lift', price: 800, nameKey: 'appLift', descKey: 'appLiftDesc' },
  { key: 'computer', price: 650, nameKey: 'appComputer', descKey: 'appComputerDesc' },
  { key: 'tv', price: 250, nameKey: 'appTv', descKey: 'appTvDesc' },
  { key: 'coffee', price: 180, nameKey: 'appCoffee', descKey: 'appCoffeeDesc' },
  { key: 'safe', price: 500, nameKey: 'appSafe', descKey: 'appSafeDesc' },
  { key: 'fridge', price: 220, nameKey: 'appFridge', descKey: 'appFridgeDesc' },
];

export class PropertiesAndDealerSystem {
  constructor(scene, vehicles, garageSystem, callbacks) {
    this.scene = scene;
    this.vehicles = vehicles;
    this.garageSystem = garageSystem;
    this.callbacks = callbacks; // { onSpawnVehicle, onSleep, onToast, onStartVipJob, getActiveVehicle, onCoffeeBoost }

    this.dealerOpen = false;
    this.houseOpen = false;
    this.currentHouse = null;
    this.dealerDisplayCar = null;
    this.houseVisuals = {}; // { [id]: { sign, doorPivot, doorOpen, tvMat } }
    this.tvChannel = 0;
    this.safeBalance = 150;
    this.safeTimer = 0;

    this._buildDealership(scene);
    this._buildHouses(scene);
    this._bindUI();
  }

  _buildDealership(scene) {
    const y = getTerrainHeight(DEALER_LOC.x, DEALER_LOC.z);
    const grp = new THREE.Group();
    grp.position.set(DEALER_LOC.x, y, DEALER_LOC.z);

    const floorMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.2 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.32,
      roughness: 0.1,
      metalness: 0.8,
    });
    const brandMat = new THREE.MeshStandardMaterial({
      color: 0x7c3aed,
      emissive: 0x6d28d9,
      emissiveIntensity: 0.55,
    });

    // Showroom Floor & Back/Side Walls
    const floor = new THREE.Mesh(new THREE.BoxGeometry(26, 0.3, 18), floorMat);
    floor.position.y = 0.15;
    floor.receiveShadow = true;
    grp.add(floor);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(26, 7.5, 0.8), wallMat);
    backWall.position.set(0, 3.75, -8.6);
    backWall.castShadow = true;
    grp.add(backWall);

    for (const sx of [-12.6, 12.6]) {
      const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.4, 7.2, 17.5), glassMat);
      sideGlass.position.set(sx, 3.6, 0);
      grp.add(sideGlass);
    }

    const roof = new THREE.Mesh(new THREE.BoxGeometry(27, 0.8, 19), wallMat);
    roof.position.set(0, 7.6, 0);
    roof.castShadow = true;
    grp.add(roof);

    const sign = new THREE.Mesh(new THREE.BoxGeometry(27.4, 1.4, 0.8), brandMat);
    sign.position.set(0, 8.2, 9.2);
    grp.add(sign);

    // Rotating Showroom Display Podium + Stylized Red Sports Display Car
    const podium = new THREE.Mesh(
      new THREE.CylinderGeometry(3.8, 4.2, 0.45, 24),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.25 })
    );
    podium.position.set(0, 0.5, 0);
    grp.add(podium);

    const disp = new THREE.Group();
    const dBody = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.65, 4.4),
      new THREE.MeshStandardMaterial({ color: 0xef4444, metalness: 0.6, roughness: 0.2 })
    );
    dBody.position.y = 0.65;
    const dCab = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.5, 2.0),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.9, roughness: 0.1 })
    );
    dCab.position.set(0, 1.15, -0.2);
    disp.add(dBody, dCab);
    disp.position.set(0, 0.72, 0);
    grp.add(disp);
    this.dealerDisplayCar = disp;

    const light = new THREE.PointLight(0xffffff, 28, 30, 1.3);
    light.position.set(0, 6.4, 2);
    grp.add(light);

    scene.add(grp);
    addBoxCollider(DEALER_LOC.x, DEALER_LOC.z - 8.6, 26.2, 1.2);
    addBoxCollider(DEALER_LOC.x - 12.6, DEALER_LOC.z, 1.0, 18.0);
    addBoxCollider(DEALER_LOC.x + 12.6, DEALER_LOC.z, 1.0, 18.0);

    // Glowing Interaction Ring in front of Dealership
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(3.2, 4.2, 28),
      new THREE.MeshBasicMaterial({ color: 0x8b5cf6, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(DEALER_LOC.padX, y + 0.12, DEALER_LOC.padZ);
    scene.add(ring);
  }

  _buildHouses(scene) {
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xb08968, roughness: 0.82 });
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.7 });
    const furnitureMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.75 });
    const bedMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.85 });
    const signPostMat = new THREE.MeshStandardMaterial({ color: 0x334155 });
    const signBoardMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xeab308,
      emissiveIntensity: 0.4,
    });

    const W = 13;
    const D = 11;
    const H = 4.8;

    for (const h of HOUSES) {
      const y = getTerrainHeight(h.x, h.z);
      const grp = new THREE.Group();
      grp.position.set(h.x, y, h.z);
      grp.rotation.y = h.yaw;

      const wMat = new THREE.MeshStandardMaterial({ color: h.wallColor, roughness: 0.75 });
      const rMat = new THREE.MeshStandardMaterial({ color: h.roofColor, roughness: 0.7 });

      // Interior Floor
      const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.25, D), floorMat);
      floor.position.y = 0.12;
      floor.receiveShadow = true;
      grp.add(floor);

      // Back, Left, Right Walls
      const backW = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.5), wMat);
      backW.position.set(0, H / 2, -D / 2 + 0.25);
      backW.castShadow = true;
      grp.add(backW);

      const leftW = new THREE.Mesh(new THREE.BoxGeometry(0.5, H, D), wMat);
      leftW.position.set(-W / 2 + 0.25, H / 2, 0);
      leftW.castShadow = true;
      grp.add(leftW);

      const rightW = leftW.clone();
      rightW.position.set(W / 2 - 0.25, H / 2, 0);
      grp.add(rightW);

      // Front Wall with open doorway (width 2.4m in center)
      const frontSideW = (W - 2.6) / 2;
      const frontL = new THREE.Mesh(new THREE.BoxGeometry(frontSideW, H, 0.5), wMat);
      frontL.position.set(-W / 2 + frontSideW / 2, H / 2, D / 2 - 0.25);
      const frontR = frontL.clone();
      frontR.position.set(W / 2 - frontSideW / 2, H / 2, D / 2 - 0.25);
      const frontHeader = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.4, 0.5), wMat);
      frontHeader.position.set(0, H - 0.7, D / 2 - 0.25);
      grp.add(frontL, frontR, frontHeader);

      // Hinged 3D Front Door!
      const doorPivot = new THREE.Group();
      doorPivot.position.set(-1.25, 1.7, D / 2 - 0.25);
      const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(2.5, 3.2, 0.18), doorMat);
      doorMesh.position.set(1.25, 0, 0);
      doorPivot.add(doorMesh);
      grp.add(doorPivot);

      // Roof (flat modern for beach villa, pitched for others)
      if (h.modern) {
        const roof = new THREE.Mesh(new THREE.BoxGeometry(W + 1.4, 0.5, D + 1.4), rMat);
        roof.position.y = H + 0.25;
        grp.add(roof);
        // Pool terrace on the right side
        const pool = new THREE.Mesh(
          new THREE.BoxGeometry(6, 0.15, 8),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.3 })
        );
        pool.position.set(W / 2 + 4, 0.1, 0);
        grp.add(pool);
      } else {
        const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(W, D) * 0.78, 3.8, 4), rMat);
        roof.rotation.y = Math.PI / 4;
        roof.position.y = H + 1.9;
        roof.castShadow = true;
        grp.add(roof);
      }

      // === FURNISHED 3D INTERIOR ===
      // Bed (back-left)
      const bed = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.75, 3.2), bedMat);
      bed.position.set(-W / 2 + 2.2, 0.6, -D / 2 + 2.4);
      grp.add(bed);

      // Desk + Computer Monitor (back-center)
      const desk = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.95, 1.2), furnitureMat);
      desk.position.set(0.2, 0.65, -D / 2 + 1.4);
      const monitor = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.7, 0.12),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      monitor.position.set(0.2, 1.5, -D / 2 + 1.2);
      grp.add(desk, monitor);

      // TV + Living Room Screen (right wall)
      const tvMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
      const tv = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.3, 2.3), tvMat);
      tv.position.set(W / 2 - 0.65, 2.2, 0.2);
      grp.add(tv);

      // Fridge + Coffee Counter (back-right)
      const fridge = new THREE.Mesh(
        new THREE.BoxGeometry(1.2, 2.4, 1.1),
        new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.3, roughness: 0.3 })
      );
      fridge.position.set(W / 2 - 1.5, 1.4, -D / 2 + 1.3);
      grp.add(fridge);

      // Warm Interior Ceiling Light
      const iLight = new THREE.PointLight(0xffe8b8, 16, 18, 1.5);
      iLight.position.set(0, H - 0.6, 0);
      grp.add(iLight);

      // "FOR SALE" Sign out front (+Z)
      const signGroup = new THREE.Group();
      const sPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.2, 6), signPostMat);
      sPole.position.y = 1.1;
      const sBoard = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.0, 0.12), signBoardMat);
      sBoard.position.y = 2.0;
      signGroup.add(sPole, sBoard);
      signGroup.position.set(3.2, 0, D / 2 + 2.4);
      signGroup.visible = !this.garageSystem.isHouseOwned(h.id);
      grp.add(signGroup);

      scene.add(grp);

      // Colliders for back/left/right walls (front doorway stays open to walk in!)
      const cos = Math.cos(h.yaw);
      const sin = Math.sin(h.yaw);
      const toW = (lx, lz) => [h.x + lx * cos + lz * sin, h.z - lx * sin + lz * cos];
      const [bx, bz] = toW(0, -D / 2 + 0.25);
      const [lx, lz] = toW(-W / 2 + 0.25, 0);
      const [rx, rz] = toW(W / 2 - 0.25, 0);
      addBoxCollider(bx, bz, W, 0.8);
      addBoxCollider(lx, lz, 0.8, D);
      addBoxCollider(rx, rz, 0.8, D);

      this.houseVisuals[h.id] = {
        sign: signGroup,
        doorPivot,
        doorOpen: this.garageSystem.isHouseOwned(h.id),
        tvMat,
      };
    }
  }

  findNearbyDealer(pos, maxDist = 10.5) {
    return Math.hypot(pos.x - DEALER_LOC.padX, pos.z - DEALER_LOC.padZ) <= maxDist ? DEALER_LOC : null;
  }

  findNearbyHouse(pos, maxDist = 11) {
    for (const h of HOUSES) {
      if (Math.hypot(pos.x - h.x, pos.z - h.z) <= maxDist) return h;
    }
    return null;
  }

  update(dt) {
    if (this.dealerDisplayCar) {
      this.dealerDisplayCar.rotation.y += dt * 0.8;
    }
    // Passive safe income every 90s if player owns Safe
    if (this.garageSystem.hasAppliance('safe')) {
      this.safeTimer += dt;
      if (this.safeTimer >= 90) {
        this.safeTimer = 0;
        this.safeBalance = Math.min(1500, this.safeBalance + 150);
      }
    }
    // Animate house doors smoothly
    for (const h of HOUSES) {
      const vis = this.houseVisuals[h.id];
      if (!vis) continue;
      const owned = this.garageSystem.isHouseOwned(h.id);
      vis.sign.visible = !owned;
      const targetRot = owned ? -1.45 : 0;
      vis.doorPivot.rotation.y = THREE.MathUtils.lerp(vis.doorPivot.rotation.y, targetRot, Math.min(1, dt * 6));
    }
  }

  _bindUI() {
    this.dealerOverlay = document.getElementById('dealer-overlay');
    this.elDealerMoney = document.getElementById('dealer-money');
    this.elDealerList = document.getElementById('dealer-list');
    document.getElementById('dealer-close').addEventListener('click', () => this.closeDealer());
    document.getElementById('dealer-x').addEventListener('click', () => this.closeDealer());

    this.houseOverlay = document.getElementById('house-overlay');
    this.elHouseTitle = document.getElementById('house-title');
    this.elHouseMoney = document.getElementById('house-money');
    this.elHouseBody = document.getElementById('house-body');
    document.getElementById('house-close').addEventListener('click', () => this.closeHouse());
    document.getElementById('house-x').addEventListener('click', () => this.closeHouse());
  }

  openDealer() {
    this.dealerOpen = true;
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
    this._renderDealer();
    this.dealerOverlay.classList.remove('hidden');
  }

  closeDealer() {
    this.dealerOpen = false;
    this.dealerOverlay.classList.add('hidden');
  }

  openHouse(house) {
    this.currentHouse = house;
    this.houseOpen = true;
    if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
    this._renderHouse();
    this.houseOverlay.classList.remove('hidden');
  }

  closeHouse() {
    this.houseOpen = false;
    this.houseOverlay.classList.add('hidden');
  }

  refreshIfOpen() {
    if (this.dealerOpen) this._renderDealer();
    if (this.houseOpen) this._renderHouse();
  }

  _renderDealer() {
    this.elDealerMoney.textContent = `${this.garageSystem.money.toLocaleString('de-DE')} €`;
    this.elDealerList.innerHTML = '';

    for (const v of this.vehicles) {
      const p = v.preset;
      const owned = this.garageSystem.isVehicleOwned(p.id);
      const canAfford = this.garageSystem.money >= p.price;
      const colorCss = `#${p.color.toString(16).padStart(6, '0')}`;

      const spdPct = Math.round((p.maxSpeed / 65) * 100);
      const accPct = Math.round((p.accel / 40) * 100);
      const offPct = Math.round(p.mudResistance * 100);

      const card = document.createElement('div');
      card.className = 'upgrade-row';
      card.innerHTML = `
        <div class="upgrade-info" style="flex:1">
          <div class="upgrade-name">
            <span class="color-dot" style="background:${colorCss}"></span>
            ${t(`vehicles.${p.id}`)}
          </div>
          <div class="stat-mini-bars">
            <span>${t('statSpeed')}: ${Math.round(p.maxSpeed * 3.6)} km/h</span>
            <span>${t('statAccel')}: ${accPct}%</span>
            <span>${t('statOffroad')}: ${offPct}%</span>
            <span>${t('statTank')}: ${p.fuelCapacity}L</span>
          </div>
        </div>
        <button class="upgrade-btn ${owned ? 'cyan' : ''}" ${!owned && !canAfford ? 'disabled' : ''}>
          ${owned ? t('dealerOwned') : `${t('dealerBuy')} (${p.price.toLocaleString('de-DE')} €)`}
        </button>
      `;

      const btn = card.querySelector('button');
      btn.addEventListener('click', () => {
        if (owned) {
          this.callbacks.onSpawnVehicle(v, { x: DEALER_LOC.spawnX, z: DEALER_LOC.spawnZ });
          this.closeDealer();
        } else if (this.garageSystem.buyVehicle(p.id, p.price)) {
          sound.playVictory();
          this.callbacks.onSpawnVehicle(v, { x: DEALER_LOC.spawnX, z: DEALER_LOC.spawnZ });
          this._renderDealer();
        }
      });
      this.elDealerList.appendChild(card);
    }
  }

  _renderHouse() {
    const h = this.currentHouse;
    if (!h) return;
    const owned = this.garageSystem.isHouseOwned(h.id);
    this.elHouseTitle.textContent = t(`houses.${h.id}`);
    this.elHouseMoney.textContent = `${this.garageSystem.money.toLocaleString('de-DE')} €`;
    this.elHouseBody.innerHTML = '';

    if (!owned) {
      const canBuy = this.garageSystem.money >= h.price;
      const box = document.createElement('div');
      box.className = 'upgrade-row';
      box.innerHTML = `
        <div class="upgrade-info">
          <div class="upgrade-name">${t('houseBuyTitle')}</div>
          <div class="upgrade-desc">${t(`houses.${h.id}`)} — ${h.price.toLocaleString('de-DE')} €</div>
        </div>
        <button class="upgrade-btn" ${!canBuy ? 'disabled' : ''}>
          ${t('houseBuyBtn')} (${h.price.toLocaleString('de-DE')} €)
        </button>
      `;
      box.querySelector('button').addEventListener('click', () => {
        if (this.garageSystem.buyHouse(h.id, h.price)) {
          sound.playVictory();
          this._renderHouse();
        }
      });
      this.elHouseBody.appendChild(box);
      return;
    }

    // Owned house: Appliances & Interactive Devices!
    for (const app of APPLIANCES) {
      const has = this.garageSystem.hasAppliance(app.key);
      const canAfford = this.garageSystem.money >= app.price;
      const row = document.createElement('div');
      row.className = 'upgrade-row';
      row.innerHTML = `
        <div class="upgrade-info">
          <div class="upgrade-name">${t(app.nameKey)}</div>
          <div class="upgrade-desc">${t(app.descKey)}</div>
        </div>
        <button class="upgrade-btn ${has ? 'cyan' : ''}" ${!has && !canAfford ? 'disabled' : ''}>
          ${has ? t('houseOwned') : `${app.price} €`}
        </button>
      `;

      row.querySelector('button').addEventListener('click', () => {
        if (!has) {
          if (this.garageSystem.buyAppliance(app.key, app.price)) {
            sound.playChime();
            this._renderHouse();
          }
          return;
        }
        // Use appliance!
        if (app.key === 'bed') {
          this.callbacks.onSleep();
          sound.playChime();
          this.callbacks.onToast(t('toastSlept'));
          this.closeHouse();
        } else if (app.key === 'lift') {
          const v = this.callbacks.getActiveVehicle();
          if (v) v.repairAll();
          sound.playRepair();
          this.callbacks.onToast(t('toastLiftRepaired'));
        } else if (app.key === 'computer') {
          this.closeHouse();
          this.callbacks.onStartVipJob();
        } else if (app.key === 'tv') {
          const chColors = [0x38bdf8, 0x22c55e, 0xf97316, 0xa855f7, 0x1e293b];
          this.tvChannel = (this.tvChannel + 1) % chColors.length;
          if (this.houseVisuals[h.id]) this.houseVisuals[h.id].tvMat.color.setHex(chColors[this.tvChannel]);
          sound.playChime();
          this.callbacks.onToast(t('toastTv'));
        } else if (app.key === 'coffee') {
          this.callbacks.onCoffeeBoost();
          sound.playRefuel();
          this.callbacks.onToast(t('toastCoffee'));
        } else if (app.key === 'safe') {
          if (this.safeBalance > 0) {
            const amt = this.safeBalance;
            this.safeBalance = 0;
            this.garageSystem.addMoney(amt);
            sound.playVictory();
            this.callbacks.onToast(t('toastSafeCollect', { amount: amt }));
            this._renderHouse();
          } else {
            this.callbacks.onToast(t('toastSafeEmpty'));
          }
        } else if (app.key === 'fridge') {
          sound.playChime();
          this.callbacks.onToast(t('toastFridge'));
        }
      });
      this.elHouseBody.appendChild(row);
    }

    // Free paint bar if player owns Home Car Lift!
    if (this.garageSystem.hasAppliance('lift')) {
      const pWrap = document.createElement('div');
      pWrap.className = 'paint-section';
      pWrap.style.marginTop = '10px';
      pWrap.innerHTML = `<div class="paint-label">${t('paintLabelFree')}</div><div class="paint-row"></div>`;
      const pRow = pWrap.querySelector('.paint-row');
      const v = this.callbacks.getActiveVehicle();
      for (const c of PAINT_COLORS) {
        const sw = document.createElement('button');
        sw.className = 'paint-swatch';
        sw.style.background = c.css;
        sw.addEventListener('click', () => {
          if (v) {
            this.garageSystem.setVehiclePaintFree(v, c.hex);
            sound.playChime();
          }
        });
        pRow.appendChild(sw);
      }
      this.elHouseBody.appendChild(pWrap);
    }
  }
}
