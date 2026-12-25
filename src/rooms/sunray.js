/*
 * SUNRAY: one day, as long as you like.
 * The sky is not painted. Sunlight is scattered through a model of the air (Rayleigh, Mie, ozone, plus the light
 * that scatters more than once, after Hillaire 2020), so noon, gold, ember and blue hour come out of the sum.
 * The sea is a Fourier transform of a wind spectrum, three sizes of wave at a time, and every pixel knows how
 * rough the water inside it is, which is what draws the glitter path. R and Y are stone. The A is glass.
 */
import { Stage, calm, CAP, params } from '../engine/stage.js';
import { room, start, el } from '../engine/frame.js';
import { context, Program, pass, texture, target, GLSL, HEAD, VERT } from '../engine/gl.js';
import { clamp, lerp, damp, smooth, rng, mod, toSRGB, TAU } from '../engine/math.js';
import { GLYPHS, layout } from '../glyphs.js';

const DEG = Math.PI / 180;

/* ---------------------------------------------------------------- where and when */
/* Rough places for the big time zones: enough to know when the sun sets. Nobody is asked for a location. */
const ZONES = { London: [51.5, 0], Dublin: [53, -6], Lisbon: [39, -9], Madrid: [40, -4], Paris: [49, 2], Brussels: [51, 4], Amsterdam: [52, 5], Berlin: [52, 13], Zurich: [47, 8.5], Vienna: [48, 16], Rome: [42, 12.5], Prague: [50, 14], Warsaw: [52, 21], Stockholm: [59, 18], Oslo: [60, 11], Copenhagen: [56, 12.5], Helsinki: [60, 25], Athens: [38, 24], Istanbul: [41, 29], Bucharest: [44, 26], Kyiv: [50, 30], Kiev: [50, 30], Moscow: [56, 38], Cairo: [30, 31], Lagos: [6.5, 3], Nairobi: [-1, 37], Johannesburg: [-26, 28], Casablanca: [34, -8], Jerusalem: [32, 35], Riyadh: [25, 47], Dubai: [25, 55], Tehran: [36, 51], Karachi: [25, 67], Kolkata: [23, 80], Calcutta: [23, 80], Dhaka: [24, 90], Bangkok: [14, 100], Jakarta: [-6, 107], Singapore: [1, 104], Manila: [15, 121], Hong_Kong: [22, 114], Shanghai: [31, 121], Taipei: [25, 121.5], Seoul: [37.5, 127], Tokyo: [36, 140], Sydney: [-34, 151], Melbourne: [-38, 145], Brisbane: [-27, 153], Perth: [-32, 116], Auckland: [-37, 175], Honolulu: [21, -158], Anchorage: [61, -150], Los_Angeles: [34, -118], Vancouver: [49, -123], Phoenix: [33.5, -112], Denver: [40, -105], Chicago: [42, -88], Mexico_City: [19.5, -99], Guatemala: [15, -90], Costa_Rica: [10, -84], Panama: [9, -79.5], Bogota: [5, -74], Lima: [-12, -77], Caracas: [10.5, -67], New_York: [41, -74], Toronto: [44, -79], Halifax: [45, -63.5], Puerto_Rico: [18, -66], Santo_Domingo: [18.5, -70], Havana: [23, -82], Sao_Paulo: [-23.5, -46.5], Buenos_Aires: [-34.5, -58.5], Santiago: [-33.5, -70.5], Montevideo: [-35, -56], La_Paz: [-16.5, -68] };
function sunTimes(date) {
  const offset = -date.getTimezoneOffset() / 60, year = date.getFullYear();
  let zone = ''; try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* old browser */ }
  const south = new Date(year, 0, 1).getTimezoneOffset() < new Date(year, 6, 1).getTimezoneOffset();
  const [lat, lon] = ZONES[zone.split('/').pop()] || [south ? -34 : 42, offset * 15];
  const n = Math.round((date - new Date(year, 0, 0)) / 864e5), b = TAU * (n - 81) / 364;
  const decl = 23.44 * Math.sin(b) * DEG, eot = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  const noon = 12 - (4 * (lon - 15 * offset) + eot) / 60, f = clamp(lat, -62, 62) * DEG;
  const half = Math.acos(clamp((Math.sin(-0.833 * DEG) - Math.sin(f) * Math.sin(decl)) / (Math.cos(f) * Math.cos(decl)), -0.93, 0.93)) / DEG / 15;
  return { rise: mod(noon - half, 24), set: mod(noon + half, 24), half, noon, top: 90 - Math.abs(f - decl) / DEG };
}

/* ---------------------------------------------------------------- shaders: the air */
const AIR = `
#define PI 3.14159265
const float RG = 6360., RT = 6460., HH = 1132.2544;
uniform float uHaze;
void air(float h, out vec3 sr, out float sm, out vec3 ext){
  sr = vec3(5.802, 13.558, 33.1) * 1e-3 * exp(-h / 8.); float m = exp(-h / 1.2) * uHaze; sm = 3.996e-3 * m;
  ext = sr + 4.44e-3 * m + vec3(.650, 1.881, .085) * 1.5e-3 * max(0., 1. - abs(h - 25.) / 15.);
}
float exitTop(float r, float mu){ return -r * mu + sqrt(max((RT - r) * (RT + r) + r * r * mu * mu, 0.)); }`;
const TRANS = `
uniform sampler2D uTr;
vec3 trans(float r, float mu){
  float rho = sqrt(max((r - RG) * (r + RG), 0.)), d = exitTop(r, mu), lo = RT - r, hi = rho + HH;
  return textureLod(uTr, (vec2(clamp((d - lo) / (hi - lo), 0., 1.), rho / HH) * vec2(255., 63.) + .5) / vec2(256., 64.), 0.).rgb;
}
vec3 beam(float r, float mu){ float mh = -sqrt(max((r - RG) * (r + RG), 0.)) / r; return trans(r, mu) * smoothstep(-.006, .006, mu - mh); }`;
const LUT_T = AIR + `
uniform vec2 uRes;
void main(){
  vec2 uv = (gl_FragCoord.xy - .5) / (uRes - 1.);
  float rho = HH * uv.y, r = sqrt(rho * rho + RG * RG), lo = RT - r, hi = rho + HH, d = lo + uv.x * (hi - lo);
  float mu = d < .001 ? 1. : clamp((HH * HH - rho * rho - d * d) / (2. * r * d), -1., 1.), dt = d / 48.; vec3 tau = vec3(0.);
  for (int i = 0; i < 48; i++) { float t = (float(i) + .5) * dt, h = sqrt(r * r + t * t + 2. * r * mu * t) - RG; vec3 a, e; float m; air(max(h, 0.), a, m, e); tau += e * dt; }
  o = vec4(exp(-tau), 1.);
}`;
/* light that has bounced around more than once, as a small table over height and sun angle */
const LUT_M = AIR + TRANS + `
void main(){
  vec2 uv = (gl_FragCoord.xy - .5) / 31.; float mus = uv.x * 2. - 1., r0 = RG + .02 + uv.y * uv.y * 99.; vec3 sun = vec3(sqrt(1. - mus * mus), mus, 0.), sum = vec3(0.), back = vec3(0.);
  for (int i = 0; i < 64; i++) {
    float a = (float(i % 8) + .5) / 8. * 2. * PI, c = 1. - (float(i / 8) + .5) / 4., s = sqrt(1. - c * c); vec3 d = vec3(cos(a) * s, c, sin(a) * s);
    float disc = r0 * r0 * c * c - (r0 - RG) * (r0 + RG), tm = exitTop(r0, c); bool ground = c < 0. && disc > 0.; if (ground) tm = -r0 * c - sqrt(disc);
    vec3 T = vec3(1.), L = vec3(0.), F = vec3(0.); float dt = tm / 20.;
    for (int k = 0; k < 20; k++) { vec3 p = vec3(0., r0, 0.) + d * (float(k) + .4) * dt; float r = length(p); vec3 sr, e; float m; air(max(r - RG, 0.), sr, m, e); vec3 S = sr + m, A = exp(-e * dt), w = (1. - A) / e; L += T * S * w * beam(r, dot(p, sun) / r) * .0795775; F += T * S * w; T *= A; }
    if (ground) { vec3 p = normalize(vec3(0., r0, 0.) + d * tm); float m = dot(p, sun); L += T * beam(RG + .01, m) * max(m, 0.) * .08 / PI; }
    sum += L; back += F;
  }
  sum /= 64.; back /= 64.; o = vec4(sum / (1. - back), 1.);
}`;
const SCATTER = AIR + TRANS + `
uniform sampler2D uMs; uniform vec3 uSun, uMoon, uMoonC;
vec3 many(float h, float mu){ return textureLod(uMs, (vec2(mu * .5 + .5, sqrt(clamp(h / 99., 0., 1.))) * 31. + .5) / 32., 0.).rgb; }
float phR(float c){ return .0596831 * (1. + c * c); }
float phM(float c, float g){ float q = 1. + g * g - 2. * g * c; return .1193662 * (1. - g * g) * (1. + c * c) / ((2. + g * g) * q * sqrt(q)); }
vec3 scatter(vec3 d, vec3 sun, vec3 moon, vec3 moonC){
  float r0 = RG + .06, tm = exitTop(r0, d.y), t0 = 0.; vec3 T = vec3(1.), L = vec3(0.);
  float c1 = dot(d, sun), c2 = dot(d, moon), r1 = phR(c1), m1 = mix(phM(c1, .8), phM(c1, .93), .12), r2 = phR(c2), m2 = phM(c2, .8);
  for (int i = 0; i < 34; i++) {
    float x = float(i + 1) / 34., t1 = tm * x * x, dt = t1 - t0, t = t0 + dt * .4; t0 = t1;
    vec3 p = vec3(0., r0, 0.) + d * t; float r = length(p), h = max(r - RG, 0.), sm; vec3 sr, e; air(h, sr, sm, e); p /= r;
    float u1 = dot(p, sun), u2 = dot(p, moon);
    vec3 S = beam(r, u1) * (sr * r1 + sm * m1) + many(h, u1) * (sr + sm);
    S += moonC * (beam(r, u2) * (sr * r2 + sm * m2) + many(h, u2) * (sr + sm));
    vec3 A = exp(-e * dt); L += T * S * (1. - A) / e; T *= A;
  }
  return L;
}`;
/* the whole dome, clear sky only: rows are packed towards the horizon, where everything happens */
const SKY = SCATTER + `
uniform vec2 uRes; uniform float uExp;
void main(){ vec2 uv = gl_FragCoord.xy / uRes; float az = (uv.x - .5) * 2. * PI, e = uv.y * uv.y * PI * .5; o = vec4(uExp * scatter(vec3(sin(az) * cos(e), sin(e), cos(az) * cos(e)), uSun, uMoon, uMoonC), 1.); }`;
/* one look at the whole day in advance: a row per sun height, a column per direction. Sets the exposure and colours the slider. */
const SURVEY = SCATTER + `
uniform vec2 uRes, uPath;
void main(){
  int k = int(gl_FragCoord.x), j = k / 4; float e = mix(-40., 30., (gl_FragCoord.y - .5) / (uRes.y - 1.)) * PI / 180.;
  float az = k == 0 ? uPath.x + .16 : k == 1 ? uPath.x : (float(k) - 2.) / 14. * 2. * PI + .2, el = k < 2 ? .12 : (k % 3 == 0 ? .05 : k % 3 == 1 ? .25 : .6);
  vec3 s = vec3(sin(uPath.x) * cos(e), sin(e), cos(uPath.x) * cos(e)), m = vec3(sin(uPath.y) * cos(-e), sin(-e), cos(uPath.y) * cos(-e));
  o = vec4(scatter(vec3(sin(az) * cos(el), sin(el), cos(az) * cos(el)), s, m, uMoonC), 1.);
}`;

