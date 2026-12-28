from __future__ import annotations

import asyncio
import json
import platform
import secrets
import socket
import subprocess
import threading
from collections import deque
from contextlib import asynccontextmanager
from datetime import datetime

from fastapi import Depends, FastAPI, Header, HTTPException, Query, WebSocket, WebSocketDisconnect, status
from fastapi.middleware.gzip import GZipMiddleware
from pydantic import BaseModel

from app.camera_routes import (
    handle_audio_listen_ws,
    handle_audio_ws,
    handle_camera_ws,
    router as camera_router,
)
from app.config import BASE_DIR, get_or_create_pairing_token
from app.controls import (
    cancel_power_action,
    get_primary_mac_address,
    lock_workstation,
    reboot_workstation,
    send_media_key,
    shutdown_workstation,
    sleep_workstation,
    turn_off_monitors,
    wake_display,
)
from app.displays import list_displays, switch_display_mode
from app.input_control import mouse_click, mouse_scroll, move_mouse, press_special_key, type_unicode_text
from app.launcher import (
    add_deck_item,
    launch_camera_desktop,
    launch_phone_desktop,
    load_deck_items,
    terminate_camera_desktop,
    terminate_phone_desktop,
    trigger_deck_item,
)
from app.media_sessions import control_media_session, list_media_sessions
from app.phone_control import CAPTURES_DIR, list_adb_devices, save_phone_screenshot_png
from app.phone_routes import handle_phone_screen_ws, router as phone_router
from app.screen_stream import capture_screen_jpeg
from app.telemetry import collect_full_system_info, collect_system_telemetry
from app.transfer_routes import router as transfer_router
from app.zero_routes import router as zero_router

PAIRING_TOKEN = get_or_create_pairing_token()
_active_telemetry_id = 0
_security_events: deque[dict[str, str]] = deque(maxlen=30)
_phone_notifications: deque[dict[str, str]] = deque(maxlen=40)


def _show_windows_balloon(app_name: str, title: str, text: str) -> None:
    if platform.system() != "Windows":
        import shutil as _shutil
        if _shutil.which("notify-send"):
            try:
                subprocess.Popen(["notify-send", f"{app_name}: {title}".strip(": ")[:80], (text or "Yeni telefon bildirimi")[:200]])
            except Exception:
                pass
        return
    safe_title = f"{app_name}: {title}".strip(": ")[:63].replace("'", "''")
    safe_text = (text or "Yeni telefon bildirimi")[:200].replace("'", "''")
    ps_script = (
        "Add-Type -AssemblyName System.Windows.Forms; "
        "Add-Type -AssemblyName System.Drawing; "
        "$n = New-Object System.Windows.Forms.NotifyIcon; "
        "$n.Icon = [System.Drawing.SystemIcons]::Information; "
        "$n.Visible = $true; "
        f"$n.ShowBalloonTip(4000, '{safe_title}', '{safe_text}', [System.Windows.Forms.ToolTipIcon]::Info); "
        "Start-Sleep -Seconds 5; "
        "$n.Dispose()"
    )
    try:
        subprocess.Popen(
            ["powershell.exe", "-NoProfile", "-WindowStyle", "Hidden", "-Command", ps_script],
            creationflags=0x08000000,
        )
    except Exception:
        pass


def _log_security_event(action: str, detail: str = "") -> None:
    _security_events.appendleft(
        {
            "time": datetime.now().strftime("%H:%M:%S"),
            "action": action,
            "detail": detail,
        }
    )


async def _auto_usb_reverse_loop() -> None:
    """Automatically maps adb reverse tcp:8765 whenever a USB phone is plugged in."""
    from app.phone_control import _run_adb
    mapped_serials: set[str] = set()
    while True:
        try:
            devices = await asyncio.to_thread(list_adb_devices)
            current_usb = {d["serial"] for d in devices if d["mode"] == "usb"}
            for serial in current_usb - mapped_serials:
                await asyncio.to_thread(_run_adb, ["reverse", "tcp:8765", "tcp:8765"], serial, 4)
            mapped_serials = current_usb
        except Exception:
            pass
        await asyncio.sleep(4.0)


@asynccontextmanager
async def lifespan(_: FastAPI):
    collect_system_telemetry()
    usb_task = asyncio.create_task(_auto_usb_reverse_loop())
    try:
        yield
    finally:
        usb_task.cancel()


app = FastAPI(
    title="Tasyc - PC Companion",
    version="0.2.0",
    lifespan=lifespan,
)
app.add_middleware(GZipMiddleware, minimum_size=500)
app.include_router(camera_router)
app.include_router(phone_router)


def _is_valid_token(candidate: str | None) -> bool:
    if not candidate:
        return False
    return secrets.compare_digest(candidate.strip(), PAIRING_TOKEN)


