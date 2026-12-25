/*
 * Place 4, green. A wall of big leaves at the end of the flower field, a cloud forest behind it, and a gorge with a
 * waterfall. Ferns, leaves, vines and trees are shapes and drawings made by code; the mist is counted per pixel.
 */
import { THREE } from '../../engine/three.js';
import { TAU, clamp, lerp, rng, smooth as ss } from '../../engine/math.js';
import { u, V3, mat, mesh, copies, grid, Shape, drawn, sky, turns, relief } from './kit.js';
import { fbm, gn, ridge } from './noise.js';
import { HAND } from './hand.js';
import { buildWood, trees, FOOT, TALL } from './wood.js';
import { pathX, pathY } from './path.js';
import { AIR, AIRL } from './dunes.js';
import { fieldY, woodD } from './land.js';
import { guests } from './flowers.js';
import { boulder, once, later } from './skins.js';
const rest = turns(5);

export const BEAM = V3(-0.40, 0.80, -0.45).normalize();      // where the daylight comes from
export const GREEN = { uIn: u(0), uBeam: u(BEAM) };
export const MIST = `
uniform float uIn; uniform vec3 uBeam;
vec3 mistC(vec3 d){ float g = max(dot(d, normalize(vec3(-.05, .16, -1.))), 0.), up = ss(-.35, .75, d.y);
  vec3 c = mix(vec3(.006, .022, .012), vec3(.13, .27, .12), up); float gl = 1. - .82 * ss(262., 286., -uEye.z); c += (vec3(.50, .82, .36) * pow(g, 7.) * .52 + vec3(.95, 1., .62) * pow(g, 38.) * .55) * gl; c += vec3(.42, .72, .46) * pow(max(dot(d, normalize(vec3(-.05, .62, -1.))), 0.), 9.) * .55 * (1. - gl); return c; }
/* daylight falling through the leaves above: the same pattern lights the plants and the air */
float dapple(vec3 p){ vec3 a = normalize(cross(uBeam, vec3(0., 0., 1.))), b = cross(uBeam, a); vec2 q = vec2(dot(p, a), dot(p, b)); return ss(.10, .42, tnl(q * .30 + vec2(uT * .010, 0.), 0.).x + .5 * tnl(q * .85 + 4., 0.).y + .06); }
vec3 mist(vec3 c, vec3 p, float k){ vec3 w = p - uEye; float d = length(w); vec3 dir = w / d; vec4 st = stirAt(uVP * vec4(p, 1.)); vec3 q = p + vec3(st.xy * 1.6, 0.); float n = texture(uN3, vec3(q.x * .045 + uT * .010, q.y * .075 - uT * .004, q.z * .045)).r + .5 * texture(uN3, q * .13 + vec3(0., uT * .012, 0.)).g; float low = (1. + 1.0 * ss(3., -7., p.y)) * mix(1., .24, ss(266., 286., -uEye.z) * ss(281., 292., -p.z)); float f = 1. - exp(-pow(d * .036 * k * low * (.62 + .79 * n), 1.15)); return mix(c, mistC(dir) * (.72 + .5 * n), f); }`;

