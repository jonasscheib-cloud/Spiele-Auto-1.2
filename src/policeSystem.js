import * as THREE from 'three';
import { addBoxCollider, getTerrainHeight } from './worldData.js';
import { t } from './i18n.js';
import { SPECIAL_BUILDINGS } from './mapConfig.js';
import { sound } from './audio.js';

export const POLICE_STATION = {
  id: 'city-police',
  poiId: SPECIAL_BUILDINGS.police.id,
  x: SPECIAL_BUILDINGS.police.x,
  z: SPECIAL_BUILDINGS.police.z,
  padX: SPECIAL_BUILDINGS.police.padX,
  padZ: SPECIAL_BUILDINGS.police.padZ,
  towDropX: SPECIAL_BUILDINGS.police.towDropX,
  towDropZ: SPECIAL_BUILDINGS.police.towDropZ,
};

function createPolizeiSignTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 56);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('POLIZEI', 128, 34);
  return new THREE.CanvasTexture(c);
}

// Standalone modular 3D German Police Patrol Car (calm patrol, no pursuit)
export function buildPoliceCarMesh() {
  const g = new THREE.Group();
  const silverMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.32, metalness: 0.45 });
  const blueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.35, metalness: 0.35 });
  const neonYellowMat = new THREE.MeshStandardMaterial({ color: 0xd9f99d, roughness: 0.4 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.18, metalness: 0.8 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.7, roughness: 0.25 });

  // Lower body
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.74, 4.45), silverMat);
  base.position.y = 0.72;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  // Blue hood & side Polizei stripes
  const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.06, 1.35), blueMat);
  hoodStripe.position.set(0, 1.11, 1.42);
  g.add(hoodStripe);

  for (const sx of [-1.04, 1.04]) {
    const sideBlue = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.3, 3.85), blueMat);
    sideBlue.position.set(sx, 0.76, 0);
    g.add(sideBlue);
    const sideAccent = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 3.6), neonYellowMat);
    sideAccent.position.set(sx, 0.6, 0);
    g.add(sideAccent);
  }

  // Cabin + windows
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.64, 2.28), silverMat);
  cab.position.set(0, 1.36, -0.18);
  cab.castShadow = true;
  g.add(cab);

  const win = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.42, 2.08), glassMat);
  win.position.set(0, 1.38, -0.18);
  g.add(win);

  // Roof lightbar (gentle alternating blue patrol LEDs)
  const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.1, 0.28), new THREE.MeshStandardMaterial({ color: 0x334155 }));
  barBase.position.set(0, 1.72, -0.08);
  g.add(barBase);

  const blueLeftMat = new THREE.MeshStandardMaterial({
    color: 0x3b82f6,
    emissive: 0x2563eb,
    emissiveIntensity: 0.4,
    roughness: 0.2,
  });
  const blueRightMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.4,
    roughness: 0.2,
  });
  const ledL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.24), blueLeftMat);
  ledL.position.set(-0.34, 1.78, -0.08);
  const ledR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.24), blueRightMat);
  ledR.position.set(0.34, 1.78, -0.08);
  g.add(ledL, ledR);

  // Headlights (+Z) & Taillights (-Z)
  const hlMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xe0f2fe, emissiveIntensity: 0.2 });
  const tlMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0xef4444, emissiveIntensity: 0.3 });
  const lightGeo = new THREE.BoxGeometry(0.38, 0.18, 0.08);
  for (const sx of [-0.68, 0.68]) {
    const hl = new THREE.Mesh(lightGeo, hlMat);
    hl.position.set(sx, 0.78, 2.24);
    g.add(hl);
    const tl = new THREE.Mesh(lightGeo, tlMat);
    tl.position.set(sx, 0.78, -2.24);
    g.add(tl);
  }

  // Wheels
  const wGeo = new THREE.CylinderGeometry(0.39, 0.39, 0.32, 12);
  wGeo.rotateZ(Math.PI / 2);
  const rGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.34, 10);
  rGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[-1.02, 1.38], [1.02, 1.38], [-1.02, -1.38], [1.02, -1.38]]) {
    const w = new THREE.Mesh(wGeo, wheelMat);
    w.position.set(wx, 0.39, wz);
    const rim = new THREE.Mesh(rGeo, rimMat);
    rim.position.set(wx, 0.39, wz);
    g.add(w, rim);
  }

  return { group: g, blueLeftMat, blueRightMat, hlMat, tlMat };
}

