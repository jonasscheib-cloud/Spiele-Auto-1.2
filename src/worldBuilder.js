import * as THREE from 'three';
import {
  WORLD_SIZE,
  WATER_LEVEL,
  HIGHWAY_HALF_W,
  CONNECTOR_HALF_W,
  CITY_STREETS_X,
  CITY_STREETS_Z,
  CITY_STREET_HALF_W,
  RUNWAY,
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
  addBoxCollider,
  addCircleCollider,
  boxColliders,
  circleColliders,
} from './worldData.js';

function createRng(seed = 1337) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Realistic, organic sculpted rock geometry (no blocky cubes!)
function createNaturalRockGeometry(seed = 1) {
  const geo = new THREE.IcosahedronGeometry(1, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const n1 = Math.sin(vx * 3.1 + seed * 1.7) * Math.cos(vy * 2.7 - seed) * Math.sin(vz * 3.4 + seed * 0.5);
    const n2 = Math.cos(vx * 6.2 - vz * 5.1 + seed * 2.3) * 0.14;
    const ridge = Math.abs(Math.sin((vx + vz) * 2.4 + seed)) * 0.18;
    const scale = 0.84 + n1 * 0.24 + n2 + ridge;
    // Slightly flatten bottom so rocks sit naturally into slopes
    const yMul = vy < 0 ? 0.65 : 0.92;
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
  for (let i = 0; i < 1600; i++) {
    const v = 34 + Math.floor(Math.random() * 26);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ctx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 4);
  return tex;
}

export function buildWorld(scene) {
  // Clear previous colliders if rebuilt
  boxColliders.length = 0;
  circleColliders.length = 0;

  const rng = createRng(2026);
  const buildingPositions = [];
  const nightWindowMats = [];
  const asphaltTex = createAsphaltTexture();

  // 1. Terrain & Ocean
  buildTerrain(scene);
  const waterMesh = buildWater(scene);

  // 2. Roads, Ocean Bridge, Wooden Wetland Bridges, Mountain Serpentines
  buildRoadsAndBridges(scene, asphaltTex);

  // 3. Natural Sculpted Rocks & Coastal Cliffs
  buildCoastalRocksAndCliffs(scene, rng);

  // 4. West Container Harbor / Port
  buildHarbor(scene, rng, buildingPositions);

  // 5. City, Residential Neighborhood & Hospital
  buildCityAndResidential(scene, rng, buildingPositions, nightWindowMats);

  // 6. NE Airport (Runway, Taxiway, Terminal, Control Tower, Hangars)
  const { radarDish } = buildAirport(scene, buildingPositions, nightWindowMats);

  // 7. North Radio / Sendeturm
  const { radioBeacon } = buildRadioTower(scene);

  // 8. East Lighthouse (Leuchtturm)
  const { lighthouseBeam } = buildLighthouse(scene);

  // 9. SW Wetland Watchtowers & Instanced Trees
  buildWetlandAndTrees(scene, rng);

  // 10. SE Small Resort Island (Houses, Pools, Boat Docks & Moored Boats)
  buildSmallIsland(scene, rng, buildingPositions, nightWindowMats);

  // 11. Drifting Clouds
  const clouds = buildClouds(scene, rng);

  return {
    buildingPositions,
    update(dt, nightFactor = 0, nowSec = 0) {
      if (radarDish) radarDish.rotation.y += dt * 1.1;
      if (lighthouseBeam) {
        lighthouseBeam.rotation.y += dt * 0.95;
        lighthouseBeam.visible = nightFactor > 0.15;
      }
      if (radioBeacon) {
        const pulse = Math.sin(nowSec * 3.8) > 0 ? 1.8 : 0.25;
        radioBeacon.material.emissiveIntensity = pulse;
      }
      if (waterMesh) {
        waterMesh.position.y = WATER_LEVEL + Math.sin(nowSec * 1.1) * 0.08;
      }
      const winEmissive = Math.max(0.04, nightFactor * 0.95);
      for (let i = 0; i < nightWindowMats.length; i++) {
        nightWindowMats[i].emissiveIntensity = winEmissive;
      }
      for (const c of clouds) {
        c.position.x += c.userData.speed * dt;
        if (c.position.x > WORLD_SIZE * 0.58) c.position.x = -WORLD_SIZE * 0.58;
      }
    },
  };
}

function buildTerrain(scene) {
  const segs = 230;
  const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    // For terrain mesh, ignore bridges so terrain drops naturally into ocean under bridges!
    const h = getRawGroundHeight(x, z);
    pos.setY(i, h);

    const { margin, islandId } = getIslandMask(x, z);
    const lakeF = getLakeDepthFactor(x, z);
    const mud = getMudFactor(x, z);

    if (h < WATER_LEVEL - 0.15) {
      c.set(lakeF > 0.1 ? '#295744' : '#1b5d85');
    } else if (isOnPortQuay(x, z)) {
      c.set('#7a8594');
    } else if (isOnAirportTarmac(x, z)) {
      c.set('#596575');
    } else if (isOnHighway(x, z) || isOnConnectorRoad(x, z) || isOnCityStreet(x, z)) {
      c.set('#374151');
    } else if (isOnVillageRoad(x, z)) {
      c.set('#9e8868');
    } else if (margin < 52) {
      c.set(islandId === 'islet' ? '#7b8288' : '#dfc68c'); // Golden sandy beach
    } else if (h > 42) {
      // Alpine mountain granite & sunlit rock
      const t = Math.min(1, (h - 42) / 115);
      c.setRGB(0.46 + t * 0.2, 0.48 + t * 0.19, 0.47 + t * 0.2);
    } else if (h > 14 && Math.hypot(x - MOUNTAIN_PEAK.x, z - MOUNTAIN_PEAK.z) < MOUNTAIN_PEAK.radius) {
      c.set('#5d7552');
    } else if (mud > 0.12) {
      c.set('#63472b');
    } else if (x >= -1300 && x <= 40 && z >= -700 && z <= 140) {
      c.set('#62707e'); // Urban concrete ground
    } else {
      const shade = 0.94 + Math.sin(x * 0.015) * Math.cos(z * 0.015) * 0.06;
      c.setRGB(0.29 * shade, 0.54 * shade, 0.25 * shade);
    }

    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.93,
    metalness: 0.02,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  scene.add(mesh);
}

// Raw ground height without bridge override (so terrain slopes into ocean cleanly beneath bridges)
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
  const lakeDrop = lakeF > 0 ? -lakeF * 5.8 : 0;
  if (isOnAirportTarmac(x, z) && margin > 40) return 3.0;
  // Delegate to getTerrainHeight outside bridge footprint for exact match!
  const h = getTerrainHeight(x, z);
  if (getMainBridgeInfo(x, z).onBridge) return baseH + lakeDrop;
  return h;
}

