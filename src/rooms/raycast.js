/*
 * RAYCAST: a hedge maze in the shape of a name, drawn one ray at a time.
 * For every column of the picture one ray runs over the plan until it meets a hedge. That is all the geometry there is:
 * one row of numbers. Everything else (leaves, gravel, low sun, haze) is worked out per pixel from that row.
 */
import { Stage, calm, params, CAP } from '../engine/stage.js';
import { room, start, el } from '../engine/frame.js';
import { warm, context, Program, pass, texture, target, GLSL, VERT, HEAD } from '../engine/gl.js';
import { clamp, lerp, damp, smooth, roomHex, rng } from '../engine/math.js';

const H = 2.3, EYE = 1.58, PXM = 14, FRAME = [0.69, 0.45], HANG = 1.56;
const lean = Math.atan(0.54), turn = 0.085, SA = Math.atan2(-Math.cos(lean), -Math.sin(lean)) + turn, SE = 0.335;
const S2 = [Math.cos(SA), Math.sin(SA)], SUN = [S2[0] * Math.cos(SE), S2[1] * Math.cos(SE), Math.sin(SE)], TAN = Math.tan(SE);
const STATUE = [37.35, 20.4], AXIS = [-S2[0], -S2[1]];
const G = 'https://ruibinray.github.io/';
const SITES = { holdfast: ['Holdfast', 'shoes', 'WebDesign4'], horae: ['Horæ', 'watches', 'WebDesign8'], racimo: ['Racimo', 'plantain chips', 'WebDesign3'], kalypt: ['Kalypt', 'pixel hoodies', 'WebDesign5'], fragua: ['Fragua', 'knives', 'WebDesign6'], longhand: ['Longhand', 'noodles', 'WebDeign7'], 'rica-beef': ['Rica Beef', 'beef crisps', 'WebDesign2'], 'hola-ola': ['Hola Ola', 'soda', 'WebDesign1'] };

/* ---------------------------------------------------------------- the ray cast itself, once per column */
const CAST = `
uniform sampler2D uSeg, uGround; uniform int uN; uniform vec2 uEye, uF, uR, uSize; uniform float uW, uFocal;
float sd(vec2 p){ return (texture(uGround, p / uSize).r * 255. - 128.) / 50.; }
void main(){
  vec2 d = uF + uR * (gl_FragCoord.x - uW * .5) / uFocal; float near = 1e4, u = 0.; vec2 n = vec2(0.);
  for (int i = 0; i < uN; i++) {
    vec4 s = texelFetch(uSeg, ivec2(i, 0), 0); vec2 a = s.xy - uEye, e = s.zw - s.xy; float c = d.x * e.y - d.y * e.x;
    float t = (a.x * e.y - a.y * e.x) / c, k = (a.x * d.y - a.y * d.x) / c;
    if (t > 0. && t < near && k > -.004 && k < 1.004) { near = t; vec3 q = texelFetch(uSeg, ivec2(i, 1), 0).xyz; u = q.x + q.y * k * q.z; n = vec2(e.y, -e.x) / q.y; }
  }
  /* a rounder normal than the short straight pieces have */
  vec2 p = uEye + d * near + n * .32; vec2 g = vec2(sd(p + vec2(.2, 0.)) - sd(p - vec2(.2, 0.)), sd(p + vec2(0., .2)) - sd(p - vec2(0., .2))); if (dot(g, n) > .1) n = normalize(normalize(g) + n * .35);
  o = vec4(near, u, n);
}`;
const HUNG = `
uniform sampler2D uCol; uniform vec4 uArt[8]; uniform vec2 uEye, uF, uR; uniform float uW, uFocal, uHalf;
bool hit(vec2 d, vec2 p, vec2 q, out float t, out float k){ vec2 a = p - uEye, e = q - p; float c = d.x * e.y - d.y * e.x; t = (a.x * e.y - a.y * e.x) / c; k = (a.x * d.y - a.y * d.x) / c; return t > 0. && k >= 0. && k <= 1.; }
void main(){ /* x how far, y where across the frame (over 10: its side), z which one, w where across the soft shadow around it */
  vec2 d = uF + uR * (gl_FragCoord.x - uW * .5) / uFocal; float t, k, near = texelFetch(uCol, ivec2(gl_FragCoord.x, 0), 0).x; o = vec4(1e4, 0., -1., 1e3);
  for (int i = 0; i < 8; i++) {
    vec4 a = uArt[i]; if (dot(d, a.zw) > 0.) continue; vec2 g = vec2(-a.w, a.z), c = a.xy;
    if (hit(d, c - g * (uHalf + .5), c + g * (uHalf + .5), t, k)) { float x = (k - .5) * 2. * (uHalf + .5); if (abs(x) <= uHalf) { if (t < o.x) o.xyz = vec3(t, x, float(i)); } if (abs(t - near) < .4) o.w = x; }
    for (int s = 0; s < 2; s++) { vec2 e = c + g * uHalf * (s == 0 ? -1. : 1.); if (hit(d, e, e - a.zw * .12, t, k) && t < o.x) o.xyz = vec3(t, (s == 0 ? 11. : 13.) + k, float(i)); }
  }
}`;
/* how far it is from every spot to the nearest hedge in the direction of the sun */
const LIT = `uniform sampler2D uGround; uniform vec2 uSize, uSun, uRes; float sd(vec2 p){ return (texture(uGround, p / uSize).r * 255. - 128.) / 50.; }
void main(){ vec2 p = gl_FragCoord.xy / uRes * uSize; float t = 0.; for (int i = 0; i < 160; i++) { float d = sd(p + uSun * t); if (d < 0. || t > 12.) break; t += max(d * .9, .008); } o = vec4(min(t, 12.), 0., 0., 1.); }`;
/* small lamps at the foot of the hedges, for when the sun has gone */
const LAMP = `uniform sampler2D uGround; uniform vec2 uSize, uRes; uniform vec2 uL[64]; uniform int uN; float sd(vec2 p){ return (texture(uGround, p / uSize).r * 255. - 128.) / 50.; }
void main(){ vec2 p = gl_FragCoord.xy / uRes * uSize; float s = 0.; for (int i = 0; i < uN; i++) { vec2 q = uL[i] - p; float d2 = dot(q, q); if (d2 > 30.) continue; float v = 1.; for (int k = 1; k < 8; k++) v = min(v, smoothstep(-.12, .02, sd(p + q * float(k) / 8.))); s += v / (d2 * 1.4 + .16); } o = vec4(s, 0., 0., 1.); }`;

/* the evening sky, painted once: azimuth across, height up */
const SKY = `uniform vec2 uRes; uniform vec3 uSun; uniform float uNight; ${GLSL.hash}${GLSL.noise}
void main(){
  vec2 u = gl_FragCoord.xy / uRes; float az = (u.x - .5) * 6.2832, e = u.y * u.y * 1.5708; vec3 d = vec3(cos(az) * cos(e), sin(az) * cos(e), sin(e)); float mu = dot(d, uSun), m = max(mu, 0.), h = d.z;
  vec3 low = mix(vec3(.50, .40, .50), vec3(1.15, .56, .22), smoothstep(-.4, 1., mu)), mid = mix(vec3(.22, .33, .58), vec3(.62, .48, .42), pow(m, 3.)), top = vec3(.045, .115, .33);
  vec3 c = mix(low, mid, smoothstep(.0, .20, h)); c = mix(c, top, smoothstep(.10, .62, h)); c += vec3(1., .50, .18) * pow(m, 9.) * .34 + vec3(1., .62, .28) * pow(m, 60.) * .9;
  /* high thin cloud, lit from underneath */
  vec2 q = d.xy / (h + .10); float ca = cos(.5), sa = sin(.5); q = mat2(ca, sa, -sa, ca) * q * vec2(.55, 1.5); q += (vec2(fbm(q * .8), fbm(q * .8 + 9.)) - .5) * 1.5; float f = fbm(q * 1.1 + 4.), g = fbm(q * vec2(2.2, 6.) + 20.); float cl = smoothstep(.46, .80, f + g * .22 - .06) * smoothstep(.0, .10, h);
  vec3 cc = mix(vec3(.44, .36, .50), vec3(1.55, .84, .44), smoothstep(-.2, 1., mu)) * (.75 + .5 * g); c = mix(c, cc, cl * .78);
  if (uNight > .5) { float w = exp(-h * 7.); c = mix(vec3(.010, .020, .060), vec3(.030, .055, .125), exp(-h * 3.)) + vec3(.36, .15, .10) * w * pow(.5 + .5 * mu, 5.) * .9 + vec3(.05, .05, .10) * w; c = mix(c, vec3(.05, .045, .085), cl * .5);
    vec2 s = vec2(az * cos(e), e) * 46.; vec2 id = floor(s), fr = fract(s) - .5; float r = hash12(id); vec2 o2 = (hash22(id) - .5) * .7; c += vec3(.9, .95, 1.) * smoothstep(.07, .0, length(fr - o2)) * step(.80, r) * (r - .79) * 9. * smoothstep(.02, .3, h) * (1. - cl); }
  o = vec4(c, 1.);
}`;

