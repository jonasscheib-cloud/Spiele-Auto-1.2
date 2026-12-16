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

// Realistic procedural speckled granite / coastal cliff stone texture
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
  // Subtle natural rock strata / veins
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

// Organic, sculpted high-detail rock geometry (no boxy or artificial sharp low-poly blocks)
function createNaturalRockGeometry(seed = 1) {
  const geo = new THREE.IcosahedronGeometry(1, 3);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const f1 = Math.sin(vx * 2.6 + seed * 1.4) * Math.cos(vy * 2.3 - seed) * Math.sin(vz * 2.9 + seed * 0.7);
    const f2 = Math.cos(vx * 5.4 - vz * 4.7 + seed * 2.1) * 0.12;
    const f3 = Math.sin((vx + vy - vz) * 8.1 + seed) * 0.045;
    const ridge = Math.abs(Math.sin((vx * 1.6 + vz * 1.8) + seed)) * 0.14;
    const scale = 0.85 + f1 * 0.22 + f2 + f3 + ridge;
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

export function buildWorld(scene) {
  boxColliders.length = 0;
  circleColliders.length = 0;

  const rng = createRng(2026);
  const buildingPositions = [];
  const nightWindowMats = [];
  const asphaltTex = createAsphaltTexture();
  const rockTex = createRockTexture();

  // 1. Terrain, Ocean, Turquoise Shallow Water & Animated Coastal Surf Foam
  buildTerrain(scene);
  const { waterMesh, surfRings } = buildWaterAndSurf(scene);

  // 2. Roads, Coastal Guardrails, Ocean Bridge, Wooden Wetland Bridges, Mountain Serpentines & Overlook
  buildRoadsAndBridges(scene, asphaltTex);
  buildMountainSummitStation(scene);

  // 3. Natural Organic Sculpted Rocks & Coastal Cliffs
  buildCoastalRocksAndCliffs(scene, rng, rockTex);

  // 4. Zone B: West Industrial & Container Harbor (4 Cranes, Warehouses, Admin, Cargo Ships & Yacht Marina)
  buildHarbor(scene, rng, buildingPositions);

  // 5. Zone C: Main City, Residential District & Hospital with Helipad
  buildCityAndResidential(scene, rng, buildingPositions, nightWindowMats);

  // 6. Zone E: NE Airport (Runway, Taxiways, Terminal, Tower, Hangars, Parked Planes & Parking Lot)
  const { radarDish } = buildAirport(scene, buildingPositions, nightWindowMats);

  // 7. Zone E: North Radio / Sendeturm with Utility Buildings
  const { radioBeacon } = buildRadioTower(scene);

  // 8. Zone E: East Lighthouse (Leuchtturm) with Keeper's Cottage
  const { lighthouseBeam } = buildLighthouse(scene);

  // 9. Zone D: SW Swamp/Wetland (Green-Brown Ponds, Reeds, Willows, Watchtowers, Off-Road Arches & Tire Stacks)
  buildWetlandAndTrees(scene, rng);

  // 10. Zone F: SE Small Resort Island (Cul-de-sac, Villas, Pools, Tennis Court, Palms & 8 Boat Docks)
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
        radioBeacon.material.emissiveIntensity = Math.sin(nowSec * 3.8) > 0 ? 1.8 : 0.25;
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
  const segs = 236;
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
        c.set('#385234'); // Greenish-brown swamp basin floor
      } else if (margin > -85) {
        c.set('#22b8cf'); // Bright turquoise shallow coastal shelf!
      } else {
        c.set('#0f4c75'); // Deep ocean floor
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
      c.set(islandId === 'islet' ? '#7b8288' : '#e6cf99'); // Golden beach sand
    } else if (h > 40) {
      // Natural alpine granite & rocky crags
      const t = Math.min(1, (h - 40) / 115);
      c.setRGB(0.45 + t * 0.22, 0.47 + t * 0.2, 0.46 + t * 0.21);
    } else if (h > 14 && Math.hypot(x - MOUNTAIN_PEAK.x, z - MOUNTAIN_PEAK.z) < MOUNTAIN_PEAK.radius) {
      c.set('#58744d');
    } else if (mud > 0.12) {
      c.set('#63472b');
    } else if (x >= -1300 && x <= 40 && z >= -700 && z <= 140) {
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
  const lakeDrop = lakeF > 0 ? -lakeF * 5.8 : 0;
  if (isOnAirportTarmac(x, z) && margin > 40) return 3.0;
  const h = getTerrainHeight(x, z);
  if (getMainBridgeInfo(x, z).onBridge) return baseH + lakeDrop;
  return h;
}

function buildWaterAndSurf(scene) {
  const oceanTex = createOceanTexture();
  const geo = new THREE.PlaneGeometry(WORLD_SIZE * 2.3, WORLD_SIZE * 2.3);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    map: oceanTex,
    color: 0x1b7eb8,
    roughness: 0.2,
    metalness: 0.16,
    transparent: true,
    opacity: 0.84, // Lets bright turquoise shallow seabed shine through along coastlines!
  });
  const waterMesh = new THREE.Mesh(geo, mat);
  waterMesh.position.y = WATER_LEVEL;
  waterMesh.receiveShadow = true;
  scene.add(waterMesh);

  // Distinct greenish-brown swampy pond water surfaces in SW Wetland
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

  // Animated white surf / foam rings around cliffs, lighthouse headland, islets & Small Island
  const surfRings = [];
  const foamSpots = [
    [LIGHTHOUSE_LOC.x + 60, LIGHTHOUSE_LOC.z, 255],
    [RADIO_TOWER_LOC.x, RADIO_TOWER_LOC.z - 20, 275],
    [SMALL_ISLAND.cx, SMALL_ISLAND.cz, 360],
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

  // Main Coastal Boulevard (z = 120) + Coastal Guardrails along southern rim
  addRoadStrip(scene, -1300, 120, 240, 120, HIGHWAY_HALF_W * 2, roadMat, 0.16, true);
  for (let gx = -1240; gx <= 180; gx += 44) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(40, 0.85, 0.45), railMat);
    rail.position.set(gx, 3.05, 137.5);
    scene.add(rail);
  }

  // Main North-South Connector (x = 0) & Bridge Approach
  addRoadStrip(scene, 0, -1500, 0, 140, CONNECTOR_HALF_W * 2, roadMat, 0.15, true);
  addRoadStrip(scene, 0, 120, MAIN_BRIDGE.x1, MAIN_BRIDGE.z1, 22, roadMat, 0.16, true);

  // Port-to-City & Port-to-Mountain Road
  addRoadStrip(scene, -1380, -380, -1120, -380, 20, roadMat, 0.14, true);
  addRoadStrip(scene, -1360, -640, -560, -640, 20, roadMat, 0.14, true);

  // City Grid Streets
  for (const sx of CITY_STREETS_X) {
    addRoadStrip(scene, sx, -660, sx, 120, CITY_STREET_HALF_W * 2, roadMat, 0.13, true);
  }
  for (const sz of CITY_STREETS_Z) {
    addRoadStrip(scene, -1280, sz, 0, sz, CITY_STREET_HALF_W * 2, roadMat, 0.13, true);
  }

  // Airport Access, Ring Road behind Airport to Radio Tower & Lighthouse Road
  addRoadStrip(scene, 0, -520, 560, -520, 22, roadMat, 0.15, true);
  addRoadStrip(scene, 560, -520, 560, -900, 22, roadMat, 0.15, true);
  addRoadStrip(scene, 560, -1080, 540, -1650, 16, roadMat, 0.18, true);
  addRoadStrip(scene, 1400, -740, 1700, -700, 16, roadMat, 0.18, true);

  // Small Island Main Avenue, Cross-Street & Cul-de-sac Turnaround (Wendekreis)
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
  const cul = new THREE.Mesh(new THREE.CircleGeometry(24, 24), roadMat);
  cul.rotation.x = -Math.PI / 2;
  cul.position.set(SMALL_ISLAND.roadStart.x, 2.78, SMALL_ISLAND.roadStart.z);
  cul.receiveShadow = true;
  scene.add(cul);

  // Connecting Ocean Bridge (MAIN_BRIDGE)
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

  // 7 Drivable Wooden Pile Bridges across SW Wetland & Coastal Bay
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