/* ---------------------------------------------------------------- the ground */
const POOL = 303;
export function forestY(x, d) {
  const px = pathX(-d), r = Math.hypot(x * 0.8, d - POOL), top = 1.85 + 0.35 * gn(x * 0.23, d * 0.2) + 0.012 * (x - px) ** 2 + 0.6 * ss(1.4, 5, Math.abs(x - px));
  const w = ss(12, 20.5, r + 1.6 * gn(x * 0.16, d * 0.17) + 0.6 * gn(x * 0.5, d * 0.5)); const lip = ss(275, 284, d) * Math.exp(-(((x - px) / 3.4) ** 2)) * 1.9; return lerp(-9.8 + 0.5 * gn(x * 0.3, d * 0.3), top - lip, w);
}
async function ground() {
  const g = grid(110, 130), p = g.attributes.position.array, n = new Float32Array(p.length); for (let i = 0; i < p.length; i += 3) { if (i % 999 === 0) await rest(); const s = p[i] * 2 - 1, x = Math.sign(s) * Math.abs(s) ** 1.5 * 34, d = 256 + p[i + 1] * 62; p[i] = x; p[i + 1] = forestY(x, d); p[i + 2] = -d; const e = 0.25, a = (forestY(x + e, d) - forestY(x - e, d)) / (2 * e), b = (forestY(x, d + e) - forestY(x, d - e)) / (2 * e), l = Math.hypot(a, 1, b); n[i] = -a / l; n[i + 1] = 1 / l; n[i + 2] = b / l; }
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); return g;
}
/* the wall of the gorge, half a ring around the pool: ledges, each hanging over the next, a channel where the water comes down and a notch in the rim above it */
const ledge = (q) => (q - Math.floor(q)) ** 2 - 0.33, rim = (a) => 17.2 + 4 * gn(a * 1.7, 9) - 2.5 * Math.exp(-((a / 0.17) ** 4)), ring = (a, y, r) => [Math.sin(a) * r * 1.25, y, -(POOL - 1 + Math.cos(a) * r)];
function wallR(a, y) { const f = ridge(a * 2.1 + 3, y * 0.11, 4) * 2.6 + fbm(a * 7, y * 0.5, 3) * 1.1 + Math.abs(gn(a * 3.1, y * 0.32)) * 1.4 + 1.3 * ledge(y * 0.36 + 1.1 * gn(a * 2.3, y * 0.12)) + 0.5 * ledge(y * 1.1 + 1.6 * gn(a * 4.7 + 9, y * 0.3)); return 14.6 - f + ss(6, 18, y) * 3 * gn(a * 2, 4) + 2.4 * Math.exp(-((a / 0.16) ** 2)) * ss(17, 12, y); }
/* It is counted once and kept as a table: how far away the rock is at the angle a and the height y. What grows on it and the water that runs over it find the rock where it really is */
async function cliff(lite) {
  const nu = lite ? 120 : 200, nv = lite ? 60 : 96, W = nu + 1, r = new Float32Array(W * (nv + 1)), p = new Float32Array(r.length * 3), n = new Float32Array(p.length), ix = [];
  for (let j = 0, k = 0; j <= nv; j++) { await rest(); for (let i = 0; i <= nu; i++, k++) { const a = lerp(-1.75, 1.75, i / nu), y = lerp(-10, rim(a), j / nv); r[k] = wallR(a, y); p.set(ring(a, y, r[k]), k * 3); if (i < nu && j < nv) ix.push(k, k + 1, k + W, k + 1, k + W + 1, k + W); } }
  await rest();
  for (let j = 0, k = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, k++) { const a = (i ? k - 1 : k) * 3, b = (i < nu ? k + 1 : k) * 3, c = (j ? k - W : k) * 3, d = (j < nv ? k + W : k) * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[d] - p[c], vy = p[d + 1] - p[c + 1], vz = p[d + 2] - p[c + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1; n[k * 3] = x / l; n[k * 3 + 1] = y / l; n[k * 3 + 2] = z / l; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setIndex(ix);
  const at = (a, y) => { const u = clamp((a + 1.75) / 3.5, 0, 0.9999) * nu, v = clamp((y + 10) / (rim(a) + 10), 0, 0.9999) * nv, i = u | 0, j = v | 0, f = u - i, k = j * W + i; return lerp(lerp(r[k], r[k + 1], f), lerp(r[k + W], r[k + W + 1], f), v - j); };
  return { g, at, on: (a, y, off = 0) => ring(a, y, at(a, y) - off) };
}
/* stones: beside the way, where the stream leaves the wood, around the pool and in the falling water */
async function stones(on) {
  const Z = rng(52), G3 = [boulder(3), boulder(8), boulder(15), boulder(21)], p = [], n = [], ix = [];
  const add = (x, y, z, s, flat = 1) => { const g = G3[Z() * 4 | 0], P = g.attributes.position.array, N = g.attributes.normal.array, a = Z() * TAU, c = Math.cos(a), q = Math.sin(a), o = p.length / 3, k = [s * (0.85 + 0.4 * Z()), s * (0.8 + 0.4 * Z()) * flat, s * (0.85 + 0.4 * Z())]; for (let i = 0; i < P.length; i += 3) { const u = P[i] * k[0], v = P[i + 2] * k[2]; p.push(x + c * u + q * v, y + P[i + 1] * k[1], z + c * v - q * u); const e = N[i] / k[0], f = N[i + 1] / k[1], h = N[i + 2] / k[2], l = Math.hypot(e, f, h) / 2 || 1; n.push((c * e + q * h) / l, f / l, (c * h - q * e) / l); } for (const i of g.index.array) ix.push(o + i); };
  for (let i = 0; i < 58; i++) { const d = 259.5 + Z() * 22, x = pathX(-d) + (i & 1 ? 1 : -1) * (0.75 + Z() ** 1.3 * 3.4), s = 0.12 + 0.62 * Z() ** 3; add(x, forestY(x, d) + s * 0.08, -d, s); } await rest();
  for (let i = 0; i < 20; i++) { const d = 280 + Z() * 11, x = pathX(-d) + (i & 1 ? 1 : -1) * (1.1 + Z() * 3.6), s = 0.45 + 1.1 * Z() ** 2; add(x, forestY(x, d) + s * 0.05, -d, s); } await rest();
  for (let i = 0; i < 34; i++) { const a = (i / 33 - 0.5) * 4.3 + (Z() - 0.5) * 0.12, q = 10.6 + Z() * 2.6, s = 0.9 + 2.6 * Z() ** 1.7; add(Math.sin(a) * q * 1.25, -8.1 + s * 0.10 * Z(), -(POOL - 1 + Math.cos(a) * q), s, 0.8); } await rest();
  for (const [x, y, z, s] of [[-2.9, -7.7, 313.4, 2.9], [2.7, -7.6, 313.6, 3.2], [-0.9, -8.0, 312.9, 1.7], [1.2, -8.1, 312.3, 1.5], [-4.6, -7.6, 312.4, 2.3], [4.6, -7.8, 312.2, 2.0], [-1.9, -8.2, 311.3, 1.0], [2.3, -8.2, 311.0, 1.1], ...[...[[-0.19, 2.6], [0.19, 2.5], [-0.29, 2.2], [0.29, 2.4], [0.03, 0.9]].map(([a, s]) => [a, rim(a) - s * 0.45, s]), [-0.36, 11.1, 1.5], [-0.27, 11.3, 1.2], [0.37, 9.1, 1.4], [0.46, 9.4, 1.2]].map(([a, y, s]) => { const p = on(a, y, s * 0.12); return [p[0], y, -p[2], s]; })]) add(x, y, -z, s);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix); return g;
}

/* ---------------------------------------------------------------- skins, drawn once by the graphics card (relief in kit.js) */
/* ferns. Left half: a frond cut twice, every leaflet of it a row of lobes. Then a sword fern, and last the strap of a bromeliad */
const FERN = `
vec4 skin(vec2 v){
  float y = v.y * 1.02 - .01, f, h, rib;
  if (v.x < .5) {
    float X = (v.x * 4. - 1.) * .235, ax = abs(X), sd = X < 0. ? 0. : .5, m = .30 + .80 * y * y, y0 = max(y - ax * m - .6 * ax * ax, 0.), sl = m + 1.2 * ax, cs = 1. / sqrt(1. + sl * sl), g = 30. * pow(y0, 1.4) + sd, i = floor(g), c = pow(max((i + .5 - sd) / 30., 0.), .714); vec2 r = rh(vec2(i, sd * 2.), vec2(97.), 3.);
    float L = .235 * (.84 + .16 * r.x) * (r.y > .94 ? .55 : 1.) * mix(.42, 1., ss(.02, .30, c)) * pow(max(1. - pow(c, 2.6), 0.), .9) * ss(.05, .09, c) + .002, q = ax / L, dp = (g - i - .5) / (42. * pow(max(y0, .02), .4)) * cs, hw = .53 * cs / (42. * pow(max(c, .02), .4)) * (1. - pow(min(q, 1.), 1.7)) * mix(.74, 1., ss(0., .12, q));
    float M = 8. + 13. * L / .235, u = M * pow(max(q - .45 * abs(dp) * cs / L, 0.), 1.1) + (dp > 0. ? .5 : 0.), k = abs(fract(u) - .5) * 2., lw = L / cs / M, dw = hw * 4.48 * pow(k, 1.8) / lw;
    f = q < 1. ? max((hw * (1. - .80 * pow(k, 2.8)) - abs(dp)) / sqrt(1. + dw * dw), .0013 * (1.1 - q) - abs(dp)) : -.01;
    h = hw * (.20 * (1. - k * k) + .34 * (1. - pow(min(abs(dp) / max(hw, 1e-4), 1.), 2.))) - .0012 * ss(.0018, .0005, abs(dp)) - .0005 * ss(.20, .0, k) + .0014 * r.y; rib = .0058 * (1. - .78 * y) + .0006 - ax; }
  else if (v.x < .75) {
    float X = ((v.x - .5) * 8. - 1.) * .085, ax = abs(X), sd = X < 0. ? 0. : .5, y0 = max(y - ax * .14 - 1.6 * ax * ax, 0.), g = 44. * pow(y0, 1.12) + sd, i = floor(g), c = pow(max((i + .5 - sd) / 44., 0.), .893), sp = 1. / (49.3 * pow(max(c, .02), .12)); vec2 r = rh(vec2(i, sd * 2.), vec2(97.), 5.);
    float L = .084 * (.86 + .14 * r.x) * (r.y > .93 ? .5 : 1.) * mix(.5, 1., ss(.02, .24, c)) * pow(max(1. - pow(c, 3.), 0.), .8) * ss(.04, .08, c) + .001, q = ax / L, dp = (g - i - .5) * sp, hw = .47 * sp * pow(max(1. - pow(min(q, 1.), 2.8), 0.), .55) * (1. + .30 * ss(.32, .05, q) * (dp > 0. ? 1. : -.4));
    f = q < 1. ? hw - abs(dp) + .0004 * sin(ax * 1500. + r.x * 6.) : -.01; h = .36 * hw * (1. - pow(min(abs(dp) / max(hw, 1e-4), 1.), 2.)) - .0010 * ss(.0014, .0004, abs(dp)) + .00022 * sin((ax - abs(dp) * .8) * 1200.) + .0010 * r.y; rib = .0036 * (1. - .7 * y) + .0004 - ax; }
  else {
    float X = ((v.x - .75) * 8. - 1.) * .065, ax = abs(X), t = fract(y * 34. + (X > 0. ? .5 : 0.)); f = .056 * mix(.70, 1., ss(0., .15, y)) * pow(max(1. - pow(max(y, 0.), 2.6), 0.), .8) - ax + .0030 * pow(1. - t, 5.) * ss(0., .1, y);
    h = 1.6 * ax * ax + .00032 * sin(ax * 2000.) + .0012 * rn(v, vec2(24., 40.), 7.); rib = -1.; }
  if (rib > 0.) h = max(h, .0022 + .5 * sqrt(rib * .004)); f = min(max(f, rib), .995 - y);
  return vec4(h, sat(.5 + f * 100.), 0., 0.); }`;
/* bark: long plates with deep cracks between them, fibres, and round crusts of lichen (the upper half of the second number) */
const BARK = `
vec4 skin(vec2 p){
  vec2 w = vec2(.030 * rn(p, vec2(5., 4.), 1.) + .011 * rn(p, vec2(17., 11.), 2.), .02 * rn(p, vec2(7., 6.), 3.)); vec4 a = rc(p + w, vec2(12., 4.), 4.), b = rc(p + w * 1.4, vec2(29., 11.), 6.), l = rc(p + w * .5, vec2(8.), 14.), g = rc(p, vec2(150.), 16.);
  float plate = ss(.0, .36, a.y - a.x), fib = rf(p + w, vec2(64., 7.), 4, 8.), e = rn(p, vec2(48.), 15.), R = (.14 + .30 * l.w) * step(.46, l.z), li = ss(R, R - .06, l.x + .06 * e + .03 * rn(p, vec2(110.), 17.));
  float h = .032 * sqrt(plate) * (.55 + .5 * a.z) + .009 * ss(.0, .25, b.y - b.x) * plate + .016 * fib + .010 * rf(p, vec2(9.), 4, 12.); h = mix(h, h * .8 + .010 + .004 * (1. - g.x), li);
  return vec4(h, li > .5 ? .60 + .40 * sat(.25 + .55 * l.w + .4 * (1. - g.x) - .25 * ss(R * .35, R, l.x)) : .48 * sat(.12 + .62 * plate * (.6 + .4 * a.w) + 1.1 * fib), 0., 0.); }`;
/* moss: cushions on cushions, and on every one of them hundreds of small stars */
const MOSS = `
vec4 skin(vec2 p){
  vec2 w = .014 * vec2(rn(p, vec2(9.), 1.), rn(p, vec2(9.), 2.)); vec4 a = rc(p + w, vec2(5.), 3.), b = rc(p + w, vec2(14.), 5.), c = rc(p, vec2(44.), 7.), d = rc(p + .002 * vec2(rn(p, vec2(70.), 11.), rn(p, vec2(70.), 12.)), vec2(118.), 9.);
  float A = sqrt(sat(1. - a.x * a.x * 1.4)), B = sqrt(sat(1. - b.x * b.x * 1.6)), C = sat(1. - c.x * c.x * 1.7), D = sat(1. - d.x * 1.35);
  return vec4(.050 * A + .024 * B * (.45 + .55 * b.z) + .0075 * C * (.3 + .7 * c.z) + .0042 * D * (.5 + .5 * d.z), sat(.10 + .20 * A + .28 * B * b.w + .20 * C * c.w + .34 * D * D * d.w), 0., 0.); }`;
/* what lies under the trees: five layers of fallen leaves with their ribs, curled at the edge, and twigs. Second number: how pale */
const LITTER = `
vec4 skin(vec2 p){
  float h = .012 * rf(p, vec2(9.), 4, 1.), tone = .10 + .14 * rn(p, vec2(60.), 2.);
  for (int l = 0; l < 6; l++) { bool twig = l == 5; float N = twig ? 7. : l == 0 ? 12. : l == 1 ? 9. : l == 2 ? 7. : l == 3 ? 10. : 15.; vec2 n = vec2(N), q = p * n + float(l) * .37, c = floor(q);
    for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) { vec2 o1 = c + vec2(i, j), r = rh(o1, n, 3. + float(l) * 2.), s = rh(o1, n, 4. + float(l) * 2.), d = rot(s.x * 6.2832) * ((q - o1 - r) / N); if (s.y < (twig ? .55 : .22)) continue;
      float L = (twig ? .95 : .52 + .30 * r.y) / N, t = d.y / L; if (abs(t) > 1.) continue; float x = d.x + (r.x - .5) * .5 * L * t * t, w = twig ? .0030 * (1.2 - .5 * t) : L * (.30 + .20 * r.x) * pow(max(sin(3.1416 * pow(t * .5 + .5, .75)), 0.), .85), f = w - abs(x) + (twig ? .0008 : .0012) * rn(p, vec2(90.), 5.); if (f < 0.) continue;
      if (twig) { h = .058 + .9 * sqrt(max(w * w - x * x, 0.)); tone = .22 + .3 * r.y; continue; }
      float e = abs(x) / w, v = abs(fract(t * 5. + e * .9 + (x > 0. ? .5 : 0.)) - .5); h = .008 * float(l) + .012 * s.y + .020 * e * e * r.y + .012 * t * t - .0040 * ss(.0024, .0006, abs(x)) - .0018 * ss(.10, .0, v) * (1. - e) + .003 * rn(p, vec2(40.), 9.);
      tone = sat(.18 + .62 * r.x * r.x + .25 * (s.y - .5) - .16 * ss(.09, .0, v) + .16 * rn(p, vec2(34.), 6.) - .22 * ss(.35, .5, rn(p, vec2(26.), 7.) + .3 * e)); } }
  return vec4(h, tone, 0., 0.); }`;
/* wet black rock: broken faces, cracks, grain */
const ROCK = `
vec4 skin(vec2 p){
  vec2 w = .05 * vec2(rn(p, vec2(4.), 1.), rn(p, vec2(4.), 2.)) + .012 * vec2(rn(p, vec2(15.), 3.), rn(p, vec2(15.), 4.)); vec4 a = rc(p + w, vec2(4., 6.), 5.), b = rc(p + w, vec2(11., 16.), 6.), c = rc(p + w * .5, vec2(37., 41.), 7.);
  float e = ss(.0, .09, a.y - a.x), f = ss(.0, .12, b.y - b.x), g = rf(p + w, vec2(7., 9.), 6, 8.);
  return vec4(.060 * e * (.35 + .65 * a.z) + .022 * f * (.3 + .7 * b.z) + .006 * ss(.0, .2, c.y - c.x) * c.z + .075 * g, sat(.42 + .9 * g + .25 * (a.w - .5) + .2 * (b.w - .5) - .3 * (1. - e)), 0., 0.); }`;

/* falling water: strands that part and meet again, and clouds of drops. Second number: how much water */
const WATER = `
vec4 skin(vec2 p){
  vec2 q = p + vec2(.016 * rn(p, vec2(6., 5.), 1.) + .005 * rn(p, vec2(21., 11.), 2.), 0.); float a = rn(q, vec2(17., 3.), 3.), b = rn(q, vec2(43., 5.), 4.), c = rn(q, vec2(105., 8.), 5.), d = rn(q, vec2(230., 17.), 6.);
  #define LINE(x) pow(1. - min(abs(x) * 1.9, 1.), 2.)
  float f = .40 * LINE(a) + .28 * LINE(b) + .18 * LINE(c) + .16 * d + .45 * rn(p, vec2(7., 6.), 7.) + .22 * rn(q, vec2(29., 13.), 8.); return vec4(f * .035, sat(f * 1.1 + .06), 0., 0.); }`;

/* ---------------------------------------------------------------- drawings */
/* four strips that hang or climb: two creepers with heart-shaped leaves, a beard of moss, thin roots in the air. Red: how light, green: which tone */
const strips = () => drawn(1024, 1024, async (x, w, h) => {
  x.clearRect(0, 0, w, h); x.lineCap = x.lineJoin = 'round'; const C = (l, t) => `rgb(${clamp(l, 4, 255) | 0},${t | 0},0)`;
  const heart = (px, py, a, l, li, t) => { for (const o of [-h, 0, h]) { if (py + o < -l * 1.3 || py + o > h + l * 1.3) continue; x.save(); x.translate(px, py + o); x.rotate(a); const g = x.createLinearGradient(0, -l * 0.42, 0, l * 0.42); [[0, 0.75], [0.3, 1.05], [0.47, 0.82], [0.5, 0.40], [0.53, 0.62], [0.78, 0.80], [1, 0.55]].forEach(([p, k]) => g.addColorStop(p, C(li * k, t))); x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(-l * 0.20, -l * 0.34, l * 0.16, -l * 0.56, l * 0.44, -l * 0.33); x.bezierCurveTo(l * 0.66, -l * 0.17, l * 0.82, -l * 0.05, l, 0); x.bezierCurveTo(l * 0.82, l * 0.05, l * 0.66, l * 0.17, l * 0.44, l * 0.33); x.bezierCurveTo(l * 0.16, l * 0.56, -l * 0.20, l * 0.34, 0, 0); x.fill();
    x.strokeStyle = C(li * 0.45, t); x.lineWidth = 0.9; x.beginPath(); for (let k = 1; k < 5; k++) for (const s of [-1, 1]) { x.moveTo(l * k * 0.16, 0); x.quadraticCurveTo(l * (k * 0.16 + 0.10), s * l * 0.12, l * (k * 0.16 + 0.17), s * l * 0.30 * (1.1 - k * 0.17)); } x.stroke(); x.restore(); } };
  for (const [c, n, big] of [[0, 96, 1], [1, 64, 1.25]]) { const R = rng(4 + c), mid = c * 256 + 128, at = (y) => mid + Math.sin(y / h * TAU) * 17 + Math.sin(y / h * TAU * 3 + c) * 7; x.save(); x.beginPath(); x.rect(c * 256 + 3, 0, 250, h); x.clip();
    x.strokeStyle = C(70, 60); for (const o of [0, 9]) { x.lineWidth = 7 - o * 0.45; x.beginPath(); for (let y = -8; y <= h + 8; y += 8) x.lineTo(at(y + o * 40) + o, y); x.stroke(); }
    const L = Array.from({ length: n }, (_, i) => [(i + R()) / n * h, R(), R(), R(), R(), i & 1 ? 1 : -1]).sort((p, q) => p[1] - q[1]); for (const [y, f, a, b, t, s] of L) { await rest(); const l = (34 + 40 * b) * big, dir = Math.PI / 2 - s * (0.35 + 0.95 * a), ox = at(y) + s * (6 + 14 * a); x.strokeStyle = C(80, 80); x.lineWidth = 2; x.beginPath(); x.moveTo(at(y - 22), y - 22); x.lineTo(ox, y); x.stroke(); heart(ox, y, dir, l, 62 + 185 * f * (0.7 + 0.3 * a), 255 * t); } x.restore(); }
  { const R = rng(21), mid = 640; x.save(); x.beginPath(); x.rect(515, 0, 250, h); x.clip(); for (let i = 0; i < 330; i++) { if (i % 24 === 0) await rest(); const q = (R() + R() + R()) / 1.5 - 1, f = i / 330, l = h * (0.98 - 0.72 * Math.abs(q)) * (0.35 + 0.65 * R()); let px = mid + q * 92; x.strokeStyle = C(40 + 205 * f * (0.6 + 0.4 * R()), 255 * R()); x.lineWidth = 1.1 + 1.5 * R(); x.beginPath(); x.moveTo(px, -4); let v = 0; for (let y = 0; y < l; y += 9) { v = v * 0.82 + (R() - 0.5) * 2.1 - (px - mid - q * 92 * (1 - 0.55 * y / h)) * 0.010; px += v; x.lineTo(px, y); if (R() < 0.10) { x.lineTo(px + (R() - 0.5) * 26, y + 16 * R()); x.moveTo(px, y); } } x.stroke(); } x.restore(); }
  { const R = rng(33); for (let i = 0; i < 9; i++) { await rest(); const mid = 896 + (R() - 0.5) * 150, A = 4 + R() * 12, B = 2 + R() * 5, k = 1 + (R() * 3 | 0), f = R() * TAU; x.strokeStyle = C(50 + 130 * R(), 40 + 120 * R()); x.lineWidth = 1.8 + 4.2 * R() ** 2; x.beginPath(); for (let y = -8; y <= h + 8; y += 8) x.lineTo(mid + Math.sin(y / h * TAU * k + f) * A + Math.sin(y / h * TAU * (k + 4) + f * 2) * B, y); x.stroke(); }
    for (let i = 0; i < 15; i++) heart(896 + (R() - 0.5) * 150, R() * h, Math.PI / 2 + (R() - 0.5) * 1.8, 16 + 20 * R(), 90 + 150 * R(), 255 * R()); }
}, { repeat: true });
/* Four big leaves on one square, seen flat: an elephant's ear, a leaf with windows, one quilted between five long veins, and a
   long one that the wind has torn along its ribs. How wide each is, from behind the stalk to the tip: */
const WIDE = [
  [.30, .400, .425, .505, .550, .564, .556, .532, .494, .445, .384, .312, .232, .150, .076, .026, 0],
  [.30, .400, .435, .520, .565, .580, .572, .548, .510, .460, .400, .328, .246, .160, .080, .024, 0],
  [0, 0, .012, .130, .245, .325, .375, .400, .402, .385, .350, .295, .222, .140, .065, .020, 0],
  [0, 0, .030, .155, .225, .262, .280, .288, .290, .286, .275, .255, .222, .170, .095, .030, 0]];
const LEAF = `
const float WD[68] = float[68](${WIDE.flat().map((v) => v.toFixed(3)).join()});
float wide(int k, float y){ float q = clamp((y + .24) / .1025, 0., 15.999), f = fract(q); int i = int(q), o = k * 17; float a = WD[o + max(i - 1, 0)], b = WD[o + i], c = WD[o + i + 1], d = WD[o + min(i + 2, 16)]; return max(b + .5 * f * (c - a + f * (2. * a - 5. * b + 4. * c - d + f * (3. * (b - c) + d - a))), 0.); }
/* 0 on a line, 1 in the middle between two: the leaf stands up there like a cushion */
float puff(float a){ a = min(a, 1. - a) * 2.; return a * (2. - a); }
vec4 skin(vec2 v){
  ivec2 c = ivec2(v * 2.); int k = c.x + 2 * c.y; vec2 p = fract(v * 2.); float x = (p.x * 2. - 1.) * .62, y = p.y * 1.66 - .25, ax = abs(x), sd = x < 0. ? 0. : 1., w = wide(k, y), e = ax / max(w, .012), t = sat(y / 1.36);
  float dw = (wide(k, y + .012) - wide(k, y - .012)) / .024, f = (w - ax) / sqrt(1. + dw * dw) + .0035 * rn(v, vec2(47., 61.), 2.) + .009 * rn(v, vec2(15., 19.), 3.);
  float wob = rn(v, vec2(13., 17.), 5.);
  /* how the side veins run: how many, how steep, how bent, and how deep the leaf is quilted */
  vec4 V = k == 0 ? vec4(7.2, .52, .55, .0100) : k == 1 ? vec4(6.4, .40, .42, .0085) : k == 2 ? vec4(3., 0., 0., .0115) : vec4(17., .30, .75, .0040); float a, dv, h, id;
  if (k == 2) { /* long veins from the stalk to the tip */
    float g = e < .50 ? e / .50 : 1. + (e - .50) / .36; a = fract(g); id = floor(g); dv = min(a * (id < .5 ? .5 : .36), (1. - a) * (id < .5 ? .5 : .36)) * w; if (e > .86) dv = (e - .86) * w; }
  else { float s1 = V.y + 2. * V.z * ax, y0 = y - V.y * ax - V.z * ax * ax, cs = 1. / sqrt(1. + s1 * s1), g = y0 > 0. ? y0 * V.x : (atan(y - V.z * ax * ax, ax) - atan(V.y)) / .44; g += (.5 * sd + .16 * wob) * ss(-.3, .5, y0 * V.x); a = fract(g); id = floor(g) + sd * 40.; dv = min(a, 1. - a) * (y0 > 0. ? cs / V.x : length(vec2(x, y)) * .44); }
  if (k != 2) f += (k == 3 ? .0020 : .0050) * (puff(a) - .55) * ss(.05, .3, t); /* the edge swells between the ribs */
  /* between two ribs a fine irregular net: cells with thin borders that reach from rib to rib, and small ones inside them */
  vec4 o1 = rc(v, vec2(104., 138.), 7.), o2 = rc(v, vec2(58., 76.), 21.), o3 = rc(v + .004 * vec2(wob, -wob), vec2(38., 50.), 3.); float in1 = ss(0., .012, dv) * ss(0., .02, f), n1 = o1.y - o1.x, n3 = o3.y - o3.x;
  float mid = .0125 * (1. - .8 * t) + .0022, side = (k == 2 ? .0052 : .0042) * (1. - .72 * min(e, 1.)) + .0009;
  h = V.w * (.58 * puff(a) * ss(0., .03, ax) + (.13 * sqrt(sat(n3 * 1.5)) + .04 * ss(0., .40, n1)) * in1) + .0045 * wob;
  if (k == 3) h += .0011 * sin(a * 25.) * ss(.012, .03, ax);
  h -= .0062 * ss(mid * 2.2, mid * .5, ax) + .0034 * ss(side * 2.6, side * .4, dv) * ss(.02, .06, f + .05) + .0004 * ss(.09, .01, n3) * in1;
  /* two round ears behind the stalk */
  if (k < 2 && y < 0.) { float ear = (1. - length(vec2((ax - .205) / .200, (y + .055) / .185))) * .17 + .004 * rn(v, vec2(31., 41.), 2.); f = y < -.055 ? ear : max(min(f, (ax - .010 - .34 * pow(-y, 1.15)) * .9), ear); }
  vec2 r = rh(vec2(id, 3.), vec2(97.), 11.); float gap = abs(a - .5) / V.x * (k == 3 ? .9 : .85);
  if (k == 1 && y > -.10) { float e0 = .36 + .20 * r.x; f = smin(f, gap - (e > e0 ? .008 + .030 * sqrt((e - e0) * w) + .012 * ss(e0, 1., e) : (e - e0) * w * 1.3 + .008), .055); if (r.y > .34) f = min(f, length(vec2(gap * 1.9, (e - .19 - .05 * r.x) * w)) - .017 - .012 * r.y); }
  if (k == 3 && r.x > .66) { float e0 = .25 + .6 * r.y; f = min(f, gap - (e > e0 ? .0015 + .020 * (e - e0) * (.4 + r.y) : (e - e0) * w)); }
  /* drops of water lie on it */
  float dr = (.05 + .15 * o2.w * o2.w) * step(.66, o2.z), in_ = 1. - o2.x * o2.x / (dr * dr + 1e-6); if (in_ > 0. && f > .01) h += .030 * dr * sqrt(in_);
  /* second number: up to .7 how far from the edge, above that how little of a vein is here */
  float vein = max(max(ss(mid * 1.6, mid * .5, ax), .9 * ss(side * 1.8, side * .5, dv) * ss(.0, .012, f)), max(.15 * ss(.10, .02, n3), .08 * ss(.16, .04, n1)) * in1);
  return vec4(h, .5 + clamp(f * 60., -.5, .2) + .3 * ss(.0034, .0080, f) * (1. - vein), 0., 0.); }`;
/* the blade: a net as wide as the leaf (one width for each of the four), and the stalk */
function bigLeaf(nx, ny, stalk) {
  const p = [], h = [], t = [], ix = [], wide = (k, y) => { const q = clamp((y + .24) / .1025, 0, 15.999), i = Math.floor(q); return lerp(WIDE[k][i], WIDE[k][i + 1], q - i); };
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const y = -.245 + 1.65 * (j / ny), e = i / nx * 2 - 1; p.push(Math.sign(e) * Math.abs(e) ** .85, y, 0); h.push(...[0, 1, 2, 3].map((k) => Math.max(wide(k, y - .05), wide(k, y), wide(k, y + .05)) * 1.02 + .014)); t.push(0); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
  const s = new Shape().tube(Array.from({ length: stalk + 1 }, (_, i) => { const t = i / stalk; return [0.02 * t, 0.02 - 0.72 * t, -0.34 * t ** 1.6]; }), (t) => 0.011 - t * 0.006, stalk > 6 ? 7 : 4, 1), o = p.length / 3, n = new Float32Array(p.length + s.n.length);
  n.set(s.n, p.length); p.push(...s.p); for (let i = 0; i < s.k.length; i++) { h.push(0, 0, 0, 0); t.push(1); } for (const i of s.i) ix.push(o + i);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('hull', new THREE.Float32BufferAttribute(h, 4)); g.setAttribute('tag', new THREE.Float32BufferAttribute(t, 1)); g.setIndex(ix); return g;
}
/* A tuft: fronds that rise from the middle, bend over and hang. Every kind: which drawing (0 fern cut twice, 1 the same one dead,
   2 sword fern, 3 the strap of a bromeliad, 4 a young one, still rolled up), how many, how long, how steep the outer and the inner ones, how far they bend */
function tuft(seed, kinds, nx, ny) {
  const s = new Shape(), R = rng(seed);
  for (const [kind, n, len, lo, hi, bend] of kinds) for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + R() * 0.4 + kind, c = Math.cos(a), q = Math.sin(a), L = len * (0.76 + R() * 0.42), e0 = lerp(lo, hi, (i + R() * 0.5) / n), b = bend * (0.75 + R() * 0.5), tw = (R() - 0.5) * 0.9, tag = kind * 10 + a % TAU;
    if (kind === 4) { const r0 = L * 0.11; s.tube(Array.from({ length: 17 }, (_, j) => { const t = j / 16, k = Math.max(0, t - 0.5) * 2, f = k * TAU * 1.5, r = r0 * (1 - k * 0.78), o = t < 0.5 ? 0.12 * L * t * t * 4 : 0.12 * L + r0 - Math.cos(f) * r, y = L * Math.min(t, 0.5) * 1.7 + Math.sin(f) * r; return [c * o, y, q * o]; }), (t) => 0.013 * (1 - t * 0.6), 5, tag); continue; }
    const P = [[0, 0]]; for (let j = 0; j < 24; j++) { const e = e0 - b * ((j + 0.5) / 24) ** 1.25; P.push([P[j][0] + Math.cos(e) * L / 24, P[j][1] + Math.sin(e) * L / 24]); }
    const W = L * [0.235, 0.235, 0.085, 0.065][kind], dr = [0.40, 0.95, 0.55, -0.55][kind];
    s.skin((u, t) => { const x = u * 2 - 1, ax = Math.abs(x), j = Math.min(23, Math.floor(t * 24)), f = t * 24 - j, e = e0 - b * t ** 1.25, up = W * (tw * x * t - dr * ax * (0.35 + 0.65 * ax)), o = lerp(P[j][0], P[j + 1][0], f) - Math.sin(e) * up, y = lerp(P[j][1], P[j + 1][1], f) + Math.cos(e) * up, z = x * W * (1 - 0.16 * dr * dr * ax); return [c * o - q * z, y, q * o + c * z]; }, nx, ny, tag);
  }
  return s.geo();
}

