/*
 * The cabin where the flight begins and ends. Dark timber, one lamp, the last cold light from a window behind us, and a
 * glass prism on the desk. It is an A-frame: the house, the room and the glass are one and the same triangle.
 * How the light fills the room was worked out once, by following a thousand paths of light from every spot (bake.js),
 * and saved as one small picture with three layers: the lamp, the window, and the glass together with the screen.
 */
import { THREE } from '../../engine/three.js';
import { TAU, rng, spectrum, toSRGB } from '../../engine/math.js';
import { u, V3, V4, mat, mesh, copies, grid, Shape, drawn, rest } from './kit.js';
import { gn, fbm } from './noise.js';

/* metres, seen from the desk: x right, y up from the desk top, z towards us; the glass stands at the origin */
export const FLOOR = -0.78, APEX = 3.6, SLOPE = 0.54, BACK = -0.62, FRONT = 3.4, W = 512, H = 512;
export const LAMP = [0.69, 0.285, -0.28], PANE = { y: 0.55, hw: 0.6, hh: 0.52, bx: 0.2, by: 0.19, t: 0.021 };
export const GLASS = { w: 3.3 * 0.54 / 38, h: 3.3 / 38, d: 0.075 };
const wid = (y) => (APEX - y) * SLOPE;

/* boxes: middle, size, turn, lean */
const turned = (c, ry, rx, x, y, z) => { const a = Math.cos(rx), b = Math.sin(rx), y1 = a * y - b * z, z1 = b * y + a * z, p = Math.cos(ry), q = Math.sin(ry); return [c[0] + p * x + q * z1, c[1] + y1, c[2] - q * x + p * z1]; };
const BASE = [[0.35, 0.0085, -0.10], [0.33, 0.013, 0.225], -0.28, 0], LEAN = -0.26, LIDH = 0.212, hinge = [0, 0.0065, -0.1125];
const LID = [turned(BASE[0], BASE[2], 0, 0, hinge[1] + Math.cos(LEAN) * LIDH / 2, hinge[2] + Math.sin(LEAN) * LIDH / 2), [0.33, LIDH, 0.007], BASE[2], LEAN];
export const BOXES = [
  [[0, -0.0225, -0.005], [2.0, 0.045, 1.11], 0, 0], [[0, -0.145, 0.49], [1.80, 0.20, 0.03], 0, 0], [[-0.94, -0.41, 0.48], [0.08, 0.74, 0.08], 0, 0], [[0.94, -0.41, 0.48], [0.08, 0.74, 0.08], 0, 0],
  BASE, LID, [[-0.40, 0.0085, 0.20], [0.15, 0.017, 0.21], 0.36, 0],
];
export const CUP = [-0.52, 0.02, 0.041, 0.088], FOOT = [LAMP[0], LAMP[2], 0.062, 0.014], SHADE = [0.215, 0.37, 0.122, 0.074];

/* every surface that catches light: a function of two numbers, how fine its mesh is, how many dots its light gets, what it is made of
   0 wall 1 desk 2 floor 3 roof 4 metal 5 keys 6 screen 7 cup 8 coffee 9 shade 10 brass 11 cover 12 pages */
export function patches() {
  const L = [], add = (tag, w, h, f, nu = 1, nv = 1) => L.push({ tag, w, h, f, nu, nv }), m = (a, b, t) => a + (b - a) * t;
  add(1, 380, 212, (s, t) => [m(-1, 1, s), 0, m(0.55, -0.56, t)]);
  add(0, 378, 154, (s, t) => [m(-1.35, 1.35, s), m(-0.08, 1.02, t), BACK + 0.0012]);
  add(2, 120, 102, (s, t) => [m(-wid(FLOOR), wid(FLOOR), s), FLOOR, m(FRONT, BACK, t)]);
  add(0, 126, 116, (s, t) => { const y = m(FLOOR, APEX, t * 0.985); return [m(-1, 1, s) * wid(y), y, BACK]; }, 10, 26);
  add(3, 84, 104, (s, t) => { const y = m(FLOOR, APEX, t); return [-wid(y), y, m(FRONT, BACK, s)]; }, 1, 1);
  add(3, 84, 104, (s, t) => { const y = m(FLOOR, APEX, t); return [wid(y), y, m(BACK, FRONT, s)]; }, 1, 1);
  const face = (b, k, tag, w, h) => { const [c, z, ry, rx] = b, x = z[0] / 2, y = z[1] / 2, d = z[2] / 2; add(tag, w, h, (s, t) => { const a = s * 2 - 1, e = t * 2 - 1; return k === 'z' ? turned(c, ry, rx, a * x, e * y, d) : k === 'y' ? turned(c, ry, rx, a * x, y, -e * d) : k === 'x' ? turned(c, ry, rx, x, e * y, -a * d) : turned(c, ry, rx, -x, e * y, a * d); }); };
  face(BOXES[0], 'z', 1, 120, 6); face(BOXES[1], 'z', 1, 120, 10); for (const b of [BOXES[2], BOXES[3]]) { face(b, 'z', 1, 6, 28); face(b, b[0][0] < 0 ? 'x' : '-x', 1, 6, 28); }
  face(BASE, 'y', 5, 40, 28); for (const k of ['z', 'x', '-x']) face(BASE, k, 4, 24, 4); face(LID, 'z', 6, 40, 28); for (const k of ['y', 'x', '-x']) face(LID, k, 4, 24, 4);
  face(BOXES[6], 'y', 11, 20, 28); for (const k of ['z', 'x', '-x']) face(BOXES[6], k, 12, 20, 4);
  const round = (tag, w, h, x, z, r, y0, y1, nv = 1, inn = 1) => add(tag, w, h, (s, t) => { const a = -s * TAU * inn, q = r(t); return [x + Math.cos(a) * q, m(y0, y1, t), z + Math.sin(a) * q]; }, 40, nv), disc = (tag, w, h, x, z, r, y) => add(tag, w, h, (s, t) => { const a = s * TAU, q = r * m(0.02, 1, t); return [x + Math.cos(a) * q, y, z + Math.sin(a) * q]; }, 40, 1);
  round(7, 48, 14, CUP[0], CUP[1], (t) => CUP[2] * (0.80 + 0.20 * Math.min(1, t * 3.2) ** 0.5), 0, CUP[3], 8); round(7, 48, 8, CUP[0], CUP[1], () => CUP[2] * 0.92, CUP[3] * 0.8, CUP[3], 1, -1); disc(8, 24, 8, CUP[0], CUP[1], CUP[2] * 0.92, CUP[3] * 0.82); add(7, 48, 3, (s, t) => { const a = s * TAU, q = CUP[2] * m(0.92, 1, t); return [CUP[0] + Math.cos(a) * q, CUP[3], CUP[1] + Math.sin(a) * q]; }, 40, 1);
  round(10, 32, 4, FOOT[0], FOOT[1], () => FOOT[2], 0, FOOT[3]); disc(10, 32, 12, FOOT[0], FOOT[1], FOOT[2], FOOT[3]); round(10, 12, 24, FOOT[0], FOOT[1], () => 0.006, FOOT[3], 0.23); round(9, 48, 16, FOOT[0], FOOT[1], (t) => m(SHADE[2], SHADE[3], t), SHADE[0], SHADE[1], 2);
  /* give each one its place in the light picture, highest first */
  let x = 1, y = 1, row = 0; for (const p of [...L].sort((a, b) => b.h - a.h)) { if (x + p.w + 1 > W) { x = 1; y += row + 2; row = 0; } p.x = x; p.y = y; x += p.w + 2; row = Math.max(row, p.h); if (y + p.h > H) throw new Error('light picture full'); }
  return L;
}

