// ============================================================================
// Central Map Configuration Loader (backed by ./map_config.json)
// Global Coordinate System:
//   - Blueprint X: 0 m (West)  -> 4200 m (East)
//   - Blueprint Z (Plan Y): 0 m (South) -> 4200 m (North)
//   - Three.js World: x = Plan X, z = 4200 - Plan Z (1 unit = 1 meter), Y = Elevation (m)
// ============================================================================
import rawConfig from './map_config.json';

export const MAP_CONFIG = rawConfig;
export const EMPTY_BASE_TERRAIN = Boolean(rawConfig.meta.emptyBaseTerrain);

export function xyToWorld(x, y) {
  return { x, z: rawConfig.meta.length - y };
}

export function worldToXY(wx, wz) {
  return { x: wx, y: rawConfig.meta.length - wz };
}

// Convert blueprint rectangular object (start/end/corners) to exact Three.js world bounds
export function rectToWorldBounds(obj) {
  let minX, maxX, minPlanZ, maxPlanZ;
  if (obj.start && obj.end) {
    minX = Math.min(obj.start[0], obj.end[0]);
    maxX = Math.max(obj.start[0], obj.end[0]);
    minPlanZ = Math.min(obj.start[1], obj.end[1]);
    maxPlanZ = Math.max(obj.start[1], obj.end[1]);
  } else {
    const w = obj.width || 0;
    const l = obj.length || 0;
    minX = obj.x - w / 2;
    maxX = obj.x + w / 2;
    minPlanZ = obj.y - l / 2;
    maxPlanZ = obj.y + l / 2;
  }
  const wMinZ = rawConfig.meta.length - maxPlanZ;
  const wMaxZ = rawConfig.meta.length - minPlanZ;
  return {
    minX,
    maxX,
    minZ: wMinZ,
    maxZ: wMaxZ,
    cx: (minX + maxX) / 2,
    cz: (wMinZ + wMaxZ) / 2,
    width: maxX - minX,
    length: wMaxZ - wMinZ,
    cornersWorld: {
      NW: [minX, wMinZ],
      NO: [maxX, wMinZ],
      SO: [maxX, wMaxZ],
      SW: [minX, wMaxZ],
    },
  };
}

const toWorldPts = (ptsXY = []) =>
  ptsXY.map(([px, py]) => {
    const w = xyToWorld(px, py);
    return [w.x, w.z];
  });

const toWorldWaypoints3D = (waypointsXZY = []) =>
  waypointsXZY.map(([px, pz, py = 0]) => {
    const w = xyToWorld(px, pz);
    return [w.x, w.z, py];
  });

const enrichObject = (o) => {
  const bounds = rectToWorldBounds(o);
  return {
    ...o,
    width: o.width ?? bounds.width,
    length: o.length ?? bounds.length,
    worldX: bounds.cx,
    worldZ: bounds.cz,
    worldBounds: bounds,
  };
};

export const MAP_METRICS = {
  worldSize: rawConfig.meta.worldSize,
  halfWorld: rawConfig.meta.worldSize / 2,
  diagonal: rawConfig.meta.diagonal,
  waterLevel: rawConfig.meta.waterLevel ?? 0,
  seabedDepth: rawConfig.meta.seabedDepth ?? -25,
  gridSpacing: rawConfig.meta.gridSpacing,
  bounds: rawConfig.meta.bounds,
  playerSpawn: xyToWorld(rawConfig.meta.playerSpawn.x, rawConfig.meta.playerSpawn.y),
};

export const MAIN_ISLAND_COASTLINE_XY = rawConfig.meta.mainIslandCoastline || [];
export const MAIN_ISLAND_COASTLINE_WORLD = toWorldPts(MAIN_ISLAND_COASTLINE_XY);

// Extract zones from map_config.json
const mtnZone = rawConfig.zones.find((z) => z.id === 'zone_1_mountain_nw');
const portZone = rawConfig.zones.find((z) => z.id === 'zone_2_industrial_port');
const cityZone = rawConfig.zones.find((z) => z.id === 'zone_3_urban_center');
const airZone = rawConfig.zones.find((z) => z.id === 'zone_4_airport');
const swampZone = rawConfig.zones.find((z) => z.id === 'zone_5_swamp_sw');
const islandZone = rawConfig.zones.find((z) => z.id === 'zone_6_island_se');

