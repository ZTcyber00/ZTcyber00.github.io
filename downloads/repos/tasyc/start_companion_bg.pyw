"""Standalone background runner for Tasyc PC Companion (no console window, auto-restarts)."""

from __future__ import annotations

import subprocess
import sys
import time
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
PYTHON_EXE = BASE_DIR / ".venv" / "Scripts" / "python.exe"
LOG_FILE = BASE_DIR / "companion.log"


def main() -> None:
    creationflags = 0x08000000  # CREATE_NO_WINDOW
    while True:
        with LOG_FILE.open("a", encoding="utf-8") as log_handle:
            proc = subprocess.Popen(
                [
                    str(PYTHON_EXE),
                    "-m",
                    "uvicorn",
                    "app.main:app",
                    "--host",
                    "0.0.0.0",
                    "--port",
                    "8765",
                ],
                cwd=str(BASE_DIR),
                stdout=log_handle,
                stderr=log_handle,
                creationflags=creationflags,
            )
            proc.wait()
        time.sleep(2)


if __name__ == "__main__":
    main()
