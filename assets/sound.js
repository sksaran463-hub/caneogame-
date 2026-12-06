/**
 * Lightweight Web Audio API sound synthesizer for Canoe Challenge.
 * Persists mute state in localStorage and runs without external audio files.
 */

const MUTE_KEY = 'canoe_challenge_muted';

export class SoundManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.ambientGain = null;
    this.ambientSource = null;
    this.noiseBuffer = null;
    this.muted = this._readMute();
    this._lastTimes = new Map();
  }

  _readMute() {
    try {
      return localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      return false;
    }
  }

  _saveMute() {
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      // Ignore storage failures
    }
  }

  _canPlay(tag, minGapMs = 60) {
    if (this.muted || !this.ctx) return false;
    const nowMs = this.ctx.currentTime * 1000;
    const prev = this._lastTimes.get(tag) || -Infinity;
    if (nowMs - prev < minGapMs) return false;
    this._lastTimes.set(tag, nowMs);
    return true;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.7;
      this.master.connect(this.ctx.destination);
      this.noiseBuffer = this._buildNoiseBuffer(1.5);
      this._startAmbient();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _buildNoiseBuffer(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      ch[i] = last * 2.2;
    }
    return buf;
  }

  _startAmbient() {
    if (!this.ctx || !this.noiseBuffer || this.ambientSource) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 480;
    filter.Q.value = 0.7;

    const gain = this.ctx.createGain();
    gain.gain.value = 0;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(0);

    this.ambientSource = src;
    this.ambientGain = gain;
  }

  setAmbient(level) {
    if (!this.ctx || !this.ambientGain) return;
    const target = this.muted ? 0 : Math.max(0, Math.min(0.22, level * 0.18));
    this.ambientGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.1);
  }

  toggleMute() {
    this.muted = !this.muted;
    this._saveMute();
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.7, this.ctx.currentTime, 0.03);
    }
    if (this.muted) this.setAmbient(0);
    return this.muted;
  }

  isMuted() {
    return this.muted;
  }

  _playNoiseBurst(freqStart, freqEnd, q, peakGain, duration, startOffset = 0) {
    if (!this.noiseBuffer || !this.ctx) return;
    const now = this.ctx.currentTime + startOffset;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freqStart, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, freqEnd), now + duration);
    filter.Q.value = q;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + Math.min(0.02, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    src.start(now, Math.random() * 0.6, duration + 0.03);
  }

  _playTone(type, freqStart, freqEnd, peakGain, duration, startOffset = 0) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime + startOffset;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);
    }
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + Math.min(0.015, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playClick() {
    if (!this._canPlay('click', 40)) return;
    this._playTone('sine', 520, 700, 0.075, 0.065);
  }

  playPaddle(kind = false) {
    const mode = kind === true ? 'power' : kind === false ? 'good' : kind || 'stroke';
    if (!this._canPlay(`paddle_${mode}`, mode === 'stroke' ? 140 : 65)) return;

    if (mode === 'power') {
      this._playNoiseBurst(1180, 290, 1.0, 0.21, 0.22);
      this._playTone('triangle', 175, 90, 0.14, 0.18);
      this._playTone('sine', 440, 660, 0.06, 0.14, 0.02);
    } else if (mode === 'perfect') {
      this._playNoiseBurst(980, 340, 1.2, 0.15, 0.17);
      this._playTone('sine', 587.33, 880, 0.075, 0.14);
    } else if (mode === 'good') {
      this._playNoiseBurst(820, 310, 1.2, 0.12, 0.16);
      this._playTone('sine', 440, 523.25, 0.045, 0.1);
    } else if (mode === 'poor') {
      this._playNoiseBurst(420, 190, 0.9, 0.08, 0.14);
      this._playTone('sine', 240, 165, 0.04, 0.11);
    } else {
      this._playNoiseBurst(740, 290, 1.2, 0.1, 0.15);
    }
  }

  playSplash(intensity = 0.6) {
    if (!this._canPlay('splash', 120)) return;
    const s = Math.max(0.25, Math.min(1.2, intensity));
    this._playNoiseBurst(1200 + s * 400, 420, 0.85, 0.1 * s, 0.18);
  }

  playCollision(kind = 'rock', strength = 1) {
    const s = Math.max(0.25, Math.min(1, strength));
    if (!this._canPlay(`hit_${kind}`, 120)) return;

    if (kind === 'log') {
      // Hollow wooden timber thud + splash
      this._playTone('triangle', 210 + 40 * s, 88, 0.2 * s, 0.15);
      this._playTone('sine', 330, 145, 0.1 * s, 0.11);
      this._playNoiseBurst(900, 360, 1.0, 0.12 * s, 0.15);
    } else if (kind === 'bank') {
      // Soft shoreline scrape + foam hiss
      this._playTone('triangle', 98 + 20 * s, 52, 0.12 * s, 0.12);
      this._playNoiseBurst(680, 260, 0.8, 0.1 * s, 0.16);
    } else {
      // Heavy rock impact + sharp water burst
      this._playTone('triangle', 122 + 38 * s, 42, 0.24 * s, 0.17);
      this._playNoiseBurst(1350, 420, 0.9, 0.15 * s, 0.16);
    }
  }

  playHit(strength = 1) {
    this.playCollision('rock', strength);
  }

  playWhirlpool(entering = true) {
    if (!this._canPlay(entering ? 'wp_enter' : 'wp_exit', 420)) return;
    if (entering) {
      this._playNoiseBurst(260, 620, 1.6, 0.13, 0.28);
      this._playTone('sine', 190, 130, 0.08, 0.24);
    } else {
      this._playNoiseBurst(640, 1100, 1.1, 0.09, 0.18);
      this._playTone('sine', 392, 587.33, 0.06, 0.16);
    }
  }

  playCurrentZone(condition = 'boost') {
    if (!this._canPlay('current_zone', 380)) return;
    if (condition === 'boost') {
      this._playNoiseBurst(520, 1180, 1.1, 0.1, 0.22);
      this._playTone('sine', 523.25, 783.99, 0.045, 0.15);
    } else if (condition === 'against') {
      this._playNoiseBurst(540, 290, 1.0, 0.1, 0.2);
    } else if (condition === 'cross') {
      this._playNoiseBurst(460, 740, 1.0, 0.085, 0.18);
    }
  }

  playCheckpoint() {
    if (!this._canPlay('checkpoint', 80)) return;
    this._playTone('triangle', 587.33, 587.33, 0.1, 0.17, 0);
    this._playTone('triangle', 880, 880, 0.11, 0.19, 0.055);
    this._playTone('sine', 1174.66, 1174.66, 0.075, 0.22, 0.11);
    this._playNoiseBurst(1100, 520, 1.0, 0.08, 0.16, 0.02);
  }

  playPowerReady() {
    if (!this._canPlay('power_ready', 600)) return;
    this._playTone('sine', 523.25, 659.25, 0.05, 0.11, 0);
    this._playTone('sine', 783.99, 783.99, 0.055, 0.14, 0.06);
  }

  playStreak(streak = 3) {
    if (!this._canPlay('streak', 140)) return;
    const base = Math.min(880, 523.25 + streak * 24);
    this._playTone('triangle', base, base * 1.25, 0.06, 0.14, 0);
  }

  playWarning() {
    if (!this._canPlay('warning', 1200)) return;
    this._playTone('sine', 330, 310, 0.055, 0.1, 0);
    this._playTone('sine', 330, 290, 0.055, 0.11, 0.13);
  }

  playOutcome(won, incomplete = false) {
    if (!this._canPlay('outcome', 250)) return;
    if (won) {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        this._playTone('triangle', freq, freq, 0.13, 0.36, i * 0.09);
      });
      this._playNoiseBurst(900, 1600, 0.8, 0.09, 0.28, 0.05);
    } else if (incomplete) {
      const notes = [440, 392, 493.88];
      notes.forEach((freq, i) => {
        this._playTone('triangle', freq, freq, 0.11, 0.28, i * 0.09);
      });
    } else {
      const notes = [349.23, 293.66, 220];
      notes.forEach((freq, i) => {
        this._playTone('triangle', freq, freq * 0.97, 0.13, 0.36, i * 0.1);
      });
    }
  }
}
