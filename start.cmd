@echo off
rem Start Tokscale Workbench. On the first run this installs the Tokscale backend
rem (CLI + native core) and builds the web UI. Then it checks the backend, scans
rem this PC, serves the dashboard locally, and opens the browser.
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required. Install Node.js 20.19 or newer from https://nodejs.org and run this again.
  pause
  exit /b 1
)

node scripts\launch.mjs %*
if errorlevel 1 pause
