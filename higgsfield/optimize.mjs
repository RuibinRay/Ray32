/**
 * RAY[32]: turn what Higgsfield delivered into what the site loads. generate.mjs runs this by itself at the end.
 *
 *   node higgsfield/optimize.mjs                      everything new in higgsfield/renders
 *   node higgsfield/optimize.mjs --force              all of it again
 *   node higgsfield/optimize.mjs --from X --to Y      other folders (used to test this file without spending)
 *
 * Reads   higgsfield/renders/x-<one|two|three|four>-<face|mask|bone>.*, f-<place>.*, fly-<n>-<place>.mp4
 * Writes  assets/photo/*.webp and *.mp4, and src/photos.js: the list the rooms look at. A ninja only appears in that
 *         list once all three of its pictures are there, the flight only once all eight films are there,
 *         so a half finished batch never shows up on the site.
 *
 * The three pictures of a ninja go through the darkroom together (darkroom.mjs): laid exactly on top of one another, the
 * same vermilion behind all of them, the same size of head for all four (cast.mjs). That takes some ten seconds each,
 * so every ninja gets a process of its own.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { SHOTS } from './shots.mjs';
import { CAST, eyes } from './cast.mjs';
import { WALL, open, print, lay, move, shape, backdrop } from './darkroom.mjs';

sharp.cache(false);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2), flag = (n) => { const i = argv.indexOf('--' + n); return i > -1 ? argv[i + 1] : undefined; };
const FORCE = argv.includes('--force'), FROM = path.resolve(flag('from') || path.join(ROOT, 'higgsfield/renders')), TEST = flag('to'), OUT = path.resolve(TEST || path.join(ROOT, 'assets/photo')), LIST = TEST ? path.join(OUT, 'photos.js') : path.join(ROOT, 'src/photos.js');

const find = (id) => { for (const e of ['png', 'jpg', 'jpeg', 'webp', 'mp4']) { const f = path.join(FROM, `${id}.${e}`); if (fs.existsSync(f)) return f; } return null; };
const out = (n) => path.join(OUT, n), kb = (f) => Math.round(fs.statSync(f).size / 1024);
const fresh = (src, dst) => !FORCE && fs.existsSync(dst) && fs.statSync(dst).mtimeMs >= fs.statSync(src).mtimeMs;
/* write next to it, then swap: on Windows a file that is still being read cannot be written over */
const swap = async (dst, write) => { const tmp = dst.replace(/(\.\w+)$/, '.tmp$1'); await write(tmp); fs.renameSync(tmp, dst); };
const ff = (args) => new Promise((ok, no) => { const c = spawn('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: ['ignore', 'ignore', 'pipe'] }); let e = ''; c.stderr.on('data', (d) => (e += d)); c.on('error', no); c.on('close', (k) => (k ? no(new Error(e.trim().slice(0, 400))) : ok())); });
const each = async (list, n, fn) => { let i = 0; await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (i < list.length) await fn(list[i++]); })); };

fs.mkdirSync(OUT, { recursive: true });
const made = [], jobs = [];

