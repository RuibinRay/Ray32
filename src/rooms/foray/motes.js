/*
 * What floats: dust, sand, pollen, mist drops, bubbles, plankton, rain and snow. One box of specks travels with the camera;
 * a speck that leaves on one side comes back on the other, so a few hundred are enough for the whole flight.
 */
import { THREE } from '../../engine/three.js';
import { rng, smooth } from '../../engine/math.js';
import { u, V3, V4, mat, mesh, copies, grid } from './kit.js';

const KINDS = [
  { from: -1, to: 0.48, n: 300, box: [84, 44, 56], size: 0.055, vel: [0.35, 0.16, 0.12], wob: 5, col: [1.6, 0.90, 0.42], a: 0.75 },   // the room of the desk is 38 times life size
  { from: 0.62, to: 1.62, n: 240, box: [5, 4, 9], size: 0.007, vel: [0.05, -0.05, 0.02], wob: 0.25, col: [1.2, 0.62, 0.34], a: 0.55 },
  { from: 1.45, to: 2.75, n: 900, box: [9, 4.4, 12], size: 0.0050, vel: [-3.2, 0.15, 0.4], wob: 0.5, col: [1.6, 0.80, 0.26], a: 0.75, long: 0.008 },   // sand runs low over the ground
  { from: 2.6, to: 3.52, n: 420, box: [8, 5, 12], size: 0.0085, vel: [0.10, 0.06, 0.05], wob: 0.5, col: [2.2, 1.35, 0.30], a: 0.8 },
  { from: 3.5, to: 4.52, n: 320, box: [8, 6, 11], size: 0.006, vel: [0.06, -0.10, 0.03], wob: 0.4, col: [0.62, 0.95, 0.50], a: 0.5 },
  { from: 4.46, to: 5.56, n: 520, box: [8, 6, 12], size: 0.006, vel: [0.05, 0.07, 0.05], wob: 0.5, col: [0.35, 0.85, 1.1], a: 0.5 },
  { from: 5.46, to: 6.62, n: 1500, box: [15, 11, 18], size: 0.0040, vel: [0.7, -9.5, 0.5], wob: 0, col: [0.62, 0.74, 1.45], a: 1.0, long: 0.07 },
  { from: 6.7, to: 7.9, n: 700, box: [14, 10, 18], size: 0.011, vel: [0.5, -0.8, 0.25], wob: 0.7, col: [0.85, 0.75, 1.25], a: 0.7 },
];
export function buildMotes(q = 1) {
  const R = rng(9), max = 1500, seed = new Float32Array(max * 4); for (let i = 0; i < seed.length; i++) seed[i] = R(); const geo = copies(grid(1, 1), max, { aS: [seed, 4] }), group = new THREE.Group();
  const items = KINDS.map((k) => {
    const uni = { uBox: u(V3(...k.box)), uVel: u(V3(...k.vel)), uSz: u(V4(k.size, k.wob, k.long || 0, 0)), uCol: u(V4(...k.col, k.a)), uOff: u(V3()) };
    const g = new THREE.InstancedBufferGeometry(); for (const n in geo.attributes) g.setAttribute(n, geo.attributes[n]); g.setIndex(geo.index); g.instanceCount = Math.round(k.n * q);
    const m = mesh(g, mat('motes', `in vec3 position; in vec4 aS; uniform vec3 uBox, uVel, uOff; uniform vec4 uSz, uCol; out vec2 vU; out float vA;
      void main(){ vec3 C = uSz.x > .03 ? vec3(4., 15., 4.) : uEye, p = fract(aS.xyz + (uOff - C) / uBox) - .5; vec3 w = C - uEye + p * uBox; w += uSz.y * vec3(sin(uT * .7 + aS.w * 40.), sin(uT * .53 + aS.x * 50.), cos(uT * .61 + aS.y * 44.)) * .35; vec3 c = uEye + w; vec4 st = stirAt(projectionMatrix * (viewMatrix * vec4(c, 1.))); vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); c += (r * st.x + up * st.y) * (uSz.x > .03 ? 16. : 1.2) * step(uSz.z, .06);
        float s = uSz.x * (.5 + 1.3 * aS.w * aS.w), d = length(w); vec2 q = position.xy * 2. - 1.; vec3 a = r, b = up; if (uSz.z > 0.) { b = normalize(uVel); a = normalize(cross(b, w)); } float px = s / (d * uPx), grow = max(1., 1.15 / px), l = uSz.z * (3. + 6. * aS.x), most = 1.;
        /* a raindrop close to the eye is out of focus: wider, dimmer and never longer than a tenth of the picture, so that the only sharp white line is the ray */
        if (uSz.z > .03) { grow = max(grow, 1. + 14. * max(1. / d - .18, 0.) / px); l = min(l, (.05 + .05 * aS.x) * max(dot(w, uFwd), 0.) / projectionMatrix[1][1]); most = .5; }
        vec3 o = c + a * q.x * s * grow + b * q.y * (uSz.z > 0. ? l : s * grow);
        vU = q; vA = uCol.a * min(most, 1. / (grow * (uSz.z > 0. ? 1. : grow))) * ss(.25, .9, d) * ss(.5, .34, max(abs(p.x), max(abs(p.y), abs(p.z)))); if (uSz.z > .001 && uSz.z < .03) vA *= ss(.5, -.9, w.y); if (uSz.x > .03) { vec3 l = c - vec3(26., 9., -8.); vec3 k = c - uRayA; k -= uRayB * dot(k, uRayB); vA *= .10 + 1.6 * exp(-dot(l, l) / 300.) + .9 * exp(-dot(k, k) / 14.); } gl_Position = projectionMatrix * (viewMatrix * vec4(o, 1.)); }`,
      `in vec2 vU; in float vA; uniform vec4 uCol, uSz; void main(){ float r = uSz.z > 0. ? abs(vU.x) + pow(abs(vU.y), 4.) : dot(vU, vU); float a = sat(1. - r); o = vec4(uCol.rgb * a * a * vA, 0.); }`, { uniforms: uni, blend: 'add', side: THREE.DoubleSide }), 50);
    group.add(m); return { k, m, uni, col: k.col.slice() };
  });
  return { group, step(S, dt, slow) { for (const { k, m, uni } of items) { const on = smooth(k.from, k.from + 0.12, S) * (1 - smooth(k.to - 0.12, k.to, S)); m.visible = on > 0.002; if (!m.visible) continue; uni.uCol.value.w = k.a * on; uni.uOff.value.x += k.vel[0] * dt * slow; uni.uOff.value.y += k.vel[1] * dt * slow; uni.uOff.value.z += k.vel[2] * dt * slow; } } };
}
