/*
 * Place 5, blue. Under the pool lies the sea: a lane between two walls of kelp, a crowded reef on both sides, and a thousand
 * silver fish that open a tunnel around whoever comes through. Red light does not get far under water, so the reef is blue
 * from afar and shows its real colours only close by and in the light of the white ray.
 * Everything on the reef is grown from a few rules and drawn by one shader with different skins.
 */
import { THREE } from '../../engine/three.js';
import { TAU, lerp, noise, rng, smooth as ss } from '../../engine/math.js';
import { u, V4, Pass, mat, mesh, copies, grid, Shape, sky, turns, relief, target } from './kit.js';
import { bedY, bedN } from './land.js';
import { pathX, WATER } from './path.js';
import { sandSkin, rippleSkin, once, later } from './skins.js';
const rest = turns(6);

export const SEA = { uNight: u(0) };
const H2O = WATER.toFixed(1), FROM = 297, REACH = 50, WIDE = 22;      // the reef lies between 297 and 347 metres, 11 metres to either side


/* ---------------------------------------------------------------- light under water */
const SUNW = 'const vec3 SUNW = vec3(-.1204, .9029, -.4127);';
export const DEEP = `${SUNW}
uniform float uNight;
/* the signs of the city shine down into the water */
vec3 neon(vec3 d){ if (uNight < .01 || d.z > -.05) return vec3(0.); vec2 k = d.xy / -d.z; vec3 s = vec3(0.); for (int i = 0; i < 7; i++) { float q = float(i), x0 = (q - 3.) * .34 + .24 * (h11(q + 2.) - .5); x0 += (x0 < 0. ? -1. : 1.) * .14; float w = .035 + .07 * h11(q + 7.); float g = exp(-pow((k.x - x0 + k.y * x0 * .18) / w, 2.)) * ss(-1.3 * (.45 + .55 * h11(q + 11.)), .30, k.y) * (.72 + .28 * sin(uT * (.8 + q * .23) + q * 4.)); vec3 c = i % 3 == 0 ? vec3(.05, .42, .95) : i % 3 == 1 ? vec3(.62, .13, .85) : vec3(.95, .42, .13); s += c * g; } return s * .30; }
vec3 seaC(vec3 d){ float up = d.y, g = max(dot(d, normalize(vec3(0., .10, -1.))), 0.);
  vec3 c = mix(vec3(.0006, .006, .030), vec3(.004, .070, .215), ss(-.75, .12, up)); c = mix(c, vec3(.035, .36, .62), ss(.05, .95, up)); c += vec3(.03, .34, .60) * pow(g, 5.) * .55 + vec3(.20, .80, 1.) * pow(g, 34.) * .40; c += vec3(.35, .95, 1.1) * pow(max(dot(d, SUNW), 0.), 9.) * .8;
  vec3 n = mix(vec3(.0010, .0014, .012), vec3(.016, .014, .080), ss(-.7, .5, up)) + vec3(.07, .08, .46) * pow(g, 6.) * .7 + neon(d); return mix(c, n, uNight); }
/* what the water takes away and what it adds on the way to the eye */
vec3 sea(vec3 c, vec3 p, float k){ if (uEye.y > ${H2O} && uEye.z > -318. && mix(uEye.z, p.z, sat((uEye.y - (${H2O})) / max(uEye.y - p.y, .01))) < -320.) discard; vec3 w = p - uEye; float d = length(w); vec3 dir = w / d; if (uEye.y > ${H2O}) d *= sat((${H2O} - p.y) / max(uEye.y - p.y, .01)); vec3 abs3 = exp(-d * k * vec3(.24, .062, .040)); return c * abs3 + seaC(dir) * (1. - exp(-pow(d * .050 * k, 1.2))); }
vec3 ambW(vec3 n){ return mix(vec3(.004, .035, .085), vec3(.03, .26, .46), ss(-.8, 1., n.y)) * (1. - .85 * uNight); }`;

/* Sunlight that came through the waves. uNet is the net of light, drawn afresh for every picture. uFrom and uOver say how high
   the reef reaches: seen from where the sun stands, which gives shadows, and from straight above, which darkens the nooks */
const CHART = `
uniform sampler2D uFrom, uOver; uniform float uPass;
vec2 chart(vec2 q){ return vec2(q.x / ${WIDE}. + .5, (-${FROM}. - q.y) / ${REACH}.); }
vec2 down(vec3 p){ return p.xz - SUNW.xz / SUNW.y * (p.y + 15.); }`;
const LIGHT = `${DEEP}${CHART}
uniform sampler2D uNet;
float net(vec2 q){ return texture(uNet, q * .19).x * .58 + texture(uNet, mat2(.79, .61, -.61, .79) * q * .31 + .37).x * .42; }
vec3 sunW(vec3 p, vec3 n){ float dep = max(${H2O} - p.y, 0.), e = max(dot(n, SUNW), 0.); return vec3(.55, 1.35, 1.6) * exp(-dep * vec3(.20, .055, .030)) * (.27 + .92 * mix(.7, net(down(p)), ss(.10, .60, e))) * e * (1. - uNight); }
float lit(vec3 p){ vec2 c = chart(down(p)); return 1. - .77 * ss(.04, .40, textureLod(uFrom, c, 1.).x - p.y) * step(abs(c.y - .5), .497); }
float open(vec3 p){ vec2 c = chart(p.xz); return .28 + .72 * exp(-max(.5 * (textureLod(uOver, c, 3.).x + textureLod(uOver, c, 5.).x) - p.y - .08, 0.) * 1.3 * step(abs(c.y - .5), .49)); }
/* a finer surface than the shape has: q runs over the skin, g is its slope there */
vec3 bump(vec3 n, vec3 p, vec2 q, vec2 g){ vec3 x = dFdx(p), y = dFdy(p), a = cross(y, n), b = cross(n, x); vec2 s = dFdx(q), t = dFdy(q); vec3 T = a * s.x + b * t.x, B = a * s.y + b * t.y; return normalize(n - (T * g.x + B * g.y) * inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20))); }`;

/** The net of light. Fourteen waves run over the water, each bends a sheet of light a little, and where the sheet folds over
 *  itself it is bright. One square that repeats without a seam. */
