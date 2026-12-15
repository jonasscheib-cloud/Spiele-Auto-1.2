// World constants, terrain height, biome & surface physics, and collision registry

export const WORLD_SIZE = 800;
export const HALF_WORLD = WORLD_SIZE / 2;

// Highway runs East-West at z = 0, width 28 (z in [-14, 14])
export const HIGHWAY_HALF_W = 14;
// Connector road runs North-South at x = 0, width 16 (x in [-8, 8])
export const CONNECTOR_HALF_W = 8;

// Airport runway
export const RUNWAY = {
  xMin: 60,
  xMax: 360,
  zCenter: 210,
  halfW: 15,
};

// Mud pits inside the forest (SW quadrant: x < -20, z > 20)
export const MUD_PITS = [
  { x: -120, z: 120, rx: 42, rz: 30 },
  { x: -240, z: 160, rx: 55, rz: 38 },
  { x: -175, z: 265, rx: 65, rz: 45 },
  { x: -300, z: 290, rx: 52, rz: 42 },
  { x: -85, z: 220, rx: 32, rz: 26 },
  { x: -290, z: 90, rx: 36, rz: 24 },
];

// City grid streets (NW quadrant: x < -20, z < -20)
export const CITY_STREETS_X = [-90, -180, -270];
export const CITY_STREETS_Z = [-90, -180, -270];
export const CITY_STREET_HALF_W = 8;

// Forest dirt road loops
export function isOnForestTrail(x, z) {
  if (x > -18 || z < 18) return false;
  // Winding trail from connector road into forest
  const trailZ = 140 + Math.sin(x * 0.025) * 45;
  if (Math.abs(z - trailZ) < 6 && x > -340) return true;
  const trailX = -180 + Math.cos(z * 0.022) * 35;
  if (Math.abs(x - trailX) < 6 && z < 340) return true;
  return false;
}

export function isOnHighway(x, z) {
  return Math.abs(z) <= HIGHWAY_HALF_W;
}

export function isOnConnectorRoad(x, z) {
  return Math.abs(x) <= CONNECTOR_HALF_W;
}

export function isOnCityStreet(x, z) {
  if (x > -14 || x < -350 || z > -14 || z < -350) return false;
  for (const sx of CITY_STREETS_X) {
    if (Math.abs(x - sx) <= CITY_STREET_HALF_W) return true;
  }
  for (const sz of CITY_STREETS_Z) {
    if (Math.abs(z - sz) <= CITY_STREET_HALF_W) return true;
  }
  return false;
}

export function isOnAirportTarmac(x, z) {
  // Runway
  if (
    x >= RUNWAY.xMin - 8 &&
    x <= RUNWAY.xMax + 8 &&
    Math.abs(z - RUNWAY.zCenter) <= RUNWAY.halfW + 4
  ) {
    return true;
  }
  // Apron / Terminal area
  if (x >= 45 && x <= 230 && z >= 60 && z <= 165) return true;
  // Taxiways connecting apron to runway
  if (
    z >= 155 &&
    z <= RUNWAY.zCenter &&
    ((x >= 75 && x <= 95) || (x >= 185 && x <= 205))
  ) {
    return true;
  }
  // Access road from connector to airport apron
  if (x >= 0 && x <= 60 && z >= 95 && z <= 115) return true;
  return false;
}

