/*
 * Place 7, violet. Up through the clouds and over a saddle into a wide valley: northern lights, a frozen lake that mirrors
 * them, one cabin on its shore. The mountains are drawn once on the graphics card as a map of heights, with their shadows,
 * and then used as ground. The lights are thin sheets standing in the sky; for every direction we look up where the view
 * crosses one. That small picture is also what the ice reflects.
 */
import { THREE } from '../../engine/three.js';
import { clamp, lerp, rng, smooth as ss } from '../../engine/math.js';
import { G, u, V4, mat, mesh, copies, grid, Pass, target, drawn, sky, uInv, turns, relief } from './kit.js';
import { gn, fbm, ridge, half } from './noise.js';
import { NIGHTC } from './city.js';
import { HOME, pathX, spline } from './path.js';
import { FRONT, PANE, APEX, SLOPE } from './cabin.js';
import { boulder, snowSkin, once, later } from './skins.js';
const rest = turns(8);

export const NORTH = { uRise: u(1), uSky: u(null), uLand: u(null), uShade: u(null), uRim: u(null) };
export const FLOOR = HOME.y - 1.1, LAKE = 49.5;               // the snow in front of the cabin, and the ice
const f1 = (v) => v.toFixed(3), KEYV = [-0.66, 0.60, -0.20].map((v) => v / Math.hypot(0.66, 0.60, 0.20));
export const NORTHL = `
uniform sampler2D uSky;
const vec3 KEY = vec3(${KEYV.map(f1)});
vec2 dome(vec3 d){ return vec2(atan(d.x, -d.z) / 3.84 + .5, pow(sat(asin(clamp(d.y, 0., 1.)) / 1.5708), .6)); }
vec3 violet(vec3 d){ float y = d.y, a = .55 + .45 * sat(-d.z); vec3 c = mix(vec3(.088, .036, .235), vec3(.0085, .0055, .044), ss(-.02, .50, y)); return c + vec3(.46, .125, .52) * exp(-abs(y - .015) * 8.) * .34 * a; }
vec3 skyV(vec3 d){ return violet(d) + textureLod(uSky, dome(d), 0.).rgb * ss(-.01, .015, d.y); }
/* the air: a thin haze everywhere, mist in banks over the valley floor, and a thinner one that lies on the ice */
float lying(vec3 a, float dy, float d, float y0, float h){ float k = dy / h; return d * exp(-max(a.y - y0, 0.) / h) * (abs(k) < .001 ? 1. : (1. - exp(-k)) / k); }
vec3 far(vec3 c, vec3 p){ vec3 w = p - uEye; float d = length(w); vec3 dir = w / d; float m = sat(.5 + .9 * tnl(p.xz * .0052 + uT * vec2(.010, .003), 0.).x + .4 * tnl(p.xz * .017 + uT * vec2(.022, .0), 0.).y), f = 1. - exp(-d * .00034 - lying(uEye, w.y, d, 50., 26.) * (.00045 + .0014 * m) - lying(uEye, w.y, d, 49.5, 3.2) * (.0012 + .0046 * m)); vec3 a = violet(normalize(vec3(dir.x, .035, dir.z))) * 1.05 + vec3(.060, .020, .115); return mix(c, a, sat(f)); }`;

/* the ground plan bends: fine where we fly, coarse far away. s, t in 0..1 to metres and back */
const ZA = -700, ZB = -1560, ZC = -3300, TB = 0.74;
const PLAN = `uniform sampler2D uLand, uShade;
float xOf(float s){ s = s * 2. - 1.; float a = abs(s); return sign(s) * (a * 70. + pow(a, 2.8) * 1500.); }
float zOf(float t){ return t < ${TB} ? mix(${ZA}., ${ZB}., t / ${TB}) : mix(${ZB}., ${ZC}., pow((t - ${TB}) / ${f1(1 - TB)}, 1.4)); }
vec2 planOf(vec2 p){ float X = abs(p.x), s = min(X / 70., pow(X / 1500. + 1e-9, .357143)); for (int i = 0; i < 4; i++) s -= (s * 70. + pow(s, 2.8) * 1500. - X) / (70. + 4200. * pow(s, 1.8)); float t = p.y > ${ZB}. ? (p.y - ${ZA}.) / ${f1(ZB - ZA)} * ${TB} : ${TB} + ${f1(1 - TB)} * pow((p.y - ${ZB}.) / ${f1(ZC - ZB)}, .714286); return vec2(sign(p.x) * s * .5 + .5, t); }
float landAt(vec2 p){ vec4 l = textureLod(uLand, planOf(p), 0.); return l.x + l.w + 50.; }`;
const sOf = (x) => { let a = 0, b = 1; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (m * 70 + m ** 2.8 * 1500 < Math.abs(x)) a = m; else b = m; } return 0.5 + Math.sign(x) * (a + b) / 4; }, tOf = (z) => (z > ZB ? (z - ZA) / (ZB - ZA) * TB : TB + (1 - TB) * ((z - ZB) / (ZC - ZB)) ** (1 / 1.4));
const xOf = (s) => { s = s * 2 - 1; const a = Math.abs(s); return Math.sign(s) * (a * 70 + a ** 2.8 * 1500); }, zOf = (t) => (t < TB ? lerp(ZA, ZB, t / TB) : lerp(ZB, ZC, ((t - TB) / (1 - TB)) ** 1.4));

/* the light on everything in the valley: from the curtains to the left, in patches that wander; blue from the whole sky, pink from the far horizon */
const LAMP = `
const mat2 WIND = mat2(.740, -.673, .673, .740), GUST = mat2(.598, -.801, .801, .598), LULL = mat2(.878, -.479, .479, .878);
vec3 keyAt(vec2 p){ float b = .13 + 1.12 * ss(-.30, .46, tnl(p * .0075 + vec2(uT * .006, -uT * .003), 0.).x + .35 * tnl(p * .021 - uT * .004, 0.).y); return mix(vec3(.40, .24, .92), vec3(.66, .27, .84), b) * 1.12 * b * (1. + .10 * sin(uT * .45) * sin(uT * .27 + 1.)) * mix(.62, 1., ss(14., 90., length(p - vec2(0., -1488.)))); }
vec3 skyAt(vec3 n){ return vec3(.030, .032, .190) * (.35 + .65 * n.y) + vec3(.054, .045, .270) * max(dot(n, vec3(.62, .55, .56)), 0.) + vec3(.26, .055, .193) * pow(max(dot(n, vec3(.0496, .4467, -.8933)), 0.), 2.); }`;

/* the big shapes, in plain code: valley floor, shore, slopes, far range */
const up = (l) => spline(l.sort((a, b) => a[0] - b[0]));
const bed = up([[-690, 36], [-760, 82], [-835, 113], [-880, 108], [-960, 82], [-1060, 62], [-1150, 52.5], [-1200, LAKE], [-1330, LAKE], [-1450, LAKE + 0.2], [-1480, FLOOR], [-1530, FLOOR + 0.4], [-1620, 55], [-1800, 70], [-2100, 98], [-2600, 128], [-3300, 150]]), room = up([[-690, 60], [-835, 44], [-960, 62], [-1080, 92], [-1200, 122], [-1330, 132], [-1450, 104], [-1560, 86], [-1800, 120], [-2300, 190], [-3300, 300]]);
export function valley(x, z) {
  const warp = 80 * gn(x * 0.0041 + 3, z * 0.0041), s = Math.abs(x + 8 * gn(z * 0.006, 7)), W = room(z), out = Math.max(0, s - W + 26 * gn(x * 0.012 + 9, z * 0.012)), side = 1 - Math.exp(-((out / 250) ** 1.45));
  const r = ridge((x + warp) * 0.0027 + 5.3, (z + warp * 0.6) * 0.0027 + 2.2, 4), back = ss(-1720, -2450, z);
  const e = clamp(1 - ((z + 1322) / 138) ** 2, 0, 1), shore = s - (84 * Math.sqrt(e) + 15 * gn(z * 0.021, Math.sign(x) * 5) - (e <= 0 ? 60 : 0)), h = Math.max(LAKE, bed(z)) + side * (46 + 390 * r ** 1.25) * lerp(0.72, 1, ss(-880, -1100, z)) + back * (6 + 300 * r ** 2.3) + 0.03 * s * ss(0, 60, s);
  const home = Math.exp(-((x / 26) ** 4) - (((z + 1494) / 34) ** 4)), y = LAKE + (h - LAKE) * ss(-2, 34, shore) + 1.1 * ss(-1, 7, shore); return [lerp(shore < 0 ? LAKE : y, FLOOR, home * ss(-3, 6, shore)), shore, Math.max(side, back * 0.75)];
}
export const snowY = (x, z) => valley(x, z)[0];

/* rock from the side: columns of blocks, split by cracks, and beds that jut out one above the other. y is up */
const CRAG = `
vec3 block(vec2 p, vec2 n, float s){ p *= n; vec2 i = floor(p), f = p - i, id = i, d = vec2(0.); float a = 9., b = 9.;
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 q = vec2(x, y), e = f - q - rh(i + q, n, s); float l = dot(e, e); if (l < a) { b = a; a = l; id = i + q; d = e; } else if (l < b) b = l; }
  vec2 k = rh(id, n, s + 5.); return vec3(k.x + dot(d, rh(id, n, s + 9.) * 2. - 1.) * .8, ss(.0, .13, sqrt(b) - sqrt(a)), k.y); }
vec4 skin(vec2 p){
  vec2 q = p + .022 * vec2(rn(p, vec2(6.), 1.), rn(p, vec2(6.), 2.)) + .007 * vec2(rn(p, vec2(23.), 3.), rn(p, vec2(23.), 4.));
  vec3 a = block(q, vec2(9., 5.), 1.), b = block(q, vec2(23., 15.), 2.), c = block(q, vec2(61., 44.), 3.); float y = q.y * 13. + 1.1 * rn(p, vec2(4., 13.), 5.), bed = fract(y), some = ss(-.15, .25, rn(p, vec2(5., 4.), 6.));
  float h = .46 * a.x + .25 * b.x + .12 * c.x + .10 * a.y + .07 * b.y + .035 * c.y + .20 * some * (1. - bed) * ss(.0, .10, bed) + .055 * rf(p, vec2(90.), 3, 7.);
  return vec4(h, .5 * a.z + .3 * b.z + .2 * c.z + .35 * rn(p, vec2(31., 4.), 8.), 0., 0.); }`;
/* snow the wind has worked on, here it blows along x: long tongues of crust, blunt where they meet the wind and thin towards the end, with smooth places between; ripples here and there, and the grain */
const DRIFT = `
float tongue(vec2 p, vec2 n, float s){ vec2 q = p * n, i = floor(q); float m = 0.; for (int y = -1; y < 2; y++) for (int x = -2; x < 2; x++) { vec2 o1 = i + vec2(x, y), r = rh(o1, n, s), k = rh(o1, n, s + 4.), d = q - o1 - r; float e = d.y / (.34 + .42 * k.x), f = d.x + e * e * .42; m = max(m, ss(.0, .07, f) * sat(1. - f / (.9 + .8 * k.y)) * sat(1. - e * e) * (.45 + .55 * k.x)); } return m; }
vec4 skin(vec2 p){
  vec2 w = p + .030 * vec2(rn(p, vec2(6.), 1.), rn(p, vec2(6.), 2.)) + .010 * vec2(rn(p, vec2(23.), 3.), rn(p, vec2(23.), 4.)); float a = tongue(w, vec2(3., 9.), 5.), b = tongue(w, vec2(8., 26.), 9.), c = tongue(w, vec2(19., 57.), 13.);
  float q = p.x * 40. + 2.2 * rn(p, vec2(4.), 11.) + .8 * rn(p, vec2(9., 13.), 12.), r = fract(q), wave = r < .7 ? r / .7 : (1. - r) / .3; wave *= wave * (3. - 2. * wave);
  b *= ss(-.22, .12, rn(p, vec2(3., 2.), 14.)); c *= ss(-.12, .20, rn(p, vec2(4., 3.), 15.)); float h = .34 * a + .18 * b * (1. - .4 * a) + .06 * c + .018 * wave * ss(-.08, .28, rn(p, vec2(3., 4.), 13.)) + .12 * rf(p, vec2(4.), 4, 21.) + .008 * rn(p, vec2(340.), 25.);
  return vec4(h, .5 + .5 * rn(p, vec2(350.), 26.) + .4 * rn(p, vec2(190.), 27.), 0., 0.); }`;
