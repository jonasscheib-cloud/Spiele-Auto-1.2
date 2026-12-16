//go:build windows

package main

import (
	"os"
	"path/filepath"
	"syscall"
	"unsafe"
)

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

func main() {
	exePath, err := os.Executable()
	if err != nil {
		showError("Spiele Auto — Fehler", "Konnte den Programmordner nicht ermitteln.")
		os.Exit(1)
	}
	dir := filepath.Dir(exePath)
	gameFile := filepath.Join(dir, "Spile-Auto.html")

	if _, err := os.Stat(gameFile); err != nil {
		showError(
			"Spiele Auto — Datei fehlt",
			"Spile-Auto.html wurde nicht im selben Ordner gefunden:\n\n"+gameFile,
		)
		os.Exit(1)
	}

	verb, _ := syscall.UTF16PtrFromString("open")
	filePtr, _ := syscall.UTF16PtrFromString(gameFile)
	dirPtr, _ := syscall.UTF16PtrFromString(dir)

	ret, _, _ := shellExecute.Call(
		0,
		uintptr(unsafe.Pointer(verb)),
		uintptr(unsafe.Pointer(filePtr)),
		0,
		uintptr(unsafe.Pointer(dirPtr)),
		1, // SW_SHOWNORMAL
	)
	if ret <= 32 {
		showError("Spiele Auto — Startfehler", "Der Standard-Browser konnte nicht geöffnet werden.\nBitte öffne Spile-Auto.html direkt.")
		os.Exit(1)
	}
}
