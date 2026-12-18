import * as THREE from 'three';
import {
  CITY_GRID,
  ROAD_NETWORK,
  MAP_POIS,
  AIRPORT_MAIN_ROAD,
  SWAMP_ACCESS_ROAD,
  SWAMP_BRIDGE,
  SWAMP_BOARDWALKS,
  SWAMP_MUD_TRACKS,
  ISLAND_APPROACH_ROAD,
  ISLAND_LOOP_ROAD,
  ISLAND_MARINA,
} from './mapConfig.js';
import {
  WORLD_SIZE,
  HALF_WORLD,
  WATER_LEVEL,
  HIGHWAY_HALF_W,
  CONNECTOR_HALF_W,
  RUNWAY,
  RUNWAY_LENGTH,
  RUNWAY_DIR_X,
  RUNWAY_DIR_Z,
  RUNWAY_PERP_X,
  RUNWAY_PERP_Z,
  SWAMP_LAKES,
  MUD_PITS,
  CITY_STREETS_X,
  CITY_STREETS_Z,
  CITY_STREET_HALF_W,
  MOUNTAIN_PEAK,
  PORT_AREA,
  RADIO_TOWER_LOC,
  LIGHTHOUSE_LOC,
  MAIN_BRIDGE,
  SMALL_ISLAND,
  WOODEN_BRIDGES,
  MOUNTAIN_ROAD_PTS,
  MOUNTAIN_WEST_DESCENT_PTS,
  getIslandMask,
  getTerrainHeight,
  isInCityBounds,
} from './worldData.js';

export class Minimap {
  constructor(canvas, buildingPositions, scene, bigCanvas = null) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.size = canvas.width;
    this.buildings = buildingPositions || [];

    this.bgCanvas = document.createElement('canvas');
    this.bgCanvas.width = this.size;
    this.bgCanvas.height = this.size;

    this.bigCanvas = bigCanvas;
    this.bigCtx = bigCanvas ? bigCanvas.getContext('2d') : null;
    this.bigSize = bigCanvas ? bigCanvas.width : 0;
    this.bigBgCanvas = null;
    if (bigCanvas) {
      this.bigBgCanvas = document.createElement('canvas');
      this.bigBgCanvas.width = this.bigSize;
      this.bigBgCanvas.height = this.bigSize;
    }

    this.routeTarget = null; // { x, z }

