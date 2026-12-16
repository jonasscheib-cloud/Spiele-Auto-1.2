import * as THREE from 'three';
import { getTerrainHeight } from './worldData.js';
import { t } from './i18n.js';
import { sound } from './audio.js';

export const TIME_TRIALS = [
  {
    id: 'city-circuit',
    startX: -95,
    startZ: -145,
    startYaw: 0,
    targetSec: 42,
    reward: 750,
    checkpoints: [
      [-95, -95],
      [-285, -95],
      [-285, -285],
      [-95, -285],
      [-95, -145],
    ],
  },
  {
    id: 'coastal-highway',
    startX: -360,
    startZ: 6,
    startYaw: Math.PI / 2,
    targetSec: 36,
    reward: 850,
    checkpoints: [
      [-180, 6],
      [0, 6],
      [190, 6],
      [380, 6],
      [380, -6],
      [140, -6],
    ],
  },
  {
    id: 'desert-dunes',
    startX: 95,
    startZ: -90,
    startYaw: Math.PI * 0.35,
    targetSec: 48,
    reward: 950,
    checkpoints: [
      [215, -75],
      [340, -145],
      [310, -275],
      [185, -295],
      [105, -185],
      [95, -90],
    ],
  },
];

export class TimeTrialSystem {
  constructor(scene, garageSystem, minimap, onToast, saveManager) {
    this.scene = scene;
    this.garageSystem = garageSystem;
    this.minimap = minimap;
    this.onToast = onToast;
    this.saveManager = saveManager;

    this.activeTrial = null; // { trial, cpIdx, elapsed }
    this.startRings = [];

    this._buildStartGates(scene);
    this.cpBeacon = this._buildCheckpointBeacon(scene);

    this.elJobHud = document.getElementById('job-hud');
    this.elJobTitle = document.getElementById('job-title');
    this.elJobInfo = document.getElementById('job-info');
  }

  _buildStartGates(scene) {
    const postMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 });
    const topMat = new THREE.MeshStandardMaterial({
      color: 0xd946ef,
      emissive: 0xc026d3,
      emissiveIntensity: 0.55,
      roughness: 0.3,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xe879f9,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    });

    for (const tr of TIME_TRIALS) {
      const y = getTerrainHeight(tr.startX, tr.startZ);
      const grp = new THREE.Group();
      grp.position.set(tr.startX, y, tr.startZ);
      grp.rotation.y = tr.startYaw;

      const pL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 6.2, 0.45), postMat);
      pL.position.set(-5.2, 3.1, 0);
      const pR = pL.clone();
      pR.position.set(5.2, 3.1, 0);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(11.0, 1.0, 0.55), topMat);
      bar.position.set(0, 5.8, 0);

      const ring = new THREE.Mesh(new THREE.RingGeometry(3.4, 4.4, 24), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.14;
      this.startRings.push(ring);

      grp.add(pL, pR, bar, ring);
      scene.add(grp);
    }
  }

  _buildCheckpointBeacon(scene) {
    const grp = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(5.0, 6.4, 28),
      new THREE.MeshBasicMaterial({ color: 0xe879f9, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.25;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(5.2, 5.2, 46, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xd946ef, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false })
    );
    beam.position.y = 23;
    grp.add(ring, beam);
    grp.visible = false;
    scene.add(grp);
    return grp;
  }

  findNearbyStart(pos, maxDist = 8.5) {
    if (this.activeTrial) return null;
    for (const tr of TIME_TRIALS) {
      if (Math.hypot(pos.x - tr.startX, pos.z - tr.startZ) <= maxDist) {
        return tr;
      }
    }
    return null;
  }

  startTrial(trial) {
    if (this.activeTrial) return;
    this.activeTrial = {
      trial,
      cpIdx: 0,
      elapsed: 0,
    };
    this._updateCheckpointVisual();
    sound.playChime();
  }

  _updateCheckpointVisual() {
    if (!this.activeTrial) return;
    const cp = this.activeTrial.trial.checkpoints[this.activeTrial.cpIdx];
    const y = getTerrainHeight(cp[0], cp[1]);
    this.cpBeacon.position.set(cp[0], y, cp[1]);
    this.cpBeacon.visible = true;
    this.minimap.setRouteTarget(cp[0], cp[1]);
  }

  cancelTrial() {
    this.activeTrial = null;
    this.cpBeacon.visible = false;
    if (this.elJobHud) this.elJobHud.classList.add('hidden');
  }

  getNextCheckpoint() {
    if (!this.activeTrial) return null;
    return this.activeTrial.trial.checkpoints[this.activeTrial.cpIdx];
  }

  update(dt, nowSec, activeVehicle) {
    const pulse = 1 + Math.sin(nowSec * 3.8) * 0.05;
    for (const r of this.startRings) r.scale.setScalar(pulse);

    if (!this.activeTrial) return;

    this.activeTrial.elapsed += dt;
    const { trial, cpIdx, elapsed } = this.activeTrial;
    const cp = trial.checkpoints[cpIdx];

    if (activeVehicle && Math.hypot(activeVehicle.pos.x - cp[0], activeVehicle.pos.z - cp[1]) < 13) {
      this.activeTrial.cpIdx++;
      if (this.activeTrial.cpIdx >= trial.checkpoints.length) {
        const finalTime = Number(elapsed.toFixed(2));
        const isRecord = this.saveManager ? this.saveManager.recordTimeTrialBest(trial.id, finalTime) : false;
        const beatTarget = finalTime <= trial.targetSec;
        const prize = beatTarget ? trial.reward : Math.round(trial.reward * 0.45);
        this.garageSystem.addMoney(prize);
        if (this.saveManager) {
          this.saveManager.incrementStat('jobsCompleted', 1);
        }
        sound.playVictory();
        if (this.onToast) {
          this.onToast(
            t(isRecord ? 'timeTrialRecordToast' : 'timeTrialFinishToast', {
              name: t(`timeTrials.${trial.id}`),
              time: finalTime.toFixed(1),
              prize,
            })
          );
        }
        this.minimap.clearRoute();
        this.cancelTrial();
        return;
      } else {
        sound.playChime();
        this._updateCheckpointVisual();
      }
    }

    if (this.elJobHud && this.elJobTitle && this.elJobInfo) {
      const best = this.saveManager ? this.saveManager.getTimeTrialBest(trial.id) : null;
      const bestStr = best ? `${best.toFixed(1)}s` : '--';
      this.elJobTitle.textContent = `${t(`timeTrials.${trial.id}`)} (${this.activeTrial.cpIdx + 1}/${trial.checkpoints.length})`;
      this.elJobInfo.textContent = `${t('raceTime')}: ${elapsed.toFixed(1)}s · ${t('timeTrialTarget')}: ${trial.targetSec}s · ${t('timeTrialBest')}: ${bestStr} · [X] ${t('raceCancel')}`;
      this.elJobHud.classList.remove('hidden');
    }
  }
}
