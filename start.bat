@echo off
title RestoFlow Launcher
echo ========================================================
echo        Launching RestoFlow POS & ERP Application
echo ========================================================
echo.

echo Starting Python Flask Backend Server (Port 5000)...
start "RestoFlow Backend (Port 5000)" cmd /k "cd /d "%~dp0backend" && python app.py"

echo Starting React Vite Frontend Server (Port 5173)...
start "RestoFlow Frontend (Port 5173)" cmd /k "cd /d "%~dp0frontend" && npm run dev"

echo Waiting for servers to initialize...
timeout /t 3 /nobreak > nul

echo Opening RestoFlow Web Application in browser...
start http://localhost:5173

echo.
echo ========================================================
echo RestoFlow is now running!
echo Frontend:    http://localhost:5173
echo Backend API: http://localhost:5000/api
echo ========================================================
echo.
pause
