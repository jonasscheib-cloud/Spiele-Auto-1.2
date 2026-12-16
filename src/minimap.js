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

    // 3D GPS Beacon in the world for the Route Planner!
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

    this._bindRouteClick(this.canvas, this.size);
    if (this.bigCanvas) {
      this._bindRouteClick(this.bigCanvas, this.bigSize);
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

  _bindRouteClick(targetCanvas, size) {
    targetCanvas.addEventListener('click', (e) => {
      const rect = targetCanvas.getBoundingClientRect();
      const px = ((e.clientX - rect.left) / rect.width) * size;
      const pz = ((e.clientY - rect.top) / rect.height) * size;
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

    // Ocean background
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(0, 0, size, size);

    // Island clip shape (sandy beach ring + biomes inside)
    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, sc(ISLAND_RADIUS + 14), 0, Math.PI * 2);
    ctx.fillStyle = '#e3c88d';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(half, half, sc(ISLAND_RADIUS - 8), 0, Math.PI * 2);
    ctx.clip();

    // 4 Biomes
    ctx.fillStyle = '#5a6577'; // NW City
    ctx.fillRect(0, 0, half, half);
    ctx.fillStyle = '#d9b36c'; // NE Desert
    ctx.fillRect(half, 0, half, half);
    ctx.fillStyle = '#3e7a43'; // SW Forest
    ctx.fillRect(0, half, half, half);
    ctx.fillStyle = '#538a4b'; // SE Airport
    ctx.fillRect(half, half, half, half);

    // Village patch
    ctx.fillStyle = '#0f766e';
    ctx.beginPath();
    ctx.arc(toMap(VILLAGE_CENTER.x), toMap(VILLAGE_CENTER.z), sc(54), 0, Math.PI * 2);
    ctx.fill();

    // Scenic Lake
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.ellipse(toMap(LAKE.x), toMap(LAKE.z), sc(LAKE.rx), sc(LAKE.rz), 0, 0, Math.PI * 2);
    ctx.fill();

    // Mud pits
    ctx.fillStyle = '#5c432b';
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
    ctx.strokeStyle = '#60a5fa';
    ctx.lineWidth = Math.max(1, 1 * ratio * 0.7);
    ctx.setLineDash([4 * ratio, 4 * ratio]);
    ctx.beginPath();
    ctx.moveTo(toMap(-HIGHWAY_EXTENT), half);
    ctx.lineTo(toMap(HIGHWAY_EXTENT), half);
    ctx.stroke();
    ctx.setLineDash([]);

    if (showRegionLabels) {
      ctx.save();
      ctx.font = `700 ${Math.round(13 * (size / 600))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(248, 250, 252, 0.78)';
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
      ctx.lineWidth = 3;
      const labels = [
        ['STADT', -200, -240],
        ['WÜSTE', 210, -210],
        ['WALD', -220, 230],
        ['FLUGHAFEN', 200, 225],
        ['DORF', VILLAGE_CENTER.x, VILLAGE_CENTER.z - 68],
      ];
      for (const [text, lx, lz] of labels) {
        const px = toMap(lx);
        const pz = toMap(lz);
        ctx.strokeText(text, px, pz);
        ctx.fillText(text, px, pz);
      }
      ctx.restore();
    }

    ctx.restore();
  }

  _drawOnto(ctx, bgCanvas, size, playerPos, playerYaw, vehicles, activeVehicle, traffic, planes, extras, routeDist) {
    const toMap = (v) => this._toMap(v, size);
    const k = size > 300 ? size / 360 : 1;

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

      // Target pin
      ctx.fillStyle = '#22d3ee';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5 * k;
      ctx.beginPath();
      ctx.arc(tMx, tMz, 4.6 * k, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (size > 300) {
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(tMx, tMz, 9 * k, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Garages (orange squares)
    if (extras.garages) {
      ctx.fillStyle = '#f97316';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1 * k;
      const r = 3.5 * k;
      for (const g of extras.garages) {
        const gx = toMap(g.x);
        const gz = toMap(g.z);
        ctx.fillRect(gx - r, gz - r, r * 2, r * 2);
        ctx.strokeRect(gx - r, gz - r, r * 2, r * 2);
      }
    }

    // Gas Stations (cyan squares with yellow dot)
    if (extras.gasStations) {
      const r = 3.5 * k;
      const ir = 1.2 * k;
      for (const st of extras.gasStations) {
        const sx = toMap(st.x);
        const sz = toMap(st.z);
        ctx.fillStyle = '#06b6d4';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1 * k;
        ctx.fillRect(sx - r, sz - r, r * 2, r * 2);
        ctx.strokeRect(sx - r, sz - r, r * 2, r * 2);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(sx - ir, sz - ir, ir * 2, ir * 2);
      }
    }

    // Car Dealership (purple square)
    if (extras.dealer) {
      const dx = toMap(extras.dealer.x);
      const dz = toMap(extras.dealer.z);
      const r = 4.2 * k;
      ctx.fillStyle = '#8b5cf6';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2 * k;
      ctx.fillRect(dx - r, dz - r, r * 2, r * 2);
      ctx.strokeRect(dx - r, dz - r, r * 2, r * 2);
    }

    // Buyable / Owned Houses (small house pentagon)
    if (extras.houses) {
      for (const h of extras.houses) {
        const hx = toMap(h.x);
        const hz = toMap(h.z);
        const owned = extras.isHouseOwned && extras.isHouseOwned(h.id);
        ctx.fillStyle = owned ? '#facc15' : '#f472b6';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1 * k;
        ctx.beginPath();
        ctx.moveTo(hx, hz - 4.8 * k);
        ctx.lineTo(hx + 4 * k, hz - 1 * k);
        ctx.lineTo(hx + 4 * k, hz + 3.8 * k);
        ctx.lineTo(hx - 4 * k, hz + 3.8 * k);
        ctx.lineTo(hx - 4 * k, hz - 1 * k);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Taxi & Courier hubs
    if (extras.taxiStops) {
      ctx.fillStyle = '#fde047';
      for (const s of extras.taxiStops) {
        ctx.beginPath();
        ctx.arc(toMap(s.x), toMap(s.z), 2.7 * k, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (extras.courierHubs) {
      ctx.fillStyle = '#38bdf8';
      for (const c of extras.courierHubs) {
        ctx.beginPath();
        ctx.arc(toMap(c.x), toMap(c.z), 2.7 * k, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Race starts (green diamonds)
    if (extras.races) {
      ctx.fillStyle = '#22c55e';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1 * k;
      for (const r of extras.races) {
        const rx = toMap(r.startX);
        const rz = toMap(r.startZ);
        ctx.beginPath();
        ctx.moveTo(rx, rz - 4.5 * k);
        ctx.lineTo(rx + 4.5 * k, rz);
        ctx.lineTo(rx, rz + 4.5 * k);
        ctx.lineTo(rx - 4.5 * k, rz);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Time Trial starts (magenta triangles)
    if (extras.timeTrials) {
      ctx.fillStyle = '#e879f9';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1 * k;
      for (const tr of extras.timeTrials) {
        const tx = toMap(tr.startX);
        const tz = toMap(tr.startZ);
        ctx.beginPath();
        ctx.moveTo(tx, tz - 4.4 * k);
        ctx.lineTo(tx + 4.2 * k, tz + 3.4 * k);
        ctx.lineTo(tx - 4.2 * k, tz + 3.4 * k);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Police Station (blue badge with white 'P')
    if (extras.policeStation) {
      const px = toMap(extras.policeStation.x);
      const pz = toMap(extras.policeStation.z);
      ctx.fillStyle = '#2563eb';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.3 * k;
      ctx.beginPath();
      ctx.arc(px, pz, 4.8 * k, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${Math.round(6.5 * k)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('P', px, pz + 0.5);
    }

    // Tow Service broken-down vehicles (amber squares)
    if (extras.breakdowns) {
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1 * k;
      const r = 3 * k;
      for (const b of extras.breakdowns) {
        if (b.attached) continue;
        const bx = toMap(b.pos.x);
        const bz = toMap(b.pos.z);
        ctx.fillRect(bx - r, bz - r, r * 2, r * 2);
        ctx.strokeRect(bx - r, bz - r, r * 2, r * 2);
      }
    }

    // Uncollected biome collectibles (small golden dots)
    if (extras.collectibles) {
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 0.8 * k;
      for (const c of extras.collectibles) {
        ctx.beginPath();
        ctx.arc(toMap(c.x), toMap(c.z), 2.3 * k, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Active race / time trial checkpoint
    if (extras.nextCheckpoint) {
      const cx = toMap(extras.nextCheckpoint[0]);
      const cz = toMap(extras.nextCheckpoint[1]);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2 * k;
      ctx.beginPath();
      ctx.arc(cx, cz, 5.5 * k, 0, Math.PI * 2);
      ctx.stroke();
    }

    // AI traffic
    ctx.fillStyle = '#94a3b8';
    const trSize = 2.6 * k;
    for (const c of traffic) {
      ctx.fillRect(toMap(c.x) - trSize / 2, toMap(c.z) - trSize / 2, trSize, trSize);
    }

    // Patrolling Police Cars
    if (extras.policeCars) {
      for (const pc of extras.policeCars) {
        ctx.fillStyle = '#3b82f6';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 0.9 * k;
        ctx.beginPath();
        ctx.arc(toMap(pc.x), toMap(pc.z), 2.4 * k, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // AI race opponents
    if (extras.opponents) {
      ctx.fillStyle = '#e879f9';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1 * k;
      for (const op of extras.opponents) {
        ctx.beginPath();
        ctx.arc(toMap(op.pos.x), toMap(op.pos.z), 3.3 * k, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Airplanes
    ctx.fillStyle = '#38bdf8';
    for (const pl of planes) {
      ctx.beginPath();
      ctx.arc(toMap(pl.group.position.x), toMap(pl.group.position.z), 2.8 * k, 0, Math.PI * 2);
      ctx.fill();
    }

    // Drivable vehicles
    for (const v of vehicles) {
      if (v === activeVehicle) continue;
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1 * k;
      ctx.beginPath();
      ctx.arc(toMap(v.pos.x), toMap(v.pos.z), 3.2 * k, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Player directional arrow
    const mx = toMap(playerPos.x);
    const mz = toMap(playerPos.z);
    ctx.save();
    ctx.translate(mx, mz);
    ctx.rotate(-playerYaw + Math.PI);
    ctx.fillStyle = '#ef4444';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6 * k;
    ctx.beginPath();
    ctx.moveTo(0, -6.5 * k);
    ctx.lineTo(4.8 * k, 5.2 * k);
    ctx.lineTo(0, 2.6 * k);
    ctx.lineTo(-4.8 * k, 5.2 * k);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  draw(playerPos, playerYaw, vehicles, activeVehicle, traffic, planes, extras = {}, renderBigMap = false) {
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

    this._drawOnto(
      this.ctx,
      this.bgCanvas,
      this.size,
      playerPos,
      playerYaw,
      vehicles,
      activeVehicle,
      traffic,
      planes,
      extras,
      routeDist
    );

    if (renderBigMap && this.bigCtx && this.bigBgCanvas) {
      this._drawOnto(
        this.bigCtx,
        this.bigBgCanvas,
        this.bigSize,
        playerPos,
        playerYaw,
        vehicles,
        activeVehicle,
        traffic,
        planes,
        extras,
        routeDist
      );
    }

    return routeDist;
  }
}
