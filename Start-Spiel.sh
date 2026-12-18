#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# 0. Desktop-Verknüpfung "Rennspiel (Auto)" & Git-Hooks lautlos prüfen/aktualisieren
if [ -f "$SCRIPT_DIR/scripts/setup-desktop-shortcut.sh" ]; then
  bash "$SCRIPT_DIR/scripts/setup-desktop-shortcut.sh" --silent >/dev/null 2>&1 || true
fi

# 1. Eigenständige Linux-AppImage bevorzugen (läuft ohne Node.js/npm)
for appimage in \
  "$SCRIPT_DIR/linux-app/Spiele-Auto-1.6-Linux-x86_64.AppImage" \
  "$SCRIPT_DIR/release/Spiele-Auto-1.6-Linux-x86_64.AppImage"; do
  if [ -f "$appimage" ]; then
    chmod +x "$appimage" 2>/dev/null || true
    exec "$appimage" --no-sandbox "$@"
  fi
done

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
  exec "$SCRIPT_DIR/node_modules/.bin/electron" --no-sandbox "$SCRIPT_DIR" "$@"
elif command -v electron >/dev/null 2>&1; then
  exec electron --no-sandbox "$SCRIPT_DIR" "$@"
elif command -v npx >/dev/null 2>&1; then
  exec npx electron --no-sandbox "$SCRIPT_DIR" "$@"
else
  echo "Fehler: Electron wurde nicht gefunden. Bitte führe einmalig 'npm install' im Projektordner aus." >&2
  exit 1
fi