async function netOfLight(r, lite) {
  const R = rng(77), N = lite ? 256 : 512, n = lite ? 128 : 250, wrap = { format: THREE.RedFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }, raw = target(N, N, wrap), to = target(N, N, { ...wrap, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
  const calm = new Pass('net of light, calmer', `uniform sampler2D uNet; void main(){ vec2 e = vec2(2.2, .8) * ${(N / 512).toFixed(1)} / ${N}.; o = (texture(uNet, v + e) + texture(uNet, v - e) + texture(uNet, v + vec2(-e.y, e.x)) + texture(uNet, v + vec2(e.y, -e.x))) * .25; }`, { uNet: u(raw.texture) });
  const waves = Array.from({ length: 14 }, (_, i) => { const k = 2.3 + 6.5 * i / 13, a = i * 2.4 + R(), x = Math.round(Math.cos(a) * k), y = Math.round(Math.sin(a) * k), l = Math.hypot(x, y); return V4(x, y, R() * TAU, 0.095 / l ** 2.45); }), scene = new THREE.Scene(), eye = new THREE.Camera(); scene.matrixWorldAutoUpdate = false;
  scene.add(mesh(grid(n, n), mat('net of light', `in vec3 position; uniform vec4 uW[14]; out float vA; void main(){ vec2 p = position.xy * 1.2 - .1, g = vec2(0.); float a = 1., b = 1., c = 0.; for (int i = 0; i < 14; i++) { vec4 w = uW[i]; float f = 6.2831853 * dot(w.xy, p) + w.z + uT * .62 * sqrt(length(w.xy)), k = -6.2831853 * w.w * sin(f); g += w.xy * w.w * cos(f); a += w.x * w.x * k; b += w.y * w.y * k; c += w.x * w.y * k; } vA = a * b - c * c; gl_Position = vec4((p + g) * 2. - 1., 0., 1.); }`,
    `in float vA; void main(){ o = vec4(1. / (abs(vA) + .13)); }`, { uniforms: { uW: u(waves) }, blend: 'add', side: THREE.DoubleSide, depthTest: false })));
  r.setRenderTarget(raw); const done = r.compileAsync(scene, eye); r.setRenderTarget(null); await Promise.all([done, calm.cook(r, to)]);
  return { map: to.texture, draw() { const was = r.getRenderTarget(); r.setRenderTarget(raw); r.clear(true, false, false); r.render(scene, eye); calm.to(r, to); r.setRenderTarget(was); } };
}

/* ---------------------------------------------------------------- skins, seen from a hand's breadth away */
/* reef rock: old stone under knobs and crusts that grew over each other, bored through by shells. Free number: which crust lies here */
const ROCK = `
float knobs(vec2 p, vec2 n, float s){ vec4 c = rc(p, n, s); return sqrt(sat(1. - c.x * c.x * 3.4) + .02) * (.35 + .65 * c.z) * ss(.0, .12, c.y - c.x); }
vec4 skin(vec2 p){
  vec2 w = p + .030 * vec2(rn(p, vec2(5.), 1.), rn(p, vec2(5.), 2.)) + .010 * vec2(rn(p, vec2(17.), 3.), rn(p, vec2(17.), 4.));
  float where = ss(-.25, .25, rf(p, vec2(3.), 2, 21.)), fold = 1. - abs(rf(w, vec2(4.), 5, 14.)) * 2.2, crack = 1. - ss(.0, .035, abs(rf(w, vec2(3.), 2, 11.))); vec4 c = rc(w, vec2(15.), 7.); float hole = step(.80, c.z) * ss(.42, .18, c.x);
  float h = 1.0 * fold + .50 * knobs(w, vec2(8.), 6.) * where + .30 * knobs(w, vec2(21.), 9.) * (.15 + .85 * where) + .13 * knobs(p, vec2(52.), 12.) * (1.1 - .8 * where) - .42 * hole - .20 * crack;
  return vec4(h, sat(.5 + 1.25 * rf(w, vec2(3.), 4, 17.) + .10 * rn(p, vec2(37.), 18.)), hole, 0.); }`;

/* a brain coral: walls that wind and hardly ever cross, as wide as the valleys between them, with a fine groove along the crest */
const BRAIN = `
vec4 skin(vec2 p){
  vec2 n = vec2(8.), q = p * n, i = floor(q), s = vec2(0.);
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) for (int k = 0; k < 4; k++) { vec2 g = i + vec2(x, y), h = rh(g, n, 3. + 7. * float(k)), d = q - g - h; float a = 6.2831853 * (1.5 * rn((g + h) / n, vec2(3.), 1.) + .16 * (rh(g, n, 5. + 7. * float(k)).x - .5)); vec2 e = vec2(cos(a), sin(a)); float f = 9.7389 * (dot(d, e) + dot(mod(g, n) + h, e)); s += exp(-dot(d, d) * 2.6) * vec2(cos(f), sin(f)); }
  float f = .5 + .5 * s.x / (length(s) + 1e-4), wall = ss(.18, .80, f), crest = ss(.90, 1., f); vec4 c = rc(p, vec2(96.), 7.);
  return vec4(.62 * wall - .10 * crest + .05 * (1. - c.x) + .10 * rf(p, vec2(4.), 3, 9.), sat(wall - .35 * crest + .12 * (c.z - .5)), 0., 0.); }`;

/* polyps: little cups with a rim and fine rays in them, close together */
const STARS = `
vec4 skin(vec2 p){
  vec2 n = vec2(12.), q = p * n, i = floor(q), b = vec2(0.), id = vec2(0.); float a = 9., a2 = 9.;
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(x, y), d = q - i - g - .5 - vec2(mod(i.y + g.y, 2.) * .5 - .25, 0.) - .17 * (rh(i + g, n, 3.) * 2. - 1.); float l = dot(d, d); if (l < a) { a2 = a; a = l; b = d; id = rh(i + g, n, 9.); } else if (l < a2) a2 = l; }
  float r = sqrt(a), e = sqrt(a2) - r, R = .24 + .09 * id.x, cup = ss(R, R * .30, r), rim = exp(-pow((r - R) / .085, 2.)), ray = .5 + .5 * cos(atan(b.y, b.x) * 14.); vec4 c = rc(p, vec2(70.), 4.);
  return vec4(.44 * rim - .34 * cup + .09 * ray * ss(R + .20, R, r) * ss(R * .2, R * .7, r) + .10 * ss(.0, .25, e) + .06 * (1. - c.x) + .12 * rf(p, vec2(5.), 3, 6.), sat(.25 + .7 * rim - .35 * cup + .3 * (id.y - .5)), cup, 0.); }`;

/* a kelp blade, x across and y along: wrinkles that run its whole length, and here and there the white lace of tiny animals that live on it */
const BLADE = `
vec4 skin(vec2 p){
  float x = p.x + .035 * rn(p, vec2(3., 4.), 1.), v = abs(fract(x * 8. + .35 * rn(p, vec2(5., 3.), 2.)) - .5) * 2., v2 = abs(fract(x * 21. + .5 * rn(p, vec2(7., 5.), 3.)) - .5) * 2.; vec4 a = rc(vec2(x, p.y), vec2(24., 9.), 4.), c = rc(p, vec2(64., 24.), 6.);
  float lace = ss(.10, .26, rn(p, vec2(3., 4.), 9.) + .30 * rn(p, vec2(11., 13.), 10.)), net = ss(.16, .04, c.y - c.x);
  return vec4(.34 * ss(.0, .8, v) + .12 * ss(.1, .9, v2) + .055 * ss(.0, .5, a.y - a.x) + .14 * rf(p, vec2(7., 5.), 3, 12.) + lace * (.05 + .06 * net), lace * (.35 + .65 * net), 0., 0.); }`;

/* fish scales: rows that lie over each other like tiles, each with a rounded free edge */
const SCALES = `
vec4 skin(vec2 p){
  vec2 n = vec2(12.), q = p * n; float best = 0., tone = 0.; for (int j = 1; j > -2; j--) { float y = floor(q.y) + float(j), off = mod(y, 2.) * .5, x = floor(q.x - off); vec2 d = vec2(q.x - off - x - .5, q.y - y - .1); float r = length(d * vec2(1.05, .86)); if (r < .62 && best == 0.) { best = 1. - .55 * (d.y + .5) - .9 * ss(.52, .62, r); tone = h12(vec2(mod(x, n.x), mod(y, n.y)) + 3.); } }
  return vec4(best * .5, tone, 0., 0.); }`;

/* the waves on the surface: many small swells that run every way. Free number: how high the water stands */
const WAVES = `
vec4 skin(vec2 p){ float h = 0.; for (int i = 0; i < 30; i++) { float k = 2. + float(i) * .55, a = float(i) * 2.399 + .5; vec2 d = floor(vec2(cos(a), sin(a)) * k + .5); h += sin(6.2831853 * (dot(d, p) + h11(float(i) + 3.)) + 1.1 * sin(6.2831853 * (p.x + p.y + h11(float(i) + 41.)))) / pow(length(d), 1.75); } return vec4(h * .05, .5 + .22 * h, 0., 0.); }`;

/* ---------------------------------------------------------------- shapes that grow on the reef */
const sat = (x) => Math.max(0, Math.min(1, x)), unit = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; }, { PI, cos, sin, sqrt } = Math;
const TURN = 2.39996;               // the angle by which one leaf, limb or cup follows the other in most things that grow
/** A Shape whose points carry two numbers: how close to a growing tip they are (0 to 1), and how much open water they see (0 to 1). */
class Grown extends Shape {
  geo() { const k = this.k; this.k = []; const g = super.geo(); g.setAttribute('tag', new THREE.BufferAttribute(new Float32Array(k.flat()), k[0].length)); return g; }
  /** Stretches the skin over what was added since point b. */
  wear(b, fu, fv) { for (let i = b * 2; i < this.t.length; i += 2) { this.t[i] *= fu; this.t[i + 1] *= fv; } return this; }
  /** A limb with a round end along some points. The skin keeps its size however thick or long it is. tag: function of 0..1 along it */
  limb(pts, r0, r1, sides, tag, grain = 4) {
    const n = pts.length - 1, e = pts[n], q = pts[n - 1], d = unit(e[0] - q[0], e[1] - q[1], e[2] - q[2]), on = (k) => [e[0] + d[0] * k, e[1] + d[1] * k, e[2] + d[2] * k], L = n + 2, b = this.t.length / 2;
    let l = 0; for (let i = 0; i < n; i++) l += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1], pts[i + 1][2] - pts[i][2]);
    this.tube([...pts, on(r1 * 0.5), on(r1 * 0.8)], (t) => { const i = t * L; return i <= n ? lerp(r0, r1, i / n) : i <= n + 1 ? r1 * lerp(1, 0.74, i - n) : r1 * lerp(0.74, 0.05, i - n - 1); }, sides, (a, t) => tag(Math.min(1, t * L / n), a));
    return this.wear(b, Math.max(1, Math.round(TAU * (r0 + r1) / 2 * grain)), l * grain);
  }
  /** A ball around c that reaches out f(x, y, z) in every direction. bend: how far round it goes, 1 is half a ball. The skin spreads from its top without a seam. */
  dome(c, f, nu, nv, tag, grain = 1, bend = 1.2) {
    const b = this.t.length, dir = (s, t) => { const a = s * TAU, q = 0.012 + t * bend * PI / 2; return [cos(a) * sin(q), cos(q), sin(a) * sin(q)]; };
    this.skin((s, t) => { const [x, y, z] = dir(s, t), r = f(x, y, z); return [c[0] + x * r, c[1] + y * r, c[2] + z * r]; }, nu, nv, (s, t) => tag(...dir(s, t)));
    for (let i = b; i < this.t.length; i += 2) { const a = this.t[i] * TAU, q = this.t[i + 1] * bend * PI / 2 * grain; this.t[i] = cos(a) * q; this.t[i + 1] = sin(a) * q; } return this;
  }
  /** A thin straight twig with three sides, or one flat side. */
  twig(a, b, ra, rb, tag, flat) {
    const d = unit(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = unit(d[1] - 0.1 * d[2], 0.13 * d[2] - d[0], 0.1 * d[0] - 0.13 * d[1]), m = [d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]], at = this.p.length / 3, k = flat ? 2 : 3;
    for (let i = 0; i < k; i++) { const q = flat ? i * PI : i * TAU / 3 + 0.5, x = [0, 1, 2].map((j) => n[j] * cos(q) + m[j] * sin(q)), o = flat ? m : x; for (const [p, r, t] of [[a, ra, 0], [b, rb, 1]]) { this.p.push(p[0] + x[0] * r, p[1] + x[1] * r, p[2] + x[2] * r); this.n.push(...o); this.t.push(i / k, t * 0.2 + p[1] * 3); this.k.push(tag); } }
    for (let i = 0; i < (flat ? 1 : 3); i++) { const p = at + i * 2, q = at + (i + 1) % k * 2; this.i.push(p, q, p + 1, q, q + 1, p + 1); } return this;
  }
}

/* reef rock, about one metre across: broad on top, hollow underneath, with ledges and crevices, and a foot that goes down into the ground */
const rockAt = (k) => (x, y, z) => {
  const a = noise(x * 1.3 + k * 9.1, y * 1.3, z * 1.3), b = noise(x * 2.9, y * 2.9 + k * 4.3, z * 2.9), c = noise(x * 6.3 + 3, y * 6.3, z * 6.3 + k), r = 0.5 * (1 + 0.36 * a + 0.24 * b + 0.11 * c + 0.05 * sin(y * 12 + a * 6)), under = lerp(0.56 + 0.22 * noise(x * 2 + k, 3, z * 2), 1.08, ss(-0.55, 0.10, y + 0.3 * a));
  return [x * r * under, y * r * 0.95 * (y < 0 ? 1 - 1.3 * y : 1), z * r * under];
};
const FACES = [[[0, 1, 0], [1, 0, 0], [0, 0, 1]], [[1, 0, 0], [0, 0, 1], [0, 1, 0]], [[-1, 0, 0], [0, 1, 0], [0, 0, 1]], [[0, 0, 1], [0, 1, 0], [1, 0, 0]], [[0, 0, -1], [1, 0, 0], [0, 1, 0]]];     // the face it stands on is left out
const rock = (k) => (s, R, fine) => { const f = rockAt(k), n = fine ? 20 : 10; for (const [c, a, b] of FACES) s.skin((v, w) => { const i = Math.tan((v - 0.5) * PI / 2), j = Math.tan((0.5 - w) * PI / 2); return f(...unit(c[0] + a[0] * i + b[0] * j, c[1] + a[1] * i + b[1] * j, c[2] + a[2] * i + b[2] * j)); }, n, n, () => [0, 1]); };