const COMMON = `
const float H = ${H.toFixed(2)}, HANG = ${HANG.toFixed(2)};
uniform sampler2D uCol, uHung, uGround, uLit, uLamp, uSkyA, uSkyB; uniform vec3 uEye, uSun; uniform vec2 uF, uR, uRes, uSize; uniform float uFocal, uHoriz, uTan, uDusk, uTime;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float sd(vec2 p){ return (texture(uGround, p / uSize).r * 255. - 128.) / 50.; }
/* is this spot in the sun? */
float inSun(vec3 p, float rough){ return smoothstep(-.06, .06, p.z - H - rough + texture(uLit, p.xy / uSize).r * uTan); }
vec3 sky(vec3 d){ vec2 u = vec2(atan(d.y, d.x) / 6.2832 + .5, sqrt(clamp(asin(clamp(d.z, 0., 1.)) / 1.5708, 0., 1.))); vec3 a = textureLod(uSkyA, u, 0.).rgb; return uDusk > 0. ? mix(a, textureLod(uSkyB, u, 0.).rgb, smoothstep(.1, 1., uDusk)) : a; }
vec3 sunColor(){ return vec3(1., .64, .32) * 7.4 * (1. - smoothstep(0., .6, uDusk)); }
vec3 skyColor(){ return mix(vec3(.42, .52, .78) * 1.3, vec3(.05, .075, .17), smoothstep(0., 1., uDusk)); }
vec3 lampColor(){ return vec3(1., .56, .20) * 1.5 * smoothstep(.45, 1., uDusk); }
vec3 hue(float x){ x = clamp(x, 0., 1.); return clamp(vec3(smoothstep(.62, .28, x) + smoothstep(.86, 1., x) * .55, smoothstep(.12, .38, x) * smoothstep(.80, .56, x), smoothstep(.5, .72, x)), 0., 1.); }
`;
const FAN = `
/* the glass A in the court: where its colours land. x runs along the light, z up, measured from the foot of the statue */
const float RED = .16, VIO = .74; const vec2 EX = vec2(.50, 1.28);
float fan(vec2 q){ return (atan(EX.y - q.y, q.x - EX.x) - RED) / (VIO - RED); }
`;

/* the same picture with nothing on it: one flat colour per ray, the way it is worked out */
const BARE = `
uniform vec2 uHalf, uSweep;
vec3 bare(float x, float slope, vec4 c, vec4 a){
  float tw = c.x, tf = slope < 0. ? -uEye.z / slope : 1e4, z = uEye.z + slope * tw, X = x / uRes.x, sh = 1. / (1. + tw * .10) * (.70 + .30 * abs(dot(c.zw, vec2(.8, .6))));
  vec3 b = tf < tw ? vec3(.30, .25, .15) * mix(.35, 1., 1. / (1. + tf * .13)) : z < H ? vec3(.07, .26, .055) * sh : vec3(.030, .075, .055) * (1.2 - slope); if (a.x < tw + .02 && a.x < tf && abs(uEye.z + slope * a.x - HANG) < uHalf.y) b = vec3(.75, .62, .34) * sh;
  float n = 48., k = floor(X * n), cx = abs(x - (k + .5) / n * uRes.x), on = tf < tw || z > H ? .16 : 1.; b += hue(k / (n - 1.)) * smoothstep(1.6, .4, cx) * on * .8;
  if (X > uSweep.y) b = vec3(.0070, .0165, .0055); return b + vec3(1.) * exp(-abs(X - uSweep.y) * uRes.x * .16) * 1.6 * step(uSweep.y, .999);
}`;
const FLAT = COMMON + BARE + `void main(){ vec2 fc = gl_FragCoord.xy; o = vec4(bare(fc.x, (fc.y - uHoriz) / uFocal, texelFetch(uCol, ivec2(fc.x, 0), 0), texelFetch(uHung, ivec2(fc.x, 0), 0)), 1.); }`;

