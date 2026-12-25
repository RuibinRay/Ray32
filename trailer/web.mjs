/*
 * The finished films, made light enough for the website, and their still pictures.
 *   node trailer/web.mjs                 assets/trailer.mp4 + .jpg and assets/trailer-tall.mp4 + .jpg
 *   node trailer/web.mjs --crf 27        sharper or lighter          --quick   a rough copy, only to test the pages with
 * Nobody downloads them unasked: the pages load a film only after a click (preload="none").
 * It also writes src/film.js: where the button at the end is, so that the pages can lay a real link over it. Build the site afterwards.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const ROOT = path.resolve(import.meta.dirname, '..'), argv = process.argv.slice(2), quick = argv.includes('--quick'), ci = argv.indexOf('--crf'), CRF = ci > -1 ? argv[ci + 1] : '27', STILL = 2.4;
const run = (args) => { const r = spawnSync('ffmpeg', ['-y', '-v', 'error', ...args], { encoding: 'utf8', maxBuffer: 1e8 }); if (r.status) throw new Error(r.stderr); };
for (const [form, name, size] of [['wide', 'trailer', '1600:900'], ['tall', 'trailer-tall', '900:1600']]) {
  const src = path.join(ROOT, `trailer/out/${form}.mp4`), out = path.join(ROOT, `assets/${name}.mp4`), tmp = out.replace('.mp4', '.tmp.mp4');
  if (!fs.existsSync(src)) { console.log(`${form}: trailer/out/${form}.mp4 is missing, run trailer/render.mjs ${form} first`); continue; }
  run(['-i', src, '-vf', `scale=${size}:flags=lanczos`, '-c:v', 'libx264', '-preset', quick ? 'veryfast' : 'slow', '-crf', quick ? '33' : CRF, '-maxrate', '6M', '-bufsize', '9M' /* the flight through FORAY alone would take twice that */, '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-g', '120', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', tmp]);
  fs.renameSync(tmp, out); run(['-ss', String(STILL), '-i', src, '-frames:v', '1', '-vf', `scale=${size}:flags=lanczos`, '-q:v', '3', out.replace('.mp4', '.jpg')]);
  console.log(`assets/${name}.mp4 ${(fs.statSync(out).size / 1e6).toFixed(1)} MB${quick ? ' (rough copy)' : ''}`);
}
const go = (form) => fs.readFileSync(path.join(ROOT, `trailer/out/button-${form}.json`), 'utf8');
fs.writeFileSync(path.join(ROOT, 'src/film.js'), `/* Written by trailer/web.mjs. The button at the end of the trailer, in shares of the picture, and the second it is there from. */\nexport const GO = { wide: ${go('wide')}, tall: ${go('tall')} };\n`);
