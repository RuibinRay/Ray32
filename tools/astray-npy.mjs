// looks at a baked sheet: node tools/astray-npy.mjs out.jpg name W H [gain] [x y w h]
import fs from 'node:fs'; import path from 'node:path'; import sharp from 'sharp';
const [out, name, W_, H_, g = 1, x, y, w, h] = process.argv.slice(2), W = +W_, H = +H_, b = fs.readFileSync(path.resolve(import.meta.dirname, '../blender/out/astray-bake', name + '.npy')), n = b.readUInt16LE(8), at = 10 + n;
const half = (u) => { const s = u & 0x8000 ? -1 : 1, e = (u >> 10) & 31, m = u & 1023; return s * (e ? e === 31 ? 65504 : 2 ** (e - 15) * (1 + m / 1024) : 2 ** -14 * (m / 1024)); };
const px = Buffer.alloc(W * H); for (let i = 0; i < W * H; i++) px[(H - 1 - Math.floor(i / W)) * W + (i % W)] = Math.min(255, 255 * Math.cbrt(half(b.readUInt16LE(at + i * 2)) * g));
let s = sharp(px, { raw: { width: W, height: H, channels: 1 } }); if (x !== undefined) s = s.extract({ left: +x, top: +y, width: +w, height: +h }); await s.jpeg({ quality: 90 }).toFile(path.resolve(import.meta.dirname, '..', out)); console.log('ok');
