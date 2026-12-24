/*
 * Place 7, violet. Up through the clouds and over a saddle into a wide valley: northern lights, a frozen lake that mirrors
 * them, one cabin on its shore. The mountains are drawn once on the graphics card as a map of heights, with their shadows,
 * and then used as ground. The lights are thin sheets standing in the sky; for every direction we look up where the view
 * crosses one. That small picture is also what the ice reflects.
 */
import { THREE } from '../../engine/three.js';
import { clamp, lerp, rng, smooth as ss } from '../../engine/math.js';
import { u, V4, mat, mesh, copies, grid, Pass, target, drawn, sky, uInv, rest } from './kit.js';
import { gn, fbm, ridge, half } from './noise.js';
import { NIGHTC } from './city.js';
import { HOME, pathX, spline } from './path.js';
import { FRONT, PANE, APEX, SLOPE } from './cabin.js';

export const NORTH = { uRise: u(1), uSky: u(null), uLand: u(null), uShade: u(null), uRim: u(null) };
export const FLOOR = HOME.y - 1.1, LAKE = 49.5;               // the snow in front of the cabin, and the ice
const f1 = (v) => v.toFixed(3), KEYV = [-0.66, 0.60, -0.20].map((v) => v / Math.hypot(0.66, 0.60, 0.20));
export const NORTHL = `
uniform sampler2D uSky;
const vec3 KEY = vec3(${KEYV.map(f1)});
vec2 dome(vec3 d){ return vec2(atan(d.x, -d.z) / 3.84 + .5, pow(sat(asin(clamp(d.y, 0., 1.)) / 1.5708), .6)); }
vec3 violet(vec3 d){ float y = d.y, a = .55 + .45 * sat(-d.z); vec3 c = mix(vec3(.088, .036, .235), vec3(.0085, .0055, .044), ss(-.02, .50, y)); return c + vec3(.46, .125, .52) * exp(-abs(y - .015) * 8.) * .34 * a; }
vec3 skyV(vec3 d){ return violet(d) + textureLod(uSky, dome(d), 0.).rgb * ss(-.01, .015, d.y); }
/* the air: a thin haze everywhere and a mist that lies on the ice */
float lying(vec3 a, float dy, float d, float y0, float h){ float k = dy / h; return d * exp(-max(a.y - y0, 0.) / h) * (abs(k) < .001 ? 1. : (1. - exp(-k)) / k); }
vec3 far(vec3 c, vec3 p){ vec3 w = p - uEye; float d = length(w); vec3 dir = w / d; float f = 1. - exp(-d * .00034 - lying(uEye, w.y, d, 50., 26.) * .0011 - lying(uEye, w.y, d, 49.5, 3.2) * .0034); vec3 a = violet(normalize(vec3(dir.x, .035, dir.z))) * 1.05 + vec3(.060, .020, .115); return mix(c, a, sat(f)); }`;

/* the ground plan bends: fine where we fly, coarse far away. s, t in 0..1 to metres and back */
const ZA = -700, ZB = -1560, ZC = -3300, TB = 0.74;
const PLAN = `uniform sampler2D uLand, uShade;
float xOf(float s){ s = s * 2. - 1.; float a = abs(s); return sign(s) * (a * 70. + pow(a, 2.8) * 1500.); }
float zOf(float t){ return t < ${TB} ? mix(${ZA}., ${ZB}., t / ${TB}) : mix(${ZB}., ${ZC}., pow((t - ${TB}) / ${f1(1 - TB)}, 1.4)); }
vec2 planOf(vec2 p){ float X = abs(p.x), s = min(X / 70., pow(X / 1500. + 1e-9, .357143)); for (int i = 0; i < 4; i++) s -= (s * 70. + pow(s, 2.8) * 1500. - X) / (70. + 4200. * pow(s, 1.8)); float t = p.y > ${ZB}. ? (p.y - ${ZA}.) / ${f1(ZB - ZA)} * ${TB} : ${TB} + ${f1(1 - TB)} * pow((p.y - ${ZB}.) / ${f1(ZC - ZB)}, .714286); return vec2(sign(p.x) * s * .5 + .5, t); }
float landAt(vec2 p){ return textureLod(uLand, planOf(p), 0.).x + 50.; }`;
const xOf = (s) => { s = s * 2 - 1; const a = Math.abs(s); return Math.sign(s) * (a * 70 + a ** 2.8 * 1500); }, zOf = (t) => (t < TB ? lerp(ZA, ZB, t / TB) : lerp(ZB, ZC, ((t - TB) / (1 - TB)) ** 1.4));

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

