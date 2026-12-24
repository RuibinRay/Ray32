/*
 * The picture of the second film, a function of time: seek(t) always draws the same frame at t. The plan is in trailer/address.mjs.
 * Two things never leave the screen: the address of the page you are looking at, and one sentence about it.
 */
import { ROOMS } from '../src/data.js';
import { roomHex } from '../src/engine/math.js';
import { layout } from '../src/glyphs.js';
import { CUTS, DUR, FPS, HUSH, DROP, CREDIT, PRESS, PATH, WIPE, KEY, GRID } from './address.mjs';
const FORM = new URLSearchParams(location.search).get('f') === 'tall' ? 'tall' : 'wide', TALL = FORM === 'tall', W = TALL ? 1080 : 1920, H = TALL ? 1920 : 1080;
const cv = document.getElementById('c'), g = cv.getContext('2d', { alpha: false }); cv.width = W; cv.height = H;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k, out = (u) => 1 - (1 - clamp(u)) ** 4, io = (u) => { u = clamp(u); return u < .5 ? 8 * u ** 4 : 1 - 8 * (1 - u) ** 4; }, smooth = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const DARK = '#101114', FONT = '"Schibsted Grotesk", sans-serif', G = GRID[FORM], TW = G.w / G.cols, TH = TW * .625, INDEX = Object.fromEntries(ROOMS.map((r, i) => [r.id, i])), HOME = INDEX['cathode-ray'], hex = ROOMS.map((_, i) => roomHex(i));
const A = layout('A').items[0], TRI = new Path2D(A.d), HANDS = new Set(['x-ray', 'raymarch', 'rayleigh']);
let SITE = ''; const track = {};
export const READY = (async () => { SITE = (await (await fetch('../tools/site.json')).json()).url.replace(/^https?:\/\//, '').replace(/\/$/, ''); await Promise.all([600, 700].map((w) => document.fonts.load(`${w} 60px ${FONT}`, 'This is a web page'))); await Promise.all([...HANDS].map(async (id) => { track[id] = await (await fetch(`out/address/${FORM}/${id}.json`)).json(); })); return true; })();
const cache = new Map();
function pic(url) { if (cache.has(url)) return cache.get(url); const p = fetch(url).then((r) => { if (!r.ok) throw new Error('missing ' + url); return r.blob(); }).then((b) => createImageBitmap(b)); cache.set(url, p); if (cache.size > 12) { const k = cache.keys().next().value; cache.get(k).then((b) => b.close(), () => {}); cache.delete(k); } return p; }
const no = (n) => String(n).padStart(5, '0') + '.jpg';
const cover = (im, x, y, w, h) => { const k = Math.max(w / im.width, h / im.height), sw = w / k, sh = h / k; g.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, x, y, w, h); };

/* ---- the address. Everything before the room stays, the room's part turns over with the cut */
const bar = { x: TALL ? 60 : 96, y: TALL ? 146 : 52, h: TALL ? 94 : 88, px: TALL ? 41 : 44 };
const type = (px, w) => { g.font = `${w} ${px}px ${FONT}`; g.letterSpacing = `${(-px * (px > 70 ? .028 : .008)).toFixed(2)}px`; g.textBaseline = 'alphabetic'; };
const wide = (s, px, w = 600) => { type(px, w); return g.measureText(s).width; };
function box(x, y, w, h, r) { g.save(); g.shadowColor = 'rgba(0,0,0,.28)'; g.shadowBlur = 30; g.shadowOffsetY = 8; g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); g.restore(); }
function address(t, n) {
  const c = CUTS[n], big = io((t - CREDIT) / .6), px = lerp(bar.px, TALL ? 62 : 62, big), h = lerp(bar.h, TALL ? 118 : 112, big), pad = h * .36, icon = px * .82, press = smooth(PRESS - .06, PRESS, t) * (1 - smooth(PRESS + .1, PRESS + .3, t));
  let part = `/rooms/${c.id}`, before = n ? `/rooms/${CUTS[n - 1].id}` : part; if (c.id === 'cathode-ray') part = PATH.slice(0, Math.max(0, PATH.length - Math.max(0, Math.floor((t - WIPE) / KEY) + 1)));
  const quick = Math.min(.22, (c.end - c.at) * .7), u = n ? out((t - c.at) / quick) : 1, base = wide(SITE, px), caret = c.id === 'cathode-ray' && t < DROP + .5 && t > HUSH + .2, w = pad * 2 + icon + px * .42 + base + lerp(wide(before, px), wide(part, px), c.id === 'cathode-ray' && t > WIPE ? 1 : u);
  const x = lerp(bar.x, TALL ? (W - w) / 2 : bar.x, big), y = bar.y - (TALL ? 12 : 6) * big; g.save(); g.translate(x + w / 2, y + h / 2); g.scale(1 - .035 * press, 1 - .035 * press); g.translate(-x - w / 2, -y - h / 2); box(x, y, w, h, h / 2); if (press > 0) { g.fillStyle = `rgba(16,17,20,${.12 * press})`; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill(); }
  const k = icon / 100, by = y + h / 2 + px * .345, tx = x + pad + icon + px * .42; g.save(); g.translate(x + pad + (icon - A.w * k) / 2, y + (h - icon) / 2); g.scale(k, k); g.fillStyle = part ? hex[INDEX[c.id]] : DARK; g.fill(TRI); g.restore();
  g.beginPath(); g.rect(x, by - px, w, px * 1.36); g.clip(); g.fillStyle = DARK; type(px, 600); g.fillText(SITE, tx, by); if (u < 1) g.fillText(before, tx + base, by - u * px * 1.35); g.fillText(part, tx + base, by + (1 - u) * px * 1.35);
  if (caret && ((t - HUSH) % .5 < .3 || t > WIPE - .1 && t < WIPE + PATH.length * KEY)) g.fillRect(tx + base + wide(part, px) + px * .06, by - px * .82, px * .07, px * 1.05);
  g.restore(); return { x, y, w, h };
}
/* ---- the sentence: dark on a white block, so that it can be read on every picture */
function block(text, x, y, px, u) { const w = wide(text, px, 700), p = px * .30, h = px * 1.26; g.save(); g.beginPath(); g.rect(x - 40, y - 40, w + p * 2 + 80, h + 80); g.clip(); g.translate(0, 0); const s = lerp(.86, 1, u); g.globalAlpha = clamp(u * 3); g.translate(x, y + h); g.scale(s, s); g.translate(-x, -y - h); box(x, y, w + p * 2, h, px * .22); g.fillStyle = DARK; type(px, 700); g.fillText(text, x + p, y + px * .94); g.restore(); return w + p * 2; }
function sentence(t, n) {
  const c = CUTS[n], px = TALL ? 136 : 116, x = TALL ? 60 : 96, low = TALL ? 1560 : 1012, s = t - c.at, h = px * 1.26 + 10;
  if (c.id !== 'cathode-ray') { const pop = n ? out((s + .02) / Math.min(.20, (c.end - c.at) * .6)) : 1; if (TALL) c.say.forEach((l, i) => block(l, x, low - (c.say.length - i) * h, px, pop)); else block(c.say.join(' '), x, low - h, px, pop); return; }
  const q = TALL ? 104 : 100, hq = q * 1.26 + 10, y = TALL ? 1512 : 850, a = c.say, gone = smooth(CREDIT - .2, CREDIT, t); /* here the block stands where it can stay under the wall */
  if (gone < 1) { g.globalAlpha = 1; const f = 1 - gone; if (s > .1) { const w = block(a[0], x, y, q, out((s - .1) / .2) * f); if (t > DROP) block(a[1], TALL ? x : x + w + 12, TALL ? y + hq : y, q, out((t - DROP) / .2) * f); } }
  if (t > CREDIT) { const v = TALL ? 92 : 100, L = ['Ray had the idea.', 'AI wrote the code.']; let xx = x; L.forEach((l, i) => { const u = out((t - CREDIT - i * .5) / .24); const w = wide(l, v, 700) + v * .6; if (u > 0) block(l, TALL ? x : xx, TALL ? y + i * (v * 1.26 + 10) : y, v, u); xx += w + 14; }); }
}
/* ---- one room becomes one of thirty-two: the camera goes back until the wall fits */
function wall(t, crt, all) {
  const s = t - DROP, e = io((s + .12) / 1.5), big = Math.max(W / TW, H / TH) * 1.002, z = Math.exp(lerp(Math.log(big), 0, e)), hx = (HOME % G.cols + (TALL ? .635 : .5)) * TW /* upright, the flower stands in the middle and not the monitor */, hy = (Math.floor(HOME / G.cols) + .5) * TH, k = (z - 1) / (big - 1); /* the point under the room's middle stays on its straight way */
  const ox = lerp(G.x, W / 2 - hx * big, k), oy = lerp(G.y, H / 2 - hy * big, k), gap = 3; g.fillStyle = DARK; g.fillRect(0, 0, W, H); const iw = all ? all.width / G.cols : 0, ih = all ? all.height / G.rows : 0;
  for (let i = 0; i < 32; i++) { const cx = i % G.cols, cy = Math.floor(i / G.cols), x = ox + cx * TW * z, y = oy + cy * TH * z, w = TW * z, h = TH * z, q = gap * (1 - clamp(k * 1.0)); if (x > W || y > H || x + w < 0 || y + h < 0) continue;
    if (i === HOME) cover(crt, x + q, y + q, w - q * 2, h - q * 2); else if (all) g.drawImage(all, cx * iw + 1, cy * ih + 1, iw - 2, ih - 2, x + q, y + q, w - q * 2, h - q * 2);
    const from = TALL ? cy * 1.0 + Math.abs(cx - 1.5) * .3 : cy * 1.1 + cx * .42, d = t - PRESS - .05 - from * .06; if (d > 0) { const a = d < .10 ? d / .10 : 1 - smooth(.18, .75, d); if (a > 0) { g.globalAlpha = .92 * a; g.fillStyle = hex[i]; g.fillRect(x + q, y + q, w - q * 2, h - q * 2); g.globalAlpha = 1; } } }
}
/* ---- the pointer: an arrow on a desktop, a fingertip on a phone */
const ARROW = new Path2D('M0 0 L0 25.5 L6 20 L10.2 29.6 L14.6 27.7 L10.5 18.4 L18.6 18.2 Z');
function hand(x, y, down, on = 1) { if (on <= 0) return; g.save(); g.globalAlpha = on; g.translate(x, y);
  if (TALL) { g.beginPath(); g.arc(0, 0, lerp(46, 37, down), 0, 7); g.fillStyle = `rgba(255,255,255,${lerp(.42, .62, down)})`; g.fill(); g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,.95)'; g.stroke(); g.beginPath(); g.arc(0, 0, lerp(50, 41, down), 0, 7); g.lineWidth = 3; g.strokeStyle = 'rgba(16,17,20,.45)'; g.stroke(); }
  else { const k = lerp(2.2, 1.9, down); g.scale(k, k); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 9; g.shadowOffsetY = 4; g.fillStyle = DARK; g.fill(ARROW); g.shadowColor = 'transparent'; g.lineWidth = 2.1; g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.stroke(ARROW); } g.restore(); }

export async function seek(t) {
  t = clamp(t, 0, DUR - 1e-4); const n = CUTS.findLastIndex((c) => c.at <= t + 1e-6), c = CUTS[n], f = Math.round((t - c.at) * FPS); g.globalAlpha = 1;
  if (c.id === 'cathode-ray') { const crt = await pic(`out/address/wide/cathode-ray/${no(Math.min(f, 604))}`); if (t < DROP - .12) wall(DROP - .12, crt, null); else wall(t, crt, await pic(`out/address/wall-${FORM}/${no(1 + clamp(Math.floor((t - DROP + .12) * 30), 0, 245))}`)); }
  else { const im = await pic(c.own ? `out/address/${FORM}/${c.id}/${no(f)}` : `out/${FORM}/${c.id}/${no(c.skip + f)}`), h = W * im.height / im.width; if (h < H - 2) { /* filmed in a lower window: its last rows go on below */ g.drawImage(im, 0, im.height - 3, im.width, 2, 0, h - 1, W, H - h + 1); g.drawImage(im, 0, 0, W, h); } else cover(im, 0, 0, W, H); }
  sentence(t, n); const b = address(t, n);
  if (track[c.id]) { const T = track[c.id], a = T[Math.min(f, T.length - 1)]; let d = 0; for (let i = 0; i < 6; i++) d += T[clamp(f - i, 0, T.length - 1)][2] / 6; hand(a[0] * W, a[1] * H, d); }
  if (t > PRESS - 1.1) { const u = io((t - PRESS + 1.05) / .9), press = smooth(PRESS - .07, PRESS, t) * (1 - smooth(PRESS + .1, PRESS + .3, t)); hand(lerp(W * .86, b.x + b.w * .80, u), lerp(H * .80, b.y + b.h * .62, u), press, smooth(PRESS - 1.1, PRESS - .9, t) * (1 - smooth(PRESS + .55, PRESS + .8, t))); }
}
window.film = { seek, READY, DUR, FPS, W, H, shot: async (t) => { await seek(t); return cv.toDataURL('image/jpeg', .95).split(',')[1]; } };
const at = new URLSearchParams(location.search).get('t'); if (at) READY.then(() => seek(+at));
