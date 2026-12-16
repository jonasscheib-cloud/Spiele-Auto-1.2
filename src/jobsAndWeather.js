import * as THREE from 'three';
import { getTerrainHeight } from './worldData.js';
import { t } from './i18n.js';
import { sound } from './audio.js';

export const TAXI_STOPS = [
  { id: 'city-stop', name: 'Stadt-Zentrum', x: -560, z: -120 },
  { id: 'village-stop', name: 'Hafen-Tor', x: -1280, z: 120 },
  { id: 'airport-stop', name: 'Flughafen-Terminal', x: 560, z: -900 },
  { id: 'desert-stop', name: 'Insel-Promenade', x: 1140, z: 940 },
];

export const COURIER_HUBS = [
  { id: 'airport-cargo', name: 'Flughafen-Cargo', x: 780, z: -920 },
  { id: 'lake-pier', name: 'Container-Hafen', x: -1460, z: -380 },
  { id: 'city-post', name: 'Insel-Bootssteg', x: 960, z: 1120 },
];

export const SPEED_CAMERAS = [
  { x: -720, z: 136, cooldown: 0 },
  { x: 565, z: 445, cooldown: 0 },
  { x: 16, z: -380, cooldown: 0 },
];

const STUNT_RAMPS = [
  { x: 380, z: -640 },
  { x: -1020, z: 460 },
  { x: 1220, z: -740 },
];

export class JobsAndStuntsSystem {
  constructor(scene, garageSystem, minimap, onToast, saveManager) {
    this.scene = scene;
    this.garageSystem = garageSystem;
    this.minimap = minimap;
    this.onToast = onToast;
    this.saveManager = saveManager;

    this.activeJob = null; // { type: 'taxi'|'courier'|'vip', dest, basePay, bonus, timeLeft, startImpactTime }
    this.dropoffRing = null;
    this.cameraFlashes = [];

    // Stunt jump & drift tracking
    this.jumpActive = false;
    this.jumpStartPos = new THREE.Vector3();
    this.rampCooldown = 0;
    this.airTime = 0;

    this.driftScore = 0;
    this.driftGraceTimer = 0;

    this._build3DMarkers(scene);
    this._bindUI();
  }

