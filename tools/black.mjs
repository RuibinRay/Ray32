/*
 * Is there a black box on the homepage? Between the prism, which is dark on purpose, and the film, which is too, every picture has to
 * be bright: this scrolls all the way down and up again in small steps and measures how much of the window is black.
 *   node tools/black.mjs                    every size            --size phone,desk    only these
 *   node tools/black.mjs --end              only the way from the last hall into the list, in smaller steps
 *   node tools/black.mjs --flat             the walk without 3D graphics      --calm  with Reduce motion on
 *   node tools/black.mjs --live <address>   the published site instead of the one on 4187     --port 4188   the packed one
 *   node tools/black.mjs --late             a slow line: no picture for the walls has arrived yet. Does something of it hang there already, or
 *                                           a dark box, or nothing? What hangs in every hall is compared with the picture that belongs there, before
 *                                           it has come and after (also with --flat). At last the film at the end of the page, and the shape of its frame, also after a phone has been turned, before the film runs and while it does; --film only that
 *   --sheet x.jpg                           the way into the list as pictures
 * iphone and droid are phones whose address bar has slid away: the window is taller than the part that is always there (100svh). Chrome
 * cannot imitate that, so the unit is worked out here before the browser reads the style sheet. Look at "svh" in the output of --sheet.
 */
import puppeteer from 'puppeteer-core'; import sharp from 'sharp'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const argv = process.argv.slice(2), has = (k) => argv.includes('--' + k), opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; };
const SIZES = { phone: [390, 664, 3, 1], small: [320, 568, 2, 1], android: [360, 640, 3, 1], tablet: [820, 1180, 2, 1], flat: [844, 390, 3, 1], side: [667, 375, 2, 1], desk: [1440, 900, 1], windows: [1366, 768, 1], ultra: [3440, 1300, 1], iphone: [390, 745, 3, 1, 81], droid: [360, 696, 3, 1, 56] };
const base = opt('live', `http://localhost:${opt('port', 4187)}/`), sizes = opt('size', Object.keys(SIZES).join(',')).split(','), sheet = opt('sheet', null);

