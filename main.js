const { app, BrowserWindow, ipcMain, globalShortcut, screen, shell, Tray, Menu, nativeImage, dialog, clipboard, powerMonitor, session, desktopCapturer } = require('electron');
const { pathToFileURL } = require('url');
const os = require('os');
const { execFile, spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const http = require('http');
const { MediaBridge } = require('./media');
const { getLyrics } = require('./lyrics');
const launcher = require('./launcher');
const { NtfyClient, publish, isValidTopic } = require('./ntfy');
const { checkUpdate, isValidRepo, normRepo, fetchBuf, installUpdate, prepareInstaller, buildApplyScript, MAX_ZIP, MAX_EXE } = require('./updater');
const DEFAULT_UPDATE_REPO = 'KobaraKun/Boya-PC';
const { LinkServer, newKey, parseKey, pairPayload, lanHosts, DEFAULT_PORT: LINK_PORT } = require('./link');
const crypto = require('crypto');
const { FileOffers } = require('./files');
const { FileIn } = require('./filesin');
const { ScreenShare } = require('./screenshare');
const { SecondScreen } = require('./pant');
const { PhoneView } = require('./phoneview');
const { Control } = require('./control');
const { Asker } = require('./ask');
const { EncWatcher } = require('./encwatch');
const { FastCap } = require('./fastcap');

let lastMedia = null; // última lectura de música (para el diagnóstico)
const W = 760;
const H = 430;
let win = null;
let tray = null;
const bridge = new MediaBridge();
const ntfy = new NtfyClient();
let lastBridge = { state: 'starting', fails: 0, detail: '' };
let rebuildMenu = () => {};
let pcLocked = false, screenSharing = false, stopScreenShare = () => {}, phoneView = null, control = null, pant = null;
// Mientras el móvil controla el PC, los clics atraviesan las ventanas de Boya (salvo que uses tú el ratón): así no puede tocar sus ajustes
let ctlGuard = false, wantIgnore = true;
const INDEX_URL = pathToFileURL(path.join(__dirname, 'renderer', 'index.html')).href;

// Seguridad: solo la ventana de la propia isla puede enviar órdenes al proceso principal.
const trusted = e => {
  try { return !!win && !win.isDestroyed() && e.sender === win.webContents && String((e.senderFrame && e.senderFrame.url) || '').startsWith(INDEX_URL); }
  catch { return false; }
};
const ipcOn = (ch, fn) => ipcMain.on(ch, (e, ...a) => { if (trusted(e)) fn(e, ...a); });
const ipcHandle = (ch, fn) => ipcMain.handle(ch, (e, ...a) => { if (!trusted(e)) throw new Error('No autorizado'); return fn(e, ...a); });
let uiCrashes = 0;

process.on('uncaughtException', e => { console.error('Error:', e); });
if (!app.requestSingleInstanceLock()) { console.error('Boya ya esta abierta (mira la bandeja del sistema).'); app.exit(0); }

// Boya viene de "Islet": si no hay configuración nueva, se copia la antigua (la original no se toca).
function migrateOldConfig() {
  try {
    const dest = path.join(app.getPath('userData'), 'config.json');
    if (fs.existsSync(dest)) return;
    for (const n of ['islet', 'Islet']) {
      const src = path.join(app.getPath('appData'), n, 'config.json');
      if (src !== dest && fs.existsSync(src)) { fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(src, dest); return; }
    }
  } catch (e) { console.error('No se pudo migrar la configuración antigua:', e.message); }
}
migrateOldConfig();

function place() {
  const c = readCfg();
  const scale = c.scale || 1, pos = c.pos || 'center';
  const w = Math.round(W * scale), h = Math.round(H * scale);
  const primary = screen.getPrimaryDisplay();
  const others = screen.getAllDisplays().filter(d => d.id !== primary.id);
  const dsp = c.display >= 1 && others[c.display - 1] ? others[c.display - 1] : primary; // 0 = principal
  const { x, y, width } = dsp.bounds;
  const top = Number.isInteger(c.topOffset) && c.topOffset >= 0 && c.topOffset <= 120 ? c.topOffset : 6;
  const half = (600 * scale) / 2; // la isla expandida mide 600 px
  let cx = x + width / 2;
  if (pos === 'left') cx = x + 24 + half;
  if (pos === 'right') cx = x + width - 24 - half;
  win.setBounds({ x: Math.round(cx - w / 2), y: y + top, width: w, height: h });
  win.webContents.setZoomFactor(scale);
}
// Con una ventana debajo el ratón atraviesa la isla, y no hay que fiarse de que Windows avise a una ventana que se atraviesa: se mira dónde está.
// Solo se cuenta cuando anda por la isla ({ x, y } dentro de la ventana); al irse, null. Si lo lleva el móvil tampoco: no puede abrir Boya.
const NEAR_H = 60;
let curTimer = null, curLast = null;
function watchCursor(on) {
  clearInterval(curTimer); curTimer = null;
  if (curLast) { curLast = null; send('cursor', null); }
  if (!on) return;
  curTimer = setInterval(() => {
    try {
      if (!win || win.isDestroyed()) return;
      let p = null;
      if (win.isVisible() && !ctlGuard) {
        const c = screen.getCursorScreenPoint(), b = win.getBounds(), z = win.webContents.getZoomFactor() || 1, x = (c.x - b.x) / z, y = (c.y - b.y) / z;
        if (x >= 0 && x <= W && y >= 0 && y <= NEAR_H) p = { x, y };
      }
      if (p ? curLast && p.x === curLast.x && p.y === curLast.y : !curLast) return;
      curLast = p; send('cursor', p);
    } catch {}
  }, 80);
  curTimer.unref();
}
// Sitio de la isla cerrada, en píxeles de verdad: ahí se mira si hay una ventana debajo.
function islandZone() {
  try {
    if (!win || win.isDestroyed()) return '';
    const b = win.getBounds(), s = readCfg().scale || 1, w = Math.round(320 * s), h = Math.round(42 * s);
    const r = { x: Math.round(b.x + (b.width - w) / 2), y: b.y, width: w, height: h }, p = process.platform === 'win32' && screen.dipToScreenRect ? screen.dipToScreenRect(null, r) : r;
    return [p.x, p.y, p.width, p.height].map(Math.round).join(' ');
  } catch { return ''; }
}

function createWindow() {
  win = new BrowserWindow({
    width: W, height: H,
    frame: false, transparent: true, resizable: false, movable: false,
    skipTaskbar: true, alwaysOnTop: true, hasShadow: false,
    ...(fs.existsSync(path.join(__dirname, 'build', 'icon.png')) ? { icon: path.join(__dirname, 'build', 'icon.png') } : {}),
    focusable: false, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, webviewTag: false }
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  // La isla nunca abre ventanas ni navega a otras páginas.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, url) => { if (!String(url).startsWith(INDEX_URL)) e.preventDefault(); });
  win.setIgnoreMouseEvents(true, { forward: true });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  place();
  // Si el explorador de Windows arranca más tarde que Boya (al encender el PC), la barra de tareas puede
  // añadir un botón a la ventana: se vuelve a pedir que la oculte varias veces y cada minuto.
  const hideFromTaskbar = () => { try { if (win && !win.isDestroyed()) win.setSkipTaskbar(true); } catch {} };
  [2000, 8000, 20000, 45000].forEach(ms => setTimeout(hideFromTaskbar, ms));
  // Mantener la isla por encima de todo (Chrome maximizado, etc.): Windows puede quitar el estado «siempre encima»
  // si otra ventana lo cambia, así que se reafirma con frecuencia y sin robar el foco.
  const raise = full => {
    try {
      if (!win || win.isDestroyed() || !win.isVisible()) return;
      if (full) { win.setAlwaysOnTop(false); win.setAlwaysOnTop(true, 'screen-saver'); }
      win.moveTop();
    } catch {}
  };
  setInterval(() => raise(false), 1500).unref();
  setInterval(() => raise(true), 15000).unref();
  win.on('blur', () => raise(true));
  win.webContents.once('did-finish-load', () => { place(); sendConfig(); if (!manualHide) win.showInactive(); hideFromTaskbar(); if (lastBridge.state === 'failed') send('bridge-status', lastBridge); });
  win.webContents.on('did-fail-load', (_e, code, desc) => console.error('Fallo al cargar la interfaz:', code, desc));
  win.webContents.on('render-process-gone', (_e, d) => {
    console.error('Proceso de interfaz caido:', d.reason);
    if (++uiCrashes <= 3 && win && !win.isDestroyed()) setTimeout(() => { try { win.webContents.reload(); } catch {} }, 1000);
  });
  win.webContents.on('did-finish-load', () => { send('under', under); setTimeout(() => { uiCrashes = 0; }, 60000); });
  screen.on('display-metrics-changed', () => { if (win) place(); applyDock(); });
  screen.on('display-added', () => applyDock());
  screen.on('display-removed', () => applyDock());
}

// ---- dock (una ventana por pantalla, abajo, con las apps fijadas del Lanzador y las ventanas abiertas) ----
const docks = new Map();            // id de pantalla -> { id, win }
let pushDock = () => {};            // se define al arrancar (necesita los iconos)
let under = false;                  // ¿hay una ventana debajo de la isla?
let dockWatch = null;               // lector de ventanas abiertas
let hw = null, hwPanel = false, hwGrace = 0, hwGraceT = null, sysFirst = null;     // lector de GPU y temperaturas (solo con el panel «Equipo» abierto o con avisos de temperatura)
let lastPcBat = null;               // batería del PC (la lee la ventana); sirve para el widget del móvil
// Datos de equipo para el widget del móvil: solo se miden mientras algún widget los pide (10 min desde la última petición)
let sysLiveT = null, sysLive = 0, sysWant = 0, sysTimer2 = null, sysPct = { cpu: null }, prevCpu2 = null, sysAt = 0;
function sampleSys2() {
  const now = cpuNow(); sysAt = Date.now();
  if (prevCpu2) { const dt = now.total - prevCpu2.total, di = now.idle - prevCpu2.idle; sysPct.cpu = dt > 0 ? Math.max(0, Math.min(100, Math.round((1 - di / dt) * 100))) : 0; }
  prevCpu2 = now;
}
function wantSys() {
  sysWant = Date.now() + 10 * 60e3;
  if (!sysTimer2) {
    sampleSys2(); setTimeout(sampleSys2, 400);   // el uso se mide entre dos lecturas: la segunda, enseguida
    sysTimer2 = setInterval(() => { if (Date.now() > sysWant) { clearInterval(sysTimer2); sysTimer2 = null; prevCpu2 = null; sysPct.cpu = null; syncHw(); return; } sampleSys2(); }, 5000);
  }
  syncHw();
}
let lastHwData = null, lastHwAt = 0;
let lastFull = null, lastFullAt = 0, lastNet = null, lastNetAt = 0;
function hwSeen(m) {
  const now = Date.now(); lastHwData = m; lastHwAt = now;
  if (m && !m.partial) { lastFull = m; lastFullAt = now; }
  if (m && m.net) { lastNet = m.net; lastNetAt = now; }
}
// Lo último que se sabe. Al cambiar de ritmo el lector se reinicia y tarda unos segundos: mientras tanto vale la lectura completa anterior (hasta 20 s)
function hwNow() {
  const now = Date.now(), m = lastHwData && now - lastHwAt < 20e3 ? lastHwData : null, f = lastFull && now - lastFullAt < 20e3 ? lastFull : null;
  let r = m;
  if (f && (!m || m.partial)) {
    const g = m && m.gpu;
    r = !g ? f : { ...f, gpu: g, gpus: f.gpus && f.gpus.map(x => (x.kind === 'dedicated' && x.name === g.name ? { ...x, util: g.util ?? null, temp: g.temp ?? null, memUsed: g.memUsed ?? null } : x)) };
  }
  return r && !r.net && lastNet && now - lastNetAt < 20e3 ? { ...r, net: lastNet } : r;
}
// Gráficas que tiene el PC. La primera lectura (parcial) solo trae la NVIDIA: con esto el móvil recibe siempre las mismas, aunque alguna aún sin dato
let knownGpus = [];
function gpusNow(fresh) {
  if (fresh && !fresh.partial && fresh.gpus && fresh.gpus.length) return fresh.gpus;
  const g = fresh && fresh.gpu;
  if (!knownGpus.length) return g && g.name ? [{ name: g.name, kind: 'dedicated', util: g.util ?? null, temp: g.temp ?? null, memUsed: g.memUsed ?? null, memTotal: g.memTotal ?? null }] : [];
  return knownGpus.map(k => g && k.kind === 'dedicated' && k.name === g.name ? { ...k, util: g.util ?? null, temp: g.temp ?? null, memUsed: g.memUsed ?? null } : { ...k });
}
let hotCount = 0, lastAlert = {};   // avisos del PC al móvil: muestras seguidas calientes y último aviso de cada tipo
const DOCK_H = 330;                 // alto de la ventana del dock (deja sitio a las vistas previas)
const DOCK_URL = pathToFileURL(path.join(__dirname, 'renderer', 'dock.html')).href;
const dockRec = e => {
  try {
    for (const r of docks.values()) {
      if (r.win && !r.win.isDestroyed() && e.sender === r.win.webContents && String((e.senderFrame && e.senderFrame.url) || '').startsWith(DOCK_URL)) return r;
    }
  } catch {}
  return null;
};
function dockDisplay() { // pantalla «principal» del dock: la misma de la isla
  const c = readCfg(), primary = screen.getPrimaryDisplay();
  const others = screen.getAllDisplays().filter(d => d.id !== primary.id);
  return c.display >= 1 && others[c.display - 1] ? others[c.display - 1] : primary;
}
const displayById = id => screen.getAllDisplays().find(d => d.id === id) || null;
function placeDock(r) {
  const d = displayById(r.id);
  if (!d || !r.win || r.win.isDestroyed()) return;
  const wa = d.workArea; // por encima de la barra de tareas de Windows
  r.win.setBounds({ x: wa.x, y: wa.y + wa.height - DOCK_H, width: wa.width, height: DOCK_H });
}
function dockCfg() {
  const s = settings();
  return { look: s.look, theme: s.theme, customBg: s.customBg, customText: s.customText, accent: s.accent, hue: s.hue, glass: s.glass, shape: s.shape, anim: s.anim, dock: s.dock, dockSize: s.dockSize, dockPreview: s.dockPreview, accentRgb: s.accent === 'auto' ? coverAccent : '', lang: s.lang };
}
let coverRaw = null, coverJpg = null;  // portada de lo que suena: la original y la reducida para el widget del móvil
let coverAccent = '';               // color de la portada (acento «Auto»), para que el dock lo siga
let dockTimer = null, dockTick = 0;
function startDockTimer() {
  if (dockTimer) return;
  // posición del ratón respecto a cada dock: se muestran/ocultan y hacen zoom con ella (las ventanas dejan pasar los clics)
  dockTimer = setInterval(() => {
    if (!docks.size) return;
    const p = screen.getCursorScreenPoint(); dockTick++;
    for (const r of docks.values()) {
      if (!r.win || r.win.isDestroyed() || !r.win.isVisible()) continue;
      const b = r.win.getBounds();
      const cx = p.x - b.x, cy = p.y - b.y;
      // solo se avisa al dock cuando el ratón cambia de sitio (o cada ~2 s, por si acaso): antes eran 16 mensajes por segundo siempre
      if (r.lx !== cx || r.ly !== cy || dockTick % 30 === 0) { r.lx = cx; r.ly = cy; r.win.webContents.send('dock-cursor', { x: cx, y: cy }); }
      if (dockTick % 40 === 0) { try { r.win.moveTop(); } catch {} }
    }
  }, 60);
  dockTimer.unref();
}
function createDockFor(d) {
  const w = new BrowserWindow({
    width: 800, height: DOCK_H, frame: false, transparent: true, resizable: false, movable: false,
    skipTaskbar: true, alwaysOnTop: true, hasShadow: false, focusable: false, show: false,
    webPreferences: { preload: path.join(__dirname, 'dock-preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, webviewTag: false }
  });
  const r = { id: d.id, win: w };
  docks.set(d.id, r);
  w.setAlwaysOnTop(true, 'screen-saver');
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.webContents.on('will-navigate', e => e.preventDefault());
  w.setIgnoreMouseEvents(true, { forward: true });
  w.loadFile(path.join(__dirname, 'renderer', 'dock.html'));
  placeDock(r);
  w.webContents.once('did-finish-load', () => { placeDock(r); pushDock(); try { if (!dockHiddenByFs(r.id)) w.showInactive(); w.setSkipTaskbar(true); } catch {} });
  w.on('closed', () => { if (docks.get(d.id) === r) docks.delete(d.id); });
  w.webContents.on('render-process-gone', () => { setTimeout(() => { try { if (!w.isDestroyed()) w.webContents.reload(); } catch {} }, 1000); });
  startDockTimer();
}
// Crea/cierra los docks según los ajustes: uno en la pantalla principal y, si se quiere, uno en cada otra pantalla.
function applyDock() {
  const c = settings();
  const want = new Map();
  if (c.dock !== 'off') {
    const main = dockDisplay(); want.set(main.id, main);
    if (c.dockScreens === 'all') for (const d of screen.getAllDisplays()) want.set(d.id, d);
  }
  for (const [id, r] of [...docks]) if (!want.has(id)) { docks.delete(id); try { r.win.close(); } catch {} }
  for (const [id, d] of want) { if (!docks.has(id)) createDockFor(d); else placeDock(docks.get(id)); }
  if (!docks.size) { clearInterval(dockTimer); dockTimer = null; }
  if (dockWatch) dockWatch.setModes({ list: docks.size > 0 && c.dockRunning, fs: c.hideFullscreen, under: c.tuck ? islandZone() : '' });
  pushDock();
  applyFs();
}
// Si hay una app a pantalla completa (juego, vídeo, F11…), la isla y el dock de ESA pantalla se esconden
// y vuelven solos al salir. Las de otras pantallas siguen visibles.
let fsDisp = null;                  // id de la pantalla con una app a pantalla completa
// Esconder Boya a mano (atajo o bandeja): isla y docks desaparecen hasta volver a pulsarlo. No se guarda: al reiniciar vuelve a verse.
let manualHide = false;
const bgImageFile = () => path.join(app.getPath('userData'), 'fondo.jpg');
function toggleHidden() { manualHide = !manualHide; applyFs(); rebuildMenu(); return manualHide; }
const dockHiddenByFs = id => manualHide || (settings().hideFullscreen && fsDisp !== null && fsDisp === id);
function applyFs() {
  const hide = settings().hideFullscreen && fsDisp !== null;
  try {
    if (win && !win.isDestroyed()) {
      const off = manualHide || (hide && fsDisp === dockDisplay().id);
      if (off && win.isVisible()) win.hide();
      else if (!off && !win.isVisible() && !win.webContents.isLoading()) { win.showInactive(); win.setSkipTaskbar(true); }
    }
  } catch {}
  for (const r of docks.values()) {
    try {
      if (!r.win || r.win.isDestroyed() || r.win.webContents.isLoading()) continue;
      const off = manualHide || (hide && r.id === fsDisp);
      if (off && r.win.isVisible()) r.win.hide();
      else if (!off && !r.win.isVisible()) { r.win.showInactive(); r.win.setSkipTaskbar(true); }
    } catch {}
  }
}

// ---- ajustes ----
const CLIP_EXCLUDE_DEFAULT = ['keepass', 'keepassxc', 'bitwarden', '1password', 'lastpass', 'dashlane', 'nordpass', 'keeper', 'proton pass', 'protonpass', 'roboform', 'enpass'];
const cleanProgs = l => (Array.isArray(l) ? l : []).map(x => String(x || '').toLowerCase().trim()).filter((x, i, a) => x && x.length <= 40 && /^[a-z0-9 ._-]+$/.test(x) && a.indexOf(x) === i).slice(0, 30);
const GLOW_COLORS = ['auto', 'off', 'custom', 'violet', 'blue', 'green', 'pink', 'orange', 'red'];
const GLOW_POS = ['tl', 't', 'tr', 'l', 'c', 'r', 'bl', 'b', 'br'];
// Destello del estilo «Móvil»: por pestaña, un color y una posición. Lo desconocido se descarta.
function cleanGlow(g) {
  const o = {};
  if (!g || typeof g !== 'object' || Array.isArray(g)) return o;
  for (const id of TAB_IDS) {
    const v = g[id]; if (!v || typeof v !== 'object') continue;
    const e = {};
    if (GLOW_COLORS.includes(v.c)) e.c = v.c;
    if (GLOW_POS.includes(v.p)) e.p = v.p;
    const n = (x, a, b) => Number.isFinite(x) ? Math.round(Math.min(b, Math.max(a, x))) : undefined;
    if (v.r === 'live' || v.r === 'fixed') e.r = v.r;
    for (const [k, a, b] of [['h', 0, 359], ['i', 0, 100], ['s', 20, 150], ['f', 0, 100]]) { const q = n(v[k], a, b); if (q !== undefined) e[k] = q; }
    if (Object.keys(e).length) o[id] = e;
  }
  return o;
}
const ACCENTS_OK = ['auto', 'violet', 'blue', 'green', 'pink', 'orange', 'red', 'custom'];
const THEMES_OK = ['dark', 'translucent', 'light', 'contrast', 'custom', 'auto-time', 'auto-system'];
const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const BGS_OK = ['default', 'duo', 'plain', 'image'], BGDIM_OK = [0.35, 0.55, 0.75], BGBLUR_OK = [0, 4, 8, 14];
const COMPACT_ITEMS = ['bat', 'pbat', 'eq', 'clock'];
const normCompactOrder = o => { const a = Array.isArray(o) ? o.filter((x, i) => COMPACT_ITEMS.includes(x) && o.indexOf(x) === i) : []; return [...a, ...COMPACT_ITEMS.filter(x => !a.includes(x))]; };
const ANIMS_OK = ['normal', 'fast', 'off'];
const FONTS_OK = ['system', 'round', 'tech', 'mono', 'classic'], ICONS_OK = ['thin', 'normal', 'bold', 'filled'];
const ANIM_OPEN_OK = ['spring', 'smooth', 'fade'], ANIM_PANEL_OK = ['slide', 'fade', 'none'];
const HIDEABLE_TABS = ['sound', 'bright', 'output', 'conn', 'apps', 'launcher', 'phone', 'system']; // Música y Ajustes siempre visibles
const TAB_IDS = ['music', 'sound', 'bright', 'output', 'conn', 'apps', 'launcher', 'phone', 'system', 'settings'];
const COVERS_OK = ['small', 'normal', 'large', 'round', 'off'];
// Una pestaña que falta (por ejemplo una nueva) se coloca justo detrás de la que la precede en el orden original.
const normOrder = a => {
  const l = Array.isArray(a) ? [...new Set(a.filter(t => TAB_IDS.includes(t)))] : [];
  TAB_IDS.forEach((id, k) => {
    if (l.includes(id)) return;
    let at = -1;
    for (let j = k - 1; j >= 0 && at < 0; j--) at = l.indexOf(TAB_IDS[j]);
    if (at < 0) l.push(id); else l.splice(at + 1, 0, id);
  });
  return l;
};
// Lista de textos: sin repetidos (sin distinguir mayúsculas), sin caracteres de control, con tope de cantidad y de longitud.
function cleanList(a, max, len) {
  if (!Array.isArray(a)) return [];
  const out = [], seen = new Set();
  for (const x of a) {
    if (typeof x !== 'string') continue;
    const t = x.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, len);
    if (t && !seen.has(t.toLowerCase())) { seen.add(t.toLowerCase()); out.push(t); }
    if (out.length >= max) break;
  }
  return out;
}
const cleanApps = a => (Array.isArray(a) ? [...new Set(a.filter(n => typeof n === 'string' && n.length > 0 && n.length <= 80))].slice(0, 60) : []);
// ventana del móvil y control: valores posibles
const CTL_IDLE = [2, 5, 10, 15], PV_SIZES = ['small', 'medium', 'large', 'last'], PV_BAR = ['back', 'home', 'recents', 'notif', 'top', 'full'], PV_RIGHT = ['back', 'hold', 'none'], PV_MIDDLE = ['home', 'recents', 'none'];
const DEFAULT_KEYS = { toggle: 'Control+Alt+T', launcher: 'Control+Alt+L', mute: '', hide: 'Control+Alt+H' };
const ACCEL = /^((Control|Alt|Shift|Super)\+){1,3}([A-Z0-9]|F([1-9]|1[0-9]|2[0-4])|Space|Up|Down|Left|Right|Return|Tab|Home|End|PageUp|PageDown|Insert)$/;

function settings() {
  const c = readCfg();
  return {
    autostart: !!c.autostart,
    scale: c.scale || 1,
    pos: c.pos || 'center',
    theme: THEMES_OK.includes(c.theme) ? c.theme : 'dark',
    customBg: HEX_RE.test(c.customBg) ? c.customBg : '#101018',
    customText: HEX_RE.test(c.customText) ? c.customText : '#f4f4f6',
    bgStyle: BGS_OK.includes(c.bgStyle) ? c.bgStyle : 'default',
    bg2: HEX_RE.test(c.bg2) ? c.bg2 : '#2563eb',
    bgDim: BGDIM_OK.includes(c.bgDim) ? c.bgDim : 0.55,
    bgBlur: BGBLUR_OK.includes(c.bgBlur) ? c.bgBlur : 14,
    bgImage: !!c.bgImage && fs.existsSync(bgImageFile()),
    compactOrder: normCompactOrder(c.compactOrder),
    compactCoverSide: c.compactCoverSide === 'right' ? 'right' : 'left',
    accent: ACCENTS_OK.includes(c.accent) ? c.accent : 'auto',
    hue: Number.isInteger(c.hue) && c.hue >= 0 && c.hue < 360 ? c.hue : 210,
    glass: typeof c.glass === 'number' && c.glass >= 0.3 && c.glass <= 0.95 ? c.glass : 0.64,
    anim: ANIMS_OK.includes(c.anim) ? c.anim : 'normal',
    font: FONTS_OK.includes(c.font) ? c.font : 'system',
    iconStyle: ICONS_OK.includes(c.iconStyle) ? c.iconStyle : 'normal',
    animOpen: ANIM_OPEN_OK.includes(c.animOpen) ? c.animOpen : 'spring',
    animPanel: ANIM_PANEL_OK.includes(c.animPanel) ? c.animPanel : 'slide',
    coverStyle: COVERS_OK.includes(c.coverStyle) ? c.coverStyle : 'normal',
    musicStyle: c.musicStyle === 'classic' ? 'classic' : 'now',
    tabStyle: ['classic', 'line'].includes(c.tabStyle) ? c.tabStyle : 'pills',
    look: c.look === 'movil' ? 'movil' : 'classic',
    glow: cleanGlow(c.glow),
    tabOrder: normOrder(c.tabOrder),
    appsHidden: cleanApps(c.appsHidden),
    appsOnlyActive: c.appsOnlyActive === true,
    appsIcons: c.appsIcons !== false,
    phoneBlockedApps: cleanList(c.phoneBlockedApps, 60, 60),
    phoneBlockWords: cleanList(c.phoneBlockWords, 30, 40),
    phoneSeen: cleanList(c.phoneSeen, 40, 60),
    phonePauseUntil: Number.isFinite(c.phonePauseUntil) && c.phonePauseUntil > Date.now() ? c.phonePauseUntil : 0,
    showWifi: c.showWifi !== false,
    showBt: c.showBt !== false,
    toastDevices: c.toastDevices !== false,
    edgeShine: c.edgeShine === true,
    updateCheck: c.updateCheck !== false,
    updateAuto: c.updateAuto !== false,
    updateRepo: c.updateRepo === undefined ? DEFAULT_UPDATE_REPO : (isValidRepo(normRepo(c.updateRepo)) ? normRepo(c.updateRepo) : ''),
    mobileRepo: isValidRepo(normRepo(c.mobileRepo)) ? normRepo(c.mobileRepo) : '',
    lang: ['es', 'en'].includes(c.lang) ? c.lang : 'es',
    hiddenTabs: Array.isArray(c.hiddenTabs) ? [...new Set(c.hiddenTabs.filter(t => HIDEABLE_TABS.includes(t)))] : [],
    shape: c.shape || 'round',
    toastSong: c.toastSong !== false,
    lyrics: c.lyrics !== false,
    collapseMs: Number.isInteger(c.collapseMs) && c.collapseMs >= 0 && c.collapseMs <= 60000 ? c.collapseMs : 2000,
    compactBattery: ['off', 'idle', 'always'].includes(c.compactBattery) ? c.compactBattery : 'off',
    phoneBattery: ['off', 'idle', 'always'].includes(c.phoneBattery) ? c.phoneBattery : 'idle',
    dock: ['off', 'auto', 'always'].includes(c.dock) ? c.dock : 'auto',
    dockSize: ['small', 'normal', 'large'].includes(c.dockSize) ? c.dockSize : 'normal',
    dockRunning: c.dockRunning !== false,
    dockPreview: c.dockPreview !== false,
    dockScreens: c.dockScreens === 'main' ? 'main' : 'all',
    dockOther: c.dockOther === 'all' ? 'all' : 'local',
    hideFullscreen: c.hideFullscreen !== false,
    tuck: c.tuck !== false,             // encogerse a una pastillita con una ventana debajo
    remoteCfg: c.remoteCfg !== false,
    remoteAct: c.remoteAct !== false,
    acceptFiles: c.acceptFiles !== false,
    remotePower: c.remotePower !== false,
    screenShare: c.screenShare !== false,
    screenGpu: c.screenGpu !== false,
    extScreen: c.extScreen !== false,   // el móvil como segunda pantalla (además hay que instalar el monitor virtual)
    phoneView: c.phoneView !== false,
    remoteControl: c.remoteControl === true,   // controlar el PC desde el móvil: apagado de serie
    ctlIdle: CTL_IDLE.includes(c.ctlIdle) ? c.ctlIdle : 5,   // minutos sin usarlo; no hay «nunca», y solo se cambia aquí
    pvSize: PV_SIZES.includes(c.pvSize) ? c.pvSize : 'last',
    pvOnTop: c.pvOnTop === true,
    pvHide: Array.isArray(c.pvHide) ? PV_BAR.filter(k => c.pvHide.includes(k)) : [],
    pvWheel: Number.isFinite(c.pvWheel) ? Math.min(3, Math.max(0.3, c.pvWheel)) : 1,
    pvRight: PV_RIGHT.includes(c.pvRight) ? c.pvRight : 'back',
    pvMiddle: PV_MIDDLE.includes(c.pvMiddle) ? c.pvMiddle : 'none',
    sendToMenu: c.sendToMenu !== false,
    pcAlertBat: c.pcAlertBat !== false,
    pcAlertTemp: c.pcAlertTemp !== false,
    pcAlertDl: c.pcAlertDl === true,
    pcAlertPower: c.pcAlertPower === true,
    clipSync: c.clipSync === true,
    clipSkipPwd: c.clipSkipPwd !== false,
    clipExclude: Array.isArray(c.clipExclude) ? cleanProgs(c.clipExclude) : CLIP_EXCLUDE_DEFAULT,
    compactClock: c.compactClock !== false,
    expandOn: c.expandOn === 'hover' ? 'hover' : 'click',
    pauseInfo: c.pauseInfo === 'clock' ? 'clock' : 'song',
    wheelVolume: c.wheelVolume === true,
    hideIdle: c.hideIdle === true,
    compactInfo: ['both', 'title', 'artist'].includes(c.compactInfo) ? c.compactInfo : 'both',
    compactWidth: ['narrow', 'normal', 'wide'].includes(c.compactWidth) ? c.compactWidth : 'normal',
    clockFmt: c.clockFmt === '12' ? '12' : '24',
    clockSec: c.clockSec === true,
    topOffset: Number.isInteger(c.topOffset) && c.topOffset >= 0 && c.topOffset <= 120 ? c.topOffset : 6,
    display: Number.isInteger(c.display) && c.display >= 0 && c.display <= 9 ? c.display : 0,
    displays: screen.getAllDisplays().length,
    compactCover: c.compactCover !== false,
    compactEq: c.compactEq !== false,
    showVolume: c.showVolume !== false,
    showBright: c.showBright !== false,
    toastAudio: c.toastAudio !== false,
    toastPhone: c.toastPhone !== false,
    toastMs: c.toastMs === undefined ? 3500 : c.toastMs,
    lowBattery: c.lowBattery !== false,
    keys: { ...DEFAULT_KEYS, ...(c.keys || {}) }
  };
}

// Deja pasar solo valores conocidos y del tipo correcto
function cleanPatch(p) {
  const o = {};
  if (!p || typeof p !== 'object') return o;
  if (typeof p.autostart === 'boolean') o.autostart = p.autostart;
  if ([0.85, 1, 1.2, 1.4].includes(p.scale)) o.scale = p.scale;
  if (['center', 'left', 'right'].includes(p.pos)) o.pos = p.pos;
  if (THEMES_OK.includes(p.theme)) o.theme = p.theme;
  for (const k of ['customBg', 'customText', 'bg2']) if (HEX_RE.test(p[k])) o[k] = p[k].toLowerCase();
  if (BGS_OK.includes(p.bgStyle)) o.bgStyle = p.bgStyle;
  if (BGDIM_OK.includes(p.bgDim)) o.bgDim = p.bgDim;
  if (BGBLUR_OK.includes(p.bgBlur)) o.bgBlur = p.bgBlur;
  if (Array.isArray(p.compactOrder)) o.compactOrder = normCompactOrder(p.compactOrder);
  if (p.compactCoverSide === 'left' || p.compactCoverSide === 'right') o.compactCoverSide = p.compactCoverSide;
  if (ACCENTS_OK.includes(p.accent)) o.accent = p.accent;
  if (Number.isInteger(p.hue) && p.hue >= 0 && p.hue < 360) o.hue = p.hue;
  if (typeof p.glass === 'number' && p.glass >= 0.3 && p.glass <= 0.95) o.glass = Math.round(p.glass * 100) / 100;
  if (ANIMS_OK.includes(p.anim)) o.anim = p.anim;
  if (FONTS_OK.includes(p.font)) o.font = p.font;
  if (ICONS_OK.includes(p.iconStyle)) o.iconStyle = p.iconStyle;
  if (ANIM_OPEN_OK.includes(p.animOpen)) o.animOpen = p.animOpen;
  if (ANIM_PANEL_OK.includes(p.animPanel)) o.animPanel = p.animPanel;
  if (COVERS_OK.includes(p.coverStyle)) o.coverStyle = p.coverStyle;
  if (['now', 'classic'].includes(p.musicStyle)) o.musicStyle = p.musicStyle;
  if (['pills', 'classic', 'line'].includes(p.tabStyle)) o.tabStyle = p.tabStyle;
  if (p.look === 'movil' || p.look === 'classic') o.look = p.look;
  if (p.glow && typeof p.glow === 'object') o.glow = cleanGlow(p.glow);
  if (Array.isArray(p.tabOrder)) o.tabOrder = normOrder(p.tabOrder);
  if (Array.isArray(p.appsHidden)) o.appsHidden = cleanApps(p.appsHidden);
  if (typeof p.appsOnlyActive === 'boolean') o.appsOnlyActive = p.appsOnlyActive;
  if (typeof p.appsIcons === 'boolean') o.appsIcons = p.appsIcons;
  if (Array.isArray(p.phoneBlockedApps)) o.phoneBlockedApps = cleanList(p.phoneBlockedApps, 60, 60);
  if (Array.isArray(p.phoneBlockWords)) o.phoneBlockWords = cleanList(p.phoneBlockWords, 30, 40);
  if (Array.isArray(p.phoneSeen) && p.phoneSeen.length === 0) o.phoneSeen = [];
  if (typeof p.phonePauseUntil === 'number' && Number.isFinite(p.phonePauseUntil)) o.phonePauseUntil = p.phonePauseUntil <= Date.now() ? 0 : Math.min(p.phonePauseUntil, Date.now() + 7 * 24 * 3600 * 1000);
  for (const k of ['showWifi', 'showBt', 'toastDevices', 'edgeShine']) if (typeof p[k] === 'boolean') o[k] = p[k];
  if (typeof p.updateCheck === 'boolean') o.updateCheck = p.updateCheck;
  if (typeof p.updateAuto === 'boolean') o.updateAuto = p.updateAuto;
  if (typeof p.updateRepo === 'string') o.updateRepo = isValidRepo(normRepo(p.updateRepo)) ? normRepo(p.updateRepo) : '';
  if (typeof p.mobileRepo === 'string') o.mobileRepo = isValidRepo(normRepo(p.mobileRepo)) ? normRepo(p.mobileRepo) : '';
  if (['es', 'en'].includes(p.lang)) o.lang = p.lang;
  if (Array.isArray(p.hiddenTabs)) o.hiddenTabs = [...new Set(p.hiddenTabs.filter(t => HIDEABLE_TABS.includes(t)))];
  if (['round', 'square'].includes(p.shape)) o.shape = p.shape;
  if (typeof p.toastSong === 'boolean') o.toastSong = p.toastSong;
  if (typeof p.lyrics === 'boolean') o.lyrics = p.lyrics;
  if (Number.isInteger(p.collapseMs) && p.collapseMs >= 0 && p.collapseMs <= 60000) o.collapseMs = p.collapseMs;
  if (['off', 'idle', 'always'].includes(p.compactBattery)) o.compactBattery = p.compactBattery;
  if (['off', 'idle', 'always'].includes(p.phoneBattery)) o.phoneBattery = p.phoneBattery;
  if (['off', 'auto', 'always'].includes(p.dock)) o.dock = p.dock;
  if (['small', 'normal', 'large'].includes(p.dockSize)) o.dockSize = p.dockSize;
  if (typeof p.dockRunning === 'boolean') o.dockRunning = p.dockRunning;
  if (typeof p.dockPreview === 'boolean') o.dockPreview = p.dockPreview;
  if (['main', 'all'].includes(p.dockScreens)) o.dockScreens = p.dockScreens;
  if (['local', 'all'].includes(p.dockOther)) o.dockOther = p.dockOther;
  if (typeof p.hideFullscreen === 'boolean') o.hideFullscreen = p.hideFullscreen;
  if (typeof p.tuck === 'boolean') o.tuck = p.tuck;
  if (typeof p.remoteCfg === 'boolean') o.remoteCfg = p.remoteCfg;
  if (typeof p.remoteAct === 'boolean') o.remoteAct = p.remoteAct;
  if (typeof p.acceptFiles === 'boolean') o.acceptFiles = p.acceptFiles;
  if (typeof p.remotePower === 'boolean') o.remotePower = p.remotePower;
  if (typeof p.screenShare === 'boolean') o.screenShare = p.screenShare;
  if (typeof p.screenGpu === 'boolean') o.screenGpu = p.screenGpu;
  if (typeof p.extScreen === 'boolean') o.extScreen = p.extScreen;
  if (typeof p.phoneView === 'boolean') o.phoneView = p.phoneView;
  if (typeof p.remoteControl === 'boolean') o.remoteControl = p.remoteControl;
  if (CTL_IDLE.includes(p.ctlIdle)) o.ctlIdle = p.ctlIdle;
  if (PV_SIZES.includes(p.pvSize)) o.pvSize = p.pvSize;
  if (typeof p.pvOnTop === 'boolean') o.pvOnTop = p.pvOnTop;
  if (Array.isArray(p.pvHide)) o.pvHide = PV_BAR.filter(k => p.pvHide.includes(k));
  if (typeof p.pvWheel === 'number' && p.pvWheel >= 0.3 && p.pvWheel <= 3) o.pvWheel = p.pvWheel;
  if (PV_RIGHT.includes(p.pvRight)) o.pvRight = p.pvRight;
  if (PV_MIDDLE.includes(p.pvMiddle)) o.pvMiddle = p.pvMiddle;
  if (typeof p.sendToMenu === 'boolean') o.sendToMenu = p.sendToMenu;
  if (Array.isArray(p.clipExclude)) o.clipExclude = cleanProgs(p.clipExclude);
  for (const k of ['pcAlertBat', 'pcAlertTemp', 'pcAlertDl', 'pcAlertPower', 'clipSync', 'clipSkipPwd']) if (typeof p[k] === 'boolean') o[k] = p[k];
  if (['click', 'hover'].includes(p.expandOn)) o.expandOn = p.expandOn;
  if (['song', 'clock'].includes(p.pauseInfo)) o.pauseInfo = p.pauseInfo;
  if (['both', 'title', 'artist'].includes(p.compactInfo)) o.compactInfo = p.compactInfo;
  if (['narrow', 'normal', 'wide'].includes(p.compactWidth)) o.compactWidth = p.compactWidth;
  if (['24', '12'].includes(p.clockFmt)) o.clockFmt = p.clockFmt;
  if (Number.isInteger(p.topOffset) && p.topOffset >= 0 && p.topOffset <= 120) o.topOffset = p.topOffset;
  if (Number.isInteger(p.display) && p.display >= 0 && p.display <= 9) o.display = p.display;
  for (const k of ['wheelVolume', 'hideIdle', 'clockSec', 'compactClock', 'compactCover', 'compactEq', 'showVolume', 'showBright', 'toastAudio', 'toastPhone']) {
    if (typeof p[k] === 'boolean') o[k] = p[k];
  }
  if (typeof p.lowBattery === 'boolean') o.lowBattery = p.lowBattery;
  if (typeof p.toastMs === 'number' && Number.isFinite(p.toastMs) && p.toastMs >= 0 && p.toastMs <= 60000) o.toastMs = p.toastMs;
  if (p.keys && typeof p.keys === 'object') {
    const k = {};
    for (const name of Object.keys(DEFAULT_KEYS)) {
      const v = p.keys[name];
      if (typeof v === 'string' && (v === '' || ACCEL.test(v))) k[name] = v;
    }
    if (Object.keys(k).length) o.keys = k;
  }
  return o;
}

function hasDuplicateKeys(keys) {
  const used = Object.values(keys).filter(Boolean);
  return new Set(used).size !== used.length;
}

function registerShortcuts() {
  globalShortcut.unregisterAll();
  const keys = settings().keys, bad = [];
  const actions = {
    toggle: () => send('toggle'),
    launcher: () => send('open-panel', 'launcher'),
    mute: () => send('shortcut', 'mute'),
    hide: () => toggleHidden()
  };
  for (const [name, fn] of Object.entries(actions)) {
    const acc = keys[name];
    if (!acc) continue;
    let ok = false;
    try { ok = globalShortcut.register(acc, fn); } catch {}
    if (!ok) bad.push(name);
  }
  return bad;
}

const KEY_NAMES = { toggle: 'mostrar/ocultar', launcher: 'abrir el lanzador', mute: 'silenciar', hide: 'esconder Boya' };

function applySettings(raw) {
  const patch = cleanPatch(raw);
  const cur = readCfg();
  if (patch.keys) {
    patch.keys = { ...DEFAULT_KEYS, ...(cur.keys || {}), ...patch.keys };
    if (hasDuplicateKeys(patch.keys)) return { error: 'Dos atajos no pueden usar la misma combinación.', settings: settings() };
  }
  writeCfg({ ...cur, ...patch });
  if (patch.remoteControl === false && control) control.stop('Lo has desactivado en Ajustes');
  if (phoneView && Object.keys(patch).some(k => k.startsWith('pv'))) phoneView.config();
  if (patch.phoneView === false && phoneView) phoneView.stop('Has desactivado ver la pantalla del móvil');
  if (patch.extScreen === false) stopScreenShare('Has apagado la segunda pantalla', true);
  if (patch.screenShare === false) stopScreenShare('Has desactivado ver la pantalla del PC');
  if (patch.keys) {
    const bad = registerShortcuts();
    if (bad.length) {
      writeCfg(cur); registerShortcuts();
      return { error: `No se pudo usar ese atajo para ${KEY_NAMES[bad[0]]}: otro programa lo tiene en uso.`, settings: settings() };
    }
  }
  if (patch.autostart !== undefined) applyAutostart(patch.autostart);
  place(); applyDock(); sendConfig(); rebuildMenu();
  return { settings: settings() };
}

// ---- control remoto de ajustes desde Boya Móvil (mensajes cfg-get / cfg-set del enlace cifrado) ----
// El móvil recibe un esquema (qué ajustes hay, de qué tipo y con qué opciones) y los valores actuales, y devuelve
// cambios que pasan por la misma validación (cleanPatch) que los de la ventana de ajustes. Solo entran estas claves:
// NO se pueden tocar desde el móvil los atajos, los repositorios de actualización, las rutas de apps y favoritos,
// las apps bloqueadas, el orden de pestañas, la clave del enlace ni el cortafuegos.
const TABS_LBL = [['Sonido', 'sound'], ['Brillo', 'bright'], ['Salida', 'output'], ['Conexiones', 'conn'], ['Apps', 'apps'], ['Lanzador', 'launcher'], ['Móvil', 'phone'], ['Equipo', 'system']];
const SW = (k, l) => ({ k, t: 'bool', l });
const SG = (k, l, o) => ({ k, t: 'seg', l, o });
const NM = (k, l, min, max, step, f, u) => ({ k, t: 'num', l, min, max, step, f, u });
const REMOTE_SCHEMA = [
  { id: 'look', t: 'Aspecto', items: [
    SG('theme', 'Tema', [['Oscuro', 'dark'], ['Translúcido', 'translucent'], ['Claro', 'light'], ['Alto contraste', 'contrast'], ['Propio', 'custom'], ['Auto (hora)', 'auto-time'], ['Auto (sistema)', 'auto-system']]),
    SG('accent', 'Color de acento', [['Auto (portada)', 'auto'], ['Violeta', 'violet'], ['Azul', 'blue'], ['Verde', 'green'], ['Rosa', 'pink'], ['Naranja', 'orange'], ['Rojo', 'red'], ['Personalizado', 'custom']]),
    NM('hue', 'Tono personalizado', 0, 359, 1, 1, '°'),
    NM('glass', 'Transparencia del cristal', 0.3, 0.95, 0.01, 0.01, '%'),
    SG('shape', 'Forma', [['Redonda', 'round'], ['Cuadrada', 'square']]),
    SG('anim', 'Animaciones', [['Normal', 'normal'], ['Rápidas', 'fast'], ['Sin animar', 'off']]),
    SG('animOpen', 'Al abrir y cerrar la isla', [['Con rebote', 'spring'], ['Suave', 'smooth'], ['Fundido', 'fade']]),
    SG('animPanel', 'Al cambiar de pestaña', [['Deslizar', 'slide'], ['Fundido', 'fade'], ['Nada', 'none']]),
    SG('scale', 'Tamaño', [['Pequeño', 0.85], ['Normal', 1], ['Grande', 1.2], ['Muy grande', 1.4]]),
    SG('bgStyle', 'Fondo de la isla', [['Normal', 'default'], ['Dos colores', 'duo'], ['Liso', 'plain'], ['Imagen', 'image']]),
    SG('compactCoverSide', 'Portada en la isla compacta', [['Izquierda', 'left'], ['Derecha', 'right']]),
    SG('font', 'Fuente', [['Windows', 'system'], ['Redonda', 'round'], ['Técnica', 'tech'], ['Mono', 'mono'], ['Clásica', 'classic']]),
    SG('iconStyle', 'Iconos de las pestañas', [['Finos', 'thin'], ['Normales', 'normal'], ['Gruesos', 'bold'], ['Rellenos', 'filled']]),
    SG('look', 'Estilo de la isla', [['Clásico', 'classic'], ['Móvil', 'movil']]),
    SG('tabStyle', 'Estilo de las pestañas', [['Círculos', 'pills'], ['Clásico', 'classic'], ['Subrayado', 'line']]),
    SG('musicStyle', 'Estilo del panel de música', [['Now Bar', 'now'], ['Clásico', 'classic']]),
    SG('coverStyle', 'Portada', [['Pequeña', 'small'], ['Normal', 'normal'], ['Grande', 'large'], ['Redonda', 'round'], ['Sin portada', 'off']]),
    SW('edgeShine', 'Brillo en el borde'), SW('lyrics', 'Mostrar letra de canciones')] },
  { id: 'pos', t: 'Posición', items: [
    SG('pos', 'Posición en la pantalla', [['Centro', 'center'], ['Izquierda', 'left'], ['Derecha', 'right']]),
    NM('topOffset', 'Separación del borde superior', 0, 120, 1, 1, ' px'),
    SG('display', 'Pantalla de la isla', [['Principal', 0], ['Pantalla 2', 1]])] },
  { id: 'behav', t: 'Comportamiento', items: [
    SG('expandOn', 'Abrir la isla', [['Al hacer clic', 'click'], ['Al pasar el ratón', 'hover']]),
    NM('collapseMs', 'Cerrarse tras', 0, 60000, 500, 1000, ' s'),
    SW('wheelVolume', 'Rueda del ratón = volumen'), SW('hideIdle', 'Ocultar la isla si no suena nada'),
    SW('hideFullscreen', 'Esconder con apps a pantalla completa'), SW('tuck', 'Encogerse con una ventana debajo'), SW('autostart', 'Iniciar con Windows')] },
  { id: 'tabs', t: 'Pestañas visibles', items: [{ k: 'hiddenTabs', t: 'multi', l: 'Pestañas', inv: true, o: TABS_LBL }] },
  { id: 'compact', t: 'Isla compacta', items: [
    SG('compactInfo', 'Texto', [['Título y artista', 'both'], ['Título', 'title'], ['Artista', 'artist']]),
    SG('compactWidth', 'Ancho', [['Estrecha', 'narrow'], ['Normal', 'normal'], ['Ancha', 'wide']]),
    SG('pauseInfo', 'En pausa muestra', [['Canción', 'song'], ['Reloj', 'clock']]),
    SW('compactCover', 'Portada'), SW('compactEq', 'Ecualizador'), SW('compactClock', 'Reloj'),
    SG('clockFmt', 'Formato de hora', [['24 h', '24'], ['12 h', '12']]), SW('clockSec', 'Mostrar segundos'),
    SG('compactBattery', 'Batería del PC', [['No', 'off'], ['En pausa', 'idle'], ['Siempre', 'always']]),
    SG('phoneBattery', 'Batería del móvil', [['No', 'off'], ['En pausa', 'idle'], ['Siempre', 'always']])] },
  { id: 'alerts', t: 'Avisos', items: [
    SG('toastMs', 'Duración de los avisos', [['2 s', 2000], ['3,5 s', 3500], ['6 s', 6000], ['10 s', 10000], ['Hasta clic', 0]]),
    SW('toastSong', 'Aviso al cambiar de canción'), SW('toastAudio', 'Avisos de volumen/dispositivo de audio'), SW('toastPhone', 'Avisos del móvil'),
    SW('toastDevices', 'Avisos de dispositivos'), SW('lowBattery', 'Aviso de batería baja'),
    SW('showVolume', 'Barra de volumen'), SW('showBright', 'Barra de brillo'), SW('showWifi', 'Icono de Wi-Fi'), SW('showBt', 'Icono de Bluetooth')] },
  { id: 'dock', t: 'Dock', items: [
    SG('dock', 'Dock', [['Apagado', 'off'], ['Auto-ocultar', 'auto'], ['Siempre visible', 'always']]),
    SG('dockSize', 'Tamaño', [['Pequeño', 'small'], ['Normal', 'normal'], ['Grande', 'large']]),
    SW('dockRunning', 'Mostrar las apps abiertas'), SW('dockPreview', 'Vista previa de ventanas'),
    SG('dockScreens', 'Pantallas', [['Solo la principal', 'main'], ['Todas', 'all']]),
    SG('dockOther', 'En las otras pantallas', [['Solo apps de esa pantalla', 'local'], ['Todas las del dock', 'all']])] },
  { id: 'apps', t: 'Apps (volumen)', items: [SW('appsOnlyActive', 'Solo apps con sonido'), SW('appsIcons', 'Mostrar iconos')] },
  { id: 'pcalerts', t: 'Avisos del PC al móvil', items: [SW('pcAlertBat', 'Batería del PC baja'), SW('pcAlertTemp', 'Temperatura alta'), SW('pcAlertDl', 'Descarga terminada'), SW('pcAlertPower', 'PC suspendido o apagado')] },
  { id: 'clip', t: 'Portapapeles compartido', items: [SW('clipSync', 'Enviar al móvil lo que copio en el PC'), SW('clipSkipPwd', 'No enviar lo que parezca una contraseña')] },
  { id: 'phone', t: 'Avisos del móvil', items: [{ k: 'phoneBlockWords', t: 'list', l: 'Palabras que bloquean un aviso', max: 30, len: 40 }] },
  { id: 'sys', t: 'Idioma y actualizaciones', items: [
    SG('lang', 'Idioma', [['Español', 'es'], ['English', 'en']]),
    SW('updateCheck', 'Buscar actualizaciones'), SW('updateAuto', 'Instalar actualizaciones solas')] }
];
const REMOTE_KEYS = new Set(REMOTE_SCHEMA.flatMap(g => g.items.map(i => i.k)));
function remoteSchema() {
  const n = Math.max(1, Math.min(10, screen.getAllDisplays().length));
  return REMOTE_SCHEMA.map(g => ({ id: g.id, t: g.t, items: g.items.map(it => it.k === 'display' ? { ...it, o: Array.from({ length: n }, (_, i) => [i ? `Pantalla ${i + 1}` : 'Principal', i]) } : it) }));
}
function remoteValues() {
  const s = settings(), o = {};
  for (const k of REMOTE_KEYS) o[k] = s[k];
  return o;
}
function remoteCfg(msg) {
  if (settings().remoteCfg === false) return { disabled: true };
  let err = '';
  if (msg.type === 'cfg-set' && msg.patch && typeof msg.patch === 'object' && !Array.isArray(msg.patch)) {
    const patch = {};
    for (const k of Object.keys(msg.patch).slice(0, 80)) if (REMOTE_KEYS.has(k)) patch[k] = msg.patch[k];
    if (Object.keys(patch).length) { const r = applySettings(patch); if (r && r.error) err = String(r.error).slice(0, 200); }
  }
  const out = { values: remoteValues() };
  if (msg.type === 'cfg-get') out.schema = remoteSchema();
  if (err) out.error = err;
  return out;
}

// ---- GPU, temperaturas y avisos del PC al móvil ----
function syncHw() {
  if (!hw) return;
  const c = settings();
  if (hwPanel || Date.now() < hwGrace) hw.start(2);
  else if (Date.now() < sysLive) hw.start(3);
  else if (Date.now() < sysWant) hw.start(6);
  else if (c.pcAlertTemp && linkKey()) hw.start(6);
  else hw.stop();
}
// Avisa al móvil (si está conectado y ha permitido las órdenes). Un aviso de cada tipo como mucho cada cierto tiempo.
function pcAlert(kind, title, text, cooldownMs) {
  const now = Date.now();
  if (lastAlert[kind] && now - lastAlert[kind] < cooldownMs) return false;
  let ok = false;
  try { ok = link.send({ c: 'alert', kind, title, text }); } catch {}
  if (ok) lastAlert[kind] = now;
  return ok;
}
function tempAlertCheck(m) {
  if (!m || !settings().pcAlertTemp) { hotCount = 0; return; }
  const t = Math.max((m.gpu && m.gpu.temp) || 0, m.temp || 0);
  hotCount = t >= 90 ? hotCount + 1 : 0;
  if (hotCount >= 3) pcAlert('temp', 'Temperatura alta en el PC', `El PC está a ${Math.round(t)} °C`, 15 * 60e3);
}
// ---- Portapapeles compartido (PC → móvil) ----
// Lo copiado en el PC se manda al móvil solo si: está activado, el móvil está conectado, es texto corto, no viene de un gestor de
// contraseñas (por el programa que tenía el foco o por parecer una contraseña) y no es algo que acaba de llegar del móvil.
let clipTimer = null, lastClip = '', lastClipSent = 0;
function looksLikePassword(t) {
  if (t.length < 8 || t.length > 64 || /\s/.test(t) || /^https?:\/\//i.test(t)) return false;
  const kinds = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter(r => r.test(t)).length;
  return kinds >= 3;
}
function foregroundProgram() {
  return new Promise(res => {
    let out = '', done = false; const fin = v => { if (!done) { done = true; res(v); } };
    try {
      const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'ps', 'fg.ps1')], { windowsHide: true });
      p.stdout.on('data', d => { out += d; }); p.on('close', () => fin(out.trim())); p.on('error', () => fin(''));
      setTimeout(() => { try { p.kill(); } catch {} fin(out.trim()); }, 3000);
    } catch { fin(''); }
  });
}
async function clipTick() {
  const c = settings();
  if (!c.clipSync || !link.phoneOnline()) return;
  let t = ''; try { t = clipboard.readText(); } catch {}
  if (!t || t === lastClip) return;
  lastClip = t;
  if (t.length > 4000 || !t.trim()) return;
  if (lastShared && lastShared.text === t && Date.now() - lastShared.t < 60e3) return;   // acaba de llegar del móvil
  if (Date.now() - lastClipSent < 1200) return;
  if (c.clipSkipPwd && looksLikePassword(t.trim())) return;
  const fg = await foregroundProgram();
  if (fg && c.clipExclude.some(x => fg.includes(x.replace(/\s+/g, '')) || fg.includes(x))) return;
  try { if (link.send({ c: 'clip', text: t })) lastClipSent = Date.now(); } catch {}
}
function syncClip() {
  const on = !!settings().clipSync;
  if (on && !clipTimer) { try { lastClip = clipboard.readText(); } catch { lastClip = ''; } clipTimer = setInterval(() => { clipTick().catch(() => {}); }, 1000); }
  else if (!on && clipTimer) { clearInterval(clipTimer); clipTimer = null; }
}
let dlWatch = null;
const dlPending = new Map(), dlDone = new Set();
function syncDownloads() {
  const want = !!settings().pcAlertDl;
  if (want && !dlWatch) {
    try {
      const dir = app.getPath('downloads');
      dlWatch = fs.watch(dir, { persistent: false }, (ev, name) => { if (ev === 'rename') dlEvent(dir, name); });
      dlWatch.on('error', () => { try { dlWatch.close(); } catch {} dlWatch = null; });
    } catch { dlWatch = null; }
  } else if (!want && dlWatch) { try { dlWatch.close(); } catch {} dlWatch = null; }
}
function dlEvent(dir, name) {
  name = String(name || '');
  if (!name || name.startsWith('~') || /\.(crdownload|part|tmp|download|opdownload|partial)$/i.test(name)) return;
  clearTimeout(dlPending.get(name));
  dlPending.set(name, setTimeout(() => {      // espera a que el archivo deje de crecer
    dlPending.delete(name);
    const file = path.join(dir, name);
    let a; try { a = fs.statSync(file); } catch { return; }
    if (!a.isFile() || a.size <= 0 || Date.now() - a.mtimeMs > 120e3) return;
    setTimeout(() => {
      let b; try { b = fs.statSync(file); } catch { return; }
      const key = name + '|' + b.size;
      if (b.size !== a.size || dlDone.has(key)) return;
      dlDone.add(key); if (dlDone.size > 200) dlDone.clear();
      pcAlert('dl', 'Descarga terminada en el PC', name.slice(0, 80), 15e3);
    }, 1500);
  }, 4000));
}

function sendConfig() { send('config', settings()); pushDock(); syncHw(); syncDownloads(); syncClip(); }

// API local para avisos: POST http://127.0.0.1:47821/notify  (cabecera X-Boya: 1; X-Islet sigue valiendo)
function startNotifyServer() {
  const srv = http.createServer((req, res) => {
    const h = req.headers;
    // Solo desde este PC: el Host debe ser local (evita DNS rebinding) y no puede venir de una página web (Origin).
    const hostOk = /^(127\.0\.0\.1|localhost)(:47821)?$/i.test(String(h.host || ''));
    const marked = h['x-boya'] === '1' || h['x-islet'] === '1';
    if (req.method !== 'POST' || req.url !== '/notify' || !hostOk || h.origin || !marked) { res.writeHead(404); return res.end(); }
    let body = '';
    req.on('data', d => { body += d; if (body.length > 4096) req.destroy(); });
    req.on('end', () => {
      try {
        const j = JSON.parse(body);
        const t = {
          title: String(j.title || '').slice(0, 80),
          text: String(j.text || '').slice(0, 160),
          icon: j.icon ? String(j.icon).slice(0, 8) : undefined
        };
        if (j.ms !== undefined && j.ms !== null) {
          const ms = Number(j.ms);
          t.ms = ms === 0 ? 0 : Math.min(Math.max(ms || 3500, 1000), 60000); // 0 = hasta hacer clic
        }
        send('toast', t);
        res.writeHead(204);
      } catch { res.writeHead(400); }
      res.end();
    });
  });
  srv.on('error', e => console.error('Servidor de avisos:', e.message));
  srv.listen(47821, '127.0.0.1');
}

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

// ---- Inicio con Windows ----
const cfgFile = () => path.join(app.getPath('userData'), 'config.json');
function readCfg() { try { return JSON.parse(fs.readFileSync(cfgFile(), 'utf8')); } catch { return {}; } }
function writeCfg(c) { try { fs.mkdirSync(path.dirname(cfgFile()), { recursive: true }); fs.writeFileSync(cfgFile(), JSON.stringify(c)); } catch {} }
function applyAutostart(on) {
  // Sin empaquetar, hay que indicar a electron.exe la carpeta de la app.
  const opts = { openAtLogin: on };
  if (!app.isPackaged) { opts.path = process.execPath; opts.args = [app.getAppPath()]; }
  app.setLoginItemSettings(opts);
  // Quita la entrada de inicio que dejó la versión anterior ("islet"), para no arrancar dos veces.
  try { app.setLoginItemSettings({ ...opts, openAtLogin: false, name: 'islet' }); } catch {}
}

// ---- avisos del móvil (ntfy) ----
function phoneCfg() {
  const c = readCfg(), n = c.ntfy || {};
  return { server: n.server || 'https://ntfy.sh', topic: n.topic || '', token: n.token || '', whatsapp: c.whatsapp === 'app' ? 'app' : 'web' };
}
function validServer(sv) {
  return /^https:\/\/[^\s/]+/i.test(sv) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(sv);
}
function newTopic() { return 'boya-' + crypto.randomBytes(10).toString('hex'); }
function savePhone(patch) {
  const c = readCfg();
  const n = { ...(c.ntfy || {}) };
  for (const k of ['server', 'topic', 'token']) if (patch[k] !== undefined) n[k] = patch[k];
  const next = { ...c, ntfy: n };
  if (patch.whatsapp) next.whatsapp = patch.whatsapp === 'app' ? 'app' : 'web';
  writeCfg(next);
  ntfy.configure(phoneCfg());
}
// Filtro común a los dos orígenes (ntfy y Boya Móvil). `app` puede venir vacío: entonces solo cuentan las palabras.
function notePhoneApp(app) {
  app = String(app || '').trim().slice(0, 60);
  if (!app) return;
  const c = readCfg(), seen = Array.isArray(c.phoneSeen) ? c.phoneSeen : [];
  if (seen.some(x => String(x).toLowerCase() === app.toLowerCase())) return;
  writeCfg({ ...c, phoneSeen: [app, ...seen].slice(0, 40) });
  send('config', settings());
}
function phoneAllowed({ app, title, text }) {
  const c = settings();
  if (c.phonePauseUntil > Date.now()) return false;
  const a = String(app || '').trim().toLowerCase();
  if (a && c.phoneBlockedApps.some(x => x.toLowerCase() === a)) return false;
  const hay = (String(title || '') + ' ' + String(text || '')).toLowerCase();
  return !c.phoneBlockWords.some(w => hay.includes(w.toLowerCase()));
}
function deliverPhone(t, n) {
  notePhoneApp(n.app);
  if (settings().toastPhone === false || !phoneAllowed(n)) return;
  send('toast', t);
}
function phoneToast(m) {
  const title = String(m.title || '').slice(0, 80) || 'Móvil';
  const text = String(m.message || '').slice(0, 160);
  const tags = Array.isArray(m.tags) ? m.tags.map(t => String(t).toLowerCase()) : [];
  const t = { title, text, icon: '📱' };
  if (tags.includes('whatsapp') || /whatsapp/i.test(title)) { t.icon = '💬'; t.action = 'whatsapp'; }
  else if (tags.includes('telegram') || /telegram/i.test(title)) t.icon = '✈️';
  else if (tags.includes('call') || tags.includes('llamada') || /llamada|call/i.test(title + ' ' + text)) t.icon = '📞';
  else if (tags.includes('mail') || tags.includes('gmail') || /gmail|correo|e-?mail|outlook/i.test(title)) t.icon = '✉️';
  else if (tags.includes('sms') || /\bsms\b|mensajes/i.test(title)) t.icon = '💬';
  else if (tags.includes('instagram') || /instagram/i.test(title)) t.icon = '📷';
  return t;
}

// ---- Boya Móvil (avisos directos por Wi-Fi, cifrados) ----
const link = new LinkServer();
const linkKey = () => { const k = (readCfg().link || {}).key; return parseKey(k) ? k : ''; };
// Últimos avisos del móvil (para descartarlos o responderlos desde la isla) y último texto compartido desde el móvil.
const recentPhone = [];
let lastShared = null;
// Envío de archivos al móvil: un solo envío visible a la vez (aunque haya hasta 3 ofertas vivas).
const fileOffers = new FileOffers();
let fileSend = null, filePushT = 0, fileSendTimer = 0;
// Archivos que llegan del móvil
let fileIn = null, fileInDone = null, fileInPushT = 0, fileInTimer = 0, lastSaved = '';
const incoming = new FileIn(path.join(app.getPath('downloads'), 'Boya'));
function fileInState(state, extra) {
  fileIn = state ? Object.assign(fileIn || {}, extra || {}, { state }) : null;
  clearTimeout(fileInTimer);
  if (state === 'done' || state === 'fail') fileInTimer = setTimeout(() => { fileIn = null; pushLink(); }, 15000);
  pushLink();
}
// Cola de envíos al móvil (varios archivos desde el diálogo o desde «Enviar a» del Explorador)
const SEND_FLAG = '--send-to-phone';
let fileQueue = [];
const pathsFromArgv = argv => { const i = argv.indexOf(SEND_FLAG); return i < 0 ? [] : argv.slice(i + 1).filter(a => typeof a === 'string' && a && !a.startsWith('--')).slice(0, 10); };
function offerNext() {
  if (fileSend && (fileSend.state === 'wait' || fileSend.state === 'going')) return;
  while (fileQueue.length) {
    const o = fileOffers.offer(fileQueue.shift());
    if (o.error) continue;
    if (!link.send({ c: 'file', fid: o.fid, name: o.name, size: o.size })) { fileOffers.cancel(o.fid); fileQueue = []; send('toast', { title: 'El móvil no está conectado', text: 'No se pudo enviar el archivo', icon: '📵', ms: 4000 }); return; }
    fileSend = { fid: o.fid, name: o.name, size: o.size, got: 0, state: 'wait' };
    pushLink();
    return;
  }
}
function queueFiles(paths) {
  paths = paths.filter(f => typeof f === 'string' && !/^[\\/]{2}/.test(f));   // nada de rutas de red (\\servidor\...)
  if (!paths.length) return { ok: false, error: 'invalid' };
  if (!link.phoneOnline()) { send('toast', { title: 'El móvil no está conectado', text: 'Ábrelo en el mismo Wi-Fi y vuelve a intentarlo', icon: '📵', ms: 5000 }); return { ok: false, error: 'offline' }; }
  fileQueue.push(...paths.slice(0, Math.max(0, 10 - fileQueue.length)));
  const before = fileSend && (fileSend.state === 'wait' || fileSend.state === 'going');
  offerNext();
  if (paths.length > 1 || before) send('toast', { title: 'Archivos en cola', text: `${paths.length} para el móvil: se envían de uno en uno`, icon: '📤', ms: 4000 });
  return { ok: true };
}
// Entrada «Enviar a → Boya (móvil)» del Explorador (clic derecho en archivos). Solo en la versión instalada.
// Las versiones 0.33–0.35 pedían a Windows la gráfica dedicada para toda la isla (gastaba más y no servía para el vídeo). Se quita ese ajuste.
function cleanGpuPref() {
  if (process.platform !== 'win32' || !app.isPackaged) return;
  execFile('reg.exe', ['delete', 'HKCU\\Software\\Microsoft\\DirectX\\UserGpuPreferences', '/v', process.execPath, '/f'], { windowsHide: true, timeout: 8000 }, () => {});
}
function applySendTo(on) {
  if (process.platform !== 'win32' || !app.isPackaged) return;
  const lnk = path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'SendTo', 'Boya (enviar al móvil).lnk');
  try {
    if (on) shell.writeShortcutLink(lnk, 'create', { target: process.execPath, args: SEND_FLAG, description: 'Enviar al móvil con Boya', icon: process.execPath, iconIndex: 0 });
    else if (fs.existsSync(lnk)) fs.unlinkSync(lnk);
  } catch {}
}
function fileState(state, extra) {
  if (!fileSend) return;
  Object.assign(fileSend, extra || {}, { state });
  clearTimeout(fileSendTimer);
  if (state === 'done' || state === 'fail') { fileSendTimer = setTimeout(() => { if (fileSend && (fileSend.state === 'done' || fileSend.state === 'fail')) { fileSend = null; pushLink(); } }, 12000); if (fileQueue.length) setTimeout(offerNext, 600); }
  pushLink();
}
function linkInfo() {
  const st = link.status();
  return {
    paired: !!linkKey(), listening: st.listening, port: st.port, error: st.error, lastSeen: st.lastSeen, count: st.count, hosts: lanHosts(),
    phone: st.phone,
    recent: recentPhone.map(r => ({ nid: r.nid, app: r.app, title: r.title, text: r.text, reply: r.reply, replied: !!r.replied, icon: r.icon, img: r.img, t: r.t })),
    fileIn: fileIn ? { name: fileIn.name, size: fileIn.size, got: fileIn.got, state: fileIn.state } : null,
    file: fileSend ? { name: fileSend.name, size: fileSend.size, got: fileSend.got, state: fileSend.state } : null,
    shared: lastShared ? { text: lastShared.text, t: lastShared.t, url: !!sharedUrl() } : null
  };
}
const pushLink = () => send('link-status', linkInfo());
// Solo se abre un enlace si el texto compartido es exactamente una dirección http(s).
function sharedUrl() {
  if (!lastShared) return null;
  try { const u = new URL(lastShared.text.trim()); return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null; } catch { return null; }
}
function noteRecent(n, t) {
  if (!n.nid) return;
  const i = recentPhone.findIndex(r => r.nid === n.nid);
  if (i >= 0) recentPhone.splice(i, 1);
  recentPhone.unshift({ nid: n.nid, app: n.app || '', title: n.title || '', text: n.text || '', reply: !!n.reply, icon: (t && t.icon) || '📱', img: (t && t.img) || '', t: Date.now() });
  recentPhone.length = Math.min(recentPhone.length, 8);
  pushLink();
}
function dropRecent(nid) {
  const i = recentPhone.findIndex(r => r.nid === nid);
  if (i >= 0) { recentPhone.splice(i, 1); pushLink(); }
}
const LINK_ICONS = [
  [/^com\.whatsapp/, '💬', 'whatsapp'], [/^org\.telegram|^org\.thunderdog/, '✈️'], [/gm$|\.gmail|outlook|\.mail/, '✉️'],
  [/dialer|incallui|telecom|\.phone$/, '📞'], [/messaging|\.mms|\.sms/, '💬'], [/instagram/, '📷']
];
function linkToast(n) {
  const t = { title: n.app || n.title || 'Móvil', text: (n.app && n.title ? n.title + ': ' : '') + n.text, icon: '📱' };
  for (const [re, icon, action] of LINK_ICONS) if (re.test(n.pkg)) { t.icon = icon; if (action) t.action = action; break; }
  t.text = t.text.slice(0, 160); t.title = t.title.slice(0, 80);
  if (n.ico) t.img = n.ico;   // icono real de la app (lo manda el móvil)
  return t;
}

