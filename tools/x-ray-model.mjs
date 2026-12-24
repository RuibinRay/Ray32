/*
 * The four ninjas of X-RAY, sculpted with arithmetic.
 *   node tools/x-ray-model.mjs [one two three four]     -> assets/x-ray/<id>.bin + <id>.json
 *
 * Every part is a distance function: how far is this point from the surface? Balls and tubes melt into each other with
 * a smooth minimum, the way clay does. Surface nets turn each function into triangles, the vertices are then pulled
 * exactly onto the surface and get their normals from the function itself. How much sky each one sees is worked out by
 * walking 40 rays through the same distances, once with the hood on and once without.
 * y up, the face looks along +z, the head is about two units high.
 */
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '..'), OUT = path.join(ROOT, 'assets/x-ray'); fs.mkdirSync(OUT, { recursive: true });
const { sqrt, abs, min, max, hypot, sin, cos, PI, atan2, exp, sign } = Math;

/* ---- distances */
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; }, smax = (a, b, k) => -smin(-a, -b, k);
const ball = (x, y, z, a, b, c, r) => sqrt((x - a) ** 2 + (y - b) ** 2 + (z - c) ** 2) - r;
const ell = (x, y, z, a, b, c, rx, ry, rz) => { x -= a; y -= b; z -= c; const k0 = sqrt((x / rx) ** 2 + (y / ry) ** 2 + (z / rz) ** 2), k1 = sqrt((x / rx / rx) ** 2 + (y / ry / ry) ** 2 + (z / rz / rz) ** 2); return k1 < 1e-9 ? -min(rx, ry, rz) : (k0 * (k0 - 1)) / k1; };
const cap = (x, y, z, ax, ay, az, bx, by, bz, r, r2 = r) => { const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az, h = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)); return sqrt((px - dx * h) ** 2 + (py - dy * h) ** 2 + (pz - dz * h) ** 2) - mix(r, r2, h); };
const box = (x, y, z, hx, hy, hz, r = 0) => { const a = abs(x) - hx + r, b = abs(y) - hy + r, c = abs(z) - hz + r; return sqrt(max(a, 0) ** 2 + max(b, 0) ** 2 + max(c, 0) ** 2) + min(max(a, b, c), 0) - r; };
const rot = (deg) => { const c = cos(deg * PI / 180), s = sin(deg * PI / 180); return (a, b) => [c * a + s * b, -s * a + c * b]; };
/** A tube through points [x, y, z, r]. */
const tube = (P, k = 0.02) => { const n = 6, Q = []; const at = (i) => P[clamp(i, 0, P.length - 1)]; for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < n; j++) { const t = j / n, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2); Q.push(b.map((_, q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3))); } Q.push(at(P.length - 1));
  return (x, y, z) => { let d = 9; for (let i = 0; i < Q.length - 1; i++) d = min(d, cap(x, y, z, Q[i][0], Q[i][1], Q[i][2], Q[i + 1][0], Q[i + 1][1], Q[i + 1][2], Q[i][3], Q[i + 1][3])); return d; }; };
const hsh = (n) => { const s = sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const n3 = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = x - i, g = y - j, h = z - k, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), w = h * h * (3 - 2 * h), H = (a, b, c) => hsh(a + b * 57 + c * 113); return mix(mix(mix(H(i, j, k), H(i + 1, j, k), u), mix(H(i, j + 1, k), H(i + 1, j + 1, k), u), v), mix(mix(H(i, j, k + 1), H(i + 1, j, k + 1), u), mix(H(i, j + 1, k + 1), H(i + 1, j + 1, k + 1), u), v), w); };

/* ---- function to mesh */
function mesh(f, lo, hi, h) {
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1, D = new Float32Array(nx * ny * nz), I = (i, j, k) => i + nx * (j + ny * k);
  /* skip ahead where the surface is far away */
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx;) { const d = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h), n = max(1, Math.floor(abs(d) * 0.45 / h) - 1); for (let q = 0; q < n && i < nx; q++, i++) D[I(i, j, k)] = d; }
  const id = new Int32Array(nx * ny * nz).fill(-1), P = [], T = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let c = 0, sx = 0, sy = 0, sz = 0; const v = [];
    for (let q = 0; q < 8; q++) v.push(D[I(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]);
    for (let a = 0; a < 8; a++) for (let b = 1; b < 8; b <<= 1) if (!(a & b)) { const e = a | b; if ((v[a] < 0) !== (v[e] < 0)) { const t = v[a] / (v[a] - v[e]); sx += (a & 1) + (b === 1 ? t : 0); sy += ((a >> 1) & 1) + (b === 2 ? t : 0); sz += (a >> 2) + (b === 4 ? t : 0); c++; } }
    if (c) { id[I(i, j, k)] = P.length / 3; P.push(lo[0] + (i + sx / c) * h, lo[1] + (j + sy / c) * h, lo[2] + (k + sz / c) * h); }
  }
  const quad = (a, b, c, d, fl) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; const l = (p, q) => (P[p * 3] - P[q * 3]) ** 2 + (P[p * 3 + 1] - P[q * 3 + 1]) ** 2 + (P[p * 3 + 2] - P[q * 3 + 2]) ** 2; const t = l(a, c) < l(b, d) ? [a, b, c, a, c, d] : [a, b, d, b, c, d]; if (fl) for (let i = 0; i < 6; i += 3) [t[i], t[i + 1]] = [t[i + 1], t[i]]; T.push(...t); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = D[I(i, j, k)] < 0;
    if (o !== D[I(i + 1, j, k)] < 0) quad(id[I(i, j - 1, k - 1)], id[I(i, j, k - 1)], id[I(i, j, k)], id[I(i, j - 1, k)], !o);
    if (o !== D[I(i, j + 1, k)] < 0) quad(id[I(i - 1, j, k - 1)], id[I(i, j, k - 1)], id[I(i, j, k)], id[I(i - 1, j, k)], o);
    if (o !== D[I(i, j, k + 1)] < 0) quad(id[I(i - 1, j - 1, k)], id[I(i, j - 1, k)], id[I(i, j, k)], id[I(i - 1, j, k)], !o);
  }
  const n = P.length / 3, N = new Float32Array(n * 3), e = 0.006;
  for (let v = 0; v < n; v++) { let [x, y, z] = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], gx, gy, gz;
    for (let it = 0; it < 3; it++) { gx = f(x + e, y, z) - f(x - e, y, z); gy = f(x, y + e, z) - f(x, y - e, z); gz = f(x, y, z + e) - f(x, y, z - e); const l = sqrt(gx * gx + gy * gy + gz * gz) + 1e-9; gx /= l; gy /= l; gz /= l; if (it < 2) { const d = clamp(f(x, y, z), -h * 0.5, h * 0.5); x -= gx * d * .9; y -= gy * d * .9; z -= gz * d * .9; } }
    P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z; N.set([gx, gy, gz], v * 3); }
  return { P: new Float32Array(P), N, T };
}

