import {
  WORLD_SIZE,
  HALF_WORLD,
  HIGHWAY_HALF_W,
  CONNECTOR_HALF_W,
  RUNWAY,
  MUD_PITS,
  CITY_STREETS_X,
  CITY_STREETS_Z,
} from './worldData.js';

export class Minimap {
  constructor(canvas, buildingPositions) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.size = canvas.width;
    this.bgCanvas = document.createElement('canvas');
    this.bgCanvas.width = this.size;
    this.bgCanvas.height = this.size;
    this._renderStaticMap(buildingPositions);
  }

  _toMap(val) {
    return ((val + HALF_WORLD) / WORLD_SIZE) * this.size;
  }

  _scale(len) {
    return (len / WORLD_SIZE) * this.size;
  }

  _renderStaticMap(buildings) {
    const ctx = this.bgCanvas.getContext('2d');
    const half = this.size / 2;

    // 4 Biomes background
    // NW: City
    ctx.fillStyle = '#5a6577';
    ctx.fillRect(0, 0, half, half);
    // NE: Desert
    ctx.fillStyle = '#d9b36c';
    ctx.fillRect(half, 0, half, half);
    // SW: Forest
    ctx.fillStyle = '#3e7a43';
    ctx.fillRect(0, half, half, half);
    // SE: Airport grass
    ctx.fillStyle = '#538a4b';
    ctx.fillRect(half, half, half, half);

    // Mud pits in Forest
    ctx.fillStyle = '#5c432b';
    for (const p of MUD_PITS) {
      ctx.beginPath();
      ctx.ellipse(this._toMap(p.x), this._toMap(p.z), this._scale(p.rx), this._scale(p.rz), 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Airport apron & runway
    ctx.fillStyle = '#64748b';
    ctx.fillRect(this._toMap(45), this._toMap(60), this._scale(185), this._scale(105));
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
      ctx.fillRect(this._toMap(sx - 8), this._toMap(-355), this._scale(16), this._scale(340));
    }
    for (const sz of CITY_STREETS_Z) {
      ctx.fillRect(this._toMap(-355), this._toMap(sz - 8), this._scale(340), this._scale(16));
    }

    // City buildings
    ctx.fillStyle = '#94a3b8';
    for (const b of buildings) {
      ctx.fillRect(this._toMap(b.x - b.w / 2), this._toMap(b.z - b.d / 2), this._scale(b.w), this._scale(b.d));
    }

    // Connector road
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(this._toMap(-CONNECTOR_HALF_W), 0, this._scale(CONNECTOR_HALF_W * 2), this.size);

    // Autobahn (East-West)
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, this._toMap(-HIGHWAY_HALF_W), this.size, this._scale(HIGHWAY_HALF_W * 2));
    ctx.strokeStyle = '#60a5fa';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, half);
    ctx.lineTo(this.size, half);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  draw(playerPos, playerYaw, vehicles, activeVehicle, traffic, planes, extras = {}) {
    const ctx = this.ctx;
    ctx.drawImage(this.bgCanvas, 0, 0);

    // Garages (orange squares)
    if (extras.garages) {
      ctx.fillStyle = '#f97316';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      for (const g of extras.garages) {
        const gx = this._toMap(g.padX);
        const gz = this._toMap(g.padZ);
        ctx.fillRect(gx - 3.5, gz - 3.5, 7, 7);
        ctx.strokeRect(gx - 3.5, gz - 3.5, 7, 7);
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

    // Active race checkpoint (pulsing yellow circle)
    if (extras.nextCheckpoint) {
      const cx = this._toMap(extras.nextCheckpoint[0]);
      const cz = this._toMap(extras.nextCheckpoint[1]);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cz, 5.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // AI traffic dots
    ctx.fillStyle = '#94a3b8';
    for (const c of traffic) {
      ctx.fillRect(this._toMap(c.x) - 1.5, this._toMap(c.z) - 1.5, 3, 3);
    }

    // AI race opponents (bright cyan/magenta dots)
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
      ctx.arc(px, py, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Drivable vehicles
    for (const v of vehicles) {
      if (v === activeVehicle) continue;
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(this._toMap(v.pos.x), this._toMap(v.pos.z), 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Player arrow
    const mx = this._toMap(playerPos.x);
    const mz = this._toMap(playerPos.z);
    ctx.save();
    ctx.translate(mx, mz);
    // In our 3D world, yaw=0 faces +Z (down on minimap), yaw=PI/2 faces +X (right)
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
  }
}
