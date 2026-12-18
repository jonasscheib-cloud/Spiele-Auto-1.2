// ============================================================================
// 4200 m x 4200 m Base Terrain Heightmap, Coastline & Global Boundary Collisions
// Global Coordinate System:
//   - X: 0 m (West)  .. 4200 m (East)
//   - Z: 0 m (North, Plan Y = 4200 m) .. 4200 m (South, Plan Y = 0 m)
//   - Scale: 1 unit = 1 meter | Diagonal: ~5940 m
// ============================================================================
import {
  MAP_METRICS,
  MAIN_ISLAND_COASTLINE_XY,
  CITY_GRID,
  MOUNTAIN_CONFIG,
  SWAMP_CONFIG,
  SWAMP_BRIDGE,
  SWAMP_ACCESS_ROAD,
  SWAMP_BOARDWALKS,
  SWAMP_MUD_TRACKS,
  RESORT_ISLAND_CONFIG,
  ISLAND_APPROACH_ROAD,
  ISLAND_LOOP_ROAD,
  ISLAND_MARINA,
  ISLETS_CONFIG,
  RUNWAY_CONFIG,
  AIRPORT_MAIN_ROAD,
  MAIN_BRIDGE_CONFIG,
  AIRPORT_LANDMARKS,
  HARBOR_CONFIG,
  xyToWorld,
  worldToXY,
} from './mapConfig.js';

export { xyToWorld, worldToXY };

export const WORLD_SIZE = MAP_METRICS.worldSize; // 4200 m
export const HALF_WORLD = MAP_METRICS.halfWorld; // 2100 m
export const WATER_LEVEL = MAP_METRICS.waterLevel; // 0 m
export const SEABED_DEPTH = MAP_METRICS.seabedDepth; // -25 m
export const ISLAND_RADIUS = 1650;

// Compatibility exports
export const HIGHWAY_HALF_W = CITY_GRID.boulevardHalfW;
export const HIGHWAY_EXTENT = 1010;
export const CONNECTOR_HALF_W = CITY_GRID.streetHalfW;
export const CONNECTOR_EXTENT = 920;
export const RUNWAY = RUNWAY_CONFIG;
const RW_DX = RUNWAY.x2 - RUNWAY.x1;
const RW_DZ = RUNWAY.z2 - RUNWAY.z1;
export const RUNWAY_LENGTH = Math.hypot(RW_DX, RW_DZ);
export const RUNWAY_DIR_X = RW_DX / Math.max(1, RUNWAY_LENGTH);
export const RUNWAY_DIR_Z = RW_DZ / Math.max(1, RUNWAY_LENGTH);
export const RUNWAY_PERP_X = -RUNWAY_DIR_Z; // Points SW toward Apron, Terminal & Hangars
export const RUNWAY_PERP_Z = RUNWAY_DIR_X;
export const RUNWAY_ANGLE = Math.atan2(RW_DX, RW_DZ);
export const SWAMP_LAKES = SWAMP_CONFIG.basins;
export const LAKE = SWAMP_LAKES[0];
export const MUD_PITS = [];
export const VILLAGE_CENTER = { x: 1180, z: WORLD_SIZE - 2060 };
export const VILLAGE_ROAD_Z = CITY_GRID.boulevardZ;
export const CITY_STREETS_X = CITY_GRID.streetsX;
export const CITY_STREETS_Z = CITY_GRID.streetsZ;
export const CITY_STREET_HALF_W = CITY_GRID.streetHalfW;
export const MOUNTAIN_PEAK = MOUNTAIN_CONFIG;
export const PORT_AREA = HARBOR_CONFIG.area;
export const RADIO_TOWER_LOC = AIRPORT_LANDMARKS.radioTower;
export const LIGHTHOUSE_LOC = AIRPORT_LANDMARKS.lighthouse;
export const MAIN_BRIDGE = MAIN_BRIDGE_CONFIG;
export const SMALL_ISLAND = RESORT_ISLAND_CONFIG;
export const WOODEN_BRIDGES = [];
export const SW_ISLETS = ISLETS_CONFIG;
export const MOUNTAIN_ROAD_PTS = MOUNTAIN_CONFIG.serpentinePts;
export const MOUNTAIN_WEST_DESCENT_PTS = MOUNTAIN_CONFIG.westDescentPts;

