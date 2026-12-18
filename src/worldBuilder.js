import * as THREE from 'three';
import {
  MAP_METRICS,
  MOUNTAIN_CONFIG,
  ZONE1_OBJECTS,
  HARBOR_CONFIG,
  ZONE2_OBJECTS,
  CITY_GRID,
  ZONE3_OBJECTS,
  SPECIAL_BUILDINGS,
  ENTERABLE_BUILDINGS,
  BUILDING_TYPES,
  WORKSHOPS,
  RUNWAY_CONFIG,
  AIRPORT_LANDMARKS,
  AIRPORT_MAIN_ROAD,
  SWAMP_CONFIG,
  SWAMP_BRIDGE,
  SWAMP_ACCESS_ROAD,
  SWAMP_BOARDWALKS,
  SWAMP_MUD_TRACKS,
  ZONE5_OBJECTS,
  RESORT_ISLAND_CONFIG,
  MAIN_BRIDGE_CONFIG,
  ISLAND_APPROACH_ROAD,
  ISLAND_LOOP_ROAD,
  ISLAND_MARINA,
  ISLAND_VILLAS,
  ZONE6_OBJECTS,
  generateCityBuildingLots,
} from './mapConfig.js';
import {
  WORLD_SIZE,
  HALF_WORLD,
  WATER_LEVEL,
  MOUNTAIN_PEAK,
  MOUNTAIN_ROAD_PTS,
  MOUNTAIN_WEST_DESCENT_PTS,
  PORT_AREA,
  CITY_STREETS_X,
  CITY_STREETS_Z,
  CITY_STREET_HALF_W,
  RUNWAY,
  RUNWAY_LENGTH,
  RUNWAY_DIR_X,
  RUNWAY_DIR_Z,
  RUNWAY_PERP_X,
  RUNWAY_PERP_Z,
  RUNWAY_ANGLE,
  LIGHTHOUSE_LOC,
  SWAMP_LAKES,
  getMainBridgeDeckY,
  getIslandMask,
  getRawTerrainHeight,
  getTerrainHeight,
  getLakeDepthFactor,
  getMudFactor,
  isOnMountainRoad,
  isOnPortQuay,
  isOnCityStreet,
  isOnConnectorRoad,
  isOnSwampMudTrack,
  isOnAirportTarmac,
  isInCityBounds,
  addBoxCollider,
  addOrientedBoxCollider,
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
  const nightWindowMats = [];

  // 1. Base Terrain Mesh (X: 0..4200m, Z: 0..4200m)
  buildBaseTerrain(scene);

  // 2. Surrounding Ocean & Shallow Swamp Basin Water
  const { waterMesh } = buildBaseWater(scene);

  // 3. ZONE 1: #01 Mountain Summit, #02 Switchback Pass Road, #03 Viewpoint Lodge/Watchtower + Instanced Pines & Cliffs
  const { summitBeacon } = buildZone1Mountain(scene, rng, buildingPositions);

  // 4. ZONE 2: Industrial Port (#04 Terminal, #05 Warehouses, #06 Authority & Cranes, 450x180 Container Yard, Ships, #W3 Port Garage)
  buildZone2Harbor(scene, rng, buildingPositions);

  // 5. ZONE 3: Urban Center (#10-#13 Special, #14-#17 Enterable, #W1-#W2 Workshops, Street Grid + Traffic Lights, B1-B10 Instanced)
  const { enterableDoors } = buildZone3City(scene, buildingPositions, nightWindowMats);

  // 6. ZONE 4: Airport (1400x45m Runway 09/27, Apron 620x280m, #20-#24, 1480m Main Road to City)
  const { radarDish, lighthouseBeam } = buildZone4Airport(scene, buildingPositions, nightWindowMats);

  // 7. ZONE 5: Swamp & Wetlands (#30 Boardwalks L=740m, #31 Bridge 180x12m, #32 Estuary W=110m, #33 Outpost & Watchtower, 920m Access Road)
  buildZone5Swamp(scene, rng, buildingPositions, nightWindowMats);

  // 8. ZONE 6: Resort Island (#41 Main Bridge 850x18m, 950m Coastal Loop, #40-1..12 Villas, #42 Ferry Pier & Marina, #W5 Island Service, Palms)
  const { marinaBoats } = buildZone6ResortIsland(scene, rng, buildingPositions, nightWindowMats);

  // Tag animated objects so static batching preserves all animations 100%
  if (summitBeacon) summitBeacon.userData.dynamic = true;
  if (radarDish) radarDish.userData.dynamic = true;
  if (lighthouseBeam) lighthouseBeam.userData.dynamic = true;
  if (waterMesh) waterMesh.userData.dynamic = true;
  if (enterableDoors) {
    for (const d of enterableDoors) {
      if (d.leftLeaf) d.leftLeaf.userData.dynamic = true;
      if (d.rightLeaf) d.rightLeaf.userData.dynamic = true;
    }
  }
  if (marinaBoats) {
    for (const b of marinaBoats) {
      if (b.mesh) b.mesh.userData.dynamic = true;
    }
  }

  // Collapse hundreds/thousands of static BoxGeometry meshes into GPU InstancedMeshes (identical visuals, ~80% fewer draw calls)
  batchStaticWorldMeshes(scene, nightWindowMats);

  // 9. Toggleable 500m Debug Coordinate Grid (0m .. 4200m)
  const debugGridGroup = buildDebugGrid(scene, MAP_METRICS.gridSpacing || 500);
  debugGridGroup.visible = true;

  return {
    buildingPositions,
    enterableDoors,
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
    update(dt, nightFactor = 0, nowSec = 0, focusPos = null) {
      if (summitBeacon) {
        summitBeacon.material.emissiveIntensity = Math.sin(nowSec * 3.6) > 0 ? 1.85 : 0.25;
      }
      if (radarDish) radarDish.rotation.y += dt * 1.1;
      if (lighthouseBeam) {
        lighthouseBeam.rotation.y += dt * 0.95;
        lighthouseBeam.visible = nightFactor > 0.15;
      }
      if (waterMesh) {
        waterMesh.position.y = WATER_LEVEL + Math.sin(nowSec * 1.1) * 0.08;
        if (waterMesh.material.map) {
          waterMesh.material.map.offset.x = (nowSec * 0.008) % 1;
          waterMesh.material.map.offset.y = (nowSec * 0.005) % 1;
        }
      }
      if (marinaBoats && marinaBoats.length > 0) {
        for (let i = 0; i < marinaBoats.length; i++) {
          const b = marinaBoats[i];
          b.mesh.position.y = b.baseY + Math.sin(nowSec * 1.6 + b.phase) * 0.16;
          b.mesh.rotation.z = Math.sin(nowSec * 1.2 + b.phase) * 0.04;
        }
      }
      const winEmissive = Math.max(0.05, nightFactor * 0.95);
      for (let i = 0; i < nightWindowMats.length; i++) {
        nightWindowMats[i].emissiveIntensity = winEmissive;
      }
      if (focusPos && enterableDoors.length > 0) {
        for (let i = 0; i < enterableDoors.length; i++) {
          const d = enterableDoors[i];
          const dist = Math.hypot(focusPos.x - d.doorWorldX, focusPos.z - d.doorWorldZ);
          const targetOpen = dist < 10.5 ? 1 : 0;
          d.openAmount += (targetOpen - d.openAmount) * Math.min(1, dt * 6.5);
          d.leftLeaf.position.x = -1.45 - d.openAmount * 2.2;
          d.rightLeaf.position.x = 1.45 + d.openAmount * 2.2;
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
    const h = getRawTerrainHeight(x, z);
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
    } else if (isOnAirportTarmac(x, z)) {
      c.set('#4b5563'); // Zone 4 Airport tarmac & apron
    } else if (isOnCityStreet(x, z) || isOnConnectorRoad(x, z)) {
      c.set('#374151');
    } else if (isInCityBounds(x, z)) {
      c.set('#64748b'); // Zone 3 urban concrete ground
    } else if (isOnPortQuay(x, z)) {
      c.set('#7a8594'); // Zone 2 Industrial Port concrete
    } else if (isOnMountainRoad(x, z)) {
      c.set('#7a6c57'); // Gravel shoulder under switchback road
    } else if (isOnSwampMudTrack(x, z)) {
      c.set('#5b4428'); // Zone 5 muddy offroad tracks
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

  // --- #02 SERPENTINENSTRASSE & WESTLICHE BERGABFAHRT (W = 8m, gravel shoulder, guardrails) ---
  const buildMountainCurve = (pts2d, roadW, shPad, totalSubSegs) => {
    if (!pts2d || pts2d.length < 2) return;
    const curvePts = pts2d.map(([wx, wz]) => new THREE.Vector3(wx, 0, wz));
    const curve = new THREE.CatmullRomCurve3(curvePts, false, 'centripetal', 0.45);
    const sampled = curve.getPoints(totalSubSegs);
    const shoulderW = roadW + shPad * 2;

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

      const sh = new THREE.Mesh(new THREE.BoxGeometry(shoulderW, 0.35, segLen), shoulderMat);
      sh.position.set(mx, my + 0.02, mz);
      sh.rotation.order = 'YXZ';
      sh.rotation.y = ang;
      sh.rotation.x = -pitch;
      sh.receiveShadow = true;
      scene.add(sh);

      const rd = new THREE.Mesh(new THREE.BoxGeometry(roadW, 0.32, segLen), roadMat);
      rd.position.set(mx, my + 0.14, mz);
      rd.rotation.order = 'YXZ';
      rd.rotation.y = ang;
      rd.rotation.x = -pitch;
      rd.receiveShadow = true;
      scene.add(rd);

      if (i % 2 === 0) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, segLen * 0.5), dashMat);
        dash.position.set(mx, my + 0.32, mz);
        dash.rotation.order = 'YXZ';
        dash.rotation.y = ang;
        dash.rotation.x = -pitch;
        scene.add(dash);
      }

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

      if (i % 4 === 0 && i > 2 && i < sampled.length - 4) {
        addCircleCollider(rx, rz, 0.65);
      }
    }
  };

  buildMountainCurve(MOUNTAIN_ROAD_PTS, MOUNTAIN_CONFIG.roadWidth, MOUNTAIN_CONFIG.shoulderWidth, 200);
  buildMountainCurve(MOUNTAIN_WEST_DESCENT_PTS, MOUNTAIN_CONFIG.westDescentWidth || 8, 1.6, 65);

  // --- #01 MOUNTAIN SUMMIT (20x20 m, Gipfel Y = 410m, Turm +45m) & SENDETURM ---
  const summitObj = ZONE1_OBJECTS.find((o) => o.id === '#01');
  const sx = summitObj ? summitObj.worldX : MOUNTAIN_PEAK.x;
  const sz = summitObj ? summitObj.worldZ : MOUNTAIN_PEAK.z;
  const sw = summitObj ? summitObj.width : 20;
  const sd = summitObj ? summitObj.length : 20;
  const sy = getTerrainHeight(sx, sz);

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.48, metalness: 0.3 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.48, metalness: 0.25 });
  const shedMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.72 });

  const sGrp = new THREE.Group();
  const plateau = new THREE.Mesh(new THREE.BoxGeometry(sw, 3.2, sd), concreteMat);
  plateau.position.y = 1.2;
  plateau.receiveShadow = true;
  sGrp.add(plateau);

  // Sendeturm (+45m total above summit)
  for (let i = 0; i < 5; i++) {
    const sec = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6 - i * 0.38, 3.1 - i * 0.38, 6.8, 6),
      i % 2 === 0 ? redMat : whiteMat
    );
    sec.position.y = 2.8 + i * 6.8 + 3.4;
    sec.castShadow = true;
    sGrp.add(sec);
  }
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.65, 9, 6), whiteMat);
  antenna.position.y = 41.3;
  const summitBeacon = new THREE.Mesh(
    new THREE.SphereGeometry(1.4, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xff2222, emissive: 0xff0000, emissiveIntensity: 1.6 })
  );
  summitBeacon.position.y = 46.2;

  const techHut = new THREE.Mesh(new THREE.BoxGeometry(7, 4.5, 6), shedMat);
  techHut.position.set(5.5, 5.0, 5.5);
  techHut.castShadow = true;
  const summitSign = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 3.5),
    new THREE.MeshBasicMaterial({ map: createSignTexture('#01 SUMMIT 410m', '#0f172a', '#fde047') })
  );
  summitSign.position.set(5.5, 8.6, 8.7);
  sGrp.add(antenna, summitBeacon, techHut, summitSign);
  sGrp.position.set(sx, sy - 1.2, sz);
  scene.add(sGrp);

  addBoxCollider(sx, sz, sw, sd);
  buildingPositions.push({ x: sx, z: sz, w: sw, d: sd });

  // --- #03 VIEWPOINT LODGE / HÜTTE (28x18 m, Y ~ 290m) ---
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
    const foundation = new THREE.Mesh(new THREE.BoxGeometry(lodgeObj.width + 6, 4.5, lodgeObj.length + 6), stoneMat);
    foundation.position.y = 0.5;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(lodgeObj.width + 8, 0.8, lodgeObj.length + 8), woodMat);
    deck.position.y = 3.1;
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

    const wtX = lodgeObj.width * 0.5 + 10;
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

    addBoxCollider(lx, lz, lodgeObj.width, lodgeObj.length);
    addBoxCollider(lx + wtX, lz, 10, 10);
    buildingPositions.push({ x: lx, z: lz, w: lodgeObj.width, d: lodgeObj.length });
  }

  // --- INSTANCED ALPINE ROCKS & NADELBÄUME in X [250..1350], PlanZ [2750..3950] ---
  const rockTex = createRockTexture();
  const rockGeo = createNaturalRockGeometry(3.1);
  const rockMat = new THREE.MeshStandardMaterial({ map: rockTex, color: 0x868d96, roughness: 0.92 });
  const rockTransforms = [];
  const bXY = MOUNTAIN_CONFIG.instancingBoundsXY || MOUNTAIN_CONFIG.boundsXY;

  for (let attempt = 0; attempt < 650 && rockTransforms.length < 160; attempt++) {
    const px = bXY.xMin + rng() * (bXY.xMax - bXY.xMin);
    const py = bXY.yMin + rng() * (bXY.yMax - bXY.yMin);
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

  // --- INSTANCED PINE TREES in X [250..1350], PlanZ [2750..3950] ---
  const maxPines = 480;
  const trunkGeo = new THREE.CylinderGeometry(0.6, 1.0, 7.0, 6);
  const crown1Geo = new THREE.ConeGeometry(5.2, 13, 7);
  const crown2Geo = new THREE.ConeGeometry(3.8, 10, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.92 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x1e4d2b, roughness: 0.88 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, maxPines);
  const crowns1 = new THREE.InstancedMesh(crown1Geo, pineMat, maxPines);
  const crowns2 = new THREE.InstancedMesh(crown2Geo, pineMat, maxPines);
  let placed = 0;

  for (let attempt = 0; attempt < 2800 && placed < maxPines; attempt++) {
    const px = bXY.xMin + rng() * (bXY.xMax - bXY.xMin);
    const py = bXY.yMin + rng() * (bXY.yMax - bXY.yMin);
    const wx = px;
    const wz = WORLD_SIZE - py;
    const { margin } = getIslandMask(wx, wz);
    if (margin < 55) continue;
    if (isOnMountainRoad(wx, wz)) continue;
    if (Math.hypot(wx - sx, wz - sz) < 42) continue;
    if (lodgeObj && Math.hypot(wx - lodgeObj.worldX, wz - lodgeObj.worldZ) < 48) continue;

    const h = getTerrainHeight(wx, wz);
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
// ZONE 2: HAFEN / INDUSTRIAL PORT (X: 0..850m, Y: 1400..2600m)
// - Quay & Main Berth (L=420m), Berth 1 (320m) & Berth 2 (240m) Cargo Ships
// - Container Yard (450m x 180m, instanced stacked containers + colliders)
// - #04 Port Terminal (110m x 75m)
// - #05 Port Warehouses (165m x 80m)
// - #06 Port Authority & 4 Verladekräne / Containerbrücken
// - #W3 Port Garage / Hafenwerkstatt (55m x 40m at X:780, Y:1540) with lifts
// ============================================================================
function buildZone2Harbor(scene, rng, buildingPositions) {
  const quayY = HARBOR_CONFIG.height ?? 2.6;
  const quayMat = new THREE.MeshStandardMaterial({ color: 0x8b95a3, roughness: 0.86 });
  const edgeYellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.65 });
  const craneRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45, metalness: 0.4 });
  const craneWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 });
  const hallWallMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.72 });
  const hallRoofMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.3 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
  const adminMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2, metalness: 0.6 });

  // Concrete Quay Block (X: 180..660, PlanZ: 1520..2520)
  const quayW = PORT_AREA.xMax - PORT_AREA.xMin;
  const quayD = PORT_AREA.zMax - PORT_AREA.zMin;
  const quay = new THREE.Mesh(new THREE.BoxGeometry(quayW, 6.2, quayD), quayMat);
  quay.position.set((PORT_AREA.xMin + PORT_AREA.xMax) / 2, quayY - 3.1, (PORT_AREA.zMin + PORT_AREA.zMax) / 2);
  quay.receiveShadow = true;
  scene.add(quay);

  // Kaimauer-Wegpunkte (Nord-Kai, Hauptanleger West, Liegeplatz 1, Liegeplatz 2, Süd-Kai)
  for (const qw of HARBOR_CONFIG.quayWalls || []) {
    const pts = qw.pointsWorld || [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, z1] = pts[i];
      const [x2, z2] = pts[i + 1];
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 1) continue;
      const ang = Math.atan2(x2 - x1, z2 - z1);
      const mx = (x1 + x2) / 2;
      const mz = (z1 + z2) / 2;
      const curb = new THREE.Mesh(new THREE.BoxGeometry(qw.width || 6, 6.4, len), quayMat);
      curb.position.set(mx, quayY - 3.1, mz);
      curb.rotation.y = ang;
      curb.receiveShadow = true;
      scene.add(curb);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, len), edgeYellowMat);
      stripe.position.set(mx, quayY + 0.12, mz);
      stripe.rotation.y = ang;
      scene.add(stripe);
    }
  }

  // 4 Container Gantry Cranes (#06) along West Quay Wall (X: 195, Z: 2420 / 2240 / 2040 / 1880)
  for (const cr of HARBOR_CONFIG.cranes) {
    const crane = new THREE.Group();
    const legGeo = new THREE.BoxGeometry(3.4, 48, 3.4);
    for (const [lx, lz] of [[-12, -12], [12, -12], [-12, 12], [12, 12]]) {
      const leg = new THREE.Mesh(legGeo, craneRedMat);
      leg.position.set(lx, 24, lz);
      leg.castShadow = true;
      crane.add(leg);
    }
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(28, 3.5, 28), craneRedMat);
    crossBeam.position.y = 32;
    const boom = new THREE.Mesh(new THREE.BoxGeometry(96, 4.8, 6.5), craneWhiteMat);
    boom.position.set(-16, 48, 0);
    boom.castShadow = true;
    crane.add(crossBeam, boom);
    crane.position.set(cr.x, quayY, cr.z);
    scene.add(crane);
    addBoxCollider(cr.x, cr.z, 26, 26);
  }

  // #04 Port Terminal (110m x 75m, h = 18m)
  const pt = ZONE2_OBJECTS.find((o) => o.id === '#04');
  if (pt) {
    const grp = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(pt.width, pt.height, pt.length), adminMat);
    body.position.y = pt.height / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    const glass = new THREE.Mesh(new THREE.BoxGeometry(pt.width - 10, pt.height * 0.45, pt.length + 0.8), glassMat);
    glass.position.y = pt.height * 0.55;
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 5.5),
      new THREE.MeshBasicMaterial({ map: createSignTexture('#04 PORT TERMINAL', '#0f172a', '#38bdf8') })
    );
    sign.position.set(0, pt.height - 3.5, pt.length / 2 + 0.6);
    grp.add(body, glass, sign);
    grp.position.set(pt.worldX, quayY, pt.worldZ);
    scene.add(grp);
    addBoxCollider(pt.worldX, pt.worldZ, pt.width, pt.length);
    buildingPositions.push({ x: pt.worldX, z: pt.worldZ, w: pt.width, d: pt.length });
  }

  // #05 Hafenhalle A (165m x 80m, h=16m) & #05 Hafenhalle B (150m x 75m, h=16m)
  const warehouses = ZONE2_OBJECTS.filter((o) => o.type === 'port_warehouses');
  for (const wh of warehouses) {
    const grp = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(wh.width, wh.height, wh.length), hallWallMat);
    body.position.y = wh.height / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    const roof = new THREE.Mesh(
      new THREE.CylinderGeometry(wh.length * 0.51, wh.length * 0.51, wh.width + 2, 12, 1, false, 0, Math.PI),
      hallRoofMat
    );
    roof.rotation.z = Math.PI / 2;
    roof.rotation.x = Math.PI / 2;
    roof.position.y = wh.height;
    roof.scale.set(1, 0.3, 1);
    grp.add(body, roof);
    for (let d = -3; d <= 3; d++) {
      const gate = new THREE.Mesh(new THREE.BoxGeometry(11, 9, 0.8), doorMat);
      gate.position.set(d * 20, 4.5, wh.length / 2 + 0.3);
      grp.add(gate);
    }
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 5.5),
      new THREE.MeshBasicMaterial({ map: createSignTexture(wh.name.toUpperCase(), '#1e293b', '#f8fafc') })
    );
    sign.position.set(0, wh.height - 4, wh.length / 2 + 0.6);
    grp.add(sign);
    grp.position.set(wh.worldX, quayY, wh.worldZ);
    scene.add(grp);
    addBoxCollider(wh.worldX, wh.worldZ, wh.width, wh.length);
    buildingPositions.push({ x: wh.worldX, z: wh.worldZ, w: wh.width, d: wh.length });
  }

  // #06 Port Authority HQ (45m x 35m, h = 28m)
  const pa = ZONE2_OBJECTS.find((o) => o.id === '#06');
  if (pa) {
    const grp = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(pa.width, pa.height, pa.length), adminMat);
    body.position.y = pa.height / 2;
    body.castShadow = true;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(pa.width * 0.55, 6, pa.length * 0.55), glassMat);
    cab.position.y = pa.height + 3;
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 5),
      new THREE.MeshBasicMaterial({ map: createSignTexture('#06 PORT AUTHORITY', '#0f172a', '#fde047') })
    );
    sign.position.set(0, pa.height - 3.5, pa.length / 2 + 0.5);
    grp.add(body, cab, sign);
    grp.position.set(pa.worldX, quayY, pa.worldZ);
    scene.add(grp);
    addBoxCollider(pa.worldX, pa.worldZ, pa.width, pa.length);
    buildingPositions.push({ x: pa.worldX, z: pa.worldZ, w: pa.width, d: pa.length });
  }

  // #W3 Port Garage / Hafenwerkstatt (55m x 40m at X:620, PlanZ:1620) — Drive-in Repair & Tuning Spot!
  const w3 = ZONE2_OBJECTS.find((o) => o.id === '#W3');
  if (w3) {
    const grp = new THREE.Group();
    const gWallMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.72 });
    const gAccentMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 });
    const liftMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4, metalness: 0.5 });
    const padMat = new THREE.MeshBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.7, side: THREE.DoubleSide });
    const { width: w, length: d, height: h } = w3;
    const t = 1.2;

    const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, d), doorMat);
    floor.position.y = 0.15;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1.5, 1.2, d + 1.5), gAccentMat);
    roof.position.y = h + 0.6;
    roof.castShadow = true;
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, h, t), gWallMat);
    backWall.position.set(0, h / 2, -d / 2 + t / 2);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(t, h, d), gWallMat);
    leftWall.position.set(-w / 2 + t / 2, h / 2, 0);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(t, h, d), gWallMat);
    rightWall.position.set(w / 2 - t / 2, h / 2, 0);
    grp.add(floor, roof, backWall, leftWall, rightWall);

    for (const lx of [-12, 12]) {
      for (const px of [-2.4, 2.4]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.65, 6.2, 0.65), liftMat);
        post.position.set(lx + px, 3.1, -3);
        grp.add(post);
      }
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.35, 7.5), liftMat);
      ramp.position.set(lx, 1.4, -3);
      grp.add(ramp);
    }

    const ring = new THREE.Mesh(new THREE.RingGeometry(4.5, 6.0, 28), padMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.36, 4);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 5),
      new THREE.MeshBasicMaterial({ map: createSignTexture('#W3 PORT GARAGE', '#ea580c', '#ffffff') })
    );
    sign.position.set(0, h + 3.2, d / 2 + 0.3);
    grp.add(ring, sign);

    grp.position.set(w3.worldX, quayY, w3.worldZ);
    scene.add(grp);

    addBoxCollider(w3.worldX, w3.worldZ - d / 2 + t / 2, w, t + 0.6);
    addBoxCollider(w3.worldX - w / 2 + t / 2, w3.worldZ, t + 0.6, d);
    addBoxCollider(w3.worldX + w / 2 - t / 2, w3.worldZ, t + 0.6, d);
    buildingPositions.push({ x: w3.worldX, z: w3.worldZ, w, d });
  }

  // Container Yard (start [85, 1985] to end [535, 2165], Container h = 3..9m)
  // Place stacks cleanly on dry quay (X >= PORT_AREA.xMin + 24) without overlapping warehouses/buildings
  const cy = HARBOR_CONFIG.containerYard;
  const containerColors = [0xdc2626, 0x2563eb, 0x16a34a, 0xea580c, 0x64748b, 0x0284c7];
  const cGeo = new THREE.BoxGeometry(12, 3.0, 26);
  const cMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 });
  const containers = [];
  const dryMinX = Math.max(cy.minX + 16, PORT_AREA.xMin + 28);
  const dryMaxX = cy.maxX - 16;
  const dryMinZ = cy.minZ + 18;
  const dryMaxZ = cy.maxZ - 18;

  for (let bx = dryMinX; bx <= dryMaxX; bx += 22) {
    for (let bz = dryMinZ; bz <= dryMaxZ; bz += 36) {
      let overlap = false;
      for (const obj of ZONE2_OBJECTS) {
        if (Math.abs(bx - obj.worldX) < obj.width / 2 + 10 && Math.abs(bz - obj.worldZ) < obj.length / 2 + 16) {
          overlap = true;
          break;
        }
      }
      if (overlap) continue;
      const stacks = 1 + Math.floor(rng() * 3); // 3m, 6m, or 9m height
      for (let st = 0; st < stacks; st++) {
        containers.push({
          x: bx,
          y: quayY + 1.5 + st * 3.04,
          z: bz,
          color: containerColors[Math.floor(rng() * containerColors.length)],
        });
      }
      addBoxCollider(bx, bz, 12.5, 26.5);
      buildingPositions.push({ x: bx, z: bz, w: 13, d: 27 });
    }
  }

  if (containers.length > 0) {
    const cInst = new THREE.InstancedMesh(cGeo, cMat, containers.length);
    cInst.castShadow = true;
    cInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const colObj = new THREE.Color();
    for (let i = 0; i < containers.length; i++) {
      const ct = containers[i];
      dummy.position.set(ct.x, ct.y, ct.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      cInst.setMatrixAt(i, dummy.matrix);
      colObj.setHex(ct.color);
      cInst.setColorAt(i, colObj);
    }
    cInst.instanceMatrix.needsUpdate = true;
    if (cInst.instanceColor) cInst.instanceColor.needsUpdate = true;
    scene.add(cInst);
  }

  // 3 Moored Cargo Ships: Schiff 1 (95, 2260, 190x32), Schiff 2 (105, 1920, 175x30), Schiff 3 (390, 1640, 150x28 EW)
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
  const redHull = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.75 });
  const cargoMats = containerColors.map((hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.65 }));

  for (let si = 0; si < HARBOR_CONFIG.berths.ships.length; si++) {
    const sp = HARBOR_CONFIG.berths.ships[si];
    const ship = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(sp.width, 13, sp.length), hullMat);
    hull.position.y = 4.5;
    hull.castShadow = true;
    const keel = new THREE.Mesh(new THREE.BoxGeometry(sp.width - 2, 4, sp.length - 8), redHull);
    keel.position.y = -2;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(sp.width * 0.82, 24, 24), craneWhiteMat);
    bridge.position.set(0, 19, sp.length * 0.36);
    ship.add(hull, keel, bridge);
    const numStacks = Math.floor(sp.length / 40);
    for (let k = 0; k < numStacks; k++) {
      const cargo = new THREE.Mesh(
        new THREE.BoxGeometry(sp.width * 0.68, 11, 28),
        cargoMats[(k + si * 2) % cargoMats.length]
      );
      cargo.position.set(0, 15.5, -sp.length * 0.36 + k * 34);
      ship.add(cargo);
    }
    const isEW = sp.orientation === 'EW';
    ship.position.set(sp.x, WATER_LEVEL + 1.5, sp.z);
    if (isEW) ship.rotation.y = Math.PI / 2;
    scene.add(ship);
    addBoxCollider(sp.x, sp.z, (isEW ? sp.length : sp.width) + 2, (isEW ? sp.width : sp.length) + 2);
  }

  // Small Harbor Craft in South Basin
  for (let b = 0; b < 5; b++) {
    const boat = new THREE.Mesh(new THREE.BoxGeometry(6, 2.8, 16), craneWhiteMat);
    boat.position.set(PORT_AREA.xMin + 50 + b * 48, WATER_LEVEL + 1.2, PORT_AREA.zMax + 34);
    scene.add(boat);
  }
}