  _build3DMarkers(scene) {
    // Taxi stop yellow poles + rings
    const taxiMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.6, side: THREE.DoubleSide });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155 });
    const signYellow = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.5 });

    for (const s of TAXI_STOPS) {
      const y = getTerrainHeight(s.x, s.z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.6, 6), poleMat);
      pole.position.set(s.x + 4.5, y + 1.8, s.z);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.7, 0.18), signYellow);
      sign.position.set(s.x + 4.5, y + 3.4, s.z);
      const ring = new THREE.Mesh(new THREE.RingGeometry(3.2, 4.1, 24), taxiMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(s.x, y + 0.1, s.z);
      scene.add(pole, sign, ring);
    }

    // Courier hubs blue rings + cargo crates
    const courMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.6, side: THREE.DoubleSide });
    const crateMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.85 });
    for (const c of COURIER_HUBS) {
      const y = getTerrainHeight(c.x, c.z);
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.4, 1.6), crateMat);
      crate.position.set(c.x + 4.6, y + 0.7, c.z);
      const ring = new THREE.Mesh(new THREE.RingGeometry(3.2, 4.1, 24), courMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(c.x, y + 0.1, c.z);
      scene.add(crate, ring);
    }

    // 3 Speed Cameras (Radarfallen)
    const camBoxMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5 });
    const lensMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    for (const cam of SPEED_CAMERAS) {
      const y = getTerrainHeight(cam.x, cam.z);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.2, 8), poleMat);
      post.position.set(cam.x, y + 1.6, cam.z);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.85, 0.55), camBoxMat);
      head.position.set(cam.x, y + 3.3, cam.z);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.18, 12), lensMat);
      lens.position.set(cam.x, y + 3.4, cam.z + 0.3);
      scene.add(post, head, lens);

      const flashLight = new THREE.PointLight(0xffffff, 0, 35, 1.5);
      flashLight.position.set(cam.x, y + 3.5, cam.z);
      scene.add(flashLight);
      this.cameraFlashes.push({ light: flashLight, timer: 0 });
    }

    // Active Job Dropoff Beacon
    const dGroup = new THREE.Group();
    const dRing = new THREE.Mesh(
      new THREE.RingGeometry(4.5, 5.8, 28),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.8, side: THREE.DoubleSide })
    );
    dRing.rotation.x = -Math.PI / 2;
    dRing.position.y = 0.2;
    const dBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(4.8, 4.8, 45, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })
    );
    dBeam.position.y = 22.5;
    dGroup.add(dRing, dBeam);
    dGroup.visible = false;
    scene.add(dGroup);
    this.dropoffRing = dGroup;
  }

  _bindUI() {
    this.elJobHud = document.getElementById('job-hud');
    this.elJobTitle = document.getElementById('job-title');
    this.elJobInfo = document.getElementById('job-info');
  }

  findNearbyTaxi(pos, maxDist = 7.5) {
    if (this.activeJob) return null;
    for (const s of TAXI_STOPS) {
      if (Math.hypot(pos.x - s.x, pos.z - s.z) <= maxDist) return s;
    }
    return null;
  }

  findNearbyCourier(pos, maxDist = 7.5) {
    if (this.activeJob) return null;
    for (const c of COURIER_HUBS) {
      if (Math.hypot(pos.x - c.x, pos.z - c.z) <= maxDist) return c;
    }
    return null;
  }

  startTaxiJob(originStop, vehicle) {
    const others = TAXI_STOPS.filter((s) => s.id !== originStop.id);
    const dest = others[Math.floor(Math.random() * others.length)];
    this._launchJob('taxi', dest, 400, 220, 95, vehicle);
  }

  startCourierJob(originHub, vehicle) {
    const allTargets = [...TAXI_STOPS, ...COURIER_HUBS].filter((p) => p.id !== originHub.id);
    const dest = allTargets[Math.floor(Math.random() * allTargets.length)];
    this._launchJob('courier', dest, 550, 280, 75, vehicle);
  }

  startVipJob(vehicle) {
    const dest = TAXI_STOPS[Math.floor(Math.random() * TAXI_STOPS.length)];
    this._launchJob('vip', dest, 1050, 400, 80, vehicle);
  }

  _launchJob(type, dest, basePay, bonus, timeLimit, vehicle) {
    this.activeJob = {
      type,
      dest,
      basePay,
      bonus,
      maxBonus: bonus,
      timeLeft: timeLimit,
      lastCrashSeen: vehicle ? vehicle.lastImpactTime : -999,
    };
    const y = getTerrainHeight(dest.x, dest.z);
    this.dropoffRing.position.set(dest.x, y, dest.z);
    this.dropoffRing.visible = true;
    this.minimap.setRouteTarget(dest.x, dest.z);
    sound.playChime();
  }

  cancelJob() {
    this.activeJob = null;
    this.dropoffRing.visible = false;
    this.elJobHud.classList.add('hidden');
  }

  update(dt, vehicle) {
    if (this.rampCooldown > 0) this.rampCooldown -= dt;

    // Update speed camera flash decay
    for (const fl of this.cameraFlashes) {
      if (fl.timer > 0) {
        fl.timer -= dt;
        fl.light.intensity = Math.max(0, fl.timer * 140);
      }
    }

    // 1. Speed Cameras (Radarfallen) & Stunts (Jumps + Drift Combos)
    if (vehicle) {
      const kmh = Math.round(Math.abs(vehicle.speed) * 3.6);
      for (let i = 0; i < SPEED_CAMERAS.length; i++) {
        const cam = SPEED_CAMERAS[i];
        if (cam.cooldown > 0) cam.cooldown -= dt;
        if (cam.cooldown <= 0 && kmh >= 120 && Math.hypot(vehicle.pos.x - cam.x, vehicle.pos.z - cam.z) < 22) {
          cam.cooldown = 12;
          const bonus = Math.min(350, Math.round((kmh - 100) * 2.5));
          this.garageSystem.addMoney(bonus);
          this.cameraFlashes[i].timer = 0.28;
          sound.playFlash();
          this.onToast(t('toastRadar', { kmh, bonus }));
        }
      }

      // 2. Desert Stunt Ramps Launch + General Airborne Jump Detection!
      if (this.rampCooldown <= 0 && Math.abs(vehicle.speed) > 16) {
        for (const r of STUNT_RAMPS) {
          if (Math.hypot(vehicle.pos.x - r.x, vehicle.pos.z - r.z) < 8.5) {
            vehicle.velY = Math.min(18, Math.abs(vehicle.speed) * 0.42);
            vehicle.pos.y += 0.6;
            this.jumpActive = true;
            this.airTime = 0;
            this.jumpStartPos.copy(vehicle.pos);
            this.rampCooldown = 2.5;
            break;
          }
        }
      }

      if (!this.jumpActive && vehicle.isAirborne && Math.abs(vehicle.speed) > 12) {
        this.jumpActive = true;
        this.airTime = 0;
        this.jumpStartPos.copy(vehicle.pos);
      }

      if (this.jumpActive) {
        this.airTime += dt;
        const gY = getTerrainHeight(vehicle.pos.x, vehicle.pos.z);
        if (this.airTime > 0.25 && vehicle.pos.y <= gY + 0.2 && vehicle.velY <= 0.1) {
          const jumpDist = Math.round(Math.hypot(vehicle.pos.x - this.jumpStartPos.x, vehicle.pos.z - this.jumpStartPos.z));
          this.jumpActive = false;
          this.airTime = 0;
          if (jumpDist >= 12) {
            const bonus = jumpDist * 10;
            this.garageSystem.addMoney(bonus);
            if (this.saveManager) {
              this.saveManager.recordMaxStat('bestJumpM', jumpDist);
              this.saveManager.incrementStat('totalStuntBonus', bonus);
            }
            sound.playVictory();
            this.onToast(t('toastStunt', { dist: jumpDist, bonus }));
          }
        }
      }

      // 3. Stunt Drift Combo Detection!
      const isDrifting = !vehicle.isAirborne && Math.abs(vehicle.speed) > 8 && Math.abs(vehicle.lateralSpeed) > 3.6;
      if (isDrifting) {
        const ptsPerSec = Math.abs(vehicle.lateralSpeed) * Math.abs(vehicle.speed) * 1.4;
        this.driftScore += ptsPerSec * dt;
        this.driftGraceTimer = 0.85;
      } else if (this.driftScore > 0) {
        this.driftGraceTimer -= dt;
        if (this.driftGraceTimer <= 0) {
          const finalPts = Math.round(this.driftScore);
          this.driftScore = 0;
          if (finalPts >= 180) {
            const bonus = Math.min(450, Math.round(finalPts * 0.22));
            this.garageSystem.addMoney(bonus);
            if (this.saveManager) {
              this.saveManager.recordMaxStat('bestDriftPts', finalPts);
              this.saveManager.incrementStat('totalStuntBonus', bonus);
            }
            sound.playChime();
            this.onToast(t('toastDrift', { pts: finalPts, bonus }));
          }
        }
      }
    } else {
      this.driftScore = 0;
    }

    // 4. Active Taxi / Courier / VIP Job
    if (!this.activeJob) {
      return;
    }

    const job = this.activeJob;
    job.timeLeft -= dt;

    // Deduct accident-free bonus if player crashes during the job
    if (vehicle && vehicle.lastImpactTime > job.lastCrashSeen) {
      job.lastCrashSeen = vehicle.lastImpactTime;
      job.bonus = Math.max(0, job.bonus - 80);
    }

    if (job.timeLeft <= 0) {
      this.onToast(t('jobFailed'));
      this.cancelJob();
      return;
    }

    // Check arrival at destination
    if (vehicle && Math.hypot(vehicle.pos.x - job.dest.x, vehicle.pos.z - job.dest.z) < 12) {
      const total = job.basePay + job.bonus;
      this.garageSystem.addMoney(total);
      if (this.saveManager) {
        this.saveManager.incrementStat('jobsCompleted', 1);
      }
      sound.playVictory();
      this.onToast(t('jobComplete', { prize: total, bonus: job.bonus }));
      this.cancelJob();
      return;
    }

    const titleKey = job.type === 'taxi' ? 'jobActiveTaxi' : job.type === 'vip' ? 'jobActiveVip' : 'jobActiveCourier';
    this.elJobTitle.textContent = t(titleKey, { dest: job.dest.name });
    this.elJobInfo.textContent = `${t('jobTimeLeft')}: ${Math.ceil(job.timeLeft)}s · ${t('jobBonus')}: ${job.bonus} €`;
    this.elJobHud.classList.remove('hidden');
  }
}

