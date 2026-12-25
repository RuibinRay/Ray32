/*
 * PRAY: a lake at night, a few thousand paper lanterns, and a wish.
 * One lantern is a real shape: thin paper turned round an axis, lit from inside by a flame near the mouth, so the paper
 * glows brightest where the flame is close. That shape is drawn ten times, seen from ten heights, and every lantern in
 * the crowd is one of those pictures. The one in front of you is traced ray by ray, with your words as ink on its paper.
 * The water mirrors a second picture taken from below the surface, stretched by small waves.
 */
import { Stage, calm, CAP, params } from '../engine/stage.js';
import { room, start, el, typeset } from '../engine/frame.js';
import { context, Program, pass, target, texture, GLSL, HEAD, VERT } from '../engine/gl.js';
import { clamp, lerp, damp, smooth, noise, rng, TAU } from '../engine/math.js';

const EYE = `
uniform vec3 uEye; uniform mat3 uView; uniform vec2 uRes; uniform float uLens, uMirror, uT; uniform int uK; ${GLSL.hash}${GLSL.noise}
void eye(vec2 fc, out vec3 ro, out vec3 rd){ rd = normalize(uView * vec3((fc * 2. - uRes) / uRes.y * uLens, 1.)); ro = uEye; if (uMirror > .5) { ro.y = -ro.y; rd.y = -rd.y; } }`;

/* ---------------------------------------------------------------- night, stars and four rows of hills */
const SKY = `
uniform float uShore;
float crest(float x, float s){ float v = 0., a = .5; for (int i = 0; i < 5 * uK; i++) { v += a * (1. - abs(vnoise(vec2(x, s + float(i) * 13.7)) * 2. - 1.)); a *= .46; x = x * 2.17 + 3.1; } return v; }
vec3 star(vec3 d, float px, float n, float few){ vec3 id = floor(d * n), h = hash33(id), s = normalize(id + .5 + (h - .5) * .66), c = cross(d, s); float w = max(px * .66, .0004), b = pow(hash13(id + 7.7), few); return mix(vec3(1., .82, .66), vec3(.70, .84, 1.), h.z) * b * exp(-dot(c, c) / (w * w)) * (.78 + .22 * sin(uT * (1.4 + 3. * h.x) + h.y * 40.)); }
vec3 ridge(vec3 c, float e, float az, float px, float low, float tall, float f, float s, vec3 dark, vec3 mist, float wood){
  float h = low + tall * crest(az * f + s, s) + wood * (vnoise(vec2(az * 420., s)) - .3), m = smoothstep(-px, px, h - e); if (m <= 0.) return c;
  float face = vnoise(vec2(az * 30. * f + e * 90., e * 130.)); return mix(c, mix(dark * (.8 + .5 * face), mist, .86 * exp(-max(e, 0.) / (h * .40 + .002))), m);
}
vec3 sky(vec3 rd, float px){
  float e = rd.y, up = max(e, 0.), az = atan(rd.x, -rd.z), warm = uShore * exp(-pow((az - .20) / .60, 2.));
  vec3 c = mix(vec3(.0165, .0330, .0730), vec3(.0026, .0052, .0165), 1. - exp(-up * 2.9)) + vec3(.010, .021, .027) * exp(-up * 10.);
  if (e > .05) { float band = exp(-pow(dot(rd, normalize(vec3(.62, -.50, .60))) / .17, 2.)), dust = fbm(rd * 5.) ; c += vec3(.014, .017, .030) * band * smoothstep(.25, .75, dust) * smoothstep(.05, .5, e); c += (star(rd, px, 46., 26.) * 2.4 + star(rd.zxy, px, 97., 17.) * .75 * (1. + 1.6 * band)) * smoothstep(.04, .34, e); }
  if (e < .30) {
    vec3 mist = vec3(.0125, .0245, .0480) + vec3(.060, .025, .009) * warm;
    c = ridge(c, e, az, px, .062, .135, 1.15, 3.1, vec3(.0125, .0240, .0520), mist * 1.5, 0.);
    c = ridge(c, e, az, px, .030, .098, 1.9, 11.4, vec3(.0066, .0132, .0300), mist * 1.25, 0.);
    c = ridge(c, e, az, px, .012, .060, 3.4, 27.9, vec3(.0024, .0050, .0125), mist * .9, .0014);
    c = ridge(c, e, az, px, .004, .018, 9.5, 41.3, vec3(.0010, .0020, .0050), mist * .7, .0050);
    c += vec3(.200, .078, .022) * warm * exp(-up * 30.) * .55;
  }
  return c;
}`;

/* a tile of small waves, stored as slopes */
const WAVE = `
uniform vec2 uRes; ${GLSL.hash}
/* rounding can turn n mod n into n, which would leave a seam */
float cell(vec2 p, float n){ p = mod(p + .5, n); p = floor(p - n * step(n - .001, p)); return hash12(p + n * 3.1); }
float tile(vec2 p, float n){ vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(cell(i, n), cell(i + vec2(1, 0), n), f.x), mix(cell(i + vec2(0, 1), n), cell(i + vec2(1, 1), n), f.x), f.y); }
float high(vec2 u){ float v = 0., a = .5, n = 5.; for (int i = 0; i < 5; i++) { v += a * tile(u * n, n); n *= 2.; a *= .46; } return v; }
void main(){ vec2 u = gl_FragCoord.xy / uRes, e = vec2(1. / uRes.x, 0.); o = vec4(high(u + e) - high(u - e), high(u + e.yx) - high(u - e.yx), high(u), 1.) * vec4(uRes / 14., 1., 1.); }`;

