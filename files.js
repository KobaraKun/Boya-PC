// Archivos que el PC ofrece al móvil. La ruta real nunca sale del PC: el móvil solo conoce un identificador al azar.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MAX_SIZE = 5 * 1024 * 1024 * 1024, MAX_CHUNK = 4 * 1024 * 1024, MAX_OFFERS = 3, IDLE_MS = 60 * 60 * 1000;
const FID_RE = /^[a-f0-9]{24}$/;

function cleanName(p) {
  let n = path.win32.basename(String(p || '')).replace(/[\u0000-\u001f\u007f\\/:*?"<>|]/g, '_');
  // Windows quita los puntos y espacios del final (y no se admiten al principio): «a.exe.» acabaría siendo «a.exe»
  n = n.replace(/^[\s.]+/, '').replace(/[\s.]+$/, '');
  if (n.length > 100) { const e = path.extname(n).slice(0, 12); n = n.slice(0, 100 - e.length) + e; n = n.replace(/[\s.]+$/, ''); }
  if (/^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\.|$)/i.test(n)) n = '_' + n;   // nombres reservados de Windows
  return n || 'archivo';
}

class FileOffers {
  constructor() { this.map = new Map(); }
  _gc() {
    const now = Date.now();
    for (const [k, o] of this.map) if (now - o.t > IDLE_MS) this.map.delete(k);
  }
  // Devuelve { fid, name, size } o { error }.
  offer(file) {
    this._gc();
    let st;
    try { st = fs.statSync(file); } catch { return { error: 'missing' }; }
    if (!st.isFile()) return { error: 'notfile' };
    if (st.size <= 0) return { error: 'empty' };
    if (st.size > MAX_SIZE) return { error: 'big' };
    while (this.map.size >= MAX_OFFERS) this.map.delete(this.map.keys().next().value);
    const fid = crypto.randomBytes(12).toString('hex');
    const o = { file, name: cleanName(file), size: st.size, mtime: st.mtimeMs, t: Date.now(), got: 0 };
    this.map.set(fid, o);
    return { fid, name: o.name, size: o.size };
  }
  // Lee un trozo. msg = { fid, off, len }. Devuelve { off, n, data, eof } o null.
  async read(msg) {
    this._gc();
    const o = FID_RE.test(String(msg && msg.fid)) ? this.map.get(msg.fid) : null;
    if (!o) return null;
    const off = msg.off, len = msg.len;
    if (!Number.isSafeInteger(off) || off < 0 || off >= o.size || !Number.isSafeInteger(len) || len < 1) return null;
    let fh;
    try {
      fh = await fs.promises.open(o.file, 'r');
      const st = await fh.stat();
      if (st.size !== o.size || st.mtimeMs !== o.mtime) { this.map.delete(msg.fid); return null; } // el archivo cambió
      const want = Math.min(len, MAX_CHUNK, o.size - off), buf = Buffer.alloc(want);
      const { bytesRead } = await fh.read(buf, 0, want, off);
      if (bytesRead <= 0) return null;
      o.t = Date.now(); o.got = Math.max(o.got, off + bytesRead);
      return { off, n: bytesRead, data: buf.subarray(0, bytesRead).toString('base64'), eof: off + bytesRead >= o.size };
    } catch { return null; } finally { if (fh) try { await fh.close(); } catch {} }
  }
  // El móvil confirma que lo recibió entero. Devuelve el nombre si cuadra.
  done(msg) {
    const o = FID_RE.test(String(msg && msg.fid)) ? this.map.get(msg.fid) : null;
    if (!o) return null;
    this.map.delete(msg.fid);
    return { name: o.name, size: o.size, complete: msg.ok === true && o.got >= o.size };
  }
  cancel(fid) { return this.map.delete(fid); }
  get(fid) { return this.map.get(fid) || null; }
}
module.exports = { FileOffers, cleanName, MAX_SIZE, MAX_CHUNK };
