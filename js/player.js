// Hollow Light — Biomechanical Realistic Silhouette Noir Runner (Dark Weathered Field Coat & Hood)
(function (global) {
  'use strict';

  // =========================================================================
  // AUTHENTIC 8-PHASE MUYBRIDGE HUMAN RUN CYCLE KEYFRAMES
  // rT/lT: thigh angle (0=down, +=forward, -=back)
  // rK/lK: knee bend (radians)
  // rF/lF: WORLD foot sole angle (0=flat on ground, -=toes up, +=heel lifted/toe-off)
  // =========================================================================
  const HALF_CYCLE = [
    // 0: Right Contact (heel strike ahead of hip, toes tilted up, left foot trailing behind)
    { hipDrop: 0.4,  lean: 0.23, rT:  0.52, rK: 0.20, rF: -0.26, lT: -0.48, lK: 1.05, lF:  0.72 },
    // 1: Right Mid-Stance / Weight Absorption (LOWEST hip, right boot planted FLAT on mud, left heel tucked high)
    { hipDrop: 3.6,  lean: 0.26, rT:  0.04, rK: 0.40, rF:  0.00, lT: -0.06, lK: 1.58, lF:  0.55 },
    // 2: Right Drive / Full-Extension Toe-Off (heel lifts high pushing off ball of boot, left knee drives forward)
    { hipDrop: -1.4, lean: 0.25, rT: -0.48, rK: 0.14, rF:  0.62, lT:  0.60, lK: 1.15, lF: -0.10 },
    // 3: Flight Phase (HIGHEST hip, airborne, left boot reaches forward for next strike)
    { hipDrop: -4.6, lean: 0.21, rT: -0.58, rK: 0.72, rF:  0.82, lT:  0.70, lK: 0.54, lF: -0.20 }
  ];

  const RUN_KEYS = [
    ...HALF_CYCLE,
    ...HALF_CYCLE.map((k) => ({
      hipDrop: k.hipDrop,
      lean: k.lean,
      rT: k.lT, rK: k.lK, rF: k.lF,
      lT: k.rT, lK: k.rK, lF: k.rF
    }))
  ];

  function catmull(p0, p1, p2, p3, t) {
    const t2 = t * t;
    const t3 = t2 * t;
    return 0.5 * (
      2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3
    );
  }

  function sampleRunPose(cycleT) {
    const n = RUN_KEYS.length;
    const f = (((cycleT % 1) + 1) % 1) * n;
    const i1 = Math.floor(f) % n;
    const i0 = (i1 - 1 + n) % n;
    const i2 = (i1 + 1) % n;
    const i3 = (i1 + 2) % n;
    const t = f - Math.floor(f);
    const k0 = RUN_KEYS[i0], k1 = RUN_KEYS[i1], k2 = RUN_KEYS[i2], k3 = RUN_KEYS[i3];
    return {
      hipDrop: catmull(k0.hipDrop, k1.hipDrop, k2.hipDrop, k3.hipDrop, t),
      lean: catmull(k0.lean, k1.lean, k2.lean, k3.lean, t),
      rT: catmull(k0.rT, k1.rT, k2.rT, k3.rT, t),
      rK: catmull(k0.rK, k1.rK, k2.rK, k3.rK, t),
      rF: catmull(k0.rF, k1.rF, k2.rF, k3.rF, t),
      lT: catmull(k0.lT, k1.lT, k2.lT, k3.lT, t),
      lK: catmull(k0.lK, k1.lK, k2.lK, k3.lK, t),
      lF: catmull(k0.lF, k1.lF, k2.lF, k3.lF, t)
    };
  }

  class NoirRunner {
    constructor(groundY) {
      this.groundY = groundY;
      this.reset();
    }

    reset() {
      this.x = 180;
      this.y = this.groundY; // feet Y
      this.vx = 355;
      this.vy = 0;

      // Bounding box dimensions (for fair, forgiving collision)
      this.width = 28;
      this.height = 76;

      this.grounded = true;
      this.onPlatform = false;
      this.coyoteTimer = 0;
      this.jumpBuffer = 0;

      // Variable jump press duration state
      this.jumpHeld = false;
      this.jumpHoldTimer = 0;
      this.maxJumpHold = 0.26; // hold up to 0.26s for full-height leap (~184px peak)
      this.fastFalling = false;

      // Active Net Swing state (separate crisp gameplay catch window & smooth visual return)
      this.netTimer = 0;
      this.netDuration = 0.24;
      this.netAnimTimer = 0;
      this.netAnimDuration = 0.44;
      this.netCooldown = 0;
      this.netSlowTimer = 0;

      // Real 2D gravity + wind + inertia physics for the hanging silk net bag (relative to player origin)
      this.netHoopPrevX = 40;
      this.netHoopPrevY = -62;
      this.bagTipX = 32;
      this.bagTipY = -46;
      this.bagVelX = 0;
      this.bagVelY = 0;
      this.lastDt = 0.016;

      // Flash-Dash state
      this.dashTimer = 0;
      this.dashCooldown = 0;
      this.afterimages = [];

      // Biomechanical animation state
      this.cycleT = 0; // 0..1 full 2-step stride cycle
      this.lastStepIndex = 0;
      this.squashX = 1;
      this.squashY = 1;
      this.blinkTimer = 3.0;
      this.blinking = false;
      this.alive = true;
      this.fallingInPit = false;

      // Pendulum physics for swinging glass jar
      this.jarAngle = -0.25;
      this.jarAngVel = 0;
      this.jarWorldX = this.x - 18;
      this.jarWorldY = this.y - 44;
      this.jarSwarm = [];
      for (let i = 0; i < 9; i++) {
        this.jarSwarm.push({
          phase: Math.random() * Math.PI * 2,
          speed: 2.6 + Math.random() * 3.4,
          rx: 2 + Math.random() * 4.2,
          ry: 2.4 + Math.random() * 4.6
        });
      }

      // World-space eye position & whisper-faint eye wisp trail
      this.eyeWorldX = this.x + 12;
      this.eyeWorldY = this.y - 84;
      this.eyeTrail = [];
    }

    pressJump() {
      this.jumpHeld = true;
      this.jumpBuffer = 0.13;
    }

    releaseJump() {
      this.jumpHeld = false;
      if (this.vy < -280) {
        this.vy *= 0.56;
      }
    }

    triggerNet(audio) {
      if (!this.alive || this.netCooldown > 0) return false;
      this.netTimer = this.netDuration;
      this.netAnimTimer = this.netAnimDuration;
      this.netCooldown = 0.38;

      if (this.grounded) {
        this.netSlowTimer = 0.22;
      } else if (this.vy > -40 && this.vy < 260) {
        this.vy = Math.min(this.vy, 35) - 65;
      }

      if (audio) audio.playNetSwing();
      return true;
    }

    triggerDash(audio) {
      if (!this.alive || this.dashCooldown > 0) return false;
      this.dashTimer = 0.34;
      this.dashCooldown = 0.65;
      this.vy = Math.min(this.vy, 0) * 0.25;
      this.squashX = 1.18;
      this.squashY = 0.86;
      if (audio) audio.playDash();
      return true;
    }

    getNetHitbox() {
      if (this.netTimer <= 0) return null;
      const progress = 1 - this.netTimer / this.netDuration;
      if (progress < 0.06 || progress > 0.94) return null;

      const sweepAngle = -1.55 + progress * 2.25;
      const reach = 68;
      const cx = this.x + 14 + Math.cos(sweepAngle) * reach * 0.86;
      const cy = this.y - 54 + Math.sin(sweepAngle) * reach * 0.92;
      return { cx, cy, radius: 52 };
    }

    getJarWorldPos() {
      return { x: this.jarWorldX, y: this.jarWorldY };
    }

    getEyeWorldPos() {
      return { x: this.eyeWorldX, y: this.eyeWorldY };
    }

    update(dt, baseSpeed, audio, isOverPitFn, platforms, onStepDust) {
      this.lastDt = dt;
      if (!this.alive) {
        if (this.fallingInPit) {
          this.vy += 1750 * dt;
          this.y += this.vy * dt;
          this.x += this.vx * 0.35 * dt;
          this._updateEyeTrail(dt);
        }
        return;
      }

      if (this.coyoteTimer > 0) this.coyoteTimer -= dt;
      if (this.jumpBuffer > 0) this.jumpBuffer -= dt;
      if (this.netTimer > 0) this.netTimer = Math.max(0, this.netTimer - dt);
      if (this.netAnimTimer > 0) this.netAnimTimer = Math.max(0, this.netAnimTimer - dt);
      if (this.netCooldown > 0) this.netCooldown = Math.max(0, this.netCooldown - dt);
      if (this.netSlowTimer > 0) this.netSlowTimer = Math.max(0, this.netSlowTimer - dt);
      if (this.dashTimer > 0) this.dashTimer = Math.max(0, this.dashTimer - dt);
      if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);

      // Horizontal velocity
      let targetSpeed = baseSpeed;
      if (this.dashTimer > 0) {
        targetSpeed = baseSpeed * 1.88;
      } else if (this.netSlowTimer > 0 && this.grounded) {
        targetSpeed = baseSpeed * 0.88;
      }
      this.vx += (targetSpeed - this.vx) * Math.min(1, dt * 11);

      // Buffered jump execution
      if (this.jumpBuffer > 0 && (this.grounded || this.coyoteTimer > 0)) {
        this.vy = -635;
        this.grounded = false;
        this.onPlatform = false;
        this.coyoteTimer = 0;
        this.jumpBuffer = 0;
        this.jumpHoldTimer = this.maxJumpHold;
        this.squashX = 0.88;
        this.squashY = 1.14;
        if (audio) audio.playJump();
        if (onStepDust) onStepDust(this.x - 4, this.y, 11, this.onPlatform);
      }

      // Variable jump press duration gravity curve
      let gravity = 1920;
      if (this.dashTimer > 0) {
        gravity = 260;
      } else if (this.jumpHeld && this.jumpHoldTimer > 0 && this.vy < 0) {
        gravity = 820;
        this.jumpHoldTimer -= dt;
      } else if (this.netTimer > 0 && !this.grounded && this.vy > 0) {
        gravity = 1150;
      } else if (this.fastFalling && !this.grounded) {
        gravity = 3100;
      } else if (this.vy > 0) {
        gravity = 2240;
      }

      const prevY = this.y;
      this.x += this.vx * dt;
      this.vy += gravity * dt;
      if (this.vy > 1020) this.vy = 1020;
      this.y += this.vy * dt;

      // Ground & Platform resolution
      const wasGrounded = this.grounded;
      this.grounded = false;
      this.onPlatform = false;

      if (this.vy >= 0 && !this.fastFalling) {
        for (let i = 0; i < platforms.length; i++) {
          const pl = platforms[i];
          if (pl.fallen) continue;
          const platY = pl.y + pl.dropY;
          if (
            this.x + 12 >= pl.x &&
            this.x - 12 <= pl.x + pl.w &&
            prevY <= platY + 12 &&
            this.y >= platY
          ) {
            this.y = platY;
            this.vy = 0;
            this.grounded = true;
            this.onPlatform = true;
            if (pl.crumbling && !pl.triggered) {
              pl.triggered = true;
              pl.shake = 0.42;
            }
            break;
          }
        }
      }

      if (!this.grounded && prevY <= this.groundY + 14 && this.y >= this.groundY) {
        const overPitCenter = isOverPitFn(this.x);
        const overPitBack = isOverPitFn(this.x - 8);
        const overPitFront = isOverPitFn(this.x + 8);
        if (!(overPitCenter && overPitBack && overPitFront)) {
          this.y = this.groundY;
          this.vy = 0;
          this.grounded = true;
        }
      }

      if (wasGrounded && !this.grounded && this.vy >= 0) {
        this.coyoteTimer = 0.11;
      }

      if (!wasGrounded && this.grounded) {
        this.squashX = 1.13;
        this.squashY = 0.88;
        this.fastFalling = false;
        if (audio) audio.playLand(false);
        if (onStepDust) onStepDust(this.x, this.y, 12, this.onPlatform);
      }

      this.squashX += (1 - this.squashX) * Math.min(1, dt * 14);
      this.squashY += (1 - this.squashY) * Math.min(1, dt * 14);

      // Authentic human run cadence (~1.5 strides/sec scaled to speed)
      if (this.grounded) {
        const prevCycle = this.cycleT;
        this.cycleT = (this.cycleT + (this.vx / 235) * dt) % 1;
        // Foot strikes occur at cycleT = 0.0 and 0.5
        const stepIdx = Math.floor(this.cycleT * 2);
        const prevIdx = Math.floor(prevCycle * 2);
        if (stepIdx !== prevIdx) {
          if (audio) audio.playFootstep(this.onPlatform);
          if (onStepDust) onStepDust(this.x + 6, this.y, 7, this.onPlatform);
        }
      } else {
        this.cycleT = (this.cycleT + dt * 0.45) % 1;
      }

      // Subtle eye blink
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0) {
        if (!this.blinking) {
          this.blinking = true;
          this.blinkTimer = 0.1;
        } else {
          this.blinking = false;
          this.blinkTimer = 2.8 + Math.random() * 3.8;
        }
      }

      // Swinging jar pendulum physics
      const targetJarAngle = -0.34 - (this.vx / 920) + Math.max(-0.35, Math.min(0.35, this.vy / 1200));
      const springForce = (targetJarAngle - this.jarAngle) * 26;
      this.jarAngVel = (this.jarAngVel + springForce * dt) * Math.pow(0.18, dt);
      this.jarAngle += this.jarAngVel * dt;

      for (let i = 0; i < this.jarSwarm.length; i++) {
        this.jarSwarm[i].phase += this.jarSwarm[i].speed * dt;
      }

      // Dash afterimages
      if (this.dashTimer > 0) {
        this.afterimages.push({
          x: this.x,
          y: this.y,
          cycleT: this.cycleT,
          life: 0.2,
          maxLife: 0.2
        });
      }
      for (let i = this.afterimages.length - 1; i >= 0; i--) {
        this.afterimages[i].life -= dt;
        if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
      }

      this._updateEyeTrail(dt);
    }

    _updateEyeTrail(dt) {
      // Compute exact current eye anchor for world-space whisper-faint trail
      const pose = sampleRunPose(this.cycleT);
      const hipY = -44 + (this.grounded ? pose.hipDrop * 0.9 : 0);
      const lean = this.dashTimer > 0 ? 0.34 : this.grounded ? pose.lean : (this.vy < 0 ? 0.14 : 0.24);
      const lumbarX = Math.sin(lean * 0.85) * 12;
      const lumbarY = hipY - Math.cos(lean * 0.85) * 12;
      const ribX = lumbarX + Math.sin(lean * 1.15) * 12;
      const ribY = lumbarY - Math.cos(lean * 1.15) * 12;
      const shX = ribX + Math.sin(lean) * 7;
      const shY = ribY - Math.cos(lean) * 7;
      const neckX = shX + Math.sin(lean * 1.2) * 5;
      const neckY = shY - Math.cos(lean * 1.2) * 5;
      const headX = neckX + Math.sin(lean * 0.4) * 5;
      const headY = neckY - Math.cos(lean * 0.4) * 5.6;

      this.eyeWorldX = this.x + (headX + 4.1) * this.squashX;
      this.eyeWorldY = this.y + (headY - 1.4) * this.squashY;

      for (let i = this.eyeTrail.length - 1; i >= 0; i--) {
        this.eyeTrail[i].age += dt;
        this.eyeTrail[i].y -= 6 * dt;
        if (this.eyeTrail[i].age > 0.15) {
          this.eyeTrail.splice(i, 1);
        }
      }
      this.eyeTrail.unshift({ x: this.eyeWorldX, y: this.eyeWorldY, age: 0 });
      if (this.eyeTrail.length > 10) this.eyeTrail.pop();
    }

    // =========================================================================
    // ANATOMICAL BEZIER RENDERING HELPERS
    // =========================================================================
    _drawAnatomicalSeg(ctx, x1, y1, x2, y2, w1F, w1B, w2F, w2B, bPos, bF, bB, fill, rimCol) {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = dy / len;
      const ny = -dx / len;
      const mx = x1 + dx * bPos;
      const my = y1 + dy * bPos;

      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(x1 + nx * w1F, y1 + ny * w1F);
      ctx.quadraticCurveTo(mx + nx * bF, my + ny * bF, x2 + nx * w2F, y2 + ny * w2F);
      ctx.lineTo(x2 - nx * w2B, y2 - ny * w2B);
      ctx.quadraticCurveTo(mx - nx * bB, my - ny * bB, x1 - nx * w1B, y1 - ny * w1B);
      ctx.closePath();
      ctx.fill();

      if (rimCol) {
        ctx.strokeStyle = rimCol;
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.moveTo(x1 + nx * w1F, y1 + ny * w1F);
        ctx.quadraticCurveTo(mx + nx * bF, my + ny * bF, x2 + nx * w2F, y2 + ny * w2F);
        ctx.stroke();
      }
    }

    _drawClothWave(ctx, ax, ay, len, baseW, angleBase, wavePhase, waveAmp, colA, colB, rimCol) {
      const segs = 6;
      const top = [], bot = [];
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const wave = Math.sin(wavePhase - t * 2.9) * waveAmp * t * t;
        const droop = t * t * 7.5;
        const cx = ax + Math.cos(angleBase) * (len * t);
        const cy = ay + Math.sin(angleBase) * (len * t) + wave + droop;
        const half = baseW * (1 - t * 0.56) * 0.5;
        top.push({ x: cx, y: cy - half });
        bot.push({ x: cx, y: cy + half });
      }
      const grad = ctx.createLinearGradient(ax, ay, top[segs].x, bot[segs].y);
      grad.addColorStop(0, colA);
      grad.addColorStop(1, colB);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(top[0].x, top[0].y);
      for (let i = 1; i <= segs; i++) ctx.lineTo(top[i].x, top[i].y);
      for (let i = segs; i >= 0; i--) ctx.lineTo(bot[i].x, bot[i].y);
      ctx.closePath();
      ctx.fill();

      if (rimCol) {
        ctx.strokeStyle = rimCol;
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.moveTo(top[0].x, top[0].y);
        for (let i = 1; i <= segs; i++) ctx.lineTo(top[i].x, top[i].y);
        ctx.stroke();
      }
    }

    draw(ctx, cameraX, lightPct, time) {
      // 1. Dash afterimage silhouettes
      for (let i = 0; i < this.afterimages.length; i++) {
        const a = this.afterimages[i];
        const alpha = (a.life / a.maxLife) * 0.26;
        ctx.save();
        ctx.globalAlpha = alpha;
        this._drawHumanFigure(ctx, a.x - cameraX, a.y, a.cycleT, lightPct, time, true);
        ctx.restore();
      }

      // 2. Main Biomechanical Human Silhouette & Detailed Darker Field Coat
      this._drawHumanFigure(ctx, this.x - cameraX, this.y, this.cycleT, lightPct, time, false);

      // 3. Whisper-faint subtle eye wisp (world-space)
      if (!this.blinking && this.alive) {
        this.drawEyeOverlay(ctx, cameraX, lightPct);
      }
    }

    // Also called above the darkness mask in pitch-black sections so the faint eye slit aligns 100%
    drawEyeOverlay(ctx, cameraX, lightPct = 0.5) {
      if (this.blinking || !this.alive) return;
      const sx = this.eyeWorldX - cameraX;
      const sy = this.eyeWorldY;
      const dashBoost = this.dashTimer > 0 ? 1.45 : 1.0;

      ctx.save();
      ctx.lineCap = 'round';
      // Whisper-faint trailing wisp (short, delicate, never blinding!)
      for (let i = 0; i < this.eyeTrail.length - 1; i++) {
        const p0 = this.eyeTrail[i];
        const p1 = this.eyeTrail[i + 1];
        const t = Math.max(0, 1 - p0.age / 0.15);
        ctx.strokeStyle = `rgba(205, 228, 250, ${t * t * 0.24 * dashBoost})`;
        ctx.lineWidth = 1.05 * t + 0.18;
        ctx.beginPath();
        ctx.moveTo(p0.x - cameraX, p0.y);
        ctx.lineTo(p1.x - cameraX, p1.y);
        ctx.stroke();
      }

      // Subtle narrow eye glint
      ctx.fillStyle = `rgba(222, 236, 252, ${0.72 + (1 - lightPct) * 0.16})`;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 1.2, 0.58, -0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _drawHumanFigure(ctx, sx, sy, cycleT, lightPct, time, isGhost) {
      const grounded = this.grounded;
      const dashing = this.dashTimer > 0;
      const pose = sampleRunPose(cycleT);

      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(this.squashX, this.squashY);

      // Realistic grounded human proportions (~92px tall)
      const hipX = 0;
      const hipY = -44 + (grounded ? pose.hipDrop * 0.9 : 0);
      const lean = dashing ? 0.34 : grounded ? pose.lean : (this.vy < 0 ? 0.14 : 0.24);

      const lumbarX = hipX + Math.sin(lean * 0.85) * 12;
      const lumbarY = hipY - Math.cos(lean * 0.85) * 12;
      const ribX = lumbarX + Math.sin(lean * 1.15) * 12;
      const ribY = lumbarY - Math.cos(lean * 1.15) * 12;
      const shX = ribX + Math.sin(lean) * 7;
      const shY = ribY - Math.cos(lean) * 7;
      const neckX = shX + Math.sin(lean * 1.2) * 5;
      const neckY = shY - Math.cos(lean * 1.2) * 5;
      const headX = neckX + Math.sin(lean * 0.4) * 5;
      const headY = neckY - Math.cos(lean * 0.4) * 5.6;

      // Ground contact shadow when near ground
      if (!isGhost && grounded) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
        ctx.beginPath();
        ctx.ellipse(0, 1.5, 16, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      const coatAng = Math.PI - 0.14;
      const coatWave = time * 11.2;

      // 1. Rear Field Coat Skirt Panel (deep pitch-obsidian charcoal)
      if (!isGhost) {
        this._drawClothWave(
          ctx,
          lumbarX - 4,
          lumbarY + 5,
          dashing ? 54 : 44,
          17,
          coatAng + 0.17,
          coatWave,
          dashing ? 8 : 5.5,
          '#090b10',
          '#020306',
          'rgba(120, 142, 168, 0.13)'
        );
      }

      // 2. Sculpted Human Legs & Visible Laced Leather Field Boots (world-oriented sole + heel + toe-box!)
      const drawLeg = (thighA, kneeB, footWorldA, isBack) => {
        const tA = dashing
          ? (isBack ? -0.68 : 0.78)
          : grounded
          ? thighA
          : (this.vy < 0 ? (isBack ? -0.35 : 0.7) : (isBack ? -0.25 : 0.46));
        const kB = dashing
          ? 0.58
          : grounded
          ? kneeB
          : (this.vy < 0 ? (isBack ? 0.85 : 1.12) : (isBack ? 0.55 : 0.34));
        const fA = grounded ? footWorldA : (this.vy < 0 ? 0.35 : 0.15);

        const thighLen = 22.0;
        const shinLen = 20.5;

        const kx = hipX + Math.sin(tA) * thighLen;
        const ky = hipY + Math.cos(tA) * thighLen;
        const shinAng = tA - kB;
        const ax = kx + Math.sin(shinAng) * shinLen;
        const ay = ky + Math.cos(shinAng) * shinLen;

        const trouserCol = isGhost ? '#f7c768' : (isBack ? '#030407' : '#080b10');
        const bootLeather = isGhost ? '#f7c768' : (isBack ? '#0c0a08' : '#181410');
        const rimCol = isGhost || isBack ? null : 'rgba(138, 156, 178, 0.18)';

        // Thigh + knee joint + tall dark-leather field boot calf shaft
        this._drawAnatomicalSeg(ctx, hipX, hipY, kx, ky, 4.1, 4.5, 2.8, 2.5, 0.42, 4.6, 4.1, trouserCol, rimCol);
        ctx.fillStyle = trouserCol;
        ctx.beginPath();
        ctx.arc(kx, ky, 2.7, 0, Math.PI * 2);
        ctx.fill();

        // Calf & tall leather boot shaft (weathered dark umber-obsidian leather so boots read clearly!)
        const cuffT = 0.24;
        const cx = kx + (ax - kx) * cuffT;
        const cy = ky + (ay - ky) * cuffT;
        this._drawAnatomicalSeg(ctx, kx, ky, cx, cy, 2.6, 2.5, 2.7, 2.7, 0.5, 2.7, 2.7, trouserCol, null);
        this._drawAnatomicalSeg(ctx, cx, cy, ax, ay, 2.8, 2.9, 1.75, 1.85, 0.25, 2.8, 3.8, bootLeather, isGhost || isBack ? null : 'rgba(175, 152, 120, 0.26)');

        // Boot top buckle strap & tarnished eyelet lacing
        if (!isGhost) {
          ctx.strokeStyle = isBack ? 'rgba(110, 96, 76, 0.25)' : 'rgba(178, 152, 114, 0.42)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(cx - 2.8, cy);
          ctx.lineTo(cx + 2.8, cy + 0.5);
          ctx.stroke();

          if (!isBack) {
            ctx.strokeStyle = 'rgba(190, 165, 125, 0.45)';
            ctx.lineWidth = 0.75;
            for (let f = 0.42; f <= 0.80; f += 0.19) {
              const lx = kx + (ax - kx) * f;
              const ly = ky + (ay - ky) * f;
              ctx.beginPath();
              ctx.moveTo(lx - 1.3, ly);
              ctx.lineTo(lx + 1.6, ly + 0.4);
              ctx.stroke();
            }
          }
        }

        // Sculpted World-Space Leather Field Boot (Heel, Sturdy Sole, Arched Instep & Toe-Box!)
        // footWorldA = 0 -> flat horizontal sole pointing +X!
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(fA);

        // Main boot vamp, heel counter & rounded toe box
        ctx.fillStyle = bootLeather;
        ctx.beginPath();
        ctx.moveTo(-2.4, -1.5);       // back ankle
        ctx.lineTo(1.8, -1.6);        // front ankle/instep
        ctx.quadraticCurveTo(5.8, -0.8, 9.6, 1.2); // sloped vamp into toe box
        ctx.quadraticCurveTo(10.6, 2.2, 9.8, 3.3); // rounded boot toe
        ctx.lineTo(2.4, 3.3);         // ball of sole
        ctx.lineTo(1.5, 2.6);         // arch cut-in
        ctx.lineTo(0.4, 3.4);         // front of chunky boot heel
        ctx.lineTo(-2.9, 3.4);        // back of heel
        ctx.closePath();
        ctx.fill();

        if (!isGhost) {
          // Subtle wet-leather rim sheen along top of boot vamp & toe cap (makes boots clearly readable!)
          ctx.strokeStyle = isBack ? 'rgba(135, 122, 102, 0.24)' : 'rgba(195, 174, 142, 0.44)';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(1.6, -1.2);
          ctx.quadraticCurveTo(5.6, -0.5, 9.5, 1.3);
          ctx.stroke();

          // Distinct sturdy muddy-rubber sole strip along bottom
          ctx.strokeStyle = isBack ? 'rgba(65, 58, 48, 0.4)' : 'rgba(115, 102, 84, 0.55)';
          ctx.lineWidth = 1.05;
          ctx.beginPath();
          ctx.moveTo(-2.8, 3.2);
          ctx.lineTo(0.4, 3.2);
          ctx.moveTo(2.2, 3.1);
          ctx.lineTo(9.8, 3.1);
          ctx.stroke();
        }
        ctx.restore();
      };

      // Back Leg (Left)
      drawLeg(pose.lT, pose.lK, pose.lF, true);

      // 3. Rear Arm (bent elbow counter-swing) & Swinging Glass Firefly Jar
      if (!isGhost) {
        const bUpperA = -0.34 - Math.sin(cycleT * Math.PI * 2) * 0.4;
        const bElbowBend = 0.64 + Math.max(0, -bUpperA) * 0.42;
        const bElbX = shX - 1 + Math.sin(bUpperA) * 13.5;
        const bElbY = shY + 2 + Math.cos(bUpperA) * 13.5;
        const bForeA = bUpperA + bElbowBend;
        const bHandX = bElbX + Math.sin(bForeA) * 12.5;
        const bHandY = bElbY + Math.cos(bForeA) * 12.5;

        this._drawAnatomicalSeg(ctx, shX - 1, shY + 2, bElbX, bElbY, 2.5, 2.3, 1.9, 1.8, 0.45, 2.6, 2.3, '#05070b', null);
        this._drawAnatomicalSeg(ctx, bElbX, bElbY, bHandX, bHandY, 1.9, 1.8, 1.25, 1.15, 0.32, 2.1, 1.8, '#030408', null);

        // Swinging Glass Firefly Jar
        const jarLen = 13.5;
        const jx = bHandX + Math.sin(this.jarAngle) * jarLen;
        const jy = bHandY + Math.cos(this.jarAngle) * jarLen;

        // Track accurate world jar position for darkness cutout & zip-in fireflies!
        this.jarWorldX = this.x + jx * this.squashX;
        this.jarWorldY = this.y + jy * this.squashY;

        if (lightPct > 0.02) {
          const haloR = 18 + lightPct * 26;
          const hg = ctx.createRadialGradient(jx, jy, 2, jx, jy, haloR);
          hg.addColorStop(0, `rgba(255, 224, 130, ${0.52 + lightPct * 0.38})`);
          hg.addColorStop(0.45, `rgba(244, 175, 65, ${0.18 + lightPct * 0.2})`);
          hg.addColorStop(1, 'rgba(244, 175, 65, 0)');
          ctx.fillStyle = hg;
          ctx.beginPath();
          ctx.arc(jx, jy, haloR, 0, Math.PI * 2);
          ctx.fill();
        }

        // Wire bail
        ctx.strokeStyle = 'rgba(185, 195, 210, 0.45)';
        ctx.lineWidth = 1.05;
        ctx.beginPath();
        ctx.moveTo(bHandX, bHandY);
        ctx.lineTo(jx, jy - 6.2);
        ctx.stroke();

        // Glass jar body
        ctx.save();
        ctx.translate(jx, jy);
        ctx.rotate(-this.jarAngle * 0.65);
        ctx.fillStyle = `rgba(250, 206, 112, ${0.12 + lightPct * 0.34})`;
        ctx.strokeStyle = `rgba(235, 220, 185, ${0.34 + lightPct * 0.4})`;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.roundRect(-5.2, -6.8, 10.4, 13.6, 3.2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#05070b';
        ctx.fillRect(-4.0, -8.8, 8.0, 2.3);

        const activeCount = Math.ceil(lightPct * this.jarSwarm.length);
        for (let i = 0; i < activeCount; i++) {
          const fl = this.jarSwarm[i];
          const fx = Math.sin(fl.phase) * fl.rx * 0.7;
          const fy = Math.cos(fl.phase * 1.3) * fl.ry * 0.72;
          ctx.fillStyle = '#fff5c4';
          ctx.beginPath();
          ctx.arc(fx, fy, 1.25, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Front Leg (Right)
      drawLeg(pose.rT, pose.rK, pose.rF, false);

      // 4. DEEP OBSIDIAN-NOIR WEATHERED FIELD COAT TORSO
      const torsoFill = isGhost ? '#f7c768' : null;
      if (isGhost) {
        ctx.fillStyle = torsoFill;
      } else {
        const tg = ctx.createLinearGradient(shX - 7, shY, hipX + 6, hipY);
        tg.addColorStop(0, '#0f131b');
        tg.addColorStop(0.52, '#070a0f');
        tg.addColorStop(1, '#030407');
        ctx.fillStyle = tg;
      }
      ctx.beginPath();
      ctx.moveTo(shX - 5.0, shY - 1);
      ctx.quadraticCurveTo(ribX - 6.2, ribY, lumbarX - 4.0, lumbarY);
      ctx.quadraticCurveTo(hipX - 5.2, hipY - 2, hipX - 4.6, hipY + 5);
      ctx.lineTo(hipX + 4.6, hipY + 5);
      ctx.quadraticCurveTo(lumbarX + 3.8, lumbarY + 1, ribX + 5.2, ribY);
      ctx.quadraticCurveTo(shX + 5.4, shY + 2, shX + 3.6, shY - 2);
      ctx.closePath();
      ctx.fill();

      if (!isGhost) {
        // Layered Front Field-Coat Skirt (deep rain-soaked obsidian canvas)
        const skirtG = ctx.createLinearGradient(lumbarX - 6, lumbarY + 2, hipX + 5, hipY + 14);
        skirtG.addColorStop(0, '#0c1017');
        skirtG.addColorStop(1, '#04060a');
        ctx.fillStyle = skirtG;
        ctx.beginPath();
        ctx.moveTo(lumbarX - 4.8, lumbarY + 2.5);
        ctx.lineTo(lumbarX + 4.4, lumbarY + 2.0);
        ctx.lineTo(hipX + 5.0, hipY + 13);
        ctx.lineTo(hipX - 9.2, hipY + 14.5);
        ctx.closePath();
        ctx.fill();

        // Stitched coat hem & subtle pocket flap detail
        ctx.strokeStyle = `rgba(188, 152, 92, ${0.12 + lightPct * 0.14})`;
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(hipX - 8.4, hipY + 13.2);
        ctx.lineTo(hipX + 4.4, hipY + 11.8);
        ctx.stroke();

        ctx.fillStyle = '#070a0f';
        ctx.strokeStyle = 'rgba(115, 134, 158, 0.18)';
        ctx.lineWidth = 0.65;
        ctx.beginPath();
        ctx.roundRect(hipX - 2.2, hipY + 3.5, 5.2, 3.8, 0.8);
        ctx.fill();
        ctx.stroke();

        // Darkened Weathered Leather Cross-Chest Bandolier & Waist Belt with Dull Bronze Buckle + Side Pouch
        ctx.strokeStyle = '#16110d';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(shX - 3.6, shY + 1.5);
        ctx.lineTo(lumbarX + 3.8, lumbarY + 1.2);
        ctx.stroke();

        ctx.strokeStyle = '#1a130e';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(lumbarX - 4.8, lumbarY + 1.8);
        ctx.lineTo(lumbarX + 4.4, lumbarY + 1.4);
        ctx.stroke();

        // Tarnished bronze belt buckle
        ctx.fillStyle = '#7c6438';
        ctx.fillRect(lumbarX + 1.5, lumbarY + 0.3, 2.2, 2.2);

        // Hanging leather side pouch on belt
        ctx.fillStyle = '#100c09';
        ctx.strokeStyle = 'rgba(140, 118, 80, 0.24)';
        ctx.lineWidth = 0.65;
        ctx.beginPath();
        ctx.roundRect(lumbarX - 5.2, lumbarY + 2.8, 4.0, 5.2, 1.0);
        ctx.fill();
        ctx.stroke();

        // Deep Obsidian Shoulder Storm-Flap / Short Rain-Capelet + Collar Clasp
        const flapG = ctx.createLinearGradient(shX - 9, shY - 2, ribX + 4, ribY + 6);
        flapG.addColorStop(0, '#141923');
        flapG.addColorStop(0.55, '#090c12');
        flapG.addColorStop(1, '#040609');
        ctx.fillStyle = flapG;
        ctx.beginPath();
        ctx.moveTo(shX + 5.2, shY - 0.8);
        ctx.quadraticCurveTo(ribX + 3.5, ribY + 2.2, ribX - 3.8, ribY + 2.6);
        ctx.lineTo(shX - 9.8, shY + 8.5);
        ctx.quadraticCurveTo(shX - 8.2, shY - 3.0, shX + 5.2, shY - 0.8);
        ctx.closePath();
        ctx.fill();

        // Collar clasp glint & subtle moonlight coat lapel edge
        ctx.fillStyle = 'rgba(162, 148, 118, 0.56)';
        ctx.beginPath();
        ctx.arc(shX + 3.8, shY + 0.8, 0.9, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(145, 168, 194, 0.21)';
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.moveTo(shX + 5.0, shY);
        ctx.lineTo(ribX + 5.2, ribY);
        ctx.lineTo(lumbarX + 4.3, lumbarY + 1.8);
        ctx.lineTo(hipX + 5.0, hipY + 13);
        ctx.stroke();
      }

      // 5. Realistic Neck, Dark Soot-Stained Face Bandages & Pitch-Dark Draped Hood
      this._drawAnatomicalSeg(ctx, shX, shY, headX - 0.7, headY + 3.2, 2.4, 2.4, 2.0, 2.0, 0.5, 2.2, 2.2, isGhost ? '#f7c768' : '#080b10', null);

      if (!isGhost) {
        // Loose frayed dark bandage end fluttering subtly behind hood
        this._drawClothWave(ctx, headX - 4.8, headY + 3.6, 16, 1.8, coatAng - 0.08, coatWave + 1.4, 3.2, '#303742', 'rgba(42, 49, 60, 0.05)', null);

        // Sculpted human cranial profile (brow, subtle nose bridge, chin)
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(headX + 4.6, headY - 3.2);
        ctx.lineTo(headX + 5.0, headY - 1.1);
        ctx.lineTo(headX + 5.9, headY + 0.7);
        ctx.lineTo(headX + 4.8, headY + 4.4);
        ctx.quadraticCurveTo(headX + 1.4, headY + 6.0, headX - 2.3, headY + 4.8);
        ctx.quadraticCurveTo(headX - 6.2, headY + 1.8, headX - 5.5, headY - 2.8);
        ctx.quadraticCurveTo(headX - 2.8, headY - 7.2, headX + 2.3, headY - 6.5);
        ctx.closePath();
        ctx.fillStyle = '#020306';
        ctx.fill();
        ctx.clip();

        // Deep soot-darkened damp linen bandages wrapping lower face & brow
        const wrap = (yOff, ang, h, c1, c2) => {
          ctx.save();
          ctx.translate(headX + 1.8, headY + yOff);
          ctx.rotate(ang);
          const g = ctx.createLinearGradient(-6, 0, 6, 0);
          g.addColorStop(0, c2);
          g.addColorStop(0.65, c1);
          g.addColorStop(1, c2);
          ctx.fillStyle = g;
          ctx.fillRect(-8, -h * 0.5, 16, h);
          ctx.strokeStyle = 'rgba(135, 150, 170, 0.19)';
          ctx.lineWidth = 0.45;
          ctx.beginPath(); ctx.moveTo(-8, -h * 0.5); ctx.lineTo(8, -h * 0.5); ctx.stroke();
          ctx.strokeStyle = 'rgba(2, 3, 6, 0.75)';
          ctx.beginPath(); ctx.moveTo(-8, h * 0.5); ctx.lineTo(8, h * 0.5); ctx.stroke();
          ctx.restore();
        };
        wrap(4.0, -0.14, 2.3, '#2b313c', '#151920');
        wrap(2.1, 0.11, 2.2, '#363e4b', '#1c212a');
        wrap(0.6, -0.07, 1.9, '#2e3541', '#181c24');
        wrap(-3.9, 0.08, 2.4, '#323946', '#1a1f28');

        // Recessed shadow eye opening slit
        ctx.fillStyle = '#010204';
        ctx.fillRect(headX - 3, headY - 2.5, 11, 2.1);
        ctx.restore();

        // Two small subtle eye openings
        if (!this.blinking) {
          ctx.fillStyle = 'rgba(218, 232, 248, 0.76)';
          ctx.beginPath();
          ctx.ellipse(headX + 4.1, headY - 1.4, 1.1, 0.54, -0.12, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(182, 202, 224, 0.48)';
          ctx.beginPath();
          ctx.ellipse(headX + 1.9, headY - 1.5, 0.75, 0.46, -0.08, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Pitch-Obsidian Draped Cloth Hood with Subtle Cowl Seam Fold
      if (isGhost) {
        ctx.fillStyle = '#f7c768';
      } else {
        const hGrad = ctx.createLinearGradient(headX - 11, headY - 10, headX + 6, shY + 2);
        hGrad.addColorStop(0, '#181e28');
        hGrad.addColorStop(0.45, '#0b0e14');
        hGrad.addColorStop(1, '#040609');
        ctx.fillStyle = hGrad;
      }
      ctx.beginPath();
      ctx.moveTo(headX + 6.4, headY - 3.4);
      ctx.quadraticCurveTo(headX + 3.0, headY - 9.6, headX - 3.3, headY - 8.9);
      ctx.quadraticCurveTo(headX - 10.0, headY - 7.4, headX - 11.2, headY - 1.8);
      ctx.quadraticCurveTo(headX - 9.8, headY + 3.4, shX - 7.4, shY + 2.0);
      ctx.lineTo(shX - 1.0, shY + 1.4);
      ctx.quadraticCurveTo(headX - 3.0, headY + 2.3, headX + 0.3, headY - 4.9);
      ctx.quadraticCurveTo(headX + 3.8, headY - 5.3, headX + 6.4, headY - 3.4);
      ctx.closePath();
      ctx.fill();

      if (!isGhost) {
        // Subtle moonlight hood ridge & deep fold crease
        ctx.strokeStyle = 'rgba(155, 178, 204, 0.26)';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(headX + 6.2, headY - 3.4);
        ctx.quadraticCurveTo(headX + 3.0, headY - 9.4, headX - 3.3, headY - 8.7);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(2, 3, 6, 0.8)';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(headX - 2.6, headY - 7.8);
        ctx.quadraticCurveTo(headX - 6.8, headY - 2.8, shX - 5.2, shY + 1.2);
        ctx.stroke();
      }

      // 6. Front Arm (anatomical bent running arm + cuffed sleeve & glove) & Long-Handled Firefly Net
      if (!isGhost) {
        this._drawNetAndFrontArm(ctx, shX, shY, cycleT, lightPct, time);
      }

      ctx.restore();
    }

    _drawNetAndFrontArm(ctx, shX, shY, cycleT, lightPct, time) {
      // Smoothstep & lerp helpers for zero-snap start/end transitions
      const smooth = (t) => {
        const c = Math.max(0, Math.min(1, t));
        return c * c * (3 - 2 * c);
      };
      const lerp = (a, b, t) => a + (b - a) * t;

      // Natural resting carry pose (continuous running arm swing)
      const armSwing = Math.sin(cycleT * Math.PI * 2);
      const restUpperA = 0.16 + armSwing * 0.34;
      const restForeA = restUpperA + 1.02;
      const restPoleA = -0.44 + armSwing * 0.07;

      let fUpperA = restUpperA;
      let fForeA = restForeA;
      let poleAngle = restPoleA;
      let activeSweepAlpha = 0;
      let sweepProgress = 0;

      if (this.netAnimTimer > 0) {
        const p = 1 - this.netAnimTimer / this.netAnimDuration; // 0 -> 1 smoothly

        // 3-phase realistic human swing:
        // Phase 1 (0.00 -> 0.16): smooth anticipation wind-up from carry pose
        // Phase 2 (0.16 -> 0.58): crisp forward whip sweep through catch arc
        // Phase 3 (0.58 -> 1.00): natural follow-through deceleration & silky ease-back into carry pose!
        const windUpperA = -1.15;
        const windForeA = -0.75;
        const windPoleA = -1.52;

        const endUpperA = 1.02;
        const endForeA = 1.18;
        const endPoleA = 0.68;

        if (p < 0.16) {
          const t = smooth(p / 0.16);
          fUpperA = lerp(restUpperA, windUpperA, t);
          fForeA = lerp(restForeA, windForeA, t);
          poleAngle = lerp(restPoleA, windPoleA, t);
        } else if (p < 0.58) {
          const raw = (p - 0.16) / 0.42;
          // Fast whip acceleration with gentle cushioned arrival
          const t = raw < 0.5
            ? 2 * raw * raw
            : 1 - Math.pow(-2 * raw + 2, 2.2) / 2;
          fUpperA = lerp(windUpperA, endUpperA, t);
          fForeA = lerp(windForeA, endForeA, t);
          poleAngle = lerp(windPoleA, endPoleA, t);
          sweepProgress = t;
          activeSweepAlpha = Math.sin(raw * Math.PI);
        } else {
          // Gentle follow-through settle -> smooth return to live running carry pose (ZERO snap!)
          const raw = (p - 0.58) / 0.42;
          const settle = Math.sin(Math.min(1, raw * 2.2) * Math.PI) * 0.08;
          const t = smooth(raw);
          fUpperA = lerp(endUpperA + settle, restUpperA, t);
          fForeA = lerp(endForeA + settle * 1.2, restForeA, t);
          poleAngle = lerp(endPoleA + settle * 1.4, restPoleA, t);
        }
      }

      const fElbX = shX + 1.4 + Math.sin(fUpperA) * 13.5;
      const fElbY = shY + 2.0 + Math.cos(fUpperA) * 13.5;
      const fHandX = fElbX + Math.sin(fForeA) * 12.5;
      const fHandY = fElbY + Math.cos(fForeA) * 12.5;

      // Subtle, realistic luminous silk trail during the active forward sweep ONLY
      if (activeSweepAlpha > 0.02) {
        ctx.save();
        const arcOriginX = fHandX;
        const arcOriginY = fHandY;
        const trailSpan = 0.95 * Math.min(1, sweepProgress * 1.8);
        const startAng = poleAngle - trailSpan;
        const endAng = poleAngle;
        const smearAlpha = activeSweepAlpha * 0.52;

        const smearGrad = ctx.createRadialGradient(arcOriginX, arcOriginY, 18, arcOriginX, arcOriginY, 45);
        smearGrad.addColorStop(0, 'rgba(255, 235, 175, 0)');
        smearGrad.addColorStop(0.58, `rgba(255, 224, 140, ${smearAlpha * 0.4})`);
        smearGrad.addColorStop(0.9, `rgba(255, 248, 220, ${smearAlpha})`);
        smearGrad.addColorStop(1, 'rgba(255, 248, 220, 0)');

        ctx.fillStyle = smearGrad;
        ctx.beginPath();
        ctx.moveTo(arcOriginX, arcOriginY);
        ctx.arc(arcOriginX, arcOriginY, 45, startAng, endAng);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = `rgba(255, 246, 210, ${smearAlpha * 0.82})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(arcOriginX, arcOriginY, 39, startAng + 0.1, endAng);
        ctx.stroke();
        ctx.restore();
      }

      // Upper sleeve & cuffed dark forearm gauntlet
      this._drawAnatomicalSeg(ctx, shX + 1.4, shY + 2.0, fElbX, fElbY, 2.6, 2.3, 1.95, 1.8, 0.42, 2.7, 2.3, '#0a0d14', 'rgba(140,162,188,0.15)');
      this._drawAnatomicalSeg(ctx, fElbX, fElbY, fHandX, fHandY, 1.95, 1.8, 1.3, 1.2, 0.3, 2.2, 1.9, '#05070b', 'rgba(135,156,182,0.12)');

      // Wrist cuff wrap & gloved hand
      const cuffX = fElbX + (fHandX - fElbX) * 0.72;
      const cuffY = fElbY + (fHandY - fElbY) * 0.72;
      ctx.strokeStyle = 'rgba(135, 118, 90, 0.34)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(cuffX - 1.4, cuffY - 1.1);
      ctx.lineTo(cuffX + 1.4, cuffY + 1.1);
      ctx.stroke();

      // Realistic One-Handed Antique Forest Firefly Net (with true gravity + wind hanging bag!)
      const poleLen = 26;
      const hoopLen = 14.5;
      const pCos = Math.cos(poleAngle);
      const pSin = Math.sin(poleAngle);
      const buttX = fHandX - pCos * 7.5;
      const buttY = fHandY - pSin * 7.5;
      const ferX = fHandX + pCos * poleLen;
      const ferY = fHandY + pSin * poleLen;
      const hoopFarX = ferX + pCos * hoopLen;
      const hoopFarY = ferY + pSin * hoopLen;
      const hoopMidX = (ferX + hoopFarX) * 0.5;
      const hoopMidY = (ferY + hoopFarY) * 0.5;
      const isLitSwing = activeSweepAlpha > 0.15;

      // Step 2D gravity + running headwind + swing-inertia physics on the weighted silk bag tip!
      const dt = Math.min(0.033, Math.max(0.004, this.lastDt || 0.016));
      const hoopVx = (hoopMidX - this.netHoopPrevX) / dt;
      const hoopVy = (hoopMidY - this.netHoopPrevY) / dt;
      this.netHoopPrevX = hoopMidX;
      this.netHoopPrevY = hoopMidY;

      // Real physical forces on the hanging silk net bag:
      // 1) Gravity pulls DOWN (+Y)
      // 2) Running airspeed pushes BACKWARD (-X) and vertical jump/fall airflow pushes opposite vy
      // 3) Swinging the hoop creates aerodynamic drag pulling the bag opposite hoop velocity
      const gravY = 580;
      const airX = -this.vx * 0.92 - hoopVx * 0.45;
      const airY = -this.vy * 0.38 - hoopVy * 0.45;
      const flutterY = Math.sin(time * 10.5) * 45;

      this.bagVelX = (this.bagVelX + airX * dt) * Math.pow(0.035, dt);
      this.bagVelY = (this.bagVelY + (gravY + airY + flutterY) * dt) * Math.pow(0.035, dt);
      this.bagTipX += this.bagVelX * dt;
      this.bagTipY += this.bagVelY * dt;

      // Inextensible silk bag length constraint anchored to hoop center
      const bagLen = 16.0;
      const bdx = this.bagTipX - hoopMidX;
      const bdy = this.bagTipY - hoopMidY;
      const bDist = Math.hypot(bdx, bdy) || 0.001;
      if (bDist > bagLen || bDist < bagLen * 0.72) {
        const targetD = bDist > bagLen ? bagLen : bagLen * 0.72;
        this.bagTipX = hoopMidX + (bdx / bDist) * targetD;
        this.bagTipY = hoopMidY + (bdy / bDist) * targetD;
      }

      // Slender dark carved wood shaft
      ctx.strokeStyle = '#040609';
      ctx.lineWidth = 1.85;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(buttX, buttY);
      ctx.lineTo(ferX, ferY);
      ctx.stroke();

      // Subtle moonlight sheen along shaft
      ctx.strokeStyle = `rgba(165, 182, 202, ${0.18 + activeSweepAlpha * 0.25})`;
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.moveTo(fHandX, fHandY);
      ctx.lineTo(ferX, ferY);
      ctx.stroke();

      // Wrapped leather grip + tarnished brass butt cap & mounting ferrule
      ctx.strokeStyle = '#261d15';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(fHandX - pCos * 3.8, fHandY - pSin * 3.8);
      ctx.lineTo(fHandX + pCos * 4.5, fHandY + pSin * 4.5);
      ctx.stroke();

      ctx.fillStyle = '#826a3d';
      ctx.beginPath();
      ctx.arc(buttX, buttY, 1.35, 0, Math.PI * 2);
      ctx.fill();

      // Antique brass mounting ferrule where wood shaft meets horizontal iron hoop
      ctx.strokeStyle = '#8d7343';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(ferX - pCos * 2.8, ferY - pSin * 2.8);
      ctx.lineTo(ferX + pCos * 1.2, ferY + pSin * 1.2);
      ctx.stroke();

      // Back half of elliptical iron/brass hoop (drawn BEHIND hanging silk bag)
      ctx.save();
      ctx.translate(hoopMidX, hoopMidY);
      ctx.rotate(poleAngle);
      ctx.strokeStyle = '#070a0f';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.ellipse(0, 0, hoopLen * 0.5, 3.0, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = isLitSwing ? 'rgba(255, 240, 195, 0.8)' : 'rgba(170, 154, 120, 0.65)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.ellipse(0, 0, hoopLen * 0.5, 2.8, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Hanging Gossamer Silk Bag (drapes smoothly from hoopNear & hoopFar down to gravity-driven bagTip!)
      const tipX = this.bagTipX;
      const tipY = this.bagTipY;
      const bagAngle = Math.atan2(tipY - hoopMidY, tipX - hoopMidX);
      // Soft natural fabric curve control points sagging gently between hoop rim and weighted tip
      const ctrlNearX = ferX * 0.48 + tipX * 0.52 - 1.5;
      const ctrlNearY = ferY * 0.42 + tipY * 0.58 + 2.2;
      const ctrlFarX = hoopFarX * 0.48 + tipX * 0.52 + 1.5;
      const ctrlFarY = hoopFarY * 0.42 + tipY * 0.58 + 2.2;

      const traceBag = () => {
        ctx.beginPath();
        ctx.moveTo(ferX, ferY);
        ctx.quadraticCurveTo(ctrlNearX, ctrlNearY, tipX, tipY);
        ctx.quadraticCurveTo(ctrlFarX, ctrlFarY, hoopFarX, hoopFarY);
        ctx.closePath();
      };

      const bagGrad = ctx.createLinearGradient(hoopMidX, hoopMidY, tipX, tipY);
      if (isLitSwing) {
        bagGrad.addColorStop(0, `rgba(255, 236, 180, ${0.15 + activeSweepAlpha * 0.16})`);
        bagGrad.addColorStop(1, 'rgba(255, 215, 130, 0.06)');
      } else {
        bagGrad.addColorStop(0, `rgba(145, 170, 198, ${0.14 + lightPct * 0.07})`);
        bagGrad.addColorStop(1, 'rgba(65, 82, 104, 0.05)');
      }
      traceBag();
      ctx.fillStyle = bagGrad;
      ctx.fill();

      // Clipped fine diamond-lattice weave oriented along the hanging bag's actual drape!
      ctx.save();
      traceBag();
      ctx.clip();
      ctx.translate(hoopMidX, hoopMidY);
      ctx.rotate(bagAngle);
      ctx.strokeStyle = isLitSwing
        ? `rgba(255, 240, 196, ${0.28 + activeSweepAlpha * 0.2})`
        : `rgba(182, 204, 228, ${0.22 + lightPct * 0.1})`;
      ctx.lineWidth = 0.55;
      for (let m = -12; m <= 24; m += 3.2) {
        ctx.beginPath();
        ctx.moveTo(m, -12);
        ctx.lineTo(m + 10, 12);
        ctx.moveTo(m, 12);
        ctx.lineTo(m + 10, -12);
        ctx.stroke();
      }
      ctx.restore();

      // Bag contour + tiny weighted antique brass bead at bottom tip (gives real gravity weight!)
      traceBag();
      ctx.strokeStyle = isLitSwing
        ? `rgba(255, 238, 188, ${0.48 + activeSweepAlpha * 0.3})`
        : 'rgba(175, 196, 220, 0.42)';
      ctx.lineWidth = 0.9;
      ctx.stroke();

      ctx.fillStyle = isLitSwing ? '#ffe29c' : '#8f7545';
      ctx.beginPath();
      ctx.arc(tipX, tipY, 1.25, 0, Math.PI * 2);
      ctx.fill();

      // Subtle trailing tassel wisps blown backward by wind
      ctx.strokeStyle = isLitSwing ? 'rgba(255, 235, 175, 0.52)' : 'rgba(165, 185, 210, 0.32)';
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(tipX - 3.6, tipY + 1.4 + Math.sin(time * 12) * 1.1);
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(tipX - 2.8, tipY + 2.6 + Math.cos(time * 11) * 0.9);
      ctx.stroke();

      // Front half of wrought-iron & aged-brass hoop rim (drawn ON TOP of mesh attachment!)
      ctx.save();
      ctx.translate(hoopMidX, hoopMidY);
      ctx.rotate(poleAngle);
      ctx.strokeStyle = '#070a0f';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, hoopLen * 0.5, 3.0, 0, 0, Math.PI);
      ctx.stroke();
      ctx.strokeStyle = isLitSwing ? '#fff2c4' : 'rgba(195, 178, 142, 0.78)';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.ellipse(0, 0, hoopLen * 0.5, 2.8, 0, 0, Math.PI);
      ctx.stroke();
      ctx.restore();
    }
  }

  global.NoirRunner = NoirRunner;
})(window);
