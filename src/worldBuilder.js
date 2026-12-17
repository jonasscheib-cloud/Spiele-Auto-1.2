import * as THREE from 'three';
import { MAP_METRICS } from './mapConfig.js';
import {
  WORLD_SIZE,
  HALF_WORLD,
  WATER_LEVEL,
  MOUNTAIN_PEAK,
  SWAMP_LAKES,
  getIslandMask,
  getTerrainHeight,
  getLakeDepthFactor,
  getMudFactor,
  boxColliders,
  orientedBoxColliders,
  circleColliders,
} from './worldData.js';

function createRng(seed = 1337) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createOceanTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#125e91';
  ctx.fillRect(0, 0, 256, 256);
  const rng = createRng(777);
  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(56, 189, 248, 0.14)' : 'rgba(12, 74, 110, 0.22)';
    ctx.fillRect(rng() * 256, rng() * 256, 12 + rng() * 22, 2 + rng() * 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(42, 42);
  return tex;
}

// ============================================================================
// Empty 4200 m x 4200 m Base Terrain Builder
// - Zero buildings, zero roads, zero trees, zero props
// - Raw coastline, sandy beaches, flat grasslands, 410m NW mountain,
//   SW swamp/river basin, SE detached island & islets, surrounding ocean
// - Toggleable 500m debug coordinate grid (0m .. 4200m)
// ============================================================================
export function buildWorld(scene) {
  boxColliders.length = 0;
  orientedBoxColliders.length = 0;
  circleColliders.length = 0;

  // 1. Base Terrain Mesh (X: 0..4200m, Z: 0..4200m)
  buildBaseTerrain(scene);

  // 2. Surrounding Ocean & Shallow Swamp Basin Water
  const { waterMesh } = buildBaseWater(scene);

  // 3. Toggleable 500m Debug Coordinate Grid (0m .. 4200m)
  const debugGridGroup = buildDebugGrid(scene, MAP_METRICS.gridSpacing || 500);
  debugGridGroup.visible = true;

  return {
    buildingPositions: [],
    debugGridGroup,
    isDebugGridVisible() {
      return debugGridGroup.visible;
    },
    setDebugGridVisible(v) {
      debugGridGroup.visible = Boolean(v);
      return debugGridGroup.visible;
    },
    toggleDebugGrid() {
      debugGridGroup.visible = !debugGridGroup.visible;
      return debugGridGroup.visible;
    },
    update(dt, nightFactor = 0, nowSec = 0) {
      if (waterMesh) {
        waterMesh.position.y = WATER_LEVEL + Math.sin(nowSec * 1.1) * 0.08;
        if (waterMesh.material.map) {
          waterMesh.material.map.offset.x = (nowSec * 0.008) % 1;
          waterMesh.material.map.offset.y = (nowSec * 0.005) % 1;
        }
      }
    },
  };
}

function buildBaseTerrain(scene) {
  const segs = 264;
  const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segs, segs);
  geo.rotateX(-Math.PI / 2);
  // Shift plane so vertices span X in [0..4200] and Z in [0..4200]
  geo.translate(HALF_WORLD, 0, HALF_WORLD);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = getTerrainHeight(x, z);
    pos.setY(i, h);

    const { margin, islandId } = getIslandMask(x, z);
    const lakeF = getLakeDepthFactor(x, z);
    const mud = getMudFactor(x, z);

    if (h < WATER_LEVEL - 0.12) {
      if (lakeF > 0.08) {
        c.set('#3d5a37'); // Swamp / river basin bed
      } else if (margin > -90) {
        c.set('#22b8cf'); // Bright turquoise coastal shallows
      } else {
        c.set('#0f4c75'); // Deep ocean floor
      }
    } else if (margin < 56) {
      c.set(islandId === 'islet' ? '#c8bb96' : '#e6cf99'); // Golden beach sand
    } else if (h > 290) {
      // High alpine granite & light rocky ridge near 410m peak
      const t = Math.min(1, (h - 290) / 120);
      c.setRGB(0.58 + t * 0.24, 0.59 + t * 0.23, 0.6 + t * 0.24);
    } else if (h > 55) {
      // Mountain rock slopes
      const t = Math.min(1, (h - 55) / 235);
      c.setRGB(0.42 + t * 0.16, 0.46 + t * 0.13, 0.41 + t * 0.18);
    } else if (h > 18 && Math.hypot(x - MOUNTAIN_PEAK.x, z - MOUNTAIN_PEAK.z) < MOUNTAIN_PEAK.radius + 140) {
      c.set('#557348'); // Mountain foothills
    } else if (mud > 0.1 || lakeF > 0.02) {
      c.set('#5f5534'); // Marshy wetland grass / mud bank
    } else {
      // Natural flat grassland
      const shade = 0.94 + Math.sin(x * 0.012) * Math.cos(z * 0.012) * 0.06;
      c.setRGB(0.32 * shade, 0.58 * shade, 0.26 * shade);
    }

    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  scene.add(mesh);
}