function buildWater(scene) {
  const geo = new THREE.PlaneGeometry(WORLD_SIZE * 2.2, WORLD_SIZE * 2.2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    color: 0x166ba0,
    roughness: 0.22,
    metalness: 0.18,
    transparent: true,
    opacity: 0.9,
  });
  const water = new THREE.Mesh(geo, mat);
  water.position.y = WATER_LEVEL;
  water.receiveShadow = true;
  scene.add(water);
  return water;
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
    const count = Math.floor(len / 22);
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
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    color: 0x38414e,
    roughness: 0.86,
  });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5, metalness: 0.35 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.9 });
  const postMat = new THREE.MeshStandardMaterial({ color: 0x5c3a1a, roughness: 0.92 });

  // Main Coastal Boulevard (z = 120)
  addRoadStrip(scene, -1300, 120, 240, 120, HIGHWAY_HALF_W * 2, roadMat, 0.16, true);
  // Main North-South Connector (x = 0)
  addRoadStrip(scene, 0, -1500, 0, 140, CONNECTOR_HALF_W * 2, roadMat, 0.15, true);
  // Bridge approach connector
  addRoadStrip(scene, 0, 120, MAIN_BRIDGE.x1, MAIN_BRIDGE.z1, 22, roadMat, 0.16, true);

  // City Grid Streets
  for (const sx of CITY_STREETS_X) {
    addRoadStrip(scene, sx, -660, sx, 120, CITY_STREET_HALF_W * 2, roadMat, 0.13, true);
  }
  for (const sz of CITY_STREETS_Z) {
    addRoadStrip(scene, -1280, sz, 0, sz, CITY_STREET_HALF_W * 2, roadMat, 0.13, true);
  }

  // Airport Access, Radio Tower Road & Lighthouse Road
  addRoadStrip(scene, 0, -520, 560, -520, 22, roadMat, 0.15, true);
  addRoadStrip(scene, 560, -520, 560, -900, 22, roadMat, 0.15, true);
  addRoadStrip(scene, 560, -1080, 540, -1650, 16, roadMat, 0.18, true);
  addRoadStrip(scene, 1400, -740, 1700, -700, 16, roadMat, 0.18, true);

  // Small Island Main Avenue & Cross-Street
  addRoadStrip(
    scene,
    SMALL_ISLAND.roadStart.x,
    SMALL_ISLAND.roadStart.z,
    SMALL_ISLAND.roadEnd.x,
    SMALL_ISLAND.roadEnd.z,
    22,
    roadMat,
    0.16,
    true
  );
  addRoadStrip(
    scene,
    SMALL_ISLAND.crossStart.x,
    SMALL_ISLAND.crossStart.z,
    SMALL_ISLAND.crossEnd.x,
    SMALL_ISLAND.crossEnd.z,
    22,
    roadMat,
    0.16,
    true
  );

  // Connecting Ocean Bridge (MAIN_BRIDGE) — segmented smooth arch + pillars + guardrails
  const bSegs = 28;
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

    // Side guardrails
    for (const side of [-1, 1]) {
      const rx = mx + perpX * side * (MAIN_BRIDGE.halfW - 0.5);
      const rz = mz + perpZ * side * (MAIN_BRIDGE.halfW - 0.5);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.1, segLen), railMat);
      rail.position.set(rx, ym + 0.55, rz);
      rail.rotation.order = 'YXZ';
      rail.rotation.y = bAng;
      rail.rotation.x = -pitch;
      scene.add(rail);
    }

    // Concrete piers into ocean every 4 segments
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

  // 7 Drivable Wooden Bridges across SW Wetland & Coastal Bay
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

    // Wooden pilings & low side posts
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

  // Mountain Serpentine Gravel Road visual ribbon following terrain height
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

