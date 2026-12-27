#!/usr/bin/env python3
"""
Zero v3.2 — Zero-dependency Linux kernel /dev/uinput input injector.
- TWO clean separate virtual devices (no libinput conflict on GNOME Wayland!):
  1. Pure Absolute Pointer (EV_ABS 0..32767 + BTN_LEFT/RIGHT/MIDDLE) -> 1:1 exact pixel mapping
  2. Pure Keyboard & Scroll Wheel (EV_KEY + REL_WHEEL) -> hotkeys, Turkish UTF-8 Ctrl+V, scroll
- Persistent --daemon mode (JSON-lines stdin/stdout) -> <15ms latency, zero udev race!
- One-shot CLI JSON arg mode preserved for diagnostics & fallback.
"""
import fcntl
import json
import os
import shutil
import struct
import subprocess
import sys
import time

EV_SYN = 0x00
EV_KEY = 0x01
EV_REL = 0x02
EV_ABS = 0x03

SYN_REPORT = 0x00

REL_WHEEL = 0x08

ABS_X = 0x00
ABS_Y = 0x01
ABS_MAX = 32767

BTN_LEFT = 0x110
BTN_RIGHT = 0x111
BTN_MIDDLE = 0x112

UI_DEV_CREATE = 0x5501
UI_DEV_DESTROY = 0x5502
UI_SET_EVBIT = 0x40045564
UI_SET_KEYBIT = 0x40045565
UI_SET_RELBIT = 0x40045566
UI_SET_ABSBIT = 0x40045567
UI_DEV_SETUP = 0x405C5503
UI_ABS_SETUP = 0x401C5504
BUS_USB = 0x03

KEY_MAP = {
    "esc": 1, "escape": 1,
    "1": 2, "2": 3, "3": 4, "4": 5, "5": 6, "6": 7, "7": 8, "8": 9, "9": 10, "0": 11,
    "-": 12, "minus": 12, "=": 13, "equal": 13, "plus": 13, "backspace": 14, "tab": 15,
    "q": 16, "w": 17, "e": 18, "r": 19, "t": 20, "y": 21, "u": 22, "i": 23, "o": 24, "p": 25,
    "[": 26, "]": 27, "enter": 28, "return": 28,
    "ctrl": 29, "control": 29, "lctrl": 29,
    "a": 30, "s": 31, "d": 32, "f": 33, "g": 34, "h": 35, "j": 36, "k": 37, "l": 38,
    ";": 39, "'": 40, "`": 41, "shift": 42, "lshift": 42, "\\": 43,
    "z": 44, "x": 45, "c": 46, "v": 47, "b": 48, "n": 49, "m": 50,
    ",": 51, ".": 52, "/": 53, "rshift": 54, "alt": 56, "lalt": 56,
    "space": 57, "capslock": 58,
    "f1": 59, "f2": 60, "f3": 61, "f4": 62, "f5": 63, "f6": 64, "f7": 65, "f8": 66, "f9": 67, "f10": 68,
    "f11": 87, "f12": 88,
    "home": 102, "up": 103, "pageup": 104, "page_up": 104,
    "left": 105, "right": 106, "end": 107, "down": 108, "pagedown": 109, "page_down": 109,
    "insert": 110, "delete": 111, "del": 111,
    "mute": 113, "volumedown": 114, "volumeup": 115,
    "super": 125, "meta": 125, "win": 125,
    "playpause": 164, "nextsong": 163, "prevsong": 165,
}


