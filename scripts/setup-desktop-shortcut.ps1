param(
    [string]$ProjectDir = "",
    [switch]$Silent
)

$ErrorActionPreference = "SilentlyContinue"

if ([string]::IsNullOrWhiteSpace($ProjectDir)) {
    $ProjectDir = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
} else {
    $ProjectDir = (Resolve-Path $ProjectDir).Path
}
$ProjectDir = $ProjectDir.TrimEnd('\')

# 1. Install Git hooks silently if inside a Git repository
$gitHooksDir = Join-Path $ProjectDir ".git\hooks"
$srcHooksDir = Join-Path $ProjectDir ".githooks"
if ((Test-Path $gitHooksDir) -and (Test-Path $srcHooksDir)) {
    foreach ($hookName in @("post-merge", "post-checkout")) {
        $srcHook = Join-Path $srcHooksDir $hookName
        $dstHook = Join-Path $gitHooksDir $hookName
        if (Test-Path $srcHook) {
            Copy-Item -Path $srcHook -Destination $dstHook -Force
        }
    }
}

# 2. Resolve target executable and icon inside the current project directory
$target = Join-Path $ProjectDir "Spiele-Auto-Starter.exe"
if (-not (Test-Path $target)) {
    $target = Join-Path $ProjectDir "windows-app\Spiele-Auto-1.5-Windows-Portable.exe"
}
if (-not (Test-Path $target)) {
    $target = Join-Path $ProjectDir "Start-Spiel.bat"
}
if (-not (Test-Path $target)) {
    if (-not $Silent) {
        Write-Error "Keine startbare Datei im Projektordner gefunden: $ProjectDir"
    }
    exit 0
}

$iconFile = Join-Path $ProjectDir "icon.ico"
if (-not (Test-Path $iconFile)) {
    $iconFile = Join-Path $ProjectDir "build\icon.ico"
}
$expectedIcon = if (Test-Path $iconFile) { "$iconFile,0" } else { "" }

# 3. Check existing Desktop shortcut "Rennspiel (Auto).lnk"
$desktop = [Environment]::GetFolderPath("Desktop")
if ([string]::IsNullOrWhiteSpace($desktop) -or -not (Test-Path $desktop)) {
    exit 0
}

$lnkPath = Join-Path $desktop "Rennspiel (Auto).lnk"
$ws = New-Object -ComObject WScript.Shell

$needsUpdate = $true
if (Test-Path $lnkPath) {
    try {
        $existing = $ws.CreateShortcut($lnkPath)
        $curTarget = ([string]$existing.TargetPath).TrimEnd('\')
        $curWorkDir = ([string]$existing.WorkingDirectory).TrimEnd('\')
        $curIcon = [string]$existing.IconLocation

        $targetMatches = $curTarget.Equals($target, [System.StringComparison]::OrdinalIgnoreCase)
        $workDirMatches = $curWorkDir.Equals($ProjectDir, [System.StringComparison]::OrdinalIgnoreCase)
        $iconMatches = ([string]::IsNullOrEmpty($expectedIcon)) -or $curIcon.Equals($expectedIcon, [System.StringComparison]::OrdinalIgnoreCase)

        if ($targetMatches -and $workDirMatches -and $iconMatches) {
            $needsUpdate = $false
        }
    } catch {
        $needsUpdate = $true
    }
}

if ($needsUpdate) {
    $lnk = $ws.CreateShortcut($lnkPath)
    $lnk.TargetPath = $target
    $lnk.WorkingDirectory = $ProjectDir
    $lnk.Description = "Rennspiel (Auto) - Spiele Auto 1.5 Desktop-App"
    if (-not [string]::IsNullOrEmpty($expectedIcon)) {
        $lnk.IconLocation = $expectedIcon
    }
    $lnk.Save()

    if (-not $Silent) {
        Write-Host "Desktop-Verknuepfung aktualisiert: $lnkPath"
    }
} elseif (-not $Silent) {
    Write-Host "Desktop-Verknuepfung ist bereits aktuell: $lnkPath"
}
