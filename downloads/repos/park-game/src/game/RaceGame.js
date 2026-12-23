import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';
import { MAP_ZHZ_SCALE, TRACK_CENTERLINE_RAW } from './trackData.js';

THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

function getGlbUrl(fileName) {
  if (window.desktopAPI && window.desktopAPI.isElectron) {
    return `glb://assets/${encodeURIComponent(fileName)}`;
  }
  return `/glb/${encodeURIComponent(fileName)}`;
}

export const RACE_CARS = [
  {
    id: 'hyper_gt',
    name: 'Hyper GT',
    file: 'ergoninane-fast-71.glb',
    color: '#ef4444',
    baseSpeed: 58,
    yawFix: 0,
    targetLength: 5.0
  },
  {
    id: 'mister_beef',
    name: 'Mister Beef',
    file: 'ergoninane-fast-72.glb',
    color: '#f59e0b',
    baseSpeed: 57,
    yawFix: 0,
    targetLength: 5.2
  },
  {
    id: 'fast_charger',
    name: 'Fast Charger',
    file: 'ergoninane-fast-74.glb',
    color: '#38bdf8',
    baseSpeed: 59,
    yawFix: 0,
    targetLength: 5.1
  },
  {
    id: 'wings_freedom',
    name: 'Wings of Freedom',
    file: 'wings_of_freedom-car-2721.glb',
    color: '#a855f7',
    baseSpeed: 57.5,
    yawFix: Math.PI / 2,
    targetLength: 5.0
  }
];

// Real racing 2-2-2 grid lanes (left & right pairs well inside road edges!)
const LANE_OFFSETS = [-2.7, 2.7];

function createNameplateSprite(name, color, wins = 0) {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 72;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = 'rgba(9, 16, 29, 0.88)';
  ctx.strokeStyle = wins > 0 ? '#fbbf24' : color;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(8, 8, 304, 56, 26);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(34, 36, 9, 0, Math.PI * 2);
  ctx.fill();

  const label = wins > 0 ? `👑${wins} ${name.slice(0, 12)}` : name.slice(0, 14);
  ctx.fillStyle = wins > 0 ? '#fde68a' : '#ffffff';
  ctx.font = 'bold 26px Segoe UI, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(label, 52, 37);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(6.2, 1.45, 1);
  sprite.renderOrder = 20;
  return sprite;
}

class RaceAudio {
  constructor() {
    this.ctx = null;
  }
  beep(freq = 520, dur = 0.14, gainVal = 0.08) {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') this.ctx.resume();
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
      gain.gain.setValueAtTime(gainVal, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + dur);
    } catch {}
  }
}

export class RaceGame {
  constructor({ container, onProgress, onStateChange, onTelemetry, onCountdown, onFinish, onFps }) {
    this.container = container;
    this.onProgress = onProgress;
    this.onStateChange = onStateChange;
    this.onTelemetry = onTelemetry;
    this.onCountdown = onCountdown;
    this.onFinish = onFinish;
    this.onFps = onFps;

    this.audio = new RaceAudio();
    this.running = false;
    this.disposed = false;
    this.rafId = null;
    this.clock = new THREE.Clock();

    this.totalLaps = 1;
    this.raceState = 'ready';
    this.speedMultiplier = 1.0;
    this.winCounts = this._loadWinCounts();
    this.participantsData = [];

    // Kullanıcı değiştirmedikçe daima Ters #1 Takip Kamerası!
    this.viewMode = 'leader-reverse';
    this.camPage = 0;
    this.isPortrait = false;
    this.joinOpen = true;

    // Close chase camera behind #1 leader so buildings never block the view!
    this.overviewYawOffset = 0;
    this.overviewHeight = 7.2;
    this.overviewDist = 14.5;
    this.overviewLookSmooth = new THREE.Vector3();
    this.isDragging = false;
    this.lastMouse = { x: 0, y: 0 };

    this.buildingCollider = null;
    this.carTemplates = [];
    this.cars = [];
    this.carCameras = [];
    this.trackCurve = null;
    this.trackLength = 1200;
    this.trackCenter = new THREE.Vector3();

    this.raycaster = new THREE.Raycaster();
    this.raycaster.firstHitOnly = true;
    this.upVec = new THREE.Vector3(0, 1, 0);
    this.tempPos = new THREE.Vector3();
    this.tempTan = new THREE.Vector3();
    this.tempRight = new THREE.Vector3();
    this.tempLook = new THREE.Vector3();
    this.tempDir = new THREE.Vector3();
    this.telemetryAccum = 0;
    this.fpsFrames = 0;
    this.fpsAccum = 0;

    this._bindEvents();
  }

