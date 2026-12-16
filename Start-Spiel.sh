#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# 0. Desktop-Verknüpfung "Rennspiel (Auto)" & Git-Hooks lautlos prüfen/aktualisieren
if [ -f "$SCRIPT_DIR/scripts/setup-desktop-shortcut.sh" ]; then
  bash "$SCRIPT_DIR/scripts/setup-desktop-shortcut.sh" --silent >/dev/null 2>&1 || true
fi

if [ ! -f "$SCRIPT_DIR/electron/main.cjs" ]; then
  echo "Fehler: electron/main.cjs wurde in $SCRIPT_DIR nicht gefunden." >&2
  exit 1
fi

# Ensure Vite build output exists for Electron
if [ ! -f "$SCRIPT_DIR/dist/index.html" ]; then
  if command -v npm >/dev/null 2>&1; then
    echo "Baue Spiel-Assets (Vite Build)..."
    npx vite build
  else
    echo "Fehler: dist/index.html fehlt und npm ist nicht installiert." >&2
    exit 1
  fi
fi

# Start exclusively as standalone Electron desktop app (no web browser)
if [ -x "$SCRIPT_DIR/node_modules/.bin/electron" ]; then
  exec "$SCRIPT_DIR/node_modules/.bin/electron" "$SCRIPT_DIR"
elif command -v electron >/dev/null 2>&1; then
  exec electron "$SCRIPT_DIR"
elif command -v npx >/dev/null 2>&1; then
  exec npx electron "$SCRIPT_DIR"
else
  echo "Fehler: Electron wurde nicht gefunden. Bitte führe einmalig 'npm install' im Projektordner aus." >&2
  exit 1
fi
