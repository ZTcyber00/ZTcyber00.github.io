from __future__ import annotations

import io
import mss
from PIL import Image


def capture_screen_jpeg(monitor_index: int = 1, max_width: int = 960, quality: int = 60) -> bytes:
    """Capture the requested monitor and return a downscaled JPEG frame."""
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
