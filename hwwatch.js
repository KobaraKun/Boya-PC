// GPU y temperaturas del equipo. Usa ps/hw.ps1 en un proceso aparte, solo mientras haga falta (panel «Equipo» abierto
// o avisos de temperatura activados): un fallo aquí nunca afecta al resto de Boya.
const { spawn } = require('child_process');
const readline = require('readline');
const path = require('path');
const EventEmitter = require('events');

const MAX_FAILS = 3, QUICK_MS = 8000;
const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : null);

// Deja solo números razonables y texto corto: lo que sale del script no se fía.
function sanitize(msg) {
  if (!msg || msg.type !== 'hw') return null;
  const g = msg.gpu && typeof msg.gpu === 'object' ? msg.gpu : null;
  return {
    partial: msg.partial === true,   // primera lectura: aún faltan los contadores de Windows
    gpu: g ? {
      name: String(g.name || '').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 60), temp: num(g.temp, 1, 150), util: num(g.util, 0, 100),
      memUsed: num(g.memUsed, 0, 1e6), memTotal: num(g.memTotal, 0, 1e6), power: num(g.power, 0, 2000), fan: num(g.fan, 0, 100), mhz: num(g.mhz, 0, 10000)
    } : null,
    gpus: (Array.isArray(msg.gpus) ? msg.gpus : []).slice(0, 3).filter(x => x && typeof x === 'object').map(x => ({
      name: String(x.name || '').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 60), kind: x.kind === 'dedicated' ? 'dedicated' : 'integrated',
      util: num(x.util, 0, 100), temp: num(x.temp, 1, 150), memUsed: num(x.memUsed, 0, 1e6), memTotal: num(x.memTotal, 0, 1e6)
    })).filter(x => x.name),
    net: msg.net && typeof msg.net === 'object' ? { rx: num(msg.net.rx, 0, 1e11), tx: num(msg.net.tx, 0, 1e11) } : null,
    gpuUtil: num(msg.gpuUtil, 0, 100), temp: num(msg.temp, 1, 150), mhz: num(msg.mhz, 0, 10000)
  };
}

class HwWatcher extends EventEmitter {
  constructor() { super(); this.proc = null; this.want = false; this.interval = 2; this.fails = 0; this.startedAt = 0; this.timer = 0; this.failed = false; }

  // intervalo en segundos (2 con el panel abierto, 6 en segundo plano para los avisos)
  start(interval) {
    const iv = Math.max(1, Math.min(60, Number(interval) || 2));
    if (this.proc && iv !== this.interval) { this.stop(); }
    this.interval = iv; this.want = true;
    if (this.proc || this.failed || process.platform !== 'win32') return;
    clearTimeout(this.timer);
    this.startedAt = Date.now();
    const script = path.join(__dirname, 'ps', 'hw.ps1').replace('app.asar', 'app.asar.unpacked');
    let proc;
    try { proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, '-Interval', String(iv)], { windowsHide: true }); }
    catch (e) { console.error('Equipo: no se pudo lanzar PowerShell:', e.message); this.after(); return; }
    this.proc = proc;
    readline.createInterface({ input: proc.stdout }).on('line', line => {
      if (this.proc !== proc) return;
      let msg; try { msg = JSON.parse(line); } catch { return; }
      const m = sanitize(msg); if (m) this.emit('hw', m);
    });
    proc.stderr.on('data', d => String(d).split(/\r?\n/).filter(Boolean).forEach(l => console.error('[ps-hw]', l.trim())));
    let done = false;
    const fin = () => { if (done) return; done = true; if (this.proc === proc) { this.proc = null; this.after(); } };
    proc.on('error', fin); proc.on('exit', fin);
  }

  after() {
    this.emit('hw', null);
    if (!this.want) return;
    this.fails = Date.now() - this.startedAt < QUICK_MS ? this.fails + 1 : 0;
    if (this.fails >= MAX_FAILS) { this.failed = true; console.error('Equipo: el lector de GPU y temperaturas falla; se desactiva.'); return; }
    this.timer = setTimeout(() => this.start(this.interval), 3000);
  }

  stop() {
    this.want = false; clearTimeout(this.timer);
    const p = this.proc; this.proc = null; this.failed = false; this.fails = 0;
    if (p) { try { p.kill(); } catch {} }
    this.emit('hw', null);
  }
}

module.exports = { HwWatcher, sanitize };