/* ice from above. x: cracks, y: a fine net of them and small bubbles, z: large flat bubbles that froze on their way up, w: milky places */
const ICE = `
vec4 skin(vec2 p){ float big = 0.; vec2 w = p + .020 * vec2(rn(p, vec2(5.), 50.), rn(p, vec2(5.), 51.)) + .006 * vec2(rn(p, vec2(21.), 52.), rn(p, vec2(21.), 53.));
  for (int i = 0; i < 5; i++) { vec2 k = i == 0 ? vec2(1., 1.) : i == 1 ? vec2(-2., 1.) : i == 2 ? vec2(0., 2.) : i == 3 ? vec2(3., 1.) : vec2(1., -2.); float s = 3.1 * float(i) + 1., f = abs(fract(dot(p, k) + h11(s) + .16 * rn(p, vec2(3.), s) + .05 * rn(p, vec2(11.), s + 1.) + .016 * rn(p, vec2(37.), s + 2.)) - .5) / length(k); big = max(big, (ss(.0034, .0008, f) + .22 * ss(.020, .0, f)) * ss(-.12, .12, rn(p, vec2(4.), s + 40.)) * (.45 + .55 * h11(s + 3.))); }
  vec4 c = rc(w, vec2(9.), 54.), e = rc(w, vec2(31.), 55.), b = rc(p, vec2(90.), 60.), d = rc(p + .004 * vec2(rn(p, vec2(60.), 64.), rn(p, vec2(60.), 65.)), vec2(21.), 61.); float net = max(ss(.028, .004, c.y - c.x) * ss(-.05, .20, rn(p, vec2(5.), 57.)), .6 * ss(.05, .01, e.y - e.x) * ss(.05, .30, rn(p, vec2(6.), 58.)));
  float some = ss(-.02, .22, rn(p, vec2(4.), 62.) + .4 * rn(p, vec2(13.), 63.)), r1 = .08 + .20 * b.z * b.z, r2 = .10 + .36 * d.z * d.z;
  return vec4(big, max(net, step(.45, b.w) * ss(r1, r1 * .75, b.x) * some * .8), step(.30, d.w) * ss(r2, r2 * .88, d.x) * (.40 + .60 * ss(r2 * .15, r2 * .95, d.x)) * some, .5 + rf(p, vec2(4.), 5, 70.)); }`;

/**
 * The ground is a patchwork: every patch has the same number of cells, small ones where we fly low, larger ones far away, so
 * that a crest never shows its corners. Only the patches in view are drawn. b: the plan heights, for how tall a patch is.
 */
function quilt(b, BW, BH, nx, nz, k) {
  const wet = (x, z) => valley(x, z)[1] < -4;
  const cuts = (at, end, n, step) => { const l = [at]; while (l.at(-1) < end - 1) { const v = l.at(-1); l.push(Math.min(end, v + n * step(v))); } return l; };
  const X = cuts(0, 1570, nx, (x) => k * Math.max(0.6, x < 850 ? x / 105 : 13)), Z = cuts(700, 3300, nz, (z) => k * (z < 860 ? 1.7 : z < 1440 ? 2.5 : z < 1512 ? 0.8 : z < 1800 ? 3.2 : z < 2600 ? 6.5 : 15));
  const all = [], box = []; X[X.length - 1] = 1569.99;
  for (let j = 0; j < Z.length - 1; j++) for (let i = 0; i < X.length - 1; i++) for (const side of [-1, 1]) {
    const x0 = side < 0 ? -X[i + 1] : X[i], x1 = side < 0 ? -X[i] : X[i + 1], q = [sOf(x0), tOf(-Z[j]), sOf(x1), tOf(-Z[j + 1])]; let lo = 1e9, hi = -1e9;
    for (let y = Math.max(0, Math.floor(q[1] * BH - 1.5)); y <= Math.min(BH - 1, Math.ceil(q[3] * BH + .5)); y++) for (let x = Math.max(0, Math.floor(q[0] * BW - 1.5)); x <= Math.min(BW - 1, Math.ceil(q[2] * BW + .5)); x++) { const h = b[y * BW + x]; if (h < lo) lo = h; if (h > hi) hi = h; }
    if (hi < LAKE + 0.01 && x0 * x1 >= 0 && wet(Math.max(Math.abs(x0), Math.abs(x1)) * (side), -Z[j]) && wet(Math.max(Math.abs(x0), Math.abs(x1)) * side, -Z[j + 1])) continue;       // under the ice
    all.push(...q); box.push(x0, lo - 22, -Z[j + 1], x1, hi + 48, -Z[j]);
  }
  return { all: new Float32Array(all), box, n: all.length / 4 };
}
/** Writes the pieces that a camera sees into a list, near ones first. m: projection times view. */
function inView(q, m, to) {
  const e = m.elements, P = []; for (const [r, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1]]) P.push([e[3] + s * e[r], e[7] + s * e[4 + r], e[11] + s * e[8 + r], e[15] + s * e[12 + r]]);
  let n = 0; for (let i = 0; i < q.n; i++) { const o = i * 6; let ok = true; for (const [a, b, c, d] of P) if (a * q.box[a > 0 ? o + 3 : o] + b * q.box[b > 0 ? o + 4 : o + 1] + c * q.box[c > 0 ? o + 5 : o + 2] + d < 0) { ok = false; break; } if (ok) { for (let k = 0; k < 4; k++) to[n * 4 + k] = q.all[i * 4 + k]; n++; } }
  return n;
}

/* needles: left half a bough from above, right half twigs that hang down */
const twigs = () => drawn(512, 256, async (x, w, h) => {
  const R = rng(31); x.clearRect(0, 0, w, h); x.lineCap = 'round';
  const hair = (a, b, q, l, wide) => { x.strokeStyle = `rgb(${70 + R() * 185 | 0},0,0)`; x.lineWidth = wide; x.beginPath(); x.moveTo(a, b); x.lineTo(a + Math.cos(q) * l, b + Math.sin(q) * l); x.stroke(); };
  const twig = (a, b, q, l, n) => { for (let d = 0; d < l; d += 2.8) { for (const s of [-1, 1]) hair(a, b, q + s * (0.5 + R() * 0.4), n * (0.7 + 0.5 * R()) * (1 - 0.4 * d / l), 1.8); a += Math.cos(q) * 2.8; b += Math.sin(q) * 2.8; q += (R() - 0.5) * 0.05; } };
  const half = async (x0, make) => { x.save(); x.beginPath(); x.rect(x0, 0, 254, h); x.clip(); await make(); x.restore(); };
  await half(0, async () => { twig(0, 128, 0, 248, 13); for (let i = 0; i < 24; i++) { await rest(); for (const s of [-1, 1]) twig(i * 9.6 + R() * 5, 128, s * (1.12 - 0.012 * i + R() * 0.2), 112 + R() * 26, 11); } });
  await half(258, async () => { for (let i = 0; i < 30; i++) { await rest(); twig(260 + i * 8.6, -2, Math.PI / 2 + (R() - 0.5) * 0.4, 90 + R() * 160, 10); } });
});
/* how wide, how many tiers, how many gaps, how much snow, how far the boughs hang, where the top broke off, boughs in a tier, how far it leans */
const FIRS = [[0.225, 21, 0.04, 1, 0.80, 1, 9, 0], [0.158, 25, 0.04, 1.1, 1.05, 1, 8, 0.02], [0.250, 19, 0.10, 0.9, 0.70, 1, 10, -0.02], [0.190, 23, 0.07, 1, 0.90, 1, 9, 0.08], [0.215, 21, 0.13, 1, 0.75, 0.80, 9, 0], [0.250, 12, 0.02, 1.2, 0.80, 1, 9, 0.03], [0.125, 27, 0.04, 1.2, 1.30, 1, 7, -0.06], [0.155, 26, 0.46, 0.7, 0.60, 0.92, 6, 0.05]], TILT = 0.2793;
/**
 * A fir is built once, bough by bough: a fan of needles, twigs hanging from it, a pillow of snow on top. Eight different ones, in the
 * light of this sky, are photographed from five heights. The photographs stand in the valley and always turn to the camera.
 * In the picture: red the light from the left, green the pink from behind, blue the light of the whole sky. The last kind is a dead one.
 */
