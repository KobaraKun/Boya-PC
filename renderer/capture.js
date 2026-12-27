// Captura la pantalla elegida y la codifica en H.264 (o VP8 si no hay más remedio). Los fotogramas se mandan al proceso principal.
let enc = null, reader = null, stream = null, stopped = false, forceKey = false, held = null, lastEnc = 0, lastKey = 0, fps = 30;

cap.onKey(() => { forceKey = true; });
cap.onStop(() => stop());
cap.onStart(d => { run(d).catch(e => { cap.err((e && e.message) || e); stop(); }); });

function stop() {
  stopped = true;
  try { if (reader) reader.cancel(); } catch {}
  try { if (stream) stream.getTracks().forEach(t => t.stop()); } catch {}
  try { if (enc && enc.state !== 'closed') enc.close(); } catch {}
  try { if (held) held.close(); } catch {}
  held = null;
}

async function pick(d) {
  const base = { width: d.w, height: d.h, bitrate: d.bitrate, framerate: d.fps, latencyMode: 'realtime' };
  // Nivel H.264 según macrobloques por segundo (4.0, 4.2 o 5.1): con más FPS o resolución hace falta uno más alto.
  const mbs = Math.ceil(d.w / 16) * Math.ceil(d.h / 16) * d.fps;
  const lv = mbs <= 245760 ? '28' : mbs <= 522240 ? '2A' : '33';
  const tries = [
    { codec: 'avc1.6400' + lv, avc: { format: 'annexb' }, hardwareAcceleration: 'prefer-hardware' },
    { codec: 'avc1.6400' + lv, avc: { format: 'annexb' }, hardwareAcceleration: 'prefer-software' },
    { codec: 'avc1.6400' + (lv === '28' ? '28' : '33'), avc: { format: 'annexb' }, hardwareAcceleration: 'no-preference' },
    { codec: 'vp8', hardwareAcceleration: 'prefer-software' }
  ];
  for (const t of tries) {
    const cfg = Object.assign({}, base, t);
    try { const s = await VideoEncoder.isConfigSupported(cfg); if (s && s.supported) return cfg; } catch {}
  }
  throw new Error('Este PC no puede codificar vídeo a esos FPS');
}

function encodeFrame(f) {
  const now = performance.now();
  const key = forceKey || now - lastKey > 2000;
  if (key) { lastKey = now; forceKey = false; }
  lastEnc = now;
  enc.encode(f, { keyFrame: key });
}

async function run(d) {
  fps = d.fps;
  stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: d.sourceId, minWidth: d.w, maxWidth: d.w, minHeight: d.h, maxHeight: d.h, maxFrameRate: d.fps } }
  });
  const track = stream.getVideoTracks()[0];
  const cfg = await pick(d);
  enc = new VideoEncoder({
    output: c => { const u = new Uint8Array(c.byteLength); c.copyTo(u); cap.chunk(c.type === 'key', c.timestamp, u); },
    error: e => { cap.err('Codificador: ' + e.message); stop(); }
  });
  enc.configure(cfg);
  cap.cfg({ codec: cfg.codec.startsWith('avc') ? 'h264' : 'vp8', w: d.w, h: d.h, hw: cfg.hardwareAcceleration === 'prefer-hardware' ? true : cfg.hardwareAcceleration === 'prefer-software' ? false : null });
  // Si la pantalla no cambia no llegan fotogramas: se repite el último cada segundo (y cuando el móvil pide uno clave).
  const beat = setInterval(() => {
    if (stopped) return clearInterval(beat);
    if (held && enc.state === 'configured' && enc.encodeQueueSize < 3 && (forceKey || performance.now() - lastEnc > 1000)) {
      const f = new VideoFrame(held, { timestamp: Math.round(performance.now() * 1000) });
      try { encodeFrame(f); } finally { f.close(); }
    }
  }, 250);
  const proc = new MediaStreamTrackProcessor({ track });
  reader = proc.readable.getReader();
  let last = 0;
  for (;;) {
    const r = await reader.read();
    if (r.done || stopped) break;
    const frame = r.value, now = performance.now();
    if (now - last < (1000 / fps) * 0.8 || enc.encodeQueueSize > 3 || enc.state !== 'configured') { frame.close(); continue; }
    last = now;
    const f = new VideoFrame(frame, { timestamp: Math.round(now * 1000) });
    frame.close();
    try { if (held) held.close(); held = f.clone(); encodeFrame(f); } finally { f.close(); }
  }
  clearInterval(beat);
}
