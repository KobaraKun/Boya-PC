// Índice de aplicaciones del menú Inicio + búsqueda (sin dependencias de Electron, para poder probarlo).
const fs = require('fs');
const path = require('path');

const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const SKIP = /(uninstall|desinstal|readme|l[eé]eme|\bhelp\b|ayuda|licen[cs]e|licencia|manual|website|sitio web|documentation|documentaci[oó]n)/i;

async function walk(dir, depth, out) {
  let ents;
  try { ents = await fs.promises.readdir(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (depth > 0) await walk(p, depth - 1, out);
    } else if (/\.(lnk|url)$/i.test(e.name)) {
      const name = e.name.replace(/\.(lnk|url)$/i, '');
      if (!SKIP.test(name)) out.push({ name, path: p });
    }
  }
}

async function buildIndex(dirs) {
  const out = [];
  for (const d of dirs) await walk(d, 4, out);
  const seen = new Set();
  return out
    .filter(x => { const k = norm(x.name); if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => a.name.localeCompare(b.name));
}

function search(index, q, limit = 8) {
  q = norm(q).trim();
  if (!q) return [];
  const scored = [];
  for (const it of index) {
    const n = norm(it.name);
    let s = -1;
    if (n.startsWith(q)) s = 0;
    else if (n.split(/[\s\-_.]+/).some(w => w.startsWith(q))) s = 1;
    else if (n.includes(q)) s = 2;
    if (s >= 0) scored.push([s, n.length, it]);
  }
  scored.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return scored.slice(0, limit).map(x => x[2]);
}

module.exports = { buildIndex, search, norm };
