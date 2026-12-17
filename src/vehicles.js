import * as THREE from 'three';
import {
  getTerrainHeight,
  getSurfaceInfo,
  getWaterDepth,
  findNearestRoadSpawn,
  resolveCollisions,
} from './worldData.js';
import { sound } from './audio.js';
import {
  buildSpoilerMesh,
  applyRimVariantToWheels,
  applyHeadlightColorOption,
} from './tuningParts.js';

// 5 brand-new vehicles with distinct drivetrains (RWD, FWD, AWD)
export const VEHICLE_PRESETS = [
  {
    id: 'sportwagen',
    drivetrain: 'RWD',
    price: 7500,
    color: 0xdc2626,
    accent: 0x111827,
    startPos: [2088, 2100],
    startYaw: Math.PI * 0.5,
    maxSpeed: 64,
    accel: 39,
    brake: 56,
    turnSpeed: 2.65,
    gripMult: 1.08,
    mudResistance: 0.14,
    sandBonus: 0.02,
    cogRoll: 0.55,
    width: 2.18,
    height: 1.02,
    length: 4.58,
    wheelRadius: 0.41,
    rideHeight: 0.31,
    fuelCapacity: 65,
    fuelBurnRate: 1.15,
    style: 'sportwagen',
  },
  {
    id: 'gklasse',
    drivetrain: 'AWD',
    price: 9000,
    color: 0x2f4f38,
    accent: 0x14171c,
    startPos: [2094, 2100],
    startYaw: Math.PI * 0.85,
    maxSpeed: 47,
    accel: 33,
    brake: 44,
    turnSpeed: 2.05,
    gripMult: 0.96,
    mudResistance: 0.94,
    sandBonus: 0.32,
    cogRoll: 1.35,
    width: 2.34,
    height: 1.72,
    length: 4.78,
    wheelRadius: 0.58,
    rideHeight: 0.64,
    fuelCapacity: 95,
    fuelBurnRate: 1.35,
    style: 'gklasse',
  },
  {
    id: 'aklasse',
    drivetrain: 'FWD',
    price: 0,
    color: 0x3b82f6,
    accent: 0x1e293b,
    startPos: [2100, 2100],
    startYaw: Math.PI * 0.5,
    maxSpeed: 49,
    accel: 31,
    brake: 52,
    turnSpeed: 2.85,
    gripMult: 1.04,
    mudResistance: 0.24,
    sandBonus: 0.04,
    cogRoll: 0.8,
    width: 1.98,
    height: 1.24,
    length: 4.05,
    wheelRadius: 0.4,
    rideHeight: 0.36,
    fuelCapacity: 50,
    fuelBurnRate: 0.75,
    style: 'aklasse',
  },
  {
    id: 'suv',
    drivetrain: 'AWD',
    price: 2500,
    color: 0x64748b,
    accent: 0x1f2937,
    startPos: [2108, 2100],
    startYaw: -Math.PI * 0.3,
    maxSpeed: 51,
    accel: 30,
    brake: 47,
    turnSpeed: 2.25,
    gripMult: 1.0,
    mudResistance: 0.62,
    sandBonus: 0.2,
    cogRoll: 1.08,
    width: 2.24,
    height: 1.48,
    length: 4.66,
    wheelRadius: 0.5,
    rideHeight: 0.5,
    fuelCapacity: 75,
    fuelBurnRate: 1.05,
    style: 'suv',
  },
  {
    id: 'mklasse',
    drivetrain: 'AWD',
    price: 4500,
    color: 0x1e293b,
    accent: 0xcbd5e1,
    startPos: [2116, 2100],
    startYaw: 0,
    maxSpeed: 56,
    accel: 34,
    brake: 50,
    turnSpeed: 2.18,
    gripMult: 1.05,
    mudResistance: 0.68,
    sandBonus: 0.22,
    cogRoll: 0.95,
    width: 2.3,
    height: 1.54,
    length: 4.86,
    wheelRadius: 0.52,
    rideHeight: 0.52,
    fuelCapacity: 85,
    fuelBurnRate: 1.22,
    style: 'mklasse',
  },
];

export const PART_KEYS = [
  'frontBumper',
  'rearBumper',
  'hood',
  'leftDoor',
  'rightDoor',
  'windshield',
  'headlights',
  'wheels',
];

