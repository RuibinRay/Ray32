/*
 * A first visit with an empty shader cache: how long do a room's first pictures take, and do they still have to
 * compile shaders that should have been compiled while the page was waiting? And how long does the picture stand still
 * in the first five seconds after it has come up?
 *   node tools/first.mjs all --part 1/2 [--phone] [--dist | --base https://…/]          node tools/first.mjs astray tray --times 3
 * With --times it visits each page that often and tells about the smoothest visit: when other programs are drawing, too, a
 * single number says more about them than about the page. --after home takes the way of a real visitor: first the homepage, then
 * the room, in a browser that has already drawn words and buttons somewhere.
 */
import puppeteer from 'puppeteer-core'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { ROOMS } from '../src/data.js';
const argv = process.argv.slice(2), has = (k) => argv.includes('--' + k), opt = (k) => { const i = argv.indexOf('--' + k); return i < 0 ? null : argv[i + 1]; };
let ids = argv.filter((a, i) => !a.startsWith('--') && !['--part', '--base', '--times', '--after'].includes(argv[i - 1])); const times = Number(opt('times') ?? 1), base = opt('base') ?? `http://localhost:${has('dist') ? 4188 : 4187}/`; if (ids.includes('all')) ids = ['home', ...ROOMS.map((r) => r.id)]; if (opt('part')) { const [k, n] = opt('part').split('/').map(Number); ids = ids.filter((_, i) => i % n === k - 1); }
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true }); const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } }; let lock;
while (!lock) { for (const s of ['a', 'b']) { const f = path.join(LOCKS, s); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { try { const pid = Number(fs.readFileSync(f, 'utf8')); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } catch { /* its owner is just letting go of it */ } } } if (!lock) await new Promise((r) => setTimeout(r, 250)); }
process.on('exit', () => fs.rmSync(lock, { force: true })); let bad = 0;
for (const id of ids) { let best = null; const all = [];
 for (let turn = 0; turn < times; turn++) {
  const b = await puppeteer.launch({ timeout: 120000, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu', '--disable-gpu-shader-disk-cache'] });
  const p = await b.newPage(); await p.setViewport(has('phone') ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1536, height: 826, deviceScaleFactor: 1.25 });
  if (opt('after')) { await p.goto(`${base}${opt('after') === 'home' ? 'index.html' : `rooms/${opt('after')}.html`}`, { waitUntil: 'load', timeout: 45000 }).catch(() => {}); await p.waitForFunction(() => document.body.classList.contains('lit'), { timeout: 20000 }).catch(() => {}); await new Promise((r) => setTimeout(r, 4000)); }
  await p.evaluateOnNewDocument(() => {
    const L = window.__first = { ticks: [], made: 0, run: 0, gaps: [], lit: 0 }; let last = 0; const beat = () => { const n = performance.now(); if (!L.lit && document.body?.classList.contains('lit')) L.lit = n; if (n - last > 50) L.gaps.push([n - last, last]); last = n; requestAnimationFrame(beat); }; requestAnimationFrame(beat); let st, links = 0; const link = WebGL2RenderingContext.prototype.linkProgram; WebGL2RenderingContext.prototype.linkProgram = function (x) { links++; return link.call(this, x); };
    Object.defineProperty(window, '__stage', { get: () => st, set(v) { st = v; L.made ||= performance.now(); const tick = v._tick.bind(v); let n = 0; v._tick = (dt) => { if (n > 90) return tick(dt); n++; const a = performance.now(), l = links; L.seen ||= a; tick(dt); L.ticks.push([performance.now() - a, links - l]); }; const run = v.run.bind(v); v.run = (d) => { L.run = performance.now(); L.before = links; return run(d); }; } });
  });
  await p.goto(`${base}${id === 'home' ? 'index.html' : `rooms/${id}.html`}`, { waitUntil: 'load', timeout: 45000 }).catch(() => {});
  for (let i = 0; i < 240; i++) { if (i > 40 && await p.evaluate(() => !window.__first?.made)) break; await new Promise((r) => setTimeout(r, 150)); if (await p.evaluate(() => window.__first?.ticks.length > 60)) break; }
  await p.waitForFunction(() => { const L = window.__first; const from = L.lit || L.seen; return !from || performance.now() - from > 5000; }, { timeout: 9000 }).catch(() => {});
  const got = await p.evaluate(() => window.__first), from = got.lit || got.seen || 0; got.gaps = got.gaps.map(([d, at]) => [d, at - from]).filter(([d, at]) => at > -5 && at < 5000); const most = Math.max(0, ...got.gaps.map((g) => g[0])); all.push(Math.round(most)); if (!best || most < best.most) best = { most, got }; await b.close();
 }
  const r = best.got, t = r.ticks, worst = Math.max(0, ...t.map((q) => q[0])), late = t.reduce((a, q) => a + q[1], 0), at = t.findIndex((q) => q[0] === worst) + 1, wait = r.made ? (r.seen || 99e3) / 1000 : 0, /* no stage: a room made of plain elements */ /* the first picture is drawn behind the cover, the others are seen */ seen = Math.max(0, ...t.slice(1).map((q) => q[0])), x = (t[0]?.[0] ?? 0) > 500 || seen > 250 || (late && worst > 220) || wait > 6; if (x) bad++;
  const still = r.gaps.sort((a, q) => q[0] - a[0]).slice(0, 3).map(([d, a]) => `${Math.round(d)} ms at ${(a / 1000).toFixed(1)} s`).join(', ') || 'never over 50 ms';
  console.log(`${x ? 'X' : 'ok'} ${id}  there after ${wait.toFixed(1)} s, asked at ${(r.run / 1000).toFixed(1)} s with ${r.before ?? '?'} programs  first picture ${Math.round(t[0]?.[0] ?? -1)} ms  slowest ${Math.round(worst)} ms (picture ${at})  compiled late ${late}  stands still ${still}${times > 1 ? `  (longest of each visit: ${all.join(', ')})` : ''}`);
}
console.log(`${ids.length - bad} of ${ids.length} fine`); process.exit(0);
