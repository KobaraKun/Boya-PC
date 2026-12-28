// Decodifica el H.264 del móvil con la gráfica y pinta cada imagen a su hora (las del Wi-Fi llegan a golpes).
const cv = document.getElementById('c'), cx = cv.getContext('2d', { alpha: false, desynchronized: true }), msg = document.getElementById('msg');
let dec = null, codec = '', needKey = true, queue = [], painted = 0, asked = 0, cut = false;

/** El mismo cálculo que hace Boya Móvil: hora de captura + retraso mínimo de la red + un margen que se adapta. */
class Pacer {
  constructor() { this.a = Infinity; this.b = Infinity; this.at = 0; this.jit = 0; this.delay = 16; }
  arrive(pts, now) {
    const off = now - pts;
    if (!this.at || now - this.at > 2000) { this.b = this.a; this.a = off; this.at = now; }
    this.a = Math.min(this.a, off);
    const late = off - Math.min(this.a, this.b);
    this.jit = late > this.jit ? this.jit + (late - this.jit) * 0.35 : this.jit * 0.995;
    this.delay += (Math.min(90, Math.max(10, this.jit + 8)) - this.delay) * 0.05;
  }
  due(pts) { return pts + Math.min(this.a, this.b) + this.delay; }
}
let pacer = new Pacer();

/** Perfil y nivel salen del SPS que va delante de cada fotograma clave. */
function codecOf(d) {
  for (let i = 0; i + 7 < d.length && i < 200; i++) if (d[i] === 0 && d[i + 1] === 0 && d[i + 2] === 1 && (d[i + 3] & 31) === 7) return 'avc1.' + [d[i + 4], d[i + 5], d[i + 6]].map(x => x.toString(16).padStart(2, '0')).join('');
  return '';
}
function askKey() { needKey = true; const n = performance.now(); if (n - asked > 300) { asked = n; pv.key(); } }
function drop() { for (const f of queue) f.close(); queue = []; }

function setup(c) {
  if (dec && dec.state !== 'closed') { try { dec.close(); } catch {} }
  codec = c;
  dec = new VideoDecoder({
    output: f => { queue.push(f); while (queue.length > 8) queue.shift().close(); },
    error: e => { console.error('decodificador:', e.message); codec = ''; askKey(); }
  });
  dec.configure({ codec: c, optimizeForLatency: true, hardwareAcceleration: 'no-preference' });
}

pv.onFrame(m => {
  const d = m.d;
  if (needKey && !m.k) return askKey();
  if (m.k) { const c = codecOf(d); if (!c) return askKey(); if (c !== codec || !dec || dec.state !== 'configured') { try { setup(c); } catch (e) { msg.textContent = 'Este PC no puede decodificar el vídeo del móvil.'; codec = ''; return; } } needKey = false; }
  if (dec.decodeQueueSize > 12) return askKey();   // el PC no da abasto: se salta hasta la siguiente imagen completa
  pacer.arrive(m.t / 1000, performance.now());
  try { dec.decode(new EncodedVideoChunk({ type: m.k ? 'key' : 'delta', timestamp: m.t, data: d })); } catch { codec = ''; askKey(); }
});

function paint(f) {
  const w = f.displayWidth, h = f.displayHeight;
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; pv.size(w, h); }
  cx.drawImage(f, 0, 0, w, h); painted++;
  if (msg.textContent && !cut) msg.textContent = '';
}
(function loop() {
  const now = performance.now() + 4; let f = null;
  while (queue.length && pacer.due(queue[0].timestamp / 1000) <= now) { if (f) f.close(); f = queue.shift(); }
  if (f) { paint(f); f.close(); }
  requestAnimationFrame(loop);
})();
let secs = 0;
setInterval(() => { if (++secs % 2 === 0) { pv.fps(Math.round(painted / 2)); painted = 0; } }, 1000);

pv.onState(t => { cut = !!t; if (t) msg.textContent = t; else { needKey = true; pacer = new Pacer(); drop(); } });
pv.onInfo(i => { document.title = i.name; });
pv.onTop(on => { for (const id of ['top', 'top2']) document.getElementById(id).classList.toggle('on', on); });
for (const id of ['top', 'top2']) document.getElementById(id).addEventListener('click', () => pv.top());
for (const id of ['full', 'full2']) document.getElementById(id).addEventListener('click', () => pv.full());
addEventListener('keydown', e => { if (e.key === 'F11' || (e.key === 'Escape' && !ctl && innerHeight === screen.height)) { e.preventDefault(); pv.full(); } });
let hideT = 0;
addEventListener('mousemove', () => { document.body.classList.add('show'); document.body.classList.remove('hide'); clearTimeout(hideT); hideT = setTimeout(() => { document.body.classList.remove('show'); document.body.classList.add('hide'); }, 2200); });
addEventListener('mouseleave', () => document.body.classList.remove('show'));

/* ---------- controlar el móvil ---------- */
let cfg = { wheel: 1, right: 'back', middle: 'none', hide: [] };
pv.onCfg(c => { cfg = c; document.querySelectorAll('#ctl [data-b]').forEach(b => { b.hidden = cfg.hide.includes(b.dataset.b); }); });
let ctl = false, paused = false, held = false, noteT = 0;
const keys = document.getElementById('keys'), note = document.getElementById('note'), ask = document.getElementById('ask');
const send = (a, m) => { if (ctl && !paused) pv.cmd({ a, ...m }); };

