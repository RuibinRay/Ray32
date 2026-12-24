/*
 * The trailer's music, synthesised sample by sample. No recordings, no library.
 *   node trailer/score.mjs [out.wav] [--bare]        --bare leaves out the sounds that belong to single rooms
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { BEAT, BAR, CLIPS, DUR, QUIET, DROP, END, LIGHT, STEP, clip } from './timeline.mjs';
const SR = 48000, TAIL = 0, N = Math.round((DUR + TAIL) * SR), TAU = Math.PI * 2;
const BARE = process.argv.includes('--bare'), out = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) || path.join(import.meta.dirname, 'out/score.wav')); fs.mkdirSync(path.dirname(out), { recursive: true });
const bus = () => [new Float32Array(N), new Float32Array(N)], dry = bus(), duck = bus(), verb = bus(), echo = bus();
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), noise = () => rnd() * 2 - 1;
const hz = (m) => 440 * 2 ** ((m - 69) / 12), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), S = (t) => Math.round(t * SR);
/** Write a voice: fn(seconds since start, sample index) returns one value. pan -1..1, wet to the reverb, late to the echo. */
function voice(to, t0, len, gain, pan, fn, wet = 0, late = 0) {
  const a = S(t0), n = Math.min(S(len), N - a), l = Math.cos((pan + 1) * Math.PI / 4) * Math.SQRT2, r = Math.sin((pan + 1) * Math.PI / 4) * Math.SQRT2; if (a < 0) return;
  for (let i = 0; i < n; i++) { const v = fn(i / SR, i) * gain, k = a + i, f = Math.min(1, (n - i) / 240), w = v * f; to[0][k] += w * l; to[1][k] += w * r; if (wet) { verb[0][k] += w * l * wet; verb[1][k] += w * r * wet; } if (late) { echo[0][k] += w * l * late; echo[1][k] += w * r * late; } }
}
/* two-pole state variable filter */
const svf = () => { let lo = 0, ba = 0; return (x, f, q = .7, type = 0) => { const g = Math.min(1.2, 2 * Math.sin(Math.PI * Math.min(f, SR * .16) / SR)); lo += g * ba; const hi = x - lo - q * ba; ba += g * hi; return type === 0 ? lo : type === 1 ? ba : hi; }; };
const saw = (p) => { p -= Math.floor(p); return 2 * p - 1; };

