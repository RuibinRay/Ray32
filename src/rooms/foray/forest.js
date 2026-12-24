/*
 * Place 4, green. A wall of big leaves at the end of the flower field, a cloud forest behind it, and a gorge with a
 * waterfall. Ferns, leaves, vines and trees are shapes and drawings made by code; the mist is counted per pixel.
 */
import { THREE } from '../../engine/three.js';
import { TAU, clamp, lerp, rng, smooth as ss } from '../../engine/math.js';
import { G, u, V2, V3, V4, mat, mesh, copies, grid, Shape, drawn, sky, rest } from './kit.js';
import { fbm, gn, ridge } from './noise.js';
import { HAND } from './hand.js';
import { buildWood } from './wood.js';
import { pathX, pathY } from './path.js';
import { AIR, AIRL } from './dunes.js';
import { fieldY, woodD } from './land.js';
import { guests } from './flowers.js';

export const BEAM = V3(-0.40, 0.80, -0.45).normalize();      // where the daylight comes from
export const GREEN = { uIn: u(0), uBeam: u(BEAM) };
export const MIST = `
uniform float uIn; uniform vec3 uBeam;
vec3 mistC(vec3 d){ float g = max(dot(d, normalize(vec3(-.05, .16, -1.))), 0.), up = ss(-.35, .75, d.y);
  vec3 c = mix(vec3(.006, .022, .012), vec3(.13, .27, .12), up); float gl = 1. - .82 * ss(262., 286., -uEye.z); c += (vec3(.50, .82, .36) * pow(g, 7.) * .52 + vec3(.95, 1., .62) * pow(g, 38.) * .55) * gl; c += vec3(.42, .72, .46) * pow(max(dot(d, normalize(vec3(-.05, .62, -1.))), 0.), 9.) * .55 * (1. - gl); return c; }
/* daylight falling through the leaves above: the same pattern lights the plants and the air */
float dapple(vec3 p){ vec3 a = normalize(cross(uBeam, vec3(0., 0., 1.))), b = cross(uBeam, a); vec2 q = vec2(dot(p, a), dot(p, b)); return ss(.10, .42, tnl(q * .30 + vec2(uT * .010, 0.), 0.).x + .5 * tnl(q * .85 + 4., 0.).y + .06); }
vec3 mist(vec3 c, vec3 p, float k){ vec3 w = p - uEye; float d = length(w); vec3 dir = w / d; vec4 st = stirAt(uVP * vec4(p, 1.)); vec3 q = p + vec3(st.xy * 1.6, 0.); float n = texture(uN3, vec3(q.x * .045 + uT * .010, q.y * .075 - uT * .004, q.z * .045)).r + .5 * texture(uN3, q * .13 + vec3(0., uT * .012, 0.)).g; float low = (1. + 1.0 * ss(3., -7., p.y)) * mix(1., .24, ss(270., 290., -uEye.z) * ss(281., 292., -p.z)); float f = 1. - exp(-pow(d * .036 * k * low * (.62 + .79 * n), 1.15)); return mix(c, mistC(dir) * (.72 + .5 * n), f); }`;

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
async function cliff() {
  const s = new Shape(), R = (a, y) => { const f = ridge(a * 2.1 + 3, y * 0.11, 4) * 2.6 + fbm(a * 7, y * 0.5, 3) * 1.1 + Math.abs(gn(a * 3.1, y * 0.32)) * 1.4; return 14.6 - f + ss(6, 18, y) * 3 * gn(a * 2, 4) - 2.4 * Math.exp(-((a / 0.16) ** 2)) * ss(17, 12, y) * -1; };
  await s.skinSlow((e, t) => { const a = lerp(-1.75, 1.75, e), y = lerp(-10, 17 + 4 * gn(a * 1.7, 9), t), r = R(a, y); return [Math.sin(a) * r * 1.25, y, -(POOL - 1 + Math.cos(a) * r)]; }, 150, 70, 0, true); return s.geo();
}

