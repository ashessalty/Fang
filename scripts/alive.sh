#!/bin/bash
# Keeps Fang alive: restarts it if it exits unexpectedly.
# index.js already restarts main.js on crashes; this covers the launcher
# itself dying. Exit codes 0 and 2 from index.js mean "stop on purpose".
# Usage: bash scripts/alive.sh [--server]

cd "$(dirname "$0")/.." || { echo "Could not enter the Fang folder."; exit 1; }

while true; do
    node index.js "$@"
    code=$?
    if [ "$code" -eq 0 ] || [ "$code" -eq 2 ]; then
        echo "Fang exited with code $code; not restarting."
        exit "$code"
    fi
    echo "Fang stopped (code $code). Restarting in 10s..."
    sleep 10
done
