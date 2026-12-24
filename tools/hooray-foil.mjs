/*
 * Blows up the foil balloons of HOORAY, once, before the site is built.
 *   node tools/hooray-foil.mjs               all five letters, writes assets/hooray/foil.bin
 *   node tools/hooray-foil.mjs O H --look d  only these, no file, pictures in folder d
 *
 * A balloon starts as two flat sheets cut to the outline of a letter and welded at the edge. The sheet can bend but not
 * stretch. Gas pushes from inside, the sheets bulge, the edge has to come in, and the foil that is now too long for
 * the edge folds itself into creases. Nobody draws them. Both sheets are mirror images, so one is enough.
 */
import { GLYPHS } from '../src/glyphs.js';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), argv = process.argv.slice(2), at = argv.indexOf('--look'), LOOK = at >= 0 ? argv[at + 1] : null;
const LETTERS = argv.filter((a) => /^[HORAY]$/.test(a)), ALL = LETTERS.length ? LETTERS : ['H', 'O', 'R', 'A', 'Y'];
const STEP = 1.25, WELD = 1.5, TAB = { H: [50, 60], O: [50, 97], R: [18, 97], A: [54, 97], Y: [57, 97] };   // size of a triangle, width of the welded edge, where the ribbon goes
/* slits close when the foil fills out, so H and R are cut with wider ones than they are drawn with */
const CUT = { H: { w: 100, d: 'M0 0H39V35H61V0H100V100H61V65H39V100H0Z' }, R: { w: 92, d: 'M0 0H54A31.500 31.500 0 0 1 70 58L94 100H56L38 67V100H0Z' } }, SHAPE = (ch) => CUT[ch] || GLYPHS[ch];
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/* ---------------------------------------------------------------- outlines */
/** The path of a glyph as corners, y up. */
function corners(d) {
  const n = d.match(/[A-Z]|-?\d+\.?\d*/g), out = []; let i = 0, c = '', x = 0, y = 0;
  while (i < n.length) {
    if (/[A-Z]/.test(n[i])) c = n[i++]; if (c === 'Z') continue;
    if (c === 'H') x = +n[i++]; else if (c === 'V') y = +n[i++]; else if (c === 'M' || c === 'L') { x = +n[i++]; y = +n[i++]; if (c === 'M') c = 'L'; }
    else if (c === 'A') {
      let rx = +n[i], ry = +n[i + 1]; const big = +n[i + 3], sweep = +n[i + 4], X = +n[i + 5], Y = +n[i + 6]; i += 7;
      const hx = (x - X) / 2, hy = (y - Y) / 2, l = (hx / rx) ** 2 + (hy / ry) ** 2; if (l > 1) { rx *= Math.sqrt(l); ry *= Math.sqrt(l); }
      const q = Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * hy * hy - ry * ry * hx * hx) / (rx * rx * hy * hy + ry * ry * hx * hx))) * (big === sweep ? -1 : 1), cx = q * rx * hy / ry, cy = -q * ry * hx / rx, ox = cx + (x + X) / 2, oy = cy + (y + Y) / 2;
      const a = Math.atan2((hy - cy) / ry, (hx - cx) / rx); let b = Math.atan2((-hy - cy) / ry, (-hx - cx) / rx) - a; if (sweep && b < 0) b += Math.PI * 2; if (!sweep && b > 0) b -= Math.PI * 2;
      const m = Math.ceil(Math.abs(b) / 0.04); for (let k = 1; k < m; k++) out.push([ox + rx * Math.cos(a + b * k / m), oy + ry * Math.sin(a + b * k / m)]); x = X; y = Y;
    } else throw new Error(c);
    out.push([x, y]);
  }
  return out.map(([px, py]) => [px, 100 - py]);
}
const G = 0.4, PAD = 14;   // a grid for distances
const field = (w) => { const nx = Math.ceil((w + PAD * 2) / G) + 1, ny = Math.ceil((100 + PAD * 2) / G) + 1; return { nx, ny, a: new Float32Array(nx * ny), x: (i) => i * G - PAD, y: (j) => j * G - PAD }; };
/** Signed distance to a closed polygon on the grid, negative inside. */
function distance(poly, w) {
  const f = field(w), n = poly.length, B = 12, cells = new Map(), key = (i, j) => i * 4096 + j;
  for (let k = 0; k < n; k++) { const p = poly[k], q = poly[(k + 1) % n], m = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 3)); let last = -1; for (let s = 0; s <= m; s++) { const c = key(Math.floor((lerp(p[0], q[0], s / m) + 40) / B), Math.floor((lerp(p[1], q[1], s / m) + 40) / B)); if (c !== last) { (cells.get(c) || cells.set(c, []).get(c)).push(k); last = c; } } }
  for (let j = 0; j < f.ny; j++) for (let i = 0; i < f.nx; i++) {
    const x = f.x(i), y = f.y(j), ci = Math.floor((x + 40) / B), cj = Math.floor((y + 40) / B); let best = 1e9;
    for (let r = 0; r < 14; r++) { if (r > 1 && best < ((r - 1) * B) ** 2) break; for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; const c = cells.get(key(ci + a, cj + b)); if (c) for (const k of c) { const p = poly[k], q = poly[(k + 1) % n], ex = q[0] - p[0], ey = q[1] - p[1], t = clamp(((x - p[0]) * ex + (y - p[1]) * ey) / (ex * ex + ey * ey || 1), 0, 1), dx = x - p[0] - ex * t, dy = y - p[1] - ey * t; best = Math.min(best, dx * dx + dy * dy); } } }
    let ins = false; for (let k = 0, l = n - 1; k < n; l = k++) { const p = poly[k], q = poly[l]; if ((p[1] > y) !== (q[1] > y) && x < (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) + p[0]) ins = !ins; }
    f.a[j * f.nx + i] = (ins ? -1 : 1) * Math.sqrt(best);
  }
  return f;
}
const sample = (f, x, y) => { const u = clamp((x + PAD) / G, 0, f.nx - 1.001), v = clamp((y + PAD) / G, 0, f.ny - 1.001), i = Math.floor(u), j = Math.floor(v), o = j * f.nx + i; return lerp(lerp(f.a[o], f.a[o + 1], u - i), lerp(f.a[o + f.nx], f.a[o + f.nx + 1], u - i), v - j); };
/** The longest contour of f = level. */
function contour(f, level) {
  const next = new Map(), pt = new Map(), g = (i, j) => f.a[j * f.nx + i] - level, id = (i, j, v) => (j * f.nx + i) * 2 + v;
  const cut = (i, j, v) => { const k = id(i, j, v); if (!pt.has(k)) { const a = g(i, j), b = v ? g(i, j + 1) : g(i + 1, j), t = a / (a - b); pt.set(k, [f.x(i) + (v ? 0 : t * G), f.y(j) + (v ? t * G : 0)]); } return k; };
  for (let j = 0; j < f.ny - 1; j++) for (let i = 0; i < f.nx - 1; i++) {
    const s = (g(i, j) < 0) | (g(i + 1, j) < 0) << 1 | (g(i + 1, j + 1) < 0) << 2 | (g(i, j + 1) < 0) << 3; if (!s || s === 15) continue;
    const b = () => cut(i, j, 0), r = () => cut(i + 1, j, 1), t = () => cut(i, j + 1, 0), l = () => cut(i, j, 1), go = (p, q) => next.set(p, q);
    ({ 1: () => go(b(), l()), 2: () => go(r(), b()), 3: () => go(r(), l()), 4: () => go(t(), r()), 5: () => { go(b(), l()); go(t(), r()); }, 6: () => go(t(), b()), 7: () => go(t(), l()), 8: () => go(l(), t()), 9: () => go(b(), t()), 10: () => { go(r(), b()); go(l(), t()); }, 11: () => go(r(), t()), 12: () => go(l(), r()), 13: () => go(b(), r()), 14: () => go(l(), b()) })[s]();
  }
  let best = []; const seen = new Set(); for (const k0 of next.keys()) { if (seen.has(k0)) continue; const loop = []; let k = k0; while (k !== undefined && !seen.has(k)) { seen.add(k); loop.push(pt.get(k)); k = next.get(k); } if (loop.length > best.length) best = loop; }
  return best;
}
/** Points at equal steps along a closed line. */
function even(loop, step) {
  const n = loop.length, L = [0]; for (let i = 0; i < n; i++) { const a = loop[i], b = loop[(i + 1) % n]; L.push(L[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const m = Math.round(L[n] / step), out = []; for (let k = 0, i = 0; k < m; k++) { const s = L[n] * k / m; while (L[i + 1] < s) i++; const a = loop[i], b = loop[(i + 1) % n], t = (s - L[i]) / (L[i + 1] - L[i] || 1); out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]); } return out;
}

/* ---------------------------------------------------------------- triangles: Delaunay, one point after another */
function delaunay(P) {
  const n = P.length, T = [], N = [], dead = []; P = [...P, [-5000, -5000], [5000, -5000], [0, 8000]];
  T.push([n, n + 1, n + 2]); N.push([-1, -1, -1]); dead.push(false); let last = 0;
  const side = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  const round = (t, p) => { const [a, b, c] = T[t].map((v) => P[v]), ax = a[0] - p[0], ay = a[1] - p[1], bx = b[0] - p[0], by = b[1] - p[1], cx = c[0] - p[0], cy = c[1] - p[1]; return (ax * ax + ay * ay) * (bx * cy - cx * by) - (bx * bx + by * by) * (ax * cy - cx * ay) + (cx * cx + cy * cy) * (ax * by - bx * ay) > 0; };
  for (let k = 0; k < n; k++) {
    const p = P[k]; let t = last; for (let go = true, c = 0; go && c < 5000; c++) { go = false; for (let e = 0; e < 3; e++) { const a = P[T[t][(e + 1) % 3]], b = P[T[t][(e + 2) % 3]]; if (side(a, b, p) < 0 && N[t][e] >= 0) { t = N[t][e]; go = true; break; } } }
    const hole = [t], inside = new Set([t]), rim = []; for (let h = 0; h < hole.length; h++) { const q = hole[h]; for (let e = 0; e < 3; e++) { const o = N[q][e]; if (o >= 0 && inside.has(o)) continue; if (o >= 0 && round(o, p)) { inside.add(o); hole.push(o); } else rim.push([T[q][(e + 1) % 3], T[q][(e + 2) % 3], o]); } }
    const from = new Map(), to = new Map(), made = []; for (const [a, b, o] of rim) { const id = T.length; T.push([k, a, b]); N.push([o, -1, -1]); dead.push(false); made.push(id); from.set(a, id); to.set(b, id); if (o >= 0) { const e = T[o].findIndex((v) => v !== a && v !== b); N[o][e] = id; } }
    for (const id of made) { N[id][1] = from.get(T[id][2]); N[id][2] = to.get(T[id][1]); } for (const q of inside) dead[q] = true; last = made[0];
  }
  return T.filter((t, i) => !dead[i] && t.every((v) => v < n));
}

/* ---------------------------------------------------------------- one balloon */
function blow(ch) {
  const w = SHAPE(ch).w, t0 = Date.now(); let p = corners(SHAPE(ch).d);
  const grow = (poly, by) => contour(distance(poly, w), by); p = grow(p, 1.3); p = grow(p, -1.3); p = grow(p, -4.5); p = grow(p, 4.5);   // sharp corners become round ones
  const d = distance(p, w), [tx, ty] = TAB[ch], tab = (x, y) => { const qx = Math.abs(x - tx) - 1.6, qy = Math.abs(y - (100 - ty) + 5) - 6.4; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - 1.2; }, all = { ...d, a: d.a.map((v, i) => Math.min(v - WELD, tab(d.x(i % d.nx), d.y(Math.floor(i / d.nx))))) };
  const P = [], kind = [], add = (list, k) => { for (const q of list) { P.push([q[0] + (Math.random() - 0.5) * 1e-3, q[1] + (Math.random() - 0.5) * 1e-3]); kind.push(k); } };
  add(even(contour(d, 0), STEP), 1); const edge = even(contour(all, 0), STEP * 1.05); add(edge, 2); add(even(contour(d, WELD * 0.5), STEP).filter(([x, y]) => sample(all, x, y) < -0.3), 2);
  const h = STEP * Math.sqrt(3) / 2; for (let j = 0, y = -PAD + 1; y < 100 + PAD - 1; y += h, j++) for (let x = -PAD + 1 + (j & 1) * STEP / 2; x < w + PAD - 1; x += STEP) { const e = sample(d, x, y); if (e < -0.62 * STEP) add([[x, y]], 0); else if (e > WELD + 0.3 && sample(all, x, y) < -0.6 * STEP) add([[x, y]], 2); }
  const n = P.length, T = delaunay(P).filter((t) => { const x = (P[t[0]][0] + P[t[1]][0] + P[t[2]][0]) / 3, y = (P[t[0]][1] + P[t[1]][1] + P[t[2]][1]) / 3; return sample(all, x, y) < 0.02; });
  /* what holds the sheet together: edges that keep their length, and pairs across an edge that keep it from folding too sharply */
  const edges = new Map(); T.forEach((t) => { for (let e = 0; e < 3; e++) { const a = t[(e + 1) % 3], b = t[(e + 2) % 3], k = Math.min(a, b) * 65536 + Math.max(a, b); (edges.get(k) || edges.set(k, []).get(k)).push(t[e]); } });
  const pairs = []; for (const [k, o] of edges) { pairs.push([Math.floor(k / 65536), k % 65536, 1]); if (o.length === 2) pairs.push([o[0], o[1], 0]); }
  for (let i = pairs.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pairs[i], pairs[j]] = [pairs[j], pairs[i]]; }
  const m = pairs.length, A = new Int32Array(m), B = new Int32Array(m), L = new Float64Array(m), S = new Float64Array(m), X = new Float64Array(n * 3), O = new Float64Array(n * 3), V = new Float64Array(n * 3), F = new Float64Array(n * 3), W = new Float64Array(n), tri = new Int32Array(T.flat());
  for (let i = 0; i < n; i++) { X[i * 3] = P[i][0]; X[i * 3 + 1] = P[i][1]; X[i * 3 + 2] = kind[i] === 1 ? 0 : kind[i] === 2 ? (Math.random() - 0.5) * 0.05 : 0.02 + Math.random() * 0.05; }
  for (const t of T) { const [a, b, c] = t.map((v) => P[v]), s = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 6; for (const v of t) W[v] += s; } for (let i = 0; i < n; i++) W[i] = 1 / W[i];
  const push = new Uint8Array(tri.length / 3); for (let k = 0; k < push.length; k++) push[k] = kind[tri[k * 3]] < 2 && kind[tri[k * 3 + 1]] < 2 && kind[tri[k * 3 + 2]] < 2 ? 1 : 0;
  const BEND = 0.02; for (let k = 0; k < m; k++) { const [a, b, s] = pairs[k]; A[k] = a; B[k] = b; L[k] = Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1]); S[k] = s ? 1 : BEND; }
  const volume = () => { let v = 0; for (let k = 0; k < push.length; k++) if (push[k]) { const a = tri[k * 3] * 3, b = tri[k * 3 + 1] * 3, c = tri[k * 3 + 2] * 3; v += ((X[b] - X[a]) * (X[c + 1] - X[a + 1]) - (X[b + 1] - X[a + 1]) * (X[c] - X[a])) * (X[a + 2] + X[b + 2] + X[c + 2]) / 6; } return v; };
  const run = (steps, dt, drag, limit = 1e9) => {
    const keep = Math.exp(-drag * dt); let vol = volume();
    for (let s = 0; s < steps; s++) {
      if (s % 10 === 0) vol = volume(); const gas = clamp((limit - vol) / (limit * 0.02), 0, 1); F.fill(0);
      if (gas > 0) for (let k = 0; k < push.length; k++) if (push[k]) { const a = tri[k * 3] * 3, b = tri[k * 3 + 1] * 3, c = tri[k * 3 + 2] * 3, ux = X[b] - X[a], uy = X[b + 1] - X[a + 1], uz = X[b + 2] - X[a + 2], vx = X[c] - X[a], vy = X[c + 1] - X[a + 1], vz = X[c + 2] - X[a + 2], g = gas / 6, nx = (uy * vz - uz * vy) * g, ny = (uz * vx - ux * vz) * g, nz = (ux * vy - uy * vx) * g; for (const q of [a, b, c]) { F[q] += nx; F[q + 1] += ny; F[q + 2] += nz; } }
      for (let i = 0; i < n; i++) for (let c = i * 3, e = c + 3; c < e; c++) { V[c] = (V[c] + F[c] * W[i] * dt) * keep; O[c] = X[c]; X[c] += V[c] * dt; }
      for (let k = 0; k < m; k++) { const a = A[k] * 3, b = B[k] * 3, dx = X[b] - X[a], dy = X[b + 1] - X[a + 1], dz = X[b + 2] - X[a + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9, wa = W[A[k]], wb = W[B[k]], f = (l - L[k]) / l / (wa + wb) * S[k], fa = f * wa, fb = f * wb; X[a] += dx * fa; X[a + 1] += dy * fa; X[a + 2] += dz * fa; X[b] -= dx * fb; X[b + 1] -= dy * fb; X[b + 2] -= dz * fb; }
      for (let i = 0; i < n; i++) { const z = i * 3 + 2; if (kind[i] === 1) X[z] = 0; else if (kind[i] === 0 && X[z] < 0.05) X[z] = 0.05; }
      for (let c = 0; c < n * 3; c++) V[c] = (X[c] - O[c]) / dt;
    }
  };
  const snap = () => Float64Array.from(X), flat = snap();
  run(1500, 0.02, 0.4); run(2500, 0.014, 0.8); run(1200, 0.01, 2); const full = snap(), V1 = volume();
  X.set(flat); V.fill(0); run(1500, 0.02, 0.6, V1 * 0.34); run(1200, 0.014, 1.5, V1 * 0.34); const half = snap();
  let worst = 0, mean = 0, c = 0; for (let k = 0; k < m; k++) if (S[k] === 1) { const a = A[k] * 3, b = B[k] * 3, e = Math.hypot(full[a] - full[b], full[a + 1] - full[b + 1], full[a + 2] - full[b + 2]) / L[k] - 1; worst = Math.max(worst, e); mean += Math.abs(e); c++; }
  console.log(ch, n, 'points', T.length, 'triangles, volume', Math.round(V1), 'stretch', (mean / c * 100).toFixed(2) + '% worst', (worst * 100).toFixed(1) + '%', ((Date.now() - t0) / 1000).toFixed(1) + ' s');
  return { ch, w, n, T, tri, kind, flat, half, full, depth: P.map(([x, y]) => -sample(d, x, y)), tab: [tx, 100 - ty - 9] };
}

