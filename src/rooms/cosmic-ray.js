/*
 * COSMIC RAY: a black hole that does not spin, and the gas that does.
 * Light is not straight here. For every pixel a photon is followed backwards through curved space, along the orbit
 * u'' = 3/2 u² - u (u is one over the distance, in units of the hole's own radius), until it leaves for the stars or
 * never comes back. The shadow, the thin ring of light around it and the far side of the disc standing up over the
 * top are not drawn anywhere: they are what is left when the sum is done. The gas is a cloud with a thickness, on real
 * orbits, so the side that comes at you is brighter and bluer.
 */
import { Stage, calm, CAP, params } from '../engine/stage.js';
import { room, start, el } from '../engine/frame.js';
import { context, Program, pass, texture, target, GLSL, HEAD, VERT } from '../engine/gl.js';
import { clamp, lerp, damp, smooth, mod, TAU } from '../engine/math.js';

/* ---------------------------------------------------------------- made once: the sky and the grain of the gas */
const FBM = `uniform int uK; ${GLSL.hash}
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(mix(hash13(i), hash13(i+vec3(1,0,0)), f.x), mix(hash13(i+vec3(0,1,0)), hash13(i+vec3(1,1,0)), f.x), f.y), mix(mix(hash13(i+vec3(0,0,1)), hash13(i+vec3(1,0,1)), f.x), mix(hash13(i+vec3(0,1,1)), hash13(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fb(vec3 p, int n){ float a = .5, s = 0., t = 0.; const mat3 R = mat3(0., .8, .6, -.8, .36, -.48, -.6, -.48, .64); for (int i = 0; i < n * uK; i++) { s += a * vn(p); t += a; p = R * p * 2.03 + 11.7; a *= .54; } return s / t; }`;

/* one face of the sky: a band of far stars, the dark dust in front of it, and a little coloured gas */
const HEAVEN = `
uniform vec2 uRes; uniform int uFace; ${FBM}
void main(){
  vec2 p = gl_FragCoord.xy / uRes * 2. - 1.; vec3 d = normalize(uFace == 0 ? vec3(1., -p.y, -p.x) : uFace == 1 ? vec3(-1., -p.y, p.x) : uFace == 2 ? vec3(p.x, 1., p.y) : uFace == 3 ? vec3(p.x, -1., -p.y) : uFace == 4 ? vec3(p.x, -p.y, 1.) : vec3(-p.x, -p.y, -1.));
  const vec3 POLE = vec3(.60, .70, .387), HEART = vec3(-.62, .10, .778);
  vec3 w = vec3(fb(d * 2.6 + 1.7, 5), fb(d * 2.6 + 9.2, 5), fb(d * 2.6 + 4.4, 5)) - .5; float b = dot(d, POLE) + w.x * .30 + w.y * .10, heart = pow(max(dot(d, HEART) * .5 + .5, 0.), 6.);
  float band = exp(-b * b / mix(.016, .060, heart)), wide = exp(-b * b / .16), cloud = fb(d * 5.5 + w * 2.2, 6), fine = fb(d * 21. + w * 5., 5);
  float rift = smoothstep(.46, .60, fb(d * 4.2 + w * 3.1 + 7., 6)) * exp(-pow(b + .02, 2.) / .010), smoke = smoothstep(.42, .72, fb(d * 9. + w * 3. + 21., 5));
  vec3 c = band * (.10 + 1.6 * pow(cloud, 2.2)) * (.45 + 1.1 * fine) * mix(vec3(.46, .56, 1.), vec3(1.12, .80, .58), clamp(heart * 1.5, 0., 1.)) * (1. + 2.6 * heart);
  c *= 1. - .92 * rift; c *= 1. - .55 * smoke * band;
  float veil = pow(smoothstep(.40, .82, fb(d * 1.7 + w * 1.6 + 3., 6)), 1.6), veil2 = pow(smoothstep(.46, .84, fb(d * 2.3 + w * 2.0 + 17., 6)), 1.5), knots = pow(fb(d * 13. + w * 4., 5), 2.);
  c += veil * (.35 + 1.6 * knots) * vec3(.10, .13, .30) * .40 + veil2 * (.3 + 1.7 * knots) * vec3(.05, .19, .28) * .42 + veil * veil2 * vec3(.70, .20, .26) * .5;
  c += wide * vec3(.012, .014, .026) + vec3(.0014, .0018, .0040); o = vec4(c, 1.);
}`;

