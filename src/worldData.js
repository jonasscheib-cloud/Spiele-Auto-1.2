// Larger 1200x1200 Island World with Ocean perimeter, Scenic Lake, Village, Biomes,
// Water depth checks, Nearest-Road spawner helper, and Collision registry.

export const WORLD_SIZE = 1200;
export const HALF_WORLD = WORLD_SIZE / 2; // 600
export const ISLAND_RADIUS = 515; // Island coastline radius; beyond this slopes into ocean!
export const WATER_LEVEL = -1.6;

// Highway runs East-West across the island at z = 0
export const HIGHWAY_HALF_W = 14;
export const HIGHWAY_EXTENT = 480;
// Connector road runs North-South at x = 0
export const CONNECTOR_HALF_W = 8;
export const CONNECTOR_EXTENT = 475;

// Airport runway (SE quadrant)
export const RUNWAY = {
  xMin: 90,
  xMax: 420,
  zCenter: 245,
  halfW: 15,
};

// Scenic Lake (SW/Center-West, surrounded by forest & village!)
export const LAKE = {
  x: -135,
  z: 145,
  rx: 72,
  rz: 54,
};

// Village (Dorf) on the western/southern shore of the Lake
export const VILLAGE_CENTER = { x: -250, z: 115 };

// Mud pits inside the deeper forest (SW quadrant)
export const MUD_PITS = [
  { x: -120, z: 265, rx: 48, rz: 36 },
  { x: -265, z: 235, rx: 56, rz: 42 },
  { x: -200, z: 365, rx: 68, rz: 48 },
  { x: -355, z: 305, rx: 52, rz: 42 },
  { x: -72, z: 345, rx: 38, rz: 30 },
];

// City grid streets (NW quadrant)
export const CITY_STREETS_X = [-95, -190, -285];
export const CITY_STREETS_Z = [-95, -190, -285];
export const CITY_STREET_HALF_W = 8;

// Village road connecting connector road -> village -> lake shore
export const VILLAGE_ROAD_Z = 75;

export function getIslandMask(x, z) {
  // Organic island coastline using gentle angular waves
  const ang = Math.atan2(z, x);
  const coastR =
    ISLAND_RADIUS +
    Math.sin(ang * 3) * 24 +
    Math.cos(ang * 5 + 0.8) * 14;
  const dist = Math.hypot(x, z);
  return { dist, coastR, margin: coastR - dist };
}

export function getLakeDepthFactor(x, z) {
  const dx = (x - LAKE.x) / LAKE.rx;
  const dz = (z - LAKE.z) / LAKE.rz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= 1.25) return 0;
  return Math.max(0, Math.min(1, (1.18 - d2) / 0.55));
}

export function isOnHighway(x, z) {
  return Math.abs(z) <= HIGHWAY_HALF_W && Math.abs(x) <= HIGHWAY_EXTENT;
}

export function isOnConnectorRoad(x, z) {
  return Math.abs(x) <= CONNECTOR_HALF_W && Math.abs(z) <= CONNECTOR_EXTENT;
}

export function isOnVillageRoad(x, z) {
  return x <= 0 && x >= -340 && Math.abs(z - VILLAGE_ROAD_Z) <= 7;
}

export function isOnCityStreet(x, z) {
  if (x > -14 || x < -375 || z > -14 || z < -375) return false;
  for (const sx of CITY_STREETS_X) {
    if (Math.abs(x - sx) <= CITY_STREET_HALF_W) return true;
  }
  for (const sz of CITY_STREETS_Z) {
    if (Math.abs(z - sz) <= CITY_STREET_HALF_W) return true;
  }
  return false;
}

export function isOnForestTrail(x, z) {
  if (x > -18 || z < 20) return false;
  if (getLakeDepthFactor(x, z) > 0.05) return false;
  const trailZ = 275 + Math.sin(x * 0.02) * 42;
  if (Math.abs(z - trailZ) < 6 && x > -400) return true;
  const trailX = -295 + Math.cos(z * 0.02) * 32;
  if (Math.abs(x - trailX) < 6 && z > 80 && z < 400) return true;
  return false;
}