/* ---- the light that reaches a point, from a coarse copy of the distances */
function sky(f, lo, hi, h = 0.055) {
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1, D = new Float32Array(nx * ny * nz);
  for (let k = 0, q = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, q++) D[q] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  const at = (x, y, z) => { x = (x - lo[0]) / h; y = (y - lo[1]) / h; z = (z - lo[2]) / h; if (x < 0 || y < 0 || z < 0 || x >= nx - 1 || y >= ny - 1 || z >= nz - 1) return 0.5; const i = x | 0, j = y | 0, k = z | 0, u = x - i, v = y - j, w = z - k, q = i + nx * (j + ny * k), a = nx, b = nx * ny; return mix(mix(mix(D[q], D[q + 1], u), mix(D[q + a], D[q + a + 1], u), v), mix(mix(D[q + b], D[q + b + 1], u), mix(D[q + a + b], D[q + a + b + 1], u), v), w); };
  const R = 40, dir = Array.from({ length: R }, (_, i) => { const r = sqrt((i + 0.5) / R), a = i * 2.399963; return [r * cos(a), r * sin(a), sqrt(1 - r * r)]; });
  return ({ P, N }) => { const n = P.length / 3, A = new Float32Array(n); for (let v = 0; v < n; v++) { const nx = N[v * 3], ny = N[v * 3 + 1], nz = N[v * 3 + 2], s = nz >= 0 ? 1 : -1, a = -1 / (s + nz), b = nx * ny * a, t = [1 + s * nx * nx * a, s * b, -s * nx], u = [b, s + ny * ny * a, -ny], x = P[v * 3] + nx * .035, y = P[v * 3 + 1] + ny * .035, z = P[v * 3 + 2] + nz * .035; let sum = 0;
    for (const [p, q, r] of dir) { const dx = t[0] * p + u[0] * q + nx * r, dy = t[1] * p + u[1] * q + ny * r, dz = t[2] * p + u[2] * q + nz * r; let vis = 1; for (let l = .05, i = 0; i < 14 && l < 1.7; i++) { const d = at(x + dx * l, y + dy * l, z + dz * l); if (d < .004) { vis = 0; break; } vis = min(vis, 7 * d / l); l += max(d, .035); } sum += clamp(vis); } A[v] = sum / R; } return A; };
}

