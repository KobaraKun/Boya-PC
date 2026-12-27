// Pregunta «quiere ver y controlar este PC». Ventana propia porque la del sistema no deja retrasar un botón.
const path = require('path');

class Asker {
  constructor({ ipcMain, BrowserWindow, screen }) {
    this.BrowserWindow = BrowserWindow; this.screen = screen; this.win = null; this.done = null; this.openedAt = 0;
    ipcMain.on('ask-answer', (e, a) => {
      if (!this.win || this.win.isDestroyed() || e.sender !== this.win.webContents) return;
      if (a === 'control' && Date.now() - this.openedAt < 2900) return;   // la espera de 3 s también se comprueba aquí
      this._end(['control', 'view'].includes(a) ? a : 'no');
    });
    ipcMain.handle('ask-info', e => (this.win && !this.win.isDestroyed() && e.sender === this.win.webContents ? { name: this.name } : null));
  }
  ask(name, signal) {
    this._end('no');
    return new Promise(res => {
      this.done = res; this.name = String(name || 'El móvil').slice(0, 40);
      const a = this.screen.getPrimaryDisplay().workArea, w = 560, h = 232;
      const win = this.win = new this.BrowserWindow({
        width: w, height: h, x: Math.round(a.x + (a.width - w) / 2), y: Math.round(a.y + (a.height - h) / 2), useContentSize: true, resizable: false, minimizable: false, maximizable: false, fullscreenable: false,
        title: 'Boya', autoHideMenuBar: true, backgroundColor: '#f7f7f9', show: false, alwaysOnTop: true,
        webPreferences: { preload: path.join(__dirname, 'ask-preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, webviewTag: false }
      });
      win.removeMenu(); win.setAlwaysOnTop(true, 'screen-saver');
      win.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); win.webContents.on('will-navigate', e => e.preventDefault());
      win.once('ready-to-show', () => { if (this.win === win) { this.openedAt = Date.now(); win.show(); win.focus(); } });
      this.openedAt = Date.now();
      win.on('closed', () => { if (this.win === win) this._end('no'); });
      if (signal) signal.addEventListener('abort', () => { if (this.win === win) this._end('no'); }, { once: true });
      win.loadFile(path.join(__dirname, 'renderer', 'ask.html'));
    });
  }
  _end(a) { const f = this.done, w = this.win; this.done = null; this.win = null; if (w && !w.isDestroyed()) w.destroy(); if (f) f(a); }
}

module.exports = { Asker };
