@echo off
setlocal
set "SCRIPT_DIR=%~dp0"
if "%SCRIPT_DIR:~-1%"=="\" set "SCRIPT_DIR=%SCRIPT_DIR:~0,-1%"

REM 0. Desktop-Verknuepfung "Rennspiel (Auto).lnk" & Git-Hooks lautlos pruefen/aktualisieren
if exist "%SCRIPT_DIR%\scripts\setup-desktop-shortcut.ps1" (
    powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%SCRIPT_DIR%\scripts\setup-desktop-shortcut.ps1" -ProjectDir "%SCRIPT_DIR%" -Silent >nul 2>&1
)

REM 1. Eigenstaendige Electron-Desktop-App (Portable EXE) bevorzugen
if exist "%SCRIPT_DIR%\windows-app\Spiele-Auto-1.6-Windows-Portable.exe" (
    start "" /D "%SCRIPT_DIR%" "%SCRIPT_DIR%\windows-app\Spiele-Auto-1.6-Windows-Portable.exe"
    goto :eof
)

if exist "%SCRIPT_DIR%\windows-app\Spiele-Auto-1.5-Windows-Portable.exe" (
    start "" /D "%SCRIPT_DIR%" "%SCRIPT_DIR%\windows-app\Spiele-Auto-1.5-Windows-Portable.exe"
    goto :eof
)

if exist "%SCRIPT_DIR%\release\win-unpacked\Spiele Auto 1.6.exe" (
    start "" /D "%SCRIPT_DIR%" "%SCRIPT_DIR%\release\win-unpacked\Spiele Auto 1.6.exe"
    goto :eof
)

REM 2. Direktstart ueber lokalen Electron-Ordner (electron/main.cjs)
if not exist "%SCRIPT_DIR%\electron\main.cjs" (
    echo Fehler: Weder die Portable-Desktop-App noch electron\main.cjs wurden gefunden!
    echo Ordner: "%SCRIPT_DIR%"
    pause
    exit /b 1
)

cd /d "%SCRIPT_DIR%"

if not exist "%SCRIPT_DIR%\dist\index.html" (
    echo Baue Spiel-Assets (Vite Build)...
    call npm run build:web
    if errorlevel 1 (
        echo Fehler beim Erstellen von dist\index.html. Bitte Node.js / npm pruefen.
        pause
        exit /b 1
    )
)

if exist "%SCRIPT_DIR%\node_modules\electron\dist\electron.exe" (
    start "" /D "%SCRIPT_DIR%" "%SCRIPT_DIR%\node_modules\electron\dist\electron.exe" "%SCRIPT_DIR%"
    goto :eof
)

where npx >nul 2>&1
if not errorlevel 1 (
    start "" /D "%SCRIPT_DIR%" cmd /c "npx electron ."
    goto :eof
)

echo Fehler: Electron wurde nicht gefunden.
echo Bitte fuehre einmalig "npm install" im Projektordner aus oder verwende windows-app\Spiele-Auto-1.5-Windows-Portable.exe.
pause
exit /b 1
