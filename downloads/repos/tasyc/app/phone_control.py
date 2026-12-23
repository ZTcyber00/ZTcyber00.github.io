from __future__ import annotations

import io
import os
import re
import subprocess
from datetime import datetime
from pathlib import Path
from typing import Any

from PIL import Image

from app.config import BASE_DIR

UPLOAD_STAGING_DIR = BASE_DIR / "captures" / ".phone_uploads"
CAPTURES_DIR = Path.home() / "Downloads" / "Tasyc_Captures"

KEY_MAP: dict[str, int] = {
    "home": 3,
    "back": 4,
    "recents": 187,
    "vol_up": 24,
    "vol_down": 25,
    "power": 26,
}


def _find_adb() -> str:
    local_app = os.environ.get("LOCALAPPDATA", "")
    candidate = Path(local_app) / "Android" / "Sdk" / "platform-tools" / "adb.exe"
    if candidate.exists():
        return str(candidate)
    return "adb"


def _run_adb(args: list[str], target: str | None = None, timeout: int = 8) -> subprocess.CompletedProcess[bytes]:
    adb = _find_adb()
    cmd = [adb]
    if target:
        cmd.extend(["-s", target])
    cmd.extend(args)
    return subprocess.run(cmd, capture_output=True, timeout=timeout)


def list_adb_devices() -> list[dict[str, str]]:
    res = _run_adb(["devices", "-l"], timeout=5)
    lines = res.stdout.decode("utf-8", errors="replace").splitlines()[1:]
    devices: list[dict[str, str]] = []
    for line in lines:
        line = line.strip()
        if not line:
            continue
        parts = line.split()
        if len(parts) >= 2 and parts[1] == "device":
            serial = parts[0]
            mode = "wireless" if ":" in serial else "usb"
            model_match = re.search(r"model:(\S+)", line)
            devices.append(
                {
                    "serial": serial,
                    "mode": mode,
                    "model": model_match.group(1) if model_match else serial,
                }
            )
    # Prefer wired USB over wireless when cable is connected
    devices.sort(key=lambda d: 0 if d["mode"] == "usb" else 1)
    return devices


def resolve_active_adb_serial(target: str | None = None) -> str | None:
    if target:
        return target
    devices = list_adb_devices()
    active_file = BASE_DIR / ".active_phone.json"
    if active_file.exists():
        try:
            import json
            active = json.loads(active_file.read_text(encoding="utf-8"))
            if active.get("is_usb"):
                usb = next((d["serial"] for d in devices if d["mode"] == "usb"), None)
                if usb:
                    return usb
            elif active.get("ip"):
                ep = f"{active['ip']}:5555"
                if any(d["serial"] == ep for d in devices):
                    return ep
        except Exception:
            pass
    return devices[0]["serial"] if devices else None


def save_phone_screenshot_png(target: str | None = None) -> Path:
    serial = resolve_active_adb_serial(target)
    if not serial:
        raise RuntimeError("Bağlı ADB cihazı bulunamadı.")
    res = _run_adb(["exec-out", "screencap", "-p"], target=serial, timeout=10)
    if res.returncode != 0 or not res.stdout.startswith(b"\x89PNG"):
        raise RuntimeError("Ekran görüntüsü alınamadı.")
    CAPTURES_DIR.mkdir(parents=True, exist_ok=True)
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    out_path = CAPTURES_DIR / f"shot_{ts}.png"
    out_path.write_bytes(res.stdout)
    return out_path


def get_phone_screen_size(target: str | None = None) -> tuple[int, int]:
    res = _run_adb(["shell", "wm", "size"], target=target, timeout=4)
    text = res.stdout.decode("utf-8", errors="replace")
    m = re.search(r"(\d+)x(\d+)", text)
    if m:
        return int(m.group(1)), int(m.group(2))
    return 720, 1600


def capture_phone_screen_pil(target: str | None = None, max_width: int = 480) -> Image.Image:
    """Capture phone screen using fast uncompressed raw screencap, falling back to PNG."""
    raw_res = _run_adb(["exec-out", "screencap"], target=target, timeout=6)
    data = raw_res.stdout
    if raw_res.returncode == 0 and len(data) > 16:
        import struct
        w, h, fmt = struct.unpack("<III", data[:12])
        expected = 12 + (w * h * 4)
        if w > 0 and h > 0 and fmt == 1 and len(data) >= expected:
            img = Image.frombuffer("RGBA", (w, h), data[12:expected], "raw", "RGBA", 0, 1).convert("RGB")
            if img.width > max_width:
                ratio = max_width / float(img.width)
                img = img.resize((max_width, max(1, int(img.height * ratio))), Image.Resampling.BILINEAR)
            return img

    res = _run_adb(["exec-out", "screencap", "-p"], target=target, timeout=8)
    if res.returncode != 0 or not res.stdout:
        raise RuntimeError("Telefon ekranı alınamadı (ADB bağlantısını kontrol edin).")
    with Image.open(io.BytesIO(res.stdout)) as img:
        rgb = img.convert("RGB")
        if rgb.width > max_width:
            ratio = max_width / float(rgb.width)
            rgb = rgb.resize((max_width, max(1, int(rgb.height * ratio))), Image.Resampling.BILINEAR)
        return rgb


