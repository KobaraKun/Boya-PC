// Puente mínimo para la ventana del dock (solo lo que el dock necesita).
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('dock', {
  get: () => ipcRenderer.invoke('dock-get'),
  onData: cb => ipcRenderer.on('dock-data', (_e, d) => cb(d)),
  onCursor: cb => ipcRenderer.on('dock-cursor', (_e, d) => cb(d)),
  onMenuClosed: cb => ipcRenderer.on('dock-menu-closed', () => cb()),
  ignore: v => ipcRenderer.send('dock-ignore', !!v),
  click: k => ipcRenderer.send('dock-click', k),
  reorder: list => ipcRenderer.send('dock-reorder', list),
  menu: p => ipcRenderer.send('dock-menu', p),
  add: () => ipcRenderer.send('dock-add'),
  previews: k => ipcRenderer.invoke('dock-previews', k),
  focus: h => ipcRenderer.send('dock-focus', h),
  closeWin: h => ipcRenderer.send('dock-closewin', h)
});
