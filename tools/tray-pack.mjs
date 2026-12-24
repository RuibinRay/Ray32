/*
 * Packs the baked town for the web: node tools/tray-pack.mjs
 * The light sheets become webp, the numbers are copied, and the mesh goes through meshopt in two parcels: first the
 * tray with its shops, then what may arrive a moment later (trees, people, boats and the train).
 */
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import sharp from 'sharp'; import { NodeIO } from '@gltf-transform/core';
sharp.cache(false); sharp.concurrency(2);
const root = path.resolve(import.meta.dirname, '..'), src = path.join(root, 'blender/out/tray-bake'), dst = path.join(root, 'assets/tray'), args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
fs.mkdirSync(dst, { recursive: true }); let all = 0; const say = (f) => { const n = fs.statSync(path.join(dst, f)).size; all += n; console.log(`${f}: ${(n / 1024).toFixed(0)} KB`); };
for (const [name, q] of [['light-day', 82], ['light-night', 82], ['light-neon', 80]]) {
  const raw = fs.readFileSync(path.join(src, name + '.rgb')), W = Math.round(Math.sqrt(raw.length / 3));
  await sharp(raw, { raw: { width: W, height: W, channels: 3 } }).webp({ quality: +opt('q', q), effort: 6, smartSubsample: true }).toFile(path.join(dst, name + '.webp')); say(name + '.webp');
  if (args.includes('--look')) await sharp(raw, { raw: { width: W, height: W, channels: 3 } }).png().toFile(path.join(src, name + '.png'));
}
{ // the table: day, moon and lamps one below the other, because webp smears what sits in the same pixel
  const raw = fs.readFileSync(path.join(src, 'cloth.rgb')), W = 560, H = 440, out = Buffer.alloc(W * H * 3); for (let c = 0; c < 3; c++) for (let i = 0; i < W * H; i++) out[c * W * H + i] = raw[i * 3 + c];
  /* the lamps' light on the cloth: the box's own wall draws a hard line there, and a few rays too many leave specks. Both go. */
  (await sharp(out.subarray(2 * W * H), { raw: { width: W, height: H, channels: 1 } }).median(7).blur(11).extractChannel(0).raw().toBuffer()).copy(out, 2 * W * H);
  await sharp(out, { raw: { width: W, height: H * 3, channels: 1 } }).webp({ quality: 94, effort: 6 }).toFile(path.join(dst, 'cloth.webp')); say('cloth.webp');
}
if (!args.includes('--pictures')) {
  const cli = path.join(root, 'node_modules/@gltf-transform/cli/bin/cli.js'), run = (...a) => execFileSync(process.execPath, [cli, ...a], { stdio: ['ignore', 'pipe', 'inherit'] }), io = new NodeIO();
  const a = path.join(src, 'tray-raw.glb'), first = (n) => !/^(green|boat|loco|wag)/.test(n);
  for (const [name, keep] of [['tray-1', first], ['tray-2', (n) => !first(n)]]) {
    const doc = await io.read(a); for (const n of doc.getRoot().listNodes()) if (!keep(n.getName())) { n.getMesh()?.dispose(); n.dispose(); } const p = path.join(src, name + '-raw.glb'), q = path.join(src, name + '-weld.glb'); await io.write(p, doc);
    run('prune', p, p, '--keep-attributes', 'true', '--keep-leaves', 'false'); run('weld', p, q); run('meshopt', q, path.join(dst, name + '.glb'), '--level', 'high', '--quantize-position', '14', '--quantize-normal', '8', '--quantize-texcoord', '14', '--quantize-color', '8', '--quantize-generic', '8'); say(name + '.glb');
  }
  fs.rmSync(path.join(dst, 'tray.glb'), { force: true });
}
fs.copyFileSync(path.join(src, 'tray.json'), path.join(dst, 'tray.json')); say('tray.json'); if (fs.existsSync(path.join(dst, 'signs.webp'))) say('signs.webp');
console.log(`total ${(all / 1048576).toFixed(2)} MB`);
