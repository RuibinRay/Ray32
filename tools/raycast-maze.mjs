/*
 * The plan of RAYCAST: a hedge maze cut out of the letters R A Y.
 *   node tools/raycast-maze.mjs            writes assets/raycast/maze.json and assets/raycast/ground.png
 *   node tools/raycast-maze.mjs --look     only a picture of the plan in the temp folder
 * Every hedge follows the outline of its letter at a fixed distance, so from above the maze still reads as the name.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { GLYPHS, layout } from '../src/glyphs.js';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), LOOK = process.argv.includes('--look');

/* ------------------------------------------------ the letters, in metres, y down */
const K = 0.26, PAD = 3, PX = 14;
const flat = (d) => { const t = d.match(/[MLHVAZ]|-?[\d.]+/g), out = []; let i = 0, c = '', x = 0, y = 0;
  const arc = (x0, y0, rx, ry, big, sw, x1, y1) => { const px = (x0 - x1) / 2, py = (y0 - y1) / 2, k = px * px / rx / rx + py * py / ry / ry; if (k > 1) { rx *= Math.sqrt(k); ry *= Math.sqrt(k); } const q = Math.sqrt(Math.max(0, (rx * ry) ** 2 - (rx * py) ** 2 - (ry * px) ** 2) / ((rx * py) ** 2 + (ry * px) ** 2)) * (big === sw ? -1 : 1), cx = q * rx * py / ry, cy = -q * ry * px / rx, a0 = Math.atan2((py - cy) / ry, (px - cx) / rx); let da = Math.atan2((-py - cy) / ry, (-px - cx) / rx) - a0; if (sw && da < 0) da += 2 * Math.PI; if (!sw && da > 0) da -= 2 * Math.PI; for (let j = 1; j <= 48; j++) { const a = a0 + da * j / 48; out.push([cx + (x0 + x1) / 2 + rx * Math.cos(a), cy + (y0 + y1) / 2 + ry * Math.sin(a)]); } };
  while (i < t.length) { if (/[A-Z]/.test(t[i])) c = t[i++]; if (c === 'Z') continue; if (c === 'M' || c === 'L') { x = +t[i++]; y = +t[i++]; out.push([x, y]); c = 'L'; } else if (c === 'H') { x = +t[i++]; out.push([x, y]); } else if (c === 'V') { y = +t[i++]; out.push([x, y]); } else if (c === 'A') { const a = t.slice(i, i + 7).map(Number); i += 7; arc(x, y, a[0], a[1], a[3], a[4], a[5], a[6]); x = a[5]; y = a[6]; } }
  return out; };
const word = layout('RAY'), polys = word.items.map((g) => flat(GLYPHS[g.ch].d).map(([x, y]) => [(x + g.x) * K + PAD, y * K + PAD]));
const W = Math.ceil((word.width * K + 2 * PAD) * PX), H = Math.ceil((100 * K + 2 * PAD) * PX);
const inside = (p, x, y) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i], [xj, yj] = p[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
const edge = (p, x, y) => { let m = 1e9; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [x0, y0] = p[j], [x1, y1] = p[i], dx = x1 - x0, dy = y1 - y0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1))), a = x - x0 - dx * t, b = y - y0 - dy * t; m = Math.min(m, a * a + b * b); } return Math.sqrt(m); };
/* how deep inside its letter every spot lies */
const deep = new Float32Array(W * H).fill(-1), who = new Int8Array(W * H).fill(-1);
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = (i + .5) / PX, y = (j + .5) / PX; for (let k = 0; k < 3; k++) if (inside(polys[k], x, y)) { const d = edge(polys[k], x, y); if (d > deep[j * W + i]) { deep[j * W + i] = d; who[j * W + i] = k; } } }
const top = [0, 0, 0]; for (let i = 0; i < W * H; i++) if (who[i] >= 0) top[who[i]] = Math.max(top[who[i]], deep[i]);
console.log('metres', (W / PX).toFixed(1), (H / PX).toFixed(1), 'deepest', top.map((v) => v.toFixed(2)).join(' '));

