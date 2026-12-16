const { spawn } = require('child_process');
const readline = require('readline');
const path = require('path');
const os = require('os');
const EventEmitter = require('events');

const MAX_FAILS = 3;          // arranques fallidos seguidos antes de rendirse
const QUICK_MS = 8000;        // si dura menos que esto, cuenta como fallo
const START_TIMEOUT = 30000;  // sin ninguna respuesta en este tiempo = atascado

// Estados que emite 'status': starting | ok | restarting | failed
class MediaBridge extends EventEmitter {
  constructor() {
    super();
    this.proc = null; this.stopped = false;
    this.state = 'starting'; this.fails = 0; this.startedAt = 0; this.gotData = false;
    this.errLines = []; this.timer = 0; this.watchdog = 0;
  }

  setState(state) {
    this.state = state;
    this.emit('status', { state, fails: this.fails, detail: this.errLines.slice(-3).join(' | ').slice(0, 300) });
  }

  note(line) {
    this.errLines.push(String(line).slice(0, 200));
    if (this.errLines.length > 20) this.errLines.shift();
  }

  start() {
    clearTimeout(this.timer); clearTimeout(this.watchdog);
    if (this.proc) return;
    this.stopped = false; this.gotData = false; this.startedAt = Date.now();
    if (this.state !== 'restarting') this.setState('starting');
    const script = path.join(__dirname, 'ps', 'bridge.ps1').replace('app.asar', 'app.asar.unpacked');
    let proc;
    try {
      proc = spawn('powershell.exe',
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script],
        { windowsHide: true });
    } catch (e) {
      this.note('No se pudo lanzar PowerShell: ' + e.message);
      this.proc = null; this.afterExit();
      return;
    }
    this.proc = proc;
    let finished = false;
    const finish = () => {
      if (finished) return; finished = true;
      if (this.proc !== proc) return; // un proceso viejo ya sustituido
      this.proc = null;
      this.afterExit();
    };
    readline.createInterface({ input: proc.stdout }).on('line', line => {
      if (this.proc !== proc) return;
      let msg;
      try { msg = JSON.parse(line); } catch { return; }
      if (!this.gotData) {
        this.gotData = true; clearTimeout(this.watchdog);
        this.setState('ok');
      }
      if (msg.type) this.emit(msg.type, msg);
    });
    proc.stderr.on('data', d => {
      String(d).split(/\r?\n/).filter(Boolean).forEach(l => { console.error('[ps]', l.trim()); this.note(l.trim()); });
    });
    proc.on('error', e => { console.error('No se pudo lanzar PowerShell:', e.message); this.note('Error: ' + e.message); finish(); });
    proc.on('exit', finish);
    this.watchdog = setTimeout(() => {
      if (this.proc === proc && !this.gotData) {
        this.note('Sin respuesta del puente en ' + START_TIMEOUT / 1000 + ' s; se reinicia.');
        try { proc.kill(); } catch {}
      }
    }, START_TIMEOUT);
  }

  afterExit() {
    clearTimeout(this.watchdog);
    if (this.stopped) return;
    const quick = Date.now() - this.startedAt < QUICK_MS || !this.gotData;
    this.fails = quick ? this.fails + 1 : 0;
    if (this.fails >= MAX_FAILS) { this.setState('failed'); return; } // espera a que lo reinicien a mano
    this.setState('restarting');
    this.timer = setTimeout(() => this.start(), 3000);
  }

  // Reinicio manual: vuelve a contar desde cero
  restart() {
    clearTimeout(this.timer); clearTimeout(this.watchdog);
    this.fails = 0; this.errLines = [];
    const old = this.proc;
    this.proc = null;
    if (old) { try { old.kill(); } catch {} }
    this.state = 'restarting';
    this.start();
  }

  send(line) {
    if (this.proc && this.proc.stdin.writable) this.proc.stdin.write(line + '\n');
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.timer); clearTimeout(this.watchdog);
    if (this.proc) { try { this.proc.kill(); } catch {} }
  }

  diagnostics() {
    return [
      'Boya - diagnóstico del puente',
      `Estado: ${this.state} (arranques fallidos seguidos: ${this.fails})`,
      `Registro completo: ${path.join(os.tmpdir(), 'boya-bridge.log')}`,
      'Últimos mensajes:',
      ...(this.errLines.length ? this.errLines.slice(-8) : ['(ninguno)'])
    ].join('\n');
  }
}

module.exports = { MediaBridge };
