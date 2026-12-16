import * as THREE from 'three';
import { getTerrainHeight } from './worldData.js';
import { GARAGES } from './garageAndUpgrades.js';
import { POLICE_STATION } from './policeSystem.js';
import { t } from './i18n.js';
import { sound } from './audio.js';

// Roadside breakdown spots across Mountain Road, Swamp, Harbor, Airport, Bridge & Small Island
const BREAKDOWN_SPOTS = [
  { id: 'hw-east', x: 120, z: 132, yaw: Math.PI / 2, color: 0xef4444, reward: 620 },
  { id: 'hw-west', x: -940, z: 108, yaw: -Math.PI / 2, color: 0x3b82f6, reward: 580 },
  { id: 'village-rd', x: -1140, z: 520, yaw: 0.3, color: 0x10b981, reward: 650 },
  { id: 'city-north', x: -490, z: -890, yaw: -0.7, color: 0xf59e0b, reward: 700 },
  { id: 'airport-acc', x: 420, z: -520, yaw: Math.PI / 2, color: 0x8b5cf6, reward: 640 },
  { id: 'connector-south', x: 1240, z: 860, yaw: -Math.PI * 0.72, color: 0x64748b, reward: 720 },
];

// Standalone modular broken-down roadside vehicle mesh
export function buildBreakdownCarMesh(colorHex) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.6, metalness: 0.25 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.7 });
  const hazardMat = new THREE.MeshStandardMaterial({ color: 0xb45309, emissive: 0xf59e0b, emissiveIntensity: 0 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.7, 4.2), bodyMat);
  base.position.y = 0.68;
  base.castShadow = true;
  g.add(base);

  // Slightly popped hood to indicate engine breakdown
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.1, 1.3), bodyMat);
  hood.position.set(0, 1.12, 1.35);
  hood.rotation.x = -0.22;
  g.add(hood);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.62, 2.15), bodyMat);
  cab.position.set(0, 1.3, -0.2);
  cab.castShadow = true;
  g.add(cab);

  const win = new THREE.Mesh(new THREE.BoxGeometry(1.79, 0.42, 1.95), glassMat);
  win.position.set(0, 1.32, -0.2);
  g.add(win);

  // Hazard flashers (front & rear)
  const hGeo = new THREE.BoxGeometry(0.26, 0.16, 0.1);
  for (const sx of [-0.72, 0.72]) {
    for (const sz of [2.12, -2.12]) {
      const h = new THREE.Mesh(hGeo, hazardMat);
      h.position.set(sx, 0.74, sz);
      g.add(h);
    }
  }

  // Wheels
  const wGeo = new THREE.CylinderGeometry(0.37, 0.37, 0.3, 10);
  wGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[-1.0, 1.28], [1.0, 1.28], [-1.0, -1.28], [1.0, -1.28]]) {
    const w = new THREE.Mesh(wGeo, darkMat);
    w.position.set(wx, 0.37, wz);
    g.add(w);
  }

  // Amber pickup ring around the breakdown car
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(3.2, 4.0, 24),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.6, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.12;
  g.add(ring);

  return { group: g, hazardMat, ring };
}

