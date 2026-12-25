/*
 * Everything drawn with a line: the pencil sketch and the wireframe. Both are real three-dimensional curves, put on
 * the paper with the same camera Blender uses for the film, so one picture slides into the next.
 */
import { D, HEAD, LETTERS, at3, TILT } from './lamp.js';
import { clamp, noise, rng, smooth, TAU } from '../../engine/math.js';

const L = D.dims, Z0 = L.foot_h, ZT = Z0 + L.base_h, R = L.shade_r, BX = L.stem_x, BZ = L.ball_z;
const INK = '#2a2826', RED = '#d9402a';
const out = [0, 0, 0];
const put = (x, y, z) => { out[0] = x; out[1] = y; out[2] = z; };
const v3 = (a) => { out[0] = a[0]; out[1] = a[1]; out[2] = a[2]; };

/* ------------------------------------------------------------------ handwriting: single strokes on a 10 by 14 grid */
const ring = (cx, cy, rx, ry, n = 14, a0 = 1.9) => Array.from({ length: n + 1 }, (_, i) => [cx + rx * Math.cos(a0 + (i / n) * TAU), cy + ry * Math.sin(a0 + (i / n) * TAU)]);
const HAND = {
  0: [ring(4.6, 7, 3.7, 7)], 1: [[[2, 11], [5, 14], [5, 0]]], 2: [[[1, 11], [2.4, 13.4], [5.2, 14], [7.8, 12.4], [7.7, 9.6], [5, 5.4], [1, 0], [8.8, .3]]],
  3: [[[1.2, 12.8], [4, 14], [7.3, 13], [7.7, 10.4], [6, 8.2], [3.6, 7.6], [6.8, 7], [8.5, 4.4], [7.2, 1], [4, 0], [1, 1.4]]],
  5: [[[8, 14], [2.2, 13.8], [1.6, 8], [4.6, 9], [7.8, 7.6], [8.6, 4.2], [6.6, .8], [3.6, 0], [1, 1.4]]],
  9: [[[8, 10.6], [6.4, 13.6], [3.6, 14], [1.4, 11.6], [1.7, 8.5], [4.6, 7], [7.4, 8.6], [8, 10.6], [7.8, 5], [6, 0]]],
  c: [[[7.2, 7.4], [5, 9], [2.6, 8], [1.4, 4.6], [2.6, 1.1], [5, 0], [7.4, 1.5]]], m: [[[1, 9], [1, 0], [1, 6.4], [3, 9], [5, 8.4], [5.4, 0], [5.5, 6.4], [7.6, 9], [9.4, 8.2], [9.9, 0]]],
  'Ø': [ring(5, 6.6, 4.2, 5.6), [[.8, -.8], [9.4, 14]]], '°': [ring(2.6, 12, 1.9, 1.9, 9)], ' ': [],
};

/* ------------------------------------------------------------------ the strokes */
const T = [];
/** t0..t1 when it is drawn (in scroll stages), w width, a darkness, n points, f(s, view) leaves a point in out. */
const S = (t0, t1, w, a, n, f, o = {}) => T.push({ t0, t1, w, a, n, f, seed: T.length * 7.31, dash: 0, twice: a > .4, ...o });
const line = (a, b, over = 0) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; return (s) => { const k = -over + s * (1 + 2 * over); put(a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k); }; };
const circle = (x, y, z, r, a0 = 0, a1 = TAU * 1.04) => (s) => { const a = a0 + (a1 - a0) * s; put(x + r * Math.cos(a), y + r * Math.sin(a), z); };
const disc = (r, z, a0 = 0, a1 = TAU * 1.04) => (s) => { const a = a0 + (a1 - a0) * s; v3(at3(HEAD, r * Math.cos(a), r * Math.sin(a), z)); };
const beside = (x, y, z, r, k) => (s, v) => put(x + v.r[0] * r * k, y + v.r[1] * r * k, z[0] + (z[1] - z[0]) * s);

