// Hollow Light — Procedural Silhouette Noir Audio Engine (Web Audio API)
(function (global) {
  'use strict';

  class NoirAudio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.muted = false;
      this.initialized = false;

      // Ambient nodes
      this.rainGain = null;
      this.windGain = null;
      this.pitWindGain = null;
      this.droneGain = null;
      this.noiseBuffer = null;

      // Heartbeat scheduler
      this.heartTimer = 0;
    }

    init() {
      if (this.initialized) {
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.72;
      this.master.connect(this.ctx.destination);

      // Shared white-noise buffer (2.5 seconds)
      const len = Math.floor(this.ctx.sampleRate * 2.5);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      this._startAmbience();
      this.initialized = true;
    }

    _startAmbience() {
      const ctx = this.ctx;

      // 1. Soft dark forest drone (low minor fifth)
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.value = 55.0; // A1
      osc2.frequency.value = 82.41; // E2

      const droneFilter = ctx.createBiquadFilter();
      droneFilter.type = 'lowpass';
      droneFilter.frequency.value = 160;

      this.droneGain = ctx.createGain();
      this.droneGain.gain.value = 0.045;

      osc1.connect(droneFilter);
      osc2.connect(droneFilter);
      droneFilter.connect(this.droneGain);
      this.droneGain.connect(this.master);
      osc1.start();
      osc2.start();

      // 2. Rain bed (filtered noise)
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = this.noiseBuffer;
      rainSrc.loop = true;

      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1850;
      rainFilter.Q.value = 0.65;

      this.rainGain = ctx.createGain();
      this.rainGain.gain.value = 0.015;

      rainSrc.connect(rainFilter);
      rainFilter.connect(this.rainGain);
      this.rainGain.connect(this.master);
      rainSrc.start();

      // 3. Forest wind sigh
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = this.noiseBuffer;
      windSrc.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 340;
      windFilter.Q.value = 2.2;

      this.windGain = ctx.createGain();
      this.windGain.gain.value = 0.03;

      windSrc.connect(windFilter);
      windFilter.connect(this.windGain);
      this.windGain.connect(this.master);
      windSrc.start();

      // 4. Hollow chasm wind cue (rises when approaching a massive pit!)
      const pitSrc = ctx.createBufferSource();
      pitSrc.buffer = this.noiseBuffer;
      pitSrc.loop = true;

      const pitFilter = ctx.createBiquadFilter();
      pitFilter.type = 'bandpass';
      pitFilter.frequency.value = 215;
      pitFilter.Q.value = 6.5;

      this.pitWindGain = ctx.createGain();
      this.pitWindGain.gain.value = 0.0;

      pitSrc.connect(pitFilter);
      pitFilter.connect(this.pitWindGain);
      this.pitWindGain.connect(this.master);
      pitSrc.start();
    }

    setMuted(m) {
      this.muted = !!m;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.05);
      }
    }

    toggleMute() {
      this.setMuted(!this.muted);
      return this.muted;
    }

    updateAmbience(dt, { rainIntensity = 0.25, lightPct = 0.7, pitProximity = 0, playing = false }) {
      if (!this.initialized || !this.ctx) return;
      const now = this.ctx.currentTime;

      const targetRain = playing ? 0.012 + rainIntensity * 0.075 : 0.018;
      const targetWind = playing ? 0.022 + (1 - lightPct) * 0.032 : 0.02;
      const targetPit = playing ? pitProximity * (0.045 + (1 - lightPct) * 0.09) : 0;
      const targetDrone = playing ? 0.035 + (1 - lightPct) * 0.038 : 0.025;

      this.rainGain.gain.setTargetAtTime(targetRain, now, 0.2);
      this.windGain.gain.setTargetAtTime(targetWind, now, 0.2);
      this.pitWindGain.gain.setTargetAtTime(targetPit, now, 0.08);
      this.droneGain.gain.setTargetAtTime(targetDrone, now, 0.3);

      // Subtle heartbeat when light is dangerously low (< 26%)
      if (playing && lightPct < 0.26) {
        const urgency = 1 - lightPct / 0.26;
        const interval = 0.85 - urgency * 0.36;
        this.heartTimer -= dt;
        if (this.heartTimer <= 0) {
          this.heartTimer = interval;
          this.playHeartbeat(0.08 + urgency * 0.14);
        }
      } else {
        this.heartTimer = 0.25;
      }
    }

    playHeartbeat(vol = 0.12) {
      if (!this.initialized || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      [0, 0.16].forEach((offset, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(idx === 0 ? 58 : 48, now + offset);
        osc.frequency.exponentialRampToValueAtTime(28, now + offset + 0.14);
        g.gain.setValueAtTime(0.001, now + offset);
        g.gain.linearRampToValueAtTime(vol * (idx === 0 ? 1 : 0.72), now + offset + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0008, now + offset + 0.16);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now + offset);
        osc.stop(now + offset + 0.18);
      });
    }

    playFootstep(onWood = false) {
      if (!this.initialized || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;

      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = onWood ? 360 + Math.random() * 90 : 210 + Math.random() * 70;
      filter.Q.value = onWood ? 2.4 : 1.3;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(onWood ? 0.095 : 0.065, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

      src.connect(filter);
      filter.connect(g);
      g.connect(this.master);
      src.start(now, Math.random() * 1.2, 0.08);
    }

    playJump() {
      if (!this.initialized || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;

      // Soft cloth whoosh + low muted lift
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(320, now);
      filter.frequency.exponentialRampToValueAtTime(980, now + 0.12);
      filter.Q.value = 1.4;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

      src.connect(filter);
      filter.connect(g);
      g.connect(this.master);
      src.start(now, Math.random() * 1.0, 0.18);

      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.11);
      og.gain.setValueAtTime(0.05, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(og);
      og.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.14);
    }

    playLand(heavy = false) {
      if (!this.initialized || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(heavy ? 105 : 130, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.09);
      g.gain.setValueAtTime(heavy ? 0.14 : 0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.12);
    }

    playNetSwing() {
      if (!this.initialized || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;

      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1600, now);
      filter.frequency.exponentialRampToValueAtTime(460, now + 0.19);
      filter.Q.value = 1.8;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.22, now + 0.035);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      src.connect(filter);
      filter.connect(g);
      g.connect(this.master);
      src.start(now, Math.random() * 1.1, 0.24);
    }

    playCatch(type = 'amber', combo = 1) {
      if (!this.initialized || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;

      if (type === 'crimson') {
        // Dissonant ember buzz
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(165, now);
        osc.frequency.exponentialRampToValueAtTime(78, now + 0.26);

        const flt = ctx.createBiquadFilter();
        flt.type = 'lowpass';
        flt.frequency.value = 520;

        g.gain.setValueAtTime(0.16, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

        osc.connect(flt);
        flt.connect(g);
        g.connect(this.master);
        osc.start(now);
        osc.stop(now + 0.3);
        return;
      }

      // Pentatonic glass-jar chime scaling with combo
      const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
      const baseFreq = scale[Math.min(combo - 1, scale.length - 1)];
      const notes = type === 'azure' ? [baseFreq * 1.25, baseFreq * 1.5, baseFreq * 2.0] : [baseFreq, baseFreq * 1.5];

      notes.forEach((freq, i) => {
        const t = now + i * 0.05;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);

        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(type === 'azure' ? 0.14 : 0.11, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0008, t + (type === 'azure' ? 0.45 : 0.32));

        osc.connect(g);
        g.connect(this.master);
        osc.start(t);
        osc.stop(t + 0.48);
      });
    }

    playDash() {
      if (!this.initialized || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;

      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(500, now);
      filter.frequency.exponentialRampToValueAtTime(2400, now + 0.09);
      filter.frequency.exponentialRampToValueAtTime(300, now + 0.36);
      filter.Q.value = 1.2;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.28, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

      src.connect(filter);
      filter.connect(g);
      g.connect(this.master);
      src.start(now, 0.2, 0.4);

      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(92, now + 0.28);
      og.gain.setValueAtTime(0.14, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(og);
      og.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.32);
    }

    playFlare() {
      if (!this.initialized || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;

      // Rising warm spark hiss + shimmering fifth
      const freqs = [440, 659.25, 880];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f * 0.85, now + idx * 0.04);
        osc.frequency.exponentialRampToValueAtTime(f * 1.12, now + idx * 0.04 + 0.35);
        g.gain.setValueAtTime(0.001, now + idx * 0.04);
        g.gain.linearRampToValueAtTime(0.09, now + idx * 0.04 + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0008, now + idx * 0.04 + 0.55);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now + idx * 0.04);
        osc.stop(now + idx * 0.04 + 0.6);
      });
    }

    playBreak() {
      if (!this.initialized || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;

      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 680;
      filter.Q.value = 0.9;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      src.connect(filter);
      filter.connect(g);
      g.connect(this.master);
      src.start(now, Math.random() * 0.8, 0.25);
    }

    playThunder() {
      if (!this.initialized || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;

      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(280, now);
      filter.frequency.exponentialRampToValueAtTime(65, now + 1.5);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.24, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.7);

      src.connect(filter);
      filter.connect(g);
      g.connect(this.master);
      src.start(now, 0, 1.8);
    }

    playDeath(fall = false) {
      if (!this.initialized || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(fall ? 190 : 120, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + (fall ? 0.55 : 0.28));
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + (fall ? 0.6 : 0.32));
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.65);
    }

    playBeaconClear() {
      if (!this.initialized || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;

      // Warm resolving noir minor-add9 bell chord
      const chord = [220, 261.63, 329.63, 392.0, 493.88, 659.25];
      chord.forEach((f, idx) => {
        const t = now + idx * 0.08;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.11, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0008, t + 1.45);
        osc.connect(g);
        g.connect(this.master);
        osc.start(t);
        osc.stop(t + 1.5);
      });
    }
  }

  global.NoirAudio = NoirAudio;
})(window);