/* the same two places for browsers that the other tools use */
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true }); let lock; const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
while (!lock) { for (const s of ['a', 'b']) { const f = path.join(LOCKS, s); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { try { const pid = Number(fs.readFileSync(f, 'utf8')); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } catch { /* its owner is just letting go of it */ } } } if (!lock) await new Promise((r) => setTimeout(r, 250)); }
process.on('exit', () => fs.rmSync(lock, { force: true }));

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 90000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu', '--autoplay-policy=no-user-gesture-required'] });
/* two pages photographed in the same moment sometimes leave one of the two pictures without its 3D graphics. So whatever is found then is looked at again with nothing beside it */
/* a slow line. The two pages are photographed one after the other, with Reduce motion on, so that nothing moves but what is missing */
if (has('late')) {
  let dark = 0; const rows = [], { ROOMS } = await import('../src/data.js');
  /* how far is what hangs in hall i from the picture that belongs there? 0 the same, 1 black for white. Only the part inside the window counts */
  const off = async (png, file, box, width, height) => {
    if (!box) return 1; const [x, y, w, h] = box, l = Math.max(0, x), t = Math.max(0, y), r = Math.min(width, x + w), b = Math.min(height, y + h); if (r - l < 20 || b - t < 20) return 1;
    const small = (s, c) => s.extract(c).resize(12, 8, { fit: 'fill' }).removeAlpha().raw().toBuffer(), { width: W, height: H } = await sharp(file).metadata(), at = (v, a, n, N) => Math.min(N - 1, Math.max(0, Math.round((v - a) / n * N)));
    const p = await small(sharp(png), { left: Math.round(l), top: Math.round(t), width: Math.floor(r - l), height: Math.floor(b - t) }), L = at(l, x, w, W), T = at(t, y, h, H), q = await small(sharp(file), { left: L, top: T, width: Math.max(1, Math.round((r - l) / w * W) - (L && 1)), height: Math.max(1, Math.round((b - t) / h * H) - (T && 1)) });
    return p.reduce((s, v, k) => s + Math.abs(v - q[k]), 0) / p.length / 255;
  };
  for (const name of opt('size', null) ? sizes : ['phone', 'side', 'desk']) {
    const [width, height, , touch] = SIZES[name], views = [], films = [];
    for (const late of [false, true]) {
      const page = await (await browser.createBrowserContext()).newPage(); await page.setViewport({ width, height, deviceScaleFactor: 1, isMobile: !!touch, hasTouch: !!touch }); await page.evaluateOnNewDocument((flat) => { localStorage.setItem('ray.calm', 'true'); if (flat) sessionStorage.setItem('ray.flat', '1'); }, has('flat'));
      if (late) { await page.setRequestInterception(true); page.on('request', (q) => { if (!/assets\/(previews\/|trailer)/.test(q.url())) q.continue(); }); }                    // no answer at all
      await page.goto(base + 'index.html?stay', { waitUntil: 'domcontentloaded', timeout: 60000 }); await page.waitForFunction('window.__ready && window.__home', { timeout: 40000 });
      const pics = []; for (let i = 0; i < (has('film') ? 0 : 32); i++) { await page.evaluate((i) => __home.seek(__home.stops[i + 1]), i); if (!late) await page.waitForFunction((i) => { const s = __home.row?.screen?.[i]; return !s || s.state > 1; }, { timeout: 9000 }, i).catch(() => {}); await new Promise((r) => setTimeout(r, i ? late ? 260 : 950 : 2200)); const png = await page.screenshot({ type: 'png' }); const box = await page.evaluate((id) => { const p = document.querySelector('.flat') ? [...document.querySelectorAll('.print')].filter((e) => getComputedStyle(e).visibility !== 'hidden').map((e) => e.getBoundingClientRect()).sort((a, b) => Math.abs(a.left + a.width / 2 - innerWidth / 2) - Math.abs(b.left + b.width / 2 - innerWidth / 2))[0] : __home.row.rect && __home.pic(id); return p ? [p.x, p.y, p.w ?? p.width, p.h ?? p.height] : null; }, ROOMS[i].id); pics.push([await off(png, `assets/previews/${ROOMS[i].id}.jpg`, box, width, height), await sharp(png).resize({ height: 200 }).jpeg({ quality: 80 }).toBuffer()]); }
      const film = await page.evaluate(() => { const f = document.querySelector('#film figure'); if (!f || f.closest('[hidden]')) return null; f.querySelector('.play').style.visibility = 'hidden'; __home.seek(null); const r = f.getBoundingClientRect(); scrollTo({ top: scrollY + r.top - (innerHeight - r.height) / 2, behavior: 'instant' }); return new URL(f.querySelector('video').poster).pathname.replace(/^.*(?=assets)/, ''); });
      if (film) { await new Promise((r) => setTimeout(r, late ? 700 : 1500)); const box = await page.evaluate(() => { const r = document.querySelector('#film figure').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }), png = await page.screenshot({ type: 'png' }), m = await sharp(film).metadata(); films.push({ film, box, off: await off(png, film, box, width, height), bent: Math.abs(box[2] / box[3] / (m.width / m.height) - 1), png: await sharp(png).resize({ height: 200 }).jpeg({ quality: 80 }).toBuffer() });
        if (!late && touch) {
          const F = films[0], look = () => page.evaluate(() => { const v = document.querySelector('#film video'), r = v.parentNode.getBoundingClientRect(); return { shape: r.width / r.height, over: r.height > innerHeight + 1, film: v.videoWidth / v.videoHeight, poster: new URL(v.poster).pathname.replace(/^.*(?=assets)/, '') }; }), nap = (ms) => new Promise((r) => setTimeout(r, ms)), turn = async (w, h) => { await page.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await nap(900); };
          await turn(height, width); const a = await look(), p = await sharp(a.poster).metadata(); F.turned = Math.abs(a.shape / (p.width / p.height) - 1) > .03 || a.over || (p.width > p.height) !== (height > width);
          await page.evaluate(() => document.querySelector('#film .play').click()); await page.waitForFunction(() => document.querySelector('#film video').videoWidth > 0, { timeout: 15000 }); await turn(width, height); const b = await look(); F.running = Math.abs(b.shape / b.film - 1) > .03 || b.over;
        } }
      views.push(pics); await page.close();
    }
    const far = (v, most) => v.map(([n], i) => [i, n]).filter(([, n]) => n > most), pct = (v) => (Math.max(...v.map((h) => h[0])) * 100).toFixed(1), never = far(views[0], .06), halls = never.length ? never : far(views[1], .10); dark += halls.length ? 1 : 0;
    if (views[0].length) console.log((halls.length ? `x  ${name} ${width} x ${height}: ${never.length ? 'the picture never hangs right' : 'not the picture hangs there while it is on its way'} in ${halls.length} of 32 halls (hall ${halls.map((h) => h[0]).join(', ')})` : `ok ${name} ${width} x ${height}: something of the picture hangs in every hall from the first moment on`) + `, at most ${pct(views[1])} % away from it before, ${pct(views[0])} % after it has come`); if (has('all')) for (const v of [1, 0]) console.log(v ? '   before' : '   after ', views[v].map(([n]) => (n * 100).toFixed(1)).join(' '));
    if (films.length) { const [a, b] = films, wrong = [b.off > .12 && 'nothing of it hangs there while its picture is on its way', a.off > .06 && 'its picture never hangs right', a.bent > .03 && `the frame has another shape than ${a.film}`, a.box[3] > height + 1 && 'the frame is taller than the window', a.turned && 'the frame does not fit its film after a turn', a.running && 'the frame does not fit its film when the phone is turned while it runs'].filter(Boolean); dark += wrong.length ? 1 : 0; console.log(`${wrong.length ? 'x ' : 'ok'} ${name} the film at the end, frame ${a.box.slice(2).map(Math.round).join(' x ')}: ${wrong.join(', ') || 'something of it hangs there from the first moment on'}, ${(b.off * 100).toFixed(1)} % away before, ${(a.off * 100).toFixed(1)} % after`); }
    const show = !views[0].length ? [] : halls.length ? halls.toSorted((p, q) => q[1] - p[1]).slice(0, 4).map((h) => h[0]) : [0, 9, 20, 31]; rows.push([...show.flatMap((i) => [views[1][i][1], views[0][i][1]]), ...films.toReversed().map((f) => f.png)]);
  }
  await browser.close().catch(() => {});
  if (sheet) { const comp = []; let y = 0, W = 0; for (const pics of rows) { let x = 0; for (const input of pics) { comp.push({ input, left: x, top: y }); x += (await sharp(input).metadata()).width + 4; } W = Math.max(W, x); y += 204; } await sharp({ create: { width: W, height: y, channels: 3, background: '#c33' } }).composite(comp).jpeg({ quality: 84 }).toFile(sheet); console.log(sheet); }
  process.exit(dark ? 1 : 0);
}
let bad = 0, alone = sizes.length < 2; const todo = [...sizes], rows = [], again = [];
const work = async () => {
  const mine = await browser.createBrowserContext();
  for (let name; (name = todo.shift());) {
    const [width, height, deviceScaleFactor, touch, bar] = SIZES[name], page = await mine.newPage(); await page.setViewport({ width, height, deviceScaleFactor, isMobile: !!touch, hasTouch: !!touch });
    const px = (height - (bar ?? 0)) / 100;
    if (bar) { await page.setRequestInterception(true); page.on('request', async (q) => { if (q.resourceType() !== 'stylesheet' || !q.url().startsWith(base)) return q.continue(); const css = await (await fetch(q.url())).text(); q.respond({ status: 200, contentType: 'text/css', body: css.replace(/([\d.]+)svh/g, (_, n) => (n * px).toFixed(2) + 'px') }); }); }
    if (has('flat')) await page.evaluateOnNewDocument(() => sessionStorage.setItem('ray.flat', '1')); if (has('calm')) await page.evaluateOnNewDocument(() => localStorage.setItem('ray.calm', 'true'));
    await page.goto(base + 'index.html?stay', { waitUntil: 'load', timeout: 60000 }); await page.waitForFunction('window.__ready && window.__home', { timeout: 40000 });
    if (bar) await page.evaluate(async (px) => { const w = document.querySelector('#walk'); if (/svh/.test(w.style.height)) w.style.height = parseFloat(w.style.height) * px + 'px'; for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame); }, px);
    /* where it may be dark: up to the first hall, and from the film on */
    const { from, last, list, to } = await page.evaluate(() => ({ from: __home.IN * document.querySelector('#stage').offsetHeight, last: __home.stops.at(-1) * document.querySelector('#stage').offsetHeight, list: document.querySelector('#all').getBoundingClientRect().top + scrollY, to: document.querySelector('#film').getBoundingClientRect().top + scrollY - innerHeight }));
    const fine = (a, b, step) => Array.from({ length: Math.max(1, Math.round((b - a) / step)) + 1 }, (_, i, l) => a + (b - a) * i / Math.max(1, Math.round((b - a) / step))), end = fine(last, list + height * .1, height * .06), down = has('end') ? end : [...fine(from, last, height * .4), ...end, ...fine(list + height * .5, to, height)], found = [], pics = [];
    for (const [n, y] of [...down, ...down.toReversed()].entries()) {
      await page.evaluate(async (y) => { scrollTo(0, y); for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame); }, y); await new Promise((r) => setTimeout(r, 30));
      const pic = await page.screenshot({ type: 'jpeg', quality: 60 }) /* the window as it is: a part of the page would be drawn anew, and a 3D picture is empty then */, g = await sharp(pic).resize(40, 40, { fit: 'fill' }).greyscale().raw().toBuffer(), share = g.reduce((s, v) => s + (v < 14), 0) / g.length;
      let band = 0; for (let r = 0, run = 0; r < 40; r++) { run = g.subarray(r * 40, r * 40 + 40).filter((v) => v < 14).length >= 38 ? run + 1 : 0; band = Math.max(band, run); }
      if (share > .34 || band > 1) found.push([y, Math.max(share, band / 40), n >= down.length]); if (n < down.length && y >= last && y <= list + height * .1 && (n % 2 === 0)) pics.push(await sharp(pic).resize({ height: 200 }).toBuffer());
    }
    if (found.length && !alone) { again.push(name); console.log(`?  ${name}: ${found.length} black pictures while two pages were being photographed, looking again`); await page.close(); continue; }
    const run = found.filter((f) => !f[2]), span = run.length ? (Math.max(...run.map((f) => f[0])) - Math.min(...run.map((f) => f[0]))) / height : 0; bad += found.length ? 1 : 0; rows.push([name, pics]);
    console.log(found.length ? `x  ${name} ${width} x ${height}: black over ${span.toFixed(2)} screens of scrolling, ${((Math.min(...found.map((f) => f[0])) - last) / height).toFixed(2)} screens behind the last hall, up to ${(Math.max(...found.map((f) => f[1])) * 100).toFixed(0)} % of the window` : `ok ${name} ${width} x ${height}: ${down.length} places, both ways`); await page.close();
  }
};
await Promise.all([work(), work()]); if (again.length) { alone = true; todo.push(...again); await work(); } await browser.close().catch(() => {});
if (sheet) { rows.sort((a, b) => sizes.indexOf(a[0]) - sizes.indexOf(b[0])); const comp = []; let y = 0, W = 0; for (const [, pics] of rows) { let x = 0; for (const input of pics) { comp.push({ input, left: x, top: y }); x += (await sharp(input).metadata()).width + 4; } W = Math.max(W, x); y += 204; } await sharp({ create: { width: W, height: y, channels: 3, background: '#c33' } }).composite(comp).jpeg({ quality: 84 }).toFile(sheet); console.log(sheet); }
console.log(bad ? `a black box in ${bad} of ${sizes.length} sizes` : 'no black box'); process.exit(bad ? 1 : 0);
