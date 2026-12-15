import * as THREE from 'three';
import { getTerrainHeight, getSurfaceInfo, resolveCollisions } from './worldData.js';

export const VEHICLE_PRESETS = [
  {
    id: 'sport',
    name: 'Sportwagen',
    color: 0xdc2626,
    accent: 0x111827,
    startPos: [-28, -32],
    startYaw: Math.PI * 0.5,
    maxSpeed: 54, // ~195 km/h display
    accel: 34,
    brake: 48,
    turnSpeed: 2.35,
    mudResistance: 0.15,
    sandBonus: 0.0,
    width: 2.15,
    height: 1.05,
    length: 4.5,
    wheelRadius: 0.42,
    rideHeight: 0.35,
    style: 'sport',
  },
  {
    id: 'offroad',
    name: 'Offroader 4x4',
    color: 0x2f6f3e,
    accent: 0x1f2937,
    startPos: [-45, 45],
    startYaw: Math.PI * 0.8,
    maxSpeed: 42,
    accel: 28,
    brake: 42,
    turnSpeed: 2.1,
    mudResistance: 0.88, // Powers through mud!
    sandBonus: 0.25,
    width: 2.35,
    height: 1.55,
    length: 4.7,
    wheelRadius: 0.58,
    rideHeight: 0.62,
    style: 'suv',
  },
  {
    id: 'buggy',
    name: 'Wüsten-Buggy',
    color: 0xf59e0b,
    accent: 0x1e293b,
    startPos: [65, -55],
    startYaw: -Math.PI * 0.3,
    maxSpeed: 48,
    accel: 36,
    brake: 44,
    turnSpeed: 2.7,
    mudResistance: 0.55,
    sandBonus: 0.35,
    width: 2.1,
    height: 1.15,
    length: 3.9,
    wheelRadius: 0.5,
    rideHeight: 0.52,
    style: 'buggy',
  },
  {
    id: 'sedan',
    name: 'Stadtauto',
    color: 0x2563eb,
    accent: 0x334155,
    startPos: [115, 108],
    startYaw: 0,
    maxSpeed: 44,
    accel: 27,
    brake: 44,
    turnSpeed: 2.25,
    mudResistance: 0.25,
    sandBonus: 0.05,
    width: 2.1,
    height: 1.25,
    length: 4.4,
    wheelRadius: 0.44,
    rideHeight: 0.4,
    style: 'sedan',
  },
];

// Simple pooled particle system for dust, mud splashes, and drift smoke
export class ParticleSystem {
  constructor(scene, maxCount = 160) {
    this.particles = [];
    const geo = new THREE.DodecahedronGeometry(0.32, 0);
    for (let i = 0; i < maxCount; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
      });
    }
    this.cursor = 0;
  }

  emit(x, y, z, vx, vy, vz, colorHex, size = 1, maxLife = 0.65) {
    const p = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % this.particles.length;
    p.mesh.position.set(x, y, z);
    p.mesh.scale.setScalar(size);
    p.mesh.material.color.setHex(colorHex);
    p.mesh.material.opacity = 0.78;
    p.mesh.visible = true;
    p.vel.set(vx, vy, vz);
    p.life = maxLife;
    p.maxLife = maxLife;
  }

  update(dt) {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= 5.5 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.scale.multiplyScalar(1 + dt * 1.1);
      p.mesh.material.opacity = (p.life / p.maxLife) * 0.7;
    }
  }
}

export class Vehicle {
  constructor(scene, preset) {
    this.preset = preset;
    this.name = preset.name;
    this.group = new THREE.Group();
    this.bodyGroup = new THREE.Group();
    this.group.add(this.bodyGroup);

    this.pos = new THREE.Vector3(preset.startPos[0], 0, preset.startPos[1]);
    this.pos.y = getTerrainHeight(this.pos.x, this.pos.z);
    this.yaw = preset.startYaw;
    this.vel = new THREE.Vector3(); // world XZ velocity
    this.speed = 0; // signed forward speed
    this.steerAngle = 0;
    this.lightsOn = false;
    this.isBraking = false;
    this.collisionRadius = preset.length * 0.42;

    this.frontWheelPivots = [];
    this.allWheelMeshes = [];
    this.headlightMeshes = [];
    this.brakeLightMeshes = [];
    this.spotLights = [];
    this.upgradeStats = {
      speedMult: 1,
      accelMult: 1,
      boostBonus: 0,
      handlingMult: 1,
      mudBonus: 0,
      sandBonus: 0,
    };

    this._buildMesh();
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;
    scene.add(this.group);
  }

