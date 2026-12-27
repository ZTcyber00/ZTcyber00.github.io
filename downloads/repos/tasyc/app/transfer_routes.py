from __future__ import annotations

import asyncio
import ctypes
import os
import platform
import re
import shutil
import subprocess
from datetime import datetime
from pathlib import Path

from fastapi import APIRouter, HTTPException, Query, Request, status
from fastapi.responses import FileResponse
from pydantic import BaseModel

IS_WINDOWS = platform.system() == "Windows"
if IS_WINDOWS:
    from ctypes import wintypes

router = APIRouter()

TRANSFER_DIR = Path.home() / "Downloads" / "Tasyc_Transfers"
TRANSFER_DIR.mkdir(parents=True, exist_ok=True)

CF_UNICODETEXT = 13
GMEM_MOVEABLE = 0x0002


class ClipboardPayload(BaseModel):
    text: str


def _safe_filename(name: str) -> str:
    cleaned = Path(name).name.strip()
    cleaned = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", cleaned)
    return cleaned or f"dosya_{int(datetime.now().timestamp())}"


def _unique_target(directory: Path, filename: str) -> Path:
    candidate = directory / filename
    if not candidate.exists():
        return candidate
    stem, suffix = candidate.stem, candidate.suffix
    counter = 1
    while True:
        alt = directory / f"{stem}_{counter}{suffix}"
        if not alt.exists():
            return alt
        counter += 1


def _get_clipboard_text() -> str:
    if not IS_WINDOWS:
        if shutil.which("wl-paste"):
            r = subprocess.run(["wl-paste", "--no-newline"], capture_output=True, text=True, timeout=3)
            if r.returncode == 0:
                return r.stdout
        try:
            r = subprocess.run(
                ["python3", "-c", "import tkinter as tk; r=tk.Tk(); r.withdraw(); print(r.clipboard_get()); r.destroy()"],
                capture_output=True, text=True, timeout=3,
            )
            return r.stdout.strip()
        except Exception:
            return ""

    user32 = ctypes.windll.user32
    kernel32 = ctypes.windll.kernel32
    user32.OpenClipboard.argtypes = [wintypes.HWND]; user32.OpenClipboard.restype = wintypes.BOOL
    user32.GetClipboardData.argtypes = [wintypes.UINT]; user32.GetClipboardData.restype = wintypes.HANDLE
    user32.CloseClipboard.argtypes = []; user32.CloseClipboard.restype = wintypes.BOOL
    kernel32.GlobalLock.argtypes = [wintypes.HGLOBAL]; kernel32.GlobalLock.restype = ctypes.c_void_p
    kernel32.GlobalUnlock.argtypes = [wintypes.HGLOBAL]; kernel32.GlobalUnlock.restype = wintypes.BOOL

    if not user32.OpenClipboard(None):
        return ""
    try:
        handle = user32.GetClipboardData(CF_UNICODETEXT)
        if not handle:
            return ""
        ptr = kernel32.GlobalLock(handle)
        if not ptr:
            return ""
        try:
            return ctypes.wstring_at(ptr)
        finally:
            kernel32.GlobalUnlock(handle)
    finally:
        user32.CloseClipboard()


