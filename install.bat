@echo off
title RestoFlow - Installer
echo ========================================================
echo        RestoFlow POS & ERP - Installation Script
echo ========================================================
echo.

echo [1/3] Installing Python Backend Packages...
cd /d "%~dp0backend"
python -m pip install -r requirements.txt
if %errorlevel% neq 0 (
    echo Fallback installing direct pip packages...
    python -m pip install flask flask-cors flask-sqlalchemy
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