// ---- IPC de ajustes, equipo y puente ----
let sysTimer = 0, prevCpu = null;
function cpuNow() {
  return os.cpus().reduce((a, c) => {
    const t = c.times;
    a.idle += t.idle; a.total += t.user + t.nice + t.sys + t.idle + t.irq;
    return a;
  }, { idle: 0, total: 0 });
}
// Latencia a internet: un apretón TCP a un servidor público, como mucho una vez cada 3 s y solo mientras alguien mira el dato.
let lastPing = null, pingAt = 0, pinging = false;
function measurePing() {
  const now = Date.now();
  if (pinging || now - pingAt < 3000) return;
  pinging = true; pingAt = now;
  const t0 = process.hrtime.bigint(), sock = require('net').connect({ host: '1.1.1.1', port: 443, timeout: 2000 });
  const done = ms => { pinging = false; lastPing = ms; try { sock.destroy(); } catch {} };
  sock.once('connect', () => done(Math.max(1, Math.round(Number(process.hrtime.bigint() - t0) / 1e6))));
  sock.once('timeout', () => done(null)); sock.once('error', () => done(null));
}
function netNow() {
  const h = hwNow();
  return h && h.net ? { rx: h.net.rx, tx: h.net.tx, ping: lastPing } : { rx: null, tx: null, ping: lastPing };
}
function sendSys() {
  measurePing();
  const now = cpuNow();
  let cpu = null;
  if (prevCpu) {
    const dt = now.total - prevCpu.total, di = now.idle - prevCpu.idle;
    cpu = dt > 0 ? Math.max(0, Math.min(100, Math.round((1 - di / dt) * 100))) : 0;
  }
  prevCpu = now;
  const total = os.totalmem(), free = os.freemem();
  let onBattery = false;
  try { onBattery = powerMonitor.isOnBatteryPower(); } catch {}
  send('sys', { cpu, ram: Math.round((1 - free / total) * 100), usedGb: (total - free) / 2 ** 30, totalGb: total / 2 ** 30, uptime: os.uptime(), onBattery, net: netNow() });
}

