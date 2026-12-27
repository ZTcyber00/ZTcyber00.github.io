from __future__ import annotations

import getpass
import json
import os
import platform
import re
import shutil
import socket
import subprocess
import time
from datetime import datetime
from pathlib import Path
from typing import Any

import psutil

IS_WINDOWS = platform.system() == "Windows"
IS_LINUX = platform.system() == "Linux"

_cached_ip: str = "127.0.0.1"
_cached_ip_at: float = 0.0

_cached_static_hw: dict[str, Any] | None = None
_cached_static_hw_at: float = 0.0
_STATIC_CACHE_TTL = 60.0


def _run_cmd(cmd: list[str], timeout: float = 3.0) -> str:
    try:
        res = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=timeout,
            errors="replace",
        )
        if res.returncode == 0:
            return res.stdout.strip()
    except Exception:
        pass
    return ""


def _read_text(path: str | Path) -> str:
    try:
        return Path(path).read_text(encoding="utf-8", errors="replace").strip()
    except Exception:
        return ""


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


def _get_linux_distro() -> str:
    content = _read_text("/etc/os-release")
    if content:
        m = re.search(r'^PRETTY_NAME="?(.*?)"?$', content, re.MULTILINE)
        if m:
            return m.group(1)
    return f"{platform.system()} {platform.release()}"


def _get_cpu_static_info() -> dict[str, Any]:
    info: dict[str, Any] = {
        "model": platform.processor() or "Bilinmiyor",
        "vendor": "",
        "architecture": platform.machine(),
        "virtualization": "",
        "cache": {},
        "freq_min_mhz": None,
        "freq_max_mhz": None,
    }
    if IS_LINUX:
        out = _run_cmd(["lscpu"])
        if out:
            kv: dict[str, str] = {}
            for line in out.splitlines():
                if ":" in line:
                    k, v = line.split(":", 1)
                    kv[k.strip().lower()] = v.strip()
            if kv.get("model name"):
                info["model"] = kv["model name"]
            if kv.get("vendor id"):
                info["vendor"] = kv["vendor id"]
            if kv.get("architecture"):
                info["architecture"] = kv["architecture"]
            if kv.get("virtualization"):
                info["virtualization"] = kv["virtualization"]
            for cache_key, label in [
                ("l1d cache", "l1d"),
                ("l1i cache", "l1i"),
                ("l2 cache", "l2"),
                ("l3 cache", "l3"),
            ]:
                if kv.get(cache_key):
                    info["cache"][label] = kv[cache_key]
            for freq_key, target in [("cpu min mhz", "freq_min_mhz"), ("cpu max mhz", "freq_max_mhz")]:
                raw = kv.get(freq_key, "").replace(",", ".")
                try:
                    if raw:
                        info[target] = round(float(raw), 1)
                except ValueError:
                    pass
        if not info["model"] or info["model"] == info["architecture"]:
            cpuinfo = _read_text("/proc/cpuinfo")
            m = re.search(r"^model name\s*:\s*(.+)$", cpuinfo, re.MULTILINE)
            if m:
                info["model"] = m.group(1).strip()
    elif IS_WINDOWS:
        ps = _run_cmd(
            [
                "powershell.exe",
                "-NoProfile",
                "-Command",
                "Get-CimInstance Win32_Processor | Select-Object -First 1 Name,Manufacturer,MaxClockSpeed,L2CacheSize,L3CacheSize | ConvertTo-Json -Compress",
            ],
            timeout=5.0,
        )
        if ps:
            try:
                data = json.loads(ps)
                if isinstance(data, list):
                    data = data[0]
                if data.get("Name"):
                    info["model"] = str(data["Name"]).strip()
                if data.get("Manufacturer"):
                    info["vendor"] = str(data["Manufacturer"]).strip()
                if data.get("MaxClockSpeed"):
                    info["freq_max_mhz"] = float(data["MaxClockSpeed"])
                if data.get("L2CacheSize"):
                    info["cache"]["l2"] = f"{data['L2CacheSize']} KiB"
                if data.get("L3CacheSize"):
                    info["cache"]["l3"] = f"{data['L3CacheSize']} KiB"
            except Exception:
                pass
    return info