def require_token(
    authorization: str | None = Header(default=None),
    x_pcc_token: str | None = Header(default=None),
) -> None:
    bearer = None
    if authorization and authorization.lower().startswith("bearer "):
        bearer = authorization[7:].strip()
    if not (_is_valid_token(bearer) or _is_valid_token(x_pcc_token)):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing pairing token",
        )


app.include_router(transfer_router, dependencies=[Depends(require_token)])
app.include_router(zero_router, dependencies=[Depends(require_token)])


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "tasyc-pc-companion"}


@app.get("/api/v1/system/status", dependencies=[Depends(require_token)])
def system_status() -> dict:
    return collect_system_telemetry()


@app.get("/api/v1/system/specs", dependencies=[Depends(require_token)])
async def system_specs(refresh: bool = Query(default=False)) -> dict:
    return await asyncio.to_thread(collect_full_system_info, refresh)


class PhoneDesktopLaunchRequest(BaseModel):
    turn_screen_off: bool = False
    record: bool = False


@app.post("/api/v1/phone/launch-desktop", dependencies=[Depends(require_token)])
def phone_launch_desktop(payload: PhoneDesktopLaunchRequest) -> dict[str, str]:
    msg = launch_phone_desktop(
        turn_screen_off=payload.turn_screen_off,
        record=payload.record,
    )
    return {"status": "ok", "output": msg}


@app.post("/api/v1/phone/close-desktop", dependencies=[Depends(require_token)])
def phone_close_desktop() -> dict[str, str]:
    stopped = terminate_phone_desktop()
    return {
        "status": "ok",
        "output": "Tel Kontrol penceresi kapatıldı." if stopped else "Açık Tel Kontrol penceresi bulunamadı.",
    }


@app.post("/api/v1/phone/screenshot", dependencies=[Depends(require_token)])
async def phone_screenshot_to_pc() -> dict[str, str]:
    try:
        path = await asyncio.to_thread(save_phone_screenshot_png)
        return {"status": "ok", "path": str(path), "filename": path.name}
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@app.post("/api/v1/phone/open-captures", dependencies=[Depends(require_token)])
def phone_open_captures() -> dict[str, str]:
    import os
    import shutil as _shutil
    CAPTURES_DIR.mkdir(parents=True, exist_ok=True)
    if platform.system() == "Windows":
        os.startfile(str(CAPTURES_DIR))
    elif _shutil.which("xdg-open"):
        subprocess.Popen(["xdg-open", str(CAPTURES_DIR)])
    return {"status": "ok", "folder": str(CAPTURES_DIR)}


@app.post("/api/v1/camera/launch-desktop", dependencies=[Depends(require_token)])
def camera_launch_desktop() -> dict[str, str]:
    msg = launch_camera_desktop()
    return {"status": "ok", "output": msg}


@app.post("/api/v1/camera/close-desktop", dependencies=[Depends(require_token)])
def camera_close_desktop() -> dict[str, str]:
    stopped = terminate_camera_desktop()
    return {
        "status": "ok",
        "output": "PC Kamera penceresi kapatıldı." if stopped else "Açık PC Kamera penceresi bulunamadı.",
    }


@app.post("/api/v1/phone/disconnect", dependencies=[Depends(require_token)])
def phone_client_disconnect() -> dict[str, str]:
    active_file = BASE_DIR / ".active_phone.json"
    try:
        active_file.unlink(missing_ok=True)
    except Exception:
        pass
    terminate_phone_desktop()
    terminate_camera_desktop()
    return {"status": "disconnected"}


@app.post("/api/v1/session/lock", dependencies=[Depends(require_token)])
def session_lock() -> dict[str, str]:
    lock_workstation()
    _log_security_event("Oturum Kilitlendi", "Win+L / LockWorkStation")
    return {"status": "ok", "action": "lock"}


@app.post("/api/v1/session/screen-off", dependencies=[Depends(require_token)])
def session_screen_off() -> dict[str, str]:
    turn_off_monitors()
    _log_security_event("Ekran Kapatıldı", "Monitör güç tasarrufu")
    return {"status": "ok", "action": "screen_off"}


@app.post("/api/v1/session/wake-display", dependencies=[Depends(require_token)])
def session_wake_display() -> dict[str, str]:
    wake_display()
    _log_security_event("Ekran Uyandırıldı", "Monitör açıldı")
    return {"status": "ok", "action": "wake_display"}


@app.post("/api/v1/session/sleep", dependencies=[Depends(require_token)])
def session_sleep() -> dict[str, str]:
    _log_security_event("Uyku Modu", "PC uyku moduna alınıyor")
    sleep_workstation()
    return {"status": "ok", "action": "sleep"}


