import * as THREE from 'three';
import { HIGHWAY_EXTENT, RUNWAY } from './worldData.js';

export class TrafficAndPlanes {
  constructor(scene) {
    this.traffic = [];
    this.planes = [];
    this.hlMats = [];
    this.tlMats = [];
    this._spawnHighwayTraffic(scene);
    this._spawnCityTraffic(scene);
    this._spawnPlanes(scene);
  }

  _buildSimpleCar(colorHex) {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.4, metalness: 0.3 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.8 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });

    const base = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.72, 4.2), bodyMat);
    base.position.y = 0.7;
    base.castShadow = true;
    g.add(base);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.62, 2.2), bodyMat);
    cab.position.set(0, 1.32, -0.15);
    cab.castShadow = true;
    g.add(cab);

    const win = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.42, 2.0), glassMat);
    win.position.set(0, 1.34, -0.15);
    g.add(win);

    // Headlights (+Z) & Taillights (-Z)
    const hlMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 0.2 });
    const tlMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0xef4444, emissiveIntensity: 0.3 });
    this.hlMats.push(hlMat);
    this.tlMats.push(tlMat);

    const lightGeo = new THREE.BoxGeometry(0.36, 0.18, 0.08);
    for (const sx of [-0.65, 0.65]) {
      const hl = new THREE.Mesh(lightGeo, hlMat);
      hl.position.set(sx, 0.78, 2.12);
      g.add(hl);
      const tl = new THREE.Mesh(lightGeo, tlMat);
      tl.position.set(sx, 0.78, -2.12);
      g.add(tl);
    }

    const wGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.32, 10);
    wGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [[-1.0, 1.3], [1.0, 1.3], [-1.0, -1.3], [1.0, -1.3]]) {
      const w = new THREE.Mesh(wGeo, wheelMat);
      w.position.set(wx, 0.38, wz);
      g.add(w);
    }
    return g;
  }

  _spawnHighwayTraffic(scene) {
    const colors = [0xe2e8f0, 0x3b82f6, 0x10b981, 0xf97316, 0x8b5cf6, 0xef4444, 0x64748b, 0xeab308];
    // 4 lanes on Autobahn:
    // Eastbound (+X): z = +3.5 (fast), z = +9.2 (normal)
    // Westbound (-X): z = -3.5 (fast), z = -9.2 (normal)
    const lanes = [
      { z: 3.5, dir: 1, speed: 34 },
      { z: 9.2, dir: 1, speed: 24 },
      { z: -3.5, dir: -1, speed: 34 },
      { z: -9.2, dir: -1, speed: 24 },
    ];

    let ci = 0;
    for (const lane of lanes) {
      for (let i = 0; i < 4; i++) {
        const mesh = this._buildSimpleCar(colors[ci++ % colors.length]);
        const x = -340 + i * 190 + (Math.random() - 0.5) * 45;
        mesh.position.set(x, 0, lane.z);
        mesh.rotation.y = lane.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        scene.add(mesh);
        this.traffic.push({
          type: 'highway',
          mesh,
          x,
          z: lane.z,
          dir: lane.dir,
          baseSpeed: lane.speed + (Math.random() - 0.5) * 4,
          speed: lane.speed,
        });
      }
    }
  }

  _spawnCityTraffic(scene) {
    const colors = [0xf8fafc, 0x38bdf8, 0xfbbf24, 0x94a3b8];
    // Simple square loop around city streets: x in [-270, -90], z in [-270, -90]
    const waypoints = [
      [-95, -95],
      [-285, -95],
      [-285, -285],
      [-95, -285],
    ];
    for (let i = 0; i < 4; i++) {
      const mesh = this._buildSimpleCar(colors[i % colors.length]);
      const wp = waypoints[i];
      mesh.position.set(wp[0], 0, wp[1]);
      scene.add(mesh);
      this.traffic.push({
        type: 'city',
        mesh,
        x: wp[0],
        z: wp[1],
        wpIdx: (i + 1) % waypoints.length,
        waypoints,
        baseSpeed: 13 + i * 1.5,
      });
    }
  }

  _buildAirplane(liveryColor) {
    const g = new THREE.Group();
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.25 });
    const accentMat = new THREE.MeshStandardMaterial({ color: liveryColor, roughness: 0.4, metalness: 0.25 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });

    // Fuselage (+X is forward for the airplane)
    const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.5, 22, 12), whiteMat);
    fuselage.rotation.z = Math.PI / 2;
    fuselage.position.y = 2.6;
    fuselage.castShadow = true;
    g.add(fuselage);

    // Nose cone
    const nose = new THREE.Mesh(new THREE.ConeGeometry(1.6, 4.5, 12), whiteMat);
    nose.rotation.z = -Math.PI / 2;
    nose.position.set(13.2, 2.6, 0);
    g.add(nose);

    // Cockpit window
    const cockpit = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 2.1), darkMat);
    cockpit.position.set(10.5, 3.3, 0);
    g.add(cockpit);

    // Main wings
    const wings = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.35, 24), whiteMat);
    wings.position.set(1.0, 2.3, 0);
    wings.castShadow = true;
    g.add(wings);

    // Wingtip accents
    for (const sz of [-12, 12]) {
      const tip = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.8, 0.3), accentMat);
      tip.position.set(0.6, 3.1, sz);
      g.add(tip);
    }

    // Engines under wings
    for (const sz of [-5.2, 5.2]) {
      const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 3.4, 10), darkMat);
      eng.rotation.z = Math.PI / 2;
      eng.position.set(1.8, 1.5, sz);
      g.add(eng);
    }

    // Tail fin & horizontal stabilizer
    const tailFin = new THREE.Mesh(new THREE.BoxGeometry(4.2, 5.2, 0.4), accentMat);
    tailFin.position.set(-9.5, 5.4, 0);
    g.add(tailFin);

    const hStab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.3, 9.5), whiteMat);
    hStab.position.set(-9.8, 3.1, 0);
    g.add(hStab);

    // Beacon light on top
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.35, 6, 6), beaconMat);
    beacon.position.set(0, 4.3, 0);
    g.add(beacon);

    return { group: g, beacon };
  }

  _spawnPlanes(scene) {
    // Plane 1: Takes off, flies a wide circuit around the map, lands back on runway
    const p1 = this._buildAirplane(0x0284c7);
    scene.add(p1.group);
    this.planes.push({
      ...p1,
      t: 0, // cycle progress in seconds (0..54s)
      cycleLen: 54,
    });

    // Plane 2: Parked/offset in cycle so there's always airport action!
    const p2 = this._buildAirplane(0xdc2626);
    scene.add(p2.group);
    this.planes.push({
      ...p2,
      t: 27,
      cycleLen: 54,
    });
  }

  update(dt, nightFactor, playerPos) {
    // Update AI car light intensity at night
    const hlI = 0.2 + nightFactor * 2.0;
    const tlI = 0.3 + nightFactor * 1.4;
    for (const m of this.hlMats) m.emissiveIntensity = hlI;
    for (const m of this.tlMats) m.emissiveIntensity = tlI;

    // Update AI traffic
    for (const car of this.traffic) {
      if (car.type === 'highway') {
        // Slow down briefly if player is directly in front
        let speed = car.baseSpeed;
        if (playerPos) {
          const dx = (playerPos.x - car.x) * car.dir;
          const dz = Math.abs(playerPos.z - car.z);
          if (dx > 0 && dx < 22 && dz < 3.2) {
            speed *= 0.15;
          }
        }
        car.x += car.dir * speed * dt;
        if (car.x > HIGHWAY_EXTENT - 15) car.x = -HIGHWAY_EXTENT + 18;
        if (car.x < -HIGHWAY_EXTENT + 15) car.x = HIGHWAY_EXTENT - 18;
        car.mesh.position.set(car.x, 0, car.z);
      } else {
        // City loop
        const target = car.waypoints[car.wpIdx];
        const dx = target[0] - car.x;
        const dz = target[1] - car.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 3) {
          car.wpIdx = (car.wpIdx + 1) % car.waypoints.length;
        } else {
          let speed = car.baseSpeed;
          if (playerPos && Math.hypot(playerPos.x - car.x, playerPos.z - car.z) < 12) {
            speed *= 0.2;
          }
          car.x += (dx / dist) * speed * dt;
          car.z += (dz / dist) * speed * dt;
          car.mesh.position.set(car.x, 0, car.z);
          car.mesh.rotation.y = Math.atan2(dx, dz);
        }
      }
    }

    // Update Airplanes (smooth takeoff -> flight circuit -> landing)
    for (const pl of this.planes) {
      pl.t = (pl.t + dt) % pl.cycleLen;
      const t = pl.t;
      const rwZ = RUNWAY.zCenter;

      let x = RUNWAY.xMin + 15;
      let y = 0;
      let z = rwZ;
      let yaw = 0; // +X
      let pitch = 0;
      let roll = 0;

      if (t < 10) {
        // Takeoff roll along runway (+X)
        const u = t / 10;
        x = THREE.MathUtils.lerp(RUNWAY.xMin + 15, RUNWAY.xMax - 20, u * u);
        y = u > 0.72 ? Math.pow((u - 0.72) / 0.28, 1.5) * 14 : 0;
        pitch = u > 0.68 ? 0.22 : 0;
        yaw = 0;
      } else if (t < 42) {
        // Wide scenic flight circuit over the map at altitude ~65m
        const u = (t - 10) / 32; // 0..1
        const angle = -Math.PI / 2 + u * Math.PI * 2;
        const cx = 60;
        const cz = -40;
        const rx = 310;
        const rz = 250;
        x = cx + Math.cos(angle) * rx;
        z = cz + Math.sin(angle) * rz;
        // Smooth altitude curve: climb from 14 -> 68 -> descend to 18
        const altCurve = Math.sin(u * Math.PI);
        y = 14 + altCurve * 56;
        // Tangent direction
        const tx = -Math.sin(angle) * rx;
        const tz = Math.cos(angle) * rz;
        yaw = Math.atan2(-tz, tx);
        roll = 0.28;
        pitch = Math.cos(u * Math.PI) * 0.14;
      } else {
        // Final approach, touchdown, and smooth taxi back to runway start
        const u = (t - 42) / 12; // 0..1
        if (u < 0.45) {
          // Approach from west and touch down at RUNWAY.xMin + 40
          const d = u / 0.45;
          x = THREE.MathUtils.lerp(RUNWAY.xMin - 110, RUNWAY.xMin + 40, d);
          y = THREE.MathUtils.lerp(18, 0, d);
          pitch = -0.09 * (1 - d);
          z = rwZ;
          yaw = 0;
        } else if (u < 0.72) {
          // Roll out smoothly forward along runway to deceleration point
          const d = (u - 0.45) / 0.27;
          const eased = 1 - (1 - d) * (1 - d);
          x = THREE.MathUtils.lerp(RUNWAY.xMin + 40, RUNWAY.xMin + 170, eased);
          y = 0;
          pitch = 0;
          z = rwZ;
          yaw = 0;
        } else {
          // U-turn via southern edge back to takeoff position
          const d = (u - 0.72) / 0.28;
          const ang = d * Math.PI;
          const midX = RUNWAY.xMin + 92.5;
          const rx = 77.5;
          x = midX + Math.cos(ang) * rx;
          z = rwZ + Math.sin(ang) * 18;
          y = 0;
          pitch = 0;
          yaw = Math.atan2(-Math.cos(ang) * 18, -Math.sin(ang) * rx);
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