/* ================================================================================================ the people */
const EYE = { x: .315, y: .02, z: .665, r: .205 };
const human = (o = {}) => { const { w = 1, jaw = 1, cheek = 1, chin = 1, nose = 1, neck = 1, ears = 1, old = 0 } = o; return (x, y, z) => {
  const ax = abs(x); let d = ell(x, y, z, 0, .17, -.10, .82 * w, .87, .84);
  d = smin(d, ell(x, y, z, 0, -.40, .10, .57 * jaw, .50, .57), .42); d = smin(d, ball(ax, y, z, .35 * w, -.29, .46, .235 * cheek), .24); d = smin(d, ball(x, y, z, 0, -.745, .43, .135 * chin), .20);
  d = smin(d, cap(ax, y, z, .10, .235, .735, .46, .235, .57, .075), .16); d = smax(d, -ell(ax, y, z, .315, .015, .93, .225, .17, .175), .11);
  if (y < -.4) { d = smin(d, cap(x, y, z, 0, -.62, -.12, 0, -1.7, -.20, .34 * neck), .16); d = smin(d, cap(ax, y, z, .20, -.7, -.05, .05, -1.45, .17, .07 * neck), .10); }
  const ny = -.205; d = smin(d, cap(x, y, z, 0, .12, .735, 0, ny + .05, .915, .052, .062 * nose), .10); d = smin(d, ball(x, y, z, 0, ny, .935, .098 * nose), .06); d = smin(d, ball(ax, y, z, .088 * nose, ny - .025, .865, .060 * nose), .045); d = smax(d, -ball(ax, y, z, .048 * nose, ny - .095, .90, .030), .025);
  d = smin(d, ell(x, y, z, 0, -.46, .60, .25, .17, .13), .16);
  if (old) { for (const [a, b, c, e, f, g, q] of [[.17, -.20, .86, .34, -.52, .66, 1], [.40, -.33, .74, .47, -.58, .52, .7], [.52, .06, .62, .67, .10, .44, .6], [.52, .00, .62, .67, -.05, .42, .6], [.18, -.20, .80, .42, -.21, .72, .5]]) d = smax(d, -cap(ax, y, z, a, b, c + .055, e, f, g + .055, .042 * q), .06); d += .007 * sin(y * 46 + 2 * sin(x * 3)) * ss(.36, .5, y) * ss(.86, .7, y) * ss(.2, .5, z); }
  if (ears) { const ex = .815 * w; let e = ell(ax, y, z, ex + .03, .0, -.12, .075, .20 * ears, .135 * ears); e = smax(e, -ell(ax, y, z, ex + .105, .015, -.085, .055, .125 * ears, .075 * ears), .04); e = smin(e, ell(ax, y, z, ex, -.17 * ears, -.08, .05, .07, .06), .05); d = smin(d, e, .06); }
  return d; }; };
const jacket = (x, y, z) => { const ax = abs(x); let d = ell(x, y, z, 0, -2.18, -.16, 1.36, .78, .66); d = smin(d, ell(ax, y, z, 1.05, -2.02, -.16, .52, .50, .46), .3); d = smin(d, cap(x, y, z, 0, -1.35, -.22, 0, -1.8, -.22, .43), .25);
  d = smax(d, -cap(x, y, z, 0, -1.0, .10, 0, -1.62, .50, .30, .22), .10);                                      // open at the throat
  const lap = (s) => { const q = cap(x * s, y, z, .44, -1.30, .02, -.34, -2.42, .62, .125, .14); return q; }; d = smin(d, lap(1), .035); d = min(d, lap(-1) + .02);
  d += .012 * sin(x * 7 + y * 9 + 2 * n3(x * 2, y * 2, z * 2)) * ss(-1.3, -1.7, y) * ss(.35, .9, ax); return smax(d, -(y + 2.72), .02); };
const lips = (skin, o = {}) => { const { w = .20, up = 0, side = 0, full = 1, y0 = -.455 } = o; return (x, y, z) => {
  const t = x / w; if (z < .3 || abs(t) > 1.12) return .2; const e = max(0, 1 - t * t), mid = y0 + up * t * t * .045 + side * t * .020 + .007 * cos(x * 24) * e, top = mid + .046 * full * e ** .75 * (1 + .16 * cos(x * 30 + PI) + .10), bot = mid - .062 * full * e ** .62;
  let th; if (y > mid) { const s = (y - mid) / max(1e-4, top - mid); th = s < 1 ? .032 * sin(PI * min(1, s * .86 + .10)) ** .6 * e ** .35 : -.02 * min(1, (s - 1) * 4); } else { const s = (mid - y) / max(1e-4, mid - bot); th = s < 1 ? .044 * full * sin(PI * min(1, s * .88 + .08)) ** .6 * e ** .35 : -.02 * min(1, (s - 1) * 4); }
  return max(skin(x, y, z) - th, (y - top - .012) * .8, (bot - .012 - y) * .8, (abs(t) - 1.03) * w); }; };
const brow = (skin, thick, arch, tilt) => (x, y, z) => { const ax = abs(x); if (z < .2 || y < .1 || y > .55) return .2; const seg = (a, b, c, d, r0, r1) => { const dx = c - a, dy = d - b, h = clamp(((ax - a) * dx + (y - b) * dy) / (dx * dx + dy * dy)), r = mix(r0, r1, h); return [hypot(ax - a - dx * h, y - b - dy * h) - r, r]; };
  const p = seg(.115, .275 + tilt, .315, .335 + arch, thick, thick), q = seg(.315, .335 + arch, .53, .27 + arch * .4, thick, thick * .3), [d2, r] = p[0] < q[0] ? p : q; return max(skin(x, y, z) - .036 * sqrt(clamp(-d2 / r)) + .004, d2 - .006); };