/** Every rule gets a shape to fill, its own random numbers, and how close it is seen: fine, or plain, or plain and far away. The numbers always come in the same order, so all three have the same limbs. */
const GROW = {
  rock0: rock(0), rock1: rock(1), rock2: rock(2),
  /* staghorn: a thicket of round branches that all turn up to the light, each with a pale tip */
  stag(s, R, fine, far) {
    const grow = (p, d, l, r, n) => {
      const x = (R() - 0.5) * 0.24, z = (R() - 0.5) * 0.24, pts = [p]; let q = p, v = d; for (let i = 0; i < 5; i++) { v = unit(v[0] + x, v[1] + 0.17, v[2] + z); q = [q[0] + v[0] * l / 5, q[1] + v[1] * l / 5, q[2] + v[2] * l / 5]; pts.push(q); }
      const tag = (t) => [ss(0.62, 1, t), sat(0.22 + 1.5 * lerp(p[1], q[1], t))]; if (far) s.twig(p, q, r * 1.15, r * 0.85, tag(0.8)); else s.limb(fine ? [pts[0], pts[1], pts[2], pts[3], pts[5]] : [pts[0], pts[2], pts[5]], r, r * 0.66, fine ? 6 : 3, tag, 5);
      if (n) for (let k = n === 2 ? 4 : 2, i = 0; i < k; i++) { const t = 1 + Math.floor((i + R()) / k * 4), a = i * TURN + R() * 2, y = pts[t], w = [cos(a), 0.35, sin(a)]; grow(y, unit(v[0] + w[0] * 0.95, v[1] + w[1], v[2] + w[2] * 0.95), l * (0.48 + 0.26 * R()), r * 0.80, n - 1); }
    };
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + R() * 0.5, q = 0.35 + 0.8 * R(); grow([cos(a) * 0.06, -0.08, sin(a) * 0.06], unit(cos(a) * q, 0.75, sin(a) * q), 0.42 + 0.20 * R(), 0.033, 2); }
  },
  /* a table: one stalk, a wide plate, and hundreds of short fingers on it */
  table(s, R, fine, far) {
    const rim = (a) => 0.80 * (1 + 0.14 * noise(cos(a) * 1.7 + 4, sin(a) * 1.7, 2) + 0.06 * noise(cos(a) * 5, sin(a) * 5, 8)), y = (q, x, z) => 0.40 + 0.12 * q * q + 0.04 * noise(x * 3, z * 3, 5), at = (a, t) => { const q = t * rim(a * TAU), x = cos(a * TAU) * q, z = sin(a * TAU) * q; return [x, y(q, x, z), z, q]; };
    s.limb([[0, -0.12, 0], [0.03, 0.08, 0.02], [0, 0.22, 0]], 0.17, 0.22, fine ? 10 : 6, () => [0, 0.4], 3); const b = s.t.length / 2;
    s.skin((a, t) => at(a, t).slice(0, 3), fine ? 44 : 20, fine ? 5 : 3, (a, t) => [ss(0.92, 1, t) * 0.8, 0.40]); s.skin((a, t) => { const [x, h, z, q] = at(a, t); return [x, h - 0.05 * (1 - t ** 6) - 0.16 * Math.max(0, 0.45 - q), z]; }, fine ? 44 : 20, fine ? 4 : 2, () => [0, 0.35], true); s.wear(b, 14, 3);
    for (let i = 0; i < 400; i++) { const a = i * TURN + R() * 0.2, q = sqrt((i + 0.5) / 400) * 0.99, h = 0.045 + 0.050 * R(), x = R(), [px, py, pz] = at(a / TAU % 1, q), l = 0.25 + q * q * 0.9; if (!fine && i % (far ? 4 : 2)) continue; const e = [px + cos(a) * h * l, py + h, pz + sin(a) * h * l]; if (far) s.twig([px, py, pz], e, 0.050, 0.014, [0.5, 0.8]); else s.limb([[px, py - 0.01, pz], e], fine ? 0.024 : 0.034, (fine ? 0.016 : 0.025) + 0.004 * x, fine ? 4 : 3, (t) => [t * 0.9, lerp(0.3, 1, t)], 6); }
  },
  /* plates like the leaves of an open book, one above the other, with pale edges */
  plates(s, R, fine) {
    for (let i = 0; i < 9; i++) { const a0 = i * TURN + R() * 0.6, span = 2.5 + 1.6 * R(), h = 0.02 + i * 0.075 + R() * 0.03, r = (0.64 - i * 0.045) * (0.85 + 0.3 * R()), up = 0.35 + 0.5 * R(), k = i * 7.1, w = 4 + Math.floor(R() * 4), b = s.t.length / 2;
      s.skin((a, t) => { const A = a0 + (a - 0.5) * span, q = 0.05 + t * r * (0.22 + 0.78 * Math.sin(PI * (0.01 + 0.98 * a)) ** 0.45) * (1 + 0.20 * noise(cos(A) * 2.4 + k, sin(A) * 2.4)); return [cos(A) * q, h + up * q * q + 0.07 * q * sin(A * w + k) + 0.007 * sin(q * 60 + k), sin(A) * q]; }, fine ? 26 : 11, fine ? 9 : 3, (a, t) => [ss(0.84, 1, t), lerp(0.25, 1, t)]).wear(b, span * r * 3, r * 3); }
  },
  brain(s, R, fine) { s.dome([0, 0, 0], (x, y, z) => 0.5 * (1 + 0.16 * noise(x * 1.5, y * 1.5 + 3, z * 1.5) + 0.05 * noise(x * 4, y * 4, z * 4)), fine ? 40 : 26, fine ? 18 : 10, (x, y) => [0, lerp(0.2, 1, sat((y + 0.3) / 0.5))], 0.62, 1.25); },
  /* a star coral: many humps grown into one */
  mound(s, R, fine) {
    const L = Array.from({ length: 13 }, (_, i) => { const a = i * TURN + R() * 0.6, q = 1.35 * sqrt((i + 0.3) / 13); return [cos(a) * sin(q), cos(q), sin(a) * sin(q), 0.14 + 0.14 * R(), 11 + 9 * R()]; });
    s.dome([0, 0, 0], (x, y, z) => { let m = 0; for (const [a, b, c, h, w] of L) m += h * Math.exp((a * x + b * y + c * z - 1) * w); return 0.36 + m; }, fine ? 46 : 22, fine ? 20 : 9, (x, y, z) => { let m = 0; for (const [a, b, c, , w] of L) m = Math.max(m, Math.exp((a * x + b * y + c * z - 1) * w)); return [m * 0.4, lerp(0.15, 1, sat((y + 0.25) / 0.5)) * lerp(0.35, 1, m)]; }, 0.95, 1.2);
  },
  /* tube sponges: thick walls, a round lip, and dark inside */
  tubes(s, R, fine) {
    const P = fine ? [[0, 0.70, 0.3], [0.2, 0.80, 0.7], [0.45, 0.90, 1], [0.7, 1, 1], [0.9, 1.1, 1], [0.97, 1.15, 1], [1, 1.05, 1], [0.985, 0.88, 0.7], [0.9, 0.76, 0.3], [0.7, 0.66, 0.08], [0.45, 0.6, 0]] : [[0, 0.75, 0.3], [0.5, 0.95, 1], [0.95, 1.12, 1], [1, 1, 1], [0.92, 0.78, 0.35], [0.5, 0.62, 0.02]], n = P.length - 1;
    const of = (t, k) => { const j = Math.min(n - 1e-6, t * n), i = Math.floor(j); return lerp(P[i][k], P[i + 1][k], j - i); };
    for (let i = 0; i < 9; i++) { const a = i * TURN + R(), q = 0.05 + 0.22 * sqrt(i / 9), h = (0.45 + 0.6 * R()) * (1.1 - q), r = 0.058 + 0.036 * R(), lean = 0.10 + 0.28 * R(), k = i * 5.3, b = s.t.length / 2;
      s.skin((v, t) => { const y = of(t, 0), g = of(t, 1) * r * (1 + 0.13 * noise(cos(v * TAU) * 1.6 + k, y * h * 7, sin(v * TAU) * 1.6)), x = cos(a) * (q + lean * y * y); return [x + cos(v * TAU) * g, y * h, sin(a) * (q + lean * y * y) - sin(v * TAU) * g]; }, fine ? 12 : 7, n, (v, t) => [ss(0.90, 1, of(t, 0)) * 0.8 * of(t, 2), of(t, 2)]).wear(b, 1, h * 4); }
  },
  /* blunt fingers, packed tightly */
  lobes(s, R, fine, far) { for (let i = 0; i < 27; i++) { const a = i * TURN + R() * 0.4, q = 0.36 * sqrt(i / 27), h = 0.24 + 0.24 * R() - q * 0.35, x = cos(a), z = sin(a), w = 0.05 * (R() - 0.5); const a0 = [x * q * 0.6, -0.12, z * q * 0.6], a1 = [x * q * 0.95 + w, h * 0.45, z * q * 0.95 - w], a2 = [x * q * 1.3, h, z * q * 1.3]; s.limb(far ? [a0, a2] : [a0, a1, a2], 0.052, 0.064 + 0.026 * R(), fine ? 8 : far ? 4 : 5, (t) => [t * t * 0.45, lerp(0.12, 1, t)], 3); } },
  /* a soft coral: a pale trunk that carries round clouds of polyps */
  soft(s, R, fine, far) {
    s.limb([[0, -0.06, 0], [0.02, 0.22, 0.01], [-0.01, 0.46, 0], [0, 0.62, 0]], 0.080, 0.045, fine ? 8 : 5, (t) => [0.25, 0.5], 4);
    for (let i = 0; i < 13; i++) { const a = i * TURN + R(), y = 0.17 + 0.036 * i, l = (0.13 + 0.19 * R()) * (1.15 - i / 16), d = unit(cos(a), 0.45 + i * 0.07, sin(a)), e = [d[0] * l, y + d[1] * l, d[2] * l]; s.limb([[0, y, 0], [e[0] * 0.55, lerp(y, e[1], 0.4), e[2] * 0.55], e], 0.030, 0.018, fine ? 5 : 3, () => [0.3, 0.6], 4);
      for (let k = 0; k < 13; k++) { const y1 = 1 - k / 13 * 1.5, b = k * TURN + R(), q = 0.075 * sqrt(1 - y1 * y1), w = 0.022 + 0.017 * R(), c = [e[0] + cos(b) * q, e[1] + 0.01 + y1 * 0.055, e[2] + sin(b) * q]; if (!fine && k % (far ? 9 : 5)) continue; s.dome(c, (x, y2, z) => fine ? w * (1 + 0.30 * noise(x * 3 + k, y2 * 3, z * 3 + i)) : far ? 0.075 : 0.058, fine ? 6 : 5, fine ? 4 : 3, (x, y2) => [0.45 + 0.55 * sat(y2), lerp(0.35, 1, sat(y2 * 0.6 + y1 * 0.4 + 0.3))], 0.35, 1.6); } }
  },
  /* an anemone: a hundred soft arms with coloured ends */
  anemone(s, R, fine) {
    s.dome([0, -0.04, 0], () => 0.20, 14, 5, () => [0, 0.25], 1, 1.1);
    for (let i = 0; i < 120; i++) { const a = i * TURN + R() * 0.4, q = 1.25 * sqrt((i + 0.5) / 120), d = [cos(a) * sin(q), cos(q), sin(a) * sin(q)], l = 0.17 + 0.12 * R(), x = (R() - 0.5) * 0.10, z = (R() - 0.5) * 0.10; if (!fine && i % 2) continue; const p = (t, k) => [d[0] * (0.17 + l * t) + x * k, d[1] * (0.15 + l * t) + 0.09 * k, d[2] * (0.17 + l * t) + z * k]; s.limb(fine ? [p(0, 0), p(0.4, 0.15), p(0.75, 0.6), p(1, 1)] : [p(0, 0), p(1, 1)], fine ? 0.014 : 0.019, 0.017, fine ? 5 : 3, (t) => [ss(0.72, 1, t), lerp(0.2, 1, t)], 3); }
  },
  /* a sea fan: thick ribs that fork again and again, and a net of fine twigs between them, bent like a hand */
  fan(s, R, fine, far) {
    const edge = (a) => 1 - 0.13 * Math.abs(sin(a * 3.1 + 0.6)) - 0.10 * Math.abs(sin(a * 7.7 + 2)) - 0.30 * (Math.abs(a) / 1.35) ** 3, at = (a, r) => { const x = sin(a) * r * 1.02 + sin(r * 24 + a * 9) * 0.008, y = cos(a) * r; return [x, y, 0.16 * sin(x * 2.4 + 0.6) * r + 0.20 * r * r * x * x + 0.02 * sin(a * 9 + r * 7)]; };
    const step = 0.036, twig = (a, b, w, v, t) => { const q = fine ? 0 : far ? 0.0100 : 0.0062; if (!far || w > 0.0045 || (a[0] * 97 + a[1] * 61 + 99) % 1 < 0.45) s.twig(a, b, Math.max(w, q), Math.max(v, q * 0.9), [t, lerp(0.6, 1, t)], !fine); }; s.limb([[0, -0.08, 0], [0, 0.03, 0.01], at(0, 0.08)], 0.030, 0.022, 6, () => [0, 0.5], 4);
    let row = [-0.9, -0.45, 0, 0.42, 0.88].map((a) => ({ a, t: 0.017 })); for (const q of row) twig(at(0, 0.04), at(q.a, 0.08), 0.02, q.t, 0);
    for (let k = 0; k < 26; k++) { const r = 0.08 + k * step, n = r + step, next = [];
      for (let q = 0; q < row.length; q++) { const e = row[q], gap = ((row[q + 1]?.a ?? e.a + 0.2) - (row[q - 1]?.a ?? e.a - 0.2)) / 2, split = gap * n > 0.044 ? 2 : 1; for (let m = 0; m < split; m++) { const a = e.a * 1.012 + (split === 2 ? (m - 0.5) * gap * 0.55 : 0) + (R() - 0.5) * 0.034, x = R(); if (n > edge(a) || x < 0.010) continue; const t = Math.max(e.t * (split === 2 ? 0.82 : 0.955), 0.0032); twig(at(e.a, r), at(a, n), e.t, t, ss(0.55, 1, n / edge(a))); next.push({ a, t }); } }
      next.sort((p, q) => p.a - q.a); for (let q = 1; q < next.length; q++) { const x = R(), y = R(); if (x < 0.66 && next[q].a - next[q - 1].a < 0.16 && fine) twig(at(next[q - 1].a, n - y * 0.016), at(next[q].a, n - x * 0.016), 0.0026, 0.0026, 0.4); } row = next; if (row.length < 2) break; }
  },
  /* a tuft of algae */
  tuft(s, R, fine) { for (let i = 0; i < 26; i++) { const a = i * TURN + R(), l = 0.12 + 0.24 * R(), q = 0.2 + 0.9 * R(), w = 0.005 + 0.008 * R(), x = cos(a), z = sin(a), k = R() * 6; if (!fine && i % 2) continue; s.skin((v, t) => { const o = (v - 0.5) * 2 * w * sin(PI * (0.12 + 0.86 * t)) * (fine ? 1 : 1.9), b = 0.03 + q * l * t * t * 0.8, c = 0.05 * sin(t * 4 + k) * t; return [x * b - z * (o + c), l * (t - 0.30 * q * t * t) - 0.02, z * b + x * (o + c)]; }, 1, fine ? 5 : 2, (v, t) => [t, lerp(0.3, 1, t)]); } },
  /* cup corals: a handful of small open cups that sit close together, under ledges too */
  cups(s, R, fine) {
    for (let i = 0; i < 13; i++) { const a = i * TURN + R(), q = 0.13 * sqrt(i / 13), r = 0.013 + 0.011 * R(), h = 0.018 + 0.030 * R(), x = cos(a) * q, z = sin(a) * q, l = 0.5 * q, P = fine ? [[-0.4, 0.75], [0.5, 0.80], [1, 1.10], [0.95, 0.78], [0.45, 0.10]] : [[-0.2, 0.9], [1, 1.2], [0.6, 0.10]], n = P.length - 1; if (!fine && i % 2) continue;
      s.skin((v, t) => { const o = Math.min(n - 1e-6, t * n), j = Math.floor(o), y = lerp(P[j][0], P[j + 1][0], o - j), g = lerp(P[j][1], P[j + 1][1], o - j); return [x + cos(a) * y * l * 0.3 + cos(v * TAU) * g * r, y * h, z + sin(a) * y * l * 0.3 - sin(v * TAU) * g * r]; }, fine ? 8 : 5, n, (v, t) => { const j = Math.round(t * n); return [j === n - 1 || !fine && j === 1 ? 1 : j === n ? 0.35 : 0.1, j === n ? 0.35 : j ? 1 : 0.4]; }); }
  },
  /* a sea urchin and its spines */
  urchin(s, R, fine) { s.dome([0, 0.06, 0], () => 0.10, 10, 6, () => [0, 0.5], 1.4, 1.6); for (let i = 0; i < 120; i++) { const y = 1 - (i + 0.5) / 120 * 1.35, a = i * TURN, q = sqrt(1 - y * y), l = 0.20 + 0.13 * R(), x = (R() - 0.5) * 0.12; if (!fine && i % 3) continue; s.twig([cos(a) * q * 0.09, 0.06 + y * 0.09, sin(a) * q * 0.09], [(cos(a) + x) * q * l, 0.06 + y * l, (sin(a) - x) * q * l], fine ? 0.0065 : 0.011, 0.0012, [ss(-0.2, 1, y), 1], !fine); } },
  /* a starfish with five arms */
  star(s, R, fine) { const b = s.t.length / 2, far = (a) => 0.15 + 0.37 * (0.5 + 0.5 * cos(a * 5)) ** 1.7, bow = [0, 1, 2, 3, 4].map(() => 0.3 * (R() - 0.5)); s.skin((v, t) => { const a = v * TAU, q = t * far(a), w = a + bow[Math.round(v * 5) % 5] * q; return [cos(w) * q, 0.085 * sqrt(Math.max(0, 1 - t ** 2.6)) * (1 - 0.5 * q) + 0.008, sin(w) * q]; }, fine ? 60 : 30, fine ? 6 : 3, (v, t) => [0.2 * (1 - t), lerp(1, 0.4, t ** 6)]); for (let i = b * 2; i < s.t.length; i += 2) { const a = s.t[i] * TAU, q = s.t[i + 1] * far(a) * 2.2; s.t[i] = cos(a) * q; s.t[i + 1] = sin(a) * q; } },
  /* what lies about on the sand: stones, broken branches, shells */
  rubble(s, R, fine) {
    for (let i = 0; i < 12; i++) { const a = i * TURN, q = 0.52 * sqrt(R()), w = 0.016 + 0.060 * R() ** 2, k = i * 3.7, f = 0.35 + 0.35 * R(); if (!fine && i % 2) continue; const b = s.p.length; s.dome([cos(a) * q, w * 0.1, sin(a) * q], (x, y, z) => w * (1 + 0.75 * noise(x * 1.5 + k, y * 1.5, z * 1.5)), fine ? 9 : 6, fine ? 6 : 4, (x, y) => [0, lerp(0.3, 1, sat(y + 0.6))], 0.14, 1.5); for (let j = b + 1; j < s.p.length; j += 3) s.p[j] = w * 0.02 + (s.p[j] - w * 0.1) * f; }
    for (let i = 0; i < 6; i++) { const a = R() * TAU, b = R() * TAU, q = 0.5 * R(), l = 0.05 + 0.08 * R(), x = cos(a) * q, z = sin(a) * q, e = [x + cos(b) * l, 0.022 + 0.02 * R(), z + sin(b) * l]; s.limb([[x, 0.008, z], [(x + e[0]) / 2 + 0.012, 0.014, (z + e[2]) / 2], e], 0.011, 0.008, fine ? 5 : 3, () => [0.7, 0.8], 5); }
    for (let i = 0; i < 4; i++) { const a = R() * TAU, b = R() * TAU, q = 0.55 * R(), w = 0.030 + 0.028 * R(), x = cos(a) * q, z = sin(a) * q, c = s.t.length / 2; s.skin((v, t) => { const o = b + (v - 0.5) * 2.3, g = w * (0.12 + t * (0.88 + 0.03 * cos(v * 50))); return [x + cos(o) * g, 0.006 + w * (0.42 * sin(PI * t * 0.9) + 0.035 * cos(v * 50) * t), z + sin(o) * g]; }, fine ? 16 : 6, fine ? 4 : 2, (v, t) => [0.85 + 0.15 * cos(v * 50), 1]).wear(c, 0.1, 0.1); }
  },
};