const SCENE = COMMON + FAN + BARE + `
uniform sampler2D uLeafC, uLeafS, uStoneC, uStoneS, uSites; uniform vec2 uCourt, uAxis; uniform float uSeen[8];
${GLSL.hash}
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash12(i), hash12(i + vec2(1., 0.)), f.x), mix(hash12(i + vec2(0., 1.)), hash12(i + vec2(1., 1.)), f.x), f.y); }
vec3 slopeN(vec2 s){ s = s * 2. - 1.; return vec3(s, sqrt(max(1. - dot(s, s), .02))); }

/* clipped box: leaves with real depth, light that comes through them, and a bright rim where the sun is behind */
vec3 hedge(vec3 p, vec2 n2, float u, float t, vec3 V, out float gone){
  vec3 n = vec3(n2, 0.), g = vec3(-n2.y, n2.x, 0.); float vn_ = max(-dot(V, n), .42); vec2 along = vec2(dot(V, g), V.z) / vn_ * mix(.55, 1., smoothstep(.25, .8, -dot(V, n)));
  float foot = t / uFocal; vec2 gx = vec2(foot / max(-dot(normalize(V.xy), n2), .12), 0.) * .62, gy = vec2(0., foot) * .62; vec2 uv = vec2(u, p.z) * .5; float d = 0., cliff = 0.;
  /* walk the ray into the leaves until it is below one of them */
  int steps = t < 3.5 ? 14 : t < 8. ? 7 : 0; if (steps > 0) { float st = .064 / float(steps); for (int i = 0; i < 14; i++) { if (i >= steps) break; float h = (1. - textureGrad(uLeafS, uv + along * d * .5, gx, gy).b) * .072 - .010; if (h <= d) { cliff = smoothstep(.004, .020, d - h); float lo = d - st; for (int k = 0; k < 3; k++) { float m = (lo + d) * .5; if ((1. - textureGrad(uLeafS, uv + along * m * .5, gx, gy).b) * .072 - .010 <= m) d = m; else lo = m; } break; } d += st; } }
  uv += along * d * .5; vec4 s = textureGrad(uLeafS, uv, gx, gy); vec3 alb = textureGrad(uLeafC, uv, gx, gy).rgb; alb = alb * alb * .32;
  float z = uv.y * 2., clump = vn(vec2(u * 1.1, z * 1.3)) * .6 + vn(vec2(u * 3.1 + 7., z * 3.3)) * .4; alb *= .72 + .62 * clump; alb = mix(alb, alb * vec3(1.35, 1.12, .7), smoothstep(.55, .95, vn(vec2(u * .55 + 3., z * .7))) * .6);
  float top = H - .02 + (s.b - .5) * .09 + (vn(vec2(u * 2.6, 1.)) - .5) * .05; gone = smoothstep(top - foot, top + foot, z);
  vec3 l = slopeN(s.rg), N = normalize(g * l.x + vec3(0., 0., 1.) * l.y + n * l.z); vec3 q = vec3(p.xy + n2 * .10, z);
  float sun = inSun(q, (s.b - .5) * .30), ao = (smoothstep(.15, .85, s.b) * .75 + .25) * (1. - cliff * .6), open = mix(.26, .62, smoothstep(0., H, z)) * mix(.55, 1., smoothstep(0., .35, z));
  float back = max(dot(-N, uSun), 0.), look = max(dot(V, uSun), 0.); vec3 SC = sunColor();
  vec3 c = alb * SC * sun * (max(dot(N, uSun), 0.) * .95 + back * .22 + .05) * mix(.5, 1., ao);
  c += alb * vec3(1.6, 1.35, .35) * SC * back * sun * (.25 + pow(look, 2.) * 1.1);
  vec3 h = normalize(uSun - V); c += SC * sun * pow(max(dot(N, h), 0.), 34.) * .085 * ao;
  c += SC * vec3(.80, .86, .16) * exp(-max(top - z, 0.) * 17.) * pow(look, 3.) * .16 * (.35 + s.b) * (1. - sun * .5); /* the last leaves before the light */
  c += alb * skyColor() * open * (.62 + .38 * N.z) * ao * 1.9; c += pow(1. - max(dot(N, -V), 0.), 4.) * skyColor() * .035 * open * ao;
  float warm = inSun(vec3(p.xy + n2 * .9, .02), 0.); c += alb * SC * vec3(1., .82, .58) * warm * .075 * exp(-z * .7) * (1. - N.z * .5);
  c += alb * lampColor() * texture(uLamp, (p.xy + n2 * .16) / uSize).r * exp(-z * 1.5) * 1.1 * (1. - .6 * N.z);
  return c;
}

/* raked gravel, two layers of the same stones turned so the eye finds no pattern */
vec3 gravel(vec2 p, float t, vec3 V){
  float foot = t / uFocal; vec2 d2 = V.xy / length(V.xy), gx = vec2(-d2.y, d2.x) * foot / 1.2, gy = d2 * t * t / (uEye.z * uFocal) / 1.2;
  mat2 R = mat2(.8, .6, -.6, .8); vec2 a = p / 1.2, b = R * p / 1.31 + .37; vec4 sa = textureGrad(uStoneS, a, gx, gy), sb = textureGrad(uStoneS, b, R * gx, R * gy);
  float k = smoothstep(-.12, .12, (vn(p * 1.7) - .5) * 1.5 + (sa.b - sb.b) * .35); vec3 ca = textureGrad(uStoneC, a, gx, gy).rgb, cb = textureGrad(uStoneC, b, R * gx, R * gy).rgb; ca *= ca; cb *= cb;
  vec3 la = slopeN(sa.rg), lb = slopeN(sb.rg); la.xy = la.xy; lb.xy = lb.xy * R; vec3 alb = mix(cb, ca, k), N = normalize(mix(lb, la, k)); float h = mix(sb.b, sa.b, k), edge = sd(p);
  float fine = smoothstep(9., 2., t); N = normalize(mix(vec3(0., 0., 1.), N, .35 + .55 * fine)); alb *= .55 * (.72 + .55 * vn(p * .55 + 9.)) * (.85 + .3 * vn(p * 5.));
  float litter = smoothstep(.34, .04, edge + (vn(p * 9.) - .5) * .20); alb = mix(alb, vec3(.020, .021, .009), litter * .86);
  float sun = inSun(vec3(p, .012 * h), (textureGrad(uLeafS, vec2(dot(p, vec2(-uSun.y, uSun.x)) * .5, .3), vec2(foot + .012), vec2(foot + .012)).b - .5) * .13);
  if (uCourt.x > 0.) { vec2 q = vec2(dot(p - uCourt, uAxis), dot(p - uCourt, vec2(-uAxis.y, uAxis.x))); float over = q.x * uTan; sun *= 1. - smoothstep(.31, .25, abs(q.y)) * smoothstep(.44, .38, over - 1.25 * uTan) * step(.9, q.x) * .92; sun *= 1. - smoothstep(.31, .25, abs(q.y)) * smoothstep(.34, .42, over - .5) * smoothstep(2.7, 2.5, over) * .35 * step(.9, q.x); }
  /* a low sun: every pebble has a bright side and throws a shadow */
  float low = 1.; if (fine > 0.) { vec2 sh = uSun.xy * .020 / 1.2; low = 1. - fine * smoothstep(.02, .34, max(textureGrad(uStoneS, a + sh, gx, gy).b - sa.b, 0.) * k + max(textureGrad(uStoneS, b + R * sh, R * gx, R * gy).b - sb.b, 0.) * (1. - k)) * .8; }
  vec3 SC = sunColor(); vec3 c = alb * SC * sun * low * (max(dot(N, uSun), 0.) * 1.15 + .05); float ao = mix(.34, 1., smoothstep(-.05, 1.0, edge));
  c += alb * skyColor() * ao * (.45 + .55 * N.z) * .72; c += alb * lampColor() * texture(uLamp, p / uSize).r * (.6 + .4 * N.z);
  vec3 hv = normalize(uSun - V); c += SC * sun * low * pow(max(dot(N, hv), 0.), 26.) * .05;
  if (uCourt.x > 0.) { vec2 q = vec2(dot(p - uCourt, uAxis), dot(p - uCourt, vec2(-uAxis.y, uAxis.x))); if (q.x > .5 && q.x < 9.) { float f = fan(vec2(q.x, 0.)), w = .13 + .02 * q.x; c += alb * hue(f) * smoothstep(-.02, .06, f) * smoothstep(1.02, .94, f) * exp(-q.y * q.y / (w * w)) * 9. * (1. - smoothstep(.2, .7, uDusk)) * (.4 + .6 * low); } }
  return c;
}

/* a gilt frame around a picture of a website */
vec3 framed(vec4 a, float z, vec3 p, float t, vec3 V, vec2 n2){
  float q = z - HANG, warm = inSun(p + vec3(n2 * .05, 0.), 0.); vec3 SC = sunColor(), A = skyColor(); if (a.y > 10.) return vec3(.16, .09, .035) * (A * .5 + SC * warm * .12) * (.6 + .4 * smoothstep(-.4, .4, q));
  vec2 e = uHalf - abs(vec2(a.y, q)), s = sign(vec2(a.y, q)); float m = min(e.x, e.y), w = .055; vec3 g = vec3(-n2.y, n2.x, 0.);
  if (m > w) { vec2 uv = vec2(a.y, q) / (uHalf - w) * .5 + .5; float i = a.z; vec2 cell = vec2(mod(i, 2.), floor(i / 2.)); vec2 gx = vec2(t / uFocal / max(-dot(normalize(V.xy), n2), .15), 0.) / (uHalf - w) * .5, gy = vec2(0., t / uFocal) / (uHalf - w) * .5; vec2 sc = vec2(.5, .25);
    vec3 c = textureGrad(uSites, (cell + 1. - uv) * sc, gx * sc, gy * sc).rgb; c = pow(c, vec3(2.2)); float in1 = smoothstep(0., .05, m - w); c *= mix(.45, 1., in1) * mix(.62, .10, smoothstep(.5, 1., uDusk) * .0); c *= vec3(1.02, 1., .97); c += pow(1. + dot(V, vec3(n2, 0.)), 5.) * A * .5; return c * (1. + .35 * uSeen[int(i)] * smoothstep(.3, 1., uDusk)); }
  float x = m / w, prof = x < .34 ? mix(-.9, .2, x / .34) : x < .7 ? mix(.6, -.6, (x - .34) / .36) : .75; vec3 out2 = e.x < e.y ? g * s.x : vec3(0., 0., 1.) * s.y; vec3 N = normalize(vec3(n2, 0.) - out2 * prof), r = reflect(V, N);
  vec3 gold = vec3(1., .66, .27); return gold * (A * (.18 + .5 * max(r.z, 0.) * max(r.z, 0.)) + sky(vec3(r.xy, abs(r.z))) * .22 + SC * warm * (.05 + pow(max(dot(r, uSun), 0.), 24.) * 1.2) + lampColor() * .35 * max(-N.z, 0.)) * mix(.4, 1., smoothstep(0., .12, x) * smoothstep(1., .9, x));
}

void main(){
  vec2 fc = gl_FragCoord.xy; float slope = (fc.y - uHoriz) / uFocal, X = fc.x / uRes.x; vec2 d2 = uF + uR * (fc.x - uRes.x * .5) / uFocal; vec3 D = vec3(d2, slope), V = normalize(D);
  vec4 c = texelFetch(uCol, ivec2(fc.x, 0), 0), a = texelFetch(uHung, ivec2(fc.x, 0), 0);
  /* a wall ends where its last ray ends, but leaves stick out past the corner */
  for (int k = 0; k < 2; k++) { float s = k == 0 ? -1. : 1., big = uRes.x * .034, far1 = c.x - .35; vec4 c1 = texelFetch(uCol, ivec2(clamp(fc.x + s * big, 0., uRes.x - 1.), 0), 0); if (c1.x > min(far1, 16.)) continue;
    float lo = 0., hi = big; for (int i = 0; i < 6; i++) { float m = (lo + hi) * .5; vec4 q = texelFetch(uCol, ivec2(clamp(fc.x + s * m, 0., uRes.x - 1.), 0), 0); if (q.x < far1) { hi = m; c1 = q; } else lo = m; }
    float gap = hi * c1.x / uFocal, zz = uEye.z + slope * c1.x; if (gap > .09 || zz > H) continue; vec2 q = vec2(c1.y + s * gap, zz); float r = textureLod(uLeafS, q * .5, clamp(log2(c1.x) - .5, 0., 5.)).b; if (gap < (r - .52) * .17) { c = vec4(c1.x, q.x, c1.zw); break; } }
  float tw = c.x, tf = slope < 0. ? -uEye.z / slope : 1e4, t = min(tw, tf), z = uEye.z + slope * tw; vec3 col, S = sky(V);
  float art = a.x < tw + .02 && a.x < tf && abs(uEye.z + slope * a.x - HANG) < uHalf.y ? 1. : 0.;
  if (art > .5) { t = a.x; vec3 p = uEye + D * t; vec2 n = texelFetch(uHung, ivec2(fc.x, 0), 0).z >= 0. ? c.zw : c.zw; col = framed(a, p.z, p, t, V, n); }
  else if (tf < tw) { col = gravel(uEye.xy + d2 * tf, tf, V); }
  else {
    float gone = 1.; vec3 h = z < H + .12 ? hedge(uEye + D * tw, c.zw, c.y, tw, V, gone) : vec3(0.);
    if (abs(a.w) < 5. && gone < 1.) { vec2 q = max(abs(vec2(a.w, z - HANG + .07)) - uHalf * vec2(1., .96), 0.); h *= 1. - .72 * exp(-length(q) * 9.); }
    float m = dot(V, uSun); vec3 disc = vec3(1., .74, .42) * (smoothstep(.99982, .99992, m) * 60. + pow(max(m, 0.), 900.) * 3.) * (1. - smoothstep(0., .35, uDusk));
    col = mix(h, S + disc, gone); if (gone > .5) t = 60.;
  }
  /* air */
  float T = exp(-t * .016); vec3 far = mix(sky(normalize(vec3(d2, .05))), vec3(.36, .30, .30), .35) * mix(.55, 1., uDusk); if (t < 59.) col = mix(far * .8, col, T);
  if (X > uSweep.x - .01) col = mix(col, bare(fc.x, slope, texelFetch(uCol, ivec2(fc.x, 0), 0), a), smoothstep(.0, .012, X - uSweep.x)) + vec3(1., .9, .6) * exp(-abs(X - uSweep.x) * uRes.x * .22) * .9 * step(.001, uSweep.x) * step(uSweep.x, .999);
  o = vec4(max(col, 0.), 1.);
}`;

/* light in the air: walk along the line of sight and ask at every step whether the sun gets there */
const HAZE = COMMON + `
void main(){
  vec2 fc = gl_FragCoord.xy / vec2(textureSize(uCol, 0).x, 1.); vec2 px = gl_FragCoord.xy * 3.; float slope = (px.y - uHoriz) / uFocal; vec2 d2 = uF + uR * (px.x - uRes.x * .5) / uFocal; vec3 D = vec3(d2, slope); float len = length(D);
  float tw = texelFetch(uCol, ivec2(clamp(px.x, 0., uRes.x - 1.), 0), 0).x, tf = slope < 0. ? -uEye.z / slope : 1e4, t = min(tw, tf); if (tf > tw && uEye.z + slope * tw > H) t = min(t + 8., 40.); t = min(t, 34.);
  float j = ign(gl_FragCoord.xy), s = 0.; const float N = 20.; for (float i = 0.; i < N; i++) { float a = (i + j) / N; float q = a * a * t; vec3 p = uEye + D * q; if (p.z > H + 1.6) break; s += (p.z > H ? 1. : inSun(p, 0.)) * 2. * a * t / N * exp(-p.z * .35 - q * .05); }
  float m = dot(D / len, uSun), g = .70, ph = (1. - g * g) / pow(1. + g * g - 2. * g * m, 1.5) * .0796 + .030; o = vec4(sunColor() * vec3(1., .84, .62) * s * len * ph * .026, 1.);
}`;

