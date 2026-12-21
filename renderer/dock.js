// Dock de Boya: apps fijadas (las mismas del Lanzador), zoom al acercar el ratón, reordenar arrastrando,
// menú con clic derecho y ocultación automática. La ventana deja pasar los clics salvo sobre el propio dock.
(() => {
  'use strict';
  const api = window.dock;
  const root = document.documentElement;
  const dockEl = document.getElementById('dock'), itemsEl = document.getElementById('items'), tipEl = document.getElementById('tip'), prevEl = document.getElementById('prev');
  const SIZES = { small: 40, normal: 48, large: 58 };
  const ACCENTS = { violet: '#7c5cff', blue: '#3b82f6', green: '#22c55e', pink: '#ec4899', orange: '#f59e0b', red: '#ef4444' };
  const MAXS = 1.55, GAP = 8;
  const S = { cfg: { dock: 'auto', dockSize: 'normal', anim: 'normal' }, shown: false, hover: false, menu: false, drag: null, press: null,
    pos: { x: -1, y: -1 }, lastIn: 0, ign: true, size: 48, pending: null };
  const els = []; // { el, path, name, s, v }

  /* ---------- tema ---------- */
  const lightMedia = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
  const resolveTheme = pref => pref === 'auto-system' ? (lightMedia && lightMedia.matches ? 'light' : 'dark')
    : pref === 'auto-time' ? (() => { const h = new Date().getHours(); return h >= 7 && h < 19 ? 'light' : 'dark'; })() : (pref || 'dark');
  function applyCfg(c) {
    if (!c) return;
    S.cfg = { ...S.cfg, ...c };
    root.dataset.theme = resolveTheme(S.cfg.theme);
    {
      const names = ['--bg', '--bg-x', '--text', '--ink', '--muted', '--fill', '--on-fill', '--mix', '--mix-inv', '--edge'], ok = h => /^#[0-9a-f]{6}$/i.test(h || '');
      if (S.cfg.theme === 'custom' && ok(S.cfg.customBg) && ok(S.cfg.customText)) {
        const tx = [1, 3, 5].map(i => parseInt(S.cfg.customText.slice(i, i + 2), 16)), st = root.style;
        st.setProperty('--bg', S.cfg.customBg); st.setProperty('--bg-x', S.cfg.customBg); st.setProperty('--text', S.cfg.customText); st.setProperty('--ink', tx.join(', '));
        st.setProperty('--muted', `rgba(${tx.join(', ')}, .62)`); st.setProperty('--fill', S.cfg.customText); st.setProperty('--on-fill', S.cfg.customBg);
        st.setProperty('--mix', S.cfg.customBg); st.setProperty('--mix-inv', S.cfg.customText); st.setProperty('--edge', `rgba(${tx.join(', ')}, .14)`);
      } else names.forEach(n => root.style.removeProperty(n));
    }
    root.dataset.look = S.cfg.look === 'movil' ? 'movil' : 'classic';
    root.dataset.shape = S.cfg.shape === 'square' ? 'square' : 'round';
    root.dataset.size = SIZES[S.cfg.dockSize] ? S.cfg.dockSize : 'normal';
    root.dataset.anim = ['fast', 'off'].includes(S.cfg.anim) ? S.cfg.anim : 'normal';
    S.size = SIZES[root.dataset.size];
    if (typeof S.cfg.glass === 'number') root.style.setProperty('--glass', String(S.cfg.glass));
    const a = S.cfg.accent;
    root.style.setProperty('--accent', /^#[0-9a-f]{6}$/i.test(S.cfg.accentRgb || '') ? S.cfg.accentRgb : a === 'custom' ? `hsl(${Number.isInteger(S.cfg.hue) ? S.cfg.hue : 210} 78% 58%)` : (ACCENTS[a] || '#7c5cff'));
    if (S.cfg.dock === 'always') show(); else if (!S.hover && !S.drag && !S.menu) hide();
  }
  setInterval(() => { if (['auto-time'].includes(S.cfg.theme)) root.dataset.theme = resolveTheme(S.cfg.theme); }, 60000);

  /* ---------- pintar ---------- */
  const mk = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
  S.sepA = mk('div', 'd-sep'); S.sepB = mk('div', 'd-sep');
  S.addBtn = mk('button', 'd-add'); S.addBtn.setAttribute('aria-label', 'Añadir');
  S.addBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  S.addBtn.addEventListener('click', () => api.add());
  function makeEl(it) {
    const b = mk('button', 'd-item');
    const e = { el: b, key: it.key, name: it.name, pinned: !!it.pinned, nwins: 0, sig: '', icon: null, s: 1, v: 0 };
    return e;
  }
  function paintIcon(e, it) {
    const ico = it.icon && /^data:image\//.test(it.icon) ? it.icon : '';
    if (e.icon === ico && e.el.firstChild) return;
    e.icon = ico; e.el.querySelector('img, .d-fb') && e.el.querySelector('img, .d-fb').remove();
    if (ico) { const i = mk('img'); i.src = ico; i.alt = ''; i.draggable = false; e.el.prepend(i); }
    else { const f = mk('div', 'd-fb'); f.textContent = (it.name || '?').trim().charAt(0).toUpperCase(); e.el.prepend(f); }
  }
  function paintState(e, it) {
    const ws = Array.isArray(it.wins) ? it.wins : [];
    e.name = it.name; e.pinned = !!it.pinned; e.nwins = ws.length; e.wins = ws;
    e.el.setAttribute('aria-label', it.name);
    const active = ws.some(w => w.fg), allMin = ws.length > 0 && ws.every(w => w.min);
    const sig = ws.length + '|' + active + '|' + allMin;
    if (sig === e.sig) return;
    e.sig = sig;
    e.el.classList.toggle('run', ws.length > 0); e.el.classList.toggle('active', active); e.el.classList.toggle('allmin', allMin);
    let dots = e.el.querySelector('.d-dots');
    if (!ws.length) { if (dots) dots.remove(); return; }
    if (!dots) { dots = mk('div', 'd-dots'); e.el.append(dots); }
    dots.textContent = '';
    for (let k = 0; k < Math.min(ws.length, 3); k++) dots.append(mk('i'));
  }
  function sync(items) {
    const old = new Map(els.map(e => [e.key, e])), next = [];
    for (const it of items) {
      let e = old.get(it.key);
      if (e) old.delete(it.key); else e = makeEl(it);
      paintIcon(e, it); paintState(e, it);
      next.push(e);
    }
    for (const e of old.values()) e.el.remove();
    if (S.prevKey && !next.some(e => e.key === S.prevKey && e.nwins)) closePreview(true); else if (S.prevKey) { const pe = next.find(e => e.key === S.prevKey); if (pe) paintPreview(pe); }
    els.length = 0; els.push(...next);
    const pinned = next.filter(e => e.pinned), loose = next.filter(e => !e.pinned);
    const nodes = pinned.map(e => e.el);
    if (pinned.length && loose.length) nodes.push(S.sepA);
    for (const e of loose) nodes.push(e.el);
    if (next.length) nodes.push(S.sepB);
    nodes.push(S.addBtn);
    const cur = [...itemsEl.children];
    if (cur.length !== nodes.length || cur.some((n, i) => n !== nodes[i])) itemsEl.replaceChildren(...nodes);
    kick();
  }
  function onData(d) {
    if (!d) return;
    if (S.drag) { S.pending = d; return; }
    applyCfg(d.cfg);
    if (Array.isArray(d.items)) sync(d.items);
  }

  /* ---------- mostrar / ocultar / ratón ---------- */
  function show() { if (!S.shown) { S.shown = true; dockEl.dataset.state = 'shown'; } }
  function hide() { if (S.shown && S.cfg.dock !== 'always') { S.shown = false; dockEl.dataset.state = 'hidden'; tipEl.hidden = true; } }
  function setIgn(v) { if (v !== S.ign) { S.ign = v; api.ignore(v); } }
  function evaluate() {
    const now = performance.now(), r = dockEl.getBoundingClientRect(), H = innerHeight, { x, y } = S.pos;
    const inX = x >= r.left - 4 && x <= r.right + 4;
    const inDock = S.shown && inX && y >= r.top - 6;                 // por debajo de la ventana (barra de tareas) también cuenta
    const pr = S.prevKey ? prevEl.getBoundingClientRect() : null;
    const inPrev = !!pr && x >= pr.left - 2 && x <= pr.right + 2 && y >= pr.top - 2 && y < r.top;   // la vista previa y el hueco hasta el dock
    const hot = x >= r.left - 80 && x <= r.right + 80 && y >= H - 6;
    S.hover = inDock;
    const inside = inDock || inPrev;
    if (inside || S.drag || S.menu) S.lastIn = now;
    if (!S.shown && (hot || inDock) && S.cfg.dock !== 'off') show();
    setIgn(!((inDock && y <= H) || inPrev) && !S.drag && !S.menu);    // solo se capturan los clics sobre el dock y su vista previa
    if (S.shown && S.cfg.dock === 'auto' && !inside && !hot && !S.drag && !S.menu && now - S.lastIn > 700) hide();
    previewLogic(inDock, inPrev, now);
    kick();
  }
  document.addEventListener('mousemove', e => { S.pos.x = e.clientX; S.pos.y = e.clientY; evaluate(); }, true);
  api.onCursor(c => { if (c) { S.pos.x = c.x; S.pos.y = c.y; evaluate(); } });
  api.onMenuClosed(() => { S.menu = false; S.lastIn = performance.now(); evaluate(); });
  setInterval(() => { if (S.shown || S.prevKey) evaluate(); }, 120); // los temporizadores (ocultar, cerrar vista previa) no dependen de recibir más movimiento

  /* ---------- vista previa de ventanas ---------- */
  S.prevKey = null; S.prevTimer = 0; S.prevLeave = 0; S.thumbs = {};
  function hoveredItem() {
    if (!S.hover || S.drag || S.menu) return null;
    for (const e of els) { const rc = e.el.getBoundingClientRect(); if (S.pos.x >= rc.left && S.pos.x <= rc.right) return e; }
    return null;
  }
  function previewLogic(inDock, inPrev, now) {
    if (S.cfg.dockPreview === false || S.drag || S.menu) { if (S.prevKey) closePreview(true); return; }
    const hi = inDock ? hoveredItem() : null;
    if (inPrev) { S.prevLeave = 0; clearTimeout(S.prevTimer); S.prevTimer = 0; S.prevWant = null; return; }
    if (hi && hi.nwins) {
      S.prevLeave = 0;
      if (S.prevKey === hi.key) { S.prevWant = null; clearTimeout(S.prevTimer); S.prevTimer = 0; return; }
      if (S.prevWant === hi.key) return;
      S.prevWant = hi.key; clearTimeout(S.prevTimer);
      S.prevTimer = setTimeout(() => { S.prevTimer = 0; const cur = hoveredItem(); if (cur && cur.key === S.prevWant) openPreview(cur); }, S.prevKey ? 60 : 380);
      return;
    }
    S.prevWant = null; clearTimeout(S.prevTimer); S.prevTimer = 0;
    if (S.prevKey) { if (!S.prevLeave) S.prevLeave = now; else if (now - S.prevLeave > 280) closePreview(false); }
  }
  function closePreview() { clearTimeout(S.prevTimer); S.prevTimer = 0; S.prevKey = null; S.prevLeave = 0; S.prevWant = null; prevEl.hidden = true; prevEl.textContent = ''; }
  function openPreview(e) {
    S.prevKey = e.key; S.prevLeave = 0; tipEl.hidden = true;
    prevEl.hidden = false; prevEl.textContent = '';
    paintPreview(e, true);
    api.previews(e.key).then(m => {
      if (!m || typeof m !== 'object') return;
      for (const k of Object.keys(m)) if (typeof m[k] === 'string' && /^data:image\/(jpeg|png);base64,/.test(m[k])) S.thumbs[k] = m[k];
      const cur = els.find(x => x.key === S.prevKey); if (cur) paintPreview(cur);
    }).catch(() => {});
  }
  function paintPreview(e, place) {
    const ws = (e.wins || []).slice(0, 6);
    prevEl.textContent = '';
    for (const w of ws) {
      const c = mk('div', 'p-card' + (w.fg ? ' active' : ''));
      const head = mk('div', 'p-head'), t = mk('span', 'p-title'), x = mk('button', 'p-x');
      t.textContent = w.title || e.name; x.textContent = '×'; x.setAttribute('aria-label', 'Cerrar');
      x.addEventListener('click', ev => { ev.stopPropagation(); api.closeWin(w.h); });
      head.append(t, x);
      const img = mk('div', 'p-img'), th = S.thumbs[String(w.h)];
      if (w.min) img.textContent = 'Minimizada';
      else if (th) { const i = mk('img'); i.src = th; i.alt = ''; i.draggable = false; img.append(i); }
      else img.textContent = '…';
      c.append(head, img);
      c.addEventListener('click', () => { api.focus(w.h); closePreview(); });
      prevEl.append(c);
    }
    // se coloca centrada sobre el icono, sin salirse de la pantalla
    const rc = e.el.getBoundingClientRect(), dr = dockEl.getBoundingClientRect();
    const w = Math.min(innerWidth - 16, prevEl.offsetWidth || ws.length * 212 + 20);
    const left = Math.max(8, Math.min(innerWidth - w - 8, rc.left + rc.width / 2 - w / 2));
    prevEl.style.left = left + 'px'; prevEl.style.bottom = (innerHeight - dr.top + 10) + 'px';
  }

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
    if (tipFor && !S.drag && !S.menu && !S.prevKey) {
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
    const rec = els.find(x => x.el === it);
    S.press = { el: it, x: e.clientX, y: e.clientY, id: e.pointerId, moved: false, canDrag: !!(rec && rec.pinned) };
  });
  itemsEl.addEventListener('pointermove', e => {
    const p = S.press; if (!p) return;
    if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 6) { p.moved = true; if (p.canDrag) startDrag(p); }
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
    const others = els.filter(x => x.el !== d.el && x.pinned);
    let idx = 0;
    for (const o of others) { const r = o.el.getBoundingClientRect(); if (e.clientX > r.left + r.width / 2) idx++; }
    const pins = els.filter(x => x.pinned);
    const cur = pins.findIndex(x => x.el === d.el);
    if (idx === cur) return;
    const before = new Map(others.map(o => [o.el, o.el.getBoundingClientRect().left]));
    const anchor = idx >= others.length ? [...itemsEl.children].find(n => !others.some(o => o.el === n) && n !== d.el) : others[idx].el;
    const me = els.splice(els.findIndex(x => x.el === d.el), 1)[0];
    els.splice(idx >= others.length ? els.lastIndexOf(others[others.length - 1]) + 1 : els.indexOf(others[idx]), 0, me);
    itemsEl.insertBefore(d.el, anchor);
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
      api.reorder(els.filter(x => x.pinned).map(x => x.key));
      if (S.pending) { const d = S.pending; S.pending = null; setTimeout(() => onData(d), 420); }
      S.lastIn = performance.now(); evaluate();
    } else if (e && e.type === 'pointerup') {
      const it = els.find(x => x.el === p.el);
      if (it) {
        api.click(it.key);
        if (!it.nwins) { p.el.classList.remove('bounce'); void p.el.offsetWidth; p.el.classList.add('bounce'); setTimeout(() => p.el.classList.remove('bounce'), 800); }
      }
    }
  }
  addEventListener('pointerup', endPress, true);
  addEventListener('pointercancel', endPress, true);
  document.addEventListener('contextmenu', e => {
    e.preventDefault();
    if (e.target.closest('#prev')) return;
    const it = e.target.closest('.d-item');
    const rec = it && els.find(x => x.el === it);
    S.menu = true; api.menu(rec ? rec.key : null); tipEl.hidden = true;
  });

  api.onData(onData);
  api.get().then(onData).catch(() => {});
})();
