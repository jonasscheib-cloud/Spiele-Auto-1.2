import * as THREE from 'three';
import {
  WORLD_SIZE,
  HALF_WORLD,
  WATER_LEVEL,
  HIGHWAY_HALF_W,
  HIGHWAY_EXTENT,
  CONNECTOR_HALF_W,
  CONNECTOR_EXTENT,
  VILLAGE_ROAD_Z,
  VILLAGE_CENTER,
  LAKE,
  RUNWAY,
  MUD_PITS,
  CITY_STREETS_X,
  CITY_STREETS_Z,
  getIslandMask,
  getLakeDepthFactor,
  getTerrainHeight,
  getMudFactor,
  isOnHighway,
  isOnConnectorRoad,
  isOnVillageRoad,
  isOnCityStreet,
  isOnAirportTarmac,
  isOnForestTrail,
  addBoxCollider,
  addCircleCollider,
} from './worldData.js';

function createRng(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Procedural subtle asphalt grain texture
function createAsphaltTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2a3038';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1800; i++) {
    const v = 35 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ctx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(30, 3);
  return tex;
}

// Procedural German Road Sign Texture ('120', '50', 'STOP', 'WARN')
function createSignTexture(type) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);

  if (type === '120' || type === '50') {
    ctx.beginPath();
    ctx.arc(64, 64, 58, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#dc2626';
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 46px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(type, 64, 67);
  } else if (type === 'STOP') {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const px = 64 + Math.cos(a) * 58;
      const py = 64 + Math.sin(a) * 58;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#dc2626';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('STOP', 64, 66);
  } else {
    // Blue Autobahn direction gantry sign
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, 118, 118);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('AUTOBAHN', 64, 46);
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('STADT · WÜSTE', 64, 78);
    ctx.fillText('FLUGHAFEN', 64, 102);
  }
  return new THREE.CanvasTexture(c);
}