/* a butterfly: two wings with their outline as real geometry, and a body. Tag: how far from the body, how far round from the tail to the front, which side */
function butterfly() {
  const E = [.20, .52, .78, .82, .72, .78, 1.00, 1.14, .86, .16], p = [], t = [], ix = [], n = 40, at = (u) => { const q = u * 9, i = Math.min(8, q | 0), f = q - i, [a, b, c, d] = [E[Math.max(i - 1, 0)], E[i], E[i + 1], E[Math.min(i + 2, 9)]]; return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); };
  for (const s of [-1, 1]) for (let i = 0; i <= n; i++) { const u = i / n, a = lerp(-1.42, 1.22, u), r = at(u) * (1 + (u < 0.45 ? 0.022 * Math.cos(u * 95) : 0)); for (let k = 0; k < 4; k++) { const f = 0.03 + 0.97 * k / 3, o = p.length / 3; p.push(s * Math.cos(a) * r * f, 0, -Math.sin(a) * r * f); t.push(f, u, s); if (i && k) ix.push(o, o - 1, o - 4, o - 4, o - 1, o - 5); } }
  const b = new Shape().tube([[0, 0.01, 0.42], [0, 0, 0.1], [0, 0.02, -0.18], [0, 0.03, -0.36]], (f) => 0.02 + 0.045 * Math.sin(Math.PI * Math.min(f * 1.1, 1)), 6, 1), o = p.length / 3; p.push(...b.p); for (let i = 0; i < b.p.length; i++) t.push(0); for (const i of b.i) ix.push(o + i);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('tag', new THREE.Float32BufferAttribute(t, 3)); g.setIndex(ix); return g;
}
const SWAYF = `vec3 sway(vec3 root, float k, float seed){ float g = tnl(root.xz * .06 + vec2(uT * .06, uT * .03), 0.).x + .3 * sin(uT * .9 + seed * 6.3 + root.x); vec4 st = stirAt(projectionMatrix * (viewMatrix * vec4(root, 1.))); return vec3(.10 * g + st.x * .5, .05 * g + st.y * .30, .03 * g) * k; }
mat3 turn(vec3 e){ vec3 c = cos(e), s = sin(e); return mat3(c.y * c.z, c.y * s.z, -s.y, s.x * s.y * c.z - c.x * s.z, s.x * s.y * s.z + c.x * c.z, s.x * c.y, c.x * s.y * c.z + s.x * s.z, c.x * s.y * s.z - s.x * c.z, c.x * c.y); }`;
/* the light of the open field lies over the leaves while we are still outside */
const SHADE = `${AIRL}${MIST}
/* behind the leaves the air is green, also for someone who still stands in the field */
vec3 veil(vec3 c, vec3 p, float k){ float w = max(uIn, ss(258., 263., -p.z) * ss(4.4, 2.7, length(p.xy - vec2(${pathX(-259).toFixed(2)}, 3.6)))); vec3 a = c, m = c; if (w < .999) a = haze(c, p, k); if (w > .001) m = mist(c, p, k); return mix(a, m, w); }
vec4 veilA(vec4 c, vec3 p, float k){ vec3 a = veil(vec3(0.), p, k); float t = veil(vec3(1.), p, k).g - a.g; return vec4(c.rgb * t + a, 1. - (1. - c.a) * t); }
vec3 skyG(vec3 n){ return mix(vec3(.010, .030, .014), vec3(.17, .33, .14), ss(-.6, 1., n.y)); }
vec3 sunG(){ return mix(vec3(3.4, 2.5, .75), vec3(2.6, 3.0, 1.35), uIn); }
vec3 lampG(){ return normalize(mix(uSun + vec3(0., .25, 0.), uBeam, uIn)); }`;

