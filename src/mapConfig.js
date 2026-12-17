// ============================================================================
// 4200 m x 4200 m Open-World Map Configuration (Single Source of Truth)
// Coordinate System:
//   - World X: [-2100, +2100] (West -> East)
//   - World Z: [-2100, +2100] (North -> South)
//   - Total Diagonal: ~5940 m
//   - Key Reference Distances:
//       * Stadt -> Flughafen: ~1480 m
//       * Stadt -> Sumpf: ~920 m
//       * Hauptbrücke (#41) zur Insel (#40): ~850 m
//       * Flughafen Start-/Landebahn (#20): ~1400 m
// ============================================================================

export const MAP_METRICS = {
  worldSize: 4200,
  halfWorld: 2100,
  diagonal: Math.round(Math.hypot(4200, 4200)), // 5940 m
  islandRadius: 1620,
  waterLevel: -1.6,
  distances: {
    cityToAirport: 1480,
    cityToSwamp: 920,
    mainBridgeLength: 850,
    runwayLength: 1400,
  },
};

// City Grid Streets (West-Center of Main Island)
export const CITY_GRID = {
  streetsX: [-1220, -960, -700, -440, -180, 80],
  streetsZ: [-520, -260, 0, 260],
  streetHalfW: 10,
  bounds: { xMin: -1260, xMax: 110, zMin: -560, zMax: 290 },
};

// Diagonal Airport Runway (#20, ~1401 m, NW -> SE matching developer top-down map)
export const RUNWAY_CONFIG = {
  id: '#20',
  x1: 200,
  z1: -1360,
  x2: 1310,
  z2: -505,
  halfW: 26,
  elevation: 3.1,
  // Parallel taxiway & apron offset (SW side of runway)
  apronOffset: 115,
  apronHalfW: 85,
  // Legacy bounding fallback for compatibility
  xMin: 200,
  xMax: 1310,
  zCenter: -932,
};

// Mountain (#1) + Summit Rocks/Overlook (#2) + Summit Radio Mast (#3)
export const MOUNTAIN_CONFIG = {
  id: '#1',
  x: -760,
  z: -1120,
  radius: 470,
  height: 168,
  rocksPoi: { id: '#2', name: 'Berg-Felsen & Aussichtspunkt', x: -640, z: -1160 },
  towerPoi: { id: '#3', name: 'Gipfel-Funkturm & Felsen', x: -790, z: -1220 },
  serpentinePts: [
    [-700, -520],
    [-540, -680],
    [-640, -830],
    [-920, -860],
    [-1010, -1010],
    [-850, -1070],
    [-660, -1090],
    [-670, -1175],
    [-760, -1160],
  ],
};

// Harbor (#4) & Large Harbor Hall (#5)
export const HARBOR_CONFIG = {
  id: '#4',
  area: { xMin: -1720, xMax: -1260, zMin: -740, zMax: 180 },
  hall: {
    id: '#5',
    name: 'Hafenhalle',
    x: -1410,
    z: -460,
    w: 110,
    d: 64,
    h: 22,
    rotY: 0,
  },
  cranes: [
    { x: -1680, z: -600 },
    { x: -1680, z: -380 },
    { x: -1680, z: -160 },
    { x: -1680, z: 60 },
  ],
  ships: [
    { x: -1760, z: -480, length: 165 },
    { x: -1760, z: -120, length: 155 },
  ],
};

// Main Ocean Bridge (#41, ~850 m long)
export const MAIN_BRIDGE_CONFIG = {
  id: '#41',
  x1: 420,
  z1: 280,
  x2: 1020,
  z2: 880,
  halfW: 13.5,
  baseY: 2.6,
  archH: 13.5,
};

