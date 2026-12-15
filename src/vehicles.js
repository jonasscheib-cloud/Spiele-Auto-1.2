import * as THREE from 'three';
import {
  getTerrainHeight,
  getSurfaceInfo,
  getWaterDepth,
  findNearestRoadSpawn,
  resolveCollisions,
} from './worldData.js';

export const VEHICLE_PRESETS = [
  {
    id: 'sport',
    color: 0xdc2626,
    accent: 0x111827,
    startPos: [-28, -32],
    startYaw: Math.PI * 0.5,
    maxSpeed: 56,
    accel: 35,
    brake: 50,
    turnSpeed: 2.4,
    mudResistance: 0.15,
    sandBonus: 0.0,
    width: 2.18,
    height: 1.05,
    length: 4.55,
    wheelRadius: 0.43,
    rideHeight: 0.36,
    style: 'sport',
  },
  {
    id: 'offroad',
    color: 0x2f6f3e,
    accent: 0x1f2937,
    startPos: [-48, 52],
    startYaw: Math.PI * 0.8,
    maxSpeed: 44,
    accel: 29,
    brake: 44,
    turnSpeed: 2.15,
    mudResistance: 0.9,
    sandBonus: 0.28,
    width: 2.38,
    height: 1.56,
    length: 4.75,
    wheelRadius: 0.58,
    rideHeight: 0.64,
    style: 'suv',
  },
  {
    id: 'buggy',
    color: 0xf59e0b,
    accent: 0x1e293b,
    startPos: [72, -55],
    startYaw: -Math.PI * 0.3,
    maxSpeed: 50,
    accel: 37,
    brake: 46,
    turnSpeed: 2.75,
    mudResistance: 0.58,
    sandBonus: 0.38,
    width: 2.12,
    height: 1.15,
    length: 3.95,
    wheelRadius: 0.52,
    rideHeight: 0.54,
    style: 'buggy',
  },
  {
    id: 'sedan',
    color: 0x2563eb,
    accent: 0x334155,
    startPos: [130, 120],
    startYaw: 0,
    maxSpeed: 46,
    accel: 28,
    brake: 45,
    turnSpeed: 2.3,
    mudResistance: 0.25,
    sandBonus: 0.05,
    width: 2.12,
    height: 1.25,
    length: 4.45,
    wheelRadius: 0.44,
    rideHeight: 0.4,
    style: 'sedan',
  },
];

export class ParticleSystem {
  constructor(scene, maxCount = 180) {
    this.particles = [];
    const geo = new THREE.DodecahedronGeometry(0.32, 0);
    for (let i = 0; i < maxCount; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.particles.push({ mesh, vel: new THREE.Vector3(), life: 0, maxLife: 1, rise: false });
    }
    this.cursor = 0;
  }

  emit(x, y, z, vx, vy, vz, colorHex, size = 1, maxLife = 0.65, rise = false) {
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
    p.rise = rise;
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
      if (p.rise) {
        p.vel.y += 1.6 * dt;
      } else {
        p.vel.y -= 5.5 * dt;
      }
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.scale.multiplyScalar(1 + dt * 1.15);
      p.mesh.material.opacity = (p.life / p.maxLife) * 0.72;
    }
  }
}

