import * as THREE from 'three';
import { addBoxCollider, getTerrainHeight } from './worldData.js';
import { t } from './i18n.js';
import { sound } from './audio.js';

export const GAS_STATIONS = [
  { id: 'autobahn-gas', x: -440, z: 605, yaw: Math.PI },
  { id: 'airport-gas', x: 260, z: -120, yaw: -Math.PI / 4 },
  { id: 'desert-gas', x: 1020, z: 1220, yaw: -Math.PI * 0.72 },
];

export class GasStationSystem {
  constructor(scene, garageSystem) {
    this.garageSystem = garageSystem;
    this.isOpen = false;
    this.currentStation = null;
    this.currentVehicle = null;
    this.padRings = [];
    this.signs = [];

    this._build3DStations(scene);
    this._bindUI();
  }

  _build3DStations(scene) {
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
    const brandMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x0891b2,
      emissiveIntensity: 0.45,
      roughness: 0.35,
    });
    const yellowMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xeab308,
      emissiveIntensity: 0.35,
      roughness: 0.4,
    });
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.4, roughness: 0.5 });
    const pumpMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 });
    const kioskMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7 });
    const padMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });

    for (const st of GAS_STATIONS) {
      const y = getTerrainHeight(st.x, st.z);
      const grp = new THREE.Group();
      grp.position.set(st.x, y, st.z);
      grp.rotation.y = st.yaw;

      // Concrete forecourt pad
      const pad = new THREE.Mesh(
        new THREE.PlaneGeometry(18, 14),
        new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 })
      );
      pad.rotation.x = -Math.PI / 2;
      pad.position.y = 0.06;
      pad.receiveShadow = true;
      grp.add(pad);

      // Illuminated Canopy Roof
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(15, 0.7, 9), canopyMat);
      canopy.position.set(0, 5.4, 0);
      canopy.castShadow = true;
      grp.add(canopy);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(15.3, 0.5, 9.3), brandMat);
      stripe.position.set(0, 5.55, 0);
      grp.add(stripe);

      // 4 Canopy Pillars + 2 Fuel Pump Islands
      for (const px of [-5.2, 5.2]) {
        for (const pz of [-2.8, 2.8]) {
          const p = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 5.4, 8), pillarMat);
          p.position.set(px, 2.7, pz);
          p.castShadow = true;
          grp.add(p);
        }
      }

      for (const ix of [-3.2, 3.2]) {
        const island = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.3, 4.2), pillarMat);
        island.position.set(ix, 0.15, 0);
        const pump = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.9, 0.7), pumpMat);
        pump.position.set(ix, 1.15, 0);
        pump.castShadow = true;
        const screen = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 0.76), yellowMat);
        screen.position.set(ix, 1.55, 0);
        grp.add(island, pump, screen);
      }

      // Small Shop Kiosk behind the canopy (-Z side)
      const kiosk = new THREE.Mesh(new THREE.BoxGeometry(10, 3.8, 4.5), kioskMat);
      kiosk.position.set(0, 1.9, -6.8);
      kiosk.castShadow = true;
      kiosk.receiveShadow = true;
      grp.add(kiosk);

      // Price Totem Sign beside the station
      const totemPole = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.2, 0.45), pillarMat);
      totemPole.position.set(8.2, 3.6, 3.5);
      const totemBoard = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.2, 0.5), brandMat);
      totemBoard.position.set(8.2, 5.6, 3.5);
      grp.add(totemPole, totemBoard);

      // Glowing Cyan Service Ring in center lane
      const ring = new THREE.Mesh(new THREE.RingGeometry(2.8, 3.6, 28), padMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0, 0.12, 0);
      grp.add(ring);
      this.padRings.push(ring);

      // Warm overhead canopy point light
      const light = new THREE.PointLight(0xe0f2fe, 24, 26, 1.4);
      light.position.set(0, 4.8, 0);
      grp.add(light);

      scene.add(grp);

      // Collider only for the rear shop kiosk so cars drive smoothly under the canopy!
      const cos = Math.cos(st.yaw);
      const sin = Math.sin(st.yaw);
      const kx = st.x + -6.8 * sin;
      const kz = st.z + -6.8 * cos;
      addBoxCollider(kx, kz, 10.2, 4.8);
    }
  }

  findNearbyStation(pos, maxDist = 8.8) {
    for (const st of GAS_STATIONS) {
      if (Math.hypot(pos.x - st.x, pos.z - st.z) <= maxDist) {
        return st;
      }
    }
    return null;
  }

  update(dt, nowSec) {
    const pulse = 1 + Math.sin(nowSec * 4) * 0.05;
    for (const r of this.padRings) {
      r.scale.setScalar(pulse);
    }
  }

  _bindUI() {
    this.overlay = document.getElementById('gas-overlay');
    this.elTitle = document.getElementById('gas-title');
    this.elMoney = document.getElementById('gas-money');
    this.elFuelInfo = document.getElementById('gas-fuel-info');
    this.elRefuelBtn = document.getElementById('gas-refuel-btn');
    this.elDamageInfo = document.getElementById('gas-damage-info');
    this.elRepairBtn = document.getElementById('gas-repair-btn');
    this.holdingRefuelBtn = false;
    this.fuelCostAccum = 0;

    document.getElementById('gas-close').addEventListener('click', () => this.close());
    this.elRefuelBtn.addEventListener('pointerdown', () => { this.holdingRefuelBtn = true; });
    window.addEventListener('pointerup', () => { this.holdingRefuelBtn = false; });
    this.elRepairBtn.addEventListener('click', () => this._handleRepair());
  }

  open(station, vehicle) {
    if (!vehicle) return;
    this.isOpen = true;
    this.currentStation = station;
    this.currentVehicle = vehicle;
    this.holdingRefuelBtn = false;
    if (document.pointerLockElement && document.exitPointerLock) {
      document.exitPointerLock();
    }
    this._renderUI();
    this.overlay.classList.remove('hidden');
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.holdingRefuelBtn = false;
    sound.setFuelPumpActive(false);
    this.overlay.classList.add('hidden');
  }

  refreshIfOpen() {
    if (this.isOpen) this._renderUI();
  }

  // Active live hold-to-refuel (called every frame when holding G in pump zone or holding modal button)
  updateRefuel(dt, vehicle, keyGHold) {
    const inZone = vehicle && this.findNearbyStation(vehicle.pos);
    const active = !!inZone && (keyGHold || (this.isOpen && this.holdingRefuelBtn));
    if (!active || vehicle.fuel >= vehicle.fuelCapacity - 0.05) {
      sound.setFuelPumpActive(false);
      return false;
    }

    const litersAdded = Math.min(vehicle.fuelCapacity - vehicle.fuel, 18 * dt);
    const euroCost = litersAdded * 1.4;
    // Allow free emergency trickle if player has 0€, otherwise deduct live!
    if (this.garageSystem.money > 0) {
      this.fuelCostAccum += euroCost;
      if (this.fuelCostAccum >= 1) {
        const deduct = Math.min(this.garageSystem.money, Math.floor(this.fuelCostAccum));
        this.fuelCostAccum -= deduct;
        this.garageSystem.addMoney(-deduct);
      }
    }
    vehicle.refuel(litersAdded);
    sound.setFuelPumpActive(true);
    if (this.isOpen) this._renderUI();
    return true;
  }

  _getRepairCost(v) {
    const integrity = v.getOverallIntegrity();
    if (integrity >= 100 && !v.engineDamaged) return 0;
    const rawCost = Math.max(40, Math.round((100 - integrity) * 2.5));
    return this.garageSystem.money < rawCost ? 0 : rawCost;
  }

  _handleRepair() {
    const v = this.currentVehicle;
    if (!v) return;
    const cost = this._getRepairCost(v);
    if (cost > 0) this.garageSystem.addMoney(-cost);
    v.repairAll();
    sound.playRepair();
    this._renderUI();
  }

  _renderUI() {
    const v = this.currentVehicle;
    const st = this.currentStation;
    if (!v || !st) return;

    this.elTitle.textContent = `${t(`gasStations.${st.id}`)} — ${t(`vehicles.${v.preset.id}`)}`;
    this.elMoney.textContent = `${this.garageSystem.money.toLocaleString('de-DE')} €`;

    // Live Fuel section
    const fuelPct = Math.round((v.fuel / v.fuelCapacity) * 100);
    const missing = Math.max(0, v.fuelCapacity - v.fuel);
    this.elFuelInfo.textContent = `${Math.round(v.fuel)} / ${v.fuelCapacity} L (${fuelPct}%)`;
    if (missing < 0.5) {
      this.elRefuelBtn.textContent = t('tankFull');
      this.elRefuelBtn.disabled = true;
    } else {
      this.elRefuelBtn.textContent = t('refuelHoldBtn');
      this.elRefuelBtn.disabled = false;
    }

    // Repair section
    const damagedKeys = v.getDamagedPartKeys();
    const integrity = v.getOverallIntegrity();
    const repairCost = this._getRepairCost(v);
    if (damagedKeys.length === 0) {
      this.elDamageInfo.textContent = `${t('integrityLabel')}: 100% — ${t('allPartsOk')}`;
      this.elRepairBtn.textContent = t('repairFree');
      this.elRepairBtn.disabled = true;
    } else {
      const partNames = damagedKeys.map((k) => t(`parts.${k}`)).join(', ');
      this.elDamageInfo.textContent = `${t('integrityLabel')}: ${integrity}% (${partNames})`;
      this.elRepairBtn.textContent =
        repairCost === 0 ? `${t('repairAllBtn')} (${t('free')})` : `${t('repairAllBtn')} (${repairCost} €)`;
      this.elRepairBtn.disabled = false;
    }
  }
}