def put_clipboard_briefly(text):
    """Hold UTF-8 Turkish text in clipboard long enough for Ctrl+V to paste."""
    if shutil.which("wl-copy"):
        p = subprocess.Popen(["wl-copy"], stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        p.stdin.write(text.encode("utf-8"))
        p.stdin.close()
        time.sleep(0.08)
        return None
    helper = (
        "import sys, time, tkinter as tk\n"
        "r = tk.Tk(); r.withdraw()\n"
        "r.clipboard_clear(); r.clipboard_append(sys.argv[1]); r.update()\n"
        "end = time.time() + 1.4\n"
        "while time.time() < end:\n"
        "    r.update(); time.sleep(0.03)\n"
        "r.destroy()\n"
    )
    proc = subprocess.Popen(
        [sys.executable, "-c", helper, text],
        env={**os.environ, "DISPLAY": os.environ.get("DISPLAY", ":0")},
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    time.sleep(0.22)
    return proc


def _emit(fd, ev_type, code, value):
    now = time.time()
    sec = int(now)
    usec = int((now - sec) * 1_000_000)
    os.write(fd, struct.pack("llHHi", sec, usec, ev_type, code, value))


class DualUInputController:
    """
    Separates Absolute Pointer and Keyboard+Wheel into two clean kernel input devices
    so libinput / GNOME Mutter Wayland ALWAYS maps ABS_X/ABS_Y 1:1 to exact screen pixels!
    """

    def __init__(self, init_wait=0.35):
        # Device 1: PURE Absolute Pointer (QEMU USB Tablet descriptor — 1:1 Wayland/X11 exact!)
        self.ptr_fd = os.open("/dev/uinput", os.O_WRONLY | os.O_NONBLOCK)
        fcntl.ioctl(self.ptr_fd, UI_SET_EVBIT, EV_KEY)
        fcntl.ioctl(self.ptr_fd, UI_SET_EVBIT, EV_ABS)
        fcntl.ioctl(self.ptr_fd, UI_SET_EVBIT, EV_SYN)
        for btn in (BTN_LEFT, BTN_RIGHT, BTN_MIDDLE):
            fcntl.ioctl(self.ptr_fd, UI_SET_KEYBIT, btn)
        fcntl.ioctl(self.ptr_fd, UI_SET_ABSBIT, ABS_X)
        fcntl.ioctl(self.ptr_fd, UI_SET_ABSBIT, ABS_Y)
        fcntl.ioctl(self.ptr_fd, UI_ABS_SETUP, struct.pack("Hxxiiiiii", ABS_X, 0, 0, ABS_MAX, 0, 0, 0))
        fcntl.ioctl(self.ptr_fd, UI_ABS_SETUP, struct.pack("Hxxiiiiii", ABS_Y, 0, 0, ABS_MAX, 0, 0, 0))
        ptr_setup = struct.pack("HHHH80sI", BUS_USB, 0x0627, 0x0001, 1, b"Zero Absolute Pointer".ljust(80, b"\x00"), 0)
        fcntl.ioctl(self.ptr_fd, UI_DEV_SETUP, ptr_setup)
        fcntl.ioctl(self.ptr_fd, UI_DEV_CREATE)

        # Device 2: PURE Keyboard + Scroll Wheel
        self.kbd_fd = os.open("/dev/uinput", os.O_WRONLY | os.O_NONBLOCK)
        fcntl.ioctl(self.kbd_fd, UI_SET_EVBIT, EV_KEY)
        fcntl.ioctl(self.kbd_fd, UI_SET_EVBIT, EV_REL)
        fcntl.ioctl(self.kbd_fd, UI_SET_EVBIT, EV_SYN)
        for code in set(KEY_MAP.values()):
            fcntl.ioctl(self.kbd_fd, UI_SET_KEYBIT, code)
        fcntl.ioctl(self.kbd_fd, UI_SET_RELBIT, REL_WHEEL)
        kbd_setup = struct.pack("HHHH80sI", BUS_USB, 0x1234, 0x5679, 1, b"Zero Virtual Keyboard".ljust(80, b"\x00"), 0)
        fcntl.ioctl(self.kbd_fd, UI_DEV_SETUP, kbd_setup)
        fcntl.ioctl(self.kbd_fd, UI_DEV_CREATE)

        if init_wait > 0:
            time.sleep(init_wait)

    def _ptr_syn(self):
        _emit(self.ptr_fd, EV_SYN, SYN_REPORT, 0)

    def _kbd_syn(self):
        _emit(self.kbd_fd, EV_SYN, SYN_REPORT, 0)

    def press_key(self, name):
        code = KEY_MAP.get(name.lower())
        if not code:
            raise ValueError(f"Desteklenmeyen tuş: {name}")
        _emit(self.kbd_fd, EV_KEY, code, 1)
        self._kbd_syn()
        time.sleep(0.025)
        _emit(self.kbd_fd, EV_KEY, code, 0)
        self._kbd_syn()
        time.sleep(0.025)

    def hotkey(self, keys):
        mod_names = {"ctrl", "control", "lctrl", "alt", "lalt", "shift", "lshift", "rshift", "super", "meta", "win"}
        codes = []
        mods = []
        regular = []
        for k in keys:
            kl = k.lower()
            c = KEY_MAP.get(kl)
            if not c:
                raise ValueError(f"Desteklenmeyen tuş: {k}")
            codes.append((kl, c))
            if kl in mod_names:
                mods.append(c)
            else:
                regular.append(c)
        # Press modifiers first and wait 85ms so GNOME Wayland compositor registers Super/Alt/Ctrl cleanly
        for c in mods:
            _emit(self.kbd_fd, EV_KEY, c, 1)
            self._kbd_syn()
            time.sleep(0.03)
        if mods:
            time.sleep(0.06)
        for c in regular:
            _emit(self.kbd_fd, EV_KEY, c, 1)
            self._kbd_syn()
            time.sleep(0.045)
        for c in reversed(regular):
            _emit(self.kbd_fd, EV_KEY, c, 0)
            self._kbd_syn()
            time.sleep(0.03)
        if mods:
            time.sleep(0.055)
        for c in reversed(mods):
            _emit(self.kbd_fd, EV_KEY, c, 0)
            self._kbd_syn()
            time.sleep(0.03)

    def scroll(self, clicks):
        step = 1 if clicks > 0 else -1
        for _ in range(abs(int(clicks))):
            _emit(self.kbd_fd, EV_REL, REL_WHEEL, step)
            self._kbd_syn()
            time.sleep(0.03)

    def move_norm(self, nx, ny):
        """Move pointer using normalized 0..1000 coords mapped 1:1 to 0..32767."""
        cx = max(0, min(ABS_MAX, int(round((float(nx) / 1000.0) * ABS_MAX))))
        cy = max(0, min(ABS_MAX, int(round((float(ny) / 1000.0) * ABS_MAX))))
        # Emit slight nudge then exact target so compositor always fires a fresh motion event
        _emit(self.ptr_fd, EV_ABS, ABS_X, max(0, cx - 1) if cx > 0 else cx + 1)
        _emit(self.ptr_fd, EV_ABS, ABS_Y, cy)
        self._ptr_syn()
        time.sleep(0.015)
        _emit(self.ptr_fd, EV_ABS, ABS_X, cx)
        _emit(self.ptr_fd, EV_ABS, ABS_Y, cy)
        self._ptr_syn()
        time.sleep(0.05)

    def click(self, btn=BTN_LEFT, nx=None, ny=None, count=1):
        if nx is not None and ny is not None:
            self.move_norm(nx, ny)
        for _ in range(count):
            _emit(self.ptr_fd, EV_KEY, btn, 1)
            self._ptr_syn()
            time.sleep(0.04)
            _emit(self.ptr_fd, EV_KEY, btn, 0)
            self._ptr_syn()
            time.sleep(0.075)

    def close(self):
        for fd in (self.ptr_fd, self.kbd_fd):
            try:
                fcntl.ioctl(fd, UI_DEV_DESTROY)
            except OSError:
                pass
            try:
                os.close(fd)
            except OSError:
                pass


def resolve_norm_coords(d, screen_w=1920, screen_h=1080):
    if d.get("nx") is not None and d.get("ny") is not None:
        nx = max(0.0, min(1000.0, float(d["nx"])))
        ny = max(0.0, min(1000.0, float(d["ny"])))
        return nx, ny, round((nx / 1000.0) * screen_w), round((ny / 1000.0) * screen_h)
    if d.get("x") is not None and d.get("y") is not None:
        x = max(0.0, min(float(screen_w), float(d["x"])))
        y = max(0.0, min(float(screen_h), float(d["y"])))
        return (x / screen_w) * 1000.0, (y / screen_h) * 1000.0, round(x), round(y)
    return None, None, None, None


def execute_action(dev, d):
    sw = int(d.get("screenW", 1920))
    sh = int(d.get("screenH", 1080))
    act = d.get("action", "")
    nx, ny, rx, ry = resolve_norm_coords(d, sw, sh)

    if act == "click":
        dev.click(BTN_LEFT, nx, ny, 1)
    elif act == "double_click":
        dev.click(BTN_LEFT, nx, ny, 2)
    elif act == "right_click":
        dev.click(BTN_RIGHT, nx, ny, 1)
    elif act == "move":
        dev.move_norm(nx if nx is not None else 500.0, ny if ny is not None else 500.0)
    elif act == "scroll":
        dev.scroll(int(d.get("amount", -8)))
    elif act == "scroll_page":
        direction = str(d.get("direction", "down")).lower()
        strength = str(d.get("strength", "normal")).lower()
        if direction in ("bottom", "en_alt"):
            dev.press_key("end")
        elif direction in ("top", "en_ust"):
            dev.press_key("home")
        elif direction == "up":
            dev.scroll(5 if strength == "little" else (12 if strength == "much" else 8))
            if strength != "little":
                dev.press_key("pageup")
        else:
            dev.scroll(-5 if strength == "little" else (-12 if strength == "much" else -8))
            if strength != "little":
                dev.press_key("pagedown")
    elif act == "fullscreen_video":
        dev.press_key("f")
    elif act == "maximize_window":
        dev.hotkey(["super", "up"])
    elif act == "press_key":
        dev.press_key(str(d.get("key", "space")))
    elif act == "hotkey":
        dev.hotkey(list(d.get("keys") or []))
    elif act == "type_text":
        txt = str(d.get("text", ""))
        if txt:
            keeper = None if d.get("clipboardReady") else put_clipboard_briefly(txt)
            dev.hotkey(["ctrl", "v"])
            time.sleep(0.16)
            if keeper:
                try:
                    keeper.wait(timeout=1.5)
                except Exception:
                    pass
    elif act == "probe":
        pass
    else:
        return {"error": f"Desteklenmeyen uinput işlemi: {act}"}

    return {
        "ok": True,
        "driver": "linux-uinput-dual",
        "action": act,
        "nx": round(nx, 1) if nx is not None else None,
        "ny": round(ny, 1) if ny is not None else None,
        "resolvedX": rx,
        "resolvedY": ry,
    }


def run_with_pyautogui(d):
    import pyautogui
    pyautogui.FAILSAFE = True
    act = d["action"]
    sw, sh = pyautogui.size()
    nx, ny, x, y = resolve_norm_coords(d, sw, sh)
    if act == "get_screen_info":
        mx, my = pyautogui.position()
        return {"ok": True, "width": sw, "height": sh, "mouseX": mx, "mouseY": my}
    if act == "click":
        pyautogui.click(x=x, y=y)
    elif act == "double_click":
        pyautogui.doubleClick(x=x, y=y)
    elif act == "right_click":
        pyautogui.rightClick(x=x, y=y)
    elif act == "move":
        pyautogui.moveTo(x, y, duration=0.12)
    elif act == "scroll":
        pyautogui.scroll(int(d.get("amount", -8)))
    elif act == "scroll_page":
        direction = str(d.get("direction", "down")).lower()
        if direction == "bottom":
            pyautogui.press("end")
        elif direction == "top":
            pyautogui.press("home")
        elif direction == "up":
            pyautogui.scroll(8); pyautogui.press("pageup")
        else:
            pyautogui.scroll(-8); pyautogui.press("pagedown")
    elif act == "fullscreen_video":
        pyautogui.press("f")
    elif act == "maximize_window":
        pyautogui.hotkey("win", "up")
    elif act == "press_key":
        pyautogui.press(str(d.get("key", "space")))
    elif act == "hotkey":
        pyautogui.hotkey(*list(d.get("keys") or []))
    elif act == "type_text":
        txt = str(d.get("text", ""))
        keeper = None if d.get("clipboardReady") else put_clipboard_briefly(txt)
        pyautogui.hotkey("ctrl", "v")
        if keeper:
            try:
                keeper.wait(timeout=1.5)
            except Exception:
                pass
    else:
        return {"error": f"Desteklenmeyen işlem: {act}"}
    return {"ok": True, "driver": "pyautogui", "action": act, "resolvedX": x, "resolvedY": y}


def run_daemon():
    dev = DualUInputController(init_wait=0.35)
    sys.stdout.write(json.dumps({"ready": True, "driver": "linux-uinput-dual"}) + "\n")
    sys.stdout.flush()
    try:
        for line in sys.stdin:
            line = line.strip()
            if not line:
                continue
            try:
                req = json.loads(line)
                if req.get("action") == "quit":
                    sys.stdout.write(json.dumps({"ok": True, "quit": True}) + "\n")
                    sys.stdout.flush()
                    break
                res = execute_action(dev, req)
            except Exception as err:
                res = {"error": f"uinput daemon hatası: {err}"}
            sys.stdout.write(json.dumps(res) + "\n")
            sys.stdout.flush()
    finally:
        dev.close()


def main():
    if len(sys.argv) >= 2 and sys.argv[1] == "--daemon":
        run_daemon()
        return

    d = json.loads(sys.argv[1])
    if d.get("action") == "get_screen_info":
        try:
            print(json.dumps(run_with_pyautogui(d)))
            return
        except Exception:
            print(json.dumps({"ok": True, "width": 1920, "height": 1080}))
            return

    if os.path.exists("/dev/uinput") and os.access("/dev/uinput", os.W_OK):
        dev = None
        try:
            dev = DualUInputController(init_wait=0.35)
            print(json.dumps(execute_action(dev, d)))
            return
        except Exception as err:
            try:
                res = run_with_pyautogui(d)
                res["uinputFallbackReason"] = str(err)
                print(json.dumps(res))
                return
            except Exception as err2:
                print(json.dumps({"error": f"Giriş hatası: {err} / {err2}"}))
                return
        finally:
            if dev:
                dev.close()

    try:
        print(json.dumps(run_with_pyautogui(d)))
    except Exception as err:
        print(json.dumps({"error": f"Giriş hatası: {err}"}))


if __name__ == "__main__":
    main()
