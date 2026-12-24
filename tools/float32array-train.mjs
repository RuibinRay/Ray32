/*
 * Trains the network in room 20, FLOAT32ARRAY, from nothing: no library, no dataset, no download.
 *   node tools/float32array-train.mjs --look                      a sheet of the handwriting it makes up, in %TEMP%/ray32-f32
 *   node tools/float32array-train.mjs --minutes 12 --threads 7    train, write assets/float32array/net.json + net.bin
 *   node tools/float32array-train.mjs --test                      score the saved weights on fresh handwriting
 *
 * The handwriting is scribbled by the code below: a few ways to write each digit as pen strokes, then every stroke
 * is bent, slanted, stretched and shaken, so no two samples are alike and none is used twice.
 * The network: 28 x 28 pixels > 12 filters > 24 filters > 96 cells > 13 answers and one "none of these".
 */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = path.join(os.tmpdir(), 'ray32-f32');
export const NAMES = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'R', 'A', 'Y', '?'];

/* ------------------------------------------------------------------ random numbers */
export function rng(seed) {
  let a = seed >>> 0;
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.in = (lo, hi) => lo + (hi - lo) * r();
  r.g = (s = 1) => { let u = 0; for (let i = 0; i < 4; i++) u += r(); return (u - 2) * 1.732 * s; };
  r.is = (p) => r() < p;
  r.pick = (l) => l[Math.floor(r() * l.length)];
  return r;
}

/* ------------------------------------------------------------------ pens */
const TAU = Math.PI * 2;
/** a smooth stroke through control points (Catmull-Rom) */
function curve(P, per = 7) {
  const out = [], n = P.length;
  for (let i = 0; i < n - 1; i++) {
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t, h = [-.5 * t3 + t2 - .5 * t, 1.5 * t3 - 2.5 * t2 + 1, -1.5 * t3 + 2 * t2 + .5 * t, .5 * t3 - .5 * t2];
      out.push([a[0] * h[0] + b[0] * h[1] + c[0] * h[2] + d[0] * h[3], a[1] * h[0] + b[1] * h[1] + c[1] * h[2] + d[1] * h[3]]);
    }
  }
  out.push([...P[n - 1]]); return out;
}
/** straight strokes with corners that may be rounded off */
function poly(P, r, round = r.in(0, .9)) {
  let q = [];
  for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < 8; k++) q.push([P[i][0] + (P[i + 1][0] - P[i][0]) * k / 8, P[i][1] + (P[i + 1][1] - P[i][1]) * k / 8]);
  q.push([...P[P.length - 1]]);
  const passes = Math.round(round * 4);
  for (let s = 0; s < passes; s++) q = q.map((p, i) => (i === 0 || i === q.length - 1 ? p : [(q[i - 1][0] + p[0] * 2 + q[i + 1][0]) / 4, (q[i - 1][1] + p[1] * 2 + q[i + 1][1]) / 4]));
  return q;
}
function ring(cx, cy, rx, ry, a0, sweep, r, wob = 1) {
  const n = 28, w2 = r.g(.045) * wob, w3 = r.g(.035) * wob, f2 = r.in(0, TAU), f3 = r.in(0, TAU), drift = r.g(.09) * wob, out = [];
  for (let i = 0; i <= n; i++) { const t = i / n, a = a0 + sweep * t, m = 1 + w2 * Math.cos(2 * a + f2) + w3 * Math.cos(3 * a + f3) + drift * (t - .5); out.push([cx + Math.cos(a) * rx * m, cy + Math.sin(a) * ry * m]); }
  return out;
}