// SE Resort Island (#40) & Boat Docks (#42)
export const RESORT_ISLAND_CONFIG = {
  id: '#40',
  cx: 1180,
  cz: 1060,
  rx: 430,
  rz: 225,
  angle: -0.68, // NE-SW diagonal elongation
  roadStart: { x: 860, z: 1310 },
  roadEnd: { x: 1500, z: 800 },
  crossStart: { x: 1020, z: 880 },
  crossEnd: { x: 1265, z: 1125 },
  docksPoiId: '#42',
  docks: [
    { x: 940, z: 1315, yaw: Math.PI * 0.85, sail: false },
    { x: 1110, z: 1275, yaw: Math.PI * 0.72, sail: true },
    { x: 1280, z: 1205, yaw: Math.PI * 0.62, sail: false },
    { x: 1440, z: 1055, yaw: Math.PI * 0.45, sail: true },
    { x: 1510, z: 865, yaw: Math.PI * 0.2, sail: false },
    { x: 1365, z: 755, yaw: -Math.PI * 0.25, sail: true },
    { x: 1070, z: 865, yaw: -Math.PI * 0.45, sail: false },
    { x: 890, z: 1085, yaw: -Math.PI * 0.72, sail: true },
  ],
};

// Swamp (#30) & Swamp Islets (#31-#33) + Drivable Wooden Bridges
export const SWAMP_CONFIG = {
  id: '#30',
  center: { x: -820, z: 1020 },
  lakes: [
    { x: -820, z: 1020, rx: 220, rz: 170 },
    { x: -1160, z: 880, rx: 145, rz: 115 },
    { x: -520, z: 1160, rx: 155, rz: 115 },
  ],
  mudPits: [
    { x: -1080, z: 1080, rx: 140, rz: 105 },
    { x: -720, z: 1260, rx: 150, rz: 110 },
    { x: -1280, z: 1180, rx: 120, rz: 95 },
    { x: -460, z: 840, rx: 115, rz: 85 },
  ],
  islets: [
    { id: '#31', name: 'Sumpf-Insel Ost', x: -20, z: 950, r: 95, hasWatchtower: true },
    { id: '#32', name: 'Sumpf-Insel Süd', x: -160, z: 1560, r: 105, hasWatchtower: false },
    { id: '#33', name: 'Sumpf-Insel Südwest', x: -1160, z: 1600, r: 110, hasWatchtower: true },
    { id: '#32b', name: 'Sumpf-Felsinsel Mitte', x: -640, z: 1580, r: 90, hasWatchtower: false },
  ],
  woodenBridges: [
    { x1: -220, z1: 540, x2: -20, z2: 880, halfW: 9, deckY: 2.8 },
    { x1: -20, z1: 1020, x2: -160, z2: 1490, halfW: 9, deckY: 2.8 },
    { x1: -230, z1: 1560, x2: -570, z2: 1580, halfW: 9, deckY: 2.8 },
    { x1: -710, z1: 1580, x2: -1080, z2: 1600, halfW: 9, deckY: 2.8 },
    { x1: -1160, z1: 1520, x2: -1240, z2: 1120, halfW: 9, deckY: 2.8 },
    { x1: -980, z1: 860, x2: -700, z2: 1180, halfW: 8.5, deckY: 2.5 },
    { x1: -660, z1: 1220, x2: -220, z2: 1490, halfW: 8.5, deckY: 2.5 },
  ],
};

// Airport Landmarks (#21-#24)
export const AIRPORT_LANDMARKS = {
  terminal: { id: '#21', name: 'Flughafen Terminal', x: 560, z: -610, rotY: -Math.atan2(855, 1110) },
  controlTower: { id: '#21', name: 'Kontrollturm', x: 455, z: -690 },
  hangarsPoiId: '#22',
  hangars: [
    { x: 250, z: -1020, rotY: -Math.atan2(855, 1110) },
    { x: 340, z: -950, rotY: -Math.atan2(855, 1110) },
    { x: 430, z: -880, rotY: -Math.atan2(855, 1110) },
    { x: 520, z: -810, rotY: -Math.atan2(855, 1110) },
  ],
  radioTower: { id: '#23', name: 'Funkturm-Hügel', x: 680, z: -1680 },
  lighthouse: { id: '#24', name: 'Leuchtturm-Klippe', x: 1780, z: -420 },
};

