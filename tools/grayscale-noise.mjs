/* Blue noise by void and cluster (Ulichney, 1993): a 64 x 64 tile in which every threshold level is evenly spread.
   Writes assets/grayscale/blue.png, one byte per pixel. Run once: node tools/grayscale-noise.mjs */
import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
const N = 64, A = N * N, S = 1.9, G = new Float64Array(A);
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) G[y * N + x] = Math.exp(-(Math.min(x, N - x) ** 2 + Math.min(y, N - y) ** 2) / (2 * S * S));
const add = (e, c, k) => { const cx = c % N, cy = (c / N) | 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) e[y * N + x] += k * G[((y - cy + N) % N) * N + ((x - cx + N) % N)]; };
const find = (e, b, on) => { let best = -1, v = on ? -Infinity : Infinity; for (let i = 0; i < A; i++) if (!!b[i] === on && (on ? e[i] > v : e[i] < v)) { v = e[i]; best = i; } return best; };
let seed = 32; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
const b = new Uint8Array(A), e = new Float64Array(A); for (let n = 0; n < A / 10;) { const i = (rnd() * A) | 0; if (!b[i]) { b[i] = 1; add(e, i, 1); n++; } }
for (;;) { const c = find(e, b, true); b[c] = 0; add(e, c, -1); const v = find(e, b, false); b[v] = 1; add(e, v, 1); if (v === c) break; }
const rank = new Int32Array(A), n = b.reduce((s, v) => s + v, 0);
{ const p = b.slice(), q = e.slice(); for (let r = n - 1; r >= 0; r--) { const c = find(q, p, true); p[c] = 0; add(q, c, -1); rank[c] = r; } }
{ const p = b.slice(), q = e.slice(); for (let r = n; r < A; r++) { const v = find(q, p, false); p[v] = 1; add(q, v, 1); rank[v] = r; } }
const raw = Buffer.alloc((N + 1) * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) raw[y * (N + 1) + 1 + x] = (rank[y * N + x] * 256 / A) | 0;
const chunk = (t, d) => { const h = Buffer.alloc(4), c = Buffer.alloc(4), body = Buffer.concat([Buffer.from(t), d]); h.writeUInt32BE(d.length); c.writeUInt32BE(crc32(body)); return Buffer.concat([h, body, c]); };
const head = Buffer.alloc(13); head.writeUInt32BE(N, 0); head.writeUInt32BE(N, 4); head[8] = 8;
writeFileSync('assets/grayscale/blue.png', Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
/* check: neighbours should differ far more than in white noise (mean step 85) */
let d = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) d += Math.abs(rank[y * N + x] - rank[y * N + ((x + 1) % N)]) * 256 / A; console.log('mean step between neighbours', (d / A).toFixed(1), '(white noise: 85)');
