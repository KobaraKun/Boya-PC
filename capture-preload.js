const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('cap', {
  onStart: cb => ipcRenderer.on('cap-start', (_e, d) => cb(d)),
  onKey: cb => ipcRenderer.on('cap-key', () => cb()),
  onStop: cb => ipcRenderer.on('cap-stop', () => cb()),
  cfg: d => ipcRenderer.send('cap-cfg', d),
  chunk: (k, ts, u8) => ipcRenderer.send('cap-chunk', { k, ts, d: u8 }),
  err: m => ipcRenderer.send('cap-err', String(m).slice(0, 200))
});
