// Capturador rápido: bin/boya-captura.exe (FFmpeg reducido, ver captura/) captura con Desktop Duplication y codifica H.264 en la gráfica
// que se le pide. Aquí se lanza, se leen los fotogramas de su salida (FLV) y, si algo no va, se prueba la siguiente opción.
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { performance } = require('perf_hooks');

const EXE = path.join(__dirname, 'bin', 'boya-captura.exe').replace('app.asar', 'app.asar.unpacked');
const FIRST_MS = 5000, RETRY_MS = 700, GIVEUP_MS = 60000, MAX_TAG = 4 * 1024 * 1024;
const START = Buffer.from([0, 0, 0, 1]);

/** Lee FLV a trozos y entrega cada fotograma H.264 en Annex B; los clave llevan delante SPS y PPS para poder empezar en ellos. */
class FlvReader {
  constructor(onFrame) { this.onFrame = onFrame; this.buf = Buffer.alloc(0); this.head = true; this.params = null; this.lenSize = 4; }
  push(d) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d;
    if (this.head) {
      if (this.buf.length < 13) return;
      if (this.buf.toString('latin1', 0, 3) !== 'FLV') throw new Error('salida no válida');
      this.buf = this.buf.subarray(13); this.head = false;
    }
    for (;;) {
      if (this.buf.length < 11) return;
      const type = this.buf[0] & 31, size = this.buf.readUIntBE(1, 3);
      if (size > MAX_TAG) throw new Error('fotograma demasiado grande');
      if (this.buf.length < 11 + size + 4) return;
      const ts = this.buf.readUIntBE(4, 3) + this.buf[7] * 0x1000000, body = this.buf.subarray(11, 11 + size); this.buf = this.buf.subarray(11 + size + 4);
      if (type === 9) this._video(body, ts);
    }
  }
  _video(b, ts) {
    if (b.length < 5 || (b[0] & 15) !== 7) return;
    const data = b.subarray(5);
    if (b[1] === 0) this._config(data);
    else if (b[1] === 1 && this.params) {
      const out = [], key = b[0] >> 4 === 1; let i = 0;
      if (key) out.push(this.params);
      while (i + this.lenSize <= data.length) {
        const n = data.readUIntBE(i, this.lenSize); i += this.lenSize;
        if (!n || i + n > data.length) break;
        const nal = data[i] & 31;
        if (nal !== 9 && !(key && (nal === 7 || nal === 8))) out.push(START, data.subarray(i, i + n));
        i += n;
      }
      if (out.length > (key ? 1 : 0)) this.onFrame(key, Buffer.concat(out), ts);
    }
  }
  _config(c) {
    if (c.length < 7) return;
    this.lenSize = (c[4] & 3) + 1; const out = []; let i = 5;
    for (const mask of [31, 255]) {
      if (i >= c.length) return;
      for (let n = c[i++] & mask; n > 0; n--) { if (i + 2 > c.length) return; const l = c.readUInt16BE(i); i += 2; if (i + l > c.length) return; out.push(START, c.subarray(i, i + l)); i += l; }
    }
    this.params = Buffer.concat(out);
  }
}

/** Opciones por orden: codificador (NVIDIA o AMD) y cómo llega la imagen (fast: sin parar a esperar a la gráfica que captura; gpu: esperando; cpu: color en el procesador). */
function plans(nvidiaFirst) {
  const e = nvidiaFirst ? ['nvenc', 'amf'] : ['amf', 'nvenc'];
  return e.flatMap(enc => [{ enc, conv: 'fast' }, { enc, conv: 'gpu' }, { enc, conv: 'cpu' }]);
}

function args(o, p) {
  const n = v => String(Math.round(v));
  const grab = `ddagrab=mon_x=${n(o.x)}:mon_y=${n(o.y)}:framerate=${n(o.fps)}:dup_frames=0:idle_ms=600`;
  const conv = p.conv === 'fast' ? `scale_d3d11=${n(o.w)}:${n(o.h)}:format=nv12:download=1` : p.conv === 'gpu' ? `scale_d3d11=${n(o.w)}:${n(o.h)}:format=nv12,hwdownload,format=nv12` : `hwdownload,format=bgra,scale=${n(o.w)}:${n(o.h)}:flags=fast_bilinear`;
  const enc = p.enc === 'nvenc'
    ? ['-c:v', 'h264_nvenc', '-preset', 'p3', '-tune', 'ull', '-rc', 'cbr', '-zerolatency', '1', '-delay', '0', '-forced-idr', '1']
    : ['-c:v', 'h264_amf', '-usage', 'ultralowlatency', '-quality', 'speed', '-rc', 'cbr', '-forced_idr', '1'];
  return ['-hide_banner', '-nostdin', '-nostats', '-loglevel', 'info', '-filter_complex', `${grab},${conv}[v]`, '-map', '[v]', ...enc,
    '-profile:v', 'high', '-b:v', n(o.bitrate), '-bufsize', n(o.bitrate / 10), '-g', '9999', '-bf', '0', '-force_key_frames', 'expr:gte(t,n_forced*2)',
    '-fps_mode', 'passthrough', '-f', 'flv', '-flvflags', 'no_duration_filesize', '-flush_packets', '1', 'pipe:1'];
}

