/*
 * BETRAY: a case file about whoever is looking at it. Page 1 is typed from what every browser tells every page. Page 2 is
 * written while you move, with a plan of the window on which every way of your pointer is inked. Then the turn: none of it
 * went anywhere, and it burns.
 *
 * Nothing in this room is sent or saved. The film (?cap) and ?example show an invented visitor, never a real one.
 */
import { Stage, CAP, store, params, calm, warming } from '../engine/stage.js';
import { room, start, el } from '../engine/frame.js';
import { warm } from '../engine/gl.js';
import { clamp, damp, Spring } from '../engine/math.js';
import { sound } from '../engine/audio.js';
import { ROOMS } from '../data.js';
import { Desk, SPARKS, SPOTS } from './betray/desk.js';
import { Sheet, Plan, Tally, photo, stamp, wrap } from './betray/paper.js';
import { gather, tell, EXAMPLE } from './betray/facts.js';
import { Watcher } from './betray/watch.js';
import { Log, bare, wordLine, tiltLine } from './betray/log.js';

window.__ready = false;
start(async () => {
  const R = room(), $ = (s) => document.querySelector(s), clean = document.documentElement.classList.contains('clean'), example = CAP || params.has('example');
  const BG = getComputedStyle(document.body).getPropertyValue('--bg').trim(), st = new Stage({ budget: 5.5 }), canvas = st.canvas, host = st.host, desk = new Desk(canvas), awake = CAP ? null : warming(host); if (awake) canvas.style.visibility = 'hidden';   // an undrawn canvas is black
  canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', 'An open folder with two pages about you, typed while you watch. The same words follow as text.');
  const faces = ["400 16px 'Courier Prime'", "700 16px 'Courier Prime'", ...[500, 600, 700, 800, 900].map((w) => `${w} 16px 'Schibsted Grotesk'`)];
  const [who] = await Promise.all([example ? EXAMPLE : gather({ gpu: desk.gpu, seen: store.get('seen', []).length, names: Object.fromEntries(ROOMS.map((r) => [r.id, r.word])) }), Promise.race([Promise.all(faces.map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 2600))])]);
  await warm();

  /* ---- what is known, apart from how it is drawn */
  const touch = who.phone || !who.fine, W = new Watcher(), log = new Log(W, { touch }), RATE = CAP ? 150 : 46;
  const begun = who.hour * 3600 + who.minute * 60 + (example ? 24 : new Date().getSeconds()); let T0 = 0, state = 'open';
  const stampTime = (t) => { const s = Math.floor(begun + t) % 86400; return [s / 3600, s / 60 % 60, s % 60].map((v) => String(Math.floor(v)).padStart(2, '0')).join(':'); };
  const made = (id) => ({ id, sheet: null, x: 0, y: 0, w: 1, h: 1, rot: 0, lift: 0, up: 0, hole: 0, crease: 0, spots: [], gone: false, home: [0, 0, 0], sx: new Spring(0, { stiffness: 150, damping: 0.86 }), sy: new Spring(0, { stiffness: 150, damping: 0.86 }), sr: new Spring(0, { stiffness: 120, damping: 0.62 }), sl: new Spring(0, { stiffness: 240, damping: 0.8 }) });
  const card = made('card'), one = made('one'), two = made('two'), papers = [card, one, two]; let order = [card, one, two];
  const P1 = { paper: one, title: 'What your browser said', page: 'Page 1 of 2', lines: tell(who), told: 0, acc: 0, hurry: 1, wait: 0 }, P2 = { paper: two, title: 'What you did', page: 'Page 2 of 2', lines: [], told: 0, acc: 0, hurry: 1, wait: 0, closing: false, news: 0 };
  let plan = null, tally = null, taps = null, clock = null, rings = [], stopsSeen = 0, verdict = 0, stamped = false, pressAt = 0; const G = { w: 0, h: 0, mode: 'desk', s: 1, fs: 15, q: 2, front: 0, stack: false };

  const HINTS = { open: ['Just move around as you normally would.', 'Touch anything.'], burning: ['Press the paper to light it there too.', 'Touch anything.'], gone: ['Nobody is writing now.', 'All gone.'] };

  /* ---- buttons */
  const icon = el('i', { className: 'match', html: '<svg viewBox="0 0 34 18" aria-hidden="true"><path class="stick" d="M2 14.6L23 8.2"/><path class="flame" d="M25.6 11.4C21.4 10.6 21.6 6.2 24.6 4.2C25.2 3.7 25.7 2.6 25.4 1C28.8 2.4 31.6 5.6 30.8 8.8C30.2 11 27.9 11.9 25.6 11.4Z"/><ellipse class="head" cx="25.2" cy="7.5" rx="3.3" ry="2.5" transform="rotate(-17 25.2 7.5)"/></svg>' });
  const says = el('span', {}, 'Burn the file'), burn = el('button', { type: 'button', className: 'btn burn', onclick: () => (state === 'open' ? strikeMatch() : state === 'gone' ? reopen() : 0) }, icon, says);
  const tabs = ['What it said', 'What you did'].map((t, i) => el('button', { type: 'button', className: 'tab', onclick: () => turn(i) }, t, el('b', { hidden: true }))), bar = el('div', { className: 'bar' }, el('div', { className: 'tabs', role: 'group', 'aria-label': 'Page' }, ...tabs), burn);
  const ashes = el('p', { className: 'ashes', role: 'status' }), text = el('div', { className: 'sr', role: 'log', 'aria-label': 'The file as text' }); R.ui.append(bar, ashes, text);
  const mind = (P, i) => { const l = P.lines[i]; if (i < P.told) return; P.told = i + 1; text.append(el('p', {}, `${l.f}: ${l.t.replace(/#+/, 'Blacked out.')}${l.k ? ` A ${l.k}.` : ''}`)); };

  /* ---- where everything lies */
  const need = (lines, w, fs, pad) => { const cols = Math.floor((w * (1 - 2 * pad) - fs * 5.9) / (fs * 0.6)); return w * pad * 0.92 + Math.max(17, fs * 1.36) * 1.52 + 1.6 + lines.reduce((a, l) => a + wrap(l.t, cols, l.k ? 7 : 0).length * fs * 1.34 + fs * 0.62, 0) + w * pad * 0.7; };
  const fit = (lines, w, h, hi, lo, pad, more) => { let fs = hi; while (fs > lo && need(lines, w, fs, pad) + more > h) fs -= 0.2; return Math.max(lo, fs); };
  function place(w, h, pr) {
    if (w === G.w && h === G.h) { desk.size(w, h, pr, G.fold, G.s); return; }                      // only the drawing resolution changed
    const again = G.w > 0, kx = w / (G.w || w), ky = h / (G.h || h), s = Math.min(w / 1440, h / 900), low = h < 560 && w > h; Object.assign(G, { w, h, s: clamp(s, 0.6, 1.5), q: clamp(pr * 1.75, 2, 3) });
    G.mode = clean || (w >= 1180 && !low) ? 'desk' : w <= 720 && h >= w ? 'phone' : h > w ? 'over' : 'side'; G.stack = G.mode === 'phone' || G.mode === 'side'; R.ui.dataset.mode = G.mode; const lb = $('.label').getBoundingClientRect(), nx = $('.next').getBoundingClientRect(); let A, B, C = null, pad = 0.058, hi = clamp(15.4 * s, 12, 19), lo = 11.4, more = 0;
    if (clean) { const ox = (w - 1440 * s) / 2, oy = (h - 900 * s) / 2; C = [ox + 62 * s, oy + 176 * s, 218 * s]; A = [ox + 336 * s, oy + 38 * s, 540 * s, 824 * s]; B = [ox + 862 * s, oy + 54 * s, 522 * s, 800 * s]; G.fold = ox + 308 * s; hi = 16.6 * s; lo = 6; more = 142 * s; }
    else if (G.mode === 'desk') { const L = lb.right + 44 * s, top = 60 + 14 * s, right = w - 28 * s, all = Math.min(right - L, 1110 * s), x = L + (right - L - all) * 0.4, wa = all * 0.523, foot = nx.top - 16; A = [x, top, wa, h - 12 - 26 * s - top]; B = [x + wa - 14 * s, top + 10 * s, all - wa + 14 * s, foot - top - 10 * s]; const cw = clamp(206 * s, 130, L - 70); C = [32 + (L - 60 - cw) / 2, top + 34 * s, cw]; if (C[1] + cw * 1.2 > lb.top - 8) C = null; G.fold = L - 19 * s; more = wa * 0.24; bar.style.cssText = `left:${B[0] + 26 * s}px;top:${(foot + h - 12) / 2 - 22}px`; }
    else if (G.mode === 'over') { const top = 64, foot = lb.top - 26, wa = (w - 32) * 0.515; A = [18, top, wa, foot - top]; B = [18 + wa - 12, top + 10, w - 36 - wa + 12, foot - top - 18]; C = [w * 0.44, lb.top + 4, 138]; G.fold = 0; hi = clamp(wa * 0.034, 13.6, 18); more = wa * 0.24; bar.style.cssText = `right:24px;top:${lb.top + 8}px`; }
    else if (G.mode === 'side') { const L = (low ? Math.max(lb.right, 236) : lb.right) + 30, wa = Math.min(w - L - 16, 620), top = low ? 46 : 64, foot = low ? h - 24 : nx.top - 14; A = B = [L + (w - L - 16 - wa) / 2, top, wa, foot - top]; G.fold = L - 14; hi = 15; lo = 12.4; bar.style.cssText = `left:${lb.left}px;top:${low ? 52 : 84}px`; }
    else { const top = 50, foot = lb.top - 58; A = B = [10, top, w - 20, foot - top]; G.fold = 0; pad = 0.05; hi = 13.6; lo = 12; bar.style.cssText = `left:10px;right:10px;top:${foot + 7}px`; }
    ashes.style.left = `${(A[0] + B[0] + B[2]) / 2}px`; ashes.style.top = `${A[1] + A[3] * 0.44}px`; G.view = [A[1], A[1] + A[3]]; const fs = (G.fs = fit(P1.lines, A[2], A[3], hi, lo, pad, more)); if (G.stack) { const H = Math.max(A[3], need(P1.lines, A[2], fs, pad) + 6); A = [A[0], A[1], A[2], H]; B = [B[0], B[1], B[2], Math.max(B[3], Math.min(H, 640))]; }
    const long = G.stack && Math.max(A[3], B[3]) > G.view[1] - G.view[0] + 1; desk.slit[0] = long ? G.view[0] - 2 : -1; desk.slit[1] = long && !low ? G.view[1] + 4 : 1e5;   // two flaps of the folder, for the top bar and the buttons
    desk.size(w, h, pr, G.fold, G.s); desk.bar = clean ? 0 : 1; G.pad = pad;
    const set = (p, [x, y, pw, ph], rot, up = 0) => { for (const q of p.spots || []) { q[0] *= pw / p.w; q[1] *= ph / p.h; } p.w = pw; p.h = ph; p.up = up; p.home = [x + pw / 2, y + ph / 2, rot]; p.hole = up ? 0 : 4.3 * clamp(s, 0.7, 1.3); p.crease = up ? 0 : 1; p.gone = state === 'gone'; };
    set(one, A, G.stack ? -0.004 : -0.0065); set(two, B, G.stack ? 0.006 : 0.0085); card.gone = !C || state === 'gone'; if (C) { set(card, [C[0], C[1], C[2], C[2] * 1.18], -0.046, C[2] * 0.105); if (card.sheet) desk.drop(card.sheet); card.sheet = photo(card.w, card.h, G.q, card.up); }
    if (again) { for (const q of W.path) { q[0] *= kx; q[1] *= ky; } for (const q of rings) { q.x *= kx; q.y *= ky; } W.last = null; W.still = null; W.win.length = W.stroke.length = 0; }
    if (state === 'burning') F.span *= Math.max(kx, ky, 1); if (state !== 'gone') write(again); settle(!again); if (!again && !CAP) for (const p of papers) { p.sl.x = 22; p.sy.x -= 16; } show();
  }
  /** Set both pages in type: the forms are printed, and what was already typed is typed again at once. */
  function write(again) {
    for (const P of [P1, P2]) { const p = P.paper; if (p.sheet) desk.drop(p.sheet); p.sheet = new Sheet({ w: p.w, h: p.h, q: G.q, fs: G.fs, title: P.title, page: P.page, pad: G.pad }); }
    const s = two.sheet, inner = two.w - 2 * s.pad, fs = s.fs, tallest = Math.min(two.h, G.view[1] - G.view[0]) * 0.335, tall = G.h > G.w, pw = Math.min(inner * (tall ? 0.42 : 1), tallest * G.w / G.h), y0 = s.y + fs * 0.9, side = pw < inner * 0.6;
    plan = new Plan(s, side ? two.w - s.pad - pw : s.pad + (inner - pw) / 2, y0, pw, [G.w, G.h]); G.walls = papers.filter((p) => !p.gone && !(G.stack && p === two)).map((p) => [p.home[0] - p.w / 2, p.home[1] - p.h / 2, p.w, p.h, p.home[2]]);
    if (!clean) for (const e of [$('.label h1'), $('.label .btn'), $('.next .word'), burn]) { const b = e.getBoundingClientRect(); if (b.width > 4) G.walls.push([b.left, b.top, b.width, b.height, 0]); }
    plan.print(G.walls, W.path.length ? '' : pw > fs * 19 ? `${touch ? 'Touch' : 'Move'}, and it is drawn here.` : pw > fs * 9 ? `${touch ? 'Touch' : 'Move'},\nand it is\ndrawn here.` : '');
    if (side) { const step = Math.min(fs * 5.3, plan.h / 3), rows = step > fs * 4.6 ? 2 : 1, row = (k, name) => new Tally(s, s.pad, y0 + fs * (step < fs * 3.6 ? 1.5 : 0.95) + k * step, inner - pw - fs * 1.4, name, step < fs * 3.6 ? { indent: fs * 9.3 } : { rows }); taps = row(0, touch ? 'Touches' : 'Presses'); tally = row(1, 'Travel, 10 cm each'); clock = row(2, 'Time, 10 s each'); s.y = y0 + Math.max(plan.h, step * 3 - fs) + fs * 0.8; }
    else { const row = (k, name) => new Tally(s, s.pad, y0 + plan.h + fs * (1.6 + 1.6 * k), inner, name, { indent: fs * 9.3 }); taps = null; tally = row(0, 'Travel, 10 cm each'); clock = row(1, 'Time, 10 s each'); s.y = y0 + plan.h + fs * 3.8; }
    P1.lines.forEach((l) => one.sheet.add(l.f, l.t, l.k)); P2.lines.forEach((l) => s.add(l.f, l.t, l.k, { typed: true })); if (!again) return;
    let last = null; for (const q of W.path) { if (last && (q[2] - last[2] > 0.6 || Math.hypot(q[0] - last[0], q[1] - last[1]) > 420)) plan.lift(); plan.move(...q); last = q; } plan.lift(); for (const q of rings) plan.stop(q.x, q.y, q.s); for (let i = W.touches[0] + W.touches[1]; taps && i > 0 && taps.add(); i--); count(st.t);
    for (const P of [P1, P2]) P.paper.sheet.type(1e6, null, null); P1.lines.forEach((l, i) => mind(P1, i)); P2.lines.forEach((l, i) => mind(P2, i)); if (stamped) { stamped = false; ink(); }
  }
  const count = (t) => { while (tally.n < Math.floor(W.metres * 10) && tally.add()); while (clock.n < Math.floor((t - T0) / 10) && clock.add()); };
  const rest = (p) => { const back = G.stack && order.at(-1) !== p; return [p.home[0] + (back ? 5 : 0), p.home[1] + (back ? 4 : 0), p.home[2] * (back ? -2.4 : 1)]; };
  function settle(now) { for (const p of papers) { const [x, y, r] = rest(p); if (now) { p.sx.set(x); p.sy.set(y); p.sr.set(r); } else { p.sx.to = x; p.sy.to = y; p.sr.to = r; } p.sl.to = 0; } }
  function show() { const top = order.at(-1); G.front = top === two ? 1 : 0; tabs.forEach((b, i) => { b.setAttribute('aria-pressed', i === G.front); }); if (G.front === 1) P2.news = 0; news(); R.hint(HINTS[state][G.mode === 'phone' ? 1 : 0]); burn.dataset.state = state; burn.classList.toggle('due', stamped && state === 'open'); }
  function news() { const b = tabs[1].lastChild; b.hidden = !(G.stack && P2.news); b.textContent = P2.news || ''; tabs[1].setAttribute('aria-label', 'What you did' + (P2.news && G.stack ? `, ${P2.news} new ${P2.news > 1 ? 'lines' : 'line'}` : '')); }
  /** One page at a time on small windows: the front one slides aside and goes under. */
  let turning = null; function turn(i, dir = i ? -1 : 1) { const want = i ? two : one, top = order.at(-1); if (!G.stack || want === top || state !== 'open') return; if (G.mode === 'side') dir = 1; turning = { top, want, dir }; top.sx.to = top.home[0] + dir * (G.mode === 'phone' ? G.w * 0.98 : top.w * 1.02); top.sr.to = dir * 0.05; top.sl.to = 18; slide(0.09); tabs.forEach((b, j) => b.setAttribute('aria-pressed', j === i)); }

  /* ---- sounds */
  const bed = sound.bed({ type: 'lowpass', f: 620, q: 0.5 }); let lastKey = 0;
  const slide = (g) => sound.noise({ type: 'bandpass', f: 1500, to: 700, q: 0.7, a: 0.03, d: 0.17, g });
  const key = (ch) => { if (!sound.on || st.t - lastKey < 0.052 || ch === ' ') return; lastKey = st.t; const v = Math.random(); sound.noise({ type: 'bandpass', f: 2300 + v * 1500, q: 1.1, d: 0.022, g: 0.10 + v * 0.05, pan: 0.15 }); sound.tone({ f: 210 + v * 50, to: 90, d: 0.035, g: 0.07, type: 'triangle', pan: 0.15 }); };
  const mark = () => { sound.tone({ f: 150, to: 70, d: 0.07, g: 0.13 }); sound.noise({ type: 'lowpass', f: 900, d: 0.05, g: 0.10 }); };

  /* ---- finding things on the desk */
  const local = (p, x, y) => { const c = Math.cos(p.rot), s = Math.sin(p.rot), dx = x - p.x, dy = y - p.y; return [dx * c + dy * s + p.w / 2, dy * c - dx * s + p.h / 2]; };
  const outside = (p, lx, ly) => { const c = Math.cos(p.rot), s = Math.sin(p.rot), x = lx - p.w / 2, y = ly - p.h / 2; return [p.x + x * c - y * s, p.y + x * s + y * c]; };
  const under = (x, y) => { if (y < desk.slit[0] || y > desk.slit[1]) return null; for (let i = order.length - 1; i >= 0; i--) { const p = order[i]; if (p.gone) continue; const [a, b] = local(p, x, y); if (a >= 0 && b >= 0 && a <= p.w && b <= p.h) return p; } return null; };

  /** Where a dropped paper comes to rest: anywhere that leaves the words in the corners free. */
  function pen(q, x, y) {
    const a = $('.label').getBoundingClientRect(), b = $('.next').getBoundingClientRect(), W2 = q.w / 2, H2 = q.h / 2, low = 58 + H2 + (q.up || 0); x = clamp(x, (q === card ? 14 : Math.max(14, G.fold + 6)) + W2, G.w - 16 - W2 * (q === card ? 1 : 0.4)); if (x + W2 > b.left - 12 && b.top - 10 - H2 < low - 2) x = b.left - 14 - W2;
    return [x, clamp(y, low, Math.max(low, Math.min(x - W2 < a.right + 10 ? a.top - 14 - H2 : 1e4, x + W2 > b.left - 12 ? b.top - 10 - H2 : 1e4, G.h - 24 - H2)))];
  }

  /* ---- writing things down */
  function put(text_, kind, t) { const sh = two.sheet, l = { f: stampTime(t), t: text_, k: kind }; P2.lines.push(l); sh.add(l.f, l.t, l.k, { typed: true }); if (G.stack && G.front === 0) { P2.news++; news(); } }
  const stampH = () => (G.stack ? two.w * 0.62 * 0.36 + G.fs : 0);
  function close(full, t) { if (P2.closing) return; P2.closing = true; log.closing(full).forEach((l, i) => put(l.t, l.k, t + i)); }
  function take(e, t) { if (P2.closing) return; const sh = two.sheet, tail = log.closing(true).reduce((a, l) => a + sh.height(l.t, l.k), 0) + stampH(); if (sh.left - tail < sh.height(e.t)) close(true, t); else put(e.t, e.k, e.at); }
  function type(P, dt, t) {
    const sh = P.paper.sheet; if (!sh?.busy) return; const done = (e) => { const i = sh.done.indexOf(e); mind(P, i < 0 ? 0 : i); if (e.kind) mark(); P.acc = -RATE * (CAP ? 0.012 : 0.22) / P.hurry; };
    if (calm()) { P.wait -= dt; if (P.wait <= 0) { const n = sh.done.length; while (sh.busy && sh.done.length === n) sh.type(1, null, done); P.wait = 0.55 / P.hurry; } return; }
    P.acc += dt * RATE * P.hurry * (CAP ? 1 : 0.72 + 0.56 * Math.abs(Math.sin(t * 5.7 + (P === P1 ? 0 : 2)))); const n = Math.floor(P.acc); if (n > 0) { P.acc -= n; sh.type(n, key, done); if (!sh.busy && P === P1) sound.tone({ f: 2090, d: 1.1, g: 0.05, wet: 0.3 }); }
  }

  /* ---- the big stamp */
  const seat = () => { const p = G.stack ? two : one, w = p.w * 0.62; return { p, w, x: p.w - w / 2 - p.w * 0.05, y: p.h - w * 0.18 - p.w * 0.045, rot: -0.085 }; };
  const art = (w) => stamp('NEVER SENT', 'Kept in this tab and nowhere else', w, G.q);
  function ink(a) { const s = seat(); s.p.sheet.press(a || art(s.w), s.x, s.y, s.rot); stamped = true; text.append(el('p', {}, 'Stamped across the page: Never sent. Kept in this tab and nowhere else.')); show(); }
  function slam() {
    const s = seat(), a = art(s.w), [x, y] = outside(s.p, s.x, s.y); if (G.stack) { if (order.at(-1) !== s.p) turn(1); const tall = G.view[1] - G.view[0]; s.p.pan = clamp(tall - s.y - a.h / 2 - 16, Math.min(0, tall - s.p.h), 0); s.p.sy.to = s.p.home[1] + s.p.pan; s.p.held = undefined; } if (calm() || G.stack) { st.after(G.stack ? 0.7 : 0, () => { ink(a); thud(s.p); }); return; }
    const c = document.createElement('canvas'); c.width = a.canvas.width; c.height = a.canvas.height; c.getContext('2d').drawImage(a.canvas, 0, 0); c.className = 'slam'; c.style.cssText = `width:${a.w}px;height:${a.h}px;left:${x - a.w / 2}px;top:${y - a.h / 2}px;--r:${s.rot + s.p.rot}rad`; host.append(c); st.after(0.15, () => { c.remove(); ink(a); thud(s.p); });
  }
  function thud(p) { if (!calm()) for (const q of papers) { q.sy.v += q === p ? 110 : 26; q.sr.v += (q === p ? -0.22 : 0.05); q.sl.v += q === p ? -40 : 60; } sound.tone({ f: 118, to: 41, d: 0.26, g: 0.5 }); sound.noise({ type: 'lowpass', f: 1500, to: 260, d: 0.11, g: 0.34 }); }

  /* ---- fire */
  const F = { on: false, now: 0, span: 1, dur: 6.4, hot: 0, dark: 0, sparks: [], owed: 0, over: false };
  function light(x, y) {
    if (!F.on) { Object.assign(F, { on: true, now: 0.0001, over: false, dur: CAP ? 4.7 : calm() ? 3.6 : 6.4 }); F.span = 1; for (const p of papers) { p.spots = []; if (!p.gone) for (const a of [0, p.w]) for (const b of [0, p.h]) { const [u, v] = outside(p, a, b); F.span = Math.max(F.span, Math.hypot(u - x, v - y)); } } }
    for (const p of papers) { if (p.spots.length >= SPOTS) continue; const [a, b] = local(p, x, y); p.spots.push([a - p.w / 2, b - p.h / 2, F.now]); }
    if (!calm()) sound.noise({ type: 'bandpass', f: 380, to: 1500, q: 0.6, a: 0.10, d: 0.55, g: 0.26 });
  }
  function strikeMatch() {
    if (state !== 'open') return; state = 'burning'; drag = null; says.textContent = 'Burning'; burn.setAttribute('aria-disabled', 'true'); show(); const p = order.at(-1), b = burn.getBoundingClientRect(); let x = G.mode === 'desk' ? two.home[0] - two.w * 0.36 : p.x + p.w * 0.12, y = G.mode === 'desk' ? two.home[1] + two.h / 2 - 5 : Math.min(p.y + p.h / 2 - 5, G.view[1] - 6); if (G.mode === 'over') { x = clamp(b.left + 30, 40, G.w - 40); y = two.home[1] + two.h / 2 - 5; }
    sound.noise({ type: 'highpass', f: 1600, to: 5200, a: 0.02, d: 0.34, g: 0.20 }); st.after(calm() ? 0.1 : 0.42, () => light(x, y));
  }
  function burned() {
    if (!F.over) { F.over = true; desk.scar(order, F); for (const p of papers) { p.gone = true; p.spots = []; } } F.on = false; F.now = 0; state = 'gone'; says.textContent = 'Open a new file'; burn.removeAttribute('aria-disabled'); ashes.textContent = 'The file is gone.\nThere was never another copy.'; ashes.classList.add('on'); text.replaceChildren(); show();
  }
  function reopen() {
    state = 'open'; ashes.classList.remove('on'); ashes.textContent = ''; says.textContent = 'Burn the file'; T0 = st.t; W.reset(st.t); log.reset(st.t); rings = []; stopsSeen = 0; verdict = 0; stamped = false; pressAt = 0; hover.box = null; for (const P of [P1, P2]) Object.assign(P, { told: 0, acc: -12, hurry: 1, wait: 0.4 }); Object.assign(P2, { lines: [], closing: false, news: 0 });
    if (!example) { const d = new Date(); Object.assign(who, { hour: d.getHours(), minute: d.getMinutes(), day: d.getDay() }); P1.lines = tell(who); } order = [card, one, two]; if (G.stack) order = [card, two, one]; for (const p of papers) { p.gone = p === card && (G.stack || !card.sheet); p.spots = []; } write(false); settle(true); papers.forEach((p, i) => { p.sy.x = -p.h * 0.7 - i * 130; p.sr.x = p.home[2] + (i - 1) * 0.12; p.sl.x = 30; }); slide(0.12); log.note('burned', 'Burned the last file. That much is remembered.', 'fact', { rank: 10 }); show();
  }
  function flames(dt, t) {
    if (!F.on) { if (F.hot > 0) { F.hot = Math.max(0, F.hot - dt * 1.2); F.dark = damp(F.dark, 0, 2.4, dt); } } else {
      F.now += dt; const end = F.dur * 1.27, live = F.now < end && !calm(); F.hot = live ? Math.min(1, F.hot + dt * 4) : Math.max(0, F.hot - dt * 0.8); F.dark = damp(F.dark, live ? 1 : 0, live ? 2.6 : 1.9, dt); if (F.now > end + 0.2 && F.hot <= 0.001 && F.dark < 0.02) burned();
      if (live) { F.owed += dt * 30; while (F.owed > 1) { F.owed--; const s = order[Math.floor(Math.random() * order.length)], f = s.spots[0]; if (!f || s.gone || F.sparks.length >= SPARKS) continue; const r = F.span * ((F.now - f[2]) / F.dur) ** 1.22, a = Math.random() * 6.283, lx = f[0] + Math.cos(a) * r, ly = f[1] + Math.sin(a) * r * (Math.sin(a) < 0 ? 1.22 : 0.82); if (Math.abs(lx) > s.w / 2 || Math.abs(ly) > s.h / 2) continue; const [x, y] = outside(s, lx + s.w / 2, ly + s.h / 2); F.sparks.push({ x, y, vx: (Math.random() - 0.5) * 90, vy: -70 - Math.random() * 190, life: 0.5 + Math.random() * 1.3, a: 0.6 + Math.random() * 0.7, r: 0.8 + Math.random() * 1.3, p: Math.random() * 6 }); if (Math.random() < 0.55) sound.noise({ type: 'bandpass', f: 1500 + Math.random() * 3800, q: 2.5, d: 0.008 + Math.random() * 0.028, g: 0.05 + Math.random() ** 3 * 0.4, pan: (x / G.w - 0.5) * 1.2 }); } }
    }
    bed.level(F.on ? 0.16 * F.hot * (0.8 + 0.2 * Math.sin(t * 11) * Math.sin(t * 3.7)) : 0); for (let i = F.sparks.length - 1; i >= 0; i--) { const s = F.sparks[i]; s.life -= dt; if (s.life <= 0) { F.sparks.splice(i, 1); continue; } s.vx += Math.sin(t * 7 + s.p) * 260 * dt; s.vy += (-60 - s.vy * 0.6) * dt; s.x += s.vx * dt; s.y += s.vy * dt; }
    const ink_ = F.dark > 0.45 ? 'light' : 'dark'; if (document.body.dataset.ink !== ink_) { document.body.dataset.ink = ink_; document.body.style.setProperty('--bg', ink_ === 'light' ? '#2a241c' : BG); }
  }

  /* ---- hands: papers can be moved, the page is watched */
  let drag = null; const hover = { box: null, sheet: null, s: 0, n: 0 }, raw = []; let base = null;
  if (!CAP) {
    addEventListener('pointermove', (e) => { const c = e.getCoalescedEvents?.() || []; for (const q of c.length ? c : [e]) raw.push(q.clientX, q.clientY, q.timeStamp / 1000); if (raw.length > 900) raw.splice(0, 300); }, { passive: true });
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') return; raw.push(NaN, 0, 0, e.clientX, e.clientY, e.timeStamp / 1000); W.touch(e.clientX, G.w); taps?.add(); if (e.width > 6 && e.width < 80) log.note('finger', `A fingertip ${Math.round(e.width * W.mm)} mm wide.`, 'guess', { rank: 1 }); }, { passive: true });
    document.documentElement.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { raw.push(NaN, 0, 0); hover.out = e.timeStamp; } }); document.documentElement.addEventListener('pointerenter', (e) => { if (hover.out && e.timeStamp - hover.out > 2500) log.note('out', `Left the window for ${Math.round((e.timeStamp - hover.out) / 1000)} s and came back.`); hover.out = 0; });
    document.addEventListener('visibilitychange', (e) => { if (document.hidden) W.leave(e.timeStamp / 1000); else { const s = Math.round(W.back(e.timeStamp / 1000)); if (s > 0) log.note('away', `Left for ${s < 100 ? `${s} s` : `${Math.round(s / 60)} min`}. Did not say where.`, 'fact', { times: 2, rank: 8 }); plan?.lift(); } });
    addEventListener('keydown', (e) => { if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) log.note('key', 'Pressed a key. It was not written down.', 'fact', { rank: 4 }); }); addEventListener('wheel', () => log.note('wheel', 'Tried to scroll. Nothing moves here.', 'fact', { rank: 4 }), { passive: true }); addEventListener('contextmenu', () => log.note('menu', 'Right click. Nothing is hidden there.', 'fact', { rank: 5 }));
    const peek = (sel, id, txt) => { const b = $(sel); let on = 0; b?.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') on = e.timeStamp; }); b?.addEventListener('click', () => { on = 0; if (id === 'how') log.note('read', 'Asked how this works. Fair.', 'fact', { rank: 6 }); }); b?.addEventListener('pointerleave', (e) => { if (on && e.timeStamp - on > 260) log.note(id, txt, 'guess', { rank: 5 }); on = 0; }); }; peek('.label .btn', 'how', 'Went to "How it works" and did not press.'); peek('.next', 'door', 'Thought about leaving. Stayed.');
    let tilt = []; const lean = (e) => { if (e.beta === null) return; tilt.push(Math.abs(e.beta)); if (tilt.length > 24) { removeEventListener('deviceorientation', lean); tilt.sort((a, b) => a - b); if (tilt[0] !== tilt.at(-1)) log.note('tilt', tiltLine(tilt[12]), 'guess', { rank: 7 }); } }; if (touch) addEventListener('deviceorientation', lean);
  }
  function follow(x, y, t) {
    if (!W.path.length && plan) plan.print(G.walls); if (!W.last) plan.lift(); if ((stamped && !CAP) || two.gone) return; W.move(x, y, t); plan.move(x, y, t);
    while (stopsSeen < W.stops.length) { const s = W.stops[stopsSeen++]; if (s.s >= 1.1 && rings.length < 9 && !rings.some((r) => Math.hypot(r.x - s.x, r.y - s.y) < 46)) { rings.push(s); plan.stop(s.x, s.y, s.s); } } if (W.path.length > 6000) W.path.splice(1, 1500);
  }
  function look(p, dt) {
    let box = null, sheet = null; if (!drag && !F.on && state === 'open' && (CAP || (p.user && p.type === 'mouse' && p.inside))) { const q = under(p.x, p.y); if (q && q !== card) { const [a, b] = local(q, p.x, p.y); box = q.sheet.wordAt(a, b); sheet = q.sheet; } }
    if (box !== hover.box) { if (hover.box && hover.s > 1.3) log.note('word', wordLine(hover.box.t, hover.s), 'fact', { times: 3, rank: 4 }); Object.assign(hover, { box, sheet, s: 0, n: 0 }); return; } if (!box) return; hover.s += dt; const bar_ = box.t[0] === '#', w = bare(box.t); if (!bar_ && w.length > 2) W.read(w, dt);
    if (!bar_ && hover.n < 3 && hover.s > [0.75, 1.7, 2.9][hover.n]) { sheet.underline(box, hover.n++); sound.noise({ type: 'bandpass', f: 3100, to: 2300, q: 1.6, a: 0.02, d: 0.11, g: 0.045 }); }
  }
  function hands(p, dt) {
    if (p.pressed && !CAP) { const q = under(p.x, p.y); if (F.on) { if (q) light(p.x, p.y); } else if (!q) { if (state === 'open') log.note('nothing', 'Pressed on nothing at all.', 'fact', { rank: 6 }); } else if (state === 'open') { if (!touch) taps?.add(); drag = { q, x: p.x, y: p.y, ox: q.sx.x - p.x, oy: q.sy.x - p.y, far: 0, axis: '' }; if (!G.stack) { order = order.filter((o) => o !== q); order.push(q); q.sl.to = 20; slide(0.05); } } }
    if (drag && p.down) {
      const { q } = drag, dx = p.x - drag.x, dy = p.y - drag.y; drag.far = Math.max(drag.far, Math.hypot(dx, dy)); if (drag.far > 4) { if (!G.stack) { q.sx.x = q.sx.to = p.x + drag.ox; q.sy.x = q.sy.to = p.y + drag.oy; q.sx.v = p.vx; q.sy.v = p.vy; q.sr.v += clamp((p.dx * (q.y - p.y) - p.dy * (q.x - p.x)) / (q.w * q.h) * 0.9, -0.05, 0.05); } else { drag.axis ||= Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; if (drag.axis === 'x') { q.sx.x = q.sx.to = q.home[0] + dx; q.sx.v = p.vx; q.sr.to = dx / G.w * 0.09; q.sl.to = 12; } else { drag.pan0 ??= q.pan || 0; const lo = Math.min(0, G.view[1] - G.view[0] - q.h), raw_ = drag.pan0 + dy, over = raw_ > 0 ? raw_ : raw_ < lo ? raw_ - lo : 0; q.pan = clamp(raw_, lo, 0); q.held = st.t; q.sy.x = q.sy.to = q.home[1] + q.pan + over * 0.35; } } }
    } else if (drag) {
      const { q, axis, far } = drag; drag = null; q.sl.to = 0; if (far <= 4) { for (const P of [P1, P2]) if (P.paper === q) P.hurry = 5; } else if (!G.stack) { log.note('moved', 'Moved the papers.', 'fact', { rank: 6 }); [q.sx.to, q.sy.to] = pen(q, q.sx.x + p.vx * 0.14, q.sy.x + p.vy * 0.14); q.sr.to = clamp(q.home[2] + q.sr.v * 0.12, -0.06, 0.06); } else if (axis === 'x') { const goal = q.sx.x - q.home[0] + p.vx * 0.2; if (Math.abs(goal) > G.w * 0.3) turn(q === one ? 1 : 0, Math.sign(goal)); else { const [x, , r] = rest(q); q.sx.to = x; q.sr.to = r; } } else { const lo = Math.min(0, G.view[1] - G.view[0] - q.h); q.pan = clamp((q.pan || 0) + p.vy * 0.25, lo, 0); q.sy.to = q.home[1] + q.pan; }
    }
    if (turning) { const { top, want } = turning; if (Math.abs(top.sx.x - top.sx.to) < G.w * 0.28) { order = [card, top, want]; turning = null; settle(false); top.sl.to = 0; show(); } }
    /* a page that is longer than the window follows its own typing, like paper in a typewriter */
    if (G.stack) for (const q of [one, two]) { const lo = Math.min(0, G.view[1] - G.view[0] - q.h); if (lo < 0 && !drag && !(st.t - (q.held ?? -99) < 6)) { const e = q.sheet?.queue[0]; if (e) { q.pan = clamp((G.view[1] - G.view[0]) * 0.80 - e.stampY, lo, 0); } q.sy.to = q.home[1] + (q.pan || 0); } }
    const over = !CAP && state === 'open' && p.type === 'mouse' && under(p.x, p.y), cur = drag ? 'grabbing' : F.on && over ? 'crosshair' : over ? 'grab' : 'default'; if (cur !== hands.cur) canvas.style.cursor = hands.cur = cur;
  }

  /* ---- the invented visitor of the film: where they have been, and where they go */
  const KEYS = [[0, -0.02, 0.44], [0.5, 0.14, 0.40], [0.95, 0.36, 0.26], [1.3, 0.415, 0.30], [1.6, 0.418, 0.302], [2.15, 0.66, 0.62], [2.6, 0.80, 0.60], [3.1, 0.88, 0.36], [3.6, 0.71, 0.27], [4.0, 0.645, 0.70], [4.35, 0.622, 0.925], [4.6, 0.622, 0.93], [5.3, 0.72, 0.84], [6.2, 0.86, 0.66], [7.2, 0.93, 0.5], [30, 0.93, 0.5]];
  const along = (t) => { let i = 1; while (i < KEYS.length - 2 && KEYS[i + 1][0] <= t) i++; if (t < KEYS[1][0]) i = 0; const a = KEYS[Math.max(0, i - 1)], b = KEYS[i], c = KEYS[i + 1], d = KEYS[Math.min(KEYS.length - 1, i + 2)], u = clamp((t - b[0]) / (c[0] - b[0]), 0, 1), f = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u ** 3); return [f(1) * G.w, f(2) * G.h]; };
  function before() {
    const F_ = [[-0.02, 0.30, 0], [0.12, 0.36, 0.7], [0.33, 0.13, 0.5], [0.345, 0.215, 2.3], [0.46, 0.33, 0.3], [0.30, 0.47, 0.6], [0.52, 0.55, 0.2], [0.70, 0.20, 1.6], [0.82, 0.31, 0.2], [0.72, 0.36, 0.3], [0.92, 0.12, 0.4], [0.78, 0.74, 1.3], [0.55, 0.86, 0.2], [0.27, 0.80, 0.9], [0.41, 0.62, 0.2], [0.10, 0.62, 0.5], [-0.03, 0.5, 0]]; let t = (T0 = -21); const step = 1 / 90;
    for (let i = 0; i < F_.length - 1; i++) { const a = F_[i], b = F_[i + 1], d = Math.hypot(b[0] - a[0], b[1] - a[1]), T = 0.32 + d * 0.9, bow = (i % 2 ? 1 : -1) * 0.14; for (let k = 0; k <= T / step; k++) { const u = k * step / T, e = u * u * u * (10 - 15 * u + 6 * u * u), n = Math.sin(e * Math.PI) * bow * d; follow((a[0] + (b[0] - a[0]) * e - (b[1] - a[1]) * n * 1.6) * G.w, (a[1] + (b[1] - a[1]) * e + (b[0] - a[0]) * n * 1.6) * G.h + Math.sin(t * 60) * 0.3, t); t += step; } t += b[2]; follow(b[0] * G.w + 0.4, b[1] * G.h, t); }
    W.last = null; plan.lift(); put('Came in from the left.', 'fact', -20); put('Stopped 2.3 s on "Lisbon".', 'fact', -14); put('One metre of travel so far.', 'guess', -10); put('Your hand shakes, by 0.2 mm.', 'guess', -7); two.sheet.type(1e6, null, null); P2.lines.forEach((l, i) => mind(P2, i)); put('Left for 14 s. Did not say where.', 'fact', -2);
    const w = one.sheet; w.type(300, null, (e) => mind(P1, w.done.indexOf(e))); const b = w.words.find((q) => /Lisbon/.test(q.t)); if (b) { w.underline(b, 0); w.underline(b, 1); } W.words.set('Lisbon', 2.3); W.words.set('phone', 1); for (let k = 0; k < 24; k++) { W.lean += 0.5; W.leanN++; }
  }
  if (CAP) { st.auto = (t) => { const [x, y] = along(t); return { x, y, down: t > 4.42 && t < 4.6 }; }; st.after(1.4, () => close(true, 1.4)); st.after(4.48, () => { state = 'burning'; light(...along(4.48)); }); }

  st.onResize(place); if (CAP) before(); if (G.stack) { order = [card, two, one]; settle(true); show(); }
  addEventListener('resize', () => { if (st.t > 2) log.note('size', 'Changed the size of the window.', 'fact', { rank: 5 }); }); const dot = { x: 0, y: 0, a: 0 };

  document.querySelector('#ui').classList.add('ready');
  if (awake) { canvas.style.visibility = ''; awake(); if (!calm()) canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, easing: 'ease-out' }); }
  st.run((dt, t) => {
    const p = st.pointer; if (CAP) follow(p.x, p.y, t); else { for (let i = 0; i < raw.length; i += 3) { if (Number.isNaN(raw[i])) { W.last = null; W.stroke.length = W.win.length = 0; plan?.lift(); continue; } let q = raw[i + 2] + base; if (base === null || Math.abs(q - t) > 0.25) { base = t - raw[i + 2]; q = t; } follow(raw[i], raw[i + 1], q); } raw.length = 0; }
    hands(p, dt); look(p, dt);
    if (state === 'open') {
      type(P1, dt, t); type(P2, dt, t); if (!CAP) { const e = log.look(t, [G.w, G.h], two.sheet.busy); if (e) take(e, t); if (!P2.closing && !one.sheet.busy && !two.sheet.busy && ((t - T0 > 80 && log.written >= 4) || (t - T0 > 44 && t - W.lastMove > 15))) close(false, t); }
      if (!stamped) count(t); if (P2.closing && !verdict && !one.sheet.busy && !two.sheet.busy) { verdict = 1; pressAt = CAP ? Math.max(t, 2.86) : t + 0.8; } if (verdict === 1 && t >= pressAt) { verdict = 2; slam(); }
    }
    flames(dt, t); for (const q of papers) { q.x = q.sx.step(dt); q.y = q.sy.step(dt); q.rot = q.sr.step(dt); q.lift = Math.max(0, q.sl.step(dt)); }
    dot.a = damp(dot.a, !two.gone && !F.on && state === 'open' && (CAP || !stamped) && W.path.length && (CAP || p.inside || p.down) ? 1 : 0, 9, dt); if (dot.a > 0.01) { const [a, b] = plan.at(clamp(p.x, 0, G.w), clamp(p.y, 0, G.h)), [x, y] = outside(two, a, b); dot.x = x; dot.y = y; if (under(x, y) !== two) dot.a = 0; }
    desk.draw(dt, t, order, F, dot, F.sparks);
  });
  window.__room = { W, log, P1, P2, F, G, papers, get order() { return order; }, get state() { return state; }, strikeMatch, reopen, light, close, turn }; window.__ready = true;
});