// ============================================================================
// ZONE 1: BERG & GEBIRGE
// ============================================================================
const mtnPeakW = xyToWorld(mtnZone.peak.x, mtnZone.peak.y);
const mtnSerp3D = toWorldWaypoints3D(mtnZone.switchbackRoad?.waypointsXZY || []);
const mtnWest3D = toWorldWaypoints3D(mtnZone.westDescentRoad?.waypointsXZY || []);

export const MOUNTAIN_CONFIG = {
  x: mtnPeakW.x,
  z: mtnPeakW.z,
  planX: mtnZone.peak.x,
  planY: mtnZone.peak.y,
  radius: mtnZone.peak.radius,
  height: mtnZone.peak.height,
  boundsXY: { xMin: mtnZone.x, xMax: mtnZone.x + mtnZone.width, yMin: mtnZone.y, yMax: mtnZone.y + mtnZone.length },
  instancingBoundsXY: mtnZone.instancingBounds || { xMin: 250, xMax: 1350, yMin: 2750, yMax: 3950 },
  roadWidth: mtnZone.switchbackRoad?.width ?? 8,
  shoulderWidth: mtnZone.switchbackRoad?.shoulderWidth ?? 1.8,
  serpentinePts: mtnSerp3D.map(([wx, wz]) => [wx, wz]),
  serpentineWaypoints: mtnSerp3D,
  westDescentWidth: mtnZone.westDescentRoad?.width ?? 8,
  westDescentPts: mtnWest3D.map(([wx, wz]) => [wx, wz]),
  westDescentWaypoints: mtnWest3D,
};

export const ZONE1_OBJECTS = (rawConfig.objects || [])
  .filter((o) => o.zone === 'zone_1_mountain_nw')
  .map(enrichObject);

// ============================================================================
// ZONE 2: HAFEN & INDUSTRIE
// ============================================================================
const qb = portZone.quayBounds;
export const ZONE2_OBJECTS = (rawConfig.objects || [])
  .filter((o) => o.zone === 'zone_2_industrial_port')
  .map(enrichObject);

const cyBounds = rectToWorldBounds(portZone.containerYard);
export const HARBOR_CONFIG = {
  area: {
    xMin: qb.xMin,
    xMax: qb.xMax,
    zMin: rawConfig.meta.length - qb.yMax,
    zMax: rawConfig.meta.length - qb.yMin,
  },
  height: portZone.height ?? 2.6,
  quayWalls: (portZone.quayWalls || []).map((qw) => ({
    id: qw.id,
    name: qw.name,
    width: qw.width || 6,
    pointsWorld: toWorldWaypoints3D(qw.waypointsXZY).map(([wx, wz]) => [wx, wz]),
    waypointsWorld: toWorldWaypoints3D(qw.waypointsXZY),
  })),
  berths: {
    mainPierLength: portZone.berths.mainPierLength,
    ships: (portZone.berths.ships || []).map((b) => {
      const w = xyToWorld(b.x, b.y);
      return {
        id: b.id,
        name: b.name,
        x: w.x,
        z: w.z,
        length: b.length,
        width: b.width,
        orientation: b.orientation || 'NS',
      };
    }),
  },
  containerYard: {
    x: cyBounds.cx,
    z: cyBounds.cz,
    minX: cyBounds.minX,
    maxX: cyBounds.maxX,
    minZ: cyBounds.minZ,
    maxZ: cyBounds.maxZ,
    width: cyBounds.width,
    length: cyBounds.length,
  },
  cranes: (portZone.cranes || []).map((c) => {
    const w = xyToWorld(c.x, c.y);
    return { id: c.id, x: w.x, z: w.z };
  }),
};

// ============================================================================
// ZONE 3: STADT / URBAN CENTER
// ============================================================================
const cgb = cityZone.gridBounds;
const cfb = cityZone.fillBounds || { xMin: 680, xMax: 1620, yMin: 1540, yMax: 2440 };
export const ZONE3_OBJECTS = (rawConfig.objects || [])
  .filter((o) => o.zone === 'zone_3_urban_center')
  .map(enrichObject);

export const CITY_STREETS_LIST = (cityZone.streets || []).map((st) => ({
  id: st.id,
  name: st.name,
  width: st.width,
  halfW: st.width / 2,
  pointsWorld: toWorldWaypoints3D(st.waypointsXZY).map(([wx, wz]) => [wx, wz]),
  waypointsWorld: toWorldWaypoints3D(st.waypointsXZY),
}));

