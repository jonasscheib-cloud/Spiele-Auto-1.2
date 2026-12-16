#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
GAME_FILE=""

for candidate in \
  "$SCRIPT_DIR/Spile-Auto.html" \
  "$SCRIPT_DIR/Spiele-Auto.html" \
  "$SCRIPT_DIR/dist/index.html" \
  "$SCRIPT_DIR/index.html"
do
  if [ -f "$candidate" ]; then
    GAME_FILE="$candidate"
    break
  fi
done

if [ -z "$GAME_FILE" ]; then
  echo "Fehler: Keine startbare Spieldatei in $SCRIPT_DIR gefunden." >&2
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
