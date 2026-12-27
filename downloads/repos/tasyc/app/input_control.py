from __future__ import annotations

import ctypes
import os
import platform
import struct
import threading
import time

IS_WINDOWS = platform.system() == "Windows"

if IS_WINDOWS:
    from ctypes import wintypes

    INPUT_MOUSE = 0
    INPUT_KEYBOARD = 1
    MOUSEEVENTF_MOVE = 0x0001
    MOUSEEVENTF_LEFTDOWN = 0x0002
    MOUSEEVENTF_LEFTUP = 0x0004
    MOUSEEVENTF_RIGHTDOWN = 0x0008
    MOUSEEVENTF_RIGHTUP = 0x0010
    MOUSEEVENTF_MIDDLEDOWN = 0x0020
    MOUSEEVENTF_MIDDLEUP = 0x0040
    MOUSEEVENTF_WHEEL = 0x0800
    KEYEVENTF_KEYUP = 0x0002
    KEYEVENTF_UNICODE = 0x0004

    SPECIAL_KEYS: dict[str, int] = {
        "backspace": 0x08, "tab": 0x09, "enter": 0x0D, "escape": 0x1B,
        "space": 0x20, "left": 0x25, "up": 0x26, "right": 0x27, "down": 0x28, "win": 0x5B,
    }

    class _MOUSEINPUT(ctypes.Structure):
        _fields_ = [
            ("dx", wintypes.LONG), ("dy", wintypes.LONG), ("mouseData", wintypes.DWORD),
            ("dwFlags", wintypes.DWORD), ("time", wintypes.DWORD), ("dwExtraInfo", ctypes.c_size_t),
        ]

    class _KEYBDINPUT(ctypes.Structure):
        _fields_ = [
            ("wVk", wintypes.WORD), ("wScan", wintypes.WORD), ("dwFlags", wintypes.DWORD),
            ("time", wintypes.DWORD), ("dwExtraInfo", ctypes.c_size_t),
        ]

    class _HARDWAREINPUT(ctypes.Structure):
        _fields_ = [("uMsg", wintypes.DWORD), ("wParamL", wintypes.WORD), ("wParamH", wintypes.WORD)]

    class _INPUT_UNION(ctypes.Union):
        _fields_ = [("mi", _MOUSEINPUT), ("ki", _KEYBDINPUT), ("hi", _HARDWAREINPUT)]

    class _INPUT(ctypes.Structure):
        _fields_ = [("type", wintypes.DWORD), ("union", _INPUT_UNION)]

else:
    import fcntl

    _LINUX_KEY_MAP: dict[str, int] = {
        "escape": 1, "backspace": 14, "tab": 15, "enter": 28, "ctrl": 29, "v": 47,
        "space": 57, "up": 103, "left": 105, "right": 106, "down": 108, "win": 125,
    }
    _uinput_lock = threading.Lock()
    _uinput_fd: int | None = None

    def _get_uinput_fd() -> int:
        global _uinput_fd
        if _uinput_fd is not None:
            return _uinput_fd
        fd = os.open("/dev/uinput", os.O_WRONLY | os.O_NONBLOCK)
        for ev in (0x00, 0x01, 0x02):
            fcntl.ioctl(fd, 0x40045564, ev)
        for k in set(_LINUX_KEY_MAP.values()) | {0x110, 0x111, 0x112}:
            fcntl.ioctl(fd, 0x40045565, k)
        for r in (0x00, 0x01, 0x08):
            fcntl.ioctl(fd, 0x40045566, r)
        setup = struct.pack("HHHH80sI", 0x03, 0x1234, 0x5680, 1, b"Tasyc Virtual Input".ljust(80, b"\x00"), 0)
        fcntl.ioctl(fd, 0x405C5503, setup)
        fcntl.ioctl(fd, 0x5501)
        time.sleep(0.25)
        _uinput_fd = fd
        return fd

    def _emit_linux(ev_type: int, code: int, value: int) -> None:
        fd = _get_uinput_fd()
        now = time.time()
        sec = int(now)
        usec = int((now - sec) * 1_000_000)
        os.write(fd, struct.pack("llHHi", sec, usec, ev_type, code, value))

    def _syn_linux() -> None:
        _emit_linux(0x00, 0x00, 0)


def _send_mouse_win(dw_flags: int, dx: int = 0, dy: int = 0, mouse_data: int = 0) -> None:
    inp = _INPUT(
        type=INPUT_MOUSE,
        union=_INPUT_UNION(
            mi=_MOUSEINPUT(dx=dx, dy=dy, mouseData=mouse_data & 0xFFFFFFFF, dwFlags=dw_flags, time=0, dwExtraInfo=0)
        ),
    )
    ctypes.windll.user32.SendInput(1, ctypes.byref(inp), ctypes.sizeof(_INPUT))


