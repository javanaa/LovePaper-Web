@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [LovePaper] Node.js 22+ is required. Please install it from https://nodejs.org/
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [LovePaper] Installing dependencies...
  if exist "package-lock.json" (
    call npm ci --ignore-scripts
  ) else (
    call npm install --ignore-scripts --no-audit --no-fund
  )
  if errorlevel 1 (
    echo [LovePaper] Failed to install dependencies. Please make sure Node.js 22+ is installed.
    pause
    exit /b 1
  )
)

echo [LovePaper] Starting local server and opening browser...
node server.js --open --local
if errorlevel 1 (
  echo [LovePaper] Server exited with an error.
  pause
)
