/*
 * Noise, made in plain code: smooth random hills used for the ground, and two noise textures the shaders read everywhere.
 */
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
const GX = new Float32Array(256), GY = new Float32Array(256); for (let i = 0; i < 256; i++) { GX[i] = Math.cos(i / 256 * Math.PI * 2); GY[i] = Math.sin(i / 256 * Math.PI * 2); }
/** Gradient noise in two numbers, about -.7 to .7 */
export function gn(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, a = f * f * f * (f * (f * 6 - 15) + 10), b = g * g * g * (g * (g * 6 - 15) + 10);
  const p = hash(i, j) & 255, q = hash(i + 1, j) & 255, r = hash(i, j + 1) & 255, s = hash(i + 1, j + 1) & 255;
  const n0 = GX[p] * f + GY[p] * g, n1 = GX[q] * (f - 1) + GY[q] * g, n2 = GX[r] * f + GY[r] * (g - 1), n3 = GX[s] * (f - 1) + GY[s] * (g - 1);
  const u = n0 + (n1 - n0) * a, v = n2 + (n3 - n2) * a; return u + (v - u) * b;
}
export function fbm(x, y, n = 5) { let a = 0.5, s = 0; for (let i = 0; i < n; i++) { s += a * gn(x, y); const t = 1.6 * x + 1.2 * y + 3.7; y = -1.2 * x + 1.6 * y + 3.7; x = t; a *= 0.5; } return s; }
export function ridge(x, y, n = 5) { let a = 0.5, s = 0, w = 1; for (let i = 0; i < n; i++) { let r = 1 - Math.abs(gn(x, y)) * 1.9; r *= r; s += a * r * w; w = Math.min(1, r * 1.6); const t = 1.6 * x + 1.2 * y + 7.1; y = -1.2 * x + 1.6 * y + 7.1; x = t; a *= 0.5; } return s; }

const F = new Float32Array(1), I = new Int32Array(F.buffer);
/** 32 bit to 16 bit numbers. Small and quick; the values here never leave the plain range. */
export const half = (v) => { F[0] = v; const x = I[0], s = (x >>> 16) & 0x8000, e = ((x >>> 23) & 255) - 112; return e <= 0 ? s : e >= 31 ? s | 0x7bff : s | (e << 10) | ((x >>> 13) & 0x3ff); };

