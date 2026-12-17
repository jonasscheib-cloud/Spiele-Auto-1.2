// ============================================================================
// 4200 m x 4200 m Master Open-World Level Configuration (1 unit = 1 meter)
// Coordinate Mapping:
//   Plan Space:  planX in [0, 4200] (West -> East), planY in [0, 4200] (South -> North)
//   World Space: worldX = planX - 2100, worldZ = 2100 - planY
//   Diagonal:    ~5940 m
// ============================================================================

export function planToWorld(planX, planY) {
  return { x: planX - 2100, z: 2100 - planY, planX, planY };
}

export const MAP_METRICS = {
  worldSize: 4200,
  halfWorld: 2100,
  diagonal: Math.round(Math.hypot(4200, 4200)), // 5940 m
  islandRadius: 1650,
  waterLevel: -1.6,
  zones: {
    mountain: { name: 'Zone 1: Berg & Mountain Area', planX: [0, 1200], planY: [2600, 3800], area: '1200m x 1050m', maxHeight: 410 },
    harbor: { name: 'Zone 2: Hafen / Industrial Port', planX: [0, 850], planY: [1400, 2600], area: '850m x 1200m' },
    city: { name: 'Zone 3: Urban Center / Stadt', planX: [600, 1900], planY: [1500, 2500], area: '1300m x 1000m' },
    airport: { name: 'Zone 4: Flughafen / Airport', planX: [1800, 3600], planY: [2600, 3600], area: '1800m x 1000m' },
    swamp: { name: 'Zone 5: Sumpf & Wetlands', planX: [600, 1800], planY: [200, 1300], area: '1200m x 950m' },
    island: { name: 'Zone 6: Insel / Resort Island', planX: [2500, 3600], planY: [200, 1100], area: '950m x 850m' },
  },
};

// ============================================================================
// ZONE 1: BERG & MOUNTAIN AREA (NW: planX 0..1200, planY 2600..3800, h = 410m)
// ============================================================================
const summitW = planToWorld(1050, 3520); // x: -1050, z: -1420
const lodgeW = planToWorld(1180, 3260);  // x: -920, z: -1160

export const MOUNTAIN_CONFIG = {
  id: '#01',
  name: 'Mountain Summit',
  planX: 1050,
  planY: 3520,
  x: summitW.x,
  z: summitW.z,
  radius: 560,
  height: 410, // Exact spec: h = 410 m
  switchbackPoi: { id: '#02', name: 'Mountain Switchback Pass & Ridge Road', x: -860, z: -980, lengthM: 3450, widthM: 8 },
  lodgePoi: { id: '#03', name: 'Mountain Viewpoint Lodge / Fire Watch', x: lodgeW.x, z: lodgeW.z, w: 26, d: 18, h: 11 },
  // Winding serpentine switchback road (total length ~3450m, width 8m)
  serpentinePts: [
    [-700, -400],
    [-580, -640],
    [-820, -760],
    [-1180, -780],
    [-1340, -960],
    [-1120, -1080],
    [-780, -1020],
    [-680, -1200],
    [-920, -1160], // #03 Viewpoint Lodge
    [-1220, -1240],
    [-1240, -1420],
    [-1050, -1420], // #01 Mountain Summit
  ],
};

// ============================================================================
// ZONE 2: HAFEN / INDUSTRIAL PORT (West: planX 0..850, planY 1400..2600)
// ============================================================================
export const HARBOR_CONFIG = {
  id: '#04',
  // planX: 250..850 -> worldX: -1850..-1250; planY: 1400..2600 -> worldZ: -500..700
  area: { xMin: -1850, xMax: -1250, zMin: -500, zMax: 700 },
  terminal: {
    id: '#04',
    name: 'Port Terminal',
    ...planToWorld(560, 2240),
    w: 110,
    d: 75,
    h: 18,
  },
  warehouses: {
    id: '#05',
    name: 'Port Warehouses',
    ...planToWorld(670, 2460),
    w: 165,
    d: 80,
    h: 22,
  },
  authority: {
    id: '#06',
    name: 'Port Authority & Cranes',
    ...planToWorld(460, 1880),
    w: 48,
    d: 36,
    h: 24,
  },
  berths: {
    mainPierLength: 420,
    berth1Length: 320,
    berth2Length: 240,
  },
  containerYard: {
    ...planToWorld(520, 2000),
    w: 180,
    d: 450,
  },
  cranes: [
    { x: -1800, z: -360 },
    { x: -1800, z: -120 },
    { x: -1800, z: 120 },
    { x: -1800, z: 360 },
  ],
  ships: [
    { x: -1895, z: -200, length: 320 }, // Berth 1 = 320m
    { x: -1895, z: 240, length: 240 },  // Berth 2 = 240m
  ],
};

