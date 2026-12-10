// Hollow Light — Earthy Near-Monochrome Ancient Dark Forest Parallax & World Renderer
(function (global) {
  'use strict';

  // Deterministic PRNG (Mulberry32)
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
        img.data[i + 3] = 15;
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
          alpha: 0.14 + Math.random() * 0.24
        });
      }
      for (let i = 0; i < 24; i++) {
        this.fogPuffs.push({
          x: Math.random() * (this.W + 600) - 300,
          y: this.groundY - 45 - Math.random() * 190,
          rx: 190 + Math.random() * 270,
          ry: 38 + Math.random() * 64,
          speed: 12 + Math.random() * 24,
          alpha: 0.045 + Math.random() * 0.06
        });
      }
      for (let i = 0; i < 36; i++) {
        this.bgSpores.push({
          x: Math.random() * this.W,
          y: 80 + Math.random() * (this.groundY - 120),
          r: 1 + Math.random() * 1.8,
          phase: Math.random() * Math.PI * 2,
          drift: 8 + Math.random() * 16
        });
      }
    }

    buildForLevel(level) {
      const p = level.palette;
      this.layers.far = this._buildFarMistWoodStrip(p.farTree, 101 + level.id * 37);
      this.layers.mid = this._buildMidLaurelForestStrip(p.midTree, p.mossTint || '#19241b', 211 + level.id * 53);
      this.layers.near = this._buildNearGnarledStrip(p.nearTree, p.mossTint || '#1a271c', 331 + level.id * 71);
      this.layers.fore = this._buildForegroundFernsStrip(449 + level.id * 89);
    }

    // Helper: draw dappled organic leaf clusters (ZERO sharp triangles!)
    _drawLeafCluster(ctx, cx, cy, radius, color, mossColor, rng, density = 14) {
      for (let i = 0; i < density; i++) {
        const ang = rng() * Math.PI * 2;
        const dist = Math.sqrt(rng()) * radius;
        const lx = cx + Math.cos(ang) * dist;
        const ly = cy + Math.sin(ang) * dist * 0.68;
        const rx = 4 + rng() * 9;
        const ry = 2.5 + rng() * 5;
        ctx.fillStyle = mossColor && rng() < 0.28 ? mossColor : color;
        ctx.beginPath();
        ctx.ellipse(lx, ly, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Helper: draw a realistic woodland fern frond (curved stem + alternating organic leaflets)
    _drawFernFrond(ctx, x, y, len, angle, color, highlightColor, rng) {
      const segs = 11;
      const curve = (rng() - 0.5) * 0.55;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;

      let prevX = x;
      let prevY = y;
      for (let i = 1; i <= segs; i++) {
        const t = i / segs;
        const a = angle + curve * t;
        const nx = prevX + Math.cos(a) * (len / segs);
        const ny = prevY + Math.sin(a) * (len / segs);

        ctx.beginPath();
        ctx.moveTo(prevX, prevY);
        ctx.lineTo(nx, ny);
        ctx.stroke();

        // Alternating pinnate leaflets tapering cleanly toward tip
        const leafSize = Math.sin(t * Math.PI) * (len * 0.24) + 2;
        const perp = a + Math.PI * 0.5;
        for (const side of [-1, 1]) {
          const lx = nx + Math.cos(perp * side + a * 0.25) * leafSize * side;
          const ly = ny + Math.sin(a + side * 1.15) * leafSize;
          ctx.fillStyle = highlightColor && t > 0.35 && t < 0.8 && side === -1 ? highlightColor : color;
          ctx.beginPath();
          ctx.ellipse(
            (nx + lx) * 0.5,
            (ny + ly) * 0.5,
            leafSize * 0.52,
            2.1 + (1 - t) * 1.8,
            a + side * 1.05,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
        prevX = nx;
        prevY = ny;
      }
      ctx.restore();
    }

    // Helper: draw sinuous, organically curving, gnarled laurel/cloud-forest tree (matches reference!)
    _drawCurvedForestTree(ctx, x, baseY, trunkW, height, color, mossColor, rng, opts = {}) {
      const {
        canopy = true,
        moss = false,
        branchDepth = 3,
        mossHanging = false
      } = opts;

      // S-curved organic spine points from root flare up into canopy
      const steps = 7;
      const spine = [];
      let cx = x;
      let drift = (rng() - 0.5) * 0.36;
      const wavePhase = rng() * Math.PI * 2;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const cy = baseY - t * height;
        const sway = Math.sin(t * Math.PI * 1.7 + wavePhase) * (22 + trunkW * 0.8) * t;
        cx = x + drift * height * t * 0.45 + sway;
        // Organic root flare at base + gnarly slight width irregularity
        const flare = t < 0.16 ? 1 + (0.16 - t) * 3.2 : 1;
        const gnarl = 0.86 + Math.sin(t * 14 + wavePhase) * 0.14;
        const w = trunkW * (1 - t * 0.62) * flare * gnarl;
        spine.push({ x: cx, y: cy, w });
      }

      // Fill organic curved trunk silhouette
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(spine[0].x - spine[0].w * 0.6, spine[0].y + 10);
      for (let i = 1; i <= steps; i++) {
        const p = spine[i];
        const prev = spine[i - 1];
        const mx = (prev.x + p.x) * 0.5 - (prev.w + p.w) * 0.25;
        const my = (prev.y + p.y) * 0.5;
        ctx.quadraticCurveTo(mx, my, p.x - p.w * 0.5, p.y);
      }
      for (let i = steps; i >= 0; i--) {
        const p = spine[i];
        ctx.lineTo(p.x + p.w * 0.5, p.y);
      }
      ctx.closePath();
      ctx.fill();

      // Subtle earthy mossy patch coating along one edge of the curved bark (reference detail!)
      if (moss && mossColor) {
        ctx.strokeStyle = mossColor;
        ctx.lineWidth = Math.max(2, trunkW * 0.22);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(spine[1].x + spine[1].w * 0.32, spine[1].y);
        for (let i = 2; i <= steps - 1; i++) {
          ctx.lineTo(spine[i].x + spine[i].w * 0.32, spine[i].y);
        }
        ctx.stroke();
      }

      // Recursive sinuous arching branches + speckled foliage canopy
      const drawBranch = (bx, by, angle, len, width, depth) => {
        if (depth <= 0 || len < 14) return;
        const curve = (rng() - 0.5) * 0.55;
        const mx = bx + Math.cos(angle + curve * 0.4) * len * 0.55;
        const my = by + Math.sin(angle + curve * 0.4) * len * 0.55;
        const ex = bx + Math.cos(angle + curve) * len;
        const ey = by + Math.sin(angle + curve) * len;

        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(mx, my, ex, ey);
        ctx.stroke();

        // Subtle moss coating along upper side of crooked thick limbs
        if (moss && mossColor && width > 4 && rng() > 0.35) {
          ctx.strokeStyle = mossColor;
          ctx.lineWidth = width * 0.34;
          ctx.beginPath();
          ctx.moveTo(bx, by - width * 0.28);
          ctx.quadraticCurveTo(mx, my - width * 0.28, ex, ey - width * 0.24);
          ctx.stroke();
        }

        // Hanging mossy lichen tendrils
        if (mossHanging && depth === 2 && rng() > 0.35) {
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.4;
          const wisps = 2 + Math.floor(rng() * 3);
          for (let m = 0; m < wisps; m++) {
            const mt = 0.25 + m * 0.24;
            const wx = bx + (ex - bx) * mt;
            const wy = by + (ey - by) * mt;
            const wLen = 16 + rng() * 34;
            ctx.beginPath();
            ctx.moveTo(wx, wy);
            ctx.quadraticCurveTo(wx + (rng() - 0.5) * 7, wy + wLen * 0.55, wx + (rng() - 0.5) * 4, wy + wLen);
            ctx.stroke();
          }
        }

        if (canopy && depth <= 2) {
          this._drawLeafCluster(ctx, ex, ey, 18 + width * 4.5, color, moss ? mossColor : null, rng, depth === 1 ? 12 : 8);
        }

        const forks = depth === branchDepth ? 2 : (rng() > 0.3 ? 2 : 1);
        for (let f = 0; f < forks; f++) {
          const spread = (f === 0 ? -1 : 1) * (0.3 + rng() * 0.45);
          drawBranch(ex, ey, angle + curve + spread, len * (0.62 + rng() * 0.18), width * 0.62, depth - 1);
        }
      };

      const numBranches = 3 + Math.floor(rng() * 3);
      for (let i = 0; i < numBranches; i++) {
        const idx = 2 + Math.floor((i / numBranches) * (steps - 2));
        const anchor = spine[Math.min(steps, idx)];
        const side = i % 2 === 0 ? -1 : 1;
        const baseAng = -Math.PI / 2 + side * (0.42 + rng() * 0.55);
        drawBranch(anchor.x, anchor.y, baseAng, 58 + rng() * 88, Math.max(2.2, anchor.w * 0.46), branchDepth);
      }
    }

    // Layer 1: Distant Misty Cloud-Forest Woodland (slender curved silhouettes in soft ash fog)
    _buildFarMistWoodStrip(color, seed) {
      const c = document.createElement('canvas');
      c.width = this.stripW;
      c.height = this.H;
      const ctx = c.getContext('2d');
      const rng = makeRng(seed);

      // Soft rolling misty woodland floor ridge (no jagged sawtooth peaks!)
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, this.H);
      for (let x = 0; x <= this.stripW; x += 32) {
        const wave =
          Math.sin((x / this.stripW) * Math.PI * 4) * 26 +
          Math.sin((x / this.stripW) * Math.PI * 10 + 1.1) * 12;
        ctx.lineTo(x, this.groundY - 92 + wave);
      }
      ctx.lineTo(this.stripW, this.H);
      ctx.closePath();
      ctx.fill();

      // Dense grove of slender curving distant trunks reaching up into foggy canopy
      for (let i = 0; i < 64; i++) {
        const x = (i / 64) * this.stripW + (rng() - 0.5) * 28;
        const tw = 4.5 + rng() * 7;
        const h = 440 + rng() * 240;
        this._drawCurvedForestTree(ctx, x, this.H + 10, tw, h, color, null, rng, {
          canopy: true,
          moss: false,
          branchDepth: 2
        });
        if (x < 180) this._drawCurvedForestTree(ctx, x + this.stripW, this.H + 10, tw, h, color, null, rng, { canopy: true, branchDepth: 2 });
        if (x > this.stripW - 180) this._drawCurvedForestTree(ctx, x - this.stripW, this.H + 10, tw, h, color, null, rng, { canopy: true, branchDepth: 2 });
      }

      return c;
    }

    // Layer 2: Mid-Far Tangled Laurel Forest with Undergrowth Bushes & Soft Mossy Canopy
    _buildMidLaurelForestStrip(color, mossColor, seed) {
      const c = document.createElement('canvas');
      c.width = this.stripW;
      c.height = this.H;
      const ctx = c.getContext('2d');
      const rng = makeRng(seed);

      // Organic tangled woodland trunks curving across mid-ground
      for (let i = 0; i < 34; i++) {
        const x = (i / 34) * this.stripW + (rng() - 0.5) * 44;
        const tw = 11 + rng() * 14;
        const h = 520 + rng() * 220;
        const draw = (tx) => this._drawCurvedForestTree(ctx, tx, this.H + 20, tw, h, color, mossColor, rng, {
          canopy: true,
          moss: true,
          branchDepth: 3,
          mossHanging: true
        });
        draw(x);
        if (x < 220) draw(x + this.stripW);
        if (x > this.stripW - 220) draw(x - this.stripW);
      }

      // Dense low woodland shrubbery & fern silhouettes along the lower forest edge
      for (let i = 0; i < 42; i++) {
        const bx = rng() * this.stripW;
        const by = this.groundY - 6 + rng() * 18;
        this._drawLeafCluster(ctx, bx, by, 22 + rng() * 28, color, mossColor, rng, 12);
      }

      // Soft hazy cloud-forest depth veil
      const fog = ctx.createLinearGradient(0, this.groundY - 260, 0, this.H);
      fog.addColorStop(0, 'rgba(38, 44, 40, 0)');
      fog.addColorStop(0.65, 'rgba(42, 48, 44, 0.34)');
      fog.addColorStop(1, 'rgba(18, 22, 19, 0.45)');
      ctx.fillStyle = fog;
      ctx.fillRect(0, this.groundY - 260, this.stripW, this.H - (this.groundY - 260));

      return c;
    }

    // Layer 3: Near Ancient Twisted Trunks, Mossy Limbs & Overhead Leafy Arch Canopy
    _buildNearGnarledStrip(color, mossColor, seed) {
      const c = document.createElement('canvas');
      c.width = this.stripW;
      c.height = this.H;
      const ctx = c.getContext('2d');
      const rng = makeRng(seed);

      const count = 15;
      for (let i = 0; i < count; i++) {
        const x = (i / count) * this.stripW + (rng() - 0.5) * 85;
        const tw = 24 + rng() * 26;
        const h = 580 + rng() * 210;
        const draw = (tx) => this._drawCurvedForestTree(ctx, tx, this.H + 25, tw, h, color, mossColor, rng, {
          canopy: true,
          moss: true,
          branchDepth: 3,
          mossHanging: true
        });
        draw(x);
        if (x < 260) draw(x + this.stripW);
        if (x > this.stripW - 260) draw(x - this.stripW);
      }

      // Organic dappled overhead canopy foliage (replaces any rigid flat top bar!)
      for (let x = 0; x < this.stripW; x += 44) {
        const cy = 12 + Math.sin((x / this.stripW) * Math.PI * 10) * 18 + rng() * 24;
        this._drawLeafCluster(ctx, x, cy, 34 + rng() * 26, color, mossColor, rng, 14);
      }

      return c;
    }

    // Layer 4: Foreground Lush Woodland Ferns & Occasional Dark Out-of-Focus Tree Trunks
    _buildForegroundFernsStrip(seed) {
      const c = document.createElement('canvas');
      c.width = this.stripW;
      c.height = this.H;
      const ctx = c.getContext('2d');
      const rng = makeRng(seed);

      // Subtle dark curving foreground trunks passing quickly for deep forest parallax
      for (let i = 0; i < 3; i++) {
        const x = (i / 3) * this.stripW + 220 + rng() * 180;
        const w = 44 + rng() * 34;
        const curve = (rng() - 0.5) * 55;
        ctx.fillStyle = 'rgba(3, 5, 4, 0.78)';
        ctx.beginPath();
        ctx.moveTo(x - w * 0.55, this.H);
        ctx.quadraticCurveTo(x - w * 0.4 + curve * 0.5, this.H * 0.5, x - w * 0.35 + curve, 0);
        ctx.lineTo(x + w * 0.35 + curve, 0);
        ctx.quadraticCurveTo(x + w * 0.4 + curve * 0.5, this.H * 0.5, x + w * 0.55, this.H);
        ctx.closePath();
        ctx.fill();
      }

      // Lush woodland fern clusters along bottom foreground edge (echoing reference's mossy emerald ferns!)
      for (let i = 0; i < 38; i++) {
        const fx = rng() * this.stripW;
        const fronds = 2 + Math.floor(rng() * 3);
        for (let f = 0; f < fronds; f++) {
          const ang = -Math.PI * 0.5 + (rng() - 0.5) * 1.45;
          const len = 46 + rng() * 68;
          this._drawFernFrond(ctx, fx, this.H + 10, len, ang, '#070e09', '#142718', rng);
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
      const activeCount = Math.floor(this.rainDrops.length * Math.min(1, rainStrength + 0.08));
      for (let i = 0; i < activeCount; i++) {
        const d = this.rainDrops[i];
        d.x -= (155 + speed * 0.22) * dt;
        d.y += d.speed * dt;
        if (d.y >= this.groundY - 2) {
          const worldX = cameraX + d.x;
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
        if (d.x < -40) d.x += this.W + 240;
      }

      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const r = this.ripples[i];
        r.life += dt;
        if (r.life >= r.maxLife) this.ripples.splice(i, 1);
      }

      for (let i = 0; i < this.fogPuffs.length; i++) {
        const f = this.fogPuffs[i];
        f.x -= (f.speed + speed * 0.12) * dt;
        if (f.x + f.rx < -120) f.x = this.W + f.rx + Math.random() * 180;
      }

      for (let i = 0; i < this.bgSpores.length; i++) {
        const s = this.bgSpores[i];
        s.phase += dt * 1.5;
        s.x -= (s.drift + speed * 0.06) * dt;
        if (s.x < -10) s.x = this.W + 10;
      }
    }

    drawBackdrop(ctx, cameraX, time, level, lightningAlpha) {
      const p = level.palette;

      // Near-monochrome smoky ash-forest sky filtering through canopy mist
      const sky = ctx.createLinearGradient(0, 0, 0, this.H);
      sky.addColorStop(0, p.skyTop);
      sky.addColorStop(0.42, p.skyMid);
      sky.addColorStop(0.82, p.skyLow);
      sky.addColorStop(1, '#090b0a');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, this.W, this.H);

      // Lightning sky flash (monochrome silver-white)
      if (lightningAlpha > 0.01) {
        ctx.fillStyle = `rgba(220, 228, 224, ${lightningAlpha * 0.44})`;
        ctx.fillRect(0, 0, this.W, this.H);
      }

      // Soft hazy canopy daylight/moonlight gap (diffused pale silver-grey cloud glow, like reference top-center!)
      const gapX = this.W * 0.62 - (cameraX * 0.005) % 180;
      const gapY = 74;
      const gapGlow = ctx.createRadialGradient(gapX, gapY, 18, gapX, gapY, 340);
      gapGlow.addColorStop(0, 'rgba(218, 226, 220, 0.30)');
      gapGlow.addColorStop(0.45, 'rgba(150, 162, 154, 0.12)');
      gapGlow.addColorStop(1, 'rgba(25, 30, 27, 0)');
      ctx.fillStyle = gapGlow;
      ctx.beginPath();
      ctx.arc(gapX, gapY, 340, 0, Math.PI * 2);
      ctx.fill();

      // Diffused diagonal mist shafts filtering softly between curved trunks
      ctx.save();
      const shaftOffset = (cameraX * 0.07) % 440;
      for (let i = -1; i < 4; i++) {
        const sx = i * 440 - shaftOffset + 210;
        const grad = ctx.createLinearGradient(sx, 0, sx - 130, this.groundY);
        grad.addColorStop(0, 'rgba(205, 214, 208, 0.075)');
        grad.addColorStop(0.65, 'rgba(165, 176, 168, 0.03)');
        grad.addColorStop(1, 'rgba(140, 150, 144, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx + 92, 0);
        ctx.lineTo(sx - 95, this.groundY);
        ctx.lineTo(sx - 215, this.groundY);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Layer 1: Distant misty crooked woodland
      this._drawTiled(ctx, this.layers.far, cameraX * 0.14);

      // Dense monochrome cloud-forest mist band between far & mid layers
      const midFog = ctx.createLinearGradient(0, this.groundY - 290, 0, this.H);
      midFog.addColorStop(0, 'rgba(42, 48, 44, 0)');
      midFog.addColorStop(0.55, `rgba(68, 76, 70, ${0.28 * level.fogDensity})`);
      midFog.addColorStop(1, `rgba(24, 28, 25, ${0.42 * level.fogDensity})`);
      ctx.fillStyle = midFog;
      ctx.fillRect(0, this.groundY - 290, this.W, this.H - (this.groundY - 290));

      // Layer 2: Mid-far laurel forest
      this._drawTiled(ctx, this.layers.mid, cameraX * 0.30);

      // Subtle floating forest dust / pollen motes
      for (let i = 0; i < this.bgSpores.length; i++) {
        const s = this.bgSpores[i];
        const a = 0.06 + 0.08 * Math.sin(s.phase);
        ctx.fillStyle = `rgba(195, 204, 196, ${a})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y + Math.sin(s.phase * 0.8) * 6, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Layer 3: Near ancient gnarled mossy trunks & leafy canopy
      this._drawTiled(ctx, this.layers.near, cameraX * 0.58);

      // Drifting low grey-sage woodland fog banks
      for (let i = 0; i < this.fogPuffs.length; i++) {
        const f = this.fogPuffs[i];
        const fg = ctx.createRadialGradient(f.x, f.y, 12, f.x, f.y, f.rx);
        fg.addColorStop(0, `rgba(138, 148, 140, ${f.alpha * level.fogDensity})`);
        fg.addColorStop(1, 'rgba(26, 30, 27, 0)');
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
        if (p.x > cur) segments.push({ start: cur, end: p.x });
        cur = Math.max(cur, p.x + p.w);
      }
      segments.push({ start: cur, end: level.length + 1400 });

      // 2. Deep misty ravine chasms (smoky near-monochrome ash-mist opening starkly between earthy black cliffs!)
      for (let i = 0; i < level.pits.length; i++) {
        const p = level.pits[i];
        if (p.x + p.w < viewLeft || p.x > viewRight) continue;
        const sx = p.x - cameraX;

        const chasmFog = ctx.createLinearGradient(0, this.groundY - 6, 0, this.H);
        chasmFog.addColorStop(0, 'rgba(92, 102, 95, 0.36)');
        chasmFog.addColorStop(0.28, 'rgba(62, 70, 65, 0.56)');
        chasmFog.addColorStop(0.72, 'rgba(22, 26, 24, 0.86)');
        chasmFog.addColorStop(1, 'rgba(6, 8, 7, 0.97)');
        ctx.fillStyle = chasmFog;
        ctx.fillRect(sx, this.groundY - 4, p.w, this.H - this.groundY + 8);

        const innerGlow = ctx.createLinearGradient(sx, 0, sx + p.w, 0);
        innerGlow.addColorStop(0, 'rgba(3, 5, 4, 0.68)');
        innerGlow.addColorStop(0.2, 'rgba(130, 142, 134, 0.14)');
        innerGlow.addColorStop(0.5, 'rgba(154, 166, 158, 0.22)');
        innerGlow.addColorStop(0.8, 'rgba(130, 142, 134, 0.14)');
        innerGlow.addColorStop(1, 'rgba(3, 5, 4, 0.68)');
        ctx.fillStyle = innerGlow;
        ctx.fillRect(sx, this.groundY, p.w, this.H - this.groundY);

        for (let w = 0; w < 4; w++) {
          const frac = (time * 0.42 + w * 0.25 + i * 0.19) % 1;
          const wx = sx + p.w * (0.16 + w * 0.22) + Math.sin(time * 2.2 + w * 1.4) * 12;
          const wy = this.H - 12 - frac * (this.H - this.groundY + 55);
          const alpha = Math.sin(frac * Math.PI) * 0.24;
          const mg = ctx.createRadialGradient(wx, wy, 4, wx, wy, 42);
          mg.addColorStop(0, `rgba(190, 200, 192, ${alpha})`);
          mg.addColorStop(1, 'rgba(150, 160, 152, 0)');
          ctx.fillStyle = mg;
          ctx.beginPath();
          ctx.arc(wx, wy, 42, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 3. Earthy textured forest trail segments (organic mossy soil, fallen leaf specks, curved fern tufts & roots)
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        if (seg.end < viewLeft || seg.start > viewRight) continue;
        const x1 = Math.max(seg.start, viewLeft) - cameraX;
        const x2 = Math.min(seg.end, viewRight) - cameraX;
        const hasLeftCliff = seg.start > -300 && seg.start >= viewLeft - 20;
        const hasRightCliff = seg.end < level.length + 1000 && seg.end <= viewRight + 20;

        // Rich dark earthy soil mass
        const earthG = ctx.createLinearGradient(0, this.groundY, 0, this.H);
        earthG.addColorStop(0, '#0a0b09');
        earthG.addColorStop(0.22, '#050605');
        earthG.addColorStop(1, '#020302');
        ctx.fillStyle = earthG;
        ctx.beginPath();
        if (hasLeftCliff) {
          ctx.moveTo(x1 - 11, this.H + 4);
          ctx.lineTo(x1 - 7, this.groundY + 90);
          ctx.lineTo(x1 - 2, this.groundY + 40);
          ctx.lineTo(x1, this.groundY);
        } else {
          ctx.moveTo(x1, this.H + 4);
          ctx.lineTo(x1, this.groundY);
        }
        const step = 28;
        for (let x = x1; x <= x2; x += step) {
          const wx = x + cameraX;
          const bump = Math.sin(wx * 0.028) * 2.6 + Math.cos(wx * 0.075) * 1.4;
          ctx.lineTo(x, this.groundY + bump);
        }
        ctx.lineTo(x2, this.groundY);
        if (hasRightCliff) {
          ctx.lineTo(x2 + 2, this.groundY + 42);
          ctx.lineTo(x2 + 8, this.groundY + 94);
          ctx.lineTo(x2 + 12, this.H + 4);
        } else {
          ctx.lineTo(x2, this.H + 4);
        }
        ctx.closePath();
        ctx.fill();

        // Subtle damp moss & earthy trail contour highlight (soft silver-sage, turning sharply down cliff walls!)
        ctx.strokeStyle = 'rgba(155, 168, 158, 0.30)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        if (hasLeftCliff) {
          ctx.moveTo(x1 - 7, this.H);
          ctx.lineTo(x1 - 2, this.groundY + 40);
          ctx.lineTo(x1, this.groundY + 1);
        } else {
          ctx.moveTo(x1, this.groundY + 1);
        }
        for (let x = x1; x <= x2; x += step) {
          const wx = x + cameraX;
          const bump = Math.sin(wx * 0.028) * 2.6 + Math.cos(wx * 0.075) * 1.4;
          ctx.lineTo(x, this.groundY + bump + 1);
        }
        ctx.lineTo(x2, this.groundY + 1);
        if (hasRightCliff) {
          ctx.lineTo(x2 + 2, this.groundY + 42);
          ctx.lineTo(x2 + 8, this.H);
        }
        ctx.stroke();

        // Earthy scattered fallen-leaf litter flecks & tiny damp moss patches along trail surface (reference detail!)
        const firstFleck = Math.ceil(Math.max(seg.start, viewLeft) / 22) * 22;
        for (let lx = firstFleck; lx < Math.min(seg.end - 8, viewRight); lx += 22) {
          const sx = lx - cameraX;
          const h1 = Math.abs(Math.sin(lx * 0.37));
          const h2 = Math.abs(Math.cos(lx * 0.71));
          const ly = this.groundY + 4 + h1 * 18;
          // Muted earthy umber leaf speck or damp dark moss tuft
          ctx.fillStyle = h2 > 0.45 ? 'rgba(54, 40, 26, 0.48)' : 'rgba(26, 44, 30, 0.46)';
          ctx.beginPath();
          ctx.ellipse(sx, ly, 2.5 + h1 * 3.5, 1.1 + h2 * 0.9, (h1 - 0.5) * 0.6, 0, Math.PI * 2);
          ctx.fill();
        }

        // Warm lantern reflection strictly clipped to THIS solid trail segment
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
            refl.addColorStop(0, `rgba(247, 198, 104, ${0.24 * playerLightScreenPos.lightPct})`);
            refl.addColorStop(1, 'rgba(247, 198, 104, 0)');
            ctx.fillStyle = refl;
            ctx.fillRect(rLeft, this.groundY, rRight - rLeft, 20);
          }
        }

        // Exposed gnarled roots & weathered mossy timber post at cliff ledges
        const drawCliffDetails = (edgeWorldX, dir) => {
          if (edgeWorldX < viewLeft || edgeWorldX > viewRight) return;
          const ex = edgeWorldX - cameraX;

          ctx.strokeStyle = '#070807';
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.moveTo(ex - dir * 10, this.groundY + 3);
          ctx.lineTo(ex - dir * 5, this.groundY - 21);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(155, 168, 158, 0.25)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(ex - dir * 10 + dir * 2, this.groundY + 1);
          ctx.lineTo(ex - dir * 5 + dir * 2, this.groundY - 21);
          ctx.stroke();

          ctx.strokeStyle = '#050605';
          ctx.lineWidth = 3;
          for (let r = 0; r < 4; r++) {
            const ry = this.groundY + 8 + r * 14;
            const rLen = 14 + ((edgeWorldX * 7 + r * 13) % 20);
            ctx.beginPath();
            ctx.moveTo(ex, ry);
            ctx.quadraticCurveTo(ex + dir * rLen * 0.65, ry + 7, ex + dir * rLen, ry + 20);
            ctx.stroke();
          }
        };
        if (hasLeftCliff) drawCliffDetails(seg.start, -1);
        if (hasRightCliff) drawCliffDetails(seg.end, 1);

        // Organic miniature woodland ferns & mossy ground tufts along the trail (replaces stiff grass spikes!)
        const firstTuft = Math.ceil(Math.max(seg.start, viewLeft) / 68) * 68;
        for (let gx = firstTuft; gx < Math.min(seg.end - 12, viewRight); gx += 68) {
          const sx = gx - cameraX;
          const sway = Math.sin(time * 2.1 + gx * 0.025) * 2.6;
          const h = 9 + Math.abs(Math.sin(gx * 0.17)) * 10;
          // Curved arched fern shoots in deep muted moss-obsidian
          ctx.strokeStyle = '#111d14';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(sx, this.groundY + 3);
          ctx.quadraticCurveTo(sx - 6 + sway, this.groundY - h * 0.75, sx - 12 + sway, this.groundY - h * 0.45);
          ctx.moveTo(sx + 3, this.groundY + 3);
          ctx.quadraticCurveTo(sx + 8 + sway, this.groundY - h * 0.85, sx + 15 + sway, this.groundY - h * 0.55);
          ctx.stroke();
          // Tiny leaf buds along arched shoots
          ctx.fillStyle = '#16261a';
          ctx.beginPath();
          ctx.ellipse(sx - 6 + sway * 0.6, this.groundY - h * 0.58, 3.2, 1.5, -0.4, 0, Math.PI * 2);
          ctx.ellipse(sx + 8 + sway * 0.6, this.groundY - h * 0.68, 3.4, 1.5, 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 4. Roadside dim shrine lanterns
      for (let i = 0; i < level.shrines.length; i++) {
        const sh = level.shrines[i];
        if (sh.x < viewLeft || sh.x > viewRight) continue;
        this._drawShrineLantern(ctx, sh.x - cameraX, this.groundY, time);
      }

      // 5. Finish Watchtower Beacon
      if (level.length > viewLeft - 220 && level.length < viewRight + 220) {
        this._drawFinishBeacon(ctx, level.length - cameraX, this.groundY, time);
      }

      // 6. Elevated Platforms / Mossy Timber Bridges / Crumbling Planks
      for (let i = 0; i < runtimePlatforms.length; i++) {
        const pl = runtimePlatforms[i];
        if (pl.fallen || pl.x + pl.w < viewLeft || pl.x > viewRight) continue;
        const sx = pl.x - cameraX + (pl.shake > 0 ? (Math.random() - 0.5) * 4 : 0);
        const sy = pl.y + pl.dropY;

        if (!pl.crumbling) {
          const legOverPit = (wx) => level.pits.some((pt) => wx > pt.x && wx < pt.x + pt.w);
          const leftBottom = legOverPit(pl.x + 12) ? this.H + 10 : this.groundY + 6;
          const rightBottom = legOverPit(pl.x + pl.w - 12) ? this.H + 10 : this.groundY + 6;
          ctx.strokeStyle = '#060706';
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.moveTo(sx + 18, sy + pl.h);
          ctx.lineTo(sx + 6, leftBottom);
          ctx.moveTo(sx + pl.w - 18, sy + pl.h);
          ctx.lineTo(sx + pl.w - 6, rightBottom);
          ctx.stroke();

          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(sx + 18, sy + pl.h + 12);
          ctx.lineTo(sx + 56, sy + pl.h + 44);
          ctx.moveTo(sx + pl.w - 18, sy + pl.h + 12);
          ctx.lineTo(sx + pl.w - 56, sy + pl.h + 44);
          ctx.stroke();
        }

        ctx.fillStyle = '#060706';
        ctx.beginPath();
        ctx.roundRect(sx, sy, pl.w, pl.h, 3);
        ctx.fill();

        // Subtle mossy weathered plank edge
        ctx.strokeStyle = pl.crumbling
          ? 'rgba(195, 162, 110, 0.34)'
          : 'rgba(148, 165, 152, 0.28)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(sx + 2, sy + 1);
        ctx.lineTo(sx + pl.w - 2, sy + 1);
        ctx.stroke();

        if (pl.crumbling) {
          ctx.strokeStyle = '#181c19';
          ctx.lineWidth = 1.5;
          for (let px = sx + 28; px < sx + pl.w - 16; px += 34) {
            ctx.beginPath();
            ctx.moveTo(px, sy);
            ctx.lineTo(px + 3, sy + pl.h);
            ctx.stroke();
          }
        }
      }

      // 7. Obstacles (mossy fallen logs, weathered iron fences, breakable thorny briars)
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
      // Mossy gnarled fallen ancient log
      ctx.fillStyle = '#050605';
      ctx.beginPath();
      ctx.ellipse(x + w * 0.5, y + h * 0.58, w * 0.54, h * 0.46, -0.08, 0, Math.PI * 2);
      ctx.fill();

      // Snapped curved branch stubs
      ctx.strokeStyle = '#050605';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + w * 0.3, y + h * 0.3);
      ctx.quadraticCurveTo(x + w * 0.18, y + 4, x + w * 0.1, y - 9);
      ctx.moveTo(x + w * 0.72, y + h * 0.35);
      ctx.quadraticCurveTo(x + w * 0.85, y + 10, x + w * 0.94, y + 3);
      ctx.stroke();

      // Damp muted forest-moss patch crowning the top of the log!
      ctx.strokeStyle = 'rgba(48, 76, 52, 0.55)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(x + w * 0.5, y + h * 0.56, w * 0.46, Math.PI * 1.18, Math.PI * 1.82);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(155, 168, 158, 0.22)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(x + w * 0.5, y + h * 0.56, w * 0.48, Math.PI * 1.18, Math.PI * 1.82);
      ctx.stroke();
    }

    _drawFenceObstacle(ctx, x, y, w, h) {
      ctx.fillStyle = '#050605';
      ctx.strokeStyle = '#050605';

      const bars = 4;
      for (let i = 0; i < bars; i++) {
        const bx = x + 4 + (i / (bars - 1)) * (w - 8);
        ctx.fillRect(bx - 2.5, y + 10, 5, h - 10);
        ctx.beginPath();
        ctx.moveTo(bx, y - 3);
        ctx.lineTo(bx + 5.2, y + 12);
        ctx.lineTo(bx - 5.2, y + 12);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillRect(x, y + 20, w, 5);
      ctx.fillRect(x, y + h - 16, w, 5);

      ctx.strokeStyle = 'rgba(165, 175, 168, 0.26)';
      ctx.lineWidth = 1.1;
      for (let i = 0; i < bars; i++) {
        const bx = x + 4 + (i / (bars - 1)) * (w - 8);
        ctx.beginPath();
        ctx.moveTo(bx, y - 2);
        ctx.lineTo(bx + 3.2, y + 10);
        ctx.stroke();
      }
    }

    _drawBriarObstacle(ctx, x, y, w, h, time) {
      ctx.strokeStyle = '#050605';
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

      // Faint brittle amber-dry thorn highlights hinting Flash-Dash shatterability
      ctx.strokeStyle = 'rgba(225, 168, 86, 0.34)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(x + 8, y + h * 0.72);
      ctx.quadraticCurveTo(x + w * 0.5, y + 10, x + w - 6, y + h * 0.45);
      ctx.stroke();
    }

    _drawShrineLantern(ctx, sx, groundY, time) {
      const sway = Math.sin(time * 2.2 + sx * 0.01) * 3;
      ctx.strokeStyle = '#050605';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(sx, groundY + 4);
      ctx.lineTo(sx, groundY - 128);
      ctx.quadraticCurveTo(sx, groundY - 148, sx + 22, groundY - 144);
      ctx.stroke();

      const lx = sx + 22 + sway;
      const ly = groundY - 124;
      ctx.fillStyle = '#050605';
      ctx.fillRect(lx - 6, ly - 10, 12, 18);

      const flicker = 0.84 + Math.sin(time * 11 + sx) * 0.12;
      ctx.fillStyle = `rgba(255, 214, 128, ${flicker})`;
      ctx.fillRect(lx - 3.5, ly - 6, 7, 11);
    }

    _drawFinishBeacon(ctx, sx, groundY, time) {
      ctx.fillStyle = '#040504';
      ctx.strokeStyle = '#040504';

      ctx.beginPath();
      ctx.moveTo(sx - 34, groundY + 6);
      ctx.lineTo(sx - 18, groundY - 240);
      ctx.lineTo(sx + 18, groundY - 240);
      ctx.lineTo(sx + 34, groundY + 6);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(sx - 36, groundY - 240);
      ctx.lineTo(sx + 36, groundY - 240);
      ctx.lineTo(sx + 28, groundY - 252);
      ctx.lineTo(sx - 28, groundY - 252);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(sx - 30, groundY - 294);
      ctx.lineTo(sx, groundY - 345);
      ctx.lineTo(sx + 30, groundY - 294);
      ctx.closePath();
      ctx.fill();

      const pulse = 0.9 + Math.sin(time * 5.2) * 0.1;
      ctx.fillStyle = `rgba(255, 224, 145, ${pulse})`;
      ctx.fillRect(sx - 16, groundY - 294, 32, 42);

      ctx.fillStyle = '#040504';
      ctx.fillRect(sx - 2, groundY - 294, 4, 42);
      ctx.fillRect(sx - 16, groundY - 275, 32, 3);
    }

    drawRainAndRipples(ctx, cameraX, level) {
      const rainStrength = level ? level.rain : 0.25;
      const activeCount = Math.floor(this.rainDrops.length * Math.min(1, rainStrength + 0.08));

      ctx.strokeStyle = 'rgba(188, 198, 190, 0.25)';
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      for (let i = 0; i < activeCount; i++) {
        const d = this.rainDrops[i];
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - d.len * 0.24, d.y + d.len);
      }
      ctx.stroke();

      for (let i = 0; i < this.ripples.length; i++) {
        const r = this.ripples[i];
        const sx = r.worldX - cameraX;
        if (sx < -20 || sx > this.W + 20) continue;
        const t = r.life / r.maxLife;
        const rad = r.maxR * t;
        const alpha = (1 - t) * 0.4;
        ctx.strokeStyle = `rgba(195, 205, 198, ${alpha})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.ellipse(sx, r.y, rad, rad * 0.28, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    drawForegroundFraming(ctx, cameraX) {
      this._drawTiled(ctx, this.layers.fore, cameraX * 1.25);
    }

    drawFilmGrain(ctx) {
      const ox = -Math.floor(Math.random() * 64);
      const oy = -Math.floor(Math.random() * 64);
      ctx.save();
      ctx.globalAlpha = 0.28;
      const pat = ctx.createPattern(this.grainCanvas, 'repeat');
      ctx.fillStyle = pat;
      ctx.translate(ox, oy);
      ctx.fillRect(-ox, -oy, this.W + 64, this.H + 64);
      ctx.restore();
    }
  }

  global.ForestRenderer = ForestRenderer;
})(window);