// Exact quadratic elevation profile for #41 Main Bridge: Start Y=12m -> Mid Y=22m -> End Y=8m
export function getMainBridgeDeckY(t) {
  const mb = MAIN_BRIDGE;
  const y0 = mb.yStart ?? 12;
  const yMid = mb.yMid ?? 22;
  const y1 = mb.yEnd ?? 8;
  const yCtrl = 2 * yMid - 0.5 * (y0 + y1);
  const u = 1 - t;
  return u * u * y0 + 2 * u * t * yCtrl + t * t * y1;
}

// Distance from point (x,z) to segment (x1,z1)-(x2,z2)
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

function getPolylineBBox(pts) {
  let bb = pts._bbox;
  if (bb) return bb;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const px = pts[i][0];
    const pz = pts[i][1];
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (pz < minZ) minZ = pz;
    if (pz > maxZ) maxZ = pz;
  }
  bb = { minX, maxX, minZ, maxZ };
  pts._bbox = bb;
  return bb;
}

export function distToPolyline(x, z, pts, maxDist = Infinity) {
  if (maxDist < Infinity && pts.length >= 2) {
    const bb = getPolylineBBox(pts);
    if (x < bb.minX - maxDist || x > bb.maxX + maxDist || z < bb.minZ - maxDist || z > bb.maxZ + maxDist) {
      return { dist: Infinity, t: 0, segIdx: 0, px: 0, pz: 0 };
    }
  }
  let bestDistSq = Infinity;
  let bestT = 0;
  let bestSegIdx = 0;
  let bestPx = 0;
  let bestPz = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const x1 = pts[i][0];
    const z1 = pts[i][1];
    const dx = pts[i + 1][0] - x1;
    const dz = pts[i + 1][1] - z1;
    const lenSq = dx * dx + dz * dz;
    let t = 0;
    if (lenSq >= 0.0001) {
      t = ((x - x1) * dx + (z - z1) * dz) / lenSq;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
    }
    const px = x1 + t * dx;
    const pz = z1 + t * dz;
    const ddx = x - px;
    const ddz = z - pz;
    const dSq = ddx * ddx + ddz * ddz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestT = t;
      bestSegIdx = i;
      bestPx = px;
      bestPz = pz;
    }
  }
  return { dist: bestDistSq < Infinity ? Math.sqrt(bestDistSq) : Infinity, t: bestT, segIdx: bestSegIdx, px: bestPx, pz: bestPz };
}

// Exact signed distance to a closed 2D polygon in Plan (X, Y) coordinates.
// Returns > 0 inside polygon (land), <= 0 outside polygon (ocean).
const _coastPoly = MAIN_ISLAND_COASTLINE_XY;
const _coastN = _coastPoly.length > 1 ? _coastPoly.length - 1 : 0;
let _coastMinX = Infinity, _coastMaxX = -Infinity, _coastMinY = Infinity, _coastMaxY = -Infinity;
for (let i = 0; i < _coastN; i++) {
  const [cx, cy] = _coastPoly[i];
  if (cx < _coastMinX) _coastMinX = cx;
  if (cx > _coastMaxX) _coastMaxX = cx;
  if (cy < _coastMinY) _coastMinY = cy;
  if (cy > _coastMaxY) _coastMaxY = cy;
}

function signedDistanceToMainCoastline(px, py) {
  if (_coastN < 3) return -999;
  let inside = false;
  let minDistSq = Infinity;
  for (let i = 0, j = _coastN - 1; i < _coastN; j = i++) {
    const xi = _coastPoly[i][0], yi = _coastPoly[i][1];
    const xj = _coastPoly[j][0], yj = _coastPoly[j][1];

    // Ray-casting point-in-polygon test
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }

    // Distance squared to polygon edge (xj,yj)-(xi,yi)
    const dx = xi - xj;
    const dy = yi - yj;
    const lenSq = dx * dx + dy * dy;
    let t = 0;
    if (lenSq > 0.0001) {
      t = ((px - xj) * dx + (py - yj) * dy) / lenSq;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
    }
    const cx = xj + t * dx;
    const cy = yj + t * dy;
    const ddx = px - cx;
    const ddy = py - cy;
    const dSq = ddx * ddx + ddy * ddy;
    if (dSq < minDistSq) minDistSq = dSq;
  }
  const dist = Math.sqrt(minDistSq);
  return inside ? dist : -dist;
}

