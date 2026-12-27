#!/usr/bin/env python3
"""
Zero v3.2 — Persistent Zero-Popup Wayland Screen Capture Daemon.
Uses org.freedesktop.portal.ScreenCast v5 (persist_mode=2 + restore_token) + GStreamer pipewiresrc.
- Saves restore_token to data/wayland_screen_token.txt so after ONE-TIME approval,
  even across full computer reboots, screen capture reconnects SILENTLY with ZERO popups!
- Controlled via JSON-lines on stdin/stdout:
  {"cmd":"connect","allowPrompt":false}
  {"cmd":"frame","mode":"full"|"live"}
  {"cmd":"status"}
  {"cmd":"disconnect"}
  {"cmd":"quit"}
"""
import base64
import io
import json
import os
import sys
import threading
import time
import uuid

import gi
gi.require_version("Gst", "1.0")
from gi.repository import Gio, GLib, Gst
from PIL import Image

Gst.init(None)

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(ROOT_DIR, "data")
TOKEN_FILE = os.path.join(DATA_DIR, "wayland_screen_token.txt")

PORTAL_BUS = "org.freedesktop.portal.Desktop"
PORTAL_PATH = "/org/freedesktop/portal/desktop"
SCREENCAST_IFACE = "org.freedesktop.portal.ScreenCast"
REQUEST_IFACE = "org.freedesktop.portal.Request"


def read_token():
    try:
        if os.path.exists(TOKEN_FILE):
            t = open(TOKEN_FILE, "r", encoding="utf-8").read().strip()
            return t or None
    except Exception:
        pass
    return None


def save_token(token):
    if not token:
        return
    try:
        os.makedirs(DATA_DIR, exist_ok=True)
        with open(TOKEN_FILE, "w", encoding="utf-8") as f:
            f.write(str(token).strip())
    except Exception:
        pass


def clear_token():
    try:
        if os.path.exists(TOKEN_FILE):
            os.remove(TOKEN_FILE)
    except Exception:
        pass


