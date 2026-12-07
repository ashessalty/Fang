#!/bin/bash
# Starts Fang from anywhere.
# Usage: bash scripts/start.sh

cd "$(dirname "$0")/.." || { echo "Could not enter the Fang folder."; exit 1; }
exec npm start
