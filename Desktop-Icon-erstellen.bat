@echo off
setlocal
set "SCRIPT_DIR=%~dp0"
if "%SCRIPT_DIR:~-1%"=="\" set "SCRIPT_DIR=%SCRIPT_DIR:~0,-1%"

set "TARGET=%SCRIPT_DIR%\Spiele-Auto-Starter.exe"
if not exist "%TARGET%" set "TARGET=%SCRIPT_DIR%\Start-Spiel.bat"
set "ICON=%SCRIPT_DIR%\icon.ico"

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ws = New-Object -ComObject WScript.Shell; " ^
  "$desktop = [Environment]::GetFolderPath('Desktop'); " ^
  "$lnk = $ws.CreateShortcut((Join-Path $desktop 'Spiele Auto.lnk')); " ^
  "$lnk.TargetPath = '%TARGET%'; " ^
  "$lnk.WorkingDirectory = '%SCRIPT_DIR%'; " ^
  "$lnk.Description = 'Spiele Auto 1.5 - Open-World 3D'; " ^
  "if (Test-Path '%ICON%') { $lnk.IconLocation = '%ICON%,0'; } " ^
  "$lnk.Save()"

if errorlevel 1 (
    echo Fehler beim Erstellen der Desktop-Verknuepfung.
    pause
    exit /b 1
)

echo Desktop-Verknuepfung "Spiele Auto" wurde erfolgreich erstellt!
timeout /t 3 >nul
endlocal
