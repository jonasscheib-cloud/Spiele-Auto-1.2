import * as THREE from 'three';
import {
  MAP_METRICS,
  CITY_GRID,
  RUNWAY_CONFIG,
  MOUNTAIN_CONFIG,
  HARBOR_CONFIG,
  MAIN_BRIDGE_CONFIG,
  RESORT_ISLAND_CONFIG,
  SWAMP_CONFIG,
  AIRPORT_LANDMARKS,
  WORKSHOPS,
  SPECIAL_BUILDINGS,
  ENTERABLE_BUILDINGS,
  ROAD_NETWORK,
  BUILDING_TYPES,
  generateCityBuildingLots,
} from './mapConfig.js';
import {
  WORLD_SIZE,
  WATER_LEVEL,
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
  SWAMP_LAKES,
  MOUNTAIN_PEAK,
  PORT_AREA,
  RADIO_TOWER_LOC,
  LIGHTHOUSE_LOC,
  MAIN_BRIDGE,
  SMALL_ISLAND,
  WOODEN_BRIDGES,
  SW_ISLETS,
  MOUNTAIN_ROAD_PTS,
  getIslandMask,
  getTerrainHeight,
  getLakeDepthFactor,
  getMudFactor,
  getMainBridgeInfo,
  isOnHighway,
  isOnConnectorRoad,
  isOnCityStreet,
  isOnAirportTarmac,
  isOnPortQuay,
  isOnVillageRoad,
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
    const yMul = vy < 0 ? 0.62 : 0.9;
    pos.setXYZ(i, vx * scale, vy * scale * yMul, vz * scale);
  }
  geo.computeVertexNormals();
  return geo;
}

function createAsphaltTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2a3038';
  ctx.fillRect(0, 0, 128, 128);
  const rng = createRng(42);
  for (let i = 0; i < 1600; i++) {
    const v = 34 + Math.floor(rng() * 26);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ctx.fillRect(rng() * 128, rng() * 128, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 4);
  return tex;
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
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 34);
  return new THREE.CanvasTexture(c);
}

export function buildWorld(scene) {
  boxColliders.length = 0;
  orientedBoxColliders.length = 0;
  circleColliders.length = 0;

  const rng = createRng(2026);
  const buildingPositions = [];
  const nightWindowMats = [];
  const asphaltTex = createAsphaltTexture();
  const rockTex = createRockTexture();

  // 1. 4200x4200 Terrain, Ocean, Turquoise Shallows & Animated Coastal Surf
  buildTerrain(scene);
  const { waterMesh, surfRings } = buildWaterAndSurf(scene);

  // 2. Complete Road Network, #41 Main Bridge (850m), Swamp Wooden Bridges & #1 Mountain Serpentines
  buildRoadsAndBridges(scene, asphaltTex);
  const { summitBeacon } = buildMountainLandmarks(scene);

  // 3. Instanced Sculpted Rocks & Coastal Cliffs (Mountain #2/#3, Lighthouse #24, Islets #31-#33, Island #40)
  buildInstancedRocksAndCliffs(scene, rng, rockTex);

  // 4. #4 Harbor Container Terminal & #5 Large Harbor Hall (Instanced Containers)
  buildHarbor(scene, rng, buildingPositions);

  // 5. City: #B1-#B10 Instanced Building Variants + #10 Hospital + #12-#13 Special + #14-#17 Enterable Buildings
  buildCityBuildingsInstanced(scene, buildingPositions, nightWindowMats);
  buildSpecialCityBuildings(scene, buildingPositions, nightWindowMats);
  const enterableDoors = buildEnterableBuildings(scene, buildingPositions, nightWindowMats);

  // 6. #20-#22 NE Diagonal Airport (1400m Runway, Terminal, ATC Tower, 4 Hangars, Parked Planes)
  const { radarDish } = buildAirport(scene, buildingPositions, nightWindowMats);

  // 7. #23 North Radio Tower Hill
  const { radioBeacon } = buildRadioTower(scene);

  // 8. #24 East Lighthouse Cliff
  const { lighthouseBeam } = buildLighthouse(scene);

  // 9. #30-#33 Swamp Watchtowers, Off-Road Arches & Instanced Trees/Bushes across all Green Zones
  buildWetlandAndInstancedNature(scene, rng);

  // 10. #40 SE Resort Island (Villas, Pools, Tennis Court, Palms & #42 Boat Docks)
  buildSmallIsland(scene, rng, buildingPositions, nightWindowMats);

  // 11. Drifting Clouds
  const clouds = buildClouds(scene, rng);

  return {
    buildingPositions,
    enterableDoors,
    update(dt, nightFactor = 0, nowSec = 0, focusPos = null) {
      if (radarDish) radarDish.rotation.y += dt * 1.1;
      if (lighthouseBeam) {
        lighthouseBeam.rotation.y += dt * 0.95;
        lighthouseBeam.visible = nightFactor > 0.15;
      }
      if (radioBeacon) {
        radioBeacon.material.emissiveIntensity = Math.sin(nowSec * 3.8) > 0 ? 1.8 : 0.25;
      }
      if (summitBeacon) {
        summitBeacon.material.emissiveIntensity = Math.sin(nowSec * 3.1 + 1.2) > 0 ? 1.7 : 0.2;
      }
      if (waterMesh) {
        waterMesh.position.y = WATER_LEVEL + Math.sin(nowSec * 1.1) * 0.08;
        if (waterMesh.material.map) {
          waterMesh.material.map.offset.x = (nowSec * 0.008) % 1;
          waterMesh.material.map.offset.y = (nowSec * 0.005) % 1;
        }
      }
      for (let i = 0; i < surfRings.length; i++) {
        const sr = surfRings[i];
        const pulse = 0.5 + 0.5 * Math.sin(nowSec * 1.8 + i * 0.9);
        sr.material.opacity = 0.24 + pulse * 0.34;
        const sc = 1 + pulse * 0.04;
        sr.scale.set(sc, 1, sc);
      }
      const winEmissive = Math.max(0.05, nightFactor * 0.95);
      for (let i = 0; i < nightWindowMats.length; i++) {
        nightWindowMats[i].emissiveIntensity = winEmissive;
      }
      // Animate working automatic sliding doors on #14-#17 Enterable Buildings
      if (focusPos && enterableDoors.length > 0) {
        for (let i = 0; i < enterableDoors.length; i++) {
          const d = enterableDoors[i];
          const dist = Math.hypot(focusPos.x - d.doorWorldX, focusPos.z - d.doorWorldZ);
          const targetOpen = dist < 9.0 ? 1 : 0;
          d.openAmount += (targetOpen - d.openAmount) * Math.min(1, dt * 6.5);
          d.leftLeaf.position.x = -1.05 - d.openAmount * 1.65;
          d.rightLeaf.position.x = 1.05 + d.openAmount * 1.65;
        }
      }
      for (const c of clouds) {
        c.position.x += c.userData.speed * dt;
        if (c.position.x > WORLD_SIZE * 0.58) c.position.x = -WORLD_SIZE * 0.58;
      }
    },
  };
}

function buildTerrain(scene) {
  const segs = 224;
  const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = getRawGroundHeight(x, z);
    pos.setY(i, h);

    const { margin, islandId } = getIslandMask(x, z);
    const lakeF = getLakeDepthFactor(x, z);
    const mud = getMudFactor(x, z);

    if (h < WATER_LEVEL - 0.15) {
      if (lakeF > 0.1) {
        c.set('#385234');
      } else if (margin > -85) {
        c.set('#22b8cf');
      } else {
        c.set('#0f4c75');
      }
    } else if (isOnPortQuay(x, z)) {
      c.set('#7a8594');
    } else if (isOnAirportTarmac(x, z)) {
      c.set('#596575');
    } else if (isOnHighway(x, z) || isOnConnectorRoad(x, z) || isOnCityStreet(x, z)) {
      c.set('#374151');
    } else if (isOnVillageRoad(x, z)) {
      c.set('#9e8868');
    } else if (margin < 52) {
      c.set(islandId === 'islet' ? '#7b8288' : '#e6cf99');
    } else if (h > 40) {
      const t = Math.min(1, (h - 40) / 115);
      c.setRGB(0.45 + t * 0.22, 0.47 + t * 0.2, 0.46 + t * 0.21);
    } else if (h > 14 && Math.hypot(x - MOUNTAIN_PEAK.x, z - MOUNTAIN_PEAK.z) < MOUNTAIN_PEAK.radius) {
      c.set('#58744d');
    } else if (mud > 0.12) {
      c.set('#63472b');
    } else if (isInCityBounds(x, z)) {
      c.set('#62707e');
    } else {
      const shade = 0.94 + Math.sin(x * 0.015) * Math.cos(z * 0.015) * 0.06;
      c.setRGB(0.28 * shade, 0.54 * shade, 0.24 * shade);
    }

    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  scene.add(mesh);
}