/* ---------------------------------------------------------------- pictures */
const css = (c, k = 1) => { const f = (v) => Math.round(255 * Math.max(0, Math.min(1, toSRGB ? toSRGB(Math.max(0, v * k)) : v * k))); return `rgb(${f(c[0])},${f(c[1])},${f(c[2])})`; };
/* the laptop shows a page of 32 small squares */
const screenPic = () => drawn(512, 328, (x, w, h) => { x.fillStyle = '#07080c'; x.fillRect(0, 0, w, h); for (let i = 0; i < 32; i++) { const c = spectrum(i / 31); x.fillStyle = css(c, 0.8); x.fillRect(60 + (i % 8) * 50, 72 + Math.floor(i / 8) * 50, 38, 38); } }, { srgb: true });
/* seven postcards, one from every place on the way */
const cardsPic = () => drawn(1792, 192, (x, w, h) => {
  const g = (a, b, i, y0 = 0, y1 = h) => { const q = x.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, a); q.addColorStop(1, b); x.fillStyle = q; x.fillRect(i * 256, y0, 256, y1 - y0); };
  const R = rng(4); for (let i = 0; i < 7; i++) { x.save(); x.beginPath(); x.rect(i * 256, 0, 256, h); x.clip(); const o = i * 256;
    if (i === 0) { g('#a5341c', '#3b0c08', i); x.fillStyle = '#ffc08a'; x.beginPath(); x.moveTo(o + 118, 0); x.bezierCurveTo(o + 150, 60, o + 104, 90, o + 136, 192); x.lineTo(o + 146, 192); x.bezierCurveTo(o + 122, 96, o + 172, 60, o + 142, 0); x.fill(); x.strokeStyle = 'rgba(40,6,4,.45)'; x.lineWidth = 3; for (let k = 0; k < 9; k++) { x.beginPath(); x.moveTo(o, 10 + k * 24); x.bezierCurveTo(o + 60, k * 24 - 10, o + 90, 40 + k * 20, o + 118, 14 + k * 22); x.stroke(); x.beginPath(); x.moveTo(o + 256, k * 24); x.bezierCurveTo(o + 210, 30 + k * 22, o + 180, k * 20, o + 148, 20 + k * 22); x.stroke(); } }
    if (i === 1) { g('#ffc27a', '#f08a2e', i); x.fillStyle = '#fff0cf'; x.beginPath(); x.arc(o + 178, 64, 15, 0, TAU); x.fill(); x.fillStyle = '#c55a14'; x.beginPath(); x.moveTo(o, 120); x.bezierCurveTo(o + 80, 60, o + 130, 100, o + 256, 130); x.lineTo(o + 256, 192); x.lineTo(o, 192); x.fill(); x.fillStyle = '#5c1f08'; x.beginPath(); x.moveTo(o + 92, 86); x.bezierCurveTo(o + 120, 130, o + 60, 150, o + 120, 192); x.lineTo(o, 192); x.lineTo(o, 124); x.bezierCurveTo(o + 40, 96, o + 60, 84, o + 92, 86); x.fill(); }
    if (i === 2) { g('#ffe9a0', '#e0a510', i); for (const [a, b, r] of [[70, 120, 40], [186, 92, 32], [132, 160, 26]]) { x.fillStyle = '#ffc400'; for (let k = 0; k < 16; k++) { x.save(); x.translate(o + a, b); x.rotate(k / 16 * TAU); x.beginPath(); x.ellipse(r, 0, r * 0.62, r * 0.2, 0, 0, TAU); x.fill(); x.restore(); } x.fillStyle = '#4a2407'; x.beginPath(); x.arc(o + a, b, r * 0.62, 0, TAU); x.fill(); } }
    if (i === 3) { g('#b8e08a', '#1d4a22', i); for (let k = 0; k < 12; k++) { const a = o + R() * 256; x.fillStyle = `rgba(12,48,24,${0.25 + R() * 0.5})`; x.fillRect(a, 0, 5 + R() * 14, 192); } x.fillStyle = '#eaffda'; x.fillRect(o + 120, 40, 14, 130); x.fillStyle = '#0d3a26'; x.beginPath(); x.ellipse(o + 128, 186, 110, 22, 0, 0, TAU); x.fill(); }
    if (i === 4) { g('#5fd0ee', '#04285e', i); x.strokeStyle = 'rgba(210,250,255,.35)'; x.lineWidth = 16; for (let k = 0; k < 5; k++) { x.beginPath(); x.moveTo(o + 90 + k * 24, 0); x.lineTo(o + 20 + k * 54, 192); x.stroke(); } x.fillStyle = '#d8f6ff'; for (let k = 0; k < 26; k++) { x.beginPath(); x.ellipse(o + 60 + R() * 150, 50 + R() * 90, 8, 2.6, -0.2, 0, TAU); x.fill(); } }
    if (i === 5) { g('#5a4ad0', '#1a1760', i); for (let k = 0; k < 7; k++) { const a = o + k * 38 - 6, t = 30 + R() * 70 + Math.abs(k - 3) * -8; x.fillStyle = '#0c0a26'; x.fillRect(a, t, 32, 192); for (let b = 0; b < 40; b++) if (R() < 0.42) { x.fillStyle = R() < 0.2 ? '#ffc277' : '#a9a6ff'; x.fillRect(a + 4 + (b % 4) * 7, t + 8 + Math.floor(b / 4) * 13, 4, 7); } } }
    if (i === 6) { g('#2b0f55', '#8a4bd0', i); x.strokeStyle = 'rgba(255,120,225,.75)'; x.lineWidth = 9; x.shadowColor = '#d060ff'; x.shadowBlur = 24; x.beginPath(); x.moveTo(o - 10, 70); x.bezierCurveTo(o + 80, 10, o + 150, 100, o + 266, 30); x.stroke(); x.shadowBlur = 0; x.fillStyle = '#d9c8ff'; x.beginPath(); x.moveTo(o, 192); x.lineTo(o + 70, 104); x.lineTo(o + 118, 156); x.lineTo(o + 176, 92); x.lineTo(o + 256, 178); x.lineTo(o + 256, 192); x.fill(); x.fillStyle = '#ffc65a'; x.fillRect(o + 122, 168, 7, 8); }
    x.restore(); }
}, { srgb: true });

