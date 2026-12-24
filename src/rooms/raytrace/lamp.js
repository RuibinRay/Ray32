/*
 * The lamp in numbers, straight from the Blender file (blender/raytrace.py --data writes lamp.json), and the one
 * camera move the pencil, the wire, the film and the path tracer all share. X runs to the front, Z is up, metres.
 */
import D from './lamp.json';
import { clamp } from '../../engine/math.js';
export { D };

export const FOV = Math.tan((D.fov * Math.PI) / 360);
export const TILT = (D.dims.tilt * Math.PI) / 180;
export const PARTS = D.parts;
const out = new Float64Array(6);

/** Monotone cubic through the keys: [azimuth, eye height, distance, target x y z]. The same sum Blender does. */
export function path(kind, p, res = {}) {
  const k = D.keys[kind], n = k.length;
  p = clamp(p, k[0][0], k[n - 1][0]);
  let i = 0; while (i < n - 2 && p > k[i + 1][0]) i++;
  const h = k[i + 1][0] - k[i][0], t = (p - k[i][0]) / h, t2 = t * t, t3 = t2 * t;
  for (let c = 0; c < 6; c++) {
    const y = (j) => k[j][c + 1], x = (j) => k[j][0], d = (j) => (y(j + 1) - y(j)) / (x(j + 1) - x(j));
    const m = (j) => { if (j < 1 || j > n - 2) return 0; const a = d(j - 1), b = d(j); if (a * b <= 0) return 0; const w1 = 2 * (x(j + 1) - x(j)) + (x(j) - x(j - 1)), w2 = x(j + 1) - x(j) + 2 * (x(j) - x(j - 1)); return (w1 + w2) / (w1 / a + w2 / b); };
    out[c] = (2 * t3 - 3 * t2 + 1) * y(i) + (t3 - 2 * t2 + t) * h * m(i) + (-2 * t3 + 3 * t2) * y(i + 1) + (t3 - t2) * h * m(i + 1);
  }
  const a = (out[0] * Math.PI) / 180;
  res.px = out[3] + out[2] * Math.sin(a); res.py = out[4] - out[2] * Math.cos(a); res.pz = out[1];
  res.tx = out[3]; res.ty = out[4]; res.tz = out[5];
  return res;
}

/** World point to CSS pixels, for a picture whose middle is cx, cy and whose height is h. */
export class View {
  constructor() { this.r = [1, 0, 0]; this.u = [0, 0, 1]; this.f = [0, 1, 0]; this.pos = [0, 0, 0]; this.x = 0; this.y = 0; this.z = 1; }
  set(c, box) {
    let fx = c.tx - c.px, fy = c.ty - c.py, fz = c.tz - c.pz; const l = Math.hypot(fx, fy, fz); fx /= l; fy /= l; fz /= l;
    const q = Math.hypot(fx, fy), r = this.r, u = this.u, f = this.f;
    r[0] = fy / q; r[1] = -fx / q; r[2] = 0;
    u[0] = r[1] * fz; u[1] = -r[0] * fz; u[2] = r[0] * fy - r[1] * fx;
    f[0] = fx; f[1] = fy; f[2] = fz;
    this.pos[0] = c.px; this.pos[1] = c.py; this.pos[2] = c.pz;
    this.cx = box.x + box.w / 2; this.cy = box.y + box.h / 2; this.k = box.h / 2 / FOV;
    return this;
  }
  /** Leaves the answer in this.x, this.y and the depth in this.z. */
  at(x, y, z) {
    const p = this.pos, r = this.r, u = this.u, f = this.f; x -= p[0]; y -= p[1]; z -= p[2];
    const d = (this.z = x * f[0] + y * f[1] + z * f[2]), k = this.k / d;
    this.x = this.cx + (x * r[0] + y * r[1]) * k; this.y = this.cy - (x * u[0] + y * u[1] + z * u[2]) * k;
    return this;
  }
}

/* ---- when each part moves (mirrors blender/raytrace.py) */
const io = (t) => { t = clamp(t); return t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; };
export function explode(p, i) {
  const o = PARTS[i].out;
  if (p <= 4) return p > 3 ? io((p - 3.06 - o * .45) / .62) : 0;
  return 1 - io((p - 4.6 - (.4 - o) * .3) / .24);
}
export const arrive = (p, i) => clamp((p - 4.06 - PARTS[i].arrive * .42) / .12);

/* ---- the leaning head: along the slope, sideways, out of the painted side */
export function head(tilt = TILT, roll = 0) {
  const c = Math.cos(tilt), s = Math.sin(tilt), a = [c, 0, s];
  const cr = Math.cos(roll), sr = Math.sin(roll);            // roll about the slope: side = (0,1,0), up = (-s,0,c)
  const side = [-s * sr, cr, c * sr], n = [-s * cr, -sr, c * cr];
  const arm = -D.dims.stem_x / Math.cos(TILT), b = D.ball;
  return { a, side, n, c: [b[0] + a[0] * arm, b[1], b[2] + a[2] * arm], arm };
}
export const HEAD = head();
const at3 = (h, s, t, z) => [h.c[0] + h.a[0] * s + h.side[0] * t + h.n[0] * z, h.c[1] + h.a[1] * s + h.side[1] * t + h.n[1] * z, h.c[2] + h.a[2] * s + h.side[2] * t + h.n[2] * z];
export { at3 };

/* ---- RAY as outlines on the table, metres */
const WORD = [['R', 0, 'M0 0H51A30 30 0 0 1 64 57L79.900 85.400L72 100H47L36 78V100H0Z'], ['A', 79, 'M54 0L108 100H0Z'], ['Y', 141, 'M0 0H38L50 25L62 0H100L69 60V100H54Z']];
export const LETTERS = WORD.map(([ch, ox, d]) => {
  const tok = d.match(/[MLHVAZ]|-?\d*\.?\d+/g), pts = []; let i = 0, x = 0, y = 0, c = '';
  while (i < tok.length) {
    if (/[A-Z]/.test(tok[i])) c = tok[i++];
    if (c === 'Z') continue;
    if (c === 'M' || c === 'L') { x = +tok[i++]; y = +tok[i++]; pts.push([x, y]); }
    else if (c === 'H') { x = +tok[i++]; pts.push([x, y]); }
    else if (c === 'V') { y = +tok[i++]; pts.push([x, y]); }
    else if (c === 'A') {
      const r0 = +tok[i], la = +tok[i + 3], sw = +tok[i + 4], nx = +tok[i + 5], ny = +tok[i + 6]; i += 7;
      const dx = (x - nx) / 2, dy = (y - ny) / 2, q = Math.hypot(dx, dy), r = Math.max(r0, q), k = ((la === sw ? -1 : 1) * Math.sqrt(Math.max(0, r * r - q * q))) / q;
      const cx = (x + nx) / 2 + k * dy, cy = (y + ny) / 2 - k * dx, a0 = Math.atan2(y - cy, x - cx); let da = Math.atan2(ny - cy, nx - cx) - a0;
      if (sw && da < 0) da += 2 * Math.PI; if (!sw && da > 0) da -= 2 * Math.PI;
      for (let s = 1; s <= 24; s++) pts.push([cx + r * Math.cos(a0 + (da * s) / 24), cy + r * Math.sin(a0 + (da * s) / 24)]);
      x = nx; y = ny;
    }
  }
  const w = D.word;
  return { ch, pts: pts.map(([u, v]) => [w.x + ((u + ox) / 241 - .5) * w.w, w.y + (.5 - v / 100) * w.h, 0]) };
});
