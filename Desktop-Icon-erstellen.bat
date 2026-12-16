@echo off
setlocal
set "SCRIPT_DIR=%~dp0"
if "%SCRIPT_DIR:~-1%"=="\" set "SCRIPT_DIR=%SCRIPT_DIR:~0,-1%"

powershell -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT_DIR%\scripts\setup-desktop-shortcut.ps1" -ProjectDir "%SCRIPT_DIR%"
if errorlevel 1 (
    echo Fehler beim Erstellen der Desktop-Verknuepfung.
    pause
    exit /b 1
)

timeout /t 2 >nul
endlocal