/* the glass A: a ray goes in, bends, and comes out as three slightly different ones */
const GLASS = COMMON + FAN + `
uniform sampler2D uLeafC, uStoneC; uniform vec2 uCourt, uAxis; const float B = 1.17, A = 2.12, DP = .27, PL = .40;
vec3 nn[5]; float dd[5];
bool body(vec3 r, vec3 d, out float t0, out float t1, out vec3 n0){ t0 = -1e4; t1 = 1e4; for (int i = 0; i < 5; i++) { float a = dot(nn[i], d), b = dd[i] - dot(nn[i], r); if (abs(a) < 1e-6) { if (b < 0.) return false; continue; } float t = b / a; if (a < 0.) { if (t > t0) { t0 = t; n0 = nn[i]; } } else t1 = min(t1, t); } return t1 > max(t0, 0.); }
vec3 world(vec3 q){ return vec3(uCourt + uAxis * q.x + vec2(-uAxis.y, uAxis.x) * q.y, q.z + PL); }
vec3 dirW(vec3 q){ return vec3(uAxis * q.x + vec2(-uAxis.y, uAxis.x) * q.y, q.z); }
vec3 around(vec3 ro, vec3 rd){
  float h = max(length(rd.xy), 1e-4); vec2 d = rd.xy / h; float t = 0., s; for (int i = 0; i < 22; i++) { s = sd(ro.xy + d * t); if (s < .02 || t > 30.) break; t += max(s, .04); }
  float z = ro.z + rd.z / h * t; if (z > H) return sky(rd); vec3 SC = sunColor();
  if (z < 0.) { float k = -ro.z / rd.z * h; vec2 p = ro.xy + d * k; vec3 c = textureLod(uStoneC, p / 1.2, 2.5).rgb; c *= c * .55; return c * (skyColor() * .7 + SC * inSun(vec3(p, 0.), 0.) * .36 + lampColor() * textureLod(uLamp, p / uSize, 0.).r); }
  vec2 p = ro.xy + d * t; vec3 c = textureLod(uLeafC, vec2(p.x + p.y, z) * .5, 2.5).rgb; c = c * c * .32; return c * (skyColor() * mix(.5, 1.1, z / H) + SC * inSun(vec3(p - d * .1, z), 0.) * .5 + lampColor() * textureLod(uLamp, (p - d * .16) / uSize, 0.).r * exp(-z * 1.5) * 1.1);
}
void main(){
  vec2 fc = gl_FragCoord.xy; float slope = (fc.y - uHoriz) / uFocal; vec2 d2 = uF + uR * (fc.x - uRes.x * .5) / uFocal; vec3 D = vec3(d2, slope); float len = length(D), tw = texelFetch(uCol, ivec2(fc.x, 0), 0).x, tf = slope < 0. ? -uEye.z / slope : 1e4, end = min(tw, tf); if (uEye.z + slope * tw > H) end = tf;
  vec2 rel = uEye.xy - uCourt; vec3 ro = vec3(dot(rel, uAxis), dot(rel, vec2(-uAxis.y, uAxis.x)), uEye.z), rd = vec3(dot(d2, uAxis), dot(d2, vec2(-uAxis.y, uAxis.x)), slope); vec3 add = vec3(0.), col = vec3(0.); float cover = 0.; float day = 1. - smoothstep(.1, .6, uDusk), front = 1e4;
  float L = length(vec2(A, B)); nn[0] = vec3(0., 0., -1.); dd[0] = 0.; nn[1] = vec3(A, 0., B) / L; dd[1] = A * B / L; nn[2] = vec3(-A, 0., B) / L; dd[2] = dd[1]; nn[3] = vec3(0., 1., 0.); dd[3] = DP; nn[4] = vec3(0., -1., 0.); dd[4] = DP;
  vec3 r0 = ro - vec3(0., 0., PL), R = rd / len; float t0, t1; vec3 n0;
  if (body(r0, R, t0, t1, n0) && t0 > 0. && t0 / len < end) {
    front = t0 / len; vec3 p = r0 + R * t0; float m1 = 1e4, m2 = 1e4; for (int i = 0; i < 5; i++) { float q = dd[i] - dot(nn[i], p); if (q < m1) { m2 = m1; m1 = q; } else m2 = min(m2, q); }
    float F = .04 + .96 * pow(1. - max(dot(-R, n0), 0.), 5.); vec3 rf = reflect(R, n0); col = around(world(p), dirW(rf)) * F; vec3 thr = vec3(0.);
    for (int k = 0; k < 3; k++) { float ior = 1.50 + float(k) * .030; vec3 q = p, v = refract(R, n0, 1. / ior); float run = 0.; vec3 w = vec3(0.); float glow = 0.;
      for (int b = 0; b < 4; b++) { float best = 1e4; vec3 nb = vec3(0.); for (int i = 0; i < 5; i++) { float a = dot(nn[i], v); if (a > 1e-5) { float t = (dd[i] - dot(nn[i], q)) / a; if (t < best && t > -1e-4) { best = t; nb = nn[i]; } } } q += v * best; run += best; float s1 = 1e4, s2 = 1e4; for (int i = 0; i < 5; i++) { float z = dd[i] - dot(nn[i], q); if (z < s1) { s2 = s1; s1 = z; } else s2 = min(s2, z); } glow += exp(-s2 * 60.) * .5; vec3 e = refract(v, -nb, ior); if (dot(e, e) > 0.) { w = nb.z < -.5 ? vec3(.10, .09, .075) * skyColor() * 2. : around(world(q), dirW(e)); break; } v = reflect(v, -nb); }
      w = w * exp(-run * vec3(.16, .05, .07)) + (skyColor() * .35 + lampColor() * exp(-q.z * 1.1) * .9) * glow; if (k == 0) col.r += w.r * (1. - F); else if (k == 1) col.g += w.g * (1. - F); else col.b += w.b * (1. - F); }
    col += (skyColor() * .8 + sunColor() * .10 * inSun(world(p), 0.)) * exp(-m2 * 75.) * .8; col += lampColor() * exp(-p.z * 1.1) * (.05 + exp(-m2 * 60.) * 1.5); col += sunColor() * pow(max(dot(dirW(rf), uSun), 0.), 260.) * 4.; cover = 1.;
  }
  /* the plinth */
  vec3 bmin = vec3(-1.42, -.40, 0.), bmax = vec3(1.42, .40, PL), i1 = (bmin - ro) / rd, i2 = (bmax - ro) / rd, lo = min(i1, i2), hi = max(i1, i2); float a0 = max(max(lo.x, lo.y), lo.z), a1 = min(min(hi.x, hi.y), hi.z);
  if (a1 > a0 && a0 > 0. && a0 < end && a0 < front) { front = a0; vec3 p = ro + rd * a0; vec3 n = a0 == lo.z ? vec3(0., 0., 1.) : a0 == lo.y ? vec3(0., -sign(rd.y), 0.) : vec3(-sign(rd.x), 0., 0.); vec3 N = dirW(n); vec2 uv = a0 == lo.z ? p.xy : a0 == lo.y ? p.xz : p.yz; vec3 alb = textureLod(uStoneC, uv * 2.2, 3.).rgb; alb = mix(vec3(.44, .40, .33), alb * alb, .30); vec3 P = vec3(uCourt + uAxis * p.x + vec2(-uAxis.y, uAxis.x) * p.y, p.z);
    vec3 ed = min(p - bmin, bmax - p); float e1 = a0 == lo.z ? min(ed.x, ed.y) : a0 == lo.y ? min(ed.x, ed.z) : min(ed.y, ed.z); col = alb * (skyColor() * (.45 + .4 * n.z) * mix(.45, 1., smoothstep(0., .4, p.z)) + sunColor() * inSun(P + N * .05, 0.) * max(dot(N, uSun), 0.) + lampColor() * texture(uLamp, P.xy / uSize).r * .3) * (1. + .5 * exp(-e1 * 90.)); if (a0 == lo.z && abs(p.y) < DP && abs(p.x) < B) col *= .8; cover = 1.; }
  /* one white ray in, every colour out, both drawn in the evening air */
  if (day > 0.) {
    float ty = -ro.y / rd.y; if (ty > 0. && ty < end) { vec2 q = ro.xz + rd.xz * ty; float f = fan(q), r = length(q - EX), sh = min(.07 / max(abs(rd.y) / len, .02), .8); if (q.x > EX.x && q.y > 0.) add += hue(f) * smoothstep(-.01, .05, f) * smoothstep(1.01, .95, f) * sh * 1.9 / (.30 + r * .55) * (cover > .5 && ty > front ? .55 : 1.) * smoothstep(.0, .12, r); }
    vec3 E = vec3(-.52, 0., 1.36), dl = normalize(vec3(-1., 0., .36)); for (int s = 0; s < 2; s++) { vec3 a = E, b = s == 0 ? dl : normalize(vec3(EX.x, 0., EX.y) - E); float ln = s == 0 ? 9. : length(vec3(EX.x, 0., EX.y) - E); vec3 w = ro - a; float B1 = dot(R, b), D0 = dot(R, w), E0 = dot(b, w), dn = max(1. - B1 * B1, 1e-4), tc = (B1 * E0 - D0) / dn, sc = clamp((E0 - B1 * D0) / dn, 0., ln); tc = max(dot(a + b * sc - ro, R), 0.); if (tc / len < end) { float d = length(ro + R * tc - a - b * sc), wd = .010 + tc / uFocal * .7; add += vec3(1., .93, .80) * (smoothstep(wd, wd * .35, d) * 1.7 + .0011 / (d * d + .0022)) * (s == 0 ? smoothstep(9., 2., sc) : .8); } }
    add *= day;
  }
  o = vec4(col * cover + add, cover);
}`;

