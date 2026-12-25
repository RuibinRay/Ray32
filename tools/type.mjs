/*
 * The keyboard of a phone. In browsers inside other apps, in Firefox and on older Android phones it makes the window itself lower, to about half:
 * the field somebody types in has to stay in sight, in use and off the menu, what is typed has to arrive, and afterwards everything stands where it stood.
 *   node tools/type.mjs [room …] [--port 4188] [--sheet x.jpg]
 * What the other rooms look like in half a window (a second app has the rest): node tools/check.mjs all --size half
 */
import puppeteer from 'puppeteer-core'; import sharp from 'sharp'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv.splice(i, 2)[1]; }, nap = (ms) => new Promise((r) => setTimeout(r, ms)), base = `http://localhost:${opt('port', 4187)}/`, sheet = opt('sheet');
/* the room, its field, and what is tapped before the field. DEFRAY: the finished design, then a person, then their name */
const FIELDS = [['pray', '.wish-in'], ['portray', '.sand-word'], ['disarray', '.heap-word'], ['defray', '.nm', '.names button:nth-child(3)', '.face'], ['cathode-ray', '.crt-keys']].filter(([id]) => !argv.length || argv.includes(id)), SIZES = [[390, 664, 360], [360, 640, 340], [412, 780, 440]];

/* the same two places for browsers that the other tools use */
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true }); let lock; const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
while (!lock) { for (const s of ['a', 'b']) { const f = path.join(LOCKS, s); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { try { const pid = Number(fs.readFileSync(f, 'utf8')); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } catch { /* another tool was quicker */ } } } if (!lock) await nap(100); }
process.on('exit', () => fs.rmSync(lock, { force: true }));

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 90000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu'] });
/** in the page: where the field is, whether it is in use, and what lies on it */
const where = (field) => {
  const e = document.querySelector(field); if (!e) return null; const b = e.getBoundingClientRect(), on = []; for (const q of document.querySelectorAll('.top a, .top button, .label h1, .label .btn, .next')) { const r = q.getBoundingClientRect(); if (r.width && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top) on.push(q.className || q.textContent.trim().slice(0, 14)); }
  return { x: b.x, y: b.y, w: b.width, h: b.height, use: document.activeElement === e, H: innerHeight, W: innerWidth, on, scroll: scrollX + scrollY };
};
const pics = [], one = async ([id, field, ...first], [W, H, K]) => {
  const ctx = await browser.createBrowserContext(), p = await ctx.newPage(), size = async (h) => { await p.setViewport({ width: W, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await nap(900); }, bad = [], keep = async () => sheet && pics.push(await p.screenshot()); try {
    await size(H); await p.goto(`${base}rooms/${id}.html`, { waitUntil: 'load' }); await p.waitForFunction('document.body.classList.contains("lit")', { timeout: 60000 }).catch(() => {}); await nap(900); for (const f of first) { await p.tap(f); await nap(1500); }
    const a = await p.evaluate(where, field); if (!a) throw new Error('there is no ' + field); await p.touchscreen.tap(a.x + a.w / 2, a.y + a.h / 2); await nap(300); if (!(await p.evaluate(where, field)).use) bad.push('a tap does not open it'); await keep();
    await size(K); const b = await p.evaluate(where, field); await keep(); if (b.y < 0 || b.y + b.h > b.H || b.x < 0 || b.x + b.w > b.W) bad.push(`with the keyboard it stands at ${Math.round(b.y)} to ${Math.round(b.y + b.h)} of ${b.H}`); if (!b.use) bad.push('the keyboard took it out of use'); if (b.on.length && id !== 'cathode-ray') bad.push('it lies on ' + b.on.join(', '));
    await p.keyboard.type('Hi'); await nap(200); const text = await p.evaluate((f) => document.querySelector(f).value, field); if (!/hi/i.test(text)) bad.push(`what was typed did not arrive: "${text.slice(0, 20)}"`);
    await size(H); const c = await p.evaluate(where, field); await keep(); if (Math.abs(c.y - a.y) > 2 || Math.abs(c.x - a.x) > 2 && id !== 'defray' || c.scroll !== a.scroll) bad.push(`afterwards it stands at ${Math.round(c.x)}, ${Math.round(c.y)} and not at ${Math.round(a.x)}, ${Math.round(a.y)}`);
  } catch (e) { bad.push('could not finish: ' + e.message.slice(0, 100)); }
  console.log(`${bad.length ? 'X ' : 'ok'} ${id} ${W}x${H}, ${K} left${bad.length ? ': ' + bad.join('; ') : ''}`); await ctx.close(); return !bad.length;
};
let right = 0; for (const f of FIELDS) for (const s of SIZES) right += await one(f, s); await browser.close(); console.log(`${right} of ${FIELDS.length * SIZES.length} right`);
if (sheet) { const w = 220, h = Math.max(...SIZES.map(([W, H]) => Math.round(w * H / W))) + 6, C = 9; await sharp({ create: { width: C * (w + 6), height: Math.ceil(pics.length / C) * h, channels: 3, background: '#f0f' } }).composite(await Promise.all(pics.map(async (b, i) => ({ input: await sharp(b).resize(w).toBuffer(), left: (i % C) * (w + 6), top: Math.floor(i / C) * h })))).jpeg({ quality: 82 }).toFile(sheet); }
process.exit(right === FIELDS.length * SIZES.length ? 0 : 1);