def capture_phone_screen_jpeg(target: str | None = None, max_width: int = 480, quality: int = 65) -> bytes:
    rgb = capture_phone_screen_pil(target=target, max_width=max_width)
    buf = io.BytesIO()
    rgb.save(buf, format="JPEG", quality=quality, optimize=True)
    return buf.getvalue()


def send_phone_tap(x: int, y: int, target: str | None = None) -> None:
    _run_adb(["shell", "input", "tap", str(x), str(y)], target=target, timeout=4)


def send_phone_swipe(x1: int, y1: int, x2: int, y2: int, duration_ms: int = 200, target: str | None = None) -> None:
    _run_adb(["shell", "input", "swipe", str(x1), str(y1), str(x2), str(y2), str(duration_ms)], target=target, timeout=5)


def send_phone_key(key_name: str, target: str | None = None) -> None:
    code = KEY_MAP.get(key_name)
    if code is None:
        raise ValueError(f"Desteklenmeyen tuş: {key_name}")
    _run_adb(["shell", "input", "keyevent", str(code)], target=target, timeout=4)


def send_phone_text(text: str, target: str | None = None) -> None:
    safe = text.replace(" ", "%s").replace("'", "").replace('"', "")
    if safe:
        _run_adb(["shell", "input", "text", safe], target=target, timeout=5)


def enable_wireless_adb(usb_serial: str | None = None) -> dict[str, Any]:
    """Enable ADB over TCP/IP 5555 on USB device and connect wirelessly."""
    devices = list_adb_devices()
    usb_dev = next((d for d in devices if d["serial"] == usb_serial or d["mode"] == "usb"), None)
    if not usb_dev:
        raise RuntimeError("Kablosuz ADB başlatmak için önce USB ile bağlı cihaz gerekir.")
    serial = usb_dev["serial"]
    ip_res = _run_adb(["shell", "ip", "-f", "inet", "addr", "show", "wlan0"], target=serial, timeout=4)
    ip_text = ip_res.stdout.decode("utf-8", errors="replace")
    m = re.search(r"inet\s+(\d+\.\d+\.\d+\.\d+)", ip_text)
    if not m:
        raise RuntimeError("Telefonun Wi-Fi IP adresi alınamadı.")
    phone_ip = m.group(1)
    _run_adb(["tcpip", "5555"], target=serial, timeout=5)
    conn = _run_adb(["connect", f"{phone_ip}:5555"], timeout=6)
    return {"ip": phone_ip, "output": conn.stdout.decode("utf-8", errors="replace").strip()}


def connect_wireless_adb(ip: str) -> str:
    clean_ip = ip.strip()
    if not re.match(r"^\d+\.\d+\.\d+\.\d+(:\d+)?$", clean_ip):
        raise ValueError("Geçersiz IP adresi.")
    endpoint = clean_ip if ":" in clean_ip else f"{clean_ip}:5555"
    res = _run_adb(["connect", endpoint], timeout=6)
    return res.stdout.decode("utf-8", errors="replace").strip()


def push_file_to_phone(filename: str, data: bytes, target: str | None = None) -> str:
    if not filename:
        raise ValueError("Dosya adı boş olamaz.")
    safe_name = re.sub(r"[^A-Za-z0-9._-]", "_", Path(filename).name)
    UPLOAD_STAGING_DIR.mkdir(parents=True, exist_ok=True)
    local_file = UPLOAD_STAGING_DIR / safe_name
    local_file.write_bytes(data)
    remote_path = f"/sdcard/Download/{safe_name}"
    res = _run_adb(["push", str(local_file), remote_path], target=target, timeout=20)
    local_file.unlink(missing_ok=True)
    if res.returncode != 0:
        raise RuntimeError(res.stderr.decode("utf-8", errors="replace").strip() or "Dosya gönderilemedi")
    return remote_path
