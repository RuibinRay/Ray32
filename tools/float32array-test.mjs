/*
 * The honest test for room 20: draw on the real page with a real mouse and read what the page says.
 *   node tools/float32array-test.mjs                 the neat hand, three drawings of every sign
 *   node tools/float32array-test.mjs --hand quick    another hand (neat, quick, block, child, loopy, wild, odd), or `other` for things that are not signs
 *   ... --seed 8                                     other sizes, places, angles and bends for the same hand
 *   node tools/float32array-test.mjs --fast 40       no browser: every hand, forty times each, through the room's own code
 *   ... --sheet                                      also save a picture of every mistake to %TEMP%/ray32-shots
 * The drawings below were written by hand as SVG paths. The training script never saw them and draws in another way.
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const HANDS = {
  neat: {
    0: 'M50 6C22 6 14 34 14 52C14 78 28 95 50 95C74 95 86 74 86 50C86 26 74 6 48 7',
    1: 'M34 24L54 6L54 95',
    2: 'M18 28C20 10 36 5 50 6C70 7 80 20 78 34C75 54 40 72 16 94L84 94',
    3: 'M20 14C36 2 74 2 74 26C74 44 56 48 42 48C62 48 82 54 82 73C82 97 40 102 16 84',
    4: 'M62 6L14 66L88 66M64 38L64 96',
    5: 'M78 8L32 8L26 46C44 36 80 38 80 66C80 94 42 102 18 84',
    6: 'M68 6C40 16 18 44 18 68C18 88 32 96 50 96C70 96 82 84 82 70C82 54 68 46 52 46C34 46 20 58 18 72',
    7: 'M14 10L84 10L42 95',
    8: 'M70 20C64 2 26 2 28 24C30 44 76 48 78 72C80 100 18 100 20 72C22 48 72 46 72 22',
    9: 'M76 30C74 8 52 4 38 8C18 14 16 44 34 50C54 56 76 42 76 28C78 52 74 78 60 96',
    R: 'M20 96L20 8C52 0 78 8 76 28C74 48 44 52 22 50L80 96',
    A: 'M12 96L50 6L88 96M27 64L74 64',
    Y: 'M14 8L50 50L86 8M50 50L50 96',
  },
  quick: {
    0: 'M62 8C34 2 10 40 16 72C20 98 52 100 70 70C86 42 82 12 56 10',
    1: 'M58 4C54 34 48 66 42 97',
    2: 'M26 22C34 4 76 -2 76 24C76 50 34 74 14 90C30 80 52 96 86 88',
    3: 'M30 10C48 2 80 6 72 26C66 42 50 44 44 45C60 46 76 56 68 76C60 96 28 100 10 88',
    4: 'M48 6C40 26 26 48 14 62C34 62 62 60 88 56M70 28C64 52 58 76 56 98',
    5: 'M86 6C70 8 54 8 40 8C36 22 32 34 28 44C48 34 76 44 70 68C64 92 34 100 12 90',
    6: 'M72 4C46 18 20 52 22 76C24 98 56 98 66 78C74 60 58 50 44 56C32 62 24 72 22 80',
    7: 'M20 14C42 8 64 10 88 8C70 34 50 62 40 96',
    8: 'M78 14C60 -2 30 8 38 28C46 46 72 52 66 76C60 98 18 98 22 74C26 52 74 40 80 14',
    9: 'M80 22C72 2 34 4 28 28C24 50 60 52 78 24C76 48 66 74 50 98',
    R: 'M28 6C24 36 20 66 14 96M22 10C50 -2 88 8 78 30C70 48 44 52 26 52C44 62 62 80 84 94',
    A: 'M8 96C24 66 42 34 58 4C64 34 72 66 80 96M24 62C42 58 60 58 80 60',
    Y: 'M20 6C26 24 36 40 52 44M88 4C74 32 52 66 36 98',
  },
  block: {
    0: 'M30 6L70 6L84 30L84 72L70 95L30 95L16 72L16 30L30 6',
    1: 'M30 26L52 6L52 94M28 94L76 94',
    2: 'M16 22L34 6L66 6L80 24L80 38L18 94L84 94',
    3: 'M18 8L78 8L44 42L78 60L78 80L60 94L18 94',
    4: 'M24 6L24 54L82 54M66 6L66 94',
    5: 'M78 6L22 6L22 44L62 44L80 58L80 80L64 94L18 94',
    6: 'M74 6L40 6L18 36L18 80L32 94L66 94L80 80L80 60L66 48L20 48',
    7: 'M16 6L82 6L52 50L52 94',
    8: 'M32 6L68 6L78 18L78 34L64 46L34 46L20 34L20 18L32 6M34 46L16 60L16 80L30 94L70 94L84 80L84 60L64 46',
    9: 'M80 46L34 46L18 34L18 18L32 6L66 6L80 18L80 94',
    R: 'M18 94L18 6L66 6L80 18L80 36L66 48L18 48M48 48L82 94',
    A: 'M14 94L14 34L34 6L66 6L86 34L86 94M14 58L86 58',
    Y: 'M14 6L14 30L50 54L86 30L86 6M50 54L50 94',
  },
  child: {
    0: 'M52 10C80 4 92 30 90 52C90 80 66 92 44 90C20 88 8 66 12 44C14 24 30 8 56 12L60 16',
    1: 'M50 8C52 30 47 60 51 94',
    2: 'M22 34C14 10 44 2 62 10C84 22 70 46 54 60C44 70 30 80 22 92C40 88 66 96 88 90',
    3: 'M16 20C30 4 62 6 62 24C62 38 48 44 36 44C58 42 78 58 74 74C68 96 30 98 10 78',
    4: 'M30 8C28 26 24 44 20 56C40 58 62 54 84 56M58 30C60 52 56 76 58 96',
    5: 'M30 12C28 26 28 36 26 46C46 36 74 46 74 66C74 90 40 96 14 84M28 12C46 14 62 10 84 12',
    6: 'M56 6C36 20 20 50 22 72C24 96 72 100 76 74C78 54 44 48 26 68',
    7: 'M12 16C36 12 60 16 84 12C74 40 60 66 52 94M40 52C52 50 66 52 78 50',
    8: 'M50 8C30 8 26 40 48 42C72 44 74 10 50 8M48 42C18 44 16 92 50 94C86 94 82 44 50 42',
    9: 'M64 12C40 4 20 22 28 38C38 54 70 46 70 20C72 42 70 68 72 94',
    R: 'M22 10C20 40 24 66 20 92M20 12C44 4 76 12 70 30C66 46 42 52 24 52M40 52C54 64 66 80 82 92',
    A: 'M50 8C38 36 24 66 10 90M52 10C62 38 76 64 90 92M30 60C44 64 58 58 72 62',
    Y: 'M16 10C24 28 38 42 50 52C62 40 74 26 82 8M50 52C48 66 52 80 50 94',
  },
  loopy: {
    0: 'M56 8C24 4 10 40 18 66C26 96 66 100 80 68C92 38 78 8 50 10C42 10 40 18 48 22',
    1: 'M30 30C40 24 50 14 56 4C54 36 52 66 50 90C48 96 56 98 66 92',
    2: 'M18 30C20 4 72 -4 78 24C82 50 44 66 26 84C14 96 10 82 24 80C44 78 60 100 88 84',
    3: 'M22 18C34 0 76 2 72 28C68 46 44 44 42 48C46 44 84 48 80 74C76 102 24 100 16 78C14 70 24 70 26 78',
    4: 'M22 8C20 26 18 42 20 54C36 58 60 54 82 50M66 14C66 40 64 66 58 96',
    5: 'M74 8C58 12 42 10 32 10C30 24 28 36 24 48C44 34 78 42 76 68C74 96 30 100 16 84C12 78 20 74 24 80',
    6: 'M74 10C48 6 22 40 20 66C20 94 60 102 72 80C80 60 56 48 40 58C30 64 28 76 36 82',
    7: 'M16 20C18 10 24 10 30 14C48 20 66 16 84 8C72 38 54 62 48 96M34 54C48 50 60 50 72 50',
    8: 'M56 48C30 40 26 8 52 6C80 6 76 38 52 48C24 58 18 94 50 96C84 96 82 58 52 46',
    9: 'M74 20C60 0 26 8 26 30C28 54 66 52 74 26C76 50 76 72 66 86C56 100 36 98 30 88',
    R: 'M24 96C26 66 26 36 26 10C30 2 76 0 76 26C76 48 44 52 28 52C46 50 58 78 72 90C78 96 86 94 90 86',
    A: 'M10 94C30 70 44 36 52 6C58 36 70 72 88 94M22 66C34 54 46 76 78 60',
    Y: 'M14 10C18 34 34 52 52 48C68 44 78 26 84 6C80 40 70 78 46 96C36 100 30 92 36 86',
  },
  wild: {
    0: 'M70 4C40 10 14 50 20 80C26 100 56 90 72 62C84 36 88 10 68 4',
    1: 'M70 4L30 98',
    2: 'M34 20C52 0 88 8 76 34C64 58 26 78 8 94C30 88 56 92 76 92',
    3: 'M36 8L84 6L52 40C78 42 78 72 54 86C38 96 16 94 6 84',
    4: 'M56 4C44 28 28 48 10 64L80 60M74 34C66 56 56 78 46 98',
    5: 'M90 6L46 10L32 42C56 34 74 50 62 72C50 94 20 96 6 82',
    6: 'M84 4C50 22 20 54 18 78C18 98 46 96 60 80C72 62 54 52 38 64',
    7: 'M26 12L92 8C72 36 46 66 34 98',
    8: 'M84 14C66 0 40 12 46 30C52 48 64 52 54 74C44 96 10 96 16 76C24 54 70 44 86 16',
    9: 'M84 20C74 4 44 10 38 30C36 50 64 48 82 22C74 50 60 76 44 98',
    R: 'M40 6C32 36 22 66 12 96M30 10C60 -4 96 6 84 28C74 46 48 50 30 50C44 60 56 78 66 94',
    A: 'M4 96C30 66 56 34 76 4C76 36 76 66 78 96M30 66L80 62',
    Y: 'M30 6C34 24 42 38 54 44M94 4C74 32 44 70 20 98',
  },
  odd: {
    0: 'M50 6C20 6 14 40 14 52C14 80 30 95 50 95C76 95 86 70 86 50C86 24 72 6 50 6M78 10L24 92',
    1: 'M42 6L58 94',
    2: 'M16 36C16 2 84 2 82 34C80 60 40 70 18 94C40 78 60 80 86 94',
    3: 'M18 8L80 8L46 40C90 40 94 94 46 94C30 94 18 86 12 78',
    4: 'M70 96L70 4L8 70L94 70',
    5: 'M30 8L26 48C60 34 84 52 78 74C70 100 26 96 14 82M30 8L84 4',
    6: 'M60 4C30 30 16 60 20 78C26 100 74 98 76 72C76 50 34 46 22 70',
    7: 'M14 22L16 8L86 8L44 94M32 52L74 48',
    8: 'M50 6C24 6 24 46 50 46C76 46 76 6 50 6M50 46C14 46 14 96 50 96C86 96 86 46 50 46',
    9: 'M78 24C78 0 24 0 24 26C24 54 78 50 78 24L78 70C78 100 36 102 24 86',
    R: 'M20 96L20 6M20 6C90 -6 96 52 20 50M42 50C60 56 66 96 88 94',
    A: 'M10 96C10 50 26 6 50 6C74 6 90 50 90 96M14 60L86 60',
    Y: 'M50 96L50 52L12 6M50 52L88 6',
  },
  other: {
    heart: 'M50 92C10 60 4 30 22 14C38 4 50 20 50 32C50 20 64 4 80 14C96 30 90 60 50 92',
    star: 'M50 6L74 94L8 36L92 36L26 94L50 6',
    spiral: 'M50 50C58 42 66 54 56 62C40 72 28 54 36 38C50 16 82 30 80 58C76 92 24 96 14 58C8 24 40 2 66 8',
    E: 'M80 8L20 8L20 92L82 92M20 50L68 50',
    M: 'M12 92L20 8L50 60L80 8L88 92',
    S: 'M80 18C64 0 22 6 24 28C26 50 78 46 80 72C80 98 30 100 14 80',
    smile: 'M50 4C8 4 4 96 50 96C96 96 92 4 50 4M34 36L34 40M66 36L66 40M28 62C40 80 60 80 72 62',
    house: 'M16 94L16 44L50 8L84 44L84 94L16 94M42 94L42 66L58 66L58 94',
    wave: 'M6 50C16 20 26 20 36 50C46 80 56 80 66 50C74 24 84 24 94 50',
    hash: 'M34 8L28 92M70 8L64 92M8 36L92 34M6 66L90 64',
    question: 'M24 26C26 2 78 2 76 30C74 50 50 48 50 70M50 90L50 93',
    X: 'M12 8L88 92M88 8L12 92',
  },
};

const argv = process.argv.slice(2), arg = (k) => { const i = argv.indexOf('--' + k); return i < 0 ? null : argv[i + 1]; };
const hands = [arg('hand') || 'neat'], sheet = argv.includes('--sheet'), OUT = path.join(os.tmpdir(), 'ray32-shots');

/* every stroke as points about 5 units apart */
const points = (d) => {
  const out = []; let s = null, x = 0, y = 0; const put = (a, b) => { s.push([a, b]); x = a; y = b; };
  for (const [, c, v] of d.matchAll(/([MLC])([^MLC]*)/g)) {
    const n = v.trim().split(/[\s,]+/).map(Number);
    if (c === 'M') { s = []; out.push(s); put(n[0], n[1]); }
    if (c === 'L') { const [a, b] = [x, y], k = Math.max(1, Math.round(Math.hypot(n[0] - a, n[1] - b) / 5)); for (let i = 1; i <= k; i++) put(a + (n[0] - a) * i / k, b + (n[1] - b) * i / k); }
    if (c === 'C') { const [a, b] = [x, y], k = 14; for (let i = 1; i <= k; i++) { const t = i / k, u = 1 - t; put(u * u * u * a + 3 * u * u * t * n[0] + 3 * u * t * t * n[2] + t * t * t * n[4], u * u * u * b + 3 * u * u * t * n[1] + 3 * u * t * t * n[3] + t * t * t * n[5]); } }
  }
  return out;
};
let seed = +(arg('seed') || 7); const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/* a drawing in a size of its own, turned and bent a little, by a hand that shakes. Units: the height of the pad on the screen */
const vary = (d, k, px) => {
  const s = [.78, .58, .44][k] / 100, turn = (rnd() - .5) * .24, ox = (rnd() - .5) * [.1, .24, .34][k], oy = (rnd() - .5) * [.06, .2, .3][k], wide = .8 + rnd() * .3, co = Math.cos(turn), si = Math.sin(turn), bend = [0, 1, 2, 3].map(() => [(rnd() - .5) * 9, .02 + rnd() * .05, rnd() * 6.3]), wave = ([m, f, p], v) => m * Math.sin(v * f + p), shake = 2.4 / px;
  return points(d).map((l) => l.map(([x, y]) => { const a = (x + wave(bend[0], y) + wave(bend[1], x) - 50) * wide * s, b = (y + wave(bend[2], x) + wave(bend[3], y) - 50) * s; return [ox + a * co - b * si + (rnd() - .5) * shake, oy + a * si + b * co + (rnd() - .5) * shake]; }));
};

