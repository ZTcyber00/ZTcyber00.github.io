import Matter from 'matter-js';

const { Engine, World, Bodies, Body, Events } = Matter;

const TRACK_W = 620;
const MARBLE_R = 17;

class MarbleAudio {
  constructor() {
    this.ctx = null;
    this.lastHitTime = 0;
  }
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }
  clack(intensity = 0.5, isBumper = false) {
    const now = performance.now();
    if (now - this.lastHitTime < 35) return;
    this.lastHitTime = now;
    try {
      this.ensure();
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = isBumper ? 'sine' : 'triangle';
      const base = isBumper ? 520 : 320 + Math.random() * 240;
      osc.frequency.setValueAtTime(base, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(isBumper ? base * 1.55 : base * 0.55, this.ctx.currentTime + 0.065);
      const vol = Math.min(0.08, 0.02 + intensity * 0.05);
      gain.gain.setValueAtTime(vol, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.07);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.075);
    } catch {}
  }
  winFanfare() {
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => {
        try {
          this.ensure();
          if (!this.ctx) return;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(f, this.ctx.currentTime);
          gain.gain.setValueAtTime(0.09, this.ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.28);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start();
          osc.stop(this.ctx.currentTime + 0.3);
        } catch {}
      }, i * 110);
    });
  }
}

export class MarbleGame {
  constructor({ container, onStateChange, onTelemetry, onFinish, onFps }) {
    this.container = container;
    this.onStateChange = onStateChange;
    this.onTelemetry = onTelemetry;
    this.onFinish = onFinish;
    this.onFps = onFps;

    this.audio = new MarbleAudio();
    this.canvas = document.createElement('canvas');
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.display = 'block';
    this.container.innerHTML = '';
    this.container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');

    this.engine = Engine.create({ gravity: { x: 0, y: 1.12 } });
    this.world = this.engine.world;

    this.running = false;
    this.disposed = false;
    this.rafId = null;
    this.lastTime = performance.now();
    this.fpsFrames = 0;
    this.fpsAccum = 0;
    this.telemetryAccum = 0;

    this.raceState = 'ready'; // 'ready' | 'racing' | 'paused' | 'finished'
    this.joinOpen = true;
    this.finishY = 4200;
    this.cameraY = 140;

    this.marbles = [];
    this.participantsData = [];
    this.spinners = [];
    this.gateBodies = [];
    this.gateOpenProgress = 0;
    this.confetti = [];
    this.sparks = [];
    this.winCounts = this._loadWinCounts();
    this.avatarCache = new Map();

    this._setupCollisionAudio();
    this._bindEvents();
    this.resize();
  }

  _loadWinCounts() {
    try {
      return JSON.parse(localStorage.getItem('marble_win_counts_v1') || '{}');
    } catch {
      return {};
    }
  }

  _saveWinCounts() {
    try {
      localStorage.setItem('marble_win_counts_v1', JSON.stringify(this.winCounts));
    } catch {}
  }

  getWins(name) {
    return this.winCounts[(name || '').trim().toLowerCase()] || 0;
  }

  addWin(name) {
    const k = (name || '').trim().toLowerCase();
    if (!k) return 0;
    this.winCounts[k] = (this.winCounts[k] || 0) + 1;
    this._saveWinCounts();
    return this.winCounts[k];
  }

  _getAvatarImage(url) {
    if (!url) return null;
    if (this.avatarCache.has(url)) return this.avatarCache.get(url);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const entry = { img, loaded: false };
    img.onload = () => { entry.loaded = true; };
    img.src = url;
    this.avatarCache.set(url, entry);
    return entry;
  }

