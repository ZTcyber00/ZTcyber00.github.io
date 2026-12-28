"""Pure-Python Windows OBS Virtual Camera writer using shared memory (OBSVirtualCamVideo).

Works with OBS Studio's installed Virtual Camera DirectShow driver without needing
OBS Studio open or compiled C++ wheels (compatible with Python 3.15 + NumPy).
"""

from __future__ import annotations

import mmap
import platform
import struct
import time
from typing import Optional

if platform.system() == "Windows":
    import winreg
else:
    winreg = None

import numpy as np
from PIL import Image

OBS_VCAM_CLSID = r"CLSID\{A3FCE0F5-3493-419F-958A-ABA1250EC20B}"
SHM_NAME = "OBSVirtualCamVideo"
HEADER_SIZE = 96       # ALIGN_SIZE(sizeof(queue_header)=80, 32)
FRAME_HEADER_SIZE = 32 # ALIGN_SIZE(sizeof(uint64_t)=8, 32)
STATE_STARTING = 1
STATE_READY = 2
STATE_STOPPING = 3


def _align32(n: int) -> int:
    return (n + 31) & ~31


def is_obs_virtual_cam_installed() -> bool:
    if winreg is None:
        return False
    try:
        with winreg.OpenKey(winreg.HKEY_CLASSES_ROOT, OBS_VCAM_CLSID):
            return True
    except OSError:
        return False


def rgb_to_nv12(rgb: np.ndarray) -> bytes:
    """Fast BT.601 RGB (H, W, 3) uint8 -> NV12 (Y plane + interleaved UV plane)."""
    r = rgb[:, :, 0].astype(np.float32)
    g = rgb[:, :, 1].astype(np.float32)
    b = rgb[:, :, 2].astype(np.float32)

    y = (0.257 * r + 0.504 * g + 0.098 * b + 16.0).clip(16, 235).astype(np.uint8)
    r2 = r[0::2, 0::2]
    g2 = g[0::2, 0::2]
    b2 = b[0::2, 0::2]
    u = (-0.148 * r2 - 0.291 * g2 + 0.439 * b2 + 128.0).clip(16, 240).astype(np.uint8)
    v = (0.439 * r2 - 0.368 * g2 - 0.071 * b2 + 128.0).clip(16, 240).astype(np.uint8)

    uv = np.empty((u.shape[0], u.shape[1] * 2), dtype=np.uint8)
    uv[:, 0::2] = u
    uv[:, 1::2] = v
    return y.tobytes() + uv.tobytes()


class ObsVirtualCamera:
    def __init__(self, width: int = 1280, height: int = 720, fps: int = 30) -> None:
        self.width = width - (width % 2)
        self.height = height - (height % 2)
        self.fps = max(1, fps)
        self.frame_bytes = self.width * self.height * 3 // 2
        self.slot_size = _align32(FRAME_HEADER_SIZE + self.frame_bytes)
        self.offsets = [HEADER_SIZE + i * self.slot_size for i in range(3)]
        self.total_size = HEADER_SIZE + 3 * self.slot_size
        self._shm: Optional[mmap.mmap] = None
        self._write_idx = 0

    def start(self) -> None:
        if self._shm is not None:
            return
        self._shm = mmap.mmap(-1, self.total_size, tagname=SHM_NAME, access=mmap.ACCESS_WRITE)
        self._write_idx = 0
        interval = int(10_000_000 // self.fps)
        # Write header with STATE_STARTING
        header = struct.pack(
            "<IIIIIIIIIIQ8I",
            0,                   # write_idx
            0,                   # read_idx
            STATE_STARTING,      # state
            self.offsets[0],
            self.offsets[1],
            self.offsets[2],
            0,                   # type = video
            self.width,
            self.height,
            0,                   # 4-byte alignment padding before uint64 interval
            interval,
            0, 0, 0, 0, 0, 0, 0, 0,
        )
        self._shm.seek(0)
        self._shm.write(header)
        # Transition to STATE_READY
        self._shm.seek(8)
        self._shm.write(struct.pack("<I", STATE_READY))

    def send_pil_image(self, img: Image.Image) -> None:
        if self._shm is None:
            return
        # Fit image into virtual camera canvas preserving aspect ratio (letterbox/pillarbox)
        canvas = Image.new("RGB", (self.width, self.height), (8, 13, 25))
        resized = img.convert("RGB")
        resized.thumbnail((self.width, self.height), Image.Resampling.BILINEAR)
        ox = (self.width - resized.width) // 2
        oy = (self.height - resized.height) // 2
        canvas.paste(resized, (ox, oy))

        nv12 = rgb_to_nv12(np.asarray(canvas))
        idx = self._write_idx
        slot_offset = self.offsets[idx % 3]
        ts_ns = time.monotonic_ns()

        self._shm.seek(slot_offset)
        self._shm.write(struct.pack("<Q", ts_ns))
        self._shm.seek(slot_offset + FRAME_HEADER_SIZE)
        self._shm.write(nv12)

        self._write_idx += 1
        self._shm.seek(0)
        self._shm.write(struct.pack("<II", self._write_idx, idx))

    def stop(self) -> None:
        if self._shm is None:
            return
        try:
            self._shm.seek(8)
            self._shm.write(struct.pack("<I", STATE_STOPPING))
        except Exception:
            pass
        try:
            self._shm.close()
        except Exception:
            pass
        self._shm = None
