#!/bin/bash
# One-line installer for Claude Usage (macOS menu bar widget).
# Downloads the app into ~/.claude-usage-widget, installs its one dependency (Electron) and starts it.
set -e

DIR="$HOME/.claude-usage-widget"
REPO="https://github.com/amialivewtf/claude-usage-widget/archive/refs/heads/main.tar.gz"

if [ "$(uname)" != "Darwin" ]; then echo "Claude Usage only runs on macOS."; exit 1; fi
if ! command -v npm >/dev/null 2>&1; then
  echo "Node.js is needed first. Install the LTS version from https://nodejs.org, then run this again."
  exit 1
fi

echo "→ Downloading Claude Usage…"
rm -rf "$DIR"
mkdir -p "$DIR"
curl -fsSL "$REPO" | tar -xz -C "$DIR" --strip-components=1

echo "→ Installing (this takes a minute the first time)…"
cd "$DIR"
npm install --no-fund --no-audit --loglevel=error

echo "→ Starting…"
nohup npm start >/dev/null 2>&1 &

echo ""
echo "✓ Done! Look for the ring icon in your menu bar and click it to sign in."
echo "  To start it again later:  cd ~/.claude-usage-widget && npm start"
