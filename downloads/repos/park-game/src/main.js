import { ParkGame } from './game/ParkGame.js';
import { RaceGame, RACE_CARS } from './game/RaceGame.js';
import { MarbleGame } from './game/MarbleGame.js';
import { CHARACTER_CONFIGS } from './game/dialogues.js';

const appStage = document.getElementById('app-stage');
const entryScreen = document.getElementById('entry-screen');
const mainMenu = document.getElementById('main-menu');
const settingsModal = document.getElementById('settings-modal');
const switchVoteModal = document.getElementById('switch-vote-modal');
const setupScreen = document.getElementById('setup-screen');
const loadingScreen = document.getElementById('loading-screen');
const gameScreen = document.getElementById('game-screen');
const raceScreen = document.getElementById('race-screen');
const marbleScreen = document.getElementById('marble-screen');

// Entry screen DOM
const entryYtInput = document.getElementById('entry-yt-input');
const entryYtStatus = document.getElementById('entry-yt-status');
const btnEntryConnect = document.getElementById('btn-entry-connect');
const btnEntryOffline = document.getElementById('btn-entry-offline');

// Stream Control Bar DOM
const streamControlBar = document.getElementById('stream-control-bar');
const streamPhaseLabel = document.getElementById('stream-phase-label');
const streamPhaseTimer = document.getElementById('stream-phase-timer');
const btnStreamToggle = document.getElementById('btn-stream-toggle');
const btnStreamSkip = document.getElementById('btn-stream-skip');

// Switch Vote Modal DOM
const voteYesCountEl = document.getElementById('vote-yes-count');
const voteNoCountEl = document.getElementById('vote-no-count');
const switchVoteTimerEl = document.getElementById('switch-vote-timer');

// Settings DOM
const ratioButtons = Array.from(document.querySelectorAll('.ratio-card'));
const ytUrlInput = document.getElementById('yt-url-input');
const btnYtConnect = document.getElementById('btn-yt-connect');
const btnYtDisconnect = document.getElementById('btn-yt-disconnect');
const ytStatusText = document.getElementById('yt-status-text');
let currentAspectRatio = '16:9';

// Setup screen DOM
const setupEyebrow = document.getElementById('setup-eyebrow');
const setupTitle = document.getElementById('setup-title');
const setupLimitHint = document.getElementById('setup-limit-hint');
const setupCountInput = document.getElementById('setup-count-input');
const setupNamesGrid = document.getElementById('setup-names-grid');
const setupFpsNote = document.getElementById('setup-fps-note');
const btnCountMinus = document.getElementById('btn-count-minus');
const btnCountPlus = document.getElementById('btn-count-plus');
const btnModeBotYt = document.getElementById('btn-mode-bot-yt');
const btnModeYtOnly = document.getElementById('btn-mode-yt-only');
const setupBotSection = document.getElementById('setup-bot-section');
const setupYtSection = document.getElementById('setup-yt-section');
const ytLobbyStatus = document.getElementById('yt-lobby-status');
const ytLobbyCmdHint = document.getElementById('yt-lobby-cmd-hint');
const ytLobbyCount = document.getElementById('yt-lobby-count');
const ytLobbyMax = document.getElementById('yt-lobby-max');
const ytLobbyList = document.getElementById('yt-lobby-list');

// Loading DOM
const loadingTitle = document.getElementById('loading-title');
const loadingBar = document.getElementById('loading-bar');
const loadingStatus = document.getElementById('loading-status');
const loadingPercent = document.getElementById('loading-percent');

// Game 1 DOM
const canvasContainer = document.getElementById('canvas-container');
const speechLayer = document.getElementById('speech-layer');
const minimapCanvas = document.getElementById('minimap-canvas');
const charSwitcher = document.getElementById('char-switcher');
const btnParkFreeCam = document.getElementById('btn-park-freecam');
const parkFpsEl = document.getElementById('park-fps');
const interactPrompt = document.getElementById('interact-prompt');
const interactText = document.getElementById('interact-text');
const dialoguePanel = document.getElementById('dialogue-panel');
const dialogueDot = document.getElementById('dialogue-dot');
const dialogueName = document.getElementById('dialogue-name');
const dialogueRole = document.getElementById('dialogue-role');
const dialogueText = document.getElementById('dialogue-text');
const dialogueChoices = document.getElementById('dialogue-choices');
const dialogueForm = document.getElementById('dialogue-form');
const dialogueCustomInput = document.getElementById('dialogue-custom-input');
const parkChatForm = document.getElementById('park-chat-form');
const parkChatUser = document.getElementById('park-chat-user');
const parkChatMsg = document.getElementById('park-chat-msg');
const parkChatLog = document.getElementById('park-chat-log');

// Game 2 DOM
const raceCanvasContainer = document.getElementById('race-canvas-container');
const raceGridOverlay = document.getElementById('race-grid-overlay');
const btnRaceStart = document.getElementById('btn-race-start');
const btnRacePause = document.getElementById('btn-race-pause');
const btnRaceReset = document.getElementById('btn-race-reset');
const btnRaceSpeed = document.getElementById('btn-race-speed');
const btnRaceCamPage = document.getElementById('btn-race-cam-page');
const raceCamBar = document.getElementById('race-cam-bar');
const overviewCamTitle = document.getElementById('overview-cam-title');
const raceFpsEl = document.getElementById('race-fps');
const raceRankList = document.getElementById('race-rank-list');
const raceCountdown = document.getElementById('race-countdown');
const raceFinishModal = document.getElementById('race-finish-modal');
const raceWinnerTitle = document.getElementById('race-winner-title');
const racePodiumList = document.getElementById('race-podium-list');
const btnRaceToggleRank = document.getElementById('btn-race-toggle-rank');
const btnRaceToggleChat = document.getElementById('btn-race-toggle-chat');
const raceLeaderboardEl = document.getElementById('race-leaderboard');
const raceChatplayWrap = document.querySelector('.race-chatplay-wrap');
const raceChatForm = document.getElementById('race-chat-form');
const raceChatUser = document.getElementById('race-chat-user');
const raceChatMsg = document.getElementById('race-chat-msg');
const raceChatLog = document.getElementById('race-chat-log');
const camPanes = Array.from(document.querySelectorAll('.cam-subgrid .cam-pane'));

// Game 3 (Marble Race) DOM
const marbleCanvasContainer = document.getElementById('marble-canvas-container');
const btnMarbleStart = document.getElementById('btn-marble-start');
const btnMarblePause = document.getElementById('btn-marble-pause');
const btnMarbleNewMap = document.getElementById('btn-marble-newmap');
const marbleFpsEl = document.getElementById('marble-fps');
const marbleRankList = document.getElementById('marble-rank-list');
const marbleFinishModal = document.getElementById('marble-finish-modal');
const marbleWinnerTitle = document.getElementById('marble-winner-title');
const marblePodiumList = document.getElementById('marble-podium-list');