/* ---------------------------------------------------------------- what stands still: sky, water, jetty */
const SCENE = (lo) => EYE + SKY + `
uniform sampler2D uBelow, uSmear, uWave; uniform vec4 uRing[4], uFire[3]; uniform vec3 uJetty; uniform float uHor; const vec3 FL = vec3(1., .44, .125);
/* the grid under the waves is turned away from the line of sight, or its seams would run straight to the horizon */
const mat2 A = mat2(.853, .522, -.522, .853), B = mat2(.697, -.717, .717, .697); const vec2 K = vec2(.013, .066), L = vec2(.043, .185);
vec2 slope(vec2 p, float a, float b){ return textureGrad(uWave, A * (p * K) + vec2(.0012, .0050) * uT, A * vec2(a * K.x, 0.), A * vec2(0., b * K.y)).xy * A * .66 + textureGrad(uWave, B * (p * L) + vec2(-.0036, .0110) * uT, B * vec2(a * L.x, 0.), B * vec2(0., b * L.y)).xy * B * .34; }
/* three lights: the sky, the thousands of lanterns over the far shore, and the ones close by. Without the second the jetty is a black block as soon as the lantern in front has left */
vec3 lit(vec3 p, vec3 n, vec3 v, vec3 alb, float gloss){ vec3 c = alb * (vec3(.034, .058, .108) * (.6 + .4 * n.y) + vec3(.62, .27, .085) * uShore * (.34 * max(n.y, 0.) + .66 * max(dot(n, vec3(.23, .28, -.93)), 0.) + .10)); for (int i = 0; i < 3 * uK; i++) { vec3 l = uFire[i].xyz - p; float d2 = dot(l, l); l /= sqrt(d2); float nl = max(dot(n, l), 0.), nh = max(dot(n, normalize(l + v)), 0.); c += FL * uFire[i].w * nl / (d2 + .2) * (alb + gloss * pow(nh, 48.)); } return c; }
vec3 wood(vec3 p, vec3 v, float px){
  float w = .176, k = p.z / w, id = floor(k), f = fract(k) - .5, r = hash11(id + 91.), g = fbm(vec2(p.x * 1.6 + r * 40., p.z * 30. + id * 7.)), soft = px / w + .012, gap = smoothstep(.5, .5 - soft * 1.6 - .02, abs(f)) * smoothstep(uJetty.x, uJetty.x - .02 - r * .035, abs(p.x));
  vec3 alb = mix(vec3(.050, .037, .030), vec3(.190, .140, .104), g) * (.6 + .75 * r), n = normalize(vec3((g - .5) * .10, 1., (r - .5) * .10 + f * .16)); vec2 nail = vec2(abs(p.x) - uJetty.x + .17, abs(f * w) - .035); alb *= 1. - .8 * smoothstep(.011 + px, .008, length(nail));
  return lit(p, n, v, alb, .05 + .10 * g) * gap; }
float post(vec3 ro, vec3 rd, vec2 c, out vec3 n){ const float r = .085, top = 1.02; vec2 q = ro.xz - c; float a = dot(rd.xz, rd.xz), b = dot(q, rd.xz), h = b * b - a * (dot(q, q) - r * r); if (h <= 0.) return 1e6; float t = (-b - sqrt(h)) / a; if (t > 0. && ro.y + rd.y * t < top) { vec2 m = (q + rd.xz * t) / r; n = vec3(m.x, 0., m.y); return t; } t = (top - ro.y) / rd.y; q += rd.xz * t; if (t > 0. && dot(q, q) < r * r) { n = vec3(0., 1., 0.); return t; } return 1e6; }
void main(){
  vec3 ro, rd, c, n; eye(gl_FragCoord.xy, ro, rd); float px = 2. * uLens / uRes.y, near = 1e6, hard = 0.;
  if (uMirror > .5 || rd.y >= 0.) c = sky(rd, px);
  else {
    float t = (uJetty.z - ro.y) / rd.y; vec3 p = ro + rd * t;
    if (abs(p.x) < uJetty.x && p.z > uJetty.y) { c = wood(p, -rd, px * t); near = t; hard = 1.; }
    else {
      t = -ro.y / rd.y; p = ro + rd * t; vec2 u = gl_FragCoord.xy / uRes; float cs = -rd.y, foot = px * t / max(cs, .003), far = smoothstep(.02, .50, foot), close = smoothstep(17., 4., t); vec3 sum = vec3(0.); vec2 ring = vec2(0.); float crest = 0.;
      for (int i = 0; i < 4 * uK; i++) { vec2 q = p.xz - uRing[i].xy; float D = length(uRing[i].xy - uEye.xz), a = uRing[i].z, k = clamp(7. / D, .12, 1.5), r = length(q) + .01, w = (r - a * clamp(D * .16, .5, 6.)) * k, e = exp(-w * w * 1.7 - a * .65) * step(.001, uRing[i].w); w += .035 * sin(q.x * k * 5. + a) * sin(q.y * k * 4. - a); ring += q / r * sin(w * 15.) * e * uRing[i].w; crest += pow(max(cos(w * 15. + .6), 0.), 7.) * e * (.30 + .70 * abs(q.y / r)) * smoothstep(.30, .06, foot * k); }
      const int N = ${lo ? 3 : 5}; for (int i = 0; i < N * uK; i++) { float s = (float(i) + .5) / float(N) - .5; vec2 m = slope(p.xz + vec2(0., s * foot * 1.5), px * t, foot * 1.5 / float(N)) * mix(1., 1.5, far) + ring${lo ? '' : ' + close * (textureLod(uWave, p.xz * vec2(.37, .58) + vec2(.011, -.021) * uT, .7).xy * .20 + textureLod(uWave, p.xz * vec2(.93, 1.31) + vec2(-.03, .04) * uT + s * .011, 1.2).xy * .07)'}, v = u + vec2(m.x * (.26 + cs) * uRes.y / uRes.x, m.y) * smoothstep(0., 9., t) / uLens; v.y = uHor - abs(uHor - v.y); sum += mix(textureLod(uBelow, v, .3 + 2. * close).rgb, textureLod(uSmear, v, 0.).rgb, mix(.30, 1., far)); }
      float F = .02 + .98 * pow(1. - min(cs + .035, 1.), 5.); c = vec3(.0012, .0034, .0070) + sum / float(N) * F * 1.25 + vec3(.30, .155, .068) * crest * clamp(.15 + 9. * abs(slope(p.xz * 1.7, px * t, foot).y), 0., 1.5); c = mix(c, vec3(.0125, .0245, .0480) + vec3(.060, .025, .009) * uShore * exp(-pow((atan(rd.x, -rd.z) - .20) / .60, 2.)), .8 * exp(-cs / .0045));
      float under = smoothstep(.55, .0, max(abs(p.x) - uJetty.x, uJetty.y - p.z)); c *= 1. - .75 * under;
    }
  }
  for (int i = 0; i < 2 * uK; i++) { vec3 m; vec2 a = vec2(float(i) * 2. - 1., 0.) * (uJetty.x + .03) + vec2(0., uJetty.y + .16); float t = post(ro, rd, a, m); if (t < near) { near = t; vec3 p = ro + rd * t; if (p.y > -.1) { hard = 1.; float g = vnoise(vec2(atan(m.x, m.z + m.y) * 9., p.y * 3.)); /* + m.y: the flat top of a post points nowhere, and an angle of nothing is "not a number" on a Mac or a phone. The glow made a black box of it, across the whole lantern */ c = lit(p, normalize(m + vec3(g - .5, 0., .5 - g) * .3), -rd, vec3(.115, .086, .066) * (.5 + g), .06); } } }
  o = vec4(c, hard);
}`;

/* the mirror picture again, softened sideways, then drawn out up and down the way small waves do it */
const SMEAR = `
uniform sampler2D uA; uniform vec2 uRes, uStep; uniform float uSoft; void main(){ vec2 u = gl_FragCoord.xy / uRes; vec3 c = vec3(0.); float w = 0.; for (int i = -7; i <= 7; i++) { float x = float(i) / 7., k = exp(-x * x * 2.6); c += textureLod(uA, u + x * uStep, uSoft).rgb * k; w += k; } o = vec4(c / w, 1.); }`;