/* ---------------------------------------------------------------- the reef */
/* aP: place and size. aN: x and z of the direction it grows in, how far it is turned, how tall it is (less than 0 when it hangs down). aC: colour and a number of its own */
const REEFV = `in vec3 position, normal; in vec2 uv, tag; in vec4 aP, aN, aC; uniform float uSway; out vec3 vP, vN, vC; out vec2 vU, vT, vS; ${SUNW}${CHART}
void main(){ vec3 up = vec3(aN.x, sqrt(max(1. - dot(aN.xy, aN.xy), .0)) * sign(aN.w), aN.y), sx = normalize(cross(up, vec3(0., .02, 1.))), sz = cross(sx, up), p = position * vec3(1., abs(aN.w), 1.), n = normal / vec3(1., abs(aN.w), 1.); float c = cos(aN.z), s = sin(aN.z); mat2 m = mat2(c, -s, s, c); p.xz = m * p.xz; n.xz = m * n.xz;
  if (uSway > 0.) { float h = max(p.y, 0.), a = uT * .8 + aP.z + aP.x * .6 + h * 2.; vec4 st = stirAt(projectionMatrix * (viewMatrix * vec4(aP.xyz + up * aP.w * .5, 1.))); p.x += (.12 * sin(a) + st.x * .5) * h * h * uSway; p.z += .06 * cos(a * .83) * h * h * uSway; }
  vP = aP.xyz + (sx * p.x + up * p.y + sz * p.z) * aP.w; vN = sx * n.x + up * n.y + sz * n.z; vC = aC.rgb; vU = uv; vT = tag; vS = vec2(aC.w, tnl(vP.xz * .9 + vP.y * .7, 0.).x);
  gl_Position = uPass < .5 ? projectionMatrix * (viewMatrix * vec4(vP, 1.)) : vec4(chart(uPass < 1.5 ? down(vP) : vP.xz) * 2. - 1., (vP.y + 13.) * -.125, 1.); }`;
/* uA: how often the skin repeats, how deep it is, how much of a second finer layer, how much crust (1 is rock). uB: glow of the tips, light that shines through, wet gloss, velvet */
const reefF = (lite) => `in vec3 vP, vN, vC; in vec2 vU, vT, vS; uniform sampler2D uSkin; uniform vec4 uA, uB; ${LIGHT}
/* the skin of a rock is laid on from three sides, so it is not pulled anywhere. Gives its slope in space, how deep the spot lies and its tone */
vec3 clad(vec3 p, vec3 w, out vec2 k){ vec4 a = texture(uSkin, p.zy), b = texture(uSkin, p.xz + .4), c = texture(uSkin, p.xy + .7); k = a.zw * w.x + b.zw * w.y + c.zw * w.z; a = a * 2. - 1.; b = b * 2. - 1.; c = c * 2. - 1.; return vec3(0., a.yx) * w.x + vec3(b.x, 0., b.y) * w.y + vec3(c.xy, 0.) * w.z; }
vec3 crust(float t){ vec3 c = mix(vec3(.27, .25, .13), vec3(.46, .43, .33), ss(.26, .40, t)); c = mix(c, vec3(.62, .34, .37), ss(.47, .53, t)); c = mix(c, vec3(.46, .42, .33), ss(.62, .67, t)); c = mix(c, vec3(.68, .42, .19), ss(.80, .83, t)); return mix(c, vec3(.40, .26, .38), ss(.90, .93, t)); }
void main(){ if (uPass > .5) { o = vec4(vP.y); return; }
  vec3 V = uEye - vP; float d = length(V); V /= d; vec3 n0 = normalize(vN) * (gl_FrontFacing ? 1. : -1.); vec3 n; float pit, tone;
  if (uA.w > .5) { vec3 w = n0 * n0; w *= w; w /= w.x + w.y + w.z; vec2 k; vec3 g = clad(vP * uA.x, w, k); pit = k.x; tone = k.y; ${lite ? '' : 'vec2 f; g += clad(vP * uA.x * 3.1 + .37, w, f) * uA.z; pit *= mix(1., .45 + 1.1 * f.x, uA.z); tone += (f.y - .5) * .5 * uA.z;'} n = normalize(n0 - (g - n0 * dot(g, n0)) * uA.y); }
  else { vec2 q = vU * uA.x + vS.x * 7.; vec4 s = texture(uSkin, q); vec2 g = s.xy * 2. - 1.; pit = s.z; tone = s.w; ${lite ? '' : 'vec4 f = texture(uSkin, q.yx * 3.3 + .37); g += (f.yx * 2. - 1.) * uA.z; pit *= mix(1., .45 + 1.1 * f.z, uA.z); tone += (f.w - .5) * .5 * uA.z;'} n = bump(n0, vP, q, g * uA.y); }
  float nv = sat(dot(n, V)), tip = vT.x;
  vec3 a = mix(vC, crust(sat(tone + vS.y * .5)), uA.w) * (.62 + .55 * tone) * (1. + .5 * vS.y); a *= mix(.45, 1.12, ss(.15, .75, pit)); a = mix(a, sqrt(vC) * 1.05, tip * uB.x);
  float sh = lit(vP), oc = open(vP) * vT.y, deep = oc * mix(.55, 1.08, pit); vec3 L = uEye + vec3(0., 2.4, -.4) - vP; float ld = length(L); L /= ld; float lamp = (exp(-ld * .105) + 2.4 * exp(-ld * .55)) * (1. - uNight);
  vec3 sun = sunW(vP, n) * sh * mix(.45, 1., vT.y) + sunW(vP, SUNW) * sh * uB.y * (.35 + .65 * tip);
  vec3 co = a * ((ambW(n) * vec3(8., 1.5, 1.1) + vec3(.05, .15, .16) * (.55 - .45 * n.y) * (1. - uNight)) * deep + sun * vec3(2.8, 1.1, .85)) + a * vec3(1.2, .86, .76) * (threadLight(vP, n) * 2.4 + lamp * (.10 + 1.45 * sat(dot(n, L) * .85 + .15)) * mix(.35, 1., deep));
  co += vC * vec3(.5, 1., 1.) * tip * uB.x * (.05 + .10 * lamp) * (1. - uNight) + a * pow(1. - nv, 2.5) * uB.w * (ambW(n) + lamp * .5) * oc;
  co += seaC(reflect(-V, n)) * (pow(1. - nv, 4.) * .30 + .02 * uB.z) * oc; o = vec4(sea(co, vP, .62), 1.); }`;

