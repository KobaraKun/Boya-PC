// Actualizaciones de Boya desde GitHub Releases:
//  - checkUpdate: mira la última release (solo lee).
//  - fetchBuf + installUpdate: descarga el zip de la release, comprueba su huella SHA-256, lo descomprime en una carpeta
//    aparte, revisa que esté completo y sin errores, guarda copia de lo que sustituye y lo instala (con vuelta atrás si algo falla).
const https = require('https');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const vm = require('vm');

const REPO_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/;
const isValidRepo = r => typeof r === 'string' && REPO_RE.test(r) && !r.endsWith('.');

// Acepta "usuario/nombre" o una dirección de GitHub copiada del navegador y devuelve "usuario/nombre".
function normRepo(v) {
  let s = String(v || '').trim();
  s = s.replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/^github\.com\//i, '');
  const parts = s.split(/[/?#\s]+/).filter(Boolean);
  if (parts.length < 2) return s;
  let name = parts[1].replace(/\.git$/i, '');
  return parts[0] + '/' + name;
}

function parseVer(v) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(String(v || '').trim());
  return m ? [+m[1], +m[2], +m[3]] : null;
}
function isNewer(a, b) { // ¿a > b?
  const x = parseVer(a), y = parseVer(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

function getJson(url, opts = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const lib = opts.lib || https;
    const req = lib.get({
      protocol: u.protocol, hostname: u.hostname, port: u.port || undefined, path: u.pathname + u.search,
      headers: { 'User-Agent': 'Boya-update-check', Accept: 'application/vnd.github+json' }, timeout: 10000
    }, res => {
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode)); }
      let b = ''; res.setEncoding('utf8');
      res.on('data', d => { b += d; if (b.length > 1e6) req.destroy(new Error('demasiado grande')); });
      res.on('end', () => { try { resolve(JSON.parse(b)); } catch (e) { reject(e); } });
    });
    req.on('timeout', () => req.destroy(new Error('sin respuesta')));
    req.on('error', reject);
  });
}

// Devuelve { ok, current, latest?, url?, newer } o { ok:false, error }
async function checkUpdate(repo, current, opts = {}) {
  if (!isValidRepo(repo)) return { ok: false, error: 'repo' };
  try {
    const base = opts.base || 'https://api.github.com';
    const j = await getJson(`${base}/repos/${repo}/releases/latest`, opts);
    const latest = String(j.tag_name || '').replace(/^v/, '');
    if (!parseVer(latest)) return { ok: false, error: 'version' };
    const page = `https://github.com/${repo}/releases/tag/${encodeURIComponent(String(j.tag_name))}`;
    // El zip de la versión y su huella: solo se aceptan si cuelgan de la release de ese mismo repositorio.
    const dlBase = opts.dlBase || `https://github.com/${repo}/releases/download/`;
    const find = name => {
      const a = Array.isArray(j.assets) ? j.assets.find(x => x && x.name === name) : null;
      const u = a && typeof a.browser_download_url === 'string' ? a.browser_download_url : '';
      return u.startsWith(dlBase) ? u : '';
    };
    return { ok: true, current, latest, url: page, newer: isNewer(latest, current), zipUrl: find(`Boya-${latest}.zip`), shaUrl: find(`Boya-${latest}.zip.sha256`), exeUrl: find(`Boya-instalador-${latest}.exe`), exeShaUrl: find(`Boya-instalador-${latest}.exe.sha256`) };
  } catch (e) { return { ok: false, error: String(e.message || e).slice(0, 80) }; }
}

// ---------- descarga ----------
const HOST_OK = h => h === 'github.com' || h === 'api.github.com' || h.endsWith('.githubusercontent.com');
const MAX_ZIP = 40 * 1024 * 1024;
const MAX_EXE = 220 * 1024 * 1024;

