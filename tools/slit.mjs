/*
 * The slit of light between two pages: does it open every time, and without standing still, although the new room is starting up behind it?
 *   node tools/slit.mjs [room …] [--part 1/3] [--phone] [--slow 4] [--port 4188 | --base https://…/] [--show]
 * It goes from the homepage into every room and from there back to its hall. --slow 4 makes the processor four times slower. The first time it
 * draws something, Chrome builds its own drawing programs, which takes a moment (and keeps them on a real computer): so a trip that stands still
 * is made once more, and only counts if it does it again.
 */
import puppeteer from 'puppeteer-core'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { ROOMS } from '../src/data.js';
const argv = process.argv.slice(2), has = (k) => argv.includes('--' + k), opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; }, nap = (ms) => new Promise((r) => setTimeout(r, ms));
const base = opt('base', `http://localhost:${opt('port', 4187)}/`), phone = has('phone'), slow = Number(opt('slow', 1)), [k, n] = opt('part', '1/1').split('/').map(Number), show = has('show');
const took = new Set(['part', 'slow', 'port', 'base'].flatMap((q) => { const i = argv.indexOf('--' + q); return i < 0 ? [] : [i, i + 1]; })), named = argv.filter((a, i) => !took.has(i) && !a.startsWith('--') && a !== 'all'), rooms = (named.length ? named : ROOMS.map((r) => r.id)).filter((_, i) => i % n === k - 1);

/* the same two places for browsers that the other tools use */
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true }); let lock; const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
while (!lock) { for (const s of ['a', 'b']) { const f = path.join(LOCKS, s); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { try { const pid = Number(fs.readFileSync(f, 'utf8')); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } catch { /* its owner is just letting go of it */ } } } if (!lock) await nap(250); }
process.on('exit', () => fs.rmSync(lock, { force: true }));

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 90000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu'] });
const lit = (p) => p.waitForFunction('document.body && document.body.classList.contains("lit")', { timeout: 60000 }); let bad = 0, ways = 0;
const look = () => {   // in every page, before anything else: how far is the slit in every picture that is drawn?
  window.__s = { ran: null, steps: [] };
  addEventListener('pagereveal', (e) => {
    const vt = e.viewTransition; window.__s.ran = !!vt; if (!vt) return; let on = true; vt.finished.finally(() => { on = false; window.__s.end = performance.now(); });
    const step = (t) => { const a = document.getAnimations().find((q) => q.animationName === 'room-in'); if (a) window.__s.steps.push([t, Math.min(1, (a.currentTime ?? 0) / a.effect.getComputedTiming().duration)]); if (on) requestAnimationFrame(step); }; requestAnimationFrame(step);
  });
};
const trip = async (id) => {
  const ctx = await browser.createBrowserContext(), p = await ctx.newPage(), said = [];
  try {
    await p.setViewport(phone ? { width: 390, height: 664, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1440, height: 900 }); if (slow > 1) await p.emulateCPUThrottling(slow);
    await p.evaluateOnNewDocument(look); await p.goto(base + 'index.html?stay', { waitUntil: 'load', timeout: 60000 }); await lit(p); await nap(500);
    for (const [name, to] of [['in', `rooms/${id}.html`], ['back', `index.html?stay#${id}`]]) {
      const was = await p.evaluate(() => performance.timeOrigin); p.evaluate((u) => { location.href = u; }, new URL(base + to).href).catch(() => {});
      await p.waitForFunction((was) => performance.timeOrigin !== was && window.__s?.ran !== null && (window.__s.ran === false || window.__s.end), { timeout: 30000, polling: 60 }, was); const s = await p.evaluate(() => window.__s); await lit(p); await nap(500);
      if (!s.ran) { said.push(`${name}: a hard cut`); continue; }
      let most = 0, at = 0, jump = 0; for (let i = 1; i < s.steps.length; i++) { const [t0, a] = s.steps[i - 1], [t1, b] = s.steps[i]; if (a >= 1) break; if (t1 - t0 > most) { most = t1 - t0; at = a; jump = b - a; } }
      said.push(`${name}: ${s.steps.length} pictures, longest wait ${Math.round(most)} ms at ${Math.round(at * 100)} %${jump > .3 ? ` (jumps ${Math.round(jump * 100)} %)` : ''}`); s.bad = most > 120; if (s.bad) said.push('!');
    }
  } catch (e) { said.push('could not finish: ' + e.message.slice(0, 120), '!'); }
  await ctx.close().catch(() => {}); return { wrong: said.some((q) => q === '!' || /hard cut/.test(q)), said: said.filter((q) => q !== '!').join('; ') };
};
for (const id of rooms) { let r = await trip(id); if (r.wrong) r = await trip(id); ways += 2; if (r.wrong) bad++; if (r.wrong || show) console.log(`${r.wrong ? 'X ' : 'ok'} ${id}: ${r.said}`); }
await browser.close().catch(() => {}); console.log(`${rooms.length - bad} of ${rooms.length} rooms: the slit opens on both ways (${ways}) without standing still`); process.exit(bad ? 1 : 0);
