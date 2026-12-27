from __future__ import annotations

import io
import os
import platform
import struct
import subprocess
import threading
import time
from pathlib import Path

import mss
from PIL import Image, ImageDraw

IS_WAYLAND = (
    platform.system() == "Linux"
    and (os.environ.get("XDG_SESSION_TYPE", "").lower() == "wayland" or bool(os.environ.get("WAYLAND_DISPLAY")))
)
HELPER_SCRIPT = Path(__file__).resolve().parent / "wayland_screencast.py"


def _make_status_jpeg(title: str, subtitle: str, width: int = 960, height: int = 540) -> bytes:
    img = Image.new("RGB", (width, height), (8, 13, 25))
    draw = ImageDraw.Draw(img)
    draw.rectangle([28, 28, width - 28, height - 28], outline=(27, 48, 71), width=2)
    draw.text((64, height // 2 - 36), title, fill=(56, 189, 248))
    draw.text((64, height // 2 + 4), subtitle, fill=(148, 163, 184))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=75)
    return buf.getvalue()


class _WaylandScreenBroker:
    """Manages the PipeWire/Portal screen caster subprocess on Linux Wayland."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._proc: subprocess.Popen[bytes] | None = None
        self._latest_frame: bytes | None = None
        self._last_frame_at: float = 0.0
        self._last_access_at: float = 0.0
        self._started_at: float = 0.0
        self._error: str = ""
        self._waiting_frame = _make_status_jpeg(
            "TASYC • Wayland Ekran Paylasimi",
            "PC ekraninda acilan 'Ekran Paylas' onay penceresini kabul edin (bir kerelik).",
        )

    def _ensure_running(self) -> None:
        with self._lock:
            self._last_access_at = time.monotonic()
            if self._proc is not None and self._proc.poll() is None:
                return
            self._error = ""
            self._started_at = time.monotonic()
            self._proc = subprocess.Popen(
                ["/usr/bin/python3", str(HELPER_SCRIPT)],
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
            )
            proc = self._proc
            threading.Thread(target=self._read_loop, args=(proc,), daemon=True).start()
            threading.Thread(target=self._stderr_loop, args=(proc,), daemon=True).start()
            threading.Thread(target=self._idle_watchdog, args=(proc,), daemon=True).start()

    def _read_exact(self, stream, n: int) -> bytes | None:
        buf = bytearray()
        while len(buf) < n:
            chunk = stream.read(n - len(buf))
            if not chunk:
                return None
            buf.extend(chunk)
        return bytes(buf)

    def _read_loop(self, proc: subprocess.Popen[bytes]) -> None:
        stdout = proc.stdout
        if stdout is None:
            return
        try:
            while proc.poll() is None:
                hdr = self._read_exact(stdout, 4)
                if not hdr:
                    break
                size = struct.unpack(">I", hdr)[0]
                if size <= 0 or size > 10_000_000:
                    break
                frame = self._read_exact(stdout, size)
                if not frame:
                    break
                with self._lock:
                    self._latest_frame = frame
                    self._last_frame_at = time.monotonic()
        except Exception:
            pass

    def _stderr_loop(self, proc: subprocess.Popen[bytes]) -> None:
        stderr = proc.stderr
        if stderr is None:
            return
        try:
            for raw in stderr:
                line = raw.decode("utf-8", errors="replace").strip()
                if "rejected" in line.lower() or "error" in line.lower() or "fatal" in line.lower():
                    with self._lock:
                        self._error = line
        except Exception:
            pass

    def _idle_watchdog(self, proc: subprocess.Popen[bytes]) -> None:
        while proc.poll() is None:
            time.sleep(2.0)
            with self._lock:
                idle = time.monotonic() - self._last_access_at
            if idle > 20.0:
                try:
                    proc.terminate()
                except Exception:
                    pass
                break

    def get_frame(self) -> bytes:
        self._ensure_running()
        with self._lock:
            if self._latest_frame and (time.monotonic() - self._last_frame_at) < 5.0:
                return self._latest_frame
            err = self._error
        if err:
            return _make_status_jpeg("TASYC • Ekran Paylasimi Bekleniyor", err[:90])
        return self._waiting_frame


_wayland_broker = _WaylandScreenBroker() if IS_WAYLAND else None


def capture_screen_jpeg(monitor_index: int = 1, max_width: int = 960, quality: int = 60) -> bytes:
    """Capture the requested monitor and return a downscaled JPEG frame (Windows/X11/Wayland)."""
    if _wayland_broker is not None:
        return _wayland_broker.get_frame()

    with mss.mss() as sct:
        monitors = sct.monitors
        if monitor_index < 1 or monitor_index >= len(monitors):
            monitor_index = 1
        raw = sct.grab(monitors[monitor_index])
        img = Image.frombytes("RGB", raw.size, raw.bgra, "raw", "BGRX")

    if img.width > max_width:
        ratio = max_width / float(img.width)
        new_height = max(1, int(img.height * ratio))
        img = img.resize((max_width, new_height), Image.Resampling.BILINEAR)

    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=quality, optimize=True)
    return buf.getvalue()
