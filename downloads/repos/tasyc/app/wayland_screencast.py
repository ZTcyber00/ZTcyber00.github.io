#!/usr/bin/env python3
"""Wayland desktop screen streamer using XDG Desktop Portal ScreenCast + PipeWire + GStreamer.

Runs under system /usr/bin/python3 (which provides PyGObject Gio/GLib/Gst) and writes
length-prefixed (4-byte big-endian uint32) JPEG frames to stdout.
"""

from __future__ import annotations

import os
import secrets
import signal
import struct
import sys
from pathlib import Path

import gi

gi.require_version("Gst", "1.0")
from gi.repository import Gio, GLib, Gst  # noqa: E402

PORTAL_BUS = "org.freedesktop.portal.Desktop"
PORTAL_PATH = "/org/freedesktop/portal/desktop"
SCREENCAST_IFACE = "org.freedesktop.portal.ScreenCast"
REQUEST_IFACE = "org.freedesktop.portal.Request"

BASE_DIR = Path(__file__).resolve().parent.parent
TOKEN_FILE = BASE_DIR / ".wayland_screencast_token"


def _log(msg: str) -> None:
    sys.stderr.write(f"[wayland_screencast] {msg}\n")
    sys.stderr.flush()


class WaylandScreenCaster:
    def __init__(self, width: int = 960, height: int = 540, fps: int = 12, quality: int = 62) -> None:
        self.width = width
        self.height = height
        self.fps = fps
        self.quality = quality
        self.loop = GLib.MainLoop()
        self.bus = Gio.bus_get_sync(Gio.BusType.SESSION, None)
        self.sender = self.bus.get_unique_name().lstrip(":").replace(".", "_")
        self.session_handle: str | None = None
        self.pipeline: Gst.Pipeline | None = None
        self.pw_fd: int | None = None
        self.stdout_buf = sys.stdout.buffer

    def _new_token(self, prefix: str) -> tuple[str, str]:
        token = f"{prefix}_{secrets.token_hex(6)}"
        path = f"/org/freedesktop/portal/desktop/request/{self.sender}/{token}"
        return token, path

    def _portal_call(self, method: str, params: GLib.Variant, on_response) -> None:
        req_token, req_path = self._new_token(method.lower())
        sub_id_holder: list[int] = []

        def _handle_signal(_conn, _sender, _path, _iface, _sig, sig_params):
            if sub_id_holder:
                self.bus.signal_unsubscribe(sub_id_holder[0])
                sub_id_holder.clear()
            response_code = sig_params.get_child_value(0).get_uint32()
            results = sig_params.get_child_value(1).unpack()
            on_response(response_code, results)

        sub_id = self.bus.signal_subscribe(
            PORTAL_BUS,
            REQUEST_IFACE,
            "Response",
            req_path,
            None,
            Gio.DBusSignalFlags.NO_MATCH_RULE,
            _handle_signal,
        )
        sub_id_holder.append(sub_id)

        # Inject handle_token into the last dict argument
        try:
            self.bus.call_sync(
                PORTAL_BUS,
                PORTAL_PATH,
                SCREENCAST_IFACE,
                method,
                params,
                None,
                Gio.DBusCallFlags.NONE,
                10000,
                None,
            )
        except Exception as exc:
            _log(f"Portal call {method} failed: {exc}")
            self.stop()

    def start(self) -> None:
        session_token = f"tasyc_sc_{secrets.token_hex(6)}"
        req_token, req_path = self._new_token("create")
        sub_id_holder: list[int] = []

        def _on_created(_conn, _sender, _path, _iface, _sig, sig_params):
            if sub_id_holder:
                self.bus.signal_unsubscribe(sub_id_holder[0])
                sub_id_holder.clear()
            code = sig_params.get_child_value(0).get_uint32()
            results = sig_params.get_child_value(1).unpack()
            if code != 0:
                _log(f"CreateSession rejected (code={code})")
                self.stop()
                return
            self.session_handle = results.get("session_handle")
            _log(f"Session created: {self.session_handle}")
            self._select_sources()

        sub_id_holder.append(
            self.bus.signal_subscribe(
                PORTAL_BUS,
                REQUEST_IFACE,
                "Response",
                req_path,
                None,
                Gio.DBusSignalFlags.NO_MATCH_RULE,
                _on_created,
            )
        )

        opts = {
            "handle_token": GLib.Variant("s", req_token),
            "session_handle_token": GLib.Variant("s", session_token),
        }
        self.bus.call_sync(
            PORTAL_BUS,
            PORTAL_PATH,
            SCREENCAST_IFACE,
            "CreateSession",
            GLib.Variant("(a{sv})", (opts,)),
            None,
            Gio.DBusCallFlags.NONE,
            10000,
            None,
        )
        self.loop.run()

    def _select_sources(self) -> None:
        req_token, req_path = self._new_token("select")
        sub_id_holder: list[int] = []

        def _on_selected(_conn, _sender, _path, _iface, _sig, sig_params):
            if sub_id_holder:
                self.bus.signal_unsubscribe(sub_id_holder[0])
                sub_id_holder.clear()
            code = sig_params.get_child_value(0).get_uint32()
            if code != 0:
                _log(f"SelectSources rejected (code={code})")
                self.stop()
                return
            self._start_session()

        sub_id_holder.append(
            self.bus.signal_subscribe(
                PORTAL_BUS,
                REQUEST_IFACE,
                "Response",
                req_path,
                None,
                Gio.DBusSignalFlags.NO_MATCH_RULE,
                _on_selected,
            )
        )

        opts: dict[str, GLib.Variant] = {
            "handle_token": GLib.Variant("s", req_token),
            "types": GLib.Variant("u", 1),          # 1 = Monitor
            "multiple": GLib.Variant("b", False),
            "cursor_mode": GLib.Variant("u", 2),    # 2 = Embedded cursor
            "persist_mode": GLib.Variant("u", 2),   # 2 = Persist until explicitly revoked
        }
        if TOKEN_FILE.exists():
            saved = TOKEN_FILE.read_text(encoding="utf-8").strip()
            if saved:
                opts["restore_token"] = GLib.Variant("s", saved)

        self.bus.call_sync(
            PORTAL_BUS,
            PORTAL_PATH,
            SCREENCAST_IFACE,
            "SelectSources",
            GLib.Variant("(oa{sv})", (self.session_handle, opts)),
            None,
            Gio.DBusCallFlags.NONE,
            10000,
            None,
        )

    def _start_session(self) -> None:
        req_token, req_path = self._new_token("start")
        sub_id_holder: list[int] = []

        def _on_started(_conn, _sender, _path, _iface, _sig, sig_params):
            if sub_id_holder:
                self.bus.signal_unsubscribe(sub_id_holder[0])
                sub_id_holder.clear()
            code = sig_params.get_child_value(0).get_uint32()
            results = sig_params.get_child_value(1).unpack()
            if code != 0:
                _log(f"Start rejected/cancelled (code={code})")
                # Remove invalid restore token if any
                TOKEN_FILE.unlink(missing_ok=True)
                self.stop()
                return
            restore_token = results.get("restore_token")
            if restore_token:
                try:
                    TOKEN_FILE.write_text(str(restore_token), encoding="utf-8")
                except Exception:
                    pass
            streams = results.get("streams") or []
            if not streams:
                _log("No streams returned by portal")
                self.stop()
                return
            node_id = streams[0][0]
            _log(f"Stream ready: node_id={node_id}")
            self._open_pipewire_and_stream(int(node_id))

        sub_id_holder.append(
            self.bus.signal_subscribe(
                PORTAL_BUS,
                REQUEST_IFACE,
                "Response",
                req_path,
                None,
                Gio.DBusSignalFlags.NO_MATCH_RULE,
                _on_started,
            )
        )

        opts = {"handle_token": GLib.Variant("s", req_token)}
        self.bus.call_sync(
            PORTAL_BUS,
            PORTAL_PATH,
            SCREENCAST_IFACE,
            "Start",
            GLib.Variant("(osa{sv})", (self.session_handle, "", opts)),
            None,
            Gio.DBusCallFlags.NONE,
            10000,
            None,
        )

    def _open_pipewire_and_stream(self, node_id: int) -> None:
        res_variant, fd_list = self.bus.call_with_unix_fd_list_sync(
            PORTAL_BUS,
            PORTAL_PATH,
            SCREENCAST_IFACE,
            "OpenPipeWireRemote",
            GLib.Variant("(oa{sv})", (self.session_handle, {})),
            GLib.VariantType("(h)"),
            Gio.DBusCallFlags.NONE,
            10000,
            None,
            None,
        )
        fd_index = res_variant.get_child_value(0).get_handle()
        self.pw_fd = fd_list.get(fd_index)

        Gst.init(None)
        pipeline_desc = (
            f"pipewiresrc fd={self.pw_fd} path={node_id} do-timestamp=true keepalive-time=1000 ! "
            f"videoconvert ! videoscale ! "
            f"video/x-raw,width={self.width},height={self.height} ! "
            f"videorate ! video/x-raw,framerate={self.fps}/1 ! "
            f"jpegenc quality={self.quality} ! "
            f"appsink name=sink emit-signals=true max-buffers=1 drop=true sync=false"
        )
        self.pipeline = Gst.parse_launch(pipeline_desc)
        sink = self.pipeline.get_by_name("sink")
        sink.connect("new-sample", self._on_new_sample)

        gst_bus = self.pipeline.get_bus()
        gst_bus.add_signal_watch()
        gst_bus.connect("message::error", self._on_gst_error)
        gst_bus.connect("message::eos", lambda *_: self.stop())

        self.pipeline.set_state(Gst.State.PLAYING)
        _log("GStreamer pipeline playing")

    def _on_new_sample(self, sink) -> Gst.FlowReturn:
        sample = sink.emit("pull-sample")
        if sample is None:
            return Gst.FlowReturn.OK
        buf = sample.get_buffer()
        ok, map_info = buf.map(Gst.MapFlags.READ)
        if ok:
            try:
                data = bytes(map_info.data)
                self.stdout_buf.write(struct.pack(">I", len(data)))
                self.stdout_buf.write(data)
                self.stdout_buf.flush()
            except (BrokenPipeError, OSError):
                self.stop()
            finally:
                buf.unmap(map_info)
        return Gst.FlowReturn.OK

    def _on_gst_error(self, _bus, msg) -> None:
        err, dbg = msg.parse_error()
        _log(f"GStreamer error: {err} ({dbg})")
        self.stop()

    def stop(self) -> None:
        if self.pipeline is not None:
            try:
                self.pipeline.set_state(Gst.State.NULL)
            except Exception:
                pass
            self.pipeline = None
        if self.pw_fd is not None:
            try:
                os.close(self.pw_fd)
            except Exception:
                pass
            self.pw_fd = None
        if self.loop.is_running():
            self.loop.quit()


def main() -> None:
    caster = WaylandScreenCaster()
    signal.signal(signal.SIGTERM, lambda *_: caster.stop())
    signal.signal(signal.SIGINT, lambda *_: caster.stop())
    try:
        caster.start()
    except Exception as exc:
        _log(f"Fatal: {exc}")
        sys.exit(1)


if __name__ == "__main__":
    main()