/* the grain of the gas, on a tile: long strands, clouds, hair, lanes of dust */
const GRAIN = `
uniform vec2 uRes; uniform int uK; ${GLSL.hash}
vec2 dirAt(vec2 i, vec2 per, float s){ i = mod(i, per); float a = hash13(vec3(i, s)) * 6.2831853; return vec2(cos(a), sin(a)); }
float gn(vec2 p, vec2 per, float s){ vec2 i = floor(p), f = p - i, w = f*f*f*(f*(f*6.-15.)+10.); return 1.42 * mix(mix(dot(dirAt(i, per, s), f), dot(dirAt(i + vec2(1, 0), per, s), f - vec2(1, 0)), w.x), mix(dot(dirAt(i + vec2(0, 1), per, s), f - vec2(0, 1)), dot(dirAt(i + 1., per, s), f - 1.), w.x), w.y); }
float soft(vec2 p, vec2 per, float s, int n){ float a = .5, v = 0., t = 0.; for (int i = 0; i < n * uK; i++) { v += a * gn(p * per, per, s + float(i)); t += a; per *= vec2(2.); a *= .55; } return .5 + .8 * v / t; }
float ridge(vec2 p, vec2 per, float s, int n, float fall){ float a = .5, v = 0., t = 0., k = 1.; for (int i = 0; i < n * uK; i++) { float r = 1. - abs(gn(p * per, per, s + float(i))); r *= r; v += a * r * k; k = clamp(r * 1.5, .15, 1.); t += a; per *= vec2(i % 2 == 0 ? 1. : 2., 2.); a *= fall; } return v / t; }
void main(){
  vec2 u = gl_FragCoord.xy / uRes; vec2 w = vec2(soft(u, vec2(2, 3), 1., 4), soft(u, vec2(2, 3), 7., 4)) - .5, q = u + w * vec2(.12, .060), q2 = u + w * vec2(.22, .13);
  o = vec4(ridge(q, vec2(2, 7), 20., 7, .74), soft(q2, vec2(3, 5), 40., 6), ridge(q + .3, vec2(4, 30), 60., 5, .80), ridge(q2, vec2(2, 5), 80., 7, .62));
}`;