function getRawGroundHeight(x, z) {
  const { margin, islandId } = getIslandMask(x, z);
  if (margin <= -90) return -9.5;
  let baseH = 2.4;
  if (margin < 95) {
    const u = Math.max(0, Math.min(1, (95 - margin) / 185));
    baseH = 2.4 - u * u * 11.8;
  }
  if (isOnPortQuay(x, z)) return 2.4;
  if (islandId === 'small') return baseH;
  if (islandId === 'islet') return baseH + Math.max(0, Math.min(1, margin / 75)) * 2.2;
  const lakeF = getLakeDepthFactor(x, z);
  const lakeDrop = lakeF > 0 ? -lakeF * 5.2 : 0;
  if (isOnAirportTarmac(x, z) && margin > 35) return 3.0;
  const h = getTerrainHeight(x, z);
  if (getMainBridgeInfo(x, z).onBridge) return baseH + lakeDrop;
  return h;
}

function buildWaterAndSurf(scene) {
  const oceanTex = createOceanTexture();
  const geo = new THREE.PlaneGeometry(WORLD_SIZE * 2.4, WORLD_SIZE * 2.4);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    map: oceanTex,
    color: 0x1b7eb8,
    roughness: 0.2,
    metalness: 0.16,
    transparent: true,
    opacity: 0.84,
  });
  const waterMesh = new THREE.Mesh(geo, mat);
  waterMesh.position.y = WATER_LEVEL;
  waterMesh.receiveShadow = true;
  scene.add(waterMesh);

  // Swamp shallow pond water (#30)
  const swampMat = new THREE.MeshStandardMaterial({
    color: 0x4d6b3c,
    roughness: 0.35,
    metalness: 0.08,
    transparent: true,
    opacity: 0.88,
  });
  for (const lk of SWAMP_LAKES) {
    const pond = new THREE.Mesh(new THREE.CircleGeometry(1, 28), swampMat);
    pond.rotation.x = -Math.PI / 2;
    pond.scale.set(lk.rx * 0.96, lk.rz * 0.96, 1);
    pond.position.set(lk.x, WATER_LEVEL + 0.12, lk.z);
    scene.add(pond);
  }

  const surfRings = [];
  const foamSpots = [
    [LIGHTHOUSE_LOC.x + 55, LIGHTHOUSE_LOC.z, 245],
    [RADIO_TOWER_LOC.x, RADIO_TOWER_LOC.z - 20, 265],
    [SMALL_ISLAND.cx, SMALL_ISLAND.cz, 355],
    ...SW_ISLETS.map((i) => [i.x, i.z, i.r + 12]),
  ];
  for (const [fx, fz, fr] of foamSpots) {
    const fMat = new THREE.MeshBasicMaterial({
      color: 0xe0f7ff,
      transparent: true,
      opacity: 0.4,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(fr - 10, fr + 6, 36), fMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(fx, WATER_LEVEL + 0.15, fz);
    scene.add(ring);
    surfRings.push(ring);
  }

  return { waterMesh, surfRings };
}

function addRoadStrip(scene, x1, z1, x2, z2, width, mat, yOffset = 0.14, addDashes = true) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 1) return;
  const cx = (x1 + x2) / 2;
  const cz = (z1 + z2) / 2;
  const y = Math.max(getTerrainHeight(cx, cz), 2.4) + yOffset;
  const angle = Math.atan2(dx, dz);

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, len), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.rotation.z = -angle;
  mesh.position.set(cx, y, cz);
  mesh.receiveShadow = true;
  scene.add(mesh);

  if (addDashes) {
    const dashMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const count = Math.floor(len / 24);
    for (let i = 1; i < count; i++) {
      const t = i / count;
      const px = x1 + dx * t;
      const pz = z1 + dz * t;
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 7.5), dashMat);
      dash.rotation.x = -Math.PI / 2;
      dash.rotation.z = -angle;
      dash.position.set(px, y + 0.04, pz);
      scene.add(dash);
    }
  }
}

function buildRoadsAndBridges(scene, asphaltTex) {
  const roadMat = new THREE.MeshStandardMaterial({ map: asphaltTex, color: 0x38414e, roughness: 0.86 });
  const trailMat = new THREE.MeshStandardMaterial({ color: 0x8b7355, roughness: 0.95 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5, metalness: 0.35 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.9 });
  const postMat = new THREE.MeshStandardMaterial({ color: 0x5c3a1a, roughness: 0.92 });

  // City Grid Streets
  for (const sx of CITY_STREETS_X) {
    addRoadStrip(scene, sx, CITY_GRID.bounds.zMin + 20, sx, CITY_GRID.bounds.zMax - 20, CITY_STREET_HALF_W * 2, roadMat, 0.13, true);
  }
  for (const sz of CITY_STREETS_Z) {
    addRoadStrip(scene, CITY_GRID.bounds.xMin + 20, sz, CITY_GRID.bounds.xMax - 20, sz, CITY_STREET_HALF_W * 2, roadMat, 0.13, true);
  }

  // All Inter-Zone Road Network Segments from mapConfig.js
  for (const r of ROAD_NETWORK) {
    const isTrail = r.type === 'trail';
    addRoadStrip(
      scene,
      r.x1,
      r.z1,
      r.x2,
      r.z2,
      r.width,
      isTrail ? trailMat : roadMat,
      isTrail ? 0.12 : 0.15,
      !isTrail
    );
  }

  // Cul-de-sac Turnaround on Resort Island (#40)
  const cul = new THREE.Mesh(new THREE.CircleGeometry(24, 24), roadMat);
  cul.rotation.x = -Math.PI / 2;
  cul.position.set(SMALL_ISLAND.roadStart.x, 2.78, SMALL_ISLAND.roadStart.z);
  cul.receiveShadow = true;
  scene.add(cul);

  // Main Ocean Bridge (#41, ~850 m long) with Guardrail Colliders
  const bSegs = 30;
  const bdx = MAIN_BRIDGE.x2 - MAIN_BRIDGE.x1;
  const bdz = MAIN_BRIDGE.z2 - MAIN_BRIDGE.z1;
  const bLen = Math.hypot(bdx, bdz);
  const bAng = Math.atan2(bdx, bdz);
  const segLen = bLen / bSegs + 0.6;
  const perpX = Math.cos(bAng);
  const perpZ = -Math.sin(bAng);

  for (let i = 0; i < bSegs; i++) {
    const t0 = i / bSegs;
    const t1 = (i + 1) / bSegs;
    const tm = (t0 + t1) * 0.5;
    const y0 = MAIN_BRIDGE.baseY + Math.sin(t0 * Math.PI) * MAIN_BRIDGE.archH;
    const y1 = MAIN_BRIDGE.baseY + Math.sin(t1 * Math.PI) * MAIN_BRIDGE.archH;
    const ym = (y0 + y1) * 0.5;
    const pitch = Math.atan2(y1 - y0, bLen / bSegs);

    const mx = MAIN_BRIDGE.x1 + bdx * tm;
    const mz = MAIN_BRIDGE.z1 + bdz * tm;

    const deck = new THREE.Mesh(new THREE.BoxGeometry(MAIN_BRIDGE.halfW * 2, 1.4, segLen), roadMat);
    deck.position.set(mx, ym - 0.7, mz);
    deck.rotation.order = 'YXZ';
    deck.rotation.y = bAng;
    deck.rotation.x = -pitch;
    deck.receiveShadow = true;
    deck.castShadow = true;
    scene.add(deck);

    for (const side of [-1, 1]) {
      const rx = mx + perpX * side * (MAIN_BRIDGE.halfW - 0.5);
      const rz = mz + perpZ * side * (MAIN_BRIDGE.halfW - 0.5);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.2, segLen), railMat);
      rail.position.set(rx, ym + 0.6, rz);
      rail.rotation.order = 'YXZ';
      rail.rotation.y = bAng;
      rail.rotation.x = -pitch;
      scene.add(rail);
    }

    if (i > 1 && i < bSegs - 2 && i % 4 === 0) {
      const pierH = ym + 11;
      for (const side of [-6.5, 6.5]) {
        const px = mx + perpX * side;
        const pz = mz + perpZ * side;
        const pier = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.2, pierH, 10), concreteMat);
        pier.position.set(px, ym - pierH / 2 - 0.5, pz);
        pier.castShadow = true;
        scene.add(pier);
      }
    }
  }
  // Register oriented guardrail colliders along both sides of #41 Main Bridge
  const bCx = (MAIN_BRIDGE.x1 + MAIN_BRIDGE.x2) / 2;
  const bCz = (MAIN_BRIDGE.z1 + MAIN_BRIDGE.z2) / 2;
  for (const side of [-1, 1]) {
    addOrientedBoxCollider(
      bCx + perpX * side * (MAIN_BRIDGE.halfW + 0.6),
      bCz + perpZ * side * (MAIN_BRIDGE.halfW + 0.6),
      1.6,
      bLen - 16,
      bAng
    );
  }

  // Drivable Wooden Pile Bridges in SW Swamp (#30-#33)
  for (const wb of WOODEN_BRIDGES) {
    const dx = wb.x2 - wb.x1;
    const dz = wb.z2 - wb.z1;
    const len = Math.hypot(dx, dz);
    const ang = Math.atan2(dx, dz);
    const cx = (wb.x1 + wb.x2) / 2;
    const cz = (wb.z1 + wb.z2) / 2;
    const pX = Math.cos(ang);
    const pZ = -Math.sin(ang);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(wb.halfW * 2, 0.65, len + 4), woodMat);
    deck.position.set(cx, wb.deckY - 0.32, cz);
    deck.rotation.y = ang;
    deck.receiveShadow = true;
    deck.castShadow = true;
    scene.add(deck);

    const postCount = Math.max(4, Math.floor(len / 34));
    for (let i = 0; i <= postCount; i++) {
      const t = i / postCount;
      const bx = wb.x1 + dx * t;
      const bz = wb.z1 + dz * t;
      for (const side of [-1, 1]) {
        const px = bx + pX * side * (wb.halfW - 0.45);
        const pz = bz + pZ * side * (wb.halfW - 0.45);
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 11, 7), postMat);
        piling.position.set(px, wb.deckY - 4.2, pz);
        scene.add(piling);
      }
    }
  }

  // #1 Mountain Serpentine Gravel Road following terrain height
  const dirtMat = new THREE.MeshStandardMaterial({ color: 0x9c8462, roughness: 0.96 });
  for (let i = 0; i < MOUNTAIN_ROAD_PTS.length - 1; i++) {
    const [x1, z1] = MOUNTAIN_ROAD_PTS[i];
    const [x2, z2] = MOUNTAIN_ROAD_PTS[i + 1];
    const subSegs = 10;
    for (let s = 0; s < subSegs; s++) {
      const t0 = s / subSegs;
      const t1 = (s + 1) / subSegs;
      const sx1 = x1 + (x2 - x1) * t0;
      const sz1 = z1 + (z2 - z1) * t0;
      const sx2 = x1 + (x2 - x1) * t1;
      const sz2 = z1 + (z2 - z1) * t1;
      const y1 = getTerrainHeight(sx1, sz1);
      const y2 = getTerrainHeight(sx2, sz2);
      const segL = Math.hypot(sx2 - sx1, sz2 - sz1) + 2;
      const ang = Math.atan2(sx2 - sx1, sz2 - sz1);
      const pitch = Math.atan2(y2 - y1, segL);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(15, 0.35, segL), dirtMat);
      strip.position.set((sx1 + sx2) / 2, (y1 + y2) / 2 + 0.08, (sz1 + sz2) / 2);
      strip.rotation.order = 'YXZ';
      strip.rotation.y = ang;
      strip.rotation.x = -pitch;
      strip.receiveShadow = true;
      scene.add(strip);
    }
  }
}

