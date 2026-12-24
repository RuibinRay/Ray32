/*
 * The music of the second film, "This is a web page.". Same players, same notes and the same desk as the trailer (trailer/score.mjs), another piece.
 *   node trailer/address-score.mjs     -> trailer/out/address/score.wav
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { BEAT, BAR, DUR, CUTS, HUSH, DROP, CREDIT, PRESS, PATH, WIPE, KEY } from './address.mjs';
const SR = 48000, TAIL = 0, N = Math.round((DUR + TAIL) * SR), TAU = Math.PI * 2;
const out = path.join(import.meta.dirname, 'out/address/score.wav'); fs.mkdirSync(path.dirname(out), { recursive: true });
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
/* ---- the piece: a riff that starts at once, thinner cuts, a typed silence, and everything together */
const bar = (t, c, lvl) => { const n = CH[c], r = ROOT[c]; pad(n, t, BAR - .02, .6 + .12 * lvl, .4 + .2 * lvl);
  for (let b = 0; b < 4; b++) { if (lvl > 0 || b % 2 === 0) kick(t + b * BEAT, b ? .85 : 1); if (lvl > 1) hat(t + (b + .5) * BEAT, .8, true, .15); } if (lvl > 0) { clap(t + BEAT, .8); clap(t + 3 * BEAT, .9); }
  for (let i = 0; i < 16; i++) if (i % 4 !== 2 && (lvl > 1 || i % 2 === 0)) hat(t + i * BEAT / 4, i % 2 ? .28 : .45, false, i % 2 ? -.3 : .3);
  for (const [b, d, o] of [[0, .12, 0], [.75, .1, 0], [1.5, .16, 12], [2, .1, 0], [2.75, .1, 7], [3.5, .16, 12]]) bass(r + o, t + b * BEAT, d, .95);
  for (let i = 0; i < 8; i++) glass(n[[0, 3, 1, 4, 2, 4, 1, 3][i] % n.length] + 24, t + i * BEAT / 2, .4, i % 2 ? .5 : -.5, .6); };
[['Bm', 0], ['Bm', 1], ['G', 1], ['D', 2], ['A', 2], ['Bm', 2], ['G', 2]].forEach(([c, l], k) => bar(k * BAR, c, l));
tune(6, .7, { cut: 2400 }); tune(10, .8, { cut: 3200 });
/* the run: one second, a half, a quarter */
{ const t = 14; pad(CH.A, t, 1.98, 1.1, 1.1, 1.6); for (let b = 0; b < 4; b++) { kick(t + b * BEAT); bass([33, 35, 36, 38][b], t + b * BEAT + BEAT / 2, .16); } for (let i = 0; i < 16; i++) snare(t + i * BEAT / 4, .2 + .035 * i); riser(t - 1, 3, .9); }
/* every cut is heard */
CUTS.forEach((c, i) => { if (!i || c.at >= HUSH) return; const n = c.at < 14 ? ['Bm', 'D', 'A', 'Bm', 'G', 'G', 'A'][i % 7] : 'A'; stab(CH[n].slice(1).map((m) => m + 12 + (c.at >= 14 ? i - 6 : 0)), c.at, c.end - c.at > .6 ? .9 : .7, .24, 4600); whoosh(c.at - .14, .22, .4, i % 2 ? .5 : -.5, 600, 4200); });
{ const f = svf(); voice(dry, 1.0, .9, .3, -.2, (s) => f(noise(), 700 + 2400 * Math.exp(-s / .25), .5, 1) * Math.exp(-s / .3) * Math.min(1, s / .05), .3); } /* the mask burns */
stab(CH.Bm.slice(1).map((m) => m + 12), 0, .8, .3, 3600); boom(0, .4);
/* the drop: the whole wall */
[['G', 0], ['A', 1], ['Bm', 2]].forEach(([c, k]) => { const t = DROP + k * BAR, n = CH[c], r = ROOT[c]; pad(n.map((m) => m + 12), t, BAR, 1.4, 1.6, .4); pad(n, t, BAR, 1.0, 1.0);
  for (let b = 0; b < 4; b++) { kick(t + b * BEAT, 1.05); hat(t + (b + .5) * BEAT, 1, true, .15); stab(n.slice(1).map((m) => m + 12), t + b * BEAT + (b % 2 ? BEAT / 2 : 0), .95, .34, 5200); } clap(t + BEAT, 1.1); clap(t + 3 * BEAT, 1.1);
  for (let i = 0; i < 16; i++) hat(t + i * BEAT / 4, i % 2 ? .3 : .5, false, i % 2 ? -.35 : .35); for (let i = 0; i < 8; i++) bass(r + (i % 4 === 3 ? 12 : 0), t + i * BEAT / 2, .17, i % 2 ? 1 : .7); });
