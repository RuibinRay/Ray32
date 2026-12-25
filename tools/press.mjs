/*
 * Press everything in a room and look whether its words can still be read afterwards, and whether every control is still
 * inside the window with nothing lying on it. A button that turns the paper black and leaves the words black makes a
 * black page, and no look at the first view of a room will find it.
 *   node tools/press.mjs all --part 1/4                 a quarter of the rooms at desktop size
 *   node tools/press.mjs grayscale tray --phone          these rooms on a phone
 *   node tools/press.mjs all --part 1/3 --size flat      in another window; the sizes stand in legible.mjs
 *   --port 4188  the packed site       --base https://…  the published one       --sheet x.jpg    also a sheet with every room after every press
 * A room that is scrolled is looked at in nine places on its way. Not pressed: camera, own pictures, saving, copying, links.
 * Only the site's own words count (header, label, controls). What an exhibit does with its words is its own affair.
 */
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { ROOMS } from '../src/data.js';
import { SIZES, collect, HIDE, contrast } from './legible.mjs';

sharp.cache(false);
const args = process.argv.slice(2), take = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args.splice(i, 2)[1]; }, base = take('base', `http://localhost:${take('port', 4187)}/`), part = take('part', '1/1'), sheet = take('sheet'), size = take('size', args.includes('--phone') ? 'phone' : 'windows'), phone = SIZES[size].height > SIZES[size].width, names = args.filter((a) => !a.startsWith('--'));
const [k, of] = part.split('/').map(Number), ids = (names.includes('all') || !names.length ? ROOMS.map((r) => r.id) : names).filter((_, i) => i % of === k - 1), V = { ...SIZES[size], deviceScaleFactor: 1 }, sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));

/* the same two places for browsers that the other tools use */
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true }); let lock; const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
while (!lock) { for (const slot of ['a', 'b']) { const f = path.join(LOCKS, slot); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { try { const pid = Number(fs.readFileSync(f, 'utf8')); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } catch { /* its owner is just letting go of it */ } } } if (!lock) await sleep(.25); }
process.on('exit', () => fs.rmSync(lock, { force: true }));
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 40000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu', '--autoplay-policy=no-user-gesture-required'] });