export function buildWorld(scene) {
  const rng = createRng(2026);
  const nightEmissives = [];
  const asphaltTex = createAsphaltTexture();

  // 1. ISLAND TERRAIN MESH (1200x1200, vertex-colored with beach & lake basin)
  const segs = 190;
  const terrainGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const col = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = getTerrainHeight(x, z);
    posAttr.setY(i, y);

    const { margin } = getIslandMask(x, z);
    const lakeF = getLakeDepthFactor(x, z);

    if (margin < 28 || lakeF > 0.15) {
      // Sandy beach / lakebed
      col.setHex(y < WATER_LEVEL ? 0x9c865e : 0xe3c88d);
    } else if (isOnHighway(x, z) || isOnConnectorRoad(x, z) || isOnVillageRoad(x, z)) {
      col.setHex(0x2d333b);
    } else if (x < 0 && z < 0) {
      col.setHex(isOnCityStreet(x, z) ? 0x333942 : 0x677282);
    } else if (x >= 0 && z < 0) {
      const shade = 0.92 + 0.08 * Math.sin(x * 0.04 + z * 0.03);
      col.setRGB(0.89 * shade, 0.74 * shade, 0.45 * shade);
    } else if (x < 0 && z >= 0) {
      const mud = getMudFactor(x, z);
      if (mud > 0.05) {
        col.setHex(0x4a3420).lerp(new THREE.Color(0x332112), mud);
      } else if (isOnForestTrail(x, z)) {
        col.setHex(0x947451);
      } else {
        const shade = 0.9 + 0.1 * Math.sin(x * 0.035) * Math.cos(z * 0.035);
        col.setRGB(0.24 * shade, 0.51 * shade, 0.24 * shade);
      }
    } else {
      col.setHex(isOnAirportTarmac(x, z) ? 0x4b5563 : 0x528848);
    }

    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMesh = new THREE.Mesh(
    terrainGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.02 })
  );
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // 2. OCEAN & LAKE WATER SURFACE (surrounds the entire island + fills the lake!)
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x0369a1,
    emissiveIntensity: 0.12,
    roughness: 0.14,
    metalness: 0.35,
    transparent: true,
    opacity: 0.86,
  });
  const oceanMesh = new THREE.Mesh(new THREE.PlaneGeometry(WORLD_SIZE * 2.4, WORLD_SIZE * 2.4), waterMat);
  oceanMesh.rotation.x = -Math.PI / 2;
  oceanMesh.position.y = WATER_LEVEL;
  oceanMesh.receiveShadow = true;
  scene.add(oceanMesh);

  // Wooden pier jutting into the scenic Lake
  buildLakePier(scene);

  // Glossy mud puddles
  const mudPuddleMat = new THREE.MeshStandardMaterial({ color: 0x3b2615, roughness: 0.16, metalness: 0.18 });
  for (const pit of MUD_PITS) {
    const geo = new THREE.CircleGeometry(1, 24);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mudPuddleMat);
    mesh.scale.set(pit.rx * 0.86, 1, pit.rz * 0.86);
    mesh.position.set(pit.x, -0.06, pit.z);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  // 3. HIGHWAY, ROADS & GERMAN ROAD SIGNS
  buildRoadsAndSigns(scene, asphaltTex, nightEmissives);

  // 4. CITY (NW) with varied building shapes
  const buildingPositions = buildCity(scene, rng, nightEmissives);

  // 5. VILLAGE / DORF (SW near the Lake) with varied gabled/hipped houses
  buildVillage(scene, rng, nightEmissives, buildingPositions);

  // 6. DESERT (NE)
  buildDesert(scene, rng);

  // 7. FOREST & MUD (SW)
  buildForest(scene, rng);

  // 8. AIRPORT (SE)
  const airportRefs = buildAirport(scene, nightEmissives);

  // 9. CLOUDS drifting overhead
  const clouds = buildClouds(scene, rng);

  return {
    buildingPositions,
    update(dt, nightFactor, nowSec) {
      if (airportRefs.radarDish) {
        airportRefs.radarDish.rotation.y += dt * 1.4;
      }
      // Gentle water bobbing
      oceanMesh.position.y = WATER_LEVEL + Math.sin(nowSec * 1.3) * 0.08;
      // Drift clouds
      for (const cl of clouds) {
        cl.position.x += dt * cl.userData.speed;
        if (cl.position.x > HALF_WORLD + 80) cl.position.x = -HALF_WORLD - 80;
      }
      for (const item of nightEmissives) {
        item.mat.emissiveIntensity = nightFactor * item.maxIntensity;
      }
    },
  };
}

function buildLakePier(scene) {
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.88 });
  const px = LAKE.x;
  const pz = LAKE.z - LAKE.rz + 8;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(6, 0.35, 22), woodMat);
  deck.position.set(px, WATER_LEVEL + 0.85, pz + 8);
  deck.castShadow = true;
  deck.receiveShadow = true;
  scene.add(deck);

  for (const sx of [-2.5, 2.5]) {
    for (let dz = -1; dz <= 18; dz += 5) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 2.8, 6), woodMat);
      post.position.set(px + sx, WATER_LEVEL + 0.1, pz + dz);
      scene.add(post);
    }
  }
}