/* ------------------------------------------------------------------ ways to write each one. y goes down. */
const UP = -Math.PI / 2;
const WAYS = [
  /* 0 */ [[1, (r) => { const s = r.is(.75) ? -1 : 1; return [ring(.5, .5, r.in(.24, .5), .5, UP + r.g(.45), s * r.in(TAU * .93, TAU * 1.13), r, 1.2)]; }],
    [.06, (r) => [ring(.5, .5, r.in(.3, .42), .5, UP + r.g(.3), -TAU * 1.02, r), poly([[.78, .1], [.22, .9]], r, 0)]]],
  /* 1 */ [[1, (r) => [curve([[.5 + r.g(.04), 0], [.5 + r.g(.03), .5], [.5 + r.g(.04), 1]])]],
    [1, (r) => { const f = r.in(.12, .34), d = r.in(.14, .36); return [poly([[.5 - f, d], [.5, 0], [.5 + r.g(.03), 1]], r, r.in(0, .6))]; }],
    [.5, (r) => { const f = r.in(.12, .32), d = r.in(.12, .32), b = r.in(.18, .36); return [poly([[.5 - f, d], [.5, 0], [.5, 1]], r, r.in(0, .4)), poly([[.5 - b, 1 + r.g(.02)], [.5 + b * r.in(.8, 1.2), 1 + r.g(.02)]], r, 0)]; }]],
  /* 2 */ [[1, (r, j) => { const c = curve([j(.08, .26), j(.24, .06), j(.52, 0), j(.82, .13), j(.86, .36), j(.62, .62), j(.33, .84), j(.06, .99, .6)]); return [c.concat(poly([c[c.length - 1], j(.5, .99, .6), j(.96, .98)], r, .2).slice(1))]; }],
    [.7, (r, j) => { const k = r.in(.06, .16); return [curve([j(.1, .24), j(.28, .04), j(.56, 0), j(.82, .15), j(.8, .4), j(.52, .7), j(.22, .95), j(.08, .96 - k * .3), j(.12, .9 - k), j(.32, .9 - k * .3), j(.6, .99), j(.96, .93)])]; }],
    [.45, (r, j) => [poly([j(.06, .06), j(.88, .03), j(.06, .98), j(.96, .98)], r, r.in(.1, 1.1))]],
    [.5, (r, j) => [curve([j(.1, .2), j(.45, .0), j(.85, .16), j(.78, .46), j(.4, .78), j(.05, .98), j(.4, .9), j(.96, 1)])]]],
  /* 3 */ [[1, (r, j) => { const m = j(r.in(.3, .5), .47); return [curve([j(.1, .13), j(.42, 0), j(.8, .1), j(.82, .32), m]).concat(curve([m, j(.8, .56), j(.92, .78), j(.55, 1), j(.06, .88)]).slice(1))]; }],
    [.7, (r, j) => { const m = j(.4, .4); return [poly([j(.1, .02), j(.84, .02), m], r, .3).concat(curve([m, j(.78, .46), j(.92, .74), j(.52, 1), j(.04, .88)]).slice(1))]; }],
    [.35, (r, j) => [curve([j(.12, .12), j(.45, 0), j(.82, .14), j(.7, .38), j(.42, .5), j(.36, .43), j(.46, .4), j(.78, .56), j(.9, .8), j(.5, 1), j(.06, .87)])]],
    [.5, (r, j) => { const m = j(.62, .46); return [curve([j(.1, .06), j(.6, 0), j(.88, .2), m]).concat(curve([m, j(.9, .64), j(.76, .93), j(.36, 1), j(.05, .9)]).slice(1))]; }]],
  /* 4 */ [[1, (r, j) => { const x = r.in(.55, .8), y = r.in(.5, .72), t = r.in(0, .34); return [poly([j(r.in(.12, .42), 0), j(.04, y), j(.96, y + r.g(.03))], r, r.in(0, .6)), poly([j(x, t), j(x + r.g(.03), 1)], r, 0)]; }],
    [1, (r, j) => { const x = r.in(.6, .78), y = r.in(.55, .74); return [poly([j(x, 0), j(.03, y), j(.97, y + r.g(.02))], r, r.in(0, .35)), poly([j(x, r.in(-.03, .05)), j(x + r.g(.02), 1)], r, 0)]; }],
    [.6, (r, j) => { const x = r.in(.62, .8), y = r.in(.55, .7); return [poly([j(x + .16, y), j(.03, y), j(x, 0), j(x, 1)], r, r.in(0, .3))]; }],
    [.45, (r, j) => { const x = r.in(.7, .9), y = r.in(.42, .58); return [curve([j(.12, 0), j(.06, y * .6), j(.2, y), j(.6, y), j(x, y * .8)]), poly([j(x, 0), j(x + r.g(.03), 1)], r, 0)]; }]],
  /* 5 */ [[1, (r, j) => { const a = j(.16, r.in(.4, .5)); return [poly([j(.88, .02), j(.2, .02), a], r, r.in(0, .4)).concat(curve([a, j(.5, .36), j(.88, .54), j(.86, .82), j(.46, 1), j(.05, .9)]).slice(1))]; }],
    [.9, (r, j) => { const a = j(.17, r.in(.4, .5)); return [poly([j(.2, .04), a], r, 0).concat(curve([a, j(.52, .37), j(.9, .58), j(.82, .87), j(.42, 1), j(.05, .88)]).slice(1)), poly([j(.18, .03), j(.9, r.in(-.03, .06))], r, 0)]; }],
    [.45, (r, j) => [curve([j(.88, .03), j(.42, .02), j(.18, .14), j(.18, .4), j(.55, .42), j(.88, .64), j(.72, .94), j(.36, 1), j(.05, .9)])]]],
  /* 6 */ [[1, (r, j) => [curve([j(.72, .02), j(.36, .18), j(.1, .52), j(.12, .84), j(.45, 1), j(.84, .86), j(.82, .6), j(.5, .5), j(.2, .62), j(.12, .78)])]],
    [.7, (r, j) => [curve([j(.56, 0), j(.26, .3), j(.08, .66), j(.22, .94), j(.6, .99), j(.86, .78), j(.66, .56), j(.34, .6), j(.14, .78)])]],
    [.5, (r, j) => { const c = r.in(.18, .28); return [poly([j(.2, 0), j(.12, .7)], r, 0).concat(ring(.46, 1 - c, .36, c, Math.PI, -TAU * r.in(.95, 1.08), r).slice(1))]; }]],
  /* 7 */ [[1, (r, j) => [poly([j(.04, .03), j(.95, .02), j(r.in(.22, .5), 1)], r, r.in(0, .5))]],
    [.6, (r, j) => [poly([j(.07, .2), j(.07, .03), j(.95, .03), j(r.in(.25, .5), 1)], r, r.in(0, .35))]],
    [.7, (r, j) => { const e = r.in(.25, .48), y = r.in(.42, .58), x = .95 + (e - .95) * y; return [poly([j(.05, .03), j(.95, .03), j(e, 1)], r, r.in(0, .4)), poly([j(x - r.in(.2, .32), y), j(x + r.in(.16, .3), y + r.g(.03))], r, 0)]; }],
    [.7, (r, j) => { const c = j(.92, .03); return [poly([j(.05, .06), c], r, 0).concat(curve([c, j(.62, .4), j(.44, .7), j(.4, 1)]).slice(1))]; }]],
  /* 8 */ [[1, (r, j) => { const e = j(.84, .16); return [curve([e, j(.5, 0), j(.16, .2), j(.46, .46), j(.88, .74), j(.5, 1), j(.1, .76), j(.5, .48), [e[0] + r.g(.05), e[1] + r.g(.05)]])]; }],
    [.6, (r, j) => { const e = j(.18, .16); return [curve([e, j(.5, 0), j(.84, .2), j(.54, .46), j(.1, .74), j(.5, 1), j(.9, .76), j(.5, .48), [e[0] + r.g(.05), e[1] + r.g(.05)]])]; }],
    [.7, (r) => { const a = r.in(.2, .27), b = .5 - a, s = r.is(.5) ? 1 : -1; return [ring(.5 + r.g(.03), a, r.in(.24, .36), a, Math.PI / 2 + r.g(.5), s * TAU * r.in(.97, 1.08), r), ring(.5, 1 - b, r.in(.3, .44), b + r.in(0, .03), UP + r.g(.5), s * TAU * r.in(.97, 1.08), r)]; }]],
  /* 9 */ [[1, (r, j) => { const e = j(.84, .2); return [curve([e, j(.5, 0), j(.12, .22), j(.36, .52), j(.74, .4), e]).concat(poly([e, j(r.in(.7, .86), 1)], r, 0).slice(1))]; }],
    [.8, (r, j) => { const e = j(.84, .18); return [curve([e, j(.48, .0), j(.12, .24), j(.4, .52), j(.78, .36), e]).concat(curve([e, j(.86, .62), j(.64, .97), j(.2, .93)]).slice(1))]; }],
    [.6, (r, j) => { const c = r.in(.2, .28); return [ring(.46, c, .36, c, r.g(.4), -TAU * r.in(.95, 1.08), r), poly([j(.82, r.in(.02, .2)), j(r.in(.6, .86), 1)], r, 0)]; }]],
  /* R */ [[1, (r, j) => { const m = r.in(.44, .58); return [poly([j(.1, 0), j(.1, 1)], r, 0), curve([j(.1, .03), j(.58, .0), j(.9, m * .5), j(.58, m), j(.12, m)]), poly([j(r.in(.2, .5), m), j(.95, 1)], r, 0)]; }],
    [.9, (r, j) => { const m = r.in(.44, .58), k = j(r.in(.14, .4), m); return [poly([j(.1, 0), j(.1, 1)], r, 0), curve([j(.08, .04), j(.55, .0), j(.9, m * .5), j(.56, m * .95), k]).concat(poly([k, j(.95, 1)], r, 0).slice(1))]; }],
    [.6, (r, j) => { const m = r.in(.44, .58), k = j(r.in(.16, .4), m), a = j(.1, .02); return [poly([j(.12, 1), a], r, 0).concat(curve([a, j(.55, .0), j(.9, m * .5), j(.56, m * .95), k]).slice(1), poly([k, j(.95, 1)], r, 0).slice(1))]; }]],
  /* A */ [[1, (r, j) => { const t = j(.5, 0), y = r.in(.55, .76), k = y * .46; return [poly([t, j(.03, 1)], r, 0), poly([[t[0] + r.g(.02), t[1] + r.g(.02)], j(.97, 1)], r, 0), poly([j(.5 - k, y), j(.5 + k, y)], r, 0)]; }],
    [1, (r, j) => { const y = r.in(.55, .76), k = y * .48; return [poly([j(.03, 1), j(.5, 0), j(.97, 1)], r, r.in(0, .7)), poly([j(.5 - k, y), j(.5 + k, y)], r, 0)]; }],
    [.35, (r, j) => { const y = r.in(.45, .62); return [curve([j(.06, 1), j(.1, .35), j(.5, 0), j(.9, .35), j(.94, 1)]), poly([j(.08, y), j(.92, y)], r, 0)]; }],
    [.4, (r, j) => { const a = j(.5, 0); return [poly([a, j(.0, 1), j(1, 1), [a[0] + r.g(.03), a[1] + r.g(.03)]], r, r.in(0, .3))]; }]],
  /* Y */ [[1, (r, j) => { const m = j(.5, r.in(.4, .58)); return [poly([j(.03, 0), m], r, 0), poly([j(.97, 0), m, j(.5, 1)], r, r.in(0, .4))]; }],
    [.8, (r, j) => { const m = j(.5, r.in(.4, .58)); return [poly([j(.03, 0), m, j(.97, 0)], r, r.in(0, .5)), poly([m, j(.5, 1)], r, 0)]; }],
    [.7, (r, j) => { const e = r.in(.12, .36), y = r.in(.45, .6), x = .95 + (e - .95) * y; return [poly([j(.05, 0), [x + r.g(.02), y + r.g(.02)]], r, 0), poly([j(.95, 0), j(e, 1)], r, 0)]; }],
    [.35, (r, j) => [curve([j(.05, 0), j(.12, .36), j(.5, .5), j(.86, .36), j(.95, 0)]), poly([j(.5, .5), j(.5, 1)], r, 0)]]],
];
/* everything else people draw: other letters, shapes, scribbles. The network may answer "none of these". */
const OTHER = [
  (r, j) => [poly([j(.9, 0), j(.1, 0), j(.1, 1), j(.9, 1)], r, .1), poly([j(.1, .5), j(.75, .5)], r, 0)],
  (r, j) => [poly([j(.9, 0), j(.1, 0), j(.1, 1)], r, .1), poly([j(.1, .48), j(.7, .48)], r, 0)],
  (r, j) => [poly([j(.08, 0), j(.08, 1)], r, 0), poly([j(.92, 0), j(.92, 1)], r, 0), poly([j(.08, .5), j(.92, .5)], r, 0)],
  (r, j) => [poly([j(.1, 0), j(.1, 1)], r, 0), poly([j(.9, 0), j(.12, .55), j(.92, 1)], r, 0)],
  (r, j) => [poly([j(.1, 0), j(.1, 1), j(.85, 1)], r, .1)],
  (r, j) => [poly([j(.03, 1), j(.12, 0), j(.5, .65), j(.88, 0), j(.97, 1)], r, .1)],
  (r, j) => [poly([j(.08, 1), j(.08, 0), j(.92, 1), j(.92, 0)], r, .1)],
  (r, j) => [poly([j(.04, 0), j(.96, 0)], r, 0), poly([j(.5, 0), j(.5, 1)], r, 0)],
  (r, j) => [curve([j(.06, 0), j(.08, .6), j(.5, 1), j(.92, .6), j(.94, 0)])],
  (r, j) => [poly([j(.04, 0), j(.5, 1), j(.96, 0)], r, .2)],
  (r, j) => [poly([j(.02, 0), j(.26, 1), j(.5, .3), j(.74, 1), j(.98, 0)], r, .2)],
  (r, j) => [poly([j(.05, 0), j(.95, 1)], r, 0), poly([j(.95, 0), j(.05, 1)], r, 0)],
  (r, j) => [poly([j(.5, 0), j(.5, 1)], r, 0), poly([j(0, .5), j(1, .5)], r, 0)],
  (r, j) => [poly([j(0, .3), j(1, .3)], r, 0), poly([j(0, .7), j(1, .7)], r, 0)],
  (r, j) => [poly([j(0, .5), j(1, .5)], r, 0)],
  (r, j) => [curve([j(.5, .28), j(.3, .02), j(.02, .2), j(.12, .55), j(.5, 1), j(.88, .55), j(.98, .2), j(.7, .02), j(.5, .28)])],
  (r, j) => { const p = []; for (let i = 0; i <= 5; i++) { const a = UP + i * TAU * .4; p.push(j(.5 + Math.cos(a) * .5, .5 + Math.sin(a) * .5, .6)); } return [poly(p, r, 0)]; },
  (r) => [ring(.5, .5, .5, .5, UP, TAU * 1.03, r, .6), ring(.33, .38, .04, .04, 0, TAU, r, 0), ring(.67, .38, .04, .04, 0, TAU, r, 0), ring(.5, .55, .28, .25, .3, 2.5, r, .5)],
  (r) => { const n = 46, turns = r.in(2.2, 3.4), s = r.is(.5) ? 1 : -1, a0 = r.in(0, TAU), o = []; for (let i = 0; i <= n; i++) { const t = i / n, a = a0 + s * turns * TAU * t; o.push([.5 + Math.cos(a) * .5 * t, .5 + Math.sin(a) * .5 * t]); } return [o]; },
  (r, j) => { const n = 4 + Math.floor(r() * 5), p = []; for (let i = 0; i < n; i++) p.push([r(), r()]); return [curve(p)]; },
  (r, j) => { const n = 3 + Math.floor(r() * 5), p = []; for (let i = 0; i < n; i++) p.push([r(), r()]); return [poly(p, r)]; },
  (r) => { const n = 5 + Math.floor(r() * 7), p = [], v = r.is(.5); for (let i = 0; i < n; i++) { const a = i / (n - 1), b = (i % 2) * r.in(.7, 1) + (1 - i % 2) * r.in(0, .3); p.push(v ? [b, a] : [a, b]); } return [poly(p, r)]; },
  (r) => [ring(.25, .5, .25, .3, 0, TAU, r), ring(.75, .5, .25, .3, Math.PI, TAU, r)],
  (r, j) => [poly([j(0, .55), j(.34, 1), j(1, 0)], r, .1)],
  (r, j) => [curve([j(.92, .16), j(.6, 0), j(.1, .24), j(.08, .74), j(.55, 1), j(.95, .86)])],
  (r, j) => [poly([j(.1, 0), j(.1, 1)], r, 0), curve([j(.1, .02), j(.9, .2), j(.95, .55), j(.75, .92), j(.1, 1)])],
  (r, j) => [poly([j(.12, 0), j(.12, 1)], r, 0), curve([j(.12, .02), j(.62, .0), j(.92, .25), j(.6, .5), j(.12, .52)])],
];

