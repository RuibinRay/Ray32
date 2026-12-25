/*
 * What a browser adds of its own when somebody touches the page. None of it is wanted here:
 *   - a grey box: Safari lays one over whatever answers to a tap, Chrome over whatever has the hand cursor. In PRAY and in the halls of the
 *     homepage that is the whole window
 *   - the page zooms in: after two quick taps, or when a finger goes to a text field with letters under 16 px (iPhone)
 *   - a long touch on the picture, or a mouse drawn across it, selects words or drags a copy of a picture along
 * Without the grey box a button or a link has to show by itself that it is pressed, and nothing may stay lit after the finger has gone.
 *   node tools/touch.mjs all --part 1/2 [--port 4188] [--show]
 */
import puppeteer from 'puppeteer-core'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { ROOMS } from '../src/data.js';
const argv = process.argv.slice(2), has = (k) => argv.includes('--' + k), opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; }, nap = (ms) => new Promise((r) => setTimeout(r, ms));
const base = opt('base', `http://localhost:${opt('port', 4187)}/`), [k, n] = opt('part', '1/1').split('/').map(Number), took = new Set(['part', 'port', 'base'].flatMap((q) => { const i = argv.indexOf('--' + q); return i < 0 ? [] : [i, i + 1]; }));
const named = argv.filter((a, i) => !took.has(i) && !a.startsWith('--') && a !== 'all'), list = (named.length ? named : ['home', 'hall', ...ROOMS.map((r) => r.id)]).filter((_, i) => i % n === k - 1);

/* the same two places for browsers that the other tools use */
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true }); let lock; const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
while (!lock) { for (const s of ['a', 'b']) { const f = path.join(LOCKS, s); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { try { const pid = Number(fs.readFileSync(f, 'utf8')); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } catch { /* its owner is just letting go of it */ } } } if (!lock) await nap(250); }
process.on('exit', () => fs.rmSync(lock, { force: true }));

