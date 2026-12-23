from __future__ import annotations

from datetime import datetime
from pathlib import Path

from fastapi import APIRouter, HTTPException, Query, Request, WebSocket, WebSocketDisconnect, status
from fastapi.responses import FileResponse, HTMLResponse, Response, StreamingResponse
from pydantic import BaseModel

from app.camera_stream import CAPTURES_DIR, audio_broker, camera_broker, resolve_safe_file
from app.config import BASE_DIR

router = APIRouter()
STUDIO_TEMPLATE = BASE_DIR / "app" / "templates" / "camera_studio.html"


class FileListRequest(BaseModel):
    files: list[str]


@router.get("/api/v1/camera/status")
def camera_status() -> dict:
    return camera_broker.get_status()


@router.get("/camera.mjpeg")
async def camera_mjpeg() -> StreamingResponse:
    return StreamingResponse(
        camera_broker.mjpeg_generator(),
        media_type="multipart/x-mixed-replace; boundary=frame",
    )


@router.post("/api/v1/camera/snapshot")
def camera_snapshot() -> dict[str, str]:
    try:
        saved = camera_broker.save_snapshot()
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return {"status": "ok", "file": str(saved), "filename": saved.name}


@router.get("/api/v1/camera/media")
def camera_media(
    filter: str = Query(default="all"),
    sort: str = Query(default="newest"),
) -> dict:
    return camera_broker.list_media_detailed(filter_kind=filter, sort_by=sort)


@router.get("/api/v1/camera/thumb/{filename}")
def camera_thumbnail(filename: str) -> FileResponse:
    try:
        thumb = camera_broker.get_or_create_thumbnail(filename)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return FileResponse(thumb, media_type="image/jpeg")


@router.post("/api/v1/camera/video")
async def camera_video_upload(request: Request) -> dict[str, str]:
    data = await request.body()
    try:
        saved = camera_broker.save_video_bytes(data)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return {"status": "ok", "filename": saved.name}


@router.post("/api/v1/camera/trash")
def camera_move_to_trash(body: FileListRequest) -> dict:
    return camera_broker.move_to_trash(body.files)


@router.get("/api/v1/camera/trash")
def camera_list_trash() -> dict:
    return {"items": camera_broker.list_trash()}


@router.post("/api/v1/camera/trash/restore")
def camera_restore_trash(body: FileListRequest) -> dict:
    return camera_broker.restore_from_trash(body.files)


@router.delete("/api/v1/camera/trash")
def camera_delete_permanent(body: FileListRequest) -> dict:
    return camera_broker.delete_permanently(body.files)


@router.post("/api/v1/camera/download-zip")
def camera_download_zip(body: FileListRequest) -> Response:
    try:
        zip_bytes = camera_broker.build_zip_bytes(body.files)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    filename = f"nexora_media_{datetime.now().strftime('%Y%m%d_%H%M%S')}.zip"
    return Response(
        content=zip_bytes,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/captures/{filename}")
def get_capture_file(filename: str, download: int = Query(default=0)) -> FileResponse:
    try:
        target = resolve_safe_file(CAPTURES_DIR, filename)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    if not target.exists() or not target.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dosya bulunamadı")
    media_type = "video/webm" if target.suffix.lower() == ".webm" else "image/jpeg"
    headers = {"Content-Disposition": f'attachment; filename="{target.name}"'} if download == 1 else None
    return FileResponse(target, media_type=media_type, headers=headers)


@router.get("/api/v1/camera/view", response_class=HTMLResponse)
def camera_view_page() -> str:
    if not STUDIO_TEMPLATE.exists():
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Studio şablonu bulunamadı.")
    return STUDIO_TEMPLATE.read_text(encoding="utf-8")


async def handle_camera_ws(websocket: WebSocket, is_valid_token) -> None:
    token = websocket.query_params.get("token")
    if not is_valid_token(token):
        await websocket.close(code=1008, reason="Unauthorized")
        return
    await websocket.accept()
    camera_broker.mark_connected()
    try:
        while True:
            frame = await websocket.receive_bytes()
            await camera_broker.publish(frame)
    except WebSocketDisconnect:
        camera_broker.mark_disconnected()
    except Exception as exc:
        camera_broker.mark_disconnected(str(exc))


async def handle_audio_ws(websocket: WebSocket, is_valid_token) -> None:
    token = websocket.query_params.get("token")
    if not is_valid_token(token):
        await websocket.close(code=1008, reason="Unauthorized")
        return
    await websocket.accept()
    try:
        while True:
            chunk = await websocket.receive_bytes()
            await audio_broker.publish(chunk)
    except WebSocketDisconnect:
        pass


async def handle_audio_listen_ws(websocket: WebSocket) -> None:
    await websocket.accept()
    queue = audio_broker.subscribe()
    try:
        while True:
            chunk = await queue.get()
            await websocket.send_bytes(chunk)
    except WebSocketDisconnect:
        pass
    finally:
        audio_broker.unsubscribe(queue)