/* ---------------------------------------------------------------- a look at it without a browser */
async function look(b, X, name) {
  const { default: sharp } = await import('sharp'), S = 900, pic = Buffer.alloc(S * S * 3, 238), Z = new Float32Array(S * S).fill(-1e9), N = new Float64Array(b.n * 3);
  for (let k = 0; k < b.tri.length; k += 3) { const [p, q, r] = [b.tri[k] * 3, b.tri[k + 1] * 3, b.tri[k + 2] * 3], ux = X[q] - X[p], uy = X[q + 1] - X[p + 1], uz = X[q + 2] - X[p + 2], vx = X[r] - X[p], vy = X[r + 1] - X[p + 1], vz = X[r + 2] - X[p + 2], n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; for (const v of [p, q, r]) for (let c = 0; c < 3; c++) N[v + c] += n[c]; }
  const k = 7.2, sx = (x) => (x - b.w / 2) * k + S / 2, sy = (y) => S / 2 - (y - 50) * k, box = (v, a, c, f) => clamp((v - a) / f + 0.5, 0, 1) - clamp((v - c) / f + 0.5, 0, 1);
  const env = (n) => { const l = Math.hypot(...n) || 1, nx = n[0] / l, ny = n[1] / l, nz = n[2] / l, r = [2 * nz * nx, 2 * nz * ny, 2 * nz * nz - 1]; let v; if (r[2] > 0.02) { const x = r[0] / r[2] * 10, y = r[1] / r[2] * 10; v = 0.10 + 0.08 * (ny + 1) + 3.2 * box(x, -9, -3, 0.5) * box(y, -3, 7, 0.5) * (1 - 0.8 * box(x, -6.25, -5.75, 0.3)) * (1 - 0.8 * box(y, 1.75, 2.25, 0.3)) + 1.4 * box(x, 5, 7, 0.5) * box(y, -4, 6, 0.5); } else v = 0.45 + 0.35 * r[1]; return v; };
  for (let t = 0; t < b.tri.length; t += 3) { const v = [0, 1, 2].map((e) => b.tri[t + e] * 3), x = v.map((q) => sx(X[q])), y = v.map((q) => sy(X[q + 1])), D = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]); if (Math.abs(D) < 1e-9) continue;
    for (let j = Math.max(0, Math.floor(Math.min(...y))); j <= Math.min(S - 1, Math.ceil(Math.max(...y))); j++) for (let i = Math.max(0, Math.floor(Math.min(...x))); i <= Math.min(S - 1, Math.ceil(Math.max(...x))); i++) { const w1 = ((i - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (j - y[0])) / D, w2 = ((x[1] - x[0]) * (j - y[0]) - (i - x[0]) * (y[1] - y[0])) / D, w0 = 1 - w1 - w2; if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue; const z = w0 * X[v[0] + 2] + w1 * X[v[1] + 2] + w2 * X[v[2] + 2], o = j * S + i; if (z < Z[o]) continue; Z[o] = z; const nn = [0, 1, 2].map((c) => w0 * N[v[0] + c] + w1 * N[v[1] + c] + w2 * N[v[2] + c]), e = env(nn), col = [0.95, 0.10, 0.42].map((q) => { const c = e * q + Math.max(0, e - 1) * 0.35; return 255 * Math.pow(1 - Math.exp(-c * 1.3), 1 / 2.2); }); pic[o * 3] = col[0]; pic[o * 3 + 1] = col[1]; pic[o * 3 + 2] = col[2]; } }
  fs.mkdirSync(LOOK, { recursive: true }); await sharp(pic, { raw: { width: S, height: S, channels: 3 } }).jpeg({ quality: 90 }).toFile(path.join(LOOK, name + '.jpg'));
}

