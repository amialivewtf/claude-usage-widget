#!/bin/bash
# One-line installer for Claude Usage (macOS menu bar widget). Run it again to update.
# Installs into ~/.claude-usage-widget with its one dependency (Electron) and starts it.
set -eo pipefail

DIR="$HOME/.claude-usage-widget"
NEW="$DIR.new"
REPO="https://github.com/amialivewtf/claude-usage-widget/archive/refs/heads/main.tar.gz"
APP="$DIR/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron"

if [ "$(uname)" != "Darwin" ]; then echo "Claude Usage only runs on macOS."; exit 1; fi
if ! command -v npm >/dev/null 2>&1; then
  echo "Node.js is needed first. Install the LTS version from https://nodejs.org, then run this again."
  exit 1
fi

# Build the new copy to one side, so a failed download never touches a working install
trap 'rm -rf "$NEW"' EXIT
trap 'echo "✗ Something went wrong, so nothing was changed. Check your internet connection and run this again."' ERR
rm -rf "$NEW"
mkdir -p "$NEW"

echo "→ Downloading Claude Usage…"
curl -fsSL "$REPO" | tar -xz -C "$NEW" --strip-components=1

echo "→ Installing (this takes a minute the first time)…"
cd "$NEW"
npm install --no-fund --no-audit --loglevel=error </dev/null
# Electron fetches its app on first run; do that now so a problem shows up here
./node_modules/.bin/electron --version </dev/null >/dev/null

trap - ERR
echo "→ Starting…"
pkill -f "^$APP" && sleep 2 || true
rm -rf "$DIR"
mv "$NEW" "$DIR"
cd "$DIR"
nohup npm start </dev/null >/dev/null 2>&1 &
sleep 6

if ! pgrep -f "^$APP" >/dev/null; then
  echo "✗ Claude Usage was installed but didn't start. To see why, run:"
  echo "  cd ~/.claude-usage-widget && npm start"
  exit 1
fi

echo ""
echo "✓ Done! Look for the ring icon in your menu bar and click it to sign in."
echo "  To start it again later:  cd ~/.claude-usage-widget && npm start"
