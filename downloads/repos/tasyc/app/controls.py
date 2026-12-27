from __future__ import annotations

import ctypes
import platform
import re
import shutil
import subprocess
import threading
import time

IS_WINDOWS = platform.system() == "Windows"
_pending_power_timer: threading.Timer | None = None
_pending_power_lock = threading.Lock()

if IS_WINDOWS:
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


def _linux_mpris(method: str) -> None:
    if not shutil.which("gdbus"):
        return
    out = subprocess.run(
        [
            "gdbus", "call", "--session", "--dest", "org.freedesktop.DBus",
            "--object-path", "/org/freedesktop/DBus", "--method", "org.freedesktop.DBus.ListNames",
        ],
        capture_output=True, text=True, timeout=4,
    ).stdout
    for dest in re.findall(r"'(org\.mpris\.MediaPlayer2\.[^']+)'", out):
        subprocess.run(
            [
                "gdbus", "call", "--session", "--dest", dest,
                "--object-path", "/org/mpris/MediaPlayer2",
                "--method", f"org.mpris.MediaPlayer2.Player.{method}",
            ],
            capture_output=True, timeout=4,
        )


def lock_workstation() -> None:
    if IS_WINDOWS:
        result = ctypes.windll.user32.LockWorkStation()
        if result == 0:
            raise RuntimeError("LockWorkStation failed.")
        return
    if shutil.which("loginctl"):
        subprocess.Popen(["loginctl", "lock-session"])


def turn_off_monitors() -> None:
    if IS_WINDOWS:
        ctypes.windll.user32.SendMessageW(0xFFFF, 0x0112, 0xF170, 2)
        return
    if shutil.which("xset"):
        subprocess.Popen(["xset", "dpms", "force", "off"])


def send_media_key(action: str) -> None:
    if not IS_WINDOWS:
        if action == "vol_up" and shutil.which("wpctl"):
            subprocess.run(["wpctl", "set-volume", "-l", "1.0", "@DEFAULT_AUDIO_SINK@", "5%+"], check=False)
            return
        if action == "vol_down" and shutil.which("wpctl"):
            subprocess.run(["wpctl", "set-volume", "@DEFAULT_AUDIO_SINK@", "5%-"], check=False)
            return
        if action == "vol_mute" and shutil.which("wpctl"):
            subprocess.run(["wpctl", "set-mute", "@DEFAULT_AUDIO_SINK@", "toggle"], check=False)
            return
        mpris_map = {"play_pause": "PlayPause", "next": "Next", "prev": "Previous"}
        if action in mpris_map:
            _linux_mpris(mpris_map[action])
            return
        raise ValueError(f"Unsupported media action: {action}")

    vk_code = MEDIA_VIRTUAL_KEYS.get(action)
    if vk_code is None:
        raise ValueError(f"Unsupported media action: {action}")

    user32 = ctypes.windll.user32
    scan_code = user32.MapVirtualKeyW(vk_code, 0)
    key_down = _INPUT(
        type=INPUT_KEYBOARD,
        union=_INPUT_UNION(ki=_KEYBDINPUT(wVk=vk_code, wScan=scan_code, dwFlags=KEYEVENTF_EXTENDEDKEY, time=0, dwExtraInfo=0)),
    )
    key_up = _INPUT(
        type=INPUT_KEYBOARD,
        union=_INPUT_UNION(ki=_KEYBDINPUT(wVk=vk_code, wScan=scan_code, dwFlags=KEYEVENTF_EXTENDEDKEY | KEYEVENTF_KEYUP, time=0, dwExtraInfo=0)),
    )
    sent_down = user32.SendInput(1, ctypes.byref(key_down), ctypes.sizeof(_INPUT))
    time.sleep(0.02)
    sent_up = user32.SendInput(1, ctypes.byref(key_up), ctypes.sizeof(_INPUT))
    if sent_down != 1 or sent_up != 1:
        raise RuntimeError(f"SendInput failed for {action} (down={sent_down}, up={sent_up})")


