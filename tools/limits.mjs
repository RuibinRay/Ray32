/*
 * The homepage and every room in a browser that is missing something. What they draw then is what counts, so look at the sheet too.
 *   node tools/limits.mjs iphone [home] [room ...] --sheet x.jpg
 *     iphone   There is no Safari on this machine, so this is Chrome without everything an iPhone does not have: smoothing and blending
 *              of 32-bit textures, filters and letter spacing on a canvas, idle callbacks, a chip with a name of its own
 *     android  a cheap Android phone: its chip cannot draw into 32-bit textures at all nor smooth them, takes no texture beyond 4096,
 *              has room for 224 numbers of four in a shader, and compiles one shader after the other
 *     old      an iPhone with iOS 15.4: no popovers either, no rounded boxes on a canvas, no canvas outside the page, none of the
 *              newer functions, no mixed colours and no rules inside rules in the style sheets, masks only in their older
 *              spelling (the last Chrome for Android 7) and no svh (the last one for Android 6). Opens and shuts "How it works" in every room; the sheet then shows
 *              each page twice, with the panel and without it
 *     letters  Google's font server never answers: the page has to stand there after a second all the same, in other letters
 *     blind    no 3D graphics at all: a room that needs them has to say so and show its film, the homepage walks past flat pictures
 *     coarse   graphics that can only draw into textures as coarse as a picture. Every room mixes its light in finer ones, so this counts
 *              as none: the same as blind
 *     saver    the phone saves power: no film starts before somebody touches the page, and until then it has no picture to give
 *     lost     the graphics are taken away, as phones do with a page in the background: the page has to come back by itself. Taken away
 *              again at once, it has to do without them
 *   --part 1/2   half of them; two at a time are fine       --desk        a window of 1440 x 900 instead of a phone
 *   --port 4188  the packed site instead of the preview     --base https://...  a published one
 */
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { ROOMS } from '../src/data.js';
import { cheap } from './cheap.mjs';

const args = process.argv.slice(2), take = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args.splice(i, 2)[1]; }, flag = (k) => { const i = args.indexOf(k); if (i >= 0) args.splice(i, 1); return i >= 0; };
const mode = args.shift(), port = take('--port', '4187'), base = take('--base', `http://localhost:${port}/`), [part, of] = take('--part', '1/1').split('/').map(Number), sheet = take('--sheet', null), desk = flag('--desk'), all = ['home', ...ROOMS.map((r) => r.id)], ids = (args.length ? args : all).filter((_, i) => i % of === part - 1);
if (!['iphone', 'android', 'old', 'letters', 'blind', 'coarse', 'saver', 'lost'].includes(mode) || ids.some((id) => !all.includes(id))) { console.log('node tools/limits.mjs iphone|android|old|letters|blind|coarse|saver|lost [home] [room ...]'); process.exit(2); }
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000)), W = desk ? 1440 : 393, H = desk ? 900 : 660;

/* at most two browsers at once: this machine is short on memory */
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true }); let lock;
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
while (!lock) { for (const slot of ['a', 'b']) { const f = path.join(LOCKS, slot); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { try { const p = Number(fs.readFileSync(f, 'utf8')); if (p && !alive(p)) fs.rmSync(f, { force: true }); } catch { /* its owner is just letting go of it */ } } } if (!lock) await sleep(.25); }
process.on('exit', () => fs.rmSync(lock, { force: true }));