let hasBatteryP = null;
function hasBattery() { // solo se consulta una vez: los PC de sobremesa no tienen batería
  if (!hasBatteryP) hasBatteryP = new Promise(res => {
    if (process.platform !== 'win32') return res(false);
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '(Get-CimInstance Win32_Battery | Measure-Object).Count'],
      { windowsHide: true, timeout: 20000 }, (err, out) => res(!err && parseInt(String(out).trim(), 10) > 0));
  });
  return hasBatteryP;
}

let lastUpdate = null, seenUpdate = '', updating = false;
const upT = (c, es, en) => (c.lang === 'en' ? en : es);
const canInstall = r => !!(r && r.ok && r.newer && (app.isPackaged ? (process.platform === 'win32' && r.exeUrl && r.exeShaUrl) : (r.zipUrl && r.shaUrl)));
const updDir = () => path.join(app.getPath('userData'), 'update');
// Evita repetir sin parar una instalación que falla: la misma versión no se reintenta sola antes de 12 horas.
function recentlyTried(ver) {
  try { const [v, t] = fs.readFileSync(path.join(updDir(), 'last-attempt.txt'), 'utf8').split('|'); return v === ver && Date.now() - Number(t) < 12 * 3600e3; } catch { return false; }
}
function markTried(ver) { try { fs.mkdirSync(updDir(), { recursive: true }); fs.writeFileSync(path.join(updDir(), 'last-attempt.txt'), ver + '|' + Date.now()); } catch {} }