export const png = (w, h, rgb, file) => { const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3); const crc = (b) => { let c = ~0; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; }, ch = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(crc(b)); return Buffer.concat([l, b, c]); }, hd = Buffer.alloc(13); hd.writeUInt32BE(w, 0); hd.writeUInt32BE(h, 4); hd[8] = 8; hd[9] = 2; fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', hd), ch('IDAT', zlib.deflateSync(raw, { level: 9 })), ch('IEND', Buffer.alloc(0))])); };


/* ------------------------------------------------ hedges, gates, walls across */
const BANDS = [[[0, .9], [2.9, 3.8], [5.8, 6.7]], [[0, .9], [2.9, 3.8]], [[0, .8], [2.6, 3.3]]];
const solid = new Uint8Array(W * H).fill(1);
for (let i = 0; i < W * H; i++) if (who[i] >= 0) solid[i] = BANDS[who[i]].some(([a, b]) => deep[i] >= a && deep[i] < b) ? 1 : 0;
const strip = (x0, y0, x1, y1, wide, v) => { const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = (i + .5) / PX - x0, y = (j + .5) / PX - y0, t = x * ux + y * uy, n = Math.abs(x * uy - y * ux); if (t >= 0 && t <= L && n <= wide / 2) solid[j * W + i] = v; } };
const P = (gx, gy, letter = 0) => [(gx + word.items[letter].x) * K + PAD, gy * K + PAD];
const lean = Math.atan2(54, 100), Rn = [Math.cos(lean), -Math.sin(lean)], Ln = [-Math.cos(lean), -Math.sin(lean)]; // the outward normals of the A's two sides
const side = (sgn, y, depth) => { const n = sgn > 0 ? Rn : Ln, ex = 37.58 + sgn * (y - 3) * .54; return [ex - n[0] * depth, y - n[1] * depth]; };
const cut = (a, b, w = 1.7) => strip(a[0], a[1], b[0], b[1], w, 0), plug = (a, b, w) => strip(a[0], a[1], b[0], b[1], w, 1);
cut(side(1, 19.4, 4.4), side(1, 19.4, 2.4));                                    // court, out to the right
cut(side(1, 11.0, 1.6), side(1, 11.0, -3.4));                                   // A to Y
cut([21.4, 24.2], side(-1, 23.6, 1.6));                                         // A to R
cut([5.2, 18.2], [7.6, 18.2]);                                                  // into the second ring of the R
cut([15.6, 11.2], [19.4, 11.2]);                                                // and into its heart
cut([52.75, 11.2], [52.95, 14.6]);                                              // into the Y
{ const c = side(-1, 14.6, 0), d = side(-1, 14.6, 3.2), t = [-Ln[1], Ln[0]]; plug([c[0], c[1]], [d[0], d[1]], .8); }   // one wall across the A
for (let j = Math.round(19.7 * PX); j < H; j++) for (let i = 0; i < W; i++) if (who[j * W + i] === 2 && deep[j * W + i] > 3.2) solid[j * W + i] = 1; // a flat end for the foot of the Y