// #01 Mountain Summit Radio Mast (h=410m) & #03 Mountain Viewpoint Lodge / Fire Watch
function buildMountainLandmarks(scene) {
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.88 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.7 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });

  // #03 Mountain Viewpoint Lodge / Fire Watch
  const lg = MOUNTAIN_CONFIG.lodgePoi;
  const ly = getTerrainHeight(lg.x, lg.z);
  const ovGrp = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.BoxGeometry(lg.w + 8, 1.5, lg.d + 8), woodMat);
  deck.position.y = 0.75;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(lg.w * 0.65, lg.h, lg.d * 0.65), woodMat);
  cabin.position.set(-4, lg.h / 2 + 1, -2);
  cabin.castShadow = true;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(lg.w * 0.52, 6, 4), roofMat);
  roof.position.set(-4, lg.h + 4, -2);
  roof.rotation.y = Math.PI / 4;
  ovGrp.add(deck, cabin, roof);
  ovGrp.position.set(lg.x, ly - 0.5, lg.z);
  scene.add(ovGrp);
  addBoxCollider(lg.x - 4, lg.z - 2, lg.w * 0.7, lg.d * 0.7);

  // #01 Mountain Summit Plateau & Radio Mast
  const tx = MOUNTAIN_CONFIG.x;
  const tz = MOUNTAIN_CONFIG.z;
  const ty = getTerrainHeight(tx, tz);
  const tGrp = new THREE.Group();
  const basePad = new THREE.Mesh(new THREE.CylinderGeometry(18, 22, 3, 14), whiteMat);
  basePad.position.y = 1.5;
  tGrp.add(basePad);
  for (let i = 0; i < 5; i++) {
    const sec = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2 - i * 0.48, 3.8 - i * 0.48, 10, 6),
      i % 2 === 0 ? redMat : whiteMat
    );
    sec.position.y = 3 + i * 10 + 5;
    sec.castShadow = true;
    tGrp.add(sec);
  }
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.8, 18, 6), whiteMat);
  spire.position.y = 62;
  const summitBeacon = new THREE.Mesh(
    new THREE.SphereGeometry(1.8, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xff2222, emissive: 0xff0000, emissiveIntensity: 1.5 })
  );
  summitBeacon.position.y = 72;
  tGrp.add(spire, summitBeacon);
  tGrp.position.set(tx, ty - 1.0, tz);
  scene.add(tGrp);
  addCircleCollider(tx, tz, 6);

  return { summitBeacon };
}

// High-Performance Instanced Sculpted Rocks & Coastal Cliffs
function buildInstancedRocksAndCliffs(scene, rng, rockTex) {
  const rockGeo = createNaturalRockGeometry(2.3);
  const rockMat = new THREE.MeshStandardMaterial({ map: rockTex, color: 0x868d96, roughness: 0.92 });

  const rockTransforms = [];
  const pushCluster = (cx, cz, count, minR, maxR, spread, addCol = false) => {
    for (let i = 0; i < count; i++) {
      const a = rng() * Math.PI * 2;
      const d = rng() * spread;
      const rx = cx + Math.cos(a) * d;
      const rz = cz + Math.sin(a) * d;
      if (isOnHighway(rx, rz) || isOnConnectorRoad(rx, rz) || isOnCityStreet(rx, rz) || isOnVillageRoad(rx, rz)) {
        continue;
      }
      const r = minR + rng() * (maxR - minR);
      const ry = getTerrainHeight(rx, rz);
      rockTransforms.push({
        x: rx,
        y: ry + r * 0.18,
        z: rz,
        sx: r * (0.95 + rng() * 0.5),
        sy: r * (0.65 + rng() * 0.48),
        sz: r * (0.95 + rng() * 0.5),
        rx: rng() * 0.35,
        ry: rng() * Math.PI * 2,
        rz: rng() * 0.35,
      });
      if (addCol && r > 7) {
        addCircleCollider(rx, rz, r * 0.72);
      }
    }
  };

  // Dramatic Mountain Rock Formations & Alpine Cliffs (#01-#03)
  pushCluster(MOUNTAIN_CONFIG.lodgePoi.x + 45, MOUNTAIN_CONFIG.lodgePoi.z + 30, 12, 12, 26, 95, true);
  pushCluster(MOUNTAIN_CONFIG.x - 40, MOUNTAIN_CONFIG.z - 30, 14, 14, 28, 110, true);
  for (let i = 0; i < 52; i++) {
    const a = rng() * Math.PI * 2;
    const d = 140 + rng() * 380;
    const rx = MOUNTAIN_PEAK.x + Math.cos(a) * d;
    const rz = MOUNTAIN_PEAK.z + Math.sin(a) * d;
    if (isOnVillageRoad(rx, rz) || isOnConnectorRoad(rx, rz) || isOnHighway(rx, rz)) continue;
    const r = 10 + rng() * 26;
    rockTransforms.push({
      x: rx,
      y: getTerrainHeight(rx, rz) + r * 0.14,
      z: rz,
      sx: r * 1.25,
      sy: r * 0.88,
      sz: r * 1.15,
      rx: rng() * 0.4,
      ry: rng() * Math.PI * 2,
      rz: rng() * 0.4,
    });
    if (r > 14) addCircleCollider(rx, rz, r * 0.68);
  }

  // #24 Lighthouse East Cliffs
  pushCluster(LIGHTHOUSE_LOC.x + 95, LIGHTHOUSE_LOC.z - 35, 16, 14, 34, 160, true);
  pushCluster(LIGHTHOUSE_LOC.x - 35, LIGHTHOUSE_LOC.z + 95, 14, 12, 28, 140, true);

  // #31-#33 Swamp Bay Rocky Islets & #40 Resort Island Coves
  for (const isl of SW_ISLETS) {
    pushCluster(isl.x, isl.z, 9, 8, 20, isl.r * 0.92, true);
  }
  pushCluster(340, 440, 10, 9, 22, 130, false);
  pushCluster(SMALL_ISLAND.cx - 310, SMALL_ISLAND.cz + 175, 9, 8, 18, 90, false);
  pushCluster(SMALL_ISLAND.cx + 305, SMALL_ISLAND.cz - 180, 9, 8, 18, 90, false);

  const inst = new THREE.InstancedMesh(rockGeo, rockMat, rockTransforms.length);
  inst.castShadow = true;
  inst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < rockTransforms.length; i++) {
    const t = rockTransforms[i];
    dummy.position.set(t.x, t.y, t.z);
    dummy.scale.set(t.sx, t.sy, t.sz);
    dummy.rotation.set(t.rx, t.ry, t.rz);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  scene.add(inst);
}