/* ---------------------------------------------------------------- one paper lantern, one metre tall */
const PAPER = `
const vec3 FL = vec3(1., .49, .155); const float R0 = .285;
/* how wide it is at a height; before it fills, the paper hangs in folds */
float wide(float y, float th, float full){
  float s = clamp(y, 0., 1.), r = (R0 + .145 * sin(min(s / .64, 1.) * 1.5708)) * pow(max(1. - pow(max((s - .54) / .46, 0.), 2.7), 0.), .55), fold = cos(th * 7. + 2.2 * sin(s * 5. + 1.)) * .5 + .5;
  return r * mix(mix(1., .82, smoothstep(0., .5, s)) - .085 * fold * smoothstep(.02, .5, s), 1. + .016 * cos(th * 4.), full); }
float off(vec3 p, float full){ return length(p.xz) - wide(p.y, atan(p.x, p.z), full); }
bool meet(vec3 ro, vec3 rd, float full, out vec3 p, out bool inside, out vec2 mouth){
  inside = false; mouth = vec2(9.); p = vec3(0.); vec3 q = ro - vec3(0., .5, 0.); float b = dot(q, rd), h = b * b - dot(q, q) + .47; if (h < 0.) return false; h = sqrt(h); float a = max(-b - h, 0.), z = h - b;
  if (ro.y + rd.y * a < 0.) { if (rd.y <= 0.) return false; a = -ro.y / rd.y; vec2 m = ro.xz + rd.xz * a; if (dot(m, m) < R0 * R0) { inside = true; mouth = m; } } else if (rd.y < 0.) z = min(z, -ro.y / rd.y);
  if (a >= z) return false; float sg = inside ? -1. : 1., st = (z - a) / float(STEPS), t = a;
  for (int i = 0; i <= STEPS * uK; i++) { if (off(ro + rd * t, full) * sg < 0.) { float u = t - st, v = t; for (int j = 0; j < 6 * uK; j++) { float m = (u + v) * .5; if (off(ro + rd * m, full) * sg < 0.) v = m; else u = m; } p = ro + rd * v; return true; } t += st; }
  return false; }
vec3 facing(vec3 p, float full){ float r = length(p.xz), th = atan(p.x, p.z), y = (wide(p.y + .004, th, full) - wide(p.y - .004, th, full)) / .008, w = (wide(p.y, th + .02, full) - wide(p.y, th - .02, full)) / .04 / max(r, .05); vec3 R = vec3(p.x, 0., p.z) / max(r, 1e-4); return normalize(R - vec3(R.z, 0., -R.x) * w - vec3(0., clamp(y, -9., 9.), 0.)); }
/* light through paper: close to the flame is bright, and thicker paper lets the reds through first */
vec3 glow(vec3 p, vec3 n, vec3 rd, float thick, bool inside, float ink){
  vec3 v = p - vec3(0., .07, 0.); float d2 = dot(v, v) + .015, ahead = pow(max(dot(normalize(v), -rd), 0.), 4.);
  float e = max(dot(n, v), 0.) / (sqrt(d2) * d2);
  vec3 through = exp(-vec3(.38, .66, 1.18) * thick);
  if (inside) return FL * (e * .15 + .40) * exp(-vec3(.10, .22, .50) * thick) * (1. - .5 * ink);
  return FL * (e * (.055 + .20 * ahead) + .34 * (1. - .45 * p.y)) * through * 1.9 * mix(vec3(1.), vec3(.060, .030, .022), ink); }
vec3 fire(vec3 ro, vec3 rd, float wob){ vec3 c = vec3(0.); for (int i = 0; i < 4 * uK; i++) { float k = float(i) / 3.; vec3 q = vec3(wob * k * .03, .035 + .105 * k, wob * k * .02) - ro; float d2 = dot(q, q) - pow(dot(q, rd), 2.), r = mix(.036, .012, k * k); c += mix(vec3(1., .66, .30), vec3(1., .50, .14), k) * exp(-d2 / (r * r)); } return c * 13.; }`;

/* ten pictures of it, from a little above to nearly straight below */
const ATLAS = `
uniform vec2 uRes; uniform int uK; const int STEPS = 40; ${GLSL.hash}${GLSL.noise}` + PAPER + `
void main(){
  vec4 sum = vec4(0.); for (int a = 0; a < 4 * uK; a++) {
    vec2 f = (gl_FragCoord.xy + vec2(a & 1, a >> 1) * .5 - .25) / uRes.y; float j = floor(f.x), e = radians(-12. + 10. * j); vec2 u = (vec2(f.x - j, f.y) - .5) * 1.36, m; vec3 rd = vec3(0., sin(e), -cos(e)), ro = vec3(0., .5, 0.) - rd * 2. + vec3(u.x, 0., 0.) + vec3(0., cos(e), sin(e)) * u.y, p; bool in_;
    if (!meet(ro, rd, 1., p, in_, m)) continue; float th = atan(p.x, p.z), seam = abs(fract(th / 1.5708) - .5) * 1.5708, k = 1. + .5 * smoothstep(.05, .02, seam) + 1.6 * smoothstep(.03, .012, p.y) + (vnoise(vec2(th * 6., p.y * 13.)) - .5) * .5; vec3 c = glow(p, facing(p, 1.), rd, k, in_, 0.);
    if (in_) c = (c + fire(ro, rd, 0.)) * (1. - .8 * smoothstep(.060, .045, length(m))); sum += vec4(c, 1.); }
  o = sum * .25;
}`;

/* the one in front of you, with your words on it */
const HERO = (lo) => EYE + `const int STEPS = ${lo ? 30 : 46};` + PAPER + `
uniform sampler2D uInk; uniform vec4 uAt; uniform mat3 uTurn; uniform vec4 uState;
void main(){
  vec3 ro, rd, p; eye(gl_FragCoord.xy, ro, rd); ro = (ro - uAt.xyz) * uTurn / uAt.w; rd = rd * uTurn; bool in_; vec2 m; float px = 2. * uLens / uRes.y * length(ro - vec3(0., .5, 0.)), full = uState.x; if (!meet(ro, rd, full, p, in_, m)) discard;
  float th = atan(p.x, p.z), y = p.y, seam = abs(fract(th / 1.5708) - .5) * 1.5708; vec3 n = facing(p, full);
  float fib = fbm(vec2(th * 8., y * 19.)), hair = vnoise(vec2(th * 70. + y * 14., y * 9.)) * vnoise(vec2(th * 9., y * 90.)), bend = fbm(vec2(th * 1.7 + 4., y * 2.6)), k = 1. + (fib - .5) * .50 + hair * .40;
  /* soft creases where it was folded flat */
  vec2 q = vec2(th * 5.2 + bend * 3.4, y * 3.1 + bend * 1.2), g = vec2(vnoise(q + vec2(.12, 0.)) - vnoise(q - vec2(.12, 0.)), vnoise(q + vec2(0., .12)) - vnoise(q - vec2(0., .12))) * 4.; float crease = pow(1. - abs(vnoise(q * 1.7 + 7.) * 2. - 1.), 9.);
  k += .42 * smoothstep(.030, .022, seam) + 1.8 * smoothstep(.026, .016, y) + .22 * crease * mix(1., .55, full); vec3 tx = vec3(n.z, 0., -n.x); n = normalize(n + (tx * g.x + vec3(0., g.y, 0.)) * mix(.30, .15, full));
  vec2 u = vec2(th / 1.72 + .5, (y - .185) / .62); float ink = 0.; if (abs(u.x - .5) < .5 && abs(u.y - .5) < .5) { vec2 w = (vec2(vnoise(vec2(th * 60., y * 60.)), vnoise(vec2(th * 60. + 9., y * 60.))) - .5) * .0035; ink = texture(uInk, u + w).a; ink *= .90 + .10 * fib; }
  vec3 c = glow(p, n, rd, k, in_, ink) * uState.y;
  c += (in_ ? .3 : 1.) * vec3(.0062, .0115, .0240) * (.55 + .45 * n.y + .3 * max(n.x, 0.)) * mix(1., .15, ink) * exp(-.4 * (k - 1.));
  if (in_) { c += fire(ro, rd, uState.w) * uState.y; float w = min(abs(m.x), abs(m.y)); c *= 1. - .85 * max(smoothstep(.0042 + px, .0026, w), smoothstep(.060 + px, .052, length(m))); }
  o = vec4(c, 1.) * uState.z;
}`;