/** Many things of one kind in two or three versions, the finest close by. reach: up to where each one is used. What lies behind us or beside the picture is left out. */
class Herd {
  constructor(group, shapes, m, rows, order, reach, far) {
    this.rows = new Float32Array(rows); this.n = rows.length / 12; this.reach = [...reach, 1e9]; this.far = far;
    this.sets = shapes.map((g) => { const c = new THREE.InstancedBufferGeometry(), buf = new THREE.InstancedInterleavedBuffer(this.rows.slice(), 12, 1); buf.setUsage(THREE.DynamicDrawUsage); for (const k in g.attributes) c.setAttribute(k, g.attributes[k]); c.setIndex(g.index); ['aP', 'aN', 'aC'].forEach((k, i) => c.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, i * 4))); c.instanceCount = this.n; const q = mesh(c, m, order); group.add(q); return { c, buf, q }; });
  }
  sort(e, f, right, wide) {
    const { rows, sets } = this, at = sets.map(() => 0); for (let i = 0; i < rows.length; i += 12) {
      const x = rows[i] - e[0], y = rows[i + 1] - e[1], z = rows[i + 2] - e[2], s = rows[i + 3], deep = x * f[0] + y * f[1] + z * f[2], d = Math.hypot(x, y, z) - s * 0.5; if (deep < -s || d > this.far || Math.abs(x * right[0] + z * right[2]) > deep * wide + s + 0.8) continue;
      let k = 0; while (d > this.reach[k]) k++; sets[k].buf.array.set(rows.subarray(i, i + 12), at[k] * 12); at[k]++; }
    this.show(at); }
  show(at) { this.sets.forEach((q, k) => { q.c.instanceCount = at[k]; q.q.visible = at[k] > 0; q.buf.clearUpdateRanges(); q.buf.addUpdateRange(0, at[k] * 12); q.buf.needsUpdate = at[k] > 0; }); }
}

/* how close the fine shape is used, how close the plain one, and up to where there is anything to see. After the second number comes the simplest shape, for those that have one */
const SMALL = ['tuft', 'cups', 'rubble', 'urchin', 'star'], MANY = ['stag', 'table', 'lobes', 'soft', 'fan'];
const reachOf = (kind, lite) => SMALL.includes(kind) ? [lite ? [3.3] : [5.5], lite ? 10 : 15] : [(MANY.includes(kind) ? [9, 17] : [9]).map((d) => d * (lite ? 0.6 : 1)), lite ? 30 : 44];

const HUES = {
  stag: [[.60, .42, .22], [.38, .33, .60], [.52, .40, .30], [.30, .46, .42], [.62, .33, .36]], table: [[.52, .36, .36], [.40, .36, .54], [.56, .40, .30]], plates: [[.44, .33, .22], [.48, .26, .36], [.34, .36, .30]], brain: [[.46, .40, .22], [.54, .34, .26], [.44, .28, .36]], mound: [[.46, .38, .24], [.38, .29, .46], [.34, .40, .32]],
  tubes: [[.50, .28, .50], [.74, .54, .16], [.68, .30, .34]], lobes: [[.50, .41, .28], [.27, .36, .55], [.56, .32, .26]], soft: [[.80, .26, .34], [.55, .26, .56], [.84, .42, .20]], anemone: [[.44, .40, .25], [.34, .44, .36]], fan: [[.50, .20, .52], [.74, .22, .32], [.62, .30, .50]],
  tuft: [[.20, .27, .11], [.42, .15, .16], [.33, .27, .13], [.36, .20, .20]], cups: [[.86, .44, .15], [.80, .30, .36], [.74, .62, .28], [.52, .32, .60]], urchin: [[.030, .026, .040], [.10, .035, .06]], star: [[.20, .24, .46], [.78, .30, .12]], rubble: [[.72, .67, .58]], rock: [[.34, .30, .23]],
};

/** Decides what grows where: rocks along both sides of the lane, corals on the rocks and between them, in patches as on a real reef. */
async function plant(lite) {
  const R = rng(31), out = Object.fromEntries(Object.keys(GROW).map((k) => [k, []])), rocks = [], near = new Map(), thin = lite ? 0.62 : 1;
  const put = (kind, p, size, n, tall, hue = R.pick(HUES[kind])) => out[kind].push(p[0], p[1], p[2], size, n[0], n[2], R() * TAU, n[1] < 0 ? -tall : tall, ...hue.map((c) => c * (0.86 + 0.28 * R())), R());
  const room = (p, r) => { const m = Math.round(p[2] / 1.5); for (let k = m - 1; k < m + 2; k++) for (const [a, r1] of near.get(k) ?? []) if (Math.hypot(a[0] - p[0], a[1] - p[1], a[2] - p[2]) < (r + r1) * 0.78) return false; near.set(m, [...near.get(m) ?? [], [p, r]]); return true; };
  /* three rows of rocks on each side, the nearest one low. None may reach the path of the camera, and where the fish turn they stay low */
  for (const s of [-1, 1]) for (const row of [0, 1, 2]) for (let d = 299.5 + R() - row; d < 345 - row * 4; d += (2.0 + row * 0.5) * (0.75 + 0.6 * R())) {
    const ax = [2.7, 5.0, 8.4][row] + [1.5, 2.6, 4.2][row] * R(), size = [1.4, 2.4, 3.0][row] + (1.3 + row * 0.4) * R(), x = pathX(-d) + s * ax, tall = 0.75 + 0.6 * R(), whirl = ss(318, 324, d) * (1 - ss(340, 344, d)), lid = lerp(-15.6, -13.9, ss(2.6, 6, ax)) - 1.3 * whirl, base = bedY(x, d), y = Math.min(base + size * tall * (0.06 + 0.16 * R()), lid - size * tall * 0.46), k = Math.floor(R() * 3), spin = R() * TAU, seed = R();
    if (y + size * tall * 0.46 < base + 0.25) continue; out['rock' + k].push(x, y, -d, size, 0, 0, spin, tall, ...HUES.rock[0], seed); rocks.push({ x, y, z: -d, size, tall, k, spin, row });
  }
  /* a spot on a rock, in the direction v, and which way is out there */
  const onRock = (q, v) => {
    const f = rockAt(q.k), c = cos(q.spin), s = sin(q.spin), w = (a, b, e) => { const [x, y, z] = f(...unit(a, b, e)); return [q.x + (c * x + s * z) * q.size, q.y + y * q.tall * q.size, q.z + (c * z - s * x) * q.size]; };
    const t = unit(v[1] - 0.1 * v[2], 0.13 * v[2] - v[0], 0.1 * v[0] - 0.13 * v[1]), b = [v[1] * t[2] - v[2] * t[1], v[2] * t[0] - v[0] * t[2], v[0] * t[1] - v[1] * t[0]], p = w(...v), at = (k, l) => { const a = w(v[0] + k[0] * l, v[1] + k[1] * l, v[2] + k[2] * l), z = w(v[0] - k[0] * l, v[1] - k[1] * l, v[2] - k[2] * l); return [a[0] - z[0], a[1] - z[1], a[2] - z[2]]; }, e = at(t, 0.1), g = at(b, 0.1);
    return [p, unit(e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0])]; };
  const KIND = [['stag', 1.5, 0.9, 1.6, .5], ['table', 1.0, 0.8, 1.35, .35], ['plates', 0.75, 0.8, 1.5, .5], ['brain', 1.0, 0.7, 1.7, .8], ['mound', 1.2, 0.7, 1.6, .8], ['tubes', 0.8, 0.7, 1.2, .5], ['lobes', 1.1, 0.7, 1.3, .7], ['soft', 0.9, 0.5, 1.0, .7], ['fan', 1.2, 0.9, 1.8, .5], ['anemone', 0.35, 0.7, 1.1, .9]];     // name, how common, sizes, how far it leans out
  const choose = (x, z) => { let best = null, most = -9; KIND.forEach((k, i) => { const w = k[1] * (0.35 + R()) * Math.exp(2.6 * noise(x * 0.27 + i * 13.7, z * 0.27, i * 3.1)); if (w > most) { most = w; best = k; } }); return best; };
  const grow = (p, n, small = 1) => { const [kind, , a, b, lean] = choose(p[0], p[2]), size = lerp(a, b, R() ** 1.4) * small, y = 1.2 - lean * 0.4, m = unit(n[0] * lean, Math.max(n[1], 0.15) * lean + y * (1 - lean) + 0.2, n[2] * lean), wide = kind === 'fan' || kind === 'tubes' ? 0.24 : 0.44; if (!room([p[0], p[1] + size * 0.2, p[2]], size * wide)) return; put(kind, [p[0] - m[0] * 0.04, p[1] - m[1] * 0.04, p[2] - m[2] * 0.04], size, m, 0.85 + 0.35 * R()); };
  for (const q of rocks) {
    await rest(); for (let i = 0, n = Math.round((7 + q.size * 3.2) * thin * (q.row > 1 ? 0.6 : 1)); i < n; i++) { const a = i * TURN + R(), y = 1 - 0.95 * R(), w = sqrt(1 - y * y), [p, m] = onRock(q, [cos(a) * w, y, sin(a) * w]); if (Math.abs(p[0] - pathX(p[2])) < 1.7) continue; grow(p, m, i < 2 ? 1 : 0.62); }
    if (q.row < 2) for (let i = 0, n = Math.round(q.size * 5 * thin); i < n; i++) { const a = R() * TAU, y = 1 - 1.2 * R(), w = sqrt(1 - y * y), [p, m] = onRock(q, [cos(a) * w, y, sin(a) * w]); put('tuft', p, 0.5 + 0.7 * R(), unit(m[0], Math.max(m[1], 0.1), m[2]), 0.8 + 0.5 * R()); }
  }
  /* cup corals stand in groups of one colour, on the sides of the rocks and in the shade below them */
  for (const q of rocks) if (q.row < 2) for (let i = 0, n = Math.round(q.size * 1.6 * thin); i < n; i++) { await rest(); const a = R() * TAU, y = 0.75 - 1.05 * R(), hue = R.pick(HUES.cups); for (let k = 0; k < 5; k++) { const b = a + (R() - 0.5) * 0.55, c = y + (R() - 0.5) * 0.45, w = sqrt(Math.max(0, 1 - c * c)), [p, m] = onRock(q, [cos(b) * w, c, sin(b) * w]); if (m[1] > -0.75) put('cups', p, 0.9 + 0.8 * R(), m, 1, hue); } }
  for (let i = 0; i < 330 * thin; i++) { await rest(); const d = 299.5 + R() * 46, x = pathX(-d) + (R() < 0.5 ? -1 : 1) * (2.2 + R() ** 1.2 * 7.4); grow([x, bedY(x, d), -d], bedN(x, d), 0.8); }
  for (let i = 0; i < 260 * thin; i++) { const d = 299 + R() * 47, x = pathX(-d) + (R() < 0.5 ? -1 : 1) * (1.5 + R() ** 1.3 * 7); put('tuft', [x, bedY(x, d), -d], 0.5 + 0.8 * R(), bedN(x, d), 0.8 + 0.5 * R()); }
  for (let i = 0; i < 230 * thin; i++) { const d = 300 + R() * 45, x = pathX(-d) + (R() - 0.5) * 2 * (R() < 0.6 ? 3.2 : 6.5); put('rubble', [x, bedY(x, d), -d], 0.8 + 0.9 * R(), bedN(x, d), 1); }
  for (let i = 0; i < 34; i++) { const d = 301 + R() * 42, x = pathX(-d) + (R() < 0.5 ? -1 : 1) * (0.9 + R() * 4.5); put('urchin', [x, bedY(x, d), -d], 0.8 + 0.7 * R(), bedN(x, d), 1); }
  for (let i = 0; i < 17; i++) { const d = 301.5 + i * 2.4 + R(), x = pathX(-d) + (R() - 0.5) * 4.4; put('star', [x, bedY(x, d) + 0.01, -d], 0.42 + 0.25 * R(), bedN(x, d), 1); }
  return out;
}