/** one sample of class c: pen strokes, bent and shaken */
export function scribble(c, r) {
  const sigma = r.in(.012, .055), j = (x, y, k = 1) => [x + r.g(sigma) * k, y + r.g(sigma) * k];
  let S;
  if (c === 13) S = r.pick(OTHER)(r, j);
  else { const w = WAYS[c]; let t = 0; for (const [p] of w) t += p; t *= r(); let k = 0; while (k < w.length - 1 && (t -= w[k][0]) > 0) k++; S = w[k][1](r, j); }
  /* the hand: width, slant, turn, slow bends, tremble */
  const wide = Math.exp(r.g(.2)) * (c === 1 ? .8 : .74), slant = r.g(.17) + .06, turn = r.g(.085), ca = Math.cos(turn), sa = Math.sin(turn);
  const b = [r.g(.035), r.g(.035), r.g(.03), r.g(.03)], f = [r.in(2, 5), r.in(2, 5), r.in(2, 5), r.in(2, 5)], h = [r.in(0, TAU), r.in(0, TAU), r.in(0, TAU), r.in(0, TAU)];
  const shake = r.is(.6) ? r.in(0, .013) : 0, sf = r.in(9, 26);
  return S.map((s) => {
    const p1 = r.in(0, TAU), p2 = r.in(0, TAU), off = [r.g(.012), r.g(.012)];
    return s.map(([x, y], i) => {
      let u = (x - .5) * wide + off[0], v = y - .5 + off[1];
      u += b[0] * Math.sin(v * f[0] + h[0]) + b[1] * Math.sin(u * f[1] + h[1]); v += b[2] * Math.sin(u * f[2] + h[2]) + b[3] * Math.sin(v * f[3] + h[3]);
      u -= v * slant;
      const q = i / s.length; u += shake * Math.sin(q * sf + p1); v += shake * Math.sin(q * sf * 1.3 + p2);
      return [u * ca - v * sa, u * sa + v * ca];
    });
  });
}

