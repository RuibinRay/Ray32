/*
 * Does everything move by itself, on every kind of device, even when the system asks for less motion?
 *   node tools/auto.mjs --as mac,windows,iphone,android [--base https://…/] [--only home,x-ray] [--part 1/2]
 * The browser is always Chrome: this proves the site's own decisions, not Safari's drawing. Slow by nature (it has to watch), so run parts side by side.
 */
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { ROOMS } from '../src/data.js';
const o = {}; process.argv.slice(2).forEach((a, i, l) => { if (a.startsWith('--')) o[a.slice(2)] = l[i + 1]; });
const AS = {
  mac: { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15', w: 1440, h: 900, pf: 'MacIntel' },
  windows: { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', w: 1536, h: 864, pf: 'Win32' },
  iphone: { ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1', w: 393, h: 852, d: 2, touch: true, pf: 'iPhone' },
  android: { ua: 'Mozilla/5.0 (Linux; Android 16; Pixel 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36', w: 412, h: 915, d: 2, touch: true, pf: 'Linux armv8l' },
};
const base = o.base || 'http://localhost:4187/', [part, of] = (o.part || '1/1').split('/').map(Number), sleep = (s) => new Promise((r) => setTimeout(r, s * 1000)), bad = []; let good = 0;
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--no-first-run', '--force_high_performance_gpu', '--autoplay-policy=document-user-activation-required'] });
const say = (name, ok, why = '') => { if (ok) good++; else { bad.push(name); console.log('RED', name, why); } };
const small = async (p) => sharp(await p.screenshot({ type: 'jpeg', quality: 80 })).resize(96, 96, { fit: 'fill' }).greyscale().raw().toBuffer();
const differ = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 5) n++; return n / a.length * 100; };
async function open(kind, path, before) {
  const d = AS[kind], c = await browser.createBrowserContext(), p = await c.newPage(); p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e).slice(0, 160)));
  await p.setUserAgent({ userAgent: d.ua, platform: d.pf }); await p.setViewport({ width: d.w, height: d.h, deviceScaleFactor: d.d || 1, isMobile: !!d.touch, hasTouch: !!d.touch }); await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); if (before) await p.evaluateOnNewDocument(before);
  await p.goto(base + path, { waitUntil: 'load', timeout: 60000 }); await p.waitForFunction('window.__ready !== false', { timeout: 45000 }); p.done = () => c.close(); return p;
}
const SHY = () => { const play = HTMLMediaElement.prototype.play; let ok = false; for (const k of ['touchend', 'pointerup']) addEventListener(k, () => { ok = true; }, { capture: true }); HTMLMediaElement.prototype.play = function () { return ok ? play.call(this) : Promise.reject(new DOMException('not now', 'NotAllowedError')); }; };
try {
  for (const kind of (o.as || Object.keys(AS).join()).split(',')) {
    const d = AS[kind], all = ['home', ...ROOMS.map((r) => r.id)].filter((id, i) => i % of === part - 1 && (!o.only || o.only.split(',').includes(id)));
    for (const id of all) { let p; try {
      if (id === 'home') {
        p = await open(kind, 'index.html'); const at = () => p.evaluate(() => scrollY / innerHeight); await sleep(8.5); const a = await at(); await sleep(4.2); const b = await at(); say(`${kind} home walks in by itself`, a > 1.3 && b > a + .5, `${a.toFixed(2)} ${b.toFixed(2)}`);
        if (d.touch) { await p.touchscreen.touchStart(d.w / 2, d.h / 2); await p.touchscreen.touchMove(d.w / 2 + 14, d.h / 2); await p.touchscreen.touchEnd(); } else await p.mouse.move(300, 300); await sleep(1.8); const e = await at(); await sleep(3.2); const f = await at(); say(`${kind} home waits for a visitor`, Math.abs(f - e) < .02, `${e.toFixed(2)} ${f.toFixed(2)}`); await sleep(4.5); say(`${kind} home goes on alone`, await at() > f + .4, `${(await at()).toFixed(2)}`);
        await p.evaluate(() => document.querySelector('[data-motion]').click()); await sleep(1.8); const g = await at(); await sleep(4); say(`${kind} home: Reduce motion stops it`, Math.abs(await at() - g) < .02); await p.done();
        p = await open(kind, 'index.html?stay#x-ray', SHY); await p.waitForFunction('window.__home', { timeout: 20000 }); await sleep(1.5); const run = () => p.evaluate(() => __home.row.videos.some((v) => !v.e.paused && v.e.currentTime > 0)), was = await run(); if (d.touch) { await p.touchscreen.touchStart(d.w / 2, d.h / 2); await p.touchscreen.touchMove(d.w / 2 + 14, d.h / 2); await p.touchscreen.touchEnd(); } else { await p.mouse.move(d.w / 2, 60); await p.mouse.down(); await p.mouse.move(d.w / 2 + 30, 60); await p.mouse.up(); } await sleep(1.2); say(`${kind} home: refused films start at the first touch`, !was && await run(), `${was} ${await run()}`);
      } else {
        p = await open(kind, `rooms/${id}.html`); say(`${kind} ${id} full motion chosen`, !(await p.evaluate(() => document.documentElement.classList.contains('calm')))); await sleep(1.2); let most = 0, l = await small(p); for (let k = 0; k < 8 && most < .6; k++) { await sleep(.7); const n = await small(p); most = Math.max(most, differ(l, n)); } say(`${kind} ${id} moves`, most >= .3, most.toFixed(2) + '% of the picture');
      }
      say(`${kind} ${id} no errors`, !p.errors.length, p.errors[0]);
    } catch (e) { say(`${kind} ${id}`, false, String(e).slice(0, 200)); } await p?.done?.().catch(() => {}); }
  }
} finally { await browser.close(); }
console.log(`${good} green, ${bad.length} red`); process.exitCode = bad.length ? 1 : 0;
