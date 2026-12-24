/*
 * ELECTRIC RAY: a plasma globe on a table in a dark room.
 * The arcs are worked out in JavaScript as chains of short straight pieces that wander, rise with the warm gas, push
 * each other away and go for your finger. Each piece is drawn as a glowing line whose light is added up exactly from
 * end to end, so the joints never show. Then the arcs become the lamps: sixteen lights that travel along them light
 * the metal base, the lacquered table, the wall and the letters behind the globe, and throw their shadows.
 */
import { Stage, calm, CAP, params } from '../engine/stage.js';
import { room, start, el } from '../engine/frame.js';
import { context, Program, pass, target, GLSL, HEAD, VERT } from '../engine/gl.js';
import { clamp, lerp, damp, smooth, ease, noise, rng, TAU } from '../engine/math.js';
import { GLYPHS, layout } from '../glyphs.js';

/* ---------------------------------------------------------------- what stands where */
const GLYPH = `
uniform vec4 uSeg[96]; uniform vec3 uCount; uniform vec2 uRes;
float shape(vec2 p, int a, int b){
  float d = 1e9, s = 1.; for (int i = a; i < b; i++) { vec2 u = uSeg[i].xy, v = uSeg[i].zw, e = v - u, w = p - u; vec2 q = w - e * clamp(dot(w, e) / dot(e, e), 0., 1.); d = min(d, dot(q, q));
    bvec3 c = bvec3(p.y >= u.y, p.y < v.y, e.x * w.y > e.y * w.x); if (all(c) || all(not(c))) s = -s; } return s * sqrt(d);
}
void main(){ vec2 p = gl_FragCoord.xy / uRes * vec2(281., 140.) - 20.; ivec3 n = ivec3(uCount + .5); o = vec4(shape(p, 0, n.x), shape(p, n.x, n.y), shape(p, n.y, n.z), 1.); }`;


const WORLD = `
uniform vec3 uEye, uLens; uniform mat3 uView; uniform vec2 uRes; uniform vec4 uPlace; uniform float uMirror; uniform int uK; uniform sampler2D uGlyph;
const float WALL = -3.4, DP = 9., BEV = 1.3; const vec3 MID = vec3(0., 1.36, 0.);
void eye(vec2 fc, out vec3 ro, out vec3 rd){ vec2 uv = (fc * 2. - uRes) / uRes.y * uLens.x + uLens.yz; rd = normalize(uView * vec3(uv, 1.)); ro = uEye; if (uMirror > .5) { ro.y = -ro.y; rd.y = -rd.y; } }
vec3 toWord(vec3 p){ return vec3((p.x - uPlace.x) / uPlace.w + 120.5, (p.y - uPlace.y) / uPlace.w, (p.z - uPlace.z) / uPlace.w); }
float flat2(vec2 p){ vec2 c = clamp(p, vec2(-19.), vec2(260., 119.)); vec3 g = textureLod(uGlyph, (c + 20.) / vec2(281., 140.), 0.).rgb; return min(g.r, min(g.g, g.b)) + length(p - c); }
vec2 oct(vec3 n){ n /= abs(n.x) + abs(n.y) + abs(n.z); return n.z >= 0. ? n.xy : (1. - abs(n.yx)) * vec2(n.x >= 0. ? 1. : -1., n.y >= 0. ? 1. : -1.); }
vec3 unoct(vec2 e){ vec3 n = vec3(e, 1. - abs(e.x) - abs(e.y)); float t = max(-n.z, 0.); n.xy += vec2(n.x >= 0. ? -t : t, n.y >= 0. ? -t : t); return normalize(n); }`;

/* the turned base is one outline spun round; the letters are their outlines with a thickness */
const SHAPE = (lo) => WORLD + `
const vec2 T[14] = vec2[14](vec2(0., 0.), vec2(.84, 0.), vec2(.84, .042), vec2(.812, .06), vec2(.812, .082), vec2(.832, .10), vec2(.752, .385), vec2(.722, .418), vec2(.668, .432), vec2(.668, .540), vec2(.644, .564), vec2(.575, .564), vec2(.52, .50), vec2(0., .50));
float turned(vec3 q){ vec2 p = vec2(length(q.xz), q.y); float d = 1e9, s = 1.; for (int i = 0; i < 14 * uK; i++) { vec2 u = T[i], v = T[(i + 1) % 14], e = v - u, w = p - u, k = w - e * clamp(dot(w, e) / dot(e, e), 0., 1.); d = min(d, dot(k, k)); bvec3 c = bvec3(p.y >= u.y, p.y < v.y, e.x * w.y > e.y * w.x); if (all(c) || all(not(c))) s = -s; } return s * sqrt(d) - .004; }
float cut(vec3 q){ vec2 w = vec2(flat2(q.xy) + BEV, abs(q.z) - DP + BEV); return min(max(w.x, w.y), 0.) + length(max(w, 0.)) - BEV; }
vec2 crate(vec3 o, vec3 d, vec3 lo, vec3 hi){ vec3 a = (lo - o) / d, b = (hi - o) / d, n = min(a, b), f = max(a, b); return vec2(max(max(n.x, n.y), max(n.z, 0.)), min(f.x, min(f.y, f.z))); }
void main(){
  vec3 ro, rd, n = vec3(0., 0., 1.); eye(gl_FragCoord.xy, ro, rd); float t = 1e6, id = 0., from = uMirror > .5 ? -ro.y / rd.y : 0.; if (uMirror > .5 && rd.y <= 0.) { o = vec4(0., 0., 1e6, 0.); return; }
  if (rd.z < 0.) { t = (WALL - ro.z) / rd.z; id = 4.; } if (uMirror < .5 && rd.y < 0.) { float k = -ro.y / rd.y; if (k < t) { t = k; id = 2.; n = vec3(0., 1., 0.); } }
  /* the letters */
  { vec3 q = toWord(ro), a; vec2 b = crate(q, rd, vec3(-1., -.5, -DP - .5), vec3(242., 101., DP + .5)); float k = max(b.x, from / uPlace.w); if (k < b.y) for (int i = 0; i < ${lo ? 44 : 70} * uK; i++) { a = q + rd * k; float h = cut(a); if (h < .04) { if (k * uPlace.w < t) { t = k * uPlace.w; id = 3.; const vec2 e = vec2(.3, -.3); n = normalize(e.xyy * cut(a + e.xyy) + e.yyx * cut(a + e.yyx) + e.yxy * cut(a + e.yxy) + e.xxx * cut(a + e.xxx)); } break; } k += max(h, .06); if (k > b.y) break; } }
  /* the base */
  { vec2 b = crate(ro, rd, vec3(-.87, -.01, -.87), vec3(.87, .58, .87)); float k = max(b.x, from); if (k < b.y) for (int i = 0; i < ${lo ? 34 : 60} * uK; i++) { vec3 a = ro + rd * k; float h = turned(a); if (h < .0008) { if (k < t) { t = k; id = 1.; const vec2 e = vec2(.0012, -.0012); n = normalize(e.xyy * turned(a + e.xyy) + e.yyx * turned(a + e.yyx) + e.yxy * turned(a + e.yxy) + e.xxx * turned(a + e.xxx)); } break; } k += max(h * .95, .001); if (k > b.y) break; } }
  /* the electrode on its glass stem */
  { vec3 c = ro - MID; float b = dot(c, rd), h = b * b - dot(c, c) + .0135; if (h > 0.) { float k = -b - sqrt(h); if (k > from && k < t) { t = k; id = 5.; n = normalize(c + rd * k); } }
    float A = dot(rd.xz, rd.xz), B = dot(ro.xz, rd.xz), D = B * B - A * (dot(ro.xz, ro.xz) - .0024); if (D > 0.) { float k = (-B - sqrt(D)) / A, y = ro.y + rd.y * k; if (k > from && k < t && y > .5 && y < 1.28) { t = k; id = 6.; n = normalize(vec3(ro.x + rd.x * k, 0., ro.z + rd.z * k)); } } }
  o = vec4(oct(n), t, id);
}`;