// Descarga a memoria siguiendo redirecciones, solo por https y solo a servidores de GitHub.
function fetchBuf(url, o = {}) {
  const lib = o.lib || https, hostOk = o.hostOk || HOST_OK, maxBytes = o.maxBytes || MAX_ZIP, redirects = o.redirects == null ? 5 : o.redirects;
  return new Promise((resolve, reject) => {
    let u; try { u = new URL(url); } catch { return reject(new Error('dirección no válida')); }
    if ((!o.lib && u.protocol !== 'https:') || !hostOk(u.hostname)) return reject(new Error('dirección no permitida'));
    const req = lib.get({ protocol: u.protocol, hostname: u.hostname, port: u.port || undefined, path: u.pathname + u.search, headers: { 'User-Agent': 'Boya-update' }, timeout: 30000 }, res => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        if (redirects <= 0) return reject(new Error('demasiadas redirecciones'));
        let next; try { next = new URL(res.headers.location, url).href; } catch { return reject(new Error('redirección no válida')); }
        return fetchBuf(next, { ...o, redirects: redirects - 1 }).then(resolve, reject);
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode)); }
      if ((+res.headers['content-length'] || 0) > maxBytes) { res.resume(); return reject(new Error('demasiado grande')); }
      const chunks = []; let n = 0;
      res.on('data', d => { n += d.length; if (n > maxBytes) return req.destroy(new Error('demasiado grande')); chunks.push(d); });
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('sin respuesta')));
    req.on('error', reject);
  });
}