/* ---- the players */
const kicks = [];
const kick = (t, g = 1) => { kicks.push([t, g]); let ph = 0; voice(dry, t, .42, .78 * g, 0, (s) => { ph += (46 + 150 * Math.exp(-s / .022)) / SR; return Math.tanh(1.7 * Math.sin(TAU * ph) * Math.exp(-s / .15)) + (s < .004 ? noise() * .35 * (1 - s / .004) : 0); }); };
const clap = (t, g = 1) => { const f = svf(), h = svf(); voice(dry, t, .3, .62 * g, .06, (s) => { const e = (s < .036 ? [0, .012, .024].reduce((a, d) => a + (s >= d ? Math.exp(-(s - d) / .004) : 0), 0) : 0) * .7 + Math.exp(-Math.max(0, s - .03) / .062) * (s > .028 ? 1 : 0); return h(f(noise(), 1700, .85, 1) * e, 500, .8, 2); }, .32); };
const hat = (t, g = 1, open = false, pan = .2) => { const f = svf(); voice(dry, t, open ? .26 : .07, .30 * g, pan, (s) => f(noise(), 5900, .9, 2) * Math.exp(-s / (open ? .085 : .018))); };
const snare = (t, g = 1) => { const f = svf(); let p = 0; voice(dry, t, .2, .40 * g, -.04, (s) => { p += (182 + 60 * Math.exp(-s / .01)) / SR; return f(noise(), 2400, 1.1, 1) * Math.exp(-s / .06) * 1.2 + Math.sin(TAU * p) * Math.exp(-s / .05) * .55; }, .18); };
const bass = (m, t, d, g = 1) => { const f = svf(), h = hz(m); let p = 0; voice(duck, t, d + .05, .52 * g, 0, (s) => { p += h / SR; const e = Math.min(1, s / .004) * (s < d ? 1 : Math.max(0, 1 - (s - d) / .05)), x = saw(p) * .55 + (p % 1 < .5 ? .3 : -.3); return (Math.tanh(1.4 * f(x, 130 + 1100 * Math.exp(-s / .11), .55)) + Math.sin(TAU * p) * .55) * e; }); };
/* struck glass: a few partials that do not quite line up */
/* 32 notes, one for every room: two steps up, one back, three octaves of one scale */
const harp = (i) => { const n = (i >> 1) + (i & 1) * 2; return [62, 64, 66, 69, 71][n % 5] + 12 * Math.floor(n / 5); };
const glass = (m, t, g = 1, pan = 0, long = 1) => { const h = hz(m), P = [[1, 1, 1.1], [2.003, .34, .7], [2.76, .42, .42], [5.41, .20, .20], [8.93, .09, .09]]; voice(dry, t, 1.5 * long, .20 * g, pan, (s) => { let v = 0; for (const [r, a, d] of P) if (h * r < 15000) v += a * Math.sin(TAU * h * r * s) * Math.exp(-s / (d * long * .55)); return v * Math.min(1, s / .0015); }, .42, .30); };
const pad = (notes, t, d, g = 1, bright = 1, up = 0) => notes.forEach((m, k) => { for (let v = 0; v < 4; v++) { const f = svf(), h = hz(m) * (1 + (v - 1.5) * .0042), o = rnd(); let p = o; voice(duck, t, d + .5, .046 * g, (v / 3 - .5) * 1.5 * (k % 2 ? 1 : -1), (s) => { p += h / SR; const e = Math.min(1, s / .30) * (s < d ? 1 : Math.max(0, 1 - (s - d) / .5)); return f(saw(p), (560 + 1350 * bright) * (1 + up * s / d) * (1 + .15 * Math.sin(s * 1.3 + k)), .8) * e; }, .28); } });
const stab = (notes, t, g = 1, d = .32, cut = 4200) => notes.forEach((m, k) => { for (let v = 0; v < 5; v++) { const f = svf(), h = hz(m) * (1 + (v - 2) * .0052); let p = rnd(); voice(duck, t, d + .3, .066 * g, (v / 4 - .5) * 1.7 * (k % 2 ? 1 : -1), (s) => { p += h / SR; return f(saw(p), 260 + cut * Math.exp(-s / (d * .55)), .75) * Math.min(1, s / .003) * Math.exp(-s / d); }, .30, .10); } });
const riser = (t, d, g = 1) => { const f = svf(), f2 = svf(); let p = 0; voice(dry, t, d, .34 * g, 0, (s) => { const u = s / d; p += hz(50 + 24 * u) / SR; return (f(noise(), 300 + 7000 * u * u, .5, 1) * 1.2 + f2(saw(p) + saw(p * 1.007), 400 + 3600 * u * u, .7) * .35) * u * u; }, .25); };
const boom = (t, g = 1) => { let p = 0; const f = svf(); voice(dry, t, 2.2, .95 * g, 0, (s) => { p += (31 + 66 * Math.exp(-s / .09)) / SR; return Math.tanh(1.8 * Math.sin(TAU * p)) * Math.exp(-s / .62) + f(noise(), 250 + 6200 * Math.exp(-s / .09), .8) * Math.exp(-s / .22) * .75; }, .38); };
const whoosh = (t, d, g, pan = 0, lo = 400, hi = 3400) => { const f = svf(); voice(dry, t, d, .5 * g, pan, (s) => { const u = s / d, e = Math.sin(Math.PI * u) ** 2; return f(noise(), lo + (hi - lo) * e, .6, 1) * e; }, .22); };

/* the tune is RAY in Morse code: a dot is one sixteenth, a dash three, one between signs, three between letters. That is 31, and one rest makes 32: two bars. */
const MORSE = { R: '.-.', A: '.-', Y: '-.--' }, TUNE = []; { const N0 = [78, 81, 78, 76, 78, 83, 81, 78, 76]; let u = 0, n = 0; for (const l of 'RAY') { for (const c of MORSE[l]) { const d = c === '.' ? 1 : 3; TUNE.push([u, d, N0[n++]]); u += d + 1; } u += 2; } if (u - 3 !== 31) throw new Error('Morse is ' + (u - 3)); }
const lead = (m, t, d, g = 1, wide = 1, cut = 3600) => { for (let v = 0; v < 5; v++) { const f = svf(), h = hz(m) * (1 + (v - 2) * .0046 * wide); let p = rnd(); voice(duck, t, d + .16, .070 * g, (v / 4 - .5) * 1.5 * wide, (s) => { p += h / SR; const e = Math.min(1, s / .004) * (s < d ? 1 - .35 * Math.min(1, s / .25) : .65 * Math.max(0, 1 - (s - d) / .16)); return f(saw(p) + (v === 2 ? saw(p * .5) * .6 : 0), 700 + cut * (.45 + .55 * Math.exp(-s / .12)), .62) * e; }, .26, .22); } };
const tune = (t, g, { wide = 1, cut = 3600, up = 0, from = 0, to = 32 } = {}) => { for (const [u, d, m] of TUNE) if (u >= from && u < to) lead(m + up, t + (u - from) * BEAT / 4, d * BEAT / 4 * .92, g, wide, cut); };

