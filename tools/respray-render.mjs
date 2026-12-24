/*
 * Photograph the eight designs of RESPRAY so the spray gun has something to paint with.
 *   node tools/respray-render.mjs                       all of them, into assets/respray/
 *   node tools/respray-render.mjs --only swiss --look   PNG files for looking at, into the temp folder
 * --size desk|phone  --dpr 1.35  --q 74 (the halftones of the zine take less). Needs the preview server on --port 4187.
 */
import puppeteer from 'puppeteer-core';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { DESIGNS, pageHTML } from '../src/rooms/respray/page.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), A = process.argv, has = (k) => A.includes('--' + k), val = (k, d) => (has(k) ? A[A.indexOf('--' + k) + 1] : d);
const port = val('port', '4187'), only = val('only', '').split(',').filter(Boolean), sizes = has('size') ? [val('size')] : ['desk', 'phone'], look = has('look');
const SIZE = { desk: [1080, 720, Number(val('dpr', 1.35))], phone: [360, 640, Number(val('dpr', 2))] };
/* one of the two browser slots the project's tools share: a slot whose owner has ended counts as free */
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true });
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
for (let mine = false; !mine;) { for (const s of ['a', 'b']) { const f = path.join(LOCKS, s), pid = fs.existsSync(f) ? Number(fs.readFileSync(f, 'utf8')) : 0; if (!pid || !alive(pid)) { fs.writeFileSync(f, String(process.pid)); mine = true; break; } } if (!mine) await new Promise((r) => setTimeout(r, 300)); }

const browser = await puppeteer.launch({ timeout: 120000, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--hide-scrollbars', '--no-first-run', '--disable-extensions', '--font-render-hinting=none'] });
try {
  for (const size of sizes) for (const d of DESIGNS) {
    if (only.length && !only.includes(d.id)) continue;
    const page = await browser.newPage(); page.on('requestfailed', (r) => console.log('failed', r.url())); page.on('response', (r) => { if (r.status() >= 400 && !r.url().endsWith('/blank') && !r.url().endsWith('.ico')) console.log(r.status(), r.url()); });
    const [w, h, dpr] = SIZE[size]; await page.setViewport({ width: w, height: h, deviceScaleFactor: dpr });
    await page.goto(`http://localhost:${port}/blank`).catch(() => {}); /* same origin, so masks may load */
    await page.setContent(`<!doctype html><base href="http://localhost:${port}/rooms/"><link rel="stylesheet" href="../css/site.css"><link rel="stylesheet" href="../css/rooms/respray.css"><body style="margin:0"><article class="page" data-d="${d.id}" data-size="${size}">${pageHTML()}</article>`, { waitUntil: 'load', timeout: 40000 });
    await page.evaluate((f) => Promise.all(f.map((x) => document.fonts.load(x))).then(() => document.fonts.ready), d.fonts);
    const wide = await page.evaluate(() => { const P = document.querySelector('.page').getBoundingClientRect(); return [...document.querySelectorAll('.page h1, .page p, .page h2, .page li a, .page .cta')].filter((n) => getComputedStyle(n).visibility !== 'hidden').map((n) => { const r = n.getBoundingClientRect(); return r.left < P.left - 1 || r.top < P.top - 1 || r.right > P.right + 1 || r.bottom > P.bottom + 1 ? n.className || n.tagName : ''; }).filter(Boolean); });
    if (wide.length) console.log(`${d.id} ${size}: outside the page: ${wide.join(', ')}`);
    const png = await page.screenshot({ type: 'png' }); await page.close();
    if (look) { const f = path.join(os.tmpdir(), 'ray32-shots', `respray-${d.id}-${size}.png`); fs.writeFileSync(f, png); console.log(f); continue; }
    const out = path.join(ROOT, 'assets/respray', `${d.id}-${size}.webp`);
    const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'png_pipe', '-i', '-', '-c:v', 'libwebp', '-quality', d.id === 'riso' ? '58' : val('q', '74'), '-compression_level', '6', out], { input: png }); if (r.status) console.log(String(r.stderr));
    console.log(`${d.id}-${size}.webp ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
  }
} finally { await browser.close(); }