// ---------- zip (lector propio, sin dependencias) ----------
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC_T[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

// Ruta relativa segura dentro de la carpeta de destino, o null si intenta salirse o usa nombres raros de Windows.
function safeRel(name) {
  const n = String(name).replace(/\\/g, '/');
  if (n.startsWith('/') || /^[A-Za-z]:/.test(n) || n.includes('\0')) return null;
  const parts = n.split('/').filter(p => p !== '' && p !== '.');
  if (!parts.length) return null;
  for (const p of parts) if (p === '..' || /[<>:"|?*\u0000-\u001f]/.test(p) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(p) || /[. ]$/.test(p)) return null;
  return parts.join('/');
}
// Lo que nunca se instala desde el zip: dependencias, copias de git, el archivo con la ruta de TU electron y registros.
const skipRel = rel => /^(node_modules|\.git|\.github|dist)(\/|$)/.test(rel) || rel === 'electron-path.txt' || /\.log$/i.test(rel);

function readZip(buf, lim = {}) {
  const maxEntries = lim.maxEntries || 3000, maxFile = lim.maxFile || 50e6, maxTotal = lim.maxTotal || 200e6;
  let e = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('el zip no es válido');
  const count = buf.readUInt16LE(e + 10); let off = buf.readUInt32LE(e + 16);
  if (count > maxEntries || count === 0xffff || off === 0xffffffff) throw new Error('zip demasiado grande');
  const out = []; let total = 0;
  for (let i = 0; i < count; i++) {
    if (off + 46 > buf.length || buf.readUInt32LE(off) !== 0x02014b50) throw new Error('zip dañado');
    const flags = buf.readUInt16LE(off + 8), method = buf.readUInt16LE(off + 10), crc = buf.readUInt32LE(off + 16);
    const csize = buf.readUInt32LE(off + 20), usize = buf.readUInt32LE(off + 24);
    const nl = buf.readUInt16LE(off + 28), el = buf.readUInt16LE(off + 30), cl = buf.readUInt16LE(off + 32), lho = buf.readUInt32LE(off + 42);
    const name = buf.toString((flags & 0x800) ? 'utf8' : 'latin1', off + 46, off + 46 + nl);
    off += 46 + nl + el + cl;
    if (flags & 1) throw new Error('zip con contraseña');
    if (csize === 0xffffffff || usize === 0xffffffff) throw new Error('zip64 no admitido');
    if (usize > maxFile) throw new Error('archivo demasiado grande en el zip');
    total += usize; if (total > maxTotal) throw new Error('zip demasiado grande');
    out.push({ name, method, crc, csize, usize, lho });
  }
  return out;
}
function entryData(buf, en) {
  const o = en.lho;
  if (o + 30 > buf.length || buf.readUInt32LE(o) !== 0x04034b50) throw new Error('zip dañado');
  const start = o + 30 + buf.readUInt16LE(o + 26) + buf.readUInt16LE(o + 28);
  if (start + en.csize > buf.length) throw new Error('zip dañado');
  const raw = buf.subarray(start, start + en.csize);
  let data;
  if (en.method === 0) data = raw;
  else if (en.method === 8) data = zlib.inflateRawSync(raw, { maxOutputLength: en.usize + 1 });
  else throw new Error('compresión no admitida');
  if (data.length !== en.usize || crc32(data) !== en.crc) throw new Error('archivo dañado en el zip: ' + en.name);
  return data;
}

function rmrf(p) { try { fs.rmSync(p, { recursive: true, force: true }); } catch {} }
function extractZip(buf, dest) {
  const root = path.resolve(dest); rmrf(root); fs.mkdirSync(root, { recursive: true });
  const files = [];
  for (const en of readZip(buf)) {
    if (/[\\/]$/.test(en.name)) continue;                       // carpetas
    const rel = safeRel(en.name);
    if (!rel) throw new Error('ruta no permitida en el zip: ' + en.name.slice(0, 60));
    if (skipRel(rel)) continue;
    const target = path.resolve(root, rel);
    if (!target.startsWith(root + path.sep)) throw new Error('ruta no permitida en el zip');
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, entryData(buf, en));
    files.push(rel);
  }
  return files;
}

// Revisa que lo descomprimido sea una versión de Boya completa y sin errores de sintaxis.
function validateStaging(dir, files, expectVersion, currentVersion) {
  let pkg;
  try { pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')); } catch { throw new Error('el zip no trae package.json'); }
  if (pkg.name !== 'boya') throw new Error('el zip no es de Boya');
  if (pkg.version !== expectVersion) throw new Error('la versión del zip (' + pkg.version + ') no coincide con la release');
  if (!isNewer(pkg.version, currentVersion)) throw new Error('no es más nueva que la instalada');
  for (const need of ['main.js', 'preload.js', 'renderer/index.html', 'renderer/renderer.js', 'ps/bridge.ps1']) if (!files.includes(need)) throw new Error('falta ' + need + ' en el zip');
  for (const rel of files) {
    if (!/\.js$/.test(rel) || /^(ps|assets)\//.test(rel)) continue;
    const src = fs.readFileSync(path.join(dir, rel), 'utf8');
    try { new vm.Script('(function(exports, require, module, __filename, __dirname){' + src + '\n})', { filename: rel }); }
    catch (e) { throw new Error('error de sintaxis en ' + rel + ': ' + String(e.message).slice(0, 60)); }
    if (!rel.includes('/')) for (const m of src.matchAll(/require\('\.\/([\w.-]+)'\)/g)) {
      const f = m[1].endsWith('.js') ? m[1] : m[1] + '.js';
      if (!files.includes(f)) throw new Error('falta ' + f + ' (lo pide ' + rel + ')');
    }
  }
  return pkg;
}

// Copia los archivos nuevos sobre la carpeta de Boya. Antes guarda los que sustituye; si algo falla, los devuelve.
function applyStaging(staging, files, appDir, backupDir, o = {}) {
  rmrf(backupDir); fs.mkdirSync(backupDir, { recursive: true });
  const done = [];       // { rel, had }
  try {
    for (const rel of files) {
      const from = path.join(staging, rel), to = path.join(appDir, rel);
      const had = fs.existsSync(to);
      if (had) { const b = path.join(backupDir, rel); fs.mkdirSync(path.dirname(b), { recursive: true }); fs.copyFileSync(to, b); }
      fs.mkdirSync(path.dirname(to), { recursive: true });
      const tmp = to + '.boya-new';
      fs.copyFileSync(from, tmp);
      if (o.failAt != null && done.length === o.failAt) throw new Error('fallo simulado');
      fs.renameSync(tmp, to);
      done.push({ rel, had });
    }
  } catch (e) {
    for (const d of done.reverse()) {
      const to = path.join(appDir, d.rel);
      try { if (d.had) fs.copyFileSync(path.join(backupDir, d.rel), to); else fs.rmSync(to, { force: true }); } catch {}
    }
    for (const rel of files) rmrf(path.join(appDir, rel) + '.boya-new');
    throw new Error('no se pudo copiar (' + String(e.message).slice(0, 60) + '); se ha dejado todo como estaba');
  }
  return done.length;
}

// Instala una versión ya descargada. Devuelve { ok, files } o { ok:false, error }. No reinicia nada.
function installUpdate({ zip, shaText, expectVersion, currentVersion, appDir, workDir, failAt }) {
  try {
    const m = /^\s*([0-9a-f]{64})\b/i.exec(String(shaText || ''));
    if (!m) throw new Error('la huella SHA-256 de la release no es válida');
    if (crypto.createHash('sha256').update(zip).digest('hex') !== m[1].toLowerCase()) throw new Error('la huella no coincide: la descarga está dañada o alterada');
    if (!parseVer(expectVersion)) throw new Error('versión no válida');
    const staging = path.join(workDir, 'staging');
    const files = extractZip(zip, staging);
    validateStaging(staging, files, expectVersion, currentVersion);
    const n = applyStaging(staging, files, appDir, path.join(workDir, 'backup-' + currentVersion), { failAt });
    rmrf(staging);
    return { ok: true, files: n };
  } catch (e) { return { ok: false, error: String(e.message || e).slice(0, 160) }; }
}

// ---------- instalador .exe (Boya instalada con el instalador de Windows) ----------
// Comprueba la huella y que sea un ejecutable de Windows, y lo guarda en la carpeta de actualizaciones de Boya.
function prepareInstaller({ exe, shaText, version, dir }) {
  const m = /^\s*([0-9a-f]{64})\b/i.exec(String(shaText || ''));
  if (!m) throw new Error('la huella SHA-256 de la release no es válida');
  if (!parseVer(version)) throw new Error('versión no válida');
  if (exe.length < 1e6 || exe[0] !== 0x4d || exe[1] !== 0x5a) throw new Error('el instalador descargado no es un programa de Windows');
  if (crypto.createHash('sha256').update(exe).digest('hex') !== m[1].toLowerCase()) throw new Error('la huella no coincide: la descarga está dañada o alterada');
  fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(dir)) if (/^Boya-instalador-.*\.exe$/.test(f)) rmrf(path.join(dir, f));
  const file = path.join(dir, `Boya-instalador-${version}.exe`);
  fs.writeFileSync(file, exe);
  return file;
}

// Script de Windows que espera a que Boya se cierre, ejecuta el instalador en silencio (sin permisos de administrador: es por usuario)
// y vuelve a abrir Boya. Se niega a trabajar con rutas que tengan caracteres que cmd interpretaría.
function buildApplyScript({ installer, boyaExe, logFile }) {
  for (const p of [installer, boyaExe, logFile]) if (typeof p !== 'string' || /[%^&!"<>|\r\n]/.test(p)) throw new Error('la ruta tiene caracteres que no se pueden usar en el script de actualización');
  return ['@echo off', 'ping -n 4 127.0.0.1 >nul',
    `start /wait "" "${installer}" /S --updated --force-run`,
    `echo %date% %time% instalador terminado con codigo %errorlevel% >> "${logFile}"`,
    `start "" "${boyaExe}"`, ''].join('\r\n');
}

module.exports = { prepareInstaller, buildApplyScript, MAX_EXE, checkUpdate, isValidRepo, normRepo, isNewer, parseVer, fetchBuf, readZip, extractZip, installUpdate, safeRel, MAX_ZIP };
