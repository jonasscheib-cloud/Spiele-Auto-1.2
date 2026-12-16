#!/usr/bin/env bash
set -euo pipefail

SILENT=0
for arg in "$@"; do
  if [ "$arg" = "--silent" ] || [ "$arg" = "-s" ]; then
    SILENT=1
  fi
done

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# 1. Install Git hooks silently if inside a Git repository
if [ -d "$PROJECT_DIR/.git/hooks" ] && [ -d "$PROJECT_DIR/.githooks" ]; then
  for hook in post-merge post-checkout; do
    if [ -f "$PROJECT_DIR/.githooks/$hook" ]; then
      cp -f "$PROJECT_DIR/.githooks/$hook" "$PROJECT_DIR/.git/hooks/$hook" 2>/dev/null || true
      chmod +x "$PROJECT_DIR/.git/hooks/$hook" 2>/dev/null || true
    fi
  done
fi

# 2. Resolve Desktop directory, target launcher, and icon
DESKTOP_DIR="${XDG_DESKTOP_DIR:-$HOME/Desktop}"
mkdir -p "$DESKTOP_DIR" 2>/dev/null || exit 0

TARGET_EXEC="$PROJECT_DIR/Start-Spiel.sh"
chmod +x "$TARGET_EXEC" 2>/dev/null || true

ICON_PATH="$PROJECT_DIR/icon.png"
[ -f "$ICON_PATH" ] || ICON_PATH="$PROJECT_DIR/build/icon.png"

DESKTOP_FILE="$DESKTOP_DIR/Rennspiel (Auto).desktop"
EXPECTED_CONTENT="[Desktop Entry]
Version=1.0
Type=Application
Name=Rennspiel (Auto)
Comment=Spiele Auto 1.5 — Eigenständige 3D Desktop-App
Exec=$TARGET_EXEC
Path=$PROJECT_DIR
Icon=$ICON_PATH
Terminal=false
Categories=Game;"

NEEDS_UPDATE=1
if [ -f "$DESKTOP_FILE" ] && [ -x "$DESKTOP_FILE" ]; then
  CURRENT_CONTENT="$(cat "$DESKTOP_FILE" 2>/dev/null || true)"
  if [ "$CURRENT_CONTENT" = "$EXPECTED_CONTENT" ]; then
    NEEDS_UPDATE=0
  fi
fi

if [ "$NEEDS_UPDATE" -eq 1 ]; then
  printf '%s\n' "$EXPECTED_CONTENT" > "$DESKTOP_FILE"
  chmod +x "$DESKTOP_FILE"
  if [ "$SILENT" -eq 0 ]; then
    echo "Desktop-Verknüpfung aktualisiert: $DESKTOP_FILE"
  fi
elif [ "$SILENT" -eq 0 ]; then
  echo "Desktop-Verknüpfung ist bereits aktuell: $DESKTOP_FILE"
fi