/* ---- the darkroom: one ninja, three pictures */
const LAYERS = ['face', 'mask', 'bone'], TALL = 1250, WIDE = 2560, HIGH = 1440;
async function develop(k) {
  const { window: [mx, y0, h], head, eyes: E } = CAST[k], [F, M, B] = await Promise.all(LAYERS.map((l) => open(find(`x-${k}-${l}`)))), w = Math.round(h * 16 / 9), x0 = Math.round(mx - w / 2);
  /* the mask lies on the face by what the two share, the eyes; the X-ray by its outline */
  const lid = E.flatMap((e) => [...e.top, ...e.low].map(([x, y]) => [e.at[0] + x / 8, e.at[1] + y / 8])), X = lid.map((q) => q[0]), Y = lid.map((q) => q[1]), box = [(Math.min(...X) - 12) / F.w, (Math.min(...Y) - 7) / F.h, (Math.max(...X) + 12) / F.w, (Math.max(...Y) + 9) / F.h];
  const face = await backdrop(F), a = await lay(F, M, box), mask = await backdrop(move(M, a)), b = await lay(shape(face), shape(B), head, { reach: .014, zoom: .024 }), bone = move(B, b);
  const cut = async (p, l) => {
    const pad = { left: Math.max(0, -x0), top: Math.max(0, -y0), right: Math.max(0, x0 + w - p.w), bottom: Math.max(0, y0 + h - p.h) }, [r, g, bl] = l === 'bone' ? [0, 0, 0] : WALL;
    const whole = await print(p).extend({ ...pad, background: { r, g, b: bl } }).raw().toBuffer({ resolveWithObject: true }), pic = () => sharp(whole.data, { raw: whole.info }).extract({ left: Math.max(0, x0), top: Math.max(0, y0), width: w, height: h });
    const big = await pic().resize(WIDE, HIGH, { fit: 'fill', kernel: 'lanczos3' }).sharpen({ sigma: .8, m1: .3, m2: 1.1 }).raw().toBuffer({ resolveWithObject: true }), from = () => sharp(big.data, { raw: big.info });
    await swap(out(`x-${k}-${l}.webp`), (t) => from().webp({ quality: 83, effort: 5, smartSubsample: true }).toFile(t)); await swap(out(`x-${k}-${l}-tall.webp`), (t) => from().extract({ left: (WIDE - TALL) / 2, top: 0, width: TALL, height: HIGH }).webp({ quality: 80, effort: 5, smartSubsample: true }).toFile(t));
  };
  await Promise.all([cut(face, 'face'), cut(mask, 'mask'), cut(bone, 'bone')]);
  const say = (q) => `${((q.s - 1) * 100).toFixed(1)} %, ${(q.x * F.w).toFixed(1)} and ${(q.y * F.w).toFixed(1)} px, alike ${q.r.toFixed(2)}`; console.log(`  ${k}: mask moved by ${say(a)}; X-ray by ${say(b)}`);
}
if (flag('ninja')) { await develop(flag('ninja')); process.exit(0); }
const PICS = (k) => LAYERS.flatMap((l) => [out(`x-${k}-${l}.webp`), out(`x-${k}-${l}-tall.webp`)]);
/* made again when a picture is new, and also when the darkroom or the measurements are */
const HOW = ['cast.mjs', 'darkroom.mjs'].map((f) => path.join(ROOT, 'higgsfield', f)), due = Object.keys(CAST).filter((k) => LAYERS.every((l) => find(`x-${k}-${l}`))).filter((k) => PICS(k).some((f, i) => [find(`x-${k}-${LAYERS[i >> 1]}`), ...HOW].some((src) => !fresh(src, f))));
await Promise.all(due.map((k) => new Promise((ok, no) => { const c = spawn(process.execPath, [fileURLToPath(import.meta.url), '--ninja', k, '--from', FROM, ...(TEST ? ['--to', OUT] : [])], { stdio: 'inherit' }); c.on('error', no); c.on('close', (e) => (e ? no(new Error('the darkroom failed on ' + k)) : (made.push(...PICS(k)), ok()))); })));

/* the colour a picture has along its edge: the page around it is painted the same */
async function edge(file) {
  const m = await sharp(file).metadata(), h = Math.round(m.height * 0.7), w = Math.max(8, Math.round(m.width * 0.04)); const sum = [0, 0, 0];
  for (const left of [0, m.width - w]) { const s = await sharp(await sharp(file).extract({ left, top: 0, width: w, height: h }).png().toBuffer()).stats(); for (let k = 0; k < 3; k++) sum[k] += s.channels[k].mean / 2; }
  return '#' + sum.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
}

