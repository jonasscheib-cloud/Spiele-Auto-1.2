import * as THREE from 'three';
import {
  WORLD_SIZE,
  HALF_WORLD,
  ISLAND_RADIUS,
  HIGHWAY_HALF_W,
  HIGHWAY_EXTENT,
  CONNECTOR_HALF_W,
  CONNECTOR_EXTENT,
  VILLAGE_ROAD_Z,
  VILLAGE_CENTER,
  LAKE,
  RUNWAY,
  MUD_PITS,
  CITY_STREETS_X,
  CITY_STREETS_Z,
  getTerrainHeight,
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
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 95, 16, 1, true), beamMat);
    beam.position.y = 47.5;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(3.2, 4.4, 24),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.25;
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
    const half = size / 2;
    const toMap = (v) => this._toMap(v, size);
    const sc = (l) => this._scale(l, size);
    const ratio = size / 196;

    // Ocean background (matching reference map blue)
    ctx.fillStyle = '#2e7fb5';
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    // Soft translucent shallow-water halo around the island
    ctx.beginPath();
    ctx.arc(half, half, sc(ISLAND_RADIUS + 34), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(125, 211, 252, 0.28)';
    ctx.fill();

    // Sandy beach ring
    ctx.beginPath();
    ctx.arc(half, half, sc(ISLAND_RADIUS + 14), 0, Math.PI * 2);
    ctx.fillStyle = '#e3c88d';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(half, half, sc(ISLAND_RADIUS - 8), 0, Math.PI * 2);
    ctx.clip();

    // 4 Biomes
    ctx.fillStyle = '#5a6577'; // NW Stadt
    ctx.fillRect(0, 0, half, half);
    ctx.fillStyle = '#e4be6c'; // NE Wüste
    ctx.fillRect(half, 0, half, half);
    ctx.fillStyle = '#48883c'; // SW Sumpf / Wald
    ctx.fillRect(0, half, half, half);
    ctx.fillStyle = '#538e46'; // SE Flughafen
    ctx.fillRect(half, half, half, half);

    // Village patch
    ctx.fillStyle = '#147a6c';
    ctx.beginPath();
    ctx.arc(toMap(VILLAGE_CENTER.x), toMap(VILLAGE_CENTER.z), sc(54), 0, Math.PI * 2);
    ctx.fill();

    // Scenic Lake
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.ellipse(toMap(LAKE.x), toMap(LAKE.z), sc(LAKE.rx), sc(LAKE.rz), 0, 0, Math.PI * 2);
    ctx.fill();

    // Mud pits (Sumpf)
    ctx.fillStyle = '#6b4728';
    for (const p of MUD_PITS) {
      ctx.beginPath();
      ctx.ellipse(toMap(p.x), toMap(p.z), sc(p.rx), sc(p.rz), 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Airport apron & runway
    ctx.fillStyle = '#64748b';
    ctx.fillRect(toMap(55), toMap(75), sc(205), sc(110));
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(
      toMap(RUNWAY.xMin),
      toMap(RUNWAY.zCenter - RUNWAY.halfW),
      sc(RUNWAY.xMax - RUNWAY.xMin),
      sc(RUNWAY.halfW * 2)
    );

    // City streets
    ctx.fillStyle = '#334155';
    for (const sx of CITY_STREETS_X) {
      ctx.fillRect(toMap(sx - 8), toMap(-375), sc(16), sc(360));
    }
    for (const sz of CITY_STREETS_Z) {
      ctx.fillRect(toMap(-375), toMap(sz - 8), sc(360), sc(16));
    }

    // Village road
    ctx.fillRect(toMap(-340), toMap(VILLAGE_ROAD_Z - 7), sc(340), sc(14));

    // Buildings
    ctx.fillStyle = '#94a3b8';
    for (const b of buildings) {
      ctx.fillRect(toMap(b.x - b.w / 2), toMap(b.z - b.d / 2), sc(b.w), sc(b.d));
    }

    // Connector road
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(
      toMap(-CONNECTOR_HALF_W),
      toMap(-CONNECTOR_EXTENT),
      sc(CONNECTOR_HALF_W * 2),
      sc(CONNECTOR_EXTENT * 2)
    );

    // Autobahn
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(
      toMap(-HIGHWAY_EXTENT),
      toMap(-HIGHWAY_HALF_W),
      sc(HIGHWAY_EXTENT * 2),
      sc(HIGHWAY_HALF_W * 2)
    );
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = Math.max(1, 0.9 * ratio);
    ctx.setLineDash([4.5 * ratio, 4.5 * ratio]);
    ctx.beginPath();
    ctx.moveTo(toMap(-HIGHWAY_EXTENT), half);
    ctx.lineTo(toMap(HIGHWAY_EXTENT), half);
    ctx.stroke();
    ctx.setLineDash([]);

    // Slightly transparent region watermark names directly on the map (not in Gliederung)
    if (showRegionLabels) {
      ctx.save();
      const fontSize = Math.round(30 * (size / 900));
      ctx.font = `800 ${fontSize}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
      ctx.lineWidth = Math.max(2, 3 * (size / 900));

      const regions = [
        ['Stadt', -205, -245],
        ['Wüste', 215, -210],
        ['Sumpf', -205, 275],
        ['Flughafen', 205, 285],
      ];
      for (const [label, rx, rz] of regions) {
        const px = toMap(rx);
        const pz = toMap(rz);
        ctx.strokeText(label, px, pz);
        ctx.fillText(label, px, pz);
      }
      ctx.restore();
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