def _get_motherboard_info() -> dict[str, str]:
    if IS_LINUX:
        dmi = Path("/sys/class/dmi/id")
        return {
            "sys_vendor": _read_text(dmi / "sys_vendor"),
            "product_name": _read_text(dmi / "product_name"),
            "board_vendor": _read_text(dmi / "board_vendor"),
            "board_name": _read_text(dmi / "board_name"),
            "bios_vendor": _read_text(dmi / "bios_vendor"),
            "bios_version": _read_text(dmi / "bios_version"),
            "bios_date": _read_text(dmi / "bios_date"),
        }
    if IS_WINDOWS:
        ps = _run_cmd(
            [
                "powershell.exe",
                "-NoProfile",
                "-Command",
                (
                    "$b=Get-CimInstance Win32_BaseBoard | Select -First 1; "
                    "$bio=Get-CimInstance Win32_BIOS | Select -First 1; "
                    "$cs=Get-CimInstance Win32_ComputerSystem | Select -First 1; "
                    "@{sys_vendor=$cs.Manufacturer;product_name=$cs.Model;board_vendor=$b.Manufacturer;"
                    "board_name=$b.Product;bios_vendor=$bio.Manufacturer;bios_version=$bio.SMBIOSBIOSVersion;"
                    "bios_date=[string]$bio.ReleaseDate} | ConvertTo-Json -Compress"
                ),
            ],
            timeout=5.0,
        )
        if ps:
            try:
                data = json.loads(ps)
                return {k: str(v or "").strip() for k, v in data.items()}
            except Exception:
                pass
    return {
        "sys_vendor": "",
        "product_name": "",
        "board_vendor": "",
        "board_name": "",
        "bios_vendor": "",
        "bios_version": "",
        "bios_date": "",
    }


def _get_gpu_static_info() -> list[dict[str, Any]]:
    gpus: list[dict[str, Any]] = []
    if IS_LINUX:
        out = _run_cmd(["lspci", "-mm"])
        if out:
            for line in out.splitlines():
                if any(k in line for k in ("VGA compatible controller", "3D controller", "Display controller")):
                    fields = re.findall(r'"([^"]*)"', line)
                    pci_slot = line.split(" ", 1)[0]
                    vendor = fields[1] if len(fields) > 1 else ""
                    device = fields[2] if len(fields) > 2 else line
                    gpus.append(
                        {
                            "pci_slot": pci_slot,
                            "vendor": vendor,
                            "name": device,
                            "driver": "",
                            "vram_total_gb": None,
                            "vram_used_gb": None,
                            "vram_percent": None,
                            "busy_percent": None,
                            "temps": {},
                        }
                    )
        # Try reading driver and DRM card path
        drm_dir = Path("/sys/class/drm")
        if drm_dir.exists():
            cards = sorted(
                p for p in drm_dir.iterdir()
                if re.fullmatch(r"card\d+", p.name) and (p / "device").exists()
            )
            for idx, card in enumerate(cards):
                dev = card / "device"
                driver = ""
                try:
                    driver = (dev / "driver").resolve().name
                except Exception:
                    pass
                vram_total_str = _read_text(dev / "mem_info_vram_total")
                vram_total_gb = round(int(vram_total_str) / (1024**3), 2) if vram_total_str.isdigit() else None
                if idx < len(gpus):
                    gpus[idx]["card_path"] = str(dev)
                    gpus[idx]["driver"] = driver
                    gpus[idx]["vram_total_gb"] = vram_total_gb
                elif vram_total_gb is not None or driver:
                    gpus.append(
                        {
                            "pci_slot": "",
                            "vendor": "",
                            "name": f"GPU ({driver or card.name})",
                            "driver": driver,
                            "card_path": str(dev),
                            "vram_total_gb": vram_total_gb,
                            "vram_used_gb": None,
                            "vram_percent": None,
                            "busy_percent": None,
                            "temps": {},
                        }
                    )
    elif IS_WINDOWS:
        ps = _run_cmd(
            [
                "powershell.exe",
                "-NoProfile",
                "-Command",
                "Get-CimInstance Win32_VideoController | Select-Object Name,AdapterCompatibility,DriverVersion,AdapterRAM | ConvertTo-Json -Compress",
            ],
            timeout=5.0,
        )
        if ps:
            try:
                raw = json.loads(ps)
                items = raw if isinstance(raw, list) else [raw]
                for item in items:
                    vram = item.get("AdapterRAM")
                    vram_gb = round(int(vram) / (1024**3), 2) if isinstance(vram, (int, float)) and vram > 0 else None
                    gpus.append(
                        {
                            "pci_slot": "",
                            "vendor": str(item.get("AdapterCompatibility") or "").strip(),
                            "name": str(item.get("Name") or "GPU").strip(),
                            "driver": str(item.get("DriverVersion") or "").strip(),
                            "vram_total_gb": vram_gb,
                            "vram_used_gb": None,
                            "vram_percent": None,
                            "busy_percent": None,
                            "temps": {},
                        }
                    )
            except Exception:
                pass
    return gpus


