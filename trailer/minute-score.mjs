/*
 * The music of the minute, "This is a web page." in 64 seconds. The players are the ones of the short film (trailer/address-score.mjs), the piece is another one:
 * a round of four chords, Bm G D A, that is taken over in the middle by the drum machine of the room ARRAY, and on top of it what the rooms themselves sound like.
 *   node trailer/minute-score.mjs [draft|full]     -> trailer/out/minute/score.wav      (the sounds of the rooms: node trailer/minute.mjs film)
 *   ... --stems                                    also the layers alone, and how loud every room is against the music
 *   ... --to other.wav                             into another file next to it
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { BEAT, BAR, DUR, CUTS, HUSH, DROP, CREDIT, FORM, LAND, OPEN, PRESS, PATH, WIPE, KEY, scrolled, BARS } from './minute.mjs';
import { lands } from './minute-wall.js';
const SR = 48000, N = Math.round(DUR * SR), TAU = Math.PI * 2, OUT = path.join(import.meta.dirname, 'out/minute'), out = path.join(OUT, process.argv.includes('--to') ? process.argv[process.argv.indexOf('--to') + 1] : 'score.wav'), q = process.argv.includes('full') ? 'full' : 'draft';
const bus = () => [new Float32Array(N), new Float32Array(N)], dry = bus(), duck = bus(), verb = bus(), echo = bus(), rooms = bus(), air = bus();
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), noise = () => rnd() * 2 - 1;
const hz = (m) => 440 * 2 ** ((m - 69) / 12), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), S = (t) => Math.round(t * SR), smooth = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
/** Write a voice: fn(seconds since start, sample index) returns one value. pan -1..1, wet to the reverb, late to the echo. */
function voice(to, t0, len, gain, pan, fn, wet = 0, late = 0) {
  const a = S(t0), n = Math.min(S(len), N - a, t0 < HUSH ? S(HUSH) - a : N) /* the tube takes everything with it */, l = Math.cos((pan + 1) * Math.PI / 4) * Math.SQRT2, r = Math.sin((pan + 1) * Math.PI / 4) * Math.SQRT2; if (a < 0) return;
  for (let i = 0; i < n; i++) { const v = fn(i / SR, i) * gain, k = a + i, f = Math.min(1, (n - i) / 240), w = v * f; to[0][k] += w * l; to[1][k] += w * r; if (wet) { verb[0][k] += w * l * wet; verb[1][k] += w * r * wet; } if (late) { echo[0][k] += w * l * late; echo[1][k] += w * r * late; } }
}
const svf = () => { let lo = 0, ba = 0; return (x, f, q = .7, type = 0) => { const g = Math.min(1.2, 2 * Math.sin(Math.PI * Math.min(f, SR * .16) / SR)); lo += g * ba; const hi = x - lo - q * ba; ba += g * hi; return type === 0 ? lo : type === 1 ? ba : hi; }; };
const saw = (p) => { p -= Math.floor(p); return 2 * p - 1; };