export const TIMBER = `
/* boards: rings around the middle of a tree, cut lengthwise. q: metres along and across */
vec4 board(vec2 q, float bw, float seed, out vec2 edge){
  float id = floor(q.y / bw), f = q.y - (id + .5) * bw; float r1 = h11(id * 3.17 + seed), r2 = h11(id * 7.71 + seed + 4.), r3 = h11(id * 1.93 + seed + 8.); edge = vec2(bw * .5 - abs(f), sign(f));
  float x = q.x + r1 * 37., dep = .006 + .070 * abs(tn(vec2(x * .55, id * 5.3 + seed)).x + (r2 - .5) * .7), y = f - (r3 - .5) * bw * 1.1 + .030 * tn(vec2(x * 1.1, id * 3.1 + seed + 9.)).y;
  float k = tn(vec2(x * .8, id * 9.7)).b; float rr = sqrt(y * y + dep * dep) * (118. + 50. * r3) + tn(vec2(x * 2.6, y * 40.)).x * .8 + tn(vec2(x * .7, y * 17.)).y * 1.6, fw = fwidth(rr); float s = fract(rr); float late = smoothstep(.10, .82, s) * smoothstep(1., .90, s) * (.55 + .45 * h11(floor(rr) + id * 7.)); late = mix(late, .36, ss(.30, .95, fw));
  float fib = tn(vec2(x * 7., q.y * 330.)).x + .6 * tn(vec2(x * 21., q.y * 760. + 7.)).y; return vec4(late, fib, r1, r2); }`;

