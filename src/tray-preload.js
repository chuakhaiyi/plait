const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('tray', (name, x) => ipcRenderer.invoke('tray', name, x));
