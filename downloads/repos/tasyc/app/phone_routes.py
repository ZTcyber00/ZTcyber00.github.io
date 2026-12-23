from __future__ import annotations

import asyncio

from fastapi import APIRouter, HTTPException, Query, Request, WebSocket, WebSocketDisconnect, status
from fastapi.responses import HTMLResponse
from pydantic import BaseModel

from app.config import BASE_DIR
from app.phone_control import (
    capture_phone_screen_jpeg,
    connect_wireless_adb,
    enable_wireless_adb,
    get_phone_screen_size,
    list_adb_devices,
    push_file_to_phone,
    send_phone_key,
    send_phone_swipe,
    send_phone_tap,
    send_phone_text,
)

router = APIRouter()
PHONE_TEMPLATE = BASE_DIR / "app" / "templates" / "phone_studio.html"


class TapRequest(BaseModel):
    x: int
    y: int
    target: str | None = None


class SwipeRequest(BaseModel):
    x1: int
    y1: int
    x2: int
    y2: int
    duration_ms: int = 200
    target: str | None = None


class TextRequest(BaseModel):
    text: str
    target: str | None = None


class WirelessConnectRequest(BaseModel):
    ip: str


@router.get("/api/v1/phone/view", response_class=HTMLResponse)
def phone_view_page() -> str:
    if not PHONE_TEMPLATE.exists():
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Şablon bulunamadı.")
    return PHONE_TEMPLATE.read_text(encoding="utf-8")


@router.get("/api/v1/phone/devices")
async def phone_devices() -> dict:
    devices = await asyncio.to_thread(list_adb_devices)
    width, height = (720, 1600)
    if devices:
        width, height = await asyncio.to_thread(get_phone_screen_size, devices[0]["serial"])
    return {"devices": devices, "screen": {"width": width, "height": height}}


@router.post("/api/v1/phone/wireless/enable")
async def phone_wireless_enable(target: str | None = Query(default=None)) -> dict:
    try:
        return await asyncio.to_thread(enable_wireless_adb, target)
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/api/v1/phone/wireless/connect")
async def phone_wireless_connect(body: WirelessConnectRequest) -> dict:
    try:
        out = await asyncio.to_thread(connect_wireless_adb, body.ip)
        return {"status": "ok", "output": out}
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/api/v1/phone/tap")
async def phone_tap(body: TapRequest) -> dict:
    await asyncio.to_thread(send_phone_tap, body.x, body.y, body.target)
    return {"status": "ok"}


@router.post("/api/v1/phone/swipe")
async def phone_swipe(body: SwipeRequest) -> dict:
    await asyncio.to_thread(send_phone_swipe, body.x1, body.y1, body.x2, body.y2, body.duration_ms, body.target)
    return {"status": "ok"}


@router.post("/api/v1/phone/key/{key_name}")
async def phone_key(key_name: str, target: str | None = Query(default=None)) -> dict:
    try:
        await asyncio.to_thread(send_phone_key, key_name, target)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return {"status": "ok", "key": key_name}


@router.post("/api/v1/phone/text")
async def phone_text(body: TextRequest) -> dict:
    await asyncio.to_thread(send_phone_text, body.text, body.target)
    return {"status": "ok"}


@router.post("/api/v1/phone/upload")
async def phone_upload(
    request: Request,
    filename: str = Query(...),
    target: str | None = Query(default=None),
) -> dict:
    data = await request.body()
    try:
        remote_path = await asyncio.to_thread(push_file_to_phone, filename, data, target)
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return {"status": "ok", "remote_path": remote_path}


async def handle_phone_screen_ws(websocket: WebSocket) -> None:
    target = websocket.query_params.get("target")
    await websocket.accept()
    try:
        while True:
            try:
                frame = await asyncio.to_thread(capture_phone_screen_jpeg, target)
                await websocket.send_bytes(frame)
            except Exception:
                await asyncio.sleep(0.8)
            await asyncio.sleep(0.15)
    except WebSocketDisconnect:
        pass