/* ---- the notes. D, bright and a little suspended */
const CH = { D: [50, 57, 61, 64, 66], Bm: [47, 54, 57, 61, 66], G: [43, 50, 54, 59, 66], A: [45, 52, 57, 59, 64], Em: [40, 47, 55, 59, 66], Gs: [43, 50, 57, 59, 66] };
const ROOT = { D: 38, Bm: 35, G: 31, A: 33, Em: 40, Gs: 31 };
/* bars 1 and 2: a line of light, then 32 colours */
{ const x = clip('prism'), hit = 1.5; let p = 0; const f = svf();
  voice(dry, 0, 4, .10, 0, (s) => { p += hz(86) / SR; return (Math.sin(TAU * p) * .6 + f(noise(), 5200, .25, 1) * .35) * Math.min(1, s / .5) * (s < hit ? 1 : .25) * Math.max(0, 1 - s / 4); }, .6); whoosh(.7, .8, .5, -.5, 700, 6000);
  for (let i = 0; i < 32; i++) glass(harp(i), hit + i * .034, .30 + .012 * i, -.8 + 1.6 * i / 31, .8);
  pad([50, 57, 62, 66, 69], hit, 2.3, 1.0, .5, 1.2); boom(hit, .42); }
/* the groove: one bar per room, the chord turns with the picture */
const PROG = ['Bm', 'Bm', 'G', 'D', 'A', 'Bm', 'G', 'D', 'A', 'Gs', 'A', 'Em', 'A', 'Bm', 'G'], LONG = (clip('foray').at - 4) / BAR, LAMP = LONG - 1; /* bars 3 to 17. The lamp has one bar of its own, outside the phrase; two bars belong to the long take */
if (clip('spray').at !== 4 + PROG.length * BAR) throw new Error('the bars do not add up');
const ARP = [0, 2, 4, 3, 1, 4, 2, 3];
PROG.forEach((c, k) => {
  const t = 4 + k * BAR, n = CH[c], r = ROOT[c], p = k < LONG ? k : k - 1, full = p >= 2, late = p >= 12, lvl = p - 2;
  /* the long take: no drums, the chord opens up, the tune sings high above it, and air goes by at every border */
  if (k === LONG || k === LONG + 1) {
    pad(n, t, BAR + .1, 1.25, 1.1, .9); pad(n.map((m) => m + 12), t, BAR + .1, .8, 1.5, .6); bass(r, t, BAR * .92, .8); if (k === LONG) { boom(t, .55); tune(t, 1.0, { up: 12, cut: 2600, wide: 1.5 }); }
    for (let i = 0; i < 16; i++) glass(n[[0, 2, 4, 1, 3, 4][(i + k) % 6] % n.length] + 24 + (i > 11 ? 12 : 0), t + i * BEAT / 4, .30 + .10 * (i / 16) + (k > LONG ? .10 : 0), Math.sin(i * .9) * .8, .8);
    for (let i = 0; i < 4; i++) whoosh(t + i * BEAT + .06, .56, .30 + .05 * i, i % 2 ? .7 : -.7, 300, 2600 + 700 * i); if (k > LONG) { riser(t + BAR / 2, BAR / 2, .55); for (let i = 0; i < 8; i++) snare(t + BAR - 1 + i * .125, .16 + .05 * i); }
    return;
  }
  /* the lamp: it is built on a roll, the light goes out on the third beat, and what is left is a warm chord */
  if (k === LAMP) {
    pad(n, t, BAR / 2, 1.0, .9, 1.4); riser(t - .35, 1.35, .62); for (const b of [0, 1]) { kick(t + b * BEAT, .95); hat(t + (b + .5) * BEAT, .7, true, .15); } for (const b of [.5, .75, 1.5, 1.75]) bass(r + (b > 1 ? 7 : 0), t + b * BEAT, .1, .9);
    for (let i = 0; i < 16; i++) snare(t + i * BEAT / 8, .10 + .024 * i); for (let i = 0; i < 8; i++) glass(n[[0, 1, 2, 3, 4, 2, 3, 4][i]] + 12 + (i > 4 ? 12 : 0), t + i * BEAT / 4, .34 + .03 * i, i % 2 ? .5 : -.5, .5);
    const on = t + BAR / 2; boom(on, .30); pad([38, 50, 57, 62, 66, 69], on, BAR / 2 - .05, 1.15, .30, .5); [62, 69, 74].forEach((m, i) => glass(m, on + .02 + i * .16, .42, -.3 + i * .3, 1.4)); whoosh(on + .55, .5, .42, 0, 300, 3000); return;
  }
  pad(n, t, BAR - .02, full ? .95 : .7, full ? .9 : .35);
  if (!full) { for (const b of [0, 2.5]) kick(t + b * BEAT, .8); clap(t + 3 * BEAT, .55); for (let i = 0; i < 4; i++) hat(t + (i + .5) * BEAT, .5); for (const [b, d] of [[0, .3], [1.5, .2], [2.5, .3]]) bass(r, t + b * BEAT, d, .85); }
  else {
    const read = k === LAMP - 1; for (let b = 0; b < 4; b++) { if (!read || b === 0) kick(t + b * BEAT, b ? .86 : 1); hat(t + (b + .5) * BEAT, read ? .4 : .8, true, .15); } if (lvl >= 1 && !read) { clap(t + BEAT); clap(t + 3 * BEAT); }
    for (let i = 0; i < 16; i++) if (!read && i % 4 !== 2 && (lvl >= 2 || i % 2 === 0)) hat(t + i * BEAT / 4, i % 2 ? .28 : .42, false, i % 2 ? -.3 : .3);
    for (const [b, d, o] of [[.5, .16, 0], [1.25, .10, 0], [1.5, .16, 12], [2.5, .16, 0], [3.25, .10, 0], [3.5, .16, 7]]) bass(r + o, t + b * BEAT, d);
    if (lvl >= 4) stab(n.slice(1).map((m) => m + 12), t, .8); if (p % 2 === 0) tune(t, [.62, .62, .85, .95, 1][p / 2 - 1] ?? .9, { wide: lvl >= 4 ? 1 : .4, cut: 1800 + 500 * lvl }); if (late) stab(n.slice(1).map((m) => m + 12), t + 2 * BEAT, .8);
  }
  for (let i = 0; i < 8; i++) glass(n[ARP[(i + k) % 8] % n.length] + 24, t + i * BEAT / 2, full ? .46 : .5, i % 2 ? .5 : -.5, .7);
});
/* the last run: cuts on every beat, then on every half */
{ const t = clip('spray').at; pad(CH.A, t, 4 - .02, 1.0, 1.0, 1.6); const roots = [33, 33, 35, 35, 36, 36, 38, 38];
  for (let b = 0; b < 8; b++) { if (b < 6) kick(t + b * BEAT); bass(roots[b], t + b * BEAT + (b < 6 ? BEAT / 2 : 0), .16); if (b >= 6) bass(roots[b], t + (b + .5) * BEAT, .1); stab(CH.A.slice(1).map((m) => m + 12 + [0, 0, 2, 2, 3, 3, 5, 5][b]), t + b * BEAT, .8 + b * .04, .2, 3000 + b * 500); }
  for (let i = 0; i < 16; i++) { const g = .25 + .55 * i / 16; if (i < 8 ? i % 2 === 1 : true) snare(t + i * BEAT / 2, g); hat(t + i * BEAT / 2, .6); hat(t + (i + .5) * BEAT / 2, .4, false, -.3); } for (let i = 0; i < 16; i++) snare(t + 3 + i * .0625, .45 + .035 * i);
  riser(t, 4, 1); [0, 1, 2, 3].forEach((i) => kick(t + 3 + i * .25, .7 + .08 * i)); }