/* ---- the players */
const kicks = [];
const kick = (t, g = 1) => { kicks.push([t, g]); let ph = 0; voice(dry, t, .42, .78 * g, 0, (s) => { ph += (46 + 150 * Math.exp(-s / .022)) / SR; return Math.tanh(1.7 * Math.sin(TAU * ph) * Math.exp(-s / .15)) + (s < .004 ? noise() * .35 * (1 - s / .004) : 0); }); };
const clap = (t, g = 1) => { const f = svf(), h = svf(); voice(dry, t, .3, .62 * g, .06, (s) => { const e = (s < .036 ? [0, .012, .024].reduce((a, d) => a + (s >= d ? Math.exp(-(s - d) / .004) : 0), 0) : 0) * .7 + Math.exp(-Math.max(0, s - .03) / .062) * (s > .028 ? 1 : 0); return h(f(noise(), 1700, .85, 1) * e, 500, .8, 2); }, .32); };
/* white noise has most of its force where it only hisses, so it is rounded off above 8 kHz */
const hat = (t, g = 1, open = false, pan = .2) => { const f = svf(); let lp = 0; voice(dry, t, open ? .26 : .07, .36 * g, pan, (s) => { lp += .65 * (noise() - lp); return f(lp, 5600, .9, 2) * Math.exp(-s / (open ? .085 : .018)); }); };
const snare = (t, g = 1, hi = 1) => { const f = svf(); let p = 0; voice(dry, t, .2, .40 * g, -.04, (s) => { p += (182 * hi + 60 * Math.exp(-s / .01)) / SR; return f(noise(), 2400 * hi, 1.1, 1) * Math.exp(-s / .06) * 1.2 + Math.sin(TAU * p) * Math.exp(-s / .05) * .55; }, .18); };
const bass = (m, t, d, g = 1, open = 1) => { const f = svf(), h = hz(m); let p = 0; voice(duck, t, d + .05, .52 * g, 0, (s) => { p += h / SR; const e = Math.min(1, s / .004) * (s < d ? 1 : Math.max(0, 1 - (s - d) / .05)), x = saw(p) * .55 + (p % 1 < .5 ? .3 : -.3); return (Math.tanh(1.4 * f(x, 130 + 1100 * open * Math.exp(-s / .11), .55)) + Math.sin(TAU * p) * .55) * e; }); };
/* 32 notes, one for every room: two steps up, one back, three octaves of one scale */
const harp = (i) => { const n = (i >> 1) + (i & 1) * 2; return [62, 64, 66, 69, 71][n % 5] + 12 * Math.floor(n / 5); };
const glass = (m, t, g = 1, pan = 0, long = 1) => { const h = hz(m), P = [[1, 1, 1.1], [2.003, .34, .7], [2.76, .42, .42], [5.41, .20, .20], [8.93, .09, .09]]; voice(dry, t, 1.5 * long, .20 * g, pan, (s) => { let v = 0; for (const [r, a, d] of P) if (h * r < 15000) v += a * Math.sin(TAU * h * r * s) * Math.exp(-s / (d * long * .55)); return v * Math.min(1, s / .0015); }, .42, .30); };
const pad = (notes, t, d, g = 1, bright = 1, up = 0, to = duck) => notes.forEach((m, k) => { for (let v = 0; v < 4; v++) { const f = svf(), h = hz(m) * (1 + (v - 1.5) * .0042), o = rnd(); let p = o; voice(to, t, d + .5, .046 * g, (v / 3 - .5) * 1.5 * (k % 2 ? 1 : -1), (s) => { p += h / SR; const e = Math.min(1, s / .30) * (s < d ? 1 : Math.max(0, 1 - (s - d) / .5)); return f(saw(p), Math.max(120, (560 + 1350 * bright) * (1 + up * s / d) * (1 + .15 * Math.sin(s * 1.3 + k))), .8) * e; }, .28); } });
const stab = (notes, t, g = 1, d = .32, cut = 4200) => notes.forEach((m, k) => { for (let v = 0; v < 5; v++) { const f = svf(), h = hz(m) * (1 + (v - 2) * .0052); let p = rnd(); voice(duck, t, d + .3, .066 * g, (v / 4 - .5) * 1.7 * (k % 2 ? 1 : -1), (s) => { p += h / SR; return f(saw(p), 260 + cut * Math.exp(-s / (d * .55)), .75) * Math.min(1, s / .003) * Math.exp(-s / d); }, .30, .10); } });
const riser = (t, d, g = 1) => { const f = svf(), f2 = svf(); let p = 0; voice(dry, t, d, .34 * g, 0, (s) => { const u = s / d; p += hz(50 + 24 * u) / SR; return (f(noise(), 300 + 7000 * u * u, .5, 1) * 1.2 + f2(saw(p) + saw(p * 1.007), 400 + 3600 * u * u, .7) * .35) * u * u; }, .25); };
const boom = (t, g = 1) => { let p = 0; const f = svf(); voice(dry, t, 2.2, .95 * g, 0, (s) => { p += (36.71 /* D, it fits every chord here */ + 66 * Math.exp(-s / .09)) / SR; return Math.tanh(1.8 * Math.sin(TAU * p)) * Math.exp(-s / .62) + f(noise(), 250 + 6200 * Math.exp(-s / .09), .8) * Math.exp(-s / .22) * .75; }, .38); };
const whoosh = (t, d, g, pan = 0, lo = 400, hi = 3400) => { const f = svf(); voice(dry, t, d, .5 * g, pan, (s) => { const u = s / d, e = Math.sin(Math.PI * u) ** 2; return f(noise(), lo + (hi - lo) * e, .6, 1) * e; }, .22); };
const click = (t, g, f0, pan = 0) => { const f = svf(); voice(dry, t, .05, g, pan, (s) => f(noise(), f0, .3, 1) * Math.exp(-s / .006), .12); };
const thock = (t, g = 1) => { let p = 0; voice(dry, t - .02, .09, .4 * g, 0, (s) => { p += (150 + 260 * Math.exp(-s / .006)) / SR; return Math.sin(TAU * p) * Math.exp(-s / .016); }, .2); };
/* the tune is RAY in Morse code: a dot is one sixteenth, a dash three, one between signs, three between letters. That is 31, and one rest makes 32: two bars. */
const MORSE = { R: '.-.', A: '.-', Y: '-.--' }, TUNE = []; { const N0 = [78, 81, 78, 76, 78, 83, 81, 78, 76]; let u = 0, n = 0; for (const l of 'RAY') { for (const c of MORSE[l]) { const d = c === '.' ? 1 : 3; TUNE.push([u, d, N0[n++]]); u += d + 1; } u += 2; } if (u - 3 !== 31) throw new Error('Morse is ' + (u - 3)); }
const lead = (m, t, d, g = 1, wide = 1, cut = 3600) => { for (let v = 0; v < 5; v++) { const f = svf(), h = hz(m) * (1 + (v - 2) * .0046 * wide); let p = rnd(); voice(duck, t, d + .16, .070 * g, (v / 4 - .5) * 1.5 * wide, (s) => { p += h / SR; const e = Math.min(1, s / .004) * (s < d ? 1 - .35 * Math.min(1, s / .25) : .65 * Math.max(0, 1 - (s - d) / .16)); return f(saw(p) + (v === 2 ? saw(p * .5) * .6 : 0), 700 + cut * (.45 + .55 * Math.exp(-s / .12)), .62) * e; }, .26, .22); } };
const tune = (t, g, { wide = 1, cut = 3600, up = 0, from = 0, to = 32, play = lead } = {}) => { for (const [u, d, m] of TUNE) if (u >= from && u < to) play(m + up, t + (u - from) * BEAT / 4, d * BEAT / 4 * .92, g, wide, cut); };

