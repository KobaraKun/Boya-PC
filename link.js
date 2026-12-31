// Receptor de «Boya Móvil» por Wi-Fi.
// Protocolo v1: POST /boya/v1, cuerpo = base64( nonce[12] | cifrado | etiqueta[16] ) con AES-256-GCM.
// La clave de 32 bytes se comparte una sola vez al emparejar (QR). Todo lo que no se descifra bien se rechaza.
const http = require('http');
const os = require('os');
const crypto = require('crypto');
const EventEmitter = require('events');

const DEFAULT_PORT = 47625;
const AAD_REQ = Buffer.from('boya-v1'), AAD_RES = Buffer.from('boya-v1-r');
const MAX_BODY = 32 * 1024, MAX_BIG = 2 * 1024 * 1024 + 512 * 1024, SKEW_MS = 5 * 60 * 1000, MAX_IDS = 500;
const KEY_RE = /^[A-Za-z0-9_-]{43}$/;

const newKey = () => crypto.randomBytes(32).toString('base64url');
function parseKey(s) {
  if (typeof s !== 'string' || !KEY_RE.test(s)) return null;
  const b = Buffer.from(s, 'base64url');
  return b.length === 32 ? b : null;
}
function seal(key, obj, aad) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(aad);
  const ct = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return Buffer.concat([iv, ct, c.getAuthTag()]).toString('base64');
}
function open(key, b64, aad) {
  if (!/^[A-Za-z0-9+/]+=*$/.test(b64)) throw new Error('base64');
  const raw = Buffer.from(b64, 'base64');
  if (raw.length < 12 + 16 + 2) throw new Error('corto');
  const d = crypto.createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
  d.setAAD(aad); d.setAuthTag(raw.subarray(raw.length - 16));
  return JSON.parse(Buffer.concat([d.update(raw.subarray(12, raw.length - 16)), d.final()]).toString('utf8'));
}

function isPrivateIp(ip) {
  ip = String(ip || '').replace(/^::ffff:/i, '');
  if (ip === '::1') return true;
  const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(ip);
  if (!m) return /^f[cd][0-9a-f]{2}:/i.test(ip) || /^fe80:/i.test(ip);
  const a = +m[1], b = +m[2];
  return a === 10 || a === 127 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254);
}

// Direcciones IPv4 locales; las de casa (192.168…) primero.
function lanHosts() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const i of list || []) {
    if (i.family === 'IPv4' && !i.internal && isPrivateIp(i.address) && !i.address.startsWith('169.254.')) out.push(i.address);
  }
  const rank = a => (a.startsWith('192.168.') ? 0 : a.startsWith('10.') ? 1 : 2);
  return [...new Set(out)].sort((x, y) => rank(x) - rank(y)).slice(0, 3);
}

function pairPayload({ key, port, name }) {
  const hosts = lanHosts();
  const q = new URLSearchParams({ v: '1', h: hosts.join(','), p: String(port), k: key, n: String(name || os.hostname()).slice(0, 30) });
  return 'boya://link?' + q.toString().replace(/%2C/g, ',');
}

// Icono de la app que manda el móvil: PNG pequeño en base64. Se comprueba que de verdad es un PNG de tamaño razonable.
function cleanIcon(s) {
  if (typeof s !== 'string' || s.length < 50 || s.length > 12000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(s)) return '';
  try {
    const b = Buffer.from(s, 'base64');
    if (b.length < 40 || b.length > 9000 || b.readUInt32BE(0) !== 0x89504e47 || b.readUInt32BE(4) !== 0x0d0a1a0a || b.toString('latin1', 12, 16) !== 'IHDR') return '';
    const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
    return w >= 8 && w <= 128 && h >= 8 && h <= 128 ? 'data:image/png;base64,' + s : '';
  } catch { return ''; }
}
const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
// Igual, pero conserva saltos de línea y tabuladores (textos compartidos).
const cleanMulti = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ').trim().slice(0, n);
const NID_RE = /^[\u0020-\u007e]{1,200}$/;

const POLL_MS = 25000, ONLINE_MS = 50000, CMD_TTL_MS = 2 * 60 * 1000, MAX_CMDS = 20;

