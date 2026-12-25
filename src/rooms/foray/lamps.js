/*
 * The light in the wet street, worked out once: what lamps, signs and shops throw on both walls (32 metres up) and on the
 * ground, and below that from where most of it comes. Nothing but sums, because the second thread does them.
 */
import { half } from './noise.js';
export const WALL = 9.2, Z0 = -334, PITCH = 19, KN = 28, LONG = KN * PITCH;        // half as wide as the street is, where it begins, how wide a house is, how many there are
const LW = 1024;
/** lamps: side, z. signs: side, height, how tall, z, colour. shops: side, z, width, colour. A picture of 1024 by 320 in half floats. */
export async function street(lamps, signs, shops, rest = () => {}) {
  const lit = new Float32Array(LW * 192 * 3), way = new Float32Array(LW * 128 * 3), out = new Uint16Array(LW * 320 * 4);
  /* x, y, z: a lamp, c: its colour, send: how much of it goes a certain way, reach: metres along the street */
  const shine = (x, y, z, c, reach, send, down = 1) => { const a = Math.max(0, Math.floor((Z0 - z - reach) / LONG * LW)), b = Math.min(LW - 1, Math.ceil((Z0 - z + reach) / LONG * LW)), lum = c[0] * .3 + c[1] * .5 + c[2] * .2;
    for (let i = a; i <= b; i++) { const dz = z - (Z0 - (i + .5) / LW * LONG); for (let side = 0; side < 2; side++) { const o = WALL - (side ? x : -x); if (o > 12 && reach < 9) continue; for (let j = 0; j < 64; j++) { const dy = y - (j + .5) * .5, q = o * o + dy * dy + dz * dz, l = Math.sqrt(q), e = o / l * send(dy / l, dz / l) / (q + .10), n = ((side ? 127 - j : j) * LW + i) * 3; lit[n] += c[0] * e; lit[n + 1] += c[1] * e; lit[n + 2] += c[2] * e; way[n] += o / l * e * lum; way[n + 1] += dy / l * e * lum; way[n + 2] += dz / l * e * lum; } }
      for (let j = 0; j < 64; j++) { const dx = x - (j - 31.5) * .3, q = dx * dx + y * y + dz * dz, l = Math.sqrt(q), e = down * (y / l) ** (down > 1 ? 4 : 1) * send(y / l, dz / l) / q, n = ((128 + j) * LW + i) * 3; lit[n] += c[0] * e; lit[n + 1] += c[1] * e; lit[n + 2] += c[2] * e; } } };
  for (const l of lamps) { await rest(); shine(l.sg * 6.3, 6.45, l.z, [27, 17.5, 16.5], 15, (y) => .07 + .93 * Math.max(0, y) ** 1.7, 5.6); }
  for (const s of signs) { await rest(); const n = Math.ceil(s.h); for (let i = 0; i < n; i++) shine(s.sg * (WALL - .75), s.y + (i + .5) * s.h / n, s.z, s.c.map((v) => v * s.h / n), 9, (y, z) => .06 + .94 * Math.abs(z)); }
  for (const b of shops) { await rest(); if (b.dark) continue; const up = (a, z, h) => { const m = Math.hypot(a, h); return Math.atan(z / a) - a / m * Math.atan(z / m); }, z0 = b.z - b.w / 2 + .3, z1 = b.z + b.w / 2 - .3, a0 = Math.max(0, Math.floor((Z0 - z1 - 9) / LONG * LW)), a1 = Math.min(LW - 1, Math.ceil((Z0 - z0 + 9) / LONG * LW)); for (let i = a0; i <= a1; i++) { const z = Z0 - (i + .5) / LW * LONG; for (let j = 0; j < 64; j++) { const a = Math.max(.12, WALL - b.sg * (j - 31.5) * .3), e = (up(a, z1 - z, 3.4) - up(a, z0 - z, 3.4)) * 1.15, n = ((128 + j) * LW + i) * 3; lit[n] += b.c[0] * e; lit[n + 1] += b.c[1] * e; lit[n + 2] += b.c[2] * e; } }
    if (b.on) for (let i = a0; i <= a1; i++) { const z = Z0 - (i + .5) / LW * LONG, zz = Math.max(0, z0 - z, z - z1); for (let j = 0; j < 24; j++) { const dy = 3.9 - (j + .5) * .5, e = .75 / (1 + (dy * dy + zz * zz) * 1.6), n = ((b.side ? 127 - j : j) * LW + i) * 3; lit[n] += b.c[0] * e; lit[n + 1] += b.c[1] * e; lit[n + 2] += b.c[2] * e; way[n] += .45 * e * .5; way[n + 1] += Math.sign(dy) * .8 * e * .5; } } }
  for (let i = 0, n = 0; i < LW * 320; i++, n += 4) { if (i % (LW * 24) === 0) await rest(); if (i < LW * 192) { for (let j = 0; j < 3; j++) out[n + j] = half(lit[i * 3 + j]); continue; } const m = (i - LW * 192) * 3, l = Math.hypot(way[m], way[m + 1], way[m + 2]), v = l > 1e-7 ? [way[m] / l, way[m + 1] / l, way[m + 2] / l] : [1, 0, 0]; for (let j = 0; j < 3; j++) out[n + j] = half(v[j]); }
  return out;
}
