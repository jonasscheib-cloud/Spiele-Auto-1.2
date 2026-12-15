import * as THREE from 'three';
import { getTerrainHeight, getSurfaceInfo } from './worldData.js';

export const RACES = [
  {
    id: 'autobahn-sprint',
    name: 'Autobahn-Sprint',
    desc: 'Highspeed-Rennen über die Autobahn & Landstraße',
    startX: -240,
    startZ: 6,
    startYaw: Math.PI / 2, // Facing +X (East)
    aiSpeed: 40,
    rewards: [1000, 550, 350, 200],
    checkpoints: [
      [-120, 6],
      [0, 6],
      [140, 6],
      [270, 6],
      [330, -6],
      [190, -6],
      [40, -6],
      [-120, -6],
    ],
  },
  {
    id: 'desert-rally',
    name: 'Wüsten-Rallye',
    desc: 'Drift-Rennen durch Dünen, Felsen & Oase',
    startX: 55,
    startZ: -45,
    startYaw: Math.PI * 0.72,
    aiSpeed: 34,
    rewards: [1200, 650, 400, 250],
    checkpoints: [
      [135, -75],
      [240, -70],
      [310, -150],
      [260, -255],
      [165, -280],
      [95, -210],
      [120, -125],
      [55, -45],
    ],
  },
  {
    id: 'forest-mud-cup',
    name: 'Wald- & Matsch-Cup',
    desc: 'Offroad-Rennen durch Waldwege & Matschlöcher',
    startX: -48,
    startZ: 72,
    startYaw: -Math.PI * 0.35,
    aiSpeed: 29,
    rewards: [1400, 750, 450, 300],
    checkpoints: [
      [-115, 115],
      [-210, 145],
      [-285, 225],
      [-235, 305],
      [-135, 275],
      [-85, 205],
      [-120, 140],
      [-48, 72],
    ],
  },
];

export class RaceSystem {
  constructor(scene, garageSystem) {
    this.scene = scene;
    this.garageSystem = garageSystem;
    this.activeRace = null;
    this.state = 'idle'; // 'idle' | 'countdown' | 'racing'
    this.countdown = 0;
    this.elapsed = 0;
    this.playerCp = 0;
    this.playerFinished = false;
    this.playerRank = 1;
    this.finishOrder = [];
    this.opponents = []; // { mesh, pos, yaw, cp, speed, baseSpeed, finished, name, color }
    this.startRings = [];

    this._buildStartMarkers(scene);
    this._buildCheckpointVisuals(scene);
    this._bindUI();
  }

