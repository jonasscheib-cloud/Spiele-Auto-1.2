//go:build windows

package main

import (
	_ "embed"
	"os"
	"path/filepath"
	"syscall"
	"unsafe"
)

//go:embed embedded-game.html
var embeddedGameHTML []byte

var (
	shell32      = syscall.NewLazyDLL("shell32.dll")
	user32       = syscall.NewLazyDLL("user32.dll")
	shellExecute = shell32.NewProc("ShellExecuteW")
	messageBox   = user32.NewProc("MessageBoxW")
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

func resolveGameTarget(dir string) (string, string, error) {
	// 1. Prefer standalone/built HTML files in the project folder
	candidates := []string{
		filepath.Join(dir, "Spile-Auto.html"),
		filepath.Join(dir, "Spiele-Auto.html"),
		filepath.Join(dir, "dist", "index.html"),
	}
	for _, c := range candidates {
		if fileExists(c) {
			return c, dir, nil
		}
	}

	// 2. If only raw source files (e.g. Vite index.html) or only the EXE exist,
	//    extract the embedded standalone game into a stable LocalAppData path
	//    so the game works offline without CORS/Vite issues and keeps localStorage saves.
	if len(embeddedGameHTML) > 0 {
		baseDir := os.Getenv("LOCALAPPDATA")
		if baseDir == "" {
			baseDir = os.TempDir()
		}
		outDir := filepath.Join(baseDir, "Spiele-Auto")
		if err := os.MkdirAll(outDir, 0o755); err == nil {
			outFile := filepath.Join(outDir, "Spiele-Auto.html")
			if err := os.WriteFile(outFile, embeddedGameHTML, 0o644); err == nil {
				return outFile, outDir, nil
			}
		}
	}

	// 3. Fallback to portable Electron app or index.html if present
	fallbacks := []string{
		filepath.Join(dir, "windows-app", "Spiele-Auto-1.5-Windows-Portable.exe"),
		filepath.Join(dir, "index.html"),
	}
	for _, f := range fallbacks {
		if fileExists(f) {
			return f, filepath.Dir(f), nil
		}
	}

	return "", dir, os.ErrNotExist
}

func main() {
	exePath, err := os.Executable()
	if err != nil {
		showError("Spiele Auto — Fehler", "Konnte den Programmordner nicht ermitteln.")
		os.Exit(1)
	}
	dir := filepath.Dir(exePath)

	targetFile, workDir, err := resolveGameTarget(dir)
	if err != nil {
		showError(
			"Spiele Auto — Datei fehlt",
			"Keine startbare Spieldatei im Ordner gefunden:\n\n"+dir,
		)
		os.Exit(1)
	}

	verb, _ := syscall.UTF16PtrFromString("open")
	filePtr, _ := syscall.UTF16PtrFromString(targetFile)
	dirPtr, _ := syscall.UTF16PtrFromString(workDir)

	ret, _, _ := shellExecute.Call(
		0,
		uintptr(unsafe.Pointer(verb)),
		uintptr(unsafe.Pointer(filePtr)),
		0,
		uintptr(unsafe.Pointer(dirPtr)),
		1, // SW_SHOWNORMAL
	)
	if ret <= 32 {
		showError("Spiele Auto — Startfehler", "Das Spiel konnte nicht gestartet werden:\n\n"+targetFile)
		os.Exit(1)
	}
}
