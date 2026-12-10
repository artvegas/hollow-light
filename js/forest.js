// Hollow Light — Dense Animated Ancient Cloud-Forest & Muddy Woodland Floor Renderer
(function (global) {
  'use strict';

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

      // Preload seamless hand-painted near-monochrome dark cloud-forest backdrops
      this.bgImages = {
        deep: this._loadBgImage('assets/bg_forest_deep.jpg'),
        storm: this._loadBgImage('assets/bg_forest_storm.jpg')
      };

      this.grainCanvas = this._createGrainCanvas();
      this.rainDrops = [];
      this.ripples = [];
      this.fogPuffs = [];
      this.fallingLeaves = [];
      this.swayBoughs = [];
      this.puddles = [];

      this._initWeatherAndDynamics();
    }

    _loadBgImage(src) {
      const img = new Image();
      img.ready = false;
      img.onload = () => { img.ready = true; };
      img.src = src;
      return img;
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

    _initWeatherAndDynamics() {
      // Slanted rain streaks
      for (let i = 0; i < 160; i++) {
        this.rainDrops.push({
          x: Math.random() * this.W,
          y: Math.random() * this.H,
          len: 13 + Math.random() * 19,
          speed: 780 + Math.random() * 440
        });
      }

      // Drifting low woodland mist banks
      for (let i = 0; i < 22; i++) {
        this.fogPuffs.push({
          x: Math.random() * (this.W + 600) - 300,
          y: this.groundY - 40 - Math.random() * 210,
          rx: 190 + Math.random() * 260,
          ry: 38 + Math.random() * 62,
          speed: 12 + Math.random() * 22,
          alpha: 0.04 + Math.random() * 0.055
        });
      }

      // 60 live fluttering / tumbling forest leaves drifting through the misty trees!
      for (let i = 0; i < 60; i++) {
        this.fallingLeaves.push({
          x: Math.random() * this.W,
          y: Math.random() * this.groundY,
          vx: -28 - Math.random() * 58,
          vy: 18 + Math.random() * 34,
          size: 2.2 + Math.random() * 3.2,
          rot: Math.random() * Math.PI * 2,
          rotSpd: (Math.random() - 0.5) * 4.5,
          phase: Math.random() * Math.PI * 2,
          depth: Math.random() < 0.45 ? 0.35 : 0.72,
          color: Math.random() < 0.65 ? '#1b2c1d' : '#2e2216'
        });
      }

      // Live wind-swaying overhanging leafy canopy boughs & hanging moss tendrils!
      const rng = makeRng(808);
      for (let i = 0; i < 20; i++) {
        const isNear = i % 2 === 0;
        const leaves = [];
        const numClusters = 5 + Math.floor(rng() * 5);
        for (let k = 0; k < numClusters; k++) {
          leaves.push({
            t: 0.25 + (k / numClusters) * 0.72,
            offY: (rng() - 0.5) * 20,
            r: 5 + rng() * 9,
            ang: rng() * Math.PI,
            moss: rng() < 0.38
          });
        }
        this.swayBoughs.push({
          baseX: (i / 20) * this.stripW + rng() * 65,
          baseY: -6 + rng() * 140,
          len: (isNear ? 130 : 95) + rng() * 110,
          dir: rng() > 0.48 ? 1 : -1,
          droop: 26 + rng() * 58,
          width: isNear ? 4.5 + rng() * 4 : 2.6 + rng() * 2.5,
          parallax: isNear ? 0.62 : 0.36,
          phase: rng() * Math.PI * 2,
          freq: 1.3 + rng() * 1.1,
          amp: 9 + rng() * 14,
          mossVines: isNear ? 2 + Math.floor(rng() * 3) : 1,
          leaves,
          isNear
        });
      }
    }

    buildForLevel(level) {
      this.layers.fore = this._buildForegroundFramingStrip(449 + level.id * 89);

      // Deterministic rain-slicked mud puddles scattered along solid ground
      const rng = makeRng(909 + level.id * 17);
      this.puddles = [];
      for (let x = 220; x < level.length + 400; x += 140 + rng() * 190) {
        const w = 48 + rng() * 88;
        const hitsPit = level.pits.some((pt) => x + w > pt.x - 24 && x < pt.x + pt.w + 24);
        if (!hitsPit) {
          this.puddles.push({ x, w, yOff: 2 + rng() * 5 });
        }
      }
    }

    spawnBootSplash(worldX, y, heavy = false) {
      this.ripples.push({
        worldX,
        y: y + 1,
        life: 0,
        maxLife: heavy ? 0.42 : 0.30,
        maxR: heavy ? 22 : 13,
        isBoot: true
      });
    }

    // Fine organic speckled leaf lace (tiny 2-6px foliage strokes, NEVER big round blobs or triangles!)
    _drawFineLeafSpray(ctx, cx, cy, spread, color, mossColor, rng, count = 22) {
      for (let i = 0; i < count; i++) {
        const ang = rng() * Math.PI * 2;
        const dist = Math.pow(rng(), 0.7) * spread;
        const lx = cx + Math.cos(ang) * dist;
        const ly = cy + Math.sin(ang) * dist * 0.65;
        const rx = 2.2 + rng() * 4.8;
        const ry = 1.2 + rng() * 2.4;
        ctx.fillStyle = mossColor && rng() < 0.32 ? mossColor : color;
        ctx.beginPath();
        ctx.ellipse(lx, ly, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Detailed curved woodland fern frond
    _drawFernFrond(ctx, x, y, len, angle, color, highlightColor, curveAmt = 0.25) {
      const segs = 10;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.4;

      let prevX = x;
      let prevY = y;
      for (let i = 1; i <= segs; i++) {
        const t = i / segs;
        const a = angle + curveAmt * t;
        const nx = prevX + Math.cos(a) * (len / segs);
        const ny = prevY + Math.sin(a) * (len / segs);

        ctx.beginPath();
        ctx.moveTo(prevX, prevY);
        ctx.lineTo(nx, ny);
        ctx.stroke();

        const leafSize = Math.sin(t * Math.PI) * (len * 0.22) + 1.8;
        for (const side of [-1, 1]) {
          const la = a + side * 1.05;
          const lx = nx + Math.cos(la) * leafSize;
          const ly = ny + Math.sin(la) * leafSize;
          ctx.fillStyle = highlightColor && t > 0.3 && t < 0.85 && side === -1 ? highlightColor : color;
          ctx.beginPath();
          ctx.ellipse((nx + lx) * 0.5, (ny + ly) * 0.5, leafSize * 0.52, 1.5 + (1 - t) * 1.4, la, 0, Math.PI * 2);
          ctx.fill();
        }
        prevX = nx;
        prevY = ny;
      }
      ctx.restore();
    }

    // Slender, sinuous, leaning cloud-forest laurel tree (faithful to the dense reference photo!)
    _drawSlenderLaurelTree(ctx, x, baseY, trunkW, height, color, mossColor, rng, opts = {}) {
      const { canopy = true, moss = false, branchDepth = 3, leanBias = 0 } = opts;

      const steps = 8;
      const spine = [];
      const lean = leanBias + (rng() - 0.5) * 0.46;
      const wavePhase = rng() * Math.PI * 2;
      const bendAmp = 14 + rng() * 34;

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const cy = baseY - t * height;
        // Graceful organic S-curve + natural lean (never ruler-straight!)
        const curve = Math.sin(t * Math.PI * 1.5 + wavePhase) * bendAmp * t;
        const cx = x + lean * height * Math.pow(t, 1.15) * 0.42 + curve;
        const rootFlare = t < 0.14 ? 1 + (0.14 - t) * 2.6 : 1;
        const knot = 0.88 + Math.sin(t * 17 + wavePhase) * 0.12;
        const w = Math.max(1.5, trunkW * (1 - t * 0.68) * rootFlare * knot);
        spine.push({ x: cx, y: cy, w });
      }

      // Draw slender organic curved trunk
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(spine[0].x - spine[0].w * 0.6, spine[0].y + 8);
      for (let i = 1; i <= steps; i++) {
        const p = spine[i];
        const prev = spine[i - 1];
        ctx.quadraticCurveTo(
          (prev.x + p.x) * 0.5 - (prev.w + p.w) * 0.25,
          (prev.y + p.y) * 0.5,
          p.x - p.w * 0.5,
          p.y
        );
      }
      for (let i = steps; i >= 0; i--) {
        ctx.lineTo(spine[i].x + spine[i].w * 0.5, spine[i].y);
      }
      ctx.closePath();
      ctx.fill();

      // Subtle damp moss coating along bark edge
      if (moss && mossColor && trunkW >= 6) {
        ctx.strokeStyle = mossColor;
        ctx.lineWidth = Math.max(1.5, trunkW * 0.22);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(spine[1].x + spine[1].w * 0.32, spine[1].y);
        for (let i = 2; i <= steps - 1; i++) {
          ctx.lineTo(spine[i].x + spine[i].w * 0.32, spine[i].y);
        }
        ctx.stroke();
      }

      // Interlacing thin crooked limbs & delicate speckled canopy foliage
      const drawTwig = (bx, by, angle, len, width, depth) => {
        if (depth <= 0 || len < 10) return;
        const bend = (rng() - 0.5) * 0.7;
        const mx = bx + Math.cos(angle + bend * 0.4) * len * 0.52;
        const my = by + Math.sin(angle + bend * 0.4) * len * 0.52;
        const ex = bx + Math.cos(angle + bend) * len;
        const ey = by + Math.sin(angle + bend) * len;

        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(mx, my, ex, ey);
        ctx.stroke();

        if (moss && mossColor && width > 2.8 && rng() > 0.4) {
          ctx.strokeStyle = mossColor;
          ctx.lineWidth = width * 0.35;
          ctx.beginPath();
          ctx.moveTo(bx, by - width * 0.25);
          ctx.quadraticCurveTo(mx, my - width * 0.25, ex, ey - width * 0.2);
          ctx.stroke();
        }

        if (canopy && depth <= 2) {
          this._drawFineLeafSpray(ctx, ex, ey, 12 + width * 4.5, color, moss ? mossColor : null, rng, depth === 1 ? 18 : 10);
        }

        const forks = rng() > 0.25 ? 2 : 1;
        for (let f = 0; f < forks; f++) {
          const dir = (f === 0 ? -1 : 1) * (0.28 + rng() * 0.52);
          drawTwig(ex, ey, angle + bend + dir, len * (0.62 + rng() * 0.18), Math.max(1.0, width * 0.62), depth - 1);
        }
      };

      const numBranches = 3 + Math.floor(rng() * 3);
      for (let i = 0; i < numBranches; i++) {
        const idx = 2 + Math.floor((i / numBranches) * (steps - 2));
        const anchor = spine[Math.min(steps, idx)];
        const side = i % 2 === 0 ? -1 : 1;
        const baseAng = -Math.PI / 2 + side * (0.35 + rng() * 0.65);
        drawTwig(anchor.x, anchor.y, baseAng, 36 + rng() * 68, Math.max(1.3, anchor.w * 0.44), branchDepth);
      }
    }

    // Layer 1: DENSE misty cathedral of 115 slender distant trunks fading into cloud haze
    _buildFarDenseWoodlandStrip(color, seed) {
      const c = document.createElement('canvas');
      c.width = this.stripW;
      c.height = this.H;
      const ctx = c.getContext('2d');
      const rng = makeRng(seed);

      // Soft hazy undergrowth silhouette base
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, this.H);
      for (let x = 0; x <= this.stripW; x += 28) {
        const wave = Math.sin((x / this.stripW) * Math.PI * 6) * 18 + Math.cos((x / this.stripW) * Math.PI * 14) * 9;
        ctx.lineTo(x, this.groundY - 58 + wave);
      }
      ctx.lineTo(this.stripW, this.H);
      ctx.closePath();
      ctx.fill();

      // 115 tightly packed ultra-slender crooked trunks (cathedral depth like reference!)
      const count = 115;
      for (let i = 0; i < count; i++) {
        const x = (i / count) * this.stripW + (rng() - 0.5) * 18;
        const tw = 2.6 + rng() * 4.2;
        const h = 480 + rng() * 240;
        const draw = (tx) => this._drawSlenderLaurelTree(ctx, tx, this.H + 10, tw, h, color, null, rng, {
          canopy: true,
          moss: false,
          branchDepth: 2
        });
        draw(x);
        if (x < 140) draw(x + this.stripW);
        if (x > this.stripW - 140) draw(x - this.stripW);
      }
      return c;
    }

    // Layer 2: 82 densely interlacing slender crooked laurel trunks + speckled foliage & misty undergrowth
    _buildMidLaurelCathedralStrip(color, mossColor, seed) {
      const c = document.createElement('canvas');
      c.width = this.stripW;
      c.height = this.H;
      const ctx = c.getContext('2d');
      const rng = makeRng(seed);

      const count = 82;
      for (let i = 0; i < count; i++) {
        const x = (i / count) * this.stripW + (rng() - 0.5) * 26;
        const tw = 4.8 + rng() * 6.5;
        const h = 520 + rng() * 230;
        const leanBias = Math.sin((x / this.stripW) * Math.PI * 6) * 0.22; // natural arching groves!
        const draw = (tx) => this._drawSlenderLaurelTree(ctx, tx, this.H + 18, tw, h, color, mossColor, rng, {
          canopy: true,
          moss: true,
          branchDepth: 3,
          leanBias
        });
        draw(x);
        if (x < 180) draw(x + this.stripW);
        if (x > this.stripW - 180) draw(x - this.stripW);
      }

      // Lush mid-ground woodland fern bushes & mossy undergrowth carpeting the base
      for (let i = 0; i < 65; i++) {
        const bx = rng() * this.stripW;
        const by = this.groundY - 4 + rng() * 14;
        this._drawFineLeafSpray(ctx, bx, by, 18 + rng() * 22, color, mossColor, rng, 18);
      }

      // Soft hazy atmospheric mist veil separating mid from near trees
      const fog = ctx.createLinearGradient(0, this.groundY - 310, 0, this.H);
      fog.addColorStop(0, 'rgba(42, 49, 44, 0)');
      fog.addColorStop(0.58, 'rgba(48, 56, 50, 0.34)');
      fog.addColorStop(1, 'rgba(18, 22, 19, 0.44)');
      ctx.fillStyle = fog;
      ctx.fillRect(0, this.groundY - 310, this.stripW, this.H - (this.groundY - 310));
      return c;
    }

    // Layer 3: 42 medium-slender crooked dark trunks (NOT huge sparse poles!) + fine dappled leafy lace canopy
    _buildNearSlenderCanopyStrip(color, mossColor, seed) {
      const c = document.createElement('canvas');
      c.width = this.stripW;
      c.height = this.H;
      const ctx = c.getContext('2d');
      const rng = makeRng(seed);

      const count = 42;
      for (let i = 0; i < count; i++) {
        const x = (i / count) * this.stripW + (rng() - 0.5) * 44;
        // Occasional gnarled hero tree (18-24px), mostly slender crowded woodland trunks (7-14px)!
        const isHero = i % 7 === 0;
        const tw = isHero ? 16 + rng() * 9 : 7 + rng() * 7;
        const h = 560 + rng() * 220;
        const leanBias = Math.cos((x / this.stripW) * Math.PI * 8) * 0.25;
        const draw = (tx) => this._drawSlenderLaurelTree(ctx, tx, this.H + 22, tw, h, color, mossColor, rng, {
          canopy: true,
          moss: true,
          branchDepth: 3,
          leanBias
        });
        draw(x);
        if (x < 220) draw(x + this.stripW);
        if (x > this.stripW - 220) draw(x - this.stripW);
      }

      // Fine dappled leaf-lace canopy along top of frame leaving tiny organic misty sky peeks!
      for (let x = 0; x < this.stripW; x += 28) {
        const cy = 6 + Math.sin((x / this.stripW) * Math.PI * 12) * 14 + rng() * 24;
        this._drawFineLeafSpray(ctx, x, cy, 24 + rng() * 22, color, mossColor, rng, 20);
      }

      return c;
    }

    // Layer 4: Foreground framing lush mossy ferns & occasional gnarled low edge silhouettes
    _buildForegroundFramingStrip(seed) {
      const c = document.createElement('canvas');
      c.width = this.stripW;
      c.height = this.H;
      const ctx = c.getContext('2d');
      const rng = makeRng(seed);

      // Just 2 dark leaning gnarled framing trunks across 1920px (never obscures gameplay!)
      for (let i = 0; i < 2; i++) {
        const x = (i / 2) * this.stripW + 310 + rng() * 220;
        const w = 28 + rng() * 18;
        const curve = (rng() - 0.5) * 85;
        ctx.fillStyle = 'rgba(3, 5, 4, 0.72)';
        ctx.beginPath();
        ctx.moveTo(x - w * 0.55, this.H);
        ctx.quadraticCurveTo(x - w * 0.4 + curve * 0.5, this.H * 0.5, x - w * 0.3 + curve, 0);
        ctx.lineTo(x + w * 0.3 + curve, 0);
        ctx.quadraticCurveTo(x + w * 0.4 + curve * 0.5, this.H * 0.5, x + w * 0.55, this.H);
        ctx.closePath();
        ctx.fill();
      }

      // Rich emerald-dark woodland ferns along bottom frame edge
      for (let i = 0; i < 42; i++) {
        const fx = rng() * this.stripW;
        const fronds = 2 + Math.floor(rng() * 3);
        for (let f = 0; f < fronds; f++) {
          const ang = -Math.PI * 0.5 + (rng() - 0.5) * 1.5;
          const len = 44 + rng() * 64;
          this._drawFernFrond(ctx, fx, this.H + 10, len, ang, '#060d08', '#152c1a', (rng() - 0.5) * 0.5);
        }
      }
      return c;
    }

    // Draw tiled layer with optional gentle wind-breeze shear in the upper canopy!
    _drawTiledWithBreeze(ctx, strip, scrollX, swayPx = 0) {
      if (!strip) return;
      const w = strip.width;
      const drawAt = (sx, srcY, srcH, dstY) => {
        const off = -((sx % w) + w) % w;
        ctx.drawImage(strip, 0, srcY, w, srcH, off, dstY, w, srcH);
        if (off + w < this.W) {
          ctx.drawImage(strip, 0, srcY, w, srcH, off + w, dstY, w, srcH);
        }
      };

      if (Math.abs(swayPx) < 0.05) {
        drawAt(scrollX, 0, this.H, 0);
        return;
      }
      // Subtle 3-band canopy breeze sway (roots stay anchored, upper canopy sways organically!)
      drawAt(scrollX - swayPx, 0, 210, 0);
      drawAt(scrollX - swayPx * 0.45, 210, 190, 210);
      drawAt(scrollX, 400, this.H - 400, 400);
    }

    // Live animated wind-swaying overhanging leafy boughs & hanging moss tendrils!
    _drawSwayingBoughs(ctx, cameraX, time, level, nearOnly) {
      const mossCol = level.palette.mossTint || '#1b2c1e';
      const darkCol = nearOnly ? level.palette.nearTree : level.palette.midTree;
      const windGust = Math.sin(time * 0.85) * 0.5 + 0.5; // slow wind swells

      for (let i = 0; i < this.swayBoughs.length; i++) {
        const b = this.swayBoughs[i];
        if (b.isNear !== nearOnly) continue;

        const scroll = cameraX * b.parallax;
        let sx = ((b.baseX - scroll) % this.stripW + this.stripW) % this.stripW;
        if (sx > this.W + 220) sx -= this.stripW;
        if (sx < -240 || sx > this.W + 240) continue;

        const sway =
          Math.sin(time * b.freq + b.phase) * b.amp * (0.65 + windGust * 0.65) +
          Math.sin(time * (b.freq * 2.3) + b.phase) * (b.amp * 0.25);

        const ex = sx + b.dir * b.len + sway * 0.75;
        const ey = b.baseY + b.droop + sway;
        const mx = (sx + ex) * 0.5;
        const my = (b.baseY + ey) * 0.5 - 10 + sway * 0.4;

        ctx.strokeStyle = darkCol;
        ctx.lineWidth = b.width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx, b.baseY);
        ctx.quadraticCurveTo(mx, my, ex, ey);
        ctx.stroke();

        // Swaying fine leaf sprays along the bough
        for (let k = 0; k < b.leaves.length; k++) {
          const lf = b.leaves[k];
          const inv = 1 - lf.t;
          const lx = inv * inv * sx + 2 * inv * lf.t * mx + lf.t * lf.t * ex;
          const ly = inv * inv * b.baseY + 2 * inv * lf.t * my + lf.t * lf.t * ey + lf.offY * 0.45;
          const rustle = Math.sin(time * 5.2 + b.phase + k * 1.4) * 0.22;

          ctx.fillStyle = lf.moss ? mossCol : darkCol;
          ctx.beginPath();
          ctx.ellipse(lx, ly, lf.r, lf.r * 0.42, lf.ang + rustle, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.ellipse(lx + 4, ly + 3, lf.r * 0.72, lf.r * 0.32, lf.ang - rustle + 0.6, 0, Math.PI * 2);
          ctx.fill();
        }

        // Pendulum-swaying hanging moss tendrils drooping from the bough
        ctx.strokeStyle = darkCol;
        ctx.lineWidth = 1.25;
        for (let m = 0; m < b.mossVines; m++) {
          const mt = 0.35 + m * 0.25;
          const inv = 1 - mt;
          const vx = inv * inv * sx + 2 * inv * mt * mx + mt * mt * ex;
          const vy = inv * inv * b.baseY + 2 * inv * mt * my + mt * mt * ey;
          const vSway = Math.sin(time * 2.4 + b.phase + m * 1.3) * (8 + windGust * 6);
          const vLen = 22 + m * 10;
          ctx.beginPath();
          ctx.moveTo(vx, vy);
          ctx.quadraticCurveTo(vx + vSway * 0.5, vy + vLen * 0.55, vx + vSway, vy + vLen);
          ctx.stroke();
        }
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
              maxR: 6 + Math.random() * 8,
              isBoot: false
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

      // Live fluttering & tumbling forest leaves carried by rain-wind!
      for (let i = 0; i < this.fallingLeaves.length; i++) {
        const lf = this.fallingLeaves[i];
        lf.phase += dt * 3.1;
        lf.rot += lf.rotSpd * dt;
        lf.x += (lf.vx - speed * lf.depth * 0.32 + Math.sin(lf.phase) * 26) * dt;
        lf.y += (lf.vy + Math.cos(lf.phase * 1.4) * 14) * dt;
        if (lf.y > this.groundY + 12 || lf.x < -20) {
          lf.x = this.W + 20 + Math.random() * 180;
          lf.y = -10 + Math.random() * (this.groundY * 0.72);
        }
      }
    }

    // Draw seamless painted forest image with silky 36-band upper-canopy wind breeze shear
    _drawPaintedForestWithBreeze(ctx, img, scrollX, swayPx) {
      const w = this.W;
      const h = this.H;
      const bands = 36;
      const bandH = Math.ceil(h / bands);
      for (let b = 0; b < bands; b++) {
        const y = b * bandH;
        const bh = Math.min(bandH, h - y);
        // Smooth quadratic falloff: canopy top sways organically in wind, roots stay locked at groundY!
        const heightFrac = Math.max(0, 1 - (y + bh * 0.5) / this.groundY);
        const shift = swayPx * heightFrac * heightFrac;
        const sx = scrollX - shift;
        const off = -((sx % w) + w) % w;
        ctx.drawImage(img, 0, y, w, bh, off, y, w, bh);
        if (off + w < w) {
          ctx.drawImage(img, 0, y, w, bh, off + w, y, w, bh);
        }
      }
    }

    drawBackdrop(ctx, cameraX, time, level, lightningAlpha) {
      const p = level.palette;

      // Fallback dark gradient while JPEG loads (first ~50ms)
      const sky = ctx.createLinearGradient(0, 0, 0, this.H);
      sky.addColorStop(0, p.skyTop);
      sky.addColorStop(0.5, p.skyMid);
      sky.addColorStop(1, '#070908');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, this.W, this.H);

      // 1. Primary Seamless Painted Ancient Dark Cloud-Forest (dense crooked mossy trees!)
      const bgImg = level.id >= 2 ? this.bgImages.storm : this.bgImages.deep;
      const windGust = Math.sin(time * 0.9) * 0.5 + 0.5;
      const canopySway = Math.sin(time * 1.25) * (4.5 + windGust * 3.5) + Math.sin(time * 2.9) * 1.6;

      if (bgImg && bgImg.ready) {
        // Subtle parallax depth pass: slightly deeper/slower atmospheric layer + main crisp layer
        this._drawPaintedForestWithBreeze(ctx, bgImg, cameraX * 0.26, canopySway);

        // Chapter mood darkening tint so later chapters sink deeper into nocturnal noir
        const darkTint = [0.10, 0.16, 0.14, 0.22, 0.30][level.id] || 0.14;
        ctx.fillStyle = `rgba(4, 6, 5, ${darkTint})`;
        ctx.fillRect(0, 0, this.W, this.H);
      }

      // Lightning sky flash (monochrome silver-white)
      if (lightningAlpha > 0.01) {
        ctx.fillStyle = `rgba(220, 228, 224, ${lightningAlpha * 0.42})`;
        ctx.fillRect(0, 0, this.W, this.H);
      }

      // 2. Diffused volumetric misty light shafts drifting slowly through the canopy gaps
      ctx.save();
      const shaftOffset = (cameraX * 0.09 + time * 8) % 440;
      for (let i = -1; i < 4; i++) {
        const sx = i * 440 - shaftOffset + 210;
        const grad = ctx.createLinearGradient(sx, 0, sx - 130, this.groundY);
        grad.addColorStop(0, 'rgba(218, 226, 220, 0.09)');
        grad.addColorStop(0.65, 'rgba(170, 180, 172, 0.035)');
        grad.addColorStop(1, 'rgba(140, 150, 144, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx + 92, 0);
        ctx.lineTo(sx - 92, this.groundY);
        ctx.lineTo(sx - 215, this.groundY);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // 3. Mid-depth live fluttering forest leaves & wind-swaying overhanging boughs
      this._drawSwayingBoughs(ctx, cameraX, time, level, false);
      for (let i = 0; i < this.fallingLeaves.length; i++) {
        const lf = this.fallingLeaves[i];
        if (lf.depth >= 0.5) continue;
        ctx.save();
        ctx.translate(lf.x, lf.y);
        ctx.rotate(lf.rot);
        ctx.fillStyle = lf.color;
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.ellipse(0, 0, lf.size, lf.size * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 4. Near live wind-swaying mossy canopy boughs, hanging vines & fluttering near leaves
      this._drawSwayingBoughs(ctx, cameraX, time, level, true);
      for (let i = 0; i < this.fallingLeaves.length; i++) {
        const lf = this.fallingLeaves[i];
        if (lf.depth < 0.5) continue;
        ctx.save();
        ctx.translate(lf.x, lf.y);
        ctx.rotate(lf.rot);
        ctx.fillStyle = lf.color;
        ctx.globalAlpha = 0.88;
        ctx.beginPath();
        ctx.ellipse(0, 0, lf.size * 1.15, lf.size * 0.48, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 5. Drifting low grey-sage woodland mist banks hovering above the muddy forest floor
      for (let i = 0; i < this.fogPuffs.length; i++) {
        const f = this.fogPuffs[i];
        const fg = ctx.createRadialGradient(f.x, f.y, 12, f.x, f.y, f.rx);
        fg.addColorStop(0, `rgba(142, 152, 144, ${f.alpha * level.fogDensity})`);
        fg.addColorStop(1, 'rgba(26, 30, 27, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.ellipse(f.x, f.y, f.rx, f.ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawTerrainAndWorld(ctx, cameraX, time, level, runtimePlatforms, runtimeObstacles, playerLightScreenPos, runnerWorldX = -9999) {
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

      // 2. Deep misty ravine chasms
      for (let i = 0; i < level.pits.length; i++) {
        const p = level.pits[i];
        if (p.x + p.w < viewLeft || p.x > viewRight) continue;
        const sx = p.x - cameraX;

        const chasmFog = ctx.createLinearGradient(0, this.groundY - 6, 0, this.H);
        chasmFog.addColorStop(0, 'rgba(92, 102, 95, 0.38)');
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

      // 3. Rich Earthy Muddy Forest Floor (humus layers, slick mud puddles, pebbles, roots, leaf litter & swaying ferns/grass!)
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        if (seg.end < viewLeft || seg.start > viewRight) continue;
        const x1 = Math.max(seg.start, viewLeft) - cameraX;
        const x2 = Math.min(seg.end, viewRight) - cameraX;
        const hasLeftCliff = seg.start > -300 && seg.start >= viewLeft - 20;
        const hasRightCliff = seg.end < level.length + 1000 && seg.end <= viewRight + 20;

        // A) Background mossy forest verge & wild grass tufts rising JUST behind the mud trail!
        const firstBgFern = Math.ceil(Math.max(seg.start + 16, viewLeft) / 54) * 54;
        for (let fx = firstBgFern; fx < Math.min(seg.end - 16, viewRight); fx += 54) {
          const sx = fx - cameraX;
          const distRunner = fx - runnerWorldX;
          const wake = Math.abs(distRunner) < 70 ? Math.sin((distRunner / 70) * Math.PI) * -9 : 0;
          const gust = Math.sin(time * 2.5 + fx * 0.025) * 4.5 + wake;
          const h = 14 + Math.abs(Math.sin(fx * 0.19)) * 16;

          // Lush dark mossy fern clusters & curved forest grass blades
          ctx.strokeStyle = '#112115';
          ctx.lineWidth = 1.6;
          for (let b = -2; b <= 2; b++) {
            const bx = sx + b * 4.5;
            const lean = b * 4.2 + gust;
            const bh = h * (1 - Math.abs(b) * 0.14);
            ctx.beginPath();
            ctx.moveTo(bx, this.groundY + 4);
            ctx.quadraticCurveTo(bx + lean * 0.45, this.groundY - bh * 0.65, bx + lean, this.groundY - bh);
            ctx.stroke();
          }

          // Alternating arched mossy fern frond on every other tuft
          if (Math.floor(fx / 54) % 2 === 0) {
            this._drawFernFrond(
              ctx,
              sx + 6,
              this.groundY + 3,
              22 + (fx % 12),
              -Math.PI * 0.5 + 0.35 + gust * 0.025,
              '#0d1a11',
              '#1c3522',
              0.38
            );
          }
        }

        // B) Rich Layered Mud & Earth Soil Mass
        const earthG = ctx.createLinearGradient(0, this.groundY, 0, this.H);
        earthG.addColorStop(0, '#16130f');      // wet dark muddy topsoil crust
        earthG.addColorStop(0.14, '#0c0b09');   // rich dark woodland humus
        earthG.addColorStop(0.45, '#060706');   // deep earth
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
        const step = 24;
        for (let x = x1; x <= x2; x += step) {
          const wx = x + cameraX;
          const bump = Math.sin(wx * 0.032) * 2.5 + Math.cos(wx * 0.085) * 1.4;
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

        // C) Glossy Muddy Trail Top Edge & Cliff Drop-Off Highlight
        ctx.strokeStyle = 'rgba(155, 166, 154, 0.30)';
        ctx.lineWidth = 1.7;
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
          const bump = Math.sin(wx * 0.032) * 2.5 + Math.cos(wx * 0.085) * 1.4;
          ctx.lineTo(x, this.groundY + bump + 1);
        }
        ctx.lineTo(x2, this.groundY + 1);
        if (hasRightCliff) {
          ctx.lineTo(x2 + 2, this.groundY + 42);
          ctx.lineTo(x2 + 8, this.H);
        }
        ctx.stroke();

        // D) Textured Mud Ruts, Pebbles, Fallen Leaf Litter & Mossy Patches in the Soil!
        const firstDet = Math.ceil(Math.max(seg.start, viewLeft) / 18) * 18;
        for (let lx = firstDet; lx < Math.min(seg.end - 8, viewRight); lx += 18) {
          const sx = lx - cameraX;
          const h1 = Math.abs(Math.sin(lx * 0.37));
          const h2 = Math.abs(Math.cos(lx * 0.71));
          const ly = this.groundY + 3 + h1 * 26;

          if (h2 < 0.36) {
            // Wet dark-umber fallen leaf speck
            ctx.fillStyle = 'rgba(64, 46, 28, 0.56)';
            ctx.beginPath();
            ctx.ellipse(sx, ly, 3.0 + h1 * 3.5, 1.2 + h2, (h1 - 0.5) * 0.6, 0, Math.PI * 2);
            ctx.fill();
          } else if (h2 < 0.68) {
            // Damp mossy patch
            ctx.fillStyle = 'rgba(26, 48, 30, 0.52)';
            ctx.beginPath();
            ctx.ellipse(sx, this.groundY + 2 + h1 * 10, 4.5 + h1 * 5, 1.8, 0, 0, Math.PI * 2);
            ctx.fill();
          } else {
            // Smooth damp mudstone pebble
            ctx.fillStyle = 'rgba(48, 52, 49, 0.42)';
            ctx.beginPath();
            ctx.ellipse(sx, ly + 4, 2.4 + h1 * 2.5, 1.5, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // E) Glossy Rainwater Mud Puddles on the Trail (reflecting hazy sky!)
        for (let p = 0; p < this.puddles.length; p++) {
          const pd = this.puddles[p];
          if (pd.x < seg.start + 12 || pd.x + pd.w > seg.end - 12) continue;
          if (pd.x + pd.w < viewLeft || pd.x > viewRight) continue;
          const psx = pd.x - cameraX;
          const pg = ctx.createLinearGradient(psx, this.groundY, psx + pd.w, this.groundY);
          pg.addColorStop(0, 'rgba(95, 108, 100, 0)');
          pg.addColorStop(0.25, 'rgba(128, 144, 134, 0.24)');
          pg.addColorStop(0.75, 'rgba(118, 134, 124, 0.20)');
          pg.addColorStop(1, 'rgba(95, 108, 100, 0)');
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.ellipse(psx + pd.w * 0.5, this.groundY + pd.yOff, pd.w * 0.5, 3.2, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // F) Warm lantern reflection strictly clipped to THIS solid muddy segment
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

        // G) Exposed gnarled roots & weathered timber post at cliff ledges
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

          ctx.strokeStyle = '#060706';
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

      // 7. Obstacles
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
      ctx.fillStyle = '#050605';
      ctx.beginPath();
      ctx.ellipse(x + w * 0.5, y + h * 0.58, w * 0.54, h * 0.46, -0.08, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#050605';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + w * 0.3, y + h * 0.3);
      ctx.quadraticCurveTo(x + w * 0.18, y + 4, x + w * 0.1, y - 9);
      ctx.moveTo(x + w * 0.72, y + h * 0.35);
      ctx.quadraticCurveTo(x + w * 0.85, y + 10, x + w * 0.94, y + 3);
      ctx.stroke();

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

      ctx.strokeStyle = 'rgba(188, 198, 190, 0.26)';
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
        if (sx < -30 || sx > this.W + 30) continue;
        const t = r.life / r.maxLife;
        const rad = r.maxR * t;
        const alpha = (1 - t) * (r.isBoot ? 0.58 : 0.40);
        ctx.strokeStyle = `rgba(205, 218, 210, ${alpha})`;
        ctx.lineWidth = r.isBoot ? 1.5 : 1.1;
        ctx.beginPath();
        ctx.ellipse(sx, r.y, rad, rad * 0.28, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    drawForegroundFraming(ctx, cameraX) {
      this._drawTiledWithBreeze(ctx, this.layers.fore, cameraX * 1.25, 0);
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
