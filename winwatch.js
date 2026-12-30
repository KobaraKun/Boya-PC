// Lista de ventanas abiertas (para el dock). Usa ps/windows.ps1 en un proceso aparte, así que un fallo
// aquí nunca afecta al puente principal (música, volumen…).
const { spawn } = require('child_process');
const readline = require('readline');
const path = require('path');
const EventEmitter = require('events');

const MAX_FAILS = 3, QUICK_MS = 8000, START_MS = 1500;

class WinWatcher extends EventEmitter {
  constructor() { super(); this.modes = { list: false, fs: false, under: '' }; this.proc = null; this.want = false; this.fails = 0; this.startedAt = 0; this.timer = 0; this.failed = false; }

  start() {
    this.want = true;
    if (this.proc || this.failed || process.platform !== 'win32') return;
    clearTimeout(this.timer);
    this.startedAt = Date.now();
    const script = path.join(__dirname, 'ps', 'windows.ps1').replace('app.asar', 'app.asar.unpacked');
    let proc;
    try { proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script], { windowsHide: true }); }
    catch (e) { console.error('Ventanas: no se pudo lanzar PowerShell:', e.message); this.after(); return; }
    this.proc = proc;
    readline.createInterface({ input: proc.stdout }).on('line', line => {
      if (this.proc !== proc) return;
      let msg; try { msg = JSON.parse(line); } catch { return; }
      if (msg.type === 'ready') { this.sentUnder = null; this.send('self ' + process.pid); this.sendModes(); }
      else if (msg.type === 'wins' && Array.isArray(msg.list)) this.emit('wins', msg.list);
      else if (msg.type === 'under') this.emit('under', msg.on === true);
      else if (msg.type === 'press') this.emit('press');
      else if (msg.type === 'start') this.emit('start', Number.isInteger(msg.x) && Number.isInteger(msg.y) ? { x: msg.x, y: msg.y } : null);
      else if (msg.type === 'fs') this.emit('fs', { on: !!msg.on, x: Number(msg.x), y: Number(msg.y) });
    });
    proc.stderr.on('data', d => String(d).split(/\r?\n/).filter(Boolean).forEach(l => console.error('[ps-win]', l.trim())));
    let done = false;
    const fin = () => { if (done) return; done = true; if (this.proc === proc) { this.proc = null; this.after(); } };
    proc.on('error', fin); proc.on('exit', fin);
  }

  // list = lista de ventanas abiertas (dock) · fs = aviso de «hay una app a pantalla completa» (ocultar Boya)
  // under = zona de la isla en píxeles («x y ancho alto»): avisa de si hay una ventana debajo; '' = no mirar
  setModes(m) {
    this.modes = { list: !!(m && m.list), fs: !!(m && m.fs), under: /^-?\d+ -?\d+ \d+ \d+$/.test((m && m.under) || '') ? m.under : '' };
    if (!this.modes.list && !this.modes.fs && !this.modes.under) { this.stop(); return; }
    this.want = true;
    if (!this.proc) this.start(); else this.sendModes();
    if (!this.modes.list) this.emit('wins', []);
    if (!this.modes.fs) this.emit('fs', { on: false });
    if (!this.modes.under) this.emit('under', false);
  }
  sendModes() { this.send('list ' + (this.modes.list ? 'on' : 'off')); this.send('fs ' + (this.modes.fs ? 'on' : 'off')); if (this.modes.under !== this.sentUnder || !this.modes.under) { this.sentUnder = this.modes.under; this.send('under ' + (this.modes.under || 'off')); } }

  after() {
    this.emit('wins', []); this.emit('fs', { on: false }); this.emit('under', false);
    if (!this.want) return;
    this.fails = Date.now() - this.startedAt < QUICK_MS ? this.fails + 1 : 0;
    if (this.fails >= MAX_FAILS) { this.failed = true; console.error('Ventanas: el lector de ventanas falla; el dock no mostrará apps abiertas.'); return; }
    this.timer = setTimeout(() => this.start(), 3000);
  }

  send(line) { if (this.proc && this.proc.stdin.writable) this.proc.stdin.write(String(line).replace(/[\r\n]/g, ' ') + '\n'); }

  /** Dónde está el botón Inicio en la barra de tareas de esa pantalla (píxeles), o null si no se sabe pronto. */
  startButton(r) {
    if (!this.proc || !this.proc.stdin.writable) return Promise.resolve(null);
    return new Promise(res => {
      const end = p => { clearTimeout(t); this.off('start', end); res(p && p.x >= r.x && p.x < r.x + r.width && p.y >= r.y && p.y < r.y + r.height ? p : null); };
      const t = setTimeout(() => end(null), START_MS); this.on('start', end);
      this.send('start ' + [r.x, r.y, r.width, r.height].map(Math.round).join(' '));
    });
  }

  stop() {
    this.want = false; clearTimeout(this.timer);
    const p = this.proc; this.proc = null; this.failed = false; this.fails = 0;
    if (p) { try { p.kill(); } catch {} }
    this.emit('wins', []); this.emit('fs', { on: false }); this.emit('under', false);
  }
}

module.exports = { WinWatcher };