function buildRoadsAndSigns(scene, asphaltTex, nightEmissives) {
  const roadMat = new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.84 });
  const hw = new THREE.Mesh(new THREE.PlaneGeometry(HIGHWAY_EXTENT * 2, HIGHWAY_HALF_W * 2), roadMat);
  hw.rotation.x = -Math.PI / 2;
  hw.position.y = 0.03;
  hw.receiveShadow = true;
  scene.add(hw);

  const connMat = new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.85 });
  const conn = new THREE.Mesh(new THREE.PlaneGeometry(CONNECTOR_HALF_W * 2, CONNECTOR_EXTENT * 2), connMat);
  conn.rotation.x = -Math.PI / 2;
  conn.position.y = 0.025;
  conn.receiveShadow = true;
  scene.add(conn);

  // Village road
  const vRoad = new THREE.Mesh(new THREE.PlaneGeometry(340, 14), connMat);
  vRoad.rotation.x = -Math.PI / 2;
  vRoad.position.set(-170, 0.026, VILLAGE_ROAD_Z);
  vRoad.receiveShadow = true;
  scene.add(vRoad);

  // White edge lines & dashed lane markings
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const edgeGeo = new THREE.PlaneGeometry(HIGHWAY_EXTENT * 2, 0.36);
  for (const zOff of [-12.5, 12.5]) {
    const line = new THREE.Mesh(edgeGeo, whiteMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(0, 0.05, zOff);
    scene.add(line);
  }

  const dashGeo = new THREE.PlaneGeometry(6, 0.28);
  dashGeo.rotateX(-Math.PI / 2);
  const dashCount = 66 * 2;
  const dashes = new THREE.InstancedMesh(dashGeo, whiteMat, dashCount);
  const dummy = new THREE.Object3D();
  let idx = 0;
  for (const zOff of [-6.2, 6.2]) {
    for (let x = -460; x <= 460; x += 14.5) {
      if (idx >= dashCount) break;
      dummy.position.set(x, 0.05, zOff);
      dummy.updateMatrix();
      dashes.setMatrixAt(idx++, dummy.matrix);
    }
  }
  scene.add(dashes);

  // Connector center dashes
  const cDashGeo = new THREE.PlaneGeometry(0.28, 6);
  cDashGeo.rotateX(-Math.PI / 2);
  const cDashes = new THREE.InstancedMesh(cDashGeo, whiteMat, 66);
  let cIdx = 0;
  for (let z = -455; z <= 455; z += 14.5) {
    if (Math.abs(z) < 18) continue;
    if (cIdx >= 66) break;
    dummy.position.set(0, 0.05, z);
    dummy.updateMatrix();
    cDashes.setMatrixAt(cIdx++, dummy.matrix);
  }
  scene.add(cDashes);

  // Concrete median barrier segments with wide breaks for crossing
  const medianMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.72 });
  const segments = [
    [-465, -240],
    [-200, -26],
    [26, 200],
    [240, 465],
  ];
  for (const [x1, x2] of segments) {
    const len = x2 - x1;
    const cx = (x1 + x2) / 2;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.85, 0.9), medianMat);
    bar.position.set(cx, 0.425, 0);
    bar.castShadow = true;
    bar.receiveShadow = true;
    scene.add(bar);
    addBoxCollider(cx, 0, len, 1.0);
  }

  // Overhead Autobahn blue gantries with real German Autobahn texture!
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.5, roughness: 0.45 });
  const gantryTex = createSignTexture('AUTOBAHN');
  const signMat = new THREE.MeshStandardMaterial({
    map: gantryTex,
    emissive: 0x1e40af,
    emissiveIntensity: 0,
    roughness: 0.35,
  });
  nightEmissives.push({ mat: signMat, maxIntensity: 0.65 });

  for (const gx of [-320, -110, 130, 340]) {
    const group = new THREE.Group();
    const leftP = new THREE.Mesh(new THREE.BoxGeometry(0.7, 9, 0.7), pillarMat);
    leftP.position.set(0, 4.5, -15.2);
    const rightP = leftP.clone();
    rightP.position.set(0, 4.5, 15.2);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 31.2), pillarMat);
    beam.position.set(0, 8.8, 0);
    const board1 = new THREE.Mesh(new THREE.BoxGeometry(0.35, 2.5, 8.5), signMat);
    board1.position.set(0, 7.6, -6.5);
    const board2 = board1.clone();
    board2.position.set(0, 7.6, 6.5);
    group.add(leftP, rightP, beam, board1, board2);
    group.position.set(gx, 0, 0);
    scene.add(group);
    addBoxCollider(gx, -15.2, 1.0, 1.0);
    addBoxCollider(gx, 15.2, 1.0, 1.0);
  }

  // German Road Signs ('120', '50', 'STOP') placed along Autobahn, City, and Village!
  const tex120 = createSignTexture('120');
  const tex50 = createSignTexture('50');
  const texStop = createSignTexture('STOP');
  const signPlacements = [
    { x: -180, z: 15.5, yaw: -Math.PI / 2, tex: tex120 },
    { x: 180, z: -15.5, yaw: Math.PI / 2, tex: tex120 },
    { x: -10, z: -32, yaw: 0, tex: tex50 },
    { x: 10, z: 32, yaw: Math.PI, tex: tex50 },
    { x: -16, z: VILLAGE_ROAD_Z - 8.5, yaw: Math.PI / 2, tex: texStop },
    { x: -180, z: VILLAGE_ROAD_Z - 8.5, yaw: Math.PI / 2, tex: tex50 },
    { x: -85, z: -85, yaw: 0, tex: texStop },
    { x: -180, z: -85, yaw: Math.PI / 2, tex: tex50 },
  ];
  for (const sp of signPlacements) {
    const sy = getTerrainHeight(sp.x, sp.z);
    const sg = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.4, 6), pillarMat);
    pole.position.y = 1.7;
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(1.3, 1.3),
      new THREE.MeshStandardMaterial({ map: sp.tex, transparent: true, side: THREE.DoubleSide, roughness: 0.4 })
    );
    plate.position.set(0, 3.1, 0.06);
    sg.add(pole, plate);
    sg.position.set(sp.x, sy, sp.z);
    sg.rotation.y = sp.yaw;
    scene.add(sg);
  }

  // Highway streetlamps
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfde047,
    emissiveIntensity: 0,
  });
  nightEmissives.push({ mat: lampBulbMat, maxIntensity: 2.3 });

  for (let x = -430; x <= 430; x += 72) {
    if (Math.abs(x) < 25) continue;
    for (const side of [-1, 1]) {
      const z = side * 15.5;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 7.5, 6), pillarMat);
      pole.position.set(x, 3.75, z);
      scene.add(pole);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.25, 1.4), lampBulbMat);
      bulb.position.set(x, 7.5, z - side * 1.1);
      scene.add(bulb);
    }
  }
}

