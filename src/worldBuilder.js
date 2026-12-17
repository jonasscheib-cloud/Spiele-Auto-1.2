import * as THREE from 'three';
import { MAP_METRICS, MOUNTAIN_CONFIG, ZONE1_OBJECTS } from './mapConfig.js';
import {
  WORLD_SIZE,
  HALF_WORLD,
  WATER_LEVEL,
  MOUNTAIN_PEAK,
  MOUNTAIN_ROAD_PTS,
  SWAMP_LAKES,
  getIslandMask,
  getTerrainHeight,
  getLakeDepthFactor,
  getMudFactor,
  isOnMountainRoad,
  addBoxCollider,
  addCircleCollider,
  boxColliders,
  orientedBoxColliders,
  circleColliders,
} from './worldData.js';

function createRng(seed = 1337) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createOceanTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#125e91';
  ctx.fillRect(0, 0, 256, 256);
  const rng = createRng(777);
  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(56, 189, 248, 0.14)' : 'rgba(12, 74, 110, 0.22)';
    ctx.fillRect(rng() * 256, rng() * 256, 12 + rng() * 22, 2 + rng() * 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(42, 42);
  return tex;
}

function createRockTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#757c84';
  ctx.fillRect(0, 0, 256, 256);
  const rng = createRng(909);
  for (let i = 0; i < 4200; i++) {
    const v = 82 + Math.floor(rng() * 72);
    const tint = rng() < 0.14 ? 8 : 0;
    ctx.fillStyle = `rgb(${v},${v + tint},${v + 4})`;
    const sz = 1 + Math.floor(rng() * 4);
    ctx.fillRect(rng() * 256, rng() * 256, sz, sz);
  }
  ctx.strokeStyle = 'rgba(42, 48, 56, 0.25)';
  ctx.lineWidth = 2;
  for (let y = 14; y < 256; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= 256; x += 32) {
      ctx.lineTo(x, y + Math.sin(x * 0.05 + y) * 5);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createNaturalRockGeometry(seed = 1) {
  const geo = new THREE.IcosahedronGeometry(1, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const f1 = Math.sin(vx * 2.6 + seed * 1.4) * Math.cos(vy * 2.3 - seed) * Math.sin(vz * 2.9 + seed * 0.7);
    const f2 = Math.cos(vx * 5.4 - vz * 4.7 + seed * 2.1) * 0.12;
    const ridge = Math.abs(Math.sin(vx * 1.6 + vz * 1.8 + seed)) * 0.14;
    const scale = 0.85 + f1 * 0.22 + f2 + ridge;
    const yMul = vy < 0 ? 0.62 : 0.92;
    pos.setXYZ(i, vx * scale, vy * scale * yMul, vz * scale);
  }
  geo.computeVertexNormals();
  return geo;
}

function createSignTexture(text, bgColor = '#0f172a', textColor = '#f8fafc') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 56);
  ctx.fillStyle = textColor;
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 34);
  return new THREE.CanvasTexture(c);
}

// ============================================================================
// 4200 m x 4200 m Base Terrain + Exclusively Zone 1 (Berg & Mountain Area)
// All other zones remain untouched empty base terrain.
// ============================================================================
export function buildWorld(scene) {
  boxColliders.length = 0;
  orientedBoxColliders.length = 0;
  circleColliders.length = 0;

  const rng = createRng(2026);
  const buildingPositions = [];

  // 1. Base Terrain Mesh (X: 0..4200m, Z: 0..4200m)
  buildBaseTerrain(scene);

  // 2. Surrounding Ocean & Shallow Swamp Basin Water
  const { waterMesh } = buildBaseWater(scene);

  // 3. ZONE 1 ONLY: #01 Mountain Summit, #02 Switchback Pass Road, #03 Viewpoint Lodge/Watchtower + Instanced Pines & Cliffs
  const { summitBeacon } = buildZone1Mountain(scene, rng, buildingPositions);

  // 4. Toggleable 500m Debug Coordinate Grid (0m .. 4200m)
  const debugGridGroup = buildDebugGrid(scene, MAP_METRICS.gridSpacing || 500);
  debugGridGroup.visible = true;

  return {
    buildingPositions,
    debugGridGroup,
    isDebugGridVisible() {
      return debugGridGroup.visible;
    },
    setDebugGridVisible(v) {
      debugGridGroup.visible = Boolean(v);
      return debugGridGroup.visible;
    },
    toggleDebugGrid() {
      debugGridGroup.visible = !debugGridGroup.visible;
      return debugGridGroup.visible;
    },
    update(dt, nightFactor = 0, nowSec = 0) {
      if (summitBeacon) {
        summitBeacon.material.emissiveIntensity = Math.sin(nowSec * 3.6) > 0 ? 1.85 : 0.25;
      }
      if (waterMesh) {
        waterMesh.position.y = WATER_LEVEL + Math.sin(nowSec * 1.1) * 0.08;
        if (waterMesh.material.map) {
          waterMesh.material.map.offset.x = (nowSec * 0.008) % 1;
          waterMesh.material.map.offset.y = (nowSec * 0.005) % 1;
        }
      }
    },
  };
}