export const CITY_GRID = {
  streetsX: cityZone.streetsX,
  streetsZ: cityZone.streetsY.map((py) => rawConfig.meta.length - py).sort((a, b) => a - b),
  boulevardZ: rawConfig.meta.length - cityZone.boulevardY,
  streetHalfW: (cityZone.streetWidth || 18) / 2,
  boulevardHalfW: (cityZone.boulevardWidth || 22) / 2,
  height: cityZone.height ?? 3.0,
  streets: CITY_STREETS_LIST,
  bounds: {
    xMin: cgb.xMin - 15,
    xMax: cgb.xMax + 15,
    zMin: rawConfig.meta.length - cgb.yMax - 15,
    zMax: rawConfig.meta.length - cgb.yMin + 15,
  },
  fillBounds: {
    xMin: cfb.xMin,
    xMax: cfb.xMax,
    zMin: rawConfig.meta.length - cfb.yMax,
    zMax: rawConfig.meta.length - cfb.yMin,
  },
};

export const BUILDING_TYPES = (cityZone.buildingTypes || []).map((b) => ({
  id: b.id,
  name: b.name,
  w: b.width,
  d: b.length,
  h: b.height,
  wallColor: parseInt(b.wallColor.replace('#', ''), 16),
  roofColor: parseInt(b.roofColor.replace('#', ''), 16),
  roofStyle: b.roofStyle,
  windowColor: parseInt(b.windowColor.replace('#', ''), 16),
}));

export const ENTERABLE_BUILDINGS = ZONE3_OBJECTS.filter((o) => o.enterable).map((o) => ({
  id: o.id,
  name: o.name,
  theme: o.theme,
  x: o.worldX,
  z: o.worldZ,
  w: o.width,
  d: o.length,
  h: o.height,
  worldBounds: o.worldBounds,
  rotY: 0,
}));

const objById = (id) => ZONE3_OBJECTS.find((o) => o.id === id);
const hospObj = objById('#10');
const polObj = objById('#11');
const fireObj = objById('#12');
const dealObj = objById('#13');
const hospHeliW = hospObj.helipad ? xyToWorld(hospObj.helipad.x, hospObj.helipad.y) : { x: hospObj.worldX + 22, z: hospObj.worldZ };

export const SPECIAL_BUILDINGS = {
  hospital: {
    id: '#10',
    x: hospObj.worldX,
    z: hospObj.worldZ,
    w: hospObj.width,
    d: hospObj.length,
    h: hospObj.height,
    helipadX: hospHeliW.x,
    helipadZ: hospHeliW.z,
    worldBounds: hospObj.worldBounds,
  },
  police: {
    id: '#11',
    x: polObj.worldX,
    z: polObj.worldZ,
    w: polObj.width,
    d: polObj.length,
    h: polObj.height,
    padX: polObj.worldX + 42,
    padZ: polObj.worldZ,
    towDropX: polObj.worldX + 42,
    towDropZ: polObj.worldZ + 25,
    worldBounds: polObj.worldBounds,
  },
  fireStation: {
    id: '#12',
    x: fireObj.worldX,
    z: fireObj.worldZ,
    w: fireObj.width,
    d: fireObj.length,
    h: fireObj.height,
    worldBounds: fireObj.worldBounds,
  },
  dealership: {
    id: '#13',
    x: dealObj.worldX,
    z: dealObj.worldZ,
    w: dealObj.width,
    d: dealObj.length,
    h: dealObj.height,
    padX: dealObj.worldX,
    padZ: dealObj.worldZ + 34,
    spawnX: dealObj.worldX,
    spawnZ: dealObj.worldZ + 44,
    worldBounds: dealObj.worldBounds,
  },
};

// Active Workshops (#W1, #W2 in Zone 3 + #W3 in Zone 2 + #W5 in Zone 6)
export const WORKSHOPS = (rawConfig.objects || [])
  .filter((o) => o.type === 'workshop')
  .map((o) => {
    const eo = enrichObject(o);
    return {
      id: eo.id,
      garageId: eo.garageId || eo.id,
      name: eo.name,
      x: eo.worldX,
      z: eo.worldZ,
      w: eo.width,
      d: eo.length,
      h: eo.height,
      worldBounds: eo.worldBounds,
      yaw: 0,
    };
  });

// ============================================================================
// ZONE 4: FLUGHAFEN & LEUCHTTURM
// ============================================================================
const rw = airZone.runway;
const rwStart = xyToWorld(rw.x1, rw.y1);
const rwMid = xyToWorld(rw.midX ?? (rw.x1 + rw.x2) / 2, rw.midY ?? (rw.y1 + rw.y2) / 2);
const rwEnd = xyToWorld(rw.x2, rw.y2);
const apronBounds = airZone.apron ? rectToWorldBounds(airZone.apron) : null;