def _get_physical_disks() -> list[dict[str, Any]]:
    disks: list[dict[str, Any]] = []
    if IS_LINUX:
        out = _run_cmd(["lsblk", "-d", "-b", "-o", "NAME,MODEL,SERIAL,SIZE,TYPE,ROTA,TRAN", "-J"])
        if out:
            try:
                data = json.loads(out)
                for dev in data.get("blockdevices", []):
                    if dev.get("type") != "disk":
                        continue
                    name = str(dev.get("name") or "")
                    if name.startswith(("loop", "ram", "zram")):
                        continue
                    size_bytes = int(dev.get("size") or 0)
                    size_gb = round(size_bytes / (1024**3), 1) if size_bytes else 0.0
                    tran = str(dev.get("tran") or "").lower()
                    rota = bool(dev.get("rota"))
                    if tran == "nvme" or name.startswith("nvme"):
                        media_type = "NVMe SSD"
                    elif tran == "usb":
                        media_type = "USB Depolama"
                    elif not rota:
                        media_type = "SSD"
                    else:
                        media_type = "HDD"
                    disks.append(
                        {
                            "name": name,
                            "model": str(dev.get("model") or name).strip(),
                            "media_type": media_type,
                            "transport": tran.upper() if tran else ("SSD" if not rota else "SATA"),
                            "size_gb": size_gb,
                            "serial": str(dev.get("serial") or "").strip(),
                        }
                    )
            except Exception:
                pass
    elif IS_WINDOWS:
        ps = _run_cmd(
            [
                "powershell.exe",
                "-NoProfile",
                "-Command",
                "Get-PhysicalDisk | Select-Object FriendlyName,MediaType,BusType,Size,SerialNumber | ConvertTo-Json -Compress",
            ],
            timeout=5.0,
        )
        if ps:
            try:
                raw = json.loads(ps)
                items = raw if isinstance(raw, list) else [raw]
                for item in items:
                    size_bytes = int(item.get("Size") or 0)
                    bus = str(item.get("BusType") or "").strip()
                    mtype = str(item.get("MediaType") or "").strip()
                    label = f"{bus} {mtype}".strip() if bus and mtype else (mtype or bus or "Disk")
                    disks.append(
                        {
                            "name": str(item.get("FriendlyName") or "Disk").strip(),
                            "model": str(item.get("FriendlyName") or "Disk").strip(),
                            "media_type": label,
                            "transport": bus,
                            "size_gb": round(size_bytes / (1024**3), 1) if size_bytes else 0.0,
                            "serial": str(item.get("SerialNumber") or "").strip(),
                        }
                    )
            except Exception:
                pass
    return disks


