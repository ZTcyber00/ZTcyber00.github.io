from __future__ import annotations

import ctypes
import json
import os
import platform
import shutil
import signal
import subprocess
import sys
import webbrowser
from pathlib import Path
from typing import Any

from app.config import BASE_DIR

IS_WINDOWS = platform.system() == "Windows"
DECK_FILE = BASE_DIR / "stream_deck.json"
PROJECT_ROOT = BASE_DIR.parent
_phone_desktop_proc: subprocess.Popen | None = None
_camera_desktop_proc: subprocess.Popen | None = None

ALLOWLISTED_APPS: dict[str, list[str]] = (
    {
        "terminal": ["wt.exe"],
        "powershell": ["powershell.exe"],
        "vscode": ["cmd.exe", "/c", "code"],
        "explorer": ["explorer.exe"],
        "taskmgr": ["taskmgr.exe"],
        "notepad": ["notepad.exe"],
        "calc": ["calc.exe"],
        "phone_desktop": [sys.executable, str(BASE_DIR / "phone_desktop.py")],
        "camera_desktop": [sys.executable, str(BASE_DIR / "camera_desktop.py")],
    }
    if IS_WINDOWS
    else {
        "terminal": [shutil.which("ptyxis") or shutil.which("gnome-terminal") or "x-terminal-emulator"],
        "powershell": [shutil.which("ptyxis") or "bash"],
        "vscode": [shutil.which("code") or "code"],
        "explorer": [shutil.which("nautilus") or "xdg-open", str(Path.home())],
        "taskmgr": [shutil.which("gnome-system-monitor") or "gnome-system-monitor"],
        "notepad": [shutil.which("gnome-text-editor") or shutil.which("gedit") or "xdg-open"],
        "calc": [shutil.which("gnome-calculator") or "gnome-calculator"],
        "phone_desktop": [sys.executable, str(BASE_DIR / "phone_desktop.py")],
        "camera_desktop": [sys.executable, str(BASE_DIR / "camera_desktop.py")],
    }
)

ALLOWLISTED_HOTKEYS: dict[str, list[int]] = {
    "win_d": [0x5B, 0x44],           # Win + D (Masaüstü)
    "alt_tab": [0x12, 0x09],         # Alt + Tab
    "ctrl_c": [0x11, 0x43],          # Ctrl + C
    "ctrl_v": [0x11, 0x56],          # Ctrl + V
    "ctrl_shift_esc": [0x11, 0x10, 0x1B],  # Ctrl + Shift + Esc
}

DEFAULT_DECK_ITEMS: list[dict[str, Any]] = [
    {"id": "vscode", "label": "VS Code", "kind": "app", "target": "vscode", "category": "Dev"},
    {"id": "terminal", "label": "Terminal", "kind": "app", "target": "terminal", "category": "Dev"},
    {"id": "explorer", "label": "Dosya Gezgini", "kind": "app", "target": "explorer", "category": "Sistem"},
    {"id": "taskmgr", "label": "Görev Yön.", "kind": "app", "target": "taskmgr", "category": "Sistem"},
    {"id": "win_d", "label": "Masaüstü", "kind": "hotkey", "target": "win_d", "category": "Kısayol"},
    {"id": "dev_git_status", "label": "Git Status", "kind": "dev_cmd", "target": "git_status", "category": "Dev"},
    {"id": "dev_adb", "label": "ADB Cihazlar", "kind": "dev_cmd", "target": "adb_devices", "category": "Dev"},
    {"id": "calc", "label": "Hesap Mak.", "kind": "app", "target": "calc", "category": "Araç"},
    {"id": "phone_desktop", "label": "Tel Kontrol (PC)", "kind": "app", "target": "phone_desktop", "category": "Telefon"},
    {"id": "camera_desktop", "label": "PC Kamera", "kind": "app", "target": "camera_desktop", "category": "Kamera"},
]


