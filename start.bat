@echo off
title RestoFlow Launcher
echo ========================================================
echo        Launching RestoFlow POS ^& ERP Application
echo ========================================================
echo.

rem Auto-detect Node.js
set NODE_PATH=
if exist "C:\Program Files\nodejs\node.exe"           set NODE_PATH=C:\Program Files\nodejs
if exist "%ProgramFiles%\nodejs\node.exe"             set NODE_PATH=%ProgramFiles%\nodejs
if exist "%LOCALAPPDATA%\Programs\node\node.exe"      set NODE_PATH=%LOCALAPPDATA%\Programs\node

if "%NODE_PATH%"=="" (
    echo [ERROR] Node.js not found. Please install Node.js from https://nodejs.org/
    pause
    exit /b 1
)

rem Auto-detect Python
set PYTHON_PATH=
if exist "%LOCALAPPDATA%\Python\pythoncore-3.14-64\python.exe"   set PYTHON_PATH=%LOCALAPPDATA%\Python\pythoncore-3.14-64
if exist "%LOCALAPPDATA%\Programs\Python\Python312\python.exe"   set PYTHON_PATH=%LOCALAPPDATA%\Programs\Python\Python312
if exist "%LOCALAPPDATA%\Programs\Python\Python311\python.exe"   set PYTHON_PATH=%LOCALAPPDATA%\Programs\Python\Python311
if exist "%LOCALAPPDATA%\Programs\Python\Python310\python.exe"   set PYTHON_PATH=%LOCALAPPDATA%\Programs\Python\Python310
if exist "C:\Python312\python.exe"                               set PYTHON_PATH=C:\Python312
if exist "C:\Python311\python.exe"                               set PYTHON_PATH=C:\Python311

if "%PYTHON_PATH%"=="" (
    echo [ERROR] Python not found. Please run install.bat first.
    pause
    exit /b 1
)

echo [OK] Found Node.js at: %NODE_PATH%
echo [OK] Found Python at: %PYTHON_PATH%
echo.

rem Kill any existing processes on ports 5000 and 5173
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 5000,5173 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }" >nul 2>&1
ping 127.0.0.1 -n 2 > nul

echo Starting Python Flask Backend Server (Port 5000)...
start "RestoFlow Backend (Port 5000)" cmd /k "set PATH=%PYTHON_PATH%;%PYTHON_PATH%\Scripts;%PATH% && cd /d "%~dp0backend" && python app.py"

echo Starting React Vite Frontend Server (Port 5173)...
start "RestoFlow Frontend (Port 5173)" cmd /k "set PATH=%NODE_PATH%;%PATH% && cd /d "%~dp0frontend" && npm run dev"

rem Wait for servers to initialize
ping 127.0.0.1 -n 5 > nul

echo.
echo ========================================================
echo RestoFlow is now running!
echo Local PC Access: http://localhost:5173
echo.
echo Default Login Credentials:
echo   Manager: username: abdou   ^| password: abdou2026djilali
echo   Cashier: username: cashier ^| password: 123
echo   Chef:    username: chef    ^| password: 123
echo.
echo Mobile Access: Open the Sidebar and click QR Code to get
echo   the Wi-Fi or Hotspot network link.
echo.
echo Run stop.bat to shut down the application.
echo ========================================================
echo.

echo Opening RestoFlow in browser...
start http://localhost:5173

pause
