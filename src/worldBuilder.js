import * as THREE from 'three';
import {
  WORLD_SIZE,
  HALF_WORLD,
  HIGHWAY_HALF_W,
  CONNECTOR_HALF_W,
  RUNWAY,
  MUD_PITS,
  CITY_STREETS_X,
  CITY_STREETS_Z,
  getTerrainHeight,
  getMudFactor,
  isOnHighway,
  isOnConnectorRoad,
  isOnCityStreet,
  isOnAirportTarmac,
  isOnForestTrail,
  addBoxCollider,
  addCircleCollider,
} from './worldData.js';

// Seeded PRNG so the world is always deterministic & well-balanced
function createRng(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildWorld(scene) {
  const rng = createRng(1337);
  const nightEmissives = []; // { mat, maxIntensity }
  const streetLampLights = [];

  // 1. TERRAIN MESH (vertex colored)
  const segs = 160;
  const terrainGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const col = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = getTerrainHeight(x, z);
    posAttr.setY(i, y);

    if (isOnHighway(x, z) || isOnConnectorRoad(x, z)) {
      col.setHex(0x2d333b);
    } else if (x < 0 && z < 0) {
      // City
      col.setHex(isOnCityStreet(x, z) ? 0x333942 : 0x5c6470);
    } else if (x >= 0 && z < 0) {
      // Desert
      const shade = 0.92 + 0.08 * Math.sin(x * 0.05 + z * 0.04);
      col.setRGB(0.86 * shade, 0.72 * shade, 0.44 * shade);
    } else if (x < 0 && z >= 0) {
      // Forest & Mud
      const mud = getMudFactor(x, z);
      if (mud > 0.05) {
        col.setHex(0x4a3420).lerp(new THREE.Color(0x362415), mud);
      } else if (isOnForestTrail(x, z)) {
        col.setHex(0x8a6d4b);
      } else {
        const shade = 0.9 + 0.1 * Math.sin(x * 0.04) * Math.cos(z * 0.04);
        col.setRGB(0.22 * shade, 0.46 * shade, 0.23 * shade);
      }
    } else {
      // Airport
      col.setHex(isOnAirportTarmac(x, z) ? 0x4b5563 : 0x4c7c44);
    }

    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // Glossy mud puddles in the forest for visual clarity
  const mudPuddleMat = new THREE.MeshStandardMaterial({
    color: 0x3d2817,
    roughness: 0.18,
    metalness: 0.15,
  });
  for (const pit of MUD_PITS) {
    const geo = new THREE.CircleGeometry(1, 24);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mudPuddleMat);
    mesh.scale.set(pit.rx * 0.88, 1, pit.rz * 0.88);
    mesh.position.set(pit.x, -0.05, pit.z);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  // 2. AUTOBAHN (HIGHWAY) & CONNECTOR ROAD MARKINGS
  buildHighway(scene, nightEmissives);

  // 3. CITY (NW Quadrant)
  const buildingPositions = buildCity(scene, rng, nightEmissives);

  // 4. DESERT (NE Quadrant)
  buildDesert(scene, rng);

  // 5. FOREST & MUD (SW Quadrant)
  buildForest(scene, rng);

  // 6. AIRPORT (SE Quadrant)
  const airportRefs = buildAirport(scene, nightEmissives);

  // World boundary fence / subtle border posts
  const borderMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.8 });
  const borderGeo = new THREE.BoxGeometry(WORLD_SIZE, 2.5, 1.5);
  const northWall = new THREE.Mesh(borderGeo, borderMat);
  northWall.position.set(0, 1.25, -HALF_WORLD + 1);
  scene.add(northWall);
  const southWall = northWall.clone();
  southWall.position.set(0, 1.25, HALF_WORLD - 1);
  scene.add(southWall);
  const eastWall = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.5, WORLD_SIZE), borderMat);
  eastWall.position.set(HALF_WORLD - 1, 1.25, 0);
  scene.add(eastWall);
  const westWall = eastWall.clone();
  westWall.position.set(-HALF_WORLD + 1, 1.25, 0);
  scene.add(westWall);

  return {
    buildingPositions,
    update(dt, nightFactor) {
      if (airportRefs.radarDish) {
        airportRefs.radarDish.rotation.y += dt * 1.4;
      }
      for (const item of nightEmissives) {
        item.mat.emissiveIntensity = nightFactor * item.maxIntensity;
      }
      for (const l of streetLampLights) {
        l.intensity = nightFactor * 1.6;
      }
    },
  };
}

