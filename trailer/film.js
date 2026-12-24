/*
 * The trailer's picture. One function of time: seek(t) draws the frame at t, always the same one.
 * The footage is the real site (trailer/shots.mjs). This file adds what the site itself has around it: the word,
 * the line under it, the spectrum along the bottom, and a pointer so that you can see who is moving things.
 */
import { CLIPS, DUR, BEAT, DROP, END, FPS, HOOK, LINES, LAST, LIGHT, STEP } from './timeline.mjs';
import { ROOMS } from '../src/data.js';
import { layout } from '../src/glyphs.js';
import { roomHex } from '../src/engine/math.js';

const q = new URLSearchParams(location.search), TALL = q.get('f') === 'tall', FORM = TALL ? 'tall' : 'wide', W = TALL ? 1080 : 1920, H = TALL ? 1920 : 1080;
const cv = document.getElementById('c'), g = cv.getContext('2d', { alpha: false }); cv.width = W; cv.height = H;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k, smooth = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const turn = (u) => { u = clamp(u); return u < .32 ? .5 * (u / .32) ** 2.2 : 1 - .5 * ((1 - u) / .68) ** 3; };
const out = (u) => 1 - (1 - clamp(u)) ** 4, into = (u) => clamp(u) ** 3, io = (u) => { u = clamp(u); return u < .5 ? 8 * u ** 4 : 1 - 8 * (1 - u) ** 4; };
const DARK = '#101114', FONT = '"Schibsted Grotesk"', byId = Object.fromEntries(ROOMS.map((r, i) => [r.id, { ...r, i }]));

/* ---- words */
const RAY = layout('RAY').items.map((l) => ({ x: l.x, p: new Path2D(l.d) })), RW = layout('RAY').width;
const rows = ROOMS.map((r, i) => { const l = layout(r.word), k = r.word.indexOf('RAY'), x0 = l.items[k].x, x1 = l.items[k + 2].x + l.items[k + 2].w;
  return { i, word: r.word, left: x0, right: l.width - x1, all: l.items.filter((q) => q.d).map((q) => ({ x: q.x - x0, p: new Path2D(q.d) })), parts: l.items.map((it, n) => ({ before: n < k, n: n < k ? k - 1 - n : n - k - 3, skip: n >= k && n < k + 3 || !it.d, x: it.x - x0, w: it.w, p: it.d && new Path2D(it.d) })).filter((p) => !p.skip) }; });
const LEFT = Math.max(...rows.map((r) => r.left)), RIGHT = Math.max(...rows.map((r) => r.right));
/* where RAY stands, from the ninja to the last room: the place the site gives it */
const PAD = TALL ? 60 : 64, K = TALL ? 470 / RW : (W - PAD * 2) / (LEFT + RW + RIGHT), X0 = TALL ? PAD : PAD + LEFT * K, Y0 = TALL ? 1300 : 826, SUB = .52;
const letters = (list, x, y, k) => { for (const l of list) { g.save(); g.translate(x + l.x * k, y); g.scale(k, k); g.fill(l.p); g.restore(); } };

/* every change of word, in order: at, row index or -1 for RAY alone */
const TURNS = []; for (const c of CLIPS) { if (byId[c.id]) TURNS.push([c.at, byId[c.id].i]); if (c.id === 'silence') TURNS.push([c.at, -1]); if (c.id === 'flight') for (let i = 0; i < 32; i++) TURNS.push([c.at + i * BEAT / 2, i]); }
/** One letter in front of RAY or behind it, y letter heights above or below its place. */
function wing(p, r, y) {
  g.save(); if (!TALL) { g.beginPath(); g.rect(0, Y0 - 3, W, 100 * K + 6); g.clip(); g.translate(X0 + p.x * K, Y0 + y * 100 * K); g.scale(K, K); }
  else { const q = Math.min(SUB * K, (W - PAD * 2) / Math.max(r.left, r.right, 1)), h = 100 * q, y0 = p.before ? Y0 - 20 - h : Y0 + 100 * K + 20; g.beginPath(); g.rect(0, y0 - 3, W, h + 6); g.clip(); g.translate(X0 + (p.before ? p.x + r.left : p.x - RW) * q, y0 + y * h); g.scale(q, q); }
  g.fill(p.p); g.restore();
}
function roll(t, ink) {
  g.fillStyle = ink; letters(RAY.map((l) => l), X0, Y0, K);
  const n = TURNS.findLastIndex((e, k) => e[0] - (e[1] < 0 ? 0 : Math.min(.40, ((TURNS[k + 1]?.[0] ?? e[0] + 9) - e[0]) * .62) * .32) <= t + 1e-6); if (n < 0) return;
  const [at, i] = TURNS[n], prev = n ? TURNS[n - 1][1] : -1, next = TURNS[n + 1]?.[0] ?? at + 9, D = Math.min(.40, (next - at) * .62), s = t - at + D * .32, hold = i === -1;
  const part = (r, way) => { for (const p of r.parts) { const d = p.n * Math.min(.022, D / 26), e = turn((s - d) / D), y = hold ? 0 : way ? -1.2 * e : 1.2 * (1 - e); if (Math.abs(y) < 1.19) wing(p, r, y); } };
  if (prev >= 0 && !hold && s < D) part(rows[prev], true); if (i >= 0) part(rows[i], false);
}