function createWindowTexture() {
  const winCanvas = document.createElement('canvas');
  winCanvas.width = 128;
  winCanvas.height = 256;
  const ctx = winCanvas.getContext('2d');
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 128, 256);
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 6; col++) {
      ctx.fillStyle = Math.random() > 0.25 ? '#fde68a' : '#334155';
      ctx.fillRect(8 + col * 19, 10 + row * 20, 12, 12);
    }
  }
  const tex = new THREE.CanvasTexture(winCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function buildCity(scene, rng, nightEmissives) {
  const buildingPositions = [];
  const streetMat = new THREE.MeshStandardMaterial({ color: 0x2f3540, roughness: 0.86 });

  for (const sx of CITY_STREETS_X) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(16, 360), streetMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(sx, 0.025, -195);
    m.receiveShadow = true;
    scene.add(m);
  }
  for (const sz of CITY_STREETS_Z) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(360, 16), streetMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(-195, 0.025, sz);
    m.receiveShadow = true;
    scene.add(m);
  }

  const winTex = createWindowTexture();
  const palette = [0x64748b, 0x475569, 0x7c8aa0, 0x9c7b63, 0x52657a, 0x94a3b8, 0xc2b29f];
  const buildingMats = palette.map((hex) => {
    const m = new THREE.MeshStandardMaterial({
      color: hex,
      emissive: 0xffd27d,
      emissiveMap: winTex,
      emissiveIntensity: 0,
      roughness: 0.7,
    });
    nightEmissives.push({ mat: m, maxIntensity: 1.2 });
    return m;
  });
  const roofDarkMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
  const roofRedMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.8 });
  const antennaMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.6, roughness: 0.3 });

  const blockCenters = [-50, -142, -238, -330];
  for (const bx of blockCenters) {
    for (const bz of blockCenters) {
      // Skip blocks too close to ocean coast
      if (getIslandMask(bx, bz).margin < 65) continue;

      // Reserve clean plots for the Car Dealership (-50, -142), Buyable City House (-238, -142), and Police Station (-50, -238)
      if ((bx === -50 && bz === -142) || (bx === -238 && bz === -142) || (bx === -50 && bz === -238)) {
        continue;
      }

      // Central City Park at (-142, -142)
      if (bx === -142 && bz === -142) {
        const park = new THREE.Mesh(
          new THREE.PlaneGeometry(66, 66),
          new THREE.MeshStandardMaterial({ color: 0x3b7a45, roughness: 0.94 })
        );
        park.rotation.x = -Math.PI / 2;
        park.position.set(bx, 0.21, bz);
        park.receiveShadow = true;
        scene.add(park);

        const fBase = new THREE.Mesh(
          new THREE.CylinderGeometry(6, 6.5, 1.3, 16),
          new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.6 })
        );
        fBase.position.set(bx, 0.8, bz);
        scene.add(fBase);
        const fWater = new THREE.Mesh(
          new THREE.CylinderGeometry(5.2, 5.2, 1.4, 16),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.12, metalness: 0.3 })
        );
        fWater.position.set(bx, 0.82, bz);
        scene.add(fWater);
        addCircleCollider(bx, bz, 6.5);
        continue;
      }

      const offsets = [[-16, -16], [16, -16], [-16, 16], [16, 16]];
      for (const [ox, oz] of offsets) {
        if (rng() < 0.16) continue;
        const cx = bx + ox;
        const cz = bz + oz;
        if (getIslandMask(cx, cz).margin < 55) continue;

        const w = 14 + rng() * 9;
        const d = 14 + rng() * 9;
        const h = 14 + rng() * 38;
        const mat = buildingMats[Math.floor(rng() * buildingMats.length)];
        const styleRoll = rng();

        const g = new THREE.Group();
        g.position.set(cx, 0.18, cz);

        if (styleRoll < 0.35) {
          // Stepped Skyscraper with antenna spire
          const lower = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.68, d), mat);
          lower.position.y = h * 0.34;
          lower.castShadow = true;
          lower.receiveShadow = true;
          const upper = new THREE.Mesh(new THREE.BoxGeometry(w * 0.68, h * 0.36, d * 0.68), mat);
          upper.position.y = h * 0.68 + h * 0.18;
          upper.castShadow = true;
          const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.35, 7, 6), antennaMat);
          spire.position.y = h * 1.04 + 3.5;
          g.add(lower, upper, spire);
        } else if (styleRoll < 0.68) {
          // L-shaped modern apartment block with rooftop AC box
          const main = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.8, d * 0.55), mat);
          main.position.set(0, h * 0.4, -d * 0.22);
          main.castShadow = true;
          main.receiveShadow = true;
          const wing = new THREE.Mesh(new THREE.BoxGeometry(w * 0.52, h * 0.62, d * 0.55), mat);
          wing.position.set(-w * 0.24, h * 0.31, d * 0.22);
          wing.castShadow = true;
          const ac = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.6, 2.4), roofDarkMat);
          ac.position.set(w * 0.2, h * 0.8 + 0.8, -d * 0.22);
          g.add(main, wing, ac);
        } else {
          // Classic European townhouse with pitched/hipped roof
          const hTown = Math.min(22, h * 0.65);
          const base = new THREE.Mesh(new THREE.BoxGeometry(w, hTown, d), mat);
          base.position.y = hTown / 2;
          base.castShadow = true;
          base.receiveShadow = true;
          const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.72, 6.2, 4), roofRedMat);
          roof.rotation.y = Math.PI / 4;
          roof.position.y = hTown + 3.1;
          roof.castShadow = true;
          g.add(base, roof);
        }

        scene.add(g);
        addBoxCollider(cx, cz, w, d);
        buildingPositions.push({ x: cx, z: cz, w, d });
      }
    }
  }
  return buildingPositions;
}

