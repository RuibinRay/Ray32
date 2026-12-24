/*
 * Turn the Blender bakes for the homepage gallery into what the page loads.
 *   node tools/enfilade-pack.mjs          blender/out/room-lm.f32 + room.json -> assets/home/room.webp, room.json
 *
 * Light is stored as its square root in 8 bits (more steps in the dark, where the eye sees them), with a little noise
 * added before rounding so gradients never band.
 */
import fs from 'node:fs';
import sharp from 'sharp';
sharp.cache(false);
fs.mkdirSync('assets/home', { recursive: true });

const N = 2048, SCALE = 2.2;                       // light above SCALE clips; the page multiplies it back
const buf = fs.readFileSync('blender/out/room-lm.f32');
let a = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);

/* two passes of a small edge-aware blur: the bake is path traced and still a little grainy */
function smooth(src, r, sigma) {
  const out = new Float32Array(src.length);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 3, R = src[i], G = src[i + 1], B = src[i + 2];
    if (R + G + B === 0) continue;
    let w = 0, sr = 0, sg = 0, sb = 0;
    for (let dy = -r; dy <= r; dy += 2) for (let dx = -r; dx <= r; dx += 2) {
      const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= N || Y >= N) continue;
      const j = (Y * N + X) * 3, r2 = src[j], g2 = src[j + 1], b2 = src[j + 2]; if (r2 + g2 + b2 === 0) continue;
      const e = (Math.abs(r2 - R) + Math.abs(g2 - G) + Math.abs(b2 - B)) / (R + G + B + 0.02);
      const k = Math.exp(-(e * e) / (sigma * sigma) - (dx * dx + dy * dy) / (r * r)); w += k; sr += r2 * k; sg += g2 * k; sb += b2 * k;
    }
    out[i] = sr / w; out[i + 1] = sg / w; out[i + 2] = sb / w;
  }
  return out;
}
a = smooth(a, 6, 0.12); a = smooth(a, 4, 0.08);

let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const px = Buffer.alloc(N * N * 3);
/* Blender's first row is the bottom one: flip, so the page can keep flipY off and use 1 - v */
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let c = 0; c < 3; c++) px[((N - 1 - y) * N + x) * 3 + c] = Math.max(0, Math.min(255, Math.floor(Math.sqrt(Math.min(1, a[(y * N + x) * 3 + c] / SCALE)) * 255 + rnd())));
await sharp(px, { raw: { width: N, height: N, channels: 3 } }).webp({ quality: 92, smartSubsample: true }).toFile('assets/home/room.webp');
await sharp(px, { raw: { width: N, height: N, channels: 3 } }).resize(1024).jpeg({ quality: 88 }).toFile('blender/out/room-lm-view.jpg');
const m = JSON.parse(fs.readFileSync('blender/out/room.json', 'utf8')); m.scale = SCALE;
fs.writeFileSync('assets/home/room.json', JSON.stringify(m));
console.log('room.webp', (fs.statSync('assets/home/room.webp').size / 1024).toFixed(0), 'KB, room.json', (fs.statSync('assets/home/room.json').size / 1024).toFixed(0), 'KB');