function buildHighway(scene, nightEmissives) {
  // Crisp asphalt overlay slightly above y=0
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.85 });
  const hw = new THREE.Mesh(new THREE.PlaneGeometry(WORLD_SIZE, HIGHWAY_HALF_W * 2), roadMat);
  hw.rotation.x = -Math.PI / 2;
  hw.position.y = 0.03;
  hw.receiveShadow = true;
  scene.add(hw);

  // Connector road N-S
  const conn = new THREE.Mesh(new THREE.PlaneGeometry(CONNECTOR_HALF_W * 2, WORLD_SIZE), roadMat);
  conn.rotation.x = -Math.PI / 2;
  conn.position.y = 0.025;
  conn.receiveShadow = true;
  scene.add(conn);

  // Solid white edge lines along Autobahn
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const edgeGeo = new THREE.PlaneGeometry(WORLD_SIZE, 0.35);
  for (const zOff of [-12.5, 12.5]) {
    const line = new THREE.Mesh(edgeGeo, whiteMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(0, 0.05, zOff);
    scene.add(line);
  }

  // Dashed lane dividers (instanced for performance)
  const dashGeo = new THREE.PlaneGeometry(6, 0.28);
  dashGeo.rotateX(-Math.PI / 2);
  const dashCount = 54 * 2;
  const dashes = new THREE.InstancedMesh(dashGeo, whiteMat, dashCount);
  const dummy = new THREE.Object3D();
  let idx = 0;
  for (const zOff of [-6.2, 6.2]) {
    for (let x = -380; x <= 380; x += 14.5) {
      if (idx >= dashCount) break;
      dummy.position.set(x, 0.05, zOff);
      dummy.updateMatrix();
      dashes.setMatrixAt(idx++, dummy.matrix);
    }
  }
  scene.add(dashes);

  // Connector road center dashes
  const cDashGeo = new THREE.PlaneGeometry(0.28, 6);
  cDashGeo.rotateX(-Math.PI / 2);
  const cDashes = new THREE.InstancedMesh(cDashGeo, whiteMat, 56);
  let cIdx = 0;
  for (let z = -380; z <= 380; z += 14.5) {
    if (Math.abs(z) < 18) continue;
    if (cIdx >= 56) break;
    dummy.position.set(0, 0.05, z);
    dummy.updateMatrix();
    cDashes.setMatrixAt(cIdx++, dummy.matrix);
  }
  scene.add(cDashes);

  // Concrete median barrier segments with breaks at x = -200, 0, +200 for crossing
  const medianMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.75 });
  const segments = [
    [-385, -220],
    [-180, -24],
    [24, 180],
    [220, 385],
  ];
  for (const [x1, x2] of segments) {
    const len = x2 - x1;
    const cx = (x1 + x2) / 2;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.85, 0.9), medianMat);
    bar.position.set(cx, 0.425, 0);
    bar.castShadow = true;
    bar.receiveShadow = true;
    scene.add(bar);
    addBoxCollider(cx, 0, len, 1.0);
  }

  // Overhead Autobahn blue gantry signs
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.5, roughness: 0.5 });
  const signMat = new THREE.MeshStandardMaterial({
    color: 0x1d4ed8,
    emissive: 0x1e40af,
    emissiveIntensity: 0,
    roughness: 0.4,
  });
  nightEmissives.push({ mat: signMat, maxIntensity: 0.65 });

  for (const gx of [-260, -80, 120, 290]) {
    const group = new THREE.Group();
    const leftP = new THREE.Mesh(new THREE.BoxGeometry(0.7, 9, 0.7), pillarMat);
    leftP.position.set(0, 4.5, -15.2);
    const rightP = leftP.clone();
    rightP.position.set(0, 4.5, 15.2);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 31.2), pillarMat);
    beam.position.set(0, 8.8, 0);
    const board1 = new THREE.Mesh(new THREE.BoxGeometry(0.35, 2.2, 8.5), signMat);
    board1.position.set(0, 7.6, -6.5);
    const board2 = board1.clone();
    board2.position.set(0, 7.6, 6.5);
    group.add(leftP, rightP, beam, board1, board2);
    group.position.set(gx, 0, 0);
    scene.add(group);
    addBoxCollider(gx, -15.2, 1.0, 1.0);
    addBoxCollider(gx, 15.2, 1.0, 1.0);
  }

  // Highway lamp posts along outer edges
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfde047,
    emissiveIntensity: 0,
  });
  nightEmissives.push({ mat: lampBulbMat, maxIntensity: 2.2 });

  for (let x = -340; x <= 340; x += 68) {
    if (Math.abs(x) < 25) continue;
    for (const side of [-1, 1]) {
      const z = side * 15.5;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 7.5, 6), pillarMat);
      pole.position.set(x, 3.75, z);
      scene.add(pole);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.25, 1.4), lampBulbMat);
      bulb.position.set(x, 7.5, z - side * 1.1);
      scene.add(bulb);
    }
  }
}

