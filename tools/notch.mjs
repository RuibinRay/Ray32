/*
 * An iPhone held sideways: the pictures run to the very edge, under the camera and into the round corners. Do the words and buttons
 * stay out of there? The browser says how wide those edges are (safe-area-inset), and this tool sets them to those of an iPhone 16 Pro.
 *   node tools/notch.mjs all --part 1/2      home and every room        node tools/notch.mjs pray moray    only these
 *   --port 4188  the packed site    --live <address>  the published one    --sheet x.jpg  the pages as pictures, with the camera and corners
 */
import puppeteer from 'puppeteer-core'; import sharp from 'sharp'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { ROOMS } from '../src/data.js'; import { collect } from './legible.mjs';
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; }, sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
let ids = argv.filter((a, i) => !a.startsWith('--') && !['--part', '--port', '--live', '--sheet'].includes(argv[i - 1])); if (!ids.length || ids.includes('all')) ids = ['home', ...ROOMS.map((r) => r.id)]; if (opt('part')) { const [k, n] = opt('part').split('/').map(Number); ids = ids.filter((_, i) => i % n === k - 1); }
const base = opt('live', `http://localhost:${opt('port', 4187)}/`), W = 874, H = 341 /* what Safari leaves of 402 */, SIDE = 62, FOOT = 21;
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true }); let lock; const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
while (!lock) { for (const s of ['a', 'b']) { const f = path.join(LOCKS, s); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { try { const pid = Number(fs.readFileSync(f, 'utf8')); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } catch { /* its owner is just letting go of it */ } } } if (!lock) await sleep(.25); }
process.on('exit', () => fs.rmSync(lock, { force: true }));

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 90000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu', '--autoplay-policy=no-user-gesture-required'] });
/* home is long: the opening, a hall, the list, the film, the last lines. A room is looked at as it is and with "How it works" open */
const VIEWS = { home: ['?stay', '?stay#pray', '#all', '#film', '#made', 'footer'] }, todo = [...ids], pics = {}; let bad = 0;
const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><path fill="#f0f" fill-rule="evenodd" d="M0 0H${W}V${H}H0ZM0 0H${W}V${H - 55}a55 55 0 0 1-55 55H55a55 55 0 0 1-55-55Z"/><rect x="14" y="${(H - 126) / 2 - 20}" width="37" height="126" rx="18.5" fill="#f0f"/><rect x="${W / 2 - 134}" y="${H - 13}" width="268" height="5" rx="2.5" fill="#f0f"/></svg>`);
const work = async () => {
  const mine = await browser.createBrowserContext();
  for (let id; (id = todo.shift());) {
    const page = await mine.newPage(), out = []; await page.setViewport({ width: W, height: H, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); const cdp = await page.createCDPSession(); await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: SIDE, right: SIDE, bottom: FOOT, top: 0 } }); pics[id] = [];
    const look = async (name) => { const got = await page.evaluate(collect), whole = (c) => c.w * c.h > W * H * .4 /* the picture itself, which answers to keys */ || c.g === 'footer' && !c.inline /* the fan of colours */, words = got.words, controls = got.controls.filter((c) => !whole(c)); for (const b of [...words, ...controls]) { const x = b.left?.x ?? b.x, w = b.left?.width ?? b.w; if (w < 2) continue; const l = SIDE - x, r = x + w - (W - SIDE); if (Math.max(l, r) > 8 /* the camera ends 11 px before the edge does */ && b.g !== '.spectrum') out.push(`${name}${b.g} "${b.t}" ${Math.round(Math.max(l, r))} px into the ${l > r ? 'left' : 'right'}`); } /* whoever moves in from the edge may land on a neighbour */
      const of = controls.map((c) => ({ g: c.g, t: c.t, x: c.left?.x ?? c.x, y: c.left?.y ?? c.y, w: c.left?.width ?? c.w, h: c.left?.height ?? c.h })).filter((c) => c.w > 2 && c.h > 2), all = [...of, ...words.map((w) => ({ ...w, y: w.y + w.h * .15, h: w.h * .7 }))]; if (!name.startsWith('open')) for (const p of of) for (const q of all) { if (p === q || p.g === q.g || /made|all|film|footer/.test(p.g + q.g)) continue; const w = Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x), h = Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y); if (w > 2 && h > 2) out.push(`${name}${p.g} "${p.t}" lies on ${q.g} "${q.t}" (${Math.round(w)} x ${Math.round(h)})`); }
      pics[id].push(await sharp(await sharp(await page.screenshot({ type: 'jpeg', quality: 80 })).resize(W, H).composite([{ input: mask }]).png().toBuffer()).resize({ width: 560 }).jpeg({ quality: 84 }).toBuffer()); };
    if (id === 'home') for (const v of VIEWS.home) { if (v[0] === '?') { await page.goto('about:blank'); await page.goto(base + 'index.html' + v, { waitUntil: 'load', timeout: 60000 }); await page.waitForFunction('window.__ready && window.__home', { timeout: 40000 }); await sleep(1.4); } else { await page.evaluate((q) => { const y = document.querySelector(q).getBoundingClientRect().top + scrollY - (q === 'footer' ? 200 : 20); if (__home.lenis) __home.lenis.scrollTo(y, { immediate: true, force: true }); scrollTo(0, y); }, v); await sleep(1); } await look(v + ' '); }
    else {
      await page.goto(base + `rooms/${id}.html${id === 'raytrace' ? '?p=3' : ''}`, { waitUntil: 'load', timeout: 60000 }); await page.waitForFunction(() => document.body.classList.contains('lit'), { timeout: 40000 }).catch(() => out.push('never ready')); await sleep(1.6); await look('');
      if (await page.evaluate(() => { const b = [...document.querySelectorAll('.label button, .label summary, button')].find((e) => /how it works/i.test(e.textContent)); b?.click(); return !!b; })) { await sleep(.7); await look('open: '); }
    }
    const seen = [...new Set(out)]; if (seen.length) bad++; console.log(seen.length ? `x  ${id}: ${seen.slice(0, 9).join('; ')}${seen.length > 9 ? ` and ${seen.length - 9} more` : ''}` : `ok ${id}`); await page.close();
  }
};
await Promise.all([work(), work()]); await browser.close().catch(() => {});
if (opt('sheet')) { const all = ids.flatMap((id) => pics[id]), { height } = await sharp(all[0]).metadata(), n = 4; await sharp({ create: { width: n * 564, height: Math.ceil(all.length / n) * (height + 4), channels: 3, background: '#888' } }).composite(all.map((input, i) => ({ input, left: (i % n) * 564, top: Math.floor(i / n) * (height + 4) }))).jpeg({ quality: 84 }).toFile(opt('sheet')); console.log(opt('sheet')); }
console.log(bad ? `${bad} of ${ids.length} pages put something under the camera or into a corner` : 'nothing under the camera or in a corner'); process.exit(bad ? 1 : 0);