// ============================================================================
// Exact Coastline & Island Mask matching the 4200m x 4200m Master Blueprint
// Returns { margin (>0 = land, <=0 = ocean), islandId: 'main'|'small'|'islet'|'ocean' }
// ============================================================================
export function getIslandMask(x, z) {
  // Plan coordinates: px in [0..4200], py in [0..4200] (North = 4200)
  const px = x;
  const py = WORLD_SIZE - z;

  // 1. Main Island exact blueprint coastline polygon
  let mainMargin = -999;
  if (px >= _coastMinX - 240 && px <= _coastMaxX + 240 && py >= _coastMinY - 240 && py <= _coastMaxY + 240) {
    mainMargin = signedDistanceToMainCoastline(px, py);
  }

  // Zone 2: Industrial Port Quay land support (X: 180..660, PlanZ: 1520..2520)
  const portDistX = Math.max(PORT_AREA.xMin - x, x - PORT_AREA.xMax, 0);
  const portDistZ = Math.max(PORT_AREA.zMin - z, z - PORT_AREA.zMax, 0);
  const portMargin = 14 - Math.hypot(portDistX, portDistZ);
  mainMargin = Math.max(mainMargin, portMargin);

  // Zone 4: Airport Runway & East Lighthouse Cliff (#24) land support
  const rwSeg = distToSegment(x, z, RUNWAY.x1, RUNWAY.z1, RUNWAY.x2, RUNWAY.z2);
  const rwMargin = 180 - rwSeg.dist;
  mainMargin = Math.max(mainMargin, rwMargin);
  const lhMargin = 110 - Math.hypot(x - LIGHTHOUSE_LOC.x, z - LIGHTHOUSE_LOC.z);
  mainMargin = Math.max(mainMargin, lhMargin);

  // Zone 6: Mainland abutment land support for #41 Main Island Bridge (start at X:2540, PlanZ:1240)
  const brStartMargin = 135 - Math.hypot(x - MAIN_BRIDGE.x1, z - MAIN_BRIDGE.z1);
  mainMargin = Math.max(mainMargin, brStartMargin);

  // 2. Zone 6: Detached SE Resort Island (around X:3340, PlanZ:540)
  const sdx = x - SMALL_ISLAND.cx;
  const sdz = z - SMALL_ISLAND.cz;
  const ca = Math.cos(-SMALL_ISLAND.angle);
  const sa = Math.sin(-SMALL_ISLAND.angle);
  const lx = sdx * ca - sdz * sa;
  const lz = sdx * sa + sdz * ca;
  const sAng = Math.atan2(lz, lx);
  const sNorm = Math.hypot(lx / SMALL_ISLAND.rx, lz / SMALL_ISLAND.rz);
  const sWave = 1 + Math.sin(sAng * 3 + 0.5) * 0.05 + Math.cos(sAng * 5) * 0.03;
  const smallMargin = (sWave - sNorm) * 260;

  // 3. Coastal Islets from map_config.json
  let isletMargin = -999;
  for (let i = 0; i < ISLETS_CONFIG.length; i++) {
    const isl = ISLETS_CONFIG[i];
    const dNorm = Math.hypot((x - isl.x) / isl.rx, (z - isl.z) / isl.rz);
    const m = (1.0 - dNorm) * isl.r;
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

  return { dist: Math.hypot(x - HALF_WORLD, z - HALF_WORLD), coastR: ISLAND_RADIUS, margin, islandId };
}

// Shallow swamp basins, winding river channel & #32 River Estuary (W=110m) in SW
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
  // Winding river channel & #32 River Estuary (W = 110 m)
  const rw = SWAMP_CONFIG.riverWidth;
  const rSeg = distToPolyline(x, z, SWAMP_CONFIG.riverPath, rw * 1.35);
  if (rSeg.dist < rw * 1.35) {
    const rf = Math.max(0, Math.min(1, (rw * 1.25 - rSeg.dist) / (rw * 0.65)));
    if (rf > maxF) maxF = rf;
  }
  const est = SWAMP_CONFIG.estuary;
  if (est && est.pointsWorld.length >= 2) {
    const halfW = est.width * 0.5;
    const eSeg = distToPolyline(x, z, est.pointsWorld, halfW * 1.35);
    if (eSeg.dist < halfW * 1.35) {
      const ef = Math.max(0, Math.min(1, (halfW * 1.25 - eSeg.dist) / (halfW * 0.65)));
      if (ef > maxF) maxF = ef;
    }
  }
  return maxF;
}

