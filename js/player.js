// Hollow Light — Articulated Silhouette Noir Runner, Physics Scarf, Glass Jar & Net
(function (global) {
  'use strict';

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
      this.height = 66;

      this.grounded = true;
      this.onPlatform = false;
      this.coyoteTimer = 0;
      this.jumpBuffer = 0;

      // Variable jump press duration state
      this.jumpHeld = false;
      this.jumpHoldTimer = 0;
      this.maxJumpHold = 0.26; // hold up to 0.26s for full-height leap (~184px peak)
      this.fastFalling = false;

      // Active Net Swing state
      this.netTimer = 0;        // > 0 during active swing
      this.netDuration = 0.26;
      this.netCooldown = 0;
      this.netSlowTimer = 0;
      this.netSmearPoints = [];

      // Flash-Dash state
      this.dashTimer = 0;
      this.dashCooldown = 0;
      this.afterimages = [];

      // Animation state
      this.runPhase = 0;
      this.lastStepHalf = 0;
      this.squashX = 1;
      this.squashY = 1;
      this.blinkTimer = 2.5;
      this.blinking = false;
      this.alive = true;
      this.fallingInPit = false;

      // Pendulum physics for swinging glass jar
      this.jarAngle = 0.2;
      this.jarAngVel = 0;
      this.jarSwarm = [];
      for (let i = 0; i < 9; i++) {
        this.jarSwarm.push({
          phase: Math.random() * Math.PI * 2,
          speed: 2.6 + Math.random() * 3.4,
          rx: 2 + Math.random() * 4.5,
          ry: 2.5 + Math.random() * 5
        });
      }

      // 8-node flowing noir scarf in world coordinates
      this.scarf = [];
      for (let i = 0; i < 8; i++) {
        this.scarf.push({ x: this.x - i * 8, y: this.y - 48 });
      }
    }

    pressJump() {
      this.jumpHeld = true;
      this.jumpBuffer = 0.13;
    }

    releaseJump() {
      this.jumpHeld = false;
      // Cut upward velocity cleanly when released early for crisp variable jump height
      if (this.vy < -280) {
        this.vy *= 0.56;
      }
    }

    triggerNet(audio) {
      if (!this.alive || this.netCooldown > 0) return false;
      this.netTimer = this.netDuration;
      this.netCooldown = 0.36;
      this.netSmearPoints = [];

      // Strategic tradeoff: grounded swings briefly trim momentum slightly;
      // mid-air swings give a tiny hang-time lift to snag high fireflies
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
      this.vy = Math.min(this.vy, 0) * 0.25; // flatten arc to soar over chasms
      this.squashX = 1.24;
      this.squashY = 0.82;
      if (audio) audio.playDash();
      return true;
    }

    getNetHitbox() {
      if (this.netTimer <= 0) return null;
      const progress = 1 - this.netTimer / this.netDuration;
      // Active catching arc covers sweep from progress 0.08 to 0.88
      if (progress < 0.06 || progress > 0.92) return null;

      // Wide sweeping crescent in front & above the runner
      const sweepAngle = -1.65 + progress * 2.55; // high overhead -> forward -> low front
      const reach = 76;
      const cx = this.x + 14 + Math.cos(sweepAngle) * reach * 0.86;
      const cy = this.y - 42 + Math.sin(sweepAngle) * reach * 0.92;
      return {
        cx,
        cy,
        radius: 56 // generous, gratifying catch hoop
      };
    }

    getJarWorldPos() {
      const hipX = this.x - 10;
      const hipY = this.y - 31;
      const len = 18;
      return {
        x: hipX + Math.sin(this.jarAngle) * len,
        y: hipY + Math.cos(this.jarAngle) * len
      };
    }

    update(dt, baseSpeed, audio, isOverPitFn, platforms, onStepDust) {
      if (!this.alive) {
        // Still allow tumble into pit if fell
        if (this.fallingInPit) {
          this.vy += 1750 * dt;
          this.y += this.vy * dt;
          this.x += this.vx * 0.35 * dt;
          this._updateScarf(dt);
        }
        return;
      }

      // Timers
      if (this.coyoteTimer > 0) this.coyoteTimer -= dt;
      if (this.jumpBuffer > 0) this.jumpBuffer -= dt;
      if (this.netTimer > 0) this.netTimer = Math.max(0, this.netTimer - dt);
      if (this.netCooldown > 0) this.netCooldown = Math.max(0, this.netCooldown - dt);
      if (this.netSlowTimer > 0) this.netSlowTimer = Math.max(0, this.netSlowTimer - dt);
      if (this.dashTimer > 0) this.dashTimer = Math.max(0, this.dashTimer - dt);
      if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);

      // Compute horizontal speed
      let targetSpeed = baseSpeed;
      if (this.dashTimer > 0) {
        targetSpeed = baseSpeed * 1.88;
      } else if (this.netSlowTimer > 0 && this.grounded) {
        targetSpeed = baseSpeed * 0.88;
      }
      this.vx += (targetSpeed - this.vx) * Math.min(1, dt * 11);

      // Execute buffered jump if grounded or within coyote window
      if (this.jumpBuffer > 0 && (this.grounded || this.coyoteTimer > 0)) {
        this.vy = -635; // crisp initial launch velocity
        this.grounded = false;
        this.onPlatform = false;
        this.coyoteTimer = 0;
        this.jumpBuffer = 0;
        this.jumpHoldTimer = this.maxJumpHold;
        this.squashX = 0.82;
        this.squashY = 1.24;
        if (audio) audio.playJump();
        if (onStepDust) onStepDust(this.x, this.y, 6);
      }

      // Variable jump press duration: holding jump sustains lower gravity up to maxJumpHold
      let gravity = 1920;
      if (this.dashTimer > 0) {
        gravity = 260;
      } else if (this.jumpHeld && this.jumpHoldTimer > 0 && this.vy < 0) {
        gravity = 820;
        this.jumpHoldTimer -= dt;
      } else if (this.netTimer > 0 && !this.grounded && this.vy > 0) {
        // Subtle air-hang while swinging net mid-air
        gravity = 1150;
      } else if (this.fastFalling && !this.grounded) {
        gravity = 3100;
      } else if (this.vy > 0) {
        // Slightly snappier descent for tight platforming feel
        gravity = 2240;
      }

      const prevY = this.y;
      this.x += this.vx * dt;
      this.vy += gravity * dt;
      if (this.vy > 1020) this.vy = 1020;
      this.y += this.vy * dt;

      // Ground & Platform Landing Resolution
      const wasGrounded = this.grounded;
      this.grounded = false;
      this.onPlatform = false;

      // 1. Check elevated one-way platforms (only when descending onto top)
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

      // 2. Check main road surface (only if NOT over a pit!)
      if (!this.grounded && prevY <= this.groundY + 14 && this.y >= this.groundY) {
        // Check edges slightly forgivingly (+/- 8px toe grip)
        const overPitCenter = isOverPitFn(this.x);
        const overPitBack = isOverPitFn(this.x - 8);
        const overPitFront = isOverPitFn(this.x + 8);
        if (!(overPitCenter && overPitBack && overPitFront)) {
          this.y = this.groundY;
          this.vy = 0;
          this.grounded = true;
        }
      }

      // Coyote window when walking off an edge without jumping
      if (wasGrounded && !this.grounded && this.vy >= 0) {
        this.coyoteTimer = 0.11;
      }

      // Landing juice
      if (!wasGrounded && this.grounded) {
        this.squashX = 1.2;
        this.squashY = 0.82;
        this.fastFalling = false;
        if (audio) audio.playLand(false);
        if (onStepDust) onStepDust(this.x, this.y, 7);
      }

      // Smooth spring back squash/stretch
      this.squashX += (1 - this.squashX) * Math.min(1, dt * 14);
      this.squashY += (1 - this.squashY) * Math.min(1, dt * 14);

      // Run cycle phase & footsteps
      if (this.grounded) {
        const prevPhase = this.runPhase;
        this.runPhase += (this.vx / 34) * dt;
        const halfNow = Math.floor(this.runPhase / Math.PI);
        const halfPrev = Math.floor(prevPhase / Math.PI);
        if (halfNow !== halfPrev) {
          if (audio) audio.playFootstep(this.onPlatform);
          if (onStepDust) onStepDust(this.x - 6, this.y, 3);
        }
      } else {
        // Gentle mid-air pose settle
        this.runPhase += dt * 2.2;
      }

      // Eye blink
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0) {
        if (!this.blinking) {
          this.blinking = true;
          this.blinkTimer = 0.11;
        } else {
          this.blinking = false;
          this.blinkTimer = 2.4 + Math.random() * 3.5;
        }
      }

      // Pendulum physics for glass jar
      const targetJarAngle = -0.32 - (this.vx / 900) + Math.max(-0.4, Math.min(0.4, this.vy / 1200));
      const springForce = (targetJarAngle - this.jarAngle) * 28;
      this.jarAngVel = (this.jarAngVel + springForce * dt) * Math.pow(0.18, dt);
      this.jarAngle += this.jarAngVel * dt;

      // Update internal jar firefly swarm orbits
      for (let i = 0; i < this.jarSwarm.length; i++) {
        this.jarSwarm[i].phase += this.jarSwarm[i].speed * dt;
      }

      // Dash afterimages
      if (this.dashTimer > 0) {
        this.afterimages.push({
          x: this.x,
          y: this.y,
          phase: this.runPhase,
          life: 0.22,
          maxLife: 0.22
        });
      }
      for (let i = this.afterimages.length - 1; i >= 0; i--) {
        this.afterimages[i].life -= dt;
        if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
      }

      // Scarf physics
      this._updateScarf(dt);
    }

    _updateScarf(dt) {
      const neckX = this.x + 2;
      const neckY = this.y - 47 * this.squashY;
      this.scarf[0].x = neckX;
      this.scarf[0].y = neckY;

      const segLen = 8.5;
      for (let i = 1; i < this.scarf.length; i++) {
        const prev = this.scarf[i - 1];
        const cur = this.scarf[i];
        // Wind drags scarf backward & adds fluttering wave
        const wave = Math.sin(this.runPhase * 1.8 - i * 0.75) * 48;
        cur.x -= this.vx * 0.42 * dt;
        cur.y += (wave - this.vy * 0.08) * dt;

        const dx = cur.x - prev.x;
        const dy = cur.y - prev.y;
        const dist = Math.hypot(dx, dy) || 0.001;
        cur.x = prev.x + (dx / dist) * segLen;
        cur.y = prev.y + (dy / dist) * segLen;
      }
    }

    draw(ctx, cameraX, lightPct, time) {
      // 1. Dash afterimage silhouettes
      for (let i = 0; i < this.afterimages.length; i++) {
        const a = this.afterimages[i];
        const alpha = (a.life / a.maxLife) * 0.32;
        ctx.save();
        ctx.globalAlpha = alpha;
        this._drawBody(ctx, a.x - cameraX, a.y, a.phase, lightPct, time, true);
        ctx.restore();
      }

      // 2. Flowing Scarf (drawn behind torso)
      this._drawScarf(ctx, cameraX, lightPct);

      // 3. Main Articulated Silhouette Body, Jar & Net
      this._drawBody(ctx, this.x - cameraX, this.y, this.runPhase, lightPct, time, false);
    }

    _drawScarf(ctx, cameraX, lightPct) {
      if (this.scarf.length < 2) return;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Dark obsidian scarf silhouette
      for (let i = 0; i < this.scarf.length - 1; i++) {
        const p0 = this.scarf[i];
        const p1 = this.scarf[i + 1];
        const width = 8.5 * (1 - i / (this.scarf.length + 1.5));
        ctx.strokeStyle = '#030508';
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(p0.x - cameraX, p0.y);
        ctx.lineTo(p1.x - cameraX, p1.y);
        ctx.stroke();
      }

      // Subtle rim glint along scarf top so runner reads even in deep darkness
      ctx.strokeStyle = `rgba(195, 218, 240, ${0.18 + lightPct * 0.16})`;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(this.scarf[0].x - cameraX, this.scarf[0].y - 3);
      for (let i = 1; i < this.scarf.length; i++) {
        ctx.lineTo(this.scarf[i].x - cameraX, this.scarf[i].y - 2);
      }
      ctx.stroke();
      ctx.restore();
    }

    _drawBody(ctx, sx, sy, phase, lightPct, time, isGhost) {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(this.squashX, this.squashY);

      const grounded = this.grounded;
      const dashing = this.dashTimer > 0;
      const bodyBob = grounded ? Math.abs(Math.sin(phase)) * -5.5 : 0;
      const lean = dashing ? 0.36 : grounded ? 0.17 : this.vy < 0 ? 0.08 : 0.22;

      const hipX = 0;
      const hipY = -28 + bodyBob;
      const shoulderX = hipX + Math.sin(lean) * 23;
      const shoulderY = hipY - Math.cos(lean) * 23;
      const headX = shoulderX + Math.sin(lean * 0.7) * 11;
      const headY = shoulderY - 10;

      const bodyColor = isGhost ? '#f7c768' : '#020407';
      ctx.fillStyle = bodyColor;
      ctx.strokeStyle = bodyColor;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // --- Articulated Legs (2-segment thigh + shin) ---
      const drawLeg = (legPhase, alpha) => {
        ctx.save();
        if (!isGhost) ctx.globalAlpha = alpha;
        let thighAng, kneeBend;
        if (dashing) {
          thighAng = legPhase > 0 ? 0.95 : -0.85;
          kneeBend = 0.55;
        } else if (grounded) {
          thighAng = Math.sin(legPhase) * 0.88;
          kneeBend = Math.max(0.08, Math.cos(legPhase - 0.55) * 0.95 + 0.42);
        } else if (this.vy < 0) {
          // Rising leap tuck
          thighAng = legPhase > 0 ? 0.72 : -0.45;
          kneeBend = legPhase > 0 ? 1.15 : 0.85;
        } else {
          // Falling reach
          thighAng = legPhase > 0 ? 0.42 : -0.35;
          kneeBend = 0.42;
        }

        const thighLen = 15.5;
        const shinLen = 15.5;
        const kneeX = hipX + Math.sin(thighAng) * thighLen;
        const kneeY = hipY + Math.cos(thighAng) * thighLen;
        const shinAng = thighAng - kneeBend;
        const footX = kneeX + Math.sin(shinAng) * shinLen;
        const footY = kneeY + Math.cos(shinAng) * shinLen;

        ctx.lineWidth = 6.2;
        ctx.beginPath();
        ctx.moveTo(hipX, hipY);
        ctx.lineTo(kneeX, kneeY);
        ctx.stroke();

        ctx.lineWidth = 4.8;
        ctx.beginPath();
        ctx.moveTo(kneeX, kneeY);
        ctx.lineTo(footX, footY);
        ctx.stroke();

        // Boot silhouette
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(footX, footY);
        ctx.lineTo(footX + 6.5, footY + 0.8);
        ctx.stroke();
        ctx.restore();
      };

      // Back leg
      drawLeg(phase + Math.PI, 0.9);

      // --- Rear Arm & Swinging Glass Firefly Jar ---
      if (!isGhost) {
        const backArmAng = grounded ? -0.45 - Math.sin(phase) * 0.42 : -0.65;
        const handX = shoulderX + Math.sin(backArmAng) * 18;
        const handY = shoulderY + Math.cos(backArmAng) * 18;

        ctx.strokeStyle = '#020407';
        ctx.lineWidth = 4.6;
        ctx.beginPath();
        ctx.moveTo(shoulderX - 2, shoulderY + 2);
        ctx.lineTo(handX, handY);
        ctx.stroke();

        // Swinging glass jar hanging from hand
        const jarLen = 13;
        const jx = handX + Math.sin(this.jarAngle) * jarLen;
        const jy = handY + Math.cos(this.jarAngle) * jarLen;

        // Wire bail handle
        ctx.strokeStyle = 'rgba(180, 195, 210, 0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(handX, handY);
        ctx.lineTo(jx, jy - 6);
        ctx.stroke();

        // Warm jar halo
        if (lightPct > 0.02) {
          const haloR = 16 + lightPct * 24;
          const hg = ctx.createRadialGradient(jx, jy, 2, jx, jy, haloR);
          hg.addColorStop(0, `rgba(255, 224, 130, ${0.5 + lightPct * 0.4})`);
          hg.addColorStop(0.45, `rgba(244, 175, 65, ${0.18 + lightPct * 0.2})`);
          hg.addColorStop(1, 'rgba(244, 175, 65, 0)');
          ctx.fillStyle = hg;
          ctx.beginPath();
          ctx.arc(jx, jy, haloR, 0, Math.PI * 2);
          ctx.fill();
        }

        // Translucent jar glass body
        ctx.save();
        ctx.translate(jx, jy);
        ctx.rotate(-this.jarAngle * 0.65);
        ctx.fillStyle = `rgba(250, 206, 112, ${0.12 + lightPct * 0.34})`;
        ctx.strokeStyle = `rgba(235, 220, 185, ${0.32 + lightPct * 0.38})`;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.roundRect(-5.5, -7, 11, 14, 3.5);
        ctx.fill();
        ctx.stroke();

        // Dark metal lid
        ctx.fillStyle = '#05080d';
        ctx.fillRect(-4.5, -9, 9, 2.5);

        // Tiny live buzzing golden fireflies inside the jar!
        const activeCount = Math.ceil(lightPct * this.jarSwarm.length);
        for (let i = 0; i < activeCount; i++) {
          const fl = this.jarSwarm[i];
          const fx = Math.sin(fl.phase) * fl.rx * 0.72;
          const fy = Math.cos(fl.phase * 1.3) * fl.ry * 0.75;
          ctx.fillStyle = '#fff5c4';
          ctx.beginPath();
          ctx.arc(fx, fy, 1.35, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // --- Front Leg ---
      drawLeg(phase, 1.0);

      // --- Torso & Flowing Noir Trench Coat / Cloak ---
      const coatBillow = grounded ? Math.sin(phase * 2) * 3.5 : -this.vy * 0.015;
      ctx.fillStyle = bodyColor;
      ctx.beginPath();
      ctx.moveTo(shoulderX - 7, shoulderY - 2);
      ctx.lineTo(shoulderX + 8, shoulderY);
      ctx.quadraticCurveTo(hipX + 11, hipY + 2, hipX + 6, hipY + 14);
      // Fluttering coat hem
      ctx.quadraticCurveTo(hipX - 6, hipY + 10, hipX - 22 - (dashing ? 10 : 0), hipY + 14 + coatBillow);
      ctx.quadraticCurveTo(hipX - 13, hipY - 4, shoulderX - 7, shoulderY - 2);
      ctx.closePath();
      ctx.fill();

      // --- Faceless Head & Nocturnal Wide-Brim Hat / Hood ---
      ctx.beginPath();
      ctx.arc(headX, headY, 9.2, 0, Math.PI * 2);
      ctx.fill();

      // Noir wide-brimmed traveler's hat (gives iconic silhouette!)
      ctx.save();
      ctx.translate(headX, headY - 4);
      ctx.rotate(lean * 0.45 - 0.08);
      // Brim
      ctx.beginPath();
      ctx.ellipse(1, 1, 16.5, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
      // Crown
      ctx.beginPath();
      ctx.moveTo(-9, 0);
      ctx.lineTo(-6.5, -10.5);
      ctx.quadraticCurveTo(0, -12.5, 6.5, -10);
      ctx.lineTo(9, 0);
      ctx.closePath();
      ctx.fill();

      // Subtle moonlight highlight along hat brim
      if (!isGhost) {
        ctx.strokeStyle = `rgba(185, 212, 240, ${0.22 + lightPct * 0.16})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(-13, 0.5);
        ctx.quadraticCurveTo(0, -1.5, 14, 0.8);
        ctx.stroke();
      }
      ctx.restore();

      // Tiny pale glowing eyes peeking beneath the brim (iconic Limbo-noir touch)
      if (!isGhost && !this.blinking) {
        const eyeH = dashing ? 1.5 : 2.3;
        ctx.fillStyle = '#edf5ff';
        ctx.shadowColor = 'rgba(215, 236, 255, 0.9)';
        ctx.shadowBlur = 7;
        ctx.beginPath();
        ctx.ellipse(headX + 4.8, headY - 0.5, 2.2, eyeH, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(headX + 0.6, headY - 0.3, 1.5, eyeH * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      // --- Front Arm & Long-Handled Firefly Net ---
      if (!isGhost) {
        this._drawNetAndFrontArm(ctx, shoulderX, shoulderY, phase, lightPct, time);
      }

      ctx.restore();
    }

    _drawNetAndFrontArm(ctx, shoulderX, shoulderY, phase, lightPct, time) {
      const swinging = this.netTimer > 0;
      let armAngle, poleAngle;

      if (swinging) {
        const p = 1 - this.netTimer / this.netDuration;
        // Ease-out fast whip sweep from overhead (-1.75) across front (+0.95)
        const eased = 1 - Math.pow(1 - p, 2.4);
        poleAngle = -1.85 + eased * 2.85;
        armAngle = poleAngle + 0.25;

        // Luminous white-gold crescent motion smear!
        ctx.save();
        const arcOriginX = shoulderX + 8;
        const arcOriginY = shoulderY + 4;
        const startAng = Math.max(-1.85, poleAngle - 1.25);
        const endAng = poleAngle;
        const smearAlpha = Math.sin(p * Math.PI) * 0.72;

        const smearGrad = ctx.createRadialGradient(arcOriginX, arcOriginY, 26, arcOriginX, arcOriginY, 78);
        smearGrad.addColorStop(0, 'rgba(255, 235, 175, 0)');
        smearGrad.addColorStop(0.55, `rgba(255, 224, 140, ${smearAlpha * 0.45})`);
        smearGrad.addColorStop(0.88, `rgba(255, 248, 220, ${smearAlpha})`);
        smearGrad.addColorStop(1, 'rgba(255, 248, 220, 0)');

        ctx.fillStyle = smearGrad;
        ctx.beginPath();
        ctx.moveTo(arcOriginX, arcOriginY);
        ctx.arc(arcOriginX, arcOriginY, 78, startAng, endAng);
        ctx.closePath();
        ctx.fill();

        // Crisp outer silk rim streak
        ctx.strokeStyle = `rgba(255, 246, 210, ${smearAlpha * 0.95})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(arcOriginX, arcOriginY, 68, startAng + 0.15, endAng);
        ctx.stroke();
        ctx.restore();
      } else {
        // Ready carry stance: net angled slightly upward-forward as you run
        const bob = Math.sin(phase) * 0.18;
        armAngle = 0.55 + bob;
        poleAngle = -0.52 + bob * 0.65;
      }

      const handX = shoulderX + Math.cos(armAngle) * 16;
      const handY = shoulderY + Math.sin(armAngle) * 16;

      // Front arm silhouette
      ctx.strokeStyle = '#020407';
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(shoulderX + 2, shoulderY + 1);
      ctx.lineTo(handX, handY);
      ctx.stroke();

      // Wooden pole
      const poleLen = 46;
      const rimX = handX + Math.cos(poleAngle) * poleLen;
      const rimY = handY + Math.sin(poleAngle) * poleLen;

      ctx.strokeStyle = '#04060a';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(handX - Math.cos(poleAngle) * 10, handY - Math.sin(poleAngle) * 10);
      ctx.lineTo(rimX, rimY);
      ctx.stroke();

      // Subtle highlight along pole
      ctx.strokeStyle = `rgba(200, 215, 232, ${0.22 + (swinging ? 0.35 : 0)})`;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(handX, handY);
      ctx.lineTo(rimX, rimY);
      ctx.stroke();

      // Wire hoop + trailing translucent silk mesh bag
      ctx.save();
      ctx.translate(rimX, rimY);
      ctx.rotate(poleAngle);

      const trailFlutter = swinging ? -18 : -11 + Math.sin(time * 9) * 2.5;
      // Mesh bag
      ctx.fillStyle = swinging
        ? 'rgba(255, 240, 195, 0.24)'
        : `rgba(185, 208, 232, ${0.12 + lightPct * 0.1})`;
      ctx.strokeStyle = swinging
        ? 'rgba(255, 238, 185, 0.72)'
        : 'rgba(185, 205, 228, 0.42)';
      ctx.lineWidth = 1.4;

      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.quadraticCurveTo(18, -11, 22, trailFlutter * 0.45);
      ctx.quadraticCurveTo(14, 14, 0, 13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Cross-hatch mesh threads
      ctx.strokeStyle = 'rgba(215, 228, 245, 0.2)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(4, -10);
      ctx.lineTo(16, 4);
      ctx.moveTo(4, 10);
      ctx.lineTo(16, -4);
      ctx.stroke();

      // Hoop rim
      ctx.strokeStyle = swinging ? '#fff2c4' : 'rgba(210, 222, 238, 0.65)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.2, 13.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  global.NoirRunner = NoirRunner;
})(window);