// ============================================================================
// ZONE 3: URBAN CENTER / STADT (X: 600..1900m, Y: 1500..2500m)
// - Street Grid with Sidewalks, Markings & Traffic Lights (W = 18m..24m)
// - #10 Hospital (120x95x35 + Helipad), #11 Police (75x60x18), #12 Fire (60x45), #13 Dealership (80x55)
// - #14 Rathaus (90x65), #15 Mall (140x110), #16 Bank/Vault (50x40), #17 Grand Hotel (85x70) — ALL ENTERABLE
// - #W1 Main Workshop & #W2 NE Workshop (Drive-in Repair/Tuning Bays)
// - 10 Architectural Building Variants (B1-B10) via THREE.InstancedMesh
// ============================================================================
function buildZone3City(scene, buildingPositions, nightWindowMats) {
  const y = CITY_GRID.height;
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x2b333e, roughness: 0.86 });
  const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.88 });
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5, roughness: 0.5 });
  const redLightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const yellowLightMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const greenLightMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.12,
    roughness: 0.2,
    metalness: 0.55,
  });
  nightWindowMats.push(glassMat);

  // --- 1. CITY STREET NETWORK (7 named streets from blueprint waypoints + Sidewalks + Markings + Traffic Lights) ---
  for (let si = 0; si < (CITY_GRID.streets || []).length; si++) {
    const st = CITY_GRID.streets[si];
    const pts = st.pointsWorld;
    const w = st.width;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, z1] = pts[i];
      const [x2, z2] = pts[i + 1];
      const segLen = Math.hypot(x2 - x1, z2 - z1);
      if (segLen < 1) continue;
      const ang = Math.atan2(x2 - x1, z2 - z1);
      const mx = (x1 + x2) / 2;
      const mz = (z1 + z2) / 2;
      const yLift = 0.05 + si * 0.004;

      const sw = new THREE.Mesh(new THREE.PlaneGeometry(w + 6, segLen + 6), sidewalkMat);
      sw.rotation.order = 'YXZ';
      sw.rotation.y = ang;
      sw.rotation.x = -Math.PI / 2;
      sw.position.set(mx, y + yLift, mz);
      sw.receiveShadow = true;

      const rd = new THREE.Mesh(new THREE.PlaneGeometry(w, segLen + 2), roadMat);
      rd.rotation.order = 'YXZ';
      rd.rotation.y = ang;
      rd.rotation.x = -Math.PI / 2;
      rd.position.set(mx, y + yLift + 0.05, mz);
      rd.receiveShadow = true;
      scene.add(sw, rd);

      const dirX = (x2 - x1) / segLen;
      const dirZ = (z2 - z1) / segLen;
      for (let d = 16; d < segLen - 16; d += 24) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 8), dashMat);
        dash.rotation.order = 'YXZ';
        dash.rotation.y = ang;
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(x1 + dirX * d, y + yLift + 0.09, z1 + dirZ * d);
        scene.add(dash);
      }
    }
  }

  // Traffic Lights at major intersections
  for (let ix = 0; ix < CITY_STREETS_X.length; ix++) {
    for (let iz = 0; iz < CITY_STREETS_Z.length; iz++) {
      if ((ix + iz) % 2 !== 0) continue;
      const cx = CITY_STREETS_X[ix] + CITY_STREET_HALF_W + 2.2;
      const cz = CITY_STREETS_Z[iz] + CITY_STREET_HALF_W + 2.2;
      const tl = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 7.2, 6), poleMat);
      post.position.y = 3.6;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.22, 0.22), poleMat);
      arm.position.set(-1.8, 6.9, 0);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.8, 0.6), poleMat);
      box.position.set(-3.2, 6.2, 0);
      const rL = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), redLightMat);
      rL.position.set(-3.2, 6.7, 0.3);
      const yL = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), yellowLightMat);
      yL.position.set(-3.2, 6.2, 0.3);
      const gL = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), greenLightMat);
      gL.position.set(-3.2, 5.7, 0.3);
      tl.add(post, arm, box, rL, yL, gL);
      tl.position.set(cx, y, cz);
      scene.add(tl);
    }
  }

  // --- 2. SPECIAL CITY BUILDINGS (#10 Hospital, #11 Police, #12 Fire, #13 Dealership) ---
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
  const blueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72 });

  // #10 Krankenhaus (120m x 95m, h=35m, Rooftop H-Helipad at (1470, 1840))
  const h = SPECIAL_BUILDINGS.hospital;
  const hGrp = new THREE.Group();
  const hBody = new THREE.Mesh(new THREE.BoxGeometry(h.w, h.h, h.d), whiteMat);
  hBody.position.y = h.h / 2;
  hBody.castShadow = true;
  const hGlass = new THREE.Mesh(new THREE.BoxGeometry(h.w + 0.5, h.h * 0.52, h.d + 0.5), glassMat);
  hGlass.position.y = h.h * 0.56;
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(5, 16, 1.2), redMat);
  crossV.position.set(0, 24, h.d / 2 + 0.6);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(16, 5, 1.2), redMat);
  crossH.position.set(0, 24, h.d / 2 + 0.6);
  // Rooftop Helipad ('H') positioned at blueprint helipad coordinate (1470, 1840) clamped to roof
  const hpOffX = Math.max(-h.w / 2 + 18, Math.min(h.w / 2 - 18, (h.helipadX ?? h.x + 22) - h.x));
  const hpOffZ = Math.max(-h.d / 2 + 18, Math.min(h.d / 2 - 18, (h.helipadZ ?? h.z) - h.z));
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 0.5, 24), darkMat);
  pad.position.set(hpOffX, h.h + 0.3, hpOffZ);
  const ring = new THREE.Mesh(new THREE.RingGeometry(12.0, 14.5, 24), redMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(hpOffX, h.h + 0.6, hpOffZ);
  const hSign = new THREE.Mesh(
    new THREE.PlaneGeometry(28, 5.5),
    new THREE.MeshBasicMaterial({ map: createSignTexture('#10 KRANKENHAUS', '#dc2626', '#ffffff') })
  );
  hSign.position.set(0, h.h - 4, h.d / 2 + 0.7);
  hGrp.add(hBody, hGlass, crossV, crossH, pad, ring, hSign);
  hGrp.position.set(h.x, y, h.z);
  scene.add(hGrp);
  addBoxCollider(h.x, h.z, h.w, h.d);
  buildingPositions.push({ x: h.x, z: h.z, w: h.w, d: h.d });

  // #11 Polizeistation (75m x 60m, h=18m)
  const pol = SPECIAL_BUILDINGS.police;
  const pGrp = new THREE.Group();
  const pBody = new THREE.Mesh(new THREE.BoxGeometry(pol.w, pol.h, pol.d), whiteMat);
  pBody.position.y = pol.h / 2;
  pBody.castShadow = true;
  const pStripe = new THREE.Mesh(new THREE.BoxGeometry(pol.w + 0.6, 3.2, pol.d + 0.6), blueMat);
  pStripe.position.y = pol.h - 1.6;
  const pGlass = new THREE.Mesh(new THREE.BoxGeometry(pol.w * 0.75, 7, pol.d + 0.6), glassMat);
  pGlass.position.y = 8;
  const pSign = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 5),
    new THREE.MeshBasicMaterial({ map: createSignTexture('#11 POLIZEI', '#1d4ed8', '#ffffff') })
  );
  pSign.position.set(0, pol.h + 2.8, pol.d / 2 + 0.4);
  pGrp.add(pBody, pStripe, pGlass, pSign);
  pGrp.position.set(pol.x, y, pol.z);
  scene.add(pGrp);
  addBoxCollider(pol.x, pol.z, pol.w, pol.d);
  buildingPositions.push({ x: pol.x, z: pol.z, w: pol.w, d: pol.d });

  // #12 Feuerwehr (60m x 45m, h=14m)
  const fs = SPECIAL_BUILDINGS.fireStation;
  const fGrp = new THREE.Group();
  const fBody = new THREE.Mesh(new THREE.BoxGeometry(fs.w, fs.h, fs.d), redMat);
  fBody.position.y = fs.h / 2;
  fBody.castShadow = true;
  const fTower = new THREE.Mesh(new THREE.BoxGeometry(10, 26, 10), redMat);
  fTower.position.set(fs.w / 2 - 8, 13, -fs.d / 2 + 8);
  for (const gx of [-16, 0, 16]) {
    const gate = new THREE.Mesh(new THREE.BoxGeometry(10, 7.5, 0.8), darkMat);
    gate.position.set(gx, 3.75, fs.d / 2 + 0.3);
    fGrp.add(gate);
  }
  const fSign = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 5),
    new THREE.MeshBasicMaterial({ map: createSignTexture('#12 FEUERWEHR', '#991b1b', '#ffffff') })
  );
  fSign.position.set(0, fs.h - 2.2, fs.d / 2 + 0.5);
  fGrp.add(fBody, fTower, fSign);
  fGrp.position.set(fs.x, y, fs.z);
  scene.add(fGrp);
  addBoxCollider(fs.x, fs.z, fs.w, fs.d);
  buildingPositions.push({ x: fs.x, z: fs.z, w: fs.w, d: fs.d });

  // #13 Autohaus / Car Dealership (80m x 55m, h=14m)
  const dl = SPECIAL_BUILDINGS.dealership;
  const dGrp = new THREE.Group();
  const dBody = new THREE.Mesh(new THREE.BoxGeometry(dl.w, dl.h, dl.d), whiteMat);
  dBody.position.y = dl.h / 2;
  dBody.castShadow = true;
  const dGlass = new THREE.Mesh(new THREE.BoxGeometry(dl.w - 4, dl.h * 0.65, dl.d + 0.8), glassMat);
  dGlass.position.y = dl.h * 0.45;
  const dFascia = new THREE.Mesh(new THREE.BoxGeometry(dl.w + 1, 2.8, dl.d + 1), blueMat);
  dFascia.position.y = dl.h;
  const dSign = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 5),
    new THREE.MeshBasicMaterial({ map: createSignTexture('#13 AUTOHAUS', '#0f172a', '#38bdf8') })
  );
  dSign.position.set(0, dl.h + 3, dl.d / 2 + 0.5);
  dGrp.add(dBody, dGlass, dFascia, dSign);
  dGrp.position.set(dl.x, y, dl.z);
  scene.add(dGrp);
  addBoxCollider(dl.x, dl.z, dl.w, dl.d);
  buildingPositions.push({ x: dl.x, z: dl.z, w: dl.w, d: dl.d });

  // --- 3. 4 ENTERABLE BUILDINGS (#14 Rathaus, #15 Mall, #16 Bank/Vault, #17 Grand Hotel) ---
  const enterableDoors = [];
  const glassDoorMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.55,
    roughness: 0.15,
    metalness: 0.35,
  });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
  const matWelcome = new THREE.MeshBasicMaterial({ color: 0x22c55e });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });
  const counterMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.8 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.35, metalness: 0.75 });
  const lightPanelMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfde047,
    emissiveIntensity: 0.9,
  });
  nightWindowMats.push(lightPanelMat);

  const themePalette = {
    cityhall: { wall: 0xe7e5e4, accent: 0x1e3a5f, floor: 0xcbd5e1, sign: '#14 RATHAUS' },
    mall: { wall: 0xf8fafc, accent: 0x16a34a, floor: 0xe2e8f0, sign: '#15 SHOPPING MALL' },
    bank: { wall: 0xd6d3d1, accent: 0xb45309, floor: 0x334155, sign: '#16 BANK / VAULT' },
    hotel: { wall: 0xfef3c7, accent: 0x991b1b, floor: 0x78350f, sign: '#17 GRAND HOTEL' },
  };

  for (const cfg of ENTERABLE_BUILDINGS) {
    const pal = themePalette[cfg.theme] || themePalette.cityhall;
    const grp = new THREE.Group();
    const wallMat = new THREE.MeshStandardMaterial({ color: pal.wall, roughness: 0.72 });
    const accentMat = new THREE.MeshStandardMaterial({ color: pal.accent, roughness: 0.55 });
    const floorMat = new THREE.MeshStandardMaterial({ color: pal.floor, roughness: 0.85 });

    const { w, d, h: bh } = cfg;
    const t = 1.0;
    const doorW = 6.0;
    const doorH = 4.6;
    const frontSideW = (w - doorW) / 2;

    const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.28, d), floorMat);
    floor.position.y = 0.14;
    floor.receiveShadow = true;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1.6, 1.0, d + 1.6), accentMat);
    roof.position.y = bh + 0.5;
    roof.castShadow = true;
    const ceilingLight = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.55, d * 0.45), lightPanelMat);
    ceilingLight.rotation.x = Math.PI / 2;
    ceilingLight.position.y = bh - 0.08;
    grp.add(floor, roof, ceilingLight);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, bh, t), wallMat);
    backWall.position.set(0, bh / 2, -d / 2 + t / 2);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(t, bh, d), wallMat);
    leftWall.position.set(-w / 2 + t / 2, bh / 2, 0);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(t, bh, d), wallMat);
    rightWall.position.set(w / 2 - t / 2, bh / 2, 0);
    const frontLeft = new THREE.Mesh(new THREE.BoxGeometry(frontSideW, bh, t), wallMat);
    frontLeft.position.set(-w / 2 + frontSideW / 2, bh / 2, d / 2 - t / 2);
    const frontRight = new THREE.Mesh(new THREE.BoxGeometry(frontSideW, bh, t), wallMat);
    frontRight.position.set(w / 2 - frontSideW / 2, bh / 2, d / 2 - t / 2);
    const frontHeader = new THREE.Mesh(new THREE.BoxGeometry(doorW, bh - doorH, t), wallMat);
    frontHeader.position.set(0, doorH + (bh - doorH) / 2, d / 2 - t / 2);
    grp.add(backWall, leftWall, rightWall, frontLeft, frontRight, frontHeader);

    const leftLeaf = new THREE.Mesh(new THREE.BoxGeometry(doorW / 2, doorH, 0.18), glassDoorMat);
    leftLeaf.position.set(-1.45, doorH / 2, d / 2 - t / 2);
    const rightLeaf = new THREE.Mesh(new THREE.BoxGeometry(doorW / 2, doorH, 0.18), glassDoorMat);
    rightLeaf.position.set(1.45, doorH / 2, d / 2 - t / 2);
    const topFrame = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.6, 0.3, 1.2), frameMat);
    topFrame.position.set(0, doorH + 0.15, d / 2 - t / 2);
    const welcomeMat = new THREE.Mesh(new THREE.PlaneGeometry(doorW, 2.8), matWelcome);
    welcomeMat.rotation.x = -Math.PI / 2;
    welcomeMat.position.set(0, 0.3, d / 2 + 1.5);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 5.2),
      new THREE.MeshBasicMaterial({ map: createSignTexture(pal.sign, '#0f172a', '#fde047') })
    );
    sign.position.set(0, bh + 3.2, d / 2 + 0.4);
    grp.add(leftLeaf, rightLeaf, topFrame, welcomeMat, sign);

    if (cfg.theme === 'cityhall') {
      for (const cx of [-22, -11, 11, 22]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, bh - 1, 10), wallMat);
        col.position.set(cx, bh / 2, d / 2 + 2.5);
        grp.add(col);
      }
      const dais = new THREE.Mesh(new THREE.BoxGeometry(24, 1.4, 8), woodMat);
      dais.position.set(0, 0.7, -d / 2 + 12);
      const clock = new THREE.Mesh(new THREE.BoxGeometry(14, 16, 14), wallMat);
      clock.position.set(0, bh + 8, 0);
      grp.add(dais, clock);
    } else if (cfg.theme === 'mall') {
      const fountain = new THREE.Mesh(new THREE.CylinderGeometry(8, 9, 1.4, 16), accentMat);
      fountain.position.set(0, 0.7, 0);
      grp.add(fountain);
      for (const sx of [-42, -22, 22, 42]) {
        const kiosk = new THREE.Mesh(new THREE.BoxGeometry(8, 3.2, 26), counterMat);
        kiosk.position.set(sx, 1.6, -8);
        grp.add(kiosk);
      }
    } else if (cfg.theme === 'bank') {
      const teller = new THREE.Mesh(new THREE.BoxGeometry(24, 1.4, 2.2), woodMat);
      teller.position.set(0, 0.7, 2);
      const vault = new THREE.Mesh(new THREE.BoxGeometry(16, 6.5, 12), steelMat);
      vault.position.set(0, 3.25, -d / 2 + 8);
      const gold = new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.2, 3.5), goldMat);
      gold.position.set(0, 1.1, -d / 2 + 15);
      grp.add(teller, vault, gold);
    } else {
      const carpet = new THREE.Mesh(new THREE.PlaneGeometry(8, d - 10), accentMat);
      carpet.rotation.x = -Math.PI / 2;
      carpet.position.set(0, 0.3, 0);
      const desk = new THREE.Mesh(new THREE.BoxGeometry(18, 1.3, 2.5), woodMat);
      desk.position.set(0, 0.65, -d / 2 + 10);
      grp.add(carpet, desk);
    }

    grp.position.set(cfg.x, y, cfg.z);
    scene.add(grp);

    // 5 Wall Colliders leaving the 6m front doorway completely open!
    addBoxCollider(cfg.x, cfg.z - d / 2 + t / 2, w, t + 0.5);
    addBoxCollider(cfg.x - w / 2 + t / 2, cfg.z, t + 0.5, d);
    addBoxCollider(cfg.x + w / 2 - t / 2, cfg.z, t + 0.5, d);
    addBoxCollider(cfg.x - w / 2 + frontSideW / 2, cfg.z + d / 2 - t / 2, frontSideW, t + 0.5);
    addBoxCollider(cfg.x + w / 2 - frontSideW / 2, cfg.z + d / 2 - t / 2, frontSideW, t + 0.5);

    buildingPositions.push({ x: cfg.x, z: cfg.z, w, d });
    enterableDoors.push({
      id: cfg.id,
      name: cfg.name,
      doorWorldX: cfg.x,
      doorWorldZ: cfg.z + d / 2,
      leftLeaf,
      rightLeaf,
      openAmount: 0,
    });
  }

  // --- 4. CITY WORKSHOPS (#W1 Main Garage & #W2 North-East Garage) ---
  const gWallMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.72 });
  const gAccentMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 });
  const liftMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4, metalness: 0.5 });
  const padMat = new THREE.MeshBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.7, side: THREE.DoubleSide });

  for (const wObj of ZONE3_OBJECTS.filter((o) => o.type === 'workshop')) {
    const grp = new THREE.Group();
    const { width: w, length: d, height: bh } = wObj;
    const t = 1.0;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.28, d), darkMat);
    floor.position.y = 0.14;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1.4, 1.0, d + 1.4), gAccentMat);
    roof.position.y = bh + 0.5;
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, bh, t), gWallMat);
    backWall.position.set(0, bh / 2, -d / 2 + t / 2);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(t, bh, d), gWallMat);
    leftWall.position.set(-w / 2 + t / 2, bh / 2, 0);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(t, bh, d), gWallMat);
    rightWall.position.set(w / 2 - t / 2, bh / 2, 0);
    const lift = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.35, 7.2), liftMat);
    lift.position.set(0, 1.3, -3);
    const ringPad = new THREE.Mesh(new THREE.RingGeometry(4.2, 5.6, 24), padMat);
    ringPad.rotation.x = -Math.PI / 2;
    ringPad.position.set(0, 0.34, 4);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(22, 4.5),
      new THREE.MeshBasicMaterial({ map: createSignTexture(`${wObj.id} WERKSTATT`, '#ea580c', '#ffffff') })
    );
    sign.position.set(0, bh + 2.8, d / 2 + 0.3);
    grp.add(floor, roof, backWall, leftWall, rightWall, lift, ringPad, sign);
    grp.position.set(wObj.worldX, y, wObj.worldZ);
    scene.add(grp);

    addBoxCollider(wObj.worldX, wObj.worldZ - d / 2 + t / 2, w, t + 0.5);
    addBoxCollider(wObj.worldX - w / 2 + t / 2, wObj.worldZ, t + 0.5, d);
    addBoxCollider(wObj.worldX + w / 2 - t / 2, wObj.worldZ, t + 0.5, d);
    buildingPositions.push({ x: wObj.worldX, z: wObj.worldZ, w, d });
  }

  // --- 5. 10 ARCHITECTURAL BUILDING VARIANTS (B1-B10) VIA INSTANCEDMESH ---
  const reservedRects = ZONE3_OBJECTS.map((o) => ({ x: o.worldX, z: o.worldZ, w: o.width, d: o.length }));
  const lots = generateCityBuildingLots(reservedRects);
  const grouped = BUILDING_TYPES.map(() => []);
  for (const lot of lots) grouped[lot.typeIndex].push(lot);

  const dummy = new THREE.Object3D();
  for (let ti = 0; ti < BUILDING_TYPES.length; ti++) {
    const def = BUILDING_TYPES[ti];
    const items = grouped[ti];
    if (items.length === 0) continue;

    const wallMat = new THREE.MeshStandardMaterial({ color: def.wallColor, roughness: 0.72 });
    const roofMat = new THREE.MeshStandardMaterial({ color: def.roofColor, roughness: 0.76 });
    const winMat = new THREE.MeshStandardMaterial({
      color: def.windowColor,
      emissive: def.windowColor,
      emissiveIntensity: 0.06,
      roughness: 0.25,
    });
    nightWindowMats.push(winMat);

    const bodyGeo = new THREE.BoxGeometry(def.w, def.h, def.d);
    const winGeo = new THREE.BoxGeometry(def.w + 0.45, def.h * 0.62, def.d + 0.45);
    let roofGeo;
    if (def.roofStyle === 'pitched' || def.roofStyle === 'hip') {
      roofGeo = new THREE.ConeGeometry(Math.max(def.w, def.d) * 0.72, 7.5, 4);
      roofGeo.rotateY(Math.PI / 4);
    } else if (def.roofStyle === 'stepped') {
      roofGeo = new THREE.BoxGeometry(def.w * 0.66, def.h * 0.26, def.d * 0.66);
    } else if (def.roofStyle === 'awning') {
      roofGeo = new THREE.BoxGeometry(def.w + 2.4, 1.4, def.d + 2.4);
    } else if (def.roofStyle === 'flat_ac') {
      roofGeo = new THREE.BoxGeometry(def.w * 0.48, 3.8, def.d * 0.48);
    } else {
      roofGeo = new THREE.BoxGeometry(def.w + 1.0, 1.8, def.d + 1.0);
    }

    const bodyInst = new THREE.InstancedMesh(bodyGeo, wallMat, items.length);
    const winInst = new THREE.InstancedMesh(winGeo, winMat, items.length);
    const roofInst = new THREE.InstancedMesh(roofGeo, roofMat, items.length);
    bodyInst.castShadow = true;
    bodyInst.receiveShadow = true;
    roofInst.castShadow = true;

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const hScaled = def.h * it.scaleY;

      dummy.position.set(it.x, y + hScaled / 2, it.z);
      dummy.rotation.set(0, it.rotY, 0);
      dummy.scale.set(1, it.scaleY, 1);
      dummy.updateMatrix();
      bodyInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(it.x, y + hScaled * 0.54, it.z);
      dummy.scale.set(1, it.scaleY, 1);
      dummy.updateMatrix();
      winInst.setMatrixAt(i, dummy.matrix);

      let roofY = y + hScaled + 0.9;
      if (def.roofStyle === 'pitched' || def.roofStyle === 'hip') roofY = y + hScaled + 3.7;
      else if (def.roofStyle === 'stepped') roofY = y + hScaled + (def.h * 0.26) / 2;
      else if (def.roofStyle === 'flat_ac') roofY = y + hScaled + 1.9;
      else if (def.roofStyle === 'awning') roofY = y + hScaled + 0.7;

      dummy.position.set(it.x, roofY, it.z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      roofInst.setMatrixAt(i, dummy.matrix);

      const rotated = Math.abs(Math.sin(it.rotY)) > 0.5;
      const cw = rotated ? def.d : def.w;
      const cd = rotated ? def.w : def.d;
      addBoxCollider(it.x, it.z, cw + 1.4, cd + 1.4);
      buildingPositions.push({ x: it.x, z: it.z, w: cw, d: cd });
    }

    bodyInst.instanceMatrix.needsUpdate = true;
    winInst.instanceMatrix.needsUpdate = true;
    roofInst.instanceMatrix.needsUpdate = true;
    scene.add(bodyInst, winInst, roofInst);
  }

  return { enterableDoors };
}