/* ------------------------------------------------------------------ what the page does too: centre, scale, ink */
/** strokes in any units to 28 x 28 pixel units: the longer side of the drawing becomes 20, its middle goes to the middle */
export function fit(S, size = 20) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const s of S) for (const [x, y] of s) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const k = size / Math.max(x1 - x0, y1 - y0, 1e-6), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return S.map((s) => s.map(([x, y]) => [(x - cx) * k + 14, (y - cy) * k + 14]));
}
/** a round pen of radius r, every pixel as dark as the pen covers it */
export function ink(S, r = 1.3, out = new Float32Array(784)) {
  out.fill(0); const m = r + .5;
  for (const s of S) for (let i = 0, n = Math.max(1, s.length - 1); i < n; i++) {
    const a = s[i], b = s[i + 1] || a, dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1e-9;
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0]) - m)), x1 = Math.min(27, Math.ceil(Math.max(a[0], b[0]) + m)), y0 = Math.max(0, Math.floor(Math.min(a[1], b[1]) - m)), y1 = Math.min(27, Math.ceil(Math.max(a[1], b[1]) + m));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + .5 - a[0], py = y + .5 - a[1]; let t = (px * dx + py * dy) / L; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const v = m - Math.hypot(px - dx * t, py - dy * t), q = y * 28 + x; if (v > out[q]) out[q] = v > 1 ? 1 : v;
    }
  }
  return out;
}
/** a training picture: like the page, but never quite centred, never quite the same pen */
export function sample(c, r, out) {
  const S = fit(scribble(c, r), 20 * r.in(.88, 1.06)), ox = r.g(.7), oy = r.g(.7);
  for (const s of S) for (const p of s) { p[0] += ox; p[1] += oy; }
  return ink(S, r.in(.85, 1.85), out);
}