// Instala la versión nueva y reinicia Boya.
//  · Boya abierta desde una carpeta con electron: descarga el zip, comprueba su huella, copia de seguridad, instala y reinicia.
//  · Boya instalada con el instalador de Windows: descarga el instalador, comprueba su huella y lo ejecuta en silencio al cerrarse.
async function installLatest(r, c) {
  if (updating) return { ok: false, error: 'busy' };
  if (!canInstall(r)) return { ok: false, error: 'assets' };
  updating = true;
  markTried(r.latest);
  send('toast', { title: upT(c, 'Actualizando Boya', 'Updating Boya'), text: upT(c, `Descargando la ${r.latest}…`, `Downloading ${r.latest}…`), icon: '⬇', ms: 5000 });
  try {
    if (app.isPackaged) {
      const [exe, shaText] = await Promise.all([fetchBuf(r.exeUrl, { maxBytes: MAX_EXE }), fetchBuf(r.exeShaUrl, { maxBytes: 4096 }).then(b => b.toString('utf8'))]);
      const dir = updDir();
      const installer = prepareInstaller({ exe, shaText, version: r.latest, dir });
      const script = path.join(dir, 'aplicar-actualizacion.cmd');
      fs.writeFileSync(script, buildApplyScript({ installer, boyaExe: process.execPath, logFile: path.join(dir, 'actualizacion.log') }));
      send('toast', { title: upT(c, `Boya ${r.latest} lista`, `Boya ${r.latest} ready`), text: upT(c, 'Se instala y se reinicia sola…', 'Installing and restarting…'), icon: '✔', ms: 4000 });
      setTimeout(() => {
        try { spawn('cmd.exe', ['/c', script], { detached: true, stdio: 'ignore', windowsHide: true }).unref(); } catch {}
        app.quit();
      }, 3000);
      return { ok: true, version: r.latest };
    }
    const [zip, shaText] = await Promise.all([fetchBuf(r.zipUrl, { maxBytes: MAX_ZIP }), fetchBuf(r.shaUrl, { maxBytes: 4096 }).then(b => b.toString('utf8'))]);
    // Windows no deja sustituir un script que PowerShell tiene abierto: se para el puente un momento.
    try { bridge.stop(); } catch {}
    await new Promise(r2 => setTimeout(r2, 900));
    const res = installUpdate({ zip, shaText, expectVersion: r.latest, currentVersion: app.getVersion(), appDir: app.getAppPath(), workDir: updDir() });
    if (!res.ok) throw new Error(res.error);
    send('toast', { title: upT(c, `Boya ${r.latest} instalada`, `Boya ${r.latest} installed`), text: upT(c, 'Reiniciando…', 'Restarting…'), icon: '✔', ms: 4000 });
    setTimeout(() => { app.relaunch({ args: [app.getAppPath()] }); app.quit(); }, 3500);
    return { ok: true, version: r.latest };      // `updating` se queda activo: no se instala nada más antes de reiniciar
  } catch (e) {
    updating = false;
    if (!app.isPackaged) { try { bridge.start(); } catch {} }
    const msg = String((e && e.message) || e).slice(0, 120);
    send('toast', { title: upT(c, 'No se pudo actualizar Boya', 'Could not update Boya'), text: msg, icon: '⚠', ms: 9000 });
    return { ok: false, error: msg };
  }
}
async function runUpdateCheck(manual) {
  const c = settings();
  if (!c.updateRepo) return { ok: false, error: 'repo' };
  const r = await checkUpdate(c.updateRepo, app.getVersion());
  if (r.ok) {
    r.canInstall = canInstall(r);
    lastUpdate = r;
    if (r.newer && !manual && seenUpdate !== r.latest) {
      seenUpdate = r.latest;
      if (c.updateAuto && r.canInstall && !recentlyTried(r.latest)) { installLatest(r, c); return r; }
      send('toast', { title: upT(c, `Boya ${r.latest} disponible`, `Boya ${r.latest} available`), text: upT(c, 'Abre Ajustes → Actualizaciones para instalarla', 'Open Settings → Updates to install it'), icon: '⬆', ms: 8000 });
    }
  }
  return r;
}
let updateTimer = null;
function scheduleUpdates() {
  clearInterval(updateTimer);
  setTimeout(() => { if (settings().updateCheck) runUpdateCheck(false); }, 20000);
  updateTimer = setInterval(() => { if (settings().updateCheck) runUpdateCheck(false); }, 6 * 3600 * 1000);
}