/** Medidas que el programa escribe cada 2 s («boya-t cap out=61 pres=165 acq=0.3 down=2.1»). Solo números. */
function timing(line, into) {
  const m = /boya-t (cap|gpu|enc) ([a-z0-9=. ]+)/.exec(line); if (!m) return false;
  for (const x of m[2].matchAll(/([a-z]+)=(\d+(?:\.\d+)?)/g)) into[m[1] + '_' + x[1]] = Number(x[2]);
  return true;
}

/** De todo lo que escribe el programa, la línea que explica el fallo. */
function reason(log) {
  const l = log.split(/\r?\n/).map(x => x.replace(/^\[[^\]]*\]\s*/, '').trim()).filter(x => x && !/^(monitor|boya-t) /.test(x));
  const hit = l.find(x => /cannot load|not support|unsupported|denied|too many|failed|no capable|driver|error/i.test(x));
  return (hit || l[l.length - 1] || 'se cerró sin decir por qué').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 140);
}

class FastCap {
  constructor(d = {}) { this.exe = d.exe || EXE; this.pre = d.pre || []; this.spawn = d.spawn || spawn; this.firstMs = d.firstMs || FIRST_MS; this.retryMs = d.retryMs || RETRY_MS; this.giveupMs = d.giveupMs || GIVEUP_MS; this.gen = 0; this.proc = null; this.best = null; this.times = null; this.fails = {}; }

  available() { return (process.platform === 'win32' || this.pre.length > 0) && fs.existsSync(this.exe); }

  /** on: { start({enc}), frame(key, buf, ptsUs), fail(motivo), lost(motivo) } — fail: no llegó a arrancar; lost: se paró a medias y no vuelve. */
  start(o, on) {
    this.stop();
    const gen = ++this.gen; let list = plans(o.nvidiaFirst !== false);
    if (this.best && this.best.nv === (o.nvidiaFirst !== false)) list = [this.best.p, ...list.filter(p => p.enc !== this.best.p.enc || p.conv !== this.best.p.conv)];
    let i = 0, live = null, downSince = 0, why = '';
    const run = () => {
      if (gen !== this.gen) return;
      const p = live || list[i]; let log = '', got = false, over = false, proc;
      const end = msg => {
        if (over) return; over = true; clearTimeout(t);
        if (proc) { try { proc.kill(); } catch {} } if (this.proc === proc) this.proc = null;
        if (gen !== this.gen) return;
        if (live) {   // ya funcionaba: cambio de resolución, pantalla de UAC o bloqueo. Se reintenta un rato
          if (!downSince) downSince = Date.now();
          if (Date.now() - downSince > this.giveupMs) { this.gen++; return on.lost(msg); }
          this.timer = setTimeout(run, this.retryMs); return;
        }
        console.error(`[captura] ${p.enc}/${p.conv}: ${msg}`);
        this.fails[`${p.enc}/${p.conv}`] = msg;
        if (!why) why = `${p.enc === 'nvenc' ? 'NVIDIA' : 'AMD'}: ${msg}`;
        if (++i < list.length) return run();
        this.gen++; on.fail(why);
      };
      const t = setTimeout(() => { if (!got) end('no llegó ninguna imagen'); }, this.firstMs);
      try { proc = this.spawn(this.exe, [...this.pre, ...args(o, p)], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { return end(String(e.message)); }
      this.proc = proc;
      try { if (proc.pid) os.setPriority(proc.pid, os.constants.priority.PRIORITY_ABOVE_NORMAL); } catch {}
      let base = null;   // el reloj del programa empieza de cero en cada arranque: se pasa al de aquí
      const rd = new FlvReader((key, buf, ts) => {
        if (gen !== this.gen || over) return;
        if (!got) { if (!key) return; got = true; clearTimeout(t); downSince = 0; if (!live) { live = p; this.best = { p, nv: o.nvidiaFirst !== false }; on.start({ enc: p.enc }); } }
        if (base === null) base = performance.now() - ts;
        on.frame(key, buf, (base + ts) * 1000);
      });
      proc.stdout.on('data', d => { if (!over) { try { rd.push(d); } catch (e) { end(e.message); } } });
      let part = ''; const f = this.fails[`${p.enc}/fast`]; this.times = { conv: p.conv, why: p.conv !== 'fast' && f ? f : '' };
      proc.stderr.on('data', d => { log = (log + d).slice(-6000); const l = (part + d).split(/\r?\n/); part = l.pop().slice(-500); for (const x of l) timing(x, this.times); });
      proc.on('error', e => end(e.code === 'ENOENT' ? 'falta boya-captura.exe' : String(e.message)));
      proc.on('close', () => end(reason(log)));
    };
    run();
  }

  stop() { this.gen++; clearTimeout(this.timer); const p = this.proc; this.proc = null; if (p) { try { p.kill(); } catch {} } }
}

module.exports = { FastCap, FlvReader, plans, args, reason, timing };
