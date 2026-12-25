/*
 * The ways back to the homepage: from a room into its hall, from a room to the list, and loading the page again in a hall, in the list, at
 * the film and at the start. Does the window have the light of that place from the first paint on, do you stand where you should, and does
 * the slit of light open between two pages?
 *   node tools/back.mjs [--phone] [--port 4188 | --base https://…/] [--speed 1.6] [--only list] [--sheet x.jpg]
 */
import puppeteer from 'puppeteer-core'; import sharp from 'sharp'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { ROOMS } from '../src/data.js';
const argv = process.argv.slice(2), has = (k) => argv.includes('--' + k), opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; }, nap = (ms) => new Promise((r) => setTimeout(r, ms));
const base = opt('base', `http://localhost:${opt('port', 4187)}/`), phone = has('phone'), W = phone ? 390 : 1440, H = phone ? 664 : 900, speed = Number(opt('speed', 0)), sheet = opt('sheet');

/* the same two places for browsers that the other tools use */
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true }); let lock; const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
while (!lock) { for (const s of ['a', 'b']) { const f = path.join(LOCKS, s); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { try { const pid = Number(fs.readFileSync(f, 'utf8')); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } catch { /* its owner is just letting go of it */ } } } if (!lock) await nap(250); }
process.on('exit', () => fs.rmSync(lock, { force: true }));

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 120000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu'] });
const light = async (b) => { const s = await sharp(b).removeAlpha().stats(); return .2126 * s.channels[0].mean + .7152 * s.channels[1].mean + .0722 * s.channels[2].mean; }, lit = (p) => p.waitForFunction('document.body.classList.contains("lit")', { timeout: 60000 }), index = (id) => ROOMS.findIndex((r) => r.id === id);
const WAYS = [['x-ray', 'hall'], ['pray', 'hall'], ['stingray', 'hall'], ['hooray', 'hall'], ['stingray', 'list'], ['reload', 'hall 6'], ['reload', 'hall 32'], ['reload', 'list'], ['reload', 'film'], ['reload', 'start'], ['reload', 'hall 6, with the name of another in the address']].filter((w) => w.join(' ').includes(opt('only', ''))), rows = []; let bad = 0;
for (const [from, to] of WAYS) {
  const mine = await browser.createBrowserContext(), p = await mine.newPage(), faults = []; p.on('pageerror', (e) => faults.push('ERROR ' + e.message.slice(0, 100)));
  try {
    await p.setViewport({ width: W, height: H, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone }); const again = from === 'reload';
    await p.goto(`${base}${again ? `index.html?stay${/another/.test(to) ? '#x-ray' : ''}` : `rooms/${from}.html`}`, { waitUntil: 'load', timeout: 60000 }); await lit(p); await nap(500);
    const want = again ? await p.evaluate((to) => { const h = document.querySelector('#stage').getBoundingClientRect().height, hall = /hall (\d+)/.exec(to), y = Math.round(hall ? h * __home.stops[+hall[1]] : to === 'list' ? document.querySelector('#all').getBoundingClientRect().top + scrollY + 200 : to === 'film' ? document.querySelector('#film').getBoundingClientRect().top + scrollY : 0); scrollTo(0, y); return y; }, to) : to === 'hall' ? index(from) : 'list'; await nap(again ? 1500 : 0);
    if (speed) { const c = await p.createCDPSession(); await c.send('Network.enable'); await c.send('Network.setCacheDisabled', { cacheDisabled: true }); await p.emulateNetworkConditions({ download: speed * 1e6 / 8, upload: 750e3 / 8, latency: 150 }); }
    await p.evaluateOnNewDocument(() => { const see = () => { if (document.body?.classList.contains('lit')) window.__up = performance.now(); else requestAnimationFrame(see); }; requestAnimationFrame(see); addEventListener('pagereveal', (e) => { window.__slit = !!e.viewTransition; }); new PerformanceObserver(() => { window.__y0 ??= scrollY; }).observe({ type: 'paint', buffered: true }); });
    const cast = [], c = await p.createCDPSession(); c.on('Page.screencastFrame', (f) => { cast.push([f.metadata.timestamp * 1000, Buffer.from(f.data, 'base64')]); c.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); }); await c.send('Page.startScreencast', { format: 'jpeg', quality: 70, everyNthFrame: 1, maxWidth: 420, maxHeight: 420 });
    if (again) p.reload().catch(() => {}); else p.evaluate((h) => { location.href = `../index.html?stay#${h}`; }, to === 'hall' ? from : 'all').catch(() => {});
    await nap(150); await p.waitForFunction('window.__up', { timeout: 60000, polling: 50 }); await nap(1500); await c.send('Page.stopScreencast');
    const at = await p.evaluate(() => ({ up: window.__up, slit: window.__slit, y0: window.__y0, first: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0, zero: performance.timeOrigin, y: scrollY, h: document.querySelector('#stage').getBoundingClientRect().height, stops: __home.stops, all: document.querySelector('#all').getBoundingClientRect().top + scrollY, film: document.querySelector('#film').getBoundingClientRect().top + scrollY }));
    /* the list and the film are where they are now. With --speed nothing comes from the browser's memory, the fonts neither: until they are there the list is three lines shorter, and the browser holds on to what you see */
    const goal = !again ? (to === 'hall' ? at.stops[want + 1] * at.h : at.all) : to === 'list' ? at.all + 200 : to === 'film' ? at.film : want; if (Math.abs(at.y - goal) > (speed ? 130 : 3)) faults.push(`you stand at ${Math.round(at.y)} instead of ${Math.round(goal)}`);
    if (to === 'list' && Math.abs(at.y0 - goal) > 3) faults.push(`with the first paint you are not at the list yet, but at ${Math.round(at.y0)}`);
    if (!again && !at.slit) faults.push('a hard cut instead of the slit of light');
    const film = []; for (const [t, b] of cast) if (t - at.zero >= at.first) film.push([t - at.zero, await light(b), b]); const end = film.at(-1)?.[1] ?? 0, was = again || !cast.length ? end : await light(cast[0][1]), off = film.filter(([, l]) => l < Math.min(end, was) * .62 - 4 || l > Math.max(end, was) * 1.6 + 14);   // while the slit opens, the page you come from is still there
    if (off.length) faults.push(`${off[0][1] < end ? 'dark' : 'bright'} from ${off[0][0].toFixed(0)} to ${(film[film.indexOf(off.at(-1)) + 1]?.[0] ?? off.at(-1)[0]).toFixed(0)} ms (${off[0][1].toFixed(0)} instead of ${end.toFixed(0)})`);
    console.log(`${faults.length ? 'X ' : 'ok'} ${again ? 'loaded again' : `from ${from}`}, ${to}: first paint ${at.first.toFixed(0)} ms, up ${at.up.toFixed(0)} ms${faults.length ? '\n     ' + faults.join('\n     ') : ''}`);
    const step = Math.max(1, Math.ceil(film.length / 6)); rows.push(await Promise.all(film.filter((_, i) => i % step === 0 || i === film.length - 1).slice(0, 7).map(([, , b]) => sharp(b).resize({ height: 170 }).jpeg({ quality: 82 }).toBuffer())));
  } catch (e) { faults.push(e.message); console.log(`X  ${from}, ${to}: could not finish: ${e.message.slice(0, 140)}`); }
  if (faults.length) bad++; await mine.close().catch(() => {});
}
await browser.close().catch(() => {});
if (sheet && rows.length) { const comp = []; let y = 0, most = 10; for (const r of rows) { let x = 0; for (const input of r) { comp.push({ input, left: x, top: y }); x += (await sharp(input).metadata()).width + 4; } most = Math.max(most, x); y += 176; } await sharp({ create: { width: most, height: y, channels: 3, background: '#c33' } }).composite(comp).jpeg({ quality: 84 }).toFile(sheet); console.log(sheet); }
console.log(`${WAYS.length - bad} of ${WAYS.length} ways back are right`); process.exit(bad ? 1 : 0);