// Zone 2: #04 Port Terminal (110x75), #05 Port Warehouses (165x80), #06 Port Authority & Cranes, 450x180 Container Yard
function buildHarbor(scene, rng, buildingPositions) {
  const quayMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 });
  const craneMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45, metalness: 0.4 });
  const craneWhite = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 });
  const hallWallMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.72 });
  const hallRoofMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.3 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
  const authMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });

  const quay = new THREE.Mesh(
    new THREE.BoxGeometry(PORT_AREA.xMax - PORT_AREA.xMin, 6, PORT_AREA.zMax - PORT_AREA.zMin),
    quayMat
  );
  quay.position.set((PORT_AREA.xMin + PORT_AREA.xMax) / 2, -0.55, (PORT_AREA.zMin + PORT_AREA.zMax) / 2);
  quay.receiveShadow = true;
  scene.add(quay);

  // 4 Container Gantry Cranes (#06)
  for (const cr of HARBOR_CONFIG.cranes) {
    const crane = new THREE.Group();
    const legGeo = new THREE.BoxGeometry(3.4, 48, 3.4);
    for (const [lx, lz] of [[-12, -12], [12, -12], [-12, 12], [12, 12]]) {
      const leg = new THREE.Mesh(legGeo, craneMat);
      leg.position.set(lx, 24, lz);
      leg.castShadow = true;
      crane.add(leg);
    }
    const boom = new THREE.Mesh(new THREE.BoxGeometry(96, 4.8, 6.5), craneWhite);
    boom.position.set(-16, 48, 0);
    boom.castShadow = true;
    crane.add(boom);
    crane.position.set(cr.x, 2.4, cr.z);
    scene.add(crane);
    addBoxCollider(cr.x, cr.z, 26, 26);
  }

  // #04 Port Terminal (110m x 75m)
  const pt = HARBOR_CONFIG.terminal;
  const ptGrp = new THREE.Group();
  const ptBody = new THREE.Mesh(new THREE.BoxGeometry(pt.w, pt.h, pt.d), authMat);
  ptBody.position.y = pt.h / 2;
  ptBody.castShadow = true;
  const ptSign = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 5.5),
    new THREE.MeshBasicMaterial({ map: createSignTexture('#04 PORT TERMINAL', '#0f172a', '#38bdf8') })
  );
  ptSign.position.set(0, pt.h - 4, pt.d / 2 + 0.5);
  ptGrp.add(ptBody, ptSign);
  ptGrp.position.set(pt.x, 2.4, pt.z);
  scene.add(ptGrp);
  addBoxCollider(pt.x, pt.z, pt.w + 2, pt.d + 2);
  buildingPositions.push({ x: pt.x, z: pt.z, w: pt.w, d: pt.d });

  // #05 Port Warehouses (165m x 80m)
  const wh = HARBOR_CONFIG.warehouses;
  const hallGrp = new THREE.Group();
  const hallBody = new THREE.Mesh(new THREE.BoxGeometry(wh.w, wh.h, wh.d), hallWallMat);
  hallBody.position.y = wh.h / 2;
  hallBody.castShadow = true;
  hallBody.receiveShadow = true;
  const hallRoof = new THREE.Mesh(new THREE.CylinderGeometry(wh.d * 0.52, wh.d * 0.52, wh.w + 2, 12, 1, false, 0, Math.PI), hallRoofMat);
  hallRoof.rotation.z = Math.PI / 2;
  hallRoof.rotation.x = Math.PI / 2;
  hallRoof.position.y = wh.h;
  hallRoof.scale.set(1, 0.32, 1);
  hallGrp.add(hallBody, hallRoof);
  for (let d = -3; d <= 3; d++) {
    const gate = new THREE.Mesh(new THREE.BoxGeometry(11, 9, 0.8), doorMat);
    gate.position.set(d * 20, 4.5, wh.d / 2 + 0.3);
    hallGrp.add(gate);
  }
  const hallSign = new THREE.Mesh(
    new THREE.PlaneGeometry(28, 5.5),
    new THREE.MeshBasicMaterial({ map: createSignTexture('#05 HAFENHALLE', '#1e293b', '#f8fafc') })
  );
  hallSign.position.set(0, wh.h - 4, wh.d / 2 + 0.5);
  hallGrp.add(hallSign);
  hallGrp.position.set(wh.x, 2.4, wh.z);
  scene.add(hallGrp);
  addBoxCollider(wh.x, wh.z, wh.w + 2, wh.d + 2);
  buildingPositions.push({ x: wh.x, z: wh.z, w: wh.w, d: wh.d });

  // #06 Port Authority HQ
  const pa = HARBOR_CONFIG.authority;
  const paMesh = new THREE.Mesh(new THREE.BoxGeometry(pa.w, pa.h, pa.d), authMat);
  paMesh.position.set(pa.x, 2.4 + pa.h / 2, pa.z);
  paMesh.castShadow = true;
  scene.add(paMesh);
  addBoxCollider(pa.x, pa.z, pa.w + 2, pa.d + 2);
  buildingPositions.push({ x: pa.x, z: pa.z, w: pa.w, d: pa.d });

  // Instanced Stacked Shipping Containers (Container Yard 450m x 180m)
  const containerColors = [0xdc2626, 0x2563eb, 0x16a34a, 0xea580c, 0x64748b, 0x0284c7];
  const cGeo = new THREE.BoxGeometry(12, 6, 26);
  const cMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 });
  const containers = [];
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 3; col++) {
      const bx = -1700 + col * 42;
      const bz = -20 + row * 82;
      if (Math.hypot(bx - pt.x, bz - pt.z) < 90 || Math.hypot(bx - pa.x, bz - pa.z) < 55) continue;
      const stacks = 1 + Math.floor(rng() * 3);
      for (let st = 0; st < stacks; st++) {
        containers.push({
          x: bx,
          y: 2.4 + 3 + st * 6.05,
          z: bz,
          color: containerColors[Math.floor(rng() * containerColors.length)],
        });
      }
      addBoxCollider(bx, bz, 13, 27);
      buildingPositions.push({ x: bx, z: bz, w: 14, d: 28 });
    }
  }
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

  // 2 Moored Cargo Container Ships (Berth 1 = 320m, Berth 2 = 240m)
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
  const redHull = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.75 });
  const cargoMats = containerColors.map((hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.65 }));
  for (let si = 0; si < HARBOR_CONFIG.ships.length; si++) {
    const sp = HARBOR_CONFIG.ships[si];
    const ship = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(42, 13, sp.length), hullMat);
    hull.position.y = 4.5;
    hull.castShadow = true;
    const keel = new THREE.Mesh(new THREE.BoxGeometry(40, 4, sp.length - 8), redHull);
    keel.position.y = -2;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(34, 24, 24), craneWhite);
    bridge.position.set(0, 19, sp.length * 0.36);
    ship.add(hull, keel, bridge);
    const numStacks = Math.floor(sp.length / 42);
    for (let k = 0; k < numStacks; k++) {
      const cargo = new THREE.Mesh(new THREE.BoxGeometry(28, 11, 28), cargoMats[(k + si * 2) % cargoMats.length]);
      cargo.position.set(0, 15.5, -sp.length * 0.35 + k * 34);
      ship.add(cargo);
    }
    ship.position.set(sp.x, WATER_LEVEL + 1.5, sp.z);
    scene.add(ship);
  }

  // Smaller Harbor Boats in South Marina Basin
  for (let b = 0; b < 5; b++) {
    const boat = new THREE.Mesh(new THREE.BoxGeometry(6, 2.8, 16), craneWhite);
    boat.position.set(PORT_AREA.xMin + 55 + b * 46, WATER_LEVEL + 1.2, PORT_AREA.zMax + 34);
    scene.add(boat);
  }
}

// #B1-#B10 City Buildings (10 Distinct Variants, Rendered with InstancedMesh!)
function buildCityBuildingsInstanced(scene, buildingPositions, nightWindowMats) {
  // Reserve zones for #10-#17, #W1-#W4, Gas Stations & Player Houses
  const reserved = [
    [SPECIAL_BUILDINGS.hospital.x, SPECIAL_BUILDINGS.hospital.z, 118],
    [SPECIAL_BUILDINGS.police.x, SPECIAL_BUILDINGS.police.z, 84],
    [SPECIAL_BUILDINGS.fireStation.x, SPECIAL_BUILDINGS.fireStation.z, 76],
    [SPECIAL_BUILDINGS.dealership.x, SPECIAL_BUILDINGS.dealership.z, 86],
    ...ENTERABLE_BUILDINGS.map((b) => [b.x, b.z, Math.max(b.w, b.d) * 0.72]),
    ...WORKSHOPS.map((w) => [w.x, w.z, 65]),
    [-440, 600, 56], // Boulevard Gas
    [-50, -130, 52], // City Townhouse
  ];

  const lots = generateCityBuildingLots(reserved);
  const grouped = BUILDING_TYPES.map(() => []);
  for (const lot of lots) {
    grouped[lot.typeIndex].push(lot);
  }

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
      const baseY = getTerrainHeight(it.x, it.z);
      const hScaled = def.h * it.scaleY;

      dummy.position.set(it.x, baseY + hScaled / 2, it.z);
      dummy.rotation.set(0, it.rotY, 0);
      dummy.scale.set(1, it.scaleY, 1);
      dummy.updateMatrix();
      bodyInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(it.x, baseY + hScaled * 0.54, it.z);
      dummy.scale.set(1, it.scaleY, 1);
      dummy.updateMatrix();
      winInst.setMatrixAt(i, dummy.matrix);

      let roofY = baseY + hScaled + 0.9;
      if (def.roofStyle === 'pitched' || def.roofStyle === 'hip') roofY = baseY + hScaled + 3.7;
      else if (def.roofStyle === 'stepped') roofY = baseY + hScaled + (def.h * 0.26) / 2;
      else if (def.roofStyle === 'flat_ac') roofY = baseY + hScaled + 1.9;
      else if (def.roofStyle === 'awning') roofY = baseY + hScaled + 0.7;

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
}

