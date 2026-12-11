#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"

echo "============================================================"
echo "  Petit Planet Architect — Full-Planet Studio & LAN Server"
echo "============================================================"

if [ ! -d "node_modules" ]; then
  echo "Installing dependencies..."
  npm install
fi

# Open browser shortly after Vite boots
(sleep 1.5 && open "http://localhost:5173") &

echo "Starting studio on http://localhost:5173 (LAN enabled for iPhone & Windows PC)..."
echo "Press Ctrl+C to stop."
exec npm run dev