function registerIpcExtras() {
  let coverTimer = null;
  ipcOn('cover-accent', (_e, hex) => {
    const v = /^#[0-9a-f]{6}$/i.test(String(hex)) ? String(hex).toLowerCase() : '';
    if (v === coverAccent) return;
    coverAccent = v; clearTimeout(coverTimer); coverTimer = setTimeout(() => pushDock(), 250);
  });
  // Cortafuegos de Windows: la zona Wi-Fi del móvil es una red «pública» y ahí Windows bloquea las conexiones entrantes.
  // La regla solo deja entrar a la subred local y solo al puerto del enlace.
  const FW_RULE = 'BoyaEnlaceMovil';
  const fwCheck = () => new Promise(res => {
    if (process.platform !== 'win32') return res(false);
    execFile('netsh', ['advfirewall', 'firewall', 'show', 'rule', 'name=' + FW_RULE], { windowsHide: true, timeout: 8000 },
      (err, out) => res(!err && new RegExp('\\b' + Number(LINK_PORT) + '\\b').test(String(out))));
  });
  ipcHandle('link-firewall-get', () => fwCheck());
  ipcHandle('link-firewall-add', () => new Promise(res => {
    const port = Number(LINK_PORT);
    if (process.platform !== 'win32') return res({ ok: false, cancelled: false });
    if (!Number.isInteger(port) || port < 1024 || port > 65535) return res({ ok: false, cancelled: false });
    const args = `/c netsh advfirewall firewall delete rule name=${FW_RULE} & netsh advfirewall firewall add rule name=${FW_RULE} dir=in action=allow protocol=TCP localport=${port} profile=any remoteip=localsubnet`;
    const ps = `Start-Process -FilePath cmd.exe -ArgumentList '${args}' -Verb RunAs -WindowStyle Hidden -Wait`;
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { windowsHide: true, timeout: 90000 },
      async err => res({ ok: !err && await fwCheck(), cancelled: !!err }));
  }));
  ipcHandle('link-get', () => linkInfo());
  ipcHandle('link-pair', () => {
    const c = readCfg();
    let key = linkKey();
    if (!key) { key = newKey(); writeCfg({ ...c, link: { key } }); }
    link.configure({ key, port: LINK_PORT });
    return { ...linkInfo(), payload: pairPayload({ key, port: LINK_PORT }) };
  });
  ipcHandle('link-unpair', () => {
    const c = readCfg(); delete c.link; writeCfg(c);
    link.configure({});
    recentPhone.length = 0; lastShared = null;
    return linkInfo();
  });
  // Órdenes al móvil: sonar, descartar un aviso, responder, mandar texto. Solo si el móvil está conectado ahora.
  ipcHandle('phone-cmd', (_e, c) => {
    if (!c || typeof c !== 'object') return { ok: false, error: 'invalid' };
    const cmd = { c: String(c.c || ''), on: c.on, nid: c.nid, text: c.text };
    if (cmd.c === 'dismiss' || cmd.c === 'reply') { if (!recentPhone.some(r => r.nid === cmd.nid)) return { ok: false, error: 'gone' }; }
    if (cmd.c === 'screen') { if (settings().phoneView === false) return { ok: false, error: 'off' }; if (phoneView && phoneView.isActive()) { phoneView.focus(); return { ok: true, open: true }; } }
    if (!link.phoneOnline()) return { ok: false, error: 'offline' };
    if (!link.send(cmd)) return { ok: false, error: 'invalid' };
    if (cmd.c === 'ring') link.phone.ring = !!cmd.on;
    if (cmd.c === 'dismiss') dropRecent(cmd.nid);
    if (cmd.c === 'reply') { const r = recentPhone.find(x => x.nid === cmd.nid); if (r) r.replied = true; }
    pushLink();
    return { ok: true };
  });
  ipcHandle('phone-file', async () => {
    if (!link.phoneOnline()) return { ok: false, error: 'offline' };
    if (fileSend && (fileSend.state === 'wait' || fileSend.state === 'going')) return { ok: false, error: 'busy' };
    const r = await dialog.showOpenDialog(win && !win.isDestroyed() ? win : undefined, { title: 'Enviar archivos al móvil', properties: ['openFile', 'multiSelections'] });
    if (r.canceled || !r.filePaths.length) return { ok: false, error: 'cancel' };
    const before = fileOffers.map.size;
    const q = queueFiles(r.filePaths);
    if (!q.ok) return q;
    return fileSend ? { ok: true, name: fileSend.name, size: fileSend.size } : { ok: false, error: 'missing' };
  });
  ipcHandle('phone-file-show', () => { if (lastSaved && fs.existsSync(lastSaved)) shell.showItemInFolder(lastSaved); else shell.openPath(path.join(app.getPath('downloads'), 'Boya')); return true; });
  ipcHandle('phone-file-cancel', () => { fileQueue = []; if (fileSend) { fileOffers.cancel(fileSend.fid); fileState('fail'); } return true; });
  ipcHandle('shared-open', () => { const u = sharedUrl(); if (!u) return false; shell.openExternal(u); return true; });
  ipcHandle('shared-copy', () => { if (!lastShared) return false; clipboard.writeText(lastShared.text); return true; });
  ipcHandle('update-check', () => runUpdateCheck(true));
  ipcHandle('update-install', async () => {
    const c = settings();
    const r = (lastUpdate && lastUpdate.ok && lastUpdate.newer) ? lastUpdate : await runUpdateCheck(true);
    if (!r || !r.ok) return r || { ok: false, error: 'repo' };
    return installLatest(r, c);
  });
  ipcHandle('update-open', () => {
    if (lastUpdate && lastUpdate.ok && lastUpdate.url.startsWith('https://github.com/')) { shell.openExternal(lastUpdate.url); return true; }
    return false;
  });
  ipcHandle('settings-get', () => ({ settings: settings(), bridge: lastBridge, packaged: app.isPackaged }));
  ipcHandle('settings-set', (_e, p) => applySettings(p));

  // Imagen de fondo: se copia (reducida y en JPG) a la carpeta de datos de Boya; nunca se manda por la red.
  ipcHandle('bg-pick', async () => {
    const r = await dialog.showOpenDialog({ title: 'Elegir imagen de fondo', properties: ['openFile'], filters: [{ name: 'Imágenes', extensions: ['jpg', 'jpeg', 'png', 'webp', 'bmp'] }] });
    if (r.canceled || !r.filePaths[0]) return { canceled: true };
    try {
      if (fs.statSync(r.filePaths[0]).size > 25 * 1024 * 1024) return { error: 'La imagen pesa demasiado.' };
      let img = nativeImage.createFromPath(r.filePaths[0]);
      if (img.isEmpty()) return { error: 'No se pudo leer la imagen.' };
      const sz = img.getSize(); if (sz.width > 2000) img = img.resize({ width: 2000, quality: 'best' });
      fs.writeFileSync(bgImageFile(), img.toJPEG(94));
      writeCfg({ ...readCfg(), bgImage: true, bgStyle: 'image' });
      sendConfig(); return { ok: true };
    } catch { return { error: 'No se pudo guardar la imagen.' }; }
  });
  ipcHandle('bg-clear', () => { try { fs.unlinkSync(bgImageFile()); } catch {} writeCfg({ ...readCfg(), bgImage: false, bgStyle: readCfg().bgStyle === 'image' ? 'default' : readCfg().bgStyle }); sendConfig(); return { ok: true }; });
  ipcHandle('bg-get', () => { try { return 'data:image/jpeg;base64,' + fs.readFileSync(bgImageFile()).toString('base64'); } catch { return ''; } });

  ipcHandle('settings-export', async () => {
    const r = await dialog.showSaveDialog({ title: 'Guardar ajustes de Boya', defaultPath: 'boya-ajustes.json', filters: [{ name: 'Ajustes de Boya', extensions: ['json'] }] });
    if (r.canceled || !r.filePath) return { canceled: true };
    const c = readCfg(), s = settings();
    const out = { boya: 1, exportedAt: new Date().toISOString(), settings: {
      ...s, whatsapp: c.whatsapp === 'app' ? 'app' : 'web',
      favorites: Array.isArray(c.favorites) ? c.favorites : [],
      ntfy: { server: (c.ntfy && c.ntfy.server) || 'https://ntfy.sh', topic: (c.ntfy && c.ntfy.topic) || '' } // sin el token
    } };
    try { fs.writeFileSync(r.filePath, JSON.stringify(out, null, 2)); return { ok: true, file: path.basename(r.filePath) }; }
    catch { return { error: 'No se pudo guardar el archivo.' }; }
  });

  ipcHandle('settings-import', async () => {
    const r = await dialog.showOpenDialog({ title: 'Importar ajustes de Boya', properties: ['openFile'], filters: [{ name: 'Ajustes de Boya', extensions: ['json'] }] });
    if (r.canceled || !r.filePaths[0]) return { canceled: true };
    let j;
    try {
      if (fs.statSync(r.filePaths[0]).size > 200 * 1024) return { error: 'El archivo es demasiado grande.' };
      j = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8'));
    } catch { return { error: 'No es un archivo de ajustes válido.' }; }
    if (!j || (j.boya !== 1 && j.islet !== 1) || !j.settings || typeof j.settings !== 'object') return { error: 'No es un archivo de ajustes de Boya.' };
    const s = j.settings, cur = readCfg();
    const patch = cleanPatch(s);
    delete patch.remoteControl;                        // ni encender el control desde el móvil
    delete patch.updateRepo; delete patch.mobileRepo; // un archivo ajeno no puede cambiar de dónde se actualiza Boya
    if (patch.keys) {
      patch.keys = { ...DEFAULT_KEYS, ...patch.keys };
      if (hasDuplicateKeys(patch.keys)) delete patch.keys;
    }
    if (s.whatsapp === 'app' || s.whatsapp === 'web') patch.whatsapp = s.whatsapp;
    let skipped = 0;
    if (Array.isArray(s.favorites)) {
      // Se SUMAN a los favoritos actuales (nunca los reemplazan) y solo si existen en este PC.
      const incoming = s.favorites.slice(0, 200);
      const ok = incoming.filter(f => f && typeof f.name === 'string' && typeof f.path === 'string' && f.path.length < 500
        && (path.isAbsolute(f.path) || path.win32.isAbsolute(f.path)) && fs.existsSync(f.path));
      skipped = incoming.length - ok.length;
      const list = Array.isArray(cur.favorites) ? [...cur.favorites] : [];
      for (const f of ok) if (!list.some(x => x.path === f.path)) list.push({ name: f.name.slice(0, 60), path: f.path });
      patch.favorites = list.slice(0, 60);
    }
    if (s.ntfy && typeof s.ntfy === 'object') {
      const n = { ...(cur.ntfy || {}) };
      if (typeof s.ntfy.topic === 'string' && isValidTopic(s.ntfy.topic)) n.topic = s.ntfy.topic;
      if (typeof s.ntfy.server === 'string' && validServer(s.ntfy.server.trim().replace(/\/+$/, ''))) n.server = s.ntfy.server.trim().replace(/\/+$/, '');
      patch.ntfy = n;
    }
    writeCfg({ ...cur, ...patch });
    applyAutostart(!!readCfg().autostart); applySendTo(settings().sendToMenu);
    registerShortcuts(); place(); applyDock(); sendConfig(); rebuildMenu(); ntfy.configure(phoneCfg());
    return { ok: true, settings: settings(), skipped };
  });

  // Mientras se graba un atajo nuevo, los atajos globales se pausan para que no se disparen.
  ipcOn('shortcuts-pause', (_e, on) => { if (on) globalShortcut.unregisterAll(); else registerShortcuts(); });
  if (win) win.on('session-end', () => { if (settings().pcAlertPower) pcAlert('power', 'El PC se está apagando', 'Cierre de sesión o apagado', 60e3); });
  ipcOn('sys-on', (_e, on) => {
    clearInterval(sysTimer); clearTimeout(sysFirst); clearTimeout(hwGraceT); sysTimer = 0; prevCpu = null;
    // el uso del procesador se mide entre dos lecturas: la segunda, enseguida, para no empezar con «–»
    if (on) { sendSys(); sysFirst = setTimeout(sendSys, 400); sysTimer = setInterval(sendSys, 2000); if (lastHwData && Date.now() - lastHwAt < 20e3) send('hw', lastHwData); }
    // al cerrar se sigue leyendo un minuto: si se vuelve a abrir, los datos ya están
    else if (hwPanel) { hwGrace = Date.now() + 60e3; hwGraceT = setTimeout(syncHw, 61e3); }
    hwPanel = !!on; syncHw();
  });
  // el panel avisa de la batería baja del PC (el sistema de batería solo lo ve la ventana)
  ipcOn('pc-bat', (e, m) => {
    if (!trusted(e) || !m || typeof m !== 'object') return;
    const pct = Number(m.pct);
    if (Number.isFinite(pct) && pct >= 0 && pct <= 100) lastPcBat = { pct: Math.round(pct), chg: m.chg === true };
  });
  ipcOn('pc-alert', (e, m) => {
    if (!trusted(e) || !m || typeof m !== 'object') return;
    const pct = Number(m.pct);
    if (m.kind === 'bat' && Number.isFinite(pct) && pct >= 0 && pct <= 100 && settings().pcAlertBat)
      pcAlert('bat', pct <= 10 ? 'Batería del PC muy baja' : 'Batería del PC baja', `${Math.round(pct)} %: conecta el cargador`, 20 * 60e3);
  });
  // Cuánto gasta Boya ahora mismo (todos sus procesos): CPU como % de la CPU total del PC, y memoria en MB
  ipcHandle('app-perf', () => {
    try {
      const ms = app.getAppMetrics(); let cpu = 0, mem = 0;
      for (const m of ms) { cpu += (m.cpu && m.cpu.percentCPUUsage) || 0; mem += (m.memory && m.memory.workingSetSize) || 0; }
      return { cpu: Math.round(cpu / Math.max(1, os.cpus().length) * 10) / 10, mb: Math.round(mem / 1024), procs: ms.length };
    } catch { return null; }
  });
  ipcHandle('has-battery', () => hasBattery());
  ipcOn('bridge-restart', () => bridge.restart());
  ipcHandle('bridge-diag', () => {
    const mm = lastMedia && lastMedia.has ? `\nÚltima música leída: app=${lastMedia.app} · estado=${lastMedia.status} · posición=${lastMedia.pos} s · duración=${lastMedia.dur} s` : '\nÚltima música leída: nada';
    const ps = pant ? `\nSegunda pantalla: ${pant.installed ? 'instalada' : 'no'}${pant.on ? ' · encendida' : ''}${pant.err ? ' · ' + pant.err : ''}` : '';
    return bridge.diagnostics() + mm + ps + `\nBoya ${app.getVersion()} · Electron ${process.versions.electron} · Windows ${os.release()}`;
  });
}