/* ---- what is said. px at 1080 on the short side */
const font = (px, w = 600) => { g.font = `${w} ${px}px ${FONT}, sans-serif`; g.letterSpacing = px > 70 ? `${(-px * .028).toFixed(2)}px` : `${(-px * .012).toFixed(2)}px`; };
/** Lines of text that come up one after the other from behind an edge and leave together. */
function say(t, a, b, text, x, y, px, color, { weight = 700, lead = 1.08 } = {}) {
  if (t < a - .001 || t > b) return; font(px, weight); g.fillStyle = color; g.textBaseline = 'alphabetic';
  text.forEach((s, n) => { const u = a <= 0 ? 1 : out((t - a - n * .07) / .55), base = y + n * px * lead; g.save(); g.globalAlpha = 1 - smooth(b - .22, b, t); g.beginPath(); g.rect(0, base - px * .98, W, px * 1.26); g.clip(); g.fillText(s, x, base + (1 - u) * px * 1.25); g.restore(); });
}
/** Quiet ground under the word where a page has text of its own there: the page's own colour, which comes up from below. */
function shade(c) {
  /* a photograph is only turned down a little where the line stands: at the foot, upright at the top */
  if (c.id === 'foray') { const l = TALL ? g.createLinearGradient(0, 0, 0, 640) : g.createLinearGradient(0, H, 0, 620); for (let i = 0; i <= 8; i++) l.addColorStop(i / 8, `rgba(14,14,22,${(.52 * (1 - smooth(TALL ? .3 : .15, 1, i / 8))).toFixed(3)})`); g.fillStyle = l; g.fillRect(0, TALL ? 0 : 620, W, TALL ? 640 : H - 620); return; }
  const rgb = SHADE[c.id]; if (!rgb) return; const y = TALL ? FROM[c.id] : 660, l = g.createLinearGradient(0, y, 0, TALL ? y + 330 : H); (TALL ? [0, .1, .2, .3, .4, .5, .6, .7, .8, .9, 1].map((p) => [p, smooth(0, 1, p)]) : [[0, 0], [.18, .35], [.42, .94], [.5, 1], [1, 1]]).forEach(([p, a]) => l.addColorStop(p, `rgba(${rgb},${a})`)); g.fillStyle = l; g.fillRect(0, y, W, H - y); }
/* upright, the line stands at the top: pictures that have something there move down by so much, and their first rows (so many) go on above them, mirrored */
const LIFT = TALL ? { 'x-ray': 74, tray: 44, stray: 190, respray: 230, raytrace: 120, float32array: 120, defray: 330, raygun: 150 } : {}, ROWS = { 'x-ray': 74, respray: 100, defray: 24 }, HIGH = { 'x-ray': 262 }, FROM = { stray: 900, defray: 890, respray: 915, spray: 1010 };
function above(im, up, n, h) { for (let j = 0; up - j * n > 0; j++) { g.save(); g.translate(0, j % 2 ? up - (j + 1) * n : up - j * n); g.scale(1, j % 2 ? 1 : -1); g.drawImage(im, 0, 0, im.width, n * im.height / h, 0, 0, W, n + .6); g.restore(); } }
const SHADE = { respray: '247,199,40', stray: '250,200,60', defray: '205,240,222', spray: '38,33,29' }, INK = { 'x-ray': '#fff', moray: '#fff', tray: (s) => (s < 1.5 ? DARK : '#fff'), raytrace: (s) => (s < 2.98 ? DARK : '#fff') }; /* two rooms go dark while they are on */

