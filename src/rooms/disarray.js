/*
 * DISARRAY. A heap of blocks that looks like an accident from every side but one. Three lights shine on it, one along
 * each edge of the room, so each wall and the floor gets exactly one shadow. From the right angle those shadows are words.
 *
 * Nobody placed these blocks. finder() works them out for any two words: it throws a randomly turned box into a spot
 * that a word still needs, saws it along the outline of all the letters it would spoil, keeps it if it touches nothing,
 * and goes on until every shadow is full. It runs in its own thread, so visitors can put their own words on the walls.
 */
import { room, start, el } from '../engine/frame.js';
import { Stage, params, calm } from '../engine/stage.js';
import { context, Program, texture, target, pass, warm, GLSL } from '../engine/gl.js';
import { clamp, damp, smooth, lerp, rng, TAU } from '../engine/math.js';
import { GLYPHS, layout } from '../glyphs.js';

/* ---------------------------------------------------------------- the finder. Everything it needs is inside, because it is sent to a worker as text */
function finder(self) {
  const rand = (a) => { const f = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; f.gauss = () => Math.sqrt(-2 * Math.log(1 - f())) * Math.cos(6.283185307 * f()); return f; };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  /** The outline of a letter as points, y down, arcs in short pieces. */
  const outline = (d) => {
    const out = [], tok = d.match(/[MLHVAZ]|-?\d*\.?\d+/g) || []; let p, x = 0, y = 0, cmd = '', i = 0; const f = () => +tok[i++];
    while (i < tok.length) {
      if (/[MLHVAZ]/.test(tok[i])) cmd = tok[i++]; if (cmd === 'Z') continue;
      if (cmd === 'M') { x = f(); y = f(); out.push(p = [[x, y]]); cmd = 'L'; } else if (cmd === 'L') { x = f(); y = f(); p.push([x, y]); } else if (cmd === 'H') { x = f(); p.push([x, y]); } else if (cmd === 'V') { y = f(); p.push([x, y]); }
      else { let rx = f(), ry = f(); f(); const big = f(), sw = f(), X = f(), Y = f(), hx = (x - X) / 2, hy = (y - Y) / 2; const l = hx * hx / rx / rx + hy * hy / ry / ry; if (l > 1) { rx *= Math.sqrt(l); ry *= Math.sqrt(l); } const q = rx * rx * hy * hy + ry * ry * hx * hx, k = (big === sw ? -1 : 1) * Math.sqrt(Math.max(0, rx * rx * ry * ry - q) / q), cx = k * rx * hy / ry + (x + X) / 2, cy = -k * ry * hx / rx + (y + Y) / 2, a = Math.atan2((y - cy) / ry, (x - cx) / rx); let b = Math.atan2((Y - cy) / ry, (X - cx) / rx); if (sw && b < a) b += Math.PI * 2; if (!sw && b > a) b -= Math.PI * 2; for (let n = Math.max(2, Math.ceil(Math.abs(b - a) / .3)), j = 1; j <= n; j++) p.push([cx + Math.cos(a + (b - a) * j / n) * rx, cy + Math.sin(a + (b - a) * j / n) * ry]); x = X; y = Y; }
    }
    return out.map((q) => { q = q.filter((v, j) => { const w = q[(j + 1) % q.length]; return Math.hypot(v[0] - w[0], v[1] - w[1]) > .05; }); let s = 0; q.forEach((v, j) => { const w = q[(j + 1) % q.length]; s += v[0] * w[1] - w[0] * v[1]; }); return s < 0 ? q.reverse() : q; });
  };
  const within = (p, x, y) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  /** A word or a shape as polygons that fill a w x h sheet, with a list of what still has to be covered. */
  const sheet = (polys, w, h, R) => { const W = Math.ceil(w * R), H = Math.ceil(h * R), ink = new Uint8Array(W * H), seen = new Uint8Array(W * H); let left = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let k = 0; for (let i = 0; i < polys.length; i++) if (within(polys[i], (x + .5) / R, (y + .5) / R)) { k = i + 1; break; } ink[y * W + x] = k; if (k) left++; } return { polys, w, h, W, H, R, ink, seen, left, total: left, at: (x, y) => { const i = Math.floor(x * R), j = Math.floor(y * R); return i < 0 || j < 0 || i >= W || j >= H ? 0 : ink[j * W + i]; } }; };
  /** Walk over the cells inside a convex polygon. */
  const cells = (s, pts, fn) => { let lo = 1e9, hi = -1e9; for (const p of pts) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); } const { R, W, H } = s; for (let j = Math.max(0, Math.ceil(lo * R - .5)), J = Math.min(H - 1, Math.floor(hi * R - .5)); j <= J; j++) { const y = (j + .5) / R; let a = 1e9, b = -1e9; for (let i = 0, n = pts.length; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; if ((p[1] <= y) === (q[1] <= y)) continue; const x = p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]); if (x < a) a = x; if (x > b) b = x; } for (let i = Math.max(0, Math.ceil(a * R - .5)), I = Math.min(W - 1, Math.floor(b * R - .5)); i <= I; i++) { const c = j * W + i; if (s.ink[c]) fn(c); } } };
  const hull = (P) => { const p = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (l) => { const h = []; for (const q of l) { while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], q) <= 1e-9) h.pop(); h.push(q); } h.pop(); return h; }; return half(p).concat(half(p.reverse())); };
  const cut2 = (P, nx, ny, c) => { const o = []; for (let i = 0, n = P.length; i < n; i++) { const a = P[i], b = P[(i + 1) % n], da = nx * a[0] + ny * a[1] - c, db = nx * b[0] + ny * b[1] - c; if (da <= 0) o.push(a); if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return o; };
  /** Saw a solid along a plane: what lies on the side the plane faces falls off. */
  const saw = (solid, n, c, kind) => {
    const eps = 1e-5, out = [], rim = []; let hit = false; for (const f of solid) for (const p of f.p) if (dot(n, p) > c + eps) hit = true; if (!hit) return solid;
    for (const f of solid) { const o = [], P = f.p; for (let i = 0, m = P.length; i < m; i++) { const a = P[i], b = P[(i + 1) % m], da = dot(n, a) - c, db = dot(n, b) - c; if (da <= eps) o.push(a); if ((da < -eps && db > eps) || (da > eps && db < -eps)) { const t = da / (da - db), q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; o.push(q); rim.push(q); } else if (Math.abs(da) <= eps) rim.push(a); } if (o.length > 2) out.push({ n: f.n, p: o, k: f.k }); }
    if (rim.length < 3 || !out.length) return out; const m = [0, 0, 0]; for (const q of rim) for (let i = 0; i < 3; i++) m[i] += q[i] / rim.length; const u = Math.abs(n[0]) < .8 ? [0, n[2], -n[1]] : [-n[2], 0, n[0]], ul = Math.hypot(...u); for (let i = 0; i < 3; i++) u[i] /= ul; const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    const ring = rim.map((q) => { const d = [q[0] - m[0], q[1] - m[1], q[2] - m[2]]; return [Math.atan2(dot(d, v), dot(d, u)), q]; }).sort((a, b) => a[0] - b[0]).map((e) => e[1]).filter((q, i, l) => { const w = l[(i + 1) % l.length]; return Math.hypot(q[0] - w[0], q[1] - w[1], q[2] - w[2]) > 1e-3; }); if (ring.length > 2) out.push({ n, p: ring, k: kind }); return out;
  };
  const corners = (solid) => { const o = []; for (const f of solid) for (const p of f.p) if (!o.some((q) => Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) + Math.abs(q[2] - p[2]) < 1e-3)) o.push(p); return o; };
  const span = (P, n) => { let a = 1e9, b = -1e9; for (const p of P) { const d = dot(p, n); if (d < a) a = d; if (d > b) b = d; } return [a, b]; };
  /** Do two solids touch? Looks for a face of either that has the other one completely in front of it. */
  const touch = (A, B, gap) => { for (let i = 0; i < 3; i++) if (A.lo[i] > B.hi[i] + gap || B.lo[i] > A.hi[i] + gap) return false; for (const [S, O] of [[A, B], [B, A]]) for (const f of S.f) if (span(O.v, f.n)[0] > dot(f.n, f.p[0]) + gap) return false; return true; };

  const taken = (all, p, gap) => { for (const o of all) { if (p[0] < o.lo[0] - gap || p[0] > o.hi[0] + gap || p[1] < o.lo[1] - gap || p[1] > o.hi[1] + gap || p[2] < o.lo[2] - gap || p[2] > o.hi[2] + gap) continue; let out = false; for (const f of o.f) if (dot(f.n, p) > dot(f.n, f.p[0]) + gap) { out = true; break; } if (!out) return true; } return false; };

  /** Some places are impossible: no point in space suits all three shapes. How much of each shape is that? With drop, those places are left out. */
  const judge = (A, B, F, drop) => {
    const R = A.R, rows = (s) => { const m = new Uint32Array(s.W * 8); for (let y = 0; y < s.H; y++) for (let x = 0; x < s.W; x++) if (s.ink[y * s.W + x]) m[x * 8 + (y >> 5)] |= 1 << (y & 31); return m; }, a = rows(A), b = rows(B), ya = new Uint32Array(a.length), yb = new Uint32Array(b.length), k = F.R / R; let lost = 0, all = 0;
    for (let v = 0; v < B.W; v++) for (let u = 0; u < A.W; u++) { const c = Math.min(F.H - 1, Math.floor((v + .5) * k)) * F.W + Math.min(F.W - 1, Math.floor((u + .5) * k)); if (!F.ink[c]) continue; let ok = 0; for (let i = 0; i < 8; i++) { const p = a[u * 8 + i], q = b[v * 8 + i]; ok |= p & q; ya[u * 8 + i] |= q; yb[v * 8 + i] |= p; } all++; if (!ok) { lost++; if (drop) { F.ink[c] = 0; F.left--; } } }
    const wall = (s, y) => { let n = 0; for (let j = 0; j < s.H; j++) for (let x = 0; x < s.W; x++) if (s.ink[j * s.W + x] && !(y[x * 8 + (j >> 5)] >>> (j & 31) & 1)) { n++; if (drop) { s.ink[j * s.W + x] = 0; s.left--; } } const r = n / s.total; if (drop) s.total = s.left; return r; }, out = [wall(A, ya), wall(B, yb), lost / all]; if (drop) F.total = F.left; return out;
  };

  /**
   * Finds a heap of blocks whose three shadows are exactly the three given shapes. left: seen along x. right: seen along z.
   * floor: seen from above, or null. Yields every block as it is found, so that a page can stay smooth in the meantime.
   */
  function pile(left, right, floor, r, { size = 1, tries = 9, gap = .7, patience = 90, enough = 1 } = {}) {
    const A = left, B = right, F = floor, X0 = B.w / 2, Z0 = A.w / 2, R = A.R, all = [], S3 = F ? [A, B, F] : [A, B];
    /* what no block could ever do is taken off the list */
    if (F) judge(A, B, F, true);
    const views = [[A, (p) => [Z0 - p[2], 50 - p[1]], (nx, ny, c) => [[0, -ny, -nx], c - nx * Z0 - ny * 50]], [B, (p) => [p[0] + X0, 50 - p[1]], (nx, ny, c) => [[nx, -ny, 0], c - nx * X0 - ny * 50]]]; if (F) views.push([F, (p) => [Z0 - p[2], p[0] + X0], (nx, ny, c) => [[ny, 0, -nx], c - nx * Z0 - ny * X0]]);
    const shape = () => { const k = r(), q = () => .75 + r() * .5; return (k < .30 ? [26, 26, 26] : k < .56 ? [54, 13, 13] : k < .80 ? [36, 30, 9] : k < .92 ? [70, 9, 9] : [15, 15, 15]).map((v) => v * q() * size); };
    const make = (seed, wide, turn) => {
      const [dx, dy, dz] = shape().map((v) => v * wide), q = [r.gauss(), r.gauss(), r.gauss()], ql = Math.hypot(...q) || 1, an = turn * (r() < .5 ? 1 : .3), s = Math.sin(an / 2) / ql, c = Math.cos(an / 2), [x, y, z] = q.map((v) => v * s), M = [[1 - 2 * (y * y + z * z), 2 * (x * y + z * c), 2 * (x * z - y * c)], [2 * (x * y - z * c), 1 - 2 * (x * x + z * z), 2 * (y * z + x * c)], [2 * (x * z + y * c), 2 * (y * z - x * c), 1 - 2 * (x * x + y * y)]];
      const ax = [0, 1, 2].sort(() => r() - .5), D = [dx, dy, dz], f0 = D.map(() => .15 + r() * .7); let solid = []; const at = (e) => { const p = seed.slice(); for (let i = 0; i < 3; i++) { const l = (e[i] - f0[i]) * D[i]; for (let k = 0; k < 3; k++) p[k] += M[ax[i]][k] * l; } return p; };
      const flip = dot(M[ax[0]], [M[ax[1]][1] * M[ax[2]][2] - M[ax[1]][2] * M[ax[2]][1], M[ax[1]][2] * M[ax[2]][0] - M[ax[1]][0] * M[ax[2]][2], M[ax[1]][0] * M[ax[2]][1] - M[ax[1]][1] * M[ax[2]][0]]) < 0;
      for (let i = 0; i < 3; i++) for (const e of [0, 1]) { const j = (i + 1) % 3, k = (i + 2) % 3, l = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => { const g = [0, 0, 0]; g[i] = e; g[j] = a; g[k] = b; return at(g); }); if ((e === 1) === flip) l.reverse(); solid.push({ n: M[ax[i]].map((v) => (e ? v : -v)), p: l, k: 0 }); }
      for (const [s2, to, plane] of views) { const [sx, sy] = to(seed), k = s2.at(sx, sy); if (!k) return null; const P = s2.polys[k - 1], n = P.length, o = Math.floor(r() * n); let reg = hull(corners(solid).map(to)); for (let i = 0; i < n; i++) { const a = P[(i + o) % n], b = P[(i + o + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey), nx = ey / l, ny = -ex / l, c2 = nx * a[0] + ny * a[1]; if (nx * sx + ny * sy > c2) continue; /* does the edge pass through what is left of the block? */ let t0 = 0, t1 = 1, out = false; for (let j = 0, m = reg.length; j < m && !out; j++) { const p = reg[j], w = reg[(j + 1) % m], ux = w[1] - p[1], uy = p[0] - w[0], d0 = ux * (a[0] - p[0]) + uy * (a[1] - p[1]), d1 = ux * (b[0] - p[0]) + uy * (b[1] - p[1]); if (d0 > 0 && d1 > 0) out = true; else if (d0 > 0) t0 = Math.max(t0, d0 / (d0 - d1)); else if (d1 > 0) t1 = Math.min(t1, d0 / (d0 - d1)); } if (out || t1 - t0 < 1e-4) continue; reg = cut2(reg, nx, ny, c2); if (reg.length < 3) return null; solid = saw(solid, ...plane(nx, ny, c2), 1); if (solid.length < 4) return null; } }
      const v = corners(solid); if (v.length < 4) return null; const lo = [0, 1, 2].map((i) => Math.min(...v.map((p) => p[i]))), hi = [0, 1, 2].map((i) => Math.max(...v.map((p) => p[i]))); return { f: solid, v, lo, hi };
    };
    let still = 0; const order = () => { const w = S3.map((s) => s.left); let k = r() * (w[0] + w[1] + (w[2] || 0)); for (let i = 0; i < S3.length; i++) if ((k -= w[i]) < 0) return i; return 0; };
    while (S3.some((s, i) => s.left > (i < 2 ? 0 : s.total * (1 - enough))) && all.length < 900 && still < patience + 300) {
      const k = order(), s = S3[k]; let c = Math.floor(r() * s.ink.length), n = 0; while (!(s.ink[c] && !s.seen[c]) && n++ < s.ink.length) c = (c + 7919) % s.ink.length; if (n > s.ink.length) { s.left = 0; continue; }
      const u = (c % s.W + .5) / R, v = (Math.floor(c / s.W) + .5) / R; let best = null, gain = 0; const late = still > patience / 3, crush = still > patience, m = all.length;
      for (let i = 0; i < tries; i++) {
        /* the third number is free: any depth at which all shapes agree */
        let seed = null, sc = -1; for (let j = 0; j < 14; j++) { const w = r(); let p, q; if (k === 0) { const b = (Math.floor(w * B.W) + .5) / R; if (!B.at(b, v) || (F && !F.at(u, b))) continue; p = [b - X0, 50 - v, Z0 - u]; q = !B.seen[Math.floor(v * R) * B.W + Math.floor(b * R)] + (F ? !F.seen[Math.floor(b * R) * F.W + Math.floor(u * R)] : 0); } else if (k === 1) { const a = (Math.floor(w * A.W) + .5) / R; if (!A.at(a, v) || (F && !F.at(a, u))) continue; p = [u - X0, 50 - v, Z0 - a]; q = !A.seen[Math.floor(v * R) * A.W + Math.floor(a * R)] + (F ? !F.seen[Math.floor(u * R) * F.W + Math.floor(a * R)] : 0); } else { const y = (Math.floor(w * A.H) + .5) / R; if (!A.at(u, y) || !B.at(v, y)) continue; p = [v - X0, 50 - y, Z0 - u]; q = !A.seen[Math.floor(y * R) * A.W + Math.floor(u * R)] + !B.seen[Math.floor(y * R) * B.W + Math.floor(v * R)]; } q += r() * .9; if (q > sc && taken(all, p, crush ? -1.5 : gap + .4)) q -= 3; if (q > sc) { sc = q; seed = p; } } if (!seed) continue;
        const b = make(seed, late ? .3 + r() * .5 : 1 - i / tries * .7, 1.5); if (!b) continue; if (!crush && all.some((o) => touch(o, b, late ? -.3 : gap))) continue;
        let g = 0, cuts = 0; for (const f of b.f) if (f.k) cuts++; for (const [s2, to] of views) cells(s2, (b['p' + S3.indexOf(s2)] = hull(b.v.map(to))), (q) => { if (!s2.seen[q]) g++; }); g *= late ? 1 : Math.pow(.80, cuts); if (g > gain) { gain = g; best = b; }
      }
      if (!best) { still++; continue; } still = 0; S3.forEach((s2, i) => { best['c' + i] = []; cells(s2, best['p' + i], (q) => { if (!s2.seen[q]) s2.left--; if (s2.seen[q] < 255) s2.seen[q]++; }); }); all.push(best);
    }
    /* blocks that nobody would miss go again */
    for (const b of all.slice().sort((p, q) => p.v.length - q.v.length)) {
      let need = false;
      S3.forEach((s, i) => { if (!need) cells(s, b['p' + i], (q) => { if (s.seen[q] < 2) need = true; }); });
      if (need) continue;
      S3.forEach((s, i) => cells(s, b['p' + i], (q) => { s.seen[q]--; }));
      all.splice(all.indexOf(b), 1);
    }
    return { all, bare: S3.map((s) => s.left / s.total) };
  }

  /** Blocks as triangles. Every triangle knows how far it is from the edge of its face and which way the face beyond it looks: that makes the soft edges. */
  const solid = (all, r) => {
    let n = 0; for (const b of all) for (const f of b.f) n += f.p.length * 3; const F = 16, mesh = new Float32Array(n * F), planes = []; let i = 0;
    const put = (p, nn, bend, c, s, h) => { mesh.set(p, i); mesh.set(nn, i + 3); mesh.set(bend, i + 6); mesh.set(c, i + 9); mesh[i + 12] = s[0]; mesh[i + 13] = s[1]; mesh[i + 14] = s[2]; mesh[i + 15] = h; i += F; }, same = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < .02;
    all.forEach((b, j) => {
      const c = [0, 1, 2].map((k) => b.v.reduce((s, p) => s + p[k], 0) / b.v.length), w = r(), tint = w < .40 ? 0 : w < .65 ? 1 : w < .80 ? 2 : w < .88 ? 3 : 4, luck = r(); planes.push(b.f.map((f) => [...f.n, dot(f.n, f.p[0])]));
      for (const f of b.f) {
        const m = [0, 1, 2].map((k) => f.p.reduce((s, p) => s + p[k], 0) / f.p.length), s = [j / all.length, tint + (f.k ? 8 : 0), luck];
        f.p.forEach((p, e) => {
          const q = f.p[(e + 1) % f.p.length]; let bend = [0, 0, 0]; for (const g of b.f) if (g !== f && g.p.some((a) => same(a, p)) && g.p.some((a) => same(a, q))) { const h = [0, 1, 2].map((k) => f.n[k] + g.n[k]), l = Math.hypot(...h) || 1; bend = h.map((v, k) => v / l - f.n[k]); break; }
          const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], a = [m[0] - p[0], m[1] - p[1], m[2] - p[2]], x = [a[1] * d[2] - a[2] * d[1], a[2] * d[0] - a[0] * d[2], a[0] * d[1] - a[1] * d[0]], h = Math.hypot(...x) / (Math.hypot(...d) || 1);
          put(m, f.n, bend, c, s, h); if (dot(x, f.n) > 0) { put(q, f.n, bend, c, s, 0); put(p, f.n, bend, c, s, 0); } else { put(p, f.n, bend, c, s, 0); put(q, f.n, bend, c, s, 0); }
        });
      }
    });
    return { mesh, planes, count: all.length };
  };
  const polys = (items) => items.flatMap(([d, x]) => outline(d).map((q) => q.map(([a, b]) => [a + x, b])));
  /* the shape on the floor has to be as long as one word and as wide as the other */
  const stretch = (p, w, h) => { const a = p.flat(), lo = [0, 1].map((k) => Math.min(...a.map((q) => q[k]))), hi = [0, 1].map((k) => Math.max(...a.map((q) => q[k]))); return p.map((q) => q.map(([x, y]) => [(x - lo[0]) / (hi[0] - lo[0]) * w, (y - lo[1]) / (hi[1] - lo[1]) * h])); };
  self.onmessage = ({ data: q }) => {
    const r = rand(q.seed), A = sheet(polys(q.left.items), q.left.w, 100, 1), B = sheet(polys(q.right.items), q.right.w, 100, 1);
    /* of all the shapes that could lie on the floor, take the one that asks for the least that is impossible */
    let best = null, least = .07; for (const f of q.floor) for (const t of f.turn) { const o = polys(f.items).map((l) => (t ? l.map(([x, y]) => [-y, x]) : l)), l = o.flat(), side = (k) => Math.max(...l.map((v) => v[k])) - Math.min(...l.map((v) => v[k])), odd = side(0) / side(1) * q.right.w / q.left.w, p = stretch(o, q.left.w, q.right.w), j = judge(A, B, sheet(p, q.left.w, q.right.w, .5)), c = (j[0] + j[1]) * 6 + j[2] + f.shy + (Math.max(odd, 1 / odd) - 1) * .02; if (c < least || q.floor.length + f.turn.length === 2) { least = c; best = { p, name: f.name }; } }
    const F = best && sheet(best.p, q.left.w, q.right.w, 1);
    const { all, bare } = pile(A, B, F, r, { size: q.size, tries: 8, patience: 12, enough: .996 }), out = solid(all, r); self.postMessage({ ...out, bare, floor: best?.name, wide: [q.left.w, q.right.w] }, [out.mesh.buffer]);
  };
}