// ============================================================================
// ZONE 4: FLUGHAFEN / AIRPORT (X: 1800..3600m, Y: 2600..3600m)
// - Runway 09/27: L = 1400m, W = 45m with Markings & Edge Lighting
// - Parallel Taxiway (W = 22m), 3 Connectors & Apron (620m x 280m)
// - #20 Main Terminal (180x65x24), #21 Control Tower (35x35x45 + Radar)
// - #22 Main Hangar (130x75), #23 Secondary Hangar (90x63)
// - #24 Lighthouse (25x25x22 + Rotating Beam on East Cliff)
// - Main Road to Zone 3 City (L ~ 1480m, W = 16m)
// ============================================================================
function buildZone4Airport(scene, buildingPositions, nightWindowMats) {
  const tarmacMat = new THREE.MeshStandardMaterial({ color: 0x262d37, roughness: 0.86 });
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.88 });
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const yellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const edgeLightMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
  const wingMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.45, metalness: 0.3 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45 });
  const hangarMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.72 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.14,
    roughness: 0.2,
    metalness: 0.6,
  });
  nightWindowMats.push(glassMat);

  const y = RUNWAY_CONFIG.elevation;
  const rCx = (RUNWAY.x1 + RUNWAY.x2) / 2;
  const rCz = (RUNWAY.z1 + RUNWAY.z2) / 2;

  // --- 1. RUNWAY 09/27 (1400m x 45m), TAXIWAYS (W=22m) & APRON (620m x 280m) ---
  const rwGrp = new THREE.Group();
  rwGrp.position.set(rCx, y + 0.08, rCz);
  rwGrp.rotation.y = RUNWAY_ANGLE;

  const runway = new THREE.Mesh(new THREE.PlaneGeometry(RUNWAY.halfW * 2, RUNWAY_LENGTH), tarmacMat);
  runway.rotation.x = -Math.PI / 2;
  runway.receiveShadow = true;
  rwGrp.add(runway);

  // Centerline dashes & Runway Edge Lights (Befeuerung)
  for (let along = -RUNWAY_LENGTH / 2 + 55; along < RUNWAY_LENGTH / 2 - 55; along += 44) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 22), whiteMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(0, 0.05, along);
    rwGrp.add(dash);
    for (const side of [-1, 1]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), edgeLightMat);
      lamp.position.set(side * (RUNWAY.halfW + 1.4), 0.35, along);
      rwGrp.add(lamp);
    }
  }
  // Threshold Piano Keys at Runway 09 & 27 ends
  for (const endZ of [-RUNWAY_LENGTH / 2 + 26, RUNWAY_LENGTH / 2 - 26]) {
    for (let k = -4; k <= 4; k++) {
      if (k === 0) continue;
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 24), whiteMat);
      bar.rotation.x = -Math.PI / 2;
      bar.position.set(k * 4.2, 0.06, endZ);
      rwGrp.add(bar);
    }
  }

  // Parallel Taxiway (W=22m) on SW side (Local -X)
  const taxiway = new THREE.Mesh(new THREE.PlaneGeometry(RUNWAY.taxiwayWidth, RUNWAY_LENGTH - 80), tarmacMat);
  taxiway.rotation.x = -Math.PI / 2;
  taxiway.position.set(-70, -0.01, 0);
  rwGrp.add(taxiway);

  // 3 Connecting Taxiways (W=22m) with yellow guide lines
  for (const tz of [-RUNWAY_LENGTH / 2 + 220, 0, RUNWAY_LENGTH / 2 - 220]) {
    const conn = new THREE.Mesh(new THREE.PlaneGeometry(88, RUNWAY.taxiwayWidth), tarmacMat);
    conn.rotation.x = -Math.PI / 2;
    conn.position.set(-45, -0.01, tz);
    rwGrp.add(conn);
    const guide = new THREE.Mesh(new THREE.PlaneGeometry(80, 1.0), yellowMat);
    guide.rotation.x = -Math.PI / 2;
    guide.position.set(-45, 0.05, tz);
    rwGrp.add(guide);
  }
  scene.add(rwGrp);

  // Exact Blueprint Vorfeld / Apron (620m x 280m): Start (2100, 2750) to End (2720, 3030)
  if (RUNWAY.apronBounds) {
    const ab = RUNWAY.apronBounds;
    const apronMesh = new THREE.Mesh(new THREE.PlaneGeometry(ab.width, ab.length), apronMat);
    apronMesh.rotation.x = -Math.PI / 2;
    apronMesh.position.set(ab.cx, y + 0.04, ab.cz);
    apronMesh.receiveShadow = true;
    scene.add(apronMesh);
  }

  // --- 2. #20 MAIN TERMINAL (180m x 65m, h = 24m) — Exact blueprint bounds ---
  const term = AIRPORT_LANDMARKS.terminal;
  if (term) {
    const grp = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(term.width, term.height, term.length), wallMat);
    body.position.y = term.height / 2;
    body.castShadow = true;
    const glass = new THREE.Mesh(new THREE.BoxGeometry(term.width - 8, term.height * 0.55, term.length + 1), glassMat);
    glass.position.y = term.height * 0.52;
    // 4 Jetway Gates facing North toward the Apron & Runway
    for (const gx of [-60, -20, 20, 60]) {
      const gate = new THREE.Mesh(new THREE.BoxGeometry(6, 5, 22), wallMat);
      gate.position.set(gx, 6.5, -term.length / 2 - 11);
      grp.add(gate);
    }
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 6),
      new THREE.MeshBasicMaterial({ map: createSignTexture('#20 MAIN TERMINAL', '#0f172a', '#38bdf8') })
    );
    sign.position.set(0, term.height - 4, term.length / 2 + 0.8);
    grp.add(body, glass, sign);
    grp.position.set(term.worldX, y, term.worldZ);
    scene.add(grp);
    addBoxCollider(term.worldX, term.worldZ, term.width, term.length);
    buildingPositions.push({ x: term.worldX, z: term.worldZ, w: term.width, d: term.length });
  }

  // --- 3. #21 CONTROL TOWER (35m x 35m, h = 45m + Rotating Radar) ---
  const ctl = AIRPORT_LANDMARKS.controlTower;
  let radarDish = null;
  if (ctl) {
    const ctlBase = new THREE.Mesh(new THREE.BoxGeometry(ctl.width, 8, ctl.length), wallMat);
    ctlBase.position.set(ctl.worldX, y + 4, ctl.worldZ);
    ctlBase.castShadow = true;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 9.5, 29, 12), wallMat);
    shaft.position.set(ctl.worldX, y + 22.5, ctl.worldZ);
    shaft.castShadow = true;
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 10.5, 8, 12), glassMat);
    cab.position.set(ctl.worldX, y + 40, ctl.worldZ);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 14.5, 2.0, 12), wallMat);
    roof.position.set(ctl.worldX, y + 45, ctl.worldZ);
    radarDish = new THREE.Group();
    radarDish.add(new THREE.Mesh(new THREE.BoxGeometry(11, 2.5, 1.5), wallMat));
    radarDish.position.set(ctl.worldX, y + 48.5, ctl.worldZ);
    scene.add(ctlBase, shaft, cab, roof, radarDish);
    addBoxCollider(ctl.worldX, ctl.worldZ, ctl.width, ctl.length);
    buildingPositions.push({ x: ctl.worldX, z: ctl.worldZ, w: ctl.width, d: ctl.length });
  }

  // --- 4. #22 MAIN HANGAR (130x75, h=20m) & #23 SECONDARY HANGAR (90x63, h=16m) ---
  for (const hg of [AIRPORT_LANDMARKS.mainHangar, AIRPORT_LANDMARKS.secondaryHangar]) {
    if (!hg) continue;
    const grp = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(hg.width, hg.height, hg.length), hangarMat);
    box.position.y = hg.height / 2;
    box.castShadow = true;
    const roof = new THREE.Mesh(
      new THREE.CylinderGeometry(hg.length * 0.51, hg.length * 0.51, hg.width, 12, 1, false, 0, Math.PI),
      wallMat
    );
    roof.rotation.z = Math.PI / 2;
    roof.rotation.x = Math.PI / 2;
    roof.position.y = hg.height;
    roof.scale.set(1, 0.35, 1);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 5),
      new THREE.MeshBasicMaterial({ map: createSignTexture(`${hg.id} HANGAR`, '#1e293b', '#fde047') })
    );
    sign.position.set(0, hg.height - 4, hg.length / 2 + 0.5);
    grp.add(box, roof, sign);
    grp.position.set(hg.worldX, y, hg.worldZ);
    scene.add(grp);
    addBoxCollider(hg.worldX, hg.worldZ, hg.width, hg.length);
    buildingPositions.push({ x: hg.worldX, z: hg.worldZ, w: hg.width, d: hg.length });
  }

  // Parked Airliners & Prop Planes on Apron
  const buildParkedPlane = (along, side, yawOffset, scale = 1) => {
    const px = RUNWAY.x1 + RUNWAY_DIR_X * along + RUNWAY_PERP_X * side;
    const pz = RUNWAY.z1 + RUNWAY_DIR_Z * along + RUNWAY_PERP_Z * side;
    const p = new THREE.Group();
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 28, 12), wallMat);
    fuse.rotation.x = Math.PI / 2;
    fuse.position.y = 3.5;
    const wings = new THREE.Mesh(new THREE.BoxGeometry(28, 0.5, 5.5), wingMat);
    wings.position.set(0, 3.2, -1);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.6, 6.5, 4.5), tailMat);
    tail.position.set(0, 7, -12);
    p.add(fuse, wings, tail);
    p.scale.setScalar(scale);
    p.position.set(px, y, pz);
    p.rotation.y = RUNWAY_ANGLE + yawOffset;
    scene.add(p);
    addCircleCollider(px, pz, 11 * scale);
  };
  buildParkedPlane(380, 145, Math.PI * 0.4, 1.05);
  buildParkedPlane(520, 145, Math.PI * 0.45, 1.05);
  buildParkedPlane(880, 150, Math.PI * 0.35, 1.15);
  buildParkedPlane(1000, 150, Math.PI * 0.4, 1.15);

  // --- 5. #24 LIGHTHOUSE (25m x 25m, h = 22m on East Cliff + Rotating Beam) ---
  const lh = LIGHTHOUSE_LOC;
  const lhBaseY = getTerrainHeight(lh.x, lh.z);
  const lhGrp = new THREE.Group();
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 1.4,
  });
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(lh.w, 3, lh.d), darkMat);
  plinth.position.y = 1.5;
  lhGrp.add(plinth);
  for (let i = 0; i < 4; i++) {
    const tier = new THREE.Mesh(
      new THREE.CylinderGeometry(5.2 - i * 0.45, 5.8 - i * 0.45, 4.5, 14),
      i % 2 === 0 ? wallMat : redMat
    );
    tier.position.y = 3 + i * 4.5 + 2.25;
    tier.castShadow = true;
    lhGrp.add(tier);
  }
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.5, 4.0, 12), lampMat);
  lantern.position.y = 22.5;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(4.2, 4.0, 12), darkMat);
  cap.position.y = 26.5;
  const lighthouseBeam = new THREE.Group();
  const beamGeo = new THREE.ConeGeometry(16, 175, 14, 1, true);
  beamGeo.rotateZ(Math.PI / 2);
  beamGeo.translate(87, 0, 0);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  lighthouseBeam.add(new THREE.Mesh(beamGeo, beamMat));
  lighthouseBeam.position.y = 22.5;
  lhGrp.add(lantern, cap, lighthouseBeam);
  lhGrp.position.set(lh.x, lhBaseY - 0.5, lh.z);
  scene.add(lhGrp);
  addBoxCollider(lh.x, lh.z, lh.w, lh.d);

  // --- 6. MAIN ROAD CONNECTING ZONE 3 CITY TO ZONE 4 AIRPORT (L ~ 1480m, W = 16m) ---
  if (AIRPORT_MAIN_ROAD.pointsWorld.length >= 2) {
    const pts = AIRPORT_MAIN_ROAD.pointsWorld.map(([wx, wz]) => new THREE.Vector3(wx, 0, wz));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.45);
    const sampled = curve.getPoints(90);
    const rwW = AIRPORT_MAIN_ROAD.width; // 16 m
    for (let i = 0; i < sampled.length - 1; i++) {
      const p1 = sampled[i];
      const p2 = sampled[i + 1];
      const y1 = getTerrainHeight(p1.x, p1.z);
      const y2 = getTerrainHeight(p2.x, p2.z);
      const dx = p2.x - p1.x;
      const dz = p2.z - p1.z;
      const segLen = Math.hypot(dx, dz) + 1.0;
      const ang = Math.atan2(dx, dz);
      const pitch = Math.atan2(y2 - y1, Math.max(0.1, Math.hypot(dx, dz)));
      const mx = (p1.x + p2.x) * 0.5;
      const mz = (p1.z + p2.z) * 0.5;
      const my = (y1 + y2) * 0.5;

      const rd = new THREE.Mesh(new THREE.BoxGeometry(rwW, 0.3, segLen), tarmacMat);
      rd.position.set(mx, my + 0.14, mz);
      rd.rotation.order = 'YXZ';
      rd.rotation.y = ang;
      rd.rotation.x = -pitch;
      rd.receiveShadow = true;
      scene.add(rd);

      if (i % 2 === 0) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, segLen * 0.45), whiteMat);
        dash.position.set(mx, my + 0.31, mz);
        dash.rotation.order = 'YXZ';
        dash.rotation.y = ang;
        dash.rotation.x = -pitch;
        scene.add(dash);
      }
    }
  }

  return { radarDish, lighthouseBeam };
}

