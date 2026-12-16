const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopAPI', {
  isDesktop: true,
  toggleFullscreen: () => ipcRenderer.invoke('toggle-fullscreen'),
  isFullscreen: () => ipcRenderer.invoke('is-fullscreen'),
  onFullscreenChange: (cb) => {
    ipcRenderer.on('fullscreen-changed', (_e, isFs) => cb(isFs));
  },
  readLocalSave: () => ipcRenderer.invoke('read-local-save'),
  writeLocalSave: (jsonStr) => ipcRenderer.invoke('write-local-save', jsonStr),
  exportSaveFile: (jsonStr) => ipcRenderer.invoke('export-save-file', jsonStr),
  importSaveFile: () => ipcRenderer.invoke('import-save-file'),
});
