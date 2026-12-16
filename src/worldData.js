// 4800x4800 Dual-Island Open-World Archipelago (4x scale vs 1200x1200):
// Main Island (NW Mountain with serpentines, W Container Port, Center City & Residential,
// NE Airport + Runway + Tower, N Radio Tower Peninsula, E Lighthouse Headland,
// SW Wetland/Swamp with drivable wooden bridges & watchtowers)
// + Connecting Ocean Bridge + SE Small Resort Island with avenue, houses & boat docks.

export const WORLD_SIZE = 4800;
export const HALF_WORLD = WORLD_SIZE / 2; // 2400
export const ISLAND_RADIUS = 1780;
export const WATER_LEVEL = -1.6;

// Main Boulevard / Highway (East-West across the city & towards bridge/airport)
export const HIGHWAY_HALF_W = 16;
export const HIGHWAY_EXTENT = 1350;
// Main North-South Connector Road (Airport -> City -> Bridge -> South)
export const CONNECTOR_HALF_W = 11;
export const CONNECTOR_EXTENT = 1320;

// Airport Runway (NE quadrant, ~1180m long!)
export const RUNWAY = {
  xMin: 260,
  xMax: 1440,
  zCenter: -740,
  halfW: 26,
};

// Main Wetland / Swamp Lakes (SW quadrant)
export const LAKE = {
  x: -980,
  z: 740,
  rx: 230,
  rz: 175,
};

export const SWAMP_LAKES = [
  LAKE,
  { x: -1340, z: 620, rx: 145, rz: 115 },
  { x: -640, z: 980, rx: 165, rz: 120 },
];

// Village / Residential Center (East side of City)
export const VILLAGE_CENTER = { x: -260, z: -260 };
export const VILLAGE_ROAD_Z = 120;

// Mud pits in SW Wetland / Swamp
export const MUD_PITS = [
  { x: -1240, z: 860, rx: 140, rz: 105 },
  { x: -860, z: 1080, rx: 155, rz: 115 },
  { x: -1460, z: 1020, rx: 125, rz: 95 },
  { x: -560, z: 720, rx: 110, rz: 85 },
];

// City Grid Streets (West-Center)
export const CITY_STREETS_X = [-1120, -840, -560, -280, 0];
export const CITY_STREETS_Z = [-640, -380, -120, 120];
export const CITY_STREET_HALF_W = 10;

// Landmark Coordinates (exported for worldBuilder, minimap, and game systems)
export const MOUNTAIN_PEAK = { x: -720, z: -1240, radius: 540, height: 165 };
export const PORT_AREA = { xMin: -1820, xMax: -1310, zMin: -880, zMax: 120 };
export const RADIO_TOWER_LOC = { x: 540, z: -1720 };
export const LIGHTHOUSE_LOC = { x: 1780, z: -700 };

// Connecting Ocean Bridge (Main Island -> Small Resort Island)
export const MAIN_BRIDGE = {
  x1: 240,
  z1: 160,
  x2: 890,
  z2: 730,
  halfW: 13,
  baseY: 2.6,
  archH: 12.5,
};

// Small Resort Island (SE)
export const SMALL_ISLAND = {
  cx: 1140,
  cz: 940,
  rx: 430,
  rz: 225,
  angle: -0.68, // NE-SW elongation matching reference image
  roadStart: { x: 840, z: 1185 },
  roadEnd: { x: 1440, z: 695 },
  crossStart: { x: 890, z: 730 },
  crossEnd: { x: 1210, z: 1010 },
};

// Drivable Wooden Bridges in the SW Wetland & Coastal Bay
export const WOODEN_BRIDGES = [
  { x1: -440, z1: 420, x2: -320, z2: 760, halfW: 9, deckY: 2.8 },
  { x1: -320, z1: 860, x2: -600, z2: 1160, halfW: 9, deckY: 2.8 },
  { x1: -660, z1: 1210, x2: -1020, z2: 1420, halfW: 9, deckY: 2.8 },
  { x1: -1120, z1: 1430, x2: -1520, z2: 1380, halfW: 9, deckY: 2.8 },
  { x1: -1550, z1: 1320, x2: -1440, z2: 980, halfW: 9, deckY: 2.8 },
  { x1: -1140, z1: 520, x2: -860, z2: 880, halfW: 8.5, deckY: 2.5 },
  { x1: -860, z1: 1080, x2: -580, z2: 960, halfW: 8.5, deckY: 2.5 },
];