// 4 Repair & Tuning Workshops (#W1-#W4) distributed across City, Harbor, Swamp & Airport
export const WORKSHOPS = [
  { id: '#W1', garageId: 'city-garage', name: 'Stadt-Werkstatt', x: -1090, z: -390, yaw: Math.PI / 2 },
  { id: '#W2', garageId: 'harbor-garage', name: 'Hafen-Werkstatt', x: -1340, z: -120, yaw: Math.PI / 2 },
  { id: '#W3', garageId: 'swamp-garage', name: 'Sumpf-Werkstatt', x: -1120, z: 390, yaw: 0 },
  { id: '#W4', garageId: 'airport-garage', name: 'Flughafen-Werkstatt', x: 560, z: -140, yaw: -Math.PI / 2 },
];

// Special City Buildings (#10-#13)
export const SPECIAL_BUILDINGS = {
  hospital: {
    id: '#10',
    name: 'Krankenhaus',
    x: -60,
    z: 145,
    w: 66,
    d: 48,
    h: 34,
    helipadX: 5,
    helipadZ: 145,
    parkingX: -60,
    parkingZ: 190,
  },
  police: {
    id: '#11',
    name: 'Polizeistation',
    x: -100,
    z: -340,
    padX: -70,
    padZ: -340,
    towDropX: -80,
    towDropZ: -310,
  },
  special12: {
    id: '#12',
    name: 'Rathaus / City Plaza',
    x: -570,
    z: -390,
    w: 58,
    d: 44,
    h: 32,
  },
  special13: {
    id: '#13',
    name: 'Markthalle / Kulturzentrum',
    x: -830,
    z: -390,
    w: 62,
    d: 46,
    h: 24,
  },
};

// 4 Enterable Buildings (#14-#17) with working doors & interior furniture
export const ENTERABLE_BUILDINGS = [
  {
    id: '#14',
    name: 'City Café & Diner',
    theme: 'cafe',
    x: -570,
    z: -130,
    w: 24,
    d: 18,
    h: 7.5,
    rotY: 0, // Door faces +Z (South toward street z=0)
    wallColor: 0xfef3c7,
    accentColor: 0xd97706,
    floorColor: 0x78350f,
    signText: '#14 CAFE',
  },
  {
    id: '#15',
    name: 'Supermarkt 24/7',
    theme: 'market',
    x: -310,
    z: 130,
    w: 28,
    d: 20,
    h: 8.0,
    rotY: 0, // Door faces +Z (South toward street z=260)
    wallColor: 0xf8fafc,
    accentColor: 0x16a34a,
    floorColor: 0xe2e8f0,
    signText: '#15 MARKT',
  },
  {
    id: '#16',
    name: 'Auto-Lounge & Büro',
    theme: 'lounge',
    x: -830,
    z: -130,
    w: 24,
    d: 18,
    h: 7.5,
    rotY: 0,
    wallColor: 0xe2e8f0,
    accentColor: 0x2563eb,
    floorColor: 0x334155,
    signText: '#16 LOUNGE',
  },
  {
    id: '#17',
    name: 'Hafen-Info & Büro',
    theme: 'office',
    x: -1090,
    z: 130,
    w: 22,
    d: 16,
    h: 7.2,
    rotY: 0,
    wallColor: 0xf1f5f9,
    accentColor: 0x0ea5e9,
    floorColor: 0x475569,
    signText: '#17 BUERO',
  },
];