/* ---- the notes */
const CH = { D: [50, 57, 61, 64, 66], Bm: [47, 54, 57, 61, 66], G: [43, 50, 54, 59, 66], A: [45, 52, 57, 59, 64] }, ROOT = { D: 38, Bm: 35, G: 31, A: 33 }, /* one for every bar until the tube goes out */ WAY = 'Bm G D A Bm D A Bm G D A Bm G Bm G Bm G D A Bm G D G A'.split(' '), chord = (t) => WAY[Math.floor(t / BAR + 1e-6)], up8 = (n) => n.slice(1).map((m) => m + 12);
const arp = (t, c, g, step = 2, n = 16 / step) => { for (let i = 0; i < n; i++) glass(CH[c][[0, 3, 1, 4, 2, 4, 1, 3][i % 8] % 5] + 24, t + i * step * BEAT / 4, g * (i % 2 ? .8 : 1), i % 2 ? .5 : -.5, .6); };
const riff = (t, c, g, open = 1, to = 4) => { for (const [b, d, o] of [[0, .12, 0], [.75, .1, 0], [1.5, .16, 12], [2, .1, 0], [2.75, .1, 7], [3.5, .16, 12]]) if (b < to) bass(ROOT[c] + o, t + b * BEAT, d, g, open); };
const ticks = (t, g, n = 16) => { for (let i = 0; i < n; i++) hat(t + i * BEAT / 4, (i % 2 ? .28 : .45) * g, false, i % 2 ? -.3 : .3); };
const beat = (t, g = 1, back = 1) => { for (let b = 0; b < 4; b++) { kick(t + b * BEAT, (b ? .88 : 1) * g); hat(t + (b + .5) * BEAT, .8 * g, true, .15); } if (back) { clap(t + BEAT, .85 * g); clap(t + 3 * BEAT, .95 * g); } };

