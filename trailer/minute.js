/*
 * The picture of the long cut, a function of time: seek(t) always draws the same frame at t. The plan is in trailer/minute.mjs, the wall at the end in minute-wall.js.
 * Three things never leave: the address of the page you are looking at, the pointer, and one white block with the sentence.
 * Everything is laid out for 1920 x 1080 and drawn at 2560 x 1440.
 */
import { ROOMS } from '../src/data.js';
import { roomHex } from '../src/engine/math.js';
import { layout } from '../src/glyphs.js';
import { CUTS, SAY, DUR, FPS, HUSH, DROP, FORM, LAND, OPEN, PRESS, PATH, WIPE, KEY, BARS, DOWN, Q, pointer, scrolled } from './minute.mjs';
import { makeWall } from './minute-wall.js';
const ASK = new URLSearchParams(location.search), q = ASK.get('q') || 'full', W = q === 'full' ? 2560 : 1280, H = W * 9 / 16, U = W / 1920, TF = Q[q].fps;
const cv = document.getElementById('c'), g = cv.getContext('2d', { alpha: false }); cv.width = W; cv.height = H; g.imageSmoothingQuality = 'high';
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k, out = (u) => 1 - (1 - clamp(u)) ** 4, io = (u) => { u = clamp(u); return u < .5 ? 8 * u ** 4 : 1 - 8 * (1 - u) ** 4; }, smooth = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const DARK = '#101114', FONT = '"Schibsted Grotesk", sans-serif', INDEX = Object.fromEntries(ROOMS.map((r, i) => [r.id, i])), HERO = INDEX.pray, hex = ROOMS.map((_, i) => roomHex(i)), A = layout('A').items[0], TRI = new Path2D(A.d);
let SITE = '', wall = null;
export const READY = (async () => { SITE = (await (await fetch('../tools/site.json')).json()).url.replace(/^https?:\/\//, '').replace(/\/$/, ''); await Promise.all([600, 700].map((w) => document.fonts.load(`${w} 60px ${FONT}`, 'This is a web page'))); return true; })();
const cache = new Map();
function pic(url) { if (cache.has(url)) return cache.get(url); const p = fetch(url).then((r) => { if (!r.ok) throw new Error('missing ' + url); return r.blob(); }).then((b) => createImageBitmap(b)); cache.set(url, p); if (cache.size > 8) { const k = cache.keys().next().value; cache.get(k).then((b) => b.close(), () => {}); cache.delete(k); } return p; }
const no = (n) => String(n).padStart(5, '0') + '.jpg', still = (id, s) => pic(`out/minute/${q}/${id}/${no(Math.max(0, Math.floor(s * TF + 1e-6)))}`);
const type = (px, w) => { g.font = `${w} ${px}px ${FONT}`; g.letterSpacing = `${(-px * (px > 70 ? .028 : .008)).toFixed(2)}px`; g.textBaseline = 'alphabetic'; }, wide = (s, px, w = 600) => { type(px, w); return g.measureText(s).width; };
function box(x, y, w, h, r) { g.save(); g.shadowColor = 'rgba(0,0,0,.30)'; g.shadowBlur = 30 * U; g.shadowOffsetY = 8 * U; g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); g.restore(); }

/* ---- the address. Everything before the room stays, the room's part turns over with the cut. At the end it comes down under the word, and the last command stands beside it */
const CALL = { say: 'Open it.', px: 84, pad: 44, gap: 26 };
function address(t, n) {
  const c = CUTS[n], big = io((t - LAND + 1.1) / 1.1), px = lerp(48, 72, big), h = lerp(96, 136, big), pad = h * .36, icon = px * .82, press = smooth(PRESS - .06, PRESS, t) * (1 - smooth(PRESS + .1, PRESS + .32, t));
  let part = `/rooms/${c.id}`, before = n ? `/rooms/${CUTS[n - 1].id}` : part; if (c.id === 'pray') part = PATH.slice(0, Math.max(0, PATH.length - Math.max(0, Math.floor((t - WIPE) / KEY + 1e-6) + 1)));
  const quick = Math.min(.22, (c.end - c.at) * .7), u = n ? out((t - c.at) / quick) : 1, base = wide(SITE, px), typing = t > WIPE - .5 && t < DROP + .4, w = pad * 2 + icon + px * .42 + base + lerp(wide(before, px), wide(part, px), c.id === 'pray' && t > WIPE - .1 ? 1 : u);
  const go = out((t - OPEN) / .34), cw = go > 0 ? wide(CALL.say, CALL.px, 700) + CALL.pad * 2 : 0; if (go > 0) { const X = (1920 - w - cw - CALL.gap) / 2, Y = 806 + (1 - go) * 300; box(X, Y, cw, h, 30); g.fillStyle = DARK; type(CALL.px, 700); g.fillText(CALL.say, X + CALL.pad, Y + h / 2 + CALL.px * .345); }
  const x = lerp(96, (1920 - w) / 2 + go * (cw + CALL.gap) / 2, big), y = lerp(48, 806, big); g.save(); g.translate(x + w / 2, y + h / 2); g.scale(1 - .035 * press, 1 - .035 * press); g.translate(-x - w / 2, -y - h / 2); box(x, y, w, h, h / 2); if (press > 0) { g.fillStyle = `rgba(16,17,20,${.12 * press})`; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill(); }
  const k = icon / 100, by = y + h / 2 + px * .345, tx = x + pad + icon + px * .42; g.save(); g.translate(x + pad + (icon - A.w * k) / 2, y + (h - icon) / 2); g.scale(k, k); g.fillStyle = part ? hex[INDEX[c.id]] : DARK; g.fill(TRI); g.restore();
  g.beginPath(); g.rect(x, by - px, w, px * 1.36); g.clip(); g.fillStyle = DARK; type(px, 600); g.fillText(SITE, tx, by); if (u < 1) g.fillText(before, tx + base, by - u * px * 1.35); g.fillText(part, tx + base, by + (1 - u) * px * 1.35);
  if (typing && ((t - WIPE + .5) % .5 < .3 || t > WIPE - .05 && t < WIPE + PATH.length * KEY)) g.fillRect(tx + base + wide(part, px) + px * .06, by - px * .82, px * .07, px * 1.05); g.restore();
}

/* ---- the sentence. "it" has one place, the words around it turn over; a line without it is centred */
const TXT = 128, TOP = 846, TALL = 162, PAD = 40, IT = 1060, IN = Math.round(TXT * .97), measure = (a) => { const w = (s) => s ? wide(s, TXT, 700) : 0; if (a.line) return { line: a.line, L: 960 - w(a.line) / 2, R: 960 + w(a.line) / 2 }; const l = w(a.l + ' '), i = w('it'), r = w(a.r), x = a.r.length > 3 ? 960 - (l + i + r) / 2 + l : IT; return { l, r, x, i, L: x - l, R: x + i + r, a }; };
const LINES = SAY;
function sentence(t) {
  let n = LINES.findLastIndex((s) => s.at <= t + 1e-6), gone = 0, off = 0; if (t > FORM + .3) return; if (LINES[n].line === '') { const s = t - LINES[n].at; if (LINES[n].at === HUSH) gone = s; else off = smooth(0, .30, s) ** 1.5; n--; if (gone > .16) return; } const a = LINES[n], b = LINES[n - 1], till = LINES[n + 1]?.at ?? FORM;
  const u = n ? out((t - a.at) / Math.min(.26, (till - a.at) * .6)) : 1, A1 = measure(a), B1 = n && b.line !== '' ? measure(b) : A1, L = lerp(B1.L, A1.L, u) - PAD, R = lerp(B1.R, A1.R, u) + PAD;
  /* it sinks away before the silence, comes back when the wall has been seen, and goes before the word */
  const fresh = b?.line === ''; if (fresh) off = Math.max(off, 1 - out((t - a.at) / .3)); if (t > FORM - .05) off = smooth(FORM - .05, FORM + .25, t) ** 1.5; if (off >= 1) return;
  g.save(); g.translate(0, off * 270); if (gone) { /* it is switched off together with the tube */ g.translate(960, TOP + TALL / 2); g.scale(1 - io((gone - .09) / .07) * .98, Math.max(.03, 1 - io(gone / .1))); g.translate(-960, -TOP - TALL / 2); } box(fresh ? A1.L - PAD : L, TOP, fresh ? A1.R - A1.L + PAD * 2 : R - L, TALL, 30); g.beginPath(); g.roundRect(fresh ? A1.L - PAD : L, TOP, fresh ? A1.R - A1.L + PAD * 2 : R - L, TALL, 30); g.clip(); g.fillStyle = DARK; type(TXT, 700); const y = TOP + IN, go = TXT * 1.32, up = y - u * go, dn = y + (1 - u) * go;
  if (fresh) { if (a.line) g.fillText(a.line, A1.L, y); else { g.fillText(a.l, A1.L, y); g.fillText('it', A1.x, y); g.fillText(a.r, A1.x + A1.i, y); } g.restore(); return; }
  if (A1.a && B1.a) { const x = lerp(B1.x, A1.x, u); g.fillText('it', x, y); if (u < 1) g.fillText(b.l, x - B1.l, up); g.fillText(a.l, x - A1.l, dn); if (a.r === b.r) g.fillText(a.r, x + A1.i, y); else { if (u < 1) g.fillText(b.r, x + B1.i, up); g.fillText(a.r, x + A1.i, dn); } }
  else { const put = (m, s, yy) => m.line ? g.fillText(m.line, m.L, yy) : (g.fillText(s.l, m.L, yy), g.fillText('it', m.x, yy), g.fillText(s.r, m.x + m.i, yy)); if (u < 1) put(B1, b, up); put(A1, a, dn); }
  g.restore();
}

/* ---- the pointer */
const ARROW = new Path2D('M0 0 L0 25.5 L6 20 L10.2 29.6 L14.6 27.7 L10.5 18.4 L18.6 18.2 Z');
function hand(t) {
  const [x, y] = pointer(t); let d = 0; for (let i = 0; i < 6; i++) d += pointer(t - i / 60)[2] / 6; g.save(); g.translate(x * 1920, y * 1080);
  /* a press leaves a ring */
  for (let i = 0; i < 24; i++) { const s = t - i / 60; if (pointer(s)[2] && !pointer(s - 1 / 60)[2]) { const a = i / 24; g.save(); if (pointer(t)[2]) { /* still held: the ring stays with the arrow */ } g.globalAlpha = (1 - a) ** 1.5 * .95; g.lineWidth = 5 * (1 - a) + 1; g.strokeStyle = '#fff'; g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 6 * U; g.beginPath(); g.arc(0, 0, 14 + 54 * out(a), 0, 7); g.stroke(); g.restore(); break; } }
  const k = lerp(2.7, 2.3, d); g.scale(k, k); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 10 * U; g.shadowOffsetY = 4 * U; g.fillStyle = DARK; g.fill(ARROW); g.shadowColor = 'transparent'; g.lineWidth = 2.1; g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.stroke(ARROW); g.restore();
}
/* ---- FORAY's scroll bar, in the hand of the pointer */
function scrollbar(s) { const on = smooth(0, .18, s) * (1 - smooth(4.74, 4.94, s)), x = BARS.x * 1920, y = lerp(BARS.y0, BARS.y1, scrolled(s)) * 1080, held = smooth(.32, .44, s) * (1 - smooth(4.6, 4.7, s)), w = lerp(14, 20, held); g.save(); g.globalAlpha = on; g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.roundRect(x - 13, 24, 26, 1032, 13); g.fill(); g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 8 * U; g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x - w / 2, y - 76, w, 152, w / 2); g.fill(); g.restore(); }

/* ---- the tube goes out, and its last dot is the flame of a lantern */
const FLAME = [.5, .60];
async function dark(s) {
  const last = await still('cathode-ray', .5 - 1 / FPS), a = io(s / .11), b = io((s - .10) / .13), h = lerp(H, 5 * U, a), w = lerp(W, 12 * U, b), cx = lerp(W / 2, FLAME[0] * W, b), cy = lerp(H / 2, FLAME[1] * H, Math.max(a * .4, b)); g.fillStyle = '#04050a'; g.fillRect(0, 0, W, H);
  const lit = smooth(.42, 1.0, s); if (lit > 0) { const im = await still('pray', s), r = lerp(20, 1500, lit ** 1.7) * U; g.drawImage(im, 0, 0, W, H); const v = g.createRadialGradient(FLAME[0] * W, FLAME[1] * H, r * .25, FLAME[0] * W, FLAME[1] * H, r); v.addColorStop(0, 'rgba(4,5,10,0)'); v.addColorStop(1, `rgba(4,5,10,${1 - smooth(.75, 1.0, s)})`); g.fillStyle = v; g.fillRect(0, 0, W, H); }
  if (s < .24) { g.drawImage(last, cx - w / 2, cy - h / 2, w, h); g.globalAlpha = Math.max(a * .55, b); g.fillStyle = '#eafcff'; g.fillRect(cx - w / 2, cy - h / 2, w, h); g.globalAlpha = 1; }
  const glow = smooth(.02, .12, s) * (1 - smooth(.45, .9, s)); if (glow > 0) { g.globalCompositeOperation = 'lighter'; const R = lerp(150, 60, smooth(.2, .5, s)) * U, warm = smooth(.2, .5, s), v = g.createRadialGradient(cx, cy, 0, cx, cy, R); v.addColorStop(0, `rgba(${lerp(210, 255, warm)},${lerp(250, 226, warm)},${lerp(255, 176, warm)},${glow})`); v.addColorStop(.12, `rgba(${lerp(140, 255, warm)},${lerp(220, 176, warm)},${lerp(255, 90, warm)},${.6 * glow})`); v.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = v; g.fillRect(cx - R, cy - R, R * 2, R * 2); g.globalCompositeOperation = 'source-over'; }
}

/* the first or last row of a page, softened, so that it goes on as a plain surface and not as streaks */
const row = Object.assign(document.createElement('canvas'), { width: 40, height: 1 }), rg = row.getContext('2d', { willReadFrequently: true }); rg.imageSmoothingQuality = 'high';
const edge = (im, y, X, Y, w, h) => { rg.drawImage(im, 0, y, im.width, 1, 0, 0, 40, 1); g.drawImage(row, 0, 0, 40, 1, X, Y, w, h); };
/* below the last row a shadow does not run on for ever: it fades into the mean colour of the floor */
const floor = (Y, h) => { const d = rg.getImageData(0, 0, 40, 1).data, m = [0, 1, 2].map((k) => { let s = 0; for (let i = k; i < d.length; i += 4) s += d[i]; return Math.round(s / 40); }).join(), v = g.createLinearGradient(0, Y, 0, Y + h); v.addColorStop(0, `rgba(${m},0)`); v.addColorStop(.6, `rgba(${m},1)`); g.fillStyle = v; g.fillRect(0, Y, W, H - Y); };
export async function seek(t) {
  t = clamp(t, 0, DUR - 1e-4); const n = CUTS.findLastIndex((c) => c.at <= t + 1e-6), c = CUTS[n], s = t - c.at; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  if (t >= DROP - .1) { wall ||= makeWall(W, H, hex); const all = await pic(`out/minute/wall/${no(1 + Math.floor((t - DROP + .1) * 30 + 1e-6))}`), mix = 1 - smooth(DROP + 1.7, DROP + 2.6, t), take = mix > 0 ? await still('pray', Math.min(t, DROP + 2.9) - HUSH) : null; wall.draw(t, HERO, all, take, mix); g.drawImage(wall.cv, 0, 0); }
  else if (c.id === 'pray' && s < 1.02) await dark(s);
  else { /* a small settling on every cut of the beat, around the pointer, so that the eye stays where it is */
    const im = await still(c.id, s), ih = Math.round(W * im.height / im.width), k = c.it && c.id !== 'pray' ? 1 + .05 * (1 - out(s / Math.min(.26, (c.end - c.at) * .9))) : 1, [x, y] = pointer(t); const down = Math.round((DOWN[c.id] || 0) * H), X = x * W * (1 - k), Y = y * H * (1 - k) + down * k; /* a lower page: its wall and its floor go on */ if (down) edge(im, 0, X, Y - down * k - 1, W * k, down * k + 2); if (ih + down < H - 1) { edge(im, im.height - 1, X, Y + ih * k - 1, W * k, (H - ih - down) * k + 2); if (H - ih - down > 20 * U) floor(Y + ih * k - 1, (H - ih - down) * k); } g.drawImage(im, X, Y, W * k, ih * k); }
  g.setTransform(U, 0, 0, U, 0, 0); if (c.id === 'foray') scrollbar(s); sentence(t); address(t, n); hand(t);
}
/* ---- for the renderer: pictures one by one, or a stretch straight into the graphics card's encoder */
async function encode(from, to, rate, send) {
  let bad = null, parts = [], size = 0; const flush = async () => { if (!parts.length) return; const u = new Uint8Array(size); let o = 0; for (const p of parts) { u.set(p, o); o += p.length; } parts = []; size = 0; let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); await send(btoa(s)); };
  const enc = new VideoEncoder({ output: (k) => { const u = new Uint8Array(k.byteLength); k.copyTo(u); parts.push(u); size += u.length; }, error: (e) => { bad = e; } }); enc.configure({ codec: 'avc1.640034', width: W, height: H, framerate: FPS, bitrate: rate, hardwareAcceleration: 'prefer-hardware', avc: { format: 'annexb' }, latencyMode: 'quality' });
  for (let f = from; f < to; f++) { await seek(f / FPS); const v = new VideoFrame(cv, { timestamp: Math.round((f - from) * 1e6 / FPS), duration: Math.round(1e6 / FPS) }); enc.encode(v, { keyFrame: (f - from) % 60 === 0 }); v.close(); if (bad) throw bad; while (enc.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 1)); if (size > 6e6) await flush(); } await enc.flush(); await flush(); if (bad) throw bad;
}
window.film = { seek, encode, READY, DUR, FPS, W, H, shot: async (t) => { await seek(t); return cv.toDataURL('image/jpeg', .92).split(',')[1]; } };
const at = ASK.get('t'); if (at) READY.then(() => seek(+at));
