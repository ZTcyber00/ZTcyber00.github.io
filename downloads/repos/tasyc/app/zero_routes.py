from __future__ import annotations

import asyncio
import json
import os
import platform
import re
import shutil
import subprocess
import time
import urllib.error
import urllib.request
from typing import Any

from fastapi import APIRouter, HTTPException, Response, status
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/v1/zero", tags=["zero"])

ZERO_BASE_URL = os.environ.get("ZERO_BASE_URL", "http://127.0.0.1:3876").rstrip("/")
SAFE_CHAT_ID_RE = re.compile(r"^[A-Za-z0-9._-]+$")


class ZeroAudioData(BaseModel):
    data: str
    mimeType: str = "audio/mp4"


class ZeroCommandRequest(BaseModel):
    text: str
    chatId: str | None = None
    mode: str | None = None


class ZeroAudioRequest(BaseModel):
    audioData: ZeroAudioData
    chatId: str | None = None
    mode: str | None = None


class ZeroTtsRequest(BaseModel):
    text: str
    voice: str = Field(default="emel")


class ZeroCreateChatRequest(BaseModel):
    title: str = "Yeni Sohbet"
    mode: str = "assistant"


class ZeroPhoneCommandRequest(BaseModel):
    text: str
    mode: str | None = None
    phoneContext: dict[str, Any] = Field(default_factory=dict)
    history: list[dict[str, str]] = Field(default_factory=list)


class ZeroPhoneAudioRequest(BaseModel):
    audioData: ZeroAudioData
    mode: str | None = None
    phoneContext: dict[str, Any] = Field(default_factory=dict)
    history: list[dict[str, str]] = Field(default_factory=list)


def _is_zero_alive() -> bool:
    try:
        req = urllib.request.Request(f"{ZERO_BASE_URL}/api/health", method="GET")
        with urllib.request.urlopen(req, timeout=1.5) as resp:
            return resp.status == 200
    except Exception:
        return False


def _try_wake_zero() -> bool:
    """Attempt to start zerotrace-voice.service on Linux if Zero is not running."""
    if platform.system() != "Linux" or not shutil.which("systemctl"):
        return False
    try:
        subprocess.run(
            ["systemctl", "--user", "start", "zerotrace-voice.service"],
            capture_output=True,
            timeout=6,
            check=False,
        )
    except Exception:
        return False

    deadline = time.monotonic() + 5.0
    while time.monotonic() < deadline:
        if _is_zero_alive():
            return True
        time.sleep(0.45)
    return False


def _proxy_request_sync(
    method: str,
    path: str,
    payload: dict[str, Any] | None = None,
    timeout: float = 30.0,
    expect_binary: bool = False,
) -> tuple[int, bytes, str]:
    url = f"{ZERO_BASE_URL}{path}"
    body_bytes = json.dumps(payload, ensure_ascii=False).encode("utf-8") if payload is not None else None
    headers = {"Accept": "audio/mpeg" if expect_binary else "application/json"}
    if body_bytes is not None:
        headers["Content-Type"] = "application/json"

    last_conn_err: Exception | None = None
    for attempt in range(2):
        req = urllib.request.Request(url, data=body_bytes, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                ctype = resp.headers.get("Content-Type", "application/json")
                return resp.status, resp.read(), ctype
        except urllib.error.HTTPError as exc:
            err_body = exc.read()
            err_text = err_body.decode("utf-8", errors="replace")
            try:
                err_json = json.loads(err_text)
                detail = err_json.get("error") or err_json.get("detail") or err_text
            except Exception:
                detail = err_text or f"Zero HTTP {exc.code}"
            raise HTTPException(status_code=exc.code, detail=detail) from exc
        except (urllib.error.URLError, ConnectionRefusedError, TimeoutError, OSError) as exc:
            last_conn_err = exc
            if attempt == 0 and _try_wake_zero():
                continue
            break

    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail=f"Zero sesli asistan servisi ({ZERO_BASE_URL}) erişilebilir değil: {last_conn_err}",
    )


async def _proxy_json(
    method: str,
    path: str,
    payload: dict[str, Any] | None = None,
    timeout: float = 30.0,
) -> dict[str, Any]:
    _code, raw, _ctype = await asyncio.to_thread(
        _proxy_request_sync, method, path, payload, timeout, False
    )
    try:
        return json.loads(raw.decode("utf-8"))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Zero sunucusundan geçersiz JSON yanıtı alındı.",
        ) from exc


@router.get("/health")
async def zero_health() -> dict[str, Any]:
    return await _proxy_json("GET", "/api/health", timeout=6.0)


@router.get("/chats")
async def zero_list_chats() -> dict[str, Any]:
    return await _proxy_json("GET", "/api/chats", timeout=10.0)