const pines = () => drawn(2048, 1024, async (x, w, h) => {
  x.clearRect(0, 0, w, h);
  for (let k = 0; k < 4; k++) { const R = rng(5 + k * 3), ox = 256 + k * 512, thin = [1, 0.8, 1.06, 0.62][k], gap = [0, 0.08, 0.04, 0.16][k]; x.fillStyle = 'rgb(0,60,0)'; x.fillRect(ox - 8, h * 0.4, 16, h * 0.6); const n = 27 + k * 2;
    const bough = (px, py, l, dir, dr, th, white) => { const ex = px + dir * l, ey = py + l * dr, lip = white ? 0.62 : 1; x.beginPath(); x.moveTo(px - dir * 6, py - th * (white ? 0.86 : 0.9)); x.bezierCurveTo(px + dir * l * 0.35, py - th * 0.8 + l * dr * 0.1, px + dir * l * 0.75, py - th * 0.45 + l * dr * 0.55, ex, ey); const m = 9; for (let q = m; q >= 0; q--) { const f = q / m; x.lineTo(px + dir * l * f + (R() - 0.5) * 9, py + l * dr * f * (0.6 + 0.4 * f) - th * 0.35 * (1 - f) + th * lip * (white ? 0.10 + 0.42 * R() : 0.55 + 0.75 * R()) * (1.1 - f * 0.8)); } x.closePath(); x.fill(); };
    for (let i = n; i >= 0; i--) { await rest(); const t = i / n, y = h * (0.03 + t * 0.90), L = (5 + 208 * thin * Math.pow(t, 0.80)) * (0.72 + R() * 0.4), dr = 0.24 + t * 0.30, th = 9 + 25 * t; if (R() < gap && t > 0.12) continue; const D = `rgb(0,${34 + R() * 50 | 0},0)`;
      for (const [e, dir] of [[1, -1], [1, 1], [0.62, -1], [0.62, 1], [0.3, R() < 0.5 ? -1 : 1]]) { const l = L * e * (0.8 + 0.35 * R()), yy = y + (1 - e) * th * 0.9; x.fillStyle = D; bough(ox, yy, l, dir, dr, th, false); if (R() < 0.94) { x.fillStyle = `rgb(${190 + R() * 65 | 0},${130 + R() * 60 | 0},0)`; bough(ox + dir * l * 0.04, yy - 1, l * (0.86 + 0.12 * R()), dir, dr, th * 0.92, true); } } }
    x.fillStyle = 'rgb(220,160,0)'; x.beginPath(); x.moveTo(ox - 5, h * 0.055); x.lineTo(ox, h * 0.012); x.lineTo(ox + 5, h * 0.055); x.fill(); }
});

