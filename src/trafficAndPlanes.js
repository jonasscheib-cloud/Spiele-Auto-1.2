import * as THREE from 'three';
import {
  HIGHWAY_EXTENT,
  CONNECTOR_EXTENT,
  VILLAGE_ROAD_Z,
  RUNWAY,
  RUNWAY_LENGTH,
  RUNWAY_DIR_X,
  RUNWAY_DIR_Z,
  RUNWAY_PERP_X,
  RUNWAY_PERP_Z,
  getTerrainHeight,
} from './worldData.js';

export class TrafficAndPlanes {
  constructor(scene) {
    this.traffic = [];
    this.planes = [];
    this._spawnHighwayTraffic(scene);
    this._spawnConnectorTraffic(scene);
    this._spawnVillageTraffic(scene);
    this._spawnCityTraffic(scene);
    this._spawnPlanes(scene);
  }

  _buildSimpleCar(colorHex, isVan = false) {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.4, metalness: 0.3 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.8 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });

    const len = isVan ? 4.6 : 4.2;
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.72, len), bodyMat);
    base.position.y = 0.7;
    base.castShadow = true;
    g.add(base);

    const cabH = isVan ? 0.92 : 0.62;
    const cabL = isVan ? 3.1 : 2.2;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.78, cabH, cabL), bodyMat);
    cab.position.set(0, 1.06 + cabH * 0.45, isVan ? -0.35 : -0.15);
    cab.castShadow = true;
    g.add(cab);

    const win = new THREE.Mesh(new THREE.BoxGeometry(1.81, cabH * 0.65, cabL - 0.2), glassMat);
    win.position.set(0, 1.08 + cabH * 0.45, isVan ? -0.35 : -0.15);
    g.add(win);

    // Per-car Headlights (+Z) & Taillights/Brakelights (-Z)
    const hlMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 0.2 });
    const tlMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0xef4444, emissiveIntensity: 0.3 });

    const lightGeo = new THREE.BoxGeometry(0.36, 0.18, 0.08);
    for (const sx of [-0.65, 0.65]) {
      const hl = new THREE.Mesh(lightGeo, hlMat);
      hl.position.set(sx, 0.78, len / 2 + 0.02);
      g.add(hl);
      const tl = new THREE.Mesh(lightGeo, tlMat);
      tl.position.set(sx, 0.78, -len / 2 - 0.02);
      g.add(tl);
    }

    const wGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.32, 10);
    wGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [[-1.0, 1.3], [1.0, 1.3], [-1.0, -1.3], [1.0, -1.3]]) {
      const w = new THREE.Mesh(wGeo, wheelMat);
      w.position.set(wx, 0.38, wz);
      g.add(w);
    }
    return { mesh: g, hlMat, tlMat };
  }

  _spawnHighwayTraffic(scene) {
    const colors = [0xe2e8f0, 0x3b82f6, 0x10b981, 0xf97316, 0x8b5cf6, 0xef4444, 0x64748b, 0xeab308, 0x06b6d4];
    const lanes = [
      { z: 585.5, dir: 1, speed: 30 },
      { z: 590.0, dir: 1, speed: 22 },
      { z: 574.5, dir: -1, speed: 30 },
      { z: 570.0, dir: -1, speed: 22 },
    ];

    let ci = 0;
    for (const lane of lanes) {
      for (let i = 0; i < 5; i++) {
        const isVan = i % 2 === 1;
        const { mesh, hlMat, tlMat } = this._buildSimpleCar(colors[ci++ % colors.length], isVan);
        const x = -1140 + i * 260 + (Math.random() - 0.5) * 30;
        mesh.position.set(x, getTerrainHeight(x, lane.z), lane.z);
        mesh.rotation.y = lane.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        scene.add(mesh);
        this.traffic.push({
          type: 'highway',
          mesh,
          hlMat,
          tlMat,
          x,
          z: lane.z,
          yaw: lane.dir > 0 ? Math.PI / 2 : -Math.PI / 2,
          dir: lane.dir,
          baseSpeed: lane.speed + (Math.random() - 0.5) * 4,
          speed: lane.speed,
          braking: false,
        });
      }
    }
  }

  _spawnConnectorTraffic(scene) {
    const colors = [0xf8fafc, 0x14b8a6, 0xf59e0b, 0x6366f1, 0xef4444, 0x94a3b8];
    const lanes = [
      { x: 64.5, dir: 1, speed: 22 },
      { x: 55.5, dir: -1, speed: 22 },
    ];
    let ci = 0;
    for (const lane of lanes) {
      for (let i = 0; i < 3; i++) {
        const { mesh, hlMat, tlMat } = this._buildSimpleCar(colors[ci++ % colors.length], i === 1);
        const z = -1260 + i * 480;
        mesh.position.set(lane.x, getTerrainHeight(lane.x, z), z);
        mesh.rotation.y = lane.dir > 0 ? 0 : Math.PI;
        scene.add(mesh);
        this.traffic.push({
          type: 'connector',
          mesh,
          hlMat,
          tlMat,
          x: lane.x,
          z,
          yaw: lane.dir > 0 ? 0 : Math.PI,
          dir: lane.dir,
          baseSpeed: lane.speed + (Math.random() - 0.5) * 3,
          speed: lane.speed,
          braking: false,
        });
      }
    }
  }

  _spawnVillageTraffic(scene) {
    // Bridge & Small Resort Island scenic loop
    const colors = [0x84cc16, 0xfbbf24, 0x38bdf8, 0xe2e8f0];
    const waypoints = [
      [240, 160],
      [890, 730],
      [1140, 940],
      [1400, 720],
      [1140, 940],
      [880, 1150],
      [1140, 940],
      [890, 730],
    ];
    for (let i = 0; i < 4; i++) {
      const { mesh, hlMat, tlMat } = this._buildSimpleCar(colors[i % colors.length], i === 2);
      const wp = waypoints[i % waypoints.length];
      mesh.position.set(wp[0], getTerrainHeight(wp[0], wp[1]), wp[1]);
      scene.add(mesh);
      this.traffic.push({
        type: 'loop',
        mesh,
        hlMat,
        tlMat,
        x: wp[0],
        z: wp[1],
        yaw: 0,
        wpIdx: (i + 1) % waypoints.length,
        waypoints,
        baseSpeed: 18 + i * 1.5,
        speed: 18,
        braking: false,
      });
    }
  }

  _spawnCityTraffic(scene) {
    const colors = [0xf8fafc, 0x38bdf8, 0xfbbf24, 0x94a3b8, 0xf43f5e, 0x22c55e, 0xa855f7];
    const loops = [
      // Outer city avenue loop
      [
        [-280, -120],
        [-1120, -120],
        [-1120, -640],
        [-280, -640],
      ],
      // Inner downtown loop
      [
        [-560, -120],
        [-840, -120],
        [-840, -380],
        [-560, -380],
      ],
    ];
    let ci = 0;
    for (let li = 0; li < loops.length; li++) {
      const waypoints = loops[li];
      const count = li === 0 ? 5 : 3;
      for (let i = 0; i < count; i++) {
        const { mesh, hlMat, tlMat } = this._buildSimpleCar(colors[ci++ % colors.length], ci % 4 === 0);
        const wp = waypoints[i % waypoints.length];
        const nextWp = waypoints[(i + 1) % waypoints.length];
        const tFrac = (i * 0.27) % 0.8;
        const sx = THREE.MathUtils.lerp(wp[0], nextWp[0], tFrac);
        const sz = THREE.MathUtils.lerp(wp[1], nextWp[1], tFrac);
        mesh.position.set(sx, 0, sz);
        scene.add(mesh);
        this.traffic.push({
          type: 'loop',
          mesh,
          hlMat,
          tlMat,
          x: sx,
          z: sz,
          yaw: Math.atan2(nextWp[0] - sx, nextWp[1] - sz),
          wpIdx: (i + 1) % waypoints.length,
          waypoints,
          baseSpeed: 12.5 + (i % 3) * 1.8,
          speed: 12.5,
          braking: false,
        });
      }
    }
  }

  _buildAirplane(liveryColor) {
    const g = new THREE.Group();
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.25 });
    const accentMat = new THREE.MeshStandardMaterial({ color: liveryColor, roughness: 0.4, metalness: 0.25 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });

    const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.5, 22, 12), whiteMat);
    fuselage.rotation.z = Math.PI / 2;
    fuselage.position.y = 2.6;
    fuselage.castShadow = true;
    g.add(fuselage);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(1.6, 4.5, 12), whiteMat);
    nose.rotation.z = -Math.PI / 2;
    nose.position.set(13.2, 2.6, 0);
    g.add(nose);

    const cockpit = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 2.1), darkMat);
    cockpit.position.set(10.5, 3.3, 0);
    g.add(cockpit);

    const wings = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.35, 24), whiteMat);
    wings.position.set(1.0, 2.3, 0);
    wings.castShadow = true;
    g.add(wings);

    for (const sz of [-12, 12]) {
      const tip = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.8, 0.3), accentMat);
      tip.position.set(0.6, 3.1, sz);
      g.add(tip);
    }

    for (const sz of [-5.2, 5.2]) {
      const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 3.4, 10), darkMat);
      eng.rotation.z = Math.PI / 2;
      eng.position.set(1.8, 1.5, sz);
      g.add(eng);
    }

    const tailFin = new THREE.Mesh(new THREE.BoxGeometry(4.2, 5.2, 0.4), accentMat);
    tailFin.position.set(-9.5, 5.4, 0);
    g.add(tailFin);

    const hStab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.3, 9.5), whiteMat);
    hStab.position.set(-9.8, 3.1, 0);
    g.add(hStab);

    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.35, 6, 6), beaconMat);
    beacon.position.set(0, 4.3, 0);
    g.add(beacon);

    return { group: g, beacon };
  }

  _spawnPlanes(scene) {
    const p1 = this._buildAirplane(0x0284c7);
    scene.add(p1.group);
    this.planes.push({ ...p1, t: 0, cycleLen: 54 });

    const p2 = this._buildAirplane(0xdc2626);
    scene.add(p2.group);
    this.planes.push({ ...p2, t: 27, cycleLen: 54 });
  }

  _computeSafeSpeed(car, dirX, dirZ, playerPos, extraObstacles) {
    let desired = car.baseSpeed;
    let braking = false;

    const checkObstacle = (ox, oz, stopDist, slowDist) => {
      const dx = ox - car.x;
      const dz = oz - car.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.05 || dist > slowDist) return;
      const forwardDot = (dx * dirX + dz * dirZ) / dist;
      const lateralDist = Math.abs(dx * -dirZ + dz * dirX);
      if (forwardDot > 0.6 && lateralDist < 3.4) {
        braking = true;
        if (dist <= stopDist) {
          desired = 0;
        } else {
          const factor = (dist - stopDist) / (slowDist - stopDist);
          desired = Math.min(desired, car.baseSpeed * factor * 0.65);
        }
      }
    };

    if (playerPos) {
      checkObstacle(playerPos.x, playerPos.z, 8.5, 22);
    }

    for (const other of this.traffic) {
      if (other === car) continue;
      checkObstacle(other.x, other.z, 8.5, 20);
    }

    if (extraObstacles) {
      for (const ob of extraObstacles) {
        checkObstacle(ob.x, ob.z, 8.5, 18);
      }
    }

    car.braking = braking;
    return desired;
  }

  update(dt, nightFactor, playerPos, extraObstacles = []) {
    const hlI = 0.15 + nightFactor * 2.2;

    for (const car of this.traffic) {
      let dirX = Math.sin(car.yaw);
      let dirZ = Math.cos(car.yaw);

      if (car.type === 'highway') {
        dirX = car.dir;
        dirZ = 0;
        const targetSpd = this._computeSafeSpeed(car, dirX, dirZ, playerPos, extraObstacles);
        car.speed = THREE.MathUtils.lerp(car.speed, targetSpd, Math.min(1, dt * (targetSpd < car.speed ? 6.5 : 3.0)));
        car.x += car.dir * car.speed * dt;
        if (car.x > 220) car.x = -1260;
        if (car.x < -1260) car.x = 220;
        car.mesh.position.set(car.x, getTerrainHeight(car.x, car.z), car.z);
      } else if (car.type === 'connector') {
        dirX = 0;
        dirZ = car.dir;
        const targetSpd = this._computeSafeSpeed(car, dirX, dirZ, playerPos, extraObstacles);
        car.speed = THREE.MathUtils.lerp(car.speed, targetSpd, Math.min(1, dt * (targetSpd < car.speed ? 6.5 : 3.0)));
        car.z += car.dir * car.speed * dt;
        if (car.z > 110) car.z = -1440;
        if (car.z < -1440) car.z = 110;
        car.mesh.position.set(car.x, getTerrainHeight(car.x, car.z), car.z);
      } else {
        const target = car.waypoints[car.wpIdx];
        const dx = target[0] - car.x;
        const dz = target[1] - car.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 3.8) {
          car.wpIdx = (car.wpIdx + 1) % car.waypoints.length;
        } else {
          dirX = dx / dist;
          dirZ = dz / dist;
          const targetSpd = this._computeSafeSpeed(car, dirX, dirZ, playerPos, extraObstacles);
          car.speed = THREE.MathUtils.lerp(car.speed, targetSpd, Math.min(1, dt * (targetSpd < car.speed ? 6.5 : 3.2)));
          car.x += dirX * car.speed * dt;
          car.z += dirZ * car.speed * dt;
          const gy = Math.max(0, getTerrainHeight(car.x, car.z));
          car.mesh.position.set(car.x, gy, car.z);

          const desiredYaw = Math.atan2(dx, dz);
          let diff = desiredYaw - car.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          car.yaw += diff * Math.min(1, dt * 6.5);
          car.mesh.rotation.y = car.yaw;
        }
      }

      // Automatic headlights at dusk/night + brake lights when slowing/stopping
      car.hlMat.emissiveIntensity = hlI;
      car.tlMat.emissiveIntensity = (car.braking ? 2.2 : 0.25) + nightFactor * 1.2;
    }

    // Update Airplanes along Diagonal 1400m Runway (#20)
    const rwYaw = Math.atan2(-RUNWAY_DIR_Z, RUNWAY_DIR_X);
    const rwBaseY = RUNWAY.elevation ?? 3.1;
    for (const pl of this.planes) {
      pl.t = (pl.t + dt) % pl.cycleLen;
      const t = pl.t;

      let x = RUNWAY.x1;
      let y = rwBaseY;
      let z = RUNWAY.z1;
      let yaw = rwYaw;
      let pitch = 0;
      let roll = 0;

      if (t < 10) {
        const u = t / 10;
        const along = THREE.MathUtils.lerp(40, RUNWAY_LENGTH - 30, u * u);
        x = RUNWAY.x1 + RUNWAY_DIR_X * along;
        z = RUNWAY.z1 + RUNWAY_DIR_Z * along;
        y = rwBaseY + (u > 0.7 ? Math.pow((u - 0.7) / 0.3, 1.5) * 18 : 0);
        pitch = u > 0.66 ? 0.22 : 0;
        yaw = rwYaw;
      } else if (t < 42) {
        const u = (t - 10) / 32;
        const angle = -Math.PI / 2 + u * Math.PI * 2;
        const cx = 420;
        const cz = -580;
        const rx = 520;
        const rz = 420;
        x = cx + Math.cos(angle) * rx;
        z = cz + Math.sin(angle) * rz;
        const altCurve = Math.sin(u * Math.PI);
        y = rwBaseY + 18 + altCurve * 64;
        const tx = -Math.sin(angle) * rx;
        const tz = Math.cos(angle) * rz;
        yaw = Math.atan2(-tz, tx);
        roll = 0.28;
        pitch = Math.cos(u * Math.PI) * 0.14;
      } else {
        const u = (t - 42) / 12;
        if (u < 0.5) {
          const d = u / 0.5;
          const along = THREE.MathUtils.lerp(-180, 120, d);
          x = RUNWAY.x1 + RUNWAY_DIR_X * along;
          z = RUNWAY.z1 + RUNWAY_DIR_Z * along;
          y = rwBaseY + THREE.MathUtils.lerp(22, 0, d);
          pitch = -0.09 * (1 - d);
          yaw = rwYaw;
        } else {
          const d = (u - 0.5) / 0.5;
          const eased = 1 - (1 - d) * (1 - d);
          const along = THREE.MathUtils.lerp(120, 420, eased);
          x = RUNWAY.x1 + RUNWAY_DIR_X * along;
          z = RUNWAY.z1 + RUNWAY_DIR_Z * along;
          y = rwBaseY;
          pitch = 0;
          yaw = rwYaw;
        }
      }

      pl.group.position.set(x, y, z);
      pl.group.rotation.order = 'YXZ';
      pl.group.rotation.y = yaw;
      pl.group.rotation.z = pitch;
      pl.group.rotation.x = roll;
      pl.beacon.visible = Math.floor(t * 3) % 2 === 0;
    }
  }
}
