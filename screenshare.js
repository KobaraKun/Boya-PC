// Compartir la pantalla del PC con el móvil (solo ver). Una ventana oculta captura y codifica (H.264 con WebCodecs);
// aquí se guardan los últimos fotogramas y el móvil los va pidiendo por el enlace cifrado (scr-start / scr-pull / scr-stop).
const path = require('path');

const PROFILES = { low: { w: 960, fps: 20, bitrate: 1500000 }, mid: { w: 1280, fps: 30, bitrate: 4000000 }, high: { w: 1920, fps: 30, bitrate: 8000000 } };
const SID_RE = /^[A-Za-z0-9]{8,32}$/;
const MIN_FPS = 5, MAX_FPS = 120;
const IDLE_MS = 10000, ASK_MS = 40000, START_MS = 15000;

/** Últimos fotogramas codificados. El primero que se guarda siempre es un fotograma clave, para poder empezar a decodificar desde él. */
class FrameRing {
  constructor(maxFrames = 90, maxBytes = 4 * 1024 * 1024, skipAt = 45) { this.maxFrames = maxFrames; this.maxBytes = maxBytes; this.skipAt = skipAt; this.frames = []; this.bytes = 0; this.seq = 0; this.waiters = []; }
  push(k, ts, buf) {
    this.frames.push({ s: ++this.seq, k: !!k, t: ts, b: buf }); this.bytes += buf.length;
    while (this.frames.length && (this.frames.length > this.maxFrames || this.bytes > this.maxBytes || !this.frames[0].k)) this.bytes -= this.frames.shift().b.length;
    const w = this.waiters; this.waiters = []; for (const f of w) f();
  }
  clear() { this.frames = []; this.bytes = 0; const w = this.waiters; this.waiters = []; for (const f of w) f(); }
  /** Fotogramas con número mayor que `since`. Si el móvil va muy atrasado, salta al último fotograma clave (reset = true). */
  pull(since, maxN = 40, maxBytes = 900 * 1024) {
    const f = this.frames; if (!f.length) return { frames: [], reset: false, last: this.seq };
    let i = 0, reset = false;
    if (since <= 0 || since + 1 < f[0].s) { i = 0; reset = true; }
    else { i = since + 1 - f[0].s; if (i >= f.length) return { frames: [], reset: false, last: this.seq }; }
    if (f.length - i > this.skipAt) { let j = f.length - 1; while (j > i && !f[j].k) j--; if (f[j].k) { i = j; reset = true; } }
    const out = []; let n = 0;
    for (; i < f.length && out.length < maxN; i++) { if (out.length && n + f[i].b.length > maxBytes) break; out.push(f[i]); n += f[i].b.length; }
    return { frames: out, reset, last: this.seq };
  }
  /** Espera (como mucho `ms`) a que haya algo posterior a `since`. */
  wait(since, ms) {
    if (this.seq > since) return Promise.resolve();
    return new Promise(res => { const t = setTimeout(done, ms); function done() { clearTimeout(t); res(); } this.waiters.push(done); });
  }
}

class ScreenShare {
  /** d: { ipcMain, BrowserWindow, session, screen, desktopCapturer, dialog, enabled(), toast(t), active(bool) } */
  constructor(d) {
    this.d = d; this.ring = new FrameRing(); this.sid = ''; this.state = 'idle'; this.win = null; this.cfg = null; this.err = '';
    this.lastPull = 0; this.timer = null; this.askAbort = null; this.startTimer = null; this.gen = 0;
    this.out = null; this.pingTimer = null; this.lastSend = 0; this.skip = false; this.phone = null;
    this.ctl = this.ctlAsk = false; this.monRect = null; this.ext = false;
    this.fast = d.fast || null; this.enc = ''; this.slowWhy = '';
    this.sent = []; this.hw = ''; this.since = 0; this.peer = ''; this.monName = '';
    const own = e => this.win && !this.win.isDestroyed() && e.sender === this.win.webContents;
    d.ipcMain.on('cap-cfg', (e, m) => {
      if (!own(e) || !m || typeof m !== 'object' || this.state !== 'starting') return;
      if (!['h264', 'vp8'].includes(m.codec) || !Number.isInteger(m.w) || !Number.isInteger(m.h)) return;
      clearTimeout(this.startTimer); this.cfg = { codec: m.codec, w: m.w, h: m.h }; this.state = 'ok'; this.lastPull = Date.now();
      this._granted();
      this.hw = m.hw === true ? 'hw' : m.hw === false ? 'sw' : ''; this.since = Date.now(); this.sent = [];
      this.d.active(true);
    });
    d.ipcMain.on('cap-chunk', (e, m) => {
      if (!own(e) || this.state !== 'ok' || !m || !(m.d instanceof Uint8Array) || m.d.length === 0 || m.d.length > 1.5 * 1024 * 1024) return;
      this._frame(m.k === true, Number.isFinite(m.ts) ? m.ts : 0, Buffer.from(m.d));
    });
    d.ipcMain.on('cap-err', (e, msg) => { if (own(e)) this._fail(String(msg || 'error').slice(0, 120)); });
  }

