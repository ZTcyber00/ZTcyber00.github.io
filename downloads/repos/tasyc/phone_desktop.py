"""Tasyc Tel Kontrol launcher: uses 60 FPS scrcpy engine when available, with pure-Python fallback."""

from __future__ import annotations

import argparse
import json
import math
import os
import shutil
import subprocess
import threading
import tkinter as tk
from datetime import datetime
from pathlib import Path
from tkinter import messagebox

from PIL import ImageTk

from app.config import BASE_DIR
from app.phone_control import (
    CAPTURES_DIR,
    capture_phone_screen_pil,
    connect_wireless_adb,
    enable_wireless_adb,
    get_phone_screen_size,
    list_adb_devices,
    save_phone_screenshot_png,
    send_phone_key,
    send_phone_swipe,
    send_phone_tap,
    send_phone_text,
)


def _find_scrcpy() -> str | None:
    import platform
    if platform.system() == "Windows":
        bundled = Path(__file__).resolve().parent / "bin" / "scrcpy" / "scrcpy.exe"
        if bundled.exists():
            return str(bundled)
    in_path = shutil.which("scrcpy")
    if in_path:
        return in_path
    if platform.system() == "Windows":
        downloads = Path(os.environ.get("USERPROFILE", "")) / "Downloads"
        if downloads.exists():
            matches = list(downloads.glob("scrcpy*/**/scrcpy.exe")) + list(downloads.glob("scrcpy*/scrcpy.exe"))
            if matches:
                return str(matches[0])
    return None


def _load_active_phone() -> dict | None:
    active_file = BASE_DIR / ".active_phone.json"
    if not active_file.exists():
        return None
    try:
        return json.loads(active_file.read_text(encoding="utf-8"))
    except Exception:
        return None


def _run_scrcpy_watched(cmd: list[str], require_active_file: bool) -> None:
    """Runs scrcpy and terminates it immediately if the phone disconnects from Tasyc."""
    active_file = BASE_DIR / ".active_phone.json"
    proc = subprocess.Popen(cmd)
    try:
        while proc.poll() is None:
            if require_active_file and not active_file.exists():
                proc.terminate()
                break
            threading.Event().wait(0.4)
    finally:
        if proc.poll() is None:
            proc.terminate()


def launch_fast_scrcpy_if_available(
    turn_screen_off: bool = False,
    record: bool = False,
) -> bool:
    scrcpy_exe = _find_scrcpy()
    if not scrcpy_exe:
        return False

    extra_args: list[str] = []
    if turn_screen_off:
        extra_args.append("--turn-screen-off")
    if record:
        CAPTURES_DIR.mkdir(parents=True, exist_ok=True)
        ts = datetime.now().strftime("%Y%m%d_%H%M%S")
        extra_args.append(f"--record={CAPTURES_DIR / f'rec_{ts}.mp4'}")

    active = _load_active_phone()
    devices = list_adb_devices()
    usb_dev = next((d for d in devices if d["mode"] == "usb"), None)

    # Always prefer wired USB when a cable is plugged in
    if usb_dev:
        title_model = active.get("model", usb_dev["model"]) if active else usb_dev["model"]
        _run_scrcpy_watched(
            [
                scrcpy_exe, "-s", usb_dev["serial"],
                "--window-title", f"Tasyc • {title_model} (Kablolu USB)",
                *extra_args,
            ],
            require_active_file=bool(active),
        )
        return True

    if active and active.get("ip"):
        target_ep = f"{active['ip']}:5555"
        out = connect_wireless_adb(active["ip"])
        devices = list_adb_devices()
        if any(d["serial"] == target_ep for d in devices):
            _run_scrcpy_watched(
                [
                    scrcpy_exe, "-s", target_ep,
                    "--window-title", f"Tasyc • {active.get('model', 'Telefon')} (Kablosuz Wi-Fi)",
                    *extra_args,
                ],
                require_active_file=True,
            )
            return True
        else:
            root = tk.Tk()
            root.withdraw()
            messagebox.showwarning(
                "Kablosuz ADB Hazır Değil",
                f"Bağlı telefon ({active.get('model')}) IP: {active['ip']}\n"
                f"Bu telefonda kablosuz ADB (5555) açık değil:\n{out}\n\n"
                "Çözüm: Telefonu bir kez USB ile bağlayıp 'adb tcpip 5555' açın.",
            )
            root.destroy()
            return True

    if not devices:
        return False
    preferred = devices[0]
    cmd = [
        scrcpy_exe,
        "-s",
        preferred["serial"],
        "--window-title",
        f"Tasyc • Tel Kontrol ({'Kablolu USB' if preferred['mode'] == 'usb' else 'Kablosuz Wi-Fi'})",
        *extra_args,
    ]
    _run_scrcpy_watched(cmd, require_active_file=False)
    return True