class PowerActionRequest(BaseModel):
    delay_seconds: int = 3


@app.post("/api/v1/session/shutdown", dependencies=[Depends(require_token)])
def session_shutdown(payload: PowerActionRequest | None = None) -> dict:
    delay = payload.delay_seconds if payload is not None else 3
    actual_delay = shutdown_workstation(delay_seconds=delay)
    _log_security_event("Bilgisayar Kapatılıyor", f"{actual_delay} sn içinde tam kapatma")
    return {
        "status": "ok",
        "action": "shutdown",
        "delay_seconds": actual_delay,
        "message": f"Bilgisayar {actual_delay} saniye içinde tamamen kapatılıyor.",
    }


@app.post("/api/v1/session/reboot", dependencies=[Depends(require_token)])
def session_reboot(payload: PowerActionRequest | None = None) -> dict:
    delay = payload.delay_seconds if payload is not None else 3
    actual_delay = reboot_workstation(delay_seconds=delay)
    _log_security_event("Yeniden Başlatılıyor", f"{actual_delay} sn içinde yeniden başlatma")
    return {
        "status": "ok",
        "action": "reboot",
        "delay_seconds": actual_delay,
        "message": f"Bilgisayar {actual_delay} saniye içinde yeniden başlatılıyor.",
    }


@app.post("/api/v1/session/shutdown/cancel", dependencies=[Depends(require_token)])
def session_shutdown_cancel() -> dict:
    cancelled = cancel_power_action()
    if cancelled:
        _log_security_event("Kapatma İptal Edildi", "Zamanlanmış güç işlemi durduruldu")
    return {
        "status": "ok",
        "cancelled": cancelled,
        "message": "Kapatma işlemi iptal edildi." if cancelled else "Bekleyen kapatma işlemi yok.",
    }


@app.get("/api/v1/system/network-info", dependencies=[Depends(require_token)])
def system_network_info() -> dict[str, str]:
    return {
        "hostname": socket.gethostname(),
        "mac": get_primary_mac_address(),
    }


@app.get("/api/v1/security/events", dependencies=[Depends(require_token)])
def security_events() -> dict:
    return {"events": list(_security_events)}


class PhoneNotificationPayload(BaseModel):
    app_name: str = "Telefon"
    title: str = ""
    text: str = ""
    package_name: str = ""


@app.post("/api/v1/notifications/push", dependencies=[Depends(require_token)])
def push_phone_notification(payload: PhoneNotificationPayload) -> dict[str, str]:
    entry = {
        "time": datetime.now().strftime("%H:%M:%S"),
        "app_name": payload.app_name.strip() or "Telefon",
        "title": payload.title.strip(),
        "text": payload.text.strip(),
        "package_name": payload.package_name.strip(),
    }
    _phone_notifications.appendleft(entry)
    threading.Thread(
        target=_show_windows_balloon,
        args=(entry["app_name"], entry["title"], entry["text"]),
        daemon=True,
    ).start()
    return {"status": "ok"}


@app.get("/api/v1/notifications", dependencies=[Depends(require_token)])
def list_phone_notifications() -> dict:
    return {"notifications": list(_phone_notifications)}


@app.post("/api/v1/notifications/clear", dependencies=[Depends(require_token)])
def clear_phone_notifications() -> dict[str, str]:
    _phone_notifications.clear()
    return {"status": "ok"}


@app.get("/api/v1/media/sessions", dependencies=[Depends(require_token)])
async def media_sessions() -> dict:
    return {"sessions": await list_media_sessions()}


@app.post("/api/v1/media/{action}", dependencies=[Depends(require_token)])
async def media_control(
    action: str,
    session_id: str | None = Query(default=None),
) -> dict[str, str]:
    if session_id and action in {"play_pause", "next", "prev"}:
        handled = await control_media_session(session_id, action)
        if handled:
            return {"status": "ok", "action": action, "session_id": session_id}
    try:
        send_media_key(action)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return {"status": "ok", "action": action}


class DeckItemCreate(BaseModel):
    label: str
    kind: str
    target: str
    category: str = "Özel"


@app.get("/api/v1/deck/items", dependencies=[Depends(require_token)])
def deck_items() -> dict:
    return {"items": load_deck_items()}


@app.post("/api/v1/deck/items", dependencies=[Depends(require_token)])
def deck_create(body: DeckItemCreate) -> dict:
    try:
        item = add_deck_item(body.label, body.kind, body.target, body.category)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return {"status": "ok", "item": item}


@app.post("/api/v1/deck/trigger/{item_id}", dependencies=[Depends(require_token)])
def deck_trigger(item_id: str) -> dict[str, str]:
    try:
        output = trigger_deck_item(item_id)
    except KeyError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return {"status": "ok", "output": output}