/* ---------------------------------------------------------------- shaders: clouds and stars, half size */
const NOISE3 = `
uniform float uZ; ${GLSL.hash}
vec3 h3(vec3 p, float n, float s){ return hash33(mod(p, n) + s); }
float worley(vec3 p, float n, float s){ p *= n; vec3 i = floor(p), f = p - i; float d = 1.; for (int k = 0; k < 27; k++) { vec3 g = vec3(k % 3, (k / 3) % 3, k / 9) - 1., r = g + h3(i + g, n, s) - f; d = min(d, dot(r, r)); } return 1. - sqrt(d); }
float grad(vec3 p, float n, float s){ p *= n; vec3 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6. - 15.) + 10.); float r = 0.;
  for (int k = 0; k < 8; k++) { vec3 g = vec3(k & 1, (k >> 1) & 1, k >> 2), w = mix(1. - u, u, g); r += w.x * w.y * w.z * dot(normalize(h3(i + g, n, s) - .5), f - g); } return r; }
void main(){
  vec3 p = vec3(gl_FragCoord.xy / 64., uZ);
  float a = .5 + .5 * (grad(p, 4., 1.) + .5 * grad(p, 8., 2.) + .25 * grad(p, 16., 3.)) * 1.15, w = worley(p, 4., 5.) * .6 + worley(p, 8., 6.) * .28 + worley(p, 16., 7.) * .12;
  float pw = clamp((a - (w - 1.) * -.62 + .02) * 1.25, 0., 1.);
  o = vec4(pw, worley(p, 8., 9.) * .6 + worley(p, 16., 10.) * .4, .5 + .5 * (grad(p, 5., 11.) + .5 * grad(p, 10., 12.) + .3 * grad(p, 20., 13.)), 1.);
}`;
const CLOUDS = `
uniform sampler2D uSky; uniform sampler3D uN3; uniform vec3 uKeyDir, uKeyE; uniform vec4 uWind; uniform float uExp, uStarI; uniform mat3 uStar;
vec3 dome(vec3 d){ return textureLod(uSky, vec2(atan(d.x, d.z) * .15915494 + .5, sqrt(clamp(asin(clamp(d.y, 0., 1.)) * .63661977, 0., 1.))), 0.).rgb; }
const float C0 = 3.4, C1 = 4.7;
float puff(vec3 p, float h, float lod){
  vec2 w = p.xz + uWind.xy; float big = textureLod(uN3, vec3(w * .011, .3), 0.).b;
  vec4 n = textureLod(uN3, vec3(w.x * .085, h * .22 + .1, w.y * .125), lod);
  float cover = mix(.24, .66, smoothstep(.36, .64, big)), prof = smoothstep(0., .3, h) * smoothstep(1., .4, h);
  float d = clamp((n.r * mix(.72, 1., prof) - (1. - cover)) / cover, 0., 1.) * prof;
  float f = textureLod(uN3, vec3(w.x, p.y, w.y) * .36, lod + .4).g * .62 + textureLod(uN3, vec3(w.y, p.y, w.x) * .97, lod + 1.).g * .38; return clamp(d * 1.12 - f * .62 * (1. - d), 0., 1.);
}
float hg(float c, float g){ float q = 1. + g * g - 2. * g * c; return .0795775 * (1. - g * g) / (q * sqrt(q)); }
/* returns light and how much of the sky behind still shows */
vec4 clouds(vec3 d, vec3 clear){
  float mu = max(d.y, .012), t0 = -RG * mu + sqrt(RG * RG * mu * mu + 2. * RG * C0), t1 = -RG * mu + sqrt(RG * RG * mu * mu + 2. * RG * C1), dt = (t1 - t0) / float(CSTEPS);
  float lod = clamp(log2(dt * .4 / .18), 0., 5.), c = dot(d, uKeyDir), ph = mix(hg(c, .78), hg(c, -.1), .45) + .02, T = 1.; vec3 L = vec3(0.);
  float rc = RG + 4., mc = (rc * rc - RG * RG + t0 * t0) / (2. * rc * t0);
  vec3 lit = uKeyE * beam(rc, dot(normalize(vec3(0., RG, 0.) + d * t0), uKeyDir)), amb = (dome(vec3(0., 1., 0.)) * 1.5 + dome(normalize(vec3(-uKeyDir.x, .5, -uKeyDir.z))) * .5 + dome(normalize(vec3(uKeyDir.x, .05, uKeyDir.z))) * .22) * .42;
  if (d.y > .004) for (int i = 0; i < CSTEPS; i++) {
    float t = t0 + (float(i) + .5) * dt; vec3 p = d * t; float h = (p.y + dot(p.xz, p.xz) / (2. * RG) - C0) / (C1 - C0), n = puff(p, h, lod); if (n < .004) continue;
    float s = 0.; for (int k = 0; k < CLIGHT; k++) { float l = (k == 0 ? .16 : k == 1 ? .5 : k == 2 ? 1.2 : 2.4) * CGROW; vec3 q = p + uKeyDir * l; float hq = h + uKeyDir.y * l / (C1 - C0) + dot(uKeyDir.xz, uKeyDir.xz) * l * l / (2. * RG * (C1 - C0)); if (hq > 0. && hq < 1.) s += puff(q, hq, lod + .6) * (k == 0 ? .26 : k == 1 ? .46 : .9) * CGROW; }
    float a = 1. - exp(-n * dt * 3.1), glow = exp(-s * 6.5) + .32 * exp(-s * 1.5) + .1 * exp(-s * .4);
    L += T * a * (lit * ph * glow * 2.6 + amb * mix(.5, 1.12, h)); T *= 1. - a; if (T < .02) break;
  }
  /* a veil of ice far above, the last thing the sun lets go of */
  { float hi = 9.5, t = -RG * mu + sqrt(RG * RG * mu * mu + 2. * RG * hi); vec2 w = d.xz * t + uWind.zw; vec3 q = vec3(w.x * .013 + w.y * .008, .7, w.y * .042 - w.x * .012);
    float n1 = textureLod(uN3, q + .02 * textureLod(uN3, q * 3.1, 1.).bgr, 0.).b, n2 = textureLod(uN3, q * vec3(4.7, 1., 3.1), 1.).b, a = smoothstep(.47, .86, n1 * .72 + n2 * .28) * .52 / (1. + .025 * t);
    vec3 li = uKeyE * beam(RG + hi, dot(normalize(vec3(0., RG, 0.) + d * t), uKeyDir)); L += T * a * (li * (hg(c, .7) + .045) * 1.1 + amb * .5); T *= 1. - a; }
  /* the air between here and the cloud */
  vec3 Tv = clamp(trans(RG + .06, mu) / max(trans(rc, mc), vec3(1e-5)), 0., 1.); float lumT = dot(Tv, vec3(.3, .5, .2)), all = dot(trans(RG + .06, mu), vec3(.3, .5, .2));
  vec3 fog = clear * clamp((1. - lumT) / max(1. - all, .02), 0., 1.);
  return vec4(L * Tv + fog * (1. - T), T);
}
vec3 milky(vec3 d){
  vec3 s = uStar * d; const vec3 pole = vec3(.42, .55, .722); float b = dot(s, pole), l = atan(dot(s, vec3(.795, -.607, 0.)), dot(s, cross(pole, vec3(.795, -.607, 0.))));
  vec3 q = s * .9; float n = textureLod(uN3, q, 0.).b, m = textureLod(uN3, q * 2.7 + .3, 0.).b, k = textureLod(uN3, q * 6.1 + .6, 0.).b;
  float band = exp(-b * b * 26.) * (.55 + .45 * cos(l - 1.1)), dust = smoothstep(.42, .62, n * .5 + m * .32 + k * .18) * exp(-pow((b + (n - .5) * .22) * 9., 2.));
  return (vec3(.62, .70, 1.) * band * (.35 + 1.1 * m * m + .4 * k) + vec3(1., .72, .5) * band * band * .35) * (1. - .85 * dust);
}`;
const skyDefs = (lo) => `precision highp sampler3D;\n#define CSTEPS ${lo ? 8 : 16}\n#define CLIGHT ${lo ? 2 : 4}\n#define CGROW ${lo ? '1.7' : '1.'}\n` + AIR + TRANS;
/* what you see through the window */
const VISTA = (lo) => skyDefs(lo) + CLOUDS + `
uniform vec2 uRes, uLens;
void main(){
  vec2 uv = (gl_FragCoord.xy * 2. - uRes) / uRes.y; vec3 d = normalize(vec3(uv.x * uLens.x, max((uv.y + uLens.y) * uLens.x, .0005), 1.)); vec3 s = dome(d);
  if ((uv.y + uLens.y) * uLens.x < -.02) { o = vec4(s, 1.); return; }
  vec4 c = clouds(d, s); if (uStarI > .001) s += milky(d) * uStarI * .045 * smoothstep(.02, .3, d.y); o = vec4(s * c.a + c.rgb, c.a);
}`;
/* the same sky all the way round, small, for everything that mirrors it */
const PANO = (lo) => skyDefs(true) + CLOUDS + `
uniform vec2 uRes;
void main(){ vec2 uv = gl_FragCoord.xy / uRes; float az = (uv.x - .5) * 2. * PI, e = uv.y * uv.y * PI * .5; vec3 d = vec3(sin(az) * cos(e), sin(e), cos(az) * cos(e)), s = dome(d); vec4 c = clouds(d, s); o = vec4(s * c.a + c.rgb, c.a); }`;

/* ---------------------------------------------------------------- shaders: the sea */
const WAVES = `
uniform sampler2D uH0; uniform float uT; uniform int uN; uniform vec3 uL;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy); int c = p.x / uN; ivec2 i = ivec2(p.x - c * uN, p.y); vec2 m = vec2(i.x < uN / 2 ? i.x : i.x - uN, i.y < uN / 2 ? i.y : i.y - uN);
  vec2 k = m * 6.2831853 / uL[c]; float l = length(k); if (l < 1e-6) { o = vec4(0.); return; }
  vec4 h = texelFetch(uH0, p, 0); float w = sqrt(9.81 * l * (1. + l * l / 136900.)) * uT, cs = cos(w), sn = sin(w);
  vec2 a = vec2(h.x * cs - h.y * sn, h.x * sn + h.y * cs) + vec2(h.z * cs + h.w * sn, h.w * cs - h.z * sn);
  o = vec4(a * (1. + k.x / l), vec2(a.y, -a.x) * k.y / l);
}`;
const FFT = `
uniform sampler2D uA; uniform int uN, uS, uV, uOff;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy); p.x += uOff; int c = p.x / uN; ivec2 i = ivec2(p.x - c * uN, p.y); int j = uV == 1 ? i.y : i.x, e = (j / uS) * (uS / 2) + j % (uS / 2), f = e + uN / 2;
  vec4 a = texelFetch(uA, uV == 1 ? ivec2(p.x, e) : ivec2(c * uN + e, p.y), 0), b = texelFetch(uA, uV == 1 ? ivec2(p.x, f) : ivec2(c * uN + f, p.y), 0);
  float w = 6.2831853 * float(j % uS) / float(uS), x = cos(w), y = sin(w); o = a + vec4(x * b.x - y * b.y, x * b.y + y * b.x, x * b.z - y * b.w, x * b.w + y * b.z);
}`;
/* sharpen the crests, then keep height, slope and slope squared: averaged over a pixel, the last two give the roughness */
const CREST = `
uniform sampler2D uD; uniform float uLen, uSize, uChop;
void main(){
  vec2 x = gl_FragCoord.xy / uSize, q = x; for (int i = 0; i < 4; i++) q = x - textureLod(uD, q, 0.).yz * uChop / uLen;
  float e = 1. / uSize, w = 2. * uLen * e; vec4 a = (textureLod(uD, q + vec2(e, 0.), 0.) - textureLod(uD, q - vec2(e, 0.), 0.)) / w, b = (textureLod(uD, q + vec2(0., e), 0.) - textureLod(uD, q - vec2(0., e), 0.)) / w;
  float xx = 1. + uChop * a.y, yy = 1. + uChop * b.z, xy = uChop * a.z, yx = uChop * b.y, det = max(xx * yy - xy * yx, .22);
  vec2 s = vec2(yy * a.x - xy * b.x, xx * b.x - yx * a.x) / det; s *= min(1., 1.1 / max(length(s), 1e-4)); o = vec4(textureLod(uD, q, 0.).x, s, dot(s, s));
}`;

/* ---------------------------------------------------------------- shaders: letters */
const GLYPH = `
uniform vec4 uSeg[96]; uniform vec3 uCount; uniform vec2 uRes;
float shape(vec2 p, int a, int b){
  float d = 1e9, s = 1.; for (int i = a; i < b; i++) { vec2 u = uSeg[i].xy, v = uSeg[i].zw, e = v - u, w = p - u; vec2 q = w - e * clamp(dot(w, e) / dot(e, e), 0., 1.); d = min(d, dot(q, q));
    bvec3 c = bvec3(p.y >= u.y, p.y < v.y, e.x * w.y > e.y * w.x); if (all(c) || all(not(c))) s = -s; } return s * sqrt(d);
}
void main(){ vec2 p = gl_FragCoord.xy / uRes * vec2(281., 140.) - 20.; ivec3 n = ivec3(uCount + .5); o = vec4(shape(p, 0, n.x), shape(p, n.x, n.y), shape(p, n.y, n.z), 1.); }`;