// Standalone modular 3D Police Station building with parking lot & driveway
export function buildPoliceStationMesh() {
  const grp = new THREE.Group();
  const y = getTerrainHeight(POLICE_STATION.x, POLICE_STATION.z);
  grp.position.set(POLICE_STATION.x, y, POLICE_STATION.z);

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 });
  const blueTrimMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.4, metalness: 0.25 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75 });
  const winMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0xbae6fd,
    emissiveIntensity: 0,
    roughness: 0.15,
    metalness: 0.6,
  });
  const signTex = createPolizeiSignTexture();
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: 0x2563eb,
    emissiveIntensity: 0.35,
    roughness: 0.3,
  });

  // Paved courtyard & parking lot (connects cleanly to Connector road on +X and City Street on +Z)
  const lot = new THREE.Mesh(new THREE.PlaneGeometry(54, 50), concreteMat);
  lot.rotation.x = -Math.PI / 2;
  lot.position.set(4, 0.06, 2);
  lot.receiveShadow = true;
  grp.add(lot);

  // Parking bay white stripes (south & east parking bays)
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  for (let i = 0; i < 4; i++) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 6.2), stripeMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(-10 + i * 4.5, 0.08, 17);
    grp.add(line);
  }
  for (let i = 0; i < 3; i++) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 0.22), stripeMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(17, 0.08, -12 + i * 4.5);
    grp.add(line);
  }

  // Main 2-story Police Station building
  const mainBldg = new THREE.Mesh(new THREE.BoxGeometry(22, 9.5, 16), wallMat);
  mainBldg.position.set(-6, 4.75, -4);
  mainBldg.castShadow = true;
  mainBldg.receiveShadow = true;
  grp.add(mainBldg);

  // Blue architectural band around upper facade
  const band = new THREE.Mesh(new THREE.BoxGeometry(22.4, 1.4, 16.4), blueTrimMat);
  band.position.set(-6, 8.6, -4);
  grp.add(band);

  // Roof parapet & communications antenna
  const roof = new THREE.Mesh(new THREE.BoxGeometry(22.6, 0.6, 16.6), roofMat);
  roof.position.set(-6, 9.8, -4);
  grp.add(roof);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 5.5, 8), roofMat);
  mast.position.set(-12, 12.6, -8);
  grp.add(mast);

  // Entrance canopy facing +X (toward Connector Road)
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.45, 7.2), blueTrimMat);
  canopy.position.set(7.2, 3.8, -4);
  canopy.castShadow = true;
  grp.add(canopy);
  for (const pz of [-7.0, -1.0]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 3.8, 8), roofMat);
    pillar.position.set(9.1, 1.9, pz);
    grp.add(pillar);
  }

  // Illuminated windows on +X and +Z facades
  for (const rowY of [2.5, 6.2]) {
    for (const wz of [-9.0, -4.0, 1.0]) {
      if (rowY < 3 && wz === -4.0) continue; // front door slot
      const wEast = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.8, 2.8), winMat);
      wEast.position.set(5.05, rowY, wz);
      grp.add(wEast);
    }
    for (const wx of [-13, -8, -3, 2]) {
      const wSouth = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.8, 0.16), winMat);
      wSouth.position.set(wx, rowY, 4.05);
      grp.add(wSouth);
    }
  }

  // Front glass doors
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.0, 3.2), winMat);
  door.position.set(5.04, 1.5, -4);
  grp.add(door);

  // POLIZEI illuminated roof signs (facing +X and +Z)
  const signEast = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.8, 7.4), signMat);
  signEast.position.set(5.3, 11.1, -4);
  const signSouth = new THREE.Mesh(new THREE.BoxGeometry(7.4, 1.8, 0.35), signMat);
  signSouth.position.set(-6, 11.1, 4.2);
  grp.add(signEast, signSouth);

  // Subtle blue beacon sphere above entrance
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0x3b82f6,
    emissive: 0x2563eb,
    emissiveIntensity: 0.7,
  });
  const entranceLamp = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 12), lampMat);
  entranceLamp.position.set(9.2, 4.3, -4);
  grp.add(entranceLamp);

  // Parked display cruiser in bay 1
  const parkedCar = buildPoliceCarMesh();
  parkedCar.group.position.set(-7.8, 0.05, 17);
  parkedCar.group.rotation.y = 0;
  grp.add(parkedCar.group);

  // Interaction pad ring in front of station (calm patrol job trigger)
  const padMat = new THREE.MeshBasicMaterial({
    color: 0x3b82f6,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
  });
  const padRing = new THREE.Mesh(new THREE.RingGeometry(3.2, 4.1, 28), padMat);
  padRing.rotation.x = -Math.PI / 2;
  padRing.position.set(POLICE_STATION.padX - POLICE_STATION.x, 0.12, POLICE_STATION.padZ - POLICE_STATION.z);
  grp.add(padRing);

  // Register collider for the main station building
  addBoxCollider(POLICE_STATION.x - 6, POLICE_STATION.z - 4, 22.4, 16.4);

  return { group: grp, winMat, signMat, padRing, parkedCar };
}

