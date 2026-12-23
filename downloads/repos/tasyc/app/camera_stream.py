from __future__ import annotations

import asyncio
import io
import re
import shutil
import time
import zipfile
from collections import deque
from datetime import datetime
from pathlib import Path
from typing import Any, AsyncGenerator

from PIL import Image

from app.config import BASE_DIR

CAPTURES_DIR = BASE_DIR / "captures"
TRASH_DIR = CAPTURES_DIR / ".trash"
THUMBS_DIR = CAPTURES_DIR / ".thumbs"

SAFE_FILENAME_RE = re.compile(r"^[A-Za-z0-9._-]+$")
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".webm"}


def resolve_safe_file(base_dir: Path, filename: str) -> Path:
    """Validate filename and ensure resolved path stays strictly inside base_dir."""
    if not filename or not SAFE_FILENAME_RE.match(filename):
        raise ValueError("Geçersiz dosya adı.")
    if Path(filename).suffix.lower() not in ALLOWED_EXTENSIONS:
        raise ValueError("Desteklenmeyen dosya türü.")
    base_resolved = base_dir.resolve()
    target = (base_resolved / filename).resolve()
    if not target.is_relative_to(base_resolved) or target.parent != base_resolved:
        raise ValueError("Yetkisiz dosya yolu.")
    return target


