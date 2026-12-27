const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('ask', { info: () => ipcRenderer.invoke('ask-info'), answer: a => ipcRenderer.send('ask-answer', a) });