/* the moon's face: ten seas where they really are, craters, and the bright splash of Tycho */
const FACE = `
precision highp sampler3D; uniform sampler3D uN3; uniform vec2 uRes;
void main(){
  vec2 u = (gl_FragCoord.xy / uRes - .5) / .48; float r = length(u), z = sqrt(max(1. - r * r, 0.)); const vec3 M[10] = vec3[10](vec3(-.26, .50, .30), vec3(.24, .44, .19), vec3(.42, .14, .22), vec3(.74, .28, .10), vec3(.67, -.08, .15), vec3(.48, -.26, .10), vec3(-.20, -.34, .20), vec3(-.52, -.40, .12), vec3(-.62, .14, .30), vec3(.02, .16, .14));
  vec2 w = u + (vec2(textureLod(uN3, vec3(u * .55, .2), 0.).b, textureLod(uN3, vec3(u * .55, .7), 0.).b) - .5) * .42; float sea = 0.; for (int i = 0; i < 10; i++) sea = max(sea, smoothstep(1.25, .62, length((w - M[i].xy) * vec2(1. / max(z, .5), 1.) * .92) / M[i].z)); sea *= .85;
  vec2 t = u - vec2(-.10, -.70), tw = w - vec2(-.10, -.70); float craters = textureLod(uN3, vec3(u * .62, .8), 0.).g * (1. - .7 * sea) + .5 * exp(-dot(tw, tw) * 90.) + .12 * smoothstep(.5, 0., length(t));
  o = vec4((1. - .46 * sea) * (.8 + .34 * craters) * (.72 + .28 * sqrt(z)) * .7);
}`;

