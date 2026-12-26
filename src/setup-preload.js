const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('setup', { call: (name, x) => ipcRenderer.invoke('setup', name, x), on: fn => { ipcRenderer.on('setup', (_, d) => fn(d)); } });
