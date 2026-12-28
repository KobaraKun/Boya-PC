// Ver la pantalla del móvil en el PC y, si se acepta en el móvil, controlarlo. El móvil captura y codifica; aquí se abre una ventana que decodifica y pinta.
const path = require('path');

const FRAME = 1, KEY = 2, END = 4, NEED_KEY = 11, RECONNECT_MS = 12000;
// control del móvil: lo que dice el móvil (40-47) y lo que se le manda (50-61). Lo mismo que PhoneGate.kt en Boya Móvil.
const CAPS = 40, ON = 41, OFF = 42, PAUSED = 43, FREE = 44, BLOCKED = 45, CLIP = 46, DENIED = 47;
const ASK = 50, STOP = 51, DOWN = 52, MOVE = 53, UP = 54, SCROLL = 55, TEXT = 56, KEYB = 57, GLOBAL = 58, COPY = 59, RELEASE = 60, BEAT = 61;
const BAR = 52, ASK_MS = 65000, MAX_PASTE = 20000;
const WHY_NOT = ['En el móvil está apagado: enciéndelo en Boya Móvil → «Enseñar mi móvil al PC»', '', 'En el móvil falta el permiso: Boya Móvil → «Enseñar mi móvil al PC»', 'Deja de compartir y vuelve a empezar: hace falta la pantalla entera', 'Desbloquea antes el móvil', 'Espera un poco antes de volver a pedirlo', 'En el móvil han elegido solo ver'];
const WHY_OFF = ['', 'Lo han cortado en el móvil', 'El móvil se ha bloqueado', 'Se ha cortado: llevaba un rato sin usarse', 'Se ha cortado por seguridad: demasiadas órdenes seguidas', 'Se perdió la conexión con el móvil'];
// tamaño de la imagen al abrir: raíz de ancho × alto, respecto al alto de la pantalla
const SIZES = { small: 0.36, medium: 0.46, large: 0.557 };
const NOT_HERE = ['', 'Esa pantalla solo se puede tocar en el móvil', 'Las contraseñas se escriben en el móvil', 'Toca antes donde quieras escribir'];

class PhoneView {
  /** d: { ipcMain, BrowserWindow, screen, clipboard, enabled(), prefs() ajustes, last() y saveLast(n) último tamaño, toast(t), active(bool) } */
  constructor(d) {
    this.d = d; this.win = null; this.conn = null; this.sid = ''; this.name = ''; this.ready = false; this.waitKey = true; this.timer = null; this.size = null;
    this.caps = -1; this.token = null; this.asking = 0; this.beat = null; this.copyAt = 0;
    const own = e => this.win && !this.win.isDestroyed() && e.sender === this.win.webContents;
    d.ipcMain.on('pv-ready', e => { if (own(e)) { this.ready = true; this.waitKey = true; this._send('pv-info', { name: this.name }); this._send('pv-caps', this.caps); this.config(); this._send('pv-top', this.win.isAlwaysOnTop()); this._key(); } });
    d.ipcMain.on('pv-key', e => { if (own(e)) this._key(); });
    d.ipcMain.on('pv-size', (e, m) => { if (own(e) && m && Number.isInteger(m.w) && Number.isInteger(m.h) && m.w >= 16 && m.h >= 16 && m.w <= 8192 && m.h <= 8192) this._fit(m.w, m.h); });
    d.ipcMain.on('pv-fps', (e, n) => { if (own(e) && Number.isInteger(n) && n >= 0 && n <= 1000) this.win.setTitle(`${this.name} · ${n} FPS`); });
    d.ipcMain.on('pv-top', e => { if (own(e)) { const on = !this.win.isAlwaysOnTop(); this.win.setAlwaysOnTop(on, 'floating'); this._send('pv-top', on); } });
    d.ipcMain.on('pv-full', e => { if (own(e)) this.win.setFullScreen(!this.win.isFullScreen()); });
    d.ipcMain.on('pv-cmd', (e, m) => { if (own(e) && m && typeof m === 'object') this._cmd(m); });
  }

  isActive() { return !!this.win; }
  _prefs() { return (this.d.prefs && this.d.prefs()) || {}; }
  /** Lo que la ventana necesita saber de los ajustes. Se manda al abrir y cada vez que cambian. */
  config() { const p = this._prefs(); this._send('pv-cfg', { wheel: p.pvWheel || 1, right: p.pvRight || 'back', middle: p.pvMiddle || 'none', hide: p.pvHide || [] }); }

