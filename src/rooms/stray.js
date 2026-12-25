/*
 * STRAY: an essay with a cat in it. Every word is measured once. After that the page is set again on every frame: ask the cat
 * which stretch of each line it is standing in, fill the rest with words, and let every word slide to its new place.
 */
import { Stage, calm, CAP, store, warming } from '../engine/stage.js';
import { room, start, el, typeset, notch } from '../engine/frame.js';
import { Cat, CatView } from '../engine/cat.js';
import { clamp, lerp, damp, smooth, rng, TAU } from '../engine/math.js';

const TITLE = 'Nobody ordered a cat';
const ESSAY = [
  'The page was planned with a headline, some columns and a good deal of quiet. Then one evening there was a dent in the second paragraph, about the size of a loaf of bread, and the dent was breathing.',
  'We tried the usual things. We made the margin wider, in case it wanted a margin. We left a saucer in the footer. We wrote a firm sentence and set it where the cat would have to walk through it. The cat walked through it. The sentence let it pass, and closed up behind it as if nothing had happened.',
  'That is the trouble with words. They are polite. Put something warm in the middle of them and they will go around it, however long that takes, and carry on with what they were saying.',
  'A stray is an animal nobody has told where it lives. It does not knock. It sits just outside for a week, looking at something else, until you begin to leave the door open for reasons of your own. You say it is for the air. The cat agrees that it is for the air.',
  'After that there are small adjustments. You learn to read with half a line missing. You learn which words it likes to sleep on: the short ones, mostly, and anything near the end of a paragraph, where it is quiet. Now and then it pushes a word off the edge to see what the sentence will do without it. The sentence usually manages.',
  'Nobody remembers deciding to keep it. There was no meeting. One day the paragraph was set with a space already in it, the right size, a little to the left, and the space was left there all day.',
  'So if you came here to read, please go ahead. The text is all here, every word of it, though seldom in the same place twice. If the cat is on the line you want, wait. It will get up in its own time, stretch as if it had done a day of work, and go and stand on something else.',
  'You could also put out a hand. Strictly speaking the cat belongs to nobody. It is staying until it finds out where it lives.',
];
const INK = '#17130c', PAPER = '#f7c83b', FACE = 'Newsreader, "Source Serif 4", Georgia, serif', W0 = 21;

