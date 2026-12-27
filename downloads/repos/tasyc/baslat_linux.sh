#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -x ".venv/bin/python" ]; then
  python3 -m venv .venv
  .venv/bin/pip install --upgrade pip -q
  .venv/bin/pip install -r requirements-linux.txt -q
fi

if [ -f ".pcc_token" ]; then
  echo "Eşleştirme Token'ı: $(cat .pcc_token)"
fi

echo "Tasyc PC Companion başlatılıyor: http://0.0.0.0:8765"
exec .venv/bin/python -m uvicorn app.main:app --host 0.0.0.0 --port 8765
