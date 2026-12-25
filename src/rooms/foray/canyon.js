/*
 * Place 1, red. A slot canyon that begins as light: inside the prism the walls are sheets of the seven colours, the red one
 * swells, and its streaks harden into the layers of sandstone. Two walls, each a height map. The light between them was
 * worked out once (bake.js): from every spot of rock hundreds of rays look around, six times over, so light bounces six times.
 */
import { THREE } from '../../engine/three.js';
import { spectrum, rng } from '../../engine/math.js';
import { Pass, target, u, V3, V2, mat, mesh, grid, copies } from './kit.js';
import { HAND } from './hand.js';
import { stoneSkin, sandSkin, rippleSkin, boulder, later, once } from './skins.js';

export const LEN = 52, BOT = -0.6, TOP = 12.4;
export const SEVEN = [0, 0.12, 0.28, 0.47, 0.69, 0.84, 1].map((t) => V3(...spectrum(t)));

/* everything here uses y = height and d = metres into the canyon */
export const COMMON = `
const float LEN = ${LEN.toFixed(1)}, BOT = ${BOT.toFixed(2)}, TOP = ${TOP.toFixed(2)};
uniform vec3 uSeven[7];
vec2 uvw(float y, float d){ return vec2(d / LEN, (y - BOT) / (TOP - BOT)); }
const vec3 ALB = vec3(.86, .315, .155), ALF = vec3(.84, .37, .20);
/* how much a spot is still light and not rock yet */
float glowAt(float y, float d){ return ss(12.5, 3.5, d + 1.4 * tnl(vec2(d * .5, y * 1.4), 0.).x); }
vec3 bands(float y, float d){
  float grow = 1. + 9. * pow(sat(d / 8.5), 1.6), top = 3.3 + d * .28;
  float c = clamp((top - y) / 3.3 * 7. / grow + .14 * tnl(vec2(d * .35, y * 2.), 0.).y, 0., 6.999);
  int i = int(c); float f = fract(c); return mix(uSeven[i], uSeven[min(i + 1, 6)], ss(.72, 1., f)); }
vec3 lightSheet(float y, float d){
  float s = y * 5. + tnl(vec2(d * .16, y * .7), 0.).x * 1.8, l = .55 + .9 * tnl(vec2(d * .05, s), 0.).x + .7 * tnl(vec2(d * .11 + 9., s * 3.7), 0.).y; vec3 b = bands(y, d);
  return b * b * max(l, .06) * 2.3; }
vec3 sheetAvg(float y, float d){ return lightSheet(y, d) * glowAt(y, d) * .8; }`;

/** Turns the saved heights into a finer, smooth map: x, slope up, slope along, hollow or bulge. */
export async function shapeOf(r, sides) {
  const p = new Pass('canyon shape', `uniform sampler2D uH; uniform vec4 uK;
    vec4 cub(float t){ float s = 1. - t; return vec4(s * s * s, 4. - 6. * t * t + 3. * t * t * t, 1. + 3. * t + 3. * t * t - 3. * t * t * t, t * t * t) / 6.; }
    vec4 dcub(float t){ return vec4(-.5 * (1. - t) * (1. - t), 1.5 * t * t - 2. * t, .5 + t - 1.5 * t * t, .5 * t * t); }
    void main(){ vec2 q = v * (uK.xy - 1.), i = floor(q), f = q - i; vec4 cx = cub(f.x), cy = cub(f.y), gx = dcub(f.x), gy = dcub(f.y); float h = 0., a = 0., b = 0.;
      for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { float s = texelFetch(uH, clamp(ivec2(i) + ivec2(x - 1, y - 1), ivec2(0), ivec2(uK.xy) - 1), 0).r; h += s * cx[x] * cy[y]; a += s * cx[x] * gy[y]; b += s * gx[x] * cy[y]; }
      vec2 e = vec2(.30) * (uK.xy - 1.) / vec2(${LEN.toFixed(1)}, ${(TOP - BOT).toFixed(1)}); float m = 0.; for (int k = 0; k < 4; k++) { vec2 o2 = k < 2 ? vec2(e.x * float(k * 2 - 1), 0.) : vec2(0., e.y * float(k * 2 - 5)); m += textureLod(uH, (q + o2 + .5) / uK.xy, 0.).r; }
      o = vec4(h, a * (uK.y - 1.) / ${(TOP - BOT).toFixed(1)}, b * (uK.x - 1.) / ${LEN.toFixed(1)}, (m - 4. * h) * uK.z); }`, { uH: u(null), uK: u(null) });
  p.u.uK.value = new THREE.Vector4();
  const out = sides.map(() => target(1536, 384, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 })); await p.cook(r, out[0]);
  sides.forEach(({ data, w, h, half }, i) => {
    const f = new Float32Array(w * h); for (let k = 0; k < f.length; k++) f[k] = (data[k] / 65535 - 0.5) * 2 * half; const t = new THREE.DataTexture(f, w, h, THREE.RedFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
    p.u.uH.value = t; p.u.uK.value.set(w, h, i ? 1 : -1, 0); p.to(r, out[i]); t.dispose();
  });
  return out;
}