class TasycPhoneWindow:
    def __init__(self, root: tk.Tk) -> None:
        self.root = root
        self.root.title("Tasyc • Tel Kontrol")
        self.root.configure(bg="#080D19")
        self.root.resizable(False, False)

        self.running = True
        self.require_active_file = (BASE_DIR / ".active_phone.json").exists()
        self.target_serial: str | None = None
        self.phone_w = 720
        self.phone_h = 1600
        self.disp_w = 360
        self.disp_h = 800
        self.down_pos: tuple[int, int] | None = None
        self.photo_ref: ImageTk.PhotoImage | None = None

        self.status_var = tk.StringVar(value="Cihaz aranıyor...")
        self.status_label = tk.Label(
            root,
            textvariable=self.status_var,
            bg="#0D1627",
            fg="#38BDF8",
            font=("Segoe UI", 9, "bold"),
            pady=6,
        )
        self.status_label.pack(fill=tk.X)

        self.canvas = tk.Canvas(
            root,
            width=self.disp_w,
            height=self.disp_h,
            bg="#050912",
            highlightthickness=1,
            highlightbackground="#1B3047",
            cursor="arrow",
        )
        self.canvas.pack(padx=8, pady=6)
        self.img_item = self.canvas.create_image(0, 0, anchor=tk.NW)

        self.canvas.bind("<ButtonPress-1>", self._on_mouse_down)
        self.canvas.bind("<ButtonRelease-1>", self._on_mouse_up)
        self.canvas.bind("<Button-3>", lambda _e: self._async(lambda: send_phone_key("back", self.target_serial)))
        self.canvas.bind("<Button-2>", lambda _e: self._async(lambda: send_phone_key("home", self.target_serial)))
        self.canvas.bind("<MouseWheel>", self._on_scroll)
        self.root.bind("<Key>", self._on_key)

        bar = tk.Frame(root, bg="#0D1627", pady=6)
        bar.pack(fill=tk.X, padx=8, pady=(0, 8))

        buttons = [
            ("◀ Geri", lambda: self._async(lambda: send_phone_key("back", self.target_serial))),
            ("⌂ Ana", lambda: self._async(lambda: send_phone_key("home", self.target_serial))),
            ("▢ Son", lambda: self._async(lambda: send_phone_key("recents", self.target_serial))),
            ("Ses -", lambda: self._async(lambda: send_phone_key("vol_down", self.target_serial))),
            ("Ses +", lambda: self._async(lambda: send_phone_key("vol_up", self.target_serial))),
            ("📷", self._take_screenshot),
            ("Wi-Fi", self._enable_wireless),
        ]
        for label, cmd in buttons:
            tk.Button(
                bar,
                text=label,
                command=cmd,
                bg="#111D30",
                fg="#E8EEF7",
                activebackground="#16A6D8",
                relief=tk.FLAT,
                font=("Segoe UI", 9, "bold"),
                padx=8,
                pady=4,
            ).pack(side=tk.LEFT, expand=True, fill=tk.X, padx=2)

        self.root.protocol("WM_DELETE_WINDOW", self._on_close)
        threading.Thread(target=self._stream_loop, daemon=True).start()

    def _async(self, fn) -> None:
        threading.Thread(target=fn, daemon=True).start()

    def _map_coords(self, cx: int, cy: int) -> tuple[int, int]:
        x = max(0, min(self.phone_w, int((cx / self.disp_w) * self.phone_w)))
        y = max(0, min(self.phone_h, int((cy / self.disp_h) * self.phone_h)))
        return x, y

    def _on_mouse_down(self, event: tk.Event) -> None:
        self.down_pos = self._map_coords(event.x, event.y)

    def _on_mouse_up(self, event: tk.Event) -> None:
        if not self.down_pos:
            return
        x1, y1 = self.down_pos
        x2, y2 = self._map_coords(event.x, event.y)
        self.down_pos = None
        if math.hypot(x2 - x1, y2 - y1) < 18:
            self._async(lambda: send_phone_tap(x2, y2, self.target_serial))
        else:
            self._async(lambda: send_phone_swipe(x1, y1, x2, y2, 180, self.target_serial))

    def _on_scroll(self, event: tk.Event) -> None:
        cx, cy = self.phone_w // 2, self.phone_h // 2
        dy = 350 if event.delta > 0 else -350
        self._async(lambda: send_phone_swipe(cx, cy, cx, cy + dy, 160, self.target_serial))

    def _on_key(self, event: tk.Event) -> None:
        if event.keysym == "BackSpace":
            self._async(lambda: send_phone_key("back", self.target_serial))
        elif event.char and event.char.isprintable():
            ch = event.char
            self._async(lambda: send_phone_text(ch, self.target_serial))

    def _take_screenshot(self) -> None:
        def _run() -> None:
            try:
                path = save_phone_screenshot_png(self.target_serial)
                self.root.after(0, lambda: messagebox.showinfo("Ekran Görüntüsü", f"Kaydedildi:\n{path}"))
            except Exception as exc:
                self.root.after(0, lambda: messagebox.showerror("Hata", str(exc)))

        self._async(_run)

    def _enable_wireless(self) -> None:
        def _run() -> None:
            try:
                res = enable_wireless_adb(self.target_serial)
                self.root.after(0, lambda: messagebox.showinfo("Kablosuz ADB", f"Hazır: {res['ip']}:5555\n{res['output']}"))
            except Exception as exc:
                self.root.after(0, lambda: messagebox.showerror("Hata", str(exc)))

        self._async(_run)

    def _stream_loop(self) -> None:
        active_file = BASE_DIR / ".active_phone.json"
        while self.running:
            if self.require_active_file and not active_file.exists():
                self.root.after(0, self._on_close)
                break
            try:
                devices = list_adb_devices()
                if not devices:
                    self.target_serial = None
                    self.root.after(0, lambda: self.status_var.set("Cihaz bağlı değil (USB veya Wi-Fi bekleniyor)"))
                    threading.Event().wait(1.0)
                    continue

                dev = devices[0]
                if dev["serial"] != self.target_serial:
                    self.target_serial = dev["serial"]
                    self.phone_w, self.phone_h = get_phone_screen_size(self.target_serial)
                    self.disp_h = max(480, int(self.disp_w * (self.phone_h / max(1, self.phone_w))))
                    self.root.after(0, lambda: self.canvas.config(width=self.disp_w, height=self.disp_h))

                mode_label = "KABLOLU (USB)" if dev["mode"] == "usb" else "KABLOSUZ (Wi-Fi)"
                self.root.after(0, lambda m=mode_label, mdl=dev["model"]: self.status_var.set(f"{mdl} • {m}"))

                pil_img = capture_phone_screen_pil(target=self.target_serial, max_width=self.disp_w)
                if pil_img.size != (self.disp_w, self.disp_h):
                    pil_img = pil_img.resize((self.disp_w, self.disp_h))
                self.root.after(0, lambda im=pil_img: self._update_canvas(im))
            except Exception:
                threading.Event().wait(0.4)

    def _update_canvas(self, pil_img) -> None:
        if not self.running:
            return
        self.photo_ref = ImageTk.PhotoImage(pil_img)
        self.canvas.itemconfig(self.img_item, image=self.photo_ref)

    def _on_close(self) -> None:
        self.running = False
        self.root.destroy()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Tasyc Tel Kontrol")
    parser.add_argument("--turn-screen-off", action="store_true")
    parser.add_argument("--record", action="store_true")
    args = parser.parse_args()

    if not launch_fast_scrcpy_if_available(
        turn_screen_off=args.turn_screen_off,
        record=args.record,
    ):
        app_root = tk.Tk()
        TasycPhoneWindow(app_root)
        app_root.mainloop()
