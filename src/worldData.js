// 4200 m x 4200 m Dual-Island Open-World Terrain, Road & Collision Data
// Powered by modular configuration in ./mapConfig.js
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
  ROAD_NETWORK,
} from './mapConfig.js';

export const WORLD_SIZE = MAP_METRICS.worldSize; // 4200 m
export const HALF_WORLD = MAP_METRICS.halfWorld; // 2100 m
export const ISLAND_RADIUS = MAP_METRICS.islandRadius;
export const WATER_LEVEL = MAP_METRICS.waterLevel;

// Main Boulevard / Highway & Connector constants (exported for traffic/dayNight/minimap)
export const HIGHWAY_HALF_W = 14;
export const HIGHWAY_EXTENT = 1240;
export const CONNECTOR_HALF_W = 11;
export const CONNECTOR_EXTENT = 1460;

// Airport Runway (#20, diagonal ~1400 m NW->SE)
export const RUNWAY = RUNWAY_CONFIG;

// Main Wetland / Swamp Lakes (#30)
export const SWAMP_LAKES = SWAMP_CONFIG.lakes;
export const LAKE = SWAMP_LAKES[0];
export const MUD_PITS = SWAMP_CONFIG.mudPits;

// Village / Residential Center & Main Boulevard Z
export const VILLAGE_CENTER = { x: -310, z: 100 };
export const VILLAGE_ROAD_Z = 580;

// City Grid Streets
export const CITY_STREETS_X = CITY_GRID.streetsX;
export const CITY_STREETS_Z = CITY_GRID.streetsZ;
export const CITY_STREET_HALF_W = CITY_GRID.streetHalfW;

// Landmark Coordinates (exported for worldBuilder, minimap, and game systems)
export const MOUNTAIN_PEAK = {
  x: MOUNTAIN_CONFIG.x,
  z: MOUNTAIN_CONFIG.z,
  radius: MOUNTAIN_CONFIG.radius,
  height: MOUNTAIN_CONFIG.height,
};
export const PORT_AREA = HARBOR_CONFIG.area;
export const RADIO_TOWER_LOC = AIRPORT_LANDMARKS.radioTower;
export const LIGHTHOUSE_LOC = AIRPORT_LANDMARKS.lighthouse;

// Connecting Ocean Bridge (#41, 850m x 18m)
export const MAIN_BRIDGE = MAIN_BRIDGE_CONFIG;

// SE Small Resort Island (#40)
export const SMALL_ISLAND = RESORT_ISLAND_CONFIG;

// Drivable Wooden Bridges & Rocky Islets in SW Swamp (#30-#33)
export const WOODEN_BRIDGES = SWAMP_CONFIG.woodenBridges;
export const SW_ISLETS = SWAMP_CONFIG.islets;

// Winding Serpentine Mountain Road Polyline (#02)
export const MOUNTAIN_ROAD_PTS = MOUNTAIN_CONFIG.serpentinePts;

// Precomputed Runway basis vectors for fast diagonal tarmac/plane math
const RW_DX = RUNWAY.x2 - RUNWAY.x1;
const RW_DZ = RUNWAY.z2 - RUNWAY.z1;
export const RUNWAY_LENGTH = Math.hypot(RW_DX, RW_DZ);
export const RUNWAY_DIR_X = RW_DX / RUNWAY_LENGTH;
export const RUNWAY_DIR_Z = RW_DZ / RUNWAY_LENGTH;
export const RUNWAY_PERP_X = -RUNWAY_DIR_Z;
export const RUNWAY_PERP_Z = RUNWAY_DIR_X;
export const RUNWAY_ANGLE = Math.atan2(RW_DX, RW_DZ);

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