def _get_ram_modules() -> list[dict[str, Any]]:
    modules: list[dict[str, Any]] = []
    if IS_WINDOWS:
        ps = _run_cmd(
            [
                "powershell.exe",
                "-NoProfile",
                "-Command",
                "Get-CimInstance Win32_PhysicalMemory | Select-Object Manufacturer,PartNumber,Capacity,Speed,DeviceLocator | ConvertTo-Json -Compress",
            ],
            timeout=5.0,
        )
        if ps:
            try:
                raw = json.loads(ps)
                items = raw if isinstance(raw, list) else [raw]
                for item in items:
                    cap = int(item.get("Capacity") or 0)
                    modules.append(
                        {
                            "slot": str(item.get("DeviceLocator") or "").strip(),
                            "manufacturer": str(item.get("Manufacturer") or "").strip(),
                            "part_number": str(item.get("PartNumber") or "").strip(),
                            "size_gb": round(cap / (1024**3), 1) if cap else 0.0,
                            "speed_mhz": item.get("Speed"),
                        }
                    )
            except Exception:
                pass
    return modules


def _get_pci_peripherals() -> tuple[list[str], list[str]]:
    audio: list[str] = []
    net: list[str] = []
    if IS_LINUX:
        out = _run_cmd(["lspci"])
        for line in out.splitlines():
            parts = line.split(": ", 1)
            desc = parts[1].strip() if len(parts) == 2 else line
            low = line.lower()
            if "audio" in low:
                audio.append(desc)
            elif "ethernet" in low or "network" in low or "wireless" in low or "wi-fi" in low:
                net.append(desc)
    return audio, net


def _get_package_counts() -> dict[str, int]:
    counts: dict[str, int] = {}
    if IS_LINUX:
        if shutil.which("dpkg-query"):
            out = _run_cmd(["dpkg-query", "-f", ".\n", "-W"], timeout=4.0)
            if out:
                counts["dpkg"] = len(out.splitlines())
        if shutil.which("snap"):
            out = _run_cmd(["snap", "list"], timeout=3.0)
            if out:
                counts["snap"] = max(0, len(out.splitlines()) - 1)
        if shutil.which("flatpak"):
            out = _run_cmd(["flatpak", "list", "--app"], timeout=3.0)
            if out:
                counts["flatpak"] = len(out.splitlines())
    return counts


def _get_installed_runtimes() -> dict[str, str]:
    runtimes: dict[str, str] = {"Python": platform.python_version()}
    checks = [
        ("Git", ["git", "--version"]),
        ("Node.js", ["node", "--version"]),
        ("Docker", ["docker", "--version"]),
        ("ADB", ["adb", "version"]),
        ("GCC", ["gcc", "--version"]),
    ]
    for label, cmd in checks:
        if shutil.which(cmd[0]):
            out = _run_cmd(cmd, timeout=2.0)
            if out:
                first_line = out.splitlines()[0].strip()
                runtimes[label] = first_line[:80]
    return runtimes


def _get_static_hardware_info(force_refresh: bool = False) -> dict[str, Any]:
    global _cached_static_hw, _cached_static_hw_at
    now = time.monotonic()
    if not force_refresh and _cached_static_hw is not None and (now - _cached_static_hw_at) < _STATIC_CACHE_TTL:
        return _cached_static_hw

    audio_devs, pci_net_devs = _get_pci_peripherals()
    distro = _get_linux_distro() if IS_LINUX else f"{platform.system()} {platform.release()} ({platform.version()})"
    desktop_env = (
        os.environ.get("XDG_CURRENT_DESKTOP")
        or os.environ.get("DESKTOP_SESSION")
        or ("Windows Explorer" if IS_WINDOWS else "Bilinmiyor")
    )
    session_type = os.environ.get("XDG_SESSION_TYPE") or ("Windows" if IS_WINDOWS else "tty")
    shell = Path(os.environ.get("SHELL", os.environ.get("COMSPEC", ""))).name or "Bilinmiyor"

    try:
        username = getpass.getuser()
    except Exception:
        username = os.environ.get("USER") or os.environ.get("USERNAME") or ""

    from app.displays import list_displays

    _cached_static_hw = {
        "cpu_static": _get_cpu_static_info(),
        "motherboard": _get_motherboard_info(),
        "gpus_static": _get_gpu_static_info(),
        "physical_disks": _get_physical_disks(),
        "ram_modules": _get_ram_modules(),
        "audio_devices": audio_devs,
        "pci_network_devices": pci_net_devs,
        "displays": list_displays(),
        "software_static": {
            "distro": distro,
            "os_family": platform.system(),
            "kernel": platform.release(),
            "os_version": platform.version(),
            "architecture": platform.machine(),
            "username": username,
            "desktop_env": desktop_env,
            "session_type": session_type,
            "shell": shell,
            "python_version": platform.python_version(),
            "packages": _get_package_counts(),
            "runtimes": _get_installed_runtimes(),
        },
    }
    _cached_static_hw_at = now
    return _cached_static_hw


