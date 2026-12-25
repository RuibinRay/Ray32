/*
 * Turn the phone, let its address bar come and go, drag the window's edge: is there ever a frame without a picture?
 * Whoever changes the size of a canvas empties it. If nothing is drawn before the frame reaches the screen, the page flashes black.
 * And do you still stand where you stood? The homepage and RAYTRACE count their way in window heights.
 *   node tools/turn.mjs all --part 1/2        home and every room       node tools/turn.mjs pray moray    only these
 *   --calm  with Reduce motion on, where a room rests between two pictures
 *   --phone  only as a phone      --desk  only as a computer            --port 4188  the packed site      --live <address>  the published one
 */
import puppeteer from 'puppeteer-core'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { ROOMS } from '../src/data.js';
const argv = process.argv.slice(2), has = (k) => argv.includes('--' + k), opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; }, sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
let ids = argv.filter((a, i) => !a.startsWith('--') && !['--part', '--port', '--live'].includes(argv[i - 1])); if (!ids.length || ids.includes('all')) ids = ['home', ...ROOMS.map((r) => r.id)]; if (opt('part')) { const [k, n] = opt('part').split('/').map(Number); ids = ids.filter((_, i) => i % n === k - 1); }
const base = opt('live', `http://localhost:${opt('port', 4187)}/`);
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true }); let lock; const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
while (!lock) { for (const s of ['a', 'b']) { const f = path.join(LOCKS, s); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { try { const pid = Number(fs.readFileSync(f, 'utf8')); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } catch { /* its owner is just letting go of it */ } } } if (!lock) await sleep(.25); }
process.on('exit', () => fs.rmSync(lock, { force: true }));

/* in the page: note when a canvas is emptied and when something is drawn on it, and look right after every frame has gone to the screen */
const watch = () => {
  const P = HTMLCanvasElement.prototype, empty = new Set(), out = window.__turn = { on: false, frames: 0, empty: 0, who: {} };
  for (const k of ['width', 'height']) { const d = Object.getOwnPropertyDescriptor(P, k); Object.defineProperty(P, k, { configurable: true, get: d.get, set(v) { d.set.call(this, v); empty.add(this); } }); }
  const G = WebGL2RenderingContext.prototype, bind = G.bindFramebuffer; G.bindFramebuffer = function (t, f) { if (t !== this.READ_FRAMEBUFFER) this.__to = f; return bind.call(this, t, f); };
  for (const k of ['clear', 'drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'blitFramebuffer']) { const f = G[k]; G[k] = function (...a) { if (!this.__to) empty.delete(this.canvas); return f.apply(this, a); }; }
  const C = CanvasRenderingContext2D.prototype; for (const k of ['drawImage', 'fillRect', 'fill', 'stroke', 'putImageData', 'fillText', 'strokeText', 'clearRect' /* wiped on purpose: this one is meant to be empty */]) { const f = C[k]; C[k] = function (...a) { empty.delete(this.canvas); return f.apply(this, a); }; }
  const c = new MessageChannel(), seen = (e) => { if (!e.isConnected) return false; const b = e.getBoundingClientRect(); if (b.width * b.height < innerWidth * innerHeight * .04 || b.right <= 0 || b.bottom <= 0 || b.left >= innerWidth || b.top >= innerHeight) return false; for (let q = e; q && q !== document; q = q.parentElement) { const s = getComputedStyle(q); if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) < .02) return false; } return true; };
  c.port1.onmessage = () => { if (!out.on) return; out.frames++; const who = [...empty].filter(seen); if (who.length) { out.empty++; for (const e of who) { const n = e.id || e.className || 'canvas'; out.who[n] = (out.who[n] || 0) + 1; } } };
  const loop = () => { requestAnimationFrame(loop); c.port2.postMessage(0); }; requestAnimationFrame(loop);
};
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 90000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu', '--autoplay-policy=no-user-gesture-required'] });
const kinds = has('phone') ? ['phone'] : has('desk') ? ['desk'] : ['desk', 'phone'], todo = ids.flatMap((id) => kinds.map((k) => [id, k])); let bad = 0;
const work = async () => {
  const mine = await browser.createBrowserContext();
  for (let job; (job = todo.shift());) {
    const [id, kind] = job, up = kind === 'phone', page = await mine.newPage(), said = []; page.on('pageerror', (e) => said.push(e.message.slice(0, 140))); await page.evaluateOnNewDocument(watch); if (has('calm')) await page.evaluateOnNewDocument(() => localStorage.setItem('ray.calm', 'true'));
    const size = (width, height) => page.setViewport({ width, height, deviceScaleFactor: up ? 2 : 1, isMobile: up, hasTouch: up }); await size(...(up ? [390, 664] : [1440, 900]));
    await page.goto(base + (id === 'home' ? 'index.html?stay#pray' : `rooms/${id}.html${id === 'raytrace' ? '?p=3' : ''}`), { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction((home) => (home ? window.__ready && window.__home : document.body.classList.contains('lit')), { timeout: 40000 }, id === 'home').catch(() => said.push('never ready')); await sleep(1.1);
    const place = () => page.evaluate((id) => (id === 'home' ? document.querySelector('.spectrum a[aria-current]')?.dataset.roomI : id === 'raytrace' ? document.querySelector('#stage [aria-current], #ui [aria-current]')?.textContent.trim() : '') ?? 'nowhere', id), stood = await place(); await page.evaluate(() => { __turn.on = true; });
    /* the address bar goes and comes, the phone lies down and stands up; the window gets smaller step by step and large again */
    for (const [w, h] of up ? [[390, 690], [390, 720], [390, 745], [390, 664], [844, 340], [390, 664]] : [[1400, 890], [1340, 870], [1280, 850], [1200, 820], [1100, 800], [1240, 840], [1440, 900]]) { await size(w, h); await sleep(.16); if (stood && (h === 340 || w === 1100)) { await sleep(1.6); const now = await place(); if (now !== stood) said.push(`stood at "${stood}", turned at "${now}"`); } }
    const r = await page.evaluate(() => { __turn.on = false; return __turn; }); await sleep(id === 'home' || id === 'raytrace' ? 1.6 : 0); const now = await place(); if (now !== stood) said.push(`stood at "${stood}", now at "${now}"`); const wrong = r.empty || said.length; if (wrong) bad++;
    console.log(`${wrong ? 'x ' : 'ok'} ${id} ${kind}: ${r.empty} of ${r.frames} frames without a picture${r.empty ? ' (' + Object.entries(r.who).map(([n, c]) => n + ' ' + c).join(', ') + ')' : ''}${said.length ? '  SAID ' + said.join(' | ') : ''}`); await page.close();
  }
};
await Promise.all([work(), work()]); await browser.close().catch(() => {}); console.log(bad ? `${bad} of ${ids.length * kinds.length} flash when their size changes` : 'no empty frame anywhere'); process.exit(bad ? 1 : 0);