/* 0 to 4, the mask: the riff alone, half time, and the hum of a picture */
stab(up8(CH.Bm), 0, .8, .3, 3400); boom(0, .45);
for (const [k, c] of [[0, 'Bm'], [1, 'G']]) { const t = k * BAR; pad(CH[c], t, BAR - .02, .62, .35 + .15 * k); riff(t, c, .8, .55 + .2 * k); kick(t, .8); kick(t + BAR / 2, .7); arp(t, c, .28 + .08 * k); if (k) ticks(t, .6); }
/* 4 to 9, the flight: no drums, the tune an octave higher, air at every border between two places */
for (const [k, c, len] of [[2, 'D', BAR], [3, 'A', BAR], [4, 'Bm', BAR / 2]]) { const t = k * BAR; pad(CH[c], t, len, .95, .8, .5); pad(up8(CH[c]).slice(0, 3), t, len, .42, 1.3); bass(ROOT[c], t, len * .9, .5, .4); arp(t, c, .34, 1, len * 8); }
stab(up8(CH.D), 4, .8, .5, 4200); boom(4, .5); tune(4, .5, { up: 0, cut: 1700, wide: .7 }); tune(8, .5, { to: 7, cut: 2100, wide: .7 }); tune(4, .22, { play: (m, t, d, g) => glass(m + 12, t, g * 2.2, .2, .9) });
{ let was = 0; for (let f = 0; f < 300; f++) { const s = BARS.s0 + (BARS.s1 - BARS.s0) * scrolled(f / 60), n = Math.floor(s + .5); if (n > was) { was = n; const t = 4 + f / 60; whoosh(t - .34, .62, .42, n % 2 ? .45 : -.45, 240, 2100); } } }
riser(7.8, 1.2, .45);
/* 9, something sits there: almost nothing for two beats. 10: toss it, and the beat is there */
{ const t = 9; stab(up8(CH.G), t, .7, .2, 2600); riff(t, 'G', .8, .4, 2); ticks(t, .5, 8); pad(CH.G, t, BAR / 2 - .1, .4, .2); click(t + BEAT, .5, 2300, .1); riser(t, 1, .5); snare(9.75, .3); snare(9.875, .4); }
boom(10, .7);
/* 10 to 26, the beat, and a step more with every chapter */
for (let k = 5; k < 13; k++) { const t = k * BAR, c = chord(t), l = (k - 5) / 7; beat(t, .95); riff(t, c, .95); ticks(t, .75 + .35 * l); pad(CH[c], t, BAR - .02, .62 + .22 * l, .5 + .4 * l); arp(t, c, .30 + .10 * l); if (k > 8) stab(up8(CH[c]), t + 1.5 * BEAT, .42, .2, 3400); if (k % 4 === 2) { snare(t + 3.5 * BEAT, .35); snare(t + 3.75 * BEAT, .5); } }
tune(14, .62, { cut: 2700 }); tune(22, .78, { cut: 3500 });
/* 26 to 30, into the snow globe: the drums thin out, the light goes up, then a breath */
{ let t = 26; kick(t); kick(t + BAR / 2, .8); pad(CH.Bm, t, BAR, .8, .9, -.35); bass(ROOT.Bm, t, 1.7, .55, .4); arp(t, 'Bm', .4, 1); hat(t + BEAT, .5, true); hat(t + 3 * BEAT, .4, true); t = 28; pad(CH.G, t, 1.35, .7, .55, -.75); bass(ROOT.G, t, 1.3, .4, .25); for (let i = 0; i < 12; i++) glass(harp(12 + (i * 7) % 18), t + i * .125, .30 * (1 - i / 15), Math.sin(i * 2.4) * .8, .9); }
/* 30 to 34 belongs to ARRAY. 34: the band plays the beat it has just been given */
const given = (t, c, g = 1) => { for (const [i, o] of [[0, 0], [3, 12], [6, 7], [11, c === 'G' || c === 'D' || c === 'A' ? 4 : 3]]) bass(ROOT[c] + o, t + i * BEAT / 4, .15, g); stab(up8(CH[c]), t + 2 * BEAT, .5 * g, .3, 3800); glass(CH[c][4] + 24, t + 3.5 * BEAT, .5, .4); };
boom(34, .8); for (let k = 17; k < 23; k++) { const t = k * BAR, c = chord(t); beat(t, 1); ticks(t, 1.1); given(t, c); pad(CH[c], t, BAR - .02, .85, .9); pad(up8(CH[c]).slice(0, 3), t, BAR - .02, .35, 1.2); arp(t, c, .4, k < 21 ? 2 : 1); }
tune(34, .95, { cut: 4300 }); tune(38, .85, { cut: 4300 });
/* 42 to 48, the run: a snare on every cut, then a roll that has no way out */
for (let i = 0; i < 8; i++) snare(42 + i * BEAT, .45 + .03 * i, 1 + i * .02); riser(43, 5, .95);
{ const t = 46; pad(CH.A, t, 1.97, 1.1, 1.1, 1.8); for (let b = 0; b < 4; b++) { kick(t + b * BEAT); if (b < 3) bass([33, 35, 36][b], t + (b + .5) * BEAT, .16); } for (let i = 0; i < 24; i++) { const s = i < 8 ? i * .125 : 1 + (i - 8) * .0625; snare(t + s, .22 + .022 * i, 1 + s * .16); } ticks(t, 1.1); }
/* every cut is heard */
CUTS.forEach((c, i) => { if (!i || c.at >= HUSH || c.at === 30 || c.at === 4 || c.at === 9) return; const run = c.at >= 42, n = CUTS.slice(0, i).filter((k) => k.at >= 42).length; stab(up8(CH[chord(c.at)]).map((m) => m + (run ? [0, 0, 0, 0, 0, 0, 0, 0, 9, 11, 12, 14][n] : 0) * (c.at >= 46 ? 1 : 0)), c.at, c.end - c.at > .6 ? .85 : .68, .24, 4400); if (c.end - c.at >= .5) whoosh(c.at - .14, .22, .36, i % 2 ? .5 : -.5, 600, 4200); });
/* 48: a tube goes out. A line, a dot, a crackle, and then the night */
{ let p = 0; voice(dry, HUSH, .5, .30, 0, (s) => { p += (60 + 7400 * Math.exp(-s / .045)) / SR; return Math.sin(TAU * p) * Math.exp(-s / .13); }, .5); let b = 0; voice(dry, HUSH, .4, .8, 0, (s) => { b += (44 + 90 * Math.exp(-s / .02)) / SR; return Math.sin(TAU * b) * Math.exp(-s / .1); }, .2); const f = svf(); voice(dry, HUSH + .02, .7, .16, .1, (s) => f(noise(), 5200, .7, 1) * Math.exp(-s / .16) * (rnd() < .3 ? 1.6 : .4), .3); const n = svf(), n2 = svf(); voice(dry, HUSH + .35, WIPE + .75 - HUSH - .35, .030, 0, (s) => (n(noise(), 420 + 120 * Math.sin(s * 1.7), .9) + .25 * n2(noise(), 2100, .8, 1)) * smooth(0, .8, s) * (1 - smooth(2.2, 2.55, s))); }
thock(49, .8); for (let i = 0; i < PATH.length; i++) click(WIPE + i * KEY, .5 + (i % 3) * .08, 1500 + 900 * rnd(), .2);
/* 52: all of them */
[['G', 0], ['A', 1], ['Bm', 2]].forEach(([c, k]) => { const t = DROP + k * BAR, n = CH[c], r = ROOT[c]; pad(n.map((m) => m + 12), t, BAR, 1.4, 1.6, .4); pad(n, t, BAR, 1.0, 1.0);
  for (let b = 0; b < 4; b++) { kick(t + b * BEAT, 1.05); hat(t + (b + .5) * BEAT, 1, true, .15); stab(up8(n), t + b * BEAT + (b % 2 ? BEAT / 2 : 0), .95, .34, 5200); } clap(t + BEAT, 1.1); clap(t + 3 * BEAT, 1.1); ticks(t, 1.15); for (const [i, o] of [[0, 0], [3, 12], [6, 7], [8, 0], [11, 12], [14, 7]]) bass(r + o, t + i * BEAT / 4, .16, 1.05); });
