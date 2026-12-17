// Dock de Boya: apps fijadas (las mismas del Lanzador), zoom al acercar el ratón, reordenar arrastrando,
// menú con clic derecho y ocultación automática. La ventana deja pasar los clics salvo sobre el propio dock.
(() => {
  'use strict';
  const api = window.dock;
  const root = document.documentElement;
  const dockEl = document.getElementById('dock'), itemsEl = document.getElementById('items'), tipEl = document.getElementById('tip');
  const SIZES = { small: 40, normal: 48, large: 58 };
  const ACCENTS = { violet: '#7c5cff', blue: '#3b82f6', green: '#22c55e', pink: '#ec4899', orange: '#f59e0b', red: '#ef4444' };
  const MAXS = 1.55, GAP = 8;
  const S = { cfg: { dock: 'auto', dockSize: 'normal', anim: 'normal' }, shown: false, hover: false, menu: false, drag: null, press: null,
    pos: { x: -1, y: -1 }, lastIn: 0, ign: true, size: 48, pending: null, tail: null };
  const els = []; // { el, path, name, s, v }

  /* ---------- tema ---------- */
  const lightMedia = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
  const resolveTheme = pref => pref === 'auto-system' ? (lightMedia && lightMedia.matches ? 'light' : 'dark')
    : pref === 'auto-time' ? (() => { const h = new Date().getHours(); return h >= 7 && h < 19 ? 'light' : 'dark'; })() : (pref || 'dark');
  function applyCfg(c) {
    if (!c) return;
    S.cfg = { ...S.cfg, ...c };
    root.dataset.theme = resolveTheme(S.cfg.theme);
    root.dataset.shape = S.cfg.shape === 'square' ? 'square' : 'round';
    root.dataset.size = SIZES[S.cfg.dockSize] ? S.cfg.dockSize : 'normal';
    root.dataset.anim = ['fast', 'off'].includes(S.cfg.anim) ? S.cfg.anim : 'normal';
    S.size = SIZES[root.dataset.size];
    if (typeof S.cfg.glass === 'number') root.style.setProperty('--glass', String(S.cfg.glass));
    const a = S.cfg.accent;
    root.style.setProperty('--accent', a === 'custom' ? `hsl(${Number.isInteger(S.cfg.hue) ? S.cfg.hue : 210} 78% 58%)` : (ACCENTS[a] || '#7c5cff'));
    if (S.cfg.dock === 'always') show(); else if (!S.hover && !S.drag && !S.menu) hide();
  }
  setInterval(() => { if (['auto-time'].includes(S.cfg.theme)) root.dataset.theme = resolveTheme(S.cfg.theme); }, 60000);

  /* ---------- pintar ---------- */
  const mk = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
  function render(items) {
    itemsEl.textContent = ''; els.length = 0;
    for (const it of items) {
      const b = mk('button', 'd-item'); b.setAttribute('aria-label', it.name);
      if (it.icon && /^data:image\//.test(it.icon)) { const i = mk('img'); i.src = it.icon; i.alt = ''; i.draggable = false; b.append(i); }
      else { const f = mk('div', 'd-fb'); f.textContent = (it.name || '?').trim().charAt(0).toUpperCase(); b.append(f); }
      itemsEl.append(b);
      els.push({ el: b, path: it.path, name: it.name, s: 1, v: 0 });
    }
    if (items.length) { S.tail = mk('div', 'd-sep'); itemsEl.append(S.tail); }
    const add = mk('button', 'd-add'); add.setAttribute('aria-label', 'Añadir');
    add.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
    add.addEventListener('click', () => api.add());
    itemsEl.append(add);
    if (!S.tail) S.tail = add;
    kick();
  }
  function onData(d) {
    if (!d) return;
    if (S.drag) { S.pending = d; return; }
    applyCfg(d.cfg);
    if (Array.isArray(d.items)) render(d.items);
  }

  /* ---------- mostrar / ocultar / ratón ---------- */
  function show() { if (!S.shown) { S.shown = true; dockEl.dataset.state = 'shown'; } }
  function hide() { if (S.shown && S.cfg.dock !== 'always') { S.shown = false; dockEl.dataset.state = 'hidden'; tipEl.hidden = true; } }
  function setIgn(v) { if (v !== S.ign) { S.ign = v; api.ignore(v); } }
  function evaluate() {
    const now = performance.now(), r = dockEl.getBoundingClientRect(), H = innerHeight, { x, y } = S.pos;
    const inX = x >= r.left - 4 && x <= r.right + 4;
    const inDock = S.shown && inX && y >= r.top - 6;                 // por debajo de la ventana (barra de tareas) también cuenta
    const hot = x >= r.left - 80 && x <= r.right + 80 && y >= H - 6;
    S.hover = inDock;
    if (inDock || S.drag || S.menu) S.lastIn = now;
    if (!S.shown && (hot || inDock) && S.cfg.dock !== 'off') show();
    setIgn(!(inDock && y <= H) && !S.drag && !S.menu);                // solo se capturan los clics sobre el dock
    if (S.shown && S.cfg.dock === 'auto' && !inDock && !hot && !S.drag && !S.menu && now - S.lastIn > 700) hide();
    kick();
  }
  document.addEventListener('mousemove', e => { S.pos.x = e.clientX; S.pos.y = e.clientY; evaluate(); }, true);
  api.onCursor(c => { if (c) { S.pos.x = c.x; S.pos.y = c.y; evaluate(); } });
  api.onMenuClosed(() => { S.menu = false; S.lastIn = performance.now(); evaluate(); });

  /* ---------- zoom con muelle ---------- */
  let raf = 0, lastT = 0;
  function kick() { if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(frame); } }
  function frame(t) {
    raf = 0;
    const dt = Math.min(0.05, Math.max(0.001, (t - lastT) / 1000)); lastT = t;
    const noAnim = S.cfg.anim === 'off';
    const active = S.shown && S.hover && !S.drag && S.pos.x >= 0;
    const sig = S.size * 1.25, px = S.pos.x;
    let moving = false, tipFor = null;
    for (const e of els) {
      const rc = e.el.getBoundingClientRect(), cx = rc.left + rc.width / 2, d = Math.abs(px - cx);
      const target = active ? 1 + (MAXS - 1) * Math.exp(-(d * d) / (2 * sig * sig)) : 1;
      if (noAnim) { e.s = target; e.v = 0; }
      else {
        e.v += ((target - e.s) * 230 - e.v * 25) * dt;
        e.s += e.v * dt;
        if (Math.abs(target - e.s) > 0.002 || Math.abs(e.v) > 0.01) moving = true; else { e.s = target; e.v = 0; }
      }
      const px2 = e.s === 1 ? '' : (S.size * e.s).toFixed(2) + 'px';
      if (e.el.style.width !== px2) { e.el.style.width = px2; e.el.style.height = px2; }
      if (active && px >= rc.left && px <= rc.right) tipFor = { e, rc };
    }
    if (tipFor && !S.drag && !S.menu) {
      tipEl.textContent = tipFor.e.name; tipEl.hidden = false;
      tipEl.style.left = (tipFor.rc.left + tipFor.rc.width / 2) + 'px';
      tipEl.style.bottom = (innerHeight - tipFor.rc.top + 8) + 'px';
    } else tipEl.hidden = true;
    if (moving || active || S.drag) raf = requestAnimationFrame(frame);
  }

  /* ---------- clic, arrastrar para reordenar, menú ---------- */
  itemsEl.addEventListener('pointerdown', e => {
    const it = e.target.closest('.d-item');
    if (!it || e.button !== 0) return;
    S.press = { el: it, x: e.clientX, y: e.clientY, id: e.pointerId, moved: false };
  });
  itemsEl.addEventListener('pointermove', e => {
    const p = S.press; if (!p) return;
    if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 6) { p.moved = true; startDrag(p); }
    if (S.drag) dragMove(e);
  });
  function startDrag(p) {
    S.drag = { el: p.el, tx: 0 };
    p.el.classList.add('drag'); p.el.style.transition = 'none';
    try { p.el.setPointerCapture(p.id); } catch {}
    tipEl.hidden = true; kick();
  }
  function dragMove(e) {
    const d = S.drag, rc = d.el.getBoundingClientRect();
    const baseLeft = rc.left - d.tx;
    d.tx = e.clientX - (baseLeft + rc.width / 2);
    d.el.style.transform = `translateX(${d.tx}px)`;
    const others = els.filter(x => x.el !== d.el);
    let idx = 0;
    for (const o of others) { const r = o.el.getBoundingClientRect(); if (e.clientX > r.left + r.width / 2) idx++; }
    const cur = els.findIndex(x => x.el === d.el);
    if (idx === cur) return;
    const before = new Map(others.map(o => [o.el, o.el.getBoundingClientRect().left]));
    const me = els.splice(cur, 1)[0]; els.splice(idx, 0, me);
    itemsEl.insertBefore(d.el, idx >= others.length ? S.tail : others[idx].el);
    const nrc = d.el.getBoundingClientRect(); d.tx = e.clientX - ((nrc.left - d.tx) + nrc.width / 2);
    d.el.style.transform = `translateX(${d.tx}px)`;
    for (const o of others) {
      const dx = before.get(o.el) - o.el.getBoundingClientRect().left;
      if (!dx) continue;
      o.el.style.transition = 'none'; o.el.style.transform = `translateX(${dx}px)`; void o.el.offsetWidth;
      o.el.style.transition = 'transform .38s var(--ease)'; o.el.style.transform = '';
      setTimeout(() => { o.el.style.transition = ''; }, 420);
    }
  }
  function endPress(e) {
    const p = S.press; S.press = null;
    if (!p) return;
    try { p.el.releasePointerCapture(p.id); } catch {}
    if (S.drag) {
      const el = S.drag.el; S.drag = null;
      el.classList.remove('drag');
      el.style.transition = 'transform .35s var(--ease)'; el.style.transform = '';
      setTimeout(() => { el.style.transition = ''; }, 400);
      api.reorder(els.map(x => x.path));
      if (S.pending) { const d = S.pending; S.pending = null; setTimeout(() => onData(d), 420); }
      S.lastIn = performance.now(); evaluate();
    } else if (e && e.type === 'pointerup') {
      const it = els.find(x => x.el === p.el);
      if (it) { api.launch(it.path); p.el.classList.remove('bounce'); void p.el.offsetWidth; p.el.classList.add('bounce'); setTimeout(() => p.el.classList.remove('bounce'), 800); }
    }
  }
  addEventListener('pointerup', endPress, true);
  addEventListener('pointercancel', endPress, true);
  document.addEventListener('contextmenu', e => {
    e.preventDefault();
    const it = e.target.closest('.d-item');
    const rec = it && els.find(x => x.el === it);
    S.menu = true; api.menu(rec ? rec.path : null); tipEl.hidden = true;
  });

  api.onData(onData);
  api.get().then(onData).catch(() => {});
})();
