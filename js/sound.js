class SoundManager {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.masterGain = null;
    this._initialized = false;
  }

  init() {
    if (this._initialized) return;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.4;
      this.masterGain.connect(this.ctx.destination);
      this._initialized = true;
    } catch (e) {
      this.enabled = false;
    }
  }

  _ensure() {
    if (!this._initialized) this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this._initialized && this.enabled;
  }

  _osc(type, freq, duration, gainVal, detune) {
    if (!this._ensure()) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    if (detune) osc.detune.value = detune;
    gain.gain.setValueAtTime(gainVal, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + duration);
  }

  _noise(duration, gainVal) {
    if (!this._ensure()) return;
    const t = this.ctx.currentTime;
    const bufferSize = this.ctx.sampleRate * duration;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainVal, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(gain);
    gain.connect(this.masterGain);
    src.start(t);
  }

  // === Game sounds ===

  hit() {
    this._noise(0.08, 0.3);
    this._osc('square', 200, 0.1, 0.2);
  }

  playerHurt() {
    this._osc('sawtooth', 150, 0.2, 0.25);
    this._noise(0.12, 0.2);
  }

  jump() {
    if (!this._ensure()) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(250, t);
    osc.frequency.exponentialRampToValueAtTime(500, t + 0.12);
    gain.gain.setValueAtTime(0.15, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  shoot() {
    this._osc('sawtooth', 800, 0.08, 0.15);
    this._osc('sine', 600, 0.06, 0.1);
  }

  xpCollect() {
    this._osc('sine', 880, 0.1, 0.12);
    setTimeout(() => this._osc('sine', 1100, 0.1, 0.1), 60);
  }

  enemyDie() {
    this._osc('square', 120, 0.15, 0.2);
    this._noise(0.1, 0.15);
  }

  bossAppear() {
    if (!this._ensure()) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = 60 + i * 15;
      gain.gain.setValueAtTime(0, t + i * 0.3);
      gain.gain.linearRampToValueAtTime(0.3, t + i * 0.3 + 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.3 + 0.5);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t + i * 0.3);
      osc.stop(t + i * 0.3 + 0.5);
    }
  }

  levelComplete() {
    if (!this._ensure()) return;
    const notes = [523, 659, 784, 1047];
    notes.forEach((f, i) => {
      setTimeout(() => this._osc('sine', f, 0.3, 0.15), i * 120);
    });
  }

  playerDie() {
    this._osc('sawtooth', 200, 0.3, 0.25);
    this._osc('sawtooth', 100, 0.5, 0.2);
  }

  menuSelect() {
    this._osc('sine', 660, 0.08, 0.1);
  }

  levelUp() {
    if (!this._ensure()) return;
    const notes = [523, 659, 784, 1047, 1319];
    notes.forEach((f, i) => {
      setTimeout(() => this._osc('sine', f, 0.2, 0.15), i * 80);
    });
  }
}