function buildVillage(scene, rng, nightEmissives, buildingPositions) {
  // Charming German Dorf near (-250, 115) beside the Lake!
  const wallColors = [0xfef3c7, 0xfde68a, 0xe2e8f0, 0xfecdd3, 0xd9f99d, 0xfed7aa];
  const roofColors = [0x991b1b, 0x7c2d12, 0x475569, 0xb45309];
  const winMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0xfde047,
    emissiveIntensity: 0,
    roughness: 0.2,
  });
  nightEmissives.push({ mat: winMat, maxIntensity: 1.4 });

  const houseSpots = [
    [-215, 50, 0],
    [-255, 48, 0.1],
    [-295, 52, -0.1],
    [-225, 102, Math.PI],
    [-265, 105, Math.PI],
    [-305, 102, Math.PI],
    [-245, 145, Math.PI * 0.5],
    [-285, 148, -Math.PI * 0.5],
  ];

  for (let i = 0; i < houseSpots.length; i++) {
    const [hx, hz, rot] = houseSpots[i];
    const hy = getTerrainHeight(hx, hz);
    const w = 9 + rng() * 4;
    const d = 7.5 + rng() * 3.5;
    const h = 4.6 + rng() * 2.8;
    const wMat = new THREE.MeshStandardMaterial({
      color: wallColors[i % wallColors.length],
      roughness: 0.82,
    });
    const rMat = new THREE.MeshStandardMaterial({
      color: roofColors[i % roofColors.length],
      roughness: 0.78,
    });

    const g = new THREE.Group();
    g.position.set(hx, hy, hz);
    g.rotation.y = rot;

    const walls = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wMat);
    walls.position.y = h / 2;
    walls.castShadow = true;
    walls.receiveShadow = true;
    g.add(walls);

    // Glowing front windows
    for (const wx of [-w * 0.25, w * 0.25]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.4, 0.14), winMat);
      win.position.set(wx, h * 0.58, d / 2 + 0.04);
      g.add(win);
    }

    if (i === 0) {
      // Village Church / Clocktower!
      const tower = new THREE.Mesh(new THREE.BoxGeometry(4.2, 13, 4.2), wMat);
      tower.position.set(w * 0.35, 6.5, 0);
      tower.castShadow = true;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(3.2, 6.5, 4), rMat);
      spire.rotation.y = Math.PI / 4;
      spire.position.set(w * 0.35, 16.2, 0);
      g.add(tower, spire);
    }

    if (i % 2 === 0) {
      // Triangular Gabled Prism Roof
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(d * 0.56, d * 0.56, w + 0.8, 3), rMat);
      roof.rotation.z = Math.PI / 2;
      roof.rotation.x = Math.PI / 6;
      roof.position.y = h + d * 0.25;
      roof.castShadow = true;
      g.add(roof);
    } else {
      // Classic Hipped Pyramid Roof + Chimney
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.76, 4.0, 4), rMat);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = h + 2.0;
      roof.castShadow = true;
      const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.4, 1.0), rMat);
      chimney.position.set(w * 0.22, h + 2.2, -d * 0.15);
      g.add(roof, chimney);
    }

    scene.add(g);
    addBoxCollider(hx, hz, w + 0.5, d + 0.5);
    buildingPositions.push({ x: hx, z: hz, w, d });
  }
}

