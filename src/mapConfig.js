// ============================================================================
// Central Map Configuration Loader (backed by ./map_config.json)
// Global Coordinate System:
//   - Plan X: 0 m (West)  -> 4200 m (East)
//   - Plan Y: 0 m (South) -> 4200 m (North)
//   - Three.js World: x = Plan X, z = 4200 - Plan Y (1 unit = 1 meter)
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

export const MAP_METRICS = {
  worldSize: rawConfig.meta.worldSize,
  halfWorld: rawConfig.meta.worldSize / 2,
  diagonal: rawConfig.meta.diagonal,
  waterLevel: rawConfig.meta.waterLevel,
  gridSpacing: rawConfig.meta.gridSpacing,
  bounds: rawConfig.meta.bounds,
  playerSpawn: xyToWorld(rawConfig.meta.playerSpawn.x, rawConfig.meta.playerSpawn.y),
};

// Extract zones from map_config.json
const mtnZone = rawConfig.zones.find((z) => z.id === 'zone_1_mountain_nw');
const swampZone = rawConfig.zones.find((z) => z.id === 'zone_5_swamp_sw');
const islandZone = rawConfig.zones.find((z) => z.id === 'zone_6_island_se');

const mtnPeakW = xyToWorld(mtnZone.peak.x, mtnZone.peak.y);
const mtnRoadPtsWorld = (mtnZone.switchbackRoad?.pointsXY || []).map(([px, py]) => {
  const w = xyToWorld(px, py);
  return [w.x, w.z];
});
export const MOUNTAIN_CONFIG = {
  x: mtnPeakW.x,
  z: mtnPeakW.z,
  planX: mtnZone.peak.x,
  planY: mtnZone.peak.y,
  radius: mtnZone.peak.radius,
  height: mtnZone.peak.height,
  boundsXY: { xMin: mtnZone.x, xMax: mtnZone.x + mtnZone.width, yMin: mtnZone.y, yMax: mtnZone.y + mtnZone.length },
  roadWidth: mtnZone.switchbackRoad?.width ?? 8,
  shoulderWidth: mtnZone.switchbackRoad?.shoulderWidth ?? 1.8,
  serpentinePts: mtnRoadPtsWorld,
};

export const ZONE1_OBJECTS = (rawConfig.objects || [])
  .filter((o) => o.zone === 'zone_1_mountain_nw')
  .map((o) => {
    const w = xyToWorld(o.x, o.y);
    return { ...o, worldX: w.x, worldZ: w.z };
  });

export const SWAMP_CONFIG = {
  basins: swampZone.basins.map((b) => {
    const w = xyToWorld(b.x, b.y);
    return { x: w.x, z: w.z, rx: b.rx, rz: b.ry, depth: b.depth };
  }),
  riverPath: swampZone.riverPath.map(([px, py]) => {
    const w = xyToWorld(px, py);
    return [w.x, w.z];
  }),
  riverWidth: swampZone.riverWidth,
};

const islCenterW = xyToWorld(islandZone.cx, islandZone.cy);
export const RESORT_ISLAND_CONFIG = {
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

// Zone 2: Industrial Port loader from map_config.json
const portZone = rawConfig.zones.find((z) => z.id === 'zone_2_industrial_port');
const qb = portZone.quayBounds;
export const ZONE2_OBJECTS = (rawConfig.objects || [])
  .filter((o) => o.zone === 'zone_2_industrial_port')
  .map((o) => {
    const w = xyToWorld(o.x, o.y);
    return { ...o, worldX: w.x, worldZ: w.z };
  });

export const HARBOR_CONFIG = {
  area: {
    xMin: qb.xMin,
    xMax: qb.xMax,
    zMin: rawConfig.meta.length - qb.yMax,
    zMax: rawConfig.meta.length - qb.yMin,
  },
  height: portZone.height ?? 2.6,
  berths: {
    mainPierLength: portZone.berths.mainPierLength,
    ships: [portZone.berths.berth1, portZone.berths.berth2].map((b) => {
      const w = xyToWorld(b.x, b.y);
      return { x: w.x, z: w.z, length: b.length, width: b.width };
    }),
  },
  containerYard: {
    ...xyToWorld(portZone.containerYard.x, portZone.containerYard.y),
    width: portZone.containerYard.width,
    length: portZone.containerYard.length,
  },
  cranes: portZone.cranes.map((c) => {
    const w = xyToWorld(c.x, c.y);
    return { id: c.id, x: w.x, z: w.z };
  }),
};

// Active Workshops (currently #W3 Port Garage from Zone 2)
export const WORKSHOPS = (rawConfig.objects || [])
  .filter((o) => o.type === 'workshop')
  .map((o) => {
    const w = xyToWorld(o.x, o.y);
    return { id: o.id, garageId: o.garageId || o.id, name: o.name, x: w.x, z: w.z, yaw: 0 };
  });

// Empty object registries for untouched zones
export const MAP_OBJECTS = rawConfig.objects || [];
export const CITY_GRID = { streetsX: [], streetsZ: [], streetHalfW: 0, bounds: { xMin: 0, xMax: 0, zMin: 0, zMax: 0 } };
export const ROAD_NETWORK = [];
export const ENTERABLE_BUILDINGS = [];
export const BUILDING_TYPES = [];
export const MAP_POIS = [];

// Compatibility stubs for untouched modules
export const SPECIAL_BUILDINGS = {
  hospital: { id: '#10', x: 2100, z: 2100, w: 0, d: 0, h: 0 },
  police: { id: '#11', x: 2100, z: 2100, padX: 2100, padZ: 2100, towDropX: 2100, towDropZ: 2100 },
  fireStation: { id: '#12', x: 2100, z: 2100, w: 0, d: 0, h: 0 },
  dealership: { id: '#13', x: 2100, z: 2100, padX: 2100, padZ: 2100, spawnX: 2100, spawnZ: 2100 },
};
export const RUNWAY_CONFIG = { x1: 2100, z1: 2100, x2: 2100, z2: 2100, halfW: 0, elevation: 3.0, xMin: 2100, xMax: 2100, zCenter: 2100 };
export const MAIN_BRIDGE_CONFIG = { x1: 2100, z1: 2100, x2: 2100, z2: 2100, halfW: 0, baseY: 2.6, archH: 0 };
export const AIRPORT_LANDMARKS = {
  radioTower: { x: 2100, z: 2100 },
  lighthouse: { x: 2100, z: 2100 },
};
export function generateCityBuildingLots() {
  return [];
}
