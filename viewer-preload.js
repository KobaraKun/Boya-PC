const { contextBridge, ipcRenderer } = require('electron');
const on = ch => cb => ipcRenderer.on(ch, (_e, d) => cb(d));
contextBridge.exposeInMainWorld('pv', {
  onFrame: on('pv-frame'), onInfo: on('pv-info'), onState: on('pv-state'), onTop: on('pv-top'), onCaps: on('pv-caps'), onCtl: on('pv-ctl'), onNote: on('pv-note'), onCfg: on('pv-cfg'),
  ready: () => ipcRenderer.send('pv-ready'), key: () => ipcRenderer.send('pv-key'),
  size: (w, h) => ipcRenderer.send('pv-size', { w, h }), fps: n => ipcRenderer.send('pv-fps', n),
  top: () => ipcRenderer.send('pv-top'), full: () => ipcRenderer.send('pv-full'),
  cmd: m => ipcRenderer.send('pv-cmd', m)
});