function buildDesert(scene, rng) {
  const cactusMat = new THREE.MeshStandardMaterial({ color: 0x2f7d32, roughness: 0.85 });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xb06b42, roughness: 0.92 });
  const rampMat = new THREE.MeshStandardMaterial({ color: 0x9a6b3e, roughness: 0.8 });

  for (let i = 0; i < 85; i++) {
    const x = 35 + rng() * 410;
    const z = -(35 + rng() * 410);
    if (getIslandMask(x, z).margin < 42) continue;
    const y = getTerrainHeight(x, z);

    const g = new THREE.Group();
    const h = 3.2 + rng() * 3.5;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.42, h, 7), cactusMat);
    trunk.position.y = h / 2;
    trunk.castShadow = true;
    g.add(trunk);

    const arm1 = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.28, 1.6, 6), cactusMat);
    arm1.position.set(0.65, h * 0.62, 0);
    arm1.rotation.z = -0.35;
    g.add(arm1);

    if (rng() > 0.35) {
      const arm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 1.4, 6), cactusMat);
      arm2.position.set(-0.6, h * 0.5, 0);
      arm2.rotation.z = 0.4;
      g.add(arm2);
    }

    g.position.set(x, y, z);
    g.rotation.y = rng() * Math.PI * 2;
    scene.add(g);
    addCircleCollider(x, z, 0.7);
  }

  for (let i = 0; i < 28; i++) {
    const x = 45 + rng() * 390;
    const z = -(45 + rng() * 390);
    if (getIslandMask(x, z).margin < 48) continue;
    const y = getTerrainHeight(x, z);
    const r = 3.5 + rng() * 7.5;
    const h = 3.5 + rng() * 11;
    const rock = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.7, r, h, 7), rockMat);
    rock.position.set(x, y + h / 2 - 0.5, z);
    rock.castShadow = true;
    rock.receiveShadow = true;
    scene.add(rock);
    addCircleCollider(x, z, r * 0.9);
  }

  // Desert stunt ramps
  for (const [rx, rz, rot] of [[120, -105, 0.4], [295, -145, -0.8], [210, -280, 0.2]]) {
    const ry = getTerrainHeight(rx, rz);
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(8, 1.5, 14), rampMat);
    ramp.position.set(rx, ry + 0.5, rz);
    ramp.rotation.y = rot;
    ramp.rotation.x = -0.18;
    ramp.castShadow = true;
    ramp.receiveShadow = true;
    scene.add(ramp);
  }
}

