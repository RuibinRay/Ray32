/*
 * One room, twelve seconds, upright. The footage is one unbroken take of the real room (trailer/shorts.mjs); this file adds
 * what is said, the word, the pointer, and the end: the 32 colours along the foot rise and become the last picture.
 */
import { cv, g, W, H, K, X0, Y0, PAD, SUB, SH, DARK, RAY, rows, hex, byId, SITE, clamp, lerp, smooth, turn, out, io, say, letters, hand } from './film.js';
import { layout } from '../src/glyphs.js';
import { SHORTS, LEN, CARD, FPS } from './shorts.mjs';

const id = new URLSearchParams(location.search).get('id'), S = SHORTS[id], room = byId[id], row = rows[room.i], UP = 150;
let track = null; const cache = new Map();
const READY = (async () => { await film.READY; const r = await fetch(`out/short/${id}.json`); if (r.ok) track = await r.json(); return true; })();
async function frame(f) { if (cache.has(f)) return cache.get(f); const p = fetch(`out/short/${id}/${String(f).padStart(5, '0')}.jpg`).then((r) => (r.ok ? r.blob() : null)).then((b) => b && createImageBitmap(b)); cache.set(f, p); if (cache.size > 16) { const k = cache.keys().next().value; cache.get(k).then((b) => b?.close()); cache.delete(k); } return p; }

/** RAY stands from the first frame on; the letters around it roll in a moment later. */
function word(t, ink) {
  g.fillStyle = ink; const gone = (n) => (S.word ? 1.2 * clamp((t - S.word - n * .03) / .34) ** 3 : 0);
  RAY.forEach((l, n) => { const y = gone(n); if (y > 1.19) return; g.save(); if (y) { g.beginPath(); g.rect(0, Y0 - 3, W, 100 * K + 6); g.clip(); } letters([l], X0, Y0 + y * 100 * K, K); g.restore(); }); const q = Math.min(SUB * K, (W - PAD * 2) / Math.max(row.left, row.right, 1)), h = 100 * q;
  for (const p of row.parts) { const y = 1.2 * (1 - turn((t - .30 - p.n * .022) / .42)) + gone(p.n); if (y > 1.19) continue; const y0 = p.before ? Y0 - 20 - h : Y0 + 100 * K + 20; g.save(); g.beginPath(); g.rect(0, y0 - 3, W, h + 6); g.clip(); g.translate(X0 + (p.before ? p.x + row.left : p.x - (rowRay())) * q, y0 + y * h); g.scale(q, q); g.fill(p.p); g.restore(); }
}
const rowRay = () => layout('RAY').width;

/** The spectrum: a strip along the foot, and at the end the whole picture. */
function spectrum(t, ink) {
  const w = W / 32, s = t - CARD;
  for (let i = 0; i < 32; i++) { const d = Math.abs(i - room.i) * .016, u = s < 0 ? 0 : io((s + .18 - d) / .62), h = lerp(SH, H, u); g.fillStyle = hex[i]; g.fillRect(Math.floor(i * w), H - h, Math.ceil(w) + 1, h); }
  const a = 1 - smooth(-.18, .05, s); if (a > 0) { g.globalAlpha = a; g.fillStyle = 'rgba(16,17,20,.78)'; for (let i = 0; i < 32; i++) g.fillRect(Math.round((i + .5) * w - 1.5), H - SH, 3, SH); const x = (room.i + .5) * w, y = H - SH - 2; g.fillStyle = ink; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 11, y - 13); g.lineTo(x + 11, y - 13); g.fill(); g.globalAlpha = 1; }
}
function card(t) {
  const s = t - CARD - .34; if (s <= 0) return; const l = layout('RAY[32]'), k = 900 / l.width, x = 90, y = 700; g.fillStyle = DARK;
  g.save(); g.beginPath(); g.rect(0, y - 4, W, 100 * k + 8); g.clip(); l.items.forEach((it, n) => { if (!it.d) return; const v = out((s - n * .022) / .42); g.save(); g.translate(x + it.x * k, y + (1 - v) * 118 * k); g.scale(k, k); g.fill(new Path2D(it.d)); g.restore(); }); g.restore();
  say(t, CARD + .55, 99, SITE ? ['32 rooms like this one.', 'Made by Ray and AI.', SITE] : ['32 rooms like this one.', 'Made by Ray and AI.'], x, y + 100 * k + 112, 66, DARK, { weight: 600, lead: 1.24 });
}

async function seek(t) {
  t = clamp(t, 0, LEN - 1e-4); const f = Math.round(t * FPS); g.globalAlpha = 1; g.fillStyle = room.bg; g.fillRect(0, 0, W, H);
  const n = track?.length || 0, im = n ? await frame(Math.min(f, n - 1)) : null, tall = im ? W * im.height / im.width / H : 1; const D = S.down || 0; if (im) { if (D) g.drawImage(im, 0, 0, im.width, 1, 0, 0, W, D + 1); g.drawImage(im, 0, D, W, Math.round(H * tall)); }
  const at = typeof S.ink === 'function' ? S.ink(t) : S.ink || (room.ink === 'light' ? '#fff' : DARK);
  if (S.shade) { const l = g.createLinearGradient(0, 0, 0, 760); [[0, 1], [.45, .8], [1, 0]].forEach(([p, a]) => l.addColorStop(p, `rgba(${S.shade},${(a * (S.dim ?? .7)).toFixed(3)})`)); g.fillStyle = l; g.fillRect(0, 0, W, 760); }
  g.save(); g.translate(0, -UP); word(t, at); g.restore();
  say(t, 0, CARD + .1, S.say, X0, 330, S.px || 112, at, { weight: 700, lead: 1.06 }); if (S.then) say(t, S.then[0], CARD + .1, [S.then[1]], X0, 330 + (S.px || 112) * 1.06 * S.say.length, 62, at, { weight: 600 });
  if (S.hand !== false && track && t < CARD) { const a = track[Math.min(f, n - 1)]; if (a) { let d = 0; for (let i = 0; i < 6; i++) d += track[Math.max(0, Math.min(n - 1, f - i))][2] / 6; hand([a[0], a[1] * tall + D / H], d); } }
  spectrum(t, at); card(t);
}
window.film = { seek, READY, DUR: LEN, FPS, W, H, shot: async (t, type = 'image/jpeg', quality = .95) => { await seek(t); const b = await new Promise((r) => cv.toBlob(r, type, quality)); const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); } };
const q = new URLSearchParams(location.search); if (q.has('t')) READY.then(() => seek(+q.get('t')));
