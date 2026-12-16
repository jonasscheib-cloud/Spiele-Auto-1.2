import * as THREE from 'three';
import { getTerrainHeight } from './worldData.js';
import { t } from './i18n.js';
import { sound } from './audio.js';

// 15 hidden collectibles across all regions of the 4800x4800 dual-island archipelago
export const COLLECTIBLE_SPOTS = [
  // City & Port (3)
  { id: 'c_city_park', biome: 'city', x: -680, z: -260 },
  { id: 'c_city_nw', biome: 'city', x: -1540, z: -560 },
  { id: 'c_city_plaza', biome: 'city', x: -120, z: -60 },
  // Mountain & Radio Tower (3)
  { id: 'c_village_church', biome: 'forest', x: -720, z: -1235 },
  { id: 'c_village_south', biome: 'forest', x: -860, z: -940 },
  { id: 'c_beach_north', biome: 'forest', x: 540, z: -1650 },
  // Wetland & Wooden Bridges (3)
  { id: 'c_lake_pier', biome: 'lake', x: -300, z: 810 },
  { id: 'c_forest_mud1', biome: 'mudForest', x: -1070, z: 1430 },
  { id: 'c_forest_mud2', biome: 'mudForest', x: -1560, z: 1365 },
  // Airport & Lighthouse (3)
  { id: 'c_airport_apron', biome: 'airport', x: 660, z: -890 },
  { id: 'c_airport_end', biome: 'airport', x: 1410, z: -740 },
  { id: 'c_desert_oasis', biome: 'ocean', x: 1730, z: -700 },
  // Small Resort Island & Bridge (3)
  { id: 'c_desert_dune1', biome: 'ocean', x: 565, z: 445 },
  { id: 'c_desert_dune2', biome: 'ocean', x: 960, z: 1160 },
  { id: 'c_forest_deep', biome: 'ocean', x: 1390, z: 760 },
];

export const TOTAL_COLLECTIBLES = COLLECTIBLE_SPOTS.length;

// Standalone modular 3D Glowing Collectible Star/Trophy mesh
export function buildCollectibleMesh() {
  const grp = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xeab308,
    emissiveIntensity: 0.75,
    metalness: 0.85,
    roughness: 0.18,
  });
  const gemMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.9,
    metalness: 0.5,
    roughness: 0.15,
  });

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), goldMat);
  core.position.y = 1.65;
  core.castShadow = true;

  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.1, 8, 20), gemMat);
  halo.position.y = 1.65;

  const baseRing = new THREE.Mesh(
    new THREE.RingGeometry(1.1, 1.55, 20),
    new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
  );
  baseRing.rotation.x = -Math.PI / 2;
  baseRing.position.y = 0.14;

  grp.add(core, halo, baseRing);
  return { group: grp, core, halo };
}

export class CollectibleSystem {
  constructor(scene, garageSystem, saveManager, onToast) {
    this.scene = scene;
    this.garageSystem = garageSystem;
    this.saveManager = saveManager;
    this.onToast = onToast;
    this.items = [];

    for (const spot of COLLECTIBLE_SPOTS) {
      const visual = buildCollectibleMesh();
      const y = Math.max(getTerrainHeight(spot.x, spot.z), -1.1);
      visual.group.position.set(spot.x, y, spot.z);
      scene.add(visual.group);
      this.items.push({
        spot,
        ...visual,
        baseY: y,
        collected: false,
      });
    }
    this.syncFromSave();
  }

  syncFromSave() {
    const ids = this.saveManager ? this.saveManager.data.collectedIds : [];
    for (const item of this.items) {
      item.collected = ids.includes(item.spot.id);
      item.group.visible = !item.collected;
    }
    if (this.saveManager) {
      this.saveManager.data.stats.collectiblesFound = this.getCollectedCount();
    }
  }

  getCollectedCount() {
    return this.items.filter((i) => i.collected).length;
  }

  getUncollectedPositions() {
    return this.items.filter((i) => !i.collected).map((i) => i.spot);
  }

  update(dt, nowSec, focusPos, particles) {
    for (let i = 0; i < this.items.length; i++) {
      const item = this.items[i];
      if (item.collected) continue;

      item.core.rotation.y += dt * 1.9;
      item.halo.rotation.x = nowSec * 1.6 + i;
      item.halo.rotation.y = nowSec * 1.1 + i;
      const bob = Math.sin(nowSec * 2.8 + i) * 0.28;
      item.core.position.y = 1.65 + bob;
      item.halo.position.y = 1.65 + bob;

      if (focusPos && Math.hypot(focusPos.x - item.spot.x, focusPos.z - item.spot.z) < 4.5) {
        item.collected = true;
        item.group.visible = false;

        if (this.saveManager) {
          if (!this.saveManager.data.collectedIds.includes(item.spot.id)) {
            this.saveManager.data.collectedIds.push(item.spot.id);
          }
          this.saveManager.data.stats.collectiblesFound = this.getCollectedCount();
          this.saveManager.saveNow();
        }

        const count = this.getCollectedCount();
        const isAll = count >= TOTAL_COLLECTIBLES;
        const reward = isAll ? 2500 : 350;
        this.garageSystem.addMoney(reward);
        sound.playVictory();

        if (particles) {
          for (let k = 0; k < 14; k++) {
            particles.emit(
              item.spot.x,
              item.baseY + 1.5,
              item.spot.z,
              (Math.random() - 0.5) * 7,
              3 + Math.random() * 4,
              (Math.random() - 0.5) * 7,
              k % 2 === 0 ? 0xfacc15 : 0x38bdf8,
              0.7,
              0.75,
              false
            );
          }
        }

        if (this.onToast) {
          this.onToast(
            t(isAll ? 'collectibleAllToast' : 'collectibleFoundToast', {
              count,
              total: TOTAL_COLLECTIBLES,
              prize: reward,
            })
          );
        }
      }
    }
  }
}