async function firs(r, lite) {
  const k = lite ? 1 : 2, how = { type: THREE.UnsignedByteType }, atlas = target(2048 * k, 1024 * k, { ...how, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 }), photo = target(512 * k, 1024 * k, { ...how, depthBuffer: true }), dark = target(512 * k, 512 * k, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const pos = [], ix = [], sheet = (nt, ns, s0, part) => { const b = pos.length / 3; for (let j = 0; j <= ns; j++) for (let i = 0; i <= nt; i++) pos.push(i / nt, s0 + (1 - s0) * j / ns, part); for (let j = 0; j < ns; j++) for (let i = 0; i < nt; i++) { const a = b + j * (nt + 1) + i, c = a + nt + 1; ix.push(a, a + 1, c, a + 1, c + 1, c); } };
  sheet(6, 4, -1, 0); for (const p of [1, 2, 3]) sheet(6, 1, 0, p); sheet(9, 10, -1, 4); const one = new THREE.BufferGeometry(); one.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); one.setIndex(ix);
  const m = mat('fir', `in vec3 position; in vec4 aA, aB; out vec3 vP, vN; out vec4 vQ; uniform mat4 uCam; uniform float uLean;
    vec3 at(float t, float s, float part){ t = sat(t); float L = aA.z, sd = aA.w * 91., c = cos(s * PI), z = sin(s * PI), b = gn(aB.x > .5 ? vec3(c, t * 6., z + sd) : vec3(t * L * 46. + sd, c * 1.4, z * 1.4 + sd)); vec3 p;
      if (aB.x > .5) { float q = aB.z * (1. - t * aB.w); if (aB.x > 1.5) q *= (.5 + 1.2 * sat(.5 + b)) * sqrt(sat((1. - t) * 9.)); p = vec3(c * q, aA.x + L * t, z * q); }
      else { float u = t, young = ss(.66, 1., aA.x), sag = aB.y * (1. - .75 * young); if (part > 3.5) t = .05 + .79 * t; float f = pow(t, .5) * pow(1. - t, .75) * 1.9, W = L * aB.z * f, x = L * t * (1. - .20 * sag * t), y = aA.x + L * t * (mix(.16, .50, young) - .70 * sag * t);
        if (part < .5) p = vec3(x - abs(s) * W * .25, y - .30 * s * s * W, s * W);
        else if (part < 3.5) { float q = (part - 2.) * .6; p = vec3(x, y - .30 * q * q * W - s * (L * (.30 - .16 * t) + .005) * min(f, 1.) * (.6 + .8 * fract(sd * 3.7 + part * .37)) * min(aB.z * 2.6, 1.), q * W + .12 * W * sin(t * 13. + sd + part)); }
        else { b = .70 + 1.15 * b; float T = aB.w * (L * .13 + .0042) * pow(u, .45) * pow(1. - u, .40) * b * 1.25; p = vec3(x, y - .30 * z * z * W + (c > 0. ? c : c * .3) * T, z * (W * (.27 + .30 * b) + .0016)); }
        p.xz = vec2(cos(aA.y), sin(aA.y)) * p.x + vec2(-sin(aA.y), cos(aA.y)) * p.z; }
      p.x += uLean * p.y * p.y; return p; }
    void main(){ vec3 q = position; float e = q.x > .5 ? -.012 : .012, k = q.y > .5 ? -.012 : .012; vP = at(q.x, q.y, q.z); vN = cross(at(q.x, q.y + k, q.z) - vP, at(q.x + e, q.y, q.z) - vP) * (e * k > 0. == aB.x > .5 ? -4e4 : 4e4); vQ = vec4(q, aB.x > .5 ? aB.x : min(aB.w * .3, .49)); gl_Position = aB.x > .5 && q.z < 3.5 ? vec4(2., 2., 2., 1.) : uCam * vec4(vP, 1.); }`,
  `in vec3 vP, vN; in vec4 vQ; uniform sampler2D uTwig, uDark; uniform mat4 uLamp; uniform float uPlain, uWide, uLean;
    void main(){ vec3 n = normalize(vN + vec3(0., 1e-5, 0.)), g = vec3(gn(vP * 75.), gn(vP * 75. + 9.), gn(vP * 75. + 17.)); float al = .82;
      if (vQ.z < 3.5) { vec4 t = texture(uTwig, vQ.z < .5 ? vec2(vQ.x * .49, vQ.y * .5 + .5) : vec2(.51 + .48 * vQ.x, 1. - vQ.y)); if (t.a < .5) discard; if (!gl_FrontFacing) n = -n; al = .022 + .055 * t.r; if (vQ.z < .5 && n.y > 0.) al = mix(al, .78, ss(.78, .50, abs(vQ.y) + .55 * g.x + .30 - vQ.w) * ss(1., .84, vQ.x + .15 * g.y)); }
      else if (vQ.w == 1.) al = .045; else { n = normalize(n + g * .55); al = mix(al, .04, max(ss(.34, .50, abs(vQ.y) + g.x * .30), ss(.24, .34, gn(vP * vec3(150., 50., 150.)) + .70 * abs(vQ.y) - .16)) * step(vQ.w, .5)); }
      if (uPlain > .5) { o = vec4(gl_FragCoord.z); return; }
      vec3 q = (uLamp * vec4(vP + n * .005, 1.)).xyz * .5 + .5; vec2 e = 1.2 / vec2(textureSize(uDark, 0)); float lit = 0.; for (int i = 0; i < 9; i++) lit += step(q.z - .003, textureLod(uDark, q.xy + e * vec2(i % 3 - 1, i / 3 - 1), 0.).r) / 9.;
      float y = sat(vP.y), out1 = length(vP.xz - vec2(uLean * y * y, 0.)) / (uWide * pow(max(1. - y, .03), .92)), white = ss(.10, .50, al), ao = mix(mix(.20, .62, white), 1., ss(.15, mix(.95, .70, white), out1)) * mix(.62 + .38 * n.y, 1., white * .5), dl = dot(n, vec3(${KEYV.map(f1)}));
      /* snow lets some light through: it is never as dark on its far side as needles are */
      o = vec4(sat(al * vec3(mix(max(dl, 0.), sat((dl + .22) / 1.22), white) * mix(lit, .46 + .54 * lit, white) + .05 * lit, pow(max(dot(n, vec3(.0496, .4467, -.8933)), 0.), 2.) * ao, (.35 + .65 * n.y + 1.4 * max(dot(n, vec3(.62, .55, .56)), 0.)) * ao * .55)), 1.); }`,
  { uniforms: { uCam: u(new THREE.Matrix4()), uLamp: u(new THREE.Matrix4()), uLean: u(0), uPlain: u(0), uWide: u(0.2), uTwig: u(null), uDark: u(null) }, side: THREE.DoubleSide }), U = m.uniforms, sc = new THREE.Scene(), eye = new THREE.Camera(), q = mesh(one, m); sc.add(q);
  const fold = new Pass('photograph', 'uniform sampler2D t; uniform float k; void main(){ vec2 e = k / vec2(textureSize(t, 0)); o = (textureLod(t, v + e, 0.) + textureLod(t, v - e, 0.) + textureLod(t, v + vec2(e.x, -e.y), 0.) + textureLod(t, v - vec2(e.x, -e.y), 0.)) * .25; }', { t: u(photo.texture), k: u(0.5) });
  const shapes = FIRS.map(([wide, tiers, gap, snow, hang, top, per], j) => { const R = rng(71 + j * 13), A = [0, 0, top * 0.985, R(), top < 1 ? top * 0.95 : 0.93, 0, top < 1 ? 0.055 : 0.07, R()], B = [1, 0, 0.0115, j < 7 && top < 1 ? 0.45 : 0.88, 2, 0, j === 7 ? 0.004 : top < 1 ? 0.012 : 0.0042, 0.6]; let turn = R() * 6;
    for (let i = 0; i < tiers; i++) { const t = i / (tiers - 1), n = Math.round(per * (0.55 + 0.45 * (1 - t))), far1 = 0.84 + 0.30 * R(); turn += R() * 3; for (let c = 0; c < n; c++) { const y = 0.03 + 0.93 * (1 - (1 - t) ** 1.3) + (R() - 0.5) * 0.5 / tiers, L = (wide * Math.max(1 - y, 0) ** 0.92 + 0.007) * far1 * (j === 7 ? 0.25 + 1.1 * R() : 0.80 + 0.36 * R()), k1 = R(), k2 = R(), k3 = R(), k4 = R(); if (y > top - 0.03 || k1 < gap) continue; A.push(y, turn + (c + 0.6 * (k2 - 0.5)) * 6.2832 / n, L, k3); B.push(0, hang * (0.75 + 0.5 * k4), j === 7 ? 0.05 : 0.38 + 0.14 * k1, snow * (0.35 + 1.05 * k3)); } }
    return copies(one, A.length / 4, { aA: [new Float32Array(A), 4], aB: [new Float32Array(B), 4] }); });
  q.geometry = shapes[0]; r.setRenderTarget(photo); const done = r.compileAsync(sc, eye); r.setRenderTarget(null); U.uTwig.value = await twigs(); await Promise.all([done, fold.cook(r, atlas)]);
  /* the camera of the lights: straight down their way, the whole tree in its picture */
  const L = new THREE.Vector3(...KEYV), side = new THREE.Vector3(0, 1, 0).cross(L).normalize(), up = L.clone().cross(side), row = (a, s, o = 0) => [a.x * s, a.y * s, a.z * s, o - a.y * s * 0.5]; U.uLamp.value.set(...row(side, 3), ...row(up, 1.7), ...row(L, -0.8), 0, 0, 0, 1); U.uDark.value = dark.texture;
  for (let j = 0; j < 8; j++) {
    await rest(); q.geometry = shapes[j]; U.uWide.value = FIRS[j][0]; U.uLean.value = FIRS[j][7]; U.uPlain.value = 1; U.uDark.value = null; const cam = U.uCam.value; U.uCam.value = U.uLamp.value; r.setRenderTarget(dark); r.setClearColor(0xffffff, 1); r.clear(true, true, false); r.render(sc, eye); U.uCam.value = cam; U.uDark.value = dark.texture; U.uPlain.value = 0; r.setClearColor(0, 0);
    for (let i = 0; i < 5; i++) { const c = Math.cos(i * TILT), s = Math.sin(i * TILT), h = 2 / 1.24, n = (i - 1) * 8 + j; cam.set(2 / 0.56, 0, 0, 0, 0, c * h, -s * h, 0.22 * h - 1, 0, -s * 0.7, -c * 0.7, 0, 0, 0, 0, 1); r.setRenderTarget(photo); r.clear(true, true, false); r.render(sc, eye);
      if (i) atlas.viewport.set((n & 15) * 128 * k, (n >> 4) * 256 * k, 128 * k, 256 * k); else atlas.viewport.set(j * 256 * k, 512 * k, 256 * k, 512 * k); fold.u.k.value = i ? 1 : 0.5; atlas.texture.generateMipmaps = j === 7 && i === 4; fold.to(r, atlas); } }
  r.setRenderTarget(null); photo.dispose(); dark.dispose(); m.dispose(); U.uTwig.value.dispose(); shapes.forEach((s) => s.dispose()); return atlas.texture;
}

export const northSkins = (r, lite) => once('north', () => Promise.all([relief(r, 'crag', CRAG, { size: lite ? 512 : 1024, steep: .055, hollow: 4, deep: 1.6 }), relief(r, 'crust', DRIFT, { size: lite ? 512 : 1024, steep: .075, hollow: 3, deep: 3 }), relief(r, 'ice', ICE, { size: lite ? 512 : 1024, steep: .02, keep: true })]).then(([a, b, [, c]]) => [a, b, c]));

