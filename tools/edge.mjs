/*
 * Can you see a box behind the words? Many rooms keep their picture dark or calm where the name, the line and the buttons stand. Done
 * badly that is a dark rectangle with straight sides. This plays with every room, takes the words away and looks for a jump from bright
 * to dark that runs along two sides of the place where they stood.
 *   node tools/edge.mjs all --part 1/2      half of the rooms       node tools/edge.mjs portray pray     only these
 *   --phone                                 390 x 664 instead of 1440 x 900
 *   --port 4188  --base https://…           the packed site, or the published one
 *   --sheet x.jpg                           the worst picture of every room that shows a box
 * A question mark is for something straight that may belong to the picture (the handle of a tool, a panel of a desk): look at the sheet.
 */
import puppeteer from 'puppeteer-core'; import sharp from 'sharp'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const argv = process.argv.slice(2), has = (k) => argv.includes('--' + k), opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; };
const words = argv.filter((a, i) => !a.startsWith('--') && !['--part', '--port', '--base', '--sheet'].includes(argv[i - 1])), every = JSON.parse(fs.readFileSync('src/first.json', 'utf8')), names = Object.keys(every).filter((n) => n !== 'home');
let todo = words.includes('all') || !words.length ? names : words; const [k, of] = opt('part', '1/1').split('/').map(Number); todo = todo.filter((_, i) => i % of === k - 1);
const phone = has('phone'), W = phone ? 390 : 1440, H = phone ? 664 : 900, base = opt('base', `http://localhost:${opt('port', 4187)}/`), sheet = opt('sheet', null), nap = (s) => new Promise((r) => setTimeout(r, s * 1000));

/* the same two places for browsers that the other tools use */
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true }); let lock; const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
while (!lock) { for (const s of ['a', 'b']) { const f = path.join(LOCKS, s); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { try { const pid = Number(fs.readFileSync(f, 'utf8')); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } catch { /* its owner is just letting go of it */ } } } if (!lock) await nap(.25); }
process.on('exit', () => fs.rmSync(lock, { force: true }));

/* One side of a box: walk along it and look across it. How much of the way from bright to dark is covered in the 24 px at the line itself,
   and is that so nearly everywhere? A hard edge takes all of it there, a soft one that is 130 px wide a quarter */
