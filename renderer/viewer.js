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
pv.onTop(on => document.getElementById('top').classList.toggle('on', on));
document.getElementById('top').addEventListener('click', () => pv.top());
document.getElementById('full').addEventListener('click', () => pv.full());
addEventListener('keydown', e => { if (e.key === 'F11' || (e.key === 'Escape' && innerHeight === screen.height)) { e.preventDefault(); pv.full(); } });
let hideT = 0;
addEventListener('mousemove', () => { document.body.classList.add('show'); document.body.classList.remove('hide'); clearTimeout(hideT); hideT = setTimeout(() => { document.body.classList.remove('show'); document.body.classList.add('hide'); }, 2200); });
addEventListener('mouseleave', () => document.body.classList.remove('show'));
pv.ready();