// Zone A: Scenic Summit Overlook Platform & Small Alpine Station at top of Mountain
function buildMountainSummitStation(scene) {
  const sx = -740;
  const sz = -1240;
  const sy = getTerrainHeight(sx, sz);
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.88 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.7 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });

  const grp = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.BoxGeometry(30, 1.4, 24), woodMat);
  deck.position.y = 0.7;
  deck.receiveShadow = true;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(12, 7.5, 9), woodMat);
  cabin.position.set(-6, 5, -4);
  cabin.castShadow = true;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(9.5, 4.5, 4), roofMat);
  roof.position.set(-6, 11, -4);
  roof.rotation.y = Math.PI / 4;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 16, 6), railMat);
  mast.position.set(8, 9, -6);
  grp.add(deck, cabin, roof, mast);
  grp.position.set(sx, sy - 0.5, sz);
  scene.add(grp);
  addBoxCollider(sx - 6, sz - 4, 13, 10);
}

function buildCoastalRocksAndCliffs(scene, rng, rockTex) {
  const rockGeos = [
    createNaturalRockGeometry(1),
    createNaturalRockGeometry(2.7),
    createNaturalRockGeometry(5.3),
    createNaturalRockGeometry(8.9),
  ];
  const rockMats = [
    new THREE.MeshStandardMaterial({ map: rockTex, color: 0x868d96, roughness: 0.92 }),
    new THREE.MeshStandardMaterial({ map: rockTex, color: 0x9aa1a8, roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ map: rockTex, color: 0x6f767f, roughness: 0.95 }),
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
      mesh.position.set(rx, ry + r * 0.2, rz);
      mesh.scale.set(r * (0.95 + rng() * 0.5), r * (0.65 + rng() * 0.48), r * (0.95 + rng() * 0.5));
      mesh.rotation.set(rng() * 0.35, rng() * Math.PI * 2, rng() * 0.35);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
      if (addCol && r > 7) {
        addCircleCollider(rx, rz, r * 0.72);
      }
    }
  };

  // Dramatic cliffs around Lighthouse Headland
  placeRockCluster(LIGHTHOUSE_LOC.x + 110, LIGHTHOUSE_LOC.z - 40, 16, 14, 36, 175, true);
  placeRockCluster(LIGHTHOUSE_LOC.x - 40, LIGHTHOUSE_LOC.z + 110, 14, 12, 30, 155, true);

  // Secondary rocky alpine spurs & boulders on Mountain slopes
  for (let i = 0; i < 48; i++) {
    const a = rng() * Math.PI * 2;
    const d = 130 + rng() * 350;
    const rx = MOUNTAIN_PEAK.x + Math.cos(a) * d;
    const rz = MOUNTAIN_PEAK.z + Math.sin(a) * d;
    if (isOnVillageRoad(rx, rz)) continue;
    const r = 11 + rng() * 26;
    const mesh = new THREE.Mesh(rockGeos[i % rockGeos.length], rockMats[i % rockMats.length]);
    mesh.position.set(rx, getTerrainHeight(rx, rz) + r * 0.14, rz);
    mesh.scale.set(r * 1.25, r * 0.9, r * 1.15);
    mesh.rotation.set(rng() * 0.4, rng() * Math.PI * 2, rng() * 0.4);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    if (r > 15) addCircleCollider(rx, rz, r * 0.68);
  }

  // Rocky outcrops on SW Bay Islets, Coastal Cliffs & Small Island Coves
  for (const isl of SW_ISLETS) {
    placeRockCluster(isl.x, isl.z, 9, 9, 22, isl.r * 0.95, false);
  }
  placeRockCluster(340, 80, 10, 10, 24, 140, false);
  placeRockCluster(SMALL_ISLAND.cx - 320, SMALL_ISLAND.cz + 180, 9, 8, 19, 95, false);
  placeRockCluster(SMALL_ISLAND.cx + 310, SMALL_ISLAND.cz - 190, 9, 8, 19, 95, false);
}