/* the silence is cut out of everything below */
/* the drop: 32 rooms, one for every eighth, each a step higher */
{ const c = ['G', 'A', 'Bm', 'D']; boom(DROP, 1.25);
  c.forEach((q, k) => { const t = DROP + k * BAR, n = CH[q], r = ROOT[q];
    pad(n.map((m) => m + 12), t, BAR, 1.5, 1.7, .4); pad(n, t, BAR, 1.1, 1.0);
    for (let b = 0; b < 4; b++) { kick(t + b * BEAT, 1.05); hat(t + (b + .5) * BEAT, 1, true, .15); stab(n.slice(1).map((m) => m + 12), t + b * BEAT + (b % 2 ? BEAT / 2 : 0), 1.0, .34, 5200); } clap(t + BEAT, 1.1); clap(t + 3 * BEAT, 1.1);
    for (let i = 0; i < 16; i++) hat(t + i * BEAT / 4, i % 2 ? .3 : .5, false, i % 2 ? -.35 : .35);
    for (let i = 0; i < 8; i++) bass(r + (i % 4 === 3 ? 12 : 0), t + i * BEAT / 2, .17, i % 2 ? 1.0 : .7); if (k === 3) for (let i = 0; i < 8; i++) snare(t + BAR - 1 + i * .125, .3 + .06 * i); });
  tune(DROP, 1.75, { cut: 6200 }); tune(DROP + 2 * BAR, 1.75, { cut: 6800 }); tune(DROP + 2 * BAR, .8, { up: 12, cut: 7000 });
  const SC = [0, 2, 4, 7, 9]; for (let i = 0; i < 32; i++) { const m = 62 + SC[i % 5] + 12 * Math.floor(i / 5) * .42 + 0; glass(62 + SC[(i * 2) % 5] + 12 * Math.floor(i / 11), DROP + i * BEAT / 2, .62, i % 2 ? .55 : -.55, .8); void m; whoosh(DROP + i * BEAT / 2 - .06, .2, .16, i % 2 ? .7 : -.7, 500, 2600); } }