function buildCity(scene, rng, nightEmissives) {
  const buildingPositions = [];

  // City asphalt streets
  const streetMat = new THREE.MeshStandardMaterial({ color: 0x2f3540, roughness: 0.88 });
  for (const sx of CITY_STREETS_X) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(16, 340), streetMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(sx, 0.02, -185);
    m.receiveShadow = true;
    scene.add(m);
  }
  for (const sz of CITY_STREETS_Z) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(340, 16), streetMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(-185, 0.02, sz);
    m.receiveShadow = true;
    scene.add(m);
  }

  // Create procedural window texture for buildings
  const winCanvas = document.createElement('canvas');
  winCanvas.width = 128;
  winCanvas.height = 256;
  const ctx = winCanvas.getContext('2d');
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 128, 256);
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 6; col++) {
      ctx.fillStyle = Math.random() > 0.28 ? '#fde68a' : '#334155';
      ctx.fillRect(8 + col * 19, 10 + row * 20, 12, 12);
    }
  }
  const winTex = new THREE.CanvasTexture(winCanvas);
  winTex.wrapS = THREE.RepeatWrapping;
  winTex.wrapT = THREE.RepeatWrapping;

  const palette = [0x64748b, 0x475569, 0x7c8aa0, 0x8b6f5c, 0x52657a, 0x94a3b8];
  const buildingMats = palette.map((hex) => {
    const m = new THREE.MeshStandardMaterial({
      color: hex,
      emissive: 0xffd27d,
      emissiveMap: winTex,
      emissiveIntensity: 0,
      roughness: 0.72,
    });
    nightEmissives.push({ mat: m, maxIntensity: 1.15 });
    return m;
  });

  // Populate city blocks between streets
  const blockCenters = [-48, -135, -225, -315];
  for (const bx of blockCenters) {
    for (const bz of blockCenters) {
      // Leave central plaza at (-135, -135) as a green city park!
      if (bx === -135 && bz === -135) {
        const park = new THREE.Mesh(
          new THREE.PlaneGeometry(58, 58),
          new THREE.MeshStandardMaterial({ color: 0x3b7a45, roughness: 0.95 })
        );
        park.rotation.x = -Math.PI / 2;
        park.position.set(bx, 0.04, bz);
        park.receiveShadow = true;
        scene.add(park);
        // Fountain in center
        const fBase = new THREE.Mesh(
          new THREE.CylinderGeometry(6, 6.5, 1.2, 16),
          new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.6 })
        );
        fBase.position.set(bx, 0.6, bz);
        scene.add(fBase);
        const fWater = new THREE.Mesh(
          new THREE.CylinderGeometry(5.2, 5.2, 1.3, 16),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.2 })
        );
        fWater.position.set(bx, 0.62, bz);
        scene.add(fWater);
        addCircleCollider(bx, bz, 6.5);
        continue;
      }

      // 2-3 buildings per block
      const offsets = [
        [-14, -14],
        [14, -14],
        [-14, 14],
        [14, 14],
      ];
      for (const [ox, oz] of offsets) {
        if (rng() < 0.18) continue;
        const cx = bx + ox;
        const cz = bz + oz;
        const w = 14 + rng() * 10;
        const d = 14 + rng() * 10;
        const h = 14 + rng() * 38;
        const mat = buildingMats[Math.floor(rng() * buildingMats.length)];
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        mesh.position.set(cx, h / 2, cz);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        scene.add(mesh);
        addBoxCollider(cx, cz, w, d);
        buildingPositions.push({ x: cx, z: cz, w, d });
      }
    }
  }

  return buildingPositions;
}