/* ------------------------------------------------ distance, smooth outlines */
const INF = 1e12, edt1 = (f, n, d, v, z) => { let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 1; q < n; q++) { let s; do { const r = v[k]; s = (f[q] + q * q - f[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; } k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = v[k]; d[q] = (q - r) * (q - r) + f[r]; } };
const edt = (on) => { const g = new Float64Array(W * H), n = Math.max(W, H), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1); for (let i = 0; i < W * H; i++) g[i] = on(i) ? 0 : INF; for (let x = 0; x < W; x++) { for (let y = 0; y < H; y++) f[y] = g[y * W + x]; edt1(f, H, d, v, z); for (let y = 0; y < H; y++) g[y * W + x] = d[y]; } for (let y = 0; y < H; y++) { for (let x = 0; x < W; x++) f[x] = g[y * W + x]; edt1(f, W, d, v, z); for (let x = 0; x < W; x++) g[y * W + x] = d[x]; } return g; };
const toHedge = edt((i) => solid[i]), toPath = edt((i) => !solid[i]);
let sd = new Float32Array(W * H); for (let i = 0; i < W * H; i++) sd[i] = (Math.sqrt(toHedge[i]) - Math.sqrt(toPath[i])) / PX; // + on the path, - in a hedge
const blur = (a, r) => { const o = new Float32Array(a.length), k = []; let s = 0; for (let i = -3 * r; i <= 3 * r; i++) { const w = Math.exp(-i * i / (2 * r * r)); k.push(w); s += w; } const q = (src, dst, dx, dy) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 0; for (let i = 0; i < k.length; i++) { const e = i - 3 * r, X = Math.min(W - 1, Math.max(0, x + dx * e)), Y = Math.min(H - 1, Math.max(0, y + dy * e)); v += src[Y * W + X] * k[i]; } dst[y * W + x] = v / s; } }; const t = new Float32Array(a.length); q(a, t, 1, 0); q(t, o, 0, 1); return o; };
sd = blur(sd, 2);
const at = (x, y) => { const u = x * PX - .5, v = y * PX - .5, i = Math.max(0, Math.min(W - 2, Math.floor(u))), j = Math.max(0, Math.min(H - 2, Math.floor(v))), a = u - i, b = v - j; return (sd[j * W + i] * (1 - a) + sd[j * W + i + 1] * a) * (1 - b) + (sd[(j + 1) * W + i] * (1 - a) + sd[(j + 1) * W + i + 1] * a) * b; };

/* marching squares; the hedge stays on the left of every line */
const next = new Map(); const key = (a) => a[0] + ',' + a[1];
for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) { const a = sd[j * W + i], b = sd[j * W + i + 1], c = sd[(j + 1) * W + i + 1], d = sd[(j + 1) * W + i], m = (a > 0) | (b > 0) << 1 | (c > 0) << 2 | (d > 0) << 3; if (!m || m === 15) continue; const T = [i + a / (a - b), j], R = [i + 1, j + b / (b - c)], B = [i + d / (d - c), j + 1], L = [i, j + a / (a - d)], E = { 1: [[L, T]], 2: [[T, R]], 3: [[L, R]], 4: [[R, B]], 5: [[L, B], [R, T]], 6: [[T, B]], 7: [[L, B]], 8: [[B, L]], 9: [[B, T]], 10: [[T, L], [B, R]], 11: [[B, R]], 12: [[R, L]], 13: [[R, T]], 14: [[T, L]] }[m]; for (const [p, q] of E) next.set(key(p), [p, q]); }
const loops = []; while (next.size) { const [k0, [p0]] = next.entries().next().value; let k = k0; const L = []; while (next.has(k)) { const [p, q] = next.get(k); next.delete(k); L.push([(p[0] + .5) / PX, (p[1] + .5) / PX]); k = key(q); } if (L.length > 12) loops.push(L); }
const thin = (p, e) => { const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1; const st = [[0, p.length - 1]]; while (st.length) { const [a, b] = st.pop(); let m = 0, w = -1; const dx = p[b][0] - p[a][0], dy = p[b][1] - p[a][1], l = Math.hypot(dx, dy) || 1e-9; for (let i = a + 1; i < b; i++) { const q = l < 1e-6 ? Math.hypot(p[i][0] - p[a][0], p[i][1] - p[a][1]) : Math.abs((p[i][0] - p[a][0]) * dy - (p[i][1] - p[a][1]) * dx) / l; if (q > m) { m = q; w = i; } } if (m > e) { keep[w] = 1; st.push([a, w], [w, b]); } } return p.filter((_, i) => keep[i]); };
const lines = loops.map((L) => { const h = L.length >> 1; return [...thin(L.slice(0, h + 1), .018).slice(0, -1), ...thin([...L.slice(h), L[0]], .018).slice(0, -1)]; });
console.log('outlines', lines.length, 'pieces', lines.reduce((s, l) => s + l.length, 0));