// ============================================================================
// ZONE 3: URBAN CENTER / STADT (Center: planX 600..1900, planY 1500..2500)
// ============================================================================
export const CITY_GRID = {
  // planX: 850..1900 -> worldX: -1250..-200; planY: 1500..2500 -> worldZ: -400..600
  streetsX: [-1220, -960, -700, -440, -180, 60],
  streetsZ: [-400, -150, 100, 350, 580],
  streetHalfW: 10, // W = 20 m (spec 16-24m)
  bounds: { xMin: -1260, xMax: 100, zMin: -440, zMax: 610 },
};

// Special Buildings (#10-#13)
export const SPECIAL_BUILDINGS = {
  hospital: {
    id: '#10',
    name: 'Krankenhaus (Hospital)',
    x: -60,
    z: 465,
    w: 120,
    d: 95,
    h: 35,
    helipadX: 35,
    helipadZ: 465,
  },
  police: {
    id: '#11',
    name: 'Polizeistation (Police Station)',
    x: -60,
    z: -25,
    w: 75,
    d: 60,
    h: 18,
    padX: -12,
    padZ: -25,
    towDropX: -15,
    towDropZ: 15,
  },
  fireStation: {
    id: '#12',
    name: 'Feuerwehr (Fire Station)',
    x: -310,
    z: -275,
    w: 60,
    d: 45,
    h: 16,
  },
  dealership: {
    id: '#13',
    name: 'Autohaus (Car Dealership)',
    x: -570,
    z: -275,
    w: 80,
    d: 55,
    h: 15,
    padX: -570,
    padZ: -235,
    spawnX: -570,
    spawnZ: -205,
  },
};

// 4 Enterable Landmark Structures (#14-#17) with exact dimensions, working doors & interiors
export const ENTERABLE_BUILDINGS = [
  {
    id: '#14',
    name: 'Rathaus (City Hall)',
    theme: 'cityhall',
    x: -570,
    z: -25,
    w: 90,
    d: 65,
    h: 22,
    rotY: 0,
    wallColor: 0xe7e5e4,
    accentColor: 0x1e3a5f,
    floorColor: 0xcbd5e1,
    signText: '#14 RATHAUS',
  },
  {
    id: '#15',
    name: 'Shopping Mall',
    theme: 'mall',
    x: -310,
    z: 225,
    w: 140,
    d: 110,
    h: 18,
    rotY: 0,
    wallColor: 0xf8fafc,
    accentColor: 0x16a34a,
    floorColor: 0xe2e8f0,
    signText: '#15 SHOPPING MALL',
  },
  {
    id: '#16',
    name: 'Bank & Vault',
    theme: 'bank',
    x: -830,
    z: -25,
    w: 50,
    d: 40,
    h: 16,
    rotY: 0,
    wallColor: 0xd6d3d1,
    accentColor: 0xb45309,
    floorColor: 0x334155,
    signText: '#16 BANK / VAULT',
  },
  {
    id: '#17',
    name: 'Grand Hotel & Apartments',
    theme: 'hotel',
    x: -830,
    z: 225,
    w: 85,
    d: 70,
    h: 32,
    rotY: 0,
    wallColor: 0xfef3c7,
    accentColor: 0x991b1b,
    floorColor: 0x78350f,
    signText: '#17 GRAND HOTEL',
  },
];