export const ZONE4_OBJECTS = (rawConfig.objects || [])
  .filter((o) => o.zone === 'zone_4_airport')
  .map(enrichObject);

export const RUNWAY_CONFIG = {
  name: rw.name,
  x1: rwStart.x,
  z1: rwStart.z,
  midX: rwMid.x,
  midZ: rwMid.z,
  x2: rwEnd.x,
  z2: rwEnd.z,
  halfW: rw.width / 2,
  taxiwayWidth: rw.taxiwayWidth || 22,
  apronWidth: rw.apronWidth || 280,
  apronLength: rw.apronLength || 620,
  apronBounds,
  elevation: airZone.height ?? 3.1,
  xMin: Math.min(rwStart.x, rwEnd.x),
  xMax: Math.max(rwStart.x, rwEnd.x),
  zCenter: (rwStart.z + rwEnd.z) / 2,
};

export const AIRPORT_MAIN_ROAD = {
  width: airZone.mainRoadToCity.width || 16,
  pointsWorld: toWorldPts(airZone.mainRoadToCity.pointsXY || []),
  waypointsWorld: toWorldWaypoints3D(airZone.mainRoadToCity.waypointsXZY || []),
};

const airById = (id) => ZONE4_OBJECTS.find((o) => o.id === id);
const lhObj = airById('#24');
export const AIRPORT_LANDMARKS = {
  terminal: airById('#20'),
  controlTower: airById('#21'),
  mainHangar: airById('#22'),
  secondaryHangar: airById('#23'),
  radioTower: { x: 2470, z: rawConfig.meta.length - 3520 },
  lighthouse: {
    x: lhObj.worldX,
    z: lhObj.worldZ,
    w: lhObj.width,
    d: lhObj.length,
    h: lhObj.height,
    worldBounds: lhObj.worldBounds,
  },
};

// ============================================================================
// ZONE 5: SUMPF & FEUCHTGEBIET
// ============================================================================
export const SWAMP_CONFIG = {
  boundsXY: { xMin: swampZone.x, xMax: swampZone.x + swampZone.width, yMin: swampZone.y, yMax: swampZone.y + swampZone.length },
  basins: swampZone.basins.map((b) => {
    const w = xyToWorld(b.x, b.y);
    return { x: w.x, z: w.z, rx: b.rx, rz: b.ry, depth: b.depth };
  }),
  riverPath: toWorldPts(swampZone.riverPath),
  riverWidth: swampZone.riverWidth,
  estuary: {
    id: swampZone.estuary?.id || '#32',
    name: swampZone.estuary?.name || 'Fluss & Mündung #32',
    width: swampZone.estuary?.width || 110,
    pointsWorld: toWorldPts(swampZone.estuary?.pointsXY),
  },
};

const swBridgeRaw = swampZone.swamplandBridge;
const swBr1 = xyToWorld(swBridgeRaw.x1, swBridgeRaw.y1);
const swBr2 = xyToWorld(swBridgeRaw.x2, swBridgeRaw.y2);
export const SWAMP_BRIDGE = {
  id: swBridgeRaw.id,
  name: swBridgeRaw.name,
  x1: swBr1.x,
  z1: swBr1.z,
  x2: swBr2.x,
  z2: swBr2.z,
  width: swBridgeRaw.width || 12,
  halfW: (swBridgeRaw.width || 12) / 2,
  deckY: swBridgeRaw.deckY ?? 3.2,
  worldBounds: rectToWorldBounds(swBridgeRaw),
};

export const SWAMP_ACCESS_ROAD = {
  name: swampZone.accessRoadToCity.name,
  width: swampZone.accessRoadToCity.width || 14,
  pointsWorld: toWorldPts(swampZone.accessRoadToCity.pointsXY),
};

export const SWAMP_BOARDWALKS = (swampZone.boardwalks || []).map((bw) => ({
  id: bw.id,
  name: bw.name,
  width: bw.width || 5.0,
  halfW: (bw.width || 5.0) / 2,
  deckY: bw.deckY ?? 1.6,
  pointsWorld: toWorldPts(bw.pointsXY),
}));

export const SWAMP_MUD_TRACKS = (swampZone.mudTracks || []).map((mt) => ({
  name: mt.name,
  width: mt.width || 8,
  halfW: (mt.width || 8) / 2,
  pointsWorld: toWorldPts(mt.pointsXY),
}));

