/*
 * Stone and sand from a hand's breadth away: every sheet of the rock, every grain. Both are drawn once by the graphics card
 * (relief in kit.js) and shared by the canyon, its floor and the dunes.
 */
import { THREE } from '../../engine/three.js';
import { rng } from '../../engine/math.js';
import { relief, u, PLAIN } from './kit.js';

/* sandstone. Across the sheets runs y, along them x. Between two sheets a harder one stands out as a thin rib, and the
   softer rock in between is hollowed out by water and sand. No grain in here: this drawing is stretched along the sheets */
const STONE = `
float ribs(vec2 p, float n, float s, out float tone){
  float y = p.y * n + 1.5 * rn(p, vec2(3., max(floor(n * .3), 1.)), s) + .40 * rn(p, vec2(8., max(floor(n * .7), 1.)), s + 1.), i = floor(y), f = y - i, i0 = mod(i, n), i1 = mod(i + 1., n), a = h11(i0 * 1.37 + s * 7.1), b = h11(i1 * 1.37 + s * 7.1);
  a *= a * sat(.62 + 1.5 * rn(vec2(p.x, (i0 + .5) / n), vec2(5., n), s + 2.)); b *= b * sat(.62 + 1.5 * rn(vec2(p.x, (i1 + .5) / n), vec2(5., n), s + 2.));
  tone = mix(h11(i0 * 2.71 + s * 3.3), h11(i1 * 2.71 + s * 3.3), ss(.70, 1., f)); return a * exp(-f * 4.2) + b * exp(-(1. - f) * 6.5); }
vec4 skin(vec2 p){
  float a, b, c, d; float h = .60 * ribs(p, 8., 1., a) + .42 * ribs(p, 21., 2., b) + .24 * ribs(p, 53., 3., c) + .11 * ribs(p, 127., 4., d);
  float worn = ss(.0, .32, rn(p, vec2(6., 11.), 5.)); h *= 1. - .55 * worn; h += .12 * rf(p, vec2(7., 9.), 3, 8.);                    // some places are polished smooth
  return vec4(h, .38 * a + .32 * b + .20 * c + .10 * d, worn, 0.); }`;

/* sand: grains of many sizes, a few of them dark, now and then a small stone */
const SAND = `
vec4 skin(vec2 p){
  vec4 a = rc(p, vec2(240.), 1.), b = rc(p, vec2(130.), 2.), c = rc(p, vec2(21.), 3.); float big = step(.72, b.z) * ss(.46, .10, b.x), stone = step(.93, c.z) * ss(.14 + .12 * c.w, .05 + .05 * c.w, c.x);
  float h = .040 * (1. - a.x * a.x * 1.6) * (.5 + .5 * a.z) + .055 * big + .10 * stone + .20 * rf(p, vec2(6.), 5, 4.);
  float tone = mix(mix(.30 + .5 * a.w, .15 + .8 * b.w, big), .10 + .5 * c.w, stone);
  return vec4(h, tone, stone, 0.); }`;

/* wind ripples. The crests run along x, twelve of them on one square. In seven places one more squeezes in between two
   others, runs along with them and ends again: that is where ripples fork */
const RIPPLES = `
vec4 skin(vec2 p){
  float f = p.y * 12. + .85 * rn(p, vec2(2., 2.), 1.) + .34 * rn(p, vec2(3., 5.), 2.) + .13 * rn(p, vec2(9., 12.), 3.);
  for (int i = 0; i < 7; i++) { vec4 h = vec4(h22(vec2(i, 3.)), h22(vec2(i, 11.))); vec2 d = p - vec2(h.x, (float(i) + h.y * .7) / 7.); d -= floor(d + .5); float l = .10 + .22 * h.z; f += (h.w > .5 ? 1. : -1.) * (atan(d.y, d.x + l) - atan(d.y, d.x - l)) / 6.2831853 * ss(.5, .22, abs(d.y)) * ss(.5, .40, abs(d.x)); }
  float x = fract(f), c = x < .64 ? x / .64 : (1. - x) / .36, w = sat(.74 + .75 * rn(p, vec2(5., 6.), 14.)); c = mix(c, c * c * (3. - 2. * c), .85); return vec4(c * w * .5 + .010 * rf(p, vec2(40.), 3, 21.), c * w, w, 0.); }`;