/* everything the passes below share. a pass only pays for what it calls */
const WORLD = (lo) => `
precision highp sampler3D;
#define BOUNCE ${lo ? 3 : 5}
#define PI 3.14159265
uniform sampler2D uVista, uPano, uGeo, uCol, uFace, uS0, uS1, uS2, uGlyph; uniform sampler3D uN3; uniform int uK; /* always 1: loops the compiler cannot count are loops it does not unroll, which turns 9 s of compiling into 1 */ uniform vec4 uZone[4];
uniform vec2 uRes, uLens, uPlace; uniform vec3 uEye, uKey, uKeyC, uSun, uSunC, uMoon, uMoonC, uL, uAmp, uAmb; uniform vec4 uDisc; uniform float uT, uExp, uNight, uStarI, uCalm; uniform mat3 uStar;
${GLSL.hash}
const float S = .36, DP = 16., BEV = .8, SINK = 3.;
float sat(float x){ return clamp(x, 0., 1.); }

/* ------ sky all round */
vec3 pano(vec3 d, float blur){ float v = sqrt(clamp(asin(clamp(d.y, 0., 1.)) * .63661977, 0., 1.)); return textureLod(uPano, vec2(atan(d.x, d.z) * .15915494 + .5, max(v, .02)), log2(max(blur * 128. * .32 / max(v, .16), 1.))).rgb; }
/* the sharp picture of the sky where the lens can see it, the small one everywhere else */
vec3 look(vec3 d){ vec2 c = vec2(d.x * uRes.y / uRes.x, d.y - uLens.y * uLens.x * d.z) / max(d.z, .05) / uLens.x * .5 + .5, e = smoothstep(.5, .46, abs(c - .5)); return mix(pano(d, .012), textureLod(uVista, c, 0.).rgb, e.x * e.y * step(.05, d.z)); }
vec3 disc(vec3 d, float soft){ float c = dot(d, uKey), r = uDisc.x * soft; return uKeyC * smoothstep(1. - r * r * .62, 1. - r * r * .38, c) * uDisc.z / (soft * soft); }

/* ------ the letters, in units of a hundredth of their height */
vec3 toWord(vec3 p){ return vec3((p.x - uPlace.x) / S + 120.5, p.y / S + SINK, (p.z - uPlace.y) / S); }
vec3 flat3(vec2 q){ vec2 c = clamp(q, vec2(-19.5), vec2(260.5, 119.5)); return textureLod(uGlyph, (c + 20.) / vec2(281., 140.), 0.).rgb + length(q - c); }
float slab(float d, float z){ vec2 w = vec2(d + BEV, abs(z) - DP + BEV); return min(max(w.x, w.y), 0.) + length(max(w, 0.)) - BEV; }
float towers(vec3 q){ vec3 g = flat3(q.xy); return slab(min(g.r, g.b), q.z); }
vec3 facing(vec3 q){ const vec2 e = vec2(.35, -.35); return normalize(e.xyy * towers(q + e.xyy) + e.yyx * towers(q + e.yyx) + e.yxy * towers(q + e.yxy) + e.xxx * towers(q + e.xxx)); }
vec2 crate(vec3 o, vec3 d, float m){ vec3 a = (vec3(-m, -12., -DP - m) - o) / d, b = (vec3(241. + m, 100. + m, DP + m) - o) / d, n = min(a, b), f = max(a, b); return vec2(max(max(n.x, n.y), max(n.z, 0.)), min(min(f.x, f.y), f.z)); }
bool walk(vec3 o, vec3 d, int steps, out float t){ vec2 b = crate(o, d, .5); t = b.x; if (b.x > b.y) return false; for (int i = 0; i < steps * uK; i++) { float h = towers(o + d * t); if (h < .03) return true; t += max(h, .05); if (t > b.y) return false; } return false; }
/* how much of the light gets past R and Y */
float shade(vec3 o, vec3 d, int steps, float k){ vec2 b = crate(o, d, 5.); if (b.x > b.y) return 1.; float t = max(b.x, .5), r = 1.; for (int i = 0; i < steps * uK; i++) { float h = towers(o + d * t); r = min(r, .5 + .5 * h / (k * t + .15)); if (r < 0. || t > b.y) break; t += clamp(abs(h), .6, 22.); } r = sat(r); return r * r * (3. - 2. * r); }

/* ------ the glass A: five planes, so the way in and the way out are exact */
vec2 prism(vec3 o, vec3 d, out vec3 n0, out vec3 n1){
  const vec3 N[5] = vec3[5](vec3(-.8799, .4751, 0.), vec3(.8799, .4751, 0.), vec3(0., 0., 1.), vec3(0., 0., -1.), vec3(0., -1., 0.)); float D[5] = float[5](-69.51, 164.54, DP, DP, 12.);
  float a = -1e9, b = 1e9; n0 = n1 = vec3(0.); for (int i = 0; i < 5 * uK; i++) { vec3 n = N[i]; float c = dot(d, n), h = D[i] - dot(o, n), t = h / (abs(c) < 1e-6 ? 1e-6 : c); if (c < 0.) { if (t > a) { a = t; n0 = n; } } else if (t < b) { b = t; n1 = n; } } return vec2(a, b);
}
/* the same block with its long edges cut off, the way glass is cut */
vec2 crystal(vec3 o, vec3 d, out vec3 n0, out vec3 n1, out float k0, out float gap){
  const float C = .70710678; const vec3 N[9] = vec3[9](vec3(-.8799, .4751, 0.), vec3(.8799, .4751, 0.), vec3(0., 0., 1.), vec3(0., 0., -1.), vec3(0., -1., 0.), vec3(-.8799 * C, .4751 * C, C), vec3(.8799 * C, .4751 * C, C), vec3(-.8799 * C, .4751 * C, -C), vec3(.8799 * C, .4751 * C, -C));
  const float W = 7.5; float D[9] = float[9](-69.51, 164.54, DP, DP, 12., (DP - 69.51 - W) * C, (DP + 164.54 - W) * C, (DP - 69.51 - W) * C, (DP + 164.54 - W) * C);
  float a = -1e9, b = 1e9, a2 = -1e9; n0 = n1 = vec3(0.); k0 = 0.; for (int i = 0; i < 9 * uK; i++) { vec3 n = N[i]; float c = dot(d, n), h = D[i] - dot(o, n), t = h / (abs(c) < 1e-6 ? 1e-6 : c); if (c < 0.) { if (t > a) { a2 = a; a = t; n0 = n; k0 = float(i); } else a2 = max(a2, t); } else if (t < b) { b = t; n1 = n; } } gap = min(a - a2, (b - a) * .35); return vec2(a, b);
}
float glint(vec3 v, vec2 slope, float s2){ vec3 h = normalize(v + uKey); vec2 z = -h.xz / max(h.y, .02) - slope; float hv = max(dot(h, v), 0.), f = .02 + .98 * pow(1. - hv, 5.); return f * exp(-.5 * dot(z, z) / s2) / (2. * PI * s2) / (4. * pow(max(h.y, .05), 4.) * (max(v.y, 0.) + .55 * sqrt(s2))); }
/* the sea without what stands in it, for whatever looks at it through something */
vec3 openSea(vec3 q, vec3 d, float px, float soft){
  float t = max(q.y - SINK, .3) * S / max(-d.y, .003), w = (t + 98.) * px; vec2 f = normalize(d.xz + 1e-5), x = vec2((q.x - 120.5) * S + uPlace.x, q.z * S + uPlace.y) + d.xz * min(t, 9e3), gx = vec2(f.y, -f.x) * w, gy = f * min(w / max(-d.y, .01), 60.);
  vec4 a = textureGrad(uS0, x / uL.x, gx / uL.x, gy / uL.x), b = textureGrad(uS1, x / uL.y, gx / uL.y, gy / uL.y), c = textureGrad(uS2, x / uL.z, gx / uL.z, gy / uL.z); vec2 m = a.yz * uAmp.x + b.yz * uAmp.y + c.yz * uAmp.z;
  float s2 = .5 * (max(a.w - dot(a.yz, a.yz), 0.) * uAmp.x * uAmp.x + max(b.w - dot(b.yz, b.yz), 0.) * uAmp.y * uAmp.y + max(c.w - dot(c.yz, c.yz), 0.) * uAmp.z * uAmp.z) + soft, sg = sqrt(s2), tv = 1. / max(-d.y, .01), k = s2 * tv / (1. + 1.25 * sg * tv);
  vec3 nv = normalize(vec3(-m.x - f.x * k, 1., -m.y - f.y * k)), r = reflect(d, nv); r.y = abs(r.y) + .004; float cv = max(dot(-d, nv), 0.), F = .02 + .98 * pow(1. - cv, 5. * exp(-2.69 * sg)) / (1. + 22.7 * pow(sg, 1.5));
  vec3 col = pano(normalize(r), .02 + 2.2 * sg) * F + uKeyC * glint(-d, m, s2) + (1. - F) * vec3(.0045, .021, .034) * (uAmb + uKeyC * (.25 + .75 * max(uKey.y, 0.)));
  return mix(col, pano(vec3(d.x, .012, d.z), .06), 1. - exp(-pow(t / 7200., 1.35)));
}
/* the world as seen by something shiny: sky above, a plain sea below */
vec3 world(vec3 p, vec3 d, float soft){
  if (d.y > 0.) return pano(d, .012 * soft) + disc(d, 1.6 * soft) * .5;
  vec3 r = normalize(vec3(d.x, abs(d.y) + .05, d.z)); float f = .02 + .98 * pow(1. - abs(d.y), 5.) * .72; return pano(r, .12) * f + uAmb * vec3(.010, .034, .042) + uKeyC * glint(-d, vec2(0.), .010) * .8;
}
vec3 glass(vec3 q, vec3 d, vec3 n, float rim, float px){
  float c = max(-dot(d, n), 0.), F = .04 + .96 * pow(1. - c, 5.), keep = 1., path = 0.; const vec3 IOR = vec3(1.45, 1.482, 1.514); vec3 p = q, a, e = n, r = refract(d, n, 1. / IOR.r), k = refract(d, n, 1. / IOR.g), b = refract(d, n, 1. / IOR.b); bool free = false;
  for (int i = 0; i < BOUNCE * uK; i++) { float id, t; vec2 h = crystal(p + k * .02, k, a, e, id, t); h.y = max(h.y, 0.); p += k * h.y; path += h.y; float z = dot(k, e); free = IOR.g * IOR.g * (1. - z * z) < 1.; if (free) break; r = reflect(r, e); k = reflect(k, e); b = reflect(b, e); keep *= .97; }
  vec3 col = vec3(0.), lost = exp(-path * vec3(.0042, .0016, .0021)) * keep;
  for (int w = 0; w < 3 * uK; w++) {
    vec3 v = w == 0 ? r : w == 1 ? k : b, u = free ? refract(v, -e, w == 0 ? IOR.r : w == 1 ? IOR.g : IOR.b) : v; if (dot(u, u) < .5) u = normalize(v - e * dot(v, e) + e * .01); float fo = free ? .04 + .96 * pow(1. - max(dot(u, e), 0.), 5.) : .2;
    vec3 got = (u.y < 0. ? min(openSea(p, u, px * 3., mix(.0012, .006, uNight)), vec3(mix(16., .55, uNight))) : look(u) + disc(u, 1.5) * .5) * (1. - fo); col += got * (w == 0 ? vec3(1., 0., 0.) : w == 1 ? vec3(0., 1., 0.) : vec3(0., 0., 1.));
  }
  vec3 m = reflect(d, n); return mix(col * lost, world(q, m, 1.), F) + rim * (world(q, normalize(m + vec3(0., .5, 0.)), 6.) * .45 + uKeyC * .05);
}
/* sunlight through the two cut edges comes out turned, each colour by its own angle, and the two fans cross.
   for a spot on the water: which part of the spectrum arrives from the left edge, and which from the right */
vec3 hue(float x){ x *= 3.2; return clamp(vec3(1.55 - abs(x - .35) * 1.35 + .35 * smoothstep(2.5, 3.2, x), 1.45 - abs(x - 1.45) * 1.2, 1.5 - abs(x - 2.6) * 1.15), 0., 1.); }
float into(vec3 q, vec3 l, float x, float s){ float an = .27 + .17 * x, c = cos(an), n = sin(an) * s; vec3 d = vec3(c * l.x - n * l.z, l.y, n * l.x + c * l.z), h = q + d * max(-q.z / max(d.z, .05), 0.); return 54. * (1. - h.y / 100.) - (133. - h.x) * s; }
vec3 rainbow(vec3 q, vec3 l){
  vec3 sum = vec3(0.); if (q.z > -DP * .5) return sum;
  for (int k = 0; k < 2 * uK; k++) { float s = k == 0 ? 1. : -1., a = into(q, l, 0., s); for (int i = 0; i < 3 * uK; i++) { float x = float(i) / 3., b = into(q, l, x + 1. / 3., s), w = b - a; w = abs(w) < 1e-3 ? 1e-3 : w; vec2 t = clamp(vec2(-a, 10. - a) / w, 0., 1.); sum += (hue(x + mix(t.x, t.y, .25) / 3.) + hue(x + mix(t.x, t.y, .75) / 3.)) * abs(t.y - t.x) / 6.; a = b; } }
  return sum * 3.;
}

/* ------ stone: arcades, floor over floor, with somebody home */
float arch(vec2 u){ return u.y < .72 ? max(abs(u.x) - 1.12, -u.y - 1.86) : length(u - vec2(0., .72)) - 1.12; }
vec3 stone(vec3 q, vec3 n, vec3 rd, float far){
  bool front = abs(n.z) > .6; float letter = step(120., q.x); vec2 m = (front ? vec2(q.x - letter * 141., q.y) : vec2(q.z + DP, q.y)) * S; vec3 v = front ? vec3(rd.x, rd.y, abs(rd.z)) : vec3(rd.z, rd.y, abs(rd.x)); float aa = far * S * .6 + .004;
  float grain = textureLod(uN3, vec3(m * .05, .2 + letter * .3), 0.).b, fine = textureLod(uN3, vec3(m * vec2(.22, .9), .6), 0.).b, stain = textureLod(uN3, vec3(m.x * .16, m.y * .014, .9), 0.).b;
  vec3 alb = vec3(.80, .745, .655) * (.80 + .40 * grain) * (.88 + .24 * fine) * mix(1., .76, smoothstep(.5, .72, stain) * smoothstep(38., 8., m.y));
  const vec2 C = vec2(4.5, 4.95); vec2 o0 = front ? vec2(.9, 1.75) : vec2(1.26, 1.75), g = (m - o0) / C, id = floor(g), u = (g - id - .5) * C, mid = ((id + .5) * C + o0) / S;
  float open = front ? min(flat3(vec2(mid.x + letter * 141., mid.y)).r, flat3(vec2(mid.x + letter * 141., mid.y)).b) : (abs(n.y) < .62 && mid.x > 5. && mid.x < 27. && mid.y > 8. && mid.y < 92. ? -9. : 9.); bool has = open < -5.4 && id.y >= 0.;
  /* a ledge under every floor, a joint round every block */
  float ly = (g.y - floor(g.y)) * C.y, ledge = smoothstep(.30 + aa, .30 - aa, ly), under = smoothstep(C.y - .34 - aa, C.y - .06, ly); alb *= mix(1., 1.13, ledge) * (1. - .34 * under);
  float row = m.y / .825, r = floor(row), jy = abs(fract(row) - .5), sh = hash11(r + 3.) * .8, jx = abs(fract(m.x / 1.9 + sh) - .5), joint = max(smoothstep(.5 - (.012 + aa) / .825, .5, jy), smoothstep(.5 - (.010 + aa) / 1.9, .5, jx)) * sat(1.25 - aa * 9.); alb *= (.93 + .14 * hash12(vec2(r, floor(m.x / 1.9 + sh)))) * (1. - .30 * joint);
  float wet = smoothstep(1.9, .5, m.y - SINK * S - .7 * grain); alb *= mix(vec3(1.), vec3(.26, .31, .26), wet);
  vec3 up = pano(normalize(vec3(n.x * .8, .5, n.z)), 1.0), E = up * (.80 + .20 * n.y) * 3.0 + uAmb * vec3(.10, .15, .17); float nl = max(dot(n, uKey), 0.); if (nl > 0.) E += uKeyC * nl * shade(q + n * 1.2, uKey, ${lo ? 10 : 18}, .02);
  float ao = .70 + .30 * smoothstep(0., 34., q.y); vec3 c = alb * E * .3183 * ao;
  float d = arch(u); if (has) {
    float who = hash12(id + letter * 31. + (front ? 0. : 7. + step(0., n.x) * 3.)), lamp = step(who, .46) * smoothstep(who * 1.5, who * 1.5 + .22, uNight * 1.02) * (.65 + .7 * hash11(who * 47.)); vec3 warm = mix(vec3(1., .46, .13), vec3(1., .66, .34), hash11(who * 91.));
    /* look into the opening: how deep before you meet the side of it */
    vec2 go = v.xy / max(v.z, .05) * 2.1; float a = 0., b = 1.; if (arch(u + go) < 0.) a = 1.; else for (int i = 0; i < 6 * uK; i++) { float k = .5 * (a + b); if (arch(u + go * k) < 0.) a = k; else b = k; }
    vec2 uh = u + go * a, sn = uh.y > .72 ? -normalize(uh - vec2(0., .72)) : uh.y < -1.84 ? vec2(0., 1.) : vec2(-sign(uh.x), 0.); vec3 nr = front ? vec3(sn, 0.) : vec3(0., sn.y, sn.x);
    vec3 side = alb * ao * pano(normalize(nr + (front ? vec3(0., .12, -.45) : vec3(n.x * .45, .12, 0.))), .8) * .92 * mix(.95, .30, a), in1 = a > .999 ? c * .085 + warm * lamp * (.45 + .95 * smoothstep(-1.9, 1.5, uh.y)) : side + warm * lamp * a * .75; c = mix(c, in1, smoothstep(aa, -aa, d));
  }
  float fr = pow(1. - max(dot(-rd, n), 0.), 5.); c += pano(reflect(rd, n) + vec3(0., .02, 0.), .5) * (fr * .10 + wet * .10);
  return c;
}
/* the same wall as the water sees it */
vec3 brief(vec3 q){
  float letter = step(120., q.x); vec2 m = vec2(q.x - letter * 141., q.y) * S; const vec2 C = vec2(4.5, 4.95), o0 = vec2(.9, 1.75); vec2 g = (m - o0) / C, id = floor(g), u = (g - id - .5) * C, mid = ((id + .5) * C + o0) / S; vec3 f = flat3(vec2(mid.x + letter * 141., mid.y));
  vec3 c = vec3(.76, .70, .61) * (pano(vec3(0., .447, -.894), 1.) * 2.4 + uAmb * vec3(.10, .15, .17)) * .3183 * (.70 + .30 * smoothstep(0., 34., q.y));
  if (min(f.r, f.b) < -5.4 && id.y >= 0.) { float who = hash12(id + letter * 31.), lamp = step(who, .46) * smoothstep(who * 1.5, who * 1.5 + .22, uNight * 1.02) * (.65 + .7 * hash11(who * 47.)); c = mix(c, c * .12 + mix(vec3(1., .46, .13), vec3(1., .66, .34), hash11(who * 91.)) * lamp * .9, smoothstep(.1, -.1, arch(u))); }
  return c;
}
/* a red lamp on each roof, for the ships */
vec3 beacon(vec2 q, float px){ vec3 c = vec3(0.); float on = smoothstep(.15, .5, uNight) * (.25 + .75 * smoothstep(.2, .9, sin(uT * 2.1))); float a = length(q - vec2(20., 101.6)), b = length(q - vec2(160., 101.6)); float r = max(.55, px * .9); c += vec3(1., .05, .02) * on * (exp(-a * a / (r * r)) + exp(-b * b / (r * r))) * 5.; return c; }

/* ------ the night */
vec3 starfield(vec3 d, float px){
  vec3 s = uStar * d, a = abs(s), c = vec3(0.); vec2 u; float f; if (a.x > a.y && a.x > a.z) { u = s.yz / a.x; f = s.x > 0. ? 0. : 1.; } else if (a.y > a.z) { u = s.xz / a.y; f = s.y > 0. ? 2. : 3.; } else { u = s.xy / a.z; f = s.z > 0. ? 4. : 5.; }
  for (int k = 0; k < 2 * uK; k++) { float n = k == 0 ? 26. : 74.; vec2 g = u * n, id = floor(g); vec3 h = hash33(vec3(id, f + float(k) * 9.)); vec2 r = fract(g) - .5 - (h.xy - .5) * .8; float q = dot(r, r) / pow(n * px * (k == 0 ? 1.15 : .8), 2.), m = k == 0 ? .25 + pow(h.z, 7.) * 6. : .5 * pow(h.z, 3.);
    c += exp(-q) * m * mix(vec3(1., .76, .56), vec3(.62, .76, 1.), fract(h.z * 57.)) * (.78 + .22 * sin(uT * (2. + h.x * 4.) + h.y * 40.)); }
  return c;
}
vec3 moonFace(vec3 d, vec3 back){
  vec3 x = normalize(cross(vec3(0., 1., 0.), uMoon)), y = cross(uMoon, x); vec2 u = vec2(dot(d, x), dot(d, y)) / uDisc.y; float r = length(u); if (r > 1.15 || dot(d, uMoon) < 0.) return back;
  float in1 = smoothstep(1.02, .97, r); return back * mix(1., .35, uNight * in1) + uMoonC * textureLod(uFace, u * .48 + .5, 0.).r * uDisc.w * in1 / .7;
}

/* ------ the water */
float height(vec2 p, float w){ return textureLod(uS0, p / uL.x, log2(max(w / uL.x * SEA, 1.))).r * uAmp.x + textureLod(uS1, p / uL.y, log2(max(w / uL.y * SEA, 1.))).r * uAmp.y; }

/* the sun's path keeps its shape behind words and loses its glare */
float hush(vec2 u){ float q = 0.; for (int i = 0; i < 3 * uK; i++) if (uZone[i].y < .5) { vec2 d = max(abs(u - uZone[i].xy) - uZone[i].zw, 0.) * vec2(uRes.x / uRes.y, 1.); q = max(q, smoothstep(.20, .0, length(d)) * step(.001, uZone[i].z)); } return mix(1., .035, q); }
#define RAY vec2 fc = gl_FragCoord.xy; vec4 G = texelFetch(uGeo, ivec2(fc), 0); vec2 uv = (fc * 2. - uRes) / uRes.y; vec3 dir = vec3(uv.x * uLens.x, (uv.y + uLens.y) * uLens.x, 1.); float len = length(dir), e = 2. * uLens.x / uRes.y, px = e / len; vec3 rd = dir / len, ro = uEye, qo = toWord(ro), col;
#define FAR(t, h, k) 1. - exp(-pow(t / h, k))
`;
/* what does this ray meet first, and where: distance, a number for the thing (1 sky, 0 sea, .1 stone, .2 and up glass), height of the wave */
const FIND = (lo) => `
vec4 find(vec2 fc){
  vec2 uv = (fc * 2. - uRes) / uRes.y; vec3 dir = vec3(uv.x * uLens.x, (uv.y + uLens.y) * uLens.x, 1.); float len = length(dir), px = 2. * uLens.x / uRes.y / len; vec3 rd = dir / len, ro = uEye;
  vec3 qo = toWord(ro), n0, n1; float tT, face, gap; bool hT = walk(qo, rd, ${lo ? 40 : 64}, tT); vec2 g = crystal(qo, rd, n0, n1, face, gap); bool hG = g.x < g.y && g.x > 0.; float tL = 1e9, tS = 1e9, hgt = 0.; if (hT) tL = tT; if (hG) tL = min(tL, g.x); if (hT || hG) tL *= S;
  if (dir.y < -1e-4) {
    /* find the wave this ray really meets */
    float top = .95 * uAmp.x + .1, a = (ro.y - top) / -rd.y, b = (ro.y + top) / -rd.y; tS = ro.y / -rd.y;
    if (tS < 420.) { float t = a, st = (b - a) / float(${lo ? 7 : 12}), w = t * px / max(-rd.y, .03) * .35, last = 1., now; for (int i = 0; i < ${lo ? 7 : 12} * uK; i++) { vec3 k = ro + rd * t; now = k.y - height(k.xz, w); if (now < 0.) break; last = now; t += st; } t -= st * (-now) / max(last - now, 1e-4) * step(now, 0.); vec3 k = ro + rd * t; now = k.y - height(k.xz, w); t += now / max(-rd.y, .06) * .6; tS = mix(t, tS, smoothstep(300., 420., tS)); }
    hgt = height((ro + rd * tS).xz, tS * px);
  }
  if (tL < tS) return hG && g.x * S <= tL + 1e-3 ? vec4(tL, .2 + .03 * face, gap, 0.) : vec4(tL, .1 + .04 * step(.6, abs(facing(qo + rd * tL / S).z)), 0., 0.);
  return tS < 1e8 ? vec4(tS, 0., hgt, 0.) : vec4(1e9, 1., 0., 0.);
}`;
const GEO = (lo) => WORLD(lo) + FIND(lo) + `void main(){ o = find(gl_FragCoord.xy); }`;
const STONE = (lo) => WORLD(lo) + `
void main(){
  RAY if (G.y < .05 || G.y > .19) discard; float tL = G.x; vec3 q = qo + rd * tL / S; col = stone(q, facing(q), rd, px * tL / S); col = mix(col, pano(vec3(rd.x, .01, rd.z), .1), 1. - exp(-tL / 9000.));
  if (uNight > .05) { float t = (-DP - qo.z) / rd.z; col += beacon((qo + rd * t).xy, e * t) * .5; } o = vec4(col, 1.);
}`;
const GLASS = (lo) => WORLD(lo) + `
void main(){
  RAY if (G.y < .19 || G.y > .9) discard; vec3 n0, n1; float face, gap, tL = G.x, w = .55 + px * tL / S; vec2 g = crystal(qo, rd, n0, n1, face, gap); vec3 q = qo + rd * g.x, p = ro + rd * g.x * S;
  /* where two faces meet there is a hair of polished edge */
  col = glass(q, rd, n0, .8 * smoothstep(1.5 * w, .5 * w, gap), e); col *= 1. - .35 * smoothstep(2.2, .0, q.y - SINK - height(p.xz, tL * px) / S); o = vec4(min(mix(col, pano(vec3(rd.x, .01, rd.z), .1), 1. - exp(-tL / 9000.)), vec3(260.)), 1.);
}`;
const SKYPASS = (lo) => WORLD(lo) + `
void main(){
  RAY if (G.y < .9) discard; vec4 s = textureLod(uVista, fc / uRes, 0.); col = s.rgb;
  if (uStarI > .001 && rd.y > .0) { float m = step(1. - uDisc.y * uDisc.y * .5, dot(rd, uMoon)); col += starfield(rd, px) * uStarI * s.a * s.a * smoothstep(.0, .22, rd.y) * (1. - m); }
  /* the disc is squashed near the sea, because the air bends its lower edge up more than its upper edge */
  vec3 x = normalize(cross(vec3(0., 1., 0.), uSun)), y = cross(uSun, x); vec2 u = vec2(dot(rd, x), dot(rd, y) / mix(.80, 1., smoothstep(0., .12, uSun.y))) / uDisc.x; float r = length(u);
  if (dot(rd, uSun) > 0. && r < 1.2) col += uSunC * smoothstep(1. + px / uDisc.x, 1. - px / uDisc.x, r) * (.45 + .55 * sqrt(max(1. - r * r, 0.))) * uDisc.z * pow(s.a, 1.5) * smoothstep(-.004, .004, rd.y);
  col = mix(col, moonFace(rd, col), s.a * smoothstep(-.10, .06, -uSun.y) * smoothstep(0., .01, rd.y));
  if (uNight > .05) { float t = (-DP - qo.z) / rd.z; col += beacon((qo + rd * t).xy, e * t) * .5; } o = vec4(min(col, vec3(260.)), 1.);
}`;
const SEAPASS = (lo) => WORLD(lo) + `
void main(){
  RAY if (G.y > .05) discard; float tS = G.x, hgt = G.z; vec3 p = ro + rd * tS;
  float k = ro.y / -dir.y; vec2 gx = vec2(e * k, 0.), gy = dir.xz * (ro.y * e / (dir.y * dir.y)); gy *= min(1., 60. / length(gy));
  vec4 a = textureGrad(uS0, p.xz / uL.x, gx / uL.x, gy / uL.x), b = textureGrad(uS1, p.xz / uL.y, gx / uL.y, gy / uL.y), c = textureGrad(uS2, p.xz / uL.z, gx / uL.z, gy / uL.z);
  vec2 m = a.yz * uAmp.x + b.yz * uAmp.y + c.yz * uAmp.z; float s2 = .5 * (max(a.w - dot(a.yz, a.yz), 0.) * uAmp.x * uAmp.x + max(b.w - dot(b.yz, b.yz), 0.) * uAmp.y * uAmp.y + max(c.w - dot(c.yz, c.yz), 0.) * uAmp.z * uAmp.z) + .00035, sg = sqrt(s2);
  vec3 v = -rd; float tv = length(v.xz) / max(v.y, 1e-3); vec2 vh = v.xz / max(length(v.xz), 1e-4);
  vec3 nv = normalize(vec3(-m.x + vh.x * s2 * tv / (1. + 1.25 * sg * tv), 1., -m.y + vh.y * s2 * tv / (1. + 1.25 * sg * tv)));
  vec3 r = reflect(rd, nv); r.y = abs(r.y) + .004; r = normalize(r); float cv = max(dot(v, nv), 0.), F = .02 + .98 * pow(1. - cv, 5. * exp(-2.69 * sg)) / (1. + 22.7 * pow(sg, 1.5));
  vec3 q = toWord(p), mir = pano(r, .02 + 2.2 * sg); float seaD = towers(q) * S;
  /* what stands in the water stands on its head in it too */
  vec2 bx = crate(q, r, 8.); float cov = 0.; if (bx.x < bx.y) {
    float t = max(bx.x, .4), wide = .02 + 1.6 * sg, best = 0.; vec3 at = q; for (int i = 0; i < ${lo ? 12 : 22} * uK; i++) { vec3 z = q + r * t; float h = towers(z), w = wide * t + .25, cc = sat(.5 - .5 * h / w); if (cc > best) { best = cc; at = z; } if (best > .98 || t > bx.y) break; t += max(abs(h) * .9, w * .45); }
    if (best > .01) { mir = mix(mir, brief(at), best); cov = best; }
    vec3 a0, a1; vec2 h = prism(q, r, a0, a1); float inA = smoothstep(0., 6. + 40. * sg, h.y - h.x) * step(0., h.y); vec3 thru = pano(normalize(r + vec3(sign(a0.x) * -.22, .12, 0.)), .1) * vec3(.80, .93, .90); mir = mix(mir, thru * .9 + pano(vec3(-r.x, .3, -r.z), .4) * .08, inA * (1. - cov) * .9);
  }
  float sh = shade(q + vec3(0., .5, 0.), uKey, ${lo ? 14 : 28}, .011); vec3 a0, a1; vec2 ha = prism(q, uKey, a0, a1); float thick = max(ha.y - max(ha.x, 0.), 0.) * step(0., ha.y); vec3 lit = vec3(sh * mix(1., .30, smoothstep(0., 5., thick)));
  float still = hush(fc / uRes); col = mir * F + uKeyC * lit * glint(v, m, s2 + .0002) * still;
  vec3 bow = tS < 420. ? rainbow(q, uKey) * mix(.35, 1., still) : vec3(0.);
  col += uKeyC * bow * glint(v, m, s2 + .03) * .45;
  /* light coming back up out of the water */
  float shoal = exp(-max(seaD, 0.) * .055) * .8, crest = sat((hgt + .15) * 1.1); vec3 body = mix(vec3(.0045, .021, .034), vec3(.014, .085, .090), shoal * .62 + .12 * crest);
  col += (1. - F) * body * (uAmb + uKeyC * lit * (.25 + .75 * max(uKey.y, 0.)));
  col += (1. - F) * uKeyC * bow * (.105 + .10 * sat(m.y * 3. + .3));
  col += (1. - F) * uKeyC * lit * vec3(.006, .040, .036) * pow(max(dot(rd, normalize(vec3(uKey.x, 0., uKey.z))), 0.), 6.) * crest * crest * .8;
  /* a little foam where the swell meets the walls */
  float ring = min(seaD, max(max(dot(q, vec3(-.8799, .4751, 0.)) + 69.51, dot(q, vec3(.8799, .4751, 0.)) - 164.54), abs(q.z) - DP) * S), fz = textureLod(uN3, vec3(p.xz * .21 + vec2(uT * .02, 0.), uT * .03), 0.).g; float foam = smoothstep(1.15, .0, ring + (fz - .45) * 2.4 - hgt * 1.4) * smoothstep(-.4, .1, ring) * sat(1.2 - tS / 260.);
  col = mix(col, (uAmb * .55 + uKeyC * lit * .28 * (uKey.y + .1)) * vec3(.93, .97, 1.) * .42, foam * .62);
  col = mix(col, pano(vec3(rd.x, .012, rd.z), .06), 1. - exp(-pow(tS / 7200., 1.35)));
  o = vec4(min(col, vec3(260.)), 1.);
}`;
/* where two things meet, look at four spots inside the pixel and take each one's colour from the neighbour that shows that thing */
const MEND = (lo) => WORLD(lo) + FIND(lo) + `
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy), top = ivec2(uRes) - 1; vec4 c = texelFetch(uCol, p, 0); float id = texelFetch(uGeo, p, 0).y, d = 0.; for (int i = 0; i < 4 * uK; i++) { ivec2 k = i == 0 ? ivec2(1, 0) : i == 1 ? ivec2(-1, 0) : i == 2 ? ivec2(0, 1) : ivec2(0, -1); d = max(d, abs(texelFetch(uGeo, clamp(p + k, ivec2(0), top), 0).y - id)); }
  if (d < .01) { o = vec4(c.rgb, id); return; }
  vec4 sum = vec4(0.); float ids = 0.; for (int i = 0; i < 4 * uK; i++) {
    float s = find(gl_FragCoord.xy + (i == 0 ? vec2(.375, .125) : i == 1 ? vec2(-.125, .375) : i == 2 ? vec2(-.375, -.125) : vec2(.125, -.375))).y, near = abs(id - s); vec3 v = c.rgb;
    for (int j = 0; j < 9 * uK; j++) { ivec2 k = clamp(p + ivec2(j % 3 - 1, j / 3 - 1), ivec2(0), top); float q = abs(texelFetch(uGeo, k, 0).y - s); if (q < near - .001) { near = q; v = texelFetch(uCol, k, 0).rgb; } }
    float w = 1. / (1. + max(v.r, max(v.g, v.b))); sum += vec4(v, 1.) * w; ids += s * .25;
  }
  o = vec4(sum.rgb / sum.a, ids);
}`;