// Road Network Segments connecting all zones (used by terrain, 3D builder & minimap)
export const ROAD_NETWORK = [
  // Main Coastal Boulevard (South edge of city -> Bridge approach)
  { id: 'boulevard', x1: -1240, z1: 260, x2: 280, z2: 260, width: 28, type: 'highway' },
  { id: 'bridge-approach', x1: 280, z1: 260, x2: 420, z2: 280, width: 24, type: 'connector' },

  // North-South Eastern City Avenue (x = 80)
  { id: 'east-ave', x1: 80, z1: -1460, x2: 80, z2: 260, width: 22, type: 'connector' },

  // City-to-Airport Diagonal Avenue (Stadt -> Flughafen)
  { id: 'city-airport-1', x1: 80, z1: 0, x2: 360, z2: -260, width: 22, type: 'connector' },
  { id: 'city-airport-2', x1: 360, z1: -260, x2: 530, z2: -540, width: 22, type: 'connector' },

  // Eastern Airport-to-Bridge Road (passes #W4)
  { id: 'airport-bridge-1', x1: 530, z1: -540, x2: 540, z2: -140, width: 20, type: 'connector' },
  { id: 'airport-bridge-2', x1: 540, z1: -140, x2: 360, z2: 180, width: 20, type: 'connector' },
  { id: 'airport-bridge-3', x1: 360, z1: 180, x2: 420, z2: 280, width: 20, type: 'connector' },

  // NW Mountain Perimeter Ring Road (Harbor -> North of Mountain -> Airport NW -> Radio Tower)
  { id: 'ring-nw-1', x1: -1320, z1: -520, x2: -1220, z2: -960, width: 18, type: 'connector' },
  { id: 'ring-nw-2', x1: -1220, z1: -960, x2: -920, z2: -1460, width: 18, type: 'connector' },
  { id: 'ring-nw-3', x1: -920, z1: -1460, x2: 80, z2: -1460, width: 18, type: 'connector' },
  { id: 'radio-road', x1: 80, z1: -1460, x2: 640, z2: -1640, width: 16, type: 'connector' },

  // Harbor Connectors
  { id: 'harbor-north', x1: -1460, z1: -520, x2: -1220, z2: -520, width: 20, type: 'connector' },
  { id: 'harbor-mid', x1: -1460, z1: -260, x2: -1220, z2: -260, width: 20, type: 'connector' },
  { id: 'harbor-south', x1: -1420, z1: 0, x2: -1220, z2: 0, width: 20, type: 'connector' },

  // Airport to Lighthouse Headland (#24)
  { id: 'lighthouse-road', x1: 1260, z1: -540, x2: 1710, z2: -430, width: 16, type: 'connector' },

  // City to Swamp Dirt/Gravel Entries
  { id: 'swamp-entry-east', x1: -220, z1: 260, x2: -220, z2: 540, width: 18, type: 'trail' },
  { id: 'swamp-entry-west', x1: -1120, z1: 260, x2: -1120, z2: 560, width: 18, type: 'trail' },
  { id: 'swamp-trail-west', x1: -1120, z1: 560, x2: -1240, z2: 1120, width: 16, type: 'trail' },

  // Resort Island (#40) Avenue & Cross Street
  {
    id: 'island-ave',
    x1: RESORT_ISLAND_CONFIG.roadStart.x,
    z1: RESORT_ISLAND_CONFIG.roadStart.z,
    x2: RESORT_ISLAND_CONFIG.roadEnd.x,
    z2: RESORT_ISLAND_CONFIG.roadEnd.z,
    width: 22,
    type: 'connector',
  },
  {
    id: 'island-cross',
    x1: RESORT_ISLAND_CONFIG.crossStart.x,
    z1: RESORT_ISLAND_CONFIG.crossStart.z,
    x2: RESORT_ISLAND_CONFIG.crossEnd.x,
    z2: RESORT_ISLAND_CONFIG.crossEnd.z,
    width: 22,
    type: 'connector',
  },
];

