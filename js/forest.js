// Hollow Light — Stylized Charcoal Graphic Novel Dark Forest & Muddy Woodland Renderer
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

      this.grainCanvas = this._createGrainCanvas();
      this.rainDrops = [];
      this.ripples = [];
      this.fogPuffs = [];
      this.fallingLeaves = [];
      this.swayBoughs = [];
      this.puddles = [];

      this._initWeatherAndDynamics();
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

      // Drifting low graphite mist banks
      for (let i = 0; i < 22; i++) {
        this.fogPuffs.push({
          x: Math.random() * (this.W + 600) - 300,
          y: this.groundY - 40 - Math.random() * 210,
          rx: 190 + Math.random() * 260,
          ry: 38 + Math.random() * 62,
          speed: 12 + Math.random() * 22,
          alpha: 0.045 + Math.random() * 0.06
        });
      }

      // 60 live fluttering graphic-novel woodland leaves drifting through rain-mist
      for (let i = 0; i < 60; i++) {
        this.fallingLeaves.push({
          x: Math.random() * this.W,
          y: Math.random() * this.groundY,
          vx: -30 - Math.random() * 58,
          vy: 16 + Math.random() * 32,
          size: 2.3 + Math.random() * 3.1,
          rot: Math.random() * Math.PI * 2,
          rotSpd: (Math.random() - 0.5) * 4.4,
          phase: Math.random() * Math.PI * 2,
          depth: Math.random() < 0.45 ? 0.35 : 0.72,
          color: Math.random() < 0.55 ? '#19221a' : '#0b0c0d'
        });
      }

      // Live wind-swaying overhanging crooked canopy boughs & hanging moss vines
      const rng = makeRng(808);
      for (let i = 0; i < 18; i++) {
        const isNear = i % 2 === 0;
        const leaves = [];
        const numClusters = 5 + Math.floor(rng() * 5);
        for (let k = 0; k < numClusters; k++) {
          leaves.push({
            t: 0.25 + (k / numClusters) * 0.72,
            offY: (rng() - 0.5) * 20,
            r: 7 + rng() * 11,
            ang: rng() * Math.PI,
            moss: rng() < 0.32
          });
        }
        this.swayBoughs.push({
          baseX: (i / 18) * this.stripW + rng() * 75,
          baseY: -6 + rng() * 130,
          len: (isNear ? 135 : 100) + rng() * 110,
          dir: rng() > 0.48 ? 1 : -1,
          droop: 26 + rng() * 55,
          width: isNear ? 5.0 + rng() * 4.5 : 2.8 + rng() * 2.5,
          parallax: isNear ? 0.64 : 0.38,
          phase: rng() * Math.PI * 2,
          freq: 1.3 + rng() * 1.0,
          amp: 9 + rng() * 13,
          mossVines: isNear ? 2 + Math.floor(rng() * 3) : 1,
          leaves,
          isNear
        });
      }
    }

    buildForLevel(level) {
      const p = level.palette;
      const moss = p.mossTint || '#1b241c';
      const rim = p.rimTint || 'rgba(168, 176, 180, 0.22)';
      const bush = p.bushTint || '#0e1110';

      this.layers.far = this._buildGraphicLayerStrip('far', 44, 10, 19, 360, 520, p.farTree, null, null, bush, 3, 101 + level.id * 37);
      this.layers.mid = this._buildGraphicLayerStrip('mid', 32, 16, 27, 430, 580, p.midTree, null, moss, bush, 3, 211 + level.id * 53);
      this.layers.near = this._buildGraphicLayerStrip('near', 18, 22, 36, 480, 640, p.nearTree, rim, moss, bush, 3, 331 + level.id * 71);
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

    // Feathered Charcoal Graphic-Novel Brushstroke Foliage Cloud (Option 4 signature look!)
    _drawBrushFoliage(ctx, cx, cy, r, col, mossCol, rng, strokes = 11) {
      for (let i = 0; i < strokes; i++) {
        const ang = (i / strokes) * Math.PI * 2 + rng() * 0.55;
        const d = r * (0.22 + rng() * 0.68);
        const lx = cx + Math.cos(ang) * d * 1.32;
        const ly = cy + Math.sin(ang) * d * 0.66;
        const lr = r * (0.34 + rng() * 0.42);
        ctx.fillStyle = mossCol && rng() < 0.24 ? mossCol : col;
        ctx.beginPath();
        ctx.ellipse(lx, ly, lr * 1.28, lr * 0.52, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Stylized Gnarled, Crooked, Elbow-Kinked, Y-Forking Graphic-Novel Tree (ZERO straight lines or bamboo stalks!)
    _drawGnarledForkingTree(ctx, baseX, baseY, baseW, height, col, rimCol, mossCol, rng, depthMax = 3) {
      const drawBranch = (x, y, ang, len, w, depth) => {
        if (depth <= 0 || len < 18 || w < 1.5) return;

        // Break into 2 crooked elbow-kinked organic halves
        const kink = (rng() - 0.5) * 0.46;
        const midAng = ang + kink * 0.5;
        const mx = x + Math.cos(midAng) * (len * 0.52);
        const my = y + Math.sin(midAng) * (len * 0.52);
        const endAng = ang + kink;
        const ex = mx + Math.cos(endAng) * (len * 0.48);
        const ey = my + Math.sin(endAng) * (len * 0.48);

        const wMid = w * 0.78;
        const wEnd = w * 0.62;
        const n1x = -Math.sin(midAng), n1y = Math.cos(midAng);
        const n2x = -Math.sin(endAng), n2y = Math.cos(endAng);
        const flare = depth === depthMax ? 1.55 : 1.0;

        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(x + n1x * w * 0.5 * flare, y + n1y * w * 0.5 * flare);
        ctx.quadraticCurveTo(mx + n1x * wMid * 0.58, my + n1y * wMid * 0.58, ex + n2x * wEnd * 0.5, ey + n2y * wEnd * 0.5);
        ctx.lineTo(ex - n2x * wEnd * 0.5, ey - n2y * wEnd * 0.5);
        ctx.quadraticCurveTo(mx - n1x * wMid * 0.52, my - n1y * wMid * 0.52, x - n1x * w * 0.5 * flare, y - n1y * w * 0.5 * flare);
        ctx.closePath();
        ctx.fill();

        // Crisp charcoal graphic-novel rim-light edge along gnarled bark
        if (rimCol && w >= 6) {
          ctx.strokeStyle = rimCol;
          ctx.lineWidth = Math.max(1.0, w * 0.095);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x + n1x * w * 0.44 * flare, y + n1y * w * 0.44 * flare);
          ctx.quadraticCurveTo(mx + n1x * wMid * 0.5, my + n1y * wMid * 0.5, ex + n2x * wEnd * 0.42, ey + n2y * wEnd * 0.42);
          ctx.stroke();
        }

        // Exposed arched root buttresses gripping the forest floor
        if (depth === depthMax && w >= 12) {
          for (const side of [-1, 1]) {
            const rx = x + side * (w * 0.85 + rng() * 20);
            ctx.strokeStyle = col;
            ctx.lineWidth = w * 0.34;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(x + side * w * 0.25, y - 16);
            ctx.quadraticCurveTo(x + side * w * 0.72, y - 10, rx, y + 12);
            ctx.stroke();
          }
        }

        // Feathered graphic-novel brushstroke canopy clouds on upper forks
        if (depth <= 2) {
          const cRad = 26 + w * 2.4 + rng() * 20;
          this._drawBrushFoliage(ctx, ex, ey, cRad, col, mossCol, rng, 11);
        }

        // Y-fork into 2–3 wide crooked overarching boughs
        const forks = depth === depthMax ? (rng() > 0.3 ? 3 : 2) : 2;
        for (let b = 0; b < forks; b++) {
          const tSide = forks === 2 ? (b === 0 ? -1 : 1) : (b - 1);
          const spread = tSide * (0.36 + rng() * 0.44) + (rng() - 0.5) * 0.18;
          const bLen = len * (0.62 + rng() * 0.22);
          const sx = b === 2 ? mx : ex;
          const sy = b === 2 ? my : ey;
          drawBranch(sx, sy, endAng + spread, bLen, wEnd * (0.76 + rng() * 0.14), depth - 1);
        }
      };

      const startAng = -Math.PI * 0.5 + (rng() - 0.5) * 0.30;
      drawBranch(baseX, baseY, startAng, height * 0.46, baseW, depthMax);
    }

    _buildGraphicLayerStrip(layerName, count, minW, maxW, minH, maxH, col, rimCol, mossCol, bushCol, depth, seed) {
      const c = document.createElement('canvas');
      c.width = this.stripW;
      c.height = this.H;
      const g = c.getContext('2d');
      const rng = makeRng(seed);

      // Undulating shadowy woodland floor mound behind far/mid layers
      if (layerName !== 'near') {
        g.fillStyle = col;
        g.beginPath();
        g.moveTo(0, this.H);
        for (let x = 0; x <= this.stripW; x += 28) {
          const hOff = layerName === 'far' ? 88 : 48;
          g.lineTo(
            x,
            this.groundY - hOff + Math.sin((x / this.stripW) * Math.PI * 8) * 18 + Math.cos((x / this.stripW) * Math.PI * 18) * 9
          );
        }
        g.lineTo(this.stripW, this.H);
        g.closePath();
        g.fill();
      }

      // Dense overlapping gnarled Y-forking trees wrapping seamlessly across stripW
      for (let i = 0; i < count; i++) {
        const x = (i / count) * this.stripW + (rng() - 0.5) * (this.stripW / count) * 0.72;
        const w = minW + rng() * (maxW - minW);
        const h = minH + rng() * (maxH - minH);
        const draw = (tx) => this._drawGnarledForkingTree(g, tx, this.groundY + 18, w, h, col, rimCol, mossCol, rng, depth);
        draw(x);
        if (x < 260) draw(x + this.stripW);
        if (x > this.stripW - 260) draw(x - this.stripW);
      }

      // Rich feathered upper canopy ceiling with irregular misty sky peeks
      for (let x = 0; x < this.stripW; x += 48) {
        if (rng() < 0.16) continue;
        const cy = 10 + rng() * 54;
        this._drawBrushFoliage(g, x, cy, 34 + rng() * 34, col, mossCol, rng, 11);
      }

      // Stylized feathery undergrowth shrubs & mossy mounds along base
      if (layerName === 'mid' || layerName === 'near') {
        for (let i = 0; i < 42; i++) {
          const bx = rng() * this.stripW;
          this._drawBrushFoliage(g, bx, this.groundY - 4, 18 + rng() * 22, bushCol, mossCol, rng, 9);
        }
      }

      return c;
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

    // Layer 4: Foreground framing dark ferns & subtle crooked low edge silhouettes
    _buildForegroundFramingStrip(seed) {
      const c = document.createElement('canvas');
      c.width = this.stripW;
      c.height = this.H;
      const ctx = c.getContext('2d');
      const rng = makeRng(seed);

      // Subtle passing foreground gnarled trunks (only 2 across 1920px so play view stays clear)
      for (let i = 0; i < 2; i++) {
        const x = (i / 2) * this.stripW + 310 + rng() * 220;
        const w = 28 + rng() * 18;
        const curve = (rng() - 0.5) * 85;
        ctx.fillStyle = 'rgba(4, 5, 5, 0.72)';
        ctx.beginPath();
        ctx.moveTo(x - w * 0.55, this.H);
        ctx.quadraticCurveTo(x - w * 0.4 + curve * 0.5, this.H * 0.5, x - w * 0.3 + curve, 0);
        ctx.lineTo(x + w * 0.3 + curve, 0);
        ctx.quadraticCurveTo(x + w * 0.4 + curve * 0.5, this.H * 0.5, x + w * 0.55, this.H);
        ctx.closePath();
        ctx.fill();
      }

      // Dark woodland ferns along bottom frame edge
      for (let i = 0; i < 42; i++) {
        const fx = rng() * this.stripW;
        const fronds = 2 + Math.floor(rng() * 3);
        for (let f = 0; f < fronds; f++) {
          const ang = -Math.PI * 0.5 + (rng() - 0.5) * 1.5;
          const len = 44 + rng() * 64;
          this._drawFernFrond(ctx, fx, this.H + 10, len, ang, '#060a08', '#152418', (rng() - 0.5) * 0.5);
        }
      }
      return c;
    }

    // Silky 24-band upper-canopy wind breeze shear (roots stay anchored, treetops sway smoothly!)
    _drawTiledWithBreeze(ctx, strip, scrollX, swayPx = 0) {
      if (!strip) return;
      const w = strip.width;
      const bands = Math.abs(swayPx) < 0.05 ? 1 : 24;
      const bh = Math.ceil(this.H / bands);
      for (let b = 0; b < bands; b++) {
        const y = b * bh;
        const h = Math.min(bh, this.H - y);
        const frac = bands === 1 ? 0 : Math.max(0, 1 - (y + h * 0.5) / this.groundY);
        const off = -(((scrollX - swayPx * frac * frac) % w) + w) % w;
        ctx.drawImage(strip, 0, y, w, h, off, y, w, h);
        if (off + w < this.W) {
          ctx.drawImage(strip, 0, y, w, h, off + w, y, w, h);
        }
      }
    }

    // Live wind-swaying overhanging crooked canopy boughs & hanging moss tendrils
    _drawSwayingBoughs(ctx, cameraX, time, level, nearOnly) {
      const mossCol = level.palette.mossTint || '#1b241c';
      const darkCol = nearOnly ? level.palette.nearTree : level.palette.midTree;
      const windGust = Math.sin(time * 0.85) * 0.5 + 0.5;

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

    drawBackdrop(ctx, cameraX, time, level, lightningAlpha) {
      const p = level.palette;

      // Charcoal graphic-novel moody graphite sky gradient
      const sky = ctx.createLinearGradient(0, 0, 0, this.H);
      sky.addColorStop(0, p.skyTop);
      sky.addColorStop(0.50, p.skyMid);
      sky.addColorStop(0.86, p.skyLow);
      sky.addColorStop(1, '#08090a');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, this.W, this.H);

      if (lightningAlpha > 0.01) {
        ctx.fillStyle = `rgba(224, 230, 232, ${lightningAlpha * 0.44})`;
        ctx.fillRect(0, 0, this.W, this.H);
      }

      // Soft hazy backlit graphite mist glow behind the canopy
      const gapX = this.W * 0.62 - (cameraX * 0.005) % 180;
      const gapY = 128;
      const gapGlow = ctx.createRadialGradient(gapX, gapY, 24, gapX, gapY, 390);
      gapGlow.addColorStop(0, 'rgba(222, 228, 230, 0.28)');
      gapGlow.addColorStop(0.48, 'rgba(155, 162, 166, 0.11)');
      gapGlow.addColorStop(1, 'rgba(24, 27, 29, 0)');
      ctx.fillStyle = gapGlow;
      ctx.beginPath();
      ctx.arc(gapX, gapY, 390, 0, Math.PI * 2);
      ctx.fill();

      const sway = Math.sin(time * 1.35) * 8.5 + Math.sin(time * 3.0) * 2.6;

      // Layer 1: Far gnarled graphite woodland
      this._drawTiledWithBreeze(ctx, this.layers.far, cameraX * 0.15, sway * 0.35);

      // Soft silver-graphite mist separating far & mid forest planes
      const f1 = ctx.createLinearGradient(0, this.groundY - 300, 0, this.H);
      f1.addColorStop(0, 'rgba(128, 134, 138, 0)');
      f1.addColorStop(0.58, `rgba(145, 152, 156, ${0.26 * level.fogDensity})`);
      f1.addColorStop(1, `rgba(26, 29, 31, ${0.38 * level.fogDensity})`);
      ctx.fillStyle = f1;
      ctx.fillRect(0, this.groundY - 300, this.W, this.H - (this.groundY - 300));

      // Layer 2: Mid tangled crooked charcoal trees & undergrowth + live swaying mid boughs
      this._drawTiledWithBreeze(ctx, this.layers.mid, cameraX * 0.34, sway * 0.7);
      this._drawSwayingBoughs(ctx, cameraX, time, level, false);

      // Diagonal drifting rain-mist light curtains slicing cleanly between mid and near trees!
      ctx.save();
      const shaftOffset = (cameraX * 0.10 + time * 14) % 420;
      for (let i = -1; i < 4; i++) {
        const sx = i * 420 - shaftOffset + 200;
        const grad = ctx.createLinearGradient(sx, 0, sx - 130, this.groundY);
        grad.addColorStop(0, 'rgba(218, 224, 228, 0.085)');
        grad.addColorStop(0.65, 'rgba(170, 178, 182, 0.032)');
        grad.addColorStop(1, 'rgba(140, 146, 150, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx + 88, 0);
        ctx.lineTo(sx - 92, this.groundY);
        ctx.lineTo(sx - 210, this.groundY);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Mid-depth live fluttering leaves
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

      // Layer 3: Near gnarled ink-black crooked arches with graphite rim highlights + live swaying boughs
      this._drawTiledWithBreeze(ctx, this.layers.near, cameraX * 0.58, sway);
      this._drawSwayingBoughs(ctx, cameraX, time, level, true);

      // Near-depth fluttering leaves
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

      // Drifting low graphite mist banks
      for (let i = 0; i < this.fogPuffs.length; i++) {
        const f = this.fogPuffs[i];
        const fg = ctx.createRadialGradient(f.x, f.y, 12, f.x, f.y, f.rx);
        fg.addColorStop(0, `rgba(148, 154, 158, ${f.alpha * level.fogDensity})`);
        fg.addColorStop(1, 'rgba(26, 28, 30, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.ellipse(f.x, f.y, f.rx, f.ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawTerrainAndWorld(ctx, cameraX, time, level, runtimePlatforms, runtimeObstacles, playerLightScreenPos, runnerWorldX = -9999) {
      const viewLeft = cameraX - 120;
      const viewRight = cameraX + this.W + 140;

      const segments = [];
      let cur = -400;
      for (let i = 0; i < level.pits.length; i++) {
        const p = level.pits[i];
        if (p.x > cur) segments.push({ start: cur, end: p.x });
        cur = Math.max(cur, p.x + p.w);
      }
      segments.push({ start: cur, end: level.length + 1400 });

      // 1. Deep misty graphic-noir chasms
      for (let i = 0; i < level.pits.length; i++) {
        const p = level.pits[i];
        if (p.x + p.w < viewLeft || p.x > viewRight) continue;
        const sx = p.x - cameraX;

        const chasmFog = ctx.createLinearGradient(0, this.groundY - 6, 0, this.H);
        chasmFog.addColorStop(0, 'rgba(98, 104, 108, 0.38)');
        chasmFog.addColorStop(0.28, 'rgba(64, 70, 74, 0.56)');
        chasmFog.addColorStop(0.72, 'rgba(22, 25, 27, 0.86)');
        chasmFog.addColorStop(1, 'rgba(6, 7, 8, 0.97)');
        ctx.fillStyle = chasmFog;
        ctx.fillRect(sx, this.groundY - 4, p.w, this.H - this.groundY + 8);

        const innerGlow = ctx.createLinearGradient(sx, 0, sx + p.w, 0);
        innerGlow.addColorStop(0, 'rgba(3, 4, 5, 0.68)');
        innerGlow.addColorStop(0.2, 'rgba(138, 144, 148, 0.14)');
        innerGlow.addColorStop(0.5, 'rgba(164, 170, 174, 0.22)');
        innerGlow.addColorStop(0.8, 'rgba(138, 144, 148, 0.14)');
        innerGlow.addColorStop(1, 'rgba(3, 4, 5, 0.68)');
        ctx.fillStyle = innerGlow;
        ctx.fillRect(sx, this.groundY, p.w, this.H - this.groundY);

        for (let w = 0; w < 4; w++) {
          const frac = (time * 0.42 + w * 0.25 + i * 0.19) % 1;
          const wx = sx + p.w * (0.16 + w * 0.22) + Math.sin(time * 2.2 + w * 1.4) * 12;
          const wy = this.H - 12 - frac * (this.H - this.groundY + 55);
          const alpha = Math.sin(frac * Math.PI) * 0.24;
          const mg = ctx.createRadialGradient(wx, wy, 4, wx, wy, 42);
          mg.addColorStop(0, `rgba(196, 202, 206, ${alpha})`);
          mg.addColorStop(1, 'rgba(150, 156, 160, 0)');
          ctx.fillStyle = mg;
          ctx.beginPath();
          ctx.arc(wx, wy, 42, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 2. Earthy Muddy Woodland Trail (swaying grass/ferns, humus soil, pebbles, leaf litter & glossy puddles)
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        if (seg.end < viewLeft || seg.start > viewRight) continue;
        const x1 = Math.max(seg.start, viewLeft) - cameraX;
        const x2 = Math.min(seg.end, viewRight) - cameraX;
        const hasLeftCliff = seg.start > -300 && seg.start >= viewLeft - 20;
        const hasRightCliff = seg.end < level.length + 1000 && seg.end <= viewRight + 20;

        // Swaying trailside grass & ferns reacting to wind + runner wake
        const firstBgFern = Math.ceil(Math.max(seg.start + 16, viewLeft) / 54) * 54;
        for (let fx = firstBgFern; fx < Math.min(seg.end - 16, viewRight); fx += 54) {
          const sx = fx - cameraX;
          const distRunner = fx - runnerWorldX;
          const wake = Math.abs(distRunner) < 70 ? Math.sin((distRunner / 70) * Math.PI) * -9 : 0;
          const gust = Math.sin(time * 2.5 + fx * 0.025) * 4.5 + wake;
          const h = 14 + Math.abs(Math.sin(fx * 0.19)) * 15;

          ctx.strokeStyle = '#121d14';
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

          if (Math.floor(fx / 54) % 2 === 0) {
            this._drawFernFrond(
              ctx,
              sx + 6,
              this.groundY + 3,
              21 + (fx % 11),
              -Math.PI * 0.5 + 0.35 + gust * 0.025,
              '#0d1610',
              '#1b2f1f',
              0.38
            );
          }
        }

        // Layered dark mud & charcoal earth mass
        const earthG = ctx.createLinearGradient(0, this.groundY, 0, this.H);
        earthG.addColorStop(0, '#14120f');
        earthG.addColorStop(0.16, '#0a0a09');
        earthG.addColorStop(0.48, '#050606');
        earthG.addColorStop(1, '#020203');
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

        // Crisp rain-lit trail top rim + sheer 90-degree cliff drop highlight
        ctx.strokeStyle = 'rgba(165, 174, 176, 0.32)';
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

        // Mud texture: damp umber leaves, moss flecks & mudstone pebbles
        const firstDet = Math.ceil(Math.max(seg.start, viewLeft) / 18) * 18;
        for (let lx = firstDet; lx < Math.min(seg.end - 8, viewRight); lx += 18) {
          const sx = lx - cameraX;
          const h1 = Math.abs(Math.sin(lx * 0.37));
          const h2 = Math.abs(Math.cos(lx * 0.71));
          const ly = this.groundY + 3 + h1 * 26;

          if (h2 < 0.36) {
            ctx.fillStyle = 'rgba(60, 44, 28, 0.54)';
            ctx.beginPath();
            ctx.ellipse(sx, ly, 3.0 + h1 * 3.5, 1.2 + h2, (h1 - 0.5) * 0.6, 0, Math.PI * 2);
            ctx.fill();
          } else if (h2 < 0.68) {
            ctx.fillStyle = 'rgba(26, 44, 30, 0.48)';
            ctx.beginPath();
            ctx.ellipse(sx, this.groundY + 2 + h1 * 10, 4.5 + h1 * 5, 1.8, 0, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = 'rgba(54, 58, 60, 0.42)';
            ctx.beginPath();
            ctx.ellipse(sx, ly + 4, 2.4 + h1 * 2.5, 1.5, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // High-contrast glossy mud puddles reflecting sky mist
        for (let p = 0; p < this.puddles.length; p++) {
          const pd = this.puddles[p];
          if (pd.x < seg.start + 12 || pd.x + pd.w > seg.end - 12) continue;
          if (pd.x + pd.w < viewLeft || pd.x > viewRight) continue;
          const psx = pd.x - cameraX;
          const pg = ctx.createLinearGradient(psx, this.groundY, psx + pd.w, this.groundY);
          pg.addColorStop(0, 'rgba(110, 118, 122, 0)');
          pg.addColorStop(0.25, 'rgba(148, 158, 162, 0.26)');
          pg.addColorStop(0.75, 'rgba(136, 146, 150, 0.22)');
          pg.addColorStop(1, 'rgba(110, 118, 122, 0)');
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.ellipse(psx + pd.w * 0.5, this.groundY + pd.yOff, pd.w * 0.5, 3.2, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Warm lantern reflection clipped strictly to THIS solid muddy segment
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
            refl.addColorStop(0, `rgba(247, 198, 104, ${0.25 * playerLightScreenPos.lightPct})`);
            refl.addColorStop(1, 'rgba(247, 198, 104, 0)');
            ctx.fillStyle = refl;
            ctx.fillRect(rLeft, this.groundY, rRight - rLeft, 20);
          }
        }

        // Cliff edge roots & broken guardrail stub
        const drawCliffDetails = (edgeWorldX, dir) => {
          if (edgeWorldX < viewLeft || edgeWorldX > viewRight) return;
          const ex = edgeWorldX - cameraX;

          ctx.strokeStyle = '#070808';
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.moveTo(ex - dir * 10, this.groundY + 3);
          ctx.lineTo(ex - dir * 5, this.groundY - 21);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(162, 170, 174, 0.26)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(ex - dir * 10 + dir * 2, this.groundY + 1);
          ctx.lineTo(ex - dir * 5 + dir * 2, this.groundY - 21);
          ctx.stroke();

          ctx.strokeStyle = '#050606';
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

      // 3. Roadside dim shrine lanterns
      for (let i = 0; i < level.shrines.length; i++) {
        const sh = level.shrines[i];
        if (sh.x < viewLeft || sh.x > viewRight) continue;
        this._drawShrineLantern(ctx, sh.x - cameraX, this.groundY, time);
      }

      // 4. Finish Watchtower Beacon
      if (level.length > viewLeft - 220 && level.length < viewRight + 220) {
        this._drawFinishBeacon(ctx, level.length - cameraX, this.groundY, time);
      }

      // 5. Elevated Platforms / Bridges / Crumbling Planks
      for (let i = 0; i < runtimePlatforms.length; i++) {
        const pl = runtimePlatforms[i];
        if (pl.fallen || pl.x + pl.w < viewLeft || pl.x > viewRight) continue;
        const sx = pl.x - cameraX + (pl.shake > 0 ? (Math.random() - 0.5) * 4 : 0);
        const sy = pl.y + pl.dropY;

        if (!pl.crumbling) {
          const legOverPit = (wx) => level.pits.some((pt) => wx > pt.x && wx < pt.x + pt.w);
          const leftBottom = legOverPit(pl.x + 12) ? this.H + 10 : this.groundY + 6;
          const rightBottom = legOverPit(pl.x + pl.w - 12) ? this.H + 10 : this.groundY + 6;
          ctx.strokeStyle = '#060708';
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

        ctx.fillStyle = '#060708';
        ctx.beginPath();
        ctx.roundRect(sx, sy, pl.w, pl.h, 3);
        ctx.fill();

        ctx.strokeStyle = pl.crumbling
          ? 'rgba(195, 162, 110, 0.34)'
          : 'rgba(155, 166, 170, 0.28)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(sx + 2, sy + 1);
        ctx.lineTo(sx + pl.w - 2, sy + 1);
        ctx.stroke();

        if (pl.crumbling) {
          ctx.strokeStyle = '#181b1d';
          ctx.lineWidth = 1.5;
          for (let px = sx + 28; px < sx + pl.w - 16; px += 34) {
            ctx.beginPath();
            ctx.moveTo(px, sy);
            ctx.lineTo(px + 3, sy + pl.h);
            ctx.stroke();
          }
        }
      }

      // 6. Obstacles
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
      ctx.fillStyle = '#050606';
      ctx.beginPath();
      ctx.ellipse(x + w * 0.5, y + h * 0.58, w * 0.54, h * 0.46, -0.08, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#050606';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + w * 0.3, y + h * 0.3);
      ctx.quadraticCurveTo(x + w * 0.18, y + 4, x + w * 0.1, y - 9);
      ctx.moveTo(x + w * 0.72, y + h * 0.35);
      ctx.quadraticCurveTo(x + w * 0.85, y + 10, x + w * 0.94, y + 3);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(46, 70, 50, 0.52)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(x + w * 0.5, y + h * 0.56, w * 0.46, Math.PI * 1.18, Math.PI * 1.82);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(165, 174, 178, 0.22)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(x + w * 0.5, y + h * 0.56, w * 0.48, Math.PI * 1.18, Math.PI * 1.82);
      ctx.stroke();
    }

    _drawFenceObstacle(ctx, x, y, w, h) {
      ctx.fillStyle = '#050607';
      ctx.strokeStyle = '#050607';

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

      ctx.strokeStyle = 'rgba(170, 178, 182, 0.26)';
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
      ctx.strokeStyle = '#050607';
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
      ctx.strokeStyle = '#050607';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(sx, groundY + 4);
      ctx.lineTo(sx, groundY - 128);
      ctx.quadraticCurveTo(sx, groundY - 148, sx + 22, groundY - 144);
      ctx.stroke();

      const lx = sx + 22 + sway;
      const ly = groundY - 124;
      ctx.fillStyle = '#050607';
      ctx.fillRect(lx - 6, ly - 10, 12, 18);

      const flicker = 0.84 + Math.sin(time * 11 + sx) * 0.12;
      ctx.fillStyle = `rgba(255, 214, 128, ${flicker})`;
      ctx.fillRect(lx - 3.5, ly - 6, 7, 11);
    }

    _drawFinishBeacon(ctx, sx, groundY, time) {
      ctx.fillStyle = '#040506';
      ctx.strokeStyle = '#040506';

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

      ctx.fillStyle = '#040506';
      ctx.fillRect(sx - 2, groundY - 294, 4, 42);
      ctx.fillRect(sx - 16, groundY - 275, 32, 3);
    }

    drawRainAndRipples(ctx, cameraX, level) {
      const rainStrength = level ? level.rain : 0.25;
      const activeCount = Math.floor(this.rainDrops.length * Math.min(1, rainStrength + 0.08));

      ctx.strokeStyle = 'rgba(196, 204, 208, 0.26)';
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
        ctx.strokeStyle = `rgba(210, 218, 222, ${alpha})`;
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