  async init(participants, isPortrait = false) {
    this.isPortrait = !!isPortrait;
    this._setupScene();
    this._buildTrackCurve();

    const loader = new GLTFLoader();

    this.onProgress?.(10, 'Yarış pisti (Map ZHZ) yükleniyor...');
    const mapGltf = await this._loadGLB(loader, 'map_zhz.glb', (p) => {
      this.onProgress?.(10 + Math.round(p * 40), 'Yarış pisti yükleniyor...');
    });

    this.mapRoot = new THREE.Group();
    this.mapRoot.add(mapGltf.scene);
    this.mapRoot.scale.setScalar(MAP_ZHZ_SCALE);
    this.scene.add(this.mapRoot);
    this.mapRoot.updateMatrixWorld(true);
    this._buildBuildingCollider(this.mapRoot);

    this._addStartFinishGate();

    const step = 45 / RACE_CARS.length;
    for (let i = 0; i < RACE_CARS.length; i++) {
      const cfg = RACE_CARS[i];
      const baseP = 52 + Math.round(i * step);
      this.onProgress?.(baseP, `${cfg.name} modeli yükleniyor...`);
      const gltf = await this._loadGLB(loader, cfg.file, (p) => {
        this.onProgress?.(baseP + Math.round(p * (step - 2)), `${cfg.name} hazırlanıyor...`);
      });
      this.carTemplates.push(this._prepareCarTemplate(cfg, gltf.scene));
    }

    this.setParticipants(participants);
    this.onProgress?.(100, 'Pist ve yarışmacılar hazır!');

    this.running = true;
    this.clock.start();
    this._animate();
  }

