/*
 * The first view of every room as two tiny pictures (src/first.json). tools/pages.mjs puts them inside the page and css/site.css
 * shows them out of focus until the room itself is there, so that no room starts empty or dark.
 *   node tools/cover.mjs                    all rooms, then the pages are written again
 *   node tools/cover.mjs pray foray         only these: run it when the first view of a room has changed
 *   node tools/cover.mjs --sheet x.jpg      also a sheet with every picture the way the page shows it
 */
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { ROOMS } from '../src/data.js';

const ROOT = path.resolve(import.meta.dirname, '..'), FILE = path.join(ROOT, 'src/first.json'), args = process.argv.slice(2);
const sheet = args.includes('--sheet') ? args.splice(args.indexOf('--sheet'), 2)[1] : null, ids = args.length ? args : ROOMS.map((r) => r.id);
/* some rooms do not begin with their view: this many seconds after the first picture it stands there. Two look at the clock and get a second pair, for the night */
const LATER = { raycast: 3.6, 'cathode-ray': 1.8, raygun: 1.6, hooray: .2, 'electric-ray': 2.6 }, CLOCK = ['sunray', 'tray'], SHAPES = [['wide', 1440, 900, 48, 30], ['tall', 390, 760, 26, 50]];
const zone = (hour) => { const d = (hour - new Date().getUTCHours() + 36) % 24 - 12; return 'Etc/GMT' + (d ? (d > 0 ? '-' : '+') + Math.abs(d) : ''); };

/* at most two browsers at once: this machine is short on memory */
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true }); let lock;
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } }, sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
while (!lock) { for (const slot of ['a', 'b']) { const f = path.join(LOCKS, slot); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { try { const p = Number(fs.readFileSync(f, 'utf8')); if (p && !alive(p)) fs.rmSync(f, { force: true }); } catch { /* its owner is just letting go of it */ } } } if (!lock) await sleep(.25); }
process.on('exit', () => fs.rmSync(lock, { force: true }));

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu', '--autoplay-policy=no-user-gesture-required'] });
const views = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {}, shots = {}, todo = ids.flatMap((id) => (CLOCK.includes(id) ? [0, 1] : [0]).flatMap((late) => SHAPES.map((s, i) => [id, i + late * 2, ...s])));
/* every worker has a window of its own: a page behind another one gets no frames */
const work = async () => {
  const mine = await browser.createBrowserContext();
  for (let j; (j = todo.shift());) {
    const [id, i, , w, h, tw, th] = j, page = await mine.newPage();
    try {
      await page.setViewport({ width: w, height: h, isMobile: i % 2 > 0, hasTouch: i % 2 > 0 }); if (CLOCK.includes(id)) await page.emulateTimezone(zone(i > 1 ? 22 : 11));
      await page.goto(`http://localhost:4187/rooms/${id}.html`, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForFunction(() => document.body.classList.contains('lit'), { timeout: 20000 }); await sleep(LATER[id] ?? .5);
      await page.addStyleTag({ content: '.top, .label, .next, .spectrum, .skip, #ui { visibility: hidden !important; } #ui * { visibility: hidden !important; }' });
      const shot = await page.screenshot({ type: 'png' }), tiny = await sharp(shot).resize(tw, th, { fit: 'fill', kernel: 'lanczos3' }).webp({ quality: 62, effort: 6 }).toBuffer();
      (views[id] ??= [])[i] = tiny.toString('base64'); (shots[id] ??= [])[i] = [shot, tiny, w, h];
    } catch (e) { console.log(`! ${id} ${j[2]}: ${e.message}`); }
    await page.close().catch(() => {});
  }
};
await Promise.all([work(), work(), work()]); await browser.close();
fs.writeFileSync(FILE, '{\n' + ROOMS.filter((r) => views[r.id]).map((r) => `  ${JSON.stringify(r.id)}: ${JSON.stringify(views[r.id])}`).join(',\n') + '\n}\n');
const size = Object.values(views).map((v) => v.reduce((n, s) => n + (s?.length ?? 0), 0)); console.log(`${Object.keys(views).length} rooms, ${Math.min(...size)} to ${Math.max(...size)} letters in the page`);
const missing = ROOMS.filter((r) => !(views[r.id]?.[0] && views[r.id]?.[1])).map((r) => r.id); if (missing.length) console.log('! still without a first view: ' + missing.join(', '));
console.log(spawnSync(process.execPath, [path.join(ROOT, 'tools/pages.mjs')], { encoding: 'utf8' }).stdout.trim());

if (sheet) {
  const comp = [], ch = 170, cell = 760; let n = 0;
  for (const id of ids) { if (!shots[id]) continue; let x = (n % 2) * cell + 4; const y = Math.floor(n / 2) * (ch + 26) + 22; comp.push({ input: Buffer.from(`<svg width="300" height="20"><text x="0" y="15" font-family="Segoe UI" font-size="14" font-weight="700">${id}</text></svg>`), left: x, top: y - 21 }); for (const s of shots[id]) { if (!s) continue; const [shot, tiny, w, h] = s, W = Math.round(ch * w / h), k = W / w; for (const b of [await sharp(tiny).resize(W, ch, { fit: 'fill', kernel: 'cubic' }).blur(Math.max(.3, 20 * k)).toBuffer(), await sharp(shot).resize(W, ch).toBuffer()]) { comp.push({ input: b, left: x, top: y }); x += W + 4; } } n++; }
  await sharp({ create: { width: cell * 2, height: Math.ceil(n / 2) * (ch + 26), channels: 3, background: '#ddd' } }).composite(comp).jpeg({ quality: 84 }).toFile(sheet); console.log(sheet);
}
process.exit(missing.length ? 1 : 0);
