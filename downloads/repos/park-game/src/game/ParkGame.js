import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';
import { CHARACTER_CONFIGS, generateContextualReply } from './dialogues.js';

THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

function getGlbUrl(fileName) {
  if (window.desktopAPI && window.desktopAPI.isElectron) {
    return `glb://assets/${encodeURIComponent(fileName)}`;
  }
  return `/glb/${encodeURIComponent(fileName)}`;
}

class SoundFX {
  constructor() {
    this.ctx = null;
  }
  ensure() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }
  blip(freq = 520, dur = 0.08, type = 'sine', gainVal = 0.06) {
    try {
      this.ensure();
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.18, this.ctx.currentTime + dur);
      gain.gain.setValueAtTime(gainVal, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + dur);
    } catch {}
  }
}

export class ParkGame {
  constructor({ container, speechLayer, minimapCanvas, onProgress, onInteractChange, onDialogueOpen, onDialogueClose, onCharacterSwitch, onFps }) {
    this.container = container;
    this.speechLayer = speechLayer;
    this.minimapCanvas = minimapCanvas;
    this.minimapCtx = minimapCanvas.getContext('2d');
    this.onProgress = onProgress;
    this.onInteractChange = onInteractChange;
    this.onDialogueOpen = onDialogueOpen;
    this.onDialogueClose = onDialogueClose;
    this.onCharacterSwitch = onCharacterSwitch;
    this.onFps = onFps;

    this.sfx = new SoundFX();
    this.running = false;
    this.disposed = false;
    this.rafId = null;
    this.clock = new THREE.Clock();

    this.colliderMesh = null;
    this.modelTemplates = [];
    this.characters = [];
    this.activeCharIndex = 0;
    this.dialogueNpc = null;
    this.nearestNpc = null;

    this.keys = new Set();
    this.isPortrait = false;
    this.joinOpen = true;
    this.cameraYaw = 0.4;
    this.cameraPitch = 0.28;
    this.cameraDist = 12.0;

    // İlk girişte F (Serbest Kamera) aktif!
    this.freeCamMode = true;
    this.freeCamPos = new THREE.Vector3();
    this.freeCamYaw = 0.0;
    this.freeCamPitch = -0.25;
    this.isDragging = false;
    this.lastMouse = { x: 0, y: 0 };

    this.spawnCenter = new THREE.Vector3(0, -159, 0);
    this.oceanY = -163.6;

    this.raycaster = new THREE.Raycaster();
    this.downVec = new THREE.Vector3(0, -1, 0);
    this.tempVec = new THREE.Vector3();
    this.tempVec2 = new THREE.Vector3();
    this.tempVec3 = new THREE.Vector3();
    this.frameCount = 0;
    this.fpsFrames = 0;
    this.fpsAccum = 0;

    this._bindEvents();
  }

  async init(participants, isPortrait = false) {
    this.isPortrait = !!isPortrait;
    this._setupScene();

    const loader = new GLTFLoader();

    this.onProgress?.(8, 'Geniş Park haritası (Portland) yükleniyor...');
    const mapGltf = await this._loadGLB(loader, 'battle_guys_-_portland.glb', (p) => {
      this.onProgress?.(8 + Math.round(p * 42), 'Geniş Park haritası yükleniyor...');
    });

    this.onProgress?.(52, 'Harita FPS ve çarpışma için optimize ediliyor...');
    this._buildOptimizedMap(mapGltf.scene);
    this._findSpawnCenter();

    const charStep = 40 / CHARACTER_CONFIGS.length;
    for (let i = 0; i < CHARACTER_CONFIGS.length; i++) {
      const cfg = CHARACTER_CONFIGS[i];
      const baseP = 56 + Math.round(i * charStep);
      this.onProgress?.(baseP, `${cfg.name} modeli hazırlanıyor...`);
      const gltf = await this._loadGLB(loader, cfg.file, (p) => {
        this.onProgress?.(baseP + Math.round(p * (charStep - 2)), `${cfg.name} yükleniyor...`);
      });
      this.modelTemplates.push(this._prepareCharacterTemplate(cfg, gltf.scene));
    }

    this.setParticipants(participants);
    this.onProgress?.(100, 'Park hazır! İyi eğlenceler!');

    this.running = true;
    this.clock.start();
    this._animate();
  }

