/*
 * The same page twice, once here and once as another machine shows it, frame by frame on the clock of the films. Both have to look alike.
 *   node tools/same.mjs chip [home] [room ...] --sheet x.jpg
 *     chip   another graphics chip. What is the root of a negative number, or the direction of nothing? The language leaves that open:
 *            one chip says 0, the next one "not a number", and a glow makes a black box of a single such pixel. Here every open question
 *            is answered with "not a number", and whatever leaves a shader as one is painted glaring pink
 *     half   textures and whole numbers as coarse as a phone makes them when a shader does not ask for more
 *     android  a cheap Android phone: it cannot draw into 32-bit textures nor smooth them, and has less room for everything
 *     dark   a browser that makes light pages dark by itself, as Chrome and Samsung's browser do on Android when they are told to
 *     contrast  Windows with a contrast theme switched on: it repaints every page in black, white and yellow, but not the pictures in it
 *     fast   a screen with 120 pictures a second, as new phones, MacBooks and gaming laptops have it: everything has to move at the same speed
 *     slow   30 pictures a second, all an iPhone in Low Power Mode allows. What swings or splashes may land a little differently in both
 *     self   the very same machine twice: what differs here differs by itself (weather, smoke, a hand that arrives a moment later)
 *   --against http://localhost:4188/  with self: the second time from another place, for example the packed site from before a change
 *   --part 1/2   half of the pages, two at a time are fine       --phone   a phone instead of a small desktop window
 *   --quiet  with chip: no pink, but what a visitor would see     --base https://...  a published site
 *   --port 4188  the packed site        --strict  with chip: no min, max or clamp saves the day either (slow)      --all  every page on the sheet
 */
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { ROOMS } from '../src/data.js';
import { cheap } from './cheap.mjs';

const args = process.argv.slice(2), take = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args.splice(i, 2)[1]; }, flag = (k) => { const i = args.indexOf(k); if (i >= 0) args.splice(i, 1); return i >= 0; };
const mode = args.shift(), base = take('--base', `http://localhost:${take('--port', '4187')}/`), [part, of] = take('--part', '1/1').split('/').map(Number), sheet = take('--sheet', null), against = take('--against', null), phone = flag('--phone'), strict = flag('--strict'), quiet = flag('--quiet'), every = flag('--all');
const all = ['home', ...ROOMS.map((r) => r.id)], ids = (args.length ? args : all).filter((_, i) => i % of === part - 1), W = phone ? 390 : 960, H = phone ? 664 : 600;
if (!['chip', 'half', 'android', 'dark', 'contrast', 'fast', 'slow', 'self'].includes(mode) || ids.some((id) => !all.includes(id))) { console.log('node tools/same.mjs chip|half|android|dark|contrast|fast|slow|self [home] [room ...]'); process.exit(2); }
const nap = (s) => new Promise((r) => setTimeout(r, s * 1000));

const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true }); let lock;
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
while (!lock) { for (const slot of ['a', 'b']) { const f = path.join(LOCKS, slot); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { try { const p = Number(fs.readFileSync(f, 'utf8')); if (p && !alive(p)) fs.rmSync(f, { force: true }); } catch { /* its owner is just letting go of it */ } } } if (!lock) await nap(.25); }
process.on('exit', () => fs.rmSync(lock, { force: true }));

/** chance is the same on both sides, and no film runs: that one has a clock of its own */
function fixed() { const G = WebGL2RenderingContext.prototype, bind = G.bindFramebuffer, off = new WeakSet(); window.__painted = 0; G.bindFramebuffer = function (t, f) { if (t !== this.READ_FRAMEBUFFER) f ? off.add(this) : off.delete(this); return bind.call(this, t, f); }; for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'blitFramebuffer']) { const f = G[k]; G[k] = function (...a) { if (!off.has(this) && this.canvas.isConnected) window.__painted++; return f.apply(this, a); }; } const D = CanvasRenderingContext2D.prototype; for (const k of ['fillRect', 'drawImage', 'fill', 'stroke', 'putImageData']) { const f = D[k]; D[k] = function (...a) { if (this.canvas.isConnected) window.__painted++; return f.apply(this, a); }; }
  HTMLMediaElement.prototype.play = () => Promise.resolve(); let s = 20261224; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** rewrites every shader before the page's own hand gets to it; runs in the page */
