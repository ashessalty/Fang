#!/usr/bin/env bash
# Fang installer (Linux / macOS).
# Usage: bash install.sh
set -e

echo "=== Fang installer ==="

# 1. Node.js check
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is not installed. Install Node.js 22 or newer and run this again."
  exit 1
fi
NODE_VERSION="$(node --version)"
NODE_MAJOR="$(echo "$NODE_VERSION" | sed 's/^v//' | cut -d. -f1)"
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "Node $NODE_VERSION is too old. Fang needs Node.js 22 or newer."
  exit 1
fi
echo "Node $NODE_VERSION detected."

# 2. Make npm's git clones use HTTPS (GitHub over SSH is often blocked)
git config url."https://github.com/".insteadOf "ssh://git@github.com/"
export GIT_CONFIG_COUNT=1
export GIT_CONFIG_KEY_0="url.https://github.com/.insteadOf"
export GIT_CONFIG_VALUE_0="ssh://git@github.com/"

# 3. Dependencies
echo "Installing dependencies (this can take a while)..."
npm install --omit=optional --no-audit --no-fund

# 4. Configuration file
if [ ! -f .env ]; then
  cp .env.example .env
  echo "Created .env from .env.example (edit it to add your owners and API keys)."
fi

echo
echo "Done. Next steps:"
echo "  npm start      # connect to WhatsApp"
echo "  npm run qr     # pair with a QR code"
echo "  npm run code   # pair with a text code"
echo "  npm run tui    # terminal interface"
