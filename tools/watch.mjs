/*
 * One look is not enough for a room that changes by itself: a sun sets, clouds pass, a figure takes another's place, a clock goes round.
 * Stays in every room for a while and measures again and again whether the site's own words can be read, and whether any of them stands
 * on the exhibit's words. RAY FLORET's title was unreadable half of the time, and every test that looked once had been content.
 *   node tools/watch.mjs all --part 1/4 --port 4188        half a minute in each room, on a computer
 *   node tools/watch.mjs ray-floret x-ray --phone --for 60 --every 1
 *   --size low,fold,1366x657m   other windows (legible.mjs)      --sheet x.jpg   a picture of every moment with a faint word      --show   say each of them
 */
import puppeteer from 'puppeteer-core'; import sharp from 'sharp'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { ROOMS } from '../src/data.js'; import { below, collect, contrast, HIDE, SIZES } from './legible.mjs';
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; }, nap = (ms) => new Promise((r) => setTimeout(r, ms)), LONG = +opt('for', 30), EVERY = +opt('every', 1.3), SHOW = argv.includes('--show');
let ids = argv.filter((a, i) => !a.startsWith('--') && !['--part', '--port', '--size', '--for', '--every', '--sheet', '--base'].includes(argv[i - 1])); if (!ids.length || ids.includes('all')) ids = ['home', ...ROOMS.map((r) => r.id)];
if (opt('part')) { const [k, n] = opt('part').split('/').map(Number); ids = ids.filter((_, i) => i % n === k - 1); }
const sizes = (opt('size') || (argv.includes('--phone') ? 'phone' : 'desk')).split(','), BASE = opt('base', `http://localhost:${opt('port', 4187)}/`);
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true }); let lock; const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
while (!lock) { for (const s of ['a', 'b']) { const f = path.join(LOCKS, s); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { try { const pid = Number(fs.readFileSync(f, 'utf8')); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } catch { /* somebody else was quicker */ } } } if (!lock) await nap(400); }
process.on('exit', () => fs.rmSync(lock, { force: true }));

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 90000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu'] });
const marked = []; let faults = 0;
for (const id of ids) for (const size of sizes) {
  const { width, height, isMobile = false, hasTouch = false } = SIZES[size], ctx = await browser.createBrowserContext(), p = await ctx.newPage(), said = new Map(); let looks = 0, bad = 0, error = '', missed = 0, was = new Set();
  p.on('pageerror', (e) => { error ||= e.message; });
  try {
    await p.setViewport({ width, height, deviceScaleFactor: 1, isMobile, hasTouch }); await p.goto(BASE + (id === 'home' ? 'index.html?stay' : `rooms/${id}.html`), { waitUntil: 'load', timeout: 60000 }); await p.waitForFunction('document.body.classList.contains("lit")', { timeout: 60000 });
    const t0 = performance.now(), key = (q) => [q.t, q.c, Math.round(q.x), Math.round(q.y)].join('|');
    while (performance.now() - t0 < LONG * 1000) try {
      const from = performance.now(), pic = opt('sheet') ? Buffer.from(await p.screenshot({ type: 'jpeg', quality: 84 })) : null, css = await p.addStyleTag({ content: HIDE }), a = await p.evaluate(collect), shot = Buffer.from(await p.screenshot({ type: 'png' })), b = new Set((await p.evaluate(collect)).words.map(key)); await css.evaluate((e) => e.remove());
      /* only words that stayed as they were while the picture was taken: one that is just changing its colour is no fault */
      const own = a.words.filter((q) => q.g !== 'page' && b.has(key(q))), low = (await contrast(shot, own, 1)).filter((q) => q.v < q.need), at = Math.round((performance.now() - t0) / 1000); looks++;
      if (low.length) { bad++; for (const q of low) { const n = `${q.g} "${q.t.slice(0, 22)}"`, o = said.get(n); if (!o || q.v < o.v) said.set(n, { v: q.v, n: (o?.n || 0) + 1, at }); else o.n++; } if (SHOW) console.log(`   ${id} ${size} ${at} s: ${low.map((q) => `${q.g} "${q.t.slice(0, 18)}" ${q.v.toFixed(1)}`).join(', ')}`); if (pic) marked.push([pic, width, height]); }
      /* something may pass by under the title: a fault is what is still there at the next look */
      const now = id === 'home' ? new Set() : below(a); for (const n of now) if (was.has(n)) { const o = said.get(n); if (o) o.n++; else { said.set(n, { v: 0, n: 1, at }); if (pic) marked.push([pic, width, height]); } if (!low.length) bad++; } was = now;
      await nap(Math.max(0, EVERY * 1000 - (performance.now() - from)));
    } catch (e) { if (++missed > 3 || !/screenshot|Protocol/i.test(e.message)) throw e; await nap(1500); }   // on a busy computer Chrome now and then gives no picture
  } catch (e) { error ||= e.message.split('\n')[0]; }
  if (bad || error) faults++; console.log(`${bad || error ? 'FAINT' : 'ok   '} ${id.padEnd(13)} ${size.padEnd(9)} ${bad} of ${looks} looks${bad ? ': ' + [...said].map(([n, o]) => (o.v ? `${n} down to ${o.v.toFixed(1)}, ${o.n} times, weakest after ${o.at} s` : `${n}, ${o.n} times, first after ${o.at} s`)).join('; ') : ''}${error ? '   ' + error : ''}`);
  await ctx.close().catch(() => {});
}
await browser.close(); console.log(`${ids.length * sizes.length - faults} of ${ids.length * sizes.length} rooms can be read for as long as somebody stays`);
if (opt('sheet') && marked.length) { const H = 260, parts = []; let x = 0, y = 0, W = 0; for (const [pic, w, h] of marked.slice(0, 40)) { const cw = Math.round(w * H / h); if (x && x + cw > 1700) { x = 0; y += H + 6; } parts.push({ input: await sharp(pic).resize(cw, H).toBuffer(), left: x, top: y }); x += cw + 6; W = Math.max(W, x); } await sharp({ create: { width: W, height: y + H, channels: 3, background: '#a0f' } }).composite(parts).jpeg({ quality: 86 }).toFile(opt('sheet')); console.log(opt('sheet')); }
process.exitCode = faults ? 1 : 0;
