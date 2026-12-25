/*
 * Build what gets published.
 *   node tools/build.mjs           write the pages, bundle src/ into js/, report sizes and missing pieces
 *   node tools/build.mjs --out X   also copy only the files the site needs into folder X
 */
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { ROOMS } from '../src/data.js';
import { TARGET } from './target.mjs';
import { mark, remark } from './mark.mjs';
const ROOT = path.resolve(import.meta.dirname, '..'), at = (...p) => path.join(ROOT, ...p);
const out = process.argv.includes('--out') ? path.resolve(process.argv[process.argv.indexOf('--out') + 1]) : null;
const t0 = Date.now();
for (const s of ['tools/pages.mjs', 'tools/home.mjs']) { const r = spawnSync(process.execPath, [at(s)], { cwd: ROOT, encoding: 'utf8' }); if (r.status) { console.error(r.stdout + r.stderr); process.exit(1); } }

/* one bundle per page, with what they share (three.js, the engine) split off so a browser fetches it once */
const have = ROOMS.filter((r) => fs.existsSync(at('src/rooms', r.id + '.js'))), missing = ROOMS.filter((r) => !have.includes(r)).map((r) => r.id);
fs.rmSync(at('js'), { recursive: true, force: true });
/* a second thread is a script of its own, in one piece */
await esbuild.build({ absWorkingDir: ROOT, entryPoints: ['src/rooms/foray/thread.js'], outbase: 'src', outdir: 'js', bundle: true, format: 'iife', target: TARGET, minify: true, legalComments: 'none', logLevel: 'warning' });
const res = await esbuild.build({
  absWorkingDir: ROOT, entryPoints: ['src/home.js', ...have.map((r) => `src/rooms/${r.id}.js`)], outbase: 'src', outdir: 'js', bundle: true, splitting: true, format: 'esm', target: TARGET, minify: true, metafile: true,
  loader: { '.glsl': 'text', '.wgsl': 'text' }, chunkNames: 'chunks/[name]-[hash]', define: { __THREAD__: JSON.stringify('?v=' + mark(at('js/rooms/foray/thread.js'))) }, legalComments: 'none', logLevel: 'warning',
  banner: { js: '/* RAY[32]. The readable source is in src/. */' },
});
const gz = (f) => zlib.gzipSync(fs.readFileSync(f)).length, kb = (n) => (n / 1024).toFixed(0) + ' KB';
const weigh = (entry) => { const seen = new Set(), go = (f) => { if (seen.has(f)) return; seen.add(f); for (const i of res.metafile.outputs[f]?.imports || []) if (i.kind === 'import-statement') go(i.path); }; go(entry); return [...seen].reduce((n, f) => n + gz(at(f)), 0); };
const rows = [['home', weigh('js/home.js')], ...have.map((r) => [r.id, weigh(`js/rooms/${r.id}.js`)])];
console.log(rows.map(([n, b]) => `${n} ${kb(b)}`).join(', ') + '  (code per page, gzipped)');
if (missing.length) console.log('! no script yet: ' + missing.join(', '));

/* every file the pages, styles and scripts mention has to exist */
const broken = new Set(), ref = (from, u) => { if (!u || /^(https?:|data:|blob:|#|mailto:)/.test(u)) return; const f = path.resolve(path.dirname(from), decodeURIComponent(u.split(/[?#]/)[0])); if (!fs.existsSync(f)) broken.add(path.relative(ROOT, from).replace(/\\/g, '/') + ' -> ' + u); };
const pages = [at('index.html'), ...ROOMS.map((r) => at('rooms', r.id + '.html'))]; remark(pages);
for (const p of pages) { const h = fs.readFileSync(p, 'utf8'); for (const m of h.matchAll(/\b(?:src|href|poster|data-wide|data-tall)="([^"]+)"/g)) ref(p, m[1]); for (const m of h.matchAll(/og:image" content="([^"]+)"/g)) ref(p, m[1]); }
for (const f of [at('css/site.css'), at('css/home.css'), ...ROOMS.map((r) => at('css/rooms', r.id + '.css')).filter(fs.existsSync)]) for (const m of fs.readFileSync(f, 'utf8').matchAll(/url\(["']?([^"')]+)/g)) ref(f, m[1]);
for (const r of ROOMS) for (const x of ['jpg', 'mp4']) if (!fs.existsSync(at('assets/previews', `${r.id}.${x}`))) broken.add(`preview ${r.id}.${x}`);
if (broken.size) console.log('! missing files:\n  ' + [...broken].join('\n  '));

if (out) {
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
  for (const d of ['index.html', '404.html', 'rooms', 'css', 'js', 'assets']) if (fs.existsSync(at(d))) fs.cpSync(at(d), path.join(out, d), { recursive: true });
  fs.writeFileSync(path.join(out, '.nojekyll'), '');
  const all = fs.readdirSync(out, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => fs.statSync(path.join(e.parentPath, e.name)).size);
  console.log(`${path.relative(ROOT, out)}: ${all.length} files, ${(all.reduce((a, b) => a + b, 0) / 1048576).toFixed(1)} MB`);
}
console.log(`built in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
