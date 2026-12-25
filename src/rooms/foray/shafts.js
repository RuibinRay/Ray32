/*
 * Light you can see: beams through the leaves, through the water and through the crack above the canyon, and thin
 * streams of sand that run off its edge. Each one is a soft strip that turns to the eye around its own axis.
 */
import { THREE } from '../../engine/three.js';
import { rng } from '../../engine/math.js';
import { u, V3, V4, mat, mesh, copies, grid } from './kit.js';
import { pathX, WATER } from './path.js';
import { BEAM } from './forest.js';
import { LEN, BOT, TOP } from './canyon.js';

/** The shape of the canyon walls, left and right: beams and sand fade where they come close to the rock. */
export const rock = [u(null), u(null)];

const SEA = V3(-0.1204, 0.9029, -0.4127), SLOT = V3(0.20, 0.96, 0.10).normalize(), DOWN = V3(0.02, 1, 0).normalize();
export function buildShafts() {
  const P = [], Q = [], R = rng(23), add = (x, y, z, w, len, kind, k) => { P.push(x, y, z, w); Q.push(len, R(), kind, k); };
  for (let i = 0; i < 26; i++) { const d = 262 + (i + R()) / 26 * 40, s = i & 1 ? 1 : -1; add(pathX(-d) + s * (0.3 + R() * 5.2), d > 288 ? -8 : 1.4, -d, 0.35 + R() ** 2 * 1.5, 13 + R() * 8, 0, 0.5 + R() * 0.8); }
  for (let i = 0; i < 34; i++) { const d = 304 + (i + R()) / 34 * 56, s = i % 3 === 0 ? 0 : i & 1 ? 1 : -1, len = 10 + R() * 5, x = s * (1.5 + R() * 9) + (R() - 0.5) * 2; add(x - SEA.x * len, WATER + 0.3 - SEA.y * len, -d - SEA.z * len, 0.4 + R() ** 2 * 2.2, len, 1, 0.45 + R() * 0.8); }
  for (const [x, z, w, k] of [[0.25, -17, 0.5, 0.7], [-0.2, -25.5, 0.7, 1], [0.35, -31, 0.45, 0.8], [0, -36.5, 0.9, 1], [-0.3, -42, 0.6, 0.8]]) add(x, 0, z, w, 13, 2, k);
  /* sand: on the right off a ledge four and a half metres up, on the left out from under the overhang */
  for (const [x, z, w, len, k] of [[0.88, -36.5, 0.17, 4.55, 1], [-1.05, -34, 0.22, 12, 1], [-0.7, -21, 0.10, 12, 0.7]]) add(x, 0.06, z, w, len, 3, k);
  const on = u(V4(0, 0, 0, 0)), night = u(0);
  const m = mesh(copies(grid(1, 6), P.length / 4, { aP: [new Float32Array(P), 4], aQ: [new Float32Array(Q), 4] }), mat('shafts of light', `in vec3 position; in vec4 aP, aQ; uniform vec3 uAx[4]; uniform vec4 uOn; out vec2 vU; out vec3 vP; flat out vec4 vI;
    void main(){ int k = int(aQ.z + .5); float on = uOn[k] * aQ.w; vec3 A = uAx[k], c = aP.xyz + A * aQ.x * position.y, to = c - uEye, s = cross(A, to); float l = length(s) / max(length(to), .01); vec3 side = s / max(length(s), 1e-3); float w = aP.w * (k == 3 ? .8 + 2.2 * pow(1. - position.y, 2.2) : 1. + .2 * sin(uT * .23 + aQ.y * 30.)); vP = c + side * (position.x - .5) * w; vU = position.xy; vI = vec4(aQ.xyz, on * ss(.05, .35, l)); gl_Position = on < .004 ? vec4(2., 2., 2., 1.) : projectionMatrix * (viewMatrix * vec4(vP, 1.)); }`,
    `in vec2 vU; in vec3 vP; flat in vec4 vI; uniform float uDark; uniform sampler2D uGL, uGR;
    float room(vec3 p){ vec2 w = vec2(-p.z / ${LEN.toFixed(1)}, (p.y - ${BOT.toFixed(2)}) / ${(TOP - BOT).toFixed(2)}); return min(p.x - textureLod(uGL, w, 0.).x, textureLod(uGR, w, 0.).x - p.x); }
    void main(){ int k = int(vI.z + .5); float x = vU.x * 2. - 1., d = distance(uEye, vP), a = 1. - x * x; a *= a; vec4 st = stirAt(uVP * vec4(vP, 1.)); float y = vU.y * vI.x + st.y * 1.4, q = vU.x + st.x * .5;
      if (k == 3) { /* sand: a thin silky curtain that runs off the rim, frays as it falls and raises dust where it lands */
        float up = vU.y * vI.x, h = 1. - vU.y, run = up + st.y * 1.4 + uT * 5.2, id = vI.y * 40.; q += .06 * sin(up * .8 + uT * .7) * h; float e = 1. - sat(abs(q * 2. - 1.)); e = ss(0., mix(.25, .8, h), e);
        float silk = tn(vec2(q * 6. + id, run * .05)).x * .8 + tn(vec2(q * 17. + id, run * .11)).y * .7 + tn(vec2(q * 41. + id, run * .42)).x * .45, pulse = .84 + .30 * tn(vec2(id + q * 2., run * .55)).y;
        float land = ss(0., .14, up) * exp(-up * up * 7.) * a * (.7 + .5 * tn(vec2(q * 2.2 + id, up * 2.2 - uT * .5)).x); o = vec4(vec3(1.5, .62, .26) * (e * sat(.36 + .52 * silk) * pulse * mix(.50, .20, h * h) * ss(0., .26, up) + land * .16) * vI.w * ss(.4, 2.2, d) * ss(1., .94, vU.y) * ss(-.01, .09, room(vP)), 0.); return; }
      float leaf = ss(-.35, .55, tnl(vec2(vI.y * 31., uT * .045 + vI.y * 7.), 0.).x + .35 * sin(uT * .21 + vI.y * 40.)), dust = .62 + .5 * tn(vec2(q * .8 + vI.y * 17., y * .10 - uT * .035)).x + .28 * tn(vec2(q * 2.6 + vI.y * 5., y * .26 + uT * .05)).y; float ends = ss(0., .16, vU.y) * ss(1., .50, vU.y);
      if (k == 1) { ends = ss(.0, .65, vU.y) * ss(1., .93, vU.y); a *= .6 + .6 * tn(vec2(q * 3. + vI.y * 9., uT * .22)).x; }
      vec3 c = k == 0 ? vec3(.74, .95, .46) * .34 : k == 1 ? vec3(.26, .80, .98) * .30 * (1. - uDark) : vec3(1.6, .60, .24) * .20; if (k == 2) a *= ss(0., .42, room(vP)); o = vec4(c * a * dust * ends * (.25 + .9 * leaf) * vI.w * ss(.6, 5., d) * exp(-d * .020), 0.); }`, { uniforms: { uAx: u([BEAM, SEA, SLOT, DOWN]), uOn: on, uDark: night, uGL: rock[0], uGR: rock[1] }, blend: 'add', side: THREE.DoubleSide }), 26);
  return { mesh: m, on: on.value, night };
}
