import * as THREE from 'three';

/**
 * Modular Free-Fly Camera & No-Clip Controller for the 4200 m x 4200 m open world.
 *
 * Controls (when active):
 *  - W / A / S / D or Arrow keys: Move relative to look direction
 *  - Space / E: Ascend (world +Y)
 *  - Shift / Q: Descend (world -Y)
 *  - Mouse (Pointer Lock or click-drag): 360° Yaw & Pitch free look
 *  - Ctrl: Boost (fast traversal across the 4200 m x 4200 m map)
 *  - Alt: Precision slow movement
 *  - Mouse Wheel: Adjust flight speed multiplier (0.15x .. 4.0x)
 *  - K: Toggle No-Clip (ignore vs. enforce terrain/building/mountain collisions)
 *  - Enter: Land / teleport player or vehicle safely at current position & exit
 */
export class FreeFlyController {
  constructor({
    camera,
    canvas,
    scene = null,
    worldSize = 4200,
    waterLevel = -1.6,
    getTerrainHeight = null,
    resolveCollisions = null,
    isBlocked = null,
    onStateChange = null,
    onExit = null,
    onToast = null,
  }) {
    this.camera = camera;
    this.canvas = canvas;
    this.scene = scene;
    this.worldSize = worldSize;
    this.waterLevel = waterLevel;
    this.getTerrainHeight = getTerrainHeight;
    this.resolveCollisions = resolveCollisions;
    this._isBlocked = isBlocked || (() => false);
    this._onStateChange = onStateChange || (() => {});
    this._onExit = onExit || (() => {});
    this._onToast = onToast || (() => {});

    this.active = false;
    this.noclip = true;

    // Flight state
    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.currentSpeed = 0;

    // Speed tuning (m/s)
    this.baseSpeed = 65;
    this.boostFactor = 3.5;
    this.slowFactor = 0.2;
    this.speedMultiplier = 1.0;
    this.minSpeedMult = 0.15;
    this.maxSpeedMult = 4.0;
    this.collisionRadius = 1.2;

    // Saved camera properties to restore cleanly on exit
    this._savedFar = camera.far;
    this._savedFov = camera.fov;
    this._savedOrder = camera.rotation.order;

    // Input state
    this._keys = {
      forward: false,
      backward: false,
      left: false,
      right: false,
      up: false,
      down: false,
      boost: false,
      slow: false,
    };
    this._isDragging = false;
    this._lastDragX = 0;
    this._lastDragY = 0;

    // Reusable scratch vectors (zero per-frame allocations)
    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._moveDir = new THREE.Vector3();
    this._desiredVel = new THREE.Vector3();
    this._initDir = new THREE.Vector3();

    // Bound listeners
    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onKeyUp = this._handleKeyUp.bind(this);
    this._onMouseDown = this._handleMouseDown.bind(this);
    this._onMouseUp = this._handleMouseUp.bind(this);
    this._onMouseMove = this._handleMouseMove.bind(this);
    this._onWheel = this._handleWheel.bind(this);
    this._onBlur = this.resetInput.bind(this);

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    this.canvas.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mouseup', this._onMouseUp);
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('wheel', this._onWheel, { passive: false });
    window.addEventListener('blur', this._onBlur);
  }

  toggle() {
    if (this.active) {
      this.exit({ landHere: false });
    } else {
      this.enter();
    }
    return this.active;
  }

  enter() {
    if (this.active) return;

    this.active = true;
    this.resetInput();
    this.velocity.set(0, 0, 0);
    this.currentSpeed = 0;

    // Initialize position & look angles directly from current camera (zero jump)
    this.position.copy(this.camera.position);
    this.camera.getWorldDirection(this._initDir);
    this.pitch = Math.asin(THREE.MathUtils.clamp(this._initDir.y, -0.995, 0.995));
    this.yaw = Math.atan2(-this._initDir.x, -this._initDir.z);

    // Save camera settings & extend far clip plane to view the full 4200x4200 m island
    this._savedFar = this.camera.far;
    this._savedFov = this.camera.fov;
    this._savedOrder = this.camera.rotation.order;

    this.camera.rotation.order = 'YXZ';
    this.camera.far = 6800;
    this.camera.fov = 68;
    this.camera.updateProjectionMatrix();

    this._applyCameraTransform();
    this._requestPointerLock();
    this._onStateChange(this.getTelemetry());
  }

