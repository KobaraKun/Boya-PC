const $ = id => document.getElementById(id), c = $('c'), v = $('v'), g = $('g');
let kind = 'control';
const show = i => {
  kind = (i && i.kind) || 'control'; const who = `«${(i && i.name) || 'El móvil'}»`;
  for (const s of document.querySelectorAll('section')) s.hidden = s.dataset.k !== kind;
  $('t').textContent = kind === 'install' ? 'Instalar la segunda pantalla' : kind === 'guide' ? 'Si la pantalla se queda en negro' : who + (kind === 'control' ? ' quiere ver y controlar este PC' : ' quiere ser una segunda pantalla');
  c.hidden = kind !== 'control' && kind !== 'ext'; g.hidden = kind !== 'install'; v.hidden = kind === 'guide';
  if (kind === 'extview') v.textContent = 'Permitir';
  if (kind === 'install') { v.textContent = 'Instalar'; $('n').textContent = 'Cancelar'; }
  if (kind === 'guide') $('n').textContent = 'Cerrar';
};
ask.info().then(show);
let n = 3;
const t = setInterval(() => { n--; if (n > 0) c.textContent = `Ver y controlar (${n})`; else { clearInterval(t); c.textContent = 'Ver y controlar'; c.disabled = false; } }, 1050);
c.addEventListener('click', e => { if (e.isTrusted) ask.answer('control'); });
v.addEventListener('click', e => { if (e.isTrusted) ask.answer(kind === 'install' ? 'yes' : 'view'); });
g.addEventListener('click', () => ask.answer('guide'));
$('n').addEventListener('click', () => ask.answer('no'));
addEventListener('keydown', e => { if (e.key === 'Escape' || (e.key === 'Enter' && document.activeElement === document.body)) ask.answer('no'); });   // al pulsar el botón bloqueado se pierde el foco
