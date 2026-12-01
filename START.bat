@echo off
chcp 65001 >nul
title Al-Zawraa Lab - START
cd /d "%~dp0"
echo.
echo  ==========================================================
echo     Al-Zawraa PHC Laboratory - starting...
echo  ==========================================================
echo.
where node >nul 2>nul
if errorlevel 1 goto nonode
node -e "require('node:sqlite')" >nul 2>nul
if errorlevel 1 goto oldnode
goto run

:nonode
echo  Node.js is not installed. Installing it automatically (needs internet)...
echo.
winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
if errorlevel 1 goto manual
echo.
echo  Node.js was installed. Close this window and double-click START.bat again.
pause
exit /b 0

:oldnode
echo  Your Node.js version is too old. Please install the LTS version.
goto manual

:manual
echo.
echo  Please download and install Node.js (LTS) from the page that will open,
echo  then double-click START.bat again.
start "" "https://nodejs.org/en/download"
pause
exit /b 1

:run
rem Open the browser a few seconds after the server starts
start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 3; Start-Process 'http://localhost:8080'"
cd server
:loop
node --no-warnings server.js
echo.
echo  Server stopped. Restarting in 5 seconds... (close this window to stop)
timeout /t 5 >nul
goto loop
