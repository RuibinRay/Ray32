/* Small maths shared by every room. */
export const TAU = Math.PI * 2;
/** a phone held upright, and everything as narrow: not one held sideways, which may be only 568 pixels wide */
export const upright = (w, h) => w <= 540 || (w <= 720 && h > 480);
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const inv = (a, b, v) => clamp((v - a) / (b - a));
export const smooth = (a, b, v) => { const t = inv(a, b, v); return t * t * (3 - 2 * t); };
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
export const fract = (v) => v - Math.floor(v);
export const mod = (a, n) => ((a % n) + n) % n;
export const ease = {
  out: (t) => 1 - (1 - t) ** 3,
  outExpo: (t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t)),
  outBack: (t, s = 1.4) => 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2,
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  in: (t) => t * t * t,
};

/** Seeded random numbers, so a room can look the same twice. */
export function rng(seed = 1) {
  let a = seed >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (lo, hi) => lo + (hi - lo) * r();
  r.int = (lo, hi) => Math.floor(r.range(lo, hi + 1));
  r.pick = (list) => list[Math.floor(r() * list.length)];
  r.gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(TAU * r());
  return r;
}

/* Gradient noise in three dimensions, -1 to 1. */
const P = new Uint8Array(512);
{ const r = rng(7); const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) P[i] = p[i & 255]; }
const grad = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y; const v = h < 4 ? y : h === 12 || h === 14 ? x : z; return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); };
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
export function noise(x, y = 0, z = 0) {
  const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
  x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
  const u = fade(x), v = fade(y), w = fade(z);
  const A = P[X] + Y, AA = P[A] + Z, AB = P[A + 1] + Z, B = P[X + 1] + Y, BA = P[B] + Z, BB = P[B + 1] + Z;
  return lerp(
    lerp(lerp(grad(P[AA], x, y, z), grad(P[BA], x - 1, y, z), u), lerp(grad(P[AB], x, y - 1, z), grad(P[BB], x - 1, y - 1, z), u), v),
    lerp(lerp(grad(P[AA + 1], x, y, z - 1), grad(P[BA + 1], x - 1, y, z - 1), u), lerp(grad(P[AB + 1], x, y - 1, z - 1), grad(P[BB + 1], x - 1, y - 1, z - 1), u), v), w);
}

/** A value on a spring. stiffness ~ 120 to 400, damping 1 = no overshoot. */
export class Spring {
  constructor(value = 0, { stiffness = 220, damping = 0.85 } = {}) { this.x = value; this.to = value; this.v = 0; this.k = stiffness; this.z = damping; }
  step(dt) {
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n, w = Math.sqrt(this.k);
    for (let i = 0; i < n; i++) { this.v += (-this.k * (this.x - this.to) - 2 * this.z * w * this.v) * h; this.x += this.v * h; }
    return this.x;
  }
  set(v) { this.x = this.to = v; this.v = 0; }
  get still() { return Math.abs(this.v) < 1e-3 && Math.abs(this.x - this.to) < 1e-3; }
}

/* OKLCH to linear and display sRGB */
export function oklch(L, C, h) {
  const a = C * Math.cos(h * Math.PI / 180), b = C * Math.sin(h * Math.PI / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
export const toSRGB = (v) => { v = clamp(v); return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055; };
export const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const hexLinear = (hex) => [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255));
export const cssColor = (lin) => '#' + lin.map((v) => Math.round(toSRGB(v) * 255).toString(16).padStart(2, '0')).join('');

/* The spectrum the 32 rooms sit on: t = 0 is deep red, t = 1 is violet. */
const STOPS = [
  [0, 27, 0.68, 0.2], [0.12, 46, 0.75, 0.17], [0.25, 74, 0.83, 0.16], [0.34, 98, 0.89, 0.17], [0.44, 130, 0.86, 0.2], [0.53, 155, 0.8, 0.17],
  [0.61, 192, 0.82, 0.12], [0.7, 232, 0.76, 0.13], [0.8, 262, 0.68, 0.16], [0.9, 292, 0.67, 0.17], [1, 322, 0.72, 0.19],
];
export function spectrum(t) {
  t = clamp(t);
  let i = 0; while (i < STOPS.length - 2 && t > STOPS[i + 1][0]) i++;
  const [a, b] = [STOPS[i], STOPS[i + 1]], k = (t - a[0]) / (b[0] - a[0]);
  return oklch(lerp(a[2], b[2], k), lerp(a[3], b[3], k), lerp(a[1], b[1], k)).map((v) => clamp(v));
}
export const roomColor = (i, n = 32) => spectrum(i / (n - 1));
export const roomHex = (i, n = 32) => cssColor(roomColor(i, n));
/** Wavelength label for a room, in nanometres. */
export const roomNm = (i, n = 32) => Math.round(680 - (i / (n - 1)) * 280);
