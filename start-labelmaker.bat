@echo off
setlocal
title Labelmaker server
rem Run from this script's folder, wherever it is double-clicked from.
cd /d "%~dp0"

rem Usage:  start-labelmaker.bat           start (installs/builds only when needed)
rem         start-labelmaker.bat rebuild   rebuild first, after changing the code

where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Install the LTS version from https://nodejs.org and try again.
  goto :fail
)

if not exist "node_modules\" (
  echo Installing dependencies ^(first run only^)...
  call npm ci
  if errorlevel 1 goto :fail
)

if /i "%~1"=="rebuild" if exist ".next\BUILD_ID" del ".next\BUILD_ID"

if not exist ".next\BUILD_ID" (
  echo Building the app ^(first run, or after "rebuild"^)...
  call npm run build
  if errorlevel 1 goto :fail
)

echo.
echo Labelmaker is starting at http://localhost:3000
echo Keep this window open while printing labels. Close it to stop the server.
echo.
call npm start
if errorlevel 1 (
  echo If the error mentions EADDRINUSE, Labelmaker or another app is already using port 3000.
  goto :fail
)
goto :eof

:fail
echo.
echo Labelmaker did not start. See the messages above.
pause
exit /b 1