/* ---------------------------------------------------------------- shaders: the lens */
const DOWN = `uniform sampler2D uA; uniform vec2 uPx; void main(){ vec2 c = gl_FragCoord.xy * 2. * uPx; vec4 s = textureLod(uA, c, 0.) * 4.; s += textureLod(uA, c + uPx * vec2(1.5, 1.5), 0.) + textureLod(uA, c + uPx * vec2(-1.5, 1.5), 0.) + textureLod(uA, c + uPx * vec2(1.5, -1.5), 0.) + textureLod(uA, c - uPx * 1.5, 0.); o = s / 8.; }`;
const UP = `uniform sampler2D uA, uB; uniform vec2 uPx, uRes; uniform float uK; void main(){ vec2 c = gl_FragCoord.xy / uRes; vec3 s = vec3(0.); for (int i = 0; i < 9; i++) { vec2 g = vec2(i % 3, i / 3) - 1.; s += textureLod(uB, c + g * uPx, 0.).rgb * (2. - abs(g.x)) * (2. - abs(g.y)); } o = vec4(mix(textureLod(uA, c, 0.).rgb, s / 16., uK), 1.); }`;
/* haze lit by the sun, with the letters cut out of it: keep the glow around the sun, then smear it outwards twice */
const CUT = `uniform sampler2D uA; uniform vec2 uRes, uAt; uniform float uAsp, uTight; void main(){ vec2 c = gl_FragCoord.xy / uRes, q = (c - uAt) * vec2(uAsp, 1.); vec4 a = textureLod(uA, c, 0.); o = vec4(min(a.rgb * smoothstep(.45, 1., a.a), vec3(5.)) * exp(-dot(q, q) * uTight), 1.); }`;
const SMEAR = `uniform sampler2D uA; uniform vec2 uRes, uAt; uniform float uStep; void main(){ vec2 c = gl_FragCoord.xy / uRes, d = (uAt - c) * uStep; vec3 s = vec3(0.); float w = 0., k = 1.; for (int i = 0; i < 12; i++) { s += textureLod(uA, c + d * float(i), 0.).rgb * k; w += k; k *= .93; } o = vec4(s / w, 1.); }`;
const GRADE = `
uniform sampler2D uA, uB, uC; uniform vec2 uRes; uniform float uBloom, uShaft, uT; uniform vec4 uZone[4]; uniform vec3 uCast; ${GLSL.hash}
vec3 film(vec3 c){ c = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777) * c; c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081); return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c, 0., 1.); }
void main(){
  vec2 u = gl_FragCoord.xy / uRes; vec3 c = mix(textureLod(uA, u, 0.).rgb, textureLod(uB, u, 0.).rgb, uBloom) + textureLod(uC, u, 0.).rgb * uShaft;
  vec2 v = u - .5; c *= 1. - .32 * dot(v, v);
  /* behind words the picture is held down, the way a photographer slides a grey filter over part of the lens */
  float lim = 4.; for (int i = 0; i < 4; i++) { bool up = uZone[i].y > .5; vec2 d = max(abs(u - uZone[i].xy) - uZone[i].zw, 0.) * vec2(uRes.x / uRes.y, 1.); lim = min(lim, mix(4., up ? -1.78 : -2.2, smoothstep(up ? .17 : .16, .0, length(d)) * step(.001, uZone[i].z))); }
  if (lim < 3.99) { float l = dot(c, vec3(.25, .6, .15)), h = exp(lim); float g = h * (1. - exp(-l / h)) / max(l, 1e-5); c *= g; c = mix(c, dot(c, vec3(.25, .6, .15)) * vec3(.60, 1.0, 1.55), .62 * (1. - g)); }
  c = film(c * uCast * 1.45); c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); o = vec4(c, dot(c, vec3(.299, .587, .114)));
}`;
const EDGES = `
uniform sampler2D uA; uniform vec2 uRes; uniform float uT; ${GLSL.hash}
void main(){
  vec2 p = 1. / uRes, u = gl_FragCoord.xy * p; vec4 m = textureLod(uA, u, 0.); float a = textureLod(uA, u + vec2(-p.x, -p.y), 0.).a, b = textureLod(uA, u + vec2(p.x, -p.y), 0.).a, c = textureLod(uA, u + vec2(-p.x, p.y), 0.).a, d = textureLod(uA, u + p, 0.).a;
  float lo = min(m.a, min(min(a, b), min(c, d))), hi = max(m.a, max(max(a, b), max(c, d))); vec3 r = m.rgb;
  if (hi - lo > max(.035, hi * .11)) { vec2 g = vec2(-((a + b) - (c + d)), (a + c) - (b + d)); float q = 1. / (min(abs(g.x), abs(g.y)) + max((a + b + c + d) * .03125, .0078)); g = clamp(g * q, -8., 8.) * p;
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

/* ---------------------------------------------------------------- outlines */
function segments(word) {
  const all = [], ends = [];
  for (const g of layout(word).items) {
    const tok = GLYPHS[g.ch].d.match(/[MLHVAZ]|-?\d*\.?\d+/g), pts = []; let i = 0, cmd = '', x = 0, y = 0;
    while (i < tok.length) {
      if (/[MLHVAZ]/.test(tok[i])) cmd = tok[i++]; if (cmd === 'Z') continue;
      if (cmd === 'A') { const R = +tok[i], sw = +tok[i + 4], nx = +tok[i + 5], ny = +tok[i + 6]; i += 7; const dx = nx - x, dy = ny - y, q = Math.hypot(dx, dy), h = Math.sqrt(Math.max(0, R * R - q * q / 4)); const c1 = [(x + nx) / 2 - dy / q * h, (y + ny) / 2 + dx / q * h], c2 = [(x + nx) / 2 + dy / q * h, (y + ny) / 2 - dx / q * h];
        const pick = [c1, c2].map((c) => { let a0 = Math.atan2(y - c[1], x - c[0]), a1 = Math.atan2(ny - c[1], nx - c[0]), d = a1 - a0; if (sw && d < 0) d += TAU; if (!sw && d > 0) d -= TAU; return { c, a0, d }; }).sort((p, r) => Math.abs(p.d) - Math.abs(r.d))[+tok[i - 4]]; for (let k = 1; k <= 14; k++) { const a = pick.a0 + pick.d * k / 14; pts.push([pick.c[0] + Math.cos(a) * R, pick.c[1] + Math.sin(a) * R]); } x = nx; y = ny; continue; }
      if (cmd === 'H') x = +tok[i++]; else if (cmd === 'V') y = +tok[i++]; else { x = +tok[i++]; y = +tok[i++]; }
      pts.push([x, y]);
    }
    pts.forEach((p, k) => { const n = pts[(k + 1) % pts.length]; if (Math.hypot(p[0] - n[0], p[1] - n[1]) > 1e-3) all.push(p[0] + g.x, 100 - p[1], n[0] + g.x, 100 - n[1]); }); ends.push(all.length / 4);
  }
  return { data: new Float32Array(all), ends };
}

/* ---------------------------------------------------------------- the wind */
function seaSpectrum(N, L, cut) {
  const out = new Float32Array(3 * N * N * 4), r = rng(11), g = 9.81, U = 5.2, wp = 22 * Math.cbrt(g * g / (U * 7e4)), al = 0.0081, dir = [-0.42, -0.907];
  for (let c = 0; c < 3; c++) {
    const h = new Float32Array(N * N * 2), dk = TAU / L[c];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const kx = (x < N / 2 ? x : x - N) * dk, ky = (y < N / 2 ? y : y - N) * dk, k = Math.hypot(kx, ky), a = r.gauss(), b = r.gauss(); if (k < cut[c] || k >= cut[c + 1] || k < 1e-6) continue;
      const w = Math.sqrt(g * k * (1 + k * k / 136900)), dw = g / (2 * w) * (1 + 3 * k * k / 136900), s = w < wp ? 0.07 : 0.09, pk = Math.exp(-((w - wp) ** 2) / (2 * s * s * wp * wp));
      const S = al * g * g / w ** 5 * Math.exp(-1.25 * (wp / w) ** 4) * 3.3 ** pk, co = (kx * dir[0] + ky * dir[1]) / k, wide = 1 + 5 * Math.exp(-((Math.log(w / wp)) ** 2) * 1.6), D = Math.max(0, 0.5 + 0.5 * co) ** wide * (0.28 + wide * 0.09);
      const amp = Math.sqrt(Math.max(0, S * dw / k * D * dk * dk)) * 0.5; h[(y * N + x) * 2] = a * amp; h[(y * N + x) * 2 + 1] = b * amp;
    }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * 3 * N + c * N + x) * 4, a = (y * N + x) * 2, b = (((N - y) % N) * N + (N - x) % N) * 2; out[i] = h[a]; out[i + 1] = h[a + 1]; out[i + 2] = h[b]; out[i + 3] = -h[b + 1]; }
  }
  return out;
}

/* ---------------------------------------------------------------- the room */
start(async () => {
  window.__ready = false; const { ui, sound } = room();
  const stage = new Stage({ dpr: 1.75, budget: 2.4, min: 0.5 }), gl = context(stage.canvas), P = stage.pointer;
  stage.canvas.setAttribute('aria-label', 'The letters R, A and Y standing in the sea under a sky that follows the sun'); stage.canvas.style.cursor = 'grab';
  const chip = (() => { const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) : ''; })();
  const lo = params.get('q') === 'low' || (params.get('q') !== 'high' && !CAP && (/Intel|UHD|Iris|Mali|Adreno|PowerVR|SwiftShader|Basic Render/i.test(chip) || matchMedia('(pointer: coarse)').matches));
  const H = { uHaze: 1.25 }, SEA = lo ? 128 : 256, L = [286, 37.3, 6.1];

  const sized = (f) => f(lo).replaceAll('SEA)', SEA.toFixed(1) + ')').replaceAll('* SEA,', '* ' + SEA.toFixed(1) + ',');
  const pr = await brew(gl, { lutT: LUT_T, lutM: LUT_M, noise: NOISE3, glyph: GLYPH, survey: SURVEY, face: FACE, waves: WAVES, fft: FFT, crest: CREST, sky: SKY, vista: VISTA(lo), pano: PANO(lo), geo: sized(GEO), air: sized(SKYPASS), sea: sized(SEAPASS), stone: sized(STONE), glass: sized(GLASS), mend: sized(MEND), down: DOWN, up: UP, cut: CUT, smear: SMEAR, grade: GRADE, edges: EDGES });

  /* ------ tables made once */
  const once = (p, w, h, u, opt) => { const t = target(gl, w, h, opt); pass(gl, p, { uRes: [w, h], ...u }, t); return t; };
  const tr = once(pr.lutT, 256, 64, H), ms = once(pr.lutM, 32, 32, { ...H, uTr: tr });
  const n3 = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, n3); gl.texStorage3D(gl.TEXTURE_3D, 7, gl.RGBA8, 64, 64, 64);
  { const p = pr.noise, fb = gl.createFramebuffer(); for (let z = 0; z < 64; z++) { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, n3, 0, z); pass(gl, p, { uZ: z / 64 }, { fb, w: 64, h: 64 }); } gl.bindTexture(gl.TEXTURE_3D, n3); gl.generateMipmap(gl.TEXTURE_3D); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT], [gl.TEXTURE_WRAP_R, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_3D, k, v); }
  const N3 = { tex: n3, target: gl.TEXTURE_3D };
  const seg = segments('RAY'), glyph = once(pr.glyph, 1024, 512, { uSeg: seg.data, uCount: seg.ends }), face = once(pr.face, 256, 256, { uN3: N3 }, { format: 'r8' });

  /* ------ today */
  const today = CAP ? new Date(2026, 8, 22, 10, 24) : new Date(), sun = CAP ? { rise: 6.4, set: 18.6, half: 6.1, noon: 12.5, top: 50 } : sunTimes(today);
  const nowH = () => { const d = CAP ? today : new Date(); return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; };
  const day = mod(sun.set - sun.rise, 24), TOP = clamp(30 * (1 - Math.exp(-sun.top / 30)), 21, 27), DIP = 34;
  /* the sun goes round a circle that lies half under the sea: 180 degrees is sunrise on the left, 0 is sunset */
  const angleAt = (h) => { const d = mod(h - sun.rise, 24); return d < day ? 180 - 180 * d / day : -180 * (d - day) / (24 - day); };
  const hourAt = (a) => { a = mod(a, 360); return mod(a <= 180 ? sun.rise + (180 - a) / 180 * day : sun.set + (360 - a) / 180 * (24 - day), 24); };
  const view = { f: 0.46, s: 0.2, az0: -30, az1: 14, top: TOP };
  const spot = (a) => { const s = Math.sin(a * DEG), c = Math.cos(a * DEG); return { el: (s > 0 ? view.top : DIP) * s, az: lerp(view.az0, view.az1, 0.5 + 0.5 * c) }; };
  const vec = ({ el: e, az }) => [Math.sin(az * DEG) * Math.cos(e * DEG), Math.sin(e * DEG), Math.cos(az * DEG) * Math.cos(e * DEG)];
  const MOON = [0.0021, 0.0025, 0.0033];

  /* a look at the whole day: how bright the sky will be, and what colour the slider is */
  const rows = 141, cols = 16, sv = once(pr.survey, cols, rows, { ...H, uTr: tr, uMs: ms, uMoonC: MOON, uPath: [view.az1 * DEG, view.az0 * DEG] }, { format: 'rgba32f', filter: gl.NEAREST }), look = new Float32Array(cols * rows * 4);
  gl.bindFramebuffer(gl.FRAMEBUFFER, sv.fb); gl.readPixels(0, 0, cols, rows, gl.RGBA, gl.FLOAT, look);
  const lumAt = []; for (let y = 0; y < rows; y++) { let s = 0; for (let x = 2; x < cols; x++) { const i = (y * cols + x) * 4; s += look[i] * 0.21 + look[i + 1] * 0.72 + look[i + 2] * 0.07; } lumAt.push(s / (cols - 2)); }
  const rowOf = (e) => clamp((e + 40) / 70) * (rows - 1), table = (arr, e) => { const r = rowOf(e), i = Math.min(rows - 2, Math.floor(r)); return lerp(arr[i], arr[i + 1], r - i); };
  const exposure = (e) => { const l = table(lumAt, e); return 0.19 * (l / 0.037) ** 0.37 / l; };

  /* ------ the sea */
  const sw = 3 * SEA, f32 = { format: 'rgba32f', filter: gl.NEAREST }, h0 = texture(gl, null, { w: sw, h: SEA, ...f32, data: seaSpectrum(SEA, L, [0, 2.4, 15, 1e9]) });
  let fa = target(gl, sw, SEA, f32), fb = target(gl, sw, SEA, f32);
  const disp = L.map(() => target(gl, SEA, SEA, { wrap: gl.REPEAT })), surf = L.map(() => target(gl, SEA, SEA, { wrap: gl.REPEAT, mip: true }));
  { const x = gl.getExtension('EXT_texture_filter_anisotropic'); if (x) for (const s of surf) { gl.bindTexture(gl.TEXTURE_2D, s.tex); gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, lo ? 4 : 12); } }
  const pWaves = pr.waves, pFFT = pr.fft, pCrest = pr.crest;
  const sea = (t) => {
    pass(gl, pWaves, { uH0: h0, uT: t, uN: SEA, uL: L }, fa);
    for (let s = 2; s <= SEA; s *= 2) { pass(gl, pFFT, { uA: fa, uN: SEA, uS: s, uV: 0, uOff: 0 }, fb); [fa, fb] = [fb, fa]; }
    for (let s = 2; s < SEA; s *= 2) { pass(gl, pFFT, { uA: fa, uN: SEA, uS: s, uV: 1, uOff: 0 }, fb); [fa, fb] = [fb, fa]; }
    L.forEach((len, i) => { pass(gl, pFFT, { uA: fa, uN: SEA, uS: SEA, uV: 1, uOff: i * SEA }, disp[i]); pass(gl, pCrest, { uD: disp[i], uLen: len, uSize: SEA, uChop: i === 0 ? 1.15 : 0.9 }, surf[i]); gl.bindTexture(gl.TEXTURE_2D, surf[i].tex); gl.generateMipmap(gl.TEXTURE_2D); });
  };

  /* ------ pictures that follow the window */
  const skyT = target(gl, 256, 128), pan = target(gl, lo ? 256 : 512, 128, { mip: true });
  for (const t of [skyT, pan]) { gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); }
  const pSky = pr.sky, pVista = pr.vista, pPano = pr.pano, pDown = pr.down, pUp = pr.up, pCut = pr.cut, pSmear = pr.smear, pGrade = pr.grade, pEdges = pr.edges;
  let T = null; const SX = 48, SY = 30, tiny = target(gl, SX, SY, { format: 'rgba8' });
  const build = () => {
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight; if (T && T.w === w && T.h === h) return; if (T) for (const t of T.all) t.free();
    const all = [], mk = (d, o) => { const t = target(gl, Math.max(2, Math.round(w / d)), Math.max(2, Math.round(h / d)), o); all.push(t); return t; };
    T = { w, h, all, vista: mk(lo ? 3 : 2), geo: mk(1, f32), raw: mk(1), hdr: mk(1), down: [2, 4, 8, 16, 32, 64].map((d) => mk(d)), shaft: mk(4), shaft2: mk(4), ldr: mk(1, { format: 'rgba8' }) }; T.up = [2, 4, 8, 16, 32].map((d) => mk(d));
  };

  /* ------ framing: the same three towers for a desk and for a phone */
  const eye = [0, 7.2, 0], place = [6, 98]; let wide = 1;
  stage.onResize((w, h) => { const a = w / h; wide = a; view.f = a > 1.25 ? 0.462 : clamp(0.52 / a, 0.462, 1.12); view.s = a > 1 ? 0.2 : 0.16; place[0] = a > 1.25 ? 6 : 0; const k = view.f / 0.462; view.top = a > 1 ? TOP : TOP * 1.25; view.az1 = Math.atan((place[0] + 23.8) / 98) / DEG; view.az0 = a > 1.25 ? -30 : -Math.atan(a * view.f * 0.84) / DEG; view.k = k; });
  const toScreen = (d) => [(d[0] / d[2] / view.f * stage.h + stage.w) / 2, (stage.h - (d[1] / d[2] / view.f - view.s) * stage.h) / 2];
  const fromScreen = (x, y) => { const X = (x * 2 - stage.w) / stage.h * view.f, Y = ((stage.h - y * 2) / stage.h + view.s) * view.f; return { az: Math.atan(X) / DEG, el: Math.atan(Y / Math.hypot(X, 1)) / DEG }; };

  const zones = new Float32Array(16), clean = document.documentElement.classList.contains('clean');
const measure = () => { zones.fill(0); if (clean) return; [document.querySelector('.label'), document.querySelector('.next'), ui, document.querySelector('.top')].forEach((n, i) => { const b = n.getBoundingClientRect(); zones.set([(b.left + b.right) / 2 / stage.w, 1 - (b.top + b.bottom) / 2 / stage.h, b.width / 2 / stage.w, b.height / 2 / stage.h], i * 4); }); };

  /* ------ time */
  let hour = nowH(), goal = null, used = -99, held = null, shown = '', inkAt = 0;
  const names = (a, e) => { const am = Math.cos(a * DEG) < 0; if (e > 9) return Math.abs(mod(hour - sun.noon + 12, 24) - 12) < 1.4 ? 'Midday' : am ? 'Morning' : 'Afternoon'; if (e > 0.9) return am ? 'Early light' : 'Golden hour'; if (e > -1.6) return am ? 'Sunrise' : 'Sunset'; if (e > -4) return am ? 'Dawn' : 'Afterglow'; if (e > -9) return 'Blue hour'; if (e > -15) return am ? 'First light' : 'Last light'; return 'Night'; };
  /* the film: one day in six seconds, and it ends where it began */
  const REEL = [[0, 9.1], [1, 10.4], [2.3, 15.2], [3.2, 17.72], [3.75, 18.36], [4.35, 18.66], [4.95, 19.35], [5.45, 21.6], [5.95, 26.2], [6.35, 29.7], [6.62, 30.75], [7, 34.4], [8.3, 39.2]];
  const reel = (t) => { t = t <= 7 ? t : 1 + (t - 1) % 6; let i = 0; while (i < REEL.length - 2 && t > REEL[i + 1][0]) i++; const s = (j) => { const a = REEL[Math.max(0, j - 1)], b = REEL[Math.min(REEL.length - 1, j + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); }; const [a, b] = [REEL[i], REEL[i + 1]], d = b[0] - a[0], x = clamp((t - a[0]) / d), x2 = x * x, x3 = x2 * x; return (2 * x3 - 3 * x2 + 1) * a[1] + (x3 - 2 * x2 + x) * d * s(i) + (3 * x2 - 2 * x3) * b[1] + (x3 - x2) * d * s(i + 1); };

  /* ------ controls */
  const digits = () => [0, 1, 2, 3].map((i) => `<path transform="translate(${[0, 88, 206, 294][i]})"/>`).join('');
  const clock = el('span', { className: 'sun-clock', ariaHidden: 'true', html: `<svg viewBox="0 0 374 100">${digits()}<path d="M180 26h18v18h-18zM180 62h18v18h-18z"/></svg>` }), digit = [...clock.querySelectorAll('path')], phase = el('span', { className: 'sun-phase' });
  const slide = el('input', { type: 'range', min: 0, max: 1439, step: 1, className: 'sun-slide', 'aria-label': 'Time of day' }), nowB = el('button', { type: 'button', className: 'chip', onclick: () => { goal = nowH(); used = stage.t; } }, 'Now');
  const use = () => { goal = null; hour = slide.value / 60; used = stage.t; }; slide.addEventListener('input', use);
  ui.className = 'sun-dock'; ui.append(el('div', { className: 'sun-read' }, clock, phase, nowB), slide);
  { const c = document.createElement('canvas'); c.width = 288; c.height = 1; const g = c.getContext('2d'), im = g.createImageData(288, 1); for (let x = 0; x < 288; x++) { const a = angleAt(x / 12), e = spot(a).el, k = exposure(e) * 1.5, off = Math.cos(a * DEG) < 0 ? 1 : 0; for (let i = 0; i < 3; i++) { const v = table(Array.from({ length: rows }, (_, y) => look[(y * cols + off) * 4 + i]), e) * k; im.data[x * 4 + i] = 255 * toSRGB(1 - Math.exp(-v * 1.1)); } im.data[x * 4 + 3] = 255; } g.putImageData(im, 0, 0); slide.style.setProperty('--day', `url(${c.toDataURL()})`); }

  stage.auto = () => ({ x: stage.w * 0.5, y: stage.h * 0.4, down: false });
  const ink = [true, true, true, true] /* are the letters light: title, next room, clock, menu */, pbo = gl.createBuffer(), px = new Uint8Array(SX * SY * 4); let wait = null, asked = 0;
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.bufferData(gl.PIXEL_PACK_BUFFER, px.length, gl.STREAM_COPY); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  const topBar = document.querySelector('.top'), nextOne = document.querySelector('.next');
  const judge = () => {
    const L1 = (v) => (v /= 255, v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), range = (x0, x1, y0, y1) => { const l = []; for (let y = Math.floor(y0 * SY); y <= Math.min(SY - 1, y1 * SY); y++) for (let x = Math.floor(x0 * SX); x <= Math.min(SX - 1, x1 * SX); x++) { const i = (y * SX + x) * 4; l.push(L1(px[i]) * 0.2126 + L1(px[i + 1]) * 0.7152 + L1(px[i + 2]) * 0.0722); } l.sort((a, b) => a - b); return [l[Math.floor(l.length * 0.1)], l[Math.floor(l.length * 0.9)]]; };
    /* Light letters are at their weakest over the brightest spot, 1.05 / (hi + .05), dark ones over the darkest, (lo + .05) / .0556. Both are the same when the product below is .0584:
       an average would let a few white clouds put black letters on a dark sky. Who has the better colour already keeps it a little longer */
    const seen = ink.map((was, i) => { const [x, y, hw, hh] = zones.subarray(i * 4, i * 4 + 4); if (!hw) return 0; const [lo, hi] = range(Math.max(0, x - hw), Math.min(0.999, x + hw), Math.max(0, y - hh), Math.min(0.999, y + hh)), v = (lo + 0.05) * (hi + 0.05); ink[i] = v < 0.0584 * (asked < 3 ? 1 : was ? 1.25 : 0.8); return v; }), pen = (l) => (l ? '#fff' : '#101114'); window.__ink = seen; asked++;
    document.body.dataset.ink = ink[0] ? 'light' : 'dark'; document.body.style.setProperty('--bg', ink[0] ? '#0d1c2b' : '#e8eff4'); nextOne?.style.setProperty('--ink', pen(ink[1])); ui.style.setProperty('--ink', pen(ink[2])); topBar.style.setProperty('--ink', pen(ink[3]));
  };

  const cam = { x: 0, y: 0 }; let surfBed, windBed, wash = 0, wet = 0, cloudT = 0;
  const frame = (dt, t) => {
    build(); if (stage.frame % 40 === 2) measure();
    /* what time is it */
    if (CAP && P.auto) hour = mod(reel(t), 24);
    else if (P.auto && !calm() && t - used > 14 && t > 4.5) { const e = spot(angleAt(hour)).el; hour = mod(hour + dt * lerp(0.16, 0.85, smooth(3, 13, Math.abs(e + 1.5))) * smooth(4.5, 7, t), 24); }
    if (goal !== null) { const d = mod(goal - hour + 12, 24) - 12; hour = mod(hour + d * (1 - Math.exp(-dt * 3.4)), 24); if (Math.abs(d) < 0.004) goal = null; }
    let ang = angleAt(hour), S = spot(ang), M = spot(ang + 180);
    if (P.pressed && !P.auto) { const body = S.el > -1.5 ? 0 : 180, at = toScreen(vec(body ? M : S)), near = Math.hypot(at[0] - P.x, at[1] - P.y) < 70; held = { body, dx: near ? at[0] - P.x : 0, dy: near ? at[1] - P.y : 0 }; goal = null; stage.canvas.style.cursor = 'grabbing'; sound.tone({ f: 330, to: 440, d: 0.4, g: 0.05, wet: 0.6 }); }
    if (!P.down && held) { held = null; stage.canvas.style.cursor = 'grab'; }
    if (held) { used = t; const q = fromScreen(P.x + held.dx, P.y + held.dy), half = (view.az1 - view.az0) / 2, a = Math.atan2(q.el / (q.el > 0 ? view.top : 15), (q.az - (view.az0 + view.az1) / 2) / half) / DEG + held.body; let d = mod(hourAt(a) - hour + 12, 24) - 12; const was = S.el; hour = mod(hour + clamp(d * (1 - Math.exp(-dt * 13)), -9 * dt, 9 * dt), 24); ang = angleAt(hour); S = spot(ang); M = spot(ang + 180); if (was * S.el < 0) sound.tone({ f: S.el < 0 ? 196 : 294, d: 2.4, a: 0.05, g: 0.12, wet: 0.9 }); }

    const e = S.el, sunV = vec(S), moonV = vec(M), night = smooth(-1.5, -9, e), ex = exposure(e), dawn = smooth(9, 0, Math.abs(e + 1));
    cam.x = damp(cam.x, P.auto ? 0 : -clamp(P.nx, -1, 1) * 2.6, 2.5, dt); cam.y = damp(cam.y, P.auto ? 0 : clamp(P.ny, -1, 1) * 0.9, 2.5, dt); const slow = calm() ? 0.22 : 1; wet += dt * slow; cloudT += dt * slow;
    const E = [eye[0] + cam.x + Math.sin(wet * 0.31) * 0.12, eye[1] + cam.y + Math.sin(wet * 0.47) * 0.1, 0];
    /* direct light at sea level, by the same sum the shader uses */
    const air = (d) => { const mu = d[1], out = [0, 0, 0], n = 40, R = 6360.06, tm = -R * mu + Math.sqrt(Math.max(0, (6460 - R) * (6460 + R) + R * R * mu * mu)); let t0 = 0; for (let i = 1; i <= n; i++) { const t1 = tm * (i / n) ** 2, d1 = t1 - t0, m = t0 + d1 / 2; t0 = t1; const h = Math.max(0, Math.sqrt(R * R + m * m + 2 * R * mu * m) - 6360), a = Math.exp(-h / 8), b = Math.exp(-h / 1.2) * H.uHaze, z = Math.max(0, 1 - Math.abs(h - 25) / 15); out[0] += (5.802 * a + 4.44 * b + 0.975 * z) * d1 * 1e-3; out[1] += (13.558 * a + 4.44 * b + 2.82 * z) * d1 * 1e-3; out[2] += (33.1 * a + 4.44 * b + 0.13 * z) * d1 * 1e-3; } const v = smooth(-0.009, 0.006, mu); return out.map((x) => Math.exp(-x) * v); };
    const sunT = air([0, Math.max(sunV[1], -0.004), 0]), moonT = air([0, Math.max(moonV[1], -0.004), 0]), sunUp = smooth(-0.9, 0.6, e), sunC = sunT.map((v) => v * ex * sunUp), moonC = moonT.map((v, i) => v * MOON[i] * ex), day1 = e > -0.35, key = day1 ? sunV : moonV, keyC = day1 ? sunC : moonC.map((v) => v * smooth(-0.35, -3, e));
    const cloudSun = e > -5.2, cs = cloudSun ? sunV : moonV, ce = cloudSun ? [ex, ex, ex] : MOON.map((v) => v * ex);

    sea(wet * 1.0 + 40);
    pass(gl, pSky, { ...H, uTr: tr, uMs: ms, uSun: sunV, uMoon: moonV, uMoonC: MOON, uRes: [256, 128], uExp: ex }, skyT);
    const sid = -(hour - 6) * 15 * DEG - cloudT * 0.002, lat = 38 * DEG, ax = [0, Math.sin(lat), -Math.cos(lat)], co = Math.cos(sid), si = Math.sin(sid), o1 = 1 - co, [ux, uy, uz] = ax;
    const star = [co + ux * ux * o1, uy * ux * o1 + uz * si, uz * ux * o1 - uy * si, ux * uy * o1 - uz * si, co + uy * uy * o1, uz * uy * o1 + ux * si, ux * uz * o1 + uy * si, uy * uz * o1 - ux * si, co + uz * uz * o1];
    /* clouds drift with your clock, so pulling the sun back pulls them back too; a day is a whole number of patterns */
    const wind = [hour / 24 * (3 / 0.011) * 0.5 + cloudT * 0.012, hour / 24 * (1 / 0.011) * -0.5, hour / 24 * 120, cloudT * 0.006];
    const cl = { ...H, uTr: tr, uSky: skyT, uN3: N3, uKeyDir: cs, uKeyE: ce, uWind: wind, uExp: ex, uStar: star, uStarI: night };
    pass(gl, pPano, { ...cl, uRes: [pan.w, pan.h] }, pan); gl.bindTexture(gl.TEXTURE_2D, pan.tex); gl.generateMipmap(gl.TEXTURE_2D);
    pass(gl, pVista, { ...cl, uRes: [T.vista.w, T.vista.h], uLens: [view.f, view.s] }, T.vista);
    const amb = [0, 1, 2].map((i) => { let s = 0; const r = rowOf(e), j = Math.min(rows - 2, Math.floor(r)); for (let x = 2; x < cols; x++) s += lerp(look[(j * cols + x) * 4 + i], look[((j + 1) * cols + x) * 4 + i], r - j); return s / (cols - 2) * Math.PI * ex; });
    const calmSea = lerp(1, 0.72, dawn), k = view.k, blue = smooth(-1.6, -4.5, e) * lerp(1, 0.55, smooth(-9, -14, e)), cast = [lerp(1, 0.80, blue), lerp(1, 0.97, blue), lerp(1, 1.24, blue)];
    const all = { uK: 1, uFace: face, uVista: T.vista, uPano: pan, uS0: surf[0], uS1: surf[1], uS2: surf[2], uGlyph: glyph, uN3: N3, uRes: [T.w, T.h], uLens: [view.f, view.s], uPlace: place, uEye: E, uKey: key, uKeyC: keyC, uSun: sunV, uSunC: sunT.map((v) => v * ex * smooth(-1.6, -0.6, e)), uMoon: moonV, uMoonC: moonT.map((v, i) => v * [0.95, 0.97, 1][i]), uL: L, uAmp: [0.62 * calmSea, 0.62 * calmSea, 0.5 * calmSea], uAmb: amb, uGeo: glyph, uCol: glyph, uDisc: [0.0118 * k, 0.0165 * k, 90, 1.25], uT: t, uExp: ex, uNight: night, uStarI: night, uStar: star, uZone: zones };
    pass(gl, pr.geo, all, T.geo); all.uGeo = T.geo; for (const q of [pr.air, pr.sea, pr.stone, pr.glass]) pass(gl, q, all, T.raw); all.uCol = T.raw; pass(gl, pr.mend, all, T.hdr);

    let src = T.hdr; for (const d of T.down) { pass(gl, pDown, { uA: src, uPx: [1 / src.w, 1 / src.h] }, d); src = d; }
    let up = T.down[5]; for (let i = 4; i >= 0; i--) { pass(gl, pUp, { uA: T.down[i], uB: up, uPx: [1 / up.w, 1 / up.h], uRes: [T.up[i].w, T.up[i].h], uK: 0.62 }, T.up[i]); up = T.up[i]; }
    const kp = toScreen(key), at = { uRes: [T.shaft.w, T.shaft.h], uAt: [kp[0] / stage.w, 1 - kp[1] / stage.h] };
    pass(gl, pCut, { ...at, uA: T.down[1], uAsp: T.w / T.h, uTight: 22 }, T.shaft); pass(gl, pSmear, { ...at, uA: T.shaft, uStep: 0.075 }, T.shaft2); pass(gl, pSmear, { ...at, uA: T.shaft2, uStep: 0.0065 }, T.shaft);
    pass(gl, pGrade, { uA: T.hdr, uB: T.up[0], uC: T.shaft, uRes: [T.w, T.h], uBloom: 0.13, uShaft: day1 ? 0.3 * smooth(22, 3, e) : 0.12, uT: t, uZone: zones, uCast: cast }, T.ldr);
    pass(gl, pEdges, { uA: T.ldr, uRes: [T.w, T.h], uT: t });

    /* is the ink still readable? A thousand and a half points of the finished picture say so. A blurred copy would not do: a few glaring clouds make it twice as bright as what the letters stand on */
    if (!wait && (t > inkAt)) {
      inkAt = t + 0.12; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ldr.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, tiny.fb); gl.blitFramebuffer(0, 0, T.w, T.h, 0, 0, SX, SY, gl.COLOR_BUFFER_BIT, gl.LINEAR); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, tiny.fb);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.readPixels(0, 0, SX, SY, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); wait = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
    } else if (wait) { const s = gl.clientWaitSync(wait, 0, 0); if (s === gl.ALREADY_SIGNALED || s === gl.CONDITION_SATISFIED) { gl.deleteSync(wait); wait = null; gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); judge(); } }

    /* the clock */
    const mins = Math.floor(hour * 60 + 1e-6) % 1440, text = String(Math.floor(mins / 60)).padStart(2, '0') + String(mins % 60).padStart(2, '0');
    if (text !== shown) { shown = text;[...text].forEach((c, i) => { digit[i].setAttribute('d', GLYPHS[c].d); digit[i].setAttribute('transform', `translate(${[0, 88, 206, 294][i] + (80 - GLYPHS[c].w) / 2})`); }); if (document.activeElement !== slide || goal !== null || !(t - used < 0.1)) slide.value = mins; slide.style.setProperty('--p', mins / 1439 * 100 + '%'); }
    const nm = names(ang, e); if (phase.textContent !== nm) { phase.textContent = nm; } slide.setAttribute('aria-valuetext', `${text.slice(0, 2)}:${text.slice(2)}, ${nm}`);

    if (sound.on) { surfBed ||= sound.bed({ type: 'lowpass', f: 420, q: 0.3 }); windBed ||= sound.bed({ f: 900, q: 0.5 }); wash += dt * slow; surfBed.level(0.055 + 0.04 * Math.sin(wash * 0.62) * Math.sin(wash * 0.23 + 1)); surfBed.freq(360 + 200 * Math.sin(wash * 0.62)); windBed.level(0.006 + 0.006 * (0.5 + 0.5 * Math.sin(wash * 0.17))); }
  };
  stage.run(frame); window.__ready = true;
  window.__room = { set: (h) => { hour = mod(h, 24); goal = null; used = stage.t + 1e6; }, get: () => ({ hour, sun, el: spot(angleAt(hour)).el, ink: window.__ink, lo, chip }), ready: performance.now() };
});