// Zone 6: #41 Main Island Bridge (L = 850m, W = 18m: Start Y=12m -> Mid Y=22m -> End Y=8m)
export function getMainBridgeInfo(x, z) {
  const mb = MAIN_BRIDGE;
  if (!mb || mb.halfW <= 0) return { onBridge: false, deckY: 0, t: 0, dist: Infinity };
  const pad = mb.halfW + 1;
  if (
    x < Math.min(mb.x1, mb.x2) - pad || x > Math.max(mb.x1, mb.x2) + pad ||
    z < Math.min(mb.z1, mb.z2) - pad || z > Math.max(mb.z1, mb.z2) + pad
  ) {
    return { onBridge: false, deckY: 0, t: 0, dist: Infinity };
  }
  const seg = distToSegment(x, z, mb.x1, mb.z1, mb.x2, mb.z2);
  if (seg.dist <= mb.halfW + 0.6) {
    return { onBridge: true, deckY: getMainBridgeDeckY(seg.t), t: seg.t, dist: seg.dist };
  }
  return { onBridge: false, deckY: 0, t: 0, dist: Infinity };
}

// Zone 5: #31 Swampland Bridge (180m x 12m) & #30 Marsh Boardwalks (L=740m)
export function getWoodenBridgeInfo(x, z) {
  // Fast Zone 5 bounding box early-out
  if (x < 780 || x > 1560 || z < 2850 || z > 3950) {
    return { onBridge: false, kind: null, deckY: 0, t: 0, dist: Infinity };
  }
  // #31 Swampland Bridge
  const sb = SWAMP_BRIDGE;
  const sbSeg = distToSegment(x, z, sb.x1, sb.z1, sb.x2, sb.z2);
  if (sbSeg.dist <= sb.halfW + 0.6) {
    const arch = Math.sin(sbSeg.t * Math.PI) * 1.1;
    return { onBridge: true, kind: 'swampland_bridge', deckY: sb.deckY + arch, t: sbSeg.t, dist: sbSeg.dist };
  }
  // #30 Marsh Boardwalks & #33 Outpost Pier
  for (let i = 0; i < SWAMP_BOARDWALKS.length; i++) {
    const bw = SWAMP_BOARDWALKS[i];
    if (bw.pointsWorld.length < 2) continue;
    const lim = bw.halfW + 0.5;
    const seg = distToPolyline(x, z, bw.pointsWorld, lim);
    if (seg.dist <= lim) {
      return { onBridge: true, kind: 'boardwalk', deckY: bw.deckY, t: seg.t, dist: seg.dist };
    }
  }
  return { onBridge: false, kind: null, deckY: 0, t: 0, dist: Infinity };
}

export function isOnHighway() { return false; }

export function isOnSwampAccessRoad(x, z) {
  if (SWAMP_ACCESS_ROAD.pointsWorld.length < 2) return false;
  const lim = SWAMP_ACCESS_ROAD.width * 0.55;
  return distToPolyline(x, z, SWAMP_ACCESS_ROAD.pointsWorld, lim).dist <= lim;
}

export function isOnIslandApproachRoad(x, z) {
  if (ISLAND_APPROACH_ROAD.pointsWorld.length < 2) return false;
  const lim = ISLAND_APPROACH_ROAD.width * 0.55;
  return distToPolyline(x, z, ISLAND_APPROACH_ROAD.pointsWorld, lim).dist <= lim;
}

export function isOnIslandLoopRoad(x, z) {
  if (ISLAND_LOOP_ROAD.pointsWorld.length < 2) return false;
  const lim = ISLAND_LOOP_ROAD.width * 0.55;
  return distToPolyline(x, z, ISLAND_LOOP_ROAD.pointsWorld, lim).dist <= lim;
}

export function isOnSwampMudTrack(x, z) {
  for (let i = 0; i < SWAMP_MUD_TRACKS.length; i++) {
    const mt = SWAMP_MUD_TRACKS[i];
    const lim = mt.halfW + 0.8;
    if (mt.pointsWorld.length >= 2 && distToPolyline(x, z, mt.pointsWorld, lim).dist <= lim) {
      return true;
    }
  }
  return false;
}

