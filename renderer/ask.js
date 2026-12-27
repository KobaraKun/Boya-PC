const $ = id => document.getElementById(id), c = $('c');
ask.info().then(i => { $('t').textContent = `«${(i && i.name) || 'El móvil'}» quiere ver y controlar este PC`; });
let n = 3;
const t = setInterval(() => { n--; if (n > 0) c.textContent = `Ver y controlar (${n})`; else { clearInterval(t); c.textContent = 'Ver y controlar'; c.disabled = false; } }, 1050);
c.addEventListener('click', e => { if (e.isTrusted) ask.answer('control'); });
$('v').addEventListener('click', () => ask.answer('view'));
$('n').addEventListener('click', () => ask.answer('no'));
addEventListener('keydown', e => { if (e.key === 'Escape' || (e.key === 'Enter' && document.activeElement === document.body)) ask.answer('no'); });   // al pulsar el botón bloqueado se pierde el foco
