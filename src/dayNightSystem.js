import * as THREE from 'three';
import {
  CITY_STREETS_X,
  CITY_STREETS_Z,
  CONNECTOR_EXTENT,
  VILLAGE_ROAD_Z,
  getTerrainHeight,
} from './worldData.js';

// Standalone modular 3D Streetlamp builder
export function buildStreetLampMesh(poleMat, bulbMat) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 6.8, 6), poleMat);
  pole.position.y = 3.4;
  g.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 1.8), poleMat);
  arm.position.set(0, 6.75, 0.85);
  g.add(arm);

  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 0.72), poleMat);
  housing.position.set(0, 6.72, 1.65);
  g.add(housing);

  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.58), bulbMat);
  bulb.position.set(0, 6.62, 1.65);
  g.add(bulb);

  return g;
}

export class DayNightSystem {
  constructor(scene, initialTime = 10.5, initialSpeed = 1) {
    this.scene = scene;
    this.timeOfDay = initialTime;
    this.timeSpeed = initialSpeed; // 0 = paused, 1 = normal, 3 = fast

    // Sky palette for smooth transitions
    this.skyNight = new THREE.Color(0x090f24);
    this.skyDawn = new THREE.Color(0xd97757);
    this.skyDay = new THREE.Color(0x7cc4f5);
    this.skyRain = new THREE.Color(0x475569);
    this.skySunset = new THREE.Color(0xf08c55);
    this.tmpSky = new THREE.Color();

    // Hemisphere + Directional Sun/Moon Light
    this.hemiLight = new THREE.HemisphereLight(0xbbe1ff, 0x3b4d3b, 0.9);
    scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5dc, 1.6);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 290;
    const dShadow = 95;
    this.sunLight.shadow.camera.left = -dShadow;
    this.sunLight.shadow.camera.right = dShadow;
    this.sunLight.shadow.camera.top = dShadow;
    this.sunLight.shadow.camera.bottom = -dShadow;
    this.sunLight.shadow.bias = -0.0005;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    // Sun & Moon Orbs
    this.sunOrb = new THREE.Mesh(
      new THREE.SphereGeometry(14, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfff3b0 })
    );
    scene.add(this.sunOrb);

    this.moonOrb = new THREE.Mesh(
      new THREE.SphereGeometry(9, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xe2e8f0 })
    );
    scene.add(this.moonOrb);

    // Night Starfield Dome
    this.stars = this._buildStarfield(scene);

    // City, Village & Connector Streetlamps + Pooled Dynamic PointLights
    this.lampBulbMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde047,
      emissiveIntensity: 0,
      roughness: 0.3,
    });
    this.lampPositions = [];
    this._buildStreetLamps(scene);

    this.lampLights = [];
    for (let i = 0; i < 6; i++) {
      const pl = new THREE.PointLight(0xffdfa0, 0, 32, 1.6);
      scene.add(pl);
      this.lampLights.push(pl);
    }
  }

  _buildStarfield(scene) {
    const count = 520;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.45;
      const r = 2400;
      positions[i * 3] = 2100 + Math.cos(theta) * Math.cos(phi) * r;
      positions[i * 3 + 1] = Math.sin(phi) * r + 120;
      positions[i * 3 + 2] = 2100 + Math.sin(theta) * Math.cos(phi) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: 0xf8fafc, size: 4.5, transparent: true, opacity: 0, fog: false });
    const pts = new THREE.Points(geo, mat);
    scene.add(pts);
    return { points: pts, mat };
  }

  _buildStreetLamps(scene) {
    if (CITY_STREETS_X.length === 0) return;
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.55, roughness: 0.45 });

    const placeLamp = (x, z, yaw) => {
      const y = getTerrainHeight(x, z);
      const lamp = buildStreetLampMesh(poleMat, this.lampBulbMat);
      lamp.position.set(x, y, z);
      lamp.rotation.y = yaw;
      scene.add(lamp);
      this.lampPositions.push({
        x: x + Math.sin(yaw) * 1.6,
        y: y + 6.3,
        z: z + Math.cos(yaw) * 1.6,
      });
    };

    // City avenue lamps along X & Z streets
    for (const sx of CITY_STREETS_X) {
      for (let z = -620; z <= 80; z += 110) {
        if (CITY_STREETS_Z.some((sz) => Math.abs(z - sz) < 22)) continue;
        placeLamp(sx + 12, z, -Math.PI / 2);
      }
    }
    for (const sz of CITY_STREETS_Z) {
      for (let x = -1240; x <= -40; x += 130) {
        if (CITY_STREETS_X.some((sx) => Math.abs(x - sx) < 22)) continue;
        placeLamp(x, sz + 12, Math.PI);
      }
    }

    // Coastal Boulevard lamps (z = 120)
    for (let x = -1240; x <= 200; x += 110) {
      placeLamp(x, 102, 0);
    }

    // Main Ocean Bridge lamps
    for (let i = 1; i <= 7; i++) {
      const t = i / 8;
      const bx = 240 + (890 - 240) * t;
      const bz = 160 + (730 - 160) * t;
      placeLamp(bx - 8, bz + 8, Math.PI * 0.75);
    }

    // Police Station courtyard lamps
    placeLamp(-250, -460, Math.PI);
    placeLamp(-250, -500, 0);
  }

  setTime(hours) {
    this.timeOfDay = ((hours % 24) + 24) % 24;
  }

  advanceTime(hours) {
    this.setTime(this.timeOfDay + hours);
  }

  setTimeSpeed(speed) {
    this.timeSpeed = speed;
  }

  getFormattedTime() {
    const hh = Math.floor(this.timeOfDay);
    const mm = Math.floor((this.timeOfDay - hh) * 60);
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }

  update(dt, focusPos, isRaining) {
    // Advance time smoothly according to timeSpeed (1x ~ 1 in-game hour per 7.5 min, or 0.14 h/s -> ~3 min full cycle)
    this.timeOfDay = (this.timeOfDay + dt * 0.12 * this.timeSpeed) % 24;

    const sunAngle = ((this.timeOfDay - 6) / 24) * Math.PI * 2;
    const sunY = Math.sin(sunAngle);
    const sunX = Math.cos(sunAngle);

    const sunDist = 155;
    this.sunLight.position.set(
      focusPos.x + sunX * sunDist,
      Math.max(14, Math.abs(sunY) * sunDist),
      focusPos.z + 60
    );
    this.sunLight.target.position.copy(focusPos);

    this.sunOrb.position.set(focusPos.x + sunX * 360, sunY * 290, focusPos.z - 140);
    this.moonOrb.position.set(focusPos.x - sunX * 360, -sunY * 290, focusPos.z - 140);
    this.stars.points.position.set(focusPos.x, 0, focusPos.z);

    const dayFactor = THREE.MathUtils.clamp((sunY + 0.16) / 0.56, 0, 1);
    const nightFactor = 1 - dayFactor;
    const twilightFactor = THREE.MathUtils.clamp(1 - Math.abs(sunY + 0.02) * 3.6, 0, 1);
    const isMorning = this.timeOfDay < 12;

    const targetDaySky = isRaining ? this.skyRain : this.skyDay;
    const twilightTint = isMorning ? this.skyDawn : this.skySunset;

    this.tmpSky
      .copy(this.skyNight)
      .lerp(targetDaySky, dayFactor)
      .lerp(twilightTint, twilightFactor * (isRaining ? 0.22 : 0.68));

    this.scene.background.copy(this.tmpSky);
    this.scene.fog.color.copy(this.tmpSky);
    this.scene.fog.density = isRaining ? 0.0023 : THREE.MathUtils.lerp(0.0016, 0.0021, nightFactor);

    const rainDim = isRaining ? 0.68 : 1.0;
    this.sunLight.intensity = (0.24 + dayFactor * 1.52) * rainDim;
    this.sunLight.color.setHex(dayFactor > 0.25 ? (twilightFactor > 0.4 ? 0xffd29d : 0xfff4d6) : 0x93c5fd);
    this.hemiLight.intensity = (0.26 + dayFactor * 0.72) * rainDim;

    // Twinkling starfield at night (hidden when raining)
    this.stars.mat.opacity = isRaining ? 0 : Math.max(0, (nightFactor - 0.35) / 0.65) * 0.85;

    // Streetlamp bulbs & pooled dynamic PointLights smoothly ignite during dusk/night!
    const lampFactor = THREE.MathUtils.clamp((nightFactor - 0.22) / 0.45, 0, 1);
    this.lampBulbMat.emissiveIntensity = lampFactor * 2.8;

    if (lampFactor > 0.02) {
      // Find 6 nearest streetlamps to focusPos
      const scored = [];
      for (let i = 0; i < this.lampPositions.length; i++) {
        const lp = this.lampPositions[i];
        const dSq = (lp.x - focusPos.x) ** 2 + (lp.z - focusPos.z) ** 2;
        if (dSq < 120 * 120) {
          scored.push({ lp, dSq });
        }
      }
      scored.sort((a, b) => a.dSq - b.dSq);
      for (let i = 0; i < this.lampLights.length; i++) {
        const pl = this.lampLights[i];
        if (i < scored.length) {
          pl.position.set(scored[i].lp.x, scored[i].lp.y, scored[i].lp.z);
          pl.intensity = lampFactor * 24;
        } else {
          pl.intensity = 0;
        }
      }
    } else {
      for (const pl of this.lampLights) pl.intensity = 0;
    }

    return nightFactor;
  }
}
