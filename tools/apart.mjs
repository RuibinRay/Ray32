/*
 * Do two things touch each other? Every page in 47 windows, from a small phone to a large monitor, upright, sideways and with only
 * half of the screen. A button that reaches the name of the next room by three pixels is seen by no other test.
 *   node tools/apart.mjs all --part 1/4 [--port 4188]        node tools/apart.mjs array pray --show     every size where it happens
 *   node tools/apart.mjs all --part 1/4 --read               can every word be read, too, in all of these windows? Takes three times as long
 */
import puppeteer from 'puppeteer-core'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { ROOMS } from '../src/data.js'; import { below, collect, contrast, FRAME, HIDE } from './legible.mjs';
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; }, nap = (ms) => new Promise((r) => setTimeout(r, ms)), ROOM = 4 /* pixels of air between two neighbours */, READ = argv.includes('--read');
let ids = argv.filter((a, i) => !a.startsWith('--') && !['--part', '--port', '--only'].includes(argv[i - 1])); if (!ids.length || ids.includes('all')) ids = ['home', ...ROOMS.map((r) => r.id)]; if (opt('part')) { const [k, n] = opt('part').split('/').map(Number); ids = ids.filter((_, i) => i % n === k - 1); }
const read = (s) => s.split(' ').map((v) => v.split('x').map(Number));
/* what is left between the bars of a browser: phones, tablets and folding phones; then windows on a computer */
let TOUCH = read('320x568 320x454 344x780 360x640 360x740 375x553 375x635 384x722 390x664 393x740 402x700 412x780 430x740 440x790 360x300 390x364 412x400 600x905 673x780 744x1040 768x950 820x1106 834x1120 1024x1292 568x265 640x280 640x300 667x331 667x375 740x280 740x300 800x280 812x330 844x340 844x390 932x380 932x430 1024x690 1180x746'), DESK = read('500x600 640x480 800x600 1024x640 1093x526 1280x600 1366x625 1366x657 1440x789 1536x730 1680x939 1920x969 2560x1300');
if (opt('only')) { const own = read(opt('only')); TOUCH = own.filter(([w]) => w < 1200); DESK = own.filter(([w]) => w >= 1200); }
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true }); let lock; const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
while (!lock) { for (const s of ['a', 'b']) { const f = path.join(LOCKS, s); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { try { const pid = Number(fs.readFileSync(f, 'utf8')); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } catch { /* another tool was quicker */ } } } if (!lock) await nap(100); }
process.on('exit', () => fs.rmSync(lock, { force: true }));

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 90000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu'] });
/** pairs of neighbours that are closer than they may be. At least one of the two can be pressed, or one of them is part of the frame's words */
function close({ words, controls, W, H }) {
  const box = (c) => ({ g: c.g, t: c.t, x: c.left?.x ?? c.x, y: c.left?.y ?? c.y, w: c.left?.width ?? c.w, h: c.left?.height ?? c.h }), of = controls.filter((c) => c.w * c.h < W * H * .4).map(box), text = words.map((w) => (w.t.startsWith('word ') ? box(w) : { ...box(w), y: w.y + w.h * .15, h: w.h * .7 })), all = [...of, ...text].filter((c) => c.w > 2 && c.h > 2 && FRAME.has(c.g)), out = [];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const p = all[i], q = all[j]; if (p.g === q.g) continue; const dx = Math.max(p.x, q.x) - Math.min(p.x + p.w, q.x + q.w), dy = Math.max(p.y, q.y) - Math.min(p.y + p.h, q.y + q.h); if (dx < ROOM && dy < ROOM) out.push([`${p.g} "${p.t.slice(0, 26)}" and ${q.g} "${q.t.slice(0, 26)}"`, Math.round(-Math.max(dx, dy))]); }
  return out;
}
/** words that stand out too little from what is behind them, and words of the exhibit that run on under the title or a button */
async function faint(p, id) {
  const key = (w) => [w.t, w.c, Math.round(w.x), Math.round(w.y), w.o.toFixed(1)].join('|'), a = await p.evaluate(collect), shot = Buffer.from(await p.screenshot({ type: 'png' })), b = new Set((await p.evaluate(collect)).words.map(key)), out = new Map(), mine = (w) => w.g !== 'page' || id === 'home';
  for (const { v, need, ...w } of await contrast(shot, a.words.filter((w) => b.has(key(w))), 1)) if (v < need && mine(w)) { const k = `${w.g} "${w.t.slice(0, 30)}" is hard to read`; out.set(k, Math.min(out.get(k) ?? 99, v)); }
  if (id !== 'home') for (const k of below(a)) out.set(k, 1);
  return out;
}
/** The homepage opens with a beam of light that comes in from the lower left and sways: how far above the sentence does it pass when it is at its steepest?
    And how far is "Walk in" from the letters of that sentence? Both belong to one group, which close() leaves out. Runs in the page */