/* ---------------------------------------------------------------- the picture */
const HOLE = (lo) => `
uniform vec3 uEye, uLens; uniform mat3 uView; uniform vec2 uRes, uOff[2]; uniform float uFlow, uLoop, uSpin, uShift, uDim, uGlow, uSkyI, uTurn; uniform int uK; uniform sampler2D uGrain, uHeat; uniform samplerCube uSky; ${GLSL.hash}
const float PI = 3.14159265, TAU = 6.2831853, RI = 2.3, RO = 14., H = .058, M = 3.;
vec3 heat(float t){ return textureLod(uHeat, vec2(log(clamp(t, 810., 30000.) / 800.) / log(40.), .5), 0.).rgb; }

/* the gas along one step of the light's path: how much there is, how hot its strands run, how much of it is dust.
   go = how far the step moves round the hole, outwards (in e-folds) and up. the grain is averaged along the whole step */
vec3 gas(float r, float a, float z, float w, vec3 go){
  float l = log(r), om = uSpin * pow(3. / r, 1.5), ws = 0.; vec4 A = vec4(0.), B = vec4(0.);
  for (int k = 0; k < 2 * uK; k++) {
    float q = fract(uFlow + .5 * float(k)), age = q * uLoop, m = 1. - abs(2. * q - 1.), sh = 1.5 * om * age * M / TAU + 2.4;
    vec2 c = vec2((a - om * age) * M / TAU + l * 2.4, l * .95) + uOff[k] + z * vec2(.020, .016), st = vec2(go.x * M / TAU + sh * go.y, .95 * go.y) + go.z * vec2(.020, .016), g1 = w * vec2(sh, .95), g2 = vec2(w * M / TAU, 0.); const vec2 F = vec2(3., 5.);
    float xx = st.x * st.x + g1.x * g1.x + g2.x * g2.x, xy = st.x * st.y + g1.x * g1.y, yy = st.y * st.y + g1.y * g1.y, mid = .5 * (xx + yy), dif = sqrt(.25 * (xx - yy) * (xx - yy) + xy * xy); vec2 ax = normalize(abs(xy) > 1e-14 ? vec2(mid + dif - yy, xy) : xx > yy ? vec2(1., 0.) : vec2(0., 1.));
    g1 = ax * sqrt(mid + dif); g2 = vec2(-ax.y, ax.x) * sqrt(max(mid - dif, 0.));
    A += m * (textureGrad(uGrain, c, g1, g2) - .5); B += m * (textureGrad(uGrain, c * F + .31, g1 * F, g2 * F) - .5); ws += m * m;
  }
  A = A / sqrt(ws) + .5; B = B / sqrt(ws) + .5;
  float rim = smoothstep(RI, 3.2, r) * (1. - smoothstep(4.5, RO, r)), strand = A.r * .62 + B.r * .38, mass = A.g * .62 + strand * .42, body = rim * (.03 + 2.7 * pow(smoothstep(.34, .92, mass), 1.7)), fire = smoothstep(.22, .92, strand + (B.b - .4) * .22);
  return vec3(body, .16 + 1.9 * fire * fire + 2.6 * pow(fire, 6.), rim * smoothstep(.46, .78, A.a * .66 + B.a * .40) * smoothstep(3.2, 7., r));
}

/* stars are points: whatever the lens does to the sky between them, each one stays a small round light, only brighter where the lens gathers */
vec3 stars(vec3 d, vec3 dx, vec3 dy, float gain, float N, float fill, float seed){
  vec3 a = abs(d), sum = vec3(0.); float f; vec2 p; if (a.x >= max(a.y, a.z)) { f = d.x > 0. ? 0. : 1.; p = d.yz / a.x; } else if (a.y >= a.z) { f = d.y > 0. ? 2. : 3.; p = d.zx / a.y; } else { f = d.z > 0. ? 4. : 5.; p = d.xy / a.z; }
  float foot = max(length(dx), length(dy)) * N * .64; if (foot > .8) return sum;
  vec2 g = (atan(p) * (2. / PI) + .5) * N, b = floor(g - .5); float aa = dot(dx, dx), bb = dot(dx, dy), cc = dot(dy, dy), det = max(aa * cc - bb * bb, 1e-16);
  for (int j = 0; j < 4 * uK; j++) {
    vec2 c = b + vec2(j & 1, j >> 1); if (c.x < 0. || c.y < 0. || c.x >= N || c.y >= N) continue; vec3 h = hash33(vec3(c, f * 19. + seed)), k = hash33(vec3(c.yx + 7., f * 23. + seed)); if (k.x > fill) continue;
    vec2 q = tan(((c + .12 + .76 * h.xy) / N - .5) * (PI / 2.)); float sg = mod(f, 2.) < .5 ? 1. : -1.; vec3 s = normalize(f < 1.5 ? vec3(sg, q) : f < 3.5 ? vec3(q.y, sg, q.x) : vec3(q, sg)), e = s - d;
    vec2 v = vec2(dot(e, dx), dot(e, dy)), P = vec2(cc * v.x - bb * v.y, aa * v.y - bb * v.x) / det; float flux = min(.030 / (h.z * h.z * h.z + .0045), 7.), size = .50 + .10 * log(1. + flux);
    sum += flux * exp(-dot(P, P) / (2. * size * size)) * heat(mix(3200., 15000., k.y * k.y) * uShift);
  }
  return sum * gain * smoothstep(.8, .35, foot);
}

void main(){
  vec2 uv = (gl_FragCoord.xy * 2. - uRes) / uRes.y * uLens.x + uLens.yz; vec3 rd = normalize(uView * vec3(uv, 1.)); float px = 2. * uLens.x / uRes.y / (1. + dot(uv, uv));
  /* every photon stays in one plane: e1 points from the hole to us, e2 the way the light runs round it */
  float rc = length(uEye), u = 1. / rc; vec3 e1 = uEye * u; float c = dot(rd, e1); vec3 e2 = rd - e1 * c; float s = max(length(e2), 1e-5); e2 /= s; float v = -u * sqrt(1. - u) * c / s, spin = uTurn * s * rc / sqrt(1. - u) * cross(e1, e2).y, b = s * rc / sqrt(1. - u), near = (b - 2.6165) / max(px * rc * abs(c) / sqrt(1. - u), 1e-5); bool rim = rc < 1.5 ? c > 0. : c < 0.;
  /* the disc is a wedge around the plane y = 0, so where this orbit enters and leaves it are two known angles */
  float tilt = length(vec2(e1.y, e2.y)), de = asin(min(H / max(tilt, 1e-4), 1.)), at = mod(atan(-e1.y, e2.y), PI) - PI; if (at + de <= 0.) at += PI; if (tilt < H) { at = 0.; de = 1e3; }
  float f = 0., clear = 1., far = 0., order = 0.; vec3 col = vec3(0.); bool away = false;
  for (int i = 0; i < ${lo ? 44 : 84} * uK; i++) {
    bool in_ = f >= at - de - 1e-5; float q = u / sqrt(u * u + v * v), r0 = 1. / u, h = in_ ? min(at + de - f, clamp(2. * de / ${lo ? '5.' : '7.'}, .004, .24)) : min(at - de - f, ${lo ? '.34' : '.24'}); if (in_ && (r0 < RO * 1.08 || v > 0.)) h = min(h, (r0 < RO * 1.08 ? ${lo ? '.24' : '.16'} : .3) * q); h = max(h, 2e-6);
    /* one step along the orbit */
    float k1 = u * (1.5 * u - 1.), a2 = u + .5 * h * (v + .25 * h * k1), k2 = a2 * (1.5 * a2 - 1.), a3 = u + h * (v + .5 * h * k2), k3 = a3 * (1.5 * a3 - 1.), u1 = u + h * (v + h * (k1 + 2. * k2) / 6.), v1 = v + h * (k1 + 4. * k2 + k3) / 6.;
    if (u1 <= 0.) { float t = (-v - sqrt(max(v * v - 2. * k1 * u, 0.))) / (abs(k1) > 1e-7 ? k1 : 1e-7); f += t > 0. && t < h * 1.5 ? t : h * u / (u - u1); away = true; break; }
    if (u1 > .985 || (u1 > .66667 && v1 > 0.)) break;
    if (in_ && clear > .008 && order < 1.5) {
      float r = 2. / (u + u1); far += h / q * r0;
      if (r > RI && r < RO) {
        vec3 p0 = e1 * cos(f) + e2 * sin(f), p1 = e1 * cos(f + h) + e2 * sin(f + h), p = normalize(p0 + p1); float z = p.y / H, zz = z * mix(1.9, 1., smoothstep(3., 9., r)), slab = exp(-4.2 * zz * zz);
        vec3 g = gas(r, atan(p.z, p.x), z, px * max(far, .02) / r * (order < .5 ? 1. : 3.), vec3((p0.x * p1.z - p0.z * p1.x) / max(p.x * p.x + p.z * p.z, 1e-4), log(u / u1), (p1.y - p0.y) / H));
        float len = h / q / H, tau = (g.x * 1.25 + g.z * 1.5) * slab * len, dop = sqrt(1. - 1.5 / r) / (1. + sqrt(.5 / (r * r * r)) * spin) * uShift, dirt = g.z / (g.z + g.x + .05), w = 1. - exp(-tau);
        col += clear * w * uGlow * g.y * (1. - .90 * dirt) * pow(3. / r, 1.9) * pow(dop, 3.) * heat(4500. * pow(3. / r, .56) * dop); clear *= 1. - w;
      }
    } else far += h / q * r0;
    u = u1; v = v1; f += h; if (f >= at + de - 1e-5) { at += PI; order += 1.; }
  }
  /* light that went round more than once lands in a ring thinner than a pixel. its share of the pixel is worked out, not sampled */
  if (rim) { float dop = sqrt(1. - 1.5 / 3.6) / (1. + .1035 * spin) * uShift; col += clear * uGlow * 2.3 * exp(-near * near * .34) * min(1., .03 / max(px * rc, 1e-5)) * pow(dop, 3.) * heat(4900. * dop); }
  vec3 d = e1 * cos(f) + e2 * sin(f), dx = dFdx(d), dy = dFdy(d); float lx = length(dx), ly = length(dy); dx *= min(1., .2 / max(lx, 1e-6)); dy *= min(1., .2 / max(ly, 1e-6));
  if (away) {
    float gather = min(px * px / max(length(cross(dx, dy)), 1e-9), 9.); vec3 sky = textureGrad(uSky, d, dx, dy).rgb; float thick = .5 + 3.5 * dot(sky, vec3(.3, .5, .2));
    sky = sky * uSkyI + stars(d, dx, dy, gather, 30., .34, 3.) * 2.2 + stars(d, dx, dy, gather, 84., .46, 41.) * .75 * thick${lo ? '' : ' + stars(d, dx, dy, gather, 210., .55, 87.) * .26 * thick'};
    col += clear * sky * pow(uShift, 1.6) * mix(vec3(1.), vec3(.72, .92, 1.35), clamp((uShift - 1.) * .5, 0., 1.));
  }
  o = vec4(min(col * uDim, vec3(120.)), 1.);
}`;