function buildCoastalRocksAndCliffs(scene, rng) {
  const rockGeos = [
    createNaturalRockGeometry(1),
    createNaturalRockGeometry(2.7),
    createNaturalRockGeometry(5.3),
    createNaturalRockGeometry(8.9),
  ];
  const rockMats = [
    new THREE.MeshStandardMaterial({ color: 0x6e757d, roughness: 0.92, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: 0x858b92, roughness: 0.9, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: 0x585f66, roughness: 0.95, flatShading: true }),
  ];

  const placeRockCluster = (cx, cz, count, minR, maxR, spread, addCol = false) => {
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
      const mesh = new THREE.Mesh(
        rockGeos[Math.floor(rng() * rockGeos.length)],
        rockMats[Math.floor(rng() * rockMats.length)]
      );
      mesh.position.set(rx, ry + r * 0.25, rz);
      mesh.scale.set(r * (0.9 + rng() * 0.5), r * (0.65 + rng() * 0.45), r * (0.9 + rng() * 0.5));
      mesh.rotation.set(rng() * 0.4, rng() * Math.PI * 2, rng() * 0.4);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
      if (addCol && r > 6) {
        addCircleCollider(rx, rz, r * 0.72);
      }
    }
  };

  // Dramatic rocky cliffs around Lighthouse Headland
  placeRockCluster(LIGHTHOUSE_LOC.x + 110, LIGHTHOUSE_LOC.z - 40, 14, 14, 34, 170, true);
  placeRockCluster(LIGHTHOUSE_LOC.x - 40, LIGHTHOUSE_LOC.z + 110, 12, 12, 28, 150, true);

  // Sculpted rocky boulders on Mountain slopes & base
  for (let i = 0; i < 42; i++) {
    const a = rng() * Math.PI * 2;
    const d = 140 + rng() * 340;
    const rx = MOUNTAIN_PEAK.x + Math.cos(a) * d;
    const rz = MOUNTAIN_PEAK.z + Math.sin(a) * d;
    if (isOnVillageRoad(rx, rz)) continue;
    const r = 10 + rng() * 24;
    const mesh = new THREE.Mesh(
      rockGeos[i % rockGeos.length],
      rockMats[i % rockMats.length]
    );
    mesh.position.set(rx, getTerrainHeight(rx, rz) + r * 0.15, rz);
    mesh.scale.set(r * 1.2, r * 0.85, r * 1.1);
    mesh.rotation.set(rng() * 0.5, rng() * Math.PI * 2, rng() * 0.5);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    if (r > 14) addCircleCollider(rx, rz, r * 0.7);
  }

  // Rocky outcrops on SW Bay Islets & Wetland shore
  for (const isl of SW_ISLETS) {
    placeRockCluster(isl.x, isl.z, 8, 9, 22, isl.r * 0.95, false);
  }

  // Coastal cliff rocks near Main Island south-east bay & Small Island coves
  placeRockCluster(340, 80, 10, 10, 24, 140, false);
  placeRockCluster(SMALL_ISLAND.cx - 320, SMALL_ISLAND.cz + 180, 8, 8, 18, 95, false);
  placeRockCluster(SMALL_ISLAND.cx + 310, SMALL_ISLAND.cz - 190, 8, 8, 18, 95, false);
}