def move_mouse(dx: int, dy: int) -> None:
    if IS_WINDOWS:
        _send_mouse_win(MOUSEEVENTF_MOVE, dx=dx, dy=dy)
        return
    with _uinput_lock:
        if dx:
            _emit_linux(0x02, 0x00, int(dx))
        if dy:
            _emit_linux(0x02, 0x01, int(dy))
        _syn_linux()


def mouse_click(button: str) -> None:
    if IS_WINDOWS:
        if button == "left":
            _send_mouse_win(MOUSEEVENTF_LEFTDOWN); _send_mouse_win(MOUSEEVENTF_LEFTUP)
        elif button == "double_left":
            for _ in range(2):
                _send_mouse_win(MOUSEEVENTF_LEFTDOWN); _send_mouse_win(MOUSEEVENTF_LEFTUP)
        elif button == "right":
            _send_mouse_win(MOUSEEVENTF_RIGHTDOWN); _send_mouse_win(MOUSEEVENTF_RIGHTUP)
        elif button == "middle":
            _send_mouse_win(MOUSEEVENTF_MIDDLEDOWN); _send_mouse_win(MOUSEEVENTF_MIDDLEUP)
        return
    btn_map = {"left": 0x110, "double_left": 0x110, "right": 0x111, "middle": 0x112}
    code = btn_map.get(button)
    if not code:
        return
    count = 2 if button == "double_left" else 1
    with _uinput_lock:
        for _ in range(count):
            _emit_linux(0x01, code, 1); _syn_linux(); time.sleep(0.03)
            _emit_linux(0x01, code, 0); _syn_linux(); time.sleep(0.05)


def mouse_scroll(delta: int) -> None:
    if IS_WINDOWS:
        _send_mouse_win(MOUSEEVENTF_WHEEL, mouse_data=delta * 120)
        return
    with _uinput_lock:
        _emit_linux(0x02, 0x08, int(delta))
        _syn_linux()


def type_unicode_text(text: str) -> None:
    if IS_WINDOWS:
        user32 = ctypes.windll.user32
        for ch in text:
            code = ord(ch)
            down = _INPUT(type=INPUT_KEYBOARD, union=_INPUT_UNION(ki=_KEYBDINPUT(wVk=0, wScan=code, dwFlags=KEYEVENTF_UNICODE, time=0, dwExtraInfo=0)))
            up = _INPUT(type=INPUT_KEYBOARD, union=_INPUT_UNION(ki=_KEYBDINPUT(wVk=0, wScan=code, dwFlags=KEYEVENTF_UNICODE | KEYEVENTF_KEYUP, time=0, dwExtraInfo=0)))
            user32.SendInput(1, ctypes.byref(down), ctypes.sizeof(_INPUT))
            user32.SendInput(1, ctypes.byref(up), ctypes.sizeof(_INPUT))
        return
    if not text:
        return
    from app.transfer_routes import _set_clipboard_text
    _set_clipboard_text(text)
    with _uinput_lock:
        _emit_linux(0x01, 29, 1); _syn_linux(); time.sleep(0.03)
        _emit_linux(0x01, 47, 1); _syn_linux(); time.sleep(0.03)
        _emit_linux(0x01, 47, 0); _syn_linux(); time.sleep(0.03)
        _emit_linux(0x01, 29, 0); _syn_linux()


def press_special_key(key: str) -> None:
    if IS_WINDOWS:
        vk = SPECIAL_KEYS.get(key)
        if vk is None:
            return
        user32 = ctypes.windll.user32
        down = _INPUT(type=INPUT_KEYBOARD, union=_INPUT_UNION(ki=_KEYBDINPUT(wVk=vk, wScan=0, dwFlags=0, time=0, dwExtraInfo=0)))
        up = _INPUT(type=INPUT_KEYBOARD, union=_INPUT_UNION(ki=_KEYBDINPUT(wVk=vk, wScan=0, dwFlags=KEYEVENTF_KEYUP, time=0, dwExtraInfo=0)))
        user32.SendInput(1, ctypes.byref(down), ctypes.sizeof(_INPUT))
        user32.SendInput(1, ctypes.byref(up), ctypes.sizeof(_INPUT))
        return
    code = _LINUX_KEY_MAP.get(key)
    if code is None:
        return
    with _uinput_lock:
        _emit_linux(0x01, code, 1); _syn_linux(); time.sleep(0.03)
        _emit_linux(0x01, code, 0); _syn_linux()
