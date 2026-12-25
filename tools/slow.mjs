/*
 * A slow line: what does a page look like while its pictures are still on their way? Every page is opened with an empty cache at the
 * speed of a poor mobile connection (1.6 megabits a second, 150 ms) and photographed with its first paint, as soon as the room has
 * come up, a second and three seconds later, and again when everything has arrived. What is black in the early pictures and is not
 * black in the last ones is a hole: something that has not come yet.
 *   node tools/slow.mjs all --part 1/4 [--phone] [--port 4188] [--speed 1.6] [--sheet x.jpg]          node tools/slow.mjs home tray x-ray
 */
import puppeteer from 'puppeteer-core'; import sharp from 'sharp'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { ROOMS } from '../src/data.js';
const argv = process.argv.slice(2), has = (k) => argv.includes('--' + k), opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; }, nap = (ms) => new Promise((r) => setTimeout(r, ms));
let ids = argv.filter((a, i) => !a.startsWith('--') && !['--part', '--port', '--base', '--speed', '--sheet'].includes(argv[i - 1])); if (!ids.length || ids.includes('all')) ids = ['home', ...ROOMS.map((r) => r.id)]; if (opt('part')) { const [k, n] = opt('part').split('/').map(Number); ids = ids.filter((_, i) => i % n === k - 1); }
const base = opt('base', `http://localhost:${opt('port', 4187)}/`), speed = Number(opt('speed', 1.6)), sheet = opt('sheet'), phone = has('phone'), W = phone ? 390 : 1440, H = phone ? 664 : 900, CX = phone ? 15 : 24, CY = phone ? 25 : 15;

/* the same two places for browsers that the other tools use */
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true }); let lock; const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
while (!lock) { for (const s of ['a', 'b']) { const f = path.join(LOCKS, s); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { try { const pid = Number(fs.readFileSync(f, 'utf8')); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } catch { /* its owner is just letting go of it */ } } } if (!lock) await nap(250); }
process.on('exit', () => fs.rmSync(lock, { force: true }));

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 120000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu', '--autoplay-policy=no-user-gesture-required'] });
const cells = async (png) => sharp(png).removeAlpha().greyscale().resize(CX, CY, { fit: 'fill', kernel: 'cubic' }).raw().toBuffer(); let bad = 0; const rows = [];
for (const id of ids) {
  const mine = await browser.createBrowserContext(), p = await mine.newPage(), errors = []; p.on('pageerror', (e) => errors.push(e.message.slice(0, 120)));
  try {
    await p.setViewport({ width: W, height: H, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone }); await p.emulateNetworkConditions({ download: speed * 1e6 / 8, upload: 750e3 / 8, latency: 150 });
    await p.evaluateOnNewDocument(() => { const see = () => { if (document.body?.classList.contains('lit')) window.__up = performance.now(); else requestAnimationFrame(see); }; requestAnimationFrame(see); });
    const shot = () => p.screenshot({ type: 'png' }), kb = () => p.evaluate(() => Math.round(performance.getEntriesByType('resource').reduce((s, e) => s + (e.transferSize || 0), 0) / 1024));
    p.goto(`${base}${id === 'home' ? 'index.html?stay' : `rooms/${id}.html`}`, { waitUntil: 'load', timeout: 90000 }).catch(() => {});
    await p.waitForFunction(() => performance.getEntriesByName('first-contentful-paint').length, { timeout: 30000, polling: 60 }); const first = await p.evaluate(() => performance.getEntriesByName('first-contentful-paint')[0].startTime); await nap(150); const early = [await shot()];
    await p.waitForFunction(() => window.__up, { timeout: 90000, polling: 60 }); const up = await p.evaluate(() => window.__up), until = await kb();
    for (const wait of [300, 900, 1800]) { await nap(wait); early.push(await shot()); }
    await p.emulateNetworkConditions(null); await p.waitForNetworkIdle({ idleTime: 900, timeout: 15000 }).catch(() => {}); await nap(1500); const last = [await shot()]; for (let k = 0; k < 2; k++) { await nap(1100); last.push(await shot()); }
    const then = await Promise.all(early.map(cells)), now = await Promise.all(last.map(cells)), holes = then.map((a) => { let n = 0; for (let k = 0; k < a.length; k++) if (a[k] < 14 && now.every((b) => b[k] > 42)) n++; return n / a.length; }), most = Math.max(...holes), x = most > .03 || errors.length || first > 4000; if (x) bad++;
    console.log(`${x ? 'x ' : 'ok'} ${id}: first picture after ${(first / 1000).toFixed(1)} s, up after ${(up / 1000).toFixed(1)} s with ${until} KB, ${await kb()} KB in the end, holes ${holes.map((n) => (n * 100).toFixed(1)).join(' ')} %${errors.length ? ', ERROR ' + errors[0] : ''}`);
    rows.push(await Promise.all([...early, last[0]].map((b) => sharp(b).resize({ height: 200 }).jpeg({ quality: 80 }).toBuffer())));
  } catch (e) { bad++; console.log(`x  ${id}: could not finish: ${e.message.slice(0, 160)}`); }
  await mine.close().catch(() => {});
}
await browser.close().catch(() => {});
if (sheet && rows.length) { const one = (await sharp(rows[0][0]).metadata()).width, across = Math.max(1, Math.floor(2600 / (6 * (one + 3) + 14))), comp = []; rows.forEach((r, i) => r.forEach((input, k) => comp.push({ input, left: (i % across) * (6 * (one + 3) + 14) + k * (one + 3), top: Math.floor(i / across) * 206 }))); await sharp({ create: { width: across * (6 * (one + 3) + 14), height: Math.ceil(rows.length / across) * 206, channels: 3, background: '#c33' } }).composite(comp).jpeg({ quality: 84 }).toFile(sheet); console.log(sheet); }
console.log(`${ids.length - bad} of ${ids.length} without a hole at ${speed} megabits a second`); process.exit(bad ? 1 : 0);