// Workshops (#W1-#W4): W1 City Main, W2 North, W3 Port Garage (planX: 780, planY: 1540), W4 East/Airport
const w3World = planToWorld(780, 1540); // x: -1320, z: 560
export const WORKSHOPS = [
  { id: '#W1', garageId: 'city-garage', name: 'Hauptwerkstatt Stadt', x: -1090, z: 225, yaw: Math.PI / 2 },
  { id: '#W2', garageId: 'north-garage', name: 'Nord-Werkstatt', x: -1090, z: -275, yaw: Math.PI / 2 },
  { id: '#W3', garageId: 'port-garage', name: 'Port Garage / Hafenwerkstatt', x: w3World.x, z: w3World.z, yaw: 0 },
  { id: '#W4', garageId: 'airport-garage', name: 'Ost-/Flughafen-Werkstatt', x: 520, z: -120, yaw: -Math.PI / 2 },
];

// 10 Architectural Building Variants (B1-B10) with EXACT spec footprints (InstancedMesh)
export const BUILDING_TYPES = [
  { id: 'B1', name: 'Moderne Apartmentblocks', w: 30, d: 30, h: 42, wallColor: 0xdbe3ec, roofColor: 0x475569, roofStyle: 'flat_parapet', windowColor: 0xfef08a },
  { id: 'B2', name: 'Reihenhäuser / Wohnzeilen', w: 35, d: 25, h: 15, wallColor: 0xfef3c7, roofColor: 0xb91c1c, roofStyle: 'pitched', windowColor: 0xfde68a },
  { id: 'B3', name: 'Gewerbe- & Büroblocks', w: 45, d: 35, h: 34, wallColor: 0xcbd5e1, roofColor: 0x334155, roofStyle: 'flat_ac', windowColor: 0x7dd3fc },
  { id: 'B4', name: 'Industrie- & Lagerhallen', w: 60, d: 40, h: 18, wallColor: 0x94a3b8, roofColor: 0x1e293b, roofStyle: 'awning', windowColor: 0xbae6fd },
  { id: 'B5', name: 'Vorstadthäuser / Einfamilienhäuser', w: 25, d: 20, h: 11, wallColor: 0xf8fafc, roofColor: 0xc2410c, roofStyle: 'hip', windowColor: 0xfef9c3 },
  { id: 'B6', name: 'Mehrstöckige Bürokomplexe', w: 50, d: 45, h: 52, wallColor: 0xb8c4d0, roofColor: 0x1e293b, roofStyle: 'stepped', windowColor: 0x38bdf8 },
  { id: 'B7', name: 'Niedrige Klinker- / Backsteingebäude', w: 40, d: 30, h: 16, wallColor: 0xb45309, roofColor: 0x78350f, roofStyle: 'flat_parapet', windowColor: 0xfde047 },
  { id: 'B8', name: 'Glas- & Hochhäuser', w: 55, d: 45, h: 78, wallColor: 0x64748b, roofColor: 0x0f172a, roofStyle: 'stepped', windowColor: 0x38bdf8 },
  { id: 'B9', name: 'Eckgeschäfte / Einzelhandel', w: 30, d: 30, h: 14, wallColor: 0xf1f5f9, roofColor: 0x0f766e, roofStyle: 'awning', windowColor: 0xfef08a },
  { id: 'B10', name: 'Duplex-Villen / Stadthäuser', w: 35, d: 30, h: 16, wallColor: 0xfde68a, roofColor: 0x2563eb, roofStyle: 'pitched', windowColor: 0xfef9c3 },
];

// ============================================================================
// ZONE 4: FLUGHAFEN / AIRPORT (NE: planX 1800..3600, planY 2600..3600)
// ============================================================================
const lhWorld = planToWorld(3750, 2950); // x: 1650, z: -850
const rwAngleRad = Math.atan2(855, 1110);

