/*
 * ARRAY: a step sequencer whose memory is a plain nested JavaScript array, shown next to it and live in both directions.
 *   array/plan.json   where everything sits on the machine, shared with the Blender script that rendered it
 *   array/machine.js  puts the rendered pictures together and lights the pads
 *   array/code.js     the array as code you can drag        array/song.js     scales, chords, beats, links
 *   array/player.js   the clock for ears and eyes           array/voices.js   the eight instruments
 * In the console, `beat` is the real array: try  beat[2][5] = 1
 */
import plan from './array/plan.json';
import { Stage, CAP, calm, warming } from '../engine/stage.js';
import { room, start, notch } from '../engine/frame.js';
import { toClipboard } from '../engine/clipboard.js';
import { el } from './array/dom.js';
import { clamp, damp, lerp, oklch, hexLinear, toSRGB, upright } from '../engine/math.js';
import { ROWS, STEPS, DRUMS, MAX, NOTES, BEATS, RANGE, key, pitch, chordName, stepTime, toLink, fromLink } from './array/song.js';
import { machine } from './array/machine.js';
import { codeView } from './array/code.js';
import { player } from './array/player.js';

window.__ready = false;
start(async () => {
  const { sound, ui, hint } = room(), TILT = plan.tilt * Math.PI / 180, C = Math.cos(TILT), S = Math.sin(TILT), TOP = 0.30, clean = document.documentElement.classList.contains('clean');
  const HUES = [31, 53, 84, 147, 184, 252, 297, 356], hues = new Float32Array(HUES.flatMap((h, r) => oklch([0.68, 0.74, 0.81, 0.73, 0.73, 0.67, 0.66, 0.70][r], [0.22, 0.18, 0.165, 0.17, 0.12, 0.17, 0.19, 0.20][r], h).map((v) => Math.max(0.004, v)))), BG = [0xd8, 0xda, 0xde].map((v) => v / 255);
  HUES.forEach((h, r) => document.body.style.setProperty('--c' + r, `oklch(${r === 2 ? 42 : 43}% ${[0.19, 0.14, 0.11, 0.14, 0.095, 0.16, 0.2, 0.2][r]} ${h})`));

  /* ---- the song: beat is the array itself, everybody reads it and changes it through put() */
  const copy = (b) => ({ name: b.name, tempo: b.tempo, swing: b.swing, kit: b.kit, key: b.key, chords: [...b.chords], beat: b.beat.map((r) => [...r]), mute: b.mute ? [...b.mute] : ROWS.map(() => false) });
  const linked = fromLink(location.hash), song = linked || copy(BEATS[0]), still = calm(); let which = linked ? -1 : 0, piloted = !linked, rec = null, touched = false;
  if (!linked && !still) for (const r of song.beat) r.fill(0);
  const P = player(song, sound, onStep), hist = []; let histAt = -9, clock = 0;
  const GOOD = [null, null, null, null, [1, 1, 5, 8, 1, 5, 8, 7, 1, 1, 5, 3, 1, 5, 7, 8], Array(16).fill(1), [8, 5, 3, 9, 5, 8, 7, 5, 3, 5, 8, 9, 5, 3, 7, 8], [5, 3, 1, 5, 8, 5, 3, 5, 5, 3, 1, 3, 5, 8, 7, 5]], paintValue = (r, i) => (r < DRUMS ? 1 : GOOD[r][i]);
  function put(r, i, v, mine = true) { v = clamp(Math.round(v), 0, MAX[r]); const was = song.beat[r][i]; if (was === v || Number.isNaN(v)) return; song.beat[r][i] = v; code.digit(r, i, v, was); face(r, i); if (mine) { if (row !== r) code.focus(row = r); owned(); if (!P.running && v) { P.taste(r, v, i); flash[r * 16 + i] = 1; env[r] = 1; } } }
  function owned() { if (which >= 0) { which = -1; song.name = 'Yours'; lamps(); show(); } }
  function tune(name, v, mine = true) { song[name] = v; P.tuned(); code.params(); dials(); if (mine && name !== 'volume') owned(); show(); }
  function mute(r, m = !song.mute[r]) { human(); song.mute[r] = m; code.muted(r, m); D.names[r].setAttribute('aria-pressed', !m); D.names[r].classList.toggle('off', m); if (sound.on) sound.tone({ f: m ? 320 : 520, d: 0.05, g: 0.04 }); }
  const snap = () => JSON.stringify({ ...copy(song), which });
  function begin(light) { human(); const s = snap(); if (hist.at(-1) === s || (light && clock - histAt < 0.8)) { histAt = clock; return; } hist.push(s); if (hist.length > 60) hist.shift(); histAt = clock; clearable(); }
  function load(s) { const o = typeof s === 'string' ? JSON.parse(s) : copy(s); which = o.which ?? -1; for (const k of ['name', 'tempo', 'swing', 'kit', 'key', 'chords']) song[k] = o[k]; for (let r = 0; r < 8; r++) { for (let i = 0; i < STEPS; i++) put(r, i, o.beat[r][i], false); if (song.mute[r] !== o.mute[r]) { song.mute[r] = o.mute[r]; code.muted(r, o.mute[r]); D.names[r].setAttribute('aria-pressed', !o.mute[r]); D.names[r].classList.toggle('off', o.mute[r]); } } P.tuned(); code.params(); dials(); lamps(); show(); clearable(); }
  const undo = () => { while (hist.length) { const s = hist.pop(); if (s !== snap()) { load(s); say('Taken back.'); return true; } } return false; };
  /* somebody is here: whatever the autopilot was still writing is finished at once */
  function human() { touched = true; if (!piloted) return; piloted = false; if (rec) { const to = rec.to; rec = null; for (let r = 0; r < 8; r++) for (let i = 0; i < STEPS; i++) put(r, i, to.beat[r][i], false); } }

  const code = codeView({ song, put, tune, paintValue, begin, mute });
  const live = el('p', { className: 'sr', 'aria-live': 'polite' }), box = el('div', { className: 'machine' }), bubble = el('div', { className: 'bubble' }); ui.append(code.root, box, bubble, live);
  const say = (t) => { live.textContent = t; };

  /* ---- light and travel of the pads */
  const depth = new Float32Array(128), dv = new Float32Array(128), press = new Float32Array(128), level = new Float32Array(128), flash = new Float32Array(128), dip = new Float32Array(128), again = new Float32Array(128), env = new Float32Array(8), FADE = [8, 9, 15, 8, 6, 5, 3.4, 3.4];
  const keyDown = {}, keyD = new Float32Array(10), keyV = new Float32Array(10), lamp = {}; let sweepAt = -1;

  /* ---- the buttons lying on the rendered machine */
  let kind = '', M = plan.desk, page = 0, pageBy = -9, D = { pads: [], names: [], knobs: {}, keys: {} };
  const colOf = (i) => i - page * 8, name = (r, i) => `${ROWS[r]}, step ${i + 1}`;
  function face(r, i) { const c = kind === 'phone' ? colOf(i) : i, b = D.pads[r]?.[c]; if (!b) return; const v = song.beat[r][i]; b.setAttribute('aria-pressed', v > 0); b.setAttribute('aria-label', name(r, i) + (v > 1 || (v && r >= DRUMS) ? `, ${v}` : '')); const t = v > 1 || (v && r >= DRUMS) ? String(v) : ''; if (b.firstChild.textContent !== t) b.firstChild.textContent = t; }
  const faces = () => { for (let r = 0; r < 8; r++) for (let i = 0; i < STEPS; i++) face(r, i); };
  const LABEL = { play: 'Play', page0: '1 to 8', page1: '9 to 16', clear: 'Clear', link: 'Copy link' }, KNOBS = { tempo: ['Tempo', (v) => `${v} bpm`], swing: ['Swing', (v) => `${v} percent`], volume: ['Volume', (v) => `${v} percent`] };
  song.volume = 80; const KR = { ...RANGE, volume: [0, 100] };
  function build(k) {
    kind = k; M = plan[k]; box.dataset.kind = k; const grid = el('div', { className: 'pads', role: 'group' }); grid.setAttribute('aria-label', 'Pads, eight sounds by sixteen steps'); D = { pads: [], names: [], knobs: {}, keys: {}, grid };
    for (let r = 0; r < 8; r++) { const row = []; for (let c = 0; c < M.pads.nx; c++) { const b = el('button', { type: 'button', className: 'pad', tabIndex: r + c ? -1 : 0, style: { '--c': `var(--c${r})`, '--x': c, '--y': r } }, el('span')); row.push(b); grid.append(b); } D.pads.push(row); }
    D.names = ROWS.map((n, r) => el('button', { type: 'button', className: 'name', 'aria-pressed': 'true', 'aria-label': `${n} is on`, style: { '--y': r }, onclick: () => { begin(); mute(r); } }, n)); D.names.forEach((n, r) => { n.classList.toggle('off', song.mute[r]); n.setAttribute('aria-pressed', !song.mute[r]); n.setAttribute('aria-label', ROWS[r]); });
    const keys = M.keys.map((q, i) => { const b = el('button', { type: 'button', className: 'key', style: { '--x': q.x, '--y': q.y, '--w': q.w, '--h': q.h } }, el('span', {}, LABEL[q.id] || BEATS[+q.id.at(-1)].name)); b.dataset.k = q.id; b.addEventListener('pointerdown', () => { keyDown[q.id] = 1; aim = !(P.running && sound.on); }); b.addEventListener('keydown', () => { aim = !(P.running && sound.on); }); for (const e of ['pointerup', 'pointercancel', 'pointerleave', 'blur']) b.addEventListener(e, () => { keyDown[q.id] = 0; }); b.addEventListener('click', () => { keyV[i] += 14; act(q.id); }); D.keys[q.id] = b; return b; });
    const knobs = M.knobs.map((q) => knob(q)); D.scope = el('canvas', { className: 'scope' }); D.who = el('b'); D.sub = el('span'); D.harm = el('b'); D.bars = [0, 1, 2, 3].map(() => el('i'));
    D.display = el('div', { className: 'display', 'aria-hidden': 'true' }, el('div', { className: 'who' }, D.who, D.sub), el('div', { className: 'harm' }, D.harm, el('div', {}, ...D.bars)), D.scope); D.ctx = D.scope.getContext('2d');
    box.replaceChildren(D.display, grid, ...D.names, ...knobs, ...keys); padHands(grid); faces(); lamps(); dials(); show(); clearable(); playing(); tell(P.running && sound.on);
  }

  /* ---- knobs: drag up or to the right, wheel, arrow keys */
  function knob(q) {
    const [label, text] = KNOBS[q.id], R = KR[q.id], ticks = Array.from({ length: 11 }, (_, i) => { const a = (-135 + i * 27) * Math.PI / 180, r0 = 1.30, r1 = i % 5 ? 1.40 : 1.47; return `M${(Math.sin(a) * r0).toFixed(3)} ${(-Math.cos(a) * r0).toFixed(3)}L${(Math.sin(a) * r1).toFixed(3)} ${(-Math.cos(a) * r1).toFixed(3)}`; }).join('');
    const mark = el('i'), n = el('div', { className: 'knob', tabIndex: 0, role: 'slider', style: { '--x': q.x, '--y': q.y }, html: `<svg viewBox="-1.6 -1.6 3.2 3.2" aria-hidden="true"><path d="${ticks}"/></svg>` }, mark, el('span', {}, label)); n.setAttribute('aria-label', label); n.setAttribute('aria-valuemin', R[0]); n.setAttribute('aria-valuemax', R[1]);
    let g = null, acc = 0; const turn = (v) => { v = clamp(Math.round(v), ...R); if (v === song[q.id]) return; tune(q.id, v); if (q.id === 'volume') loud(); flashText(label, text(v)); if (sound.on) sound.tone({ f: 1500, d: 0.012, g: 0.012 }); };
    n.addEventListener('pointerdown', (e) => { if (e.button > 0) return; e.preventDefault(); n.focus({ preventScroll: true }); if (q.id !== 'volume') begin(); else human(); n.setPointerCapture(e.pointerId); g = { x: e.clientX, y: e.clientY, v: song[q.id] }; flashText(label, text(song[q.id])); n.classList.add('held'); });
    n.addEventListener('pointermove', (e) => { if (g) turn(g.v + ((g.y - e.clientY) + (e.clientX - g.x)) / 170 * (R[1] - R[0])); }); const up = () => { g = null; n.classList.remove('held'); }; n.addEventListener('pointerup', up); n.addEventListener('pointercancel', up);
    n.addEventListener('wheel', (e) => { if (e.ctrlKey) return; e.preventDefault(); acc += e.deltaY; if (Math.abs(acc) > 24) { begin(true); turn(song[q.id] - Math.sign(acc) * Math.max(1, Math.round((R[1] - R[0]) / 60))); acc = 0; } }, { passive: false });
    n.addEventListener('keydown', (e) => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10, Home: -999, End: 999 }[e.key]; if (d) { e.preventDefault(); begin(true); turn(song[q.id] + d); } });
    D.knobs[q.id] = { n, mark, text, R }; return n;
  }
  const dials = () => { for (const id in D.knobs) { const { n, mark, text, R } = D.knobs[id], v = song[id]; mark.style.transform = `scaleY(${C.toFixed(4)}) rotate(${lerp(-135, 135, (v - R[0]) / (R[1] - R[0])).toFixed(1)}deg)`; n.setAttribute('aria-valuenow', v); n.setAttribute('aria-valuetext', text(v)); } };
  const loud = () => sound.master?.gain.setTargetAtTime(0.8 * (song.volume / 80) ** 1.6, sound.ctx.currentTime, 0.02);

  /* ---- fingers on the pads: a tap switches, a drag paints, holding a lit pad turns its number */
  let G = null;
  function padHands(grid) {
    const find = (e) => { const b = grid.getBoundingClientRect(); return [Math.floor((e.clientY - b.top) / b.height * 8), Math.floor((e.clientX - b.left) / b.width * M.pads.nx)]; };
    const touch = (r, c) => { if (r < 0 || r > 7 || c < 0 || c >= M.pads.nx) return; const i = c + page * 8 * (kind === 'phone'); if (G.on) { put(r, i, song.beat[r][i] || paintValue(r, i)); } else put(r, i, 0); press[r * 16 + i] = 1; G.cells.push(r * 16 + i); };
    grid.addEventListener('pointerdown', (e) => { if (e.button > 0 || G) return; const [r, c] = find(e); if (r < 0 || r > 7 || c < 0 || c >= M.pads.nx) return; begin(); pageBy = clock; grid.setPointerCapture(e.pointerId); const i = c + page * 8 * (kind === 'phone'), v = song.beat[r][i]; G = { id: e.pointerId, r, c, i, x: e.clientX, y: e.clientY, v, on: !v, held: 0, way: '', cells: [], lr: r, lc: c }; press[r * 16 + i] = 1; G.cells.push(r * 16 + i); if (!v) put(r, i, paintValue(r, i)); else if (sound.on && !P.running) P.taste(r, v, i); });
    grid.addEventListener('pointermove', (e) => {
      if (!G || e.pointerId !== G.id) return; pageBy = clock; if (G.way === 'turn') { const v = clamp((G.v || paintValue(G.r, G.i)) - Math.round((e.clientY - G.y) / 14), 1, MAX[G.r]); put(G.r, G.i, v); balloon(); return; }
      const [r, c] = find(e); if (r === G.lr && c === G.lc) return; if (!G.way) { G.way = 'paint'; if (!G.on) put(G.r, G.i, 0); }
      const n = Math.max(Math.abs(r - G.lr), Math.abs(c - G.lc)); for (let k = 1; k <= n; k++) { for (const p of G.cells) press[p] = 0; G.cells.length = 0; touch(Math.round(lerp(G.lr, r, k / n)), Math.round(lerp(G.lc, c, k / n))); } G.lr = r; G.lc = c;
    });
    const up = (e) => { if (!G || e.pointerId !== G.id) return; if (!G.way && !G.on && e.type === 'pointerup') put(G.r, G.i, 0); for (const p of G.cells) press[p] = 0; G = null; bubble.classList.remove('show'); }; grid.addEventListener('pointerup', up); grid.addEventListener('pointercancel', up);
    grid.addEventListener('contextmenu', (e) => e.preventDefault()); let acc = 0; grid.addEventListener('wheel', (e) => { if (e.ctrlKey) return; const [r, c] = find(e); if (r < 0 || r > 7 || c < 0 || c >= M.pads.nx) return; const i = c + page * 8 * (kind === 'phone'); if (!song.beat[r][i]) return; e.preventDefault(); acc += e.deltaY; if (Math.abs(acc) > 30) { begin(true); put(r, i, Math.max(1, song.beat[r][i] - Math.sign(acc))); acc = 0; } }, { passive: false });
    /* keyboard: arrows walk, space or enter switches, a digit writes that number */
    grid.addEventListener('click', (e) => { if (e.detail) return; const b = e.target.closest('.pad'); if (!b) return; const [r, i] = spot(b); begin(); const v = song.beat[r][i]; put(r, i, v ? 0 : paintValue(r, i)); dip[r * 16 + i] = 1; });
    grid.addEventListener('keydown', (e) => {
      const b = e.target.closest('.pad'); if (!b) return; const [r, i] = spot(b), c = i - page * 8 * (kind === 'phone'), d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], Home: [0, -99], End: [0, 99] }[e.key];
      if (d) { e.preventDefault(); let nc = clamp(c + d[1], 0, M.pads.nx - 1); if (kind === 'phone' && Math.abs(d[1]) === 1 && c + d[1] !== nc) { turnPage(page ? 0 : 1); nc = d[1] > 0 ? 0 : 7; } b.tabIndex = -1; const t = D.pads[clamp(r + d[0], 0, 7)][nc]; t.tabIndex = 0; t.focus(); } else if (/^[0-9]$/.test(e.key)) { e.preventDefault(); begin(true); put(r, i, +e.key); dip[r * 16 + i] = 1; }
    });
  }
  const spot = (b) => { for (let r = 0; r < 8; r++) { const c = D.pads[r].indexOf(b); if (c >= 0) return [r, c + page * 8 * (kind === 'phone')]; } return [0, 0]; };
  function balloon() { const v = song.beat[G.r][G.i], b = D.pads[G.r][G.i - page * 8 * (kind === 'phone')].getBoundingClientRect(); bubble.replaceChildren(el('b', {}, String(v)), G.r < DRUMS ? ['', 'hit', 'accent', 'double'][v] : NOTES[((pitch(key(song.key), P.chord, v, 60) % 12) + 12) % 12]); bubble.style.setProperty('--c', `var(--c${G.r})`); bubble.style.transform = `translate(${b.x + b.width / 2}px, ${b.y - 10}px) translate(-50%, -100%)`; bubble.classList.add('show'); }
  function turnPage(n) { if (page === n) return; page = n; faces(); lamps(); }

  /* ---- the big keys */
  let aim = null; function act(id) {
    /* what the key said when it was pressed counts: that same press may have woken a sound that was wanted from last time */
    if (id === 'play') { const go = aim ?? !(P.running && sound.on); aim = null; human(); if (go) { P.stop(); Promise.resolve(sound.on ? 0 : sound.set(true)).then(() => { loud(); P.start(0); playing(); }); } else { P.stop(); code.at(-1); code.chord(-1); playing(); } tell(go); return; }
    if (sound.on) sound.tone({ f: 900, to: 500, d: 0.03, g: 0.03 });
    if (id.startsWith('beat')) { begin(); const k = +id.at(-1); load({ ...BEATS[k] }); which = k; lamps(); show(); say(BEATS[k].name); return; }
    if (id.startsWith('page')) { human(); pageBy = 1e9; turnPage(+id.at(-1)); return; }
    if (id === 'clear') { const empty = !song.beat.some((r) => r.some(Boolean)); if (empty && hist.length) { human(); undo(); return; } begin(); for (let r = 0; r < 8; r++) for (let i = 0; i < STEPS; i++) put(r, i, 0); clearable(); say('All pads are off.'); return; }
    if (id === 'link') { human(); const url = location.href.split('#')[0] + '#' + toLink(song); history.replaceState(null, '', url); const b = D.keys.link.firstChild, done = (t, s) => { b.textContent = t; flashText(t, s); stage.after(1.8, () => { b.textContent = LABEL.link; }); }; toClipboard(url).then((ok) => ok ? done('Copied', 'the beat is in the link') : done('In the address', 'copy it from the top')); }
  }
  const tell = (on) => hint(kind === 'phone' ? (on ? 'Now tap the pads.' : 'Press play.') : on ? 'Press the pads. Drag the numbers.' : 'Press the pads. Press play.');
  const clearable = () => { const b = D.keys.clear?.firstChild; if (b) b.textContent = !song.beat.some((r) => r.some(Boolean)) && hist.length ? 'Undo' : 'Clear'; };
  function lamps() { for (let k = 0; k < 5; k++) { lamp['beat' + k] = which === k ? 1 : 0; D.keys['beat' + k]?.setAttribute('aria-pressed', which === k); } for (const p of [0, 1]) { lamp['page' + p] = page === p ? 1 : 0; D.keys['page' + p]?.setAttribute('aria-pressed', page === p); } }
  const playing = () => { const on = P.running && sound.on, b = D.keys.play; if (b && b.firstChild.textContent !== (on ? 'Stop' : 'Play')) b.firstChild.textContent = on ? 'Stop' : 'Play'; lamp.play = on ? 1 : 0; };
  sound.onChange((on) => { playing(); if (on) loud(); });

  /* ---- the display */
  let note = 0; const flashText = (a, b) => { D.who.textContent = a; D.sub.textContent = b; note = 1.4; };
  function show() { if (note > 0) return; D.who.textContent = song.name; D.sub.textContent = `${song.tempo} bpm, ${song.key}`; harmony(); }
  function harmony() { const k = key(song.key), at = P.step < 0 ? 0 : Math.floor(P.step / STEPS) % 4; D.harm.textContent = chordName(k, song.chords[at]); D.bars.forEach((b, i) => b.classList.toggle('now', i === at && P.step >= 0)); }
  let an = null; const wave = new Float32Array(2048), BARS = 48, bars = new Float32Array(BARS), TONE = [1.2, 5, 17, 9, 2.1, 6.3, 11, 7.7];
  function scope(dt) {
    const g = D.ctx, W = D.scope.width, H = D.scope.height; if (!W || !g) return; let at = 0;
    if (P.audible && sound.ctx) { if (!an) { an = sound.ctx.createAnalyser(); an.fftSize = 2048; sound.master.connect(an); } an.getFloatTimeDomainData(wave); for (let i = 1; i < 900; i++) if (wave[i - 1] < 0 && wave[i] >= 0) { at = i; break; } }
    g.clearRect(0, 0, W, H); const w = W / BARS;
    for (let i = 0; i < BARS; i++) { let v = 0; if (P.audible) v = wave[at + i * 22] * 1.7; else for (let r = 0; r < 8; r++) if (env[r] > 0.01) v += env[r] * Math.sin(i / BARS * 6.283 * TONE[r] + clock * TONE[r] * 3) * (r === 0 ? 0.78 : 0.36); bars[i] = damp(bars[i], clamp(v, -1, 1), 34, dt); const h = Math.max(1, Math.abs(bars[i]) * H * 0.5); g.globalAlpha = 0.42 + 0.58 * Math.min(1, Math.abs(bars[i]) * 2.4); g.fillStyle = '#f2f4f6'; g.fillRect(i * w, bars[i] > 0 ? H / 2 - h : H / 2, Math.max(1, w * 0.56), h); }
  }

  /* ---- every step of the clock */
  const PASS = [[0, 2, 3, 4], [1, 5, 6, 7]]; let bar = -1, since = 0;
  function record(k) { rec = { to: copy(BEATS[k]), at: null }; which = k; const b = BEATS[k]; for (const p of ['name', 'tempo', 'swing', 'kit', 'key']) song[p] = b[p]; song.chords = [...b.chords]; P.tuned(); code.params(); dials(); lamps(); show(); }
  function onStep(n) {
    const i = n % STEPS, b = Math.floor(n / STEPS) % 4; if (b !== bar || i === 0) { bar = b; code.chord(b); if (note <= 0) harmony(); }
    if (rec) { rec.at ??= n; const p = Math.floor((n - rec.at) / STEPS); if (p >= PASS.length) { rec = null; since = 0; } else for (const r of PASS[p]) if (song.beat[r][i] !== rec.to.beat[r][i]) { put(r, i, rec.to.beat[r][i], false); dip[r * 16 + i] = 1; } }
    else if (piloted && ++since >= 96) { since = 0; record((which + 1) % 5); }
    if (kind === 'phone' && clock - pageBy > 5) turnPage(i < 8 ? 0 : 1);
    sweepAt = i; code.at(i); for (let r = 0; r < 8; r++) { const v = song.beat[r][i]; if (v && !song.mute[r]) { const c = r * 16 + i; flash[c] = v === 2 && r < DRUMS ? 1.25 : 1; dip[c] = 1; env[r] = 1; code.fire(r, i, 1); if (v === 3 && r < DRUMS) again[c] = stepTime(song.tempo) / 2; } }
  }

  /* ---- where things go */
  const stage = new Stage({ dpr: 2, budget: 5.2, touch: 'auto' }), G3 = machine(stage.canvas), awake = CAP ? null : warming(stage.host); stage.canvas.setAttribute('aria-hidden', 'true'); if (awake) stage.canvas.style.visibility = 'hidden';   // an undrawn canvas is black
  const load4 = (k) => (coming[k] ??= G3.load(k)), coming = {}; let at = [0, 0], U = 50, row = 0, foot = 1e5; const label = document.querySelector('#label'), nextLink = document.querySelector('.next');
  function place(w, h) {
    const k = upright(w, h) ? 'phone' : 'desk', m = plan[k], tall = m.h * C + 1.07 * S; if (k !== kind) build(k); load4(k); if (k !== 'phone') code.root.classList.remove('short');   // a phone that was unfolded: its few rows were pushed out of the way
    let mode, cw, x, y, line;
    const lt = clean ? h - 20 : label.getBoundingClientRect().top, edge = clamp(w * 0.022, 16, 32) + notch(), big = Math.min((w - 2 * edge) / m.w, (h - 90) * 0.55 / tall);
    if (k === 'phone') {
      const top = clean ? 10 : 56, foot = clean ? 10 : 74; mode = 'stack'; U = Math.min((w - 8) / m.w, (h - top - foot - (h < 620 ? 8 : 62)) / tall); const room_ = h - top - foot - U * tall; cw = Math.min(U * m.w - 8, 430); x = (w - U * m.w) / 2; line = clamp((room_ - 16) / 12.2, 14.5, 19); y = h - foot - U * tall; code.root.style.top = top + Math.max(0, (room_ - 14 - Math.min(room_ - 14, line * 12.2)) / 2) + 'px'; const short = room_ < 170; code.root.style.height = (short ? line * Math.max(1, Math.floor((room_ - 14) / line)) : Math.min(room_ - 14, line * 12.2)) + 'px'; code.root.classList.toggle('short', short); code.root.hidden = room_ < 40;
    } else if (h < 560 && !clean) {
      /* a phone on its side: the machine takes the height, the label keeps the left, the code steps back */
      mode = 'beside'; const left = 236 + notch(); U = Math.min((w - left - 2 * edge) / m.w, (h - 52 - 26) / tall); cw = 300; line = 20; x = w - edge - U * m.w; y = 48 + (h - 48 - 22 - U * tall) / 2; code.root.hidden = true;
    } else if (clean || (w >= 1000 && !(h > w && lt - 84 - big * tall > 300))) {      // side by side, unless the window stands upright and has room for the code underneath
      code.root.hidden = false;
      mode = 'beside'; const gap = w * 0.03, top = clean ? 0 : 78; cw = clamp(w * 0.27, 250, 470); U = Math.min((w - 2 * edge - cw - gap) / m.w, (h - top - (clean ? 40 : 96 + Math.max(0, h - 900) * 0.2)) / tall, clean ? 99 : (lt - top - 58) / ((m.pads.y + 8 * m.pads.py) * C)); const total = cw + gap + U * m.w; x = clean ? (w - total) / 2 + cw + gap : w - edge - U * m.w; const slack = h - top - (clean ? 0 : 110) - U * tall; y = top + Math.max(8, slack * (clean ? 0.5 : 0.42)); if (!clean) y = Math.min(y, Math.max(top, lt - 60 - U * (m.pads.y + 8 * m.pads.py) * C)); line = U * m.pads.py * C;
      code.root.style.top = y + 'px'; code.root.style.height = 'auto'; code.root.classList.remove('short'); if (clean) code.root.style.left = (w - total) / 2 + 'px';
    } else { mode = 'above'; U = big; x = (w - U * m.w) / 2; y = 84; line = clamp((lt - y - U * tall - 84) / 13.4, 16, 36); cw = Math.min(w - 2 * edge, 720, line / 1.42 * 28.85); code.root.style.top = y + U * tall + 48 + 'px'; code.root.style.height = 'auto'; code.root.hidden = lt - y - U * tall < 230; }
    if (!clean || mode !== 'beside') code.root.style.left = (mode === 'stack' ? (w - cw) / 2 : edge) + 'px'; code.root.dataset.mode = mode; code.root.style.setProperty('--fs', (cw / 28.85).toFixed(2) + 'px'); code.root.style.setProperty('--line', line.toFixed(2) + 'px'); code.root.style.setProperty('--strip-h', (U * m.pads.y * C).toFixed(1) + 'px');
    code.focus(row); at = [Math.round(x), Math.round(y)]; const b = box.style;
    { const under = at[1] + U * (m.h * C + 1.0 * S); foot = k === 'phone' ? under : clean || !nextLink ? 1e5 : Math.max(under, nextLink.getBoundingClientRect().top - 28); }   /* the shadow ends before the words do */
    b.transform = `translate(${at[0]}px, ${at[1]}px)`; const v = { p: U, cos: C, 'pad-x': m.pads.x, 'pad-y': m.pads.y, px: m.pads.px, py: m.pads.py, nx: m.pads.nx, kr: m.kr, lift: TOP * S, 'dx': m.display[0], 'dy': m.display[1], 'dw': m.display[2], 'dh': m.display[3], 'mute-x': m.mutes.x }; for (const q in v) b.setProperty('--' + q, q === 'p' ? U.toFixed(3) + 'px' : String(v[q]));
    const r = D.scope.getBoundingClientRect(), pr = Math.min(2, devicePixelRatio || 1); D.scope.width = Math.round(r.width * pr); D.scope.height = Math.round(r.height * pr);
  }
  await load4(upright(innerWidth, innerHeight) ? 'phone' : 'desk'); stage.onResize(place); document.fonts?.ready.then(() => place(stage.w, stage.h));
  code.params(true); ROWS.forEach((_, r) => code.muted(r, song.mute[r])); if (linked) say('A beat from a link.');

  /* ---- the console holds the same array */
  window.beat = new Proxy(song.beat, { get: (t, r) => (/^[0-7]$/.test(String(r)) ? new Proxy(t[r], { set: (row, i, v) => { if (/^(\d|1[0-5])$/.test(String(i))) { begin(true); put(+r, +i, +v); } return true; } }) : t[r]), set: (t, r, row) => { if (/^[0-7]$/.test(String(r)) && row?.length) { begin(); for (let i = 0; i < STEPS; i++) put(+r, i, +row[i % row.length] || 0); } return true; } });
  addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; } if (e.key === ' ' && !e.target.closest?.('button, input, a, [role=slider]')) { e.preventDefault(); aim = null; act('play'); }
  });
  addEventListener('hashchange', () => { const s = fromLink(location.hash); if (s) { begin(); load(s); } });
  addEventListener('calm', (e) => { if (e.detail && !P.audible && P.running) { human(); P.stop(); code.at(-1); sweepAt = -1; playing(); } });

  window.__room = { song, P, put, load, act, level, depth, get kind() { return kind; }, get page() { return page; }, hist };
  if (!still || CAP) { if (!linked) record(0); P.start(CAP ? 6 : 8); } else piloted = false;
  playing();
  let lit = false; if (awake) { stage.canvas.style.visibility = ''; awake(); if (!calm()) stage.canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, easing: 'ease-out' }); }
  stage.run((dt, t) => {
    if (!lit) { lit = true; ui.classList.add('ready'); }                      // the labels appear with the machine they are printed on
    clock = t; P.tick(dt); if (note > 0 && (note -= dt) <= 0) show();
    if (G && !G.way && (G.held += dt) > 0.34) { G.way = 'turn'; if (!song.beat[G.r][G.i]) put(G.r, G.i, paintValue(G.r, G.i)); balloon(); }
    const run = P.running; if (!run) sweepAt = -1; const n = M.pads.nx, off = kind === 'phone' ? page * 8 : 0;
    for (let r = 0; r < 8; r++) {
      env[r] *= Math.exp(-dt * FADE[r]); G3.mute[r] = damp(G3.mute[r], song.mute[r] ? 0 : 0.62 + 0.5 * env[r], 16, dt);
      for (let i = 0; i < 16; i++) {
        const c = r * 16 + i, v = song.beat[r][i]; if (again[c] > 0 && (again[c] -= dt) <= 0) { flash[c] = 1; dip[c] = 0.8; } flash[c] *= Math.exp(-dt * FADE[r]); dip[c] = Math.max(0, dip[c] - dt * 9);
        const want = press[c] ? 1 : dip[c] > 0.35 ? 0.72 : 0; for (let q = 0; q < 2; q++) { dv[c] += ((want - depth[c]) * 2300 - dv[c] * 74) * dt / 2; depth[c] += dv[c] * dt / 2; }
        level[c] = damp(level[c], v ? (song.mute[r] ? 0.13 : (v === 2 && r < DRUMS ? 0.56 : 0.44) + 0.80 * flash[c]) : 0, v ? 40 : 16, dt); if (i >= off && i < off + n) { const k = (r * n + i - off) * 2; G3.pads[k] = depth[c]; G3.pads[k + 1] = level[c]; }
      }
    }
    for (let c = 0; c < n; c++) { const here = c + off === sweepAt; G3.sweep[c] = damp(G3.sweep[c], here ? 1 : 0, here ? 60 : 11, dt); G3.led[c] = damp(G3.led[c], here ? 1 : 0, here ? 80 : 14, dt); }
    M.keys.forEach((k, i) => { keyV[i] += ((keyDown[k.id] ? 1 : 0) - keyD[i]) * 1900 * dt - keyV[i] * 62 * dt; keyD[i] = clamp(keyD[i] + keyV[i] * dt, -0.2, 1.1); const o = i * 4, a = lamp[k.id] || 0, beatGlow = k.id === 'play' ? 0.30 + 0.5 * env[0] : 0.42; const col = k.id === 'play' ? [1, 0.16, 0.02] : [1, 0.40, 0.09]; for (let q = 0; q < 3; q++) G3.keyOn[o + q] = damp(G3.keyOn[o + q], a * beatGlow * col[q], 18, dt); G3.keyOn[o + 3] = keyD[i]; });
    if (G3.has(kind)) G3.draw(kind, M, TILT, { at, P: U, w: stage.w, h: stage.h, pr: stage.canvas.width / stage.w, hues, bg: BG, foot }); scope(dt);
  });
  window.__ready = true;
  /* whoever turns the phone finds the other machine already there */
  if (!CAP && matchMedia('(pointer: coarse)').matches) stage.after(.4, () => load4(kind === 'phone' ? 'desk' : 'phone').catch(() => {}));
});
