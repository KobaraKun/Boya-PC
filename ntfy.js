// Cliente mínimo de ntfy (https://ntfy.sh): recibe mensajes por streaming JSON y publica pruebas.
const EventEmitter = require('events');

const TOPIC_RE = /^[A-Za-z0-9_-]{6,64}$/;
const isValidTopic = t => TOPIC_RE.test(String(t || ''));
const baseOf = cfg => String((cfg && cfg.server) || 'https://ntfy.sh').replace(/\/+$/, '');

class NtfyClient extends EventEmitter {
  constructor() {
    super();
    this.cfg = null; this.abort = null; this.timer = null;
    this.lastId = ''; this.running = false; this.connected = false; this.gen = 0; this.since0 = 0;
  }

  configure(cfg) { this.cfg = cfg; this.lastId = ''; this.restart(); }

  restart() {
    this.stop();
    if (!this.cfg || !isValidTopic(this.cfg.topic)) { this._status(false); return; }
    this.running = true;
    this.since0 = Math.floor(Date.now() / 1000);
    this._loop(++this.gen);
  }

  stop() {
    this.running = false; this.gen++;
    clearTimeout(this.timer);
    if (this.abort) { try { this.abort.abort(); } catch {} }
    this.abort = null;
  }

  _status(c) { if (this.connected !== c) { this.connected = c; this.emit('status', c); } }

  async _loop(gen) {
    let delay = 3000;
    while (this.running && gen === this.gen) {
      try {
        this.abort = new AbortController();
        const since = this.lastId || String(this.since0);
        const headers = this.cfg.token ? { Authorization: `Bearer ${this.cfg.token}` } : {};
        const res = await fetch(`${baseOf(this.cfg)}/${this.cfg.topic}/json?since=${encodeURIComponent(since)}`,
          { headers, signal: this.abort.signal });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        this._status(true); delay = 3000;
        const reader = res.body.getReader(), dec = new TextDecoder();
        let buf = '';
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let i;
          while ((i = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
            if (line) this._line(line);
          }
        }
      } catch (e) {
        if (gen !== this.gen) return;
      }
      this._status(false);
      if (!(this.running && gen === this.gen)) return;
      await new Promise(r => { this.timer = setTimeout(r, delay); });
      delay = Math.min(delay * 2, 30000);
    }
  }

  _line(line) {
    let m;
    try { m = JSON.parse(line); } catch { return; }
    if (m.id) this.lastId = m.id;
    if (m.event === 'message') this.emit('message', m);
  }
}

async function publish(cfg, { title, message, tags }) {
  const headers = { 'Content-Type': 'application/json' };
  if (cfg.token) headers.Authorization = `Bearer ${cfg.token}`;
  const res = await fetch(baseOf(cfg) + '/', {
    method: 'POST', headers, signal: AbortSignal.timeout(8000),
    body: JSON.stringify({ topic: cfg.topic, title, message, tags })
  });
  return res.ok;
}

module.exports = { NtfyClient, publish, isValidTopic };
