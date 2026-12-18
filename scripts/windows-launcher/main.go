//go:build windows

package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
	"unsafe"
)

var (
	user32     = syscall.NewLazyDLL("user32.dll")
	messageBox = user32.NewProc("MessageBoxW")
)

func showError(title, text string) {
	t, _ := syscall.UTF16PtrFromString(title)
	m, _ := syscall.UTF16PtrFromString(text)
	messageBox.Call(0, uintptr(unsafe.Pointer(m)), uintptr(unsafe.Pointer(t)), 0x10)
}

func fileExists(p string) bool {
	info, err := os.Stat(p)
	return err == nil && !info.IsDir()
}

func startDetached(exe string, args []string, workDir string) error {
	cmd := exec.Command(exe, args...)
	cmd.Dir = workDir
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	return cmd.Start()
}

func runHidden(exe string, args []string, workDir string) error {
	cmd := exec.Command(exe, args...)
	cmd.Dir = workDir
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	return cmd.Run()
}

// ensureDesktopShortcut silently verifies and updates "Rennspiel (Auto).lnk" on the user's Desktop
// and installs Git hooks if inside a repository, without delaying app launch.
func ensureDesktopShortcut(dir string) {
	psPath, err := exec.LookPath("powershell.exe")
	if err != nil {
		return
	}
	scriptPath := filepath.Join(dir, "scripts", "setup-desktop-shortcut.ps1")
	if fileExists(scriptPath) {
		_ = startDetached(psPath, []string{
			"-NoProfile",
			"-ExecutionPolicy", "Bypass",
			"-WindowStyle", "Hidden",
			"-File", scriptPath,
			"-ProjectDir", dir,
			"-Silent",
		}, dir)
	}
}

func main() {
	exePath, err := os.Executable()
	if err != nil {
		showError("Spiele Auto — Fehler", "Konnte den Programmordner nicht ermitteln.")
		os.Exit(1)
	}
	dir := filepath.Dir(exePath)

	// 0. Automatically verify/update Desktop shortcut "Rennspiel (Auto).lnk" & Git hooks in background
	ensureDesktopShortcut(dir)

	// 1. Prefer packaged standalone Electron Desktop App (runs without Node.js)
	packagedApps := []string{
		filepath.Join(dir, "windows-app", "Spiele-Auto-1.6-Windows-Portable.exe"),
		filepath.Join(dir, "windows-app", "Spiele-Auto-1.5-Windows-Portable.exe"),
		filepath.Join(dir, "release", "win-unpacked", "Spiele Auto 1.6.exe"),
	}
	for _, appExe := range packagedApps {
		if fileExists(appExe) {
			if err := startDetached(appExe, nil, dir); err != nil {
				showError("Spiele Auto — Startfehler", "Die Electron-Desktop-App konnte nicht gestartet werden:\n\n"+appExe+"\n\n"+err.Error())
				os.Exit(1)
			}
			return
		}
	}

	// 2. Fallback: Run Electron directly from electron/main.cjs inside the project folder
	electronMain := filepath.Join(dir, "electron", "main.cjs")
	if !fileExists(electronMain) {
		showError(
			"Spiele Auto — Desktop-App fehlt",
			"Weder windows-app\\Spiele-Auto-1.6-Windows-Portable.exe noch electron\\main.cjs wurden im Ordner gefunden:\n\n"+dir,
		)
		os.Exit(1)
	}

	// Ensure Vite production build exists in dist/index.html before launching Electron
	distIndex := filepath.Join(dir, "dist", "index.html")
	if !fileExists(distIndex) {
		if npmPath, err := exec.LookPath("npm.cmd"); err == nil {
			_ = runHidden(npmPath, []string{"run", "build:web"}, dir)
		}
	}

	// 2a. Local node_modules Electron binary
	localElectron := filepath.Join(dir, "node_modules", "electron", "dist", "electron.exe")
	if fileExists(localElectron) {
		if err := startDetached(localElectron, []string{dir}, dir); err != nil {
			showError("Spiele Auto — Startfehler", "Electron konnte nicht gestartet werden:\n\n"+err.Error())
			os.Exit(1)
		}
		return
	}

	// 2b. Global Electron or npx electron
	if electronPath, err := exec.LookPath("electron.cmd"); err == nil {
		if err := startDetached(electronPath, []string{dir}, dir); err == nil {
			return
		}
	}
	if npxPath, err := exec.LookPath("npx.cmd"); err == nil {
		if err := startDetached(npxPath, []string{"electron", dir}, dir); err == nil {
			return
		}
	}

	showError(
		"Spiele Auto — Electron nicht gefunden",
		"Die eigenständige Desktop-App konnte nicht gestartet werden.\n\nBitte stelle sicher, dass 'windows-app\\Spiele-Auto-1.5-Windows-Portable.exe' vorhanden ist oder führe einmalig 'npm install' im Projektordner aus.",
	)
	os.Exit(1)
}