  _frame(key, ts, buf) { this.ring.push(key, ts, buf); this.sent.push([Date.now(), buf.length]); if (this.sent.length > 600) this.sent.shift(); if (this.out) this._stream(this.ring.frames[this.ring.frames.length - 1]); }

  /** El móvil abre una conexión continua: se empieza por el último fotograma clave y luego van según salen. */
  attach(msg, out, begin) {
    if (msg.sid !== this.sid || this.state !== 'ok') return false;
    const old = this.out; this.out = null; if (old) old.close();
    begin(); this.out = out; this.lastPull = this.lastSend = Date.now(); this.skip = false; this.graceTo = Date.now() + 2000;   // la tanda inicial (hasta 2 s de vídeo) no cuenta como atasco
    out.onClose(() => { if (this.out === out) this.out = null; });
    const f = this.ring.frames; let i = f.length - 1; while (i > 0 && !f[i].k) i--;
    if (i >= 0 && f[i].k) for (; i < f.length; i++) this._write(f[i].k ? 2 : 1, f[i].s, f[i].t, f[i].b); else this.skip = true;
    clearInterval(this.pingTimer);
    this.pingTimer = setInterval(() => { if (this.out !== out) return clearInterval(this.pingTimer); if (Date.now() - this.lastSend > 900) this._write(3, 0, 0, null); }, 500);
    return true;
  }

  _stream(f) {
    if (!f) return;
    // Si la red no da abasto, se salta hasta el siguiente fotograma clave en vez de acumular retraso
    const q = this.out.buffered(), max = Math.max(256 * 1024, (this.rate || 8e6) / 8 * 0.35);
    if (q < max / 2) this.graceTo = 0;
    if (this.skip ? !(f.k && q < max / 2) : q > max && Date.now() > this.graceTo) { this.skip = true; return; }
    this.skip = false; this._write(f.k ? 2 : 1, f.s, f.t, f.b);
  }

  _write(type, seq, pts, data) { this.lastSend = Date.now(); this.out.send(type, seq, pts, data, () => { this.lastPull = Date.now(); }); }

  async screens() {
    const ds = this.d.screen.getAllDisplays(), prim = this.d.screen.getPrimaryDisplay().id;
    return ds.slice(0, 8).map((x, i) => {
      const w = Math.round(x.size.width * x.scaleFactor), h = Math.round(x.size.height * x.scaleFactor);
      return { i, id: String(x.id), rot: x.rotation || 0, rect: this.d.physRect ? this.d.physRect(x) : null, n: `Pantalla ${i + 1}${x.id === prim ? ' (principal)' : ''}`, w, h };
    });
  }