/** in the page: everything that can be read from the styles */
const look = () => {
  const out = [], name = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/)[0] : ''), few = (l) => [...new Set(l)].slice(0, 4).join(', ') + (new Set(l).size > 4 ? ` and ${new Set(l).size - 4} more` : '');
  const part = (e) => { const b = e.getBoundingClientRect(); return Math.max(0, Math.min(innerWidth, b.right) - Math.max(0, b.left)) * Math.max(0, Math.min(innerHeight, b.bottom) - Math.max(0, b.top)) / innerWidth / innerHeight; }, chain = (e, f) => { for (let q = e; q; q = q.parentElement) if (f(getComputedStyle(q))) return true; return false; };
  let big = null; for (const e of document.querySelectorAll('body, body *')) { const c = /\(([^)]+)\)/.exec(getComputedStyle(e).webkitTapHighlightColor)?.[1].split(/[ ,/]+/), a = c ? (c.length > 3 ? parseFloat(c[3]) : 1) : 0, p = a > 0 ? part(e) : 0; if (a > 0 && (!big || p > big[1])) big = [name(e), p]; } if (big) out.push(`a grey box over up to ${Math.round(big[1] * 100)} % of the window (${big[0]})`);
  const live = [...document.querySelectorAll('a[href], button, input, label, summary, canvas, [role=button], [role=slider], [tabindex="0"]')].filter((e) => part(e) > 0 && getComputedStyle(e).visibility === 'visible'), zoom = live.filter((e) => !chain(e, (s) => s.touchAction !== 'auto')); if (zoom.length) out.push(`two quick taps zoom in: ${few(zoom.map(name))}`);
  const small = []; for (const e of document.querySelectorAll('input, textarea, select')) { if (/^(range|checkbox|radio|file|color|button|submit)$/.test(e.type)) continue; const was = document.activeElement; e.focus({ preventScroll: true }); if (document.activeElement === e && parseFloat(getComputedStyle(e).fontSize) < 16) small.push(`${name(e)} ${getComputedStyle(e).fontSize}`); e.blur(); was?.focus?.({ preventScroll: true }); } if (small.length) out.push(`an iPhone zooms in while somebody types: ${few(small)}`);
  const held = []; for (let y = .06; y < .95; y += .08) for (let x = .08; x < 1; x += .12) { const e = document.elementFromPoint(x * innerWidth, y * innerHeight); if (e && (e.closest('#stage') || /^(CANVAS|IMG|VIDEO|svg)$/i.test(e.tagName)) && !e.closest('a, input, textarea, pre, code') && getComputedStyle(e).userSelect !== 'none') held.push(name(e)); } if (held.length) out.push(`a long touch may select: ${few(held)}`);
  return out;
};
/** in the page: how an element and what is in it look right now */
const looks = `function(){ const s = (e) => { const c = getComputedStyle(e); return [c.opacity, c.transform, c.scale, c.translate, c.backgroundColor, c.color, c.boxShadow, c.filter, c.textDecorationLine, c.textDecorationColor, c.borderColor, c.fill].join('|'); }; return [this, ...this.querySelectorAll('*')].slice(0, 14).map(s).join('\\n'); }`;
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 90000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu'] }); let bad = 0;
const open = async (id, view) => { const ctx = await browser.createBrowserContext(), p = await ctx.newPage(); await p.setViewport(view); await p.goto(base + (id === 'home' ? 'index.html?stay' : id === 'hall' ? 'index.html?stay#pray' : `rooms/${id}.html`), { waitUntil: 'load', timeout: 60000 }); await p.waitForFunction('document.body.classList.contains("lit")', { timeout: 60000 }).catch(() => {}); await nap(1200); return { ctx, p }; };
const finger = async (id) => {
  const { ctx, p } = await open(id, { width: 390, height: 664, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); try {
    const out = await p.evaluate(look); await p.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' }); const c = await p.createCDPSession(); await c.send('DOM.enable'); await c.send('CSS.enable'); const { root } = await c.send('DOM.getDocument', { depth: 0 }), { nodeIds } = await c.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: 'a[href], button' });
    const dull = [], stuck = []; for (const nodeId of nodeIds.slice(0, 60)) {
      const { object } = await c.send('DOM.resolveNode', { nodeId }).catch(() => ({})); if (!object) continue; const say = async (f) => (await c.send('Runtime.callFunctionOn', { objectId: object.objectId, functionDeclaration: f, returnByValue: true })).result.value;
      const who = await say('function(){ const b = this.getBoundingClientRect(), s = getComputedStyle(this); return b.width > 4 && b.height > 4 && b.right > 0 && b.left < innerWidth && b.bottom > 0 && b.top < innerHeight && s.visibility === "visible" && s.pointerEvents !== "none" && !this.disabled ? this.tagName.toLowerCase() + (typeof this.className === "string" && this.className.trim() ? "." + this.className.trim().split(/\\s+/)[0] : "") + " " + (this.innerText || this.getAttribute("aria-label") || "").trim().slice(0, 18) : ""; }'); if (!who) continue;
      const force = (f) => c.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: f }), a = await say(looks); await force(['active']); const b = await say(looks); await force([]); const again = await say(looks); await force(['hover']); const h = await say(looks); await force([]); const end = await say(looks); if (a !== again || a !== end) continue;           // it moves by itself
      if (a === b) dull.push(who); if (a !== h) stuck.push(who); }
    if (dull.length) out.push(`does not show that it is pressed: ${[...new Set(dull)].slice(0, 5).join(', ')}${new Set(dull).size > 5 ? ` and ${new Set(dull).size - 5} more` : ''}`); if (stuck.length) out.push(`stays lit after a tap: ${[...new Set(stuck)].slice(0, 5).join(', ')}`); return out.map((x) => 'finger: ' + x);
  } finally { await ctx.close().catch(() => {}); }
};
const mouse = async (id) => {
  const { ctx, p } = await open(id, { width: 1440, height: 900 }); try {
    await p.evaluate(() => { window.__ghost = []; addEventListener('dragstart', (e) => { if (!e.defaultPrevented) window.__ghost.push(e.target.tagName?.toLowerCase() || 'text'); }); }); const out = [];
    for (const [a, b] of [[[720, 330], [90, 800]], [[700, 470], [1330, 40]], [[760, 560], [1380, 850]]]) {
      if (!(await p.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return !!e && !e.closest('a, button, input, textarea, pre, code') && (!!e.closest('#stage') || e.tagName === 'CANVAS'); }, a))) continue; await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move(...b, { steps: 9 }); await nap(60); const s = await p.evaluate(() => document.activeElement?.matches('input, textarea') ? '' : getSelection().toString().trim().replace(/\s+/g, ' ')) /* in a field, and in the editor of CATHODE RAY, selecting is what the mouse is for */; await p.mouse.up(); await nap(80); if (s) out.push(`mouse: drawn across the picture it selects "${s.slice(0, 50)}"`); await p.evaluate(() => getSelection().removeAllRanges()); if (new URL(p.url()).pathname !== new URL(base).pathname + (id === 'home' || id === 'hall' ? 'index.html' : `rooms/${id}.html`)) break; }
    const g = await p.evaluate(() => window.__ghost || []); if (g.length) out.push(`mouse: drags a copy along (${[...new Set(g)].join(', ')})`); return out;
  } finally { await ctx.close().catch(() => {}); }
};
const one = async (id) => { let out; try { out = [...await finger(id), ...await mouse(id)]; } catch (e) { out = ['could not finish: ' + e.message.slice(0, 120)]; } if (out.length) bad++; if (out.length || has('show')) console.log(`${out.length ? 'X ' : 'ok'} ${id}${out.length ? '\n     ' + out.join('\n     ') : ''}`); };
for (let i = 0; i < list.length; i += 3) await Promise.all(list.slice(i, i + 3).map(one));
await browser.close().catch(() => {}); console.log(`${list.length - bad} of ${list.length} pages add nothing of their own`); process.exit(bad ? 1 : 0);