/* ---- stills: one for wide screens, one with the middle only for tall ones. Where the film is there, its own first picture is used, so that nothing moves when it takes over */
const films = SHOTS.filter((s) => s.kind === 'film'), have = films.filter((s) => find(s.id)), filmed = new Set(have.map((s) => s.start));
const stills = SHOTS.filter((s) => (s.kind || 'image') === 'image' && s.id.startsWith('f-') && find(s.id));
await each(stills.filter((s) => !filmed.has(s.id)), 3, async (s) => {
  const src = find(s.id), wide = out(s.id + '.webp'), tall = out(s.id + '-tall.webp');
  if (!fresh(src, wide)) { await swap(wide, (t) => sharp(src).resize({ width: 2048, height: 1152, fit: 'cover' }).webp({ quality: 84, effort: 5 }).toFile(t)); made.push(wide); }
  if (!fresh(src, tall)) { await swap(tall, (t) => sharp(src).resize({ width: 1000, height: 1152, fit: 'cover' }).webp({ quality: 80, effort: 5 }).toFile(t)); made.push(tall); }
});

/* ---- films: in the size they were made in (1888 x 1072), a key frame every sixth picture, so that scrolling can stop anywhere. Upright phones get the middle strip */
await each(have, 2, async (s) => {
  const src = find(s.id), wide = out(s.id + '.mp4'), tall = out(s.id + '-tall.mp4');
  const enc = (vf, crf) => ['-i', src, '-an', '-vf', vf, '-c:v', 'libx264', '-preset', 'slow', '-crf', String(crf), '-g', '6', '-keyint_min', '6', '-sc_threshold', '0', '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-movflags', '+faststart'];
  if (!fresh(src, wide)) { await swap(wide, (t) => ff([...enc('null', 26), t])); made.push(wide); }
  if (!fresh(src, tall)) { await swap(tall, (t) => ff([...enc('crop=604:ih', 26), t])); made.push(tall); }
  const first = [out(s.start + '.webp'), out(s.start + '-tall.webp')]; if (first.some((o) => !fresh(src, o))) { const png = path.join(OUT, `.${s.id}.png`); await ff(['-i', src, '-frames:v', '1', png]); const m = await sharp(png).metadata(); await swap(first[0], (t) => sharp(png).webp({ quality: 86, effort: 5 }).toFile(t)); await swap(first[1], (t) => sharp(png).extract({ left: Math.round((m.width - 604) / 2), top: 0, width: 604, height: m.height }).webp({ quality: 84, effort: 5 }).toFile(t)); fs.rmSync(png); made.push(...first); }
});

/* ---- the list for the rooms. The lids were traced on one certain portrait: for another one they are left out */
const book = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'higgsfield/manifest.json'), 'utf8')).images; } catch { return {}; } })();
const people = []; for (const k of ['one', 'two', 'three', 'four']) if (['face', 'mask', 'bone'].every((l) => fs.existsSync(out(`x-${k}-${l}.webp`)))) people.push({ id: k, edge: await edge(out(`x-${k}-mask.webp`)), ...(book[`x-${k}-face`]?.job_id === CAST[k].job ? { eyes: eyes(k) } : {}) });
const chain = have.length === films.length && films.length ? films.map((s) => s.id) : [];
const text = `/* Written by higgsfield/optimize.mjs. Which photographs and films have arrived; empty until the first batch is made. */\nexport const NINJAS = ${JSON.stringify(people)};\nexport const FLIGHT = ${JSON.stringify(chain)};\n`;
if (!fs.existsSync(LIST) || fs.readFileSync(LIST, 'utf8') !== text) fs.writeFileSync(LIST, text);

for (const f of made) jobs.push(`  ${path.basename(f).padEnd(28)} ${String(kb(f)).padStart(6)} KB`);
if (jobs.length) console.log(jobs.sort().join('\n'));
console.log(`\n  ${stills.length + 3 * people.length} pictures and ${have.length} of ${films.length} films found, ${made.length} files written.`);
console.log(`  On the site now: ${people.length} photographed ninjas, ${chain.length ? 'the filmed flight' : 'no filmed flight yet'}.\n`);