export function isOnAirportTarmac(x, z) {
  if (
    x >= RUNWAY.xMin - 8 &&
    x <= RUNWAY.xMax + 8 &&
    Math.abs(z - RUNWAY.zCenter) <= RUNWAY.halfW + 4
  ) {
    return true;
  }
  if (x >= 55 && x <= 260 && z >= 75 && z <= 185) return true;
  if (
    z >= 175 &&
    z <= RUNWAY.zCenter &&
    ((x >= 100 && x <= 122) || (x >= 220 && x <= 242))
  ) {
    return true;
  }
  if (x >= 0 && x <= 70 && z >= 105 && z <= 125) return true;
  return false;
}

export function getMudFactor(x, z) {
  if (x > -10 || z < 10) return 0;
  if (getLakeDepthFactor(x, z) > 0.1) return 0;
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

// Deterministic terrain height (includes island slope into ocean, lake basin, desert dunes, curbs/berms!)
export function getTerrainHeight(x, z) {
  // Island coast falloff into ocean
  const { margin } = getIslandMask(x, z);
  let islandDrop = 0;
  if (margin < 38) {
    const u = Math.max(0, Math.min(1, (38 - margin) / 72));
    islandDrop = -u * u * 7.2; // Smooth beach sloping down under WATER_LEVEL (-1.6)
  }

  // Lake depression
  const lakeF = getLakeDepthFactor(x, z);
  const lakeDrop = lakeF > 0 ? -lakeF * 4.2 : 0;

  // Keep roads, city, village road, and airport flat (unless sloping at outer island edge)
  const distHighway = Math.abs(z);
  const distConnector = Math.abs(x);
  const distVillageRd = x < 0 ? Math.abs(z - VILLAGE_ROAD_Z) : 999;

  const roadBlend =
    Math.min(1, Math.max(0, (distHighway - (HIGHWAY_HALF_W + 3)) / 14)) *
    Math.min(1, Math.max(0, (distConnector - (CONNECTOR_HALF_W + 3)) / 14)) *
    Math.min(1, Math.max(0, (distVillageRd - 10) / 14));

  let biomeH = 0;

  // Desert (NE): dramatic rolling dunes so independent wheel suspension shines!
  if (x > 0 && z < 0 && margin > 25) {
    const d1 = Math.sin(x * 0.02 + z * 0.015) * 3.4;
    const d2 = Math.cos(x * 0.013 - z * 0.026) * 2.2;
    biomeH = Math.max(0, (d1 + d2 + 2.1) * 0.85) * roadBlend;
  }

  // Forest (SW): rolling hills & mud depressions (outside lake & village flat area)
  if (x < 0 && z > 0 && lakeF < 0.05 && margin > 25) {
    const distVillage = Math.hypot(x - VILLAGE_CENTER.x, z - VILLAGE_CENTER.z);
    const villageFlat = Math.min(1, Math.max(0, (distVillage - 52) / 28));
    const mud = getMudFactor(x, z);
    if (mud > 0.05) {
      biomeH = -0.35 * Math.min(1, mud * 1.5) * roadBlend * villageFlat;
    } else {
      biomeH =
        (Math.sin(x * 0.018) * Math.cos(z * 0.018) * 2.2 +
          Math.sin((x + z) * 0.032) * 0.8) *
        roadBlend *
        villageFlat;
    }
  }

  // Slight raised curb/sidewalk edge along city blocks (0.18m) for independent wheel drops!
  if (x < -14 && z < -14 && margin > 35 && !isOnCityStreet(x, z)) {
    biomeH += 0.18 * roadBlend;
  }

  return biomeH + lakeDrop + islandDrop;
}

// Returns water depth (> 0 if under water level)
export function getWaterDepth(x, z) {
  const h = getTerrainHeight(x, z);
  return Math.max(0, WATER_LEVEL - h);
}

// Returns biomeKey, surfaceKey (localized via i18n), badgeColor, and arcade physics modifiers
export function getSurfaceInfo(x, z) {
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
  if (margin < 24) {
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
  if (isOnConnectorRoad(x, z) || isOnVillageRoad(x, z)) {
    return {
      biomeKey: isOnVillageRoad(x, z) ? 'village' : 'road',
      badgeColor: '#475569',
      surfaceKey: 'asphalt',
      grip: 1.0,
      lateralGrip: 0.9,
      drag: 0.0,
      maxSpeedMult: 1.0,
      isMud: false,
      isSand: false,
      waterDepth: 0,
    };
  }

  // NW: City
  if (x < 0 && z < 0) {
    if (isOnCityStreet(x, z)) {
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
    return {
      biomeKey: 'city',
      badgeColor: '#6366f1',
      surfaceKey: 'concrete',
      grip: 0.92,
      lateralGrip: 0.86,
      drag: 0.06,
      maxSpeedMult: 0.92,
      isMud: false,
      isSand: false,
      waterDepth: 0,
    };
  }

  // NE: Desert
  if (x >= 0 && z < 0) {
    return {
      biomeKey: 'desert',
      badgeColor: '#d97706',
      surfaceKey: 'sand',
      grip: 0.82,
      lateralGrip: 0.56,
      drag: 0.14,
      maxSpeedMult: 0.86,
      isMud: false,
      isSand: true,
      waterDepth: 0,
    };
  }

  // SW: Village, Lake shore, Forest & Mud
  if (x < 0 && z >= 0) {
    if (Math.hypot(x - VILLAGE_CENTER.x, z - VILLAGE_CENTER.z) < 70) {
      return {
        biomeKey: 'village',
        badgeColor: '#0d9488',
        surfaceKey: 'grass',
        grip: 0.88,
        lateralGrip: 0.82,
        drag: 0.09,
        maxSpeedMult: 0.9,
        isMud: false,
        isSand: false,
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
      surfaceKey: 'forestFloor',
      grip: 0.78,
      lateralGrip: 0.72,
      drag: 0.2,
      maxSpeedMult: 0.8,
      isMud: false,
      isSand: false,
      waterDepth: 0,
    };
  }

  // SE: Airport
  if (isOnAirportTarmac(x, z)) {
    return {
      biomeKey: 'airport',
      badgeColor: '#0284c7',
      surfaceKey: 'runway',
      grip: 1.0,
      lateralGrip: 0.92,
      drag: 0.0,
      maxSpeedMult: 1.12,
      isMud: false,
      isSand: false,
      waterDepth: 0,
    };
  }
  return {
    biomeKey: 'airport',
    badgeColor: '#0284c7',
    surfaceKey: 'grass',
    grip: 0.84,
    lateralGrip: 0.78,
    drag: 0.14,
    maxSpeedMult: 0.85,
    isMud: false,
    isSand: false,
    waterDepth: 0,
  };
}

// Find nearest road spawn point (x, z, yaw) for the Car Spawner button!
export function findNearestRoadSpawn(x, z) {
  const candidates = [];

  // 1. Autobahn (eastbound lane z = +6, or westbound z = -6)
  const clampedHx = Math.max(-HIGHWAY_EXTENT + 25, Math.min(HIGHWAY_EXTENT - 25, x));
  candidates.push({ x: clampedHx, z: z >= 0 ? 6 : -6, yaw: z >= 0 ? Math.PI / 2 : -Math.PI / 2 });

  // 2. North-South Connector Road (x = 0)
  const clampedCz = Math.max(-CONNECTOR_EXTENT + 25, Math.min(CONNECTOR_EXTENT - 25, z));
  candidates.push({ x: x >= 0 ? 3.5 : -3.5, z: clampedCz, yaw: 0 });

  // 3. Village road (z = 75, x in [-320, -15])
  const clampedVx = Math.max(-320, Math.min(-18, x));
  candidates.push({ x: clampedVx, z: VILLAGE_ROAD_Z, yaw: Math.PI / 2 });

  // 4. City streets
  for (const sx of CITY_STREETS_X) {
    const cz = Math.max(-350, Math.min(-25, z));
    candidates.push({ x: sx, z: cz, yaw: 0 });
  }
  for (const sz of CITY_STREETS_Z) {
    const cx = Math.max(-350, Math.min(-25, x));
    candidates.push({ x: cx, z: sz, yaw: Math.PI / 2 });
  }

  // 5. Airport access / apron
  candidates.push({ x: 85, z: 115, yaw: Math.PI / 2 });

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
  const limit = HALF_WORLD - 12;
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
