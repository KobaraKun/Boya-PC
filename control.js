// Controlar el PC desde el móvil. Apagado de serie, se acepta en el PC cada vez y solo vale mientras se ve la pantalla.
// Aquí se decide quién y cuándo; el ratón y el teclado los mueve bin/boya-control.exe, que tiene además sus propias reglas (control/).
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const EXE = path.join(__dirname, 'bin', 'boya-control.exe').replace('app.asar', 'app.asar.unpacked');
const PING = 3, END = 4, MOVE = 30, DOWN = 31, UP = 32, WHEEL = 33, KEY = 34, TEXT = 35, RELEASE = 36;
const WIN = 91;
const ON = 20, OFF = 21, PAUSED = 22, FREE = 23, IS_BOYA = 24, DENIED = 25;
const GRANT_MS = 20000, PER_S = 400, BURST = 2000, MAX_TEXT = 400;

class Control {
  /** d: { enabled(), pid, rect(), active(on), paused(on), toast(t), exe, pre, idleMin() minutos sin uso, idleMs (pruebas), startAt(rect) sitio del botón Inicio en la pantalla compartida, o null } */
  constructor(d) {
    this.d = d; this.exe = d.exe || EXE; this.pre = d.pre || [];
    this.sid = ''; this.conn = null; this.proc = null; this.on = false; this.isPaused = false; this.idle = null; this.grantT = null; this.credit = BURST; this.at = 0; this.win = false;
  }

  available() { return (process.platform === 'win32' || this.pre.length > 0) && fs.existsSync(this.exe); }

  /** El usuario ha pulsado «Ver y controlar» en el PC para esta sesión. El permiso caduca si el móvil no conecta enseguida. */
  grant(sid) { this.stop(null); this.sid = sid; clearTimeout(this.grantT); this.grantT = setTimeout(() => { if (!this.conn) this.stop(null); }, GRANT_MS); }