export class ParticleSystem {
  constructor(scene, maxCount = 200) {
    this.particles = [];
    this.debris = [];
    this.scene = scene;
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

  spawnDebris(worldPos, vel, sizeVec, colorHex) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(sizeVec.x, sizeVec.y, sizeVec.z),
      new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.6 })
    );
    mesh.position.copy(worldPos);
    mesh.castShadow = true;
    this.scene.add(mesh);
    this.debris.push({
      mesh,
      vel: vel.clone(),
      rotVel: new THREE.Vector3(
        (Math.random() - 0.5) * 8,
        (Math.random() - 0.5) * 8,
        (Math.random() - 0.5) * 8
      ),
      life: 5.5,
    });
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
      if (p.rise) p.vel.y += 1.6 * dt;
      else p.vel.y -= 5.5 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.scale.multiplyScalar(1 + dt * 1.15);
      p.mesh.material.opacity = (p.life / p.maxLife) * 0.72;
    }

    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        d.mesh.geometry.dispose();
        d.mesh.material.dispose();
        this.debris.splice(i, 1);
        continue;
      }
      d.vel.y -= 18 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      d.mesh.rotation.x += d.rotVel.x * dt;
      d.mesh.rotation.y += d.rotVel.y * dt;
      d.mesh.rotation.z += d.rotVel.z * dt;
      const gY = getTerrainHeight(d.mesh.position.x, d.mesh.position.z) + 0.14;
      if (d.mesh.position.y < gY) {
        d.mesh.position.y = gY;
        d.vel.y *= -0.35;
        d.vel.x *= 0.72;
        d.vel.z *= 0.72;
        d.rotVel.multiplyScalar(0.7);
      }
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
    this.lateralSpeed = 0;
    this.steerAngle = 0;

    // Turbo-Boost with Cooldown state
    this.boostCharge = 1.0; // 0..1
    this.boostCooldown = 0; // seconds remaining before boost can re-engage
    this.boostCooldownMax = 4.0;
    this.isBoosting = false;

    // Lighting state: lightMode 0 = OFF, 1 = Low Beam, 2 = High Beam
    this.lightMode = 0;
    this.manualLightOverride = false;
    this.blinkerMode = 'off'; // 'off' | 'left' | 'right' | 'hazard'
    this.isBraking = false;

    // Doors
    this.doorsOpen = false;
    this.doorAnim = 0;

    // Fuel system
    this.fuelCapacity = preset.fuelCapacity;
    this.fuel = preset.fuelCapacity; // Start with full tank!

    // Destructible individual parts & engine health
    this.engineHealth = 100;
    this.engineDamaged = false;
    this.parts = {};
    this._initPartStates();
    this.damageCooldown = 0;
    this.lastImpactTime = -999;
    this.owned = true;
    this.isAirborne = false;

    this.collisionRadius = preset.length * 0.42;
    this.wheelEntries = [];
    this.spotLights = [];
    this.leftBlinkerMats = [];
    this.rightBlinkerMats = [];
    this.partMeshes = {};
    this.steeringWheel = null;
    this.wipers = [];
    this.spoilerGroup = null;
    this.tuningVisuals = {
      spoiler: 'none',
      rimStyle: 'stock',
      headlightColor: 'warm',
    };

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

  setVisualTuning({ spoiler, rimStyle, headlightColor } = {}) {
    if (spoiler !== undefined && spoiler !== this.tuningVisuals.spoiler) {
      this.tuningVisuals.spoiler = spoiler;
      if (this.spoilerGroup) {
        this.bodyGroup.remove(this.spoilerGroup);
      }
      this.spoilerGroup = buildSpoilerMesh(this.preset, spoiler);
      this.bodyGroup.add(this.spoilerGroup);
    }
    if (rimStyle !== undefined) {
      this.tuningVisuals.rimStyle = rimStyle;
      applyRimVariantToWheels(this.wheelEntries, rimStyle);
    }
    if (headlightColor !== undefined) {
      this.tuningVisuals.headlightColor = headlightColor;
      applyHeadlightColorOption(this.headlightMat, this.spotLights, headlightColor);
    }
  }

  setOwned(owned) {
    this.owned = owned;
    this.group.visible = owned;
  }

  _initPartStates() {
    for (const k of PART_KEYS) {
      this.parts[k] = { hp: 100, detached: false };
    }
  }

  get lightsOn() {
    return this.lightMode > 0 && !this.parts.headlights.detached;
  }

  getOverallIntegrity() {
    let sum = this.engineHealth;
    for (const k of PART_KEYS) sum += this.parts[k].hp;
    return Math.round(sum / (PART_KEYS.length + 1));
  }

  getDamagedPartKeys() {
    const out = [];
    if (this.engineHealth < 100 || this.engineDamaged) out.push('engine');
    for (const k of PART_KEYS) {
      if (this.parts[k].hp < 100 || this.parts[k].detached) out.push(k);
    }
    return out;
  }

  setUpgradeStats(stats) {
    this.upgradeStats = { ...this.upgradeStats, ...stats };
  }

  setBodyColor(hex) {
    if (this.bodyMat) this.bodyMat.color.setHex(hex);
  }

  toggleDoors() {
    this.doorsOpen = !this.doorsOpen;
    sound.playDoor(this.doorsOpen);
  }

  cycleLights() {
    this.manualLightOverride = true;
    this.setLightMode((this.lightMode + 1) % 3);
    sound.playLightSwitch();
  }

  setLightMode(mode) {
    this.lightMode = mode;
    this._applyLightVisuals();
  }

  toggleBlinker(mode) {
    this.blinkerMode = this.blinkerMode === mode ? 'off' : mode;
  }

  refuel(amount = Infinity) {
    this.fuel = Math.min(this.fuelCapacity, this.fuel + amount);
  }

  repairEngine() {
    this.engineHealth = 100;
    this.engineDamaged = false;
  }

  repairAll() {
    this.repairEngine();
    for (const k of PART_KEYS) {
      this.parts[k].hp = 100;
      this.parts[k].detached = false;
    }
    // Restore all 3D part transforms & visibility
    if (this.partMeshes.frontBumper) {
      this.partMeshes.frontBumper.visible = true;
      this.partMeshes.frontBumper.rotation.set(0, 0, 0);
    }
    if (this.partMeshes.rearBumper) {
      this.partMeshes.rearBumper.visible = true;
      this.partMeshes.rearBumper.rotation.set(0, 0, 0);
    }
    if (this.partMeshes.hood) {
      this.partMeshes.hood.visible = true;
      this.partMeshes.hood.rotation.set(0, 0, 0);
    }
    if (this.leftDoorPivot) {
      this.leftDoorPivot.visible = true;
      this.leftDoorPivot.rotation.z = 0;
    }
    if (this.rightDoorPivot) {
      this.rightDoorPivot.visible = true;
      this.rightDoorPivot.rotation.z = 0;
    }
    if (this.partMeshes.windshield) {
      this.partMeshes.windshield.visible = true;
      this.windshieldMat.opacity = 0.84;
      this.windshieldMat.color.setHex(0x0f172a);
    }
    this._applyLightVisuals();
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
    // Emergency 12% fuel reserve if completely empty so player can reach a gas station
    if (this.fuel < this.fuelCapacity * 0.12) {
      this.fuel = this.fuelCapacity * 0.12;
    }
    this.group.position.copy(this.pos);
    this.group.rotation.set(0, this.yaw, 0);
  }

  applyImpactDamage(impactSpeed, localDirX, localDirZ, particles) {
    if (impactSpeed < 7.5 || this.damageCooldown > 0) return;
    this.damageCooldown = 0.35;
    this.lastImpactTime = performance.now() * 0.001;
    sound.playCrash(impactSpeed);
    const severity = Math.min(70, (impactSpeed - 6.5) * 3.4);

    // Front impact
    if (localDirZ > 0.35) {
      this._damagePart('frontBumper', severity * 1.15, particles);
      this._damagePart('hood', severity * 0.75, particles);
      this._damagePart('headlights', severity * 0.9, particles);
      if (severity > 24) this._damagePart('windshield', severity * 0.65, particles);
      if (severity > 30) this.engineHealth = Math.max(0, this.engineHealth - severity * 0.45);
    } else if (localDirZ < -0.35) {
      // Rear impact
      this._damagePart('rearBumper', severity * 1.2, particles);
    } else if (localDirX < 0) {
      // Left side impact
      this._damagePart('leftDoor', severity * 1.1, particles);
      this._damagePart('wheels', severity * 0.65, particles);
    } else {
      // Right side impact
      this._damagePart('rightDoor', severity * 1.1, particles);
      this._damagePart('wheels', severity * 0.65, particles);
    }

    if (this.engineHealth <= 15) this.engineDamaged = true;

    // Emit impact sparks
    if (particles) {
      for (let i = 0; i < 6; i++) {
        particles.emit(
          this.pos.x + (Math.random() - 0.5) * 1.5,
          this.pos.y + 0.8,
          this.pos.z + (Math.random() - 0.5) * 1.5,
          (Math.random() - 0.5) * 6,
          2.5 + Math.random() * 3,
          (Math.random() - 0.5) * 6,
          0xfde047,
          0.55,
          0.45
        );
      }
    }
  }

  _damagePart(key, amount, particles) {
    const part = this.parts[key];
    if (!part || part.detached) return;
    part.hp = Math.max(0, part.hp - amount);

    const mesh = this.partMeshes[key];
    if (key === 'frontBumper' && mesh) {
      mesh.rotation.z = (1 - part.hp / 100) * 0.22;
      if (part.hp <= 0) this._detachPart(key, mesh, new THREE.Vector3(this.preset.width, 0.25, 0.28), 0x1f2937, particles);
    } else if (key === 'rearBumper' && mesh) {
      mesh.rotation.z = -(1 - part.hp / 100) * 0.22;
      if (part.hp <= 0) this._detachPart(key, mesh, new THREE.Vector3(this.preset.width, 0.25, 0.25), 0x1f2937, particles);
    } else if (key === 'hood' && mesh) {
      mesh.rotation.x = -(1 - part.hp / 100) * 0.32;
      if (part.hp <= 0) this._detachPart(key, mesh, new THREE.Vector3(this.preset.width * 0.85, 0.14, 1.3), this.bodyMat.color.getHex(), particles);
    } else if (key === 'leftDoor' && this.leftDoorPivot) {
      this.leftDoorPivot.rotation.z = (1 - part.hp / 100) * 0.18;
      if (part.hp <= 0) this._detachPart(key, this.leftDoorPivot, new THREE.Vector3(0.16, 0.65, 1.4), this.bodyMat.color.getHex(), particles);
    } else if (key === 'rightDoor' && this.rightDoorPivot) {
      this.rightDoorPivot.rotation.z = -(1 - part.hp / 100) * 0.18;
      if (part.hp <= 0) this._detachPart(key, this.rightDoorPivot, new THREE.Vector3(0.16, 0.65, 1.4), this.bodyMat.color.getHex(), particles);
    } else if (key === 'windshield' && mesh) {
      if (part.hp <= 0) {
        part.detached = true;
        mesh.visible = false;
      } else if (part.hp < 65) {
        this.windshieldMat.color.setHex(0x94a3b8); // Cracked frosted look
        this.windshieldMat.opacity = 0.62;
      }
    } else if (key === 'headlights') {
      if (part.hp <= 0) {
        part.detached = true;
        this._applyLightVisuals();
      }
    }
  }

  _detachPart(key, obj, debrisSize, colorHex, particles) {
    this.parts[key].detached = true;
    obj.visible = false;
    if (particles) {
      const worldPos = new THREE.Vector3();
      obj.getWorldPosition(worldPos);
      const launchVel = this.vel.clone().multiplyScalar(0.55).add(
        new THREE.Vector3((Math.random() - 0.5) * 6, 4.5 + Math.random() * 3, (Math.random() - 0.5) * 6)
      );
      particles.spawnDebris(worldPos, launchVel, debrisSize, colorHex);
    }
  }

  _applyLightVisuals() {
    const broken = this.parts.headlights.detached;
    const mode = broken ? 0 : this.lightMode;
    this.headlightMat.emissiveIntensity = mode === 2 ? 3.4 : mode === 1 ? 2.1 : 0.06;
    for (const s of this.spotLights) {
      if (mode === 0) {
        s.intensity = 0;
      } else if (mode === 1) {
        s.intensity = 42;
        s.distance = 58;
        s.angle = Math.PI * 0.27;
      } else {
        // Fernlicht / High Beam!
        s.intensity = 82;
        s.distance = 110;
        s.angle = Math.PI * 0.34;
      }
    }
  }

  _buildMesh() {
    const p = this.preset;
    const bodyMat = new THREE.MeshStandardMaterial({
      color: p.color,
      roughness: p.style === 'gklasse' ? 0.42 : 0.24,
      metalness: p.style === 'gklasse' ? 0.28 : 0.5,
    });
    this.bodyMat = bodyMat;
    const darkMat = new THREE.MeshStandardMaterial({
      color: p.accent,
      roughness: 0.62,
      metalness: 0.28,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.18,
      metalness: 0.88,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.08,
      metalness: 0.9,
      transparent: true,
      opacity: 0.84,
    });
    this.windshieldMat = glassMat.clone();
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.85 });

    const chassisH = p.height * 0.48;
    const baseY = p.rideHeight;

    // Front engine bay & rear trunk
    const frontBlock = new THREE.Mesh(
      new THREE.BoxGeometry(p.width, chassisH, p.length * 0.34),
      bodyMat
    );
    frontBlock.position.set(0, baseY + chassisH / 2, p.length * 0.33);
    frontBlock.castShadow = true;
    frontBlock.receiveShadow = true;
    this.bodyGroup.add(frontBlock);

    // Destructible Hood (Motorhaube) sitting on top of front engine bay
    const hoodPivot = new THREE.Group();
    hoodPivot.position.set(0, baseY + chassisH + 0.04, p.length * 0.16);
    const hoodMesh = new THREE.Mesh(
      new THREE.BoxGeometry(p.width * 0.88, 0.1, p.length * 0.33),
      bodyMat
    );
    hoodMesh.position.set(0, 0, p.length * 0.165);
    hoodMesh.castShadow = true;
    hoodPivot.add(hoodMesh);
    this.bodyGroup.add(hoodPivot);
    this.partMeshes.hood = hoodPivot;

    const rearBlock = new THREE.Mesh(
      new THREE.BoxGeometry(p.width, chassisH, p.length * 0.31),
      bodyMat
    );
    rearBlock.position.set(0, baseY + chassisH / 2, -p.length * 0.345);
    rearBlock.castShadow = true;
    rearBlock.receiveShadow = true;
    this.bodyGroup.add(rearBlock);

    // Floor pan, seats, steering wheel & dashboard
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(p.width * 0.92, 0.16, p.length * 0.44),
      darkMat
    );
    floor.position.set(0, baseY + 0.08, 0);
    this.bodyGroup.add(floor);

    for (const sx of [-0.45, 0.45]) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.66, 0.5), seatMat);
      seat.position.set(sx, baseY + 0.48, -0.15);
      this.bodyGroup.add(seat);
    }
    const dash = new THREE.Mesh(new THREE.BoxGeometry(p.width * 0.82, 0.36, 0.36), darkMat);
    dash.position.set(0, baseY + 0.52, 0.55);
    this.bodyGroup.add(dash);

    // 3D Steering Wheel on driver side (+X is left when facing +Z) for Cockpit Camera!
    const swGroup = new THREE.Group();
    swGroup.position.set(0.42, baseY + 0.72, 0.34);
    swGroup.rotation.x = 0.32;
    const swRim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.028, 8, 18), darkMat);
    const swSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.032, 0.03), chromeMat);
    const swHub = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 10), darkMat);
    swHub.rotation.x = Math.PI / 2;
    swGroup.add(swRim, swSpoke, swHub);
    this.bodyGroup.add(swGroup);
    this.steeringWheel = swGroup;

    // Destructible Front Bumper
    const frontBumper = new THREE.Mesh(
      new THREE.BoxGeometry(p.width + 0.08, p.style === 'gklasse' ? 0.34 : 0.24, 0.26),
      p.style === 'mklasse' ? chromeMat : darkMat
    );
    frontBumper.position.set(0, baseY + 0.15, p.length / 2 + 0.07);
    frontBumper.castShadow = true;
    this.bodyGroup.add(frontBumper);
    this.partMeshes.frontBumper = frontBumper;

    // Front Grille (Mercedes-style star bar for G/A/M-Klasse!)
    const grille = new THREE.Mesh(
      new THREE.BoxGeometry(p.width * 0.54, chassisH * 0.52, 0.08),
      darkMat
    );
    grille.position.set(0, baseY + chassisH * 0.62, p.length / 2 + 0.03);
    this.bodyGroup.add(grille);
    if (p.style === 'gklasse' || p.style === 'aklasse' || p.style === 'mklasse') {
      const chromeBar = new THREE.Mesh(new THREE.BoxGeometry(p.width * 0.5, 0.07, 0.11), chromeMat);
      chromeBar.position.set(0, baseY + chassisH * 0.62, p.length / 2 + 0.04);
      const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12), chromeMat);
      emblem.rotation.x = Math.PI / 2;
      emblem.position.set(0, baseY + chassisH * 0.62, p.length / 2 + 0.06);
      this.bodyGroup.add(chromeBar, emblem);
    }

    // Destructible Rear Bumper + Exhausts
    const rearBumper = new THREE.Mesh(
      new THREE.BoxGeometry(p.width + 0.08, 0.25, 0.24),
      darkMat
    );
    rearBumper.position.set(0, baseY + 0.15, -p.length / 2 - 0.06);
    rearBumper.castShadow = true;
    this.bodyGroup.add(rearBumper);
    this.partMeshes.rearBumper = rearBumper;

    for (const sx of [-0.46, 0.46]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.34, 8), chromeMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(sx, baseY + 0.12, -p.length / 2 - 0.14);
      this.bodyGroup.add(pipe);
    }

    // Destructible Hinged Left & Right Doors with side mirrors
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
    this.partMeshes.leftDoor = this.leftDoorPivot;

    this.rightDoorPivot = new THREE.Group();
    this.rightDoorPivot.position.set(p.width / 2, baseY + doorH / 2, hingeZ);
    const rDoor = new THREE.Mesh(new THREE.BoxGeometry(0.14, doorH, doorLen), bodyMat);
    rDoor.position.set(-0.05, 0, -doorLen / 2);
    rDoor.castShadow = true;
    const rMirror = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.14), darkMat);
    rMirror.position.set(0.1, doorH * 0.48, -0.2);
    this.rightDoorPivot.add(rDoor, rMirror);
    this.bodyGroup.add(this.rightDoorPivot);
    this.partMeshes.rightDoor = this.rightDoorPivot;

    // Cabin, Roof, Windshield & Model-Specific Styling!
    const isBoxy = p.style === 'gklasse';
    const isHatch = p.style === 'aklasse';
    const isSport = p.style === 'sportwagen';
    const cabLen = isBoxy ? p.length * 0.64 : isHatch ? p.length * 0.56 : isSport ? p.length * 0.44 : p.length * 0.56;
    const cabH = isBoxy ? 0.86 : isSport ? 0.52 : p.height * 0.48;
    const cabZ = isBoxy ? -0.26 : isHatch ? -0.24 : -0.2;

    const roofPanel = new THREE.Mesh(
      new THREE.BoxGeometry(p.width * (isBoxy ? 0.92 : 0.84), 0.12, cabLen * (isBoxy ? 0.95 : 0.78)),
      bodyMat
    );
    roofPanel.position.set(0, baseY + chassisH + cabH, cabZ);
    roofPanel.castShadow = true;
    this.bodyGroup.add(roofPanel);

    // Destructible Windshield
    const wind = new THREE.Mesh(
      new THREE.BoxGeometry(p.width * (isBoxy ? 0.88 : 0.82), cabH * 0.92, 0.09),
      this.windshieldMat
    );
    wind.position.set(0, baseY + chassisH + cabH * 0.48, cabZ + cabLen * (isBoxy ? 0.47 : 0.43));
    wind.rotation.x = isBoxy ? -0.1 : isSport ? -0.58 : -0.42;
    this.bodyGroup.add(wind);
    this.partMeshes.windshield = wind;

    // 2 Animated Windshield Wipers (active when raining!)
    for (const wx of [-0.36, 0.36]) {
      const wpPivot = new THREE.Group();
      wpPivot.position.set(wx, baseY + chassisH + 0.06, cabZ + cabLen * (isBoxy ? 0.5 : 0.49));
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.55, 0.03), darkMat);
      blade.position.set(0, 0.26, 0.02);
      wpPivot.add(blade);
      wpPivot.rotation.z = 0.65;
      this.bodyGroup.add(wpPivot);
      this.wipers.push(wpPivot);
    }

    const rearWin = new THREE.Mesh(
      new THREE.BoxGeometry(p.width * 0.8, cabH * 0.86, 0.09),
      glassMat
    );
    rearWin.position.set(0, baseY + chassisH + cabH * 0.48, cabZ - cabLen * 0.45);
    rearWin.rotation.x = isBoxy ? 0.04 : isHatch ? 0.22 : isSport ? 0.54 : 0.24;
    this.bodyGroup.add(rearWin);

    for (const sx of [-p.width * 0.41, p.width * 0.41]) {
      const rp = new THREE.Mesh(new THREE.BoxGeometry(0.13, cabH, 0.18), bodyMat);
      rp.position.set(sx, baseY + chassisH + cabH * 0.5, cabZ - cabLen * 0.38);
      this.bodyGroup.add(rp);
    }

    // Model-specific iconic extras
    if (isSport) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.03, p.length * 0.92), chromeMat);
      stripe.position.set(0, baseY + chassisH + 0.06, 0);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(p.width * 1.0, 0.09, 0.42), darkMat);
      wing.position.set(0, baseY + chassisH + 0.42, -p.length * 0.46);
      this.bodyGroup.add(stripe, wing);
    } else if (isBoxy) {
      // G-Klasse: Front bullbar, roof rack, and rear-mounted spare tire!
      const bullbar = new THREE.Mesh(new THREE.BoxGeometry(p.width * 0.82, 0.52, 0.14), darkMat);
      bullbar.position.set(0, baseY + chassisH * 0.56, p.length / 2 + 0.2);
      const rack = new THREE.Mesh(new THREE.BoxGeometry(p.width * 0.86, 0.16, cabLen * 0.88), darkMat);
      rack.position.set(0, baseY + chassisH + cabH + 0.14, cabZ);
      const spareTire = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.28, 14), darkMat);
      spareTire.rotation.x = Math.PI / 2;
      spareTire.position.set(0, baseY + chassisH + 0.15, -p.length / 2 - 0.18);
      this.bodyGroup.add(bullbar, rack, spareTire);
    } else if (p.style === 'suv' || p.style === 'mklasse') {
      // Roof rails + luxury side steps for M-Klasse
      for (const sx of [-p.width * 0.36, p.width * 0.36]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, cabLen * 0.72), chromeMat);
        rail.position.set(sx, baseY + chassisH + cabH + 0.1, cabZ);
        this.bodyGroup.add(rail);
      }
      if (p.style === 'mklasse') {
        for (const sx of [-p.width * 0.52, p.width * 0.52]) {
          const step = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, p.length * 0.42), chromeMat);
          step.position.set(sx, baseY + 0.06, 0);
          this.bodyGroup.add(step);
        }
      }
    }

    // === COMPLETE LIGHTING SYSTEM ===
    // 1. Headlights (Circular retro for G-Klasse, sleek rectangular for others)
    this.headlightMat = new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfef08a,
      emissiveIntensity: 0.08,
    });
    const hlGeo = isBoxy
      ? new THREE.CylinderGeometry(0.18, 0.18, 0.1, 12)
      : new THREE.BoxGeometry(0.46, 0.2, 0.1);
    if (isBoxy) hlGeo.rotateX(Math.PI / 2);

    for (const sx of [-p.width * 0.36, p.width * 0.36]) {
      const hl = new THREE.Mesh(hlGeo, this.headlightMat);
      hl.position.set(sx, baseY + chassisH * 0.66, p.length / 2 + 0.04);
      this.bodyGroup.add(hl);
    }

    const spot = new THREE.SpotLight(0xfff6cc, 0, 62, Math.PI * 0.28, 0.45, 1.3);
    spot.position.set(0, baseY + chassisH * 0.8, p.length / 2 + 0.25);
    const target = new THREE.Object3D();
    target.position.set(0, -0.4, p.length / 2 + 26);
    this.bodyGroup.add(spot, target);
    spot.target = target;
    this.spotLights.push(spot);

    // 2. Taillights & Brake lights (-Z rear)
    this.brakeLightMat = new THREE.MeshStandardMaterial({
      color: 0x7f1d1d,
      emissive: 0xef4444,
      emissiveIntensity: 0.1,
    });
    const rlGeo = new THREE.BoxGeometry(0.48, 0.2, 0.1);
    for (const sx of [-p.width * 0.35, p.width * 0.35]) {
      const bl = new THREE.Mesh(rlGeo, this.brakeLightMat);
      bl.position.set(sx, baseY + chassisH * 0.66, -p.length / 2 - 0.04);
      this.bodyGroup.add(bl);
    }

    // 3. Front & Rear Amber Blinkers (Left & Right)
    const lBlinkMat = new THREE.MeshStandardMaterial({
      color: 0xb45309,
      emissive: 0xf59e0b,
      emissiveIntensity: 0,
    });
    const rBlinkMat = lBlinkMat.clone();
    this.leftBlinkerMats.push(lBlinkMat);
    this.rightBlinkerMats.push(rBlinkMat);

    const blinkGeo = new THREE.BoxGeometry(0.18, 0.16, 0.12);
    for (const sz of [p.length / 2 + 0.03, -p.length / 2 - 0.03]) {
      const lb = new THREE.Mesh(blinkGeo, lBlinkMat);
      lb.position.set(-p.width * 0.46, baseY + chassisH * 0.66, sz);
      const rb = new THREE.Mesh(blinkGeo, rBlinkMat);
      rb.position.set(p.width * 0.46, baseY + chassisH * 0.66, sz);
      this.bodyGroup.add(lb, rb);
    }

    // 4 Independent Suspension Wheels
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.22 });
    const rimAccentMat = new THREE.MeshStandardMaterial({ color: 0xef4444, metalness: 0.7, roughness: 0.25 });
    const wGeo = new THREE.CylinderGeometry(p.wheelRadius, p.wheelRadius, 0.4, 16);
    wGeo.rotateZ(Math.PI / 2);
    const rGeo = new THREE.CylinderGeometry(p.wheelRadius * 0.6, p.wheelRadius * 0.6, 0.42, 10);
    rGeo.rotateZ(Math.PI / 2);
    const accentGeo = new THREE.TorusGeometry(p.wheelRadius * 0.48, 0.04, 6, 12);
    accentGeo.rotateY(Math.PI / 2);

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
      const rimAccent = new THREE.Mesh(accentGeo, rimAccentMat);
      rimAccent.position.x = Math.sign(wc.x) * 0.21;
      rimAccent.visible = false;
      wheel.add(tire, rim, rimAccent);
      pivot.add(wheel);
      this.group.add(pivot);
      this.wheelEntries.push({
        pivot,
        wheel,
        rimMat,
        rimAccentMesh: rimAccent,
        x: wc.x,
        z: wc.z,
        front: wc.front,
        currentY: p.wheelRadius,
      });
    }
  }

  resetUpright() {
    this.vel.set(0, 0, 0);
    this.velY = 0;
    this.speed = 0;
    this.pos.y = getTerrainHeight(this.pos.x, this.pos.z);
  }

  update(dt, input, isControlled, particles, otherVehicles, nightFactor = 0, nowSec = 0, isRaining = false) {
    if (!this.owned) return null;
    const p = this.preset;
    const surf = getSurfaceInfo(this.pos.x, this.pos.z);
    if (this.damageCooldown > 0) this.damageCooldown -= dt;

    // Animate 3D steering wheel & windshield wipers
    if (this.steeringWheel) {
      this.steeringWheel.rotation.z = this.steerAngle * 3.8;
    }
    if (this.wipers.length) {
      const targetAngle = isRaining ? Math.sin(nowSec * 5.2) * 0.72 : 0.78;
      for (const wp of this.wipers) {
        wp.rotation.z = THREE.MathUtils.lerp(wp.rotation.z, targetAngle, Math.min(1, dt * 10));
      }
    }

    // Auto low-beam headlights at night unless user manually toggled
    if (isControlled && !this.manualLightOverride) {
      const wantAuto = nightFactor > 0.55 ? 1 : 0;
      if (this.lightMode !== wantAuto) this.setLightMode(wantAuto);
    }

    // Blinker rhythm (~2 Hz)
    const blinkOn = Math.floor(nowSec * 3.8) % 2 === 0;
    const lOn = blinkOn && (this.blinkerMode === 'left' || this.blinkerMode === 'hazard');
    const rOn = blinkOn && (this.blinkerMode === 'right' || this.blinkerMode === 'hazard');
    for (const m of this.leftBlinkerMats) m.emissiveIntensity = lOn ? 3.2 : 0;
    for (const m of this.rightBlinkerMats) m.emissiveIntensity = rOn ? 3.2 : 0;

    // Water engine damage (reuse already-computed surf.waterDepth)
    const waterDepth = surf.waterDepth;
    if (waterDepth > 0.6) {
      this.engineHealth = Math.max(0, this.engineHealth - dt * 36);
      if (this.engineHealth <= 0) this.engineDamaged = true;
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
    } else if ((this.engineDamaged || this.engineHealth < 45) && particles && Math.random() < 0.35) {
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
    if (this.leftDoorPivot && !this.parts.leftDoor.detached) {
      this.leftDoorPivot.rotation.y = -this.doorAnim * 1.15;
    }
    if (this.rightDoorPivot && !this.parts.rightDoor.detached) {
      this.rightDoorPivot.rotation.y = this.doorAnim * 1.15;
    }

    // Surface + Drivetrain (RWD/FWD/AWD) + Upgrade + Wheel Damage + Rain physics modifiers
    const u = this.upgradeStats;
    const drive = p.drivetrain || 'AWD';

    // Dynamic tire grip based on surface + rain weather + drivetrain
    let rainGripMult = 1.0;
    let rainAccelMult = 1.0;
    if (isRaining) {
      if (drive === 'AWD') {
        rainGripMult = 0.88;
        rainAccelMult = 0.94;
      } else if (drive === 'FWD') {
        rainGripMult = 0.80;
        rainAccelMult = 0.88;
      } else {
        // RWD is noticeably livelier / more slippery on wet asphalt
        rainGripMult = 0.72;
        rainAccelMult = 0.85;
      }
    }

    const wheelHealthFactor = 0.55 + 0.45 * (this.parts.wheels.hp / 100);
    const effMudRes = Math.min(0.98, p.mudResistance + u.mudBonus + (drive === 'AWD' ? 0.14 : 0));
    const effSandBonus = p.sandBonus + u.sandBonus + (drive === 'AWD' ? 0.08 : 0);
    let maxSpeedMult = surf.maxSpeedMult * wheelHealthFactor;
    let drag = surf.drag;
    let lateralGrip = surf.lateralGrip * p.gripMult * wheelHealthFactor * rainGripMult * (1 + (u.handlingMult - 1) * 0.5);
    let longGrip = surf.grip * rainAccelMult;

    if (surf.isMud) {
      maxSpeedMult = THREE.MathUtils.lerp(surf.maxSpeedMult, 0.96, effMudRes) * wheelHealthFactor;
      drag = THREE.MathUtils.lerp(surf.drag, 0.1, effMudRes);
      lateralGrip = THREE.MathUtils.lerp(surf.lateralGrip, 0.85, effMudRes) * wheelHealthFactor * (isRaining ? 0.88 : 1.0);
      longGrip = THREE.MathUtils.lerp(0.45, 0.95, effMudRes);
    } else if (surf.isSand) {
      maxSpeedMult = Math.min(1.12, surf.maxSpeedMult + effSandBonus) * wheelHealthFactor;
      longGrip *= drive === 'AWD' ? 1.05 : 0.88;
    }

    const forward = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    let forwardSpeed = this.vel.dot(forward);
    let lateralSpeed = this.vel.dot(right);

    let throttle = 0;
    let steerInput = 0;
    let handbrake = false;
    let wantBoost = false;

    if (isControlled && input) {
      if (input.forward) throttle += 1;
      if (input.backward) throttle -= 1;
      if (input.left) steerInput += 1;
      if (input.right) steerInput -= 1;
      handbrake = input.handbrake;
      wantBoost = input.boost;
    }

    // Stall if out of fuel or engine damaged!
    const outOfFuel = this.fuel <= 0;
    if (this.engineDamaged || outOfFuel) {
      throttle = 0;
      wantBoost = false;
    }

    // === TURBO-BOOST WITH COOLDOWN ===
    const cooldownDuration = Math.max(1.8, 4.0 - u.boostBonus * 8.0);
    this.boostCooldownMax = cooldownDuration;
    if (this.boostCooldown > 0) {
      this.boostCooldown = Math.max(0, this.boostCooldown - dt);
    }

    let boost = false;
    if (wantBoost && throttle > 0 && this.boostCooldown <= 0 && this.boostCharge > 0.04) {
      boost = true;
      const drainRate = Math.max(0.24, 0.42 - u.boostBonus * 0.55); // ~2.4s to 4.1s full burst
      this.boostCharge = Math.max(0, this.boostCharge - drainRate * dt);
      if (this.boostCharge <= 0.01) {
        this.boostCharge = 0;
        this.boostCooldown = cooldownDuration;
      }
    } else {
      // Trigger short cooldown if player stopped boosting with low charge
      if (this.isBoosting && this.boostCharge < 0.35 && this.boostCooldown <= 0) {
        this.boostCooldown = cooldownDuration * 0.65;
      }
      const rechargeRate = this.boostCooldown > 0 ? 0.16 : 0.28 + u.boostBonus * 0.6;
      this.boostCharge = Math.min(1, this.boostCharge + rechargeRate * dt);
    }
    this.isBoosting = boost;

    // Fuel consumption when controlled & driving
    if (isControlled && !outOfFuel && !this.engineDamaged) {
      const burn =
        p.fuelBurnRate *
        (0.06 + Math.abs(throttle) * 0.72 + (boost && throttle !== 0 ? 0.65 : 0)) *
        dt;
      this.fuel = Math.max(0, this.fuel - burn);
    }

    // Subtle steering pull if wheels are heavily damaged
    if (this.parts.wheels.hp < 50 && Math.abs(forwardSpeed) > 6) {
      steerInput += 0.12 * (1 - this.parts.wheels.hp / 50);
    }

    // Drivetrain-specific handling & traction dynamics:
    // - RWD: punchy launch (+10% accel), tail steps out under throttle in corners (fun drifting!)
    // - FWD: mild understeer under full throttle in sharp turns, stable exit
    // - AWD: high corner-exit traction & balanced drift stability
    let driveAccelMult = 1.0;
    let driveTurnMult = 1.0;
    if (drive === 'RWD') {
      driveAccelMult = 1.1;
      if (throttle > 0 && Math.abs(steerInput) > 0.15 && forwardSpeed > 10) {
        lateralGrip *= isRaining ? 0.68 : 0.78;
        driveTurnMult = 1.14;
      }
    } else if (drive === 'FWD') {
      driveAccelMult = 0.98;
      if (throttle > 0 && Math.abs(steerInput) > 0.15 && forwardSpeed > 14) {
        // Slight understeer under full throttle on front wheels
        driveTurnMult = 0.86;
        lateralGrip *= 1.06;
      }
    } else {
      // AWD: strong corner-exit grip & pull
      driveAccelMult = 1.06;
      if (throttle > 0 && Math.abs(steerInput) > 0.15) {
        lateralGrip *= 1.12;
        driveTurnMult = 1.03;
      }
    }

    const boostSpeedMult = boost ? 1.24 + u.boostBonus : 1.0;
    const topSpeed = p.maxSpeed * u.speedMult * maxSpeedMult * boostSpeedMult;
    const accelRate = p.accel * u.accelMult * driveAccelMult * longGrip * (boost ? 1.45 + u.boostBonus : 1.0);
    const brakeRate = p.brake * u.handlingMult * (isRaining ? 0.86 : 1.0);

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
      lateralGrip *= drive === 'RWD' ? 0.28 : 0.35;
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
    this.yaw += steerInput * p.turnSpeed * driveTurnMult * u.handlingMult * speedFactor * highSpeedDamp * dirSign * dt;

    forward.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    const latDamp = Math.exp(-lateralGrip * 9.2 * dt);
    lateralSpeed *= latDamp;
    this.lateralSpeed = lateralSpeed;

    this.vel.copy(forward).multiplyScalar(forwardSpeed).addScaledVector(right, lateralSpeed);
    this.speed = forwardSpeed;

    const prevX = this.pos.x;
    const prevZ = this.pos.z;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;

    // Static world collision + localized part damage
    const preHitSpeed = this.vel.length();
    const hitStatic = resolveCollisions(this.pos, this.collisionRadius);
    if (hitStatic) {
      const pushX = this.pos.x - (prevX + this.vel.x * dt);
      const pushZ = this.pos.z - (prevZ + this.vel.z * dt);
      const pLen = Math.hypot(pushX, pushZ) || 1;
      const hitDirX = -pushX / pLen;
      const hitDirZ = -pushZ / pLen;
      const localX = hitDirX * right.x + hitDirZ * right.z;
      const localZ = hitDirX * forward.x + hitDirZ * forward.z;
      this.applyImpactDamage(preHitSpeed, localX, localZ, particles);
      this.vel.multiplyScalar(0.42);
    }

    // Vehicle-to-vehicle collisions + damage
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

          const relSpeed = this.vel.clone().sub(other.vel).length();
          if (relSpeed > 8) {
            const localX = -nx * right.x - nz * right.z;
            const localZ = -nx * forward.x - nz * forward.z;
            this.applyImpactDamage(relSpeed, localX, localZ, particles);
          }
          this.vel.multiplyScalar(0.58);
        }
      }
    }

    // === INDEPENDENT 4-WHEEL SUSPENSION PHYSICS ===
    const h0 = getTerrainHeight(
      this.pos.x + right.x * this.wheelEntries[0].x + forward.x * this.wheelEntries[0].z,
      this.pos.z + right.z * this.wheelEntries[0].x + forward.z * this.wheelEntries[0].z
    );
    const h1 = getTerrainHeight(
      this.pos.x + right.x * this.wheelEntries[1].x + forward.x * this.wheelEntries[1].z,
      this.pos.z + right.z * this.wheelEntries[1].x + forward.z * this.wheelEntries[1].z
    );
    const h2 = getTerrainHeight(
      this.pos.x + right.x * this.wheelEntries[2].x + forward.x * this.wheelEntries[2].z,
      this.pos.z + right.z * this.wheelEntries[2].x + forward.z * this.wheelEntries[2].z
    );
    const h3 = getTerrainHeight(
      this.pos.x + right.x * this.wheelEntries[3].x + forward.x * this.wheelEntries[3].z,
      this.pos.z + right.z * this.wheelEntries[3].x + forward.z * this.wheelEntries[3].z
    );
    const wheelGroundHeights = [h0, h1, h2, h3];
    const minWheelH = Math.min(h0, h1, h2, h3);
    const supportY = (h0 + h1 + h2 + h3 - minWheelH) / 3;

    if (this.pos.y > supportY + 0.06 || this.velY > 0.5) {
      this.velY -= 22 * dt;
      this.pos.y += this.velY * dt;
      this.isAirborne = this.pos.y > supportY + 0.45;
      if (this.pos.y < supportY) {
        this.pos.y = supportY;
        this.velY = 0;
        this.isAirborne = false;
      }
    } else {
      this.pos.y = THREE.MathUtils.lerp(this.pos.y, supportY, Math.min(1, dt * 16));
      this.velY = 0;
      this.isAirborne = false;
    }

    const clampH = (h) => THREE.MathUtils.clamp(h, this.pos.y - 0.65, this.pos.y + 0.45);
    const cFL = clampH(wheelGroundHeights[0]);
    const cFR = clampH(wheelGroundHeights[1]);
    const cRL = clampH(wheelGroundHeights[2]);
    const cRR = clampH(wheelGroundHeights[3]);

    const cornerRoll = THREE.MathUtils.clamp(
      -steerInput * Math.min(1, Math.abs(forwardSpeed) / 28) * 0.075 * p.cogRoll,
      -0.14,
      0.14
    );
    const pitch = Math.atan2((cRL + cRR) * 0.5 - (cFL + cFR) * 0.5, p.length * 0.64);
    const roll = Math.atan2((cFL + cRL) * 0.5 - (cFR + cRR) * 0.5, p.width) + cornerRoll;

    this.group.position.copy(this.pos);
    this.group.rotation.order = 'YXZ';
    this.group.rotation.y = this.yaw;
    this.group.rotation.x = THREE.MathUtils.lerp(this.group.rotation.x, pitch, Math.min(1, dt * 11));
    this.group.rotation.z = THREE.MathUtils.lerp(this.group.rotation.z, roll, Math.min(1, dt * 11));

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

    // Taillights & Brake lights glow
    this.brakeLightMat.emissiveIntensity = this.isBraking ? 2.5 : this.lightMode > 0 ? 0.7 : 0.1;

    // Particles (including blue turbo boost flame!)
    if (particles && boost && Math.random() < 0.85) {
      const bx = this.pos.x - forward.x * (p.length * 0.52);
      const bz = this.pos.z - forward.z * (p.length * 0.52);
      particles.emit(
        bx + (Math.random() - 0.5) * 0.4,
        this.pos.y + p.rideHeight + 0.15,
        bz + (Math.random() - 0.5) * 0.4,
        -forward.x * 6,
        0.4,
        -forward.z * 6,
        Math.random() > 0.4 ? 0x38bdf8 : 0xf97316,
        0.75,
        0.25,
        false
      );
    }

    if (particles && Math.abs(forwardSpeed) > 4) {
      const drifting = Math.abs(lateralSpeed) > 3.2 || handbrake;
      if (surf.waterDepth > 0.15 && Math.random() < 0.7) {
        this._emitRearWheelParticle(particles, forward, right, 0xbae6fd, 1.0, 0.5);
      } else if (surf.isMud && Math.random() < 0.65) {
        this._emitRearWheelParticle(particles, forward, right, 0x4a3018, 0.9, 0.55);
      } else if (surf.isSand && (Math.random() < 0.45 || drifting)) {
        this._emitRearWheelParticle(particles, forward, right, 0xd9b36c, 1.1, 0.7);
      } else if (drifting && Math.random() < 0.6) {
        this._emitRearWheelParticle(particles, forward, right, isRaining ? 0x94a3b8 : 0xe2e8f0, 0.85, 0.5);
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