boom(DROP, 1.35); tune(DROP, 1.75, { cut: 6400 }); tune(DROP + 2 * BAR, 1.55, { cut: 6400, to: 16 }); for (let i = 0; i < 32; i++) glass(harp(i), DROP + i * .04, .34 + .01 * i, -.8 + 1.6 * i / 31, .9); boom(CREDIT + 1, .3);
/* 58: the wall comes apart. The drums stop, every room that lands is one note */
{ const t = FORM; boom(t, .35); pad(CH.A, t, 1.95, 1.0, .5, 2.6); pad(up8(CH.A), t, 1.95, .5, .6, 2.2); bass(ROOT.A, t, 1.9, .55, .35); for (let b = 0; b < 4; b++) kick(t + b * BEAT, .55 + .1 * b); riser(t + .3, 1.7, .75); for (let i = 0; i < 32; i++) glass(harp(i), lands(i), .62 + .012 * i, -.7 + 1.4 * i / 31, .9); for (let i = 0; i < 8; i++) snare(t + 1.5 + i * .0625, .14 + .04 * i, 1.1); }
/* 60: the word */
{ const t = LAND; boom(t, .85); kick(t, .85); clap(t, .55); pad([50, 57, 62, 66, 69, 73], t, 3.4, 1.12, 1.3, -.6); stab([62, 66, 69, 73, 76], t, .90, .9, 5600); bass(38, t, 1.6, .62); for (let i = 0; i < 32; i++) glass(harp(i), t + .02 + i * .012, .30, -.8 + 1.6 * i / 31, 1.1); tune(t + .5, .3, { play: (m, s, d, g) => glass(m, s, g * 2, 0, 1.2), to: 8 }); }
thock(OPEN, .7); click(OPEN, .5, 2600, -.4); thock(PRESS, 1); for (let i = 0; i < 32; i++) glass(harp(i), PRESS + .05 + i * .022, .36, -.7 + 1.4 * i / 31, 1.2); stab([62, 66, 69, 74], PRESS + .04, .35, .5, 3600);