const PALETTE = [
  '#f59e0b', '#22c55e', '#a855f7', '#38bdf8', '#ef4444', '#ec4899',
  '#14b8a6', '#eab308', '#6366f1', '#f97316', '#84cc16', '#06b6d4',
  '#f43f5e', '#10b981', '#8b5cf6', '#0ea5e9'
];

const SAMPLE_NAMES = [
  'Taha', 'Ali', 'Ayşe', 'Mehmet', 'Zeynep', 'Kerem',
  'Elif', 'Emre', 'Selin', 'Burak', 'Deniz', 'Ece',
  'Mert', 'Defne', 'Kaan', 'İrem'
];

const GAME_LIMITS = {
  park: { min: 2, max: 12, defaultCount: 4 },
  race: { min: 2, max: 10, defaultCount: 4 },
  marble: { min: 2, max: 16, defaultCount: 10 }
};

let pendingGame = 'park';
let setupMode = 'bot-yt';
let ytLobbyParticipants = [];
let ytConnected = false;

let parkGame = null;
let parkLoaded = false;
let raceGame = null;
let raceLoaded = false;
let raceSpeedMult = 1;
let currentRaceParticipants = [];
let userPickedRaceCam = false;
let marbleGame = null;
let marbleLoaded = false;

// ==================== STREAM AUTO-LOOP STATE ====================
const stream = {
  active: false,
  paused: false,
  phase: 'idle', // 'idle' | 'menu_vote' | 'join_phase' | 'park_play' | 'race_play' | 'marble_play' | 'post_wait' | 'switch_vote'
  currentGame: 'park',
  remaining: 0,
  menuVotes: new Map(), // user -> 1 | 2 | 3
  switchVotes: new Map() // user -> 'yes' | 'no'
};

function showScreen(target) {
  for (const el of [entryScreen, mainMenu, setupScreen, loadingScreen, gameScreen, raceScreen, marbleScreen]) {
    el.classList.toggle('active', el === target);
  }
}

function formatTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  if (s >= 60) {
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  }
  return `${s}s`;
}

function updateStreamBarUI() {
  streamControlBar.classList.toggle('hidden', !stream.active);
  if (!stream.active) return;

  const labels = {
    menu_vote: '🗳️ Oyun Oylaması (1 / 2 / 3)',
    join_phase: stream.currentGame === 'park'
      ? '⏳ Katılım: !katıl fırıncı/zombi/zombi2'
      : stream.currentGame === 'race'
        ? '⏳ Katılım: katıl 1 / 2 / 3 / 4'
        : '⏳ Katılım: !katıl (Profilinle Katıl!)',
    park_play: '🌳 Park Sohbet Aktif',
    race_play: '🏎️ Pist Yarışı Aktif',
    marble_play: '🔮 Bilye Yarışı Aktif',
    post_wait: '🏆 Kazanan Kutlaması',
    switch_vote: '🔄 Farklı Oyun? (evet / hayır)'
  };

  streamPhaseLabel.textContent = labels[stream.phase] || '🔴 Canlı Döngü';
  streamPhaseTimer.textContent = stream.remaining > 0 ? formatTime(stream.remaining) : 'CANLI';
  btnStreamToggle.textContent = stream.paused ? '▶ Başlat' : '⏸ Duraklat';
}

function updateMenuVoteBars() {
  const counts = { 1: 0, 2: 0, 3: 0 };
  for (const v of stream.menuVotes.values()) counts[v] = (counts[v] || 0) + 1;
  for (const id of [1, 2, 3]) {
    document.getElementById(`vote-bar-${id}`)?.classList.toggle('hidden', !stream.active || stream.phase !== 'menu_vote');
    const el = document.getElementById(`vote-cnt-${id}`);
    if (el) el.textContent = String(counts[id]);
  }
}

function updateSwitchVoteUI() {
  let yes = 0, no = 0;
  for (const v of stream.switchVotes.values()) {
    if (v === 'yes') yes++;
    else no++;
  }
  voteYesCountEl.textContent = String(yes);
  voteNoCountEl.textContent = String(no);
  switchVoteTimerEl.textContent = String(Math.max(0, Math.ceil(stream.remaining)));
}

function enterMenuVotePhase() {
  parkGame?.pause();
  raceGame?.pause();
  marbleGame?.pause();
  switchVoteModal.classList.add('hidden');
  raceFinishModal.classList.add('hidden');
  marbleFinishModal.classList.add('hidden');

  stream.phase = 'menu_vote';
  stream.remaining = 15;
  stream.menuVotes.clear();
  showScreen(mainMenu);
  updateMenuVoteBars();
  updateStreamBarUI();
}

async function enterAutoJoinPhase(gameType) {
  stream.currentGame = gameType;
  stream.phase = 'join_phase';
  stream.remaining = 20;
  switchVoteModal.classList.add('hidden');
  updateMenuVoteBars();
  updateStreamBarUI();

  if (gameType === 'park') {
    await startParkGame([]); // Empty open park — viewers join during 20s!
    parkGame?.setJoinOpen(true);
  } else if (gameType === 'race') {
    await startRaceGameScreen([]); // Empty start line — viewers join with katıl 1..4 during 20s!
    raceGame?.setJoinOpen(true);
  } else if (gameType === 'marble') {
    await startMarbleGameScreen([]); // Empty top chamber — viewers join with !katıl during 20s!
    marbleGame?.setJoinOpen(true);
  }
}

function finishJoinAndStartRound() {
  const g = stream.currentGame;
  if (g === 'park') {
    parkGame?.setJoinOpen(false);
    // If nobody joined in 20s, spawn 4 bots so stream stays lively
    if (parkGame && parkGame.characters.length === 0) {
      const bots = SAMPLE_NAMES.slice(0, 4).map((name, i) => ({ name, color: PALETTE[i], modelIndex: i }));
      parkGame.setParticipants(bots);
      renderParkSwitcher(bots);
    }
    stream.phase = 'park_play';
    stream.remaining = 120; // 2 dakika!
  } else if (g === 'race') {
    raceGame?.setJoinOpen(false);
    if (raceGame && raceGame.cars.length < 2) {
      const bots = SAMPLE_NAMES.slice(0, 4).map((name, i) => ({ name, color: PALETTE[i], modelIndex: i }));
      currentRaceParticipants = bots;
      raceGame.setParticipants(bots);
      renderRaceCamBar(bots);
      updateRaceSubgridLabels();
    }
    stream.phase = 'race_play';
    stream.remaining = 0; // Ends when winner crosses finish line!
    raceGame?.startRace();
  } else if (g === 'marble') {
    marbleGame?.setJoinOpen(false);
    if (marbleGame && marbleGame.marbles.length < 2) {
      const bots = SAMPLE_NAMES.slice(0, 8).map((name, i) => ({ name, color: PALETTE[i], avatarUrl: '' }));
      marbleGame.setParticipants(bots);
    }
    stream.phase = 'marble_play';
    stream.remaining = 0; // Ends when first marble crosses finish line!
    marbleGame?.startRace();
  }
  updateStreamBarUI();
}