/* ---------------------------------------------------------------- the crowd */
const CROWD_V = `#version 300 es
precision highp float; layout(location = 0) in vec4 aS; layout(location = 1) in vec4 aR; uniform vec3 uEye; uniform mat3 uView; uniform vec2 uRes, uPush; uniform float uLens, uMirror, uFlow, uT, uOwn; out vec2 vU; flat out vec2 vF; flat out vec4 vC;
void main(){
  vec3 p; float a = 1., h = aR.z, on = 1.;
  if (uOwn > .5) { p = aS.xyz; a = aS.w; }
  else { float s = fract(aS.z + uFlow / aS.w) * aS.w, q = s / aS.w, y = aR.x * (s + 5. * (exp(-s / 5.) - 1.)) + aR.w, w = smoothstep(14., 90., -aS.y); p = vec3(aS.x + (23. * sin(y * .024) - y * .60) * mix(.10, 1., w) + 1.6 * sin(uFlow * .13 + y * .06 + aS.y * .02), y, aS.y + 1.2 * sin(uFlow * .1 + aS.z * 60.)); p.xy += uPush * (.4 + .9 * fract(aS.z * 17.)) * smoothstep(120., 10., -aS.y); a = smoothstep(0., .8, s) * smoothstep(1., .88, q); on = .10 + .90 * smoothstep(.4, 5., s); h *= mix(.45, 1., smoothstep(0., 4.5, s)); }
  vec3 E = uEye; if (uMirror > .5) E.y = -E.y; vec3 v = p + vec3(0., h * .5, 0.) - E; float D = length(v); v /= D; vec3 up = normalize(vec3(0., 1., 0.) - v * v.y), ri = cross(v, up); float tilt = .075 * sin(uT * .8 + aS.z * 60.) , S = 1.36 * h, k = max(1., 4.6 * uLens * 2. * D / (uRes.y * S)); up = normalize(up + ri * tilt); ri = cross(v, up);
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); vec3 w = p + vec3(0., h * .5, 0.) + (ri * (c.x - .5) + up * (c.y - .5)) * S * k; if (uMirror > .5) w.y = -w.y; vec3 z = (w - uEye) * uView; vU = c; vF = vec2(clamp((degrees(asin(clamp(v.y, -1., 1.))) + 12.) / 10., 0., 8.999), S * k * uRes.y / (2. * uLens * D));
  float lit = uOwn > .5 ? aR.w : (.80 + .20 * sin(uT * 6.7 + aS.z * 99.) * sin(uT * 4.1 + aS.z * 53.)) * mix(1., 1.9, smoothstep(30., 260., D)) * (.45 + .85 * fract(aS.z * 313.7)); vC = vec4(mix(vec3(1.06, .86, .62), vec3(.98, 1.12, 1.30), aR.y) * mix(vec3(1.), vec3(.78, .66, .60), 1. - exp(-D / 420.)) * lit * on * 1.15, a) ; vC.a /= k * k; vC.a *= smoothstep(1.2, 3., D);
  gl_Position = z.z < .2 || vC.a < .002 ? vec4(2., 2., 2., 1.) : vec4(z.x / z.z / uLens * uRes.y / uRes.x, z.y / z.z / uLens, 0., 1.);
}`;
const CROWD = `
uniform sampler2D uAtlas; in vec2 vU; flat in vec2 vF; flat in vec4 vC;
void main(){ float f = floor(vF.x), d = smoothstep(19., 9., vF.y); vec2 a = vec2((vU.x + f) / 10., vU.y), q = (vU - .5) * vec2(2.5, 2.2) + vec2(0., .12); vec4 c = mix(texture(uAtlas, a), texture(uAtlas, a + vec2(.1, 0.)), vF.x - f); if (d > 0.) c = mix(c, vec4(1.15, .47, .115, .85) * exp(-dot(q, q) * 2.4), d); o = c * vec4(vC.rgb, 1.) * vC.a; }`;

/* the thread that holds it until you let go */
const THREAD_V = `#version 300 es
precision highp float; uniform vec3 uEye, uA, uB, uSag; uniform mat3 uView; uniform vec2 uRes; uniform float uLens; out vec2 vP;
vec3 at(float s){ vec3 p = mix(uA, uB, s) + uSag * s * (1. - s) * 4., z = (p - uEye) * uView; return vec3((z.xy / z.z / uLens * uRes.y + uRes) * .5, z.z); }
void main(){ float s = float(gl_VertexID >> 1) / 24.; vec3 p = at(s), q = at(s + .01); vec2 d = normalize(q.xy - p.xy), n = vec2(-d.y, d.x) * (float(gl_VertexID & 1) * 2. - 1.); vP = vec2(s, float(gl_VertexID & 1) * 2. - 1.); gl_Position = vec4((p.xy + n * max(.0034 / uLens / p.z * uRes.y * .5, 1.1)) / uRes * 2. - 1., 0., 1.); }`;
const THREAD = `uniform float uFade, uPower; in vec2 vP; void main(){ float a = (1. - vP.y * vP.y) * uFade; o = vec4(mix(vec3(.75, .36, .12) * uPower, vec3(.07, .045, .035), smoothstep(0., .55, vP.x)), 1.) * a; }`;