def _set_clipboard_text(text: str) -> None:
    if not IS_WINDOWS:
        if shutil.which("wl-copy"):
            subprocess.run(["wl-copy"], input=text.encode("utf-8"), timeout=3, check=False)
            return
        helper = (
            "import sys, time, tkinter as tk\n"
            "r = tk.Tk(); r.withdraw(); r.clipboard_clear(); r.clipboard_append(sys.argv[1]); r.update()\n"
            "end = time.time() + 1.2\n"
            "while time.time() < end:\n"
            "    r.update(); time.sleep(0.03)\n"
            "r.destroy()\n"
        )
        subprocess.Popen(["python3", "-c", helper, text])
        return

    user32 = ctypes.windll.user32
    kernel32 = ctypes.windll.kernel32
    user32.OpenClipboard.argtypes = [wintypes.HWND]; user32.OpenClipboard.restype = wintypes.BOOL
    user32.EmptyClipboard.argtypes = []; user32.EmptyClipboard.restype = wintypes.BOOL
    user32.SetClipboardData.argtypes = [wintypes.UINT, wintypes.HANDLE]; user32.SetClipboardData.restype = wintypes.HANDLE
    user32.CloseClipboard.argtypes = []; user32.CloseClipboard.restype = wintypes.BOOL
    kernel32.GlobalAlloc.argtypes = [wintypes.UINT, ctypes.c_size_t]; kernel32.GlobalAlloc.restype = wintypes.HGLOBAL
    kernel32.GlobalLock.argtypes = [wintypes.HGLOBAL]; kernel32.GlobalLock.restype = ctypes.c_void_p
    kernel32.GlobalUnlock.argtypes = [wintypes.HGLOBAL]; kernel32.GlobalUnlock.restype = wintypes.BOOL

    encoded = (text + "\0").encode("utf-16-le")
    if not user32.OpenClipboard(None):
        raise RuntimeError("Windows panosu açılamadı.")
    try:
        user32.EmptyClipboard()
        h_mem = kernel32.GlobalAlloc(GMEM_MOVEABLE, len(encoded))
        if not h_mem:
            raise MemoryError("Pano belleği ayrılamadı.")
        ptr = kernel32.GlobalLock(h_mem)
        if not ptr:
            raise RuntimeError("Pano belleği kilitlenemedi.")
        try:
            ctypes.memmove(ptr, encoded, len(encoded))
        finally:
            kernel32.GlobalUnlock(h_mem)
        if not user32.SetClipboardData(CF_UNICODETEXT, h_mem):
            raise RuntimeError("Panoya yazılamadı.")
    finally:
        user32.CloseClipboard()


@router.get("/api/v1/clipboard")
async def get_clipboard() -> dict[str, str]:
    text = await asyncio.to_thread(_get_clipboard_text)
    return {"text": text}


@router.post("/api/v1/clipboard")
async def set_clipboard(payload: ClipboardPayload) -> dict:
    await asyncio.to_thread(_set_clipboard_text, payload.text)
    return {"status": "ok", "length": len(payload.text)}


@router.post("/api/v1/files/upload")
async def upload_file_to_pc(request: Request, filename: str = Query(...)) -> dict:
    TRANSFER_DIR.mkdir(parents=True, exist_ok=True)
    safe_name = _safe_filename(filename)
    target = _unique_target(TRANSFER_DIR, safe_name)
    total_bytes = 0
    with target.open("wb") as out_file:
        async for chunk in request.stream():
            if chunk:
                out_file.write(chunk)
                total_bytes += len(chunk)
    return {"status": "ok", "filename": target.name, "size": total_bytes, "path": str(target)}


@router.get("/api/v1/files/list")
def list_pc_transfer_files() -> dict:
    TRANSFER_DIR.mkdir(parents=True, exist_ok=True)
    entries = []
    for item in TRANSFER_DIR.iterdir():
        if item.is_file():
            stat = item.stat()
            entries.append({"name": item.name, "size": stat.st_size, "modified": int(stat.st_mtime)})
    entries.sort(key=lambda e: e["modified"], reverse=True)
    return {"folder": str(TRANSFER_DIR), "files": entries[:50]}


@router.get("/api/v1/files/download")
def download_pc_transfer_file(filename: str = Query(...)) -> FileResponse:
    safe_name = Path(filename).name
    target = (TRANSFER_DIR / safe_name).resolve()
    if target.parent != TRANSFER_DIR.resolve() or not target.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dosya bulunamadı.")
    return FileResponse(path=target, filename=safe_name, media_type="application/octet-stream")


@router.post("/api/v1/files/open-folder")
def open_transfer_folder() -> dict[str, str]:
    TRANSFER_DIR.mkdir(parents=True, exist_ok=True)
    if IS_WINDOWS:
        os.startfile(str(TRANSFER_DIR))
    elif shutil.which("xdg-open"):
        subprocess.Popen(["xdg-open", str(TRANSFER_DIR)])
    return {"status": "ok", "folder": str(TRANSFER_DIR)}