export const ZONE5_OBJECTS = (rawConfig.objects || [])
  .filter((o) => o.zone === 'zone_5_swamp_sw')
  .map((o) => {
    const eo = enrichObject(o);
    if (o.pierEnd) {
      const pe = xyToWorld(o.pierEnd[0], o.pierEnd[1]);
      eo.pierEndWorld = { x: pe.x, z: pe.z };
    }
    return eo;
  });

// ============================================================================
// ZONE 6: INSEL & HAUPTBRÜCKE
// ============================================================================
const islCenterW = xyToWorld(islandZone.cx, islandZone.cy);
export const RESORT_ISLAND_CONFIG = {
  boundsXY: { xMin: islandZone.x, xMax: islandZone.x + islandZone.width, yMin: islandZone.y, yMax: islandZone.y + islandZone.length },
  cx: islCenterW.x,
  cz: islCenterW.z,
  rx: islandZone.rx,
  rz: islandZone.ry,
  angle: islandZone.angle,
  roadStart: { x: islCenterW.x, z: islCenterW.z },
  roadEnd: { x: islCenterW.x, z: islCenterW.z },
  crossStart: { x: islCenterW.x, z: islCenterW.z },
  crossEnd: { x: islCenterW.x, z: islCenterW.z },
  docks: [],
};

const mbRaw = islandZone.mainBridge;
const mb1 = xyToWorld(mbRaw.x1, mbRaw.y1);
const mbMid = xyToWorld(mbRaw.midX ?? (mbRaw.x1 + mbRaw.x2) / 2, mbRaw.midY ?? (mbRaw.y1 + mbRaw.y2) / 2);
const mb2 = xyToWorld(mbRaw.x2, mbRaw.y2);
export const MAIN_BRIDGE_CONFIG = {
  id: mbRaw.id,
  name: mbRaw.name,
  x1: mb1.x,
  z1: mb1.z,
  yStart: mbRaw.yStart ?? 12,
  midX: mbMid.x,
  midZ: mbMid.z,
  yMid: mbRaw.yMid ?? 22,
  x2: mb2.x,
  z2: mb2.z,
  yEnd: mbRaw.yEnd ?? 8,
  width: mbRaw.width || 18,
  halfW: (mbRaw.width || 18) / 2,
  lanesWidth: mbRaw.lanesWidth || 14,
  sidewalkWidth: mbRaw.sidewalkWidth || 4,
  baseY: mbRaw.baseY ?? 10.0,
  archH: mbRaw.archH ?? 12.0,
  spans: mbRaw.spans || 5,
};

export const ISLAND_APPROACH_ROAD = {
  name: islandZone.mainlandApproach.name,
  width: islandZone.mainlandApproach.width || 16,
  pointsWorld: toWorldPts(islandZone.mainlandApproach.pointsXY),
  waypointsWorld: toWorldWaypoints3D(islandZone.mainlandApproach.waypointsXZY || []),
};

export const ISLAND_LOOP_ROAD = {
  name: islandZone.coastalLoopRoad.name,
  width: islandZone.coastalLoopRoad.width || 12,
  closed: Boolean(islandZone.coastalLoopRoad.closed),
  pointsWorld: toWorldPts(islandZone.coastalLoopRoad.pointsXY),
  waypointsWorld: toWorldWaypoints3D(islandZone.coastalLoopRoad.waypointsXZY || []),
};

const marRaw = islandZone.marina;
const marBounds = rectToWorldBounds(marRaw);
const pierWps = toWorldWaypoints3D(marRaw.pierWaypointsXZY || []);
export const ISLAND_MARINA = {
  id: marRaw.id,
  name: marRaw.name,
  x: marBounds.cx,
  z: marBounds.cz,
  width: marBounds.width,
  length: marBounds.length,
  worldBounds: marBounds,
  mainPierLength: marRaw.mainPierLength,
  mainPierWidth: marRaw.mainPierWidth,
  pierTarget: pierWps.length >= 2 ? { x: pierWps[1][0], z: pierWps[1][1] } : { x: marBounds.cx - marRaw.mainPierLength, z: marBounds.cz },
};

export const ISLAND_VILLAS = (islandZone.villas || []).map((v) => {
  const w = xyToWorld(v.x, v.y);
  return {
    ...v,
    worldX: w.x,
    worldZ: w.z,
    wallHex: parseInt(v.color.replace('#', ''), 16),
    roofHex: parseInt(v.roof.replace('#', ''), 16),
  };
});