/* the hood: one cloth round the jaw and nose, one round the forehead, laid over each other at the temples */
const hood = (under, bumps) => (x, y, z) => {
  const ax = abs(x); let b = under(x, y, z); if (bumps) b = smin(b, bumps(x, y, z), .16);
  let d = b - .085; const fr = ss(-.2, .5, z);
  const f1 = sin((y * .86 + ax * .52) * 19 + 1.6 * sin(ax * 3.1 + y * 2)) , f2 = sin((y * .95 - ax * .42) * 15 + 1.2 * sin(ax * 4 - y)), low = ss(.02, -.10, y - .10 * ax), wob = n3(x * 2.4 + 3, y * 2.4, z * 2.4) - .5;
  d -= mix(.013 * f2 * ss(.25, .75, ax), .015 * f1 * ss(.12, .55, ax), low) + wob * .030;
  const edge = y - (.19 + .10 * ax - .05 * ax * ax) , over = ss(-.02, .012, edge) * .032 * ss(.45, .72, ax); d -= over;                // the upper cloth lies on the lower one
  /* the opening */
  const sx = max(ax - .40, 0), sy = abs(y - .075 - .05 * ax * ax) - (.078 - .02 * ss(.4, .7, ax)), slit = sqrt(sx * sx + max(sy, 0) ** 2) + min(sy, 0) - .135; d = smax(d, -smax(slit, -(z - .10), .05), .055);
  d = smin(d, smax(abs(slit) - .018, abs(b - .078) - .022, .02), .035);                                                               // a rolled hem
  /* gathered round the neck */
  if (y < -.5) { const a = atan2(x, z), r = hypot(x, z + .12), q = (yy, R, t, k) => sqrt((r - R - .03 * sin(a * 3 + k)) ** 2 + ((y - yy - .05 * sin(a * 2 + k * 2)) * 1.05) ** 2) - t + .012 * sin(a * 9 + k * 5 + y * 20); d = smin(d, q(-1.02, .44, .15, 0), .09); d = smin(d, q(-1.24, .52, .16, 2), .05); d = smin(d, q(-1.45, .58, .15, 4), .05); }
  return d; };
const knot = (x, y, z) => { const p = [.62, .22, -.62]; let d = ell(x, y, z, p[0], p[1], p[2], .13, .12, .13); d += .014 * sin((x + y) * 34); return d; };

/* bones, for the third layer */
const jaw = tube([[.0, -.775, .585, .078], [.17, -.765, .545, .076], [.325, -.705, .405, .072], [.43, -.60, .20, .070], [.495, -.44, .02, .072], [.535, -.26, -.06, .058], [.555, -.09, -.11, .062]]);
const skull = (o = {}) => { const { gap = 0 } = o, teeth = []; for (const row of [0, 1]) for (let i = 0; i < 12; i++) { const a = (i - 5.5) / 5.5 * 1.16, r = row ? .285 : .30; teeth.push([sin(a) * r * .95, row ? -.555 : -.455, .33 + cos(a) * r * 1.08, a, row]); }
  return (x, y, z) => { const ax = abs(x); let d = ell(x, y, z, 0, .23, -.12, .70, .70, .78); d = smin(d, ell(x, y, z, 0, .04, .28, .47, .36, .34), .25); d = smin(d, ell(x, y, z, 0, -.27, .36, .30, .22, .28), .14);
    d = smin(d, cap(ax, y, z, .16, .205, .60, .47, .165, .42, .062), .09); d = smax(d, -ell(ax, y, z, .275, .02, .68, .185, .165, .36), .05); d = smax(d, -smax(ell(x, y, z, 0, -.20, .70, .10, .135, .22), -ell(x, y, z, 0, -.10, .70, .012, .20, .3), .02), .03);
    d = smin(d, cap(ax, y, z, .36, -.13, .47, .60, -.10, .10, .052), .05); d = smin(d, cap(ax, y, z, .60, -.10, .10, .60, -.03, -.18, .040), .05); d = smax(d, -ell(ax, y, z, .70, .02, .22, .13, .20, .22), .06);
    let m = jaw(ax, y, z); m = smin(m, ell(x, y, z, 0, -.80, .60, .15, .080, .065), .07); m = smin(m, cap(ax, y, z, .475, -.30, .10, .43, -.10, .16, .040, .018), .06); d = min(d, m);
    for (const [tx, ty, tz, a, row] of teeth) { if (abs(x - tx) > .16 || abs(y - ty) > .2 || abs(z - tz) > .16) continue; const c = cos(a), s = sin(a), px = c * (x - tx) - s * (z - tz), pz = s * (x - tx) + c * (z - tz), front = abs(a) < .32 && !row; d = min(d, box(px - (gap && front ? sign(a) * .012 : 0), y - ty, pz, .037 - (gap && front ? .006 : 0), front ? .072 : .060, .045, .024)); }
    return d; }; };
const spine = (x, y, z) => { let d = 9; for (let i = 0; i < 7; i++) { const cy = -.62 - i * .225, cz = -.22 - .05 * sin(i * .5); d = min(d, box(x, y - cy, z - cz, .135 + i * .008, .078, .12, .045)); d = min(d, cap(abs(x), y, z, .1, cy, cz - .06, .25 + i * .012, cy - .02, cz - .12, .038, .026)); d = min(d, cap(x, y, z, 0, cy, cz - .1, 0, cy - .06, cz - .28, .036, .022)); }
  const ax = abs(x); d = min(d, tube([[.08, -1.55, .30, .055], [.42, -1.50, .30, .046], [.80, -1.52, .05, .050], [1.20, -1.46, -.18, .058]])(ax, y, z)); for (let i = 0; i < 3; i++) { const yy = -1.72 - i * .26, w = .74 + i * .13, a = atan2(ax, z + .16), r = hypot(ax / w, (z + .16) / .50); const ry = yy + .30 * (1 - a / PI) * -1 + .12; d = min(d, sqrt(((r - 1) * .5) ** 2 + ((y - ry) * .8) ** 2) - .034 + (a > 2.9 ? .02 : 0)); } return d; };

