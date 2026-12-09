// Hollow Light — Moody Silhouette Noir Dark Forest Parallax & World Renderer
(function (global) {
  'use strict';

  // Deterministic PRNG (Mulberry32) so forest silhouettes are consistent & crisp
  function makeRng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  class ForestRenderer {
    constructor(width, height, groundY) {
      this.W = width;
      this.H = height;
      this.groundY = groundY;
      this.stripW = 1920;

      this.layers = {
        far: null,
        mid: null,
        near: null,
        fore: null
      };

      this.grainCanvas = this._createGrainCanvas();
      this.rainDrops = [];
      this.ripples = [];
      this.fogPuffs = [];
      this.bgSpores = [];

      this._initWeather();
    }

    _createGrainCanvas() {
      const c = document.createElement('canvas');
      c.width = 160;
      c.height = 160;
      const g = c.getContext('2d');
      const img = g.createImageData(160, 160);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.random() > 0.5 ? 255 : 0;
        img.data[i] = v;
        img.data[i + 1] = v;
        img.data[i + 2] = v;
        img.data[i + 3] = 14;
      }
      g.putImageData(img, 0, 0);
      return c;
    }

    _initWeather() {
      for (let i = 0; i < 150; i++) {
        this.rainDrops.push({
          x: Math.random() * this.W,
          y: Math.random() * this.H,
          len: 14 + Math.random() * 20,
          speed: 780 + Math.random() * 440,
          alpha: 0.14 + Math.random() * 0.25
        });
      }
      for (let i = 0; i < 24; i++) {
        this.fogPuffs.push({
          x: Math.random() * (this.W + 600) - 300,
          y: this.groundY - 40 - Math.random() * 170,
          rx: 180 + Math.random() * 260,
          ry: 36 + Math.random() * 58,
          speed: 14 + Math.random() * 26,
          alpha: 0.045 + Math.random() * 0.06
        });
      }
      for (let i = 0; i < 36; i++) {
        this.bgSpores.push({
          x: Math.random() * this.W,
          y: 90 + Math.random() * (this.groundY - 130),
          r: 1 + Math.random() * 2,
          phase: Math.random() * Math.PI * 2,
          drift: 10 + Math.random() * 18
        });
      }
    }

    buildForLevel(level) {
      const p = level.palette;
      this.layers.far = this._buildFarRidgeStrip(p.farTree, 101 + level.id * 37);
      this.layers.mid = this._buildMidForestStrip(p.midTree, 211 + level.id * 53);
      this.layers.near = this._buildNearTrunksStrip(p.nearTree, 331 + level.id * 71);
      this.layers.fore = this._buildForegroundStrip('#020305', 449 + level.id * 89);
    }

    // Helper: draw a jagged gothic pine silhouette
    _drawPine(ctx, x, baseY, height, spread, rng) {
      const tiers = 5 + Math.floor(rng() * 4);
      ctx.beginPath();
      ctx.moveTo(x - spread * 0.12, baseY);
      ctx.lineTo(x + spread * 0.12, baseY);
      ctx.lineTo(x + spread * 0.05, baseY - height);
      ctx.lineTo(x - spread * 0.05, baseY - height);
      ctx.closePath();
      ctx.fill();

      for (let t = 0; t < tiers; t++) {
        const frac = t / tiers;
        const tierY = baseY - height * (0.22 + frac * 0.76);
        const tierW = spread * (1.05 - frac * 0.72) * (0.85 + rng() * 0.3);
        const tierH = (height / tiers) * (1.35 + rng() * 0.3);
        const droop = 6 + (1 - frac) * 14;

        ctx.beginPath();
        ctx.moveTo(x, tierY - tierH);
        ctx.quadraticCurveTo(x + tierW * 0.48, tierY - tierH * 0.25, x + tierW, tierY + droop);
        ctx.lineTo(x + tierW * 0.52, tierY + droop * 0.35);
        ctx.lineTo(x + tierW * 0.24, tierY + droop * 0.65);
        ctx.lineTo(x, tierY + droop * 0.2);
        ctx.lineTo(x - tierW * 0.24, tierY + droop * 0.65);
        ctx.lineTo(x - tierW * 0.52, tierY + droop * 0.35);
        ctx.lineTo(x - tierW, tierY + droop);
        ctx.quadraticCurveTo(x - tierW * 0.48, tierY - tierH * 0.25, x, tierY - tierH);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Helper: draw a gnarled dead oak / twisting dark forest tree with branches
    _drawGnarledTree(ctx, x, baseY, trunkW, height, rng, withHangingMoss = false) {
      const lean = (rng() - 0.5) * 44;
      const topX = x + lean;
      const topY = baseY - height;

      // Tapered curved trunk
      ctx.beginPath();
      ctx.moveTo(x - trunkW * 0.65, baseY + 12);
      ctx.quadraticCurveTo(x - trunkW * 0.35 + lean * 0.3, baseY - height * 0.48, topX - trunkW * 0.16, topY);
      ctx.lineTo(topX + trunkW * 0.16, topY);
      ctx.quadraticCurveTo(x + trunkW * 0.35 + lean * 0.3, baseY - height * 0.48, x + trunkW * 0.65, baseY + 12);
      ctx.closePath();
      ctx.fill();

      // Recursive jagged limbs
      const branchCount = 4 + Math.floor(rng() * 4);
      const drawLimb = (bx, by, angle, len, width, depth) => {
        if (depth <= 0 || len < 14) return;
        const midX = bx + Math.cos(angle) * len * 0.52 + (rng() - 0.5) * 14;
        const midY = by + Math.sin(angle) * len * 0.52 + (rng() - 0.5) * 12;
        const ex = bx + Math.cos(angle) * len;
        const ey = by + Math.sin(angle) * len;

        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(midX, midY, ex, ey);
        ctx.stroke();

        // Hanging moss wisps on near/mid gnarled limbs
        if (withHangingMoss && depth === 2 && rng() > 0.35) {
          const mossCount = 2 + Math.floor(rng() * 3);
          ctx.lineWidth = 1.6;
          for (let m = 0; m < mossCount; m++) {
            const mt = 0.25 + m * 0.24;
            const mx = bx + (ex - bx) * mt;
            const my = by + (ey - by) * mt;
            const mLen = 18 + rng() * 34;
            ctx.beginPath();
            ctx.moveTo(mx, my);
            ctx.quadraticCurveTo(mx + (rng() - 0.5) * 7, my + mLen * 0.55, mx + (rng() - 0.5) * 4, my + mLen);
            ctx.stroke();
          }
        }

        const sub = 1 + (rng() > 0.35 ? 1 : 0);
        for (let s = 0; s < sub; s++) {
          const dir = (s === 0 ? -1 : 1) * (0.28 + rng() * 0.42);
          drawLimb(ex, ey, angle + dir, len * (0.58 + rng() * 0.2), width * 0.62, depth - 1);
        }
      };

      for (let i = 0; i < branchCount; i++) {
        const hFrac = 0.36 + (i / branchCount) * 0.6;
        const bx = x + lean * hFrac;
        const by = baseY - height * hFrac;
        const side = i % 2 === 0 ? -1 : 1;
        const angle = -Math.PI / 2 + side * (0.55 + rng() * 0.65);
        drawLimb(bx, by, angle, 56 + rng() * 75, trunkW * 0.34, 3);
      }
    }

    _buildFarRidgeStrip(color, seed) {
      const c = document.createElement('canvas');
      c.width = this.stripW;
      c.height = this.H;
      const ctx = c.getContext('2d');
      const rng = makeRng(seed);

      // Rolling distant mountain ridge
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, this.H);
      for (let x = 0; x <= this.stripW; x += 24) {
        const wave =
          Math.sin((x / this.stripW) * Math.PI * 4) * 34 +
          Math.sin((x / this.stripW) * Math.PI * 10 + 1.4) * 18;
        ctx.lineTo(x, this.groundY - 145 + wave);
      }
      ctx.lineTo(this.stripW, this.H);
      ctx.closePath();
      ctx.fill();

      // Dense distant conifer spires wrapping seamlessly across stripW
      for (let i = 0; i < 72; i++) {
        const x = rng() * this.stripW;
        const h = 110 + rng() * 140;
        const sp = 22 + rng() * 26;
        const by = this.groundY - 75;
        this._drawPine(ctx, x, by, h, sp, rng);
        if (x < 80) this._drawPine(ctx, x + this.stripW, by, h, sp, rng);
        if (x > this.stripW - 80) this._drawPine(ctx, x - this.stripW, by, h, sp, rng);
      }

      return c;
    }

    _buildMidForestStrip(color, seed) {
      const c = document.createElement('canvas');
      c.width = this.stripW;
      c.height = this.H;
      const ctx = c.getContext('2d');
      const rng = makeRng(seed);

      ctx.fillStyle = color;
      ctx.strokeStyle = color;

      // Mix of tall dark spruces and crooked dead oaks
      for (let i = 0; i < 42; i++) {
        const x = (i / 42) * this.stripW + (rng() - 0.5) * 38;
        const isGnarled = rng() > 0.62;
        if (isGnarled) {
          const h = 360 + rng() * 195;
          const tw = 16 + rng() * 14;
          this._drawGnarledTree(ctx, x, this.H + 20, tw, h, rng, true);
          if (x < 160) this._drawGnarledTree(ctx, x + this.stripW, this.H + 20, tw, h, rng, true);
          if (x > this.stripW - 160) this._drawGnarledTree(ctx, x - this.stripW, this.H + 20, tw, h, rng, true);
        } else {
          const h = 320 + rng() * 220;
          const sp = 42 + rng() * 38;
          this._drawPine(ctx, x, this.H + 20, h, sp, rng);
          if (x < 110) this._drawPine(ctx, x + this.stripW, this.H + 20, h, sp, rng);
          if (x > this.stripW - 110) this._drawPine(ctx, x - this.stripW, this.H + 20, h, sp, rng);
        }
      }

      // Soft lower fog band extending cleanly below road level (no hard cutoff at groundY)
      const fog = ctx.createLinearGradient(0, this.groundY - 190, 0, this.H);
      fog.addColorStop(0, 'rgba(24, 38, 52, 0)');
      fog.addColorStop(0.65, 'rgba(36, 54, 72, 0.34)');
      fog.addColorStop(1, 'rgba(18, 28, 40, 0.48)');
      ctx.fillStyle = fog;
      ctx.fillRect(0, this.groundY - 190, this.stripW, this.H - (this.groundY - 190));

      return c;
    }

    _buildNearTrunksStrip(color, seed) {
      const c = document.createElement('canvas');
      c.width = this.stripW;
      c.height = this.H;
      const ctx = c.getContext('2d');
      const rng = makeRng(seed);

      ctx.fillStyle = color;
      ctx.strokeStyle = color;

      // Towering dark forest trunks + upper canopy archways
      const count = 16;
      for (let i = 0; i < count; i++) {
        const x = (i / count) * this.stripW + (rng() - 0.5) * 75;
        const tw = 26 + rng() * 30;
        const h = 560 + rng() * 220;
        this._drawGnarledTree(ctx, x, this.H + 25, tw, h, rng, true);
        if (x < 220) this._drawGnarledTree(ctx, x + this.stripW, this.H + 25, tw, h, rng, true);
        if (x > this.stripW - 220) this._drawGnarledTree(ctx, x - this.stripW, this.H + 25, tw, h, rng, true);
      }

      // Dense overhanging gothic canopy silhouette along top of frame
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(this.stripW, 0);
      for (let x = this.stripW; x >= 0; x -= 32) {
        const sag = 34 + Math.sin((x / this.stripW) * Math.PI * 8) * 18 + Math.cos((x / this.stripW) * Math.PI * 18) * 14;
        ctx.lineTo(x, sag);
      }
      ctx.closePath();
      ctx.fill();

      return c;
    }

    _buildForegroundStrip(color, seed) {
      const c = document.createElement('canvas');
      c.width = this.stripW;
      c.height = this.H;
      const ctx = c.getContext('2d');
      const rng = makeRng(seed);

      ctx.fillStyle = color;

      // Occasional massive foreground passing trunks (subtle frame depth)
      for (let i = 0; i < 4; i++) {
        const x = (i / 4) * this.stripW + 180 + rng() * 140;
        const w = 52 + rng() * 44;
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.moveTo(x - w * 0.6, this.H);
        ctx.lineTo(x - w * 0.42, 0);
        ctx.lineTo(x + w * 0.42, 0);
        ctx.lineTo(x + w * 0.6, this.H);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Lower foreground silhouette reeds / ferns along bottom edge
      for (let i = 0; i < 46; i++) {
        const x = rng() * this.stripW;
        const blades = 3 + Math.floor(rng() * 4);
        for (let b = 0; b < blades; b++) {
          const ang = -Math.PI / 2 + (rng() - 0.5) * 1.1;
          const len = 34 + rng() * 54;
          ctx.beginPath();
          ctx.moveTo(x - 4, this.H + 8);
          ctx.quadraticCurveTo(
            x + Math.cos(ang) * len * 0.55,
            this.H - Math.abs(Math.sin(ang)) * len * 0.6,
            x + Math.cos(ang) * len,
            this.H - Math.abs(Math.sin(ang)) * len
          );
          ctx.lineTo(x + 4, this.H + 8);
          ctx.closePath();
          ctx.fill();
        }
      }

      return c;
    }

    _drawTiled(ctx, strip, scrollX) {
      if (!strip) return;
      const w = strip.width;
      const offset = -((scrollX % w) + w) % w;
      ctx.drawImage(strip, offset, 0);
      if (offset + w < this.W) {
        ctx.drawImage(strip, offset + w, 0);
      }
    }

    updateWeather(dt, cameraX, speed, level, isOverPitFn) {
      const rainStrength = level ? level.rain : 0.25;

      // Update rain streaks
      const activeCount = Math.floor(this.rainDrops.length * Math.min(1, rainStrength + 0.08));
      for (let i = 0; i < activeCount; i++) {
        const d = this.rainDrops[i];
        d.x -= (155 + speed * 0.22) * dt;
        d.y += d.speed * dt;
        if (d.y >= this.groundY - 2) {
          const worldX = cameraX + d.x;
          // Only create road splash ripple if over SOLID ground (diegetic pit cue!)
          if (isOverPitFn && !isOverPitFn(worldX) && Math.random() < 0.36) {
            this.ripples.push({
              worldX,
              y: this.groundY + 1 + Math.random() * 5,
              life: 0,
              maxLife: 0.26 + Math.random() * 0.16,
              maxR: 6 + Math.random() * 8
            });
          }
          d.y = -20 - Math.random() * 80;
          d.x = Math.random() * (this.W + 260);
        }
        if (d.x < -40) {
          d.x += this.W + 240;
        }
      }

      // Update road ripples
      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const r = this.ripples[i];
        r.life += dt;
        if (r.life >= r.maxLife) {
          this.ripples.splice(i, 1);
        }
      }

      // Update drifting low fog
      for (let i = 0; i < this.fogPuffs.length; i++) {
        const f = this.fogPuffs[i];
        f.x -= (f.speed + speed * 0.12) * dt;
        if (f.x + f.rx < -120) {
          f.x = this.W + f.rx + Math.random() * 180;
        }
      }

      // Background ambient forest spores
      for (let i = 0; i < this.bgSpores.length; i++) {
        const s = this.bgSpores[i];
        s.phase += dt * 1.6;
        s.x -= (s.drift + speed * 0.06) * dt;
        if (s.x < -10) s.x = this.W + 10;
      }
    }

    drawBackdrop(ctx, cameraX, time, level, lightningAlpha) {
      const p = level.palette;

      // Sky gradient
      const sky = ctx.createLinearGradient(0, 0, 0, this.groundY);
      sky.addColorStop(0, p.skyTop);
      sky.addColorStop(0.55, p.skyMid);
      sky.addColorStop(1, p.skyLow);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, this.W, this.H);

      // Lightning sky flash
      if (lightningAlpha > 0.01) {
        ctx.fillStyle = `rgba(195, 222, 255, ${lightningAlpha * 0.48})`;
        ctx.fillRect(0, 0, this.W, this.H);
      }

      // Pale foggy moon (drifts ultra-slowly)
      const moonX = this.W * 0.74 - (cameraX * 0.004) % 160;
      const moonY = 128;
      const moonGlow = ctx.createRadialGradient(moonX, moonY, 16, moonX, moonY, 240);
      moonGlow.addColorStop(0, 'rgba(220, 234, 248, 0.24)');
      moonGlow.addColorStop(0.35, 'rgba(155, 185, 215, 0.09)');
      moonGlow.addColorStop(1, 'rgba(20, 32, 48, 0)');
      ctx.fillStyle = moonGlow;
      ctx.beginPath();
      ctx.arc(moonX, moonY, 240, 0, Math.PI * 2);
      ctx.fill();

      // Moon disc
      ctx.fillStyle = p.moon;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(moonX, moonY, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Diagonal crepuscular moonlight shafts filtering through canopy
      ctx.save();
      const shaftOffset = (cameraX * 0.08) % 420;
      for (let i = -1; i < 4; i++) {
        const sx = i * 420 - shaftOffset + 220;
        const grad = ctx.createLinearGradient(sx, 0, sx - 160, this.groundY);
        grad.addColorStop(0, 'rgba(185, 212, 238, 0.065)');
        grad.addColorStop(0.7, 'rgba(150, 180, 210, 0.025)');
        grad.addColorStop(1, 'rgba(150, 180, 210, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx + 88, 0);
        ctx.lineTo(sx - 110, this.groundY);
        ctx.lineTo(sx - 230, this.groundY);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Parallax forest layers
      this._drawTiled(ctx, this.layers.far, cameraX * 0.12);

      // Subtle mid-distance volumetric fog veil (extends past groundY so ravines stay misty)
      const midFog = ctx.createLinearGradient(0, this.groundY - 220, 0, this.H);
      midFog.addColorStop(0, 'rgba(28, 42, 56, 0)');
      midFog.addColorStop(0.62, `rgba(42, 62, 82, ${0.28 * level.fogDensity})`);
      midFog.addColorStop(1, `rgba(22, 34, 48, ${0.38 * level.fogDensity})`);
      ctx.fillStyle = midFog;
      ctx.fillRect(0, this.groundY - 220, this.W, this.H - (this.groundY - 220));

      this._drawTiled(ctx, this.layers.mid, cameraX * 0.28);

      // Drifting ambient forest dust / spores
      for (let i = 0; i < this.bgSpores.length; i++) {
        const s = this.bgSpores[i];
        const a = 0.08 + 0.09 * Math.sin(s.phase);
        ctx.fillStyle = `rgba(185, 212, 235, ${a})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y + Math.sin(s.phase * 0.8) * 6, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      this._drawTiled(ctx, this.layers.near, cameraX * 0.55);

      // Drifting low fog banks
      for (let i = 0; i < this.fogPuffs.length; i++) {
        const f = this.fogPuffs[i];
        const fg = ctx.createRadialGradient(f.x, f.y, 10, f.x, f.y, f.rx);
        fg.addColorStop(0, `rgba(120, 152, 180, ${f.alpha * level.fogDensity})`);
        fg.addColorStop(1, 'rgba(20, 30, 42, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.ellipse(f.x, f.y, f.rx, f.ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawTerrainAndWorld(ctx, cameraX, time, level, runtimePlatforms, runtimeObstacles, playerLightScreenPos) {
      const viewLeft = cameraX - 120;
      const viewRight = cameraX + this.W + 140;

      // 1. Compute solid ground segments between pits
      const segments = [];
      let cur = -400;
      for (let i = 0; i < level.pits.length; i++) {
        const p = level.pits[i];
        if (p.x > cur) {
          segments.push({ start: cur, end: p.x });
        }
        cur = Math.max(cur, p.x + p.w);
      }
      segments.push({ start: cur, end: level.length + 1400 });

      // 2. Deep misty ravine chasms (pale moonlit fog inside pit contrasts starkly with pitch-black cliffs!)
      for (let i = 0; i < level.pits.length; i++) {
        const p = level.pits[i];
        if (p.x + p.w < viewLeft || p.x > viewRight) continue;
        const sx = p.x - cameraX;

        // Soft luminous indigo-slate ravine fog rising from below so the gap reads immediately as open void
        const chasmFog = ctx.createLinearGradient(0, this.groundY - 6, 0, this.H);
        chasmFog.addColorStop(0, 'rgba(66, 94, 124, 0.36)');
        chasmFog.addColorStop(0.28, 'rgba(46, 68, 92, 0.56)');
        chasmFog.addColorStop(0.72, 'rgba(20, 32, 46, 0.84)');
        chasmFog.addColorStop(1, 'rgba(6, 10, 16, 0.96)');
        ctx.fillStyle = chasmFog;
        ctx.fillRect(sx, this.groundY - 4, p.w, this.H - this.groundY + 8);

        // Subtle vertical depth rays inside the ravine
        const innerGlow = ctx.createLinearGradient(sx, 0, sx + p.w, 0);
        innerGlow.addColorStop(0, 'rgba(2, 4, 8, 0.65)');
        innerGlow.addColorStop(0.18, 'rgba(95, 130, 166, 0.14)');
        innerGlow.addColorStop(0.5, 'rgba(115, 152, 188, 0.22)');
        innerGlow.addColorStop(0.82, 'rgba(95, 130, 166, 0.14)');
        innerGlow.addColorStop(1, 'rgba(2, 4, 8, 0.65)');
        ctx.fillStyle = innerGlow;
        ctx.fillRect(sx, this.groundY, p.w, this.H - this.groundY);

        // Rising misty updrafts curling out of the pit
        for (let w = 0; w < 4; w++) {
          const frac = (time * 0.42 + w * 0.25 + i * 0.19) % 1;
          const wx = sx + p.w * (0.16 + w * 0.22) + Math.sin(time * 2.2 + w * 1.4) * 12;
          const wy = this.H - 12 - frac * (this.H - this.groundY + 55);
          const alpha = Math.sin(frac * Math.PI) * 0.26;
          const mg = ctx.createRadialGradient(wx, wy, 4, wx, wy, 42);
          mg.addColorStop(0, `rgba(175, 208, 238, ${alpha})`);
          mg.addColorStop(1, 'rgba(145, 175, 204, 0)');
          ctx.fillStyle = mg;
          ctx.beginPath();
          ctx.arc(wx, wy, 42, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 3. Draw solid ground segments with sheer jagged cliff faces, roots & grass tufts
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        if (seg.end < viewLeft || seg.start > viewRight) continue;
        const x1 = Math.max(seg.start, viewLeft) - cameraX;
        const x2 = Math.min(seg.end, viewRight) - cameraX;
        const hasLeftCliff = seg.start > -300 && seg.start >= viewLeft - 20;
        const hasRightCliff = seg.end < level.length + 1000 && seg.end <= viewRight + 20;

        // Main silhouette ground mass with craggy cliff walls
        ctx.fillStyle = '#020407';
        ctx.beginPath();
        if (hasLeftCliff) {
          ctx.moveTo(x1 - 10, this.H + 4);
          ctx.lineTo(x1 - 6, this.groundY + 92);
          ctx.lineTo(x1 - 2, this.groundY + 42);
          ctx.lineTo(x1, this.groundY);
        } else {
          ctx.moveTo(x1, this.H + 4);
          ctx.lineTo(x1, this.groundY);
        }
        // Subtle uneven forest floor contour
        const step = 36;
        for (let x = x1; x <= x2; x += step) {
          const wx = x + cameraX;
          const bump = Math.sin(wx * 0.025) * 2.2 + Math.cos(wx * 0.07) * 1.2;
          ctx.lineTo(x, this.groundY + bump);
        }
        ctx.lineTo(x2, this.groundY);
        if (hasRightCliff) {
          ctx.lineTo(x2 + 2, this.groundY + 44);
          ctx.lineTo(x2 + 7, this.groundY + 95);
          ctx.lineTo(x2 + 12, this.H + 4);
        } else {
          ctx.lineTo(x2, this.H + 4);
        }
        ctx.closePath();
        ctx.fill();

        // Crisp moonlit wet road rim + 90-degree cliff drop-off edge highlight!
        ctx.strokeStyle = 'rgba(165, 202, 236, 0.36)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        if (hasLeftCliff) {
          ctx.moveTo(x1 - 7, this.H);
          ctx.lineTo(x1 - 2, this.groundY + 42);
          ctx.lineTo(x1, this.groundY + 1);
        } else {
          ctx.moveTo(x1, this.groundY + 1);
        }
        ctx.lineTo(x2, this.groundY + 1);
        if (hasRightCliff) {
          ctx.lineTo(x2 + 2, this.groundY + 44);
          ctx.lineTo(x2 + 8, this.H);
        }
        ctx.stroke();

        // Wet ground lantern reflection strictly clipped to THIS solid segment (never bleeds over pits!)
        if (playerLightScreenPos && playerLightScreenPos.lightPct > 0.05) {
          const rLeft = Math.max(x1, playerLightScreenPos.x - 180);
          const rRight = Math.min(x2, playerLightScreenPos.x + 180);
          if (rRight > rLeft) {
            const refl = ctx.createRadialGradient(
              playerLightScreenPos.x,
              this.groundY + 6,
              4,
              playerLightScreenPos.x,
              this.groundY + 6,
              140 * playerLightScreenPos.lightPct + 35
            );
            refl.addColorStop(0, `rgba(247, 198, 104, ${0.26 * playerLightScreenPos.lightPct})`);
            refl.addColorStop(1, 'rgba(247, 198, 104, 0)');
            ctx.fillStyle = refl;
            ctx.fillRect(rLeft, this.groundY, rRight - rLeft, 20);
          }
        }

        // Exposed gnarled roots + broken weathered cliff-edge marker stub
        const drawCliffDetails = (edgeWorldX, dir) => {
          if (edgeWorldX < viewLeft || edgeWorldX > viewRight) return;
          const ex = edgeWorldX - cameraX;

          // Snapped timber guardrail post leaning slightly toward the chasm
          ctx.strokeStyle = '#030508';
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.moveTo(ex - dir * 10, this.groundY + 3);
          ctx.lineTo(ex - dir * 5, this.groundY - 22);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(175, 208, 238, 0.28)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(ex - dir * 10 + dir * 2, this.groundY + 1);
          ctx.lineTo(ex - dir * 5 + dir * 2, this.groundY - 22);
          ctx.stroke();

          // Dangling roots overhanging the sheer cliff drop
          ctx.strokeStyle = '#020407';
          ctx.lineWidth = 3;
          for (let r = 0; r < 3; r++) {
            const ry = this.groundY + 10 + r * 16;
            const rLen = 14 + ((edgeWorldX * 7 + r * 13) % 18);
            ctx.beginPath();
            ctx.moveTo(ex, ry);
            ctx.quadraticCurveTo(ex + dir * rLen * 0.65, ry + 7, ex + dir * rLen, ry + 20);
            ctx.stroke();
          }
        };
        if (hasLeftCliff) drawCliffDetails(seg.start, -1);
        if (hasRightCliff) drawCliffDetails(seg.end, 1);

        // Grass blades along segment
        const firstTuft = Math.ceil(Math.max(seg.start, viewLeft) / 48) * 48;
        ctx.strokeStyle = '#020407';
        ctx.lineWidth = 2;
        for (let gx = firstTuft; gx < Math.min(seg.end - 8, viewRight); gx += 48) {
          const sx = gx - cameraX;
          const lean = Math.sin(time * 2.6 + gx * 0.03) * 4;
          const h = 7 + Math.abs(Math.sin(gx * 0.13)) * 10;
          ctx.beginPath();
          ctx.moveTo(sx, this.groundY + 2);
          ctx.quadraticCurveTo(sx + lean * 0.5, this.groundY - h * 0.6, sx + lean, this.groundY - h);
          ctx.moveTo(sx + 5, this.groundY + 2);
          ctx.quadraticCurveTo(sx + 7 + lean * 0.5, this.groundY - h * 0.5, sx + 9 + lean, this.groundY - h * 0.85);
          ctx.stroke();
        }
      }

      // 5. Roadside dim shrine lanterns (checkpoints / landmarks)
      for (let i = 0; i < level.shrines.length; i++) {
        const sh = level.shrines[i];
        if (sh.x < viewLeft || sh.x > viewRight) continue;
        this._drawShrineLantern(ctx, sh.x - cameraX, this.groundY, time, false);
      }

      // 6. Finish Watchtower Beacon
      if (level.length > viewLeft - 220 && level.length < viewRight + 220) {
        this._drawFinishBeacon(ctx, level.length - cameraX, this.groundY, time);
      }

      // 7. Elevated Platforms / Bridges / Crumbling Planks
      for (let i = 0; i < runtimePlatforms.length; i++) {
        const pl = runtimePlatforms[i];
        if (pl.fallen || pl.x + pl.w < viewLeft || pl.x > viewRight) continue;
        const sx = pl.x - cameraX + (pl.shake > 0 ? (Math.random() - 0.5) * 4 : 0);
        const sy = pl.y + pl.dropY;

        // Support timber silhouette struts (for non-crumbling bridges; pilings plunge into chasm if over a pit)
        if (!pl.crumbling) {
          const legOverPit = (wx) => level.pits.some((pt) => wx > pt.x && wx < pt.x + pt.w);
          const leftBottom = legOverPit(pl.x + 12) ? this.H + 10 : this.groundY + 6;
          const rightBottom = legOverPit(pl.x + pl.w - 12) ? this.H + 10 : this.groundY + 6;
          ctx.strokeStyle = '#030508';
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.moveTo(sx + 18, sy + pl.h);
          ctx.lineTo(sx + 6, leftBottom);
          ctx.moveTo(sx + pl.w - 18, sy + pl.h);
          ctx.lineTo(sx + pl.w - 6, rightBottom);
          ctx.stroke();

          // Cross-bracing
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(sx + 18, sy + pl.h + 12);
          ctx.lineTo(sx + 56, sy + pl.h + 44);
          ctx.moveTo(sx + pl.w - 18, sy + pl.h + 12);
          ctx.lineTo(sx + pl.w - 56, sy + pl.h + 44);
          ctx.stroke();
        }

        // Plank deck silhouette
        ctx.fillStyle = '#030508';
        ctx.beginPath();
        ctx.roundRect(sx, sy, pl.w, pl.h, 3);
        ctx.fill();

        // Top moonlight edge & plank seams (crumbling planks look fractured/rickety)
        ctx.strokeStyle = pl.crumbling
          ? 'rgba(215, 168, 108, 0.36)'
          : 'rgba(160, 190, 220, 0.25)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(sx + 2, sy + 1);
        ctx.lineTo(sx + pl.w - 2, sy + 1);
        ctx.stroke();

        if (pl.crumbling) {
          ctx.strokeStyle = '#151c26';
          ctx.lineWidth = 1.5;
          for (let px = sx + 28; px < sx + pl.w - 16; px += 34) {
            ctx.beginPath();
            ctx.moveTo(px, sy);
            ctx.lineTo(px + 3, sy + pl.h);
            ctx.stroke();
          }
        }
      }

      // 8. Obstacles (fallen logs, gothic iron fences, breakable thorny briars)
      for (let i = 0; i < runtimeObstacles.length; i++) {
        const ob = runtimeObstacles[i];
        if (ob.broken || ob.x + ob.w < viewLeft || ob.x > viewRight) continue;
        const sx = ob.x - cameraX;
        const sy = this.groundY - ob.h;

        if (ob.kind === 'log') {
          this._drawLogObstacle(ctx, sx, sy, ob.w, ob.h);
        } else if (ob.kind === 'fence') {
          this._drawFenceObstacle(ctx, sx, sy, ob.w, ob.h);
        } else if (ob.kind === 'briar') {
          this._drawBriarObstacle(ctx, sx, sy, ob.w, ob.h, time);
        }
      }
    }

    _drawLogObstacle(ctx, x, y, w, h) {
      ctx.fillStyle = '#030508';
      ctx.beginPath();
      ctx.ellipse(x + w * 0.5, y + h * 0.58, w * 0.54, h * 0.46, -0.08, 0, Math.PI * 2);
      ctx.fill();

      // Snapped branch stubs
      ctx.strokeStyle = '#030508';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + w * 0.3, y + h * 0.3);
      ctx.lineTo(x + w * 0.12, y - 8);
      ctx.moveTo(x + w * 0.72, y + h * 0.35);
      ctx.lineTo(x + w * 0.92, y + 4);
      ctx.stroke();

      // Subtle moon rim highlight
      ctx.strokeStyle = 'rgba(155, 185, 215, 0.24)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(x + w * 0.5, y + h * 0.56, w * 0.48, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }

    _drawFenceObstacle(ctx, x, y, w, h) {
      ctx.fillStyle = '#030508';
      ctx.strokeStyle = '#030508';

      // Wrought-iron gothic spikes
      const bars = 4;
      for (let i = 0; i < bars; i++) {
        const bx = x + 4 + (i / (bars - 1)) * (w - 8);
        ctx.fillRect(bx - 2.5, y + 10, 5, h - 10);
        // Spear tip
        ctx.beginPath();
        ctx.moveTo(bx, y - 3);
        ctx.lineTo(bx + 5.5, y + 12);
        ctx.lineTo(bx - 5.5, y + 12);
        ctx.closePath();
        ctx.fill();
      }
      // Crossbars
      ctx.fillRect(x, y + 20, w, 5);
      ctx.fillRect(x, y + h - 16, w, 5);

      // Faint metallic glint on spear tips
      ctx.strokeStyle = 'rgba(180, 210, 240, 0.28)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < bars; i++) {
        const bx = x + 4 + (i / (bars - 1)) * (w - 8);
        ctx.beginPath();
        ctx.moveTo(bx, y - 2);
        ctx.lineTo(bx + 3.5, y + 10);
        ctx.stroke();
      }
    }

    _drawBriarObstacle(ctx, x, y, w, h, time) {
      // Tangled thorny bramble thicket (shatterable via Flash-Dash)
      ctx.strokeStyle = '#030508';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const bx = x + (i / 5) * w;
        ctx.beginPath();
        ctx.moveTo(bx, y + h + 2);
        ctx.quadraticCurveTo(
          x + w * 0.5 + (i - 2.5) * 12,
          y + h * 0.45,
          x + w - (i / 5) * w + Math.sin(time * 2 + i) * 2,
          y + (i % 2) * 14
        );
        ctx.stroke();
      }

      // Faint brittle amber-dry highlights hinting it can be dashed through
      ctx.strokeStyle = 'rgba(235, 175, 92, 0.34)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(x + 8, y + h * 0.72);
      ctx.quadraticCurveTo(x + w * 0.5, y + 10, x + w - 6, y + h * 0.45);
      ctx.stroke();
    }

    _drawShrineLantern(ctx, sx, groundY, time) {
      const sway = Math.sin(time * 2.2 + sx * 0.01) * 3;
      // Crooked wrought-iron lamp post
      ctx.strokeStyle = '#04060a';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(sx, groundY + 4);
      ctx.lineTo(sx, groundY - 128);
      ctx.quadraticCurveTo(sx, groundY - 148, sx + 22, groundY - 144);
      ctx.stroke();

      // Hanging lantern housing
      const lx = sx + 22 + sway;
      const ly = groundY - 124;
      ctx.fillStyle = '#04060a';
      ctx.fillRect(lx - 6, ly - 10, 12, 18);

      // Warm amber core
      const flicker = 0.84 + Math.sin(time * 11 + sx) * 0.12;
      ctx.fillStyle = `rgba(255, 214, 128, ${flicker})`;
      ctx.fillRect(lx - 3.5, ly - 6, 7, 11);
    }

    _drawFinishBeacon(ctx, sx, groundY, time) {
      // Towering Noir Forest Watchtower / Grand Lantern Beacon
      ctx.fillStyle = '#030508';
      ctx.strokeStyle = '#030508';

      // Tall tapered tower base
      ctx.beginPath();
      ctx.moveTo(sx - 34, groundY + 6);
      ctx.lineTo(sx - 18, groundY - 240);
      ctx.lineTo(sx + 18, groundY - 240);
      ctx.lineTo(sx + 34, groundY + 6);
      ctx.closePath();
      ctx.fill();

      // Lantern gallery roof
      ctx.beginPath();
      ctx.moveTo(sx - 36, groundY - 240);
      ctx.lineTo(sx + 36, groundY - 240);
      ctx.lineTo(sx + 28, groundY - 252);
      ctx.lineTo(sx - 28, groundY - 252);
      ctx.closePath();
      ctx.fill();

      // Pointed gothic spire roof
      ctx.beginPath();
      ctx.moveTo(sx - 30, groundY - 294);
      ctx.lineTo(sx, groundY - 345);
      ctx.lineTo(sx + 30, groundY - 294);
      ctx.closePath();
      ctx.fill();

      // Glowing beacon chamber
      const pulse = 0.9 + Math.sin(time * 5.2) * 0.1;
      ctx.fillStyle = `rgba(255, 224, 145, ${pulse})`;
      ctx.fillRect(sx - 16, groundY - 294, 32, 42);

      // Iron mullions
      ctx.fillStyle = '#030508';
      ctx.fillRect(sx - 2, groundY - 294, 4, 42);
      ctx.fillRect(sx - 16, groundY - 275, 32, 3);
    }

    drawRainAndRipples(ctx, cameraX, level) {
      const rainStrength = level ? level.rain : 0.25;
      const activeCount = Math.floor(this.rainDrops.length * Math.min(1, rainStrength + 0.08));

      // Slanted rain streaks
      ctx.strokeStyle = 'rgba(185, 210, 236, 0.28)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (let i = 0; i < activeCount; i++) {
        const d = this.rainDrops[i];
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - d.len * 0.24, d.y + d.len);
      }
      ctx.stroke();

      // Ground splash ripples (vital visual tell: stops cleanly at chasm edges!)
      for (let i = 0; i < this.ripples.length; i++) {
        const r = this.ripples[i];
        const sx = r.worldX - cameraX;
        if (sx < -20 || sx > this.W + 20) continue;
        const t = r.life / r.maxLife;
        const rad = r.maxR * t;
        const alpha = (1 - t) * 0.42;
        ctx.strokeStyle = `rgba(195, 220, 245, ${alpha})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.ellipse(sx, r.y, rad, rad * 0.28, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    drawForegroundFraming(ctx, cameraX) {
      this._drawTiled(ctx, this.layers.fore, cameraX * 1.28);
    }

    drawFilmGrain(ctx) {
      const ox = -Math.floor(Math.random() * 64);
      const oy = -Math.floor(Math.random() * 64);
      ctx.save();
      ctx.globalAlpha = 0.26;
      const pat = ctx.createPattern(this.grainCanvas, 'repeat');
      ctx.fillStyle = pat;
      ctx.translate(ox, oy);
      ctx.fillRect(-ox, -oy, this.W + 64, this.H + 64);
      ctx.restore();
    }
  }

  global.ForestRenderer = ForestRenderer;
})(window);
