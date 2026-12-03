#!/usr/bin/env bash
set -euo pipefail

export DISPLAY="${DISPLAY:-:99}"
export WINEPREFIX="${WINEPREFIX:-/root/.wine}"
export WINEDEBUG="${WINEDEBUG:--all}"

# Start headless virtual display for Win32 xash3d.exe spawned via Wine
if [ ! -e /tmp/.X99-lock ]; then
    Xvfb "$DISPLAY" -screen 0 640x480x16 -nolisten tcp >/tmp/xvfb.log 2>&1 &
fi

# Pre-initialize Wine prefix once to avoid cold-start delay on first room launch
if [ ! -d "$WINEPREFIX/drive_c" ]; then
    wineboot --init >/dev/null 2>&1 || true
fi

mkdir -p /app/web/runtime/db /app/web/runtime/https /app/web/runtime/rooms
cd /app/web
exec node server/index.mjs
