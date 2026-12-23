#!/usr/bin/env sh
# Start Tokscale Workbench. On the first run this installs the Tokscale backend
# (CLI + native core) and builds the web UI. Then it checks the backend, scans
# this PC, serves the dashboard locally, and opens the browser.
set -eu

cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is required. Install Node.js 20.19 or newer from https://nodejs.org and run this again." >&2
  exit 1
fi

exec node scripts/launch.mjs "$@"