export function isOnConnectorRoad(x, z) {
  if (AIRPORT_MAIN_ROAD.pointsWorld.length >= 2) {
    const lim = AIRPORT_MAIN_ROAD.width * 0.55;
    if (distToPolyline(x, z, AIRPORT_MAIN_ROAD.pointsWorld, lim).dist <= lim) return true;
  }
  if (isOnSwampAccessRoad(x, z)) return true;
  if (isOnIslandApproachRoad(x, z)) return true;
  if (isOnIslandLoopRoad(x, z)) return true;
  return false;
}
export function isOnMountainRoad(x, z) {
  const lim = MOUNTAIN_CONFIG.roadWidth / 2 + MOUNTAIN_CONFIG.shoulderWidth;
  if (MOUNTAIN_ROAD_PTS.length >= 2 && distToPolyline(x, z, MOUNTAIN_ROAD_PTS, lim).dist <= lim) {
    return true;
  }
  if (MOUNTAIN_WEST_DESCENT_PTS.length >= 2 && distToPolyline(x, z, MOUNTAIN_WEST_DESCENT_PTS, lim).dist <= lim) {
    return true;
  }
  return false;
}
export function isOnVillageRoad(x, z) {
  return isOnMountainRoad(x, z);
}
export function isOnCityStreet(x, z) {
  // Check all 7 named city streets (including Zentrale Hauptachse diagonal NE extension)
  if (x >= 600 && x <= 2070 && z >= 1690 && z <= 2700 && CITY_GRID.streets) {
    for (let i = 0; i < CITY_GRID.streets.length; i++) {
      const st = CITY_GRID.streets[i];
      if (distToPolyline(x, z, st.pointsWorld, st.halfW).dist <= st.halfW) return true;
    }
  }
  return false;
}
export function isOnPortQuay(x, z) {
  return x >= PORT_AREA.xMin && x <= PORT_AREA.xMax && z >= PORT_AREA.zMin && z <= PORT_AREA.zMax;
}
export function isOnForestTrail(x, z) {
  return isOnSwampMudTrack(x, z);
}
export function isOnAirportTarmac(x, z) {
  // Exact Apron rectangle (start [2100, 2750] to end [2720, 3030])
  const ab = RUNWAY.apronBounds;
  if (ab && x >= ab.minX && x <= ab.maxX && z >= ab.minZ && z <= ab.maxZ) return true;
  const rx = x - RUNWAY.x1;
  const rz = z - RUNWAY.z1;
  const along = rx * RUNWAY_DIR_X + rz * RUNWAY_DIR_Z;
  const side = rx * RUNWAY_PERP_X + rz * RUNWAY_PERP_Z;
  if (along >= -30 && along <= RUNWAY_LENGTH + 30 && Math.abs(side) <= RUNWAY.halfW + 8) return true;
  // Parallel Taxiway (W=22m) & connecting taxiways on SW side
  if (along >= 100 && along <= RUNWAY_LENGTH - 100 && side >= 55 && side <= 105) return true;
  if (side >= 0 && side <= 95 && (Math.abs(along - 220) <= 18 || Math.abs(along - 580) <= 18 || Math.abs(along - 940) <= 18)) return true;
  return false;
}
export function isInCityBounds(x, z) {
  const b = CITY_GRID.bounds;
  return x >= b.xMin && x <= b.xMax && z >= b.zMin && z <= b.zMax;
}
export function getMudFactor(x, z) {
  const py = WORLD_SIZE - z;
  if (x < 600 || x > 1800 || py < 200 || py > 1350) return 0;
  if (isOnSwampMudTrack(x, z)) return 0.72;
  const f = getLakeDepthFactor(x, z);
  return f > 0.02 && f < 0.42 ? (0.42 - f) * 1.8 : 0;
}