class WaylandScreenCapturer:
    def __init__(self):
        self.bus = Gio.bus_get_sync(Gio.BusType.SESSION, None)
        self.sender = self.bus.get_unique_name().lstrip(":").replace(".", "_")
        self.pipeline = None
        self.pw_fd = None
        self.session_handle = None
        self.connected = False
        self.latest_rgb = None
        self.latest_w = 0
        self.latest_h = 0
        self.latest_ts = 0.0
        self.lock = threading.Lock()
        self._loop = GLib.MainLoop()
        self._loop_thread = threading.Thread(target=self._loop.run, daemon=True)
        self._loop_thread.start()

    def _call_portal_request(self, method, params, timeout_sec=60):
        tok = f"zero_{uuid.uuid4().hex[:10]}"
        req_path = f"/org/freedesktop/portal/desktop/request/{self.sender}/{tok}"
        done = threading.Event()
        holder = {"code": -1, "results": {}}

        def on_response(_conn, _sender, _path, _iface, _signal, parameters, _user_data=None):
            code, results = parameters.unpack()
            holder["code"] = int(code)
            holder["results"] = results or {}
            done.set()

        sub_id = self.bus.signal_subscribe(
            PORTAL_BUS, REQUEST_IFACE, "Response", req_path, None,
            Gio.DBusSignalFlags.NO_MATCH_RULE, on_response, None,
        )
        try:
            # Inject handle_token into last a{sv} options dict
            params[-1]["handle_token"] = GLib.Variant("s", tok)
            sig = "(" + "".join(p[0] for p in params[:-1]) + "a{sv})"
            vals = [p[1] for p in params[:-1]] + [params[-1]]
            self.bus.call_sync(
                PORTAL_BUS, PORTAL_PATH, SCREENCAST_IFACE, method,
                GLib.Variant(sig, tuple(vals)), None, Gio.DBusCallFlags.NONE, 10000, None,
            )
            if not done.wait(timeout_sec):
                return {"error": f"Portal {method} zaman aşımına uğradı."}
            return holder
        finally:
            self.bus.signal_unsubscribe(sub_id)

    def _on_new_sample(self, sink):
        sample = sink.emit("pull-sample")
        if not sample:
            return Gst.FlowReturn.OK
        buf = sample.get_buffer()
        caps = sample.get_caps()
        s = caps.get_structure(0)
        w = s.get_value("width")
        h = s.get_value("height")
        ok, mapinfo = buf.map(Gst.MapFlags.READ)
        if ok:
            try:
                raw = bytes(mapinfo.data)
                with self.lock:
                    self.latest_rgb = raw
                    self.latest_w = int(w)
                    self.latest_h = int(h)
                    self.latest_ts = time.time()
            finally:
                buf.unmap(mapinfo)
        return Gst.FlowReturn.OK

    def disconnect(self):
        self.connected = False
        if self.pipeline:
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
        if self.session_handle:
            try:
                self.bus.call_sync(
                    PORTAL_BUS, self.session_handle, "org.freedesktop.portal.Session", "Close",
                    None, None, Gio.DBusCallFlags.NONE, 2000, None,
                )
            except Exception:
                pass
            self.session_handle = None
        with self.lock:
            self.latest_rgb = None
            self.latest_ts = 0.0

    def connect(self, allow_prompt=False):
        if self.connected and self.pipeline:
            return {"ok": True, "alreadyConnected": True, "hasToken": bool(read_token())}

        token = read_token()
        if not token and not allow_prompt:
            return {"ok": False, "needsConsent": True, "hasToken": False}

        self.disconnect()

        # 1. CreateSession
        sess_tok = f"zerosess_{uuid.uuid4().hex[:8]}"
        res1 = self._call_portal_request("CreateSession", [
            {"session_handle_token": GLib.Variant("s", sess_tok)}
        ], timeout_sec=10)
        if res1.get("error") or res1.get("code") != 0:
            return {"ok": False, "error": res1.get("error") or "CreateSession reddedildi."}
        session_handle = res1["results"].get("session_handle")
        if not session_handle:
            return {"ok": False, "error": "session_handle alınamadı."}
        self.session_handle = session_handle

        # 2. SelectSources (types=1 Monitor, persist_mode=2 Persist until revoked!)
        sel_opts = {
            "types": GLib.Variant("u", 1),
            "multiple": GLib.Variant("b", False),
            "cursor_mode": GLib.Variant("u", 2),
            "persist_mode": GLib.Variant("u", 2),
        }
        if token:
            sel_opts["restore_token"] = GLib.Variant("s", token)

        res2 = self._call_portal_request("SelectSources", [
            ("o", session_handle),
            sel_opts,
        ], timeout_sec=10)
        if res2.get("error") or res2.get("code") != 0:
            self.disconnect()
            return {"ok": False, "error": res2.get("error") or "SelectSources başarısız."}

        # 3. Start (silent if valid restore_token; one-time dialog if allow_prompt=True)
        res3 = self._call_portal_request("Start", [
            ("o", session_handle),
            ("s", ""),
            {},
        ], timeout_sec=60 if allow_prompt else 8)

        if res3.get("error") or res3.get("code") != 0:
            self.disconnect()
            if token and not allow_prompt:
                clear_token()
                return {"ok": False, "needsConsent": True, "error": "Eski ekran izni geçersiz, bir kez yeniden onay gerekli."}
            return {"ok": False, "needsConsent": True, "error": res3.get("error") or "Ekran izni iptal edildi."}

        new_token = res3["results"].get("restore_token")
        if new_token:
            save_token(new_token)

        streams = res3["results"].get("streams") or []
        if not streams:
            self.disconnect()
            return {"ok": False, "error": "Ekran akışı döndürülmedi."}
        node_id = int(streams[0][0])

        # 4. OpenPipeWireRemote -> file descriptor
        out_val, fd_list = self.bus.call_with_unix_fd_list_sync(
            PORTAL_BUS, PORTAL_PATH, SCREENCAST_IFACE, "OpenPipeWireRemote",
            GLib.Variant("(oa{sv})", (session_handle, {})),
            None, Gio.DBusCallFlags.NONE, 5000, None, None,
        )
        fd_idx = out_val.unpack()[0]
        raw_fd = fd_list.get(fd_idx)
        self.pw_fd = os.dup(raw_fd)

        # 5. Start low-CPU GStreamer PipeWire pipeline (2 FPS max -> RGB appsink!)
        pipe_desc = (
            f"pipewiresrc fd={self.pw_fd} path={node_id} do-timestamp=true keepalive-time=1000 "
            f"! videorate ! video/x-raw,framerate=2/1 "
            f"! videoconvert ! video/x-raw,format=RGB "
            f"! appsink name=sink emit-signals=true drop=true max-buffers=1 sync=false"
        )
        self.pipeline = Gst.parse_launch(pipe_desc)
        sink = self.pipeline.get_by_name("sink")
        sink.connect("new-sample", self._on_new_sample)
        self.pipeline.set_state(Gst.State.PLAYING)
        self.connected = True

        # Wait briefly (up to 2s) for first frame
        deadline = time.time() + 2.0
        while time.time() < deadline:
            with self.lock:
                if self.latest_rgb is not None:
                    break
            time.sleep(0.05)

        return {
            "ok": True,
            "connected": True,
            "hasToken": bool(read_token()),
            "width": self.latest_w,
            "height": self.latest_h,
        }

    def get_frame(self, mode="live"):
        if not self.connected:
            return {"ok": False, "error": "Ekran akışı bağlı değil.", "needsConsent": not bool(read_token())}

        # Wait briefly if pipeline just started
        deadline = time.time() + 1.5
        while time.time() < deadline:
            with self.lock:
                if self.latest_rgb is not None:
                    raw = self.latest_rgb
                    w, h = self.latest_w, self.latest_h
                    ts = self.latest_ts
                    break
            time.sleep(0.05)
        else:
            return {"ok": False, "error": "Ekran karesi henüz hazır değil."}

        img = Image.frombytes("RGB", (w, h), raw)
        out = io.BytesIO()

        if mode == "full":
            img.save(out, format="PNG", compress_level=3)
            b64 = base64.b64encode(out.getvalue()).decode("ascii")
            return {"ok": True, "mime": "image/png", "data": b64, "width": w, "height": h, "ageMs": int((time.time() - ts) * 1000)}

        # Live / compact JPEG (<= 44 KiB for WebRTC DataChannel, or 1024px crisp for Smart Mode)
        max_w = 1280 if mode == "smart" else 800
        max_h = 720 if mode == "smart" else 450
        scale = min(max_w / w, max_h / h, 1.0)
        nw, nh = max(2, int(round(w * scale))), max(2, int(round(h * scale)))
        resized = img.resize((nw, nh), Image.Resampling.LANCZOS)

        if mode == "smart":
            resized.save(out, format="JPEG", quality=82)
            b64 = base64.b64encode(out.getvalue()).decode("ascii")
            return {"ok": True, "mime": "image/jpeg", "data": b64, "width": w, "height": h, "ageMs": int((time.time() - ts) * 1000)}

        # Live WebRTC <= 44 KiB budget
        b64 = ""
        for q in (68, 52, 38, 26, 20):
            out = io.BytesIO()
            resized.save(out, format="JPEG", quality=q)
            raw_bytes = out.getvalue()
            if len(raw_bytes) <= 44_000 or q == 20:
                b64 = base64.b64encode(raw_bytes).decode("ascii")
                break
        return {"ok": True, "mime": "image/jpeg", "data": b64, "width": w, "height": h, "ageMs": int((time.time() - ts) * 1000)}


def main():
    cap = WaylandScreenCapturer()
    sys.stdout.write(json.dumps({"ready": True, "hasToken": bool(read_token())}) + "\n")
    sys.stdout.flush()

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
            cmd = req.get("cmd", "")
            if cmd == "status":
                res = {
                    "ok": True,
                    "connected": cap.connected,
                    "hasToken": bool(read_token()),
                    "width": cap.latest_w,
                    "height": cap.latest_h,
                }
            elif cmd == "connect":
                res = cap.connect(allow_prompt=bool(req.get("allowPrompt", False)))
            elif cmd == "frame":
                res = cap.get_frame(mode=str(req.get("mode", "live")))
            elif cmd == "disconnect":
                cap.disconnect()
                res = {"ok": True, "connected": False}
            elif cmd == "quit":
                cap.disconnect()
                sys.stdout.write(json.dumps({"ok": True, "quit": True}) + "\n")
                sys.stdout.flush()
                break
            else:
                res = {"ok": False, "error": f"Bilinmeyen komut: {cmd}"}
        except Exception as err:
            res = {"ok": False, "error": str(err)}
        sys.stdout.write(json.dumps(res) + "\n")
        sys.stdout.flush()


if __name__ == "__main__":
    main()
