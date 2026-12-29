const { contextBridge, ipcRenderer, webUtils } = require('electron');
const calls = ['state', 'open', 'find', 'send', 'takeBack', 'tell', 'toMain', 'endThread', 'stop', 'answer', 'edit', 'remove', 'restore', 'purge', 'preview', 'context', 'compact', 'checkPrograms', 'bringWatch', 'settings', 'refresh', 'login', 'install', 'stopLogin', 'front', 'connectApp', 'dropApp', 'cancelApp', 'addApp', 'setHands', 'pickFiles', 'pickFolder', 'openFolder', 'showFile', 'win', 'clip', 'facts', 'importChats', 'backup', 'restoreBackup', 'wipe', 'dataFolder', 'report', 'addProvider', 'dropProvider', 'checkUpdate', 'installUpdate', 'saveServer', 'dropServer', 'checkServer', 'checkToolUpdates', 'updateTool', 'serverText', 'catalog', 'plugin', 'pluginOptions', 'pluginConfigure', 'vendorServer', 'skillFrom', 'spots', 'whole', 'changed', 'undo', 'shelve', 'export', 'showSaved', 'viewOpen', 'viewRest', 'viewSave', 'viewShow', 'picture', 'fileAct', 'pageEdit', 'pageDiff', 'memory', 'dropNote', 'addNote', 'board', 'saveAuto', 'dropAuto', 'runAuto', 'forget', 'keepPaste', 'peekPaste', 'readPaste', 'cleanPastes', 'openLink', 'windowsAlerts'];
contextBridge.exposeInMainWorld('plait', {
  ...Object.fromEntries(calls.map(c => [c, (...a) => ipcRenderer.invoke(c, ...a)])),
  on: fn => { ipcRenderer.on('event', (_, type, data) => fn(type, data)); },
  pathOf: file => webUtils.getPathForFile(file),
});