export const RUNWAY_CONFIG = {
  id: '#20-RW',
  name: 'Runway 09/27 (1400m x 45m)',
  x1: 200,
  z1: -1360,
  x2: 1310,
  z2: -505,
  halfW: 22.5, // Exact spec: W = 45 m
  elevation: 3.1,
  apronOffset: 160,
  apronHalfW: 140, // Apron 620m x 280m
  taxiwayWidth: 22,
  xMin: 200,
  xMax: 1310,
  zCenter: -932,
};

export const AIRPORT_LANDMARKS = {
  terminal: {
    id: '#20',
    name: 'Main Terminal',
    x: 620,
    z: -660,
    w: 180,
    d: 65,
    h: 24,
    rotY: -rwAngleRad,
  },
  controlTower: {
    id: '#21',
    name: 'Control Tower',
    x: 470,
    z: -775,
    w: 35,
    d: 35,
    h: 45,
  },
  mainHangar: {
    id: '#22',
    name: 'Main Hangar',
    x: 340,
    z: -950,
    w: 130,
    d: 75,
    h: 24,
    rotY: -rwAngleRad,
  },
  secondaryHangar: {
    id: '#23',
    name: 'Secondary Hangar',
    x: 180,
    z: -1080,
    w: 90,
    d: 63,
    h: 20,
    rotY: -rwAngleRad,
  },
  radioTower: {
    id: '#23-RT',
    name: 'North Radio Beacon',
    x: 680,
    z: -1680,
  },
  lighthouse: {
    id: '#24',
    name: 'Lighthouse (Leuchtturm)',
    planX: 3750,
    planY: 2950,
    x: lhWorld.x,
    z: lhWorld.z,
    w: 25,
    d: 25,
    h: 22,
  },
};

// ============================================================================
// ZONE 5: SUMPF & WETLANDS (SW: planX 600..1800, planY 200..1300)
// ============================================================================
export const SWAMP_CONFIG = {
  id: '#30',
  center: { x: -820, z: 1120 },
  lakes: [
    { x: -820, z: 1120, rx: 220, rz: 165 },
    { x: -1140, z: 980, rx: 145, rz: 115 },
    { x: -520, z: 1260, rx: 165, rz: 120 }, // #32 River Estuary basin (W ~ 110m+)
  ],
  mudPits: [
    { x: -1060, z: 1180, rx: 140, rz: 105 },
    { x: -720, z: 1340, rx: 150, rz: 110 },
    { x: -1260, z: 1260, rx: 120, rz: 95 },
    { x: -460, z: 920, rx: 115, rz: 85 },
  ],
  boardwalkPoi: { id: '#30', name: 'Marsh Boardwalk (740m)', x: -820, z: 1120 },
  swampBridgePoi: { id: '#31', name: 'Swampland Bridge (180m x 12m)', x: -140, z: 1020 },
  estuaryPoi: { id: '#32', name: 'River Estuary (W=110m)', x: -420, z: 1480 },
  outpost: { id: '#33', name: 'Southern Outpost (45m x 35m)', x: -1160, z: 1640, w: 45, d: 35, h: 11 },
  islets: [
    { id: '#31', name: 'Sumpf-Insel Ost', x: -40, z: 1080, r: 95, hasWatchtower: true },
    { id: '#32', name: 'River Estuary Insel', x: -240, z: 1600, r: 105, hasWatchtower: false },
    { id: '#33', name: 'Southern Outpost Insel', x: -1160, z: 1640, r: 115, hasWatchtower: false },
    { id: '#32b', name: 'Süd-Felsinsel', x: -680, z: 1620, r: 90, hasWatchtower: false },
  ],
  woodenBridges: [
    // #31 Swampland Bridge (180m x 12m, halfW = 6)
    { id: '#31', x1: -200, z1: 860, x2: -40, z2: 1020, halfW: 6, deckY: 2.8 },
    // Connecting bridges between southern rocky islets & boardwalks (total ~740m+)
    { x1: -40, z1: 1140, x2: -220, z2: 1540, halfW: 6, deckY: 2.8 },
    { x1: -300, z1: 1600, x2: -620, z2: 1620, halfW: 6, deckY: 2.8 },
    { x1: -740, z1: 1620, x2: -1080, z2: 1640, halfW: 6, deckY: 2.8 },
    { x1: -1160, z1: 1560, x2: -1240, z2: 1180, halfW: 6, deckY: 2.8 },
    { x1: -980, z1: 960, x2: -700, z2: 1260, halfW: 6, deckY: 2.5 },
    { x1: -660, z1: 1280, x2: -260, z2: 1540, halfW: 6, deckY: 2.5 },
  ],
};