// ============================================================================
// Deterministic Base Terrain Heightmap (0..4200 m) + Zones 1-6
// Sea level: Y = 0 m | Seabed down to Y = -25 m
// getRawTerrainHeight() keeps river/swamp depressed beneath bridges & boardwalks;
// getTerrainHeight() lifts vehicles & players cleanly onto bridge/boardwalk decks.
// ============================================================================
export function getRawTerrainHeight(x, z) {
  if (isOnPortQuay(x, z)) return HARBOR_CONFIG.height ?? 2.6;
  if (isInCityBounds(x, z)) return CITY_GRID.height;
  if (isOnAirportTarmac(x, z)) return RUNWAY.elevation;

  const { margin, islandId } = getIslandMask(x, z);
  if (margin <= -180) return SEABED_DEPTH;

  let baseH = 2.6;
  if (margin < 0) {
    const u = Math.min(1, -margin / 180);
    baseH = SEABED_DEPTH * (u * u * (3 - 2 * u));
  } else if (margin < 95) {
    const u = margin / 95;
    baseH = 2.6 * Math.sqrt(u);
  }

  if (islandId === 'small') {
    const gentle =
      Math.max(0, Math.min(1, (margin - 45) / 110)) *
      (2.8 + Math.sin(x * 0.005) * Math.cos(z * 0.005) * 1.4);
    // Smoothly elevate island bridge landing around (3180, 640) toward Y = 8m
    const brEndDist = Math.hypot(x - MAIN_BRIDGE.x2, z - MAIN_BRIDGE.z2);
    const brEndLift = brEndDist < 90 ? (1 - brEndDist / 90) * (1 - brEndDist / 90) * 3.0 : 0;
    return baseH + gentle + brEndLift;
  }

  if (islandId === 'islet') {
    const mound = Math.max(0, Math.min(1, margin / 65)) * 5.5;
    return baseH + mound;
  }

  // SW Swamp & River Basin depression (water surface at Y = 0 m, riverbed down to -3.8 m)
  const lakeF = getLakeDepthFactor(x, z);
  const lakeDrop = lakeF > 0 ? -lakeF * 5.6 : 0;

  // Zone 1: NW Mountain Massif (#01 Summit at X:1050, PlanZ:3520, Y=410m; #03 Lodge Y~290m)
  let mountainH = 0;
  const mdx = x - MOUNTAIN_PEAK.x;
  const mdz = z - MOUNTAIN_PEAK.z;
  const mDist = Math.hypot(mdx, mdz);
  if (mDist < MOUNTAIN_PEAK.radius && margin > 10) {
    const t = 1 - mDist / MOUNTAIN_PEAK.radius;
    const ridge =
      Math.sin(x * 0.013 + z * 0.009) * 18 +
      Math.cos(x * 0.021 - z * 0.018) * 10 +
      Math.sin(Math.atan2(mdz, mdx) * 5) * 12;
    const smoothCone = Math.pow(t, 1.18) * (MOUNTAIN_PEAK.height - baseH);
    const rawMtn = smoothCone + ridge * t * t;
    const roadSeg = MOUNTAIN_ROAD_PTS.length >= 2 ? distToPolyline(x, z, MOUNTAIN_ROAD_PTS, 26) : { dist: Infinity };
    const westSeg = MOUNTAIN_WEST_DESCENT_PTS.length >= 2 ? distToPolyline(x, z, MOUNTAIN_WEST_DESCENT_PTS, 26) : { dist: Infinity };
    const minRoadDist = Math.min(roadSeg.dist, westSeg.dist);
    if (minRoadDist < 24) {
      const blend = Math.max(0, Math.min(1, (minRoadDist - 8) / 16));
      mountainH = Math.max(0, smoothCone * (1 - blend) + rawMtn * blend);
    } else {
      mountainH = Math.max(0, rawMtn);
    }
  }

  // Zone 4: #24 East Lighthouse Cliff elevation (~14m headland)
  let lhH = 0;
  const lDist = Math.hypot(x - LIGHTHOUSE_LOC.x, z - LIGHTHOUSE_LOC.z);
  if (lDist < 150 && margin > 10) {
    const lt = 1 - lDist / 150;
    lhH = lt * lt * 13.5;
  }

  // Zone 6: Mainland Bridge Abutment Ramp lifting terrain gently toward #41 Start (Y = 12m)
  let brRampH = 0;
  const brStartDist = Math.hypot(x - MAIN_BRIDGE.x1, z - MAIN_BRIDGE.z1);
  if (brStartDist < 130 && margin > 0) {
    const bt = 1 - brStartDist / 130;
    brRampH = bt * bt * ((MAIN_BRIDGE.yStart ?? 12) - baseH);
  }

  // Gentle natural terrain undulation on flat grasslands
  let rollH = 0;
  if (margin > 60 && lakeF < 0.05 && mountainH < 2 && lhH < 0.5 && brRampH < 0.5 && !isOnConnectorRoad(x, z)) {
    rollH = Math.sin(x * 0.0035) * Math.cos(z * 0.0035) * 1.6;
  }

  return baseH + mountainH + lhH + brRampH + rollH + lakeDrop;
}