/* ---------------------------------------------------------------- the lens */
const DOWN = `uniform sampler2D uA; uniform vec2 uPx; void main(){ vec2 c = gl_FragCoord.xy * 2. * uPx; vec4 s = textureLod(uA, c, 0.) * 4.; s += textureLod(uA, c + uPx * vec2(1.5, 1.5), 0.) + textureLod(uA, c + uPx * vec2(-1.5, 1.5), 0.) + textureLod(uA, c + uPx * vec2(1.5, -1.5), 0.) + textureLod(uA, c - uPx * 1.5, 0.); o = s / 8.; }`;
const UP = `uniform sampler2D uA, uB; uniform vec2 uPx, uRes; uniform float uK; void main(){ vec2 c = gl_FragCoord.xy / uRes; vec3 s = vec3(0.); for (int i = 0; i < 9; i++) { vec2 g = vec2(i % 3, i / 3) - 1.; s += textureLod(uB, c + g * uPx, 0.).rgb * (2. - abs(g.x)) * (2. - abs(g.y)); } o = vec4(mix(textureLod(uA, c, 0.).rgb, s / 16., uK), 1.); }`;
const GRADE = `
uniform sampler2D uA, uB; uniform vec2 uRes; uniform float uBloom; uniform vec4 uZone[4];
vec3 film(vec3 c){ c = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777) * c; c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081); return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c, 0., 1.); }
void main(){
  vec2 u = gl_FragCoord.xy / uRes; vec3 c = mix(textureLod(uA, u, 0.).rgb, textureLod(uB, u, 0.).rgb, uBloom); vec2 v = u - .5; c *= 1. - .55 * dot(v, v);
  float hold = 0.; for (int i = 0; i < 4; i++) { vec2 d = max(abs(u - uZone[i].xy) - uZone[i].zw, 0.) * vec2(uRes.x / uRes.y, 1.); float q = max(1. - length(d) / .46, 0.); hold = max(hold, q * q * (3. - 2. * q) * step(.001, uZone[i].z)); }
  if (hold > 0.) { float l = dot(c, vec3(.25, .6, .15)), h = exp(mix(4., -2.1, hold)); c *= mix(1., .30, hold) * h / (h + l); }
  c = film(c * 1.5); c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); o = vec4(c, dot(c, vec3(.299, .587, .114)));
}`;
const EDGES = `
uniform sampler2D uA; uniform vec2 uRes; uniform float uT; ${GLSL.hash}
void main(){
  vec2 p = 1. / uRes, u = gl_FragCoord.xy * p; vec4 m = textureLod(uA, u, 0.); float a = textureLod(uA, u + vec2(-p.x, -p.y), 0.).a, b = textureLod(uA, u + vec2(p.x, -p.y), 0.).a, c = textureLod(uA, u + vec2(-p.x, p.y), 0.).a, d = textureLod(uA, u + p, 0.).a;
  float lo = min(m.a, min(min(a, b), min(c, d))), hi = max(m.a, max(max(a, b), max(c, d))); vec3 r = m.rgb;
  if (hi - lo > max(.05, hi * .16)) { vec2 g = vec2(-((a + b) - (c + d)), (a + c) - (b + d)); float q = 1. / (min(abs(g.x), abs(g.y)) + max((a + b + c + d) * .03125, .0078)); g = clamp(g * q, -8., 8.) * p;
    vec3 x = .5 * (textureLod(uA, u - g / 6., 0.).rgb + textureLod(uA, u + g / 6., 0.).rgb), y = x * .5 + .25 * (textureLod(uA, u - g * .5, 0.).rgb + textureLod(uA, u + g * .5, 0.).rgb); float l = dot(y, vec3(.299, .587, .114)); r = l < lo || l > hi ? x : y; }
  o = vec4(r + (hash12(gl_FragCoord.xy + fract(uT) * 61.) - .5) / 220., 1.);
}`;

