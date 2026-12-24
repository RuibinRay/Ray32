/*
 * What a room does before its first picture, in a browser that has never seen it.
 *   node tools/boot.mjs x-ray stray           seconds until ready, the longest freeze, and what the time went into
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const ids = process.argv.slice(2).filter((a) => !a.startsWith('--')), port = process.argv.includes('--dist') ? 4188 : 4187;
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true }); let lock; const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
while (!lock) { for (const slot of ['a', 'b']) { const f = path.join(LOCKS, slot); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { try { const pid = Number(fs.readFileSync(f, 'utf8')); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } catch { /* its owner is just letting go of it */ } } } if (!lock) await new Promise((r) => setTimeout(r, 250)); }
process.on('exit', () => fs.rmSync(lock, { force: true }));
for (const id of ids) {
  const browser = await puppeteer.launch({ timeout: 120000, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 90000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', process.argv.includes('--igpu') ? '--force_low_power_gpu' : '--force_high_performance_gpu'] });
  /* wake the graphics chip first, so that starting the browser is not counted */
  const warm = await browser.newPage(); await warm.goto('about:blank'); await warm.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); g.clear(16384); g.finish(); }); await warm.close();
  const page = await browser.newPage(); await page.setViewport({ width: 1440, height: 900 }); const cdp = await page.createCDPSession(); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 }); await cdp.send('Profiler.start');
  await page.evaluateOnNewDocument(() => { window.__long = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); let v, at; Object.defineProperty(window, '__ready', { get: () => v, set: (x) => { v = x; if (x) { at = performance.now(); window.__readyAt = Math.round(at); } }, configurable: true }); });
  const url = `http://localhost:${port}/${id === 'home' ? 'index.html' : `rooms/${id}.html`}`; await page.goto(url, { waitUntil: 'load', timeout: 90000 }); await page.waitForFunction('window.__ready !== false', { timeout: 60000 }).catch(() => {}); await new Promise((r) => setTimeout(r, 900));
  const r = await page.evaluate(() => ({ ready: window.__readyAt, long: window.__long, paint: performance.getEntriesByName('first-contentful-paint')[0]?.startTime | 0 })), { profile } = await cdp.send('Profiler.stop');
  const self = new Map(), dt = profile.timeDeltas; const node = new Map(profile.nodes.map((n) => [n.id, n])); profile.samples.forEach((s, i) => { const n = node.get(s), k = n.callFrame.functionName || '(anonymous)', w = /^\((idle|root)\)/.test(k) ? null : `${k} ${n.callFrame.url.split('/').pop().slice(0, 18)}`; if (w) self.set(w, (self.get(w) || 0) + dt[i] / 1000); });
  const top = [...self].sort((a, b) => b[1] - a[1]).slice(0, 9).map(([k, v]) => `${k.trim()} ${Math.round(v)}`);
  console.log(`${id}: words at ${r.paint} ms, ready at ${r.ready ?? '?'} ms, longest freeze ${Math.max(0, ...r.long.map((l) => l[1]))} ms, freezes over 200 ms: ${r.long.filter((l) => l[1] > 200).map((l) => l.join('+')).join(' ')}\n   ${top.join(' | ')}`); await browser.close();
}