def load_deck_items() -> list[dict[str, Any]]:
    if DECK_FILE.exists():
        try:
            data = json.loads(DECK_FILE.read_text(encoding="utf-8"))
            if isinstance(data, list) and data:
                existing_ids = {item.get("id") for item in data}
                for default_item in DEFAULT_DECK_ITEMS:
                    if default_item["id"] not in existing_ids and default_item["id"] in {"phone_desktop", "camera_desktop"}:
                        data.append(default_item)
                        save_deck_items(data)
                return data
        except Exception:
            pass
    save_deck_items(DEFAULT_DECK_ITEMS)
    return list(DEFAULT_DECK_ITEMS)


def save_deck_items(items: list[dict[str, Any]]) -> None:
    DECK_FILE.write_text(json.dumps(items, ensure_ascii=False, indent=2), encoding="utf-8")


def add_deck_item(label: str, kind: str, target: str, category: str = "Özel") -> dict[str, Any]:
    if kind not in {"app", "hotkey", "url", "dev_cmd"}:
        raise ValueError("Geçersiz buton türü.")
    if kind == "app" and target not in ALLOWLISTED_APPS:
        raise ValueError(f"İzinli uygulama değil: {target}")
    if kind == "hotkey" and target not in ALLOWLISTED_HOTKEYS:
        raise ValueError(f"İzinli kısayol değil: {target}")
    if kind == "url" and not (target.startswith("https://") or target.startswith("http://")):
        raise ValueError("URL http:// veya https:// ile başlamalıdır.")

    items = load_deck_items()
    item_id = f"custom_{len(items) + 1}_{abs(hash(label + target)) % 10000}"
    new_item = {
        "id": item_id,
        "label": label.strip()[:24],
        "kind": kind,
        "target": target.strip(),
        "category": category.strip()[:16] or "Özel",
    }
    items.append(new_item)
    save_deck_items(items)
    return new_item


def trigger_deck_item(item_id: str) -> str:
    items = load_deck_items()
    match = next((item for item in items if item.get("id") == item_id), None)
    if match is None:
        raise KeyError(f"Stream Deck öğesi bulunamadı: {item_id}")

    kind = match["kind"]
    target = match["target"]

    if kind == "app":
        global _phone_desktop_proc
        cmd = ALLOWLISTED_APPS.get(target)
        if not cmd:
            raise ValueError(f"İzinli uygulama değil: {target}")
        try:
            if target == "phone_desktop":
                launch_phone_desktop()
            elif target == "camera_desktop":
                launch_camera_desktop()
            else:
                subprocess.Popen(cmd)
        except FileNotFoundError:
            if target == "terminal":
                subprocess.Popen(["powershell.exe"])
            else:
                raise
        return f"{match['label']} başlatıldı"

    if kind == "hotkey":
        _send_hotkey(target)
        return f"{match['label']} çalıştırıldı"

    if kind == "url":
        webbrowser.open(target)
        return f"Tarayıcıda açıldı: {target}"

    if kind == "dev_cmd":
        return _run_allowlisted_dev_cmd(target)

    raise ValueError(f"Desteklenmeyen tür: {kind}")


def launch_phone_desktop(turn_screen_off: bool = False, record: bool = False) -> str:
    """Launches phone_desktop.py with optional screen-off and MP4 recording flags."""
    global _phone_desktop_proc
    terminate_phone_desktop()
    cmd = list(ALLOWLISTED_APPS["phone_desktop"])
    if turn_screen_off:
        cmd.append("--turn-screen-off")
    if record:
        cmd.append("--record")
    kwargs: dict[str, Any] = {} if IS_WINDOWS else {"start_new_session": True}
    _phone_desktop_proc = subprocess.Popen(cmd, **kwargs)
    return "Tel Kontrol penceresi başlatıldı"