function buildHarbor(scene, rng, buildingPositions) {
  const quayMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 });
  const craneMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45, metalness: 0.4 });
  const craneWhite = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 });
  const warehouseMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.75 });
  const containerColors = [0xdc2626, 0x2563eb, 0x16a34a, 0xea580c, 0x64748b, 0x0284c7];
  const containerMats = containerColors.map((col) => new THREE.MeshStandardMaterial({ color: col, roughness: 0.65 }));

  const quay = new THREE.Mesh(
    new THREE.BoxGeometry(PORT_AREA.xMax - PORT_AREA.xMin, 6, PORT_AREA.zMax - PORT_AREA.zMin),
    quayMat
  );
  quay.position.set((PORT_AREA.xMin + PORT_AREA.xMax) / 2, -0.55, (PORT_AREA.zMin + PORT_AREA.zMax) / 2);
  quay.receiveShadow = true;
  scene.add(quay);

  // 4 Harbor Gantry Cranes (Containerbrücken)
  for (const cz of [-740, -520, -280, -80]) {
    const cx = PORT_AREA.xMin + 36;
    const crane = new THREE.Group();
    const legGeo = new THREE.BoxGeometry(3.2, 44, 3.2);
    for (const [lx, lz] of [[-12, -12], [12, -12], [-12, 12], [12, 12]]) {
      const leg = new THREE.Mesh(legGeo, craneMat);
      leg.position.set(lx, 22, lz);
      leg.castShadow = true;
      crane.add(leg);
    }
    const boom = new THREE.Mesh(new THREE.BoxGeometry(90, 4.5, 6), craneWhite);
    boom.position.set(-14, 44, 0);
    boom.castShadow = true;
    crane.add(boom);
    crane.position.set(cx, 2.4, cz);
    scene.add(crane);
    addBoxCollider(cx, cz, 26, 26);
  }

  // Harbor Warehouses & Administration Building
  for (const [wx, wz, ww, wd, wh] of [
    [-1410, -760, 80, 46, 16],
    [-1410, -540, 80, 46, 16],
    [-1400, -40, 64, 38, 22],
  ]) {
    const whMesh = new THREE.Mesh(new THREE.BoxGeometry(ww, wh, wd), warehouseMat);
    whMesh.position.set(wx, 2.4 + wh / 2, wz);
    whMesh.castShadow = true;
    whMesh.receiveShadow = true;
    scene.add(whMesh);
    addBoxCollider(wx, wz, ww + 2, wd + 2);
    buildingPositions.push({ x: wx, z: wz, w: ww, d: wd });
  }

  // Dense Stacked Shipping Containers
  const cGeo = new THREE.BoxGeometry(12, 6, 26);
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 4; col++) {
      const bx = -1690 + col * 52;
      const bz = -780 + row * 150;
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

  // 2 Large Moored Cargo Container Ships + Smaller Harbor Boats in South Basin
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
  const redHull = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.75 });
  for (const sz of [-600, -210]) {
    const ship = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(38, 12, 160), hullMat);
    hull.position.y = 4;
    hull.castShadow = true;
    const keel = new THREE.Mesh(new THREE.BoxGeometry(36, 4, 154), redHull);
    keel.position.y = -2;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(30, 22, 22), craneWhite);
    bridge.position.set(0, 18, 54);
    ship.add(hull, keel, bridge);
    for (let k = 0; k < 4; k++) {
      const cargo = new THREE.Mesh(
        new THREE.BoxGeometry(26, 10, 24),
        containerMats[(k + (sz < -300 ? 0 : 2)) % containerMats.length]
      );
      cargo.position.set(0, 14.5, -44 + k * 27);
      ship.add(cargo);
    }
    ship.position.set(PORT_AREA.xMin - 34, WATER_LEVEL + 1.5, sz);
    scene.add(ship);
  }

  // Smaller Harbor Boats & Yachts in South Marina Basin
  for (let b = 0; b < 5; b++) {
    const boat = new THREE.Mesh(new THREE.BoxGeometry(6, 2.8, 16), craneWhite);
    boat.position.set(PORT_AREA.xMin + 60 + b * 48, WATER_LEVEL + 1.2, PORT_AREA.zMax + 34);
    scene.add(boat);
  }
}