export class Vehicle {
  constructor(scene, preset) {
    this.preset = preset;
    this.id = preset.id;
    this.group = new THREE.Group();
    this.bodyGroup = new THREE.Group();
    this.group.add(this.bodyGroup);

    this.pos = new THREE.Vector3(preset.startPos[0], 0, preset.startPos[1]);
    this.pos.y = getTerrainHeight(this.pos.x, this.pos.z);
    this.velY = 0;
    this.yaw = preset.startYaw;
    this.vel = new THREE.Vector3();
    this.speed = 0;
    this.steerAngle = 0;
    this.lightsOn = false;
    this.doorsOpen = false;
    this.doorAnim = 0;
    this.isBraking = false;
    this.engineHealth = 100;
    this.engineDamaged = false;
    this.collisionRadius = preset.length * 0.42;

    this.wheelEntries = []; // { pivot, wheel, x, z, front, currentY }
    this.headlightMeshes = [];
    this.brakeLightMeshes = [];
    this.spotLights = [];
    this.leftDoorPivot = null;
    this.rightDoorPivot = null;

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

  toggleDoors() {
    this.doorsOpen = !this.doorsOpen;
  }

  repairEngine() {
    this.engineHealth = 100;
    this.engineDamaged = false;
  }

  spawnOnNearestRoad(refPos = null) {
    const p = refPos || this.pos;
    const spot = findNearestRoadSpawn(p.x, p.z);
    this.pos.set(spot.x, getTerrainHeight(spot.x, spot.z), spot.z);
    this.yaw = spot.yaw;
    this.vel.set(0, 0, 0);
    this.velY = 0;
    this.speed = 0;
    this.repairEngine();
    this.group.position.copy(this.pos);
    this.group.rotation.set(0, this.yaw, 0);
  }

  _buildMesh() {
    const p = this.preset;
    const bodyMat = new THREE.MeshStandardMaterial({
      color: p.color,
      roughness: 0.28,
      metalness: 0.45,
    });
    this.bodyMat = bodyMat;
    const darkMat = new THREE.MeshStandardMaterial({
      color: p.accent,
      roughness: 0.65,
      metalness: 0.25,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.2,
      metalness: 0.85,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.08,
      metalness: 0.9,
      transparent: true,
      opacity: 0.84,
    });
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.85 });

    const chassisH = p.style === 'buggy' ? 0.52 : p.height * 0.52;
    const baseY = p.rideHeight;

    // Lower front hood & rear trunk sections (leave middle cabin sides open for real hinged doors!)
    const frontBlock = new THREE.Mesh(
      new THREE.BoxGeometry(p.width, chassisH, p.length * 0.34),
      bodyMat
    );
    frontBlock.position.set(0, baseY + chassisH / 2, p.length * 0.33);
    frontBlock.castShadow = true;
    frontBlock.receiveShadow = true;
    this.bodyGroup.add(frontBlock);

    const rearBlock = new THREE.Mesh(
      new THREE.BoxGeometry(p.width, chassisH, p.length * 0.32),
      bodyMat
    );
    rearBlock.position.set(0, baseY + chassisH / 2, -p.length * 0.34);
    rearBlock.castShadow = true;
    rearBlock.receiveShadow = true;
    this.bodyGroup.add(rearBlock);