function chip(strict, quiet) {
  const V = ['float', 'vec2', 'vec3', 'vec4'], each = (v, f) => `highp ${v}(` + 'xyzw'.slice(0, +v[3]).split('').map(f).join(',') + ')', NAN = 'uintBitsToFloat(0x7fc00000u)', names = []; let lib = 'bool Q_no(highp float x){ return (floatBitsToUint(x) & 0x7fffffffu) > 0x7f800000u; }\n';
  const add = (name, args, scalar) => { names.push(name); for (const v of V) lib += `highp ${v} Q_${name}(${args.map((a) => `highp ${v} ${a}`).join(',')}){ return ${v === 'float' ? scalar : each(v, (c) => `Q_${name}(${args.map((a) => a + '.' + c).join(',')})`).slice(6)}; }\n`; };
  for (const [name, bad] of [['sqrt', 'x < 0.'], ['inversesqrt', 'x <= 0.'], ['log', 'x < 0.'], ['log2', 'x < 0.'], ['asin', 'abs(x) > 1.'], ['acos', 'abs(x) > 1.'], ['acosh', 'x < 1.'], ['atanh', 'abs(x) >= 1.']]) add(name, ['x'], `${bad} ? ${NAN} : ${name}(x)`);
  add('pow', ['x', 'y'], `x < 0. || (x == 0. && y <= 0.) ? ${NAN} : pow(x, y)`); add('atan', ['y', 'x'], `x == 0. && y == 0. ? ${NAN} : atan(y, x)`); for (const v of V) lib += `highp ${v} Q_atan(highp ${v} x){ return atan(x); }\n`;
  if (strict) { for (const m of ['min', 'max']) { add(m, ['a', 'b'], `Q_no(a) || Q_no(b) ? ${NAN} : ${m}(a, b)`); for (const v of V.slice(1)) lib += `highp ${v} Q_${m}(highp ${v} a, highp float b){ return Q_${m}(a, ${v}(b)); }\n`; lib += `highp int Q_${m}(highp int a, highp int b){ return ${m}(a, b); }\nhighp uint Q_${m}(highp uint a, highp uint b){ return ${m}(a, b); }\n` + [2, 3, 4].map((n) => `highp ivec${n} Q_${m}(highp ivec${n} a, highp ivec${n} b){ return ${m}(a, b); }\nhighp ivec${n} Q_${m}(highp ivec${n} a, highp int b){ return ${m}(a, b); }\n`).join(''); }
    add('clamp', ['x', 'a', 'b'], `Q_no(x) ? ${NAN} : clamp(x, a, b)`); for (const v of V.slice(1)) lib += `highp ${v} Q_clamp(highp ${v} x, highp float a, highp float b){ return Q_clamp(x, ${v}(a), ${v}(b)); }\n`; lib += 'highp int Q_clamp(highp int x, highp int a, highp int b){ return clamp(x, a, b); }\n' + [2, 3, 4].map((n) => `highp ivec${n} Q_clamp(highp ivec${n} x, highp ivec${n} a, highp ivec${n} b){ return clamp(x, a, b); }\nhighp ivec${n} Q_clamp(highp ivec${n} x, highp int a, highp int b){ return clamp(x, a, b); }\n`).join(''); }
  const call = new RegExp(`\\bconst\\b[^;(){}]*=[^;]*;|\\b(${names.join('|')})\\s*\\(`, 'g'), P = WebGL2RenderingContext.prototype, real = P.shaderSource, off = window.__off = new Set(), kinds = window.__kinds = new Map();
  P.shaderSource = function (shader, src) {
    const frag = this.getShaderParameter(shader, this.SHADER_TYPE) === this.FRAGMENT_SHADER, key = [...src].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7) >>> 0; kinds.set(key, src); window.__skip ??= [];
    if (!/^\s*#version 300 es/.test(src) || (window.__only !== undefined ? !window.__only.includes(key) : window.__skip.includes(key))) return real.call(this, shader, src);
    let s = (quiet ? src : src.replace(/(highp float ray_ok\(highp float x\)\{)[^}]*\}/, '$1 return x; }')).replace(call, (m, name) => (name ? `Q_${name}(` : m)); const heads = [...s.matchAll(/^[ \t]*#[ \t]*(version|extension)\b.*$/gm)].pop(), at = heads.index + heads[0].length + 1;
    if (quiet) { real.call(this, shader, s.slice(0, at) + lib + s.slice(at)); this.compileShader(shader); if (!this.getShaderParameter(shader, this.COMPILE_STATUS) && !this.isContextLost()) { off.add((this.getShaderInfoLog(shader) || '').split('\n')[0]); real.call(this, shader, src); } return; }
    const outs = frag ? [...s.matchAll(/\bout\s+(?:highp\s+|mediump\s+|lowp\s+)?(float|vec[234])\s+(\w+)\s*;/g)].map((m) => [m[1], m[2]]) : [], loud = { float: '1e3', vec2: 'vec2(1e3)', vec3: 'vec3(1e3,0,1e3)', vec4: 'vec4(1e3,0,1e3,1)' }, any = (v, n) => (v === 'float' ? `Q_no(${n})` : 'xyzw'.slice(0, +v[3]).split('').map((c) => `Q_no(${n}.${c})`).join('||'));
    let last = /#[ \t]*define[ \t]+main\b/.test(s) ? [...s.matchAll(/\bvoid\s+main\s*\(/g)].length - 1 : 0;        // CATHODE RAY: what a visitor types is called main as well
    s = s.slice(0, at) + '#define Q_ON\n' + lib + s.slice(at).replace(/\bvoid\s+main\s*\(\s*(void)?\s*\)/g, (m) => (last-- > 0 ? m : 'void Q_main()'));
    s += frag ? `\nvoid main(){ Q_main(); ${outs.map(([v, n]) => `if(${any(v, n)}) ${n} = ${loud[v]};`).join(' ')} }` : `\nvoid main(){ Q_main(); if(${any('vec4', 'gl_Position')}) gl_Position = vec4(float(gl_VertexID % 3) * 3. - 3., float((gl_VertexID / 2) % 2) * 4. - 2., 0., 1.); }`;
    window.__turned = (window.__turned ?? 0) + 1; real.call(this, shader, s); this.compileShader(shader); if (!this.getShaderParameter(shader, this.COMPILE_STATUS) && !this.isContextLost()) { { const e = (this.getShaderInfoLog(shader) || '').split('\n')[0]; off.add(`${e} in: ${(s.split('\n')[/0:(\d+)/.exec(e)?.[1] - 1] ?? '').trim().slice(0, 150)}`); } real.call(this, shader, src); this.compileShader(shader); if (!this.getShaderParameter(shader, this.COMPILE_STATUS) && !this.isContextLost()) (window.__broken ??= []).push((this.getShaderInfoLog(shader) || '').split('\n')[0]); }
  };
}
/** what a phone makes of numbers nobody has asked to be exact; runs in the page */
function half() {
  const P = WebGL2RenderingContext.prototype, real = P.shaderSource, off = window.__off = new Set(), told = window.__told = new Set();
  P.shaderSource = function (shader, src) {
    const frag = this.getShaderParameter(shader, this.SHADER_TYPE) === this.FRAGMENT_SHADER, bare = src.replace(/\/\/.*$/gm, '').replace(/\/\*[^]*?\*\//g, ''); if (!/^\s*#version 300 es/.test(src)) return real.call(this, shader, src);
    if (frag && !/precision\s+highp\s+int\b/.test(bare) && /\buint\b|\buvec|<<|>>|0x/.test(bare.replace(/highp float ray_ok[^}]*\}/, ''))) told.add('whole numbers in 16 bits: ' + (/[^\n;]*(\buint\b|\buvec|<<|>>|0x)[^\n;]*/.exec(bare)?.[0] ?? '').trim().slice(0, 90));
    if (/precision\s+highp\s+sampler2D\b/.test(bare)) return real.call(this, shader, src);
    const coarse = new Set([...bare.matchAll(/(highp\s+)?\bsampler2D\s+([^;)]*)/g)].filter((m) => !m[1]).flatMap((m) => m[2].split(',').map((n) => n.trim().split(/[\s[]/)[0])).filter(Boolean)); if (!coarse.size) return real.call(this, shader, src);
    let s = '', i = 0; const call = /\b(texture|texelFetch|textureLod|textureGrad|textureOffset)\s*\(\s*(\w+)/g;
    const wrap = (t) => { let out = '', from = 0; call.lastIndex = 0; for (let m; (m = call.exec(t));) { if (!coarse.has(m[2])) continue; let k = t.indexOf('(', m.index), d = 0; for (; k < t.length; k++) { if (t[k] === '(') d++; else if (t[k] === ')' && !--d) break; } const open = t.indexOf('(', m.index) + 1; out += t.slice(from, m.index) + `H_(${m[1]}(` + inner(t.slice(open, k)) + '))'; from = k + 1; call.lastIndex = from; } return out + t.slice(from); }, inner = (t) => { const keep = call.lastIndex, r = wrap(t); call.lastIndex = keep; return r; };
    const heads = [...src.matchAll(/^[ \t]*#[ \t]*(version|extension)\b.*$/gm)].pop(), at = heads.index + heads[0].length + 1; s = src.slice(0, at) + 'highp vec4 H_(highp vec4 v){ return vec4(unpackHalf2x16(packHalf2x16(v.xy)), unpackHalf2x16(packHalf2x16(v.zw))); }\n' + wrap(src.slice(at));
    window.__turned = (window.__turned ?? 0) + 1; real.call(this, shader, s); this.compileShader(shader); if (!this.getShaderParameter(shader, this.COMPILE_STATUS) && !this.isContextLost()) { off.add((this.getShaderInfoLog(shader) || '').split('\n')[0]); real.call(this, shader, src); }
  };
}

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu', '--autoplay-policy=no-user-gesture-required'] });
/** the views of one page, as raw pictures */
async function views(id, other, o = {}) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), home = id === 'home', said = new Set(), pics = []; page.on('pageerror', (e) => said.add(e.message.slice(0, 200)));
  await page.setViewport({ width: W, height: H, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone }); await page.evaluateOnNewDocument(fixed);
  if (o.only) await page.evaluateOnNewDocument((k) => { window.__only = k; }, o.only);
  if (other && mode === 'chip') await page.evaluateOnNewDocument(chip, strict, quiet); if (other && mode === 'half') await page.evaluateOnNewDocument(half); if (other && mode === 'contrast') await page.emulateMediaFeatures([{ name: 'forced-colors', value: 'active' }, { name: 'prefers-color-scheme', value: 'dark' }]); if (other && mode === 'android') await page.evaluateOnNewDocument(cheap); if (other && mode === 'dark') await (await page.createCDPSession()).send('Emulation.setAutoDarkModeOverride', { enabled: true });
  await page.goto(`${other && against ? against : base}${home ? 'index.html' : `rooms/${id}.html`}?cap`, { waitUntil: 'networkidle0', timeout: 60000 }); await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction((home) => window.__cap && (home ? window.__ready : window.__room || window.__stage?._draw), { timeout: 30000 }, home); await nap(1);
  const hz = !other ? 60 : mode === 'fast' ? 120 : mode === 'slow' ? 30 : 60, step = async (n) => { for (let i = 0; i < n; i += 10) { await page.evaluate((k, dt) => window.__cap.step(k, dt), Math.min(10, n - i) * hz / 60, 1 / hz); await nap(.008); } }, shot = async () => pics.push(await sharp(await page.screenshot({ type: 'png' })).removeAlpha().raw().toBuffer({ resolveWithObject: true }));
  for (let i = 0; i < 40 && !(await page.evaluate(() => { window.__cap.step(1); return window.__painted > 2; })); i++) await nap(.25); await nap(.5);   // the first picture waits for the shaders
  if (home) { const at = await page.evaluate(() => [0, .5, .85, 1.02, __home.stops[1], __home.stops[5], __home.stops[21], __home.stops[32], __home.SCREENS + .9]); for (const s of at) { await page.evaluate((s) => __home.seek(s), s); await step(50); await shot(); } await page.evaluate(() => { scrollTo(0, document.querySelector('#all').offsetTop - 40); }); await step(20); await shot(); }
  else if (id === 'foray') { for (let i = 0; i < 400 && !(await page.evaluate(() => { window.__cap.step(1); return window.__foray.marks.some((m) => m[0] === 'first frame'); })); i++) await nap(.25); for (const s of [0, .5, 1, 1.5, 2, 2.4, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7]) { await page.evaluate((s) => window.__foray.seek(s), s); await step(30); await shot(); } }   // all seven places, and what lies between them
  else {
    const long = await page.evaluate(() => (document.documentElement.scrollHeight - innerHeight) / innerHeight); await step(50); await shot();
    if (long > 1) for (const k of [.12, .27, .42, .57, .72, .88, 1]) { await page.evaluate((k) => scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * k), k); await step(70); await shot(); }
    else { const M = page.mouse, to = (x, y) => M.move(W * x, H * y); await to(.7, .3); await step(50); await shot(); await to(.52, .45); await M.down(); await step(12); await to(.66, .52); await step(12); await to(.6, .36); await step(20); await shot(); await M.up(); await step(90); await shot(); await step(150); await shot(); }
  }
  const more = await page.evaluate(() => ({ off: [...(window.__off ?? [])], told: [...(window.__told ?? [])], broken: window.__broken ?? [], turned: window.__turned ?? 0, kinds: [...(window.__kinds?.keys() ?? [])] })); await ctx.close(); return { pics, said: [...said], ...more };
}
/** the share of the picture that has changed, and of that what has turned black or pink */
function apart(p, q) { let n = 0, black = 0, pink = 0; const a = p.data, b = q.data; for (let i = 0; i < a.length; i += 3) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (d < 40) continue; n++; if (Math.max(b[i], b[i + 1], b[i + 2]) < 14) black++; if (b[i] > 200 && b[i + 2] > 200 && b[i + 1] < 90) pink++; } const all = a.length / 3; return { n: n / all, black: black / all, pink: pink / all }; }

