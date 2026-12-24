/* Contact sheet: node tools/sheet.mjs out.jpg <columns> <cell width> file1 file2 … */
import sharp from 'sharp';
sharp.cache(false);
const [out, cols, w, ...files] = process.argv.slice(2);
const W = +w, C = +cols, meta = await sharp(files[0]).metadata(), H = Math.round(W * meta.height / meta.width), R = Math.ceil(files.length / C), g = 6;
const cells = await Promise.all(files.map(async (f, i) => ({ input: await sharp(f).resize(W, H, { fit: 'cover', position: 'top' }).toBuffer(), left: (i % C) * (W + g), top: Math.floor(i / C) * (H + g) })));
await sharp({ create: { width: C * W + (C - 1) * g, height: R * H + (R - 1) * g, channels: 3, background: '#222' } }).composite(cells).jpeg({ quality: 86 }).toFile(out);
console.log('sheet', out, files.length, 'pictures');