// Compute organic Main Island + SE Resort Island (#40) + SW Swamp Islets (#31-#33) land mask
export function getIslandMask(x, z) {
  // 1. Main Island body
  const mx = x + 160;
  const mz = z + 80;
  const ang = Math.atan2(mz, mx);
  // Carve out SE ocean channel between Main Island and Resort Island #40
  const bayCarve =
    x > 160 && z > 60
      ? Math.exp(-Math.pow((x - 700) / 480, 2) - Math.pow((z - 780) / 460, 2)) * 780
      : 0;
  // Carve out SW bay around islets #31-#33
  const swBayCarve =
    x < 120 && z > 900
      ? Math.exp(-Math.pow((x + 420) / 560, 2) - Math.pow((z - 1440) / 360, 2)) * 340
      : 0;

  const baseR =
    1580 +
    Math.sin(ang * 3 + 0.35) * 100 +
    Math.cos(ang * 5 - 0.65) * 55 +
    Math.sin(ang * 2 - 1.05) * 80 -
    bayCarve -
    swBayCarve;
  let mainMargin = baseR - Math.hypot(mx, mz);

  // NW Mountain Massif land support (#01-#03 + Coastal Highway)
  const mtnMargin = 720 - Math.hypot((x - MOUNTAIN_PEAK.x) * 0.92, (z - MOUNTAIN_PEAK.z) * 1.05);
  mainMargin = Math.max(mainMargin, mtnMargin);

  // Port Quay peninsula (#04-#06 West)
  const portDistX = Math.max(PORT_AREA.xMin - x, x - PORT_AREA.xMax, 0);
  const portDistZ = Math.max(PORT_AREA.zMin - z, z - PORT_AREA.zMax, 0);
  const portMargin = 60 - Math.hypot(portDistX, portDistZ);
  mainMargin = Math.max(mainMargin, portMargin);

  // Airport plateau land support along diagonal Runway (#20-#23)
  const rwSeg = distToSegment(x, z, RUNWAY.x1, RUNWAY.z1, RUNWAY.x2, RUNWAY.z2);
  const rwMargin = 260 - rwSeg.dist;
  mainMargin = Math.max(mainMargin, rwMargin);

  // Radio Tower North Peninsula
  const radioMargin = 285 - Math.hypot((x - RADIO_TOWER_LOC.x) * 1.0, (z - RADIO_TOWER_LOC.z) * 0.92);
  mainMargin = Math.max(mainMargin, radioMargin);

  // Lighthouse East Cliff Headland (#24)
  const lhMargin = 260 - Math.hypot((x - LIGHTHOUSE_LOC.x) * 0.95, (z - LIGHTHOUSE_LOC.z) * 1.1);
  mainMargin = Math.max(mainMargin, lhMargin);

  // Bridge Headland on Main Island SE (x: 380, z: 540)
  const brStartMargin = 200 - Math.hypot(x - MAIN_BRIDGE.x1, z - MAIN_BRIDGE.z1);
  mainMargin = Math.max(mainMargin, brStartMargin);

  // Swamp core land lobe (#30 SW)
  const swampMargin = 500 - Math.hypot((x + 880) * 0.92, (z - 1060) * 1.08);
  mainMargin = Math.max(mainMargin, swampMargin);

  // 2. SE Small Resort Island (#40, elongated NE-SW)
  const sdx = x - SMALL_ISLAND.cx;
  const sdz = z - SMALL_ISLAND.cz;
  const ca = Math.cos(-SMALL_ISLAND.angle);
  const sa = Math.sin(-SMALL_ISLAND.angle);
  const lx = sdx * ca - sdz * sa;
  const lz = sdx * sa + sdz * ca;
  const sAng = Math.atan2(lz, lx);
  const sNorm = Math.hypot(lx / SMALL_ISLAND.rx, lz / SMALL_ISLAND.rz);
  const sWave = 1 + Math.sin(sAng * 3) * 0.055 + Math.cos(sAng * 5) * 0.035;
  const smallMargin = (sWave - sNorm) * 280;

  // 3. SW Bay Rocky Islets (#31-#33)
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
  if (Math.abs(z - 580) <= HIGHWAY_HALF_W && x >= -1250 && x <= 280) return true;
  if (getMainBridgeInfo(x, z).onBridge) return true;
  return false;
}

