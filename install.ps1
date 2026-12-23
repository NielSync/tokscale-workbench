# Install the Tokscale backend (CLI + native core) and build the Tokscale
# Workbench web UI in this folder.
# Run .\install.ps1 -Launch to install and start everything in one step.
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host 'Node.js is required. Install Node.js 20.19 or newer from https://nodejs.org and run this again.' -ForegroundColor Red
  exit 1
}

$forward = @()
if ($args -contains '-Launch') {
  $forward = @('--launch') + ($args | Where-Object { $_ -ne '-Launch' })
} else {
  $forward = $args
}

& node scripts/install.mjs @forward
exit $LASTEXITCODE