/* out into the white, and one long chord */
{ const t = END; { let p = 0; voice(dry, t + LIGHT - .1, .09, .34, -.25, (s) => { p += (150 + 260 * Math.exp(-s / .006)) / SR; return Math.sin(TAU * p) * Math.exp(-s / .016); }, .2); } whoosh(t + LIGHT - .06, .22, .4, 0, 900, 7000); for (let i = 0; i < 32; i++) glass(harp(i), t + LIGHT + .1 + i * STEP, .30 + .011 * i, -.7 + 1.4 * i / 31, 1.1);
  boom(t, .85); pad([50, 57, 62, 66, 69, 73], t, 4.6, 1.5, 1.2, -.6); stab([62, 66, 69, 73, 76], t, 1.1, .9, 5200); [74, 78, 81, 85, 86].forEach((m, i) => glass(m, t + i * .125, .6, -.6 + i * .3, 1.6)); glass(62, t + 2, .5, 0, 1.6); glass(69, t + 2.25, .5, .2, 1.6); glass(74, t + 2.5, .6, -.2, 2.2); bass(38, t, 1.4, .7); { const f = svf(); voice(dry, t, 5.5, .16, 0, (s) => f(noise(), 8200 + 1800 * Math.sin(s * 1.1), .5, 1) * Math.exp(-s / 1.6) * Math.min(1, s / .05), .6); } [78, 81, 76].forEach((m, i) => lead(m, t + 1.5 + i * .5, .42, .8, 1, 2600)); }

