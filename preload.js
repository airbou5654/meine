const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('dubAPI', {
  loadSession: () => ipcRenderer.invoke('session:load'),
  saveSession: (data) => ipcRenderer.invoke('session:save', data),
  getSessionPath: () => ipcRenderer.invoke('session:path'),
  toggleFullscreen: () => ipcRenderer.invoke('app:toggle-fullscreen'),
  isFullscreen: () => ipcRenderer.invoke('app:is-fullscreen')
});
