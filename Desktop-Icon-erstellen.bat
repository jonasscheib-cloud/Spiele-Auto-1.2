@echo off
setlocal
set "SCRIPT_DIR=%~dp0"
if "%SCRIPT_DIR:~-1%"=="\" set "SCRIPT_DIR=%SCRIPT_DIR:~0,-1%"

set "TARGET=%SCRIPT_DIR%\Spiele-Auto-Starter.exe"
if not exist "%TARGET%" set "TARGET=%SCRIPT_DIR%\windows-app\Spiele-Auto-1.5-Windows-Portable.exe"
if not exist "%TARGET%" set "TARGET=%SCRIPT_DIR%\Start-Spiel.bat"

set "ICON=%SCRIPT_DIR%\icon.ico"
if not exist "%ICON%" set "ICON=%SCRIPT_DIR%\build\icon.ico"

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ws = New-Object -ComObject WScript.Shell; " ^
  "$desktop = [Environment]::GetFolderPath('Desktop'); " ^
  "$lnkPath = Join-Path $desktop 'Spiele Auto.lnk'; " ^
  "$lnk = $ws.CreateShortcut($lnkPath); " ^
  "$lnk.TargetPath = '%TARGET%'; " ^
  "$lnk.WorkingDirectory = '%SCRIPT_DIR%'; " ^
  "$lnk.Description = 'Spiele Auto 1.5 - Eigenstaendige 3D Desktop-App'; " ^
  "if (Test-Path '%ICON%') { $lnk.IconLocation = '%ICON%,0'; } " ^
  "$lnk.Save(); " ^
  "Write-Host ('Verknuepfung erstellt: ' + $lnkPath)"

if errorlevel 1 (
    echo Fehler beim Erstellen der Desktop-Verknuepfung.
    pause
    exit /b 1
)

echo Desktop-Verknuepfung "Spiele Auto" fuer die Desktop-App wurde erfolgreich erstellt!
timeout /t 3 >nul
endlocal