// table and axes
S(.16, .30, 1.0, .34, 26, line([-.26, 0, 0], [.64, 0, 0]), { dash: 1 });
S(.20, .34, 1.0, .34, 20, line([0, 0, -.03], [0, 0, .60]), { dash: 1 });
S(.24, .36, .8, .22, 14, line([BX, 0, -.02], [BX, 0, .60]));
// the box the base is drawn in
{ const q = L.base_r, c = [[-q, -q], [q, -q], [q, q], [-q, q]];
  for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; S(.27 + i * .012, .36 + i * .012, .8, .24, 10, line([...a, 0], [...b, 0], .16)); S(.31 + i * .012, .40 + i * .012, .8, .2, 10, line([...a, ZT], [...b, ZT], .12)); S(.33 + i * .01, .39 + i * .01, .7, .18, 4, line([...a, 0], [...a, ZT], .5)); }
  S(.33, .42, .7, .16, 10, line([-q, -q, 0], [q, q, 0], .05)); S(.34, .43, .7, .16, 10, line([-q, q, 0], [q, -q, 0], .05)); }
// base
S(.36, .47, 1.5, .8, 60, circle(0, 0, ZT - .001, L.base_r - .001, 2.2, 2.2 + TAU * 1.06));
S(.40, .50, 1.6, .85, 44, (s, v) => { const m = Math.atan2(-v.f[1], -v.f[0]), a = m - 1.62 + 3.24 * s; put(L.base_r * Math.cos(a), L.base_r * Math.sin(a), Z0); });
S(.42, .50, .8, .3, 40, circle(0, 0, 0, L.base_r, 0, TAU));
for (const k of [-1, 1]) S(.44, .49, 1.5, .8, 5, beside(0, 0, [Z0, ZT - .002], L.base_r, k));
S(.45, .53, 1.2, .7, 40, circle(0, 0, ZT, L.well_r, 1, 1 + TAU * 1.05)); S(.47, .54, .9, .5, 36, circle(0, 0, ZT - .005, L.lens_r, 0, TAU * 1.02));
S(.49, .55, .9, .5, 14, (s, v) => { const x = (s * 2 - 1) * L.lens_r; put(v.r[0] * x, v.r[1] * x, ZT - .007 + L.lens_h * (1 - (s * 2 - 1) ** 2)); });
// stem and ball
for (const k of [-1, 1]) S(.48 + k * .012, .60 + k * .012, 1.4, .8, 26, beside(BX, 0, [ZT, BZ - .012], L.stem_r, k));
S(.50, .55, 1.0, .6, 16, circle(BX, 0, ZT + .002, L.stem_r + .0028));
S(.58, .64, 1.4, .8, 26, (s, v) => { const a = s * TAU * 1.08 + 1; put(BX + v.r[0] * Math.cos(a) * L.ball_r + v.u[0] * Math.sin(a) * L.ball_r, v.r[1] * Math.cos(a) * L.ball_r + v.u[1] * Math.sin(a) * L.ball_r, BZ + v.u[2] * Math.sin(a) * L.ball_r); });
// the box the head is drawn in, then the head
{ const c = [[-R, -R], [R, -R], [R, R], [-R, R]].map(([a, b]) => at3(HEAD, a, b, 0));
  for (let i = 0; i < 4; i++) S(.56 + i * .013, .66 + i * .013, .8, .24, 12, line(c[i], c[(i + 1) % 4], .14));
  S(.60, .70, .8, .22, 12, line(at3(HEAD, -R, 0, 0), at3(HEAD, R, 0, 0), .32), { dash: 1 }); S(.61, .70, .8, .2, 12, line(at3(HEAD, 0, -R, 0), at3(HEAD, 0, R, 0), .22), { dash: 1 }); }
