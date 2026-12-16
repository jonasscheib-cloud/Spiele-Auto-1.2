import * as THREE from 'three';
import {
  WATER_LEVEL,
  getTerrainHeight,
  getWaterDepth,
  getSurfaceInfo,
  resolveCollisions,
} from './worldData.js';

export class PlayerCharacter {
  constructor(scene) {
    this.group = new THREE.Group();
    this.pos = new THREE.Vector3(-25, 0, -32);
    this.velX = 0;
    this.velZ = 0;
    this.velY = 0;
    this.yaw = 0;
    this.onGround = true;
    this.walkCycle = 0;
    this.visible = false;
    this.firstPerson = false;
    this.coffeeBoostTimer = 0;
    this.collisionRadius = 0.55;

    this._buildMesh();
    this.group.visible = false;
    scene.add(this.group);
  }

  setFirstPerson(fp) {
    this.firstPerson = fp;
    this.group.visible = this.visible && !this.firstPerson;
  }

  activateCoffeeBoost() {
    this.coffeeBoostTimer = 60;
  }

  _buildMesh() {
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.7 });
    const jacketMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.65 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
    const packMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.75 });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.34), jacketMat);
    torso.position.y = 1.18;
    torso.castShadow = true;
    this.group.add(torso);

    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.2), packMat);
    pack.position.set(0, 1.2, -0.24);
    pack.castShadow = true;
    this.group.add(pack);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), skinMat);
    head.position.y = 1.78;
    head.castShadow = true;
    this.group.add(head);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.48), pantsMat);
    cap.position.set(0, 1.98, 0.04);
    this.group.add(cap);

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
    this.pos.y = Math.max(getTerrainHeight(this.pos.x, this.pos.z), WATER_LEVEL - 1.1);
    this.yaw = yaw;
    this.velX = 0;
    this.velZ = 0;
    this.velY = 0;
    this.onGround = true;
    this.visible = true;
    this.group.visible = !this.firstPerson;
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;
  }

  hide() {
    this.visible = false;
    this.group.visible = false;
  }

  update(dt, input, cameraYaw, vehicles) {
    if (!this.visible) return null;
    if (this.coffeeBoostTimer > 0) this.coffeeBoostTimer = Math.max(0, this.coffeeBoostTimer - dt);

    const surf = getSurfaceInfo(this.pos.x, this.pos.z);
    const waterDepth = getWaterDepth(this.pos.x, this.pos.z);
    const swimming = waterDepth > 1.15;
    const mudSlow = surf.isMud ? 0.55 : swimming ? 0.58 : 1.0;
    const coffeeMult = this.coffeeBoostTimer > 0 ? 1.4 : 1.0;
    const targetSpeed = (input.boost ? 12.8 * coffeeMult : 7.4) * mudSlow;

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

    const hasInput = moveX * moveX + moveZ * moveZ > 0.001;
    let desiredVX = 0;
    let desiredVZ = 0;
    if (hasInput) {
      const len = Math.hypot(moveX, moveZ);
      desiredVX = (moveX / len) * targetSpeed;
      desiredVZ = (moveZ / len) * targetSpeed;
    }

    // Smooth acceleration & inertia (slower responsiveness in air or water!)
    const accelLerp = this.onGround ? (swimming ? 5.5 : 14) : 4.2;
    this.velX = THREE.MathUtils.lerp(this.velX, desiredVX, Math.min(1, dt * accelLerp));
    this.velZ = THREE.MathUtils.lerp(this.velZ, desiredVZ, Math.min(1, dt * accelLerp));

    this.pos.x += this.velX * dt;
    this.pos.z += this.velZ * dt;

    const horizSpeed = Math.hypot(this.velX, this.velZ);
    if (horizSpeed > 0.4) {
      const targetYaw = Math.atan2(this.velX, this.velZ);
      let diff = targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, dt * 11);
      this.walkCycle += dt * (horizSpeed * 1.15);
    } else {
      this.walkCycle = 0;
    }

    // Jump & gravity / buoyant swimming
    if (swimming) {
      const swimY = WATER_LEVEL - 1.1;
      this.pos.y = THREE.MathUtils.lerp(this.pos.y, swimY, Math.min(1, dt * 6));
      this.velY = 0;
      this.onGround = true;
    } else {
      if (input.handbrake && this.onGround) {
        this.velY = 9.0;
        this.onGround = false;
      }
      this.velY -= 25 * dt;
      this.pos.y += this.velY * dt;
    }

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
    if (!swimming && this.pos.y <= groundY) {
      this.pos.y = groundY;
      this.velY = 0;
      this.onGround = true;
    }

    // Limb animation (with smooth damping to idle)
    const targetSwing = horizSpeed > 0.5 ? Math.sin(this.walkCycle) * Math.min(0.85, horizSpeed * 0.08) : 0;
    this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, targetSwing, Math.min(1, dt * 14));
    this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, -targetSwing, Math.min(1, dt * 14));
    this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, -targetSwing * 0.8, Math.min(1, dt * 14));
    this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, targetSwing * 0.8, Math.min(1, dt * 14));

    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;

    return { surf, speed: horizSpeed };
  }
}