def launch_camera_desktop() -> str:
    """Launches camera_desktop.py (Tasyc PC Kamera + OBS Virtual Camera)."""
    global _camera_desktop_proc
    terminate_camera_desktop()
    kwargs: dict[str, Any] = {} if IS_WINDOWS else {"start_new_session": True}
    _camera_desktop_proc = subprocess.Popen(list(ALLOWLISTED_APPS["camera_desktop"]), **kwargs)
    return "PC Kamera uygulaması başlatıldı"


def terminate_camera_desktop() -> bool:
    """Terminates the active camera_desktop window if running."""
    global _camera_desktop_proc
    stopped = False
    if _camera_desktop_proc is not None and _camera_desktop_proc.poll() is None:
        try:
            if IS_WINDOWS:
                subprocess.run(
                    ["taskkill", "/F", "/T", "/PID", str(_camera_desktop_proc.pid)],
                    capture_output=True,
                    check=False,
                )
            else:
                os.killpg(os.getpgid(_camera_desktop_proc.pid), signal.SIGTERM)
            stopped = True
        except Exception:
            try:
                _camera_desktop_proc.terminate()
                stopped = True
            except Exception:
                pass
    _camera_desktop_proc = None
    if not IS_WINDOWS and shutil.which("pkill"):
        res = subprocess.run(["pkill", "-f", "camera_desktop.py"], capture_output=True, check=False)
        if res.returncode == 0:
            stopped = True
    return stopped


def terminate_phone_desktop() -> bool:
    """Terminates the active phone_desktop window and its child scrcpy process tree."""
    global _phone_desktop_proc
    stopped = False
    if _phone_desktop_proc is not None and _phone_desktop_proc.poll() is None:
        try:
            if IS_WINDOWS:
                subprocess.run(
                    ["taskkill", "/F", "/T", "/PID", str(_phone_desktop_proc.pid)],
                    capture_output=True,
                    check=False,
                )
            else:
                os.killpg(os.getpgid(_phone_desktop_proc.pid), signal.SIGTERM)
            stopped = True
        except Exception:
            try:
                _phone_desktop_proc.terminate()
                stopped = True
            except Exception:
                pass
    _phone_desktop_proc = None
    if not IS_WINDOWS and shutil.which("pkill"):
        r1 = subprocess.run(["pkill", "-f", "phone_desktop.py"], capture_output=True, check=False)
        r2 = subprocess.run(["pkill", "-f", "scrcpy.*Tasyc"], capture_output=True, check=False)
        if r1.returncode == 0 or r2.returncode == 0:
            stopped = True
    return stopped


def _send_hotkey(name: str) -> None:
    if platform.system() != "Windows":
        raise NotImplementedError("Kısayollar yalnızca Windows'ta desteklenir.")
    keys = ALLOWLISTED_HOTKEYS.get(name)
    if not keys:
        raise ValueError(f"Bilinmeyen kısayol: {name}")
    user32 = ctypes.windll.user32
    for vk in keys:
        user32.keybd_event(vk, 0, 0, 0)
    for vk in reversed(keys):
        user32.keybd_event(vk, 0, 2, 0)


def _run_allowlisted_dev_cmd(target: str) -> str:
    if target == "git_status":
        res = subprocess.run(
            ["git", "-C", str(PROJECT_ROOT), "status", "--short"],
            capture_output=True,
            text=True,
            timeout=5,
        )
        out = (res.stdout or res.stderr).strip()
        return out if out else "Git çalışma ağacı temiz."
    if target == "adb_devices":
        adb_path = Path(os.environ.get("LOCALAPPDATA", "")) / "Android" / "Sdk" / "platform-tools" / "adb.exe"
        exe = str(adb_path) if adb_path.exists() else "adb"
        res = subprocess.run([exe, "devices"], capture_output=True, text=True, timeout=5)
        return (res.stdout or res.stderr).strip()
    raise ValueError(f"İzinli geliştirici komutu değil: {target}")
