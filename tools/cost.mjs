/*
 * What does a picture cost the graphics card? The frame rate depends on whatever else the computer is doing, the time the card needs for
 * one picture hardly does, if you only count the undisturbed ones. Two versions are measured in turns.
 *   node tools/cost.mjs portray fray home                     the source (4187) against the packed site (4188): build only afterwards
 *   node tools/cost.mjs all --part 1/2 --phone                half of the rooms, as a phone     --igpu  on the Intel chip     --turns 3
 *   --a http://localhost:4188/  --b https://…                 any two addresses
 */
import puppeteer from 'puppeteer-core'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const argv = process.argv.slice(2), has = (k) => argv.includes('--' + k), opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; }, nap = (s) => new Promise((r) => setTimeout(r, s * 1000));
const words = argv.filter((a, i) => !a.startsWith('--') && !['--part', '--a', '--b', '--turns'].includes(argv[i - 1])), every = Object.keys(JSON.parse(fs.readFileSync('src/first.json', 'utf8'))).filter((n) => n !== 'home');
let todo = words.includes('all') || !words.length ? ['home', ...every] : words; const [k, of] = opt('part', '1/1').split('/').map(Number); todo = todo.filter((_, i) => i % of === k - 1);
const A = opt('a', 'http://localhost:4188/'), Z = opt('b', 'http://localhost:4187/'), phone = has('phone'), turns = Number(opt('turns', 2));

/* the same two places for browsers that the other tools use */
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true }); let lock; const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
while (!lock) { for (const s of ['a', 'b']) { const f = path.join(LOCKS, s); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { try { const pid = Number(fs.readFileSync(f, 'utf8')); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } catch { /* its owner is just letting go of it */ } } } if (!lock) await nap(.25); }
process.on('exit', () => fs.rmSync(lock, { force: true }));

/* one stopwatch per picture, on the card itself */
function watch() {
  window.__gpu = []; const G = WebGL2RenderingContext.prototype, real = window.requestAnimationFrame, seen = new Map(), open = new Set(); let inside = 0;
  const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { const g = get.call(this, t, ...a); if (g && t === 'webgl2' && !seen.has(g)) { const x = g.getExtension('EXT_disjoint_timer_query_webgl2'); seen.set(g, { x, wait: [] }); } return g; };
  const begin = (g) => { const s = seen.get(g); if (!s?.x || open.has(g) || !inside) return; s.q = g.createQuery(); g.beginQuery(s.x.TIME_ELAPSED_EXT, s.q); open.add(g); };
  for (const f of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'clear', 'blitFramebuffer']) { const o = G[f]; G[f] = function (...a) { begin(this); return o.apply(this, a); }; }
  window.requestAnimationFrame = (fn) => real((t) => { inside++; try { fn(t); } finally { inside--; if (!inside) for (const g of open) { const s = seen.get(g); try { g.endQuery(s.x.TIME_ELAPSED_EXT); s.wait.push(s.q); } catch { /* the page asks a question of its own */ } open.delete(g); } for (const [g, s] of seen) while (s.wait.length && g.getQueryParameter(s.wait[0], g.QUERY_RESULT_AVAILABLE)) { const q = s.wait.shift(); if (!g.getParameter(s.x.GPU_DISJOINT_EXT)) window.__gpu.push([performance.now(), g.getQueryParameter(q, g.QUERY_RESULT) / 1e6]); g.deleteQuery(q); } } });
}
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 60000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', has('igpu') ? '--force_low_power_gpu' : '--force_high_performance_gpu', '--autoplay-policy=no-user-gesture-required'] });
async function once(base, id) {
  const mine = await browser.createBrowserContext(), page = await mine.newPage(), W = phone ? 390 : 1440, H = phone ? 664 : 900;
  try {
    await page.setViewport({ width: W, height: H, deviceScaleFactor: phone ? 3 : 1, isMobile: phone, hasTouch: phone }); await page.evaluateOnNewDocument(watch); await page.goto(base + (id === 'home' ? 'index.html' : `rooms/${id}.html`), { waitUntil: 'load', timeout: 40000 }); await page.waitForFunction(() => document.body.classList.contains('lit') || window.__ready, { timeout: 30000 }); await nap(1.2);
    const part = async (s) => { const from = await page.evaluate(() => performance.now()); await nap(s); return page.evaluate((from) => window.__gpu.filter((g) => g[0] > from).map((g) => g[1]), from); }, m = page.mouse;
    const still = await part(1.4); await m.move(W * .5, H * .45); await m.down(); const busy = part(1.6); for (let i = 0; i < 24; i++) { await m.move(W * (.5 + .22 * Math.sin(i * .5)), H * (.42 + .12 * Math.cos(i * .37))); await nap(.04); } await m.up(); const moved = await busy, size = await page.evaluate(() => { const s = window.__stage; return s ? Math.round(s.canvas.width * s.canvas.height / 1e4) / 100 : 0; });
    const low = (l) => l.length ? l.toSorted((a, b) => a - b)[Math.floor(l.length * .25)] : NaN; return { still: low(still), moved: low(moved), size };
  } finally { await mine.close().catch(() => {}); }
}
const best = (l) => Math.min(...l.filter(Number.isFinite)); let slower = 0;
for (const id of todo) {
  const r = { a: [], b: [] }; for (let i = 0; i < turns; i++) for (const s of i % 2 ? ['b', 'a'] : ['a', 'b']) try { r[s].push(await once(s === 'a' ? A : Z, id)); } catch (e) { console.log(`   ${id}: ${e.message.split('\n')[0]}`); }
  const f = (s, w) => best(r[s].map((x) => x[w])), line = ['still', 'moved'].map((w) => { const a = f('a', w), b = f('b', w); return { a, b, w, more: b / a }; }), bad = line.some((l) => l.more > 1.25 && l.b - l.a > .5); if (bad) slower++;
  console.log(`${bad ? 'x ' : 'ok'} ${id.padEnd(13)} ${line.map((l) => `${l.w} ${l.a.toFixed(1)} > ${l.b.toFixed(1)} ms`).join('   ')}   (${r.a[0]?.size} and ${r.b[0]?.size} million dots)`);
}
await browser.close().catch(() => {}); console.log(slower ? `${slower} of ${todo.length} cost more than before` : `${todo.length} pages, none costs more than before`); process.exit(slower ? 1 : 0);