export function getTerrainHeight(x, z) {
  const rawH = getRawTerrainHeight(x, z);
  const mb = getMainBridgeInfo(x, z);
  if (mb.onBridge) return Math.max(rawH, mb.deckY);
  const br = getWoodenBridgeInfo(x, z);
  if (br.onBridge) return Math.max(rawH, br.deckY);
  return rawH;
}

export function getWaterDepth(x, z) {
  const h = getTerrainHeight(x, z);
  return Math.max(0, WATER_LEVEL - h);
}

export function getSurfaceInfo(x, z) {
  const mb = getMainBridgeInfo(x, z);
  if (mb.onBridge) {
    return {
      biomeKey: 'city',
      badgeColor: '#0284c7',
      surfaceKey: 'cityAsphalt',
      grip: 1.0,
      lateralGrip: 0.92,
      drag: 0.0,
      maxSpeedMult: 1.08,
      isMud: false,
      isSand: false,
      waterDepth: 0,
    };
  }
  const br = getWoodenBridgeInfo(x, z);
  if (br.onBridge) {
    const isMainSwampBridge = br.kind === 'swampland_bridge';
    return {
      biomeKey: 'mudForest',
      badgeColor: isMainSwampBridge ? '#475569' : '#92400e',
      surfaceKey: isMainSwampBridge ? 'cityAsphalt' : 'wood',
      grip: isMainSwampBridge ? 0.98 : 0.93,
      lateralGrip: isMainSwampBridge ? 0.9 : 0.85,
      drag: isMainSwampBridge ? 0.01 : 0.04,
      maxSpeedMult: isMainSwampBridge ? 1.02 : 0.94,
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
      maxSpeedMult: 1.15,
      isMud: false,
      isSand: false,
      waterDepth: 0,
    };
  }
  if (isOnCityStreet(x, z) || isOnConnectorRoad(x, z)) {
    return {
      biomeKey: 'city',
      badgeColor: '#6366f1',
      surfaceKey: 'cityAsphalt',
      grip: 1.0,
      lateralGrip: 0.92,
      drag: 0.0,
      maxSpeedMult: 1.05,
      isMud: false,
      isSand: false,
      waterDepth: 0,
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
  if (isOnMountainRoad(x, z)) {
    return {
      biomeKey: 'city',
      badgeColor: '#64748b',
      surfaceKey: 'cityAsphalt',
      grip: 0.98,
      lateralGrip: 0.9,
      drag: 0.01,
      maxSpeedMult: 1.0,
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

  const { margin } = getIslandMask(x, z);
  if (margin < 55) {
    return {
      biomeKey: 'ocean',
      badgeColor: '#eab308',
      surfaceKey: 'beach',
      grip: 0.84,
      lateralGrip: 0.66,
      drag: 0.14,
      maxSpeedMult: 0.88,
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
      grip: 0.48,
      lateralGrip: 0.52,
      drag: 0.58,
      maxSpeedMult: 0.48,
      isMud: true,
      isSand: false,
      waterDepth: 0,
    };
  }

  return {
    biomeKey: 'forest',
    badgeColor: '#15803d',
    surfaceKey: 'grass',
    grip: 0.9,
    lateralGrip: 0.84,
    drag: 0.08,
    maxSpeedMult: 0.96,
    isMud: false,
    isSand: false,
    waterDepth: 0,
  };
}

// Respawn safely on central grassland in base-terrain mode
export function findNearestRoadSpawn() {
  return { x: MAP_METRICS.playerSpawn.x, z: MAP_METRICS.playerSpawn.z, yaw: 0 };
}

// ============================================================================
// Static Colliders & Exact World Boundary Collisions at 0m and 4200m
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

const COL_CELL = 64;
const COL_GRID_DIM = Math.ceil(WORLD_SIZE / COL_CELL) + 2;
let _colGridBoxes = null;
let _colGridOBoxes = null;
let _colGridCircles = null;
let _colGridSig = '';
let _colStamp = 0;

function ensureCollisionGrid() {
  const sig = `${boxColliders.length}:${orientedBoxColliders.length}:${circleColliders.length}`;
  if (_colGridSig === sig && _colGridBoxes) return;
  _colGridSig = sig;
  _colGridBoxes = new Map();
  _colGridOBoxes = new Map();
  _colGridCircles = new Map();

  const insert = (map, minX, maxX, minZ, maxZ, obj) => {
    const cx0 = Math.max(0, Math.floor(minX / COL_CELL));
    const cx1 = Math.min(COL_GRID_DIM - 1, Math.floor(maxX / COL_CELL));
    const cz0 = Math.max(0, Math.floor(minZ / COL_CELL));
    const cz1 = Math.min(COL_GRID_DIM - 1, Math.floor(maxZ / COL_CELL));
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const key = cx * COL_GRID_DIM + cz;
        let bucket = map.get(key);
        if (!bucket) {
          bucket = [];
          map.set(key, bucket);
        }
        bucket.push(obj);
      }
    }
  };

  for (let i = 0; i < boxColliders.length; i++) {
    const b = boxColliders[i];
    insert(_colGridBoxes, b.minX, b.maxX, b.minZ, b.maxZ, b);
  }
  for (let i = 0; i < orientedBoxColliders.length; i++) {
    const ob = orientedBoxColliders[i];
    const ex = Math.abs(ob.halfW * ob.cosInv) + Math.abs(ob.halfD * ob.sinInv);
    const ez = Math.abs(ob.halfW * ob.sinInv) + Math.abs(ob.halfD * ob.cosInv);
    insert(_colGridOBoxes, ob.cx - ex, ob.cx + ex, ob.cz - ez, ob.cz + ez, ob);
  }
  for (let i = 0; i < circleColliders.length; i++) {
    const c = circleColliders[i];
    insert(_colGridCircles, c.x - c.r, c.x + c.r, c.z - c.r, c.z + c.r, c);
  }
}

export function resolveCollisions(pos, radius) {
  let hit = false;
  // Exact 0m .. 4200m world collision boundaries
  const minBound = radius;
  const maxBound = WORLD_SIZE - radius;
  if (pos.x < minBound) { pos.x = minBound; hit = true; }
  if (pos.x > maxBound) { pos.x = maxBound; hit = true; }
  if (pos.z < minBound) { pos.z = minBound; hit = true; }
  if (pos.z > maxBound) { pos.z = maxBound; hit = true; }

  ensureCollisionGrid();
  const stamp = ++_colStamp;
  const rSq = radius * radius;
  const cx0 = Math.max(0, Math.floor((pos.x - radius) / COL_CELL));
  const cx1 = Math.min(COL_GRID_DIM - 1, Math.floor((pos.x + radius) / COL_CELL));
  const cz0 = Math.max(0, Math.floor((pos.z - radius) / COL_CELL));
  const cz1 = Math.min(COL_GRID_DIM - 1, Math.floor((pos.z + radius) / COL_CELL));

  for (let cx = cx0; cx <= cx1; cx++) {
    for (let cz = cz0; cz <= cz1; cz++) {
      const key = cx * COL_GRID_DIM + cz;

      const bList = _colGridBoxes.get(key);
      if (bList) {
        for (let i = 0; i < bList.length; i++) {
          const b = bList[i];
          if (b._s === stamp) continue;
          b._s = stamp;
          const closestX = Math.max(b.minX, Math.min(pos.x, b.maxX));
          const closestZ = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
          const dx = pos.x - closestX;
          const dz = pos.z - closestZ;
          const distSq = dx * dx + dz * dz;
          if (distSq < rSq) {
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
      }

      const obList = _colGridOBoxes.get(key);
      if (obList) {
        for (let i = 0; i < obList.length; i++) {
          const ob = obList[i];
          if (ob._s === stamp) continue;
          ob._s = stamp;
          const relX = pos.x - ob.cx;
          const relZ = pos.z - ob.cz;
          const lx = relX * ob.cos - relZ * ob.sin;
          const lz = relX * ob.sin + relZ * ob.cos;
          const closestX = Math.max(-ob.halfW, Math.min(lx, ob.halfW));
          const closestZ = Math.max(-ob.halfD, Math.min(lz, ob.halfD));
          const dx = lx - closestX;
          const dz = lz - closestZ;
          const distSq = dx * dx + dz * dz;
          if (distSq < rSq) {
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
            pos.x += pushX * ob.cosInv - pushZ * ob.sinInv;
            pos.z += pushX * ob.sinInv + pushZ * ob.cosInv;
          }
        }
      }

      const cList = _colGridCircles.get(key);
      if (cList) {
        for (let i = 0; i < cList.length; i++) {
          const c = cList[i];
          if (c._s === stamp) continue;
          c._s = stamp;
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
      }
    }
  }

  return hit;
}
