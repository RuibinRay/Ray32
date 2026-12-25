/*
 * A phone in Low Power Mode draws 30 pictures a second, however little there is to do. Does a room take that for a card that cannot keep up,
 * and make its picture coarser for nothing? And does it still do so when the card really cannot?
 *   node tools/pace.mjs all --part 1/3 [--phone] [--port 4188]        the resolution has to stay at 30 pictures a second
 *   node tools/pace.mjs all --late 3                                  the phone starts to save power 3 s after the room has come up
 *   node tools/pace.mjs pray tray --load 40                           something else keeps the card busy, 40 ms for every picture: it has to go down
 *   node tools/pace.mjs all --igpu --show                             on the slow graphics chip, without a limit: how coarse does it get, how fast is it then
 *   --hz 30   --sec 8   --size 2560x1300   --alone  one page at a time: three at once share one card   --show
 */
import puppeteer from 'puppeteer-core'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { ROOMS } from '../src/data.js';
const argv = process.argv.slice(2), has = (k) => argv.includes('--' + k), opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; }, nap = (ms) => new Promise((r) => setTimeout(r, ms));
const base = opt('base', `http://localhost:${opt('port', 4187)}/`), phone = has('phone'), igpu = has('igpu'), load = Number(opt('load', 0)), hz = Number(opt('hz', load || igpu ? 0 : 30)), size = opt('size', '1440x900').split('x').map(Number), late = Number(opt('late', 0)), sec = Number(opt('sec', late ? 14 : 8)), [k, n] = opt('part', '1/1').split('/').map(Number);
const took = new Set(['part', 'port', 'base', 'load', 'hz', 'sec', 'size', 'late'].flatMap((q) => { const i = argv.indexOf('--' + q); return i < 0 ? [] : [i, i + 1]; })), named = argv.filter((a, i) => !took.has(i) && !a.startsWith('--') && a !== 'all'), list = (named.length ? named : ['home', ...ROOMS.map((r) => r.id)]).filter((_, i) => i % n === k - 1);

/* the same two places for browsers that the other tools use */
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true }); let lock; const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
while (!lock) { for (const s of ['a', 'b']) { const f = path.join(LOCKS, s); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { try { const pid = Number(fs.readFileSync(f, 'utf8')); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } catch { /* its owner is just letting go of it */ } } } if (!lock) await nap(250); }
process.on('exit', () => fs.rmSync(lock, { force: true }));

/** the browser hands out pictures on a fixed beat */
const beat = (hz, late) => {
  const raf = window.requestAnimationFrame.bind(window); let q = new Map(), id = 0, next = 0, on = false, lit = 0; const gap = 1000 / hz;
  const step = (t) => { if (late && !lit && document.body?.classList.contains('lit')) lit = t; const free = late && !(lit && t > lit + late * 1000); if (free || t >= next - 1.5) { next = free ? 0 : Math.max(next + gap, t + gap - 7); const now = q; q = new Map(); for (const f of now.values()) f(t); } if (q.size) raf(step); else on = false; };
  window.requestAnimationFrame = (f) => { q.set(++id, f); if (!on) { on = true; raf(step); } return id; }; window.cancelAnimationFrame = (i) => { q.delete(i); };
};
/** another canvas on the same card, with so much to do that a picture takes about `ms` */
const burden = (ms) => {
  const go = () => {
    const c = document.createElement('canvas'); c.width = c.height = 1024; c.style.cssText = 'position:fixed;left:0;top:0;width:12px;height:12px;z-index:9999'; document.body.append(c); const gl = c.getContext('webgl2'); if (!gl) return; const s = (t, x) => { const o = gl.createShader(t); gl.shaderSource(o, x); gl.compileShader(o); return o; }, p = gl.createProgram();
    gl.attachShader(p, s(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }')); gl.attachShader(p, s(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float; uniform int n; out vec4 o; void main(){ float a = gl_FragCoord.x * .01; for (int i = 0; i < n; i++) a = sin(a * 1.7 + float(i)) + cos(a); o = vec4(a); }')); gl.linkProgram(p); gl.useProgram(p);
    const u = gl.getUniformLocation(p, 'n'); let steps = 400; window.__burden = 0; const px = new Uint8Array(4);
    const once = (m) => { gl.uniform1i(u, m); const t = performance.now(); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
    once(steps); once(steps); for (let i = 0; i < 5; i++) { const t = Math.min(once(steps), once(steps)); steps = Math.max(50, Math.min(60000, Math.round(steps * Math.max(.2, Math.min(5, ms / Math.max(t, .3)))))); } window.__burden = once(steps);
    const loop = () => { requestAnimationFrame(loop); gl.uniform1i(u, steps); gl.drawArrays(gl.TRIANGLES, 0, 3); }; loop();
  };
  const see = () => { if (document.body?.classList.contains('lit')) go(); else setTimeout(see, 100); }; see();
};
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 90000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', igpu ? '--force_low_power_gpu' : '--force_high_performance_gpu'] }); let bad = 0, none = 0;
const one = async (id) => {
  const ctx = await browser.createBrowserContext(), p = await ctx.newPage(), faults = []; p.on('pageerror', (e) => faults.push('ERROR ' + e.message.slice(0, 100)));
  try {
    await p.setViewport(phone ? { width: 390, height: 664, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { width: size[0], height: size[1] }); if (hz) await p.evaluateOnNewDocument(beat, hz, late); if (load) await p.evaluateOnNewDocument(burden, load);
    await p.goto(base + (id === 'home' ? 'index.html' : `rooms/${id}.html`), { waitUntil: 'load', timeout: 60000 }); await p.waitForFunction('document.body.classList.contains("lit")', { timeout: 60000 });
    const seen = []; for (let i = 0; i < sec; i++) { await nap(1000); seen.push(await p.evaluate(() => (window.__stage ? [+window.__stage.scale.toFixed(2), Math.round(window.__stage._ms), window.__stage._took, Math.round(window.__stage._beat)] : null))); }
    if (!seen.at(-1)) { none++; if (has('show')) console.log(`-  ${id}: no resolution of its own`); return; }
    const least = Math.min(...seen.map((s) => s[0])), end = seen.at(-1)[0]; if (load ? least > .9 : hz && end < .99) faults.push(load ? 'does not get any easier for the card' : `the picture gets coarser for nothing, down to ${Math.round(least * 100)} %`);
    if (faults.length) bad++; if (faults.length || has('show')) console.log(`${faults.length ? 'X ' : 'ok'} ${id}: ${seen.map(([s, m]) => `${Math.round(s * 100)}%`).join(' ')} (${seen.at(-1)[1]} ms a picture, own beat ${seen.at(-1)[3] || '?'}${seen.at(-1)[2] ? `, ${Math.round(seen.at(-1)[2])} of them to draw it` : ''}${load ? `, burden ${Math.round(await p.evaluate(() => window.__burden))} ms` : ''})${faults.length ? '\n     ' + faults.join('\n     ') : ''}`);
  } catch (e) { bad++; console.log(`X  ${id}: could not finish: ${e.message.slice(0, 120)}`); } finally { await ctx.close().catch(() => {}); }
};
const side = load || igpu || has('alone') ? 1 : 3; for (let i = 0; i < list.length; i += side) await Promise.all(list.slice(i, i + side).map(one));
await browser.close().catch(() => {}); console.log(`${list.length - bad} of ${list.length} right${none ? ` (${none} without a canvas that changes its resolution)` : ''}`); process.exit(bad ? 1 : 0);