// 3D Rain Weather System
export class WeatherSystem {
  constructor(scene) {
    this.isRaining = false;
    this.dropCount = 650;
    const positions = new Float32Array(this.dropCount * 6);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.45 });
    this.lines = new THREE.LineSegments(geo, mat);
    this.lines.visible = false;
    this.lines.frustumCulled = false;
    scene.add(this.lines);

    this.offsets = Array.from({ length: this.dropCount }, () => ({
      x: (Math.random() - 0.5) * 90,
      y: Math.random() * 42,
      z: (Math.random() - 0.5) * 90,
      speed: 28 + Math.random() * 14,
    }));
  }

  setRaining(on) {
    this.isRaining = on;
    this.lines.visible = on;
    sound.setRainIntensity(on ? 1 : 0);
  }

  toggleRain() {
    this.setRaining(!this.isRaining);
  }

  update(dt, focusPos) {
    if (!this.isRaining) return;
    const pos = this.lines.geometry.attributes.position.array;
    for (let i = 0; i < this.dropCount; i++) {
      const o = this.offsets[i];
      o.y -= o.speed * dt;
      if (o.y < 0) o.y = 40;
      const wx = focusPos.x + o.x;
      const wy = focusPos.y + o.y;
      const wz = focusPos.z + o.z;
      const idx = i * 6;
      pos[idx] = wx;
      pos[idx + 1] = wy;
      pos[idx + 2] = wz;
      pos[idx + 3] = wx - 0.15;
      pos[idx + 4] = wy - 1.25;
      pos[idx + 5] = wz;
    }
    this.lines.geometry.attributes.position.needsUpdate = true;
  }
}
