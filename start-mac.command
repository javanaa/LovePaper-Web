#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "[LovePaper] Node.js 22+ is required. Install from https://nodejs.org/"
  exit 1
fi

if [ ! -d "node_modules" ]; then
  echo "[LovePaper] Installing dependencies..."
  if [ -f "package-lock.json" ]; then
    npm ci --ignore-scripts
  else
    npm install --ignore-scripts --no-audit --no-fund
  fi
fi

echo "[LovePaper] Starting local server and opening browser..."
exec node server.js --open --local