const PEOPLE = {
  /* ---- freckles and two buns */
  one: () => { const skin = human({ w: .98, jaw: .97, nose: .92, chin: 1 });
    const bun = (x, y, z) => { const a = abs(x), px = a - .60, py = y - .95, pz = z + .10, r = sqrt(px * px + py * py + pz * pz), an = atan2(py - px * .3, pz + .001); return r - .285 - .020 * sin(an * 3 + r * 40 + px * 14); };
    const locks = [[[.02, .80, .55, .10], [-.16, .66, .70, .11], [-.38, .48, .68, .095], [-.56, .30, .56, .05], [-.64, .16, .46, .015]], [[.0, .82, .50, .09], [.18, .68, .66, .11], [.42, .50, .62, .09], [.60, .30, .50, .05], [.68, .12, .40, .015]], [[-.02, .84, .50, .08], [-.05, .70, .74, .085], [-.16, .54, .80, .06], [-.24, .42, .80, .018]], [[.66, .32, .30, .09], [.76, .06, .24, .07], [.77, -.22, .22, .045], [.72, -.46, .24, .012]], [[-.66, .32, .30, .09], [-.76, .06, .24, .07], [-.78, -.18, .22, .045], [-.74, -.40, .24, .012]]].map((l) => tube(l));
    const hair = (x, y, z) => { let d = ell(x, y, z, 0, .19, -.14, .875, .905, .885); const line = .50 - .30 * ss(.30, .80, abs(x)) - (z < .2 ? (.2 - z) * 1.6 : 0); d = smax(d, line - y, .06); d += .008 * sin(atan2(x, y - .1) * 26 + z * 5); for (const l of locks) d = smin(d, l(x, y, z) + .004 * sin((x * 40 + y * 18)), .035); return min(d, bun(x, y, z)); };
    const ties = (x, y, z) => { const a = abs(x), n = [.53, .80, .06], px = a - .515, py = y - .80, pz = z + .115, h = px * n[0] + py * n[1] + pz * n[2], q = sqrt(max(0, px * px + py * py + pz * pz - h * h)); return sqrt((q - .165) ** 2 + h * h) - .042; };
    const pins = (x, y, z) => { let d = 9; for (const [a, b, c, e, f, g] of [[.40, 1.10, .16, .82, .78, -.02], [.42, .86, .18, .80, 1.14, .02]]) d = min(d, cap(abs(x), y, z, a, b, c, e, f, g, .014)); return d; };
    return { skin, hair, ties, pins, lips: lips(skin, { w: .205, up: .7, side: .9 }), brow: brow(skin, .042, .012, .0), hood: hood(human({ ears: 0, nose: .9 }), (x, y, z) => ball(abs(x), y, z, .58, .93, -.10, .27)), skull: skull({ gap: 1 }) }; },
  /* ---- eighty-one, in curlers */
  two: () => { const skin = human({ w: .95, jaw: .98, cheek: 1.04, chin: 1.12, nose: 1.14, old: 1, neck: .92 }); const C = []; const add = (yaw, pit, turn, len) => { const cy = cos(yaw), sy = sin(yaw), cp = cos(pit), sp = sin(pit), R = .985, n = [sy * cp, sp, cy * cp], c = [n[0] * R * .90, .17 + n[1] * R * .99, -.12 + n[2] * R]; let t = [cy, 0, -sy]; const b = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]]; t = t.map((v, i) => v * cos(turn) + b[i] * sin(turn)); C.push({ c, t, len }); };
    for (const [p, l] of [[.60, .27], [.98, .29], [1.38, .30], [1.80, .30], [2.25, .28]]) add(0, p, 0, l); for (const s of [-1, 1]) { add(s * .92, .62, s * .25, .22); add(s * 1.30, .86, s * .4, .24); add(s * 1.42, .36, s * .2, .22); add(s * 1.95, .62, s * .1, .25); add(s * 2.0, .16, 0, .22); }
    const near = (x, y, z) => { let b = 9, hb = 0, rb = 0, Lb = 1; for (const { c, t, len } of C) { const px = x - c[0], py = y - c[1], pz = z - c[2], h = px * t[0] + py * t[1] + pz * t[2], r = sqrt(max(0, px * px + py * py + pz * pz - h * h)), d = max(r - .15, abs(h) - len); if (d < b) { b = d; hb = h; rb = r; Lb = len; } } return [hb, rb, Lb]; };
    const curl = (x, y, z) => { const [h, r, L] = near(x, y, z), q = abs(h) - L; return smax(smax(r - .122 - .010 * cos(h * 60), q, .02), -(r - .085), .012); };
    const hair = (x, y, z) => { let d = ell(x, y, z, 0, .18, -.13, .815, .865, .865); const line = .50 - .34 * ss(.30, .78, abs(x)) - (z < .2 ? (.2 - z) * 1.6 : 0); d = smax(d, line - y, .06); const [h, r, L] = near(x, y, z); const roll = sqrt(max(0, abs(h) - L * .62) ** 2 + max(0, r - .115) ** 2) - .048 - .006 * sin(h * 70); return smin(d, roll, .05); };
    const rings = (x, y, z) => { const a = abs(x), px = a - .84, py = y + .30, pz = z + .06; return sqrt((sqrt(py * py + pz * pz) - .085) ** 2 + px * px) - .020; };
    return { skin, hair, curl, rings, pins: (x, y, z) => { let d = 9; for (const { c, t, len } of C) for (const s of [-1, 1]) d = min(d, sqrt((sqrt(max(0, (x - c[0] - t[0] * len * s * .5) ** 2 + (y - c[1] - t[1] * len * s * .5) ** 2 + (z - c[2] - t[2] * len * s * .5) ** 2 - ((x - c[0]) * t[0] + (y - c[1]) * t[1] + (z - c[2]) * t[2] - len * s * .5) ** 2)) - .11) ** 2 + ((x - c[0]) * t[0] + (y - c[1]) * t[1] + (z - c[2]) * t[2] - len * s * .5) ** 2) - .010); return d; }, lips: lips(skin, { w: .19, up: .5, side: 1.5, full: 1.15 }), brow: brow(skin, .026, .035, .02),
      hood: hood(human({ ears: 0, nose: 1.05, chin: 1.1 }), (x, y, z) => { let d = 9; for (const { c, t, len } of C) d = min(d, cap(x, y, z, c[0] * .97 - t[0] * len * .8, c[1] - t[1] * len * .8, c[2] - t[2] * len * .8, c[0] * .97 + t[0] * len * .8, c[1] + t[1] * len * .8, c[2] + t[2] * len * .8, .125)); return d; }), skull: skull() }; },
  /* ---- a big man with a moustache */
  three: () => { const skin = human({ w: 1.06, jaw: 1.22, cheek: 1.18, chin: 1.25, nose: 1.28, neck: 1.32, ears: 1.16 }); const st = tube([[.0, -.325, .93, .070], [.14, -.345, .90, .098], [.30, -.385, .80, .080], [.47, -.36, .70, .056], [.61, -.25, .62, .040], [.665, -.12, .60, .030], [.60, -.035, .62, .022], [.525, -.06, .645, .012]]);
    const tash = (x, y, z) => { const a = abs(x); return smax(st(a, y, z) + .006 * sin(a * 46 + y * 30), -(a - .004), .02); };
    const plaster = (x, y, z) => { const r = rot(-28), [a, b] = r(x + .47, y + .06); const s = abs(skin(x, y, z) - .014) - .012; return z < 0 ? 1 : smax(s, box(a, b, 0, .155, .058, 1, .05), .012); };
    return { skin, tash, plaster, lips: lips(skin, { w: .17, up: .9, y0: -.475 }), brow: brow(skin, .058, -.005, -.015), hood: hood(human({ ears: 0, w: 1.06, jaw: 1.22, cheek: 1.18, chin: 1.2, nose: 1.15 }), (x, y, z) => cap(abs(x), y, z, .30, -.37, .76, .60, -.22, .56, .07, .05)), skull: skull() }; },
  /* ---- not a person at all */
  four: () => { const ear = (x, y, z, g = 0) => { const a = abs(x), t = clamp((y - .55) / .72); const cx = mix(.50, .66, t), cz = mix(-.10, -.02, t), w = mix(.30, .015, t) + g; const d = sqrt(((a - cx) / 1.0) ** 2 + ((z - cz) * 1.9) ** 2) - w; return max(d * .72, .45 - y, y - 1.30 - g); };
    const skin = (x, y, z) => { const a = abs(x); let d = ell(x, y, z, 0, .10, -.08, .90, .74, .78); d = smin(d, ell(a, y, z, .50, -.20, .20, .40, .36, .40), .22); d = smin(d, ell(x, y, z, 0, -.18, .62, .22, .20, .26), .16); d = smin(d, ell(a, y, z, .125, -.315, .745, .165, .135, .145), .05); d = smin(d, ell(x, y, z, 0, -.46, .60, .13, .09, .14), .06); d = smin(d, cap(x, y, z, 0, .10, .62, 0, -.10, .82, .10, .085), .10); d = smin(d, smax(ear(x, y, z), -ear(a + .0, y + .07, z - .085, -.04), .03), .07); d = smax(d, -ell(a, y, z, .315, .02, .90, .225, .185, .20), .10);
      if (y < -.3) d = smin(d, cap(x, y, z, 0, -.5, -.12, 0, -1.7, -.2, .42), .2); const ch = ss(.55, .85, a) * ss(.2, -.2, y); return d - ch * .03 * (.5 + .5 * sin(y * 30 + a * 9)); };
    const nose = (x, y, z) => { const a = abs(x); return smin(ell(x, y, z, 0, -.175, .885, .088, .048, .052), smin(cap(x, y, z, 0, -.20, .895, 0, -.29, .865, .012), cap(a, y, z, 0, -.30, .862, .13, -.375, .85, .011, .006), .012), .015); };
    const W = []; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) W.push(tube([[s * .17, -.27 - i * .035, .82, .009], [s * .55, -.22 - i * .065 + .02 * i, .80, .0075], [s * .98, -.24 - i * .12, .62, .004], [s * 1.18, -.30 - i * .16, .52, .002]])); const whisk = (x, y, z) => { let d = 9; for (const w of W) d = min(d, w(x, y, z)); return d; };
    const cskull = (x, y, z) => { const a = abs(x); let d = ell(x, y, z, 0, .12, -.18, .60, .52, .62); d = smin(d, ell(x, y, z, 0, -.08, .36, .34, .26, .34), .2); d = smin(d, ell(x, y, z, 0, -.22, .62, .20, .13, .16), .1); d = smax(d, -ell(a, y, z, .29, .03, .56, .205, .185, .32), .05); d = smax(d, -ell(x, y, z, 0, -.13, .80, .07, .06, .14), .03); d = smin(d, tube([[.24, -.17, .52, .05], [.52, -.18, .34, .045], [.68, -.10, .02, .042], [.58, -.02, -.24, .035]])(a, y, z), .05); let m = tube([[.0, -.44, .70, .055], [.13, -.46, .60, .05], [.34, -.44, .24, .055], [.46, -.26, -.04, .06], [.50, -.06, -.06, .035]])(a, y, z); d = min(d, m); d = min(d, cap(a, y, z, .125, -.27, .74, .135, -.44, .73, .036, .006), cap(a, y, z, .095, -.42, .74, .092, -.31, .76, .030, .005)); for (let i = 0; i < 4; i++) d = min(d, cap(a, y, z, .02 + i * .022, -.30, .765 - i * .004, .02 + i * .022, -.335, .77 - i * .004, .010, .006), cap(a, y, z, .20 + i * .045, -.27, .60 - i * .075, .205 + i * .045, -.345, .60 - i * .075, .030, .010)); return d; };
    return { skin, nose, whisk, hood: hood((x, y, z) => { const a = abs(x); let d = ell(x, y, z, 0, .10, -.08, .90, .76, .80); d = smin(d, ell(a, y, z, .46, -.22, .22, .40, .36, .40), .24); d = smin(d, ell(x, y, z, 0, -.26, .62, .24, .22, .26), .2); if (y < -.3) d = smin(d, cap(x, y, z, 0, -.5, -.12, 0, -1.7, -.2, .42), .2); return d; }, (x, y, z) => { const a = abs(x), zz = (z + .06) * 1.5; return cap(a, y, zz, .50, .50, 0, .655, 1.16, .03, .27, .035) * .8; }), skull: cskull }; },
};

