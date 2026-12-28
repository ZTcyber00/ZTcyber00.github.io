from __future__ import annotations

import ctypes
import os
import platform
import re
import shutil
import subprocess
from typing import Any

IS_WINDOWS = platform.system() == "Windows"
MONITORINFOF_PRIMARY = 0x00000001
DISPLAY_MODES = {
    "internal": "/internal",
    "clone": "/clone",
    "extend": "/extend",
    "external": "/external",
}

if IS_WINDOWS:
    from ctypes import wintypes

    class _MONITORINFOEXW(ctypes.Structure):
        _fields_ = [
            ("cbSize", wintypes.DWORD),
            ("rcMonitor", wintypes.RECT),
            ("rcWork", wintypes.RECT),
            ("dwFlags", wintypes.DWORD),
            ("szDevice", wintypes.WCHAR * 32),
        ]


def list_displays() -> list[dict[str, Any]]:
    if not IS_WINDOWS:
        displays: list[dict[str, Any]] = []
        if shutil.which("xrandr"):
            try:
                out = subprocess.run(["xrandr", "--current"], capture_output=True, text=True, timeout=3).stdout
                for line in out.splitlines():
                    if " connected" in line:
                        parts = line.split()
                        name = parts[0]
                        is_primary = "primary" in line
                        m = re.search(r"(\d+)x(\d+)\+", line)
                        w, h = (int(m.group(1)), int(m.group(2))) if m else (1920, 1080)
                        displays.append({"id": name, "name": name, "width": w, "height": h, "is_primary": is_primary})
            except Exception:
                pass
        return displays or [{"id": "HDMI-1", "name": "Birincil Ekran", "width": 1920, "height": 1080, "is_primary": True}]

    displays = []
    monitor_enum_proc = ctypes.WINFUNCTYPE(
        wintypes.BOOL, wintypes.HMONITOR, wintypes.HDC, ctypes.POINTER(wintypes.RECT), wintypes.LPARAM
    )

    def _callback(hmonitor, _hdc, _rect, _lparam) -> bool:
        info = _MONITORINFOEXW()
        info.cbSize = ctypes.sizeof(_MONITORINFOEXW)
        if ctypes.windll.user32.GetMonitorInfoW(hmonitor, ctypes.byref(info)):
            displays.append({
                "id": info.szDevice,
                "name": info.szDevice.replace("\\\\.\\", ""),
                "width": info.rcMonitor.right - info.rcMonitor.left,
                "height": info.rcMonitor.bottom - info.rcMonitor.top,
                "is_primary": bool(info.dwFlags & MONITORINFOF_PRIMARY),
            })
        return True

    ctypes.windll.user32.EnumDisplayMonitors(0, 0, monitor_enum_proc(_callback), 0)
    return displays


def switch_display_mode(mode: str) -> str:
    if not IS_WINDOWS:
        return f"Linux'ta ekran düzeni Ayarlar > Ekranlar üzerinden yönetilir ({mode})."
    flag = DISPLAY_MODES.get(mode)
    if flag is None:
        raise ValueError(f"Unsupported display mode: {mode}")
    connected = list_displays()
    if len(connected) < 2 and mode in {"clone", "extend", "external"}:
        return "2. fiziksel/sanal monitör bağlı değil (yalnızca 1 ekran algılandı)."
    exe = os.path.join(os.environ.get("SystemRoot", r"C:\Windows"), "System32", "DisplaySwitch.exe")
    subprocess.Popen([exe, flag])
    return f"Ekran modu değiştirildi: {mode}"