// ============================================================================
// ZONE 6: INSEL / RESORT ISLAND (SE: planX 2500..3600, planY 200..1100)
// ============================================================================
// #41 Main Island Bridge: L = 850m, W = 18m (halfW = 9m, 2 lanes + sidewalk)
export const MAIN_BRIDGE_CONFIG = {
  id: '#41',
  name: 'Main Island Bridge (850m x 18m)',
  x1: 380,
  z1: 540,
  x2: 981,
  z2: 1141, // hypot(601, 601) = 850.0 m exact!
  halfW: 9.0, // W = 18 m
  baseY: 2.6,
  archH: 13.5,
};

export const RESORT_ISLAND_CONFIG = {
  id: '#40',
  name: 'Coastal Village & Resort',
  cx: 1150,
  cz: 1320,
  rx: 460, // ~920m long
  rz: 260,
  angle: -0.64,
  roadStart: { x: 820, z: 1560 },
  roadEnd: { x: 1480, z: 1050 }, // ~835m spine + loop
  crossStart: { x: 981, z: 1141 },
  crossEnd: { x: 1250, z: 1410 },
  marinaPoi: { id: '#42', name: 'Ferry Pier & Marina (220m x 115m, Pier 140m)', x: 860, z: 1240 },
  ferryPier: { x: 900, z: 1220, yaw: -Math.PI * 0.65, length: 140, width: 12 },
  docks: [
    { x: 900, z: 1560, yaw: Math.PI * 0.85, sail: false },
    { x: 1080, z: 1530, yaw: Math.PI * 0.72, sail: true },
    { x: 1250, z: 1460, yaw: Math.PI * 0.62, sail: false },
    { x: 1420, z: 1310, yaw: Math.PI * 0.45, sail: true },
    { x: 1490, z: 1120, yaw: Math.PI * 0.2, sail: false },
    { x: 1340, z: 1000, yaw: -Math.PI * 0.25, sail: true },
  ],
};

