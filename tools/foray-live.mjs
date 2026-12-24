/*
 * FORAY the way a visitor has it: a browser that has never seen the page, real time, real scrolling.
 *   node tools/foray-live.mjs boot              time to the first picture, what loads when, every freeze while the rest is built
 *   node tools/foray-live.mjs fast              wheel through all seven places as fast as the page allows; lists every hitch
 *   node tools/foray-live.mjs glide --secs 30   touch nothing; where the flight has got to every second
 *   node tools/foray-live.mjs speed             stand still in every place: frames per second, resolution, graphics time
 *   node tools/foray-live.mjs feel              a visitor's hands: autopilot, wheel, settling, keys, the rail, the loop, sound
 *   node tools/foray-live.mjs contrast          every word on the page against the picture behind it, all the way through the flight (also --phone)
 *   node tools/foray-live.mjs js file.js        run a script in the page and print what it returns (--q "?cap&clean" for the virtual clock)
 *   node tools/foray-live.mjs boot,contrast,speed   several of them in one browser, always in the order of this list
 *   node tools/foray-live.mjs boot --why        the same, with what the page was doing during each freeze (also works with fast)
 *   --films  the filmed flight, which the room opens with. Without it the computed one is tested (?live)
 *   --igpu  the slow graphics chip    --phone    --calm    --gpums  time of the graphics chip at full resolution
 */