function buildDesert(scene, rng) {
  // Cacti (instanced trunks + arms)
  const cactusMat = new THREE.MeshStandardMaterial({ color: 0x2f7d32, roughness: 0.85 });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xb06b42, roughness: 0.92 });
  const rampMat = new THREE.MeshStandardMaterial({ color: 0x9a6b3e, roughness: 0.8 });

  for (let i = 0; i < 65; i++) {
    const x = 35 + rng() * 335;
    const z = -(35 + rng() * 335);
    const y = getTerrainHeight(x, z);

    const g = new THREE.Group();
    const h = 3.2 + rng() * 3.5;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.42, h, 7), cactusMat);
    trunk.position.y = h / 2;
    trunk.castShadow = true;
    g.add(trunk);

    const arm1 = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.28, 1.6, 6), cactusMat);
    arm1.position.set(0.65, h * 0.62, 0);
    arm1.rotation.z = -0.35;
    g.add(arm1);

    if (rng() > 0.35) {
      const arm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 1.4, 6), cactusMat);
      arm2.position.set(-0.6, h * 0.5, 0);
      arm2.rotation.z = 0.4;
      g.add(arm2);
    }

    g.position.set(x, y, z);
    g.rotation.y = rng() * Math.PI * 2;
    scene.add(g);
    addCircleCollider(x, z, 0.7);
  }

  // Desert red rock mesas & boulders
  for (let i = 0; i < 22; i++) {
    const x = 45 + rng() * 320;
    const z = -(45 + rng() * 320);
    const y = getTerrainHeight(x, z);
    const r = 3.5 + rng() * 7;
    const h = 3 + rng() * 9;
    const rock = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.7, r, h, 7), rockMat);
    rock.position.set(x, y + h / 2 - 0.5, z);
    rock.castShadow = true;
    rock.receiveShadow = true;
    scene.add(rock);
    addCircleCollider(x, z, r * 0.9);
  }

  // Desert oasis pond
  const oasisX = 210;
  const oasisZ = -190;
  const oasisY = getTerrainHeight(oasisX, oasisZ);
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(18, 24),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.15, metalness: 0.2 })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(oasisX, oasisY + 0.08, oasisZ);
  scene.add(water);

  // Decorative wooden stunt ramps in the desert
  for (const [rx, rz, rot] of [
    [110, -100, 0.4],
    [280, -130, -0.8],
  ]) {
    const ry = getTerrainHeight(rx, rz);
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(8, 1.4, 14), rampMat);
    ramp.position.set(rx, ry + 0.5, rz);
    ramp.rotation.y = rot;
    ramp.rotation.x = -0.18;
    ramp.castShadow = true;
    ramp.receiveShadow = true;
    scene.add(ramp);
  }
}

