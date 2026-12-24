/*
 * Go through pages the way a careful visitor would and say what is wrong.
 *   node tools/check.mjs x-ray foray              these rooms on a desktop and on a phone
 *   node tools/check.mjs all --part 1/4           a quarter of the rooms, so that four parts can share the work
 *   node tools/check.mjs home --size phone        the homepage, phone only.   Sizes: desk laptop phone short wide small
 *   --calm  the same with Reduce motion on        --igpu  on the slow graphics chip      --dist  the built site on 4188
 * What it looks at: errors and missing files, time until something is drawn, a blank or dead picture, frame rate,
 * contrast of every word on top of the picture, words or buttons that lie on each other or outside the window,
 * buttons that are too small or have no name, the How it works panel, the motion switch, the weight of the page.
 */
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { ROOMS } from '../src/data.js';

sharp.cache(false);
const argv = process.argv.slice(2), has = (k) => argv.includes('--' + k), opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; };
const flags = new Set(['part', 'size', 'port', 'out']);
let ids = argv.filter((a, i) => !a.startsWith('--') && !flags.has(argv[i - 1]?.slice(2)));
if (ids.includes('all')) ids = ROOMS.map((r) => r.id); if (!ids.length) ids = ['home'];
if (opt('part')) { const [k, n] = opt('part').split('/').map(Number); ids = ids.filter((_, i) => i % n === k - 1); }
const SIZES = { desk: { width: 1440, height: 900, deviceScaleFactor: 1 }, laptop: { width: 1536, height: 826, deviceScaleFactor: 1.25 }, phone: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, short: { width: 390, height: 664, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, wide: { width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, small: { width: 320, height: 568, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  tablet: { width: 820, height: 1180, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, mini: { width: 744, height: 1133, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, flat: { width: 1180, height: 820, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  big: { width: 2560, height: 1300, deviceScaleFactor: 1 }, ultra: { width: 3440, height: 1300, deviceScaleFactor: 1 } };
const sizes = opt('size', 'desk,phone').split(','), port = opt('port', has('dist') ? 4188 : 4187), OUT = opt('out', path.join(os.tmpdir(), 'ray32-check')); fs.mkdirSync(OUT, { recursive: true });

/* the same two places for browsers that the other tools use */
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true }); let lock;
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
while (!lock) { for (const slot of ['a', 'b']) { const f = path.join(LOCKS, slot); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { try { const pid = Number(fs.readFileSync(f, 'utf8')); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } catch { /* its owner is just letting go of it */ } } } if (!lock) await new Promise((r) => setTimeout(r, 250)); }
process.on('exit', () => fs.rmSync(lock, { force: true }));

const browser = await puppeteer.launch({ timeout: 120000, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 60000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--autoplay-policy=no-user-gesture-required', '--disable-extensions', '--enable-unsafe-webgpu', has('igpu') ? '--force_low_power_gpu' : '--force_high_performance_gpu'] });
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
const lum = (r, g, b) => { const f = (c) => ((c /= 255) <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4); return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
const ratio = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
const small = async (buf) => sharp(buf).removeAlpha().resize(96, 60, { fit: 'fill' }).raw().toBuffer();
const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };

/* runs in the page: every word and every control that is showing, with its colour and place */
function collect() {
  const seen = (e) => { let o = 1; for (let n = e; n && n.nodeType === 1; n = n.parentElement) { const s = getComputedStyle(n); if (s.display === 'none' || s.visibility === 'hidden') return 0; o *= +s.opacity; } return o; };
  const group = (e) => ['.top', '.label', '#ui', '.next', '.spectrum', '#how', '#caption', '#intro', '#all', '#made', '#film', 'footer'].find((q) => e.closest(q)) || 'page', W = innerWidth, H = innerHeight, words = [], controls = [];
  /* what is left of a box once everything that scrolls or cuts off around it had its say */
  const cut = (e, b) => { let l = b.left, t = b.top, r = b.right, u = b.bottom; for (let n = e; n && n !== document.body; n = n.parentElement) { const s = getComputedStyle(n); if (n === e || s.overflowX === 'visible' && s.overflowY === 'visible') continue; const q = n.getBoundingClientRect(); l = Math.max(l, q.left); r = Math.min(r, q.right); t = Math.max(t, q.top); u = Math.min(u, q.bottom); } return { x: l, y: t, width: r - l, height: u - t, bottom: u, right: r, top: t, left: l }; };
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) { const t = walk.currentNode, e = t.parentElement; if (!t.data.trim() || !e || e.closest('script,style,noscript,.sr,.skip,.tag,title,desc,[aria-hidden=true]')) continue; const o = seen(e); if (o < .05) continue; const r = document.createRange(); r.selectNodeContents(t); const s = getComputedStyle(e);
    for (const b of [...r.getClientRects()].map((b) => cut(e, b))) if (b.width > 2 && b.height > 2 && b.bottom > 0 && b.top < H && b.right > 0 && b.left < W) words.push({ g: group(e), t: t.data.trim().slice(0, 40), x: b.x, y: b.y, w: b.width, h: b.height, c: e.closest('svg') ? s.fill : s.color, o, px: parseFloat(s.fontSize), b: +s.fontWeight }); }
  for (const e of document.querySelectorAll('svg.word')) { if (e.closest('.tag,.sr')) continue; const o = seen(e); if (o < .05) continue; const b = e.getBoundingClientRect(); if (b.width > 2 && b.bottom > 0 && b.top < H) words.push({ g: group(e), t: 'word ' + (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 20), x: b.x, y: b.y, w: b.width, h: b.height, c: getComputedStyle(e).color, o, px: b.height * 1.3, b: 900 }); }
  /* the area that answers to a finger: an invisible ::after may make it larger than what is seen */
  const touch = (e, b) => { const a = getComputedStyle(e, '::after'), n = (v) => parseFloat(v) || 0; return a.position === 'absolute' && a.content !== 'none' ? { tw: Math.max(b.width, b.width - n(a.left) - n(a.right)), th: Math.max(b.height, b.height - n(a.top) - n(a.bottom)) } : { tw: b.width, th: b.height }; };
  for (const e of document.querySelectorAll('button,a[href],input,select,textarea,[role=button],[role=slider],[tabindex="0"]')) { if (e.closest('.spectrum,.skip') || e.closest('[aria-hidden=true]')) continue; const o = seen(e); if (o < .05) continue; const b = e.getBoundingClientRect(); if (b.width < 1 || b.bottom < 0 || b.top > H) continue;
    const name = (e.getAttribute('aria-label') || e.labels?.[0]?.textContent || e.title || e.textContent || e.placeholder || e.querySelector('[aria-label]')?.getAttribute('aria-label') || (e.getAttribute('aria-labelledby') && document.getElementById(e.getAttribute('aria-labelledby'))?.textContent) || '').trim(); controls.push({ g: group(e), k: e.tagName.toLowerCase(), t: name.slice(0, 30), x: b.x, y: b.y, w: b.width, h: b.height, left: cut(e, b), ...touch(e, b), inline: e.tagName === 'A' && getComputedStyle(e).display === 'inline' }); }
  return { words, controls, W, H, over: document.scrollingElement.scrollWidth - W };
}
const HIDE = '*,*::before,*::after{-webkit-text-fill-color:transparent!important;text-shadow:none!important;caret-color:transparent!important}svg.word,svg.word *{fill:transparent!important}';

async function one(id, size) {
  const page = await browser.newPage(), out = { id, size, bad: [], note: [] }, bad = (s) => { if (!out.bad.includes(s)) out.bad.push(s); }, V = SIZES[size]; let weight = 0, files = 0;
  await page.setViewport(V); const cdp = await page.createCDPSession(); await cdp.send('Network.enable'); cdp.on('Network.loadingFinished', (e) => { weight += e.encodedDataLength; files++; });
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) bad('console: ' + m.text().slice(0, 160)); }); page.on('pageerror', (e) => bad('error: ' + String(e.message || e).slice(0, 200))); page.on('response', (r) => { if (r.status() >= 400) bad(`${r.status()} ${r.url().replace(/^https?:\/\/[^/]+\//, '')}`); });
  if (has('calm')) await page.evaluateOnNewDocument(() => { try { localStorage.setItem('ray.calm', 'true'); } catch { /* no storage */ } });
  const t0 = Date.now(), url = `http://localhost:${port}/${id === 'home' ? 'index.html' : id.includes('.html') ? id : `rooms/${id}.html`}`; await page.goto(url, { waitUntil: 'load', timeout: 45000 });
  await page.waitForFunction('window.__ready !== false', { timeout: 30000 }).catch(() => bad('not ready after 30 s')); out.ready = +((Date.now() - t0) / 1000).toFixed(1); await sleep(1.6);
  const pic = async () => Buffer.from(await page.screenshot({ type: 'png' })); const a = await pic(); fs.writeFileSync(path.join(OUT, `${id.replace(/\W/g, '-')}-${size}${has('calm') ? '-calm' : ''}.png`), a);
  const sa = await small(a), st = await sharp(a).removeAlpha().resize(200).stats(); if (st.channels.every((c) => c.stdev < 4)) bad('the picture is blank'); if (await page.$('.sorry')) bad('the room says sorry');
  /* words over the picture, looked at three times because the picture moves: faint twice is a fault, faint once (something passes, a look changes) is a note */
  const { words, controls, W, H, over } = await page.evaluate(collect); if (over > 1) bad(`page is ${over} px too wide`);
  const css = await page.addStyleTag({ content: HIDE }); const low = new Map(), inside = new Map(), times = new Map();
  for (let n = 0, miss = 0; n < 3; n++) { if (n) await sleep(.7); let now = (await page.evaluate(collect)).words; const shot = await pic(), then = (await page.evaluate(collect)).words;
    /* a room that changes its ink while the picture is taken says nothing about contrast: only words that were the same before and after count */
    const still = new Set(then.map((w) => [w.t, w.c, Math.round(w.x), Math.round(w.y), w.o.toFixed(1)].join('|'))), all = now.length; now = now.filter((w) => still.has([w.t, w.c, Math.round(w.x), Math.round(w.y), w.o.toFixed(1)].join('|'))); if (now.length < all * .7 && miss++ < 3) { n--; await sleep(.5); continue; }
    const { data, info } = await sharp(shot).removeAlpha().raw().toBuffer({ resolveWithObject: true }), k = V.deviceScaleFactor;
    for (const w of now) { const m = /rgba?\(([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+%?))?/.exec(w.c); if (!m || w.w < 3) continue; const al = (m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4]) * w.o, c = [+m[1], +m[2], +m[3]], L = [];
      const x0 = Math.max(0, Math.round(w.x * k)), x1 = Math.min(info.width - 1, Math.round((w.x + w.w) * k)), y0 = Math.max(0, Math.round((w.y + w.h * .15) * k)), y1 = Math.min(info.height - 1, Math.round((w.y + w.h * .85) * k)), sx = Math.max(1, Math.floor((x1 - x0) / 40)), sy = Math.max(1, Math.floor((y1 - y0) / 8));
      for (let y = y0; y <= y1; y += sy) for (let x = x0; x <= x1; x += sx) { const i = (y * info.width + x) * 3, b = [data[i], data[i + 1], data[i + 2]]; L.push(ratio(lum(...c.map((v, j) => v * al + b[j] * (1 - al))), lum(...b))); }
      if (!L.length) continue; L.sort((p, q) => p - q); const v = L[Math.floor(L.length * .12)], need = w.px >= 24 || (w.px >= 18.6 && w.b >= 700) ? 3 : 4.5; if (v < need) { const key = w.g + ' "' + w.t + '"', to = w.g === 'page' && id !== 'home' ? inside : low; to.set(key, Math.min(to.get(key) ?? 99, v)); times.set(key, (times.get(key) ?? new Set()).add(n)); } } }
  await css.evaluate((e) => e.remove()); const faint = (list) => list.sort((p, q) => p[1] - q[1]).slice(0, 6).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', '), often = [...low].filter(([k]) => times.get(k).size > 1), once = [...low].filter(([k]) => times.get(k).size === 1);
  if (often.length) bad('contrast: ' + faint(often)); if (once.length) out.note.push('faint for a moment: ' + faint(once));
  if (inside.size) out.note.push(`faint words inside the exhibit: ${inside.size}, faintest ${[...inside].sort((p, q) => p[1] - q[1])[0].map((v) => (typeof v === 'number' ? v.toFixed(1) : v)).join(' ')}`);
  /* things on top of each other, off the edge, too small, without a name */
  const box = [...words.filter((w) => !w.t.startsWith('word ') || w.h < 200), ...controls.filter((c) => c.w * c.h < W * H * .3 && c.left.width > 3 && c.left.height > 3).map((c) => ({ ...c, x: c.left.x, y: c.left.y, w: c.left.width, h: c.left.height }))];   /* a button behind the edge of a list is not on top of anything */
  const hits = new Set();
  for (let i = 0; i < box.length; i++) for (let j = i + 1; j < box.length; j++) { const p = box[i], q = box[j]; if (p.g === q.g) continue; const ow = Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x), oh = Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y); if (ow > 3 && oh > 3) hits.add(`${p.g} "${p.t}" on ${q.g} "${q.t}"`); }
  if (id !== 'home' && hits.size) bad('overlap: ' + [...hits].slice(0, 4).join('; '));
  const off = controls.filter((c) => c.x < -2 || c.x + c.w > W + 2 || c.y + c.h > H + 2 && c.g !== 'page' && id !== 'home').map((c) => c.t || c.k); if (off.length) out.note.push('past the edge: ' + off.slice(0, 5).join(', '));
  const tiny = controls.filter((c) => !c.inline && (c.th < (V.hasTouch ? 34 : 20) || c.tw < (V.hasTouch ? 28 : 20))).map((c) => `${c.t || c.k} ${Math.round(c.tw)}x${Math.round(c.th)}`); if (tiny.length) out.note.push('small: ' + [...new Set(tiny)].slice(0, 5).join(', '));
  const mute = controls.filter((c) => !c.t).map((c) => c.g + ' ' + c.k); if (mute.length) bad('no name: ' + mute.slice(0, 4).join(', '));
  /* does it move, and does it answer */
  const b1 = await small(await pic()); await sleep(.5); const b2 = await small(await pic()); out.idle = +diff(b1, b2).toFixed(1);
  if (id !== 'home') { await page.mouse.move(W * .35, H * .42); await page.mouse.down(); for (let i = 1; i <= 16; i++) { await page.mouse.move(W * (.35 + .25 * i / 16), H * (.42 + .06 * Math.sin(i / 3))); await sleep(.016); } const c1 = await small(await pic()); await page.mouse.up(); out.drag = +diff(b2, c1).toFixed(1); }
  if (!page.url().startsWith(url.split('?')[0])) bad('a drag left the page: ' + page.url());
  out.fps = await page.evaluate(() => new Promise((ok) => { let n = 0, last = performance.now(), worst = 0; const t = last, f = (now) => { worst = Math.max(worst, now - last); last = now; n++; now - t > 1500 ? ok([Math.round(n / (now - t) * 1000), Math.round(worst)]) : requestAnimationFrame(f); }; requestAnimationFrame(f); }));
  /* the panel and the switch */
  if (id !== 'home' && !id.includes('.html')) {
    const how = await page.$('[popovertarget=how]'); if (!how) bad('no How it works button'); else { await how.evaluate((e) => e.click()); await sleep(.6); const p = await page.evaluate(() => { const h = document.querySelector('#how'); if (!h.matches(':popover-open')) return null; const b = h.getBoundingClientRect(); return { n: h.querySelector('p')?.textContent.trim().length || 0, code: !!h.querySelector('pre'), out: b.left < 0 || b.right > innerWidth + 1 || b.top < 0 || b.bottom > innerHeight, still: [...h.querySelectorAll('[data-motion]')].some((e) => e.offsetWidth > 0) }; });
      if (!p) bad('the panel does not open'); else { if (p.n < 80) bad('the panel says almost nothing'); if (!p.code) out.note.push('no code in the panel'); if (p.out) bad('the panel leaves the window'); if (V.isMobile && V.width < 720 && !p.still) bad('no motion switch on the phone'); fs.writeFileSync(path.join(OUT, `${id}-${size}-how.png`), await pic()); await page.keyboard.press('Escape'); await sleep(.4); if (await page.evaluate(() => document.querySelector('#how')?.matches(':popover-open'))) bad('Escape does not close the panel'); if (!page.url().startsWith(url)) bad('Escape in the panel left the room'); } }
    if (!has('calm')) { await page.evaluate(() => document.querySelector('[data-motion]')?.click()); await sleep(1); if (!(await page.evaluate(() => document.documentElement.classList.contains('calm')))) bad('Reduce motion does nothing'); const d1 = await small(await pic()); await sleep(.6); out.still = +diff(d1, await small(await pic())).toFixed(1); await page.evaluate(() => { localStorage.removeItem('ray.calm'); }); }
  }
  out.mb = +(weight / 1e6).toFixed(1); out.files = files; await page.close(); return out;
}

const all = [];
for (const id of ids) for (const size of sizes) {
  const r = await Promise.race([one(id, size).catch((e) => ({ id, size, bad: ['check failed: ' + String(e.message).slice(0, 200)], note: [] })), sleep(75).then(() => ({ id, size, bad: ['check took longer than 75 s'], note: [] }))]);
  all.push(r); console.log(`${r.bad.length ? 'X' : 'ok'} ${r.id} ${r.size}  ready ${r.ready}s  ${r.fps ? `${r.fps[0]} fps (worst ${r.fps[1]} ms)` : ''}  idle ${r.idle} drag ${r.drag ?? '-'} still ${r.still ?? '-'}  ${r.mb} MB${r.bad.map((b) => '\n    ! ' + b).join('')}${r.note.map((b) => '\n    . ' + b).join('')}`);
}
fs.writeFileSync(path.join(OUT, `report-${process.pid}.json`), JSON.stringify(all, null, 1));
await browser.close(); console.log(`${all.filter((r) => !r.bad.length).length} of ${all.length} clean`);