/* a leaf: x across it with the middle rib at one half, y from the stem to the tip. Side ribs leave the middle one left and
   right in turn, bend towards the tip and fork; a fine net lies between them, and the skin bulges in every mesh of it */
const LEAF = `
vec4 skin(vec2 p){
  float s = p.x * 2. - 1., a = abs(s), side = s > 0. ? .5 : 0.; vec2 w = vec2(rn(p, vec2(4.), 1.), rn(p, vec2(5.), 2.));
  float t = (p.y - .02 - a * .26 + a * a * .06 + w.y * .05 * a) * 8. + side, i = floor(t), f = abs(t - i - .5) * 2., wide = mix(.17, .045, a);
  float rib = ss(.050 * (1.15 - p.y), .012, a), v1 = ss(wide, wide * .25, f) * ss(1.02, .80, a), sub = abs(fract(a * 6.5 + (f - .5) * 1.5 + w.x * .5) - .5) * 2., v2 = ss(.80, .96, sub) * ss(.10, .30, f) * .62;
  vec4 c = rc(p + w * .01, vec2(30., 34.), 4.), c2 = rc(p, vec2(75., 84.), 5.); float mesh = ss(.13, .02, c.y - c.x), fine = ss(.16, .03, c2.y - c2.x), vein = max(max(rib, v1), max(v2 * .8, max(mesh * .26, fine * .10)));
  float h = .52 * sqrt(sat(f * 1.25)) + .055 * ss(.0, .30, c.y - c.x) + .016 * ss(.0, .3, c2.y - c2.x) - .30 * v1 - .34 * rib - .08 * v2 + .12 * rf(p, vec2(5.), 3, 8.);
  return vec4(h, vein, 0., 0.); }`;

/* a field: clods of earth in every size with cracks between them, dry and pale on top, and bits of straw */
const SOIL = `
float straw(vec2 p, vec2 n, float s){ vec2 q = p * n, i = floor(q); float b = 0.; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 o1 = i + vec2(x, y), h = rh(o1, n, s), k = rh(o1, n, s + 3.); if (k.x > .55) continue; vec2 d = rot(k.y * 6.2832) * (q - o1 - h); d.y += .25 * d.x * d.x * (h.x - .5); b = max(b, ss(.050, .022, abs(d.y)) * ss(.62, .55, abs(d.x)) * (.6 + .4 * h.y)); } return b; }
float clod(vec2 p, vec2 n, float s, out float t){ vec4 c = rc(p + .010 * vec2(rn(p, vec2(24.), s), rn(p, vec2(24.), s + 1.)), n, s); t = c.w; return sqrt(sat(1. - c.x * c.x * (1.7 + 2.2 * c.z))) * (.35 + .65 * c.z) * ss(.0, .16, c.y - c.x); }
vec4 skin(vec2 p){
  float t1, t2, t3; float a = clod(p, vec2(7.), 1., t1), b = clod(p, vec2(19.), 3., t2), c = clod(p, vec2(47.), 6., t3), s = max(straw(p, vec2(9.), 30.), straw(p, vec2(15.), 40.));
  float h = .30 * a * ss(-.05, .25, rn(p, vec2(4.), 9.)) + .30 * b + .16 * c + .10 * rf(p, vec2(6.), 5, 12.) + .05 * rf(p, vec2(90.), 3, 15.); h = mix(h, .62, s * .7);
  return vec4(h, sat(.14 + .75 * h + .16 * (t2 - .5) + .12 * (t3 - .5) + .10 * rn(p, vec2(230.), 17.)), s, 0.); }`;

