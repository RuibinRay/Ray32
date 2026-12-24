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
 * --track file   a pointer path with one [x, y, pressed] per frame, instead of --hand.   --late   the pointer comes with the first frame, the autopilot has the room until then.   --lead x,y   where the pointer waits before that.
 * --sound file   what the room sounds like, as a WAV: its own synthesiser on an offline audio clock that moves with the frames.
 * --mp 4   how many megapixels a room may draw while it is filmed (each has a budget of its own for life use).
 * --clip x,y,w,h   only this part of the page, in CSS pixels.
 */
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const o = { w: 960, h: 600, dpr: 1, secs: 6, from: 1, fps: 30, crf: 25, port: 4187, poster: 0.5, sub: 0 }, ids = [];
const argv = process.argv.slice(2), FLAG = new Set(['late']);
for (let i = 0; i < argv.length; i++) argv[i].startsWith('--') ? (o[argv[i].slice(2)] = FLAG.has(argv[i].slice(2)) ? true : argv[++i]) : ids.push(argv[i]);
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
    /* the room's synthesiser gets an offline desk whose clock is the clock of the film */
    if (o.sound) await page.evaluateOnNewDocument((secs) => { window.__audio = { t: 0, desk: null }; class Desk extends OfflineAudioContext { constructor() { super(2, Math.ceil(48000 * secs), 48000); window.__audio.desk ||= this; } get currentTime() { return window.__audio.t; } get state() { return 'running'; } resume() { return Promise.resolve(); } suspend() { return Promise.resolve(); } close() { return Promise.resolve(); } } window.AudioContext = window.webkitAudioContext = Desk; }, o.from + o.secs + 4);
    const own = !o.out && !o.frames && !o.path && OWN[id] || {}, p = o.path || own.path || `rooms/${id}.html`;
    await page.goto(`http://localhost:${o.port}/${p}${p.includes('?') ? '&' : '?'}cap&clean`, { waitUntil: 'load', timeout: 60000 });
    await page.evaluate(() => document.fonts.ready); await page.evaluate(async () => { for (let i = 0; i < 100 && window.__ready === false; i++) await new Promise((r) => setTimeout(r, 100)); });
    await new Promise((r) => setTimeout(r, 700));
    if (o.mp) await page.evaluate((mp) => { const s = window.__stage; if (s) { s.budget = mp; s.dprMax = Math.max(s.dprMax, devicePixelRatio); s.resize(); } }, Number(o.mp));
    if (o.sound) await page.evaluate(async () => { const s = window.__cap.step; window.__cap.step = (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) { s(1, dt); if (!window.__audio.film) window.__audio.t += dt; } }; document.querySelector('[data-sound]')?.click(); await new Promise((r) => setTimeout(r, 60)); });
    const out = path.resolve(ROOT, o.out || `assets/previews/${id}.mp4`); fs.mkdirSync(path.dirname(out), { recursive: true });
    const steps = (o.do || '').split(';').map((s) => s.trim()).filter(Boolean).map((s) => { const [, at, cmd] = /^([\d.]+):\s*(.*)$/.exec(s); return { at: +at, cmd: cmd.split(/\s+/) }; });
    if (o.until) await page.evaluate(async (src) => { const ok = new Function('return (' + src + ')'); for (let i = 0; i < 300 && !ok(); i++) { window.__cap.step(1); await new Promise((r) => setTimeout(r, 60)); } }, o.until);
    if (o.each) await page.evaluate((src) => { window.__each = new Function('t', 'f', src); }, o.each);
    const hand = (o.hand || '').split(/\s+/).filter(Boolean).map((k) => { const [, t, x, y, d] = /^([\d.]+):([-\d.]+),([-\d.]+)(d?)$/.exec(k); return { t: +t, x: +x, y: +y, d: !!d }; }), track = [], given = o.track && JSON.parse(fs.readFileSync(path.resolve(ROOT, o.track), 'utf8')); let held = false;
    const at = (t) => { let i = hand.findLastIndex((k) => k.t <= t + 1e-6); if (i < 0) i = 0; const a = hand[i], b = hand[i + 1] || a, u = b.t > a.t ? Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t))) : 0, e = u * u * (3 - 2 * u); return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, d: a.d }; };
    const lead = o.lead && o.lead.split(',').map(Number), start = lead ? { x: lead[0], y: lead[1] } : given ? { x: given[0][0], y: given[0][1] } : hand[0]; if (start && !o.late) await page.mouse.move(start.x * o.w, start.y * o.h);
    const per = 60 / o.fps, pre = Math.round(o.from * 60), leap = o.before ? 6 : 30; for (let i = 0; i < pre; i += leap) await page.evaluate((n, src, t) => { if (src) (window.__before ||= new Function('t', src))(t); window.__cap.step(n); }, Math.min(leap, pre - i), o.before || '', i / 60);
    const cdp = await page.createCDPSession(), n = Math.round(o.secs * o.fps), part = o.clip && o.clip.split(',').map(Number);
    const dir = o.frames && path.resolve(ROOT, ids.length > 1 ? path.join(o.frames, id) : o.frames); if (dir) { fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); }
    const ff = dir ? null : spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(o.fps), '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', String(o.crf), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', out], { stdio: ['pipe', 'inherit', 'inherit'] });
    const t0 = Date.now(); let carry = 0;
    for (let f = 0; f < n; f++) {
      while (steps.length && steps[0].at <= f / o.fps) { const [c, ...a] = steps.shift().cmd; if (c === 'move') await page.mouse.move(+a[0] * o.w, +a[1] * o.h); else if (c === 'down') await page.mouse.down(); else if (c === 'up') await page.mouse.up(); else if (c === 'key') await page.keyboard.press(a[0]); else if (c === 'type') await page.keyboard.type(a.join(' ')); else if (c === 'eval') await page.evaluate(a.join(' ')); else if (c === 'scroll') await page.evaluate((y) => scrollTo(0, y), +a[0]); }
      carry += per; const k = Math.max(1, Math.round(carry)); carry -= k;
      const g = given && given[Math.min(f, given.length - 1)], now = g ? { x: g[0], y: g[1], d: !!g[2] } : hand.length ? at(f / o.fps) : null; if (o.sound) await page.evaluate((t) => { window.__audio.film = true; window.__audio.t = t; }, o.from + f / o.fps); if (now) { await page.mouse.move(now.x * o.w, now.y * o.h); if (now.d !== held) { held = now.d; await (held ? page.mouse.down() : page.mouse.up()); } }
      const [where, sx, sy] = await page.evaluate(async (k, fps, t, f) => { const speed = await window.__each?.(t, f); if (typeof speed === 'number') window.__cap.step(1, speed / fps); else if (k * fps === 60) window.__cap.step(k); else window.__cap.step(1, 1 / fps); await window.__cap.settle?.(); /* FORAY plays films of its own: they have to arrive at this moment first */ return [window.__cap.pointer?.(), scrollX, scrollY]; }, k, o.fps, f / o.fps, f);
      track.push(now ? [now.x, now.y, now.d ? 1 : 0] : where || [0.5, 0.5, 0]);
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: dir ? 93 : 95, optimizeForSpeed: true, /* without this the picture comes at one pixel per CSS pixel, whatever --dpr says */ ...(o.dpr === 1 && !part ? {} : { clip: { x: sx + (part?.[0] || 0), y: sy + (part?.[1] || 0), width: part?.[2] || o.w, height: part?.[3] || o.h, scale: o.dpr } }) });
      const buf = Buffer.from(data, 'base64'); if (dir) fs.writeFileSync(path.join(dir, String(f).padStart(5, '0') + '.jpg'), buf); else if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
      if (f === Math.floor(n * (own.poster ?? o.poster)) && !o.out && !dir) fs.writeFileSync(out.replace(/\.mp4$/, '.jpg'), buf);
    }
    if (o.sound) { const b64 = await page.evaluate(async (from, secs) => { const c = window.__audio.desk; if (!c) return null; const b = await OfflineAudioContext.prototype.startRendering.call(c), a = Math.round(from * 48000), n = Math.min(b.length - a, Math.round((secs + 2) * 48000)), x = new Float32Array(n * 2), l = b.getChannelData(0), r = b.getChannelData(1); for (let i = 0; i < n; i++) { x[i * 2] = l[a + i]; x[i * 2 + 1] = r[a + i]; } const u = new Uint8Array(x.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }, o.from, o.secs);
      if (!b64) console.log(id + ': made no sound'); else { const d = Buffer.from(b64, 'base64'), h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + d.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(3, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(48000, 24); h.writeUInt32LE(384000, 28); h.writeUInt16LE(8, 32); h.writeUInt16LE(32, 34); h.write('data', 36); h.writeUInt32LE(d.length, 40); const w = path.resolve(ROOT, o.sound); fs.mkdirSync(path.dirname(w), { recursive: true }); fs.writeFileSync(w, Buffer.concat([h, d])); let top = 0, sum = 0; for (let i = 0; i < d.length; i += 4) { const v = d.readFloatLE(i); top = Math.max(top, Math.abs(v)); sum += v * v; } console.log(`${id}: sound peak ${top.toFixed(3)}, rms ${(20 * Math.log10(Math.sqrt(sum / (d.length / 4)) || 1e-9)).toFixed(1)} dB`); } }
    if (dir) fs.writeFileSync(dir + '.json', JSON.stringify(track.map((p) => p.map((v) => +v.toFixed(4))))); else { ff.stdin.end(); await new Promise((r) => ff.on('close', r)); }
    console.log(`${id}: ${n} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s${dir ? '' : `, ${(fs.statSync(out).size / 1024).toFixed(0)} KB`}`);
    await page.close();
  }
} finally { await browser.close(); }
