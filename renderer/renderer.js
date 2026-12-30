(() => {
  const api = window.boya;
  const $ = s => document.querySelector(s);
  const island = $('#island');

  const S = {
    media: { has: false }, est: { elapsed: 0, last: 0 }, estDur: 0, lyricsOn: true, mediaTs: 0, key: '', lyrics: [], plain: '', lyricIdx: -2,
    vol: 0.5, mute: false, audioSeen: false, dragging: false, hover: false,
    leaveTimer: 0, volTimer: 0, lastCompactText: '', holdUntil: 0,
    devs: [], curDev: '', bright: 50, brightOk: false, brightSeen: false, bHold: 0, overlayKind: 'vol', noOverlayUntil: 0, toasts: [], toastBusy: false, cfg: { toastSong: true, toastMs: 3500 }, toastTimer: 0,
    seenAt: Date.now(), curToast: null, accentMode: 'auto', apps: [], appHold: {}, fav: [], typing: false, results: [], sel: 0, seenFirstTrack: false
  };

  /* ---------- utilidades ---------- */
  const fmt = s => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const playing = () => S.media.has && S.media.status === 'Playing';
  // Chrome y otras apps a veces no dan duración ni posición a Windows: entonces se estima
  // con la duración que devuelve LRCLIB y un reloj propio desde que cambió la canción.
  const estimated = () => S.media.has && !(S.media.dur > 0) && S.estDur > 0;
  const duration = () => S.media.has ? (S.media.dur > 0 ? S.media.dur : (S.estDur || 0)) : 0;
  const position = () => {
    if (!S.media.has) return 0;
    if (estimated() && !(S.media.pos > 0)) return Math.min(S.est.elapsed, S.estDur);
    let p = S.media.pos;
    if (playing()) p += (performance.now() - S.mediaTs) / 1000;
    const d = duration();
    return d > 0 ? Math.min(p, d) : p;
  };
  // Nombre del reproductor a partir del identificador que da Windows (los de la Tienda empiezan por el fabricante: «SpotifyAB.SpotifyMusic_…»).
  const PLAYER_NAMES = [[/spotify/i, 'Spotify'], [/zunemusic|zunevideo/i, 'Media Player'], [/^msedge|microsoftedge/i, 'Edge'], [/firefox|^308046B0AF4A39CB/i, 'Firefox'], [/applemusic/i, 'Apple Music'], [/itunes/i, 'iTunes'], [/vlc/i, 'VLC']];
  const appName = id => {
    const s = String(id || ''), k = PLAYER_NAMES.find(x => x[0].test(s));
    return k ? k[1] : s.split(/[!.\\]/)[0].replace(/\.exe$/i, '').replace(/^.*_/, '') || '';
  };

  /* ---------- color dominante de la portada ---------- */
  const ACCENTS = { violet: '#7c5cff', blue: '#3b82f6', green: '#22c55e', pink: '#ec4899', orange: '#f59e0b', red: '#ef4444' };
  function setAccent(img) {
    if (S.accentMode !== 'auto') return;
    try {
      const c = document.createElement('canvas'); c.width = c.height = 24;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, 24, 24);
      const d = g.getImageData(0, 0, 24, 24).data;
      // Se agrupan los píxeles por tono y se elige el grupo con más "color" (saturación y luz).
      // Así una portada azul y amarilla da un azul o un amarillo vivo, no un marrón apagado.
      const bk = Array.from({ length: 12 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
      for (let i = 0; i < d.length; i += 4) {
        const R = d[i], G = d[i + 1], B = d[i + 2];
        const mx = Math.max(R, G, B), mn = Math.min(R, G, B), dl = mx - mn;
        const sat = mx ? dl / mx : 0, val = mx / 255;
        let h = 0;
        if (dl) h = mx === R ? ((G - B) / dl + 6) % 6 : mx === G ? (B - R) / dl + 2 : (R - G) / dl + 4;
        const t = bk[Math.min(11, Math.floor(h * 2))];
        const k = sat * sat * val + 0.02;
        t.w += k; t.r += R * k; t.g += G * k; t.b += B * k;
      }
      const top = bk.reduce((a, c) => (c.w > a.w ? c : a), bk[0]);
      const w = top.w || 1;
      let r = top.r / w, gr = top.g / w, b = top.b / w;
      const m = Math.max(r, gr, b) || 1, f = Math.max(1, 170 / m);
      const rr = Math.min(255, r * f) | 0, gg = Math.min(255, gr * f) | 0, bb = Math.min(255, b * f) | 0;
      document.documentElement.style.setProperty('--accent', `rgb(${rr}, ${gg}, ${bb})`);
      api.coverAccent('#' + [rr, gg, bb].map(x => x.toString(16).padStart(2, '0')).join('')); // el dock sigue el color de la portada
    } catch { /* sin color: se queda el anterior */ }
  }
  const customAccent = () => `hsl(${S.hue === undefined ? 210 : S.hue} 78% 58%)`;
  function resetAccent() {
    api.coverAccent('');
    document.documentElement.style.setProperty('--accent',
      S.accentMode === 'auto' ? '#7c5cff' : S.accentMode === 'custom' ? customAccent() : ACCENTS[S.accentMode]);
  }
  // Temas automáticos: "por hora" (claro de 7 a 19 h) y "como Windows".
  const lightMedia = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
  function resolveTheme(pref) {
    if (pref === 'auto-system') return lightMedia && lightMedia.matches ? 'light' : 'dark';
    if (pref === 'auto-time') { const h = new Date().getHours(); return h >= 7 && h < 19 ? 'light' : 'dark'; }
    return pref || 'dark';
  }
  function paintTheme() { document.documentElement.dataset.theme = resolveTheme(S.themePref); }
  setInterval(() => { if (S.themePref === 'auto-time') paintTheme(); }, 60000);
  if (lightMedia) lightMedia.addEventListener('change', () => { if (S.themePref === 'auto-system') paintTheme(); });
  function applyTabOrder(order) {
    const bar = document.querySelector('.tabs');
    for (const id of order) { const b = bar.querySelector('[data-panel="' + id + '"]'); if (b) bar.appendChild(b); }
  }
  function applyTabs() {
    const hid = new Set(S.hiddenTabs || []);
    document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('off', hid.has(b.dataset.panel)));
    if (hid.has(island.dataset.panel)) setPanel('music');
  }
  // Destello del estilo «Móvil»: color y sitio propios de cada pestaña (si no se ha elegido nada, el color de acento arriba a la derecha).
  const GLOW_XY = { tl: [10, 0], t: [50, 0], tr: [90, 0], l: [0, 50], c: [50, 50], r: [100, 50], bl: [10, 100], b: [50, 100], br: [90, 100] };
  function glowOf(id) { return ((S.cfg && S.cfg.glow) || {})[id] || {}; }
  function applyGlow() {
    // mientras se editan los destellos en Ajustes, se ve el de la pestaña elegida (vista previa)
    const id = island.dataset.panel === 'settings' && S.glowSel ? S.glowSel : island.dataset.panel;
    const g = glowOf(id), c = g.c || (S.cfg.look === 'movil' ? 'auto' : 'off'), xy = GLOW_XY[g.p] || GLOW_XY.tr;
    const st = island.style; let inten = g.i === undefined ? 34 : g.i; const size = g.s === undefined ? 85 : g.s, spread = g.f === undefined ? 50 : g.f;
    // Reacción en vivo: el destello cambia con lo que pasa en esa pestaña
    let col = null;
    if (g.r === 'live') {
      const L = S.live || {};
      if (id === 'sound') inten = Math.round(inten * (0.2 + 0.8 * (L.sound == null ? 0.5 : L.sound)));
      else if (id === 'bright') inten = Math.round(inten * (0.2 + 0.8 * (L.bright == null ? 0.5 : L.bright)));
      else if (id === 'system' && L.heat != null) col = `hsl(${Math.round(130 - 130 * L.heat)} 85% 55%)`;
      else if (id === 'phone') col = L.phone == null ? 'transparent' : `hsl(${Math.round(125 * L.phone)} 80% 52%)`;
      else if (id === 'conn') col = L.online === false ? '#ef4444' : null;
    }
    st.setProperty('--gx', xy[0] + '%'); st.setProperty('--gy', xy[1] + '%');
    st.setProperty('--gc', col ? col : c === 'off' ? 'transparent' : c === 'auto' ? 'var(--accent)' : c === 'custom' ? `hsl(${g.h === undefined ? 270 : g.h} 85% 60%)` : ACCENTS[c] || 'var(--accent)');
    st.setProperty('--gi', inten + '%'); st.setProperty('--gs', size + '%');
    st.setProperty('--gcore', Math.round((100 - spread) * 0.5) + '%');   // 0 % = difuso; 50 % = concentrado
  }
  // Tema propio: colores de fondo y de texto a elección; el resto (tarjetas, barras, bordes) se deriva de ellos.
  function paintCustomTheme() {
    const root = document.documentElement, st = root.style;
    const names = ['--bg', '--bg-x', '--text', '--ink', '--muted', '--fill', '--on-fill', '--mix', '--mix-inv', '--edge'];
    if (S.themePref !== 'custom' || !/^#[0-9a-f]{6}$/i.test(S.customBg || '') || !/^#[0-9a-f]{6}$/i.test(S.customText || '')) { names.forEach(n => st.removeProperty(n)); return; }
    const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    const tx = rgb(S.customText);
    st.setProperty('--bg', S.customBg); st.setProperty('--bg-x', S.customBg);
    st.setProperty('--text', S.customText); st.setProperty('--ink', tx.join(', '));
    st.setProperty('--muted', `rgba(${tx.join(', ')}, .62)`); st.setProperty('--fill', S.customText); st.setProperty('--on-fill', S.customBg);
    st.setProperty('--mix', S.customBg); st.setProperty('--mix-inv', S.customText); st.setProperty('--edge', `rgba(${tx.join(', ')}, .14)`);
  }
  // Fondo: normal, dos colores, liso o una imagen tuya (se carga una sola vez).
  async function paintBackground(c) {
    if (c.bgStyle) island.dataset.bgs = c.bgStyle;
    const root = document.documentElement;
    if (c.bg2) island.style.setProperty('--bg2', c.bg2);
    if (c.bgDim) island.style.setProperty('--bgdim', String(c.bgDim));
    if (Number.isFinite(c.bgBlur)) { island.style.setProperty('--bgblur', c.bgBlur + 'px'); island.style.setProperty('--bgblur-n', String(c.bgBlur)); }
    const want = (c.bgStyle || island.dataset.bgs) === 'image' && (c.bgImage === undefined ? S.cfg.bgImage : c.bgImage);
    if (want && (!S.bgLoaded || c.bgFresh)) {
      S.bgLoaded = true;
      try { const u = await api.bgGet(); if (u) island.style.setProperty('--bgimg', `url("${u}")`); } catch {}
    }
    island.dataset.bgimg = want ? 'on' : 'off';
  }
  // Isla compacta: orden de lo que va a la derecha y lado de la portada
  function paintCompactOrder(c) {
    const cfg = Object.assign({}, S.cfg, c), ord = cfg.compactOrder || ['bat', 'pbat', 'eq', 'clock'];
    const ids = { bat: '#cBat', pbat: '#cPhBat', eq: '#eq', clock: '#cClock' };
    ord.forEach((k, i) => { const e = ids[k] && $(ids[k]); if (e) e.style.order = String(i); });
    island.dataset.cside = cfg.compactCoverSide === 'right' ? 'right' : 'left';
  }
  function applyTheme(c) {
    const root = document.documentElement;
    if (c.customBg || c.customText || c.theme) {
      if (c.customBg) S.customBg = c.customBg;
      if (c.customText) S.customText = c.customText;
      paintCustomTheme();
    }
    if (c.theme) { S.themePref = c.theme; paintTheme(); paintCustomTheme(); }
    if (c.bgStyle || c.bg2 || c.bgDim || c.bgBlur !== undefined || c.bgImage !== undefined) paintBackground(c);
    if (c.compactOrder || c.compactCoverSide) paintCompactOrder(c);
    if (c.shape) root.dataset.shape = c.shape;
    if (typeof c.glass === 'number') root.style.setProperty('--glass', String(c.glass));
    if (c.anim) root.dataset.anim = c.anim;
    if (c.font) root.dataset.font = c.font;
    if (c.iconStyle) root.dataset.icons = c.iconStyle;
    if (c.animOpen) root.dataset.aopen = c.animOpen;
    if (c.animPanel) root.dataset.apanel = c.animPanel;
    if (Array.isArray(c.hiddenTabs)) { S.hiddenTabs = c.hiddenTabs; applyTabs(); }
    if (c.coverStyle) island.dataset.cover = c.coverStyle;
    if (c.tabStyle) island.dataset.tabs = ['classic', 'line'].includes(c.tabStyle) ? c.tabStyle : 'pills';
    if (c.look) { document.documentElement.dataset.look = c.look === 'movil' ? 'movil' : 'classic'; }
    if (c.look || c.glow) applyGlow();
    if (c.musicStyle) island.dataset.mstyle = c.musicStyle === 'classic' ? 'classic' : 'now';
    if (Array.isArray(c.tabOrder)) applyTabOrder(c.tabOrder);
    if (c.lang) window.I18N.setLang(c.lang);
    {
      let re = false;
      if (Array.isArray(c.appsHidden)) { S.cfg.appsHidden = c.appsHidden; re = true; }
      if (typeof c.appsOnlyActive === 'boolean') { S.cfg.appsOnlyActive = c.appsOnlyActive; re = true; }
      if (typeof c.appsIcons === 'boolean') { S.cfg.appsIcons = c.appsIcons; re = true; }
      if (re && S.appsRaw) renderApps();
    }
    if (typeof c.edgeShine === 'boolean') island.dataset.shine = c.edgeShine ? 'on' : 'off';
    if (typeof c.showWifi === 'boolean' || typeof c.showBt === 'boolean') { Object.assign(S.cfg, { showWifi: c.showWifi !== undefined ? c.showWifi : S.cfg.showWifi, showBt: c.showBt !== undefined ? c.showBt : S.cfg.showBt }); paintConn(); }
    if (typeof c.compactClock === 'boolean') island.dataset.clock = c.compactClock ? 'on' : 'off';
    if (typeof c.compactCover === 'boolean') island.dataset.ccover = c.compactCover ? 'on' : 'off';
    if (typeof c.compactEq === 'boolean') island.dataset.eq = c.compactEq ? 'on' : 'off';
    if (c.compactBattery !== undefined) S.cfg.compactBattery = c.compactBattery;
    if (c.phoneBattery !== undefined) S.cfg.phoneBattery = c.phoneBattery;
    for (const k of ['expandOn', 'pauseInfo', 'wheelVolume', 'compactInfo', 'clockFmt', 'clockSec']) if (c[k] !== undefined) S.cfg[k] = c[k];
    if (typeof c.hideIdle === 'boolean') island.dataset.hide = c.hideIdle ? 'on' : 'off';
    if (typeof c.tuck === 'boolean') { S.cfg.tuck = c.tuck; paintTuck(); }
    if (c.compactWidth) island.dataset.cw = c.compactWidth;
    if (c.clockFmt !== undefined || c.clockSec !== undefined) island.dataset.wclock = (S.cfg.clockFmt === '12' || S.cfg.clockSec) ? 'on' : 'off';
    if (c.collapseMs !== undefined) {
      S.cfg.collapseMs = c.collapseMs;
      if (island.dataset.mode === 'expanded' && !S.hover && !S.typing) armCollapse();
    }
    if (typeof c.lyrics === 'boolean' && c.lyrics !== S.lyricsOn) {
      S.lyricsOn = c.lyrics;
      island.dataset.lyricsOff = String(!c.lyrics);
      S.lyrics = []; S.plain = ''; S.lyricIdx = -2;
      if (c.lyrics && S.media.has && S.key) loadLyrics(S.media);
      updateMusicLayout();
    }
    if (c.hue !== undefined) S.hue = c.hue;
    if (c.accent !== undefined || c.hue !== undefined) {
      if (c.accent !== undefined) S.accentMode = (c.accent === 'custom' || ACCENTS[c.accent]) ? c.accent : 'auto';
      const art = $('#mArt');
      if (S.accentMode !== 'auto') resetAccent();
      else if (art.classList.contains('has')) setAccent(art);
      else resetAccent();
    }
  }

  /* ---------- modos ---------- */
  function setMode(m) {
    if (m === 'expanded' || island.dataset.mode === 'expanded') S.seenAt = Date.now();   // con la isla abierta, los avisos se dan por vistos
    island.dataset.mode = m; syncHooks();
    if (m === 'compact') { if (S.hover && S.under) S.peek = true; paintTuck(); } else clearTimeout(S.restTimer);
  }
  // Con una ventana debajo, la isla cerrada se queda en una pastillita que el ratón atraviesa: así se puede agarrar la ventana.
  // Dejar el ratón quieto encima la saca (S.peek); al apartarlo se vuelve a encoger.
  const REST_MS = 600, TUCK_MS = 500;
  const tucked = () => island.dataset.min === 'on' && island.dataset.mode === 'compact';
  function paintTuck() {
    const on = !!(S.cfg.tuck !== false && S.under && !S.peek);
    if (on === (island.dataset.min === 'on')) { if (on && tucked()) api.setIgnoreMouse(true); return; }
    island.dataset.min = on ? 'on' : 'off'; clearTimeout(S.restTimer);
    if (tucked()) { S.hover = false; api.setIgnoreMouse(true); }
  }
  function restOver() {
    clearTimeout(S.restTimer);
    if (S.pressed) return;
    S.restTimer = setTimeout(() => {
      if (!tucked() || S.pressed || !overIsland()) return;
      S.peek = true; S.hover = true; paintTuck(); api.setIgnoreMouse(false);
      if (S.cfg.expandOn === 'hover') expand();
    }, REST_MS);
  }
  // Dónde está el ratón mientras hay una ventana debajo: lo mira main.js, porque a una ventana que se atraviesa no siempre le llega.
  const overIsland = () => { const c = S.cur, r = island.getBoundingClientRect(); return !!c && c.x >= r.left && c.x <= r.right && c.y >= r.top - 1 && c.y <= r.bottom; };
  if (api.onCursor) api.onCursor(c => {
    S.cur = c || null;
    if (island.dataset.mode !== 'compact') return;
    const over = overIsland();
    if (tucked()) {
      if (!over) { S.pressed = false; S.anchor = null; clearTimeout(S.restTimer); return; }
      // un temblor de un par de píxeles es estar quieto
      if (S.anchor && Math.abs(c.x - S.anchor.x) + Math.abs(c.y - S.anchor.y) <= 3) return;
      S.anchor = c; restOver();
    } else if (S.peek) {
      clearTimeout(S.tuckTimer);
      if (!over) S.tuckTimer = setTimeout(() => { if (island.dataset.mode === 'compact' && !overIsland()) { S.peek = false; S.anchor = null; paintTuck(); } }, TUCK_MS);
    }
  });
  // Un clic o un arrastre ahí es para la ventana de debajo: no se abre hasta apartar el ratón y volver.
  if (api.onUnderPress) api.onUnderPress(() => { if (tucked()) { S.pressed = true; clearTimeout(S.restTimer); } });
  // Lo que cuenta la pastillita además de la raya: música, batería baja (portátil y móvil) y cuántos avisos del móvil no has visto.
  const LOW_BAT = 20, MAX_RECENT = 8;   // 8: los avisos recientes que guarda main.js
  function paintPill() {
    const on = playing(), d = duration(), L = S.link || {}, ph = L.phone || {};
    $('#tkEq').hidden = !on;
    $('#tkFill').style.width = on && d > 0 ? Math.max(4, Math.min(100, position() / d * 100)).toFixed(1) + '%' : '100%';
    const low = (id, pct, tall) => {
      const e = $(id), show = pct !== null && pct >= 0 && pct < LOW_BAT; e.hidden = !show; if (!show) return;
      e.lastElementChild.textContent = pct; e.querySelector('i').style[tall ? 'height' : 'width'] = Math.max(12, pct) + '%';
    };
    low('#tkBat', S.bat && !S.bat.charging ? Math.round(S.bat.level * 100) : null, false);
    low('#tkPh', L.paired && ph.online && !ph.chg && Number.isFinite(ph.bat) ? ph.bat : null, true);
    const n = L.paired ? (L.recent || []).filter(r => r.t > S.seenAt && !r.replied).length : 0;
    $('#tkN').hidden = !n; $('#tkN').textContent = n >= MAX_RECENT ? MAX_RECENT + '+' : String(n);
    island.style.setProperty('--tuck-w', Math.max(96, $('#tkIn').offsetWidth + 28) + 'px');
  }
  if (api.onUnder) api.onUnder(on => { S.under = !!on; if (!on) S.peek = false; clearTimeout(S.tuckTimer); if (on) paintTuck(); else S.tuckTimer = setTimeout(paintTuck, 300); });
  function setPanel(p, dir) {
    const prev = island.dataset.panel;
    island.dataset.panel = p;
    if (prev !== p && island.dataset.mode === 'expanded') {
      const ord = [...document.querySelectorAll('.tabs button')].map(b => b.dataset.panel);
      const d = dir || (ord.indexOf(p) >= ord.indexOf(prev) ? 1 : -1);
      const pe = document.querySelector('.panel.' + p);
      if (pe) { pe.style.setProperty('--dx', (d > 0 ? 30 : -30) + 'px'); pe.classList.remove('in'); void pe.offsetWidth; pe.classList.add('in'); }
    }
    document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.panel === p));
    applyGlow();
    syncHooks();
    if (p === 'launcher') openLauncher();
    if (p === 'phone') openPhone();
    if (p === 'settings') openSettings();
    if (p === 'system') openSys();
  }
  let hookApps = false, hookSys = false;
  const FOCUS_PANELS = ['launcher', 'phone', 'settings'];
  function syncHooks() {
    const open = island.dataset.mode === 'expanded';
    const wantApps = open && island.dataset.panel === 'apps';
    if (wantApps !== hookApps) { hookApps = wantApps; api.cmd('appson', wantApps ? 1 : 0); }
    const wantSys = open && island.dataset.panel === 'system';
    if (wantSys !== hookSys) { hookSys = wantSys; api.sysOn(wantSys); } // solo se mide con la pestaña abierta
    if (!open || !FOCUS_PANELS.includes(island.dataset.panel)) releaseFocus();
  }
  function expand() { clearTimeout(S.volTimer); clearTimeout(S.toastTimer); S.toastBusy = false; setMode('expanded'); }
  function collapse() { setMode('compact'); }
  // Encoger tras sacar el ratón: el tiempo es un ajuste; 0 = nunca (se cierra a mano con el atajo)
  function armCollapse() {
    clearTimeout(S.leaveTimer);
    const ms = S.cfg.collapseMs === undefined ? 2000 : S.cfg.collapseMs;
    if (ms > 0) S.leaveTimer = setTimeout(collapse, ms);
  }
  function toggle() { island.dataset.mode === 'expanded' ? collapse() : expand(); }

  island.addEventListener('mouseenter', () => {
    if (tucked()) return;                     // el ratón la atraviesa: de eso se encarga onCursor
    clearTimeout(S.tuckTimer);
    S.hover = true; clearTimeout(S.leaveTimer); api.setIgnoreMouse(false);
    if (S.cfg.expandOn === 'hover' && island.dataset.mode === 'compact') {
      clearTimeout(S.hoverTimer);
      S.hoverTimer = setTimeout(() => { if (S.hover && island.dataset.mode === 'compact') expand(); }, 350);
    }
  });
  island.addEventListener('mouseleave', () => {
    S.hover = false; clearTimeout(S.hoverTimer);
    if (S.peek) { clearTimeout(S.tuckTimer); S.tuckTimer = setTimeout(() => { if (!S.hover) { S.peek = false; paintTuck(); } }, TUCK_MS); }
    if (!anyDrag()) api.setIgnoreMouse(true); // durante un arrastre la ventana sigue recibiendo el ratón
    if (island.dataset.mode === 'expanded' && !anyDrag() && !S.typing) {
      armCollapse();
    }
  });
  island.addEventListener('click', e => {
    if (island.dataset.mode === 'toast') {
      const t = S.curToast;
      if (t && t.action) api.openAction({ action: t.action, url: t.url });
      S.seenAt = Date.now();
      dismissToast(); return;
    }
    if (island.dataset.mode !== 'expanded' && !e.target.closest('.full')) expand();
  });
  api.onToggle(toggle);
  let wheelSend = 0;
  island.addEventListener('wheel', e => {
    if (!S.cfg.wheelVolume || island.dataset.mode === 'expanded') return;
    e.preventDefault();
    S.vol = Math.max(0, Math.min(1, S.vol + (e.deltaY < 0 ? 0.02 : -0.02)));
    if (S.mute && S.vol > 0) { S.mute = false; api.cmd('mute', 0); }
    S.holdUntil = performance.now() + 600; paintVolume();
    const now = performance.now();
    if (now - wheelSend > 40) { wheelSend = now; api.cmd('vol', S.vol.toFixed(3)); }
    flashOverlay('vol');
  }, { passive: false });
  document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => setPanel(b.dataset.panel)));

  /* ---------- cambiar de pestaña deslizando ---------- */
  function stepPanel(d) {
    const t = [...document.querySelectorAll('.tabs button')].filter(b => !b.classList.contains('off') && getComputedStyle(b).display !== 'none').map(b => b.dataset.panel);
    const i = t.indexOf(island.dataset.panel);
    if (i < 0) return false;
    const n = Math.max(0, Math.min(t.length - 1, i + d));
    if (n === i) return false;
    setPanel(t[n], d); return true;
  }
  {
    // rueda sobre la barra de pestañas, o desplazamiento horizontal (touchpad) sobre cualquier panel
    let acc = 0, last = 0, cool = 0;
    island.addEventListener('wheel', e => {
      if (island.dataset.mode !== 'expanded') return;
      const onTabs = !!e.target.closest('.tabs');
      const horiz = Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.5;
      if ((!onTabs && !horiz) || e.target.closest('input, textarea, select')) return;
      e.preventDefault();
      const now = performance.now(), d = horiz ? e.deltaX : e.deltaY;
      if (now - last > 250) acc = 0;
      last = now; acc += d;
      if (Math.abs(acc) >= 40 && now - cool > 300) { cool = now; const s = acc > 0 ? 1 : -1; acc = 0; stepPanel(s); }
    }, { passive: false });
    // arrastrar con el ratón (o el dedo) sobre la barra de pestañas
    const bar = document.querySelector('.tabs');
    let td = null, dragged = false;
    bar.addEventListener('pointerdown', e => { if (e.button === 0) td = { x: e.clientX, last: e.clientX, id: e.pointerId, moved: false }; });
    bar.addEventListener('pointermove', e => {
      if (!td) return;
      if (Math.abs(e.clientX - td.x) > 8) td.moved = true;
      const dx = e.clientX - td.last;
      if (td.moved && Math.abs(dx) >= 44) { stepPanel(dx < 0 ? 1 : -1); td.last = e.clientX; try { bar.setPointerCapture(td.id); } catch {} }
    });
    const endDrag = () => { if (td && td.moved) { dragged = true; setTimeout(() => { dragged = false; }, 60); } td = null; };
    bar.addEventListener('pointerup', endDrag); bar.addEventListener('pointercancel', endDrag);
    bar.addEventListener('click', e => { if (dragged) { e.stopPropagation(); e.preventDefault(); } }, true);
  }

  /* ---------- controles musica ---------- */
  $('#bPlay').addEventListener('click', () => api.cmd('playpause'));
  $('#bNext').addEventListener('click', () => api.cmd('next'));
  $('#bPrev').addEventListener('click', () => api.cmd('prev'));
  $('#bar').addEventListener('click', e => {
    if (!(S.media.dur > 0)) return; // estimada: no se puede saltar
    const r = e.currentTarget.getBoundingClientRect();
    const t = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * S.media.dur;
    S.media.pos = t; S.mediaTs = performance.now();
    api.cmd('seek', t.toFixed(2));
  });

  /* ---------- volumen ---------- */
  function paintOverlay() {
    if (S.overlayKind === 'bright') {
      $('#vFill').style.width = S.bright + '%';
      $('#vPct').textContent = S.bright;
    } else {
      const pct = Math.round(S.vol * 100);
      $('#vFill').style.width = (S.mute ? 0 : pct) + '%';
      $('#vPct').textContent = S.mute ? '–' : pct;
      $('#vIcon').classList.toggle('muted', S.mute || pct === 0);
    }
    island.dataset.kind = S.overlayKind;
  }
  function paintVolume() {
    const pct = Math.round(S.vol * 100);
    (S.live = S.live || {}).sound = S.mute ? 0 : S.vol; if (island.dataset.panel === 'sound') applyGlow();
    $('#sFill').style.width = (S.mute ? 0 : pct) + '%';
    $('#sKnob').style.left = (S.mute ? 0 : pct) + '%';
    $('#aPct').textContent = S.mute ? 'Mute' : pct + '%';
    $('#aMute svg').classList.toggle('muted', S.mute || pct === 0);
    if (S.overlayKind === 'vol') paintOverlay();
    paintTabStates();
  }
  // Iconos de las pestañas que cambian con el estado: sonido silenciado, Wi-Fi apagado y móvil sin conexión (tachados)
  function paintTabStates() {
    const set = (k, off) => { const b = document.querySelector('.tabs button[data-panel="' + k + '"]'); if (b) b.dataset.off = off ? 'true' : 'false'; };
    const wifi = S.radios && S.radios.wifi;
    const L = S.link || {};
    set('sound', !!S.mute);
    set('conn', !!(wifi && wifi.present && !wifi.on));
    set('phone', !(L.paired && L.phone && L.phone.online));
  }
  function flashOverlay(kind) {
    if (kind === 'vol' && S.cfg.showVolume === false) return;
    if (kind === 'bright' && S.cfg.showBright === false) return;
    S.overlayKind = kind; paintOverlay();
    const m = island.dataset.mode;
    if (m === 'compact' && performance.now() > S.noOverlayUntil) setMode('volume');
    else if (m !== 'volume') return;
    clearTimeout(S.volTimer);
    S.volTimer = setTimeout(() => { if (island.dataset.mode === 'volume') collapse(); }, 1600);
  }
  api.onAudio(a => {
    const changed = S.audioSeen && (Math.abs(a.vol - S.vol) > 0.004 || a.mute !== S.mute);
    if (!S.dragging && performance.now() > S.holdUntil) { S.vol = a.vol; S.mute = a.mute; paintVolume(); }
    if (changed) flashOverlay('vol');
    S.audioSeen = true;
  });
  const slider = $('#slider');
  let lastSend = 0;
  function sliderAt(e, force) {
    const r = slider.getBoundingClientRect();
    S.vol = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    if (S.mute && S.vol > 0) { S.mute = false; api.cmd('mute', 0); }
    paintVolume();
    const now = performance.now();
    if (force || now - lastSend > 60) { lastSend = now; api.cmd('vol', S.vol.toFixed(3)); }
  }
  slider.addEventListener('pointerdown', e => { S.dragging = true; slider.classList.add('drag'); slider.setPointerCapture(e.pointerId); sliderAt(e, true); });
  // Al soltar (o si se pierde el ratón fuera de la isla) el arrastre SIEMPRE termina y se queda el último valor
  function afterDrag() {
    if (!island.matches(':hover')) { S.hover = false; api.setIgnoreMouse(true); }
    if (!S.hover) armCollapse();
  }
  // Rueda del ratón sobre una barra: arriba sube, abajo baja (el paso depende de lo fuerte que gires)
  const wheelStep = (e, base) => (e.deltaY < 0 ? 1 : -1) * base * Math.min(Math.max(Math.abs(e.deltaY) / 100, 0.3), 3);
  slider.addEventListener('wheel', e => {
    e.preventDefault();
    S.vol = Math.max(0, Math.min(1, S.vol + wheelStep(e, 0.02)));
    if (S.mute && S.vol > 0) { S.mute = false; api.cmd('mute', 0); }
    S.holdUntil = performance.now() + 1200; paintVolume();
    api.cmd('vol', S.vol.toFixed(3));
  }, { passive: false });
  const anyDrag = () => S.dragging || bDrag || [...rows.values()].some(r => r.drag);
  function endVol(e) {
    if (!S.dragging) return;
    sliderAt(e, true); S.dragging = false; S.holdUntil = performance.now() + 1200; slider.classList.remove('drag');
    afterDrag();
  }
  slider.addEventListener('pointermove', e => { if (!S.dragging) return; if (e.buttons === 0) endVol(e); else sliderAt(e); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => slider.addEventListener(t, endVol));
  $('#aMute').addEventListener('click', () => { S.mute = !S.mute; paintVolume(); api.cmd('mute', S.mute ? 1 : 0); });
  $('#aSound').addEventListener('click', () => api.openSettings('ms-settings:sound'));
  $('#oSound').addEventListener('click', () => api.openSettings('ms-settings:sound'));
  $('#bDisplay').addEventListener('click', () => api.openSettings('ms-settings:display'));
  document.querySelectorAll('.presets [data-b]').forEach(btn => btn.addEventListener('click', () => {
    S.bright = Number(btn.dataset.b); S.bHold = performance.now() + 3000; paintBright(); api.cmd('bright', S.bright);
  }));
  $('#aMixer').addEventListener('click', () => api.openSettings('ms-settings:apps-volume'));

  /* ---------- brillo ---------- */
  function paintBright() {
    (S.live = S.live || {}).bright = S.bright / 100; if (island.dataset.panel === 'bright') applyGlow();
    $('#bFill').style.width = S.bright + '%';
    $('#bKnob').style.left = S.bright + '%';
    $('#bPct').textContent = S.bright + '%';
    if (S.overlayKind === 'bright') paintOverlay();
  }
  function sizeAudio() {
    const n = Math.max(1, Math.min(S.devs.length, 4));
    island.style.setProperty('--out-h', (176 + n * 40) + 'px');
  }
  let bDrag = false, bLast = 0;
  api.onBright(b => {
    S.brightOk = !!b.supported;
    island.dataset.bright = b.supported ? 'on' : 'off';
    if (!b.supported) { if (island.dataset.panel === 'bright') setPanel('music'); return; }
    const external = S.brightSeen && Math.abs(b.value - S.bright) >= 3 && !bDrag && performance.now() > S.bHold;
    if (!bDrag && performance.now() > S.bHold) { S.bright = b.value; paintBright(); }
    if (external) flashOverlay('bright');
    S.brightSeen = true;
  });
  const bs = $('#bslider');
  function bAt(e, force) {
    const r = bs.getBoundingClientRect();
    S.bright = Math.max(5, Math.min(100, Math.round((e.clientX - r.left) / r.width * 100)));
    paintBright();
    const now = performance.now();
    if (force || now - bLast > 70) { bLast = now; api.cmd('bright', S.bright); }
  }
  bs.addEventListener('pointerdown', e => { bDrag = true; bs.classList.add('drag'); bs.setPointerCapture(e.pointerId); bAt(e, true); });
  function endBright(e) {
    if (!bDrag) return;
    bAt(e, true); bDrag = false; S.bHold = performance.now() + 3000; bs.classList.remove('drag');
    afterDrag();
  }
  bs.addEventListener('wheel', e => {
    e.preventDefault();
    S.bright = Math.max(5, Math.min(100, Math.round(S.bright + wheelStep(e, 5))));
    S.bHold = performance.now() + 3000; paintBright();
    api.cmd('bright', S.bright);
  }, { passive: false });
  bs.addEventListener('pointermove', e => { if (!bDrag) return; if (e.buttons === 0) endBright(e); else bAt(e); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => bs.addEventListener(t, endBright));
  // por si el botón se suelta fuera de la ventana de la isla
  window.addEventListener('pointerup', e => { endVol(e); endBright(e); rows.forEach(r => r.end && r.end(e)); });
  window.addEventListener('blur', e => { endVol(e); endBright(e); rows.forEach(r => r.end && r.end(e)); });

  /* ---------- salida de audio ---------- */
  function renderDevs() {
    const box = $('#devs');
    box.textContent = '';
    for (const d of S.devs) {
      const b = document.createElement('button');
      const sp = document.createElement('span');
      sp.textContent = d.name;
      b.appendChild(sp);
      if (d.id === S.curDev) b.classList.add('on');
      b.addEventListener('click', () => {
        S.curDev = d.id; S.noOverlayUntil = performance.now() + 2500; renderDevs();
        api.cmd('device', d.id);
      });
      box.appendChild(b);
    }
    sizeAudio();
  }
  api.onDevices(d => {
    const prev = S.curDev;
    S.devs = (Array.isArray(d.list) ? d.list.flat(3) : []).filter(x => x && x.id && x.name);
    S.curDev = d.current;
    renderDevs();
    if (prev && prev !== d.current) {
      S.noOverlayUntil = performance.now() + 2500;
      const dev = S.devs.find(x => x.id === d.current);
      if (dev && S.cfg.toastAudio !== false) toast({ title: 'Salida de audio', text: dev.name, icon: '🔊', builtin: true });
    }
  });

  /* ---------- avisos ---------- */
  function toast(t) {
    if (S.toasts.length >= 5) S.toasts.shift();
    if (!t.first) { S.toasts.push(t); return; }
    // de seguridad (control desde el móvil): pasa delante; el que se estaba viendo vuelve después
    const cur = island.dataset.mode === 'toast' ? S.curToast : null;
    S.toasts.unshift(t); if (cur && !cur.first) S.toasts.splice(1, 0, cur);
    if (cur) dismissToast();
  }
  api.onToast(toast);
  api.onConfig(c => { S.cfg = Object.assign(S.cfg, c); applyTheme(c); if (ST) { Object.assign(ST, c); renderSettings(); } });
  /* ---------- Conexiones: Wi-Fi y Bluetooth ---------- */
  const RADIOS = [['wifi', 'tileWifi', 'wifiBtn', 'wifiSub', 'showWifi'], ['bt', 'tileBt', 'btBtn', 'btSub', 'showBt']];
  S.radios = null; S.rHold = { wifi: 0, bt: 0 };
  function radioText(kind, r) {
    if (!r) return 'Comprobando…';
    if (!r.present) return 'No disponible';
    if (kind === 'wifi') return r.on ? (r.name || 'Sin conexión') : 'Apagado';
    return r.on ? 'Activado' : 'Apagado';
  }
  function paintConn() {
    let shown = 0;
    for (const [kind, tid, bid, sid, flag] of RADIOS) {
      const r = S.radios && S.radios[kind], tile = $('#' + tid);
      const vis = S.cfg[flag] !== false;
      tile.hidden = !vis; if (vis) shown++;
      tile.classList.toggle('on', !!(r && r.present && r.on));
      tile.classList.toggle('na', !!(r && !r.present));
      $('#' + bid).setAttribute('aria-pressed', String(!!(r && r.on)));
      $('#' + sid).textContent = radioText(kind, r);
    }
    island.dataset.conn = shown ? 'some' : 'none';
  }
  function toggleRadio(kind) {
    const r = S.radios && S.radios[kind]; if (!r || !r.present) return;
    r.on = !r.on; S.rHold[kind] = performance.now() + 4000;
    if (kind === 'wifi' && !r.on) r.name = '';
    paintConn(); api.cmd(kind, r.on ? 1 : 0);
  }
  api.onRadios(m => {
    const next = { wifi: m.wifi, bt: m.bt };
    for (const k of ['wifi', 'bt']) if (S.radios && performance.now() < S.rHold[k] && S.radios[k] && next[k] && next[k].present === S.radios[k].present && next[k].on !== S.radios[k].on) next[k] = S.radios[k];
    S.radios = next; paintConn(); paintTabStates();
  });
  RADIOS.forEach(([kind, , bid, , flag]) => {
    $('#' + bid).addEventListener('click', () => toggleRadio(kind));
    $('#' + bid).parentElement.querySelector('.tile-hide').addEventListener('click', () => save({ [flag]: false }));
  });
  $('#cWifiSet').addEventListener('click', () => api.openSettings('ms-settings:network-wifi'));
  $('#cBtSet').addEventListener('click', () => api.openSettings('ms-settings:bluetooth'));
  paintConn();

  function dismissToast() {
    clearTimeout(S.toastTimer);
    island.dataset.actionable = 'false';
    if (island.dataset.mode === 'toast') collapse();
    setTimeout(() => { S.toastBusy = false; }, 450);
  }
  function pumpToasts() {
    if (S.toastBusy || !S.toasts.length || island.dataset.mode !== 'compact') return;
    const t = S.toasts.shift();
    S.toastBusy = true;
    S.curToast = t;
    island.dataset.actionable = String(!!t.action);
    $('#tTitle').textContent = t.title || '';
    $('#tText').textContent = t.text || '';
    const ti = $('#tIco'); ti.textContent = ''; ti.classList.toggle('img', !!(t.img && /^data:image\/png;base64,/.test(t.img)));
    if (ti.classList.contains('img')) { const im = document.createElement('img'); im.alt = ''; im.src = t.img; ti.append(im); } else ti.textContent = t.icon || '🔔';
    setMode('toast');
    // ms: 0 = hasta hacer clic; sin valor = el predeterminado del menú
    let ms = t.ms !== undefined ? t.ms : S.cfg.toastMs;
    if (ms === 0 && t.builtin) ms = 6000; // los avisos propios nunca se quedan fijos
    if (ms > 0) S.toastTimer = setTimeout(dismissToast, ms);
  }

  /* ---------- mezclador por aplicación ---------- */
  const SPEAKER = '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path class="wave" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/><path class="slash" d="M3 3l18 18"/></svg>';
  const rows = new Map();
  function paintRow(r, a) {
    r.row.classList.toggle('muted-row', a.mute || a.vol === 0);
    r.fill.style.width = (a.mute ? 0 : Math.round(a.vol * 100)) + '%';
    r.knob.style.left = (a.mute ? 0 : Math.round(a.vol * 100)) + '%';
    r.pct.textContent = a.mute ? '–' : Math.round(a.vol * 100) + '%';
    r.mute.firstChild.classList.toggle('muted', a.mute || a.vol === 0);
  }
  // Nombres más claros para los programas habituales (el resto: el nombre del proceso con mayúscula)
  const APP_NAMES = { chrome: 'Google Chrome', msedge: 'Microsoft Edge', firefox: 'Firefox', brave: 'Brave', opera: 'Opera', explorer: 'Explorador de Windows',
    spotify: 'Spotify', steam: 'Steam', steamwebhelper: 'Steam', discord: 'Discord', vlc: 'VLC', teams: 'Teams', whatsapp: 'WhatsApp', telegram: 'Telegram', zoom: 'Zoom', obs64: 'OBS Studio' };
  const niceName = n => APP_NAMES[String(n).toLowerCase()] || (n.charAt(0).toUpperCase() + n.slice(1));
  function makeRow(a) {
    const row = document.createElement('div'); row.className = 'app-row';
    const ico = document.createElement('div'); ico.className = 'app-ico'; ico.textContent = (a.name || '?').charAt(0);
    const name = document.createElement('div'); name.className = 'app-name'; name.textContent = niceName(a.name);
    const sl = document.createElement('div'); sl.className = 'slider';
    const fill = document.createElement('b'); const knob = document.createElement('i'); sl.append(fill, knob);
    const pct = document.createElement('span'); pct.className = 'app-pct';
    const mute = document.createElement('button'); mute.className = 'app-mute'; mute.setAttribute('aria-label', 'Silenciar ' + a.name); mute.innerHTML = SPEAKER;
    const hide = document.createElement('button'); hide.className = 'app-hide'; hide.textContent = '✕'; hide.title = 'Ocultar esta app'; hide.setAttribute('aria-label', 'Ocultar ' + a.name);
    hide.addEventListener('click', () => hideApp(a.name));
    row.append(ico, name, sl, pct, mute, hide);
    const r = { row, ico, iconKey: '', fill, knob, pct, mute, name: a.name, state: { vol: a.vol, mute: a.mute }, drag: false, last: 0 };
    const at = (e, force) => {
      const b = sl.getBoundingClientRect();
      const v = Math.max(0, Math.min(1, (e.clientX - b.left) / b.width));
      r.state = { vol: v, mute: false };
      S.appHold[a.name] = performance.now() + 1500;
      paintRow(r, r.state);
      const now = performance.now();
      if (force || now - r.last > 80) { r.last = now; api.cmd('appvol', v.toFixed(3) + ' ' + a.name); }
    };
    sl.addEventListener('pointerdown', e => { r.drag = true; sl.classList.add('drag'); sl.setPointerCapture(e.pointerId); at(e, true); });
    const endApp = e => { if (!r.drag) return; at(e, true); r.drag = false; sl.classList.remove('drag'); S.appHold[a.name] = performance.now() + 1500; afterDrag(); };
    r.end = endApp;
    sl.addEventListener('wheel', e => {
      e.preventDefault();
      const v = Math.max(0, Math.min(1, r.state.vol + wheelStep(e, 0.05)));
      r.state = { vol: v, mute: false };
      S.appHold[a.name] = performance.now() + 1500;
      paintRow(r, r.state);
      api.cmd('appvol', v.toFixed(3) + ' ' + a.name);
    }, { passive: false });
    sl.addEventListener('pointermove', e => { if (!r.drag) return; if (e.buttons === 0) endApp(e); else at(e); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => sl.addEventListener(t, endApp));
    mute.addEventListener('click', () => {
      r.state = { vol: r.state.vol, mute: !r.state.mute };
      S.appHold[a.name] = performance.now() + 1500;
      paintRow(r, r.state);
      api.cmd('appmute', (r.state.mute ? 1 : 0) + ' ' + a.name);
    });
    paintRow(r, a);
    return r;
  }
  // Icono real del programa (si está activado y Windows lo da); si no, la inicial
  const iconCacheR = new Map();
  function setRowIcon(r, a) {
    const want = S.cfg.appsIcons !== false && a.path ? a.path : '';
    if (r.iconKey === want) return;
    r.iconKey = want; r.ico.classList.remove('has'); r.ico.textContent = (a.name || '?').charAt(0);
    if (!want) return;
    const put = u => { if (!u || r.iconKey !== want) return; const img = document.createElement('img'); img.alt = ''; img.src = u; r.ico.textContent = ''; r.ico.append(img); r.ico.classList.add('has'); };
    if (iconCacheR.has(want)) put(iconCacheR.get(want));
    else api.icon(want).then(u => { if (u) iconCacheR.set(want, u); put(u); }).catch(() => {});
  }
  function hideApp(name) {
    const patch = { appsHidden: [...new Set([...(S.cfg.appsHidden || []), name])] };
    S.cfg.appsHidden = patch.appsHidden; renderApps();
    if (ST) save(patch); else api.settingsSet(patch);
  }
  function renderApps() {
    const hid = new Set(S.cfg.appsHidden || []);
    const list = (S.appsRaw || []).filter(a => !hid.has(a.name) && (S.cfg.appsOnlyActive !== true || a.active));
    S.apps = list;
    const box = $('#appsList');
    const names = new Set(list.map(a => a.name));
    for (const [n, r] of rows) if (!names.has(n)) { r.row.remove(); rows.delete(n); }
    list.forEach((a, idx) => {
      let r = rows.get(a.name);
      if (!r) { r = makeRow(a); rows.set(a.name, r); }
      if (!r.drag && performance.now() > (S.appHold[a.name] || 0)) { r.state = { vol: a.vol, mute: a.mute }; paintRow(r, r.state); }
      setRowIcon(r, a);
      // Solo se mueve la fila si cambia su sitio: reinsertar el elemento que se está arrastrando le quita el ratón y corta el arrastre
      if (box.children[idx] !== r.row) box.insertBefore(r.row, box.children[idx] || null);
    });
    $('#appsEmpty').style.display = list.length ? 'none' : '';
    const n = Math.min(Math.max(list.length, 1), 5);
    island.style.setProperty('--apps-h', (118 + (list.length ? n * 46 : 70)) + 'px');
  }
  api.onApps(msg => {
    S.appsRaw = (Array.isArray(msg.list) ? msg.list.flat(3) : []).filter(x => x && x.name);
    renderApps();
  });

  /* ---------- lanzador ---------- */
  const lSearch = $('#lSearch'), lGrid = $('#lGrid'), lRes = $('#lResults'), lHint = $('#lHint');
  // Campo de texto dentro de la isla: la ventana no coge el foco por defecto, así que al pulsar se lo damos
  // (mismo método que el campo del tema de ntfy, que sí funciona) y luego se enfoca el campo.
  function wireText(inp) {
    inp.addEventListener('mousedown', () => {
      if (S.typing && document.activeElement === inp) return;
      S.typing = true; api.setFocusable(true); setTimeout(() => inp.focus(), 80);
    });
    inp.addEventListener('focus', () => { S.typing = true; api.setFocusable(true); });
    inp.addEventListener('blur', () => releaseFocus());
    inp.addEventListener('keydown', e => e.stopPropagation());
  }
  function releaseFocus() {
    if (S.typing) { S.typing = false; api.setFocusable(false); if (S.repaintSettings) setTimeout(() => { if (island.dataset.panel === 'settings') renderSettings(); }, 0); }
    const ae = document.activeElement;
    if (ae && (ae.tagName === 'INPUT' || ae.classList.contains('keybtn'))) ae.blur();
  }
  function tile(label, content, onClick, onContext, extraClass) {
    const t = document.createElement('button'); t.className = 'tile' + (extraClass ? ' ' + extraClass : '');
    t.append(content);
    const sp = document.createElement('span'); sp.textContent = label; t.append(sp);
    t.title = label;
    t.addEventListener('click', onClick);
    if (onContext) t.addEventListener('contextmenu', e => { e.preventDefault(); onContext(); });
    return t;
  }
  function placeholder(txt) { const d = document.createElement('div'); d.className = 'ph'; d.textContent = txt; return d; }
  function renderFav() {
    lGrid.textContent = '';
    for (const f of S.fav) {
      let c;
      if (f.icon) { c = document.createElement('img'); c.src = f.icon; c.alt = ''; } else c = placeholder(f.name.charAt(0).toUpperCase());
      lGrid.append(tile(f.name, c, () => launch(f.path), async () => { S.fav = await api.launcherRemove(f.path); renderFav(); }));
    }
    lGrid.append(tile('Añadir app', placeholder('+'), async () => { const r = await api.launcherAdd('file'); if (r) { S.fav = r; renderFav(); } }, null, 'add'));
    lGrid.append(tile('Añadir carpeta', placeholder('📁'), async () => { const r = await api.launcherAdd('folder'); if (r) { S.fav = r; renderFav(); } }, null, 'add'));
    island.style.setProperty('--launch-h', (S.fav.length + 2 > 6 ? 360 : 292) + 'px');
  }
  function launch(path) { api.launch(path); lSearch.value = ''; showResults([]); releaseFocus(); collapse(); }
  function showResults(list) {
    S.results = list; S.sel = 0;
    const searching = lSearch.value.trim() !== '';
    lGrid.hidden = searching; lRes.hidden = !searching;
    lHint.textContent = searching ? (list.length ? 'Enter abre la primera · ↑ ↓ para elegir' : 'Sin resultados') : 'Clic derecho en un favorito para quitarlo.';
    lRes.textContent = '';
    list.forEach((it, i) => {
      const b = document.createElement('button'); if (i === 0) b.className = 'sel';
      const img = document.createElement('img'); img.alt = ''; const sp = document.createElement('span'); sp.textContent = it.name;
      b.append(img, sp); b.addEventListener('click', () => launch(it.path));
      lRes.append(b);
      api.icon(it.path).then(u => { if (u) img.src = u; });
    });
    island.style.setProperty('--launch-h', (searching ? 196 + Math.min(list.length, 5) * 36 : (S.fav.length + 2 > 6 ? 360 : 292)) + 'px');
  }
  function select(delta) {
    if (!S.results.length) return;
    S.sel = (S.sel + delta + S.results.length) % S.results.length;
    [...lRes.children].forEach((c, i) => c.classList.toggle('sel', i === S.sel));
  }
  let searchSeq = 0;
  lSearch.addEventListener('input', async () => {
    const q = lSearch.value, my = ++searchSeq;
    if (!q.trim()) { showResults([]); return; }
    const r = await api.launcherSearch(q);
    if (my === searchSeq) showResults(r);
  });
  lSearch.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); select(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); select(-1); }
    else if (e.key === 'Enter') { const it = S.results[S.sel]; if (it) launch(it.path); }
    else if (e.key === 'Escape') { if (lSearch.value) { lSearch.value = ''; showResults([]); } else { releaseFocus(); collapse(); } }
  });
  function focusSearch() {
    S.typing = true; api.setFocusable(true);
    setTimeout(() => lSearch.focus(), 80);
  }
  lSearch.addEventListener('mousedown', () => { if (!S.typing) focusSearch(); });
  lSearch.addEventListener('blur', () => {
    if (!S.typing) return;
    S.typing = false; api.setFocusable(false);
    if (!S.hover && island.dataset.mode === 'expanded') { armCollapse(); }
  });
  async function openLauncher() {
    S.fav = await api.launcherGet(); renderFav(); showResults([]);
    lSearch.value = ''; focusSearch();
  }

  /* ---------- móvil (ntfy) ---------- */
  const pTopic = $('#pTopic'), pMsg = $('#pMsg');
  const P = { topic: '', whatsapp: 'web' };
  const PMSG_DEFAULT = 'Al tocar un aviso de WhatsApp se abre WhatsApp. Guía de MacroDroid en el LEEME.';
  let pMsgTimer = 0;
  function say(t) { pMsg.textContent = t; clearTimeout(pMsgTimer); pMsgTimer = setTimeout(() => { pMsg.textContent = PMSG_DEFAULT; }, 5000); }
  function paintPhoneStatus(c) {
    $('#pDot').classList.toggle('on', !!c);
    $('#pState').textContent = c ? 'Conectado: esperando avisos del móvil' : 'Sin conexión con ntfy';
  }
  function paintPhone(d) {
    if (!d) return;
    P.topic = d.topic || ''; P.whatsapp = d.whatsapp || 'web';
    if (document.activeElement !== pTopic) pTopic.value = P.topic;
    $('#pWaMode').textContent = 'WhatsApp: ' + (P.whatsapp === 'app' ? 'App' : 'Web');
    if (d.connected !== undefined) paintPhoneStatus(d.connected);
  }
  function linkText(L) {
    if (!L || !L.paired) return 'Boya Móvil: sin vincular';
    if (L.error === 'port') return 'Boya Móvil: el puerto ' + L.port + ' está ocupado';
    if (!L.listening) return 'Boya Móvil: iniciando…';
    if (!L.lastSeen) return 'Boya Móvil: vinculado, esperando avisos';
    const m = Math.floor((Date.now() - L.lastSeen) / 60000);
    return 'Boya Móvil: último aviso ' + (m < 1 ? 'hace un momento' : m < 60 ? 'hace ' + m + ' min' : 'hace ' + Math.floor(m / 60) + ' h');
  }
  function paintLink(L) {
    S.link = L || S.link || {};
    (S.live = S.live || {}).phone = S.link.paired && S.link.phone && S.link.phone.online && Number.isFinite(S.link.phone.bat) ? S.link.phone.bat / 100 : null; if (island.dataset.panel === 'phone') applyGlow();
    $('#pLDot').classList.toggle('on', !!(S.link.paired && S.link.listening));
    $('#pLState').textContent = linkText(S.link);
    $('#pLBtn').textContent = S.link.paired ? 'Ver QR…' : 'Vincular…';
    if (S.qr && S.link.lastSeen > S.qrAt) { S.qr = null; sayS('Móvil vinculado.'); if (ST) renderSettings(); }
    paintBoya(S.link);
    paintTabStates();
  }

  /* ---------- Compartiendo la pantalla con el móvil ---------- */
  function paintShare(s) {
    const was = !!S.share; S.share = s || null;
    const box = $('#pbShare'); box.hidden = !s; island.dataset.share = s ? 'on' : 'off';
    const ctl = s && s.ctl ? 'on' : 'off'; if (was !== !!s || island.dataset.ctl !== ctl) { island.dataset.ctl = ctl; tick(); }
    if (!s) return;
    const min = Math.floor((Date.now() - s.since) / 60000), set = (id, t) => { const e = $(id); if (e.dataset.es !== t) { e.dataset.es = t; e.textContent = t; e.title = t; i18n(e); } };
    set('#cShareT', s.ctl ? (s.ctlPaused ? 'En pausa: usas tú el PC' : 'Controlando desde el móvil') : 'Compartiendo pantalla');
    set('#shTitle', s.ctl ? (s.ctlPaused ? 'En pausa: estás usando tú el PC' : 'Controlando desde el móvil') : 'Compartiendo la pantalla');
    $('#shCtl').hidden = !s.ctl;
    set('#shWho', [s.peer || 'Móvil', s.mon, min < 1 ? 'desde ahora' : 'desde hace ' + (min < 60 ? min + ' min' : Math.floor(min / 60) + ' h ' + (min % 60) + ' min')].join(' · '));
    const gpu = (s.gpu || (s.enc === 'nvenc' ? 'NVIDIA' : s.enc === 'amf' ? 'AMD' : '')).replace(/\((TM|R)\)/gi, '').replace(/\s+Laptop GPU$/i, '').replace(/\s+/g, ' ').trim();
    const late = Date.now() - s.since > 15000;
    set('#shGpu', gpu || (s.hw === 'sw' ? 'El procesador' : s.hw === 'hw' ? 'Por hardware' : 'Sin datos'));
    set('#shGpuN', gpu ? 'Codificador al ' + (s.util === null ? 0 : s.util) + ' %' : s.hw === 'sw' ? 'Sin gráfica: gasta más' : late ? 'Windows no dice cuál' : 'Midiendo…');
    const T = s.times || {}, ms = v => (v === undefined ? '–' : String(v).replace('.', ','));
    const info = s.slow ? 'Capturador rápido no disponible · ' + s.slow
      : T.cap_pres !== undefined ? 'Pantalla ' + T.cap_pres + '/s · ' + T.conv + ' · ms: esperar ' + ms(T.cap_acq) + ' · procesar ' + ms(T.cap_down) + ' · gráfica ' + ms(T.gpu_map) + ' · copiar ' + ms(T.gpu_copy) + ' · codificar ' + ms(T.enc_ms) + ' (esperando ' + ms(T.enc_wait) + ')' + (T.why ? ' · fast: ' + T.why : '') : '';
    $('#shWhy').hidden = !info; if (info) set('#shWhy', info);
    set('#shFps', s.fps + ' FPS');
    set('#shFpsN', s.fps <= 2 ? 'Pantalla quieta' : s.ph && s.ph.fps !== null ? 'móvil: ' + s.ph.fps + ' de ' + s.want : 'pedidos: ' + s.want);
    set('#shVid', s.w + ' × ' + s.h);
    set('#shVidN', String(s.mbps).replace('.', ',') + ' Mbps');
  }
  $('#shCtl').addEventListener('click', () => { api.controlStop(); });
  $('#shStop').addEventListener('click', () => { api.shareStop(); });
  api.onShare(paintShare);
  api.shareGet().then(s => { if (s && s.since) paintShare(s); }).catch(() => {});

  /* ---------- Boya Móvil conectado: batería, sonar, enviar texto, avisos recientes ---------- */
  const pBoya = $('#pBoya'), pNtfy = $('#pNtfy'), pbMsg = $('#pbMsg'), pbText = $('#pbText'), pbList = $('#pbList');
  const pbRing = $('#pbRing'), pbSend = $('#pbSend');
  let pbMsgTimer = 0;
  function pbSay(t) { pbMsg.textContent = t; i18n(pbMsg); clearTimeout(pbMsgTimer); pbMsgTimer = setTimeout(() => { pbMsg.textContent = ''; }, 5000); }
  async function pbCmd(c) {
    let r; try { r = await api.phoneCmd(c); } catch { r = { ok: false, error: 'invalid' }; }
    if (!r || !r.ok) pbSay(r && r.error === 'offline' ? 'El móvil no está conectado ahora.' : r && r.error === 'gone' ? 'Ese aviso ya no está.' : 'No se pudo enviar la orden.');
    return !!(r && r.ok);
  }
  function paintBoya(L) {
    L = L || {};
    const paired = !!L.paired, ph = L.phone || {}, on = paired && !!ph.online;
    pBoya.hidden = !paired;
    pNtfy.hidden = paired && !S.showNtfy;
    $('#pbNtfy').textContent = S.showNtfy ? 'Ocultar ntfy' : 'Mostrar ntfy'; i18n($('#pbNtfy'));
    if (!paired) return;
    const bat = $('#pbBat');
    if (!on) { bat.textContent = 'Esperando a Boya Móvil 1.1 o superior…'; bat.classList.remove('low'); }
    else {
      bat.textContent = 'Móvil: ' + (ph.bat >= 0 ? ph.bat + ' %' : '–') + (ph.chg ? ' ⚡' : '');
      bat.classList.toggle('low', ph.bat >= 0 && ph.bat <= 15 && !ph.chg);
    }
    i18n(bat);
    pbRing.textContent = ph.ring ? 'Parar sonido' : 'Hacer sonar'; i18n(pbRing);
    pbRing.disabled = !on; $('#pbScreen').disabled = !on;
    pbSend.disabled = !on || !pbText.value.trim();
    paintFile(L); paintIn(L);
    const sh = L.shared;
    $('#pbShared').hidden = !sh;
    if (sh) { $('#pbSharedTxt').textContent = '📥 ' + sh.text.replace(/\s+/g, ' '); $('#pbSharedTxt').title = sh.text; $('#pbOpen').hidden = !sh.url; }
    if (S.typing && pbList.contains(document.activeElement)) return;   // no se repinta mientras escribes una respuesta
    pbList.textContent = '';
    for (const rcv of (L.recent || []).slice(0, 6)) {
      const row = el('div', 'pb-item');
      const full = (rcv.app ? rcv.app + ': ' : '') + (rcv.title ? rcv.title + ' – ' : '') + rcv.text;
      const t = el('span', 't', full); t.title = full;
      const ic = el('span', 'pb-ico', rcv.img ? '' : (rcv.icon || '📱'));
      if (rcv.img && /^data:image\/png;base64,/.test(rcv.img)) { const im = document.createElement('img'); im.alt = ''; im.src = rcv.img; ic.append(im); }
      row.append(ic, t);
      if (rcv.reply && !rcv.replied) {
        const b = el('button', '', '↩'); b.title = 'Responder'; b.setAttribute('aria-label', 'Responder');
        b.addEventListener('click', () => { S.replyNid = S.replyNid === rcv.nid ? null : rcv.nid; paintBoya(S.link); });
        row.append(b);
      }
      const x = el('button', '', '✕'); x.title = 'Descartar en el móvil'; x.setAttribute('aria-label', 'Descartar');
      x.addEventListener('click', async () => { await pbCmd({ c: 'dismiss', nid: rcv.nid }); });
      row.append(x);
      pbList.append(row);
      if (S.replyNid === rcv.nid) {
        const rr = el('div', 'pb-reply'), inp = el('input', 'l-search');
        inp.type = 'text'; inp.maxLength = 500; inp.placeholder = 'Tu respuesta…'; inp.spellcheck = false; inp.autocomplete = 'off';
        wireText(inp);
        const go = el('button', 'p-btn', 'Enviar');
        const send = async () => {
          const v = inp.value.trim(); if (!v) return;
          if (await pbCmd({ c: 'reply', nid: rcv.nid, text: v })) { S.replyNid = null; pbSay('Respuesta enviada.'); releaseFocus(); paintBoya(S.link); }
        };
        go.addEventListener('click', send);
        inp.addEventListener('keydown', e => { if (e.key === 'Enter') send(); if (e.key === 'Escape') { S.replyNid = null; releaseFocus(); paintBoya(S.link); } });
        rr.append(inp, go); pbList.append(rr); i18n(rr);
        S.typing = true; api.setFocusable(true); setTimeout(() => inp.focus(), 80);
      }
    }
    i18n(pbList);
  }
  wireText(pbText);
  pbText.addEventListener('input', () => { pbSend.disabled = !((S.link && S.link.phone && S.link.phone.online)) || !pbText.value.trim(); });
  const pbDoSend = async () => {
    const v = pbText.value.trim(); if (!v) return;
    if (await pbCmd({ c: 'text', text: v })) { pbText.value = ''; pbSend.disabled = true; pbSay('Enviado al móvil.'); }
  };
  pbSend.addEventListener('click', pbDoSend);
  pbText.addEventListener('keydown', e => { if (e.key === 'Enter') pbDoSend(); });
  const pbFile = $('#pbFile'), pbFileBar = $('#pbFileBar'), pbFileTxt = $('#pbFileTxt'), pbFileFill = $('#pbFileFill');
  const fmtSize = n => n >= 1073741824 ? (n / 1073741824).toFixed(1) + ' GB' : n >= 1048576 ? (n / 1048576).toFixed(n >= 1.04e8 ? 0 : 1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  function paintFile(L) {
    const f = L && L.file, on = !!(L && L.paired && L.phone && L.phone.online), busy = !!f && (f.state === 'wait' || f.state === 'going');
    pbFile.disabled = !on || busy;
    pbFileBar.hidden = !f;
    if (!f) return;
    const pct = f.state === 'done' ? 100 : f.size ? Math.min(100, Math.floor(f.got * 100 / f.size)) : 0;
    pbFileTxt.textContent = f.state === 'wait' ? 'Esperando a que aceptes en el móvil: ' + f.name + ' (' + fmtSize(f.size) + ')'
      : f.state === 'going' ? f.name + ' · ' + pct + ' %'
      : f.state === 'done' ? 'Enviado: ' + f.name : 'No se completó: ' + f.name;
    pbFileFill.style.width = pct + '%';
    $('#pbFileX').hidden = !busy;
  }
  const pbInBar = $('#pbInBar'), pbInTxt = $('#pbInTxt'), pbInFill = $('#pbInFill'), pbInShow = $('#pbInShow');
  function paintIn(L) {
    const f = L && L.fileIn; pbInBar.hidden = !f; if (!f) return;
    const pct = f.state === 'done' ? 100 : f.size ? Math.min(100, Math.floor(f.got * 100 / f.size)) : 0;
    pbInTxt.textContent = f.state === 'going' ? 'Recibiendo del móvil: ' + f.name + ' · ' + pct + ' %' : f.state === 'done' ? 'Recibido: ' + f.name + ' (' + fmtSize(f.size) + ')' : 'No se completó: ' + f.name;
    pbInFill.style.width = pct + '%'; pbInShow.hidden = f.state !== 'done';
  }
  pbInShow.addEventListener('click', () => api.phoneFileShow());
  pbFile.addEventListener('click', async () => {
    let r; try { r = await api.phoneFile(); } catch { r = { ok: false, error: 'invalid' }; }
    if (r && !r.ok && r.error !== 'cancel') pbSay(r.error === 'offline' ? 'El móvil no está conectado ahora.' : r.error === 'big' ? 'Máximo 5 GB.' : r.error === 'busy' ? 'Ya hay un envío en curso.' : r.error === 'empty' ? 'El archivo está vacío.' : 'No se pudo enviar el archivo.');
  });
  $('#pbFileX').addEventListener('click', () => api.phoneFileCancel());
  $('#pbScreen').addEventListener('click', async () => {
    let r; try { r = await api.phoneCmd({ c: 'screen' }); } catch { r = { ok: false }; }
    pbSay(r && r.ok ? (r.open ? '' : 'Petición enviada: acéptala en el móvil.') : r && r.error === 'offline' ? 'El móvil no está conectado ahora.' : r && r.error === 'off' ? 'Está desactivado en Ajustes → Pantalla y control.' : 'No se pudo enviar la orden.');
  });
  pbRing.addEventListener('click', () => pbCmd({ c: 'ring', on: !((S.link && S.link.phone) || {}).ring }));
  $('#pbCopy').addEventListener('click', async () => { if (await api.sharedCopy()) pbSay('Copiado.'); });
  $('#pbOpen').addEventListener('click', () => { api.sharedOpen(); });
  $('#pbNtfy').addEventListener('click', () => { S.showNtfy = !S.showNtfy; paintBoya(S.link); });
  if (api.onPant) { api.onPant(p => { S.pant = p; if (ST && island.dataset.panel === 'settings') renderSettings(); }); api.pantGet().then(p => { S.pant = p; }).catch(() => {}); }
  api.onLinkStatus(L => { paintLink(L); if (ST && island.dataset.panel === 'settings') renderSettings(); });
  api.linkGet().then(paintLink).catch(() => {});
  $('#pLBtn').addEventListener('click', () => { S.focusLink = true; setPanel('settings'); });
  async function openPhone() { paintPhone(await api.phoneGet()); paintLink(await api.linkGet()); }
  api.onPhoneStatus(s => paintPhoneStatus(s.connected));
  pTopic.addEventListener('mousedown', () => {
    if (S.typing) return;
    S.typing = true; api.setFocusable(true); setTimeout(() => pTopic.focus(), 80);
  });
  pTopic.addEventListener('keydown', e => { if (e.key === 'Enter') pTopic.blur(); if (e.key === 'Escape') { pTopic.value = P.topic; pTopic.blur(); } });
  pTopic.addEventListener('blur', async () => {
    if (S.typing) {
      S.typing = false; api.setFocusable(false);
      if (!S.hover && island.dataset.mode === 'expanded') { armCollapse(); }
    }
    const v = pTopic.value.trim();
    if (v && v !== P.topic) {
      const r = await api.phoneSet({ topic: v });
      if (r && r.error) { say(r.error); pTopic.value = P.topic; } else { paintPhone(r); say('Tema guardado. Pon el mismo en la app ntfy del móvil.'); }
    } else pTopic.value = P.topic;
  });
  $('#pCopy').addEventListener('click', () => { api.copy(P.topic); say('Tema copiado al portapapeles.'); });
  $('#pNew').addEventListener('click', async () => { const r = await api.phoneNew(); paintPhone(await api.phoneGet()); say('Tema nuevo. Cámbialo también en la app ntfy del móvil.'); });
  $('#pTest').addEventListener('click', async () => { say('Enviando prueba…'); const ok = await api.phoneTest(); say(ok ? 'Prueba enviada: debería salir como aviso en unos segundos.' : 'No se pudo enviar. ¿Hay internet?'); });
  $('#pWa').addEventListener('click', () => api.openAction({ action: 'whatsapp' }));
  $('#pWaMode').addEventListener('click', async () => { paintPhone(await api.phoneSet({ whatsapp: P.whatsapp === 'app' ? 'web' : 'app' })); });

  /* ---------- equipo (CPU, memoria, batería, red) ---------- */
  let batP = null;
  function initBattery() {
    if (!batP) batP = (async () => {
      try {
        if (!(await api.hasBattery())) return null; // un PC de sobremesa no tiene batería
        return await navigator.getBattery();
      } catch { return null; }
    })();
    return batP;
  }
  const fmtUp = sec => {
    const m = Math.floor(sec / 60), h = Math.floor(m / 60), d = Math.floor(h / 24);
    return d ? `${d} d ${h % 24} h` : h ? `${h} h ${m % 60} min` : `${m} min`;
  };
  // Rejilla de hasta 4 columnas: Internet ocupa lo que quede de su fila, y la isla mide lo que mida el contenido.
  const fitSys = () => {
    const n = document.querySelectorAll('.sys-grid .sys-card:not(.wide):not([hidden])').length, cols = Math.max(2, Math.min(4, n)), free = (cols - n % cols) % cols;
    $('.sys-grid').style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
    $('.sys-card.wide').style.gridColumn = 'span ' + (free || cols);
    const h = $('.panel.system').offsetHeight;   // 0 si no está a la vista
    if (h) island.style.setProperty('--sys-h', Math.round(h + 84) + 'px');
  };
  // Qué tarjetas tiene este PC: se recuerda, para que al abrir ya estén en su sitio aunque los datos tarden un poco
  let hwHas = { gpu: true, temp: true }, hwWait = 0;
  try { hwHas = { ...hwHas, ...JSON.parse(localStorage.getItem('boya-hw') || '{}') }; } catch {}
  const hwCards = (gpu, temp, keep) => {
    $('#sGpuCard').hidden = !gpu; $('#sTempCard').hidden = !temp; fitSys();
    if (keep && (gpu !== hwHas.gpu || temp !== hwHas.temp)) { hwHas = { gpu, temp }; try { localStorage.setItem('boya-hw', JSON.stringify(hwHas)); } catch {} }
  };
  let hwSeen = false;
  function openSys() {
    initBattery(); hwSeen = false; hwCards(!!hwHas.gpu, !!hwHas.temp, false); paintBattery();
    clearTimeout(hwWait); hwWait = setTimeout(() => { if (!hwSeen) hwCards(false, false, false); }, 25000);   // no contesta: no se dejan huecos con «–»
  }
  const meter = (id, pct) => { const i = $('#' + id); i.style.width = pct + '%'; i.classList.toggle('hot', pct >= 90); };
  async function paintBattery() {
    const b = await initBattery(), card = $('#sBatCard');
    card.hidden = !b; fitSys();
    if (!b) return;
    const pct = Math.round(b.level * 100);
    $('#sBat').textContent = pct + ' %';
    const i = $('#sBatBar'); i.style.width = pct + '%'; i.classList.toggle('hot', !b.charging && pct <= 20);
    let t = b.charging ? 'Cargando' : 'Con batería';
    if (!b.charging && isFinite(b.dischargingTime) && b.dischargingTime > 0) t = `Quedan ${Math.floor(b.dischargingTime / 3600)} h ${Math.floor(b.dischargingTime % 3600 / 60)} min`;
    $('#sBatTxt').textContent = t;
  }
  function paintNet() { $('#sNet').textContent = navigator.onLine ? 'Conectado' : 'Sin conexión'; }
  api.onSys(m => {
    (S.live = S.live || {}).heat = Math.max(0, Math.min(1, (Math.max(m.cpu || 0, S.live.tempC || 0) - 40) / 50)); if (island.dataset.panel === 'system') applyGlow();
    $('#sCpu').textContent = m.cpu == null ? '–' : m.cpu + ' %';
    meter('sCpuBar', m.cpu || 0);
    $('#sCpuTxt').textContent = '';
    $('#sRam').textContent = m.ram + ' %';
    meter('sRamBar', m.ram);
    $('#sRamTxt').textContent = `${m.usedGb.toFixed(1)} de ${m.totalGb.toFixed(1)} GB`;
    $('#sUp').textContent = 'Encendido: ' + fmtUp(m.uptime);
    const nt = m.net, rate = b => b == null ? '–' : (b * 8 / 1e6 >= 100 ? Math.round(b * 8 / 1e6) : (b * 8 / 1e6).toFixed(1).replace('.', ',')) + ' Mb/s';
    $('#sSpeed').textContent = nt && nt.rx != null ? `↓ ${rate(nt.rx)} · ↑ ${rate(nt.tx)}` + (nt.ping != null ? ` · ${nt.ping} ms` : '') : (nt && nt.ping != null ? `${nt.ping} ms` : '');
    paintNet(); paintBattery();
  });
  api.onHw(m => {
    (S.live = S.live || {}).tempC = Math.max((m && m.gpu && m.gpu.temp) || 0, (m && m.temp) || 0);
    if (!m) return;   // el lector se está parando o reiniciando: se deja lo último
    hwSeen = true;
    const g = m.gpu;
    const util = g && Number.isFinite(g.util) ? g.util : (m && Number.isFinite(m.gpuUtil) ? m.gpuUtil : null);
    if (util != null) {
      $('#sGpu').textContent = Math.round(util) + ' %';
      meter('sGpuBar', util);
      const bits = [];
      if (g && g.memTotal) bits.push(`${(g.memUsed / 1024).toFixed(1)} de ${(g.memTotal / 1024).toFixed(1)} GB`);
      $('#sGpuTxt').textContent = bits.join(' · ') || (g && g.name) || '';
    }
    const t = Math.max((g && g.temp) || 0, (m && m.temp) || 0);
    if (!m.partial) hwCards(util != null, !!t, true); else { if (util != null) $('#sGpuCard').hidden = false; if (t) $('#sTempCard').hidden = false; fitSys(); }
    if (t) {
      $('#sTemp').textContent = Math.round(t) + ' °C';
      meter('sTempBar', Math.min(100, Math.max(0, (t - 30) / 70 * 100)));
      const bits = [];
      if (g && Number.isFinite(g.temp)) bits.push('GPU ' + Math.round(g.temp) + '°');
      if (m && m.temp) bits.push('Placa ' + Math.round(m.temp) + '°');
      if (m && m.mhz) bits.push((m.mhz / 1000).toFixed(1) + ' GHz');
      
      $('#sTempTxt').textContent = bits.join(' · ');
    }
  });
  const liveNet = () => { (S.live = S.live || {}).online = navigator.onLine; if (island.dataset.panel === 'conn') applyGlow(); };
  window.addEventListener('online', liveNet); window.addEventListener('offline', liveNet);
  window.addEventListener('online', paintNet);
  window.addEventListener('offline', paintNet);

  // aviso de batería baja (por eventos, sin consultas periódicas)
  setTimeout(async () => {
    const b = await initBattery();
    if (!b) return;
    let warned = 0, lastSent = -1;
    const check = () => {
      api.pcBat({ pct: Math.round(b.level * 100), chg: !!b.charging });
      if (b.charging) { warned = 0; lastSent = -1; return; }
      const pct = Math.round(b.level * 100);
      if (pct <= 20 && pct !== lastSent) { lastSent = pct; api.pcAlert({ kind: 'bat', pct }); }
      if (S.cfg.lowBattery === false) return;
      if (pct <= 10 && warned < 2) { warned = 2; toast({ title: 'Batería muy baja', text: pct + ' %: conecta el cargador', icon: '🪫', ms: 8000, builtin: true }); }
      else if (pct <= 20 && warned < 1) { warned = 1; toast({ title: 'Batería baja', text: pct + ' %', icon: '🔋', builtin: true }); }
    };
    b.addEventListener('levelchange', check);
    b.addEventListener('chargingchange', check);
    check();
  }, 6000);

  /* ---------- puente de música y volumen ---------- */
  S.bridge = { state: 'starting' };
  let bridgeWarned = false;
  api.onBridge(st => {
    S.bridge = st;
    renderSettings();
    if (st.state === 'failed' && !bridgeWarned) {
      bridgeWarned = true;
      toast({ title: 'Boya: música y volumen sin respuesta', text: 'Toca aquí para reiniciar', icon: '⚠️', action: 'restart-bridge', ms: 20000 });
    } else if (st.state === 'ok' && bridgeWarned) {
      bridgeWarned = false;
      // Si el aviso de fallo aún estaba en cola (nadie llegó a verlo), se descarta y no se avisa de nada.
      const n = S.toasts.length;
      S.toasts = S.toasts.filter(t => t.action !== 'restart-bridge');
      if (S.toasts.length === n) toast({ title: 'Todo vuelve a funcionar', text: 'El puente se ha reiniciado', icon: '✅', builtin: true });
    }
  });

  /* ---------- ajustes ---------- */
  const setList = $('#setList'), setMsg = $('#setMsg');
  const SET_HINT = 'Los cambios se guardan al momento.';
  const ACCENT_NAMES = { auto: 'Según la portada', violet: 'Violeta', blue: 'Azul', green: 'Verde', pink: 'Rosa', orange: 'Naranja', red: 'Rojo', custom: 'Color propio' };
  const TAB_NAMES = { sound: 'Sonido', bright: 'Brillo', output: 'Salida', conn: 'Conexiones', apps: 'Apps', launcher: 'Lanzador', phone: 'Móvil', system: 'Equipo' };
  const MANUAL_THEMES = ['dark', 'translucent', 'light', 'contrast', 'custom'];
  const BRIDGE_TXT = { ok: 'Funcionando', starting: 'Arrancando…', restarting: 'Reiniciando…', failed: 'Parado por un fallo' };
  const KEY_LABELS = { toggle: 'Mostrar / ocultar la isla', launcher: 'Abrir el lanzador', mute: 'Silenciar / activar sonido', hide: 'Esconder / mostrar Boya del todo' };
  let ST = null, capturing = false, setMsgTimer = 0;

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const REPO_OK = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/;
  function normRepo(v) {
    let s = String(v || '').trim().replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/^github\.com\//i, '');
    const p = s.split(/[/?#\s]+/).filter(Boolean);
    return p.length < 2 ? s : p[0] + '/' + p[1].replace(/\.git$/i, '');
  }
  // Guarda un repositorio de GitHub; si no es válido lo dice (antes se borraba el campo sin avisar).
  async function saveRepo(key, input) {
    const v = normRepo(input.value);
    input.value = v;
    if (v && !REPO_OK.test(v)) { sayS('Escribe el repositorio así: usuario/nombre (por ejemplo KobaraKun/Boya-Movil).'); return; }
    await save({ [key]: v });
  }
  function sayS(t) { setMsg.textContent = t; clearTimeout(setMsgTimer); setMsgTimer = setTimeout(() => { setMsg.textContent = SET_HINT; }, 5000); }
  const seg = (opts, cur, onPick) => {
    const d = el('div', 'seg');
    for (const [label, v] of opts) {
      const b = el('button', v === cur ? 'on' : '', label);
      b.addEventListener('click', () => onPick(v));
      d.append(b);
    }
    return d;
  };
  const row = (label, control) => { const r = el('div', 'set-row'); r.append(el('span', '', label), control); return r; };
  const sw = (on, onToggle) => {
    const b = el('button', 'sw' + (on ? ' on' : ''));
    b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', String(on));
    b.addEventListener('click', () => onToggle(!on));
    return b;
  };
  const pill = (label, onClick) => { const b = el('button', 'p-btn', label); b.addEventListener('click', onClick); return b; };

  async function save(patch) {
    if (!ST) { try { ST = (await api.settingsGet()).settings; } catch { return; } }
    Object.assign(ST, patch.keys ? { ...patch, keys: { ...ST.keys, ...patch.keys } } : patch);
    applyTheme(patch);
    renderSettings();
    let r;
    try { r = await api.settingsSet(patch); } catch { r = { error: 'No se pudo guardar el cambio.' }; }
    if (r && r.settings) { ST = r.settings; applyTheme(ST); }
    if (r && r.error) sayS(r.error);
    renderSettings();
  }

  // Convierte la pulsación en un atajo válido para Electron
  function accelFromEvent(e) {
    const c = e.code;
    let k = null;
    if (/^Key[A-Z]$/.test(c)) k = c.slice(3);
    else if (/^Digit[0-9]$/.test(c)) k = c.slice(5);
    else if (/^F([1-9]|1[0-9]|2[0-4])$/.test(c)) k = c;
    else k = { Space: 'Space', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Enter: 'Return', Tab: 'Tab', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', Insert: 'Insert' }[c] || null;
    if (!k) return null;
    const mods = [];
    if (e.ctrlKey) mods.push('Control');
    if (e.altKey) mods.push('Alt');
    if (e.shiftKey) mods.push('Shift');
    if (e.metaKey) mods.push('Super');
    return mods.length ? mods.concat(k).join('+') : { needMod: true };
  }
  const showAccel = a => a ? a.replace('Control', 'Ctrl').replace('Super', 'Win').replace('Return', 'Intro') : 'Sin atajo';

  function keyRow(name) {
    const b = el('button', 'keybtn' + (ST.keys[name] ? '' : ' unset'), showAccel(ST.keys[name]));
    b.addEventListener('click', () => {
      if (capturing) return;
      capturing = true; S.typing = true; api.setFocusable(true); api.shortcutsPause(true);
      b.textContent = 'Pulsa la combinación…'; b.classList.add('rec');
      setTimeout(() => b.focus(), 80);
      const end = () => {
        b.removeEventListener('keydown', onKey); b.removeEventListener('blur', onBlur);
        capturing = false; api.shortcutsPause(false);
        if (S.typing) { S.typing = false; api.setFocusable(false); }
        renderSettings();
        if (!S.hover && island.dataset.mode === 'expanded') { armCollapse(); }
      };
      const onBlur = () => end();
      const onKey = e => {
        e.preventDefault(); e.stopPropagation();
        if (['Control', 'Alt', 'Shift', 'Meta', 'AltGraph'].includes(e.key)) return; // espera a la tecla final
        if (e.key === 'Escape') { end(); return; }
        if (e.key === 'Backspace' || e.key === 'Delete') { end(); save({ keys: { [name]: '' } }); return; }
        const a = accelFromEvent(e);
        if (!a) { sayS('Esa tecla no se puede usar como atajo.'); return; }
        if (a.needMod) { sayS('Añade Ctrl, Alt, Mayús o Win a la combinación.'); return; }
        end(); save({ keys: { [name]: a } });
      };
      b.addEventListener('keydown', onKey); b.addEventListener('blur', onBlur);
    });
    return row(KEY_LABELS[name], b);
  }

  function i18n(root) { if (window.I18N) window.I18N.apply(root); }
  function renderSettings() {
    if (!ST || capturing) return;
    // Si estás escribiendo en un campo, no se repinta (se perdería lo escrito); se repinta al salir del campo.
    if (S.typing && document.activeElement && setList.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') { S.repaintSettings = true; return; }
    S.repaintSettings = false;
    const y = setList.scrollTop;
    setList.textContent = '';
    const group = t => { const g = el('div', 'set-group', t); g.dataset.key = t; setList.append(g); };

    group('Aspecto');
    setList.append(row('Tema', seg([['Oscuro', 'dark'], ['Translúcido', 'translucent'], ['Claro', 'light'], ['Contraste', 'contrast'], ['Propio', 'custom']],
      MANUAL_THEMES.includes(ST.theme) ? ST.theme : null, v => save({ theme: v }))));
    if (ST.theme === 'custom') {
      const pick = (label, key, def) => { const i = el('input', 'colorpick'); i.type = 'color'; i.value = ST[key] || def; i.setAttribute('aria-label', label);
        i.addEventListener('input', () => applyTheme({ theme: 'custom', [key]: i.value })); i.addEventListener('change', () => save({ [key]: i.value })); setList.append(row(label, i)); };
      pick('Color de fondo', 'customBg', '#101018'); pick('Color del texto', 'customText', '#f4f4f6');
    }
    setList.append(row('Tema automático', seg([['No', 'manual'], ['Según la hora', 'auto-time'], ['Como Windows', 'auto-system']],
      MANUAL_THEMES.includes(ST.theme) ? 'manual' : ST.theme, v => save({ theme: v === 'manual' ? (S.lastManual || 'dark') : v }))));
    if (MANUAL_THEMES.includes(ST.theme)) S.lastManual = ST.theme;
    if (ST.theme === 'translucent') {
      const g = el('input', 'rng'); g.type = 'range'; g.min = 30; g.max = 95; g.step = 1; g.value = Math.round(ST.glass * 100);
      g.setAttribute('aria-label', 'Transparencia');
      g.addEventListener('input', () => applyTheme({ glass: g.value / 100 }));
      g.addEventListener('change', () => save({ glass: g.value / 100 }));
      setList.append(row('Opacidad del fondo', g));
    }
    const sws = el('div', 'sws');
    for (const v of Object.keys(ACCENT_NAMES)) {
      const b = el('button', (v === ST.accent ? 'on ' : '') + (v === 'auto' || v === 'custom' ? v : ''));
      b.title = ACCENT_NAMES[v]; b.setAttribute('aria-label', ACCENT_NAMES[v]);
      if (ACCENTS[v]) b.style.background = ACCENTS[v];
      if (v === 'custom') b.style.background = `hsl(${ST.hue} 78% 58%)`;
      b.addEventListener('click', () => save({ accent: v }));
      sws.append(b);
    }
    setList.append(row('Color', sws));
    if (ST.accent === 'custom') {
      const h = el('input', 'rng hue'); h.type = 'range'; h.min = 0; h.max = 359; h.step = 1; h.value = ST.hue;
      h.setAttribute('aria-label', 'Tono del color');
      h.addEventListener('input', () => applyTheme({ accent: 'custom', hue: Number(h.value) }));
      h.addEventListener('change', () => save({ accent: 'custom', hue: Number(h.value) }));
      setList.append(row('Tono', h));
    }
    setList.append(row('Fondo de la isla', seg([['Normal', 'default'], ['Dos colores', 'duo'], ['Liso', 'plain'], ['Imagen', 'image']], ST.bgStyle || 'default', v => save({ bgStyle: v }))));
    if (ST.bgStyle === 'duo') { const i = el('input', 'colorpick'); i.type = 'color'; i.value = ST.bg2 || '#2563eb'; i.setAttribute('aria-label', 'Segundo color');
      i.addEventListener('input', () => island.style.setProperty('--bg2', i.value)); i.addEventListener('change', () => save({ bg2: i.value })); setList.append(row('Segundo color (el primero es el de acento)', i)); }
    if (ST.bgStyle === 'image') {
      const bx = el('div', 'set-actions');
      bx.append(pill(ST.bgImage ? 'Cambiar imagen…' : 'Elegir imagen…', async () => { const r = await api.bgPick(); if (r && r.error) sayS(r.error); else if (r && r.ok) { S.bgLoaded = false; applyTheme({ bgStyle: 'image', bgImage: true, bgFresh: true }); } }));
      if (ST.bgImage) bx.append(pill('Quitar imagen', async () => { await api.bgClear(); }));
      setList.append(bx);
      setList.append(row('Desenfoque de la imagen', seg([['Ninguno', 0], ['Poco', 4], ['Medio', 8], ['Mucho', 14]], ST.bgBlur === undefined ? 14 : ST.bgBlur, v => save({ bgBlur: v }))));
      setList.append(row('Oscurecer la imagen', seg([['Poco', 0.35], ['Medio', 0.55], ['Mucho', 0.75]], ST.bgDim || 0.55, v => save({ bgDim: v }))));
      setList.append(el('div', 'set-note', 'La imagen se guarda reducida en tu PC y no sale de él.'));
    }
    setList.append(row('Fuente', seg([['Windows', 'system'], ['Redonda', 'round'], ['Técnica', 'tech'], ['Mono', 'mono'], ['Clásica', 'classic']], ST.font || 'system', v => save({ font: v }))));
    setList.append(row('Iconos de las pestañas', seg([['Finos', 'thin'], ['Normales', 'normal'], ['Gruesos', 'bold'], ['Rellenos', 'filled']], ST.iconStyle || 'normal', v => save({ iconStyle: v }))));
    setList.append(row('Estilo de la isla', seg([['Clásico', 'classic'], ['Móvil', 'movil']], ST.look || 'classic', v => save({ look: v }))));
    setList.append(row('Estilo de las pestañas', seg([['Círculos', 'pills'], ['Clásico', 'classic'], ['Subrayado', 'line']], ST.tabStyle || 'pills', v => save({ tabStyle: v }))));
    setList.append(row('Estilo del panel de música', seg([['Now Bar', 'now'], ['Clásico', 'classic']], ST.musicStyle || 'now', v => save({ musicStyle: v }))));
    setList.append(row('Portada', seg([['Pequeña', 'small'], ['Normal', 'normal'], ['Grande', 'large'], ['Redonda', 'round'], ['Sin portada', 'off']], ST.coverStyle || 'normal', v => save({ coverStyle: v }))));
    setList.append(row('Bordes', seg([['Redondeados', 'round'], ['Cuadrados', 'square']], ST.shape, v => save({ shape: v }))));
    setList.append(row('Tamaño', seg([['85 %', 0.85], ['100 %', 1], ['120 %', 1.2], ['140 %', 1.4]], ST.scale, v => save({ scale: v }))));
    setList.append(row('Posición', seg([['Centro', 'center'], ['Izquierda', 'left'], ['Derecha', 'right']], ST.pos, v => save({ pos: v }))));
    setList.append(row('Al abrir y cerrar la isla', seg([['Con rebote', 'spring'], ['Suave', 'smooth'], ['Fundido', 'fade']], ST.animOpen || 'spring', v => save({ animOpen: v }))));
    setList.append(row('Al cambiar de pestaña', seg([['Deslizar', 'slide'], ['Fundido', 'fade'], ['Nada', 'none']], ST.animPanel || 'slide', v => save({ animPanel: v }))));
    setList.append(row('Animaciones', seg([['Normales', 'normal'], ['Rápidas', 'fast'], ['Ninguna', 'off']], ST.anim, v => save({ anim: v }))));

    {
      group('Destellos');
      setList.append(el('div', 'set-note', 'Elige una pestaña y ajusta su destello: lo ves aquí mismo mientras lo cambias.'));
      const GP = ['music', ...Object.keys(TAB_NAMES), 'settings'], gname = id => id === 'music' ? 'Música' : id === 'settings' ? 'Ajustes' : TAB_NAMES[id];
      if (!GP.includes(S.glowSel)) S.glowSel = 'settings';
      const id = S.glowSel, cur = (ST.glow || {})[id] || {};
      const chipsG = el('div', 'gchips');
      for (const q of GP) {
        const c = el('button', 'gchip' + (q === id ? ' on' : ''), gname(q)); c.setAttribute('aria-pressed', String(q === id));
        c.addEventListener('click', () => { S.glowSel = q; applyGlow(); renderSettings(); });
        chipsG.append(c);
      }
      setList.append(chipsG);
      const put = ch => { const g = { ...(ST.glow || {}) }; g[id] = { ...(g[id] || {}), ...ch }; return g; };
      const GN = { off: 'Sin destello', auto: 'Color de acento', ...ACCENT_NAMES };
      const cc = cur.c || (ST.look === 'movil' ? 'auto' : 'off'), cp = cur.p || 'tr';
      const box = el('div', 'gl'), sw2 = el('div', 'sws');
      for (const v of ['auto', 'off', 'violet', 'blue', 'green', 'pink', 'orange', 'red', 'custom']) {
        const b = el('button', (v === cc ? 'on ' : '') + (v === 'auto' ? 'auto' : v === 'off' ? 'none' : v === 'custom' ? 'custom' : ''));
        b.title = GN[v] || v; b.setAttribute('aria-label', GN[v] || v);
        if (ACCENTS[v]) b.style.background = ACCENTS[v];
        if (v === 'custom') b.style.background = `hsl(${cur.h === undefined ? 270 : cur.h} 85% 60%)`;
        b.addEventListener('click', () => save({ glow: put({ c: v }) }));
        sw2.append(b);
      }
      const grid = el('div', 'gpos');
      for (const q of ['tl', 't', 'tr', 'l', 'c', 'r', 'bl', 'b', 'br']) {
        const b = el('button', q === cp ? 'on' : ''); b.setAttribute('aria-label', 'Posición del destello'); b.title = 'Colocar aquí';
        b.addEventListener('click', () => save({ glow: put({ p: q }) }));
        grid.append(b);
      }
      box.append(sw2, grid);
      setList.append(row('Color y posición', box));
      const LIVE = { sound: 'Según el volumen', bright: 'Según el brillo', system: 'Según la temperatura y carga', phone: 'Según la batería del móvil', conn: 'Roja si no hay Internet' };
      if (LIVE[id]) setList.append(row('Reacción', seg([['Fija', 'fixed'], [LIVE[id], 'live']], cur.r || 'fixed', v => save({ glow: put({ r: v }) }))));
      const slider = (label, key, min, max, def, fmt) => {
        const r = el('input', 'rng'); r.type = 'range'; r.min = min; r.max = max; r.step = 1; r.value = cur[key] === undefined ? def : cur[key];
        r.setAttribute('aria-label', label);
        const val = el('span', 'gval', fmt(Number(r.value)));
        r.addEventListener('input', () => { val.textContent = fmt(Number(r.value)); S.cfg.glow = put({ [key]: Number(r.value) }); applyGlow(); });
        r.addEventListener('change', () => save({ glow: put({ [key]: Number(r.value) }) }));
        const w = el('div', 'gl'); w.append(r, val); setList.append(row(label, w));
      };
      if (cc === 'custom') slider('Tono', 'h', 0, 359, 270, v => v + '°');
      slider('Intensidad', 'i', 0, 100, 34, v => v + ' %');
      slider('Tamaño', 's', 20, 150, 85, v => v + ' %');
      slider('Difusión', 'f', 0, 100, 50, v => v < 25 ? 'Concentrado' : v > 75 ? 'Esparcido' : v + ' %');
      const rs = el('div', 'set-actions');
      rs.append(pill('Restablecer este destello', () => { const g = { ...(ST.glow || {}) }; delete g[id]; save({ glow: g }); }));
      setList.append(rs);
    }

    group('Pestañas visibles');
    const chips = el('div', 'chips');
    for (const id of Object.keys(TAB_NAMES)) {
      const hidden = ST.hiddenTabs.includes(id);
      const c = el('button', 'chip' + (hidden ? '' : ' on'), TAB_NAMES[id]);
      c.setAttribute('aria-pressed', String(!hidden));
      c.addEventListener('click', () => save({ hiddenTabs: hidden ? ST.hiddenTabs.filter(t => t !== id) : [...ST.hiddenTabs, id] }));
      chips.append(c);
    }
    setList.append(chips, el('div', 'set-note', 'Música y Ajustes siempre se ven.'));

    group('Orden de las pestañas');
    const ORDER_NAMES = { music: 'Música', settings: 'Ajustes', ...TAB_NAMES };
    const ord = ST.tabOrder || Object.keys(ORDER_NAMES);
    ord.forEach((id, i) => {
      const box = el('div', 'ord-btns');
      const up = pill('▲', () => { if (i > 0) { const o = [...ord]; [o[i - 1], o[i]] = [o[i], o[i - 1]]; save({ tabOrder: o }); } });
      const dn = pill('▼', () => { if (i < ord.length - 1) { const o = [...ord]; [o[i + 1], o[i]] = [o[i], o[i + 1]]; save({ tabOrder: o }); } });
      up.setAttribute('aria-label', 'Subir ' + ORDER_NAMES[id]); dn.setAttribute('aria-label', 'Bajar ' + ORDER_NAMES[id]);
      up.disabled = i === 0; dn.disabled = i === ord.length - 1;
      box.append(up, dn);
      setList.append(row((i + 1) + '. ' + (ORDER_NAMES[id] || id), box));
    });

    setList.append(row('Mostrar letra de canciones', sw(ST.lyrics !== false, v => save({ lyrics: v }))));

    setList.append(row('Distancia al borde de arriba', seg([['Pegada', 0], ['Normal', 6], ['Separada', 20], ['Muy separada', 40]], ST.topOffset, v => save({ topOffset: v }))));
    if ((ST.displays || 1) > 1) {
      const opts = [['Principal', 0]];
      for (let i = 1; i < ST.displays; i++) opts.push([ST.displays > 2 ? 'Pantalla ' + (i + 1) : 'Secundaria', i]);
      setList.append(row('Pantalla', seg(opts, ST.display, v => save({ display: v }))));
    }

    group('Comportamiento');
    setList.append(row('Abrir la isla', seg([['Al hacer clic', 'click'], ['Al pasar el ratón', 'hover']], ST.expandOn, v => save({ expandOn: v }))));
    setList.append(row('Rueda del ratón = volumen', sw(ST.wheelVolume === true, v => save({ wheelVolume: v }))));
    setList.append(row('Ocultar la isla si no suena nada', sw(ST.hideIdle === true, v => save({ hideIdle: v }))));
    setList.append(el('div', 'set-note', 'La rueda actúa sobre la isla cerrada. Si la ocultas, vuelve con los avisos o con el atajo.'));
    setList.append(row('Esconder con apps a pantalla completa', sw(ST.hideFullscreen !== false, v => save({ hideFullscreen: v }))));
    setList.append(el('div', 'set-note', 'Con un juego, un vídeo o F11 a pantalla completa, la isla y el dock de esa pantalla se esconden y vuelven solos al salir.'));
    setList.append(row('Encogerse con una ventana debajo', sw(ST.tuck !== false, v => save({ tuck: v }))));
    setList.append(el('div', 'set-note', 'La isla se queda en una pastillita que el ratón atraviesa, para poder agarrar la ventana. Deja el ratón quieto encima y vuelve a salir. En ella se ven la canción, la batería si queda menos del 20 % y cuántos avisos del móvil no has visto.'));

    group('Apps (volumen por aplicación)');
    setList.append(row('Mostrar solo las que suenan', sw(ST.appsOnlyActive === true, v => save({ appsOnlyActive: v }))));
    setList.append(row('Iconos reales de cada programa', sw(ST.appsIcons !== false, v => save({ appsIcons: v }))));
    const hiddenApps = ST.appsHidden || [];
    if (hiddenApps.length) {
      const hc = el('div', 'chips');
      for (const n of hiddenApps) {
        const c = el('button', 'chip', n + ' ✕'); c.title = 'Volver a mostrar';
        c.addEventListener('click', () => save({ appsHidden: hiddenApps.filter(x => x !== n) }));
        hc.append(c);
      }
      setList.append(el('div', 'set-note', 'Apps ocultas (pulsa para volver a mostrarlas):'), hc);
    } else setList.append(el('div', 'set-note', 'Para ocultar una app (por ejemplo «Sonidos del sistema»), pulsa la ✕ que sale al pasar el ratón por su fila.'));

    group('Isla compacta');
    setList.append(row('Portada', seg([['Izquierda', 'left'], ['Derecha', 'right']], ST.compactCoverSide || 'left', v => save({ compactCoverSide: v }))));
    {
      const CN = { bat: 'Batería del PC', pbat: 'Batería del móvil', eq: 'Ecualizador', clock: 'Reloj' }, co = ST.compactOrder || ['bat', 'pbat', 'eq', 'clock'];
      co.forEach((id, i) => {
        const box = el('div', 'ord-btns');
        const up = pill('◀', () => { if (i > 0) { const o = [...co]; [o[i - 1], o[i]] = [o[i], o[i - 1]]; save({ compactOrder: o }); } });
        const dn = pill('▶', () => { if (i < co.length - 1) { const o = [...co]; [o[i + 1], o[i]] = [o[i], o[i + 1]]; save({ compactOrder: o }); } });
        up.setAttribute('aria-label', 'Mover a la izquierda ' + CN[id]); dn.setAttribute('aria-label', 'Mover a la derecha ' + CN[id]);
        up.disabled = i === 0; dn.disabled = i === co.length - 1; box.append(up, dn);
        setList.append(row('Orden a la derecha: ' + (i + 1) + '. ' + CN[id], box));
      });
    }
    setList.append(row('Ancho', seg([['Estrecha', 'narrow'], ['Normal', 'normal'], ['Ancha', 'wide']], ST.compactWidth, v => save({ compactWidth: v }))));
    setList.append(row('Al pausar la música', seg([['Mostrar canción', 'song'], ['Solo la hora', 'clock']], ST.pauseInfo || 'song', v => save({ pauseInfo: v }))));
    setList.append(row('Texto mientras suena', seg([['Título y artista', 'both'], ['Título', 'title'], ['Artista', 'artist']], ST.compactInfo, v => save({ compactInfo: v }))));
    setList.append(row('Formato de hora', seg([['24 h', '24'], ['12 h', '12']], ST.clockFmt, v => save({ clockFmt: v }))));
    setList.append(row('Mostrar segundos', sw(ST.clockSec === true, v => save({ clockSec: v }))));
    setList.append(row('Encoger al sacar el ratón', seg([['Nunca', 0], ['1 s', 1000], ['2 s', 2000], ['5 s', 5000], ['10 s', 10000]], ST.collapseMs, v => save({ collapseMs: v }))));
    setList.append(row('Batería del móvil', seg([['No', 'off'], ['En pausa', 'idle'], ['Siempre', 'always']], ST.phoneBattery || 'idle', v => save({ phoneBattery: v }))));
    setList.append(row('Batería (si no está enchufado)', seg([['No', 'off'], ['En pausa', 'idle'], ['Siempre', 'always']], ST.compactBattery, v => save({ compactBattery: v }))));
    setList.append(row('Mostrar el reloj', sw(ST.compactClock !== false, v => save({ compactClock: v }))));
    setList.append(row('Mostrar la portada', sw(ST.compactCover !== false, v => save({ compactCover: v }))));
    setList.append(row('Ecualizador animado', sw(ST.compactEq !== false, v => save({ compactEq: v }))));
    setList.append(row('Barra al cambiar el volumen', sw(ST.showVolume !== false, v => save({ showVolume: v }))));
    setList.append(row('Barra al cambiar el brillo', sw(ST.showBright !== false, v => save({ showBright: v }))));
    setList.append(el('div', 'set-note', 'Con «Nunca» la isla se cierra con el atajo (Ctrl+Alt+T por defecto) o desde la bandeja. La batería solo sale en portátiles.'));

    group('Dock');
    setList.append(row('Dock (apps fijadas)', seg([['No', 'off'], ['Auto-ocultar', 'auto'], ['Siempre', 'always']], ST.dock || 'auto', v => save({ dock: v }))));
    setList.append(row('Tamaño del dock', seg([['Pequeño', 'small'], ['Normal', 'normal'], ['Grande', 'large']], ST.dockSize || 'normal', v => save({ dockSize: v }))));
    setList.append(row('Mostrar las apps abiertas', sw(ST.dockRunning !== false, v => save({ dockRunning: v }))));
    setList.append(row('Vista previa de las ventanas', sw(ST.dockPreview !== false, v => save({ dockPreview: v }))));
    if ((ST.displays || 1) > 1) {
      setList.append(row('Dock en las otras pantallas', sw(ST.dockScreens !== 'main', v => save({ dockScreens: v ? 'all' : 'main' }))));
      if (ST.dockScreens !== 'main') setList.append(row('En las otras pantallas mostrar', seg([['Solo apps de esa pantalla', 'local'], ['Todas las del dock', 'all']], ST.dockOther || 'local', v => save({ dockOther: v }))));
    }
    setList.append(el('div', 'set-note', 'El dock sale abajo, sobre la barra de Windows (que no se toca). Con «Auto-ocultar» aparece al llevar el ratón al borde inferior. Muestra las mismas apps que el Lanzador y, debajo de cada una, puntos por cada ventana abierta (clic: abrir, traer o minimizar). Añade con «+», reordena arrastrando y usa el clic derecho para ver ventanas, cerrar o quitar.'));

    group('Avisos y sistema');
    setList.append(row('Duración de los avisos', seg([['2 s', 2000], ['3,5 s', 3500], ['6 s', 6000], ['10 s', 10000], ['Hasta clic', 0]], ST.toastMs, v => save({ toastMs: v }))));
    setList.append(row('Avisar al cambiar de canción', sw(ST.toastSong, v => save({ toastSong: v }))));
    setList.append(row('Avisar al cambiar de salida de audio', sw(ST.toastAudio !== false, v => save({ toastAudio: v }))));
    setList.append(row('Avisos del móvil', sw(ST.toastPhone !== false, v => save({ toastPhone: v }))));

    group('Filtro de avisos del móvil');
    {
      const paused = (ST.phonePauseUntil || 0) > Date.now();
      const pb = el('div', 'set-actions');
      const hhmm = ms => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      pb.append(pill('Pausar 1 hora', () => save({ phonePauseUntil: Date.now() + 3600e3 })));
      pb.append(pill('Hasta mañana', () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(8, 0, 0, 0); save({ phonePauseUntil: d.getTime() }); }));
      if (paused) pb.append(pill('Reanudar', () => save({ phonePauseUntil: 0 })));
      setList.append(pb);
      if (paused) setList.append(el('div', 'set-note', 'Avisos del móvil en pausa hasta las ' + hhmm(ST.phonePauseUntil) + '.'));
      const blocked = ST.phoneBlockedApps || [];
      const apps = [...new Set([...(ST.phoneSeen || []), ...blocked])];
      if (!apps.length) setList.append(el('div', 'set-note', 'Cuando lleguen avisos del móvil, aquí aparecerán sus apps para que elijas cuáles mostrar.'));
      for (const a of apps) {
        const off = blocked.some(x => x.toLowerCase() === a.toLowerCase());
        setList.append(row(a, sw(!off, v => save({ phoneBlockedApps: v ? blocked.filter(x => x.toLowerCase() !== a.toLowerCase()) : [...blocked, a] }))));
      }
      const wi = el('input', 'l-search txt'); wi.type = 'text'; wi.maxLength = 300; wi.placeholder = 'código, oferta, spam'; wi.spellcheck = false; wi.autocomplete = 'off';
      wi.value = (ST.phoneBlockWords || []).join(', '); wi.setAttribute('aria-label', 'Palabras que ocultan un aviso');
      wireText(wi);
      wi.addEventListener('change', () => save({ phoneBlockWords: wi.value.split(',').map(x => x.trim()).filter(Boolean) }));
      setList.append(row('Ocultar avisos con estas palabras', wi));
      setList.append(el('div', 'set-note', 'Separa las palabras con comas. Con MacroDroid/ntfy el filtro por app funciona si el título del aviso es el nombre de la app.'));
    }
    setList.append(row('Avisar de batería baja', sw(ST.lowBattery, v => save({ lowBattery: v }))));
    setList.append(row('Iniciar con Windows', sw(ST.autostart, v => save({ autostart: v }))));

    group('Atajos de teclado');
    for (const n of ['toggle', 'launcher', 'mute', 'hide']) setList.append(keyRow(n));
    setList.append(el('div', 'set-note', 'Pulsa un atajo y escribe la nueva combinación. Retroceso lo quita, Esc cancela.'));

    group('Pantalla y control');
    {
      const sub = t => setList.append(el('div', 'set-sub', t)), hide = ST.pvHide || [];
      sub('Cuando el móvil ve este PC');
      setList.append(row('Dejar que el móvil vea la pantalla del PC (pide permiso cada vez)', sw(ST.screenShare !== false, v => save({ screenShare: v }))));
      setList.append(row('Usar el ratón y el teclado desde el móvil (lo aceptas aquí cada vez)', sw(ST.remoteControl === true, v => save({ remoteControl: v }))));
      setList.append(row('Cortar si no se usa', seg([['2 min', 2], ['5 min', 5], ['10 min', 10], ['15 min', 15]], ST.ctlIdle || 5, v => save({ ctlIdle: v }))));
      setList.append(row('Compartir pantalla: codificar con la gráfica NVIDIA si el PC la tiene', sw(ST.screenGpu !== false, v => save({ screenGpu: v }))));
      setList.append(el('div', 'set-note', 'Siempre activo, no se puede quitar: permiso en cada sesión, Ctrl + Alt + F12 para cortar y corte al bloquear el PC. Estos ajustes solo se cambian aquí, no desde el móvil.'));
      const P = S.pant || {};
      if (P.can) {
        sub('Segunda pantalla');
        const wait = P.busy === 'poner' ? 'Instalando…' : P.busy === 'quitar' ? 'Quitando…' : '';
        const btn = (t, f) => { const b = pill(wait || t, f); b.disabled = !!wait; return b; };
        if (P.installed && !P.busy) {
          setList.append(row('Usar el móvil como otra pantalla', sw(ST.extScreen !== false, v => save({ extScreen: v }))));
          setList.append(row('Si vas a actualizar la gráfica, quítala antes', btn('Quitar', () => api.pantRemove())));
        } else setList.append(row('Usar el móvil como otra pantalla', btn('Instalar', () => api.pantInstall())), el('div', 'set-note', 'Hay que instalar un monitor virtual, una sola vez. Se enciende al usarlo y se apaga al salir.'));
        setList.append(row('Si la pantalla se queda en negro', pill('Ver guía', () => api.pantGuide())));
        if (P.msg) setList.append(el('div', 'set-note', P.msg));
      }
      sub('Ventana del móvil');
      setList.append(row('Dejar que el móvil enseñe su pantalla en este PC', sw(ST.phoneView !== false, v => save({ phoneView: v }))));
      setList.append(row('Tamaño al abrir', seg([['Pequeña', 'small'], ['Mediana', 'medium'], ['Grande', 'large'], ['La última', 'last']], ST.pvSize || 'last', v => save({ pvSize: v }))));
      setList.append(row('Abrir siempre encima', sw(ST.pvOnTop === true, v => save({ pvOnTop: v }))));
      const chs = el('div', 'chs');
      for (const [k, t] of [['back', 'Atrás'], ['home', 'Inicio'], ['recents', 'Recientes'], ['notif', 'Avisos'], ['top', 'Encima'], ['full', 'Completa']]) {
        const on = !hide.includes(k), b = el('button', on ? 'on' : '', t); b.setAttribute('aria-pressed', String(on));
        b.addEventListener('click', () => save({ pvHide: on ? [...hide, k] : hide.filter(x => x !== k) })); chs.append(b);
      }
      setList.append(row('Botones de la barra', chs), el('div', 'set-note', '«Dejar de controlar» sale siempre.'));
      sub('Ratón sobre el móvil');
      const wh = el('input', 'rng'); wh.type = 'range'; wh.min = -100; wh.max = 100; wh.step = 10; wh.value = Math.round(Math.log(ST.pvWheel || 1) / Math.log(3) * 100); wh.setAttribute('aria-label', 'Velocidad de la rueda');
      wh.addEventListener('change', () => save({ pvWheel: Math.min(3, Math.max(0.334, Math.round(Math.pow(3, wh.value / 100) * 1000) / 1000)) }));
      setList.append(row('Velocidad de la rueda', wh));
      setList.append(row('Clic derecho', seg([['Atrás', 'back'], ['Pulsación larga', 'hold'], ['Nada', 'none']], ST.pvRight || 'back', v => save({ pvRight: v }))));
      setList.append(row('Botón central', seg([['Inicio', 'home'], ['Recientes', 'recents'], ['Nada', 'none']], ST.pvMiddle || 'none', v => save({ pvMiddle: v }))));
    }

    group('Boya Móvil (por Wi-Fi)');
    {
      const L = S.link || {};
      const stBox = el('div', 'lstat'); stBox.append(el('i', 'bdot ' + (L.paired && L.listening ? 'ok' : '')), el('span', '', linkText(L)));
      setList.append(row('Estado', stBox));
      setList.append(row('Dejar que el móvil cambie estos ajustes', sw(ST.remoteCfg !== false, v => save({ remoteCfg: v }))));
      setList.append(row('Dejar que el móvil controle el PC', sw(ST.remoteAct !== false, v => save({ remoteAct: v }))));
      setList.append(row('Bloquear, suspender y apagar desde el móvil', sw(ST.remotePower !== false, v => save({ remotePower: v }))));
      setList.append(row('Menú «Enviar a» del Explorador (Boya → móvil)', sw(ST.sendToMenu !== false, v => save({ sendToMenu: v }))));
      setList.append(row('Aceptar archivos del móvil', sw(ST.acceptFiles !== false, v => save({ acceptFiles: v }))));
      setList.append(row('Avisar al móvil: batería del PC baja', sw(ST.pcAlertBat !== false, v => save({ pcAlertBat: v }))));
      setList.append(row('Avisar al móvil: temperatura alta', sw(ST.pcAlertTemp !== false, v => save({ pcAlertTemp: v }))));
      setList.append(row('Avisar al móvil: descarga terminada', sw(ST.pcAlertDl === true, v => save({ pcAlertDl: v }))));
      setList.append(row('Avisar al móvil: PC suspendido o apagado', sw(ST.pcAlertPower === true, v => save({ pcAlertPower: v }))));
      setList.append(row('Portapapeles: enviar al móvil lo que copio', sw(ST.clipSync === true, v => save({ clipSync: v }))));
      setList.append(row('Portapapeles: no enviar lo que parezca contraseña', sw(ST.clipSkipPwd !== false, v => save({ clipSkipPwd: v }))));
      if (ST.clipSync) {
        const ce = ST.clipExclude || [];
        setList.append(el('div', 'set-note', 'No se envía lo copiado desde estos programas (nombre del proceso). Quita los que no uses o añade los tuyos.'));
        for (const a of ce) setList.append(row(a, pill('Quitar', () => save({ clipExclude: ce.filter(x => x !== a) }))));
        const add = el('input', 'l-search'); add.placeholder = 'Añadir programa (ej. keepass)…'; add.maxLength = 40;
        add.addEventListener('keydown', e => { if (e.key === 'Enter' && add.value.trim()) save({ clipExclude: [...ce, add.value.trim().toLowerCase()] }); });
        setList.append(add);
      }
      setList.append(el('div', 'set-note', 'Música, volumen, brillo, abrir la isla, cambiar de pestaña y abrir las apps que tengas fijadas en Boya. Nada de apagar, borrar ni abrir otras rutas.'));
      setList.append(el('div', 'set-note', 'Desde Boya Móvil (pantalla «Control remoto»). No puede tocar atajos, repositorios de actualización, rutas de apps ni la clave del enlace.'));
      const lAct = el('div', 'set-actions');
      const showQr = async () => {
        const r = await api.linkPair(); S.link = r; S.qr = r.payload; S.qrAt = Date.now();
        clearTimeout(S.qrTimer); S.qrTimer = setTimeout(() => { S.qr = null; if (ST) renderSettings(); }, 120000);
        renderSettings();
      };
      if (!L.paired) lAct.append(pill('Vincular móvil', showQr));
      else {
        lAct.append(pill(S.qr ? 'Ocultar QR' : 'Mostrar QR', () => { if (S.qr) { S.qr = null; renderSettings(); } else showQr(); }));
        lAct.append(pill(S.unpairArm ? '¿Seguro? Pulsa otra vez' : 'Desvincular', async () => {
          if (!S.unpairArm) { S.unpairArm = true; setTimeout(() => { S.unpairArm = false; if (ST) renderSettings(); }, 4000); renderSettings(); return; }
          S.unpairArm = false; S.qr = null; S.link = await api.linkUnpair(); paintLink(S.link); renderSettings();
        }));
      }
      setList.append(lAct);
      if (L.paired && (S.platform || 'win32') === 'win32') {
        if (S.fw === undefined) { S.fw = null; api.linkFirewallGet().then(v => { S.fw = !!v; if (ST) renderSettings(); }).catch(() => { S.fw = false; }); }
        const fwBox = el('div', 'lstat'); fwBox.append(el('i', 'bdot ' + (S.fw ? 'ok' : '')), el('span', '', S.fw ? 'Permitido en cualquier red' : 'Solo en las redes que Windows marcó como privadas'));
        setList.append(row('Zona Wi-Fi del móvil', fwBox));
        if (!S.fw) setList.append(pill('Permitir en cualquier red', async () => {
          sayS('Windows pedirá permiso de administrador…');
          const r = await api.linkFirewallAdd(); S.fw = !!r.ok;
          sayS(r.ok ? 'Listo: Boya Móvil ya puede conectar desde la zona Wi-Fi.' : r.cancelled ? 'No se cambió nada (permiso denegado).' : 'No se pudo crear la regla.');
          renderSettings();
        }));
        setList.append(el('div', 'set-note', 'Si usas el móvil como router y el PC está conectado a su zona Wi-Fi, Windows suele bloquear la conexión. Este botón crea una regla que solo deja entrar a tu red local y solo en el puerto de Boya Móvil.'));
      }
      if (S.qr) {
        const box = el('div', 'qr-box'), cv = el('canvas', 'qr-canvas');
        try {
          const m = window.QR.matrix(S.qr), sc = 5, q = 3, n = m.length + q * 2;
          cv.width = cv.height = n * sc; const g = cv.getContext('2d');
          g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#000';
          for (let y = 0; y < m.length; y++) for (let x = 0; x < m.length; x++) if (m[y][x]) g.fillRect((x + q) * sc, (y + q) * sc, sc, sc);
        } catch { /* texto demasiado largo: queda el código de texto */ }
        cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Código QR para vincular el móvil');
        const steps = el('div', 'qr-steps');
        steps.append(el('div', '', '1. Instala Boya Móvil en el teléfono.'), el('div', '', '2. Ábrela y pulsa «Escanear QR».'),
          el('div', '', '3. Móvil y PC en la misma red Wi-Fi.'), el('div', '', 'El QR contiene la clave: no lo compartas. Se oculta solo a los 2 minutos.'),
          pill('Copiar código', () => { api.copy(S.qr); sayS('Código copiado: pégalo en Boya Móvil si no puedes escanear.'); }));
        box.append(cv, steps); setList.append(box);
      }
      {
        const dl = el('input', 'l-search txt'); dl.type = 'text'; dl.maxLength = 140; dl.placeholder = 'usuario/boya-movil'; dl.spellcheck = false; dl.autocomplete = 'off';
        dl.value = ST.mobileRepo || ''; dl.setAttribute('aria-label', 'Repositorio de Boya Móvil');
        wireText(dl);
        dl.addEventListener('change', () => saveRepo('mobileRepo', dl));
        setList.append(row('Repositorio de Boya Móvil', dl));
        if (ST.mobileRepo) {
          setList.append(pill(S.dlQr ? 'Ocultar QR de descarga' : 'QR para descargar Boya Móvil', () => { S.dlQr = !S.dlQr; renderSettings(); }));
          if (S.dlQr) {
            const url = 'https://github.com/' + ST.mobileRepo + '/releases/latest/download/BoyaMovil.apk';
            const b2 = el('div', 'qr-box'), c2 = el('canvas', 'qr-canvas');
            try {
              const m = window.QR.matrix(url), sc = 5, q = 3, n = m.length + q * 2;
              c2.width = c2.height = n * sc; const g = c2.getContext('2d');
              g.fillStyle = '#fff'; g.fillRect(0, 0, c2.width, c2.height); g.fillStyle = '#000';
              for (let y = 0; y < m.length; y++) for (let x = 0; x < m.length; x++) if (m[y][x]) g.fillRect((x + q) * sc, (y + q) * sc, sc, sc);
            } catch { /* nada */ }
            c2.setAttribute('role', 'img'); c2.setAttribute('aria-label', 'Código QR de descarga de Boya Móvil');
            const st2 = el('div', 'qr-steps');
            st2.append(el('div', '', 'Escanéalo con la cámara del móvil: descarga el APK de Boya Móvil.'),
              el('div', '', 'Al abrirlo, Android pedirá permitir instalar desde el navegador.'), el('div', '', url));
            b2.append(c2, st2); setList.append(b2);
          }
        }
      }
      if (S.link && S.link.paired && !(S.link.hosts || []).length) setList.append(el('div', 'set-note', 'No encuentro tu red Wi-Fi: conecta el PC a ella para poder vincular.'));
      setList.append(el('div', 'set-note', 'Los avisos viajan cifrados dentro de tu red; no pasan por internet. Windows puede pedir permiso en el cortafuegos la primera vez: acepta en «Redes privadas».'));
      if (S.focusLink) { S.focusLink = false; requestAnimationFrame(() => { const gs = [...setList.querySelectorAll('.set-group')].find(g => /Boya M/.test(g.textContent) || /Boya Mobile/.test(g.textContent)); if (gs) setList.scrollTop = gs.offsetTop - 8; }); }
    }

    group('Conexiones');
    setList.append(row('Mostrar el botón de Wi-Fi', sw(ST.showWifi !== false, v => save({ showWifi: v }))));
    setList.append(row('Mostrar el botón de Bluetooth', sw(ST.showBt !== false, v => save({ showBt: v }))));
    setList.append(el('div', 'set-note', 'Los botones están en la pestaña Conexiones. Si no la quieres, ocúltala en «Pestañas visibles».'));
    setList.append(row('Avisar al conectar o desconectar dispositivos', sw(ST.toastDevices !== false, v => save({ toastDevices: v }))));
    setList.append(row('Brillo en los bordes de la isla', sw(!!ST.edgeShine, v => save({ edgeShine: v }))));

    group('Idioma');
    setList.append(row('Idioma de la interfaz', seg([['Español', 'es'], ['English', 'en']], ST.lang || 'es', v => save({ lang: v }))));

    group('Actualizaciones');
    setList.append(row('Avisar de versiones nuevas', sw(ST.updateCheck !== false, v => save({ updateCheck: v }))));
    setList.append(row('Instalar las actualizaciones solas', sw(ST.updateAuto !== false, v => save({ updateAuto: v }))));
    const repoIn = el('input', 'l-search txt'); repoIn.type = 'text'; repoIn.maxLength = 140; repoIn.placeholder = 'usuario/boya';
    repoIn.value = ST.updateRepo || ''; repoIn.setAttribute('aria-label', 'Repositorio de GitHub');
    wireText(repoIn);
    repoIn.spellcheck = false; repoIn.autocomplete = 'off';
    repoIn.addEventListener('change', () => saveRepo('updateRepo', repoIn));
    setList.append(row('Repositorio de GitHub', repoIn));
    const uAct = el('div', 'set-actions'), uMsg = el('div', 'set-note', S.upd || '');
    uAct.append(pill('Buscar ahora', async () => {
      if (normRepo(repoIn.value) !== (ST.updateRepo || '')) { await saveRepo('updateRepo', repoIn); }
      uMsg.textContent = 'Buscando…'; i18n(uMsg);
      const r = await api.updateCheck();
      S.upd = !r.ok ? (r.error === 'repo' ? 'Escribe un repositorio válido, por ejemplo usuario/boya.' : r.error === 'HTTP 404' ? 'No encuentro ninguna versión publicada. Si el repositorio es privado, hazlo público.' : 'No se pudo comprobar (' + r.error + ').')
        : r.newer ? 'Hay una versión nueva: ' + r.latest + ' (tienes la ' + r.current + ').' : 'Estás al día (' + r.current + ').';
      uMsg.textContent = S.upd; S.updNewer = !!(r.ok && r.newer); S.updCanInstall = !!(r.ok && r.canInstall); i18n(uMsg); renderSettings();
    }));
    if (S.updCanInstall) uAct.append(pill('Instalar ahora', async () => {
      uMsg.textContent = 'Descargando e instalando…'; i18n(uMsg);
      const r = await api.updateInstall();
      S.upd = r && r.ok ? 'Instalada. Boya se reinicia en unos segundos.' : 'No se pudo instalar: ' + ((r && r.error) === 'assets' ? 'esta versión no trae lo necesario para instalarse sola.' : (r && r.error) || '');
      uMsg.textContent = S.upd; i18n(uMsg);
    }));
    if (S.updNewer) uAct.append(pill('Abrir descarga', () => api.updateOpen()));
    setList.append(uAct, uMsg, el('div', 'set-note', 'Descarga la última versión de tu repositorio de GitHub (el zip, o el instalador si Boya está instalada), comprueba su huella SHA-256 y reinicia Boya. Solo se instalan versiones de ese repositorio: protege tu cuenta de GitHub con verificación en dos pasos.'));

    group('Copia de seguridad');
    const act = el('div', 'set-actions');
    act.append(
      pill('Exportar ajustes…', async () => {
        const r = await api.settingsExport();
        if (r && r.ok) sayS('Guardado en ' + r.file + '. Incluye tu tema de ntfy: no lo compartas.');
        else if (r && r.error) sayS(r.error);
      }),
      pill('Importar ajustes…', async () => {
        const r = await api.settingsImport();
        if (r && r.ok) { ST = r.settings; applyTheme(ST); renderSettings(); sayS('Ajustes importados.' + (r.skipped ? ` ${r.skipped} favorito(s) no existen en este PC.` : '')); }
        else if (r && r.error) sayS(r.error);
      }));
    setList.append(act);

    group('Uso de Boya');
    const perf = el('div', 'set-note', 'Midiendo…');
    setList.append(perf, el('div', 'set-note', 'La CPU es el porcentaje del total de tu procesador. En reposo debería quedarse cerca de 0 %.'));
    (async function perfLoop() {
      if (!perf.isConnected || island.dataset.panel !== 'settings') return;
      let r = null; try { r = await api.perf(); } catch {}
      if (!perf.isConnected) return;
      perf.textContent = r ? `CPU ${String(r.cpu).replace('.', ',')} % · Memoria ${r.mb} MB · ${r.procs} procesos` : 'No disponible';
      setTimeout(perfLoop, 3000);
    })();

    group('Música y volumen');
    const st = el('div', 'bstat');
    st.append(el('i', 'bdot ' + (S.bridge.state || '')), el('span', '', BRIDGE_TXT[S.bridge.state] || S.bridge.state));
    const bAct = el('div', 'set-actions');
    bAct.append(
      pill('Reiniciar', () => { S.bridge = { state: 'restarting' }; renderSettings(); api.bridgeRestart(); }),
      pill('Copiar diagnóstico', async () => { api.copy(await api.bridgeDiag()); sayS('Diagnóstico copiado: pégalo donde lo necesites.'); }));
    setList.append(row('Estado', st), bAct);

    foldGroups();
    setList.scrollTop = y;
    i18n(setList);
  }
  // Cada grupo de ajustes es un desplegable (la lista era enorme). Recuerda cuáles están abiertos mientras Boya está en marcha.
  function foldGroups() {
    const open = S.openGroups || (S.openGroups = new Set());
    let body = null;
    for (const k of [...setList.children]) {
      if (k.classList.contains('set-group')) {
        const key = k.dataset.key, isOpen = open.has(key);
        k.classList.add('set-fold'); k.setAttribute('role', 'button'); k.tabIndex = 0; k.setAttribute('aria-expanded', String(isOpen));
        body = el('div', 'set-body'); body.hidden = !isOpen; k.after(body);
        const toggle = (h, b) => () => {
          const now = h.getAttribute('aria-expanded') !== 'true';
          h.setAttribute('aria-expanded', String(now)); b.hidden = !now;
          if (now) open.add(key); else open.delete(key);
        };
        const t = toggle(k, body);
        k.addEventListener('click', t);
        k.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); t(); } });
      } else if (body && k !== body) body.append(k);
    }
  }
  async function openSettings() {
    try {
      const r = await api.settingsGet();
      ST = r.settings; if (r.bridge) S.bridge = r.bridge;
    } catch { return; }
    renderSettings();
  }
  api.onOpenPanel(p => {
    if (typeof p === 'string' && document.querySelector('.tabs button[data-panel="' + p + '"]')) { expand(); setPanel(p); }
  });
  api.onShortcut(a => {
    if (a === 'mute') { S.mute = !S.mute; paintVolume(); api.cmd('mute', S.mute ? 1 : 0); }
  });

  /* ---------- musica: datos ---------- */
  function setArt(src) {
    for (const el of [$('#cArt'), $('#mArt')]) {
      if (!src) { el.classList.remove('has'); el.removeAttribute('src'); continue; }
      el.onload = () => { el.classList.add('has'); if (el.id === 'mArt') setAccent(el); };
      el.src = src;
    }
    if (!src) { resetAccent(); island.style.removeProperty('--cover'); }
    else island.style.setProperty('--cover', 'url("' + src + '")'); // fondo difuminado del estilo «Now Bar»
  }

  function updateMusicLayout() {
    island.dataset.music = !S.media.has ? 'none' : (S.lyricsOn && S.lyrics.length ? 'lyrics' : 'nolyrics');
  }
  async function loadLyrics(m) {
    S.lyrics = []; S.plain = ''; S.lyricIdx = -2;
    updateMusicLayout();
    if (!S.lyricsOn) return;
    const key = m.key;
    const res = await api.lyrics({ title: m.title, artist: m.artist, duration: m.dur });
    if (S.key !== key) return;
    S.lyrics = res.synced || []; S.plain = res.plain || '';
    S.estDur = res.duration || 0;
    S.lyricIdx = -2;
    updateMusicLayout();
  }

  api.onMedia(m => {
    S.media = m; S.mediaTs = performance.now();
    if (!m.has) {
      S.key = ''; S.lyrics = []; S.plain = ''; setArt(null); updateMusicLayout();
      island.dataset.playing = 'false';
      $('#mTitle').textContent = 'Nada sonando';
      $('#mArtist').textContent = 'Reproduce algo en Spotify, YouTube…';
      $('#mApp').textContent = '';
      return;
    }
    if (m.key !== S.key) {
      if (S.cfg.toastSong && S.seenFirstTrack && m.status === 'Playing' && m.title) {
        toast({ title: m.title, text: m.artist || '', icon: '♪', builtin: true });
      }
      S.seenFirstTrack = true;
      S.key = m.key; setArt(null); S.estDur = 0; S.est = { elapsed: 0, last: performance.now() }; loadLyrics(m);
      $('#mTitle').textContent = m.title || 'Sin título';
      $('#mArtist').textContent = m.artist || m.album || '';
      $('#mApp').textContent = appName(m.app);
    }
    island.dataset.playing = String(m.status === 'Playing');
    updateMusicLayout();
  });
  api.onThumb(t => { if (t.key === S.key) setArt('data:image/png;base64,' + t.data); });

  /* ---------- bucle de pintado ---------- */
  function lyricLines() {
    const p = position() + 0.3;
    let idx = -1;
    for (let i = 0; i < S.lyrics.length; i++) { if (S.lyrics[i].t <= p) idx = i; else break; }
    return idx;
  }
  function setText(el, txt) {
    if (el.textContent === txt) return;
    el.textContent = txt;
  }
  function setCompactText(txt) {
    if (txt === S.lastCompactText) return;
    S.lastCompactText = txt;
    const el = $('#cText'); el.classList.add('swap');
    setTimeout(() => { el.textContent = txt; el.classList.remove('swap'); }, 160);
  }
  function tick() {
    pumpToasts();
    const nowT = performance.now();
    if (playing()) S.est.elapsed += Math.min(1, (nowT - (S.est.last || nowT)) / 1000);
    S.est.last = nowT;
    const clock = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: S.cfg.clockSec ? '2-digit' : undefined, hour12: S.cfg.clockFmt === '12' });
    $('#cClock').textContent = clock;
    // mientras el móvil controla el PC, el aviso manda sobre la música
    island.dataset.idle = String(!!(S.share && S.share.ctl) || (!playing() && !(S.media.has && S.cfg.pauseInfo !== 'clock')));
    // batería en la isla compacta (solo si el PC tiene y no está enchufado)
    // (con guardas: si algo de esto falla, no debe parar la letra, el texto ni la barra de progreso)
    const cb = $('#cBat'), bat = S.bat, bm = S.cfg.compactBattery || 'off';
    const sharing = !!S.share;
    if ($('#cShare')) $('#cShare').hidden = !sharing;
    island.dataset.share = sharing ? 'on' : 'off';
    const showBat = !sharing && !!cb && !!bat && !bat.charging && (bm === 'always' || (bm === 'idle' && !playing()));
    if (cb) cb.hidden = !showBat;
    island.dataset.bat = showBat ? 'on' : 'off';
    // batería del móvil (si Boya Móvil está conectado y manda la batería)
    const pcb = $('#cPhBat'), ph = (S.link && S.link.phone) || {}, pm = S.cfg.phoneBattery || 'idle';
    const showPh = !sharing && !!pcb && !!S.link && !!S.link.paired && !!ph.online && ph.bat >= 0 && (pm === 'always' || (pm === 'idle' && !playing()));
    if (pcb) pcb.hidden = !showPh;
    island.dataset.pbat = showPh ? 'on' : 'off';
    if (showPh) {
      const t = '📱 ' + ph.bat + '%' + (ph.chg ? '⚡' : '');
      if (pcb.textContent !== t) pcb.textContent = t;
      pcb.classList.toggle('low', ph.bat <= 15 && !ph.chg);
    }
    if (showBat) {
      const pct = Math.round(bat.level * 100);
      const t = '🔋 ' + pct + '%';
      if (cb.textContent !== t) cb.textContent = t;
      cb.classList.toggle('low', pct <= 20);
    }

    try { paintPill(); } catch (e) { console.error('pastillita:', e.message); }

    // letra
    const idx = lyricLines();
    if (idx !== S.lyricIdx) {
      S.lyricIdx = idx;
      const L = S.lyrics, box = $('#lyrics');
      const prev = box.querySelector('.prev'), cur = box.querySelector('.cur'), next = box.querySelector('.next');
      if (L.length) {
        setText(prev, idx > 0 ? L[idx - 1].text : '');
        setText(cur, idx >= 0 ? (L[idx].text || '♪') : '♪');
        setText(next, L[idx + 1] ? L[idx + 1].text : '');
      } else {
        setText(prev, ''); setText(next, '');
        setText(cur, S.media.has ? (S.plain ? '' : 'Sin letra sincronizada') : '');
      }
    }

    // compacta
    let txt = clock;
    if (S.media.has) {
      const im = S.cfg.compactInfo || 'both';
      txt = (im === 'title' ? [S.media.title] : im === 'artist' ? [S.media.artist || S.media.title] : [S.media.title, S.media.artist]).filter(Boolean).join(' — ');
    }
    setCompactText(txt);

    // progreso
    const dur = duration(), pos = position(), est = estimated();
    $('#barFill').style.width = dur > 0 ? (pos / dur * 100) + '%' : '0%';
    $('#tCur').textContent = (est ? '≈' : '') + fmt(pos);
    $('#tEnd').textContent = (est ? '≈' : '') + fmt(dur);
    $('#bar').style.cursor = est || !(dur > 0) ? 'default' : 'pointer';
  }
  initBattery().then(b => { S.bat = b; });
  // La isla se repinta cada 150 ms solo cuando hace falta (abierta, para la letra y la barra); compacta, cada 500 ms
  (function loop() { tick(); setTimeout(loop, island.dataset.mode === 'compact' ? 500 : 150); })();
  paintVolume();
})();