function buildHarbor(scene, rng, buildingPositions) {
  const quayMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 });
  const craneMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45, metalness: 0.4 });
  const craneWhite = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 });
  const containerColors = [0xdc2626, 0x2563eb, 0x16a34a, 0xea580c, 0xeab308, 0x475569];
  const containerMats = containerColors.map((col) => new THREE.MeshStandardMaterial({ color: col, roughness: 0.65 }));

  // Concrete Quay Wall along West Harbor edge
  const quay = new THREE.Mesh(
    new THREE.BoxGeometry(PORT_AREA.xMax - PORT_AREA.xMin, 6, PORT_AREA.zMax - PORT_AREA.zMin),
    quayMat
  );
  quay.position.set(
    (PORT_AREA.xMin + PORT_AREA.xMax) / 2,
    -0.55,
    (PORT_AREA.zMin + PORT_AREA.zMax) / 2
  );
  quay.receiveShadow = true;
  scene.add(quay);

  // 3 Tall Harbor Gantry Cranes
  for (const cz of [-680, -400, -140]) {
    const cx = PORT_AREA.xMin + 36;
    const crane = new THREE.Group();
    const legGeo = new THREE.BoxGeometry(3.2, 42, 3.2);
    for (const [lx, lz] of [[-12, -12], [12, -12], [-12, 12], [12, 12]]) {
      const leg = new THREE.Mesh(legGeo, craneMat);
      leg.position.set(lx, 21, lz);
      leg.castShadow = true;
      crane.add(leg);
    }
    const boom = new THREE.Mesh(new THREE.BoxGeometry(86, 4.5, 6), craneWhite);
    boom.position.set(-14, 42, 0);
    boom.castShadow = true;
    crane.add(boom);
    crane.position.set(cx, 2.4, cz);
    scene.add(crane);
    addBoxCollider(cx, cz, 26, 26);
  }

  // Stacked Shipping Containers in rows
  const cGeo = new THREE.BoxGeometry(12, 6, 26);
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 4; col++) {
      const bx = -1640 + col * 58;
      const bz = -760 + row * 155;
      const stacks = 1 + Math.floor(rng() * 3);
      for (let st = 0; st < stacks; st++) {
        const box = new THREE.Mesh(cGeo, containerMats[Math.floor(rng() * containerMats.length)]);
        box.position.set(bx, 2.4 + 3 + st * 6.05, bz);
        box.castShadow = true;
        box.receiveShadow = true;
        scene.add(box);
      }
      addBoxCollider(bx, bz, 13, 27);
      buildingPositions.push({ x: bx, z: bz, w: 14, d: 28 });
    }
  }

  // 2 Moored Container Ships along the Western Quay
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
  const redHull = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.75 });
  for (const sz of [-560, -180]) {
    const ship = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(38, 12, 155), hullMat);
    hull.position.y = 4;
    hull.castShadow = true;
    const keel = new THREE.Mesh(new THREE.BoxGeometry(36, 4, 150), redHull);
    keel.position.y = -2;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(30, 22, 22), craneWhite);
    bridge.position.set(0, 18, 52);
    ship.add(hull, keel, bridge);
    for (let k = 0; k < 4; k++) {
      const cargo = new THREE.Mesh(
        new THREE.BoxGeometry(24, 9, 22),
        containerMats[(k + (sz < -300 ? 0 : 2)) % containerMats.length]
      );
      cargo.position.set(0, 14, -42 + k * 26);
      ship.add(cargo);
    }
    ship.position.set(PORT_AREA.xMin - 34, WATER_LEVEL + 1.5, sz);
    scene.add(ship);
  }
}