// ============================================================================
// ZONE 5: SUMPF & WETLANDS (X: 600..1800m, Y: 200..1300m)
// #30 Marsh Boardwalks (L=740m) & Mud Tracks, #31 Swampland Bridge (180x12m),
// #32 River Estuary (W=110m), #33 Southern Outpost (45x35m) + Watchtower (14m),
// 920m x 14m Access Road to Zone 3 (City), Instanced Cypress Trees & Rocks
// ============================================================================
function buildZone5Swamp(scene, rng, buildingPositions, nightWindowMats) {
  const asphaltMat = new THREE.MeshLambertMaterial({ color: 0x2b313a });
  const roadEdgeMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
  const mudTrackMat = new THREE.MeshLambertMaterial({ color: 0x563f24 });
  const timberMat = new THREE.MeshLambertMaterial({ color: 0x7c5330 });
  const darkTimberMat = new THREE.MeshLambertMaterial({ color: 0x4d331d });
  const steelMat = new THREE.MeshLambertMaterial({ color: 0x3b4450 });
  const concreteMat = new THREE.MeshLambertMaterial({ color: 0x8b95a5 });
  const roofMetalMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
  const hazardMat = new THREE.MeshLambertMaterial({ color: 0xf97316 });
  const warmWinMat = new THREE.MeshLambertMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.25,
  });
  nightWindowMats.push(warmWinMat);

  // 1. Shallow murky swamp water sheen over #32 River Estuary & marsh basins
  const swampWaterMat = new THREE.MeshLambertMaterial({
    color: 0x3a5f41,
    transparent: true,
    opacity: 0.58,
  });
  for (const lk of SWAMP_CONFIG.basins) {
    const pond = new THREE.Mesh(new THREE.CircleGeometry(1, 28), swampWaterMat);
    pond.rotation.x = -Math.PI / 2;
    pond.scale.set(lk.rx * 0.92, lk.rz * 0.92, 1);
    pond.position.set(lk.x, WATER_LEVEL + 0.04, lk.z);
    scene.add(pond);
  }
  const estPts = SWAMP_CONFIG.estuary?.pointsWorld || [];
  for (let i = 0; i < estPts.length - 1; i++) {
    const [x1, z1] = estPts[i];
    const [x2, z2] = estPts[i + 1];
    const segLen = Math.hypot(x2 - x1, z2 - z1);
    const estMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(SWAMP_CONFIG.estuary.width * 0.96, segLen + 24),
      swampWaterMat
    );
    estMesh.rotation.x = -Math.PI / 2;
    estMesh.rotation.z = -Math.atan2(x2 - x1, z2 - z1);
    estMesh.position.set((x1 + x2) / 2, WATER_LEVEL + 0.05, (z1 + z2) / 2);
    scene.add(estMesh);
  }

  // 2. Zufahrtsstraße (Zone 3 City <-> Zone 5 Swamp, L = 920m, W = 14m)
  // Segments before & after #31 Swampland Bridge (bridge span itself is built in step 3)
  const accPts = SWAMP_ACCESS_ROAD.pointsWorld;
  const accW = SWAMP_ACCESS_ROAD.width || 14;
  const sb = SWAMP_BRIDGE;
  const buildRoadStrip = (pts2d) => {
    if (pts2d.length < 2) return;
    const curve = new THREE.CatmullRomCurve3(
      pts2d.map(([px, pz]) => new THREE.Vector3(px, 0, pz)),
      false,
      'centripetal',
      0.35
    );
    const steps = Math.max(18, Math.round(curve.getLength() / 12));
    for (let i = 0; i < steps; i++) {
      const p1 = curve.getPoint(i / steps);
      const p2 = curve.getPoint((i + 1) / steps);
      const segLen = Math.hypot(p2.x - p1.x, p2.z - p1.z);
      if (segLen < 0.5) continue;
      const mx = (p1.x + p2.x) / 2;
      const mz = (p1.z + p2.z) / 2;
      const y1 = Math.max(getRawTerrainHeight(p1.x, p1.z), WATER_LEVEL + 0.45);
      const y2 = Math.max(getRawTerrainHeight(p2.x, p2.z), WATER_LEVEL + 0.45);
      const my = (y1 + y2) / 2;
      const ang = Math.atan2(p2.x - p1.x, p2.z - p1.z);
      const pitch = Math.atan2(y2 - y1, segLen);

      const rd = new THREE.Mesh(new THREE.BoxGeometry(accW, 0.55, segLen + 1.2), asphaltMat);
      rd.position.set(mx, my + 0.06, mz);
      rd.rotation.order = 'YXZ';
      rd.rotation.y = ang;
      rd.rotation.x = -pitch;
      rd.receiveShadow = true;
      scene.add(rd);

      if (i % 2 === 0) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.05, segLen * 0.48), roadEdgeMat);
        dash.position.set(mx, my + 0.35, mz);
        dash.rotation.order = 'YXZ';
        dash.rotation.y = ang;
        dash.rotation.x = -pitch;
        scene.add(dash);
      }
    }
  };
  if (accPts.length >= 2) {
    buildRoadStrip(accPts);
  }

  // 3. #31 Swampland Bridge (180m x 12m, Steel Truss + Timber/Asphalt Deck)
  {
    const brLen = Math.hypot(sb.x2 - sb.x1, sb.z2 - sb.z1);
    const brAng = Math.atan2(sb.x2 - sb.x1, sb.z2 - sb.z1);
    const dirX = (sb.x2 - sb.x1) / brLen;
    const dirZ = (sb.z2 - sb.z1) / brLen;
    const perpX = -dirZ;
    const perpZ = dirX;
    const segs = 18;
    const segLen = brLen / segs;

    for (let i = 0; i < segs; i++) {
      const t0 = i / segs;
      const t1 = (i + 1) / segs;
      const tm = (t0 + t1) / 2;
      const y0 = sb.deckY + Math.sin(t0 * Math.PI) * 1.1;
      const y1 = sb.deckY + Math.sin(t1 * Math.PI) * 1.1;
      const ym = (y0 + y1) / 2;
      const pitch = Math.atan2(y1 - y0, segLen);
      const mx = sb.x1 + dirX * tm * brLen;
      const mz = sb.z1 + dirZ * tm * brLen;

      // Deck slab
      const deck = new THREE.Mesh(new THREE.BoxGeometry(sb.width, 0.65, segLen + 0.35), asphaltMat);
      deck.position.set(mx, ym - 0.3, mz);
      deck.rotation.order = 'YXZ';
      deck.rotation.y = brAng;
      deck.rotation.x = -pitch;
      deck.receiveShadow = true;
      deck.castShadow = true;
      scene.add(deck);

      // Left & right steel truss girders + top chord
      for (const side of [-1, 1]) {
        const sx = mx + perpX * side * (sb.halfW + 0.35);
        const sz = mz + perpZ * side * (sb.halfW + 0.35);

        const bottomRail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.7, segLen + 0.2), steelMat);
        bottomRail.position.set(sx, ym + 0.35, sz);
        bottomRail.rotation.order = 'YXZ';
        bottomRail.rotation.y = brAng;
        bottomRail.rotation.x = -pitch;
        scene.add(bottomRail);

        const topChord = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, segLen + 0.2), steelMat);
        topChord.position.set(sx, ym + 4.4, sz);
        topChord.rotation.order = 'YXZ';
        topChord.rotation.y = brAng;
        topChord.rotation.x = -pitch;
        scene.add(topChord);

        const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.6, 0.4), steelMat);
        post.position.set(sx, ym + 2.2, sz);
        post.rotation.y = brAng;
        post.castShadow = true;
        scene.add(post);
      }

      // Overhead portal cross-beam every 3 segments
      if (i % 3 === 1 && i < segs - 1) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(sb.width + 1.0, 0.42, 0.42), steelMat);
        beam.position.set(mx, ym + 4.45, mz);
        beam.rotation.y = brAng;
        scene.add(beam);
      }

      // Concrete piers into swamp bed every 3 segments
      if (i % 3 === 0 || i === segs - 1) {
        for (const side of [-1, 1]) {
          const px = mx + perpX * side * (sb.halfW - 1.4);
          const pz = mz + perpZ * side * (sb.halfW - 1.4);
          const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.95, 10, 8), concreteMat);
          pier.position.set(px, ym - 5.2, pz);
          scene.add(pier);
        }
      }
    }

    // Bridge entrance signs & side railing colliders
    const brCx = (sb.x1 + sb.x2) / 2;
    const brCz = (sb.z1 + sb.z2) / 2;
    for (const side of [-1, 1]) {
      addOrientedBoxCollider(
        brCx + perpX * side * (sb.halfW + 0.65),
        brCz + perpZ * side * (sb.halfW + 0.65),
        1.1,
        brLen,
        brAng
      );
      // Hazard bollards at both ends
      for (const endT of [0.01, 0.99]) {
        const bx = sb.x1 + dirX * endT * brLen + perpX * side * (sb.halfW + 0.4);
        const bz = sb.z1 + dirZ * endT * brLen + perpZ * side * (sb.halfW + 0.4);
        const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 2.2, 8), hazardMat);
        bollard.position.set(bx, sb.deckY + 1.1, bz);
        scene.add(bollard);
      }
    }
    buildingPositions.push({ x: brCx, z: brCz, w: brLen, d: sb.width, type: 'swampland_bridge', id: '#31' });
  }

  // 4. #30 Marsh Boardwalks (Total L = 740m) — Drivable timber plank bridges on pilings
  for (const bw of SWAMP_BOARDWALKS) {
    const pts = bw.pointsWorld;
    for (let s = 0; s < pts.length - 1; s++) {
      const [x1, z1] = pts[s];
      const [x2, z2] = pts[s + 1];
      const segTotal = Math.hypot(x2 - x1, z2 - z1);
      const ang = Math.atan2(x2 - x1, z2 - z1);
      const dirX = (x2 - x1) / segTotal;
      const dirZ = (z2 - z1) / segTotal;
      const perpX = -dirZ;
      const perpZ = dirX;
      const subSegs = Math.max(4, Math.round(segTotal / 14));
      const subLen = segTotal / subSegs;

      for (let i = 0; i < subSegs; i++) {
        const tm = (i + 0.5) / subSegs;
        const mx = x1 + dirX * tm * segTotal;
        const mz = z1 + dirZ * tm * segTotal;
        const deckY = bw.deckY;

        // Plank deck
        const plankDeck = new THREE.Mesh(new THREE.BoxGeometry(bw.width, 0.36, subLen + 0.25), timberMat);
        plankDeck.position.set(mx, deckY - 0.16, mz);
        plankDeck.rotation.y = ang;
        plankDeck.receiveShadow = true;
        plankDeck.castShadow = true;
        scene.add(plankDeck);

        // Low side curbs + pilings
        for (const side of [-1, 1]) {
          const sx = mx + perpX * side * (bw.halfW - 0.18);
          const sz = mz + perpZ * side * (bw.halfW - 0.18);
          const curb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, subLen + 0.15), darkTimberMat);
          curb.position.set(sx, deckY + 0.18, sz);
          curb.rotation.y = ang;
          scene.add(curb);

          const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 6.2, 6), darkTimberMat);
          piling.position.set(sx, deckY - 2.9, sz);
          scene.add(piling);
        }

        // Warm swamp lantern post every 3rd segment
        if (i % 3 === 1) {
          const lx = mx + perpX * (bw.halfW + 0.15);
          const lz = mz + perpZ * (bw.halfW + 0.15);
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 2.8, 6), darkTimberMat);
          post.position.set(lx, deckY + 1.4, lz);
          scene.add(post);
          const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 0.45), warmWinMat);
          lantern.position.set(lx, deckY + 2.85, lz);
          scene.add(lantern);
        }
      }
    }
  }

  // 5. Offroad Mud Tracks (Schlammwege) around the wetlands
  for (const mt of SWAMP_MUD_TRACKS) {
    if (mt.pointsWorld.length < 2) continue;
    const curve = new THREE.CatmullRomCurve3(
      mt.pointsWorld.map(([px, pz]) => new THREE.Vector3(px, 0, pz)),
      false,
      'centripetal',
      0.4
    );
    const steps = Math.max(24, Math.round(curve.getLength() / 16));
    for (let i = 0; i < steps; i++) {
      const p1 = curve.getPoint(i / steps);
      const p2 = curve.getPoint((i + 1) / steps);
      const segLen = Math.hypot(p2.x - p1.x, p2.z - p1.z);
      if (segLen < 0.5) continue;
      const mx = (p1.x + p2.x) / 2;
      const mz = (p1.z + p2.z) / 2;
      const y1 = getRawTerrainHeight(p1.x, p1.z);
      const y2 = getRawTerrainHeight(p2.x, p2.z);
      if ((y1 + y2) / 2 < WATER_LEVEL - 0.15) continue;
      const my = (y1 + y2) / 2;
      const ang = Math.atan2(p2.x - p1.x, p2.z - p1.z);
      const pitch = Math.atan2(y2 - y1, segLen);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(mt.width, 0.18, segLen + 1.0), mudTrackMat);
      strip.position.set(mx, my + 0.04, mz);
      strip.rotation.order = 'YXZ';
      strip.rotation.y = ang;
      strip.rotation.x = -pitch;
      strip.receiveShadow = true;
      scene.add(strip);
    }
  }

  // 6. #33 Southern Outpost (45m x 35m) & Watchtower (h = 14m)
  const outpostObj = ZONE5_OBJECTS.find((o) => o.id === '#33');
  if (outpostObj) {
    const ox = outpostObj.worldX;
    const oz = outpostObj.worldZ;
    const baseY = Math.max(getRawTerrainHeight(ox, oz), 1.6);
    const g = new THREE.Group();
    g.position.set(ox, baseY, oz);

    // Raised 45m x 35m timber compound deck on stilts
    const deck = new THREE.Mesh(new THREE.BoxGeometry(outpostObj.width, 0.5, outpostObj.length), timberMat);
    deck.position.y = 0.25;
    deck.receiveShadow = true;
    g.add(deck);
    for (let px = -20; px <= 20; px += 10) {
      for (let pz = -15; pz <= 15; pz += 10) {
        const stilt = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 5.5, 6), darkTimberMat);
        stilt.position.set(px, -2.5, pz);
        g.add(stilt);
      }
    }

    // Main Fishing / Swamp Station Lodge (22m x 14m x 7m)
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(22, 6.5, 14), new THREE.MeshLambertMaterial({ color: 0x8c6239 }));
    cabin.position.set(-7, 3.75, -4);
    cabin.castShadow = true;
    cabin.receiveShadow = true;
    g.add(cabin);
    const cabinRoof = new THREE.Mesh(new THREE.ConeGeometry(15.2, 4.2, 4), roofMetalMat);
    cabinRoof.position.set(-7, 9.1, -4);
    cabinRoof.rotation.y = Math.PI / 4;
    cabinRoof.scale.set(1.15, 1, 0.78);
    cabinRoof.castShadow = true;
    g.add(cabinRoof);
    const cabinWin = new THREE.Mesh(new THREE.BoxGeometry(16, 2.2, 14.3), warmWinMat);
    cabinWin.position.set(-7, 4.1, -4);
    g.add(cabinWin);

    // Signboard "#33 OUTPOST"
    const signTex = createSignTexture('#33 OUTPOST', '#3f2e1d', '#fef08a');
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(11, 2.6),
      new THREE.MeshBasicMaterial({ map: signTex })
    );
    sign.position.set(-7, 7.6, 3.25);
    g.add(sign);

    // Boathouse / Equipment Shed (12m x 9m x 5m)
    const shed = new THREE.Mesh(new THREE.BoxGeometry(12, 5.0, 9), new THREE.MeshLambertMaterial({ color: 0x6b5139 }));
    shed.position.set(12, 3.0, 7);
    shed.castShadow = true;
    g.add(shed);
    const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(13, 0.5, 10), roofMetalMat);
    shedRoof.position.set(12, 5.7, 7);
    g.add(shedRoof);

    // #33b Timber Watchtower (h = 14m) on NE corner of outpost
    const tx = 13;
    const tz = -9;
    for (const [lx, lz] of [[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 11.5, 6), darkTimberMat);
      leg.position.set(tx + lx, 6.0, tz + lz);
      leg.castShadow = true;
      g.add(leg);
    }
    const lookoutDeck = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.45, 6.6), timberMat);
    lookoutDeck.position.set(tx, 10.6, tz);
    g.add(lookoutDeck);
    const lookoutCab = new THREE.Mesh(new THREE.BoxGeometry(5.0, 2.8, 5.0), new THREE.MeshLambertMaterial({ color: 0x7c5330 }));
    lookoutCab.position.set(tx, 12.2, tz);
    lookoutCab.castShadow = true;
    g.add(lookoutCab);
    const lookoutWin = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.3, 5.2), warmWinMat);
    lookoutWin.position.set(tx, 12.6, tz);
    g.add(lookoutWin);
    const towerRoof = new THREE.Mesh(new THREE.ConeGeometry(4.6, 2.4, 4), roofMetalMat);
    towerRoof.position.set(tx, 14.8, tz);
    towerRoof.rotation.y = Math.PI / 4;
    g.add(towerRoof);

    // Small moored swamp boat beside southern dock
    const boat = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.0, 8.2), new THREE.MeshLambertMaterial({ color: 0xd97706 }));
    boat.position.set(-16, WATER_LEVEL - baseY + 0.35, 22);
    boat.rotation.y = 0.25;
    g.add(boat);

    scene.add(g);
    addBoxCollider(ox - 7, oz - 4, 22.5, 14.5);
    addBoxCollider(ox + 12, oz + 7, 12.5, 9.5);
    addBoxCollider(ox + tx, oz + tz, 6.5, 6.5);
    buildingPositions.push({ x: ox, z: oz, w: outpostObj.width, d: outpostObj.length, type: 'southern_outpost', id: '#33' });
  }

  // 7. Instanced Swamp Cypress Trees, Marsh Reeds & Mossy Boulders (Zone 5 only)
  const dummy = new THREE.Object3D();
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x4b3828 });
  const cypressMat = new THREE.MeshLambertMaterial({ color: 0x3f6233 });
  const reedMat = new THREE.MeshLambertMaterial({ color: 0x6b7f36 });
  const rockMat = new THREE.MeshLambertMaterial({ color: 0x677064, map: createRockTexture() });

  const treeSpots = [];
  const reedSpots = [];
  const rockSpots = [];
  const z5 = SWAMP_CONFIG.boundsXY;

  for (let i = 0; i < 1200 && treeSpots.length < 240; i++) {
    const px = z5.xMin + 30 + rng() * (z5.xMax - z5.xMin - 60);
    const py = z5.yMin + 30 + rng() * (z5.yMax - z5.yMin - 60);
    const wx = px;
    const wz = WORLD_SIZE - py;
    const h = getRawTerrainHeight(wx, wz);
    if (h < WATER_LEVEL + 0.35 || h > 16) continue;
    if (isOnConnectorRoad(wx, wz) || isOnSwampMudTrack(wx, wz)) continue;
    if (outpostObj && Math.hypot(wx - outpostObj.worldX, wz - outpostObj.worldZ) < 42) continue;
    if (Math.hypot(wx - (sb.x1 + sb.x2) / 2, wz - (sb.z1 + sb.z2) / 2) < 98 && Math.abs(wz - sb.z1) < 22) continue;
    treeSpots.push({ x: wx, y: h, z: wz, s: 0.8 + rng() * 0.75, rot: rng() * Math.PI * 2 });
  }

  for (let i = 0; i < 900 && reedSpots.length < 280; i++) {
    const px = z5.xMin + 50 + rng() * (z5.xMax - z5.xMin - 100);
    const py = z5.yMin + 120 + rng() * (z5.yMax - z5.yMin - 200);
    const wx = px;
    const wz = WORLD_SIZE - py;
    const h = getRawTerrainHeight(wx, wz);
    if (h < WATER_LEVEL - 0.9 || h > WATER_LEVEL + 0.85) continue;
    if (isOnConnectorRoad(wx, wz)) continue;
    reedSpots.push({ x: wx, y: Math.max(h, WATER_LEVEL - 0.25), z: wz, s: 0.7 + rng() * 0.8, rot: rng() * Math.PI * 2 });
  }

  for (let i = 0; i < 420 && rockSpots.length < 85; i++) {
    const px = z5.xMin + 35 + rng() * (z5.xMax - z5.xMin - 70);
    const py = z5.yMin + 35 + rng() * (z5.yMax - z5.yMin - 70);
    const wx = px;
    const wz = WORLD_SIZE - py;
    const h = getRawTerrainHeight(wx, wz);
    if (h < WATER_LEVEL - 0.4 || h > 14) continue;
    if (isOnConnectorRoad(wx, wz) || isOnSwampMudTrack(wx, wz)) continue;
    if (outpostObj && Math.hypot(wx - outpostObj.worldX, wz - outpostObj.worldZ) < 36) continue;
    const s = 1.8 + rng() * 3.6;
    rockSpots.push({ x: wx, y: h, z: wz, s, rot: rng() * Math.PI * 2 });
    if (s > 2.6) addCircleCollider(wx, wz, s * 0.85);
  }

  if (treeSpots.length > 0) {
    const trunkInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.45, 1.15, 7.5, 6), trunkMat, treeSpots.length);
    const canopyInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(4.2, 0), cypressMat, treeSpots.length);
    trunkInst.castShadow = true;
    canopyInst.castShadow = true;
    for (let i = 0; i < treeSpots.length; i++) {
      const t = treeSpots[i];
      dummy.position.set(t.x, t.y + 3.5 * t.s, t.z);
      dummy.rotation.set(0, t.rot, 0);
      dummy.scale.set(t.s, t.s, t.s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(t.x, t.y + 8.8 * t.s, t.z);
      dummy.scale.set(t.s * 1.15, t.s * 0.85, t.s * 1.15);
      dummy.updateMatrix();
      canopyInst.setMatrixAt(i, dummy.matrix);
    }
    scene.add(trunkInst);
    scene.add(canopyInst);
  }

  if (reedSpots.length > 0) {
    const reedInst = new THREE.InstancedMesh(new THREE.ConeGeometry(0.9, 2.8, 5), reedMat, reedSpots.length);
    for (let i = 0; i < reedSpots.length; i++) {
      const r = reedSpots[i];
      dummy.position.set(r.x, r.y + 1.1 * r.s, r.z);
      dummy.rotation.set(0, r.rot, 0);
      dummy.scale.set(r.s, r.s, r.s);
      dummy.updateMatrix();
      reedInst.setMatrixAt(i, dummy.matrix);
    }
    scene.add(reedInst);
  }

  if (rockSpots.length > 0) {
    const rockInst = new THREE.InstancedMesh(createNaturalRockGeometry(55), rockMat, rockSpots.length);
    rockInst.castShadow = true;
    rockInst.receiveShadow = true;
    for (let i = 0; i < rockSpots.length; i++) {
      const rk = rockSpots[i];
      dummy.position.set(rk.x, rk.y + rk.s * 0.25, rk.z);
      dummy.rotation.set(0, rk.rot, 0);
      dummy.scale.set(rk.s * 1.15, rk.s * 0.72, rk.s);
      dummy.updateMatrix();
      rockInst.setMatrixAt(i, dummy.matrix);
    }
    scene.add(rockInst);
  }
}