/* ---------------------------------------------------------------- shaders */
/* a block at home, or somewhere on its way there: the graphics card moves them all */
const MOVE = `
layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN; layout(location = 2) in vec3 aB; layout(location = 3) in vec3 aC; layout(location = 4) in vec4 aS;
uniform mat3 uTurn; uniform float uForm, uSize, uFly, uCount, uLate; uniform sampler2D uOut;
vec3 spin(vec3 p, vec3 a, float t){ float c = cos(t), s = sin(t); return p * c + cross(a, p) * s + a * dot(a, p) * (1. - c); }
vec3 dice(float s){ return fract(sin(vec3(s * 91.7 + .3, s * 57.3 + 1.7, s * 33.1 + 4.2)) * 4375.85) * 2. - 1.; }
void place(out vec3 p, out vec3 n, out vec3 b){
  float k = clamp((uForm - mix(aS.z, aS.x, uLate) * .62) / .38, 0., 1.) * texelFetch(uOut, ivec2(int(aS.x * uCount + .5), 0), 0).r, m = 1. - k;
  float q = uFly * (m * m * m * 1.7 - m * m * .7), big = smoothstep(0., mix(1., .32, uFly), k); vec3 a = normalize(dice(aS.z) + .01), d = normalize(aC / vec3(120., 60., 90.) + dice(aS.z + 3.1) * .9 + vec3(.35, .3, .35)); float t = q * (2. + 3. * aS.z);
  p = spin(aP - aC, a, t) * big + aC + d * q * (95. + 120. * aS.z); n = spin(aN, a, t); b = spin(aB, a, t);
  float w = q * 1.25, c = cos(w), s = sin(w); mat3 g = mat3(c, 0., -s, 0., 1., 0., s, 0., c); p = uTurn * (g * p) * uSize; n = uTurn * (g * n); b = uTurn * (g * b);
}`;
const CAST_V = MOVE + `
uniform mat3 uSide; uniform float uSpan; out float vD;
void main(){ vec3 p, n, b; place(p, n, b); vec3 q = p * uSide; vD = q.z / uSpan * .25 + .5; gl_Position = vec4(q.xy / uSpan, -q.z / uSpan * .5, 1.); }`;
const CAST_F = `in float vD; void main(){ o = vec4(1., vD, 0., 1.); }`;