if (arg('fast')) {
  const root = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')).replaceAll('%20', ' '), '..'), code = fs.readFileSync(path.join(root, 'src/rooms/float32array.js'), 'utf8').replace(/\r\n/g, '\n'), part = code.slice(code.indexOf('class Net {'), code.indexOf('/* a pen line through control points */'));
  const { Net, see } = new Function('clamp', part + 'return { Net, see };')((v, a = 0, b = 1) => Math.min(b, Math.max(a, v))), net = new Net(JSON.parse(fs.readFileSync(path.join(root, 'assets/float32array/net.json'), 'utf8')), new Int8Array(fs.readFileSync(path.join(root, 'assets/float32array/net.bin')))), NAMES = [...'0123456789RAY?']; let right = 0, total = 0;
  /* the desk leans back, so what is square on the screen is 1.24 times as tall on the paper */
  for (const hand of Object.keys(HANDS)) { let r = 0, n = 0; const bad = {}; for (let i = 0; i < +arg('fast'); i++) for (const [sign, d] of Object.entries(HANDS[hand])) for (let k = 0; k < 3; k++) { see(vary(d, k, 330).map((l) => l.flatMap(([x, y]) => [x, y * 1.24])), net.x); net.run(); let b = 0; for (let c = 1; c < 14; c++) if (net.out[c] > net.out[b]) b = c; n++; if (NAMES[b] === (hand === 'other' ? '?' : sign)) r++; else bad[sign + ' as ' + NAMES[b]] = (bad[sign + ' as ' + NAMES[b]] || 0) + 1; } if (hand !== 'other') { right += r; total += n; } console.log(`${hand}: ${r} of ${n} (${(r / n * 100).toFixed(2)}%)  ${Object.entries(bad).sort((p, q) => q[1] - p[1]).slice(0, 7).map(([w, c]) => w + ' ' + c).join(', ')}`); }
  console.log(`all signs: ${right} of ${total}, wrong once in ${(total / Math.max(1, total - right)).toFixed(0)}`); process.exit(0);
}

/* the same two browser slots as tools/shot.mjs */
const LOCKS = path.join(os.tmpdir(), 'ray32-locks'); fs.mkdirSync(LOCKS, { recursive: true }); let lock; const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
while (!lock) { for (const slot of ['a', 'b']) { const f = path.join(LOCKS, slot); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; break; } catch { const pid = Number(fs.existsSync(f) && fs.readFileSync(f, 'utf8')); if (pid && !alive(pid)) fs.rmSync(f, { force: true }); } } if (!lock) await new Promise((r) => setTimeout(r, 250)); }
const release = () => { if (lock) { fs.rmSync(lock, { force: true }); lock = null; } }; process.on('exit', release); setTimeout(() => { console.log('! stopped after 110 s'); release(); process.exit(2); }, 110000);

