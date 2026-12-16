@echo off
setlocal
set "SCRIPT_DIR=%~dp0"

if exist "%SCRIPT_DIR%Spile-Auto.html" (
    start "" "%SCRIPT_DIR%Spile-Auto.html"
    goto :eof
)
if exist "%SCRIPT_DIR%Spiele-Auto.html" (
    start "" "%SCRIPT_DIR%Spiele-Auto.html"
    goto :eof
)
if exist "%SCRIPT_DIR%dist\index.html" (
    start "" "%SCRIPT_DIR%dist\index.html"
    goto :eof
)
if exist "%SCRIPT_DIR%Spiele-Auto-Starter.exe" (
    start "" "%SCRIPT_DIR%Spiele-Auto-Starter.exe"
    goto :eof
)
if exist "%SCRIPT_DIR%windows-app\Spiele-Auto-1.5-Windows-Portable.exe" (
    start "" "%SCRIPT_DIR%windows-app\Spiele-Auto-1.5-Windows-Portable.exe"
    goto :eof
)
if exist "%SCRIPT_DIR%index.html" (
    start "" "%SCRIPT_DIR%index.html"
    goto :eof
)

echo Fehler: Keine startbare Spieldatei im Projektordner gefunden!
echo Ordner: "%SCRIPT_DIR%"
pause
exit /b 1
