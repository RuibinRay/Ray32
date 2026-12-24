/*
 * Film a room frame by frame on its virtual clock. Every frame is drawn in full, however slow the machine is.
 *   node tools/film.mjs raymarch portray            assets/previews/<id>.mp4 and .jpg, 6 s from t = 1
 *   node tools/film.mjs raymarch --w 1920 --h 1080 --secs 3 --from 2 --fps 60 --out renders/clip.mp4 --crf 14
 * --do "0.5: move .5 .5; 1.2: down; 2: up" plays pointer steps at those seconds. --path home.html films another page.
 * --hand "0:.5,.5 .6:.35,.45d 1.4:.6,.55" lets the pointer glide through these places; d means pressed from there on.
 * --each "code"  runs before every frame with t (seconds) and f (frame); if it returns a number, the room's clock runs at that speed.   --until "code"  waits until it is true.
 * --before "code"  runs every tenth of a second on the way to --from, with t.
 * FORAY on a virtual clock is the computed flight unless ?film is in the address (its preview film uses that, see OWN).
 * --frames dir   writes dir/00000.jpg ... instead of a film, and dir.json with where the pointer was in every frame.
 */
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const o = { w: 960, h: 600, dpr: 1, secs: 6, from: 1, fps: 30, crf: 25, port: 4187, poster: 0.5, sub: 0 }, ids = [];
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) argv[i].startsWith('--') ? (o[argv[i].slice(2)] = argv[++i]) : ids.push(argv[i]);
for (const k of ['w', 'h', 'dpr', 'secs', 'from', 'fps', 'crf', 'poster', 'sub']) o[k] = Number(o[k]);
/* rooms whose preview needs something else than the rest: another address, another picture as the still */
const OWN = { 'x-ray': { poster: .09 }, foray: { path: 'rooms/foray.html?film', poster: .27 } };
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true });
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
let lock; while (!lock) { for (const s of ['a', 'b']) { const f = path.join(LOCKS, s); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { try { const pid = Number(fs.readFileSync(f, 'utf8')); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } catch { /* its owner is just letting go of it */ } } } if (!lock) await new Promise((r) => setTimeout(r, 300)); }
process.on('exit', () => fs.rmSync(lock, { force: true }));
const browser = await puppeteer.launch({ timeout: 120000, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu', '--autoplay-policy=no-user-gesture-required'] });
try {
  for (const id of ids.length ? ids : ['home']) {
    const page = await browser.newPage(); await page.setViewport({ width: o.w, height: o.h, deviceScaleFactor: o.dpr });
    page.on('pageerror', (e) => console.log(id, 'pageerror:', String(e).slice(0, 300)));
    const own = !o.out && !o.frames && !o.path && OWN[id] || {}, p = o.path || own.path || `rooms/${id}.html`;
    await page.goto(`http://localhost:${o.port}/${p}${p.includes('?') ? '&' : '?'}cap&clean`, { waitUntil: 'load', timeout: 60000 });
    await page.evaluate(() => document.fonts.ready); await page.evaluate(async () => { for (let i = 0; i < 100 && window.__ready === false; i++) await new Promise((r) => setTimeout(r, 100)); });
    await new Promise((r) => setTimeout(r, 700));
    const out = path.resolve(ROOT, o.out || `assets/previews/${id}.mp4`); fs.mkdirSync(path.dirname(out), { recursive: true });
    const steps = (o.do || '').split(';').map((s) => s.trim()).filter(Boolean).map((s) => { const [, at, cmd] = /^([\d.]+):\s*(.*)$/.exec(s); return { at: +at, cmd: cmd.split(/\s+/) }; });
    if (o.until) await page.evaluate(async (src) => { const ok = new Function('return (' + src + ')'); for (let i = 0; i < 300 && !ok(); i++) { window.__cap.step(1); await new Promise((r) => setTimeout(r, 60)); } }, o.until);
    if (o.each) await page.evaluate((src) => { window.__each = new Function('t', 'f', src); }, o.each);
    const hand = (o.hand || '').split(/\s+/).filter(Boolean).map((k) => { const [, t, x, y, d] = /^([\d.]+):([-\d.]+),([-\d.]+)(d?)$/.exec(k); return { t: +t, x: +x, y: +y, d: !!d }; }), track = []; let held = false;
    const at = (t) => { let i = hand.findLastIndex((k) => k.t <= t + 1e-6); if (i < 0) i = 0; const a = hand[i], b = hand[i + 1] || a, u = b.t > a.t ? Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t))) : 0, e = u * u * (3 - 2 * u); return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, d: a.d }; };
    if (hand.length) await page.mouse.move(hand[0].x * o.w, hand[0].y * o.h);
    const per = 60 / o.fps, pre = Math.round(o.from * 60), leap = o.before ? 6 : 30; for (let i = 0; i < pre; i += leap) await page.evaluate((n, src, t) => { if (src) (window.__before ||= new Function('t', src))(t); window.__cap.step(n); }, Math.min(leap, pre - i), o.before || '', i / 60);
    const cdp = await page.createCDPSession(), n = Math.round(o.secs * o.fps);
    const dir = o.frames && path.resolve(ROOT, ids.length > 1 ? path.join(o.frames, id) : o.frames); if (dir) { fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); }
    const ff = dir ? null : spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(o.fps), '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', String(o.crf), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', out], { stdio: ['pipe', 'inherit', 'inherit'] });
    const t0 = Date.now(); let carry = 0;
    for (let f = 0; f < n; f++) {
      while (steps.length && steps[0].at <= f / o.fps) { const [c, ...a] = steps.shift().cmd; if (c === 'move') await page.mouse.move(+a[0] * o.w, +a[1] * o.h); else if (c === 'down') await page.mouse.down(); else if (c === 'up') await page.mouse.up(); else if (c === 'key') await page.keyboard.press(a[0]); else if (c === 'type') await page.keyboard.type(a.join(' ')); else if (c === 'eval') await page.evaluate(a.join(' ')); else if (c === 'scroll') await page.evaluate((y) => scrollTo(0, y), +a[0]); }
      carry += per; const k = Math.max(1, Math.round(carry)); carry -= k;
      const now = hand.length ? at(f / o.fps) : null; if (now) { await page.mouse.move(now.x * o.w, now.y * o.h); if (now.d !== held) { held = now.d; await (held ? page.mouse.down() : page.mouse.up()); } }
      const [where, sx, sy] = await page.evaluate(async (k, fps, t, f) => { const speed = await window.__each?.(t, f); if (typeof speed === 'number') window.__cap.step(1, speed / fps); else if (k * fps === 60) window.__cap.step(k); else window.__cap.step(1, 1 / fps); await window.__cap.settle?.(); /* FORAY plays films of its own: they have to arrive at this moment first */ return [window.__cap.pointer?.(), scrollX, scrollY]; }, k, o.fps, f / o.fps, f);
      track.push(now ? [now.x, now.y, now.d ? 1 : 0] : where || [0.5, 0.5, 0]);
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: dir ? 93 : 95, optimizeForSpeed: true, /* without this the picture comes at one pixel per CSS pixel, whatever --dpr says */ ...(o.dpr === 1 ? {} : { clip: { x: sx, y: sy, width: o.w, height: o.h, scale: o.dpr } }) });
      const buf = Buffer.from(data, 'base64'); if (dir) fs.writeFileSync(path.join(dir, String(f).padStart(5, '0') + '.jpg'), buf); else if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
      if (f === Math.floor(n * (own.poster ?? o.poster)) && !o.out && !dir) fs.writeFileSync(out.replace(/\.mp4$/, '.jpg'), buf);
    }
    if (dir) fs.writeFileSync(dir + '.json', JSON.stringify(track.map((p) => p.map((v) => +v.toFixed(4))))); else { ff.stdin.end(); await new Promise((r) => ff.on('close', r)); }
    console.log(`${id}: ${n} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s${dir ? '' : `, ${(fs.statSync(out).size / 1024).toFixed(0)} KB`}`);
    await page.close();
  }
} finally { await browser.close(); }