// #10 Krankenhaus (120m x 95m, h=35m, H-Helipad & Rettungseinfahrt), #12 Feuerwehr (60m x 45m)
function buildSpecialCityBuildings(scene, buildingPositions, nightWindowMats) {
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.12,
    roughness: 0.2,
    metalness: 0.55,
  });
  nightWindowMats.push(glassMat);

  // --- #10 KRANKENHAUS (120m x 95m x 35m) ---
  const h = SPECIAL_BUILDINGS.hospital;
  const hy = getTerrainHeight(h.x, h.z);
  const hospMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
  const padMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });

  const hospGrp = new THREE.Group();
  const hospBody = new THREE.Mesh(new THREE.BoxGeometry(h.w, h.h, h.d), hospMat);
  hospBody.position.y = h.h / 2;
  hospBody.castShadow = true;
  hospBody.receiveShadow = true;
  const hospGlass = new THREE.Mesh(new THREE.BoxGeometry(h.w + 0.5, h.h * 0.55, h.d + 0.5), glassMat);
  hospGlass.position.y = h.h * 0.56;
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(5, 16, 1.2), redMat);
  crossV.position.set(0, 24, h.d / 2 + 0.6);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(16, 5, 1.2), redMat);
  crossH.position.set(0, 24, h.d / 2 + 0.6);
  // Rettungseinfahrt (Ambulance Emergency Canopy)
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(28, 1.6, 16), hospMat);
  canopy.position.set(-22, 6.5, h.d / 2 + 8);
  const canopyStripe = new THREE.Mesh(new THREE.BoxGeometry(28.4, 0.8, 16.4), redMat);
  canopyStripe.position.set(-22, 7.3, h.d / 2 + 8);
  for (const px of [-34, -10]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(1.2, 6.5, 1.2), hospMat);
    col.position.set(px, 3.25, h.d / 2 + 15);
    hospGrp.add(col);
  }
  // Rooftop H-Helipad + Ground Helipad
  const roofPad = new THREE.Mesh(new THREE.CylinderGeometry(18, 18, 0.5, 24), padMat);
  roofPad.position.set(22, h.h + 0.3, 0);
  const roofRing = new THREE.Mesh(new THREE.RingGeometry(13.5, 16.2, 24), redMat);
  roofRing.rotation.x = -Math.PI / 2;
  roofRing.position.set(22, h.h + 0.6, 0);
  const hSign = new THREE.Mesh(
    new THREE.PlaneGeometry(28, 5.5),
    new THREE.MeshBasicMaterial({ map: createSignTexture('#10 KRANKENHAUS', '#dc2626', '#ffffff') })
  );
  hSign.position.set(0, h.h - 4, h.d / 2 + 0.7);
  hospGrp.add(hospBody, hospGlass, crossV, crossH, canopy, canopyStripe, roofPad, roofRing, hSign);
  hospGrp.position.set(h.x, hy, h.z);
  scene.add(hospGrp);

  // Ground Helipad right beside Hospital
  const helipad = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 0.4, 24), padMat);
  helipad.position.set(h.helipadX + 42, hy + 0.25, h.helipadZ);
  const heliRing = new THREE.Mesh(new THREE.RingGeometry(12, 14.5, 24), redMat);
  heliRing.rotation.x = -Math.PI / 2;
  heliRing.position.set(h.helipadX + 42, hy + 0.5, h.helipadZ);
  const hLeft = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 11), whiteMat);
  hLeft.rotation.x = -Math.PI / 2;
  hLeft.position.set(h.helipadX + 38.5, hy + 0.52, h.helipadZ);
  const hRight = hLeft.clone();
  hRight.position.x = h.helipadX + 45.5;
  const hMid = new THREE.Mesh(new THREE.PlaneGeometry(7, 2.2), whiteMat);
  hMid.rotation.x = -Math.PI / 2;
  hMid.position.set(h.helipadX + 42, hy + 0.52, h.helipadZ);
  scene.add(helipad, heliRing, hLeft, hRight, hMid);

  addBoxCollider(h.x, h.z, h.w + 2, h.d + 2);
  buildingPositions.push({ x: h.x, z: h.z, w: h.w, d: h.d });

  // --- #12 FEUERWEHR / FIRE STATION (60m x 45m) with Garage Doors & Hose Tower ---
  const fs = SPECIAL_BUILDINGS.fireStation;
  const yfs = getTerrainHeight(fs.x, fs.z);
  const fireWallMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.65 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.35 });
  const grp12 = new THREE.Group();
  const base12 = new THREE.Mesh(new THREE.BoxGeometry(fs.w, fs.h, fs.d), fireWallMat);
  base12.position.y = fs.h / 2;
  base12.castShadow = true;
  const trim12 = new THREE.Mesh(new THREE.BoxGeometry(fs.w + 0.8, 2.2, fs.d + 0.8), hospMat);
  trim12.position.y = fs.h;
  const hoseTower = new THREE.Mesh(new THREE.BoxGeometry(10, 26, 10), fireWallMat);
  hoseTower.position.set(fs.w / 2 - 8, 13, -fs.d / 2 + 8);
  hoseTower.castShadow = true;
  for (const gx of [-16, 0, 16]) {
    const gate = new THREE.Mesh(new THREE.BoxGeometry(10, 7.5, 0.8), doorMat);
    gate.position.set(gx, 3.75, fs.d / 2 + 0.3);
    grp12.add(gate);
  }
  const sign12 = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 5),
    new THREE.MeshBasicMaterial({ map: createSignTexture('#12 FEUERWEHR', '#991b1b', '#f8fafc') })
  );
  sign12.position.set(0, fs.h - 2.5, fs.d / 2 + 0.5);
  grp12.add(base12, trim12, hoseTower, sign12);
  grp12.position.set(fs.x, yfs, fs.z);
  scene.add(grp12);
  addBoxCollider(fs.x, fs.z, fs.w + 2, fs.d + 2);
  buildingPositions.push({ x: fs.x, z: fs.z, w: fs.w, d: fs.d });
}

