/*
 * Packs the baked house for the web: node tools/astray-pack.mjs [--q 86] [--pictures]
 * Three lights sit in the red, green and blue of each sheet. The room seen from the globe is one picture with the lamp
 * above and the moon below. The meshes go through meshopt.
 */
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import sharp from 'sharp';
sharp.cache(false); sharp.concurrency(2);
const root = path.resolve(import.meta.dirname, '..'), src = path.join(root, 'blender/out/astray-bake'), dst = path.join(root, 'assets/astray'), args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
fs.mkdirSync(dst, { recursive: true }); let all = 0; const say = (f) => { const n = fs.statSync(path.join(dst, f)).size; all += n; console.log(`${f}: ${(n / 1024).toFixed(0)} KB`); };
const read = (n) => fs.readFileSync(path.join(src, n + '.rgb'));
for (const [name, files, W, q] of [['room', ['room'], 0, 84], ['yard', ['yard'], 0, 84], ['ground', ['ground'], 0, 84], ['floor', ['floor', 'floor-b'], 1024, 84], ['around', ['around-lamp', 'around-moon'], 1024, 88]]) {
  const raw = Buffer.concat(files.map(read)), w = W || Math.round(Math.sqrt(raw.length / 3)), h = raw.length / 3 / w;
  await sharp(raw, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: +opt('q', q), effort: 6, smartSubsample: true }).toFile(path.join(dst, name + '.webp')); console.log(name, w, h); say(name + '.webp');
  if (args.includes('--look')) await sharp(raw, { raw: { width: w, height: h, channels: 3 } }).png().toFile(path.join(src, name + '.png'));
}
if (!args.includes('--pictures')) {
  const cli = path.join(root, 'node_modules/@gltf-transform/cli/bin/cli.js'), run = (...a) => execFileSync(process.execPath, [cli, ...a], { stdio: ['ignore', 'pipe', 'inherit'] });
  for (const name of ['room', 'yard']) {
    const p = path.join(src, name + '-1.glb'), q = path.join(src, name + '-2.glb'); run('prune', path.join(src, name + '-raw.glb'), p, '--keep-attributes', 'true', '--keep-leaves', 'false'); run('weld', p, q);
    run('meshopt', q, path.join(dst, name + '.glb'), '--level', 'high', '--quantize-position', '14', '--quantize-normal', '8', '--quantize-texcoord', '14', '--quantize-color', '8', '--quantize-generic', '8'); say(name + '.glb');
  }
}
fs.copyFileSync(path.join(src, 'astray.json'), path.join(dst, 'astray.json')); say('astray.json');
console.log(`total ${(all / 1048576).toFixed(2)} MB`);