def _collect_temperatures() -> dict[str, list[dict[str, Any]]]:
    temps: dict[str, list[dict[str, Any]]] = {}
    if not hasattr(psutil, "sensors_temperatures"):
        return temps
    try:
        raw = psutil.sensors_temperatures() or {}
        for chip, entries in raw.items():
            items = []
            for e in entries:
                if e.current is None:
                    continue
                items.append(
                    {
                        "label": e.label or chip,
                        "current": round(float(e.current), 1),
                        "high": round(float(e.high), 1) if e.high and e.high < 300 else None,
                        "critical": round(float(e.critical), 1) if e.critical and e.critical < 300 else None,
                    }
                )
            if items:
                temps[chip] = items
    except Exception:
        pass
    return temps


def _collect_partitions() -> list[dict[str, Any]]:
    ignore_fs = {"squashfs", "tmpfs", "devtmpfs", "overlay", "autofs", "proc", "sysfs", "cgroup2", "fuse.portal"}
    by_device: dict[str, tuple[Any, Any]] = {}
    for p in psutil.disk_partitions(all=False):
        if p.fstype.lower() in ignore_fs:
            continue
        if p.mountpoint.startswith(("/snap/", "/run/", "/sys/", "/proc/")):
            continue
        if p.device.startswith("/dev/loop"):
            continue
        try:
            usage = psutil.disk_usage(p.mountpoint)
        except OSError:
            continue
        if usage.total == 0:
            continue
        # Deduplicate bind mounts for the same block device by keeping the shortest mountpoint
        prev = by_device.get(p.device)
        if prev is None or len(p.mountpoint) < len(prev[0].mountpoint):
            by_device[p.device] = (p, usage)

    partitions: list[dict[str, Any]] = []
    for _dev, (p, usage) in sorted(by_device.items(), key=lambda kv: kv[1][0].mountpoint):
        partitions.append(
            {
                "device": p.device,
                "mountpoint": p.mountpoint,
                "fstype": p.fstype,
                "total_gb": round(usage.total / (1024**3), 1),
                "used_gb": round(usage.used / (1024**3), 1),
                "free_gb": round(usage.free / (1024**3), 1),
                "percent": usage.percent,
            }
        )
    return partitions


def _collect_network_interfaces() -> list[dict[str, Any]]:
    stats = psutil.net_if_stats()
    addrs = psutil.net_if_addrs()
    io_per_nic = psutil.net_io_counters(pernic=True)
    result: list[dict[str, Any]] = []
    for name, addr_list in addrs.items():
        if name == "lo" or name.lower().startswith("loopback"):
            continue
        st = stats.get(name)
        ipv4 = ""
        ipv6 = ""
        mac = ""
        for a in addr_list:
            fam = getattr(a.family, "name", "")
            if fam == "AF_INET" and not ipv4:
                ipv4 = a.address
            elif fam == "AF_INET6" and not ipv6 and not a.address.startswith("fe80"):
                ipv6 = a.address.split("%")[0]
            elif fam in {"AF_LINK", "AF_PACKET"} and not mac:
                mac = a.address.replace("-", ":").upper()
        nic_io = io_per_nic.get(name)
        result.append(
            {
                "name": name,
                "is_up": bool(st.isup) if st else False,
                "speed_mbps": int(st.speed) if (st and st.speed) else 0,
                "ipv4": ipv4,
                "ipv6": ipv6,
                "mac": mac,
                "bytes_sent_mb": round(nic_io.bytes_sent / (1024**2), 2) if nic_io else 0.0,
                "bytes_recv_mb": round(nic_io.bytes_recv / (1024**2), 2) if nic_io else 0.0,
            }
        )
    result.sort(key=lambda x: (not x["is_up"], not bool(x["ipv4"]), x["name"]))
    return result


