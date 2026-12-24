/*
 * Which shader keeps a first visitor waiting? Opens a room with an empty shader cache and times every program from link to done.
 *   node tools/brew.mjs rayleigh stingray [--phone] [--dist]
 */
import puppeteer from 'puppeteer-core'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const argv = process.argv.slice(2), has = (k) => argv.includes('--' + k), ids = argv.filter((a) => !a.startsWith('--'));
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true }); const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } }; let lock;
while (!lock) { for (const s of ['a', 'b']) { const f = path.join(LOCKS, s); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { try { const pid = Number(fs.readFileSync(f, 'utf8')); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } catch { /* its owner is just letting go of it */ } } } if (!lock) await new Promise((r) => setTimeout(r, 250)); }
process.on('exit', () => fs.rmSync(lock, { force: true }));
for (const id of ids) {
  const b = await puppeteer.launch({ timeout: 120000, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu', '--disable-gpu-shader-disk-cache'] });
  const p = await b.newPage(); await p.setViewport(has('phone') ? { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: 1536, height: 826, deviceScaleFactor: 1.25 });
  await p.evaluateOnNewDocument(() => {
    const L = window.__brew = []; let first = 0; const G = WebGL2RenderingContext.prototype, src = G.shaderSource, att = G.attachShader, link = G.linkProgram, S = new Map(), A = new Map(), open = new Set();
    G.shaderSource = function (s, t) { S.set(s, t); return src.call(this, s, t); }; G.attachShader = function (p, s) { A.set(p, [...(A.get(p) || []), S.get(s) || '']); return att.call(this, p, s); };
    G.linkProgram = function (q) { const r = link.call(this, q), x = this.getExtension('KHR_parallel_shader_compile'), t = (A.get(q) || []).sort((m, n) => n.length - m.length)[0], e = { at: performance.now(), done: 0, chars: t.length, head: t.replace(/#version[^\n]*|precision[^;]*;|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '').replace(/\s+/g, ' ').trim().slice(0, 150), loops: (t.match(/for\s*\(/g) || []).length }; L.push(e); open.add([this, q, x, e]); return r; };
    const look = () => { for (const o of open) { const [g, q, x, e] = o; if (!x || g.getProgramParameter(q, x.COMPLETION_STATUS_KHR)) { e.done = performance.now(); open.delete(o); } } setTimeout(look, 8); }; look();
    let st; Object.defineProperty(window, '__stage', { get: () => st, set(v) { st = v; const tick = v._tick.bind(v); v._tick = (dt) => { first ||= performance.now(); window.__firstAt = first; return tick(dt); }; } });
  });
  await p.goto(`http://localhost:${has('dist') ? 4188 : 4187}/${id === 'home' ? 'index.html' : `rooms/${id}.html`}`, { waitUntil: 'load', timeout: 45000 }).catch(() => {});
  for (let i = 0; i < 240; i++) { await new Promise((r) => setTimeout(r, 150)); if (await p.evaluate(() => window.__firstAt && window.__brew.every((e) => e.done))) break; } await new Promise((r) => setTimeout(r, 600));
  const { L, at } = await p.evaluate(() => ({ L: window.__brew, at: window.__firstAt })); console.log(`${id}: first picture after ${(at / 1000).toFixed(1)} s, ${L.length} programs`);
  for (const e of L.sort((m, n) => (n.done - n.at) - (m.done - m.at)).slice(0, 8)) console.log(`   ${((e.done - e.at) / 1000).toFixed(2).padStart(6)} s  from ${(e.at / 1000).toFixed(1)}  ${String(e.chars).padStart(6)} characters, ${e.loops} loops  ${e.head}`); await b.close();
}
process.exit(0);