function buildForest(scene, rng) {
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3d24, roughness: 0.9 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x1e5631, roughness: 0.85 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.85 });

  let placed = 0;
  let attempts = 0;
  while (placed < 185 && attempts < 700) {
    attempts++;
    const x = -(28 + rng() * 430);
    const z = 28 + rng() * 430;
    if (getIslandMask(x, z).margin < 45) continue;
    if (getLakeDepthFactor(x, z) > 0.02) continue;
    if (isOnVillageRoad(x, z)) continue;
    if (Math.hypot(x - VILLAGE_CENTER.x, z - VILLAGE_CENTER.z) < 72) continue;
    if (isOnForestTrail(x, z)) continue;
    if (getMudFactor(x, z) > 0.45) continue;

    const y = getTerrainHeight(x, z);
    const tree = new THREE.Group();
    const scale = 0.85 + rng() * 0.8;

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.5, 4.2, 6), trunkMat);
    trunk.position.y = 2.1;
    trunk.castShadow = true;
    tree.add(trunk);

    if (rng() > 0.35) {
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(2.8, 5.5, 7), pineMat);
      c1.position.y = 5.4;
      c1.castShadow = true;
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(2.1, 4.5, 7), pineMat);
      c2.position.y = 8.0;
      c2.castShadow = true;
      tree.add(c1, c2);
    } else {
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.7, 0), leafMat);
      crown.position.y = 5.8;
      crown.castShadow = true;
      tree.add(crown);
    }

    tree.position.set(x, y, z);
    tree.scale.setScalar(scale);
    scene.add(tree);
    addCircleCollider(x, z, 0.75 * scale);
    placed++;
  }
}