/* ------------------------------------------------ pictures: a spot near the wall, then slide them onto it */
const dirA = [-Ln[1] * -1, Ln[0] * -1].map((v) => v); // along the left side of the A, downwards
const hang = (name, x, y, nx, ny) => { const l = Math.hypot(nx, ny); nx /= l; ny /= l; let k = 0; while (at(x, y) > .02 && k++ < 900) { x -= nx * .01; y -= ny * .01; } return { name, x: x + nx * .13, y: y + ny * .13, nx, ny }; };
const cA = side(-1, 14.6, 1.9), tA = [-Math.sin(lean), Math.cos(lean)];
const art = [
  hang('holdfast', ...side(1, 14.6, 4.6), -Rn[0], -Rn[1]),
  hang('horae', cA[0] + tA[0] * 1.6, cA[1] + tA[1] * 1.6, tA[0], tA[1]),
  hang('fragua', 53.2, 18.6, 0, -1), hang('longhand', 46.6, 7.6, .12, 1), hang('racimo', 58.8, 7.6, -.12, 1),
  hang('kalypt', 11.4, 13, 1, 0), hang('rica-beef', 7.7, 24, 0, -1), hang('hola-ola', 18.25, 24, -.2, -1),
];
for (const a of art) { const w = [-1, 1].map((s) => { let d = 0; while (at(a.x + a.nx * .1 - a.ny * s * d, a.y + a.ny * .1 + a.nx * s * d) > 0 && d < 5) d += .02; return d; }); console.log(a.name.padEnd(10), a.x.toFixed(2), a.y.toFixed(2), 'room left and right', w.map((v) => v.toFixed(2)).join(' ')); }

/* ------------------------------------------------ a stroll past all of them: shortest ways that keep to the middle */
const G = 4, gw = Math.floor(W / G), gh = Math.floor(H / G), cost = new Float32Array(gw * gh); for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const d = at((i + .5) * G / PX, (j + .5) * G / PX); cost[j * gw + i] = d < .5 ? 0 : 1 + 7 * Math.max(0, 1 - (d - .5) / .55) ** 2; }
const way = (a, b) => { const s = Math.floor(a[1] * PX / G) * gw + Math.floor(a[0] * PX / G), e = Math.floor(b[1] * PX / G) * gw + Math.floor(b[0] * PX / G), dist = new Float64Array(gw * gh).fill(1e9), from = new Int32Array(gw * gh).fill(-1), heap = [[0, s]]; dist[s] = 0; while (heap.length) { let m = 0; for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[m][0]) m = i; const [d, n] = heap[m]; heap[m] = heap[heap.length - 1]; heap.pop(); if (d > dist[n]) continue; if (n === e) break; const x = n % gw, y = (n / gw) | 0; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) if (p || q) { const X = x + p, Y = y + q; if (X < 0 || Y < 0 || X >= gw || Y >= gh) continue; const k = Y * gw + X; if (!cost[k]) continue; const w = d + Math.hypot(p, q) * cost[k]; if (w < dist[k]) { dist[k] = w; from[k] = n; heap.push([w, k]); } } } if (from[e] < 0) { console.log('NO WAY', a, b); return []; } const out = []; for (let n = e; n >= 0; n = from[n]) out.push([((n % gw) + .5) * G / PX, (((n / gw) | 0) + .5) * G / PX]); return out.reverse(); };
const START = [48.75, 27.3], stand = (a, d = 2.4) => [a.x + a.nx * d, a.y + a.ny * d], order = ['holdfast', 'racimo', 'fragua', 'longhand', 'horae', 'hola-ola', 'kalypt', 'rica-beef'];
let route = [START], marks = []; const near = (n) => { const a = art.find((x) => x.name === n); let d = 2.3; while (d > 1 && at(...stand(a, d)) < .6) d -= .1; return stand(a, d); };
route.push(...way(START, [38.6, 21.6]).slice(1));
for (const n of order) { route.push(...way(route[route.length - 1], near(n)).slice(1)); marks.push({ name: n, i: route.length - 1 }); }
route.push(...way(route[route.length - 1], START).slice(1));
/* rounder corners */
const stops = new Set([0, route.length - 1, ...marks.map((m) => m.i)]); let soft = route.map((p) => [...p]); for (let k = 0; k < 22; k++) soft = soft.map((p, i) => stops.has(i) ? p : [(soft[i - 1][0] + soft[i + 1][0]) / 2 * .5 + p[0] * .5, (soft[i - 1][1] + soft[i + 1][1]) / 2 * .5 + p[1] * .5]);
let tight = 9; for (const p of soft) tight = Math.min(tight, at(...p)); let len = 0; for (let i = 1; i < soft.length; i++) len += Math.hypot(soft[i][0] - soft[i - 1][0], soft[i][1] - soft[i - 1][1]); console.log('stroll', len.toFixed(0), 'm, closest to a hedge', tight.toFixed(2), 'm');