// 10 Distinct City Building Types (#B1-#B10) rendered with InstancedMesh for high performance
export const BUILDING_TYPES = [
  { id: 'B1', name: 'Glas-Hochhaus', w: 34, d: 34, h: 72, wallColor: 0x94a3b8, roofColor: 0x334155, roofStyle: 'flat_ac', windowColor: 0x38bdf8 },
  { id: 'B2', name: 'Büroturm Gestuft', w: 38, d: 32, h: 56, wallColor: 0xcbd5e1, roofColor: 0x475569, roofStyle: 'stepped', windowColor: 0xfef08a },
  { id: 'B3', name: 'Wohnblock Modern', w: 42, d: 24, h: 32, wallColor: 0xe2e8f0, roofColor: 0x64748b, roofStyle: 'flat_parapet', windowColor: 0xfde68a },
  { id: 'B4', name: 'Stadthaus Satteldach', w: 24, d: 22, h: 16, wallColor: 0xfef3c7, roofColor: 0xb91c1c, roofStyle: 'pitched', windowColor: 0xfef08a },
  { id: 'B5', name: 'Eckhaus Backstein', w: 30, d: 28, h: 26, wallColor: 0xb45309, roofColor: 0x78350f, roofStyle: 'flat_parapet', windowColor: 0xfde047 },
  { id: 'B6', name: 'Gewerbe-Würfel', w: 36, d: 30, h: 22, wallColor: 0xdbe3ec, roofColor: 0x1e293b, roofStyle: 'flat_ac', windowColor: 0x7dd3fc },
  { id: 'B7', name: 'Wohnhaus Walmdach', w: 22, d: 20, h: 13, wallColor: 0xf8fafc, roofColor: 0x2563eb, roofStyle: 'hip', windowColor: 0xfef9c3 },
  { id: 'B8', name: 'Apartment-Turm Terrakotta', w: 28, d: 28, h: 46, wallColor: 0xd97757, roofColor: 0x451a03, roofStyle: 'stepped', windowColor: 0xfef08a },
  { id: 'B9', name: 'Ladenzeile Flachbau', w: 40, d: 20, h: 12, wallColor: 0xf1f5f9, roofColor: 0x0f766e, roofStyle: 'awning', windowColor: 0xbae6fd },
  { id: 'B10', name: 'Villa / Reihenhaus', w: 24, d: 18, h: 14, wallColor: 0xfde68a, roofColor: 0xc2410c, roofStyle: 'pitched', windowColor: 0xfef08a },
];

// Complete Numbered POI Registry (#1-#42, #W1-#W4) for Minimap, World Map (M) & Config Export
export const MAP_POIS = [
  { id: '#1', name: 'Berg', zone: 'mountain', x: MOUNTAIN_CONFIG.x, z: MOUNTAIN_CONFIG.z },
  { id: '#2', name: 'Berg-Felsen & Aussicht', zone: 'mountain', x: MOUNTAIN_CONFIG.rocksPoi.x, z: MOUNTAIN_CONFIG.rocksPoi.z },
  { id: '#3', name: 'Gipfel-Funkturm', zone: 'mountain', x: MOUNTAIN_CONFIG.towerPoi.x, z: MOUNTAIN_CONFIG.towerPoi.z },
  { id: '#4', name: 'Hafen & Containerterminal', zone: 'harbor', x: -1560, z: -280 },
  { id: '#5', name: 'Hafenhalle', zone: 'harbor', x: HARBOR_CONFIG.hall.x, z: HARBOR_CONFIG.hall.z },
  { id: '#10', name: 'Krankenhaus', zone: 'city', x: SPECIAL_BUILDINGS.hospital.x, z: SPECIAL_BUILDINGS.hospital.z },
  { id: '#11', name: 'Polizeistation', zone: 'city', x: SPECIAL_BUILDINGS.police.x, z: SPECIAL_BUILDINGS.police.z },
  { id: '#12', name: 'Rathaus / City Plaza', zone: 'city', x: SPECIAL_BUILDINGS.special12.x, z: SPECIAL_BUILDINGS.special12.z },
  { id: '#13', name: 'Markthalle / Kulturzentrum', zone: 'city', x: SPECIAL_BUILDINGS.special13.x, z: SPECIAL_BUILDINGS.special13.z },
  ...ENTERABLE_BUILDINGS.map((b) => ({ id: b.id, name: b.name, zone: 'city', enterable: true, x: b.x, z: b.z })),
  ...WORKSHOPS.map((w) => ({ id: w.id, name: w.name, zone: 'workshop', x: w.x, z: w.z })),
  { id: '#20', name: 'Flughafen Runway (1400m)', zone: 'airport', x: (RUNWAY_CONFIG.x1 + RUNWAY_CONFIG.x2) / 2, z: (RUNWAY_CONFIG.z1 + RUNWAY_CONFIG.z2) / 2 },
  { id: '#21', name: 'Terminal & Kontrollturm', zone: 'airport', x: AIRPORT_LANDMARKS.terminal.x, z: AIRPORT_LANDMARKS.terminal.z },
  { id: '#22', name: 'Flughafen Hangars', zone: 'airport', x: 385, z: -915 },
  { id: '#23', name: 'Funkturm-Hügel', zone: 'airport', x: AIRPORT_LANDMARKS.radioTower.x, z: AIRPORT_LANDMARKS.radioTower.z },
  { id: '#24', name: 'Leuchtturm-Klippe', zone: 'airport', x: AIRPORT_LANDMARKS.lighthouse.x, z: AIRPORT_LANDMARKS.lighthouse.z },
  { id: '#30', name: 'Sumpf', zone: 'swamp', x: SWAMP_CONFIG.center.x, z: SWAMP_CONFIG.center.z },
  { id: '#31', name: 'Sumpf-Insel Ost', zone: 'swamp', x: SWAMP_CONFIG.islets[0].x, z: SWAMP_CONFIG.islets[0].z },
  { id: '#32', name: 'Sumpf-Insel Süd', zone: 'swamp', x: SWAMP_CONFIG.islets[1].x, z: SWAMP_CONFIG.islets[1].z },
  { id: '#33', name: 'Sumpf-Insel Südwest', zone: 'swamp', x: SWAMP_CONFIG.islets[2].x, z: SWAMP_CONFIG.islets[2].z },
  { id: '#40', name: 'Insel (Resort)', zone: 'island', x: RESORT_ISLAND_CONFIG.cx, z: RESORT_ISLAND_CONFIG.cz },
  { id: '#41', name: 'Hauptbrücke (850m)', zone: 'island', x: (MAIN_BRIDGE_CONFIG.x1 + MAIN_BRIDGE_CONFIG.x2) / 2, z: (MAIN_BRIDGE_CONFIG.z1 + MAIN_BRIDGE_CONFIG.z2) / 2 },
  { id: '#42', name: 'Insel-Bootsanleger', zone: 'island', x: 960, z: 1090 },
];

