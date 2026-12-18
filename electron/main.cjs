const { app, BrowserWindow, ipcMain, dialog, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

const SAVE_FILE_NAME = 'spiele-auto-save.json';
let mainWindow = null;

function getSaveFilePath() {
  return path.join(app.getPath('userData'), SAVE_FILE_NAME);
}

function resolveAppIcon() {
  const candidates =
    process.platform === 'win32'
      ? [
          path.join(__dirname, '..', 'icon.ico'),
          path.join(__dirname, '..', 'build', 'icon.ico'),
          path.join(__dirname, '..', 'build', 'icon.png'),
          path.join(__dirname, '..', 'icon.png'),
        ]
      : [
          path.join(__dirname, '..', 'build', 'icon.png'),
          path.join(__dirname, '..', 'icon.png'),
        ];
  return candidates.find((p) => fs.existsSync(p));
}

function createWindow() {
  const iconPath = resolveAppIcon();
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 620,
    title: 'Spiele Auto 1.6 — Open-World 3D',
    backgroundColor: '#0f172a',
    icon: iconPath,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  Menu.setApplicationMenu(null);

  const devUrl = process.env.ELECTRON_START_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  // F11 fullscreen toggle
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
      event.preventDefault();
    }
  });

  mainWindow.on('enter-full-screen', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('fullscreen-changed', true);
    }
  });
  mainWindow.on('leave-full-screen', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('fullscreen-changed', false);
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// IPC: Fullscreen controls
ipcMain.handle('toggle-fullscreen', () => {
  if (!mainWindow) return false;
  const next = !mainWindow.isFullScreen();
  mainWindow.setFullScreen(next);
  return next;
});

ipcMain.handle('is-fullscreen', () => {
  return mainWindow ? mainWindow.isFullScreen() : false;
});

// IPC: Persistent local save file in userData
ipcMain.handle('read-local-save', () => {
  try {
    const filePath = getSaveFilePath();
    if (fs.existsSync(filePath)) {
      return fs.readFileSync(filePath, 'utf8');
    }
  } catch {
    // ignore
  }
  return null;
});

ipcMain.handle('write-local-save', (_event, jsonStr) => {
  try {
    const filePath = getSaveFilePath();
    fs.writeFileSync(filePath, String(jsonStr), 'utf8');
    return true;
  } catch {
    return false;
  }
});

// IPC: Native Export/Import JSON dialogs
ipcMain.handle('export-save-file', async (_event, jsonStr) => {
  if (!mainWindow) return { ok: false };
  const res = await dialog.showSaveDialog(mainWindow, {
    title: 'Speicherstand exportieren / Export Save',
    defaultPath: 'spiele-auto-save.json',
    filters: [{ name: 'JSON Savegame', extensions: ['json'] }],
  });
  if (res.canceled || !res.filePath) return { ok: false, canceled: true };
  try {
    fs.writeFileSync(res.filePath, String(jsonStr), 'utf8');
    return { ok: true, filePath: res.filePath };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('import-save-file', async () => {
  if (!mainWindow) return { ok: false };
  const res = await dialog.showOpenDialog(mainWindow, {
    title: 'Speicherstand importieren / Import Save',
    properties: ['openFile'],
    filters: [{ name: 'JSON Savegame', extensions: ['json'] }],
  });
  if (res.canceled || !res.filePaths || !res.filePaths.length) return { ok: false, canceled: true };
  try {
    const data = fs.readFileSync(res.filePaths[0], 'utf8');
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

if (process.platform === 'win32') {
  app.setAppUserModelId('com.jonasscheib.spieleauto');
} else if (process.platform === 'linux') {
  // Modern Linux (Ubuntu 24.04+, Fedora, Arch): auto-select Wayland or X11
  app.commandLine.appendSwitch('ozone-platform-hint', 'auto');
  app.commandLine.appendSwitch('enable-features', 'UseOzonePlatform,WaylandWindowDecorations');
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
