/*
 * A first visit with an empty shader cache: how long do a room's first pictures take, and do they still have to
 * compile shaders that should have been compiled while the page was waiting?
 *   node tools/first.mjs all --part 1/2 [--phone] [--dist]          node tools/first.mjs astray tray
 */
import puppeteer from 'puppeteer-core'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { ROOMS } from '../src/data.js';
const argv = process.argv.slice(2), has = (k) => argv.includes('--' + k), opt = (k) => { const i = argv.indexOf('--' + k); return i < 0 ? null : argv[i + 1]; };
let ids = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--part'); if (ids.includes('all')) ids = ['home', ...ROOMS.map((r) => r.id)]; if (opt('part')) { const [k, n] = opt('part').split('/').map(Number); ids = ids.filter((_, i) => i % n === k - 1); }
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true }); const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } }; let lock;
while (!lock) { for (const s of ['a', 'b']) { const f = path.join(LOCKS, s); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { try { const pid = Number(fs.readFileSync(f, 'utf8')); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } catch { /* its owner is just letting go of it */ } } } if (!lock) await new Promise((r) => setTimeout(r, 250)); }
process.on('exit', () => fs.rmSync(lock, { force: true })); let bad = 0;
for (const id of ids) {
  const b = await puppeteer.launch({ timeout: 120000, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu', '--disable-gpu-shader-disk-cache'] });
  const p = await b.newPage(); await p.setViewport(has('phone') ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1536, height: 826, deviceScaleFactor: 1.25 });
  await p.evaluateOnNewDocument(() => {
    const L = window.__first = { ticks: [], made: 0, run: 0 }; let st, links = 0; const link = WebGL2RenderingContext.prototype.linkProgram; WebGL2RenderingContext.prototype.linkProgram = function (x) { links++; return link.call(this, x); };
    Object.defineProperty(window, '__stage', { get: () => st, set(v) { st = v; L.made ||= performance.now(); const tick = v._tick.bind(v); let n = 0; v._tick = (dt) => { if (n > 90) return tick(dt); n++; const a = performance.now(), l = links; L.seen ||= a; tick(dt); L.ticks.push([performance.now() - a, links - l]); }; const run = v.run.bind(v); v.run = (d) => { L.run = performance.now(); L.before = links; return run(d); }; } });
  });
  await p.goto(`http://localhost:${has('dist') ? 4188 : 4187}/${id === 'home' ? 'index.html' : `rooms/${id}.html`}`, { waitUntil: 'load', timeout: 45000 }).catch(() => {});
  for (let i = 0; i < 240; i++) { if (i > 40 && await p.evaluate(() => !window.__first?.made)) break; await new Promise((r) => setTimeout(r, 150)); if (await p.evaluate(() => window.__first?.ticks.length > 60)) break; }
  const r = await p.evaluate(() => window.__first), t = r.ticks, worst = Math.max(0, ...t.map((q) => q[0])), late = t.reduce((a, q) => a + q[1], 0), at = t.findIndex((q) => q[0] === worst) + 1, wait = r.made ? (r.seen || 99e3) / 1000 : 0, /* no stage: a room made of plain elements */ /* the first picture is drawn behind the cover, the others are seen */ seen = Math.max(0, ...t.slice(1).map((q) => q[0])), x = (t[0]?.[0] ?? 0) > 500 || seen > 250 || (late && worst > 220) || wait > 6; if (x) bad++;
  console.log(`${x ? 'X' : 'ok'} ${id}  there after ${wait.toFixed(1)} s, asked at ${(r.run / 1000).toFixed(1)} s with ${r.before ?? '?'} programs  first picture ${Math.round(t[0]?.[0] ?? -1)} ms  slowest ${Math.round(worst)} ms (picture ${at})  compiled late ${late}`); await b.close();
}
console.log(`${ids.length - bad} of ${ids.length} fine`); process.exit(0);
