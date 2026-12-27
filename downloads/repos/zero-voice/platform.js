import { exec, execFile, execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const execAsync = promisify(exec);
const execFileAsync = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PLATFORM = process.platform; // "linux" | "win32" | "darwin"
export const HOME_DIR = os.homedir();

// --- Dynamic Live Linux GUI Environment (fixes systemd boot missing DISPLAY/WAYLAND_DISPLAY/XAUTHORITY!) ---
let cachedGuiEnv = null;
let cachedGuiEnvTs = 0;

export function getGuiEnv(forceRefresh = false) {
  if (PLATFORM !== "linux") return { ...process.env };
  const now = Date.now();
  if (!forceRefresh && cachedGuiEnv && now - cachedGuiEnvTs < 30_000) {
    return { ...process.env, ...cachedGuiEnv };
  }
  const extra = {};
  try {
    const out = execFileSync("systemctl", ["--user", "show-environment"], {
      encoding: "utf8",
      timeout: 2000,
    });
    const wanted = new Set([
      "DISPLAY",
      "WAYLAND_DISPLAY",
      "XAUTHORITY",
      "DBUS_SESSION_BUS_ADDRESS",
      "XDG_CURRENT_DESKTOP",
      "XDG_SESSION_TYPE",
      "XDG_SESSION_DESKTOP",
      "XDG_RUNTIME_DIR",
    ]);
    for (const line of out.split("\n")) {
      const idx = line.indexOf("=");
      if (idx <= 0) continue;
      const k = line.slice(0, idx);
      const v = line.slice(idx + 1);
      if (wanted.has(k) && v) extra[k] = v;
    }
  } catch {
    // fallback if systemd user bus unavailable
  }

  // Fallback heuristics for XDG_RUNTIME_DIR / XAUTHORITY / DISPLAY
  const uid = typeof process.getuid === "function" ? process.getuid() : 1000;
  const runtimeDir = extra.XDG_RUNTIME_DIR || process.env.XDG_RUNTIME_DIR || `/run/user/${uid}`;
  if (!extra.XDG_RUNTIME_DIR && fs.existsSync(runtimeDir)) extra.XDG_RUNTIME_DIR = runtimeDir;
  if (!extra.DISPLAY && !process.env.DISPLAY) extra.DISPLAY = ":0";
  if (!extra.WAYLAND_DISPLAY && !process.env.WAYLAND_DISPLAY && fs.existsSync(path.join(runtimeDir, "wayland-0"))) {
    extra.WAYLAND_DISPLAY = "wayland-0";
  }
  if (!extra.XAUTHORITY && !process.env.XAUTHORITY) {
    try {
      const auth = fs.readdirSync(runtimeDir).find((f) => f.startsWith(".mutter-Xwaylandauth."));
      if (auth) extra.XAUTHORITY = path.join(runtimeDir, auth);
    } catch {
      // ignore
    }
  }

  cachedGuiEnv = extra;
  cachedGuiEnvTs = now;
  return { ...process.env, ...extra };
}

export function getDefaultProjectsDir() {
  if (process.env.PROJECTS_DIR && process.env.PROJECTS_DIR.trim()) {
    return expandHome(process.env.PROJECTS_DIR.trim());
  }
  const candidates = [
    path.join(HOME_DIR, "Desktop", "Projelerim"),
    path.join(HOME_DIR, "Masaüstü", "Projelerim"),
    path.join(HOME_DIR, "Desktop", "Projects"),
    path.join(HOME_DIR, "Projects"),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return path.join(HOME_DIR, "Desktop");
}

export function getDesktopDir() {
  for (const name of ["Desktop", "Masaüstü"]) {
    const p = path.join(HOME_DIR, name);
    if (fs.existsSync(p)) return p;
  }
  return HOME_DIR;
}

export function getUserDisplayName() {
  if (process.env.USER_NAME && process.env.USER_NAME.trim()) {
    return process.env.USER_NAME.trim();
  }
  try {
    return os.userInfo().username || "";
  } catch {
    return "";
  }
}

export function expandHome(p) {
  if (!p) return HOME_DIR;
  const s = String(p).trim();
  if (s === "~") return HOME_DIR;
  if (s.startsWith("~/") || s.startsWith("~\\")) return path.join(HOME_DIR, s.slice(2));
  return path.resolve(HOME_DIR, s);
}

export function commandExists(bin) {
  if (!bin) return false;
  if (bin.includes("/") || bin.includes("\\")) return fs.existsSync(bin);
  const sep = PLATFORM === "win32" ? ";" : ":";
  const dirs = (process.env.PATH || "/usr/bin:/bin:/snap/bin").split(sep);
  const exts = PLATFORM === "win32" ? ["", ".exe", ".cmd", ".bat"] : [""];
  return dirs.some((d) => exts.some((ext) => fs.existsSync(path.join(d, bin + ext))));
}

export function spawnDetached(bin, args = [], cwd = HOME_DIR) {
  const child = spawn(bin, args, {
    cwd,
    env: getGuiEnv(),
    detached: true,
    stdio: "ignore",
    shell: PLATFORM === "win32",
  });
  child.unref();
  return child.pid;
}

export function openUrlCrossPlatform(targetUrl) {
  if (PLATFORM === "win32") {
    spawnDetached("cmd", ["/c", "start", "", targetUrl]);
    return { ok: true, browser: "default-windows", openedUrl: targetUrl };
  }
  if (PLATFORM === "darwin") {
    spawnDetached("open", [targetUrl]);
    return { ok: true, browser: "default-macos", openedUrl: targetUrl };
  }
  const browser = commandExists("google-chrome")
    ? "google-chrome"
    : commandExists("chromium")
      ? "chromium"
      : commandExists("firefox")
        ? "firefox"
        : "xdg-open";
  spawnDetached(browser, [targetUrl]);
  return { ok: true, browser, openedUrl: targetUrl };
}

export function openAppCrossPlatform(rawName, targetPath = "") {
  const name = String(rawName || "").trim().toLowerCase();

  if (PLATFORM === "win32") {
    const winMap = {
      chrome: "chrome",
      "google chrome": "chrome",
      tarayıcı: "chrome",
      tarayici: "chrome",
      firefox: "firefox",
      vscode: "code",
      "vs code": "code",
      code: "code",
      dosyalar: "explorer",
      klasör: "explorer",
      klasor: "explorer",
      terminal: "wt",
      uçbirim: "wt",
      "hesap makinesi": "calc",
      calculator: "calc",
      ayarlar: "ms-settings:",
      steam: "steam",
    };
    const bin = winMap[name] || rawName;
    const args = targetPath ? ["/c", "start", "", bin, targetPath] : ["/c", "start", "", bin];
    spawnDetached("cmd", args);
    return { ok: true, launched: bin, args: targetPath ? [targetPath] : [] };
  }

  if (PLATFORM === "darwin") {
    const macMap = {
      chrome: "Google Chrome",
      firefox: "Firefox",
      vscode: "Visual Studio Code",
      code: "Visual Studio Code",
      terminal: "Terminal",
      dosyalar: "Finder",
      calculator: "Calculator",
      "hesap makinesi": "Calculator",
    };
    const app = macMap[name] || rawName;
    const args = targetPath ? ["-a", app, targetPath] : ["-a", app];
    spawnDetached("open", args);
    return { ok: true, launched: app, args };
  }

  // Linux
  const linuxMap = {
    chrome: ["google-chrome", "chromium"],
    "google chrome": ["google-chrome", "chromium"],
    tarayici: ["google-chrome", "chromium", "firefox"],
    "tarayıcı": ["google-chrome", "chromium", "firefox"],
    firefox: ["firefox"],
    vscode: ["code"],
    "vs code": ["code"],
    code: ["code"],
    dosyalar: ["nautilus", "dolphin", "thunar", "xdg-open"],
    "dosya yöneticisi": ["nautilus", "dolphin", "thunar", "xdg-open"],
    klasor: ["nautilus", "dolphin", "thunar", "xdg-open"],
    "klasör": ["nautilus", "dolphin", "thunar", "xdg-open"],
    nautilus: ["nautilus"],
    files: ["nautilus", "xdg-open"],
    terminal: ["ptyxis", "gnome-terminal", "kgx", "konsole", "xfce4-terminal", "x-terminal-emulator"],
    "uçbirim": ["ptyxis", "gnome-terminal", "kgx", "konsole", "xfce4-terminal", "x-terminal-emulator"],
    "android-studio": ["android-studio", path.join(HOME_DIR, "Desktop/Myfile/android-studio-quail2-linux/android-studio/bin/studio.sh")],
    "android studio": ["android-studio", path.join(HOME_DIR, "Desktop/Myfile/android-studio-quail2-linux/android-studio/bin/studio.sh")],
    wireshark: ["wireshark"],
    steam: ["steam"],
    "hesap-makinesi": ["gnome-calculator", "kcalc"],
    "hesap makinesi": ["gnome-calculator", "kcalc"],
    calculator: ["gnome-calculator", "kcalc"],
    ayarlar: ["gnome-control-center", "systemsettings"],
    settings: ["gnome-control-center", "systemsettings"],
  };

  const candidates = linuxMap[name] || [rawName];
  const bin = candidates.find((c) => commandExists(c));
  if (!bin) return { error: `'${rawName}' uygulaması bu bilgisayarda bulunamadı.` };
  const launchArgs = targetPath ? [targetPath] : bin === "nautilus" ? [getDefaultProjectsDir()] : [];
  const pid = spawnDetached(bin, launchArgs);
  return { ok: true, launched: bin, args: launchArgs, pid };
}

export async function sendNotificationCrossPlatform(title, message) {
  const t = String(title || "Zero");
  const m = String(message || "Bildirim");
  if (PLATFORM === "linux" && commandExists("notify-send")) {
    await execFileAsync("notify-send", [t, m], { env: getGuiEnv() });
    return { ok: true };
  }
  if (PLATFORM === "darwin") {
    await execFileAsync("osascript", ["-e", `display notification "${m.replace(/"/g, '\\"')}" with title "${t.replace(/"/g, '\\"')}"`]);
    return { ok: true };
  }
  if (PLATFORM === "win32") {
    const ps = `[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null; $msg = '${m.replace(/'/g, "''")}'; Write-Output $msg`;
    await execFileAsync("powershell", ["-NoProfile", "-Command", ps]).catch(() => {});
    return { ok: true };
  }
  return { ok: false, error: "Bildirim aracı bulunamadı." };
}

export async function lockScreenCrossPlatform() {
  if (PLATFORM === "linux") {
    if (commandExists("loginctl")) await execFileAsync("loginctl", ["lock-session"], { env: getGuiEnv() });
    else if (commandExists("xdg-screensaver")) await execFileAsync("xdg-screensaver", ["lock"], { env: getGuiEnv() });
    return { ok: true, action: "lock_screen" };
  }
  if (PLATFORM === "win32") {
    await execFileAsync("rundll32.exe", ["user32.dll,LockWorkStation"]);
    return { ok: true, action: "lock_screen" };
  }
  if (PLATFORM === "darwin") {
    await execFileAsync("pmset", ["displaysleepnow"]);
    return { ok: true, action: "lock_screen" };
  }
  return { error: "Ekran kilitleme bu işletim sisteminde desteklenmiyor." };
}

export async function controlAudioCrossPlatform(action, level = 50) {
  if (PLATFORM === "linux") {
    const env = getGuiEnv();
    if (commandExists("wpctl")) {
      const sink = "@DEFAULT_AUDIO_SINK@";
      const src = "@DEFAULT_AUDIO_SOURCE@";
      if (action === "volume_up") await execFileAsync("wpctl", ["set-volume", "-l", "1.0", sink, "10%+"], { env });
      else if (action === "volume_down") await execFileAsync("wpctl", ["set-volume", sink, "10%-"], { env });
      else if (action === "set_volume") {
        const pct = Math.max(0, Math.min(100, Math.round(Number(level ?? 50))));
        await execFileAsync("wpctl", ["set-volume", "-l", "1.0", sink, `${pct}%`], { env });
      } else if (action === "mute_speaker") await execFileAsync("wpctl", ["set-mute", sink, "1"], { env });
      else if (action === "unmute_speaker") await execFileAsync("wpctl", ["set-mute", sink, "0"], { env });
      else if (action === "mute_system_mic") await execFileAsync("wpctl", ["set-mute", src, "1"], { env });
      else if (action === "unmute_system_mic") await execFileAsync("wpctl", ["set-mute", src, "0"], { env });

      const [{ stdout: sinkOut }, { stdout: srcOut }] = await Promise.all([
        execFileAsync("wpctl", ["get-volume", sink], { env }),
        execFileAsync("wpctl", ["get-volume", src], { env }),
      ]);
      return { ok: true, action, speaker: sinkOut.trim(), microphone: srcOut.trim() };
    }
    if (commandExists("pactl")) {
      if (action === "volume_up") await execFileAsync("pactl", ["set-sink-volume", "@DEFAULT_SINK@", "+10%"], { env });
      else if (action === "volume_down") await execFileAsync("pactl", ["set-sink-volume", "@DEFAULT_SINK@", "-10%"], { env });
      else if (action === "set_volume") await execFileAsync("pactl", ["set-sink-volume", "@DEFAULT_SINK@", `${Math.max(0, Math.min(100, Number(level)))}%`], { env });
      else if (action === "mute_speaker") await execFileAsync("pactl", ["set-sink-mute", "@DEFAULT_SINK@", "1"], { env });
      else if (action === "unmute_speaker") await execFileAsync("pactl", ["set-sink-mute", "@DEFAULT_SINK@", "0"], { env });
      return { ok: true, action };
    }
    return { error: "Linux ses kontrol aracı (wpctl / pactl) bulunamadı." };
  }

  if (PLATFORM === "darwin") {
    if (action === "set_volume") await execFileAsync("osascript", ["-e", `set volume output volume ${Math.max(0, Math.min(100, Number(level)))}`]);
    else if (action === "mute_speaker") await execFileAsync("osascript", ["-e", "set volume with output muted"]);
    else if (action === "unmute_speaker") await execFileAsync("osascript", ["-e", "set volume without output muted"]);
    else if (action === "volume_up") await execFileAsync("osascript", ["-e", "set volume output volume ((output volume of (get volume settings)) + 10)"]);
    else if (action === "volume_down") await execFileAsync("osascript", ["-e", "set volume output volume ((output volume of (get volume settings)) - 10)"]);
    return { ok: true, action };
  }

  if (PLATFORM === "win32") {
    const keyMap = {
      volume_up: "(New-Object -ComObject WScript.Shell).SendKeys([char]175)",
      volume_down: "(New-Object -ComObject WScript.Shell).SendKeys([char]174)",
      mute_speaker: "(New-Object -ComObject WScript.Shell).SendKeys([char]173)",
      unmute_speaker: "(New-Object -ComObject WScript.Shell).SendKeys([char]173)",
    };
    const ps = keyMap[action];
    if (ps) await execFileAsync("powershell", ["-NoProfile", "-Command", ps]);
    return { ok: true, action };
  }
  return { error: "Ses kontrolü desteklenmiyor." };
}

export async function mediaControlCrossPlatform(action) {
  if (PLATFORM === "linux" && commandExists("gdbus")) {
    const env = getGuiEnv();
    const methodMap = { play: "Play", pause: "Pause", play_pause: "PlayPause", next: "Next", previous: "Previous", stop: "Stop" };
    const method = methodMap[action];
    if (!method) return { error: `Geçersiz medya işlemi: ${action}` };
    const { stdout } = await execAsync(
      "gdbus call --session --dest org.freedesktop.DBus --object-path /org/freedesktop/DBus --method org.freedesktop.DBus.ListNames",
      { env },
    );
    const matches = [...stdout.matchAll(/'(org\.mpris\.MediaPlayer2\.[^']+)'/g)].map((m) => m[1]);
    if (!matches.length) return { ok: false, error: "Aktif bir medya oynatıcı (Chrome/Spotify vb.) bulunamadı." };
    const results = [];
    for (const dest of matches) {
      try {
        await execFileAsync(
          "gdbus",
          [
            "call", "--session", "--dest", dest,
            "--object-path", "/org/mpris/MediaPlayer2",
            "--method", `org.mpris.MediaPlayer2.Player.${method}`,
          ],
          { env },
        );
        results.push({ dest, ok: true });
      } catch (err) {
        results.push({ dest, ok: false, error: err.message });
      }
    }
    return { ok: results.some((r) => r.ok), action, players: results };
  }

  const keyMap = { play: "playpause", pause: "playpause", play_pause: "playpause", next: "nextsong", previous: "prevsong" };
  return await desktopInputCrossPlatform({ action: "press_key", key: keyMap[action] || "space" });
}

// --- Persistent JSON-Lines Python Helper Factory (used for uinput daemon & Wayland ScreenCast daemon!) ---
function createPersistentPythonDaemon(scriptName, args = []) {
  let proc = null;
  let rl = null;
  let readyPromise = null;
  const waiters = [];

  function reset(reason) {
    while (waiters.length) {
      const w = waiters.shift();
      w.reject(new Error(reason || `${scriptName} kapandı`));
    }
    rl?.close();
    rl = null;
    proc = null;
    readyPromise = null;
  }

  function ensureStarted() {
    if (proc && !proc.killed && readyPromise) return readyPromise;
    readyPromise = new Promise((resolve, reject) => {
      const pyBin = PLATFORM === "win32" ? "python" : "python3";
      const scriptPath = path.join(__dirname, scriptName);
      const child = spawn(pyBin, [scriptPath, ...args], {
        env: getGuiEnv(),
        stdio: ["pipe", "pipe", "pipe"],
      });
      proc = child;
      rl = readline.createInterface({ input: child.stdout });

      let initialized = false;
      const initTimer = setTimeout(() => {
        if (!initialized) {
          try { child.kill(); } catch {}
          reset(`${scriptName} başlangıç zaman aşımı`);
          reject(new Error(`${scriptName} başlatılamadı`));
        }
      }, 6000);

      rl.on("line", (line) => {
        const trimmed = line.trim();
        if (!trimmed) return;
        let obj;
        try {
          obj = JSON.parse(trimmed);
        } catch {
          return;
        }
        if (!initialized && obj.ready) {
          initialized = true;
          clearTimeout(initTimer);
          resolve(obj);
          return;
        }
        const waiter = waiters.shift();
        if (waiter) waiter.resolve(obj);
      });

      child.on("exit", (code) => {
        clearTimeout(initTimer);
        if (!initialized) {
          reset(`${scriptName} çıkış kodu ${code}`);
          reject(new Error(`${scriptName} başlatılamadı (kod ${code})`));
        } else {
          reset(`${scriptName} kapandı (kod ${code})`);
        }
      });

      child.on("error", (err) => {
        clearTimeout(initTimer);
        reset(err.message);
        if (!initialized) reject(err);
      });
    });
    return readyPromise;
  }

  let queue = Promise.resolve();
  function send(payload, timeoutMs = 15_000) {
    const run = async () => {
      await ensureStarted();
      return await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          const idx = waiters.findIndex((w) => w.resolve === wrappedResolve);
          if (idx >= 0) waiters.splice(idx, 1);
          reject(new Error(`${scriptName} yanıt zaman aşımı`));
        }, timeoutMs);
        const wrappedResolve = (val) => {
          clearTimeout(timer);
          resolve(val);
        };
        const wrappedReject = (err) => {
          clearTimeout(timer);
          reject(err);
        };
        waiters.push({ resolve: wrappedResolve, reject: wrappedReject });
        try {
          proc.stdin.write(JSON.stringify(payload) + "\n");
        } catch (err) {
          wrappedReject(err);
        }
      });
    };
    const next = queue.then(run, run);
    queue = next.catch(() => {});
    return next;
  }

  return { send, stop: () => { try { proc?.kill(); } catch {} reset("durduruldu"); } };
}