export async function buildAurora(r, lite) {
  const group = new THREE.Group(), R = rng(19), un = { ...NORTH };
  await rest();
  /* ---- the lights. Seen from above every curtain is a wandering line; walk outwards and note where the view crosses it */
  const rt = target(lite ? 640 : 1024, lite ? 256 : 512); NORTH.uSky.value = rt.texture;
  const pass = new Pass('northern lights', `
    const vec4 C[4] = vec4[4](vec4(-3.2, 3.5, .40, -1.15), vec4(8.2, 2.7, .31, .75), vec4(-14.5, 3.6, .27, 2.), vec4(17., 4.2, .20, 4.));
    const float K[4] = float[4](1., .66, .50, .36);
    float wander(vec4 c, float f, float k){ return c.x + c.y * sin(c.z * f + c.w + uT * .010) * ss(-1., 8., f) + 1.7 * tnl(vec2(f * .30 + uT * .012, k * 7.3 + uT * .006), 0.).x + .42 * tnl(vec2(f * 1.05 - uT * .02, k * 3.7 + uT * .012), 0.).y; }
    void main(){ float el = pow(v.y, 1.66667) * 1.5708, az = (v.x - .5) * 3.84; vec2 d = vec2(sin(az), cos(az)); float up = tan(min(el, 1.45)) + .030; vec3 s = vec3(0.);
      const int N = ${lite ? 22 : 34}; const float Q = pow(46. / 1.1, 1. / float(N));
      for (int k = 0; k < 4; k++) { float r0 = 1.1, g0 = d.x * r0 - wander(C[k], d.y * r0, float(k)); for (int i = 0; i < N; i++) { float r1 = r0 * Q, g1 = d.x * r1 - wander(C[k], d.y * r1, float(k));
        float h0 = (r1 * up / 3.1 - 1.) / 2.6; s += vec3(.30, .09, .56) * exp(-g1 * g1 * .55) * ss(-.12, .15, h0) * exp(-max(h0, 0.) * 2.4) * (Q - 1.) * K[k] * .16;
        if (g0 * g1 < 0.) { float r2 = r0 + (r1 - r0) * g0 / (g0 - g1), f = d.y * r2, h = (r2 * up / 3.1 - 1.) / 2.6, edge = abs(g1 - g0) / (r1 - r0); if (h > -.03) {
          float fade = 1. / (1. + r2 * .05); vec4 a = tnl(vec2(f * 2.3 + uT * .05, float(k) * 11. + uT * .035), 0.), b = tnl(vec2(f * 7.5 - uT * .11, float(k) * 5. + uT * .06), 0.); float ray = ss(-.42, .55, a.x + .55 * b.y * fade), big = ss(-.62, .30, tnl(vec2(f * .27 - uT * .025, float(k) * 3. + uT * .015), 0.).y);
          float foot = h + .035 * a.y, p = ss(-.012, .022, foot) * exp(-max(foot, 0.) * mix(6.2, 1.55, ray)); vec3 c = mix(vec3(1.15, .20, .58), vec3(.60, .15, 1.15), ss(.0, .13, foot)); c = mix(c, vec3(.16, .09, .80), ss(.14, .80, foot)); c *= 1. + 1.5 * exp(-max(foot, 0.) * 26.);
          s += c * p * (.30 + .85 * ray) * (.16 + .95 * big) * K[k] * exp(-r2 * .016) * min(1. / (edge + .10), 3.4) * .52; } }
        r0 = r1; g0 = g1; } }
      o = vec4(s, 1.); }`);
  let odd = 0; const paint = () => { if (!(odd++ & 1)) pass.to(r, rt); };

  const back = sky('violet night', `${NORTHL}${NIGHTC} uniform float uRise; void main(){ vec3 d = normalize(vDir); vec4 st = stirAt(vec4(gl_FragCoord.xy / uRes * 2. - 1., 0., 1.)); vec3 c = skyV(normalize(d + vec3(st.x * .16, st.y * .07, 0.))); c *= 1. + min(length(st.zw) * .16, .9); if (d.y > .0) { vec3 q = abs(d); vec2 p = q.y > max(q.x, q.z) ? d.xz / d.y : (q.x > q.z ? d.yz / d.x + 9. : d.xy / d.z + 21.); p *= 130.; vec2 id = floor(p), f = fract(p) - .5; float h = h12(id); vec2 o2 = (h22(id) - .5) * .7; float px = max(fwidth(p.x), .10); float st = step(.955, h) * exp(-dot(f - o2, f - o2) / (px * px * .5)) * (.25 + 2.4 * pow(fract(h * 77.), 6.)) * (.75 + .25 * sin(uT * (1. + 3. * fract(h * 13.)) + h * 99.)); c += mix(vec3(.80, .78, 1.3), vec3(1.2, .92, 1.05), fract(h * 31.)) * st * ss(.0, .22, d.y) * 1.4; } if (uRise < .999) c = mix(nightSky(d), c, uRise); o = vec4(c, 1.); }`, un);

  await rest();
  /* ---- the land, drawn once: heights first, then slopes and shadows */
  const BW = 128, BH = 224, b = new Uint16Array(BW * BH * 4); for (let j = 0, k = 0; j < BH; j++) for (let i = 0; i < BW; i++, k += 4) { if (i === 0) await rest(); const [h, m, s] = valley(xOf((i + 0.5) / BW), zOf((j + 0.5) / BH)); b[k] = half(h - 50); b[k + 1] = half(clamp(m, -60, 200)); b[k + 2] = half(s); b[k + 3] = half(1); }
  const base = new THREE.DataTexture(b, BW, BH, THREE.RGBAFormat, THREE.HalfFloatType); base.minFilter = base.magFilter = THREE.LinearFilter; base.needsUpdate = true;
  const big = lite ? 1024 : 2048, mips = { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }, land = target(big, big, mips), shade = target(big, big, { ...mips, anisotropy: 4 }); NORTH.uLand.value = land.texture; NORTH.uShade.value = shade.texture;
  const p1 = new Pass('heights', `uniform sampler2D uBase; ${PLAN}
    vec4 soft(sampler2D t, vec2 uv){ vec2 z = vec2(textureSize(t, 0)), p = uv * z - .5, f = fract(p), g = 1. - f; p -= f; vec2 w0 = g * g * g / 6., w1 = (4. - 6. * f * f + 3. * f * f * f) / 6., w3 = f * f * f / 6., g0 = w0 + w1, g1 = 1. - g0; vec2 a = (p + w1 / g0 - .5) / z, b = (p + w3 / g1 + 1.5) / z; return (textureLod(t, a, 0.) * g0.x + textureLod(t, vec2(b.x, a.y), 0.) * g1.x) * g0.y + (textureLod(t, vec2(a.x, b.y), 0.) * g0.x + textureLod(t, b, 0.) * g1.x) * g1.y; }
    void main(){ vec2 p = vec2(xOf(v.x), zOf(v.y)); vec4 c = soft(uBase, v); float h = c.x; vec2 q = (p + 30. * vec2(soft(uN2, p * .009 / 32.).x, soft(uN2, p * .009 / 32. + .3).y)) * .0105; float a = 1., s = 0., k = 1.;
      for (int i = 0; i < 7; i++) { float r = 1. - abs(soft(uN2, q / 32.).x) * 2.2; r *= r; s += a * (r - .42) * k; k = sat(.25 + r * 1.2); a *= .48; q = mat2(1.6, 1.2, -1.2, 1.6) * q + 3.7; }
      h += s * c.z * 44.; float land = ss(0., 16., c.y); h += land * (soft(uN2, p * .040 / 32.).x * 1.5 + soft(uN2, p * .13 / 32.).y * .42 + soft(uN2, p * vec2(.30, .62) / 32.).x * .11) * (.25 + .9 * ss(24., 60., length(p - vec2(0., -1490.))));
      o = vec4(h, c.y, c.z, 1.); }`, { uBase: u(base), uLand: u(null), uShade: u(null) });
  const p2 = new Pass('slopes', `${PLAN} void main(){ vec2 e = 1. / vec2(textureSize(uLand, 0)); vec4 c = textureLod(uLand, v, 0.); vec3 P = vec3(xOf(v.x), c.x + 50., zOf(v.y)); vec2 a = max(v - e, 0.), b = min(v + e, 1.); float sx = (textureLod(uLand, vec2(b.x, v.y), 0.).x - textureLod(uLand, vec2(a.x, v.y), 0.).x) / (xOf(b.x) - xOf(a.x)), sz = (textureLod(uLand, vec2(v.x, b.y), 0.).x - textureLod(uLand, vec2(v.x, a.y), 0.).x) / (zOf(b.y) - zOf(a.y)); vec3 n = normalize(vec3(-sx, 1., -sz));
      vec3 L = vec3(${KEYV.map(f1)}); float sh = 1., d = 2.5; P += n * .6; for (int i = 0; i < 38; i++) { vec3 q = P + L * d; sh = min(sh, sat((q.y - landAt(q.xz)) / (d * .10 + .3) + .6)); d *= 1.165; }
      float ao = 1.; for (float i = 2.; i < 7.; i++) ao -= .17 * sat((textureLod(uLand, v, i).x - c.x) / (1.2 * exp2(i))); o = vec4(n.x, n.z, sh, sat(ao)); }`, { uLand: NORTH.uLand, uShade: u(null) }); await Promise.all([pass.cook(r, rt), p1.cook(r, land), p2.cook(r, shade)]); p1.to(r, land); p2.to(r, shade); r.setRenderTarget(null);
  await rest();
  /* how high the mountains stand all round the lake: their mirror image */
  const rim = new Uint16Array(256); for (let i = 0; i < 256; i++) { if ((i & 15) === 0) await rest(); const a = (i / 256 - 0.5) * Math.PI * 2; let m = 0; for (let d = 60; d < 2300; d *= 1.17) m = Math.max(m, (valley(Math.sin(a) * d, -1330 - Math.cos(a) * d)[0] - LAKE + (d < 700 ? 9 : 0)) / d); rim[i] = half(m); }
  const rimT = new THREE.DataTexture(rim, 256, 1, THREE.RedFormat, THREE.HalfFloatType); rimT.wrapS = THREE.RepeatWrapping; rimT.minFilter = rimT.magFilter = THREE.LinearFilter; rimT.needsUpdate = true; NORTH.uRim.value = rimT;

  const WY = HOME.y + PANE.y, WZ = HOME.z + FRONT + 0.07;
  const WARM = `vec3 spill(vec3 p){ vec3 w = p - vec3(0., ${f1(WY)}, ${f1(WZ)}); float z = max(w.z, 0.); float fan = ss(1.5, .35, abs(w.x) / (.62 + z * .55)); return vec3(1.9, .80, .24) * fan * ss(.0, .5, z) * 2.6 / (1. + z * z * .10) * ss(26., 5., z); }`;
  await rest();
  group.add(mesh(grid(lite ? 200 : 380, lite ? 230 : 430), mat('snow', `in vec3 position; ${PLAN} out vec3 vP; out vec2 vU; void main(){ vU = position.xy; vP = vec3(xOf(vU.x), textureLod(uLand, vU, 0.).x + 50., zOf(vU.y)); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`, `in vec3 vP; in vec2 vU; uniform sampler2D uLand, uShade, uRim; ${NORTHL}${WARM}
    float crack(vec2 p, float a, float s, float w){ vec2 q = rot(a) * p * s; q.y += .30 * tn(q * vec2(.35, .2)).x + .045 * tn(q * 2.2).y; float id = floor(q.y), f = abs(fract(q.y) - .5); return ss(w * s, 0., f) * ss(-.02, .22, tn(vec2(q.x * .30 + id * 3.7, id * 7.3)).x); }
    vec3 mirror(vec3 P, vec3 R, float rough){ float e = R.y / max(length(R.xz), 1e-4), top = textureLod(uRim, vec2(atan(R.x, -R.z) / 6.2831853 + .5, .5), 0.).r; top *= 1. + .16 * tn(vec2(atan(R.x, -R.z) * 60., 3.)).x; vec3 c = skyV(R); vec3 m = mix(vec3(.030, .014, .075), violet(vec3(R.x, .03, R.z)) * .8, .55); c = mix(c, m, ss(.012 + rough, -.012 - rough, e - top));
      if (R.z < 0.) { vec3 h = P + R * ((${f1(WZ)} - P.z) / R.z); vec2 q = h.xy - vec2(0., ${f1(HOME.y)}); float w = (${f1(APEX + 0.35)} - q.y) * ${f1(SLOPE)} + .25; c = mix(c, vec3(.012, .006, .020), ss(.10, -.10, abs(q.x) - w) * step(-1.3, q.y)); q.y -= ${f1(PANE.y)}; vec2 k = max(abs(q) - vec2(${f1(PANE.hw)}, ${f1(PANE.hh)}), 0.) / vec2(.16, 1.15); c += vec3(2.4, .98, .28) * exp(-dot(k, k)) * .85 + vec3(1.3, .44, .13) * exp(-q.x * q.x * 1.3 - max(abs(q.y) - .5, 0.) * .26) * .42; } return c; }
    void main(){ vec3 w = vP - uEye; float d = length(w); vec3 V = -w / d; vec4 m = texture(uLand, vU), g = texture(uShade, vU); vec3 n0 = normalize(vec3(g.x, sqrt(max(1. - dot(g.xy, g.xy), .01)), g.y)); float fa = 1. / (1. + d * .012), fb = 1. / (1. + d * .06);
      vec4 b = tn(vP.xz * .21), c = tn(vP.xz * 1.1), e = tn(vP.xz * 5.); vec4 rk = tn(vec2(vP.x * .7 + vP.z, vP.y * 2.6) * .05), rk2 = tn(vec2(vP.x - vP.z * .8, vP.y * 3.) * .19); float sh = g.z, ao = g.w;
      float snow = ss(.60, .72, n0.y + b.x * .05 + rk.x * .07 + rk2.y * .05); snow = max(snow, ss(8., 0., m.y)); vec3 n = normalize(n0 + vec3(b.x * .16 * fa + c.x * .16 * fb + e.x * .10 * fb, 0., b.y * .16 * fa + c.y * .16 * fb + e.y * .10 * fb)); vec3 rn = normalize(n0 + vec3(rk.x * .5 + rk2.x * .4, rk2.y * .5, rk.y * .5 + rk2.x * .3)); n = normalize(mix(rn, n, snow));
      /* two ski tracks from the shore to the house */
      float sz = (vP.z + 1486.) / 34., sx = vP.x - 2.35 - 5.5 * sz * sz - .22 * sin(sz * 9.), kt = 0.; if (sz > -.02 && sz < 1.4 && abs(sx) < 1.) { float g1 = abs(abs(sx) - .16), wd = .034 + d * uPx * .5; kt = ss(wd * 1.7, wd * .6, g1) * ss(-.02, .02, sz) * ss(1.4, 1.1, sz); n = normalize(n + vec3(sign(abs(sx) - .16) * sign(sx) * ss(.09, .03, g1) * .55, 0., 0.)); }
      vec3 al = mix(vec3(.040, .032, .060) * (.5 + 1.1 * rk2.z), vec3(.80, .77, .92) * (1. - .45 * kt), snow); float woods = ss(.05, .30, tn(vP.xz * .010).a * 1.6 + .12 + b.y * .16 - (vP.y - 96.) * .0045) * ss(.55, .75, n0.y) * ss(850., 1300., d) * ss(30., 60., m.y); al = mix(al, vec3(.012, .010, .024), woods * .9);
      float pulse = 1. + .10 * sin(uT * .45) * sin(uT * .27 + 1.); float beam = .13 + 1.12 * ss(-.30, .46, tnl(vP.xz * .0075 + vec2(uT * .006, -uT * .003), 0.).x + .35 * tnl(vP.xz * .021 - uT * .004, 0.).y); vec3 L = mix(vec3(.40, .24, .92), vec3(.66, .27, .84), beam) * max(dot(n, KEY), 0.) * sh * 1.12 * beam * pulse * mix(.62, 1., ss(14., 90., length(vP.xz - vec2(0., -1488.)))) + vec3(.030, .032, .190) * (.35 + .65 * n.y) * ao + vec3(.060, .050, .30) * max(dot(n, vec3(.62, .55, .56)), 0.) * ao * .9 + vec3(.62, .13, .46) * pow(max(dot(n, normalize(vec3(.05, .45, -.9))), 0.), 2.) * .42 * ao;
      vec3 co = al * L; co += violet(reflect(-V, n)) * pow(1. - sat(dot(n, V)), 4.) * snow * .30 * ao; if (d < 40.) { vec2 gq = vP.xz * 22., gi = floor(gq), gf = fract(gq) - .5 - (h22(gi) - .5) * .6; float id = h12(gi), gs = max(.055, uPx * d * 22. * .75); co += vec3(.85, .72, 1.3) * step(.90, id) * exp(-dot(gf, gf) / (gs * gs)) * pow(sat(.5 + .5 * sin(id * 5000. + dot(V, vec3(40.)))), 10.) * snow * ss(40., 8., d) * (.35 + .65 * sh) * 1.1; }
      co += al * spill(vP) * (.35 + .65 * sat(n.y)) * .5;
      float ice = ss(1.5, -1.5, m.y + b.x * 2. + c.x * .5); if (ice > .001) { float drift = ss(.12, .42, tn(vP.xz * vec2(.045, .026)).x + .45 * tn(vP.xz * vec2(.20, .11)).y - .10 + ss(-16., 0., m.y) * .30);
        vec4 q = stirAt(uVP * vec4(vP, 1.)); vec3 ni = normalize(vec3(b.x * .010 + c.x * .012 * fa + q.x * .05, 1., tn(vP.xz * vec2(.30, .07)).y * .020 + c.y * .022 * fa + q.y * .05)); vec3 Q = reflect(-V, ni); Q.y = max(Q.y, .004); float F = .055 + .945 * pow(1. - sat(dot(ni, V)), 3.6); float cw = .035 + uPx * d * 1.6; float cr = (crack(vP.xz, .5, .085, cw) + crack(vP.xz + 40., 1.75, .062, cw) * .8 + crack(vP.xz + 90., 2.7, .19, cw) * .5) * fa * 1.3;
        vec3 ic = vec3(.012, .009, .046) + vec3(.09, .06, .22) * cr * (.4 + .6 * sh) + mirror(vP, Q, .004 + .02 * fa) * F * .95; co = mix(co, mix(ic, co, drift * .86), ice); }
      co += vec3(1., .95, 1.) * threadLight(vP, n) * al * .05; o = vec4(far(co, vP), 1.); }`, { uniforms: un }), 0));

  await rest();
  /* pines: thick along the shores, thinner on the slopes. They stand on the drawn map and leave where it is steep */
  const T = []; for (let i = 0, N = lite ? 2600 : 7000; i < N; i++) { const z = -858 - R() ** 0.85 * 900, x = (R() < 0.5 ? -1 : 1) * (R() ** 1.35 * 430); if (z > -985 && Math.abs(x) < 36 || z < -1040 && Math.abs(x - pathX(z)) < 15 || z < -1432 && z > -1540 && Math.abs(x) < 27) { N--; continue; } T.push(x, z, 8 + R() ** 1.6 * 15, R()); }
  const ord = Array.from({ length: T.length / 4 }, (_, i) => i).sort((a, c) => T[c * 4 + 1] - T[a * 4 + 1]), T2 = new Float32Array(T.length); ord.forEach((i, j) => T2.set(T.slice(i * 4, i * 4 + 4), j * 4));
  const STAND = `${PLAN} float stand(vec4 t, out vec3 b){ vec4 l = textureLod(uLand, planOf(t.xy), 0.); vec2 e = vec2(1.6, 0.); float gx = landAt(t.xy + e) - landAt(t.xy - e), gz = landAt(t.xy + e.yx) - landAt(t.xy - e.yx), ny = 1. / sqrt(1. + (gx * gx + gz * gz) / 10.24); vec4 k = tnl(t.xy * .0135, 0.); float dense = k.x * .9 + tnl(t.xy * .05, 0.).y * .4 + ss(50., 8., l.y) * .34 - (l.x - 22.) * .0036; float on = step(.74, ny) * step(5. + 5. * t.w, l.y) * step(-.06 + .3 * fract(t.w * 7.), dense); b = vec3(t.x, l.x + 49.7, t.y); return t.z * on * (.75 + .5 * sat(dense + .4)); }`;
  await rest();
  /* their long shadows are laid into the picture of the light on the snow */
  await rest();
  const cast = mesh(copies(grid(1, 1), ord.length, { aP: [T2, 4] }), mat('pine shadows', `in vec3 position; in vec4 aP; out vec2 vU; ${STAND} void main(){ vec3 b; float hi = stand(aP, b); vec2 q = vec2(position.x * 2. - 1., position.y), to = -vec2(${f1(KEYV[0])}, ${f1(KEYV[2])}), dir = normalize(to); float len = hi * length(to) / ${f1(KEYV[1])}; vec2 p = aP.xy + dir * (q.y * 1.12 - .12) * len + vec2(-dir.y, dir.x) * q.x * hi * .30; vU = q; gl_Position = hi < .1 ? vec4(2., 2., 2., 1.) : vec4(planOf(p) * 2. - 1., 0., 1.); }`,
    `in vec2 vU; void main(){ float h = (vU.y - .107) / .893, w = max(1. - h, .0) * .62 + .10, a = ss(1.25, .70, abs(vU.x) / w) * ss(-.06, .02, h) * ss(1., .86, h); vec2 k = vec2(vU.x * .9, h * 3.2); o = vec4(1., 1., 1. - .80 * a, 1. - .55 * exp(-dot(k, k) * 1.6)); }`, { uniforms: un, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor }));
  await rest();
  { const sc = new THREE.Scene(), was = r.autoClear, eye = new THREE.Camera(); sc.add(cast); r.setRenderTarget(shade); const done = r.compileAsync(sc, eye); r.setRenderTarget(null); await done; r.autoClear = false; r.setRenderTarget(shade); r.render(sc, eye); r.setRenderTarget(null); r.autoClear = was; cast.material.dispose(); }
  await rest();
  group.add(mesh(copies(grid(1, 1), ord.length, { aP: [T2, 4] }), mat('pines', `in vec3 position; in vec4 aP; out vec3 vP; out vec2 vU; out vec3 vI; ${STAND} void main(){ vec3 b; float hi = stand(aP, b); vec4 g = textureLod(uShade, planOf(aP.xy - normalize(vec2(${f1(KEYV[0])}, ${f1(KEYV[2])})) * -aP.z * .32), 1.); vec3 to = b - uEye; vec2 side = normalize(vec2(-to.z, to.x)); float wd = (position.x - .5) * hi * .50; vec3 q = b + vec3(side.x * wd, position.y * hi, side.y * wd); vP = q; float kind = floor(fract(aP.w * 13.) * 4.); vU = vec2((kind + (fract(aP.w * 29.) > .5 ? position.x : 1. - position.x)) * .25, position.y); vI = vec3(position.y, g.z, position.x - .5); gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); if (hi < .1) gl_Position = vec4(2., 2., 2., 1.); }`,
    `in vec3 vP; in vec2 vU; in vec3 vI; uniform sampler2D uT1; ${NORTHL} void main(){ vec4 t = texture(uT1, vU, -.4); if (t.a < .3) discard; float s = vI.z * 2.; vec3 al = mix(vec3(.010, .012, .022) * (.4 + 2.2 * t.g), vec3(.66, .62, .84), ss(.2, .75, t.r) * (.35 + .65 * vI.x)); vec3 L = vec3(.60, .27, .92) * sat(.62 - s * .70) * .88 * vI.y + vec3(.060, .042, .23) * (.5 + .5 * vI.x) + vec3(.62, .13, .46) * pow(abs(s), 3.) * .10; vec3 c = al * L * (.42 + .62 * vI.x); vec3 w = vP - vec3(0., ${f1(WY)}, ${f1(WZ + 2)}); c += al * vec3(1.9, .82, .26) * 7. / (20. + dot(w, w)); o = vec4(far(c, vP), sat((t.a - .5) / max(fwidth(t.a), .02) + .5)); }`, { uniforms: { ...un, uT1: u(await pines()) }, side: THREE.DoubleSide, alphaToCoverage: true }), 3));

  await rest();
  /* the lit window, seen from very far away */
  await rest();
  group.add(mesh(grid(1, 1), mat('window light', `in vec3 position; out vec2 vU; out float vA; void main(){ vec3 c = vec3(0., ${f1(WY)}, ${f1(WZ + 0.3)}); float d = length(c - uEye); vU = position.xy * 2. - 1.; vA = ss(8., 60., d); float s = max(1.9, d * uPx * 26.); vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); gl_Position = projectionMatrix * viewMatrix * vec4(c + (r * vU.x + up * vU.y) * s, 1.); gl_Position.z -= .0002 * gl_Position.w; }`, `in vec2 vU; in float vA; void main(){ float r = length(vU); float a = pow(max(1. - r, 0.), 3.) * .55 + exp(-r * r * 90.) * 2.6; o = vec4(vec3(1.5, .62, .19) * a * vA, 0.); }`, { blend: 'add' }), 38));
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