/* one layer of gradient noise that repeats after n cells, added into every fourth slot of out */
function layer2(out, ch, N, n, amp, seed) {
  const c = N / n, w = new Float32Array(c), k = 1 / c; for (let i = 0; i < c; i++) { const f = i * k; w[i] = f * f * f * (f * (f * 6 - 15) + 10); }
  for (let J = 0; J < n; J++) for (let Q = 0; Q < n; Q++) {
    const J1 = (J + 1) % n, Q1 = (Q + 1) % n, p = hash(Q + seed, J) & 255, q = hash(Q1 + seed, J) & 255, r = hash(Q + seed, J1) & 255, s = hash(Q1 + seed, J1) & 255;
    for (let j = 0; j < c; j++) { const g = j * k, b = w[j]; let o = ((J * c + j) * N + Q * c) * 4 + ch; for (let i = 0; i < c; i++, o += 4) { const f = i * k, a = w[i], u = (GX[p] * f + GY[p] * g) * (1 - a) + (GX[q] * (f - 1) + GY[q] * g) * a, v = (GX[r] * f + GY[r] * (g - 1)) * (1 - a) + (GX[s] * (f - 1) + GY[s] * (g - 1)) * a; out[o] += amp * (u + (v - u) * b); } }
  }
}
/** r, g: two noises, 32 cells across. b: distance to scattered points. a: five octaves. */
export async function noise2(N = 512, rest = () => {}) {
  const f = new Float32Array(N * N * 4), n = 32, c = N / n; layer2(f, 0, N, n, 1, 11); await rest(); layer2(f, 1, N, n, 1, 977);
  for (let o = 0, k = 8, a = 0.5; o < 5; o++, k *= 2, a *= 0.5) { await rest(); layer2(f, 3, N, k, a, 31 + o * 101); }
  const px = new Float32Array(n * n), py = new Float32Array(n * n); for (let i = 0; i < n * n; i++) { const h = hash(i, 5); px[i] = (h & 65535) / 65536; py[i] = (h >>> 16) / 65536; }
  for (let y = 0; y < N; y++) { if ((y & 31) === 0) await rest(); const fy = y / c, J = Math.floor(fy), gy = fy - J; for (let x = 0; x < N; x++) { const fx = x / c, Q = Math.floor(fx), gx = fx - Q; let d = 9; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const k = ((J + j + n) % n) * n + (Q + i + n) % n, a = i + px[k] - gx, b = j + py[k] - gy, e = a * a + b * b; if (e < d) d = e; } f[(y * N + x) * 4 + 2] = Math.sqrt(d); } }
  await rest(); const h = new Uint16Array(f.length); for (let i = 0; i < f.length; i++) h[i] = half(f[i]); return h;
}
/** A cube of cloud: r four octaves, g puffy, b and a two finer noises. */
export async function noise3(N = 48, rest = () => {}) {
  const out = new Uint8Array(N * N * N * 4), sum = new Float32Array(N * N * N * 4);
  const layer = async (ch, n, amp, seed, puff) => {
    const c = N / n, G = new Float32Array(n * n * n * 3); for (let i = 0; i < n * n * n; i++) { const h = hash(i, seed), z = (h & 1023) / 511.5 - 1, a = (h >>> 10 & 4095) / 4096 * 6.2832, r = Math.sqrt(Math.max(0, 1 - z * z)); G[i * 3] = r * Math.cos(a); G[i * 3 + 1] = r * Math.sin(a); G[i * 3 + 2] = z; }
    const T = Array.from({ length: N }, (_, i) => { const x = i / c, q = Math.floor(x), f = x - q; return [q, (q + 1) % n, f, f * f * f * (f * (f * 6 - 15) + 10)]; });
    let o = ch; for (let z = 0; z < N; z++) { if ((z & 7) === 0) await rest(); const [z0, z1, fz, wz] = T[z]; for (let y = 0; y < N; y++) { const [y0, y1, fy, wy] = T[y]; const A = (z0 * n + y0) * n, B = (z0 * n + y1) * n, C = (z1 * n + y0) * n, D = (z1 * n + y1) * n; for (let x = 0; x < N; x++, o += 4) { const t = T[x], x0 = t[0], x1 = t[1], fx = t[2], wx = t[3];
      const d = (b, dx, dy, dz) => G[b * 3] * dx + G[b * 3 + 1] * dy + G[b * 3 + 2] * dz;
      const a = d(A + x0, fx, fy, fz) * (1 - wx) + d(A + x1, fx - 1, fy, fz) * wx, b = d(B + x0, fx, fy - 1, fz) * (1 - wx) + d(B + x1, fx - 1, fy - 1, fz) * wx, e = d(C + x0, fx, fy, fz - 1) * (1 - wx) + d(C + x1, fx - 1, fy, fz - 1) * wx, g = d(D + x0, fx, fy - 1, fz - 1) * (1 - wx) + d(D + x1, fx - 1, fy - 1, fz - 1) * wx;
      const p = a + (b - a) * wy, q = e + (g - e) * wy; let v = p + (q - p) * wz; if (puff) v = 0.5 - Math.abs(v) * 1.7; sum[o] += v * amp; } } }
  };
  for (const l of [[0, 4, 0.5, 1], [0, 8, 0.25, 2], [0, 16, 0.125, 3], [1, 4, 0.55, 4, 1], [1, 8, 0.3, 5, 1], [1, 16, 0.15, 6, 1], [2, 8, 0.7, 7], [3, 16, 0.7, 8]]) await layer(...l);
  await rest();
  for (let i = 0; i < out.length; i++) out[i] = Math.max(0, Math.min(255, (sum[i] * ((i & 3) === 0 ? 1.15 : 1) + 0.5) * 255)); return out;
}
