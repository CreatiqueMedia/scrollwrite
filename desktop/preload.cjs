'use strict';
// The renderer's only door into the desktop app. The page checks window.scrollwriteDesktop to know it is in the app.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('scrollwriteDesktop', {
  isDesktop: true,
  platform: process.platform,
  setupComplete: () => ipcRenderer.invoke('scrollwrite:setup-complete'),
  checkForUpdates: () => ipcRenderer.invoke('scrollwrite:check-updates'),
  care: {
    status: () => ipcRenderer.invoke('scrollwrite:care-status'),
    activate: (key) => ipcRenderer.invoke('scrollwrite:care-activate', String(key || '')),
    deactivate: () => ipcRenderer.invoke('scrollwrite:care-deactivate'),
    subscribe: () => ipcRenderer.invoke('scrollwrite:care-subscribe'),
    manage: () => ipcRenderer.invoke('scrollwrite:care-manage'),
  },
});
