'use strict';
// The renderer's only door into the desktop app. The page checks window.scrollwriteDesktop to know it is in the app.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('scrollwriteDesktop', {
  isDesktop: true,
  platform: process.platform,
  setupComplete: () => ipcRenderer.invoke('scrollwrite:setup-complete'),
  checkForUpdates: () => ipcRenderer.invoke('scrollwrite:check-updates'),
});