/* pollen in the sun, and when the sun has gone, a few fireflies */
const MOTE_V = `precision highp sampler2D;` + COMMON + `out vec4 v; float h1(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
void main(){
  float i = float(gl_VertexID); vec3 s = vec3(h1(i + 1.), h1(i * 1.7 + 3.), h1(i * 2.3 + 7.)), w = vec3(sin(uTime * .31 + i), cos(uTime * .27 + i * 1.3), sin(uTime * .23 + i * .7)) * .22 + vec3(.06, .04, .02) * uTime;
  vec3 p = vec3(mod(s.xy * 9. + w.xy - uEye.xy, 9.) - 4.5 + uEye.xy, mod(s.z * 2.7 + w.z, 2.7) + .08); vec2 d = p.xy - uEye.xy; float t = dot(d, uF), x = dot(d, uR) / t * uFocal + uRes.x * .5; gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; v = vec4(0.);
  if (t < .5 || x < 0. || x >= uRes.x || texelFetch(uCol, ivec2(x, 0), 0).x < t) return; float edge = smoothstep(4.4, 3.4, length(d)), m = max(dot(normalize(vec3(d, p.z - uEye.z)), uSun), 0.);
  float fly = step(h1(i * 3.1), .10) * smoothstep(.5, 1., uDusk) * pow(max(sin(uTime * (.9 + s.x) + i * 5.), 0.), 6.); v.rgb = sunColor() * inSun(p, 0.) * (.016 + .11 * pow(m, 5.)) * edge + vec3(.75, 1., .22) * fly * 5. * edge;
  gl_Position = vec4(x / uRes.x * 2. - 1., ((p.z - uEye.z) / t * uFocal + uHoriz) / uRes.y * 2. - 1., 0., 1.); float px = (.006 + .007 * s.z + .05 * step(.001, fly) + .010 * smoothstep(1.6, .5, t)) / t * uFocal; gl_PointSize = clamp(px, 1.5, 22.); v.a = min(1., px / 1.5) * mix(1., .25, smoothstep(4., 18., px)); }`;
const MOTE_F = `in vec4 v; void main(){ float r = length(gl_PointCoord - .5) * 2.; o = vec4(v.rgb * v.a * (exp(-r * r * 5.) - .0067) * smoothstep(1., .8, r) * 1.6, 0.); }`;

const DOWN = `uniform sampler2D uT, uHaze; uniform vec2 uRes, uTx; uniform float uFirst; void main(){ vec2 u = gl_FragCoord.xy / uRes; vec3 s = vec3(0.); for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) s += min(texture(uT, u + (vec2(x, y) - .5) * uTx * 2.).rgb, vec3(30.)); s *= .25; if (uFirst > .5) { s += texture(uHaze, u).rgb; float l = max(s.r, max(s.g, s.b)); s *= smoothstep(.9, 3.2, l); } o = vec4(s, 1.); }`;
const BLUR = `uniform sampler2D uT; uniform vec2 uD, uRes; void main(){ vec2 u = gl_FragCoord.xy / uRes; vec3 s = texture(uT, u).rgb * .204; s += (texture(uT, u + uD * 1.407).rgb + texture(uT, u - uD * 1.407).rgb) * .304; s += (texture(uT, u + uD * 3.294).rgb + texture(uT, u - uD * 3.294).rgb) * .094; o = vec4(s, 1.); }`;
const POST = `uniform sampler2D uT, uHaze, uG1, uG2; uniform vec2 uRes; uniform vec4 uShade; uniform vec2 uNext; uniform float uTime, uBar, uClean; ${GLSL.hash}${GLSL.tone}
/* smooth the stair steps on hard edges */
vec3 T(vec2 u){ vec3 c = textureLod(uT, u, 0.).rgb; return c / (1. + max(c.r, max(c.g, c.b))); }
vec3 clean(vec2 u){ vec2 e = 1. / uRes; vec3 w = vec3(.3, .59, .11), m = T(u); float a = dot(T(u + e * vec2(-1., -1.)), w), b = dot(T(u + e * vec2(1., -1.)), w), c = dot(T(u + e * vec2(-1., 1.)), w), d = dot(T(u + e), w), M = dot(m, w), lo = min(M, min(min(a, b), min(c, d))), hi = max(M, max(max(a, b), max(c, d)));
  if (hi - lo > .05) { vec2 g = vec2(-((a + b) - (c + d)), (a + c) - (b + d)); g = clamp(g / (min(abs(g.x), abs(g.y)) + max((a + b + c + d) * .03125, .004)), -6., 6.) * e; vec3 A = .5 * (T(u - g / 6.) + T(u + g / 6.)), B = A * .5 + .25 * (T(u - g * .5) + T(u + g * .5)); float l = dot(B, w); m = l < lo || l > hi ? A : B; }
  return m / max(1. - max(m.r, max(m.g, m.b)), .004); }
void main(){ vec2 u = gl_FragCoord.xy / uRes, hx = .9 / vec2(textureSize(uHaze, 0)); vec3 h = (texture(uHaze, u + hx * vec2(1., .4)).rgb + texture(uHaze, u + hx * vec2(-.4, 1.)).rgb + texture(uHaze, u + hx * vec2(-1., -.4)).rgb + texture(uHaze, u + hx * vec2(.4, -1.)).rgb) * .25;
  vec3 c = clean(u) + h + texture(uG1, u).rgb * .16 + texture(uG2, u).rgb * .20; vec2 v = u - .5; c *= 1. - dot(v, v) * .55;
  c = aces(c * .92); c = srgb(c); c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.06);
  /* quiet corners for the words */
  if (uClean < .5) { vec2 q = (u - uShade.xy) / uShade.zw; c *= mix(uShade.z > 2. ? .42 : .48, 1., smoothstep(.2, 1.25, length(max(q, 0.)))); q = vec2(1. - u.x, u.y) / uNext; c *= mix(.42, 1., smoothstep(.55, 1.5, length(q))); c *= mix(vec3(.40, .45, .58), vec3(1.), smoothstep(uBar * .25, uBar * 2.3, 1. - u.y)); } o = vec4(c + (hash12(gl_FragCoord.xy + fract(uTime) * 61.) - .5) / 200., 1.); }`;

/* pictures are unpacked away from the page's own thread, so that nothing stands still meanwhile */
const picture = async (src, more) => { const r = await fetch(src); if (!r.ok) throw new Error('missing ' + src); return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...more }); };
const blank = () => { const c = new OffscreenCanvas(1024, 640), x = c.getContext('2d'); x.fillStyle = '#d9d2bf'; x.fillRect(0, 0, 1024, 640); return createImageBitmap(c); };
const breath = () => new Promise((ok) => setTimeout(ok, 24));
/* waits until the graphics chip has caught up; asking it anything earlier would stop the page */
const settle = async (gl) => { const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); for (let i = 0; i < 900 && gl.getSyncParameter(f, gl.SYNC_STATUS) !== gl.SIGNALED; i++) await new Promise((ok) => setTimeout(ok, 10)); gl.deleteSync(f); };