const PATROL_ROUTES = [
  // Route 1: City patrol loop
  {
    speed: 14,
    lightbarOn: true,
    waypoints: [
      [-95, -95],
      [-285, -95],
      [-285, -285],
      [-95, -285],
    ],
  },
  // Route 2: Connector Road North <-> South
  {
    speed: 17,
    lightbarOn: false,
    waypoints: [
      [3.8, -360],
      [3.8, 340],
      [-3.8, 340],
      [-3.8, -360],
    ],
  },
  // Route 3: Autobahn calm cruise
  {
    speed: 26,
    lightbarOn: true,
    waypoints: [
      [-410, 9.2],
      [410, 9.2],
      [410, -9.2],
      [-410, -9.2],
    ],
  },
  // Route 4: Village & Lake patrol
  {
    speed: 13,
    lightbarOn: false,
    waypoints: [
      [-15, 72],
      [-310, 72],
      [-310, 78],
      [-15, 78],
    ],
  },
];

const PATROL_JOB_CHECKPOINTS = [
  { name: 'Stadt-Park', x: -142, z: -95 },
  { name: 'Dorf-Platz', x: -220, z: 75 },
  { name: 'Flughafen-Zufahrt', x: 75, z: 115 },
  { name: 'Autobahn-Ost', x: 220, z: 6 },
  { name: 'Polizeistation', x: POLICE_STATION.padX, z: POLICE_STATION.padZ },
];

export class PoliceSystem {
  constructor(scene, garageSystem, minimap, onToast, saveManager) {
    this.scene = scene;
    this.garageSystem = garageSystem;
    this.minimap = minimap;
    this.onToast = onToast;
    this.saveManager = saveManager;

    this.station = buildPoliceStationMesh();
    scene.add(this.station.group);

    this.patrolCars = [];
    this._spawnPatrolCars(scene);

    // Calm patrol / escort job state (never chases player!)
    this.activePatrolJob = null; // { cpIdx, checkpoints, timeLeft, bonus, lastCrashSeen }
    this.cpBeacon = this._buildCheckpointBeacon(scene);
    this.elJobHud = document.getElementById('job-hud');
    this.elJobTitle = document.getElementById('job-title');
    this.elJobInfo = document.getElementById('job-info');
  }