  _setupCollisionAudio() {
    Events.on(this.engine, 'collisionStart', (event) => {
      if (this.raceState !== 'racing') return;
      for (const pair of event.pairs) {
        const a = pair.bodyA;
        const b = pair.bodyB;
        const isBumper = a.label === 'bumper' || b.label === 'bumper';
        const isMarble = a.label === 'marble' || b.label === 'marble';
        if (!isMarble) continue;

        if (isBumper) {
          const marble = a.label === 'marble' ? a : b;
          const bumper = a.label === 'bumper' ? a : b;
          const dx = marble.position.x - bumper.position.x;
          const dy = marble.position.y - bumper.position.y;
          const len = Math.hypot(dx, dy) || 1;
          Body.setVelocity(marble, {
            x: (dx / len) * 9.5 + (Math.random() - 0.5) * 3,
            y: Math.min(-7.5, (dy / len) * 11)
          });
          this.audio.clack(1.0, true);
          this._spawnSparks(marble.position.x, marble.position.y, '#f472b6');
        } else {
          const speed = Math.hypot(
            (a.velocity?.x || 0) - (b.velocity?.x || 0),
            (a.velocity?.y || 0) - (b.velocity?.y || 0)
          );
          if (speed > 2.2) {
            this.audio.clack(Math.min(1, speed / 12), false);
          }
        }
      }
    });
  }