const SOFT = `
uniform sampler2D uM0, uM1, uM2; uniform float uSpan, uTexels;
vec2 disk(int i, float n){ float r = sqrt((float(i) + .5) / n), t = float(i) * 2.39996; return vec2(cos(t), sin(t)) * r; }`;

/* the room: three planes, found for each pixel, and on each of them one shadow */
const ROOM = GLSL.hash + GLSL.noise + SOFT + `
uniform vec3 uEye, uR, uU, uF, uBase[3]; uniform vec2 uMid; uniform float uLens, uWall, uFloor, uBlur, uLock, uFlash;
float shade(sampler2D m, vec2 q, float far, out float wide){
  vec2 uv = q / uSpan * .5 + .5, a = textureLod(m, uv, 4.6).rg; wide = 0.; for (int i = 0; i < 5; i++) wide += textureLod(m, uv + disk(i, 5.) * .035, 6.4).r * .13 + textureLod(m, uv + disk(i, 5.) * .06, 7.6).r * .07;
  /* the further the block is from the wall, the softer its shadow */
  float h = far + (a.r > .004 ? (a.g / a.r - .5) * 4. * uSpan : 0.), w = max(h, 30.) * uBlur / uSpan * .5, l = max(log2(w * uTexels * .62), 0.), s = 0.; for (int i = 0; i < 16; i++) s += textureLod(m, uv + disk(i, 16.) * w, l).r; return s / 16.;
}
void main(){
  vec3 d = uF * uLens + uR * (gl_FragCoord.x - uMid.x) + uU * (gl_FragCoord.y - uMid.y); d /= uLens; vec3 t = (vec3(-uWall, -uFloor, -uWall) - uEye) / d; if (t.x < 0.) t.x = 1e9; if (t.y < 0.) t.y = 1e9; if (t.z < 0.) t.z = 1e9; float n = min(t.x, min(t.y, t.z)); vec3 p = uEye + d * n; float wide, s; vec3 c; vec2 q;
  if (n == t.x) { q = vec2(-p.z, p.y); s = shade(uM0, q, uWall, wide); c = uBase[0]; } else if (n == t.z) { q = p.xy; s = shade(uM1, q, uWall, wide); c = uBase[1]; } else { q = vec2(p.x, -p.z); s = shade(uM2, q, uFloor, wide); c = uBase[2]; }
  /* corners are darker, with a fine line where the plaster meets */
  vec3 e = abs(p - vec3(-uWall, -uFloor, -uWall)); if (n == t.x) e.x = 1e4; else if (n == t.y) e.y = 1e4; else e.z = 1e4; float g = min(e.x, min(e.y, e.z)); vec3 k = exp(-e / 70.); float ao = 1. - .20 * (k.x + k.y + k.z) - .10 * exp(-g / 9.) - .16 * exp(-g * g / 2.2);
  float skin = (vnoise(q * .012 + 3.) - .5) * .05 + (vnoise(q * .55) - .5) * .012 + (vnoise(q * 1.7 + 9.) - .5) * .010; c *= (1. + skin) * pow(vec3(mix(.80, 1.04, exp(-dot(q, q) / 130000.)) * ao), vec3(1.05, 1.18, .80));
  /* once the words are found, the last pinholes between the blocks close */
  s = smoothstep(.015, mix(.985, .68, uLock), s); vec3 dark = mix(vec3(.225, .165, .47), vec3(.150, .098, .36), uLock); float rim = s * (1. - s);
  c *= mix(vec3(1. + uFlash * .10) - wide * vec3(.17, .19, .10), dark * (1. + .35 * (1. - wide)), s); c += uBase[1] * vec3(.55, .02, -.12) * rim * .8;
  o = vec4(srgb(clamp(c, 0., 1.)) + (hash12(gl_FragCoord.xy) - .5) / 255., 1.);
}`.replace('void main(){', GLSL.tone + 'void main(){');