  /** El móvil abre su conexión de control. Solo la primera, solo con la sesión aceptada: el permiso se gasta aquí. */
  accept(msg, conn) {
    if (!this.d.enabled() || !this.sid || msg.sid !== this.sid || this.conn || this.proc || !this.available()) return false;
    const r = this.d.rect(); if (!r) return false;
    clearTimeout(this.grantT); this.conn = conn; this.on = false; this.isPaused = false; this.win = false; this.credit = BURST; this.at = Date.now();
    let p;
    try { p = spawn(this.exe, [...this.pre, String(this.d.pid), ...[r.x, r.y, r.width, r.height].map(v => String(Math.round(v)))], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] }); } catch { this.conn = null; this.sid = ''; return false; }
    this.proc = p; let buf = '';
    p.stdout.on('data', d => { if (this.proc !== p) return; buf = (buf + d).slice(-4000); const l = buf.split(/\r?\n/); buf = l.pop(); for (const x of l) this._said(x); });
    p.stdin.on('error', () => {});
    const gone = () => { if (this.proc === p) { this.proc = null; this.stop('El control se ha cerrado'); } };
    p.on('error', gone); p.on('close', gone);
    conn.onRecord = (type, _pts, data) => { if (this.conn === conn) this._record(type, data); };
    // sin conexión no hay control: volver a tenerlo exige aceptarlo otra vez en el PC
    conn.onClose = () => { if (this.conn === conn) { this.conn = null; this.stop('El móvil se ha desconectado'); } };
    return true;
  }

  _said(x) {
    if (x === 'ready') { this.on = true; this._alive(); if (this.conn) this.conn.send(ON); this.d.active(true); }
    else if (x === 'local') { this.isPaused = true; this.d.paused(true); if (this.conn) this.conn.send(PAUSED); }
    else if (x === 'free') { this.isPaused = false; this.d.paused(false); if (this.conn) this.conn.send(FREE); }
    else if (x === 'boya') { if (this.conn) this.conn.send(IS_BOYA); }
    else if (x === 'denied') { if (this.conn) this.conn.send(DENIED); }
    else if (x === 'kill') this.stop('Lo has cortado con Ctrl + Alt + F12');
    else if (x === 'admin') { this.stop(null); this.d.toast({ title: 'No se puede controlar desde el móvil', text: 'Boya está abierta como administrador. Ciérrala y ábrela normal.', icon: '🖱', ms: 7000 }); }
    else if (x === 'desktop') this.stop('El PC se ha bloqueado o ha salido un aviso de administrador');
  }

  _alive() { clearTimeout(this.idle); const m = this.d.idleMin ? this.d.idleMin() : 5; this.idle = setTimeout(() => this.stop(`${m} minutos sin usarlo`), this.d.idleMs || m * 60000); }

  _record(type, d) {
    if (type === PING) return;
    if (type === END) return this.stop('Lo has cortado desde el móvil');
    // de media 400 por segundo, con margen: tras un tirón del Wi-Fi llegan muchas de golpe. El texto largo cuenta más.
    const now = Date.now(); this.credit = Math.min(BURST, this.credit + (now - this.at) * PER_S / 1000) - 1 - (type === TEXT ? d.length / 10 : 0); this.at = now;
    if (this.credit < 0) return this.stop('Demasiadas órdenes seguidas');
    if (!this.on) return;
    const u = i => d.readUInt16BE(i); let line = '';
    if (type === MOVE && d.length === 4) line = `m ${u(0)} ${u(2)}`;
    else if ((type === DOWN || type === UP) && d.length === 5 && d[0] <= 2) line = `${type === DOWN ? 'd' : 'u'} ${d[0]} ${u(1)} ${u(3)}`;
    else if (type === WHEEL && d.length === 8) line = `w ${d.readInt16BE(0)} ${d.readInt16BE(2)} ${u(4)} ${u(6)}`;
    else if (type === KEY && d.length === 3 && u(0) <= 255 && d[2] <= 1) line = `k ${u(0)} ${d[2]}`;
    else if (type === TEXT && d.length > 0 && d.length <= MAX_TEXT * 4) line = [...d.toString('utf8')].slice(0, MAX_TEXT).filter(c => c !== '\ufffd').map(c => c === '\n' || c === '\r' ? 'k 13 1\nk 13 0' : c === '\t' ? 'k 9 1\nk 9 0' : 't ' + c.codePointAt(0).toString(16)).join('\n');
    else if (type === RELEASE && d.length === 0) line = 'r';
    else return this.stop('Orden no válida');
    if (!line) return;
    this._alive();
    // la tecla Windows sola abre Inicio en la pantalla principal. Si el móvil ve otra, se pulsa el botón Inicio de esa
    if (this.win) { this.win = false; if (line === `k ${WIN} 0`) return void this._start(); line = `k ${WIN} 1\n${line}`; }
    else if (line === `k ${WIN} 1` && this.d.startAt) { const r = this.d.rect(); if (r && (r.x || r.y)) { this.win = true; return; } }
    this._write(line);
  }

  _write(line) { if (this.proc && this.proc.stdin.writable) this.proc.stdin.write(line + '\n'); }

  async _start() {
    const p = this.proc, r = this.d.rect(); let at = null;
    try { at = r && await this.d.startAt(r); } catch {}
    if (!this.on || this.proc !== p) return;
    if (!at) return this._write(`k ${WIN} 1\nk ${WIN} 0`);
    const n = (v, a, s) => Math.max(0, Math.min(65535, Math.round((v - a) * 65535 / (s - 1)))), xy = `${n(at.x, r.x, r.width)} ${n(at.y, r.y, r.height)}`;
    this._write(`d 0 ${xy}\nu 0 ${xy}`);
  }

  stop(why) {
    const was = this.on, wasPaused = this.isPaused; clearTimeout(this.idle); clearTimeout(this.grantT);
    this.sid = ''; this.on = false; this.isPaused = false;
    const p = this.proc; this.proc = null;
    // al cerrarle la entrada suelta todo lo pulsado y termina; si no lo hace, se le cierra
    if (p) { try { p.stdin.end(); } catch {} setTimeout(() => { try { if (p.exitCode === null) p.kill(); } catch {} }, 2500).unref(); }
    const c = this.conn; this.conn = null; if (c) { c.send(OFF); c.close(); }
    if (wasPaused) this.d.paused(false);
    if (was) { this.d.active(false); if (why) this.d.toast({ title: 'Control desde el móvil terminado', text: why, icon: '🖱', ms: 5000 }); }
  }
}

module.exports = { Control };