/** All skins of this place, made side by side. */
export const forestSkins = (r, lite) => once('forest', () => { const size = lite ? 512 : 1024; return Promise.all([relief(r, 'litter', LITTER, { size, steep: .5, hollow: 4, deep: 11 }), relief(r, 'big leaves', LEAF, { size: size * 2, steep: .30, hollow: 4.2, deep: 34 }), relief(r, 'bark', BARK, { size, steep: .6, hollow: 4, deep: 11 }), relief(r, 'rock', ROCK, { size, steep: .5, hollow: 5, deep: 6 }),
  relief(r, 'moss', MOSS, { size, steep: .5, hollow: 4, deep: 9 }), relief(r, 'ferns', FERN, { size: size * 2, steep: .85, hollow: 3, deep: 90 }), relief(r, 'falling water', WATER, { size, steep: .5, hollow: 4, deep: 8 })]); });

export async function buildForest(lite, r) {
  const group = new THREE.Group(), edge = new THREE.Group(), R = rng(77), un = { ...AIR, ...GREEN };
  const list = () => ({ a: [], b: [], c: [], g: [] }), fill = (q, sizes = [4, 4]) => ({ aP: [new Float32Array(q.a), sizes[0]], aQ: [new Float32Array(q.b), sizes[1]] });

  const [uLitter, uLeaf, uBark, uRock, uMoss, uF, uW] = later(forestSkins(r, lite), 7);

  await rest();
  /* ground, cliff and stones: fallen leaves along the way, moss beside it, wet rock around the pool, puddles that mirror the mist */
  const soil = mat('forest ground', 'in vec3 position, normal; out vec3 vP, vN; void main(){ vP = position; vN = normal; gl_Position = projectionMatrix * (viewMatrix * vec4(position, 1.)); }', `in vec3 vP, vN; uniform sampler2D uMoss, uLitter, uRock; ${SHADE}
    vec3 earth(vec3 p, vec3 n0, float wet, bool stone){ vec2 s = vec2(p.x + p.y * .6, p.z - p.y * .45); vec4 a = tn(s * .55), b = tn(s * 2.4); vec3 w = abs(n0) + vec3(b.x, 0., b.y) * .35, dx = dFdx(p), dy = dFdy(p); int ax = w.y > .62 + .25 * b.x ? 0 : w.x > w.z ? 1 : 2; bool dry = ax == 0 && p.y > -1. && !stone; /* stones have long normals */
      #define PICK(v) (ax == 0 ? v.xz : ax == 1 ? v.zy : v.xy)
      vec2 q = PICK(p), gx = PICK(dx), gy = PICK(dy); vec3 T = ax == 1 ? vec3(0., 0., 1.) : vec3(1., 0., 0.), B = ax == 0 ? vec3(0., 0., 1.) : vec3(0., 1., 0.);
      vec4 m = textureGrad(uMoss, q * 1.3, gx * 1.3, gy * 1.3), g = dry ? textureGrad(uLitter, q * .72, gx * .72, gy * .72) : textureGrad(uRock, q * .40, gx * .40, gy * .40);
      float way = dry ? ss(2.9, .5, abs(p.x + .25) + 1.3 * a.x) : 0., moss = ss(-.12, .30, a.x + .55 * b.y + n0.y * .75 - .34 - .85 * way + (.5 - g.z) * .7), hole = dry ? ss(.10, .17, tn(p.xz * .5 + 3.).x + .12 * way - .09 + (.5 - g.z) * .22 + .05 * b.x) * ss(.90, .96, n0.y) : 0.;
      vec2 k = mix(g.xy, m.xy, moss) * 2. - 1.; vec3 n = normalize(n0 - (T * k.x + B * k.y) * 1.15), V = normalize(uEye - p), L = lampG(); float ao = .40 + 1.2 * mix(g.z, m.z, moss), sh = dapple(p);
      vec3 al = dry ? mix(mix(vec3(.030, .018, .009), vec3(.200, .092, .032), ss(.05, .50, g.w)), vec3(.360, .250, .085), ss(.50, 1., g.w + .35 * b.x)) : vec3(.062, .070, .058) * (.25 + 1.9 * g.w); al = mix(al, mix(vec3(.010, .034, .003), vec3(.150, .260, .026), m.w) * (1. + .6 * a.y), moss) * (1. - .15 * way * (1. - moss));
      float pud = ss(.45, .95, hole); wet = max(wet, ss(0., .5, hole)); al *= 1. - .5 * wet * (1. - moss);
      vec3 co = al * ao * (skyG(n) * (dry ? 2.0 : 1.15) + sunG() * max(dot(n, L), 0.) * sh * .85); float rim = pow(1. - sat(dot(n, V)), 4.); co += al * moss * sunG() * rim * (.10 + .5 * sh);
      co += sunG() * pow(max(dot(n, normalize(L + V)), 0.), mix(22., dry ? 110. : 30., wet)) * (1. - moss * .85) * sh * (dry ? .10 + .75 * wet : .16);
      if (!dry) { vec3 g0 = vec3(0., -2., -308.) - p; float d0 = length(g0); co += al * ao * vec3(.95, 1.55, 1.20) * max(dot(n, g0 / d0) * .8 + .2, 0.) * ss(22., 4., d0) * 1.5; } co += mistC(reflect(-V, n)) * rim * mix(.10, .80, wet) * (1. - .8 * moss);
      /* the stream and the puddles hold the wood upside down, dark trunks and bright gaps, and break it up in small waves; near the bank one sees the ground */
      if (pud > 0.) { vec4 r1 = tn(vec2(p.x * 1.1 + .4 * a.y, p.z * 1.7 + uT * .18)), r2 = tn(vec2(p.x * 3.1 + 2., p.z * 4.7 + uT * .40)), r3 = tn(vec2(p.x * 8., p.z * 12. + uT * .8)); vec3 m1 = normalize(vec3(.06 * r1.x + .06 * r2.x + .035 * r3.x + n0.x * .4, 1., .09 * r1.y + .08 * r2.y + .045 * r3.y + n0.z * .4)), Q = reflect(-V, m1); Q.y = abs(Q.y) + .01; vec2 h = p.xz + Q.xz / max(-Q.z, .15) * 12.;
        float gap = (.14 + 1.1 * ss(7.5, 1.5, abs(h.x + .3))) * (.22 + .78 * ss(-.16, .04, tn(vec2(h.x * .55, .3)).x + .35 * tn(vec2(h.x * 1.6 + 3., Q.y * 2.)).y)) * ss(-.12, .42, hole - .45), F = .05 + .95 * pow(1. - sat(dot(m1, V)), 2.7); co = mix(co, co * mix(.65, .16, ss(.5, 1., hole)) + mistC(Q) * gap * F * 1.6 + sunG() * pow(max(dot(Q, L), 0.), 70.) * sh, pud); }
      return co + vec3(1., .95, .9) * threadLight(p, n) * al * .12; }
    void main(){ if (vP.y < -8.45) discard; o = vec4(veil(earth(vP, normalize(vN), max(ss(-1., -6., vP.y), ss(5., 1.5, abs(vP.x)) * step(vP.z, -309.)), length(vN) > 1.5), vP, mix(1., .66, ss(300., 311., -vP.z))), 1.); }`, { uniforms: { ...un, uMoss, uLitter, uRock } });
  await rest();
  const rock = await cliff(lite); group.add(mesh(await ground(), soil, 2), mesh(rock.g, soil, 2), mesh(await stones(rock.on), soil, 2));

  await rest();
  /* trunks: buttresses at the foot, bark, moss on the side the rain comes from. In world space with them: roots, lianas, a fallen trunk, the stems of the tree ferns */
  const T = list(), put = (x, d, s) => { T.a.push(x, forestY(x, d) - 0.2, -d, s); T.b.push(R() * 6.3, R(), 0, 0); };
  [[-3.6, 266, .8], [4.5, 269, 1.05], [-6.5, 273, 1.2], [3.5, 277.5, .62], [7.2, 276, 1.2], [-3.7, 281, .7], [-10, 280, 1.4], [6.0, 283, .8], [10.5, 283, 1.3], [-8.2, 287, 1.0], [-14, 291, 1.5], [13.5, 292, 1.35], [-16, 300, 1.4], [16.5, 302, 1.5], [-12, 270, 1.2], [12.5, 269, 1.2], [17, 277, 1.5], [-18, 283, 1.4], [-5.2, 262.5, .7], [5.6, 263, .8]].forEach((q) => put(...q));
  /* ferns: crowns on stems, and small ones low on the ground */
  const F = [list(), list(), list(), list()], S = [], fernAt = (x, d, h, s, k = 0) => { const y = forestY(x, d); F[k].a.push(x, y + h, -d, s); F[k].b.push(R() * 6.3, R(), h > 0.5 ? 1 : 0, 0); if (h > 0.5) { S.push([x, y - 0.3, -d, h + 0.35]); R(); R(); } };
  [[-2.7, 263.5, 2.4, 1.0], [2.9, 265.5, 1.7, .95], [-3.0, 269.5, 1.3, .9], [3.6, 272.5, 2.6, 1.1], [-4.2, 276, 2.9, 1.2], [2.7, 279.5, 1.1, .85], [-2.9, 280.6, .9, .85], [5.4, 279, 3.1, 1.2], [-6.4, 283.5, 3.0, 1.2], [5.0, 286.5, 3.6, 1.15], [-7.6, 279, 2.2, 1.1], [8.6, 287, 3.4, 1.2], [-10.5, 289, 3.6, 1.3], [-6.6, 267, 2.8, 1.2], [7.4, 268, 3.1, 1.2], [12, 296, 3., 1.3], [-13, 298, 3.2, 1.3]].forEach((q) => fernAt(...q));
  for (let i = 0; i < 230; i++) { const d = 259 + R() * 34, s = R() < 0.5 ? -1 : 1, x = pathX(-d) + s * (1.35 + R() ** 1.4 * 11); fernAt(x, d, 0.05, 0.32 + R() * 0.42, 1 + i % 2); }
  for (let i = 0; i < 90; i++) { const a = (R() - 0.5) * 3.3, y = -7 + R() * 21; if (Math.abs(a) < 0.17) continue; const f = F[1 + i % 2]; f.a.push(...rock.on(a, y, 0.12), 0.45 + R() * 0.6); f.b.push(R() * 6.3, R(), Math.atan2(Math.cos(a), -Math.sin(a)), 0.85); }
  const Z = rng(83); for (const [a, y, s] of [[.405, 9.75, .62], [.45, 9.5, .5], [-.325, 11.85, .6], [-.28, 11.6, .5]]) { F[1].a.push(...rock.on(a, y, 0.15), s); F[1].b.push(Z() * 6.3, Z(), Math.atan2(Math.cos(a), -Math.sin(a)), 0.8); }
  for (let i = 0; i < 40; i++) { const a = (i & 1 ? 1 : -1) * (0.15 + 1.1 * Z() ** 1.4), f = F[1 + (i % 3 ? 1 : 0)]; f.a.push(...rock.on(a, rim(a) - 0.5 * Z(), 0.1), 0.6 + 0.7 * Z()); f.b.push(Z() * 6.3, Z(), Math.atan2(Math.cos(a), -Math.sin(a)), 0.7); }
  await rest();
  /* where the skin of trunk k is, y metres above its foot, on the side w */
  const N = rng(61), skinAt = (k, y, w) => { const [x, y0, z, s] = T.a.slice(k * 4, k * 4 + 4), a = T.b[k * 4], t = (y + 1) / 30, p = 0.16 * Math.sin(t * 5), q = 0.13 * Math.sin(t * 3.7 + 1), g = 0.40 * (1 - t * 0.45) + 0.55 * Math.exp(-t * 22); return [x + s * (Math.cos(a) * p + Math.sin(a) * q + Math.cos(w) * g), y0 + y, z + s * (Math.cos(a) * q - Math.sin(a) * p + Math.sin(w) * g)]; };
  const wood = new Shape(), ropes = [], VN = list(), len = (P) => P.reduce((l, p, i) => i ? l + Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1], p[2] - P[i - 1][2]) : 0, 0), rope = (P, g, sides, kind) => wood.tube(P, g, sides, kind + Math.min(0.99, len(P) / 100));
  for (let k = 0; k < 20; k++) { await rest(); const [x, , z, s] = T.a.slice(k * 4, k * 4 + 4), a = T.b[k * 4];
    for (let i = 0; i < 5; i++) { let th = i * TAU / 5; for (let j = 0; j < 6; j++) th = i * TAU / 5 - 0.25 * Math.sin(2 * th + a); const out = 1.3 + 2.3 * N(), bend = (N() - 0.5) * 1.5, f = N() * 6; rope(Array.from({ length: 11 }, (_, j) => { const t = j / 10, w = th - a + bend * t * t + 0.16 * Math.sin(t * 7 + f), g = s * 0.55 + t * out, X = x + Math.cos(w) * g, Z = z + Math.sin(w) * g; return [X, forestY(X, -Z) + 0.62 * s * (1 - t) ** 3 + 0.05 * (1 - t) + 0.03 * Math.sin(t * 9 + f) - 0.13 * t ** 4, Z]; }), (t) => s * (0.17 * (1 - t) ** 0.8 + 0.02), 7, 1); } }
  for (const [x, y, z, h] of S) { const f = N() * 6; rope(Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [x + 0.05 * Math.sin(t * 4 + f) * h * t * (1 - t) * 2, y + t * h, z + 0.05 * Math.cos(t * 3 + f) * h * t * (1 - t) * 2]; }), (t) => 0.125 + 0.05 * Math.exp(-t * 7) + 0.045 * Math.exp(-(1 - t) * 6) + 0.012 * Math.sin(t * h * 21), 11, 3); }
  rope(Array.from({ length: 10 }, (_, i) => { const t = i / 9, x = -6.6 + 4.75 * t, d = 272.6 - 4.4 * t; return [x, forestY(x, d) + 0.20 + 0.05 * Math.sin(t * 6), -d]; }), (t) => 0.31 - 0.06 * t + 0.02 * Math.sin(t * 17), 14, 1);
  for (const [a, b, h, k, sag, g] of [[0, 2, 8.4, 9.6, 1.7, .040], [2, 5, 9.2, 7.6, 2.3, .034], [5, 9, 8, 9, 2, .03], [1, 3, 9.4, 8, 2.0, .040], [3, 7, 8.6, 8.2, 1.7, .03], [4, 7, 10, 9, 2.7, .045], [18, 0, 7.6, 8.4, 1.3, .036], [19, 1, 8.0, 8.8, 1.6, .042], [0, 1, 11.4, 10.4, 2.3, .032], [5, 3, 12.4, 11.6, 2.8, .040], [6, 9, 9, 10, 2.4, .05], [8, 11, 10, 9, 2.6, .05]]) {
    const p = skinAt(a, h, 0), q = skinAt(b, k, 0), f = N() * 6, P = Array.from({ length: 19 }, (_, i) => { const t = i / 18, e = 0.10 * Math.sin(t * 11 + f) * Math.sin(t * Math.PI); return [lerp(p[0], q[0], t) + e, lerp(p[1], q[1], t) - sag * 4 * t * (1 - t) + 0.07 * Math.sin(t * 19 + f), lerp(p[2], q[2], t) + e]; }); ropes.push(P); rope(P, (t) => g * (1 + 0.25 * Math.sin(t * 40)), 6, 2); }
  const H = rng(97); for (let i = 0; i < 13; i++) { const d = 268 + N() * 17, s = i & 1 ? 1 : -1, x = pathX(-d) + s * (2.3 + N() * 3.4), y = forestY(x, d), f = N() * 6, b = N() < 0.6 ? -0.1 : 1.2 + N(), g = 0.018 + 0.030 * N() ** 2, on = (t, w, q) => [x + 0.85 * Math.sin(t * 4.4 + f) + 0.16 * Math.sin(t * 13 + f) + q * Math.cos(w), y + lerp(14, b, t), -d + 0.6 * Math.sin(t * 3.6 + f * 2) + q * Math.sin(w)];
    for (let j = 0; j < (lite ? 7 : 15); j++) { const p = on(0.42 + 0.53 * H(), 0, 0), leafy = j % 4 === 0, l = leafy ? 0.5 + 1.1 * H() : 0.12 + 0.5 * H() ** 2; VN.a.push(p[0], p[1] - l + 0.03, p[2], l); VN.b.push((H() - 0.5) * 2, H(), leafy ? j >> 2 & 1 : 2, leafy ? 0.26 + 0.16 * H() : 0.06 + 0.09 * H()); }
    for (const o of N() < 0.5 ? [0, 3.14] : [0]) rope(Array.from({ length: lite ? 40 : 72 }, (_, j) => { const t = j / (lite ? 39 : 71); return on(t, t * 15 + o, g * 1.5); }), (t) => g * (1 + 0.22 * Math.sin(t * 57 + f) + 0.12 * Math.sin(t * 131)), 7, 2); }
  const bark = mat('trunks', `in vec3 position, normal; in vec2 uv; in float tag; in vec4 aP, aQ; out vec3 vP, vN; out vec2 vU; flat out float vK;
    float girth(float th, float y, float a){ float t = (y + 1.) / 30., g = .40 * (1. - t * .45) + .55 * exp(-t * 22.); g *= 1. + .10 * sin(th * 5. + y * .5 + a) * exp(-y * .06) + 1.05 * pow(.5 + .5 * cos((th + .25 * sin(th * 2. + a)) * 5.), 4.) * (.65 + .35 * sin(th + a)) * exp(-max(y, 0.) * 1.15); vec3 q = vec3(cos(th), y * .7, sin(th)); return g + .10 * (textureLod(uN3, q * .15 + a, 0.).r - .5) + .05 * (textureLod(uN3, q * .45 - a, 0.).g - .5); }
    void main(){ vK = floor(tag); float l = fract(tag) * 100.; vP = position; vN = normal; vU = vec2(uv.x, uv.y * l * .85);
      if (vK < .5) { float a = aQ.x, c = cos(a), s = sin(a), th = uv.x * 6.28319, y = position.y, t = (y + 1.) / 30., e = .07, g = girth(th, y, a), dt = (girth(th + e, y, a) - girth(th - e, y, a)) / (2. * e), dy = (girth(th, y + .1, a) - girth(th, y - .1, a)) * 5. * aP.w; mat2 m = mat2(c, -s, s, c); vec2 u = vec2(cos(th), sin(th)); vec3 n = vec3(u - vec2(-u.y, u.x) * dt / g, -dy).xzy; n.xz = m * n.xz; vN = normalize(n);
        vP = vec3(m * (u * g + vec2(.16 * sin(t * 5.), .13 * sin(t * 3.7 + 1.))) * aP.w, y).xzy + aP.xyz; vU = vec2(uv.x * 2., y * .85 + a); } gl_Position = projectionMatrix * (viewMatrix * vec4(vP, 1.)); }`,
    `in vec3 vP, vN; in vec2 vU; flat in float vK; uniform sampler2D uBark, uMoss; ${SHADE}
    void main(){ vec3 N = normalize(vN), V = normalize(uEye - vP), L = lampG(), T = normalize(cross(N, abs(N.y) > .9 ? vec3(0., 0., 1.) : vec3(0., 1., 0.))), B = cross(T, N); vec4 b = texture(uBark, vU), m = texture(uMoss, vU * 2.), k = tn(vec2(vP.x + vP.z, vP.y * .8 + vP.z * .3) * .8), k2 = tn(vU * vec2(8., 6.));
      float low = ss(4.5, .3, vP.y - 1.7), side = dot(N, vec3(.62, .40, .45)), moss = vK > 2.5 ? .35 * ss(.0, .4, k.x + side * .4) : ss(-.05, .42, side * .55 + .42 * low + .85 * k.x + .35 * k2.y + (.5 - b.z) * .5 - (vK > 1.5 ? .05 : .22));
      vec2 g = mix(b.xy, m.xy, moss) * 2. - 1.; vec3 n = normalize(N - (T * g.x + B * g.y) * mix(1.05, 1.15, moss)); float ao = .35 + 1.3 * mix(b.z, m.z, moss), sh = dapple(vP);
      vec3 al = b.w > .52 ? mix(vec3(.055, .075, .045), vec3(.21, .26, .17), (b.w - .5) * 2.) : mix(vec3(.014, .010, .007), vec3(.120, .092, .062), b.w * 2.); if (vK > 2.5) al *= vec3(.62, .46, .34); else if (vK > 1.5) al *= 1.7; al = mix(al, mix(vec3(.010, .034, .003), vec3(.150, .260, .026), m.w) * (1. + .5 * k.y), moss);
      vec3 c = al * ao * (skyG(n) * (vK > 1.5 && vK < 2.5 ? 2.6 : 1.05) + sunG() * max(dot(n, L), 0.) * sh * .95); float rim = pow(1. - sat(dot(n, V)), 3.), back = sat(dot(-V, L) + .3); c += mistC(reflect(-V, n)) * rim * mix(vK > 1.5 ? .42 : .26, .10, moss) + vec3(.35, .5, .10) * rim * moss * (.07 + .45 * sh * back);
      c += sunG() * pow(max(dot(n, normalize(L + V)), 0.), 34.) * (1. - moss) * sh * .16 + vec3(1., .95, .9) * threadLight(vP, n) * al * .14; o = vec4(veil(c, vP, 1.), 1.); }`, { uniforms: { ...un, uBark, uMoss } });
  await rest();
  group.add(mesh(copies(new Shape().skin((a, b) => [Math.cos(a * TAU), 30 * b ** 1.9 - 1, Math.sin(a * TAU)], lite ? 18 : 30, lite ? 22 : 40, 0).geo(), T.a.length / 4, fill(T)), bark, 1), mesh(copies(wood.geo(), 1, { aP: [new Float32Array([0, 0, 0, 1]), 4], aQ: [new Float32Array(4), 4] }), bark, 1));

  await rest();
  /* what lives on the trunks: small ferns, bromeliads, creepers that climb up, beards of moss on the lianas */
  for (let k = 0; k < 20; k++) { const x = T.a[k * 4], s = T.a[k * 4 + 3], face = Math.atan2(0.9, -Math.sign(x)); for (let i = 0; i < 6; i++) { const y = 1.1 + 8.5 * N() ** 1.3, w = face + (N() - 0.5) * 2.2, p = skinAt(k, y, w), f = F[i % 3 ? 2 : 3]; f.a.push(p[0], p[1], p[2], i % 3 ? 0.20 + 0.24 * N() : 0.34 + 0.36 * N()); f.b.push(N() * 6.3, N(), w, 0.6); }
    for (let i = 0; i < 4; i++) { const w = face + (i - 1.5) * 0.85 + (N() - 0.5) * 0.4, p = skinAt(k, 2.4, w), l = 3.5 + 5 * N(); VN.a.push(p[0] + Math.cos(w) * 0.03, p[1] - 1.7, p[2] + Math.sin(w) * 0.03, l); VN.b.push(w + Math.PI / 2, N(), i % 2, -(0.42 + 0.36 * N()) * Math.sqrt(s)); } }
  for (const P of ropes) for (let i = 0; i < 7; i++) { const t = 0.06 + 0.88 * N(), j = Math.min(17, Math.floor(t * 18)), f = t * 18 - j, l = 0.35 + 1.25 * N() ** 1.6; VN.a.push(lerp(P[j][0], P[j + 1][0], f), lerp(P[j][1], P[j + 1][1], f) - l + 0.02, lerp(P[j][2], P[j + 1][2], f), l); VN.b.push((N() - 0.5) * 1.6, N(), 2, 0.30 + 0.34 * N()); }
  const frond = mat('ferns', `in vec3 position, normal; in vec2 uv; in float tag; in vec4 aP, aQ; out vec3 vP, vN, vT; out vec4 vU; flat out vec2 vI; ${SWAYF}
    /* what sits on a trunk or a wall leans away from it */
    vec3 lean(vec3 v){ vec3 d = vec3(cos(aQ.z), 0., sin(aQ.z)); float C = cos(aQ.w) - 1., S = sin(aQ.w), a = dot(v, d); return v + d * (a * C + v.y * S) + vec3(0., v.y * C - a * S, 0.); }
    void main(){ float kind = floor(tag * .1 + 1e-3), az = tag - 10. * kind, c = cos(aQ.x), s = sin(aQ.x); mat2 m = mat2(c, -s, s, c); vec3 p = position * aP.w, n = normal, t = vec3(-sin(az), 0., cos(az)); p.xz = m * p.xz; n.xz = m * n.xz; t.xz = m * t.xz; p = lean(p); n = lean(n); t = lean(t); vec3 to = aP.xyz + p - uEye; float ax = dot(to, uFwd); vec3 off = to - uFwd * ax; float push = ss(1.5, .2, length(off)) * ss(2.6, .4, abs(ax));
      vP = aP.xyz + p + sway(aP.xyz, uv.y * uv.y * 1.7, aQ.y + az) + normalize(off + 1e-4) * push * .9 * uv.y; vN = n; vT = t; vU = vec4(kind < 1.5 ? uv.x * .5 : (kind < 2.5 ? .5 : .75) + uv.x * .25, uv.y, uv); vI = vec2(kind, fract(aQ.y * 7.3 + az * 1.7)); gl_Position = projectionMatrix * (viewMatrix * vec4(vP, 1.)); }`,
    `in vec3 vP, vN, vT; in vec4 vU; flat in vec2 vI; uniform sampler2D uF; ${SHADE}
    void main(){ vec3 N = normalize(vN), V = normalize(uEye - vP), L = lampG(), n; float up = dot(N, V) < 0. ? -1. : 1., al = 1., hol = 0.; if (vI.x > 3.5) n = N * up; else { vec4 A = texture(uF, vU.xy); float d = A.w - .5; al = d / max(fwidth(d), .02) + .5; if (al < .06) discard; vec2 g = A.xy * 2. - 1.; vec3 T = normalize(vT - N * dot(vT, N)); n = normalize(N - (T * g.x + cross(N, T) * g.y) * 1.2) * up; hol = A.z - .5; }
      float sh = dapple(vP), y = vU.w, dead = step(.5, vI.x) * step(vI.x, 1.5); vec3 a = mix(vec3(.026, .080, .010), vec3(.115, .215, .020), vI.y) * (1. + .5 * tn(vP.xz * 2.).x); a = mix(a, vec3(.17, .17, .025), ss(.70, 1.05, y + .3 * vI.y) * .45); if (vI.x > 2.5) a = mix(a, vec3(.16, .055, .020), ss(.45, .0, y) * .7); a = mix(a, mix(vec3(.050, .026, .010), vec3(.20, .115, .045), vI.y), dead); if (vI.x > 3.5) a = vec3(.10, .115, .030);
      a *= 1. + 1.5 * hol; vec3 c = a * (skyG(n) * 1.3 + sunG() * max(dot(n, L), 0.) * (.2 + .95 * sh)); c += mix(vec3(.28, .50, .03), vec3(.30, .16, .04), dead) * sunG() * (max(-dot(n, L), 0.) * .5 + pow(max(dot(-V, L), 0.), 3.) * .5) * (.18 + sh) * .60 * (1. + 1.6 * hol) * step(vI.x, 3.5);
      c += sunG() * pow(max(dot(n, normalize(L + V)), 0.), 46.) * sh * (.22 - .18 * dead); c *= mix(.20, 1., ss(.0, .38, y)); c += vec3(1., .95, .9) * threadLight(vP, n) * a * .16; o = vec4(veil(c, vP, 1.), sat(al)); }`, { uniforms: { ...un, uF }, side: THREE.DoubleSide, alphaToCoverage: true });
  for (const [k, [seed, kinds, nx, ny]] of [[5, [[0, 19, 2.15, .30, 1.15, 1.35], [1, 8, 1.7, -.35, .2, 1.3], [4, 5, .75, 0, 0, 0]], 6, 12], [8, [[0, 11, 1.95, .30, 1.2, 1.5], [1, 1, 1.6, .1, .1, .9], [4, 2, .7, 0, 0, 0]], 4, 8], [11, [[2, 17, 1.9, .45, 1.35, 1.75]], 2, 8], [14, [[3, 19, 1.15, .25, 1.35, 1.15]], 2, 6]].entries()) { await rest(); group.add(mesh(copies(tuft(seed, kinds, lite ? 2 : nx, lite ? ny * 0.6 | 0 : ny), F[k].a.length / 4, fill(F[k])), frond, 4)); }

  await rest();
  /* big leaves: the wall we fly through, and a frame of them on both sides further in */
  const B = list(), K = rng(9), 
    /* a leaf keeps clear of the flowers that stand here, also when the camera pushes it aside */
    clear = (x, y, d, s, rx, ry, rz) => guests.every(([gx, gy, gz]) => {
      const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz), ux = sx * sy * cz - cx * sz, uy = sx * sy * sz + cx * cz, uz = sx * cy, mx = x + ux * 0.62 * s - pathX(-d), my = y + uy * 0.62 * s - pathY(-d), r = Math.hypot(mx, my) || 1, push = Math.max(1.02 * s + 0.42 - r, 0) / r;
      for (let k = 0; k < 8; k++) { const t = (k % 4) / 3 * 1.3 * s, o = k < 4 ? 0 : push, a = x + ux * t + mx * o - gx, b = y + uy * t + my * o - gy, c = -d + uz * t - gz; if (a * a + b * b + c * c < 0.30 + 0.30 * s) return false; }
      return true; }),
    leafAt = (x, y, d, s, rx, ry, rz, lit, own = R(), root = [0, 0, 0, 0]) => { if (!clear(x, y, d, s, rx, ry, rz)) return; B.a.push(x, y, -d, s); B.b.push(rx, ry, rz); B.c.push(own, lit); B.g.push(...root); };
  for (let i = 0; i < 250; i++) { const d = 253.4 + R() * 6.4, a = R() * TAU, q = Math.sqrt(R()) * 3.5, x = pathX(-d) + Math.cos(a) * q * 1.25, y = pathY(-d) + Math.sin(a) * q * 0.92 + 0.25; leafAt(x, y, d, 0.62 + R() * 0.62, 0.35 + (R() - 0.5) * 0.8, (R() - 0.5) * 1.1, Math.PI + (R() - 0.5) * 1.6 + Math.cos(a) * -0.55, ss(253.5, 259, d) * 0.8 + 0.12 + R() * 0.25); }
  for (let i = 0; i < 74; i++) { const d = 260.5 + R() * 24, s = R() < 0.5 ? -1 : 1, x = pathX(-d) + s * (1.75 + R() * 2.2), y = forestY(x, d) + 0.5 + R() ** 1.5 * 3.6; const q = [0.55 + R() * 0.6, 0.5 + (R() - 0.5) * 0.7, -s * (0.35 + R() * 0.5), Math.PI + s * (0.5 + R() * 0.7), 0.35 + R() * 0.6, R()], rx = x + s * (0.5 + K() * 0.5), rd = d - 0.4 + K() * 0.8, ry = forestY(rx, rd) - 0.1; if (y - ry < 3.9) leafAt(x, y, d, ...q, [rx, ry, -rd, 1]); }
  for (let i = 0; i < 40; i++) { const d = 262 + R() * 20, s = R() < 0.5 ? -1 : 1; const x = pathX(-d) + s * (1 + R() * 2.8); leafAt(x, pathY(-d) + 1.75 + R() * 1.5, d, 0.6 + R() * 0.5, 0.9 + (R() - 0.5) * 0.5, (R() - 0.5) * 1.2, Math.PI + (R() - 0.5) * 1.4, 0.3 + R() * 0.5, R(), [x + s * K() * 0.9, pathY(-d) + 8 + K() * 3, 0.5 - K() - d, 1]); }
  /* undergrowth to the left and right of the way in, lower the further out */
  const Q = rng(404); for (let i = 0; i < 190; i++) { const s = i & 1 ? 1 : -1, t = Q() ** 0.8, x = pathX(-258) + s * (3.6 + 13 * t), d = woodD(x) - 1.2 + Q() * 2.4; leafAt(x, fieldY(x, d) + 0.7 + Q() * (4.9 - 2.9 * t), d, 0.6 + Q() * 0.7, 0.35 + (Q() - 0.5) * 0.8, (Q() - 0.5) * 1.3, Math.PI + (Q() - 0.5) * 1.7 - s * 0.35, 0.10 + 0.55 * Q() ** 2, Q()); }
  const leafM = mat('big leaves', `in vec3 position, normal; in vec4 hull; in float tag; in vec4 aP, aG; in vec3 aQ; in vec2 aR; out vec3 vP, vN, vT; out vec2 vU, vL; flat out vec3 vI; uniform float uIn; ${SWAYF}
    /* the blade folds along the middle, hangs over towards the tip and waves at its edge. k: how much of each, and whose wave it is */
    vec3 blade(vec2 q, vec4 k){ float ax = abs(q.x), a = k.x * max(q.y, 0.), z = k.y * ax - (.40 + k.y * 1.3) * ax * ax + k.z * ax * ax * sin(q.y * 10. + k.w * 50. + sign(q.x) * 1.7); return vec3(q.x, (q.y < 0. ? q.y : sin(a) / k.x) + z * sin(a), (cos(a) - 1.) / k.x + z * cos(a)); }
    void main(){ mat3 m = turn(aQ); vec4 h4 = vec4(fract(aR.x * 13.7), fract(aR.x * 29.3), fract(aR.x * 57.1), aR.x), k = vec4(.38 + .62 * h4.x, .06 + .42 * h4.y, .12 + .50 * h4.z, h4.w); int kind = aR.x < .30 ? 0 : aR.x < .56 ? 2 : aR.x < .86 ? 1 : 3; vec3 p, n; vT = vec3(1., 0., 0.); vL = vec2(0.);
      if (tag < .5) { vec2 q = vec2(position.x * hull[kind], position.y); p = blade(q, k); vec3 a = blade(q + vec2(.02, 0.), k) - blade(q - vec2(.02, 0.), k), b = blade(q + vec2(0., .02), k) - p; n = m * normalize(cross(a, b)); vT = m * a; p = m * p * aP.w; vL = q; } else { p = m * position * aP.w; n = m * normal; }
      vU = (vec2(kind & 1, kind >> 1) + vec2(vL.x / 1.24 + .5, (vL.y + .25) / 1.66)) * .5;
      /* a stalk rises from the ground, or hangs from above, and bends over into the leaf */
      if (tag > .5 && aG.w > 0.) { float t = sat((.02 - position.y) / .72), q = 1. - t; vec3 c = aG.xyz - aP.xyz, b = m * vec3(.01, -.42, dot(c, m[2]) > 0. ? .30 : -.30) * aP.w, h = c - vec3(0., c.y * .5, 0.), g = normalize(q * q * b + 2. * q * t * (h - b) + t * t * (c - h) + 1e-4); n = normalize(n - g * dot(n, g)); p = 3. * q * q * t * b + 3. * q * t * t * h + t * t * t * c; p += n * mix(.003, .017, sqrt(t)) * min(1., aP.w * 1.8) * ss(24., 15., length(aP.xyz - uEye)) * mix(.30, 1., ss(.4, 2.2, length(aP.xyz + p - uEye))); }
      /* a leaf in our way moves aside as a whole, far enough that nothing of it touches the lens, and its tip follows us */ vec3 to = aP.xyz + m * vec3(0., .62, -.10) * aP.w - uEye; float ax = dot(to, uFwd); vec3 off = to - uFwd * ax; float r = length(off), kk = ss(2.4, .5, ax) * ss(-1.8, -.6, ax), push = kk * max(1.02 * aP.w + .42 - r, 0.); vec3 dir = normalize(off + (vec3(fract(aR.x * 7.1), fract(aR.x * 3.7), .5) - .5) * .08); if (tag > .5) p *= 1. - .75 * kk; if (aP.z < -260.45 && uIn < .001) p *= ss(7., 5.4, uEye.y); /* what stands inside is not seen from above the field */ vP = aP.xyz + p + sway(aP.xyz, sat(position.y) * 1.3 + .3, aR.x) + dir * push + uFwd * push * .45 * sat(position.y); vN = n; vI = vec3(tag, aR); gl_Position = projectionMatrix * (viewMatrix * vec4(vP, 1.)); }`,
    `in vec3 vP, vN, vT; in vec2 vU, vL; flat in vec3 vI; uniform sampler2D uLeaf; ${SHADE}
    void main(){ vec3 N = normalize(vN), V = uEye - vP; float far = length(V); V /= far; float up = dot(N, V) > 0. ? 1. : -1.; vec3 L = lampG(); float lit = vI.z; vec2 S = vP.xy - L.xy / L.z * vP.z; float sh = mix(.22 + .95 * ss(-.13, .11, tn(S * 1.05).x + .55 * tn(S * 2.7 + 5.).y + .07), .16 + .14 * lit + .7 * dapple(vP), uIn);
      if (vI.x > .5) { N *= up; vec3 a = mix(vec3(.10, .19, .035), vec3(.17, .11, .045), ss(.0, .5, tn(vec2(vP.x + vP.z, vP.y * .4) * 3. + vI.y * 9.).x + .2)); float e = pow(1. - sat(dot(N, V)), 2.); vec3 c = a * (skyG(N) * 1.7 + sunG() * max(dot(N, L), 0.) * .6 * sh) + mix(vec3(.20, .17, .03), mistC(reflect(-V, N)), uIn) * e * .30 + a * sunG() * (e * .22 + pow(max(dot(N, normalize(L + V)), 0.), 30.)) * sh; o = vec4(veil(c, vP, 1.), 1.); return; }
      vec4 A = texture(uLeaf, vU), w = tn(vL * 3.4 + vI.y * 57.); float own = fract(vI.y * 91.7), f = min(A.w - .5, .2) / 60.;
      /* something has eaten from every third leaf */
      f = min(f, (w.b - .28 * ss(.10, .42, w.r) * step(.62, own)) * .16); float al = f / max(fwidth(f), 1e-5) + .5; if (al < .06) discard;
      /* from further away the finest veins melt together before they come close to a pixel */
      A.xy = mix(texture(uLeaf, vU, 1.6).xy, A.xy, ss(2.2, .7, length(fwidth(vU)) * float(textureSize(uLeaf, 0).x) * .7)); vec2 g = (A.xy * 2. - 1.) * vec2(1.34, 1.); vec3 T = normalize(vT - N * dot(vT, N)), n = normalize(N - T * g.x - cross(N, T) * g.y) * up; N *= up;
      float hol = A.z - .5, vein = A.w > .7 ? (1. - A.w) / .3 : 0., old = ss(.16, .42, w.a + .25 * own) * .8, rim = ss(.0033, .0, f);
      vec3 a = mix(vec3(.024, .070, .016), vec3(.080, .165, .018), fract(vI.y * 23.1)) * (1. + .55 * w.a + 1.1 * hol); a = mix(a, vec3(.19, .24, .070), vein * .55); if (up < 0.) a = a * 1.15 + vec3(.022, .034, .014);
      a = mix(a, vec3(.13, .085, .020), max(old * .7, rim * .45));
      vec3 sky = mix(vec3(.30, .26, .07), skyG(n) * 1.25, uIn), c = a * sky * (.25 + lit) + a * sunG() * max(dot(n, L), 0.) * sh * .8;
      float th = max(dot(-n, L), 0.) * .75 + pow(max(dot(-V, L), 0.), 2.) * .45; vec3 tc = mix(mix(vec3(.30, .50, .012), vec3(.20, .52, .035), uIn), vec3(.34, .40, .070), vein * .8); c += tc * sunG() * th * sh * lit * .74 * (1. - .30 * vein) * (1. + 1.5 * hol) * (1. + .5 * w.a) * (1. - .6 * old) * (1. - .5 * rim);
      vec3 H = normalize(L + V); float nh = max(dot(n, H), 0.); c += sunG() * (pow(nh, 38.) * .16 + pow(nh, 220.) * .55) * sh * (up > 0. ? 1. : .25);
      float fr = .035 + .965 * pow(1. - sat(dot(n, V)), 5.); c += mix(air(normalize(vec3(-V.x, .3, -V.z))), mistC(reflect(-V, n)) * 1.6, uIn) * fr * (up > 0. ? .85 : .35) * (.3 + .7 * lit); c += vec3(1., .95, .9) * threadLight(vP, n) * a * .22;
      o = vec4(veil(c, vP, .8), sat(al)); }`, { uniforms: { ...un, uLeaf }, side: THREE.DoubleSide, alphaToCoverage: true });
  await rest();
  const lg = copies(bigLeaf(lite ? 6 : 12, lite ? 11 : 20, lite ? 6 : 14), B.a.length / 4, { aP: [new Float32Array(B.a), 4], aQ: [new Float32Array(B.b), 3], aR: [new Float32Array(B.c), 2], aG: [new Float32Array(B.g), 4] }), leaves = mesh(lg, leafM, 3); edge.add(leaves);
  /* the same leaves small, in tufts beside the way */
  const M = rng(71), C = list(); for (let i = 0; i < 46; i++) { const d = 260 + M() * 22, x = pathX(-d) + (i & 1 ? 1 : -1) * (0.95 + M() ** 1.3 * 2.7), y = forestY(x, d), big = 0.11 + 0.17 * M(), kind = M(), n = 5 + M() * 5 | 0; for (let j = 0; j < n; j++) { const a = j * 2.4 + M() * 0.6, up = 0.65 - 0.75 * (j / n) + (M() - 0.5) * 0.3, h = big * (0.7 + 2.0 * (1 - j / n)) * (0.8 + 0.4 * M()), o = big * (0.25 + 0.5 * j / n); C.a.push(x - Math.sin(a) * o, y + h, -d - Math.cos(a) * o, big * (0.75 + 0.5 * M())); C.b.push(up - Math.PI / 2, a, (M() - 0.5) * 0.5); C.c.push(clamp(kind + (M() - 0.5) * 0.03, 0, 0.999), 0.25 + 0.6 * M()); C.g.push(x, y - 0.03, -d, 1); } }
  group.add(mesh(copies(bigLeaf(4, 7, 4), C.a.length / 4, { aP: [new Float32Array(C.a), 4], aQ: [new Float32Array(C.b), 3], aR: [new Float32Array(C.c), 2], aG: [new Float32Array(C.g), 4] }), leafM, 3));

  await rest();
  /* creepers and thin roots from above, and what was collected on the trunks and lianas */
  for (let i = 0; i < 64; i++) { const d = 261 + R() * 26, s = R() < 0.5 ? -1 : 1, x = pathX(-d) + s * (1.3 + R() * 5); VN.a.push(x, pathY(-d) + 1.2 + R() * 2.2, -d, 5 + R() * 6); VN.b.push(R() * 3.1, R(), [0, 3, 1][i % 3], [.42, .55, .50][i % 3]); } for (let i = 0; i < 26; i++) { let a = (R() - 0.5) * 2.4; a += Math.sign(a) * 0.16; const l = 2 + 5 * R(), y = lerp(2, rim(a), R()), far = Math.min(...[0, 1, 2, 3, 4, 5].map((k) => rock.at(a, y - l * k / 5))) - 0.15; VN.a.push(...ring(a, y, far), l); VN.a[VN.a.length - 3] -= l; VN.b.push(Math.atan2(Math.sin(a), 1.25 * Math.cos(a)), R(), [0, 2, 3, 1, 2][i % 5], 0.45 + 0.4 * R()); }
  await rest();
  group.add(mesh(copies(grid(2, lite ? 8 : 14), VN.a.length / 4, fill(VN)), mat('vines', `in vec3 position; in vec4 aP, aQ; out vec3 vP, vN; out vec2 vU; flat out vec2 vI; ${SWAYF}
    void main(){ float h = 1. - position.y, c = cos(aQ.x), s = sin(aQ.x), e = position.x * 2. - 1., w = abs(aQ.w) * (aQ.w < 0. || aQ.z == 2. ? 1. : ss(-.03, .22, position.y)), f = (1. - e * e) * .22 * w; vec3 p = vec3(c * e * w * .5 + s * f, position.y * aP.w, s * e * w * .5 - c * f) + aP.xyz; p += sway(aP.xyz, h * h * (aQ.w < 0. ? 0. : min(2.2, aP.w * .6)), aQ.y); vP = p; vN = vec3(s, .25, -c) + vec3(c, 0., s) * e * .7; vU = vec2((aQ.z + clamp(position.x, .012, .988)) * .25, aQ.z == 2. ? position.y : position.y * aP.w / 2.1 + aQ.y); vI = aQ.yz; gl_Position = projectionMatrix * (viewMatrix * vec4(p, 1.)); }`,
    `in vec3 vP, vN; in vec2 vU; flat in vec2 vI; uniform sampler2D uV; ${SHADE} void main(){ vec4 t = texture(uV, vU); float al = t.a; if (al < .3) discard; bool beard = vI.y == 2.; vec3 V = normalize(uEye - vP), n = normalize(vN), L = lampG(); if (dot(n, V) < 0.) n = -n; float sh = dapple(vP), li = t.r * t.r * 1.5; vec3 a = beard ? mix(vec3(.050, .075, .028), vec3(.17, .21, .085), t.g) : mix(vec3(.030, .078, .010), vec3(.120, .205, .022), .6 * t.g + .4 * vI.x);
      vec3 c = a * (.20 + 1.3 * li) * (skyG(n) * (beard ? 3.2 : 1.7) + sunG() * max(dot(n, L), 0.) * sh * .8) + (beard ? vec3(.22, .30, .10) : vec3(.20, .42, .03)) * sunG() * pow(max(dot(-V, L), 0.), 2.) * (.10 + sh) * .55 * li; c += sunG() * pow(max(dot(n, normalize(L + V)), 0.), 30.) * sh * li * (beard ? .02 : .10); o = vec4(veil(c, vP, 1.), sat((al - .45) / max(fwidth(al), .02) + .5)); }`, { uniforms: { ...un, uV: u(await strips()) }, side: THREE.DoubleSide, alphaToCoverage: true }), 4));

  await rest();
  /* trees: the edge of the forest as seen from the field, and shapes in the mist */
  const TR = list(), tree = (x, y, d, s, k) => { TR.a.push(x, y, -d, s); TR.b.push(Math.floor(R() * 4), R(), k, R() < 0.5 ? -1 : 1); };
  for (let i = 0; i < 60; i++) { const a = (R() - 0.5) * 3.9, r = 17 + R() * 10; tree(Math.sin(a) * r * 1.3, 8 + R() * 5, POOL - 1 + Math.cos(a) * r, 12 + R() * 8, 1); }
  for (let i = 0; i < 46; i++) { const s = i & 1 ? 1 : -1; tree(s * (9 + R() * 17), 1.5, 264 + R() * 32, 12 + R() * 8, 1); }
  const order = Array.from({ length: TR.a.length / 4 }, (_, i) => i).sort((p, q) => TR.a[q * 4 + 2] - TR.a[p * 4 + 2]), T2 = list(); order.forEach((i) => { T2.a.push(...TR.a.slice(i * 4, i * 4 + 4)); T2.b.push(...TR.b.slice(i * 4, i * 4 + 4)); });
  const uTr = u(await trees()), treeM = mat('trees', `in vec3 position; in vec4 aP, aQ; out vec3 vP; out vec2 vU; out vec3 vI; uniform float uIn; void main(){ vec3 to = aP.xyz - uEye; vec2 side = normalize(vec2(-to.z, to.x)); float w = (position.x - .5) * aP.w * .82; vec3 p = aP.xyz + vec3(side.x * w, position.y * aP.w * 1.25, side.y * w); p.x += .10 * sin(uT * .6 + aQ.y * 9.) * position.y * position.y; vP = p; float x = aQ.w > 0. ? position.x : 1. - position.x; vU = vec2((aQ.x + mix(.006, .994, x)) * .25, ${FOOT} + position.y * ${TALL}); vI = vec3(aQ.y, aQ.z, position.y); float on = aQ.z > .5 ? step(.001, uIn) : 1.; gl_Position = on * projectionMatrix * (viewMatrix * vec4(p, 1.)); }`,
    `in vec3 vP; in vec2 vU; in vec3 vI; uniform sampler2D uTr; ${SHADE} void main(){ vec4 t = texture(uTr, vU); float al = t.a; if (al < .25) discard; vec3 V = normalize(uEye - vP); vec4 n = tn(vP.xy * 1.6 + vI.x * 30.); float bark = ss(.35, .7, t.b), li = min(t.r / max(al, .4), 1.), thin = 1. - ss(.30, .96, textureLod(uTr, vU, 4.3).a), top = ss(.2, 1., vI.z); vec3 a = mix(mix(vec3(.020, .042, .008), vec3(.060, .105, .016), .5 * vI.x + .5 * t.g), vec3(.050, .046, .030), bark) * (1. + n.x);
      vec3 c = a * mix(vec3(.55, .42, .10), skyG(vec3(0., top, 0.)) * 1.2, uIn) * (.35 + .9 * top) * (.5 + 1.3 * li); c += mix(vec3(.62, .52, .03), vec3(.20, .40, .05), uIn) * (.10 + .90 * li + .6 * thin) * (1. - .8 * bark) * (.03 + .30 * pow(max(dot(-V, lampG()), 0.), 3.) + .12 * top) * 1.2; o = vec4(veil(c, vP, uIn > .5 ? 1. : 1.25), sat((al - .42) / max(fwidth(al), .02) + .5)); }`, { uniforms: { ...un, uTr }, side: THREE.DoubleSide, alphaToCoverage: true });
  await rest();
  edge.add(mesh(copies(grid(1, 4), T2.a.length / 4, fill(T2)), treeM, 7), ...(await buildWood(un, SHADE, uTr)));

  await rest();
  /* the falls: every thread of water shoots over the rim and drops. Where it meets a ledge it breaks white and jumps off again. So the big fall hangs free and the small ones climb down the wall.
     Per point: across, for how long it has been falling, how far, how white; and how much water it is */
  const WP = [], WU = [], WK = [], WI = [], NX = lite ? 10 : 18, NY = lite ? 34 : 60, front = (x, y) => { let a = 0; for (let i = 0; i < 3; i++) a = Math.asin(clamp(x / (1.25 * rock.at(a, y)), -1, 1)); return ring(a, y, rock.at(a, y))[2] + 0.16; };
  for (const [a0, y0, half, out, much] of [[0, rim(0) + 0.16, 1.75, 1.9, 1], [0.150, rim(0.150) + 0.05, 0.34, 0.7, .60], [-0.315, 11.5, 0.46, 0.9, .74], [0.415, 9.4, 0.38, 0.8, .68], ...lite ? [] : [[0.012, rim(0) + 0.12, 1.25, 1.15, .82]]]) {
    await rest(); const b = WP.length / 3, x0 = ring(a0, y0, rock.at(a0, y0))[0], dy = (y0 + 8.35) / NY, Z = Array.from({ length: NX + 1 }, (_, i) => { const e = i / NX * 2 - 1, q = []; let z = 0, vz = out * (0.85 + 0.5 * gn(e * 2.3 + 5, a0 * 9 + y0)), vy = 1.1, run = 0, hit = 0;
      for (let j = 0; j <= NY; j++) { const t = j / NY, y = y0 - 0.14 * e * e - j * dy, x = x0 + e * half * (1 + 0.55 * t) + 0.5 * gn(y * 0.22, a0 * 7 + 2) * t, w = front(x, y); if (!j) z = w + 0.1; else { const dt = dy / vy; run += dt; z += vz * dt; vy += 9.8 * dt; hit *= Math.exp(-2.4 * dt); if (z < w) { z = w; if (vy > 3) hit = Math.min(1, hit + 0.3 + 0.06 * vy); vy = Math.max(1.5, vy * 0.5); vz = out * 0.7; } } q.push([x, y, z, e, run, j * dy, hit, w]); } return q; });
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { const c = Z[i][j], l = Z[Math.max(0, i - 1)][j], m = Z[Math.min(NX, i + 1)][j]; WP.push(c[0], c[1], Math.max(c[7], (l[2] + 2 * c[2] + m[2]) / 4)); WU.push(c[3], (l[4] + 2 * c[4] + m[4]) / 4, c[5], (l[6] + 2 * c[6] + m[6]) / 4); WK.push(much); if (i < NX && j < NY) { const k = b + j * (NX + 1) + i; WI.push(k, k + 1, k + NX + 1, k + 1, k + NX + 2, k + NX + 1); } }
  }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(WP, 3)); wg.setAttribute('aU', new THREE.Float32BufferAttribute(WU, 4)); wg.setAttribute('aK', new THREE.Float32BufferAttribute(WK, 1)); wg.setIndex(WI); await rest();
  group.add(mesh(wg, mat('waterfall', `in vec3 position; in vec4 aU; in float aK; out vec3 vP; out vec4 vU; out float vK; void main(){ vP = position; vP.x += .05 * sin(uT * 1.1 + position.y * .5 + aK * 9.) * min(aU.z * .2, 1.); vU = aU; vK = aK; gl_Position = projectionMatrix * (viewMatrix * vec4(vP, 1.)); }`,
    `in vec3 vP; in vec4 vU; in float vK; uniform sampler2D uW; ${SHADE}
    /* down: the time a drop has been falling, so everything grows longer on its way. Two veils run over each other and tear */
    void main(){ float x = vP.x + vK * 3.; vec2 p = vec2(x * .17, vU.y * .80 - uT * .30), q = vec2(x * .37 + .4, vU.y * 1.25 - uT * .44); vec4 a = texture(uW, p), b = texture(uW, q); float far = ss(0., 20., vU.z), m = a.w * .74 + b.w * .46 + .26 * vU.w, e = 1. - ss(.36, 1., abs(vU.x) + .95 * (.42 - a.w)), d = ss(.22 + .20 * far, .74 + .24 * far, m) * e * ss(.0, .18, vU.z) * vK;
      vec2 g = (a.xy + b.xy - 1.) * 1.6; float li = sat(.62 + .9 * g.x - .5 * g.y + .5 * (m - .5)); vec3 c = mix(vec3(.13, .26, .19), vec3(.92, 1.08, .88), li * li) * (.70 + .60 * ss(24., 5., vU.z)); d = sat(d * (.74 + .5 * m)); c = veil(c * 1.12, vP, .30); o = vec4(c * d, d); }`, { uniforms: { ...un, uW }, blend: 'over', side: THREE.DoubleSide }), 12));
  const puffs = 42, PA = new Float32Array(puffs * 4), PB = new Float32Array(puffs); for (let i = 0; i < puffs; i++) { const near = i < 26; PA.set([(R() - 0.5) * (near ? 9 : 22), -7.6 + R() * (near ? 4.5 : 3), near ? -(306 + R() * 6.5) : -(284 + R() * 22), near ? 3 + R() * 4 : 4 + R() * 5], i * 4); PB[i] = R(); }
  await rest();
  group.add(mesh(copies(grid(1, 1), lite ? 28 : puffs, { aP: [PA, 4], aK: [PB, 1] }), mat('spray', `in vec3 position; in vec4 aP; in float aK; out vec2 vU; out vec3 vP; out float vK; void main(){ vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); vec2 q = position.xy * 2. - 1.; float br = 1. + .12 * sin(uT * .5 + aK * 20.); vec3 c = aP.xyz + vec3(sin(uT * .21 + aK * 40.) * .8, sin(uT * .33 + aK * 9.) * .4 + .3, 0.); vec4 st = stirAt(projectionMatrix * (viewMatrix * vec4(c, 1.))); c.xy += st.xy * 2.2; vP = c + (r * q.x * 1.3 + up * q.y * .8) * aP.w * br; vU = q; vK = aK; gl_Position = projectionMatrix * (viewMatrix * vec4(vP, 1.)); }`,
    `in vec2 vU; in vec3 vP; in float vK; ${SHADE} void main(){ float r = dot(vU, vU); if (r > 1.) discard; float n = texture(uN3, vec3(vU * .28 + vK * 3., uT * .035 + vK)).r + .6 * texture(uN3, vec3(vU * .8 + vK, uT * .06)).g - .12; float near = ss(1., 6., distance(uEye, vP)); float a = (1. - r) * (1. - r) * ss(.42, 1.05, n) * mix(.12, .34, ss(-304., -309., vP.z)) * near; vec3 d = normalize(vP - uEye); vec3 c = mistC(d) * .8 + vec3(.42, .62, .50) * .62; o = vec4(c * a, a); }`, { uniforms: un, blend: 'over' }), 14));

  await rest();
  /* blue butterflies over the way and over the pool: slow deep beats, the body bobs against them, and none flies into the lens */
  const fly = [[-1.7, .1, 268.5, .105, .13], [1.5, .5, 271.5, .10, .47], [1.9, -.5, 279, .11, .71], [-2.4, .9, 287, .12, .29], [2.6, -2.4, 296, .12, .88]];
  group.add(mesh(copies(butterfly(), fly.length, { aP: [new Float32Array(fly.flatMap(([x, y, d, s]) => [pathX(-d) + x, pathY(-Math.min(d, 282)) + y, -d, s])), 4], aQ: [new Float32Array(fly.map((q) => q[4])), 1] }), mat('butterflies', `in vec3 position, tag; in vec4 aP; in float aQ; out vec3 vP, vN, vT; ${SWAYF}
    void main(){ float w = uT * .55 + aQ * 6.3, beat = uT * (13. + 4. * fract(aQ * 7.)) + aQ * 40., a = .30 + .85 * sin(beat) * (.6 + .4 * sin(uT * .9 + aQ * 9.)); vec3 c = aP.xyz + vec3(.8 * sin(w) + .3 * sin(w * 2.3), .35 * sin(w * 1.7 + aQ) - .04 * sin(beat), .9 * cos(w * .8 + aQ)) + sway(aP.xyz, 2.5, aQ), d = normalize(vec3(.8 * cos(w) + .69 * cos(w * 2.3), .25, -.72 * sin(w * .8 + aQ))), r = normalize(cross(d, vec3(0., 1., 0.)));
      vec3 to = c - uEye; float ax = dot(to, uFwd); vec3 off = to - uFwd * ax; c += normalize(off + 1e-4) * max(.75 - length(off), 0.) * ss(2.4, .6, abs(ax)); mat3 m = mat3(r, cross(r, d), -d); vec3 p = position, n = vec3(0., 1., 0.); if (tag.z != 0.) { p = vec3(p.x * cos(a), abs(p.x) * sin(a), p.z); n = vec3(-tag.z * sin(a), cos(a), 0.); } vP = c + m * p * aP.w; vN = m * n; vT = tag; gl_Position = projectionMatrix * (viewMatrix * vec4(vP, 1.)); }`,
    `in vec3 vP, vN, vT; ${SHADE} void main(){ vec3 V = normalize(uEye - vP), N = normalize(vN), L = lampG(); bool top = dot(N, V) > 0.; if (!top) N = -N; float r = vT.x, u = vT.y, rib = ss(.10, .03, abs(fract(u * 9. + .25) - .5) * r) * ss(.1, .4, r), edge = ss(.70, .84, r + .05 * cos(u * 56.)), dot_ = ss(.034, .020, length(vec2(r - .92, (fract(u * 13.) - .5) * .11))), sh = .35 + dapple(vP); vec3 a = vec3(.020, .016, .012), c = vec3(0.);
      if (vT.z != 0. && top) { float g = pow(max(dot(N, normalize(L + V)), 0.), 3.); a = mix(mix(vec3(.004, .055, .30), vec3(.05, .50, 1.00), .25 + .75 * g) * (1. - .6 * rib), vec3(.010, .011, .016), edge); c = a * (.20 + .55 * g * sh); a = mix(a, vec3(.7, .8, .8), dot_); }
      if (vT.z != 0. && !top) { float e = length(vec2(r - .60, (fract(u * 6.) - .5) * .8)); a = mix(vec3(.13, .085, .045), vec3(.30, .25, .15), rib + edge * .5); a = mix(a, mix(vec3(.35, .27, .08), vec3(.015), ss(.115, .085, e)), ss(.15, .125, e)); }
      c += a * (skyG(N) * 1.5 + sunG() * abs(dot(N, L)) * sh * .5); o = vec4(veil(c, vP, .8), 1.); }`, { uniforms: un, side: THREE.DoubleSide }), 5));
  await rest();
  /* the pool: a clear skin over the sea of the next place, which is already there underneath */
  const pool = mat('pool', `in vec3 position; out vec3 vP; void main(){ vec2 q = position.xy * 2. - 1.; vP = vec3(q.x * 21., -8., -303. + q.y * 19.); gl_Position = projectionMatrix * (viewMatrix * vec4(vP, 1.)); }`,
    `in vec3 vP; ${SHADE}${HAND}
    float wave(vec2 p){ float r = length(p - vec2(0., -311.8)); return tn(p * .75 + vec2(uT * .09, uT * .07)).x * .42 + tn(p * 1.9 - vec2(uT * .15, uT * .06)).y * .22 + tn(p * 5.2 + vec2(0., uT * .28)).x * .07 + (sin(r * 3.4 - uT * 4.6 + tn(p * .5).x * 2.) * .5 + .5) * .16 * exp(-r * .11); }
    /* drops that fall from the leaves, each with its rings */
    vec2 drip(vec2 p){ vec2 i = floor(p), h = h22(i + 3.7), q = p - i - .28 - .44 * h; float t = fract(uT * .24 + h.x * 7. + h.y), l = length(q) + 1e-3, x = l - t * .30; return q / l * cos(x * 95.) * exp(-x * x * 900.) * (1. - t) * (1. - t) * ss(0., .05, t) * step(.35, h.y); }
    void main(){ vec2 p = vP.xz; vec4 st = stirAt(uVP * vec4(vP, 1.)); p += st.xy * .6; float r = length(p - vec2(0., -311.8)), e = .06, h = wave(p); vec3 n = normalize(vec3(-(wave(p + vec2(e, 0.)) - h) / e * .20 - st.z * .06, 1., -(wave(p + vec2(0., e)) - h) / e * .20 - st.w * .06)); vec2 rg = vec2(0.); if (uTouch > 0.) { rg = rings(vP.xz); n = normalize(n - vec3(rg.x, 0., rg.y) * .10); }
      ${lite ? '' : 'vec2 dr = drip(p * .62) + drip(p * .43 + 7.3); n = normalize(n - vec3(dr.x, 0., dr.y) * .20);'}
      vec3 V = normalize(uEye - vP), Q = reflect(-V, n); Q.y = abs(Q.y) + .02; float F = .025 + .975 * pow(1. - sat(dot(n, V)), 5.);
      /* what stands around the pool, found by following the mirrored look to the ring of rock */
      vec2 o2 = vP.xz - vec2(0., -302.), dd = Q.xz; float A = dot(dd, dd) + 1e-5, B = dot(o2, dd), t = (-B + sqrt(max(B * B - A * (dot(o2, o2) - 200.), 0.))) / A; vec3 hit = vP + Q * t; float az = atan(hit.x, -(hit.z + 302.));
      vec3 rock = mix(vec3(.010, .026, .014), vec3(.050, .105, .035), ss(-.2, .5, tn(vec2(az * 9., hit.y * .4)).x + .4 * tn(vec2(az * 30., hit.y * 1.3)).y)); vec3 ref = mix(rock, mistC(Q) * 1.15, ss(9., 17., hit.y + 3. * tn(vec2(az * 4., 1.)).x)); float fx = vP.x + Q.x * (-313.6 - vP.z) / min(Q.z, -.05); ref += vec3(.80, 1.02, .82) * ss(2.9, .7, abs(fx + 1.2 * n.x)) * step(Q.z, 0.) * ss(18., 13., hit.y) * .85;
      /* foam: thick where the water strikes, further out a torn lace that drifts away and thins */
      vec2 f0 = p * 1.15 + vec2(uT * .03, uT * .16) + .35 * tn(p * .9 - uT * .05).xy; float lace = tn(f0).b + .55 * tn(f0 * 2.7 + 3.).b + .30 * tn(f0 * 6.1).b, foam = ss(.86, 1.40, lace * .62 + exp(-r * .30) * 1.9 + .35 * tn(p * .32 + vec2(uT * .02, uT * .06)).x + .16 * exp(-r * .05)) * exp(-r * .055);
      float deep = dapple(vP + n * .8); vec3 c = ref * F * 1.15 + vec3(.010, .13, .12) * ss(-.15, .5, h) * .22 + vec3(.035, .16, .060) * deep * (.5 + 1.2 * ss(-.1, .4, h)) + vec3(1.5, 1.9, 1.3) * pow(max(dot(reflect(-V, ${lite ? 'n' : 'normalize(n + .16 * vec3(tn(p * 7. + uT * .11).x, 0., tn(p * 7. - uT * .13).y))'}), uBeam), 0.), 420.) * deep * .55; float a = sat(F + .05 + .10 * deep); vec3 fc = vec3(.62, .86, .72) * (.40 + .75 * tn(p * 3.1 - vec2(0., uT * .3)).b + .35 * lace * .5); c = mix(c, fc, sat(foam)); a = mix(a, 1., sat(foam)); float ri = clamp(dot(rg, vec2(.34, -.94)), -1.2, 1.2); c += vec3(.30, .52, .42) * max(ri, 0.) * .55; a = sat(a + max(-ri, 0.) * .5); o = veilA(vec4(c, a), vP, .8); }`, { uniforms: un, side: THREE.DoubleSide, blend: 'over' });
  await rest();
  const skin = mesh(grid(1, 1), pool, 11); group.add(skin);

  /* seen from outside it fills the hole in the leaves; inside it is all there is */
  /* from the field the green air shows only through the opening in the wall of leaves, the same one that veil() knows */
  const back = sky('forest air', `${MIST} void main(){ vec3 d = normalize(vDir); vec2 q = uEye.xy + d.xy / max(-d.z, .05) * max(uEye.z + 260.5, .5) - vec2(${pathX(-259).toFixed(2)}, 3.6); float a = max(uIn, ss(4.4, 2.7, length(q))); if (a <= 0.) discard; float n = texture(uN3, d * 1.3 + vec3(uT * .004, 0., 0.)).r; o = vec4(mistC(d) * (.72 + .55 * n) * a, a); }`, GREEN, -99, 'over');
  return { group, edge, sky: back, skin };
}
