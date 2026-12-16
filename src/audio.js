// Procedural Web Audio API Sound Engine (100% offline, zero external audio assets required)
// Supports dynamic engine/driving sound, braking screech, door open/close, collisions,
// blinkers, UI clicks, refuel/repair/upgrade chimes, and race countdown/victory fanfare.

const AUDIO_STORAGE_KEY = 'spile_auto_audio_v1';

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.engineGain = null;
    this.sfxGain = null;

    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineFilter = null;
    this.engineAmp = null;

    this.brakeNoiseGain = null;
    this.noiseBuffer = null;

    this.settings = {
      enabled: true,
      master: 0.75,
      engine: 0.65,
      sfx: 0.85,
    };
    this._loadSettings();
  }

  _loadSettings() {
    try {
      const raw = localStorage.getItem(AUDIO_STORAGE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (typeof p.enabled === 'boolean') this.settings.enabled = p.enabled;
        if (typeof p.master === 'number') this.settings.master = Math.max(0, Math.min(1, p.master));
        if (typeof p.engine === 'number') this.settings.engine = Math.max(0, Math.min(1, p.engine));
        if (typeof p.sfx === 'number') this.settings.sfx = Math.max(0, Math.min(1, p.sfx));
      }
    } catch {
      // ignore
    }
  }

  _saveSettings() {
    try {
      localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // ignore
    }
  }

  setSettings(patch) {
    this.settings = { ...this.settings, ...patch };
    this._saveSettings();
    this._applyGains();
  }

  _applyGains() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const m = this.settings.enabled ? this.settings.master : 0;
    this.masterGain.gain.setTargetAtTime(m, now, 0.03);
    this.engineGain.gain.setTargetAtTime(this.settings.engine, now, 0.03);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfx, now, 0.03);
  }

  unlock() {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();

        this.masterGain = this.ctx.createGain();
        this.engineGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();

        this.engineGain.connect(this.masterGain);
        this.sfxGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);

        this._buildNoiseBuffer();
        this._setupContinuousEngine();
        this._setupBrakeScreech();
        this._applyGains();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    } catch {
      // Audio unavailable in headless/restricted environments
    }
  }

  _buildNoiseBuffer() {
    const sr = this.ctx.sampleRate;
    const len = sr * 1.5;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  _setupContinuousEngine() {
    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc2.type = 'triangle';
    this.engineOsc1.frequency.value = 55;
    this.engineOsc2.frequency.value = 110;

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 220;
    this.engineFilter.Q.value = 2.2;

    this.engineAmp = this.ctx.createGain();
    this.engineAmp.gain.value = 0;

    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineAmp);
    this.engineAmp.connect(this.engineGain);

    this.engineOsc1.start();
    this.engineOsc2.start();
  }

  _setupBrakeScreech() {
    if (!this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1650;
    filter.Q.value = 5.0;

    this.brakeNoiseGain = this.ctx.createGain();
    this.brakeNoiseGain.gain.value = 0;

    src.connect(filter);
    filter.connect(this.brakeNoiseGain);
    this.brakeNoiseGain.connect(this.sfxGain);
    src.start();

    // Continuous Fuel Pump flow sound
    const pSrc = this.ctx.createBufferSource();
    pSrc.buffer = this.noiseBuffer;
    pSrc.loop = true;
    const pFlt = this.ctx.createBiquadFilter();
    pFlt.type = 'bandpass';
    pFlt.frequency.value = 520;
    pFlt.Q.value = 2.8;
    this.pumpGain = this.ctx.createGain();
    this.pumpGain.gain.value = 0;
    pSrc.connect(pFlt);
    pFlt.connect(this.pumpGain);
    this.pumpGain.connect(this.sfxGain);
    pSrc.start();

    // Continuous Rain ambient sound
    const rSrc = this.ctx.createBufferSource();
    rSrc.buffer = this.noiseBuffer;
    rSrc.loop = true;
    const rFlt = this.ctx.createBiquadFilter();
    rFlt.type = 'lowpass';
    rFlt.frequency.value = 1400;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;
    rSrc.connect(rFlt);
    rFlt.connect(this.rainGain);
    this.rainGain.connect(this.sfxGain);
    rSrc.start();
  }

  setFuelPumpActive(active) {
    if (!this.ctx || !this.pumpGain) return;
    const now = this.ctx.currentTime;
    this.pumpGain.gain.setTargetAtTime(active && this.settings.enabled ? 0.16 : 0, now, 0.06);
  }

  setRainIntensity(level) {
    if (!this.ctx || !this.rainGain) return;
    const now = this.ctx.currentTime;
    this.rainGain.gain.setTargetAtTime(this.settings.enabled ? level * 0.08 : 0, now, 0.25);
  }

  playFlash() {
    this.unlock();
    if (!this.ctx || !this.settings.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(700, now + 0.09);
    g.gain.setValueAtTime(0.2, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playChime() {
    this.unlock();
    if (!this.ctx || !this.settings.enabled) return;
    const now = this.ctx.currentTime;
    [587.33, 880].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      g.gain.setValueAtTime(0.18, now + i * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.18);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.2);
    });
  }

  updateDriving(activeVehicle, input, paused) {
    if (!this.ctx || !this.engineAmp) return;
    const now = this.ctx.currentTime;

    if (!activeVehicle || paused || activeVehicle.engineDamaged || activeVehicle.fuel <= 0) {
      this.engineAmp.gain.setTargetAtTime(0, now, 0.08);
      if (this.brakeNoiseGain) this.brakeNoiseGain.gain.setTargetAtTime(0, now, 0.06);
      return;
    }

    const speedAbs = Math.abs(activeVehicle.speed);
    const maxS = activeVehicle.preset.maxSpeed || 50;
    const speedNorm = Math.min(1.25, speedAbs / maxS);
    const throttleActive = input && (input.forward || input.backward) ? 1 : 0;
    const boostActive = input && input.boost && throttleActive ? 1 : 0;

    // Distinct base pitch per vehicle type
    const style = activeVehicle.preset.style;
    const baseHz =
      style === 'sportwagen' ? 68 :
      style === 'gklasse' ? 42 :
      style === 'mklasse' ? 46 :
      style === 'aklasse' ? 58 : 50;

    const targetHz = baseHz + speedNorm * (style === 'sportwagen' ? 145 : 95) + throttleActive * 18 + boostActive * 28;
    const targetCutoff = 180 + speedNorm * 620 + throttleActive * 240 + boostActive * 320;
    const targetVol = 0.065 + speedNorm * 0.08 + throttleActive * 0.045 + boostActive * 0.035;

    this.engineOsc1.frequency.setTargetAtTime(targetHz, now, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(targetHz * 2.01, now, 0.05);
    this.engineFilter.frequency.setTargetAtTime(targetCutoff, now, 0.06);
    this.engineAmp.gain.setTargetAtTime(targetVol, now, 0.06);

    // Braking / handbrake tire screech
    if (this.brakeNoiseGain) {
      const screeching = activeVehicle.isBraking && speedAbs > 6;
      const screechVol = screeching ? Math.min(0.14, (speedAbs - 5) * 0.006) : 0;
      this.brakeNoiseGain.gain.setTargetAtTime(screechVol, now, 0.05);
    }
  }

  playDoor(opening) {
    this.unlock();
    if (!this.ctx || !this.settings.enabled) return;
    const now = this.ctx.currentTime;

    // 1. Mechanical latch click
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(opening ? 320 : 210, now);
    osc.frequency.exponentialRampToValueAtTime(opening ? 580 : 95, now + 0.09);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.12);

    // 2. Door thud (slightly delayed when closing)
    const thudDelay = opening ? 0.05 : 0.08;
    const thud = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(opening ? 130 : 95, now + thudDelay);
    thud.frequency.exponentialRampToValueAtTime(38, now + thudDelay + 0.14);
    tg.gain.setValueAtTime(opening ? 0.18 : 0.34, now + thudDelay);
    tg.gain.exponentialRampToValueAtTime(0.001, now + thudDelay + 0.16);
    thud.connect(tg);
    tg.connect(this.sfxGain);
    thud.start(now + thudDelay);
    thud.stop(now + thudDelay + 0.17);
  }

  playCrash(impactSpeed = 12) {
    this.unlock();
    if (!this.ctx || !this.settings.enabled) return;
    const now = this.ctx.currentTime;
    const intensity = Math.min(1, Math.max(0.25, (impactSpeed - 6) / 28));

    // Metallic crunch noise burst
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(750 + intensity * 600, now);
      flt.Q.value = 1.4;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.32 * intensity, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      src.connect(flt);
      flt.connect(ng);
      ng.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.26);
    }

    // Low body impact thump
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(115, now);
    sub.frequency.exponentialRampToValueAtTime(32, now + 0.22);
    sg.gain.setValueAtTime(0.4 * intensity, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    sub.connect(sg);
    sg.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.25);
  }

  playUiClick() {
    this.unlock();
    if (!this.ctx || !this.settings.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.04);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  playLightSwitch() {
    this.unlock();
    if (!this.ctx || !this.settings.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(880, now);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  playBlinkerTick(high) {
    if (!this.ctx || !this.settings.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(high ? 920 : 720, now);
    g.gain.setValueAtTime(0.07, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  playRefuel() {
    this.unlock();
    if (!this.ctx || !this.settings.enabled) return;
    const now = this.ctx.currentTime;
    [380, 520, 680].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.07);
      g.gain.setValueAtTime(0.16, now + i * 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.14);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.15);
    });
  }

  playRepair() {
    this.unlock();
    if (!this.ctx || !this.settings.enabled) return;
    const now = this.ctx.currentTime;
    [420, 620, 840].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      g.gain.setValueAtTime(0.18, now + i * 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.12);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.13);
    });
  }

  playRaceBeep(isGo = false) {
    this.unlock();
    if (!this.ctx || !this.settings.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isGo ? 880 : 440, now);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.3 : 0.15));
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + (isGo ? 0.32 : 0.16));
  }

  playVictory() {
    this.unlock();
    if (!this.ctx || !this.settings.enabled) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.1);
      g.gain.setValueAtTime(0.22, now + i * 0.1);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.1 + 0.28);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + i * 0.1);
      osc.stop(now + i * 0.1 + 0.3);
    });
  }
}

export const sound = new SoundEngine();