function buildBaseTerrain(scene) {
  const segs = 264;
  const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segs, segs);
  geo.rotateX(-Math.PI / 2);
  geo.translate(HALF_WORLD, 0, HALF_WORLD);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = getTerrainHeight(x, z);
    pos.setY(i, h);

    const { margin, islandId } = getIslandMask(x, z);
    const lakeF = getLakeDepthFactor(x, z);
    const mud = getMudFactor(x, z);

    if (h < WATER_LEVEL - 0.12) {
      if (lakeF > 0.08) {
        c.set('#3d5a37');
      } else if (margin > -90) {
        c.set('#22b8cf');
      } else {
        c.set('#0f4c75');
      }
    } else if (isOnMountainRoad(x, z)) {
      c.set('#7a6c57'); // Gravel shoulder under switchback road
    } else if (margin < 56) {
      c.set(islandId === 'islet' ? '#c8bb96' : '#e6cf99');
    } else if (h > 290) {
      const t = Math.min(1, (h - 290) / 120);
      c.setRGB(0.58 + t * 0.24, 0.59 + t * 0.23, 0.6 + t * 0.24);
    } else if (h > 55) {
      const t = Math.min(1, (h - 55) / 235);
      c.setRGB(0.42 + t * 0.16, 0.46 + t * 0.13, 0.41 + t * 0.18);
    } else if (h > 18 && Math.hypot(x - MOUNTAIN_PEAK.x, z - MOUNTAIN_PEAK.z) < MOUNTAIN_PEAK.radius + 140) {
      c.set('#557348');
    } else if (mud > 0.1 || lakeF > 0.02) {
      c.set('#5f5534');
    } else {
      const shade = 0.94 + Math.sin(x * 0.012) * Math.cos(z * 0.012) * 0.06;
      c.setRGB(0.32 * shade, 0.58 * shade, 0.26 * shade);
    }

    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  scene.add(mesh);
}

function buildBaseWater(scene) {
  const oceanTex = createOceanTexture();
  const geo = new THREE.PlaneGeometry(WORLD_SIZE * 2.4, WORLD_SIZE * 2.4);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    map: oceanTex,
    color: 0x1b7eb8,
    roughness: 0.22,
    metalness: 0.15,
    transparent: true,
    opacity: 0.84,
  });
  const waterMesh = new THREE.Mesh(geo, mat);
  waterMesh.position.set(HALF_WORLD, WATER_LEVEL, HALF_WORLD);
  waterMesh.receiveShadow = true;
  scene.add(waterMesh);

  const swampMat = new THREE.MeshStandardMaterial({
    color: 0x4d6b3c,
    roughness: 0.35,
    metalness: 0.08,
    transparent: true,
    opacity: 0.86,
  });
  for (const lk of SWAMP_LAKES) {
    const pond = new THREE.Mesh(new THREE.CircleGeometry(1, 28), swampMat);
    pond.rotation.x = -Math.PI / 2;
    pond.scale.set(lk.rx * 0.94, lk.rz * 0.94, 1);
    pond.position.set(lk.x, WATER_LEVEL + 0.1, lk.z);
    scene.add(pond);
  }

  return { waterMesh };
}

