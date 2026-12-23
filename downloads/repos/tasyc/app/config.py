from __future__ import annotations

import secrets
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
TOKEN_FILE = BASE_DIR / ".pcc_token"
DEFAULT_HOST = "0.0.0.0"
DEFAULT_PORT = 8765


def get_or_create_pairing_token() -> str:
    """Load persistent pairing token or generate a new cryptographically random one."""
    if TOKEN_FILE.exists():
        token = TOKEN_FILE.read_text(encoding="utf-8").strip()
        if token:
            return token
    token = secrets.token_urlsafe(24)
    TOKEN_FILE.write_text(token, encoding="utf-8")
    return token