  async handle(msg, peer) {
    const t = msg.type;
    if (t === 'scr-info') return { screens: (await this.screens()).map(s => [s.i, s.n, s.w, s.h]), on: this.d.enabled(), ctl: !!(this.d.control && this.d.control.d.enabled() && this.d.control.available()), busy: this.state === 'ok' || this.state === 'starting' || this.state === 'asking', ...(this.d.pant ? { ext: this.d.pant.avail() } : {}) };
    if (typeof msg.sid !== 'string' || !SID_RE.test(msg.sid)) return null;
    if (t === 'scr-start') return this._start(msg, peer);
    if (msg.sid !== this.sid) return { state: 'end' };
    if (t === 'scr-stop') { this.stop('El móvil dejó de ver la pantalla'); return { state: 'end' }; }
    if (t === 'scr-stat') { const n = (v, hi) => (Number.isFinite(v) && v >= 0 && v <= hi ? Math.round(v) : null); this.phone = { fps: n(msg.fps, 240), lat: n(msg.lat, 5000), drop: n(msg.drop, 1e6), t: Date.now() };
      // El móvil dice por qué imagen va: si se ha quedado más de 0,7 s atrás (búferes de red llenos), se corta hasta el siguiente fotograma clave
      const f = this.ring.frames, l = f[f.length - 1];
      if (this.out && l && Number.isInteger(msg.seq) && msg.seq > 0 && Date.now() > this.graceTo) { const g = f.find(x => x.s === msg.seq); if (g ? l.t - g.t > 7e5 : msg.seq < f[0].s) this.skip = true; }
      return {}; }
    if (t === 'scr-pull') {
      if (this.state === 'asking' || this.state === 'starting') return { state: 'wait' };
      if (this.state !== 'ok') return { state: this.state === 'deny' ? 'deny' : 'end', err: this.err };
      this.lastPull = Date.now();
      if (msg.key === true) this._key();
      const since = Number.isInteger(msg.seq) ? msg.seq : 0;
      await this.ring.wait(since, 300);
      if (this.state !== 'ok') return { state: 'end' };
      const r = this.ring.pull(since, Math.max(40, Math.round((this.fps || 30) / 2)));
      return { state: 'ok', reset: r.reset, last: r.last, frames: r.frames.map(f => ({ s: f.s, k: f.k ? 1 : 0, t: f.t, d: f.b.toString('base64') })) };
    }
    return null;
  }

  async _start(msg, peer) {
    if (!this.d.enabled()) return { state: 'deny', err: 'off' };
    if (msg.sid === this.sid && this.state !== 'idle') return this._status();
    if (msg.sid === this.sid) return { state: this.state === 'deny' ? 'deny' : 'end', err: this.err };
    this.stop(null);
    if (this.d.locked && this.d.locked()) return { state: 'err', err: 'El PC está bloqueado. Desbloquéalo y vuelve a intentarlo.' };
    // «Ampliar»: el monitor virtual aún no existe; se enciende cuando lo aceptas
    const ext = msg.ext && typeof msg.ext === 'object' ? { ratio: Number(msg.ext.ratio), size: String(msg.ext.size || ''), left: msg.ext.left === true } : null;
    if (ext) { const a = this.d.pant ? this.d.pant.avail() : 'none'; if (a !== 'ok') return { state: 'err', err: a === 'off' ? 'La segunda pantalla está apagada en el PC (Boya → Ajustes → Pantalla y control).' : 'Falta instalar la segunda pantalla en el PC (Boya → Ajustes → Pantalla y control).' }; }
    const screens = await this.screens(), mon = ext ? { i: -1, id: '', rot: 0, rect: null, n: 'Segunda pantalla', w: 1950, h: 900 } : screens.find(s => s.i === msg.mon) || screens[0];
    if (!mon) return { state: 'err', err: 'screens' };
    const base = PROFILES[msg.q] || PROFILES.mid;
    // FPS a medida (5–120). Con más FPS hace falta más caudal: el máximo sube de forma suave sobre 30 FPS.
    const fps = Number.isInteger(msg.fps) ? Math.min(MAX_FPS, Math.max(MIN_FPS, msg.fps)) : base.fps;
    const p = { w: base.w, fps, bitrate: Math.round(base.bitrate * Math.max(1, Math.pow(fps / 30, 0.7))) };
    const size = m => { const w = Math.max(2, Math.min(ext && msg.q === 'high' ? 2400 : p.w, m.w) & ~1); return [w, Math.max(2, Math.round(w * m.h / m.w) & ~1)]; };   // en la segunda pantalla, Alta no encoge: la letra sale nítida
    this.sid = msg.sid; this.state = 'asking'; this.err = ''; this.cfg = null; this.ring = new FrameRing(Math.max(90, fps * 3), 8 * 1024 * 1024, Math.max(45, fps));
    this.rate = p.bitrate; this.phone = null; this.ctl = false; this.monRect = mon.rect; this.ext = !!ext;
    if (ext) this.d.pant.prepare();   // mientras contestas se va preparando
    const wantCtl = msg.ctl === true && !!this.d.control && this.d.control.d.enabled() && this.d.control.available() && (!!ext || !!mon.rect);
    this.fps = fps; this.peer = String(peer || '').slice(0, 40); this.monName = mon.n;
    const gen = ++this.gen, ab = new AbortController(); this.askAbort = ab;
    this.d.toast({ title: ext ? 'Piden usar una segunda pantalla' : 'Piden ver tu pantalla', text: `${peer || 'El móvil'} · responde en la ventana de Boya`, icon: '🖥', ms: 6000 });
    const timer = setTimeout(() => ab.abort(), ASK_MS);
    (wantCtl || ext ? this.d.asker.ask(peer, ab.signal, ext ? (wantCtl ? 'ext' : 'extview') : 'control').then(a => (a === 'no' ? false : a)) : this.d.dialog.showMessageBox({
      type: 'question', title: 'Boya', buttons: ['Permitir', 'Rechazar'], defaultId: 1, cancelId: 1, noLink: true, signal: ab.signal,
      message: `«${peer || 'El móvil'}» quiere ver la pantalla de este PC`,
      detail: 'Verá todo lo que haya en esa pantalla, incluidos mensajes y contraseñas. Puedes parar cuando quieras desde el icono de Boya.'
    }).then(r => r.response === 0, () => false)).then(async ok => {
      clearTimeout(timer);
      if (gen !== this.gen || this.state !== 'asking') return;
      if (!ok) { this.state = 'deny'; this.err = 'deny'; if (ext) this._extOff(); return; }
      this.ctlAsk = ok === 'control' && wantCtl;   // aquí ya se sabe que la respuesta es de esta sesión
      this.enc = ''; this.slowWhy = ''; this.state = 'starting';
      this.timer = setInterval(() => { if (this.state === 'ok' && Date.now() - this.lastPull > IDLE_MS) this.stop('El móvil dejó de responder'); }, 2000);
      if (ext) {
        const r = await this.d.pant.turnOn({ ratio: ext.ratio, size: ext.size, fps, left: ext.left });
        if (gen !== this.gen) return;   // cortado mientras se encendía: stop() ya la ha mandado apagar
        if (r.err) { console.error('[segunda pantalla]', r.err); return this._fail('No se pudo encender la segunda pantalla'); }
        mon.rect = { x: r.x, y: r.y, width: r.width, height: r.height }; mon.w = r.width; mon.h = r.height;
        const id = this.d.settle ? await this.d.settle(mon.rect) : ''; if (gen !== this.gen) return;
        mon.id = id; this.monRect = mon.rect;
      }
      const [w, h] = size(mon);
      if (this.fast && mon.rect && !mon.rot && this.fast.available()) this._launchFast(mon, w, h, p);
      else { this.slowWhy = !this.fast ? '' : mon.rot ? 'pantalla girada' : 'falta boya-captura.exe'; this._launch(mon, w, h, p); }
    });
    return { state: 'wait' };
  }