function buildCityAndResidential(scene, rng, buildingPositions, nightWindowMats) {
  const towerColors = [0xdbe3ec, 0xcbd5e1, 0x94a3b8, 0xb8c4d0, 0x7e8a9a];
  const resWallColors = [0xf8fafc, 0xfef3c7, 0xe2e8f0, 0xfde68a];
  const roofColors = [0xb91c1c, 0x9a3412, 0xc2410c, 0x475569];
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfde047,
    emissiveIntensity: 0.05,
    roughness: 0.25,
  });
  nightWindowMats.push(windowMat);

  // Reserved landmark spots in City so we don't overlap Police, Dealer, Garage, Hospital
  const reserved = [
    [-280, -480, 75], // Police
    [-560, -240, 80], // Dealer
    [-1180, -240, 75], // City Garage
    [-420, 145, 70], // City Gas
    [-140, -260, 70], // City Villa
    [-120, 30, 80], // Hospital
  ];

  // Populate city blocks between CITY_STREETS_X and CITY_STREETS_Z
  for (let ix = 0; ix < CITY_STREETS_X.length - 1; ix++) {
    for (let iz = 0; iz < CITY_STREETS_Z.length - 1; iz++) {
      const xMin = CITY_STREETS_X[ix] + 24;
      const xMax = CITY_STREETS_X[ix + 1] - 24;
      const zMin = CITY_STREETS_Z[iz] + 24;
      const zMax = CITY_STREETS_Z[iz + 1] - 24;
      const isResidential = ix >= 2; // East half of city = residential houses like reference image!

      const cols = isResidential ? 3 : 2;
      const rows = isResidential ? 3 : 2;
      for (let gx = 0; gx < cols; gx++) {
        for (let gz = 0; gz < rows; gz++) {
          const bx = xMin + ((gx + 0.5) / cols) * (xMax - xMin);
          const bz = zMin + ((gz + 0.5) / rows) * (zMax - zMin);

          let skip = false;
          for (const [rx, rz, rr] of reserved) {
            if (Math.hypot(bx - rx, bz - rz) < rr) {
              skip = true;
              break;
            }
          }
          if (skip) continue;

          const baseY = getTerrainHeight(bx, bz);
          if (isResidential) {
            const w = 24 + rng() * 12;
            const d = 22 + rng() * 10;
            const h = 11 + rng() * 7;
            const wallMat = new THREE.MeshStandardMaterial({
              color: resWallColors[Math.floor(rng() * resWallColors.length)],
              roughness: 0.8,
            });
            const roofMat = new THREE.MeshStandardMaterial({
              color: roofColors[Math.floor(rng() * roofColors.length)],
              roughness: 0.78,
            });
            const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
            body.position.set(bx, baseY + h / 2, bz);
            body.castShadow = true;
            body.receiveShadow = true;
            scene.add(body);

            const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.74, 7.5, 4), roofMat);
            roof.position.set(bx, baseY + h + 3.75, bz);
            roof.rotation.y = Math.PI / 4;
            roof.castShadow = true;
            scene.add(roof);

            addBoxCollider(bx, bz, w + 1.5, d + 1.5);
            buildingPositions.push({ x: bx, z: bz, w, d });
          } else {
            const w = 44 + rng() * 26;
            const d = 40 + rng() * 24;
            const h = 28 + rng() * 68;
            const mat = new THREE.MeshStandardMaterial({
              color: towerColors[Math.floor(rng() * towerColors.length)],
              roughness: 0.65,
            });
            const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
            tower.position.set(bx, baseY + h / 2, bz);
            tower.castShadow = true;
            tower.receiveShadow = true;
            scene.add(tower);

            // Subtle glowing window band
            const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, h * 0.65, d + 0.4), windowMat);
            band.position.set(bx, baseY + h * 0.55, bz);
            scene.add(band);

            addBoxCollider(bx, bz, w + 1.5, d + 1.5);
            buildingPositions.push({ x: bx, z: bz, w, d });
          }
        }
      }
    }
  }

  // Landmark City Hospital with Red Cross & Helipad at (-120, 30)
  const hx = -120;
  const hz = 30;
  const hy = getTerrainHeight(hx, hz);
  const hospMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
  const hosp = new THREE.Mesh(new THREE.BoxGeometry(64, 34, 48), hospMat);
  hosp.position.set(hx, hy + 17, hz);
  hosp.castShadow = true;
  hosp.receiveShadow = true;
  scene.add(hosp);
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(4, 14, 1), redMat);
  crossV.position.set(hx, hy + 24, hz + 24.4);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(14, 4, 1), redMat);
  crossH.position.set(hx, hy + 24, hz + 24.4);
  scene.add(crossV, crossH);
  addBoxCollider(hx, hz, 66, 50);
  buildingPositions.push({ x: hx, z: hz, w: 64, d: 48 });
}