/* ---------------------------------------------------------------- the arcs */
const SPARK_V = `#version 300 es
precision highp float; layout(location = 0) in vec4 aA; layout(location = 1) in vec4 aB; layout(location = 2) in vec4 aC;
uniform vec3 uEye, uLens; uniform mat3 uView; uniform vec2 uRes; uniform float uMirror, uReach; out vec2 vP; flat out vec4 vS; flat out vec4 vI; flat out vec2 vZ;
vec3 onto(vec3 p){ if (uMirror > .5) p.y = -p.y; vec3 q = (p - uEye) * uView; return vec3(((q.xy / q.z - uLens.yz) / uLens.x * uRes.y + uRes) * .5, q.z); }
void main(){
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); vec3 a = onto(aA.xyz), b = onto(aB.xyz); vec2 d = b.xy - a.xy; float L = length(d), k = uRes.y / uLens.x / (a.z + b.z); vec2 x = L > 1e-3 ? d / L : vec2(1., 0.), y = vec2(-x.y, x.x);
  float R = max(k * uReach * aC.z, 5.); vec2 p = mix(a.xy - x * R, b.xy + x * R, c.x) + y * R * (c.y * 2. - 1.); vP = vec2(dot(p - a.xy, x), dot(p - a.xy, y)); vS = vec4(L, k * aC.z, R, aC.w); vI = vec4(aA.w, aB.w, aC.xy); vZ = vec2((a.z + b.z) * .5, k); gl_Position = vec4(p / uRes * 2. - 1., 0., 1.);
}`;
const SPARK = `
uniform vec3 uPal[4]; uniform vec4 uHub; in vec2 vP; flat in vec4 vS; flat in vec4 vI; flat in vec2 vZ;
float ends(float x){ return sign(x) * sqrt(1. - exp(-1.2392 * x * x)); }
void main(){
  /* light of a straight glowing piece, added up from its start to its end: a hot thread and the glow around it */
  float L = vS.x, t = vP.x, d = vP.y, w = max(vS.y * .0036, .60), thin = min(1., vS.y * .0036 / .60), m = clamp(L > .01 ? t / L : .5, 0., 1.), power = mix(vI.x, vI.y, m), s = mix(vI.z, vI.w, m);
  float a = vS.y * .017 + .6, far = max(max(-t, t - L), 0.), q = 1. - min((d * d + far * far) / (vS.z * vS.z), 1.);
  float h = sqrt(d * d + a * a);
  float glow = (atan(t / h) - atan((t - L) / h)) / 3.14159 * a / h;
  if (vS.w > .5) glow = 1.4 * a * a / (d * d + t * t + a * a);
  float core = vS.w > .5 ? exp(-(d * d + t * t) / (2. * w * w * 6.)) : exp(-d * d / (2. * w * w)) * .5 * (ends(t / (w * 1.414)) - ends((t - L) / (w * 1.414)));
  vec3 g = s < .5 ? mix(uPal[0], uPal[1], smoothstep(.0, .5, s)) : mix(uPal[1], uPal[2], smoothstep(.62, 1., s)); if (vZ.x > uHub.w && length(gl_FragCoord.xy - uHub.xy) < uHub.z) discard;
  o = vec4((mix(uPal[3], g, .34 + .44 * smoothstep(.7, 1., s)) * core * 4.6 * thin + g * glow * q * q * .85) * power * (vZ.x > uHub.w ? .82 : 1.), 1.);
}`;

/* ---------------------------------------------------------------- light on things */
const LIGHT = (lo) => WORLD + `
uniform sampler2D uG, uBelow, uBelowArc; uniform vec4 uL[16]; uniform vec3 uLC[16], uPal[4]; uniform vec4 uHeart; uniform float uAmp; ${GLSL.hash}${GLSL.noise}
/* how much of a lamp gets past the letters and past the base */
float past(vec3 p, vec3 l){ float k = 1.; if (p.z < uPlace.z - .2 && l.z > uPlace.z) { float a = (uPlace.z - p.z) / (l.z - p.z); vec3 q = toWord(mix(p, l, a)); float soft = 1.5 + 13. * a / (1. - a); k *= smoothstep(-soft, soft, flat2(q.xy)); }
  if (p.y < .3) { float a = (.30 - p.y) / max(l.y - p.y, .05); if (a < 1.) k *= smoothstep(.66, .98, length(mix(p, l, a).xz)); } return k; }
void main(){
  vec3 ro, rd; eye(gl_FragCoord.xy, ro, rd); vec4 g = texelFetch(uG, ivec2(gl_FragCoord.xy), 0); int id = int(g.w + .5); vec3 p = ro + rd * g.z, n = unoct(g.xy), v = -rd, col = vec3(0.); if (id == 0) { o = vec4(0., 0., 0., 1.); return; }
  if (id == 5) { float k = max(dot(n, v), 0.); o = vec4(uPal[0] * (1.6 + 2.2 * k) * uAmp + uPal[3] * pow(k, 3.) * 1.5 * uAmp, 1.); return; }
  vec3 alb = vec3(.34), f0 = vec3(.05), room = vec3(0.); float rough = .30; bool shade = false;
  if (id == 1) { float ring = p.y > .11 && p.y < .37 ? sin((p.y - .11) * 190.) : 0.; n = normalize(n + vec3(0., ring * .10 + (vnoise(vec2(p.y * 900., 3.)) - .5) * .10, 0.)); alb = vec3(.012); f0 = vec3(.50, .49, .52); rough = .30;
    /* turned metal smears the window and the door behind you into upright bands */
    vec3 r = reflect(rd, n); float az = atan(r.x, r.z), up = smoothstep(-.75, .1, r.y); room = (vec3(.20, .31, .58) * (exp(-pow((az + 1.12) / .30, 2.)) + .30 * exp(-pow((az + .35) / .55, 2.))) * .46 + vec3(1., .50, .20) * exp(-pow((az - 1.02) / .085, 2.)) * .22) * (.62 + .38 * ring) * up; }
  else if (id == 2) { vec2 q = p.xz * vec2(1.1, 9.) + vec2(0., fbm(p.xz * vec2(.8, 2.5)) * 5.); float grain = fbm(q * 1.7), pore = vnoise(p.xz * vec2(5., 190.)); alb = mix(vec3(.050, .029, .020), vec3(.135, .074, .047), grain * grain * 1.6) * (.75 + .4 * pore); rough = .24; shade = true; }
  else if (id == 4) { float a = fbm(p.xy * 2.3), b = vnoise(p.xy * 21.); n = normalize(n + vec3(vnoise(p.xy * 13.) - .5, vnoise(p.xy * 13. + 40.) - .5, 0.) * .07); float j = abs(fract(p.x / 1.24 + .18) - .5) * 1.24; alb = vec3(.62, .60, .64) * (.60 + .6 * a + .08 * b) * smoothstep(.004, .014, j); rough = .8; shade = true; }
  else if (id == 6) { float k = 1. - abs(dot(n, v)); col = uPal[1] * (.05 + .55 * k * k) * uAmp; alb = vec3(.02); rough = .1; }
  else if (id == 3 && uPlace.z < -3.) alb = vec3(1.25);
  float a2 = rough * rough; a2 *= a2; float nv = max(dot(n, v), 1e-3); vec3 key = shade ? vec3(0.) : vec3(1.);
  ${lo ? 'float one = shade ? past(p, uHeart.xyz) : 1.;' : ''}
  for (int i = 0; i < 16 * uK; i++) {
    vec3 l = uL[i].xyz - p; float d2 = dot(l, l); l /= sqrt(d2); float nl = dot(n, l); if (nl <= 0.) continue; vec3 h = normalize(l + v); float nh = max(dot(n, h), 0.), q = nh * nh * (a2 - 1.) + 1., D = a2 / (3.14159 * q * q), V = .25 / mix(nl * nv, 1., .25 + .4 * rough); vec3 F = f0 + (1. - f0) * pow(1. - max(dot(l, h), 0.), 5.);
    col += uLC[i] * nl / (d2 + .06) * (alb * .3183 + F * min(D * V, 24.))${lo ? ' * one' : ' * (shade ? past(p, uL[i].xyz) : 1.)'};
  }
  /* a little night comes in through the window behind you */
  { const vec3 W = vec3(-.62, .42, .66); float nl = max(dot(n, W), 0.); vec3 h = normalize(W + v); col += vec3(.20, .30, .52) * (alb * (.105 * nl + .012) + f0 * .30 * pow(max(dot(n, h), 0.), 60.)) + room; }
  if (id == 3) col *= mix(.45, 1., smoothstep(0., .22, p.y - uPlace.y)) ;
  if (id == 2 && uMirror < .5) { vec2 u = gl_FragCoord.xy / uRes, wob = (vec2(vnoise(p.xz * vec2(3., 26.)), vnoise(p.xz * vec2(3., 26.) + 9.)) - .5) * vec2(.0035, .010); float F = .040 + .96 * pow(1. - nv, 5.), away = clamp(length(p.xz) - .8, 0., 3.); vec3 r = textureLod(uBelow, u + wob, .6).rgb + textureLod(uBelowArc, u + wob, .8).rgb * .7 + textureLod(uBelowArc, u + wob, 3.4).rgb * .5; col += r * F * 1.25 * (1. - .12 * away); }
  o = vec4(min(col, vec3(60.)), 1.);
}`;