const AWAY = 12, BAND = 4;
function side(g, w, h, a, b, at, out, flat) {
  const get = (u, v) => flat ? g[Math.min(h - 1, Math.max(0, v)) * w + Math.min(w - 1, Math.max(0, u))] : g[Math.min(h - 1, Math.max(0, u)) * w + Math.min(w - 1, Math.max(0, v))]; let n = 0, yes = 0, sum = 0; const len = flat ? h : w, look = (u, d) => { const v = at + out * d; if (v < 0 || v >= len) return null; let s = 0; for (let x = 0; x < 8; x++) for (let e = -BAND; e <= BAND; e++) s += get(u + x, v + e); return s / (8 * (2 * BAND + 1)); };
  for (let u = Math.max(0, a); u + 8 <= Math.min(flat ? w : h, b); u += 8) { const i = look(u, -AWAY), o = look(u, AWAY); if (i === null || o === null) continue; let hi = o, lo = i; for (let d = AWAY; d <= 150; d += 9) { const v = look(u, d); if (v !== null) hi = Math.max(hi, v); } for (let d = AWAY; d <= 40; d += 9) { const v = look(u, -d); if (v !== null) lo = Math.min(lo, v); } n++; const jump = (o - i) / Math.max(hi - lo, 30); sum += jump; if (jump > .5) yes++; }
  return n < 5 ? 0 : (yes / n) * Math.max(0, sum / n);
}
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 60000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu', '--autoplay-policy=no-user-gesture-required'] });
let bad = 0; const rows = [];
for (const id of todo) {
  const mine = await browser.createBrowserContext(), page = await mine.newPage();
  try {
    await page.setViewport({ width: W, height: H, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone }); await page.goto(`${base}rooms/${id}.html`, { waitUntil: 'load', timeout: 40000 }); await page.waitForFunction(() => document.body.classList.contains('lit') || window.__ready, { timeout: 30000 }); await nap(.8);
    const boxes = await page.evaluate(() => { const box = (...q) => { const r = q.flatMap((s) => [...document.querySelectorAll(s)]).flatMap((e) => [e, ...e.querySelectorAll('*')]).filter((e) => e.offsetParent !== null || e.ownerSVGElement).map((e) => e.getBoundingClientRect()).filter((r) => r.width > 1 && r.height > 1); return r.length ? [Math.min(...r.map((e) => e.left)), Math.min(...r.map((e) => e.top)), Math.max(...r.map((e) => e.right)), Math.max(...r.map((e) => e.bottom))].map(Math.round) : null; }; return { label: box('.label h1', '.label .line', '.label .hint'), whole: box('.label'), next: box('.next') }; });
    await page.addStyleTag({ content: '.label, .next, .top, .strip, #strip, .dock, .ui { opacity: 0 !important; transition: none !important; animation: none !important }' });
    const pics = [], shot = async () => pics.push(await page.screenshot({ type: 'jpeg', quality: 90 })), m = page.mouse, x = (v) => W * v, y = (v) => H * v;
    await shot(); await m.move(x(.5), y(.4)); await m.down(); for (let i = 1; i <= 8; i++) { await m.move(x(.5 + .04 * Math.sin(i)), y(.4 + .035 * i)); await nap(.03); } await shot(); await m.move(x(.32), y(.6), { steps: 5 }); await shot(); await m.up(); await nap(.25); await shot(); await nap(.6); await shot();
    await m.move(x(.7), y(.55), { steps: 4 }); await m.down(); await m.move(x(.82), y(.66), { steps: 6 }); await m.up(); await nap(.35); await shot(); await nap(1.2); await shot(); await nap(1.4); await shot();
    let worst = { v: 0 };
    for (const [n, pic] of pics.entries()) {
      const g = await sharp(pic).resize(W, H, { fit: 'fill' }).greyscale().raw().toBuffer();
      for (const [name, r] of Object.entries(boxes)) if (r) for (let pad = -4; pad <= 40; pad += 4) {
        const top = side(g, W, H, r[0], r[2], r[1] - pad, -1, true), flank = name === 'next' ? side(g, W, H, r[1], Math.min(r[3], H - 30), r[0] - pad, -1, false) : side(g, W, H, r[1], Math.min(r[3], H - 30), r[2] + pad, 1, false), v = Math.min(top, flank); if (v > worst.v) worst = { v, name, pad, n, r };
      }
    }
    const no = worst.v > .12, sure = worst.v > .26; if (no) { if (sure) bad++; const { r, pad, n } = worst; rows.push([await sharp(pics[n]).resize(W, H, { fit: 'fill' }).composite([{ input: Buffer.from(`<svg width="${W}" height="${H}"><rect x="${r[0] - pad}" y="${r[1] - pad}" width="${r[2] - r[0] + 2 * pad}" height="${r[3] - r[1] + 2 * pad}" fill="none" stroke="#0f0" stroke-dasharray="3 9"/></svg>`), left: 0, top: 0 }]).jpeg({ quality: 88 }).toBuffer()]); }
    console.log(`${sure ? 'x ' : no ? '? ' : 'ok'} ${id}: ${(worst.v * 100).toFixed(0)}${no ? ` behind ${worst.name}, ${worst.pad} px round it, picture ${worst.n + 1}` : ''}`);
  } catch (e) { bad++; console.log(`x  ${id}: ${e.message.split('\n')[0]}`); }
  await mine.close().catch(() => {});
}
await browser.close().catch(() => {});
if (sheet && rows.length) { const h = phone ? 664 : 540, w = Math.round(W * h / H), cols = phone ? 6 : 3; await sharp({ create: { width: cols * (w + 6), height: Math.ceil(rows.length / cols) * (h + 6), channels: 3, background: '#f0f' } }).composite(await Promise.all(rows.map(async ([p], i) => ({ input: await sharp(p).resize(w, h).toBuffer(), left: i % cols * (w + 6), top: Math.floor(i / cols) * (h + 6) })))).jpeg({ quality: 86 }).toFile(sheet); console.log(sheet); }
console.log(bad ? `a box behind the words in ${bad} of ${todo.length} rooms` : `${todo.length} rooms, no box behind the words`); process.exit(bad ? 1 : 0);