/* ---- what the rooms sound like: recorded from the rooms, brought to one level, faded at the cuts. db: loudest moment of the room */
const LEVEL = { 'x-ray': -17, foray: -23, respray: -25, brayer: -25, spray: -25, raymarch: -14, rayleigh: -15, rayon: -16, crayon: -17, stray: -18, raytrace: -17, 'electric-ray': -16, astray: -16, array: -9.5, pray: -21 };
/* wind, spray and a roller are noise up to the last octave. Next to the hats of the band that only hisses, so they keep this much of what lies above 4 kHz */
const SOFT = { foray: .42, respray: .28, brayer: .28, spray: .25 };
const heard = {}; for (const c of CUTS) {
  const f = path.join(OUT, q, (c.id === 'array' ? '../draft/array-sound' : c.id) + '.wav'); if (!fs.existsSync(f)) { console.log('no sound yet:', c.id); continue; } const b = fs.readFileSync(f), n = (b.length - 44) / 8, len = Math.min(c.end, c.id === 'pray' ? DROP - .62 : 99) - c.at, tail = c.id === 'pray' ? .03 : c.end === HUSH ? .01 : c.end - c.at > 1.5 ? .35 : .16, L = Math.min(n, S(len + tail), N - S(c.at)); const x = [new Float32Array(L), new Float32Array(L)]; for (let i = 0; i < L; i++) for (const k of [0, 1]) x[k][i] = b.readFloatLE(44 + i * 8 + k * 4);
  /* alone in the room a machine sounds rounder than on a phone: its hats and claps come up by 9 dB */
  if (c.id === 'array') for (const y of x) { let lp = 0; for (let i = 0; i < L; i++) { lp += .52 * (y[i] - lp); y[i] += 1.9 * (y[i] - lp); } }
  if (SOFT[c.id]) for (const y of x) { let lp = 0; for (let i = 0; i < L; i++) { lp += .40 * (y[i] - lp); y[i] = lp + SOFT[c.id] * (y[i] - lp); } }
  const w = S(.3); let top = 0; for (let a = 0; a < Math.min(L, S(len)); a += w >> 1) { let s = 0, m = 0; for (let i = a; i < Math.min(a + w, L); i++, m++) s += x[0][i] ** 2 + x[1][i] ** 2; top = Math.max(top, Math.sqrt(s / 2 / w)); } if (top < 2e-4) { heard[c.id] = 'silent'; continue; }
  const want = LEVEL[c.id] ?? -18, g = Math.min(10 ** ((want - 20 * Math.log10(top)) / 20), 60); heard[c.id] = `${(20 * Math.log10(g)).toFixed(0)} dB`; const a = S(c.at); for (let i = 0; i < L; i++) { const t = i / SR, e = Math.min(1, t / .004) * (1 - smooth(len, len + tail - .005, t)) * g; for (const k of [0, 1]) { rooms[k][a + i] += x[k][i] * e; if (c.id !== 'pray') (c.id === 'array' ? air : verb)[k][a + i] += x[k][i] * e * .10; } }
}