def wake_display() -> None:
    if IS_WINDOWS:
        user32 = ctypes.windll.user32
        kernel32 = ctypes.windll.kernel32
        kernel32.SetThreadExecutionState(0x00000001 | 0x00000002)
        user32.SendMessageW(0xFFFF, 0x0112, 0xF170, -1)
        user32.mouse_event(0x0001, 1, 0, 0, 0)
        time.sleep(0.02)
        user32.mouse_event(0x0001, -1, 0, 0, 0)
        return
    if shutil.which("xset"):
        subprocess.Popen(["xset", "dpms", "force", "on"])


def sleep_workstation() -> None:
    if IS_WINDOWS:
        ctypes.windll.powrprof.SetSuspendState(0, 1, 0)
        return
    if shutil.which("systemctl"):
        subprocess.Popen(["systemctl", "suspend"])


def _execute_linux_power(action: str) -> None:
    """Execute Linux poweroff or reboot via systemctl, logind D-Bus, or legacy binary."""
    if shutil.which("systemctl"):
        res = subprocess.run(["systemctl", action], capture_output=True, check=False)
        if res.returncode == 0:
            return
    if shutil.which("dbus-send"):
        method = "PowerOff" if action == "poweroff" else "Reboot"
        res = subprocess.run(
            [
                "dbus-send",
                "--system",
                "--print-reply",
                "--dest=org.freedesktop.login1",
                "/org/freedesktop/login1",
                f"org.freedesktop.login1.Manager.{method}",
                "boolean:true",
            ],
            capture_output=True,
            check=False,
        )
        if res.returncode == 0:
            return
    if shutil.which(action):
        subprocess.Popen([action])
        return
    if shutil.which("shutdown"):
        flag = "-h" if action == "poweroff" else "-r"
        subprocess.Popen(["shutdown", flag, "now"])


def shutdown_workstation(delay_seconds: int = 3) -> int:
    """Completely shut down the host PC (Windows or Linux) after an optional short delay."""
    global _pending_power_timer
    delay = max(0, min(300, int(delay_seconds)))
    if IS_WINDOWS:
        subprocess.Popen(["shutdown", "/s", "/t", str(delay), "/f"])
        return delay

    with _pending_power_lock:
        if _pending_power_timer is not None:
            _pending_power_timer.cancel()
        timer = threading.Timer(delay, _execute_linux_power, args=("poweroff",))
        timer.daemon = False
        timer.start()
        _pending_power_timer = timer
    return delay


def reboot_workstation(delay_seconds: int = 3) -> int:
    """Reboot the host PC (Windows or Linux) after an optional short delay."""
    global _pending_power_timer
    delay = max(0, min(300, int(delay_seconds)))
    if IS_WINDOWS:
        subprocess.Popen(["shutdown", "/r", "/t", str(delay), "/f"])
        return delay

    with _pending_power_lock:
        if _pending_power_timer is not None:
            _pending_power_timer.cancel()
        timer = threading.Timer(delay, _execute_linux_power, args=("reboot",))
        timer.daemon = False
        timer.start()
        _pending_power_timer = timer
    return delay


def cancel_power_action() -> bool:
    """Cancel a scheduled shutdown or reboot if still pending."""
    global _pending_power_timer
    if IS_WINDOWS:
        res = subprocess.run(["shutdown", "/a"], capture_output=True, check=False)
        return res.returncode == 0
    with _pending_power_lock:
        if _pending_power_timer is not None:
            _pending_power_timer.cancel()
            _pending_power_timer = None
            return True
    return False


def get_primary_mac_address() -> str:
    import psutil
    stats = psutil.net_if_stats()
    addrs = psutil.net_if_addrs()
    for iface, addr_list in addrs.items():
        st = stats.get(iface)
        if not st or not st.isup:
            continue
        low = iface.lower()
        if "loopback" in low or "virtual" in low or low == "lo":
            continue
        has_ipv4 = any(getattr(a.family, "name", "") == "AF_INET" and not a.address.startswith("127.") for a in addr_list)
        if not has_ipv4:
            continue
        for a in addr_list:
            if getattr(a.family, "name", "") in {"AF_LINK", "AF_PACKET"} and a.address:
                return a.address.replace("-", ":").upper()
    return ""
