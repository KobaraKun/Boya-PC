// Qué gráfica está codificando mientras se comparte la pantalla (ps/enc.ps1, en un proceso aparte). Si falla, solo falta ese dato.
const { spawn } = require('child_process');
const readline = require('readline');
const path = require('path');

/** Solo pasa un nombre corto y un porcentaje razonable. */
function sanitizeEnc(m) {
  if (!m || m.type !== 'enc') return null;
  const name = typeof m.name === 'string' ? m.name.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 60) : '';
  const util = typeof m.util === 'number' && Number.isFinite(m.util) && m.util >= 0 && m.util <= 100 ? Math.round(m.util) : null;
  return { name, util };
}

class EncWatcher {
  constructor(onData) { this.onData = onData; this.proc = null; }
  start() {
    if (this.proc || process.platform !== 'win32') return;
    const script = path.join(__dirname, 'ps', 'enc.ps1').replace('app.asar', 'app.asar.unpacked');
    let p;
    try { p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, '-Proc', path.basename(process.execPath, '.exe') + ',boya-captura'], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }); }
    catch { return; }
    this.proc = p;
    readline.createInterface({ input: p.stdout }).on('line', l => {
      if (this.proc !== p) return;
      let m; try { m = JSON.parse(l); } catch { return; }
      const s = sanitizeEnc(m); if (s) this.onData(s);
    });
    const fin = () => { if (this.proc === p) this.proc = null; };
    p.on('error', fin); p.on('exit', fin);
  }
  stop() { const p = this.proc; this.proc = null; if (p) { try { p.kill(); } catch {} } }
}

module.exports = { EncWatcher, sanitizeEnc };