// ============================================================================
// ZONE 6: INSEL / RESORT ISLAND (X: 2500..3600m, Y: 200..1100m)
// #41 Main Island Bridge (850m x 18m), 950m x 12m Coastal Loop Road,
// #40 Coastal Village (Villas #40-1..#40-12), #42 Ferry Pier & Marina (220x115m, Pier 140m),
// #W5 Island Service / Gas Station & Workshop, Instanced Palm Trees & Beach Props
// ============================================================================
function buildZone6ResortIsland(scene, rng, buildingPositions, nightWindowMats) {
  const asphaltMat = new THREE.MeshLambertMaterial({ color: 0x2a313b });
  const sidewalkMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
  const concreteMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
  const steelMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
  const yellowLineMat = new THREE.MeshLambertMaterial({ color: 0xfacc15 });
  const whiteLineMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
  const timberMat = new THREE.MeshLambertMaterial({ color: 0x8d633b });
  const darkTimberMat = new THREE.MeshLambertMaterial({ color: 0x56391e });
  const poolMat = new THREE.MeshLambertMaterial({ color: 0x38bdf8 });
  const warmWinMat = new THREE.MeshLambertMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.25,
  });
  nightWindowMats.push(warmWinMat);

  const marinaBoats = [];

  // Helper to lay smooth terrain-following asphalt road strips
  const buildAsphaltPolyline = (pts2d, width, closed = false, lineMat = whiteLineMat) => {
    if (pts2d.length < 2) return;
    const vecs = pts2d.map(([px, pz]) => new THREE.Vector3(px, 0, pz));
    if (closed && vecs.length > 2) vecs.pop();
    const curve = new THREE.CatmullRomCurve3(vecs, closed, 'centripetal', 0.4);
    const steps = Math.max(24, Math.round(curve.getLength() / 12));
    for (let i = 0; i < steps; i++) {
      const p1 = curve.getPoint(i / steps);
      const p2 = curve.getPoint(((i + 1) % (closed ? steps : steps + 1)) / steps);
      const segLen = Math.hypot(p2.x - p1.x, p2.z - p1.z);
      if (segLen < 0.5) continue;
      const mx = (p1.x + p2.x) / 2;
      const mz = (p1.z + p2.z) / 2;
      const y1 = Math.max(getRawTerrainHeight(p1.x, p1.z), 1.8);
      const y2 = Math.max(getRawTerrainHeight(p2.x, p2.z), 1.8);
      const my = (y1 + y2) / 2;
      const ang = Math.atan2(p2.x - p1.x, p2.z - p1.z);
      const pitch = Math.atan2(y2 - y1, segLen);

      const slab = new THREE.Mesh(new THREE.BoxGeometry(width, 0.5, segLen + 1.2), asphaltMat);
      slab.position.set(mx, my + 0.08, mz);
      slab.rotation.order = 'YXZ';
      slab.rotation.y = ang;
      slab.rotation.x = -pitch;
      slab.receiveShadow = true;
      scene.add(slab);

      if (i % 2 === 0) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, segLen * 0.48), lineMat);
        dash.position.set(mx, my + 0.35, mz);
        dash.rotation.order = 'YXZ';
        dash.rotation.y = ang;
        dash.rotation.x = -pitch;
        scene.add(dash);
      }
    }
  };

  // 1. Mainland Approach Road (Zone 3 East -> #41 Bridge Abutment)
  buildAsphaltPolyline(ISLAND_APPROACH_ROAD.pointsWorld, ISLAND_APPROACH_ROAD.width, false, yellowLineMat);

  // 2. #41 Main Island Bridge (L = 850m, W = 18m: 14m 2-lane road + 2m sidewalks each side, 5 spans)
  {
    const mb = MAIN_BRIDGE_CONFIG;
    const brLen = Math.hypot(mb.x2 - mb.x1, mb.z2 - mb.z1);
    const brAng = Math.atan2(mb.x2 - mb.x1, mb.z2 - mb.z1);
    const dirX = (mb.x2 - mb.x1) / brLen;
    const dirZ = (mb.z2 - mb.z1) / brLen;
    const perpX = -dirZ;
    const perpZ = dirX;
    const segs = 50;
    const segLen = brLen / segs;

    for (let i = 0; i < segs; i++) {
      const t0 = i / segs;
      const t1 = (i + 1) / segs;
      const tm = (t0 + t1) / 2;
      const y0 = getMainBridgeDeckY(t0);
      const y1 = getMainBridgeDeckY(t1);
      const ym = (y0 + y1) / 2;
      const pitch = Math.atan2(y1 - y0, segLen);
      const mx = mb.x1 + dirX * tm * brLen;
      const mz = mb.z1 + dirZ * tm * brLen;

      // 14m asphalt roadway deck
      const roadDeck = new THREE.Mesh(new THREE.BoxGeometry(mb.lanesWidth, 0.9, segLen + 0.45), asphaltMat);
      roadDeck.position.set(mx, ym - 0.45, mz);
      roadDeck.rotation.order = 'YXZ';
      roadDeck.rotation.y = brAng;
      roadDeck.rotation.x = -pitch;
      roadDeck.receiveShadow = true;
      roadDeck.castShadow = true;
      scene.add(roadDeck);

      // Center yellow divider line
      const centerLine = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, segLen * 0.72), yellowLineMat);
      centerLine.position.set(mx, ym + 0.03, mz);
      centerLine.rotation.order = 'YXZ';
      centerLine.rotation.y = brAng;
      centerLine.rotation.x = -pitch;
      scene.add(centerLine);

      // Raised 2m sidewalks + guardrails on both sides (total W = 18m)
      for (const side of [-1, 1]) {
        const swOff = mb.lanesWidth / 2 + 1.0;
        const sw = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.15, segLen + 0.4), sidewalkMat);
        sw.position.set(mx + perpX * side * swOff, ym - 0.35, mz + perpZ * side * swOff);
        sw.rotation.order = 'YXZ';
        sw.rotation.y = brAng;
        sw.rotation.x = -pitch;
        sw.receiveShadow = true;
        scene.add(sw);

        const railOff = mb.halfW + 0.15;
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.25, segLen + 0.35), concreteMat);
        rail.position.set(mx + perpX * side * railOff, ym + 0.65, mz + perpZ * side * railOff);
        rail.rotation.order = 'YXZ';
        rail.rotation.y = brAng;
        rail.rotation.x = -pitch;
        scene.add(rail);
      }

      // Streetlamps every 5 segments
      if (i % 5 === 2) {
        for (const side of [-1, 1]) {
          const lx = mx + perpX * side * (mb.halfW - 0.35);
          const lz = mz + perpZ * side * (mb.halfW - 0.35);
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 6.2, 6), steelMat);
          pole.position.set(lx, ym + 3.1, lz);
          scene.add(pole);
          const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.32, 0.45), warmWinMat);
          lamp.position.set(lx - perpX * side * 0.4, ym + 6.1, lz - perpZ * side * 0.4);
          scene.add(lamp);
        }
      }
    }

    // 5 Span Twin-Pier Support Towers (spaced every 170m along the 850m bridge)
    const spanCount = mb.spans || 5;
    for (let p = 1; p < spanCount; p++) {
      const t = p / spanCount;
      const py = getMainBridgeDeckY(t);
      const px = mb.x1 + dirX * t * brLen;
      const pz = mb.z1 + dirZ * t * brLen;
      for (const side of [-1, 1]) {
        const cx = px + perpX * side * (mb.halfW - 1.2);
        const cz = pz + perpZ * side * (mb.halfW - 1.2);
        // Submerged concrete caisson + pylon extending above deck
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(2.4, py + 32, 3.2), concreteMat);
        pylon.position.set(cx, (py + 32) / 2 - 20, cz);
        pylon.rotation.y = brAng;
        pylon.castShadow = true;
        scene.add(pylon);
      }
      // Upper portal cross-beam connecting twin pylons
      const topBeam = new THREE.Mesh(new THREE.BoxGeometry(mb.width + 1.5, 1.4, 2.2), concreteMat);
      topBeam.position.set(px, py + 11.2, pz);
      topBeam.rotation.y = brAng;
      scene.add(topBeam);
    }

    // Bridge side guardrail colliders (prevents driving off the 850m bridge)
    const brCx = (mb.x1 + mb.x2) / 2;
    const brCz = (mb.z1 + mb.z2) / 2;
    for (const side of [-1, 1]) {
      addOrientedBoxCollider(
        brCx + perpX * side * (mb.halfW + 0.55),
        brCz + perpZ * side * (mb.halfW + 0.55),
        1.2,
        brLen,
        brAng
      );
    }
    buildingPositions.push({ x: brCx, z: brCz, w: brLen, d: mb.width, type: 'main_island_bridge', id: '#41' });
  }

  // 3. Coastal Loop Road (L = 950m, W = 12m, closed loop around Resort Island)
  buildAsphaltPolyline(ISLAND_LOOP_ROAD.pointsWorld, ISLAND_LOOP_ROAD.width, ISLAND_LOOP_ROAD.closed, whiteLineMat);

  // 4. #40 Coastal Village — 12 Resort Villas (#40-1 to #40-12) with Pools & Patios
  for (const v of ISLAND_VILLAS) {
    const vy = Math.max(getRawTerrainHeight(v.worldX, v.worldZ), 2.4);
    const vg = new THREE.Group();
    vg.position.set(v.worldX, vy, v.worldZ);
    vg.rotation.y = v.rotY || 0;

    // White patio foundation
    const patio = new THREE.Mesh(new THREE.BoxGeometry(v.width + 5, 0.45, v.length + 7), sidewalkMat);
    patio.position.set(0, 0.22, 1.5);
    patio.receiveShadow = true;
    vg.add(patio);

    // Main villa walls
    const wallMat = new THREE.MeshLambertMaterial({ color: v.wallHex });
    const body = new THREE.Mesh(new THREE.BoxGeometry(v.width, v.height, v.length), wallMat);
    body.position.y = v.height / 2 + 0.4;
    body.castShadow = true;
    body.receiveShadow = true;
    vg.add(body);

    // Glowing panoramic villa windows
    const winBand = new THREE.Mesh(new THREE.BoxGeometry(v.width + 0.25, 2.2, v.length * 0.65), warmWinMat);
    winBand.position.y = v.height * 0.55 + 0.4;
    vg.add(winBand);

    // Mediterranean pitched roof
    const roofMat = new THREE.MeshLambertMaterial({ color: v.roofHex });
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(v.width, v.length) * 0.78, 3.6, 4), roofMat);
    roof.position.y = v.height + 2.2;
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.05, 1, v.length / v.width);
    roof.castShadow = true;
    vg.add(roof);

    // Turquoise backyard swimming pool
    const pool = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.22, 4.5), poolMat);
    pool.position.set(0, 0.48, v.length / 2 + 2.6);
    vg.add(pool);

    scene.add(vg);
    addOrientedBoxCollider(v.worldX, v.worldZ, v.width + 0.8, v.length + 0.8, v.rotY || 0);
    buildingPositions.push({ x: v.worldX, z: v.worldZ, w: v.width, d: v.length, type: 'resort_villa', id: v.id });
  }

  // 5. #42 Ferry Pier & Marina (220m x 115m, Main Pier L = 140m x 12m + Finger Docks + Moored Boats)
  {
    const mar = ISLAND_MARINA;
    const mg = new THREE.Group();
    const shoreY = Math.max(getRawTerrainHeight(mar.x, mar.z), 2.2);
    mg.position.set(mar.x, 0, mar.z);

    // Concrete Marina Quay & Harbormaster / Ferry Terminal Building
    const quay = new THREE.Mesh(new THREE.BoxGeometry(36, 3.8, 72), concreteMat);
    quay.position.set(18, 0.5, 0);
    quay.receiveShadow = true;
    mg.add(quay);

    const terminal = new THREE.Mesh(new THREE.BoxGeometry(24, 6.8, 16), new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }));
    terminal.position.set(22, shoreY + 3.4, -14);
    terminal.castShadow = true;
    mg.add(terminal);
    const termRoof = new THREE.Mesh(new THREE.BoxGeometry(26, 0.7, 18), new THREE.MeshLambertMaterial({ color: 0x0284c7 }));
    termRoof.position.set(22, shoreY + 7.1, -14);
    mg.add(termRoof);
    const termWin = new THREE.Mesh(new THREE.BoxGeometry(24.3, 2.4, 12), warmWinMat);
    termWin.position.set(22, shoreY + 3.6, -14);
    mg.add(termWin);

    const marSign = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 3.2),
      new THREE.MeshBasicMaterial({ map: createSignTexture('#42 FERRY & MARINA', '#0369a1', '#ffffff') })
    );
    marSign.position.set(22, shoreY + 8.9, -4.8);
    mg.add(marSign);
    addBoxCollider(mar.x + 22, mar.z - 14, 24.5, 16.5);

    // Main Ferry Pier extending West into the bay (L = 140m, W = 12m)
    const pierY = WATER_LEVEL + 2.4;
    const mainPier = new THREE.Mesh(new THREE.BoxGeometry(mar.mainPierLength, 0.65, mar.mainPierWidth), timberMat);
    mainPier.position.set(-mar.mainPierLength / 2 + 4, pierY, 0);
    mainPier.receiveShadow = true;
    mainPier.castShadow = true;
    mg.add(mainPier);

    // Pilings under main 140m pier
    for (let px = -mar.mainPierLength + 10; px <= 0; px += 14) {
      for (const pz of [-5.2, 5.2]) {
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 7.5, 6), darkTimberMat);
        piling.position.set(px, pierY - 3.6, pz);
        mg.add(piling);
      }
    }

    // North Finger Dock (L = 45m) & South Finger Dock (L = 60m)
    const northDock = new THREE.Mesh(new THREE.BoxGeometry(6, 0.45, 45), timberMat);
    northDock.position.set(-48, pierY - 0.15, -28);
    mg.add(northDock);
    const southDock = new THREE.Mesh(new THREE.BoxGeometry(6, 0.45, 60), timberMat);
    southDock.position.set(-82, pierY - 0.15, 36);
    mg.add(southDock);

    // Moored Island Ferry & 5 Pleasure Boats / Yachts bobbing in the Marina
    const boatSpecs = [
      { x: -115, z: -16, len: 28, w: 9, h: 4.2, hull: 0xf8fafc, cabin: 0x0284c7, rot: 0.05 }, // Island Ferry
      { x: -34, z: -32, len: 13, w: 4.5, h: 2.2, hull: 0xffffff, cabin: 0x0ea5e9, rot: 0 },
      { x: -62, z: -34, len: 14, w: 4.8, h: 2.4, hull: 0xfef3c7, cabin: 0xdc2626, rot: 0.08 },
      { x: -68, z: 32, len: 15, w: 5.0, h: 2.6, hull: 0xffffff, cabin: 0x2563eb, rot: -0.05 },
      { x: -96, z: 38, len: 12, w: 4.2, h: 2.0, hull: 0xf8fafc, cabin: 0x0f766e, rot: 0.04 },
      { x: -96, z: 18, len: 11, w: 3.8, h: 1.9, hull: 0xffedd5, cabin: 0xea580c, rot: -0.06 },
    ];
    boatSpecs.forEach((bs, idx) => {
      const bg = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(bs.w, bs.h * 0.65, bs.len), new THREE.MeshLambertMaterial({ color: bs.hull }));
      hull.castShadow = true;
      bg.add(hull);
      const cab = new THREE.Mesh(
        new THREE.BoxGeometry(bs.w * 0.72, bs.h * 0.75, bs.len * 0.48),
        new THREE.MeshLambertMaterial({ color: bs.cabin })
      );
      cab.position.set(0, bs.h * 0.65, -bs.len * 0.08);
      bg.add(cab);
      const baseY = WATER_LEVEL + bs.h * 0.28;
      bg.position.set(bs.x, baseY, bs.z);
      bg.rotation.y = bs.rot;
      mg.add(bg);
      marinaBoats.push({ mesh: bg, baseY, phase: idx * 1.1 });
    });

    scene.add(mg);
    buildingPositions.push({ x: mar.x, z: mar.z, w: mar.width, d: mar.length, type: 'ferry_pier_marina', id: '#42' });
  }

  // 6. #W5 Island Service / Tankstelle mit Werkstatt (46m x 34m)
  const w5Obj = ZONE6_OBJECTS.find((o) => o.id === '#W5');
  if (w5Obj) {
    const wx = w5Obj.worldX;
    const wz = w5Obj.worldZ;
    const wy = Math.max(getRawTerrainHeight(wx, wz), 2.5);
    const wg = new THREE.Group();
    wg.position.set(wx, wy, wz);

    // Concrete forecourt pad (46m x 34m)
    const pad = new THREE.Mesh(new THREE.BoxGeometry(w5Obj.width, 0.35, w5Obj.length), concreteMat);
    pad.position.y = 0.17;
    pad.receiveShadow = true;
    wg.add(pad);

    // 2-Bay Repair & Tuning Workshop Garage (24m x 16m x 8.5m)
    const shop = new THREE.Mesh(new THREE.BoxGeometry(24, 8.5, 16), new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }));
    shop.position.set(-9, 4.4, -6);
    shop.castShadow = true;
    shop.receiveShadow = true;
    wg.add(shop);
    const shopTrim = new THREE.Mesh(new THREE.BoxGeometry(24.6, 1.4, 16.6), new THREE.MeshLambertMaterial({ color: 0x0284c7 }));
    shopTrim.position.set(-9, 8.8, -6);
    wg.add(shopTrim);
    // 2 dark service bay doors
    for (const bx of [-14.5, -3.5]) {
      const bay = new THREE.Mesh(new THREE.BoxGeometry(7.2, 5.2, 0.4), new THREE.MeshLambertMaterial({ color: 0x1e293b }));
      bay.position.set(bx, 2.8, 2.05);
      wg.add(bay);
    }

    // Gas Station Canopy (18m x 12m) with 4 pillars & 4 fuel pumps
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(18, 1.0, 12), new THREE.MeshLambertMaterial({ color: 0x0ea5e9 }));
    canopy.position.set(12, 6.2, 6);
    canopy.castShadow = true;
    wg.add(canopy);
    for (const [px, pz] of [[5, 2], [19, 2], [5, 10], [19, 10]]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 6.0, 8), whiteLineMat);
      col.position.set(px, 3.0, pz);
      wg.add(col);
    }
    for (const fx of [8.5, 15.5]) {
      const pump = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 0.9), new THREE.MeshLambertMaterial({ color: 0xef4444 }));
      pump.position.set(fx, 1.2, 6);
      wg.add(pump);
    }

    const w5Sign = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 3.2),
      new THREE.MeshBasicMaterial({ map: createSignTexture('#W5 ISLAND SERVICE', '#0284c7', '#fef08a') })
    );
    w5Sign.position.set(-9, 10.8, 2.3);
    wg.add(w5Sign);

    scene.add(wg);
    addBoxCollider(wx - 9, wz - 6, 24.5, 16.5);
    addBoxCollider(wx + 8.5, wz + 6, 1.8, 1.5);
    addBoxCollider(wx + 15.5, wz + 6, 1.8, 1.5);
    buildingPositions.push({ x: wx, z: wz, w: w5Obj.width, d: w5Obj.length, type: 'workshop', id: '#W5' });
  }

  // 7. Instanced Tropical Palm Trees & Coastal Boulders across Zone 6
  const dummy = new THREE.Object3D();
  const palmTrunkMat = new THREE.MeshLambertMaterial({ color: 0x8a6540 });
  const palmFrondMat = new THREE.MeshLambertMaterial({ color: 0x2e8540 });
  const rockMat = new THREE.MeshLambertMaterial({ color: 0x828890, map: createRockTexture() });

  const palmSpots = [];
  const rockSpots = [];
  const z6 = RESORT_ISLAND_CONFIG.boundsXY;

  for (let i = 0; i < 900 && palmSpots.length < 185; i++) {
    const px = z6.xMin + 30 + rng() * (z6.xMax - z6.xMin - 60);
    const py = z6.yMin + 30 + rng() * (z6.yMax - z6.yMin - 60);
    const wx = px;
    const wz = WORLD_SIZE - py;
    const { islandId, margin } = getIslandMask(wx, wz);
    if (islandId !== 'small' || margin < 12) continue;
    const h = getRawTerrainHeight(wx, wz);
    if (h < WATER_LEVEL + 0.5) continue;
    if (isOnConnectorRoad(wx, wz)) continue;
    if (w5Obj && Math.hypot(wx - w5Obj.worldX, wz - w5Obj.worldZ) < 34) continue;
    let nearVilla = false;
    for (const v of ISLAND_VILLAS) {
      if (Math.hypot(wx - v.worldX, wz - v.worldZ) < 20) { nearVilla = true; break; }
    }
    if (nearVilla) continue;
    palmSpots.push({ x: wx, y: h, z: wz, s: 0.85 + rng() * 0.55, rot: rng() * Math.PI * 2, tilt: (rng() - 0.5) * 0.24 });
  }

  for (let i = 0; i < 360 && rockSpots.length < 55; i++) {
    const px = z6.xMin + 20 + rng() * (z6.xMax - z6.xMin - 40);
    const py = z6.yMin + 20 + rng() * (z6.yMax - z6.yMin - 40);
    const wx = px;
    const wz = WORLD_SIZE - py;
    const { islandId, margin } = getIslandMask(wx, wz);
    if (islandId !== 'small' || margin > 42 || margin < -12) continue;
    if (isOnConnectorRoad(wx, wz)) continue;
    const h = getRawTerrainHeight(wx, wz);
    const s = 2.0 + rng() * 4.2;
    rockSpots.push({ x: wx, y: Math.max(h, WATER_LEVEL - 0.2), z: wz, s, rot: rng() * Math.PI * 2 });
    if (s > 2.8) addCircleCollider(wx, wz, s * 0.85);
  }

  if (palmSpots.length > 0) {
    const pTrunkInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.26, 0.55, 11.5, 6), palmTrunkMat, palmSpots.length);
    const pCrownInst = new THREE.InstancedMesh(new THREE.ConeGeometry(4.4, 2.6, 7), palmFrondMat, palmSpots.length);
    pTrunkInst.castShadow = true;
    pCrownInst.castShadow = true;
    for (let i = 0; i < palmSpots.length; i++) {
      const p = palmSpots[i];
      dummy.position.set(p.x, p.y + 5.5 * p.s, p.z);
      dummy.rotation.set(p.tilt, p.rot, p.tilt * 0.5);
      dummy.scale.set(p.s, p.s, p.s);
      dummy.updateMatrix();
      pTrunkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x + Math.sin(p.tilt) * 5.2 * p.s, p.y + 11.2 * p.s, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.set(p.s * 1.1, p.s * 0.85, p.s * 1.1);
      dummy.updateMatrix();
      pCrownInst.setMatrixAt(i, dummy.matrix);
    }
    scene.add(pTrunkInst);
    scene.add(pCrownInst);
  }

  if (rockSpots.length > 0) {
    const rInst = new THREE.InstancedMesh(createNaturalRockGeometry(66), rockMat, rockSpots.length);
    rInst.castShadow = true;
    rInst.receiveShadow = true;
    for (let i = 0; i < rockSpots.length; i++) {
      const rk = rockSpots[i];
      dummy.position.set(rk.x, rk.y + rk.s * 0.25, rk.z);
      dummy.rotation.set(0, rk.rot, 0);
      dummy.scale.set(rk.s * 1.2, rk.s * 0.72, rk.s);
      dummy.updateMatrix();
      rInst.setMatrixAt(i, dummy.matrix);
    }
    scene.add(rInst);
  }

  return { marinaBoats };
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

