const { app, BrowserWindow, Tray, Menu, globalShortcut, ipcMain, screen, nativeImage, desktopCapturer, session, clipboard } = require("electron");
const { spawn } = require("node:child_process");
const path = require("node:path");

const APP_URL = "http://127.0.0.1:3876/";
const ROOT_DIR = path.resolve(__dirname, "..");
const IS_AUTOSTART = process.argv.includes("--autostart");

let mainWindow = null;
let orbWindow = null;
let tray = null;
let serverProc = null;
let isQuitting = false;
let orbDragOrigin = null;

// Ensure only one Zero instance runs at a time
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function buildZeroIcon() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
    <circle cx="32" cy="32" r="29" fill="#060e10" stroke="#10b981" stroke-width="4"/>
    <circle cx="32" cy="32" r="19" fill="#0a2a22" stroke="#34d399" stroke-width="2"/>
    <rect x="26.5" y="18" width="11" height="17" rx="5.5" fill="#6ee7b7"/>
    <path d="M21 31a11 11 0 0 0 22 0" fill="none" stroke="#6ee7b7" stroke-width="3" stroke-linecap="round"/>
    <line x1="32" y1="42" x2="32" y2="48" stroke="#6ee7b7" stroke-width="3" stroke-linecap="round"/>
    <line x1="25" y1="48" x2="39" y2="48" stroke="#6ee7b7" stroke-width="3" stroke-linecap="round"/>
  </svg>`;
  return nativeImage.createFromDataURL(`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`);
}

async function ensureBackendRunning() {
  try {
    const r = await fetch(`${APP_URL}api/health`, { signal: AbortSignal.timeout(1200) });
    if (r.ok) return true;
  } catch {
    // not running yet
  }
  serverProc = spawn(process.execPath, [path.join(ROOT_DIR, "server", "index.js")], {
    cwd: ROOT_DIR,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
    stdio: "ignore",
  });
  for (let i = 0; i < 24; i++) {
    await new Promise((r) => setTimeout(r, 250));
    try {
      const r = await fetch(`${APP_URL}api/health`, { signal: AbortSignal.timeout(800) });
      if (r.ok) return true;
    } catch {
      // retry
    }
  }
  return false;
}

function createMainWindow() {
  const icon = buildZeroIcon();
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 740,
    minWidth: 640,
    minHeight: 520,
    show: !IS_AUTOSTART,
    title: "Zero — Sesli Kontrol Merkezi",
    backgroundColor: "#060a0d",
    autoHideMenuBar: true,
    icon,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  mainWindow.loadURL(IS_AUTOSTART ? `${APP_URL}?autostart=1` : APP_URL);

  mainWindow.on("close", () => {
    isQuitting = true;
    if (orbWindow && !orbWindow.isDestroyed()) {
      orbWindow.destroy();
    }
    app.quit();
  });
}

function createOrbWindow() {
  if (orbWindow && !orbWindow.isDestroyed()) {
    orbWindow.show();
    return;
  }
  const display = screen.getPrimaryDisplay();
  const { width, height } = display.workAreaSize;
  orbWindow = new BrowserWindow({
    width: 94,
    height: 94,
    x: width - 118,
    y: height - 122,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    movable: true,
    hasShadow: false,
    focusable: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  orbWindow.setAlwaysOnTop(true, "screen-saver");
  orbWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  orbWindow.loadFile(path.join(__dirname, "orb.html"));
  orbWindow.on("closed", () => {
    orbWindow = null;
  });
}

function createTray() {
  const icon = buildZeroIcon().resize({ width: 22, height: 22 });
  tray = new Tray(icon);
  tray.setToolTip("Zero — Sesli Kontrol Merkezi (Alt+Space)");

  const menu = Menu.buildFromTemplate([
    {
      label: "Zero Penceresini Göster / Gizle",
      click: () => {
        if (!mainWindow) return;
        if (mainWindow.isVisible()) mainWindow.hide();
        else {
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    {
      label: "Yüzen Küreyi Aç / Kapat",
      click: () => {
        if (orbWindow && !orbWindow.isDestroyed()) {
          if (orbWindow.isVisible()) orbWindow.hide();
          else orbWindow.show();
        } else {
          createOrbWindow();
        }
      },
    },
    {
      label: "Mikrofonu Aç / Kapat (Alt+Space)",
      click: () => mainWindow?.webContents.send("zero:global-toggle-mic"),
    },
    { type: "separator" },
    {
      label: "Tamamen Çıkış",
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(menu);
  tray.on("click", () => {
    if (!mainWindow) return;
    if (mainWindow.isVisible()) mainWindow.hide();
    else {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function registerPermissions() {
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    const allowed = new Set([
      "media",
      "audioCapture",
      "microphone",
      "display-capture",
      "notifications",
      "clipboard-read",
      "clipboard-sanitized-write",
    ]);
    callback(allowed.has(permission));
  });

  session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
    try {
      const sources = await desktopCapturer.getSources({ types: ["screen"] });
      if (sources.length > 0) {
        callback({ video: sources[0] });
      } else {
        callback({});
      }
    } catch {
      callback({});
    }
  });
}

function registerIpc() {
  ipcMain.on("zero:orb-state", (_e, payload) => {
    if (orbWindow && !orbWindow.isDestroyed()) {
      orbWindow.webContents.send("zero:orb-render", payload);
    }
  });

  ipcMain.on("zero:toggle-orb", () => {
    if (orbWindow && !orbWindow.isDestroyed()) {
      if (orbWindow.isVisible()) orbWindow.hide();
      else orbWindow.show();
    } else {
      createOrbWindow();
    }
  });

  ipcMain.on("zero:show-orb", () => createOrbWindow());
  ipcMain.on("zero:hide-orb", () => {
    if (orbWindow && !orbWindow.isDestroyed()) orbWindow.hide();
  });

  ipcMain.on("zero:show-window", () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });

  ipcMain.on("zero:hide-window", () => {
    if (mainWindow) mainWindow.hide();
  });

  ipcMain.on("zero:blur-main", () => {
    if (mainWindow && mainWindow.isFocused()) {
      mainWindow.blur();
    }
  });

  ipcMain.on("zero:write-clipboard", (_e, text) => {
    try {
      clipboard.writeText(String(text || ""));
    } catch {
      // ignore
    }
  });

  ipcMain.on("zero:orb-clicked", () => {
    mainWindow?.webContents.send("zero:global-toggle-mic");
  });

  ipcMain.on("zero:orb-dblclick", () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });

  ipcMain.on("zero:orb-drag-start", (_e, pos) => {
    if (!orbWindow || orbWindow.isDestroyed()) return;
    const [wx, wy] = orbWindow.getPosition();
    orbDragOrigin = {
      winX: wx,
      winY: wy,
      mouseX: Number(pos?.screenX || 0),
      mouseY: Number(pos?.screenY || 0),
    };
  });

  ipcMain.on("zero:orb-drag-move", (_e, pos) => {
    if (!orbWindow || orbWindow.isDestroyed() || !orbDragOrigin) return;
    const nx = Math.round(orbDragOrigin.winX + (Number(pos?.screenX || 0) - orbDragOrigin.mouseX));
    const ny = Math.round(orbDragOrigin.winY + (Number(pos?.screenY || 0) - orbDragOrigin.mouseY));
    orbWindow.setBounds({ x: nx, y: ny, width: 94, height: 94 });
  });

  ipcMain.on("zero:orb-context-menu", () => {
    if (!orbWindow || orbWindow.isDestroyed()) return;
    const menu = Menu.buildFromTemplate([
      {
        label: "Mikrofonu Aç / Kapat",
        click: () => mainWindow?.webContents.send("zero:global-toggle-mic"),
      },
      {
        label: "Zero Penceresini Göster",
        click: () => {
          if (mainWindow) {
            mainWindow.show();
            mainWindow.focus();
          }
        },
      },
      {
        label: "Yüzen İkonu Kapat",
        click: () => orbWindow?.hide(),
      },
      { type: "separator" },
      {
        label: "Zero'dan Tamamen Çıkış",
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]);
    menu.popup();
  });

  ipcMain.on("zero:quit-app", () => {
    isQuitting = true;
    try {
      if (orbWindow && !orbWindow.isDestroyed()) orbWindow.destroy();
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.destroy();
    } catch {}
    app.exit(0);
  });
}

app.whenReady().then(async () => {
  await ensureBackendRunning();
  registerPermissions();
  registerIpc();
  createMainWindow();
  createOrbWindow();
  createTray();

  const ok = globalShortcut.register("Alt+Space", () => {
    mainWindow?.webContents.send("zero:global-toggle-mic");
  });
  if (!ok) {
    globalShortcut.register("CommandOrControl+Shift+Z", () => {
      mainWindow?.webContents.send("zero:global-toggle-mic");
    });
  }
});

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
  if (serverProc) {
    try { serverProc.kill(); } catch {}
  }
});