/* ================================================================ the room */
start(async () => {
  const { ui, sound, hint } = room(); window.__ready = false;
  const stage = new Stage({ dpr: 2, budget: 3.4, min: 0.4 }), gl = context(stage.canvas), cv = stage.canvas, P = stage.pointer, clean = params.has('clean');
  cv.setAttribute('aria-label', 'A walk through a hedge maze. Arrow keys walk and turn.'); cv.tabIndex = 0; cv.style.cursor = 'grab';
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic'), dir = '../assets/raycast/';
  const soften = (t, v = 8) => { gl.bindTexture(gl.TEXTURE_2D, t.tex); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, v); return t; };
  /* the plan is small, so the rays can start at once; leaves, light and pictures follow while they are already running */
  const [maze, groundImg] = await Promise.all([fetch(dir + 'maze.json').then((r) => r.json()), picture(dir + 'ground.png')]);
  const W = groundImg.width, HH = groundImg.height, SIZE = [W / PXM, HH / PXM], tile = async (f) => { const img = await picture(dir + f + '.webp', { imageOrientation: 'flipY' }); await breath(); return soften(texture(gl, img, { mip: true, wrap: gl.REPEAT })); }, T = { ground: texture(gl, groundImg) };

  /* the same plan for the feet */
  const sdf = (() => { const c = document.createElement('canvas'); c.width = W; c.height = HH; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(groundImg, 0, 0); const d = x.getImageData(0, 0, W, HH).data, f = new Float32Array(W * HH); for (let i = 0; i < f.length; i++) f[i] = (d[i * 4] - 128) / 50; return f; })();
  const sd = (x, y) => { const u = clamp(x * PXM - .5, 0, W - 1.001), v = clamp(y * PXM - .5, 0, HH - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * W + i; return (sdf[k] * (1 - a) + sdf[k + 1] * a) * (1 - b) + (sdf[k + W] * (1 - a) + sdf[k + W + 1] * a) * b; };
  const pics = maze.art.map((a) => ({ ...a, info: SITES[a.name], found: 0 }));

  /* every hedge as short straight pieces, with the distance walked along them */
  const segs = []; let run = 0; for (const l of maze.lines) { const n = l.length / 2, first = segs.length, from = run, pt = (i) => [l[(i % n) * 2], l[(i % n) * 2 + 1]]; const [a, b] = [pt(0), pt(1)], ln = Math.hypot(b[0] - a[0], b[1] - a[1]), ok = sd((a[0] + b[0]) / 2 + (b[1] - a[1]) / ln * .3, (a[1] + b[1]) / 2 - (b[0] - a[0]) / ln * .3) > 0; for (let i = 0; i < n; i++) { let p = pt(i), q = pt(i + 1); if (!ok) { p = pt(n - i); q = pt(n - i - 1 + n); } const s = Math.hypot(q[0] - p[0], q[1] - p[1]); if (s < 1e-4) continue; segs.push([...p, ...q, run, s, 1]); run += s; } const len = run - from, fit = Math.max(1, Math.round(len / 2)) * 2 / len; for (let i = first; i < segs.length; i++) { segs[i][4] = from + (segs[i][4] - from) * fit; segs[i][6] = fit; } run = from + len * fit + 3.7; }
  const N = segs.length, segData = new Float32Array(N * 8); segs.forEach((s, i) => { segData.set(s.slice(0, 4), i * 4); segData.set([s[4], s[5], s[6], 0], (N + i) * 4); }); const segTex = texture(gl, null, { w: N, h: 2, format: 'rgba32f', filter: gl.NEAREST, data: segData });

  const prog = (f) => new Program(gl, f), G1 = { cast: prog(CAST), hung: prog(HUNG), lit: prog(LIT), flat: prog(FLAT), down: prog(DOWN), blur: prog(BLUR), post: prog(POST), mote: new Program(gl, MOTE_F, MOTE_V) };
  /* the four long programs are built in the background where the browser can do that */
  const KHR = gl.getExtension('KHR_parallel_shader_compile'), slow = Object.entries({ sky: SKY, haze: HAZE, glass: GLASS, scene: SCENE }).map(([name, fs]) => { const p = gl.createProgram(); for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, HEAD + fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); } gl.linkProgram(p); return { name, fs, p }; });
  const compiled = () => !KHR || slow.every((s) => gl.getProgramParameter(s.p, KHR.COMPLETION_STATUS_KHR));
  /* the eight pictures share one sheet */
  let sheetTex = null, full = false; const dress = async () => {
    const sites = pics.map((p) => picture(`../assets/sites/${p.name}.webp`, { resizeWidth: 1024, resizeHeight: 640, resizeQuality: 'high' }).catch(blank)), names = { leafC: 'leaf-color', leafS: 'leaf-shape', stoneC: 'stone-color', stoneS: 'stone-shape' }; for (const k in names) T[k] = await tile(names[k]);
    const sheet = texture(gl, null, { w: 2048, h: 2560 }); for (let i = 0; i < sites.length; i++) { const m = await sites[i]; gl.bindTexture(gl.TEXTURE_2D, sheet.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, (i % 2) * 1024, (i >> 1) * 640, gl.RGBA, gl.UNSIGNED_BYTE, m); m.close(); if (i % 2) await breath(); }
    gl.bindTexture(gl.TEXTURE_2D, sheet.tex); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); sheetTex = soften(sheet);
  };
  const dressed = dress().then(() => { dressed.done = true; }); await settle(gl); await warm();
  const lit = target(gl, W * 2, HH * 2, { format: 'r16f' }); pass(gl, G1.lit, { uGround: T.ground, uSize: SIZE, uSun: S2, uRes: [W * 2, HH * 2] }, lit);
  const wrapX = (t) => { gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); return t; }, skyA = wrapX(target(gl, 2048, 512)), skyB = wrapX(target(gl, 2048, 512));
  let lampMap = target(gl, 4, 4, { format: 'r16f' }), lamps = null;
  const lightUp = () => { if (lamps) return; const r = rng(7), out = []; for (let i = 0, next = 1; i < N && out.length < 64; i++) { const s = segs[i]; while (next < s[4] + s[5] && out.length < 64) { const k = (next - s[4]) / s[5]; if (k >= 0) { const x = s[0] + (s[2] - s[0]) * k + s[3 - 0] * 0, y = s[1] + (s[3] - s[1]) * k, nx = (s[3] - s[1]) / s[5], ny = -(s[2] - s[0]) / s[5]; const q = [x + nx * .2, y + ny * .2]; if (sd(...q) > .08 && !out.some((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) < 3.2)) out.push(q); } next += 5.2 + r() * 1.5; } } lamps = out; lampMap = target(gl, W, HH, { format: 'r16f' }); const p = prog(LAMP), flat = new Float32Array(128); out.forEach((o, i) => flat.set(o, i * 2)); pass(gl, p, { uGround: T.ground, uSize: SIZE, uRes: [W, HH], uL: flat, uN: out.length }, lampMap); };

  const finish = () => { for (const s of slow) { if (!gl.getProgramParameter(s.p, gl.LINK_STATUS)) { G1[s.name] = prog(s.fs); continue; } const P0 = (G1[s.name] = Object.create(Program.prototype)); Object.assign(P0, { gl, p: s.p, u: {} }); let unit = 0; for (let i = 0, n = gl.getProgramParameter(s.p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(s.p, i); P0.u[a.name.replace('[0]', '')] = { loc: gl.getUniformLocation(s.p, a.name), type: a.type, size: a.size, unit: a.type === gl.SAMPLER_2D ? unit++ : -1 }; } }
    pass(gl, G1.sky, { uRes: [2048, 512], uSun: SUN, uNight: 0 }, skyA); pass(gl, G1.sky, { uRes: [2048, 512], uSun: SUN, uNight: 1 }, skyB); full = true; window.__ready = true; };
  if (CAP) { await dressed; finish(); }

  /* ---------------------------------------------------------------- targets */
  let R = null, pw = 0, ph = 0, still = null, PS = 1; const V = { focal: 800, horiz: .5, tall: false, shade: [0, 0, 1, 1], bar: .1 };
  const resize = (w, h) => {
    const cw = cv.width, ch = cv.height; if (R) for (const t of Object.values(R)) t.free?.(); const hw = Math.ceil(cw / 3), hh = Math.ceil(ch / 3), q = [cw >> 2, ch >> 2], e = [cw >> 4, ch >> 4];
    R = { col: target(gl, cw, 1, { format: 'rgba32f', filter: gl.NEAREST }), hung: target(gl, cw, 1, { format: 'rgba32f', filter: gl.NEAREST }), scene: target(gl, cw, ch), haze: target(gl, hw, hh), a: target(gl, ...q), b: target(gl, ...q), c: target(gl, ...e), d: target(gl, ...e) };
    V.tall = h > w * 1.05; V.focal = ch / 2 / Math.tan((V.tall ? 80 : 57) * Math.PI / 360); const lab = document.querySelector('.label')?.getBoundingClientRect(); V.shade = lab && lab.height ? [lab.right / w * (V.tall ? 1 : .62), 1 - lab.top / h, V.tall ? 4 : .34, V.tall ? .16 : .30] : [0, 0, .001, .001]; V.bar = 118 / h; V.next = [230 / w, 125 / h]; V.horiz = V.tall ? .56 : .52; layoutPlan();
  };

  /* ---------------------------------------------------------------- the plan */
  const plan = el('canvas', { className: 'cast-plan', role: 'img' }); plan.setAttribute('aria-label', 'The plan: three letters, with you in it'); const count = el('p', { className: 'cast-count', 'aria-live': 'polite' }), link = el('a', { className: 'cast-visit', target: '_blank', rel: 'noopener', hidden: true }), bare = el('button', { type: 'button', className: 'chip', ariaPressed: 'false', onclick: () => { raw = !raw; bare.setAttribute('aria-pressed', raw); sound.tone({ f: raw ? 520 : 660, d: .12, g: .1 }); } }, 'Show the rays');
  ui.className = 'cast'; ui.append(link, el('div', { className: 'cast-dock' }, plan, el('div', { className: 'cast-side' }, count, bare))); let raw = false;
  const px = plan.getContext('2d'), trail = [];
  function layoutPlan() { const w = V.tall ? clamp(stage.w - 164, 150, 300) : stage.h < 520 ? 176 : 300, d = Math.min(devicePixelRatio || 1, 2); pw = w; ph = Math.round(w * SIZE[1] / SIZE[0]); if (still && plan.width === Math.round(w * d)) return; plan.width = Math.round(w * d); plan.height = Math.round(ph * d); plan.style.width = w + 'px'; plan.style.height = ph + 'px'; PS = plan.width / SIZE[0];
    still = document.createElement('canvas'); still.width = plan.width; still.height = plan.height; const x = still.getContext('2d'); x.scale(PS, PS); const loop = () => { x.beginPath(); for (const l of maze.lines) { for (let i = 0; i < l.length; i += 2) i ? x.lineTo(l[i], l[i + 1]) : x.moveTo(l[0], l[1]); x.closePath(); } };
    /* hedges are what lies between the letters' outline and the paths */
    loop(); x.fillStyle = '#efe4c4'; x.fill('evenodd'); x.lineWidth = .9; x.lineJoin = 'round'; x.strokeStyle = '#4f8a35'; x.globalCompositeOperation = 'destination-over'; loop(); x.lineWidth = 1.75; x.stroke(); }
  stage.onResize(resize);
  const NR = 56, rays = new Float32Array(NR); const castOne = (ox, oy, dx, dy) => { let best = 60; for (let i = 0; i < N; i++) { const s = segs[i], ax = s[0] - ox, ay = s[1] - oy, ex = s[2] - s[0], ey = s[3] - s[1], c = dx * ey - dy * ex; if (c > -1e-9 && c < 1e-9) continue; const t = (ax * ey - ay * ex) / c; if (t <= 0 || t >= best) continue; const k = (ax * dy - ay * dx) / c; if (k >= 0 && k <= 1) best = t; } return best; };
  const inks = Array.from({ length: NR }, (_, i) => roomHex(i, NR));
  const drawPlan = (sweep) => {
    const w = plan.width, h = plan.height, f = [Math.cos(me.yaw), Math.sin(me.yaw)], half = cv.width / 2 / V.focal; px.setTransform(1, 0, 0, 1, 0, 0); px.clearRect(0, 0, w, h); px.drawImage(still, 0, 0); px.setTransform(PS, 0, 0, PS, 0, 0);
    px.fillStyle = 'rgb(70 110 45 / .55)'; for (let i = 0; i < trail.length; i += 2) { px.beginPath(); px.arc(trail[i], trail[i + 1], .22, 0, 7); px.fill(); }
    px.lineWidth = Math.max(.16, 1.1 / PS); for (let i = 0; i < NR; i++) { const s = (i + .5) / NR; if (s > sweep) break; const k = (s * 2 - 1) * half, dx = f[0] - f[1] * k, dy = f[1] + f[0] * k; rays[i] = castOne(me.x, me.y, dx, dy); px.strokeStyle = inks[i]; px.globalAlpha = .95; px.beginPath(); px.moveTo(me.x, me.y); px.lineTo(me.x + dx * rays[i], me.y + dy * rays[i]); px.stroke(); } px.globalAlpha = 1;
    for (const p of pics) { px.save(); px.translate(p.x + p.nx * .15, p.y + p.ny * .15); px.rotate(Math.atan2(p.ny, p.nx)); px.fillStyle = p.found ? '#e4572e' : '#24421b'; px.fillRect(-.25, -1.15, .95, 2.3); px.restore(); }
    px.fillStyle = '#fff'; px.strokeStyle = '#14240f'; px.lineWidth = .42; px.beginPath(); px.arc(me.x, me.y, .95, 0, 7); px.fill(); px.stroke();
  };

  /* ---------------------------------------------------------------- walking */
  const route = []; for (let i = 0; i < maze.route.length; i += 2) route.push([maze.route[i], maze.route[i + 1]]); const along = [0]; for (let i = 1; i < route.length; i++) along.push(along[i - 1] + Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1])); const total = along[along.length - 1];
  const onRoute = (s) => { s = ((s % total) + total) % total; let lo = 0, hi = along.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (along[m] <= s) lo = m; else hi = m; } const k = (s - along[lo]) / (along[hi] - along[lo] || 1); return [lerp(route[lo][0], route[hi][0], k), lerp(route[lo][1], route[hi][1], k)]; };
  const stops = maze.marks.map((m) => { let best = 1e9, at = 0; route.forEach((p, i) => { const d = Math.hypot(p[0] - m.x, p[1] - m.y); if (d < best) { best = d; at = along[i]; } }); return { s: at, pic: pics.find((p) => p.name === m.name) }; });
  const near = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  const me = { x: route[0][0], y: route[0][1], yaw: SA + .02, pitch: -.02, v: 0, side: 0, bob: 0, s: 0, wait: 0 }, keys = new Set(); let pilot = true, idle = 0, held = 0, walk = false, moved = 0, goal = null, dusk = 0, over = false, lastStop = -1, shown = null, step = 0, sweepT = 0, bareX = 1, tip = 0;
  { me.s = 3; const a = onRoute(me.s), b = onRoute(me.s + 1.2); [me.x, me.y] = a; me.yaw = Math.atan2(b[1] - a[1], b[0] - a[0]); }
  const takeOver = () => { idle = 0; if (!pilot) return; pilot = false; for (const p of pics) p.found = 0; trail.length = 0; shown = null; tell(); };
  const tell = () => { const n = pics.filter((p) => p.found).length; count.textContent = over ? (V.tall ? 'All 8 found' : 'All eight found') : pilot ? (V.tall ? 'Find all 8' : 'Eight pictures to find') : `${n} of 8 found`; }; tell();
  const slide = (dx, dy) => { me.x += dx; me.y += dy; for (let k = 0; k < 3; k++) { const d = sd(me.x, me.y), r = .44; if (d < r) { const e = .06, gx = sd(me.x + e, me.y) - sd(me.x - e, me.y), gy = sd(me.x, me.y + e) - sd(me.x, me.y - e), l = Math.hypot(gx, gy) || 1; me.x += gx / l * (r - d); me.y += gy / l * (r - d); } } const qx = me.x - STATUE[0], qy = me.y - STATUE[1], a = qx * AXIS[0] + qy * AXIS[1], b = -qx * AXIS[1] + qy * AXIS[0]; if (Math.abs(a) < 1.9 && Math.abs(b) < 1.05) { const s = b < 0 ? -1 : 1; me.x += -AXIS[1] * (s * 1.05 - b); me.y += AXIS[0] * (s * 1.05 - b); } };
  const seen = (p, far = 60) => { const dx = p.x - me.x, dy = p.y - me.y, d = Math.hypot(dx, dy); if (d > far || (dx * p.nx + dy * p.ny) > -.1) return 0; const t = castOne(me.x, me.y, dx / d, dy / d); return t > d - .3 ? d : 0; };

  addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('#how:popover-open')) return; const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (/^(Arrow|[wasdqe]$)/.test(k)) { e.preventDefault(); takeOver(); goal = null; keys.add(k); } if (k === 'Enter' && shown && e.target === cv) { link.click(); } if (k === 'r' && !e.target.closest('button,a,input')) bare.click(); });
  addEventListener('keyup', (e) => keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key)); addEventListener('blur', () => keys.clear());
  const footprint = (x, y) => { const sx = (x - stage.w / 2) * stage.pr / V.focal, sl = ((stage.h - y) * stage.pr - horizon()) / V.focal, f = [Math.cos(me.yaw), Math.sin(me.yaw)], d = [f[0] - f[1] * sx, f[1] + f[0] * sx]; return { d, sl }; };
  const horizon = () => cv.height * V.horiz + me.pitch * V.focal;
  const onPicture = (x, y) => { const { d, sl } = footprint(x, y); let best = null; for (const p of pics) { const dn = d[0] * p.nx + d[1] * p.ny; if (dn >= 0) continue; const t = ((p.x - me.x) * p.nx + (p.y - me.y) * p.ny) / dn, u = (me.x + d[0] * t - p.x) * -p.ny + (me.y + d[1] * t - p.y) * p.nx, z = EYE + sl * t; if (t > 0 && Math.abs(u) < FRAME[0] && Math.abs(z - HANG) < FRAME[1] && castOne(me.x, me.y, d[0], d[1]) > t - .4 && (!best || t < best.t)) best = { p, t }; } return best; };
  /* a tap: open a picture that is close, otherwise walk there */
  const tapped = (x, y) => { const hit = onPicture(x, y); if (hit && hit.t < 4.6) { window.open(G + hit.p.info[2] + '/', '_blank', 'noopener'); return; } const { d, sl } = footprint(x, y), wall = castOne(me.x, me.y, d[0], d[1]), t = Math.min(sl < -.02 ? -EYE / sl : 1e9, wall - (hit ? 2.5 : .9), 7); if (t > .3) goal = { x: me.x + d[0] * t, y: me.y + d[1] * t, time: 6 }; };

  const crunch = () => { const p = (step++ % 2 ? 1 : -1) * .18; sound.noise({ f: 1500 + Math.random() * 900, to: 700, q: .7, d: .09, g: .20, pan: p }); sound.noise({ f: 3800, q: .8, d: .05, g: .075, pan: p }); stage.after(.07, () => sound.noise({ f: 2300, to: 1100, q: .8, d: .08, g: .13, pan: p })); };
  let bird = 3; const sing = () => { const pan = Math.random() * 1.6 - .8, base = 2100 + Math.random() * 1500, n = 2 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) stage.after(i * (.11 + Math.random() * .08), () => sound.tone({ f: base * (1 + Math.random() * .35), to: base * (.8 + Math.random() * .7), a: .012, d: .07 + Math.random() * .08, g: .055, pan, wet: .8 })); };

  const move = (dt) => {
    if (pilot) {
      const nx = stops.find((s) => s.s > me.s - .05 && s.s < me.s + 2.2), gap = nx ? nx.s - me.s : 9; let want = 1.62;
      if (nx && gap < 2) want = Math.max(.25, Math.min(1.62, gap * 1.1)); if (nx && gap < .12 && lastStop !== nx.s) { lastStop = nx.s; me.wait = 2.6; }
      if (me.wait > 0) { me.wait -= dt; want = 0; } me.v = damp(me.v, want * (calm() ? .55 : 1), 2.6, dt); me.s += me.v * dt; if (me.s >= total) { me.s -= total; lastStop = -1; }
      const p = onRoute(me.s), a = onRoute(me.s + .9), b = onRoute(me.s + 2.3); me.x = damp(me.x, p[0], 12, dt); me.y = damp(me.y, p[1], 12, dt); let to = Math.atan2((a[1] + b[1]) / 2 - me.y, (a[0] + b[0]) / 2 - me.x);
      const at = stops.find((s) => Math.abs(s.s - me.s) < 2.4 && (s.s >= me.s - .1 || me.wait > 0)); if (at) { const k = smooth(2.4, .7, Math.abs(at.s - me.s)); to += near(Math.atan2(at.pic.y - me.y, at.pic.x - me.x), to) * k; }
      me.yaw += clamp(near(to, me.yaw) * 2.6, -1.35, 1.35) * dt; me.pitch = damp(me.pitch, -.012, 2, dt);
    } else {
      const K = (...k) => k.some((q) => keys.has(q)), turnK = (K('ArrowRight', 'e') ? 1 : 0) - (K('ArrowLeft', 'q') ? 1 : 0), fwd = (K('ArrowUp', 'w') ? 1 : 0) - (K('ArrowDown', 's') ? 1 : 0) || (walk ? 1 : 0), side = (K('d') ? 1 : 0) - (K('a') ? 1 : 0);
      let vf = fwd * 2.5, vs = side * 1.9; me.spin = damp(me.spin || 0, turnK * 1.9, 9, dt); me.yaw += me.spin * dt;
      if (goal) { goal.time -= dt; const dx = goal.x - me.x, dy = goal.y - me.y, d = Math.hypot(dx, dy), to = Math.atan2(dy, dx), off = near(to, me.yaw); if (d < .25 || goal.time < 0) goal = null; else { me.yaw += clamp(off * 3, -1.6, 1.6) * dt; vf = Math.cos(off) * Math.min(2.6, d * 2 + .5); vs = Math.sin(off) * Math.min(2.6, d * 2 + .5); } }
      me.v = damp(me.v, vf, 7, dt); me.side = damp(me.side, vs, 7, dt); const c = Math.cos(me.yaw), s = Math.sin(me.yaw), ox = me.x, oy = me.y; slide((c * me.v - s * me.side) * dt, (s * me.v + c * me.side) * dt); if (goal && Math.hypot(me.x - ox, me.y - oy) < Math.hypot(me.v, me.side) * dt * .4) goal.time -= dt * 8; if (!P.down && Math.abs(fwd) + Math.abs(turnK)) me.pitch = damp(me.pitch, -.012, 1.2, dt);
    }
    const sp = Math.hypot(me.v, me.side), was = me.bob; me.bob += sp * dt * 1.32; if (Math.floor(was) !== Math.floor(me.bob) && sp > .4) crunch();
    if (!trail.length || Math.hypot(trail[trail.length - 2] - me.x, trail[trail.length - 1] - me.y) > 1.15) { trail.push(me.x, me.y); if (trail.length > 420) trail.splice(0, 2); }
  };

  const hands = (dt) => {
    if (P.pressed && P.user) { takeOver(); goal = null; held = 0; moved = 0; walk = false; cv.style.cursor = 'grabbing'; }
    if (P.down && P.user) { held += dt; moved += Math.hypot(P.dx, P.dy); const k = 1 / V.focal * stage.pr * (P.type === 'touch' ? 1.5 : 1.15); me.yaw -= P.dx * k; me.pitch = clamp(me.pitch + P.dy * k * .8, -.55, .5); if (held > .22 && moved < 9 && !walk) walk = true; }
    if (P.released) { if (held < .3 && moved < 9 && P.user) tapped(P.x, P.y); walk = false; cv.style.cursor = 'grab'; }
    if (!P.down && P.user && P.type === 'mouse' && (P.dx || P.dy)) { const h = onPicture(P.x, P.y); cv.style.cursor = h && h.t < 4.6 ? 'pointer' : 'grab'; }
  };

  /* what is hanging in front of you */
  const pics8 = new Float32Array(32), seen8 = new Float32Array(8); pics.forEach((p, i) => pics8.set([p.x, p.y, p.nx, p.ny], i * 4)); if (location.hash === '#dusk') { over = true; dusk = 1; lightUp(); }
  const look = (dt) => {
    let best = null, bd = 3.9; for (const p of pics) { const a = Math.abs(near(Math.atan2(p.y - me.y, p.x - me.x), me.yaw)); if (a > .75) continue; const d = seen(p, 3.9); if (d && d < bd) { best = p; bd = d; } }
    if (best && best !== shown) { shown = best; link.replaceChildren('Visit ' + best.info[0] + ' ', el('span', {}, best.info[1])); link.href = G + best.info[2] + '/'; link.hidden = false; }
    else if (!best && shown) { shown = null; link.hidden = true; }
    if (shown) { const dx = shown.x - me.x, dy = shown.y - me.y, c = Math.cos(me.yaw), s = Math.sin(me.yaw), t = Math.max(.6, dx * c + dy * s), u = -dx * s + dy * c, X = stage.w / 2 + u / t * V.focal / stage.pr, Y = stage.h - (horizon() + (HANG - FRAME[1] - .10 - EYE) / t * V.focal) / stage.pr, w = link.offsetWidth / 2 + 12, floor = V.tall ? stage.h - 262 : stage.h - 226; link.style.transform = `translate(-50%, 0) translate(${clamp(X, w, stage.w - w).toFixed(1)}px, ${Math.min(Y, floor).toFixed(1)}px)`;
      if (!pilot && !shown.found && bd < 3.4) { shown.found = 1; const n = pics.filter((p) => p.found).length; [0, .11, .24].forEach((q, i) => stage.after(q, () => sound.tone({ f: [523, 659, 880][i] * (1 + n * .03), d: .5, g: .09, wet: .7 }))); tell(); if (n === 8) { over = true; lightUp(); stage.after(1.4, tell); hint('That was all of them. The lamps are for you.'); [0, .3, .6, .95].forEach((q, i) => stage.after(1 + q, () => sound.tone({ f: [392, 494, 587, 784][i], d: 1.6, g: .09, wet: 1 }))); } } }
    pics.forEach((p, i) => { seen8[i] = damp(seen8[i], p.found, 3, dt); });
  };

  hint(matchMedia('(hover: hover)').matches ? 'Arrow keys to walk, drag to look.' : 'Hold to walk, drag to look.');
  window.__room = { me, pics, sd, set pilot(v) { pilot = v; }, get dusk() { return dusk; }, set dusk(v) { over = v > 0; dusk = v; if (v) lightUp(); }, end: () => { takeOver(); for (const p of pics) p.found = 1; pics[0].found = 0; }, lamps: () => lamps };
  let bed = null, matT = 0;

  stage.run((dt, t) => {
    idle += dt; if (P.user && (P.dx || P.dy || P.down)) idle = 0; if (!pilot && idle > 45 && !over && !document.querySelector('#how:popover-open')) { let best = 1e9; route.forEach((p, i) => { const d = Math.hypot(p[0] - me.x, p[1] - me.y); if (d < best && castOne(me.x, me.y, (p[0] - me.x) / d, (p[1] - me.y) / d) > d) { best = d; me.s = along[i]; } }); if (best < 1e9) { pilot = true; lastStop = -1; for (const p of pics) p.found = 0; tell(); } else idle = 0; }
    hands(dt); move(dt); look(dt); if (over) dusk = Math.min(1, dusk + dt / (calm() ? 3 : 14));
    if (!full && dressed.done && sweepT > .9 && compiled()) finish();
    sweepT += dt; if (full && sweepT > .75) matT += dt; const e = (x) => x * x * (3 - 2 * x), s1 = calm() ? 1 : e(clamp((sweepT - .05) / 1.05)), s0 = !full ? 0 : calm() ? 1 : e(clamp(matT / 1.35)); bareX = damp(bareX, raw ? -.02 : 1.02, 3.2, dt); const sweep = [Math.min(s0 >= 1 ? 1.1 : s0, bareX > 1 ? 1.1 : bareX), s1 >= 1 ? 1.1 : s1];
    const bobbing = calm() ? 0 : Math.min(1, Math.hypot(me.v, me.side) / 1.6), ez = EYE + Math.sin(me.bob * 6.2832) * .018 * bobbing, sway = Math.sin(me.bob * 3.1416) * .014 * bobbing, F = [Math.cos(me.yaw), Math.sin(me.yaw)], Rr = [-F[1], F[0]], eye = [me.x + Rr[0] * sway, me.y + Rr[1] * sway, ez], cw = cv.width, ch = cv.height;
    pass(gl, G1.cast, { uSeg: segTex, uGround: T.ground, uN: N, uEye: eye.slice(0, 2), uF: F, uR: Rr, uSize: SIZE, uW: cw, uFocal: V.focal }, R.col); pass(gl, G1.hung, { uCol: R.col, uArt: pics8, uEye: eye.slice(0, 2), uF: F, uR: Rr, uW: cw, uFocal: V.focal, uHalf: FRAME[0] }, R.hung);
    const cd = Math.hypot(me.x - STATUE[0], me.y - STATUE[1]), court = cd < 16, U = { uCol: R.col, uHung: R.hung, uGround: T.ground, uLit: lit, uLamp: lampMap, uSkyA: skyA, uSkyB: skyB, uEye: eye, uSun: SUN, uF: F, uR: Rr, uRes: [cw, ch], uSize: SIZE, uFocal: V.focal, uHoriz: horizon(), uTan: TAN, uDusk: dusk, uTime: t };
    if (!full) { pass(gl, G1.flat, { ...U, uHalf: FRAME, uSweep: sweep }, R.scene); } else pass(gl, G1.scene, { ...U, uLeafC: T.leafC, uLeafS: T.leafS, uStoneC: T.stoneC, uStoneS: T.stoneS, uSites: sheetTex, uCourt: court ? STATUE : [-1, -1], uAxis: AXIS, uHalf: FRAME, uSweep: sweep, uSeen: seen8 }, R.scene);
    if (court && sweep[0] > .5 && (STATUE[0] - me.x) * F[0] + (STATUE[1] - me.y) * F[1] > -3) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); pass(gl, G1.glass, { ...U, uLeafC: T.leafC, uStoneC: T.stoneC, uCourt: STATUE, uAxis: AXIS }, R.scene); gl.disable(gl.BLEND); }
    if (sweep[0] > 1) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindFramebuffer(gl.FRAMEBUFFER, R.scene.fb); G1.mote.use().set(U); gl.drawArrays(gl.POINTS, 0, 900); gl.disable(gl.BLEND); }
    if (full) pass(gl, G1.haze, U, R.haze); if (sweep[0] < 1) { gl.enable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, R.haze.fb); const x = Math.max(0, Math.round(sweep[0] * R.haze.w)); gl.scissor(x, 0, R.haze.w - x, R.haze.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.SCISSOR_TEST); }
    pass(gl, G1.down, { uT: R.scene, uHaze: R.haze, uRes: [R.a.w, R.a.h], uTx: [1 / cw, 1 / ch], uFirst: 1 }, R.a); pass(gl, G1.blur, { uT: R.a, uD: [1 / R.a.w, 0], uRes: [R.a.w, R.a.h] }, R.b); pass(gl, G1.blur, { uT: R.b, uD: [0, 1 / R.a.h], uRes: [R.a.w, R.a.h] }, R.a);
    pass(gl, G1.down, { uT: R.a, uHaze: R.haze, uRes: [R.c.w, R.c.h], uTx: [1 / R.a.w, 1 / R.a.h], uFirst: 0 }, R.c); for (const k of [1, 2.2]) { pass(gl, G1.blur, { uT: R.c, uD: [k / R.c.w, 0], uRes: [R.c.w, R.c.h] }, R.d); pass(gl, G1.blur, { uT: R.d, uD: [0, k / R.c.h], uRes: [R.c.w, R.c.h] }, R.c); }
    pass(gl, G1.post, { uT: R.scene, uHaze: R.haze, uG1: R.a, uG2: R.c, uRes: [cw, ch], uShade: V.shade, uNext: V.next, uBar: V.bar, uClean: clean ? 1 : 0, uTime: t });
    if (!clean) drawPlan(raw || s1 >= 1 ? 1 : s1); bed ||= sound.on ? sound.bed({ type: 'lowpass', f: 420, q: .4 }) : null; bed?.level(.08 + .03 * Math.sin(t * .4)); bird -= dt; if (bird < 0) { bird = 2.5 + Math.random() * 7; if (dusk < .5) sing(); }
  });
});