  _spawnSparks(x, y, color) {
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 1.5 + Math.random() * 3.5;
      this.sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1.0, color });
    }
  }

  _spawnConfetti(x, y) {
    const colors = ['#f43f5e', '#f59e0b', '#22c55e', '#38bdf8', '#a855f7', '#fde047'];
    for (let i = 0; i < 110; i++) {
      const a = -Math.PI * Math.random();
      const sp = 4 + Math.random() * 11;
      this.confetti.push({
        x: x + (Math.random() - 0.5) * 260,
        y: y - 20,
        vx: Math.cos(a) * sp + (Math.random() - 0.5) * 4,
        vy: Math.sin(a) * sp - 3,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.25,
        w: 7 + Math.random() * 6,
        h: 4 + Math.random() * 5,
        color: colors[i % colors.length],
        life: 1.0
      });
    }
  }

  init(participants) {
    this.participantsData = (participants || []).map((p) => ({ ...p }));
    this.generateMap();
    this.running = true;
    this.lastTime = performance.now();
    this._loop();
  }

  setParticipants(participants) {
    this.participantsData = (participants || []).map((p) => ({ ...p }));
    this.generateMap();
  }

  setJoinOpen(open) {
    this.joinOpen = !!open;
  }

  joinFromChat(username, avatarUrl, palette) {
    if (!this.joinOpen || this.raceState !== 'ready') {
      return { ok: false, message: 'Katılım kapandı! Yeni turda katılabilirsin.' };
    }
    const clean = (username || '').trim().slice(0, 16);
    if (!clean) return { ok: false };

    const exists = this.participantsData.find((p) => p.name.toLowerCase() === clean.toLowerCase());
    if (exists) {
      if (avatarUrl) exists.avatarUrl = avatarUrl;
      return { ok: false };
    }
    if (this.participantsData.length >= 16) {
      return { ok: false, message: 'Bilye yarışı dolu (Maks. 16 kişi)!' };
    }

    const p = {
      name: clean,
      color: palette[this.participantsData.length % palette.length],
      avatarUrl: avatarUrl || ''
    };
    this.participantsData.push(p);
    this._spawnSingleMarble(p, this.participantsData.length - 1);
    this._emitTelemetry();
    return { ok: true, participants: this.participantsData };
  }

  generateMap() {
    World.clear(this.world, false);
    this.marbles = [];
    this.spinners = [];
    this.gateBodies = [];
    this.confetti = [];
    this.sparks = [];
    this.gateOpenProgress = 0;
    this.raceState = 'ready';
    this.cameraY = 160;

    // 1. Starting Chamber + Gate
    const wallOpt = { isStatic: true, restitution: 0.5, friction: 0.05, renderColor: '#334155', label: 'wall' };
    const gateLeft = Bodies.rectangle(TRACK_W * 0.28, 300, TRACK_W * 0.48, 18, {
      isStatic: true,
      restitution: 0.4,
      renderColor: '#f59e0b',
      label: 'gate'
    });
    const gateRight = Bodies.rectangle(TRACK_W * 0.72, 300, TRACK_W * 0.48, 18, {
      isStatic: true,
      restitution: 0.4,
      renderColor: '#f59e0b',
      label: 'gate'
    });
    this.gateBodies = [gateLeft, gateRight];
    World.add(this.world, this.gateBodies);

    // 2. Procedurally shuffled obstacle zones!
    const zoneBuilders = [
      (y) => this._buildPlinkoZone(y),
      (y) => this._buildSpinnerZone(y),
      (y) => this._buildFunnelZone(y),
      (y) => this._buildBumperZone(y),
      (y) => this._buildZigzagZone(y),
      (y) => this._buildTripleSpinnerZone(y)
    ];

    // Shuffle zones so every "Yeni Harita Oluştur" produces a fresh track!
    for (let i = zoneBuilders.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [zoneBuilders[i], zoneBuilders[j]] = [zoneBuilders[j], zoneBuilders[i]];
    }

    let curY = 390;
    for (const build of zoneBuilders) {
      curY = build(curY);
    }
    // Final sprint plinko before finish
    curY = this._buildPlinkoZone(curY, 4);
    this.finishY = curY + 120;

    // Side boundary walls & floor
    const totalH = this.finishY + 340;
    const leftWall = Bodies.rectangle(-16, totalH / 2, 32, totalH + 200, wallOpt);
    const rightWall = Bodies.rectangle(TRACK_W + 16, totalH / 2, 32, totalH + 200, wallOpt);
    const floor = Bodies.rectangle(TRACK_W / 2, this.finishY + 200, TRACK_W + 80, 40, wallOpt);
    World.add(this.world, [leftWall, rightWall, floor]);

    // Spawn all current participants into the top starting chamber
    for (let i = 0; i < this.participantsData.length; i++) {
      this._spawnSingleMarble(this.participantsData[i], i);
    }

    this.onStateChange?.('ready');
    this._emitTelemetry();
  }

  _buildPlinkoZone(startY, rows = 5) {
    const pegColors = ['#38bdf8', '#22d3ee', '#818cf8'];
    for (let r = 0; r < rows; r++) {
      const cols = r % 2 === 0 ? 7 : 6;
      const spacing = (TRACK_W - 110) / (cols - 1);
      const offsetX = r % 2 === 0 ? 55 : 55 + spacing / 2;
      for (let c = 0; c < cols; c++) {
        const px = offsetX + c * spacing;
        const py = startY + r * 72;
        const isTri = (r + c) % 4 === 0;
        const peg = isTri
          ? Bodies.polygon(px, py, 3, 13, { isStatic: true, restitution: 0.92, renderColor: '#34d399', label: 'peg' })
          : Bodies.circle(px, py, 9, { isStatic: true, restitution: 0.92, renderColor: pegColors[r % pegColors.length], label: 'peg' });
        World.add(this.world, peg);
      }
    }
    return startY + rows * 72 + 70;
  }

  _buildSpinnerZone(startY) {
    const configs = [
      { x: TRACK_W * 0.28, y: startY + 70, len: 175, speed: 0.038, color: '#f472b6' },
      { x: TRACK_W * 0.72, y: startY + 70, len: 175, speed: -0.038, color: '#fbbf24' },
      { x: TRACK_W * 0.5, y: startY + 230, len: 210, speed: 0.044, color: '#38bdf8' }
    ];
    for (const cfg of configs) {
      const barA = Bodies.rectangle(cfg.x, cfg.y, cfg.len, 14, { isStatic: true, restitution: 0.75, renderColor: cfg.color, label: 'spinner' });
      const barB = Bodies.rectangle(cfg.x, cfg.y, 14, cfg.len, { isStatic: true, restitution: 0.75, renderColor: cfg.color, label: 'spinner' });
      World.add(this.world, [barA, barB]);
      this.spinners.push({ body: barA, speed: cfg.speed });
      this.spinners.push({ body: barB, speed: cfg.speed });
    }
    return startY + 380;
  }

  _buildTripleSpinnerZone(startY) {
    const configs = [
      { x: TRACK_W * 0.22, y: startY + 80, len: 145, speed: -0.045, color: '#a855f7' },
      { x: TRACK_W * 0.50, y: startY + 120, len: 165, speed: 0.048, color: '#22c55e' },
      { x: TRACK_W * 0.78, y: startY + 80, len: 145, speed: -0.045, color: '#a855f7' }
    ];
    for (const cfg of configs) {
      const bar = Bodies.rectangle(cfg.x, cfg.y, cfg.len, 14, { isStatic: true, restitution: 0.8, renderColor: cfg.color, label: 'spinner' });
      World.add(this.world, bar);
      this.spinners.push({ body: bar, speed: cfg.speed });
    }
    return startY + 270;
  }

  _buildFunnelZone(startY) {
    const leftRamp = Bodies.rectangle(TRACK_W * 0.22, startY + 70, 260, 16, {
      isStatic: true, angle: 0.42, restitution: 0.4, friction: 0.02, renderColor: '#fb923c', label: 'ramp'
    });
    const rightRamp = Bodies.rectangle(TRACK_W * 0.78, startY + 70, 260, 16, {
      isStatic: true, angle: -0.42, restitution: 0.4, friction: 0.02, renderColor: '#fb923c', label: 'ramp'
    });
    // Center splitter peg right below the funnel throat
    const splitter = Bodies.polygon(TRACK_W * 0.5, startY + 185, 3, 22, {
      isStatic: true, angle: Math.PI / 6, restitution: 0.85, renderColor: '#fde047', label: 'peg'
    });
    World.add(this.world, [leftRamp, rightRamp, splitter]);
    return startY + 290;
  }

  _buildBumperZone(startY) {
    const bumpers = [
      [TRACK_W * 0.25, startY + 60, 26],
      [TRACK_W * 0.75, startY + 60, 26],
      [TRACK_W * 0.50, startY + 145, 30],
      [TRACK_W * 0.22, startY + 235, 24],
      [TRACK_W * 0.78, startY + 235, 24]
    ];
    for (const [bx, by, br] of bumpers) {
      const b = Bodies.circle(bx, by, br, {
        isStatic: true,
        restitution: 1.35,
        renderColor: '#ec4899',
        label: 'bumper'
      });
      World.add(this.world, b);
    }
    return startY + 340;
  }

  _buildZigzagZone(startY) {
    const shelves = [
      { x: TRACK_W * 0.36, y: startY + 55, w: 360, angle: 0.22 },
      { x: TRACK_W * 0.64, y: startY + 175, w: 360, angle: -0.22 },
      { x: TRACK_W * 0.36, y: startY + 295, w: 360, angle: 0.22 }
    ];
    for (const s of shelves) {
      const r = Bodies.rectangle(s.x, s.y, s.w, 15, {
        isStatic: true,
        angle: s.angle,
        restitution: 0.35,
        friction: 0.02,
        renderColor: '#2dd4bf',
        label: 'ramp'
      });
      World.add(this.world, r);
    }
    return startY + 415;
  }

  _spawnSingleMarble(p, index) {
    const col = index % 6;
    const row = Math.floor(index / 6);
    const sx = 95 + col * 84 + (Math.random() - 0.5) * 18;
    const sy = 100 + row * 48 + (Math.random() - 0.5) * 10;

    const body = Bodies.circle(sx, sy, MARBLE_R, {
      restitution: 0.68,
      friction: 0.008,
      frictionAir: 0.004,
      density: 0.004,
      label: 'marble'
    });
    World.add(this.world, body);

    this.marbles.push({
      index,
      name: p.name,
      color: p.color || '#38bdf8',
      avatarUrl: p.avatarUrl || '',
      avatarEntry: this._getAvatarImage(p.avatarUrl),
      wins: this.getWins(p.name),
      body,
      trail: [],
      stuckTimer: 0,
      finished: false,
      finishTime: 0,
      rank: index + 1
    });
  }

  startRace() {
    if (this.raceState !== 'ready' || this.marbles.length === 0) return;
    this.joinOpen = false;
    this.raceState = 'racing';
    this.raceElapsed = 0;
    this.finishOrder = [];
    this.onStateChange?.('racing');
    this.audio.clack(0.9, true);
  }

  togglePause() {
    if (this.raceState === 'racing') {
      this.raceState = 'paused';
      this.onStateChange?.('paused');
    } else if (this.raceState === 'paused') {
      this.raceState = 'racing';
      this.onStateChange?.('racing');
    }
  }

  _loop() {
    if (!this.running || this.disposed) return;
    this.rafId = requestAnimationFrame(() => this._loop());

    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.04);
    this.lastTime = now;

    this.fpsFrames++;
    this.fpsAccum += dt;
    if (this.fpsAccum >= 0.5) {
      this.onFps?.(Math.round(this.fpsFrames / this.fpsAccum));
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }

    if (this.raceState !== 'paused') {
      this._stepPhysics(dt);
    }

    this._render();

    this.telemetryAccum += dt;
    if (this.telemetryAccum >= 0.12) {
      this.telemetryAccum = 0;
      this._emitTelemetry();
    }
  }

  _stepPhysics(dt) {
    // Rotate spinners continuously
    for (const s of this.spinners) {
      Body.rotate(s.body, s.speed * (dt * 60));
    }

    // Open starting gate smoothly when racing begins
    if (this.raceState === 'racing' && this.gateOpenProgress < 1 && this.gateBodies.length === 2) {
      this.gateOpenProgress = Math.min(1, this.gateOpenProgress + dt * 2.5);
      const slide = this.gateOpenProgress * 220;
      Body.setPosition(this.gateBodies[0], { x: TRACK_W * 0.28 - slide, y: 300 });
      Body.setPosition(this.gateBodies[1], { x: TRACK_W * 0.72 + slide, y: 300 });
    }

    Engine.update(this.engine, dt * 1000);

    if (this.raceState === 'racing') {
      this.raceElapsed += dt;
      let firstWinner = null;

      for (const m of this.marbles) {
        // Motion trail
        m.trail.push({ x: m.body.position.x, y: m.body.position.y });
        if (m.trail.length > 14) m.trail.shift();

        // Anti-stuck nudge
        const spd = Math.hypot(m.body.velocity.x, m.body.velocity.y);
        if (spd < 0.35 && !m.finished) {
          m.stuckTimer += dt;
          if (m.stuckTimer > 1.2) {
            m.stuckTimer = 0;
            Body.setVelocity(m.body, { x: (Math.random() - 0.5) * 6, y: -3.5 });
          }
        } else {
          m.stuckTimer = 0;
        }

        if (!m.finished && m.body.position.y >= this.finishY) {
          m.finished = true;
          m.finishTime = this.raceElapsed;
          this.finishOrder.push(m);
          if (this.finishOrder.length === 1) {
            firstWinner = m;
          }
        }
      }

      // Sort live rankings (lowest Y = furthest ahead!)
      const sorted = [...this.marbles].sort((a, b) => {
        if (a.finished && b.finished) return a.finishTime - b.finishTime;
        if (a.finished) return -1;
        if (b.finished) return 1;
        return b.body.position.y - a.body.position.y;
      });
      sorted.forEach((m, idx) => { m.rank = idx + 1; });

      // Smoothly follow leading marble
      if (sorted[0]) {
        const targetY = Math.max(160, Math.min(this.finishY - 120, sorted[0].body.position.y));
        this.cameraY += (targetY - this.cameraY) * Math.min(1, dt * 6);
      }

      if (firstWinner) {
        this.raceState = 'finished';
        const newWins = this.addWin(firstWinner.name);
        firstWinner.wins = newWins;
        this._spawnConfetti(firstWinner.body.position.x, this.finishY);
        this.audio.winFanfare();
        this.onStateChange?.('finished');
        this._emitTelemetry();
        this.onFinish?.(sorted, firstWinner);
      }
    }

    // Update sparks & confetti
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.x += s.vx; s.y += s.vy; s.life -= dt * 2.5;
      if (s.life <= 0) this.sparks.splice(i, 1);
    }
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.x += c.vx; c.y += c.vy; c.vy += 0.24; c.rot += c.vRot; c.life -= dt * 0.4;
      if (c.life <= 0) this.confetti.splice(i, 1);
    }
  }

  _render() {
    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;

    // Vibrant deep arcade gradient background
    const grad = ctx.createLinearGradient(0, 0, 0, ch);
    grad.addColorStop(0, '#0b1026');
    grad.addColorStop(0.5, '#131b3a');
    grad.addColorStop(1, '#090d1f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cw, ch);

    // Compute scale so TRACK_W fits cleanly with subtle side padding in both 9:16 and 16:9!
    const scale = Math.min((cw - 24) / TRACK_W, 1.35);
    const offsetX = (cw - TRACK_W * scale) / 2;
    const offsetY = ch * 0.42 - this.cameraY * scale;

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    // Subtle track corridor background
    ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.fillRect(0, 0, TRACK_W, this.finishY + 260);

    // Checkered Finish Line
    const sq = 20;
    for (let x = 0; x < TRACK_W; x += sq) {
      for (let r = 0; r < 2; r++) {
        ctx.fillStyle = ((x / sq + r) % 2 === 0) ? '#ffffff' : '#0f172a';
        ctx.fillRect(x, this.finishY + r * sq, sq, sq);
      }
    }

    // Draw all static & kinematic bodies (pegs, ramps, spinners, bumpers, gates, walls)
    const bodies = Matter.Composite.allBodies(this.world);
    for (const b of bodies) {
      if (b.label === 'marble') continue;
      ctx.beginPath();
      const verts = b.vertices;
      ctx.moveTo(verts[0].x, verts[0].y);
      for (let i = 1; i < verts.length; i++) ctx.lineTo(verts[i].x, verts[i].y);
      ctx.closePath();

      ctx.fillStyle = b.renderColor || '#64748b';
      if (b.label === 'bumper' || b.label === 'spinner') {
        ctx.shadowColor = b.renderColor;
        ctx.shadowBlur = 14;
      } else {
        ctx.shadowBlur = 0;
      }
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Draw marble trails
    for (const m of this.marbles) {
      if (m.trail.length < 2) continue;
      for (let i = 1; i < m.trail.length; i++) {
        const a = (i / m.trail.length) * 0.42;
        ctx.strokeStyle = m.color;
        ctx.globalAlpha = a;
        ctx.lineWidth = (i / m.trail.length) * MARBLE_R * 1.1;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(m.trail[i - 1].x, m.trail[i - 1].y);
        ctx.lineTo(m.trail[i].x, m.trail[i].y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // Draw marbles (with YouTube circular profile photo if available!)
    for (const m of this.marbles) {
      const { x, y } = m.body.position;
      ctx.save();
      ctx.translate(x, y);

      // Outer neon ring
      ctx.beginPath();
      ctx.arc(0, 0, MARBLE_R, 0, Math.PI * 2);
      ctx.fillStyle = m.color;
      ctx.shadowColor = m.color;
      ctx.shadowBlur = 12;
      ctx.fill();
      ctx.shadowBlur = 0;

      if (m.avatarEntry && m.avatarEntry.loaded) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, MARBLE_R - 3, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(m.avatarEntry.img, -(MARBLE_R - 3), -(MARBLE_R - 3), (MARBLE_R - 3) * 2, (MARBLE_R - 3) * 2);
        ctx.restore();
      } else {
        // Glossy inner circle + initial
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.beginPath();
        ctx.arc(-4, -5, MARBLE_R * 0.38, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#09101d';
        ctx.font = '900 13px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(m.name.slice(0, 2).toUpperCase(), 0, 1);
      }

      ctx.strokeStyle = m.wins > 0 ? '#fde047' : '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, MARBLE_R, 0, Math.PI * 2);
      ctx.stroke();

      // Floating name tag above marble
      const tag = m.wins > 0 ? `👑${m.wins} ${m.name.slice(0, 10)}` : m.name.slice(0, 10);
      ctx.font = '700 11px Segoe UI, sans-serif';
      const tw = ctx.measureText(tag).width + 10;
      ctx.fillStyle = 'rgba(9, 16, 29, 0.82)';
      ctx.beginPath();
      ctx.roundRect(-tw / 2, -MARBLE_R - 20, tw, 16, 6);
      ctx.fill();
      ctx.fillStyle = m.wins > 0 ? '#fde047' : '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, 0, -MARBLE_R - 12);

      ctx.restore();
    }

    // Sparks
    for (const s of this.sparks) {
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Confetti
    for (const c of this.confetti) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, c.life);
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }

    ctx.restore();
  }

  _emitTelemetry() {
    const list = this.marbles.map((m) => ({
      index: m.index,
      name: m.name,
      color: m.color,
      wins: m.wins,
      rank: m.rank,
      progress: Math.max(0, Math.min(100, Math.round((m.body.position.y / this.finishY) * 100))),
      finished: m.finished,
      finishTime: m.finishTime
    }));
    this.onTelemetry?.(list);
  }

  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.canvas.width = Math.max(1, Math.floor(w * dpr));
    this.canvas.height = Math.max(1, Math.floor(h * dpr));
  }

  _bindEvents() {
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
  }

  pause() {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }

  resume() {
    if (this.disposed || this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this._loop();
  }

  dispose() {
    this.disposed = true;
    this.pause();
    window.removeEventListener('resize', this._onResize);
  }
}
