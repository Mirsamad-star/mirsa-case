@echo off
chcp 65001 >nul
cd /d "%~dp0"
title MIRSA CASE
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Node.js is not installed. Install Node.js 22.5 or newer from https://nodejs.org
  echo Then run this file again.
  pause
  exit /b 1
)
rem open the browser after the server had time to start
start "" cmd /c "timeout /t 25 >nul & start "" http://localhost:3001"
call npm run all
pause