  /** Capturador rápido (NVENC/AMF). Si no arranca de ninguna forma, se sigue con el de Chromium. */
  _launchFast(mon, w, h, p) {
    const gen = this.gen, mine = () => gen === this.gen;
    this.fast.start({ x: mon.rect.x, y: mon.rect.y, w, h, fps: p.fps, bitrate: p.bitrate, nvidiaFirst: this.d.nvidiaFirst ? this.d.nvidiaFirst() : true }, {
      start: i => { if (!mine()) return; this.enc = i.enc; this.hw = 'hw'; this.cfg = { codec: 'h264', w, h }; this.state = 'ok'; this._granted(); this.lastPull = this.since = Date.now(); this.sent = []; this.d.active(true); },
      frame: (key, buf, pts) => { if (mine() && this.state === 'ok' && buf.length <= 1.5 * 1024 * 1024) this._frame(key, Math.round(pts), buf); },
      fail: why => { if (!mine()) return; this.slowWhy = why; this._launch(mon, w, h, p); },
      lost: why => { if (mine()) { console.error('[captura] perdida:', why); this.stop('No se pudo seguir capturando la pantalla'); } }
    });
  }

  /** Se aceptó controlar: el permiso vale para esta sesión y se da cuando ya se ve la pantalla. */
  _granted() { if (this.ctlAsk && this.d.control) { this.ctl = true; this.d.control.grant(this.sid); } this.ctlAsk = false; }

  _status() {
    if (this.state === 'ok') return { state: 'ok', ...this.cfg, ctl: this.ctl };
    if (this.state === 'asking' || this.state === 'starting') return { state: 'wait' };
    return { state: this.state === 'deny' ? 'deny' : 'err', err: this.err };
  }