  _setupScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x6fb7e9);
    this.scene.fog = new THREE.FogExp2(0x9fd0f5, 0.00055);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.overviewCamera = new THREE.PerspectiveCamera(58, w / h, 0.4, 9000);
    this.reverseLeaderCamera = new THREE.PerspectiveCamera(62, w / h, 0.4, 9000);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.15));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    const hemi = new THREE.HemisphereLight(0xe6f6ff, 0x3b4856, 1.45);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff6e0, 2.0);
    sun.position.set(220, 340, 180);
    this.scene.add(sun);

    const fill = new THREE.DirectionalLight(0x9bcaff, 0.7);
    fill.position.set(-200, 140, -160);
    this.scene.add(fill);
  }

  // Build BVH collider over map buildings/walls so cameras NEVER clip inside buildings!
  _buildBuildingCollider(root) {
    const geos = [];
    root.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry) return;
      const n = (obj.name || '').toLowerCase();
      if (n.includes('sky') || n.includes('road') || n.includes('mini')) return;
      const g = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
      const posOnly = new THREE.BufferGeometry();
      posOnly.setAttribute('position', g.getAttribute('position'));
      posOnly.applyMatrix4(obj.matrixWorld);
      geos.push(posOnly);
      g.dispose();
    });
    if (geos.length > 0) {
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (merged) {
        merged.computeBoundsTree();
        this.buildingCollider = new THREE.Mesh(merged, new THREE.MeshBasicMaterial({ visible: false }));
      }
    }
  }

  // Pull camera cleanly in front of any wall/building between target and desired camera pos
  _avoidBuildingClip(targetPos, desiredCamPos) {
    if (!this.buildingCollider) return desiredCamPos;
    this.tempDir.subVectors(desiredCamPos, targetPos);
    const dist = this.tempDir.length();
    if (dist < 1.0) return desiredCamPos;
    this.tempDir.divideScalar(dist);
    this.raycaster.set(targetPos, this.tempDir);
    this.raycaster.far = dist;
    const hits = this.raycaster.intersectObject(this.buildingCollider, false);
    if (hits.length > 0 && hits[0].distance < dist) {
      const safeDist = Math.max(4.5, hits[0].distance - 1.2);
      desiredCamPos.copy(targetPos).addScaledVector(this.tempDir, safeDist);
    }
    return desiredCamPos;
  }

  _buildTrackCurve() {
    const pts = TRACK_CENTERLINE_RAW.map(([x, y, z]) => new THREE.Vector3(x * MAP_ZHZ_SCALE, y * MAP_ZHZ_SCALE, z * MAP_ZHZ_SCALE));
    this.trackCurve = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.5);
    this.trackLength = this.trackCurve.getLength();

    const box = new THREE.Box3();
    for (const p of pts) box.expandByPoint(p);
    box.getCenter(this.trackCenter);
  }

  _addStartFinishGate() {
    const startPt = this.trackCurve.getPointAt(0);
    const startTan = this.trackCurve.getTangentAt(0).normalize();
    const angle = Math.atan2(startTan.x, startTan.z);

    const gate = new THREE.Group();
    gate.position.set(startPt.x, startPt.y + 0.08, startPt.z);
    gate.rotation.y = angle;

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const sq = 16;
    for (let y = 0; y < 64; y += sq) {
      for (let x = 0; x < 256; x += sq) {
        ctx.fillStyle = ((x / sq + y / sq) % 2 === 0) ? '#ffffff' : '#111827';
        ctx.fillRect(x, y, sq, sq);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(21, 3.6),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
    );
    strip.rotation.x = -Math.PI / 2;
    strip.position.y = 0.06;
    gate.add(strip);

    const pillarGeo = new THREE.BoxGeometry(0.9, 9.5, 0.9);
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.3, roughness: 0.4 });
    const leftP = new THREE.Mesh(pillarGeo, pillarMat);
    leftP.position.set(-11, 4.75, 0);
    const rightP = new THREE.Mesh(pillarGeo, pillarMat);
    rightP.position.set(11, 4.75, 0);
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(23, 2.2, 0.9),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0x78350f, emissiveIntensity: 0.35 })
    );
    banner.position.set(0, 9.8, 0);
    gate.add(leftP, rightP, banner);

    this.scene.add(gate);
  }

  _loadGLB(loader, fileName, onPct) {
    const url = getGlbUrl(fileName);
    return new Promise((resolve, reject) => {
      loader.load(
        url,
        (gltf) => resolve(gltf),
        (xhr) => {
          if (xhr.total > 0 && onPct) onPct(Math.min(1, xhr.loaded / xhr.total));
        },
        (err) => reject(err)
      );
    });
  }

  _prepareCarTemplate(cfg, modelScene) {
    modelScene.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });

    const orientGroup = new THREE.Group();
    orientGroup.add(modelScene);
    orientGroup.rotation.y = cfg.yawFix || 0;
    orientGroup.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(orientGroup);
    const size = new THREE.Vector3();
    box.getSize(size);
    const scale = cfg.targetLength / Math.max(size.x, size.z, 0.001);

    const holder = new THREE.Group();
    holder.add(orientGroup);
    holder.scale.setScalar(scale);
    holder.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(holder);
    const scaledCenter = new THREE.Vector3();
    scaledBox.getCenter(scaledCenter);
    holder.position.set(-scaledCenter.x, -scaledBox.min.y + 0.12, -scaledCenter.z);

    return { cfg, holder };
  }

  _loadWinCounts() {
    try {
      return JSON.parse(localStorage.getItem('race_win_counts_v1') || '{}');
    } catch {
      return {};
    }
  }

  _saveWinCounts() {
    try {
      localStorage.setItem('race_win_counts_v1', JSON.stringify(this.winCounts));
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

  setParticipants(participants) {
    for (const c of this.cars) {
      this.scene.remove(c.root);
    }
    this.cars = [];
    this.carCameras = [];
    this.camPage = 0;

    const list = participants && participants.length > 0
      ? participants.map((p) => ({ ...p }))
      : RACE_CARS.map((c, i) => ({ name: c.name, color: c.color, modelIndex: i }));
    this.participantsData = list;

    const ringGeo = new THREE.RingGeometry(2.1, 2.8, 20);

    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const tpl = this.carTemplates[p.modelIndex % this.carTemplates.length];
      const baseCfg = tpl.cfg;

      const laneIdx = i % 2;
      const rowIdx = Math.floor(i / 2);
      const wins = this.getWins(p.name);

      const cfg = {
        ...baseCfg,
        name: p.name,
        color: p.color || baseCfg.color,
        laneOffset: LANE_OFFSETS[laneIdx],
        startBackOffset: rowIdx * 9.0 + laneIdx * 1.4,
        wins
      };

      const root = new THREE.Group();
      const clonedHolder = tpl.holder.clone(true);
      clonedHolder.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
      root.add(clonedHolder);

      const wheels = [];
      clonedHolder.traverse((obj) => {
        if (obj.name && obj.name.toLowerCase().includes('wheel')) wheels.push(obj);
      });

      const marker = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({ color: cfg.color, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
      );
      marker.rotation.x = -Math.PI / 2;
      marker.position.y = 0.22;
      root.add(marker);

      const nameSprite = createNameplateSprite(cfg.name, cfg.color, wins);
      nameSprite.position.set(0, 3.85, 0);
      root.add(nameSprite);

      this.cars.push({
        index: i,
        config: cfg,
        root,
        nameSprite,
        wheels,
        distance: -cfg.startBackOffset,
        speed: 0,
        targetSpeed: cfg.baseSpeed,
        surgeTimer: 1.4 + Math.random() * 2.5,
        surgeBoost: 0,
        finished: false,
        finishTime: 0,
        rank: i + 1
      });
      this.scene.add(root);

      const cam = new THREE.PerspectiveCamera(58, 16 / 9, 0.4, 4000);
      this.carCameras.push(cam);
    }

    this.resetRace();
  }

  setJoinOpen(open) {
    this.joinOpen = !!open;
  }

  joinFromChat(username, carNum, palette) {
    if (!this.joinOpen || this.raceState === 'racing' || this.raceState === 'countdown') {
      return { ok: false, message: 'Yarış başladı! Yeni turda katılabilirsin.' };
    }
    const cleanName = (username || '').trim().slice(0, 16);
    if (!cleanName) return { ok: false, message: 'Geçerli bir isim yaz.' };

    const modelIndex = Math.max(0, Math.min(RACE_CARS.length - 1, (Number(carNum) || 1) - 1));
    const existingIdx = this.participantsData.findIndex((p) => p.name.toLowerCase() === cleanName.toLowerCase());

    if (existingIdx !== -1) {
      this.participantsData[existingIdx].modelIndex = modelIndex;
      this.setParticipants(this.participantsData);
      return { ok: true, participants: this.participantsData, message: `${cleanName} aracını ${RACE_CARS[modelIndex].name} olarak değiştirdi!` };
    }

    if (this.participantsData.length >= 10) {
      return { ok: false, message: 'Yarış dolu (Maksimum 10 yarışmacı)!' };
    }

    const color = palette[this.participantsData.length % palette.length];
    this.participantsData.push({ name: cleanName, color, modelIndex });
    this.setParticipants(this.participantsData);
    return { ok: true, participants: this.participantsData, message: `${cleanName}, ${RACE_CARS[modelIndex].name} ile yarışa katıldı!` };
  }

  getSubgridCarIndices() {
    const start = this.camPage * 4;
    const res = [];
    for (let s = 0; s < 4; s++) {
      const idx = start + s;
      res.push(idx < this.cars.length ? idx : null);
    }
    return res;
  }

  nextCamPage() {
    const totalPages = Math.max(1, Math.ceil(this.cars.length / 4));
    this.camPage = (this.camPage + 1) % totalPages;
    return this.camPage;
  }

  resetRace() {
    this.raceState = 'ready';
    this.raceElapsed = 0;
    this.finishOrder = [];

    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      car.distance = -car.config.startBackOffset;
      car.speed = 0;
      car.surgeBoost = 0;
      car.surgeTimer = 1.2 + Math.random() * 2.4;
      car.finished = false;
      car.finishTime = 0;
      car.rank = i + 1;
      // Refresh 3D crown nameplate in case this racer won the previous round!
      const latestWins = this.getWins(car.config.name);
      if (latestWins !== car.config.wins) {
        car.config.wins = latestWins;
        if (car.nameSprite) {
          car.root.remove(car.nameSprite);
          car.nameSprite.material.map?.dispose();
          car.nameSprite.material.dispose();
        }
        car.nameSprite = createNameplateSprite(car.config.name, car.config.color, latestWins);
        car.nameSprite.position.set(0, 3.85, 0);
        car.root.add(car.nameSprite);
      }
      this._placeCarOnTrack(car);
    }

    this._updateCarCameras(1);
    this._updateOverviewCamera(1);
    this.onStateChange?.('ready');
    this._emitTelemetry();
  }

  startRace() {
    if (this.raceState === 'racing' || this.raceState === 'countdown') return;
    if (this.raceState === 'finished') this.resetRace();

    this.joinOpen = false;
    this.raceState = 'countdown';
    this.onStateChange?.('countdown');

    const steps = ['3', '2', '1', 'BAŞLA!'];
    steps.forEach((label, idx) => {
      setTimeout(() => {
        if (this.disposed || this.raceState !== 'countdown') return;
        this.onCountdown?.(label);
        this.audio.beep(idx === 3 ? 880 : 480, idx === 3 ? 0.3 : 0.14);
        if (idx === 3) {
          this.raceState = 'racing';
          this.onStateChange?.('racing');
          setTimeout(() => this.onCountdown?.(''), 700);
        }
      }, idx * 800);
    });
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

  setViewMode(mode) {
    this.viewMode = mode;
  }

  setSpeedMultiplier(mult) {
    this.speedMultiplier = mult;
  }

  setPortraitMode(isPortrait) {
    this.isPortrait = !!isPortrait;
    this.resize();
  }

  resize() {
    this._onResize?.();
  }

  _getLeaderCar() {
    if (!this.cars.length) return null;
    return this.cars.find((c) => c.rank === 1) || this.cars[0];
  }

  _placeCarOnTrack(car) {
    const rawT = (car.distance / this.trackLength) % 1;
    const t = rawT < 0 ? rawT + 1 : rawT;

    this.trackCurve.getPointAt(t, this.tempPos);
    this.trackCurve.getTangentAt(t, this.tempTan).normalize();
    this.tempRight.crossVectors(this.upVec, this.tempTan).normalize();

    car.root.position.set(
      this.tempPos.x + this.tempRight.x * car.config.laneOffset,
      this.tempPos.y + 0.05,
      this.tempPos.z + this.tempRight.z * car.config.laneOffset
    );

    const yaw = Math.atan2(this.tempTan.x, this.tempTan.z);
    car.root.rotation.set(0, yaw, 0);
  }

  _animate() {
    if (!this.running || this.disposed) return;
    this.rafId = requestAnimationFrame(() => this._animate());

    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.fpsFrames++;
    this.fpsAccum += dt;
    if (this.fpsAccum >= 0.5) {
      this.onFps?.(Math.round(this.fpsFrames / this.fpsAccum));
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }

    if (this.raceState === 'racing') {
      this._updateRace(dt * this.speedMultiplier);
    }

    this._updateCarCameras(dt);
    this._updateOverviewCamera(dt);
    this._renderViews();

    this.telemetryAccum += dt;
    if (this.telemetryAccum >= 0.14) {
      this.telemetryAccum = 0;
      this._emitTelemetry();
    }
  }

  _updateRace(dt) {
    this.raceElapsed += dt;
    const totalRaceDist = this.trackLength * this.totalLaps;
    let winner = null;

    for (const car of this.cars) {
      car.surgeTimer -= dt;
      if (car.surgeTimer <= 0) {
        car.surgeTimer = 1.6 + Math.random() * 2.8;
        car.surgeBoost = (Math.random() - 0.35) * 18;
      }

      const rawT = (car.distance / this.trackLength) % 1;
      const t = rawT < 0 ? rawT + 1 : rawT;
      const tAhead = (t + 0.015) % 1;
      const tan1 = this.trackCurve.getTangentAt(t);
      const tan2 = this.trackCurve.getTangentAt(tAhead);
      const turnDot = THREE.MathUtils.clamp(tan1.dot(tan2), -1, 1);
      const cornerFactor = THREE.MathUtils.clamp(0.76 + turnDot * 0.24, 0.72, 1.0);

      car.targetSpeed = Math.max(28, (car.config.baseSpeed + car.surgeBoost) * cornerFactor);
      car.speed = THREE.MathUtils.lerp(car.speed, car.targetSpeed, Math.min(1, dt * 1.8));

      car.distance += car.speed * dt;
      this._placeCarOnTrack(car);
      this._spinWheels(car, dt);

      if (!winner && car.distance >= totalRaceDist) {
        car.finished = true;
        car.finishTime = this.raceElapsed;
        winner = car;
      }
    }

    const sorted = [...this.cars].sort((a, b) => b.distance - a.distance);
    sorted.forEach((c, idx) => { c.rank = idx + 1; });

    // Bitiş çizgisine ilk gelen kazanır, yarış ANINDA DURUR!
    if (winner && this.raceState === 'racing') {
      this.raceState = 'finished';
      for (const c of this.cars) c.speed = 0;
      const newWins = this.addWin(winner.config.name);
      winner.config.wins = newWins;
      this.audio.beep(960, 0.32, 0.1);
      this.onStateChange?.('finished');
      this._emitTelemetry();
      this.onFinish?.(sorted, winner);
    }
  }

  _spinWheels(car, dt) {
    if (!car.wheels.length) return;
    const rotDelta = car.speed * dt * 0.85;
    for (const w of car.wheels) w.rotation.x += rotDelta;
  }

  _updateCarCameras(dt) {
    const pMult = this.isPortrait ? 1.32 : 1.0;

    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      const cam = this.carCameras[i];
      const rawT = (car.distance / this.trackLength) % 1;
      const t = rawT < 0 ? rawT + 1 : rawT;

      this.trackCurve.getTangentAt(t, this.tempTan).normalize();

      const target = this.tempLook.set(
        car.root.position.x + this.tempTan.x * 5,
        car.root.position.y + 1.5,
        car.root.position.z + this.tempTan.z * 5
      );

      const desired = this.tempPos.set(
        car.root.position.x - this.tempTan.x * (10.5 * pMult),
        car.root.position.y + (9.5 * pMult),
        car.root.position.z - this.tempTan.z * (10.5 * pMult)
      );

      this._avoidBuildingClip(target, desired);

      if (dt >= 1) cam.position.copy(desired);
      else cam.position.lerp(desired, Math.min(1, dt * 12));

      cam.lookAt(target);
    }
  }

  _updateOverviewCamera(dt = 0.016) {
    const leader = this._getLeaderCar();
    if (!leader) return;

    const rawT = (leader.distance / this.trackLength) % 1;
    const t = rawT < 0 ? rawT + 1 : rawT;
    this.trackCurve.getTangentAt(t, this.tempTan).normalize();

    const pMult = this.isPortrait ? 1.38 : 1.0;
    const lerpAmt = dt >= 1 ? 1 : Math.min(1, dt * 9);

    // 1. GENEL GÖRÜŞ = İlk açılışta 2-2-2 dizili TÜM arabaları gösteren geniş kadraj; yarışta yakın #1 takip!
    const baseYaw = Math.atan2(this.tempTan.x, this.tempTan.z) + this.overviewYawOffset;
    const isGridShowcase = this.raceState === 'ready';
    const extraBack = isGridShowcase ? Math.min(18, Math.floor((this.cars.length - 1) / 2) * 4.5 + 7) : 0;
    const focusDist = (this.overviewDist + extraBack) * pMult;
    const focusHeight = (this.overviewHeight + (isGridShowcase ? 4.5 : 0)) * pMult;

    const lookTarget = this.tempLook.set(
      leader.root.position.x - this.tempTan.x * (isGridShowcase ? extraBack * 0.45 : -6),
      leader.root.position.y + 1.8,
      leader.root.position.z - this.tempTan.z * (isGridShowcase ? extraBack * 0.45 : -6)
    );
    const desired = this.tempPos.set(
      leader.root.position.x - Math.sin(baseYaw) * focusDist,
      leader.root.position.y + focusHeight,
      leader.root.position.z - Math.cos(baseYaw) * focusDist
    );
    this._avoidBuildingClip(lookTarget, desired);

    this.overviewCamera.position.lerp(desired, lerpAmt);
    this.overviewLookSmooth.lerp(lookTarget, lerpAmt);
    this.overviewCamera.lookAt(this.overviewLookSmooth);

    // 2. TERS KAMERA = #1'in önünden geriye bakarak tüm arabaları gören kamera + bina koruması!
    const revTarget = this.tempLook.set(
      leader.root.position.x - this.tempTan.x * 12,
      leader.root.position.y + 1.6,
      leader.root.position.z - this.tempTan.z * 12
    );
    const revDesired = this.tempPos.set(
      leader.root.position.x + this.tempTan.x * (16.5 * pMult),
      leader.root.position.y + (5.8 * pMult),
      leader.root.position.z + this.tempTan.z * (16.5 * pMult)
    );
    this._avoidBuildingClip(leader.root.position, revDesired);
    this.reverseLeaderCamera.position.lerp(revDesired, lerpAmt);
    this.reverseLeaderCamera.lookAt(revTarget);
  }

  _renderViews() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.renderer.setScissorTest(true);

    if (this.viewMode === 'grid') {
      const slots = this.getSubgridCarIndices();
      let rects;

      if (this.isPortrait) {
        const topH = Math.floor(h * 0.56);
        const botH = h - topH;
        const halfW = Math.floor(w / 2);
        const halfBotH = Math.floor(botH / 2);

        this._renderSubView(this.overviewCamera, 0, botH, w, topH);
        rects = [
          [0, halfBotH, halfW, botH - halfBotH],
          [halfW, halfBotH, w - halfW, botH - halfBotH],
          [0, 0, halfW, halfBotH],
          [halfW, 0, w - halfW, halfBotH]
        ];
      } else {
        const leftW = Math.floor(w * 0.56);
        const rightW = w - leftW;
        const halfRW = Math.floor(rightW / 2);
        const halfH = Math.floor(h / 2);

        this._renderSubView(this.overviewCamera, 0, 0, leftW, h);
        rects = [
          [leftW, halfH, halfRW, h - halfH],
          [leftW + halfRW, halfH, rightW - halfRW, h - halfH],
          [leftW, 0, halfRW, halfH],
          [leftW + halfRW, 0, rightW - halfRW, halfH]
        ];
      }

      for (let s = 0; s < 4; s++) {
        const carIdx = slots[s];
        const [rx, ry, rw, rh] = rects[s];
        const cam = carIdx !== null && this.carCameras[carIdx] ? this.carCameras[carIdx] : this.overviewCamera;
        this._renderSubView(cam, rx, ry, rw, rh);
      }
    } else if (this.viewMode === 'overview') {
      this._renderSubView(this.overviewCamera, 0, 0, w, h);
    } else if (this.viewMode === 'leader-reverse') {
      this._renderSubView(this.reverseLeaderCamera, 0, 0, w, h);
    } else if (this.viewMode.startsWith('car-')) {
      const idx = Number(this.viewMode.split('-')[1]) || 0;
      this._renderSubView(this.carCameras[idx] || this.overviewCamera, 0, 0, w, h);
    }

    this.renderer.setScissorTest(false);
  }

  _renderSubView(camera, x, y, width, height) {
    if (width <= 0 || height <= 0) return;
    const aspect = width / height;
    camera.aspect = aspect;
    // Automatically widen vertical FOV in narrow/portrait viewports so cars aren't overly zoomed-in!
    camera.fov = aspect < 0.85 ? 78 : aspect < 1.15 ? 68 : 56;
    camera.updateProjectionMatrix();
    this.renderer.setViewport(x, y, width, height);
    this.renderer.setScissor(x, y, width, height);
    this.renderer.render(this.scene, camera);
  }

  _emitTelemetry() {
    const data = this.cars.map((c) => {
      const lap = Math.min(this.totalLaps, Math.max(1, Math.floor(Math.max(0, c.distance) / this.trackLength) + 1));
      const kmh = Math.round(c.speed * 3.6);
      return {
        index: c.index,
        name: c.config.name,
        color: c.config.color,
        wins: c.config.wins || 0,
        rank: c.rank,
        lap,
        totalLaps: this.totalLaps,
        kmh,
        finished: c.finished,
        finishTime: c.finishTime
      };
    });
    this.onTelemetry?.(data);
  }

  _bindEvents() {
    this._onMouseDown = (e) => {
      if (!this.running || e.target !== this.renderer?.domElement) return;
      this.isDragging = true;
      this.lastMouse = { x: e.clientX, y: e.clientY };
    };
    this._onMouseMove = (e) => {
      if (!this.isDragging || !this.running) return;
      const dx = e.clientX - this.lastMouse.x;
      const dy = e.clientY - this.lastMouse.y;
      this.lastMouse = { x: e.clientX, y: e.clientY };
      this.overviewYawOffset -= dx * 0.006;
      this.overviewHeight = THREE.MathUtils.clamp(this.overviewHeight + dy * 0.1, 4.5, 42);
    };
    this._onMouseUp = () => { this.isDragging = false; };
    this._onWheel = (e) => {
      if (!this.running || e.target !== this.renderer?.domElement) return;
      this.overviewDist = THREE.MathUtils.clamp(this.overviewDist + e.deltaY * 0.03, 9, 46);
    };
    this._onResize = () => {
      if (!this.renderer) return;
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.renderer.setSize(w, h);
    };

    window.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('mouseup', this._onMouseUp);
    window.addEventListener('wheel', this._onWheel, { passive: true });
    window.addEventListener('resize', this._onResize);
  }

  pause() {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }

  resume() {
    if (this.disposed || this.running) return;
    this.running = true;
    this.clock.getDelta();
    this._animate();
  }

  dispose() {
    this.disposed = true;
    this.pause();
    window.removeEventListener('mousedown', this._onMouseDown);
    window.removeEventListener('mousemove', this._onMouseMove);
    window.removeEventListener('mouseup', this._onMouseUp);
    window.removeEventListener('wheel', this._onWheel);
    window.removeEventListener('resize', this._onResize);
    if (this.renderer) this.renderer.dispose();
  }
}