export const ZONE6_OBJECTS = (rawConfig.objects || [])
  .filter((o) => o.zone === 'zone_6_island_se')
  .map(enrichObject);

export const ISLETS_CONFIG = rawConfig.islets.map((isl) => {
  const w = xyToWorld(isl.x, isl.y);
  return {
    id: isl.id,
    x: w.x,
    z: w.z,
    planX: isl.x,
    planY: isl.y,
    rx: isl.width / 2,
    rz: isl.length / 2,
    r: Math.max(isl.width, isl.length) / 2,
    height: isl.height,
  };
});

export const MAP_OBJECTS = rawConfig.objects || [];
export const ROAD_NETWORK = [];
export const MAP_POIS = [];

// Deterministic City Building Lot Generator filling all free Zone 3 blocks
// strictly inside X [680..1620], PlanZ [1540..2440] with 10 types (B1-B10) and zero overlap
export function generateCityBuildingLots(reservedRects = []) {
  const lots = [];
  const { streetsX, streetsZ, fillBounds } = CITY_GRID;
  let seed = 3030;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Construct all block intervals bounded by streets AND fillBounds (X: 680..1620, PlanZ: 1540..2440)
  const xSplits = [fillBounds.xMin, ...streetsX.filter((sx) => sx > fillBounds.xMin + 10 && sx < fillBounds.xMax - 10), fillBounds.xMax];
  const zSplits = [fillBounds.zMin, ...streetsZ.filter((sz) => sz > fillBounds.zMin + 10 && sz < fillBounds.zMax - 10), fillBounds.zMax];

  for (let ix = 0; ix < xSplits.length - 1; ix++) {
    const rawX0 = xSplits[ix];
    const rawX1 = xSplits[ix + 1];
    const padLeft = streetsX.includes(rawX0) ? 18 : 6;
    const padRight = streetsX.includes(rawX1) ? 18 : 6;
    const xMin = rawX0 + padLeft;
    const xMax = rawX1 - padRight;
    if (xMax - xMin < 32) continue;

    for (let iz = 0; iz < zSplits.length - 1; iz++) {
      const rawZ0 = zSplits[iz];
      const rawZ1 = zSplits[iz + 1];
      const padTop = streetsZ.includes(rawZ0) ? 18 : 6;
      const padBot = streetsZ.includes(rawZ1) ? 18 : 6;
      const zMin = rawZ0 + padTop;
      const zMax = rawZ1 - padBot;
      if (zMax - zMin < 32) continue;

      const blockW = xMax - xMin;
      const blockD = zMax - zMin;
      const cols = Math.max(1, Math.floor(blockW / 66));
      const rows = Math.max(1, Math.floor(blockD / 62));

      for (let gx = 0; gx < cols; gx++) {
        for (let gz = 0; gz < rows; gz++) {
          const bx = xMin + ((gx + 0.5) / cols) * blockW;
          const bz = zMin + ((gz + 0.5) / rows) * blockD;

          const typeIdx = Math.floor(rand() * BUILDING_TYPES.length);
          const def = BUILDING_TYPES[typeIdx];
          const halfW = def.w / 2 + 4;
          const halfD = def.d / 2 + 4;

          // Keep strictly inside block bounds (no street or fillBounds overlap)
          if (bx - halfW < xMin || bx + halfW > xMax) continue;
          if (bz - halfD < zMin || bz + halfD > zMax) continue;

          // Avoid overlap with #10-#17 and #W1-#W2
          let blocked = false;
          for (const r of reservedRects) {
            if (Math.abs(bx - r.x) < halfW + r.w / 2 + 6 && Math.abs(bz - r.z) < halfD + r.d / 2 + 6) {
              blocked = true;
              break;
            }
          }
          if (blocked) continue;

          // Avoid overlap with previously placed lots
          for (const prev of lots) {
            const pDef = BUILDING_TYPES[prev.typeIndex];
            if (Math.abs(bx - prev.x) < halfW + pDef.w / 2 + 3 && Math.abs(bz - prev.z) < halfD + pDef.d / 2 + 3) {
              blocked = true;
              break;
            }
          }
          if (blocked) continue;

          lots.push({
            typeIndex: typeIdx,
            typeId: def.id,
            x: Math.round(bx),
            z: Math.round(bz),
            rotY: Math.floor(rand() * 4) * (Math.PI / 2),
            scaleY: 0.85 + rand() * 0.35,
          });
        }
      }
    }
  }
  return lots;
}