let faults = 0; const rows = [], notes = new Map();
for (const id of ids) {
  try {
    const a = await views(id, false), b = await views(id, true), d = a.pics.map((p, i) => apart(p, b.pics[i])), worst = d.reduce((m, x, i) => (x.n > d[m].n ? i : m), 0), bad = d[worst].n > (mode === 'dark' ? .0004 : .00012) || b.broken.length > 0; for (const t of b.broken) console.log(`   ${id}: a shader does not compile as it is written: ${t}`);
    const line = `${id}: ${d.map((x) => (x.n * 100).toFixed(x.n < .001 ? 3 : 1)).join(' ')} % differ${d[worst].black > 1e-5 ? `, ${(d[worst].black * 100).toFixed(2)} % black` : ''}${d.some((x) => x.pink > 1e-6) ? `, ${(Math.max(...d.map((x) => x.pink)) * 100).toFixed(2)} % not a number` : ''}${b.turned ? ` (${b.turned} shaders changed)` : ''}`; console.log((bad ? 'x  ' : 'ok ') + line);
    if (bad) faults++; for (const t of [...b.said.filter((t) => !a.said.includes(t)), ...b.off.map((t) => 'left as it was: ' + t), ...b.told]) { notes.set(t, [...(notes.get(t) ?? []), id]); }
    if (bad || every) { const order = every ? [...d.keys()] : [...d.keys()].filter((i) => d[i].n > .00008).sort((p, q) => d[q].n - d[p].n).slice(0, 3); rows.push(order.flatMap((i) => [a.pics[i], b.pics[i]])); }
  } catch (e) { faults++; console.log(`x  ${id}: ${e.message.slice(0, 220)}`); }
}
for (const [t, who] of notes) console.log(`   ${[...new Set(who)].join(', ')}: ${t.slice(0, 220)}`);
await browser.close();
if (sheet && rows.length) { const th = phone ? 330 : 200, tw = Math.round(th * W / H), n = Math.max(...rows.map((r) => r.length)), comp = []; let y = 0; for (const r of rows) { let x = 0; for (const p of r) { comp.push({ input: await sharp(p.data, { raw: p.info }).resize(tw, th).jpeg({ quality: 88 }).toBuffer(), left: x * (tw + 4), top: y * (th + 4) }); x++; } y++; } await sharp({ create: { width: n * (tw + 4), height: y * (th + 4), channels: 3, background: '#888' } }).composite(comp).jpeg({ quality: 86 }).toFile(sheet); }
console.log(faults ? `${faults} of ${ids.length} pages look different` : `${ids.length} pages, all the same`); process.exit(faults ? 1 : 0);
