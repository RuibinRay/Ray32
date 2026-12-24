/*
 * Where the pointer touches the ground. The last places it went over are kept and grow old: a line drawn in sand that the
 * wind fills again, rings that run out over water and wet asphalt.
 */
import { G, u, V3, V4 } from './kit.js';
import { landY } from './land.js';
import { WATER } from './path.js';

const N = 16;
G.uHand = u(Array.from({ length: N }, () => V4(0, 0, 9, 0)));      // x, z, seconds ago, how wide; 0 wide: a gap
G.uTouch = u(0);                                                    // is any of it still to be seen?
G.uTurn = u(0);                                                     // the glass on the desk turns a little with the hand

export const HAND = `uniform vec4 uHand[${N}]; uniform float uTouch;
/* the furrow a finger leaves. xy: slope of the ground, z: how deep */
vec3 furrow(vec2 p){ float best = 3.2, age = 9.; vec2 dir = vec2(0.);
  for (int i = 0; i < ${N - 1}; i++) { vec4 a = uHand[i], b = uHand[i + 1]; if (a.w * b.w <= 0.) continue; vec2 ab = b.xy - a.xy, r = p - a.xy; float t = sat(dot(r, ab) / (dot(ab, ab) + 1e-6)); r -= ab * t; float l = length(r), x = l / mix(a.w, b.w, t); if (x < best) { best = x; dir = r / (l + 1e-5); age = mix(a.z, b.z, t); } }
  if (best > 3.1) return vec3(0.); vec4 g = tn(p * 3.1), g2 = tn(p * 13.); best *= 1. + .5 * g.x + .45 * g2.y; float k = ss(3.4, .3, age) * (.8 + .5 * g.y), y = best - 1.5; return vec3(dir * (2. * best * exp(-best * best) - 3. * y * exp(-y * y * 3.)) * k, exp(-best * best) * k); }
/* the slope of rings that run away from where it was touched */
vec2 rings(vec2 p){ vec2 g = vec2(0.); for (int i = 0; i < ${N}; i++) { vec4 h = uHand[i]; if (h.w <= 0. || h.z > 2.6) continue; vec2 r = p - h.xy; float l = length(r) + 1e-3, x = l - h.z * (1.1 + 9. * h.w), k = 1. / h.w; g += r / l * cos(x * k) * exp(-x * x * k * k * .045) * exp(-h.z * 1.5) * ss(-.02, .10, h.z); } return g; }
`;

export class Hand {
  constructor() { this.x = this.y = 9; this.d = V3(); }
  /** on: somebody points at the picture. x, y: at what, -1 to 1. */
  step(dt, on, x, y, cam, s) {
    const h = G.uHand.value; let live = 0; for (const p of h) { p.z += dt; if (p.w > 0 && p.z < 3.4) live = 1; } G.uTouch.value = live;
    if (!on || Math.abs(x - this.x) + Math.abs(y - this.y) < .001) return; this.x = x; this.y = y;
    const e = cam.position, d = this.d.set(x, y, .5).unproject(cam).sub(e).normalize(); let t = 0;
    if (s > 1.45 && s < 3.5) { for (let i = 0, q = 0, p = .5; i < 44; i++, q = p, p = p * 1.12 + .2) if (e.y + d.y * p < landY(e.x + d.x * p, -e.z - d.z * p)) { for (let k = 0; k < 7; k++) { const m = (q + p) / 2; if (e.y + d.y * m < landY(e.x + d.x * m, -e.z - d.z * m)) p = m; else q = m; } t = p; break; } }
    else if ((s > .5 && s < 1.5 || s > 3.7 && s < 4.5 || s > 5.5 && s < 6.5) && d.y < -.01) t = ((s < 2 ? .04 : WATER) - e.y) / d.y;
    const a = h[0], b = h[1]; if (!(t > .3 && t < 140)) { a.w = 0; return; }
    const X = e.x + d.x * t, Z = e.z + d.z * t, w = .025 + t * .0125;
    if (a.w <= 0 || b.w <= 0 || Math.hypot(X - b.x, Z - b.y) > w * 5) { for (let i = N - 1; i; i--) h[i].copy(h[i - 1]); if (a.w > 0 && Math.hypot(X - a.x, Z - a.y) > w * 45) b.w = 0; }
    a.set(X, Z, 0, w); G.uTouch.value = 1;
  }
}