S(.63, .75, 1.7, .9, 70, disc(R, L.shade_t / 2, 2.6, 2.6 + TAU * 1.07)); S(.67, .77, 1.3, .62, 60, disc(R, -L.shade_t / 2, 0, TAU * 1.02));
S(.69, .77, .8, .3, 50, disc(L.mirror_r, -L.shade_t / 2, 0, TAU));
{ const p = HEAD.arm; S(.70, .75, 1.1, .7, 22, (s) => { const a = s * TAU * 1.1; v3(at3(HEAD, -p + .0165 * Math.cos(a), .0165 * Math.sin(a), 0)); }); }
// the idea: light goes up, meets the mirror, comes down at twice the lean
{ const e = D.led, m = D.spot, g = D.land, b = D.beam, h = m[2] - e[2];
  S(.72, .79, 1.5, .85, 22, line(e, m), { c: RED }); S(.78, .87, 1.5, .85, 26, line(m, g), { c: RED });
  const V = D.virt, edge = (k) => { const d = [k * b, 0, 1], t = (HEAD.c[0] - e[0]) * HEAD.n[0] + (HEAD.c[2] - .0017 - e[2]) * HEAD.n[2], q = t / (d[0] * HEAD.n[0] + d[2] * HEAD.n[2]); return [e[0] + d[0] * q, 0, e[2] + d[2] * q]; };
  for (const k of [-1, 1]) { const q = edge(k), w = [q[0] - V[0], 0, q[2] - V[2]], t = -V[2] / w[2]; S(.75, .81, .9, .5, 18, line(e, q), { c: RED }); S(.80, .88, .9, .5, 24, line(q, [V[0] + w[0] * t, 0, 0]), { c: RED }); }
  // arrow heads, always flat on the paper
  const arrow = (a, d, k) => (s, v) => { const l = .017, n = Math.hypot(d[0], d[2]), ux = d[0] / n, uz = d[2] / n; put(a[0] - (ux * l + k * -uz * l * .45) * s, a[1], a[2] - (uz * l + k * ux * l * .45) * s); };
  const up = [0, 0, e[2] + h * .55], dn = [m[0] + (g[0] - m[0]) * .5, 0, m[2] + (g[2] - m[2]) * .5];
  for (const k of [-1, 1]) { S(.79, .81, 1.4, .85, 4, arrow(up, [0, 0, 1], k), { c: RED }); S(.86, .88, 1.4, .85, 4, arrow(dn, [g[0] - m[0], 0, g[2] - m[2]], k), { c: RED }); }
  // the normal and the two equal angles
  const n = HEAD.n; S(.80, .85, .9, .5, 12, line([m[0] + n[0] * .03, 0, m[2] + n[2] * .03], [m[0] - n[0] * .16, 0, m[2] - n[2] * .16]), { dash: 1 });
  const arc = (r, a0, a1) => (s) => { const a = a0 + (a1 - a0) * s; put(m[0] + r * Math.sin(a), 0, m[2] - r * Math.cos(a)); };
  S(.84, .87, 1, .7, 10, arc(.105, 0, TILT)); S(.85, .88, 1, .7, 10, arc(.105, TILT, TILT * 2)); S(.86, .89, 1, .5, 10, arc(.111, TILT, TILT * 2)); S(.85, .88, 1, .5, 10, arc(.111, 0, TILT));
  // where it lands
  const w = V[2] / Math.cos(TILT * 2) * b, cx = g[0]; S(.86, .94, 1.2, .7, 54, (s) => { const a = 2 + s * TAU * 1.05; put(cx + .012 + w / Math.cos(TILT * 2) * 1.02 * Math.cos(a), w * 1.0 * Math.sin(a), 0); });
  LETTERS.forEach((l, i) => { const P = l.pts, N = P.length; S(.89 + i * .02, .95 + i * .02, 1.1, .75, N * 2 + 1, (s) => { const k = Math.min(s * N, N - 1e-6), j = Math.floor(k), a = P[j], c = P[(j + 1) % N], f = k - j; put(a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f, 0); }); }); }
