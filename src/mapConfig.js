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

const toWorldPts = (ptsXY = []) =>
  ptsXY.map(([px, py]) => {
    const w = xyToWorld(px, py);
    return [w.x, w.z];
  });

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
    name: swampZone.estuary?.name || 'River Estuary',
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
  deckY: swBridgeRaw.deckY ?? 3.0,
};

export const SWAMP_ACCESS_ROAD = {
  name: swampZone.accessRoadToCity.name,
  width: swampZone.accessRoadToCity.width || 14,
  pointsWorld: toWorldPts(swampZone.accessRoadToCity.pointsXY),
};

export const SWAMP_BOARDWALKS = (swampZone.boardwalks || []).map((bw) => ({
  id: bw.id,
  name: bw.name,
  width: bw.width || 5.5,
  halfW: (bw.width || 5.5) / 2,
  deckY: bw.deckY ?? 1.4,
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
    const w = xyToWorld(o.x, o.y);
    return { ...o, worldX: w.x, worldZ: w.z };
  });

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
const mb2 = xyToWorld(mbRaw.x2, mbRaw.y2);
export const MAIN_BRIDGE_CONFIG = {
  id: mbRaw.id,
  name: mbRaw.name,
  x1: mb1.x,
  z1: mb1.z,
  x2: mb2.x,
  z2: mb2.z,
  width: mbRaw.width || 18,
  halfW: (mbRaw.width || 18) / 2,
  lanesWidth: mbRaw.lanesWidth || 14,
  sidewalkWidth: mbRaw.sidewalkWidth || 4,
  baseY: mbRaw.baseY ?? 3.0,
  archH: mbRaw.archH ?? 9.5,
  spans: mbRaw.spans || 5,
};

export const ISLAND_APPROACH_ROAD = {
  name: islandZone.mainlandApproach.name,
  width: islandZone.mainlandApproach.width || 16,
  pointsWorld: toWorldPts(islandZone.mainlandApproach.pointsXY),
};

export const ISLAND_LOOP_ROAD = {
  name: islandZone.coastalLoopRoad.name,
  width: islandZone.coastalLoopRoad.width || 12,
  closed: Boolean(islandZone.coastalLoopRoad.closed),
  pointsWorld: toWorldPts(islandZone.coastalLoopRoad.pointsXY),
};

const marRaw = islandZone.marina;
const marW = xyToWorld(marRaw.x, marRaw.y);
export const ISLAND_MARINA = {
  id: marRaw.id,
  name: marRaw.name,
  x: marW.x,
  z: marW.z,
  width: marRaw.width,
  length: marRaw.length,
  mainPierLength: marRaw.mainPierLength,
  mainPierWidth: marRaw.mainPierWidth,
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
  .map((o) => {
    const w = xyToWorld(o.x, o.y);
    return { ...o, worldX: w.x, worldZ: w.z };
  });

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

// Zone 3: Urban Center / Stadt loader from map_config.json
const cityZone = rawConfig.zones.find((z) => z.id === 'zone_3_urban_center');
const cgb = cityZone.gridBounds;
export const ZONE3_OBJECTS = (rawConfig.objects || [])
  .filter((o) => o.zone === 'zone_3_urban_center')
  .map((o) => {
    const w = xyToWorld(o.x, o.y);
    return { ...o, worldX: w.x, worldZ: w.z };
  });

export const CITY_GRID = {
  streetsX: cityZone.streetsX,
  streetsZ: cityZone.streetsY.map((py) => rawConfig.meta.length - py).sort((a, b) => a - b),
  boulevardZ: rawConfig.meta.length - cityZone.boulevardY,
  streetHalfW: (cityZone.streetWidth || 18) / 2,
  boulevardHalfW: (cityZone.boulevardWidth || 24) / 2,
  height: cityZone.height ?? 2.8,
  bounds: {
    xMin: cgb.xMin - 15,
    xMax: cgb.xMax + 15,
    zMin: rawConfig.meta.length - cgb.yMax - 15,
    zMax: rawConfig.meta.length - cgb.yMin + 15,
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
  rotY: 0,
}));

const objById = (id) => ZONE3_OBJECTS.find((o) => o.id === id);
const hospObj = objById('#10');
const polObj = objById('#11');
const fireObj = objById('#12');
const dealObj = objById('#13');

export const SPECIAL_BUILDINGS = {
  hospital: { id: '#10', x: hospObj.worldX, z: hospObj.worldZ, w: hospObj.width, d: hospObj.length, h: hospObj.height },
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
  },
  fireStation: { id: '#12', x: fireObj.worldX, z: fireObj.worldZ, w: fireObj.width, d: fireObj.length, h: fireObj.height },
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
  },
};

