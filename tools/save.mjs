/*
 * The pictures somebody can take home: a print (BRAYER), the wall (SPRAY), the lamp (RAYTRACE). An iPhone asks first and fetches the picture
 * only after the answer, so it has to be there long after the click, whole and as a PNG.
 *   node tools/save.mjs [--port 4188]
 */
import puppeteer from 'puppeteer-core'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; }, nap = (ms) => new Promise((r) => setTimeout(r, ms)), WAIT = 12;
const ROOMS = [['brayer', 'Take it home', 'Pull the print|Lay the paper'], ['spray', 'Save'], ['raytrace', 'Save']];
/* the same two places for browsers that the other tools use */
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true }); let lock; const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
while (!lock) { for (const s of ['a', 'b']) { const f = path.join(LOCKS, s); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { try { const pid = Number(fs.readFileSync(f, 'utf8')); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } catch { /* another tool was quicker */ } } } if (!lock) await nap(100); }
process.on('exit', () => fs.rmSync(lock, { force: true }));

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 90000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu'] });
/** in the page: press the first button in sight that says this */
const press = (what) => { const b = [...document.querySelectorAll('button')].find((b) => b.offsetWidth && !b.disabled && new RegExp(what).test(b.textContent)); b?.click(); return !!b; };
let right = 0; for (const [id, button, before] of ROOMS) {
  const ctx = await browser.createBrowserContext(), p = await ctx.newPage(); let say; try {
    await p.setViewport({ width: 1440, height: 900 }); await p.evaluateOnNewDocument(() => { const c = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (!this.download) return c.call(this); window.__saved = { href: this.href, name: this.download }; }; });
    await p.goto(`http://localhost:${opt('port', 4187)}/rooms/${id}.html`, { waitUntil: 'load' }); await p.waitForFunction('document.body.classList.contains("lit")', { timeout: 60000 }); await nap(2500);
    if (id === 'raytrace') { await p.evaluate(() => scrollTo(0, 1e9)); await nap(3500); } let ok = false; for (let i = 0; i < 16 && !(ok = await p.evaluate(press, button)); i++) { if (before) await p.evaluate(press, before); await nap(1000); } if (!ok) throw new Error(`no button "${button}"`);
    await nap(WAIT * 1000); say = await p.evaluate(async () => { const s = window.__saved; if (!s) return 'X nothing came'; try { const b = await (await fetch(s.href)).blob(), i = await createImageBitmap(b); return `${b.type === 'image/png' && i.width > 600 ? 'ok' : 'X'} ${s.name}, ${i.width} x ${i.height}, ${Math.round(b.size / 1024)} kB`; } catch { return `X ${s.name} is gone`; } });
  } catch (e) { say = 'X ' + e.message.slice(0, 120); }
  right += say.startsWith('ok'); console.log(say.startsWith('ok') ? `ok ${id}: ${say.slice(3)}, still there after ${WAIT} s` : `X  ${id}: ${say.slice(2)}`); await ctx.close();
}
await browser.close(); console.log(`${right} of ${ROOMS.length} right`); process.exit(right === ROOMS.length ? 0 : 1);
