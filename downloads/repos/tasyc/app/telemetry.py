from __future__ import annotations

import os
import platform
import socket
import time
from typing import Any

import psutil


_cached_ip: str = "127.0.0.1"
_cached_ip_at: float = 0.0


def _get_local_ipv4() -> str:
    """Best-effort LAN IPv4 discovery cached for 30s to avoid per-tick socket creation."""
    global _cached_ip, _cached_ip_at
    now = time.monotonic()
    if now - _cached_ip_at < 30.0:
        return _cached_ip
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.connect(("192.0.2.1", 80))
            _cached_ip = sock.getsockname()[0]
    except OSError:
        _cached_ip = "127.0.0.1"
    _cached_ip_at = now
    return _cached_ip


def collect_system_telemetry() -> dict[str, Any]:
    """Collect real-time CPU, RAM, disk, and network telemetry from the host PC."""
    cpu_freq = psutil.cpu_freq()
    vm = psutil.virtual_memory()
    disk_root = os.path.abspath(os.sep)
    disk = psutil.disk_usage(disk_root)
    net_io = psutil.net_io_counters()
    uptime_seconds = int(time.time() - psutil.boot_time())

    return {
        "hostname": socket.gethostname(),
        "os": f"{platform.system()} {platform.release()}",
        "local_ip": _get_local_ipv4(),
        "uptime_seconds": uptime_seconds,
        "cpu": {
            "percent": psutil.cpu_percent(interval=None),
            "cores_logical": psutil.cpu_count(logical=True) or 0,
            "cores_physical": psutil.cpu_count(logical=False) or 0,
            "freq_mhz": round(cpu_freq.current, 1) if cpu_freq else None,
        },
        "ram": {
            "used_gb": round(vm.used / (1024**3), 2),
            "total_gb": round(vm.total / (1024**3), 2),
            "percent": vm.percent,
        },
        "disk": {
            "mount": disk_root,
            "used_gb": round(disk.used / (1024**3), 1),
            "total_gb": round(disk.total / (1024**3), 1),
            "percent": disk.percent,
        },
        "network": {
            "bytes_sent_mb": round(net_io.bytes_sent / (1024**2), 2),
            "bytes_recv_mb": round(net_io.bytes_recv / (1024**2), 2),
        },
    }