/* ---------------------------------------------------------------- drawings */
const fern = () => drawn(512, 1024, (x, w, h) => {
  x.clearRect(0, 0, w, h); const c = w / 2; x.strokeStyle = '#fff'; x.fillStyle = '#fff'; x.lineCap = 'round'; x.lineWidth = 9; x.beginPath(); x.moveTo(c, h); x.quadraticCurveTo(c + 4, h * 0.5, c, 14); x.stroke();
  for (let i = 0; i < 44; i++) { const t = i / 44, y = h * (0.97 - t * 0.95), L = c * 0.97 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.80 + 0.17)), 0.8), W = 13.5 * (1 - t * 0.55);
    for (const s of [-1, 1]) { x.save(); x.translate(c, y + (s > 0 ? 5 : -5)); x.rotate(s > 0 ? -0.30 - t * 0.35 : Math.PI + 0.30 + t * 0.35); const n = Math.max(6, Math.round(L / 9)); x.lineWidth = 2.4; x.beginPath(); x.moveTo(0, 0); x.lineTo(L, 0); x.stroke();
      for (let k = 0; k < n; k++) { const q = k / n, l = W * Math.pow(1 - q, 0.55) * (0.5 + 0.5 * Math.min(1, q * 9)) + 1.4, px = q * L; for (const z of [-1, 1]) { x.save(); x.translate(px, 0); x.rotate(z * 1.12); x.beginPath(); x.ellipse(l * 0.62, 0, l * 0.66, Math.max(1.5, L / n * 0.34), 0, 0, TAU); x.fill(); x.restore(); } } x.restore(); } }
});
const vine = () => drawn(256, 1024, (x, w, h) => {
  x.clearRect(0, 0, w, h); const R = rng(4); x.strokeStyle = x.fillStyle = '#fff'; x.lineWidth = 7; const at = (y) => w / 2 + Math.sin(y * 0.006) * 16; x.beginPath(); for (let y = 0; y <= h; y += 16) x.lineTo(at(y), y); x.stroke();
  for (let i = 0; i < 58; i++) { const y = (i + R() * 0.6) / 58 * h, s = i & 1 ? 1 : -1, l = 40 + R() * 46; x.save(); x.translate(at(y), y); x.rotate(s > 0 ? 0.55 + R() * 0.7 : Math.PI - 0.55 - R() * 0.7); x.beginPath(); x.moveTo(4, 0); x.bezierCurveTo(l * 0.3, -l * 0.42, l * 0.75, -l * 0.30, l, 0); x.bezierCurveTo(l * 0.75, l * 0.30, l * 0.3, l * 0.42, 4, 0); x.fill(); x.restore(); }
});
/* four trees, grown branch by branch */
const trees = () => drawn(2048, 1024, async (x, w, h) => {
  x.clearRect(0, 0, w, h);
  for (let k = 0; k < 4; k++) { const R = rng(31 + k * 7), ox = (k + 0.5) * 512; x.save(); x.beginPath(); x.rect(k * 512 + 4, 0, 504, h); x.clip(); x.translate(ox, h); x.scale(0.66, 0.88); x.translate(-ox, -h); x.strokeStyle = x.fillStyle = '#fff'; x.lineCap = 'round';
    const puff = (px, py, s) => { for (let i = 0; i < 46; i++) { const a = R() * TAU, r = Math.sqrt(R()) * s, q = 5 + R() * 11; x.save(); x.translate(px + Math.cos(a) * r * 1.25, py + Math.sin(a) * r * 0.62); x.rotate(R() * TAU); x.beginPath(); x.ellipse(0, 0, q, q * 0.42, 0, 0, TAU); x.fill(); x.restore(); } };
    const grow = (px, py, a, l, t, n) => { const ex = px + Math.cos(a) * l, ey = py + Math.sin(a) * l; x.lineWidth = t; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo((px + ex) / 2 + (R() - 0.5) * l * 0.3, (py + ey) / 2, ex, ey); x.stroke(); if (n === 0) { puff(ex, ey, 30 + R() * 26); return; } const m = 2 + (R() < 0.6 ? 1 : 0); for (let i = 0; i < m; i++) grow(ex, ey, a + (i - (m - 1) / 2) * (0.62 + R() * 0.3) + (R() - 0.5) * 0.3, l * (0.62 + R() * 0.2), t * 0.62, n - 1); if (n < 3) puff(ex, ey, 24 + R() * 18); };
    x.lineWidth = 30; const lean = (R() - 0.5) * 40; x.beginPath(); x.moveTo(ox, h); x.quadraticCurveTo(ox + lean, h * 0.75, ox + lean, h * 0.52); x.stroke(); for (let i = 0; i < 4; i++) { await rest(); grow(ox + lean, h * (0.62 - i * 0.035), -Math.PI / 2 + (i - 1.5) * 0.62 + (R() - 0.5) * 0.2, h * (0.13 + R() * 0.05), 15, 3); } for (let i = 0; i < 5; i++) puff(ox + lean + (R() - 0.5) * 300, h * (0.5 + R() * 0.2), 34); x.restore(); }
});

/* one big leaf, stalk at the origin, hanging along +y of its own frame */
function bigLeaf() {
  const s = new Shape(); const wide = (t) => (t < 0.10 ? 0.52 * Math.pow(t / 0.10, 0.55) : 0.52 * Math.pow(Math.cos((t - 0.10) / 0.90 * Math.PI / 2), 0.72));
  s.skin((e, t) => { const q = e * 2 - 1, back = t < 0.12 ? 1 : 0, w = wide(t) + 0.004, x = q * w, y = t * 1.35 - 0.24 * Math.exp(-t * 9) * Math.abs(q) ** 1.5, z = -0.34 * t * t - Math.abs(q) ** 1.4 * 0.16 * (1 - t * 0.5) + 0.028 * Math.sin(t * 24 + Math.abs(q) * 3) * Math.abs(q) + back * 0; return [x, y, z]; }, 10, 16, 0);
  s.tube(Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [0.02 * t, 0.02 - 0.72 * t, -0.34 * t ** 1.6]; }), (t) => 0.011 - t * 0.006, 5, 1); return s.geo();
}
function crown(n, len, droop, seed) {
  const s = new Shape(), R = rng(seed); for (let i = 0; i < n; i++) { const a = i * 2.39996 + R() * 0.3, L = len * (0.8 + R() * 0.35), up = 0.35 + R() * 0.55 + (i / n) * 0.35, dr = droop * (0.8 + R() * 0.5), W = L * 0.23, c = Math.cos(a), q = Math.sin(a), tw = (R() - 0.5) * 0.5;
    s.skin((e, t) => { const x = (e * 2 - 1) * W, o = L * (t * 0.96 - 0.10 * t * t), y = up * L * t - dr * L * t * t * 0.95 - Math.abs(e * 2 - 1) * W * 0.30 + x * tw * t; return [c * o - q * x, y, q * o + c * x]; }, 2, 9, i / n); } return s.geo();
}