/* ================================================================================================ things on their minds */
const MIND = {
  one: { slice: (x, y, z) => { const [a, b] = rot(-14)(x, y - .30); const yy = b + .02, w = clamp((yy + .30) / .56) * .25; let d = max(abs(a) - w, abs(z + .06) - .030, -yy - .30, yy - .22) - .012; return d; }, crust: (x, y, z) => { const [a, b] = rot(-14)(x, y - .30); return cap(a, b, z, -.25, .215, -.06, .25, .215, -.06, .058); }, bits: (x, y, z) => { const [a, b] = rot(-14)(x, y - .30); let d = 9; for (const [u, v, r] of [[-.09, .10, .058], [.10, .06, .055], [-.01, -.07, .052]]) d = min(d, max(hypot(a - u, b - v) - r, abs(z + .02) - .022) - .008); d = min(d, cap(a, b, z, .13, -.20, -.02, .14, -.27, -.02, .018, .026), cap(a, b, z, -.115, -.02, -.02, -.125, -.17, -.02, .018, .028)); return d; } },
  two: { slice: (x, y, z) => { let d = ball(x, y, z, 0, .24, -.08, .255); d = smin(d, (() => { const [a, b] = rot(-28)(x - .12, y - .46); return max(hypot(a, z + .08) - .075, abs(b) - .055) - .01; })(), .015); return d; }, crust: tube([[.15, .52, -.08, .018], [.19, .62, -.08, .018], [.28, .66, -.06, .017], [.35, .60, -.04, .016], [.42, .62, -.02, .014]]), bits: (x, y, z) => { let d = 9; for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2; d = min(d, cap(x, y, z, .43 + .03 * cos(a), .63 + .03 * sin(a), -.02, .43 + .10 * cos(a), .63 + .10 * sin(a), -.02, .012, .004)); } return d; } },
  three: { slice: (x, y, z) => { let d = ell(x, y, z, -.02, .10, -.08, .27, .165, .19); d = smin(d, ball(x, y, z, .13, .36, -.08, .145), .07); d = smin(d, cap(x, y, z, -.22, .15, -.08, -.33, .28, -.08, .07, .02), .06); d = smin(d, ell(x, y, z, -.05, .13, .10, .14, .08, .05), .02); return d; }, crust: (x, y, z) => smin(ell(x, y, z, .285, .34, -.08, .075, .022, .06), ell(x, y, z, .28, .315, -.08, .06, .018, .05), .01), bits: (x, y, z) => ball(x, y, abs(z + .08), .185, .40, .105, .024) },
  four: { slice: (x, y, z) => { let d = ell(x, y, z, .02, .16, -.12, .235, .125, .085); d = smin(d, ell(x, y, z, .16, .16, -.12, .11, .09, .07), .04); return d; }, crust: (x, y, z) => { let d = 9; for (const s of [-1, 1]) d = min(d, ell(...((p) => [p[0], p[1], z + .12])(rot(s * 38)(x + .24, y - .16)), -.09, 0, 0, .12, .05, .018)); d = min(d, ell(x, y, z, .0, .29, -.12, .10, .055, .016), ell(x, y, z, .02, .05, -.12, .05, .045, .014)); return d; }, bits: (x, y, z) => ball(x, y, abs(z + .12), .185, .185, .062, .020) },
};