/* ------------------------------------------------------------------ fast matrix products: eighty bytes of SIMD, assembled by hand */
function kernels(memory) {
  const leb = (n) => { const o = []; do { let b = n & 127; n >>>= 7; if (n) b |= 128; o.push(b); } while (n); return o; };
  const str = (s) => [s.length, ...Buffer.from(s)], sec = (id, b) => [id, ...leb(b.length), ...b];
  const get = (i) => [0x20, i], set = (i) => [0x21, i], K = (n) => [0x41, n], ADD = [0x6a], END = [0x0b];
  const bump = (i, by) => [...get(i), ...by, ...ADD, ...set(i)];
  /* locals: 0 A 1 B 2 C 3 m 4 k 5 n | 6 p 7 s 8 d 9 e 10 nb 11 row | 12 a 13 va */
  const inner = [...get(12), 0xfd, 0x13, ...set(13), ...get(8), ...get(10), ...ADD, ...set(9), 0x03, 0x40,
    ...get(8), ...get(8), 0xfd, 0x00, 2, 0, ...get(13), ...get(7), 0xfd, 0x00, 2, 0, 0xfd, 0xe6, 0x01, 0xfd, 0xe4, 0x01, 0xfd, 0x0b, 2, 0,
    ...bump(7, K(16)), ...bump(8, K(16)), ...get(8), ...get(9), 0x49, 0x0d, 0, ...END];
  const body = (forward) => {
    const code = [...get(5), ...K(4), 0x6c, ...set(10), 0x03, 0x40, ...get(forward ? 1 : 2), ...set(11), ...get(4), ...set(6), 0x03, 0x40,
      ...get(0), 0x2a, 2, 0, ...set(12), ...bump(0, K(4)),
      ...get(12), 0x43, 0, 0, 0, 0, 0x5c, 0x04, 0x40, ...get(forward ? 11 : 1), ...set(7), ...get(forward ? 2 : 11), ...set(8), ...inner, ...END,
      ...bump(11, get(10)), ...get(6), ...K(1), 0x6b, 0x22, 6, 0x0d, 0, ...END,
      ...bump(forward ? 2 : 1, get(10)), ...get(3), ...K(1), 0x6b, 0x22, 3, 0x0d, 0, ...END, ...END];
    const full = [3, 6, 0x7f, 1, 0x7d, 1, 0x7b, ...code]; return [...leb(full.length), ...full];
  };
  const b1 = body(true), b2 = body(false);
  const bytes = new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, ...sec(1, [1, 0x60, 6, 0x7f, 0x7f, 0x7f, 0x7f, 0x7f, 0x7f, 0]), ...sec(2, [1, ...str('e'), ...str('m'), 2, 0, 1]), ...sec(3, [2, 0, 0]),
    ...sec(7, [2, ...str('mul'), 0, 0, ...str('tmul'), 0, 1]), ...sec(10, [2, ...b1, ...b2])]);
  return new WebAssembly.Instance(new WebAssembly.Module(bytes), { e: { m: memory } }).exports;
  /* mul:  C[m,n] += A[m,k] B[k,n]      tmul: C[k,n] += A[m,k]' B[m,n] */
}