app.on('web-contents-created', (_e, wc) => { wc.on('will-attach-webview', ev => ev.preventDefault()); });
app.on('second-instance', (_e, argv) => { const ps = pathsFromArgv(argv); if (ps.length) queueFiles(ps); });
app.whenReady().then(() => {
  applySendTo(settings().sendToMenu); cleanGpuPref();
  if (pathsFromArgv(process.argv).length) setTimeout(() => send('toast', { title: 'Boya estaba cerrada', text: 'Ya está abierta: vuelve a enviar los archivos al móvil', icon: '📤', ms: 6000 }), 7000);
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  createWindow();
  if (!app.isPackaged) {
    try { fs.writeFileSync(path.join(__dirname, 'electron-path.txt'), process.execPath); } catch {}
  }
  const cfg = readCfg();
  if (cfg.autostart === undefined) { cfg.autostart = true; writeCfg(cfg); }
  applyAutostart(cfg.autostart);

  // Al cambiar la canción, la portada o la pausa se avisa al móvil para que ponga al día sus widgets. Va sin datos y como mucho una vez por segundo y pico.
  let mediaSig = '', mediaT = 0;
  const mediaPush = () => { clearTimeout(mediaT); mediaT = setTimeout(() => { if (settings().remoteAct !== false && link.wantsMedia()) link.send({ c: 'media' }); }, 1200); };
  bridge.on('media', m => {
    lastMedia = m; send('media', m);
    const sig = m && m.has ? `${m.key}|${m.status === 'Playing'}` : '';
    if (sig !== mediaSig) { mediaSig = sig; mediaPush(); }
  });
  bridge.on('thumb', m => { coverRaw = m && typeof m.data === 'string' && m.data.length < 12e6 ? { key: String(m.key || ''), data: m.data } : null; coverJpg = null; send('thumb', m); mediaPush(); });
  bridge.on('audio', m => send('audio', m));
  bridge.on('devices', m => send('devices', m));
  bridge.on('bright', m => send('bright', m));
  bridge.on('apps', m => send('apps', m));
  bridge.on('radios', m => send('radios', m));
  bridge.on('device', m => {
    if (settings().toastDevices === false) return;
    const name = String(m.name || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 80);
    if (!name) return;
    const en = settings().lang === 'en', on = m.action === 'connected';
    const ICONS = { Keyboard: '⌨️', Mouse: '🖱️', Camera: '📷', Image: '📷', DiskDrive: '💾', WPD: '📱', Printer: '🖨️', Bluetooth: '🎧', HIDClass: '🎮' };
    send('toast', { title: on ? (en ? 'Device connected' : 'Dispositivo conectado') : (en ? 'Device disconnected' : 'Dispositivo desconectado'), text: name, icon: ICONS[m.cls] || '🔌', ms: 3500 });
  });
  bridge.on('status', st => { lastBridge = st; send('bridge-status', st); });
  // ---- acciones remotas desde el móvil (act-get / act): lista cerrada, con su propio interruptor ----
  let lastAudio = { vol: -1, mute: false }, lastBright = { supported: false, value: 0 };
  // Salidas de sonido: el móvil recibe un identificador corto y solo puede elegir una de esta lista
  let lastOuts = [], lastOut = '', outWant = null;
  const outId = id => crypto.createHash('sha1').update(String(id)).digest('hex').slice(0, 12);
  bridge.on('devices', m => { lastOuts = (m && Array.isArray(m.list) ? m.list.flat(3) : []).filter(x => x && typeof x.id === 'string' && x.id && x.name).slice(0, 16); lastOut = String((m && m.current) || ''); if (outWant && outWant.id === lastOut) outWant = null; });
  // recién elegida, se da por buena un momento: Windows tarda en cambiar. Si al final no cambia, vuelve a salir la de verdad
  const outNow = () => (outWant && Date.now() - outWant.t < 3000 ? outWant.id : lastOut);
  bridge.on('audio', m => { if (m && typeof m.vol === 'number') lastAudio = { vol: m.vol, mute: !!m.mute }; });
  bridge.on('bright', m => { if (m) lastBright = { supported: !!m.supported, value: Number.isFinite(m.value) ? m.value : 0 }; });
  const TAB_NAMES = { music: 'Música', sound: 'Sonido', bright: 'Brillo', output: 'Salida', conn: 'Conexiones', apps: 'Apps', launcher: 'Lanzador', phone: 'Móvil', system: 'Equipo', settings: 'Ajustes' };
  const appId = f => crypto.createHash('sha1').update(String(f.path || '')).digest('hex').slice(0, 12);
  // Bloquear / suspender / apagar desde el móvil: solo órdenes cerradas (nunca texto del móvil en un comando)
  let shutAt = 0, shutTimer = 0;
  const SHUT_MIN = [1, 15, 30, 60, 120];
  const powerCmd = (a, v) => {
    if (a === 'lock') return ['rundll32.exe', ['user32.dll,LockWorkStation']];
    if (a === 'sleep') return ['rundll32.exe', ['powrprof.dll,SetSuspendState', '0,1,0']];
    if (a === 'shutdown' && SHUT_MIN.includes(v)) return ['shutdown.exe', ['/s', '/t', String(v * 60)]];
    if (a === 'shutdown-cancel') return ['shutdown.exe', ['/a']];
    return null;
  };
  const doPower = (a, v) => {
    if (settings().remotePower === false) return;
    const c = powerCmd(a, v); if (!c) return;
    if (a === 'shutdown') { shutAt = Date.now() + v * 60e3; clearTimeout(shutTimer); shutTimer = setTimeout(() => { shutAt = 0; }, v * 60e3 + 5000); send('toast', { title: 'Apagado programado', text: `Desde el móvil: el PC se apagará en ${v} min`, icon: '⏻', ms: 6000 }); }
    if (a === 'shutdown-cancel') { shutAt = 0; clearTimeout(shutTimer); send('toast', { title: 'Apagado cancelado', text: 'Desde el móvil', icon: '⏻', ms: 4000 }); }
    if (process.platform === 'win32') execFile(c[0], c[1], { windowsHide: true, timeout: 10000 }, () => {});
  };
  link.__powerCmd = powerCmd;
  const actState = () => {
    const c = settings(), m = lastMedia && lastMedia.has ? lastMedia : null;
    const clean = t => String(t || '').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 120);
    return {
      state: { has: !!m, playing: !!m && m.status === 'Playing', title: m ? clean(m.title) : '', artist: m ? clean(m.artist) : '', vol: lastAudio.vol, mute: lastAudio.mute, bright: lastBright.supported ? Math.round(lastBright.value) : -1, bat: lastPcBat ? lastPcBat.pct : -1, chg: !!(lastPcBat && lastPcBat.chg) },
      tabs: c.tabOrder.filter(t => TAB_NAMES[t] && !c.hiddenTabs.includes(t) && !(t === 'bright' && !lastBright.supported)).map(t => [TAB_NAMES[t], t]),
      outs: lastOuts.map(d => [clean(d.name).slice(0, 80), outId(d.id)]), out: lastOuts.length ? outId(outNow()) : '',
      power: c.remotePower !== false ? { shutAt } : null,
      apps: favs().slice(0, 40).map(f => [clean(f.name).slice(0, 60), appId(f)])
    };
  };
  link.inHandler = async msg => {
    if (settings().acceptFiles === false) return { err: 'off' };
    if (msg.type === 'fput-start') {
      const r = await incoming.start({ name: msg.name, size: msg.size });
      if (!r.err) { fileIn = null; fileInState('going', { name: r.name, size: msg.size, got: 0 }); }
      return r;
    }
    if (msg.type === 'fput') {
      const r = await incoming.chunk(msg);
      if (r.got !== undefined && !r.err && fileIn) { fileIn.got = r.got; const now = Date.now(); if (now - fileInPushT > 1000) { fileInPushT = now; pushLink(); } }
      if (r.err === 'write' && fileIn) fileInState('fail');
      return r;
    }
    if (msg.type === 'fput-end') {
      const r = await incoming.end(msg);
      if (r.saved) { lastSaved = r.saved; fileInState('done', { name: r.name, got: r.size, size: r.size }); send('toast', { title: 'Archivo recibido', text: r.name, icon: '📥', ms: 5000 }); return { name: r.name }; }
      if (r.err !== 'short') fileInState('fail');
      return r;
    }
    incoming.abort(msg); if (fileIn && fileIn.state === 'going') fileInState('fail'); return {};
  };
  // Aviso en la isla mientras se comparte: datos del vídeo y qué gráfica codifica (se recuerda la última vista; el porcentaje va cambiando)
  let encInfo = null, shareTimer = null;
  const encWatch = new EncWatcher(m => { encInfo = { name: m.name || (encInfo && encInfo.name) || '', util: m.util, seen: m.util !== null || !!(encInfo && encInfo.seen) }; });
  const shareInfo = () => { const s = screenShare.stats(); return s ? { ...s, gpu: encInfo ? encInfo.name : '', util: encInfo ? encInfo.util : null, ctl: control.on, ctlPaused: control.isPaused } : null; };
  const pushShare = () => send('share', shareInfo());
  ipcHandle('share-get', () => shareInfo());
  ipcHandle('share-stop', () => { screenShare.stop('Lo paraste desde la isla'); return true; });
  const guard = () => {
    ctlGuard = !!(control && control.on && !control.isPaused);
    if (win && !win.isDestroyed()) win.setIgnoreMouseEvents(wantIgnore || ctlGuard, { forward: true });
    for (const r of docks.values()) if (r.win && !r.win.isDestroyed()) r.win.setIgnoreMouseEvents(r.wantIgnore !== false || ctlGuard, { forward: true });
  };
  control = new Control({ idleMin: () => settings().ctlIdle, enabled: () => settings().remoteControl === true, pid: process.pid, rect: () => (screenShare.state === 'ok' ? screenShare.monRect : null), active: () => { guard(); rebuildMenu(); pushShare(); }, paused: () => { guard(); pushShare(); }, startAt: r => (dockWatch ? dockWatch.startButton(r) : null), toast: t => send('toast', { ...t, first: true }) });
  link.ctlHandler = (msg, conn) => control.accept(msg, conn);
  ipcHandle('control-stop', () => { control.stop('Lo has cortado desde la isla'); return true; });
  screen.on('display-metrics-changed', (_e, _d, ch) => { if (ch.some(x => x !== 'workArea')) control.stop('Ha cambiado la pantalla'); });
  for (const ev of ['display-added', 'display-removed']) screen.on(ev, () => control.stop('Ha cambiado la pantalla'));
  // Segunda pantalla: el móvil como otro monitor. Solo se enciende mientras se usa.
  const asker = new Asker({ ipcMain, BrowserWindow, screen });
  pant = new SecondScreen({ enabled: () => settings().extScreen !== false && settings().screenShare !== false, changed: () => send('pant', pant.state()) });
  const strayScreen = () => { try { if (readCfg().pantOurs === true && screen.getAllDisplays().some(d => /\bMTT\b/.test(d.label || ''))) pant.stray(); } catch {} };
  pant.refresh().then(strayScreen, () => {});
  screen.on('display-added', () => setTimeout(strayScreen, 3000));
  const pantGuide = () => asker.ask('', null, 'guide').then(() => true);
  ipcHandle('pant-get', async () => { await pant.refresh(); return pant.state(); });
  ipcHandle('pant-guide', pantGuide);
  ipcHandle('pant-install', async () => {
    if (screenShare.state === 'asking' || pant.busy) return pant.state();
    let a; while ((a = await asker.ask('', null, 'install')) === 'guide') await pantGuide();
    if (a !== 'yes') return pant.state();
    const had = await pant.refresh();
    if (await pant.install() && !had) writeCfg({ ...readCfg(), pantOurs: true });
    return pant.state();
  });
  ipcHandle('pant-remove', async () => {
    stopScreenShare('Se está quitando la segunda pantalla', true);
    if (await pant.remove()) { const c = readCfg(); delete c.pantOurs; writeCfg(c); }
    return pant.state();
  });
  /** Espera a que Boya también vea el monitor nuevo donde ha dicho Windows, y devuelve su identificador. */
  const settle = async r => {
    for (let i = 0; i < 30; i++) {
      const d = screen.getAllDisplays().find(x => { const p = process.platform === 'win32' ? screen.dipToScreenRect(null, x.bounds) : x.bounds; return Math.abs(p.x - r.x) <= 2 && Math.abs(p.y - r.y) <= 2 && Math.abs(p.width - r.width) <= 2 && Math.abs(p.height - r.height) <= 2; });
      await new Promise(f => setTimeout(f, d ? 300 : 100));
      if (d) return String(d.id);
    }
    return '';
  };
  const screenShare = new ScreenShare({
    control, asker, pant, settle,
    ipcMain, BrowserWindow, session, screen, desktopCapturer, dialog,
    enabled: () => settings().screenShare !== false, locked: () => { try { return pcLocked && powerMonitor.getSystemIdleState(60) === 'locked'; } catch { return pcLocked; } },
    fast: new FastCap(), nvidiaFirst: () => settings().screenGpu !== false,
    physRect: x => (process.platform === 'win32' ? screen.dipToScreenRect(null, x.bounds) : null),
    toast: t => send('toast', t),
    active: on => {
      screenSharing = on; if (tray) tray.setToolTip(on ? 'Boya · compartiendo la pantalla con el móvil' : 'Boya'); rebuildMenu();
      encInfo = null; clearInterval(shareTimer);
      if (on) { encWatch.start(); shareTimer = setInterval(pushShare, 2000); } else encWatch.stop();
      pushShare();
    }
  });
  stopScreenShare = (why, onlyExt) => { if (!onlyExt || screenShare.ext) screenShare.stop(why); };
  // Al bloquear o suspender el PC se corta todo: ni control ni imagen. Al volver hay que pedirlo y aceptarlo otra vez.
  if (powerMonitor) {
    for (const ev of ['lock-screen', 'suspend', 'user-did-resign-active']) powerMonitor.on(ev, () => { if (ev === 'lock-screen') pcLocked = true; control.stop(null); if (phoneView) phoneView.uncontrol('El PC se ha bloqueado'); screenShare.stop('El PC se ha bloqueado'); });
    powerMonitor.on('unlock-screen', () => { pcLocked = false; });
  }
  phoneView = new PhoneView({ ipcMain, BrowserWindow, screen, clipboard, enabled: () => settings().phoneView !== false, prefs: () => settings(), last: () => readCfg().pvLast, saveLast: v => writeCfg({ ...readCfg(), pvLast: v }), toast: t => send('toast', t), active: () => rebuildMenu() });
  link.upHandler = (msg, conn) => phoneView.accept(msg, conn);
  link.scrHandler = (msg, peer) => screenShare.handle(msg, peer);
  link.streamHandler = (msg, out, begin) => screenShare.attach(msg, out, begin);
  link.fileHandler = async msg => {
    if (msg.type === 'fget') {
      const r = await fileOffers.read({ fid: msg.fid, off: msg.off, len: msg.len });
      if (!r) { if (fileSend && fileSend.fid === msg.fid && fileSend.state !== 'done') fileState('fail'); return null; }
      if (fileSend && fileSend.fid === msg.fid) {
        fileSend.got = Math.max(fileSend.got, r.off + r.n); fileSend.state = 'going';
        const now = Date.now(); if (now - filePushT > 1000) { filePushT = now; pushLink(); }
      }
      return r;
    }
    const d = fileOffers.done({ fid: msg.fid, ok: msg.ok });
    if (!d) return null;
    if (fileSend && fileSend.fid === msg.fid) {
      fileState(d.complete ? 'done' : 'fail', d.complete ? { got: d.size } : {});
      if (d.complete) send('toast', { title: 'Archivo enviado', text: d.name, icon: '✔', ms: 4000 });
    }
    return { done: true };
  };
  // Portada para el widget del móvil: 520 px en JPG. Solo se manda si la pide y no la tiene ya. Windows suele dar imágenes pequeñas: se amplían aquí, que se nota menos que en el móvil.
  const cover = () => {
    if (!lastMedia || !lastMedia.has || !coverRaw || coverRaw.key !== lastMedia.key) return null;
    if (!coverJpg) {
      coverJpg = { k: crypto.createHash('sha1').update('520|' + coverRaw.data).digest('hex').slice(0, 12), d: '' };
      try {
        const img = nativeImage.createFromBuffer(Buffer.from(coverRaw.data, 'base64'));
        if (!img.isEmpty()) { const z = img.getSize(), side = z.width <= z.height ? { width: 520 } : { height: 520 }; const o = img.resize({ ...side, quality: 'best' }); for (const q of [90, 75, 55]) { coverJpg.d = o.toJPEG(q).toString('base64'); if (coverJpg.d.length <= 200000) break; } }
      } catch { coverJpg.d = ''; }
      if (coverJpg.d.length > 200000) coverJpg.d = '';
    }
    return coverJpg.d ? coverJpg : null;
  };
  link.actHandler = msg => {
    if (settings().remoteAct === false) return { disabled: true };
    if (msg.type === 'act') {
      const a = msg.act, v = msg.arg;
      if (a === 'playpause' || a === 'next' || a === 'prev') bridge.send(a);
      else if (a === 'vol' && typeof v === 'number' && Number.isFinite(v)) { const x = Math.min(1, Math.max(0, v)), wasMuted = lastAudio.mute; bridge.send('vol ' + x.toFixed(3)); if (x > 0 && wasMuted) bridge.send('mute 0'); lastAudio = { vol: x, mute: x > 0 ? false : wasMuted }; }
      else if (a === 'mute' && typeof v === 'boolean') { bridge.send('mute ' + (v ? 1 : 0)); lastAudio.mute = v; }
      else if (a === 'bright' && typeof v === 'number' && Number.isFinite(v) && lastBright.supported) { const x = Math.round(Math.min(100, Math.max(0, v))); bridge.send('bright ' + x); lastBright.value = x; }
      else if (a === 'output' && typeof v === 'string' && /^[0-9a-f]{12}$/.test(v)) { const d = lastOuts.find(x => outId(x.id) === v); if (d) { outWant = { id: d.id, t: Date.now() }; bridge.send('device ' + d.id); } }
      else if (a === 'island') send('toggle');
      else if (a === 'lock' || a === 'sleep' || a === 'shutdown' || a === 'shutdown-cancel') doPower(a, v);
      else if (a === 'tab' && typeof v === 'string' && TAB_NAMES[v] && !settings().hiddenTabs.includes(v)) send('open-panel', v);
      else if (a === 'launch' && typeof v === 'string' && /^[0-9a-f]{12}$/.test(v)) {
        const f = favs().find(x => appId(x) === v);   // solo apps que ya están fijadas en Boya; el móvil nunca manda rutas
        if (f && f.path) shell.openPath(f.path).then(err => { if (err) console.error('No se pudo abrir:', err); });
      }
    }
    const st = actState();
    if (typeof msg.art === 'string') { const c = cover(); st.state.artKey = c ? c.k : ''; if (c && c.k !== msg.art) st.art = c.d; }
    if (msg.sys === true) {
      wantSys();
      const total = os.totalmem(), free = os.freemem(), fresh = hwNow();
      const g = fresh && fresh.gpu;
      if (msg.live === true) { if (sysPct.cpu !== null && Date.now() - sysAt > 2000) sampleSys2(); sysLive = Date.now() + 20e3; syncHw(); clearTimeout(sysLiveT); sysLiveT = setTimeout(syncHw, 21e3); }
      const tot = Math.round(total / 1073741824 * 10) / 10, used = Math.round((total - free) / 1073741824 * 10) / 10;
      const gp = gpusNow(fresh).map(x => ({ n: x.name.slice(0, 40), k: x.kind === 'dedicated' ? 'd' : 'i', u: x.util == null ? -1 : Math.round(x.util), t: x.temp == null ? -1 : Math.round(x.temp), mu: x.memUsed == null ? -1 : Math.round(x.memUsed), mt: x.memTotal == null ? -1 : Math.round(x.memTotal) }));
      // la gráfica «principal» (la que ya usaban los widgets): la dedicada si la hay; si no, la única
      const main = gp.find(x => x.k === 'd') || gp[0];
      st.state.sys = {
        cpu: sysPct.cpu === null ? -1 : sysPct.cpu, ram: Math.round((1 - free / total) * 100), ramUsed: used, ramTotal: tot,
        gpu: main && main.u >= 0 ? main.u : (g && Number.isFinite(g.util) ? Math.round(g.util) : (fresh && Number.isFinite(fresh.gpuUtil) ? Math.round(fresh.gpuUtil) : -1)),
        temp: fresh ? Math.round(Math.max((g && g.temp) || 0, fresh.temp || 0)) || -1 : -1,
        mhz: fresh && fresh.mhz > 0 ? Math.round(fresh.mhz) : -1,
        gpus: gp,
        net: (() => { measurePing(); const n = netNow(); return { dn: n.rx === null ? -1 : n.rx, up: n.tx === null ? -1 : n.tx, ping: n.ping === null ? -1 : n.ping }; })()
      };
    }
    return st;
  };
  bridge.start();
  { // tema privado aleatorio la primera vez
    const c = readCfg();
    if (!c.ntfy || !isValidTopic(c.ntfy.topic)) writeCfg({ ...c, ntfy: { ...(c.ntfy || {}), topic: newTopic() } });
  }
  ntfy.on('message', m => { const t = phoneToast(m); deliverPhone(t, { app: t.title, title: t.title, text: t.text }); });
  ntfy.on('status', c => send('phone-status', { connected: c }));
  ntfy.configure(phoneCfg());
  link.on('notif', n => { const t = linkToast(n); deliverPhone(t, n); if (phoneAllowed(n)) noteRecent(n, t); });
  link.cfgHandler = remoteCfg;
  link.on('gone', g => dropRecent(g.nid));
  link.on('share', sh => {
    lastShared = { text: sh.text, t: Date.now() };
    clipboard.writeText(sh.text);
    send('toast', { title: 'Texto del móvil copiado', text: sh.text.replace(/\s+/g, ' ').slice(0, 160), icon: '📋' });
    pushLink();
  });
  link.on('status', () => pushLink());
  { let wasOn = false; setInterval(() => { const o = link.phoneOnline(); if (o !== wasOn) { wasOn = o; pushLink(); } }, 5000); }
  link.configure({ key: linkKey(), port: LINK_PORT });
  startNotifyServer();

  ipcOn('ignore-mouse', (_e, ignore) => {
    wantIgnore = !!ignore;
    if (win) win.setIgnoreMouseEvents(wantIgnore || ctlGuard, { forward: true });
  });
  const CMDS = new Set(['vol', 'mute', 'playpause', 'next', 'prev', 'seek', 'device', 'bright', 'wifi', 'bt', 'appson', 'appvol', 'appmute']);
  ipcOn('cmd', (_e, name, arg) => {
    if (typeof name !== 'string' || !CMDS.has(name)) return;
    if (arg === undefined || arg === null) return bridge.send(name);
    // Sin saltos de línea ni caracteres de control: una línea = una orden.
    const a = String(arg).replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 300);
    bridge.send(`${name} ${a}`);
  });
  ipcOn('open-settings', (_e, uri) => {
    if (typeof uri === 'string' && uri.startsWith('ms-settings:')) shell.openExternal(uri);
  });
  ipcHandle('lyrics', (_e, p) => getLyrics(p));

  // ---- lanzador ----
  let appIndex = [], appIndexAt = 0;
  const refreshIndex = async () => {
    if (appIndex.length && Date.now() - appIndexAt < 5 * 60 * 1000) return;
    appIndexAt = Date.now();
    const dirs = [
      path.join(process.env.ProgramData || 'C:\\ProgramData', 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
      path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs')
    ];
    appIndex = await launcher.buildIndex(dirs);
  };
  const iconCache = new Map();
  const iconOf = async p => {
    if (iconCache.has(p)) return iconCache.get(p);
    try { const url = (await app.getFileIcon(p, { size: 'large' })).toDataURL(); iconCache.set(p, url); return url; }
    catch { return ''; }
  };
  const favs = () => (Array.isArray(readCfg().favorites) ? readCfg().favorites : []);
  const withIcons = list => Promise.all(list.map(async f => ({ ...f, icon: await iconOf(f.path) })));
  ipcHandle('launcher-get', async () => { refreshIndex(); return withIcons(favs()); });
  const addFavs = async kind => {
    const r = await dialog.showOpenDialog(kind === 'folder'
      ? { properties: ['openDirectory', 'multiSelections'] }
      : { properties: ['openFile', 'multiSelections'], filters: [
          { name: 'Aplicaciones y accesos directos', extensions: ['exe', 'lnk', 'url', 'bat', 'cmd'] },
          { name: 'Todos los archivos', extensions: ['*'] }] });
    if (r.canceled) return null;
    const list = favs();
    for (const p of r.filePaths) {
      if (!list.some(f => f.path === p)) list.push({ name: path.basename(p).replace(/\.(exe|lnk|url|bat|cmd)$/i, ''), path: p });
    }
    writeCfg({ ...readCfg(), favorites: list });
    pushDock();
    return withIcons(list);
  };
  ipcHandle('launcher-add', (_e, kind) => addFavs(kind));
  ipcHandle('launcher-remove', async (_e, p) => {
    const list = favs().filter(f => f.path !== p);
    writeCfg({ ...readCfg(), favorites: list });
    pushDock();
    return withIcons(list);
  });
  // ---- dock: usa los mismos favoritos que el Lanzador y añade las ventanas abiertas ----
  if (powerMonitor) {
    powerMonitor.on('suspend', () => { if (settings().pcAlertPower) pcAlert('power', 'El PC se ha suspendido', 'Boya no podrá avisarte hasta que vuelva', 60e3); });
  }
  const { HwWatcher } = require('./hwwatch');
  hw = new HwWatcher();
  hw.on('hw', m => { if (m && !m.partial && m.gpus && m.gpus.length) knownGpus = m.gpus.map(x => ({ name: x.name, kind: x.kind, util: null, temp: null, memUsed: null, memTotal: x.memTotal ?? null })); hwSeen(m); send('hw', m); tempAlertCheck(m); });
  const { WinWatcher } = require('./winwatch');
  dockWatch = new WinWatcher();
  let curWins = [];                 // ventanas abiertas (con la pantalla en la que está cada una)
  const lastDisp = new Map();       // hwnd -> última pantalla conocida (las minimizadas no dan posición)
  const normExe = p => String(p || '').replace(/\//g, '\\').toLowerCase();
  const favTargetCache = new Map();
  const favTarget = f => {          // programa al que apunta una app fijada (para saber si está abierta)
    const p = String(f.path || '');
    if (favTargetCache.has(p)) return favTargetCache.get(p);
    let t = '';
    if (/\.exe$/i.test(p)) t = normExe(p);
    else if (/\.lnk$/i.test(p)) {
      try { t = normExe((shell.readShortcutLink(p) || {}).target); } catch { t = ''; }
      if (/\\explorer\.exe$/.test(t) && !/explorer|explorador/i.test(f.name || '')) t = ''; // accesos a apps de la Tienda
    }
    favTargetCache.set(p, t); return t;
  };
  dockWatch.on('fs', m => {
    let id = null;
    if (m && m.on) {
      id = dockDisplay().id;
      if (Number.isFinite(m.x) && Number.isFinite(m.y)) { try { id = screen.getDisplayNearestPoint(screen.screenToDipPoint({ x: m.x, y: m.y })).id; } catch {} }
    }
    if (id !== fsDisp) { fsDisp = id; applyFs(); }
  });
  dockWatch.on('press', () => { if (under) send('under-press', true); });
  dockWatch.on('under', on => { if (on !== under) { under = on; send('under', on); watchCursor(on); } });
  dockWatch.on('wins', list => {
    const main = dockDisplay().id, out = [];
    for (const w of Array.isArray(list) ? list.slice(0, 200) : []) {
      if (!w || !Number.isFinite(w.h) || typeof w.exe !== 'string') continue;
      let disp = lastDisp.get(w.h) || main;
      if (Number.isFinite(w.x) && Number.isFinite(w.y) && w.x > -20000 && w.y > -20000) {
        try { disp = screen.getDisplayNearestPoint(screen.screenToDipPoint({ x: w.x, y: w.y })).id; } catch {}
      }
      lastDisp.set(w.h, disp);
      out.push({ h: w.h, exe: w.exe, key: normExe(w.exe), name: String(w.name || '').slice(0, 80), title: String(w.title || '').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 120), min: !!w.min, fg: !!w.fg, disp });
    }
    if (lastDisp.size > 400) { const live = new Set(out.map(w => w.h)); for (const k of [...lastDisp.keys()]) if (!live.has(k)) lastDisp.delete(k); }
    curWins = out; pushDock();
  });
  // Qué muestra el dock de cada pantalla. La principal muestra todo; en las demás se elige entre
  // «solo apps con ventanas en esa pantalla» (local) o «todas las del dock» (all).
  const slim = w => ({ h: w.h, title: w.title, min: w.min, fg: w.fg });
  async function dockModel(id) {
    const c = settings(), isMain = id === dockDisplay().id, local = !isMain && c.dockOther === 'local';
    const wins = c.dockRunning ? curWins.filter(w => !local || w.disp === id) : [];
    const byExe = new Map();
    for (const w of wins) { if (!byExe.has(w.key)) byExe.set(w.key, []); byExe.get(w.key).push(w); }
    const used = new Set(), items = [];
    for (const f of favs()) {
      const t = favTarget(f), ws = t ? (byExe.get(t) || []) : [];
      if (t && ws.length) used.add(t);
      if (local && !ws.length) continue;
      items.push({ key: f.path, name: f.name, pinned: true, icon: await iconOf(f.path), wins: ws.map(slim) });
    }
    for (const [k, ws] of byExe) {
      if (used.has(k)) continue;
      items.push({ key: ws[0].exe, name: ws[0].name || path.basename(ws[0].exe).replace(/\.exe$/i, ''), pinned: false, icon: await iconOf(ws[0].exe), wins: ws.map(slim) });
    }
    return items;
  }
  const dockSeq = new Map();
  pushDock = async () => {
    for (const r of [...docks.values()]) {
      const n = (dockSeq.get(r.id) || 0) + 1; dockSeq.set(r.id, n);
      try {
        const items = await dockModel(r.id);
        if (dockSeq.get(r.id) !== n || !r.win || r.win.isDestroyed()) continue;
        r.win.webContents.send('dock-data', { cfg: dockCfg(), items });
      } catch (e) { console.error('Dock:', e.message); }
    }
  };
  const dockOn = (ch, fn) => ipcMain.on(ch, (e, ...a) => { const r = dockRec(e); if (r) fn(r, ...a); });
  ipcMain.handle('dock-get', async e => {
    const r = dockRec(e); if (!r) throw new Error('No autorizado');
    return { cfg: dockCfg(), items: await dockModel(r.id) };
  });
  dockOn('dock-ignore', (r, v) => { r.wantIgnore = !!v; if (r.win && !r.win.isDestroyed()) r.win.setIgnoreMouseEvents(!!v || ctlGuard, { forward: true }); });
  const openFav = p => shell.openPath(p).then(err => { if (err) console.error('No se pudo abrir:', err); });
  const winAct = (cmd, h) => { dockWatch.send(cmd + ' ' + h); };
  const findItem = async (r, key) => (typeof key === 'string' ? (await dockModel(r.id)).find(i => i.key === key) : null);
  // clic en un icono: abrir si no está abierta; si lo está, traerla (o minimizarla si ya es la activa, como la barra de tareas)
  dockOn('dock-click', async (r, key) => {
    const it = await findItem(r, key); if (!it) return;
    const ws = it.wins;
    if (!ws.length) { if (it.pinned && favs().some(f => f.path === it.key)) openFav(it.key); return; }
    const fgi = ws.findIndex(w => w.fg);
    if (ws.length === 1) { if (ws[0].fg && !ws[0].min) winAct('min', ws[0].h); else winAct('focus', ws[0].h); return; }
    winAct('focus', ws[(fgi + 1) % ws.length].h);
  });
  // miniaturas de las ventanas de una app (solo bajo demanda, al pasar el ratón); las minimizadas no se pueden capturar
  let thumbJob = null, thumbCache = { t: 0, data: {} };
  const grabThumbs = () => {
    if (Date.now() - thumbCache.t < 1500) return Promise.resolve(thumbCache.data);
    if (!thumbJob) {
      thumbJob = desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 360, height: 225 }, fetchWindowIcons: false })
        .then(src => {
          const data = {};
          for (const s of src) {
            const m = /^window:(\d+):/.exec(String(s.id));
            if (m && s.thumbnail && !s.thumbnail.isEmpty()) data[m[1]] = 'data:image/jpeg;base64,' + s.thumbnail.toJPEG(72).toString('base64');
          }
          thumbCache = { t: Date.now(), data }; return data;
        })
        .catch(e => { console.error('Vistas previas:', e.message); return {}; })
        .finally(() => { thumbJob = null; });
    }
    return thumbJob;
  };
  ipcMain.handle('dock-previews', async (e, key) => {
    const r = dockRec(e); if (!r) throw new Error('No autorizado');
    const it = await findItem(r, key);
    if (!it || !it.wins.length || settings().dockPreview === false) return {};
    const all = await grabThumbs(), out = {};
    for (const w of it.wins.slice(0, 6)) if (!w.min && all[String(w.h)]) out[String(w.h)] = all[String(w.h)];
    return out;
  });
  const knownWin = h => Number.isFinite(h) && curWins.some(w => w.h === h);
  dockOn('dock-focus', (_r, h) => { if (knownWin(h)) winAct('focus', h); });
  dockOn('dock-closewin', (_r, h) => { if (knownWin(h)) winAct('close', h); });
  dockOn('dock-add', () => { addFavs('file'); });
  // reordenar: acepta también un subconjunto (el dock de otra pantalla puede mostrar solo algunas apps)
  dockOn('dock-reorder', (_r, keys) => {
    const cur = favs();
    if (!Array.isArray(keys) || !keys.length || keys.length > cur.length) return;
    const set = new Set(keys);
    if (set.size !== keys.length || keys.some(k => typeof k !== 'string' || !cur.some(f => f.path === k))) return;
    const byPath = new Map(cur.map(f => [f.path, f])), q = keys.map(k => byPath.get(k)), out = [];
    for (const f of cur) out.push(set.has(f.path) ? q.shift() : f);
    writeCfg({ ...readCfg(), favorites: out });
    pushDock();
  });
  dockOn('dock-menu', async (r, key) => {
    const en = settings().lang === 'en';
    const it = typeof key === 'string' ? await findItem(r, key) : null;
    if (typeof key === 'string' && !it) { if (r.win && !r.win.isDestroyed()) r.win.webContents.send('dock-menu-closed'); return; } // el icono ya no existe
    let tpl;
    if (it) {
      const ws = it.wins, short = t => { t = t || (en ? '(no title)' : '(sin título)'); return t.length > 56 ? t.slice(0, 55) + '…' : t; };
      tpl = [];
      if (ws.length) {
        for (const w of ws.slice(0, 12)) tpl.push({ label: short(w.title) + (w.min ? (en ? '  (minimized)' : '  (minimizada)') : ''), click: () => winAct('focus', w.h) });
        tpl.push({ type: 'separator' });
      }
      tpl.push({ label: ws.length ? (en ? 'Open new window' : 'Abrir otra ventana') : (en ? 'Open' : 'Abrir'), click: () => openFav(it.key) });
      tpl.push({ label: en ? 'Show in folder' : 'Mostrar en la carpeta', click: () => { try { shell.showItemInFolder(it.key); } catch {} } });
      if (ws.length) tpl.push({ label: ws.length > 1 ? (en ? 'Close all windows' : 'Cerrar todas las ventanas') : (en ? 'Close window' : 'Cerrar la ventana'), click: () => { for (const w of ws) winAct('close', w.h); } });
      tpl.push({ type: 'separator' });
      tpl.push(it.pinned
        ? { label: en ? 'Remove from dock' : 'Quitar del dock', click: () => { writeCfg({ ...readCfg(), favorites: favs().filter(f => f.path !== it.key) }); pushDock(); } }
        : { label: en ? 'Pin to dock' : 'Fijar en el dock', click: () => { if (!favs().some(f => f.path === it.key)) writeCfg({ ...readCfg(), favorites: [...favs(), { name: it.name, path: it.key }].slice(0, 60) }); pushDock(); } });
    } else {
      tpl = [
        { label: en ? 'Add app…' : 'Añadir aplicación…', click: () => { addFavs('file'); } },
        { label: en ? 'Add folder…' : 'Añadir carpeta…', click: () => { addFavs('folder'); } },
        { type: 'separator' },
        { label: en ? 'Turn dock off (back on in Settings)' : 'Desactivar el dock (se vuelve a activar en Ajustes)', click: () => { applySettings({ dock: 'off' }); } }
      ];
    }
    if (!r.win || r.win.isDestroyed()) return;
    Menu.buildFromTemplate(tpl).popup({ window: r.win, callback: () => { if (r.win && !r.win.isDestroyed()) r.win.webContents.send('dock-menu-closed'); } });
  });
  applyDock();
  ipcHandle('launcher-search', async (_e, q) => { await refreshIndex(); return launcher.search(appIndex, q); });
  ipcHandle('icon', (_e, p) => { p = String(p); return path.isAbsolute(p) && fs.existsSync(p) ? iconOf(p) : ''; });
  ipcOn('launch', (_e, p) => {
    if (favs().some(f => f.path === p) || appIndex.some(i => i.path === p)) {
      shell.openPath(p).then(err => { if (err) console.error('No se pudo abrir:', err); });
    }
  });
  // ---- móvil ----
  ipcHandle('phone-get', () => { const { server, topic, whatsapp } = phoneCfg(); return { server, topic, whatsapp, connected: ntfy.connected }; });
  ipcHandle('phone-set', (_e, p) => {
    const patch = {};
    if (p && p.topic !== undefined) { if (!isValidTopic(p.topic)) return { error: 'El tema debe tener entre 6 y 64 letras, números, - o _' }; patch.topic = String(p.topic); }
    if (p && p.server !== undefined) {
      const sv = String(p.server).trim().replace(/\/+$/, '');
      if (!validServer(sv)) return { error: 'El servidor debe empezar por https://' };
      patch.server = sv;
    }
    if (p && p.whatsapp) patch.whatsapp = p.whatsapp;
    savePhone(patch);
    const { server, topic, whatsapp } = phoneCfg();
    return { server, topic, whatsapp, connected: ntfy.connected };
  });
  ipcHandle('phone-new', () => { savePhone({ topic: newTopic() }); const { topic } = phoneCfg(); return { topic }; });
  ipcHandle('phone-test', async () => {
    try { return await publish(phoneCfg(), { title: 'WhatsApp', message: 'Mensaje de prueba desde Boya', tags: ['whatsapp'] }); } catch { return false; }
  });
  ipcOn('open-action', (_e, a) => {
    if (!a) return;
    if (a.action === 'whatsapp') shell.openExternal(phoneCfg().whatsapp === 'app' ? 'whatsapp://' : 'https://web.whatsapp.com');
    else if (a.action === 'restart-bridge') bridge.restart();
  });
  ipcOn('copy-text', (_e, t) => clipboard.writeText(String(t).slice(0, 2000)));
  ipcOn('focusable', (_e, v) => { if (win) { win.setFocusable(!!v); if (v) win.focus(); } });

  { const bad = registerShortcuts(); if (bad.length) console.error('Atajos en uso por otro programa:', bad.join(', ')); }
  registerIpcExtras();
  scheduleUpdates();

  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'assets', 'tray.png')));
  tray.setToolTip('Boya');
  const setCfg = patch => applySettings(patch);
  const buildMenu = () => {
    const c = settings(), scale = c.scale, pos = c.pos;
    return Menu.buildFromTemplate([
      { label: 'Mostrar / ocultar Boya (' + (c.keys.toggle ? c.keys.toggle.replace('Control', 'Ctrl') : 'sin atajo') + ')', click: () => send('toggle') },
      { label: 'Abrir ajustes', click: () => send('open-panel', 'settings') },
      ...(phoneView && phoneView.isActive() ? [{ label: 'Cerrar la pantalla del móvil', click: () => phoneView.stop(null) }] : []),
      ...(control && control.on ? [{ label: 'Cortar el control desde el móvil', click: () => control.stop('Lo has cortado desde el icono de Boya') }] : []),
      ...(screenSharing ? [{ label: 'Dejar de compartir la pantalla', click: () => stopScreenShare('Lo paraste desde el icono de Boya') }] : []),
      { type: 'separator' },
      { label: 'Tamaño', submenu: [
        ['Pequeño (85 %)', 0.85], ['Normal (100 %)', 1], ['Grande (120 %)', 1.2], ['Muy grande (140 %)', 1.4]
      ].map(([label, v]) => ({ label, type: 'radio', checked: scale === v, click: () => setCfg({ scale: v }) })) },
      { label: 'Posición', submenu: [
        ['Centro', 'center'], ['Izquierda', 'left'], ['Derecha', 'right']
      ].map(([label, v]) => ({ label, type: 'radio', checked: pos === v, click: () => setCfg({ pos: v }) })) },
      { label: 'Tema', submenu: [
        ['Oscuro', 'dark'], ['Translúcido', 'translucent'], ['Claro', 'light'], ['Alto contraste', 'contrast'], ['Automático (por hora)', 'auto-time'], ['Automático (como Windows)', 'auto-system']
      ].map(([label, v]) => ({ label, type: 'radio', checked: c.theme === v, click: () => setCfg({ theme: v }) })) },
      { label: 'Color de acento', submenu: [
        ['Según la portada', 'auto'], ['Violeta', 'violet'], ['Azul', 'blue'], ['Verde', 'green'], ['Rosa', 'pink'], ['Naranja', 'orange'], ['Rojo', 'red'], ['Color propio (en Ajustes)', 'custom']
      ].map(([label, v]) => ({ label, type: 'radio', checked: c.accent === v, click: () => setCfg({ accent: v }) })) },
      { label: 'Bordes', submenu: [
        ['Redondeados', 'round'], ['Cuadrados', 'square']
      ].map(([label, v]) => ({ label, type: 'radio', checked: c.shape === v, click: () => setCfg({ shape: v }) })) },
      { label: 'Duración de los avisos', submenu: [
        ['2 segundos', 2000], ['3,5 segundos', 3500], ['6 segundos', 6000], ['10 segundos', 10000], ['Hasta hacer clic', 0]
      ].map(([label, v]) => ({ label, type: 'radio', checked: c.toastMs === v, click: () => setCfg({ toastMs: v }) })) },
      { label: 'Mostrar letra de canciones', type: 'checkbox', checked: c.lyrics,
        click: item => setCfg({ lyrics: item.checked }) },
      { label: 'Avisar al cambiar de canción', type: 'checkbox', checked: c.toastSong,
        click: item => setCfg({ toastSong: item.checked }) },
      { label: manualHide ? 'Mostrar Boya' : 'Esconder Boya', click: () => toggleHidden() },
      { label: 'Iniciar con Windows', type: 'checkbox', checked: c.autostart,
        click: item => setCfg({ autostart: item.checked }) },
      { type: 'separator' },
      { label: 'Reiniciar el puente de música y volumen', click: () => bridge.restart() },
      { label: 'Salir', click: () => app.quit() }
    ]);
  };
  rebuildMenu = () => { if (tray) tray.setContextMenu(buildMenu()); };
  tray.setContextMenu(buildMenu());
});

app.on('will-quit', () => { try { if (dockWatch) dockWatch.stop(); } catch {} try { if (hw) hw.stop(); } catch {} try { if (dlWatch) dlWatch.close(); } catch {} try { stopScreenShare(null); } catch {} try { if (pant) pant.quit(); } catch {} try { if (phoneView) phoneView.stop(null); } catch {} globalShortcut.unregisterAll(); clearInterval(sysTimer); bridge.stop(); ntfy.stop(); });
app.on('window-all-closed', () => app.quit());
