@echo off
chcp 65001 >nul
title Al-Zawraa Lab Server
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Node.js is not installed.
  echo  Download and install the LTS version from https://nodejs.org then run this file again.
  echo.
  pause
  exit /b 1
)
:start
node --no-warnings server.js
echo.
echo  Server stopped. Restarting in 5 seconds... (close this window to stop)
timeout /t 5 >nul
goto start