function enterSwitchVotePhase() {
  raceFinishModal.classList.add('hidden');
  marbleFinishModal.classList.add('hidden');
  stream.phase = 'switch_vote';
  stream.remaining = 10; // 10 saniye evet/hayır oylaması!
  stream.switchVotes.clear();
  switchVoteModal.classList.remove('hidden');
  updateSwitchVoteUI();
  updateStreamBarUI();
}

function advanceStreamPhase() {
  if (!stream.active) return;

  if (stream.phase === 'menu_vote') {
    const counts = { 1: 0, 2: 0, 3: 0 };
    for (const v of stream.menuVotes.values()) counts[v]++;
    let winner = 1;
    let best = counts[1];
    if (counts[2] > best) { best = counts[2]; winner = 2; }
    if (counts[3] > best) { best = counts[3]; winner = 3; }
    const map = { 1: 'park', 2: 'race', 3: 'marble' };
    enterAutoJoinPhase(map[winner]);
  } else if (stream.phase === 'join_phase') {
    finishJoinAndStartRound();
  } else if (stream.phase === 'park_play') {
    // 2 dakika bitti -> tüm karakterleri kaldır -> 10sn evet/hayır oylaması!
    parkGame?.clearAllCharacters();
    renderParkSwitcher([]);
    enterSwitchVotePhase();
  } else if (stream.phase === 'post_wait') {
    enterSwitchVotePhase();
  } else if (stream.phase === 'switch_vote') {
    switchVoteModal.classList.add('hidden');
    let yes = 0, no = 0;
    for (const v of stream.switchVotes.values()) {
      if (v === 'yes') yes++;
      else no++;
    }
    if (yes > no) {
      enterMenuVotePhase();
    } else {
      // Hayır kazandı -> aynı oyunun yeni 20sn katılım döngüsüne gir!
      enterAutoJoinPhase(stream.currentGame);
    }
  }
}

// 1-second tick for Stream Auto-Loop
setInterval(() => {
  if (!stream.active || stream.paused) return;
  if (stream.remaining > 0) {
    stream.remaining -= 1;
    if (stream.phase === 'switch_vote') updateSwitchVoteUI();
    updateStreamBarUI();
    if (stream.remaining <= 0) {
      advanceStreamPhase();
    }
  }
}, 1000);

btnStreamToggle.addEventListener('click', () => {
  stream.paused = !stream.paused;
  updateStreamBarUI();
});
btnStreamSkip.addEventListener('click', () => {
  stream.remaining = 0;
  advanceStreamPhase();
});

// ==================== ASPECT RATIO (16:9 / 9:16) ====================
function applyAspectRatio(ratio) {
  currentAspectRatio = ratio;
  const isPortrait = ratio === '9:16';
  appStage.classList.toggle('ratio-9-16', isPortrait);
  appStage.classList.toggle('ratio-16-9', !isPortrait);
  ratioButtons.forEach((b) => b.classList.toggle('active', b.dataset.ratio === ratio));

  const syncRenderers = () => {
    parkGame?.setPortraitMode(isPortrait);
    raceGame?.setPortraitMode(isPortrait);
    marbleGame?.resize();
  };
  syncRenderers();
  setTimeout(syncRenderers, 280);
}