boom(DROP, 1.3); tune(DROP, 1.7, { cut: 6400 }); tune(DROP + 2 * BAR, 1.5, { cut: 6400, to: 16 }); for (let i = 0; i < 32; i++) glass(harp(i), DROP + i * .04, .34 + .01 * i, -.8 + 1.6 * i / 31, .9);
/* the last chord, and the press that sends the colours through */
{ const t = DROP + 3 * BAR; boom(t, .7); pad([50, 57, 62, 66, 69, 73], t, 1.9, 1.4, 1.2, -.5); stab([62, 66, 69, 73, 76], t, 1.0, .8, 5200); bass(38, t, 1.2, .7); for (let i = 0; i < 32; i++) glass(harp(i), PRESS + .05 + i * .022, .34, -.7 + 1.4 * i / 31, 1.2); }
/* ---- what the silence is made of: keys, and at the end one click */
const click = (t, g, q, pan = 0) => { const f = svf(); voice(dry, t, .05, g, pan, (s) => f(noise(), q, .3, 1) * Math.exp(-s / .006), .12); };
for (let i = 0; i < PATH.length; i++) click(WIPE + i * KEY, .5 + (i % 3) * .08, 1500 + 900 * rnd(), .2); { let p = 0; voice(dry, PRESS - .02, .09, .4, 0, (s) => { p += (150 + 260 * Math.exp(-s / .006)) / SR; return Math.sin(TAU * p) * Math.exp(-s / .016); }, .2); }

