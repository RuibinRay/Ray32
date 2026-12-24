// Enlarges pieces of pictures side by side: node tools/astray-crop.mjs out.jpg scale file,x,y,w,h [file,x,y,w,h ...]
import sharp from 'sharp';
const [,, out, k, ...all] = process.argv; const cut = [];
for (const a of all) { const [f, x, y, w, h] = a.split(','); cut.push({ b: await sharp(f).extract({ left: +x, top: +y, width: +w, height: +h }).resize(Math.round(w * k), null, { kernel: 'nearest' }).png().toBuffer(), w: Math.round(w * k), h: Math.round(h * k) }); }
let x = 0; const comp = cut.map((c) => { const r = { input: c.b, left: x, top: 0 }; x += c.w + 8; return r; });
await sharp({ create: { width: x - 8, height: Math.max(...cut.map((c) => c.h)), channels: 3, background: '#fff' } }).composite(comp).jpeg({ quality: 92 }).toFile(out);