/* planed wood, along the grain runs x: fibres, pores that lie in it as short dark dashes, and the scratches of the years */
const WOOD = `
float dash(vec2 p, vec2 n, float s, float much){ vec2 q = p * n; float r = floor(q.y); q.x += h11(mod(r, n.y) * 1.31 + s) * n.x; vec2 i = vec2(floor(q.x), r), f = q - i, h = rh(i, n, s), k = rh(i, n, s + 5.); float l = .30 + .65 * h.y; return step(h.x, much) * ss(0., .10, f.x) * ss(l, l - .14, f.x) * ss(.46, .16, abs(f.y - .5 - .2 * (k.x - .5))) * (.45 + .55 * k.y); }
vec4 skin(vec2 p){
  float fib = rn(p, vec2(5., 150.), 1.) + .6 * rn(p, vec2(11., 330.), 2.), pore = max(dash(p, vec2(38., 120.), 4., .40), .75 * dash(p, vec2(64., 250.), 9., .45)), wave = rf(p, vec2(3., 8.), 3, 5.), scr = 0.;
  for (int i = 0; i < 12; i++) { vec4 h = vec4(h22(vec2(i, 31.)), h22(vec2(i, 47.))); vec2 d = p - h.xy; d -= floor(d + .5); d = rot((h.z - .5) * 2.2) * d; d.y += (h.w - .5) * .8 * d.x * d.x; float l = .06 + .30 * h.w * h.w; scr = max(scr, ss(.0017, .0005, abs(d.y)) * ss(l, l * .5, abs(d.x)) * (.35 + .65 * h.y)); }
  return vec4(.24 * fib - .50 * pore - .55 * scr + .30 * wave, sat(.52 + .30 * fib + .30 * wave - .42 * pore + .40 * scr), 0., 0.); }`;

/* snow from near by: soft lumps, and crystals that each lie a little differently */
const SNOW = `
vec4 skin(vec2 p){ vec4 a = rc(p, vec2(150.), 1.), b = rc(p, vec2(58.), 2.); float lump = ss(.52, .05, b.x) * step(.60, b.z); return vec4(.34 * rf(p, vec2(4.), 4, 3.) + .045 * (1. - a.x) * (.4 + .6 * a.z) + .055 * lump + .05 * rf(p, vec2(34.), 3, 9.), a.w, 0., 0.); }`;

/** A broken stone about one metre across: a ball that got flat faces where pieces came off, their edges worn round. */
export function boulder(seed, detail = 3) {
  const R = rng(seed), base = new THREE.IcosahedronGeometry(1, detail), P = base.attributes.position, v = new THREE.Vector3(), at = new Map(), pos = [], idx = [];
  const cuts = Array.from({ length: 13 }, () => { const n = new THREE.Vector3(R() * 2 - 1, R() * 1.6 - 0.8, R() * 2 - 1).normalize(); return [n, 0.50 + 0.36 * R()]; }), flat = 0.62 + 0.3 * R(), long = 0.75 + 0.5 * R();
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const k = v.toArray().map((x) => Math.round(x * 1e4)).join(); if (!at.has(k)) { at.set(k, pos.length / 3); for (const [n, h] of cuts) { const over = v.dot(n) - h; if (over > 0) v.addScaledVector(n, -over * 0.94); } pos.push(v.x * 0.62 * long, v.y * 0.62 * flat, v.z * 0.62); } idx.push(at.get(k)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); g.computeVertexNormals(); base.dispose(); return g;
}

/** Every skin is made once, whoever asks for it first. */
const made = {}; export const once = (name, make) => (made[name] ||= make());
/** Uniforms for n skins that are still being made. A place can be built with them at once; it is not opened before they are there. */
export const later = (skins, n = 1) => { const l = Array.from({ length: n }, () => u(PLAIN)); skins.then((t) => [t].flat().forEach((x, i) => { l[i].value = x; })); return l; };
export const stoneSkin = (r, lite) => relief(r, 'sandstone', STONE, { size: lite ? 512 : 1024, steep: .030, hollow: 4, deep: 2.2 });
export const sandSkin = (r, lite) => once('sand', () => relief(r, 'sand', SAND, { size: lite ? 512 : 1024, steep: .10, hollow: 3, deep: 3.2 }));
export const rippleSkin = (r, lite) => once('ripples', () => relief(r, 'wind ripples', RIPPLES, { size: lite ? 512 : 1024, steep: .055, hollow: 4, deep: 1 }));
export const leafSkin = (r, lite) => once('leaf', () => relief(r, 'leaf', LEAF, { size: lite ? 512 : 1024, steep: .060, hollow: 4, deep: 1.8 }));
export const woodSkin = (r, lite) => once('wood', () => relief(r, 'wood', WOOD, { size: lite ? 512 : 1024, steep: .055, hollow: 3, deep: 1.6 }));
export const snowSkin = (r, lite) => once('snow', () => relief(r, 'snow', SNOW, { size: lite ? 512 : 1024, steep: .075, hollow: 3, deep: 3 }));
export const soilSkin = (r, lite) => once('soil', () => relief(r, 'soil', SOIL, { size: lite ? 512 : 1024, steep: .060, hollow: 3, deep: 2.6 }));