const uinputDaemon =
  PLATFORM === "linux" && fs.existsSync("/dev/uinput")
    ? createPersistentPythonDaemon("linux_uinput.py", ["--daemon"])
    : null;

const waylandScreenDaemon =
  PLATFORM === "linux"
    ? createPersistentPythonDaemon("wayland_screen.py", [])
    : null;

export async function desktopInputCrossPlatform(payloadObj) {
  if (uinputDaemon && payloadObj?.action !== "get_screen_info") {
    try {
      return await uinputDaemon.send(payloadObj, 12_000);
    } catch {
      // fall through to one-shot invocation
    }
  }
  const pyBin = PLATFORM === "win32" ? "python" : "python3";
  const scriptPath = path.join(__dirname, "linux_uinput.py");
  try {
    const { stdout } = await execFileAsync(pyBin, [scriptPath, JSON.stringify(payloadObj)], {
      env: getGuiEnv(),
      timeout: 12_000,
    });
    return JSON.parse(stdout.trim());
  } catch (err) {
    return { error: `Masaüstü giriş hatası: ${err.stderr || err.message}` };
  }
}

// --- Persistent Zero-Popup Wayland Screen Capture API ---
export async function connectWaylandScreen(allowPrompt = false) {
  if (!waylandScreenDaemon) return { ok: false, unsupported: true };
  try {
    return await waylandScreenDaemon.send({ cmd: "connect", allowPrompt }, allowPrompt ? 65_000 : 12_000);
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function getWaylandScreenStatus() {
  if (!waylandScreenDaemon) return { ok: false, connected: false, hasToken: false, unsupported: true };
  try {
    return await waylandScreenDaemon.send({ cmd: "status" }, 5000);
  } catch (err) {
    return { ok: false, connected: false, error: err.message };
  }
}

export async function captureWaylandFrame(mode = "live") {
  if (!waylandScreenDaemon) return { ok: false, unsupported: true };
  try {
    return await waylandScreenDaemon.send({ cmd: "frame", mode }, 8000);
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function disconnectWaylandScreen() {
  if (!waylandScreenDaemon) return { ok: true };
  try {
    return await waylandScreenDaemon.send({ cmd: "disconnect" }, 5000);
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

// --- Hybrid OCR + Coordinate Grid Screen Locator (server/screen_vision.py) ---
export async function analyzeScreenForTarget(imageB64, target, skipOcr = false) {
  const pyBin = PLATFORM === "win32" ? "python" : "python3";
  const scriptPath = path.join(__dirname, "screen_vision.py");
  return await new Promise((resolve, reject) => {
    const child = spawn(pyBin, [scriptPath], { env: getGuiEnv(), stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    let err = "";
    const timer = setTimeout(() => {
      try { child.kill(); } catch {}
      reject(new Error("Ekran hedef analizi zaman aşımına uğradı."));
    }, 12_000);
    child.stdout.on("data", (d) => { out += d.toString(); });
    child.stderr.on("data", (d) => { err += d.toString(); });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) return reject(new Error(err || `screen_vision çıkış kodu ${code}`));
      try {
        resolve(JSON.parse(out.trim()));
      } catch (e) {
        reject(new Error(`screen_vision JSON hatası: ${e.message}`));
      }
    });
    child.stdin.end(JSON.stringify({ imageB64, target, skipOcr }));
  });
}

export async function openPortsCrossPlatform() {
  if (PLATFORM === "win32") {
    const { stdout } = await execAsync("netstat -ano | findstr LISTENING", { timeout: 6000 });
    const lines = stdout.trim().split("\n");
    return { ok: true, count: lines.length, output: lines.slice(0, 30).join("\n") };
  }
  const cmd = PLATFORM === "darwin" ? "lsof -iTCP -sTCP:LISTEN -nP" : "ss -tulnp 2>/dev/null || ss -tuln";
  const { stdout } = await execAsync(cmd, { timeout: 5000 });
  const lines = stdout.trim().split("\n");
  return { ok: true, count: Math.max(0, lines.length - 1), output: lines.slice(0, 30).join("\n") };
}

function findDesktopFileByName(query) {
  const dirs = [
    path.join(HOME_DIR, ".local", "share", "applications"),
    "/usr/share/applications",
    "/var/lib/snapd/desktop/applications",
  ];
  const q = query.replace(/[^a-z0-9]/g, "");
  if (q.length < 3) return null;
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    try {
      for (const file of fs.readdirSync(dir)) {
        if (!file.endsWith(".desktop")) continue;
        const norm = file.toLowerCase().replace(/[^a-z0-9]/g, "");
        if (norm.includes(q)) return file;
      }
    } catch {
      // ignore
    }
  }
  return null;
}

function getGnomeDockSlotKey(targetQuery, desktopIdHint = "") {
  try {
    const out = execFileSync("gsettings", ["get", "org.gnome.shell", "favorite-apps"], {
      env: getGuiEnv(),
      encoding: "utf8",
      timeout: 1500,
    });
    const apps = [...out.matchAll(/'([^']+)'/g)].map((m) => m[1]);
    const q = String(targetQuery || "").toLowerCase();
    const hint = String(desktopIdHint || "").toLowerCase();
    const idx = apps.findIndex((id) => {
      const low = id.toLowerCase();
      if (hint && (low === hint || low.includes(hint.replace(/\.desktop$/, "")))) return true;
      return q.length >= 3 && low.includes(q);
    });
    if (idx >= 0 && idx < 10) {
      return { slotKey: idx === 9 ? "0" : String(idx + 1), desktopId: apps[idx] };
    }
  } catch {
    // ignore if non-GNOME
  }
  return null;
}

export async function switchWindowCrossPlatform(target) {
  const raw = String(target || "next").trim().toLowerCase();

  if (raw === "workspace_right" || raw === "sağ masaüstü") {
    return await desktopInputCrossPlatform({ action: "hotkey", keys: ["ctrl", "alt", "right"] });
  }
  if (raw === "workspace_left" || raw === "sol masaüstü") {
    return await desktopInputCrossPlatform({ action: "hotkey", keys: ["ctrl", "alt", "left"] });
  }
  if (["next", "other", "diğer", "sonraki", "alt_tab", "gec", "geç"].includes(raw)) {
    return await desktopInputCrossPlatform({ action: "hotkey", keys: ["alt", "tab"] });
  }
  if (["previous", "önceki", "prev"].includes(raw)) {
    return await desktopInputCrossPlatform({ action: "hotkey", keys: ["alt", "shift", "tab"] });
  }

  if (PLATFORM === "linux") {
    const env = getGuiEnv();
    // 1. Check XWayland open windows via wmctrl first (Steam/Proton games, X11 apps)
    if (commandExists("wmctrl")) {
      try {
        const { stdout } = await execFileAsync("wmctrl", ["-l"], { env, timeout: 2500 });
        const lines = stdout.trim().split("\n").filter(Boolean);
        const hit = lines.find((ln) => ln.toLowerCase().includes(raw));
        if (hit) {
          const winId = hit.split(/\s+/)[0];
          await execFileAsync("wmctrl", ["-i", "-a", winId], { env, timeout: 2500 });
          return { ok: true, method: "wmctrl", raised: raw, windowTitle: hit };
        }
      } catch {
        // continue
      }
    }

    // 2. Known GNOME Wayland desktop IDs
    const desktopIds = {
      antigravity: "antigravity-app.desktop",
      "anti-gravity": "antigravity-app.desktop",
      chrome: "google-chrome.desktop",
      "google chrome": "google-chrome.desktop",
      tarayıcı: "google-chrome.desktop",
      tarayici: "google-chrome.desktop",
      youtube: "google-chrome.desktop",
      dizipal: "google-chrome.desktop",
      dosyalar: "org.gnome.Nautilus.desktop",
      nautilus: "org.gnome.Nautilus.desktop",
      terminal: "org.gnome.Ptyxis.desktop",
      uçbirim: "org.gnome.Ptyxis.desktop",
      bottles: "com.usebottles.bottles.desktop",
      "far cry": "com.usebottles.bottles.desktop",
      farcry: "com.usebottles.bottles.desktop",
      ayarlar: "org.gnome.Settings.desktop",
      settings: "org.gnome.Settings.desktop",
      rustdesk: "rustdesk.desktop",
      steam: "steam.desktop",
      vscode: "code.desktop",
      "vs code": "code.desktop",
      code: "code.desktop",
      firefox: "firefox_firefox.desktop",
      zero: "ZeroTrace-Voice.desktop",
    };
    const matchKey = Object.keys(desktopIds).find((k) => raw === k || raw.includes(k));
    const desktopId = matchKey ? desktopIds[matchKey] : findDesktopFileByName(raw);

    // 3. Ubuntu GNOME Dock native Super+1..0 shortcut! (Bypasses GNOME Wayland focus-stealing block 100%!)
    const dockSlot = getGnomeDockSlotKey(matchKey || raw, desktopId || "");
    if (dockSlot) {
      const res = await desktopInputCrossPlatform({ action: "hotkey", keys: ["super", dockSlot.slotKey] });
      return {
        ok: Boolean(res?.ok),
        method: `gnome-dock-super+${dockSlot.slotKey}`,
        raised: matchKey || raw,
        desktopId: dockSlot.desktopId,
      };
    }

    // 4. gtk-launch for non-pinned desktop apps
    if (desktopId && commandExists("gtk-launch")) {
      spawnDetached("gtk-launch", [desktopId]);
      return { ok: true, method: "gtk-launch", raised: matchKey || raw, desktopId };
    }

    // 5. Clean Alt+Tab fallback
    return await desktopInputCrossPlatform({ action: "hotkey", keys: ["alt", "tab"] });
  }

  if (PLATFORM === "win32") {
    const ps = `$ws = New-Object -ComObject WScript.Shell; $ws.AppActivate('${raw.replace(/'/g, "''")}')`;
    await execFileAsync("powershell", ["-NoProfile", "-Command", ps]).catch(() => {});
    return { ok: true, method: "powershell-AppActivate", raised: raw };
  }

  if (PLATFORM === "darwin") {
    await execFileAsync("osascript", ["-e", `tell application "${raw}" to activate`]).catch(() => {});
    return { ok: true, method: "osascript", raised: raw };
  }
  return { error: "Pencere geçişi desteklenmiyor." };
}

// --- Dedicated Browser Tab & Navigation Control (Always focuses Chrome FIRST!) ---
export async function browserControlCrossPlatform(action, opts = {}) {
  const act = String(action || "").toLowerCase();
  const browserTarget = opts.browser || "chrome";

  // 1. Focus browser FIRST so shortcuts NEVER land on Zero's own window!
  await switchWindowCrossPlatform(browserTarget);
  await new Promise((r) => setTimeout(r, 240));

  if (act === "new_tab") {
    const res = await desktopInputCrossPlatform({ action: "hotkey", keys: ["ctrl", "t"] });
    if (opts.url || opts.text) {
      await new Promise((r) => setTimeout(r, 140));
      await desktopInputCrossPlatform({ action: "type_text", text: String(opts.url || opts.text) });
      await new Promise((r) => setTimeout(r, 80));
      await desktopInputCrossPlatform({ action: "press_key", key: "enter" });
    }
    return { ok: !res.error, action: act, details: res };
  }
  if (act === "close_tab") {
    return await desktopInputCrossPlatform({ action: "hotkey", keys: ["ctrl", "w"] });
  }
  if (act === "reopen_tab") {
    return await desktopInputCrossPlatform({ action: "hotkey", keys: ["ctrl", "shift", "t"] });
  }
  if (act === "prev_tab") {
    return await desktopInputCrossPlatform({ action: "hotkey", keys: ["ctrl", "shift", "tab"] });
  }
  if (act === "next_tab") {
    return await desktopInputCrossPlatform({ action: "hotkey", keys: ["ctrl", "tab"] });
  }
  if (act === "goto_tab") {
    const idx = Math.max(1, Math.min(9, Math.round(Number(opts.tab_index || 1))));
    return await desktopInputCrossPlatform({ action: "hotkey", keys: ["ctrl", String(idx)] });
  }
  if (act === "back") {
    return await desktopInputCrossPlatform({ action: "hotkey", keys: ["alt", "left"] });
  }
  if (act === "forward") {
    return await desktopInputCrossPlatform({ action: "hotkey", keys: ["alt", "right"] });
  }
  if (act === "reload") {
    return await desktopInputCrossPlatform({ action: "hotkey", keys: ["ctrl", "r"] });
  }
  if (act === "address_bar") {
    await desktopInputCrossPlatform({ action: "hotkey", keys: ["ctrl", "l"] });
    if (opts.url || opts.text) {
      await new Promise((r) => setTimeout(r, 120));
      await desktopInputCrossPlatform({ action: "type_text", text: String(opts.url || opts.text) });
      await new Promise((r) => setTimeout(r, 80));
      await desktopInputCrossPlatform({ action: "press_key", key: "enter" });
    }
    return { ok: true, action: act };
  }
  if (act === "find_on_page") {
    await desktopInputCrossPlatform({ action: "hotkey", keys: ["ctrl", "f"] });
    if (opts.text) {
      await new Promise((r) => setTimeout(r, 120));
      await desktopInputCrossPlatform({ action: "type_text", text: String(opts.text) });
      await new Promise((r) => setTimeout(r, 80));
      await desktopInputCrossPlatform({ action: "press_key", key: "enter" });
    }
    return { ok: true, action: act };
  }
  if (act === "zoom_in") return await desktopInputCrossPlatform({ action: "hotkey", keys: ["ctrl", "equal"] });
  if (act === "zoom_out") return await desktopInputCrossPlatform({ action: "hotkey", keys: ["ctrl", "minus"] });
  if (act === "zoom_reset") return await desktopInputCrossPlatform({ action: "hotkey", keys: ["ctrl", "0"] });
  if (act === "fullscreen") return await desktopInputCrossPlatform({ action: "press_key", key: "f11" });

  return { error: `Desteklenmeyen tarayıcı komutu: ${act}` };
}
