/*
 * Films the first three seconds of a visit and looks for flashes: a frame much darker or brighter than what is before and after it.
 *   node tools/flash.mjs all --part 1/2 [--phone] [--dist]          node tools/flash.mjs tray astray --show   (prints the whole curve; --sec 6 watches longer, --save 1.2-1.8 keeps up to twelve pictures of that stretch)
 */
import puppeteer from 'puppeteer-core'; import sharp from 'sharp'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { ROOMS } from '../src/data.js';
sharp.cache(false); const argv = process.argv.slice(2), has = (k) => argv.includes('--' + k), opt = (k) => { const i = argv.indexOf('--' + k); return i < 0 ? null : argv[i + 1]; };
let ids = argv.filter((a, i) => !a.startsWith('--') && !['--part', '--sec', '--save'].includes(argv[i - 1])); if (ids.includes('all')) ids = ['home', ...ROOMS.map((r) => r.id)]; if (opt('part')) { const [k, n] = opt('part').split('/').map(Number); ids = ids.filter((_, i) => i % n === k - 1); }
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true }); const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } }; let lock;
while (!lock) { for (const s of ['a', 'b']) { const f = path.join(LOCKS, s); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { try { const pid = Number(fs.readFileSync(f, 'utf8')); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } catch { /* its owner is just letting go of it */ } } } if (!lock) await new Promise((r) => setTimeout(r, 250)); }
process.on('exit', () => fs.rmSync(lock, { force: true }));
const browser = await puppeteer.launch({ timeout: 120000, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu'] });
const V = has('phone') ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1536, height: 826, deviceScaleFactor: 1.25 };
let bad = 0;
for (const id of ids) {
  const page = await browser.newPage(); await page.setViewport(V); const cdp = await page.createCDPSession(), shots = []; await page.goto('about:blank');
  cdp.on('Page.screencastFrame', (e) => { shots.push([e.metadata.timestamp, e.data]); cdp.send('Page.screencastFrameAck', { sessionId: e.sessionId }).catch(() => {}); });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 45, maxWidth: 384, maxHeight: 384, everyNthFrame: 1 });
  await page.goto(`http://localhost:${has('dist') ? 4188 : 4187}/${id === 'home' ? 'index.html' : `rooms/${id}.html`}`, { waitUntil: 'load', timeout: 45000 }).catch(() => {}); await new Promise((r) => setTimeout(r, Number(opt('sec') || 3) * 1000)); await cdp.send('Page.stopScreencast');
  const list = []; for (const [t, d] of shots) { const s = await sharp(Buffer.from(d, 'base64')).removeAlpha().stats(); list.push([t - shots[0][0], .2126 * s.channels[0].mean + .7152 * s.channels[1].mean + .0722 * s.channels[2].mean]); }
  /* the blank tab at the beginning is white and not ours */
  while (list.length > 2 && list[0][1] > 250) list.shift(); const found = [];
  for (let i = 1; i < list.length - 1; i++) { const [t, l] = list[i], a = Math.max(...list.slice(Math.max(0, i - 6), i).map((q) => q[1])), b = Math.max(...list.slice(i + 1, i + 10).map((q) => q[1])), c = Math.min(...list.slice(Math.max(0, i - 6), i).map((q) => q[1])), d = Math.min(...list.slice(i + 1, i + 10).map((q) => q[1])); if (l < Math.min(a, b) * .62 - 4) found.push(`dark at ${t.toFixed(2)} s (${l.toFixed(0)} between ${a.toFixed(0)} and ${b.toFixed(0)})`); else if (l > Math.max(c, d) * 1.6 + 14 && i > 1) found.push(`bright at ${t.toFixed(2)} s (${l.toFixed(0)} between ${c.toFixed(0)} and ${d.toFixed(0)})`); }
  if (opt('save')) { const want = opt('save').split('-').map(Number), near = shots.filter(([t]) => t - shots[0][0] >= want[0] && t - shots[0][0] <= want[1]), every = Math.max(1, Math.ceil(near.length / 12)); near.filter((_, i) => i % every === 0).forEach(([t, d], i) => fs.writeFileSync(path.join(os.tmpdir(), 'ray32-shots', `flash-${id}-${String(i).padStart(2, '0')}.jpg`), Buffer.from(d, 'base64'))); }
  if (found.length) bad++; console.log(`${found.length ? 'X' : 'ok'} ${id} ${list.length} frames${found.length ? '\n    ' + found.slice(0, 4).join('\n    ') : ''}`); if (has('show')) console.log('   ', list.map(([t, l]) => `${t.toFixed(2)}:${l.toFixed(0)}`).join(' ')); await page.close();
}
await browser.close(); console.log(`${ids.length - bad} of ${ids.length} without a flash`); process.exit(0);