  async _launch(mon, w, h, p) {
    this.state = 'starting';
    const gen = this.gen;
    try {
      const srcs = await this.d.desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } });
      const src = srcs.find(s => s.display_id === mon.id) || (this.ext ? null : srcs[mon.i] || srcs[0]);   // con la segunda pantalla nunca se enseña otra en su lugar
      if (gen !== this.gen) return;
      if (!src) return this._fail('No se pudo capturar la pantalla');
      const ses = this.d.session.fromPartition('boya-capture');
      ses.setPermissionRequestHandler((_wc, perm, cb) => cb(perm === 'media'));
      ses.setPermissionCheckHandler((_wc, perm) => perm === 'media');
      const win = new this.d.BrowserWindow({
        show: false, width: 320, height: 240, skipTaskbar: true, focusable: false,
        webPreferences: { preload: path.join(__dirname, 'capture-preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, webviewTag: false, backgroundThrottling: false, session: ses }
      });
      this.win = win;
      win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      win.webContents.on('will-navigate', e => e.preventDefault());
      win.webContents.on('render-process-gone', () => this._fail('Se cerró la captura'));
      win.webContents.once('did-finish-load', () => { if (!win.isDestroyed()) win.webContents.send('cap-start', { sourceId: src.id, w, h, fps: p.fps, bitrate: p.bitrate }); });
      this.startTimer = setTimeout(() => this._fail('La captura no arrancó'), START_MS);
      await win.loadFile(path.join(__dirname, 'renderer', 'capture.html'));
    } catch (e) { if (gen === this.gen) this._fail('No se pudo iniciar la captura'); }
  }

  _extOff() { if (this.ext) { this.ext = false; this.d.pant.off(); } }

  _key() { if (this.win && !this.win.isDestroyed()) this.win.webContents.send('cap-key'); }

  _fail(msg) { if (this.state === 'idle') return; const was = this.state, sid = this.sid; this.stop(null); this.state = 'err'; this.err = msg; this.sid = sid; if (was === 'ok' || was === 'starting') this.d.toast({ title: 'Pantalla compartida: error', text: msg, icon: '⚠', ms: 6000 }); }

  stop(why) {
    const was = this.state;
    this.gen++;
    clearInterval(this.timer); clearTimeout(this.startTimer); this.timer = null;
    if (this.askAbort) { try { this.askAbort.abort(); } catch {} this.askAbort = null; }
    this.ctl = this.ctlAsk = false; if (this.d.control) this.d.control.stop(null);
    if (this.fast) this.fast.stop();
    this._extOff();
    const o = this.out; this.out = null; clearInterval(this.pingTimer); if (o) { o.send(4, 0, 0, null); o.close(); }
    const w = this.win; this.win = null;
    if (w && !w.isDestroyed()) { try { w.webContents.send('cap-stop'); } catch {} setTimeout(() => { try { if (!w.isDestroyed()) w.destroy(); } catch {} }, 400); }
    this.ring.clear(); this.state = 'idle'; this.sid = ''; this.cfg = null;
    if (was === 'ok' || was === 'starting') { this.d.active(false); if (why) this.d.toast({ title: 'Pantalla compartida terminada', text: why, icon: '🖥', ms: 4000 }); }
  }

  /** Datos para la isla: a quién, desde cuándo y cómo va el vídeo (FPS y Mbps medidos en los últimos 3 s). */
  stats() {
    if (this.state !== 'ok') return null;
    const now = Date.now(), span = Math.max(1000, Math.min(3000, now - this.since)), r = this.sent.filter(x => now - x[0] <= span);
    return { peer: this.peer, mon: this.monName, ext: this.ext, since: this.since, w: this.cfg.w, h: this.cfg.h, want: this.fps, hw: this.hw, enc: this.enc, slow: this.slowWhy, times: this.enc && this.fast ? this.fast.times : null, ph: this.phone && now - this.phone.t < 7000 ? { fps: this.phone.fps, lat: this.phone.lat, drop: this.phone.drop } : null,
      fps: Math.round(r.length * 1000 / span), mbps: Math.round(r.reduce((a, x) => a + x[1], 0) * 8 / span / 100) / 10 };
  }

  isActive() { return this.state === 'ok' || this.state === 'starting'; }
}

module.exports = { ScreenShare, FrameRing, PROFILES };