const BLOCK_V = MOVE + `
uniform mat4 uView; out vec3 vP, vN, vB, vI, vL;
void main(){ vec3 p, n, b; place(p, n, b); vP = p; vN = n; vB = b; vI = vec3(aS.w, aS.y, aS.z); vL = aP - aC; gl_Position = uView * vec4(p, 1.); }`;
const BLOCK_F = 'precision highp sampler2DShadow;\n' + GLSL.hash + GLSL.noise + GLSL.tone + SOFT + `
in vec3 vP, vN, vB, vI, vL; uniform sampler2DShadow uD0, uD1, uD2; uniform vec3 uEye, uInk[6]; uniform float uFlash;
float sun(sampler2DShadow m, sampler2D c, vec3 q){
  vec2 uv = q.xy / uSpan * .5 + .5, f = textureLod(c, uv, 1.5).rg; float gap = f.r > .01 ? max((f.g / f.r - .5) * 4. * uSpan - q.z, 0.) : 0., w = clamp(gap * .011, .22, 1.9) / uSpan * .5, z = .5 - (q.z + .35) / uSpan * .25, s = 0.;
  for (int i = 0; i < 9; i++) s += texture(m, vec3(uv + disk(i, 9.) * w, z)); return s / 9.;
}
/* how deep in the heap, seen from one side */
float deep(sampler2D c, vec3 q, float l, float k){ vec2 f = textureLod(c, q.xy / uSpan * .5 + .5, l).rg; return f.r * smoothstep(0., k, (f.g / max(f.r, .01) - .5) * 4. * uSpan - q.z); }
void main(){
  float kind = floor(vI.y + .5), cut = step(7.5, kind); int tint = int(kind - cut * 8. + .5); vec3 n = normalize(vN), b = normalize(n + vB * smoothstep(2.1, 0., vI.x)), p = vP + n * .5, V = normalize(uEye - vP);
  vec3 q0 = vec3(-p.z, p.y, p.x), q1 = vec3(p.x, p.y, p.z), q2 = vec3(p.x, -p.z, p.y);
  vec3 l = max(vec3(b.x, b.z, b.y), 0.) * step(vec3(.001), vec3(n.x, n.z, n.y)); if (l.x > 0.) l.x *= sun(uD0, uM0, q0); if (l.y > 0.) l.y *= sun(uD1, uM1, q1); if (l.z > 0.) l.z *= sun(uD2, uM2, q2);
  float in1 = deep(uM0, q0, 3., 16.) + deep(uM1, q1, 3., 16.) + deep(uM2, q2, 3., 16.), in2 = deep(uM0, q0, 5.2, 90.) + deep(uM1, q1, 5.2, 90.) + deep(uM2, q2, 5.2, 90.), ao = (1. - .16 * in1) * (1. - .24 * in2); ao = max(ao, .10);
  vec3 a = tint == 0 ? uInk[0] : tint == 1 ? uInk[1] : tint == 2 ? uInk[2] : tint == 3 ? uInk[3] : uInk[4]; a *= .93 + .14 * vI.z;
  /* paint outside, and raw wood where the saw went through */
  if (cut > .5) { vec3 g = normalize(fract(sin(vec3(vI.z * 91.7, vI.z * 57.3 + 1.7, vI.z * 33.1 + 4.2)) * 4375.85) - .5), h = normalize(cross(g, vec3(.31, .83, .46))); float r = length(vec2(dot(vL, h), dot(vL, cross(g, h))) + vec2(17., 9.)) + (vnoise(vec2(dot(vL, g) * .10, vI.z * 40.)) - .5) * 5., y = vnoise(vec2(r * 1.15, vI.z * 9.)); a = uInk[5] * (.90 + .16 * y - .07 * smoothstep(.62, .80, y) + .05 * (vnoise(vec2(r * 6., dot(vL, g) * .25)) - .5)); }
  a = mix(a, a * 1.04 + .03, smoothstep(1.4, .2, vI.x));
  vec3 sky = mix(vec3(.30, .25, .52), vec3(.62, .56, .88), b.y * .5 + .5) * .52, key = l.x * vec3(1.02, .93, .90) * .62 + l.y * vec3(.90, .92, 1.06) * .50 + l.z * vec3(1.02, .99, 1.02) * .82;
  vec3 c = a * (key * (1. + uFlash * .12) + sky * ao * ao); vec3 g = vec3(0.); g += l.x * pow(max(dot(b, normalize(V + vec3(1., 0., 0.))), 0.), 40.) + l.y * pow(max(dot(b, normalize(V + vec3(0., 0., 1.))), 0.), 40.) + l.z * pow(max(dot(b, normalize(V + vec3(0., 1., 0.))), 0.), 40.); c += g * .10; c += pow(1. - max(dot(b, V), 0.), 4.) * vec3(.30, .26, .50) * .22 * ao;
  o = vec4(srgb(clamp(c / (1. + max(c - .82, 0.) * .5), 0., 1.)), 1.);
}`;