/* ------------------------------------------------------------------ the network */
export const SHAPE = { w1: [25, 12], b1: [12], w2: [300, 24], b2: [24], w3: [1176, 96], b3: [96], w4: [96, 16], b4: [16] };
const SIZE = Object.values(SHAPE).map((s) => s.reduce((a, b) => a * b)), COUNT = SIZE.reduce((a, b) => a + b);
const slices = (f) => { let o = 0; const r = {}; Object.keys(SHAPE).forEach((k, i) => { r[k] = f.subarray(o, o + SIZE[i]); o += SIZE[i]; }); return r; };

class Net {
  constructor() {
    this.mem = new WebAssembly.Memory({ initial: 64 }); this.k = kernels(this.mem); let at = 1024;
    const f = (n) => { const a = new Float32Array(this.mem.buffer, at, n); at += n * 4 + 16 & ~15; return a; };
    this.W = f(COUNT); this.G = f(COUNT); this.w = slices(this.W); this.g = slices(this.G);
    this.w2t = f(7200); this.w3t = f(1176 * 96); this.w4t = f(1536);
    this.p1 = f(196 * 25); this.a1 = f(196 * 12); this.p2 = f(49 * 300); this.a2 = f(1176); this.h = f(96); this.o = f(16);
    this.d1 = f(196 * 12); this.dp2 = f(49 * 300); this.d2 = f(1176); this.dh = f(96); this.dO = f(16); this.prob = new Float32Array(14);
    this.i1 = new Int32Array(196 * 25); this.i2 = new Int32Array(49 * 25);
    for (let y = 0, q = 0; y < 14; y++) for (let x = 0; x < 14; x++) for (let v = -2; v < 3; v++) for (let u = -2; u < 3; u++, q++) { const X = x * 2 + u, Y = y * 2 + v; this.i1[q] = X < 0 || Y < 0 || X > 27 || Y > 27 ? -1 : Y * 28 + X; }
    for (let y = 0, q = 0; y < 7; y++) for (let x = 0; x < 7; x++) for (let v = -2; v < 3; v++) for (let u = -2; u < 3; u++, q++) { const X = x * 2 + u, Y = y * 2 + v; this.i2[q] = X < 0 || Y < 0 || X > 13 || Y > 13 ? -1 : (Y * 14 + X) * 12; }
  }
  flip() { const t = (a, b, m, n) => { for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) b[j * m + i] = a[i * n + j]; }; t(this.w.w2, this.w2t, 300, 24); t(this.w.w3, this.w3t, 1176, 96); t(this.w.w4, this.w4t, 96, 16); }
  forward(x, r, drop = 0) {
    const { w, k, p1, a1, p2, a2, h, o, i1, i2 } = this, P = (a) => a.byteOffset;
    for (let q = 0; q < 4900; q++) p1[q] = i1[q] < 0 ? 0 : x[i1[q]];
    for (let q = 0; q < 2352; q++) a1[q] = w.b1[q % 12];
    k.mul(P(p1), P(w.w1), P(a1), 196, 25, 12); for (let q = 0; q < 2352; q++) if (a1[q] < 0) a1[q] = 0;
    for (let q = 0; q < 1225; q++) { const s = i2[q], d = q * 12; if (s < 0) for (let c = 0; c < 12; c++) p2[d + c] = 0; else for (let c = 0; c < 12; c++) p2[d + c] = a1[s + c]; }
    for (let q = 0; q < 1176; q++) a2[q] = w.b2[q % 24];
    k.mul(P(p2), P(w.w2), P(a2), 49, 300, 24); for (let q = 0; q < 1176; q++) if (a2[q] < 0) a2[q] = 0;
    h.set(w.b3); k.mul(P(a2), P(w.w3), P(h), 1, 1176, 96);
    for (let q = 0; q < 96; q++) h[q] = h[q] < 0 || (drop && r() < drop) ? 0 : drop ? h[q] / (1 - drop) : h[q];
    o.set(w.b4); k.mul(P(h), P(w.w4), P(o), 1, 96, 16);
    let m = -1e9, s = 0; for (let q = 0; q < 14; q++) if (o[q] > m) m = o[q]; for (let q = 0; q < 14; q++) s += this.prob[q] = Math.exp(o[q] - m); for (let q = 0; q < 14; q++) this.prob[q] /= s;
    return this.prob;
  }
  backward(y) {
    const { g, k, p1, a1, p2, a2, h, d1, dp2, d2, dh, dO, prob, i2 } = this, P = (a) => a.byteOffset;
    dO.fill(0); for (let q = 0; q < 14; q++) { dO[q] = prob[q] - (q === y ? 1 : 0); g.b4[q] += dO[q]; }
    k.tmul(P(h), P(dO), P(g.w4), 1, 96, 16);
    dh.fill(0); k.mul(P(dO), P(this.w4t), P(dh), 1, 16, 96); for (let q = 0; q < 96; q++) { if (h[q] <= 0) dh[q] = 0; g.b3[q] += dh[q]; }
    k.tmul(P(a2), P(dh), P(g.w3), 1, 1176, 96);
    d2.fill(0); k.mul(P(dh), P(this.w3t), P(d2), 1, 96, 1176); for (let q = 0; q < 1176; q++) { if (a2[q] <= 0) d2[q] = 0; g.b2[q % 24] += d2[q]; }
    k.tmul(P(p2), P(d2), P(g.w2), 49, 300, 24);
    dp2.fill(0); k.mul(P(d2), P(this.w2t), P(dp2), 49, 24, 300);
    d1.fill(0); for (let q = 0; q < 1225; q++) { const s = i2[q], d = q * 12; if (s >= 0) for (let c = 0; c < 12; c++) d1[s + c] += dp2[d + c]; }
    for (let q = 0; q < 2352; q++) { if (a1[q] <= 0) d1[q] = 0; g.b1[q % 12] += d1[q]; }
    k.tmul(P(p1), P(d1), P(g.w1), 196, 25, 12);
    return -Math.log(prob[y] + 1e-9);
  }
}
const pickClass = (r) => (r() < .12 ? 13 : Math.floor(r() * 13));