/* ---- the desk: duck under the kick, echo, room, glue */
kicks.sort((a, b) => a[0] - b[0]); { let k = 0, last = -9, g = 1; for (let i = 0; i < N; i++) { const t = i / SR; while (k < kicks.length && kicks[k][0] <= t) { last = kicks[k][0]; g = kicks[k][1]; k++; } const d = t - last, u = d < .24 ? g * (1 - d / .24) ** 1.6 : 0; duck[0][i] *= 1 - .62 * u; duck[1][i] *= 1 - .62 * u; rooms[0][i] *= 1 - .35 * u; rooms[1][i] *= 1 - .35 * u; } }
{ const d = S(BEAT * .75), fb = .38; for (let i = d; i < N; i++) { if (i >= S(HUSH) && i - d < S(HUSH)) continue; const l = echo[0][i - d], r = echo[1][i - d]; echo[0][i] += r * fb; echo[1][i] += l * fb; dry[0][i] += r * .55; dry[1][i] += l * .55; } }
const hall = (x, tune) => { const o = new Float32Array(N); for (const [d0, fb] of [[1557, .842], [1617, .842], [1491, .842], [1422, .842], [1277, .842], [1356, .842], [1188, .842], [1116, .842]]) { const d = Math.round((d0 + tune) * 1.35), b = new Float32Array(d); let p = 0, lp = 0; for (let i = 0; i < N; i++) { if (i === S(HUSH)) { b.fill(0); lp = 0; } const y = b[p]; lp = y * .72 + lp * .28; b[p] = x[i] + lp * fb; p = (p + 1) % d; o[i] += y * .125; } } for (const d of [225, 556, 441, 341]) { const b = new Float32Array(d + tune); let p = 0; for (let i = 0; i < N; i++) { if (i === S(HUSH)) b.fill(0); const y = b[p], v = o[i] + y * .5; b[p] = v; o[i] = y - v * .5; p = (p + 1) % b.length; } } return o; };
const R = [hall(verb[0], 0), hall(verb[1], 23)], mix = bus(), band = bus();
/* the room around ARRAY's machine is its own: the band's is shut while it plays */
[hall(air[0], 0), hall(air[1], 23)].forEach((h, c) => { for (let i = S(30); i < N; i++) rooms[c][i] += h[i] * 1.5; });
for (let c = 0; c < 2; c++) { let hp = 0, x1 = 0, lp = 0; for (let i = 0; i < N; i++) { const x = dry[c][i] + duck[c][i] + R[c][i] * .62; hp = .9965 * (hp + x - x1); x1 = x; lp += .60 * (hp - lp); band[c][i] = lp + .50 * (hp - lp); } let rl = 0; for (let i = 0; i < N; i++) { const x = rooms[c][i]; rl += .60 * (x - rl); if (i < S(30) || i >= S(34)) rooms[c][i] = rl + .6 * (x - rl); } }
/* the band goes quiet for ARRAY, stops with the tube, and nothing rings on into the last half second before the drop */
for (let i = 0; i < N; i++) { const t = i / SR; let g = 1, r = 1; if (t >= 29.7 && t < 34) g = Math.exp(-(t - 29.7) / .07); if (t >= 46 && t < HUSH) g = 1 - .25 * clamp((t - 46) / 2); if (t >= HUSH && t < DROP) { g = 1 - smooth(WIPE + PATH.length * KEY + .02, WIPE + PATH.length * KEY + .16, t); r = g; } if (t > DUR - .9) { g *= clamp((DUR - t) / .9) ** 1.4; r = g; }
  for (const k of [0, 1]) { band[k][i] *= g; rooms[k][i] *= r; mix[k][i] = band[k][i] + rooms[k][i] * 1.6; } }