/* ---- a few sounds that belong to the pictures */
if (!BARE) { const at = (id) => clip(id).at;
  { let p = 0; const t = at('x-ray') + 2; voice(dry, t, .9, .22, 0, (s) => { p += 100 / SR; return (saw(p) * .5 + Math.sign(Math.sin(TAU * p * 2)) * .3 + noise() * .25) * Math.exp(-s / .22) * Math.min(1, s / .003); }, .3); whoosh(t - .1, .4, .8, 0, 900, 7000); }
  { const t = at('rayleigh'), f = svf(); voice(dry, t, 1.1, .42, -.1, (s) => f(noise(), 500 + 2600 * Math.exp(-s / .12), .55, 1) * Math.exp(-s / .28) * Math.min(1, s / .01), .4); for (let i = 0; i < 9; i++) { const q = 320 + rnd() * 900; let p = 0; voice(dry, t + .12 + rnd() * .9, .09, .16, rnd() * 1.6 - .8, (s) => { p += q * (1 + s * 9) / SR; return Math.sin(TAU * p) * Math.exp(-s / .025); }, .4); } }
  { const t = at('raymarch'); for (const [d, a, b] of [[0, 90, 240], [.5, 260, 110], [1, 100, 300]]) { let p = 0; const f = svf(); voice(dry, t + d, .3, .34, 0, (s) => { const u = s / .3; p += (a + (b - a) * u) * (1 + .12 * Math.sin(s * 90)) / SR; return f(saw(p) + noise() * .4, 500 + 900 * Math.sin(Math.PI * u), .28) * Math.sin(Math.PI * u) ** .7; }, .12); } }
  { const t = at('spray'), f = svf(); voice(dry, t, .48, .19, .2, (s) => f(noise(), 6200, .5, 1) * Math.min(1, s / .02) * (s < .4 ? 1 : 1 - (s - .4) / .08)); }
  { const t = at('raygun'); for (let i = 0; i < 4; i++) { let p = 0; voice(dry, t + i * .25, .22, .17, i % 2 ? .4 : -.4, (s) => { p += (1900 * Math.exp(-s / .05) + 160) / SR; return (Math.sin(TAU * p) > 0 ? .7 : -.7) * Math.exp(-s / .07); }, .25); } }
  { const t = at('electric-ray'); let g = 0; const f = svf(); voice(dry, t, .5, .5, -.2, (s) => { if (rnd() < .004) g = rnd(); g *= .9985; return f(noise(), 3200, .4, 1) * g * (s < .42 ? 1 : 1 - (s - .42) / .08); }, .2); }
  { const t = at('respray'), f = svf(); voice(dry, t + .02, .9, .20, -.2, (s) => f(noise(), 5200 + 1200 * Math.sin(s * 9), .5, 1) * Math.min(1, s / .03) * (s < .8 ? 1 : 1 - (s - .8) / .1)); }
  { const t = at('cathode-ray'); for (let i = 0; i < 11; i++) { const f = svf(), q = 1700 + rnd() * 1600; voice(dry, t + .03 + i * .078 + rnd() * .018, .05, .30, .3, (s) => f(noise(), q, .3, 1) * Math.exp(-s / .006), .12); } }
  { const t = at('raytrace'); for (let i = 0; i < 14; i++) { const f = svf(), q = 1500 + rnd() * 1500; voice(dry, t + .01 + i * .036 + rnd() * .012, .05, .34, .1, (s) => f(noise(), q, .3, 1) * Math.exp(-s / .006), .12); }
    const on = t + 3; { const f = svf(); voice(dry, on - .03, .05, .55, .1, (s) => f(noise(), 1800, .5, 1) * Math.exp(-s / .007), .1); } let p = 0; voice(dry, on, .5, .30, .1, (s) => { p += (72 + 60 * Math.exp(-s / .03)) / SR; return Math.sin(TAU * p) * Math.exp(-s / .13); }, .2); }
  { const t = at('crayon'), f = svf(); voice(dry, t, .9, .26, .3, (s) => f(noise(), 2600 + 900 * Math.sin(s * 44), .5, 1) * (.35 + .65 * Math.abs(Math.sin(s * 22))) * (s > .8 ? (0.9 - s) / .1 : 1)); } }

