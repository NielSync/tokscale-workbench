# Start Tokscale Workbench. On the first run this installs the Tokscale backend
# (CLI + native core) and builds the web UI. Then it checks the backend, scans
# this PC, serves the dashboard locally, and opens the browser.
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host 'Node.js is required. Install Node.js 20.19 or newer from https://nodejs.org and run this again.' -ForegroundColor Red
  exit 1
}

& node scripts/launch.mjs @args
exit $LASTEXITCODE
