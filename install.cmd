@echo off
rem Install the Tokscale backend (CLI + native core) and build the Tokscale
rem Workbench web UI in this folder.
rem Pass --launch (or -Launch) to install and start everything.
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required. Install Node.js 20.19 or newer from https://nodejs.org and run this again.
  pause
  exit /b 1
)

set "ARGS=%*"
if /I "%~1"=="-Launch" set "ARGS=--launch %2 %3 %4 %5 %6 %7 %8 %9"
if /I "%~1"=="--launch" set "ARGS=--launch %2 %3 %4 %5 %6 %7 %8 %9"

node scripts\install.mjs %ARGS%
if errorlevel 1 pause