    // Floor pan + interior seats & dashboard
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(p.width * 0.92, 0.16, p.length * 0.42),
      darkMat
    );
    floor.position.set(0, baseY + 0.08, 0);
    this.bodyGroup.add(floor);

    for (const sx of [-0.45, 0.45]) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.65, 0.52), seatMat);
      seat.position.set(sx, baseY + 0.48, -0.15);
      this.bodyGroup.add(seat);
    }
    const dash = new THREE.Mesh(new THREE.BoxGeometry(p.width * 0.82, 0.36, 0.38), darkMat);
    dash.position.set(0, baseY + 0.52, 0.58);
    this.bodyGroup.add(dash);

    // Front grille & bumpers & twin exhaust pipes
    const frontBumper = new THREE.Mesh(
      new THREE.BoxGeometry(p.width + 0.06, 0.24, 0.24),
      darkMat
    );
    frontBumper.position.set(0, baseY + 0.14, p.length / 2 + 0.05);
    this.bodyGroup.add(frontBumper);

    const grille = new THREE.Mesh(
      new THREE.BoxGeometry(p.width * 0.52, 0.22, 0.08),
      darkMat
    );
    grille.position.set(0, baseY + chassisH * 0.58, p.length / 2 + 0.03);
    this.bodyGroup.add(grille);

    const rearBumper = new THREE.Mesh(
      new THREE.BoxGeometry(p.width + 0.06, 0.24, 0.22),
      darkMat
    );
    rearBumper.position.set(0, baseY + 0.14, -p.length / 2 - 0.04);
    this.bodyGroup.add(rearBumper);

    for (const sx of [-0.45, 0.45]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.32, 8), chromeMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(sx, baseY + 0.12, -p.length / 2 - 0.12);
      this.bodyGroup.add(pipe);
    }

    // Hinged Opening/Closing Doors (Left & Right) with side mirrors!
    const doorLen = p.length * 0.36;
    const doorH = chassisH;
    const hingeZ = p.length * 0.16;

    this.leftDoorPivot = new THREE.Group();
    this.leftDoorPivot.position.set(-p.width / 2, baseY + doorH / 2, hingeZ);
    const lDoor = new THREE.Mesh(new THREE.BoxGeometry(0.14, doorH, doorLen), bodyMat);
    lDoor.position.set(0.05, 0, -doorLen / 2);
    lDoor.castShadow = true;
    const lMirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.14), darkMat);
    lMirror.position.set(-0.1, doorH * 0.48, -0.2);
    this.leftDoorPivot.add(lDoor, lMirror);
    this.bodyGroup.add(this.leftDoorPivot);

    this.rightDoorPivot = new THREE.Group();
    this.rightDoorPivot.position.set(p.width / 2, baseY + doorH / 2, hingeZ);
    const rDoor = new THREE.Mesh(new THREE.BoxGeometry(0.14, doorH, doorLen), bodyMat);
    rDoor.position.set(-0.05, 0, -doorLen / 2);
    rDoor.castShadow = true;
    const rMirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.14), darkMat);
    rMirror.position.set(0.1, doorH * 0.48, -0.2);
    this.rightDoorPivot.add(rDoor, rMirror);
    this.bodyGroup.add(this.rightDoorPivot);

    // Cabin / Roof / Windshield / Style details
    if (p.style === 'buggy') {
      const barGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.25, 6);
      for (const sx of [-0.78, 0.78]) {
        for (const sz of [-0.55, 0.72]) {
          const post = new THREE.Mesh(barGeo, darkMat);
          post.position.set(sx, baseY + chassisH + 0.58, sz);
          this.bodyGroup.add(post);
        }
      }
      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.09, 1.38), darkMat);
      roof.position.set(0, baseY + chassisH + 1.2, 0.08);
      this.bodyGroup.add(roof);
    } else {
      const cabLen = p.style === 'suv' ? p.length * 0.58 : p.length * 0.46;
      const cabH = p.style === 'sport' ? 0.56 : p.height * 0.52;
      const cabZ = p.style === 'suv' ? -0.22 : -0.18;

      const roofPanel = new THREE.Mesh(
        new THREE.BoxGeometry(p.width * 0.84, 0.12, cabLen * 0.78),
        bodyMat
      );
      roofPanel.position.set(0, baseY + chassisH + cabH, cabZ);
      roofPanel.castShadow = true;
      this.bodyGroup.add(roofPanel);

      // Sloped windshield + rear window
      const wind = new THREE.Mesh(
        new THREE.BoxGeometry(p.width * 0.82, cabH * 0.92, 0.09),
        glassMat
      );
      wind.position.set(0, baseY + chassisH + cabH * 0.48, cabZ + cabLen * 0.44);
      wind.rotation.x = -0.45;
      this.bodyGroup.add(wind);

      const rearWin = new THREE.Mesh(
        new THREE.BoxGeometry(p.width * 0.8, cabH * 0.86, 0.09),
        glassMat
      );
      rearWin.position.set(0, baseY + chassisH + cabH * 0.48, cabZ - cabLen * 0.44);
      rearWin.rotation.x = p.style === 'suv' ? 0.15 : 0.48;
      this.bodyGroup.add(rearWin);

      // Pillars
      for (const sx of [-p.width * 0.4, p.width * 0.4]) {
        const rearPillar = new THREE.Mesh(new THREE.BoxGeometry(0.12, cabH, 0.16), bodyMat);
        rearPillar.position.set(sx, baseY + chassisH + cabH * 0.5, cabZ - cabLen * 0.36);
        this.bodyGroup.add(rearPillar);
      }

      if (p.style === 'sport') {
        // Racing stripe + rear spoiler
        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(0.34, 0.03, p.length * 0.92),
          chromeMat
        );
        stripe.position.set(0, baseY + chassisH + 0.015, 0);
        this.bodyGroup.add(stripe);

        const wing = new THREE.Mesh(new THREE.BoxGeometry(p.width * 0.98, 0.09, 0.4), darkMat);
        wing.position.set(0, baseY + chassisH + 0.38, -p.length * 0.45);
        this.bodyGroup.add(wing);
      }

      if (p.style === 'suv') {
        const rack = new THREE.Mesh(
          new THREE.BoxGeometry(p.width * 0.78, 0.14, cabLen * 0.75),
          darkMat
        );
        rack.position.set(0, baseY + chassisH + cabH + 0.12, cabZ);
        this.bodyGroup.add(rack);
      }
    }

    // Headlights (+Z forward)
    this.headlightMat = new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfef08a,
      emissiveIntensity: 0.1,
    });
    const hlGeo = new THREE.BoxGeometry(0.46, 0.2, 0.1);
    for (const sx of [-p.width * 0.35, p.width * 0.35]) {
      const hl = new THREE.Mesh(hlGeo, this.headlightMat);
      hl.position.set(sx, baseY + chassisH * 0.65, p.length / 2 + 0.03);
      this.bodyGroup.add(hl);
      this.headlightMeshes.push(hl);
    }

    const spot = new THREE.SpotLight(0xfff6cc, 0, 62, Math.PI * 0.28, 0.45, 1.3);
    spot.position.set(0, baseY + chassisH * 0.8, p.length / 2 + 0.2);
    const target = new THREE.Object3D();
    target.position.set(0, 0, p.length / 2 + 24);
    this.bodyGroup.add(spot);
    this.bodyGroup.add(target);
    spot.target = target;
    this.spotLights.push(spot);

    // Brake lights (-Z rear)
    this.brakeLightMat = new THREE.MeshStandardMaterial({
      color: 0x7f1d1d,
      emissive: 0xef4444,
      emissiveIntensity: 0.1,
    });
    for (const sx of [-p.width * 0.35, p.width * 0.35]) {
      const bl = new THREE.Mesh(hlGeo, this.brakeLightMat);
      bl.position.set(sx, baseY + chassisH * 0.65, -p.length / 2 - 0.03);
      this.bodyGroup.add(bl);
      this.brakeLightMeshes.push(bl);
    }

    // 4 Independent Suspension Wheels!
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.78, roughness: 0.25 });
    const wGeo = new THREE.CylinderGeometry(p.wheelRadius, p.wheelRadius, 0.4, 16);
    wGeo.rotateZ(Math.PI / 2);
    const rGeo = new THREE.CylinderGeometry(p.wheelRadius * 0.58, p.wheelRadius * 0.58, 0.42, 10);
    rGeo.rotateZ(Math.PI / 2);

    const xOff = p.width * 0.51;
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
      this.wheelEntries.push({
        pivot,
        wheel,
        x: wc.x,
        z: wc.z,
        front: wc.front,
        currentY: p.wheelRadius,
      });
    }
  }

  setLights(on) {
    this.lightsOn = on;
    this.headlightMat.emissiveIntensity = on ? 2.5 : 0.08;
    for (const s of this.spotLights) {
      s.intensity = on ? 44 : 0;
    }
  }

  resetUpright() {
    this.vel.set(0, 0, 0);
    this.velY = 0;
    this.speed = 0;
    this.pos.y = getTerrainHeight(this.pos.x, this.pos.z);
  }

  update(dt, input, isControlled, particles, otherVehicles) {
    const p = this.preset;
    const surf = getSurfaceInfo(this.pos.x, this.pos.z);

    // Water engine damage!
    const waterDepth = getWaterDepth(this.pos.x, this.pos.z);
    if (waterDepth > 0.6) {
      this.engineHealth = Math.max(0, this.engineHealth - dt * 36);
      if (this.engineHealth <= 0) {
        this.engineDamaged = true;
      }
      if (particles && Math.random() < 0.5) {
        particles.emit(
          this.pos.x + (Math.random() - 0.5) * 1.2,
          this.pos.y + 0.9,
          this.pos.z + (Math.random() - 0.5) * 1.2,
          (Math.random() - 0.5) * 1.2,
          1.4,
          (Math.random() - 0.5) * 1.2,
          0x94a3b8,
          1.1,
          0.9,
          true
        );
      }
    } else if (this.engineDamaged && particles && Math.random() < 0.35) {
      // Dark engine smoke from damaged hood
      const fwdX = Math.sin(this.yaw);
      const fwdZ = Math.cos(this.yaw);
      particles.emit(
        this.pos.x + fwdX * (p.length * 0.35),
        this.pos.y + p.rideHeight + 0.65,
        this.pos.z + fwdZ * (p.length * 0.35),
        (Math.random() - 0.5) * 0.8,
        1.8,
        (Math.random() - 0.5) * 0.8,
        0x334155,
        1.0,
        1.0,
        true
      );
    }

    // Smooth door animation
    const targetDoor = this.doorsOpen ? 1 : 0;
    this.doorAnim = THREE.MathUtils.lerp(this.doorAnim, targetDoor, Math.min(1, dt * 8));
    if (this.leftDoorPivot) this.leftDoorPivot.rotation.y = -this.doorAnim * 1.15;
    if (this.rightDoorPivot) this.rightDoorPivot.rotation.y = this.doorAnim * 1.15;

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

    // If engine is damaged from water, car stalls (can't accelerate!)
    if (this.engineDamaged) {
      throttle = 0;
      boost = false;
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
      const decel = (6.5 + drag * 22) * dt;
      if (Math.abs(forwardSpeed) <= decel) forwardSpeed = 0;
      else forwardSpeed -= Math.sign(forwardSpeed) * decel;
    }

    if (handbrake) {
      this.isBraking = true;
      const hb = 26 * dt;
      if (Math.abs(forwardSpeed) <= hb) forwardSpeed = 0;
      else forwardSpeed -= Math.sign(forwardSpeed) * hb;
      lateralGrip *= 0.35;
    }

    forwardSpeed *= Math.max(0, 1 - drag * 1.4 * dt);

    if (forwardSpeed > topSpeed) {
      forwardSpeed = THREE.MathUtils.lerp(forwardSpeed, topSpeed, Math.min(1, dt * 4));
    }
    if (forwardSpeed < -p.maxSpeed * 0.35) {
      forwardSpeed = -p.maxSpeed * 0.35;
    }

    const targetSteer = steerInput * 0.45;
    this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, targetSteer, Math.min(1, dt * 10));

    const speedFactor = Math.min(1, Math.abs(forwardSpeed) / 7);
    const dirSign = forwardSpeed >= -0.1 ? 1 : -1;
    const highSpeedDamp = 1 / (1 + Math.abs(forwardSpeed) * 0.014);
    this.yaw += steerInput * p.turnSpeed * u.handlingMult * speedFactor * highSpeedDamp * dirSign * dt;

    forward.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    const latDamp = Math.exp(-lateralGrip * 9.5 * dt);
    lateralSpeed *= latDamp;

    this.vel.copy(forward).multiplyScalar(forwardSpeed).addScaledVector(right, lateralSpeed);
    this.speed = forwardSpeed;

    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;

    const hitStatic = resolveCollisions(this.pos, this.collisionRadius);
    if (hitStatic) {
      this.vel.multiplyScalar(0.45);
    }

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

    // === INDEPENDENT 4-WHEEL SUSPENSION PHYSICS ===
    // Sample exact ground height under each individual wheel (FL, FR, RL, RR)
    const wheelGroundHeights = [];
    for (let i = 0; i < this.wheelEntries.length; i++) {
      const we = this.wheelEntries[i];
      const wx = this.pos.x + right.x * we.x + forward.x * we.z;
      const wz = this.pos.z + right.z * we.x + forward.z * we.z;
      wheelGroundHeights.push(getTerrainHeight(wx, wz));
    }

    // Support height: use the top 3 wheels so if 1 wheel hangs over an edge/curb/slope,
    // the chassis stays supported by the other 3 wheels while the hanging wheel droops down!
    const sortedH = [...wheelGroundHeights].sort((a, b) => b - a);
    const supportY = (sortedH[0] + sortedH[1] + sortedH[2]) / 3;

    // Spring-damper vertical chassis motion (allows slight airtime over dunes!)
    const targetY = supportY;
    if (this.pos.y > targetY + 0.04) {
      this.velY -= 22 * dt;
      this.pos.y += this.velY * dt;
      if (this.pos.y < targetY) {
        this.pos.y = targetY;
        this.velY = 0;
      }
    } else {
      this.pos.y = THREE.MathUtils.lerp(this.pos.y, targetY, Math.min(1, dt * 16));
      this.velY = 0;
    }

    // Pitch & roll from wheel contact heights (clamped per wheel suspension travel)
    const hFL = wheelGroundHeights[0];
    const hFR = wheelGroundHeights[1];
    const hRL = wheelGroundHeights[2];
    const hRR = wheelGroundHeights[3];
    const clampH = (h) => THREE.MathUtils.clamp(h, this.pos.y - 0.65, this.pos.y + 0.45);
    const cFL = clampH(hFL);
    const cFR = clampH(hFR);
    const cRL = clampH(hRL);
    const cRR = clampH(hRR);

    const pitch = Math.atan2((cRL + cRR) * 0.5 - (cFL + cFR) * 0.5, p.length * 0.64);
    const roll = Math.atan2((cFL + cRL) * 0.5 - (cFR + cRR) * 0.5, p.width);

    this.group.position.copy(this.pos);
    this.group.rotation.order = 'YXZ';
    this.group.rotation.y = this.yaw;
    this.group.rotation.x = THREE.MathUtils.lerp(this.group.rotation.x, pitch, Math.min(1, dt * 11));
    this.group.rotation.z = THREE.MathUtils.lerp(this.group.rotation.z, roll, Math.min(1, dt * 11));

    // Per-wheel independent vertical droop/compression!
    const wheelSpin = (forwardSpeed / p.wheelRadius) * dt;
    for (let i = 0; i < this.wheelEntries.length; i++) {
      const we = this.wheelEntries[i];
      const deltaY = wheelGroundHeights[i] - this.pos.y;
      const desiredWheelY = p.wheelRadius + THREE.MathUtils.clamp(deltaY, -0.58, 0.3);
      we.currentY = THREE.MathUtils.lerp(we.currentY, desiredWheelY, Math.min(1, dt * 18));
      we.pivot.position.y = we.currentY;
      if (we.front) we.pivot.rotation.y = this.steerAngle;
      we.wheel.rotation.x += wheelSpin;
    }

    this.brakeLightMat.emissiveIntensity = this.isBraking ? 2.2 : this.lightsOn ? 0.55 : 0.1;

    // Particles
    if (particles && Math.abs(forwardSpeed) > 4) {
      const drifting = Math.abs(lateralSpeed) > 3.5 || handbrake;
      if (surf.waterDepth > 0.15 && Math.random() < 0.7) {
        this._emitRearWheelParticle(particles, forward, right, 0xbae6fd, 1.0, 0.5);
      } else if (surf.isMud && Math.random() < 0.65) {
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
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const exitPos = this.pos.clone().addScaledVector(right, -(this.preset.width * 0.5 + 1.45));
    resolveCollisions(exitPos, 0.55);
    exitPos.y = getTerrainHeight(exitPos.x, exitPos.z);
    return exitPos;
  }
}