function buildForest(scene, rng) {
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3d24, roughness: 0.9 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x1e5631, roughness: 0.85 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.85 });

  let placed = 0;
  let attempts = 0;
  while (placed < 145 && attempts < 450) {
    attempts++;
    const x = -(28 + rng() * 345);
    const z = 28 + rng() * 345;
    // Keep forest trails & deep mud centers somewhat open so you can drive through
    if (isOnForestTrail(x, z)) continue;
    if (getMudFactor(x, z) > 0.45) continue;

    const y = getTerrainHeight(x, z);
    const tree = new THREE.Group();
    const scale = 0.85 + rng() * 0.75;

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.5, 4.2, 6), trunkMat);
    trunk.position.y = 2.1;
    trunk.castShadow = true;
    tree.add(trunk);

    if (rng() > 0.35) {
      // Pine tree
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(2.8, 5.5, 7), pineMat);
      c1.position.y = 5.4;
      c1.castShadow = true;
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(2.1, 4.5, 7), pineMat);
      c2.position.y = 8.0;
      c2.castShadow = true;
      tree.add(c1, c2);
    } else {
      // Broadleaf tree
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.7, 0), leafMat);
      crown.position.y = 5.8;
      crown.castShadow = true;
      tree.add(crown);
    }

    tree.position.set(x, y, z);
    tree.scale.setScalar(scale);
    scene.add(tree);
    addCircleCollider(x, z, 0.75 * scale);
    placed++;
  }

  // Wooden forest ranger cabin near (-65, 80)
  const cabinX = -65;
  const cabinZ = 80;
  const cabinY = getTerrainHeight(cabinX, cabinZ);
  const cabinWall = new THREE.Mesh(
    new THREE.BoxGeometry(11, 5.2, 8.5),
    new THREE.MeshStandardMaterial({ color: 0x7c4a26, roughness: 0.9 })
  );
  cabinWall.position.set(cabinX, cabinY + 2.6, cabinZ);
  cabinWall.castShadow = true;
  scene.add(cabinWall);
  const cabinRoof = new THREE.Mesh(
    new THREE.ConeGeometry(8.5, 3.6, 4),
    new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.85 })
  );
  cabinRoof.position.set(cabinX, cabinY + 6.9, cabinZ);
  cabinRoof.rotation.y = Math.PI / 4;
  cabinRoof.castShadow = true;
  scene.add(cabinRoof);
  addBoxCollider(cabinX, cabinZ, 11.2, 8.7);
}