pv.onNote(n => { note.textContent = n.text; note.classList.add('on'); clearTimeout(noteT); noteT = setTimeout(() => note.classList.remove('on'), n.ms); });
pv.onCaps(n => { ask.hidden = n < 0; });
pv.onCtl(s => {
  ctl = !!s.on; paused = !!s.paused; held = false;
  document.body.classList.toggle('ctl', ctl); document.body.classList.toggle('paused', paused);
  ask.disabled = !!s.asking; ask.textContent = s.asking ? 'Esperando al móvil…' : 'Controlar';
  if (paused) { note.textContent = 'En pausa: usas tú el móvil'; note.classList.add('on'); clearTimeout(noteT); } else if (s.paused === false) note.classList.remove('on');
  keys.value = ''; if (ctl) keys.focus(); else keys.blur();
});
ask.addEventListener('click', () => pv.cmd({ a: 'ask' }));
document.getElementById('stop').addEventListener('click', () => pv.cmd({ a: 'stop' }));
document.querySelectorAll('#ctl [data-g]').forEach(b => b.addEventListener('click', () => send('global', { n: +b.dataset.g })));
document.getElementById('ctl').addEventListener('mousedown', e => e.preventDefault());   // que el teclado siga yendo al móvil

/** Punto de la imagen (0 a 1) bajo el ratón; null si está en las bandas negras. */
function at(e, clamp) {
  const r = cv.getBoundingClientRect(), k = Math.min(r.width / cv.width, r.height / cv.height), w = cv.width * k, h = cv.height * k;
  let x = (e.clientX - r.left - (r.width - w) / 2) / w, y = (e.clientY - r.top - (r.height - h) / 2) / h;
  if (!clamp && (x < 0 || y < 0 || x > 1 || y > 1)) return null;
  return { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) };
}
let moveT = 0, next = null, longT = 0;
const flush = () => { clearTimeout(moveT); moveT = 0; if (next && held) send('move', next); next = null; };
cv.addEventListener('pointerdown', e => {
  if (!ctl) return;
  e.preventDefault(); keys.focus();
  const p = at(e);
  if (e.button === 1) { if (cfg.middle !== 'none') send('global', { n: cfg.middle === 'home' ? 2 : 3 }); return; }
  if (e.button === 2) {
    if (cfg.right === 'back') send('global', { n: 1 });
    // pulsación larga: el dedo se queda quieto lo que Android pide y se levanta solo
    else if (cfg.right === 'hold' && p && !held && !longT) { send('down', p); longT = setTimeout(() => { longT = 0; send('up', p); }, 700); }
    return;
  }
  if (e.button !== 0 || !p || paused || longT) return;
  held = true; try { cv.setPointerCapture(e.pointerId); } catch {}
  send('down', p);
});
cv.addEventListener('pointermove', e => { if (!held) return; next = at(e, true); if (!moveT) moveT = setTimeout(flush, 9); });
const lift = e => { if (!held) return; next = null; flush(); held = false; send('up', at(e, true)); };
cv.addEventListener('pointerup', e => { if (e.button === 0) lift(e); });
cv.addEventListener('pointercancel', lift);
cv.addEventListener('mousedown', e => { if (ctl && e.button === 1) e.preventDefault(); });   // sin el desplazamiento automático de Chromium
addEventListener('contextmenu', e => { if (ctl) e.preventDefault(); });
addEventListener('blur', () => { if (held) { held = false; next = null; send('release'); } });

let wy = 0, wx = 0, wAt = null, wT = 0;
cv.addEventListener('wheel', e => {
  if (!ctl) return;
  e.preventDefault(); const p = at(e); if (!p) return;
  const k = (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 400 : 1.2) * cfg.wheel;   // Chromium da 100 por paso de rueda; aquí un paso son 120
  if (e.shiftKey && !e.deltaX) wx += e.deltaY * k; else { wy += e.deltaY * k; wx += e.deltaX * k; }
  wAt = p;
  if (!wT) wT = setTimeout(() => { wT = 0; const c = v => Math.max(-2400, Math.min(2400, Math.trunc(v))), dy = c(wy), dx = c(wx); wy -= dy; wx -= dx; if (Math.abs(wy) > 2400) wy = 0; if (dy || dx) send('scroll', { dy, dx, ...wAt }); }, 16);
}, { passive: false });

const CODES = { Backspace: 1, Enter: 2, Delete: 3, ArrowLeft: 4, ArrowUp: 5, ArrowRight: 6, ArrowDown: 7, Home: 8, End: 9, Tab: 10, PageUp: 11, PageDown: 12 };
let composing = false;
const typed = () => { const t = keys.value; keys.value = ''; if (t) send('text', { t }); };
keys.addEventListener('compositionstart', () => { composing = true; });
keys.addEventListener('compositionend', () => { composing = false; typed(); });
keys.addEventListener('input', () => { if (!composing) typed(); });
keys.addEventListener('paste', e => e.preventDefault());
addEventListener('keydown', e => {
  if (!ctl || e.key === 'F11' || e.isComposing || composing) return;
  if (document.activeElement !== keys) keys.focus();
  if (e.key === 'Escape') { e.preventDefault(); return send('global', { n: 1 }); }
  const ctrl = e.ctrlKey && !e.altKey;   // AltGr llega como Ctrl + Alt: eso es escribir (@, #, €…)
  if (CODES[e.key]) { e.preventDefault(); return send('key', { k: CODES[e.key], shift: e.shiftKey, ctrl }); }
  if (ctrl || e.metaKey) {
    e.preventDefault(); if (e.repeat && e.key.toLowerCase() !== 'z') return;
    switch (e.key.toLowerCase()) {
      case 'c': return send('copy', {});
      case 'x': return send('copy', { cut: true });
      case 'v': return send('paste', {});
      case 'a': return send('key', { k: 13 });
      case 'z': return send('key', { k: e.shiftKey ? 15 : 14 });
      case 'y': return send('key', { k: 15 });
    }
  }
});
pv.ready();
