import * as THREE from 'three';
import { getTerrainHeight, getSurfaceInfo, resolveCollisions } from './worldData.js';

export class PlayerCharacter {
  constructor(scene) {
    this.group = new THREE.Group();
    this.pos = new THREE.Vector3(-25, 0, -32);
    this.yaw = 0;
    this.velY = 0;
    this.onGround = true;
    this.walkCycle = 0;
    this.visible = false;
    this.collisionRadius = 0.55;

    this._buildMesh();
    this.group.visible = false;
    scene.add(this.group);
  }

  _buildMesh() {
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.7 });
    const jacketMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.65 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
    const packMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.75 });

    // Torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.34), jacketMat);
    torso.position.y = 1.18;
    torso.castShadow = true;
    this.group.add(torso);

    // Backpack (helps tell front from back clearly)
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.2), packMat);
    pack.position.set(0, 1.2, -0.24);
    pack.castShadow = true;
    this.group.add(pack);

    // Head
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), skinMat);
    head.position.y = 1.78;
    head.castShadow = true;
    this.group.add(head);

    // Cap
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.48), pantsMat);
    cap.position.set(0, 1.98, 0.04);
    this.group.add(cap);

    // Arms
    const armGeo = new THREE.BoxGeometry(0.18, 0.62, 0.18);
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.42, 1.46, 0);
    const laMesh = new THREE.Mesh(armGeo, jacketMat);
    laMesh.position.y = -0.26;
    laMesh.castShadow = true;
    this.leftArm.add(laMesh);
    this.group.add(this.leftArm);

    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.42, 1.46, 0);
    const raMesh = new THREE.Mesh(armGeo, jacketMat);
    raMesh.position.y = -0.26;
    raMesh.castShadow = true;
    this.rightArm.add(raMesh);
    this.group.add(this.rightArm);

    // Legs
    const legGeo = new THREE.BoxGeometry(0.22, 0.76, 0.22);
    const shoeGeo = new THREE.BoxGeometry(0.24, 0.14, 0.32);

    this.leftLeg = new THREE.Group();
    this.leftLeg.position.set(-0.17, 0.82, 0);
    const llMesh = new THREE.Mesh(legGeo, pantsMat);
    llMesh.position.y = -0.38;
    llMesh.castShadow = true;
    const lsMesh = new THREE.Mesh(shoeGeo, shoeMat);
    lsMesh.position.set(0, -0.75, 0.04);
    this.leftLeg.add(llMesh, lsMesh);
    this.group.add(this.leftLeg);

    this.rightLeg = new THREE.Group();
    this.rightLeg.position.set(0.17, 0.82, 0);
    const rlMesh = new THREE.Mesh(legGeo, pantsMat);
    rlMesh.position.y = -0.38;
    rlMesh.castShadow = true;
    const rsMesh = new THREE.Mesh(shoeGeo, shoeMat);
    rsMesh.position.set(0, -0.75, 0.04);
    this.rightLeg.add(rlMesh, rsMesh);
    this.group.add(this.rightLeg);
  }

  spawnAt(position, yaw) {
    this.pos.copy(position);
    this.pos.y = getTerrainHeight(this.pos.x, this.pos.z);
    this.yaw = yaw;
    this.velY = 0;
    this.onGround = true;
    this.visible = true;
    this.group.visible = true;
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;
  }

  hide() {
    this.visible = false;
    this.group.visible = false;
  }

  update(dt, input, cameraYaw, vehicles) {
    if (!this.visible) return null;

    const surf = getSurfaceInfo(this.pos.x, this.pos.z);
    const mudSlow = surf.isMud ? 0.55 : 1.0;
    const moveSpeed = (input.boost ? 12.5 : 7.2) * mudSlow;

    // Movement vector relative to mouse camera yaw
    // Forward direction of camera is (-sin(cameraYaw), -cos(cameraYaw))
    let moveX = 0;
    let moveZ = 0;
    const camFwdX = -Math.sin(cameraYaw);
    const camFwdZ = -Math.cos(cameraYaw);
    const camRightX = Math.cos(cameraYaw);
    const camRightZ = -Math.sin(cameraYaw);

    if (input.forward) { moveX += camFwdX; moveZ += camFwdZ; }
    if (input.backward) { moveX -= camFwdX; moveZ -= camFwdZ; }
    if (input.right) { moveX += camRightX; moveZ += camRightZ; }
    if (input.left) { moveX -= camRightX; moveZ -= camRightZ; }

    const moving = moveX * moveX + moveZ * moveZ > 0.001;
    if (moving) {
      const len = Math.hypot(moveX, moveZ);
      moveX /= len;
      moveZ /= len;
      this.pos.x += moveX * moveSpeed * dt;
      this.pos.z += moveZ * moveSpeed * dt;

      const targetYaw = Math.atan2(moveX, moveZ);
      let diff = targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, dt * 12);

      this.walkCycle += dt * (input.boost ? 13 : 8.5);
    } else {
      this.walkCycle = 0;
    }

    // Jump & gravity
    if (input.handbrake && this.onGround) {
      this.velY = 8.8;
      this.onGround = false;
    }
    this.velY -= 24 * dt;
    this.pos.y += this.velY * dt;

    // Collisions against world + parked vehicles
    resolveCollisions(this.pos, this.collisionRadius);
    for (const v of vehicles) {
      const dx = this.pos.x - v.pos.x;
      const dz = this.pos.z - v.pos.z;
      const minDist = this.collisionRadius + v.collisionRadius * 0.9;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDist * minDist && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        const push = minDist - d;
        this.pos.x += (dx / d) * push;
        this.pos.z += (dz / d) * push;
      }
    }

    const groundY = getTerrainHeight(this.pos.x, this.pos.z);
    if (this.pos.y <= groundY) {
      this.pos.y = groundY;
      this.velY = 0;
      this.onGround = true;
    }

    // Animate limbs
    const swing = moving ? Math.sin(this.walkCycle) * 0.75 : 0;
    this.leftLeg.rotation.x = swing;
    this.rightLeg.rotation.x = -swing;
    this.leftArm.rotation.x = -swing * 0.8;
    this.rightArm.rotation.x = swing * 0.8;

    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;

    return { surf, speed: moving ? moveSpeed : 0 };
  }
}