/* runs in the page: what there is to press, a few of each kind */
const buttons = () => {
  const kinds = {}, out = []; window.__press = [];
  for (const e of document.querySelectorAll('button, [role=button], [role=radio]')) {
    if (e.closest('.top, .spectrum, .label, .next, .how, #how, [aria-hidden=true]') || e.disabled) continue; const b = e.getBoundingClientRect(), s = getComputedStyle(e), t = (e.getAttribute('aria-label') || e.textContent || e.title || '').trim().replace(/\s+/g, ' ');
    if (b.width < 6 || b.bottom < 0 || b.top > innerHeight || b.right < 0 || b.left > innerWidth || s.visibility === 'hidden' || +s.opacity < .05 || /camera|picture|photo|save|copy|download|share|tilt|trailer/i.test(t)) continue;
    const kind = e.className + '|' + (e.parentElement?.className || ''); kinds[kind] = (kinds[kind] || 0) + 1; if (kinds[kind] > 8) continue; window.__press.push(e); out.push(t.slice(0, 22) || e.className || 'button');
  }
  return { list: out.slice(0, 14), scroll: document.body.hasAttribute('data-scroll') ? document.scrollingElement.scrollHeight - innerHeight : 0 };
};
const look = async (page) => {
  const words = (await page.evaluate(collect)).words.filter((w) => w.g !== '.spectrum' && w.g !== 'page'), css = await page.addStyleTag({ content: HIDE }), shot = await page.screenshot({ type: 'jpeg', quality: 92 }); await css.evaluate((e) => e.remove());
  /* the middle of a word's contrast: below 2 it cannot be read, whatever lies at its edges */
  return (await contrast(shot, words, V.deviceScaleFactor)).filter((w) => w.mid < 2 && w.o > .3).map((w) => `${w.g} "${w.t}" ${w.mid.toFixed(1)}`);
};
/* runs in the page: controls that stick out of the window or have something lying on them. A list that scrolls may hide its ends */
const blocked = () => {
  const out = []; for (const e of document.querySelectorAll('button, a[href], input, select, textarea, [role=button], [role=slider]')) {
    if (e.closest('.spectrum, .skip, [aria-hidden=true], [inert]') || e.disabled) continue; let o = 1, gone = false; for (let n = e; n && n.nodeType === 1; n = n.parentElement) { const s = getComputedStyle(n); if (s.display === 'none' || s.visibility === 'hidden' || (n === e && s.pointerEvents === 'none')) gone = true; o *= +s.opacity; } if (gone || o < .3) continue;
    const b = e.getBoundingClientRect(); if (b.width < 6 || b.height < 6) continue; let list = null; for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(n).overflowX + getComputedStyle(n).overflowY)) { list = n.getBoundingClientRect(); break; }
    const name = (e.getAttribute('aria-label') || e.textContent || e.placeholder || e.className).trim().replace(/\s+/g, ' ').slice(0, 26);
    if (list) { if (b.right < list.left + 8 || b.left > list.right - 8 || b.bottom < list.top + 8 || b.top > list.bottom - 8) continue; } else if (b.right < 0 || b.left > innerWidth || b.bottom < 0 || b.top > innerHeight) continue; else if (b.left < -2 || b.right > innerWidth + 2 || b.top < -2 || b.bottom > innerHeight + 2) { out.push(`"${name}" sticks out of the window (${Math.round(b.left)} to ${Math.round(b.right)} of ${innerWidth}, ${Math.round(b.top)} to ${Math.round(b.bottom)} of ${innerHeight})`); continue; }
    if (!e.closest('.top, .label, #ui, .next')) continue;
    /* the part that shows, down to the strip of 32 colours: at least two thirds of it have to answer */
    const x0 = Math.max(0, b.left, list ? list.left : 0) + 2, x1 = Math.min(innerWidth, b.right, list ? list.right : 1e9) - 2, y0 = Math.max(0, b.top, list ? list.top : 0) + 2, y1 = Math.min((document.querySelector('.spectrum')?.getBoundingClientRect().top || innerHeight) - 1, b.bottom, list ? list.bottom : 1e9) - 2; if (x1 - x0 < 8) continue; if (y1 - y0 < Math.min(14, b.height * .6 - 4)) { out.push(`"${name}" shows only ${Math.round(y1 - y0 + 4)} px`); continue; }
    let hit = 0, top = null; for (let i = 0; i < 25; i++) { const t = document.elementFromPoint(x0 + (x1 - x0) * (i % 5 + .5) / 5, y0 + (y1 - y0) * (Math.floor(i / 5) + .5) / 5); if (!t || t === e || e.contains(t) || (e.labels && [...e.labels].some((l) => l.contains(t)))) hit++; else top = t; } if (hit < 17) out.push(`"${name}" is covered (${100 - hit * 4} %) by ${top.tagName.toLowerCase()}${top.id ? '#' + top.id : ''}${top.className?.baseVal === undefined && top.className ? '.' + String(top.className).split(' ')[0] : ''}`);
  }
  return out;
};
const rows = []; let bad = 0;
async function one(id) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), row = [id], err = []; page.on('pageerror', (e) => err.push('error: ' + String(e.message).slice(0, 120))); await page.setViewport(V);
  const state = async (name) => {
    const seen = async () => (sheet ? page.screenshot({ type: 'jpeg', quality: 70 }) : null); let a = await look(page); if (a.length) { await sleep(.9); const b = new Set((await look(page)).map((s) => s.replace(/ [\d.]+$/, ''))); a = a.filter((s) => b.has(s.replace(/ [\d.]+$/, ''))); }
    const c = await page.evaluate(blocked); row.push([name, await seen(), a.length + c.length]); if (a.length) { bad++; console.log(`X ${id} after "${name}": cannot be read: ${[...new Set(a)].slice(0, 5).join(', ')}`); } for (const s of c.slice(0, 4)) { bad++; console.log(`X ${id} after "${name}": ${s}`); }
  };
  try {
    await page.goto(`${base}rooms/${id}.html`, { waitUntil: 'domcontentloaded', timeout: 30000 }); await page.waitForFunction(() => document.body.classList.contains('lit') || document.body.classList.contains('filmed') || (performance.now() > 6000 && window.__ready !== false), { timeout: 20000 }); await sleep(1.3);
    await state('start'); const { list, scroll } = await page.evaluate(buttons);
    for (let i = 0; i < list.length; i++) { if (!(await page.evaluate((i) => { const e = window.__press[i]; if (!e?.isConnected || !e.offsetWidth) return false; e.click(); return true; }, i))) continue; await sleep(1.15); if (!page.url().includes(`rooms/${id}.html`)) { console.log(`X ${id}: "${list[i]}" left the page for ${page.url()}`); bad++; break; } await state(list[i]); }
    if (scroll > 40) for (let i = 1; i <= 8; i++) { await page.evaluate((y) => scrollTo(0, y), scroll * i / 8); await sleep(1.5); await state(`${Math.round(i / 8 * 100)} % of the way`); }
  } catch (e) { err.push('could not finish: ' + String(e.message).slice(0, 140)); }
  for (const e of new Set(err)) { bad++; console.log(`X ${id}: ${e}`); } console.log(`${id}: ${row.length - 1} states`); rows.push(row); await ctx.close().catch(() => {});
}
const queue = [...ids]; await Promise.all([0, 1].map(async () => { while (queue.length) await one(queue.shift()); }));
if (sheet) {
  const w = phone ? 118 : 232, h = Math.round(w * V.height / V.width), cols = Math.max(...rows.map((r) => r.length)) - 1, text = (s, W, c = '#111') => Buffer.from(`<svg width="${W}" height="15"><text x="2" y="11" font-family="Segoe UI" font-size="10.5" fill="${c}">${String(s).replace(/[&<>]/g, ' ')}</text></svg>`), comp = [];
  rows.sort((a, b) => ids.indexOf(a[0]) - ids.indexOf(b[0])); for (const [y, r] of rows.entries()) for (const [x, [name, pic, n]] of r.slice(1).entries()) { comp.push({ input: await sharp(pic).resize(w, h).toBuffer(), left: x * (w + 3), top: y * (h + 18) + 15 }, { input: text(x ? name : `${r[0]}: ${name}`, w, n ? '#d00' : '#111'), left: x * (w + 3), top: y * (h + 18) }); }
  await sharp({ create: { width: cols * (w + 3), height: rows.length * (h + 18), channels: 3, background: '#e4e4e4' } }).composite(comp).jpeg({ quality: 80 }).toFile(sheet);
}
console.log(bad ? `${bad} faults` : `no fault in ${ids.length} rooms`); await browser.close(); process.exit(bad ? 1 : 0);