/* ---------------------------------------------------------------- kelp */
/** One plant, ten metres long, hanging down from 0. Every point also knows where its blade is tied to the stem, a number of that blade, and how far out along it it lies. level: 0 close by, 1 further off, 2 far away */
async function kelpShape(level) {
  const s = new Grown(), R = rng(12), fine = !level; s.skin((a, t) => [cos(a * TAU) * 0.019, -t * 10.2, sin(a * TAU) * 0.019], [5, 3, 3][level], [26, 14, 8][level], (a, t) => [-t * 10.2, 0, -1]).wear(0, 0.2, 12);
  for (let i = 0, y = -0.10; y > -10; i++) {
    await rest();
    const a = i * PI + y * 0.30 + (R() - 0.5) * 0.7, l = 0.74 + 0.44 * R(), e0 = 0.75 + 0.45 * R(), e1 = 0.10 - 0.75 * R(), W = 0.068 + 0.034 * R(), id = R(), roll = (R() - 0.5) * 0.9, twist = (R() - 0.5) * 1.1, torn = R() < 0.3 ? 0.15 + 0.4 * R() : 0, ruff = 0.24 + 0.26 * R(), f = 2.2 + 1.5 * R(), n = 14, up = 0.8 + 0.35 * R();
    const pts = [], out = [cos(a), 0, sin(a)], side = [-sin(a), 0, cos(a)]; let x = 0.11, h = 0.075; for (let k = 0; k <= n; k++) { const q = lerp(e0, e1, (k / n) ** 1.2); pts.push([x, h, q]); x += cos(q) * l / n; h += sin(q) * l / n; }
    const at = (t) => { const k = Math.min(n - 1e-6, t * n), j = Math.floor(k), g = k - j; return [0, 1, 2].map((c) => lerp(pts[j][c], pts[j + 1][c], g)); };
    const blade = (v, t) => { const o = (v - 0.5) * 2, end = 1 - torn * (0.35 + 0.65 * Math.abs(noise(v * 4.1 + i * 3.1, i * 1.7))), tt = t * end, [px, py, q] = at(tt), w = W * sin(PI * (0.05 + 0.945 * tt) ** 0.70) ** 0.85, an = roll + twist * tt, u1 = [-sin(q) * out[0], cos(q), -sin(q) * out[2]], wave = level ? 0 : ruff * W * sin(tt * f * TAU + (o > 0 ? 1.9 : 0) + i) * Math.abs(o) ** 1.8 * ss(0, 0.2, t) * ss(1.02, 0.7, t), c = cos(an), z = sin(an); return [0, 1, 2].map((k) => out[k] * px + (k === 1 ? y + py : 0) + (side[k] * c + u1[k] * z) * o * w * up + (u1[k] * c - side[k] * z) * (wave + W * 0.30 * (1 - o * o))); };
    const c = s.t.length / 2; s.skin(blade, [4, 2, 1][level], [18, 7, 4][level], (v, t) => [y, id, 0.06 + 0.94 * t]).wear(c, 1, l * 1.9);
    /* the gas float at the foot of the blade */
    const q = 0.032 + 0.014 * R(), m = unit(out[0], 0.75, out[2]), k = sqrt(1 - m[1] * m[1]); if (level < 2) s.skin((v, t) => { const g = sin(PI * (0.03 + 0.94 * t)) ** 0.75 * q, r = t * 0.150, o = cos(v * TAU) * g, p = sin(v * TAU) * g; return [m[0] * r + side[0] * o - m[1] * out[0] * p, y + m[1] * r + k * p, m[2] * r + side[2] * o - m[1] * out[2] * p]; }, fine ? 7 : 4, fine ? 6 : 3, () => [y, id, -0.5]);
    y -= (0.215 + 0.09 * R()) * lerp(0.8, 1.3, sat(-y / 9));
  }
  return s.geo();
}
const KELPV = `in vec3 position, normal, tag; in vec2 uv; in vec4 aP, aN, aC; out vec3 vP, vN; out vec2 vU; out vec4 vI; ${SUNW}${CHART}
void main(){ float top = aP.y + aP.w, y1 = tag.x, h = 1. + y1 / aP.w, a = uT * .55 + aC.w * 6.3 + aP.z * .12, c = cos(aN.z), s = sin(aN.z), far = max(tag.z, 0.); mat2 m = mat2(c, -s, s, c); vec2 sw = vec2(sin(a - h * 2.6), cos(a * .8 - h * 2.1)) * (.12 + .55 * h) * vec2(1., .5); vec4 st = stirAt(projectionMatrix * (viewMatrix * vec4(aP.x, top + y1, aP.z, 1.))); sw.x += st.x * 1.1 * sat(h * 2.);
  vec3 p = position - vec3(0., y1, 0.), n = normal; p.xz = m * p.xz; n.xz = m * n.xz; float f = uT * 1.3 + tag.y * 40. + aC.w * 9., b = far * far * .20 * sin(f - far * 2.5) + far * st.y * .3; p.y += b * length(p.xz); n.xz -= n.y * b * p.xz / max(length(p.xz), .05); p.x += .05 * far * sin(f * .7) + far * st.x * .25 + far * far * (.08 + .07 * sin(uT * .35 + aP.z * .2)); p.y += (fract(aC.w * 7.13) - .55) * .55 * dot(p.xz, p.xz);
  vP = vec3(aP.x + sw.x, top + y1, aP.z + sw.y) + p; vP.y = min(vP.y, ${(WATER - 0.05).toFixed(2)}); vN = n; vU = uv + vec2(0., tag.y * 7.); vI = vec4(tag.z, tag.y, aC.x, h); gl_Position = projectionMatrix * (viewMatrix * vec4(vP, 1.)); }`;
const kelpF = `in vec3 vP, vN; in vec2 vU; in vec4 vI; uniform sampler2D uSkin; ${LIGHT}
void main(){ vec3 n0 = normalize(vN) * (gl_FrontFacing ? 1. : -1.), V = uEye - vP; float d = length(V); V /= d; bool leaf = vI.x > 0.; vec4 s = leaf ? texture(uSkin, vU) : vec4(.5, .5, .6, 0.); vec3 n = leaf ? bump(n0, vP, vU, (s.xy * 2. - 1.) * .55) : n0;
  float age = fract(vI.y * 7.3 + vI.z), edge = abs(vU.x * 2. - 1.), rib = exp(-edge * edge * 60.); vec3 a = mix(vec3(.10, .13, .035), vec3(.30, .27, .05), age) * (.5 + 1. * s.z); a = mix(a, vec3(.42, .44, .38), s.w * .5); if (!leaf) a = vI.x < -.8 ? vec3(.24, .23, .06) : vec3(.42, .40, .12);
  float thick = leaf ? mix(1.55, .62, ss(.2, .85, s.z)) * (1. - .5 * s.w) * mix(.86, 1.18, ss(.3, 1., edge)) * (1. - .45 * rib) * mix(.8, 1.15, vI.x) : vI.x < -.8 ? .22 : .80; vec3 sun = sunW(vP, SUNW), up = ambW(vec3(0., 1., 0.));
  vec3 c = a * (ambW(n) * 1.4 + sunW(vP, normalize(vec3(n.x, 1., n.z))) * (.35 + .65 * abs(dot(n, SUNW)))); c += mix(vec3(.15, .52, .30), vec3(.34, .50, .13), age * .55) * thick * (up * .9 + sun * .62) * (.28 + .85 * pow(max(dot(-V, normalize(SUNW + vec3(0., 0., -1.2))), 0.), 2.));
  c += a * vec3(1., .95, .9) * threadLight(vP, n) * 1.2 + seaC(reflect(-V, n)) * (leaf ? .05 : .16) + seaC(reflect(-V, n)) * .30 * pow(1. - sat(dot(n, V)), 4.); o = vec4(sea(c, vP, 1.), 1.); }`;

/* ---------------------------------------------------------------- fish */
/** A fish from nose (z .42) to tail. Its points know whether they belong to a fin, and where on it. */
function fishShape(level) {
  const s = new Grown(), fine = !level, high = (t) => 0.100 * sin(PI * (0.004 + 0.992 * t) ** 0.68) ** 0.97 + 0.007;
  s.skin((a, t) => { const h = high(t), c = cos(a * TAU), q = sin(a * TAU); return [q * h * 0.42 * (1 - 0.3 * t), c * h * (c > 0 ? 0.92 : 1.05), 0.42 - t * 0.78]; }, fine ? 14 : 8, fine ? 16 : 8, () => [0, 0]);
  const fin = (f, a, b) => s.skin(f, a, b, (v, t) => [0.2 + 0.8 * t, v]);
  fin((v, t) => { const o = v * 2 - 1, k = Math.abs(o); return [0, o * (0.016 + t * 0.135), -0.340 - t * (0.035 + 0.19 * k ** 1.25)]; }, fine ? 8 : 4, fine ? 3 : 1);
  fin((v, t) => [0, high(0.36 + v * 0.36) * 0.86 + t * 0.060 * (1 - v) ** 0.8 * ss(0, 0.12, v + 0.05), 0.42 - (0.36 + v * 0.36) * 0.78 - t * 0.055], fine ? 7 : 2, fine ? 2 : 1);
  if (fine) {
    fin((v, t) => [0, -high(0.62 + v * 0.22) - t * 0.045 * (1 - v) ** 0.8, 0.42 - (0.62 + v * 0.22) * 0.78 - t * 0.05], 5, 2);
    for (const o of [-1, 1]) { fin((v, t) => { const h = high(0.27) * 0.38; return [o * (h + t * 0.050), -0.030 - v * 0.020 - t * 0.035 * (1 - 0.3 * v), 0.205 - t * 0.125 - v * 0.012]; }, 3, 3); fin((v, t) => [o * (0.012 + t * 0.020), -high(0.42) - t * 0.036 * (1 - 0.5 * v), 0.095 - v * 0.03 - t * 0.055], 2, 2); }
  }
  return s.geo();
}
/* aN: size, a number of its own, what kind it is (0 the whirl, 1 a small one of the reef, 2 a large one), how far it roams. In the whirl aP is four numbers of its own, for the others the place it stays near */
const FISHV = `in vec3 position, normal; in vec2 uv, tag; in vec4 aP, aN, aC; out vec3 vP, vN, vC, vS; out vec2 vU; out vec4 vI; ${SUNW}${CHART}
vec3 swim(vec4 s, float t, out float open1){ float z = -331. + (s.x - .5) * 17. * (.4 + .6 * s.y); float sp = .34 + .16 * s.z; float a = s.w * 6.283 + t * sp + .5 * sin(t * .23 + s.x * 9.) + z * .10; float R0 = mix(1.1, 6.2, pow(s.z, .62)) * sqrt(max(1. - pow((z + 331.) / 10.5, 2.), .02)); vec2 c = vec2(uRayA.x, uRayA.y) + uRayB.xy * (z - uRayA.z) / min(uRayB.z, -.1); vec3 p = vec3(c.x + cos(a) * R0 * 1.35, c.y + sin(a) * R0 * .74 + .3 * sin(t * .7 + s.y * 20.), z + .5 * sin(t * .31 + s.w * 14.)); vec2 off = p.xy - uEye.xy; float ax = p.z - uEye.z; open1 = exp(-ax * ax / 10.); float r = length(off); float want = max(r, 1.35 + r * .35); p.xy = uEye.xy + off / max(r, .05) * mix(r, want, open1); p.y = smax(p.y, textureLod(uOver, chart(p.xz), 2.).x + .55, .9); return p; }
vec3 roam(float t){ float k = aP.x * 3.1 + aP.z, w = aN.w; vec3 h = h31(aN.y * 91.) - .5; vec3 p = aP.xyz + vec3(sin(t * .19 + k), .22 * sin(t * .27 + k * 2.), cos(t * .15 + k * 1.7)) * w; if (aN.z < 1.5) p += h * vec3(1.3, .7, 1.5) + .16 * sin(t * (.9 + h) + h.zxy * 40.); return p; }
void main(){ float o1, o2; bool whirl = aN.z < .5; vec3 a = whirl ? swim(aP, uT, o1) : roam(uT), b = whirl ? swim(aP, uT + .12, o2) : roam(uT + .25); vec4 st = stirAt(projectionMatrix * (viewMatrix * vec4(a, 1.))); vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), sh = (r * st.x + vec3(0., 1., 0.) * st.y) * 1.9; a += sh; vec3 f = normalize(b - (a - sh) + sh * .25), sd = normalize(cross(vec3(0., 1., 0.), f)), up = cross(f, sd);
  /* the front of the body is stiff, the tail does the work */
  float id = whirl ? aP.w * 40. + aP.x * 30. : aN.y * 60., beat = uT * (9. + 4. * aN.y) / (.6 + aN.x * .5) + id - position.z * 5.5, bend = .43 - position.z, roll = .42 * sin(uT * .8 + id), tall = aN.z < .5 ? 1. : aN.z < 1.5 ? 1.35 : 1.9;
  vec3 q = position * vec3(aN.z < 1.5 ? 1. : 1.25, tall, 1.) * aN.x * .62, n = normal / vec3(1., tall, 1.); q.x += sin(beat) * .085 * bend * bend * aN.x; n.z += n.x * .137 * bend * (2. * sin(beat) + 5.5 * bend * cos(beat)); q.xy = rot(roll) * q.xy; n.xy = rot(roll) * n.xy;
  vP = a + sd * q.x + up * q.y + f * q.z; vN = sd * n.x + up * n.y + f * n.z; vS = sd; vC = aC.rgb; vU = uv; vI = vec4(tag, aN.z, aN.y); gl_Position = projectionMatrix * (viewMatrix * vec4(vP, 1.)); }`;