// #14 Rathaus (90x65), #15 Shopping Mall (140x110), #16 Bank/Vault (50x40), #17 Grand Hotel (85x70)
// All 4 are ENTERABLE with automatic sliding doors, walkable interiors & wall colliders!
function buildEnterableBuildings(scene, buildingPositions, nightWindowMats) {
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

  for (const cfg of ENTERABLE_BUILDINGS) {
    const baseY = getTerrainHeight(cfg.x, cfg.z);
    const grp = new THREE.Group();
    const wallMat = new THREE.MeshStandardMaterial({ color: cfg.wallColor, roughness: 0.72 });
    const accentMat = new THREE.MeshStandardMaterial({ color: cfg.accentColor, roughness: 0.55 });
    const floorMat = new THREE.MeshStandardMaterial({ color: cfg.floorColor, roughness: 0.85 });

    const { w, d, h } = cfg;
    const t = 1.0; // Wall thickness
    const doorW = 6.0;
    const doorH = 4.6;
    const frontSideW = (w - doorW) / 2;

    // Floor & Roof
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.28, d), floorMat);
    floor.position.y = 0.14;
    floor.receiveShadow = true;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1.6, 1.0, d + 1.6), accentMat);
    roof.position.y = h + 0.5;
    roof.castShadow = true;
    const ceilingLight = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.55, d * 0.45), lightPanelMat);
    ceilingLight.rotation.x = Math.PI / 2;
    ceilingLight.position.y = h - 0.08;
    grp.add(floor, roof, ceilingLight);

    // Back, Left & Right Solid Walls
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, h, t), wallMat);
    backWall.position.set(0, h / 2, -d / 2 + t / 2);
    backWall.castShadow = true;
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(t, h, d), wallMat);
    leftWall.position.set(-w / 2 + t / 2, h / 2, 0);
    leftWall.castShadow = true;
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(t, h, d), wallMat);
    rightWall.position.set(w / 2 - t / 2, h / 2, 0);
    rightWall.castShadow = true;
    grp.add(backWall, leftWall, rightWall);

    // Front Wall split around the 6m wide Door Opening (+Z side)
    const frontLeft = new THREE.Mesh(new THREE.BoxGeometry(frontSideW, h, t), wallMat);
    frontLeft.position.set(-w / 2 + frontSideW / 2, h / 2, d / 2 - t / 2);
    const frontRight = new THREE.Mesh(new THREE.BoxGeometry(frontSideW, h, t), wallMat);
    frontRight.position.set(w / 2 - frontSideW / 2, h / 2, d / 2 - t / 2);
    const frontHeader = new THREE.Mesh(new THREE.BoxGeometry(doorW, h - doorH, t), wallMat);
    frontHeader.position.set(0, doorH + (h - doorH) / 2, d / 2 - t / 2);
    grp.add(frontLeft, frontRight, frontHeader);

    // Animated Sliding Glass Doors + Frame + Welcome Mat
    const leftLeaf = new THREE.Mesh(new THREE.BoxGeometry(doorW / 2, doorH, 0.18), glassDoorMat);
    leftLeaf.position.set(-1.45, doorH / 2, d / 2 - t / 2);
    const rightLeaf = new THREE.Mesh(new THREE.BoxGeometry(doorW / 2, doorH, 0.18), glassDoorMat);
    rightLeaf.position.set(1.45, doorH / 2, d / 2 - t / 2);
    const topFrame = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.6, 0.3, 1.2), frameMat);
    topFrame.position.set(0, doorH + 0.15, d / 2 - t / 2);
    const welcomeMat = new THREE.Mesh(new THREE.PlaneGeometry(doorW, 2.8), matWelcome);
    welcomeMat.rotation.x = -Math.PI / 2;
    welcomeMat.position.set(0, 0.3, d / 2 + 1.5);
    grp.add(leftLeaf, rightLeaf, topFrame, welcomeMat);

    // Roof Sign
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 5.2),
      new THREE.MeshBasicMaterial({ map: createSignTexture(cfg.signText, '#0f172a', '#fde047') })
    );
    sign.position.set(0, h + 3.2, d / 2 + 0.4);
    grp.add(sign);

    // Theme-specific Interior Architecture & Furniture
    if (cfg.theme === 'cityhall') {
      // #14 Rathaus: Columns, Reception & Council Dais
      for (const cx of [-22, -11, 11, 22]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, h - 1, 10), wallMat);
        col.position.set(cx, h / 2, d / 2 + 2.5);
        grp.add(col);
      }
      const dais = new THREE.Mesh(new THREE.BoxGeometry(24, 1.4, 8), woodMat);
      dais.position.set(0, 0.7, -d / 2 + 12);
      const clock = new THREE.Mesh(new THREE.BoxGeometry(14, 16, 14), wallMat);
      clock.position.set(0, h + 8, 0);
      grp.add(dais, clock);
    } else if (cfg.theme === 'mall') {
      // #15 Shopping Mall: Central Fountain, Shop Counters & Aisles
      const fountain = new THREE.Mesh(new THREE.CylinderGeometry(8, 9, 1.4, 16), accentMat);
      fountain.position.set(0, 0.7, 0);
      grp.add(fountain);
      for (const sx of [-42, -22, 22, 42]) {
        const kiosk = new THREE.Mesh(new THREE.BoxGeometry(8, 3.2, 26), counterMat);
        kiosk.position.set(sx, 1.6, -8);
        grp.add(kiosk);
      }
    } else if (cfg.theme === 'bank') {
      // #16 Bank / Vault: Teller Counters + Open Walk-in Steel Vault with Gold Bars!
      const teller = new THREE.Mesh(new THREE.BoxGeometry(24, 1.4, 2.2), woodMat);
      teller.position.set(0, 0.7, 2);
      const vaultFrame = new THREE.Mesh(new THREE.BoxGeometry(16, 6.5, 12), steelMat);
      vaultFrame.position.set(0, 3.25, -d / 2 + 8);
      const goldStack = new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.2, 3.5), goldMat);
      goldStack.position.set(0, 1.1, -d / 2 + 15);
      grp.add(teller, vaultFrame, goldStack);
    } else {
      // #17 Grand Hotel: Grand Lobby Desk, Red Carpet & Lounge Seating
      const carpet = new THREE.Mesh(new THREE.PlaneGeometry(8, d - 10), accentMat);
      carpet.rotation.x = -Math.PI / 2;
      carpet.position.set(0, 0.3, 0);
      const reception = new THREE.Mesh(new THREE.BoxGeometry(18, 1.3, 2.5), woodMat);
      reception.position.set(0, 0.65, -d / 2 + 10);
      for (const lx of [-20, 20]) {
        const lounge = new THREE.Mesh(new THREE.BoxGeometry(10, 1.1, 4), counterMat);
        lounge.position.set(lx, 0.55, 6);
        grp.add(lounge);
      }
      grp.add(carpet, reception);
    }

    grp.position.set(cfg.x, baseY, cfg.z);
    grp.rotation.y = cfg.rotY;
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

  return enterableDoors;
}

// Zone 4: #20 Main Terminal (180x65x24), #21 Control Tower (35x35x45), #22 Main Hangar (130x75), #23 Secondary Hangar (90x63)
function buildAirport(scene, buildingPositions, nightWindowMats) {
  const tarmacMat = new THREE.MeshStandardMaterial({ color: 0x262d37, roughness: 0.86 });
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.88 });
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const yellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const edgeLightMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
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

  // Local group aligned with diagonal 1400m x 45m Runway 09/27
  const rwGrp = new THREE.Group();
  rwGrp.position.set(rCx, y, rCz);
  rwGrp.rotation.y = RUNWAY_ANGLE;

  const runway = new THREE.Mesh(new THREE.PlaneGeometry(RUNWAY.halfW * 2, RUNWAY_LENGTH), tarmacMat);
  runway.rotation.x = -Math.PI / 2;
  runway.receiveShadow = true;
  rwGrp.add(runway);

  // Centerline dashes & Runway Edge Lights (Befeuerung)
  for (let along = -RUNWAY_LENGTH / 2 + 55; along < RUNWAY_LENGTH / 2 - 55; along += 44) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 22), whiteMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(0, 0.04, along);
    rwGrp.add(dash);
    for (const side of [-1, 1]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), edgeLightMat);
      lamp.position.set(side * (RUNWAY.halfW + 1.2), 0.3, along);
      rwGrp.add(lamp);
    }
  }
  // Threshold Piano Keys at both ends (09 / 27)
  for (const endZ of [-RUNWAY_LENGTH / 2 + 26, RUNWAY_LENGTH / 2 - 26]) {
    for (let k = -4; k <= 4; k++) {
      if (k === 0) continue;
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 24), whiteMat);
      bar.rotation.x = -Math.PI / 2;
      bar.position.set(k * 4.2, 0.05, endZ);
      rwGrp.add(bar);
    }
  }

  // Parallel Taxiway (W=22m) & Apron (620m x 280m) on SW side (Local -X)
  const taxiway = new THREE.Mesh(new THREE.PlaneGeometry(22, RUNWAY_LENGTH - 80), tarmacMat);
  taxiway.rotation.x = -Math.PI / 2;
  taxiway.position.set(-68, -0.01, 0);
  rwGrp.add(taxiway);

  const apron = new THREE.Mesh(new THREE.PlaneGeometry(280, 620), apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(-195, -0.02, 0);
  apron.receiveShadow = true;
  rwGrp.add(apron);

  // 3 Connecting Taxiways (W=22m)
  for (const tz of [-RUNWAY_LENGTH / 2 + 240, 0, RUNWAY_LENGTH / 2 - 260]) {
    const conn = new THREE.Mesh(new THREE.PlaneGeometry(85, 22), tarmacMat);
    conn.rotation.x = -Math.PI / 2;
    conn.position.set(-45, -0.01, tz);
    rwGrp.add(conn);
    const guide = new THREE.Mesh(new THREE.PlaneGeometry(78, 1.0), yellowMat);
    guide.rotation.x = -Math.PI / 2;
    guide.position.set(-45, 0.04, tz);
    rwGrp.add(guide);
  }
  scene.add(rwGrp);

  // #20 Main Terminal (180m x 65m, h = 24m)
  const termCfg = AIRPORT_LANDMARKS.terminal;
  const termGrp = new THREE.Group();
  const termBody = new THREE.Mesh(new THREE.BoxGeometry(termCfg.w, termCfg.h, termCfg.d), wallMat);
  termBody.position.y = termCfg.h / 2;
  termBody.castShadow = true;
  const termGlass = new THREE.Mesh(new THREE.BoxGeometry(termCfg.w - 8, termCfg.h * 0.55, termCfg.d + 1), glassMat);
  termGlass.position.y = termCfg.h * 0.52;
  const termSign = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 6),
    new THREE.MeshBasicMaterial({ map: createSignTexture('#20 TERMINAL', '#0f172a', '#38bdf8') })
  );
  termSign.position.set(0, termCfg.h - 4, termCfg.d / 2 + 0.8);
  termGrp.add(termBody, termGlass, termSign);
  termGrp.position.set(termCfg.x, y, termCfg.z);
  termGrp.rotation.y = termCfg.rotY;
  scene.add(termGrp);
  addOrientedBoxCollider(termCfg.x, termCfg.z, termCfg.w + 2, termCfg.d + 2, termCfg.rotY);
  buildingPositions.push({ x: termCfg.x, z: termCfg.z, w: 120, d: 90 });

  // #21 Control Tower (35m x 35m base, h = 45m + Rotating Radar Dish)
  const ctl = AIRPORT_LANDMARKS.controlTower;
  const ctlBase = new THREE.Mesh(new THREE.BoxGeometry(ctl.w, 8, ctl.d), wallMat);
  ctlBase.position.set(ctl.x, y + 4, ctl.z);
  ctlBase.castShadow = true;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 9.5, 29, 12), wallMat);
  shaft.position.set(ctl.x, y + 22.5, ctl.z);
  shaft.castShadow = true;
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 10.5, 8, 12), glassMat);
  cab.position.set(ctl.x, y + 40, ctl.z);
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 14.5, 2.0, 12), wallMat);
  roof.position.set(ctl.x, y + 45, ctl.z);
  const radarDish = new THREE.Group();
  radarDish.add(new THREE.Mesh(new THREE.BoxGeometry(11, 2.5, 1.5), wallMat));
  radarDish.position.set(ctl.x, y + 48.5, ctl.z);
  scene.add(ctlBase, shaft, cab, roof, radarDish);
  addBoxCollider(ctl.x, ctl.z, ctl.w + 2, ctl.d + 2);

  // #22 Main Hangar (130m x 75m) & #23 Secondary Hangar (90m x 63m)
  for (const hg of [AIRPORT_LANDMARKS.mainHangar, AIRPORT_LANDMARKS.secondaryHangar]) {
    const hGrp = new THREE.Group();
    const hBox = new THREE.Mesh(new THREE.BoxGeometry(hg.w, hg.h, hg.d), hangarMat);
    hBox.position.y = hg.h / 2;
    hBox.castShadow = true;
    const hRoof = new THREE.Mesh(
      new THREE.CylinderGeometry(hg.d * 0.51, hg.d * 0.51, hg.w, 12, 1, false, 0, Math.PI),
      wallMat
    );
    hRoof.rotation.z = Math.PI / 2;
    hRoof.rotation.x = Math.PI / 2;
    hRoof.position.y = hg.h;
    hRoof.scale.set(1, 0.35, 1);
    hGrp.add(hBox, hRoof);
    hGrp.position.set(hg.x, y, hg.z);
    hGrp.rotation.y = hg.rotY;
    scene.add(hGrp);
    addOrientedBoxCollider(hg.x, hg.z, hg.w + 2, hg.d + 2, hg.rotY);
    buildingPositions.push({ x: hg.x, z: hg.z, w: hg.w * 0.85, d: hg.d * 0.85 });
  }

  // Parked Passenger Airliners & Prop Planes on Apron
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
  buildParkedPlane(380, 125, Math.PI * 0.4, 1.05);
  buildParkedPlane(520, 125, Math.PI * 0.45, 1.05);
  buildParkedPlane(880, 130, Math.PI * 0.35, 1.15);
  buildParkedPlane(990, 130, Math.PI * 0.4, 1.15);
  buildParkedPlane(1120, 145, Math.PI * 0.2, 0.65);

  return { radarDish };
}