/* ---- the spectrum, with its marker */
const SH = TALL ? 26 : 22; const hex = ROOMS.map((_, i) => roomHex(i));
function strip(t, ink) { const w = W / 32; for (let i = 0; i < 32; i++) { g.fillStyle = hex[i]; g.fillRect(Math.floor(i * w), H - SH, Math.ceil(w) + 1, SH); } g.fillStyle = 'rgba(16,17,20,.78)'; for (let i = 0; i < 32; i++) g.fillRect(Math.round((i + .5) * w - 1.5), H - SH, 3, SH);
  const n = TURNS.findLastIndex((e) => e[0] - .02 <= t); if (n < 0 || TURNS[n][1] < 0) return; const [at, i] = TURNS[n], from = n && TURNS[n - 1][1] >= 0 ? TURNS[n - 1][1] : i, x = (lerp(from, i, out((t - at + .02) / .22)) + .5) * w, y = H - SH - 2; g.fillStyle = ink; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 11, y - 13); g.lineTo(x + 11, y - 13); g.fill(); }

/* ---- the pointer: an arrow on a desktop, a fingertip on a phone */
const ARROW = new Path2D('M0 0 L0 25.5 L6 20 L10.2 29.6 L14.6 27.7 L10.5 18.4 L18.6 18.2 Z');
function hand(p, down, on = 1) {
  if (on <= 0 || p[0] + p[1] < .004) return; const [u, v] = p, x = u * W, y = v * H; g.save(); g.globalAlpha = on; g.translate(x, y);
  if (TALL) { const r = lerp(46, 37, down); g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = `rgba(255,255,255,${lerp(.42, .62, down)})`; g.fill(); g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,.95)'; g.stroke(); g.beginPath(); g.arc(0, 0, r + 4, 0, 7); g.lineWidth = 3; g.strokeStyle = 'rgba(16,17,20,.35)'; g.stroke(); }
  else { if (down > .02) { g.beginPath(); g.arc(4, 5, 12 + 24 * down, 0, 7); g.lineWidth = 4; g.strokeStyle = `rgba(255,255,255,${.85 * down})`; g.stroke(); } const k = lerp(1.95, 1.7, down); g.scale(k, k); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 9; g.shadowOffsetY = 4; g.fillStyle = DARK; g.fill(ARROW); g.shadowColor = 'transparent'; g.lineWidth = 2.1; g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.stroke(ARROW); }
  g.restore();
}
const HANDS = new Set(['x-ray', 'rayleigh', 'raymarch', 'crayon', 'stray', 'stingray', 'fray', 'raygun', 'moray', 'portray', 'tray', 'astray', 'electric-ray']);
/* it is there while it does something: it comes a moment before it moves, and goes when it has rested for a while */
const there = {}; function present(id, f) {
  const a = (there[id] ||= (() => { const T = track[id], go = T.map((p, i) => (i ? Math.hypot((p[0] - T[i - 1][0]) * W, (p[1] - T[i - 1][1]) * H) : 0)), busy = T.map((p, i) => p[2] > 0 || go[i] > 1.6), leap = go.map((d) => d > 170);
    return T.map((_, i) => { let was = 9, will = 9, cut = 9; for (let j = 0; j < T.length; j++) { const d = Math.abs(i - j) / FPS; if (busy[j]) { if (j <= i) was = Math.min(was, d); if (j >= i) will = Math.min(will, d); } if (leap[j]) cut = Math.min(cut, i < j ? d - 1 / FPS : d); } return Math.max(1 - smooth(.28, .5, was), 1 - smooth(.03, .2, will)) * smooth(0, .1, cut); }); })());
  return a[Math.min(f, a.length - 1)];
}