function buildAirport(scene, buildingPositions, nightWindowMats) {
  const tarmacMat = new THREE.MeshStandardMaterial({ color: 0x262d37, roughness: 0.86 });
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.88 });
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.12,
    roughness: 0.2,
    metalness: 0.6,
  });
  nightWindowMats.push(glassMat);

  const y = 3.12;
  const rLen = RUNWAY.xMax - RUNWAY.xMin;
  const rCx = (RUNWAY.xMin + RUNWAY.xMax) / 2;

  // Main 1180m Runway
  const runway = new THREE.Mesh(new THREE.PlaneGeometry(rLen, RUNWAY.halfW * 2), tarmacMat);
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(rCx, y, RUNWAY.zCenter);
  runway.receiveShadow = true;
  scene.add(runway);

  // Centerline dashes
  for (let rx = RUNWAY.xMin + 55; rx < RUNWAY.xMax - 55; rx += 42) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(20, 1.4), whiteMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(rx, y + 0.04, RUNWAY.zCenter);
    scene.add(dash);
  }
  // Threshold piano keys
  for (const endX of [RUNWAY.xMin + 24, RUNWAY.xMax - 24]) {
    for (let k = -4; k <= 4; k++) {
      if (k === 0) continue;
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(22, 2.2), whiteMat);
      bar.rotation.x = -Math.PI / 2;
      bar.position.set(endX, y + 0.05, RUNWAY.zCenter + k * 4.5);
      scene.add(bar);
    }
  }

  // Apron & Parallel Taxiway
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(1140, 220), apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(830, y - 0.02, -940);
  apron.receiveShadow = true;
  scene.add(apron);

  // Terminal Building
  const tx = 660;
  const tz = -1010;
  const term = new THREE.Mesh(new THREE.BoxGeometry(140, 22, 46), wallMat);
  term.position.set(tx, y + 11, tz);
  term.castShadow = true;
  const termGlass = new THREE.Mesh(new THREE.BoxGeometry(132, 12, 47), glassMat);
  termGlass.position.set(tx, y + 12, tz);
  scene.add(term, termGlass);
  addBoxCollider(tx, tz, 142, 48);
  buildingPositions.push({ x: tx, z: tz, w: 140, d: 46 });

  // Tall Air Traffic Control Tower + Rotating Radar Dish
  const ctlX = 560;
  const ctlZ = -1015;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 8.5, 48, 12), wallMat);
  shaft.position.set(ctlX, y + 24, ctlZ);
  shaft.castShadow = true;
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(12.5, 9.5, 10, 12), glassMat);
  cab.position.set(ctlX, y + 51, ctlZ);
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 13.5, 2.2, 12), wallMat);
  roof.position.set(ctlX, y + 57, ctlZ);
  const radarDish = new THREE.Group();
  const dishBar = new THREE.Mesh(new THREE.BoxGeometry(10, 2.4, 1.4), wallMat);
  radarDish.add(dishBar);
  radarDish.position.set(ctlX, y + 61, ctlZ);
  scene.add(shaft, cab, roof, radarDish);
  addCircleCollider(ctlX, ctlZ, 10);

  // 3 Hangars
  const hangarMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.72 });
  for (const hx of [840, 960, 1080]) {
    const hz = -1025;
    const hBox = new THREE.Mesh(new THREE.BoxGeometry(62, 20, 48), hangarMat);
    hBox.position.set(hx, y + 10, hz);
    hBox.castShadow = true;
    scene.add(hBox);
    addBoxCollider(hx, hz, 64, 50);
    buildingPositions.push({ x: hx, z: hz, w: 62, d: 48 });
  }

  return { radarDish };
}

