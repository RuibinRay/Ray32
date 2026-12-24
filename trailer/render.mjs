/*
 * Draw the trailer and join it to its music.
 *   node trailer/render.mjs wide                 the whole film -> trailer/out/wide.mp4
 *   node trailer/render.mjs tall --at 0,1.7,3    single frames  -> trailer/out/still-tall-<t>.jpg
 *   node trailer/render.mjs tall --from 45 --to 52      only what changed; the rest is taken from the last time
 * Several pages draw at once, four seconds at a time. The pieces stay in trailer/out/pieces-<form>/ and are joined without encoding again.
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { DUR, FPS } from './timeline.mjs';
const HERE = import.meta.dirname, OUT = path.join(HERE, 'out'), a = process.argv.slice(2), form = a[0] === 'tall' ? 'tall' : 'wide', opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; };
const stills = opt('at'), crf = opt('crf', '17'), from = +opt('from', 0), to = +opt('to', DUR), parts = +opt('parts', 3);
const browser = await puppeteer.launch({ timeout: 120000, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 240000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] });
const open = async () => { const p = await browser.newPage(); p.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 300))); await p.setViewport({ width: 400, height: 300 }); await p.goto(`http://localhost:4187/trailer/film.html?f=${form}`, { waitUntil: 'load' }); await p.waitForFunction('window.film'); await p.evaluate(() => film.READY); return p; };
try {
  if (stills) { const p = await open(); for (const t of stills.split(',').map(Number)) { const f = path.join(OUT, `still-${form}-${t.toFixed(2)}.jpg`); fs.writeFileSync(f, Buffer.from(await p.evaluate((t) => film.shot(t), t), 'base64')); } console.log('stills', stills.split(',').length); }
  else {
    const t0 = Date.now(), SEC = 4, dir = path.join(OUT, 'pieces-' + form), name = (k) => path.join(dir, String(k).padStart(2, '0') + '.mp4'), all = Array.from({ length: Math.ceil(DUR / SEC) }, (_, k) => k); fs.mkdirSync(dir, { recursive: true });
    const queue = all.filter((k) => (k * SEC < to && (k + 1) * SEC > from) || !fs.existsSync(name(k))), files = all.map(name); let n = 0;
    await Promise.all(Array.from({ length: Math.min(parts, queue.length) }, async (_, first) => { const p = await open(); if (!first) fs.writeFileSync(path.join(OUT, `button-${form}.json`), JSON.stringify(await p.evaluate(() => film.button()))); /* web.mjs puts a real link there */ while (queue.length) {
      const k = queue.shift(), f0 = k * SEC * FPS, f1 = Math.min(Math.round(DUR * FPS), f0 + SEC * FPS), file = name(k) + '.tmp.mp4'; n += f1 - f0;
      const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', crf, '-g', '60', '-pix_fmt', 'yuv420p', '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-an', file], { stdio: ['pipe', 'inherit', 'inherit'] });
      for (let f = f0; f < f1; f++) { const buf = Buffer.from(await p.evaluate((t) => film.shot(t), f / FPS), 'base64'); if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r)); }
      ff.stdin.end(); const code = await new Promise((r) => ff.on('close', r)); if (code) throw new Error('ffmpeg stopped with ' + code); fs.renameSync(file, name(k));
    } await p.close(); }));
    const list = path.join(OUT, `parts-${form}.txt`), out = path.join(OUT, `${form}.mp4`); fs.writeFileSync(list, files.map((f) => `file '${f.replaceAll('\\', '/')}'`).join('\n'));
    const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-i', path.join(OUT, 'score.wav'), '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-t', String(DUR), '-movflags', '+faststart', out], { encoding: 'utf8' }); if (r.stderr) console.log(r.stderr);
    fs.rmSync(list); console.log(`${form}: ${n} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s, ${(fs.statSync(out).size / 1e6).toFixed(1)} MB`);
  }
} finally { await browser.close(); }