/** The first picture does not wait for them: through the glass on the desk only the light of the canyon can be seen. */
export const canyonSkins = (r, lite) => once('canyon', () => Promise.all([stoneSkin(r, lite), sandSkin(r, lite), rippleSkin(r, lite)]));

export async function buildCanyon(r, pack, lite) {
  const [uStone, uSand, uRipple] = later(canyonSkins(r, lite), 3), geo = await shapeOf(r, [pack.left, pack.right]), uSeven = u(SEVEN);
  const uL = u(pack.light.tex), uD = u(pack.from.tex), uSunT = u(pack.sun.tex), M = pack.light.M.toFixed(2);
  /* light maps sit under each other: left wall, right wall, floor (208, 208 and 48 rows; the sun 384, 384 and 96) */
  const LIGHT = `uniform sampler2D uL, uD, uSunT;
    vec2 cell(vec2 q, float s, float a, float b, float h){ return vec2(clamp(q.x, .001, .999), (a + clamp(q.y * b, .7, b - .7)) / h); }
    vec3 bounce(vec2 q, float s){ vec3 c = texture(uL, s < 1.5 ? cell(q, s, 208. * s, 208., 464.) : cell(q, s, 416., 48., 464.)).rgb; return c * c * ${M}; }
    vec3 from(vec2 q, float s){ return texture(uD, s < 1.5 ? cell(q, s, 208. * s, 208., 464.) : cell(q, s, 416., 48., 464.)).rgb * 2. - 1.; }
    vec3 direct(vec2 q, float s){ vec2 c = texture(uSunT, s < 1.5 ? cell(q, s, 384. * s, 384., 864.) : cell(q, s, 768., 96., 864.)).rg; c *= c; return vec3(1., .84, .62) * 9. * c.x + vec3(1., .56, .24) * 5. * c.y; }
    vec3 dust(vec3 c, vec3 p){ vec3 w = p - uEye; float d = length(w); vec3 dir = w / d; float f = 1. - exp(-pow(d * .030, 1.25)); float to = pow(sat(dot(dir, uFwd)), 24.); vec3 a = mix(vec3(.23, .045, .018), vec3(1.15, .42, .13), to); return mix(c, a, f * ss(3., 14., -p.z + 4.)); }`;
  const AT = `float d = clamp(max(-uEye.z - 1.4, 0.) + 2.3 * (exp(T * 3.2) - 1.), 0., LEN);`;
  /* inside the glass there is no rock yet, only light: long threads that run along with us, violet below, red above. Further in the red sinks and takes over */
  const SILK = `vec3 hue7(float c){ c = clamp(c, 0., 6.); int i = int(min(c, 5.999)); return mix(uSeven[i], uSeven[i + 1], ss(.12, .88, c - float(i))); }
    float bandAt(float y, float d){ return (3.3 + d * .28 - y) / 3.3 * 7. / (1. + 9. * pow(sat(d / 8.5), 1.6)) - .5; }
    vec3 silk(float s, float d, float band){ float a = tn(vec2(d * .05 - uT * .010, s)).x, b = tn(vec2(d * .11 + 9. - uT * .016, s * 3.7)).y, c = tn(vec2(d * .20 + 3. - uT * .03, s * 12.)).x, l = max(.40 + 1.05 * a + .85 * b + .55 * c, .02); vec3 h = hue7(band + a * 1.1 + b * .7); return h * h * (l * l * 2.1 + .05) + h * pow(l, 4.) * .30 + vec3(1., .97, .94) * pow(max(l - .80, 0.), 2.) * 1.5; }`;
  const VS = `uniform sampler2D uGeo; uniform float uSide; in vec3 position; out vec3 vP; out vec2 vU; ${COMMON}
    void main(){ ${AT.replace('T', 'position.x')} vU = vec2(d / LEN, position.y); vec4 g = textureLod(uGeo, vU, 0.); vP = vec3(g.x, mix(BOT, TOP, vU.y), -d); gl_Position = projectionMatrix * (viewMatrix * vec4(vP, 1.)); }`;
  const FS = `in vec3 vP; in vec2 vU; uniform sampler2D uGeo, uStone, uSand; uniform float uSide; ${COMMON}${LIGHT}${SILK}
    /* sandstone is laid down in sets of thin sheets, each set tilted its own way */
    float layer(vec3 p, out vec3 g, out float id, out float at){ float b = p.y * .52 + .34 * tn(vec2(p.z * .10, p.x * .3)).x + p.z * .018; id = floor(b); at = b - id; float tilt = (h11(id + 3.) - .5) * 1.1; g = vec3(.18, 1., tilt * .42); return p.y + tilt * p.z * .42 + p.x * .18 + .18 * tn(vec2(p.z * .34, p.y * .5 + id)).y; }
    void main(){
      vec4 gg = texture(uGeo, vU); vec3 n = normalize(uSide < .5 ? vec3(1., -gg.y, gg.z) : vec3(-1., gg.y, -gg.z)), v = normalize(uEye - vP); float d = -vP.z, dist = length(uEye - vP), gl = glowAt(vP.y, d);
      vec3 g; float id, at, s = layer(vP, g, id, at); vec3 gt = normalize(g - n * dot(g, n)), al = cross(n, gt), px = dFdx(vP), py = dFdy(vP); vec2 gx = vec2(-px.z, dot(px, g)), gy = vec2(-py.z, dot(py, g));
      /* the skin of the stone twice: ledges as wide as a hand, and the thin sheets on them. Then the grains of sand it is made of */
      vec2 k1 = vec2(.150, .43), k2 = vec2(.47, 1.63); vec4 A = textureGrad(uStone, vec2(d, s) * k1 + id * vec2(.37, .21), gx * k1, gy * k1), B = textureGrad(uStone, vec2(d, s) * k2 + id * vec2(.61, .33), gx * k2, gy * k2), C = texture(uSand, vP.zy * 1.35 + vP.x * .3);
      vec2 a = A.xy * 2. - 1., b = B.xy * 2. - 1., c0 = C.xy * 2. - 1.; float near = ss(7., 1.5, dist), hol = (A.z - .5) * 1.0 + (B.z - .5) * .8 + (C.z - .5) * .5 * near;
      vec3 nn = normalize(n - gt * (a.y * .92 + b.y * .76) - al * (a.x * .20 + b.x * .16) + vec3(0., c0.y, c0.x) * .30 * near);
      vec3 E = bounce(vU, uSide), D = from(vU, uSide); D.z = -D.z; float k = dot(nn - n, D); vec3 L = E * max(1. + 1.9 * k, .18); L += direct(vU, uSide) * sat(1. + 1.6 * k);
      float stain = ss(.05, .55, tn(vec2(d * 1.5, vP.y * .10)).x + tn(vec2(d * 4.1, vP.y * .17 + 3.)).y * .5) * ss(3., 9., vP.y), big = tn(vec2(d * .16 + id * 3.1, s * .55)).a;
      /* every set has its own red; iron makes a sheet darker, lime makes it paler */
      float tone = .50 + (h11(id * 5.3 + 1.) - .5) * .34 + .50 * big + (A.w - .5) * .72 + (B.w - .5) * .58 + (C.w - .5) * .25 * near; vec3 alb = mix(mix(vec3(.58, .150, .088), ALB, ss(.05, .55, tone)), vec3(.97, .56, .33), ss(.55, 1.05, tone));
      alb *= mix(1., .55, stain) * (1. - .22 * ss(.03, .0, min(at, 1. - at))) * clamp(1. + hol * 1.25, .42, 1.6);
      /* where a ledge looks up, dust has settled */
      float dust1 = ss(.08, .40, nn.y - n.y * .6) * ss(-.9, -.1, n.y); alb = mix(alb, vec3(.96, .50, .26), dust1 * .40);
      vec3 c = alb * L * mix(.72, 1.12, sat(.5 - gg.w * 2.2)); c = mix(vec3(dot(c, vec3(.32, .58, .10))), c, .87);
      float fr = pow(1. - sat(dot(n, v)), 4.); c += E * vec3(1., .72, .56) * fr * .20;
      c += vec3(1., .93, .88) * threadLight(vP, nn) * alb * .055;
      if (gl > .001) { float h = A.w * 1.5 - .75 + a.y * .4; vec3 ls = silk(vP.y * 5. + tn(vec2(d * .16, vP.y * .7)).x * 1.8 + uSide * 7., d, bandAt(vP.y, d)) * (.75 + .5 * fr); float vein = ss(.35, .9, h + gl * 1.5 - .55); c = mix(c, ls, max(gl * gl, vein * gl)); }
      o = vec4(dust(c, vP), 1.); }`;
  const group = new THREE.Group(), wall = grid(420, 170, undefined, (t) => (t < 0.45 ? t * 0.62 : 0.279 + (t - 0.45) * 1.3109));
  [0, 1].forEach((i) => { const m = mat('canyon wall', VS, FS, { uniforms: { uGeo: u(geo[i].texture), uSide: u(i), uStone, uSand, uL, uD, uSunT, uSeven }, side: THREE.DoubleSide }); group.add(mesh(wall, m, 0)); });

  const fl = mat('canyon floor', `in vec3 position; out vec3 vP; out vec2 vU; ${COMMON}
    void main(){ ${AT.replace('T', 'position.y')} float x = (position.x - .5) * 9., k = ss(3., 12., d); vU = vec2(d / LEN, position.x); vP = vec3(x, k * (.12 * tnl(vec2(x * .5, d * .22), 0.).x + .06 * tnl(vec2(x * 1.7, d * .9), 0.).y + .035 * x * x) - .012 * ss(41., 47., d), -d); mat4 m = projectionMatrix * viewMatrix; gl_Position = m * vec4(vP, 1.); vec4 n = m * vec4(vP + normalize(uEye - vP) * .30 * ss(38., 41.5, d), 1.); if (n.w > .06) gl_Position.z = n.z / n.w * gl_Position.w; }`,
    `in vec3 vP; in vec2 vU; uniform sampler2D uSand, uRipple, uLeft, uRight; ${COMMON}${LIGHT}${SILK}${HAND}
    void main(){ float d = -vP.z, dist = length(uEye - vP), gl = glowAt(vP.y, d); vec3 fu = vec3(0.); if (uTouch > 0.) fu = furrow(vP.xz); vec2 q = vec2(vP.x, d); vec4 w0 = tn(q * .8), w1 = tn(q * 1.1); float al = 1. - ss(41., 48., d + w0.x * 5. + tn(q * 7.).x * 1.6); if (al < .004) discard;
      /* long soft waves, wind ripples on them where the floor is wide enough, and grains and small stones on everything. By the walls lies what fell from them */
      vec2 st = stirAt(vec4(gl_FragCoord.xy / uRes * 2. - 1., 0., 1.)).xy, w = q + .22 * w0.xy + st * .10; float left = textureLod(uLeft, vec2(vU.x, .05), 0.).x, right = textureLod(uRight, vec2(vU.x, .05), 0.).x, by = min(vP.x - left, right - vP.x), foot = ss(.55, .05, by + .2 * w1.y);
      vec4 R = texture(uRipple, w * .70), S = texture(uSand, q * 1.62), T = texture(uSand, q * .47 + .37); vec2 rp = R.xy * 2. - 1., g1 = S.xy * 2. - 1., g2 = T.xy * 2. - 1.; float f = ss(.0, .8, by) * ss(-.35, .25, w1.y + .2) * (1. - .9 * fu.z), near = ss(6., 1.5, dist);
      vec3 n = normalize(vec3(-.07 * vP.x, 1., 0.) + vec3(w1.x * .20, 0., w1.y * .16) + vec3(-rp.x, 0., rp.y) * 1.05 * f + vec3(-g1.x, 0., g1.y) * .50 * near + vec3(-g2.x, 0., g2.y) * (.30 + .5 * foot) - vec3(fu.x, 0., fu.y) * .55);
      vec3 E = bounce(vU, 2.), D = from(vU, 2.); D.z = -D.z; float k = dot(n - vec3(0., 1., 0.), D); vec3 L = E * max(1. + 1.6 * k, .2) + direct(vU, 2.) * sat(1. + 1.5 * k);
      float tone = (S.w - .5) * .8 * near + (T.w - .5) * .5 + w1.a * .5 + (R.z - .5) * 1.7 * f; vec3 alb = mix(ALF * vec3(.80, .66, .60), ALF * vec3(1.10, 1.22, 1.26), sat(.45 + tone)) * (1. + (S.z - .5) * .7 * near + (T.z - .5) * (.4 + foot)) * mix(.62, 1., ss(-.02, .30, by));
      vec3 c = alb * L; c = mix(vec3(dot(c, vec3(.32, .58, .10))), c, .90); c += vec3(1., .93, .88) * threadLight(vP, n) * alb * .10;
      if (gl > .001) c = mix(c, silk(vP.x * 2.6 + 3.7 + .5 * tn(vec2(d * .13, vP.x * .4)).y, d, bandAt(0., d) + tn(vec2(d * .09, vP.x * 1.1)).x * 1.5) * .85, gl * gl); o = vec4(dust(c, vP) * al, al); }`, { uniforms: { uL, uD, uSunT, uSeven, uSand, uRipple, uLeft: u(geo[0].texture), uRight: u(geo[1].texture) }, blend: 'over' }); fl.depthWrite = true;
  group.add(mesh(grid(60, 260), fl, 1));
  const rubble = mat('rubble', `in vec3 position, normal; in vec4 aAt; in vec3 aTurn; out vec3 vP, vN, vL; out float vS; ${COMMON}
    void main(){ vec3 p = position, n = normal; mat2 a = rot(aTurn.x), b = rot(aTurn.y); p.yz = b * p.yz; n.yz = b * n.yz; p.xz = a * p.xz; n.xz = a * n.xz; vL = position * aAt.w; vS = aTurn.z; vN = n; float d = -aAt.z; vP = aAt.xyz + p * aAt.w + vec3(0., ss(3., 12., d) * (.12 * tnl(vec2(aAt.x * .5, d * .22), 0.).x + .06 * tnl(vec2(aAt.x * 1.7, d * .9), 0.).y + .035 * aAt.x * aAt.x), 0.); gl_Position = projectionMatrix * (viewMatrix * vec4(vP, 1.)); }`,
    `in vec3 vP, vN, vL; in float vS; uniform sampler2D uStone, uSand; ${COMMON}${LIGHT}
    void main(){ vec3 n = normalize(vN), v = normalize(uEye - vP); float d = -vP.z; vec2 q = vec2(d / LEN, vP.x / 9. + .5); vec4 A = texture(uStone, vec2(vL.x + vL.z * .6, vL.y * 1.4 + vL.z * .3) * .9 + vS * 7.), C = texture(uSand, vL.xy * 1.6 + vL.z + vS); vec2 a = A.xy * 2. - 1., c0 = C.xy * 2. - 1.;
      vec3 nn = normalize(n + vec3(c0.x, a.y * 1.4 + c0.y, a.x + c0.y) * .32); vec3 E = bounce(q, 2.), D = from(q, 2.); D.z = -D.z; float low = ss(-.02, .10, vP.y + .02 * A.z); vec3 L = E * (.42 + .75 * max(dot(nn, D), 0.)) * mix(.35, 1., low) + direct(q, 2.) * max(dot(nn, D) * 1.3, 0.);
      vec3 alb = mix(ALB * vec3(.62, .50, .52), ALB * vec3(1.05, 1.35, 1.5), sat(vS * .7 + (A.w - .5) * .8 + (C.w - .5) * .4)) * clamp(1. + (A.z - .5) * 1.3, .5, 1.5); alb = mix(alb, ALF, ss(.35, .8, nn.y) * .5);
      vec3 c = alb * L; c = mix(vec3(dot(c, vec3(.32, .58, .10))), c, .88); c += vec3(1., .93, .88) * threadLight(vP, nn) * alb * .08; o = vec4(dust(c, vP), 1.); }`, { uniforms: { uL, uD, uSunT, uSeven, uStone, uSand } });

  /* what fell from the walls lies along their feet, half in the sand */
  const R = rng(21), wallAt = (p, d) => { const k = Math.round((0.1 - BOT) / (TOP - BOT) * (p.h - 1)) * p.w + Math.round(d / LEN * (p.w - 1)); return (p.data[k] / 65535 - 0.5) * 2 * p.half; };
  for (const [seed, n, big, fine] of [[3, 26, 0.34, 3], [5, 22, 0.26, 3], [8, 90, 0.10, 2], [11, 90, 0.07, 2]]) {
    const at = [], turn = []; for (let i = 0; i < n; i++) { const d = 7 + 40 * R(), left = R() < 0.5, s = big * (0.35 + 1.1 * R() ** 2.2), a = (left ? wallAt(pack.left, d) : wallAt(pack.right, d)) + (left ? 1 : -1) * (s * 0.25 + (fine > 2 ? 0.16 : 0.75) * R() ** 2); at.push(a, 0.02 + s * 0.10 * R(), -d, s); turn.push(R() * 6.28, R() * 0.7 - 0.35, R()); }
    group.add(mesh(copies(boulder(seed, fine), n, { aAt: [new Float32Array(at), 4], aTurn: [new Float32Array(turn), 3] }), rubble, 0));
  }
  return { group, shape: geo.map((g) => g.texture) };
}