    // 3D GPS Beacon in the world for the Route Planner
    this.beaconGroup = new THREE.Group();
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 160, 16, 1, true), beamMat);
    beam.position.y = 80;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(4.8, 6.8, 24),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.35;
    this.beaconGroup.add(beam, ring);
    this.beaconGroup.visible = false;
    if (scene) scene.add(this.beaconGroup);

    this._renderStaticMap(this.bgCanvas, this.size, this.buildings, false);
    if (this.bigBgCanvas) {
      this._renderStaticMap(this.bigBgCanvas, this.bigSize, this.buildings, true);
    }

    this._bindRouteClick(this.canvas, this.size, 18);
    if (this.bigCanvas) {
      this._bindRouteClick(this.bigCanvas, this.bigSize, 26);
    }
  }

  _toMap(val, size) {
    return (val / WORLD_SIZE) * size;
  }

  _toWorld(px, size) {
    return (px / size) * WORLD_SIZE;
  }

  _scale(len, size) {
    return (len / WORLD_SIZE) * size;
  }

  _bindRouteClick(targetCanvas, size, toggleTolerancePx) {
    targetCanvas.addEventListener('click', (e) => {
      const rect = targetCanvas.getBoundingClientRect();
      const px = ((e.clientX - rect.left) / rect.width) * size;
      const pz = ((e.clientY - rect.top) / rect.height) * size;

      if (this.routeTarget) {
        const tx = this._toMap(this.routeTarget.x, size);
        const tz = this._toMap(this.routeTarget.z, size);
        const tol = (toggleTolerancePx / Math.max(rect.width, 1)) * size;
        if (Math.hypot(px - tx, pz - tz) <= tol) {
          this.clearRoute();
          return;
        }
      }

      this.setRouteTarget(this._toWorld(px, size), this._toWorld(pz, size));
    });
  }

  setRouteTarget(x, z) {
    this.routeTarget = { x, z };
    const y = Math.max(0, getTerrainHeight(x, z));
    this.beaconGroup.position.set(x, y, z);
    this.beaconGroup.visible = true;
  }

  clearRoute() {
    this.routeTarget = null;
    this.beaconGroup.visible = false;
  }

  _renderStaticMap(targetCanvas, size, buildings, showRegionLabels) {
    const ctx = targetCanvas.getContext('2d');
    const toMap = (v) => this._toMap(v, size);
    const sc = (l) => this._scale(l, size);

    // 1. Pixel-accurate 0..4200m base terrain silhouette, beaches, 410m mountain, swamp/river & SE island
    const gridRes = size > 300 ? 240 : 120;
    const off = document.createElement('canvas');
    off.width = gridRes;
    off.height = gridRes;
    const octx = off.getContext('2d');
    const img = octx.createImageData(gridRes, gridRes);
    const d = img.data;

    for (let py = 0; py < gridRes; py++) {
      const wz = ((py + 0.5) / gridRes) * WORLD_SIZE;
      for (let px = 0; px < gridRes; px++) {
        const wx = ((px + 0.5) / gridRes) * WORLD_SIZE;
        const { margin, islandId } = getIslandMask(wx, wz);
        const h = getTerrainHeight(wx, wz);
        let r = 36, g = 114, b = 170; // Deep ocean

        if (margin > -70 && margin <= 0) {
          r = 62; g = 158; b = 204; // Shallow turquoise coast
        } else if (margin > 0) {
          if (h < WATER_LEVEL - 0.05) {
            r = 56; g = 104; b = 82; // Swamp / river water
          } else if (wx >= PORT_AREA.xMin && wx <= PORT_AREA.xMax && wz >= PORT_AREA.zMin && wz <= PORT_AREA.zMax) {
            r = 124; g = 136; b = 150; // Zone 2 Industrial Port concrete
          } else if (isInCityBounds(wx, wz)) {
            r = 96; g = 108; b = 124; // Zone 3 Urban Center concrete
          } else if (margin < 54) {
            r = 228; g = 204; b = 148; // Sandy beach
          } else if (h > 260) {
            const t = Math.min(1, (h - 260) / 150);
            r = Math.round(145 + t * 65);
            g = Math.round(148 + t * 62);
            b = Math.round(150 + t * 64);
          } else if (h > 50) {
            const t = Math.min(1, (h - 50) / 210);
            r = Math.round(100 + t * 45);
            g = Math.round(115 + t * 33);
            b = Math.round(92 + t * 58);
          } else if (islandId === 'small') {
            r = 96; g = 156; b = 82;
          } else {
            r = 82; g = 148; b = 70; // Flat grassland
          }
        }
        const idx = (py * gridRes + px) * 4;
        d[idx] = r; d[idx + 1] = g; d[idx + 2] = b; d[idx + 3] = 255;
      }
    }
    octx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, 0, 0, size, size);

    // 2. Zone 4 Exact Apron, Diagonal Runway 09/27 (1400m x 45m) & 1480m Main Road to City
    if (RUNWAY.apronBounds) {
      const ab = RUNWAY.apronBounds;
      ctx.fillStyle = '#64748b';
      ctx.fillRect(toMap(ab.minX), toMap(ab.minZ), sc(ab.width), sc(ab.length));
    }
    const rCx = (RUNWAY.x1 + RUNWAY.x2) / 2;
    const rCz = (RUNWAY.z1 + RUNWAY.z2) / 2;
    const rwCanvasAng = Math.atan2(RUNWAY.z2 - RUNWAY.z1, RUNWAY.x2 - RUNWAY.x1);
    ctx.save();
    ctx.translate(toMap(rCx), toMap(rCz));
    ctx.rotate(rwCanvasAng);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-sc(RUNWAY_LENGTH / 2), -sc(RUNWAY.halfW), sc(RUNWAY_LENGTH), sc(RUNWAY.halfW * 2));
    ctx.restore();

    if (AIRPORT_MAIN_ROAD.pointsWorld.length >= 2) {
      ctx.save();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = Math.max(2.2, sc(AIRPORT_MAIN_ROAD.width));
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      AIRPORT_MAIN_ROAD.pointsWorld.forEach(([px, pz], idx) => {
        if (idx === 0) ctx.moveTo(toMap(px), toMap(pz));
        else ctx.lineTo(toMap(px), toMap(pz));
      });
      ctx.stroke();
      ctx.restore();
    }

    // 3. Zone 3 City Street Network (7 named streets from blueprint)
    if (CITY_GRID.streets && CITY_GRID.streets.length > 0) {
      ctx.save();
      ctx.strokeStyle = '#334155';
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      for (const st of CITY_GRID.streets) {
        if (!st.pointsWorld || st.pointsWorld.length < 2) continue;
        ctx.lineWidth = Math.max(1.8, sc(st.width));
        ctx.beginPath();
        st.pointsWorld.forEach(([px, pz], idx) => {
          if (idx === 0) ctx.moveTo(toMap(px), toMap(pz));
          else ctx.lineTo(toMap(px), toMap(pz));
        });
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Buildings footprint (Zones 1-6)
    ctx.fillStyle = '#94a3b8';
    for (const b of buildings) {
      ctx.fillRect(toMap(b.x - b.w / 2), toMap(b.z - b.d / 2), Math.max(1.5, sc(b.w)), Math.max(1.5, sc(b.d)));
    }

    // 5. Zone 1: #02 Serpentinenstraße & Westliche Bergabfahrt
    for (const mtnPts of [MOUNTAIN_ROAD_PTS, MOUNTAIN_WEST_DESCENT_PTS]) {
      if (mtnPts && mtnPts.length >= 2) {
        ctx.save();
        ctx.strokeStyle = '#a89070';
        ctx.lineWidth = Math.max(2.2, sc(12));
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.beginPath();
        mtnPts.forEach(([px, pz], idx) => {
          if (idx === 0) ctx.moveTo(toMap(px), toMap(pz));
          else ctx.lineTo(toMap(px), toMap(pz));
        });
        ctx.stroke();
        ctx.strokeStyle = '#374151';
        ctx.lineWidth = Math.max(1.4, sc(8));
        ctx.stroke();
        ctx.restore();
      }
    }

    // 5b. Zone 5: Swamp Access Road (920m), Mud Tracks, #30 Boardwalks (740m) & #31 Swampland Bridge (180x12m)
    if (SWAMP_MUD_TRACKS.length > 0) {
      ctx.save();
      ctx.strokeStyle = '#6b4f2d';
      ctx.lineWidth = Math.max(1.5, sc(8));
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      for (const mt of SWAMP_MUD_TRACKS) {
        if (mt.pointsWorld.length < 2) continue;
        ctx.beginPath();
        mt.pointsWorld.forEach(([px, pz], idx) => {
          if (idx === 0) ctx.moveTo(toMap(px), toMap(pz));
          else ctx.lineTo(toMap(px), toMap(pz));
        });
        ctx.stroke();
      }
      ctx.restore();
    }

    if (SWAMP_ACCESS_ROAD.pointsWorld.length >= 2) {
      ctx.save();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = Math.max(2.0, sc(SWAMP_ACCESS_ROAD.width));
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      SWAMP_ACCESS_ROAD.pointsWorld.forEach(([px, pz], idx) => {
        if (idx === 0) ctx.moveTo(toMap(px), toMap(pz));
        else ctx.lineTo(toMap(px), toMap(pz));
      });
      ctx.stroke();
      ctx.restore();
    }

    // #31 Swampland Bridge highlight
    ctx.save();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = Math.max(2.6, sc(SWAMP_BRIDGE.width + 2));
    ctx.beginPath();
    ctx.moveTo(toMap(SWAMP_BRIDGE.x1), toMap(SWAMP_BRIDGE.z1));
    ctx.lineTo(toMap(SWAMP_BRIDGE.x2), toMap(SWAMP_BRIDGE.z2));
    ctx.stroke();
    ctx.restore();

    // #30 Marsh Boardwalks (wooden plank paths)
    if (SWAMP_BOARDWALKS.length > 0) {
      ctx.save();
      ctx.strokeStyle = '#b47b44';
      ctx.lineWidth = Math.max(1.6, sc(6));
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      for (const bw of SWAMP_BOARDWALKS) {
        if (bw.pointsWorld.length < 2) continue;
        ctx.beginPath();
        bw.pointsWorld.forEach(([px, pz], idx) => {
          if (idx === 0) ctx.moveTo(toMap(px), toMap(pz));
          else ctx.lineTo(toMap(px), toMap(pz));
        });
        ctx.stroke();
      }
      ctx.restore();
    }

    // 5c. Zone 6: Mainland Approach Road, #41 Main Island Bridge (850x18m), Coastal Loop Road (950m) & #42 Marina Pier
    if (ISLAND_APPROACH_ROAD.pointsWorld.length >= 2) {
      ctx.save();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = Math.max(2.0, sc(ISLAND_APPROACH_ROAD.width));
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      ISLAND_APPROACH_ROAD.pointsWorld.forEach(([px, pz], idx) => {
        if (idx === 0) ctx.moveTo(toMap(px), toMap(pz));
        else ctx.lineTo(toMap(px), toMap(pz));
      });
      ctx.stroke();
      ctx.restore();
    }

    if (ISLAND_LOOP_ROAD.pointsWorld.length >= 2) {
      ctx.save();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(1.8, sc(ISLAND_LOOP_ROAD.width));
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      ISLAND_LOOP_ROAD.pointsWorld.forEach(([px, pz], idx) => {
        if (idx === 0) ctx.moveTo(toMap(px), toMap(pz));
        else ctx.lineTo(toMap(px), toMap(pz));
      });
      ctx.stroke();
      ctx.restore();
    }

    // #41 Main Island Bridge (850m x 18m)
    if (MAIN_BRIDGE.halfW > 0) {
      ctx.save();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = Math.max(3.2, sc(MAIN_BRIDGE.halfW * 2 + 2));
      ctx.beginPath();
      ctx.moveTo(toMap(MAIN_BRIDGE.x1), toMap(MAIN_BRIDGE.z1));
      ctx.lineTo(toMap(MAIN_BRIDGE.x2), toMap(MAIN_BRIDGE.z2));
      ctx.stroke();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = Math.max(1.8, sc(14));
      ctx.stroke();
      ctx.restore();
    }

    // #42 Ferry Pier (140m toward (2960, 760))
    ctx.save();
    ctx.strokeStyle = '#b47b44';
    ctx.lineWidth = Math.max(2.0, sc(ISLAND_MARINA.mainPierWidth));
    ctx.beginPath();
    ctx.moveTo(toMap(ISLAND_MARINA.x), toMap(ISLAND_MARINA.z));
    ctx.lineTo(toMap(ISLAND_MARINA.pierTarget.x), toMap(ISLAND_MARINA.pierTarget.z));
    ctx.stroke();
    ctx.restore();

    // 6. 500m Coordinate Debug Grid (0m .. 4200m)
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = Math.max(1, size / 700);
    for (let v = 0; v <= WORLD_SIZE; v += 500) {
      const p = toMap(v);
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    if (showRegionLabels) {
      const lblFont = Math.max(10, Math.round(12 * (size / 900)));
      ctx.font = `700 ${lblFont}px monospace`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      for (let v = 500; v <= 4000; v += 500) {
        ctx.fillText(`${v}m`, toMap(v) + 3, 4);
        ctx.fillText(`${4200 - v}m`, 4, toMap(v) + 3);
      }

      const fontSize = Math.round(24 * (size / 900));
      ctx.font = `800 ${fontSize}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.lineWidth = Math.max(2, 3 * (size / 900));

      const regions = [
        ['Zone 1: Berg (410m)', MOUNTAIN_PEAK.x, MOUNTAIN_PEAK.z],
        ['Zone 2: Hafen', 520, 4200 - 2050],
        ['Zone 3: Stadt', 1350, 4200 - 2000],
        ['Zone 4: Flughafen', rCx, rCz],
        ['Zone 5: Sumpf', 1120, 4200 - 960],
        ['Zone 6: Resort Island', SMALL_ISLAND.cx, SMALL_ISLAND.cz],
      ];
      for (const [label, rx, rz] of regions) {
        ctx.strokeText(label, toMap(rx), toMap(rz));
        ctx.fillText(label, toMap(rx), toMap(rz));
      }

      // Active POI Badges (All Zones 1-6)
      const badgeFont = Math.max(9, Math.round(10.5 * (size / 900)));
      ctx.font = `700 ${badgeFont}px system-ui, -apple-system, sans-serif`;
      const badges = [
        ['#01', MOUNTAIN_PEAK.x, MOUNTAIN_PEAK.z, 'poi'],
        ['#02', 780, 4200 - 3050, 'poi'],
        ['#03', 1120, 4200 - 3740, 'poi'],
        ['#04', 390, 4200 - 2430, 'poi'],
        ['#05', 640, 4200 - 2240, 'poi'],
        ['#06', 540, 4200 - 1740, 'poi'],
        ['#W3', 780, 4200 - 1540, 'workshop'],
        ['#10', 1420, 4200 - 1880, 'poi'],
        ['#11', 1250, 4200 - 2150, 'poi'],
        ['#12', 1120, 4200 - 2180, 'poi'],
        ['#13', 950, 4200 - 2160, 'poi'],
        ['#14', 1140, 4200 - 2050, 'enterable'],
        ['#15', 1350, 4200 - 1720, 'enterable'],
        ['#16', 1240, 4200 - 1820, 'enterable'],
        ['#17', 1420, 4200 - 1620, 'enterable'],
        ['#W1', 880, 4200 - 2020, 'workshop'],
        ['#W2', 1520, 4200 - 2120, 'workshop'],
        ['#20', 2440, 4200 - 2920, 'poi'],
        ['#21', 2320, 4200 - 3000, 'poi'],
        ['#22', 2150, 4200 - 3130, 'poi'],
        ['#23', 2000, 4200 - 3240, 'poi'],
        ['#24', 3540, 4200 - 2740, 'poi'],
        ['#30', 1010, 4200 - 960, 'poi'],
        ['#31', 1200, 4200 - 1230, 'poi'],
        ['#32', 1180, 4200 - 820, 'poi'],
        ['#33', 930, 4200 - 360, 'poi'],
        ['#40', 3120, 4200 - 690, 'poi'],
        ['#41', 2620, 4200 - 1149, 'poi'],
        ['#42', 2760, 4200 - 620, 'poi'],
        ['#W5', 2990, 4200 - 780, 'workshop'],
      ];
      for (const [id, bx, bz, kind] of badges) {
        const px = toMap(bx);
        const pz = toMap(bz);
        const tw = ctx.measureText(id).width + 6;
        const th = badgeFont + 4;
        ctx.fillStyle =
          kind === 'enterable'
            ? 'rgba(22, 163, 74, 0.9)'
            : kind === 'workshop'
            ? 'rgba(234, 88, 12, 0.9)'
            : 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(px - tw / 2, pz - th / 2, tw, th);
        ctx.fillStyle = kind === 'poi' ? '#fde047' : '#ffffff';
        ctx.fillText(id, px, pz + 0.5);
      }
    }
    ctx.restore();
  }

  // ---- Custom Vector Map Icons (1:1 matching Gliederung) ----

  _drawGarageIcon(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    // Roof
    ctx.beginPath();
    ctx.moveTo(-11, -2);
    ctx.lineTo(0, -10);
    ctx.lineTo(11, -2);
    ctx.closePath();
    ctx.fillStyle = '#94a3b8';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.fill();
    ctx.stroke();
    // Building body
    ctx.fillStyle = '#64748b';
    ctx.fillRect(-9, -2, 18, 12);
    ctx.strokeRect(-9, -2, 18, 12);
    // Open bay
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-5.5, 1, 11, 9);
    // Crossed tools inside
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-3, 7.5);
    ctx.lineTo(2.5, 2.5);
    ctx.stroke();
    ctx.strokeStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(2.5, 7.5);
    ctx.lineTo(-2.5, 3);
    ctx.stroke();
    ctx.restore();
  }

  _drawGasIcon(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.fillRect(-7, -9, 10, 18);
    ctx.strokeRect(-7, -9, 10, 18);
    // Display screen
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-4.8, -6.5, 5.6, 4.5);
    // Base
    ctx.fillStyle = '#64748b';
    ctx.fillRect(-8.5, 8.5, 13, 2.2);
    ctx.strokeRect(-8.5, 8.5, 13, 2.2);
    // Hose
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(3, -4);
    ctx.lineTo(6.5, -4);
    ctx.lineTo(6.5, 4.5);
    ctx.lineTo(4.2, 4.5);
    ctx.stroke();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  _drawPoliceIcon(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    // Station building
    ctx.fillStyle = '#94a3b8';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.fillRect(-9, -4, 18, 14);
    ctx.strokeRect(-9, -4, 18, 14);
    // Windows & door
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-6, 0, 3.2, 3.2);
    ctx.fillRect(2.8, 0, 3.2, 3.2);
    ctx.fillRect(-2, 4.5, 4, 5.5);
    // Police shield badge on roof
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(4.5, -8.8);
    ctx.lineTo(4, -4);
    ctx.lineTo(0, -1.8);
    ctx.lineTo(-4, -4);
    ctx.lineTo(-4.5, -8.8);
    ctx.closePath();
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -6.5, 1.5, 0, Math.PI * 2);
    ctx.fillStyle = '#1d4ed8';
    ctx.fill();
    ctx.restore();
  }

  _drawDealerIcon(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    // Showroom
    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.fillRect(-10, -4, 20, 14);
    ctx.strokeRect(-10, -4, 20, 14);
    // Blue top fascia
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(-10, -7, 20, 4);
    ctx.strokeRect(-10, -7, 20, 4);
    // Glass showroom window
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-7, 0, 14, 10);
    // Tiny car inside
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(-5, 6.5);
    ctx.lineTo(5, 6.5);
    ctx.lineTo(3.5, 3);
    ctx.lineTo(-3.5, 3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(-3, 7, 1.3, 0, Math.PI * 2);
    ctx.arc(3, 7, 1.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawHouseIcon(ctx, x, y, s, owned) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    // Roof
    ctx.beginPath();
    ctx.moveTo(-10.5, -1);
    ctx.lineTo(0, -9.5);
    ctx.lineTo(10.5, -1);
    ctx.closePath();
    ctx.fillStyle = owned ? '#d97706' : '#a16207';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.fill();
    ctx.stroke();
    // Walls
    ctx.fillStyle = owned ? '#fde68a' : '#fef3c7';
    ctx.fillRect(-7.5, -1, 15, 11);
    ctx.strokeRect(-7.5, -1, 15, 11);
    // Door & windows
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-2, 3, 4, 7);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-5.6, 1.2, 2.4, 2.4);
    ctx.fillRect(3.2, 1.2, 2.4, 2.4);
    ctx.restore();
  }

  _drawTaxiCourierIcon(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = Math.max(1.2, 1.6 * s);
    ctx.beginPath();
    ctx.arc(0, 0, 7.2 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _drawTowTruckIcon(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    // Tow crane boom
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-3, 0.5);
    ctx.lineTo(-8.5, -5.5);
    ctx.lineTo(-8.5, -1.5);
    ctx.stroke();
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    // Truck body & cab
    ctx.beginPath();
    ctx.moveTo(-10, 5);
    ctx.lineTo(9, 5);
    ctx.lineTo(9, 0.5);
    ctx.lineTo(4.5, 0.5);
    ctx.lineTo(2.5, -4);
    ctx.lineTo(-2, -4);
    ctx.lineTo(-2, 0.5);
    ctx.lineTo(-10, 0.5);
    ctx.closePath();
    ctx.fillStyle = '#f97316';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.fill();
    ctx.stroke();
    // Cab window
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(-0.5, -2.8, 3.4, 2.8);
    // Wheels
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1;
    for (const wx of [-5.5, 5]) {
      ctx.beginPath();
      ctx.arc(wx, 6, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawRaceFlagIcon(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    // Flagpole
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-6, -9);
    ctx.lineTo(-6, 10);
    ctx.stroke();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Checkered flag
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.2;
    ctx.fillRect(-5, -8, 14, 9);
    ctx.strokeRect(-5, -8, 14, 9);
    ctx.fillStyle = '#0f172a';
    const cw = 3.5;
    const ch = 3;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        if ((r + c) % 2 === 0) {
          ctx.fillRect(-5 + c * cw, -8 + r * ch, cw, ch);
        }
      }
    }
    ctx.restore();
  }

  _drawStopwatchIcon(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    // Top crown button
    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.2;
    ctx.fillRect(-2.5, -10.5, 5, 2.4);
    ctx.strokeRect(-2.5, -10.5, 5, 2.4);
    // Dial face
    ctx.beginPath();
    ctx.arc(0, 1.5, 8.2, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();
    // Hands
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 1.5);
    ctx.lineTo(0, -3.5);
    ctx.stroke();
    ctx.strokeStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(0, 1.5);
    ctx.lineTo(4, -0.5);
    ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(0, 1.5, 1.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawOnto(ctx, bgCanvas, size, playerPos, playerYaw, extras, routeDist) {
    const toMap = (v) => this._toMap(v, size);
    const isBig = size > 300;
    const iconScale = isBig ? (size / 900) * 1.42 : 0.56;
    const k = isBig ? size / 360 : 1;

    ctx.drawImage(bgCanvas, 0, 0);

    // Draw active GPS route & target pin
    if (this.routeTarget && routeDist !== null) {
      const pMx = toMap(playerPos.x);
      const pMz = toMap(playerPos.z);
      const tMx = toMap(this.routeTarget.x);
      const tMz = toMap(this.routeTarget.z);

      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2.6 * k;
      ctx.setLineDash([5 * k, 3 * k]);
      ctx.beginPath();
      ctx.moveTo(pMx, pMz);
      if (routeDist > 140) {
        const midX = Math.abs(playerPos.x) < Math.abs(playerPos.z) ? toMap(0) : tMx;
        const midZ = Math.abs(playerPos.x) < Math.abs(playerPos.z) ? tMz : toMap(0);
        ctx.lineTo(midX, midZ);
      }
      ctx.lineTo(tMx, tMz);
      ctx.stroke();
      ctx.setLineDash([]);

      // Target marker pin
      ctx.fillStyle = '#22d3ee';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.6 * k;
      ctx.beginPath();
      ctx.arc(tMx, tMz, 5 * k, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (isBig) {
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.55)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(tMx, tMz, 10 * k, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // 1. Werkstatt
    if (extras.garages) {
      for (const g of extras.garages) {
        this._drawGarageIcon(ctx, toMap(g.x), toMap(g.z), iconScale);
      }
    }

    // 2. Tankstelle
    if (extras.gasStations) {
      for (const st of extras.gasStations) {
        this._drawGasIcon(ctx, toMap(st.x), toMap(st.z), iconScale);
      }
    }

    // 3. Autohaus
    if (extras.dealer) {
      this._drawDealerIcon(ctx, toMap(extras.dealer.x), toMap(extras.dealer.z), iconScale);
    }

    // 4. Haus
    if (extras.houses) {
      for (const h of extras.houses) {
        const owned = extras.isHouseOwned && extras.isHouseOwned(h.id);
        this._drawHouseIcon(ctx, toMap(h.x), toMap(h.z), iconScale, owned);
      }
    }

    // 5. Taxi/Kurier (gelber runder Kreis)
    if (extras.taxiStops) {
      for (const s of extras.taxiStops) {
        this._drawTaxiCourierIcon(ctx, toMap(s.x), toMap(s.z), iconScale);
      }
    }
    if (extras.courierHubs) {
      for (const c of extras.courierHubs) {
        this._drawTaxiCourierIcon(ctx, toMap(c.x), toMap(c.z), iconScale);
      }
    }

    // 6. Rennen (Flagge)
    if (extras.races) {
      for (const r of extras.races) {
        this._drawRaceFlagIcon(ctx, toMap(r.startX), toMap(r.startZ), iconScale);
      }
    }

    // 7. Zeitfahren (Stoppuhr)
    if (extras.timeTrials) {
      for (const tr of extras.timeTrials) {
        this._drawStopwatchIcon(ctx, toMap(tr.startX), toMap(tr.startZ), iconScale);
      }
    }

    // 8. Polizei (Polizeistation)
    if (extras.policeStation) {
      this._drawPoliceIcon(ctx, toMap(extras.policeStation.x), toMap(extras.policeStation.z), iconScale);
    }

    // 9. Abschleppen (orangenes Abschleppfahrzeug)
    if (extras.breakdowns) {
      for (const b of extras.breakdowns) {
        if (b.attached) continue;
        this._drawTowTruckIcon(ctx, toMap(b.pos.x), toMap(b.pos.z), iconScale);
      }
    }

    // Active race / time trial checkpoint ring
    if (extras.nextCheckpoint) {
      const cx = toMap(extras.nextCheckpoint[0]);
      const cz = toMap(extras.nextCheckpoint[1]);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.2 * k;
      ctx.beginPath();
      ctx.arc(cx, cz, 6 * k, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Player directional arrow (NPC dots intentionally removed)
    const mx = toMap(playerPos.x);
    const mz = toMap(playerPos.z);
    ctx.save();
    ctx.translate(mx, mz);
    ctx.rotate(-playerYaw + Math.PI);
    const a = isBig ? (size / 900) * 1.45 : 1;
    ctx.fillStyle = isBig ? '#e2e8f0' : '#ef4444';
    ctx.strokeStyle = isBig ? '#0f172a' : '#ffffff';
    ctx.lineWidth = 1.8 * a;
    ctx.beginPath();
    ctx.moveTo(0, -10 * a);
    ctx.lineTo(7 * a, 8 * a);
    ctx.lineTo(0, 4 * a);
    ctx.lineTo(-7 * a, 8 * a);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  draw(playerPos, playerYaw, _vehicles, _activeVehicle, _traffic, _planes, extras = {}, renderBigMap = false) {
    // Auto-clear route once arrived within 14m
    let routeDist = null;
    if (this.routeTarget) {
      const dist = Math.hypot(this.routeTarget.x - playerPos.x, this.routeTarget.z - playerPos.z);
      if (dist < 14) {
        this.clearRoute();
      } else {
        routeDist = Math.round(dist);
      }
    }

    this._drawOnto(this.ctx, this.bgCanvas, this.size, playerPos, playerYaw, extras, routeDist);

    if (renderBigMap && this.bigCtx && this.bigBgCanvas) {
      this._drawOnto(this.bigCtx, this.bigBgCanvas, this.bigSize, playerPos, playerYaw, extras, routeDist);
    }

    return routeDist;
  }
}