const opening = () => {
  const P = window.__home?.prism, p = document.querySelector('#intro p'); if (!P?.fit || !p) return [99, 99]; const R = document.createRange(); R.selectNodeContents(p); const c = R.getBoundingClientRect(), b = P.r.domElement.getBoundingClientRect(), k = P.fit, g = document.querySelector('#intro .go').getBoundingClientRect(); if (!c.width) return [99, 99];
  const free = Math.min(...[...R.getClientRects()].filter((q) => q.width > 3).map((q) => Math.max(q.left - g.right, g.left - q.right, q.top + q.height * .2 - g.bottom, g.top - q.bottom + q.height * .22)));
  const gx = (c.left - b.left - P.w / 2) / k + P.at, gy = 54 + Math.tan(.4) * (gx - 51) - 1.3; return [c.top - b.top - P.h / 2 + (gy - (P.portrait ? 38 : 47) + (P.h - P.low) / 2 / k) * k, free].map(Math.round);
};
const todo = [...ids]; let bad = 0; const work = async () => { for (let id; (id = todo.shift());) {
  const found = new Map(), hard = new Map(), note = []; for (const [sizes, touch] of [[TOUCH, true], [DESK, false]]) { if (!sizes.length) continue; const ctx = await browser.createBrowserContext(), p = await ctx.newPage(); try {
    const view = ([width, height]) => p.setViewport({ width, height, deviceScaleFactor: 1, isMobile: touch, hasTouch: touch }); await view(sizes[0]); await p.goto(`http://localhost:${opt('port', 4187)}/${id === 'home' ? 'index.html?stay#pray' : `rooms/${id}.html`}`, { waitUntil: 'load', timeout: 60000 }); await p.waitForFunction('document.body.classList.contains("lit")', { timeout: 60000 }); await nap(1800);
    for (const s of sizes) { await view(s); await nap(480); let pairs = close(await p.evaluate(collect)); if (pairs.length) { await nap(900); const again = await p.evaluate(collect); pairs = close(again); if (again.over > 1) note.push(`${s.join('x')}: page ${again.over} px too wide`); }   /* something may only be passing by */
      const best = new Map(); for (const [k, n] of pairs) best.set(k, Math.max(n, best.get(k) ?? -99)); if (id === 'home') { const [ray, go] = await p.evaluate(opening); if (ray < ROOM) best.set('the beam of light and the first sentence', -ray); if (go < 1) best.set('"Walk in" and the first sentence', -go); }
      for (const [k, n] of best) { const l = found.get(k) ?? []; l.push([s.join('x'), n]); found.set(k, l); }
      if (READ) { if (!p.hidden) { p.hidden = true; await p.addStyleTag({ content: HIDE }); } const one = await faint(p, id); if (one.size) { await nap(800); const two = await faint(p, id); await nap(two.size ? 0 : 800); const three = two.size ? two : await faint(p, id); for (const [k, v] of one) if (two.has(k) || three.has(k)) { const l = hard.get(k) ?? []; l.push([s.join('x'), Math.min(v, two.get(k) ?? 99)]); hard.set(k, l); } } } }
  } catch (e) { note.push('stopped: ' + e.message.slice(0, 100)); } await ctx.close(); }
  if (found.size || hard.size || note.length) { bad++; console.log(`x  ${id}`); for (const n of note) console.log('     ' + n); for (const [k, l] of found) console.log(`     ${k}: ${(argv.includes('--show') ? l : l.slice(0, 5)).map(([s, n]) => `${s} ${n >= 0 ? `${n} px over it` : `${-n} px apart`}`).join(', ')}${!argv.includes('--show') && l.length > 5 ? ` and ${l.length - 5} more` : ''}`); } else console.log(`ok ${id}`); for (const [k, l] of hard) console.log(`     ${k}: ${(argv.includes('--show') ? l : l.slice(0, 6)).map(([s, v]) => `${s}${v > 1 ? ' ' + v.toFixed(1) : ''}`).join(', ')}${!argv.includes('--show') && l.length > 6 ? ` and ${l.length - 6} more` : ''}`);
} };
await Promise.all(READ ? [work()] : [work(), work()]); await browser.close().catch(() => {}); console.log(`${ids.length - bad} of ${ids.length} pages: nothing touches${READ ? ' and every word can be read' : ''} in ${TOUCH.length + DESK.length} windows`); process.exit(bad ? 1 : 0);