// North Radio Beacon Hill
function buildRadioTower(scene) {
  const x = RADIO_TOWER_LOC.x;
  const z = RADIO_TOWER_LOC.z;
  const baseY = getTerrainHeight(x, z);
  const grp = new THREE.Group();

  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5, metalness: 0.35 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5, metalness: 0.25 });
  const shedMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.75 });

  const levels = 7;
  const segH = 15;
  for (let i = 0; i < levels; i++) {
    const rBot = 12 - i * 1.35;
    const rTop = 12 - (i + 1) * 1.35;
    const sec = new THREE.Mesh(
      new THREE.CylinderGeometry(Math.max(1.2, rTop), Math.max(1.8, rBot), segH, 6),
      i % 2 === 0 ? redMat : whiteMat
    );
    sec.position.y = i * segH + segH / 2;
    sec.castShadow = true;
    grp.add(sec);
  }
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.2, 24, 6), whiteMat);
  spire.position.y = levels * segH + 12;
  grp.add(spire);

  const shed = new THREE.Mesh(new THREE.BoxGeometry(20, 8, 14), shedMat);
  shed.position.set(22, 4, 8);
  grp.add(shed);

  const radioBeacon = new THREE.Mesh(
    new THREE.SphereGeometry(2.2, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xff2222, emissive: 0xff0000, emissiveIntensity: 1.5 })
  );
  radioBeacon.position.y = levels * segH + 24;
  grp.add(radioBeacon);

  grp.position.set(x, baseY, z);
  scene.add(grp);
  addCircleCollider(x, z, 13);

  return { radioBeacon };
}

// #24 East Lighthouse Cliff (25m x 25m base, h = 22m)
function buildLighthouse(scene) {
  const lh = AIRPORT_LANDMARKS.lighthouse;
  const x = lh.x;
  const z = lh.z;
  const baseY = getTerrainHeight(x, z);
  const grp = new THREE.Group();

  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 1.4,
  });

  // 25m x 25m stone foundation plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(lh.w, 3, lh.d), darkMat);
  plinth.position.y = 1.5;
  grp.add(plinth);

  for (let i = 0; i < 4; i++) {
    const tier = new THREE.Mesh(
      new THREE.CylinderGeometry(5.2 - i * 0.45, 5.8 - i * 0.45, 4.5, 14),
      i % 2 === 0 ? whiteMat : redMat
    );
    tier.position.y = 3 + i * 4.5 + 2.25;
    tier.castShadow = true;
    grp.add(tier);
  }
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.5, 4.0, 12), lampMat);
  lantern.position.y = 22.5;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(4.2, 4.0, 12), darkMat);
  cap.position.y = 26.5;
  grp.add(lantern, cap);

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
  grp.add(lighthouseBeam);

  grp.position.set(x, baseY, z);
  scene.add(grp);
  addBoxCollider(x, z, lh.w, lh.d);

  return { lighthouseBeam };
}

