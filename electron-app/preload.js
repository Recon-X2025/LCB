const { contextBridge, ipcRenderer } = require('electron');

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('electronAPI', {
  // Platform info
  platform: process.platform,
  
  // App info
  appVersion: process.env.npm_package_version || '1.0.0',
  
  // Window controls (if needed in the future)
  minimize: () => ipcRenderer.invoke('window-minimize'),
  maximize: () => ipcRenderer.invoke('window-maximize'),
  close: () => ipcRenderer.invoke('window-close'),
  
  // System tray (if needed in the future)
  showTray: () => ipcRenderer.invoke('tray-show'),
  hideTray: () => ipcRenderer.invoke('tray-hide')
});

// Log that preload script is loaded
console.log('Preload script loaded');