  exit({ landHere = false } = {}) {
    if (!this.active) return;

    const exitPos = this.position.clone();
    const exitYaw = this.getHeadingYaw();

    this.active = false;
    this.resetInput();
    this.velocity.set(0, 0, 0);
    this.currentSpeed = 0;

    // Restore camera settings cleanly
    this.camera.rotation.order = this._savedOrder || 'XYZ';
    this.camera.far = this._savedFar;
    this.camera.fov = this._savedFov;
    this.camera.updateProjectionMatrix();

    if (document.pointerLockElement === this.canvas && document.exitPointerLock) {
      document.exitPointerLock();
    }

    this._onExit({ position: exitPos, yaw: exitYaw, landHere });
    this._onStateChange(this.getTelemetry());
  }

  toggleNoclip() {
    this.noclip = !this.noclip;
    if (!this.noclip && this.active) {
      this._enforceCollisions();
    }
    this._onStateChange(this.getTelemetry());
    return this.noclip;
  }

  resetInput() {
    this._keys.forward = false;
    this._keys.backward = false;
    this._keys.left = false;
    this._keys.right = false;
    this._keys.up = false;
    this._keys.down = false;
    this._keys.boost = false;
    this._keys.slow = false;
    this._isDragging = false;
  }

  /**
   * Returns yaw in the game's world heading convention (atan2(fwdX, fwdZ))
   * for minimap & player/vehicle alignment.
   */
  getHeadingYaw() {
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    return Math.atan2(fx, fz);
  }

  getTelemetry() {
    const groundY = this.getTerrainHeight ? this.getTerrainHeight(this.position.x, this.position.z) : 0;
    return {
      active: this.active,
      noclip: this.noclip,
      x: Math.round(this.position.x),
      y: Math.round(this.position.y),
      z: Math.round(this.position.z),
      agl: Math.round(this.position.y - groundY),
      speedMs: this.currentSpeed,
      speedKmh: Math.round(this.currentSpeed * 3.6),
      speedMultiplier: this.speedMultiplier,
      boost: this._keys.boost,
      slow: this._keys.slow,
    };
  }