const SWAYF = `vec3 sway(vec3 root, float k, float seed){ float g = tnl(root.xz * .06 + vec2(uT * .06, uT * .03), 0.).x + .3 * sin(uT * .9 + seed * 6.3 + root.x); vec4 st = stirAt(projectionMatrix * viewMatrix * vec4(root, 1.)); return vec3(.10 * g + st.x * .5, .05 * g + st.y * .30, .03 * g) * k; }
mat3 turn(vec3 e){ vec3 c = cos(e), s = sin(e); return mat3(c.y * c.z, c.y * s.z, -s.y, s.x * s.y * c.z - c.x * s.z, s.x * s.y * s.z + c.x * c.z, s.x * c.y, c.x * s.y * c.z + s.x * s.z, c.x * s.y * s.z - s.x * c.z, c.x * c.y); }`;
/* the light of the open field lies over the leaves while we are still outside */
const SHADE = `${AIRL}${MIST}
/* behind the leaves the air is green, also for someone who still stands in the field */
vec3 veil(vec3 c, vec3 p, float k){ float w = max(uIn, ss(258., 263., -p.z) * ss(4.4, 2.7, length(p.xy - vec2(${pathX(-259).toFixed(2)}, 3.6)))); vec3 a = c, m = c; if (w < .999) a = haze(c, p, k); if (w > .001) m = mist(c, p, k); return mix(a, m, w); }
vec4 veilA(vec4 c, vec3 p, float k){ vec3 a = veil(vec3(0.), p, k); float t = veil(vec3(1.), p, k).g - a.g; return vec4(c.rgb * t + a, 1. - (1. - c.a) * t); }
vec3 skyG(vec3 n){ return mix(vec3(.010, .030, .014), vec3(.17, .33, .14), ss(-.6, 1., n.y)); }
vec3 sunG(){ return mix(vec3(3.4, 2.5, .75), vec3(2.6, 3.0, 1.35), uIn); }
vec3 lampG(){ return normalize(mix(uSun + vec3(0., .25, 0.), uBeam, uIn)); }`;