function less() {
  const GONE = new Set(['OES_texture_float_linear', 'EXT_float_blend', 'EXT_disjoint_timer_query_webgl2', 'WEBGL_multi_draw', 'OVR_multiview2']), P = WebGL2RenderingContext.prototype, ext = P.getExtension, list = P.getSupportedExtensions, get = P.getParameter;
  P.getExtension = function (n) { return GONE.has(n) ? null : ext.call(this, n); }; P.getSupportedExtensions = function () { return list.call(this).filter((n) => !GONE.has(n)); };
  P.getParameter = function (k) { return k === 37446 || k === 7937 ? 'Apple GPU' : k === 37445 || k === 7936 ? 'Apple Inc.' : get.call(this, k); };
  for (const C of [CanvasRenderingContext2D, OffscreenCanvasRenderingContext2D]) for (const k of ['filter', 'letterSpacing', 'wordSpacing', 'fontKerning', 'fontStretch', 'fontVariantCaps', 'textRendering']) delete C.prototype[k];
  for (const k of ['requestIdleCallback', 'cancelIdleCallback', 'scheduler', 'documentPictureInPicture']) delete window[k];
  for (const k of ['connection', 'deviceMemory', 'userAgentData', 'gpu', 'keyboard']) delete Navigator.prototype[k];
  /* every canvas that is made: an iPhone leaves one with more than 16.7 million pixels empty */
  const all = (window.__all = new Set()), make = document.createElement; document.createElement = function (n, o) { const e = make.call(this, n, o); if (String(n).toLowerCase() === 'canvas') all.add(new WeakRef(e)); return e; };
}
/** what came after iOS 15.4 */
function older() {
  delete HTMLElement.prototype.popover; for (const k of ['OffscreenCanvas', 'OffscreenCanvasRenderingContext2D', 'Iterator', 'scheduler', 'ImageDecoder']) delete window[k];
  for (const C of [CanvasRenderingContext2D, Path2D]) for (const k of ['roundRect', 'reset', 'createConicGradient']) delete C.prototype[k];
  for (const [o, ks] of [[Array.prototype, ['toSorted', 'toReversed', 'toSpliced', 'with']], [Array, ['fromAsync']], [Object, ['groupBy']], [Map, ['groupBy']], [Promise, ['withResolvers', 'try']], [Set.prototype, ['union', 'intersection', 'difference', 'symmetricDifference', 'isSubsetOf', 'isSupersetOf', 'isDisjointFrom']], [AbortSignal, ['timeout', 'any']], [Element.prototype, ['checkVisibility']], [CSS, ['registerProperty']], [Navigator.prototype, ['userActivation']], [URL, ['canParse', 'parse']], [String.prototype, ['isWellFormed', 'toWellFormed']]]) for (const k of ks) delete o[k];
  const it = Object.getPrototypeOf(Object.getPrototypeOf([][Symbol.iterator]())); for (const k of ['map', 'filter', 'take', 'drop', 'flatMap', 'reduce', 'toArray', 'forEach', 'some', 'every', 'find']) delete it[k];
}
/** a style sheet as Safari 15 reads it: a rule inside a rule is a mistake there, and everything up to the next semicolon goes with it */
function plainly(css) {
  let out = '', from = 0; const level = [], inRule = () => level.includes('rule'), n = css.length;
  const past = (i) => { const c = css[i]; if (c === '/' && css[i + 1] === '*') return css.indexOf('*/', i + 2) + 2; if (c === '"' || c === "'") { for (i++; css[i] !== c; i++) if (css[i] === '\\') i++; return i + 1; } if (c === '(') { for (i++; css[i] !== ')';) i = past(i); return i + 1; } return i + 1; };
  for (let i = 0; i < n;) {
    const c = css[i];
    if (c === '{') {
      const name = css.slice(from, i).replace(/\/\*[^]*?\*\//g, '').trim();
      if (inRule()) { let deep = 0; for (; i < n; i = past(i)) { if (css[i] === '{') deep++; else if (css[i] === '}') { if (!deep) break; deep--; } else if (css[i] === ';' && !deep) { i++; break; } } from = i; continue; }
      out += css.slice(from, i + 1); level.push(/^@/.test(name) ? 'at' : 'rule'); from = ++i;
    } else if (c === '}') { out += css.slice(from, i + 1); level.pop(); from = ++i; } else if (c === ';') { out += css.slice(from, i + 1); from = ++i; } else i = past(i);
  }
  return out + css.slice(from);
}
/** what an old iPhone makes of a page or a style sheet */
const read = (t, html) => { const css = (s) => plainly(s).replaceAll(':popover-open', ':popover-nope').replaceAll('color-mix(', 'not-yet-mixed(').replaceAll('overflow: clip', 'overflow: not-yet').replaceAll('@starting-style', '@not-yet-starting').replace(/(?<![-\w])mask(-[a-z]+)?(?=\s*:)/g, 'not-yet-mask$1').replace(/(\d)svh\b/g, '$1notyet'); return html ? t.replace(/(<style[^>]*>)([^]*?)(<\/style>)/g, (_, a, s, b) => a + css(s) + b).replace(' id="how" popover>', ' id="how">') : css(t); };
/** every mask needs its older spelling as well: Chrome up to 119, the last one for Android 7, knows no other */
const maskless = (css) => [...css.replace(/\/\*[^]*?\*\//g, '').matchAll(/([^{};]*)\{([^{}]*)\}/g)].filter(([, , body]) => [...body.matchAll(/(?<![-\w])mask(-image)?\s*:/g)].length > [...body.matchAll(/-webkit-mask(-image)?\s*:/g)].length).map(([, name]) => name.trim());
/** every rule that mixes colours needs a second one for browsers that cannot: @supports not (color: color-mix(in oklab, red, red)) */
function unmixed(css) {
  const rules = (s, on = false, out = []) => { let from = 0; for (let i = 0; i < s.length; i++) if (s[i] === '{') { let d = 1, k = i + 1; for (; d; k++) d += s[k] === '{' ? 1 : s[k] === '}' ? -1 : 0; const name = s.slice(from, i).trim(), body = s.slice(i + 1, k - 1); if (name.startsWith('@')) rules(body, on || /^@supports not \(color: color-mix/.test(name), out); else out.push([name, on, body]); i = k - 1; from = k; } return out; };
  const all = rules(css.replace(/\/\*[^]*?\*\//g, '')), spare = new Set(all.filter((r) => r[1]).flatMap((r) => r[0].split(/,\s*(?![^(]*\))/)));
  return all.filter(([, on, body]) => !on && body.includes('color-mix(')).flatMap(([name]) => name.split(/,\s*(?![^(]*\))/)).filter((name) => !spare.has(name));
}
/** an iPhone in Low Power Mode. A film that has never been allowed to play knows its size and nothing else; who asks it for a picture gets black */
function thrifty() {
  const P = HTMLMediaElement.prototype, V = HTMLVideoElement.prototype, play = P.play, ready = Object.getOwnPropertyDescriptor(P, 'readyState').get, each = V.requestVideoFrameCallback, may = new WeakSet(), wait = new Map(), refused = (window.__refused = new Set()), black = document.createElement('canvas'); black.width = black.height = 4; black.getContext('2d').fillRect(0, 0, 4, 4);
  let touch = -1e9; for (const k of ['pointerup', 'touchend', 'keydown']) addEventListener(k, (e) => { if (e.isTrusted) touch = performance.now(); }, true);   // navigator.userActivation is no help: what this tool asks the page counts as a touch there
  Object.defineProperty(P, 'readyState', { configurable: true, get() { const r = ready.call(this); return may.has(this) ? r : Math.min(1, r); } });
  V.requestVideoFrameCallback = function (f) { if (may.has(this)) return each.call(this, f); wait.set(this, [...(wait.get(this) ?? []), f]); return 1; };
  P.play = function () {
    if (!may.has(this)) { if (performance.now() - touch > 1000) { refused.add(this); return Promise.reject(new DOMException('The request is not allowed', 'NotAllowedError')); } may.add(this); for (const f of wait.get(this) ?? []) each.call(this, f); wait.delete(this); if (ready.call(this) > 1) setTimeout(() => this.dispatchEvent(new Event('loadeddata'))); }
    return play.call(this);
  };
  const make = document.createElement; document.createElement = function (n, o) { const e = make.call(this, n, o); if (String(n).toLowerCase() === 'video') for (const k of ['loadeddata', 'canplay', 'canplaythrough']) e.addEventListener(k, (ev) => { if (!may.has(e)) ev.stopImmediatePropagation(); }); return e; };
  for (const [O, k] of [[WebGL2RenderingContext.prototype, 'texImage2D'], [WebGL2RenderingContext.prototype, 'texSubImage2D'], [CanvasRenderingContext2D.prototype, 'drawImage']]) { const f = O[k]; O[k] = function (...a) { return f.apply(this, a.map((x) => (x instanceof HTMLVideoElement && !may.has(x) ? black : x))); }; }
}
/** how much there is to see in a part of the picture: 0 is one single colour */
async function sight(shot, { x, y, w, h }) { const { width: X, height: Y } = await sharp(shot).metadata(), l = Math.max(0, Math.round(x * X)), t = Math.max(0, Math.round(y * Y)), a = [...await sharp(shot).extract({ left: l, top: t, width: Math.min(X - l, Math.round(w * X)), height: Math.min(Y - t, Math.round(h * Y)) }).resize(16, 16, { fit: 'fill' }).greyscale().raw().toBuffer()], m = a.reduce((p, q) => p + q, 0) / a.length; return Math.sqrt(a.reduce((p, q) => p + (q - m) ** 2, 0) / a.length); }
/** how alike two pictures of a page are where the exhibit stands: 1 is the same, 0 has nothing to do with it */
async function alike(p, q) {
  const part = async (b) => { const { width: X, height: Y } = await sharp(b).metadata(); return sharp(b).extract({ left: 0, top: Math.round(Y * .33), width: X, height: Math.round(Y * .33) }).resize(20, 12, { fit: 'fill' }).removeAlpha().raw().toBuffer(); }, [a, b] = await Promise.all([part(p), part(q)]), n = a.length, m = (v) => v.reduce((x, y) => x + y, 0) / n, ma = m(a), mb = m(b); let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < n; i++) { ab += (a[i] - ma) * (b[i] - mb); aa += (a[i] - ma) ** 2; bb += (b[i] - mb) ** 2; } return ab / Math.sqrt(aa * bb + 1e-6);
}
/** what a visitor would trip over: runs in the page */
function look() {
  const c = [...(window.__all ?? [])].map((r) => r.deref()).filter(Boolean), a = c.map((e) => e.width * e.height), seen = (e) => { for (let p = e; p; p = p.parentElement) { const s = getComputedStyle(p); if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity < .05) return false; } return true; };
  const rolls = (e) => { for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1) return true; return false; };
  const out = [...document.querySelectorAll('.top a,.top button,#ui button,#ui input,#ui a,.label *,.next *,#intro *,#caption .foot *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 7 && r.height > 7 && (r.right > innerWidth + 1.5 || r.left < -1.5) && seen(e) && !rolls(e); }).map((e) => `${e.className?.baseVal ?? e.className ?? ''} ${e.textContent.trim().slice(0, 24)}`.trim() + ` ${Math.round(e.getBoundingClientRect().left)}..${Math.round(e.getBoundingClientRect().right)}`);
  const s = document.querySelector('.sorry'), v = document.querySelector('video.instead'), b = s?.getBoundingClientRect();
  return { big: Math.max(0, ...a) / 1e6, sum: a.reduce((x, y) => x + y, 0) * 4 / 1048576, sorry: s ? s.textContent : '', card: !s || (b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight && document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2) === s), film: v ? v.readyState > 1 && !v.paused && v.currentTime > 0 : null, over: !!document.elementFromPoint(innerWidth / 2, innerHeight * .62)?.closest('.how'), wide: document.documentElement.scrollWidth - innerWidth, tall: document.documentElement.scrollHeight / innerHeight, out: [...new Set(out)].slice(0, 4), first: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0, letters: [...document.fonts].filter((f) => f.status === 'loaded').length };
}
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu', '--autoplay-policy=no-user-gesture-required', ...(mode === 'blind' ? ['--disable-3d-apis'] : [])] });
const todo = [...ids], shots = {}, slow = [], sights = []; let faults = 0;
if (mode === 'old') { const dir = path.resolve(import.meta.dirname, '../css'); for (const f of ['site.css', 'home.css', ...ids.filter((id) => id !== 'home').map((id) => `rooms/${id}.css`)]) if (fs.existsSync(path.join(dir, f))) { const css = fs.readFileSync(path.join(dir, f), 'utf8').replaceAll('\r', ''), bare = unmixed(css), lost = css.replace(/\s/g, '').length - plainly(css).replace(/\s/g, '').length; if (lost > 0) { faults++; console.log(`css/${f}: rules inside rules, ${lost} characters of it are lost on an old iPhone`); } if (bare.length) { faults++; console.log(`css/${f}: no second colour for ${bare.join(' | ')}`); } const cut = maskless(css); if (cut.length) { faults++; console.log(`css/${f}: no older spelling of the mask for ${cut.join(' | ')}`); } } }
const work = async () => {
  const mine = await browser.createBrowserContext();
  for (let id; (id = todo.shift());) {
    const page = await mine.newPage(), said = new Map(), bad = [], home = id === 'home';
    page.on('console', (m) => { const t = m.text().replace(/\s+/g, ' ').slice(0, 170); if (mode !== 'blind' && mode !== 'coarse' && mode !== 'lost' && (m.type() === 'error' || /WebGL|GL_|RENDER|texture/i.test(t)) && m.type() !== 'log' && !/GPU stall|preload|willReadFrequently|extension not supported|ERR_/i.test(t)) said.set(t, (said.get(t) || 0) + 1); }); page.on('pageerror', (e) => { if (mode !== 'lost' || !/null/.test(e.message)) said.set(e.message.slice(0, 170), 1); });   // a compiler that is taken away in the middle of a sentence says null
    if (mode === 'iphone' || mode === 'old') { await page.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1'); await page.evaluateOnNewDocument(less); }
    if (mode === 'android') { await page.setUserAgent('Mozilla/5.0 (Linux; Android 13; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Mobile Safari/537.36'); await page.evaluateOnNewDocument(cheap); }
    if (mode === 'coarse') await page.evaluateOnNewDocument(() => { const P = WebGL2RenderingContext.prototype, ext = P.getExtension, list = P.getSupportedExtensions, no = /EXT_color_buffer_(half_)?float/; P.getExtension = function (n) { return no.test(n) ? null : ext.call(this, n); }; P.getSupportedExtensions = function () { return list.call(this).filter((n) => !no.test(n)); }; });
    if (mode === 'saver') await page.evaluateOnNewDocument(thrifty);
    if (mode === 'lost' || mode === 'coarse') await page.evaluateOnNewDocument(() => { const P = HTMLCanvasElement.prototype, get = P.getContext, all = (window.__gl = new Set()); P.getContext = function (k, o) { const c = get.call(this, k, o); if (k === 'webgl2' && c) all.add(c); return c; }; });
    await page.setViewport({ width: W, height: H, deviceScaleFactor: desk ? 1 : 3, isMobile: !desk, hasTouch: !desk });
    if (mode === 'letters') { await page.setCacheEnabled(false); await page.setRequestInterception(true); page.on('request', (q) => { if (!/fonts\.(googleapis|gstatic)\.com/.test(q.url())) q.continue(); /* the others wait for an answer that never comes */ }); }
    if (mode === 'old') {
      await page.evaluateOnNewDocument(older); await page.setRequestInterception(true);
      page.on('request', async (q) => { const u = q.url(); if (!u.startsWith(base) || !/\.(html|css|js)$/.test(u.split('?')[0])) { q.continue(); return; } const r = await fetch(u), s = await r.text(), t = /\.js/.test(u) ? s.replaceAll('maskImage', 'notYetMaskImage').replaceAll('maskComposite', 'notYetMaskComposite') : read(s, /\.html/.test(u)); q.respond({ status: 200, contentType: r.headers.get('content-type'), body: t }); });
    }
    try {
      const t0 = Date.now(), going = page.goto(home ? `${base}index.html?stay` : `${base}rooms/${id}.html`, { waitUntil: 'domcontentloaded', timeout: 60000 });
      if (mode !== 'letters') await going; else { going.catch(() => {}); while (page.url() === 'about:blank' && Date.now() - t0 < 9000) await sleep(.05); }   // a page that waits for letters is not finished for a long time
      await page.waitForFunction((home) => (home ? window.__ready : document.body?.classList.contains('lit')) || document.querySelector('.sorry'), { timeout: 15000 }, home).catch(() => bad.push('never says that it is there'));
      if (mode === 'lost') {
        const without = () => page.waitForFunction((home) => (home ? !!document.querySelector('.flat') && window.__ready : !!document.querySelector('.sorry')), { timeout: 12000 }, home).then(() => true, () => false);
        const lose = () => page.evaluate(() => { const c = [...window.__gl].filter((g) => g.canvas.isConnected && !g.isContextLost()); for (const g of c) g.getExtension('WEBGL_lose_context').loseContext(); return c.length; });
        await sleep(.5); if (await lose()) {
          if (id !== 'cathode-ray') { const back = page.waitForNavigation({ timeout: 8000 }).then(() => true, () => false); if (!await back) bad.push('does not come back by itself'); else { await page.waitForFunction((home) => (home ? window.__ready : document.body?.classList.contains('lit')), { timeout: 15000 }, home).catch(() => bad.push('comes back empty')); await sleep(.5); await lose(); } }
          if (!await without()) bad.push('stays empty when it happens twice');
        }
      }
      const ready = (Date.now() - t0) / 1000; await sleep(mode === 'old' ? .4 : 2.4);
      const s = await page.evaluate(look); if (mode === 'android') bad.push(...await page.evaluate(() => [...window.__much]));
      if (s.big > 16.7) bad.push(`a canvas of ${s.big.toFixed(1)} million pixels`); if (s.sum > 380) bad.push(`${s.sum.toFixed(0)} MB of canvases`); if (s.over) bad.push('the panel lies over the page'); if (s.wide > 1) bad.push(`${s.wide} px too wide`); if (s.out.length) bad.push('outside the window: ' + s.out.join(', '));
      if (mode === 'coarse' && !home && !s.sorry && await page.evaluate(() => [...window.__gl].some((g) => g.canvas.isConnected))) bad.push('draws into nothing and does not say so');
      const bare = mode === 'blind' || mode === 'coarse' || mode === 'lost'; if (!bare && s.sorry) bad.push('says sorry: ' + s.sorry); if (bare && s.sorry && (!s.card || s.film === false || (!home && s.film === null))) bad.push(`the film ${s.film ? 'runs' : 'does not run'}, its card ${s.card ? 'can be read' : 'is covered'}`); if (bare && home && s.sorry && s.tall > 9) bad.push(`${s.tall.toFixed(0)} screens high with nothing in them`);
      if (bare && home) { const walk = await page.evaluate(async () => { const nap = (ms) => new Promise((r) => setTimeout(r, ms)); location.hash = 'pray'; for (let i = 0; i < 20; i++) { await nap(250); const v = [...document.querySelectorAll('.print video')].find((v) => /\/pray/.test(v.poster)), b = v?.getBoundingClientRect(); if (v && Math.abs((b.left + b.right) / 2 - innerWidth / 2) < 3 && v.currentTime > 0 && document.querySelector('#enter').href.endsWith('pray.html')) return true; } return false; }); if (!walk) bad.push('the walk without 3D graphics does not reach PRAY'); }
      if (mode === 'letters') { slow.push([id, s.first / 1000, ready]); if (!s.first || s.first > 2400) bad.push(`the page is empty for ${(s.first / 1000).toFixed(1)} s`); if (ready > 9) bad.push(`the room begins after ${ready.toFixed(1)} s`); }
      if (mode === 'old' && !home) {
        const open = () => page.evaluate(() => { const p = document.querySelector('#how'), r = p.getBoundingClientRect(), c = getComputedStyle(p); return c.display !== 'none' && c.opacity === '1' && r.height > 80 && r.top >= 0 && r.bottom <= innerHeight + 1 && !!document.elementFromPoint(r.left + r.width / 2, r.top + 40)?.closest('.how'); });
        await page.tap('.acts [popovertarget=how]'); await sleep(.15); if (!await open()) bad.push('the panel does not open'); else { shots[id] = await page.screenshot({ type: 'jpeg', quality: 80 }); await page.tap('.how .shut'); await sleep(.15); if (await open()) bad.push('the panel does not shut'); await page.tap('.acts [popovertarget=how]'); await sleep(.1); await page.touchscreen.tap(W / 2, 40); await sleep(.15); if (await open()) bad.push('a tap beside the panel does not shut it'); await sleep(.6); shots[id + '*'] = await page.screenshot({ type: 'jpeg', quality: 80 }); }
      }
      if (mode === 'saver') {
        const seen = []; if (home) for (const to of ['fray', 'tray', 'grayscale']) { await page.evaluate((to) => { location.hash = to; }, to); await sleep(2.2); const r = await page.evaluate((to) => { const r = window.__home.pic(to); return { x: (r.x + r.w * .1) / innerWidth, y: (r.y + r.h * .12) / innerHeight, w: r.w * .8 / innerWidth, h: r.h * .76 / innerHeight }; }, to); shots[id] = await page.screenshot({ type: 'jpeg', quality: 80 }); seen.push([`the picture of ${to.toUpperCase()}`, await sight(shots[id], r)]); }
        for (const [what, n] of seen) if (n < 5) bad.push(`${what} has nothing in it (${n.toFixed(1)})`);
        if (!home) { shots[id] = await page.screenshot({ type: 'jpeg', quality: 80 }); if (await page.evaluate(() => window.__refused.size)) { await page.touchscreen.tap(W * .69, H * .81); /* where the lens of GRAYSCALE is anyway */ await sleep(1.6); if (!await page.evaluate(() => [...window.__refused].some((v) => !v.paused && v.currentTime > 0))) bad.push('its film does not even start after a touch'); const n = await alike(shots[id], await page.screenshot({ type: 'jpeg', quality: 80 })); sights.push([id, n]); if (n < .9) bad.push(`has nothing to show without its film (${n.toFixed(2)})`); } }
      }
      shots[id] ??= await page.screenshot({ type: 'jpeg', quality: 80 });
    } catch (e) { bad.push(e.message.slice(0, 160)); }
    for (const [t, n] of said) bad.push(`${t}${n > 1 ? ` (${n} times)` : ''}`); faults += bad.length; if (bad.length) console.log(`${id}: ${bad.slice(0, 6).join('\n   ')}`); await page.close().catch(() => {});
  }
};
await Promise.all([work(), work()]); await browser.close();
if (sights.length) console.log('before and after the first touch: ' + sights.map(([id, n]) => `${id} ${n.toFixed(2)}`).join(', '));
if (slow.length) { const top = (i) => slow.toSorted((a, b) => b[i] - a[i]).slice(0, 3).map((r) => `${r[0]} ${r[i].toFixed(1)} s`).join(', '); console.log(`something to see: at the latest ${top(1)}\nthe room itself: at the latest ${top(2)}`); }
if (sheet) { const tw = desk ? 392 : 196, th = Math.round(tw * H / W), cols = desk ? 4 : 8, comp = []; let n = 0; for (const id of ids.flatMap((id) => [id, id + '*'])) { if (!shots[id]) continue; comp.push({ input: await sharp(shots[id]).resize(tw, th).toBuffer(), left: (n % cols) * (tw + 4), top: Math.floor(n / cols) * (th + 4) }); n++; } await sharp({ create: { width: cols * (tw + 4), height: Math.max(1, Math.ceil(n / cols)) * (th + 4), channels: 3, background: '#ddd' } }).composite(comp).jpeg({ quality: 82 }).toFile(sheet); console.log(sheet); }
console.log(faults ? `${faults} faults on ${ids.length} pages` : `${ids.length} pages, no fault`); process.exit(faults ? 1 : 0);