/* ---------------------------------------------------------------- compile everything side by side, without freezing the page */
async function brew(gl, list) {
  const par = gl.getExtension('KHR_parallel_shader_compile'), make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }, v = make(gl.VERTEX_SHADER, VERT), out = {};
  const jobs = Object.entries(list).map(([name, fs]) => { const p = gl.createProgram(); gl.attachShader(p, v); gl.attachShader(p, make(gl.FRAGMENT_SHADER, HEAD + fs)); gl.linkProgram(p); return [name, fs, p]; });
  if (par && !CAP) for (const [, , p] of jobs) while (!gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 20));
  const samplers = [gl.SAMPLER_2D, gl.SAMPLER_3D, gl.SAMPLER_CUBE, gl.INT_SAMPLER_2D];
  for (const [name, fs, p] of jobs) {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { out[name] = new Program(gl, fs); continue; }
    const u = {}; let unit = 0; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = { loc: gl.getUniformLocation(p, a.name), type: a.type, size: a.size, unit: samplers.includes(a.type) ? unit++ : -1 }; }
    out[name] = Object.assign(Object.create(Program.prototype), { gl, p, u });
  }
  return out;
}

/* the colour of hot things, 800 to 32,000 kelvin: Planck's law seen through the standard eye (Wyman's fit of CIE 1931) */
function glow(n = 256) {
  const lobe = (x, m, a, b) => Math.exp(-0.5 * ((x - m) / (x < m ? a : b)) ** 2), out = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const T = 800 * 40 ** (i / (n - 1)); let X = 0, Y = 0, Z = 0;
    for (let l = 380; l <= 780; l += 5) { const B = 1 / (l / 560) ** 5 / (Math.exp(1.4388e7 / (l * T)) - 1); X += B * (1.056 * lobe(l, 599.8, 37.9, 31) + 0.362 * lobe(l, 442, 16, 26.7) - 0.065 * lobe(l, 501.1, 20.4, 26.2)); Y += B * (0.821 * lobe(l, 568.8, 46.9, 40.5) + 0.286 * lobe(l, 530.9, 16.3, 31.1)); Z += B * (1.217 * lobe(l, 437, 11.8, 36) + 0.681 * lobe(l, 459, 26, 13.8)); }
    X /= Y; Z /= Y; out.set([Math.max(0, 3.2406 * X - 1.5372 - 0.4986 * Z), Math.max(0, -0.9689 * X + 1.8758 + 0.0415 * Z), Math.max(0, 0.0557 * X - 0.204 + 1.057 * Z), 1], i * 4);
  }
  return out;
}