function buildRadioTower(scene) {
  const x = RADIO_TOWER_LOC.x;
  const z = RADIO_TOWER_LOC.z;
  const baseY = getTerrainHeight(x, z);
  const grp = new THREE.Group();

  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5, metalness: 0.35 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5, metalness: 0.25 });

  // Segmented red-and-white tall broadcast tower (~118m!)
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

function buildLighthouse(scene) {
  const x = LIGHTHOUSE_LOC.x;
  const z = LIGHTHOUSE_LOC.z;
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

  // 5 red/white alternating striped tiers
  for (let i = 0; i < 5; i++) {
    const tier = new THREE.Mesh(
      new THREE.CylinderGeometry(7.2 - i * 0.65, 7.8 - i * 0.65, 9, 14),
      i % 2 === 0 ? whiteMat : redMat
    );
    tier.position.y = i * 9 + 4.5;
    tier.castShadow = true;
    grp.add(tier);
  }
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 6.5, 12), lampMat);
  lantern.position.y = 48.2;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(5.2, 6, 12), darkMat);
  cap.position.y = 54.5;
  grp.add(lantern, cap);

  // Rotating volumetric light beam
  const lighthouseBeam = new THREE.Group();
  const beamGeo = new THREE.ConeGeometry(18, 160, 14, 1, true);
  beamGeo.rotateZ(Math.PI / 2);
  beamGeo.translate(80, 0, 0);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  lighthouseBeam.add(new THREE.Mesh(beamGeo, beamMat));
  lighthouseBeam.position.y = 48.2;
  grp.add(lighthouseBeam);

  // Keeper's red-roof cottage next to lighthouse
  const cottage = new THREE.Mesh(new THREE.BoxGeometry(16, 8, 12), whiteMat);
  cottage.position.set(-14, 4, 4);
  const cRoof = new THREE.Mesh(new THREE.ConeGeometry(11.5, 5.5, 4), redMat);
  cRoof.position.set(-14, 10.7, 4);
  cRoof.rotation.y = Math.PI / 4;
  grp.add(cottage, cRoof);

  grp.position.set(x, baseY, z);
  scene.add(grp);
  addCircleCollider(x, z, 11);

  return { lighthouseBeam };
}

