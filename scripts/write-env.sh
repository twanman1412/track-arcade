#!/usr/bin/env bash
# Writes .env from .env.example with demo mode on, unless there is a .env.
set -euo pipefail

cd "$(dirname "$0")/.."

if [[ -f .env ]]; then
    echo ".env exists; leaving it untouched."
    exit 0
fi

sed -e 's/^DEMO_MODE=.*/DEMO_MODE=true/' .env.example > .env
echo "Wrote .env (DEMO_MODE=true). Set SPOTIFY_CLIENT_ID to play with Spotify."