  update(dt) {
    if (!this.active) return null;

    if (this._isBlocked()) {
      this.resetInput();
      this.velocity.multiplyScalar(Math.exp(-10 * dt));
      this.currentSpeed = this.velocity.length();
      this._applyCameraTransform();
      return this.getTelemetry();
    }

    // 3D forward vector from yaw & pitch (fly directly toward look direction)
    const cosPitch = Math.cos(this.pitch);
    this._forward.set(
      -Math.sin(this.yaw) * cosPitch,
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * cosPitch
    );
    // Horizontal right vector for intuitive strafing
    this._right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    this._moveDir.set(0, 0, 0);
    if (this._keys.forward) this._moveDir.add(this._forward);
    if (this._keys.backward) this._moveDir.sub(this._forward);
    if (this._keys.right) this._moveDir.add(this._right);
    if (this._keys.left) this._moveDir.sub(this._right);
    if (this._keys.up) this._moveDir.y += 1;
    if (this._keys.down) this._moveDir.y -= 1;

    let targetSpeed = this.baseSpeed * this.speedMultiplier;
    if (this._keys.boost) targetSpeed *= this.boostFactor;
    if (this._keys.slow) targetSpeed *= this.slowFactor;

    if (this._moveDir.lengthSq() > 0.0001) {
      this._moveDir.normalize();
      this._desiredVel.copy(this._moveDir).multiplyScalar(targetSpeed);
    } else {
      this._desiredVel.set(0, 0, 0);
    }

    // Exponential smoothing for silky acceleration & braking
    const blend = 1 - Math.exp(-11 * dt);
    this.velocity.lerp(this._desiredVel, blend);
    if (this.velocity.lengthSq() < 0.0004 && this._desiredVel.lengthSq() === 0) {
      this.velocity.set(0, 0, 0);
    }

    this.position.addScaledVector(this.velocity, dt);

    // Keep within generous flight envelope around the 4200 m x 4200 m map
    const margin = 450;
    this.position.x = THREE.MathUtils.clamp(this.position.x, -margin, this.worldSize + margin);
    this.position.z = THREE.MathUtils.clamp(this.position.z, -margin, this.worldSize + margin);
    this.position.y = THREE.MathUtils.clamp(this.position.y, -40, 1800);

    // Optional collision mode when No-Clip is disabled
    if (!this.noclip) {
      this._enforceCollisions();
    }

    this.currentSpeed = this.velocity.length();

    // Subtle FOV response when boosting in Free-Fly
    const targetFov = this._keys.boost && this.currentSpeed > 40 ? 78 : 68;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 6));
      this.camera.updateProjectionMatrix();
    }

    // Thin out fog slightly in Free-Fly so high-altitude island views stay crisp
    if (this.scene && this.scene.fog && typeof this.scene.fog.density === 'number') {
      const altFactor = THREE.MathUtils.clamp(this.position.y / 350, 0, 1);
      this.scene.fog.density *= THREE.MathUtils.lerp(0.55, 0.22, altFactor);
    }

    this._applyCameraTransform();
    return this.getTelemetry();
  }

  _enforceCollisions() {
    if (this.resolveCollisions) {
      this.resolveCollisions(this.position, this.collisionRadius);
    }
    if (this.getTerrainHeight) {
      const minFloor = Math.max(this.getTerrainHeight(this.position.x, this.position.z), this.waterLevel) + 1.6;
      if (this.position.y < minFloor) {
        this.position.y = minFloor;
        if (this.velocity.y < 0) this.velocity.y = 0;
      }
    }
  }

  _applyCameraTransform() {
    this.camera.position.copy(this.position);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  _requestPointerLock() {
    if (!this.canvas || !this.canvas.requestPointerLock) return;
    try {
      const res = this.canvas.requestPointerLock();
      if (res && typeof res.catch === 'function') res.catch(() => {});
    } catch {
      // Fallback to click-drag look
    }
  }

  _handleKeyDown(e) {
    if (!this.active || this._isBlocked()) return;

    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        this._keys.forward = true;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this._keys.backward = true;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this._keys.left = true;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this._keys.right = true;
        break;
      case 'Space':
      case 'KeyE':
        e.preventDefault();
        this._keys.up = true;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
      case 'KeyQ':
        e.preventDefault();
        this._keys.down = true;
        break;
      case 'ControlLeft':
      case 'ControlRight':
        e.preventDefault();
        this._keys.boost = true;
        break;
      case 'AltLeft':
      case 'AltRight':
        e.preventDefault();
        this._keys.slow = true;
        break;
      case 'KeyK':
        if (!e.repeat) {
          const nc = this.toggleNoclip();
          this._onToast(`Free-Fly No-Clip: ${nc ? 'AN' : 'AUS (Kollision aktiv)'}`);
        }
        break;
      case 'Enter':
        if (!e.repeat) {
          e.preventDefault();
          this.exit({ landHere: true });
        }
        break;
    }
  }

  _handleKeyUp(e) {
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        this._keys.forward = false;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this._keys.backward = false;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this._keys.left = false;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this._keys.right = false;
        break;
      case 'Space':
      case 'KeyE':
        this._keys.up = false;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
      case 'KeyQ':
        this._keys.down = false;
        break;
      case 'ControlLeft':
      case 'ControlRight':
        this._keys.boost = false;
        break;
      case 'AltLeft':
      case 'AltRight':
        this._keys.slow = false;
        break;
    }
  }

  _handleMouseDown(e) {
    if (!this.active || this._isBlocked()) return;
    if (document.pointerLockElement !== this.canvas) {
      this._requestPointerLock();
    }
    this._isDragging = true;
    this._lastDragX = e.clientX;
    this._lastDragY = e.clientY;
  }

  _handleMouseUp() {
    this._isDragging = false;
  }

  _handleMouseMove(e) {
    if (!this.active || this._isBlocked()) return;

    const maxPitch = Math.PI / 2 - 0.02;
    if (document.pointerLockElement === this.canvas) {
      this.yaw -= e.movementX * 0.0024;
      this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * 0.0024, -maxPitch, maxPitch);
    } else if (this._isDragging) {
      const dx = e.clientX - this._lastDragX;
      const dy = e.clientY - this._lastDragY;
      this._lastDragX = e.clientX;
      this._lastDragY = e.clientY;
      this.yaw -= dx * 0.0048;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0048, -maxPitch, maxPitch);
    }
  }

  _handleWheel(e) {
    if (!this.active || this._isBlocked()) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    this.speedMultiplier = THREE.MathUtils.clamp(
      this.speedMultiplier * factor,
      this.minSpeedMult,
      this.maxSpeedMult
    );
    this._onStateChange(this.getTelemetry());
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    this.canvas.removeEventListener('mousedown', this._onMouseDown);
    window.removeEventListener('mouseup', this._onMouseUp);
    window.removeEventListener('mousemove', this._onMouseMove);
    window.removeEventListener('wheel', this._onWheel);
    window.removeEventListener('blur', this._onBlur);
  }
}