export async function buildForest() {
  const group = new THREE.Group(), edge = new THREE.Group(), R = rng(77), un = { ...AIR, ...GREEN };
  const list = () => ({ a: [], b: [], c: [], g: [] }), fill = (q, sizes = [4, 4]) => ({ aP: [new Float32Array(q.a), sizes[0]], aQ: [new Float32Array(q.b), sizes[1]] });

  await rest();
  /* ground and cliff */
  const EARTH = `${SHADE}
    vec3 earth(vec3 p, vec3 n0, float wet){ vec2 q = abs(n0.y) > .6 ? p.xz : (abs(n0.x) > abs(n0.z) ? p.zy : p.xy); vec4 a = tn(q * 1.3), b = tn(q * 5.), c = tn(q * 17.); vec3 n = normalize(n0 + vec3(a.x + b.x * .8 + c.x * .5, (b.y + c.y) * .3, a.y + b.y * .8 + c.y * .5) * .55);
      float moss = ss(-.25, .35, a.x + n0.y * .75 - .28 + b.y * .4); vec3 rock = vec3(.050, .055, .044) * (.7 + .8 * b.z) * (1. + c.x), m = mix(vec3(.045, .090, .014), vec3(.12, .20, .025), ss(-.3, .5, b.x + c.x * .6)); vec3 al = mix(rock, m, moss);
      vec3 L = lampG(); float sh = dapple(p); vec3 V = normalize(uEye - p); vec3 co = al * (skyG(n) * 1.15 + sunG() * max(dot(n, L), 0.) * sh * .75); float gl = pow(max(dot(n, normalize(L + V)), 0.), mix(24., 90., wet)) * (1. - moss * .8); co += sunG() * gl * sh * .30 * (1. + wet * 2.); vec3 r = reflect(-V, n); co += mistC(r) * pow(1. - sat(dot(n, V)), 4.) * mix(.10, .55, wet); return co + vec3(1., .95, .9) * threadLight(p, n) * al * .10; }`;
  const PLAIN = 'in vec3 position, normal; out vec3 vP, vN; void main(){ vP = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }';
  const soil = mat('forest ground', PLAIN, `in vec3 vP, vN; ${EARTH} void main(){ vec3 c = earth(vP, normalize(vN), ss(-1., -7., vP.y)); if (vP.y < -8.45) discard; o = vec4(veil(c, vP, 1.), 1.); }`, { uniforms: un });
  await rest();
  group.add(mesh(await ground(), soil, 2), mesh(await cliff(), soil, 2));

  await rest();
  /* trunks */
  await rest();
  const trunk = new Shape().tube(Array.from({ length: 15 }, (_, i) => { const t = i / 14; return [0.16 * Math.sin(t * 5), t * 30 - 1, 0.13 * Math.sin(t * 3.7 + 1)]; }), (t) => 0.40 * (1 - t * 0.45) + 0.55 * Math.exp(-t * 22), 14, 0).geo(), T = list();
  const put = (x, d, s) => { T.a.push(x, forestY(x, d) - 0.2, -d, s); T.b.push(R() * 6.3, R(), 0, 0); };
  [[-3.6, 266, .8], [4.5, 269, 1.05], [-6.5, 273, 1.2], [3.5, 277.5, .62], [7.2, 276, 1.2], [-3.7, 281, .7], [-10, 280, 1.4], [6.0, 283, .8], [10.5, 283, 1.3], [-8.2, 287, 1.0], [-14, 291, 1.5], [13.5, 292, 1.35], [-16, 300, 1.4], [16.5, 302, 1.5], [-12, 270, 1.2], [12.5, 269, 1.2], [17, 277, 1.5], [-18, 283, 1.4], [-5.2, 262.5, .7], [5.6, 263, .8]].forEach((q) => put(...q));
  const bark = mat('trunks', `in vec3 position, normal; in vec2 uv; in vec4 aP, aQ; out vec3 vP, vN; out vec2 vU; void main(){ float a = aQ.x, c = cos(a), s = sin(a); mat2 m = mat2(c, -s, s, c); vec3 p = position, n = normal; float th = uv.x * 6.283; float rib = 1. + .10 * sin(th * 5. + p.y * .5 + a) * exp(-p.y * .06) + .22 * sin(th * 4. + a) * exp(-max(p.y, 0.) * .8); p.xz *= rib; p.xz = m * p.xz * aP.w; n.xz = m * n.xz; vP = p + aP.xyz; vN = n; vU = vec2(uv.x, p.y); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
    `in vec3 vP, vN; in vec2 vU; ${SHADE}
    void main(){ vec3 n0 = normalize(vN), V = normalize(uEye - vP); vec2 q = vec2(vU.x * 9., vU.y * .55); vec4 a = tn(q * vec2(1., 1.)), b = tn(q * vec2(3.4, 2.)), c = tn(vP.zy * 7. + vP.x); vec3 t = normalize(cross(n0, vec3(0., 1., 0.))); vec3 n = normalize(n0 + t * (a.x + b.x * .7) * .75 + vec3(0., c.x * .35, 0.));
      float moss = ss(-.10, .40, tn(vec2(vP.y * .22, vU.x * 5.)).x + n0.x * uBeam.x * .6 + c.y * .4 + .10); vec3 al = mix(vec3(.050, .040, .028) * (.8 + 1.2 * b.z), mix(vec3(.05, .10, .015), vec3(.13, .21, .03), c.x + .4), moss);
      vec3 L = lampG(); float sh = dapple(vP); vec3 co = al * (skyG(n) + sunG() * max(dot(n, L), 0.) * sh * .9); float rim = pow(1. - sat(dot(n0, V)), 3.); co += mistC(reflect(-V, n0)) * rim * mix(.35, .16, moss) + vec3(.35, .5, .10) * rim * moss * (.08 + .5 * sh * sat(dot(-V, L) + .3)); co += vec3(1., .95, .9) * threadLight(vP, n) * al * .12; o = vec4(veil(co, vP, 1.), 1.); }`, { uniforms: un });
  await rest();
  group.add(mesh(copies(trunk, T.a.length / 4, fill(T)), bark, 1));

  await rest();
  /* ferns: crowns on trunks, and the same crowns low on the ground */
  const tFern = u(fern()), F = list(), S = list(), fernAt = (x, d, h, s) => { const y = forestY(x, d); F.a.push(x, y + h, -d, s); F.b.push(R() * 6.3, R(), h > 0.5 ? 1 : 0, 0); if (h > 0.5) { S.a.push(x, y - 0.3, -d, h + 0.35); S.b.push(R() * 6.3, R(), 0, 0); } };
  [[-2.7, 263.5, 2.4, 1.0], [2.9, 265.5, 1.7, .95], [-3.0, 269.5, 1.3, .9], [3.6, 272.5, 2.6, 1.1], [-4.2, 276, 2.9, 1.2], [2.7, 279.5, 1.1, .85], [-2.9, 280.6, .9, .85], [5.4, 279, 3.1, 1.2], [-6.4, 283.5, 3.0, 1.2], [5.0, 286.5, 3.6, 1.15], [-7.6, 279, 2.2, 1.1], [8.6, 287, 3.4, 1.2], [-10.5, 289, 3.6, 1.3], [-6.6, 267, 2.8, 1.2], [7.4, 268, 3.1, 1.2], [12, 296, 3., 1.3], [-13, 298, 3.2, 1.3]].forEach((q) => fernAt(...q));
  for (let i = 0; i < 230; i++) { const d = 259 + R() * 34, s = R() < 0.5 ? -1 : 1, x = pathX(-d) + s * (1.35 + R() ** 1.4 * 11); fernAt(x, d, 0.05, 0.32 + R() * 0.42); }
  for (let i = 0; i < 90; i++) { const a = (R() - 0.5) * 3.3, y = -7 + R() * 21, r = 14.0; if (Math.abs(a) < 0.17) continue; F.a.push(Math.sin(a) * r * 1.25, y, -(POOL - 1 + Math.cos(a) * r), 0.45 + R() * 0.6); F.b.push(R() * 6.3, R(), 0.5, 0); }
  const frond = mat('ferns', `in vec3 position, normal; in vec2 uv; in float tag; in vec4 aP, aQ; out vec3 vP, vN; out vec2 vU; out vec2 vI; ${SWAYF}
    void main(){ float a = aQ.x, c = cos(a), s = sin(a); mat2 m = mat2(c, -s, s, c); vec3 p = position, n = normal; p.xz = m * p.xz; n.xz = m * n.xz; p *= aP.w; vec3 to = aP.xyz + p - uEye; float ax = dot(to, uFwd); vec3 off = to - uFwd * ax; float push = ss(1.5, .2, length(off)) * ss(2.6, .4, abs(ax)); vP = aP.xyz + p + sway(aP.xyz, uv.y * uv.y * 1.7, aQ.y) + normalize(off + 1e-4) * push * .9 * uv.y; vN = n; vU = uv; vI = vec2(aQ.y, aQ.z); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
    `in vec3 vP, vN; in vec2 vU; in vec2 vI; uniform sampler2D uF; ${SHADE}
    void main(){ float al = texture(uF, vec2(vU.x, vU.y)).a; if (al < .22) discard; vec3 n = normalize(vN), V = normalize(uEye - vP); if (dot(n, V) < 0.) n = -n; vec3 L = lampG(); float sh = dapple(vP); float nl = dot(n, L); float s = abs(vU.x * 2. - 1.);
      vec3 a = mix(vec3(.050, .110, .012), vec3(.13, .23, .022), vI.x) * (.7 + .6 * s) * (.8 + .5 * tn(vP.xz * 3.).x); vec3 c = a * (skyG(n) * 1.3 + sunG() * max(nl, 0.) * (.25 + .9 * sh)); c += vec3(.30, .50, .03) * sunG() * (max(-nl, 0.) * .5 + pow(max(dot(-V, L), 0.), 3.) * .5) * (.20 + sh) * .62 * (.45 + .55 * s); c *= mix(.25, 1., ss(.0, .35, vU.y)); c += vec3(1., .95, .9) * threadLight(vP, n) * a * .16;
      o = vec4(veil(c, vP, 1.), sat((al - .42) / max(fwidth(al), .02) + .5)); }`, { uniforms: { ...un, uF: tFern }, side: THREE.DoubleSide, alphaToCoverage: true });
  await rest();
  group.add(mesh(copies(crown(17, 2.1, 0.85, 5), F.a.length / 4, fill(F)), frond, 4));
  await rest();
  const stump = new Shape().tube([[0, 0, 0], [0.05, 0.35, 0.02], [-0.02, 0.7, 0], [0, 1, 0]], (t) => 0.15 - t * 0.03, 9, 0).geo();
  await rest();
  group.add(mesh(copies(stump, S.a.length / 4, fill(S)), mat('fern trunks', `in vec3 position, normal; in vec2 uv; in vec4 aP, aQ; out vec3 vP, vN; out vec2 vU; void main(){ vec3 p = position; p.y *= aP.w; vP = p + aP.xyz; vN = normal; vU = vec2(uv.x, p.y); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
    `in vec3 vP, vN; in vec2 vU; ${SHADE} void main(){ vec3 n = normalize(vN + vec3(0., tn(vec2(vU.x * 5., vU.y * 9.)).x, 0.) * .9), V = normalize(uEye - vP); vec3 al = vec3(.045, .032, .018) * (.6 + 1.4 * tn(vec2(vU.x * 8., vU.y * 14.)).z); vec3 c = al * (skyG(n) * 1.2 + sunG() * max(dot(n, lampG()), 0.) * dapple(vP)); c += mistC(-V) * pow(1. - sat(dot(normalize(vN), V)), 3.) * .10; o = vec4(veil(c, vP, 1.), 1.); }`, { uniforms: un }), 1));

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
  for (let i = 0; i < 74; i++) { const d = 260.5 + R() * 24, s = R() < 0.5 ? -1 : 1, x = pathX(-d) + s * (1.75 + R() * 2.2), y = forestY(x, d) + 0.5 + R() ** 1.5 * 3.6; leafAt(x, y, d, 0.55 + R() * 0.6, 0.5 + (R() - 0.5) * 0.7, -s * (0.35 + R() * 0.5), Math.PI + s * (0.5 + R() * 0.7), 0.35 + R() * 0.6, R(), [x + s * (0.5 + K() * 0.5), forestY(x + s * 0.7, d) - 0.1, 0.4 - K() * 0.8 - d, 1]); }
  for (let i = 0; i < 40; i++) { const d = 262 + R() * 20, s = R() < 0.5 ? -1 : 1; const x = pathX(-d) + s * (1 + R() * 2.8); leafAt(x, pathY(-d) + 1.75 + R() * 1.5, d, 0.6 + R() * 0.5, 0.9 + (R() - 0.5) * 0.5, (R() - 0.5) * 1.2, Math.PI + (R() - 0.5) * 1.4, 0.3 + R() * 0.5, R(), [x + s * K() * 0.9, pathY(-d) + 8 + K() * 3, 0.5 - K() - d, 1]); }
  /* undergrowth to the left and right of the way in, lower the further out */
  const Q = rng(404); for (let i = 0; i < 190; i++) { const s = i & 1 ? 1 : -1, t = Q() ** 0.8, x = pathX(-258) + s * (3.6 + 13 * t), d = woodD(x) - 1.2 + Q() * 2.4; leafAt(x, fieldY(x, d) + 0.7 + Q() * (4.9 - 2.9 * t), d, 0.6 + Q() * 0.7, 0.35 + (Q() - 0.5) * 0.8, (Q() - 0.5) * 1.3, Math.PI + (Q() - 0.5) * 1.7 - s * 0.35, 0.10 + 0.55 * Q() ** 2, Q()); }
  const leafM = mat('big leaves', `in vec3 position, normal; in vec2 uv; in float tag; in vec4 aP, aG; in vec3 aQ; in vec2 aR; out vec3 vP, vN; out vec2 vU; flat out vec3 vI; uniform float uIn; ${SWAYF}
    void main(){ mat3 m = turn(aQ); vec3 p = m * position * aP.w, n = m * normal;
      /* a stalk rises from the ground, or hangs from above, and bends over into the leaf */
      if (tag > .5 && aG.w > 0.) { float t = sat((.02 - position.y) / .72), q = 1. - t; vec3 c = aG.xyz - aP.xyz, b = m * vec3(.01, -.42, dot(c, m[2]) > 0. ? .30 : -.30) * aP.w, h = c - vec3(0., c.y * .5, 0.), g = normalize(q * q * b + 2. * q * t * (h - b) + t * t * (c - h) + 1e-4); n = normalize(n - g * dot(n, g)); p = 3. * q * q * t * b + 3. * q * t * t * h + t * t * t * c + n * mix(.003, .017, sqrt(t)) * ss(24., 15., length(aP.xyz - uEye)); }
      /* a leaf in our way moves aside as a whole, far enough that nothing of it touches the lens, and its tip follows us */ vec3 to = aP.xyz + m * vec3(0., .62, -.10) * aP.w - uEye; float ax = dot(to, uFwd); vec3 off = to - uFwd * ax; float r = length(off), k = ss(2.4, .5, ax) * ss(-1.8, -.6, ax), push = k * max(1.02 * aP.w + .42 - r, 0.); vec3 dir = normalize(off + (vec3(fract(aR.x * 7.1), fract(aR.x * 3.7), .5) - .5) * .08); if (tag > .5) p *= 1. - .75 * k; if (aP.z < -260.45 && uIn < .001) p *= ss(7., 5.4, uEye.y); /* what stands inside is not seen from above the field */ vP = aP.xyz + p + sway(aP.xyz, sat(position.y) * 1.3 + .3, aR.x) + dir * push + uFwd * push * .45 * sat(position.y); vN = n; vU = uv; vI = vec3(tag, aR); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
    `in vec3 vP, vN; in vec2 vU; flat in vec3 vI; ${SHADE}
    void main(){ vec3 n = normalize(vN), V = normalize(uEye - vP); bool face = dot(n, V) > 0.; if (!face) n = -n; float s = abs(vU.x * 2. - 1.), t = vU.y; vec3 L = lampG(); float lit = vI.z, sh = mix(.55 + .45 * lit, dapple(vP), uIn * .7);
      if (vI.x > .5) { vec3 a = vec3(.10, .15, .03); vec3 c = a * (skyG(n) + sunG() * max(dot(n, L), 0.) * .4 * lit); o = vec4(veil(c, vP, 1.), 1.); return; }
      float k = t * 9.5 - s * (1.9 - t * .7) + vI.y; float id = floor(k), f = fract(k); /* side veins */
      if (vI.y > .55) { float cut = ss(.30, .42, s) * ss(.02, .10, t) * (1. - ss(.90, .97, t)); if (cut > .5 && abs(f - .5) < .05 + .16 * ss(.35, 1., s)) discard; f = fract(k + .5); } 
      float side = 1. - ss(.0, .055, min(f, 1. - f) * (1. - .3 * s)), mid = 1. - ss(.0, .035 + .02 * (1. - t), s); vec4 w = tn(vec2(vU.x * 2. - 1., t * 1.6) * 9. + vI.y * 20.); float net = 1. - ss(.0, .10, abs(w.x)) ; float vein = max(mid, side * .75);
      float puff = sin(f * PI); vec3 nn = normalize(n + (dFdx(vP) * dFdx(puff) + dFdy(vP) * dFdy(puff)) * -.0);
      vec3 a = mix(vec3(.030, .085, .012), vec3(.075, .165, .020), vI.y) * (.8 + .5 * w.a + .25 * puff); vec3 sky = mix(vec3(.30, .26, .07), skyG(n) * 1.25, uIn); vec3 c = a * sky * (.25 + lit); c += a * sunG() * max(dot(n, L), 0.) * sh * .8;
      float through = max(dot(-n, L), 0.) * .75 + pow(max(dot(-V, L), 0.), 2.) * .45; vec3 tc = mix(vec3(.36, .50, .012), vec3(.20, .52, .035), uIn); c += tc * sunG() * through * sh * lit * .50 * (.62 + .38 * puff) * (1. - .55 * vein) * (.8 + .5 * w.a) * (1. - .12 * net);
      float gl = pow(max(dot(nn, normalize(L + V)), 0.), 40.); c += sunG() * gl * sh * .22 * (face ? 1. : .3); c += mix(air(normalize(vec3(-V.x, .3, -V.z))), mistC(reflect(-V, n)), uIn) * pow(1. - sat(dot(n, V)), 4.) * .35 * lit; c += vec3(1., .95, .9) * threadLight(vP, n) * a * .22;
      o = vec4(veil(c, vP, .8), 1.); }`, { uniforms: un, side: THREE.DoubleSide });
  await rest();
  const lg = copies(bigLeaf(), B.a.length / 4, { aP: [new Float32Array(B.a), 4], aQ: [new Float32Array(B.b), 3], aR: [new Float32Array(B.c), 2], aG: [new Float32Array(B.g), 4] }), leaves = mesh(lg, leafM, 3); edge.add(leaves);

  await rest();
  /* vines from above */
  const VN = list(); for (let i = 0; i < 64; i++) { const d = 261 + R() * 26, s = R() < 0.5 ? -1 : 1, x = pathX(-d) + s * (1.3 + R() * 5); VN.a.push(x, pathY(-d) + 1.2 + R() * 2.2, -d, 5 + R() * 6); VN.b.push(R() * 3.1, R(), 0, 0); } for (let i = 0; i < 26; i++) { const a = (R() - 0.5) * 2.4, r = 13.2; VN.a.push(Math.sin(a) * r * 1.25, 2 + R() * 6, -(POOL - 1 + Math.cos(a) * r), 9 + R() * 6); VN.b.push(R() * 3, R(), 0, 0); }
  const vg = grid(1, 12); group.add(mesh(copies(vg, VN.a.length / 4, fill(VN)), mat('vines', `in vec3 position; in vec4 aP, aQ; out vec3 vP; out vec2 vU; out float vI; ${SWAYF}
    void main(){ float h = 1. - position.y, c = cos(aQ.x), s = sin(aQ.x); float x = (position.x - .5) * .50; vec3 p = vec3(c * x, position.y * aP.w, s * x) + aP.xyz; p += sway(aP.xyz, h * h * 2.2, aQ.y); vP = p; vU = vec2(position.x, position.y * aP.w / 2. + aQ.y); vI = aQ.y; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    `in vec3 vP; in vec2 vU; in float vI; uniform sampler2D uV; ${SHADE} void main(){ float al = texture(uV, vU).a; if (al < .3) discard; vec3 V = normalize(uEye - vP); float sh = dapple(vP); vec3 a = mix(vec3(.04, .09, .012), vec3(.10, .18, .02), vI); vec3 c = a * (skyG(vec3(0., .4, 0.)) * 1.3 + sunG() * sh * .35) + vec3(.22, .42, .03) * sunG() * pow(max(dot(-V, lampG()), 0.), 2.) * (.15 + sh) * .4; o = vec4(veil(c, vP, 1.), sat((al - .45) / max(fwidth(al), .02) + .5)); }`, { uniforms: { ...un, uV: u((() => { const t = vine(); t.wrapT = THREE.RepeatWrapping; return t; })()) }, side: THREE.DoubleSide, alphaToCoverage: true }), 4));

  await rest();
  /* trees: the edge of the forest as seen from the field, and shapes in the mist */
  const TR = list(), tree = (x, y, d, s, k) => { TR.a.push(x, y, -d, s); TR.b.push(Math.floor(R() * 4), R(), k, R() < 0.5 ? -1 : 1); };
  for (let i = 0; i < 60; i++) { const a = (R() - 0.5) * 3.9, r = 17 + R() * 10; tree(Math.sin(a) * r * 1.3, 8 + R() * 5, POOL - 1 + Math.cos(a) * r, 12 + R() * 8, 1); }
  for (let i = 0; i < 46; i++) { const s = i & 1 ? 1 : -1; tree(s * (9 + R() * 17), 1.5, 264 + R() * 32, 12 + R() * 8, 1); }
  const order = Array.from({ length: TR.a.length / 4 }, (_, i) => i).sort((p, q) => TR.a[q * 4 + 2] - TR.a[p * 4 + 2]), T2 = list(); order.forEach((i) => { T2.a.push(...TR.a.slice(i * 4, i * 4 + 4)); T2.b.push(...TR.b.slice(i * 4, i * 4 + 4)); });
  const treeM = mat('trees', `in vec3 position; in vec4 aP, aQ; out vec3 vP; out vec2 vU; out vec3 vI; uniform float uIn; void main(){ vec3 to = aP.xyz - uEye; vec2 side = normalize(vec2(-to.z, to.x)); float w = (position.x - .5) * aP.w * .62; vec3 p = aP.xyz + vec3(side.x * w, position.y * aP.w * 1.25, side.y * w); p.x += .10 * sin(uT * .6 + aQ.y * 9.) * position.y * position.y; vP = p; float x = aQ.w > 0. ? position.x : 1. - position.x; vU = vec2((aQ.x + x) * .25, position.y); vI = vec3(aQ.y, aQ.z, position.y); float on = aQ.z > .5 ? step(.001, uIn) : 1.; gl_Position = on * projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    `in vec3 vP; in vec2 vU; in vec3 vI; uniform sampler2D uTr; ${SHADE} void main(){ float al = texture(uTr, vU).a; if (al < .25) discard; vec3 V = normalize(uEye - vP); vec4 n = tn(vP.xy * 1.6 + vI.x * 30.); float cl = tn(vP.xy * .42 + vI.x * 9.).x; vec3 a = mix(vec3(.020, .042, .008), vec3(.055, .095, .014), vI.x) * (1. + n.x); float top = ss(.2, 1., vI.z); vec3 c = a * mix(vec3(.55, .42, .10), skyG(vec3(0., top, 0.)) * 1.2, uIn) * (.35 + .9 * top); c += mix(vec3(.62, .52, .03), vec3(.20, .40, .05), uIn) * ss(.05, .55, cl + n.x * .5 + top * .22) * (.05 + .30 * pow(max(dot(-V, lampG()), 0.), 3.) + .10 * top) * 1.6; o = vec4(veil(c, vP, uIn > .5 ? 1. : 1.25), sat((al - .42) / max(fwidth(al), .02) + .5)); }`, { uniforms: { ...un, uTr: u(await trees()) }, side: THREE.DoubleSide, alphaToCoverage: true });
  await rest();
  edge.add(mesh(copies(grid(1, 4), T2.a.length / 4, fill(T2)), treeM, 7), ...(await buildWood(un, SHADE)));

  await rest();
  /* the waterfall: five sheets of falling water, one behind the other, and spray at the foot */
  const falls = [[0, 2.3, 0, 15.4, 1], [-0.75, 1.0, 0.45, 14.6, .8], [0.95, 0.8, 0.5, 13.8, .8], [-5.4, 0.7, 1.7, 11.5, .55], [6.6, 0.55, 2.4, 9.5, .5]], WA = new Float32Array(falls.flatMap((q) => [q[0], q[1], q[2], q[3]])), WB = new Float32Array(falls.map((q) => q[4]));
  await rest();
  group.add(mesh(copies(grid(14, 40), 5, { aP: [WA, 4], aK: [WB, 1] }), mat('waterfall', `in vec3 position; in vec4 aP; in float aK; out vec3 vP; out vec2 vU; out float vK; void main(){ float t = 1. - position.y, h = aP.w + 8.4, x = (position.x * 2. - 1.); float w = aP.y * (1. + .28 * t) * (1. + .08 * sin(t * 9. + aP.x)); vec3 p = vec3(aP.x + x * w + .25 * sin(t * 4. + aP.x), aP.w - t * h, -314.2 + aP.z + 2.3 * pow(t, .55) - .5 * x * x); vP = p; vU = vec2(x, t * h); vK = aK; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    `in vec3 vP; in vec2 vU; in float vK; ${SHADE} void main(){ float y = sqrt(vU.y * 2. + .6), run = y * 3.1 - uT * 2.3, x = vU.x * (1.3 + vK * 2.) + vP.x * .3; float a = tn(vec2(x * 4.5, run * .85)).x + .7 * tn(vec2(x * 11., run * 1.7 + 4.)).y + .5 * tn(vec2(x * 24., run * 2.6)).x; float e = 1. - ss(.45, 1., abs(vU.x) + .35 * tn(vec2(x * 2., run * .5)).y); float d = ss(-.55, .60, a) * e * ss(0., 1.2, vU.y) * vK; vec3 c = mix(vec3(.16, .30, .20), vec3(1.05, 1.22, .98), ss(-.1, .9, a)) * (.55 + .85 * ss(24., 4., vU.y)); d = sat(d * 1.15); c = veil(c * 1.25, vP, .30); o = vec4(c * d, d); }`, { uniforms: un, blend: 'over', side: THREE.DoubleSide }), 12));
  const puffs = 42, PA = new Float32Array(puffs * 4), PB = new Float32Array(puffs); for (let i = 0; i < puffs; i++) { const near = i < 26; PA.set([(R() - 0.5) * (near ? 9 : 22), -7.6 + R() * (near ? 4.5 : 3), near ? -(306 + R() * 6.5) : -(284 + R() * 22), near ? 3 + R() * 4 : 4 + R() * 5], i * 4); PB[i] = R(); }
  await rest();
  group.add(mesh(copies(grid(1, 1), puffs, { aP: [PA, 4], aK: [PB, 1] }), mat('spray', `in vec3 position; in vec4 aP; in float aK; out vec2 vU; out vec3 vP; out float vK; void main(){ vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); vec2 q = position.xy * 2. - 1.; float br = 1. + .12 * sin(uT * .5 + aK * 20.); vec3 c = aP.xyz + vec3(sin(uT * .21 + aK * 40.) * .8, sin(uT * .33 + aK * 9.) * .4 + .3, 0.); vec4 st = stirAt(projectionMatrix * viewMatrix * vec4(c, 1.)); c.xy += st.xy * 2.2; vP = c + (r * q.x * 1.3 + up * q.y * .8) * aP.w * br; vU = q; vK = aK; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
    `in vec2 vU; in vec3 vP; in float vK; ${SHADE} void main(){ float r = dot(vU, vU); if (r > 1.) discard; float n = texture(uN3, vec3(vU * .28 + vK * 3., uT * .035 + vK)).r + .6 * texture(uN3, vec3(vU * .8 + vK, uT * .06)).g - .12; float near = ss(1., 6., distance(uEye, vP)); float a = (1. - r) * (1. - r) * ss(.42, 1.05, n) * mix(.12, .34, ss(-304., -309., vP.z)) * near; vec3 d = normalize(vP - uEye); vec3 c = mistC(d) * .8 + vec3(.42, .62, .50) * .62; o = vec4(c * a, a); }`, { uniforms: un, blend: 'over' }), 14));

  await rest();
  /* the pool: a clear skin over the sea of the next place, which is already there underneath */
  const pool = mat('pool', `in vec3 position; out vec3 vP; void main(){ vec2 q = position.xy * 2. - 1.; vP = vec3(q.x * 21., -8., -303. + q.y * 19.); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
    `in vec3 vP; ${SHADE}${HAND}
    float wave(vec2 p){ float r = length(p - vec2(0., -311.8)); return tn(p * .75 + vec2(uT * .09, uT * .07)).x * .42 + tn(p * 1.9 - vec2(uT * .15, uT * .06)).y * .22 + tn(p * 5.2 + vec2(0., uT * .28)).x * .07 + (sin(r * 3.4 - uT * 4.6 + tn(p * .5).x * 2.) * .5 + .5) * .16 * exp(-r * .11); }
    void main(){ vec2 p = vP.xz; vec4 st = stirAt(uVP * vec4(vP, 1.)); p += st.xy * .6; float r = length(p - vec2(0., -311.8)), e = .06, h = wave(p); vec3 n = normalize(vec3(-(wave(p + vec2(e, 0.)) - h) / e * .24 - st.z * .06, 1., -(wave(p + vec2(0., e)) - h) / e * .24 - st.w * .06)); vec2 rg = vec2(0.); if (uTouch > 0.) { rg = rings(vP.xz); n = normalize(n - vec3(rg.x, 0., rg.y) * .10); }
      vec3 V = normalize(uEye - vP), Q = reflect(-V, n); Q.y = abs(Q.y) + .02; float F = .025 + .975 * pow(1. - sat(dot(n, V)), 5.);
      vec3 n2 = normalize(n + vec3(tn(p * 9. + uT * .3).x, 0., tn(p * 9. + 5. - uT * .26).y) * .55 + vec3(tn(p * 21.).z - .5, 0., tn(p * 21. + 3.).z - .5) * .35); float gli = pow(max(dot(reflect(-V, n2), uBeam), 0.), 260.) * ss(.25, .7, tn(p * 5. - uT * .1).z);
      /* what stands around the pool, found by following the mirrored look to the ring of rock */
      vec2 o2 = vP.xz - vec2(0., -302.), dd = Q.xz; float A = dot(dd, dd) + 1e-5, B = dot(o2, dd), t = (-B + sqrt(max(B * B - A * (dot(o2, o2) - 200.), 0.))) / A; vec3 hit = vP + Q * t; float az = atan(hit.x, -(hit.z + 302.));
      vec3 rock = mix(vec3(.010, .026, .014), vec3(.050, .105, .035), ss(-.2, .5, tn(vec2(az * 9., hit.y * .4)).x + .4 * tn(vec2(az * 30., hit.y * 1.3)).y)); vec3 ref = mix(rock, mistC(Q) * 1.15, ss(9., 17., hit.y + 3. * tn(vec2(az * 4., 1.)).x)); float fx = vP.x + Q.x * (-313.6 - vP.z) / min(Q.z, -.05); ref += vec3(.80, 1.02, .82) * ss(2.9, .9, abs(fx + .3 * n.x)) * step(Q.z, 0.) * ss(18., 13., hit.y) * .85;
      float foam = ss(.30, .85, tn(p * 1.5 + vec2(0., uT * .45)).x + tn(p * 4.1 - vec2(uT * .2, 0.)).y * .6 + exp(-r * .34) * 1.9 - .30) * exp(-r * .13) + ss(.42, .60, abs(tn(p * .8 + vec2(uT * .05, uT * .12)).x) + .3 * exp(-r * .2)) * .20 * exp(-r * .06);
      vec3 c = ref * F * 1.15 + sunG() * gli * .85 * dapple(vP) + vec3(.010, .13, .12) * ss(-.15, .5, h) * .22; float a = sat(F + .05); vec3 fc = vec3(.62, .86, .72); c = mix(c, fc, sat(foam)); a = mix(a, 1., sat(foam)); float ri = clamp(dot(rg, vec2(.34, -.94)), -1.2, 1.2); c += vec3(.30, .52, .42) * max(ri, 0.) * .55; a = sat(a + max(-ri, 0.) * .5); o = veilA(vec4(c, a), vP, .8); }`, { uniforms: un, side: THREE.DoubleSide, blend: 'over' });
  await rest();
  const skin = mesh(grid(1, 1), pool, 11); group.add(skin);

  /* seen from outside it fills the hole in the leaves; inside it is all there is */
  /* from the field the green air shows only through the opening in the wall of leaves, the same one that veil() knows */
  const back = sky('forest air', `${MIST} void main(){ vec3 d = normalize(vDir); vec2 q = uEye.xy + d.xy / max(-d.z, .05) * max(uEye.z + 260.5, .5) - vec2(${pathX(-259).toFixed(2)}, 3.6); float a = max(uIn, ss(4.4, 2.7, length(q))); if (a <= 0.) discard; float n = texture(uN3, d * 1.3 + vec3(uT * .004, 0., 0.)).r; o = vec4(mistC(d) * (.72 + .55 * n) * a, a); }`, GREEN, -99, 'over');
  return { group, edge, sky: back, skin };
}