  /** Recuerda el tamaño que le has dado a la ventana (solo con «La última»). */
  _remember() {
    const win = this.win; if (!win || win.isDestroyed() || !this.size || !this.d.saveLast || win.isFullScreen() || win.isMaximized() || win.isMinimized()) return;
    const [w, h] = win.getContentSize(), a = this.d.screen.getDisplayMatching(win.getBounds()).workArea, v = Math.sqrt(w * Math.max(1, h - (this.token ? BAR : 0))) / a.height;
    if (v > 0.1 && v < 2) this.d.saveLast(Math.round(v * 1000) / 1000);
  }
  _scale() { const p = this._prefs(); if (SIZES[p.pvSize]) return SIZES[p.pvSize]; const v = this.d.last && this.d.last(); return typeof v === 'number' && v > 0.1 && v < 2 ? v : SIZES.large; }
  focus() { if (this.win) { if (this.win.isMinimized()) this.win.restore(); this.win.show(); this.win.focus(); } }

  /** El móvil (ya vinculado y con su permiso dado) empieza a enseñar su pantalla, o vuelve tras un corte de Wi-Fi. */
  accept(msg, conn) {
    if (!this.d.enabled()) return false;
    const again = this.win && msg.sid === this.sid;
    const old = this.conn; this.conn = null; if (old) old.close();
    this._ctlOff(''); this.caps = -1;   // el permiso para controlar no pasa de una conexión a otra
    if (!again) { this._closeWin(); this.sid = msg.sid; this.name = msg.name || 'Móvil'; this._open(); this.d.toast({ title: 'Pantalla del móvil', text: `${this.name} la está enseñando en este PC`, icon: '📱', ms: 4000 }); }
    clearTimeout(this.timer); this.conn = conn; this.waitKey = true; this._send('pv-state', '');
    conn.onRecord = (type, pts, data) => {
      if (this.conn !== conn) return;
      if (type === END) return this.stop('El móvil dejó de enseñar la pantalla');
      if (type >= CAPS && type <= DENIED) return this._phone(type, data);
      if ((type !== FRAME && type !== KEY) || !this.ready || !data.length) return;
      if (this.waitKey) { if (type !== KEY) return; this.waitKey = false; }
      this._send('pv-frame', { k: type === KEY, t: pts, d: data });
    };
    conn.onClose = () => {
      if (this.conn !== conn) return;
      this.conn = null; this._ctlOff(''); this._send('pv-state', 'Se cortó la conexión. Reintentando…');
      this.timer = setTimeout(() => this.stop('Se perdió la conexión con el móvil'), RECONNECT_MS);
    };
    // la conexión se da por aceptada después de esta función: la primera petición de imagen completa va justo detrás
    setImmediate(() => { if (this.conn === conn && this.ready) this._key(); });
    return true;
  }

  _key() { this.waitKey = true; if (this.conn) this.conn.send(NEED_KEY); }
  _send(ch, d) { if (this.win && !this.win.isDestroyed()) this.win.webContents.send(ch, d); }