// ============================================================================
// SECTION 8: FULL ROAD NETWORK (VERKEHRSNETZ)
// ============================================================================
export const ROAD_NETWORK = [
  // Main Southern Boulevard (City South -> Bridge Approach)
  { id: 'boulevard', x1: -1240, z1: 580, x2: 260, z2: 580, width: 22, type: 'highway' },
  { id: 'bridge-approach', x1: 260, z1: 580, x2: 380, z2: 540, width: 18, type: 'connector' },

  // North-South Eastern City Avenue (x = 60)
  { id: 'east-ave', x1: 60, z1: -1460, x2: 60, z2: 580, width: 18, type: 'connector' },

  // Stadtzentrum -> Flughafen Main Road (L ~ 1480 m, W = 16 m)
  { id: 'city-airport-1', x1: 60, z1: 100, x2: 380, z2: -220, width: 16, type: 'connector' },
  { id: 'city-airport-2', x1: 380, z1: -220, x2: 560, z2: -580, width: 16, type: 'connector' },

  // Eastern Airport-to-Bridge Road (passes #W4)
  { id: 'airport-bridge-1', x1: 560, z1: -580, x2: 520, z2: -120, width: 16, type: 'connector' },
  { id: 'airport-bridge-2', x1: 520, z1: -120, x2: 380, z2: 320, width: 16, type: 'connector' },
  { id: 'airport-bridge-3', x1: 380, z1: 320, x2: 380, z2: 540, width: 16, type: 'connector' },

  // Coastal Highway (Hafen - Berg - Flughafen, L ~ 3850 m, W = 16 m)
  { id: 'coastal-hw-1', x1: -1360, z1: -400, x2: -1480, z2: -960, width: 16, type: 'highway' },
  { id: 'coastal-hw-2', x1: -1480, z1: -960, x2: -1120, z2: -1620, width: 16, type: 'highway' },
  { id: 'coastal-hw-3', x1: -1120, z1: -1620, x2: 60, z2: -1460, width: 16, type: 'highway' },
  { id: 'coastal-hw-4', x1: 60, z1: -1460, x2: 640, z2: -1640, width: 16, type: 'connector' },

  // Harbor Connectors
  { id: 'harbor-north', x1: -1500, z1: -400, x2: -1220, z2: -400, width: 18, type: 'connector' },
  { id: 'harbor-mid', x1: -1500, z1: -150, x2: -1220, z2: -150, width: 18, type: 'connector' },
  { id: 'harbor-south', x1: -1480, z1: 100, x2: -1220, z2: 100, width: 18, type: 'connector' },
  { id: 'harbor-garage-link', x1: -1320, z1: 580, x2: -1220, z2: 580, width: 16, type: 'connector' },

  // Airport to Lighthouse (#24)
  { id: 'lighthouse-road', x1: 1260, z1: -540, x2: 1620, z2: -830, width: 14, type: 'connector' },

  // Stadtzentrum -> Sumpf Süd-Verbindung (L ~ 920 m, W = 14 m) & Sumpf-Zufahrt (W = 12 m)
  { id: 'swamp-south-link', x1: -200, z1: 580, x2: -200, z2: 860, width: 14, type: 'trail' },
  { id: 'swamp-west-link', x1: -1120, z1: 580, x2: -1240, z2: 1180, width: 12, type: 'trail' },

  // Resort Island (#40) Coastal Loop Road (W = 12 m)
  {
    id: 'island-ave',
    x1: RESORT_ISLAND_CONFIG.roadStart.x,
    z1: RESORT_ISLAND_CONFIG.roadStart.z,
    x2: RESORT_ISLAND_CONFIG.roadEnd.x,
    z2: RESORT_ISLAND_CONFIG.roadEnd.z,
    width: 12,
    type: 'connector',
  },
  {
    id: 'island-cross',
    x1: RESORT_ISLAND_CONFIG.crossStart.x,
    z1: RESORT_ISLAND_CONFIG.crossStart.z,
    x2: RESORT_ISLAND_CONFIG.crossEnd.x,
    z2: RESORT_ISLAND_CONFIG.crossEnd.z,
    width: 12,
    type: 'connector',
  },
];