const fishF = `in vec3 vP, vN, vC, vS; in vec2 vU; in vec4 vI; uniform sampler2D uSkin; ${LIGHT}
void main(){ vec3 V = uEye - vP; float d = length(V); V /= d; vec3 n0 = normalize(vN) * (gl_FrontFacing ? 1. : -1.), c; float top = cos(vU.x * 6.283), t = vU.y, lamp = exp(-d * .14) * (1. - uNight), k = vI.z;
  if (vI.x < .1) { float body = ss(.18, .22, t + .03 * top * top); vec2 q = vec2(vU.x * 2., -t * (k < .5 ? 2.6 : k < 1.5 ? 1.6 : 3.4)); vec4 s = mix(vec4(.5, .5, .42, .5), texture(uSkin, q), body); vec3 n = bump(n0, vP, q, (s.xy * 2. - 1.) * .30);
    float dark, bar = 0., shine = 1.; vec3 a; vec2 e2 = vec2(t, abs(vU.x - .5)) - vec2(.088, .290); float e = length(e2 * vec2(1., .72));
    /* silver is a mirror: every scale shows another piece of the water, now and then the sun. Seen at a slant it shows no more than the water behind it */
    vec3 m = normalize(n + (vec3(s.w, fract(s.w * 7.3), fract(s.w * 13.7)) - .5) * .42 * body * ss(7., 2., d)), r = reflect(-V, m);
    if (k < .5) { dark = ss(.34, .66, top + .05 * sin(t * 46. + vI.w * 9.) * ss(5., 2., d) + .10 * (s.w - .5)); a = mix(vec3(.46, .54, .58), vec3(.018, .060, .095), dark); a = mix(a, vec3(.55, .50, .22), exp(-pow((top - .30) / .07, 2.)) * .5 * body); a *= 1. - .6 * step(.4, vI.w) * ss(.16, .10, length(vec2(fract(t * 11. + .3) - .5, (top - .10) * 1.6))) * ss(.24, .28, t) * ss(.85, .55, t); shine = mix(1.35, .20, dark); }
    else if (k < 1.5) { dark = ss(-.1, .7, top); a = mix(vC, vC.brg * .6 + .04, dark * .6); a = mix(a, vec3(.95, .85, .8), ss(-.4, -.95, top) * .5) * .85; shine = .35 * (1. - .7 * dark); }
    else { dark = ss(-.2, .8, top); bar = max(exp(-pow((t - .10) / .030, 2.)), max(exp(-pow((t - .30) / .040, 2.)), .8 * exp(-pow((t - .93) / .05, 2.)))); a = mix(vec3(.50, .54, .52), vec3(.16, .20, .20), dark) * (1. - .88 * bar); shine = .55 * (1. - .7 * dark) * (1. - bar * .8); }
    a *= .70 + .55 * s.z; shine *= mix(.3, 1., ss(.01, .14, t)) * mix(.5, 1., ss(.05, .5, dot(n0, V))); float slit = ss(.012, .0, abs(t + .035 * top * top - .216)) * ss(.98, .7, abs(top));
    c = seaC(r) * shine * (.82 + .9 * (s.w - .5) * ss(9., 3., d)) + vec3(.20, .48, .56) * ss(.42, .90, r.y) * shine * (1. - uNight) + a * (ambW(n) * 1.1 + sunW(vP, n) * vec3(1.6, .85, .75)) + a * vec3(1., .92, .88) * (threadLight(vP, n) * 1.4 + lamp * (.06 + .30 * sat(dot(n, V))));
    c += vec3(.75, 1.2, 1.35) * min(pow(max(dot(r, SUNW), 0.), 14.) * 2., 1.2) * mix(.8, 1.9 * fract(s.w * 5.3), body * ss(8., 3., d)) * shine * (1. - uNight) * ss(.22, .55, dot(n0, V)); c *= 1. - .34 * slit; c *= 1. - .45 * ss(.010, .0, abs(top + .30 - t * 3.)) * ss(.050, .03, t);
    /* the eye: large, a thin ring of silver round a black pupil */
    float up = .5 + .5 * n0.y; vec3 iris = vec3(.40, .42, .36) * (ambW(vec3(0., 1., 0.)) * (.3 + up) + lamp * .25); c = mix(c, iris, ss(.034, .030, e)); c = mix(c, vec3(.002, .004, .008), ss(.020, .017, e)); c += vec3(.8, 1., 1.) * ss(.008, .004, length((e2 - vec2(-.006, .010)) * vec2(1., .72))) * .6 * (1. - .7 * uNight) * ss(6., 2., d); }
  else { float ray = .5 + .5 * sin(vI.y * 6.283 * (k > 1.5 ? 16. : 12.)); ray = mix(.5, ray, ss(.9, .3, fwidth(vI.y) * 14.)); vec3 a = k < .5 ? vec3(.36, .46, .47) : k < 1.5 ? vC * .8 : vec3(.12, .15, .14); a *= (.4 + .9 * ray) * mix(1., .35, ss(.72, 1., vI.x)); c = a * (ambW(n0) * 1.4 + sunW(vP, SUNW) * (.35 + .4 * vI.x) + vec3(1., .92, .88) * (threadLight(vP, n0) + lamp * .3)); c = mix(c, seaC(-V), .22 * (1. - ray) * ss(.2, 1., vI.x) + .06); if (k < .5) c += seaC(reflect(-V, n0)) * .35 * ss(.9, .3, vI.x); }
  o = vec4(sea(c, vP, .9), 1.); }`;

/* ---------------------------------------------------------------- the place */
export const waterSkins = (r, lite) => once('water', () => { const big = lite ? 512 : 1024; return Promise.all([relief(r, 'reef rock', ROCK, { size: big, steep: .024, hollow: 4, deep: 1.3 }), relief(r, 'brain coral', BRAIN, { size: big / 2, steep: .030, hollow: 3, deep: 1.0 }), relief(r, 'polyps', STARS, { size: big / 2, steep: .026, hollow: 3, deep: 1.1 }), relief(r, 'kelp', BLADE, { size: big / 2, steep: .036, hollow: 3, deep: 1.6 }), relief(r, 'fish scales', SCALES, { size: 256, steep: .040, hollow: 3, deep: 1.0 }), relief(r, 'waves', WAVES, { size: 512, steep: .38 })]); });

