/*
 * Look at a page the way a visitor would, from the command line.
 *   node tools/shot.mjs rooms/raymarch.html --do "wait 1; drag .5 .5 .7 .3; shot pulled"
 * Options: --w 1440 --h 900 --dpr 1 --phone --calm (Reduce motion) --cap --igpu --out <folder> --port 4187
 * Steps (separated by ;): wait s | step n | move x y [n] | down | up | click x y | drag x1 y1 x2 y2 [n]
 *   key Name | type text | scroll y | wheel dy [n] | shot name | eval js | fps s | goto path
 * x and y are fractions of the window. --cap runs the page on a virtual clock: `step 60` is one second.
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const argv = process.argv.slice(2);
const opt = { w: 1440, h: 900, dpr: 1, port: 4187, out: process.env.SHOTS || path.join(os.tmpdir(), 'ray32-shots'), do: '' };
const pages = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--phone') Object.assign(opt, { w: 390, h: 844, dpr: 2, phone: true });
  else if (a === '--cap') opt.cap = true;
  else if (a === '--calm') opt.calm = true;
  else if (a === '--igpu') opt.igpu = true;
  else if (a.startsWith('--')) opt[a.slice(2)] = argv[++i];
  else pages.push(a);
}
fs.mkdirSync(opt.out, { recursive: true });

/* at most two browsers at once: this machine is short on memory */
const LOCKS = path.join(os.tmpdir(), 'ray32-locks');
fs.mkdirSync(LOCKS, { recursive: true });
let lock;
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
while (!lock) {
  for (const slot of ['a', 'b']) {
    const f = path.join(LOCKS, slot);
    try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; }
    catch { try { const pid = Number(fs.readFileSync(f, 'utf8')); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } catch { /* its owner is just letting go of it */ } }
  }
  if (!lock) await new Promise((r) => setTimeout(r, 250));
}
const release = () => { if (lock) { fs.rmSync(lock, { force: true }); lock = null; } };
process.on('exit', release);
const guard = setTimeout(() => { console.log('! stopped after 110 s'); release(); process.exit(2); }, 110000);

const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run',
    '--autoplay-policy=no-user-gesture-required', '--disable-extensions', '--enable-unsafe-webgpu',
    opt.igpu ? '--force_low_power_gpu' : '--force_high_performance_gpu', `--window-size=${opt.w},${opt.h}`],
});
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));

async function run(pagePath) {
  const page = await browser.newPage();
  const tag = pages.length > 1 ? `[${pagePath}] ` : '';
  const log = (...a) => console.log(tag + a.join(' '));
  await page.setViewport({ width: +opt.w, height: +opt.h, deviceScaleFactor: +opt.dpr, isMobile: !!opt.phone, hasTouch: !!opt.phone });
  if (opt.calm) await page.evaluateOnNewDocument(() => { try { localStorage.setItem('ray.calm', 'true'); } catch { /* no storage */ } });
  page.on('console', (m) => { if (['error', 'warn'].includes(m.type())) log(`${m.type()}: ${m.text().slice(0, 900)}`); });
  page.on('pageerror', (e) => log('pageerror:', String(e.stack || e).slice(0, 900)));
  page.on('requestfailed', (r) => { if (!/ERR_ABORTED/.test(r.failure()?.errorText)) log('failed:', r.url(), r.failure()?.errorText); });
  page.on('response', (r) => { if (r.status() >= 400) log(r.status(), r.url()); });
  const url = (p) => `http://localhost:${opt.port}/${p}${opt.cap ? (p.includes('?') ? '&' : '?') + 'cap=1' : ''}`;
  await page.goto(url(pagePath), { waitUntil: 'load', timeout: 60000 });
  if (opt.cap) await page.waitForFunction('window.__ready !== false', { timeout: 30000 }).catch(() => log('not ready after 30 s'));
  const base = path.basename(pagePath).replace(/\.html.*$/, '') || 'home';
  const X = (v) => Number(v) * opt.w, Y = (v) => Number(v) * opt.h;
  let mx = opt.w / 2, my = opt.h / 2, shots = 0;
  const moveTo = async (x, y, n = 1) => {
    const sx = mx, sy = my;
    for (let i = 1; i <= n; i++) {
      mx = sx + (x - sx) * i / n; my = sy + (y - sy) * i / n;
      await page.mouse.move(mx, my);
      if (opt.cap) await page.evaluate(() => window.__cap?.step(1)); else if (n > 1) await sleep(0.012);
    }
  };
  for (const raw of opt.do.split(';').map((s) => s.trim()).filter(Boolean)) {
    const [cmd, ...a] = raw.split(/\s+/);
    const rest = raw.slice(cmd.length).trim();
    try {
      if (cmd === 'wait') await sleep(+a[0]);
      else if (cmd === 'step') await page.evaluate((n) => window.__cap.step(n), +a[0]);
      else if (cmd === 'move') await moveTo(X(a[0]), Y(a[1]), +(a[2] || 1));
      else if (cmd === 'down') await page.mouse.down();
      else if (cmd === 'up') await page.mouse.up();
      else if (cmd === 'click') { await moveTo(X(a[0]), Y(a[1])); await page.mouse.down(); await sleep(0.05); await page.mouse.up(); }
      else if (cmd === 'tap') await page.touchscreen.tap(X(a[0]), Y(a[1]));
      else if (cmd === 'drag') { await moveTo(X(a[0]), Y(a[1])); await page.mouse.down(); await moveTo(X(a[2]), Y(a[3]), +(a[4] || 24)); await page.mouse.up(); }
      else if (cmd === 'key') await page.keyboard.press(a[0]);
      else if (cmd === 'type') await page.keyboard.type(rest, { delay: 15 });
      else if (cmd === 'scroll') await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), +a[0]);
      else if (cmd === 'wheel') { for (let i = 0; i < +(a[1] || 1); i++) { await page.mouse.wheel({ deltaY: +a[0] }); await sleep(0.03); } }
      else if (cmd === 'goto') await page.goto(url(a[0]), { waitUntil: 'load' });
      else if (cmd === 'eval') log('=', JSON.stringify(await page.evaluate(rest)));
      else if (cmd === 'fps') log('fps:', JSON.stringify(await page.evaluate((s) => new Promise((done) => {
        const t = []; let last = performance.now(); const end = last + s * 1000;
        const f = (now) => { t.push(now - last); last = now; if (now < end) requestAnimationFrame(f); else {
          t.shift(); t.sort((x, y) => x - y); done({ avg: +(1000 / (t.reduce((p, c) => p + c, 0) / t.length)).toFixed(1), worstMs: +t[t.length - 1].toFixed(1), p95ms: +t[Math.floor(t.length * .95)].toFixed(1), scale: window.__stage?.scale }); } };
        requestAnimationFrame(f);
      }), +(a[0] || 2))));
      else if (cmd === 'shot') {
        const file = path.join(opt.out, `${base}${opt.phone ? '-phone' : ''}-${a[0] || ++shots}.jpg`);
        await page.screenshot({ path: file, type: 'jpeg', quality: 86 });
        log('shot', file.replace(/\\/g, '/'));
      } else log('? unknown step', cmd);
    } catch (e) { log(`! ${raw}: ${String(e.message || e).slice(0, 600)}`); }
  }
  await page.close();
}
try { await Promise.all(pages.map(run)); }
finally { clearTimeout(guard); await browser.close().catch(() => {}); release(); }
