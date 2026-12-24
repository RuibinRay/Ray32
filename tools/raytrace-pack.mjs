/*
 * Packs the lamp film for the web: node tools/raytrace-pack.mjs [--q 66] [--kinds land,port] [--try]
 * Four files a format, coarse to fine: every 8th frame, then the 4ths, the 2nds and the rest, so the film can be
 * scrubbed as soon as the first file is in. A file is: length of the index, the index as JSON, the pictures.
 */
import fs from 'node:fs'; import path from 'node:path'; import sharp from 'sharp';
sharp.cache(false); sharp.concurrency(2);
const root = path.resolve(import.meta.dirname, '..'), args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const src = path.join(root, 'blender/out/raytrace'), dst = path.join(root, 'assets/raytrace'), film = JSON.parse(fs.readFileSync(path.join(root, 'blender/out/raytrace-data.json'))).film, N = film.length;
const Q = +opt('q', 88), kinds = opt('kinds', 'land,port').split(','); fs.mkdirSync(dst, { recursive: true });
let all = 0;
for (const kind of kinds) {
  const dir = path.join(src, kind), have = (i) => path.join(dir, String(i).padStart(3, '0') + '.png'), out = [[], [], [], []]; let missing = 0;
  const level = (i) => (i % 8 === 0 || i === N - 1 ? 0 : i % 4 === 0 ? 1 : i % 2 === 0 ? 2 : 3);
  for (let i = 0; i < N; i++) {
    if (!fs.existsSync(have(i))) { missing++; continue; }
    // the frames people stop on get a little more
    const d = Math.min(...[3, 4, 5, 6].map((s) => Math.abs(film[i] - s))), q = Q + (d < .01 ? 4 : 0) + (film[i] > 5.3 ? 2 : 0);
    out[level(i)].push([i, await sharp(have(i)).webp({ quality: q, effort: 6, smartSubsample: true }).toBuffer()]);
  }
  out.forEach((list, l) => {
    let at = 0; const head = list.map(([i, b]) => { const r = [i, at, b.length]; at += b.length; return r; }), j = Buffer.from(JSON.stringify(head)), n = Buffer.alloc(4); n.writeUInt32LE(j.length);
    const f = Buffer.concat([n, j, ...list.map((x) => x[1])]); if (!args.includes('--try')) fs.writeFileSync(path.join(dst, `${kind}-${l}.bin`), f); all += f.length;
    console.log(`${kind}-${l}: ${list.length} pictures, ${(f.length / 1024).toFixed(0)} KB`);
  });
  if (missing) console.log(`${kind}: ${missing} frames are not rendered yet`);
  const hi = path.join(src, kind + '-hi');
  if (fs.existsSync(hi)) for (const f of fs.readdirSync(hi).filter((x) => /^\d+\.png$/.test(x))) { const b = await sharp(path.join(hi, f)).webp({ quality: 80, effort: 6, smartSubsample: true }).toBuffer(); if (!args.includes('--try')) fs.writeFileSync(path.join(dst, `${kind}-hi-${parseInt(f)}.webp`), b); all += b.length; console.log(`${kind}-hi-${parseInt(f)}: ${(b.length / 1024).toFixed(0)} KB`); }
}
console.log(`total ${(all / 1048576).toFixed(2)} MB`);