  _setupScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87ceeb);
    this.scene.fog = new THREE.FogExp2(0xb8dcff, 0.0014);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const fov = this.isPortrait || w < h ? 76 : 58;

    this.camera = new THREE.PerspectiveCamera(fov, w / h, 0.3, 14000);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.15));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    const hemi = new THREE.HemisphereLight(0xdff4ff, 0x4b6b42, 1.35);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff5dc, 1.9);
    sun.position.set(140, 220, 110);
    this.scene.add(sun);

    const fill = new THREE.DirectionalLight(0x9ecaff, 0.65);
    fill.position.set(-120, 80, -90);
    this.scene.add(fill);
  }

  setPortraitMode(isPortrait) {
    this.isPortrait = !!isPortrait;
    this.resize();
  }

  resize() {
    this._onResize?.();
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

  _buildOptimizedMap(rawRoot) {
    rawRoot.updateMatrixWorld(true);

    const skipCollision = [
      'skybox', 'cloud', 'ocean', 'water', 'ringmodel', 'ringmat',
      'grasscutout', 'grasstuft', 'cullmaterial', 'transparentcheckers',
      'ph_transparent', 'airconfans'
    ];

    const materialGroups = new Map();
    const colliderGeos = [];
    const fallbackGroup = new THREE.Group();

    rawRoot.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry) return;

      const nameLower = (obj.name || '').toLowerCase();
      const matNameLower = (obj.material?.name || '').toLowerCase();

      if (matNameLower.includes('ph_transparent') || matNameLower.includes('cullmaterial')) {
        return;
      }

      if (nameLower.includes('ocean')) {
        const box = new THREE.Box3().setFromObject(obj);
        if (isFinite(box.max.y)) this.oceanY = box.max.y;
      }

      const isSkippedCol = skipCollision.some((p) => nameLower.includes(p) || matNameLower.includes(p));
      if (!isSkippedCol) {
        const gCol = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
        const posOnly = new THREE.BufferGeometry();
        posOnly.setAttribute('position', gCol.getAttribute('position'));
        posOnly.applyMatrix4(obj.matrixWorld);
        colliderGeos.push(posOnly);
        gCol.dispose();
      }

      if (Array.isArray(obj.material)) {
        const clone = obj.clone();
        clone.applyMatrix4(obj.matrixWorld);
        fallbackGroup.add(clone);
        return;
      }

      const mat = obj.material;
      if (!materialGroups.has(mat)) materialGroups.set(mat, []);
      materialGroups.get(mat).push(obj);
    });

    const mergedRoot = new THREE.Group();

    for (const [mat, meshes] of materialGroups.entries()) {
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) {
        if (mat[k]) mat[k].anisotropy = 1;
      }

      if (meshes.length === 1) {
        const m = meshes[0];
        const geo = m.geometry.clone();
        geo.applyMatrix4(m.matrixWorld);
        const single = new THREE.Mesh(geo, mat);
        single.matrixAutoUpdate = false;
        mergedRoot.add(single);
        continue;
      }

      let hasNormal = true;
      let hasUv = true;
      for (const m of meshes) {
        if (!m.geometry.getAttribute('normal')) hasNormal = false;
        if (!m.geometry.getAttribute('uv')) hasUv = false;
      }

      const geosToMerge = [];
      for (const m of meshes) {
        const rawG = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        const cleanG = new THREE.BufferGeometry();
        cleanG.setAttribute('position', rawG.getAttribute('position'));
        if (hasNormal) cleanG.setAttribute('normal', rawG.getAttribute('normal'));
        if (hasUv) cleanG.setAttribute('uv', rawG.getAttribute('uv'));
        cleanG.applyMatrix4(m.matrixWorld);
        geosToMerge.push(cleanG);
        rawG.dispose();
      }

      const mergedGeo = mergeGeometries(geosToMerge, false);
      for (const g of geosToMerge) g.dispose();

      if (mergedGeo) {
        const mergedMesh = new THREE.Mesh(mergedGeo, mat);
        mergedMesh.matrixAutoUpdate = false;
        mergedRoot.add(mergedMesh);
      } else {
        for (const m of meshes) {
          const clone = m.clone();
          clone.applyMatrix4(m.matrixWorld);
          fallbackGroup.add(clone);
        }
      }
    }

    this.scene.add(mergedRoot);
    if (fallbackGroup.children.length > 0) this.scene.add(fallbackGroup);

    if (colliderGeos.length > 0) {
      const mergedCol = mergeGeometries(colliderGeos, false);
      for (const g of colliderGeos) g.dispose();
      if (mergedCol) {
        mergedCol.computeBoundsTree();
        this.colliderMesh = new THREE.Mesh(mergedCol, new THREE.MeshBasicMaterial({ visible: false }));
      }
    }
  }

  _sampleGroundY(x, z, fromY = -100) {
    if (!this.colliderMesh) return this.spawnCenter.y;
    this.raycaster.firstHitOnly = false;
    this.raycaster.set(this.tempVec.set(x, fromY, z), this.downVec);
    this.raycaster.far = 260;
    const hits = this.raycaster.intersectObject(this.colliderMesh, false);
    if (hits.length === 0) return null;

    for (const hit of hits) {
      if (hit.point.y >= this.oceanY - 0.5) return hit.point.y;
    }
    return hits[0].point.y;
  }

  // Check if a spot has solid walkable flat ground and NO nearby obstacle walls
  _isSpotClear(x, z, refY) {
    const y = this._sampleGroundY(x, z, refY + 12);
    if (y === null || y < this.oceanY + 0.8 || Math.abs(y - refY) > 6) return null;
    // Check 4 cardinal directions at waist height for walls/props
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dx, dz] of dirs) {
      if (this._isBlockedAhead(this.tempVec3.set(x, y, z), dx, dz, 1.35)) return null;
    }
    return y;
  }

  _findSpawnCenter() {
    // Find the WIDEST, most open flat ground area in Portland so everyone is clearly visible from above!
    const minGroundY = this.oceanY + 1.0;
    const maxGroundY = this.oceanY + 4.8;
    let bestSpot = null;
    let bestScore = -Infinity;

    for (let cx = -110; cx <= 110; cx += 12) {
      for (let cz = -110; cz <= 110; cz += 12) {
        const y = this._sampleGroundY(cx, cz, -120);
        if (y === null || y < minGroundY || y > maxGroundY) continue;
        if (this._isSpotClear(cx, cz, y) === null) continue;

        // Measure openness across a 14m radius (2 rings: 7m and 14m)
        let openPts = 0;
        let blocked = false;
        for (const r of [7, 14]) {
          for (let a = 0; a < 8; a++) {
            const ang = (a / 8) * Math.PI * 2;
            const sx = cx + Math.cos(ang) * r;
            const sz = cz + Math.sin(ang) * r;
            const sy = this._sampleGroundY(sx, sz, -120);
            if (sy !== null && Math.abs(sy - y) <= 0.7 && this._isSpotClear(sx, sz, sy) !== null) {
              openPts++;
            } else if (r === 7) {
              blocked = true;
              break;
            }
          }
          if (blocked) break;
        }
        if (blocked) continue;

        const distPenalty = Math.hypot(cx, cz) * 0.03;
        const score = openPts * 2 - distPenalty;
        if (score > bestScore) {
          bestScore = score;
          bestSpot = new THREE.Vector3(cx, y, cz);
        }
      }
    }

    if (bestSpot) {
      this.spawnCenter.copy(bestSpot);
    } else {
      this.spawnCenter.set(35, this.oceanY + 2.5, 35);
    }
  }

  _prepareCharacterTemplate(cfg, modelScene) {
    modelScene.traverse((obj) => {
      if (obj.isMesh) {
        // Prevent characters from ever disappearing due to scaled bounding-sphere frustum culling!
        obj.frustumCulled = false;
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) {
              if (m[k]) m[k].anisotropy = 1;
            }
          }
        }
      }
    });

    modelScene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(modelScene);
    const size = new THREE.Vector3();
    box.getSize(size);
    const scale = cfg.targetHeight / Math.max(size.y, 0.001);

    const holder = new THREE.Group();
    holder.add(modelScene);
    holder.scale.set(
      scale * (cfg.widthScale || 1),
      scale,
      scale * (cfg.depthScale || 1)
    );

    holder.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(holder);
    const scaledCenter = new THREE.Vector3();
    scaledBox.getCenter(scaledCenter);
    holder.position.set(-scaledCenter.x, -scaledBox.min.y, -scaledCenter.z);

    return { cfg, holder };
  }

  setJoinOpen(open) {
    this.joinOpen = !!open;
  }

  clearAllCharacters() {
    if (this.dialogueNpc) this.closeDialogue();
    for (const c of this.characters) {
      this.scene.remove(c.root);
      c.nameEl.remove();
      c.bubbleEl.remove();
    }
    this.characters = [];
    this.nearestNpc = null;
    this.onInteractChange?.(null);
  }

  setParticipants(participants) {
    this.clearAllCharacters();

    const list = Array.isArray(participants)
      ? participants
      : CHARACTER_CONFIGS.map((c, i) => ({ name: c.name, color: c.color, modelIndex: i }));

    const sharedShadowGeo = new THREE.CircleGeometry(0.95, 16);
    const sharedShadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.34,
      depthWrite: false
    });

    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const tpl = this.modelTemplates[p.modelIndex % this.modelTemplates.length];
      const baseCfg = tpl.cfg;

      const cfg = {
        ...baseCfg,
        name: p.name,
        color: p.color || baseCfg.color
      };

      const root = new THREE.Group();
      const visualPivot = new THREE.Group();
      root.add(visualPivot);

      const clonedHolder = tpl.holder.clone(true);
      clonedHolder.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
      visualPivot.add(clonedHolder);

      const shadow = new THREE.Mesh(sharedShadowGeo, sharedShadowMat);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.05;
      root.add(shadow);

      // Find guaranteed obstacle-free spawn spot near park center
      let sx = this.spawnCenter.x;
      let sz = this.spawnCenter.z;
      let sy = this.spawnCenter.y;
      for (let attempt = 0; attempt < 16; attempt++) {
        const angle = (i / list.length) * Math.PI * 2 + attempt * 0.45;
        const radius = i === 0 && attempt === 0 ? 0 : 4.5 + (i % 3) * 3.0 + attempt * 1.2;
        const tx = this.spawnCenter.x + Math.cos(angle) * radius;
        const tz = this.spawnCenter.z + Math.sin(angle) * radius;
        const ty = this._isSpotClear(tx, tz, this.spawnCenter.y);
        if (ty !== null) {
          sx = tx; sz = tz; sy = ty;
          break;
        }
      }
      root.position.set(sx, sy, sz);

      const nameEl = document.createElement('div');
      nameEl.className = 'name-tag';
      nameEl.textContent = cfg.name;
      nameEl.style.borderColor = cfg.color;
      this.speechLayer.appendChild(nameEl);

      const bubbleEl = document.createElement('div');
      bubbleEl.className = 'speech-bubble';
      bubbleEl.style.display = 'none';
      this.speechLayer.appendChild(bubbleEl);

      this.characters.push({
        index: i,
        config: cfg,
        root,
        visualPivot,
        height: cfg.targetHeight,
        velocityY: 0,
        onGround: true,
        yaw: 0,
        animPhase: i * 1.3,
        speedRatio: 0,
        aiState: 'idle',
        aiTimer: 0.8 + (i % 4) * 0.8,
        aiTarget: new THREE.Vector3(sx, sy, sz),
        followingPlayer: false,
        isChatControlled: !!p.isChatControlled,
        actionQueue: [],
        chatMoveTimer: 0,
        chatMoveDirX: 0,
        chatMoveDirZ: 0,
        nameEl,
        bubbleEl,
        speechTimer: 0
      });
      this.scene.add(root);
    }

    // Üstten geniş bakış (herkes açık alanda net gözükür!)
    this.freeCamMode = true;
    this.freeCamPos.set(
      this.spawnCenter.x,
      this.spawnCenter.y + (this.isPortrait ? 28 : 22),
      this.spawnCenter.z + (this.isPortrait ? 20 : 16)
    );
    this.freeCamYaw = 0;
    this.freeCamPitch = -0.94;
    this.onCharacterSwitch?.(-1, true);
  }

  switchCharacter(index, playSound = true) {
    if (index < 0 || index >= this.characters.length) return;
    if (this.dialogueNpc) this.closeDialogue();

    this.freeCamMode = false;
    this.activeCharIndex = index;
    const active = this.characters[index];
    active.followingPlayer = false;
    active.aiState = 'idle';

    if (playSound) {
      this.sfx.blip(600, 0.09);
      this.showSpeech(active, `Şimdi ${active.config.name} ile geziyorsun!`, 2.8);
    }
    this.onCharacterSwitch?.(index, false);
  }

  toggleFreeCam(forceState) {
    const next = typeof forceState === 'boolean' ? forceState : !this.freeCamMode;
    if (next === this.freeCamMode) return;
    if (this.dialogueNpc) this.closeDialogue();

    this.freeCamMode = next;
    if (this.freeCamMode) {
      this.freeCamPos.copy(this.camera.position);
      const dir = new THREE.Vector3();
      this.camera.getWorldDirection(dir);
      this.freeCamYaw = Math.atan2(-dir.x, -dir.z);
      this.freeCamPitch = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(dir.y, -0.98, 0.98)), -1.35, 1.35);
      this.nearestNpc = null;
      this.onInteractChange?.(null);
      this.sfx.blip(720, 0.09);
      this.onCharacterSwitch?.(-1, true);
    } else {
      this.switchCharacter(Math.max(0, this.activeCharIndex), true);
    }
  }

  showSpeech(charEntity, text, duration = 4.2) {
    charEntity.bubbleEl.innerHTML = `<span class="bubble-sender" style="color:${charEntity.config.color}">${this._escapeHtml(charEntity.config.name)}</span>${this._escapeHtml(text)}`;
    charEntity.bubbleEl.style.display = 'block';
    charEntity.speechTimer = duration;
  }

  _escapeHtml(str) {
    return str.replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  // ChatPlay: !katıl [fırıncı/zombi/zombi2] + ileri/geri/sağ/sol/zıpla + sohbet!
  handleChatCommand(username, rawText, palette = ['#f59e0b', '#22c55e', '#a855f7', '#38bdf8', '#ef4444', '#ec4899']) {
    const user = (username || '').trim().slice(0, 16);
    const text = (rawText || '').trim();
    if (!user || !text) return { ok: false, message: 'İsim ve mesaj gerekli.' };

    const norm = text.toLowerCase().replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c');

    // 1. !katıl [karakter] — sadece katılım penceresi açıkken!
    if (norm.startsWith('!katil') || norm.startsWith('katil')) {
      if (!this.joinOpen) {
        return { ok: false, blocked: true, message: 'Oyun başladı! Yeni turda katılabilirsin.' };
      }
      const arg = norm.replace(/^!?katil\s*/, '').trim();
      let modelIndex = this.characters.length % this.modelTemplates.length;
      if (arg.includes('firinci') || arg.includes('baker') || arg === '1') modelIndex = 0;
      else if (arg.includes('zombi2') || arg.includes('zeki') || arg === '3') modelIndex = 2;
      else if (arg.includes('zombi') || arg.includes('memo') || arg === '2') modelIndex = 1;

      const existing = this.characters.find((c) => c.config.name.toLowerCase() === user.toLowerCase());
      if (existing) {
        existing.isChatControlled = true;
        this.showSpeech(existing, 'Zaten parktayım! Komut bekliyorum!', 3.2);
        return { ok: true, message: `${user} zaten parkta!` };
      }

      if (this.characters.length >= 12) {
        return { ok: false, message: 'Park dolu (Maksimum 12 kişi)!' };
      }

      const tpl = this.modelTemplates[modelIndex % this.modelTemplates.length];
      const baseCfg = tpl.cfg;
      const color = palette[this.characters.length % palette.length];
      const cfg = { ...baseCfg, name: user, color };

      const root = new THREE.Group();
      const visualPivot = new THREE.Group();
      root.add(visualPivot);

      const clonedHolder = tpl.holder.clone(true);
      clonedHolder.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
      visualPivot.add(clonedHolder);

      const shadow = new THREE.Mesh(
        new THREE.CircleGeometry(0.95, 16),
        new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false })
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.05;
      root.add(shadow);

      let sx = this.spawnCenter.x;
      let sz = this.spawnCenter.z;
      let sy = this.spawnCenter.y;
      for (let attempt = 0; attempt < 12; attempt++) {
        const angle = Math.random() * Math.PI * 2;
        const radius = 3.5 + attempt * 1.4;
        const tx = this.spawnCenter.x + Math.cos(angle) * radius;
        const tz = this.spawnCenter.z + Math.sin(angle) * radius;
        const ty = this._isSpotClear(tx, tz, this.spawnCenter.y);
        if (ty !== null) { sx = tx; sz = tz; sy = ty; break; }
      }
      root.position.set(sx, sy, sz);

      const nameEl = document.createElement('div');
      nameEl.className = 'name-tag';
      nameEl.textContent = cfg.name;
      nameEl.style.borderColor = cfg.color;
      this.speechLayer.appendChild(nameEl);

      const bubbleEl = document.createElement('div');
      bubbleEl.className = 'speech-bubble';
      bubbleEl.style.display = 'none';
      this.speechLayer.appendChild(bubbleEl);

      const entity = {
        index: this.characters.length,
        config: cfg,
        root,
        visualPivot,
        height: cfg.targetHeight,
        velocityY: 0,
        onGround: true,
        yaw: 0,
        animPhase: Math.random() * 6,
        speedRatio: 0,
        aiState: 'idle',
        aiTimer: 99,
        aiTarget: new THREE.Vector3(sx, sy, sz),
        followingPlayer: false,
        isChatControlled: true,
        actionQueue: [],
        chatMoveTimer: 0,
        chatMoveDirX: 0,
        chatMoveDirZ: 0,
        nameEl,
        bubbleEl,
        speechTimer: 0
      };
      this.characters.push(entity);
      this.scene.add(root);
      this.sfx.blip(680, 0.1);
      return { ok: true, joined: true, participants: this.characters.map((c) => ({ name: c.config.name, color: c.config.color })), message: `${user} (${baseCfg.name}) parka katıldı!` };
    }

    // 2. Find participant for movement/combo/jump/chat
    const actor = this.characters.find((c) => c.config.name.toLowerCase() === user.toLowerCase());
    if (!actor) {
      return { ok: false, message: '' };
    }

    actor.isChatControlled = true;

    // Parse combo commands like "ileri,sağ,zıpla" or "ileri geri zıpla" (MAX 3 actions!)
    const tokens = norm.split(/[\s,;+]+/).map((t) => t.replace(/^!/, '')).filter(Boolean);
    const validMoves = new Set(['ileri', 'geri', 'sag', 'sol', 'zipla']);
    const parsedActions = tokens.filter((t) => validMoves.has(t)).slice(0, 3);

    if (parsedActions.length > 0 && parsedActions.length === tokens.slice(0, parsedActions.length).length) {
      actor.actionQueue = [...parsedActions];
      actor.chatMoveTimer = 0; // Start executing combo right away!
      this.sfx.blip(520, 0.06);
      this.showSpeech(actor, parsedActions.join(' → ').toUpperCase(), 2.4);
      return { ok: true, message: `${parsedActions.join(', ')}` };
    }

    // Regular chat message -> floating speech bubble!
    this.sfx.blip(540, 0.07);
    this.showSpeech(actor, text, 4.8);
    return { ok: true, message: text };
  }

  sayAsPlayer(text) {
    const clean = text.trim();
    if (!clean) return;
    const speaker = this.characters[this.freeCamMode ? 0 : this.activeCharIndex];
    if (!speaker) return;

    this.sfx.blip(540, 0.07);
    this.showSpeech(speaker, clean, 4.5);

    let closest = null;
    let bestDist = 24;
    for (const c of this.characters) {
      if (c === speaker) continue;
      const d = c.root.position.distanceTo(speaker.root.position);
      if (d < bestDist) {
        bestDist = d;
        closest = c;
      }
    }
    if (closest) {
      setTimeout(() => {
        if (this.disposed) return;
        const reply = generateContextualReply(closest.config, clean);
        this.sfx.blip(420, 0.08);
        this.showSpeech(closest, reply, 5.0);
      }, 600);
    }
  }

  openDialogue(npc) {
    if (!npc || (!this.freeCamMode && npc === this.characters[this.activeCharIndex])) return;
    this.dialogueNpc = npc;
    npc.aiState = 'talk';
    this.sfx.blip(660, 0.1);

    const greeting = npc.config.greetings[Math.floor(Math.random() * npc.config.greetings.length)];
    this.showSpeech(npc, greeting, 5.5);
    this.onDialogueOpen?.(npc, greeting);
  }

  handleDialogueTopic(topic) {
    if (!this.dialogueNpc) return;
    const player = this.characters[this.activeCharIndex];
    if (player && !this.freeCamMode) {
      this.showSpeech(player, topic.label.replace(/^[^\s]+\s/, ''), 3.0);
    }
    this.sfx.blip(490, 0.08);
    setTimeout(() => {
      if (this.dialogueNpc) this.showSpeech(this.dialogueNpc, topic.reply, 5.5);
    }, 220);
    return topic.reply;
  }

  toggleFollowNpc() {
    if (!this.dialogueNpc) return false;
    this.dialogueNpc.followingPlayer = !this.dialogueNpc.followingPlayer;
    const reply = this.dialogueNpc.followingPlayer
      ? 'Harika! Peşinden geliyorum, parkı beraber gezelim!'
      : 'Tamam, ben biraz kendi başıma parkta dolaşayım. Görüşürüz!';
    this.sfx.blip(this.dialogueNpc.followingPlayer ? 700 : 420, 0.1);
    this.showSpeech(this.dialogueNpc, reply, 4.5);
    return { following: this.dialogueNpc.followingPlayer, reply };
  }

  handleCustomDialogue(text) {
    if (!this.dialogueNpc) return '';
    const player = this.characters[this.activeCharIndex];
    if (player && !this.freeCamMode) this.showSpeech(player, text, 3.8);
    const reply = generateContextualReply(this.dialogueNpc.config, text);
    this.sfx.blip(460, 0.08);
    this.showSpeech(this.dialogueNpc, reply, 5.5);
    return reply;
  }

  closeDialogue() {
    if (!this.dialogueNpc) return;
    this.dialogueNpc.aiState = this.dialogueNpc.followingPlayer ? 'follow' : 'idle';
    this.dialogueNpc.aiTimer = 1.8;
    this.dialogueNpc = null;
    this.onDialogueClose?.();
  }

  resetPlayerToCenter() {
    if (this.freeCamMode) {
      this.freeCamPos.set(this.spawnCenter.x, this.spawnCenter.y + 9, this.spawnCenter.z + 16);
      this.freeCamYaw = 0;
      this.freeCamPitch = -0.34;
      return;
    }
    const player = this.characters[this.activeCharIndex];
    if (!player) return;
    player.root.position.copy(this.spawnCenter);
    player.velocityY = 0;
    this.sfx.blip(520, 0.1);
    this.showSpeech(player, 'Park merkezine döndüm!', 2.8);
  }

  _animate() {
    if (!this.running || this.disposed) return;
    this.rafId = requestAnimationFrame(() => this._animate());

    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.frameCount++;
    this.fpsFrames++;
    this.fpsAccum += dt;
    if (this.fpsAccum >= 0.5) {
      this.onFps?.(Math.round(this.fpsFrames / this.fpsAccum));
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }

      if (this.freeCamMode) {
        this._updateFreeCam(dt);
      } else {
        this._updatePlayer(dt);
      }
      this._updateNPCs(dt);
      this._resolveCharacterSeparation(dt);

      if (!this.freeCamMode) {
        this._updateCamera(dt);
      }

    if (this.frameCount % 2 === 0) {
      this._updateSpeechBubbles(dt * 2);
    }
    if (this.frameCount % 4 === 0) {
      this._drawMinimap();
    }

    this.renderer.render(this.scene, this.camera);
  }

  // Move entity with strict X/Z wall-sliding collision so characters NEVER pass through solid objects!
  _moveWithCollision(pos, dx, dz, radius = 1.15) {
    let moved = false;

    if (Math.abs(dx) > 0.0001) {
      const signX = Math.sign(dx);
      if (!this._isBlockedCapsule(pos, signX, 0, Math.abs(dx) + radius)) {
        const nx = pos.x + dx;
        if (Math.abs(nx) < 172) {
          // Verify next spot still has walkable ground (don't walk off cliffs/ocean)
          const gy = this._sampleGroundY(nx, pos.z, pos.y + 3.0);
          if (gy !== null && gy > this.oceanY + 0.6 && Math.abs(gy - pos.y) < 2.4) {
            pos.x = nx;
            moved = true;
          }
        }
      }
    }

    if (Math.abs(dz) > 0.0001) {
      const signZ = Math.sign(dz);
      if (!this._isBlockedCapsule(pos, 0, signZ, Math.abs(dz) + radius)) {
        const nz = pos.z + dz;
        if (Math.abs(nz) < 172) {
          const gy = this._sampleGroundY(pos.x, nz, pos.y + 3.0);
          if (gy !== null && gy > this.oceanY + 0.6 && Math.abs(gy - pos.y) < 2.4) {
            pos.z = nz;
            moved = true;
          }
        }
      }
    }

    return moved;
  }

  // Multi-height + shoulder-offset capsule raycast check
  _isBlockedCapsule(pos, dirX, dirZ, dist) {
    if (!this.colliderMesh) return false;
    this.raycaster.firstHitOnly = true;
    this.raycaster.far = dist;
    this.tempVec2.set(dirX, 0, dirZ).normalize();
    const perpX = -this.tempVec2.z * 0.55;
    const perpZ = this.tempVec2.x * 0.55;

    const heights = [0.65, 1.35, 2.0];
    const offsets = [[0, 0], [perpX, perpZ], [-perpX, -perpZ]];

    for (const h of heights) {
      for (const [ox, oz] of offsets) {
        this.tempVec.set(pos.x + ox, pos.y + h, pos.z + oz);
        this.raycaster.set(this.tempVec, this.tempVec2);
        const hits = this.raycaster.intersectObject(this.colliderMesh, false);
        if (hits.length > 0) {
          const hit = hits[0];
          // Allow climbing gentle ramps (normal.y > 0.6), block walls/trees/crates/houses!
          if (!hit.face || hit.face.normal.y < 0.6) {
            return true;
          }
        }
      }
    }
    return false;
  }

  _isBlockedAhead(pos, dirX, dirZ, dist) {
    return this._isBlockedCapsule(pos, dirX, dirZ, dist);
  }

  // Prevent characters from overlapping/walking through each other!
  _resolveCharacterSeparation(dt) {
    const minDist = 1.9;
    for (let i = 0; i < this.characters.length; i++) {
      for (let j = i + 1; j < this.characters.length; j++) {
        const a = this.characters[i].root.position;
        const b = this.characters[j].root.position;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dSq = dx * dx + dz * dz;
        if (dSq > 0.0001 && dSq < minDist * minDist) {
          const d = Math.sqrt(dSq);
          const push = (minDist - d) * 0.5 * Math.min(1, dt * 10);
          const nx = dx / d;
          const nz = dz / d;
          if (!this._isBlockedCapsule(a, -nx, -nz, 1.1)) {
            a.x -= nx * push;
            a.z -= nz * push;
          }
          if (!this._isBlockedCapsule(b, nx, nz, 1.1)) {
            b.x += nx * push;
            b.z += nz * push;
          }
        }
      }
    }
  }

  _updateFreeCam(dt) {
    const typing = document.activeElement && document.activeElement.tagName === 'INPUT';
    const isFast = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const speed = isFast ? 32 : 14;

    const euler = new THREE.Euler(this.freeCamPitch, this.freeCamYaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(euler);

    if (!typing) {
      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
      const move = new THREE.Vector3();

      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) move.add(forward);
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) move.sub(forward);
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) move.add(right);
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) move.sub(right);
      if (this.keys.has('Space') || this.keys.has('KeyE')) move.y += 1;
      if (this.keys.has('KeyC') || this.keys.has('KeyQ') || this.keys.has('ControlLeft')) move.y -= 1;

      if (move.lengthSq() > 0) {
        move.normalize().multiplyScalar(speed * dt);
        this.freeCamPos.add(move);
        this.freeCamPos.x = THREE.MathUtils.clamp(this.freeCamPos.x, -185, 185);
        this.freeCamPos.z = THREE.MathUtils.clamp(this.freeCamPos.z, -185, 185);
        const groundY = this._sampleGroundY(this.freeCamPos.x, this.freeCamPos.z, this.freeCamPos.y + 4);
        const minCamY = Math.max(this.oceanY + 1.5, (groundY ?? this.oceanY) + 1.2);
        this.freeCamPos.y = THREE.MathUtils.clamp(this.freeCamPos.y, minCamY, -90);
      }
    }

    this.camera.position.copy(this.freeCamPos);
  }

  // Execute queued ChatPlay combo actions (max 3: ileri, geri, sag, sol, zipla)
  _stepChatActionQueue(entity, dt) {
    if (entity.chatMoveTimer <= 0 && entity.actionQueue && entity.actionQueue.length > 0) {
      const nextAct = entity.actionQueue.shift();
      const camYaw = this.freeCamMode ? this.freeCamYaw : this.cameraYaw;
      const sin = Math.sin(camYaw);
      const cos = Math.cos(camYaw);

      if (nextAct === 'zipla') {
        if (entity.onGround) {
          entity.velocityY = 11.2;
          entity.onGround = false;
          this.sfx.blip(420, 0.07, 'triangle', 0.05);
        }
        entity.chatMoveDirX = 0;
        entity.chatMoveDirZ = 0;
        entity.chatMoveTimer = 0.55;
      } else {
        let inX = 0, inZ = 0;
        if (nextAct === 'ileri') inZ = -1;
        else if (nextAct === 'geri') inZ = 1;
        else if (nextAct === 'sag') inX = 1;
        else if (nextAct === 'sol') inX = -1;
        entity.chatMoveDirX = inX * cos + inZ * sin;
        entity.chatMoveDirZ = -inX * sin + inZ * cos;
        entity.chatMoveTimer = 0.78;
      }
    }

    if (entity.chatMoveTimer > 0) {
      entity.chatMoveTimer -= dt;
      if (entity.chatMoveDirX !== 0 || entity.chatMoveDirZ !== 0) {
        const spd = entity.config.walkSpeed * 1.05;
        entity.yaw = this._lerpAngle(entity.yaw, Math.atan2(entity.chatMoveDirX, entity.chatMoveDirZ), Math.min(1, dt * 12));
        entity.root.rotation.y = entity.yaw;
        const moved = this._moveWithCollision(entity.root.position, entity.chatMoveDirX * spd * dt, entity.chatMoveDirZ * spd * dt, 1.15);
        if (!moved) entity.chatMoveTimer = 0;
        entity.speedRatio = THREE.MathUtils.lerp(entity.speedRatio, moved ? 1.1 : 0, dt * 10);
        return moved;
      }
    }
    entity.speedRatio = THREE.MathUtils.lerp(entity.speedRatio, 0, dt * 10);
    return false;
  }

  _updatePlayer(dt) {
    const player = this.characters[this.activeCharIndex];
    if (!player) return;

    let moveX = 0;
    let moveZ = 0;
    const typing = document.activeElement && document.activeElement.tagName === 'INPUT';

    if (!this.dialogueNpc && !typing) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    }

    const isMoving = moveX !== 0 || moveZ !== 0;
    const isRunning = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const speed = isRunning ? player.config.runSpeed : player.config.walkSpeed;

    if (isMoving) {
      const len = Math.hypot(moveX, moveZ);
      moveX /= len;
      moveZ /= len;

      const sin = Math.sin(this.cameraYaw);
      const cos = Math.cos(this.cameraYaw);
      const worldX = moveX * cos + moveZ * sin;
      const worldZ = -moveX * sin + moveZ * cos;

      const targetYaw = Math.atan2(worldX, worldZ);
      player.yaw = this._lerpAngle(player.yaw, targetYaw, Math.min(1, dt * 11));
      player.root.rotation.y = player.yaw;

      const didMove = this._moveWithCollision(player.root.position, worldX * speed * dt, worldZ * speed * dt, 1.15);
      player.speedRatio = THREE.MathUtils.lerp(player.speedRatio, didMove ? (isRunning ? 1.45 : 1.0) : 0, dt * 10);
    } else {
      player.speedRatio = THREE.MathUtils.lerp(player.speedRatio, 0, dt * 10);
    }

    if (!this.dialogueNpc && !typing && this.keys.has('Space') && player.onGround) {
      player.velocityY = 10.5;
      player.onGround = false;
      this.sfx.blip(380, 0.07, 'triangle', 0.04);
    }

    // If the currently focused character is ChatPlay-controlled, still execute their chat combo queue!
    if (player.isChatControlled && !isMoving) {
      const didChatMove = this._stepChatActionQueue(player, dt);
      if (didChatMove || !player.onGround) this._applyGroundPhysics(player, dt);
    } else if (isMoving || !player.onGround) {
      this._applyGroundPhysics(player, dt);
    }
    this._applyProceduralAnimation(player, dt, false);

    let nearest = null;
    let bestDist = 7.0;
    for (const c of this.characters) {
      if (c === player) continue;
      const d = c.root.position.distanceTo(player.root.position);
      if (d < bestDist) {
        bestDist = d;
        nearest = c;
      }
    }
    if (nearest !== this.nearestNpc) {
      this.nearestNpc = nearest;
      this.onInteractChange?.(this.dialogueNpc ? null : nearest);
    }
  }

  _updateNPCs(dt) {
    const player = this.freeCamMode ? null : this.characters[this.activeCharIndex];

    for (const npc of this.characters) {
      if (npc === player) continue;

      if (npc === this.dialogueNpc && player) {
        const dx = player.root.position.x - npc.root.position.x;
        const dz = player.root.position.z - npc.root.position.z;
        npc.yaw = this._lerpAngle(npc.yaw, Math.atan2(dx, dz), Math.min(1, dt * 8));
        npc.root.rotation.y = npc.yaw;
        npc.speedRatio = THREE.MathUtils.lerp(npc.speedRatio, 0, dt * 10);
        this._applyProceduralAnimation(npc, dt, true);
        continue;
      }

      let moved = false;

      if (npc.isChatControlled) {
        moved = this._stepChatActionQueue(npc, dt);
      } else if (npc.followingPlayer && player) {
        const dx = player.root.position.x - npc.root.position.x;
        const dz = player.root.position.z - npc.root.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 5.0) {
          const dirX = dx / dist;
          const dirZ = dz / dist;
          const spd = dist > 11 ? npc.config.runSpeed * 0.9 : npc.config.walkSpeed * 0.92;
          npc.yaw = this._lerpAngle(npc.yaw, Math.atan2(dirX, dirZ), Math.min(1, dt * 8));
          npc.root.rotation.y = npc.yaw;
          moved = this._moveWithCollision(npc.root.position, dirX * spd * dt, dirZ * spd * dt, 1.2);
          npc.speedRatio = THREE.MathUtils.lerp(npc.speedRatio, moved ? (dist > 11 ? 1.3 : 0.9) : 0, dt * 8);
        } else {
          npc.speedRatio = THREE.MathUtils.lerp(npc.speedRatio, 0, dt * 8);
        }
      } else {
        npc.aiTimer -= dt;
        if (npc.aiState === 'idle') {
          npc.speedRatio = THREE.MathUtils.lerp(npc.speedRatio, 0, dt * 8);
          if (npc.aiTimer <= 0) {
            this._pickNewWaypoint(npc);
            npc.aiState = 'wander';
            npc.aiTimer = 7 + Math.random() * 7;
          }
        } else if (npc.aiState === 'wander') {
          const dx = npc.aiTarget.x - npc.root.position.x;
          const dz = npc.aiTarget.z - npc.root.position.z;
          const dist = Math.hypot(dx, dz);

          if (dist < 1.8 || npc.aiTimer <= 0) {
            npc.aiState = 'idle';
            npc.aiTimer = 1.8 + Math.random() * 3.0;
          } else {
            const dirX = dx / dist;
            const dirZ = dz / dist;
            const spd = npc.config.walkSpeed * 0.65;
            npc.yaw = this._lerpAngle(npc.yaw, Math.atan2(dirX, dirZ), Math.min(1, dt * 6));
            npc.root.rotation.y = npc.yaw;
            moved = this._moveWithCollision(npc.root.position, dirX * spd * dt, dirZ * spd * dt, 1.25);
            if (!moved) {
              // Hit a wall/obstacle -> pick a new open direction immediately!
              npc.aiState = 'idle';
              npc.aiTimer = 0.6;
              npc.speedRatio = 0;
            } else {
              npc.speedRatio = THREE.MathUtils.lerp(npc.speedRatio, 0.72, dt * 8);
            }
          }
        }
      }

      if (moved || !npc.onGround) {
        this._applyGroundPhysics(npc, dt);
      }
      this._applyProceduralAnimation(npc, dt, false);
    }
  }

  _pickNewWaypoint(npc) {
    for (let tries = 0; tries < 10; tries++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 8 + Math.random() * 34;
      const wx = this.spawnCenter.x + Math.cos(angle) * radius;
      const wz = this.spawnCenter.z + Math.sin(angle) * radius;
      const wy = this._isSpotClear(wx, wz, this.spawnCenter.y);
      if (wy !== null) {
        npc.aiTarget.set(wx, wy, wz);
        return;
      }
    }
    npc.aiTarget.copy(this.spawnCenter);
  }

  _applyGroundPhysics(entity, dt) {
    const pos = entity.root.position;
    entity.velocityY -= 26 * dt;
    pos.y += entity.velocityY * dt;

    const groundY = this._sampleGroundY(pos.x, pos.z, pos.y + 3.2);

    if (groundY !== null && pos.y <= groundY + 0.12 && entity.velocityY <= 0) {
      if (groundY - pos.y < 2.5) {
        pos.y = groundY;
        entity.velocityY = 0;
        entity.onGround = true;
      }
    } else if (groundY !== null && entity.onGround && Math.abs(pos.y - groundY) < 1.5) {
      pos.y = groundY;
      entity.velocityY = 0;
    } else {
      entity.onGround = false;
    }

    // Safety rescue: if a character ever slips near ocean level, place cleanly back on park center
    if (pos.y < this.oceanY + 0.35) {
      pos.set(this.spawnCenter.x, this.spawnCenter.y, this.spawnCenter.z);
      entity.velocityY = 0;
      entity.onGround = true;
    }
  }

  _applyProceduralAnimation(entity, dt, isTalking) {
    if (entity.speedRatio > 0.05 && entity.onGround) {
      entity.animPhase += dt * (7.5 + entity.speedRatio * 4.5);
      const bob = Math.abs(Math.sin(entity.animPhase)) * 0.22 * Math.min(entity.speedRatio, 1.3);
      const waddle = Math.sin(entity.animPhase) * 0.075 * Math.min(entity.speedRatio, 1.3);
      entity.visualPivot.position.y = bob;
      entity.visualPivot.rotation.z = waddle;
      entity.visualPivot.rotation.x = 0.06 * Math.min(entity.speedRatio, 1.3);
      entity.visualPivot.scale.set(1, 1, 1);
    } else {
      entity.animPhase += dt * (isTalking ? 6.5 : 2.2);
      const bounce = isTalking ? Math.abs(Math.sin(entity.animPhase)) * 0.08 : 0;
      const breathe = 1 + Math.sin(entity.animPhase) * (isTalking ? 0.025 : 0.012);
      entity.visualPivot.position.y = THREE.MathUtils.lerp(entity.visualPivot.position.y, bounce, dt * 10);
      entity.visualPivot.rotation.z = THREE.MathUtils.lerp(entity.visualPivot.rotation.z, 0, dt * 10);
      entity.visualPivot.rotation.x = THREE.MathUtils.lerp(entity.visualPivot.rotation.x, 0, dt * 10);
      entity.visualPivot.scale.set(1, breathe, 1);
    }
  }

  _updateCamera(dt) {
    const player = this.characters[this.activeCharIndex];
    if (!player) return;

    const target = this.tempVec.set(
      player.root.position.x,
      player.root.position.y + player.height * 0.78,
      player.root.position.z
    );

    const portraitMult = this.isPortrait ? 1.35 : 1.0;
    const dist = (this.dialogueNpc ? 8.5 : this.cameraDist) * portraitMult;
    const pitch = this.dialogueNpc ? 0.2 : this.cameraPitch;

    const desired = this.tempVec2.set(
      target.x + Math.sin(this.cameraYaw) * Math.cos(pitch) * dist,
      target.y + Math.sin(pitch) * dist + 1.2,
      target.z + Math.cos(this.cameraYaw) * Math.cos(pitch) * dist
    );

    // Prevent 3rd-person camera from clipping behind walls/buildings
    if (this.colliderMesh) {
      const dir = this.tempVec3.subVectors(desired, target);
      const len = dir.length();
      if (len > 0.1) {
        dir.divideScalar(len);
        this.raycaster.firstHitOnly = true;
        this.raycaster.set(target, dir);
        this.raycaster.far = len;
        const hits = this.raycaster.intersectObject(this.colliderMesh, false);
        if (hits.length > 0 && hits[0].distance < len) {
          desired.copy(target).addScaledVector(dir, Math.max(2.0, hits[0].distance - 0.6));
        }
      }
    }

    this.camera.position.lerp(desired, Math.min(1, dt * 10));
    this.camera.lookAt(target);
  }

  _updateSpeechBubbles(dt) {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    const player = this.freeCamMode ? null : this.characters[this.activeCharIndex];

    for (const c of this.characters) {
      if (c.speechTimer > 0) {
        c.speechTimer -= dt;
        if (c.speechTimer <= 0) c.bubbleEl.style.display = 'none';
      }

      const worldPos = this.tempVec.set(
        c.root.position.x,
        c.root.position.y + c.height + 0.55,
        c.root.position.z
      );
      worldPos.project(this.camera);

      const inFront = worldPos.z < 1;
      const sx = (worldPos.x * 0.5 + 0.5) * w;
      const sy = (-worldPos.y * 0.5 + 0.5) * h;

      if (c !== player && inFront && c.root.position.distanceTo(this.camera.position) < 90) {
        c.nameEl.style.display = 'block';
        c.nameEl.style.left = `${sx}px`;
        c.nameEl.style.top = `${sy}px`;
      } else {
        c.nameEl.style.display = 'none';
      }

      if (c.speechTimer > 0 && inFront) {
        c.bubbleEl.style.display = 'block';
        c.bubbleEl.style.left = `${sx}px`;
        c.bubbleEl.style.top = `${sy - (c !== player ? 26 : 8)}px`;
      } else if (c.speechTimer > 0 && !inFront) {
        c.bubbleEl.style.display = 'none';
      }
    }
  }

  _drawMinimap() {
    const ctx = this.minimapCtx;
    const size = this.minimapCanvas.width;
    const half = size / 2;
    const player = this.freeCamMode ? null : this.characters[this.activeCharIndex];
    const centerPos = this.freeCamMode ? this.freeCamPos : player?.root.position;
    if (!centerPos) return;

    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 1;
    for (const r of [24, 48, 70]) {
      ctx.beginPath();
      ctx.arc(half, half, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    const scale = 0.85;
    for (const c of this.characters) {
      if (c === player) continue;
      const dx = (c.root.position.x - centerPos.x) * scale;
      const dz = (c.root.position.z - centerPos.z) * scale;
      const dist = Math.hypot(dx, dz);
      const maxR = half - 10;
      const px = dist > maxR ? half + (dx / dist) * maxR : half + dx;
      const py = dist > maxR ? half + (dz / dist) * maxR : half + dz;

      ctx.fillStyle = c.config.color;
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(-(this.freeCamMode ? this.freeCamYaw : this.cameraYaw));
    ctx.fillStyle = this.freeCamMode ? 'rgba(56, 189, 248, 0.32)' : 'rgba(251, 191, 36, 0.25)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 26, -Math.PI * 0.72, -Math.PI * 0.28);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = this.freeCamMode ? '#38bdf8' : '#ffffff';
    ctx.beginPath();
    ctx.arc(half, half, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  _lerpAngle(a, b, t) {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
  }

  _bindEvents() {
    this._onKeyDown = (e) => {
      if (!this.running) return;
      const typing = document.activeElement && document.activeElement.tagName === 'INPUT';
      if (typing) return;

      this.keys.add(e.code);

      if (e.code.startsWith('Digit')) {
        const num = Number(e.code.replace('Digit', ''));
        if (num >= 1 && num <= 9 && num <= this.characters.length) {
          this.switchCharacter(num - 1);
        }
      }
      if (e.code === 'KeyF') this.toggleFreeCam();
      if (e.code === 'KeyR' && !this.dialogueNpc) this.resetPlayerToCenter();
      if (e.code === 'KeyE' && !this.freeCamMode) {
        if (this.dialogueNpc) this.closeDialogue();
        else if (this.nearestNpc) this.openDialogue(this.nearestNpc);
      }
    };

    this._onKeyUp = (e) => this.keys.delete(e.code);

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
      if (this.freeCamMode) {
        this.freeCamYaw -= dx * 0.0055;
        this.freeCamPitch = THREE.MathUtils.clamp(this.freeCamPitch - dy * 0.005, -1.35, 1.35);
      } else {
        this.cameraYaw -= dx * 0.006;
        this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + dy * 0.005, -0.1, 1.15);
      }
    };

    this._onMouseUp = () => { this.isDragging = false; };

    this._onWheel = (e) => {
      if (!this.running || e.target !== this.renderer?.domElement) return;
      this.cameraDist = THREE.MathUtils.clamp(this.cameraDist + e.deltaY * 0.01, 5.5, 24);
    };

    this._onResize = () => {
      if (!this.renderer || !this.camera) return;
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      // Wider vertical FOV in 9:16 portrait so view doesn't feel zoomed-in!
      this.camera.fov = this.isPortrait || w < h ? 76 : 58;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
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
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('mousedown', this._onMouseDown);
    window.removeEventListener('mousemove', this._onMouseMove);
    window.removeEventListener('mouseup', this._onMouseUp);
    window.removeEventListener('wheel', this._onWheel);
    window.removeEventListener('resize', this._onResize);
    this.speechLayer.innerHTML = '';
    if (this.renderer) this.renderer.dispose();
  }
}