function buildAirport(scene, nightEmissives) {
  const tarmacMat = new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.86 });
  const runwayMat = new THREE.MeshStandardMaterial({ color: 0x1f242d, roughness: 0.84 });
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const yellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

  const apron = new THREE.Mesh(new THREE.PlaneGeometry(205, 110), tarmacMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(158, 0.02, 130);
  apron.receiveShadow = true;
  scene.add(apron);

  for (const tx of [110, 230]) {
    const tw = new THREE.Mesh(new THREE.PlaneGeometry(22, 75), tarmacMat);
    tw.rotation.x = -Math.PI / 2;
    tw.position.set(tx, 0.022, 205);
    tw.receiveShadow = true;
    scene.add(tw);
    const tLine = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 68), yellowMat);
    tLine.rotation.x = -Math.PI / 2;
    tLine.position.set(tx, 0.04, 205);
    scene.add(tLine);
  }

  const rwLen = RUNWAY.xMax - RUNWAY.xMin;
  const rwCenterX = (RUNWAY.xMin + RUNWAY.xMax) / 2;
  const runway = new THREE.Mesh(new THREE.PlaneGeometry(rwLen, RUNWAY.halfW * 2), runwayMat);
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(rwCenterX, 0.03, RUNWAY.zCenter);
  runway.receiveShadow = true;
  scene.add(runway);

  for (let x = RUNWAY.xMin + 24; x <= RUNWAY.xMax - 24; x += 18) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(9, 0.65), whiteMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(x, 0.05, RUNWAY.zCenter);
    scene.add(dash);
  }

  for (const endX of [RUNWAY.xMin + 8, RUNWAY.xMax - 8]) {
    for (let zOff = -11; zOff <= 11; zOff += 3.6) {
      const key = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.4), whiteMat);
      key.rotation.x = -Math.PI / 2;
      key.position.set(endX, 0.05, RUNWAY.zCenter + zOff);
      scene.add(key);
    }
  }

  const rwLightMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.4,
  });
  nightEmissives.push({ mat: rwLightMat, maxIntensity: 2.5 });
  const lightGeo = new THREE.SphereGeometry(0.45, 8, 8);
  for (let x = RUNWAY.xMin; x <= RUNWAY.xMax; x += 26) {
    for (const side of [-1, 1]) {
      const bulb = new THREE.Mesh(lightGeo, rwLightMat);
      bulb.position.set(x, 0.45, RUNWAY.zCenter + side * (RUNWAY.halfW + 1.2));
      scene.add(bulb);
    }
  }

  const termMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x7dd3fc,
    emissiveIntensity: 0,
    roughness: 0.15,
    metalness: 0.6,
  });
  nightEmissives.push({ mat: glassMat, maxIntensity: 1.0 });

  const terminal = new THREE.Mesh(new THREE.BoxGeometry(76, 11.5, 22), termMat);
  terminal.position.set(150, 5.75, 85);
  terminal.castShadow = true;
  terminal.receiveShadow = true;
  scene.add(terminal);
  const termGlass = new THREE.Mesh(new THREE.BoxGeometry(72, 6.8, 22.4), glassMat);
  termGlass.position.set(150, 5.75, 85);
  scene.add(termGlass);
  addBoxCollider(150, 85, 76.5, 22.5);

  // Control Tower
  const towerBase = new THREE.Mesh(new THREE.CylinderGeometry(4, 5.2, 24, 10), termMat);
  towerBase.position.set(228, 12, 88);
  towerBase.castShadow = true;
  scene.add(towerBase);
  const towerCab = new THREE.Mesh(new THREE.CylinderGeometry(7, 5, 5.5, 10), glassMat);
  towerCab.position.set(228, 26.5, 88);
  scene.add(towerCab);
  const towerRoof = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 7.6, 1.2, 10), termMat);
  towerRoof.position.set(228, 29.6, 88);
  scene.add(towerRoof);
  const radarDish = new THREE.Mesh(
    new THREE.BoxGeometry(5.5, 1.1, 0.6),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 })
  );
  radarDish.position.set(228, 31.5, 88);
  scene.add(radarDish);
  addCircleCollider(228, 88, 5.5);

  const hangarMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.65, metalness: 0.25 });
  for (const hx of [295, 345]) {
    const hBody = new THREE.Mesh(new THREE.BoxGeometry(34, 12, 28), hangarMat);
    hBody.position.set(hx, 6, 115);
    hBody.castShadow = true;
    hBody.receiveShadow = true;
    scene.add(hBody);
    const hRoof = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 34, 12, 1, false, 0, Math.PI), hangarMat);
    hRoof.rotation.z = Math.PI / 2;
    hRoof.position.set(hx, 12, 115);
    scene.add(hRoof);
    addBoxCollider(hx, 115, 34.5, 28.5);
  }

  return { radarDish };
}

function buildClouds(scene, rng) {
  const clouds = [];
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 1,
    transparent: true,
    opacity: 0.85,
  });
  for (let i = 0; i < 24; i++) {
    const g = new THREE.Group();
    const puffs = 3 + Math.floor(rng() * 3);
    for (let p = 0; p < puffs; p++) {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(9 + rng() * 9, 1), cloudMat);
      m.position.set((p - 1.5) * 11, (rng() - 0.5) * 3, (rng() - 0.5) * 8);
      m.scale.set(1.4, 0.55, 1.0);
      g.add(m);
    }
    g.position.set((rng() - 0.5) * WORLD_SIZE, 95 + rng() * 35, (rng() - 0.5) * WORLD_SIZE);
    g.userData.speed = 1.8 + rng() * 2.4;
    scene.add(g);
    clouds.push(g);
  }
  return clouds;
}
