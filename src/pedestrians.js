import * as THREE from 'three';
import { getTerrainHeight } from './worldData.js';

// Standalone modular 3D Pedestrian mesh with articulated arms & legs
export function buildPedestrianMesh(shirtHex, pantsHex, skinHex) {
  const g = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.75 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.72 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.8 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });

  // Head
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.36), skinMat);
  head.position.y = 1.6;
  head.castShadow = true;
  g.add(head);

  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.38), hairMat);
  hair.position.y = 1.76;
  g.add(hair);

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.26), shirtMat);
  torso.position.y = 1.12;
  torso.castShadow = true;
  g.add(torso);

  // Arms
  const armGeo = new THREE.BoxGeometry(0.14, 0.52, 0.14);
  armGeo.translate(0, -0.22, 0);
  const leftArm = new THREE.Mesh(armGeo, shirtMat);
  leftArm.position.set(-0.32, 1.36, 0);
  const rightArm = new THREE.Mesh(armGeo, shirtMat);
  rightArm.position.set(0.32, 1.36, 0);
  g.add(leftArm, rightArm);

  // Legs
  const legGeo = new THREE.BoxGeometry(0.17, 0.72, 0.18);
  legGeo.translate(0, -0.36, 0);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.13, 0.78, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.13, 0.78, 0);
  rightLeg.castShadow = true;
  g.add(leftLeg, rightLeg);

  return { group: g, leftArm, rightArm, leftLeg, rightLeg };
}

// Sidewalk loops in City (NW) & Village (SW)
const PEDESTRIAN_PATHS = [
  // City Park perimeter sidewalk
  [[-174, -174], [-110, -174], [-110, -110], [-174, -110]],
  // City Block NW sidewalk
  [[-272, -106], [-202, -106], [-202, -176], [-272, -176]],
  // City Dealership / Main street sidewalk
  [[-82, -106], [-18, -106], [-18, -176], [-82, -176]],
  // City Northern sidewalk
  [[-176, -204], [-108, -204], [-108, -272], [-176, -272]],
  // City West sidewalk
  [[-272, -204], [-202, -204], [-202, -272], [-272, -272]],
  // Village north sidewalk along z = 65
  [[-200, 65], [-315, 65], [-315, 58], [-200, 58]],
  // Village south sidewalk along z = 86 & village square
  [[-205, 86], [-310, 86], [-310, 128], [-205, 128]],
  // Village lakeside stroll
  [[-205, 102], [-235, 138], [-275, 138], [-230, 96]],
];

export class PedestrianSystem {
  constructor(scene) {
    this.pedestrians = [];
    this._spawnPedestrians(scene);
  }

  _spawnPedestrians(scene) {
    const shirts = [0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0x8b5cf6, 0xec4899, 0x06b6d4, 0xf8fafc, 0x84cc16];
    const pants = [0x1e293b, 0x334155, 0x1e3a8a, 0x3f3f46, 0x57534e];
    const skins = [0xfde2c4, 0xf1c27d, 0xe0ac69, 0xc68642];

    let idx = 0;
    for (let pIdx = 0; pIdx < PEDESTRIAN_PATHS.length; pIdx++) {
      const path = PEDESTRIAN_PATHS[pIdx];
      const countOnPath = pIdx < 5 ? 3 : 4;
      for (let k = 0; k < countOnPath; k++) {
        const mesh = buildPedestrianMesh(
          shirts[idx % shirts.length],
          pants[(idx * 2) % pants.length],
          skins[(idx * 3) % skins.length]
        );
        const startIdx = k % path.length;
        const nextIdx = (startIdx + 1) % path.length;
        const frac = (k * 0.37) % 1;
        const x = THREE.MathUtils.lerp(path[startIdx][0], path[nextIdx][0], frac);
        const z = THREE.MathUtils.lerp(path[startIdx][1], path[nextIdx][1], frac);
        const y = getTerrainHeight(x, z);
        mesh.group.position.set(x, y, z);
        scene.add(mesh.group);

        this.pedestrians.push({
          ...mesh,
          x,
          z,
          yaw: 0,
          path,
          wpIdx: nextIdx,
          walkSpeed: 1.55 + (idx % 4) * 0.25,
          phase: idx * 1.1,
          dodgeTimer: 0,
          dodgeX: 0,
          dodgeZ: 0,
        });
        idx++;
      }
    }
  }

  update(dt, playerPos, playerVel) {
    for (const ped of this.pedestrians) {
      let moveX = 0;
      let moveZ = 0;
      let speed = ped.walkSpeed;

      // Check proximity to player (car or on-foot) -> calmly step aside / dodge!
      let dodging = false;
      if (playerPos) {
        const dxP = ped.x - playerPos.x;
        const dzP = ped.z - playerPos.z;
        const distP = Math.hypot(dxP, dzP);
        if (distP < 9.5 && distP > 0.01) {
          dodging = true;
          // Move perpendicularly + away from player
          const awayX = dxP / distP;
          const awayZ = dzP / distP;
          let sideX = awayX;
          let sideZ = awayZ;
          if (playerVel && playerVel.lengthSq() > 4) {
            const pSpeed = playerVel.length();
            const vx = playerVel.x / pSpeed;
            const vz = playerVel.z / pSpeed;
            // Perpendicular direction away from car heading
            const perpX = -vz;
            const perpZ = vx;
            const sign = (dxP * perpX + dzP * perpZ) >= 0 ? 1 : -1;
            sideX = perpX * sign * 0.75 + awayX * 0.45;
            sideZ = perpZ * sign * 0.75 + awayZ * 0.45;
          }
          const len = Math.hypot(sideX, sideZ) || 1;
          moveX = sideX / len;
          moveZ = sideZ / len;
          speed = ped.walkSpeed * (distP < 5.5 ? 2.4 : 1.65);
        }
      }

      if (!dodging) {
        const target = ped.path[ped.wpIdx];
        const dx = target[0] - ped.x;
        const dz = target[1] - ped.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 1.8) {
          ped.wpIdx = (ped.wpIdx + 1) % ped.path.length;
        } else {
          moveX = dx / dist;
          moveZ = dz / dist;
        }
      }

      ped.x += moveX * speed * dt;
      ped.z += moveZ * speed * dt;
      const y = getTerrainHeight(ped.x, ped.z);
      ped.group.position.set(ped.x, y, ped.z);

      if (Math.hypot(moveX, moveZ) > 0.05) {
        const targetYaw = Math.atan2(moveX, moveZ);
        let diff = targetYaw - ped.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        ped.yaw += diff * Math.min(1, dt * 8);
        ped.group.rotation.y = ped.yaw;
      }

      // Limb walking animation
      ped.phase += dt * speed * 3.8;
      const swing = Math.sin(ped.phase) * 0.55;
      ped.leftLeg.rotation.x = swing;
      ped.rightLeg.rotation.x = -swing;
      ped.leftArm.rotation.x = -swing * 0.75;
      ped.rightArm.rotation.x = swing * 0.75;
    }
  }
}