export async function buildAurora(r, lite) {
  const group = new THREE.Group(), R = rng(19), un = { ...NORTH };
  await rest();
  /* ---- the lights. Seen from above every curtain is a wandering line; walk outwards and note where the view crosses it */
  const rt = target(lite ? 640 : 1024, lite ? 256 : 512); NORTH.uSky.value = rt.texture;
  const pass = new Pass('northern lights', `
    const vec4 C[4] = vec4[4](vec4(-3.2, 3.5, .40, -1.15), vec4(8.2, 2.7, .31, .75), vec4(-14.5, 3.6, .27, 2.), vec4(17., 4.2, .20, 4.));
    const float K[4] = float[4](1., .66, .50, .36);
    float wander(vec4 c, float f, float k){ return c.x + c.y * sin(c.z * f + c.w + uT * .010) * ss(-1., 8., f) + 1.7 * tnl(vec2(f * .30 + uT * .012, k * 7.3 + uT * .006), 0.).x + .42 * tnl(vec2(f * 1.05 - uT * .02, k * 3.7 + uT * .012), 0.).y; }
    /* one spot of a curtain. r: how far away, ahead: the part of the way that goes north, k: which curtain */
    vec3 veil(float r, float ahead, float up, int k){ float f = ahead * r, h = (r * up / 3.1 - 1.) / 2.6; if (h < -.03) return vec3(0.);
      float fade = 1. / (1. + r * .05); vec4 a = tnl(vec2(f * 2.3 + uT * .05, float(k) * 11. + uT * .035), 0.), b = tnl(vec2(f * 7.5 - uT * .11, float(k) * 5. + uT * .06), 0.); float ray = ss(-.42, .55, a.x + .55 * b.y * fade), big = ss(-.62, .30, tnl(vec2(f * .27 - uT * .025, float(k) * 3. + uT * .015), 0.).y);
      float foot = h + .035 * a.y, p = ss(-.012, .022, foot) * exp(-max(foot, 0.) * mix(6.2, 1.55, ray)); vec3 c = mix(vec3(1.15, .20, .58), vec3(.60, .15, 1.15), ss(.0, .13, foot)); c = mix(c, vec3(.16, .09, .80), ss(.14, .80, foot)); c *= 1. + 1.5 * exp(-max(foot, 0.) * 26.);
      return c * p * (.30 + .85 * ray) * (.16 + .95 * big) * K[k] * exp(-r * .016) * .52; }
    void main(){ float el = pow(v.y, 1.66667) * 1.5708, az = (v.x - .5) * 3.84; vec2 d = vec2(sin(az), cos(az)); float up = tan(min(el, 1.45)) + .030; vec3 s = vec3(0.);
      const int N = ${lite ? 22 : 34}; const float Q = pow(46. / 1.1, 1. / float(N));
      /* a curtain has a thickness, w. How much of it lies on each step of the view has an exact answer, so at a fold the light fades out and nothing ends at a ruler's edge */
      for (int k = 0; k < LOOP(4); k++) { float r0 = 1.1, g0 = d.x * r0 - wander(C[k], d.y * r0, float(k)); for (int i = 0; i < LOOP(N); i++) { float r1 = r0 * Q, g1 = d.x * r1 - wander(C[k], d.y * r1, float(k));
        float h0 = (r1 * up / 3.1 - 1.) / 2.6; s += vec3(.30, .09, .56) * exp(-g1 * g1 * .55) * ss(-.12, .15, h0) * exp(-max(h0, 0.) * 2.4) * (Q - 1.) * K[k] * .16;
        float w = .045 + .0055 * r1, a0 = g0 / w, a1 = g1 / w, da = a1 - a0, t0 = tanh(clamp(a0, -9., 9.)), t1 = tanh(clamp(a1, -9., 9.)), m = (abs(da) > .01 ? (t1 - t0) / da : 1. - t0 * t0) * (r1 - r0) / (2. * w);
        if (m > .012) { float at = abs(da) > .05 ? clamp((t1 - (abs(a1) + log(1. + exp(-2. * abs(a1))) - abs(a0) - log(1. + exp(-2. * abs(a0)))) / da) / (t1 - t0), 0., 1.) : .5; s += veil(mix(r0, r1, at), d.y, up, k) * min(m / (1. + .10 * m), 3.4); }
        r0 = r1; g0 = g1; } }
      o = vec4(s, 1.); }`);
  /* skins and firs do not need the land: they start now, side by side with it */
  const [uCrag, uCrust, uIce] = later(northSkins(r, lite), 3), forest = firs(r, lite);
  let odd = 0; const see = (g, m) => { g.instanceCount = inView(plot, m, g.attributes.aQ.array); g.attributes.aQ.needsUpdate = true; }, eye = G.uEye.value, res = G.uRes.value;
  const paint = () => {
    if (!(odd++ & 1)) pass.to(r, rt); see(near, G.uVP.value); piled.visible = G.uEye.value.z < -1330; if (lite || !group.visible || G.uS.value < 6.9 || G.uS.value > 7.8) return;
    const w = res.x >> 1, h = res.y >> 1; if (glass.width !== w || glass.height !== h) glass.setSize(w, h);
    under.projectionMatrix.multiplyMatrices(G.uVP.value, flip); see(far1, under.projectionMatrix); eye.y = 2 * LAKE - eye.y; r.setRenderTarget(glass); r.setClearColor(0, 0); r.clear(true, true, false); r.render(low, under); r.render(wood, under); r.setRenderTarget(null); eye.y = 2 * LAKE - eye.y; };

  const back = sky('violet night', `${NORTHL}${NIGHTC} uniform float uRise;
    vec3 stars(vec3 d, float n, float rare, float k){ vec3 q = abs(d); float m = max(q.x, max(q.y, q.z)), face = q.y >= m ? 0. : q.x >= m ? 9. : 21.; vec2 p = q.y >= m ? d.xz / q.y : q.x >= m ? d.yz / q.x : d.xy / q.z, id = floor(p * n); float h = h12(id + face); if (h < rare) return vec3(0.); vec2 c = (id + .5 + (h22(id + face) - .5) * .7) / n; vec3 s = normalize(q.y >= m ? vec3(c.x, sign(d.y), c.y) : q.x >= m ? vec3(sign(d.x), c) : vec3(c, sign(d.z)));
      float l = fract(h * 77.), r = length(d - s) / uPx; l = .07 + .42 * l * l * l + 3.2 * pow(l, 26.); float w = .60 + .22 * min(l, 3.); return mix(vec3(.72, .78, 1.35), vec3(1.25, .92, .95), fract(h * 31.)) * (exp(-r * r / (w * w)) * l + max(l - 1., 0.) * .045 / (1. + r * r * .30)) * (.78 + .22 * sin(uT * (1. + 3. * fract(h * 13.)) + h * 99.)) * k * 1.5; }
    void main(){ vec3 d = normalize(vDir); vec4 st = stirAt(vec4(gl_FragCoord.xy / uRes * 2. - 1., 0., 1.)); vec3 c = skyV(normalize(d + vec3(st.x * .16, st.y * .07, 0.))); c *= 1. + min(length(st.zw) * .16, .9); if (d.y > .0) c += stars(d, 130., .955, 1.) * ss(.0, .22, d.y) + stars(d, 290., .92, .34) * ss(.02, .30, d.y); if (uRise < .999) c = mix(nightSky(d), c, uRise); o = vec4(c, 1.); }`, un);

  await rest();
  /* ---- the land, drawn once: heights first, then slopes and shadows */
  const BW = 128, BH = 224, tall = new Float32Array(BW * BH), b = new Uint16Array(BW * BH * 4); for (let j = 0, k = 0; j < BH; j++) for (let i = 0; i < BW; i++, k += 4) { if (i === 0) await rest(); const [h, m, s] = valley(xOf((i + 0.5) / BW), zOf((j + 0.5) / BH)); tall[k >> 2] = h; b[k] = half(h - 50); b[k + 1] = half(clamp(m, -60, 200)); b[k + 2] = half(s); b[k + 3] = half(1); }
  const base = new THREE.DataTexture(b, BW, BH, THREE.RGBAFormat, THREE.HalfFloatType); base.minFilter = base.magFilter = THREE.LinearFilter; base.needsUpdate = true;
  const big = lite ? 1024 : 2048, mips = { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }, land = target(big, big, mips), shade = target(big, big, { ...mips, anisotropy: 4 }); NORTH.uLand.value = land.texture; NORTH.uShade.value = shade.texture;
  const p1 = new Pass('heights', `uniform sampler2D uBase; ${PLAN}
    vec4 soft(sampler2D t, vec2 uv){ vec2 z = vec2(textureSize(t, 0)), p = uv * z - .5, f = fract(p), g = 1. - f; p -= f; vec2 w0 = g * g * g / 6., w1 = (4. - 6. * f * f + 3. * f * f * f) / 6., w3 = f * f * f / 6., g0 = w0 + w1, g1 = 1. - g0; vec2 a = (p + w1 / g0 - .5) / z, b = (p + w3 / g1 + 1.5) / z; return (textureLod(t, a, 0.) * g0.x + textureLod(t, vec2(b.x, a.y), 0.) * g1.x) * g0.y + (textureLod(t, vec2(a.x, b.y), 0.) * g0.x + textureLod(t, b, 0.) * g1.x) * g1.y; }
    #define N2(q) soft(uN2, (q) / 32.)
    /* the rough form: the plan with crests on it. c: plan height, distance to the shore, how much of it is mountain */
    float form(vec2 p, vec2 at, out vec4 c){ c = soft(uBase, at); vec2 q = (p + 30. * vec2(N2(p * .009).x, N2(p * .009 + 9.6).y)) * .0105; float a = 1., s = 0., k = 1.;
      for (int i = 0; i < 3; i++) { float r = 1. - abs(N2(q).x) * 2.2; r *= r; s += a * (r - .42) * k; k = sat(.25 + r * 1.2); a *= .48; q = mat2(1.6, 1.2, -1.2, 1.6) * q + 3.7; } return c.x + s * c.z * 44.; }
    /* gullies: stripes that run down the slope, laid out in cells that each begin somewhere else, so they branch. across: at right angles to the slope */
    vec2 ribs(vec2 p, vec2 across){ vec2 i = floor(p - .5), s = vec2(0.); float w = 0.; for (int y = -1; y < 3; y++) for (int x = -1; x < 3; x++) { vec2 o1 = i + vec2(x, y), q = p - o1 - .15 - .7 * h22(o1); float k = max(exp(-dot(q, q) * 2.) - .011, 0.), a = dot(q, across) * 6.2832; s += vec2(cos(a), sin(a)) * k; w += k; } s /= w; return s / max(length(s), .5); }
    void main(){ vec2 p = vec2(xOf(v.x), zOf(v.y)), e = vec2(4., 0.); vec4 c, c1; float h0 = form(p, v, c); vec2 g = (vec2(form(p + e, planOf(p + e), c1), form(p + e.yx, planOf(p + e.yx), c1)) - h0) / e.x;
      float steep = length(g), rock = h0, snow = h0, a = 5.4, l = 54., hollow = 0., on = ss(.16, .80, steep) * sat(c.z * 3.);
      for (int i = 0; i < 5; i++) { vec2 d = g / max(length(g), 1e-3), across = vec2(-d.y, d.x), r = ribs((p + 26. * vec2(N2(p * .013 + 2.).y, N2(p * .013 + 7.).x)) / l + float(i) * 7.3, across); float rib = 1. - 2. * sqrt(max(.5 - .5 * r.x, 0.)); r *= mix(.35, 1.15, ss(-.28, .28, N2(p * .0075 + float(i) * 5.3).y)); rib *= length(r); rock += rib * a * on; snow += r.x * a * on * (i < 2 ? .75 : .10); if (i < 2) hollow -= r.x * on * (i < 1 ? .6 : .4); g -= across * r.y * 6.2832 / l * a * on; a *= .5; l *= .5; }
      /* some faces show their beds: a cliff, a ledge, a cliff */
      float bed = ss(-.05, .25, N2(p * .0052 + 3.).x) * on, y = (rock + 20. * N2(p * .0085).y + dot(p, vec2(.10, .06))) / 15., f; y += .20 * sin(y * 3.7); f = fract(y); rock += (ss(.32, .96, f) - f) * 15. * .62 * bed;
      rock += (N2(p * .085).x * 3.4 + N2(p * .20 + 5.).y * 1.6 + N2(p * .47).x * .8) * on;
      /* how deep the snow lies: it slides off steep faces, the wind takes it from the ribs and packs it into the gullies. Judged by the large slope alone: where that is gentle there is never any rock */
      float deep = mix(4.4, -4.8, ss(.66, 1.60, steep)) + (2.6 * hollow + 2.0 * N2(p * .021 + 2.).x + 3.2 * N2(p * .0062 + 5.).y) * ss(.35, .80, steep); float top = rock - deep, h = smax(snow, top, 1.4); float land = ss(0., 16., c.y);
      h += land * (N2(p * .040).x * 1.5 + N2(p * .13).y * .42 + N2(p * vec2(.30, .62)).x * .11) * (.25 + .9 * ss(24., 60., length(p - vec2(0., -1490.)))); float hc = floor(h * 4.) / 4.;
      o = vec4(hc, c.y, clamp(snow - top, -20., 20.) + 9. * ss(.78, .50, steep), h - hc); }`, { uBase: u(base), uLand: u(null), uShade: u(null) });
  const p2 = new Pass('slopes', `${PLAN} float H(vec2 q){ vec4 l = textureLod(uLand, q, 0.); return l.x + l.w; } void main(){ vec2 e = 1. / vec2(textureSize(uLand, 0)); float c = H(v); vec3 P = vec3(xOf(v.x), c + 50., zOf(v.y)); vec2 a = max(v - e, 0.), b = min(v + e, 1.); float sx = (H(vec2(b.x, v.y)) - H(vec2(a.x, v.y))) / (xOf(b.x) - xOf(a.x)), sz = (H(vec2(v.x, b.y)) - H(vec2(v.x, a.y))) / (zOf(b.y) - zOf(a.y)); vec3 n = normalize(vec3(-sx, 1., -sz));
      vec3 L = vec3(${KEYV.map(f1)}); float sh = 1., d = 2.5; P += n * .6; for (int i = 0; i < 38; i++) { vec3 q = P + L * d; sh = min(sh, sat((q.y - landAt(q.xz)) / (d * .10 + .3) + .6)); d *= 1.165; }
      float ao = 1.; for (float i = 2.; i < 7.; i++) ao -= .17 * sat((textureLod(uLand, v, i).x - c) / (1.2 * exp2(i))); o = vec4(n.x, n.z, sh, sat(ao)); }`, { uLand: NORTH.uLand, uShade: u(null) }); await Promise.all([pass.cook(r, rt), p1.cook(r, land), p2.cook(r, shade)]); p1.to(r, land); p2.to(r, shade); r.setRenderTarget(null);
  await rest();
  /* how high the mountains stand all round the lake: their mirror image */
  const rim = new Uint16Array(256); for (let i = 0; i < 256; i++) { if ((i & 15) === 0) await rest(); const a = (i / 256 - 0.5) * Math.PI * 2; let m = 0; for (let d = 60; d < 2300; d *= 1.17) m = Math.max(m, (valley(Math.sin(a) * d, -1330 - Math.cos(a) * d)[0] - LAKE + (d < 700 ? 9 : 0)) / d); rim[i] = half(m); }
  const rimT = new THREE.DataTexture(rim, 256, 1, THREE.RedFormat, THREE.HalfFloatType); rimT.wrapS = THREE.RepeatWrapping; rimT.minFilter = rimT.magFilter = THREE.LinearFilter; rimT.needsUpdate = true; NORTH.uRim.value = rimT;

  const WY = HOME.y + PANE.y, WZ = HOME.z + FRONT + 0.07;
  const WARM = `vec3 spill(vec3 p){ vec3 w = p - vec3(0., ${f1(WY)}, ${f1(WZ)}); float z = max(w.z, 0.); float fan = ss(1.5, .35, abs(w.x) / (.62 + z * .55)); return vec3(1.9, .80, .24) * fan * ss(.0, .5, z) * 2.6 / (1. + z * z * .10) * ss(26., 5., z); }`;
  /* the hut stands in the light and throws a shadow over the snow: roof, ridge and chimney, each a few planes that a ray of light has to pass */
  const [KX, KY, KZ] = KEYV, HUT = `float hut(vec3 q){ vec3 p = q - vec3(0., ${f1(HOME.y)}, ${f1(HOME.z)}); if (p.x < -3.2 || p.x > 14. || abs(p.z - 2.) > 12.) return 1.; vec2 s = vec2(p.x, -p.x) - (${f1(APEX + 0.45)} - p.y) * ${f1(SLOPE)};
    float t0 = max(max(s.x / ${f1(-(KX + KY * SLOPE))}, (p.z - ${f1(FRONT + 0.55)}) / ${f1(-KZ)}), 0.), t1 = min(min(-s.y / ${f1(-KX + KY * SLOPE)}, (p.z + 1.12) / ${f1(-KZ)}), (3.85 - p.y) / ${f1(KY)}), a = ss(-.05, .30 + .05 * t0, t1 - t0);
    t0 = max((p.x - 1.23) / ${f1(-KX)}, (p.z - .78) / ${f1(-KZ)}); t1 = min(min((p.x - .67) / ${f1(-KX)}, (p.z - .22) / ${f1(-KZ)}), (3.92 - p.y) / ${f1(KY)}); a = max(a, ss(-.05, .30 + .05 * t0, t1 - max(t0, 0.))); return 1. - .88 * a; }`;
  await rest();
  const plot = quilt(tall, BW, BH, lite ? 16 : 32, lite ? 12 : 24, lite ? 3.4 : 1), near = copies(grid(lite ? 16 : 32, lite ? 12 : 24), plot.n, { aQ: [plot.all.slice(), 4] }); near.attributes.aQ.setUsage(THREE.DynamicDrawUsage);
  const ground = mesh(near, mat('snow', `in vec3 position; in vec4 aQ; ${PLAN} out vec3 vP; out vec2 vU; void main(){ vU = aQ.xy * (1. - position.xy) + aQ.zw * position.xy; float x = xOf(vU.x); vec4 l = textureLod(uLand, vU, ss(50., 160., abs(x))); vP = vec3(x, l.x + l.w + 50., zOf(vU.y)); gl_Position = projectionMatrix * (viewMatrix * vec4(vP, 1.)); }`, `in vec3 vP; in vec2 vU; uniform sampler2D uLand, uShade, uRim, uRock, uCrust; ${NORTHL}${LAMP}${WARM}${HUT}
    /* every flake is a mirror: as the eye moves other ones light up. Always the same size on the screen */
    float glint(vec2 p, float d, vec3 V){ float k = log2(max(d * uPx * 13., .012)), i0 = floor(k), s = 0.; for (float j = 0.; j < ${lite ? '1.' : '2.'}; j++) { vec2 q = p * exp2(-i0 - j), i = floor(q), f = fract(q) - .5 - (h22(i) - .5) * .6; float id = h12(i + (i0 + j) * 3.); s += step(.90, id) * exp(-dot(f, f) * 80.) * pow(sat(.5 + .5 * sin(id * 5000. + dot(V, vec3(47., 29., 40.)))), 12.) * (j < .5 ? ${lite ? '1.' : '1. - k + i0'} : k - i0); } return s; }
    /* prints pressed into the snow. x: depth, yz: slope */
    vec3 press(vec2 q, vec2 r, float soft){ vec2 e = q / r; float l = length(e), h = ss(1. + soft, 1. - soft, l), rim = exp(-pow((l - 1.25) / .22, 2.)) * .35; return vec3(h, e / max(l, .01) * (h * (1. - h) * 3.2 - (l - 1.25) * rim * 4.)); }
    void main(){ vec3 w = vP - uEye; float d = length(w); vec3 V = -w / d; vec4 m = texture(uLand, vU), g = texture(uShade, vU); vec3 n0 = normalize(vec3(g.x, sqrt(max(1. - dot(g.xy, g.xy), .01)), g.y)); float sh = g.z, ao = g.w, fa = 1. / (1. + d * .012);
      /* rock, seen from the side it faces, in two sizes */
      float kx = ss(.36, .64, abs(n0.x) / (abs(n0.x) + abs(n0.z) + 1e-3)); vec3 T = normalize(vec3(1. - kx, 0., kx)); vec4 r1 = mix(texture(uRock, vP.xy / 104.), texture(uRock, vP.zy / 104. + .37), kx), r2 = mix(texture(uRock, vP.xy / 23. + .11), texture(uRock, vP.zy / 23. + .61), kx);
      vec2 s1 = r1.xy * 2. - 1., s2 = r2.xy * 2. - 1., sr = s1 * .85 + s2 * .60; vec3 rn = normalize(n0 - T * sr.x - vec3(0., sr.y, 0.)); float near1 = ss(420., 140., d), cliff = ss(mix(5., 3., near1), mix(1.5, .4, near1), m.z), bulge = ((r1.z - .5) * 1.2 + (r2.z - .5) * .7) * cliff, tone = .5 + (r1.w - .5) * .8 + (r2.w - .5) * .7;
      /* snow lies in the hollows and on every ledge */
      float wd = .30 + d * .0011 + .7 * ss(.5, 3.5, m.z), snow = ss(-wd, wd, m.z - bulge * 5. + (rn.y - n0.y) * 4.5 * cliff); snow = max(snow, ss(8., 0., m.y));
      vec4 b = tn(vP.xz * .21), k = tn(vP.xz * .031), c1 = texture(uCrust, WIND * vP.xz / 27.), c2 = texture(uCrust, GUST * vP.xz / 6.7 + .3), c3 = texture(uCrust, LULL * vP.xz / 71. + .6); float fresh = ss(.30, -.25, k.x + .5 * k.y);
      vec2 cs = ((c1.xy * 2. - 1.) * WIND) * mix(.20, .72, fresh) + ((c2.xy * 2. - 1.) * GUST) * mix(.10, .50, fresh) * ss(160., 40., d) + ((c3.xy * 2. - 1.) * LULL) * .50; vec3 n = normalize(mix(rn, normalize(n0 - vec3(cs.x, 0., cs.y)), snow)); float kt = 0.;
      if (vP.z < -1400. && d < 160.) { sh *= hut(vP); vec3 hq = vP - vec3(0., ${f1(HOME.y)}, ${f1(HOME.z)}); ao *= 1. - .45 * exp(-2.2 * length(max(vec2(abs(hq.x) - ${f1((APEX + 1.1) * SLOPE + 0.3)}, abs(hq.z - 1.2) - 2.4), 0.)));
        /* a ski track from the shore to the house: two grooves with a rim, and the holes of the poles beside them */
        float sz = (vP.z + 1486.) / 34., sx = vP.x + 2.3 + 7. * sz * sz + .24 * sin(sz * 9.); if (sz > -.02 && sz < 1.4 && abs(sx) < 1.) { float px = d * uPx, g1 = abs(sx) - .16, w1 = .034 + px * .5, h = ss(w1 * 1.5, w1 * .7, abs(g1)), end = ss(-.02, .02, sz) * ss(1.4, 1.1, sz), sl = (h * (1. - h) * 3. - .55 * exp(-pow((abs(g1) - w1 * 2.1) / (w1 * .7), 2.)) * sign(abs(g1) - w1 * 2.1)) * sign(g1) * sign(sx); float r = vP.z / 1.45 + (sx > 0. ? .5 : 0.), id = floor(r); vec3 po = press(vec2(abs(sx) - .52 - .06 * h11(id), (fract(r) - .5) * 1.45), vec2(.055 + px * .4), .35); kt = max(h, po.x) * end; n = normalize(n + (vec3(sl * 1.1, 0., 0.) + vec3(po.y * sign(sx), 0., po.z)) * end); }
        /* and where a fox went by */
        float fx = vP.x, fz = vP.z + 1467.5 + 3.2 * sin(fx * .13 + .8) + .22 * fx; if (abs(fz) < .5 && abs(fx) < 40.) { float r = fx / .36, id = floor(r); vec3 po = press(vec2((fract(r) - .5) * .36 + .04 * (h11(id) - .5), fz - (mod(id, 2.) - .5) * .15), vec2(.050, .036) + d * uPx * .5, .4); kt = max(kt, po.x); n = normalize(n + vec3(po.y, 0., po.z) * .9); } }
      vec3 al = mix(mix(vec3(.020, .016, .034), vec3(.135, .108, .180), sat(tone)) * (.45 + 1.1 * sat(.5 + bulge)), vec3(.80, .77, .92) * (1. - .50 * kt) * (.88 + .24 * sat(c1.z + c2.z - .5)), snow); float woods = ss(.05, .30, tn(vP.xz * .010).a * 1.6 + .12 + b.y * .16 - (vP.y - 96.) * .0045) * ss(.55, .75, n0.y) * ss(850., 1300., d) * ss(30., 60., m.y); al = mix(al, vec3(.13, .125, .17), woods * .9);
      vec3 key = keyAt(vP.xz) * sh, L = key * max(dot(n, KEY), 0.) + skyAt(n) * ao, co = al * L + violet(reflect(-V, n)) * pow(1. - sat(dot(n, V)), 4.) * snow * .30 * ao; if (d < ${lite ? '60.' : '260.'}) co += key * vec3(3.4, 4.0, 3.7) * glint(vP.xz, d, V) * snow * ss(${lite ? '60., 20.' : '260., 90.'}, d);
      co += al * spill(vP) * (.35 + .65 * sat(n.y)) * .5;
      co += vec3(1., .95, 1.) * threadLight(vP, n) * al * .05; o = vec4(far(co, vP), 1.); }`, { uniforms: { ...un, uRock: uCrag, uCrust } }), 0); group.add(ground);
  /* the hut has been here all winter: snow that slid off the roof lies along both sides and round the corners, and a little has blown against the wall */
  let piled; { const FOOT = (APEX + 1.1) * SLOPE, WALL = FRONT + 0.07, BX = 5, BZ = [-3.4, 5.8], nx = lite ? 64 : 136, nz = lite ? 56 : 120, bp = new Float32Array((nx + 1) * (nz + 1) * 3), bs = new Float32Array((nx + 1) * (nz + 1) * 2), bi = [];
  const heap = (x, z) => { const a = Math.abs(x), side = Math.exp(-((Math.max(0, a - FOOT - 0.22) / 0.74) ** 2)) * (0.50 + 0.24 * gn(z * 0.8 + 3, x > 0 ? 4 : 9)) * ss(5.0, 3.6, z + 0.3 * gn(x * 1.1, 2)) * ss(-3.2, -1.8, z), front = (0.10 + 0.30 * ss(1.0, 2.5, a) + 0.055 * gn(x * 1.5, 5)) * Math.exp(-((Math.max(0, z - WALL) / (0.50 + 0.12 * gn(x * 0.9, 8))) ** 2)) * ss(FOOT + 0.8, FOOT, a), h = Math.max(0.14 - Math.abs(side - front), 0) / 0.14, b = Math.max(side, front) + h * h * 0.035; return b + (0.030 * gn(x * 2.7, z * 2.9) + 0.012 * gn(x * 7.1, z * 6.7)) * Math.min(1, b * 5); };
  for (let j = 0, k = 0; j <= nz; j++) { if ((j & 15) === 0) await rest(); for (let i = 0; i <= nx; i++, k++) { const x = lerp(-BX, BX, i / nx), z = lerp(BZ[0], BZ[1], j / nz), e = 0.03; bp.set([x, heap(x, z), z], k * 3); bs.set([(heap(x + e, z) - heap(x - e, z)) / (2 * e), (heap(x, z + e) - heap(x, z - e)) / (2 * e)], k * 2); } }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1, x = bp[a * 3], z = bp[a * 3 + 2]; if (Math.max(bp[a * 3 + 1], bp[b * 3 + 1], bp[c * 3 + 1], bp[d * 3 + 1]) > 0.004 && !(Math.abs(x) < FOOT - 0.5 && z < WALL - 0.15)) bi.push(a, c, b, b, c, d); }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(bp, 3)); bg.setAttribute('aN', new THREE.BufferAttribute(bs, 2)); bg.setIndex(bi);
  piled = mesh(bg, mat('snow by the house', `in vec3 position; in vec2 aN; ${PLAN} out vec3 vP, vL; out vec2 vU, vN; void main(){ vL = position; vN = aN; vec2 p = position.xz + vec2(0., ${f1(HOME.z)}); vU = planOf(p); vP = vec3(p.x, landAt(p) + position.y, p.y); gl_Position = projectionMatrix * (viewMatrix * vec4(vP, 1.)); }`, `in vec3 vP, vL; in vec2 vU, vN; uniform sampler2D uShade, uCrust, uSnow; ${NORTHL}${LAMP}${WARM}${HUT}
    void main(){ float y = vP.y - ${f1(HOME.y)}; if (vL.z < ${f1(WALL)} && abs(vL.x) < (${f1(APEX)} - y) * ${f1(SLOPE)}) discard; vec3 w = vP - uEye; float d = length(w); vec3 V = -w / d; vec4 g = texture(uShade, vU); float ny = sqrt(max(1. - dot(g.xy, g.xy), .01));
      vec4 c1 = texture(uCrust, WIND * vP.xz / 27.), c2 = texture(uCrust, GUST * vP.xz / 6.7 + .3), s1 = texture(uSnow, vP.xz * .55), s2 = texture(uSnow, vP.xz * 2.3 + .4); vec2 cs = ((c1.xy * 2. - 1.) * WIND) * .3 + ((c2.xy * 2. - 1.) * GUST) * .25 + (s1.xy * 2. - 1.) * .42 + (s2.xy * 2. - 1.) * .34 * ss(40., 8., d); vec3 n = normalize(vec3(g.x / ny, 1., g.y / ny) - vec3(vN.x, 0., vN.y) - vec3(cs.x, 0., cs.y));
      float a = ss(.008, .085, vL.y + .02 * (c2.z - .5)), ao = g.w * mix(.52, 1., ss(-.05, .55, max(vL.z - ${f1(WALL)}, abs(vL.x) - (${f1(APEX)} - y) * ${f1(SLOPE)} - .3))); vec3 al = vec3(.80, .77, .92) * (.88 + .24 * sat(c1.z + c2.z - .5)) * clamp(.9 + .8 * (s1.z - .5) + .5 * (s2.z - .5), .7, 1.12), key = keyAt(vP.xz) * g.z * hut(vP), co = al * (key * max(dot(n, KEY), 0.) + skyAt(n) * ao) + violet(reflect(-V, n)) * pow(1. - sat(dot(n, V)), 4.) * .30 * ao;
      co += al * spill(vP) * (.35 + .65 * sat(n.y)) * .5 + key * vec3(1.1, .9, 1.4) * ss(.90, .99, s2.w) * pow(sat(dot(n, normalize(V + KEY))), 6.) * ss(12., 2., d); o = vec4(far(co, vP), 1.) * a; }`, { uniforms: { ...un, uCrust, uSnow: later(snowSkin(r, lite))[0] }, blend: 'over', depthWrite: true }), 2); piled.material.depthWrite = true; group.add(piled); }
  /* the same land upside down, for the ice. Turned over, its lake shows us its back and is left out */
  const far1 = copies(near, plot.n, { aQ: [plot.all.slice(), 4] }), low = mesh(far1, ground.material), under = new THREE.Camera(), flip = new THREE.Matrix4().set(1, 0, 0, 0, 0, -1, 0, 2 * LAKE, 0, 0, 1, 0, 0, 0, 0, 1); far1.attributes.aQ.setUsage(THREE.DynamicDrawUsage); low.scale.x = -1; low.updateMatrixWorld();

  await rest();
  /* the ice, a sheet of its own. What it mirrors is drawn once more, from below, at half the size; slow chips only get the outline of the mountains */
  const s0 = sOf(-106), t0 = tOf(-1172), t1 = tOf(-1474), glass = lite ? null : target(4, 4, { depthBuffer: true });
  const ice = mesh(grid(48, 24), mat('ice', `in vec3 position; ${PLAN} out vec3 vP; out vec2 vU; void main(){ vU = mix(vec2(${s0.toFixed(5)}, ${t0.toFixed(5)}), vec2(${(1 - s0).toFixed(5)}, ${t1.toFixed(5)}), position.xy); vP = vec3(xOf(vU.x), ${f1(LAKE + 0.015)}, zOf(vU.y)); gl_Position = projectionMatrix * (viewMatrix * vec4(vP, 1.)); gl_Position.z -= 2e-6 * gl_Position.w; }`, `in vec3 vP; in vec2 vU; uniform sampler2D uLand, uShade, uRim, uCrust, uIce, uGlass; ${NORTHL}${LAMP}
    /* a crack, and the sheet it makes down into the ice. sink: how far we look aside for every metre we look down */
    float crack(vec2 p, float a, float s, float w, vec2 sink){ mat2 m = rot(a); vec2 q = m * p * s; q.y += .30 * tn(q * vec2(.35, .2)).x + .045 * tn(q * 2.2).y; float id = floor(q.y), f = (fract(q.y) - .5) / s, t = -f / ((m * sink).y * .55 + 1e-4), on = ss(-.08, .12, tn(vec2(q.x * .30 + id * 3.7, id * 7.3)).x); return (ss(w, w * .3, abs(f)) * min(.055 / w, 1.) + step(0., t) * pow(sat(1. - t), 1.4) * (.10 + .34 * sat(.45 + 1.5 * tn(vec2(q.x / s * .55, t * .7 + id)).y))) * on; }
    vec3 house(vec3 c, vec3 P, vec3 R){ if (R.z < 0.) { vec3 h = P + R * ((${f1(WZ)} - P.z) / R.z); vec2 q = h.xy - vec2(0., ${f1(HOME.y)}); float w = (${f1(APEX + 0.35)} - q.y) * ${f1(SLOPE)} + .25; c = mix(c, vec3(.012, .006, .020), ss(.10, -.10, abs(q.x) - w) * step(-1.3, q.y)); q.y -= ${f1(PANE.y)}; vec2 k = max(abs(q) - vec2(${f1(PANE.hw)}, ${f1(PANE.hh)}), 0.) / vec2(.16, 1.15); c += vec3(2.4, .98, .28) * exp(-dot(k, k)) * .85 + vec3(1.3, .44, .13) * exp(-q.x * q.x * 1.3 - max(abs(q.y) - .5, 0.) * .26) * .42; } return c; }
    vec3 mirror(vec3 P, vec3 R, vec2 n, float rough){ vec3 c = skyV(R); ${lite ? `float a = atan(R.x, -R.z), top = textureLod(uRim, vec2(a / 6.2831853 + .5, .5), 0.).r; top += (.022 + .020 * tn(vec2(a * 14., 9.)).x) * abs(fract(a * 46. + tn(vec2(a * 30., 3.)).x) - .5); c = mix(c, mix(vec3(.030, .014, .075), violet(vec3(R.x, .03, R.z)) * .8, .55), ss(.012 + rough, -.012 - rough, R.y / max(length(R.xz), 1e-4) - top));`
      : `vec2 q = gl_FragCoord.xy / uRes + n * vec2(uRes.y / uRes.x, 1.) * 1.1, e = vec2(0., .0022 + rough * .35); c = c * .5 + skyV(normalize(R + vec3(0., .035, 0.))) * .25 + skyV(normalize(R + vec3(0., -.03, 0.))) * .25; vec4 m = textureLod(uGlass, q, 0.) * .34 + (textureLod(uGlass, q + e, 0.) + textureLod(uGlass, q - e, 0.)) * .22 + (textureLod(uGlass, q + e * 2.1, 0.) + textureLod(uGlass, q - e * 2.1, 0.)) * .11; c = c * (1. - m.a) + m.rgb;`} return house(c, P, R); }
    void main(){ vec3 w = vP - uEye; float d = length(w), fa = 1. / (1. + d * .012); vec3 V = -w / d; vec4 b = tn(vP.xz * .21), c = tn(vP.xz * 1.1), g = texture(uShade, vU); float shore = texture(uLand, vU).y, edge = shore + b.x * 2. + c.x * .6; if (edge > 1.6) discard; vec3 key = keyAt(vP.xz) * g.z; vec4 q = stirAt(uVP * vec4(vP, 1.));
      /* snow that the wind left lying: long patches with torn edges, more of it towards the shore */
      vec2 W = WIND * vP.xz; vec4 c1 = texture(uCrust, W / 27.), c2 = texture(uCrust, GUST * vP.xz / 6.7 + .3); float lie = tn(W * vec2(.019, .050)).x + .50 * tn(W * vec2(.080, .21)).y - .40 + ss(-22., 0., shore) * .55 + (c1.z - .5) * .36 + (c2.z - .5) * .22, wd = .010 + d * .00035, snow = ss(-wd, wd, lie);
      vec2 cs = ((c1.xy * 2. - 1.) * WIND) * .34 + ((c2.xy * 2. - 1.) * GUST) * .26; vec3 n = normalize(vec3(-cs.x, 1., -cs.y)), sn = vec3(.80, .77, .92) * (key * max(dot(n, KEY), 0.) + skyAt(n)) * mix(.72, 1., ss(.0, .14, lie));
      vec3 ni = normalize(vec3(b.x * .0045 + c.x * .0035 * fa + q.x * .05, 1., tn(vP.xz * vec2(.30, .07)).y * .008 + c.y * .006 * fa + q.y * .05)), Q = reflect(-V, ni); Q.y = max(Q.y, .004); float F = .07 + .93 * pow(1. - sat(dot(ni, V)), 3.3);
      /* and down into the ice: cracks stand in it as sheets, flat bubbles hang one above the other */
      vec2 sink = -V.xz * inversesqrt(1.716 - dot(V.xz, V.xz)), I = vP.xz / 13.; float cw = .034 + uPx * d * .75, some = ss(-.34, .20, tn(vP.xz * .030 + 5.).y); vec4 i0 = texture(uIce, I);
      float cr = crack(vP.xz, .5, .085, cw, sink) + crack(vP.xz + 40., 1.75, .062, cw, sink) * .9${lite ? '' : ' + crack(vP.xz + 90., 2.7, .19, cw, sink) * .6'} + (i0.x * .8 + i0.y * .34 * ss(130., 40., d)) * fa * (.3 + .7 * some), bub = i0.z; ${lite ? 'bub = max(bub, texture(uIce, I + sink * .016).z * .6);' : 'for (float h = 1.; h < 5.; h++) bub = max(bub, texture(uIce, I + sink * h * .0105 + h * h * .0006).z * (1. - h * .16));'} bub *= some * ss(100., 30., d);
      vec3 up = skyAt(vec3(0., 1., 0.)), ic = vec3(.011, .008, .044) + vec3(.034, .022, .120) * pow(i0.w, 3.) * 1.6 + (key * .42 + up * 1.05) * (cr * 1.05 + bub * .85); ic = ic * (1. - F) + mirror(vP, Q, ni.xz, .004 + .02 * fa) * F;
      vec3 co = mix(ic, sn, snow * .94); float a = ss(1.6, .6, edge); co += vec3(1., .95, 1.) * threadLight(vP, vec3(0., 1., 0.)) * .02; o = vec4(far(co, vP) * a, a); }`, { uniforms: { ...un, uCrust, uIce, uGlass: u(glass?.texture) }, blend: 'over' }), 1); ice.material.depthWrite = true; group.add(ice);

  await rest();
  /* firs: thick along the shores, thinner on the slopes, small ones between them. They stand on the drawn map and leave where it is steep */
  const T = [], Q = rng(23); for (let i = 0, N = lite ? 2600 : 7000; i < N; i++) { const z = -858 - R() ** 0.85 * 900, x = (R() < 0.5 ? -1 : 1) * (R() ** 1.35 * 430); if (z > -985 && Math.abs(x) < 36 || z < -1040 && Math.abs(x - pathX(z)) < 15 || z < -1432 && z > -1540 && Math.abs(x) < 27) { N--; continue; } T.push([x, z, 8 + R() ** 1.6 * 15, R()]); }
  for (let i = 0, N = lite ? 1400 : 6500; i < N; i++) { const z = -900 - Q() * 860, x = (Q() < 0.5 ? -1 : 1) * (24 + Q() ** 0.9 * 420), small = Q() < 0.4; if (Math.abs(x - pathX(z)) < (small ? 20 : 30) || z > -985 && Math.abs(x) < 40) continue; T.push([x, z, small ? 1.3 + 3.6 * Q() ** 1.5 : 7 + Q() ** 1.4 * 12, 1 + Q() * 0.999]); }
  T.sort((a, c) => c[1] - a[1]); const TREES = T.length;
  /* stones and reeds on the shore, more stones where the slope begins, a few of both near the house; and places on the crests where the wind lifts the snow */
  const bank = (z, s, off) => { const x = s * 84 * Math.sqrt(Math.max(0, 1 - ((z + 1322) / 138) ** 2)); return x - s * (valley(x, z)[1] - off); }, few = lite ? 0.45 : 1;
  const heap = (x, z, s, n, wide) => { for (let i = 0; i < n; i++) { const a = Q() * 6.283, d = i ? wide * (0.35 + Q()) : 0; T.push([x + Math.cos(a) * d, z + Math.sin(a) * d * 0.7, i ? s * (0.12 + 0.5 * Q() ** 2) : s, 2 + Q() * 0.999]); } };
  for (let i = 0; i < 44 * few; i++) { const z = -1190 - Q() * 258, s = Q() < 0.5 ? -1 : 1; heap(bank(z, s, 0.3 + 2.6 * Q()), z, 0.7 + 1.5 * Q() ** 2, 5 + Q() * 8 | 0, 2.2 + 2 * Q()); }
  for (let i = 0; i < 44 * few; i++) { const z = -705 - Q() * 440, x = (Q() < 0.5 ? -1 : 1) * (24 + 110 * Q()); heap(x, z, 1.2 + 2.6 * Q() ** 2, 4 + Q() * 8 | 0, 3.6 + 3 * Q()); }
  heap(-11.5, -1480, 0.95, 7, 1.7); heap(13.6, -1481, 1.15, 8, 2); heap(-18, -1466, 0.6, 5, 1.3);
  const STONES = T.length; for (let i = 0; i < 26 * few; i++) { const z = -1190 - Q() * 262, s = Q() < 0.5 ? -1 : 1, n = 14 + Q() * 22; for (let k = 0; k < n; k++) { const a = z + (Q() - Q()) * 9; if (a < -1186 && a > -1456) T.push([bank(a, s, -1.4 + 3.4 * Q() * Q()), a, 1.1 + 1.1 * Q(), 3 + Q() * 0.999]); } }
  const REEDS = T.length; for (let i = 0; i < 40 * few; i++) { const z = -1449 - Q() * 38, x = (Q() < 0.5 ? -1 : 1) * (5 + 22 * Q()); for (let k = Q() * 6 | 0; k >= 0; k--) T.push([x + (Q() - Q()) * 1.2, z + (Q() - Q()) * 0.9, 0.24 + 0.36 * Q(), 3 + Q() * 0.999]); }
  const STRAW = T.length; for (let i = 0; i < 12; i++) T.push([(i & 1 ? 1 : -1) * (170 + 330 * Q()), -1000 - 1150 * Q(), 130 + 110 * Q(), 4 + Q() * 0.999]);
  const ROWS = Math.ceil(T.length / 128), seeds = new Float32Array(ROWS * 512); T.forEach((s, i) => seeds.set(s, i * 4));
  const seedT = new THREE.DataTexture(seeds, 128, ROWS, THREE.RGBAFormat, THREE.FloatType); seedT.needsUpdate = true; const stand = target(128, ROWS, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), uStand = u(stand.texture);
  /* x: height of the ground there, y: how tall it is (0: nothing grows here), z: light, w: how thick the forest is */
  const place = new Pass('standing', `uniform sampler2D uSeed; ${PLAN}
    void main(){ vec4 t = texelFetch(uSeed, ivec2(gl_FragCoord.xy), 0); if (t.w >= 4.) { vec2 p = t.xy; for (int i = 0; i < 20; i++) { vec2 e = vec2(8., 0.), g = vec2(landAt(p + e) - landAt(p - e), landAt(p + e.yx) - landAt(p - e.yx)); p += g / max(length(g), .01) * (i < 14 ? 13. : 5.); } o = vec4(landAt(p) - 50., p - t.xy, 1.); return; } vec4 l = textureLod(uLand, planOf(t.xy), 0.); vec2 e = vec2(1.6, 0.); float s = fract(t.w), h = l.x + l.w, gx = landAt(t.xy + e) - landAt(t.xy - e), gz = landAt(t.xy + e.yx) - landAt(t.xy - e.yx), ny = 1. / sqrt(1. + (gx * gx + gz * gz) / 10.24); vec4 k = tnl(t.xy * .0135, 0.); float dense = k.x * .9 + tnl(t.xy * .05, 0.).y * .4, on;
      if (t.w >= 2.) on = 1.; else if (t.w < 1.) { dense += ss(50., 8., l.y) * .34 - (h - 22.) * .0036; on = step(.74, ny) * step(5. + 5. * s, l.y) * step(-.06 + .3 * fract(s * 7.), dense); }
      else { dense += .34 * ss(.985, .88, ny) - max(h - 60., 0.) * .0075 + (t.z < 5. ? .16 : 0.) - .04; on = step(.62, ny) * step(4. + 5. * s, l.y) * step(.12 + .3 * fract(s * 7.), dense); }
      o = vec4(h, t.z * on * (t.w >= 2. ? 1. : .75 + .5 * sat(dense + .4)), textureLod(uShade, planOf(t.xy - vec2(${f1(KEYV[0])}, ${f1(KEYV[2])}) / ${f1(KEYV[1])} * t.z * .5), 1.).z, sat(dense + .3)); }`, { uSeed: u(seedT), uLand: NORTH.uLand, uShade: NORTH.uShade });
  const [fir] = await Promise.all([forest, place.cook(r, stand)]); place.to(r, stand); r.setRenderTarget(null); const uFir = u(fir); seedT.dispose();
  const aP = new THREE.InstancedBufferAttribute(new Float32Array(T.slice(0, TREES).flat()), 4), part = (geo, from, to) => copies(geo, to - from, { aP: [new Float32Array(T.slice(from, to).flat()), 4], aI: [Float32Array.from({ length: to - from }, (_, i) => from + i), 1] }), quads = () => { const g = copies(grid(1, 1), TREES, {}); g.setAttribute('aP', aP); return g; };
  /* where in the photographs: i which height, kind which tree, q across and up */
  const CELL = `uniform sampler2D uStand; float kindOf(float w, float hi){ float k = floor(fract(w * 13.) * 8.); if (k > 6.5 && fract(w * 57.) > .16) k = floor(fract(w * 31.) * 7.); return hi < 5. ? (fract(w * 29.) < .6 ? 5. : 2.) : k; } vec2 cell(float i, float kind, vec2 q){ q.y = (q.y * cos(i * ${TILT}) + .22) / 1.24; float j = (i - 1.) * 8. + kind; return i < .5 ? vec2((kind + q.x) / 8., .5 + .5 * q.y) : vec2((mod(j, 16.) + q.x) / 16., (floor(j / 16.) + q.y) * .25); }`;
  await rest();
  /* their long shadows are laid into the picture of the light on the snow */
  const cast = mesh(quads(), mat('fir shadows', `in vec3 position; in vec4 aP; out vec3 vU; ${PLAN}${CELL} void main(){ vec4 k = texelFetch(uStand, ivec2(gl_InstanceID & 127, gl_InstanceID >> 7), 0); vec2 to = -vec2(${f1(KEYV[0])}, ${f1(KEYV[2])}), dir = normalize(to), q = vec2(position.x, position.y * 1.24 - .22), p = aP.xy + dir * q.y * k.y * length(to) / ${f1(KEYV[1])} + vec2(-dir.y, dir.x) * (q.x - .5) * .56 * k.y; vU = vec3(cell(3., kindOf(aP.w, k.y), q), q.y); gl_Position = k.y < .1 ? vec4(2., 2., 2., 1.) : vec4(planOf(p) * 2. - 1., 0., 1.); }`,
    `in vec3 vU; uniform sampler2D uFir; void main(){ float a = textureLod(uFir, vU.xy, 1.5 + 2.2 * max(vU.z, 0.)).a; o = vec4(1., 1., 1. - .86 * ss(.10, .85, a), 1. - .50 * a * ss(.5, .0, abs(vU.z))); }`, { uniforms: { ...un, uStand, uFir }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor }));
  { const sc = new THREE.Scene(), eye = new THREE.Camera(); sc.add(cast); r.setRenderTarget(shade); const done = r.compileAsync(sc, eye); r.setRenderTarget(null); await done; const was = r.autoClear; r.autoClear = false; r.setRenderTarget(shade); r.render(sc, eye); r.setRenderTarget(null); r.autoClear = was; cast.material.dispose(); }
  await rest();
  const wood = mesh(quads(), mat('firs', `in vec3 position; in vec4 aP; out vec4 vA, vHaze; out vec3 vKey, vWarm, vK; ${CELL}${NORTHL}${LAMP}
    void main(){ vec4 k = texelFetch(uStand, ivec2(gl_InstanceID & 127, gl_InstanceID >> 7), 0); float hi = k.y; if (hi < .1) { gl_Position = vec4(2., 2., 2., 1.); return; }
      vec3 b = vec3(aP.x, k.x + 49.8, aP.y), w = b + vec3(0., hi * .45, 0.) - uEye; float d = length(w); vec3 dir = w / d, side = normalize(vec3(-dir.z, 0., dir.x)), up = cross(side, dir); float el = asin(clamp(-dir.y, 0., .88)), E = min(el / ${TILT}, 3.999), i = floor(E), kind = kindOf(aP.w, hi);
      vec2 q = vec2(position.x, mix(-.02 - .19 * tan(el), 1.02, position.y)); vec3 p = b + side * (q.x - .5) * .56 * (.88 + .24 * fract(aP.w * 17.)) * hi + up * q.y * cos(el) * hi + side * q.y * (fract(aP.w * 41.) - .5) * .07 * hi; vA = vec4(cell(i, kind, q), cell(i + 1., kind, q)); vK = vec3(ss(.25, .75, E - i), mix(1. - .50 * k.w, 1., sat(q.y * 1.5)), uEye.y < ${f1(LAKE)} ? .40 : .06);
      gl_Position = projectionMatrix * (viewMatrix * vec4(p, 1.)); vec4 c = projectionMatrix * (viewMatrix * vec4(p - dir * hi * (.03 + .17 * sin(el)) * (1. - position.y), 1.)); gl_Position.z = c.z / c.w * gl_Position.w;
      vKey = keyAt(b.xz) * k.z; vec3 h = p - vec3(0., ${f1(WY)}, ${f1(WZ + 2)}); vWarm = vec3(1.9, .82, .26) * 9. / (20. + dot(h, h)); vec3 one = far(vec3(1.), p), nil = far(vec3(0.), p); vHaze = vec4(nil, one.x - nil.x); }`,
    `in vec4 vA, vHaze; in vec3 vKey, vWarm, vK; uniform sampler2D uFir; void main(){ vec4 t = mix(texture(uFir, vA.xy, -.5), texture(uFir, vA.zw, -.5), vK.x); if (t.a < vK.z) discard; vec3 k = t.rgb / t.a; float crisp = 1.25 / clamp(length(fwidth(vA.xy) * vec2(textureSize(uFir, 0))), .3, 1.); vec3 c = vec3(.97, .93, 1.12) * (vKey * k.r * vK.y + vec3(.26, .055, .193) * k.g + (vec3(.030, .032, .190) + vWarm) * k.b * 1.8 * vK.y); o = vec4(c * vHaze.a + vHaze.rgb, vK.z > .1 ? 1. : sat((t.a - .45) * crisp + .5)); }`, { uniforms: { ...un, uStand, uFir }, side: THREE.DoubleSide, alphaToCoverage: true }), 3); group.add(wood);

  await rest();
  /* stones with caps of snow; reeds and dry grass */
  const thing = (straw) => mat('stones and straw', `in vec3 position, normal; in vec4 aP; in float aI; out vec3 vP; out vec4 vN, vQ; uniform float uStraw; uniform sampler2D uStand;
    void main(){ int id = int(aI); vec4 k = texelFetch(uStand, ivec2(id & 127, id >> 7), 0); float s = fract(aP.w), a = s * 51., z = k.y; mat2 m = rot(a); vec3 q = position, n = normal, b = vec3(aP.x, k.x + 50., aP.y); float d = length(b - uEye);
      if (uStraw > .5) { vec3 V = normalize(b - uEye); q.xz = m * q.xz + (.07 + .05 * sin(uT * 1.3 + s * 40. + q.x * 9.)) * q.y * q.y; q = q * z + vec3(-V.z, 0., V.x) / max(length(V.xz), .2) * n.x * max(.0035, uPx * d * .36) * step(n.z, 70. / d); s = n.y; n = normalize(vec3(q.x, .6 * z, q.z)); q.y -= .05; } else { q.xz = m * q.xz; n.xz = m * n.xz; q *= z * vec3(1.05, .95, 1.05); q.y += z * (.12 * ss(.40, .90, n.y) + .06); }
      vP = b + q; vN = vec4(n, q.y); vQ = vec4(position.y, k.z, s, uStraw); gl_Position = projectionMatrix * (viewMatrix * vec4(vP, 1.)); }`, `in vec3 vP; in vec4 vN, vQ; uniform sampler2D uRock; ${NORTHL}${LAMP}${WARM}
    void main(){ vec3 n = normalize(vN.xyz), al; float ao = 1.; if (vQ.w > .5) { al = mix(vec3(.080, .058, .066), mix(vec3(.27, .20, .20), vec3(.46, .37, .36), vQ.z), sat(vQ.x * 1.4)); al = mix(al, vec3(.70, .67, .80), .40 * ss(.45, 1., vQ.x)); ao = .35 + .65 * sat(vQ.x * 2.); } else { vec4 k = texture(uRock, vP.xy * .43 + vP.z * .31); n = normalize(n + vec3(k.x - .5, k.y - .5, .0) * 1.5); float cap = ss(.46, .60, vN.y + .42 * tn(vP.xz * 2.1 + vQ.z * 30.).x + .12 * (k.z - .5)), lap = ss(.10, .02, vN.w - .11 - .16 * tn(vP.xz * 1.3).y); al = mix(vec3(.085, .068, .112) * (.25 + 1.5 * k.z), vec3(.80, .77, .92), max(cap, lap)); n = normalize(mix(mix(n, vN.xyz, cap), vec3(0., 1., 0.), lap)); ao = max(.35 + .65 * ss(-.45, .25, vQ.x), lap); }
      vec3 L = keyAt(vP.xz) * vQ.y * (vQ.w > .5 ? .30 + .40 * abs(dot(n, KEY)) : max(dot(n, KEY), 0.)) + skyAt(n) * ao + spill(vP) * .30; o = vec4(far(al * L, vP), 1.); }`, { uniforms: { ...un, uStand, uRock: uCrag, uStraw: u(straw) }, side: straw ? THREE.DoubleSide : THREE.FrontSide });
  const half1 = (TREES + STONES) >> 1, rocky = thing(0); group.add(mesh(part(boulder(3, lite ? 1 : 2), TREES, half1), rocky, 2), mesh(part(boulder(8, lite ? 1 : 2), half1, STONES), rocky, 2));
  /* a tuft of blades that always show us their flat side. In normal: how wide, which tone, and from which distance on we do without it */
  const tuft = (count, reed) => { const g = new THREE.BufferGeometry(), p = [], w = [], ix = [], B = rng(reed ? 7 : 5); for (let i = 0; i < count; i++) { const a = B() * 6.283, head = reed && i % 3 === 0, l = head ? 0.82 + 0.18 * B() : 0.35 + 0.6 * B(), o = 0.15 * Math.sqrt(B()), out = head ? 0.05 + 0.10 * B() : 0.12 + 0.42 * B(), b = p.length / 3, tone = B(); for (let j = 0; j <= 5; j++) { const t = j / 5, r1 = o + out * t * t, wide = head ? [1, 1, 1, 1, 3, 0.4][j] : 1.25 - 1.05 * t; for (const s of [-1, 1]) { p.push(Math.cos(a) * r1, l * t * (1 - 0.35 * t * out), Math.sin(a) * r1); w.push(s * wide, tone, i / count); } if (j) ix.push(b + j * 2 - 2, b + j * 2 - 1, b + j * 2, b + j * 2 - 1, b + j * 2 + 1, b + j * 2); } } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(w), 3)); g.setIndex(ix); return g; }, blades = thing(1);
  group.add(mesh(part(tuft(18, true), STONES, REEDS), blades, 2), mesh(part(tuft(20, false), REEDS, STRAW), blades, 2));

  await rest();
  /* on the crests the wind tears the powder off and carries it away */
  group.add(mesh(part(grid(1, 1), STRAW, T.length), mat('blown snow', `in vec3 position; in vec4 aP; in float aI; out vec3 vU; out vec4 vHaze; uniform sampler2D uStand; ${NORTHL} void main(){ int id = int(aI); vec4 k = texelFetch(uStand, ivec2(id & 127, id >> 7), 0); vec3 b = vec3(aP.x + k.y, k.x + 49.5, aP.y + k.z), w = b - uEye, side = normalize(vec3(-w.z, 0., w.x)), p = b + side * (position.x - .03) * aP.z + vec3(0., (position.y - .5) * aP.z * .50, 0.); vU = vec3(position.xy, fract(aP.w) * 40.); vec3 one = far(vec3(1.), p), nil = far(vec3(0.), p); vHaze = vec4(nil, one.x - nil.x); gl_Position = projectionMatrix * (viewMatrix * vec4(p, 1.)); }`,
    `in vec3 vU; in vec4 vHaze; void main(){ float x = vU.x, y = (vU.y - .5) * 2., n = tn(vec2(x * 2.2 - uT * .16, y * 2.6 + vU.z)).x + .7 * tn(vec2(x * 5. - uT * .40, y * 8. + vU.z)).y, g = .5 + .5 * sin(uT * .37 + vU.z * 3.), w = .035 + .50 * x; float a = exp(-pow((y - .02 + .30 * x * x + n * .42 * x) / w, 2.)) * ss(.0, .025, x) * pow(1. - x, 1.3) * sat(.50 + n * 1.6) * (.34 + .46 * g); o = vec4((vec3(.50, .27, .88) * vHaze.a + vHaze.rgb) * a, a); }`, { uniforms: { ...un, uStand }, blend: 'over' }), 5));

  await rest();
  /* the lit window, seen from very far away */
  group.add(mesh(grid(1, 1), mat('window light', `in vec3 position; out vec2 vU; out float vA; void main(){ vec3 c = vec3(0., ${f1(WY)}, ${f1(WZ + 0.3)}); float d = length(c - uEye); vU = position.xy * 2. - 1.; vA = ss(8., 60., d); float s = max(1.9, d * uPx * 26.); vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); gl_Position = projectionMatrix * (viewMatrix * vec4(c + (r * vU.x + up * vU.y) * s, 1.)); gl_Position.z -= .0002 * gl_Position.w; }`, `in vec2 vU; in float vA; void main(){ float r = length(vU); float a = pow(max(1. - r, 0.), 3.) * .55 + exp(-r * r * 90.) * 2.6; o = vec4(vec3(1.5, .62, .19) * a * vA, 0.); }`, { blend: 'add' }), 38));
  return { group, sky: back, paint };
}

