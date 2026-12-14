@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 20 or newer is required. https://nodejs.org/
  pause
  exit /b 1
)
node -e "if (!(+process.versions.node.split('.')[0] >= 20)) process.exit(1)"
if errorlevel 1 (
  echo Node.js 20 or newer is required.
  pause
  exit /b 1
)
if not exist "data\generated\passive-tree.json" (
  node scripts\sync-tree.mjs
  if errorlevel 1 (
    echo Tree synchronization failed. Check Internet connection.
    pause
    exit /b 1
  )
)
node scripts\serve.mjs --open
pause