/** Everything the page needs from one balloon: three stages of filling, how deep every point sits in its creases, and balls that fill it for the bumping. */
function finish(b) {
  const { n, tri, full: X } = b, body = [1e9, -1e9, 1e9, -1e9]; for (let i = 0; i < n; i++) if (b.kind[i] !== 2) { body[0] = Math.min(body[0], X[i * 3]); body[1] = Math.max(body[1], X[i * 3]); body[2] = Math.min(body[2], X[i * 3 + 1]); body[3] = Math.max(body[3], X[i * 3 + 1]); }
  const k = 100 / (body[3] - body[2]), cx = (body[0] + body[1]) / 2, cy = (body[2] + body[3]) / 2; for (const f of [b.flat, b.half, b.full]) for (let i = 0; i < n; i++) { f[i * 3] = (f[i * 3] - cx) * k; f[i * 3 + 1] = (f[i * 3 + 1] - cy) * k; f[i * 3 + 2] *= k; }
  /* the shape as a picture of heights, to see what stands in front of what */
  const S = 0.5, R = 85, M = R * 2 / S, Z = new Float32Array(M * M).fill(-3), N = new Float64Array(n * 3);
  for (let q = 0; q < tri.length; q += 3) {
    const v = [tri[q] * 3, tri[q + 1] * 3, tri[q + 2] * 3], u = [0, 1, 2].map((c) => X[v[1] + c] - X[v[0] + c]), w = [0, 1, 2].map((c) => X[v[2] + c] - X[v[0] + c]), m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; for (const p of v) for (let c = 0; c < 3; c++) N[p + c] += m[c];
    const x = v.map((p) => (X[p] + R) / S), y = v.map((p) => (X[p + 1] + R) / S), D = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]); if (Math.abs(D) < 1e-9) continue;
    for (let j = Math.floor(Math.min(...y)); j <= Math.ceil(Math.max(...y)); j++) for (let i = Math.floor(Math.min(...x)); i <= Math.ceil(Math.max(...x)); i++) { const w1 = ((i - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (j - y[0])) / D, w2 = ((x[1] - x[0]) * (j - y[0]) - (i - x[0]) * (y[1] - y[0])) / D; if (w1 < 0 || w2 < 0 || w1 + w2 > 1) continue; const z = X[v[0] + 2] * (1 - w1 - w2) + X[v[1] + 2] * w1 + X[v[2] + 2] * w2; if (z > Z[j * M + i]) Z[j * M + i] = z; }
  }
  const open = new Uint8Array(n); for (let i = 0; i < n; i++) { const o = i * 3, l = Math.hypot(N[o], N[o + 1], N[o + 2]) || 1, gx = -N[o] / Math.max(N[o + 2], l * 0.05), gy = -N[o + 1] / Math.max(N[o + 2], l * 0.05); let a = 0; for (let q = 0; q < 16; q++) { const dx = Math.cos(q * Math.PI / 8), dy = Math.sin(q * Math.PI / 8), own = Math.atan(gx * dx + gy * dy); let top = own; for (let t = 1; t < 16; t *= 1.32) { const z = Z[Math.round((X[o + 1] + dy * t + R) / S) * M + Math.round((X[o] + dx * t + R) / S)]; if (z > -2) top = Math.max(top, Math.atan((z - X[o + 2]) / t)); } a += 1 - Math.sin(Math.min(top - own, 1.57)) ** 2; } open[i] = Math.round(255 * a / 16); }
  const balls = []; for (let c = 0; c < 14; c++) { let best = -1, high = 4; for (let i = 0; i < n; i++) { const o = i * 3; if (b.kind[i] || X[o + 2] < high) continue; let free = true; for (const q of balls) if (Math.hypot(q[0] - X[o], q[1] - X[o + 1]) < q[2] * 0.72) { free = false; break; } if (free) { best = o; high = X[o + 2]; } } if (best < 0) break; balls.push([X[best], X[best + 1], high].map((v) => +v.toFixed(2))); }
  let knot = 0, low = 1e9; const tx = b.tab[0]; for (let i = 0; i < n; i++) if (b.kind[i] === 2 && Math.abs(b.flat[i * 3] / k + cx - tx) < 1.4 && Math.abs(b.flat[i * 3 + 1] / k + cy - b.tab[1] + 2) < 1.6) { const e = Math.abs(b.flat[i * 3] / k + cx - tx); if (e < low) { low = e; knot = i; } }
  return { ch: b.ch, n, tris: tri.length / 3, balls, knot, wide: +((body[1] - body[0]) * k).toFixed(2), flat: b.flat, half: b.half, full: b.full, open, depth: Int8Array.from(b.depth, (d) => clamp(Math.round(d * 6), -127, 127)), tri };
}
/** Whole numbers, each as the step from the one before, low bytes and high bytes apart: that packs best. */
const steps = (list) => { const n = list.length, out = new Uint8Array(n * 2); let last = 0; for (let i = 0; i < n; i++) { let d = (list[i] - last) & 65535; if (d > 32767) d -= 65536; d = d < 0 ? -d * 2 - 1 : d * 2; out[i] = d & 255; out[n + i] = d >> 8; last = list[i]; } return out; };

