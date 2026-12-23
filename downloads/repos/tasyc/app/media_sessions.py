from __future__ import annotations

import platform
from typing import Any


async def list_media_sessions() -> list[dict[str, Any]]:
    """List active Windows SMTC media sessions (e.g., Chrome, Spotify, VLC)."""
    if platform.system() != "Windows":
        return []

    from winrt.windows.media.control import GlobalSystemMediaTransportControlsSessionManager

    manager = await GlobalSystemMediaTransportControlsSessionManager.request_async()
    sessions = manager.get_sessions()
    result: list[dict[str, Any]] = []

    for idx, session in enumerate(sessions):
        app_id = session.source_app_user_model_id or f"session-{idx}"
        title = ""
        artist = ""
        status_name = "Unknown"
        try:
            props = await session.try_get_media_properties_async()
            if props:
                title = props.title or ""
                artist = props.artist or ""
        except Exception:
            pass
        try:
            playback = session.get_playback_info()
            if playback:
                status_name = playback.playback_status.name
        except Exception:
            pass

        result.append(
            {
                "id": app_id,
                "label": _friendly_app_name(app_id),
                "title": title,
                "artist": artist,
                "status": status_name,
            }
        )
    return result


async def control_media_session(session_id: str, action: str) -> bool:
    """Send play_pause, next, or prev directly to a specific Windows SMTC session."""
    if platform.system() != "Windows":
        return False

    from winrt.windows.media.control import GlobalSystemMediaTransportControlsSessionManager

    manager = await GlobalSystemMediaTransportControlsSessionManager.request_async()
    for session in manager.get_sessions():
        if session.source_app_user_model_id == session_id:
            if action == "play_pause":
                return bool(await session.try_toggle_play_pause_async())
            if action == "next":
                return bool(await session.try_skip_next_async())
            if action == "prev":
                return bool(await session.try_skip_previous_async())
    return False


def _friendly_app_name(app_id: str) -> str:
    base = app_id.split("!")[0].split("\\")[-1]
    if base.lower().endswith(".exe"):
        base = base[:-4]
    return base or app_id
