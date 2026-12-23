from __future__ import annotations

import ctypes
import platform
import time
from ctypes import wintypes

INPUT_KEYBOARD = 1
KEYEVENTF_EXTENDEDKEY = 0x0001
KEYEVENTF_KEYUP = 0x0002

MEDIA_VIRTUAL_KEYS: dict[str, int] = {
    "vol_mute": 0xAD,
    "vol_down": 0xAE,
    "vol_up": 0xAF,
    "next": 0xB0,
    "prev": 0xB1,
    "play_pause": 0xB3,
}


class _KEYBDINPUT(ctypes.Structure):
    _fields_ = [
        ("wVk", wintypes.WORD),
        ("wScan", wintypes.WORD),
        ("dwFlags", wintypes.DWORD),
        ("time", wintypes.DWORD),
        ("dwExtraInfo", ctypes.c_size_t),
    ]


class _MOUSEINPUT(ctypes.Structure):
    _fields_ = [
        ("dx", wintypes.LONG),
        ("dy", wintypes.LONG),
        ("mouseData", wintypes.DWORD),
        ("dwFlags", wintypes.DWORD),
        ("time", wintypes.DWORD),
        ("dwExtraInfo", ctypes.c_size_t),
    ]


class _HARDWAREINPUT(ctypes.Structure):
    _fields_ = [
        ("uMsg", wintypes.DWORD),
        ("wParamL", wintypes.WORD),
        ("wParamH", wintypes.WORD),
    ]


class _INPUT_UNION(ctypes.Union):
    _fields_ = [
        ("ki", _KEYBDINPUT),
        ("mi", _MOUSEINPUT),
        ("hi", _HARDWAREINPUT),
    ]


class _INPUT(ctypes.Structure):
    _fields_ = [
        ("type", wintypes.DWORD),
        ("union", _INPUT_UNION),
    ]


def _ensure_windows() -> None:
    if platform.system() != "Windows":
        raise NotImplementedError("Session and media controls currently support Windows hosts only.")


def lock_workstation() -> None:
    """Lock the Windows user session."""
    _ensure_windows()
    result = ctypes.windll.user32.LockWorkStation()
    if result == 0:
        raise RuntimeError("LockWorkStation failed.")


def turn_off_monitors() -> None:
    """Turn off display monitors without locking or logging out."""
    _ensure_windows()
    hwnd_broadcast = 0xFFFF
    wm_syscommand = 0x0112
    sc_monitorpower = 0xF170
    ctypes.windll.user32.SendMessageW(hwnd_broadcast, wm_syscommand, sc_monitorpower, 2)


def send_media_key(action: str) -> None:
    """Simulate a Windows media or volume hardware key press via Win32 SendInput."""
    _ensure_windows()
    vk_code = MEDIA_VIRTUAL_KEYS.get(action)
    if vk_code is None:
        raise ValueError(f"Unsupported media action: {action}")

    user32 = ctypes.windll.user32
    scan_code = user32.MapVirtualKeyW(vk_code, 0)

    key_down = _INPUT(
        type=INPUT_KEYBOARD,
        union=_INPUT_UNION(
            ki=_KEYBDINPUT(
                wVk=vk_code,
                wScan=scan_code,
                dwFlags=KEYEVENTF_EXTENDEDKEY,
                time=0,
                dwExtraInfo=0,
            )
        ),
    )
    key_up = _INPUT(
        type=INPUT_KEYBOARD,
        union=_INPUT_UNION(
            ki=_KEYBDINPUT(
                wVk=vk_code,
                wScan=scan_code,
                dwFlags=KEYEVENTF_EXTENDEDKEY | KEYEVENTF_KEYUP,
                time=0,
                dwExtraInfo=0,
            )
        ),
    )

    sent_down = user32.SendInput(1, ctypes.byref(key_down), ctypes.sizeof(_INPUT))
    time.sleep(0.02)
    sent_up = user32.SendInput(1, ctypes.byref(key_up), ctypes.sizeof(_INPUT))
    if sent_down != 1 or sent_up != 1:
        raise RuntimeError(f"SendInput failed for {action} (down={sent_down}, up={sent_up})")


def wake_display() -> None:
    if platform.system() != "Windows":
        raise NotImplementedError("Ekran uyandırma yalnızca Windows'ta desteklenir.")
    user32 = ctypes.windll.user32
    kernel32 = ctypes.windll.kernel32
    # ES_SYSTEM_REQUIRED (0x1) | ES_DISPLAY_REQUIRED (0x2)
    kernel32.SetThreadExecutionState(0x00000001 | 0x00000002)
    user32.SendMessageW(0xFFFF, 0x0112, 0xF170, -1)
    user32.mouse_event(0x0001, 1, 0, 0, 0)
    time.sleep(0.02)
    user32.mouse_event(0x0001, -1, 0, 0, 0)


def sleep_workstation() -> None:
    if platform.system() != "Windows":
        raise NotImplementedError("Uyku modu yalnızca Windows'ta desteklenir.")
    ctypes.windll.powrprof.SetSuspendState(0, 1, 0)


def get_primary_mac_address() -> str:
    import psutil
    stats = psutil.net_if_stats()
    addrs = psutil.net_if_addrs()
    for iface, addr_list in addrs.items():
        st = stats.get(iface)
        if not st or not st.isup:
            continue
        low = iface.lower()
        if "loopback" in low or "virtual" in low:
            continue
        has_ipv4 = any(getattr(a.family, "name", "") == "AF_INET" and not a.address.startswith("127.") for a in addr_list)
        if not has_ipv4:
            continue
        for a in addr_list:
            if getattr(a.family, "name", "") == "AF_LINK" and a.address:
                return a.address.replace("-", ":").upper()
    return ""