@router.post("/chats")
async def zero_create_chat(body: ZeroCreateChatRequest) -> dict[str, Any]:
    return await _proxy_json(
        "POST",
        "/api/chats",
        payload={"title": body.title, "mode": body.mode},
        timeout=10.0,
    )


@router.get("/chats/{chat_id}")
async def zero_get_chat(chat_id: str) -> dict[str, Any]:
    if not SAFE_CHAT_ID_RE.match(chat_id):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Geçersiz chat_id.")
    return await _proxy_json("GET", f"/api/chats/{chat_id}", timeout=10.0)


@router.post("/command")
async def zero_command(body: ZeroCommandRequest) -> dict[str, Any]:
    clean_text = body.text.strip()
    if not clean_text:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Komut metni boş olamaz.")
    payload: dict[str, Any] = {"text": clean_text}
    if body.chatId:
        payload["chatId"] = body.chatId
    if body.mode:
        payload["mode"] = body.mode
    data = await _proxy_json("POST", "/api/local/command", payload=payload, timeout=90.0)
    return {
        "ok": data.get("ok", True),
        "reply": data.get("reply", ""),
        "actions": data.get("actions", []),
        "clientCommands": data.get("clientCommands", []),
        "engineUsed": data.get("engineUsed", ""),
    }


@router.post("/audio")
async def zero_audio(body: ZeroAudioRequest) -> dict[str, Any]:
    if not body.audioData.data.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Ses verisi boş olamaz.")
    payload: dict[str, Any] = {
        "audioData": {
            "data": body.audioData.data,
            "mimeType": body.audioData.mimeType or "audio/mp4",
        }
    }
    if body.chatId:
        payload["chatId"] = body.chatId
    if body.mode:
        payload["mode"] = body.mode
    data = await _proxy_json("POST", "/api/local/audio", payload=payload, timeout=90.0)
    return {
        "ok": data.get("ok", True),
        "userTranscript": data.get("userTranscript", ""),
        "reply": data.get("reply", ""),
        "silent": bool(data.get("silent", False)),
        "actions": data.get("actions", []),
        "clientCommands": data.get("clientCommands", []),
        "engineUsed": data.get("engineUsed", ""),
    }


@router.post("/phone/command")
async def zero_phone_command(body: ZeroPhoneCommandRequest) -> dict[str, Any]:
    clean_text = body.text.strip()
    if not clean_text:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Komut metni boş olamaz.")
    payload: dict[str, Any] = {
        "text": clean_text,
        "phoneContext": body.phoneContext,
        "history": body.history[-10:],
    }
    if body.mode:
        payload["mode"] = body.mode
    data = await _proxy_json("POST", "/api/phone/command", payload=payload, timeout=60.0)
    return {
        "ok": data.get("ok", True),
        "userTranscript": data.get("userTranscript", ""),
        "reply": data.get("reply", ""),
        "silent": bool(data.get("silent", False)),
        "phoneActions": data.get("phoneActions", []),
        "engineUsed": data.get("engineUsed", ""),
    }


@router.post("/phone/audio")
async def zero_phone_audio(body: ZeroPhoneAudioRequest) -> dict[str, Any]:
    if not body.audioData.data.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Ses verisi boş olamaz.")
    payload: dict[str, Any] = {
        "audioData": {
            "data": body.audioData.data,
            "mimeType": body.audioData.mimeType or "audio/mp4",
        },
        "phoneContext": body.phoneContext,
        "history": body.history[-10:],
    }
    if body.mode:
        payload["mode"] = body.mode
    data = await _proxy_json("POST", "/api/phone/audio", payload=payload, timeout=60.0)
    return {
        "ok": data.get("ok", True),
        "userTranscript": data.get("userTranscript", ""),
        "reply": data.get("reply", ""),
        "silent": bool(data.get("silent", False)),
        "phoneActions": data.get("phoneActions", []),
        "engineUsed": data.get("engineUsed", ""),
    }


@router.post("/tts")
async def zero_tts(body: ZeroTtsRequest) -> Response:
    clean_text = body.text.strip()
    if not clean_text:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Okunacak metin boş.")
    voice = body.voice.strip().lower()
    if voice not in {"emel", "ahmet"}:
        voice = "emel"
    _code, mp3_bytes, ctype = await asyncio.to_thread(
        _proxy_request_sync,
        "POST",
        "/api/tts",
        {"text": clean_text[:900], "voice": voice},
        30.0,
        True,
    )
    return Response(
        content=mp3_bytes,
        media_type="audio/mpeg" if "audio" not in ctype else ctype,
        headers={"Cache-Control": "no-store"},
    )