export class TowServiceSystem {
  constructor(scene, garageSystem, minimap, onToast, saveManager) {
    this.scene = scene;
    this.garageSystem = garageSystem;
    this.minimap = minimap;
    this.onToast = onToast;
    this.saveManager = saveManager;

    this.breakdowns = [];
    this.activeTow = null; // { breakdown, dest, reward }
    this.respawnTimer = 0;

    // Visible 3D tow bar connecting player vehicle to towed vehicle
    const barMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.6, roughness: 0.35 });
    this.towBar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 8), barMat);
    this.towBar.visible = false;
    scene.add(this.towBar);

    // Dropoff beacon
    this.dropBeacon = this._buildDropBeacon(scene);
    this.elJobHud = document.getElementById('job-hud');
    this.elJobTitle = document.getElementById('job-title');
    this.elJobInfo = document.getElementById('job-info');

    this._spawnInitialBreakdowns();
  }

  _buildDropBeacon(scene) {
    const grp = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(4.5, 5.8, 28),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.22;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(4.6, 4.6, 40, 18, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })
    );
    beam.position.y = 20;
    grp.add(ring, beam);
    grp.visible = false;
    scene.add(grp);
    return grp;
  }

  _spawnInitialBreakdowns() {
    // Keep 3 active broken-down cars across the map at a time
    const indices = [0, 2, 4];
    for (const idx of indices) {
      this._spawnBreakdown(BREAKDOWN_SPOTS[idx]);
    }
  }

  _spawnBreakdown(spot) {
    if (this.breakdowns.some((b) => b.spot.id === spot.id)) return;
    const visual = buildBreakdownCarMesh(spot.color);
    const y = getTerrainHeight(spot.x, spot.z);
    visual.group.position.set(spot.x, y, spot.z);
    visual.group.rotation.y = spot.yaw;
    this.scene.add(visual.group);
    this.breakdowns.push({
      spot,
      ...visual,
      pos: new THREE.Vector3(spot.x, y, spot.z),
      yaw: spot.yaw,
      attached: false,
    });
  }

  findNearbyBreakdown(pos, maxDist = 8.5) {
    if (this.activeTow) return null;
    for (const b of this.breakdowns) {
      if (b.attached) continue;
      if (Math.hypot(pos.x - b.pos.x, pos.z - b.pos.z) <= maxDist) {
        return b;
      }
    }
    return null;
  }

  attachBreakdown(breakdown, vehicle) {
    if (!vehicle || this.activeTow) return;
    breakdown.attached = true;
    breakdown.ring.visible = false;

    // Choose drop-off: either nearest Garage or the Police Station impound!
    const dropTargets = [
      ...GARAGES.map((g) => ({ x: g.x, z: g.z, label: t(`garages.${g.id}`) })),
      { x: POLICE_STATION.towDropX, z: POLICE_STATION.towDropZ, label: t('policeStationName') },
    ];
    // Pick a drop-off that is at least 110m away for a rewarding tow drive
    const candidates = dropTargets.filter((d) => Math.hypot(d.x - breakdown.pos.x, d.z - breakdown.pos.z) > 110);
    const dest = candidates.length
      ? candidates[Math.floor(Math.random() * candidates.length)]
      : dropTargets[0];

    this.activeTow = {
      breakdown,
      dest,
      reward: breakdown.spot.reward,
    };

    const dy = getTerrainHeight(dest.x, dest.z);
    this.dropBeacon.position.set(dest.x, dy, dest.z);
    this.dropBeacon.visible = true;
    this.towBar.visible = true;
    this.minimap.setRouteTarget(dest.x, dest.z);
    sound.playChime();
    if (this.onToast) this.onToast(t('towAttachedToast', { dest: dest.label }));
  }

  cancelTow() {
    if (!this.activeTow) return;
    const b = this.activeTow.breakdown;
    b.attached = false;
    b.ring.visible = true;
    this.activeTow = null;
    this.towBar.visible = false;
    this.dropBeacon.visible = false;
    if (this.elJobHud) this.elJobHud.classList.add('hidden');
  }

  update(dt, nowSec, activeVehicle, particles) {
    // Respawn a new breakdown if fewer than 3 exist
    if (this.breakdowns.length < 3) {
      this.respawnTimer += dt;
      if (this.respawnTimer > 12) {
        this.respawnTimer = 0;
        const available = BREAKDOWN_SPOTS.filter((s) => !this.breakdowns.some((b) => b.spot.id === s.id));
        if (available.length > 0) {
          this._spawnBreakdown(available[Math.floor(Math.random() * available.length)]);
        }
      }
    }

    const blinkOn = Math.floor(nowSec * 3.4) % 2 === 0;
    for (const b of this.breakdowns) {
      b.hazardMat.emissiveIntensity = blinkOn ? 2.8 : 0.1;
      if (!b.attached && particles && Math.random() < 0.14) {
        const fwdX = Math.sin(b.yaw);
        const fwdZ = Math.cos(b.yaw);
        particles.emit(
          b.pos.x + fwdX * 1.4,
          b.pos.y + 1.15,
          b.pos.z + fwdZ * 1.4,
          (Math.random() - 0.5) * 0.5,
          1.3,
          (Math.random() - 0.5) * 0.5,
          0x64748b,
          0.8,
          0.9,
          true
        );
      }
    }

    if (!this.activeTow || !activeVehicle) return;

    const { breakdown, dest, reward } = this.activeTow;

    // Towed vehicle trailing physics behind player vehicle rear hitch
    const fwdX = Math.sin(activeVehicle.yaw);
    const fwdZ = Math.cos(activeVehicle.yaw);
    const hitchX = activeVehicle.pos.x - fwdX * (activeVehicle.preset.length * 0.52);
    const hitchZ = activeVehicle.pos.z - fwdZ * (activeVehicle.preset.length * 0.52);
    const hitchY = activeVehicle.pos.y + 0.55;

    const towDist = 4.6;
    const dx = hitchX - breakdown.pos.x;
    const dz = hitchZ - breakdown.pos.z;
    const dist = Math.hypot(dx, dz) || 0.001;

    if (dist > towDist) {
      const pull = dist - towDist;
      breakdown.pos.x += (dx / dist) * pull;
      breakdown.pos.z += (dz / dist) * pull;
    }
    breakdown.pos.y = getTerrainHeight(breakdown.pos.x, breakdown.pos.z);
    breakdown.yaw = Math.atan2(dx, dz);
    breakdown.group.position.copy(breakdown.pos);
    breakdown.group.rotation.y = breakdown.yaw;

    // Update visible 3D yellow tow bar between hitch & towed car front bumper
    const frontX = breakdown.pos.x + Math.sin(breakdown.yaw) * 2.0;
    const frontZ = breakdown.pos.z + Math.cos(breakdown.yaw) * 2.0;
    const frontY = breakdown.pos.y + 0.55;

    const p1 = new THREE.Vector3(hitchX, hitchY, hitchZ);
    const p2 = new THREE.Vector3(frontX, frontY, frontZ);
    const mid = p1.clone().add(p2).multiplyScalar(0.5);
    const barLen = Math.max(0.2, p1.distanceTo(p2));
    this.towBar.position.copy(mid);
    this.towBar.scale.set(1, barLen, 1);
    this.towBar.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      p2.clone().sub(p1).normalize()
    );

    // Check delivery at Garage or Police Station
    if (Math.hypot(activeVehicle.pos.x - dest.x, activeVehicle.pos.z - dest.z) < 13) {
      this.garageSystem.addMoney(reward);
      if (this.saveManager) {
        this.saveManager.incrementStat('towJobsCompleted', 1);
        this.saveManager.incrementStat('jobsCompleted', 1);
      }
      sound.playVictory();
      if (this.onToast) this.onToast(t('towCompleteToast', { prize: reward, dest: dest.label }));

      // Remove delivered breakdown
      this.scene.remove(breakdown.group);
      this.breakdowns = this.breakdowns.filter((b) => b !== breakdown);
      this.activeTow = null;
      this.towBar.visible = false;
      this.dropBeacon.visible = false;
      this.minimap.clearRoute();
      if (this.elJobHud) this.elJobHud.classList.add('hidden');
      return;
    }

    // Update job HUD
    const distRem = Math.round(Math.hypot(activeVehicle.pos.x - dest.x, activeVehicle.pos.z - dest.z));
    if (this.elJobHud && this.elJobTitle && this.elJobInfo) {
      this.elJobTitle.textContent = t('towActiveTitle', { dest: dest.label });
      this.elJobInfo.textContent = `${t('routeDist')}: ${distRem} m · ${t('towRewardLabel')}: ${reward} € · [X] ${t('raceCancel')}`;
      this.elJobHud.classList.remove('hidden');
    }
  }
}
