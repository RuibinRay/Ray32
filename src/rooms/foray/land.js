/*
 * The ground of the dunes and of the sunflower field and the bed of the sea as plain functions: x across, d metres along the
 * flight. No three.js in here: the second thread works these out.
 */
import { clamp, lerp, smooth as ss } from '../../engine/math.js';
import { gn, fbm, ridge } from './noise.js';
import { pathX } from './path.js';
const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };
/* five ridges, left to right. Ridge 2 is the one we follow. */
export function crestX(i, d) {
  if (i === 0) return -168 + 26 * Math.sin(d * 0.021 + 0.4);
  if (i === 1) return -74 + 17 * Math.sin(d * 0.034 + 2.3) + 5 * Math.sin(d * 0.083);
  if (i === 2) return ss(46, 74, d) * (1 - ss(172, 198, d)) * (8.5 * Math.sin(d * 0.0555 + 0.15) + 3.4 * Math.sin(d * 0.117 + 1.4)) + 1.2;
  if (i === 3) return 66 + 15 * Math.sin(d * 0.037 + 0.9) + 5 * Math.sin(d * 0.091 + 2);
  return 150 + 24 * Math.sin(d * 0.023 + 3.4);
}
export function crestH(i, d) {
  const end = (1 - ss(206, 262, d)) * lerp(0.12, 1, ss(52, 112, d));
  if (i === 2) return lerp(lerp(0.2, 5.3, ss(50, 100, d)), 14.4, ss(118, 196, d)) + 0.5 * Math.sin(d * 0.16);
  if (i === 1) return (13.5 + 5.5 * Math.sin(d * 0.041 + 1) + 1.6 * Math.sin(d * 0.1)) * end;
  if (i === 3) return (11.5 + 5 * Math.sin(d * 0.045 + 2.9) + 1.4 * Math.sin(d * 0.12)) * end;
  return i === 0 ? (24 + 7 * Math.sin(d * 0.027)) * end : (22 + 8 * Math.sin(d * 0.024 + 2)) * end;
}
/* steep slip face on the left, long back on the right */
const sheer = (H, t) => (t < 0 ? H + 0.6 * t + (t > -60 ? 0.0045 * t * t : 0) : H - 13 * (1 - Math.exp(-t * 0.03)) - 0.055 * t);
/* the ridge we follow begins and ends as a soft hump and is sharp only in between. L: how many metres its top is round */
const softly = (t, L) => (L > 0.01 ? Math.sign(t) * (Math.abs(t) - L * (1 - Math.exp(-Math.abs(t) / L))) : t);
const roundOf = (i, d) => (i === 2 ? 5 * (1 - ss(58, 88, d)) + 5 * ss(170, 196, d) : 0);
/** Where the last crest runs across our way. */
export const brinkAt = (x) => 197 + 0.0032 * x * x + 3 * Math.sin(x * 0.06 + 0.6);
const brink = (x, d) => { const q = d - brinkAt(x), H = 13.6 - 0.00055 * x * x + 0.7 * Math.sin(x * 0.045); return q > 0 ? H - 0.6 * q + (q < 62 ? 0.0046 * q * q : 0) : H + 0.115 * q; };
export const fieldY = (x, d) => 1.55 + 0.5 * Math.sin(x * 0.021 + 1) * Math.sin(d * 0.027) + 5 * ss(60, 190, Math.abs(x)) * (0.6 + 0.6 * Math.sin(d * 0.012 + 2)) + 7 * ss(300, 420, d);
/** Where the wood begins: a wide bend with two groves that stand forward on both sides of the way in. */
export const woodD = (x) => 259 + 0.0011 * x * x + 3 * Math.sin(x * 0.07 + 1) + 1.5 * Math.sin(x * 0.19 + 0.4) - 8 * Math.exp(-(((Math.abs(x) - 24) / 11) ** 2));
export function landY(x, d) {
  let h = lerp(0.02, -5.2 + 1.4 * gn(x * 0.017, d * 0.021), ss(48, 80, d) * ss(4, 26, Math.abs(x) + (d - 46) * 0.3));
  for (let i = 0; i < 5; i++) h = smax(h, sheer(crestH(i, d), softly(x - crestX(i, d), roundOf(i, d))), 1.6);
  const b = brink(x, d); h = smax(h, b, 1.2); h = lerp(h, b, ss(-1, 3, d - brinkAt(x)));
  h += 0.22 * gn(x * 0.1, d * 0.12) * ss(52, 70, d); h = lerp(h, Math.min(h, 0.02 + 0.035 * x * x), 1 - ss(46, 60, d));
  return d > 199 ? smax(h, fieldY(x, d), 2.4) : h;
}
/* the net: ten strips between eleven posts, odd posts sit on the crests */
export const STRIPS = 10, CELLS = 18, ACROSS = STRIPS * (CELLS + 1), D0 = 42;
const post = (i, d) => (i <= 0 ? -290 : i >= 10 ? 290 : i & 1 ? crestX(i >> 1, d) : lerp(crestX((i >> 1) - 1, d), crestX(i >> 1, d), 0.42));
export const ROWS = 470, rowD = (j) => (j <= 405 ? D0 + j * 0.4 : 204 + (j - 405) * 0.4 + ((j - 405) ** 2) * 0.034);
/** Every corner of the net: x, y, z. rest: called after every row, to let the page draw. */
export async function net(rest = () => {}) {
  const p = new Float32Array(ACROSS * (ROWS + 1) * 3); let k = 0;
  for (let j = 0; j <= ROWS; j++) { await rest(); const d = rowD(j); for (let s = 0; s < STRIPS; s++) { const a = post(s, d), b = post(s + 1, d), odd = s & 1; for (let i = 0; i <= CELLS; i++) { const f = i / CELLS, x = lerp(a, b, odd ? f ** 1.75 : 1 - (1 - f) ** 1.75); p[k++] = x; p[k++] = landY(x, d); p[k++] = -d; } } }
  return p;
}
/** What the dunes are drawn from: the corners of the net, the slope at each, the triangles between them. */
export async function ground(rest = () => {}) {
  const p = await net(rest), n = new Float32Array(p.length), at = (j, i) => (j * ACROSS + i) * 3, ix = new Uint32Array(STRIPS * CELLS * ROWS * 6), W = CELLS + 1; let k = 0;
  for (let j = 0; j <= ROWS; j++) for (let s = 0; s < STRIPS; s++) for (let i = 0; i <= CELLS; i++) {
    if (!s && !i) await rest();
    const o = at(j, s * W + i), a = at(j, s * W + Math.min(CELLS, i + 1)), b = at(j, s * W + Math.max(0, i - 1)), c = at(Math.min(ROWS, j + 1), s * W + i), e = at(Math.max(0, j - 1), s * W + i);
    const ux = p[a] - p[b], uy = p[a + 1] - p[b + 1], uz = p[a + 2] - p[b + 2], vx = p[c] - p[e], vy = p[c + 1] - p[e + 1], vz = p[c + 2] - p[e + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1; n[o] = x / l; n[o + 1] = y / l; n[o + 2] = z / l;
    if (j < ROWS && i < CELLS) { const q = j * ACROSS + s * W + i, t = q + ACROSS; ix[k++] = q; ix[k++] = q + 1; ix[k++] = t; ix[k++] = q + 1; ix[k++] = t + 1; ix[k++] = t; }
  }
  await rest();
  /* even posts lie in smooth sand: both sides share one slope */
  for (let j = 0; j <= ROWS; j++) for (let s = 1; s < STRIPS; s += 2) { const a = at(j, s * W + CELLS), b = s + 1 < STRIPS ? at(j, (s + 1) * W) : a; for (let i = 0; i < 3; i++) n[a + i] = n[b + i] = (n[a + i] + n[b + i]) / 2; }
  return [p, n, ix];
}

/* the bed of the sea: a lane of sand between the slopes of the reef */
export function bedY(x, d) { const ax = Math.abs(x - pathX(-d)); return -18.2 + 0.55 * fbm(x * 0.13, d * 0.11, 3) + ss(2.2, 9, ax) * (2.9 + 2.6 * ridge(x * 0.12 + 3, d * 0.10, 3)) + ss(9, 22, ax) * 4; }
export const bedN = (x, d) => { const e = 0.2, a = (bedY(x + e, d) - bedY(x - e, d)) / (2 * e), b = (bedY(x, d + e) - bedY(x, d - e)) / (2 * e), l = Math.hypot(a, 1, b); return [-a / l, 1 / l, b / l]; };
/** nx by ny fields of it, small ones in the lane and larger ones outside: corners and slopes. */
export async function seabed(nx, ny, rest = () => {}) {
  const p = new Float32Array((nx + 1) * (ny + 1) * 3), n = new Float32Array(p.length); let k = 0;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++, k += 3) { if (i % 32 === 0) await rest(); const s = Math.fround(i / nx) * 2 - 1, x = Math.sign(s) * Math.abs(s) ** 1.6 * 32, d = 292 + Math.fround(j / ny) ** 1.25 * 112; p[k] = x; p[k + 1] = bedY(x, d); p[k + 2] = -d; n.set(bedN(x, d), k); }
  return [p, n];
}
