/*
 * The giant word on the homepage, in all 32 rooms, walked forwards and backwards, in six sizes of window.
 *   node tools/word.mjs                     every size            --size phone,pane    only these
 *   node tools/word.mjs --live <address>    the published site instead of the one on 4187
 * It complains when a letter of the last word stays behind, when the word lies on the picture of the room or on the
 * sentence under it, and when it does not fit into the window.
 */
import puppeteer from 'puppeteer-core'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { ROOMS } from '../src/data.js';
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; };
const SIZES = { phone: [390, 844, 2, 1], short: [375, 600, 2, 1], pane: [646, 830, 1.25], tablet: [820, 1180, 2, 1], flat: [844, 390, 2, 1], desk: [1440, 900, 1] };
const base = opt('live', `http://localhost:${opt('port', 4187)}/`), sizes = opt('size', Object.keys(SIZES).join(',')).split(',');

/* the same two places for browsers that the other tools use */
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true }); let lock; const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
while (!lock) { for (const s of ['a', 'b']) { const f = path.join(LOCKS, s); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { try { const pid = Number(fs.readFileSync(f, 'utf8')); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } catch { /* its owner is just letting go of it */ } } } if (!lock) await new Promise((r) => setTimeout(r, 250)); }
process.on('exit', () => fs.rmSync(lock, { force: true }));

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 90000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu'] });

/* runs in the page */
async function walk(ids) {
  const frame = () => new Promise(requestAnimationFrame), out = [], order = [...ids.keys(), ...[...ids.keys()].reverse().slice(1)];
  const box = (list) => list.reduce((a, e) => { const b = e.getBoundingClientRect(); return b.width ? [Math.min(a[0], b.left), Math.min(a[1], b.top), Math.max(a[2], b.right), Math.max(a[3], b.bottom)] : a; }, [1e9, 1e9, -1e9, -1e9]);
  const over = (a, b) => { const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); return w > 0 && h > 0 ? [w, h] : null; };
  for (const [n, i] of order.entries()) {
    location.hash = ids[i]; for (let k = 0; k < 4; k++) await frame();
    document.getAnimations().forEach((a) => { if (a.effect?.target?.closest?.('#roll')) a.finish(); }); await frame(); await frame();
    const back = n >= ids.length, say = (what) => out.push({ room: ids[i], back, what }), letters = [...document.querySelectorAll('#roll .fixed path, #roll .row.on path')];
    const left = [...document.querySelectorAll('#roll .row:not(.on) path')].filter((p) => getComputedStyle(p).visibility === 'visible'); if (left.length) say(`${left.length} letters of another word are still there`);
    const word = box(letters), q = __home.row.rect(i), pic = q && [q.x, q.y, q.x + q.w, q.y + q.h]; let worst = null;
    for (const l of letters) { const o = pic && over(box([l]), pic); if (o && o[0] > 2 && o[1] > 2 && (!worst || o[0] * o[1] > worst[0] * worst[1])) worst = o; } if (worst) say(`the word lies ${Math.round(worst[1])} px on the picture`);
    for (const e of [document.querySelector('#line'), document.querySelector('#caption .btn')]) { const o = over(word, box([e])); if (o && o[1] > 1) say(`the word lies on "${e.textContent.trim().slice(0, 24)}"`); }
    if (word[0] < -1 || word[2] > innerWidth + 1 || word[1] < 0 || word[3] > innerHeight) say('the word does not fit into the window');
  }
  return out;
}

let bad = 0;
await Promise.all(sizes.map(async (name) => {
  const [width, height, deviceScaleFactor, touch] = SIZES[name], page = await browser.newPage(); await page.setViewport({ width, height, deviceScaleFactor, isMobile: !!touch, hasTouch: !!touch });
  await page.goto(base + 'index.html?stay', { waitUntil: 'load', timeout: 60000 }); await page.waitForFunction('window.__ready && window.__home && __home.row.ready', { timeout: 40000 });
  const r = await page.evaluate(walk, ROOMS.map((q) => q.id)); bad += r.length; await page.close();
  const kinds = new Map(); for (const q of r) { const k = q.what.replace(/\d+/g, 'N'); kinds.set(k, [...(kinds.get(k) ?? []), q]); }
  console.log(`${r.length ? 'x' : 'ok'} ${name} ${width} x ${height}${r.length ? '' : ': 32 words, both ways'}`); for (const [k, l] of kinds) console.log(`    ${k.replace('N', '…')}: ${l.length} times, such as ${l.slice(0, 3).map((q) => `${q.room}${q.back ? ' (going back)' : ''}: ${q.what}`).join('; ')}`);
}));
await browser.close().catch(() => {}); console.log(bad ? `${bad} things to put right` : 'the word is right everywhere'); process.exit(bad ? 1 : 0);
