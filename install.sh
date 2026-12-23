#!/usr/bin/env sh
# Install the Tokscale backend (CLI + native core) and build the Tokscale
# Workbench web UI in this folder.
# Run ./install.sh --launch to install and start everything in one step.
set -eu

cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is required. Install Node.js 20.19 or newer from https://nodejs.org and run this again." >&2
  exit 1
fi

exec node scripts/install.mjs "$@"