function buildAirport(scene, nightEmissives) {
  const tarmacMat = new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.86 });
  const runwayMat = new THREE.MeshStandardMaterial({ color: 0x1f242d, roughness: 0.84 });
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const yellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

  // Apron concrete
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(185, 105), tarmacMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(137, 0.02, 112);
  apron.receiveShadow = true;
  scene.add(apron);

  // Taxiways
  for (const tx of [85, 195]) {
    const tw = new THREE.Mesh(new THREE.PlaneGeometry(20, 65), tarmacMat);
    tw.rotation.x = -Math.PI / 2;
    tw.position.set(tx, 0.022, 180);
    tw.receiveShadow = true;
    scene.add(tw);
    const tLine = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 58), yellowMat);
    tLine.rotation.x = -Math.PI / 2;
    tLine.position.set(tx, 0.04, 180);
    scene.add(tLine);
  }

  // Runway
  const rwLen = RUNWAY.xMax - RUNWAY.xMin;
  const rwCenterX = (RUNWAY.xMin + RUNWAY.xMax) / 2;
  const runway = new THREE.Mesh(new THREE.PlaneGeometry(rwLen, RUNWAY.halfW * 2), runwayMat);
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(rwCenterX, 0.03, RUNWAY.zCenter);
  runway.receiveShadow = true;
  scene.add(runway);

  // Runway centerline dashes
  for (let x = RUNWAY.xMin + 24; x <= RUNWAY.xMax - 24; x += 18) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(9, 0.65), whiteMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(x, 0.05, RUNWAY.zCenter);
    scene.add(dash);
  }

  // Runway threshold stripes (piano keys)
  for (const endX of [RUNWAY.xMin + 8, RUNWAY.xMax - 8]) {
    for (let zOff = -11; zOff <= 11; zOff += 3.6) {
      const key = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.4), whiteMat);
      key.rotation.x = -Math.PI / 2;
      key.position.set(endX, 0.05, RUNWAY.zCenter + zOff);
      scene.add(key);
    }
  }

  // Runway edge lights (glowing at night)
  const rwLightMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.4,
  });
  nightEmissives.push({ mat: rwLightMat, maxIntensity: 2.5 });
  const lightGeo = new THREE.SphereGeometry(0.45, 8, 8);
  for (let x = RUNWAY.xMin; x <= RUNWAY.xMax; x += 25) {
    for (const side of [-1, 1]) {
      const bulb = new THREE.Mesh(lightGeo, rwLightMat);
      bulb.position.set(x, 0.45, RUNWAY.zCenter + side * (RUNWAY.halfW + 1.2));
      scene.add(bulb);
    }
  }

  // Terminal building
  const termMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x7dd3fc,
    emissiveIntensity: 0,
    roughness: 0.15,
    metalness: 0.6,
  });
  nightEmissives.push({ mat: glassMat, maxIntensity: 1.0 });

  const terminal = new THREE.Mesh(new THREE.BoxGeometry(72, 11, 22), termMat);
  terminal.position.set(130, 5.5, 68);
  terminal.castShadow = true;
  terminal.receiveShadow = true;
  scene.add(terminal);
  const termGlass = new THREE.Mesh(new THREE.BoxGeometry(68, 6.5, 22.4), glassMat);
  termGlass.position.set(130, 5.5, 68);
  scene.add(termGlass);
  addBoxCollider(130, 68, 72.5, 22.5);

  // Control Tower
  const towerBase = new THREE.Mesh(new THREE.CylinderGeometry(4, 5.2, 24, 10), termMat);
  towerBase.position.set(205, 12, 72);
  towerBase.castShadow = true;
  scene.add(towerBase);
  const towerCab = new THREE.Mesh(new THREE.CylinderGeometry(7, 5, 5.5, 10), glassMat);
  towerCab.position.set(205, 26.5, 72);
  scene.add(towerCab);
  const towerRoof = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 7.6, 1.2, 10), termMat);
  towerRoof.position.set(205, 29.6, 72);
  scene.add(towerRoof);
  const radarDish = new THREE.Mesh(
    new THREE.BoxGeometry(5.5, 1.1, 0.6),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 })
  );
  radarDish.position.set(205, 31.5, 72);
  scene.add(radarDish);
  addCircleCollider(205, 72, 5.5);

  // Two arched Hangars
  const hangarMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.65, metalness: 0.25 });
  for (const hx of [265, 315]) {
    const hBody = new THREE.Mesh(new THREE.BoxGeometry(34, 12, 28), hangarMat);
    hBody.position.set(hx, 6, 90);
    hBody.castShadow = true;
    hBody.receiveShadow = true;
    scene.add(hBody);
    const hRoof = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 34, 12, 1, false, 0, Math.PI), hangarMat);
    hRoof.rotation.z = Math.PI / 2;
    hRoof.position.set(hx, 12, 90);
    scene.add(hRoof);
    addBoxCollider(hx, 90, 34.5, 28.5);
  }

  return { radarDish };
}