if (LOOK) {
  const S = 1, out = Buffer.alloc(W * H * 3), set = (x, y, c, r = 1) => { for (let q = -r; q <= r; q++) for (let p = -r; p <= r; p++) { const i = Math.round(x * PX) + p, j = Math.round(y * PX) + q; if (i >= 0 && j >= 0 && i < W && j < H) out.set(c, (j * W + i) * 3); } };
  for (let i = 0; i < W * H; i++) out.set(sd[i] < 0 ? (who[i] < 0 ? [16, 28, 16] : [40, 90, 40]) : [214, 200, 160], i * 3);
  for (const l of lines) for (let i = 0; i < l.length; i++) { const a = l[i], b = l[(i + 1) % l.length], n = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) * PX); for (let k = 0; k <= n; k++) set(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, [250, 250, 250], 0); set(a[0], a[1], [255, 80, 80], 0); }
  soft.forEach((p, i) => set(p[0], p[1], [40, 90, 230], 0)); for (const a of art) for (let k = -10; k <= 10; k++) { set(a.x - a.ny * k * .072, a.y + a.nx * k * .072, [230, 30, 60]); } for (const a of art) for (let k = 0; k < 12; k++) set(a.x + a.nx * k * .06, a.y + a.ny * k * .06, [230, 30, 60], 0);
  const f = path.join(os.tmpdir(), 'ray32-shots', 'raycast-plan.png'); png(W, H, out, f); console.log(f);
} else {
  const dir = path.join(ROOT, 'assets', 'raycast'); fs.mkdirSync(dir, { recursive: true }); const r2 = (v) => Math.round(v * 100) / 100;
  fs.writeFileSync(path.join(dir, 'maze.json'), JSON.stringify({ w: r2(W / PX), h: r2(H / PX), k: K, pad: PAD, lines: lines.map((l) => l.flat().map(r2)), art: art.map((a) => ({ name: a.name, x: r2(a.x), y: r2(a.y), nx: Math.round(a.nx * 1e4) / 1e4, ny: Math.round(a.ny * 1e4) / 1e4 })), start: START, route: soft.filter((_, i) => i % 2 === 0 || stops.has(i)).flat().map(r2), marks: marks.map((m) => ({ name: m.name, x: r2(soft[m.i][0]), y: r2(soft[m.i][1]) })) }));
  const out = Buffer.alloc(W * H * 3); for (let i = 0; i < W * H; i++) { out[i * 3] = Math.max(0, Math.min(255, Math.round(128 + sd[i] * 50))); out[i * 3 + 1] = who[i] < 0 ? 0 : 85 * (who[i] + 1); out[i * 3 + 2] = 0; } png(W, H, out, path.join(dir, 'ground.png'));
  for (const f of ['maze.json', 'ground.png']) console.log(f, (fs.statSync(path.join(dir, f)).size / 1024).toFixed(0) + ' KB');
}