// Active Workshops (#W1, #W2 in Zone 3 + #W3 in Zone 2)
export const WORKSHOPS = (rawConfig.objects || [])
  .filter((o) => o.type === 'workshop')
  .map((o) => {
    const w = xyToWorld(o.x, o.y);
    return { id: o.id, garageId: o.garageId || o.id, name: o.name, x: w.x, z: w.z, w: o.width, d: o.length, h: o.height, yaw: 0 };
  });

// Zone 4: Flughafen / Airport loader from map_config.json
const airZone = rawConfig.zones.find((z) => z.id === 'zone_4_airport');
const rw = airZone.runway;
const rwStart = xyToWorld(rw.x1, rw.y1);
const rwEnd = xyToWorld(rw.x2, rw.y2);

export const ZONE4_OBJECTS = (rawConfig.objects || [])
  .filter((o) => o.zone === 'zone_4_airport')
  .map((o) => {
    const w = xyToWorld(o.x, o.y);
    return { ...o, worldX: w.x, worldZ: w.z };
  });

export const RUNWAY_CONFIG = {
  name: rw.name,
  x1: rwStart.x,
  z1: rwStart.z,
  x2: rwEnd.x,
  z2: rwEnd.z,
  halfW: rw.width / 2,
  taxiwayWidth: rw.taxiwayWidth || 22,
  apronWidth: rw.apronWidth || 280,
  apronLength: rw.apronLength || 620,
  elevation: airZone.height ?? 3.1,
  xMin: Math.min(rwStart.x, rwEnd.x),
  xMax: Math.max(rwStart.x, rwEnd.x),
  zCenter: (rwStart.z + rwEnd.z) / 2,
};

export const AIRPORT_MAIN_ROAD = {
  width: airZone.mainRoadToCity.width || 16,
  pointsWorld: (airZone.mainRoadToCity.pointsXY || []).map(([px, py]) => {
    const w = xyToWorld(px, py);
    return [w.x, w.z];
  }),
};

const airById = (id) => ZONE4_OBJECTS.find((o) => o.id === id);
const lhObj = airById('#24');
export const AIRPORT_LANDMARKS = {
  terminal: airById('#20'),
  controlTower: airById('#21'),
  mainHangar: airById('#22'),
  secondaryHangar: airById('#23'),
  radioTower: { x: 2470, z: 4200 - 3520 },
  lighthouse: { x: lhObj.worldX, z: lhObj.worldZ, w: lhObj.width, d: lhObj.length, h: lhObj.height },
};

export const MAP_OBJECTS = rawConfig.objects || [];
export const ROAD_NETWORK = [];
export const MAP_POIS = [];

// Deterministic City Building Lot Generator filling all free Zone 3 blocks with B1-B10
export function generateCityBuildingLots(reservedRects = []) {
  const lots = [];
  const { streetsX, streetsZ } = CITY_GRID;
  let seed = 3030;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let ix = 0; ix < streetsX.length - 1; ix++) {
    for (let iz = 0; iz < streetsZ.length - 1; iz++) {
      const xMin = streetsX[ix] + 22;
      const xMax = streetsX[ix + 1] - 22;
      const zMin = streetsZ[iz] + 22;
      const zMax = streetsZ[iz + 1] - 22;
      const blockW = xMax - xMin;
      const blockD = zMax - zMin;
      const cols = Math.max(2, Math.floor(blockW / 62));
      const rows = Math.max(2, Math.floor(blockD / 62));

      for (let gx = 0; gx < cols; gx++) {
        for (let gz = 0; gz < rows; gz++) {
          const bx = xMin + ((gx + 0.5) / cols) * blockW;
          const bz = zMin + ((gz + 0.5) / rows) * blockD;

          const typeIdx = Math.floor(rand() * BUILDING_TYPES.length);
          const def = BUILDING_TYPES[typeIdx];
          const halfW = def.w / 2 + 6;
          const halfD = def.d / 2 + 6;

          // Keep strictly inside block (no street overlap)
          if (bx - halfW < streetsX[ix] + 14 || bx + halfW > streetsX[ix + 1] - 14) continue;
          if (bz - halfD < streetsZ[iz] + 14 || bz + halfD > streetsZ[iz + 1] - 14) continue;

          // Avoid overlap with #10-#17 and #W1-#W2
          let blocked = false;
          for (const r of reservedRects) {
            if (Math.abs(bx - r.x) < halfW + r.w / 2 + 8 && Math.abs(bz - r.z) < halfD + r.d / 2 + 8) {
              blocked = true;
              break;
            }
          }
          if (blocked) continue;

          // Avoid overlap with previously placed lots in same block
          for (const prev of lots) {
            const pDef = BUILDING_TYPES[prev.typeIndex];
            if (Math.abs(bx - prev.x) < halfW + pDef.w / 2 + 2 && Math.abs(bz - prev.z) < halfD + pDef.d / 2 + 2) {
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