def collect_system_telemetry() -> dict[str, Any]:
    """Collect lightweight real-time telemetry (100% compatible with Tasyc Android APK)."""
    static = _get_static_hardware_info()
    cpu_static = static["cpu_static"]
    sw_static = static["software_static"]
    cpu_freq = psutil.cpu_freq()
    vm = psutil.virtual_memory()
    disk_root = os.path.abspath(os.sep)
    disk = psutil.disk_usage(disk_root)
    net_io = psutil.net_io_counters()
    uptime_seconds = int(time.time() - psutil.boot_time())

    # Show human-friendly OS + CPU model in existing `os` field so Android APK displays richer info immediately
    distro_short = sw_static["distro"].split("(")[0].strip()
    cpu_short = cpu_static["model"].replace("6-Core Processor", "").replace("Processor", "").strip()
    os_display = f"{distro_short} • {cpu_short}" if cpu_short and cpu_short != "Bilinmiyor" else distro_short

    return {
        "hostname": socket.gethostname(),
        "os": os_display,
        "local_ip": _get_local_ipv4(),
        "uptime_seconds": uptime_seconds,
        "cpu": {
            "model": cpu_static["model"],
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


def collect_full_system_info(force_refresh: bool = False) -> dict[str, Any]:
    """Collect complete hardware + software inventory and live telemetry."""
    static = _get_static_hardware_info(force_refresh=force_refresh)
    cpu_static = static["cpu_static"]
    sw_static = static["software_static"]
    cpu_freq = psutil.cpu_freq()
    vm = psutil.virtual_memory()
    swap = psutil.swap_memory()
    disk_io = psutil.disk_io_counters()
    net_io = psutil.net_io_counters()
    boot_ts = psutil.boot_time()
    uptime_seconds = int(time.time() - boot_ts)
    temps = _collect_temperatures()

    # Extract key temperatures
    cpu_temp = None
    for chip in ("k10temp", "coretemp", "zenpower", "cpu_thermal", "acpitz"):
        if chip in temps and temps[chip]:
            cpu_temp = temps[chip][0]["current"]
            break

    ram_temp = None
    for chip in ("spd5118", "jc42"):
        if chip in temps and temps[chip]:
            ram_temp = temps[chip][0]["current"]
            break

    nvme_temp = None
    if "nvme" in temps and temps["nvme"]:
        nvme_temp = temps["nvme"][0]["current"]

    # Enrich GPUs with live VRAM, busy %, and temperatures
    gpus: list[dict[str, Any]] = []
    amd_gpu_temps = {t["label"]: t["current"] for t in temps.get("amdgpu", [])}
    for g in static["gpus_static"]:
        gpu_entry = {k: v for k, v in g.items() if k != "card_path"}
        card_path = g.get("card_path")
        if card_path:
            dev = Path(card_path)
            v_tot = _read_text(dev / "mem_info_vram_total")
            v_used = _read_text(dev / "mem_info_vram_used")
            busy = _read_text(dev / "gpu_busy_percent")
            if v_tot.isdigit():
                tot_gb = round(int(v_tot) / (1024**3), 2)
                gpu_entry["vram_total_gb"] = tot_gb
                if v_used.isdigit():
                    used_gb = round(int(v_used) / (1024**3), 2)
                    gpu_entry["vram_used_gb"] = used_gb
                    gpu_entry["vram_percent"] = round((int(v_used) / max(1, int(v_tot))) * 100.0, 1)
            if busy.isdigit():
                gpu_entry["busy_percent"] = int(busy)
            if gpu_entry.get("driver") == "amdgpu" and amd_gpu_temps:
                gpu_entry["temps"] = amd_gpu_temps
        gpus.append(gpu_entry)

    # Enrich physical disks with NVMe temp
    physical_disks: list[dict[str, Any]] = []
    for d in static["physical_disks"]:
        entry = dict(d)
        if entry.get("media_type") == "NVMe SSD" and nvme_temp is not None:
            entry["temp_c"] = nvme_temp
        physical_disks.append(entry)

    load_avg: list[float] | None = None
    if hasattr(os, "getloadavg"):
        try:
            load_avg = [round(x, 2) for x in os.getloadavg()]
        except OSError:
            pass

    cached_bytes = getattr(vm, "cached", 0) or 0
    buffers_bytes = getattr(vm, "buffers", 0) or 0
    boot_dt = datetime.fromtimestamp(boot_ts).strftime("%d.%m.%Y %H:%M:%S")

    return {
        "hostname": socket.gethostname(),
        "local_ip": _get_local_ipv4(),
        "uptime_seconds": uptime_seconds,
        "boot_time": boot_dt,
        "cpu": {
            "model": cpu_static["model"],
            "vendor": cpu_static["vendor"],
            "architecture": cpu_static["architecture"],
            "cores_physical": psutil.cpu_count(logical=False) or 0,
            "cores_logical": psutil.cpu_count(logical=True) or 0,
            "percent": psutil.cpu_percent(interval=None),
            "per_core_percent": psutil.cpu_percent(interval=None, percpu=True),
            "freq_mhz": round(cpu_freq.current, 1) if cpu_freq else None,
            "freq_min_mhz": cpu_static["freq_min_mhz"] or (round(cpu_freq.min, 1) if (cpu_freq and cpu_freq.min) else None),
            "freq_max_mhz": cpu_static["freq_max_mhz"] or (round(cpu_freq.max, 1) if (cpu_freq and cpu_freq.max) else None),
            "cache": cpu_static["cache"],
            "virtualization": cpu_static["virtualization"],
            "load_avg": load_avg,
            "temp_c": cpu_temp,
        },
        "gpus": gpus,
        "ram": {
            "total_gb": round(vm.total / (1024**3), 2),
            "used_gb": round(vm.used / (1024**3), 2),
            "available_gb": round(vm.available / (1024**3), 2),
            "free_gb": round(vm.free / (1024**3), 2),
            "cached_gb": round((cached_bytes + buffers_bytes) / (1024**3), 2),
            "percent": vm.percent,
            "swap_total_gb": round(swap.total / (1024**3), 2),
            "swap_used_gb": round(swap.used / (1024**3), 2),
            "swap_percent": swap.percent,
            "temp_c": ram_temp,
            "modules": static["ram_modules"],
        },
        "storage": {
            "physical_disks": physical_disks,
            "partitions": _collect_partitions(),
            "io": {
                "read_mb": round(disk_io.read_bytes / (1024**2), 1) if disk_io else 0.0,
                "write_mb": round(disk_io.write_bytes / (1024**2), 1) if disk_io else 0.0,
            },
        },
        "motherboard": static["motherboard"],
        "software": {
            **sw_static,
            "hostname": socket.gethostname(),
            "boot_time": boot_dt,
            "uptime_seconds": uptime_seconds,
            "process_count": len(psutil.pids()),
        },
        "network": {
            "local_ip": _get_local_ipv4(),
            "bytes_sent_mb": round(net_io.bytes_sent / (1024**2), 2),
            "bytes_recv_mb": round(net_io.bytes_recv / (1024**2), 2),
            "interfaces": _collect_network_interfaces(),
            "pci_devices": static["pci_network_devices"],
        },
        "audio_devices": static["audio_devices"],
        "displays": static["displays"],
        "temperatures": temps,
    }
