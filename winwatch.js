// Lista de ventanas abiertas (para el dock). Usa ps/windows.ps1 en un proceso aparte, así que un fallo
// aquí nunca afecta al puente principal (música, volumen…).
const { spawn } = require('child_process');
const readline = require('readline');
const path = require('path');
const EventEmitter = require('events');

const MAX_FAILS = 3, QUICK_MS = 8000;

class WinWatcher extends EventEmitter {
  constructor() { super(); this.proc = null; this.want = false; this.fails = 0; this.startedAt = 0; this.timer = 0; this.failed = false; }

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
      if (msg.type === 'ready') { this.send('self ' + process.pid); this.send('list on'); }
      else if (msg.type === 'wins' && Array.isArray(msg.list)) this.emit('wins', msg.list);
    });
    proc.stderr.on('data', d => String(d).split(/\r?\n/).filter(Boolean).forEach(l => console.error('[ps-win]', l.trim())));
    let done = false;
    const fin = () => { if (done) return; done = true; if (this.proc === proc) { this.proc = null; this.after(); } };
    proc.on('error', fin); proc.on('exit', fin);
  }

  after() {
    this.emit('wins', []);
    if (!this.want) return;
    this.fails = Date.now() - this.startedAt < QUICK_MS ? this.fails + 1 : 0;
    if (this.fails >= MAX_FAILS) { this.failed = true; console.error('Ventanas: el lector de ventanas falla; el dock no mostrará apps abiertas.'); return; }
    this.timer = setTimeout(() => this.start(), 3000);
  }

  send(line) { if (this.proc && this.proc.stdin.writable) this.proc.stdin.write(String(line).replace(/[\r\n]/g, ' ') + '\n'); }

  stop() {
    this.want = false; clearTimeout(this.timer);
    const p = this.proc; this.proc = null; this.failed = false; this.fails = 0;
    if (p) { try { p.kill(); } catch {} }
    this.emit('wins', []);
  }
}

module.exports = { WinWatcher };
