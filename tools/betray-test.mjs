/*
 * Checks what BETRAY says, without a browser:  node tools/betray-test.mjs
 * Real user agent and graphics strings go in, sentences come out; then invented hands move a pointer and the page has to read them right.
 */
import { tell, EXAMPLE, gpuName, fromAgent, place, hourRemark } from '../src/rooms/betray/facts.js';
import { Watcher, MM, pace, secs, metres } from '../src/rooms/betray/watch.js';
import { Log, wordLine, tiltLine } from '../src/rooms/betray/log.js';
import { wrap } from '../src/rooms/betray/paper.js';
let n = 0; const bad = [], is = (what, got, want) => { n++; const ok = typeof want === 'function' ? want(got) : JSON.stringify(got) === JSON.stringify(want); if (!ok) bad.push(`${what}: ${JSON.stringify(got)}${typeof want === 'function' ? '' : ', expected ' + JSON.stringify(want)}`); };

/* ---- names of graphics chips as browsers really give them */
for (const [raw, want] of [
  ['ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Laptop GPU (0x000028E0) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'NVIDIA GeForce RTX 4060 Laptop GPU'],
  ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'Intel Iris Xe Graphics'],
  ['ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)', 'Apple M2'],
  ['ANGLE (AMD, AMD Radeon RX 6600 XT (0x000073FF) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'AMD Radeon RX 6600 XT'],
  ['ANGLE (Intel, Mesa Intel(R) UHD Graphics 620 (KBL GT2), OpenGL 4.6)', 'Mesa Intel UHD Graphics 620 (KBL GT2)'],
  ['Adreno (TM) 740', 'Adreno 740'], ['Mali-G78', 'Mali-G78'], ['Apple GPU', 'Apple GPU'], ['NVIDIA GeForce GTX 980, or similar', 'NVIDIA GeForce GTX 980'], ['', ''],
]) is('chip', gpuName(raw), want);

/* ---- browsers without a better answer than the old text */
const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1', ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
  firefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0', android: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36', edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0', chromeIos: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
};
is('iPhone', fromAgent(UA.iphone, 5), { browser: 'Safari', version: '17', system: 'an iPhone', phone: true }); is('iPad', fromAgent(UA.ipad, 5).system, 'an iPad'); is('Mac', fromAgent(UA.ipad, 0).system, 'a Mac'); is('Firefox', fromAgent(UA.firefox), { browser: 'Firefox', version: '133', system: 'Windows', phone: false });
is('Android', fromAgent(UA.android, 5), { browser: 'Chrome', version: '131', system: 'Android', phone: true }); is('Edge', fromAgent(UA.edge).browser, 'Edge'); is('Chrome on iPhone', fromAgent(UA.chromeIos, 5).browser, 'Chrome'); is('nonsense', fromAgent('').browser, '');
is('city', place('America/Argentina/Buenos_Aires'), 'Buenos Aires'); is('no city', place('Etc/UTC'), ''); is('no zone', place(''), '');

