const { app, BrowserWindow, ipcMain, protocol, net } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const GLB_DIR = path.resolve(__dirname, '..', '..');
const LOG_FILE = path.join(__dirname, '..', 'app.log');

// Unlock 60+ FPS (disable Chromium 60Hz VSync cap)
app.commandLine.appendSwitch('disable-frame-rate-limit');
app.commandLine.appendSwitch('disable-gpu-vsync');

function log(msg) {
  try {
    fs.appendFileSync(LOG_FILE, `[${new Date().toISOString()}] ${msg}\n`);
  } catch {}
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'glb',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true
    }
  }
]);

let mainWindow = null;
let liveChatInstance = null;

function parseYouTubeTarget(raw) {
  const s = (raw || '').trim();
  if (!s) return null;

  // Match /live/VIDEO_ID or watch?v=VIDEO_ID or youtu.be/VIDEO_ID
  const vMatch = s.match(/(?:v=|\/live\/|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  if (vMatch) return { liveId: vMatch[1] };

  // Raw 11-char liveId
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return { liveId: s };

  // Channel @handle
  const hMatch = s.match(/@([A-Za-z0-9._-]+)/);
  if (hMatch) return { handle: `@${hMatch[1]}` };

  // Channel ID UC...
  const cMatch = s.match(/(UC[A-Za-z0-9_-]{20,})/);
  if (cMatch) return { channelId: cMatch[1] };

  return { handle: s.startsWith('@') ? s : `@${s}` };
}

function stopYouTubeChat() {
  if (liveChatInstance) {
    try { liveChatInstance.stop('user_disconnect'); } catch {}
    liveChatInstance = null;
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 860,
    minWidth: 1024,
    minHeight: 640,
    title: '3D Oyun Stüdyosu — Geniş Park & Pist Yarışı',
    backgroundColor: '#0b1220',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.setMenuBarVisibility(false);

  mainWindow.webContents.on('render-process-gone', (_e, details) => {
    log(`RENDERER GONE: ${JSON.stringify(details)}`);
  });

  const distIndex = path.join(__dirname, '..', 'dist', 'index.html');
  if (fs.existsSync(distIndex) && !process.env.VITE_DEV_URL) {
    mainWindow.loadFile(distIndex);
  } else {
    mainWindow.loadURL(process.env.VITE_DEV_URL || 'http://localhost:5173');
  }

  mainWindow.on('closed', () => {
    stopYouTubeChat();
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  try { fs.writeFileSync(LOG_FILE, ''); } catch {}
  log('App ready');

  protocol.handle('glb', (request) => {
    try {
      const url = new URL(request.url);
      const fileName = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
      const fullPath = path.join(GLB_DIR, fileName);

      if (!fullPath.startsWith(GLB_DIR) || !fs.existsSync(fullPath)) {
        log(`GLB NOT FOUND: ${fullPath}`);
        return new Response('Not Found', { status: 404 });
      }
      return net.fetch(pathToFileURL(fullPath).toString());
    } catch (err) {
      log(`GLB ERROR: ${err.stack || err}`);
      return new Response('Error', { status: 500 });
    }
  });

  ipcMain.handle('toggle-fullscreen', () => {
    if (!mainWindow) return false;
    const next = !mainWindow.isFullScreen();
    mainWindow.setFullScreen(next);
    return next;
  });

  ipcMain.handle('quit-app', () => {
    stopYouTubeChat();
    app.quit();
  });

  ipcMain.handle('yt-connect', async (_e, rawInput) => {
    stopYouTubeChat();
    const target = parseYouTubeTarget(rawInput);
    if (!target) {
      return { ok: false, error: 'Geçerli bir YouTube canlı yayın linki, Video ID veya @kanal adı gir.' };
    }

    try {
      const { LiveChat } = require('youtube-chat');
      const chat = new LiveChat(target);
      liveChatInstance = chat;

      chat.on('start', (liveId) => {
        log(`YT Connected: ${liveId}`);
        mainWindow?.webContents.send('yt-status', {
          connected: true,
          liveId,
          status: `🟢 Bağlandı (Yayın ID: ${liveId})`
        });
      });

      chat.on('end', (reason) => {
        log(`YT Ended: ${reason}`);
        mainWindow?.webContents.send('yt-status', {
          connected: false,
          status: '⚪ Yayın bağlantısı sonlandı.'
        });
      });

      chat.on('chat', (chatItem) => {
        const user = chatItem?.author?.name || 'İzleyici';
        const avatarUrl = chatItem?.author?.thumbnail?.url || '';
        const text = (chatItem?.message || [])
          .map((item) => item.text || item.emojiText || '')
          .join('')
          .trim();
        if (text) {
          mainWindow?.webContents.send('yt-chat-message', { user, text, avatarUrl });
        }
      });

      chat.on('error', (err) => {
        log(`YT Error: ${err?.message || err}`);
        mainWindow?.webContents.send('yt-status', {
          connected: false,
          status: `🔴 Hata: ${err?.message || 'Canlı yayın bulunamadı (yayının aktif olduğundan emin ol).'}`
        });
      });

      const ok = await chat.start();
      if (!ok) {
        stopYouTubeChat();
        return { ok: false, error: 'Canlı yayın sohbeti başlatılamadı. Yayının şu an aktif/açık olduğundan emin ol.' };
      }
      return { ok: true };
    } catch (err) {
      stopYouTubeChat();
      log(`YT Connect catch: ${err?.stack || err}`);
      return { ok: false, error: err?.message || String(err) };
    }
  });

  ipcMain.handle('yt-disconnect', () => {
    stopYouTubeChat();
    mainWindow?.webContents.send('yt-status', { connected: false, status: '⚪ Bağlantı kesildi.' });
    return { ok: true };
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  stopYouTubeChat();
  if (process.platform !== 'darwin') app.quit();
});