  setUpgradeStats(stats) {
    this.upgradeStats = { ...this.upgradeStats, ...stats };
  }

  setBodyColor(hex) {
    if (this.bodyMat) this.bodyMat.color.setHex(hex);
  }

  _buildMesh() {
    const p = this.preset;
    const bodyMat = new THREE.MeshStandardMaterial({
      color: p.color,
      roughness: 0.35,
      metalness: 0.35,
    });
    this.bodyMat = bodyMat;
    const darkMat = new THREE.MeshStandardMaterial({
      color: p.accent,
      roughness: 0.7,
      metalness: 0.2,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.12,
      metalness: 0.85,
    });

    // Main lower chassis
    const chassisH = p.style === 'buggy' ? 0.55 : p.height * 0.55;
    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(p.width, chassisH, p.length),
      bodyMat
    );
    chassis.position.y = p.rideHeight + chassisH / 2;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    this.bodyGroup.add(chassis);

    // Cabin / rollcage
    if (p.style === 'buggy') {
      const barGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.2, 6);
      for (const sx of [-0.75, 0.75]) {
        for (const sz of [-0.5, 0.7]) {
          const post = new THREE.Mesh(barGeo, darkMat);
          post.position.set(sx, p.rideHeight + chassisH + 0.55, sz);
          this.bodyGroup.add(post);
        }
      }
      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 1.3), darkMat);
      roof.position.set(0, p.rideHeight + chassisH + 1.15, 0.1);
      this.bodyGroup.add(roof);
    } else {
      const cabLen = p.style === 'suv' ? p.length * 0.62 : p.length * 0.5;
      const cabH = p.style === 'sport' ? 0.56 : p.height * 0.52;
      const cab = new THREE.Mesh(
        new THREE.BoxGeometry(p.width * 0.86, cabH, cabLen),
        bodyMat
      );
      cab.position.set(0, p.rideHeight + chassisH + cabH / 2 - 0.04, p.style === 'suv' ? -0.15 : -0.2);
      cab.castShadow = true;
      this.bodyGroup.add(cab);

      // Windshield & windows band
      const win = new THREE.Mesh(
        new THREE.BoxGeometry(p.width * 0.88, cabH * 0.66, cabLen * 0.92),
        glassMat
      );
      win.position.set(0, p.rideHeight + chassisH + cabH * 0.52, p.style === 'suv' ? -0.15 : -0.2);
      this.bodyGroup.add(win);

      // Sport spoiler
      if (p.style === 'sport') {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(p.width * 0.95, 0.09, 0.38), darkMat);
        wing.position.set(0, p.rideHeight + chassisH + 0.35, -p.length * 0.45);
        this.bodyGroup.add(wing);
      }

      // SUV roof rack + spare tire
      if (p.style === 'suv') {
        const rack = new THREE.Mesh(new THREE.BoxGeometry(p.width * 0.78, 0.14, cabLen * 0.85), darkMat);
        rack.position.set(0, p.rideHeight + chassisH + cabH + 0.06, -0.15);
        this.bodyGroup.add(rack);
      }
    }

    // Headlights (+Z is forward)
    this.headlightMat = new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfef08a,
      emissiveIntensity: 0.1,
    });
    const hlGeo = new THREE.BoxGeometry(0.42, 0.2, 0.1);
    for (const sx of [-p.width * 0.34, p.width * 0.34]) {
      const hl = new THREE.Mesh(hlGeo, this.headlightMat);
      hl.position.set(sx, p.rideHeight + chassisH * 0.65, p.length / 2 + 0.02);
      this.bodyGroup.add(hl);
      this.headlightMeshes.push(hl);
    }

    // Single shared SpotLight for performance (mounted on front nose)
    const spot = new THREE.SpotLight(0xfff6cc, 0, 58, Math.PI * 0.28, 0.45, 1.3);
    spot.position.set(0, p.rideHeight + chassisH * 0.8, p.length / 2 + 0.2);
    const target = new THREE.Object3D();
    target.position.set(0, 0, p.length / 2 + 22);
    this.bodyGroup.add(spot);
    this.bodyGroup.add(target);
    spot.target = target;
    this.spotLights.push(spot);

    // Brake lights (-Z is rear)
    this.brakeLightMat = new THREE.MeshStandardMaterial({
      color: 0x7f1d1d,
      emissive: 0xef4444,
      emissiveIntensity: 0.1,
    });
    for (const sx of [-p.width * 0.34, p.width * 0.34]) {
      const bl = new THREE.Mesh(hlGeo, this.brakeLightMat);
      bl.position.set(sx, p.rideHeight + chassisH * 0.65, -p.length / 2 - 0.02);
      this.bodyGroup.add(bl);
      this.brakeLightMeshes.push(bl);
    }

    // 4 Wheels
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.7, roughness: 0.3 });
    const wGeo = new THREE.CylinderGeometry(p.wheelRadius, p.wheelRadius, 0.38, 14);
    wGeo.rotateZ(Math.PI / 2);
    const rGeo = new THREE.CylinderGeometry(p.wheelRadius * 0.56, p.wheelRadius * 0.56, 0.4, 10);
    rGeo.rotateZ(Math.PI / 2);

    const xOff = p.width * 0.5;
    const zFront = p.length * 0.32;
    const zRear = -p.length * 0.32;
    const wheelConfigs = [
      { x: -xOff, z: zFront, front: true },
      { x: xOff, z: zFront, front: true },
      { x: -xOff, z: zRear, front: false },
      { x: xOff, z: zRear, front: false },
    ];

    for (const wc of wheelConfigs) {
      const pivot = new THREE.Group();
      pivot.position.set(wc.x, p.wheelRadius, wc.z);
      const wheel = new THREE.Group();
      const tire = new THREE.Mesh(wGeo, tireMat);
      tire.castShadow = true;
      const rim = new THREE.Mesh(rGeo, rimMat);
      wheel.add(tire, rim);
      pivot.add(wheel);
      this.group.add(pivot);
      if (wc.front) this.frontWheelPivots.push(pivot);
      this.allWheelMeshes.push(wheel);
    }
  }

  setLights(on) {
    this.lightsOn = on;
    this.headlightMat.emissiveIntensity = on ? 2.4 : 0.08;
    for (const s of this.spotLights) {
      s.intensity = on ? 42 : 0;
    }
  }

  resetUpright() {
    this.vel.set(0, 0, 0);
    this.speed = 0;
    this.pos.y = getTerrainHeight(this.pos.x, this.pos.z);
  }

  update(dt, input, isControlled, particles, otherVehicles) {
    const p = this.preset;
    const surf = getSurfaceInfo(this.pos.x, this.pos.z);

    // Effective surface modifiers based on vehicle capabilities + upgrades
    const u = this.upgradeStats;
    const effMudRes = Math.min(0.98, p.mudResistance + u.mudBonus);
    const effSandBonus = p.sandBonus + u.sandBonus;
    let maxSpeedMult = surf.maxSpeedMult;
    let drag = surf.drag;
    let lateralGrip = surf.lateralGrip * (1 + (u.handlingMult - 1) * 0.5);

    if (surf.isMud) {
      maxSpeedMult = THREE.MathUtils.lerp(surf.maxSpeedMult, 0.96, effMudRes);
      drag = THREE.MathUtils.lerp(surf.drag, 0.1, effMudRes);
      lateralGrip = THREE.MathUtils.lerp(surf.lateralGrip, 0.85, effMudRes);
    } else if (surf.isSand) {
      maxSpeedMult = Math.min(1.12, surf.maxSpeedMult + effSandBonus);
    }

    const forward = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    let forwardSpeed = this.vel.dot(forward);
    let lateralSpeed = this.vel.dot(right);

    let throttle = 0;
    let steerInput = 0;
    let handbrake = false;
    let boost = false;

    if (isControlled && input) {
      if (input.forward) throttle += 1;
      if (input.backward) throttle -= 1;
      if (input.left) steerInput += 1;
      if (input.right) steerInput -= 1;
      handbrake = input.handbrake;
      boost = input.boost;
    }

    const boostSpeedMult = boost ? 1.2 + u.boostBonus : 1.0;
    const topSpeed = p.maxSpeed * u.speedMult * maxSpeedMult * boostSpeedMult;
    const accelRate = p.accel * u.accelMult * surf.grip * (boost ? 1.35 + u.boostBonus : 1.0);
    const brakeRate = p.brake * u.handlingMult;

    this.isBraking = false;

    if (throttle > 0) {
      if (forwardSpeed < -1) {
        forwardSpeed += brakeRate * dt;
        this.isBraking = true;
      } else {
        forwardSpeed += accelRate * dt;
      }
    } else if (throttle < 0) {
      if (forwardSpeed > 1) {
        forwardSpeed -= brakeRate * dt;
        this.isBraking = true;
      } else {
        forwardSpeed -= accelRate * 0.55 * dt;
      }
    } else {
      // Natural rolling resistance
      const decel = (6.5 + drag * 22) * dt;
      if (Math.abs(forwardSpeed) <= decel) forwardSpeed = 0;
      else forwardSpeed -= Math.sign(forwardSpeed) * decel;
    }

    if (handbrake) {
      this.isBraking = true;
      const hb = 26 * dt;
      if (Math.abs(forwardSpeed) <= hb) forwardSpeed = 0;
      else forwardSpeed -= Math.sign(forwardSpeed) * hb;
      lateralGrip *= 0.35; // Drift!
    }

    // Extra surface drag at speed
    forwardSpeed *= Math.max(0, 1 - drag * 1.4 * dt);

    // Clamp forward/reverse speed
    if (forwardSpeed > topSpeed) {
      forwardSpeed = THREE.MathUtils.lerp(forwardSpeed, topSpeed, Math.min(1, dt * 4));
    }
    if (forwardSpeed < -p.maxSpeed * 0.35) {
      forwardSpeed = -p.maxSpeed * 0.35;
    }

    // Steering (speed sensitive)
    const targetSteer = steerInput * 0.45;
    this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, targetSteer, Math.min(1, dt * 10));

    const speedFactor = Math.min(1, Math.abs(forwardSpeed) / 7);
    const dirSign = forwardSpeed >= -0.1 ? 1 : -1;
    const highSpeedDamp = 1 / (1 + Math.abs(forwardSpeed) * 0.014);
    this.yaw += steerInput * p.turnSpeed * u.handlingMult * speedFactor * highSpeedDamp * dirSign * dt;

    // Recompute basis after yaw update
    forward.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    // Lateral friction (drift feel on sand & handbrake)
    const latDamp = Math.exp(-lateralGrip * 9.5 * dt);
    lateralSpeed *= latDamp;

    // Combine velocity
    this.vel.copy(forward).multiplyScalar(forwardSpeed).addScaledVector(right, lateralSpeed);
    this.speed = forwardSpeed;

    // Integrate position
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;

    // Static world collisions
    const hitStatic = resolveCollisions(this.pos, this.collisionRadius);
    if (hitStatic) {
      this.vel.multiplyScalar(0.45);
    }

    // Vehicle-to-vehicle collisions
    if (otherVehicles) {
      for (const other of otherVehicles) {
        if (other === this) continue;
        const dx = this.pos.x - other.pos.x;
        const dz = this.pos.z - other.pos.z;
        const minDist = this.collisionRadius + other.collisionRadius;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDist * minDist && dSq > 0.0001) {
          const d = Math.sqrt(dSq);
          const push = (minDist - d) * 0.5;
          const nx = dx / d;
          const nz = dz / d;
          this.pos.x += nx * push;
          this.pos.z += nz * push;
          other.pos.x -= nx * push;
          other.pos.z -= nz * push;
          this.vel.multiplyScalar(0.6);
        }
      }
    }

    // Terrain height & smooth pitch/roll alignment
    const hCenter = getTerrainHeight(this.pos.x, this.pos.z);
    this.pos.y = hCenter;
    const sampleDist = p.length * 0.45;
    const hFront = getTerrainHeight(
      this.pos.x + forward.x * sampleDist,
      this.pos.z + forward.z * sampleDist
    );
    const hBack = getTerrainHeight(
      this.pos.x - forward.x * sampleDist,
      this.pos.z - forward.z * sampleDist
    );
    const hRight = getTerrainHeight(
      this.pos.x + right.x * (p.width * 0.5),
      this.pos.z + right.z * (p.width * 0.5)
    );
    const hLeft = getTerrainHeight(
      this.pos.x - right.x * (p.width * 0.5),
      this.pos.z - right.z * (p.width * 0.5)
    );

    const pitch = Math.atan2(hBack - hFront, sampleDist * 2);
    const roll = Math.atan2(hLeft - hRight, p.width);

    this.group.position.copy(this.pos);
    this.group.rotation.order = 'YXZ';
    this.group.rotation.y = this.yaw;
    this.group.rotation.x = THREE.MathUtils.lerp(this.group.rotation.x, pitch, Math.min(1, dt * 10));
    this.group.rotation.z = THREE.MathUtils.lerp(this.group.rotation.z, roll, Math.min(1, dt * 10));

    // Wheel animations
    for (const piv of this.frontWheelPivots) {
      piv.rotation.y = this.steerAngle;
    }
    const wheelSpin = (forwardSpeed / p.wheelRadius) * dt;
    for (const w of this.allWheelMeshes) {
      w.rotation.x += wheelSpin;
    }

    // Brake light glow
    this.brakeLightMat.emissiveIntensity = this.isBraking ? 2.2 : this.lightsOn ? 0.55 : 0.1;

    // Emit surface particles (mud splashes, sand dust, drift smoke)
    if (particles && Math.abs(forwardSpeed) > 4) {
      const drifting = Math.abs(lateralSpeed) > 3.5 || handbrake;
      if (surf.isMud && Math.random() < 0.65) {
        this._emitRearWheelParticle(particles, forward, right, 0x4a3018, 0.9, 0.55);
      } else if (surf.isSand && (Math.random() < 0.45 || drifting)) {
        this._emitRearWheelParticle(particles, forward, right, 0xd9b36c, 1.1, 0.7);
      } else if (drifting && Math.random() < 0.6) {
        this._emitRearWheelParticle(particles, forward, right, 0xe2e8f0, 0.85, 0.5);
      }
    }

    return surf;
  }

  _emitRearWheelParticle(particles, forward, right, color, size, life) {
    const side = Math.random() > 0.5 ? 1 : -1;
    const wx = this.pos.x - forward.x * (this.preset.length * 0.35) + right.x * side * (this.preset.width * 0.45);
    const wz = this.pos.z - forward.z * (this.preset.length * 0.35) + right.z * side * (this.preset.width * 0.45);
    const wy = this.pos.y + 0.25;
    particles.emit(
      wx,
      wy,
      wz,
      (Math.random() - 0.5) * 3 - forward.x * 2,
      1.8 + Math.random() * 2.4,
      (Math.random() - 0.5) * 3 - forward.z * 2,
      color,
      size,
      life
    );
  }

  getExitPosition() {
    // Exit to the left side of the car and push out of any nearby wall/tree
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const exitPos = this.pos.clone().addScaledVector(right, -(this.preset.width * 0.5 + 1.4));
    resolveCollisions(exitPos, 0.55);
    exitPos.y = getTerrainHeight(exitPos.x, exitPos.z);
    return exitPos;
  }
}