// ============================================================================
// ZONE 1: BERG & MOUNTAIN AREA (X: 0..1200m, Y: 2600..3800m)
// - #01 Mountain Summit (X: 1050, Y: 3520, h=410m) + Radio Mast
// - #02 Mountain Switchback Pass Road (L ~ 3450m, W = 8m) + Gravel Shoulder + Guardrails
// - #03 Viewpoint Lodge & Watchtower (X: 1120, Y: 3740)
// - Instanced Pines & Sculpted Alpine Cliffs/Rocks strictly inside Zone 1
// ============================================================================
function buildZone1Mountain(scene, rng, buildingPositions) {
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.88 });
  const shoulderMat = new THREE.MeshStandardMaterial({ color: 0x9c8462, roughness: 0.96 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.4 });
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });

  // --- #02 MOUNTAIN SWITCHBACK PASS ROAD (W = 8m, gravel shoulder, guardrails) ---
  if (MOUNTAIN_ROAD_PTS.length >= 2) {
    const curvePts = MOUNTAIN_ROAD_PTS.map(([wx, wz]) => new THREE.Vector3(wx, 0, wz));
    const curve = new THREE.CatmullRomCurve3(curvePts, false, 'centripetal', 0.45);
    const totalSubSegs = 220;
    const sampled = curve.getPoints(totalSubSegs);
    const roadW = MOUNTAIN_CONFIG.roadWidth; // 8 m
    const shoulderW = roadW + MOUNTAIN_CONFIG.shoulderWidth * 2; // 11.6 m

    for (let i = 0; i < sampled.length - 1; i++) {
      const p1 = sampled[i];
      const p2 = sampled[i + 1];
      const y1 = getTerrainHeight(p1.x, p1.z);
      const y2 = getTerrainHeight(p2.x, p2.z);
      const dx = p2.x - p1.x;
      const dz = p2.z - p1.z;
      const segLen = Math.hypot(dx, dz) + 0.9;
      const ang = Math.atan2(dx, dz);
      const pitch = Math.atan2(y2 - y1, Math.max(0.1, Math.hypot(dx, dz)));
      const mx = (p1.x + p2.x) * 0.5;
      const mz = (p1.z + p2.z) * 0.5;
      const my = (y1 + y2) * 0.5;

      // Gravel shoulder strip
      const sh = new THREE.Mesh(new THREE.BoxGeometry(shoulderW, 0.35, segLen), shoulderMat);
      sh.position.set(mx, my + 0.02, mz);
      sh.rotation.order = 'YXZ';
      sh.rotation.y = ang;
      sh.rotation.x = -pitch;
      sh.receiveShadow = true;
      scene.add(sh);

      // 8m Asphalt road surface
      const rd = new THREE.Mesh(new THREE.BoxGeometry(roadW, 0.32, segLen), roadMat);
      rd.position.set(mx, my + 0.14, mz);
      rd.rotation.order = 'YXZ';
      rd.rotation.y = ang;
      rd.rotation.x = -pitch;
      rd.receiveShadow = true;
      scene.add(rd);

      // Centerline dash every 2nd segment
      if (i % 2 === 0) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, segLen * 0.5), dashMat);
        dash.position.set(mx, my + 0.32, mz);
        dash.rotation.order = 'YXZ';
        dash.rotation.y = ang;
        dash.rotation.x = -pitch;
        scene.add(dash);
      }

      // Guardrails on downhill side (whichever side has lower terrain)
      const perpX = Math.cos(ang);
      const perpZ = -Math.sin(ang);
      const hLeft = getTerrainHeight(mx - perpX * 6, mz - perpZ * 6);
      const hRight = getTerrainHeight(mx + perpX * 6, mz + perpZ * 6);
      const side = hLeft < hRight ? -1 : 1;
      const rx = mx + perpX * side * (roadW * 0.5 + 0.55);
      const rz = mz + perpZ * side * (roadW * 0.5 + 0.55);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.85, segLen), railMat);
      rail.position.set(rx, my + 0.65, rz);
      rail.rotation.order = 'YXZ';
      rail.rotation.y = ang;
      rail.rotation.x = -pitch;
      scene.add(rail);

      // Guardrail post colliders spaced every 4 segments so cars stay safely on road
      if (i % 4 === 0 && i > 2 && i < sampled.length - 4) {
        addCircleCollider(rx, rz, 0.65);
      }
    }
  }

  // --- #01 MOUNTAIN SUMMIT (X: 1050, Y: 3520, h = 410m) & RADIO MAST ---
  const summitObj = ZONE1_OBJECTS.find((o) => o.id === '#01');
  const sx = summitObj ? summitObj.worldX : MOUNTAIN_PEAK.x;
  const sz = summitObj ? summitObj.worldZ : MOUNTAIN_PEAK.z;
  const sy = getTerrainHeight(sx, sz);

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.48, metalness: 0.3 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.48, metalness: 0.25 });
  const shedMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.72 });

  const sGrp = new THREE.Group();
  const plateau = new THREE.Mesh(new THREE.CylinderGeometry(20, 24, 3.5, 16), concreteMat);
  plateau.position.y = 1.2;
  plateau.receiveShadow = true;
  sGrp.add(plateau);

  // Radio Mast (red/white lattice sections + antenna spire + blinking beacon)
  for (let i = 0; i < 5; i++) {
    const sec = new THREE.Mesh(
      new THREE.CylinderGeometry(3.0 - i * 0.45, 3.6 - i * 0.45, 7.5, 6),
      i % 2 === 0 ? redMat : whiteMat
    );
    sec.position.y = 3 + i * 7.5 + 3.75;
    sec.castShadow = true;
    sGrp.add(sec);
  }
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.75, 16, 6), whiteMat);
  antenna.position.y = 48;
  const summitBeacon = new THREE.Mesh(
    new THREE.SphereGeometry(1.6, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xff2222, emissive: 0xff0000, emissiveIntensity: 1.6 })
  );
  summitBeacon.position.y = 56.5;

  // Summit Technical Cabin
  const techHut = new THREE.Mesh(new THREE.BoxGeometry(10, 5.5, 8), shedMat);
  techHut.position.set(11, 5.6, 4);
  techHut.castShadow = true;
  const summitSign = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 3.5),
    new THREE.MeshBasicMaterial({ map: createSignTexture('#01 SUMMIT 410m', '#0f172a', '#fde047') })
  );
  summitSign.position.set(11, 9.6, 8.2);
  sGrp.add(antenna, summitBeacon, techHut, summitSign);
  sGrp.position.set(sx, sy - 1.2, sz);
  scene.add(sGrp);

  addCircleCollider(sx, sz, 4.5);
  addBoxCollider(sx + 11, sz + 4, 11, 9);
  buildingPositions.push({ x: sx, z: sz, w: 28, d: 28 });

  // --- #03 VIEWPOINT LODGE & WATCHTOWER (X: 1120, Y: 3740) ---
  const lodgeObj = ZONE1_OBJECTS.find((o) => o.id === '#03');
  if (lodgeObj) {
    const lx = lodgeObj.worldX;
    const lz = lodgeObj.worldZ;
    const ly = getTerrainHeight(lx, lz);
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4a21, roughness: 0.88 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x5c3416, roughness: 0.9 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.72 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });

    const lGrp = new THREE.Group();
    // Foundation & Panoramic Viewing Terrace
    const foundation = new THREE.Mesh(new THREE.BoxGeometry(lodgeObj.width + 10, 4.5, lodgeObj.length + 10), stoneMat);
    foundation.position.y = 0.5;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(lodgeObj.width + 12, 0.8, lodgeObj.length + 12), woodMat);
    deck.position.y = 3.1;
    // Alpine Viewpoint Lodge (32m x 14m)
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(lodgeObj.width, 7.5, lodgeObj.length), woodMat);
    cabin.position.y = 7.2;
    cabin.castShadow = true;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(lodgeObj.width * 0.56, 5.5, 4), roofMat);
    roof.position.y = 13.7;
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1, 1, lodgeObj.length / lodgeObj.width + 0.15);
    const lodgeSign = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 4),
      new THREE.MeshBasicMaterial({ map: createSignTexture('#03 VIEWPOINT LODGE', '#5c3416', '#facc15') })
    );
    lodgeSign.position.set(0, 10.5, lodgeObj.length / 2 + 0.4);
    lGrp.add(foundation, deck, cabin, roof, lodgeSign);

    // Adjacent Wooden Fire Watchtower (h = 18m)
    const wtX = lodgeObj.width * 0.5 + 11;
    const wtGrp = new THREE.Group();
    for (const [px, pz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 16, 6), darkWoodMat);
      post.position.set(px, 8, pz);
      post.castShadow = true;
      wtGrp.add(post);
    }
    const wtPlat = new THREE.Mesh(new THREE.BoxGeometry(10.5, 1.0, 10.5), woodMat);
    wtPlat.position.y = 14.5;
    const wtCab = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.2, 7.2), woodMat);
    wtCab.position.y = 17.1;
    const wtRoof = new THREE.Mesh(new THREE.ConeGeometry(7.5, 4.2, 4), roofMat);
    wtRoof.position.y = 21.3;
    wtRoof.rotation.y = Math.PI / 4;
    wtGrp.add(wtPlat, wtCab, wtRoof);
    wtGrp.position.set(wtX, 0, 0);
    lGrp.add(wtGrp);

    lGrp.position.set(lx, ly - 1.5, lz);
    scene.add(lGrp);

    addBoxCollider(lx, lz, lodgeObj.width + 2, lodgeObj.length + 2);
    addBoxCollider(lx + wtX, lz, 10, 10);
    buildingPositions.push({ x: lx, z: lz, w: lodgeObj.width, d: lodgeObj.length });
  }

  // --- INSTANCED ALPINE ROCKS & STEEP CLIFFS (strictly inside Zone 1: X 0..1200, Y 2600..3800) ---
  const rockTex = createRockTexture();
  const rockGeo = createNaturalRockGeometry(3.1);
  const rockMat = new THREE.MeshStandardMaterial({ map: rockTex, color: 0x868d96, roughness: 0.92 });
  const rockTransforms = [];
  const bXY = MOUNTAIN_CONFIG.boundsXY;

  for (let attempt = 0; attempt < 600 && rockTransforms.length < 150; attempt++) {
    const px = bXY.xMin + 80 + rng() * (bXY.xMax - bXY.xMin - 80);
    const py = bXY.yMin + 40 + rng() * (bXY.yMax - bXY.yMin - 60);
    const wx = px;
    const wz = WORLD_SIZE - py;
    const { margin } = getIslandMask(wx, wz);
    if (margin < 35) continue;
    if (isOnMountainRoad(wx, wz)) continue;
    if (Math.hypot(wx - sx, wz - sz) < 34) continue;
    if (lodgeObj && Math.hypot(wx - lodgeObj.worldX, wz - lodgeObj.worldZ) < 42) continue;

    const h = getTerrainHeight(wx, wz);
    if (h < 18) continue;

    const r = 8 + rng() * 24;
    rockTransforms.push({
      x: wx,
      y: h + r * 0.12,
      z: wz,
      sx: r * (0.95 + rng() * 0.55),
      sy: r * (0.75 + rng() * 0.55),
      sz: r * (0.95 + rng() * 0.55),
      rx: rng() * 0.4,
      ry: rng() * Math.PI * 2,
      rz: rng() * 0.4,
    });
    if (r > 10) addCircleCollider(wx, wz, r * 0.7);
  }

  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockTransforms.length);
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < rockTransforms.length; i++) {
    const t = rockTransforms[i];
    dummy.position.set(t.x, t.y, t.z);
    dummy.scale.set(t.sx, t.sy, t.sz);
    dummy.rotation.set(t.rx, t.ry, t.rz);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  scene.add(rockInst);

  // --- INSTANCED PINE TREES (strictly inside Zone 1: X 0..1200, Y 2600..3800) ---
  const maxPines = 460;
  const trunkGeo = new THREE.CylinderGeometry(0.6, 1.0, 7.0, 6);
  const crown1Geo = new THREE.ConeGeometry(5.2, 13, 7);
  const crown2Geo = new THREE.ConeGeometry(3.8, 10, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.92 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x1e4d2b, roughness: 0.88 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, maxPines);
  const crowns1 = new THREE.InstancedMesh(crown1Geo, pineMat, maxPines);
  const crowns2 = new THREE.InstancedMesh(crown2Geo, pineMat, maxPines);
  let placed = 0;

  for (let attempt = 0; attempt < 2600 && placed < maxPines; attempt++) {
    const px = bXY.xMin + 80 + rng() * (bXY.xMax - bXY.xMin - 60);
    const py = bXY.yMin + 30 + rng() * (bXY.yMax - bXY.yMin - 30);
    const wx = px;
    const wz = WORLD_SIZE - py;
    const { margin } = getIslandMask(wx, wz);
    if (margin < 65) continue;
    if (isOnMountainRoad(wx, wz)) continue;
    if (Math.hypot(wx - sx, wz - sz) < 42) continue;
    if (lodgeObj && Math.hypot(wx - lodgeObj.worldX, wz - lodgeObj.worldZ) < 48) continue;

    const h = getTerrainHeight(wx, wz);
    // Natural alpine tree line (stop before rocky 270m+ summit)
    if (h < 3.5 || h > 265) continue;

    const sc = 0.85 + rng() * 0.85;
    const rotY = rng() * Math.PI * 2;
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(sc, sc, sc);

    dummy.position.set(wx, h + 3.4 * sc, wz);
    dummy.updateMatrix();
    trunks.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(wx, h + 10.5 * sc, wz);
    dummy.updateMatrix();
    crowns1.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(wx, h + 16.5 * sc, wz);
    dummy.updateMatrix();
    crowns2.setMatrixAt(placed, dummy.matrix);

    if (placed % 3 === 0) addCircleCollider(wx, wz, 1.4 * sc);
    placed++;
  }
  trunks.count = placed;
  crowns1.count = placed;
  crowns2.count = placed;
  trunks.instanceMatrix.needsUpdate = true;
  crowns1.instanceMatrix.needsUpdate = true;
  crowns2.instanceMatrix.needsUpdate = true;
  scene.add(trunks, crowns1, crowns2);

  return { summitBeacon };
}

