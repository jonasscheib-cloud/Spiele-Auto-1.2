import * as THREE from 'three';
import { CITY_GRID, ROAD_NETWORK, MAP_POIS } from './mapConfig.js';
import {
  WORLD_SIZE,
  HALF_WORLD,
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
    return ((val + HALF_WORLD) / WORLD_SIZE) * size;
  }

  _toWorld(px, size) {
    return (px / size) * WORLD_SIZE - HALF_WORLD;
  }

  _scale(len, size) {
    return (len / WORLD_SIZE) * size;
  }

  _bindRouteClick(targetCanvas, size, toggleTolerancePx) {
    targetCanvas.addEventListener('click', (e) => {
      const rect = targetCanvas.getBoundingClientRect();
      const px = ((e.clientX - rect.left) / rect.width) * size;
      const pz = ((e.clientY - rect.top) / rect.height) * size;

      // Clicking the same point again removes the existing route marker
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
    const ratio = size / 220;

    // 1. Pixel-accurate dual-island silhouette & terrain shading via getIslandMask()
    const gridRes = size > 300 ? 225 : 110;
    const cell = size / gridRes;
    const off = document.createElement('canvas');
    off.width = gridRes;
    off.height = gridRes;
    const octx = off.getContext('2d');
    const img = octx.createImageData(gridRes, gridRes);
    const d = img.data;

    for (let py = 0; py < gridRes; py++) {
      const wz = ((py + 0.5) / gridRes) * WORLD_SIZE - HALF_WORLD;
      for (let px = 0; px < gridRes; px++) {
        const wx = ((px + 0.5) / gridRes) * WORLD_SIZE - HALF_WORLD;
        const { margin, islandId } = getIslandMask(wx, wz);
        let r = 46, g = 127, b = 181; // Ocean #2e7fb5

        if (margin > -55 && margin <= 0) {
          // Soft translucent shallow-water coastal halo
          r = 74; g = 156; b = 204;
        } else if (margin > 0) {
          if (margin < 48) {
            // Golden sandy beach
            r = 224; g = 198; b = 140;
          } else if (wx >= PORT_AREA.xMin && wx <= PORT_AREA.xMax && wz >= PORT_AREA.zMin && wz <= PORT_AREA.zMax) {
            r = 124; g = 136; b = 150; // Port concrete
          } else if (isInCityBounds(wx, wz)) {
            r = 96; g = 108; b = 124; // City concrete
          } else {
            // Mountain rock vs lush island green
            const md = Math.hypot(wx - MOUNTAIN_PEAK.x, wz - MOUNTAIN_PEAK.z);
            if (md < MOUNTAIN_PEAK.radius * 0.88) {
              const t = 1 - md / (MOUNTAIN_PEAK.radius * 0.88);
              r = Math.round(92 + t * 88);
              g = Math.round(108 + t * 72);
              b = Math.round(88 + t * 82);
            } else if (islandId === 'small') {
              r = 92; g = 152; b = 78;
            } else {
              r = 76; g = 138; b = 65;
            }
          }
        }
        const idx = (py * gridRes + px) * 4;
        d[idx] = r; d[idx + 1] = g; d[idx + 2] = b; d[idx + 3] = 255;
      }
    }
    octx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, 0, 0, size, size);

    // 2. Swamp Lakes & Mud Pits (#30 SW Wetland)
    ctx.fillStyle = '#0ea5e9';
    for (const lk of SWAMP_LAKES) {
      ctx.beginPath();
      ctx.ellipse(toMap(lk.x), toMap(lk.z), sc(lk.rx), sc(lk.rz), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#6b4728';
    for (const p of MUD_PITS) {
      ctx.beginPath();
      ctx.ellipse(toMap(p.x), toMap(p.z), sc(p.rx), sc(p.rz), 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Diagonal Airport Apron & 1400m Runway (#20 NE)
    const rCx = (RUNWAY.x1 + RUNWAY.x2) / 2;
    const rCz = (RUNWAY.z1 + RUNWAY.z2) / 2;
    const rwCanvasAng = Math.atan2(RUNWAY.z2 - RUNWAY.z1, RUNWAY.x2 - RUNWAY.x1);
    ctx.save();
    ctx.translate(toMap(rCx), toMap(rCz));
    ctx.rotate(rwCanvasAng);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(-sc((RUNWAY_LENGTH - 260) / 2), sc(65), sc(RUNWAY_LENGTH - 260), sc(170));
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-sc(RUNWAY_LENGTH / 2), -sc(RUNWAY.halfW), sc(RUNWAY_LENGTH), sc(RUNWAY.halfW * 2));
    ctx.restore();

    // 4. City Grid Streets
    const cb = CITY_GRID.bounds;
    ctx.fillStyle = '#334155';
    for (const sx of CITY_STREETS_X) {
      ctx.fillRect(toMap(sx - CITY_STREET_HALF_W), toMap(cb.zMin + 20), sc(CITY_STREET_HALF_W * 2), sc(cb.zMax - cb.zMin - 40));
    }
    for (const sz of CITY_STREETS_Z) {
      ctx.fillRect(toMap(cb.xMin + 20), toMap(sz - CITY_STREET_HALF_W), sc(cb.xMax - cb.xMin - 40), sc(CITY_STREET_HALF_W * 2));
    }

    // 5. Buildings footprint
    ctx.fillStyle = '#94a3b8';
    for (const b of buildings) {
      ctx.fillRect(toMap(b.x - b.w / 2), toMap(b.z - b.d / 2), Math.max(1.5, sc(b.w)), Math.max(1.5, sc(b.d)));
    }

    // 6. Main Roads, Mountain Serpentines, Wooden Bridges & Ocean Bridge (#41)
    const drawSeg = (x1, z1, x2, z2, color, widthWorld) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2, sc(widthWorld));
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(toMap(x1), toMap(z1));
      ctx.lineTo(toMap(x2), toMap(z2));
      ctx.stroke();
    };

    // Mountain serpentine road (#1)
    ctx.strokeStyle = '#a89070';
    ctx.lineWidth = Math.max(1.8, sc(16));
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    MOUNTAIN_ROAD_PTS.forEach(([px, pz], idx) => {
      if (idx === 0) ctx.moveTo(toMap(px), toMap(pz));
      else ctx.lineTo(toMap(px), toMap(pz));
    });
    ctx.stroke();

    // Wooden Wetland Bridges (#30-#33)
    for (const wb of WOODEN_BRIDGES) {
      drawSeg(wb.x1, wb.z1, wb.x2, wb.z2, '#9a6332', wb.halfW * 2);
    }

    // All ROAD_NETWORK segments
    for (const r of ROAD_NETWORK) {
      const col = r.type === 'highway' ? '#0f172a' : r.type === 'trail' ? '#8b7355' : '#1e293b';
      drawSeg(r.x1, r.z1, r.x2, r.z2, col, r.width);
    }

    // Connecting Ocean Bridge (#41, ~850m)
    drawSeg(MAIN_BRIDGE.x1, MAIN_BRIDGE.z1, MAIN_BRIDGE.x2, MAIN_BRIDGE.z2, '#cbd5e1', MAIN_BRIDGE.halfW * 2 + 8);
    drawSeg(MAIN_BRIDGE.x1, MAIN_BRIDGE.z1, MAIN_BRIDGE.x2, MAIN_BRIDGE.z2, '#1e293b', MAIN_BRIDGE.halfW * 2);
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = Math.max(1, 0.9 * ratio);
    ctx.setLineDash([4 * ratio, 4 * ratio]);
    ctx.beginPath();
    ctx.moveTo(toMap(MAIN_BRIDGE.x1), toMap(MAIN_BRIDGE.z1));
    ctx.lineTo(toMap(MAIN_BRIDGE.x2), toMap(MAIN_BRIDGE.z2));
    ctx.stroke();
    ctx.setLineDash([]);

    // 7. Region watermarks + Numbered POI badges (#1-#42, #W1-#W4) on full-screen map
    if (showRegionLabels) {
      ctx.save();
      const fontSize = Math.round(28 * (size / 900));
      ctx.font = `800 ${fontSize}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.24)';
      ctx.lineWidth = Math.max(2, 3 * (size / 900));

      const regions = [
        ['Stadt', -620, -130],
        ['Berg', MOUNTAIN_PEAK.x, MOUNTAIN_PEAK.z],
        ['Hafen', -1520, -280],
        ['Flughafen', rCx, rCz],
        ['Sumpf', -820, 1020],
        ['Insel', SMALL_ISLAND.cx, SMALL_ISLAND.cz],
      ];
      for (const [label, rx, rz] of regions) {
        const px = toMap(rx);
        const pz = toMap(rz);
        ctx.strokeText(label, px, pz);
        ctx.fillText(label, px, pz);
      }

      // Numbered POI badges from MAP_POIS
      const badgeFont = Math.max(9, Math.round(11 * (size / 900)));
      ctx.font = `700 ${badgeFont}px system-ui, -apple-system, sans-serif`;
      for (const poi of MAP_POIS) {
        const px = toMap(poi.x);
        const pz = toMap(poi.z);
        const tw = ctx.measureText(poi.id).width + 6;
        const th = badgeFont + 4;
        ctx.fillStyle = poi.enterable ? 'rgba(22, 163, 74, 0.88)' : poi.zone === 'workshop' ? 'rgba(234, 88, 12, 0.88)' : 'rgba(15, 23, 42, 0.82)';
        ctx.fillRect(px - tw / 2, pz - th / 2, tw, th);
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(poi.id, px, pz + 0.5);
      }
      ctx.restore();
    }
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
