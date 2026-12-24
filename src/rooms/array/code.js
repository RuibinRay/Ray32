/*
 * The same beat as the JavaScript it is. Every number can be dragged up and down, tapped, or painted sideways, and it is the very
 * array the machine plays from: whatever changes it, here or on the pads, comes back through digit().
 */
import { el } from './dom.js';
import { ROWS, STEPS, MAX, KEYS, RANGE } from './song.js';

export function codeView({ song, put, tune, paintValue, begin, mute }) {
  const cells = [], lines = [], num = {}, span = (c, t) => el('span', { className: c }, t);
  const param = (name, get, width) => { const s = el('span', { className: 'num', role: 'slider', tabIndex: 0 }, String(get())); s.setAttribute('aria-label', name); s.dataset.p = name; if (width) s.style.minWidth = width + 'ch'; num[name] = { s, get }; return s; };
  const kw = (t) => span('kw', t), top = el('div', { className: 'params' },
    el('div', {}, kw('const '), 'tempo = ', param('tempo', () => song.tempo), ', swing = ', param('swing', () => song.swing), ', kit = ', param('kit', () => song.kit), ';'),
    el('div', {}, kw('const '), 'key = ', param('key', () => `'${song.key}'`), ', chords = [', ...[0, 1, 2, 3].flatMap((i) => [i ? ', ' : '', param('chord ' + (i + 1), () => song.chords[i])]), '];'));
  const head = el('i', { className: 'head' }), rows = el('div', { className: 'rows' }, head);
  ROWS.forEach((name, r) => {
    const line = el('div', { className: 'line', style: { '--c': `var(--c${r})` } }), slash = span('slash', '//'); line.append(slash, span('b', '  ['));
    cells[r] = []; for (let i = 0; i < STEPS; i++) { const d = span('d', String(song.beat[r][i])); d.classList.toggle('on', song.beat[r][i] > 0); cells[r].push(d); line.append(d, i < STEPS - 1 ? (i % 4 === 3 ? ', ' : ',') : ''); }
    line.append('],', span('com', ' // ' + name)); lines.push(line); rows.append(line);
  });
  const root = el('div', { className: 'code', role: 'group' }, top, el('div', { className: 'open' }, kw('const '), 'beat = ['), rows, el('div', { className: 'shut' }, '];')); root.setAttribute('aria-label', 'The beat as code');

  const jump = (n, d) => n.animate([{ transform: `translateY(${d > 0 ? 45 : -45}%)`, opacity: 0.1 }, { transform: 'none', opacity: 1 }], { duration: 190, easing: 'cubic-bezier(.23,1,.32,1)' });
  /* ---- one finger on the numbers: up and down turns a number, sideways paints a row, a tap switches it on or off */
  let G = null; const cellAt = (r, x) => { const a = cells[r][0].getBoundingClientRect(), z = cells[r][15].getBoundingClientRect(), u = (x - a.left) / (z.right - a.left) * 38; let best = 0, m = 1e9; for (let i = 0; i < 16; i++) { const c = i * 2 + Math.floor(i / 4) + 0.5, d = Math.abs(c - u); if (d < m) { m = d; best = i; } } return m < 2.2 ? best : -1; };
  rows.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return; const box = rows.getBoundingClientRect(), r = Math.max(0, Math.min(7, Math.floor((e.clientY - box.top) / box.height * 8))), i = cellAt(r, e.clientX);
    if (i < 0) { if (e.target.closest('.com, .slash, .b')) { begin(); mute(r); } return; }
    e.preventDefault(); begin(); rows.setPointerCapture(e.pointerId); G = { r, i, x: e.clientX, y: e.clientY, v: song.beat[r][i], way: '', id: e.pointerId }; cells[r][i].classList.add('held');
  });
  rows.addEventListener('pointermove', (e) => {
    if (!G || e.pointerId !== G.id) return; const dx = e.clientX - G.x, dy = e.clientY - G.y;
    if (!G.way && Math.hypot(dx, dy) > 5) { G.way = Math.abs(dy) > Math.abs(dx) ? 'turn' : 'paint'; if (G.way === 'paint') { G.on = !G.v; put(G.r, G.i, G.on ? paintValue(G.r, G.i) : 0); } }
    if (G.way === 'turn') put(G.r, G.i, G.v - Math.round(dy / 13)); else if (G.way === 'paint') { const i = cellAt(G.r, e.clientX); if (i >= 0) { const a = Math.min(i, G.last ?? G.i), b = Math.max(i, G.last ?? G.i); for (let k = a; k <= b; k++) put(G.r, k, G.on ? paintValue(G.r, k) : 0); G.last = i; } }
  });
  const drop = (e) => { if (!G || e.pointerId !== G.id) return; cells[G.r][G.i].classList.remove('held'); if (!G.way && e.type === 'pointerup') put(G.r, G.i, G.v ? 0 : paintValue(G.r, G.i)); G = null; }; rows.addEventListener('pointerup', drop); rows.addEventListener('pointercancel', drop);
  rows.addEventListener('wheel', (e) => { const line = e.target.closest('.d'); if (!line || e.ctrlKey) return; e.preventDefault(); for (let r = 0; r < 8; r++) { const i = cells[r].indexOf(line); if (i >= 0) { wheel += e.deltaY; if (Math.abs(wheel) > 40) { begin(true); put(r, i, song.beat[r][i] - Math.sign(wheel)); wheel = 0; } } } }, { passive: false }); let wheel = 0;

  const step = (name, d) => { if (name === 'key') tune('key', KEYS[(KEYS.indexOf(song.key) + d + KEYS.length) % KEYS.length]); else if (name.startsWith('chord')) { const i = +name.at(-1) - 1, c = [...song.chords]; c[i] = Math.max(1, Math.min(7, c[i] + d)); tune('chords', c); } else tune(name, Math.max(RANGE[name][0], Math.min(RANGE[name][1], song[name] + d))); };
  for (const name in num) {
    const { s } = num[name]; let g = null, slow = name === 'tempo' || name === 'swing' ? 4 : 14, acc = 0;
    s.addEventListener('pointerdown', (e) => { if (e.button > 0) return; e.preventDefault(); s.focus({ preventScroll: true }); begin(); s.setPointerCapture(e.pointerId); g = { y: e.clientY, moved: 0 }; s.classList.add('held'); });
    s.addEventListener('pointermove', (e) => { if (!g) return; const n = Math.trunc((g.y - e.clientY) / slow); if (n) { step(name, n); g.y -= n * slow; g.moved++; } });
    const up = (e) => { if (!g) return; if (!g.moved && e.type === 'pointerup') step(name, 1); g = null; s.classList.remove('held'); }; s.addEventListener('pointerup', up); s.addEventListener('pointercancel', up);
    s.addEventListener('wheel', (e) => { if (e.ctrlKey) return; e.preventDefault(); acc += e.deltaY; if (Math.abs(acc) > 40) { begin(true); step(name, -Math.sign(acc)); acc = 0; } }, { passive: false });
    s.addEventListener('keydown', (e) => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key]; if (d) { e.preventDefault(); begin(true); step(name, d); } });
  }
  return {
    root, rows, lines, cells,
    digit(r, i, v, was) { const d = cells[r][i]; d.textContent = v; d.classList.toggle('on', v > 0); jump(d, v - was); },
    params(quiet) { for (const name in num) { const { s, get } = num[name], v = String(get()); if (s.textContent !== v) { s.textContent = v; if (!quiet) jump(s, 1); } s.setAttribute('aria-valuetext', v.replace(/'/g, '')); const n = parseInt(v, 10); if (Number.isFinite(n)) { const R = RANGE[name] || RANGE.chord; s.setAttribute('aria-valuenow', n); s.setAttribute('aria-valuemin', R[0]); s.setAttribute('aria-valuemax', R[1]); } } },
    muted(r, m) { lines[r].classList.toggle('muted', m); },
    /** Move the light bar to a step and let the numbers that play there jump. */
    at(i) { head.style.opacity = i < 0 ? 0 : 1; if (i >= 0) head.style.transform = `translateX(${(i * 2 + Math.floor(i / 4))}ch)`; },
    fire(r, i, k) { cells[r][i].animate([{ transform: `scale(${1 + 0.5 * k})`, filter: 'brightness(1.5)' }, { transform: 'none', filter: 'none' }], { duration: 260, easing: 'cubic-bezier(.23,1,.32,1)' }); },
    /** On a short phone only a few rows fit: keep the one that is being changed in sight. */
    focus(r) { const h = lines[0].offsetHeight, n = Math.max(1, Math.round(root.clientHeight / h)); rows.style.transform = root.classList.contains('short') ? `translateY(${-Math.min(8 - n, Math.max(0, r - (n >> 1))) * h}px)` : ''; },
    chord(i) { for (let k = 0; k < 4; k++) num['chord ' + (k + 1)].s.classList.toggle('now', k === i); },
  };
}