// ============================================================================
// Automatic Static BoxGeometry Draw-Call Batcher (100% Identical Visuals)
// Converts repeated static untextured BoxGeometry meshes (roads, bridges,
// guardrails, boardwalks, sidewalks, building boxes, dashes) into GPU
// InstancedMeshes grouped by material + shadow flags, preserving nightWindowMats.
// ============================================================================
function batchStaticWorldMeshes(root, nightWindowMats = []) {
  const nightMatSet = new Set(nightWindowMats);
  const buckets = new Map();
  const toRemove = [];

  root.updateMatrixWorld(true);

  const isDynamicAncestor = (obj) => {
    let cur = obj;
    while (cur) {
      if (cur.userData && cur.userData.dynamic) return true;
      cur = cur.parent;
    }
    return false;
  };

  root.traverse((obj) => {
    if (!obj.isMesh || obj.isInstancedMesh) return;
    if (isDynamicAncestor(obj)) return;
    const geo = obj.geometry;
    if (!geo || geo.type !== 'BoxGeometry') return;
    const p = geo.parameters;
    if (!p || (p.widthSegments && p.widthSegments !== 1) || (p.heightSegments && p.heightSegments !== 1) || (p.depthSegments && p.depthSegments !== 1)) {
      return;
    }
    const mat = obj.material;
    if (!mat || Array.isArray(mat) || mat.map || mat.alphaMap || mat.vertexColors) return;
    if (mat.type !== 'MeshLambertMaterial' && mat.type !== 'MeshBasicMaterial' && mat.type !== 'MeshStandardMaterial') return;

    const isNight = nightMatSet.has(mat);
    const key = isNight
      ? `N:${mat.uuid}:${obj.castShadow ? 1 : 0}:${obj.receiveShadow ? 1 : 0}`
      : `${mat.type}:${mat.color ? mat.color.getHex() : 0}:${mat.emissive ? mat.emissive.getHex() : 0}:${(mat.emissiveIntensity || 0).toFixed(2)}:${mat.transparent ? 1 : 0}:${(mat.opacity ?? 1).toFixed(2)}:${mat.side}:${obj.castShadow ? 1 : 0}:${obj.receiveShadow ? 1 : 0}`;

    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { material: mat, castShadow: obj.castShadow, receiveShadow: obj.receiveShadow, items: [] };
      buckets.set(key, bucket);
    }
    bucket.items.push({ mesh: obj, w: p.width ?? 1, h: p.height ?? 1, d: p.depth ?? 1 });
  });

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const scaleMat = new THREE.Matrix4();
  const instMat = new THREE.Matrix4();

  for (const bucket of buckets.values()) {
    if (bucket.items.length < 4) continue; // Keep tiny unique groups untouched
    const inst = new THREE.InstancedMesh(unitBox, bucket.material, bucket.items.length);
    inst.castShadow = bucket.castShadow;
    inst.receiveShadow = bucket.receiveShadow;

    for (let i = 0; i < bucket.items.length; i++) {
      const it = bucket.items[i];
      scaleMat.makeScale(it.w, it.h, it.d);
      instMat.multiplyMatrices(it.mesh.matrixWorld, scaleMat);
      inst.setMatrixAt(i, instMat);
      toRemove.push(it.mesh);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    root.add(inst);
  }

  for (let i = 0; i < toRemove.length; i++) {
    const m = toRemove[i];
    if (m.parent) m.parent.remove(m);
    if (m.geometry && m.geometry !== unitBox) m.geometry.dispose();
  }
}