if (CAP) window.__ready = false;
start(async () => {
  const { ui, sound, hint, stage: host } = room(), bare = document.documentElement.classList.contains('clean');
  /* the real text, for reading aloud and for finding: the canvas shows its own copy */
  ui.append(el('article', { className: 'sr' }, el('h2', {}, TITLE), ESSAY.map((p) => el('p', {}, p))));
  await typeset([[`400 18px ${FACE}`, 'Nobody'], [`500 90px ${FACE}`, 'Nobody']]);

  const stage = new Stage({ dpr: 2, budget: 9, min: .7 }), cv = stage.canvas, g = cv.getContext('2d'), P = stage.pointer, dice = rng(5); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'A black cat walks through the essay and the words make way for it.');
  const S = { w: 0, h: 0, pr: 1, one: false, s: 1.15 }, F = { fs: 18, lh: 26, sp: 4, big: 90 }, G = { cols: [], top: 0, head: 0, kmin: 0, floor: 0, fx0: 0, fx1: 0 }, page = { from: 0, end: 0, n: 1, i: 0 };

  /* ---------------------------------------------------------------- the words */
  const word = (s, st, par = 0, first = false, last = false) => ({ s, st, par, first, last, w: 0, x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, a: 0, on: false, row: -1, gx: 0, gy: 0, ga: 0, gd: 0, side: 0, c0: -9e3, c1: 9e3, r: 0, vr: 0, fall: 0, away: 0 });
  const title = TITLE.split(' ').map((s) => word(s, 1)), cap = word(ESSAY[0][0], 2), body = []; ESSAY.forEach((p, n) => { const a = (n ? p : p.slice(1)).split(' '); a.forEach((s, i) => body.push(word(s, 0, n, i === 0, i === a.length - 1))); }); const all = [...title, cap, ...body], N = body.length;
  const font = (st) => st === 1 ? `500 ${F.big}px ${FACE}` : st === 2 ? `500 ${F.cap}px ${FACE}` : `400 ${F.fs}px ${FACE}`;
  const base = (k) => G.top + k * F.lh, up = () => F.fs * .57 + 2, ground = (k) => base(k) - up();

  /* the page: how many columns, how large the type, where every line stands */
  function plan(fs) {
    const { w, h, one, low } = S, edge = one ? 16 : bare ? 40 : clamp(w * .022, 16, 32) + notch(), nc = one ? 1 : w >= 1180 ? 3 : 2, gut = one ? 0 : bare ? 36 : 40, cw = (w - edge * 2 - gut * (nc - 1)) / nc;
    F.fs = fs; F.lh = Math.round(fs * 1.43); F.big = S.half ? 31 : one ? Math.min(39, w * .1) : bare ? 75 : low ? Math.min(w * .062, h * .135) : clamp(w * .074, 54, 220); G.head = S.half ? 130 : one ? 150 : bare ? 92 : (low ? 62 : 84) + F.big * .66; G.top = Math.round(G.head + (S.half ? 32 : one ? 40 : F.lh * 1.3 + F.big * .2));
    G.cols = Array.from({ length: nc }, (_, i) => { const end = S.half ? h - 96 : one ? h - 218 : bare ? h - 22 : low ? h - (i === 0 ? 194 : 88) : i === 0 ? h - 284 : h - 116; return { x: edge + i * (cw + gut), w: cw, n: Math.max(3, Math.floor((end - G.top) / F.lh) + 1) }; });
    if (low && h - 194 - G.top < F.lh * 2) G.cols.shift(); /* a very flat window: the room's name needs the place of the first column */
    g.font = font(0); F.sp = g.measureText(' ').width * 1.04; for (const t of body) t.w = g.measureText(t.s).width; F.cap = (F.lh * 2 + fs * .66) / .66; g.font = font(1); { const over = g.measureText(TITLE).width / (w - edge * 2); if (over > 1) { F.big = Math.floor(F.big / over * 10) / 10 - .2; g.font = font(1); } } F.bsp = g.measureText(' ').width; for (const t of title) t.w = g.measureText(t.s).width; g.font = font(2); cap.w = g.measureText(cap.s).width;
    S.cw = cw; S.edge = edge; S.rows = Math.max(...G.cols.map((c) => c.n)); G.kmin = Math.max(1, Math.ceil(((one ? G.head + 8 : bare ? 20 : low ? 46 : 74) + 146 * S.s - G.top + fs * .57 + 2) / F.lh)); G.floor = S.half ? h - 90 : one ? h - 214 : bare ? h - 8 : low ? h - 72 : h - 88; G.fx0 = one ? 16 : bare ? 40 : low ? 330 + notch() : 520; G.fx1 = w - (one ? 16 : bare ? 40 : 230 + notch());
  }

  /* which stretches of a line are taken. A line keeps its answer until the cat has really moved */
  const HOLD = Array.from({ length: 80 }, () => ({ n: 0, a: new Float32Array(16), f: -9 })), tmp = new Float32Array(NCMAX()), seg = new Float32Array(32); let sn = 0, dirty = true, busy = true;
  function NCMAX() { return 160; }
  function taken(k, y0, y1) {
    const H = HOLD[k], s = cat.s, foot = cat.y - cat.lift, up = Math.max(0, -cat.vy) * .05, dn = Math.max(0, cat.vy) * .05; let n = away ? 0 : cat.spans((foot - y1 - up) / s, (foot - y0 + dn) / s, 0, tmp), m = 0; const pad = F.fs * .62, l = pad + Math.max(0, -cat.vx) * .085, r = pad + Math.max(0, cat.vx) * .085;
    for (let i = 0; i < n; i++) { const lo = cat.x + tmp[i * 2] * s - l, hi = cat.x + tmp[i * 2 + 1] * s + r; if (m && lo - tmp[m * 2 - 1] < F.fs * 3) tmp[m * 2 - 1] = Math.max(tmp[m * 2 - 1], hi); else { tmp[m * 2] = lo; tmp[m * 2 + 1] = hi; m++; } } m = Math.min(m, 8);
    if (H.n !== m) { H.n = m; for (let i = 0; i < m * 2; i++) H.a[i] = tmp[i]; dirty = true; return; }
    for (let i = 0; i < m; i++) { const lo = tmp[i * 2], hi = tmp[i * 2 + 1]; if (lo < H.a[i * 2] - .5 || lo > H.a[i * 2] + 8) { H.a[i * 2] = lo - 2; dirty = true; } if (hi > H.a[i * 2 + 1] + .5 || hi < H.a[i * 2 + 1] - 8) { H.a[i * 2 + 1] = hi + 2; dirty = true; } }
  }
  /* what is left of it between x0 and x1 */
  function free(k, x0, x1, min) { sn = 0; const H = HOLD[k]; let a = x0, by = 0; for (let i = 0; i < H.n; i++) { const lo = H.a[i * 2], hi = H.a[i * 2 + 1]; if (hi <= a) continue; if (lo >= x1) break; if (lo - a > min) { seg[sn * 4] = a; seg[sn * 4 + 1] = lo; seg[sn * 4 + 2] = by; seg[sn * 4 + 3] = 1; sn++; } a = Math.max(a, hi); by = 1; } if (x1 - a > min) { seg[sn * 4] = a; seg[sn * 4 + 1] = x1; seg[sn * 4 + 2] = by; seg[sn * 4 + 3] = 0; sn++; } return sn; }

  const sideOf = (k, x) => { const H = HOLD[k]; let n = 0; for (let i = 0; i < H.n; i++) if (H.a[i * 2 + 1] <= x + 1) n++; return n; };
  /*
   * A word learns its place. If it stays on its line it slides. If it changes line it leaves at one end and comes in at the
   * other, already moving with the words that are there, so that a line shifts like a ribbon and never runs into itself.
   */
  const jumps = (t, x, y, row, side) => !t.away && ((row !== t.row && (Math.abs(x - t.tx) > 9 || Math.abs(y - t.ty) > F.lh * 3.3)) || (row === t.row && side !== t.side && Math.abs(x - t.tx) > 44));
  const tow = { on: false, x: 0, y: 0, vx: 0, vy: 0 };
  function put(t, x, y, row, side = 0, c0 = -9e3, c1 = 9e3) {
    const out = t.on && jumps(t, x, y, row, side);
    if (!t.on || out) { const d = !t.on ? 0 : y > t.ty || (y === t.ty && x > t.tx) ? 1 : -1; if (out && t.a > .3) { t.gx = t.x; t.gy = t.y; t.ga = t.a; t.gd = d; } t.on = true; t.a = 0; if (tow.on) { t.x = x + tow.x; t.y = y + tow.y; t.vx = tow.vx; t.vy = tow.vy; } else { t.x = x - d * 14; t.y = y; t.vx = t.vy = 0; } }
    t.tx = x; t.ty = y; t.row = row; t.side = side; t.c0 = c0; t.c1 = c1;
  }
  const hide = (t) => { if (t.on) { t.on = false; t.gx = t.x; t.gy = t.y; t.ga = t.a; t.gd = 0; t.a = 0; t.row = -1; } };

  /*
   * Setting the page. First the breaks: which words go into which free stretch. Below the cat a line keeps the first word it
   * had as long as that costs no more than a few words of space, so the rest of the page stays calm. Then the places.
   */
  const BITS = Array.from({ length: 200 }, () => ({ from: 0, to: 0, a: 0, b: 0, y: 0, row: 0, side: 0, tight: false, c0: 0, c1: 0 })), was = new Int32Array(400).fill(-1); let bits = 0;
  const standing = (k, c) => { const H = HOLD[k]; for (let q = 0; q < H.n; q++) if (H.a[q * 2] < c.x + c.w && H.a[q * 2 + 1] > c.x) return true; return false; };
  function flow() {
    /* the headline opens around the cat as long as all of it still fits on the page */
    free(79, S.edge, S.w - S.edge, F.big * .5); tow.on = false; { let i = 0, x = 0; for (let j = 0; j < sn && i < title.length; j++) { x = seg[j * 4]; while (i < title.length && x + title[i].w <= seg[j * 4 + 1] + 1) { title[i].nx = x; x += title[i].w + F.bsp; i++; } } const fits = i === title.length; x = S.edge; for (const t of title) { put(t, fits ? t.nx : x, G.head, 0); x += t.w + F.bsp; } }
    const c0 = G.cols[0], min = F.fs * 2.5, gap = F.fs * .2; let cx = c0.x, i = page.from, held = false; const capped = i === 0; bits = 0;
    /* the big first letter steps to the other side of the cat if there is room for it and a few words, and otherwise it stays */
    if (capped) { let lo = 1e9, hi = -1e9; for (let k = 0; k < 3; k++) { const H = HOLD[k]; for (let q = 0; q < H.n; q++) if (H.a[q * 2] < c0.x + c0.w) { lo = Math.min(lo, H.a[q * 2]); hi = Math.max(hi, H.a[q * 2 + 1]); } } if (hi > cx && lo < cx + cap.w + gap && hi + cap.w + F.fs * 3.4 < c0.x + c0.w) cx = hi; put(cap, cx - cap.w * .03, base(2), 0); } else hide(cap);
    for (let ci = 0; ci < G.cols.length; ci++) { const c = G.cols[ci]; for (let k = 0; k < c.n && i < N; k++) {
      const row = ci * 100 + k, on = standing(k, c); let p = was[row];
      if (!on && held && p > page.from && p < i && i - p < 5) { let w = 0; for (let q = p; q < i; q++) w += body[q].w + F.sp; if (w < c.w * .34) { while (bits && BITS[bits - 1].from >= p) bits--; if (bits) { BITS[bits - 1].to = Math.min(BITS[bits - 1].to, p); BITS[bits - 1].tight = false; } i = p; } }
      was[row] = i; held = on; free(k, c.x, c.x + c.w, min); let begun = false;
      for (let j = 0; j < sn && i < N; j++) {
        let a = seg[j * 4]; const b = seg[j * 4 + 1]; if (capped && !ci && k < 3) { a = Math.max(a, cx + cap.w + gap); if (b - a < min) continue; } while (i < N && body[i].fall) i++; if (i >= N) break;
        if (body[i].first && body[i].par && !begun) a += F.fs * 1.25; begun = true; let x = a, end = false; const from = i;
        while (i < N) { const t = body[i]; if (!t.fall) { if (x + t.w > b + .5) break; x += t.w + F.sp; } i++; if (t.last) { end = true; break; } }
        if (i > from) { const B = BITS[bits++]; B.from = from; B.to = i; B.a = a; B.b = b; B.y = base(k); B.row = row; B.side = sideOf(k, a); B.tight = seg[j * 4 + 3] > 0 && !end; B.c0 = c.x; B.c1 = c.x + c.w; } if (end) break;
      }
    } }
    for (let z = 0; z < bits; z++) {
      const B = BITS[z]; let n = 0, w = -F.sp; for (let q = B.from; q < B.to; q++) if (!body[q].fall) { n++; w += body[q].w + F.sp; } if (!n) continue; const spare = B.b - B.a - w, add = B.tight && n > 2 && spare < n * F.sp * .8 ? spare / (n - 1) : 0; tow.on = false; let x = B.a;
      for (let q = B.from; q < B.to; q++) { const t = body[q]; if (t.fall) continue; t.nx = Math.round(x * S.pr) / S.pr; x += t.w + F.sp + add; if (!tow.on && t.on && t.a > .3 && !jumps(t, t.nx, B.y, B.row, B.side)) { tow.on = true; tow.x = t.x - t.nx; tow.y = t.y - B.y; tow.vx = t.vx; tow.vy = t.vy; } }
      for (let q = B.from; q < B.to; q++) if (!body[q].fall) put(body[q], body[q].nx, B.y, B.row, B.side, B.c0, B.c1);
    }
    page.end = i; for (let q = 0; q < page.from; q++) if (!body[q].fall) hide(body[q]); for (let q = i; q < N; q++) if (!body[q].fall) hide(body[q]);
  }

  /* ---------------------------------------------------------------- the cat */
  const cat = new Cat({ scale: 1.15 }), view = new CatView(host); cat.vx = cat.vy = 0; let away = false, script = null, why = '', stroke = 0, bored = 0, held = null, px = 0, py = 0;
  view.iris = [.93, .578, .044, 1]; const dot = { x: 0, y: 0, on: 0, hot: 0, film: false, shy: false };
  const run = (name, gen) => { script = gen; why = name; cat.paw = null; cat.wiggle = 0; script.next(); };
  const colAt = (x) => { let b = G.cols[0]; for (const c of G.cols) if (x > c.x - 30) b = c; return b; }, lowest = (x) => Math.min(...G.cols.filter((c) => x + 60 * cat.s > c.x && x - 60 * cat.s < c.x + c.w).map((c) => c.n - 1), S.rows - 1), rowUnder = (x, y) => clamp(Math.ceil((y + up() - G.top) / F.lh), G.kmin, Math.max(G.kmin, lowest(x))), keep = (x) => clamp(x, S.edge + 78 * cat.s, S.w - S.edge - 78 * cat.s), nowRow = () => Math.round((cat.y + up() - G.top) / F.lh);
  const face = (x) => { const d = x > cat.x ? 1 : -1; if (Math.abs(x - cat.x) > 14 && d !== cat.facing) { cat.facing = d; return true; } return false; };
  const thud = (g_ = 1) => { sound.noise({ type: 'lowpass', f: 300, to: 90, d: .1, g: .2 * g_, q: .6 }); for (const t of all) if (t.on && !t.fall) { const d = Math.hypot(t.x + t.w / 2 - cat.x, t.y - cat.y); if (d < 240) t.vy += (t.y > cat.y - 6 ? 1 : -1) * 190 * g_ * (1 - d / 240) ** 2; } };

  function* wait(s) { let t = 0; while (t < s) t += yield; }
  function* walkTo(x, pace = 98) { x = keep(x); cat.be('stand'); if (face(x)) yield* wait(.22); let v = 0; for (;;) { const dt = yield, d = x - cat.x; if (Math.abs(d) < 2) break; v += (Math.min(pace, Math.abs(d) * 3.2 + 14) - v) * (1 - Math.exp(-dt * 6)); cat.speed = v; cat.x += Math.sign(d) * Math.min(Math.abs(d), v * dt); } cat.speed = 0; }
  function* leap(x, y, T, high) { cat.speed = 0; cat.wiggle = 0; const x0 = cat.x, y0 = cat.y; cat.be('leap'); let t = 0; while (t < T) { t += yield; const u = Math.min(1, t / T); cat.x = lerp(x0, x, u); cat.y = lerp(y0, y, u); cat.lift = 4 * high * u * (1 - u); if (u > .74) cat.be('land'); } cat.lift = 0; cat.be('land'); thud(clamp(high / 60, .4, 1.2)); yield* wait(.2); cat.be('stand'); }
  function* hopTo(x, k) { x = keep(x); k = clamp(k, G.kmin, Math.max(G.kmin, lowest(x))); const y = ground(k); if (Math.abs(y - cat.y) < 2) return; if (face(x)) yield* wait(.2); cat.be('crouch'); yield* wait(.26); const d = Math.hypot(x - cat.x, y - cat.y); yield* leap(x, y, .36 + d / 1100, (y < cat.y ? 26 : 34) + d * .12); }
  /* knock a word off its line: two taps to see if it is loose, then the push */
  function* bat() {
    cat.be('sit'); if (cat.facing < 0) { cat.facing = 1; yield* wait(.4); } yield* wait(.7); let best = null, bd = 1e9; for (const t of body) { if (!t.on || t.fall || t.s.length < 3) continue; const x = (t.x - cat.x) / cat.s, y = (cat.y - t.y + F.fs * .25) / cat.s; if (x < 24 || x > 74 || y < 22 || y > 92) continue; const d = Math.abs(x - 46) + Math.abs(y - 56) * .7; if (d < bd) { bd = d; best = t; } } if (!best || body.filter((t) => t.fall).length > 4) return;
    const t = best, tx = () => Math.min(66, (t.x - cat.x) / cat.s + 5), ty = () => (cat.y - t.y + F.fs * .25) / cat.s; cat.look = t; yield* wait(.35);
    for (let i = 0; i < 2; i++) { cat.paw = { x: tx() - 12, y: ty() + 6 }; yield* wait(.24); cat.paw = { x: tx() - 1, y: ty() + 1 }; yield* wait(.1); t.vx += 90; sound.noise({ f: 1500, d: .03, g: .07, q: 2 }); yield* wait(.16); }
    cat.paw = { x: tx() - 20, y: ty() + 13 }; yield* wait(.34); cat.paw = { x: tx() + 8, y: ty() - 2 }; yield* wait(.09); knock(t); yield* wait(.22); cat.paw = null; cat.look = t; yield* wait(1.6); cat.look = null; yield* wait(1.2);
  }
  function knock(t) { t.fall = 1; t.away = 0; t.vx = 150 + dice() * 130; t.vy = -170 - dice() * 90; t.vr = 2.5 + dice() * 4; dirty = true; sound.tone({ f: 420, to: 250, type: 'triangle', d: .07, g: .1 }); }
  const home = (t) => { t.fall = 0; t.away = 1; t.vx = t.vy = 0; t.row = -9; dirty = true; sound.tone({ f: 300, to: 520, type: 'triangle', d: .1, g: .07 }); };

  /* nobody is there, so it does what it likes */
  function* life(first) {
    if (first) { yield* walkTo(first.x); cat.be('sit'); yield* wait(1.6); yield* bat(); }
    for (;;) {
      const c = dice.pick(G.cols), x = keep(c.x + c.w * dice.range(.2, .85)), k = Math.round(dice.range(G.kmin, Math.max(G.kmin, lowest(x)))), here = nowRow(); yield* wait(.3);
      if (Math.abs(k - here) > 1) { const mid = lerp(cat.x, x, dice.range(.3, .6)); yield* walkTo(mid); let r = nowRow(); while (r !== k) { const n = r + clamp(k - r, -6, 6); yield* hopTo(cat.x + cat.facing * dice.range(50, 110), n); const now = nowRow(); if (now === r) break; r = now; } } yield* walkTo(x); yield* wait(.4);
      const d = dice(); if (d < .30) { cat.be('sit'); yield* wait(1); yield* bat(); } else if (d < .50) { cat.be('sit'); yield* wait(.7); cat.be('wash'); yield* wait(5.2); cat.be('sit'); yield* wait(1.2); } else if (d < .68) { cat.be('loaf'); yield* wait(6); cat.be('stand'); yield* wait(.4); cat.be('stretch'); yield* wait(1.7); cat.be('stand'); } else if (d < .84) { cat.be('sit'); yield* wait(3.4); } else { cat.be('loaf'); yield* wait(1.6); cat.be('sleep'); yield* wait(9); cat.be('stand'); yield* wait(.5); cat.be('stretch'); yield* wait(1.8); cat.be('stand'); }
    }
  }
  /* there is a red dot */
  function* chase() {
    let tries = 0; if (cat.mode !== 'stand') { cat.be('stand'); yield* wait(.24); }
    while (dot.on > .3 && tries < 5) {
      const far = Math.abs(dot.x - cat.x), k = rowUnder(dot.x, dot.y + 6), dy = ground(k) - cat.y;
      if (far < 270 * cat.s && Math.abs(dy) < F.lh * 7.5) {
        face(dot.x); cat.speed = 0; cat.be('crouch'); let t = 0; const T = dice.range(.42, .8); while (t < T) { t += yield; cat.wiggle = smooth(.1, .35, t); face(dot.x); if (Math.abs(dot.x - cat.x) > 380 * cat.s) break; } cat.wiggle = 0; if (t < T) continue;
        const x = keep(dot.x - cat.facing * 46 * cat.s), y = ground(rowUnder(x, dot.y + 6)), d = Math.hypot(x - cat.x, y - cat.y); yield* leap(x, y, .34 + d / 1300, 24 + d * .15); tries++;
        if (Math.hypot(dot.x - cat.x - cat.facing * 46 * cat.s, dot.y - cat.y + 8) < 62 * cat.s) yield* toy();
      } else if (Math.abs(dy) >= F.lh * 7.5 && far < 330 * cat.s) { yield* hopTo(cat.x + Math.sign(dot.x - cat.x) * Math.min(far, 120), nowRow() + clamp(k - nowRow(), -7, 7)); tries += .25; } else { cat.be('stand'); if (face(dot.x)) yield* wait(.12); const dt = yield, v = clamp(far * 1.5, 150, 560); cat.speed += (v - cat.speed) * (1 - Math.exp(-dt * 5)); cat.x = keep(cat.x + cat.facing * cat.speed * dt); if (cat.x === keep(cat.x + cat.facing * 9) || far < 60) { cat.speed = 0; yield* wait(.05); tries += .02; } }
    }
    cat.speed = 0; bored = 5; cat.be('sit'); yield* wait(1.3); cat.be('wash'); yield* wait(3.6); cat.be('sit'); yield* wait(1);
  }
  /* it has caught the dot, more or less */
  function* toy() { cat.be('sit'); let t = 0; while (t < 2.4 && dot.on > .3) { const dt = yield; t += dt; const x = (dot.x - cat.x) / cat.s * cat.facing, y = (cat.y - dot.y) / cat.s; if (x < 5 || x > 96 || y > 120) break; const c = (t * 2.1) % 1; cat.paw = { x: clamp(x, 26, 66) * cat.facing, y: clamp(y, 0, 90) + (c < .5 ? 16 * Math.sin(c * TAU) : 0) }; cat.paw.x *= cat.facing; } cat.paw = null; }
  function* pet() { cat.speed = 0; cat.lift = 0; const m = cat.mode; if (m === 'wash') cat.be('sit'); else if (m === 'sleep') cat.be('loaf'); else if (!['sit', 'loaf'].includes(m)) cat.be('proud'); while (stroke > 0) yield; yield* wait(.6); if (cat.mode === 'proud') { cat.be('stand'); yield* wait(.2); } }
  function* carry() { cat.speed = 0; cat.lift = 0; cat.be('held'); sound.tone({ f: 640, to: 900, type: 'triangle', a: .03, d: .1, g: .09, lp: 2600 }); sound.tone({ f: 900, to: 520, type: 'triangle', a: .02, d: .22, g: .08, lp: 2200, when: (sound.ctx?.currentTime ?? 0) + .11 }); for (;;) { const dt = yield; const q = 1 - Math.exp(-dt * 26); cat.x += (P.x - 4 * cat.s * cat.facing - cat.x) * q; cat.y += (Math.min(P.y + 138 * cat.s, S.h + 40) - cat.y) * q; cat.swing = damp(cat.swing, clamp(cat.vx / 700, -1, 1) * cat.facing, 8, dt); } }
  function* drop() {
    const x = keep(cat.x), k = clamp(Math.ceil((cat.y + up() - G.top) / F.lh), G.kmin, Math.max(G.kmin, lowest(x))), y = ground(k), x0 = cat.x; let v = 0, from = cat.y; cat.be('land'); cat.swing = 0; if (from > y) { yield* leap(x, y, .4, 46); } else { while (cat.y < y) { const dt = yield; v += 2600 * dt; cat.y = Math.min(y, cat.y + v * dt); cat.x = lerp(x0, x, clamp((cat.y - from) / Math.max(1, y - from))); } thud(1); yield* wait(.28); }
    cat.be('stand'); yield* wait(.5); cat.be('sit'); yield* wait(.5); cat.be('wash'); yield* wait(3.4); cat.be('sit'); yield* wait(1);
  }
  /* the preview: in from the left, a red dot, a leap, and back to where it came from, so that the end meets the beginning */
  function* film() {
    const X = cat.x + 93, y = cat.y; let step = -1;
    const walk = function* (to) { let v = 0; cat.be('stand'); while (stage.t < to) { const dt = yield; v += (112 - v) * (1 - Math.exp(-dt * 6)); cat.speed = v; cat.x += v * dt; if (step < 0 && stage.t >= 1) step = cat.phase; } cat.speed = 0; };
    const wind = function* (to) { cat.be('crouch'); let t = 0; while (stage.t < to) { t += yield; cat.wiggle = smooth(.2, .45, t); } cat.wiggle = 0; };
    yield* walk(1.95); yield* wind(2.72); yield* leap(S.w * .685, ground(G.kmin + 1), .62, 74); dot.shy = true; cat.be('sit'); while (stage.t < 4.5) yield; dot.shy = false;
    while (stage.t < 4.74) yield; face(0); yield* wind(5.12); yield* leap(X - 78, y, .6, 30); face(S.w); while (stage.t < 6.14) yield; cat.phase = ((step - 78 / 108 / cat.s) % 1 + 1) % 1; yield* walk(99);
  }

  /* ---------------------------------------------------------------- controls */
  const adopt = el('button', { type: 'button', className: 'btn', onclick: () => { const v = !store.get('cat', false); store.set('cat', v); tell(); hint(v ? 'It may look in on you in the other rooms.' : 'It is a stray again.'); stroke = 1.6; if (!calm()) run('pet', pet()); } }), turn = el('button', { type: 'button', className: 'btn quiet', onclick: () => { page.from = page.end >= N ? 0 : page.end; page.i = page.end >= N ? 0 : page.i + 1; was.fill(-1); dirty = true; tell(); } }); ui.className = 'dock stray-dock'; ui.append(adopt, turn);
  function tell() { const v = store.get('cat', false); adopt.textContent = v ? 'Adopted' : 'Adopt this cat'; adopt.setAttribute('aria-pressed', v); turn.hidden = page.n < 2; turn.textContent = page.end >= N && page.i ? 'Back to the start' : `Turn the page, ${page.i + 1} of ${page.n}`; }
  addEventListener('keydown', (e) => { if (e.target.closest('input,button,a') && (e.key === 'Enter' || e.key === ' ')) return; const x = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0, y = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (x) run('key', (function* () { yield* walkTo(cat.x + x * 190, 150); cat.be('sit'); yield* wait(3); })()); else if (y) run('key', (function* () { yield* hopTo(cat.x + cat.facing * 40, nowRow() + y * 5); cat.be('sit'); yield* wait(3); })()); else if (e.key === 'p' || e.key === 'Enter') { stroke = 2; run('pet', pet()); } else return; P.idle = 0; });

  stage.onResize((w, h, pr) => {
    const first = !S.w, k = first ? 0 : nowRow() / Math.max(1, S.rows), u = first ? 0 : cat.x / S.w; const half = w <= 540 && h <= 480 && !bare /* a phone that shows only half of the page */, low = w / h >= 1.25 && h <= 480 && !bare && !half; /* a phone on its side */ Object.assign(S, { w, h, pr, low, half, one: w < 721 && !low }); cat.s = S.s = S.one ? .94 : bare ? 1.4 : S.low ? .66 : clamp(Math.min(w / 1200, h / 780), .95, 1.9);
    HOLD.forEach((H) => { H.n = 0; }); was.fill(-1); away = true; page.from = page.i = 0; const max = S.one ? 17 : bare ? 18 : Math.round(clamp(Math.max(w * .0142, w * .0185 - 8.4), 16, 46) * 2) / 2, min = S.one ? 15.5 : bare ? 18 : 15.5; for (let fs = max; fs >= min; fs -= .5) { plan(fs); flow(); let used = page.end; if (used < N) continue; let last = 0; const t = body[N - 1]; last = t.row % 100 + G.cols.slice(0, Math.floor(t.row / 100)).reduce((a, c) => a + c.n, 0); if (last < G.cols.reduce((a, c) => a + c.n, 0) - (S.one ? 0 : 7)) break; }
    page.n = page.end >= N ? 1 : Math.ceil(N / (page.end * .9)); for (const t of all) { t.x = t.tx; t.y = t.ty; t.a = t.on ? 1 : 0; t.ga = 0; t.fall = 0; t.away = 0; t.r = 0; } away = false; tell();
    if (first) { cat.x = bare ? w * .13 : S.one ? w * .3 : G.cols[Math.min(1, G.cols.length - 1)].x + 60; cat.facing = 1; cat.snap('stand'); cat.y = ground(bare ? G.kmin + 5 : Math.min(G.kmin + 7, lowest(cat.x))); } else { cat.x = keep(u * w); cat.y = ground(clamp(Math.round(k * S.rows), G.kmin, Math.max(G.kmin, lowest(cat.x)))); cat.lift = 0; script = null; } px = cat.x; py = cat.y; dirty = true;
  });

  const rest = () => { cat.speed = 0; cat.lift = 0; cat.be('loaf'); };
  if (calm()) { cat.x = keep(G.cols[Math.min(1, G.cols.length - 1)].x + S.cw * .55); rest(); } else run(bare ? 'film' : 'life', bare ? film() : life({ x: cat.x + (S.one ? 90 : 200) }));
  stage.auto = (t) => { if (!bare) return { x: S.w * .5, y: S.h * .5 }; const k = smooth(4.5, 5.02, t); return { x: S.w * lerp(.725, .20, k) + Math.sin(t * 9) * 9 * (1 - k), y: lerp(ground(G.kmin + 1), ground(G.kmin + 5), k) - 12 + Math.cos(t * 7.3) * 5 - Math.sin(k * Math.PI) * 26 }; }; stage.autoAfter = 9;
  { const cover = warming(); while (!view.ready()) await new Promise((r) => setTimeout(r, 12)); stage.after(.05, cover); }
  if (CAP) window.__ready = true;

  stage.run((dt, t) => {
    /* the dot is the pointer, as long as it is on the page */
    dot.film = bare && t > 1.7 && t < 5.8; const mouse = !P.auto && P.user, on = dot.film || (mouse && !held && P.y > 70 && (P.type === 'mouse' ? P.inside : P.idle < 2.6) && !(P.x < 510 && P.y > S.h - 262 && !S.one) && !(S.one && P.y > S.h - (S.half ? 92 : 212))); const over = mouse && (P.inside || P.down) && cat.hit(P.x, P.y, 5), v = Math.hypot(P.dx, P.dy);
    dot.on = damp(dot.on, on && !over ? 1 : 0, 14, dt); if (on) { dot.x = P.x; dot.y = P.y; } dot.hot = dot.film ? 0 : on && !over ? clamp(dot.hot + v * .012 - dt * .22) : Math.max(0, dot.hot - dt * 2); bored = Math.max(0, bored - dt - v * .004);

    /* hands */
    if (P.pressed && !P.auto) { const w = body.find((q) => q.fall && Math.abs(P.x - q.x - q.w / 2) < q.w / 2 + 12 && Math.abs(P.y - q.y + 5) < 24); if (w) home(w); else if (over) held = { x: P.x, y: P.y, up: false }; else dot.hot = 1; }
    if (held && !held.up && P.down && Math.hypot(P.x - held.x, P.y - held.y) > 30 && !cat.hit(P.x, P.y, -4)) { held.up = true; run('carry', carry()); }
    if (held && !P.down) { const up = held.up; held = null; if (up) run('drop', drop()); else { stroke = 1.6; if (why !== 'pet') run('pet', pet()); } }
    if (over && !held?.up && v > .5 && why !== 'carry' && why !== 'drop') { stroke = Math.min(2, stroke + v * .012); if (stroke > .25 && why !== 'pet' && cat.lift === 0) run('pet', pet()); } stroke = Math.max(0, stroke - dt);
    if (P.type === 'mouse') cv.style.cursor = held?.up ? 'grabbing' : over ? 'grab' : dot.on > .2 && on ? 'none' : '';

    /* what it has in mind */
    if (!calm()) { if (dot.hot > .3 && !bored && !dot.film && !['chase', 'pet', 'carry', 'drop'].includes(why) && cat.lift === 0) run('chase', chase()); if (!script) run('life', life()); } else if (!['pet', 'carry', 'drop'].includes(why)) script = null;
    if (script?.next(dt).done) { script = null; why = ''; if (calm()) rest(); }
    if ((dot.film && !dot.shy) || (!dot.film && dot.on > .3 && (dot.hot > .05 || why === 'chase'))) cat.look = dot; else if (cat.look === dot) cat.look = null; cat.wide = damp(cat.wide, why === 'chase' || dot.film || why === 'carry' ? 1 : .12, 7, dt); cat.purr = damp(cat.purr, why === 'pet' && stroke > 0 ? 1 : 0, 5, dt);
    cat.hum(sound);
    cat.update(dt); const nvx = (cat.x - px) / dt, y = cat.y - cat.lift, nvy = (y - py) / dt; px = cat.x; py = y; cat.vx = damp(cat.vx, clamp(nvx, -900, 900), 30, dt); cat.vy = damp(cat.vy, clamp(nvy, -900, 900), 30, dt); view.draw(cat);

    /* ask every line, then set the page again if one of them has a new answer */
    for (let k = 0; k < S.rows; k++) { const b = base(k); taken(k, b - F.fs * .47, b + F.fs * .1); } taken(79, G.head - F.big * .62, G.head + F.big * .12); if (dirty) { flow(); dirty = false; busy = true; }

    /* every word on its own short spring */
    const e = Math.exp(-W0 * dt), e1 = Math.exp(-11 * dt), fade = 1 - Math.exp(-dt * 15), gone = Math.exp(-dt * 38), purr = cat.purr > .05; let moving = purr || dot.on > .01;
    for (const w of all) {
      if (w.fall) { w.fall += dt; if (w.vy !== 0 || w.y < G.floor) { w.vy += 1900 * dt; w.x += w.vx * dt; w.y += w.vy * dt; w.r += w.vr * dt; if (w.x < G.fx0 || w.x + w.w > G.fx1) { w.vx = Math.abs(w.vx) * (w.x < G.fx0 ? .5 : -.5); w.x = clamp(w.x, G.fx0, Math.max(G.fx0, G.fx1 - w.w)); } if (w.y > G.floor) { w.y = G.floor; if (w.vy > 130) { sound.tone({ f: 190 + w.w, to: 110, type: 'triangle', d: .05, g: clamp(w.vy / 5000, .02, .12) }); w.vy *= -.28; w.vx *= .55; w.vr *= -.4; } else { w.vy = 0; w.vx = 0; w.vr = 0; } } } else { const flat = Math.round(w.r / Math.PI) * Math.PI; w.r = damp(w.r, flat, 14, dt); for (const o of body) if (o !== w && o.fall && o.vy === 0 && o.x < w.x + w.w + 7 && w.x < o.x + o.w + 7) { const d = w.x + w.w / 2 < o.x + o.w / 2 ? -1 : 1; w.x = clamp(w.x + d * 60 * dt, G.fx0, G.fx1 - w.w); } } if (w.fall > 24) home(w); moving = true; continue; }
      const q = w.st === 1 ? e1 : w.away ? Math.exp(-9 * dt) : e, o = w.st === 1 ? 11 : w.away ? 9 : W0, dx = w.x - w.tx, dy = w.y - w.ty; if (w.on && (dx * dx + dy * dy > .003 || w.vx * w.vx + w.vy * w.vy > 1 || w.a < .995 || w.r)) { const jx = (w.vx + o * dx) * dt, jy = (w.vy + o * dy) * dt; w.x = w.tx + (dx + jx) * q; w.vx = (w.vx - o * jx) * q; w.y = w.ty + (dy + jy) * q; w.vy = (w.vy - o * jy) * q; w.a = w.a > .99 ? 1 : w.a + (1 - w.a) * fade; if (w.r) { const flat = Math.round(w.r / TAU) * TAU; w.r = Math.abs(w.r - flat) < .004 ? 0 : damp(w.r, flat, 9, dt); } if (Math.abs(dx) + Math.abs(dy) < .4) w.away = 0; moving = true; } else { w.x = w.tx; w.y = w.ty; w.vx = w.vy = 0; } if (w.ga > 0) { w.ga = w.ga < .04 ? 0 : w.ga * gone; w.gx += w.gd * 90 * dt; moving = true; }
    }
    if (!moving && !busy) return; busy = moving;
    /* on one line no word stands on the one before it, whatever the springs say */
    for (let z = 0; z < bits; z++) { let last = null; for (let q = BITS[z].from; q < BITS[z].to; q++) { const w = body[q]; if (w.fall || w.away) continue; if (last && Math.abs(w.y - last.y) < F.lh * .55) { const m = last.x + last.w + F.sp * .7; if (w.x < m) { w.x = m; if (w.vx < last.vx) w.vx = last.vx; } } last = w; } }

    /* print it */
    g.setTransform(cv.width / S.w, 0, 0, cv.height / S.h, 0, 0); g.clearRect(0, 0, S.w, S.h); g.fillStyle = INK; g.textBaseline = 'alphabetic'; let st = -1;
    for (const w of all) { if (!w.on && !w.fall && !w.ga) continue; if (w.st !== st) { st = w.st; g.font = font(st); } if (w.ga) { g.globalAlpha = w.ga; g.fillText(w.s, w.gx, w.gy); g.globalAlpha = 1; } if (!w.on && !w.fall) continue; let x = w.x, y = w.y; if (purr && !w.fall) { const d = Math.hypot(x + w.w / 2 - cat.x, y - cat.y + 60 * cat.s); if (d < 210) { const k = cat.purr * (1 - d / 210) * .9; x += Math.sin(t * 157 + w.tx) * k; y += Math.cos(t * 149 + w.ty) * k; } }
      let a = w.a; if (!w.away && !w.fall) { if (x < w.c0 - 2) a *= clamp(1 - (w.c0 - 2 - x) / 30); else if (x + w.w > w.c1 + 3) a *= clamp(1 - (x + w.w - w.c1 - 3) / 30); } if (a < .02) continue;
      if (a < 1) g.globalAlpha = a; if (w.r) { g.save(); g.translate(x + w.w / 2, y - F.fs * .25); g.rotate(w.r); g.fillText(w.s, -w.w / 2, F.fs * .25); g.restore(); } else g.fillText(w.s, x, y); if (a < 1) g.globalAlpha = 1; }
    if (dot.on > .02) { const a = dot.on, r = 26, h = g.createRadialGradient(dot.x, dot.y, 2, dot.x, dot.y, r); h.addColorStop(0, `rgba(255,40,10,${.55 * a})`); h.addColorStop(1, 'rgba(255,40,10,0)'); g.fillStyle = h; g.fillRect(dot.x - r, dot.y - r, r * 2, r * 2); g.fillStyle = `rgba(240,24,0,${a})`; g.beginPath(); g.arc(dot.x, dot.y, 5.6, 0, TAU); g.fill(); g.fillStyle = `rgba(255,214,190,${.9 * a})`; g.beginPath(); g.arc(dot.x - .6, dot.y - .8, 2, 0, TAU); g.fill(); }
  });
});