  _buildCheckpointBeacon(scene) {
    const grp = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(4.2, 5.4, 28),
      new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.22;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(4.4, 4.4, 42, 18, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false })
    );
    beam.position.y = 21;
    grp.add(ring, beam);
    grp.visible = false;
    scene.add(grp);
    return grp;
  }

  _spawnPatrolCars(scene) {
    for (let i = 0; i < PATROL_ROUTES.length; i++) {
      const route = PATROL_ROUTES[i];
      const carVisual = buildPoliceCarMesh();
      const startWp = route.waypoints[0];
      carVisual.group.position.set(startWp[0], 0, startWp[1]);
      scene.add(carVisual.group);
      this.patrolCars.push({
        ...carVisual,
        x: startWp[0],
        z: startWp[1],
        yaw: 0,
        waypoints: route.waypoints,
        wpIdx: 1,
        baseSpeed: route.speed,
        speed: route.speed,
        lightbarOn: route.lightbarOn,
        phaseOffset: i * 1.7,
      });
    }
  }

  findNearbyStationPad(pos, maxDist = 8.5) {
    if (this.activePatrolJob) return null;
    const d = Math.hypot(pos.x - POLICE_STATION.padX, pos.z - POLICE_STATION.padZ);
    return d <= maxDist ? POLICE_STATION : null;
  }

  startPatrolJob(vehicle) {
    if (this.activePatrolJob) return;
    this.activePatrolJob = {
      cpIdx: 0,
      checkpoints: PATROL_JOB_CHECKPOINTS,
      timeLeft: 135,
      basePay: 650,
      bonus: 250,
      lastCrashSeen: vehicle ? vehicle.lastImpactTime : -999,
    };
    this._placeNextCheckpoint();
    sound.playChime();
    if (this.onToast) this.onToast(t('policeJobStarted'));
  }

  _placeNextCheckpoint() {
    if (!this.activePatrolJob) return;
    const cp = this.activePatrolJob.checkpoints[this.activePatrolJob.cpIdx];
    const y = getTerrainHeight(cp.x, cp.z);
    this.cpBeacon.position.set(cp.x, y, cp.z);
    this.cpBeacon.visible = true;
    this.minimap.setRouteTarget(cp.x, cp.z);
  }

  cancelPatrolJob() {
    this.activePatrolJob = null;
    this.cpBeacon.visible = false;
    if (this.elJobHud) this.elJobHud.classList.add('hidden');
  }

  update(dt, nightFactor, nowSec, playerPos, activeVehicle, otherTraffic = []) {
    // Update station night lighting & pad pulse
    this.station.winMat.emissiveIntensity = 0.08 + nightFactor * 1.35;
    this.station.signMat.emissiveIntensity = 0.25 + nightFactor * 1.1;
    const pulse = 1 + Math.sin(nowSec * 3.5) * 0.05;
    this.station.padRing.scale.setScalar(pulse);
    this.station.parkedCar.hlMat.emissiveIntensity = 0.1 + nightFactor * 0.5;

    // Update patrolling police cruisers (peaceful traffic behavior, NO chasing!)
    for (const car of this.patrolCars) {
      const target = car.waypoints[car.wpIdx];
      const dx = target[0] - car.x;
      const dz = target[1] - car.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 4.5) {
        car.wpIdx = (car.wpIdx + 1) % car.waypoints.length;
      } else {
        const dirX = dx / dist;
        const dirZ = dz / dist;

        // Check distance to player or other traffic directly ahead
        let targetSpeed = car.baseSpeed;
        if (playerPos) {
          const pdx = playerPos.x - car.x;
          const pdz = playerPos.z - car.z;
          const pDist = Math.hypot(pdx, pdz);
          const aheadDot = (pdx * dirX + pdz * dirZ) / (pDist || 1);
          if (pDist < 16 && aheadDot > 0.55) {
            targetSpeed = pDist < 8 ? 0 : car.baseSpeed * 0.25;
          }
        }
        for (const ot of otherTraffic) {
          const odx = ot.x - car.x;
          const odz = ot.z - car.z;
          const oDist = Math.hypot(odx, odz);
          if (oDist > 0.1 && oDist < 14) {
            const aheadDot = (odx * dirX + odz * dirZ) / oDist;
            if (aheadDot > 0.7) {
              targetSpeed = Math.min(targetSpeed, oDist < 7 ? 0 : car.baseSpeed * 0.3);
            }
          }
        }

        car.speed = THREE.MathUtils.lerp(car.speed, targetSpeed, Math.min(1, dt * 5));
        car.x += dirX * car.speed * dt;
        car.z += dirZ * car.speed * dt;
        const groundY = getTerrainHeight(car.x, car.z);
        car.group.position.set(car.x, Math.max(0, groundY), car.z);

        const desiredYaw = Math.atan2(dx, dz);
        let diff = desiredYaw - car.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        car.yaw += diff * Math.min(1, dt * 6);
        car.group.rotation.y = car.yaw;
      }

      // Headlights & taillights automatically turn on in dusk/night
      car.hlMat.emissiveIntensity = 0.2 + nightFactor * 2.2;
      car.tlMat.emissiveIntensity = (car.speed < car.baseSpeed * 0.4 ? 1.8 : 0.3) + nightFactor * 1.1;

      // Gentle blue patrol beacon pulse (calm ambiance, not aggressive)
      if (car.lightbarOn) {
        const wave = Math.sin(nowSec * 5.0 + car.phaseOffset);
        const boost = 0.5 + nightFactor * 1.2;
        car.blueLeftMat.emissiveIntensity = wave > 0 ? 1.8 * boost : 0.2;
        car.blueRightMat.emissiveIntensity = wave <= 0 ? 1.8 * boost : 0.2;
      } else {
        car.blueLeftMat.emissiveIntensity = 0.25 + nightFactor * 0.4;
        car.blueRightMat.emissiveIntensity = 0.25 + nightFactor * 0.4;
      }
    }

    // Update active calm patrol job
    if (!this.activePatrolJob) return;

    const job = this.activePatrolJob;
    job.timeLeft -= dt;
    if (activeVehicle && activeVehicle.lastImpactTime > job.lastCrashSeen) {
      job.lastCrashSeen = activeVehicle.lastImpactTime;
      job.bonus = Math.max(0, job.bonus - 60);
    }

    if (job.timeLeft <= 0) {
      if (this.onToast) this.onToast(t('jobFailed'));
      this.cancelPatrolJob();
      return;
    }

    const cp = job.checkpoints[job.cpIdx];
    if (activeVehicle && Math.hypot(activeVehicle.pos.x - cp.x, activeVehicle.pos.z - cp.z) < 12) {
      job.cpIdx++;
      if (job.cpIdx >= job.checkpoints.length) {
        const total = job.basePay + job.bonus;
        this.garageSystem.addMoney(total);
        if (this.saveManager) {
          this.saveManager.incrementStat('policeJobsCompleted', 1);
          this.saveManager.incrementStat('jobsCompleted', 1);
        }
        sound.playVictory();
        if (this.onToast) this.onToast(t('policeJobComplete', { prize: total, bonus: job.bonus }));
        this.cancelPatrolJob();
        return;
      } else {
        sound.playChime();
        this._placeNextCheckpoint();
      }
    }

    if (this.elJobHud && this.elJobTitle && this.elJobInfo) {
      const curCp = job.checkpoints[job.cpIdx];
      this.elJobTitle.textContent = t('policeJobActive', {
        step: job.cpIdx + 1,
        total: job.checkpoints.length,
        dest: curCp.name,
      });
      this.elJobInfo.textContent = `${t('jobTimeLeft')}: ${Math.ceil(job.timeLeft)}s · ${t('jobBonus')}: ${job.bonus} €`;
      this.elJobHud.classList.remove('hidden');
    }
  }
}