start(async () => {
  window.__ready = false; const { ui, sound, hint } = room(); if (matchMedia('(pointer: coarse)').matches) hint('Drag to orbit. Pinch to fall in.');
  const stage = new Stage({ dpr: 2, budget: 3.4, min: 0.45 }), gl = context(stage.canvas), P = stage.pointer;
  const chip = String(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)), lo = params.get('q') === 'low' || (params.get('q') !== 'high' && !CAP && /intel|mali|adreno|powervr|swiftshader|llvmpipe/i.test(chip));
  stage.canvas.setAttribute('role', 'img'); stage.canvas.setAttribute('aria-label', 'A black hole with a bright disc of gas around it. Drag to orbit, scroll to fall in.'); stage.canvas.style.cursor = 'grab';
  if (!CAP) Object.assign(stage.canvas.style, { opacity: 0, transition: 'opacity 1.4s' });
  const pr = await brew(gl, { heaven: HEAVEN, grain: GRAIN, hole: HOLE(lo), down: DOWN, up: UP, grade: GRADE, edges: EDGES });

  /* ------ made once */
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic'), N = lo ? 512 : 1024, sky = gl.createTexture(), fb = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, sky); gl.texStorage2D(gl.TEXTURE_CUBE_MAP, Math.log2(N) + 1, gl.RGBA16F, N, N); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  for (let i = 0; i < 6; i++) { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, sky, 0); pass(gl, pr.heaven, { uRes: [N, N], uFace: i, uK: 1 }, { fb, w: N, h: N }); }
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, sky); gl.generateMipmap(gl.TEXTURE_CUBE_MAP); if (aniso) gl.texParameterf(gl.TEXTURE_CUBE_MAP, aniso.TEXTURE_MAX_ANISOTROPY_EXT, lo ? 2 : 8);
  const grain = target(gl, 1024, 1024, { format: 'rgba8', wrap: gl.REPEAT, mip: true }); pass(gl, pr.grain, { uRes: [1024, 1024], uK: 1 }, grain); gl.bindTexture(gl.TEXTURE_2D, grain.tex); gl.generateMipmap(gl.TEXTURE_2D); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, lo ? 2 : 6);
  const heat = texture(gl, null, { w: 256, h: 1, format: 'rgba32f', data: glow() });

  /* ------ what depends on the window */
  let T = null, wide = 1.6; const zones = new Float32Array(16), clean = document.documentElement.classList.contains('clean');
  const measure = () => { zones.fill(0); if (clean) return; [document.querySelector('.label'), document.querySelector('.next'), ui, document.querySelector('.top')].forEach((n, i) => { const b = n.getBoundingClientRect(); zones.set([(b.left + b.right) / 2 / stage.w, 1 - (b.top + b.bottom) / 2 / stage.h, b.width / 2 / stage.w, b.height / 2 / stage.h], i * 4); }); };
  let dirty = true; stage.onResize(() => { dirty = true; wide = stage.w / stage.h; });
  const build = () => {
    if (!dirty) return; dirty = false; if (T) for (const t of [T.hdr, T.ldr, ...T.down, ...T.up]) t.free();
    const cw = stage.canvas.width, ch = stage.canvas.height, ss = CAP ? 1.5 : !lo && stage.pr < 1.4 && stage.scale > 0.95 ? 1.25 : 1, w = Math.round(cw * ss), h = Math.round(ch * ss); T = { w, h, cw, ch, hdr: target(gl, w, h), ldr: target(gl, cw, ch, { format: 'rgba8' }), down: [], up: [] };
    let a = w, b = h; for (let i = 0; i < 7; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); T.down.push(target(gl, a, b)); if (i < 6) T.up.push(target(gl, a, b)); } measure();
  };

  /* ------ controls */
  const read = el('p', { className: 'fall-read' }), num = el('b', {}, ''), go = el('button', { type: 'button', className: 'chip fall-go' }, 'Fall in');
  read.append('One hour here is ', num, ' back home.'); ui.className = 'dock fall-dock'; ui.append(read, go);

  /* ------ the way round, and the way in: trip runs 0 far away, 1 at the edge, 2 far away on the other side */
  let az = 1.55, lat = 0.17, vaz = 0, vlat = 0, trip = 0, vtrip = 0, falling = 0, px = 0, py = 0, touched = false, clock = 0, cycle = 0;
  go.addEventListener('click', () => { touched = true; falling = falling ? 0 : trip > 0.05 && trip < 1 ? -1 : 1; });
  const pinch = new Map(); let span = 0; const spread = () => { const [a, b] = [...pinch.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  stage.canvas.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') return; pinch.set(e.pointerId, [e.clientX, e.clientY]); if (pinch.size === 2) span = spread(); });
  addEventListener('pointermove', (e) => { if (!pinch.has(e.pointerId)) return; pinch.set(e.pointerId, [e.clientX, e.clientY]); if (pinch.size === 2) { const s = spread(); vtrip += Math.log(s / span) * 1.6; falling = 0; touched = true; span = s; } });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => pinch.delete(e.pointerId));
  stage.canvas.tabIndex = 0; stage.canvas.addEventListener('keydown', (e) => { const k = { ArrowLeft: [-1, 0, 0], ArrowRight: [1, 0, 0], ArrowUp: [0, 1, 0], ArrowDown: [0, -1, 0], '+': [0, 0, 1], '=': [0, 0, 1], '-': [0, 0, -1] }[e.key]; if (!k) return; e.preventDefault(); touched = true; vaz += k[0] * 0.5; vlat += k[1] * 0.35; vtrip += k[2] * 0.22; falling = 0; });
  stage.auto = () => ({ x: stage.w * 0.5, y: stage.h * 0.5, down: false });

  /* the drone is one low chord, slowed by the same factor as a clock at your height */
  let drone = null; const hum = (slow, near, move) => {
    if (!sound.on) return; const c = sound.ctx; if (!drone) { const out = c.createGain(), lp = c.createBiquadFilter(), wet = c.createGain(); out.gain.value = 0; lp.type = 'lowpass'; lp.Q.value = 0.8; wet.gain.value = 0.5; lp.connect(out); out.connect(sound.master); out.connect(wet).connect(sound.reverb); drone = { out, lp, osc: [[55, 'sawtooth', 0.30], [55.31, 'sawtooth', 0.30], [82.6, 'triangle', 0.34], [27.5, 'sine', 0.75], [110.2, 'triangle', 0.13]].map(([f, type, g]) => { const o = c.createOscillator(), v = c.createGain(); o.type = type; o.frequency.value = f; v.gain.value = g; o.connect(v).connect(lp); o.start(); return { o, f }; }) }; }
    const at = c.currentTime; for (const { o, f } of drone.osc) o.frequency.setTargetAtTime(f * slow, at, 0.08); drone.lp.frequency.setTargetAtTime(150 + 420 * near + 500 * move, at, 0.12); drone.out.gain.setTargetAtTime(0.16 + 0.10 * near, at, 0.3);
  };
  const hours = (f) => (f < 1.995 ? `${(f * 60).toFixed(1)} minutes` : f < 47.5 ? `${f.toFixed(1)} hours` : f < 1440 ? `${Math.round(f / 24)} days` : `${Math.round(f / 730)} months`);
  let said = '', word = '';

  const frame = (dt, t) => {
    build(); if (stage.frame % 40 === 2) measure();
    const slow = calm() ? 0.25 : 1, tall = clamp((1.25 - wide) / 0.7), film = CAP && P.auto; clock += dt * slow;
    if (P.pressed && !P.auto) { touched = true; vaz = vlat = 0; stage.canvas.style.cursor = 'grabbing'; } if (P.released) stage.canvas.style.cursor = 'grab';
    if (P.down && !P.auto && pinch.size < 2) { const s = 2.6 / Math.min(stage.w, stage.h * 1.2); vaz = lerp(vaz, -P.dx * s / dt, 0.45); vlat = lerp(vlat, P.dy * s * 0.8 / dt, 0.45); }
    else { const k = Math.exp(-dt * 1.9); vaz *= k; vlat *= k; }
    az += vaz * dt; lat += vlat * dt; if (Math.abs(lat) > 1.36) { lat = damp(lat, 1.36 * Math.sign(lat), 14, dt); vlat *= 0.8; }
    if (P.wheel) { touched = true; falling = 0; vtrip += clamp(P.wheel, -240, 240) * 0.0021; }
    if (falling) { const room1 = falling > 0 ? 2 - trip : trip; vtrip = damp(vtrip, falling * Math.min(calm() ? 0.09 : 0.165, room1 * 0.8 + 0.012), 1.6, dt); if (room1 < 0.004) { falling = 0; vtrip = 0; } } else vtrip *= Math.exp(-dt * 3.2);
    trip += vtrip * dt; if (trip < 0) { trip = damp(trip, 0, 9, dt); if (trip < -0.12) { trip = -0.12; vtrip = 0; } }
    if (trip >= 2) { trip -= 2; az += Math.PI; lat = -lat; falling = 0; vtrip *= 0.4; }
    if (P.auto && !film) { az += dt * 0.034 * slow; lat = damp(lat, 0.10 + 0.13 * Math.sin(t * 0.11 + 0.6), 0.25 * slow, dt); } else if (!film) az += dt * 0.014 * slow;
    px = damp(px, P.auto || P.down || P.type !== 'mouse' ? 0 : clamp(P.nx, -1, 1), 2.4, dt); py = damp(py, P.auto || P.down || P.type !== 'mouse' ? 0 : clamp(P.ny, -1, 1), 2.4, dt);

    let a = az + px * 0.05, b = lat - py * 0.04, k = Math.abs(1 - trip), other = trip > 1;
    if (film) { const w = (t - 1) / 6 * TAU; a = 1.72 + 0.34 * Math.sin(w); b = 0.080 + 0.155 * Math.cos(w - 1.9); k = 0.94 + 0.05 * Math.cos(w); }
    /* on the way in we climb above the disc, so it lies under us like a sea */
    const inside = smooth(0.92, 0.45, k); b = lerp(b, (b < 0 ? -1 : 1) * Math.max(Math.abs(b), 0.50), inside); if (other) { a += Math.PI; b = -b; }
    const FAR = lerp(17.5, 25, tall), r = 1 + (FAR - 1) * k ** 2.3, e = [Math.cos(b) * Math.cos(a), Math.sin(b), Math.cos(b) * Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)];
    const turn = Math.PI * smooth(0.62, 0.12, k), rho = lerp(0.20, 0.98, tall) * Math.cos(turn), cx = Math.cos(turn), sx = Math.sin(turn);
    const F0 = e.map((v) => -v), R0 = side.map((v) => -v), U0 = [R0[1] * F0[2] - R0[2] * F0[1], R0[2] * F0[0] - R0[0] * F0[2], R0[0] * F0[1] - R0[1] * F0[0]];
    const F = F0.map((v, i) => v * cx + U0[i] * sx), U1 = U0.map((v, i) => v * cx - F0[i] * sx), cr = Math.cos(rho), sr = Math.sin(rho), R = R0.map((v, i) => v * cr + U1[i] * sr), U = U1.map((v, i) => v * cr - R0[i] * sr);
    const shift = 1 / Math.sqrt(1 - 1 / r), loop = CAP ? 6 : 26, flow = clock / loop, n0 = Math.floor(flow), n1 = Math.floor(flow + 0.5), off = CAP ? [0.13, 0.42, 0.57, 0.08] : [mod(n0 * 0.618, 1), mod(n0 * 0.755, 1), mod(n1 * 0.618 + 0.37, 1), mod(n1 * 0.755 + 0.51, 1)];
    const dim = smooth(0.0015, 0.05, Math.abs(1 - trip)) / shift ** 2.2 * lerp(1.06, 0.62, smooth(0.80, 0.40, k) * smooth(0.02, 0.30, k));
    pass(gl, pr.hole, { uEye: e.map((v) => v * r), uView: [...R, ...U, ...F], uLens: [Math.tan((lerp(lerp(46, 58, tall), lerp(82, 92, tall), smooth(0.95, 0.35, k) * smooth(0.02, 0.22, k)) * Math.PI) / 360), 0, -0.04], uRes: [T.w, T.h], uK: 1, uFlow: mod(flow, 1), uLoop: loop, uOff: off, uSpin: 0.36, uTurn: 1, uShift: shift, uDim: dim, uGlow: 2.1, uSkyI: 0.95, uGrain: grain, uHeat: heat, uSky: { tex: sky, target: gl.TEXTURE_CUBE_MAP } }, T.hdr);

    let src = T.hdr; for (const d of T.down) { pass(gl, pr.down, { uA: src, uPx: [1 / src.w, 1 / src.h] }, d); src = d; }
    let up = T.down[6]; for (let i = 5; i >= 0; i--) { pass(gl, pr.up, { uA: T.down[i], uB: up, uPx: [1 / up.w, 1 / up.h], uRes: [T.up[i].w, T.up[i].h], uK: 0.60 }, T.up[i]); up = T.up[i]; }
    pass(gl, pr.grade, { uA: T.hdr, uB: T.up[0], uRes: [T.cw, T.ch], uBloom: 0.19, uZone: zones }, T.ldr);
    pass(gl, pr.edges, { uA: T.ldr, uRes: [T.cw, T.ch], uT: t });

    const s = hours(shift); if (s !== said && stage.frame % 4 === 0) num.textContent = said = s; const w = falling > 0 ? 'Stop' : falling < 0 ? 'Stop' : trip > 0.05 && trip < 1 ? 'Climb out' : 'Fall in'; if (w !== word) go.textContent = word = w;
    hum(Math.max(0.05, 1 / shift), smooth(1, 0, k), clamp(Math.abs(vtrip) * 3 + Math.abs(vaz) * 0.3));
  };
  window.__room = { ready: performance.now(), set: (o) => { if ('trip' in o) trip = o.trip; if ('az' in o) az = o.az; if ('lat' in o) lat = o.lat; P.user = true; P.idle = 0; }, get: () => ({ az, lat, trip, chip, lo, ss: T?.w / T?.cw }) };
  stage.run(frame); window.__ready = true; stage.canvas.style.opacity = 1;
});