function buildCityAndResidential(scene, rng, buildingPositions, nightWindowMats) {
  const towerColors = [0xdbe3ec, 0xcbd5e1, 0x94a3b8, 0xb8c4d0, 0x7e8a9a];
  const resWallColors = [0xf8fafc, 0xfef3c7, 0xe2e8f0, 0xfde68a];
  const roofColors = [0xb91c1c, 0x2563eb, 0x64748b, 0xc2410c];
  const treeMat = new THREE.MeshStandardMaterial({ color: 0x2f6d31, roughness: 0.88 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 });
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfde047,
    emissiveIntensity: 0.05,
    roughness: 0.25,
  });
  nightWindowMats.push(windowMat);

  const reserved = [
    [-280, -480, 75], // Police
    [-560, -240, 80], // Dealer
    [-1180, -240, 75], // City Garage
    [-420, 148, 70], // City Gas
    [-140, -260, 70], // City Villa
    [-120, 30, 88], // Hospital + Helipad
  ];

  for (let ix = 0; ix < CITY_STREETS_X.length - 1; ix++) {
    for (let iz = 0; iz < CITY_STREETS_Z.length - 1; iz++) {
      const xMin = CITY_STREETS_X[ix] + 24;
      const xMax = CITY_STREETS_X[ix + 1] - 24;
      const zMin = CITY_STREETS_Z[iz] + 24;
      const zMax = CITY_STREETS_Z[iz + 1] - 24;
      const isResidential = ix >= 2;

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

            // Garden tree beside residential house
            const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 4.5, 6), trunkMat);
            tr.position.set(bx + w * 0.65, baseY + 2.2, bz + d * 0.45);
            const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(3.8, 1), treeMat);
            crown.position.set(bx + w * 0.65, baseY + 6.2, bz + d * 0.45);
            scene.add(tr, crown);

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

  // Landmark White Hospital with Red Cross & Helipad ('H') at (-120, 30)
  const hx = -120;
  const hz = 30;
  const hy = getTerrainHeight(hx, hz);
  const hospMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
  const padMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
  const hosp = new THREE.Mesh(new THREE.BoxGeometry(64, 34, 48), hospMat);
  hosp.position.set(hx, hy + 17, hz);
  hosp.castShadow = true;
  hosp.receiveShadow = true;
  scene.add(hosp);
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(4, 14, 1), redMat);
  crossV.position.set(hx, hy + 24, hz + 24.4);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(14, 4, 1), redMat);
  crossH.position.set(hx, hy + 24, hz + 24.4);
  // Helipad circle right beside Hospital
  const helipad = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 0.4, 24), padMat);
  helipad.position.set(hx + 52, hy + 0.25, hz + 4);
  const heliRing = new THREE.Mesh(new THREE.RingGeometry(12, 14.5, 24), redMat);
  heliRing.rotation.x = -Math.PI / 2;
  heliRing.position.set(hx + 52, hy + 0.5, hz + 4);
  scene.add(crossV, crossH, helipad, heliRing);
  addBoxCollider(hx, hz, 66, 50);
  buildingPositions.push({ x: hx, z: hz, w: 64, d: 48 });
}

