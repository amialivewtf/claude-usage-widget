const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('usage', {
  onState: (fn) => ipcRenderer.on('state', (_e, s) => fn(s)),
  act: (a) => ipcRenderer.send('action', a),
  resize: (h) => ipcRenderer.send('resize', h),
});