export function score(W, n, seed = 990001, table = null) {
  const net = new Net(); net.W.set(W); const r = rng(seed), x = new Float32Array(784); let ok = 0, digits = 0, dOk = 0, oth = 0, oOk = 0;
  for (let i = 0; i < n; i++) { const c = i % 14; sample(c, r, x); const p = net.forward(x); let b = 0; for (let q = 1; q < 14; q++) if (p[q] > p[b]) b = q; if (table) table[c][b]++; if (c < 13) { digits++; if (b === c) dOk++; } else { oth++; if (b === 13) oOk++; } if (b === c) ok++; }
  return { known: dOk / digits, other: oOk / oth };
}

/* ------------------------------------------------------------------ whole numbers from -127 to 127, one scale per layer */
export function squeeze(W) { const s = slices(W), bin = new Int8Array(COUNT), out = slices(new Float32Array(COUNT)), scales = {}; let at = 0; for (const k in s) { let m = 0; for (const v of s[k]) m = Math.max(m, Math.abs(v)); const q = m / 127 || 1; scales[k] = q; s[k].forEach((v, i) => { const n = Math.round(v / q); bin[at++] = n; out[k][i] = n * q; }); } return { bin, scales, W: Object.values(out).reduce((a, b) => { const c = new Float32Array(a.length + b.length); c.set(a); c.set(b, a.length); return c; }) }; }
export function load() { const j = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/float32array/net.json'), 'utf8')), b = new Int8Array(fs.readFileSync(path.join(ROOT, 'assets/float32array/net.bin'))); const W = new Float32Array(COUNT); let o = 0; Object.keys(SHAPE).forEach((k, i) => { for (let q = 0; q < SIZE[i]; q++, o++) W[o] = b[o] * j.scales[k]; }); return { W, j }; }

/* ------------------------------------------------------------------ run */
if (!isMainThread && workerData?.f32) {
  const { weights, grads, state, id, batch, seed, total } = workerData, W = new Float32Array(weights), G = new Float32Array(grads, id * COUNT * 4, COUNT), L = new Float64Array(state, 64 + id * 16, 2), S = new Int32Array(state, 0, 8);
  const net = new Net(), r = rng(seed + id * 7919), x = new Float32Array(784);
  for (let step = 0; ;) {
    Atomics.wait(S, 0, step); step = Atomics.load(S, 0); if (step < 0) break;
    net.W.set(W); net.flip(); net.G.fill(0); let loss = 0, ok = 0;
    for (let i = 0; i < batch; i++) { const c = pickClass(r); sample(c, r, x); const p = net.forward(x, r, .3); let b = 0; for (let q = 1; q < 14; q++) if (p[q] > p[b]) b = q; ok += b === c; loss += net.backward(c); }
    G.set(net.G); L[0] = loss; L[1] = ok; Atomics.add(S, 1, 1); Atomics.notify(S, 1);
  }
} else if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : Number(process.argv[i + 1]); }, has = (k) => process.argv.includes('--' + k);
  fs.mkdirSync(TMP, { recursive: true });
  if (has('look')) {
    const sharp = (await import('sharp')).default, cols = 24, w = cols * 30, h = 14 * 2 * 30, buf = Buffer.alloc(w * h, 40), r = rng(arg('seed', 3));
    for (let c = 0; c < 14; c++) for (let k = 0; k < cols * 2; k++) { const x = sample(c, r), ox = (k % cols) * 30, oy = (c * 2 + Math.floor(k / cols)) * 30; for (let i = 0; i < 784; i++) buf[(oy + (i / 28 | 0)) * w + ox + i % 28] = x[i] * 255; }
    const f = path.join(TMP, 'look.png'); await sharp(buf, { raw: { width: w, height: h, channels: 1 } }).resize(w * 2, h * 2, { kernel: 'nearest' }).png().toFile(f); console.log(f);
  } else if (has('test')) {
    const { W } = load(), table = NAMES.map(() => new Int32Array(14)), t = Date.now(), s = score(W, arg('n', 28000), arg('seed', 424242), table);
    console.log(`known signs ${(s.known * 100).toFixed(2)} %, others called others ${(s.other * 100).toFixed(1)} %, ${Date.now() - t} ms`);
    console.log('     ' + NAMES.map((n) => n.padStart(5)).join('')); table.forEach((row, i) => console.log(NAMES[i].padStart(5) + [...row].map((v) => String(v || '.').padStart(5)).join('')));
  } else {
    try { os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* fine */ }
    const threads = arg('threads', 7), minutes = arg('minutes', 10), batch = arg('batch', 32), r = rng(arg('seed', 11));
    const weights = new SharedArrayBuffer(COUNT * 4), grads = new SharedArrayBuffer(COUNT * 4 * threads), state = new SharedArrayBuffer(64 + threads * 16), S = new Int32Array(state, 0, 8), W = new Float32Array(weights), w = slices(W);
    for (const [k, fan] of [['w1', 25], ['w2', 300], ['w3', 1176], ['w4', 96]]) for (let i = 0; i < w[k].length; i++) w[k][i] = r.g(Math.sqrt((k === 'w4' ? 1 : 2) / fan));
    if (has('resume')) W.set(load().W);
    const ws = Array.from({ length: threads }, (_, id) => new Worker(fileURLToPath(import.meta.url), { workerData: { f32: true, weights, grads, state, id, batch, seed: arg('seed', 11) * 1000 + 17, total: 0 } }));
    const m = new Float32Array(COUNT), v = new Float32Array(COUNT), avg = new Float32Array(W), g = new Float32Array(COUNT), per = Array.from({ length: threads }, (_, i) => new Float32Array(grads, i * COUNT * 4, COUNT)), Ls = Array.from({ length: threads }, (_, i) => new Float64Array(state, 64 + i * 16, 2));
    const t0 = Date.now(), end = minutes * 60000, top = arg('lr', .0022); let step = 0, la = 2.6, acc = 0, told = 0;
    for (;;) {
      const f = (Date.now() - t0) / end; if (f >= 1) break;
      Atomics.store(S, 1, 0); Atomics.store(S, 0, ++step); Atomics.notify(S, 0);
      for (let d; (d = Atomics.load(S, 1)) < threads;) Atomics.wait(S, 1, d, 1000);
      let loss = 0, ok = 0; g.fill(0); for (let i = 0; i < threads; i++) { const q = per[i]; for (let k = 0; k < COUNT; k++) g[k] += q[k]; loss += Ls[i][0]; ok += Ls[i][1]; }
      const n = threads * batch, lr = top * Math.min(1, step / 300) * (.5 + .5 * Math.cos(Math.PI * f)) + 1e-6, c1 = 1 - .9 ** step, c2 = 1 - .999 ** step, e = Math.min(.999, step / (step + 200));
      for (let k = 0; k < COUNT; k++) { const q = g[k] / n; m[k] += (q - m[k]) * .1; v[k] += (q * q - v[k]) * .001; W[k] -= lr * (m[k] / c1 / (Math.sqrt(v[k] / c2) + 1e-8) + .00012 * W[k]); avg[k] += (W[k] - avg[k]) * (1 - e); }
      la += (loss / n - la) * .02; acc += (ok / n - acc) * .02;
      if (Date.now() - told > 20000) { told = Date.now(); console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s, step ${step}, ${(step * n / 1e6).toFixed(2)} M samples, loss ${la.toFixed(4)}, right ${(acc * 100).toFixed(2)} %`); }
    }
    Atomics.store(S, 0, -1); Atomics.notify(S, 0); for (const q of ws) q.terminate();
    const q = squeeze(avg), a = score(avg, 28000), b = score(q.W, 28000);
    console.log(`done: ${step} steps, ${(step * threads * batch / 1e6).toFixed(2)} M samples. Held out: ${(a.known * 100).toFixed(2)} % (whole numbers: ${(b.known * 100).toFixed(2)} %), others ${(b.other * 100).toFixed(1)} %`);
    const dir = path.join(ROOT, 'assets/float32array'); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'net.bin'), Buffer.from(q.bin.buffer)); fs.writeFileSync(path.join(dir, 'net.json'), JSON.stringify({ names: NAMES, shape: SHAPE, scales: q.scales, heldOut: +(b.known * 100).toFixed(2), samples: step * threads * batch, minutes }));
    process.exit(0);
  }
}