/* the three lights: across, up, towards the light */
const SIDES = [[[0, 0, -1], [0, 1, 0], [1, 0, 0]], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[1, 0, 0], [0, 0, -1], [0, 1, 0]]].map((m) => m.flat());
const linear = (h) => [1, 3, 5].map((i) => ((parseInt(h.slice(i, i + 2), 16) / 255 + .055) / 1.055) ** 2.4);
/* what can lie on the floor under a visitor's words. shy: how much worse the others have to be before it is used */
const FLOORS = {
  heart: { d: 'M50 92L8 48A26 26 0 0 1 50 14A26 26 0 0 1 92 48Z', say: 'a heart', shy: 0 }, star: { d: 'M50 0L65 34L100 38L74 62L81 98L50 80L19 98L26 62L0 38L35 34Z', say: 'a star', shy: .002 }, arrow: { d: 'M0 0L0 84L22 63L39 100L58 91L41 56L70 54Z', say: 'an arrow', shy: .006 }, bolt: { d: 'M58 0L8 58L44 58L34 100L92 38L56 38L78 0Z', say: 'a bolt', shy: .004 },
  spark: { d: 'M50 0L62 38L100 50L62 62L50 100L38 62L0 50L38 38Z', say: 'a spark', shy: .008 }, moon: { d: 'M62 0A50 50 0 1 0 62 100A58 58 0 0 1 62 0Z', say: 'a moon', shy: .008 }, drop: { d: 'M50 0L84 52A38 38 0 1 1 16 52Z', say: 'a drop', shy: .008 }, house: { d: 'M50 0L100 46L84 46L84 100L16 100L16 46L0 46Z', say: 'a house', shy: .008 }, tree: { d: 'M50 0L82 40L68 40L100 80L60 80L60 100L40 100L40 80L0 80L32 40L18 40Z', say: 'a tree', shy: .010 },
};
const SETS = [{ left: 'RAY', right: 'AI', floor: '32', size: 1.45, seed: 3 }, { left: 'RAY', right: 'WEB', floor: 'JS', turn: 1, size: 1.6, seed: 14 }, { left: 'RAY', right: 'SEE', floor: '3D', size: 1.6, seed: 7 }, { left: 'RAY', right: 'ART', floor: 'arrow', size: 1.6, seed: 6 }];