import puppeteer from 'puppeteer-core'; import sharp from 'sharp';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const argv = process.argv.slice(2), has = (k) => argv.includes('--' + k), opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; }, mode = argv[0] || 'boot', films = has('films'), does = (m) => mode.split(',').includes(m);
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true }); let lock; const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const both = has('alone'), held = [];
while (!lock) { for (const slot of ['a', 'b']) { const f = path.join(LOCKS, slot); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); held.push(f); if (!both || held.length === 2) { lock = f; break; } } catch { const pid = Number(fs.existsSync(f) && fs.readFileSync(f, 'utf8')); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } } if (!lock) { if (both && held.length === 1) { /* never keep one while waiting for the other */ } await new Promise((r) => setTimeout(r, 250)); } }
process.on('exit', () => held.forEach((f) => fs.rmSync(f, { force: true })));
setTimeout(() => { console.log('took too long, stopped'); process.exit(1); }, Number(opt('limit', 150)) * 1000).unref();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ timeout: 120000, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 120000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', '--disable-gpu-shader-disk-cache', '--autoplay-policy=no-user-gesture-required', has('igpu') ? '--force_low_power_gpu' : '--force_high_performance_gpu'] });
try {
  const warm = await browser.newPage(); await warm.goto('about:blank'); await warm.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); g.clear(16384); g.finish(); }); await warm.close();
  const page = await browser.newPage(); await page.setViewport(has('phone') ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: Number(opt('w', 1440)), height: Number(opt('h', 900)) });
  page.on('console', (m) => { if (['error', 'warn', 'warning'].includes(m.type())) console.log('  console', m.type(), m.text().slice(0, 300)); }); page.on('pageerror', (e) => console.log('  page error', String(e).slice(0, 400)));
  page.on('requestfailed', (q) => console.log('  failed', q.url())); page.on('response', (q) => { if (q.status() >= 400) console.log('  status', q.status(), q.url()); });
  await page.evaluateOnNewDocument((calm) => {
    if (calm) { try { localStorage.setItem('ray.calm', 'true'); } catch { /* no store */ } }
    window.__long = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true });
    let v; Object.defineProperty(window, '__ready', { get: () => v, set: (x) => { v = x; if (x && !window.__readyAt) window.__readyAt = Math.round(performance.now()); }, configurable: true });
    window.__fr = []; let last = 0; const tick = (n) => { if (last) window.__fr.push([Math.round(n), +(n - last).toFixed(1), +(window.__foray?.S ?? -1).toFixed(3), +(window.__stage?.scale ?? 1).toFixed(2)]); last = n; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  }, has('calm'));
  const cdp = has('why') ? await page.createCDPSession() : null; if (cdp) { await cdp.send('Performance.enable'); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
  const t0 = Date.now(); await page.goto(`http://localhost:4187/rooms/foray.html${opt('q', films ? '' : '?live')}`, { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction('window.__ready === true', { timeout: 60000 }); const ready = await page.evaluate(() => window.__readyAt);
  const all = async () => { await page.waitForFunction(films ? 'window.__foray?.reel?.covers && window.__foray.reel.canvas' : 'window.__foray && window.__foray.marks.some((m) => m[0] === "all")', { timeout: 90000, polling: 50 }); };
  const freezes = async (min = 50) => (await page.evaluate(() => window.__long)).filter((l) => l[1] >= min).map((l) => `${l[0]}+${l[1]}`).join(' ');
  if (does('boot')) {
    await all(); await sleep(600); const m = await page.evaluate(() => ({ marks: window.__foray.marks, gpu: window.__foray.gpu, lite: window.__foray.lite, S: window.__foray.S, paint: performance.getEntriesByName('first-contentful-paint')[0]?.startTime | 0, w: performance.getEntriesByType('resource').reduce((s, r) => s + (r.transferSize || 0), 0) }));
    console.log(`${m.gpu} lite=${m.lite}\nwords ${m.paint} ms, ready ${ready} ms, everything built ${m.marks.at(-1)[1]} ms after the start, S now ${m.S.toFixed(2)}, ${Math.round(m.w / 1024)} KB over the wire`);
    console.log('marks', m.marks.map((x) => x.join(' ')).join(' | ')); const ov = await page.evaluate(() => window.__foray.ovens || []); if (ov.length) console.log('shaders (when, how long):', ov.map((o) => `${o[0]} ${o[1]}+${o[2]}`).join(' | ')); console.log('freezes over 50 ms (start+length):', await freezes()); const fr = await page.evaluate((r) => window.__fr.filter((f) => f[0] > r), ready); console.log('slow frames after ready:', fr.filter((f) => f[1] > 40).map((f) => `${f[0]}ms ${f[1]} S${f[2]}`).join(' | ') || 'none');
  }
  if (does('fast')) {
    if (has('wait')) await all(); await page.mouse.move(720, 450); const start = await page.evaluate(() => performance.now()); const end = Date.now() + Number(opt('secs', 40)) * 1000; let S = 0;
    while (Date.now() < end) { await page.mouse.wheel({ deltaY: Number(opt('dy', 240)) }); await sleep(40); S = await page.evaluate(() => window.__foray?.S ?? 0); if (S > 7.9) break; }
    const fr = (await page.evaluate((a) => window.__fr.filter((f) => f[0] > a), start)), slow = fr.filter((f) => f[1] > 34), sum = {}; for (const f of fr) { const k = Math.floor(f[2] * 2) / 2; (sum[k] ??= [0, 0]); sum[k][0] += f[1]; sum[k][1]++; }
    console.log(`reached S ${S.toFixed(2)} after ${Math.round((fr.at(-1)[0] - start) / 100) / 10} s, ${fr.length} frames, final scale ${fr.at(-1)[3]}`); console.log('fps by place', Object.entries(sum).sort((a, b) => a[0] - b[0]).map(([k, v]) => `${k}: ${Math.round(1000 * v[1] / v[0])}`).join('  ')); console.log('hitches over 34 ms', slow.map((f) => `S${f[2]} ${f[1]}`).join(' | ') || 'none'); console.log('freezes', await freezes());
  }
  if (does('glide')) {
    const secs = Number(opt('secs', 30)); for (let i = 0; i < secs; i++) { await sleep(1000); const s = await page.evaluate(() => [window.__foray.S, window.__foray.limit, window.__stage.scale]); process.stdout.write(`${i + 1}s ${s[0].toFixed(3)}${s[1] < 8 ? ' (up to ' + s[1].toFixed(2) + ')' : ''}  `); }
    const fr = await page.evaluate((a) => window.__fr.filter((f) => f[0] > a), ready); console.log('\nslow frames', fr.filter((f) => f[1] > 34).map((f) => `${f[0]}ms S${f[2]} ${f[1]}`).join(' | ') || 'none', '\nfreezes', await freezes());
  }
  if (does('feel')) {
    await all(); await page.evaluate(() => window.__foray.lenis.scrollTo(0, { immediate: true, force: true })); const S = () => page.evaluate(() => +window.__foray.S.toFixed(3));
    const trace = async (label, secs, every = 250) => { const v = []; for (let t = 0; t < secs * 1000; t += every) { await sleep(every); v.push(await S()); } console.log(label.padEnd(26), v.join(' ')); return v; };
    await page.mouse.move(700, 400); await page.mouse.move(720, 420); await trace('nobody scrolls', 2.5); await page.mouse.wheel({ deltaY: 120 }); await trace('one notch while gliding', 1.5, 100); await sleep(5000); await trace('five seconds later', 1); await page.mouse.wheel({ deltaY: -120 }); await trace('one notch back at rest', 1.5, 100); for (let i = 0; i < 6; i++) { await page.mouse.wheel({ deltaY: 120 }); await sleep(60); } await trace('six notches', 6); for (let i = 0; i < 3; i++) { await page.mouse.wheel({ deltaY: -120 }); await sleep(60); } await trace('three back', 5);
    await page.keyboard.press('ArrowDown'); await trace('arrow down', 4); await page.keyboard.press('Space'); await sleep(500); await page.keyboard.press('Space'); await trace('space twice', 6); await page.keyboard.press('PageUp'); await trace('page up', 4);
    await page.click('.way button:nth-child(6)'); await trace('rail: reef', 7, 500); await page.keyboard.press('End'); await trace('end, then the loop', 10, 500); await page.keyboard.press('ArrowUp'); await trace('arrow up at the desk', 2);
    const b = await page.evaluate(() => { const q = [...document.querySelectorAll('button')].find((x) => /sound/i.test(x.getAttribute('aria-label') || x.textContent)); q?.click(); return q?.outerHTML.slice(0, 160); }); console.log('sound button', b); await sleep(300);
    console.log('sound', await page.evaluate(async () => { const { sound } = window.__foray, c = sound.ctx; if (!c) return 'no context'; const a = c.createAnalyser(); a.fftSize = 4096; sound.master.connect(a); const d = new Float32Array(4096), out = []; for (let i = 0; i < 9; i++) { window.__foray.hold(i === 8 ? 7.4 : i); await new Promise((r) => setTimeout(r, 1300)); let s = 0; for (let k = 0; k < 12; k++) { a.getFloatTimeDomainData(d); for (const x of d) s += x * x; await new Promise((r) => setTimeout(r, 80)); } out.push(`S${i === 8 ? 7.4 : i} ${(20 * Math.log10(Math.sqrt(s / 12 / 4096) + 1e-9)).toFixed(0)} dB`); } return `${c.state}: ${out.join('  ')}`; }));
  }
  if (does('contrast')) {
    await all(); const lum = (r, g, b) => { const f = (c) => ((c /= 255) <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4); return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); }, ratio = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05), k = has('phone') ? 2 : 1;
    const collect = () => { const out = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), seen = (e) => { let o = 1; for (let n = e; n && n.nodeType === 1; n = n.parentElement) { const s = getComputedStyle(n); if (s.display === 'none' || s.visibility === 'hidden') return 0; o *= +s.opacity; } return o; };
      while (walk.nextNode()) { const e = walk.currentNode.parentElement; if (!walk.currentNode.data.trim() || !e || e.closest('script,style,.sr,.skip,title,[aria-hidden=true],#how')) continue; const o = seen(e); if (o < .05) continue; const r = document.createRange(), s = getComputedStyle(e); r.selectNodeContents(walk.currentNode); for (const b of r.getClientRects()) if (b.width > 2 && b.top < innerHeight && b.bottom > 0) out.push({ t: walk.currentNode.data.trim().slice(0, 24), x: b.x, y: b.y, w: b.width, h: b.height, c: s.color, o, px: parseFloat(s.fontSize), b: +s.fontWeight }); }
      for (const e of document.querySelectorAll('svg.word')) { const b = e.getBoundingClientRect(); if (seen(e) > .05 && b.width > 2) out.push({ t: 'word ' + e.getAttribute('aria-label'), x: b.x, y: b.y, w: b.width, h: b.height, c: getComputedStyle(e).fill, o: seen(e), px: b.height, b: 900 }); } return out; };
    const from = Number(opt('from', 0)), to = Number(opt('to', 8)), by = Number(opt('by', .2)), worst = new Map();
    for (let S = from; S <= to + 1e-6; S += by) {
      await page.evaluate((v) => window.__foray.hold(v), S); await sleep(420); if (films) { await page.evaluate(() => window.__foray.reel.settle()); await sleep(120); } const words = await page.evaluate(collect), css = await page.addStyleTag({ content: '*,*::before,*::after{-webkit-text-fill-color:transparent!important}svg.word,svg.word *{fill:transparent!important}' }); const { data, info } = await sharp(Buffer.from(await page.screenshot({ type: 'png' }))).removeAlpha().raw().toBuffer({ resolveWithObject: true }); await css.evaluate((e) => e.remove());
      const low = []; for (const w of words) { const m = /rgba?\(([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+%?))?/.exec(w.c); if (!m) continue; const al = (m[4] === undefined ? 1 : parseFloat(m[4])) * w.o, c = [+m[1], +m[2], +m[3]], L = []; for (let j = 0; j < 9; j++) for (let i = 0; i < 40; i++) { const x = Math.round((w.x + w.w * (i + .5) / 40) * k), y = Math.round((w.y + w.h * (.15 + .7 * j / 8)) * k); if (x < 0 || y < 0 || x >= info.width || y >= info.height) continue; const q = (y * info.width + x) * 3, b = [data[q], data[q + 1], data[q + 2]]; L.push(ratio(lum(...c.map((v, n) => v * al + b[n] * (1 - al))), lum(...b))); }
        if (!L.length) continue; L.sort((a, b) => a - b); const v = L[Math.floor(L.length * .12)], need = w.px >= 24 || w.px >= 18.6 && w.b >= 700 ? 3 : 4.5; if (v < need) { low.push(`${w.t} ${v.toFixed(1)}`); } if (!worst.has(w.t) || worst.get(w.t)[0] > v) worst.set(w.t, [v, S]); }
      console.log(`S ${S.toFixed(2)}  ${low.length ? 'low: ' + low.join(', ') : 'all readable'}`);
    }
    await page.evaluate(() => window.__foray.hold(null)); console.log('faintest:', [...worst].sort((a, b) => a[1][0] - b[1][0]).slice(0, 12).map(([t, v]) => `${t} ${v[0].toFixed(1)} at S ${v[1].toFixed(2)}`).join(' | '));
  }
  if (does('js')) { await all(); console.log(await page.evaluate(`(async () => { ${fs.readFileSync(argv[1], 'utf8')} })()`)); }
  if (does('speed')) {
    await all(); const list = opt('at', '0,.3,.6,1,1.5,2,2.6,3,3.4,3.7,4,4.2,4.45,4.7,5,5.3,5.55,6,6.4,6.6,6.8,7,7.3,7.6,7.85,8').split(',').map(Number), out = [];
    if (has('gpums')) await page.evaluate(() => {
      const f = window.__foray, g = f.r.getContext(), x = g.getExtension('EXT_disjoint_timer_query_webgl2'); window.__stage.adaptive = false; window.__stage.scale = 1; window.__stage.resize(); window.__q = { x: !!x, ms: [] }; if (!x) return; const open = [], was = f.film.render.bind(f.film);
      f.film.render = (...a) => { while (open.length && g.getQueryParameter(open[0], g.QUERY_RESULT_AVAILABLE)) { const q = open.shift(); if (!g.getParameter(x.GPU_DISJOINT_EXT)) window.__q.ms.push(g.getQueryParameter(q, g.QUERY_RESULT) / 1e6); g.deleteQuery(q); } const q = g.createQuery(); g.beginQuery(x.TIME_ELAPSED_EXT, q); was(...a); g.endQuery(x.TIME_ELAPSED_EXT); open.push(q); };
    });
    for (const S of list) {
      await page.evaluate((v) => { const f = window.__foray; f.hold(v); }, S); await sleep(has('gpums') ? 500 : 900); const n = await page.evaluate(() => { if (window.__q) window.__q.ms.length = 0; return window.__fr.length; }); await sleep(Number(opt('hold', has('gpums') ? 900 : 1600)));
      const r = await page.evaluate((k) => { const fr = window.__fr.slice(k), ms = fr.reduce((s, f) => s + f[1], 0) / fr.length, q = window.__q?.ms.slice().sort((a, b) => a - b); return { ms, worst: Math.max(...fr.map((f) => f[1])), scale: window.__stage.scale, size: [window.__stage.canvas.width, window.__stage.canvas.height], gpu: q?.length ? q[q.length >> 1] : null }; }, n);
      out.push(`S ${S.toFixed(2)}  ${(1000 / r.ms).toFixed(0).padStart(3)} fps  worst ${String(Math.round(r.worst)).padStart(3)} ms  scale ${r.scale.toFixed(2)} ${r.size.join('x')}${r.gpu ? `  graphics ${r.gpu.toFixed(1)} ms` : ''}`);
    }
    console.log(await page.evaluate(() => window.__foray.gpu + ' lite=' + window.__foray.lite)); console.log(out.join('\n'));
  }
  if (cdp) {
    const { profile } = await cdp.send('Profiler.stop'), { metrics } = await cdp.send('Performance.getMetrics'), nav = metrics.find((m) => m.name === 'NavigationStart').value * 1e6, by = new Map(profile.nodes.map((n) => [n.id, n])); for (const n of profile.nodes) for (const c of n.children || []) by.get(c).up = n;
    const name = (n) => { const f = n.callFrame; return (f.functionName || '(' + (f.url.split('/').pop() || 'anonymous') + ')') + (f.lineNumber > 0 ? ':' + (f.lineNumber + 1) + ':' + f.columnNumber : ''); }, longs = (await page.evaluate(() => window.__long)).filter((l) => l[1] >= Number(opt('min', 90)));
    let at = profile.startTime; const rows = longs.map(() => new Map()); profile.samples.forEach((id, i) => { at += profile.timeDeltas[i]; const ms = (at - nav) / 1000, k = longs.findIndex((l) => ms >= l[0] && ms <= l[0] + l[1]); if (k < 0) return; let n = by.get(id); const line = []; for (let u = n; u && line.length < 7; u = u.up) if (!/^\(root|^\(program/.test(name(u))) line.push(name(u)); const key = line.join(' < ') || name(n); rows[k].set(key, (rows[k].get(key) || 0) + profile.timeDeltas[i] / 1000); });
    longs.forEach((l, i) => { console.log(`\nfreeze ${l[0]}+${l[1]}`); for (const [k, v] of [...rows[i]].sort((a, b) => b[1] - a[1]).slice(0, Number(opt('top', 6)))) console.log('   ' + v.toFixed(0).padStart(4) + ' ms  ' + k); });
  }
  if (has('shot')) { const f = path.join(os.tmpdir(), 'ray32-shots', `foray-live-${opt('shot', 'x')}.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 88 }); console.log(f); }
  void t0;
} finally { await browser.close(); }