// Deterministic City Building Lot Generator filling all free city blocks with B1-B10
export function generateCityBuildingLots(reservedSpots = []) {
  const lots = [];
  const { streetsX, streetsZ } = CITY_GRID;
  let seed = 4200;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let ix = 0; ix < streetsX.length - 1; ix++) {
    for (let iz = 0; iz < streetsZ.length - 1; iz++) {
      const xMin = streetsX[ix] + 24;
      const xMax = streetsX[ix + 1] - 24;
      const zMin = streetsZ[iz] + 24;
      const zMax = streetsZ[iz + 1] - 24;

      // West/center blocks = denser downtown towers (B1,B2,B3,B5,B6,B8), East blocks = mid/residential (B3,B4,B7,B9,B10)
      const isEastResidential = ix >= 3;
      const cols = 3;
      const rows = 3;

      for (let gx = 0; gx < cols; gx++) {
        for (let gz = 0; gz < rows; gz++) {
          const bx = xMin + ((gx + 0.5) / cols) * (xMax - xMin);
          const bz = zMin + ((gz + 0.5) / rows) * (zMax - zMin);

          let blocked = false;
          for (const [rx, rz, rr] of reservedSpots) {
            if (Math.hypot(bx - rx, bz - rz) < rr) {
              blocked = true;
              break;
            }
          }
          if (blocked) continue;

          // Pick from all 10 building types (B1..B10) with district flavor
          let typeIdx;
          if (isEastResidential) {
            const resPool = [2, 3, 6, 8, 9, 3, 6, 9]; // B3, B4, B7, B9, B10
            typeIdx = resPool[Math.floor(rand() * resPool.length)];
          } else if (ix === 0) {
            const harborAdjPool = [0, 1, 2, 4, 5, 7, 8]; // B1, B2, B3, B5, B6, B8, B9
            typeIdx = harborAdjPool[Math.floor(rand() * harborAdjPool.length)];
          } else {
            // Mix all 10 types across mid-town
            typeIdx = Math.floor(rand() * BUILDING_TYPES.length);
          }

          const rotY = Math.floor(rand() * 4) * (Math.PI / 2);
          const scaleY = 0.85 + rand() * 0.35;
          lots.push({
            typeIndex: typeIdx,
            typeId: BUILDING_TYPES[typeIdx].id,
            x: Math.round(bx),
            z: Math.round(bz),
            rotY,
            scaleY,
          });
        }
      }
    }
  }
  return lots;
}