export function buildCabin(pack) {
  const group = new THREE.Group(), L = patches(), s = new Shape(), lm = [];
  for (const p of L) { const a = s.t.length; s.skin(p.f, p.nu, p.nv, p.tag); for (let i = a; i < s.t.length; i += 2) lm.push((p.x + 0.5 + s.t[i] * (p.w - 1)) / W, (p.y + 0.5 + s.t[i + 1] * (p.h - 1)) / H); }
  /* postcards on the wall */
  const wp = L[1], R = rng(8); for (let i = 0; i < 7; i++) { const cx = (i - 3) * 0.128 + (R() - 0.5) * 0.006, cy = 0.405 + (R() - 0.5) * 0.012, a = (R() - 0.5) * 0.09, c = Math.cos(a), q = Math.sin(a), b = s.t.length; s.skin((x, y) => { const X = (x - 0.5) * 0.094, Y = (y - 0.5) * 0.070; return [cx + c * X - q * Y, cy + q * X + c * Y, BACK + 0.004 + 0.004 * (y - 0.5) ** 2]; }, 1, 2, 20 + i); for (let k = b; k < s.t.length; k += 2) { const v = k / 2 * 3, X = (s.p[v] + 1.35) / 2.7, Y = (s.p[v + 1] + 0.08) / 1.1; lm.push((wp.x + 0.5 + X * (wp.w - 1)) / W, (wp.y + 0.5 + Y * (wp.h - 1)) / H); } }
  const g = s.geo(); g.setAttribute('lm', new THREE.BufferAttribute(new Float32Array(lm), 2));
  const HOMEU = { uHome: u(V4(0, 0, 0, 38)), uWarm: u(1), uCold: u(1), uFan: u(1) }, M = pack.light.M;
  const V = 'in vec3 position, normal; in vec2 uv, lm; in float tag; out vec3 vL, vN; out vec2 vU, vM; flat out float vT; void main(){ vL = position; vN = normal; vU = uv; vM = lm; vT = tag; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }';
  const wallAt = `(vec2(${(wp.x + 0.5).toFixed(1)}, ${(wp.y + 0.5).toFixed(1)}) + clamp((q + vec2(1.35, .08)) / vec2(2.7, 1.1), 0., 1.) * vec2(${wp.w - 1}., ${wp.h - 1}.)) / vec2(${W}., ${H}.)`;
  const LIT = `uniform sampler2D uLight, uCards, uScreen; uniform vec4 uHome; uniform float uWarm, uCold, uFan, uTurn; uniform vec3 uSeven[7];
    const vec3 LAMP = vec3(${LAMP.join(', ')}), WINP = vec3(0., .75, 3.4);
    vec3 E3(vec2 m){ vec3 e = texture(uLight, m).rgb; return e * e * vec3(${M.map((v) => v.toFixed(3)).join(', ')}); }
    vec3 tint(vec3 e){ return vec3(.090, .058, .115) + vec3(1., .46, .150) * 4.6 * uWarm * e.r + vec3(.25, .27, 1.02) * 2.35 * uCold * e.g + vec3(.66, .80, 1.1) * 2.4 * e.b; }
    vec3 seven(float t){ float x = clamp(t, 0., 1.) * 6.; int i = int(min(x, 5.999)); return mix(uSeven[i], uSeven[i + 1], x - float(i)); }
    /* the seven colours leave the glass to the left, cross the desk and climb the wall */
    vec3 fan(vec3 p, vec3 n){ vec3 d = p - vec3(-.030, .034, -.045); if (d.x > 0. || p.y < -.006) return vec3(0.); float r = length(d), a = atan(-d.z, -d.x); float t = (a - .66 - uTurn) / .52; float e = d.y / r; float band = ss(-.06, .05, t) * ss(1.06, .95, t) * ss(.20, .13, e) * ss(.02, .10, r); float c = max(dot(n, -d / r), 0.); vec3 s = seven(1. - t); return s * s * band * (c * .60 / (r * r + .05) + .03) * (.86 + .14 * tnl(vec2(a * 60., e * 20.), 0.).x) * uFan; }`;
  const cabin = mat('cabin', V, `in vec3 vL, vN; in vec2 vU, vM; flat in float vT; ${LIT}${TIMBER}
    void main(){
      vec3 eye = (uEye - uHome.xyz) / uHome.w, w = vL - eye; float d = length(w); vec3 v = -w / d, n = normalize(vN), nn = n, al = vec3(.1), em = vec3(0.); float gloss = 0., spec = .04, occ = 1.;
      if (vT < 3.5) {
        vec2 q = vT < .5 ? vL.xy + vec2(0., .052) : vT < 1.5 ? (n.y > .5 ? vL.xz + vec2(0., .02) : vL.xy * vec2(1., 1.) + vec2(4., 3.)) : vT < 2.5 ? vL.zx : vec2(vL.z, vL.y * 1.136); float bw = vT < .5 ? .158 : vT < 1.5 ? (n.y > .5 ? .1866 : 1.) : vT < 2.5 ? .17 : .20; vec2 ed; vec4 b = board(q, bw, vT * 17. + 2., ed);
        vec3 lo = vec3(.070, .033, .0175), hi = vec3(.225, .120, .062); if (vT > .5 && vT < 1.5) { lo = vec3(.086, .038, .0175); hi = vec3(.270, .136, .064); } float big = tn(vec2(q.x * 1.7, q.y * 9.) + b.z * 9.).x; al = mix(hi, lo, sat(b.x * .80 + .12 + .20 * b.y + .35 * big)) * (.66 + .60 * b.z);
        float fine = 1. / (1. + d * .5); vec3 across = vT < .5 ? vec3(0., 1., 0.) : vT < 1.5 ? (n.y > .5 ? vec3(0., 0., 1.) : vec3(0., 1., 0.)) : vT < 2.5 ? vec3(1., 0., 0.) : normalize(cross(n, vec3(0., 0., 1.)));
        float gapw = vT > .5 && vT < 1.5 ? .0035 : .009, e = ed.x; occ = mix(.10, 1., ss(0., gapw, e)) * (vT > .5 && vT < 1.5 ? 1. : mix(.72, 1., ss(0., .03, e))); if (n.y < .5 && vT > .5 && vT < 1.5) occ = 1.;
        nn = normalize(n + across * ed.y * ss(gapw * 2.2, 0., e) * .85 + across * (b.y * .12 + (b.x - .4) * .035) * fine); gloss = vT > .5 && vT < 1.5 ? (n.y > .5 ? .75 : .3) : vT < .5 ? .22 : .35;
      } else if (vT < 4.5) { al = vec3(.20, .20, .215); gloss = .8; spec = .35; }
      else if (vT < 5.5) { al = vec3(.17, .17, .185); vec2 k = (vU - vec2(.055, .42)) / vec2(.89, .50); if (k.x > 0. && k.x < 1. && k.y > 0. && k.y < 1.) { vec2 f = fract(k * vec2(14., 5.)); float key = ss(.0, .10, min(f.x, 1. - f.x)) * ss(0., .12, min(f.y, 1. - f.y)); al = mix(al * .5, vec3(.018), key); } if (abs(vU.x - .5) < .17 && abs(vU.y - .20) < .14) al *= .86; gloss = .4; spec = .2; }
      else if (vT < 6.5) { al = vec3(.012); gloss = 1.; vec2 k = (vU - .5) / vec2(.94, .92) + .5; if (k.x > 0. && k.x < 1. && k.y > 0. && k.y < 1.) em = texture(uScreen, k).rgb * 1.5 + vec3(.010, .013, .020); }
      else if (vT < 7.5) { float g1 = tn(vec2(vU.x * 60., vU.y * 9.)).x; al = mix(vec3(.46, .43, .40), vec3(.13, .15, .20), ss(.30, .34, vU.y + .04 * g1)) * (1. + .25 * g1); gloss = .8; }
      else if (vT < 8.5) { al = vec3(.020, .009, .004); gloss = 1.; }
      else if (vT < 9.5) { float th = tn(vec2(vU.x * 420., vU.y * 60.)).x + tn(vec2(vU.x * 90., vU.y * 260.)).y; al = vec3(.5); float g1 = mix(.55, 1.2, exp(-pow((vU.y - .38) * 2.1, 2.))); em = vec3(1.95, .92, .315) * g1 * (1. + .22 * th) * (.72 + .28 * pow(sat(dot(n, v)), .6)) * uWarm * 1.25; }
      else if (vT < 10.5) { al = vec3(.13, .085, .035); gloss = .9; spec = .5; }
      else if (vT < 11.5) { al = vec3(.055, .022, .020) * (1. + .5 * tn(vU * vec2(30., 40.)).x); gloss = .3; if (abs(vU.x - .92) < .012) al = vec3(.25, .20, .14); }
      else if (vT < 12.5) { al = vec3(.42, .38, .31) * (.9 + .1 * sin(vU.y * 46.)); }
      else { vec2 c = (vU - .5) / vec2(.90, .86) + .5; al = vec3(.60, .57, .52); if (c.x > 0. && c.x < 1. && c.y > 0. && c.y < 1.) al = texture(uCards, vec2((vT - 20. + mix(.012, .988, c.x)) / 7., c.y)).rgb * .85; gloss = .25; }
      vec3 e = E3(vM), l0 = normalize(LAMP - vL), l1 = normalize(WINP - vL), l2 = normalize(vec3(0., .05, -.02) - vL);
      e *= clamp(vec3(1.) + 1.7 * vec3(dot(nn - n, l0), dot(nn - n, l1), dot(nn - n, l2)), .25, 2.2); if (vT > .5 && vT < 1.5 && n.z > .5) e.g *= .62; vec3 c = al * tint(e) * occ + em; vec3 fn = fan(vL, nn); c += (al * .9 + .012) * fn * occ * 2.2;
      /* polish: the lamp, the lit wall and the ray seen again in the wood */
      vec3 rd = reflect(-v, normalize(mix(n, nn, .35))); float fr = spec + (1. - spec) * pow(1. - sat(dot(n, v)), 5.); vec3 re = vec3(0.);
      if (rd.z < -.02) { float t = (${BACK.toFixed(2)} - vL.z) / rd.z; vec2 q = vL.xy + rd.xy * t; re = tint(textureLod(uLight, ${wallAt}, 2.5).rgb * textureLod(uLight, ${wallAt}, 2.5).rgb * vec3(${M.map((x) => x.toFixed(3)).join(', ')})) * vec3(.13, .068, .036); vec3 z = LAMP + vec3(0., .005, 0.) - vL; float m = max(dot(z, rd), 0.); vec2 o2 = vec2(length((z - rd * m).xz), (z - rd * m).y); re += vec3(1.95, .92, .315) * exp(-pow(o2.x / .115, 4.) - pow(o2.y / .09, 4.)) * uWarm; vec3 lp = vec3(${LID[0].map((x) => x.toFixed(3)).join(', ')}) - vL; m = max(dot(lp, rd), 0.); vec3 lq = lp - rd * m; re += vec3(.10, .12, .16) * exp(-pow(length(lq.xz) / .15, 4.) - pow(lq.y / .10, 4.)); }
      re += vec3(.10, .085, .34) * uCold * ss(.0, 1., rd.z) * .5; c += re * fr * gloss * mix(.5, 1., occ);
      vec3 ra = (uRayA - uHome.xyz) / uHome.w; vec3 rb = uRayB; float un = uUnit / uHome.w * 38.; vec3 z = vL - ra; float tr = clamp(dot(z, rb), 0., max((0. - ra.z) / min(rb.z, -.05), 0.)); vec3 toR = ra + rb * tr - vL; float dl = length(toR); c += al * occ * vec3(1., .97, .94) * uRayI * sat(dot(nn, toR / dl) * .7 + .3) * .0045 / (dl * (dl + .030));
      if (n.y > .5 && vT > .5 && vT < 1.5) { vec3 a2 = vec3(ra.x, -ra.y, ra.z), b2 = vec3(rb.x, -rb.y, rb.z), cr = cross(-v, b2); float dd = abs(dot(a2 - eye, cr)) / max(length(cr), 1e-4); float at = dot(vL - a2, b2); c += vec3(1., .97, .94) * exp(-pow(dd / (.0045 + d * .0075), 2.)) * .030 * (fr * 6. + .05) * step(vL.z, .6) * ss(.004, .05, vL.z) * exp(-max(vL.z, 0.) * 4.5) * uRayI; }
      o = vec4(c, 1.); }`, { uniforms: { ...HOMEU, uLight: u(pack.light.tex), uCards: u(cardsPic()), uScreen: u(screenPic()), uSeven: u([0, 0.12, 0.28, 0.47, 0.69, 0.84, 1].map((t) => V3(...spectrum(t)))) }, side: THREE.DoubleSide });
  const room = mesh(g, cabin, 1); group.add(room);

  /* the glass: its front is the way into the first place, so it is cut out of the picture and only its edges and glints are drawn */
  const { w: gw, h: gh, d: gd } = GLASS, tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-gw, 0, 0, gw, 0, 0, 0, gh, 0]), 3));
  const PV = 'in vec3 position; out vec3 vL; void main(){ vL = position; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }';
  const door = mesh(tri, mat('door', PV, 'in vec3 vL; void main(){ o = vec4(0.); }', { colorWrite: false, depthWrite: false, stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp, side: THREE.DoubleSide }), -900); group.add(door);
  const sides = new Shape().skin((a, t) => [(a * 2 - 1) * gw * (1 - t * 0.999), gh * t, 0.0002], 24, 24, 0).geo();
  const crystal = () => mat('glass', 'in vec3 position, normal; in vec2 uv; in float tag; out vec3 vL, vN; out vec2 vU; flat out float vT; void main(){ vL = position; vN = normal; vU = uv; vT = tag; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }', `in vec3 vL, vN; in vec2 vU; flat in float vT; uniform vec4 uHome; uniform float uWarm, uCold, uInside; uniform vec3 uSeven[7];
    vec3 seven(float t){ float x = clamp(t, 0., 1.) * 6.; int i = int(min(x, 5.999)); return mix(uSeven[i], uSeven[i + 1], x - float(i)); }
    void main(){ vec3 eye = (uEye - uHome.xyz) / uHome.w, v = normalize(eye - vL), n = normalize(vN); if (dot(n, v) < 0.) n = -n; float px = length(eye - vL) * uPx; const float A = ${(1 / Math.hypot(1, 0.54)).toFixed(5)}; float e0 = vL.y, e1 = (${gw.toFixed(5)} - vL.x - vL.y * .54) * A, e2 = (${gw.toFixed(5)} + vL.x - vL.y * .54) * A; float e = min(e0, min(e1, e2)); vec3 c = vec3(0.); float a = 0.;
      if (vT < .5) { float near = ss(.05, .5, eye.z), w = max(.0011, px * .9), l = exp(-pow(e / w, 2.)), in1 = exp(-pow((e - .0052) / max(.0009, px * .7), 2.)); float wob = .55 + .45 * sin(vL.x * 90. + vL.y * 140. + eye.x * 60. + eye.z * 7.);
        c += (vec3(.95, 1.0, 1.15) * (e1 < e2 ? .55 : 1.) + vec3(1.2, .55, .2) * uWarm * step(e1, e2) * .9) * l * .85 * near; c += seven(fract(vL.y * 13. + vL.x * 6.)) * in1 * wob * .35 * near; a = l * .25 * near;
        float sh = ss(.022, .0, abs(vL.x * .8 + vL.y * .46 - .030 + .02 * eye.x)) ; c += (vec3(.20, .22, .55) * uCold * .30) * sh * near * .35; float hot = exp(-dot(vL.xy - vec2(0., .040), vL.xy - vec2(0., .040)) / (.0026 * .0026 + px * px * 3.)); c += vec3(2.2, 2.1, 2.) * hot * near * .8;
        if (uInside > 0.) { float g = 1. - min(e1, e2) / .042; vec3 s = seven(clamp((1. - vL.y / ${gh.toFixed(4)}) * 1.05, 0., 1.)); c += s * s * (.35 + .8 * g) * uInside * 1.1; a = max(a, uInside * .9); } }
      else { float fr = .06 + .94 * pow(1. - sat(dot(n, v)), 4.); vec3 r = reflect(-v, n); c = (vT < 1.5 ? vec3(1.1, .50, .17) * uWarm : vec3(.26, .24, .85) * uCold) * (fr * .8 + .10) + seven(vU.y * .9 + .05) * .16 * (vT < 1.5 ? .5 : 1.); float l = exp(-pow(min(min(vU.x, 1. - vU.x) * ${gd.toFixed(3)}, min(vU.y, 1. - vU.y) * .09) / max(.0011, px), 2.)); c += vec3(.8, .85, 1.) * l * .6; a = .55; }
      o = vec4(c, a); }`, { uniforms: { ...HOMEU, uInside: u(0), uSeven: cabin.uniforms.uSeven }, blend: 'over', side: THREE.DoubleSide }), glass = mesh(sides, crystal(), 40); group.add(glass);
  const flanks = mesh(new Shape().skin((a, t) => [gw * (1 - t), gh * t, -gd * a], 1, 1, 1).skin((a, t) => [-gw * (1 - t), gh * t, -gd * (1 - a)], 1, 1, 2).geo(), crystal(), 39); flanks.material.uniforms = glass.material.uniforms; group.add(flanks);

  /* steam from the cup */
  const steam = mesh(copies(grid(1, 14), 3, { aS: [new Float32Array([0, 1, 2]), 1] }), mat('steam', `in vec3 position; in float aS; out vec2 vU; out float vS; uniform vec4 uHome; void main(){ vec3 eye = (uEye - uHome.xyz) / uHome.w; float h = position.y, t = uT * .5; vec3 c = vec3(${CUP[0]}, ${CUP[3]} + h * .24, ${CUP[1]}); vec4 st = stirAt(projectionMatrix * viewMatrix * modelMatrix * vec4(c, 1.)); c.x += (.020 * sin(h * 7. - t * 2. + aS * 2.1) + .012 * sin(h * 13. - t * 3.1 + aS)) * h * 1.6 + st.x * .10 * h; vec2 to = normalize(c.xz - eye.xz); vec3 r = vec3(-to.y, 0., to.x); vS = aS; vU = vec2(position.x, h); gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(c + r * (position.x - .5) * (.045 + .10 * h), 1.); }`,
    `in vec2 vU; in float vS; uniform float uWarm, uCold; void main(){ float x = vU.x * 2. - 1.; float n = tn(vec2(vU.x * 2.2 + vS * 9., vU.y * 3. - uT * .30 - vS)).x + .6 * tn(vec2(vU.x * 5. + vS * 3., vU.y * 6. - uT * .52)).y; float a = sat(n * 1.4 + .12) * (1. - x * x) * ss(0., .12, vU.y) * ss(1., .25, vU.y) * .55; o = vec4((vec3(1., .5, .2) * .16 * uWarm + vec3(.28, .26, .8) * .20 * uCold) * a, 0.); }`, { uniforms: HOMEU, blend: 'add', side: THREE.DoubleSide }), 41); group.add(steam);
  return { group, room, door, glass, flanks, home: HOMEU, /** the big one we start in (true) or the real one in the snow (false) */
    put(big, at) { const k = big ? 38 : 1; group.scale.setScalar(k); group.position.set(big ? 0 : at.x, big ? 0 : at.y, big ? 0 : at.z); HOMEU.uHome.value.set(group.position.x, group.position.y, group.position.z, k); glass.material.uniforms.uInside.value = big ? 0 : 1; } };
}

