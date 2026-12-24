/* Contact sheet of stills, for looking at: node tools/raytrace-sheet.mjs out.jpg cols width file... */
import sharp from 'sharp';
const [out, cols, width, ...files] = process.argv.slice(2);
const W = +width, imgs = [];
for (const f of files) { const b = await sharp(f).resize(W).toBuffer({ resolveWithObject: true }); imgs.push(b); }
const H = Math.max(...imgs.map((i) => i.info.height)), rows = Math.ceil(imgs.length / +cols);
await sharp({ create: { width: W * +cols + 8 * (+cols - 1), height: H * rows + 8 * (rows - 1), channels: 3, background: '#fff' } })
  .composite(imgs.map((im, i) => ({ input: im.data, left: (i % +cols) * (W + 8), top: Math.floor(i / +cols) * (H + 8) }))).jpeg({ quality: 88 }).toFile(out);