/** bed: what seabed() in land.js gives, or the promise of it. */
export async function buildWater(bed, lite, r) {
  const group = new THREE.Group(), R = rng(5), big = lite ? 512 : 1024, herds = [];
  const [ROCKS, BRAINS, CUPS, LEAF, SCALY, SWELL] = later(waterSkins(r, lite), 6), [uSand] = later(sandSkin(r, lite)), [uRip] = later(rippleSkin(r, lite)), web = await netOfLight(r, lite);
  const map = () => target(1024, 2048, { format: THREE.RedFormat, depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), from = map(), over = map(), uPass = u(0), un = { ...SEA, uNet: u(web.map), uFrom: u(null), uOver: u(null), uPass };

  /* what is done before every picture: the net of light is drawn, and the reef is sorted by how far away it is */
  const hook = new THREE.Object3D(); let last = ''; hook.isLOD = hook.autoUpdate = true; group.add(hook);
  hook.update = (cam) => { web.draw(); const e = cam.matrixWorld.elements, at = [e[12], e[13], e[14]].map((v) => Math.round(v * 2) / 2), wide = 1 / cam.projectionMatrix.elements[0], key = at.join() + wide; if (key === last) return; last = key; for (const h of herds) h.sort(at, [-e[8], -e[9], -e[10]], [e[0], e[1], e[2]], wide + 0.22); };

  /* sea bed: sand with ripples in the lane, and the slopes of the reef, where sand lies only in the hollows */
  await rest(); const g = grid(lite ? 130 : 190, lite ? 150 : 230), [p, n] = await bed; g.attributes.position.array.set(p);
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); await rest();
  group.add(mesh(g, mat('sea bed', 'in vec3 position, normal; out vec3 vP, vN; void main(){ vP = position; vN = normal; gl_Position = projectionMatrix * (viewMatrix * vec4(position, 1.)); }', `in vec3 vP, vN; uniform sampler2D uRock, uSand, uRip; ${LIGHT}
    void main(){ vec3 n0 = normalize(vN), V = normalize(uEye - vP); vec2 q = vP.xz; vec4 a = tn(q * .9), k = texture(uRock, q * .52), w = texture(uRip, q * vec2(.33, .42) + a.xy * .02), s = texture(uSand, q * 1.05); ${lite ? '' : 'vec4 k2 = texture(uRock, mat2(.8, .6, -.6, .8) * q * 1.9);'}
      float rock = ss(.40, .62, ss(-17.6, -16.3, vP.y + a.x * 1.1) * .9 + (k.z - .5) * .55 + .06), calm = ss(-.35, .25, a.y); vec2 gs = (w.xy * 2. - 1.) * .62 * calm + (s.xy * 2. - 1.) * .30, gr = (k.xy * 2. - 1.) * 1.3 ${lite ? '' : '+ (k2.xy * 2. - 1.) * .7'}; vec3 n = normalize(n0 - vec3(mix(gs, gr, rock), 0.).xzy);
      vec3 ground = vec3(.80, .74, .62) * (.62 + .50 * s.w) * mix(.72, 1.12, w.z) * (1. + .25 * a.x), stone = mix(vec3(.26, .24, .13), mix(vec3(.46, .29, .30), vec3(.42, .38, .29), ss(.48, .60, k.w + a.x * .3)), ss(.28, .40, k.w + a.y * .3)) * (.5 + 1.1 * k.z) ${lite ? '' : '* (.55 + .9 * k2.z)'};
      vec3 al = mix(ground, stone, rock); float oc = open(vP), sh = lit(vP); vec3 L = uEye + vec3(0., 2.4, -.4) - vP; float ld = length(L), lamp = (exp(-ld * .105) + 2.4 * exp(-ld * .55)) * (1. - uNight);
      vec3 co = al * (ambW(n) * oc * mix(vec3(1.), vec3(3., .85, .8), rock) + sunW(vP, n) * sh * mix(vec3(1.), vec3(1.5, .95, .9), rock)) + al * vec3(1., .90, .84) * (threadLight(vP, n) * .8 + lamp * sat(dot(n, L / ld)) * oc * .55); co += seaC(reflect(-V, n)) * pow(1. - sat(dot(n, V)), 4.) * .16 * oc; o = vec4(sea(co, vP, .92), 1.); }`, { uniforms: { ...un, uRock: ROCKS, uSand, uRip } }), 2));

  /* the reef. Two pictures of it from above are taken once, with everything on it */
  const skin = (tex, a, b, sway = 0) => mat('reef', REEFV, reefF(lite), { uniforms: { ...un, uSkin: tex, uA: u(V4(...a)), uB: u(V4(...b)), uSway: u(sway) }, side: THREE.DoubleSide });
  const stone = skin(ROCKS, [.62, 1.5, .55, 1], [0, 0, .5, .1]), cups = skin(CUPS, [1, .9, .5, 0], [.85, .25, .6, .4]), soft = skin(CUPS, [1.6, .9, .5, 0], [.5, .8, .3, .8], .5), arms = skin(CUPS, [.5, .15, 0, 0], [.9, .8, 1, .7], 2.2), weed = skin(LEAF, [1, .4, 0, 0], [.35, .9, .8, .3], 3);
  const KIN = { rock0: stone, rock1: stone, rock2: stone, stag: cups, table: cups, plates: skin(ROCKS, [.7, .6, .8, 0], [.9, .5, .6, .2]), brain: skin(BRAINS, [1.6, 1.2, .0, 0], [0, .1, .8, .3]), mound: skin(CUPS, [1, .9, .4, 0], [.3, .15, .7, .4]), tubes: skin(ROCKS, [1, .8, .6, 0], [.35, .5, .4, .6]), lobes: cups, soft, anemone: arms, fan: skin(CUPS, [1.5, .5, 0, 0], [.35, .6, .3, .6], .8), tuft: weed, cups: skin(CUPS, [1, .5, 0, 0], [1.1, .5, .8, .4]), urchin: skin(CUPS, [1, .5, 0, 0], [.1, .1, 2.5, .1]), star: skin(CUPS, [1, .8, .4, 0], [.3, 0, .8, .2]), rubble: skin(ROCKS, [1, .7, .6, .12], [.8, 0, .4, 0]) };
  const plan = await plant(lite), chart = new THREE.Scene(), eye = new THREE.Camera(), spare = []; chart.matrixWorldAutoUpdate = false;
  for (const kind in plan) {
    const shapes = [], [reach, far] = reachOf(kind, lite); for (let k = 0; k <= reach.length; k++) { await rest(); const s = new Grown(); GROW[kind](s, rng(400 + kind.length * 7 + kind.charCodeAt(0)), !k, k > 1); shapes.push(s.geo()); }
    herds.push(new Herd(group, shapes, KIN[kind], plan[kind], 1, reach, far));
    if (SMALL.includes(kind)) continue; const c = copies(shapes[1], plan[kind].length / 12, {}), buf = new THREE.InstancedInterleavedBuffer(new Float32Array(plan[kind]), 12, 1); ['aP', 'aN', 'aC'].forEach((k, i) => c.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, i * 4))); chart.add(mesh(c, KIN[kind])); spare.push(c);
  }
  const ground = copies(g, 1, { aP: [new Float32Array([0, 0, 0, 1]), 4], aN: [new Float32Array([0, 0, 0, 1]), 4], aC: [new Float32Array(4), 4] }); chart.add(mesh(ground, stone)); spare.push(ground);
  r.setRenderTarget(from); const cooked = r.compileAsync(chart, eye); r.setRenderTarget(null); await cooked; for (const [k, to] of [[1, from], [2, over]]) { uPass.value = k; r.setRenderTarget(to); r.clear(true, true, false); r.render(chart, eye); } uPass.value = 0; un.uFrom.value = from.texture; un.uOver.value = over.texture; r.setRenderTarget(null); spare.forEach((c) => c.dispose());

  /* kelp: two walls with a lane between them */
  const K = []; for (let i = 0; i < 250; i++) { const d = 299 + R() * 72, s = R() < 0.5 ? -1 : 1, x = pathX(-d) + s * (2.7 + R() ** 1.3 * 10), y = bedY(x, d) - 0.3; K.push(x, y, -d, WATER - 0.3 - y - (R() < 0.3 ? R() * 4 : 0), 0, 0); K.push(R() * TAU, 1); const b = R(); K.push(R(), 0, 0, b); }
  const blades = []; for (const level of [0, 1, 2]) { blades.push(await kelpShape(level)); }
  herds.push(new Herd(group, blades, mat('kelp', KELPV, kelpF, { uniforms: { ...un, uSkin: LEAF }, side: THREE.DoubleSide }), K, 4, lite ? [4, 13] : [9, 22], lite ? 34 : 60));

  /* the shoal, small fish over the corals, and a few large ones */
  const F = [], N = lite ? 700 : 1500; for (let i = 0; i < N; i++) F.push(R(), R(), R(), R(), 0.80 + R() * 0.62, R(), 0, 0, 1, 1, 1, 1);
  const Q = [], T = [[.95, .38, .20], [.80, .25, .45], [.95, .62, .18], [.20, .42, .95], [.45, .85, .75]]; for (let i = 0; i < 15; i++) { const d = 304 + i * 2.7 + R() * 1.5, s = i & 1 ? 1 : -1, x = pathX(-d) + s * (2.6 + R() * 2.8), y = Math.max(bedY(x, d) + 1.5, -16.3) + R() * 0.9, hue = T[Math.floor(R() * 5)]; for (let k = 0, m = (lite ? 9 : 18) + R() * 8; k < m; k++) Q.push(x, y, -d, 0.3, 0.24 + R() * 0.12, R(), 1, 0.55, ...hue, R()); }
  for (let i = 0; i < 9; i++) { const d = 307 + i * 4 + R() * 2, s = i & 1 ? 1 : -1; Q.push(pathX(-d) + s * (3.4 + R() * 1.6), -13.8 + R() * 2.6, -d, 1, 1.15 + R() * 0.5, R(), 2, 1.7, 1, 1, 1, R()); }
  await rest(); const fishes = [fishShape(0), fishShape(1)], silver = mat('fish', FISHV, fishF, { uniforms: { ...un, uSkin: SCALY }, side: THREE.DoubleSide }), whirl = new Herd(group, fishes, silver, F, 3, [lite ? 2.2 : 4.5], 99);
  whirl.sort = function (e) { const { rows, sets } = this, at = [0, 0]; for (let i = 0; i < rows.length; i += 12) { const z = e[2] + 331 - (rows[i] - 0.5) * 17 * (0.4 + 0.6 * rows[i + 1]); if (z < -2.5) continue; const k = z < this.reach[0] ? 0 : 1; sets[k].buf.array.set(rows.subarray(i, i + 12), at[k] * 12); at[k]++; } this.show(at); };
  herds.push(whirl, new Herd(group, fishes, silver, Q, 3, [lite ? 4 : 8], 40));

  await rest();
  /* bubbles from the dive. Their skin is a mirror for light that comes at a slant: a bright ring that shows the surface above, and a clear middle */
  const BN = 320, b1 = new Float32Array(BN * 4); for (let i = 0; i < b1.length; i++) b1[i] = R();
  group.add(mesh(copies(grid(1, 1), BN, { aS: [b1, 4] }), mat('bubbles', `in vec3 position; in vec4 aS; out vec2 vU; out vec3 vP; out float vA; void main(){ float t = fract(aS.y + uT * (.10 + .10 * aS.w)), sz = .010 + .045 * pow(aS.w, 6.) + .024 * aS.w * aS.w; float d = 298.5 + aS.x * 16.; vec2 c = uRayA.xy + uRayB.xy * (-d - uRayA.z) / min(uRayB.z, -.1); float a = aS.z * 6.283; float r = .25 + 2.3 * pow(aS.w * aS.x, .5) + .8 * aS.z; vec3 p = vec3(c.x + cos(a) * r + .10 * sin(uT * 3. + aS.z * 30.), -17. + t * 9., -d + sin(a) * 1.2); vec3 rr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); vec2 q = position.xy * 2. - 1.; float flat1 = ss(.03, .10, sz) * .30, w = uT * 5. + aS.x * 30.; vP = p + (rr * q.x * (1. + .06 * sin(w)) + up * q.y * (1. - flat1 - .08 * sin(w + 1.) - .10 * q.x * q.x * sin(w * .7))) * sz; vU = q; vA = ss(0., .1, t) * ss(1., .97, t); gl_Position = projectionMatrix * (viewMatrix * vec4(vP, 1.)); }`,
    `in vec2 vU; in vec3 vP; in float vA; ${DEEP} void main(){ float r = length(vU); if (r > 1.) discard; vec3 I = normalize(vP - uEye), rr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), n = normalize(rr * vU.x + up * vU.y - I * sqrt(max(1. - r * r, 0.)));
      float ring = ss(.66, .80, r), edge = ss(1., .93, r); vec3 m = reflect(I, n), t = refract(I, n, 1.33); vec3 c = mix(seaC(m), seaC(I), .3) * 1.25 + vec3(.55, 1., 1.05) * pow(max(m.y, 0.), 3.) * .9 * (1. - .7 * uNight); c = mix(seaC(t) * .55 + vec3(.10, .34, .42) * ss(.45, 1., vU.y + r * .4), c, ring); c += vec3(1.1, 1.5, 1.5) * (ss(.13, .03, length(vU - vec2(-.30, .52))) + .5 * ss(.08, .02, length(vU - vec2(.26, -.58)))) * (1. - .6 * uNight);
      float a = mix(.14 + .45 * ss(.35, 1., vU.y), .80, ring) * edge * vA; o = vec4(sea(c, vP, .8) * a, a); }`, { uniforms: un, blend: 'over' }), 20));

  await rest();
  /* the surface from below. Towards the end the lights of a city already dance in it. */
  const lid = new THREE.Group(); lid.add(mesh(grid(60, 60, (t) => { const s = t * 2 - 1; return Math.sign(s) * Math.abs(s) ** 1.7 * 0.5 + 0.5; }), mat('surface from below', `in vec3 position; out vec3 vP; void main(){ vec2 q = position.xy * 2. - 1.; vP = vec3(uEye.x + q.x * 70., ${H2O}, uEye.z - 26. + q.y * 48.); vP.y += .07 * sin(vP.x * 1.1 + uT * 1.3) + .06 * sin(vP.z * 1.7 - uT * 1.6); gl_Position = projectionMatrix * (viewMatrix * vec4(vP, 1.)); }`,
    `in vec3 vP; uniform sampler2D uSkin; ${DEEP} float wv(vec2 p){ return tn(p * .55 + vec2(uT * .11, uT * .08)).x + .55 * tn(p * 1.3 - vec2(uT * .17, uT * .06)).y + .26 * tn(p * 3.1 + vec2(uT * .2, -uT * .15)).x; }
    void main(){ vec2 p = vP.xz; vec4 st = stirAt(uVP * vec4(vP, 1.)); p += st.xy * .5; float e = .07, h = wv(p); vec2 fine = (texture(uSkin, p * .62 + vec2(uT * .05, uT * .03)).xy + texture(uSkin, p.yx * .97 - vec2(uT * .04, uT * .06)).yx - 1.) * .16; vec3 n = normalize(vec3(-(wv(p + vec2(e, 0.)) - h) / e * .20 - fine.x, -1., -(wv(p + vec2(0., e)) - h) / e * .20 - fine.y)); vec3 I = normalize(vP - uEye); vec3 T = refract(I, n, 1.33); vec3 c; float d = distance(uEye, vP); vec3 rf = seaC(reflect(I, n)) * .9;
      float cosI = -dot(I, n), ct = 1. - 1.7689 * (1. - cosI * cosI); if (ct <= 0.) c = rf; else { float F = pow(1. - sat(dot(-I, n) * -1.), 3.); vec3 day = mix(vec3(.10, .62, .80), vec3(.85, 1.25, 1.2), pow(max(dot(T, SUNW), 0.), 5.)) * (.75 + .8 * sat(h)); day += vec3(3., 3.6, 3.2) * pow(max(dot(T, SUNW), 0.), 60.); vec2 k = vec2(T.x, T.y) / max(-T.z, .12); vec3 city = vec3(.014, .013, .075) + vec3(.13, .11, .62) * exp(-k.x * k.x * 9.) * exp(-max(k.y, 0.) * .5); for (int i = 0; i < 9; i++) { float q = float(i), x0 = (h11(q * 3.1 + 1.) - .5) * 3.2; x0 += sign(x0) * .16; float g = exp(-pow((k.x - x0) * (5. + 7. * h11(q + 40.)), 2.)) * ss(2.4 * h11(q + 9.) + .5, .0, k.y) * (.55 + .45 * sin(k.y * 26. * h11(q + 3.) + q)); city += mix(mix(vec3(.24, .26, 1.25), vec3(1.5, .72, .26), step(.62, h11(q + 17.))), vec3(.10, .75, .95), step(.86, h11(q + 23.))) * g * .75; }
        c = mix(rf, mix(day, city, uNight), ss(.0, .62, sqrt(ct)) * (1. - .15 * F)); }
      float f = exp(-d * .035); c = mix(seaC(I), c, f); o = vec4(c, 1.); }`, { uniforms: { ...un, uSkin: SWELL }, side: THREE.DoubleSide }), 5));
  const back = sky('sea', `${DEEP} void main(){ o = vec4(seaC(normalize(vDir)), 1.); }`, SEA);
  return { group, lid, sky: back };
}