const browser = await puppeteer.launch({ timeout: 120000, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu', '--window-size=1440,900'] });
const page = await browser.newPage(); await page.setViewport({ width: 1440, height: 900 }); page.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 300)));
await page.goto('http://localhost:4187/rooms/float32array.html', { waitUntil: 'load' }); await page.waitForFunction('window.__ready && window.__room', { timeout: 30000 }); await page.evaluate('__room.stopPilot()'); await sleep(400);

let right = 0, total = 0; const wrong = [];
for (const hand of hands) {
  let r = 0, n = 0;
  for (const [sign, d] of Object.entries(HANDS[hand])) for (let k = 0; k < (hand === 'other' ? 2 : 3); k++) {
    await page.click('.net .chip'); await sleep(330);
    const [cx, cy, size] = await page.evaluate('(() => { const a = __room.spot(.5, .5), b = __room.spot(.5, 0), c = __room.spot(.5, 1); return [a[0], a[1], c[1] - b[1]]; })()');
    for (const stroke of vary(d, k, size)) { let first = true; for (const [x, y] of stroke) { await page.mouse.move(cx + x * size, cy + y * size); if (first) { await page.mouse.down(); first = false; } await sleep(5); } await page.mouse.up(); await sleep(24); }
    await sleep(90); const [says, sure] = await page.evaluate('[__room.answer, __room.sure]'), ok = says === (hand === 'other' ? '?' : sign); n++; if (ok) r++; else { wrong.push(`${hand} ${sign} #${k} read as ${says} (${Math.round(sure * 100)}%)`); if (sheet) await page.screenshot({ path: path.join(OUT, `f32-wrong-${hand}-${sign}-${k}.jpg`), type: 'jpeg', quality: 80, clip: { x: cx - size * .75, y: cy - size * .6, width: size * 1.5, height: size * 1.2 } }); }
  }
  console.log(`${hand}, seed ${arg('seed') || 7}: ${r} of ${n} right`); right += r; total += n;
}
console.log(`all: ${right} of ${total} right (${(right / total * 100).toFixed(1)}%)`); for (const w of wrong) console.log('  ' + w);
await browser.close(); release(); process.exit(0);