/* ---------------------------------------------------------------- the glass */
const GLOBE = (lo) => WORLD + `
uniform sampler2D uG, uBack, uArc, uSoft; uniform vec4 uL[16], uTip[4]; uniform vec3 uLC[16], uPal[4]; uniform float uAmp, uT; ${GLSL.hash}${GLSL.noise}
/* the room behind you, as the glass sees it: a tall window at night on the left, a door left ajar on the right */
vec3 den(vec3 d){
  vec3 c = vec3(.006, .007, .012) * (1. + d.y); if (d.x < -.05) { vec2 q = d.yz * (4.6 / -d.x); vec2 a = abs(q - vec2(3.3, 1.3)) - vec2(1.5, 1.35); float in_ = smoothstep(.06, -.05, max(a.x, a.y)), bar = smoothstep(.04, .10, abs(q.y - 1.3)) * smoothstep(.04, .10, abs(abs(q.x - 3.3) - .52)); c += vec3(.28, .43, .80) * (2.3 - .30 * q.x) * in_ * bar * 1.15; }
  if (d.x > .05) { vec2 q = d.yz * (5.2 / d.x); float in_ = smoothstep(.10, .0, abs(q.y - 2.6) - .055) * smoothstep(-1.3, -1.2, q.x) * smoothstep(2.3, 2.2, q.x); c += vec3(1.0, .52, .22) * in_ * 2.4; } return c; }
void main(){
  vec3 ro, rd; vec2 fc = gl_FragCoord.xy, u = fc / uRes; eye(fc, ro, rd); vec4 g = texelFetch(uG, ivec2(fc), 0); vec3 col = texelFetch(uBack, ivec2(fc), 0).rgb, c = ro - MID; float b = dot(c, rd), m2 = dot(c, c) - b * b, t0 = -b - sqrt(max(1. - m2, 0.)); bool hid = g.w > .5 && g.w < 1.5 && g.z < -b || g.w > 1.5 && g.w < 3.5 && g.z < t0;
  if (m2 < 1. && !hid) {
    float s = sqrt(1. - m2); vec3 n = c + rd * t0, nb = -(c + rd * (-b + s)); float k = s, F = .04 + .96 * pow(1. - k, 5.), edge = pow(1. - k, 3.);
    col *= mix(.62, .44, edge); col += texelFetch(uArc, ivec2(fc), 0).rgb;
    /* the gas itself glows a little, most of all round the electrode */
    float hz = (atan(s / sqrt(m2 + .012)) / sqrt(m2 + .012)); col += uPal[0] * hz * .010 * uAmp + uPal[1] * s * .008 * uAmp;
    /* the arcs again, small and faint, in the far wall of the glass, and in the near one */
    vec2 hub = u - (((((MID - uEye) * uView).xy / ((MID - uEye) * uView).z - uLens.yz) / uLens.x) * vec2(uRes.y / uRes.x, 1.) * .5 + .5); float far = sqrt(m2);
    col += textureLod(uSoft, u - hub * (1.62 + .5 * far), 0.).rgb * (.035 + .10 * F) * smoothstep(1., .75, far) + textureLod(uSoft, u - hub * .24, 0.).rgb * (.02 + .5 * F * edge);
    /* what the arcs do to the glass: it lights up where they land, more where it has been touched */
    float grime = fbm(n.xy * 3.1 + 4.), smear = smoothstep(.52, .8, fbm(vec2(n.x * 2. + n.y * 1.3, n.y * 7. - n.x * 3.) + 7.)); vec3 lit = vec3(0.);
    for (int i = 0; i < 16 * uK; i++) { vec3 l = uL[i].xyz - MID; float a = dot(n - l, n - l), z = dot(-nb - l, -nb - l); lit += uLC[i] * (1. / (a + .05) + .7 / (z + .05)); } col += lit * (.0006 + .0024 * grime * grime + .0030 * smear + .030 * edge + .020 * smoothstep(.10, .0, abs(k - .10)));
    /* the room in the glass, once in the near wall and once, upside down, in the far one */
    col += den(reflect(rd, n)) * F * 1.7 + den(reflect(rd, nb)) * (F * .8 + .012);
    for (int i = 0; i < 2 * uK; i++) { vec3 q = n - uTip[i].xyz; float d = dot(q, q), w = uTip[i].w; col += w * (uPal[2] * (1.3 * exp(-d * 420.) + .22 / (1. + d * 700.)) + uPal[3] * 2.6 * exp(-d * 2600.)); }
  }
  o = vec4(min(col, vec3(90.)), 1.);
}`;