/* ---- every sentence, for thousands of invented visitors: complete, honest about itself, and in the voice of the site */
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = (a) => a[Math.floor(rnd() * a.length)]; const seen = new Set();
for (let i = 0; i < 6000; i++) {
  const e = { ...EXAMPLE, hour: Math.floor(rnd() * 24), minute: Math.floor(rnd() * 60), day: Math.floor(rnd() * 7), zone: pick(['Europe/Madrid', 'UTC', '', 'America/New_York', 'America/Indiana/Indianapolis', 'Asia/Ho_Chi_Minh', 'Etc/GMT+3']), languages: pick([['en-US'], ['es-ES', 'es', 'en-US', 'en'], ['de'], ['zh-CN', 'zh'], [], ['xx-notalang!']]), browser: pick(['Chrome', 'Safari', 'Firefox', 'Edge', '']), version: pick(['141', '']), system: pick(['Windows 11', 'a Mac', 'an iPhone', 'a Pixel 8', 'Linux', '']), phone: rnd() < 0.4,
    zoom: pick([1, 1.05, 1.25, 0.8, 7]), gpu: pick(['Apple M2', '']), cores: pick([0, 8]), memory: pick([0, 8]), battery: pick([null, undefined, { level: rnd(), charging: rnd() < 0.5 }, { level: 1, charging: true, none: true }]), dark: rnd() < 0.5, fine: rnd() < 0.5, touch: pick([0, 5]), from: pick(['home', 'room:X-RAY', 'site:example.com', 'reload', 'back', 'nowhere']), pages: pick([1, 2, 14, 50]), seen: pick([0, 1, 9, 32]) };
  const L = tell(e); is('lines', L.length, (k) => k >= 12 && k <= 16);
  for (const l of L) { seen.add(l.f); n++; if (!/^[#A-Z0-9].*\.$/.test(l.t) || /undefined|NaN|null|\bfalse\b|\btrue\b|—|!|\s\s|\.\.| ,|not .* but /.test(l.t) || !['fact', 'guess'].includes(l.k) || l.t.length > 112) bad.push(`${l.f} (${l.k}): ${l.t}`); }
}
is('fields', [...seen].sort().join(), 'Address,Arrival,Battery,Browser,Graphics,History,Language,Machine,Name,Place,Pointer,Screen,Taste,Time,Zoom'); for (let h = 0; h < 24; h++) for (let d = 0; d < 7; d++) is('hour', hourRemark(h, d), (s) => s.length > 8);

/* ---- a ruler: one metre of pointer is one metre, whatever the way there */
{ const w = new Watcher(); let x = 0, t = 0; const px = 1000 / MM; while (x < px) { const dir = Math.floor(x / 1200) % 2 ? -1 : 1, in_ = x % 1200; w.move(dir > 0 ? in_ : 1200 - in_, 300, t); x += 7; t += 0.008; } is('one metre', w.metres, (m) => Math.abs(m - 1) < 0.02); is('its speed', w.top, (v) => Math.abs(v - 7 / 0.008 * MM * 3.6e-3) < 0.25); }
/* ---- an arm that turns around an elbow: is it read as the right hand it is? */
function arm(side, strokes, sloppy = 0) {
  const w = new Watcher(); let t = 0; for (let k = 0; k < strokes; k++) {
    const R = 900 + rnd() * 500, ex = 700 + side * (520 + rnd() * 260), ey = 1150 + rnd() * 250, a0 = Math.atan2(450 - ey, 700 - ex) + (rnd() - 0.5) * 0.3, dir = rnd() < 0.5 ? 1 : -1, arc = 0.34 + rnd() * 0.2; for (let i = 0; i <= 24; i++) { const a = a0 + dir * arc * (i / 24 - 0.5); w.move(ex + Math.cos(a) * R + (rnd() - 0.5) * sloppy, ey + Math.sin(a) * R + (rnd() - 0.5) * sloppy, t); t += 0.012; } t += 0.4; w.stroke.length = 0; }
  return w.hand();
}
{ let right = 0, left = 0; const N = 300; for (let i = 0; i < N; i++) { if (arm(1, 14, 3).side === 'right') right++; if (arm(-1, 14, 3).side === 'left') left++; } is('right hands read as right', right / N, (v) => v > 0.97); is('left hands read as left', left / N, (v) => v > 0.8); console.log(`hands: right ${Math.round(right / N * 100)} %, left ${Math.round(left / N * 100)} % read correctly (invented arms, 14 strokes)`); }
{ const h = new Watcher().hand(); is('nothing known yet', h, { side: 'right', sure: 89, known: 0 }); }
/* ---- a steady hand and a shaky one */
{ const shake = (amp) => { const w = new Watcher(); for (let i = 0, t = 0; i < 500; i++, t += 1 / 60) w.move(100 + i * 1.6 + Math.sin(t * 2 * Math.PI * 9) * amp, 300 + Math.cos(t * 2 * Math.PI * 9.5) * amp, t); return w.tremor(); }; const [a, b] = [shake(0.15), shake(2)]; is('steady', a, (v) => v < 0.15); is('shaky', b, (v) => v > 0.25 && v < 1.2); is('order', b > a * 3, true); console.log(`shake: steady ${a.toFixed(2)} mm, shaky ${b.toFixed(2)} mm`); }
/* ---- stops, words, leaving */
{ const w = new Watcher(); w.move(10, 10, 0); w.move(200, 200, 0.2); w.move(201, 200, 3.2); w.move(400, 300, 3.4); is('a stop', w.stops, (s) => s.length === 1 && Math.abs(s[0].s - 3.2) < 0.25); w.read('battery', 2); w.read('asleep', 0.7); w.read('battery', 1); is('words', w.favourites().map((q) => q[0]), ['battery', 'asleep']); w.leave(10); is('away', [w.back(24), w.away], [14, 1]); is('a jump back does not count as travel', (w.move(1400, 800, 24.1), w.metres), (m) => m < 0.14); }
for (const v of [0, 0.29, 0.5, 2, 5, 10, 40]) is('pace', pace(v), (s) => /\.$/.test(s)); is('secs', [secs(3.21), secs(42.4), secs(200)], ['3.2 s', '42 s', '3 min']); is('metres', [metres(0.42), metres(3.94)], ['42 cm', '3.9 m']);
/* ---- shaking and circling */
{ const w = new Watcher(); for (let i = 0; i < 90; i++) w.move(600 + 160 * Math.sin(i * 0.55), 400 + i * 0.2, i / 60); is('a shaken pointer', w.shook, true); is('shaking is no circle', w.rounds < 1.5, true); const c = new Watcher(); for (let i = 0; i < 260; i++) c.move(600 + 140 * Math.cos(i * 0.09), 400 + 140 * Math.sin(i * 0.09), i / 60); is('three circles', c.rounds, (v) => v > 2.5 && v < 4); is('circling is no shaking', c.shook, false); const s = new Watcher(); for (let i = 0; i < 300; i++) s.move(100 + i * 4, 400 + 60 * Math.sin(i * 0.05), i / 60); is('a wavy line is neither', [s.shook, s.rounds < 1], [false, true]); }
/* ---- the log: thousands of invented visits; every line in the voice of the site, no kind of line too often, never two at once */
const said = new Set(), good = (s, k) => { n++; said.add(s.replace(/[\d.]+(?= )/g, '#')); if (!/^[A-Z#].*\.$/.test(s) || /undefined|NaN|null|Infinity|—|!|\s\s|\.\./.test(s) || !['fact', 'guess', ''].includes(k) || s.length > 72) bad.push(`log (${k}): ${s}`); };
for (let i = 0; i < 1500; i++) {
  const touch = rnd() < 0.3, w = new Watcher(), g = new Log(w, { touch }), view = pick([[1440, 900], [390, 844]]), seen_ = {}; let x = rnd() * view[0], y = rnd() * view[1], a = rnd() * 6, last = -9; const nervous = rnd() * 0.5, still = rnd(), pace_ = pick([0.8, 1.5, 3, 4.5, 11, 30]), quits = rnd() < 0.3 ? 12 : 99, round = rnd() < 0.2 ? 0.12 : 0;
  for (let t = 0; t < 40; t += 1 / 60) { if (rnd() < still * 0.025) a = rnd() * 6.3; a += (rnd() - 0.5) * nervous * (round ? 0.1 : 1) + round; if (rnd() < 0.002) a = 0; if (Math.floor(t / 7) % 2 === 0 && still < 0.93 && t < quits) { const v = pace_ > 25 && t % 5 < 1.3 ? (Math.floor(t * 8) % 2 ? pace_ : -pace_) : pace_; x = Math.max(0, Math.min(view[0], x + Math.cos(a) * v)); y = Math.max(0, Math.min(view[1], y + Math.sin(a) * v)); w.move(x, y, t); if (touch) w.touch(x, view[0]); } if (rnd() < 0.004) g.note('word', wordLine(pick(['Lisbon,', '#########', '"asleep"', '8']), rnd() * 30), 'fact', { times: 3, rank: 3 }); w.read('asleep', rnd() * 0.02); if (i % 3) w.read('Lisbon', rnd() * 0.03); const e = g.look(t, view, rnd() < 0.2); if (e) { good(e.t, e.k); seen_[e.id] = (seen_[e.id] || 0) + 1; if (t - last < 0.85) bad.push('two lines in one breath'); last = t; } }
  for (const [k, v] of Object.entries(seen_)) if (v > (k === 'word' ? 3 : 1)) bad.push(`${k} written ${v} times`); for (const e of g.closing(rnd() < 0.5)) good(e.t, e.k);
}
for (const part of ['Top speed', 'hand shakes', 'steady hand', 'round in circles', 'Hello', 'Nothing for', 'No movement', 'Five metres', 'Longest on', 'Left-handed', 'Right-handed', 'black bar', 'already here']) is(part, [...said].some((s) => s.includes(part)), true);
for (let b = -5; b < 180; b += 3) good(tiltLine(b), 'guess');
/* ---- line breaks never lose a word, never run over the edge, and leave room for the stamp */
for (let i = 0; i < 4000; i++) { const text = Array.from({ length: 1 + Math.floor(rnd() * 16) }, () => 'x'.repeat(1 + Math.floor(rnd() * 10))).join(' '), cols = 18 + Math.floor(rnd() * 30), L = wrap(text, cols, 7); n++; if (L.join(' ') !== text || L.some((l) => l.length > cols) || (L.at(-1).length + 7 > cols && L.at(-1).includes(' '))) bad.push(`wrap ${cols}: ${JSON.stringify(L)}`); }
if (process.argv.includes('--say')) console.log([...said].sort().map((s) => '  ' + s).join('\n')); if (process.argv.includes('--say')) console.log(tell(EXAMPLE).map((l) => `  ${l.f.padEnd(10)} ${l.t}  [${l.k}]`).join('\n'));
if (bad.length) { console.log('FAIL\n' + [...new Set(bad)].slice(0, 20).join('\n')); process.exit(1); } console.log(`PASS ${n.toLocaleString('en')} checks`);
