const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('handsStop', () => ipcRenderer.send('hands-overlay-stop'));