/* ---------------------------------------------------------------- the lens */
const DOWN = `uniform sampler2D uA; uniform vec2 uPx; void main(){ vec2 c = gl_FragCoord.xy * 2. * uPx; vec4 s = textureLod(uA, c, 0.) * 4.; s += textureLod(uA, c + uPx * vec2(1.5, 1.5), 0.) + textureLod(uA, c + uPx * vec2(-1.5, 1.5), 0.) + textureLod(uA, c + uPx * vec2(1.5, -1.5), 0.) + textureLod(uA, c - uPx * 1.5, 0.); o = s / 8.; }`;
const UP = `uniform sampler2D uA, uB; uniform vec2 uPx, uRes; uniform float uK; void main(){ vec2 c = gl_FragCoord.xy / uRes; vec3 s = vec3(0.); for (int i = 0; i < 9; i++) { vec2 g = vec2(i % 3, i / 3) - 1.; s += textureLod(uB, c + g * uPx, 0.).rgb * (2. - abs(g.x)) * (2. - abs(g.y)); } o = vec4(mix(textureLod(uA, c, 0.).rgb, s / 16., uK), 1.); }`;
const GRADE = `
uniform sampler2D uA, uB; uniform vec2 uRes; uniform float uBloom; uniform vec4 uZone[4];
vec3 film(vec3 c){ c = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777) * c; c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081); return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c, 0., 1.); }
void main(){
  vec2 u = gl_FragCoord.xy / uRes; vec3 c = mix(textureLod(uA, u, 0.).rgb, textureLod(uB, u, 0.).rgb, uBloom); vec2 v = u - .5; c *= 1. - .7 * dot(v, v);
  float hold = 0.; for (int i = 0; i < 4; i++) { vec2 d = max(abs(u - uZone[i].xy) - uZone[i].zw, 0.) * vec2(uRes.x / uRes.y, 1.); float q = max(1. - length(d) / .34, 0.); hold = max(hold, q * q * (3. - 2. * q) * step(.001, uZone[i].z)); }
  if (hold > 0.) { float l = dot(c, vec3(.25, .6, .15)), h = exp(mix(4., -2.1, hold)); c *= mix(1., .34, hold) * h / (h + l); }
  c = film(c * 1.6); c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); o = vec4(c, dot(c, vec3(.299, .587, .114)));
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

/* the outlines of the letters, cut into short straight pieces */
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

/* ---------------------------------------------------------------- what the globe is filled with: glow at the electrode, along the arc, where it lands, and the thread itself */
const GAS = {
  Argon: [[0.20, 0.13, 1.0], [0.44, 0.17, 1.0], [1.0, 0.24, 0.55], [1.0, 0.80, 1.0]],
  Neon: [[1.0, 0.13, 0.03], [1.0, 0.17, 0.035], [1.0, 0.34, 0.10], [1.0, 0.74, 0.46]],
  Krypton: [[0.36, 0.62, 0.62], [0.40, 0.80, 0.62], [0.80, 0.80, 0.92], [0.94, 1.0, 0.95]],
  Xenon: [[0.10, 0.28, 1.0], [0.16, 0.42, 1.0], [0.52, 0.55, 1.0], [0.82, 0.94, 1.0]],
};

start(async () => {
  window.__ready = false; const { ui, sound } = room();
  const stage = new Stage({ dpr: 2, budget: 3.2, min: 0.45 }), gl = context(stage.canvas), P = stage.pointer, C = [0, 1.36, 0], RI = 0.985;
  const chip = String(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)), lo = params.get('q') === 'low' || (params.get('q') !== 'high' && !CAP && (/intel|mali|adreno|powervr|swiftshader|llvmpipe|basic render/i.test(chip) || matchMedia('(pointer: coarse)').matches));
  stage.canvas.setAttribute('role', 'img'); stage.canvas.setAttribute('aria-label', 'A plasma globe in a dark room. Touch the glass, or use the arrow keys, and the arcs come to your finger.'); stage.canvas.tabIndex = 0;
  if (!CAP) Object.assign(stage.canvas.style, { opacity: 0, transition: 'opacity 1.2s' });
  const pr = await brew(gl, { glyph: GLYPH, shape: SHAPE(lo), light: LIGHT(lo), globe: GLOBE(lo), down: DOWN, up: UP, grade: GRADE, edges: EDGES }), spark = new Program(gl, SPARK, SPARK_V);
  const outline = segments('RAY'), glyph = target(gl, 1024, 512); pass(gl, pr.glyph, { uSeg: outline.data, uCount: outline.ends, uRes: [1024, 512] }, glyph);

  /* ------ the pieces of all arcs live in one buffer */
  const MAX = 1900, seg = new Float32Array(MAX * 12), buf = gl.createBuffer(), vao = gl.createVertexArray(); let count = 0;
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, seg.byteLength, gl.DYNAMIC_DRAW); for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null);
  const sparks = (u, t) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, t.w, t.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); if (!count) return; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(vao); spark.use().set(u); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count); gl.disable(gl.BLEND); };

  /* ------ what depends on the window */
  let T = null, dirty = true, fresh = true, wide = 1.6; const zones = new Float32Array(16), clean = document.documentElement.classList.contains('clean');
  const measure = () => { zones.fill(0); if (clean) return; [document.querySelector('.label'), document.querySelector('.next'), ui, document.querySelector('.top')].forEach((n, i) => { const b = n.getBoundingClientRect(); zones.set([(b.left + b.right) / 2 / stage.w, 1 - (b.top + b.bottom) / 2 / stage.h, b.width / 2 / stage.w, b.height / 2 / stage.h], i * 4); }); };
  stage.onResize(() => { dirty = true; wide = stage.w / stage.h; });
  const build = () => {
    if (!dirty) return; dirty = false; fresh = true; if (T) for (const t of [T.g, T.g2, T.back, T.below, T.arc, T.arc2, T.hdr, T.ldr, ...T.soft, ...T.down, ...T.up]) t.free();
    const cw = stage.canvas.width, ch = stage.canvas.height, ss = CAP ? 1.5 : !lo && cw / stage.w < 1.4 && stage.scale > 0.95 ? 1.35 : 1, w = Math.round(cw * ss), h = Math.round(ch * ss), w2 = Math.max(2, w >> 1), h2 = Math.max(2, h >> 1), geo = { format: 'rgba32f', filter: gl.NEAREST }; T = { w, h, w2, h2, cw, ch, g: target(gl, w, h, geo), g2: target(gl, w2, h2, geo), back: target(gl, w, h), below: target(gl, w2, h2, { mip: true }), arc: target(gl, w, h), arc2: target(gl, w2, h2, { mip: true }), hdr: target(gl, w, h), ldr: target(gl, w, h, { format: 'rgba8' }), soft: [], down: [], up: [] };
    let a = w, b = h; for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); if (i < 2) T.soft.push(target(gl, a, b)); T.down.push(target(gl, a, b)); if (i < 5) T.up.push(target(gl, a, b)); } measure();
  };

  /* ------ controls */
  let gas = 'Argon', pal = GAS.Argon.map((c) => [...c]), relight = 0; const tap = new Map();
  const pick = (name) => { gas = name; relight = 0.55; for (const b of ui.children) b.setAttribute('aria-checked', b.textContent === name); crackle(0, 0.16); };
  ui.className = 'dock gas-dock'; ui.setAttribute('role', 'radiogroup'); ui.setAttribute('aria-label', 'Gas in the globe');
  for (const name of Object.keys(GAS)) ui.append(el('button', { type: 'button', className: 'chip', role: 'radio', 'aria-checked': name === gas, onclick: () => pick(name) }, name));
  const spot = (e) => { const b = stage.canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  stage.canvas.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') tap.set(e.pointerId, spot(e)); }); addEventListener('pointermove', (e) => { if (tap.has(e.pointerId)) tap.set(e.pointerId, spot(e)); }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => tap.delete(e.pointerId));
  const kb = { x: 0, y: 0, left: 0 }; stage.canvas.addEventListener('keydown', (e) => { const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1], ' ': [0, 0], Enter: [0, 0] }[e.key]; if (!k) return; e.preventDefault(); if (kb.left <= 0) kb.x = kb.y = 0.15; kb.x = clamp(kb.x + k[0] * 0.09, -0.8, 0.8); kb.y = clamp(kb.y + k[1] * 0.09, -0.5, 0.85); kb.left = 1.6; });

  /* ------ sound: the hum of the mains and small sparks */
  let hum = null; const buzz = (on, press) => {
    if (!sound.on) return; const c = sound.ctx; if (!hum) { const out = c.createGain(), lp = c.createBiquadFilter(); out.gain.value = 0; lp.type = 'lowpass'; lp.Q.value = 2; lp.connect(out).connect(sound.master); hum = { out, lp, osc: [[100, 'sawtooth', 0.26], [200.4, 'square', 0.10], [300, 'sawtooth', 0.09], [50, 'sine', 0.5]].map(([f, type, g]) => { const o = c.createOscillator(), v = c.createGain(); o.type = type; o.frequency.value = f; v.gain.value = g; o.connect(v).connect(lp); o.start(); return { o, f }; }) }; }
    const at = c.currentTime; for (const { o, f } of hum.osc) o.frequency.setTargetAtTime(f * (1 + 0.16 * press), at, 0.5); hum.lp.frequency.setTargetAtTime(320 + 1500 * press, at, 0.12); hum.out.gain.setTargetAtTime(on * (0.05 + 0.16 * press), at, 0.09);
  };
  const crackle = (x, g) => sound.noise({ d: 0.03 + 0.05 * g, a: 0.001, g: 0.5 * g, type: 'bandpass', f: 2600 + 4200 * Math.random(), q: 1.6, pan: clamp(x, -1, 1), wet: 0.2 });

  /* ------ the arcs */
  const N = 13, STEPS = lo ? 22 : 32, r = rng(5), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; a[0] /= l; a[1] /= l; a[2] /= l; return a; };
  const fil = Array.from({ length: N }, (_, i) => { const y = 0.86 - 1.42 * (i + 0.5) / N, a = i * 2.39996 + 0.7, q = Math.sqrt(1 - y * y); return { u: [q * Math.cos(a), y, q * Math.sin(a)], v: [0, 0, 0], root: [q * Math.cos(a), y, q * Math.sin(a)], seed: 3.7 + i * 7.31, on: 0, want: 1, flash: 0, grab: 0, fin: 0, order: 0, wait: 0.15 + 0.12 * i, A: [1, 0, 0], B: [0, 0, 1], pts: new Float32Array((STEPS + 1) * 3), age: r() * 9 }; });
  const lamps = new Float32Array(64), lampC = new Float32Array(48), tips = new Float32Array(16), fingers = [{ d: [0, 0, 1], on: 0, hold: 0 }, { d: [0, 0, 1], on: 0, hold: 0 }]; let time = 0, amp = 0;
  const push = (ax, ay, az, i0, bx, by, bz, i1, s0, s1, w, kind) => { if (count >= MAX) return; const k = count++ * 12; seg[k] = ax; seg[k + 1] = ay; seg[k + 2] = az; seg[k + 3] = i0; seg[k + 4] = bx; seg[k + 5] = by; seg[k + 6] = bz; seg[k + 7] = i1; seg[k + 8] = s0; seg[k + 9] = s1; seg[k + 10] = w; seg[k + 11] = kind; };
  const F = [0, 0, 0], Q = [0, 0, 0];
  /* where it meets the glass an arc splays out into a small hand */
  const land = (d, A, B, power, seed, t) => {
    const x = C[0] + d[0] * RI, y = C[1] + d[1] * RI, z = C[2] + d[2] * RI; push(x, y, z, power * 0.55, x, y, z, power * 0.55, 1, 1, 1.5, 1);
    for (let k = 0; k < 5; k++) { const a = k * 1.2566 + noise(seed + k * 3.1, t * 0.9) * 1.5, l = 0.030 + 0.040 * Math.abs(noise(seed + k * 1.7, t * 1.7, 4)), c = Math.cos(a) * l, s = Math.sin(a) * l; Q[0] = d[0] + A[0] * c + B[0] * s; Q[1] = d[1] + A[1] * c + B[1] * s; Q[2] = d[2] + A[2] * c + B[2] * s; unit(Q); push(x, y, z, power * 0.6, C[0] + Q[0] * RI, C[1] + Q[1] * RI, C[2] + Q[2] * RI, 0, 1, 1, 0.75, 0); }
  };
  const draw = (f, t) => {
    const u = f.u, g = f.grab, pow = f.on * (1 + 0.10 * noise(f.seed, t * 6)) + f.flash; if (pow < 0.01) return; const { A, B, pts, root, seed } = f;
    { const ref = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; A[0] = u[1] * ref[2] - u[2] * ref[1]; A[1] = u[2] * ref[0] - u[0] * ref[2]; A[2] = u[0] * ref[1] - u[1] * ref[0]; unit(A); B[0] = u[1] * A[2] - u[2] * A[1]; B[1] = u[2] * A[0] - u[0] * A[2]; B[2] = u[0] * A[1] - u[1] * A[0]; }
    const wild = lerp(1, 0.72, g), rise = 0.17 * (1 - Math.abs(u[1])) * lerp(1, 0.5, g);
    for (let j = 0; j <= STEPS; j++) {
      const s = j / STEPS, k = 1 - s, b0 = k * k * k * 0.116, b1 = 3 * k * k * s * 0.46, b2 = 3 * k * s * s * 0.80, b3 = s * s * s * RI, e = Math.min(1, s * 5) * Math.sqrt(k) * wild * Math.min(1, 0.25 + s * 1.3);
      let n1 = noise(s * 1.5 - t * 0.30 + seed, t * 0.21, seed) * 0.30 + noise(s * 4.4 - t * 0.8 + seed, t * 0.55, seed + 9) * 0.105 + noise(s * 12 - t * 2.3, t * 1.8, seed + 21) * 0.036 + noise(s * 30, t * 6, seed + 33) * 0.012;
      let n2 = noise(s * 1.5 - t * 0.30 + seed, t * 0.21, seed + 50) * 0.30 + noise(s * 4.4 - t * 0.8 + seed, t * 0.55, seed + 59) * 0.105 + noise(s * 12 - t * 2.3, t * 1.8, seed + 71) * 0.036 + noise(s * 30, t * 6, seed + 83) * 0.012;
      if (g > 0.02) { const q = 70 + f.fin * 13, y = s * 2.1 - t * 0.9 + q, z = s * 6 - t * 2.1 + q, h = g * 0.86; n1 = lerp(n1, noise(y, t * 0.5, q) * 0.30 + noise(z, t * 1.3, q + 9) * 0.12 + n1 * 0.26, h); n2 = lerp(n2, noise(y, t * 0.5, q + 50) * 0.30 + noise(z, t * 1.3, q + 59) * 0.12 + n2 * 0.26, h); }
      for (let i = 0; i < 3; i++) F[i] = root[i] * (b0 + b1) + u[i] * (b2 + b3) + (A[i] * n1 + B[i] * n2) * e * 1.25; F[1] += (b1 * 0.35 + b2) * rise;
      const l = Math.hypot(F[0], F[1], F[2]), q = l > RI ? RI / l : 1; pts[j * 3] = C[0] + F[0] * q; pts[j * 3 + 1] = C[1] + F[1] * q; pts[j * 3 + 2] = C[2] + F[2] * q;
    }
    const thick = lerp(1, 1.12, g), split = 0.62; for (let j = 0; j < STEPS; j++) { const s0 = j / STEPS, s1 = (j + 1) / STEPS, p0 = pow * lerp(1.12, 0.92, s0) * lerp(1, 0.66, smooth(split, 1, s0) * (1 - g)), p1 = pow * lerp(1.12, 0.92, s1) * lerp(1, 0.66, smooth(split, 1, s1) * (1 - g)); push(pts[j * 3], pts[j * 3 + 1], pts[j * 3 + 2], p0, pts[j * 3 + 3], pts[j * 3 + 4], pts[j * 3 + 5], p1, s0, s1, thick, 0); }
    land(u, A, B, pow * lerp(0.9, 0.7, g), seed, t);
    /* side branches near the glass */
    for (let k = 0; k < 3; k++) {
      const sb = 0.56 + 0.13 * k + 0.05 * noise(seed + k * 5, t * 0.4), j = Math.floor(sb * STEPS), a = k * 2.2 + seed + noise(seed + k * 11, t * 0.26) * 2.2, rad = lerp(0.30, 0.075, g) * (0.75 + 0.7 * noise(seed + k * 7.7, t * 0.33, 2)), c = Math.cos(a) * rad, s = Math.sin(a) * rad, sx = pts[j * 3], sy = pts[j * 3 + 1], sz = pts[j * 3 + 2], q = pow * (0.52 - 0.08 * k);
      const d = [u[0] + A[0] * c + B[0] * s, u[1] + A[1] * c + B[1] * s, u[2] + A[2] * c + B[2] * s]; unit(d); const ex = C[0] + d[0] * RI, ey = C[1] + d[1] * RI, ez = C[2] + d[2] * RI, m = j + 2, hx = pts[m * 3], hy = pts[m * 3 + 1], hz = pts[m * 3 + 2]; let x0 = sx, y0 = sy, z0 = sz;
      for (let i = 1; i <= 7; i++) { const w = i / 7, v = 1 - w, e = w * v * 0.30, n1 = noise(w * 3 + seed + k, t * 1.1, k + 3) * e + noise(w * 9, t * 3, seed + k) * e * 0.35, n2 = noise(w * 3 + seed + k, t * 1.1, k + 23) * e + noise(w * 9, t * 3, seed + k + 9) * e * 0.35, x1 = v * v * sx + 2 * v * w * (hx * 0.6 + ex * 0.4) + w * w * ex + A[0] * n1 + B[0] * n2, y1 = v * v * sy + 2 * v * w * (hy * 0.6 + ey * 0.4) + w * w * ey + A[1] * n1 + B[1] * n2, z1 = v * v * sz + 2 * v * w * (hz * 0.6 + ez * 0.4) + w * w * ez + A[2] * n1 + B[2] * n2; push(x0, y0, z0, q * lerp(1, 0.8, (i - 1) / 7), x1, y1, z1, q * lerp(1, 0.8, w), lerp(sb, 1, (i - 1) / 7), lerp(sb, 1, w), 0.72, 0); x0 = x1; y0 = y1; z0 = z1; }
      land(d, A, B, q * 0.8, seed + k * 4, t);
    }
    /* hairs that never arrive */
    if (g < 0.6) for (let k = 0; k < 3; k++) { const life = (t * (0.35 + 0.1 * k) + seed * 0.37 + k * 0.33) % 1, sb = 0.18 + 0.55 * ((seed * 1.7 + k * 0.41 + Math.floor(t * (0.35 + 0.1 * k) + seed * 0.37 + k * 0.33) * 0.618) % 1), j = Math.floor(sb * STEPS), a = seed + k * 2.4 + Math.floor(t * 0.35 + k) * 1.7, len = 0.10 + 0.16 * life, q = pow * 0.34 * Math.sin(life * Math.PI) * (1 - g * 1.6); let x0 = pts[j * 3], y0 = pts[j * 3 + 1], z0 = pts[j * 3 + 2]; const cx = A[0] * Math.cos(a) + B[0] * Math.sin(a) + u[0] * 0.8, cy = A[1] * Math.cos(a) + B[1] * Math.sin(a) + u[1] * 0.8 + 0.2, cz = A[2] * Math.cos(a) + B[2] * Math.sin(a) + u[2] * 0.8; for (let i = 1; i <= 4; i++) { const w = i / 4, n1 = noise(w * 5 + seed, t * 2, k) * 0.05 * w, x1 = pts[j * 3] + cx * len * w + n1, y1 = pts[j * 3 + 1] + cy * len * w + n1 * 0.7, z1 = pts[j * 3 + 2] + cz * len * w - n1; push(x0, y0, z0, q * (1 - (i - 1) / 4), x1, y1, z1, q * (1 - w), sb, sb, 0.6, 0); x0 = x1; y0 = y1; z0 = z1; } }
  };
  const live = (dt, t) => {
    const on0 = fingers[0].on, on1 = fingers[1].on, hold = Math.max(fingers[0].hold * on0, fingers[1].hold * on1), any = on0 > 0.02 || on1 > 0.02;
    /* the nearest ones go to the finger: a few when you hover, most when you press */
    const quota = [Math.round(on0 * lerp(3, on1 > 0.3 ? 5 : 9, fingers[0].hold)), Math.round(on1 * lerp(3, 5, fingers[1].hold))]; for (const f of fil) { const a = dot(f.u, fingers[0].d) - (on0 > 0.02 ? 0 : 9), b = dot(f.u, fingers[1].d) - (on1 > 0.02 ? 0 : 9); f.fin = b > a ? 1 : 0; f.order = Math.max(a, b) + f.grab * 0.35; }
    const ranked = [...fil].sort((a, b) => b.order - a.order), used = [0, 0]; for (const f of ranked) { let k = f.fin; if (any && on1 > 0.3 && used[k] >= quota[k] && used[1 - k] < quota[1 - k]) k = f.fin = 1 - k; f.go = any && used[k] < quota[k]; if (f.go) f.rank = used[k]++; }
    for (const f of fil) {
      f.age += dt; if (f.wait > 0) { f.wait -= dt; f.want = 0; if (f.wait <= 0) { f.want = 1; f.flash = 0.5; crackle(f.u[0], 0.10); } } else f.want = 1;
      const g = f.go ? fingers[f.fin].on * lerp(0.62, 1, fingers[f.fin].hold) : 0; f.grab = damp(f.grab, g, f.go ? 9 - 0.5 * (f.rank ?? 0) : 3.2, dt); f.on = damp(f.on, f.want * (hold > 0.3 && !f.go ? lerp(1, 0.34, hold) : 1) * lerp(1, 0.92, f.grab), f.want ? 9 : 26, dt); f.flash *= Math.exp(-dt * 9); if (relight > 0) f.on *= 1 - Math.min(1, dt * 30) * (relight > 0.3 ? 1 : 0);
      const u = f.u, v = f.v, s = f.seed, ax = [0, 0, 0], loose = 1 - f.grab; ax[0] += noise(s, t * 0.13) * 1.0 * loose; ax[1] += (0.13 + noise(s + 9, t * 0.13) * 0.7) * loose; ax[2] += noise(s + 18, t * 0.13) * 1.0 * loose;
      for (const h of fil) { if (h === f) continue; const dx = u[0] - h.u[0], dy = u[1] - h.u[1], dz = u[2] - h.u[2], q = 0.055 * loose * (0.3 + h.on) / (dx * dx + dy * dy + dz * dz + 0.03); ax[0] += dx * q; ax[1] += dy * q; ax[2] += dz * q; } if (u[1] < -0.5) ax[1] += (-0.5 - u[1]) * 9;
      if (f.grab > 0.01) { const d = fingers[f.fin].d, k = f.grab * 46, w = lerp(0.34, 0.075, fingers[f.fin].hold), a = f.rank * 2.4 + t * 0.6, ox = Math.cos(a) * w, oy = Math.sin(a) * w; ax[0] += (d[0] + ox - u[0]) * k; ax[1] += (d[1] + oy - u[1]) * k; ax[2] += (d[2] - u[2]) * k; } else if (hold > 0.3) { const d = fingers[0].d, q = -0.5 * Math.max(0, dot(u, d)); ax[0] += d[0] * q; ax[1] += d[1] * q; ax[2] += d[2] * q; }
      const n = dot(ax, u), rub = Math.exp(-dt * lerp(1.5, 11, f.grab)); let sp = 0; for (let i = 0; i < 3; i++) { v[i] = (v[i] + (ax[i] - u[i] * n) * dt) * rub; u[i] += v[i] * dt; sp += v[i] * v[i]; } unit(u); const lag = 1 - Math.exp(-dt * lerp(1.1, 5, f.grab)); for (let i = 0; i < 3; i++) f.root[i] += (u[i] - f.root[i]) * lag; unit(f.root);
      /* it climbs with the warm gas, lets go at the top and strikes again lower down */
      if (f.grab < 0.1 && f.wait <= 0 && (u[1] > 0.93 || (f.age > 7 && r() < dt * 0.05))) { f.wait = 0.10 + r() * 0.12; f.age = 0; f.on *= 0.2; const y = lerp(-0.55, 0.35, r()), a = r() * TAU, q = Math.sqrt(1 - y * y); f.u = [q * Math.cos(a), y, q * Math.sin(a)]; f.root = [...f.u]; f.v = [0, 0, 0]; }
      if (f.grab > 0.5 && r() < dt * 2.4) { f.flash = Math.max(f.flash, 0.30); crackle(u[0], 0.05 + 0.12 * hold); }
    }
  };

  /* ------ where a point on the screen meets the glass */
  const cam = { e: [0, 0, 0], x: 0, y: 0, R: [1, 0, 0], U: [0, 1, 0], F: [0, 0, -1], k: 0.3, sx: 0, sy: 0 }, old = [9, 9, 9, 9];
  const aim = (x, y) => { const a = ((x * 2 - stage.w) / stage.h) * cam.k + cam.sx, b = ((stage.h - y * 2) / stage.h) * cam.k + cam.sy, d = unit([0, 1, 2].map((i) => cam.R[i] * a + cam.U[i] * b + cam.F[i])), o = [cam.e[0] - C[0], cam.e[1] - C[1], cam.e[2] - C[2]], m = dot(o, d), h = m * m - dot(o, o) + 1; const k = h > 0 ? -m - Math.sqrt(h) : -m; const p = unit([0, 1, 2].map((i) => o[i] + d[i] * k)), off = Math.sqrt(Math.max(0, dot(o, o) - m * m)); if (p[1] < -0.62) { p[1] = -0.62; unit(p); } return { d: p, off }; };
  stage.auto = (t) => { const q = CAP ? t : t % 13, press = CAP ? q > 2.35 && q < 5.7 : q > 5.2 && q < 9.6, near = CAP ? q > 1.7 && q < 5.9 : q > 4.2 && q < 9.9, w = CAP ? (q - 2.0) / 3.2 : (q - 5) / 4.6, a = lerp(2.62, 0.34, ease.inOut(clamp(w))) + 0.10 * Math.sin(q * 2.3), m = 0.70 + 0.05 * Math.sin(q * 1.7); if (!near) return { x: -9999, y: -9999, down: false }; const p = view(m * Math.cos(a), m * Math.sin(a)); return { x: p[0], y: p[1], down: press }; };
  const view = (x, y) => { const p = [C[0] + x, C[1] + y, C[2] + Math.sqrt(Math.max(0, 1 - x * x - y * y))], d = [p[0] - cam.e[0], p[1] - cam.e[1], p[2] - cam.e[2]], z = dot(d, cam.F); return [((dot(d, cam.R) / z - cam.sx) / cam.k * stage.h + stage.w) / 2, (stage.h - (dot(d, cam.U) / z - cam.sy) / cam.k * stage.h) / 2]; };

  const reel = [], frame = (dt, t) => {
    build(); if (stage.frame % 40 === 2) measure(); const slow = calm() ? 0.35 : 1, tall = clamp((1.2 - wide) / 0.6), film = CAP && P.auto; time += dt * slow; amp = film ? 1 : damp(amp, 1, 1.6, dt); relight = Math.max(0, relight - dt); kb.left -= dt;
    /* the camera */
    const mouse = !lo && !P.auto && P.type === 'mouse'; cam.x = film ? 0.42 * Math.sin((t - 1) / 6 * TAU) : damp(cam.x, mouse ? clamp(P.nx, -1, 1) * 0.42 : 0, 2, dt); cam.y = damp(cam.y, mouse ? clamp(P.ny, -1, 1) * 0.12 : 0, 2, dt); cam.e = [cam.x, 1.66 + cam.y, 5.4]; const look = [0, lerp(1.19, 1.03, tall), 0]; cam.F = unit([look[0] - cam.e[0], look[1] - cam.e[1], look[2] - cam.e[2]]); cam.R = unit([-cam.F[2], 0, cam.F[0]]); cam.U = [cam.R[1] * cam.F[2] - cam.R[2] * cam.F[1], cam.R[2] * cam.F[0] - cam.R[0] * cam.F[2], cam.R[0] * cam.F[1] - cam.R[1] * cam.F[0]]; cam.k = Math.max(Math.tan(15.6 * Math.PI / 180), 0.214 / wide); cam.sx = clean ? 0 : lerp(-0.078, 0, tall) * clamp((wide - 0.9) / 0.5);
    const lens = [cam.k, cam.sx, cam.sy], place = tall > 0.5 ? [-0.156, 2.36, -3.17, 0.0125] : [-0.25, 0, -1.72, 0.0204];

    /* the fingers */
    const pts = [...tap.values()], want = [null, null]; if (!P.auto && pts.length > 1) { want[0] = [...pts[0], 1]; want[1] = [...pts[1], 1]; } else if (kb.left > 0) { const v = view(kb.x, kb.y); want[0] = [v[0], v[1], 1]; } else if (P.down) want[0] = [P.x, P.y, 1]; else if (P.auto ? P.x > -999 : P.type === 'mouse' && P.inside) want[0] = [P.x, P.y, 0];
    want.forEach((w, i) => { const f = fingers[i]; let on = 0, hold = 0; if (w) { const q = aim(w[0], w[1]); if (f.on < 0.05) f.d = q.d; else { const k = 1 - Math.exp(-dt * 26); f.d = unit([0, 1, 2].map((j) => f.d[j] + (q.d[j] - f.d[j]) * k)); } on = w[2] ? 1 : smooth(1.22, 0.98, q.off); hold = w[2]; } f.on = damp(f.on, on, on ? 12 : 5, dt); f.hold = damp(f.hold, hold, hold ? 8 : 5, dt); tips.set([f.d[0], f.d[1], f.d[2], f.on * lerp(0.10, 1, f.hold) * (0.9 + 0.1 * noise(t * 9, i))], i * 4); });
    if (P.pressed && !P.auto) crackle(P.nx, 0.3); if (!lo) stage.canvas.style.cursor = fingers[0].on > 0.3 ? 'pointer' : 'default';

    count = 0; live(dt, time); for (const f of fil) draw(f, time); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, seg, 0, count * 12);
    const to = GAS[gas]; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) pal[i][j] = damp(pal[i][j], to[i][j], 9, dt); const flat = pal.flat(), heart = [0, 0, 0]; let all = 0, total = 0;
    fil.forEach((f, i) => { const k = Math.round(STEPS * 0.62) * 3, p = f.pts, w = (f.on + f.flash) * (1 + 0.12 * noise(f.seed, t * 7)); lamps.set([p[k], p[k + 1], p[k + 2], 0], i * 4); for (let j = 0; j < 3; j++) lampC[i * 3 + j] = lerp(pal[1][j], pal[2][j], 0.28) * w * 0.62; heart[0] += p[k] * w; heart[1] += p[k + 1] * w; heart[2] += p[k + 2] * w; all += w; total += f.on; });
    lamps.set([...C, 0], 52); for (let j = 0; j < 3; j++) lampC[39 + j] = pal[0][j] * 0.9 * Math.min(1, total / 6) * amp; fingers.forEach((f, i) => { lamps.set([C[0] + f.d[0] * 0.94, C[1] + f.d[1] * 0.94, C[2] + f.d[2] * 0.94, 0], 56 + i * 4); for (let j = 0; j < 3; j++) lampC[42 + i * 3 + j] = pal[2][j] * f.on * f.hold * 1.05; });
    const glowing = Math.min(1, total / 8) * amp, h3 = heart.map((v, i) => (v + C[i]) / (all + 1)), hub = (() => { const d = [C[0] - cam.e[0], C[1] - cam.e[1], C[2] - cam.e[2]], z = dot(d, cam.F); return [((dot(d, cam.R) / z - cam.sx) / cam.k * T.h + T.w) / 2, ((dot(d, cam.U) / z - cam.sy) / cam.k * T.h + T.h) / 2, 0.112 / z / cam.k * T.h / 2, z]; })();

    const view9 = [...cam.R, ...cam.U, ...cam.F], base = { uEye: cam.e, uLens: lens, uView: view9, uPlace: place, uK: 1, uGlyph: glyph, uPal: flat, uAmp: glowing, uL: lamps, uLC: lampC, uHeart: [...h3, 0], uTip: tips, uT: t }, full = { ...base, uRes: [T.w, T.h], uMirror: 0 }, half = { ...base, uRes: [T.w2, T.h2], uMirror: 1 };
    const now = [cam.e[0], cam.e[1], lens[0], lens[1]]; if (fresh || now.some((v, i) => Math.abs(v - old[i]) > 4e-5)) { fresh = false; now.forEach((v, i) => (old[i] = v)); pass(gl, pr.shape, full, T.g); pass(gl, pr.shape, half, T.g2); }
    const mips = (t) => { gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.generateMipmap(gl.TEXTURE_2D); };
    sparks({ ...full, uReach: 0.115, uHub: hub }, T.arc); sparks({ ...half, uReach: 0.10, uHub: [-999, -999, 0, 99] }, T.arc2); mips(T.arc2);
    pass(gl, pr.light, { ...half, uG: T.g2, uBelow: glyph, uBelowArc: glyph }, T.below); mips(T.below); pass(gl, pr.light, { ...full, uG: T.g, uBelow: T.below, uBelowArc: T.arc2 }, T.back);
    pass(gl, pr.down, { uA: T.arc, uPx: [1 / T.w, 1 / T.h] }, T.soft[0]); pass(gl, pr.down, { uA: T.soft[0], uPx: [1 / T.soft[0].w, 1 / T.soft[0].h] }, T.soft[1]);
    pass(gl, pr.globe, { ...full, uG: T.g, uBack: T.back, uArc: T.arc, uSoft: T.soft[1] }, T.hdr);
    let src = T.hdr; for (const d of T.down) { pass(gl, pr.down, { uA: src, uPx: [1 / src.w, 1 / src.h] }, d); src = d; } let up = T.down[5]; for (let i = 4; i >= 0; i--) { pass(gl, pr.up, { uA: T.down[i], uB: up, uPx: [1 / up.w, 1 / up.h], uRes: [T.up[i].w, T.up[i].h], uK: 0.60 }, T.up[i]); up = T.up[i]; }
    pass(gl, pr.grade, { uA: T.hdr, uB: T.up[0], uRes: [T.w, T.h], uBloom: 0.17, uZone: zones }, T.ldr); const show = (a, to) => pass(gl, pr.edges, { uA: a, uRes: [T.cw, T.ch], uT: t }, to); show(T.ldr);
    /* the film on the homepage runs in a circle: around its end it melts into the moments around its beginning */
    if (film) { const i = Math.round(t * 60), k = 1 - smooth(0, 0.6, Math.abs(t - 7)); if (i > 22 && i < 98 && i % 2) show(T.ldr, reel[i >> 1] = target(gl, T.cw, T.ch, { format: 'rgba8' })); else if (k > 0 && reel[(i - 360) >> 1]) { gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, k); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); show(reel[(i - 360) >> 1]); gl.disable(gl.BLEND); } }
    buzz(1, Math.max(fingers[0].on * fingers[0].hold, fingers[1].on * fingers[1].hold));
  };
  window.__room = { ready: performance.now(), get: () => ({ chip, lo, count, taps: tap.size, auto: P.auto, grabbed: [0, 1].map((k) => fil.filter((f) => f.grab > 0.5 && f.fin === k).length), on: fingers.map((f) => [f.on, f.hold]) }), set: (o) => { if (o.gas) pick(o.gas); } };
  stage.run(frame); window.__ready = true; stage.canvas.style.opacity = 1;
});