function buildBaseWater(scene) {
  const oceanTex = createOceanTexture();
  const geo = new THREE.PlaneGeometry(WORLD_SIZE * 2.4, WORLD_SIZE * 2.4);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    map: oceanTex,
    color: 0x1b7eb8,
    roughness: 0.22,
    metalness: 0.15,
    transparent: true,
    opacity: 0.84,
  });
  const waterMesh = new THREE.Mesh(geo, mat);
  waterMesh.position.set(HALF_WORLD, WATER_LEVEL, HALF_WORLD);
  waterMesh.receiveShadow = true;
  scene.add(waterMesh);

  // Shallow swamp water sheen in SW basins
  const swampMat = new THREE.MeshStandardMaterial({
    color: 0x4d6b3c,
    roughness: 0.35,
    metalness: 0.08,
    transparent: true,
    opacity: 0.86,
  });
  for (const lk of SWAMP_LAKES) {
    const pond = new THREE.Mesh(new THREE.CircleGeometry(1, 28), swampMat);
    pond.rotation.x = -Math.PI / 2;
    pond.scale.set(lk.rx * 0.94, lk.rz * 0.94, 1);
    pond.position.set(lk.x, WATER_LEVEL + 0.1, lk.z);
    scene.add(pond);
  }

  return { waterMesh };
}

// ============================================================================
// Toggleable 500m Terrain-Following Debug Coordinate Grid (0m .. 4200m)
// ============================================================================
function buildDebugGrid(scene, step = 500) {
  const group = new THREE.Group();
  const samples = 140;

  const gridLineMat = new THREE.LineBasicMaterial({
    color: 0xe2e8f0,
    transparent: true,
    opacity: 0.55,
  });
  const borderMat = new THREE.LineBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.9,
  });

  const ticks = [];
  for (let v = 0; v <= WORLD_SIZE; v += step) ticks.push(v);
  if (ticks[ticks.length - 1] !== WORLD_SIZE) ticks.push(WORLD_SIZE);

  // North-South lines (constant X)
  for (const x of ticks) {
    const isBorder = x === 0 || x === WORLD_SIZE;
    const pts = [];
    for (let i = 0; i <= samples; i++) {
      const z = (i / samples) * WORLD_SIZE;
      const y = Math.max(getTerrainHeight(x, z), WATER_LEVEL) + 0.65;
      pts.push(new THREE.Vector3(x, y, z));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    group.add(new THREE.Line(geo, isBorder ? borderMat : gridLineMat));
  }

  // West-East lines (constant Z)
  for (const z of ticks) {
    const isBorder = z === 0 || z === WORLD_SIZE;
    const pts = [];
    for (let i = 0; i <= samples; i++) {
      const x = (i / samples) * WORLD_SIZE;
      const y = Math.max(getTerrainHeight(x, z), WATER_LEVEL) + 0.65;
      pts.push(new THREE.Vector3(x, y, z));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    group.add(new THREE.Line(geo, isBorder ? borderMat : gridLineMat));
  }

  scene.add(group);
  return group;
}