class LinkServer extends EventEmitter {
  constructor() {
    super();
    this.server = null; this.key = null; this.port = DEFAULT_PORT; this.error = ''; this.cfgHandler = null; this.actHandler = null; this.fileHandler = null; this.inHandler = null; this.scrHandler = null; this.streamHandler = null; this.upHandler = null; this.ctlHandler = null; this.ups = new Set();
    this.lastSeen = 0; this.count = 0; this.ids = new Map(); this.big = 0; this.hits = new Map();
    this.phone = { bat: -1, chg: false, ring: false, lastPoll: 0 };
    this.cmds = []; this.waiting = null;
  }
  configure({ key, port } = {}) {
    this.stop();
    this.key = parseKey(key); this.port = Number.isInteger(port) && port >= 1024 && port <= 65535 ? port : DEFAULT_PORT;
    this.error = '';
    if (this.key) this._start();
    this.emit('status', this.status());
  }
  stop() {
    this._release([]);
    this.cmds = [];
    this.phone = { bat: -1, chg: false, ring: false, lastPoll: 0 };
    if (this.server) { try { this.server.close(); this.server.closeAllConnections && this.server.closeAllConnections(); } catch {} }
    for (const x of this.ups) x.destroy();
    this.ups.clear();
    this.server = null;
  }
  status() { return { listening: !!(this.server && this.server.listening), port: this.port, error: this.error, lastSeen: this.lastSeen, count: this.count, phone: this.phoneState() }; }

  phoneOnline() { return !!this.waiting || (Date.now() - this.phone.lastPoll < ONLINE_MS && this.phone.lastPoll > 0); }
  /** El móvil tiene widgets puestos y quiere saber cuándo cambia la música. */
  wantsMedia() { return this.phone.widgets === true && this.phoneOnline(); }
  phoneState() { return { online: this.phoneOnline(), bat: this.phone.bat, chg: this.phone.chg, ring: this.phone.ring }; }

  // Cola de órdenes PC → móvil. El móvil las recoge con su petición «poll» (que se queda esperando hasta 25 s).
  // Devuelve false si el móvil no está conectado ahora o la orden no es válida.
  send(cmd) {
    const c = this._validCmd(cmd);
    if (!c || !this.key || !this.phoneOnline()) return false;
    const now = Date.now();
    this.cmds = this.cmds.filter(x => now - x.t < CMD_TTL_MS);
    if (c.c === 'media') this.cmds = this.cmds.filter(x => x.c.c !== 'media');
    if (this.cmds.length >= MAX_CMDS) return false;
    this.cmds.push({ t: now, c });
    if (this.waiting) this._release(this._take());
    return true;
  }
  _validCmd(cmd) {
    if (!cmd || typeof cmd !== 'object') return null;
    if (cmd.c === 'screen') return { c: 'screen' };
    if (cmd.c === 'media') return { c: 'media' };   // «ha cambiado la música»: sin decir cuál; el móvil pregunta
    if (cmd.c === 'ring') return { c: 'ring', on: !!cmd.on };
    if (cmd.c === 'dismiss' && typeof cmd.nid === 'string' && NID_RE.test(cmd.nid)) return { c: 'dismiss', nid: cmd.nid };
    if (cmd.c === 'reply' && typeof cmd.nid === 'string' && NID_RE.test(cmd.nid)) {
      const text = cleanMulti(cmd.text, 500); return text ? { c: 'reply', nid: cmd.nid, text } : null;
    }
    if (cmd.c === 'alert' && ['bat', 'temp', 'dl', 'power'].includes(cmd.kind)) {
      const title = clean(cmd.title, 60), text = clean(cmd.text, 200); return title ? { c: 'alert', kind: cmd.kind, title, text } : null;
    }
    if (cmd.c === 'file' && /^[a-f0-9]{24}$/.test(String(cmd.fid)) && Number.isSafeInteger(cmd.size) && cmd.size > 0 && cmd.size <= 5 * 1024 * 1024 * 1024) {
      const name = clean(cmd.name, 100); return name ? { c: 'file', fid: cmd.fid, name, size: cmd.size } : null;
    }
    if (cmd.c === 'clip') { const text = cleanMulti(cmd.text, 4000); return text ? { c: 'clip', text } : null; }
    if (cmd.c === 'text') { const text = cleanMulti(cmd.text, 4000); return text ? { c: 'text', text } : null; }
    return null;
  }
  _take() { const out = this.cmds.splice(0, 10).map(x => x.c); return out; }
  _release(cmds) {
    const w = this.waiting; if (!w) return;
    this.waiting = null; clearTimeout(w.timer);
    try { this._reply(w.res, 200, seal(this.key, { ok: true, name: os.hostname().slice(0, 30), t: Date.now(), cmds }, AAD_RES)); } catch {}
  }
  _setPhone(msg) {
    const p = this.phone; let changed = false;
    const bat = Number.isInteger(msg.bat) && msg.bat >= 0 && msg.bat <= 100 ? msg.bat : p.bat;
    const chg = typeof msg.chg === 'boolean' ? msg.chg : p.chg;
    const ring = typeof msg.ring === 'boolean' ? msg.ring : p.ring;
    if (bat !== p.bat || chg !== p.chg || ring !== p.ring) changed = true;
    p.bat = bat; p.chg = chg; p.ring = ring;
    return changed;
  }