export function isOnConnectorRoad(x, z) {
  for (let i = 0; i < ROAD_NETWORK.length; i++) {
    const r = ROAD_NETWORK[i];
    if (r.type === 'trail') continue;
    if (distToSegment(x, z, r.x1, r.z1, r.x2, r.z2).dist <= r.width * 0.52) {
      return true;
    }
  }
  return false;
}

export function isOnVillageRoad(x, z) {
  return distToPolyline(x, z, MOUNTAIN_ROAD_PTS).dist <= 11;
}

export function isOnCityStreet(x, z) {
  const b = CITY_GRID.bounds;
  if (x > b.xMax || x < b.xMin || z > b.zMax || z < b.zMin) return false;
  for (const sx of CITY_STREETS_X) {
    if (Math.abs(x - sx) <= CITY_STREET_HALF_W && z >= b.zMin && z <= b.zMax) return true;
  }
  for (const sz of CITY_STREETS_Z) {
    if (Math.abs(z - sz) <= CITY_STREET_HALF_W && x >= b.xMin && x <= b.xMax) return true;
  }
  return false;
}

export function isOnPortQuay(x, z) {
  return x >= PORT_AREA.xMin && x <= PORT_AREA.xMax && z >= PORT_AREA.zMin && z <= PORT_AREA.zMax;
}

export function isOnForestTrail(x, z) {
  if (getWoodenBridgeInfo(x, z).onBridge) return true;
  if (getLakeDepthFactor(x, z) > 0.15) return false;
  for (let i = 0; i < ROAD_NETWORK.length; i++) {
    const r = ROAD_NETWORK[i];
    if (r.type !== 'trail') continue;
    if (distToSegment(x, z, r.x1, r.z1, r.x2, r.z2).dist <= r.width * 0.58) {
      return true;
    }
  }
  return false;
}

export function isOnAirportTarmac(x, z) {
  // Project onto diagonal Runway (#20) local frame:
  // along in [0, RUNWAY_LENGTH], side > 0 is SW (towards Terminal & Hangars)
  const rx = x - RUNWAY.x1;
  const rz = z - RUNWAY.z1;
  const along = rx * RUNWAY_DIR_X + rz * RUNWAY_DIR_Z;
  const side = rx * RUNWAY_PERP_X + rz * RUNWAY_PERP_Z;

  // Main 1400m Runway strip
  if (along >= -24 && along <= RUNWAY_LENGTH + 24 && Math.abs(side) <= RUNWAY.halfW + 8) {
    return true;
  }
  // Parallel Taxiway & Apron / Hangar pad on SW side of Runway
  if (along >= 120 && along <= RUNWAY_LENGTH - 140 && side >= 65 && side <= 235) {
    return true;
  }
  // 3 Connecting Taxiways between Runway & Apron
  if (side >= 0 && side <= 95) {
    if (
      Math.abs(along - 240) <= 22 ||
      Math.abs(along - 700) <= 22 ||
      Math.abs(along - 1140) <= 22
    ) {
      return true;
    }
  }
  return false;
}