// ============================================================================
// Toggleable 500m Terrain-Following Debug Coordinate Grid (0m .. 4200m)
// ============================================================================
function buildDebugGrid(scene, step = 500) {
  const group = new THREE.Group();
  const samples = 140;

  const gridLineMat = new THREE.LineBasicMaterial({
    color: 0xe2e8f0,
    transparent: true,
    opacity: 0.55,
  });
  const borderMat = new THREE.LineBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.9,
  });

  const ticks = [];
  for (let v = 0; v <= WORLD_SIZE; v += step) ticks.push(v);
  if (ticks[ticks.length - 1] !== WORLD_SIZE) ticks.push(WORLD_SIZE);

  for (const x of ticks) {
    const isBorder = x === 0 || x === WORLD_SIZE;
    const pts = [];
    for (let i = 0; i <= samples; i++) {
      const z = (i / samples) * WORLD_SIZE;
      const y = Math.max(getTerrainHeight(x, z), WATER_LEVEL) + 0.65;
      pts.push(new THREE.Vector3(x, y, z));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    group.add(new THREE.Line(geo, isBorder ? borderMat : gridLineMat));
  }

  for (const z of ticks) {
    const isBorder = z === 0 || z === WORLD_SIZE;
    const pts = [];
    for (let i = 0; i <= samples; i++) {
      const x = (i / samples) * WORLD_SIZE;
      const y = Math.max(getTerrainHeight(x, z), WATER_LEVEL) + 0.65;
      pts.push(new THREE.Vector3(x, y, z));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    group.add(new THREE.Line(geo, isBorder ? borderMat : gridLineMat));
  }

  scene.add(group);
  return group;
}