/* ---------------------------------------------------------------- the lens */
const DOWN = `uniform sampler2D uA; uniform vec2 uPx; void main(){ vec2 c = gl_FragCoord.xy * 2. * uPx; vec4 s = textureLod(uA, c, 0.) * 4.; s += textureLod(uA, c + uPx * vec2(1.5, 1.5), 0.) + textureLod(uA, c + uPx * vec2(-1.5, 1.5), 0.) + textureLod(uA, c + uPx * vec2(1.5, -1.5), 0.) + textureLod(uA, c - uPx * 1.5, 0.); o = s / 8.; }`;
const UP = `uniform sampler2D uA, uB; uniform vec2 uPx, uRes; uniform float uK; void main(){ vec2 c = gl_FragCoord.xy / uRes; vec3 s = vec3(0.); for (int i = 0; i < 9; i++) { vec2 g = vec2(i % 3, i / 3) - 1.; s += textureLod(uB, c + g * uPx, 0.).rgb * (2. - abs(g.x)) * (2. - abs(g.y)); } o = vec4(mix(textureLod(uA, c, 0.).rgb, s / 16., uK), 1.); }`;
const GRADE = `
uniform sampler2D uA, uB; uniform vec2 uRes; uniform float uBloom; uniform vec4 uZone[4];
vec3 film(vec3 c){ c = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777) * c; c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081); return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c, 0., 1.); }
void main(){
  vec2 u = gl_FragCoord.xy / uRes; vec3 c = mix(textureLod(uA, u, 0.).rgb, textureLod(uB, u, 0.).rgb, uBloom); vec2 v = u - .5; c *= 1. - .6 * dot(v, v);
  float hold = 0.; for (int i = 0; i < 4; i++) { vec2 d = max(abs(u - uZone[i].xy) - uZone[i].zw, 0.) * vec2(uRes.x / uRes.y, 1.); float q = max(1. - length(d) / .30, 0.); hold = max(hold, q * q * (3. - 2. * q) * step(.001, uZone[i].z)); }
  if (hold > 0.) { float l = dot(c, vec3(.25, .6, .15)), h = exp(mix(4., -2.1, hold)); c *= mix(1., .45, hold) * h / (h + l); }
  c = film(c * 1.75); c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); o = vec4(c, dot(c, vec3(.299, .587, .114)));
}`;
const EDGES = `
uniform sampler2D uA, uHard; uniform vec2 uRes; uniform float uT; ${GLSL.hash}
void main(){
  vec2 p = 1. / uRes, u = gl_FragCoord.xy * p; float hard = max(max(textureLod(uHard, u - p, 0.).a, textureLod(uHard, u + p, 0.).a), max(textureLod(uHard, u + vec2(p.x, -p.y), 0.).a, textureLod(uHard, u + vec2(-p.x, p.y), 0.).a)); vec4 m = textureLod(uA, u, 0.); float a = textureLod(uA, u + vec2(-p.x, -p.y), 0.).a, b = textureLod(uA, u + vec2(p.x, -p.y), 0.).a, c = textureLod(uA, u + vec2(-p.x, p.y), 0.).a, d = textureLod(uA, u + p, 0.).a;
  float lo = min(m.a, min(min(a, b), min(c, d))), hi = max(m.a, max(max(a, b), max(c, d))); vec3 r = m.rgb;
  if (hard > .5 && hi - lo > max(.05, hi * .16)) { vec2 g = vec2(-((a + b) - (c + d)), (a + c) - (b + d)); float q = 1. / (min(abs(g.x), abs(g.y)) + max((a + b + c + d) * .03125, .0078)); g = clamp(g * q, -8., 8.) * p;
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

const WISHES = ['A dog. Any dog.', 'Let him text first', 'Good news from the doctor', 'That my sourdough lives', 'More time with Grandma', 'Parking, right outside', 'One more summer like that one', 'Snow on a school day', 'That Mum finds her glasses', 'Sleep. Just sleep.', 'An exam about the one page I read', 'Courage by Monday'];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

start(async () => {
  window.__ready = false; const { ui, sound, hint } = room();
  const stage = new Stage({ dpr: 2, budget: 3.2, min: 0.45 }), gl = context(stage.canvas), P = stage.pointer, FONT = '"Caveat Brush", "Segoe Print", cursive';
  const chip = String(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)), lo = params.get('q') === 'low' || (params.get('q') !== 'high' && !CAP && (/intel|mali|adreno|powervr|swiftshader|llvmpipe|basic render/i.test(chip) || matchMedia('(pointer: coarse)').matches));
  stage.canvas.setAttribute('role', 'img'); stage.canvas.setAttribute('aria-label', 'A mountain lake at night with thousands of paper lanterns rising over the water. A paper lantern floats in front of you, waiting for your wish.');

  /* ------ the field */
  const input = el('input', { type: 'text', className: 'wish-in', maxLength: 80, placeholder: 'Write a wish', autocomplete: 'off', spellcheck: false, enterKeyHint: 'send' }), note = el('p', { className: 'wish-note', role: 'status' }, 'Your words stay on this page.'); input.setAttribute('aria-label', 'Your wish');
  const form = el('form', { className: 'wish-form' }, input, el('button', { type: 'submit', className: 'btn wish-go' }, 'Let it go')); ui.className = 'wish-dock'; ui.append(form, note); const touch = matchMedia('(pointer: coarse)').matches; if (touch) hint('Type a wish and let it go.');
  addEventListener('keydown', (e) => { if (document.activeElement === document.body && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && !' []'.includes(e.key)) input.focus(); });

  const pr = await brew(gl, { wave: WAVE, smear: SMEAR, scene: SCENE(lo), atlas: ATLAS, hero: HERO(lo), down: DOWN, up: UP, grade: GRADE, edges: EDGES }), crowdP = new Program(gl, CROWD, CROWD_V), threadP = new Program(gl, THREAD, THREAD_V);
  await typeset([[`80px ${FONT}`, 'A wish']]);
  const mips = (t) => { gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.generateMipmap(gl.TEXTURE_2D); };
  const wave = target(gl, 256, 256, { mip: true, wrap: gl.REPEAT }); pass(gl, pr.wave, { uRes: [256, 256] }, wave); mips(wave); { const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, lo ? 4 : 8); }
  const cell = lo ? 160 : 256, atlas = target(gl, cell * 10, cell, { mip: true }); pass(gl, pr.atlas, { uRes: [cell * 10, cell], uK: 1 }, atlas); mips(atlas); gl.texParameterf(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 5);

  /* ------ who is up there: a stream from the far shore, a scattering behind it, some over the lake, a few close by */
  const buffer = (data, use) => { const vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, use); for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null); return { vao, b, data, n: data.length / 8 }; };
  const crowd = (() => {
    const n = lo ? 3400 : 7000, r = rng(23), all = [], add = (x, z, life, v, h, y) => all.push([x, z, r(), life, v, r(), h, y]);
    for (let i = 0; i < n * 0.55; i++) add(96 + r.gauss() * 44, -lerp(250, 430, r()), 45 + 135 * r(), 1.1 + 0.5 * r(), 1.5 + 0.5 * r(), 0.5);
    for (let i = 0; i < n * 0.13; i++) add(lerp(-330, 470, r()), -lerp(210, 430, r()), 60 + 120 * r(), 1.0 + 0.5 * r(), 1.4 + 0.5 * r(), 0.5);
    for (let i = 0; i < n * 0.31; i++) { const k = r() ** 0.75, z = lerp(24, 210, k); add((r() * 2 - 1) * lerp(40, 210, k) + z * 0.18, -z, 80 + 90 * r(), 0.9 + 0.6 * r(), 1.0 + 0.4 * r(), 1.5); }
    for (let i = 0; i < 44; i++) { const z = lerp(9, 26, r()), s = r() < 0.5 ? -1 : 1; add(s * z * lerp(0.30, 0.95, r()), -z, 40 + 24 * r(), 0.55 + 0.35 * r(), 0.95 + 0.2 * r(), 0.1); }
    return buffer(new Float32Array(all.sort((a, b) => a[1] - b[1]).flat()), gl.STATIC_DRAW);
  })();
  const own = [], ownB = buffer(new Float32Array(64 * 8), gl.DYNAMIC_DRAW), sprites = (b, n, u, T) => { gl.bindFramebuffer(gl.FRAMEBUFFER, T.fb); gl.viewport(0, 0, T.w, T.h); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(b.vao); crowdP.use().set(u); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.disable(gl.BLEND); };

  /* ------ words on paper */
  const IW = 1024, IH = 800, sheets = Array.from({ length: 3 }, () => { const c = document.createElement('canvas'); c.width = IW; c.height = IH; const tex = texture(gl, null, { w: IW, h: IH, mip: true }), an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4); return { c: c.getContext('2d'), el: c, tex, key: '' }; });
  const write = (s, text, shown = 999) => {
    const key = text + '|' + Math.min(shown, text.length); if (key === s.key) return; s.key = key; const c = s.c, words = text.trim().split(/\s+/).filter(Boolean).flatMap((w) => (w.length > 15 ? w.match(/.{1,15}/gu) : [w])); c.clearRect(0, 0, IW, IH); c.font = `100px ${FONT}`; let size = 0, lines = [];
    const fit = (max) => { const all = []; let line = ''; for (const w of words) { const next = line ? line + ' ' + w : w; if (line && c.measureText(next).width > max) { all.push(line); line = w; } else line = next; } if (line) all.push(line); return all; };
    for (let k = 1; k <= Math.min(6, words.length); k++) { let a = Math.max(...words.map((w) => c.measureText(w).width)) - 1, b = c.measureText(words.join(' ')).width + 1; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (fit(m).length <= k) b = m; else a = m; } const all = fit(b), z = Math.min(290, 100 * IW * 0.85 / b, IH * 0.97 / (all.length * 0.88)); if (z > size + 2) { size = z; lines = all; } }
    c.font = `${size}px ${FONT}`;
    const r = rng(text.length * 7 + 3); let used = 0; c.fillStyle = '#fff'; c.textBaseline = 'middle';
    lines.forEach((l, i) => { const n = clamp(shown - used, 0, l.length); used += l.length + 1; c.save(); c.translate(IW / 2 - c.measureText(l).width / 2 + (r() - 0.5) * 26, IH / 2 + (i - (lines.length - 1) / 2) * size * 0.88 + size * 0.04); c.rotate((r() - 0.5) * 0.05 - 0.014); c.fillText(l.slice(0, n), 0, 0); c.restore(); });
    s.tex.update(s.el, true); gl.bindTexture(gl.TEXTURE_2D, s.tex.tex); gl.generateMipmap(gl.TEXTURE_2D);
  };

  /* ------ what depends on the window */
  let T = null, dirty = true, wide = 1.6; const zones = new Float32Array(16), clean = document.documentElement.classList.contains('clean');
  const measure = () => { zones.fill(0); if (clean) return; [document.querySelector('.label'), document.querySelector('.next'), ui, document.querySelector('.top')].forEach((n, i) => { const b = n.getBoundingClientRect(); zones.set([(b.left + b.right) / 2 / stage.w, 1 - (b.top + b.bottom) / 2 / stage.h, b.width / 2 / stage.w, b.height / 2 / stage.h], i * 4); }); };
  stage.onResize(() => { dirty = true; wide = stage.w / stage.h; });
  const build = () => {
    if (!dirty) return; dirty = false; if (T) for (const t of [T.hdr, T.below, T.sm1, T.sm2, T.ldr, ...T.down, ...T.up]) t.free();
    const cw = stage.canvas.width, ch = stage.canvas.height, ss = CAP ? 1.5 : !lo && cw / stage.w < 1.4 && stage.scale > 0.95 ? 1.35 : 1, w = Math.round(cw * ss), h = Math.round(ch * ss), k = lo ? 0.5 : 0.7, bw = Math.max(2, Math.round(w * k)), bh = Math.max(2, Math.round(h * k));
    T = { w, h, cw, ch, hdr: target(gl, w, h), below: target(gl, bw, bh, { mip: true }), sm1: target(gl, bw, bh >> 1), sm2: target(gl, bw, bh >> 1), ldr: target(gl, w, h, { format: 'rgba8' }), down: [], up: [] }; let a = w, b = h; for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); T.down.push(target(gl, a, b)); if (i < 5) T.up.push(target(gl, a, b)); } measure();
  };

  /* ------ sound: soft bells in five notes, and water against the jetty */
  const FIVE = [220, 247.5, 277.2, 330, 370, 440, 495, 554.4, 660], bell = (i, g = 0.07, when = 0, pan = 0) => { const f = FIVE[clamp(i, 0, 8)]; [[1, 1, 3.4], [2.003, 0.42, 2.2], [2.76, 0.20, 1.2], [5.41, 0.07, 0.5]].forEach(([m, a, d]) => sound.tone({ f: f * m, a: 0.005, d, g: g * a, pan, wet: 0.7, when })); };
  let lap = null, nextBell = 4; const water = (t) => { if (!sound.on) return; lap ??= sound.bed({ type: 'lowpass', f: 420, q: 0.5, wet: 0.15 }); lap.level(0.045 + 0.035 * noise(t * 0.45) + 0.02 * noise(t * 1.3, 5)); lap.freq(380 + 190 * noise(t * 0.4, 9)); if (t > nextBell) { nextBell = t + 6 + 6 * Math.random(); bell(Math.floor(Math.random() * 6), 0.018, 0, Math.random() * 1.4 - 0.7); } };

  /* ------ a wish on its way */
  const EY = 1.5, J = [1.12, -6.9, 0.42], REST = [0, 1.06, -3.3]; let sheet = 0, time = 0, flow = 300, asked = 0, mineUp = 0; const flying = [];
  const fresh = () => ({ sheet: sheets[sheet++ % 3], text: '', s: -1, seed: 3 + sheet * 7.7, guest: false, age: 0 }); let wait = { ...fresh(), age: 9 };   // the first one is there and lit from the first picture on
  const send = (text, guest) => { const h = wait; h.text = text; h.guest = guest; h.s = 0; write(h.sheet, text); flying.push(h); wait = fresh(); write(wait.sheet, ''); if (flying.length > 2) retire(flying.shift()); [[0.35, 2], [1.6, 4], [2.9, 5], [4.4, 7], [6.4, 8]].forEach(([w, i]) => bell(i, 0.075, w)); sound.noise({ d: 0.9, a: 0.12, g: 0.10, type: 'bandpass', f: 500, to: 1500, q: 0.7, wet: 0.3 });
    if (!guest) { mineUp++; note.textContent = `Your words stay on this page. ${mineUp === 1 ? 'One brighter light is yours.' : `${mineUp} brighter lights are yours.`}`; } };
  /* then it takes its place left of the crowd, where it can be found again */
  const retire = (h) => { const n = own.length, a = (-0.14 + 0.22 * Math.sin(n * 2.4)) * clamp(wide / 1.6, 0.42, 1), D = 135 + 14 * (n % 4), e = 0.20 + 0.075 * ((n * 0.618) % 1); own.push({ p: [...(h.pos ?? REST)], to: [Math.sin(a) * D, EY + Math.tan(e) * D, -Math.cos(a) * D], text: h.text, guest: h.guest, seed: h.seed, age: 0 }); if (own.length > 60) own.shift(); if (!h.guest && h.text) { pick = own[own.length - 1]; pickT = 7; } };
  /* where it is, a number of seconds after you let go */
  const path = (h) => { const l = Math.max(0, h.s - 1.5), k = Math.max(0, l - 3); return [REST[0] + 0.30 * Math.sin(l * 0.9) * smooth(0, 2.2, l) + 0.20 * k ** 1.6, REST[1] + 0.05 * smooth(0.3, 1.4, h.s) + (l < 3 ? 0.2 * l * l : 1.8 + 1.2 * k + 0.34 * k * k), REST[2] + 1.2 * smooth(0, 3.2, l) - 1.1 * k ** 1.9 - 1.3 * Math.max(0, k - 3) ** 2.2]; };
  const turn = (spin, tx, tz) => { const Y = unit([tx, 1, tz]), x = [Math.cos(spin), 0, -Math.sin(spin)], d = dot(x, Y), X = unit(x.map((v, i) => v - Y[i] * d)); return [X, Y, cross(X, Y)]; };
  form.addEventListener('submit', (e) => { e.preventDefault(); const text = input.value.replace(/\s+/g, ' ').trim(); send(text, false); if (!text) note.textContent = 'Your words stay on this page. Some wishes are better unsaid.'; input.value = ''; if (touch) input.blur(); });
  input.addEventListener('input', () => { sound.noise({ d: 0.05, g: 0.03, type: 'bandpass', f: 2600 + 900 * Math.random(), q: 1.2 }); });
  const heroAt = { x: 0, y: 0, r: 0 }; stage.canvas.addEventListener('click', (e) => { const b = stage.canvas.getBoundingClientRect(); if (Math.hypot(e.clientX - b.left - heroAt.x, (e.clientY - b.top - heroAt.y) * 0.85) < heroAt.r) input.focus(); });
  const tag = el('p', { className: 'wish-tag' }); document.body.append(tag);

  /* ------ the autopilot writes and sends short wishes */
  let script = 0, turnN = 0, nudge = 0, nudgeT = 0, pick = null, pickT = 0, before = 0; const reel = []; stage.auto = () => ({ x: stage.w * 0.5, y: stage.h * 0.5, down: false });
  const cam = { pitch: 0.075, yaw: 0, k: 0.42, x: 0, y: 0 }, rings = new Float32Array(16), ring = { i: 0 }, push = [0, 0], fires = new Float32Array(12);
  window.__room = { ready: performance.now(), get: () => ({ chip, lo, flying: flying.map((h) => h.s), own: own.length, cam: { ...cam } }), send, set: (o) => { if (o.s !== undefined) { if (!flying.length) send(o.text ?? 'A dog. Any dog.', false); flying[0].s = o.s; flying[0].hold = true; } if (o.text !== undefined && o.s === undefined) input.value = o.text; } };

  const frame = (dt, now) => {
    const film = CAP && P.auto, t = film && now > 1 ? 1 + (now - 1) % 6 : now;
    build(); if (stage.frame % 40 === 2) measure(); const slow = calm() ? 0.4 : 1, tall = clamp((1.15 - wide) / 0.6), busy = document.activeElement === input || input.value !== ''; time += dt * slow; flow += dt * slow; water(t);
    if (film) { if (t < before) { flying.length = own.length = sheet = 0; wait = fresh(); Object.assign(cam, { pitch: 0.075, yaw: 0, k: Math.tan(23 * Math.PI / 180) }); } before = t; time = t; flow = 300 + t; wait.age = 9; }

    /* who is writing */
    if (film) { const text = WISHES[0]; if (!flying.length) { write(wait.sheet, text); if (t > 1.05) send(text, true); } const q = t - 1; if (flying.length) flying[0].s = q * 0.92 + 0.40 * Math.max(0, t - 4) ** 2; }
    else if (P.auto && !busy) { if (!flying.length) { script += pickT > 0 ? 0 : dt; const text = WISHES[turnN % WISHES.length], n = Math.floor((script - 0.8) / 0.075); write(wait.sheet, text, clamp(n, 0, 99)); if (n > 0 && n <= text.length && Math.floor((script - dt - 0.8) / 0.075) !== n) sound.noise({ d: 0.05, g: 0.025, type: 'bandpass', f: 2600 + 900 * Math.random(), q: 1.2 }); if (n > text.length + 14) { send(text, true); script = 0; turnN++; } } }
    else { script = 0; write(wait.sheet, input.value); }
    asked = damp(asked, busy && input.value ? 1 : 0, 3, dt);

    /* lanterns on their way */
    for (const h of flying) { if (!film && !h.hold) h.s += dt * (calm() ? 0.7 : 1); h.pos = path(h); } while (flying.length && flying[0].s > 13) retire(flying.shift());
    const lead = flying[flying.length - 1]; let follow = 0, aimP = 0.075, aimY = 0; if (lead) { const l = Math.max(0, lead.s - 1.5); follow = smooth(0.7, 2.7, l) * (1 - smooth(8, 10.4, l)) * (1 - asked) * (calm() ? 0.35 : 1); const p = lead.pos, dy = p[1] + 0.5 - EY, dz = Math.hypot(p[0], p[2]); aimP = Math.atan2(dy, dz) * 0.93; aimY = Math.atan2(p[0], -p[2]) * 0.8; }

    /* the camera */
    const mouse = !P.auto && P.type === 'mouse', mx = mouse ? clamp(P.nx, -1, 1) : 0, my = mouse ? clamp(P.ny, -1, 1) : 0, rate = film ? 7 : 3.4; cam.x = damp(cam.x, mx * 0.16 + (film ? 0 : 0.03 * Math.sin(time * 0.21)), 2, dt); cam.y = damp(cam.y, my * 0.05 + (film ? 0 : 0.012 * Math.sin(time * 0.5)), 2, dt);
    cam.pitch = damp(cam.pitch, lerp(lerp(0.075, 0.045, tall) + my * 0.018, aimP, follow), rate, dt); cam.yaw = damp(cam.yaw, lerp(mx * 0.05, aimY, follow), rate, dt); cam.k = damp(cam.k, Math.tan((lerp(lerp(23, 28, tall), lerp(30, 33, tall), follow)) * Math.PI / 180), rate * 0.7, dt);
    const e = [cam.x, EY + cam.y, 0], cp = Math.cos(cam.pitch), F = [Math.sin(cam.yaw) * cp, Math.sin(cam.pitch), -Math.cos(cam.yaw) * cp], R = unit([-F[2], 0, F[0]]), U = cross(R, F), view = [...R, ...U, ...F], hor = 0.5 - 0.5 * F[1] / U[1] / cam.k;
    push[0] = damp(push[0], mouse ? clamp(P.vx / stage.w, -1.5, 1.5) * 3.2 : 0, 0.9, dt); push[1] = damp(push[1], mouse ? clamp(-P.vy / stage.h, -1.5, 1.5) * 1.2 : 0, 0.9, dt);

    /* touch the lantern and it sways, touch the water and it rings */
    nudge = damp(nudge, 0, 1.1, dt); for (let i = 0; i < 4; i++) rings[i * 4 + 2] += dt;
    if (P.pressed && !P.auto) { const x = (P.x / stage.w * 2 - 1) * wide * cam.k, y = (1 - P.y / stage.h * 2) * cam.k, d = unit([0, 1, 2].map((i) => R[i] * x + U[i] * y + F[i])); const j = (J[2] - e[1]) / d[1], plank = d[1] < 0 && Math.abs(e[0] + d[0] * j) < J[0] && e[2] + d[2] * j > J[1];
      if (follow < 0.1 && Math.hypot(P.x - heroAt.x, (P.y - heroAt.y) * 0.85) < heroAt.r) { nudge = P.x < heroAt.x ? 1 : -1; nudgeT = time; sound.noise({ d: 0.12, g: 0.06, type: 'bandpass', f: 900, to: 400, q: 0.8, wet: 0.2 }); }
      else if (plank) sound.tone({ f: 190, to: 120, d: 0.09, g: 0.10, wet: 0.25 });
      else if (d[1] < -0.012) { const k = -e[1] / d[1]; rings.set([e[0] + d[0] * k, e[2] + d[2] * k, 0, clamp(-d[1] * 1.1 + 0.02, 0.03, 0.4)], ring.i++ % 4 * 4); sound.tone({ f: 620, to: 240, d: 0.16, g: 0.05, wet: 0.4, pan: clamp(P.nx, -1, 1) }); } }

    /* the big ones */
    const list = [], base = { uEye: e, uView: view, uLens: cam.k, uT: time, uK: 1, uFlow: flow, uPush: push }, sway = 0.5 + 0.5 * slow; fires.fill(0);
    const place = (h, waiting) => {
      const s = h.s, full = waiting ? 0.42 + 0.06 * noise(time * 0.4, h.seed) : lerp(0.42, 1, smooth(0.2, 2.1, s)), flick = 1 + 0.07 * noise(t * 8, h.seed) + 0.05 * noise(t * 17, h.seed + 4), flare = waiting ? 0 : 1.1 * Math.exp(-(((s - 0.32) / 0.20) ** 2)), power = (waiting ? 0.95 : lerp(0.95, 1.55, smooth(0.05, 1.3, s)) + flare * 0.5) * flick, loose = waiting ? 0 : smooth(1.5, 4, s);
      h.age += dt; const p = waiting ? [REST[0] + 0.035 * noise(time * 0.35, h.seed) * sway, REST[1] + 0.022 * Math.sin(time * 0.9), REST[2]] : h.pos, spin = 0.13 * noise(time * 0.23, h.seed + 2) + loose * 0.15 * Math.sin(s * 0.8 + 2.2) + smooth(6, 12, s) * 0.8, tx = 0.055 * noise(time * 0.5, h.seed + 5) + push[0] * 0.05 + loose * 0.05 * Math.sin(s * 1.3) + (waiting ? nudge * 0.13 * Math.sin((time - nudgeT) * 4.6) : 0), tz = 0.04 * noise(time * 0.45, h.seed + 8) + 0.03 * loose;
      const far = Math.hypot(p[0], p[2]), M = turn(spin, tx, tz), H = lerp(0.97, 1, full) * Math.max(1, far * 0.0145), alpha = waiting ? (flying.length ? Math.max(smooth(8.9, 10.2, lead.s), asked * smooth(3.4, 4.8, lead.s)) : 1) * smooth(0, flying.length || h.age < 1.4 ? 1.2 : 0, h.age) : 1; if (alpha < 0.004) return; const c = p.map((v, i) => v + M[1][i] * 0.5 * H); fires.set([p[0] + M[1][0] * 0.1, p[1] + M[1][1] * 0.1, p[2] + M[1][2] * 0.1, power * alpha * 5.5], Math.min(list.length, 2) * 4);
      list.push({ h, p, M: M.flat(), H, c, base: p, waiting, u: { uAt: [...p, H], uTurn: M.flat(), uState: [full, power * (1 + 0.8 * smooth(20, 80, far)), alpha, noise(t * 5, h.seed)], uInk: h.sheet.tex } });
    };
    place(wait, true); for (const h of flying) place(h, false); if (list.length === 0) fires.fill(0);
    const box = (c, H, W, HH) => { const d = [c[0] - e[0], c[1] - e[1], c[2] - e[2]], z = dot(d, F); if (z < 0.3) return null; const r = 0.72 * H / z / cam.k * HH / 2 * 1.06, x = (dot(d, R) / z / cam.k * HH + W) / 2, y = (dot(d, U) / z / cam.k * HH + HH) / 2; return [x, y, r]; };
    const lay = (u, c, H, tgt) => { const b = box(c, H, tgt.w, tgt.h); if (!b) return; const x0 = clamp(Math.floor(b[0] - b[2]), 0, tgt.w), y0 = clamp(Math.floor(b[1] - b[2]), 0, tgt.h), x1 = clamp(Math.ceil(b[0] + b[2]), 0, tgt.w), y1 = clamp(Math.ceil(b[1] + b[2]), 0, tgt.h); if (x1 <= x0 || y1 <= y0) return; gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, y0, x1 - x0, y1 - y0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); pass(gl, pr.hero, u, tgt); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); };

    /* yours, up there */
    let n = 0; for (let i = own.length - 1; i >= 0; i--) if (own[i].guest && own[i].age > 26) own.splice(i, 1); for (const w of own) { w.age += dt; const k = 1 - Math.exp(-dt * 0.10 * slow); for (let i = 0; i < 3; i++) w.p[i] += (w.to[i] + [2.2 * Math.sin(time * 0.07 + w.seed), 1.1 * Math.sin(time * 0.09 + w.seed * 2), 0][i] - w.p[i]) * k; ownB.data.set([w.p[0], w.p[1], w.p[2], w.guest ? 1 - smooth(14, 26, w.age) : 1, 0, w.guest ? 0.55 : lerp(0.55, 1.9, smooth(0, 4, w.age)), Math.max(1, Math.hypot(w.p[0], w.p[2]) * (w.guest ? 0.0145 : lerp(0.0145, 0.020, smooth(0, 4, w.age)))), lerp(2.2, w.guest ? 1.5 : 3.6, smooth(0, 3, w.age)) * (1 + 0.12 * noise(t * 5, w.seed))], n++ * 8); }
    if (n) { gl.bindBuffer(gl.ARRAY_BUFFER, ownB.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, ownB.data, 0, n * 8); }
    if (!P.auto && (P.type === 'mouse' || P.pressed)) { let best = P.type === 'mouse' ? 26 : 42; for (const w of own) { if (w.guest || !w.text) continue; const b = box([w.p[0], w.p[1] + 0.9, w.p[2]], 1, stage.w, stage.h), d = b ? Math.hypot(b[0] - P.x, stage.h - b[1] - P.y) : 99; if (d < best) { best = d; pick = w; pickT = P.type === 'mouse' ? 0.2 : 4; } } }
    pickT -= dt; if (pickT > 0 && follow < 0.2 && own.includes(pick)) { const b = box([pick.p[0], pick.p[1] + 0.9, pick.p[2]], 1, stage.w, stage.h); if (b) { tag.textContent = pick.text; tag.style.translate = `${Math.round(clamp(b[0], 140, stage.w - 140))}px ${Math.round(stage.h - b[1])}px`; } tag.classList.toggle('on', !!b); } else tag.classList.remove('on');

    const scene = { ...base, uShore: 1, uWave: wave, uRing: rings, uFire: fires, uJetty: J, uHor: hor }, full = { ...scene, uRes: [T.w, T.h], uMirror: 0 }, half = { ...scene, uRes: [T.below.w, T.below.h], uMirror: 1 };
    if (hor > -0.02) { pass(gl, pr.scene, { ...half, uBelow: wave, uSmear: wave }, T.below); sprites(crowd, crowd.n, { ...half, uAtlas: atlas, uOwn: 0 }, T.below); if (n) sprites(ownB, n, { ...half, uAtlas: atlas, uOwn: 1 }, T.below); for (const h of list) lay({ ...half, ...h.u }, [h.c[0], -h.c[1], h.c[2]], h.H, T.below); mips(T.below); const sm = [T.sm1.w, T.sm1.h]; pass(gl, pr.smear, { uA: T.below, uRes: sm, uStep: [0.026, 0], uSoft: 1.5 }, T.sm2); pass(gl, pr.smear, { uA: T.sm2, uRes: sm, uStep: [0, 0.022 / cam.k], uSoft: 0 }, T.sm1); }
    pass(gl, pr.scene, { ...full, uBelow: T.below, uSmear: T.sm1 }, T.hdr); sprites(crowd, crowd.n, { ...full, uAtlas: atlas, uOwn: 0 }, T.hdr); if (n) sprites(ownB, n, { ...full, uAtlas: atlas, uOwn: 1 }, T.hdr);
    const thread = (p, fade, power, drop) => { if (fade <= 0.01) return; gl.bindFramebuffer(gl.FRAMEBUFFER, T.hdr.fb); gl.viewport(0, 0, T.w, T.h); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(crowd.vao); threadP.use().set({ ...full, uA: [p[0], lerp(p[1] + 0.01, J[2] + 0.02, drop), p[2]], uB: [0.05, J[2], -3.75], uSag: [0.05 * Math.sin(time * 0.6) + drop * 0.25, -0.03 - drop * 0.1, 0], uFade: fade, uPower: power }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 50); gl.disable(gl.BLEND); };
    for (const h of list) { if (h.waiting) thread(h.p, h.u.uState[2] * 0.9, h.u.uState[1], 0); else if (h.h.s < 2.3) thread(h.h.s < 1.5 ? h.p : REST, 0.9 * (1 - smooth(1.7, 2.3, h.h.s)), h.u.uState[1], smooth(1.5, 2.2, h.h.s) ** 2); } for (const h of list) lay({ ...full, ...h.u }, h.c, h.H, T.hdr);
    { const b = box(list[0]?.c ?? REST, 1, stage.w, stage.h); if (b) { heroAt.x = b[0]; heroAt.y = stage.h - b[1]; heroAt.r = b[2] * 0.7; } if (mouse) stage.canvas.style.cursor = Math.hypot(P.x - heroAt.x, (P.y - heroAt.y) * 0.85) < heroAt.r && follow < 0.1 ? 'text' : 'default'; }

    let src = T.hdr; for (const d of T.down) { pass(gl, pr.down, { uA: src, uPx: [1 / src.w, 1 / src.h] }, d); src = d; } let up = T.down[5]; for (let i = 4; i >= 0; i--) { pass(gl, pr.up, { uA: T.down[i], uB: up, uPx: [1 / up.w, 1 / up.h], uRes: [T.up[i].w, T.up[i].h], uK: 0.60 }, T.up[i]); up = T.up[i]; }
    pass(gl, pr.grade, { uA: T.hdr, uB: T.up[0], uRes: [T.w, T.h], uBloom: 0.16, uZone: zones }, T.ldr); const show = (a, hard, to) => pass(gl, pr.edges, { uA: a, uHard: hard, uRes: [T.cw, T.ch], uT: t }, to); show(T.ldr, T.hdr);
    /* and it melts back into its own first second */
    if (film) { const i = Math.round(t * 60); if (now < 1.03 && i > 5) { if (i % 2) show(T.ldr, T.hdr, reel[i >> 1] = target(gl, T.cw, T.ch, { format: 'rgba8' })); } else if (reel[(i - 360) >> 1]) { const a = reel[(i - 360) >> 1]; gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, smooth(6.1, 7, t)); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); show(a, a); gl.disable(gl.BLEND); } }
  };
  stage.run(frame); window.__ready = true;
});