function buildWetlandAndTrees(scene, rng) {
  // Wooden Watchtowers on SW Bay Islets
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4a21, roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x5c3416, roughness: 0.9 });
  for (const isl of [SW_ISLETS[0], SW_ISLETS[3]]) {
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

  // Instanced Pine Trees across Main Island & Small Island (high FPS even at 4800x4800!)
  const maxTrees = 520;
  const trunkGeo = new THREE.CylinderGeometry(0.7, 1.1, 7.5, 6);
  const foliageGeo = new THREE.ConeGeometry(5.5, 16, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.92 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x265c2b, roughness: 0.88 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, maxTrees);
  const foliage = new THREE.InstancedMesh(foliageGeo, foliageMat, maxTrees);
  const dummy = new THREE.Object3D();
  let placed = 0;

  for (let attempt = 0; attempt < 2600 && placed < maxTrees; attempt++) {
    const x = (rng() - 0.5) * (WORLD_SIZE - 400);
    const z = (rng() - 0.5) * (WORLD_SIZE - 400);
    const { margin } = getIslandMask(x, z);
    if (margin < 65) continue;
    if (getLakeDepthFactor(x, z) > 0.05) continue;
    if (isOnPortQuay(x, z) || isOnAirportTarmac(x, z)) continue;
    if (isOnHighway(x, z) || isOnConnectorRoad(x, z) || isOnCityStreet(x, z) || isOnVillageRoad(x, z)) continue;
    // Keep city grid clear
    if (x >= -1300 && x <= 40 && z >= -700 && z <= 140) continue;
    const y = getTerrainHeight(x, z);
    if (y < 1.0 || y > 72) continue;

    const sc = 0.85 + rng() * 0.85;
    dummy.position.set(x, y + 3.6 * sc, z);
    dummy.scale.set(sc, sc, sc);
    dummy.rotation.y = rng() * Math.PI * 2;
    dummy.updateMatrix();
    trunks.setMatrixAt(placed, dummy.matrix);

    dummy.position.set(x, y + 12.5 * sc, z);
    dummy.updateMatrix();
    foliage.setMatrixAt(placed, dummy.matrix);

    if (placed % 4 === 0) addCircleCollider(x, z, 1.5 * sc);
    placed++;
  }
  trunks.count = placed;
  foliage.count = placed;
  trunks.instanceMatrix.needsUpdate = true;
  foliage.instanceMatrix.needsUpdate = true;
  scene.add(trunks, foliage);
}

function buildSmallIsland(scene, rng, buildingPositions, nightWindowMats) {
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
  const roofColors = [0xb91c1c, 0xc2410c, 0x334155, 0x0f766e];
  const poolMat = new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.2, metalness: 0.15 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.9 });
  const boatMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfde047,
    emissiveIntensity: 0.05,
  });
  nightWindowMats.push(winMat);

  // Coastal villas lining both sides of the Small Island Avenue
  const dx = SMALL_ISLAND.roadEnd.x - SMALL_ISLAND.roadStart.x;
  const dz = SMALL_ISLAND.roadEnd.z - SMALL_ISLAND.roadStart.z;
  const ang = Math.atan2(dx, dz);
  const pX = Math.cos(ang);
  const pZ = -Math.sin(ang);

  for (let i = 0; i < 6; i++) {
    const t = 0.14 + (i / 5) * 0.72;
    if (Math.abs(t - 0.5) < 0.09) continue; // Leave crossroad open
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
      addBoxCollider(hx, hz, 28, 22);
      buildingPositions.push({ x: hx, z: hz, w: 26, d: 20 });
    }
  }

  // 5 Wooden Boat Piers / Docks around Small Island with moored boats
  const dockSpots = [
    { x: 960, z: 1180, yaw: Math.PI * 0.85 },
    { x: 1180, z: 1120, yaw: Math.PI * 0.65 },
    { x: 1390, z: 960, yaw: Math.PI * 0.45 },
    { x: 1320, z: 660, yaw: -Math.PI * 0.25 },
    { x: 860, z: 960, yaw: -Math.PI * 0.72 },
  ];
  for (const d of dockSpots) {
    const dock = new THREE.Group();
    const plank = new THREE.Mesh(new THREE.BoxGeometry(8, 0.8, 42), woodMat);
    plank.position.set(0, 2.2, 20);
    const boat = new THREE.Mesh(new THREE.BoxGeometry(6.5, 2.6, 16), boatMat);
    boat.position.set(8.5, 0.9, 28);
    dock.add(plank, boat);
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
  for (let i = 0; i < 30; i++) {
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
