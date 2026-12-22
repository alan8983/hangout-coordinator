#!/bin/sh
# Renders every frames/*.html to frames/png/*.png at 1920x1080 with headless Chrome.
# Usage: sh video/storyboards/render.sh
cd "$(dirname "$0")/frames" || exit 1
mkdir -p png
CHROME="/c/Program Files/Google/Chrome/Application/chrome.exe"
for f in *.html; do
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --window-size=1920,1080 \
    --virtual-time-budget=8000 --screenshot="$(cygpath -w "$PWD/png/${f%.html}.png")" \
    "file:///$(cygpath -m "$PWD/$f")" >/dev/null 2>&1
  echo "${f%.html}.png"
done
