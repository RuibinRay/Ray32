/*
 * Tries out snow crystals for ASTRAY: node tools/astray-flakes.mjs out.jpg "beta,gamma,alpha,steps" ...
 * The same rule runs on the visitor's graphics card (src/rooms/astray/crystal.js). Here it runs slowly, to choose from.
 * Rule after Clifford Reiter, "A local cellular model for snow crystal growth", 2005.
 */
import sharp from 'sharp';
const [out, ...list] = process.argv.slice(2), N = 160, C = N / 2, S = 240, cols = 6, sets = list.map((q) => q.split(',').map(Number)); const tiles = [];
for (const [beta, gamma, alpha = 1, steps = 400, late = 0, b2 = beta, g2 = gamma] of sets) {
  let s = new Float32Array(N * N).fill(beta), n = new Float32Array(N * N), ice = new Int16Array(N * N).fill(-1), last = 0; s[C * N + C] = 1; ice[C * N + C] = 0; const u = new Float32Array(N * N), r = new Uint8Array(N * N), D = [1, -1, N, -N, 1 - N, N - 1];
  let k = 0; for (; k < steps; k++) {
    const g = k < late ? g2 : gamma; let far = 0;
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const i = y * N + x; let q = s[i] >= 1; if (!q) for (const d of D) if (s[i + d] >= 1) { q = 1; break; } r[i] = q ? 1 : 0; u[i] = q ? 0 : s[i]; }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!x || !y || x === N - 1 || y === N - 1) u[y * N + x] = beta;
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const i = y * N + x; const a = (u[i + 1] + u[i - 1] + u[i + N] + u[i - N] + u[i + 1 - N] + u[i + N - 1]) / 6; n[i] = u[i] + alpha * .5 * (a - u[i]) + (r[i] ? s[i] + g : 0); if (n[i] >= 1 && ice[i] < 0) { ice[i] = k + 1; const p = x - C, q = y - C; far = Math.max(far, Math.sqrt(p * p + p * q + q * q)); } }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!x || !y || x === N - 1 || y === N - 1) n[y * N + x] = beta;
    [s, n] = [n, s]; last = Math.max(last, far); if (last > C * .86 * .5 * 2 * .8) { k++; break; }
  }
  const img = Buffer.alloc(S * S); const R = last * 1.06;
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const X = (px / S * 2 - 1) * R, Y = (py / S * 2 - 1) * R, b = Y / (Math.sqrt(3) / 2), a = X - b / 2; let v = 0; const fx = a + C, fy = b + C, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
    const at = (x, y) => { if (x < 0 || y < 0 || x >= N || y >= N) return 0; const q = y * N + x; return ice[q] < 0 ? 0 : .35 + .65 * Math.min(1, (s[q] - 1) * 1.2 + .25); };
    v = (at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx) * (1 - ty) + (at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx) * ty; img[py * S + px] = Math.min(255, v * 255);
  }
  tiles.push({ img, note: `${beta} ${gamma} ${alpha} n${k} r${last.toFixed(0)}` }); console.log(tiles.length, beta, gamma, alpha, 'steps', k, 'radius', last.toFixed(1), 'thickest', Math.max(...s).toFixed(2));
}
const rows = Math.ceil(tiles.length / cols); await sharp({ create: { width: cols * S, height: rows * S, channels: 3, background: '#0b1428' } }).composite(await Promise.all(tiles.map(async (q, i) => ({ input: await sharp(q.img, { raw: { width: S, height: S, channels: 1 } }).png().toBuffer(), left: (i % cols) * S, top: Math.floor(i / cols) * S })))).jpeg({ quality: 90 }).toFile(out);
