#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
GAME_FILE="$SCRIPT_DIR/Spile-Auto.html"

if [ ! -f "$GAME_FILE" ]; then
  echo "Fehler: $GAME_FILE wurde nicht gefunden." >&2
  exit 1
fi

# Open in the default Linux browser (with clean fallbacks)
if command -v xdg-open >/dev/null 2>&1; then
  xdg-open "$GAME_FILE" >/dev/null 2>&1 &
elif command -v firefox >/dev/null 2>&1; then
  firefox "$GAME_FILE" >/dev/null 2>&1 &
elif command -v chromium >/dev/null 2>&1; then
  chromium "$GAME_FILE" >/dev/null 2>&1 &
elif command -v chromium-browser >/dev/null 2>&1; then
  chromium-browser "$GAME_FILE" >/dev/null 2>&1 &
elif command -v google-chrome >/dev/null 2>&1; then
  google-chrome "$GAME_FILE" >/dev/null 2>&1 &
elif command -v python3 >/dev/null 2>&1; then
  python3 -m webbrowser "file://$GAME_FILE" >/dev/null 2>&1 &
else
  echo "Kein Browser gefunden. Bitte öffne folgende Datei manuell im Browser:"
  echo "  $GAME_FILE"
  exit 1
fi