/* ice flowers: twigs that grow from the edge of a pane, thickest in its corners */
const frostPic = () => drawn(512, 512, async (x, w, h) => {
  x.clearRect(0, 0, w, h); const R = rng(8); x.strokeStyle = '#fff'; x.lineCap = 'round';
  const twig = (px, py, a, l, t, n) => { const k = 8; let cx = px, cy = py; for (let i = 0; i < k; i++) { const f = 1 - i / k, nx = cx + Math.cos(a) * l / k, ny = cy + Math.sin(a) * l / k; x.globalAlpha = 0.22 + 0.55 * f; x.lineWidth = Math.max(0.7, t * f); x.beginPath(); x.moveTo(cx, cy); x.lineTo(nx, ny); x.stroke(); if (n) for (const d of [-1, 1]) twig(nx, ny, a + d * (0.98 + R() * 0.16), l * 0.36 * f * (0.5 + R() * 0.9), t * 0.55, n - 1); cx = nx; cy = ny; a += (R() - 0.5) * 0.20; } };
  for (let i = 0; i < 150; i++) { if (i % 6 === 0) await rest(); const s = i & 3; let q = R() < 0.72 ? 0.5 * R() ** 2.4 : 0.5 * R(); const l = (26 + 120 * R()) * (0.30 + 1.15 * Math.exp(-q * 7)); if (R() < 0.5) q = 1 - q; const px = s === 0 ? q * w : s === 1 ? w : s === 2 ? q * w : 0, py = s === 0 ? 0 : s === 1 ? q * h : s === 2 ? h : q * h; twig(px, py, [Math.PI / 2, Math.PI, -Math.PI / 2, 0][s] + (R() - 0.5) * 1.5, l, 2.2, 1); }
  x.globalAlpha = 1; for (const [a, b, r, k] of [[0, 0, 170, 0.5], [w, 0, 130, 0.4], [0, h, 210, 0.6], [w, h, 180, 0.55]]) { const g = x.createRadialGradient(a, b, 0, a, b, r); g.addColorStop(0, `rgba(255,255,255,${k})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }
});

/* ---------------------------------------------------------------- the house around it, in the snow */
export async function buildHouse(at, NORTHL, uni) {
  const frost = await frostPic();
  const s = new Shape(), Z = FRONT + 0.07, out = (y) => wid(y) + 0.10, m = (a, b, t) => a + (b - a) * t, P = PANE, y0 = P.y - P.hh, y1 = P.y + P.hh;
  const strip = (a, b, l, r, n = 1) => s.skin((x, t) => { const y = m(a, b, t); return [m(l(y), r(y), x), y, Z]; }, 1, n, 0);
  strip(FLOOR - 1.2, y0, (y) => -out(y), out); strip(y1, APEX + 0.1, (y) => -out(y), out); strip(y0, y1, (y) => -out(y), () => -P.hw); strip(y0, y1, () => P.hw, out);
  /* the opening, frame and bars */
  s.skin((a, t) => [m(-P.hw, P.hw, a), y0, m(Z, FRONT - 0.02, t)], 1, 1, 3).skin((a, t) => [m(P.hw, -P.hw, a), y1, m(Z, FRONT - 0.02, t)], 1, 1, 3).skin((a, t) => [-P.hw, m(y0, y1, t), m(Z, FRONT - 0.02, a)], 1, 1, 3).skin((a, t) => [P.hw, m(y0, y1, t), m(FRONT - 0.02, Z, a)], 1, 1, 3);
  s.box(0, y0 - 0.035, Z + 0.02, P.hw * 2 + 0.2, 0.07, 0.10, 2).box(0, y1 + 0.03, Z + 0.015, P.hw * 2 + 0.16, 0.06, 0.05, 2).box(-P.hw - 0.03, P.y, Z + 0.015, 0.06, P.hh * 2, 0.05, 2).box(P.hw + 0.03, P.y, Z + 0.015, 0.06, P.hh * 2, 0.05, 2);
  for (const q of [-P.bx, P.bx]) s.box(q, P.y, FRONT + 0.03, P.t * 2, P.hh * 2, 0.035, 2); for (const q of [-P.by, P.by]) s.box(0, P.y + q, FRONT + 0.03, P.hw * 2, P.t * 2, 0.03, 2);
  /* snow on the sill */
  s.skin((a, t) => { const x = m(-P.hw - 0.09, P.hw + 0.09, a), q = Math.sin(Math.PI * Math.min(1, Math.max(0, t))); return [x, y0 + 0.0 + (0.055 + 0.018 * gn(x * 5, 3)) * q * Math.min(1, (1 - Math.abs(a * 2 - 1)) * 9) ** 0.5, m(Z + 0.075, Z - 0.03, t)]; }, 30, 7, 1);
  /* roof: boards, and a deep layer of snow with a soft lower edge */
  const zf = FRONT + 0.55, zb = BACK - 0.5, nx = 1 / Math.hypot(1, SLOPE), ny = SLOPE * nx;
  for (const d of [-1, 1]) { const lay = (q, y, z) => [d * (wid(y) + 0.02) + d * nx * q, y + ny * q, z], th = (y, z) => 0.30 + 0.07 * fbm(z * 0.9 + d * 7, y * 0.9, 2) + 0.05 * gn(z * 2.3 + d, y * 2.1), E = (t) => Math.min(1, Math.min(t, 1 - t) * 16) ** 0.5;
    s.skin((a, t) => { const y = m(FLOOR - 1.1, APEX + 0.03, t), z = d > 0 ? m(zb, zf, a) : m(zf, zb, a); return lay(0.16 + (th(y, z) - 0.05) * E(a), y, z); }, 22, 44, 1);
    s.skin((a, t) => { const y = m(FLOOR - 1.1, APEX + 0.1, t); return lay(d > 0 ? a * 0.16 : (1 - a) * 0.16, y, zf - 0.03); }, 1, 1, 2); s.skin((a, t) => { const y = m(FLOOR - 1.1, APEX, t), z = d > 0 ? m(zf, FRONT, a) : m(FRONT, zf, a); return lay(0, y, z); }, 1, 1, 4); }
  s.box(0.95, 2.75, 0.5, 0.52, 2.1, 0.52, 5).box(0.95, 3.84, 0.5, 0.60, 0.10, 0.60, 5); s.skin((a, t) => { const x = m(-0.31, 0.31, a), z = m(0.31, -0.31, t); return [0.95 + x, 3.89 + 0.13 * (Math.max(0, 1 - (x / 0.31) ** 4) * Math.max(0, 1 - (z / 0.31) ** 4)) ** 0.4, 0.5 + z]; }, 10, 10, 1);
  const group = new THREE.Group(); group.position.set(at.x, at.y, at.z); const O = `vec3(${at.x.toFixed(2)}, ${at.y.toFixed(2)}, ${at.z.toFixed(2)})`;
  group.add(mesh(s.geo(), mat('house', 'in vec3 position, normal; in float tag; out vec3 vL, vN, vP; flat out float vT; void main(){ vL = position; vN = normal; vT = tag; vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }', `in vec3 vL, vN, vP; flat in float vT; ${NORTHL}${TIMBER}
    void main(){ vec3 n = normalize(vN), V = normalize(uEye - vP); vec3 nn = n, al; float ao = 1.; vec2 ed; vec2 q = vL.xy - vec2(0., .55); vec2 wq = max(abs(q) - vec2(.6, .52), 0.); float wd = length(wq);
      if (vT > .5 && vT < 1.5) { vec4 a = tn(vL.zy * 1.3 + vL.x), b = tn(vL.zy * 5. + vL.x * 3.); nn = normalize(n + vec3(0., a.x + b.y * .5, a.y + b.x * .5) * .22); al = vec3(.80, .78, .92); }
      else if (vT > 4.5) { vec2 k = vec2(vL.x + vL.z, vL.y) * vec2(5., 7.); k.x += .5 * mod(floor(k.y), 2.); vec2 f = fract(k); al = vec3(.085, .075, .10) * (.5 + .9 * h12(floor(k))) * ss(0., .12, min(min(f.x, 1. - f.x), min(f.y, 1. - f.y))); }
      else { vec4 b = board(vT > 1.5 && vT < 2.5 ? vL.xy + 9. : vec2(vL.y, vL.x + .08), vT > 1.5 && vT < 2.5 ? .5 : .175, 31., ed); al = mix(vec3(.125, .066, .036), vec3(.030, .015, .010), sat(b.x * .8 + .2 * b.y)) * (.6 + .7 * b.z); if (vT < .5) { ao = mix(.12, 1., ss(0., .012, ed.x)); nn = normalize(n + vec3(ed.y, 0., 0.) * ss(.03, 0., ed.x) * .7); } if (vT > 1.5 && vT < 2.5) al = vec3(dot(al, vec3(.6, .3, .1))) * vec3(1.5, 1.15, 1.0) + vec3(.030, .024, .024); }
      vec3 L = vec3(.50, .22, .95) * max(dot(nn, KEY), 0.) * 1.15 + vec3(.075, .042, .20) * (.55 + .45 * nn.y) + vec3(.50, .16, .55) * max(dot(nn, normalize(vec3(-.5, .5, .4))), 0.) * .22; vec3 warm = vec3(1.9, .82, .26);
      if (vT > 2.5 && vT < 3.5) L += warm * 1.5; else if (vL.z > ${FRONT.toFixed(1)}) L += warm * (vT > .5 && vT < 1.5 ? .40 * exp(-wd * 3.2) : vT > 1.5 && vT < 2.5 ? .20 : .55 * exp(-wd * 2.1) + .10 * exp(-wd * .7)) + vec3(.16, .11, .42) * (vT < .5 ? 1.4 : .9); if (vT > 3.5 && vT < 4.5) L += warm * .10 * exp(-wd * 1.1);
      vec3 c = al * L * ao; if (vT > .5 && vT < 1.5) c += violet(reflect(-V, n)) * pow(1. - sat(dot(n, V)), 4.) * .3; o = vec4(far(c, vP), 1.); }`, { uniforms: uni, side: THREE.DoubleSide }), 1));
  /* frost in the corners of the panes, and smoke from the chimney */
  group.add(mesh(grid(1, 1), mat('frost', `in vec3 position; out vec2 vU; void main(){ vU = (position.xy * 2. - 1.) * vec2(${P.hw}, ${P.hh}); gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(vU.x, ${P.y} + vU.y, ${(FRONT + 0.03).toFixed(2)}, 1.); }`, `in vec2 vU; uniform sampler2D uFrost; void main(){ vec2 a = vec2(${P.bx}, ${P.by}), h = vec2(${P.hw}, ${P.hh}), c = vec2(vU.x < -a.x ? 0. : vU.x < a.x ? 1. : 2., vU.y < -a.y ? 0. : vU.y < a.y ? 1. : 2.); vec2 lo = mix(mix(-h, -a, step(.5, c)), a, step(1.5, c)), hi = mix(mix(-a, a, step(.5, c)), h, step(1.5, c)), q = (vU - lo) / (hi - lo); vec2 k = h22(c + 4.); if (k.x > .5) q.x = 1. - q.x; if (k.y > .7) q.y = 1. - q.y; float f = texture(uFrost, q).a * mix(1., .55, c.y * .5) * (.75 + .5 * h12(c + 9.)); vec3 col = vec3(.34, .30, .82) * .55 + vec3(1., .52, .22) * .30; float s = pow(sat(f), 1.15) * .72; o = vec4(col * s, s * .78); }`, { uniforms: { uFrost: u(frost) }, blend: 'over' }), 36));
  const K = 14, si = new Float32Array(K); for (let i = 0; i < K; i++) si[i] = i / K;
  group.add(mesh(copies(grid(1, 1), K, { aS: [si, 1] }), mat('smoke', `in vec3 position; in float aS; out vec2 vU; out float vA, vS; void main(){ float t = fract(aS + uT * .035); vec3 c = vec3(.95 + t * t * 3.6 + .25 * sin(t * 7. + uT * .3), 4.0 + t * 6.2, .5 - t * .8); float s = .22 + t * 1.7; vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); vU = position.xy * 2. - 1.; vS = aS; vA = ss(0., .06, t) * pow(1. - t, 1.6); gl_Position = projectionMatrix * viewMatrix * vec4((modelMatrix * vec4(c, 1.)).xyz + (r * vU.x + up * vU.y) * s, 1.); }`,
    `in vec2 vU; in float vA, vS; void main(){ float r = length(vU), n = tn(vU * 1.6 + vS * 30. + uT * .1).x + .5 * tn(vU * 3.7 - vS * 11.).y; float a = sat(ss(1., .1, r + n * .45)) * vA * .42; o = vec4(vec3(.30, .20, .52) * a, a); }`, { blend: 'over' }), 35));
  return group;
}
