"""Tasyc PC Kamera: standalone desktop camera viewer with OBS Virtual Camera output."""

from __future__ import annotations

import io
import os
import threading
import time
import tkinter as tk
import urllib.request
from pathlib import Path
from tkinter import messagebox

from PIL import Image, ImageTk

from app.config import BASE_DIR
from app.obs_virtual_cam import ObsVirtualCamera, is_obs_virtual_cam_installed

STREAM_URL = "http://127.0.0.1:8765/camera.mjpeg"
SNAPSHOT_URL = "http://127.0.0.1:8765/api/v1/camera/snapshot"
CAPTURES_DIR = BASE_DIR / "captures"


class TasycCameraWindow:
    def __init__(self, root: tk.Tk) -> None:
        self.root = root
        self.root.title("Tasyc • PC Kamera")
        self.root.configure(bg="#080D19")
        self.root.geometry("820x600")
        self.root.minsize(640, 460)

        self.running = True
        self.require_active_file = (BASE_DIR / ".active_phone.json").exists()
        self.mirror = False
        self.rotation = 0
        self.photo_ref: ImageTk.PhotoImage | None = None
        self.latest_pil: Image.Image | None = None

        self.vcam_available = is_obs_virtual_cam_installed()
        self.vcam_enabled = self.vcam_available
        self.vcam: ObsVirtualCamera | None = None
        if self.vcam_enabled:
            try:
                self.vcam = ObsVirtualCamera(width=1280, height=720, fps=30)
                self.vcam.start()
            except Exception:
                self.vcam = None
                self.vcam_enabled = False

        # Top status bar
        top = tk.Frame(root, bg="#0D1627", pady=8, padx=12)
        top.pack(fill=tk.X)

        tk.Label(
            top,
            text="TASYC • PC KAMERA",
            bg="#0D1627",
            fg="#00D4FF",
            font=("Segoe UI", 11, "bold"),
        ).pack(side=tk.LEFT)

        self.status_var = tk.StringVar(value="Telefon kamerası bekleniyor...")
        tk.Label(
            top,
            textvariable=self.status_var,
            bg="#0D1627",
            fg="#94A3B8",
            font=("Segoe UI", 9),
        ).pack(side=tk.RIGHT)

        # Video canvas
        self.canvas_frame = tk.Frame(root, bg="#050912", highlightbackground="#1B3047", highlightthickness=1)
        self.canvas_frame.pack(fill=tk.BOTH, expand=True, padx=12, pady=10)

        self.video_label = tk.Label(
            self.canvas_frame,
            bg="#050912",
            fg="#64748B",
            text="Telefonda 'PC Kamerası -> Kamerayı Başlat' butonuna dokunun.",
            font=("Segoe UI", 11),
        )
        self.video_label.pack(fill=tk.BOTH, expand=True)

        # Bottom controls bar
        bar = tk.Frame(root, bg="#0D1627", pady=10, padx=12)
        bar.pack(fill=tk.X)

        self.vcam_btn_var = tk.StringVar(
            value="Sanal Kamera: AÇIK (OBS)" if self.vcam_enabled else (
                "Sanal Kamera: KAPALI" if self.vcam_available else "Sanal Kamera Yok"
            )
        )
        self.vcam_btn = tk.Button(
            bar,
            textvariable=self.vcam_btn_var,
            command=self._toggle_vcam,
            bg="#059669" if self.vcam_enabled else "#1E293B",
            fg="#FFFFFF",
            activebackground="#10B981",
            relief=tk.FLAT,
            font=("Segoe UI", 9, "bold"),
            padx=12,
            pady=6,
            state=tk.NORMAL if self.vcam_available else tk.DISABLED,
        )
        self.vcam_btn.pack(side=tk.LEFT, padx=(0, 8))

        controls = [
            ("Fotoğraf Çek", self._take_snapshot, "#2563EB"),
            ("Aynala", self._toggle_mirror, "#111D30"),
            ("Döndür 90°", self._rotate, "#111D30"),
            ("Klasör", self._open_captures, "#111D30"),
        ]
        for label, cmd, color in controls:
            tk.Button(
                bar,
                text=label,
                command=cmd,
                bg=color,
                fg="#E8EEF7",
                activebackground="#16A6D8",
                relief=tk.FLAT,
                font=("Segoe UI", 9, "bold"),
                padx=12,
                pady=6,
            ).pack(side=tk.LEFT, padx=4)

        self.root.protocol("WM_DELETE_WINDOW", self._on_close)
        threading.Thread(target=self._stream_loop, daemon=True).start()
        threading.Thread(target=self._watch_disconnect_loop, daemon=True).start()

    def _toggle_vcam(self) -> None:
        if not self.vcam_available:
            return
        if self.vcam_enabled:
            self.vcam_enabled = False
            if self.vcam:
                self.vcam.stop()
                self.vcam = None
            self.vcam_btn_var.set("Sanal Kamera: KAPALI")
            self.vcam_btn.configure(bg="#1E293B")
        else:
            try:
                self.vcam = ObsVirtualCamera(width=1280, height=720, fps=30)
                self.vcam.start()
                self.vcam_enabled = True
                self.vcam_btn_var.set("Sanal Kamera: AÇIK (OBS)")
                self.vcam_btn.configure(bg="#059669")
            except Exception as exc:
                messagebox.showerror("Sanal Kamera Hatası", str(exc))

    def _toggle_mirror(self) -> None:
        self.mirror = not self.mirror

    def _rotate(self) -> None:
        self.rotation = (self.rotation + 90) % 360

    def _take_snapshot(self) -> None:
        def _run() -> None:
            try:
                req = urllib.request.Request(SNAPSHOT_URL, method="POST", data=b"")
                with urllib.request.urlopen(req, timeout=5) as resp:
                    if resp.status == 200:
                        self.root.after(0, lambda: self.status_var.set("Fotoğraf kaydedildi!"))
            except Exception as exc:
                self.root.after(0, lambda: self.status_var.set(f"Fotoğraf hatası: {exc}"))

        threading.Thread(target=_run, daemon=True).start()

    def _open_captures(self) -> None:
        CAPTURES_DIR.mkdir(parents=True, exist_ok=True)
        import platform as _plat, shutil as _shutil, subprocess as _sp
        if _plat.system() == "Windows":
            os.startfile(str(CAPTURES_DIR))
        elif _shutil.which("xdg-open"):
            _sp.Popen(["xdg-open", str(CAPTURES_DIR)])

    def _watch_disconnect_loop(self) -> None:
        active_file = BASE_DIR / ".active_phone.json"
        while self.running:
            if self.require_active_file and not active_file.exists():
                self.root.after(0, self._on_close)
                break
            time.sleep(0.5)

    def _stream_loop(self) -> None:
        while self.running:
            try:
                with urllib.request.urlopen(STREAM_URL, timeout=10) as resp:
                    buf = bytearray()
                    self.root.after(0, lambda: self.status_var.set(
                        "Canlı • OBS Virtual Camera aktif" if self.vcam_enabled else "Canlı"
                    ))
                    while self.running:
                        chunk = resp.read(16384)
                        if not chunk:
                            break
                        buf.extend(chunk)
                        start = buf.find(b"\xff\xd8")
                        end = buf.find(b"\xff\xd9", start + 2) if start != -1 else -1
                        if start != -1 and end != -1:
                            jpg = bytes(buf[start : end + 2])
                            del buf[: end + 2]
                            self._handle_frame(jpg)
            except Exception:
                self.root.after(0, lambda: self.status_var.set("Telefon kamerası bekleniyor..."))
                time.sleep(1.0)

    def _handle_frame(self, jpg: bytes) -> None:
        try:
            img = Image.open(io.BytesIO(jpg)).convert("RGB")
            if self.mirror:
                img = img.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
            if self.rotation:
                img = img.rotate(-self.rotation, expand=True)

            if self.vcam_enabled and self.vcam is not None:
                self.vcam.send_pil_image(img)

            self.latest_pil = img
            self.root.after(0, self._render_preview)
        except Exception:
            pass

    def _render_preview(self) -> None:
        if not self.running or self.latest_pil is None:
            return
        w = max(320, self.video_label.winfo_width())
        h = max(240, self.video_label.winfo_height())
        preview = self.latest_pil.copy()
        preview.thumbnail((w, h), Image.Resampling.BILINEAR)
        self.photo_ref = ImageTk.PhotoImage(preview)
        self.video_label.configure(image=self.photo_ref, text="")

    def _on_close(self) -> None:
        self.running = False
        if self.vcam is not None:
            self.vcam.stop()
            self.vcam = None
        try:
            self.root.destroy()
        except Exception:
            pass


if __name__ == "__main__":
    app_root = tk.Tk()
    TasycCameraWindow(app_root)
    app_root.mainloop()
