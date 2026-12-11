#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"

echo "============================================================"
echo "  Petit Planet Architect — Tracing-Paper Overlay (macOS)"
echo "============================================================"

if [ ! -x ".venv/bin/python" ]; then
  echo "Creating isolated Python environment (.venv)..."
  python3 -m venv .venv
  .venv/bin/pip install -q -r requirements.txt
fi

STUDIO_URL="${1:-http://127.0.0.1:5173}"
echo "Connecting to Studio at $STUDIO_URL ..."
echo "Click CALIBRATING · Lock on the top toolbar (or press L/F8) to toggle click-through."
exec .venv/bin/python petit_planet_overlay.py --url "$STUDIO_URL"