start(async () => {
  const { ui, me, sound, hint } = room(), clean = params.has('clean'); window.__ready = false;
  const stage = new Stage({ budget: 4, min: .55 }), cv = stage.canvas, P = stage.pointer, gl = context(cv, { antialias: true, depth: true });
  const G = { cast: new Program(gl, CAST_F, CAST_V), room: new Program(gl, ROOM), block: new Program(gl, BLOCK_F, BLOCK_V) };
  cv.tabIndex = 0; cv.setAttribute('aria-label', 'A heap of blocks hangs in the corner of a room and throws a shadow on each wall and on the floor. Drag or use the arrow keys to turn it until the shadows are words.');

  /* ---------------------------------------------------------------- ask the finder */
  const words = (w, gap) => { const L = layout(w, gap); return { items: L.items.filter((g) => g.d).map((g) => [g.d, g.x]), w: L.width }; };
  const ask = (() => {
    let port, busy = null; const jobs = [], next = () => { if (busy || !jobs.length) return; busy = jobs.shift(); port.send(busy.q); }, done = (r) => { const b = busy; busy = null; b.ok(r); next(); };
    try { const w = new Worker(URL.createObjectURL(new Blob([`(${finder})(self)`], { type: 'text/javascript' }))); w.onmessage = (e) => done(e.data); port = { send: (q) => w.postMessage(q) }; } catch { const s = { postMessage: done }; finder(s); port = { send: (q) => stage.after(.05, () => s.onmessage({ data: q })) }; }
    return (set, first) => new Promise((ok) => { const shape = (n) => ({ name: n, turn: set.floor ? [set.turn ?? 0] : [0, 1], shy: FLOORS[n]?.shy ?? .012, items: FLOORS[n] ? [[FLOORS[n].d, 0]] : words(n, 0).items }), job = { q: { left: words(set.left, 3), right: words(set.right, set.floor ? 0 : 3), floor: (set.floor ? [set.floor] : [...Object.keys(FLOORS), 'HI', '32']).map(shape), seed: set.seed, size: set.size }, ok }; if (first) jobs.unshift(job); else jobs.push(job); next(); });
  })();
  const heap = (set, r) => {
    const vao = gl.createVertexArray(), buf = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, r.mesh, gl.STATIC_DRAW); [3, 3, 3, 3, 4].reduce((o, n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 64, o); return o + n * 4; }, 0); gl.bindVertexArray(null);
    const out = new Float32Array(r.count).fill(1), size = Math.min(1, 262 / Math.max(...r.wide), 412 / (r.wide[0] + r.wide[1])); return { set: { ...set, floor: r.floor }, vao, buf, n: r.mesh.length / 16, planes: r.planes, count: r.count, bare: r.bare, size, reach: Math.hypot(r.wide[0], r.wide[1], 100) / 2 * size, out, back: new Float32Array(r.count), pulled: 0, tex: texture(gl, null, { w: r.count, h: 1, format: 'r32f', filter: gl.NEAREST, data: out }), form: 0, late: 1, free() { gl.deleteVertexArray(vao); gl.deleteBuffer(buf); gl.deleteTexture(this.tex.tex); } };
  };

  /* ---------------------------------------------------------------- three pictures of the heap, one from each light */
  const N = Math.min(innerWidth, innerHeight) < 600 ? 1024 : 1536, maps = SIDES.map(() => {
    const c = target(gl, N, N, { format: 'rgba8', mip: true }), d = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, d); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, N, N, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, c.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, d, 0); return { c, d };
  });

  /* ---------------------------------------------------------------- the camera: a long lens looking into the corner */
  let W = 1, H = 1, small = false, wall = 300, floor = 228, ppu = 1.5, mid = [0, 0], look = [0, 0]; const DIST = 1500, eye = [0, 0, 0], R = [0, 0, 0], U = [0, 0, 0], F = [0, 0, 0], view = new Float32Array(16), turn = new Float32Array(9);
  stage.onResize((w, h) => { W = w; H = h; small = w < 720 && h > w * .8; const flat = !small && !clean && h < 520; wall = small ? 232 : 296; floor = small ? 290 : 226; const lab = small && h < 520 ? document.querySelector('.label')?.getBoundingClientRect() : null, foot = lab ? (lab.height ? h - lab.top : 24) : 214;   /* half a phone, the keyboard has the rest: the heap takes what the fields and the title leave */
    ppu = small ? Math.max(.1, Math.min(w / 500, (h - 116 - foot) / 520)) : clean ? Math.min(w / 700, (h - 56) / 470) : flat ? (h - 118) / 482 : Math.min(w / 640, (h - 152) / 482); mid = small ? [w / 2, (clean ? h : h + 149 - foot) / 2 - 58 * ppu] : clean ? [w / 2, h / 2 - 29 * ppu] : flat ? [w / 2 + 92, h - 74 - 270 * ppu] : [w / 2 + (w < 1180 ? 70 : 0), h - 90 - 270 * ppu]; });
  const aim = () => {
    const a = Math.PI / 4 + look[0], e = (small ? .70 : .59) + look[1], ca = Math.cos(a), sa = Math.sin(a), ce = Math.cos(e), se = Math.sin(e), L = DIST * ppu, n = DIST - 900, f = DIST + 1600;
    F[0] = -sa * ce; F[1] = -se; F[2] = -ca * ce; R[0] = ca; R[1] = 0; R[2] = -sa; U[0] = -sa * se; U[1] = ce; U[2] = -ca * se; for (let i = 0; i < 3; i++) eye[i] = -F[i] * DIST;
    const x = 2 * L / W, y = 2 * L / H, ox = 2 * mid[0] / W - 1, oy = 1 - 2 * mid[1] / H, z = (f + n) / (f - n), er = -(R[0] * eye[0] + R[1] * eye[1] + R[2] * eye[2]), eu = -(U[0] * eye[0] + U[1] * eye[1] + U[2] * eye[2]), ef = -(F[0] * eye[0] + F[1] * eye[1] + F[2] * eye[2]);
    for (let i = 0; i < 4; i++) { const r = i < 3 ? R[i] : er, u = i < 3 ? U[i] : eu, k = i < 3 ? F[i] : ef; view[i * 4] = r * x + k * ox; view[i * 4 + 1] = u * y + k * oy; view[i * 4 + 2] = k * z - (i === 3 ? 2 * f * n / (f - n) : 0); view[i * 4 + 3] = k; }
  };
  /* the heap turns about the vertical and tips towards the viewer */
  const pose = (yaw, tip) => { const c = Math.cos(yaw), s = Math.sin(yaw), k = Math.SQRT1_2, ct = Math.cos(tip), st = Math.sin(tip), A = [[c, 0, -s], [0, 1, 0], [s, 0, c]], ax = [k, 0, -k]; A.forEach((v, i) => { const d = (ax[0] * v[0] + ax[2] * v[2]) * (1 - ct), x = ax[1] * v[2] - ax[2] * v[1], y = ax[2] * v[0] - ax[0] * v[2], z = ax[0] * v[1] - ax[1] * v[0]; turn[i * 3] = v[0] * ct + x * st + ax[0] * d; turn[i * 3 + 1] = v[1] * ct + y * st; turn[i * 3 + 2] = v[2] * ct + z * st + ax[2] * d; }); };

  /* ---------------------------------------------------------------- sounds */
  const knock = (g = .3, p = 0, when = 0, f = 320 + Math.random() * 260) => { sound.tone({ f, to: f * .72, type: 'triangle', a: .001, d: .07, g, pan: p, when, wet: .12 }); sound.noise({ d: .02, g: g * .5, type: 'bandpass', f: f * 5, q: 1.2, pan: p, when }); };
  const clack = () => { knock(.55, 0, 0, 210); knock(.35, 0, .045, 330); [294, 440, 587].forEach((f, i) => sound.tone({ f, type: 'sine', a: .012, d: 1.1, g: .07, pan: (i - 1) * .4, when: .05 + i * .03, wet: .5 })); };
  const rattle = (n, d, at = 0) => { for (let i = 0; i < n; i++) knock(.05 + Math.random() * .12, Math.random() * 1.4 - .7, at + Math.random() * d); };

  /* ---------------------------------------------------------------- the game */
  let now = null, old = null, yaw = 0, tip = 0, sy = 0, st = 0, vy = 0, vt = 0, locked = false, lock = 0, flash = 0, act = 'turn', since = 0, from = 0, to = 0, last = 0, held = false, moved = 0, at = 0, tick = 0, span = 160; const r = rng(17), ready = new Map(), sine = (x) => (1 - Math.cos(Math.PI * clamp(x))) / 2, ease5 = (x) => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };
    const go = (a) => { act = a; since = 0; }, prepare = (i) => { const s = SETS[i % SETS.length]; if (!ready.has(s)) ready.set(s, ask(s).then((d) => heap(s, d))); return ready.get(s); };
  const swap = (h, end, then) => { if (old) { if (old.own) old.free(); old = null; } old = now; now = h; now.form = 0; now.late = 1; if (old) old.late = 0; now.out.fill(1); now.back.fill(0); now.pulled = 0; now.tex.update(now.out); locked = false; from = yaw; to = end; vy = vt = 0; act = 'swap'; since = 0; after = then; if (old) { sound.noise({ d: 1.1, a: .3, g: .10, type: 'bandpass', f: 500, to: 1900, q: .7, wet: .3 }); rattle(16, 1.1); } rattle(26, 1.5, old ? 1.1 : .2); };
  let after = 'turn', spot = 0, loading = false;
  const another = async (end, then) => { if (loading) return; loading = true; spot = (spot + 1) % SETS.length; const h = await prepare(spot); loading = false; swap(h, end, then); hint(me.hint); if (!mine && document.activeElement !== L && document.activeElement !== Rr) { L.value = h.set.left; Rr.value = h.set.right; } prepare(spot + 1); };

  /* ---------------------------------------------------------------- controls */
  const field = (side, v) => { const i = el('input', { type: 'text', maxLength: 5, value: v, className: 'heap-word', autocomplete: 'off', spellcheck: false, 'aria-label': `Word on the ${side} wall`, oninput: () => { mine = true; const t = i.value.toUpperCase(), k = [...t].filter((c) => /[A-Z0-9]/.test(c) && GLYPHS[c]?.d).join(''); if (k !== i.value) { if (t.includes('Q')) hint('These letters have no Q yet.'); i.value = k; } } }); i.setAttribute('autocapitalize', 'characters'); return i; };
  let mine = false; const L = field('left', 'RAY'), Rr = field('right', 'AI'), build = el('button', { type: 'submit', className: 'chip heap-go' }, 'Build it'), more = el('button', { type: 'button', className: 'chip', onclick: () => { mine = false; another((r() < .5 ? -1 : 1) * r.range(1.7, 2.6), 'free'); } }, 'Another pair');
  const form = el('form', { className: 'heap-dock', onsubmit: async (e) => {
    e.preventDefault(); if (loading) return; const a = L.value || 'RAY', b = Rr.value || 'AI'; L.value = a; Rr.value = b; loading = true; build.disabled = true; hint('Working out the blocks.'); L.blur(); Rr.blur(); mine = false;
    const set = { left: a, right: b, size: 1.7, seed: (a + b).split('').reduce((s, c) => (s * 31 + c.charCodeAt(0)) | 0, 7) };
    const h = heap(set, await ask(set, true)); h.own = true; loading = false; build.disabled = false; swap(h, 0, 'show'); from = yaw + (yaw < 0 ? -1 : 1) * .001; const f = FLOORS[h.set.floor]?.say ?? h.set.floor; hint(`${h.count} blocks for ${a} and ${b}${f ? `, and ${f} on the floor` : ''}.`);
  } }, el('label', { className: 'heap-pair' }, el('span', {}, 'Left'), L), el('label', { className: 'heap-pair' }, el('span', {}, 'Right'), Rr), build, more);
  ui.classList.add('heap'); if (!clean) ui.append(form);
  cv.addEventListener('keydown', (e) => { const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (k) { e.preventDefault(); if (act !== 'free') { yaw = sy; tip = st; act = 'free'; } locked = false; vy += k[0] * .62; vt += k[1] * .5; last = stage.t; tick = .25; } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); more.click(); } });

  /* pull a block out: which one is under the pointer? */
  const pick = () => {
    if (!now || now.form < 1) return -1; const L2 = DIST * ppu, d = [0, 1, 2].map((i) => F[i] + R[i] * (P.x - mid[0]) / L2 - U[i] * (P.y - mid[1]) / L2), inv = (v) => [0, 1, 2].map((i) => (turn[i * 3] * v[0] + turn[i * 3 + 1] * v[1] + turn[i * 3 + 2] * v[2])), o = inv(eye).map((v) => v / now.size), q = inv(d); let best = -1, near = 1e9;
    now.planes.forEach((b, j) => { if (now.out[j] < .5) return; let a = -1e9, z = 1e9; for (const [x, y, w, c] of b) { const n = x * q[0] + y * q[1] + w * q[2], s = c - x * o[0] - y * o[1] - w * o[2]; if (Math.abs(n) < 1e-9) { if (s < 0) { z = -1e9; break; } } else if (n > 0) z = Math.min(z, s / n); else a = Math.max(a, s / n); } if (a < z && a < near) { near = a; best = j; } }); return best;
  };
  const pull = () => { const i = pick(); if (i < 0) return false; now.back[i] = 6; now.pulled++; knock(.5, (P.u - .5) * 1.4, 0, 420); sound.tone({ f: 300, to: 720, type: 'sine', a: .005, d: .16, g: .12, pan: (P.u - .5) * 1.4 }); if (locked) hint('Every block is needed. It comes back in a moment.'); return true; };

  const wrap = (a) => a - TAU * Math.round(a / TAU), snap = () => { locked = true; flash = 1; clack(); if (P.user && now && !now.own) hint(`${now.count} blocks, three shadows. ${P.type === 'touch' ? 'Tap' : 'Click'} one to pull it out.`); };
  const step = (dt, t) => {
    const still = calm(); since += dt; flash = damp(flash, 0, 2.2, dt); tick -= dt;
    if (P.pressed) { held = true; moved = 0; at = t; vy = vt = 0; yaw = wrap(sy); tip = st; if (act !== 'swap') act = 'free'; else after = 'free'; }
    if (held && P.down) { moved += Math.abs(P.dx) + Math.abs(P.dy); if (moved > 4 && act !== 'swap') { yaw += P.dx * .0074; tip = clamp(tip + P.dy * .0050, -.75, .75); vy = damp(vy, P.dx * .0074 / dt, 18, dt); if (locked && Math.hypot(wrap(yaw), tip) > .24) { locked = false; knock(.25, 0, 0, 260); hint(me.hint); } } last = t; }
    if (held && !P.down) { held = false; last = t; if (moved < 6 && t - at < .4) pull(); if (locked) { yaw = tip = vy = 0; } }
    if (P.user && P.idle > 14 && act === 'free' && !held) { if (locked) go('hold'); else { from = wrap(sy); go('turn'); } }
    if (act === 'free' && !held && !locked) { yaw += vy * dt; tip += vt * dt; vy *= Math.exp(-2.4 * dt); vt *= Math.exp(-4 * dt); if (tick < 0) tip = damp(tip, 0, 2.2, dt); }
    if (act === 'turn') { const k = 1 - ease5(since / (still ? 1.2 : 3.9)); yaw = from * k; tip = (.16 + Math.sin(t * 1.1) * .10) * k * (still ? 0 : 1); if (since > 5 && !locked) go('free'); }
    if (act === 'hold' && since > (still ? 9 : t < 8 ? 2.5 : 3.3)) { if (!loading) another((r() < .5 ? -1 : 1) * r.range(1.8, 2.5), 'turn'); act = 'wait'; }
    if (act === 'swap') { const T = still ? .01 : after === 'show' ? 2.9 : 1.9, k = sine(since / T); yaw = after === 'show' ? lerp(from, TAU * Math.round((from + 5.2) / TAU), ease5(since / T)) : lerp(from, to, k); tip = damp(tip, 0, 4, dt); if (since > T && now.form >= 1) { yaw = wrap(yaw); sy = wrap(sy); if (after === 'show') { snap(); go(P.user ? 'free' : 'hold'); } else { from = yaw; go(after === 'free' ? 'free' : 'turn'); } } }
    /* near enough: it lets itself be pulled in */
    if (!locked && act !== 'swap' && act !== 'wait' && now?.form >= 1 && Math.hypot(wrap(yaw), tip) < .155 && Math.abs(vy) < 2.4) { snap(); if (act === 'turn') go('hold'); if (!held) { yaw = tip = vy = 0; } }
    const g = locked ? .16 : 1, ty = locked ? wrap(yaw) * g : yaw, tt = tip * g; if (locked && Math.abs(sy) > Math.PI) sy = wrap(sy); const w = act === 'swap' ? 1e3 : locked ? 13 : held ? 30 : 60; sy = damp(sy, ty, w, dt); st = damp(st, tt, Math.min(w, 60), dt);
    if (now) { now.form = Math.min(1, now.form + dt / (still ? .35 : old || act === 'swap' ? 2.3 : 1e-3)); if (old) { old.form = Math.max(0, old.form - dt / (still ? .3 : 1.35)); if (old.form <= 0) { if (old.own) old.free(); old = null; } }
      if (now.pulled) { let any = 0; for (let i = 0; i < now.count; i++) { const b = now.back[i]; if (b > 0) now.back[i] = Math.max(0, b - dt); const v = b > 0 ? 0 : 1; if (now.out[i] !== v) now.out[i] = b > 0 ? Math.max(0, now.out[i] - dt * 1.9) : Math.min(1, now.out[i] + dt * 1.5); if (b > 0 || now.out[i] < 1) any++; } now.tex.update(now.out); now.pulled = any; } }
    lock = damp(lock, locked && now.form >= 1 ? 1 : 0, locked ? 7 : 10, dt); const px = P.user && P.type !== 'touch' && !still ? (P.u - .5) : 0, py = P.user && P.type !== 'touch' && !still ? (P.v - .5) : 0, dr = still ? 0 : 1; if (!held) { look[0] = damp(look[0], -px * .10 + Math.sin(t * .31) * .022 * dr, 2.5, dt); look[1] = damp(look[1], py * .06 + Math.sin(t * .23 + 1) * .012 * dr, 2.5, dt); }
    cv.style.cursor = held ? 'grabbing' : 'grab';
  };

  /* ---------------------------------------------------------------- draw */
  const INK = new Float32Array(['#f3eefa', '#c0b1ee', '#7c66dc', '#3f2c74', '#ff6a4a', '#f0c8a4'].flatMap(linear)), BASE = new Float32Array(['#e2daf3', '#d3c8ed', '#ece6f8'].flatMap(linear)), units = [8, 9, 10];
  const show = (h, p) => { p.set({ uTurn: turn, uForm: h.form, uSize: h.size, uFly: calm() ? 0 : 1, uCount: h.count, uLate: h.late, uOut: h.tex }); gl.bindVertexArray(h.vao); gl.drawArrays(gl.TRIANGLES, 0, h.n); };
  const draw = () => {
    aim(); pose(sy, st); const wide = Math.max(now.form < 1 ? 1 - now.form : 0, old ? 1 : 0, now.pulled ? .6 : 0), want = Math.max(now.reach, old?.reach ?? 0) + 6 + (calm() ? 0 : wide * 190); span = want > span ? want : damp(span, want, 5, stage.dt); if (now.form >= 1 && !old && !now.pulled && span - want < 4) span = want;
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.clearColor(0, 0, 0, 0); G.cast.use(); maps.forEach((m, i) => { gl.bindFramebuffer(gl.FRAMEBUFFER, m.c.fb); gl.viewport(0, 0, N, N); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); G.cast.set({ uSide: SIDES[i], uSpan: span }); show(now, G.cast); if (old) show(old, G.cast); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, m.c.tex); gl.generateMipmap(gl.TEXTURE_2D); });
    const pr = cv.width / W, light = { uM0: maps[0].c, uM1: maps[1].c, uM2: maps[2].c, uSpan: span, uTexels: N, uFlash: flash }; gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); gl.clear(gl.DEPTH_BUFFER_BIT);
    pass(gl, G.room, { ...light, uEye: eye, uR: R, uU: U, uF: F, uBase: BASE, uMid: [mid[0] * pr, (H - mid[1]) * pr], uLens: DIST * ppu * pr, uWall: wall, uFloor: floor, uBlur: lerp(.0105, .0036, lock), uLock: lock });
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); G.block.use().set({ ...light, uView: view, uEye: eye, uInk: INK }); maps.forEach((m, i) => { gl.activeTexture(gl.TEXTURE0 + units[i]); gl.bindTexture(gl.TEXTURE_2D, m.d); gl.uniform1i(G.block.at[i], units[i]); }); show(now, G.block); if (old) show(old, G.block); gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST);
  };

  const first = prepare(0); now = await first; now.form = 1; await warm(); G.block.at = ['uD0', 'uD1', 'uD2'].map((n) => gl.getUniformLocation(G.block.p, n));
  if (calm()) { yaw = sy = 0; from = 0; locked = true; lock = 1; act = 'hold'; } else { yaw = sy = from = -2.15; tip = st = .2; }
  window.__room = { SETS, ready, stopHere(s) { SETS.splice(0, SETS.length, ...s); ready.clear(); spot = -1; },  get now() { return now; }, get yaw() { return sy; }, get locked() { return locked; }, get act() { return act; }, get span() { return span; }, set(y, p = 0) { act = 'still'; locked = !y && !p; yaw = sy = y; tip = st = p; vy = vt = 0; }, another, L, Rr, form, pick, pull };
  stage.run((dt, t) => { step(dt, t); draw(); }); window.__ready = true; prepare(1);
});