  _limited(ip, fail) {
    const now = Date.now(), h = (this.hits.get(ip) || []).filter(t => now - t < 60000);
    h.push(now); if (fail) h.push(now, now); // los fallos pesan el triple
    this.hits.set(ip, h);
    if (this.hits.size > 200) this.hits.clear();
    return h.length > 120;
  }

  _start() {
    const srv = http.createServer((req, res) => this._handle(req, res));
    srv.headersTimeout = 5000; srv.requestTimeout = 10000; srv.timeout = 0; srv.keepAliveTimeout = 2000; srv.maxHeadersCount = 30;
    srv.on('error', e => { this.error = e.code === 'EADDRINUSE' ? 'port' : 'listen'; this.server = null; this.emit('status', this.status()); });
    srv.on('listening', () => { this.error = ''; this.emit('status', this.status()); });
    srv.on('upgrade', (req, socket, head) => this._upgrade(req, socket, head));
    this.server = srv;
    srv.listen(this.port, '0.0.0.0');
  }

  _reply(res, code, body) {
    res.writeHead(code, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store', Connection: 'close' });
    res.end(body || '');
  }

  /** Petición con la hora correcta y que no se haya usado ya. */
  _fresh(msg, now) {
    if (!msg || msg.v !== 1 || typeof msg.t !== 'number' || Math.abs(now - msg.t) > SKEW_MS
      || typeof msg.id !== 'string' || msg.id.length < 6 || msg.id.length > 64 || this.ids.has(msg.id)) return false;
    this.ids.set(msg.id, now);
    // se olvidan por antigüedad (más allá de la ventana de validez), no por cantidad: así una subida larga no deja repetir peticiones viejas
    for (const [k, t] of this.ids) { if (now - t > 2 * SKEW_MS || this.ids.size > 50000) this.ids.delete(k); else break; }
    return true;
  }

  /**
   * Pantalla del móvil hacia el PC: una conexión en los dos sentidos. El móvil manda [largo u32][petición sellada] y, si se acepta,
   * registros [largo u32][nonce 12][AES-GCM] con {tipo, número, hora, datos}. Cada sentido y cada sesión (sid) llevan su propia etiqueta.
   */
  _upgrade(req, socket, head) {
    const ip = socket.remoteAddress || '', bye = code => { try { socket.end(`HTTP/1.1 ${code} \r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); } catch {} setTimeout(() => socket.destroy(), 1000).unref(); };
    socket.on('error', () => {});
    if (!isPrivateIp(ip)) return bye(403);
    if (req.method !== 'POST' || req.url !== '/boya/v1' || String(req.headers.upgrade).toLowerCase() !== 'boya-up' || !this.key) return bye(400);
    if (this._limited(ip, false)) return bye(429);
    const key = this.key; let buf = Buffer.alloc(0), conn = null, aadIn = null, lastSeq = 0, dead = false, maxRec = 0;
    socket.setNoDelay(true); this.ups.add(socket);
    const hello = setTimeout(() => socket.destroy(), 5000);
    const parse = () => {
      while (!dead && buf.length >= 4) {
        const len = buf.readUInt32BE(0);
        if (len > (conn ? maxRec : 8192) || len < 16) { dead = true; if (!conn) { this._limited(ip, true); return bye(400); } return socket.destroy(); }
        if (buf.length < 4 + len) return;
        const rec = buf.subarray(4, 4 + len); buf = buf.subarray(4 + len);
        if (!conn) {
          clearTimeout(hello);
          let msg; try { msg = open(key, rec.toString('ascii'), AAD_REQ); } catch { dead = true; this._limited(ip, true); return bye(401); }
          if (!this._fresh(msg, Date.now()) || !['scr-up', 'scr-ctl'].includes(msg.type) || typeof msg.sid !== 'string' || !/^[A-Za-z0-9]{8,32}$/.test(msg.sid)) { dead = true; this._limited(ip, true); return bye(400); }
          // vídeo que sube (u/d) y control del PC (c/e): etiquetas distintas para que un registro de uno no valga en el otro
          const ctl = msg.type === 'scr-ctl', handler = ctl ? this.ctlHandler : this.upHandler; maxRec = ctl ? 2048 : 3 * 1024 * 1024;
          aadIn = Buffer.from((ctl ? 'boya-v1-c|' : 'boya-v1-u|') + msg.sid); const aadOut = Buffer.from((ctl ? 'boya-v1-e|' : 'boya-v1-d|') + msg.sid); let seqOut = 0;
          const c = { onRecord: null, onClose: null,
            send(type, data) { if (dead || socket.destroyed) return; const h = Buffer.alloc(5); h[0] = type; h.writeUInt32BE(++seqOut, 1); const iv = crypto.randomBytes(12), e = crypto.createCipheriv('aes-256-gcm', key, iv); e.setAAD(aadOut); const b = Buffer.concat([e.update(h), ...(data && data.length ? [e.update(data)] : []), e.final(), e.getAuthTag()]), l = Buffer.alloc(4); l.writeUInt32BE(12 + b.length, 0); socket.write(Buffer.concat([l, iv, b])); },
            close() { if (!socket.destroyed) { socket.end(); setTimeout(() => socket.destroy(), 800).unref(); } } };
          this.lastSeen = Date.now();
          let ok = false; try { ok = !!handler && handler({ sid: msg.sid, name: clean(msg.name, 40) }, c); } catch { ok = false; }
          if (!ok) { dead = true; return bye(403); }
          conn = c; socket.write('HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: boya-up\r\n\r\n');
          continue;
        }
        let p;
        try { if (len < 12 + 13 + 16) throw 0; const d = crypto.createDecipheriv('aes-256-gcm', key, rec.subarray(0, 12)); d.setAAD(aadIn); d.setAuthTag(rec.subarray(len - 16)); p = Buffer.concat([d.update(rec.subarray(12, len - 16)), d.final()]); } catch { dead = true; return socket.destroy(); }
        const seq = p.readUInt32BE(1); if (seq <= lastSeq) { dead = true; return socket.destroy(); } lastSeq = seq;
        if (conn.onRecord) conn.onRecord(p[0], Number(p.readBigUInt64BE(5)), p.subarray(13));
      }
    };
    // se junta solo cuando hay un registro entero (un fotograma llega en muchos trozos)
    let parts = [], have = 0, need = 4;
    const feed = d => {
      if (dead) return;
      parts.push(d); have += d.length; if (have < need) return;
      buf = Buffer.concat(parts); parse(); if (dead) return;
      parts = buf.length ? [buf] : []; have = buf.length; need = have >= 4 ? 4 + Math.min(buf.readUInt32BE(0), 4 * 1024 * 1024) : 4;
    };
    socket.on('data', feed);
    socket.on('end', () => socket.destroy());          // el servidor http deja las conexiones a medio cerrar
    socket.setTimeout(6000, () => socket.destroy());   // el móvil manda algo cada segundo: si calla, se ha caído el Wi-Fi
    socket.on('close', () => { clearTimeout(hello); this.ups.delete(socket); if (conn && conn.onClose) conn.onClose(); });
    if (head && head.length) feed(Buffer.from(head));
  }

  _handle(req, res) {
    const ip = req.socket.remoteAddress || '';
    if (!isPrivateIp(ip)) return this._reply(res, 403);
    if (req.method !== 'POST' || req.url !== '/boya/v1') return this._reply(res, 404);
    if (this._limited(ip, false)) return this._reply(res, 429);
    const isBig = req.headers['x-boya-big'] === '1';
    const len = Number(req.headers['content-length']), max = isBig ? MAX_BIG : MAX_BODY;
    if (!Number.isFinite(len) || len > max) return this._reply(res, 413);
    if (isBig) { if (this.big >= 3) return this._reply(res, 429); this.big++; let freed = false; const free = () => { if (!freed) { freed = true; this.big--; } }; res.once('close', free); req.once('close', free); }
    const chunks = []; let n = 0, dead = false;
    req.on('data', d => { n += d.length; if (n > max) { dead = true; req.destroy(); } else chunks.push(d); });
    req.on('error', () => {});
    req.on('end', () => {
      if (dead) return;
      let msg;
      try { msg = open(this.key, Buffer.concat(chunks).toString('ascii'), AAD_REQ); }
      catch { this._limited(ip, true); return this._reply(res, 401); }
      const now = Date.now();
      if (!this._fresh(msg, now)) { this._limited(ip, true); return this._reply(res, 400); }
      this.lastSeen = now;
      const wasOnline = this.phoneOnline();
      const changed = this._setPhone(msg);
      if (msg.type === 'notif') {
        this.count++;
        this.emit('notif', {
          app: clean(msg.app, 40), pkg: /^[A-Za-z0-9_.]{1,100}$/.test(msg.pkg || '') ? msg.pkg : '',
          title: clean(msg.title, 120), text: clean(msg.text, 400),
          nid: typeof msg.nid === 'string' && NID_RE.test(msg.nid) ? msg.nid : '', reply: msg.reply === true, ico: cleanIcon(msg.ico)
        });
      } else if (msg.type === 'gone') {
        if (typeof msg.nid === 'string' && NID_RE.test(msg.nid)) this.emit('gone', { nid: msg.nid });
      } else if (msg.type === 'share') {
        const text = cleanMulti(msg.text, 4000);
        if (text) this.emit('share', { text });
      } else if (msg.type === 'poll') {
        // Se responde ya si hay órdenes; si no, se deja la petición abierta hasta que haya una o pasen 25 s.
        this.phone.lastPoll = now;
        this.phone.widgets = msg.w === true;
        const now2 = Date.now();
        this.cmds = this.cmds.filter(x => now2 - x.t < CMD_TTL_MS);
        if (this.waiting) this._release([]);
        if (this.cmds.length) {
          this._reply(res, 200, seal(this.key, { ok: true, name: os.hostname().slice(0, 30), t: now, cmds: this._take() }, AAD_RES));
        } else {
          const w = { res, timer: setTimeout(() => this._release([]), POLL_MS) };
          this.waiting = w;
          res.on('close', () => { if (this.waiting === w) { clearTimeout(w.timer); this.waiting = null; } });
        }
        if (changed || !wasOnline) this.emit('status', this.status());
        return;
      } else if (msg.type === 'cfg-get' || msg.type === 'cfg-set' || msg.type === 'act-get' || msg.type === 'act') {
        // Control remoto (el móvil lee/cambia los ajustes de Boya y manda acciones). Lo resuelve main.js con listas blancas.
        let out = null;
        const h = msg.type.startsWith('cfg') ? this.cfgHandler : this.actHandler;
        try { out = h ? h(msg) : null; } catch { out = null; }
        if (!out || typeof out !== 'object') return this._reply(res, 400);
        if (changed || !wasOnline) this.emit('status', this.status());
        return this._reply(res, 200, seal(this.key, { ok: true, name: os.hostname().slice(0, 30), t: now, ...out }, AAD_RES));
      } else if (typeof msg.type === 'string' && msg.type.startsWith('fput')) {
        // Archivo que manda el móvil al PC, por trozos. Tampoco cuenta para el límite de ritmo.
        const h = this.hits.get(ip); if (h && h.length) h.pop();
        const ih = this.inHandler;
        if (!ih || !['fput-start', 'fput', 'fput-end', 'fput-abort'].includes(msg.type)) return this._reply(res, 400);
        Promise.resolve().then(() => ih(msg)).then(out => {
          if (!out || typeof out !== 'object') return this._reply(res, 400);
          if (changed || !wasOnline) this.emit('status', this.status());
          this._reply(res, 200, seal(this.key, { ok: true, name: os.hostname().slice(0, 30), t: now, ...out }, AAD_RES));
        }).catch(() => this._reply(res, 400));
        return;
      } else if (msg.type === 'scr-stream') {
        // Vídeo de la pantalla por una sola conexión que se queda abierta: registros [largo u32][nonce 12][AES-GCM], atados a la sesión (sid).
        const h = this.hits.get(ip); if (h && h.length) h.pop();
        const sid = typeof msg.sid === 'string' && /^[A-Za-z0-9]{8,32}$/.test(msg.sid) ? msg.sid : '';
        if (!sid || !this.streamHandler) return this._reply(res, 400);
        const key = this.key, aad = Buffer.from('boya-v1-s|' + sid), closers = [];
        let open = true;
        const out = {
          send(type, seq, ptsUs, data, cb) {
            if (!open) return false;
            const head = Buffer.alloc(13); head[0] = type; head.writeUInt32BE(seq >>> 0, 1); head.writeBigUInt64BE(BigInt(Math.max(0, Math.round(ptsUs))), 5);
            const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv); c.setAAD(aad);
            const parts = [c.update(head)]; if (data && data.length) parts.push(c.update(data)); parts.push(c.final(), c.getAuthTag());
            const body = Buffer.concat(parts), len = Buffer.alloc(4); len.writeUInt32BE(12 + body.length, 0);
            res.write(Buffer.concat([len, iv, body]), e => { if (!e && cb) cb(); });
            return true;
          },
          buffered: () => res.writableLength,
          close() { if (open) { open = false; res.end(); setTimeout(() => { try { res.destroy(); } catch {} }, 1500).unref(); } },
          onClose(f) { closers.push(f); }
        };
        res.on('close', () => { open = false; for (const f of closers) f(); });
        res.on('error', () => {});
        let ok = false;
        try { ok = this.streamHandler(msg, out, () => { res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', Connection: 'close' }); if (res.socket) res.socket.setNoDelay(true); res.flushHeaders(); }); } catch { ok = false; }
        if (!ok) { open = false; if (!res.headersSent) this._reply(res, 400); else res.destroy(); }
        return;
      } else if (typeof msg.type === 'string' && msg.type.startsWith('scr-')) {
        // Pantalla del PC en el móvil: fotogramas cifrados que el móvil va pidiendo. Tampoco cuenta para el límite de ritmo.
        const h = this.hits.get(ip); if (h && h.length) h.pop();
        const sh = this.scrHandler;
        if (!sh || !['scr-info', 'scr-start', 'scr-pull', 'scr-stop', 'scr-stat'].includes(msg.type)) return this._reply(res, 400);
        Promise.resolve().then(() => sh(msg, clean(msg.name, 40))).then(out => {
          if (!out || typeof out !== 'object') return this._reply(res, 400);
          if (changed || !wasOnline) this.emit('status', this.status());
          this._reply(res, 200, seal(this.key, { ok: true, name: os.hostname().slice(0, 30), t: now, ...out }, AAD_RES));
        }).catch(() => this._reply(res, 400));
        return;
      } else if (msg.type === 'fget' || msg.type === 'fdone') {
        // Descarga de un archivo que el PC ha ofrecido: trozos cifrados, reanudable por posición. No cuenta para el límite de ritmo.
        const h = this.hits.get(ip); if (h && h.length) h.pop();
        const fh = this.fileHandler;
        if (!fh) return this._reply(res, 400);
        Promise.resolve().then(() => fh(msg)).then(out => {
          if (!out || typeof out !== 'object') return this._reply(res, 400);
          if (changed || !wasOnline) this.emit('status', this.status());
          this._reply(res, 200, seal(this.key, { ok: true, name: os.hostname().slice(0, 30), t: now, ...out }, AAD_RES));
        }).catch(() => this._reply(res, 400));
        return;
      } else if (msg.type !== 'ping') return this._reply(res, 400);
      this.emit('status', this.status());
      this._reply(res, 200, seal(this.key, { ok: true, name: os.hostname().slice(0, 30), t: now }, AAD_RES));
    });
  }
}

module.exports = { LinkServer, newKey, parseKey, seal, open, pairPayload, lanHosts, isPrivateIp, DEFAULT_PORT, AAD_REQ, AAD_RES };