// sizes
const dim = (a, b, ext, t) => { S(t, t + .06, .9, .55, 14, line(a, b)); for (const [q, o] of [[a, 0], [b, 1]]) { S(t - .02, t + .02, .7, .35, 6, line([q[0] - ext[0] * .9, q[1] - ext[1] * .9, q[2] - ext[2] * .9], [q[0] + ext[0] * .2, q[1] + ext[1] * .2, q[2] + ext[2] * .2])); const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], n = Math.hypot(...d), e = [ext[0], ext[1], ext[2]], m = Math.hypot(...e) || 1; S(t + .05, t + .065, 1.2, .8, 3, line([q[0] - (d[0] / n) * .007 - (e[0] / m) * .007, q[1] - (d[1] / n) * .007 - (e[1] / m) * .007, q[2] - (d[2] / n) * .007 - (e[2] / m) * .007], [q[0] + (d[0] / n) * .007 + (e[0] / m) * .007, q[1] + (d[1] / n) * .007 + (e[1] / m) * .007, q[2] + (d[2] / n) * .007 + (e[2] / m) * .007])); } };
const top = at3(HEAD, R, 0, L.shade_t / 2);
const n0 = T.length; dim([-.236, 0, 0], [-.236, 0, top[2]], [-.12, 0, 0], .86); for (let i = n0; i < T.length; i++) T[i].side = 1;
dim(at3(HEAD, -R, 0, .05), at3(HEAD, R, 0, .05), [HEAD.n[0] * .044, 0, HEAD.n[2] * .044], .88);
dim([-L.base_r, -.165, 0], [L.base_r, -.165, 0], [0, -.07, 0], .9);
const WRITE = [
  ['53 cm', [-.236, 0, top[2] * .5], .93, -1, .5, 0], ['Ø 23 cm', at3(HEAD, -.02, 0, .05), .94, -.5, -.55, -.3], ['Ø 19 cm', [.012, -.165, 0], .95, -.5, 1.5, .1],
  ['20°', [D.spot[0] + .021, 0, D.spot[2] - .128], .93, -.5, 1, 0], ['20°', [D.spot[0] + .066, 0, D.spot[2] - .118], .94, 0, 1, 0],
];
// a little hatching where the shadow falls
for (let i = 0; i < 17; i++) S(.82 + i * .006, .85 + i * .006, 1.1, .34, 5, (s, v) => { const a = -1.9 + i * .13, r = L.base_r * (1.02 + s * (.30 - Math.abs(i - 8) * .012)); put(r * Math.cos(a + s * .10) + s * .018, r * Math.sin(a + s * .10), 0); });
for (let i = 0; i < 13; i++) S(.84 + i * .005, .86 + i * .005, .9, .3, 3, (s, v) => { const a = Math.atan2(-v.f[1], -v.f[0]) + .55 + i * .07; put(L.base_r * Math.cos(a), L.base_r * Math.sin(a), Z0 + .003 + s * (L.base_h - .006)); });

export const DRAWN = [.16, 1.0];

/* ------------------------------------------------------------------ marker, under the pencil */
const PENS = [
  { t0: .84, t1: .93, c: 'rgba(255,196,84,.34)', a: .5, w: 26, f: (s, v) => { const V = D.virt, w = V[2] / Math.cos(TILT * 2) * D.beam, a = s * TAU; put(D.land[0] + .016 + w / Math.cos(TILT * 2) * Math.cos(a), w * Math.sin(a), 0); }, dx: 3, dy: 2 },
  { t0: .74, t1: .86, c: 'rgba(217,64,42,.62)', a: -.5, w: 22, f: (s) => v3(at3(HEAD, R * Math.cos(s * TAU), R * Math.sin(s * TAU), L.shade_t / 2)), dx: 4, dy: -3 },
  { t0: .80, t1: .90, c: 'rgba(217,64,42,.62)', a: .12, w: 18, f: (s, v) => { const m = Math.atan2(-v.f[1], -v.f[0]); if (s < .5) { const a = m - 1.57 + 6.28 * s; put(L.base_r * Math.cos(a), L.base_r * Math.sin(a), Z0); } else { const a = m + 1.57 - 6.28 * (s - .5) - 3.14 * 0; put(L.base_r * Math.cos(a), L.base_r * Math.sin(a), ZT); } }, dx: -3, dy: 3 },
  { t0: .80, t1: .90, c: 'rgba(217,64,42,.46)', a: .12, w: 18, f: (s) => put(L.base_r * Math.cos(s * TAU), L.base_r * Math.sin(s * TAU), ZT), dx: -3, dy: 3 },
];

const X = new Float32Array(400), Y = new Float32Array(400);
let tooth = null;
function paper(ctx) {
  if (tooth) return tooth;
  const c = document.createElement('canvas'), n = 256; c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n), r = rng(5);
  const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = r();
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const q = (dx, dy) => a[((y + dy + n) % n) * n + ((x + dx + n) % n)]; const v = q(0, 0) * .5 + (q(1, 0) + q(0, 1) + q(-1, 0) + q(0, -1)) * .125; im.data[(y * n + x) * 4 + 3] = 255 * .82 * smooth(.38, .74, v); }
  g.putImageData(im, 0, 0);
  return (tooth = ctx.createPattern(c, 'repeat'));
}

