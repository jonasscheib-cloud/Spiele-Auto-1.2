@echo off
setlocal
set "SCRIPT_DIR=%~dp0"
set "GAME_FILE=%SCRIPT_DIR%Spile-Auto.html"

if not exist "%GAME_FILE%" (
    echo Fehler: Spile-Auto.html wurde im Projektordner nicht gefunden!
    echo Gesuchter Pfad: "%GAME_FILE%"
    pause
    exit /b 1
)

start "" "%GAME_FILE%"
endlocal
