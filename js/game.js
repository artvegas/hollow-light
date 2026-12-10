// Hollow Light — Core Game Loop, Dynamic Darkness Compositor, Fireflies & Controls
(function () {
  'use strict';

  const { GROUND_Y, LEVELS } = window.HOLLOW_LEVELS;
  const W = 1280;
  const H = 720;

  const STORAGE_KEY = 'hollow_light_progress_v1';

  class HollowLightGame {
    constructor() {
      this.canvas = document.getElementById('game-canvas');
      this.ctx = this.canvas.getContext('2d');

      // Offscreen darkness mask canvas for smooth multi-source dynamic lighting
      this.darkCanvas = document.createElement('canvas');
      this.darkCanvas.width = W;
      this.darkCanvas.height = H;
      this.darkCtx = this.darkCanvas.getContext('2d');

      this.audio = new window.NoirAudio();
      this.forest = new window.ForestRenderer(W, H, GROUND_Y);
      this.player = new window.NoirRunner(GROUND_Y);

      this.state = 'title'; // title | playing | paused | clear | gameover
      this.currentLevelIdx = 0;
      this.level = LEVELS[0];

      // Run state
      this.cameraX = 0;
      this.time = 0;
      this.runTime = 0;
      this.light = 80;
      this.smoothLight = 80;
      this.minLightReached = 80;
      this.visionBoostTimer = 0;
      this.fliesCaught = 0;
      this.catchCombo = 0;
      this.comboTimer = 0;
      this.hitStopTimer = 0;
      this.shakeTimer = 0;
      this.shakeMag = 0;

      // Storm lightning state
      this.lightningTimer = 4.5;
      this.lightningAlpha = 0;

      // Active entities
      this.fireflies = [];
      this.platforms = [];
      this.obstacles = [];
      this.flares = [];
      this.particles = [];
      this.zipFlies = []; // caught fireflies zipping into the runner's jar
      this.popups = [];

      // Persistence
      this.progress = this._loadProgress();

      // DOM refs
      this._bindDOM();
      this._updateChapterChips();
      this.forest.buildForLevel(this.level);

      // Start main RAF loop
      this.lastTs = performance.now();
      requestAnimationFrame((ts) => this._loop(ts));
    }

    _loadProgress() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        return raw ? JSON.parse(raw) : {};
      } catch (_) {
        return {};
      }
    }

    _saveProgress() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.progress));
      } catch (_) {}
    }

    _bindDOM() {
      this.ui = {
        title: document.getElementById('title-overlay'),
        pause: document.getElementById('pause-overlay'),
        clear: document.getElementById('clear-overlay'),
        gameover: document.getElementById('gameover-overlay'),
        banner: document.getElementById('stage-banner'),
        bannerRound: document.getElementById('banner-round'),
        bannerName: document.getElementById('banner-name'),
        bannerSub: document.getElementById('banner-sub'),
        hudActions: document.getElementById('hud-quick-actions'),
        touchControls: document.getElementById('touch-controls'),
        rotateOverlay: document.getElementById('rotate-overlay'),
        btnMuteTitle: document.getElementById('btn-mute-title'),
        btnHudMute: document.getElementById('btn-hud-mute')
      };

      // Stage selector chips
      document.querySelectorAll('.stage-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
          const idx = Number(chip.dataset.stage);
          this.selectLevel(idx);
        });
      });

      // Buttons
      document.getElementById('btn-start').addEventListener('click', () => {
        this.audio.init();
        this.startLevel(this.currentLevelIdx);
      });

      const toggleMute = () => {
        this.audio.init();
        const muted = this.audio.toggleMute();
        this.ui.btnMuteTitle.textContent = muted ? 'SOUND: OFF' : 'SOUND: ON';
        this.ui.btnHudMute.textContent = muted ? '🔇' : '🔊';
      };
      this.ui.btnMuteTitle.addEventListener('click', toggleMute);
      this.ui.btnHudMute.addEventListener('click', toggleMute);

      document.getElementById('btn-fullscreen-title').addEventListener('click', () => {
        this._requestFullscreen();
      });

      document.getElementById('btn-hud-pause').addEventListener('click', () => this.togglePause());
      document.getElementById('btn-resume').addEventListener('click', () => this.togglePause());
      document.getElementById('btn-restart-pause').addEventListener('click', () => this.startLevel(this.currentLevelIdx));
      document.getElementById('btn-menu-pause').addEventListener('click', () => this.showTitle());

      document.getElementById('btn-next-round').addEventListener('click', () => {
        const next = (this.currentLevelIdx + 1) % LEVELS.length;
        this.selectLevel(next);
        this.startLevel(next);
      });
      document.getElementById('btn-replay-clear').addEventListener('click', () => this.startLevel(this.currentLevelIdx));
      document.getElementById('btn-menu-clear').addEventListener('click', () => this.showTitle());

      document.getElementById('btn-retry').addEventListener('click', () => this.startLevel(this.currentLevelIdx));
      document.getElementById('btn-menu-go').addEventListener('click', () => this.showTitle());

      // Rotate prompt buttons
      document.getElementById('btn-force-landscape').addEventListener('click', () => {
        this._requestFullscreen(true);
        this.ui.rotateOverlay.classList.add('hidden');
      });
      document.getElementById('btn-dismiss-rotate').addEventListener('click', () => {
        this.ui.rotateOverlay.classList.add('hidden');
        this._dismissedRotate = true;
      });

      // Keyboard controls
      window.addEventListener('keydown', (e) => this._onKeyDown(e));
      window.addEventListener('keyup', (e) => this._onKeyUp(e));

      // Mouse click on canvas swings the net during play!
      this.canvas.addEventListener('pointerdown', (e) => {
        if (this.state !== 'playing') return;
        if (e.pointerType === 'mouse' && e.button === 0) {
          this.audio.init();
          this.player.triggerNet(this.audio);
        }
      });

      // Touch buttons (multi-touch friendly)
      const bindTouchHold = (id, onDown, onUp) => {
        const el = document.getElementById(id);
        el.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          this.audio.init();
          el.classList.add('pressed');
          onDown();
        });
        const end = (e) => {
          e.preventDefault();
          el.classList.remove('pressed');
          if (onUp) onUp();
        };
        el.addEventListener('pointerup', end);
        el.addEventListener('pointercancel', end);
        el.addEventListener('pointerleave', end);
      };

      bindTouchHold('touch-jump', () => this.player.pressJump(), () => this.player.releaseJump());
      bindTouchHold('touch-net', () => this.player.triggerNet(this.audio));
      bindTouchHold('touch-dash', () => this._tryFlashDash());
      bindTouchHold('touch-flare', () => this._tryLanternFlare());

      // Check mobile / orientation
      this._isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      const checkOrientation = () => {
        if (this._isTouch && !this._dismissedRotate && window.innerHeight > window.innerWidth * 1.05) {
          this.ui.rotateOverlay.classList.remove('hidden');
        } else {
          this.ui.rotateOverlay.classList.add('hidden');
        }
      };
      window.addEventListener('resize', checkOrientation);
      checkOrientation();
    }

    _requestFullscreen(lockLandscape = false) {
      const el = document.documentElement;
      const req = el.requestFullscreen || el.webkitRequestFullscreen;
      if (req) {
        req.call(el).then(() => {
          if (lockLandscape && screen.orientation && screen.orientation.lock) {
            screen.orientation.lock('landscape').catch(() => {});
          }
        }).catch(() => {});
      }
    }

    _onKeyDown(e) {
      if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === 'KeyM') {
        this.audio.init();
        const muted = this.audio.toggleMute();
        this.ui.btnMuteTitle.textContent = muted ? 'SOUND: OFF' : 'SOUND: ON';
        this.ui.btnHudMute.textContent = muted ? '🔇' : '🔊';
        return;
      }
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (this.state === 'playing' || this.state === 'paused') {
          this.togglePause();
        }
        return;
      }
      if (this.state === 'title' && (e.code === 'Space' || e.code === 'Enter')) {
        this.audio.init();
        this.startLevel(this.currentLevelIdx);
        return;
      }
      if (this.state === 'gameover' && (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyR')) {
        this.startLevel(this.currentLevelIdx);
        return;
      }
      if (this.state === 'clear' && (e.code === 'Space' || e.code === 'Enter')) {
        const next = (this.currentLevelIdx + 1) % LEVELS.length;
        this.selectLevel(next);
        this.startLevel(next);
        return;
      }
      if (this.state !== 'playing') return;

      if (!e.repeat) {
        if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
          this.player.pressJump();
        } else if (e.code === 'KeyF' || e.code === 'KeyJ' || e.code === 'Enter') {
          this.player.triggerNet(this.audio);
        } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyK') {
          this._tryFlashDash();
        } else if (e.code === 'KeyE' || e.code === 'KeyL') {
          this._tryLanternFlare();
        } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
          this.player.fastFalling = true;
        } else if (e.code === 'KeyR') {
          this.startLevel(this.currentLevelIdx);
        }
      }
    }

    _onKeyUp(e) {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        this.player.releaseJump();
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        this.player.fastFalling = false;
      }
    }

    selectLevel(idx) {
      this.currentLevelIdx = Math.max(0, Math.min(LEVELS.length - 1, idx));
      this.level = LEVELS[this.currentLevelIdx];
      this.forest.buildForLevel(this.level);
      document.querySelectorAll('.stage-chip').forEach((c) => {
        c.classList.toggle('active', Number(c.dataset.stage) === this.currentLevelIdx);
      });
    }

    _updateChapterChips() {
      LEVELS.forEach((lvl, idx) => {
        const metaEl = document.querySelector(`.chip-meta[data-meta="${idx}"]`);
        if (!metaEl) return;
        const p = this.progress[idx];
        if (p && p.bestTime) {
          const stars = (p.clear ? '✦' : '') + (p.par ? '⏱' : '') + (p.dark ? '☾' : '');
          metaEl.textContent = `${p.bestTime.toFixed(1)}s ${stars}`;
        } else {
          metaEl.textContent = `Par ${lvl.parTime}s`;
        }
      });
    }

    showTitle() {
      this.state = 'title';
      this._hideAllOverlays();
      this.ui.title.classList.remove('hidden');
      this.ui.hudActions.classList.add('hidden');
      this.ui.touchControls.classList.add('hidden');
      this._updateChapterChips();
    }

    _hideAllOverlays() {
      this.ui.title.classList.add('hidden');
      this.ui.pause.classList.add('hidden');
      this.ui.clear.classList.add('hidden');
      this.ui.gameover.classList.add('hidden');
    }

    togglePause() {
      if (this.state === 'playing') {
        this.state = 'paused';
        this.ui.pause.classList.remove('hidden');
      } else if (this.state === 'paused') {
        this.state = 'playing';
        this.ui.pause.classList.add('hidden');
        this.lastTs = performance.now();
      }
    }

    startLevel(idx) {
      if (document.activeElement && document.activeElement.blur) {
        document.activeElement.blur();
      }
      this.audio.init();
      this.selectLevel(idx);
      this._hideAllOverlays();
      this.ui.hudActions.classList.remove('hidden');
      if (this._isTouch) {
        this.ui.touchControls.classList.remove('hidden');
      }

      this.state = 'playing';
      this.player.reset();
      this.player.vx = this.level.baseSpeed;
      this.cameraX = this.player.x - 280;

      this.runTime = 0;
      this.light = this.level.startLight;
      this.smoothLight = this.light;
      this.minLightReached = this.light;
      this.visionBoostTimer = 0;
      this.fliesCaught = 0;
      this.catchCombo = 0;
      this.comboTimer = 0;
      this.hitStopTimer = 0;
      this.shakeTimer = 0;
      this.lightningTimer = 3.2 + Math.random() * 4.5;
      this.lightningAlpha = 0;

      // Clone runtime platforms
      this.platforms = this.level.platforms.map((pl) => ({
        ...pl,
        triggered: false,
        shake: 0,
        dropY: 0,
        dropVy: 0,
        fallen: false
      }));

      // Clone runtime obstacles
      this.obstacles = this.level.obstacles.map((ob) => ({
        ...ob,
        broken: false
      }));

      // Clone runtime fireflies
      this.fireflies = this.level.fireflies.map((f, i) => ({
        x: f.x,
        y: f.y,
        baseX: f.x,
        baseY: f.y,
        type: f.type,
        phase: i * 1.17 + Math.random() * 2,
        caught: false,
        spooked: false,
        vx: 0,
        vy: 0
      }));

      this.flares = [];
      this.particles = [];
      this.zipFlies = [];
      this.popups = [];

      // Trigger chapter intro banner
      this.ui.bannerRound.textContent = `CHAPTER ${this.level.roman} OF V`;
      this.ui.bannerName.textContent = this.level.name;
      this.ui.bannerSub.textContent = this.level.subtitle;
      this.ui.banner.classList.remove('hidden');
      // Restart CSS animation cleanly
      this.ui.banner.style.animation = 'none';
      void this.ui.banner.offsetWidth;
      this.ui.banner.style.animation = '';
      clearTimeout(this._bannerTimeout);
      this._bannerTimeout = setTimeout(() => {
        this.ui.banner.classList.add('hidden');
      }, 3100);
    }

    _tryFlashDash() {
      const cost = 22;
      if (this.light < cost) {
        this._addPopup(this.player.x, this.player.y - 84, 'TOO DARK!', '#ff767d');
        return;
      }
      if (this.player.triggerDash(this.audio)) {
        this.light = Math.max(0, this.light - cost);
        this.minLightReached = Math.min(this.minLightReached, this.light);
        this._triggerShake(0.16, 6);
        this._spawnBurst(this.player.x, this.player.y - 36, '#ffd884', 18, 220);
        this._addPopup(this.player.x + 20, this.player.y - 84, 'FLASH-DASH!', '#ffe091');
      }
    }

    _tryLanternFlare() {
      const cost = 18;
      if (this.light < cost) {
        this._addPopup(this.player.x, this.player.y - 84, 'TOO DARK!', '#ff767d');
        return;
      }
      if (this.flares.length >= 2) return;
      this.light = Math.max(0, this.light - cost);
      this.minLightReached = Math.min(this.minLightReached, this.light);
      this.audio.playFlare();

      this.flares.push({
        x: this.player.x + 26,
        y: this.player.y - 54,
        vx: this.player.vx + 270,
        vy: -260,
        life: 0,
        maxLife: 2.9
      });
      this._spawnBurst(this.player.x + 20, this.player.y - 52, '#ffe49e', 14, 150);
      this._addPopup(this.player.x + 15, this.player.y - 86, 'LANTERN FLARE', '#ffe6a3');
    }

    _isOverPit(worldX) {
      const pits = this.level.pits;
      for (let i = 0; i < pits.length; i++) {
        const p = pits[i];
        if (worldX > p.x + 4 && worldX < p.x + p.w - 4) {
          return true;
        }
      }
      return false;
    }

    _getNearestPitProximity() {
      const px = this.player.x;
      let maxProx = 0;
      for (let i = 0; i < this.level.pits.length; i++) {
        const p = this.level.pits[i];
        const dist = p.x - px;
        if (dist > -p.w && dist < 380) {
          const prox = dist < 0 ? 0.9 : 1 - dist / 380;
          if (prox > maxProx) maxProx = prox;
        }
      }
      return maxProx;
    }

    _triggerShake(dur, mag) {
      this.shakeTimer = Math.max(this.shakeTimer, dur);
      this.shakeMag = Math.max(this.shakeMag, mag);
    }

    _spawnDust(x, y, count, onWood = false) {
      const heavy = count >= 10;
      // Expanding glossy mud-puddle splash ring right under the striking boot!
      if (!onWood) {
        this.forest.spawnBootSplash(x, y, heavy);
      }

      const rainScale = this.level ? Math.max(0.35, this.level.rain + 0.35) : 0.6;
      const total = Math.round(count * (0.8 + rainScale * 0.65));

      for (let i = 0; i < total; i++) {
        const isMud = !onWood && Math.random() < 0.52;
        const isLeaf = !onWood && heavy && Math.random() < 0.22;
        // Fan droplets backward (kick-back) and forward (splash spray on landing!)
        const dir = heavy && Math.random() < 0.35 ? 1 : -1;
        const speedX = dir * (45 + Math.random() * (heavy ? 185 : 135));
        const speedY = -(55 + Math.random() * (heavy ? 175 : 115));

        this.particles.push({
          x: x + (Math.random() - 0.5) * 14,
          y: y - 1 - Math.random() * 3,
          vx: speedX,
          vy: speedY,
          r: isLeaf ? 2.6 : isMud ? 1.7 + Math.random() * 2.1 : 1.1 + Math.random() * 1.4,
          color: isLeaf
            ? '#332417'
            : isMud
            ? (Math.random() < 0.5 ? '#261b12' : '#19130d')
            : 'rgba(198, 214, 206, 0.72)',
          streak: !isMud && !isLeaf,
          life: 0,
          maxLife: (isLeaf ? 0.45 : isMud ? 0.38 : 0.28) + Math.random() * 0.18,
          gravity: isLeaf ? 190 : isMud ? 620 : 480
        });
      }
    }

    _spawnBurst(x, y, color, count, speed = 160) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = speed * (0.35 + Math.random() * 0.85);
        this.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: 1.8 + Math.random() * 2.6,
          color,
          life: 0,
          maxLife: 0.35 + Math.random() * 0.35,
          gravity: 140
        });
      }
    }

    _addPopup(x, y, text, color) {
      this.popups.push({
        x,
        y,
        text,
        color,
        life: 0,
        maxLife: 0.95
      });
    }

    _loop(ts) {
      const rawDt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
      this.lastTs = ts;
      this.time += rawDt;

      if (this.state === 'title') {
        // Live atmospheric dark forest diorama behind title screen
        this.cameraX += 75 * rawDt;
        this.forest.updateWeather(rawDt, this.cameraX, 75, this.level, null);
        this.audio.updateAmbience(rawDt, { rainIntensity: this.level.rain, lightPct: 0.6, playing: false });
        this._renderTitleDiorama();
      } else if (this.state === 'playing') {
        if (this.hitStopTimer > 0) {
          this.hitStopTimer -= rawDt;
        } else {
          this._updatePlaying(rawDt);
        }
        this._renderPlaying();
      } else {
        // Paused / Clear / GameOver still render the frozen/settling scene cleanly
        if (this.state === 'gameover' && this.player.fallingInPit) {
          this.player.update(rawDt, 0, null, () => true, [], null);
          this._updateParticles(rawDt);
        }
        this.audio.updateAmbience(rawDt, { rainIntensity: this.level.rain * 0.5, lightPct: this.light / 100, playing: false });
        this._renderPlaying();
      }

      requestAnimationFrame((t) => this._loop(t));
    }

    _updatePlaying(dt) {
      this.runTime += dt;

      // Light decay (scales per chapter, slightly kinder during dash or high momentum)
      const drainRate = this.level.lightDrain;
      this.light = Math.max(0, this.light - drainRate * dt);
      this.minLightReached = Math.min(this.minLightReached, this.light);
      this.smoothLight += (this.light - this.smoothLight) * Math.min(1, dt * 6);

      if (this.visionBoostTimer > 0) this.visionBoostTimer = Math.max(0, this.visionBoostTimer - dt);
      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) this.catchCombo = 0;
      }
      if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

      // Update crumbling platforms
      for (let i = 0; i < this.platforms.length; i++) {
        const pl = this.platforms[i];
        if (!pl.triggered || pl.fallen) continue;
        if (pl.shake > 0) {
          pl.shake -= dt;
        } else {
          pl.dropVy += 1250 * dt;
          pl.dropY += pl.dropVy * dt;
          if (pl.y + pl.dropY > H + 80) pl.fallen = true;
        }
      }

      // Update Player Physics
      this.player.update(
        dt,
        this.level.baseSpeed,
        this.audio,
        (wx) => this._isOverPit(wx),
        this.platforms,
        (dx, dy, count, onWood) => this._spawnDust(dx, dy, count, onWood)
      );

      // Smooth camera lead (shows generous lookahead into the dark woods)
      const desiredCamX = this.player.x - 295;
      this.cameraX += (desiredCamX - this.cameraX) * Math.min(1, dt * 12);

      // Weather & Audio ambience
      this.forest.updateWeather(dt, this.cameraX, this.player.vx, this.level, (wx) => this._isOverPit(wx));
      this.audio.updateAmbience(dt, {
        rainIntensity: this.level.rain,
        lightPct: this.light / 100,
        pitProximity: this._getNearestPitProximity(),
        playing: true
      });

      // Storm Lightning flashes in storm chapters
      if (this.level.lightning) {
        this.lightningTimer -= dt;
        if (this.lightningTimer <= 0) {
          this.lightningAlpha = 1.0;
          this.lightningTimer = 5.5 + Math.random() * 6.5;
          this.audio.playThunder();
        }
      }
      if (this.lightningAlpha > 0) {
        this.lightningAlpha = Math.max(0, this.lightningAlpha - dt * 2.6);
      }

      // Update Flares
      for (let i = this.flares.length - 1; i >= 0; i--) {
        const fl = this.flares[i];
        fl.life += dt;
        fl.x += fl.vx * dt;
        fl.y += fl.vy * dt;
        fl.vx *= Math.pow(0.45, dt);
        fl.vy += 120 * dt;
        if (fl.y > GROUND_Y - 110) fl.vy = Math.min(fl.vy, 0);

        if (Math.random() < 0.65) {
          this.particles.push({
            x: fl.x + (Math.random() - 0.5) * 6,
            y: fl.y + (Math.random() - 0.5) * 6,
            vx: -35 + (Math.random() - 0.5) * 30,
            vy: 25 + Math.random() * 45,
            r: 1.8 + Math.random() * 1.6,
            color: '#ffd982',
            life: 0,
            maxLife: 0.45,
            gravity: 60
          });
        }
        if (fl.life >= fl.maxLife) this.flares.splice(i, 1);
      }

      // Update Fireflies & Net Catch Detection
      const netBox = this.player.getNetHitbox();
      for (let i = 0; i < this.fireflies.length; i++) {
        const f = this.fireflies[i];
        if (f.caught) continue;
        f.phase += dt * (f.type === 'crimson' ? 7.2 : 3.0);

        if (f.type === 'amber') {
          f.x = f.baseX + Math.sin(f.phase * 0.9) * 14;
          f.y = f.baseY + Math.cos(f.phase * 1.3) * 12;
        } else if (f.type === 'azure') {
          // Skittish behavior: darts upward & forward when runner nears!
          const dist = Math.hypot(f.x - this.player.x, f.y - (this.player.y - 36));
          if (!f.spooked && dist < 245 && f.x > this.player.x - 10) {
            f.spooked = true;
            f.vx = 140;
            f.vy = -125;
          }
          if (f.spooked) {
            f.x += f.vx * dt;
            f.y += f.vy * dt;
            f.vy += 70 * dt; // gently arcs
            f.vx *= Math.pow(0.75, dt);
          } else {
            f.x = f.baseX + Math.sin(f.phase * 1.4) * 18;
            f.y = f.baseY + Math.cos(f.phase * 1.9) * 14;
          }
        } else if (f.type === 'crimson') {
          // Erratic fluttering moth
          f.x = f.baseX + Math.sin(f.phase * 1.1) * 20;
          f.y = f.baseY + Math.sin(f.phase * 2.2) * 16;
        }

        // Check net catch collision
        if (netBox) {
          const d = Math.hypot(f.x - netBox.cx, f.y - netBox.cy);
          if (d <= netBox.radius + 14) {
            this._catchFirefly(f);
          }
        }
      }

      // Update caught fireflies zipping smoothly into the swinging glass jar
      const jarPos = this.player.getJarWorldPos();
      for (let i = this.zipFlies.length - 1; i >= 0; i--) {
        const z = this.zipFlies[i];
        z.t += dt * 4.4;
        if (z.t >= 1) {
          this._spawnBurst(jarPos.x, jarPos.y, z.color, 7, 85);
          this.zipFlies.splice(i, 1);
        } else {
          const inv = 1 - z.t;
          z.x = inv * inv * z.sx + 2 * inv * z.t * z.cx + z.t * z.t * jarPos.x;
          z.y = inv * inv * z.sy + 2 * inv * z.t * z.cy + z.t * z.t * jarPos.y;
        }
      }

      // Check Obstacle Collisions (slightly forgiving inset hitbox)
      const pLeft = this.player.x - 11;
      const pRight = this.player.x + 11;
      const pTop = this.player.y - 56;
      const pBottom = this.player.y - 4;

      for (let i = 0; i < this.obstacles.length; i++) {
        const ob = this.obstacles[i];
        if (ob.broken) continue;
        const oLeft = ob.x + 6;
        const oRight = ob.x + ob.w - 6;
        const oTop = GROUND_Y - ob.h + 8;
        const oBottom = GROUND_Y;

        if (pRight > oLeft && pLeft < oRight && pBottom > oTop && pTop < oBottom) {
          if (this.player.dashTimer > 0 && ob.breakable) {
            // Shatter thorny briar with Flash-Dash!
            ob.broken = true;
            this.audio.playBreak();
            this._triggerShake(0.18, 7);
            this._spawnBurst(ob.x + ob.w * 0.5, GROUND_Y - ob.h * 0.5, '#d49a52', 20, 260);
            this._addPopup(ob.x + 10, GROUND_Y - ob.h - 24, 'SHATTERED!', '#ffd884');
          } else {
            this._triggerGameOver(
              ob.kind === 'fence' ? 'SNAGGED ON IRON SPIKES' : ob.kind === 'briar' ? 'TANGLED IN THORNY BRIARS' : 'TRIPPED IN THE SHADOWS',
              ob.kind === 'briar'
                ? 'Hold Jump longer to clear tall briars—or Flash-Dash (Shift) straight through them!'
                : 'Hold Jump (Space / ↑) longer for higher arcs, and keep your jar lit to spot hazards early.',
              false
            );
            return;
          }
        }
      }

      // Check Pit Fall Death
      if (this.player.y > GROUND_Y + 76) {
        this.player.fallingInPit = true;
        this._triggerGameOver(
          'SWALLOWED BY THE CHASM',
          'Watch where rain splashes vanish on the road and listen for hollow pit wind—or fire a Flare (E) to scout.',
          true
        );
        return;
      }

      // Check Roadside Shrine Lanterns (tiny free comfort glow refill + checkpoint shimmer)
      for (let i = 0; i < this.level.shrines.length; i++) {
        const sh = this.level.shrines[i];
        if (Math.abs(this.player.x - sh.x) < 22 && !sh._passed) {
          sh._passed = true;
          if (this.light < 55) {
            this.light = Math.min(100, this.light + 8);
            this._addPopup(sh.x, GROUND_Y - 135, 'SHRINE WARMTH +8%', '#ffe29c');
          }
        }
      }

      // Check Finish Watchtower Beacon!
      if (this.player.x >= this.level.length - 18) {
        this._triggerChapterClear();
        return;
      }

      this._updateParticles(dt);
    }

    _catchFirefly(f) {
      f.caught = true;
      if (f.type === 'crimson') {
        // Decoy moth penalty!
        this.light = Math.max(0, this.light - 16);
        this.minLightReached = Math.min(this.minLightReached, this.light);
        this.catchCombo = 0;
        this.audio.playCatch('crimson', 1);
        this._triggerShake(0.22, 8);
        this._spawnBurst(f.x, f.y, '#ff5b63', 18, 190);
        this._addPopup(f.x, f.y - 18, 'CRIMSON MOTH! -16%', '#ff6b72');
        return;
      }

      this.fliesCaught++;
      this.catchCombo++;
      this.comboTimer = 2.6;
      this.hitStopTimer = 0.024; // subtle juicy catch snap

      const gain = f.type === 'azure' ? 28 : 15;
      this.light = Math.min(100, this.light + gain);
      if (f.type === 'azure') {
        this.visionBoostTimer = 2.2;
      }

      const color = f.type === 'azure' ? '#7ceeff' : '#ffd878';
      this.audio.playCatch(f.type, this.catchCombo);
      this._spawnBurst(f.x, f.y, color, f.type === 'azure' ? 18 : 11, 140);
      this._addPopup(
        f.x,
        f.y - 18,
        f.type === 'azure' ? `AZURE! +${gain}%` : `+${gain}%`,
        color
      );

      // Launch glowing trail into runner's swinging glass jar
      this.zipFlies.push({
        sx: f.x,
        sy: f.y,
        cx: (f.x + this.player.x) * 0.5,
        cy: Math.min(f.y, this.player.y - 60) - 45,
        x: f.x,
        y: f.y,
        t: 0,
        color
      });
    }

    _updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += p.gravity * dt;
        if (p.life >= p.maxLife) this.particles.splice(i, 1);
      }
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i];
        pop.life += dt;
        pop.y -= 34 * dt;
        if (pop.life >= pop.maxLife) this.popups.splice(i, 1);
      }
    }

    _triggerGameOver(reason, tip, fellInPit) {
      this.player.alive = false;
      this.state = 'gameover';
      this.audio.playDeath(fellInPit);
      this._triggerShake(0.32, 11);
      this._spawnBurst(this.player.x, this.player.y - 34, '#f7c768', 16, 170);

      // Clear shrine runtime flags
      this.level.shrines.forEach((s) => delete s._passed);

      const pct = Math.min(99, Math.max(0, Math.round((this.player.x / this.level.length) * 100)));
      document.getElementById('gameover-reason').textContent = reason;
      document.getElementById('gameover-tip').textContent = tip;
      document.getElementById('go-progress').textContent = `${pct}%`;
      document.getElementById('go-flies').textContent = String(this.fliesCaught);
      document.getElementById('go-time').textContent = `${this.runTime.toFixed(1)}s`;

      this.ui.touchControls.classList.add('hidden');
      setTimeout(() => {
        if (this.state === 'gameover') {
          this.ui.gameover.classList.remove('hidden');
        }
      }, fellInPit ? 380 : 220);
    }

    _triggerChapterClear() {
      this.state = 'clear';
      this.audio.playBeaconClear();
      this.level.shrines.forEach((s) => delete s._passed);

      const earnedPar = this.runTime <= this.level.parTime;
      const earnedDark = this.minLightReached <= 20;

      // Save best time & medals
      const prev = this.progress[this.currentLevelIdx] || {};
      this.progress[this.currentLevelIdx] = {
        clear: true,
        par: Boolean(prev.par || earnedPar),
        dark: Boolean(prev.dark || earnedDark),
        bestTime: prev.bestTime ? Math.min(prev.bestTime, this.runTime) : this.runTime
      };
      this._saveProgress();

      document.getElementById('clear-title').textContent = `${this.level.name} CLEARED`;
      document.getElementById('clear-flavor').textContent = this.level.clearFlavor;
      document.getElementById('clear-time').textContent = `${this.runTime.toFixed(1)}s`;
      document.getElementById('clear-flies').textContent = String(this.fliesCaught);
      document.getElementById('clear-light').textContent = `${Math.round(this.light)}%`;
      document.getElementById('medal-par-label').textContent = `SWIFT (<${this.level.parTime}s)`;

      document.getElementById('medal-clear').classList.add('earned');
      document.getElementById('medal-par').classList.toggle('earned', earnedPar);
      document.getElementById('medal-dark').classList.toggle('earned', earnedDark);

      const nextBtn = document.getElementById('btn-next-round');
      nextBtn.textContent = this.currentLevelIdx === LEVELS.length - 1 ? 'PLAY CHAPTER I AGAIN' : 'NEXT CHAPTER →';

      this.ui.touchControls.classList.add('hidden');
      this.ui.clear.classList.remove('hidden');
    }

    // =========================================================================
    // RENDERING
    // =========================================================================
    _renderTitleDiorama() {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, W, H);
      this.forest.drawBackdrop(ctx, this.cameraX, this.time, this.level, 0);

      // Simple ground silhouette on title screen
      ctx.fillStyle = '#030508';
      ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);

      // Ambient drifting fireflies across the moody pines
      for (let i = 0; i < 14; i++) {
        const fx = ((i * 173 - this.cameraX * 0.45) % (W + 120) + (W + 120)) % (W + 120) - 60;
        const fy = 220 + Math.sin(this.time * 1.4 + i * 2.1) * 95 + (i % 3) * 65;
        const pulse = 0.45 + 0.55 * Math.sin(this.time * 3.8 + i * 1.7);
        const col = i % 5 === 0 ? '110, 231, 255' : '247, 199, 104';
        const g = ctx.createRadialGradient(fx, fy, 1, fx, fy, 26);
        g.addColorStop(0, `rgba(${col}, ${0.75 * pulse})`);
        g.addColorStop(1, `rgba(${col}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(fx, fy, 26, 0, Math.PI * 2);
        ctx.fill();
      }

      this.forest.drawRainAndRipples(ctx, this.cameraX, this.level);
      this.forest.drawForegroundFraming(ctx, this.cameraX);
      this.forest.drawFilmGrain(ctx);
    }

    _renderPlaying() {
      const ctx = this.ctx;
      ctx.save();

      // Screen shake
      if (this.shakeTimer > 0) {
        const ox = (Math.random() - 0.5) * this.shakeMag * 2;
        const oy = (Math.random() - 0.5) * this.shakeMag * 2;
        ctx.translate(ox, oy);
      }

      const lightPct = this.smoothLight / 100;
      const jarWorld = this.player.getJarWorldPos();
      const jarScreenX = jarWorld.x - this.cameraX;
      const jarScreenY = jarWorld.y;

      // 1. Moody Dark Forest Parallax Backdrop
      this.forest.drawBackdrop(ctx, this.cameraX, this.time, this.level, this.lightningAlpha);

      // 2. Terrain, Chasms, Elevated Bridges, Obstacles, Shrines, Finish Beacon
      this.forest.drawTerrainAndWorld(
        ctx,
        this.cameraX,
        this.time,
        this.level,
        this.platforms,
        this.obstacles,
        { x: jarScreenX, y: jarScreenY, lightPct },
        this.player.x
      );

      // 3. Rain & Road Ripples (drawn beneath darkness so rain shines inside light pools,
      //    while faint road ripples still whisper near cliff edges)
      this.forest.drawRainAndRipples(ctx, this.cameraX, this.level);

      // 4. Articulated Silhouette Runner, Scarf, Jar & Net
      this.player.draw(ctx, this.cameraX, lightPct, this.time);

      // 5. Particles (including arcing rainwater splash streaks & dark mud splatter!)
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        const a = 1 - p.life / p.maxLife;
        const px = p.x - this.cameraX;
        ctx.save();
        ctx.globalAlpha = a;
        if (p.streak) {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.r;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(px, p.y);
          ctx.lineTo(px - p.vx * 0.028, p.y - p.vy * 0.028);
          ctx.stroke();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(px, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 6. Dynamic Darkness Layer (the signature mechanic!)
      this._renderDarknessMask(ctx, jarScreenX, jarScreenY, lightPct);

      // 7. Luminous Entities Drawn ABOVE Darkness so fireflies, flares & glowing eyes pierce pitch black!
      this._renderLuminousFireflies(ctx);
      this._renderZipFliesAndFlares(ctx);

      // Re-draw subtle glowing eyes & net silk arc over deep darkness when light is very low
      if (lightPct < 0.25 && this.player.alive) {
        this._renderDarknessSafetyGleam(ctx, lightPct);
      }

      // 8. Foreground silhouette framing & subtle noir film grain
      this.forest.drawForegroundFraming(ctx, this.cameraX);
      this.forest.drawFilmGrain(ctx);

      // 9. World floating popups
      for (let i = 0; i < this.popups.length; i++) {
        const pop = this.popups[i];
        const a = Math.min(1, (1 - pop.life / pop.maxLife) * 1.6);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = pop.color;
        ctx.shadowColor = 'rgba(0,0,0,0.85)';
        ctx.shadowBlur = 8;
        ctx.fillText(pop.text, pop.x - this.cameraX, pop.y);
        ctx.restore();
      }

      ctx.restore();

      // 10. Crisp Minimalist Noir HUD (unshaken)
      this._renderHUD(ctx, lightPct);
    }

    _renderDarknessMask(ctx, jarScreenX, jarScreenY, lightPct) {
      const dctx = this.darkCtx;
      dctx.clearRect(0, 0, W, H);

      // Base darkness opacity (lifts dramatically during lightning flashes!)
      const stormLift = this.lightningAlpha * 0.85;
      const baseOpacity = Math.max(0.08, (0.975 - lightPct * 0.14) - stormLift);

      dctx.globalCompositeOperation = 'source-over';
      dctx.fillStyle = `rgba(2, 4, 8, ${baseOpacity})`;
      dctx.fillRect(0, 0, W, H);

      // Cut out soft radial pools of light with destination-out
      dctx.globalCompositeOperation = 'destination-out';

      const punchLight = (x, y, innerR, outerR, strength = 1) => {
        if (outerR <= 1) return;
        const grad = dctx.createRadialGradient(x, y, innerR, x, y, outerR);
        grad.addColorStop(0, `rgba(0, 0, 0, ${strength})`);
        grad.addColorStop(0.52, `rgba(0, 0, 0, ${strength * 0.62})`);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        dctx.fillStyle = grad;
        dctx.beginPath();
        dctx.arc(x, y, outerR, 0, Math.PI * 2);
        dctx.fill();
      };

      // A) Runner's primary lantern visibility pool (shifts slightly forward as it grows)
      const boost = this.visionBoostTimer > 0 ? 150 * Math.min(1, this.visionBoostTimer) : 0;
      const dashBoost = this.player.dashTimer > 0 ? 190 : 0;
      const flicker = Math.sin(this.time * 13) * 5 + Math.cos(this.time * 7.3) * 4;
      // At 100% light: huge clear ~560px radius. At 0% light: tense ~82px tight aura around runner.
      const mainRadius = 82 + Math.pow(lightPct, 0.88) * 490 + boost + dashBoost + flicker * lightPct;
      const lookaheadShift = 30 + lightPct * 125;
      punchLight(jarScreenX + lookaheadShift, jarScreenY - 22, mainRadius * 0.12, mainRadius, 0.98);

      // Subtle close personal rim around player body so silhouette never vanishes completely
      punchLight(this.player.x - this.cameraX, this.player.y - 34, 14, 78, 0.72);

      // B) Every nearby firefly casts its own small pulsing glow pool in the dark!
      for (let i = 0; i < this.fireflies.length; i++) {
        const f = this.fireflies[i];
        if (f.caught) continue;
        const sx = f.x - this.cameraX;
        if (sx < -120 || sx > W + 120) continue;
        const r = f.type === 'azure' ? 92 : f.type === 'crimson' ? 68 : 74;
        punchLight(sx, f.y, 4, r, 0.85);
      }

      // C) Active Lantern Flares cast huge scouting light pools ahead!
      for (let i = 0; i < this.flares.length; i++) {
        const fl = this.flares[i];
        const fade = fl.life > fl.maxLife - 0.5 ? (fl.maxLife - fl.life) / 0.5 : Math.min(1, fl.life * 5);
        punchLight(fl.x - this.cameraX, fl.y, 35, 390 * fade, 0.96);
      }

      // D) Roadside shrine lanterns
      for (let i = 0; i < this.level.shrines.length; i++) {
        const sx = this.level.shrines[i].x - this.cameraX + 22;
        if (sx < -240 || sx > W + 240) continue;
        punchLight(sx, GROUND_Y - 124, 16, 210, 0.9);
      }

      // E) Finish Watchtower Beacon pours warm golden light far across the darkness
      const bx = this.level.length - this.cameraX;
      if (bx > -520 && bx < W + 520) {
        punchLight(bx, GROUND_Y - 265, 65, 520, 0.98);
      }

      // Composite darkness onto main canvas
      ctx.drawImage(this.darkCanvas, 0, 0);

      // Subtle warm lantern tint bloom around runner when bright
      if (lightPct > 0.08) {
        const warm = ctx.createRadialGradient(
          jarScreenX + 25,
          jarScreenY - 15,
          10,
          jarScreenX + 25,
          jarScreenY - 15,
          160 + lightPct * 220
        );
        warm.addColorStop(0, `rgba(255, 206, 110, ${0.12 * lightPct})`);
        warm.addColorStop(1, 'rgba(255, 190, 90, 0)');
        ctx.fillStyle = warm;
        ctx.fillRect(0, 0, W, H);
      }
    }

    _renderLuminousFireflies(ctx) {
      for (let i = 0; i < this.fireflies.length; i++) {
        const f = this.fireflies[i];
        if (f.caught) continue;
        const sx = f.x - this.cameraX;
        if (sx < -60 || sx > W + 60) continue;

        const pulse = 0.65 + 0.35 * Math.sin(f.phase * 2.1);

        if (f.type === 'crimson') {
          // Flickering Crimson Ember-Moth (distinct silhouette wings + red aura)
          const g = ctx.createRadialGradient(sx, f.y, 1, sx, f.y, 26);
          g.addColorStop(0, `rgba(255, 86, 94, ${0.85 * pulse})`);
          g.addColorStop(0.45, `rgba(215, 38, 52, ${0.35 * pulse})`);
          g.addColorStop(1, 'rgba(215, 38, 52, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(sx, f.y, 26, 0, Math.PI * 2);
          ctx.fill();

          // Dark fluttering moth wings
          const wingFlap = Math.sin(this.time * 28 + f.phase) * 7;
          ctx.fillStyle = '#180508';
          ctx.strokeStyle = 'rgba(255, 110, 118, 0.75)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(sx, f.y);
          ctx.lineTo(sx - 10, f.y - 6 + wingFlap);
          ctx.lineTo(sx - 7, f.y + 5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(sx, f.y);
          ctx.lineTo(sx + 10, f.y - 6 + wingFlap);
          ctx.lineTo(sx + 7, f.y + 5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#ffd1d4';
          ctx.beginPath();
          ctx.arc(sx, f.y, 2.6, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Amber or Azure Firefly
          const isAzure = f.type === 'azure';
          const haloR = isAzure ? 32 : 24;
          const g = ctx.createRadialGradient(sx, f.y, 1, sx, f.y, haloR);
          if (isAzure) {
            g.addColorStop(0, `rgba(210, 252, 255, ${0.95 * pulse})`);
            g.addColorStop(0.38, `rgba(92, 224, 255, ${0.52 * pulse})`);
            g.addColorStop(1, 'rgba(60, 180, 255, 0)');
          } else {
            g.addColorStop(0, `rgba(255, 248, 200, ${0.95 * pulse})`);
            g.addColorStop(0.4, `rgba(247, 195, 86, ${0.46 * pulse})`);
            g.addColorStop(1, 'rgba(240, 160, 40, 0)');
          }
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(sx, f.y, haloR, 0, Math.PI * 2);
          ctx.fill();

          // Tiny fluttering translucent wings
          const wingY = Math.sin(this.time * 36 + f.phase) * 3.5;
          ctx.strokeStyle = isAzure ? 'rgba(200, 250, 255, 0.55)' : 'rgba(255, 242, 200, 0.5)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(sx, f.y);
          ctx.lineTo(sx - 5.5, f.y - 4 + wingY);
          ctx.moveTo(sx, f.y);
          ctx.lineTo(sx + 5.5, f.y - 4 + wingY);
          ctx.stroke();

          // Bright core
          ctx.fillStyle = isAzure ? '#ecfeff' : '#fffbe0';
          ctx.beginPath();
          ctx.arc(sx, f.y, isAzure ? 3.5 : 3.0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    _renderZipFliesAndFlares(ctx) {
      // Zipping caught firefly orbs
      for (let i = 0; i < this.zipFlies.length; i++) {
        const z = this.zipFlies[i];
        const sx = z.x - this.cameraX;
        ctx.save();
        ctx.fillStyle = z.color;
        ctx.shadowColor = z.color;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(sx, z.y, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Active Lantern Flares
      for (let i = 0; i < this.flares.length; i++) {
        const fl = this.flares[i];
        const sx = fl.x - this.cameraX;
        const g = ctx.createRadialGradient(sx, fl.y, 2, sx, fl.y, 48);
        g.addColorStop(0, 'rgba(255, 252, 224, 0.98)');
        g.addColorStop(0.35, 'rgba(255, 206, 102, 0.55)');
        g.addColorStop(1, 'rgba(255, 180, 60, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sx, fl.y, 48, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _renderDarknessSafetyGleam(ctx, lightPct) {
      // Subtle eye slit & whisper-faint wisp + faint road ripples remain subtly legible even in pitch black
      const sx = this.player.x - this.cameraX;
      this.player.drawEyeOverlay(ctx, this.cameraX, lightPct);

      // Very faint road ripples right ahead so observant players can read chasm drop-offs in pitch dark
      const ripples = this.forest.ripples;
      for (let i = 0; i < ripples.length; i++) {
        const r = ripples[i];
        const rx = r.worldX - this.cameraX;
        if (rx < sx - 40 || rx > sx + 340) continue;
        const t = r.life / r.maxLife;
        ctx.strokeStyle = `rgba(180, 210, 238, ${(1 - t) * 0.28 * (1 - lightPct * 3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(rx, r.y, r.maxR * t, r.maxR * t * 0.26, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    _renderHUD(ctx, lightPct) {
      ctx.save();

      // --- Top-Left: Firefly Jar Light Gauge & Ability Pills ---
      const x0 = 24;
      const y0 = 20;
      const barW = 216;
      const barH = 12;

      // Subtle glass backing
      ctx.fillStyle = 'rgba(6, 10, 16, 0.62)';
      ctx.strokeStyle = 'rgba(195, 214, 235, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(x0 - 10, y0 - 8, 286, 68, 10);
      ctx.fill();
      ctx.stroke();

      // Label + percentage
      const lowLight = this.light < 24;
      const pulse = lowLight ? 0.55 + 0.45 * Math.sin(this.time * 10) : 1;
      ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = lowLight ? `rgba(255, 102, 108, ${pulse})` : '#c4d2e3';
      ctx.fillText(lowLight ? 'LANTERN FADING' : 'FIREFLY LIGHT', x0 + 2, y0 + 6);

      ctx.textAlign = 'right';
      ctx.fillStyle = lowLight ? '#ff7c82' : '#f7d17c';
      ctx.fillText(`${Math.round(this.light)}%  ·  ✦ ${this.fliesCaught}`, x0 + barW + 46, y0 + 6);
      ctx.textAlign = 'left';

      // Light Bar Track
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.beginPath();
      ctx.roundRect(x0, y0 + 13, barW + 46, barH, 6);
      ctx.fill();

      // Light Bar Fill
      const fillW = Math.max(0, (barW + 46) * Math.min(1, lightPct));
      if (fillW > 1) {
        const grad = ctx.createLinearGradient(x0, 0, x0 + barW + 46, 0);
        if (lowLight) {
          grad.addColorStop(0, '#c93842');
          grad.addColorStop(1, '#ff7b72');
        } else {
          grad.addColorStop(0, '#c77f28');
          grad.addColorStop(1, '#ffe494');
        }
        ctx.fillStyle = grad;
        ctx.shadowColor = lowLight ? 'rgba(255, 80, 90, 0.6)' : 'rgba(247, 199, 104, 0.45)';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.roundRect(x0, y0 + 13, fillW, barH, 6);
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      // Ability readiness pills (Flash-Dash & Lantern Flare)
      const drawPill = (px, py, label, ready) => {
        ctx.fillStyle = ready ? 'rgba(247, 199, 104, 0.16)' : 'rgba(255, 255, 255, 0.04)';
        ctx.strokeStyle = ready ? 'rgba(247, 199, 104, 0.45)' : 'rgba(255, 255, 255, 0.1)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(px, py, 124, 20, 6);
        ctx.fill();
        ctx.stroke();

        ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = ready ? '#fce2a2' : '#5e6d80';
        ctx.fillText(label, px + 8, py + 13.5);
      };

      drawPill(x0, y0 + 32, 'SHIFT · DASH (-22%)', this.light >= 22 && this.player.dashCooldown <= 0);
      drawPill(x0 + 134, y0 + 32, 'E · FLARE (-18%)', this.light >= 18 && this.flares.length < 2);

      // --- Top-Center: Distance to Beacon & Speedrun Timer ---
      const cx = W * 0.5;
      const trackW = 280;
      const progress = Math.max(0, Math.min(1, this.player.x / this.level.length));

      ctx.fillStyle = 'rgba(6, 10, 16, 0.56)';
      ctx.strokeStyle = 'rgba(195, 214, 235, 0.12)';
      ctx.beginPath();
      ctx.roundRect(cx - trackW * 0.5 - 24, 14, trackW + 48, 46, 10);
      ctx.fill();
      ctx.stroke();

      // Chapter + Timer row
      const overPar = this.runTime > this.level.parTime;
      ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#9db0c7';
      ctx.textAlign = 'left';
      ctx.fillText(`CH.${this.level.roman} · ${this.level.name}`, cx - trackW * 0.5 - 8, 31);

      ctx.textAlign = 'right';
      ctx.fillStyle = overPar ? '#ff9196' : '#f7d586';
      ctx.fillText(`${this.runTime.toFixed(1)}s / ${this.level.parTime}s`, cx + trackW * 0.5 + 8, 31);

      // Progress Track
      const py = 46;
      ctx.strokeStyle = 'rgba(200, 218, 238, 0.18)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - trackW * 0.5, py);
      ctx.lineTo(cx + trackW * 0.5, py);
      ctx.stroke();

      ctx.strokeStyle = '#f7c768';
      ctx.beginPath();
      ctx.moveTo(cx - trackW * 0.5, py);
      ctx.lineTo(cx - trackW * 0.5 + trackW * progress, py);
      ctx.stroke();

      // Runner dot & Beacon diamond
      ctx.fillStyle = '#fff5d1';
      ctx.beginPath();
      ctx.arc(cx - trackW * 0.5 + trackW * progress, py, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f7c768';
      ctx.beginPath();
      ctx.arc(cx + trackW * 0.5, py, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.hollowLightGame = new HollowLightGame();
  });
})();
