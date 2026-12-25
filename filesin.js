// Archivos que manda el móvil al PC (hasta 5 GB). Se guardan en una sola carpeta, con nombre limpio y sin tocar nada más del disco.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { cleanName, MAX_SIZE } = require('./files');

const IDLE_MS = 10 * 60 * 1000, MAX_CHUNK = 1024 * 1024 + 16, KEEP_FREE = 500 * 1024 * 1024;
// Tipos que ejecutan cosas al abrirse: no se aceptan desde el móvil.
const BAD_EXT = new Set(['.pif', '.appref-ms', '.library-ms', '.searchconnector-ms', '.settingcontent-ms', '.vhd', '.vhdx', '.iso', '.img', '.application', '.gadget', '.msp', '.mst', '.inf', '.chm', '.sct', '.wsc', '.ps1xml', '.psc1', '.jnlp', '.rdp', '.diagcab', '.theme', '.themepack', '.xll', '.shb', '.shs', '.ocx', '.sys', '.docm', '.xlsm', '.pptm', '.dotm', '.xlam', '.ppam', '.sldm', '.wsf', '.hta', '.exe', '.msi', '.bat', '.cmd', '.com', '.scr', '.ps1', '.psm1', '.vbs', '.vbe', '.js', '.jse', '.wsf', '.wsh', '.hta', '.jar', '.lnk', '.reg', '.dll', '.cpl', '.msc', '.appx', '.msix', '.url', '.scf']);
const TID_RE = /^[a-f0-9]{16}$/;

class FileIn {
  constructor(dir) { this.dir = dir; this.cur = null; this._chain = Promise.resolve(); }
  // Una sola operación a la vez: así dos peticiones simultáneas (reintentos) no se pisan
  _serial(fn) { const r = this._chain.then(fn, fn); this._chain = r.catch(() => {}); return r; }
  _drop(del) {
    const c = this.cur; this.cur = null; if (!c) return;
    clearTimeout(c.timer);
    try { c.fh.close().catch(() => {}); } catch {}
    if (del) { try { fs.unlinkSync(c.part); } catch {} }
  }
  start(msg) { return this._serial(() => this._start(msg)); }
  async _start(msg) {
    const size = msg && msg.size;
    if (!Number.isSafeInteger(size) || size <= 0) return { err: 'size' };
    if (size > MAX_SIZE) return { err: 'big' };
    const name = cleanName(msg.name);
    if (BAD_EXT.has(path.extname(name).toLowerCase())) return { err: 'ext' };
    if (this.cur) this._drop(true);   // una subida a la vez: la nueva sustituye a una abandonada
    try {
      fs.mkdirSync(this.dir, { recursive: true });
      if (fs.promises.statfs) { const s = await fs.promises.statfs(this.dir); if (Number(s.bavail) * Number(s.bsize) < size + KEEP_FREE) return { err: 'disk' }; }
      const tid = crypto.randomBytes(8).toString('hex'), part = path.join(this.dir, '.boya-' + tid + '.part');
      const fh = await fs.promises.open(part, 'wx');
      const c = this.cur = { tid, name, size, got: 0, part, fh, timer: 0, t: Date.now() };
      c.timer = setTimeout(() => { if (this.cur === c) this._drop(true); }, IDLE_MS);
      return { tid, name };
    } catch { return { err: 'write' }; }
  }
  // Trozo en la posición off. Si no es la que toca, se contesta con la que toca para que el móvil reanude desde ahí.
  chunk(msg) { return this._serial(() => this._chunk(msg)); }
  async _chunk(msg) {
    const c = this.cur;
    if (!c || !TID_RE.test(String(msg.tid)) || msg.tid !== c.tid) return { err: 'gone' };
    if (typeof msg.data !== 'string' || msg.data.length > MAX_CHUNK * 1.4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(msg.data)) return { err: 'bad' };
    if (msg.off !== c.got) return { got: c.got };
    const buf = Buffer.from(msg.data, 'base64');
    if (buf.length === 0 || buf.length > MAX_CHUNK || c.got + buf.length > c.size) return { err: 'bad' };
    try { await c.fh.write(buf, 0, buf.length, c.got); } catch { if (this.cur === c) this._drop(true); return { err: 'write' }; }
    c.got += buf.length; c.t = Date.now();
    clearTimeout(c.timer); c.timer = setTimeout(() => { if (this.cur === c) this._drop(true); }, IDLE_MS);
    return { got: c.got };
  }
  end(msg) { return this._serial(() => this._end(msg)); }
  async _end(msg) {
    const c = this.cur;
    if (!c || msg.tid !== c.tid) return { err: 'gone' };
    if (c.got !== c.size) return { got: c.got, err: 'short' };
    try {
      await c.fh.close();
      let final = path.join(this.dir, c.name), n = 1;
      const ext = path.extname(c.name), base = c.name.slice(0, c.name.length - ext.length);
      while (fs.existsSync(final)) final = path.join(this.dir, base + ' (' + (n++) + ')' + ext);
      fs.renameSync(c.part, final);
      try { if (process.platform === 'win32') fs.writeFileSync(final + ':Zone.Identifier', '[ZoneTransfer]\r\nZoneId=3\r\n'); } catch {}   // «Mark of the Web»: SmartScreen y Office desconfían de lo que viene de fuera
      clearTimeout(c.timer); this.cur = null;
      return { saved: final, name: path.basename(final), size: c.size };
    } catch { if (this.cur === c) this._drop(true); return { err: 'write' }; }
  }
  abort(msg) { return this._serial(async () => { if (this.cur && msg.tid === this.cur.tid) this._drop(true); return {}; }); }
  progress() { const c = this.cur; return c ? { name: c.name, size: c.size, got: c.got } : null; }
}
module.exports = { FileIn, BAD_EXT };