if (!isMainThread) { const b = finish(blow(workerData)); parentPort.postMessage(b); }
else if (LOOK) for (const ch of ALL) { const b = blow(ch); await look(b, b.full, ch + '-full'); await look(b, b.half, ch + '-half'); }
else {
  const done = {}, queue = [...ALL]; await Promise.all([0, 1, 2].map(async () => { while (queue.length) { const ch = queue.shift(); done[ch] = await new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: ch }); w.on('message', ok); w.on('error', no); }); } }));
  const head = [], parts = []; for (const ch of ALL) { const { n, tris, balls, knot, wide, tri, ...b } = done[ch]; head.push({ ch, n, tris, balls, knot, wide });
    for (const f of [b.flat, b.half, b.full]) for (let c = 0; c < 3; c++) if (!(f === b.flat && c === 2)) parts.push(steps(Array.from({ length: n }, (_, i) => Math.round(f[i * 3 + c] * 350)))); parts.push(steps(Array.from(b.open)), steps(Array.from(b.depth)), steps(Array.from(tri))); }
  const h = Buffer.from(JSON.stringify(head)), size = Buffer.alloc(4); size.writeUInt32LE(h.length); const file = zlib.gzipSync(Buffer.concat([size, h, ...parts.map((p) => Buffer.from(p))]), { level: 9 }), to = path.join(ROOT, 'assets', 'hooray', 'foil.bin'); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, file); console.log(to, (file.length / 1024).toFixed(0) + ' KB', head.map((q) => `${q.ch} ${q.n} points ${q.balls.length} balls wide ${q.wide} knot ${q.knot}`).join(', '));
}