// Complete Numbered POI Registry (#01-#42, #W1-#W4)
export const MAP_POIS = [
  { id: '#01', name: 'Mountain Summit (410m)', zone: 'mountain', x: MOUNTAIN_CONFIG.x, z: MOUNTAIN_CONFIG.z },
  { id: '#02', name: 'Switchback Pass & Ridge Road', zone: 'mountain', x: MOUNTAIN_CONFIG.switchbackPoi.x, z: MOUNTAIN_CONFIG.switchbackPoi.z },
  { id: '#03', name: 'Mountain Viewpoint Lodge', zone: 'mountain', x: MOUNTAIN_CONFIG.lodgePoi.x, z: MOUNTAIN_CONFIG.lodgePoi.z },
  { id: '#04', name: 'Port Terminal', zone: 'harbor', x: HARBOR_CONFIG.terminal.x, z: HARBOR_CONFIG.terminal.z },
  { id: '#05', name: 'Port Warehouses', zone: 'harbor', x: HARBOR_CONFIG.warehouses.x, z: HARBOR_CONFIG.warehouses.z },
  { id: '#06', name: 'Port Authority & Cranes', zone: 'harbor', x: HARBOR_CONFIG.authority.x, z: HARBOR_CONFIG.authority.z },
  { id: '#10', name: 'Krankenhaus (Hospital)', zone: 'city', x: SPECIAL_BUILDINGS.hospital.x, z: SPECIAL_BUILDINGS.hospital.z },
  { id: '#11', name: 'Polizeistation', zone: 'city', x: SPECIAL_BUILDINGS.police.x, z: SPECIAL_BUILDINGS.police.z },
  { id: '#12', name: 'Feuerwehr (Fire Station)', zone: 'city', x: SPECIAL_BUILDINGS.fireStation.x, z: SPECIAL_BUILDINGS.fireStation.z },
  { id: '#13', name: 'Autohaus (Car Dealership)', zone: 'city', x: SPECIAL_BUILDINGS.dealership.x, z: SPECIAL_BUILDINGS.dealership.z },
  ...ENTERABLE_BUILDINGS.map((b) => ({ id: b.id, name: b.name, zone: 'city', enterable: true, x: b.x, z: b.z })),
  ...WORKSHOPS.map((w) => ({ id: w.id, name: w.name, zone: 'workshop', x: w.x, z: w.z })),
  { id: '#20', name: 'Main Terminal', zone: 'airport', x: AIRPORT_LANDMARKS.terminal.x, z: AIRPORT_LANDMARKS.terminal.z },
  { id: '#21', name: 'Control Tower (45m)', zone: 'airport', x: AIRPORT_LANDMARKS.controlTower.x, z: AIRPORT_LANDMARKS.controlTower.z },
  { id: '#22', name: 'Main Hangar', zone: 'airport', x: AIRPORT_LANDMARKS.mainHangar.x, z: AIRPORT_LANDMARKS.mainHangar.z },
  { id: '#23', name: 'Secondary Hangar', zone: 'airport', x: AIRPORT_LANDMARKS.secondaryHangar.x, z: AIRPORT_LANDMARKS.secondaryHangar.z },
  { id: '#24', name: 'Lighthouse (22m)', zone: 'airport', x: AIRPORT_LANDMARKS.lighthouse.x, z: AIRPORT_LANDMARKS.lighthouse.z },
  { id: '#30', name: 'Marsh Boardwalk', zone: 'swamp', x: SWAMP_CONFIG.boardwalkPoi.x, z: SWAMP_CONFIG.boardwalkPoi.z },
  { id: '#31', name: 'Swampland Bridge', zone: 'swamp', x: SWAMP_CONFIG.swampBridgePoi.x, z: SWAMP_CONFIG.swampBridgePoi.z },
  { id: '#32', name: 'River Estuary', zone: 'swamp', x: SWAMP_CONFIG.estuaryPoi.x, z: SWAMP_CONFIG.estuaryPoi.z },
  { id: '#33', name: 'Southern Outpost', zone: 'swamp', x: SWAMP_CONFIG.outpost.x, z: SWAMP_CONFIG.outpost.z },
  { id: '#40', name: 'Coastal Village & Resort', zone: 'island', x: RESORT_ISLAND_CONFIG.cx, z: RESORT_ISLAND_CONFIG.cz },
  { id: '#41', name: 'Main Island Bridge (850m)', zone: 'island', x: (MAIN_BRIDGE_CONFIG.x1 + MAIN_BRIDGE_CONFIG.x2) / 2, z: (MAIN_BRIDGE_CONFIG.z1 + MAIN_BRIDGE_CONFIG.z2) / 2 },
  { id: '#42', name: 'Ferry Pier & Marina', zone: 'island', x: RESORT_ISLAND_CONFIG.marinaPoi.x, z: RESORT_ISLAND_CONFIG.marinaPoi.z },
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

          let typeIdx;
          if (isEastResidential) {
            const resPool = [0, 1, 4, 8, 9, 1, 4, 9]; // B1, B2, B5, B9, B10
            typeIdx = resPool[Math.floor(rand() * resPool.length)];
          } else if (ix === 0) {
            const westPool = [2, 3, 5, 6, 7, 8]; // B3, B4, B6, B7, B8, B9
            typeIdx = westPool[Math.floor(rand() * westPool.length)];
          } else {
            typeIdx = Math.floor(rand() * BUILDING_TYPES.length);
          }

          const rotY = Math.floor(rand() * 4) * (Math.PI / 2);
          const scaleY = 0.85 + rand() * 0.32;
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
