/*
 * The sound: it rests while nobody looks at the page (only a beat plays on, ARRAY), it is back with the next look or touch after a call or a
 * locked screen has taken it away, and off stays off. Whoever has switched it on hears the next room from the first tap or click, also on a
 * phone, where a page may only start to sound once the finger has gone up again.
 *   node tools/sound.mjs [room …|home] [--port 4188]
 */
import puppeteer from 'puppeteer-core'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv.splice(i, 2)[1]; }, nap = (ms) => new Promise((r) => setTimeout(r, ms)), base = `http://localhost:${opt('port', 4187)}/`, ids = argv.length ? argv : ['pray', 'rayleigh', 'spray', 'array', 'home'];
/* the same two places for browsers that the other tools use */
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true }); let lock; const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
while (!lock) { for (const s of ['a', 'b']) { const f = path.join(LOCKS, s); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { try { const pid = Number(fs.readFileSync(f, 'utf8')); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } catch { /* another tool was quicker */ } } } if (!lock) await nap(100); }
process.on('exit', () => fs.rmSync(lock, { force: true }));

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 90000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu', '--autoplay-policy=user-gesture-required'] });
let right = 0; for (const id of ids) {
  const ctx = await browser.createBrowserContext(), open = async (view) => {
    const p = await ctx.newPage(), { strict, ...v } = view; await p.setViewport(v); await p.evaluateOnNewDocument((strict) => {
      /* an iPhone's rule: a page may only start to sound while a finger goes up, a click or a key is being handled */
      let may = !strict; if (strict) for (const k of ['touchend', 'click', 'keydown']) window.addEventListener(k, () => { may = true; setTimeout(() => { may = false; }); }, true);
      const A = window.AudioContext, own = A.prototype.suspend; window.AudioContext = class extends A { constructor(...a) { super(...a); window.__ctx = this; if (!may) own.call(this); } resume() { return may ? super.resume() : new Promise(() => {}); } };
    }, !!strict);
    await p.goto(base + (id === 'home' ? 'index.html?stay' : `rooms/${id}.html`), { waitUntil: 'load' }); await p.waitForFunction('document.body.classList.contains("lit")', { timeout: 60000 }).catch(() => {}); await nap(600); return p;
  }, p = await open({ width: 1200, height: 760 }), state = (p) => p.evaluate(() => window.__ctx?.state || 'none');
  /* the sound card itself may need a moment to wake up or to rest: the last word after it has said the same for a while */
  const now = async (q = p) => { let was = '', same = 0; for (let i = 0; i < 25 && same < 6; i++) { await nap(100); const s = await state(q); same = s === was ? same + 1 : 0; was = s; } return was; }, look = (h) => p.evaluate((h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange')); }, h), take = () => p.evaluate(() => window.__ctx.suspend()), press = () => p.click('[data-sound]');
  const got = {}; await press(); got.on = await now(); await look(true); got['nobody looks'] = await now(); await look(false); got['back again'] = await now(); await take(); got['taken away'] = await now(); await p.mouse.click(600, 300); got.touched = await now(); await take(); await look(true); await look(false); got['taken away, looked at'] = await now(); await press(); got.off = await now(); await look(true); await look(false); got['off, looked at'] = await now();
  await press(); await now(); for (const [what, view] of [['the next room, a click', { width: 1200, height: 760 }], ['the next room, a finger', { width: 390, height: 664, isMobile: true, hasTouch: true }], ['the next room, an iPhone', { width: 390, height: 664, isMobile: true, hasTouch: true, strict: true }]]) { const q = await open(view); if (view.hasTouch) await q.touchscreen.tap(195, 330); else await q.mouse.click(600, 300); got[what] = q.url().includes(id === 'home' ? 'index' : id) ? await now(q) : 'running'; await q.close(); }
  const want = { on: 1, 'nobody looks': +(id === 'array'), 'back again': 1, 'taken away': 0, touched: 1, 'taken away, looked at': 1, off: 0, 'off, looked at': 0, 'the next room, a click': 1, 'the next room, a finger': 1, 'the next room, an iPhone': 1 }, bad = Object.keys(want).filter((k) => (got[k] === 'running') !== !!want[k]); right += !bad.length; console.log(`${bad.length ? 'X ' : 'ok'} ${id}${bad.length ? ': ' + bad.map((k) => `${k}: ${got[k]}`).join(', ') : ''}`); await ctx.close();
}
await browser.close(); console.log(`${right} of ${ids.length} right`); process.exit(right === ids.length ? 0 : 1);
