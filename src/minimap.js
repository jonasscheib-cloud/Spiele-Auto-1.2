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
  constructor(canvas, buildingPositions, scene) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.size = canvas.width;
    this.bgCanvas = document.createElement('canvas');
    this.bgCanvas.width = this.size;
    this.bgCanvas.height = this.size;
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

    this._renderStaticMap(buildingPositions);
    this._bindRouteClick();
  }

  _toMap(val) {
    return ((val + HALF_WORLD) / WORLD_SIZE) * this.size;
  }

  _toWorld(px) {
    return (px / this.size) * WORLD_SIZE - HALF_WORLD;
  }

  _scale(len) {
    return (len / WORLD_SIZE) * this.size;
  }

  _bindRouteClick() {
    this.canvas.addEventListener('click', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const px = ((e.clientX - rect.left) / rect.width) * this.size;
      const pz = ((e.clientY - rect.top) / rect.height) * this.size;
      this.setRouteTarget(this._toWorld(px), this._toWorld(pz));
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

  _renderStaticMap(buildings) {
    const ctx = this.bgCanvas.getContext('2d');
    const half = this.size / 2;

    // Ocean background
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(0, 0, this.size, this.size);

    // Island clip shape (sandy beach ring + biomes inside)
    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, this._scale(ISLAND_RADIUS + 14), 0, Math.PI * 2);
    ctx.fillStyle = '#e3c88d';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(half, half, this._scale(ISLAND_RADIUS - 8), 0, Math.PI * 2);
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
    ctx.arc(this._toMap(VILLAGE_CENTER.x), this._toMap(VILLAGE_CENTER.z), this._scale(54), 0, Math.PI * 2);
    ctx.fill();

    // Scenic Lake
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.ellipse(this._toMap(LAKE.x), this._toMap(LAKE.z), this._scale(LAKE.rx), this._scale(LAKE.rz), 0, 0, Math.PI * 2);
    ctx.fill();

    // Mud pits
    ctx.fillStyle = '#5c432b';
    for (const p of MUD_PITS) {
      ctx.beginPath();
      ctx.ellipse(this._toMap(p.x), this._toMap(p.z), this._scale(p.rx), this._scale(p.rz), 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Airport apron & runway
    ctx.fillStyle = '#64748b';
    ctx.fillRect(this._toMap(55), this._toMap(75), this._scale(205), this._scale(110));
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(
      this._toMap(RUNWAY.xMin),
      this._toMap(RUNWAY.zCenter - RUNWAY.halfW),
      this._scale(RUNWAY.xMax - RUNWAY.xMin),
      this._scale(RUNWAY.halfW * 2)
    );

    // City streets
    ctx.fillStyle = '#334155';
    for (const sx of CITY_STREETS_X) {
      ctx.fillRect(this._toMap(sx - 8), this._toMap(-375), this._scale(16), this._scale(360));
    }
    for (const sz of CITY_STREETS_Z) {
      ctx.fillRect(this._toMap(-375), this._toMap(sz - 8), this._scale(360), this._scale(16));
    }

    // Village road
    ctx.fillRect(this._toMap(-340), this._toMap(VILLAGE_ROAD_Z - 7), this._scale(340), this._scale(14));

    // Buildings
    ctx.fillStyle = '#94a3b8';
    for (const b of buildings) {
      ctx.fillRect(this._toMap(b.x - b.w / 2), this._toMap(b.z - b.d / 2), this._scale(b.w), this._scale(b.d));
    }

    // Connector road
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(
      this._toMap(-CONNECTOR_HALF_W),
      this._toMap(-CONNECTOR_EXTENT),
      this._scale(CONNECTOR_HALF_W * 2),
      this._scale(CONNECTOR_EXTENT * 2)
    );

    // Autobahn
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(
      this._toMap(-HIGHWAY_EXTENT),
      this._toMap(-HIGHWAY_HALF_W),
      this._scale(HIGHWAY_EXTENT * 2),
      this._scale(HIGHWAY_HALF_W * 2)
    );
    ctx.strokeStyle = '#60a5fa';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(this._toMap(-HIGHWAY_EXTENT), half);
    ctx.lineTo(this._toMap(HIGHWAY_EXTENT), half);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  draw(playerPos, playerYaw, vehicles, activeVehicle, traffic, planes, extras = {}) {
    const ctx = this.ctx;
    ctx.drawImage(this.bgCanvas, 0, 0);

    // Auto-clear route once arrived within 14m
    let routeDist = null;
    if (this.routeTarget) {
      const dist = Math.hypot(this.routeTarget.x - playerPos.x, this.routeTarget.z - playerPos.z);
      if (dist < 14) {
        this.clearRoute();
      } else {
        routeDist = Math.round(dist);
        // Draw GPS route polyline (routed via Autobahn/Connector hub if crossing quadrants!)
        const pMx = this._toMap(playerPos.x);
        const pMz = this._toMap(playerPos.z);
        const tMx = this._toMap(this.routeTarget.x);
        const tMz = this._toMap(this.routeTarget.z);

        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 2.6;
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        ctx.moveTo(pMx, pMz);
        // Route cleanly via nearest road axis if far apart
        if (dist > 140) {
          const midX = Math.abs(playerPos.x) < Math.abs(playerPos.z) ? this._toMap(0) : tMx;
          const midZ = Math.abs(playerPos.x) < Math.abs(playerPos.z) ? tMz : this._toMap(0);
          ctx.lineTo(midX, midZ);
        }
        ctx.lineTo(tMx, tMz);
        ctx.stroke();
        ctx.setLineDash([]);

        // Target pin
        ctx.fillStyle = '#22d3ee';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(tMx, tMz, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Garages (orange squares)
    if (extras.garages) {
      ctx.fillStyle = '#f97316';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      for (const g of extras.garages) {
        const gx = this._toMap(g.x);
        const gz = this._toMap(g.z);
        ctx.fillRect(gx - 3.5, gz - 3.5, 7, 7);
        ctx.strokeRect(gx - 3.5, gz - 3.5, 7, 7);
      }
    }

    // Gas Stations (cyan squares with yellow dot)
    if (extras.gasStations) {
      for (const st of extras.gasStations) {
        const sx = this._toMap(st.x);
        const sz = this._toMap(st.z);
        ctx.fillStyle = '#06b6d4';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.fillRect(sx - 3.5, sz - 3.5, 7, 7);
        ctx.strokeRect(sx - 3.5, sz - 3.5, 7, 7);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(sx - 1.2, sz - 1.2, 2.4, 2.4);
      }
    }

    // Car Dealership (purple square)
    if (extras.dealer) {
      const dx = this._toMap(extras.dealer.x);
      const dz = this._toMap(extras.dealer.z);
      ctx.fillStyle = '#8b5cf6';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.fillRect(dx - 4.2, dz - 4.2, 8.4, 8.4);
      ctx.strokeRect(dx - 4.2, dz - 4.2, 8.4, 8.4);
    }

    // Buyable / Owned Houses (small house pentagon: gold if owned, pink/white if for sale)
    if (extras.houses) {
      for (const h of extras.houses) {
        const hx = this._toMap(h.x);
        const hz = this._toMap(h.z);
        const owned = extras.isHouseOwned && extras.isHouseOwned(h.id);
        ctx.fillStyle = owned ? '#facc15' : '#f472b6';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(hx, hz - 4.8);
        ctx.lineTo(hx + 4, hz - 1);
        ctx.lineTo(hx + 4, hz + 3.8);
        ctx.lineTo(hx - 4, hz + 3.8);
        ctx.lineTo(hx - 4, hz - 1);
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
        ctx.arc(this._toMap(s.x), this._toMap(s.z), 2.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (extras.courierHubs) {
      ctx.fillStyle = '#38bdf8';
      for (const c of extras.courierHubs) {
        ctx.beginPath();
        ctx.arc(this._toMap(c.x), this._toMap(c.z), 2.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Race starts (green diamonds)
    if (extras.races) {
      ctx.fillStyle = '#22c55e';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      for (const r of extras.races) {
        const rx = this._toMap(r.startX);
        const rz = this._toMap(r.startZ);
        ctx.beginPath();
        ctx.moveTo(rx, rz - 4.5);
        ctx.lineTo(rx + 4.5, rz);
        ctx.lineTo(rx, rz + 4.5);
        ctx.lineTo(rx - 4.5, rz);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Time Trial starts (magenta triangles)
    if (extras.timeTrials) {
      ctx.fillStyle = '#e879f9';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      for (const tr of extras.timeTrials) {
        const tx = this._toMap(tr.startX);
        const tz = this._toMap(tr.startZ);
        ctx.beginPath();
        ctx.moveTo(tx, tz - 4.4);
        ctx.lineTo(tx + 4.2, tz + 3.4);
        ctx.lineTo(tx - 4.2, tz + 3.4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Police Station (blue badge with white 'P' / border)
    if (extras.policeStation) {
      const px = this._toMap(extras.policeStation.x);
      const pz = this._toMap(extras.policeStation.z);
      ctx.fillStyle = '#2563eb';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(px, pz, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 6px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('P', px, pz + 0.5);
    }

    // Tow Service broken-down vehicles (amber squares)
    if (extras.breakdowns) {
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      for (const b of extras.breakdowns) {
        if (b.attached) continue;
        const bx = this._toMap(b.pos.x);
        const bz = this._toMap(b.pos.z);
        ctx.fillRect(bx - 3, bz - 3, 6, 6);
        ctx.strokeRect(bx - 3, bz - 3, 6, 6);
      }
    }

    // Uncollected biome collectibles (small golden dots)
    if (extras.collectibles) {
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 0.8;
      for (const c of extras.collectibles) {
        const cx = this._toMap(c.x);
        const cz = this._toMap(c.z);
        ctx.beginPath();
        ctx.arc(cx, cz, 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Active race / time trial checkpoint
    if (extras.nextCheckpoint) {
      const cx = this._toMap(extras.nextCheckpoint[0]);
      const cz = this._toMap(extras.nextCheckpoint[1]);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cz, 5.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // AI traffic
    ctx.fillStyle = '#94a3b8';
    for (const c of traffic) {
      ctx.fillRect(this._toMap(c.x) - 1.3, this._toMap(c.z) - 1.3, 2.6, 2.6);
    }

    // Patrolling Police Cars (blue dots with white ring)
    if (extras.policeCars) {
      for (const pc of extras.policeCars) {
        const cx = this._toMap(pc.x);
        const cz = this._toMap(pc.z);
        ctx.fillStyle = '#3b82f6';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.arc(cx, cz, 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // AI race opponents
    if (extras.opponents) {
      ctx.fillStyle = '#e879f9';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      for (const op of extras.opponents) {
        ctx.beginPath();
        ctx.arc(this._toMap(op.pos.x), this._toMap(op.pos.z), 3.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Airplanes
    ctx.fillStyle = '#38bdf8';
    for (const pl of planes) {
      const px = this._toMap(pl.group.position.x);
      const py = this._toMap(pl.group.position.z);
      ctx.beginPath();
      ctx.arc(px, py, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Drivable vehicles
    for (const v of vehicles) {
      if (v === activeVehicle) continue;
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(this._toMap(v.pos.x), this._toMap(v.pos.z), 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Player arrow
    const mx = this._toMap(playerPos.x);
    const mz = this._toMap(playerPos.z);
    ctx.save();
    ctx.translate(mx, mz);
    ctx.rotate(-playerYaw + Math.PI);
    ctx.fillStyle = '#ef4444';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.5, 5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-4.5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    return routeDist;
  }
}