export function getMudFactor(x, z) {
  if (x > -10 || z < 10) return 0;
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

// Deterministic terrain height (flat on roads, city, airport; gentle dunes in desert, slight hills in forest)
export function getTerrainHeight(x, z) {
  // Keep highway, connector road, city, and airport flat
  const distHighway = Math.abs(z);
  const distConnector = Math.abs(x);

  // Smooth blend factor away from roads (0 near roads, 1 far)
  const roadBlend =
    Math.min(1, Math.max(0, (distHighway - (HIGHWAY_HALF_W + 4)) / 18)) *
    Math.min(1, Math.max(0, (distConnector - (CONNECTOR_HALF_W + 4)) / 18));

  if (roadBlend <= 0.001) return 0;

  // Desert (NE: x > 0, z < 0): rolling sand dunes
  if (x > 0 && z < 0) {
    const d1 = Math.sin(x * 0.022 + z * 0.015) * 2.6;
    const d2 = Math.cos(x * 0.012 - z * 0.028) * 1.8;
    const edgeFade =
      Math.min(1, Math.max(0, (HALF_WORLD - Math.abs(x)) / 30)) *
      Math.min(1, Math.max(0, (HALF_WORLD - Math.abs(z)) / 30));
    return Math.max(0, (d1 + d2 + 1.8) * 0.75 * roadBlend * edgeFade);
  }

  // Forest (SW: x < 0, z > 0): gentle rolling hills, depressed slightly in mud pits
  if (x < 0 && z > 0) {
    const mud = getMudFactor(x, z);
    if (mud > 0.05) {
      return -0.25 * Math.min(1, mud * 1.5) * roadBlend;
    }
    const h =
      (Math.sin(x * 0.018) * Math.cos(z * 0.018) * 1.6 +
        Math.sin((x + z) * 0.03) * 0.6) *
      roadBlend;
    return h;
  }

  return 0;
}

// Returns biome name, surface type, and arcade driving physics modifiers
export function getSurfaceInfo(x, z) {
  if (isOnHighway(x, z)) {
    return {
      biome: 'Autobahn',
      badgeColor: '#2563eb',
      surface: 'Autobahn-Asphalt',
      grip: 1.0,
      lateralGrip: 0.92,
      drag: 0.0,
      maxSpeedMult: 1.15,
      isMud: false,
      isSand: false,
    };
  }
  if (isOnConnectorRoad(x, z)) {
    return {
      biome: 'Landstraße',
      badgeColor: '#475569',
      surface: 'Asphalt',
      grip: 1.0,
      lateralGrip: 0.9,
      drag: 0.0,
      maxSpeedMult: 1.0,
      isMud: false,
      isSand: false,
    };
  }

  // NW: City
  if (x < 0 && z < 0) {
    if (isOnCityStreet(x, z)) {
      return {
        biome: 'Stadt',
        badgeColor: '#6366f1',
        surface: 'Stadt-Asphalt',
        grip: 1.0,
        lateralGrip: 0.9,
        drag: 0.0,
        maxSpeedMult: 1.0,
        isMud: false,
        isSand: false,
      };
    }
    return {
      biome: 'Stadt',
      badgeColor: '#6366f1',
      surface: 'Beton / Park',
      grip: 0.92,
      lateralGrip: 0.86,
      drag: 0.06,
      maxSpeedMult: 0.92,
      isMud: false,
      isSand: false,
    };
  }

  // NE: Desert
  if (x >= 0 && z < 0) {
    return {
      biome: 'Wüste',
      badgeColor: '#d97706',
      surface: 'Wüstensand (Drift)',
      grip: 0.82,
      lateralGrip: 0.56, // Drifty!
      drag: 0.14,
      maxSpeedMult: 0.86,
      isMud: false,
      isSand: true,
    };
  }

  // SW: Forest / Mud
  if (x < 0 && z >= 0) {
    const mud = getMudFactor(x, z);
    if (mud > 0.12) {
      return {
        biome: 'Matschiger Wald',
        badgeColor: '#92400e',
        surface: 'Tiefer Matsch',
        grip: 0.45,
        lateralGrip: 0.5,
        drag: 0.62,
        maxSpeedMult: 0.42,
        isMud: true,
        isSand: false,
      };
    }
    if (isOnForestTrail(x, z)) {
      return {
        biome: 'Wald',
        badgeColor: '#15803d',
        surface: 'Waldweg',
        grip: 0.88,
        lateralGrip: 0.78,
        drag: 0.08,
        maxSpeedMult: 0.92,
        isMud: false,
        isSand: false,
      };
    }
    return {
      biome: 'Wald',
      badgeColor: '#15803d',
      surface: 'Waldboden',
      grip: 0.78,
      lateralGrip: 0.72,
      drag: 0.2,
      maxSpeedMult: 0.8,
      isMud: false,
      isSand: false,
    };
  }

  // SE: Airport
  if (isOnAirportTarmac(x, z)) {
    return {
      biome: 'Flughafen',
      badgeColor: '#0284c7',
      surface: 'Landebahn / Rollfeld',
      grip: 1.0,
      lateralGrip: 0.92,
      drag: 0.0,
      maxSpeedMult: 1.12,
      isMud: false,
      isSand: false,
    };
  }
  return {
    biome: 'Flughafen',
    badgeColor: '#0284c7',
    surface: 'Wiese',
    grip: 0.84,
    lateralGrip: 0.78,
    drag: 0.14,
    maxSpeedMult: 0.85,
    isMud: false,
    isSand: false,
  };
}

// Static colliders (filled by worldBuilder)
export const boxColliders = []; // { minX, maxX, minZ, maxZ }
export const circleColliders = []; // { x, z, r }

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

// Resolve circle (entity at x, z with radius r) against all static colliders + world bounds
export function resolveCollisions(pos, radius) {
  let hit = false;
  const limit = HALF_WORLD - 6;
  if (pos.x < -limit) { pos.x = -limit; hit = true; }
  if (pos.x > limit) { pos.x = limit; hit = true; }
  if (pos.z < -limit) { pos.z = -limit; hit = true; }
  if (pos.z > limit) { pos.z = limit; hit = true; }

  // Boxes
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
        // Inside box: push out along nearest edge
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

  // Circles (trees, cacti, rocks)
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