/* ---- the desk: duck under the kick, echo, room, glue */
kicks.sort((a, b) => a[0] - b[0]); { let k = 0, last = -9, g = 1; for (let i = 0; i < N; i++) { const t = i / SR; while (k < kicks.length && kicks[k][0] <= t) { last = kicks[k][0]; g = kicks[k][1]; k++; } const d = t - last, a = d < .24 ? 1 - .62 * g * (1 - d / .24) ** 1.6 : 1; duck[0][i] *= a; duck[1][i] *= a; } }
{ const d = S(BEAT * .75), fb = .38; for (let i = d; i < N; i++) { const l = echo[0][i - d], r = echo[1][i - d]; echo[0][i] += r * fb; echo[1][i] += l * fb; dry[0][i] += r * .55; dry[1][i] += l * .55; } }
const room = (x, tune) => { const o = new Float32Array(N); for (const [d0, fb] of [[1557, .842], [1617, .842], [1491, .842], [1422, .842], [1277, .842], [1356, .842], [1188, .842], [1116, .842]]) { const d = Math.round((d0 + tune) * 1.35), b = new Float32Array(d); let p = 0, lp = 0; for (let i = 0; i < N; i++) { const y = b[p]; lp = y * .72 + lp * .28; b[p] = x[i] + lp * fb; p = (p + 1) % d; o[i] += y * .125; } } for (const d of [225, 556, 441, 341]) { const b = new Float32Array(d + tune); let p = 0; for (let i = 0; i < N; i++) { const y = b[p], v = o[i] + y * .5; b[p] = v; o[i] = y - v * .5; p = (p + 1) % b.length; } } return o; };
const R = [room(verb[0], 0), room(verb[1], 23)], mix = bus();
for (let c = 0; c < 2; c++) { let hp = 0, x1 = 0, lp = 0; for (let i = 0; i < N; i++) { const x = dry[c][i] + duck[c][i] + R[c][i] * .62; hp = .9965 * (hp + x - x1); x1 = x; lp += .41 * (hp - lp); mix[c][i] = hp + .62 * (hp - lp); } }
/* nothing rings on into the typing, and nothing covers the drop */
for (let i = 0; i < N; i++) { const t = i / SR; let g = 1; if (t >= 14 && t < HUSH) g = 1 - .22 * clamp((t - 14) / 2); if (t >= HUSH && t < DROP) g = t < WIPE - .1 ? Math.exp(-(t - HUSH) / .045) : 1; if (t > DUR - .6) g *= clamp((DUR - t) / .6) ** 1.4; mix[0][i] *= g; mix[1][i] *= g; }
for (const c of mix) for (let i = 0; i < N; i++) c[i] = Math.tanh(c[i] * .46) / Math.tanh(1);
const pcm = Buffer.alloc(44 + N * 8); pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + N * 8, 4); pcm.write('WAVEfmt ', 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(3, 20); pcm.writeUInt16LE(2, 22); pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 8, 28); pcm.writeUInt16LE(8, 32); pcm.writeUInt16LE(32, 34); pcm.write('data', 36); pcm.writeUInt32LE(N * 8, 40);
for (let i = 0; i < N; i++) { pcm.writeFloatLE(mix[0][i], 44 + i * 8); pcm.writeFloatLE(mix[1][i], 48 + i * 8); } const raw = out.replace(/\.wav$/, '.raw.wav'); fs.writeFileSync(raw, pcm);
/* loudness: -14 LUFS and peaks under -1 dB in the finished film. AAC adds more than 1 dB to the peaks, so both are measured after encoding and set again */
const probe = spawnSync('ffmpeg', ['-hide_banner', '-i', raw, '-af', 'loudnorm=I=-14:TP=-1.2:LRA=11:print_format=json', '-f', 'null', '-'], { encoding: 'utf8' }).stderr, m = JSON.parse(probe.slice(probe.lastIndexOf('{'), probe.lastIndexOf('}') + 1));
const loud = (f) => { const e = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', f, '-af', 'ebur128=peak=true:framelog=quiet', '-f', 'null', '-'], { encoding: 'utf8' }).stderr; return [+/I:\s+(-?[\d.]+) LUFS/.exec(e)[1], +/Peak:\s+(-?[\d.]+) dBFS/.exec(e)[1]]; };
let up = -14 - Number(m.input_i), cap = .72, now; const aac = out.replace(/\.wav$/, '.m4a'), ff = (...a) => { const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...a], { encoding: 'utf8' }); if (r.status) throw new Error(r.stderr); };
for (let k = 0; k < 6; k++) { ff('-i', raw, '-af', `volume=${up.toFixed(2)}dB,aresample=192000,alimiter=limit=${cap.toFixed(3)}:attack=3:release=60:level=disabled,aresample=48000`, '-c:a', 'pcm_s16le', out); ff('-i', out, '-c:a', 'aac', '-b:a', '256k', aac); now = loud(aac); if (Math.abs(now[0] + 14) < .2 && now[1] <= -1.1) break; up += -14 - now[0]; if (now[1] > -1.1) cap *= 10 ** ((-1.3 - now[1]) / 20); } fs.rmSync(raw); fs.rmSync(aac);
console.log(`${path.basename(out)} ${DUR} s, ${now[0]} LUFS, true peak ${now[1]} dB (was ${m.input_i} and ${m.input_tp})`);