/* ---- where it is, once it is somewhere */
let SITE = ''; const where = fetch('../tools/site.json').then((r) => r.json()).then((j) => { SITE = (j.url || '').replace(/^https?:\/\//, '').replace(/\/$/, ''); }).catch(() => {});

/* ---- footage */
const cache = new Map(), track = {}; const has = {};
export const READY = (async () => { await where; await Promise.all([700, 600, 500].map((w) => document.fonts.load(`${w} 60px ${FONT}`, 'What can AI do'))); await Promise.all(CLIPS.map(async (c) => { const r = await fetch(`out/${FORM}/${c.id}.json`); if (r.ok) { track[c.id] = await r.json(); has[c.id] = track[c.id].length; } })); return true; })();
async function frame(id, f) { const key = id + f; if (cache.has(key)) return cache.get(key); const p = fetch(`out/${FORM}/${id}/${String(f).padStart(5, '0')}.jpg`).then((r) => (r.ok ? r.blob() : null)).then((b) => b && createImageBitmap(b)); cache.set(key, p); if (cache.size > 24) { const k = cache.keys().next().value; cache.get(k).then((b) => b?.close()); cache.delete(k); } return p; }

/* ---- the end: every word at once, in one line */
const NAME = layout('RAY[32]'), NK = (TALL ? 780 : 760) / NAME.width; let plan = null;
/** Where everything stands at the end. The button sits level with a row of the list, because its light goes straight across to that row. */
function ending() {
  if (plan) return plan; const top = TALL ? 70 : 44, foot = TALL ? 860 : H - 44, p1 = (foot - top) / 32, k1 = p1 / 117, px = TALL ? 62 : 58, nx = TALL ? 60 : 120, ny = TALL ? 940 : SITE ? 290 : 330, text = SITE ? [...LAST, SITE] : LAST, first = ny + 100 * NK + px * 1.75, bw = TALL ? 300 : 250, bh = TALL ? 112 : 96;
  let by = first + (text.length - 1) * px * 1.2 + px * .95, row0 = 31; if (!TALL) { row0 = Math.round((by + bh / 2 - top) / p1 - .5); by = top + (row0 + .5) * p1 - bh / 2; }
  const rank = []; rows.map((_, i) => i).sort((m, n) => Math.abs(m - row0) - Math.abs(n - row0) || n - m).forEach((i, n) => { rank[i] = n; });
  const x1 = (TALL ? W / 2 : W * .735) - (RW + RIGHT - LEFT) * k1 / 2, at = (s) => { const e = io((s - .05) / 1.05), k = Math.exp(lerp(Math.log(K), Math.log(k1), e)); return { e, k, pitch: lerp(K * 117, p1, e), x: lerp(X0, x1, e), ylast: lerp(Y0, foot - p1 + (p1 - 100 * k1) / 2, e) }; };
  /* upright, a long word only fits once the list is small: until then its row says RAY */
  const fits = rows.map((r) => { if (!TALL) return -9; for (let s = 0; s < 1.2; s += 1 / 120) { const q = at(s); if (q.x - r.left * q.k > 16 && q.x + (RW + r.right) * q.k < W - 16) return s; } return 1.2; });
  return (plan = { top, foot, p1, k1, px, nx, ny, text, first, bw, bh, bx: nx, by, row0, rank, x1, at, fits });
}
function finale(t) {
  const s = t - END, { p1, k1, px, nx, ny, text, first, bw, bh, bx, by, row0, rank, x1, top, at, fits } = ending(), { k, pitch, x, ylast } = at(s), gap = pitch - 100 * k; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  const later = (i) => TALL && i < 31 && s < .15 + (30 - i) * .028; /* upright, HOO still stands above RAY when the picture changes: it leaves first, then the list stacks up */
  for (let i = 0; i < 32; i++) { if (later(i)) continue; const y = ylast + (i - 31) * pitch; g.fillStyle = hex[i]; g.globalAlpha = smooth(.0, .35, s); const a = i ? y - gap / 2 - .5 : Math.min(0, y - gap / 2 - .5), b = i === 31 && !TALL ? H : y - gap / 2 + pitch + .5; g.fillRect(x - 4 * k, a, (RW + 8) * k, b - a); g.globalAlpha = 1;
    /* the press on the button sends a light through all of them, from the row next to it outwards */
    const L = out((s - LIGHT - .1 - rank[i] * STEP) / .32); if (L > 0) { const r = rows[i], l = r.left ? (r.left + 12) * L : 0, q = r.right ? (r.right + 12) * L : 0; g.fillRect(x - (4 + l) * k, y - gap / 2 - .5, (RW + 8 + l + q) * k, pitch + 1); } }
  g.fillStyle = DARK; for (let i = 31; i >= 0; i--) { const y = ylast + (i - 31) * pitch, r = rows[i], G = out((s - fits[i]) / .3); if (y > H || y < -pitch || later(i)) continue; if (G >= 1) { letters(r.all, x, y, k); continue; } letters(RAY, x, y, k); if (G > 0) { g.save(); g.beginPath(); g.rect(x - (r.left + 6) * k * G, y - 4, (RW + (r.left + r.right + 12) * G) * k, 100 * k + 8); g.clip(); letters(r.all, x, y, k); g.restore(); } }
  if (TALL && s < .16) for (const p of rows[31].parts) wing(p, rows[31], -1.2 * turn(s / .16));
  /* the name, then what it is */
  const u = s - .8; if (u > 0) { g.save(); g.beginPath(); g.rect(0, ny - 4, W, 100 * NK + 8); g.clip(); g.fillStyle = DARK; NAME.items.forEach((it, n) => { if (!it.d) return; const v = out((u - n * .03) / .5); g.save(); g.translate(nx + it.x * NK, ny + (1 - v) * 118 * NK); g.scale(NK, NK); g.fill(new Path2D(it.d)); g.restore(); }); g.restore(); }
  say(s, 1.15, 99, text, nx, first, px, DARK, { weight: 600, lead: 1.2 });
  /* the way in, and the ray that leaves it */
  const v = out((s - 1.75) / .45), press = smooth(3.03, 3.10, s) * (1 - smooth(3.2, 3.38, s));
  const h1 = io((s - LIGHT + .04) / .2), q1 = io((s - LIGHT - .1) / .24);
  if (h1 > 0 && q1 < 1) {
    const xa = bx + bw - 30, yb = top + (row0 + .5) * p1;
    if (!TALL) { const xb = x1 - (rows[row0].left + 12) * k1; g.fillStyle = DARK; g.fillRect(lerp(xa, xb, q1), yb - 3, lerp(xa, xb, h1) - lerp(xa, xb, q1), 6); }
    else { /* upright, the list stands above the button: out to the free side, up past the text, and in at the end of the last word */
      const ya = by + bh / 2, side = W - 62, xb = x1 + (RW + rows[row0].right + 12) * k1, R = 34, long = side - xa + (ya - yb) + side - xb - 4 * R + Math.PI * R; g.save(); g.strokeStyle = DARK; g.lineWidth = 6; g.setLineDash([Math.max(.01, (h1 - q1) * long), 1e5]); g.lineDashOffset = -q1 * long;
      g.beginPath(); g.moveTo(xa, ya); g.arcTo(side, ya, side, yb, R); g.arcTo(side, yb, xb, yb, R); g.lineTo(xb, yb); g.stroke(); g.restore(); }
  }
  if (v > 0) { g.save(); g.globalAlpha = v; g.translate(bx + bw / 2, by + bh / 2 + (1 - v) * 30); g.scale(1 - .06 * press, 1 - .06 * press); g.fillStyle = s > 3.06 ? '#2b2d33' : DARK; g.beginPath(); g.roundRect(-bw / 2, -bh / 2, bw, bh, bh / 2); g.fill(); font(TALL ? 50 : 44, 600); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Go in', 0, 3); g.textAlign = 'left'; g.restore(); }
  const h = io((s - 2.0) / .95); if (s > 1.95) hand([lerp(TALL ? .95 : .56, (bx + bw * .88) / W, h), lerp(TALL ? .72 : .97, (by + bh * .74) / H, h - .06 * Math.sin(Math.PI * h))], press, smooth(1.95, 2.2, s) * (1 - smooth(3.45, 3.75, s)));
}

/* filmed in a lower window: the ground simply goes on, and the picture melts into it */
const dab = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
function ground(im, y) {
  dab.drawImage(im, 12, im.height - 5, 4, 3, 0, 0, 1, 1); const [r, gr, b] = dab.getImageData(0, 0, 1, 1).data, c = (a) => `rgba(${r},${gr},${b},${a})`, s = Math.round(H * .11);
  const fade = g.createLinearGradient(0, y - s, 0, y); for (let i = 0; i <= 8; i++) { const u = i / 8; fade.addColorStop(u, c(+(u * u * (3 - 2 * u)).toFixed(3))); } g.fillStyle = fade; g.fillRect(0, y - s, W, s); g.fillStyle = c(1); g.fillRect(0, y - 1, W, H - y + 1);
}
/* ---- one frame */
let tallness = 1;
export async function seek(t) {
  t = clamp(t, 0, DUR - 1e-4); const c = CLIPS.findLast((q) => q.at <= t + 1e-6), f = Math.round((t - c.at) * FPS);
  g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); if (c.id === 'end') { finale(t); return; }
  if (has[c.id]) { const im = await frame(c.id, Math.min(f, has[c.id] - 1)); const up = LIFT[c.id] || 0; if (im) { tallness = Math.min(1, W * im.height / im.width / H); const h = Math.round(H * tallness); if (up) above(im, up, ROWS[c.id] || 40, h); g.drawImage(im, 0, up, W, h); if (h < H - 1) ground(im, up + h); } } else if (c.id !== 'silence') { g.fillStyle = byId[c.id]?.bg || '#222'; g.fillRect(0, 0, W, H); }
  const xray = c.id === 'flight' && t >= DROP + 4 && t < DROP + 5.88, r = byId[c.id], own = INK[c.id], ink = (typeof own === 'function' ? own(t - c.at) : own) || (c.id === 'silence' || xray || r?.ink === 'light' ? '#fff' : DARK);
  if (c.id === 'prism') {
    const x = TALL ? 65 : 361, ink = (at) => { const m = smooth(at - .04, at + .04, t), mix = (a, b) => Math.round(lerp(a, b, m)); return `rgb(${mix(255, 16)},${mix(255, 17)},${mix(255, 20)})`; }; /* each line turns dark when the colours have reached it */
    say(t, HOOK[0].at, HOOK[0].end, HOOK[0][FORM], x, TALL ? 330 : 178, TALL ? 124 : 92, ink(TALL ? 3.27 : 3.17)); say(t, HOOK[1].at, HOOK[1].end, HOOK[1][FORM], x, TALL ? 1330 : 918, TALL ? 124 : 92, ink(TALL ? 3.27 : 3.24)); strip(-1, '#fff'); return;
  }
  shade(c); roll(t, ink);
  if (LINES[c.id]) say(t, c.at - .1, c.end + .3, [LINES[c.id]], TALL ? X0 : X0 + 4, TALL ? HIGH[c.id] || 300 : Y0 + 100 * K + 64, TALL ? 62 : 50, ink, { weight: 600 });
  if (c.id !== 'silence') strip(t, ink);
  if (HANDS.has(c.id) && track[c.id]) { const T = track[c.id], a = T[Math.min(f, T.length - 1)]; let d = 0; for (let i = 0; i < 6; i++) d += T[Math.max(0, Math.min(T.length - 1, f - i))][2] / 6; hand([a[0], a[1] * tallness + (LIFT[c.id] || 0) / H], d, present(c.id, f)); }
}
window.film = { seek, READY, DUR, FPS, W, H, /* where the button is and from when, as shares of the picture: the site lays a real link over it */ button: () => { const p = ending(); return { x: p.bx / W, y: p.by / H, w: p.bw / W, h: p.bh / H, from: END + 1.9 }; }, shot: async (t, type = 'image/jpeg', quality = .95) => { await seek(t); return cv.toDataURL(type, quality).split(',')[1]; } }; /* not toBlob: a page that is not in front encodes only when the browser is idle */
if (q.has('t')) READY.then(() => seek(+q.get('t')));
/* trailer/short.js borrows these for the single rooms */
export { cv, g, W, H, K, X0, Y0, PAD, SUB, SH, DARK, RAY, rows, hex, byId, SITE, clamp, lerp, smooth, turn, out, io, font, say, letters, hand };