// #30-#33 Swamp Watchtowers, Off-Road Arches & Instanced Trees/Bushes
function buildWetlandAndInstancedNature(scene, rng) {
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4a21, roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x5c3416, roughness: 0.9 });
  const yellowBanner = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.92 });

  // Wooden Lookout Watchtowers on #31 & #33 Swamp Islets
  for (const isl of SW_ISLETS) {
    if (!isl.hasWatchtower) continue;
    const wy = getTerrainHeight(isl.x, isl.z);
    const tower = new THREE.Group();
    for (const [lx, lz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 18, 6), woodMat);
      post.position.set(lx, 9, lz);
      tower.add(post);
    }
    const plat = new THREE.Mesh(new THREE.BoxGeometry(10.5, 1.2, 10.5), woodMat);
    plat.position.y = 16;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(8.5, 5.5, 4), roofMat);
    roof.position.y = 22.5;
    roof.rotation.y = Math.PI / 4;
    tower.add(plat, roof);
    tower.position.set(isl.x, wy, isl.z);
    scene.add(tower);
    addBoxCollider(isl.x, isl.z, 10, 10);
  }

  // #33 Southern Outpost (45m x 35m Sumpfstation / Fischerhütte)
  const out = SWAMP_CONFIG.outpost;
  const outY = getTerrainHeight(out.x, out.z);
  const outGrp = new THREE.Group();
  const outDeck = new THREE.Mesh(new THREE.BoxGeometry(out.w, 1.4, out.d), woodMat);
  outDeck.position.y = 0.7;
  const outCabin = new THREE.Mesh(new THREE.BoxGeometry(out.w * 0.72, out.h, out.d * 0.68), woodMat);
  outCabin.position.y = out.h / 2 + 1.2;
  outCabin.castShadow = true;
  const outRoof = new THREE.Mesh(new THREE.ConeGeometry(out.w * 0.52, 6.5, 4), roofMat);
  outRoof.position.y = out.h + 4.4;
  outRoof.rotation.y = Math.PI / 4;
  const outSign = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 4),
    new THREE.MeshBasicMaterial({ map: createSignTexture('#33 OUTPOST', '#5c3416', '#facc15') })
  );
  outSign.position.set(0, out.h - 1, (out.d * 0.68) / 2 + 0.4);
  outGrp.add(outDeck, outCabin, outRoof, outSign);
  outGrp.position.set(out.x, outY, out.z);
  scene.add(outGrp);
  addBoxCollider(out.x, out.z, out.w * 0.75, out.d * 0.72);

  // Off-Road Gantry Arches & Tire Stacks at Swamp Entrances (#30)
  for (const [ax, az, ayaw] of [
    [-220, 520, 0],
    [-1120, 540, 0.15],
    [-1240, 1100, -0.3],
  ]) {
    const ay = getTerrainHeight(ax, az);
    const arch = new THREE.Group();
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 11, 7), woodMat);
    p1.position.set(-10, 5.5, 0);
    const p2 = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 11, 7), woodMat);
    p2.position.set(10, 5.5, 0);
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(22, 2.2, 0.9), yellowBanner);
    topBar.position.set(0, 10.5, 0);
    arch.add(p1, p2, topBar);
    arch.position.set(ax, ay, az);
    arch.rotation.y = ayaw;
    scene.add(arch);

    for (const side of [-12.5, 12.5]) {
      for (let st = 0; st < 3; st++) {
        const tire = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.45, 7, 12), tireMat);
        tire.rotation.x = Math.PI / 2;
        tire.position.set(ax + side * Math.cos(ayaw), ay + 0.5 + st * 0.9, az - side * Math.sin(ayaw));
        scene.add(tire);
      }
    }
  }

  // Instanced Pine Trees + Instanced Organic Bushes across Green Zones
  const maxTrees = 680;
  const maxBushes = 420;
  const trunkGeo = new THREE.CylinderGeometry(0.7, 1.1, 7.5, 6);
  const foliageGeo = new THREE.ConeGeometry(5.5, 16, 7);
  const bushGeo = new THREE.DodecahedronGeometry(2.8, 1);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.92 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x265c2b, roughness: 0.88 });
  const bushMat = new THREE.MeshStandardMaterial({ color: 0x3b7a36, roughness: 0.9 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, maxTrees);
  const foliage = new THREE.InstancedMesh(foliageGeo, foliageMat, maxTrees);
  const bushes = new THREE.InstancedMesh(bushGeo, bushMat, maxBushes);
  const dummy = new THREE.Object3D();

  let placedTrees = 0;
  for (let attempt = 0; attempt < 3400 && placedTrees < maxTrees; attempt++) {
    const x = (rng() - 0.5) * (WORLD_SIZE - 320);
    const z = (rng() - 0.5) * (WORLD_SIZE - 320);
    const { margin } = getIslandMask(x, z);
    if (margin < 62) continue;
    if (getLakeDepthFactor(x, z) > 0.05) continue;
    if (isOnPortQuay(x, z) || isOnAirportTarmac(x, z) || isInCityBounds(x, z)) continue;
    if (isOnHighway(x, z) || isOnConnectorRoad(x, z) || isOnCityStreet(x, z) || isOnVillageRoad(x, z)) continue;
    const y = getTerrainHeight(x, z);
    if (y < 1.0 || y > 74) continue;

    const sc = 0.85 + rng() * 0.85;
    dummy.position.set(x, y + 3.6 * sc, z);
    dummy.scale.set(sc, sc, sc);
    dummy.rotation.y = rng() * Math.PI * 2;
    dummy.updateMatrix();
    trunks.setMatrixAt(placedTrees, dummy.matrix);

    dummy.position.set(x, y + 12.5 * sc, z);
    dummy.updateMatrix();
    foliage.setMatrixAt(placedTrees, dummy.matrix);

    if (placedTrees % 4 === 0) addCircleCollider(x, z, 1.5 * sc);
    placedTrees++;
  }
  trunks.count = placedTrees;
  foliage.count = placedTrees;
  trunks.instanceMatrix.needsUpdate = true;
  foliage.instanceMatrix.needsUpdate = true;
  scene.add(trunks, foliage);

  let placedBushes = 0;
  for (let attempt = 0; attempt < 2200 && placedBushes < maxBushes; attempt++) {
    const x = (rng() - 0.5) * (WORLD_SIZE - 320);
    const z = (rng() - 0.5) * (WORLD_SIZE - 320);
    const { margin } = getIslandMask(x, z);
    if (margin < 48) continue;
    if (getLakeDepthFactor(x, z) > 0.05) continue;
    if (isOnPortQuay(x, z) || isOnAirportTarmac(x, z) || isInCityBounds(x, z)) continue;
    if (isOnHighway(x, z) || isOnConnectorRoad(x, z) || isOnCityStreet(x, z) || isOnVillageRoad(x, z)) continue;
    const y = getTerrainHeight(x, z);
    if (y < 0.8 || y > 55) continue;

    const sc = 0.65 + rng() * 0.9;
    dummy.position.set(x, y + 1.2 * sc, z);
    dummy.scale.set(sc * 1.2, sc * 0.75, sc * 1.15);
    dummy.rotation.y = rng() * Math.PI * 2;
    dummy.updateMatrix();
    bushes.setMatrixAt(placedBushes, dummy.matrix);
    placedBushes++;
  }
  bushes.count = placedBushes;
  bushes.instanceMatrix.needsUpdate = true;
  scene.add(bushes);
}

// #40 SE Resort Island & #42 Wooden Boat Docks
function buildSmallIsland(scene, rng, buildingPositions, nightWindowMats) {
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
  const roofColors = [0xb91c1c, 0x2563eb, 0xc2410c, 0x334155, 0x0f766e];
  const poolMat = new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.2, metalness: 0.15 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.9 });
  const boatMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
  const sailMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, side: THREE.DoubleSide });
  const courtMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.85 });
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfde047,
    emissiveIntensity: 0.05,
  });
  nightWindowMats.push(winMat);

  const dx = SMALL_ISLAND.roadEnd.x - SMALL_ISLAND.roadStart.x;
  const dz = SMALL_ISLAND.roadEnd.z - SMALL_ISLAND.roadStart.z;
  const ang = Math.atan2(dx, dz);
  const pX = Math.cos(ang);
  const pZ = -Math.sin(ang);

  for (let i = 0; i < 6; i++) {
    const t = 0.14 + (i / 5) * 0.72;
    if (Math.abs(t - 0.5) < 0.09) continue;
    const rx = SMALL_ISLAND.roadStart.x + dx * t;
    const rz = SMALL_ISLAND.roadStart.z + dz * t;

    for (const side of [-1, 1]) {
      const hx = rx + pX * side * 56;
      const hz = rz + pZ * side * 56;
      if (getIslandMask(hx, hz).margin < 45) continue;
      const hy = getTerrainHeight(hx, hz);

      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(26, 11, 20), wallMat);
      body.position.y = 5.5;
      body.castShadow = true;
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(19, 6.5, 4),
        new THREE.MeshStandardMaterial({ color: roofColors[(i + (side > 0 ? 1 : 0)) % roofColors.length], roughness: 0.75 })
      );
      roof.position.y = 14.2;
      roof.rotation.y = Math.PI / 4;
      const pool = new THREE.Mesh(new THREE.BoxGeometry(14, 0.5, 9), poolMat);
      pool.position.set(0, 0.3, side * 16);
      g.add(body, roof, pool);
      g.position.set(hx, hy, hz);
      g.rotation.y = ang;
      scene.add(g);
      addOrientedBoxCollider(hx, hz, 28, 22, ang);
      buildingPositions.push({ x: hx, z: hz, w: 26, d: 20 });
    }
  }

  // Resort Tennis Court
  const tcx = SMALL_ISLAND.cx + 125;
  const tcz = SMALL_ISLAND.cz - 30;
  const tcy = getTerrainHeight(tcx, tcz);
  const court = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(26, 0.3, 14), courtMat);
  const net = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.4, 14), lineMat);
  net.position.y = 0.8;
  court.add(base, net);
  court.position.set(tcx, tcy + 0.15, tcz);
  court.rotation.y = ang;
  scene.add(court);

  // #42 Ferry Pier (L = 140m, W = 12m) & Marina
  const fp = RESORT_ISLAND_CONFIG.ferryPier;
  const pierGrp = new THREE.Group();
  const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(fp.width, 1.0, fp.length), woodMat);
  pierDeck.position.set(0, 2.3, fp.length / 2);
  pierDeck.castShadow = true;
  const ferry = new THREE.Mesh(new THREE.BoxGeometry(16, 6.5, 42), boatMat);
  ferry.position.set(16, 2.6, fp.length - 30);
  pierGrp.add(pierDeck, ferry);
  pierGrp.position.set(fp.x, WATER_LEVEL, fp.z);
  pierGrp.rotation.y = fp.yaw;
  scene.add(pierGrp);

  // #42 Wooden Boat Piers / Docks around the Small Island
  for (const d of RESORT_ISLAND_CONFIG.docks) {
    const dock = new THREE.Group();
    const plank = new THREE.Mesh(new THREE.BoxGeometry(8, 0.8, 44), woodMat);
    plank.position.set(0, 2.2, 22);
    const boat = new THREE.Mesh(new THREE.BoxGeometry(6.5, 2.6, 17), boatMat);
    boat.position.set(8.5, 0.9, 30);
    dock.add(plank, boat);
    if (d.sail) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 13, 6), woodMat);
      mast.position.set(8.5, 8.2, 30);
      const sail = new THREE.Mesh(new THREE.ConeGeometry(4.5, 10, 3), sailMat);
      sail.position.set(8.5, 8.5, 31.5);
      dock.add(mast, sail);
    }
    dock.position.set(d.x, WATER_LEVEL, d.z);
    dock.rotation.y = d.yaw;
    scene.add(dock);
  }
}

function buildClouds(scene, rng) {
  const clouds = [];
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 1,
    transparent: true,
    opacity: 0.82,
  });
  for (let i = 0; i < 28; i++) {
    const g = new THREE.Group();
    const puffs = 3 + Math.floor(rng() * 3);
    for (let p = 0; p < puffs; p++) {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(26 + rng() * 24, 1), cloudMat);
      m.position.set((p - 1.5) * 30, (rng() - 0.5) * 8, (rng() - 0.5) * 20);
      m.scale.set(1.5, 0.52, 1.0);
      g.add(m);
    }
    g.position.set((rng() - 0.5) * WORLD_SIZE, 280 + rng() * 90, (rng() - 0.5) * WORLD_SIZE);
    g.userData.speed = 4.0 + rng() * 4.5;
    scene.add(g);
    clouds.push(g);
  }
  return clouds;
}
