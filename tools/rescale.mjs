/*
 * The governor may change the drawing resolution at any moment. Nothing that a visitor made may get lost by that.
 *   node tools/rescale.mjs all | spray brayer ...      [--port 4187]
 * Plays a little, freezes the picture's meaning in three pictures (before, at 72 %, back at 100 %) and compares them with how
 * much the room moves by itself. Pictures go to %TEMP%/ray32-rescale.
 */
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { ROOMS } from '../src/data.js';
sharp.cache(false);
const argv = process.argv.slice(2), port = argv.includes('--port') ? argv[argv.indexOf('--port') + 1] : 4187; let ids = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--port'); if (ids.includes('all')) ids = ROOMS.map((r) => r.id);
const OUT = path.join(os.tmpdir(), 'ray32-rescale'), LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(LOCKS, { recursive: true }); let lock;
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } }, sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
while (!lock) { for (const slot of ['a', 'b']) { const f = path.join(LOCKS, slot); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { try { const pid = Number(fs.readFileSync(f, 'utf8')); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } catch { /* being let go of */ } } } if (!lock) await sleep(.25); }
process.on('exit', () => fs.rmSync(lock, { force: true }));
const browser = await puppeteer.launch({ timeout: 120000, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu'] });
const small = (b) => sharp(b).removeAlpha().resize(120, 75, { fit: 'fill' }).raw().toBuffer(), diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
for (const id of ids) {
  const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 800 }); const errors = []; page.on('pageerror', (e) => errors.push(String(e.message || e).slice(0, 160)));
  try {
    await page.goto(`http://localhost:${port}/rooms/${id}.html`, { waitUntil: 'load', timeout: 45000 }); await page.waitForFunction('window.__ready !== false', { timeout: 30000 }); await sleep(2);
    /* a stroke in the middle, then rest */
    await page.mouse.move(420, 300); await page.mouse.down(); for (let i = 1; i <= 40; i++) { await page.mouse.move(420 + i * 11, 300 + 60 * Math.sin(i / 6)); await sleep(.016); } await page.mouse.up(); await page.mouse.move(1200, 120); await sleep(1.4);
    const has = await page.evaluate(() => !!window.__stage); if (!has) { console.log(`-- ${id}: no stage, nothing to scale`); await page.close(); continue; }
    const shot = async (n) => { const b = Buffer.from(await page.screenshot({ type: 'jpeg', quality: 80 })); fs.writeFileSync(path.join(OUT, `${id}-${n}.jpg`), b); return small(b); };
    const a = await shot(1); await sleep(.6); const b = await shot(2); const px = () => page.evaluate(() => [window.__stage.canvas.width, window.__stage.canvas.height].join('x')), p0 = await px();
    await page.evaluate(() => { const s = window.__stage; s.adaptive = false; s.scale = .72; s.resize(); }); await sleep(.6); const c = await shot(3), p1 = await px();
    await page.evaluate(() => { const s = window.__stage; s.scale = 1; s.resize(); }); await sleep(.6); const d = await shot(4);
    const own = diff(a, b), low = diff(b, c), back = diff(c, d), odd = Math.max(low, back) > 2.2 + own * 2;
    console.log(`${odd || errors.length ? 'X ' : 'ok'} ${id.padEnd(14)} moves ${own.toFixed(1)}  at 72 % ${low.toFixed(1)}  back ${back.toFixed(1)}   ${p0} -> ${p1}${errors.map((e) => '\n    ! ' + e).join('')}`);
  } catch (e) { console.log(`X  ${id}: ${String(e.message).slice(0, 160)}`); }
  await page.close().catch(() => {});
}
await browser.close();
