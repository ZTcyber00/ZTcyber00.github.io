from __future__ import annotations

import ctypes
import os
import platform
import subprocess
from ctypes import wintypes
from typing import Any

MONITORINFOF_PRIMARY = 0x00000001
DISPLAY_MODES = {
    "internal": "/internal",
    "clone": "/clone",
    "extend": "/extend",
    "external": "/external",
}


class _MONITORINFOEXW(ctypes.Structure):
    _fields_ = [
        ("cbSize", wintypes.DWORD),
        ("rcMonitor", wintypes.RECT),
        ("rcWork", wintypes.RECT),
        ("dwFlags", wintypes.DWORD),
        ("szDevice", wintypes.WCHAR * 32),
    ]


def list_displays() -> list[dict[str, Any]]:
    """Enumerate connected Windows display monitors with resolution and primary flag."""
    if platform.system() != "Windows":
        return []

    displays: list[dict[str, Any]] = []
    monitor_enum_proc = ctypes.WINFUNCTYPE(
        wintypes.BOOL,
        wintypes.HMONITOR,
        wintypes.HDC,
        ctypes.POINTER(wintypes.RECT),
        wintypes.LPARAM,
    )

    def _callback(hmonitor, _hdc, _rect, _lparam) -> bool:
        info = _MONITORINFOEXW()
        info.cbSize = ctypes.sizeof(_MONITORINFOEXW)
        if ctypes.windll.user32.GetMonitorInfoW(hmonitor, ctypes.byref(info)):
            width = info.rcMonitor.right - info.rcMonitor.left
            height = info.rcMonitor.bottom - info.rcMonitor.top
            name = info.szDevice.replace("\\\\.\\", "")
            displays.append(
                {
                    "id": info.szDevice,
                    "name": name,
                    "width": width,
                    "height": height,
                    "is_primary": bool(info.dwFlags & MONITORINFOF_PRIMARY),
                }
            )
        return True

    ctypes.windll.user32.EnumDisplayMonitors(0, 0, monitor_enum_proc(_callback), 0)
    return displays


def switch_display_mode(mode: str) -> str:
    """Switch Windows multi-monitor projection mode via DisplaySwitch.exe."""
    if platform.system() != "Windows":
        raise NotImplementedError("Display mode switching supports Windows hosts only.")
    flag = DISPLAY_MODES.get(mode)
    if flag is None:
        raise ValueError(f"Unsupported display mode: {mode}")

    connected = list_displays()
    if len(connected) < 2 and mode in {"clone", "extend", "external"}:
        return "2. fiziksel/sanal monitör bağlı değil (yalnızca 1 ekran algılandı)."

    exe = os.path.join(os.environ.get("SystemRoot", r"C:\Windows"), "System32", "DisplaySwitch.exe")
    subprocess.Popen([exe, flag])
    return f"Ekran modu değiştirildi: {mode}"
