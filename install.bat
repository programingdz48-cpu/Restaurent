@echo off
setlocal enabledelayedexpansion
title RestoFlow - Installer
echo ========================================================
echo        RestoFlow POS ^& ERP - Installation Script
echo ========================================================
echo.

rem Auto-detect and configure PATH for Node.js and Python
if exist "C:\Program Files\nodejs" set "PATH=C:\Program Files\nodejs;%PATH%"
if exist "%ProgramFiles%\nodejs" set "PATH=%ProgramFiles%\nodejs;%PATH%"
if exist "%LOCALAPPDATA%\Programs\node" set "PATH=%LOCALAPPDATA%\Programs\node;%PATH%"
if exist "%APPDATA%\npm" set "PATH=%APPDATA%\npm;%PATH%"

if exist "%LOCALAPPDATA%\Python\pythoncore-3.14-64" set "PATH=%LOCALAPPDATA%\Python\pythoncore-3.14-64;%LOCALAPPDATA%\Python\pythoncore-3.14-64\Scripts;%PATH%"
if exist "%LOCALAPPDATA%\Programs\Python\Python312" set "PATH=%LOCALAPPDATA%\Programs\Python\Python312;%LOCALAPPDATA%\Programs\Python\Python312\Scripts;%PATH%"
if exist "%LOCALAPPDATA%\Programs\Python\Python311" set "PATH=%LOCALAPPDATA%\Programs\Python\Python311;%LOCALAPPDATA%\Programs\Python\Python311\Scripts;%PATH%"
if exist "%LOCALAPPDATA%\Programs\Python\Python310" set "PATH=%LOCALAPPDATA%\Programs\Python\Python310;%LOCALAPPDATA%\Programs\Python\Python310\Scripts;%PATH%"
if exist "%LOCALAPPDATA%\Microsoft\WindowsApps" set "PATH=%PATH%;%LOCALAPPDATA%\Microsoft\WindowsApps"

echo Verifying requirements...
python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Python is not found. Please ensure Python is installed and added to PATH.
    pause
    exit /b 1
)

node -v >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not found. Please install Node.js from https://nodejs.org/
    pause
    exit /b 1
)

echo [OK] Python and Node.js detected!
echo.

echo [1/3] Installing Python Backend Packages...
cd /d "%~dp0backend"
python -m pip install -r requirements.txt
if %errorlevel% neq 0 (
    echo Fallback installing direct pip packages...
    python -m pip install flask flask-cors flask-sqlalchemy sqlalchemy
)

echo Seeding SQLite Database...
python seed.py

echo.
echo [2/3] Installing React Frontend npm packages...
cd /d "%~dp0frontend"
call npm install

echo.
echo [3/3] Verifying Assets...
if not exist "public\images" mkdir "public\images"

echo.
echo ========================================================
echo   Installation Completed Successfully!
echo   Double-click start.bat to launch RestoFlow!
echo ========================================================
echo.
pause

