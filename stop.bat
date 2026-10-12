@echo off
title RestoFlow - Stopping Servers
echo ========================================================
echo        RestoFlow POS ^& ERP - Stopping Servers
echo ========================================================
echo.

echo Stopping backend server (Port 5000)...
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 5000 -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }"

echo Stopping frontend server (Port 5173)...
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 5173 -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }"

echo.
echo ========================================================
echo RestoFlow servers have been stopped successfully.
echo ========================================================
echo.
ping 127.0.0.1 -n 3 > nul