if (process.argv.includes('--stems')) { const db = (x, a, b) => { let s = 0; for (let i = S(a); i < S(b); i++) s += x[0][i] ** 2 + x[1][i] ** 2; return 10 * Math.log10(s / (2 * (S(b) - S(a))) + 1e-12); }; for (const c of CUTS) { const e = Math.min(c.end, DROP); console.log(c.id.padEnd(13), String(c.at).padStart(6), 'music', db(band, c.at, e).toFixed(1).padStart(6), 'room', (db(rooms, c.at, e) + 4.1).toFixed(1).padStart(6), 'raised by', heard[c.id]); } }
for (const c of mix) for (let i = 0; i < N; i++) c[i] = Math.tanh(c[i] * .46) / Math.tanh(1);
const save = (x, f) => { const h = Buffer.alloc(44), d = new Float32Array(N * 2); for (let i = 0; i < N; i++) { d[i * 2] = x[0][i]; d[i * 2 + 1] = x[1][i]; } h.write('RIFF', 0); h.writeUInt32LE(36 + N * 8, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(3, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 8, 28); h.writeUInt16LE(8, 32); h.writeUInt16LE(32, 34); h.write('data', 36); h.writeUInt32LE(N * 8, 40); fs.writeFileSync(f, Buffer.concat([h, Buffer.from(d.buffer)])); };
const raw = out.replace(/\.wav$/, '.raw.wav'); save(mix, raw); if (process.argv.includes('--stems')) { save(band, path.join(OUT, 'band.wav')); save(rooms, path.join(OUT, 'rooms.wav')); }
/* loudness: -14 LUFS and peaks under -1 dB in the finished film. AAC adds to the peaks, so both are measured after encoding and set again */
const loud = (f) => { const e = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', f, '-af', 'ebur128=peak=true:framelog=quiet', '-f', 'null', '-'], { encoding: 'utf8' }).stderr; return [+/I:\s+(-?[\d.]+) LUFS/.exec(e)[1], +/Peak:\s+(-?[\d.]+) dBFS/.exec(e)[1]]; };
const was = loud(raw); let gain = -14 - was[0], cap = .72, now; const aac = out.replace(/\.wav$/, '.m4a'), ff = (...a) => { const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...a], { encoding: 'utf8' }); if (r.status) throw new Error(r.stderr); };
for (let k = 0; k < 6; k++) { ff('-i', raw, '-af', `volume=${gain.toFixed(2)}dB,aresample=192000,alimiter=limit=${cap.toFixed(3)}:attack=3:release=60:level=disabled,aresample=48000`, '-c:a', 'pcm_s24le', out); ff('-i', out, '-c:a', 'aac', '-b:a', '320k', aac); now = loud(aac); if (Math.abs(now[0] + 14) < .2 && now[1] <= -1.1) break; gain += -14 - now[0]; if (now[1] > -1.1) cap *= 10 ** ((-1.3 - now[1]) / 20); } fs.rmSync(raw); fs.rmSync(aac);
console.log(`${path.basename(out)} ${DUR} s, ${now[0]} LUFS, true peak ${now[1]} dB (was ${was[0]} and ${was[1]})`);