// ==================== MENU AMBIENT PARTICLES ====================
function initMenuParticles() {
  const canvas = document.getElementById('menu-particles');
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0;
  const particles = Array.from({ length: 32 }, () => ({
    x: Math.random(), y: Math.random(), r: 1.5 + Math.random() * 2.5,
    vx: (Math.random() - 0.5) * 0.00018, vy: -0.00015 - Math.random() * 0.00025,
    a: 0.25 + Math.random() * 0.5
  }));
  function resize() { w = canvas.width = window.innerWidth; h = canvas.height = window.innerHeight; }
  resize();
  window.addEventListener('resize', resize);
  function loop() {
    if (mainMenu.classList.contains('active')) {
      ctx.clearRect(0, 0, w, h);
      for (const p of particles) {
        p.x = (p.x + p.vx + 1) % 1;
        p.y = (p.y + p.vy + 1) % 1;
        ctx.fillStyle = `rgba(254, 240, 138, ${p.a})`;
        ctx.beginPath();
        ctx.arc(p.x * w, p.y * h, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    requestAnimationFrame(loop);
  }
  loop();
}
initMenuParticles();

// ==================== ENTRY GATE (YOUTUBE LINK OR OFFLINE) ====================
btnEntryOffline.addEventListener('click', () => {
  stream.active = false;
  updateStreamBarUI();
  showScreen(mainMenu);
});

btnEntryConnect.addEventListener('click', async () => {
  const url = entryYtInput.value.trim();
  if (!url) {
    entryYtStatus.textContent = '⚠️ Lütfen YouTube canlı yayın linki veya @kanal adı yaz.';
    return;
  }
  if (!window.desktopAPI?.connectYouTube) {
    entryYtStatus.textContent = '⚠️ YouTube bağlantısı sadece Windows uygulamasında çalışır.';
    return;
  }
  btnEntryConnect.disabled = true;
  entryYtStatus.textContent = '⏳ YouTube canlı yayına bağlanılıyor...';
  ytUrlInput.value = url;
  const res = await window.desktopAPI.connectYouTube(url);
  btnEntryConnect.disabled = false;
  if (res?.ok) {
    stream.active = true;
    stream.paused = false;
    enterMenuVotePhase();
  } else {
    entryYtStatus.textContent = `🔴 ${res?.error || 'Bağlantı başarısız. Yayının açık olduğundan emin ol.'}`;
  }
});

// ==================== PARTICIPANT SETUP SCREEN (OFFLINE / MANUAL) ====================
function setSetupMode(mode) {
  setupMode = mode;
  btnModeBotYt.classList.toggle('active', mode === 'bot-yt');
  btnModeYtOnly.classList.toggle('active', mode === 'yt-only');
  setupBotSection.classList.toggle('hidden', mode !== 'bot-yt');
  setupYtSection.classList.toggle('hidden', mode !== 'yt-only');
  if (mode === 'yt-only') renderYtLobbyList();
}

function renderYtLobbyList() {
  const lim = GAME_LIMITS[pendingGame];
  ytLobbyCount.textContent = String(ytLobbyParticipants.length);
  ytLobbyMax.textContent = String(lim.max);
  ytLobbyStatus.textContent = ytConnected
    ? '🟢 YouTube Canlı Sohbet Bağlı — Katılımcılar bekleniyor...'
    : '⏳ YouTube bağlı değil (Aşağıdan YouTube Ayarını açıp bağlanabilirsin)';

  if (ytLobbyParticipants.length === 0) {
    ytLobbyList.innerHTML = '<div class="yt-lobby-empty">Henüz kimse katılmadı. YouTube sohbetinden katılım bekleniyor...</div>';
    return;
  }

  const modelLabels = pendingGame === 'park'
    ? CHARACTER_CONFIGS.map((c) => c.name)
    : pendingGame === 'race'
      ? RACE_CARS.map((c) => c.name)
      : ['Bilye'];

  ytLobbyList.innerHTML = '';
  ytLobbyParticipants.forEach((p, idx) => {
    const item = document.createElement('div');
    item.className = 'setup-name-item';
    item.innerHTML = `
      <span class="char-dot" style="background:${p.color}"></span>
      <span style="flex:1;font-size:13px;font-weight:700;">${p.name}</span>
      <span class="setup-model-tag">${modelLabels[p.modelIndex % modelLabels.length]}</span>
      <button class="lobby-remove-btn" title="Çıkar">✕</button>
    `;
    item.querySelector('.lobby-remove-btn').addEventListener('click', () => {
      ytLobbyParticipants.splice(idx, 1);
      renderYtLobbyList();
    });
    ytLobbyList.appendChild(item);
  });
}

function handleSetupLobbyChat(user, rawText, avatarUrl = '') {
  const cleanUser = (user || '').trim().slice(0, 16);
  const text = (rawText || '').trim();
  if (!cleanUser || !text) return;

  const norm = text.toLowerCase().replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c');
  if (!norm.startsWith('!katil') && !norm.startsWith('katil')) return;

  const lim = GAME_LIMITS[pendingGame];
  const arg = norm.replace(/^!?katil\s*/, '').trim();
  let modelIndex = 0;

  if (pendingGame === 'park') {
    modelIndex = ytLobbyParticipants.length % CHARACTER_CONFIGS.length;
    if (arg.includes('firinci') || arg.includes('baker') || arg === '1') modelIndex = 0;
    else if (arg.includes('zombi2') || arg.includes('zeki') || arg === '3') modelIndex = 2;
    else if (arg.includes('zombi') || arg.includes('memo') || arg === '2') modelIndex = 1;
  } else if (pendingGame === 'race') {
    const m = arg.match(/([1-4])/);
    if (!m) return;
    modelIndex = Number(m[1]) - 1;
  }

  const existing = ytLobbyParticipants.find((p) => p.name.toLowerCase() === cleanUser.toLowerCase());
  if (existing) {
    existing.modelIndex = modelIndex;
    if (avatarUrl) existing.avatarUrl = avatarUrl;
    renderYtLobbyList();
    return;
  }

  if (ytLobbyParticipants.length >= lim.max) return;
  ytLobbyParticipants.push({
    name: cleanUser,
    color: PALETTE[ytLobbyParticipants.length % PALETTE.length],
    modelIndex,
    avatarUrl,
    isChatControlled: true
  });
  renderYtLobbyList();
}

function openSetupScreen(gameType) {
  pendingGame = gameType;
  ytLobbyParticipants = [];
  const lim = GAME_LIMITS[gameType];

  if (gameType === 'park') {
    setupEyebrow.textContent = 'OYUN 01 · GENİŞ PARK MACERASI';
    setupTitle.textContent = 'Parka Kimler Girsin?';
    setupLimitHint.textContent = `Yüksek FPS için kişi sınırı: ${lim.min} – ${lim.max} kişi`;
    ytLobbyCmdHint.textContent = 'İzleyiciler chatten "!katıl fırıncı / zombi / zombi2" yazarak katılabilir.';
    setupFpsNote.textContent = 'Orijinal 3 karakter modeli VRAM paylaşımıyla kullanılır.';
  } else if (gameType === 'race') {
    setupEyebrow.textContent = 'OYUN 02 · PİST YARIŞI';
    setupTitle.textContent = 'Yarışa Kimler Katılsın?';
    setupLimitHint.textContent = `Akıcı performans için sınır: ${lim.min} – ${lim.max} yarışmacı`;
    ytLobbyCmdHint.textContent = 'İzleyiciler chatten "katıl 1 / 2 / 3 / 4" yazarak arabasını seçip katılır.';
    setupFpsNote.textContent = 'Orijinal 4 yarış arabası 2-2-2 dizilimiyle yarışır.';
  } else {
    setupEyebrow.textContent = 'OYUN 03 · MARBLE RACE (BİLYE YARIŞI)';
    setupTitle.textContent = 'Kaç Bilye Yarışsın?';
    setupLimitHint.textContent = `Bilye sayısı: ${lim.min} – ${lim.max} yarışmacı`;
    ytLobbyCmdHint.textContent = 'İzleyiciler chatten "!katıl" yazdığında YouTube profil fotoğrafları bilye olur!';
    setupFpsNote.textContent = 'Matter.js 2D fizik motoru · Her tur prosedürel yeni harita.';
  }

  setupCountInput.min = String(lim.min);
  setupCountInput.max = String(lim.max);
  setupCountInput.value = String(lim.defaultCount);
  renderSetupNameInputs(lim.defaultCount, true);
  setSetupMode('bot-yt');
  showScreen(setupScreen);
}

function renderSetupNameInputs(count, resetNames = false) {
  const existing = resetNames ? [] : Array.from(setupNamesGrid.querySelectorAll('input')).map((i) => i.value);
  const modelLabels = pendingGame === 'park'
    ? CHARACTER_CONFIGS.map((c) => c.name)
    : pendingGame === 'race'
      ? RACE_CARS.map((c) => c.name)
      : ['Bilye'];

  setupNamesGrid.innerHTML = '';
  for (let i = 0; i < count; i++) {
    const color = PALETTE[i % PALETTE.length];
    const defaultName = pendingGame === 'marble'
      ? (SAMPLE_NAMES[i % SAMPLE_NAMES.length])
      : pendingGame === 'park'
        ? (i < CHARACTER_CONFIGS.length ? CHARACTER_CONFIGS[i].name : `Katılımcı ${i + 1}`)
        : (i < RACE_CARS.length ? RACE_CARS[i].name : `Yarışçı ${i + 1}`);
    const val = existing[i] !== undefined ? existing[i] : defaultName;

    const item = document.createElement('div');
    item.className = 'setup-name-item';
    item.innerHTML = `
      <span class="char-dot" style="background:${color}"></span>
      <input type="text" maxlength="18" value="${val.replace(/"/g, '&quot;')}" placeholder="İsim ${i + 1}" />
      <span class="setup-model-tag">${modelLabels[i % modelLabels.length]}</span>
    `;
    setupNamesGrid.appendChild(item);
  }
}

function clampSetupCount(val) {
  const lim = GAME_LIMITS[pendingGame];
  const n = Math.max(lim.min, Math.min(lim.max, Number(val) || lim.min));
  setupCountInput.value = String(n);
  renderSetupNameInputs(n, false);
}

btnCountMinus.addEventListener('click', () => clampSetupCount(Number(setupCountInput.value) - 1));
btnCountPlus.addEventListener('click', () => clampSetupCount(Number(setupCountInput.value) + 1));
setupCountInput.addEventListener('change', () => clampSetupCount(setupCountInput.value));
btnModeBotYt.addEventListener('click', () => setSetupMode('bot-yt'));
btnModeYtOnly.addEventListener('click', () => setSetupMode('yt-only'));

document.getElementById('btn-setup-random-names').addEventListener('click', () => {
  setupNamesGrid.querySelectorAll('input').forEach((inp, i) => { inp.value = SAMPLE_NAMES[i % SAMPLE_NAMES.length]; });
});
document.getElementById('btn-setup-back').addEventListener('click', () => showScreen(mainMenu));
document.getElementById('btn-lobby-open-settings').addEventListener('click', () => settingsModal.classList.remove('hidden'));
document.getElementById('btn-lobby-clear').addEventListener('click', () => { ytLobbyParticipants = []; renderYtLobbyList(); });

document.getElementById('btn-setup-start').addEventListener('click', () => {
  let participants;
  if (setupMode === 'yt-only') {
    if (ytLobbyParticipants.length === 0) {
      ytLobbyStatus.textContent = '⚠️ Başlatmak için chatten en az 1 kişi katılmalı!';
      return;
    }
    participants = ytLobbyParticipants.map((p) => ({ ...p }));
  } else {
    const inputs = Array.from(setupNamesGrid.querySelectorAll('input'));
    participants = inputs.map((inp, i) => ({
      name: inp.value.trim() || `Katılımcı ${i + 1}`,
      color: PALETTE[i % PALETTE.length],
      modelIndex: i,
      avatarUrl: ''
    }));
  }

  if (pendingGame === 'park') startParkGame(participants);
  else if (pendingGame === 'race') startRaceGameScreen(participants);
  else startMarbleGameScreen(participants);
});

// ==================== GAME 1: GENİŞ PARK ====================
function renderParkSwitcher(participants) {
  charSwitcher.innerHTML = '';
  participants.forEach((p, idx) => {
    const btn = document.createElement('button');
    btn.className = 'char-btn';
    btn.dataset.char = String(idx);
    btn.innerHTML = `<span class="char-dot" style="background:${p.color}"></span><span class="char-btn-name">${idx + 1}. ${p.name}</span>`;
    btn.addEventListener('click', () => parkGame?.switchCharacter(idx));
    charSwitcher.appendChild(btn);
  });
}

async function startParkGame(participants) {
  raceGame?.pause();
  marbleGame?.pause();
  renderParkSwitcher(participants);

  if (parkLoaded && parkGame) {
    parkGame.setParticipants(participants);
    showScreen(gameScreen);
    parkGame.setPortraitMode(currentAspectRatio === '9:16');
    parkGame.resume();
    return;
  }

  loadingTitle.textContent = 'Geniş Park Hazırlanıyor...';
  showScreen(loadingScreen);
  loadingBar.style.width = '4%';
  loadingPercent.textContent = '4%';
  loadingStatus.textContent = '3D motor başlatılıyor...';

  parkGame = new ParkGame({
    container: canvasContainer,
    speechLayer,
    minimapCanvas,
    onProgress: (pct, msg) => {
      loadingBar.style.width = `${pct}%`;
      loadingPercent.textContent = `${pct}%`;
      loadingStatus.textContent = msg;
    },
    onFps: (fps) => { parkFpsEl.textContent = `${fps} FPS`; },
    onInteractChange: (npc) => {
      if (npc) {
        interactText.textContent = `${npc.config.name} ile Konuş`;
        interactPrompt.classList.remove('hidden');
      } else interactPrompt.classList.add('hidden');
    },
    onDialogueOpen: (npc, greeting) => {
      interactPrompt.classList.add('hidden');
      dialogueDot.style.background = npc.config.color;
      dialogueName.textContent = npc.config.name;
      dialogueRole.textContent = npc.config.role;
      dialogueText.textContent = greeting;
      renderDialogueChoices(npc);
      dialoguePanel.classList.remove('hidden');
    },
    onDialogueClose: () => {
      dialoguePanel.classList.add('hidden');
      dialogueCustomInput.blur();
    },
    onCharacterSwitch: (idx, isFreeCam = false) => {
      btnParkFreeCam.classList.toggle('active', !!isFreeCam);
      charSwitcher.querySelectorAll('.char-btn').forEach((btn, i) => btn.classList.toggle('active', !isFreeCam && i === idx));
    }
  });

  try {
    await parkGame.init(participants, currentAspectRatio === '9:16');
    parkLoaded = true;
    showScreen(gameScreen);
    parkGame.setPortraitMode(currentAspectRatio === '9:16');
  } catch (err) {
    loadingStatus.textContent = `Hata: ${err.message || err}`;
  }
}

function renderDialogueChoices(npc) {
  dialogueChoices.innerHTML = '';
  for (const topic of npc.config.topics) {
    const btn = document.createElement('button');
    btn.className = 'choice-btn';
    btn.textContent = topic.label;
    btn.addEventListener('click', () => {
      const reply = parkGame.handleDialogueTopic(topic);
      if (reply) dialogueText.textContent = reply;
    });
    dialogueChoices.appendChild(btn);
  }
  const followBtn = document.createElement('button');
  followBtn.className = 'choice-btn';
  followBtn.textContent = npc.followingPlayer ? '🚶 Serbest dolaşabilirsin' : '🤝 Benimle parkı gez!';
  followBtn.addEventListener('click', () => {
    const res = parkGame.toggleFollowNpc();
    if (res) {
      dialogueText.textContent = res.reply;
      followBtn.textContent = res.following ? '🚶 Serbest dolaşabilirsin' : '🤝 Benimle parkı gez!';
    }
  });
  dialogueChoices.appendChild(followBtn);
}

// ==================== GAME 2: PİST YARIŞI ====================
function renderRaceCamBar(participants) {
  raceCamBar.innerHTML = '';
  const items = [
    { mode: 'leader-reverse', label: '🔄 Ters #1' },
    { mode: 'overview', label: '🌐 #1 Arka' },
    { mode: 'grid', label: '⊞ 5 Cam' },
    ...participants.map((p, i) => ({ mode: `car-${i}`, label: `${i + 1}` }))
  ];
  for (const it of items) {
    const btn = document.createElement('button');
    btn.className = `cam-mode-btn${it.mode === (raceGame?.viewMode || 'leader-reverse') ? ' active' : ''}`;
    btn.dataset.mode = it.mode;
    btn.textContent = it.label;
    btn.addEventListener('click', () => {
      userPickedRaceCam = true;
      setRaceCameraMode(it.mode);
    });
    raceCamBar.appendChild(btn);
  }
  btnRaceCamPage.classList.toggle('hidden', participants.length <= 4);
}

function updateRaceSubgridLabels() {
  if (!raceGame) return;
  const slots = raceGame.getSubgridCarIndices();
  for (let s = 0; s < 4; s++) {
    const idx = slots[s];
    const dot = document.getElementById(`cam-dot-${s}`);
    const nameEl = document.getElementById(`cam-name-${s}`);
    const statEl = document.getElementById(`cam-stat-${s}`);
    if (idx !== null && currentRaceParticipants[idx]) {
      const p = currentRaceParticipants[idx];
      const wins = raceGame.getWins(p.name);
      dot.style.background = p.color;
      nameEl.textContent = `${idx + 1}. ${p.name}${wins > 0 ? ` 👑${wins}` : ''}`;
      camPanes[s].dataset.carIdx = String(idx);
    } else {
      dot.style.background = '#64748b';
      nameEl.textContent = 'Genel Görüş';
      statEl.textContent = '';
      camPanes[s].dataset.carIdx = '';
    }
  }
}

async function startRaceGameScreen(participants) {
  parkGame?.closeDialogue();
  parkGame?.pause();
  marbleGame?.pause();
  currentRaceParticipants = participants;
  renderRaceCamBar(participants);

  if (raceLoaded && raceGame) {
    raceGame.setParticipants(participants);
    raceGame.setPortraitMode(currentAspectRatio === '9:16');
    updateRaceSubgridLabels();
    if (!userPickedRaceCam) setRaceCameraMode('leader-reverse');
    showScreen(raceScreen);
    raceGame.resize();
    raceGame.resume();
    return;
  }

  loadingTitle.textContent = 'Pist Yarışı Hazırlanıyor...';
  showScreen(loadingScreen);
  loadingBar.style.width = '4%';
  loadingPercent.textContent = '4%';
  loadingStatus.textContent = 'Yarış pisti ve 4 araç yükleniyor...';

  raceGame = new RaceGame({
    container: raceCanvasContainer,
    onProgress: (pct, msg) => {
      loadingBar.style.width = `${pct}%`;
      loadingPercent.textContent = `${pct}%`;
      loadingStatus.textContent = msg;
    },
    onFps: (fps) => { raceFpsEl.textContent = `${fps} FPS`; },
    onStateChange: (st) => {
      raceFinishModal.classList.toggle('hidden', st !== 'finished');
      btnRaceStart.disabled = st === 'racing' || st === 'countdown';
      btnRaceStart.style.opacity = btnRaceStart.disabled ? '0.55' : '1';
      btnRacePause.disabled = st !== 'racing' && st !== 'paused';
      btnRacePause.textContent = st === 'paused' ? '▶' : '⏸';
    },
    onCountdown: (label) => {
      raceCountdown.classList.toggle('hidden', !label);
      if (label) raceCountdown.textContent = label;
    },
    onTelemetry: (list) => {
      const slots = raceGame.getSubgridCarIndices();
      for (let s = 0; s < 4; s++) {
        const idx = slots[s];
        const el = document.getElementById(`cam-stat-${s}`);
        if (el && idx !== null && list[idx]) el.textContent = `#${list[idx].rank} · ${list[idx].kmh} km/h`;
      }
      const sorted = [...list].sort((a, b) => a.rank - b.rank);
      if (overviewCamTitle && sorted[0]) {
        const crownTxt = sorted[0].wins > 0 ? ` 👑${sorted[0].wins}` : '';
        overviewCamTitle.textContent = `GENEL GÖRÜŞ · #1 ${sorted[0].name}${crownTxt}`;
      }
      raceRankList.innerHTML = sorted
        .map((c) => `
          <div class="rank-row clickable" data-car="${c.index}">
            <div class="rank-left">
              <span class="rank-num">#${c.rank}</span>
              <span class="char-dot" style="background:${c.color}"></span>
              <span>${c.name}${c.wins > 0 ? `<span class="crown-badge">👑${c.wins}</span>` : ''}</span>
            </div>
            <span class="rank-right">${c.finished ? '🏁 KAZANDI' : `${c.kmh} km/h`}</span>
          </div>`)
        .join('');
    },
    onFinish: (sortedCars, winner) => {
      const medals = ['🥇', '🥈', '🥉'];
      raceWinnerTitle.textContent = winner ? `🏆 ${winner.config.name} KAZANDI!` : '🏆 YARIŞ TAMAMLANDI!';
      racePodiumList.innerHTML = sortedCars
        .map((c, idx) => `
          <div class="rank-row">
            <div class="rank-left">
              <span class="rank-num">${medals[idx] || `${idx + 1}.`}</span>
              <span class="char-dot" style="background:${c.config.color}"></span>
              <span>${c.config.name}${c.config.wins > 0 ? `<span class="crown-badge">👑${c.config.wins}</span>` : ''}</span>
            </div>
            <span class="rank-right">${idx === 0 ? `${c.finishTime.toFixed(2)} sn` : `${Math.max(0, Math.round(c.distance))} m`}</span>
          </div>`)
        .join('');
      raceFinishModal.classList.remove('hidden');

      // 15 saniye otomatik yeniden başlama (5sn kutlama + 10sn evet/hayır oylaması!)
      if (stream.active) {
        stream.phase = 'post_wait';
        stream.remaining = 5;
        updateStreamBarUI();
      } else {
        setTimeout(() => {
          if (raceScreen.classList.contains('active') && raceGame?.raceState === 'finished') {
            raceFinishModal.classList.add('hidden');
            raceGame.resetRace();
            raceGame.startRace();
          }
        }, 15000);
      }
    }
  });

  try {
    await raceGame.init(participants, currentAspectRatio === '9:16');
    raceLoaded = true;
    raceGame.setPortraitMode(currentAspectRatio === '9:16');
    updateRaceSubgridLabels();
    setRaceCameraMode('leader-reverse');
    showScreen(raceScreen);
    raceGame.resize();
  } catch (err) {
    loadingStatus.textContent = `Hata: ${err.message || err}`;
  }
}

function setRaceCameraMode(mode) {
  if (!raceGame) return;
  raceGame.setViewMode(mode);
  raceGridOverlay.classList.toggle('single-mode', mode !== 'grid');
  raceCamBar.querySelectorAll('.cam-mode-btn').forEach((btn) => btn.classList.toggle('active', btn.dataset.mode === mode));
}

// ==================== GAME 3: MARBLE RACE (BİLYE YARIŞI) ====================
async function startMarbleGameScreen(participants) {
  parkGame?.closeDialogue();
  parkGame?.pause();
  raceGame?.pause();
  marbleFinishModal.classList.add('hidden');

  if (marbleLoaded && marbleGame) {
    marbleGame.setParticipants(participants);
    showScreen(marbleScreen);
    marbleGame.resize();
    marbleGame.resume();
    return;
  }

  showScreen(marbleScreen);

  marbleGame = new MarbleGame({
    container: marbleCanvasContainer,
    onFps: (fps) => { marbleFpsEl.textContent = `${fps} FPS`; },
    onStateChange: (st) => {
      marbleFinishModal.classList.toggle('hidden', st !== 'finished');
      btnMarbleStart.disabled = st === 'racing';
      btnMarblePause.disabled = st !== 'racing' && st !== 'paused';
      btnMarblePause.textContent = st === 'paused' ? '▶' : '⏸';
    },
    onTelemetry: (list) => {
      const sorted = [...list].sort((a, b) => a.rank - b.rank).slice(0, 8);
      marbleRankList.innerHTML = sorted
        .map((m) => `
          <div class="rank-row">
            <div class="rank-left">
              <span class="rank-num">#${m.rank}</span>
              <span class="char-dot" style="background:${m.color}"></span>
              <span>${m.name}${m.wins > 0 ? `<span class="crown-badge">👑${m.wins}</span>` : ''}</span>
            </div>
            <span class="rank-right">${m.finished ? '🏁' : `%${m.progress}`}</span>
          </div>`)
        .join('');
    },
    onFinish: (sorted, winner) => {
      const medals = ['🥇', '🥈', '🥉'];
      marbleWinnerTitle.textContent = winner ? `🏆 ${winner.name} KAZANDI!` : '🏆 YARIŞ BİTTİ!';
      marblePodiumList.innerHTML = sorted.slice(0, 8)
        .map((m, idx) => `
          <div class="rank-row">
            <div class="rank-left">
              <span class="rank-num">${medals[idx] || `${idx + 1}.`}</span>
              <span class="char-dot" style="background:${m.color}"></span>
              <span>${m.name}${m.wins > 0 ? `<span class="crown-badge">👑${m.wins}</span>` : ''}</span>
            </div>
            <span class="rank-right">${idx === 0 ? `${m.finishTime.toFixed(2)} sn` : `#${idx + 1}`}</span>
          </div>`)
        .join('');
      marbleFinishModal.classList.remove('hidden');

      if (stream.active) {
        stream.phase = 'post_wait';
        stream.remaining = 5;
        updateStreamBarUI();
      }
    }
  });

  marbleGame.init(participants);
  marbleLoaded = true;
  marbleGame.resize();
}

// ==================== CHATPLAY MESSAGE ROUTER ====================
function appendChatLog(logEl, user, msg) {
  const line = document.createElement('div');
  line.className = 'chat-log-line';
  line.innerHTML = `<b>${user}:</b> ${msg}`;
  logEl.appendChild(line);
  while (logEl.children.length > 18) logEl.removeChild(logEl.firstChild);
  logEl.scrollTop = logEl.scrollHeight;
}

function handleParkChatInput(user, text) {
  if (!parkGame) return;
  const norm = text.trim().toLowerCase().replace(/ı/g, 'i');
  const isJoinCmd = norm.startsWith('!katil') || norm.startsWith('katil');
  const res = parkGame.handleChatCommand(user, text, PALETTE);
  // !katıl komutu oyun içi sohbette gözükmez!
  if (!isJoinCmd && res.ok && res.message) {
    appendChatLog(parkChatLog, user, res.message);
  }
  if (res.joined && res.participants) {
    renderParkSwitcher(res.participants);
  }
}

function handleRaceChatInput(user, text) {
  if (!raceGame) return;
  const norm = text.trim().toLowerCase().replace(/ı/g, 'i');
  const match = norm.match(/^!?katil\s*([1-4])/);
  if (match) {
    const carNum = Number(match[1]);
    const res = raceGame.joinFromChat(user, carNum, PALETTE);
    if (res.ok && res.participants) {
      currentRaceParticipants = res.participants;
      renderRaceCamBar(currentRaceParticipants);
      updateRaceSubgridLabels();
    }
    return;
  }
  if (norm.startsWith('!katil') || norm.startsWith('katil')) return;
  appendChatLog(raceChatLog, user, text);
}

function handleMarbleChatInput(user, text, avatarUrl = '') {
  if (!marbleGame) return;
  const norm = text.trim().toLowerCase().replace(/ı/g, 'i');
  if (norm.startsWith('!katil') || norm.startsWith('katil')) {
    marbleGame.joinFromChat(user, avatarUrl, PALETTE);
  }
}

window.chatPlay = {
  onMessage(username, text, avatarUrl = '') {
    const norm = (text || '').trim().toLowerCase().replace(/ı/g, 'i');

    // 1. Switch Vote (evet / hayır)
    if (stream.active && stream.phase === 'switch_vote') {
      if (norm === 'evet' || norm === '!evet') {
        stream.switchVotes.set(username.toLowerCase(), 'yes');
        updateSwitchVoteUI();
      } else if (norm === 'hayir' || norm === '!hayir') {
        stream.switchVotes.set(username.toLowerCase(), 'no');
        updateSwitchVoteUI();
      }
      return;
    }

    // 2. Main Menu Game Vote (1 / 2 / 3)
    if (stream.active && stream.phase === 'menu_vote' && mainMenu.classList.contains('active')) {
      if (norm === '1' || norm === '2' || norm === '3') {
        stream.menuVotes.set(username.toLowerCase(), Number(norm));
        updateMenuVoteBars();
      }
      return;
    }

    // 3. Active Screen routing
    if (setupScreen.classList.contains('active')) handleSetupLobbyChat(username, text, avatarUrl);
    else if (gameScreen.classList.contains('active')) handleParkChatInput(username, text);
    else if (raceScreen.classList.contains('active')) handleRaceChatInput(username, text);
    else if (marbleScreen.classList.contains('active')) handleMarbleChatInput(username, text, avatarUrl);
  }
};

// ==================== YOUTUBE LIVE CHAT IPC ====================
if (window.desktopAPI?.onYouTubeStatus) {
  window.desktopAPI.onYouTubeStatus(({ connected, status }) => {
    ytConnected = !!connected;
    ytStatusText.textContent = status || (connected ? '🟢 Bağlandı' : '⚪ Bağlı değil');
    entryYtStatus.textContent = ytStatusText.textContent;
    btnYtDisconnect.classList.toggle('hidden', !connected);
    btnYtConnect.disabled = false;
    if (setupScreen.classList.contains('active') && setupMode === 'yt-only') renderYtLobbyList();
  });

  window.desktopAPI.onYouTubeMessage(({ user, text, avatarUrl }) => {
    window.chatPlay.onMessage(user, text, avatarUrl || '');
  });
}

btnYtConnect.addEventListener('click', async () => {
  const url = ytUrlInput.value.trim();
  if (!url) { ytStatusText.textContent = '⚠️ YouTube canlı yayın linki yaz.'; return; }
  if (!window.desktopAPI?.connectYouTube) return;
  btnYtConnect.disabled = true;
  ytStatusText.textContent = '⏳ Bağlanılıyor...';
  const res = await window.desktopAPI.connectYouTube(url);
  if (!res?.ok) {
    btnYtConnect.disabled = false;
    ytStatusText.textContent = `🔴 ${res?.error || 'Bağlantı başarısız.'}`;
  }
});
btnYtDisconnect.addEventListener('click', async () => { await window.desktopAPI?.disconnectYouTube?.(); });

// ==================== UI LISTENERS ====================
document.getElementById('btn-menu-settings').addEventListener('click', () => settingsModal.classList.remove('hidden'));
document.getElementById('btn-settings-close').addEventListener('click', () => settingsModal.classList.add('hidden'));
settingsModal.addEventListener('click', (e) => { if (e.target === settingsModal) settingsModal.classList.add('hidden'); });
ratioButtons.forEach((btn) => btn.addEventListener('click', () => applyAspectRatio(btn.dataset.ratio)));

btnParkFreeCam.addEventListener('click', () => parkGame?.toggleFreeCam());

document.getElementById('btn-play-game-1').addEventListener('click', () => openSetupScreen('park'));
document.getElementById('btn-play-game-2').addEventListener('click', () => openSetupScreen('race'));
document.getElementById('btn-play-game-3').addEventListener('click', () => openSetupScreen('marble'));

document.getElementById('btn-back-menu').addEventListener('click', () => {
  parkGame?.closeDialogue();
  parkGame?.pause();
  showScreen(mainMenu);
});
document.getElementById('btn-race-back-menu').addEventListener('click', () => { raceGame?.pause(); showScreen(mainMenu); });
document.getElementById('btn-race-finish-menu').addEventListener('click', () => { raceFinishModal.classList.add('hidden'); raceGame?.pause(); showScreen(mainMenu); });
document.getElementById('btn-marble-back-menu').addEventListener('click', () => { marbleGame?.pause(); showScreen(mainMenu); });
document.getElementById('btn-marble-finish-menu').addEventListener('click', () => { marbleFinishModal.classList.add('hidden'); marbleGame?.pause(); showScreen(mainMenu); });

btnRaceStart.addEventListener('click', () => raceGame?.startRace());
btnRacePause.addEventListener('click', () => raceGame?.togglePause());
btnRaceReset.addEventListener('click', () => { raceFinishModal.classList.add('hidden'); raceCountdown.classList.add('hidden'); raceGame?.resetRace(); });
document.getElementById('btn-race-again').addEventListener('click', () => { raceFinishModal.classList.add('hidden'); raceGame?.resetRace(); raceGame?.startRace(); });
btnRaceSpeed.addEventListener('click', () => {
  raceSpeedMult = raceSpeedMult === 1 ? 1.8 : 1;
  btnRaceSpeed.textContent = `${raceSpeedMult === 1 ? '1x' : '2x'}`;
  raceGame?.setSpeedMultiplier(raceSpeedMult);
});
btnRaceToggleRank.addEventListener('click', () => {
  const hidden = raceLeaderboardEl.classList.toggle('hidden');
  btnRaceToggleRank.classList.toggle('active', !hidden);
});
btnRaceToggleChat.addEventListener('click', () => {
  const hidden = raceChatplayWrap.classList.toggle('hidden');
  btnRaceToggleChat.classList.toggle('active', !hidden);
});
btnRaceCamPage.addEventListener('click', () => { if (raceGame) { raceGame.nextCamPage(); updateRaceSubgridLabels(); } });
camPanes.forEach((pane) => {
  pane.addEventListener('click', () => {
    userPickedRaceCam = true;
    const idx = pane.dataset.carIdx;
    setRaceCameraMode(idx !== '' && idx !== undefined ? `car-${idx}` : 'overview');
  });
});
raceRankList.addEventListener('click', (e) => {
  const row = e.target.closest('.rank-row');
  if (row && row.dataset.car !== undefined) {
    userPickedRaceCam = true;
    setRaceCameraMode(`car-${row.dataset.car}`);
  }
});

btnMarbleStart.addEventListener('click', () => marbleGame?.startRace());
btnMarblePause.addEventListener('click', () => marbleGame?.togglePause());
btnMarbleNewMap.addEventListener('click', () => { marbleFinishModal.classList.add('hidden'); marbleGame?.generateMap(); });
document.getElementById('btn-marble-again').addEventListener('click', () => { marbleFinishModal.classList.add('hidden'); marbleGame?.generateMap(); marbleGame?.startRace(); });

document.getElementById('dialogue-close').addEventListener('click', () => parkGame?.closeDialogue());
dialogueForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const txt = dialogueCustomInput.value.trim();
  if (!txt || !parkGame) return;
  dialogueCustomInput.value = '';
  const reply = parkGame.handleCustomDialogue(txt);
  if (reply) dialogueText.textContent = reply;
});

parkChatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const u = parkChatUser.value.trim() || 'Oyuncu';
  const m = parkChatMsg.value.trim();
  if (!m) return;
  parkChatMsg.value = '';
  handleParkChatInput(u, m);
});

raceChatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const u = raceChatUser.value.trim() || 'Yarışçı';
  const m = raceChatMsg.value.trim();
  if (!m) return;
  raceChatMsg.value = '';
  handleRaceChatInput(u, m);
});

function toggleFullscreen() {
  if (window.desktopAPI?.toggleFullscreen) window.desktopAPI.toggleFullscreen();
  else if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
  else document.exitFullscreen?.();
}

document.getElementById('btn-menu-fullscreen').addEventListener('click', toggleFullscreen);
document.getElementById('btn-game-fullscreen').addEventListener('click', toggleFullscreen);
document.getElementById('btn-race-fullscreen').addEventListener('click', toggleFullscreen);
document.getElementById('btn-marble-fullscreen').addEventListener('click', toggleFullscreen);
document.getElementById('btn-menu-quit').addEventListener('click', () => {
  if (window.desktopAPI?.quitApp) window.desktopAPI.quitApp();
  else window.close();
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'F11') { e.preventDefault(); toggleFullscreen(); }
  if (e.key === 'Escape') {
    if (!settingsModal.classList.contains('hidden')) settingsModal.classList.add('hidden');
    else if (setupScreen.classList.contains('active')) showScreen(mainMenu);
    else if (gameScreen.classList.contains('active')) {
      if (!dialoguePanel.classList.contains('hidden')) parkGame?.closeDialogue();
      else { parkGame?.pause(); showScreen(mainMenu); }
    } else if (raceScreen.classList.contains('active')) {
      raceGame?.pause(); showScreen(mainMenu);
    } else if (marbleScreen.classList.contains('active')) {
      marbleGame?.pause(); showScreen(mainMenu);
    }
  }
  if (raceScreen.classList.contains('active')) {
    if (e.code === 'KeyG') { userPickedRaceCam = true; setRaceCameraMode('grid'); }
    if (e.code === 'Digit0') { userPickedRaceCam = true; setRaceCameraMode('overview'); }
    if (e.code === 'KeyR') { userPickedRaceCam = true; setRaceCameraMode('leader-reverse'); }
    if (e.code.startsWith('Digit')) {
      const n = Number(e.code.replace('Digit', ''));
      if (n >= 1 && n <= currentRaceParticipants.length) { userPickedRaceCam = true; setRaceCameraMode(`car-${n - 1}`); }
    }
  }
});