class CameraFrameBroker:
    """In-memory latest-frame broker and media manager for phone-to-PC camera streaming."""

    def __init__(self) -> None:
        self._latest_frame: bytes | None = None
        self._condition = asyncio.Condition()
        self._active_connections = 0
        self._connected_since: float | None = None
        self._last_frame_at: float | None = None
        self._frame_times: deque[float] = deque(maxlen=30)
        self._frame_width: int = 0
        self._frame_height: int = 0
        self._last_error: str | None = None

    def mark_connected(self) -> None:
        self._active_connections += 1
        if self._connected_since is None:
            self._connected_since = time.time()
        self._last_error = None

    def mark_disconnected(self, error: str | None = None) -> None:
        self._active_connections = max(0, self._active_connections - 1)
        if self._active_connections == 0:
            self._connected_since = None
            self._last_frame_at = None
            self._latest_frame = None
            self._frame_width = 0
            self._frame_height = 0
            self._frame_times.clear()
        if error:
            self._last_error = error

    async def publish(self, jpeg_bytes: bytes) -> None:
        now = time.time()
        self._frame_times.append(now)
        self._last_frame_at = now
        if self._frame_width == 0 or len(self._frame_times) % 15 == 1:
            try:
                with Image.open(io.BytesIO(jpeg_bytes)) as img:
                    self._frame_width, self._frame_height = img.size
            except Exception:
                pass
        async with self._condition:
            self._latest_frame = jpeg_bytes
            self._condition.notify_all()

    def get_status(self) -> dict[str, Any]:
        now = time.time()
        connected = self._active_connections > 0
        stale = bool(connected and self._last_frame_at and (now - self._last_frame_at) > 4.0)

        if self._last_error and not connected:
            state = "Error"
        elif connected and stale:
            state = "Connecting"
        elif connected:
            state = "Connected"
        else:
            state = "Disconnected"

        fps = 0.0
        if len(self._frame_times) >= 2 and connected and not stale:
            span = self._frame_times[-1] - self._frame_times[0]
            if span > 0:
                fps = round((len(self._frame_times) - 1) / span, 1)

        uptime_sec = int(now - self._connected_since) if (connected and self._connected_since) else 0
        return {
            "state": state,
            "connected_seconds": uptime_sec,
            "fps": fps,
            "width": self._frame_width,
            "height": self._frame_height,
            "error": self._last_error,
        }

    def get_latest_frame(self) -> bytes | None:
        return self._latest_frame

    def save_snapshot(self) -> Path:
        frame = self._latest_frame
        if not frame:
            raise ValueError("Henüz telefondan kamera karesi gelmedi.")
        CAPTURES_DIR.mkdir(parents=True, exist_ok=True)
        filename = f"photo_{datetime.now().strftime('%Y%m%d_%H%M%S_%f')[:19]}.jpg"
        path = CAPTURES_DIR / filename
        path.write_bytes(frame)
        return path

    def save_video_bytes(self, data: bytes) -> Path:
        if not data:
            raise ValueError("Boş video verisi.")
        CAPTURES_DIR.mkdir(parents=True, exist_ok=True)
        filename = f"video_{datetime.now().strftime('%Y%m%d_%H%M%S')}.webm"
        path = CAPTURES_DIR / filename
        if path.exists():
            filename = f"video_{datetime.now().strftime('%Y%m%d_%H%M%S_%f')[:19]}.webm"
            path = CAPTURES_DIR / filename
        path.write_bytes(data)
        return path

    def _scan_dir(self, directory: Path) -> list[Path]:
        if not directory.exists():
            return []
        return [
            p
            for p in directory.iterdir()
            if p.is_file() and p.suffix.lower() in ALLOWED_EXTENSIONS and not p.name.startswith(".")
        ]

    def list_media(self, limit: int = 100) -> list[dict[str, Any]]:
        files = sorted(self._scan_dir(CAPTURES_DIR), key=lambda p: p.stat().st_mtime, reverse=True)
        return [
            {
                "name": f.name,
                "kind": "video" if f.suffix.lower() == ".webm" else "photo",
            }
            for f in files[:limit]
        ]

    def list_media_detailed(
        self,
        filter_kind: str = "all",
        sort_by: str = "newest",
    ) -> dict[str, Any]:
        all_files = self._scan_dir(CAPTURES_DIR)
        photos_count = sum(1 for f in all_files if f.suffix.lower() in {".jpg", ".jpeg"})
        videos_count = sum(1 for f in all_files if f.suffix.lower() == ".webm")
        trash_count = len(self._scan_dir(TRASH_DIR))

        filtered = []
        for f in all_files:
            kind = "video" if f.suffix.lower() == ".webm" else "photo"
            if filter_kind == "photo" and kind != "photo":
                continue
            if filter_kind == "video" and kind != "video":
                continue
            stat = f.stat()
            filtered.append(
                {
                    "name": f.name,
                    "kind": kind,
                    "size_bytes": stat.st_size,
                    "modified_at": int(stat.st_mtime),
                    "url": f"/captures/{f.name}",
                    "thumb_url": f"/api/v1/camera/thumb/{f.name}" if kind == "photo" else None,
                }
            )

        if sort_by == "oldest":
            filtered.sort(key=lambda x: x["modified_at"])
        elif sort_by == "name":
            filtered.sort(key=lambda x: x["name"].lower())
        elif sort_by == "size":
            filtered.sort(key=lambda x: x["size_bytes"], reverse=True)
        else:
            filtered.sort(key=lambda x: x["modified_at"], reverse=True)

        return {
            "items": filtered,
            "counts": {
                "total": len(all_files),
                "photos": photos_count,
                "videos": videos_count,
                "trash": trash_count,
            },
        }

    def get_or_create_thumbnail(self, filename: str) -> Path:
        src = resolve_safe_file(CAPTURES_DIR, filename)
        if not src.exists():
            raise FileNotFoundError("Dosya bulunamadı.")
        if src.suffix.lower() not in {".jpg", ".jpeg"}:
            return src
        THUMBS_DIR.mkdir(parents=True, exist_ok=True)
        thumb_path = THUMBS_DIR / f"{src.stem}.jpg"
        if not thumb_path.exists() or thumb_path.stat().st_mtime < src.stat().st_mtime:
            with Image.open(src) as img:
                img.thumbnail((360, 360), Image.Resampling.BILINEAR)
                img.convert("RGB").save(thumb_path, format="JPEG", quality=75, optimize=True)
        return thumb_path

    def move_to_trash(self, filenames: list[str]) -> dict[str, Any]:
        TRASH_DIR.mkdir(parents=True, exist_ok=True)
        moved: list[str] = []
        errors: list[dict[str, str]] = []
        for name in filenames:
            try:
                src = resolve_safe_file(CAPTURES_DIR, name)
                if not src.exists():
                    raise FileNotFoundError("Dosya bulunamadı.")
                dst = TRASH_DIR / src.name
                if dst.exists():
                    dst = TRASH_DIR / f"{src.stem}_{int(time.time())}{src.suffix}"
                shutil.move(str(src), str(dst))
                thumb = THUMBS_DIR / f"{src.stem}.jpg"
                if thumb.exists():
                    thumb.unlink(missing_ok=True)
                moved.append(name)
            except Exception as exc:
                errors.append({"name": name, "error": str(exc)})
        return {"moved": moved, "errors": errors}

    def list_trash(self) -> list[dict[str, Any]]:
        files = sorted(self._scan_dir(TRASH_DIR), key=lambda p: p.stat().st_mtime, reverse=True)
        return [
            {
                "name": f.name,
                "kind": "video" if f.suffix.lower() == ".webm" else "photo",
                "size_bytes": f.stat().st_size,
                "modified_at": int(f.stat().st_mtime),
            }
            for f in files
        ]

    def restore_from_trash(self, filenames: list[str]) -> dict[str, Any]:
        CAPTURES_DIR.mkdir(parents=True, exist_ok=True)
        restored: list[str] = []
        errors: list[dict[str, str]] = []
        for name in filenames:
            try:
                src = resolve_safe_file(TRASH_DIR, name)
                if not src.exists():
                    raise FileNotFoundError("Çöp kutusunda dosya bulunamadı.")
                dst = CAPTURES_DIR / src.name
                counter = 1
                while dst.exists():
                    dst = CAPTURES_DIR / f"{src.stem}_restored_{counter}{src.suffix}"
                    counter += 1
                shutil.move(str(src), str(dst))
                restored.append(dst.name)
            except Exception as exc:
                errors.append({"name": name, "error": str(exc)})
        return {"restored": restored, "errors": errors}

    def delete_permanently(self, filenames: list[str]) -> dict[str, Any]:
        deleted: list[str] = []
        errors: list[dict[str, str]] = []
        for name in filenames:
            try:
                src = resolve_safe_file(TRASH_DIR, name)
                if not src.exists():
                    raise FileNotFoundError("Çöp kutusunda dosya bulunamadı.")
                src.unlink()
                deleted.append(name)
            except Exception as exc:
                errors.append({"name": name, "error": str(exc)})
        return {"deleted": deleted, "errors": errors}

    def build_zip_bytes(self, filenames: list[str]) -> bytes:
        buf = io.BytesIO()
        added = 0
        with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_STORED) as zf:
            for name in filenames:
                src = resolve_safe_file(CAPTURES_DIR, name)
                if src.exists() and src.is_file():
                    zf.write(src, arcname=src.name)
                    added += 1
        if added == 0:
            raise FileNotFoundError("İndirilecek geçerli dosya bulunamadı.")
        return buf.getvalue()

    async def mjpeg_generator(self) -> AsyncGenerator[bytes, None]:
        while True:
            async with self._condition:
                await self._condition.wait()
                frame = self._latest_frame
            if frame:
                yield (
                    b"--frame\r\n"
                    b"Content-Type: image/jpeg\r\n"
                    + f"Content-Length: {len(frame)}\r\n\r\n".encode("ascii")
                    + frame
                    + b"\r\n"
                )


camera_broker = CameraFrameBroker()


class AudioStreamBroker:
    """In-memory pub/sub broker for phone-to-PC PCM16 (16kHz mono) audio chunks."""

    def __init__(self) -> None:
        self._listeners: set[asyncio.Queue[bytes]] = set()

    def subscribe(self) -> asyncio.Queue[bytes]:
        q: asyncio.Queue[bytes] = asyncio.Queue(maxsize=32)
        self._listeners.add(q)
        return q

    def unsubscribe(self, q: asyncio.Queue[bytes]) -> None:
        self._listeners.discard(q)

    async def publish(self, pcm_bytes: bytes) -> None:
        for q in list(self._listeners):
            if q.full():
                try:
                    q.get_nowait()
                except asyncio.QueueEmpty:
                    pass
            try:
                q.put_nowait(pcm_bytes)
            except asyncio.QueueFull:
                pass


audio_broker = AudioStreamBroker()