// Coastal Rocky Islets in the SW Bay (connected by wooden bridges)
export const SW_ISLETS = [
  { x: -300, z: 810, r: 95 },
  { x: -630, z: 1190, r: 105 },
  { x: -1070, z: 1430, r: 100 },
  { x: -1560, z: 1365, r: 110 },
];

// Winding Serpentine Mountain Road Polyline (drivable from city north edge up to summit overlook!)
export const MOUNTAIN_ROAD_PTS = [
  [-560, -640],
  [-420, -820],
  [-560, -960],
  [-860, -940],
  [-960, -1100],
  [-780, -1160],
  [-610, -1180],
  [-660, -1260],
  [-740, -1240],
];

// Helper: distance from point (x,z) to segment (x1,z1)-(x2,z2) with parameter t in [0,1]
export function distToSegment(x, z, x1, z1, x2, z2) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 0.0001) return { dist: Math.hypot(x - x1, z - z1), t: 0, px: x1, pz: z1 };
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / lenSq));
  const px = x1 + t * dx;
  const pz = z1 + t * dz;
  return { dist: Math.hypot(x - px, z - pz), t, px, pz };
}

function distToPolyline(x, z, pts) {
  let best = { dist: Infinity, t: 0, segIdx: 0, px: pts[0][0], pz: pts[0][1] };
  for (let i = 0; i < pts.length - 1; i++) {
    const res = distToSegment(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    if (res.dist < best.dist) {
      best = { ...res, segIdx: i };
    }
  }
  return best;
}

// Compute organic Main Island + Small Island + SW Islets land mask
// Returns { margin (>0 = land, <0 = ocean), islandId: 'main'|'small'|'islet'|'ocean' }
export function getIslandMask(x, z) {
  // 1. Main Island: union of smooth organic lobes matching the reference island silhouette
  // Center body (City + Airport + Wetland + Mountain)
  const mx = x + 160;
  const mz = z + 180;
  const ang = Math.atan2(mz, mx);
  // Carve out the SE bay between Main Island and Small Island!
  const bayCarve =
    x > 100 && z > -200
      ? Math.exp(-Math.pow((x - 620) / 520, 2) - Math.pow((z - 360) / 480, 2)) * 680
      : 0;
  const baseR =
    1580 +
    Math.sin(ang * 3 + 0.4) * 110 +
    Math.cos(ang * 5 - 0.7) * 65 +
    Math.sin(ang * 2 - 1.1) * 95 -
    bayCarve;
  let mainMargin = baseR - Math.hypot(mx, mz);

  // Add Port Quay peninsula (West)
  const portDistX = Math.max(PORT_AREA.xMin - x, x - PORT_AREA.xMax, 0);
  const portDistZ = Math.max(PORT_AREA.zMin - z, z - PORT_AREA.zMax, 0);
  const portMargin = 55 - Math.hypot(portDistX, portDistZ);
  mainMargin = Math.max(mainMargin, portMargin);

  // Add Radio Tower Peninsula (North)
  const radioMargin = 290 - Math.hypot((x - RADIO_TOWER_LOC.x) * 1.05, (z - RADIO_TOWER_LOC.z) * 0.95);
  mainMargin = Math.max(mainMargin, radioMargin);

  // Add Lighthouse Headland (East)
  const lhMargin = 270 - Math.hypot((x - LIGHTHOUSE_LOC.x) * 0.95, (z - LIGHTHOUSE_LOC.z) * 1.15);
  mainMargin = Math.max(mainMargin, lhMargin);

  // 2. Small Resort Island (SE, elongated NE-SW)
  const sdx = x - SMALL_ISLAND.cx;
  const sdz = z - SMALL_ISLAND.cz;
  const ca = Math.cos(-SMALL_ISLAND.angle);
  const sa = Math.sin(-SMALL_ISLAND.angle);
  const lx = sdx * ca - sdz * sa;
  const lz = sdx * sa + sdz * ca;
  const sAng = Math.atan2(lz, lx);
  const sNorm = Math.hypot(lx / SMALL_ISLAND.rx, lz / SMALL_ISLAND.rz);
  const sWave = 1 + Math.sin(sAng * 3) * 0.06 + Math.cos(sAng * 5) * 0.04;
  const smallMargin = (sWave - sNorm) * 280;

  // 3. SW Bay Rocky Islets
  let isletMargin = -999;
  for (const isl of SW_ISLETS) {
    const m = isl.r - Math.hypot(x - isl.x, z - isl.z);
    if (m > isletMargin) isletMargin = m;
  }

  let margin = mainMargin;
  let islandId = 'main';
  if (smallMargin > margin) {
    margin = smallMargin;
    islandId = 'small';
  }
  if (isletMargin > margin) {
    margin = isletMargin;
    islandId = 'islet';
  }
  if (margin <= 0) islandId = 'ocean';

  return { dist: Math.hypot(x, z), coastR: ISLAND_RADIUS, margin, islandId };
}

export function getLakeDepthFactor(x, z) {
  let maxF = 0;
  for (const lk of SWAMP_LAKES) {
    const dx = (x - lk.x) / lk.rx;
    const dz = (z - lk.z) / lk.rz;
    const d2 = dx * dx + dz * dz;
    if (d2 < 1.2) {
      const f = Math.max(0, Math.min(1, (1.15 - d2) / 0.5));
      if (f > maxF) maxF = f;
    }
  }
  return maxF;
}

export function getMainBridgeInfo(x, z) {
  const seg = distToSegment(x, z, MAIN_BRIDGE.x1, MAIN_BRIDGE.z1, MAIN_BRIDGE.x2, MAIN_BRIDGE.z2);
  if (seg.dist <= MAIN_BRIDGE.halfW) {
    const deckY = MAIN_BRIDGE.baseY + Math.sin(seg.t * Math.PI) * MAIN_BRIDGE.archH;
    return { onBridge: true, deckY, t: seg.t, dist: seg.dist };
  }
  return { onBridge: false, deckY: 0, t: seg.t, dist: seg.dist };
}

export function getWoodenBridgeInfo(x, z) {
  for (const b of WOODEN_BRIDGES) {
    const seg = distToSegment(x, z, b.x1, b.z1, b.x2, b.z2);
    if (seg.dist <= b.halfW) {
      return { onBridge: true, deckY: b.deckY, dist: seg.dist };
    }
  }
  return { onBridge: false, deckY: 0, dist: Infinity };
}

export function isOnHighway(x, z) {
  // Main coastal boulevard running along z = 120 from port (-1300) to bridge approach (260)
  if (Math.abs(z - 120) <= HIGHWAY_HALF_W && x >= -1300 && x <= 260) return true;
  // Main Bridge
  if (getMainBridgeInfo(x, z).onBridge) return true;
  return false;
}

export function isOnConnectorRoad(x, z) {
  // North-South Connector at x = 0 (from Radio Tower road z = -1520 to bridge approach z = 160)
  if (Math.abs(x) <= CONNECTOR_HALF_W && z >= -1520 && z <= 160) return true;
  // Bridge approach connector from (0, 120) -> (240, 160)
  if (distToSegment(x, z, 0, 120, 240, 160).dist <= 13) return true;
  // Airport access road from (0, -520) -> (540, -520) -> (540, -900)
  if (distToSegment(x, z, 0, -520, 560, -520).dist <= 12) return true;
  if (distToSegment(x, z, 560, -520, 560, -920).dist <= 12) return true;
  // Radio tower service road from (560, -1100) -> (540, -1660)
  if (distToSegment(x, z, 560, -1080, 540, -1660).dist <= 10) return true;
  // Lighthouse coastal road from (1420, -740) -> (1720, -700)
  if (distToSegment(x, z, 1400, -740, 1710, -700).dist <= 10) return true;
  // Small Island main avenue & cross street
  if (distToSegment(x, z, SMALL_ISLAND.roadStart.x, SMALL_ISLAND.roadStart.z, SMALL_ISLAND.roadEnd.x, SMALL_ISLAND.roadEnd.z).dist <= 12) {
    return true;
  }
  if (distToSegment(x, z, SMALL_ISLAND.crossStart.x, SMALL_ISLAND.crossStart.z, SMALL_ISLAND.crossEnd.x, SMALL_ISLAND.crossEnd.z).dist <= 12) {
    return true;
  }
  return false;
}

export function isOnVillageRoad(x, z) {
  return distToPolyline(x, z, MOUNTAIN_ROAD_PTS).dist <= 11;
}

export function isOnCityStreet(x, z) {
  if (x > 20 || x < -1300 || z > 150 || z < -700) return false;
  for (const sx of CITY_STREETS_X) {
    if (Math.abs(x - sx) <= CITY_STREET_HALF_W && z >= -680 && z <= 140) return true;
  }
  for (const sz of CITY_STREETS_Z) {
    if (Math.abs(z - sz) <= CITY_STREET_HALF_W && x >= -1280 && x <= 20) return true;
  }
  return false;
}

export function isOnPortQuay(x, z) {
  return x >= PORT_AREA.xMin && x <= PORT_AREA.xMax && z >= PORT_AREA.zMin && z <= PORT_AREA.zMax;
}

export function isOnForestTrail(x, z) {
  if (getWoodenBridgeInfo(x, z).onBridge) return true;
  if (x > -100 || z < 160) return false;
  if (getLakeDepthFactor(x, z) > 0.15) return false;
  // Winding wetland dirt loop
  if (distToSegment(x, z, -440, 140, -440, 440).dist <= 10) return true;
  if (distToSegment(x, z, -1140, 140, -1140, 540).dist <= 10) return true;
  if (distToSegment(x, z, -1440, 980, -1140, 520).dist <= 11) return true;
  return false;
}

export function isOnAirportTarmac(x, z) {
  // Main Runway
  if (x >= RUNWAY.xMin - 20 && x <= RUNWAY.xMax + 20 && Math.abs(z - RUNWAY.zCenter) <= RUNWAY.halfW + 8) {
    return true;
  }
  // Parallel Taxiway & Apron / Hangar area
  if (x >= 260 && x <= 1400 && z >= -1060 && z <= -820) return true;
  // Connecting taxiways
  if (z >= -860 && z <= RUNWAY.zCenter && ((x >= 360 && x <= 410) || (x >= 820 && x <= 870) || (x >= 1260 && x <= 1310))) {
    return true;
  }
  return false;
}

export function getMudFactor(x, z) {
  if (x > -200 || z < 260) return 0;
  if (getWoodenBridgeInfo(x, z).onBridge) return 0;
  if (getLakeDepthFactor(x, z) > 0.15) return 0;
  let maxM = 0;
  for (const p of MUD_PITS) {
    const dx = (x - p.x) / p.rx;
    const dz = (z - p.z) / p.rz;
    const d2 = dx * dx + dz * dz;
    if (d2 < 1) {
      const m = 1 - d2;
      if (m > maxM) maxM = m;
    }
  }
  return maxM;
}

// Deterministic terrain height (includes Main Island, Small Island, Mountain + Serpentine,
// Airport plateau, Port quay, Wetland lakes, and Drivable Bridges!)
export function getTerrainHeight(x, z) {
  // 1. Drivable Ocean Bridge & Wooden Bridges ALWAYS override water below
  const mainBridge = getMainBridgeInfo(x, z);
  if (mainBridge.onBridge) return mainBridge.deckY;

  const woodBridge = getWoodenBridgeInfo(x, z);
  if (woodBridge.onBridge) return woodBridge.deckY;

  // 2. Island coastal falloff into ocean
  const { margin, islandId } = getIslandMask(x, z);
  if (margin <= -90) return -9.5; // Deep ocean floor

  let baseH = 2.4;
  if (margin < 95) {
    const u = Math.max(0, Math.min(1, (95 - margin) / 185));
    baseH = 2.4 - u * u * 11.8; // Smooth golden beach sloping under WATER_LEVEL (-1.6)
  }

  // Keep Port Quay flat concrete at y = 2.4
  if (isOnPortQuay(x, z)) return 2.4;

  // Keep Small Island smoothly flat on top at y = 2.6
  if (islandId === 'small') {
    const hill = Math.sin(x * 0.008) * Math.cos(z * 0.008) * 0.9 * Math.max(0, Math.min(1, (margin - 45) / 80));
    return baseH + (isOnConnectorRoad(x, z) ? 0.2 : hill);
  }

  // Keep SW Islets gently rocky mounds
  if (islandId === 'islet') {
    const mound = Math.max(0, Math.min(1, margin / 75)) * 2.2;
    return baseH + mound;
  }

  // 3. Wetland Lakes depression (SW)
  const lakeF = getLakeDepthFactor(x, z);
  const lakeDrop = lakeF > 0 ? -lakeF * 5.8 : 0;

  // 4. Keep Airport Plateau flat at y = 3.0
  if (isOnAirportTarmac(x, z) && margin > 40) {
    return 3.0;
  }

  // 5. NW Mountain Peak with sculpted ridges & drivable serpentine road!
  let mountainH = 0;
  const mdx = x - MOUNTAIN_PEAK.x;
  const mdz = z - MOUNTAIN_PEAK.z;
  const mDist = Math.hypot(mdx, mdz);
  if (mDist < MOUNTAIN_PEAK.radius && margin > 30) {
    const t = 1 - mDist / MOUNTAIN_PEAK.radius;
    // Smooth conical-alpine profile + natural ridges
    const ridge =
      Math.sin(x * 0.014 + z * 0.009) * 14 +
      Math.cos(x * 0.022 - z * 0.019) * 8 +
      Math.sin(Math.atan2(mdz, mdx) * 5) * 10;
    const rawMtn = Math.pow(t, 1.55) * MOUNTAIN_PEAK.height + ridge * t * t;
    // Gently grade the serpentine mountain road so cars can climb cleanly!
    const roadSeg = distToPolyline(x, z, MOUNTAIN_ROAD_PTS);
    if (roadSeg.dist < 28) {
      const smoothCone = Math.pow(t, 1.35) * (MOUNTAIN_PEAK.height * 0.78);
      const blend = Math.max(0, Math.min(1, (roadSeg.dist - 12) / 16));
      mountainH = smoothCone * (1 - blend) + rawMtn * blend;
    } else {
      mountainH = Math.max(0, rawMtn);
    }
  }

  // 6. Radio Tower North Hill (gentle rise to ~14m)
  const rDist = Math.hypot(x - RADIO_TOWER_LOC.x, z - RADIO_TOWER_LOC.z);
  let radioH = 0;
  if (rDist < 240 && margin > 35) {
    const rt = 1 - rDist / 240;
    radioH = rt * rt * 12;
  }

  // 7. Lighthouse East Headland Cliff (rise to ~16m)
  const lDist = Math.hypot(x - LIGHTHOUSE_LOC.x, z - LIGHTHOUSE_LOC.z);
  let lhH = 0;
  if (lDist < 230 && margin > 25) {
    const lt = 1 - lDist / 230;
    lhH = lt * lt * 14;
  }

  // 8. Gentle rolling terrain in Wetland / non-city countryside
  let rollH = 0;
  if (margin > 50 && lakeF < 0.05 && !isOnHighway(x, z) && !isOnConnectorRoad(x, z) && !isOnCityStreet(x, z)) {
    const inCity = x >= -1300 && x <= 40 && z >= -700 && z <= 140;
    if (!inCity && mountainH < 1) {
      const mud = getMudFactor(x, z);
      if (mud > 0.05) {
        rollH = -0.45 * Math.min(1, mud * 1.4);
      } else {
        rollH = Math.sin(x * 0.006) * Math.cos(z * 0.006) * 2.2;
      }
    }
  }

  return baseH + mountainH + radioH + lhH + rollH + lakeDrop;
}

export function getWaterDepth(x, z) {
  if (getMainBridgeInfo(x, z).onBridge || getWoodenBridgeInfo(x, z).onBridge) return 0;
  const h = getTerrainHeight(x, z);
  return Math.max(0, WATER_LEVEL - h);
}

export function getSurfaceInfo(x, z) {
  if (getMainBridgeInfo(x, z).onBridge) {
    return {
      biomeKey: 'highway',
      badgeColor: '#2563eb',
      surfaceKey: 'highwayAsphalt',
      grip: 1.0,
      lateralGrip: 0.92,
      drag: 0.0,
      maxSpeedMult: 1.15,
      isMud: false,
      isSand: false,
      waterDepth: 0,
    };
  }
  if (getWoodenBridgeInfo(x, z).onBridge) {
    return {
      biomeKey: 'forest',
      badgeColor: '#92400e',
      surfaceKey: 'trail',
      grip: 0.92,
      lateralGrip: 0.85,
      drag: 0.04,
      maxSpeedMult: 0.96,
      isMud: false,
      isSand: false,
      waterDepth: 0,
    };
  }

  const waterDepth = getWaterDepth(x, z);
  if (waterDepth > 0.12) {
    const inLake = getLakeDepthFactor(x, z) > 0.1;
    return {
      biomeKey: inLake ? 'lake' : 'ocean',
      badgeColor: '#0284c7',
      surfaceKey: 'water',
      grip: 0.45,
      lateralGrip: 0.55,
      drag: 0.72,
      maxSpeedMult: 0.35,
      isMud: false,
      isSand: false,
      waterDepth,
    };
  }

  if (isOnPortQuay(x, z)) {
    return {
      biomeKey: 'city',
      badgeColor: '#475569',
      surfaceKey: 'concrete',
      grip: 0.96,
      lateralGrip: 0.88,
      drag: 0.02,
      maxSpeedMult: 1.0,
      isMud: false,
      isSand: false,
      waterDepth: 0,
    };
  }

  if (isOnHighway(x, z)) {
    return {
      biomeKey: 'highway',
      badgeColor: '#2563eb',
      surfaceKey: 'highwayAsphalt',
      grip: 1.0,
      lateralGrip: 0.92,
      drag: 0.0,
      maxSpeedMult: 1.16,
      isMud: false,
      isSand: false,
      waterDepth: 0,
    };
  }
  if (isOnConnectorRoad(x, z) || isOnCityStreet(x, z)) {
    return {
      biomeKey: 'city',
      badgeColor: '#6366f1',
      surfaceKey: 'cityAsphalt',
      grip: 1.0,
      lateralGrip: 0.9,
      drag: 0.0,
      maxSpeedMult: 1.0,
      isMud: false,
      isSand: false,
      waterDepth: 0,
    };
  }
  if (isOnAirportTarmac(x, z)) {
    return {
      biomeKey: 'airport',
      badgeColor: '#0284c7',
      surfaceKey: 'runway',
      grip: 1.0,
      lateralGrip: 0.92,
      drag: 0.0,
      maxSpeedMult: 1.14,
      isMud: false,
      isSand: false,
      waterDepth: 0,
    };
  }
  if (isOnVillageRoad(x, z)) {
    return {
      biomeKey: 'forest',
      badgeColor: '#78716c',
      surfaceKey: 'trail',
      grip: 0.9,
      lateralGrip: 0.8,
      drag: 0.06,
      maxSpeedMult: 0.95,
      isMud: false,
      isSand: false,
      waterDepth: 0,
    };
  }

  const { margin } = getIslandMask(x, z);
  if (margin < 48) {
    return {
      biomeKey: 'ocean',
      badgeColor: '#eab308',
      surfaceKey: 'beach',
      grip: 0.82,
      lateralGrip: 0.62,
      drag: 0.16,
      maxSpeedMult: 0.84,
      isMud: false,
      isSand: true,
      waterDepth: 0,
    };
  }

  const mud = getMudFactor(x, z);
  if (mud > 0.12) {
    return {
      biomeKey: 'mudForest',
      badgeColor: '#92400e',
      surfaceKey: 'mud',
      grip: 0.45,
      lateralGrip: 0.5,
      drag: 0.62,
      maxSpeedMult: 0.42,
      isMud: true,
      isSand: false,
      waterDepth: 0,
    };
  }

  if (isOnForestTrail(x, z)) {
    return {
      biomeKey: 'forest',
      badgeColor: '#15803d',
      surfaceKey: 'trail',
      grip: 0.88,
      lateralGrip: 0.78,
      drag: 0.08,
      maxSpeedMult: 0.92,
      isMud: false,
      isSand: false,
      waterDepth: 0,
    };
  }

  return {
    biomeKey: 'forest',
    badgeColor: '#15803d',
    surfaceKey: 'grass',
    grip: 0.84,
    lateralGrip: 0.78,
    drag: 0.14,
    maxSpeedMult: 0.86,
    isMud: false,
    isSand: false,
    waterDepth: 0,
  };
}

// Find nearest road spawn point (x, z, yaw) across Main Island, Bridge, Airport & Small Island!
export function findNearestRoadSpawn(x, z) {
  const candidates = [];

  // 1. Main Coastal Boulevard (z = 120, x in [-1260, 220])
  const clampedBx = Math.max(-1260, Math.min(220, x));
  candidates.push({ x: clampedBx, z: 120, yaw: Math.PI / 2 });

  // 2. Main North-South Connector (x = 0, z in [-1450, 120])
  const clampedCz = Math.max(-1450, Math.min(120, z));
  candidates.push({ x: 0, z: clampedCz, yaw: 0 });

  // 3. City Grid Streets
  for (const sx of CITY_STREETS_X) {
    const cz = Math.max(-640, Math.min(120, z));
    candidates.push({ x: sx, z: cz, yaw: 0 });
  }
  for (const sz of CITY_STREETS_Z) {
    const cx = Math.max(-1240, Math.min(0, x));
    candidates.push({ x: cx, z: sz, yaw: Math.PI / 2 });
  }

  // 4. Main Ocean Bridge
  const brSeg = distToSegment(x, z, MAIN_BRIDGE.x1, MAIN_BRIDGE.z1, MAIN_BRIDGE.x2, MAIN_BRIDGE.z2);
  const brYaw = Math.atan2(MAIN_BRIDGE.x2 - MAIN_BRIDGE.x1, MAIN_BRIDGE.z2 - MAIN_BRIDGE.z1);
  candidates.push({ x: brSeg.px, z: brSeg.pz, yaw: brYaw });

  // 5. Small Island Main Avenue
  const siSeg = distToSegment(
    x,
    z,
    SMALL_ISLAND.roadStart.x,
    SMALL_ISLAND.roadStart.z,
    SMALL_ISLAND.roadEnd.x,
    SMALL_ISLAND.roadEnd.z
  );
  const siYaw = Math.atan2(
    SMALL_ISLAND.roadEnd.x - SMALL_ISLAND.roadStart.x,
    SMALL_ISLAND.roadEnd.z - SMALL_ISLAND.roadStart.z
  );
  candidates.push({ x: siSeg.px, z: siSeg.pz, yaw: siYaw });

  // 6. Airport Access & Runway
  candidates.push({ x: 560, z: -520, yaw: Math.PI / 2 });
  candidates.push({ x: 560, z: -740, yaw: Math.PI / 2 });

  // 7. Mountain Road Base & Lighthouse Road
  candidates.push({ x: -560, z: -640, yaw: Math.PI });
  candidates.push({ x: 1560, z: -720, yaw: Math.PI / 2 });

  let best = candidates[0];
  let bestDist = Infinity;
  for (const c of candidates) {
    const d = Math.hypot(c.x - x, c.z - z);
    if (d < bestDist) {
      bestDist = d;
      best = c;
    }
  }
  return best;
}

// Static colliders
export const boxColliders = [];
export const circleColliders = [];

export function addBoxCollider(cx, cz, w, d) {
  boxColliders.push({
    minX: cx - w / 2,
    maxX: cx + w / 2,
    minZ: cz - d / 2,
    maxZ: cz + d / 2,
  });
}

export function addCircleCollider(x, z, r) {
  circleColliders.push({ x, z, r });
}

export function resolveCollisions(pos, radius) {
  let hit = false;
  const limit = HALF_WORLD - 40;
  if (pos.x < -limit) { pos.x = -limit; hit = true; }
  if (pos.x > limit) { pos.x = limit; hit = true; }
  if (pos.z < -limit) { pos.z = -limit; hit = true; }
  if (pos.z > limit) { pos.z = limit; hit = true; }

  for (let i = 0; i < boxColliders.length; i++) {
    const b = boxColliders[i];
    const closestX = Math.max(b.minX, Math.min(pos.x, b.maxX));
    const closestZ = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
    const dx = pos.x - closestX;
    const dz = pos.z - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < radius * radius) {
      hit = true;
      if (distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        pos.x += (dx / dist) * push;
        pos.z += (dz / dist) * push;
      } else {
        const dLeft = Math.abs(pos.x - b.minX);
        const dRight = Math.abs(b.maxX - pos.x);
        const dTop = Math.abs(pos.z - b.minZ);
        const dBottom = Math.abs(b.maxZ - pos.z);
        const m = Math.min(dLeft, dRight, dTop, dBottom);
        if (m === dLeft) pos.x = b.minX - radius;
        else if (m === dRight) pos.x = b.maxX + radius;
        else if (m === dTop) pos.z = b.minZ - radius;
        else pos.z = b.maxZ + radius;
      }
    }
  }

  for (let i = 0; i < circleColliders.length; i++) {
    const c = circleColliders[i];
    const dx = pos.x - c.x;
    const dz = pos.z - c.z;
    const minDist = radius + c.r;
    const distSq = dx * dx + dz * dz;
    if (distSq < minDist * minDist && distSq > 0.00001) {
      hit = true;
      const dist = Math.sqrt(distSq);
      const push = minDist - dist;
      pos.x += (dx / dist) * push;
      pos.z += (dz / dist) * push;
    }
  }
  return hit;
}