/** Draw the sketch as far as p. ctx is in CSS pixels, k is how big the drawing is (1 on a laptop), near pulls the height line in on a phone, tiny leaves out the number under the foot: that is where the words stand on a very small one. */
export function pencil(ctx, v, p, k, alpha, near, tiny) {
  if (alpha <= 0) return;
  ctx.save(); ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
  for (const s of T) {
    const q = clamp((p - s.t0) / (s.t1 - s.t0)); if (q <= 0) continue;
    const n = s.n, last = q * n, m = Math.min(n, Math.ceil(last));
    let len = 0;
    for (let i = 0; i <= m; i++) { s.f(Math.min(i, last) / n, v); v.at(s.side ? out[0] + near : out[0], out[1], out[2]); X[i] = v.x; Y[i] = v.y; if (i) len += Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1]); }
    if (len < .5) continue;
    ctx.fillStyle = s.c || INK;
    for (let pass = 0; pass < (s.twice ? 2 : 1); pass++) {
      const sd = s.seed + pass * 3.7, amp = (pass ? 1.15 : .7) * k; ctx.globalAlpha = alpha * s.a * (pass ? .55 : 1);
      if (s.dash) { ctx.strokeStyle = s.c || INK; ctx.lineWidth = s.w * k * .9; ctx.setLineDash([16 * k, 4 * k, 3 * k, 4 * k]); ctx.beginPath(); for (let i = 0; i <= m; i++) ctx[i ? 'lineTo' : 'moveTo'](X[i], Y[i]); ctx.stroke(); ctx.setLineDash([]); continue; }
      // one ribbon per stroke: thin where the pencil lands and lifts, uneven in between
      ctx.beginPath(); let run = 0;
      const side = (i, d) => { const a = Math.max(0, i - 1), b = Math.min(m, i + 1), tx = X[b] - X[a], ty = Y[b] - Y[a], l = Math.hypot(tx, ty) || 1, u = i / n; const jit = noise(sd, u * (2 + n * .06)) * amp + noise(sd + 9, u * n * .5) * amp * .35, pr2 = (.5 + .5 * Math.min(1, u * 7) * Math.min(1, (1 - u) * 6 + .15)) * (.82 + .45 * noise(sd + 4, u * 6)); const w = s.w * k * pr2 * .62 * d + jit; ctx[run++ ? 'lineTo' : 'moveTo'](X[i] - (ty / l) * w, Y[i] + (tx / l) * w); };
      for (let i = 0; i <= m; i++) side(i, 1); for (let i = m; i >= 0; i--) side(i, -1);
      ctx.fill();
    }
  }
  // the numbers
  ctx.strokeStyle = INK; ctx.lineCap = 'round';
  for (const [txt, at, t, ax, ay, slant] of WRITE) {
    const q = clamp((p - t) / .05); if (q <= 0 || (tiny && t === .95)) continue;
    v.at(ax === -1 ? at[0] + near : at[0], at[1], at[2]); const sz = Math.max(.72, k) * 1.02, adv = 9.6 * sz, W = txt.length * adv; const x0 = v.x + ax * W + (ax === -1 ? -8 * k : 0), y0 = v.y + ay * 14 * sz;
    ctx.globalAlpha = alpha * .82; ctx.lineWidth = 1.25 * Math.max(.8, k);
    [...txt].forEach((ch, i) => { if (i / txt.length > q) return; for (const g of HAND[ch] || []) { ctx.beginPath(); g.forEach(([gx, gy], j) => { const X1 = x0 + i * adv + gx * sz * .8 + gy * .14 * sz, Y1 = y0 - gy * sz * .92 + slant * (i * adv) + noise(i * 3.1, j * .9) * .7; ctx[j ? 'lineTo' : 'moveTo'](X1, Y1); }); ctx.stroke(); } });
  }
  // the paper takes some of the graphite back
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = paper(ctx);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height); ctx.restore();
  // marker goes underneath
  ctx.globalCompositeOperation = 'destination-over'; ctx.lineCap = 'butt';
  for (const m of PENS) {
    const q = clamp((p - m.t0) / (m.t1 - m.t0)); if (q <= 0) continue;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; ctx.save(); ctx.beginPath();
    for (let i = 0; i <= 60; i++) { m.f(i / 60, v); v.at(out[0], out[1], out[2]); const x = v.x + m.dx * k, y = v.y + m.dy * k; ctx[i ? 'lineTo' : 'moveTo'](x, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    ctx.closePath(); ctx.clip(); ctx.strokeStyle = m.c; ctx.globalAlpha = alpha; const w = m.w * k, dx = Math.cos(m.a), dy = Math.sin(m.a), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, H = Math.abs((x1 - x0) * dy) + Math.abs((y1 - y0) * dx), W = Math.abs((x1 - x0) * dx) + Math.abs((y1 - y0) * dy), N = Math.ceil(H / (w * .82)) + 1;
    for (let i = 0; i < N; i++) { const r = clamp(q * N - i); if (r <= 0) break; const o = -H / 2 + (i + .3) * w * .82 + noise(i * 1.7, m.w) * 2 * k, d = i % 2 ? -1 : 1, a = -W / 2 * d * 1.1, b = a + W * 1.1 * d * r; ctx.lineWidth = w * (1 + noise(i * 2.3, 4) * .12); ctx.beginPath(); ctx.moveTo(cx + dx * a - dy * o, cy + dy * a + dx * o); ctx.lineTo(cx + dx * b - dy * o, cy + dy * b + dx * o); ctx.stroke(); }
    ctx.restore();
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ the wire: rings and ribs of the real parts */
const W = { a: [], n: [] };        // six numbers a segment, and the way its surface faces
{
  const add = (p, q, n) => { W.a.push(p[0], p[1], p[2], q[0], q[1], q[2]); W.n.push(n[0], n[1], n[2]); };
  const thin = (prof, gap) => { const r = [0]; for (let i = 1; i < prof.length; i++) { const a = prof[r[r.length - 1]], b = prof[i]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > gap || i === prof.length - 1) r.push(i); } return r; };
  const facing = (prof, i, closed) => { const n = prof.length, a = prof[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = prof[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], dr = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dr, dz) || 1; return [dz / l, -dr / l]; };
  /** rings at the profile points, ribs between them. at() turns part space into the world, dir() a direction. */
  const turn = (prof, at, dir, { seg = 48, ribs = 24, gap = .0032, closed = false, sign = 1 } = {}) => {
    const rows = thin(prof, gap); if (closed) rows.push(0);
    rows.forEach((i, k) => {
      const [r, z] = prof[i], f = facing(prof, i, closed);
      if (r > 1e-4 && !(closed && k === rows.length - 1)) for (let s = 0; s < seg; s++) { const a = (s / seg) * TAU, b = ((s + 1) / seg) * TAU, m = (a + b) / 2; add(at(r * Math.cos(a), r * Math.sin(a), z), at(r * Math.cos(b), r * Math.sin(b), z), dir(sign * f[0] * Math.cos(m), sign * f[0] * Math.sin(m), sign * f[1])); }
      if (k) { const [q, w] = prof[rows[k - 1]], dr = r - q, dz = z - w, l = Math.hypot(dr, dz) || 1; for (let s = 0; s < ribs; s++) { const a = (s / ribs) * TAU, c = Math.cos(a), t = Math.sin(a); add(at(q * c, q * t, w), at(r * c, r * t, z), dir((sign * dz / l) * c, (sign * dz / l) * t, (-sign * dr) / l)); } }
    });
  };
  const S3 = D.shapes, id = (x, y, z) => [x, y, z], inHead = (x, y, z) => at3(HEAD, x, y, z), dirHead = (x, y, z) => [0, 1, 2].map((i) => HEAD.a[i] * x + HEAD.side[i] * y + HEAD.n[i] * z);
  turn(S3.base.prof, id, id, { ribs: 36, seg: 72 }); turn(S3.foot.prof, id, id, { ribs: 0, seg: 72, closed: true });
  turn(S3.lens.prof, id, id, { ribs: 16, seg: 40, gap: .006 }); turn(S3.light.prof, id, id, { ribs: 0, seg: 36, gap: .0045 });
  const moved = (o) => (x, y, z) => [x + o[0], y + o[1], z + o[2]];
  { const q = S3.stem.prof.filter((a) => a[0] > .004), low = q.filter((a) => a[1] < .04 && a[1] > ZT - .001); turn(low, moved([BX, 0, 0]), id, { ribs: 12, seg: 20, gap: .0006 }); turn([low[low.length - 1], ...q.filter((a) => a[1] > .04)], moved([BX, 0, 0]), id, { ribs: 8, seg: 16, gap: .03 }); } turn(S3.ball.prof, moved(S3.ball.at), id, { ribs: 14, seg: 28, gap: .003 });
  const hx = S3.ring.tiltx; turn(S3.ring.prof, (x, y, z) => inHead(x + hx, y, z), dirHead, { ribs: 20, seg: 32, closed: true, gap: .0022 });
  // the four cells lying in the base
  { const c = S3.battery; for (let q = 0; q < 4; q++) { const a = Math.PI / 4 + (q * Math.PI) / 2, u = [Math.cos(a), Math.sin(a)], w = [-u[1], u[0]]; turn(c.cells, (x, y, z) => [u[0] * (c.ring + x) + w[0] * z, u[1] * (c.ring + x) + w[1] * z, c.z + y], (x, y, z) => [u[0] * x + w[0] * z, u[1] * x + w[1] * z, y], { ribs: 8, seg: 16, gap: .006 }); } }
  // shade and mirror: rings at the rim and round the ball, ribs from one to the other
  for (const [k, up] of [['shade', 1], ['mirror', -1]]) {
    const s = S3[k], N = 72, h = s.hole[0], rim = s.outer, rows = thin(rim, .0016), nn = dirHead(0, 0, up);
    for (const i of rows) for (let a = 0; a < N; a++) { const t0 = (a / N) * TAU, t1 = ((a + 1) / N) * TAU, [r, z] = rim[i], m = (t0 + t1) / 2, side = clamp(1 - Math.abs(z) / .0027); add(inHead(r * Math.cos(t0), r * Math.sin(t0), z), inHead(r * Math.cos(t1), r * Math.sin(t1), z), dirHead(Math.cos(m) * side, Math.sin(m) * side, z > 0 ? 1 : -1)); }
    const z = up > 0 ? L.shade_t / 2 : s.outer[s.outer.length - 1][1], r = up > 0 ? R - L.shade_bev : L.mirror_r;
    for (let a = 0; a < N; a += up > 0 ? 3 : 6) { const t = (a / N) * TAU, c = Math.cos(t), q = Math.sin(t), i = s.inner[0][0]; for (let j = 0; j < 4; j++) { const f = (e) => inHead(h + i * c + (r * c - h - i * c) * e, i * q + (r * q - i * q) * e, z); add(f(j / 4), f((j + 1) / 4), nn); } }
    for (const e of up > 0 ? [.34, .67] : [.5]) for (let a = 0; a < N; a++) { const g = (t) => { const c = Math.cos(t), q = Math.sin(t), i = s.inner[0][0]; return inHead(h + i * c + (r * c - h - i * c) * e, i * q + (r * q - i * q) * e, z); }; add(g((a / N) * TAU), g(((a + 1) / N) * TAU), nn); }
  }
}
const WA = new Float32Array(W.a), WN = new Float32Array(W.n), WC = WN.length / 3;
export const WIRES = WC;
export const TOP = top[2] + .004;

/** Wire up to height hi, already filled in below height lo. */
export function wire(ctx, v, lo, hi, alpha, k) {
  if (alpha <= 0 || hi <= lo) return;
  const c = v.pos, back = new Path2D(), thin = new Path2D(), front = new Path2D(), hot = new Path2D(); let any = false;
  for (let i = 0; i < WC; i++) {
    const o = i * 6, z = (WA[o + 2] + WA[o + 5]) / 2; if (z > hi || z < lo) continue;
    const x = (WA[o] + WA[o + 3]) / 2, y = (WA[o + 1] + WA[o + 4]) / 2, X1 = c[0] - x, Y1 = c[1] - y, Z1 = c[2] - z, f = (WN[i * 3] * X1 + WN[i * 3 + 1] * Y1 + WN[i * 3 + 2] * Z1) / Math.hypot(X1, Y1, Z1);
    const path = hi - z < .022 && hi < TOP ? hot : f > .16 ? front : f > 0 ? thin : back; if (path === hot) any = true;
    v.at(WA[o], WA[o + 1], WA[o + 2]); path.moveTo(v.x, v.y); v.at(WA[o + 3], WA[o + 4], WA[o + 5]); path.lineTo(v.x, v.y);
  }
  ctx.save(); ctx.strokeStyle = INK; ctx.lineCap = 'butt';
  ctx.lineWidth = .7 * Math.max(.8, k); ctx.globalAlpha = alpha * .17; ctx.stroke(back);
  ctx.lineWidth = .9 * Math.max(.8, k); ctx.globalAlpha = alpha * .3; ctx.stroke(thin); ctx.globalAlpha = alpha * .82; ctx.stroke(front);
  if (any) { ctx.strokeStyle = RED; ctx.lineWidth = 1.3; ctx.globalAlpha = alpha; ctx.stroke(hot); }
  ctx.restore();
}