function buildAirport(scene, buildingPositions, nightWindowMats) {
  const tarmacMat = new THREE.MeshStandardMaterial({ color: 0x262d37, roughness: 0.86 });
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.88 });
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
  const wingMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.45, metalness: 0.3 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45 });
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

  const runway = new THREE.Mesh(new THREE.PlaneGeometry(rLen, RUNWAY.halfW * 2), tarmacMat);
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(rCx, y, RUNWAY.zCenter);
  runway.receiveShadow = true;
  scene.add(runway);

  for (let rx = RUNWAY.xMin + 55; rx < RUNWAY.xMax - 55; rx += 42) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(20, 1.4), whiteMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(rx, y + 0.04, RUNWAY.zCenter);
    scene.add(dash);
  }
  for (const endX of [RUNWAY.xMin + 24, RUNWAY.xMax - 24]) {
    for (let k = -4; k <= 4; k++) {
      if (k === 0) continue;
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(22, 2.2), whiteMat);
      bar.rotation.x = -Math.PI / 2;
      bar.position.set(endX, y + 0.05, RUNWAY.zCenter + k * 4.5);
      scene.add(bar);
    }
  }

  const apron = new THREE.Mesh(new THREE.PlaneGeometry(1140, 220), apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(830, y - 0.02, -940);
  apron.receiveShadow = true;
  scene.add(apron);

  // Terminal Building & Marked Parking Lot in front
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

  // Parked Passenger Airliners & Small Propeller Planes on Apron
  const buildParkedPlane = (px, pz, yaw, scale = 1) => {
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
    p.rotation.y = yaw;
    scene.add(p);
    addCircleCollider(px, pz, 11 * scale);
  };
  buildParkedPlane(630, -885, Math.PI * 0.15, 1.15);
  buildParkedPlane(725, -885, Math.PI * 0.08, 1.15);
  buildParkedPlane(930, -895, -Math.PI * 0.2, 0.65);

  // ATC Control Tower + Rotating Radar Dish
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
  radarDish.add(new THREE.Mesh(new THREE.BoxGeometry(10, 2.4, 1.4), wallMat));
  radarDish.position.set(ctlX, y + 61, ctlZ);
  scene.add(shaft, cab, roof, radarDish);
  addCircleCollider(ctlX, ctlZ, 10);

  // 4 Large Grey Hangars
  const hangarMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.72 });
  for (const hx of [840, 960, 1080, 1200]) {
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

  // Technical utility buildings next to radio tower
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

  const lighthouseBeam = new THREE.Group();
  const beamGeo = new THREE.ConeGeometry(18, 175, 14, 1, true);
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
  lighthouseBeam.position.y = 48.2;
  grp.add(lighthouseBeam);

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
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c4a21, roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x5c3416, roughness: 0.9 });
  const yellowBanner = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.92 });

  // 2 Wooden Lookout Watchtowers on SW Bay Islets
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

  // Off-Road Start/Finish Wooden Gantry Arches & Tire Stacks in SW Wetland
  for (const [ax, az, ayaw] of [
    [-440, 420, 0],
    [-1140, 520, 0.3],
    [-1440, 980, -0.4],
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

    // Tire stacks flanking the off-road arch
    for (const side of [-12.5, 12.5]) {
      for (let st = 0; st < 3; st++) {
        const tire = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.45, 7, 12), tireMat);
        tire.rotation.x = Math.PI / 2;
        tire.position.set(ax + side * Math.cos(ayaw), ay + 0.5 + st * 0.9, az - side * Math.sin(ayaw));
        scene.add(tire);
      }
    }
  }

  // Instanced Pine & Wetland Trees across Main Island & Small Island
  const maxTrees = 560;
  const trunkGeo = new THREE.CylinderGeometry(0.7, 1.1, 7.5, 6);
  const foliageGeo = new THREE.ConeGeometry(5.5, 16, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.92 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x265c2b, roughness: 0.88 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, maxTrees);
  const foliage = new THREE.InstancedMesh(foliageGeo, foliageMat, maxTrees);
  const dummy = new THREE.Object3D();
  let placed = 0;

  for (let attempt = 0; attempt < 2800 && placed < maxTrees; attempt++) {
    const x = (rng() - 0.5) * (WORLD_SIZE - 400);
    const z = (rng() - 0.5) * (WORLD_SIZE - 400);
    const { margin } = getIslandMask(x, z);
    if (margin < 65) continue;
    if (getLakeDepthFactor(x, z) > 0.05) continue;
    if (isOnPortQuay(x, z) || isOnAirportTarmac(x, z)) continue;
    if (isOnHighway(x, z) || isOnConnectorRoad(x, z) || isOnCityStreet(x, z) || isOnVillageRoad(x, z)) continue;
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
      addBoxCollider(hx, hz, 28, 22);
      buildingPositions.push({ x: hx, z: hz, w: 26, d: 20 });
    }
  }

  // Resort Tennis Court with White Lines & Net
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

  // 8 Wooden Boat Piers / Docks around the Small Island with Yachts, Motorboats & Sailboats
  const dockSpots = [
    { x: 930, z: 1190, yaw: Math.PI * 0.85, sail: false },
    { x: 1080, z: 1150, yaw: Math.PI * 0.72, sail: true },
    { x: 1230, z: 1090, yaw: Math.PI * 0.62, sail: false },
    { x: 1390, z: 950, yaw: Math.PI * 0.45, sail: true },
    { x: 1450, z: 770, yaw: Math.PI * 0.2, sail: false },
    { x: 1320, z: 650, yaw: -Math.PI * 0.25, sail: true },
    { x: 1040, z: 760, yaw: -Math.PI * 0.45, sail: false },
    { x: 860, z: 960, yaw: -Math.PI * 0.72, sail: true },
  ];
  for (const d of dockSpots) {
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
