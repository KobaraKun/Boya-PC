// Letras sincronizadas desde LRCLIB (https://lrclib.net), gratuito y sin clave.
const cache = new Map();

function parseLrc(text) {
  const out = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    const line = raw.replace(/\[[^\]]*\]/g, '').trim();
    for (const s of stamps) out.push({ t: Number(s[1]) * 60 + Number(s[2]), text: line });
  }
  return out.sort((a, b) => a.t - b.t);
}

const NOISE = /\b(video\s*oficial|official\s*(music\s*)?video|videoclip|v[ií]deo\s*clip|lyric(s)?\s*video|lyrics?|letra|audio(\s*oficial)?|official\s*audio|visuali[sz]er|hd|4k|remaster(ed)?(\s*\d{4})?|live|en\s*vivo|feat\.?|ft\.?|with)\b/i;

function clean(s) {
  let t = String(s || '');
  // quita (..) y [..] que contengan palabras de relleno
  t = t.replace(/\s*[\(\[][^)\]]*[\)\]]/g, m => (NOISE.test(m) ? '' : m));
  t = t.replace(/\s+[|\u2022\u00b7].*$/, '');
  return t.replace(/\s{2,}/g, ' ').trim();
}

function guess(title, artist) {
  let t = clean(title);
  let a = String(artist || '').replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, '').split(/[,&]/)[0].trim();
  const m = t.match(/^(.+?)\s+[-\u2013\u2014]\s+(.+)$/); // "Artista - Canción"
  const out = [{ t, a }];
  if (m) out.push({ t: clean(m[2]), a: m[1].trim() });
  if (t.includes(a) && a) out.push({ t: t.replace(a, '').replace(/^[\s\-\u2013:]+|[\s\-\u2013:]+$/g, ''), a });
  return out.filter(x => x.t);
}

async function get(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'Boya/0.3' }, signal: AbortSignal.timeout(6000) });
  return res.ok ? res.json() : null;
}

async function getLyrics({ title, artist, duration }) {
  const key = `${artist}|${title}`;
  if (cache.has(key)) return cache.get(key);
  let result = { synced: [], plain: '' };
  try {
    let hit = null;
    for (const g of guess(title, artist)) {
      const q = new URLSearchParams({ track_name: g.t, artist_name: g.a });
      if (duration > 0) q.set('duration', String(Math.round(duration)));
      hit = await get(`https://lrclib.net/api/get?${q}`);
      if (hit && (hit.syncedLyrics || hit.plainLyrics)) break;
      const list = await get(`https://lrclib.net/api/search?${new URLSearchParams({ track_name: g.t, artist_name: g.a })}`);
      hit = Array.isArray(list) ? (list.find(x => x.syncedLyrics) || list[0]) : null;
      if (hit) break;
    }
    if (!hit) { // búsqueda libre como último recurso
      const g = guess(title, artist)[0];
      const list = await get(`https://lrclib.net/api/search?${new URLSearchParams({ q: `${g.a} ${g.t}`.trim() })}`);
      hit = Array.isArray(list) ? (list.find(x => x.syncedLyrics) || list[0]) : null;
    }
    if (hit) result = { synced: parseLrc(hit.syncedLyrics), plain: hit.plainLyrics || '', duration: Number(hit.duration) > 0 ? Number(hit.duration) : 0 };
  } catch (e) {
    return result; // sin cachear para reintentar
  }
  cache.set(key, result);
  return result;
}

module.exports = { getLyrics, parseLrc };
