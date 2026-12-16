#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DESKTOP_DIR="${XDG_DESKTOP_DIR:-$HOME/Desktop}"
mkdir -p "$DESKTOP_DIR"

ICON_PATH="$SCRIPT_DIR/icon.png"
[ -f "$ICON_PATH" ] || ICON_PATH="$SCRIPT_DIR/build/icon.png"

DESKTOP_FILE="$DESKTOP_DIR/Spiele Auto.desktop"
cat > "$DESKTOP_FILE" << EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=Spiele Auto
Comment=Spiele Auto 1.5 — Eigenständige 3D Desktop-App
Exec=$SCRIPT_DIR/Start-Spiel.sh
Path=$SCRIPT_DIR
Icon=$ICON_PATH
Terminal=false
Categories=Game;
EOF

chmod +x "$DESKTOP_FILE" "$SCRIPT_DIR/Start-Spiel.sh"
echo "Desktop-Verknüpfung erstellt: $DESKTOP_FILE"