/* ---------------------------------------------------------------- clouds: walked through at a third of the size */
export function cloudPass(film, lite) {
  return new Pass('clouds', `uniform sampler2D uDepth; uniform vec4 uC; uniform mat4 uInvM; ${NORTHL}
    const float LO = 34., HI = 121.;
    float dens(vec3 p, float lod){ float h = (p.y - LO) / (HI - LO); float reach = ss(-940., -800., p.z) * ss(-395., -470., p.z); vec3 q = p + vec3(uT * 1.1, 0., uT * .5); float a = textureLod(uN3, q * .0062, 0.).r + textureLod(uN3, q * .0190 + .3, 0.).g * .50, e = textureLod(uN3, q * .058, 0.).g; float base = ss(-.05, .16, h) * ss(1.06, .70 + .30 * (a - .7), h); float floor1 = ss(.45, .80, h) * ss(-560., -640., p.z) * .42; float d = (a - 1.02 + floor1) * reach + base * .30 - .30 - (1. - reach) * 1.7 - ss(6.95, 7.03, uS) * .9 - (1. - e) * .26 * (1. - .7 * ss(60., 400., lod)); return sat(d * 5.5) * uC.x * ss(3., 34., lod); }
    void main(){ vec4 q = uInvM * vec4(v * 2. - 1., 1., 1.); vec3 dir = normalize(q.xyz / q.w - uEye); float z = textureLod(uDepth, v, 0.).r; float far1 = 4000.; { vec4 w = uInvM * vec4(v * 2. - 1., z * 2. - 1., 1.); far1 = z > .999999 ? 4000. : length(w.xyz / w.w - uEye); }
      float a = (LO - uEye.y) / dir.y, b = (HI - uEye.y) / dir.y; if (abs(dir.y) < 1e-4) { bool in0 = uEye.y > LO && uEye.y < HI; a = in0 ? 0. : 1e6; b = in0 ? 1e6 : -1.; } float t0 = max(min(a, b), .6), t1 = min(max(a, b), min(far1, 1500.)); vec3 c = vec3(0.); float T = 1.;
      if (t1 > t0) { const float N = ${lite ? '18.' : '30.'}; float j = ign(gl_FragCoord.xy + fract(uT * .5) * 0.), pt = t0; float k = pow((t1 + 6.) / (t0 + 6.), 1. / N); float s = t0 + 6.; vec4 st = textureLod(uStir, v, 0.);
        for (float i = 0.; i < N; i++) { float ns = s * k, t = mix(s, ns, j) - 6.; vec3 p = uEye + dir * t; p.xy += st.xy * min(t, 60.) * .12; float d = dens(p, t); if (d > .003) { float h = (p.y - LO) / (HI - LO); vec3 U = vec3(-.37, .80, -.47); float up = exp(-(dens(p + U * 11., 99.) * 1.2 + dens(p + U * 30., 99.) * 1.3)), dn = exp(-dens(p - vec3(0., 15., 0.), 99.) * 2.2); float pk = ss(-.3, .5, tnl(p.xz * .006, 0.).x);
          vec3 lit = mix(vec3(.50, .19, 1.05), vec3(1.05, .27, .74), pk * ss(.3, 1., h)) * up * ss(-.1, .9, h) * 1.15 + mix(vec3(.085, .12, .82), vec3(.46, .17, .80), pk) * dn * ss(.80, .0, h) * .72 + vec3(.016, .013, .072); lit += vec3(.55, .42, 1.30) * pow(max(dot(dir, normalize(vec3(0., .62, -.78))), 0.), 22.) * .42 * up;
          float al = (1. - exp(-d * (ns - s) * .085)) * exp(-t * .0085 * ss(54., 22., uEye.y)); lit = mix(lit, violet(normalize(vec3(dir.x, .05, dir.z))) * 1.2 + vec3(.10, .035, .16), 1. - exp(-t * .0011)); c += lit * al * T; T *= 1. - al; if (T < .01) break; } s = ns; } }
      o = vec4(c, 1. - T); }`, { ...NORTH, uDepth: u(film.depth), uC: u(V4(1, 0, 0, 0)), uInvM: uInv });
}