@app.get("/api/v1/displays", dependencies=[Depends(require_token)])
def displays() -> dict:
    return {"displays": list_displays()}


@app.post("/api/v1/displays/mode/{mode}", dependencies=[Depends(require_token)])
def display_mode(mode: str) -> dict[str, str]:
    try:
        message = switch_display_mode(mode)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return {"status": "ok", "mode": mode, "output": message}


@app.websocket("/ws/telemetry")
async def telemetry_ws(
    websocket: WebSocket,
    token: str | None = Query(default=None),
    device_model: str = Query(default=""),
    device_ip: str = Query(default=""),
) -> None:
    global _active_telemetry_id
    if not _is_valid_token(token):
        await websocket.accept()
        await websocket.close(code=1008, reason="Unauthorized")
        return
    await websocket.accept()
    _active_telemetry_id += 1
    conn_id = _active_telemetry_id
    peer_ip = websocket.client.host if websocket.client else ""
    is_usb = peer_ip in {"127.0.0.1", "::1"}
    resolved_ip = "" if is_usb else (device_ip.strip() or peer_ip)
    active_file = BASE_DIR / ".active_phone.json"
    active_file.write_text(
        json.dumps(
            {
                "ip": resolved_ip,
                "model": device_model.strip() or "Android",
                "is_usb": is_usb,
            },
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )
    _log_security_event("Cihaz Bağlandı", f"{device_model.strip() or 'Android'} ({'USB' if is_usb else resolved_ip})")
    async def _send_loop() -> None:
        while True:
            await websocket.send_json(collect_system_telemetry())
            await asyncio.sleep(1.5)

    async def _recv_loop() -> None:
        while True:
            msg = await websocket.receive()
            if msg.get("type") == "websocket.disconnect":
                raise WebSocketDisconnect()

    send_task = asyncio.create_task(_send_loop())
    recv_task = asyncio.create_task(_recv_loop())
    try:
        done, pending = await asyncio.wait(
            {send_task, recv_task},
            return_when=asyncio.FIRST_COMPLETED,
        )
        for task in pending:
            task.cancel()
        for task in done:
            exc = task.exception()
            if exc and not isinstance(exc, WebSocketDisconnect):
                raise exc
    except WebSocketDisconnect:
        pass
    finally:
        send_task.cancel()
        recv_task.cancel()
        if conn_id == _active_telemetry_id:
            try:
                active_file.unlink(missing_ok=True)
            except Exception:
                pass
            terminate_phone_desktop()
            terminate_camera_desktop()


@app.websocket("/ws/input")
async def input_ws(
    websocket: WebSocket,
    token: str | None = Query(default=None),
) -> None:
    if not _is_valid_token(token):
        await websocket.accept()
        await websocket.close(code=1008, reason="Unauthorized")
        return
    await websocket.accept()
    try:
        while True:
            payload = await websocket.receive_json()
            event_type = payload.get("type")
            if event_type == "move":
                move_mouse(int(payload.get("dx", 0)), int(payload.get("dy", 0)))
            elif event_type == "click":
                mouse_click(str(payload.get("button", "left")))
            elif event_type == "scroll":
                mouse_scroll(int(payload.get("delta", 0)))
            elif event_type == "text":
                text = str(payload.get("text", ""))
                if text:
                    type_unicode_text(text)
            elif event_type == "key":
                press_special_key(str(payload.get("key", "")))
    except WebSocketDisconnect:
        pass


@app.websocket("/ws/screen")
async def screen_ws(
    websocket: WebSocket,
    token: str | None = Query(default=None),
    monitor_index: int = Query(default=1),
) -> None:
    if not _is_valid_token(token):
        await websocket.accept()
        await websocket.close(code=1008, reason="Unauthorized")
        return
    await websocket.accept()
    try:
        while True:
            frame = await asyncio.to_thread(capture_screen_jpeg, monitor_index)
            await websocket.send_bytes(frame)
            await asyncio.sleep(0.08)
    except WebSocketDisconnect:
        pass


@app.websocket("/ws/camera")
async def camera_ws(websocket: WebSocket) -> None:
    await handle_camera_ws(websocket, _is_valid_token)


@app.websocket("/ws/audio")
async def audio_ws(websocket: WebSocket) -> None:
    await handle_audio_ws(websocket, _is_valid_token)


@app.websocket("/ws/audio_listen")
async def audio_listen_ws(websocket: WebSocket) -> None:
    await handle_audio_listen_ws(websocket)


@app.websocket("/ws/phone/screen")
async def phone_screen_ws(websocket: WebSocket) -> None:
    await handle_phone_screen_ws(websocket)
