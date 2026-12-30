// Segunda pantalla: el móvil como otro monitor del PC. Windows solo acepta un monitor nuevo si se lo da un controlador, así que se usa
// Virtual Display Driver (no es de Boya, firmado por SignPath). ps/pant-admin.ps1 lo instala y lo quita con permiso de administrador;
// ps/pant.ps1 lo enciende y lo apaga sin él, y solo está abierto mientras hace falta.
const { spawn, execFile } = require('child_process');
const readline = require('readline');
const path = require('path');

const unpacked = f => path.join(__dirname, 'ps', f).replace('app.asar', 'app.asar.unpacked');
const SYS = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32');
const PS = path.join(SYS, 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const START_MS = 15000, CMD_MS = 12000, LINGER_MS = 60000, RETRY_MS = 2000, ADMIN_MS = 10 * 60000;
/** Tamaños por forma (de letra pequeña a grande). Los mismos que $Sizes en ps/pant-admin.ps1: tienen que estar puestos al instalar. */
const SIZES = [[[2400, 1080], [2000, 900], [1600, 720]], [[2340, 1080], [1950, 900], [1560, 720]], [[1920, 1080], [1600, 900], [1280, 720]], [[1920, 1200], [1600, 1000], [1280, 800]]];
const WHY = {
  1: 'No se ha podido instalar. El PC está como antes.', 2: 'No has confirmado que veías la pantalla, así que se ha quitado.', 10: 'No se ha podido preparar la carpeta del controlador.',
  11: 'No se ha podido descargar. Mira si hay internet.', 12: 'La descarga no es la original. No se ha instalado nada.', 13: 'Windows no da por buena la firma. No se ha instalado nada.',
  14: 'Windows no lo ha instalado.', 15: 'No se ha quitado del todo. Reinicia el PC y vuelve a probar.', 16: 'Solo funciona en Windows de 64 bits (Intel o AMD).', 99: 'No se ha cambiado nada (permiso denegado).'
};

/** Tamaños que se piden a Windows, del preferido a los de reserva. `ratio` es la forma del móvil (largo entre corto). */
function sizesFor(ratio, size, fps) {
  const r = Number.isFinite(ratio) && ratio >= 1 && ratio <= 3 ? ratio : 19.5 / 9;
  const set = SIZES.slice().sort((a, b) => Math.abs(Math.log(a[0][0] / a[0][1] / r)) - Math.abs(Math.log(b[0][0] / b[0][1] / r)))[0];
  const i = { small: 0, normal: 1, big: 2 }[size], [w, h] = set[i === undefined ? 1 : i], hz = fps > 60 ? [120, 60] : [60, 120];
  return [...hz.map(z => [w, h, z]), [1920, 1080, 60]].map(x => x.join('x')).join(',');
}

class SecondScreen {
  /** d: { enabled(), changed(), run(archivo, args) y query() (pruebas), win (pruebas) } */
  constructor(d) {
    this.d = d; this.installed = false; this.busy = ''; this.msg = ''; this.err = ''; this.on = false; this.want = false;
    this.proc = null; this.ready = null; this.waiting = []; this.linger = null; this.retry = null; this.chain = Promise.resolve(); this.tries = 0;
    this.win32 = d.win || process.platform === 'win32';
  }

  state() { return { installed: this.installed, busy: this.busy, msg: this.msg, on: this.on, can: this.win32 }; }
  /** Para el móvil: 'ok', 'off' (apagada en Ajustes) o 'none' (sin instalar). */
  avail() { return !this.win32 || !this.installed || this.busy ? 'none' : this.d.enabled() ? 'ok' : 'off'; }

  /** ¿Está puesto el controlador? Se mira en el registro: es inmediato y no hace falta abrir PowerShell. */
  async refresh() {
    if (!this.win32) return false;
    const was = this.installed;
    this.installed = this.d.query ? await this.d.query() : await new Promise(res => execFile(path.join(SYS, 'reg.exe'), ['query', 'HKLM\\SYSTEM\\CurrentControlSet\\Enum\\ROOT\\DISPLAY', '/s', '/f', 'MttVDD', '/d'], { windowsHide: true, timeout: 8000 }, e => res(!e)));
    if (was !== this.installed) this.d.changed();
    return this.installed;
  }

  install() { return this._admin('poner'); }
  async remove() { await this.off(); this._close(); return this._admin('quitar'); }

  async _admin(mode) {
    if (this.busy || !this.win32) return false;
    this.busy = mode; this.msg = ''; this.d.changed();
    const code = await (this.d.admin ? this.d.admin(mode) : new Promise(res => {
      const q = s => s.replace(/'/g, "''");
      const c = `try { $p = Start-Process -FilePath '${q(PS)}' -Verb RunAs -WindowStyle Hidden -PassThru -Wait -ArgumentList '-NoProfile -ExecutionPolicy Bypass -File "${q(unpacked('pant-admin.ps1'))}" -Modo ${mode}'; exit $p.ExitCode } catch { exit 99 }`;
      execFile(PS, ['-NoProfile', '-NonInteractive', '-Command', c], { windowsHide: true, timeout: ADMIN_MS }, e => res(e ? (Number.isInteger(e.code) ? e.code : 1) : 0));
    }));
    await this.refresh();
    // al instalarlo Windows lo enciende solo: se apaga hasta que haga falta
    if (mode === 'poner' && this.installed) { this.want = false; this.on = true; await this.off(); }
    this.busy = '';
    const ok = mode === 'poner' ? this.installed && (code === 0 || code === 3) : !this.installed && code === 0;
    this.msg = ok ? (mode === 'poner' ? 'Lista. Ábrela desde el móvil: Ver el PC → Ampliar.' : 'Quitada. El PC está como antes.') : WHY[code] || WHY[mode === 'poner' ? 1 : 15];
    this.d.changed(); return ok;
  }

  /** Deja abierto el ayudante para que encender sea inmediato (se llama al preguntar en el PC). */
  prepare() {
    clearTimeout(this.linger);
    if (this.ready) return this.ready;
    this.ready = new Promise(res => {
      let p, up = false; const bad = () => { if (this.proc === p) { this.proc = null; this.ready = null; const w = this.waiting; this.waiting = []; for (const f of w) f(null); } res(false); };
      try { p = this.d.spawn ? this.d.spawn() : spawn(PS, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', unpacked('pant.ps1')], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] }); }
      catch { this.ready = null; return res(false); }
      this.proc = p; const t = setTimeout(() => { try { p.kill(); } catch {} bad(); }, START_MS);
      readline.createInterface({ input: p.stdout }).on('line', l => {
        if (this.proc !== p) return; let m; try { m = JSON.parse(l); } catch { return; }
        if (!m || typeof m !== 'object') return;
        if (m.t === 'ready') { clearTimeout(t); up = true; return res(true); }
        if (!up) { console.error('[segunda pantalla]', String(m.m).slice(0, 300)); return; }
        const f = this.waiting.shift(); if (f) f(m);
      });
      p.stdin.on('error', () => {}); p.on('error', () => { clearTimeout(t); bad(); }); p.on('close', () => { clearTimeout(t); bad(); });
    });
    return this.ready;
  }

  async _cmd(line) {
    if (!(await this.prepare()) || !this.proc) return null;
    return new Promise(res => {
      const p = this.proc, t = setTimeout(() => { try { p.kill(); } catch {} f(null); }, CMD_MS), f = m => { clearTimeout(t); res(m); };
      this.waiting.push(f); p.stdin.write(line + '\n');
    });
  }
  // de una en una: apagar y volver a encender deprisa no se cruzan
  _queue(f) { const r = this.chain.then(f, f); this.chain = r.catch(() => {}); return r; }

  /** Enciende la pantalla y devuelve dónde ha quedado, en píxeles, o { err }. */
  turnOn({ ratio, size, fps, left }) {
    this.want = true; clearTimeout(this.retry); clearTimeout(this.linger);
    return this._queue(async () => {
      if (!this.want) return { err: 'cancelada' };
      const m = await this._cmd(`on ${left ? 'izq' : 'der'} ${sizesFor(ratio, size, fps)}`);
      if (m && m.ok === true && [m.x, m.y, m.w, m.h].every(Number.isInteger) && m.w >= 320 && m.h >= 240) { this.on = true; this.err = ''; return { x: m.x, y: m.y, width: m.w, height: m.h, hz: m.hz }; }
      this.on = true; this.off();   // por si se quedó a medias
      this.err = String((m && m.m) || 'el ayudante no responde').replace(/[\r\n]+/g, ' ').slice(0, 160); return { err: this.err };
    });
  }

  /** La apaga. Con el PC bloqueado Windows no deja: se insiste hasta que se pueda. */
  off() {
    this.want = false; clearTimeout(this.retry);
    return this._queue(async () => {
      if (this.want || !this.on) return;
      const m = await this._cmd('off');
      if (m && m.ok === true) { this.on = false; this.tries = 0; clearTimeout(this.linger); this.linger = setTimeout(() => this._close(), LINGER_MS); if (this.linger.unref) this.linger.unref(); }
      else if (!this.want) this.retry = setTimeout(() => this.off(), ++this.tries > 30 ? 30000 : RETRY_MS);
    });
  }

  /** Windows la ha encendido por su cuenta (al arrancar o al enchufar otro monitor) y nadie la usa. */
  stray() { if (this.installed && !this.want && !this.on && !this.busy) { this.on = true; this.off(); } }

  /** Al cerrarle la entrada, el ayudante la apaga si seguía encendida y termina. */
  _close() { clearTimeout(this.linger); clearTimeout(this.retry); const p = this.proc; this.proc = null; this.ready = null; const w = this.waiting; this.waiting = []; for (const f of w) f(null); if (p) { try { p.stdin.end(); } catch {} } }
  quit() { this.want = false; this._close(); }
}

module.exports = { SecondScreen, sizesFor, SIZES };
