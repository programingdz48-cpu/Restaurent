@echo off
title RestoFlow Frontend (Port 5173)
cd /d "%~dp0"

rem Auto-detect PATH
if exist "C:\Program Files\nodejs" set "PATH=C:\Program Files\nodejs;%PATH%"
if exist "%ProgramFiles%\nodejs" set "PATH=%ProgramFiles%\nodejs;%PATH%"
if exist "%LOCALAPPDATA%\Programs\node" set "PATH=%LOCALAPPDATA%\Programs\node;%PATH%"
if exist "%APPDATA%\npm" set "PATH=%APPDATA%\npm;%PATH%"

echo ========================================================
echo Starting RestoFlow React Frontend Server (Port 5173)
echo ========================================================
cd /d "%~dp0frontend"
call npm run dev
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Frontend server stopped unexpectedly with code %errorlevel%.
    pause
)