/* ---- the desk: duck under the kick, echo, room, glue */
kicks.sort((a, b) => a[0] - b[0]); { let k = 0, last = -9, g = 1; for (let i = 0; i < N; i++) { const t = i / SR; while (k < kicks.length && kicks[k][0] <= t) { last = kicks[k][0]; g = kicks[k][1]; k++; } const d = t - last, a = d < .24 ? 1 - .62 * g * (1 - d / .24) ** 1.6 : 1; duck[0][i] *= a; duck[1][i] *= a; } }
{ const d = S(BEAT * .75), fb = .38; for (let i = d; i < N; i++) { const l = echo[0][i - d], r = echo[1][i - d]; echo[0][i] += r * fb; echo[1][i] += l * fb; dry[0][i] += r * .55; dry[1][i] += l * .55; } }
const room = (x, tune) => { const o = new Float32Array(N); for (const [d0, fb] of [[1557, .842], [1617, .842], [1491, .842], [1422, .842], [1277, .842], [1356, .842], [1188, .842], [1116, .842]]) { const d = Math.round((d0 + tune) * 1.35), b = new Float32Array(d); let p = 0, lp = 0; for (let i = 0; i < N; i++) { const y = b[p]; lp = y * .72 + lp * .28; b[p] = x[i] + lp * fb; p = (p + 1) % d; o[i] += y * .125; } } for (const d of [225, 556, 441, 341]) { const b = new Float32Array(d + tune); let p = 0; for (let i = 0; i < N; i++) { const y = b[p], v = o[i] + y * .5; b[p] = v; o[i] = y - v * .5; p = (p + 1) % b.length; } } return o; };
const R = [room(verb[0], 0), room(verb[1], 23)], mix = bus();
for (let c = 0; c < 2; c++) { let hp = 0, x1 = 0, lp = 0; for (let i = 0; i < N; i++) { const x = dry[c][i] + duck[c][i] + R[c][i] * .62; hp = .9965 * (hp + x - x1); x1 = x; lp += .41 * (hp - lp); mix[c][i] = hp + .62 * (hp - lp); } }
/* real silence before the drop, with nothing ringing on */
const RUN = clip('spray').at; for (let i = 0; i < N; i++) { const t = i / SR; let g = 1; if (t >= RUN && t < QUIET) g = 1 - .28 * clamp((t - RUN) / 3); /* the run gets denser, not louder: the drop has to be the loudest */ if (t >= QUIET - .012 && t < DROP) g *= t < QUIET ? (QUIET - t) / .012 : 0; if (t > DUR - .55) g *= clamp((DUR - t) / .55) ** 1.4; mix[0][i] *= g; mix[1][i] *= g; }
for (const c of mix) for (let i = 0; i < N; i++) c[i] = Math.tanh(c[i] * .46) / Math.tanh(1);
const pcm = Buffer.alloc(44 + N * 8); pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + N * 8, 4); pcm.write('WAVEfmt ', 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(3, 20); pcm.writeUInt16LE(2, 22); pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 8, 28); pcm.writeUInt16LE(8, 32); pcm.writeUInt16LE(32, 34); pcm.write('data', 36); pcm.writeUInt32LE(N * 8, 40);
for (let i = 0; i < N; i++) { pcm.writeFloatLE(mix[0][i], 44 + i * 8); pcm.writeFloatLE(mix[1][i], 48 + i * 8); } const raw = out.replace(/\.wav$/, '.raw.wav'); fs.writeFileSync(raw, pcm);
/* loudness: -14 LUFS and peaks under -1 dB in the finished film. AAC adds more than 1 dB to the peaks, so both are measured after encoding and set again */
const probe = spawnSync('ffmpeg', ['-hide_banner', '-i', raw, '-af', 'loudnorm=I=-14:TP=-1.2:LRA=11:print_format=json', '-f', 'null', '-'], { encoding: 'utf8' }).stderr, m = JSON.parse(probe.slice(probe.lastIndexOf('{'), probe.lastIndexOf('}') + 1));
const loud = (f) => { const e = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', f, '-af', 'ebur128=peak=true:framelog=quiet', '-f', 'null', '-'], { encoding: 'utf8' }).stderr; return [+/I:\s+(-?[\d.]+) LUFS/.exec(e)[1], +/Peak:\s+(-?[\d.]+) dBFS/.exec(e)[1]]; };
let up = -14 - Number(m.input_i), cap = .72, now; const aac = out.replace(/\.wav$/, '.m4a'), ff = (...a) => { const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...a], { encoding: 'utf8' }); if (r.status) throw new Error(r.stderr); };
for (let k = 0; k < 6; k++) { ff('-i', raw, '-af', `volume=${up.toFixed(2)}dB,aresample=192000,alimiter=limit=${cap.toFixed(3)}:attack=3:release=60:level=disabled,aresample=48000`, '-c:a', 'pcm_s16le', out); ff('-i', out, '-c:a', 'aac', '-b:a', '256k', aac); now = loud(aac); if (Math.abs(now[0] + 14) < .2 && now[1] <= -1.1) break; up += -14 - now[0]; if (now[1] > -1.1) cap *= 10 ** ((-1.3 - now[1]) / 20); } fs.rmSync(raw); fs.rmSync(aac);
console.log(`${path.basename(out)} ${DUR} s, ${now[0]} LUFS, true peak ${now[1]} dB (was ${m.input_i} and ${m.input_tp})`);