/* ================================================================================================ out they go */
const LO = [-1.75, -2.72, -1.35], HI = [1.75, 1.75, 1.30], FINE = { skin: .031, hood: .034, hair: .031, skull: .030, spine: .034, jacket: .055, lips: .017, brow: .021, tash: .021, curl: .026, whisk: .0165, nose: .016, pins: .0165, rings: .018, ties: .022, plaster: .019, knot: .028, slice: .022, crust: .018, bits: .015 };
const want = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(PEOPLE);
for (const id of want) {
  const t0 = Date.now(), who = PEOPLE[id](), parts = { ...who, jacket, knot, spine, ...MIND[id] };
  const eye = (x, y, z) => ball(abs(x), y, z, EYE.x, EYE.y, EYE.z, EYE.r + .008), on = (names) => (x, y, z) => { let d = min(eye(x, y, z), jacket(x, y, z)); for (const n of names) if (parts[n]) d = min(d, parts[n](x, y, z)); return d; };
  const masked = sky(on(['skin', 'hood', 'knot']), LO, HI), bare = sky(on(['skin', 'hair', 'tash', 'curl', 'nose', 'ties']), LO, HI), list = {}, chunks = []; let at = 0, verts = 0;
  for (const [name, f] of Object.entries(parts)) {
    /* find the part's box first, so small parts get small grids */
    let lo = [9, 9, 9], hi = [-9, -9, -9]; const q = .07; for (let z = LO[2]; z <= HI[2]; z += q) for (let y = LO[1]; y <= HI[1]; y += q) for (let x = LO[0]; x <= HI[0]; x += q) if (f(x, y, z) < q * 1.1) { lo = [min(lo[0], x), min(lo[1], y), min(lo[2], z)]; hi = [max(hi[0], x), max(hi[1], y), max(hi[2], z)]; }
    if (lo[0] > hi[0]) { console.log('! empty', id, name); continue; }
    const m = mesh(f, lo.map((v) => v - q * 1.5), hi.map((v) => v + q * 1.5), FINE[name] || .03), n0 = m.P.length / 3, bone = ['skull', 'spine', 'pins', 'slice', 'crust', 'bits'].includes(name), A = bone ? new Float32Array(n0).fill(1) : masked(m), B = bone ? A : ['hood', 'knot'].includes(name) ? A : bare(m);
    /* order the triangles in space, number the vertices as they come up, store differences */
    const key = (t) => { let k = 0; for (let b = 0; b < 8; b++) for (let c = 0; c < 3; c++) k += (((((m.P[m.T[t * 3] * 3 + c] - LO[c]) / 4.6) * 256) >> b) & 1) * 2 ** (b * 3 + c); return k; }, nt = m.T.length / 3, ord = Array.from({ length: nt }, (_, t) => [key(t), t]).sort((a, b) => a[0] - b[0]), back = new Int32Array(n0).fill(-1), ix = new Int32Array(nt * 3), first = []; let c = 0;
    ord.forEach(([, t], i) => { for (let j = 0; j < 3; j++) { const v = m.T[t * 3 + j]; if (back[v] < 0) { back[v] = first.length; first.push(v); } ix[c++] = back[v]; } }); const n = first.length; if (n > 65535) throw new Error(name + ' has too many vertices');
    const bl = [9, 9, 9], bh = [-9, -9, -9]; for (const v of first) for (let k = 0; k < 3; k++) { bl[k] = min(bl[k], m.P[v * 3 + k]); bh[k] = max(bh[k], m.P[v * 3 + k]); }
    const pos = new Uint16Array(n * 3), nor = new Int8Array(n * 3), ao = new Uint8Array(n * 2), di = new Uint16Array(ix.length); for (let k = 0; k < 3; k++) { let p = 0, q2 = 0; first.forEach((v, i) => { const a = Math.round((m.P[v * 3 + k] - bl[k]) / (bh[k] - bl[k]) * 65535), b = Math.round(m.N[v * 3 + k] * 127); pos[k * n + i] = a - p; nor[k * n + i] = b - q2; p = a; q2 = b; }); }
    { let p = 0, q2 = 0; first.forEach((v, i) => { const a = Math.round(A[v] * 255), b = Math.round(B[v] * 255); ao[i] = a - p; ao[n + i] = b - q2; p = a; q2 = b; }); } { let top = 0; ix.forEach((v, i) => { di[i] = top + 1 - v; if (v > top) top = v; }); }
    const buf = Buffer.concat([Buffer.from(pos.buffer), Buffer.from(di.buffer), Buffer.from(nor.buffer), Buffer.from(ao.buffer)].concat((n * 5) % 2 ? [Buffer.alloc(1)] : [])); chunks.push(buf); list[name] = { at, n, t: ix.length, lo: bl.map((v) => +v.toFixed(5)), hi: bh.map((v) => +v.toFixed(5)) }; at += buf.length; verts += n;
  }
  const z = zlib.gzipSync(Buffer.concat(chunks), { level: 9 }); fs.writeFileSync(path.join(OUT, id + '.bin'), z); fs.writeFileSync(path.join(OUT, id + '.json'), JSON.stringify(list)); console.log(id, verts, 'vertices', (z.length / 1024).toFixed(0), 'KB', ((Date.now() - t0) / 1000).toFixed(1), 's', Object.entries(list).map(([k, v]) => k + ':' + v.n).join(' '));
}
