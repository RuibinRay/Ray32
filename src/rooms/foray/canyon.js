/*
 * Place 1, red. A slot canyon that begins as light: inside the prism the walls are sheets of the seven colours, the red one
 * swells, and its streaks harden into the layers of sandstone. Two walls, each a height map. The light between them was
 * worked out once (bake.js): from every spot of rock hundreds of rays look around, six times over, so light bounces six times.
 */
import { THREE } from '../../engine/three.js';
import { spectrum } from '../../engine/math.js';
import { Pass, target, u, V3, V2, mat, mesh, grid } from './kit.js';
import { HAND } from './hand.js';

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

export async function buildCanyon(r, pack) {
  const uSeven = u(SEVEN), geo = await shapeOf(r, [pack.left, pack.right]);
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
    void main(){ ${AT.replace('T', 'position.x')} vU = vec2(d / LEN, position.y); vec4 g = textureLod(uGeo, vU, 0.); vP = vec3(g.x, mix(BOT, TOP, vU.y), -d); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
  const FS = `in vec3 vP; in vec2 vU; uniform sampler2D uGeo; uniform float uSide; ${COMMON}${LIGHT}${SILK}
    /* sandstone is laid down in sets of thin sheets, each set tilted its own way */
    float layer(vec3 p, out vec3 g){ float b = p.y * .52 + .34 * tn(vec2(p.z * .10, p.x * .3)).x + p.z * .018, id = floor(b); float tilt = (h11(id + 3.) - .5) * 1.1; g = vec3(.18, 1., tilt * .42); return p.y + tilt * p.z * .42 + p.x * .18 + .18 * tn(vec2(p.z * .34, p.y * .5 + id)).y; }
    float lines(float s, float x, float f){ float h = tn(vec2(s * 5.2, x)).x * .62 + tn(vec2(s * 13., x + 5.)).y * .34 + tn(vec2(s * 1.6, x + 11.)).x * .7; return f > .01 ? h + f * (tn(vec2(s * 31., x * 2.2 + 3.)).x * .30 + tn(vec2(s * 74., x * 4. + 7.)).y * .20) : h; }
    void main(){
      vec4 gg = texture(uGeo, vU); vec3 n = normalize(uSide < .5 ? vec3(1., -gg.y, gg.z) : vec3(-1., gg.y, -gg.z)), v = normalize(uEye - vP); float d = -vP.z, gl = glowAt(vP.y, d);
      vec3 g; float s = layer(vP, g), x = d * .018; float ff = 1. - ss(.004, .018, fwidth(s)); float h = lines(s, x, ff), e = .0055, dh = (lines(s + e, x, ff) - h) / e; float seam = ss(.055, .0, abs(tn(vec2(s * 2.7, x * .6 + 21.)).y)) * (.4 + .6 * ff);
      vec3 gt = g - n * dot(g, n); float dist = length(uEye - vP), fade = 1. / (1. + dist * .05);
      vec4 g1 = tn(vP.zy * 34.), g2 = tn(vP.zy * 90.); vec3 grain = vec3(g1.x, g1.y, g2.x);
      vec3 nn = normalize(n - gt * dh * .0115 * fade + vec3(0., grain.x, grain.y) * .10 * fade);
      vec3 E = bounce(vU, uSide), D = from(vU, uSide); D.z = -D.z; float k = dot(nn - n, D); vec3 L = E * max(1. + 2.1 * k, .15); L += direct(vU, uSide) * sat(1. + 1.6 * k);
      float stain = ss(.05, .55, tn(vec2(d * 1.5, vP.y * .10)).x + tn(vec2(d * 4.1, vP.y * .17 + 3.)).y * .5) * ss(3., 9., vP.y);
      vec3 alb = ALB * (1. + .34 * h + .16 * grain.z * fade) * mix(1., .55, stain) * (1. - .34 * seam); alb = mix(alb, alb * vec3(1.05, 1.22, 1.3), ss(.25, .75, h) * .5); alb = mix(alb, alb * vec3(.92, .74, .72), ss(-.2, -.7, h));
      vec3 c = alb * L * mix(.72, 1.12, sat(.5 - gg.w * 2.2));
      float fr = pow(1. - sat(dot(n, v)), 4.); c += E * vec3(1., .72, .56) * fr * .20;
      c += vec3(1., .93, .88) * threadLight(vP, nn) * alb * .055;
      if (gl > .001) { vec3 ls = silk(vP.y * 5. + tn(vec2(d * .16, vP.y * .7)).x * 1.8 + uSide * 7., d, bandAt(vP.y, d)) * (.75 + .5 * fr); float vein = ss(.35, .9, h + gl * 1.5 - .55); c = mix(c, ls, max(gl * gl, vein * gl)); }
      o = vec4(dust(c, vP), 1.); }`;
  const group = new THREE.Group(), wall = grid(420, 170, undefined, (t) => (t < 0.45 ? t * 0.62 : 0.279 + (t - 0.45) * 1.3109));
  [0, 1].forEach((i) => { const m = mat('canyon wall', VS, FS, { uniforms: { uGeo: u(geo[i].texture), uSide: u(i), uL, uD, uSunT, uSeven }, side: THREE.DoubleSide }); group.add(mesh(wall, m, 0)); });

  const fl = mat('canyon floor', `in vec3 position; out vec3 vP; out vec2 vU; ${COMMON}
    void main(){ ${AT.replace('T', 'position.y')} float x = (position.x - .5) * 9., k = ss(3., 12., d); vU = vec2(d / LEN, position.x); vP = vec3(x, k * (.12 * tnl(vec2(x * .5, d * .22), 0.).x + .06 * tnl(vec2(x * 1.7, d * .9), 0.).y + .035 * x * x) - .012 * ss(41., 47., d), -d); mat4 m = projectionMatrix * viewMatrix; gl_Position = m * vec4(vP, 1.); vec4 n = m * vec4(vP + normalize(uEye - vP) * .30 * ss(38., 41.5, d), 1.); if (n.w > .06) gl_Position.z = n.z / n.w * gl_Position.w; }`,
    `in vec3 vP; in vec2 vU; ${COMMON}${LIGHT}${SILK}${HAND}
    void main(){ float d = -vP.z, dist = length(uEye - vP), gl = glowAt(vP.y, d); vec3 fu = vec3(0.); if (uTouch > 0.) fu = furrow(vP.xz); vec2 q = vec2(vP.x, d); vec4 w0 = tn(q * .8), w1 = tn(q * 1.1); float al = 1. - ss(41., 48., d + w0.x * 5. + tn(q * 7.).x * 1.6); if (al < .004) discard;
      vec2 st = stirAt(vec4(gl_FragCoord.xy / uRes * 2. - 1., 0., 1.)).xy; vec2 w = q + .5 * w0.xy + st * .12; float rip = w.y * 9. + 1.6 * tn(q * .7).y, fw = fwidth(rip), f = (1. - ss(.4, 2.2, fw)) * (1. - .9 * fu.z); float a = sin(rip), da = cos(rip);
      vec4 g1 = tn(q * 38.); vec3 grain = vec3(g1.x, g1.y, tn(q * 95.).x) / (1. + dist * .12);
      vec3 n = normalize(vec3(-.07 * vP.x, 1., 0.) + vec3(w1.x * .16 + grain.x * .14, 0., da * .16 * f + grain.y * .14) - vec3(fu.x, 0., fu.y) * .55);
      vec3 E = bounce(vU, 2.), D = from(vU, 2.); D.z = -D.z; vec3 L = E * max(1. + 1.5 * dot(n - vec3(0., 1., 0.), D), .2) + direct(vU, 2.) * sat(n.y + da * .3 * f);
      vec3 c = ALF * (1. + .10 * a * f + .28 * grain.z) * L; c += vec3(1., .93, .88) * threadLight(vP, n) * ALF * .10;
      if (gl > .001) c = mix(c, silk(vP.x * 2.6 + 3.7 + .5 * tn(vec2(d * .13, vP.x * .4)).y, d, bandAt(0., d) + tn(vec2(d * .09, vP.x * 1.1)).x * 1.5) * .85, gl * gl); o = vec4(dust(c, vP) * al, al); }`, { uniforms: { uL, uD, uSunT, uSeven }, blend: 'over' }); fl.depthWrite = true;
  group.add(mesh(grid(60, 260), fl, 1));
  return { group, shape: geo.map((g) => g.texture) };
}