  _buildStartMarkers(scene) {
    const postMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
    const bannerMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.5,
      roughness: 0.35,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.6,
      side: THREE.DoubleSide,
    });

    for (const r of RACES) {
      const y = getTerrainHeight(r.startX, r.startZ);
      const arch = new THREE.Group();
      arch.position.set(r.startX, y, r.startZ);
      arch.rotation.y = r.startYaw;

      const leftP = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7.5, 0.6), postMat);
      leftP.position.set(-6.5, 3.75, 0);
      const rightP = leftP.clone();
      rightP.position.set(6.5, 3.75, 0);
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(13.8, 1.4, 0.8), bannerMat);
      topBar.position.set(0, 7.2, 0);
      arch.add(leftP, rightP, topBar);
      scene.add(arch);

      const ring = new THREE.Mesh(new THREE.RingGeometry(4.5, 5.8, 28), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(r.startX, y + 0.1, r.startZ);
      scene.add(ring);
      this.startRings.push(ring);
    }
  }

  _buildCheckpointVisuals(scene) {
    // Active checkpoint tall glowing beacon ring
    this.cpGroup = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(6.2, 7.8, 32), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.25;

    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 6.8, 28, 24, 1, true), beamMat);
    beam.position.y = 14;
    this.cpGroup.add(ring, beam);
    this.cpGroup.visible = false;
    scene.add(this.cpGroup);
  }

  _bindUI() {
    this.elRaceHud = document.getElementById('race-hud');
    this.elRaceName = document.getElementById('race-name');
    this.elRacePos = document.getElementById('race-pos');
    this.elRaceCp = document.getElementById('race-cp');
    this.elRaceTimer = document.getElementById('race-timer');
    this.elCountdown = document.getElementById('race-countdown');
    this.elResult = document.getElementById('race-result');
    this.elResultTitle = document.getElementById('race-result-title');
    this.elResultSub = document.getElementById('race-result-sub');
    this.elResultPrize = document.getElementById('race-result-prize');
    document.getElementById('race-result-close').addEventListener('click', () => {
      this.elResult.classList.add('hidden');
    });
  }

  findNearbyRaceStart(pos, maxDist = 8.5) {
    if (this.state !== 'idle') return null;
    for (const r of RACES) {
      if (Math.hypot(pos.x - r.startX, pos.z - r.startZ) <= maxDist) {
        return r;
      }
    }
    return null;
  }

  _buildRacerMesh(colorHex) {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.3, metalness: 0.4 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.7 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.85 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.72, 4.5), bodyMat);
    chassis.position.y = 0.72;
    chassis.castShadow = true;
    g.add(chassis);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.56, 2.2), bodyMat);
    cab.position.set(0, 1.32, -0.2);
    g.add(cab);

    const win = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.38, 2.0), glassMat);
    win.position.set(0, 1.34, -0.2);
    g.add(win);

    // Racing spoiler
    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 0.42), darkMat);
    wing.position.set(0, 1.32, -2.05);
    g.add(wing);

    const wGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.36, 12);
    wGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [[-1.08, 1.4], [1.08, 1.4], [-1.08, -1.4], [1.08, -1.4]]) {
      const w = new THREE.Mesh(wGeo, darkMat);
      w.position.set(wx, 0.42, wz);
      g.add(w);
    }
    return g;
  }

  startRace(race, playerVehicle) {
    if (!playerVehicle || this.state !== 'idle') return;
    this.activeRace = race;
    this.state = 'countdown';
    this.countdown = 3.2;
    this.elapsed = 0;
    this.playerCp = 0;
    this.playerFinished = false;
    this.finishOrder = [];
    this.elResult.classList.add('hidden');

    // Place player at starting grid
    const fwd = new THREE.Vector3(Math.sin(race.startYaw), 0, Math.cos(race.startYaw));
    const right = new THREE.Vector3(Math.cos(race.startYaw), 0, -Math.sin(race.startYaw));

    playerVehicle.pos.set(race.startX, getTerrainHeight(race.startX, race.startZ), race.startZ);
    playerVehicle.yaw = race.startYaw;
    playerVehicle.vel.set(0, 0, 0);
    playerVehicle.speed = 0;

    // Spawn 3 AI opponents on the grid
    this._clearOpponents();
    const aiConfigs = [
      { name: 'KI-Blitz', color: 0x06b6d4, speedMult: 1.06, lat: 3.4, back: -0.5 },
      { name: 'KI-Fury', color: 0xa855f7, speedMult: 0.98, lat: -3.4, back: -3.5 },
      { name: 'KI-Turbo', color: 0xf43f5e, speedMult: 0.9, lat: 3.4, back: -6.0 },
    ];

    for (const cfg of aiConfigs) {
      const mesh = this._buildRacerMesh(cfg.color);
      const pos = new THREE.Vector3(race.startX, 0, race.startZ)
        .addScaledVector(right, cfg.lat)
        .addScaledVector(fwd, cfg.back);
      pos.y = getTerrainHeight(pos.x, pos.z);
      mesh.position.copy(pos);
      mesh.rotation.y = race.startYaw;
      this.scene.add(mesh);

      this.opponents.push({
        mesh,
        pos,
        yaw: race.startYaw,
        cp: 0,
        speed: 0,
        baseSpeed: race.aiSpeed * cfg.speedMult,
        finished: false,
        name: cfg.name,
        latOffset: (Math.random() - 0.5) * 3.5,
      });
    }

    this._positionCheckpointMarker();
    this.cpGroup.visible = true;
    this.elRaceName.textContent = race.name;
    this.elRaceHud.classList.remove('hidden');
  }

  cancelRace() {
    if (this.state === 'idle') return;
    this.state = 'idle';
    this.activeRace = null;
    this.cpGroup.visible = false;
    this.elRaceHud.classList.add('hidden');
    this.elCountdown.classList.add('hidden');
    this._clearOpponents();
  }

  _clearOpponents() {
    for (const op of this.opponents) {
      this.scene.remove(op.mesh);
    }
    this.opponents = [];
  }

  _positionCheckpointMarker() {
    if (!this.activeRace) return;
    const cp = this.activeRace.checkpoints[this.playerCp];
    if (!cp) return;
    const y = getTerrainHeight(cp[0], cp[1]);
    this.cpGroup.position.set(cp[0], y, cp[1]);
  }

  getNextCheckpoint() {
    if (this.state === 'idle' || !this.activeRace) return null;
    return this.activeRace.checkpoints[this.playerCp] || null;
  }

  isFrozenForCountdown() {
    return this.state === 'countdown';
  }

  update(dt, nowSec, playerVehicle) {
    // Animate start pad rings
    const pulse = 1 + Math.sin(nowSec * 3.5) * 0.06;
    for (const r of this.startRings) {
      r.scale.setScalar(pulse);
    }

    if (this.state === 'idle' || !this.activeRace) return;

    if (this.state === 'countdown') {
      this.countdown -= dt;
      // Keep player vehicle parked on the grid during countdown
      if (playerVehicle) {
        playerVehicle.vel.set(0, 0, 0);
        playerVehicle.speed = 0;
      }
      this.elCountdown.classList.remove('hidden');
      if (this.countdown > 2.2) this.elCountdown.textContent = '3';
      else if (this.countdown > 1.2) this.elCountdown.textContent = '2';
      else if (this.countdown > 0.2) this.elCountdown.textContent = '1';
      else {
        this.elCountdown.textContent = 'LOS!';
        this.state = 'racing';
        setTimeout(() => this.elCountdown.classList.add('hidden'), 650);
      }
      return;
    }

    // Active racing!
    this.elapsed += dt;
    const cps = this.activeRace.checkpoints;

    // Update AI Opponents
    for (const op of this.opponents) {
      if (op.finished) {
        op.speed *= Math.max(0, 1 - 2.5 * dt);
        op.pos.x += Math.sin(op.yaw) * op.speed * dt;
        op.pos.z += Math.cos(op.yaw) * op.speed * dt;
        op.pos.y = getTerrainHeight(op.pos.x, op.pos.z);
        op.mesh.position.copy(op.pos);
        continue;
      }

      const target = cps[op.cp];
      const tx = target[0] + op.latOffset;
      const tz = target[1] + op.latOffset * 0.5;
      const dx = tx - op.pos.x;
      const dz = tz - op.pos.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 10) {
        op.cp++;
        if (op.cp >= cps.length) {
          op.finished = true;
          this.finishOrder.push(op.name);
          continue;
        }
      }

      const desiredYaw = Math.atan2(dx, dz);
      let diff = desiredYaw - op.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      op.yaw += diff * Math.min(1, dt * 4.5);

      const surf = getSurfaceInfo(op.pos.x, op.pos.z);
      const surfMult = surf.isMud ? 0.72 : surf.isSand ? 0.88 : 1.0;
      const turnSlow = Math.max(0.55, 1 - Math.abs(diff) * 0.45);
      const targetSpeed = op.baseSpeed * surfMult * turnSlow;
      op.speed = THREE.MathUtils.lerp(op.speed, targetSpeed, Math.min(1, dt * 2.5));

      op.pos.x += Math.sin(op.yaw) * op.speed * dt;
      op.pos.z += Math.cos(op.yaw) * op.speed * dt;
      op.pos.y = getTerrainHeight(op.pos.x, op.pos.z);

      op.mesh.position.copy(op.pos);
      op.mesh.rotation.y = op.yaw;
    }

    // Check player checkpoint progress
    if (playerVehicle && !this.playerFinished) {
      const cp = cps[this.playerCp];
      if (Math.hypot(playerVehicle.pos.x - cp[0], playerVehicle.pos.z - cp[1]) < 11.5) {
        this.playerCp++;
        if (this.playerCp >= cps.length) {
          this.playerFinished = true;
          this.finishOrder.push('PLAYER');
          this._finishRace();
          return;
        }
        this._positionCheckpointMarker();
      }
    }

    // Compute live rank (1..4)
    if (playerVehicle) {
      const pScore = this._progressScore(this.playerCp, playerVehicle.pos, cps);
      let rank = 1;
      for (const op of this.opponents) {
        const oScore = op.finished
          ? cps.length * 10000 + (4 - this.finishOrder.indexOf(op.name))
          : this._progressScore(op.cp, op.pos, cps);
        if (oScore > pScore) rank++;
      }
      this.playerRank = rank;
    }

    // Update Race HUD
    this.elRacePos.textContent = `${this.playerRank}. / 4`;
    this.elRaceCp.textContent = `${this.playerCp} / ${cps.length}`;
    this.elRaceTimer.textContent = `${this.elapsed.toFixed(1)}s`;
  }

  _progressScore(cpIdx, pos, cps) {
    if (cpIdx >= cps.length) return cps.length * 10000;
    const cp = cps[cpIdx];
    const dist = Math.hypot(pos.x - cp[0], pos.z - cp[1]);
    return cpIdx * 1000 - dist;
  }

  _finishRace() {
    const place = this.finishOrder.indexOf('PLAYER') + 1;
    const prize = this.activeRace.rewards[Math.min(3, Math.max(0, place - 1))];
    this.garageSystem.addMoney(prize);

    const isWin = place === 1;
    this.elResultTitle.textContent = isWin
      ? `SIEG! 1. Platz (${this.activeRace.name})`
      : `Ziel erreicht: ${place}. Platz`;
    this.elResultSub.textContent = isWin
      ? `Du hast alle 3 KI-Gegner in ${this.elapsed.toFixed(1)}s geschlagen! Extra Sieg-Prämie!`
      : `Zeit: ${this.elapsed.toFixed(1)}s — Verbessere dein Auto in der Werkstatt für Platz 1!`;
    this.elResultPrize.textContent = `+${prize.toLocaleString('de-DE')} €`;
    this.elResult.classList.remove('hidden');

    // Clean up race state
    this.state = 'idle';
    this.activeRace = null;
    this.cpGroup.visible = false;
    this.elRaceHud.classList.add('hidden');
    this._clearOpponents();
  }
}
