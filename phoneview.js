// Ver la pantalla del móvil en el PC (solo ver). El móvil captura y codifica; aquí se abre una ventana que decodifica y pinta.
const path = require('path');

const FRAME = 1, KEY = 2, END = 4, NEED_KEY = 11, RECONNECT_MS = 12000;

class PhoneView {
  /** d: { ipcMain, BrowserWindow, screen, enabled(), toast(t), active(bool) } */
  constructor(d) {
    this.d = d; this.win = null; this.conn = null; this.sid = ''; this.name = ''; this.ready = false; this.waitKey = true; this.timer = null; this.size = null; this.full = 0;
    const own = e => this.win && !this.win.isDestroyed() && e.sender === this.win.webContents;
    d.ipcMain.on('pv-ready', e => { if (own(e)) { this.ready = true; this.waitKey = true; this._send('pv-info', { name: this.name }); this._key(); } });
    d.ipcMain.on('pv-key', e => { if (own(e)) this._key(); });
    d.ipcMain.on('pv-size', (e, m) => { if (own(e) && m && Number.isInteger(m.w) && Number.isInteger(m.h) && m.w >= 16 && m.h >= 16 && m.w <= 8192 && m.h <= 8192) this._fit(m.w, m.h); });
    d.ipcMain.on('pv-fps', (e, n) => { if (own(e) && Number.isInteger(n) && n >= 0 && n <= 1000) this.win.setTitle(`${this.name} · ${n} FPS`); });
    d.ipcMain.on('pv-top', e => { if (own(e)) { const on = !this.win.isAlwaysOnTop(); this.win.setAlwaysOnTop(on, 'floating'); this._send('pv-top', on); } });
    d.ipcMain.on('pv-full', e => { if (own(e)) this.win.setFullScreen(!this.win.isFullScreen()); });
  }

  isActive() { return !!this.win; }
  focus() { if (this.win) { if (this.win.isMinimized()) this.win.restore(); this.win.show(); this.win.focus(); } }

  /** El móvil (ya vinculado y con su permiso dado) empieza a enseñar su pantalla, o vuelve tras un corte de Wi-Fi. */
  accept(msg, conn) {
    if (!this.d.enabled()) return false;
    const again = this.win && msg.sid === this.sid;
    const old = this.conn; this.conn = null; if (old) old.close();
    if (!again) { this._closeWin(); this.sid = msg.sid; this.name = msg.name || 'Móvil'; this._open(); this.d.toast({ title: 'Pantalla del móvil', text: `${this.name} la está enseñando en este PC`, icon: '📱', ms: 4000 }); }
    clearTimeout(this.timer); this.conn = conn; this.waitKey = true; this._send('pv-state', '');
    conn.onRecord = (type, pts, data) => {
      if (this.conn !== conn) return;
      if (type === END) return this.stop('El móvil dejó de enseñar la pantalla');
      if ((type !== FRAME && type !== KEY) || !this.ready || !data.length) return;
      if (this.waitKey) { if (type !== KEY) return; this.waitKey = false; }
      this._send('pv-frame', { k: type === KEY, t: pts, d: data });
    };
    conn.onClose = () => {
      if (this.conn !== conn) return;
      this.conn = null; this._send('pv-state', 'Se cortó la conexión. Reintentando…');
      this.timer = setTimeout(() => this.stop('Se perdió la conexión con el móvil'), RECONNECT_MS);
    };
    // la conexión se da por aceptada después de esta función: la primera petición de imagen completa va justo detrás
    setImmediate(() => { if (this.conn === conn && this.ready) this._key(); });
    return true;
  }

  _key() { this.waitKey = true; if (this.conn) this.conn.send(NEED_KEY); }
  _send(ch, d) { if (this.win && !this.win.isDestroyed()) this.win.webContents.send(ch, d); }

  _open() {
    const a = this.d.screen.getPrimaryDisplay().workArea, h = Math.round(a.height * 0.82), w = Math.round(h * 9 / 19.5);
    this.ready = false; this.size = null;
    const win = this.win = new this.d.BrowserWindow({
      width: w, height: h, x: a.x + a.width - w - 40, y: a.y + Math.round((a.height - h) / 2), useContentSize: true, minWidth: 180, minHeight: 180, title: this.name, backgroundColor: '#000000',
      autoHideMenuBar: true, fullscreenable: true, icon: path.join(__dirname, 'assets', 'tray.png'),
      webPreferences: { preload: path.join(__dirname, 'viewer-preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, webviewTag: false, backgroundThrottling: false }
    });
    win.removeMenu();
    win.on('page-title-updated', e => e.preventDefault());
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', e => e.preventDefault());
    win.webContents.on('render-process-gone', () => { if (this.win === win) this.stop('Se cerró la ventana de la pantalla del móvil'); });
    win.on('closed', () => { if (this.win === win) { this.win = null; this.stop(null); } });
    win.loadFile(path.join(__dirname, 'renderer', 'viewer.html'));
    this.d.active(true);
  }

  /** Ajusta la ventana a la forma de la pantalla del móvil; al girarlo, mantiene más o menos el mismo tamaño. */
  _fit(w, h) {
    const win = this.win, r = w / h; if (!win || (this.size && Math.abs(this.size - r) < 0.01)) return;
    const first = !this.size; this.size = r;
    if (win.isFullScreen() || win.isMaximized()) { win.setAspectRatio(r); return; }
    const a = this.d.screen.getDisplayMatching(win.getBounds()).workArea, [cw, ch] = win.getContentSize();
    let nh = first ? (r < 1 ? a.height * 0.82 : a.height * 0.6) : Math.sqrt(cw * ch / r), nw = nh * r;
    const k = Math.min(1, a.width * 0.9 / nw, a.height * 0.88 / nh); nw = Math.round(nw * k); nh = Math.round(nh * k);
    win.setAspectRatio(0); win.setContentSize(nw, nh); win.setAspectRatio(r);
    const b = win.getBounds(); win.setPosition(Math.max(a.x, Math.min(b.x, a.x + a.width - b.width)), Math.max(a.y, Math.min(b.y, a.y + a.height - b.height)));
  }

  _closeWin() { const w = this.win; this.win = null; if (w && !w.isDestroyed()) w.destroy(); }

  stop(why) {
    const was = !!(this.win || this.conn || this.sid); clearTimeout(this.timer);
    const c = this.conn; this.conn = null; if (c) { c.send(END); c.close(); }
    this._closeWin(); this.sid = ''; this.ready = false;
    if (was) { this.d.active(false); if (why) this.d.toast({ title: 'Pantalla del móvil', text: why, icon: '📱', ms: 4000 }); }
  }
}

module.exports = { PhoneView };