export function getMudFactor(x, z) {
  if (x > -100 || z < 340) return 0;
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

export function isInCityBounds(x, z) {
  const b = CITY_GRID.bounds;
  return x >= b.xMin && x <= b.xMax && z >= b.zMin && z <= b.zMax;
}

// Deterministic terrain height across the entire 4200x4200 world
export function getTerrainHeight(x, z) {
  // 1. Drivable Ocean Bridge (#41) & Wooden Swamp Bridges always override water below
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
    baseH = 2.4 - u * u * 11.8;
  }

  // Port Quay (#4) flat concrete at y = 2.4
  if (isOnPortQuay(x, z)) return 2.4;

  // SE Resort Island (#40) flat on top at y = 2.6
  if (islandId === 'small') {
    const hill =
      Math.sin(x * 0.008) * Math.cos(z * 0.008) * 0.8 * Math.max(0, Math.min(1, (margin - 45) / 80));
    return baseH + (isOnConnectorRoad(x, z) ? 0.2 : hill);
  }

  // SW Bay Islets (#31-#33) gentle rocky mounds
  if (islandId === 'islet') {
    const mound = Math.max(0, Math.min(1, margin / 75)) * 2.2;
    return baseH + mound;
  }

  // 3. Swamp Lakes (#30) shallow water basins
  const lakeF = getLakeDepthFactor(x, z);
  const lakeDrop = lakeF > 0 ? -lakeF * 5.2 : 0;

  // 4. Airport Plateau (#20-#22) flat at y = 3.0
  if (isOnAirportTarmac(x, z) && margin > 35) {
    return 3.0;
  }

  // 5. NW Mountain Peak (#1, #2, #3) with drivable serpentine road
  let mountainH = 0;
  const mdx = x - MOUNTAIN_PEAK.x;
  const mdz = z - MOUNTAIN_PEAK.z;
  const mDist = Math.hypot(mdx, mdz);
  if (mDist < MOUNTAIN_PEAK.radius && margin > 30) {
    const t = 1 - mDist / MOUNTAIN_PEAK.radius;
    const ridge =
      Math.sin(x * 0.014 + z * 0.009) * 13 +
      Math.cos(x * 0.022 - z * 0.019) * 7 +
      Math.sin(Math.atan2(mdz, mdx) * 5) * 9;
    const rawMtn = Math.pow(t, 1.55) * MOUNTAIN_PEAK.height + ridge * t * t;
    const roadSeg = distToPolyline(x, z, MOUNTAIN_ROAD_PTS);
    if (roadSeg.dist < 28) {
      const smoothCone = Math.pow(t, 1.35) * (MOUNTAIN_PEAK.height * 0.995);
      const blend = Math.max(0, Math.min(1, (roadSeg.dist - 12) / 16));
      mountainH = smoothCone * (1 - blend) + rawMtn * blend;
    } else {
      mountainH = Math.max(0, rawMtn);
    }
  }

  // 6. Radio Tower North Hill (#23)
  const rDist = Math.hypot(x - RADIO_TOWER_LOC.x, z - RADIO_TOWER_LOC.z);
  let radioH = 0;
  if (rDist < 230 && margin > 35) {
    const rt = 1 - rDist / 230;
    radioH = rt * rt * 14;
  }

  // 7. Lighthouse East Cliff (#24)
  const lDist = Math.hypot(x - LIGHTHOUSE_LOC.x, z - LIGHTHOUSE_LOC.z);
  let lhH = 0;
  if (lDist < 220 && margin > 25) {
    const lt = 1 - lDist / 220;
    lhH = lt * lt * 16;
  }

  // 8. Gentle rolling hills outside city, roads & mountain
  let rollH = 0;
  if (
    margin > 50 &&
    lakeF < 0.05 &&
    !isOnHighway(x, z) &&
    !isOnConnectorRoad(x, z) &&
    !isOnCityStreet(x, z) &&
    !isInCityBounds(x, z) &&
    mountainH < 1
  ) {
    const mud = getMudFactor(x, z);
    if (mud > 0.05) {
      rollH = -0.45 * Math.min(1, mud * 1.4);
    } else {
      rollH = Math.sin(x * 0.006) * Math.cos(z * 0.006) * 2.0;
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

// Find nearest road spawn point across City, Bridge, Airport, Mountain & Resort Island
export function findNearestRoadSpawn(x, z) {
  const candidates = [];

  // City Grid Streets
  for (const sx of CITY_STREETS_X) {
    const cz = Math.max(-520, Math.min(260, z));
    candidates.push({ x: sx, z: cz, yaw: 0 });
  }
  for (const sz of CITY_STREETS_Z) {
    const cx = Math.max(-1220, Math.min(80, x));
    candidates.push({ x: cx, z: sz, yaw: Math.PI / 2 });
  }

  // All road network segments
  for (const r of ROAD_NETWORK) {
    const seg = distToSegment(x, z, r.x1, r.z1, r.x2, r.z2);
    const yaw = Math.atan2(r.x2 - r.x1, r.z2 - r.z1);
    candidates.push({ x: seg.px, z: seg.pz, yaw });
  }

  // Main Ocean Bridge (#41)
  const brSeg = distToSegment(x, z, MAIN_BRIDGE.x1, MAIN_BRIDGE.z1, MAIN_BRIDGE.x2, MAIN_BRIDGE.z2);
  candidates.push({
    x: brSeg.px,
    z: brSeg.pz,
    yaw: Math.atan2(MAIN_BRIDGE.x2 - MAIN_BRIDGE.x1, MAIN_BRIDGE.z2 - MAIN_BRIDGE.z1),
  });

  // Runway (#20)
  const rwSeg = distToSegment(x, z, RUNWAY.x1, RUNWAY.z1, RUNWAY.x2, RUNWAY.z2);
  candidates.push({ x: rwSeg.px, z: rwSeg.pz, yaw: RUNWAY_ANGLE });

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

// ============================================================================
// Static Colliders: Axis-Aligned Boxes, Oriented Boxes (for diagonal buildings
// & bridge railings), Circles (rocks, trees, towers) + Water/World Boundaries
// ============================================================================
export const boxColliders = [];
export const orientedBoxColliders = [];
export const circleColliders = [];

export function addBoxCollider(cx, cz, w, d) {
  boxColliders.push({
    minX: cx - w / 2,
    maxX: cx + w / 2,
    minZ: cz - d / 2,
    maxZ: cz + d / 2,
  });
}

export function addOrientedBoxCollider(cx, cz, w, d, rotY = 0) {
  if (Math.abs(rotY) < 0.001) {
    addBoxCollider(cx, cz, w, d);
    return;
  }
  orientedBoxColliders.push({
    cx,
    cz,
    halfW: w / 2,
    halfD: d / 2,
    cos: Math.cos(-rotY),
    sin: Math.sin(-rotY),
    cosInv: Math.cos(rotY),
    sinInv: Math.sin(rotY),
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

  // 1. Axis-aligned box colliders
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

  // 2. Oriented (rotated) box colliders (bridges, diagonal airport hangars/terminal)
  for (let i = 0; i < orientedBoxColliders.length; i++) {
    const ob = orientedBoxColliders[i];
    const relX = pos.x - ob.cx;
    const relZ = pos.z - ob.cz;
    // Transform into box local coordinates
    const lx = relX * ob.cos - relZ * ob.sin;
    const lz = relX * ob.sin + relZ * ob.cos;
    const closestX = Math.max(-ob.halfW, Math.min(lx, ob.halfW));
    const closestZ = Math.max(-ob.halfD, Math.min(lz, ob.halfD));
    const dx = lx - closestX;
    const dz = lz - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < radius * radius) {
      hit = true;
      let pushX = 0;
      let pushZ = 0;
      if (distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        pushX = (dx / dist) * push;
        pushZ = (dz / dist) * push;
      } else {
        const dX = ob.halfW - Math.abs(lx);
        const dZ = ob.halfD - Math.abs(lz);
        if (dX < dZ) pushX = lx < 0 ? -(dX + radius) : dX + radius;
        else pushZ = lz < 0 ? -(dZ + radius) : dZ + radius;
      }
      // Rotate push vector back to world space
      pos.x += pushX * ob.cosInv - pushZ * ob.sinInv;
      pos.z += pushX * ob.sinInv + pushZ * ob.cosInv;
    }
  }

  // 3. Circle colliders (rocks, trees, towers)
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

  // 4. Deep-water boundary soft clamp (prevents vehicles/player drifting off into deep ocean)
  const { margin } = getIslandMask(pos.x, pos.z);
  if (margin < -115 && !getMainBridgeInfo(pos.x, pos.z).onBridge && !getWoodenBridgeInfo(pos.x, pos.z).onBridge) {
    const dCenter = Math.hypot(pos.x, pos.z);
    if (dCenter > 1) {
      const pull = Math.min(4, (-115 - margin) * 0.25);
      pos.x -= (pos.x / dCenter) * pull;
      pos.z -= (pos.z / dCenter) * pull;
      hit = true;
    }
  }

  return hit;
}
