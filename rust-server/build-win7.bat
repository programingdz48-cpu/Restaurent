@echo off
title RestoFlow - Windows 7 Release Builder
echo ========================================================
echo   Building RestoFlow Standalone Server for Windows 7
echo ========================================================
echo.

where rustup >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] rustup not found. Please install Rust first.
    pause
    exit /b 1
)

echo [1/3] Checking Rust 1.75.0 (Last Tier-1 Windows 7 Toolchain)...
rustup toolchain list | findstr /C:"1.75.0" >nul
if %errorlevel% neq 0 (
    echo Installing Rust 1.75.0-x86_64-pc-windows-msvc...
    rustup toolchain install 1.75.0-x86_64-pc-windows-msvc
    if %errorlevel% neq 0 (
        echo [ERROR] Failed to install Rust 1.75.0 toolchain.
        pause
        exit /b 1
    )
)

echo [2/3] Building Frontend Production Bundle...
cd /d "%~dp0..\frontend"
call npm run build
if %errorlevel% neq 0 (
    echo [ERROR] Frontend build failed.
    pause
    exit /b 1
)

echo [3/3] Compiling Release .exe with 1.75-compatible Cargo.lock...
cd /d "%~dp0"
cargo +1.75.0-x86_64-pc-windows-msvc build --release
if %errorlevel% neq 0 (
    echo [ERROR] Rust build failed.
    pause
    exit /b 1
)

echo.
echo ========================================================
echo   SUCCESS! Output binary:
echo   %~dp0target\release\restoflow-server.exe
echo ========================================================
pause
