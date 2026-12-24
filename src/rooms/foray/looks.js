/*
 * How the film is graded along the way. One row per place on the way, S first; everything in between glides.
 * e exposure, c contrast, s colour, v dark corners, b bloom, r light dragged out of the bright place,
 * g graduated filter: how dark the top gets, from where, how dark the bottom gets, from where; lo, hi: tint of darks and lights
 */
import { smooth, lerp } from '../../engine/math.js';
const N = [1, 1, 1];
export const LOOKS = [
  { S: 0.00, e: 1.15, c: 1.0, s: 1.0, v: .30, b: .12, r: .10, g: [.3, .7, .7, .34], lo: N, hi: N },
  { S: 0.34, e: 1.0, c: 1.0, s: 1.0, v: .3, b: .12, r: .10, g: [.3, .7, .5, .40], lo: N, hi: N },
  { S: 0.60, e: 1.25, c: 1.02, s: 1.0, v: .4, b: .12, r: .10, g: [.3, .7, .5, .45], lo: N, hi: N },
  { S: 1.00, e: 1.15, c: 1.02, s: 1.05, v: .35, b: .10, r: .12, g: [.4, .75, .7, .42], lo: N, hi: N },
  { S: 1.30, e: .62, c: 1.04, s: 1.08, v: .35, b: .10, r: .12, g: [.4, .75, .9, .42], lo: N, hi: N },
  { S: 1.50, e: .60, c: 1.05, s: 1.12, v: .40, b: .10, r: .14, g: [.4, .7, 1.0, .45], lo: N, hi: N },
  { S: 2.00, e: .92, c: 1.03, s: 1.14, v: .40, b: .10, r: .16, g: [.4, .7, .8, .42], lo: N, hi: N },
  { S: 2.60, e: .86, c: 1.04, s: 1.12, v: .40, b: .10, r: .16, g: [.5, .7, 1.2, .5], lo: N, hi: N },
  { S: 3.00, e: 1.04, c: 1.03, s: 1.08, v: .38, b: .12, r: .20, g: [.4, .72, .7, .45], lo: N, hi: N },
  { S: 3.50, e: 1.0, c: 1.04, s: 1.05, v: .40, b: .10, r: .18, g: [.5, .7, 1.0, .5], lo: N, hi: N },
  { S: 4.00, e: 1.0, c: 1.03, s: 1.05, v: .40, b: .12, r: .16, g: [.4, .7, 1.0, .5], lo: N, hi: N },
  { S: 4.60, e: 1.0, c: 1.03, s: 1.05, v: .40, b: .12, r: .14, g: [.3, .7, .8, .5], lo: N, hi: N },
  { S: 5.00, e: 1.0, c: 1.03, s: 1.06, v: .40, b: .12, r: .14, g: [.3, .7, .8, .5], lo: N, hi: N },
  { S: 5.60, e: 1.0, c: 1.04, s: 1.05, v: .40, b: .12, r: .08, g: [.3, .7, .6, .5], lo: N, hi: N },
  { S: 6.00, e: 1.0, c: 1.05, s: 1.05, v: .40, b: .13, r: .06, g: [.3, .7, .5, .5], lo: N, hi: N },
  { S: 6.60, e: 1.0, c: 1.04, s: 1.05, v: .40, b: .12, r: .04, g: [.3, .7, .5, .5], lo: N, hi: N },
  { S: 7.00, e: 1.0, c: 1.04, s: 1.06, v: .40, b: .12, r: .04, g: [.3, .7, .5, .5], lo: N, hi: N },
  { S: 7.80, e: 1.0, c: 1.05, s: 1.04, v: .45, b: .12, r: .06, g: [.3, .7, .5, .45], lo: N, hi: N },
  { S: 8.00, e: 1.15, c: 1.0, s: 1.0, v: .30, b: .12, r: .10, g: [.3, .7, .7, .34], lo: N, hi: N },
];
export function grade(S, look) {
  let i = 0; while (i < LOOKS.length - 2 && S > LOOKS[i + 1].S) i++; const a = LOOKS[i], b = LOOKS[i + 1], t = smooth(a.S, b.S, S), m = (k) => lerp(a[k], b[k], t);
  look.expo.value = m('e'); look.con.value = m('c'); look.sat.value = m('s'); look.vig.value = m('v'); look.bloom.value = m('b'); look.rays.value = m('r');
  look.grad.value.set(lerp(a.g[0], b.g[0], t), lerp(a.g[1], b.g[1], t), lerp(a.g[2], b.g[2], t), lerp(a.g[3], b.g[3], t));
  look.lo.value.set(lerp(a.lo[0], b.lo[0], t), lerp(a.lo[1], b.lo[1], t), lerp(a.lo[2], b.lo[2], t)); look.hi.value.set(lerp(a.hi[0], b.hi[0], t), lerp(a.hi[1], b.hi[1], t), lerp(a.hi[2], b.hi[2], t));
}