  _open() {
    const a = this.d.screen.getPrimaryDisplay().workArea, r0 = 9 / 19.5, h = Math.round(Math.min(a.height * 0.88, this._scale() * a.height / Math.sqrt(r0))), w = Math.round(h * r0);
    this.ready = false; this.size = null;
    const win = this.win = new this.d.BrowserWindow({
      width: w, height: h, x: a.x + a.width - w - 40, y: a.y + Math.round((a.height - h) / 2), useContentSize: true, minWidth: 180, minHeight: 180, title: this.name, backgroundColor: '#000000',
      autoHideMenuBar: true, fullscreenable: true, icon: path.join(__dirname, 'assets', 'tray.png'),
      webPreferences: { preload: path.join(__dirname, 'viewer-preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, webviewTag: false, backgroundThrottling: false }
    });
    win.removeMenu();
    if (this._prefs().pvOnTop) win.setAlwaysOnTop(true, 'floating');
    win.on('resized', () => { if (this.win === win) this._remember(); });   // solo cuando la cambias tú, no al girar el móvil
    win.on('page-title-updated', e => e.preventDefault());
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', e => e.preventDefault());
    win.webContents.on('render-process-gone', () => { if (this.win === win) this.stop('Se cerró la ventana de la pantalla del móvil'); });
    for (const ev of ['leave-full-screen', 'unmaximize']) win.on(ev, () => setTimeout(() => { if (this.win === win) this._refit(); }, 60));
    win.on('blur', () => { if (this.win === win && this.token) this._order(RELEASE); });   // que no se quede un dedo apoyado
    win.on('closed', () => { if (this.win === win) { this.win = null; this.stop(null); } });
    win.loadFile(path.join(__dirname, 'renderer', 'viewer.html'));
    this.d.active(true);
  }

  /** Ajusta la ventana a la forma de la pantalla del móvil; al girarlo, mantiene más o menos el mismo tamaño. */
  _fit(w, h) {
    const win = this.win, r = w / h; if (!win || (this.size && Math.abs(this.size - r) < 0.01)) return;
    const first = !this.size, bar = this.token ? BAR : 0; this.size = r;
    if (win.isFullScreen() || win.isMaximized()) { win.setAspectRatio(0); return; }   // al volver a su tamaño se ajusta (_refit)
    const a = this.d.screen.getDisplayMatching(win.getBounds()).workArea, [cw, ch] = win.getContentSize();
    const nh = first ? this._scale() * a.height / Math.sqrt(r) : Math.sqrt(cw * Math.max(1, ch - bar) / r);
    this._shape(nh * r, nh, a);
  }

  /** Tamaño de la imagen; la barra de control, si la hay, va aparte, debajo. */
  _shape(iw, ih, a) {
    const win = this.win, bar = this.token ? BAR : 0, k = Math.min(1, a.width * 0.9 / iw, (a.height * 0.88 - bar) / ih), nw = Math.round(iw * k), nh = Math.round(ih * k) + bar;
    win.setAspectRatio(0); win.setContentSize(nw, nh); win.setAspectRatio(nw / nh);
    const b = win.getBounds(); win.setPosition(Math.max(a.x, Math.min(b.x, a.x + a.width - b.width)), Math.max(a.y, Math.min(b.y, a.y + a.height - b.height)));
  }

  // ---------- controlar el móvil ----------
  _note(text, ms) { if (text) this._send('pv-note', { text, ms: ms || 3000 }); }

  /** Lo que cuenta el móvil sobre el control. */
  _phone(type, data) {
    const n = data.length ? data[0] : 0;
    if (type === CAPS) { this.caps = n; return this._send('pv-caps', n); }
    if (type === DENIED) { if (this.asking) { this.asking = 0; this._send('pv-ctl', { on: false }); this._note(WHY_NOT[n] || 'El móvil no lo permite', 6000); } return; }
    if (type === ON) {
      if (!this.asking || Date.now() - this.asking > ASK_MS || data.length !== 8) return;   // no se ha pedido: no se empieza nada
      this.asking = 0; this.token = Buffer.from(data);
      clearInterval(this.beat); this.beat = setInterval(() => this._order(BEAT), 1000);
      this._send('pv-ctl', { on: true }); this._bar(BAR); this._note('Ya controlas el móvil', 2500);
      return;
    }
    if (!this.token) return;
    if (type === OFF) return this._ctlOff(WHY_OFF[n] || '');
    if (type === PAUSED) return this._send('pv-ctl', { on: true, paused: true });
    if (type === FREE) return this._send('pv-ctl', { on: true, paused: false });
    if (type === BLOCKED) return this._note(NOT_HERE[n]);
    if (type === CLIP && Date.now() - this.copyAt < 3000) { this.copyAt = 0; const t = data.toString('utf8').slice(0, 30000); if (t) { try { this.d.clipboard.writeText(t); this._note('Copiado al PC', 1500); } catch {} } }
  }

  /** Al salir de pantalla completa, la ventana puede haber cambiado de forma (girado, o con barra y antes sin ella). */
  _refit() {
    const win = this.win; if (!win || win.isDestroyed() || !this.size || win.isFullScreen() || win.isMaximized()) return;
    const [w, h] = win.getContentSize(), a = this.d.screen.getDisplayMatching(win.getBounds()).workArea, bar = this.token ? BAR : 0, nh = Math.sqrt(w * Math.max(60, h - bar) / this.size);
    this._shape(nh * this.size, nh, a);
  }

  /** Agranda o encoge la ventana para la barra, sin tocar el tamaño de la imagen. */
  _bar(by) {
    const win = this.win; if (!win || win.isDestroyed() || win.isFullScreen() || win.isMaximized()) return;
    const [w, h] = win.getContentSize(), a = this.d.screen.getDisplayMatching(win.getBounds()).workArea;
    this._shape(w, Math.max(60, h - (by < 0 ? BAR : 0)), a);
  }

  _ctlOff(why) {
    const was = !!this.token; clearInterval(this.beat); this.beat = null; this.token = null; this.copyAt = 0;
    if (was || this.asking) { this.asking = 0; this._send('pv-ctl', { on: false }); if (why) this._note(why, 5000); }
    if (was) this._bar(-BAR);
  }

  /** Deja de controlar el móvil (se sigue viendo). */
  uncontrol(why) { if (this.token) this._order(STOP); this._ctlOff(why || ''); }

  /** Cada orden lleva la clave de un solo uso que dio el móvil al aceptar. */
  _order(type, data) { if (this.token && this.conn) this.conn.send(type, data ? Buffer.concat([this.token, data]) : this.token); }

  /** Lo que se hace en la ventana. Todo se comprueba: la ventana solo puede pedir lo de esta lista. */
  _cmd(m) {
    if (m.a === 'ask') {
      if (this.token || !this.conn || this.caps < 0 || (this.asking && Date.now() - this.asking < 3000)) return;
      this.asking = Date.now(); this.conn.send(ASK); this._send('pv-ctl', { on: false, asking: true }); this._note('Acéptalo en el móvil', 6000); return;
    }
    if (!this.token) return;
    const pos = v => typeof v === 'number' && v >= 0 && v <= 1, int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi, u = v => Math.round(v * 65535);
    if (m.a === 'stop') return this.uncontrol('');
    if (m.a === 'release') return this._order(RELEASE);
    if (m.a === 'down' || m.a === 'move' || m.a === 'up') {
      if (!pos(m.x) || !pos(m.y)) return;
      const b = Buffer.alloc(4); b.writeUInt16BE(u(m.x), 0); b.writeUInt16BE(u(m.y), 2); return this._order(m.a === 'down' ? DOWN : m.a === 'move' ? MOVE : UP, b);
    }
    if (m.a === 'scroll') {
      if (!pos(m.x) || !pos(m.y) || !int(m.dy, -2400, 2400) || !int(m.dx, -2400, 2400)) return;
      const b = Buffer.alloc(8); b.writeInt16BE(m.dy, 0); b.writeInt16BE(m.dx, 2); b.writeUInt16BE(u(m.x), 4); b.writeUInt16BE(u(m.y), 6); return this._order(SCROLL, b);
    }
    if (m.a === 'text' && typeof m.t === 'string') return this._text(m.t.slice(0, 4000));
    if (m.a === 'key' && int(m.k, 1, 15)) return this._order(KEYB, Buffer.from([m.k, (m.shift === true ? 1 : 0) | (m.ctrl === true ? 2 : 0)]));
    if (m.a === 'global' && int(m.n, 1, 4)) return this._order(GLOBAL, Buffer.from([m.n]));
    if (m.a === 'copy') { this.copyAt = Date.now(); return this._order(COPY, Buffer.from([m.cut === true ? 1 : 0])); }
    if (m.a === 'paste') { let t = ''; try { t = this.d.clipboard.readText(); } catch {} if (t.length > MAX_PASTE) return this._note('El texto copiado es demasiado largo'); return this._text(t.replace(/\r\n?/g, '\n')); }
  }
  _text(t) { const cs = Array.from(t); for (let i = 0; i < cs.length; i += 700) this._order(TEXT, Buffer.from(cs.slice(i, i + 700).join(''), 'utf8')); }

  _closeWin() { const w = this.win; this.win = null; if (w && !w.isDestroyed()) w.destroy(); }

  stop(why) {
    const was = !!(this.win || this.conn || this.sid); clearTimeout(this.timer);
    if (this.token) this._order(STOP);
    clearInterval(this.beat); this.beat = null; this.token = null; this.asking = 0; this.caps = -1;
    const c = this.conn; this.conn = null; if (c) { c.send(END); c.close(); }
    this._closeWin(); this.sid = ''; this.ready = false;
    if (was) { this.d.active(false); if (why) this.d.toast({ title: 'Pantalla del móvil', text: why, icon: '📱', ms: 4000 }); }
  }
}

module.exports = { PhoneView };
