/*
 * RAY FLORET: a hillside of daisies that takes your pointer for the sun.
 * The white "petals" of a daisy are whole little flowers, and botanists call them ray florets. Every one of them is
 * bent into shape in the vertex shader from two numbers, how far the bloom is open and where it looks. Both numbers
 * sit on springs, one pair for every daisy, so the field turns like a crowd and not like a machine.
 * Places on the hill are written as (x, d): x to the right, d away from you. In three.js that is (x, height, -d).
 */
import { calm, CAP, warming } from '../engine/stage.js';
import { room, start } from '../engine/frame.js';
import { THREE, world } from '../engine/three.js';
import { clamp, lerp, smooth, rng, noise, ease, hexLinear, cssColor, TAU } from '../engine/math.js';

/* ---------------------------------------------------------------- the hill, once for the graphics card and once for us */
const land = (x, d) => 0.0032 * d * d - 0.022 * Math.max(d - 50, 0) ** 2 + 0.088 * x * smooth(4, 45, d) + 0.30 * Math.sin(x * 0.11 + 0.9) * Math.sin(d * 0.085 + 0.4) + 0.12 * Math.sin(x * 0.23 + d * 0.15);
const beyond = (x, d) => 21.6 - 0.0115 * Math.min(d - 125, 0) ** 2 - 0.004 * Math.max(d - 125, 0) ** 2 - 0.0023 * (x + 33) ** 2 + 0.35 * Math.sin(x * 0.11);
const HILL = `float land(vec2 p){ float x = p.x, d = p.y; return .0032 * d * d - .022 * pow(max(d - 50., 0.), 2.) + .088 * x * smoothstep(4., 45., d) + .30 * sin(x * .11 + .9) * sin(d * .085 + .4) + .12 * sin(x * .23 + d * .15); }
float beyond(vec2 p){ return 21.6 - .0115 * pow(max(125. - p.y, 0.), 2.) - .004 * pow(max(p.y - 125., 0.), 2.) - .0023 * pow(abs(p.x + 33.), 2.) + .35 * sin(p.x * .11); }`;

const COMMON = `
uniform float uT, uLow, uBlow, uReach, uAspect, uAwake, uNight, uSunD; uniform vec2 uAir, uView, uPix; uniform vec3 uSun, uFall, uTop, uEdge, uKey, uSoft, uGrass, uShade, uRight, uUp, uGlow, uCore, uRim; uniform vec4 uPtr, uDisc; uniform mat4 uCam;
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
/* a gust is a patch of moving air that crosses the hill: flowers bow and the grass shows its light side */
float gust(vec2 p){ vec2 q = vec2(dot(p, uAir) - uT * 5.4, dot(p, vec2(-uAir.y, uAir.x))); return smoothstep(.44, .90, vn(q * vec2(.125, .050) + 3.) * .76 + vn(q * vec2(.34, .15) + 11.) * .27) * uBlow; }
vec3 breeze(vec2 p, float r, float g){ vec2 w = uAir * (.05 + .80 * g + (.045 + .09 * g) * sin(uT * (2.3 + 1.6 * r) + r * 41. + p.x * .7)); return vec3(w.x, 0., -w.y); }
float lit(vec3 p){ vec3 q = p - uSun; return mix(1., exp(-dot(q, q) / uReach), uLow); }
/* where a head has to look so that the sun is in front of it and you still see its face */
vec3 aim(vec3 head, vec2 ptr){ vec4 c = uCam * vec4(head, 1.); vec2 q = ptr - vec2(c.x * uAspect, c.y) / c.w; float r = length(q) + 1e-4, k = r / (r + .40); q *= k / r; return normalize(uRight * q.x * 1.06 + uUp * q.y * 1.06 + normalize(vec3(cameraPosition.x - head.x, .10, cameraPosition.z - head.z)) * (1.04 - .60 * k)); }`;
const FINISH = `
vec2 fromSun(){ return gl_FragCoord.xy * uPix * 2. - 1. - uDisc.xy; }
vec3 glow(){ float r = length(fromSun() * vec2(uAspect, 1.)); return uGlow * (.50 * exp(-r * r * 5.5) + .30 * exp(-r * 1.9)) * (1. - uNight * .6); }
vec3 air(vec3 c, float d){ return mix(c, mix(uEdge, uTop, .26) + glow(), (1. - exp(-max(d - 9., 0.) * .0072)) * .94); }
/* the sun shines through whatever thin thing stands in front of it */
vec3 through(vec3 p){ float r = length(fromSun() / uDisc.zw); return mix(uCore, uRim, smoothstep(.2, 1.9, r)) * (exp(-r * r * .46) + .20 * exp(-r * .70)) * smoothstep(0., .30, uSunD - distance(p, cameraPosition)); }
vec4 film(vec3 c){ c = max(c, 0.); vec3 s = .74 + .26 * (1. - exp(-(c - .74) / .26)); c = mix(c, s, step(.74, c)); return vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)), 1.); }`;
/* the shadow sheet covers the near hill: across by share of the view, along by the logarithm of the distance */
const SHEET = `vec2 onSheet(vec2 p){ return vec2(p.x / (uView.x * p.y + 3.) * .5 + .5, log(max(p.y, .1) / 5.) / 2.1972); }`;   // 5 to 45
const MEADOW = `uniform sampler2D tShade;
float shadeAt(vec2 p){ vec2 u = onSheet(p); if (u.y > 1. || u.y < 0.) return 0.; vec2 e = vec2(1.1) / vec2(textureSize(tShade, 0)); return (texture(tShade, u + e).r + texture(tShade, u - e).r + texture(tShade, u + vec2(e.x, -e.y)).r + texture(tShade, u + vec2(-e.x, e.y)).r) * .25 * smoothstep(1., .8, u.y); }
vec3 meadow(vec2 p, vec3 at, float g, float up, float sh){ float a = vn(p * .19 + 5.), b = vn(p * vec2(.052, .085) + 40.); float k = .50 + .30 * (a - .5) + .62 * (b - .5) + g * .46 + up; vec3 c = mix(uShade, uGrass, clamp(k, 0., 1.3)); c *= mix(vec3(1.), vec3(.42, .58, .74), sh * mix(.86, .5, uLow));
  float l = lit(at) * uLow; return c + uKey * vec3(.17, .50, .07) * l * (1. - sh * .8) * (.75 + up); }`;

/* ---------------------------------------------------------------- one daisy */
const PLANT = `in vec4 aPart, iRoot, iLook, iSeed;
float shape(float v){ return mix(.40, 1., smoothstep(0., .62, v)) * (1. - .30 * pow(max(v - .62, 0.) / .38, 2.)); }
/* position.x = across, position.y = along, position.z = 0 ray floret, 1 the yellow eye, 2 the green cup, 3 the stem */
vec3 daisy(out vec3 N, out vec3 head, out vec3 n, out float dim){
  vec2 root = iRoot.xy; float tall = iRoot.z, R = iRoot.w, open = iLook.w, u = position.x, v = position.y, g = gust(root); int kind = int(position.z + .5); dim = 1.;
  vec3 foot = vec3(root.x, land(root), -root.y), w = breeze(root, iSeed.x, g); n = normalize(iLook.xyz + w * .50);
  head = foot + vec3((iSeed.z - .5) * .36, 1., (iSeed.w - .5) * .36) * tall + w * tall * .46; head.y -= dot(w, w) * tall * .20;
  vec3 a1 = normalize(cross(n, vec3(1., 0., 0.))), a2 = cross(n, a1), res;
  if (kind == 0) {
    float ph = aPart.x + iSeed.y * 6.2832, b = aPart.z - .5; vec3 dir = cos(ph) * a1 + sin(ph) * a2, side = cross(n, dir);
    float lift = mix(1.42, .15 - .16 * aPart.y, open) + b * .24 * open + .10 * g * sin(uT * 9. + aPart.x * 5. + iSeed.x * 50.) * open, bend = mix(.74, -.42 - .16 * b, open), shut = 1. - open; if (abs(bend) < .03) bend = .03;
    float L = R * .78 * (1. + (aPart.w - .5) * .16), tip = smoothstep(.70, 1., v), s = v * (1. - tip * (.105 * u * u + .030 * step(.45, aPart.w) * max(1. - abs(u) * 3.2, 0.)));
    float p = lift + bend * s, out_ = (sin(p) - sin(lift)) / bend, up = (cos(lift) - cos(p)) / bend, wide = R * .178 * shape(v) * (1. + b * .16) * mix(1., .66, shut), tile = mix(.07, .34, shut);
    vec3 T = cos(p) * dir + sin(p) * n, F = cos(p) * n - sin(p) * dir; float cup = .24 + .30 * shut;
    N = normalize(F - side * (2. * cup * u + tile)); dim = mix(.52, 1., smoothstep(0., .40, v)) * (1. - .12 * aPart.y) * (1. - aPart.y * .30 * smoothstep(.25, 1., abs(u)) * open);
    res = head + dir * (R * (.20 - .035 * shut + .022 * aPart.y * shut) + L * out_) + n * (L * up * (1. - .05 * aPart.y * shut) - R * .012 * aPart.y) + side * u * wide + F * (cup * u * u + tile * u) * wide;
  } else {
    float a = u * 6.2832; vec3 ring = cos(a) * a1 + sin(a) * a2;
    if (kind == 1) { float r = v * .285 * R * mix(.60, 1., smoothstep(0., .55, open)); N = normalize(n + ring * v * v * 1.25); res = head + ring * r + n * R * (.030 + .125 * (1. - pow(v, 2.4)) - .035 * exp(-v * v * 14.)); }
    else if (kind == 2) { N = normalize(ring - n * .7 * (1. - v)); res = head + ring * R * mix(.05, mix(.222, .272, open), sqrt(v)) - n * R * (.24 * (1. - v) - .10 * (1. - open) * v); }
    else {
      vec3 p0 = foot - vec3(0., .06, 0.), p3 = head - n * R * .22, p1 = p0 + vec3(0., tall * .52, 0.), p2 = p3 - n * tall * .20 - vec3(0., tall * .12, 0.); float s = 1. - v;
      vec3 c = p0 * s * s * s + p1 * 3. * s * s * v + p2 * 3. * s * v * v + p3 * v * v * v, T = normalize((p1 - p0) * s * s + (p2 - p1) * 2. * s * v + (p3 - p2) * v * v), S = normalize(cross(T, cameraPosition - c)), Q = cross(S, T);
      N = cos(a) * S + sin(a) * Q; dim = mix(.55, 1., v); res = c + N * (R * mix(.052, .040, v) + .0035);
    }
  }
  return res;
}`;
const BLOOM_V = `${HILL}${COMMON}${PLANT}out vec3 vN, vP, vK; out vec4 vA; flat out vec4 vB;
void main(){ vec3 N, head, n; float dim; vec3 P = daisy(N, head, n, dim); vN = N; vP = P; vK = normalize(aim(head, uPtr.xy) * .80 + vec3(0., .50, 0.)); vA = vec4(position.xy, dim, lit(P)); vB = vec4(position.z, aPart.y, aPart.w, iSeed.x); gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`;
const BLOOM_F = `precision highp float; ${COMMON}${FINISH}uniform sampler2D tEye; uniform float uFine; in vec3 vN, vP, vK; in vec4 vA; flat in vec4 vB; out vec4 o;
void main(){
  vec3 V = normalize(cameraPosition - vP), N = normalize(vN), S = normalize(mix(vec3(uSun.x, uSun.y * 1.4, uSun.z), uSun, uLow) - vP); float over = step(0., dot(N, V)), kind = vB.x, v = vA.y, u = vA.x, E = vA.w, dim = vA.z; if (kind < .5 || kind > 2.5) N *= over * 2. - 1.; vec3 c;
  if (kind < .5) {
    float line = uFine * (smoothstep(.13, .0, abs(abs(u) - .38)) * .60 + .45 * smoothstep(.09, 0., abs(u))) * smoothstep(.02, .2, v) * smoothstep(1., .72, v), pink = (1. - over) * smoothstep(.35, 1., v) * (.30 + .55 * vB.w);
    vec3 a = mix(vec3(.985, .985, .965), vec3(.96, .47, .58), pink); a = mix(vec3(.74, .84, .42), a, smoothstep(-.05, .20, v)); a *= 1. - .13 * line - .05 * vB.z;
    float front = clamp(dot(N, vK) * .68 + .32, 0., 1.), thru = clamp(dot(-N, S), 0., 1.) * (1. - .45 * vB.y * smoothstep(.2, .9, abs(u)));
    c = a * (uSoft * (.42 + .15 * N.y) * dim + uKey * E * (.78 * front * front * dim + .20 * thru * mix(vec3(1.), a, .6))) + a * through(vP) * (1. - .30 * vB.y) * (.62 + .38 * dim);
  } else if (kind < 1.5) {
    vec2 q = vec2(cos(u * 6.2832), sin(u * 6.2832)) * v * .49 + .5; vec3 t = texture(tEye, q).rgb; t *= t; vec3 a = mix(vec3(1., .60, .02), t, .35 + .65 * uFine); float f = clamp(dot(N, vK) * .55 + .45, 0., 1.); c = a * (uSoft * .40 + uKey * E * (1.06 * f * f)) + uKey * E * pow(clamp(dot(reflect(-V, N), vK), 0., 1.), 9.) * .05 + a * through(vP) * .5;
  } else { float f = clamp(dot(N, mix(vK, S, .4)) * .5 + .5, 0., 1.); vec3 a = mix(vec3(.10, .30, .06), vec3(.31, .58, .11), f); c = a * (uSoft * .7 * dim + uKey * E * (1.05 * f * f + .30 * pow(1. - abs(dot(N, V)), 2.)) * dim) + a * through(vP) * .35; }
  o = film(air(c, -vP.z)); }`;
/* the same flower laid flat on the hill, away from the sun: that is its shadow */
const CAST_V = `${HILL}${COMMON}${SHEET}${PLANT}out float vS;
void main(){ vec3 N, head, n; float dim; vec3 P = daisy(N, head, n, dim); vec3 r = normalize(mix(uFall, normalize(P - uSun), uLow)); r.y = min(r.y, -.17); vec2 q = vec2(P.x, -P.z); float y = land(q); for (int i = 0; i < 3; i++) { float t = max(P.y - y, 0.) / -r.y; q = vec2(P.x, -P.z) + vec2(r.x, -r.z) * t; y = land(q); } vS = mix(1., smoothstep(1.7, .6, length(P - uSun) / sqrt(uReach)), uLow); gl_Position = vec4(onSheet(q) * 2. - 1., 0., 1.); }`;
const CAST_F = `precision mediump float; in float vS; out vec4 o; void main(){ o = vec4(vS, 0., 0., 1.); }`;

/* ---------------------------------------------------------------- the far field: one card with a stem for each flower */
const FAR_V = `${HILL}${COMMON}in vec4 iRoot, iSeed; out vec2 vQ; out vec3 vP; out vec4 vA; flat out vec2 vB;
void main(){ vec2 root = iRoot.xy; float tall = iRoot.z, R = iRoot.w, g = gust(root), hill = step(80., root.y); vec3 foot = vec3(root.x, hill > .5 ? beyond(root) : land(root), -root.y), w = breeze(root, iSeed.x, g), head = foot + vec3(0., tall, 0.) + w * tall * .46; float E = lit(head), open = smoothstep(.10 + .2 * iSeed.y, .55 + .2 * iSeed.y, E * uAwake);
  vA = vec4(E, open, root.y, position.z); vB = iSeed.xy; vQ = position.xy;
  if (position.z < .5) { vec3 n = normalize(aim(head, mix(uPtr.xy, uPtr.zw, iSeed.z)) + w * .5), a1 = normalize(cross(n, vec3(1., 0., 0.))), a2 = cross(n, a1); vP = head + (a1 * vQ.x + a2 * vQ.y) * R * mix(.45, 1.04, open); }
  else vP = mix(foot, head, position.y) + uRight * position.x * (R * .045 + root.y * .00022);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
const FAR_F = `precision highp float; ${COMMON}${FINISH}in vec2 vQ; in vec3 vP; in vec4 vA; flat in vec2 vB; out vec4 o;
void main(){ vec3 c; float al = 1.;
  if (vA.w < .5) { float r = length(vQ), a = atan(vQ.y, vQ.x) + vB.x * 6.28, p = sqrt(abs(sin(a * 6.5))), w = fwidth(length(vQ)) + 1e-4, far = clamp(w * 5. - .30, 0., 1.); al = clamp((mix(.70 + .30 * p, .92, far) - r) / w + .5, 0., 1.);
    vec3 white = mix(vec3(.97, .74, .82), vec3(.985, .985, .965), .40 + .60 * vA.y); white *= mix(mix(.72, 1., p) * mix(.74, 1., smoothstep(.25, .62, r)), .97, far) * (.93 + .14 * vQ.y); c = mix(vec3(1., .60, .02), white, smoothstep(-.5, .5, (r - .31 * smoothstep(.1, .6, vA.y)) / w)); c = c * (uSoft * mix(.44, .78, uLow) + uKey * vA.x * .72) + c * through(vP) * .8; }
  else c = mix(uShade, uGrass, .22) * mix(.72, .95, vQ.y) + uKey * vec3(.17, .50, .07) * vA.x * uLow * .5;
  if (al < .02) discard; o = film(air(c, vA.z)); o.a = al; }`;

/* ---------------------------------------------------------------- ground, grass, sky, sun */
const GROUND_V = `${HILL}${COMMON}uniform float uSecond; out vec3 vP; void main(){ float d = uSecond > .5 ? 80. + 62. * position.y : 5. + 62. * pow(position.y, 1.7); vec2 p = vec2(position.x * (uView.x * 1.10 * d + 4.), d); vP = vec3(p.x, uSecond > .5 ? beyond(p) : land(p), -p.y); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
const GROUND_F = `precision highp float; ${COMMON}${FINISH}${SHEET}${MEADOW}uniform float uSecond; in vec3 vP; out vec4 o;
void main(){ vec2 p = vec2(vP.x, -vP.z); float g = gust(p), fine = (vn(p * vec2(9., 5.)) - .5) * .20 * smoothstep(46., 6., p.y); vec3 c = meadow(p, vP, g, fine, uSecond > .5 ? 0. : shadeAt(p)); o = film(air(c, p.y)); }`;
const BLADE_V = `${HILL}${COMMON}${SHEET}${MEADOW}in vec4 iBlade; out vec3 vC, vP; out float vU;
void main(){ vec2 p = iBlade.xy; float r = iBlade.z, g = gust(p), v = position.y, far = smoothstep(30., 15., p.y), H = (.12 + .23 * r * r) * iBlade.w * (.30 + .70 * far); vec3 foot = vec3(p.x, land(p) - .01, -p.y), w = breeze(p, r, g); float a = r * 57.; vec3 lean = vec3(cos(a), 0., sin(a)) * .34 + w * .85;
  vec3 P = foot + vec3(0., v, 0.) * H + lean * H * v * v; P.y -= dot(lean, lean) * H * v * v * .22; P += uRight * position.x * (.0035 + .00115 * p.y) * (1. - v * v) * (.8 + .5 * fract(r * 7.)); vC = meadow(p, P, g, (v - .40) * .66 * far * iBlade.w + (fract(r * 13.) - .5) * .24 * far, shadeAt(p) * (1. - v * .35)); vP = P; vU = v; gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`;
const BLADE_F = `precision highp float; ${COMMON}${FINISH}in vec3 vC, vP; in float vU; out vec4 o; void main(){ o = film(air(vC + through(vP) * vec3(.34, .46, .08) * (.3 + .7 * vU), -vP.z)); }`;
const SKY_V = `out vec2 vQ; void main(){ vQ = position.xy; gl_Position = vec4(position.xy, 1., 1.); }`;
const SKY_F = `precision highp float; ${COMMON}${FINISH}uniform float uRidge; in vec2 vQ; out vec4 o;
void main(){ float y = clamp((vQ.y - uRidge) / (1. - uRidge), 0., 1.); vec3 c = mix(uEdge, uTop, pow(y, .72)) + glow();
  if (uNight > .01) { vec2 s = vec2(vQ.x * uAspect, vQ.y) * 26., i = floor(s), f = fract(s) - .5; float k = h21(i); vec2 at = vec2(h21(i + 7.), h21(i + 13.)) - .5; float d = length(f - at * .7); c += vec3(.9, .92, 1.) * step(.80, k) * smoothstep(.045 + .03 * h21(i + 3.), .0, d) * (.35 + .65 * h21(i + 5.)) * (.75 + .25 * sin(uT * (1. + 3. * h21(i + 9.)) + k * 60.)) * uNight * smoothstep(.10, .5, y); }
  c += (h21(gl_FragCoord.xy) - .5) / 255.; o = film(c); }`;
const SUN_V = `${COMMON}uniform float uGlare; out vec2 vQ; void main(){ vQ = position.xy * 4.; vec4 c = uCam * vec4(uSun, 1.); gl_Position = vec4((uDisc.xy + vQ * uDisc.zw) * c.w, uGlare > .5 ? 0. : c.z, c.w); }`;
const SUN_F = `precision highp float; ${COMMON}${FINISH}uniform float uGlare; in vec2 vQ; out vec4 o;
void main(){ float r = length(vQ), w = fwidth(r), disc = clamp((1. - r) / w + .5, 0., 1.); if (uGlare > .5) { float h = exp(-r * r * .62) * .30 + exp(-r * 1.5) * .20; h *= smoothstep(4., 2.6, r) * mix(.12, 1., smoothstep(.80, 1.12, r)); o = vec4(uKey * uRim * h, 0.); return; } if (disc <= 0.) discard; vec3 c = mix(uCore, uRim, smoothstep(.30, 1.05, r) * .8); o = film(c); o.a = disc; }`;

/* ---------------------------------------------------------------- small things in the air: seeds and pollen, bees, fireflies */
const MOTE_V = `${COMMON}in vec4 iSpot, iKind; out vec2 vQ; out vec3 vP; flat out vec4 vK; void main(){ vQ = position.xy; vK = iKind; vec2 q = vQ * iSpot.w; q.x *= iKind.w; float c = cos(iKind.y), s = sin(iKind.y); q = vec2(c * q.x - s * q.y, s * q.x + c * q.y); vP = iSpot.xyz + uRight * q.x + uUp * q.y; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
const MOTE_F = `precision highp float; ${COMMON}${FINISH}in vec2 vQ; in vec3 vP; flat in vec4 vK; out vec4 o;
float oval(vec2 q, vec2 r){ float d = length(q / r); return clamp((1. - d) / fwidth(d) + .5, 0., 1.); }
void main(){ vec2 q = vQ; vec3 day = uSoft * .45 + uKey * lit(vP) * .75; vec4 c = vec4(0.);
  if (vK.x < .5) { float r = length(q); c = vec4(film(vec3(1., .62, .05) * max(day, vec3(.9)) * 1.1).rgb, 1.) * smoothstep(1., .6, r); }
  else if (vK.x < 1.5) {
    float flap = .55 + .45 * sin(uT * 67.); vec2 a = q - vec2(-.02, .10), b = q - vec2(.20, .12); a = mat2(.94, .34, -.34, .94) * a; b = mat2(.98, -.20, .20, .98) * b; float wing = max(oval(a - vec2(-.10, .40 * flap), vec2(.20, .42 * flap + .05)) * .62, oval(b - vec2(.02, .42 * flap), vec2(.17, .46 * flap + .05)) * .62); c = vec4(film(vec3(.86, .93, 1.) * day * 1.15).rgb, 1.) * wing;
    float line = max(oval(q - vec2(-.10, -.16), vec2(.625, .365)), oval(q - vec2(.50, -.12), vec2(.245, .245))), body = oval(q - vec2(-.10, -.16), vec2(.56, .30)), head = oval(q - vec2(.50, -.12), vec2(.19, .19)), x = q.x + (q.y + .16) * (q.y + .16) * .7; vec3 k = vec3(1., .60, .03); float dark = max(max(step(abs(x + .10), .065), step(abs(x + .34), .065)), step(x, -.54)); k = mix(k, vec3(.045, .03, .02), dark); k = mix(k, vec3(.80, .44, .07), step(.08, x)); k *= .62 + .75 * smoothstep(-.45, .10, q.y);
    c = mix(c, vec4(film(vec3(.10, .045, .015) * day).rgb, 1.), line); c = mix(c, vec4(film(k * day * 1.15).rgb, 1.), body); vec3 h = vec3(.06, .04, .03) + step(length(q - vec2(.57, -.07)), .045) * .5; c = mix(c, vec4(film(h * day * 1.2).rgb, 1.), head); }
  else { float r = length(q); c = vec4(vec3(.90, 1., .42) * (exp(-r * r * 34.) * 1.2 + exp(-r * r * 6.) * .34) * smoothstep(1., .6, r), 0.); }
  o = c * vK.z; }`;

/* ---------------------------------------------------------------- light, from noon to night */
/* sun height, then: sky above, sky at the hill, sunlight, light from the sky, grass in the light, grass in the shade */
const MORNING = [
  [1.00, '#2787e5', '#b6e1fb', '#fff6e2', '#a9caff', '#7ac634', '#2a8843'],
  [0.50, '#55a8ef', '#dcf1fb', '#fff0d2', '#b0cdff', '#8fcf44', '#36904a'],
  [0.12, '#86bcec', '#ffe4d2', '#ffd9a2', '#b4c4f2', '#a9c957', '#3f8156'],
  [-0.12, '#5b68b6', '#f7bcc0', '#ffb67e', '#b0b0d8', '#4f8a74', '#265668'],
  [-0.50, '#121a4a', '#574b92', '#ffcf8c', '#8289be', '#265662', '#112b46'],
];
const EVENING = [
  MORNING[0], MORNING[1],
  [0.12, '#6b9cde', '#ffd29a', '#ffc67c', '#b2bbea', '#b9c24b', '#44764f'],
  [-0.12, '#464a9e', '#fda284', '#ffa766', '#a9a6d2', '#4c7c6c', '#24485e'],
  [-0.50, '#111746', '#5f4084', '#ffca84', '#8086ba', '#25525e', '#102a44'],
];
for (const list of [MORNING, EVENING]) for (const row of list) if (typeof row[1] === 'string') for (let i = 1; i < row.length; i++) row[i] = hexLinear(row[i]);
const NAMES = ['top', 'edge', 'key', 'soft', 'grass', 'shade'];
/** All colours for a sun at height e (1 noon, 0 on the ridge, -1 deep in the field) and side x (0 morning, 1 evening). */
function mood(e, x) {
  const pick = (list) => { let i = 0; while (i < list.length - 2 && e < list[i + 1][0]) i++; const a = list[i], b = list[i + 1], k = smooth(0, 1, clamp((a[0] - e) / (a[0] - b[0]))); return NAMES.map((_, j) => a[j + 1].map((v, c) => lerp(v, b[j + 1][c], k))); };
  const a = pick(MORNING), b = pick(EVENING), out = {}; NAMES.forEach((n, j) => { out[n] = a[j].map((v, c) => lerp(v, b[j][c], x)); }); return out;
}
const bright = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;

/* ---------------------------------------------------------------- shapes */
/** One daisy as numbers: across, along, which part, and for the ray florets the place in the ring. */
function daisyShape({ rows, long, wide, eye, stem, seed }) {
  const r = rng(seed), pos = [], part = [], index = [];
  const sheet = (nu, along, kind, p) => { const at = pos.length / 3, nv = along.length; for (const v of along) for (let i = 0; i < nu; i++) { pos.push(kind ? i / (nu - 1) : (i / (nu - 1)) * 2 - 1, v, kind); part.push(...p); } for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) { const a = at + j * nu + i, b = a + nu; index.push(a, a + 1, b, a + 1, b + 1, b); } };
  rows.forEach((n, k) => { for (let i = 0; i < n; i++) sheet(wide, long, 0, [((i + k * 0.5) / n) * TAU + (r() - 0.5) * 0.10, k, r(), r()]); });
  const steps = (n) => Array.from({ length: n + 1 }, (_, i) => i / n);
  sheet(eye[0], steps(eye[1]), 1, [0, 0, 0, 0]); sheet(9, steps(2), 2, [0, 0, 0, 0]); sheet(stem[0], steps(stem[1]), 3, [0, 0, 0, 0]);
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(part), 4)); g.setIndex(index); return g;
}
/** The yellow eye: some four hundred tiny flowers, each turned 137.5 degrees from the one before. */
function eyeTexture() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const q = c.getContext('2d'); q.fillStyle = '#c26a08'; q.fillRect(0, 0, S, S); q.translate(S / 2, S / 2);
  for (let i = 430; i >= 0; i--) { const u = Math.sqrt(i / 430), r = u * S * 0.485, a = i * 2.399963, s = lerp(7.5, 13.5, u), x = Math.cos(a) * r, y = Math.sin(a) * r, g = q.createRadialGradient(x, y, 0, x, y, s), core = u > 0.62 ? ['#fff0a0', '#ffce26', '#dd8c08'] : u > 0.3 ? ['#fff08a', '#ffca20', '#d0900a'] : ['#f3ee86', '#dfcb2a', '#9c960f']; g.addColorStop(0, core[0]); g.addColorStop(0.55, core[1]); g.addColorStop(1, core[2]); q.fillStyle = g; q.beginPath(); q.arc(x, y, s, 0, TAU); q.fill(); if (u > 0.66) { q.fillStyle = '#e07a08'; q.beginPath(); q.arc(x, y, s * 0.26, 0, TAU); q.fill(); } }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

window.__ready = false;
start(async () => {
  const { sound, hint } = room(); if (matchMedia('(pointer: coarse)').matches) hint('Move the sun. Tap to plant.'); const grow = rng(10), dice = rng(77);
  const { stage, renderer, scene, camera } = world({ fov: 35, near: 0.4, far: 420, tone: THREE.NoToneMapping, dpr: 2, budget: 3.4, min: 0.5 }), P = stage.pointer;
  renderer.autoClear = false; renderer.debug.checkShaderErrors = false;
  const cv = stage.canvas, done = warming(); let veil = () => { cv.style.visibility = ''; done(); window.__ready = true; veil = null; if (!CAP && !calm()) cv.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: 'ease-out' }); }; cv.style.visibility = 'hidden';
  stage.canvas.setAttribute('role', 'img'); stage.canvas.setAttribute('aria-label', 'A green hillside with hundreds of white daisies under a blue sky. A glowing sun follows the pointer and every daisy turns towards it.');

  /* ---- what all shaders share */
  const v3 = () => new THREE.Vector3(), v2 = (x = 1, y = 1) => new THREE.Vector2(x, y), AIR = v2(0.93, -0.37);
  const S = { uT: 0, uLow: 0, uBlow: 1, uReach: 30, uAspect: 1, uAwake: 1, uSunD: 60, uAir: AIR, uView: v2(), uPix: v2(), uSun: v3(), uFall: v3(), uTop: v3(), uEdge: v3(), uKey: v3(), uSoft: v3(), uGrass: v3(), uShade: v3(), uRight: v3(), uUp: v3(), uPtr: new THREE.Vector4(), uCam: new THREE.Matrix4(), tShade: null, tEye: eyeTexture(), uRidge: 0, uNight: 0, uGlow: v3(), uDisc: new THREE.Vector4(), uCore: v3(), uRim: v3() };
  for (const k in S) S[k] = { value: S[k] };
  const paint = (vertexShader, fragmentShader, more = {}, own = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms: { ...S, ...own }, side: THREE.DoubleSide, ...more });
  const over = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const shade = new THREE.WebGLRenderTarget(2048, 1024, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: false }); S.tShade.value = shade.texture;
  const casts = new THREE.Scene(), add = (geometry, material, order, to = scene) => { const m = new THREE.Mesh(geometry, material); m.frustumCulled = false; m.renderOrder = order; to.add(m); return m; };
  const list = (geometry, name, n, size = 4) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size); a.setUsage(THREE.DynamicDrawUsage); geometry.setAttribute(name, a); return a; };
  const flat = (Kind, ...p) => { const g = new Kind(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); return g; };

  /* ---- beds: a number of daisies that share one shape. Position and temper of each are kept here, bending is done in the shader */
  class Bed {
    constructor(shape, max, order, fine) {
      this.max = max; this.n = 0; this.shape = shape; this.root = list(shape, 'iRoot', max); this.look = list(shape, 'iLook', max); this.seed = list(shape, 'iSeed', max);
      for (const k of ['head', 'wish', 'nose', 'turn']) this[k] = new Float32Array(max * 3); this.open = new Float32Array(max); this.fold = new Float32Array(max); this.hold = new Float32Array(max).fill(1);
      add(shape, paint(BLOOM_V, BLOOM_F, {}, { uFine: { value: fine } }), order); add(shape, paint(CAST_V, CAST_F, { depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }), 0, casts);
    }
    put(i, x, d, tall, R, seed) { const j = i * 4, k = i * 3; this.root.array.set([x, d, tall, R], j); this.seed.array.set(seed, j); this.head[k] = x + (seed[2] - 0.5) * 0.36 * tall; this.head[k + 1] = land(x, d) + tall; this.head[k + 2] = -d + (seed[3] - 0.5) * 0.36 * tall; this.root.needsUpdate = this.seed.needsUpdate = true; }
  }
  const heroes = new Bed(daisyShape({ rows: [13, 14, 10], long: [0, 0.12, 0.26, 0.4, 0.54, 0.66, 0.77, 0.86, 0.93, 0.975, 1], wide: 7, eye: [25, 9], stem: [9, 16], seed: 4 }), 14, 0, 1), field = new Bed(daisyShape({ rows: [13, 12], long: [0, 0.3, 0.58, 0.8, 0.93, 1], wide: 3, eye: [11, 3], stem: [6, 8], seed: 9 }), 1400, 1, 0.25);
  const YOUNG = 160, CARDS = 34;                // room for the daisies you plant; beyond 34 steps a daisy is one card
  /* every place on the hill where a daisy could stand, thicker in some drifts than in others */
  const places = []; for (let d = 6.6; d < 60; d += 0.74) for (let x = -0.80 * d - 2; x < 0.80 * d + 2; x += 0.74) { const X = x + (grow() - 0.5) * 0.72, D = d + (grow() - 0.5) * 0.72, q = [grow(), grow(), grow(), grow()], k = 0.5 + 0.70 * noise(X * 0.085 + 3, D * 0.10, 1.5) + 0.28 * noise(X * 0.28, D * 0.30, 7.5); if (grow() < smooth(0.32, 0.80, k) * 0.88 + 0.05) places.push([X, D, 0.62 + 0.46 * grow(), 0.205 + 0.075 * grow(), q]); }
  const hills = []; for (let i = 0; i < 5200; i++) { const d = 88 + 40 * grow(), x = (grow() * 2 - 1) * d * 0.8; if (grow() < smooth(0.36, 0.70, 0.5 + 0.8 * noise(x * 0.045, d * 0.07, 3.3)) * 0.9 + 0.05) hills.push([x, d, 0.5, 0.27 + 0.09 * grow(), [grow(), grow(), grow(), grow()]]); }
  const FAR = 7000, farShape = flat(THREE.InstancedBufferGeometry, -1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0, -1, 0, 1, 1, 0, 1, 1, 1, 1, -1, 1, 1); farShape.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  const farRoot = list(farShape, 'iRoot', FAR), farSeed = list(farShape, 'iSeed', FAR); add(farShape, paint(FAR_V, FAR_F, { alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }), 3);

  /* ---- hill, grass, sky */
  const plane = (nx, ny) => { const p = [], q = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) p.push((i / nx) * 2 - 1, j / ny, 0); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; q.push(a, a + 1, b, a + 1, b + 1, b); } const g = flat(THREE.BufferGeometry, ...p); g.setIndex(q); return g; };
  add(plane(110, 170), paint(GROUND_V, GROUND_F, {}, { uSecond: { value: 0 } }), 4); add(plane(80, 60), paint(GROUND_V, GROUND_F, {}, { uSecond: { value: 1 } }), 5);
  const BLADES = 42000, bladeShape = flat(THREE.InstancedBufferGeometry, -1, 0, 0, 1, 0, 0, -1, 0.5, 0, 1, 0.5, 0, 0, 1, 0); bladeShape.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]); const blades = list(bladeShape, 'iBlade', BLADES); add(bladeShape, paint(BLADE_V, BLADE_F), 2);
  const card = flat(THREE.BufferGeometry, -1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0); card.setIndex([0, 1, 2, 0, 2, 3]);
  add(card, paint(SKY_V, SKY_F, { depthWrite: false }), 6); add(card, paint(SUN_V, SUN_F, { transparent: true, depthWrite: false }, { uGlare: { value: 0 } }), 7); add(card, paint(SUN_V, SUN_F, { ...over, depthTest: false }, { uGlare: { value: 1 } }), 9);
  const MOTES = 90, moteShape = flat(THREE.InstancedBufferGeometry, -1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0); moteShape.setIndex([0, 1, 2, 0, 2, 3]); const spot = list(moteShape, 'iSpot', MOTES), sort = list(moteShape, 'iKind', MOTES); add(moteShape, paint(MOTE_V, MOTE_F, over), 8); let motes = 0;
  const mote = (p, size, kind, turn, alpha, flip = 1) => { if (motes >= MOTES) return; spot.array.set([p.x, p.y, p.z, size], motes * 4); sort.array.set([kind, turn, alpha, flip], motes++ * 4); };

  /* ---- where everything stands, for this window */
  let W = 1, H = 1, small = false, f = 1, zones = [], ridge = []; const base = v3(), m = S.uCam.value;
  const free = (x, y, r) => { let k = 1; for (const [a, b, c, d] of zones) k = Math.min(k, clamp(Math.hypot(Math.max(a - x, x - c, 0), Math.max(b - y, y - d, 0)) / (r + 14))); return k; };
  const screen = (x, y, z) => { const e = m.elements, w = e[3] * x + e[7] * y + e[11] * z + e[15]; return [((e[0] * x + e[4] * y + e[8] * z + e[12]) / w * 0.5 + 0.5) * W, (0.5 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / w * 0.5) * H, w]; };
  /* a stem may pass behind the big title, but not behind the small print */
  const crosses = (x, y, u, v) => zones.some(([a, b, c, d], i) => { if (!i) return false; for (let k = 0; k <= 1; k += 0.25) { const s = lerp(x, u, k), t = lerp(y, v, k); if (s > a && s < c && t > b && t < d) return true; } return false; });
  const ridgeAt = (x) => { const u = clamp(x / W) * 32, i = Math.min(31, u | 0); return lerp(ridge[i], ridge[i + 1], u - i); };
  function look(shift = 0) { camera.position.copy(base); camera.position.x += shift; camera.updateMatrixWorld(); m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); }
  function layout(w, h, pr) {
    S.uPix.value.set(1 / Math.max(1, Math.round(w * pr)), 1 / Math.max(1, Math.round(h * pr))); if (w === W && h === H) return;
    W = w; H = h; small = W < 720; const tall = H / W > 1.15; camera.fov = tall ? 41 : 35; camera.aspect = W / H; camera.rotation.set((tall ? 3.4 : 4.5) * Math.PI / 180, 0, 0); camera.updateProjectionMatrix(); base.set(0, land(0, 0) + 1.95, 0); look();
    const ty = Math.tan(camera.fov * Math.PI / 360); f = H / 2 / ty; S.uView.value.set(ty * camera.aspect, ty); S.uAspect.value = W / H; S.uRight.value.setFromMatrixColumn(camera.matrixWorld, 0); S.uUp.value.setFromMatrixColumn(camera.matrixWorld, 1);
    ridge = Array.from({ length: 33 }, (_, i) => { let best = H; const u = i / 32 - 0.5; for (let d = 20; d < 66; d += 1) best = Math.min(best, screen(u * W / f * d, land(u * W / f * d, d), -d)[1]); return best; }); S.uRidge.value = 1 - 2 * (ridge[16] + 6) / H;
    zones = [...document.querySelectorAll('.label h1, .label .line, .label .hint, .label .btn, .next')].map((q) => [q, ...q.querySelectorAll('*')].map((e) => e.getBoundingClientRect()).filter((e) => e.width > 1).reduce((a, e) => [Math.min(a[0], e.left - 16), Math.min(a[1], e.top - 14), Math.max(a[2], e.right + 16), Math.max(a[3], e.bottom + 14)], [1e9, 1e9, -1e9, -1e9])).filter((q) => q[2] > q[0]);
    /* the big ones are placed on the picture first and get a stem of the right length afterwards */
    const big = tall ? [[0.72, 0.62, 3.3, 0.33], [0.24, 0.66, 4.4, 0.32], [0.47, 0.69, 5.4, 0.28], [0.97, 0.50, 5.2, 0.32], [0.05, 0.53, 6.0, 0.30]]
      : [[0.705, 0.625, 3.0, 0.35], [0.885, 0.475, 4.1, 0.33], [0.605, 0.84, 3.6, 0.33], [0.80, 0.82, 4.7, 0.31], [0.43, 0.635, 5.4, 0.32], [0.985, 0.72, 4.2, 0.33], [0.745, 1.03, 2.7, 0.33], [0.35, 0.94, 4.9, 0.30], [0.60, 0.565, 6.2, 0.31]];
    heroes.n = big.length; big.forEach(([u, v, d, R], i) => { const x = (u - 0.5) * W / f * d, a = Math.atan((0.5 - v) * H / f) + camera.rotation.x, y = base.y + Math.tan(a) * d; heroes.put(i, x, d, Math.max(0.5, y - land(x, d)), R, [i * 0.37 % 1, i * 0.61 % 1, 0.5, 0.5]); });
    let n = 0, k = 0; const tx = W / 2 / f;
    for (const [x, d, t, R, q] of places) {
      const X = x + (q[2] - 0.5) * 0.36 * t, [sx, sy, sw] = screen(X, land(x, d) + t, -d + (q[3] - 0.5) * 0.36 * t), r = R / sw * f; if (Math.abs(x) > tx * d + 1.5 || free(sx, sy, r) < 0.98 || crosses(sx, sy, ...screen(x, land(x, d), -d))) continue;
      if (d < CARDS && n < field.max - YOUNG) { let hit = false; for (let i = 0; i < heroes.n && d < 9; i++) if (Math.hypot(heroes.head[i * 3] - X, heroes.head[i * 3 + 2] + d) < 0.62) hit = true; if (!hit) field.put(n++, x, d, t, R, q); } else if (k < FAR) { farRoot.array.set([x, d, t, R], k * 4); farSeed.array.set(q, k++ * 4); }
    }
    for (const [x, d, t, R, q] of hills) { if (k >= FAR || Math.abs(x) > tx * d + 2) continue; const [sx, sy] = screen(x, beyond(x, d) + t, -d); if (sy > ridgeAt(sx) + 3) continue; farRoot.array.set([x, d, t, R], k * 4); farSeed.array.set(q, k++ * 4); }
    field.base = field.n = n; for (const y of young) { field.put(field.n, y.x, y.d, y.tall, y.R, y.seed); y.i = field.n++; }
    farShape.instanceCount = k; farRoot.needsUpdate = farSeed.needsUpdate = true; heroes.shape.instanceCount = heroes.n; field.shape.instanceCount = field.n;
    const low = reach(W / 2, H), first = clamp(-ray.z * low * 0.96, 4, 6.4); const r = rng(3); for (let i = 0; i < BLADES; i++) { const d = first * (30 / first) ** (r() ** 0.84), x = (r() * 2 - 1) * (tx * d + 0.8), [sx, sy] = screen(x, land(x, d) + 0.1, -d); blades.array.set([x, d, r(), 0.34 + 0.66 * free(sx, sy, 30)], i * 4); } blades.needsUpdate = true; bladeShape.instanceCount = BLADES;
    for (const b of [heroes, field]) for (let i = 0; i < b.n; i++) wake(b, i);
  }

  /* ---- the sun */
  const sun = { x: 0, y: 0, e: 0.5, side: 0.5, low: 0, at: v3(), set: false }, slow = { x: 0, y: 0 }, ray = v3();
  const rayOf = (x, y) => ray.set((x / W * 2 - 1) * S.uView.value.x, (1 - y / H * 2) * S.uView.value.y, -1).applyQuaternion(camera.quaternion).normalize();
  /** how far a look through this point of the window goes before it meets the grass (or Infinity) */
  const reach = (x, y, extra = () => 0) => { const r = rayOf(x, y), o = camera.position; let a = 2; for (let b = 3; b < 72; b *= 1.12) { if (o.y + r.y * b - land(o.x + r.x * b, -r.z * b) < extra(b)) { for (let i = 0; i < 14; i++) { const c = (a + b) / 2; if (o.y + r.y * c - land(o.x + r.x * c, -r.z * c) < extra(c)) b = c; else a = c; } return a; } a = b; } return Infinity; };
  function shine(dt) {
    const k = sun.set ? 1 - Math.exp(-dt * 22) : 1, y0 = clamp(P.y, H * 0.04, H * 0.96); sun.x += (P.x - sun.x) * k; sun.y += (y0 - sun.y) * k; const s = sun.set ? 1 - Math.exp(-dt * 2.6) : 1; slow.x += (sun.x - slow.x) * s; slow.y += (sun.y - slow.y) * s;
    const y = ridgeAt(sun.x), e = sun.y < y ? (y - sun.y) / (y * 0.80) : (y - sun.y) / (H - y), g = sun.set ? 1 - Math.exp(-dt * 4.2) : 1; sun.e += (clamp(e, -1, 1) - sun.e) * g; sun.side += (clamp(sun.x / W) - sun.side) * g; sun.low = smooth(0.02, -0.30, sun.e); sun.set = true;
    const px = (small ? 34 : 46) * (1 + 0.16 * smooth(0.4, 0, sun.e)), far = Math.min(66, reach(sun.x, sun.y, (t) => px / f * t * 1.1 + 0.16)); rayOf(sun.x, sun.y); sun.at.copy(camera.position).addScaledVector(ray, far);
    const c = mood(sun.e, sun.side), set = (u, a, q = 1) => S[u].value.set(a[0] * q, a[1] * q, a[2] * q), warm = smooth(0.45, 0, sun.e); set('uTop', c.top); set('uEdge', c.edge); set('uKey', c.key, lerp(1, 1.45, sun.low)); set('uSoft', c.soft); set('uGrass', c.grass); set('uShade', c.shade);
    S.uGlow.value.set(lerp(0.34, 0.62, warm), lerp(0.30, 0.34, warm), lerp(0.16, 0.10, warm)); const lamp = smooth(0.02, -0.35, sun.e); S.uCore.value.set(1.7, lerp(lerp(0.86, 0.66, warm), 1.0, lamp), lerp(lerp(0.20, 0.13, warm), 0.38, lamp)); S.uRim.value.set(1.6, lerp(lerp(0.66, 0.34, warm), 0.60, lamp), lerp(lerp(0.06, 0.03, warm), 0.10, lamp)); S.uNight.value = smooth(-0.10, -0.5, sun.e);
    S.uSun.value.copy(sun.at); S.uSunD.value = far; S.uLow.value = sun.low; S.uReach.value = 2 * (0.17 * far + 1.0) ** 2; S.uAwake.value = Math.max(sun.low, lerp(0.40, 1, smooth(-0.02, 0.24, sun.e)));
    const up = lerp(0.24, 1.05, smooth(0, 0.9, sun.e)), a = (sun.x / W - 0.5) * 1.9; S.uFall.value.set(-Math.sin(a) * Math.cos(up), -Math.sin(up), Math.cos(a) * Math.cos(up)); S.uPtr.value.set((sun.x / W * 2 - 1) * W / H, 1 - sun.y / H * 2, (slow.x / W * 2 - 1) * W / H, 1 - slow.y / H * 2);
    S.uDisc.value.set(sun.x / W * 2 - 1, 1 - sun.y / H * 2, px / W * 2, px / H * 2);
    /* the words stand partly on the sky and partly on the grass, so each gets the ink that can be read there */
    const sky = bright(c.top) * 0.9 + bright(c.edge) * 0.1, ground = bright(c.grass) * 0.5 + bright(c.shade) * 0.5, B = document.body, dawn = stage.t < 1 && P.auto, t1 = dawn || sky > 0.19 ? 'dark' : 'light', t2 = dawn || ground > 0.19 ? 'dark' : 'light'; /* the sun rises in the first second: the words are for the day already */;
    if (B.dataset.ink !== t1) B.dataset.ink = t1; if (B.dataset.low !== t2) B.dataset.low = t2;
    if (stage.frame % 6 === 1) { const safe = (a, ink) => { const l = bright(a), k = ink === 'dark' ? Math.max(1, 0.27 / l) : Math.min(1, 0.135 / l); return cssColor(a.map((v) => v * k)); }, turf = safe(c.grass.map((v, i) => lerp(c.shade[i], v, t2 === 'dark' ? 0.8 : 0.3)), t2), roof = safe(c.top, t1); if (turf !== sun.turf) B.style.setProperty('--turf', sun.turf = turf); if (roof !== sun.roof) B.style.setProperty('--roof', sun.roof = roof); }
  }

  /* ---- every daisy makes up its own mind, a little late */
  const want = [0, 0, 1, 1]; let peek = null, nextPeek = 4.3;
  function wishOf(b, i) {
    const k = i * 3, hx = b.head[k], hy = b.head[k + 1], hz = b.head[k + 2], e = m.elements, w = e[3] * hx + e[7] * hy + e[11] * hz + e[15], sx = (e[0] * hx + e[4] * hy + e[8] * hz + e[12]) / w * W / H, sy = (e[1] * hx + e[5] * hy + e[9] * hz + e[13]) / w, q = S.uPtr.value, s = b.seed.array, j = i * 4;
    const gx = hx - sun.at.x, gy = hy - sun.at.y, gz = hz - sun.at.z, E = lerp(1, Math.exp(-(gx * gx + gy * gy + gz * gz) / S.uReach.value), sun.low), awake = smooth(0.10 + 0.2 * s[j], 0.55 + 0.2 * s[j], E * S.uAwake.value);
    let dx = q.x - sx, dy = q.y - sy; const r = Math.hypot(dx, dy) + 1e-4, c = r / (r + 0.40); dx *= c / r * 1.06; dy *= c / r * 1.06; let bx = camera.position.x - hx, bz = camera.position.z - hz; const l = Math.hypot(bx, bz, 0.1); bx /= l; bz /= l; const z = 1.04 - 0.60 * c, R = S.uRight.value, U = S.uUp.value;
    const x = R.x * dx + U.x * dy + bx * z, y = R.y * dx + U.y * dy + 0.1 / l * z, v = R.z * dx + U.z * dy + bz * z, n = Math.hypot(x, y, v), a = smooth(0, 0.5, awake);
    want[0] = lerp(bx * 0.35 + (s[j + 2] - 0.5) * 0.7, x / n, a); want[1] = lerp(0.9, y / n, a); want[2] = lerp(bz * 0.35 + (s[j + 3] - 0.5) * 0.5, v / n, a); want[3] = awake; return E;
  }
  function wake(b, i, asleep = false) { wishOf(b, i); const k = i * 3; for (let c = 0; c < 3; c++) { b.wish[k + c] = b.nose[k + c] = asleep ? (c === 1 ? 1 : 0.12) : want[c]; b.turn[k + c] = 0; } b.open[i] = asleep ? 0 : want[3]; b.fold[i] = 0; b.hold[i] = asleep ? 0 : 1; }
  function think(b, dt) {
    const { wish, nose, turn, open, fold, hold } = b, s = b.seed.array, L = b.look.array; for (let i = 0; i < b.n; i++) {
      wishOf(b, i); const k = i * 3, j = i * 4, me = peek && peek.b === b && peek.i === i, notice = 1 - Math.exp(-dt * (me ? 9 : 2.4 + 9 * s[j + 1] * s[j + 1])), firm = 34 + 60 * s[j], drag = 0.88 * Math.sqrt(firm); let to = want[3] * hold[i];
      if (me) { const p = peek.t, z = -b.head[k + 2]; want[0] = (camera.position.x - b.head[k]) / z + 0.16 * Math.sin(p * 2.4); want[1] = (camera.position.y - b.head[k + 1]) / z + 0.05 * Math.sin(p * 5); want[2] = 1; to = (p > 1.05 && p < 1.20) || (p > 1.42 && p < 1.57) ? 0.25 : 1; }
      for (let c = 0; c < 3; c++) {
        wish[k + c] += (want[c] - wish[k + c]) * notice;
        turn[k + c] += ((wish[k + c] - nose[k + c]) * firm
          - turn[k + c] * drag) * dt;
        nose[k + c] += turn[k + c] * dt;
      }
      const stiff = me ? 700 : 22 + 30 * s[j + 1]; fold[i] += ((to - open[i]) * stiff - fold[i] * Math.sqrt(stiff)) * dt; open[i] = clamp(open[i] + fold[i] * dt, -0.05, 1.22);
      const n = Math.hypot(nose[k], nose[k + 1], nose[k + 2]) || 1; L[j] = nose[k] / n; L[j + 1] = nose[k + 1] / n; L[j + 2] = nose[k + 2] / n; L[j + 3] = open[i];
    } b.look.needsUpdate = true;
  }
  /* now and then one of the big ones forgets about the sun and looks at you */
  function curious(dt, t) {
    if (peek) { peek.t += dt; if (peek.t > 2.5) { peek = null; nextPeek = t + 4.5 + dice() * 4; } return; } if (t < nextPeek) return;
    let best = -1, score = 0; for (let i = 0; i < heroes.n; i++) { const [x, y] = screen(heroes.head[i * 3], heroes.head[i * 3 + 1], heroes.head[i * 3 + 2]), q = heroes.open[i] > 0.7 && y < H * 0.86 && x > W * 0.1 && x < W * 0.92 ? Math.min(1, Math.hypot(x - sun.x, y - sun.y) / (H * 0.4)) * (0.4 + dice()) : 0; if (q > score) { score = q; best = i; } }
    if (best < 0) { nextPeek = t + 1; return; } peek = { b: heroes, i: best, t: 0 };
  }

  /* ---- planting */
  const press = { x: 0, y: 0, t: 0 }, young = [], seeds = [], puffs = [], NOTES = [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3];
  const pan = (x) => clamp(x / W * 2 - 1, -1, 1) * 0.7;
  const dust = (x, h, d, n) => { const wide = Math.max(1, d / 9); for (let i = 0; i < n; i++) puffs.push({ p: v3().set(x, h, -d), v: v3().set((dice() - 0.5) * 2.4, 0.9 + dice() * 1.7, 0.6 * dice()).multiplyScalar(wide), g: 2.6 * wide, t: -0.02 * i, s: (1.6 + 2.2 * dice()) * d / f }); };
  const disc = () => (small ? 34 : 46) * 1.16;                                                             // the sun, in pixels, when it hangs in the grass
  function sprout(x, d, tall) {
    let y = young.length < YOUNG ? { i: field.n++ } : young.shift(); const big = clamp(disc() * 0.62 * d / f / 0.33, 1, 2.6); Object.assign(y, { x, d, t: 0, tall, R: (0.30 + 0.05 * dice()) * big, seed: [dice(), dice(), 0.35 + 0.3 * dice(), 0.35 + 0.3 * dice()] }); young.push(y); field.shape.instanceCount = field.n; field.put(y.i, x, d, 0.01, 0.01, y.seed); wake(field, y.i, true);
    const [sx, sy] = screen(x, land(x, d), -d); y.sx = sx; y.sy = sy; if (sound.on) { sound.noise({ d: 0.10, g: 0.10, f: 420, to: 180, q: 0.8, pan: pan(sx) }); const n = NOTES[clamp(Math.floor(sx / W * 8), 0, 7)]; sound.tone({ f: n, type: 'triangle', d: 0.55, g: 0.13, pan: pan(sx), wet: 0.35, when: 0.10 }); sound.tone({ f: n * 2, d: 0.9, g: 0.05, pan: pan(sx), wet: 0.5, when: 0.72 }); }
    y.shed = false; dust(x, land(x, d) + 0.05, d, 6);
  }
  function plant() {
    const far = reach(P.x, P.y); if (P.y > ridgeAt(P.x) + 4 && far < 58) {
      /* it stands right in front of the sun that hangs there, tall enough to put its head into the light */
      const px = disc(), at = reach(P.x, P.y, (t) => px / f * t * 1.1 + 0.16) * 0.95 - 0.15; rayOf(P.x, P.y); const d = -ray.z * at; sprout(camera.position.x + ray.x * at + (dice() - 0.5) * 0.7 * px / f * d, d, Math.max(0.90 + 0.34 * dice(), (px * (1.25 + 0.35 * dice()) + 0.16 * f / d) * d / f)); return;
    }
    /* a click in the sky: the sun drops a seed, and the daisy comes up in the grass below */
    const STEM = small ? 1.05 : 0.80; let best = null, score = -1e9; for (let i = 0; i < 70; i++) {
      const x = clamp(P.x + (dice() - 0.5) * W * (small ? 0.7 : 0.34), W * 0.06, W * 0.94), y = H * (small ? 0.58 + 0.16 * dice() : 0.80 + 0.34 * dice()), far = reach(x, y); if (far > 40) continue; const up = STEM * f / far, r = 0.33 * f / far; let q = Math.min(free(x, y - up, r), free(x, y, 10)) * 3 - Math.abs(x - P.x) / W * 1.6 + 5 * y / H;
      for (let k = 0; k < heroes.n; k++) { const [a, b, w] = screen(heroes.head[k * 3], heroes.head[k * 3 + 1], heroes.head[k * 3 + 2]); q -= 2.6 * smooth(1.12, 0.55, Math.hypot(a - x, b - y + up) / (heroes.root.array[k * 4 + 3] * f / w + r)); } for (const o of young) q -= smooth(1.2, 0.3, Math.hypot(o.sx - x, o.sy - y) / (2 * r)); if (q > score) { score = q; best = { x, y, far }; } }
    if (best) seeds.push({ x: P.x, xx: best.x, from: sun.y, to: best.y, a: Math.min(S.uSunD.value, 40), b: best.far, tall: STEM, t: 0 });
  }
  function garden(dt) {
    if (P.pressed) { press.x = P.x; press.y = P.y; press.t = stage.t; if (P.type === 'mouse' || !P.user) plant(); } else if (P.released && P.user && P.type !== 'mouse' && stage.t - press.t < 0.4 && Math.hypot(P.x - press.x, P.y - press.y) < 14) plant(); const swift = calm() ? 0.75 : 1;
    for (const y of young) if (y.t < 1.6) { y.t += dt * swift; const k = y.t, up = calm() ? smooth(0, 0.8, k) : ease.outBack(clamp(k / 0.70), 1.6), j = y.i * 4, h = Math.max(0.01, y.tall * up); field.root.array[j + 2] = h; field.root.array[j + 3] = y.R * (0.10 + 0.90 * smooth(0.10, 0.70, k)); field.root.needsUpdate = true; field.head[y.i * 3 + 1] = land(y.x, y.d) + h; if (k > 0.40) field.hold[y.i] = 1; if (k > 0.62 && !y.shed) { y.shed = true; dust(y.x, field.head[y.i * 3 + 1], y.d - y.R * 0.6, 12); } }
    for (let i = seeds.length - 1; i >= 0; i--) { const s = seeds[i]; s.t += dt / 0.55; if (s.t >= 1) { rayOf(s.xx, s.to); sprout(camera.position.x + ray.x * s.b, -ray.z * s.b, s.tall); seeds.splice(i, 1); continue; } const far = 1 / lerp(1 / s.a, 1 / s.b, s.t); rayOf(lerp(s.x, s.xx, s.t), lerp(s.from, s.to, s.t * s.t)); mote(v3().copy(camera.position).addScaledVector(ray, far), far * 7 / f, 0, 0, 1); }
    for (let i = puffs.length - 1; i >= 0; i--) { const q = puffs[i]; q.t += dt; if (q.t > 1.1) { puffs.splice(i, 1); continue; } q.v.y -= q.g * dt; q.v.multiplyScalar(Math.exp(-dt * 1.6)); q.p.addScaledVector(q.v, dt); mote(q.p, q.s, 0, 0, smooth(1.1, 0.6, q.t)); }
  }

  /* ---- the wind once more, for the bees, which have to land on heads that sway */
  const h21 = (x, y) => { const fr = (v) => v - Math.floor(v); let a = fr(x * 0.1031), b = fr(y * 0.1031), c = a; const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return fr((a + b) * c); };
  const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return lerp(lerp(h21(i, j), h21(i + 1, j), u), lerp(h21(i, j + 1), h21(i + 1, j + 1), u), v); };
  const gust = (x, d) => { const a = x * AIR.x + d * AIR.y - S.uT.value * 5.4, b = -x * AIR.y + d * AIR.x; return smooth(0.44, 0.90, vn(a * 0.125 + 3, b * 0.050 + 3) * 0.76 + vn(a * 0.34 + 11, b * 0.15 + 11) * 0.27) * S.uBlow.value; };
  function eyeOf(b, i, out) { const j = i * 4, r = b.root.array, s = b.seed.array, g = gust(r[j], r[j + 1]), w = 0.05 + 0.80 * g + (0.045 + 0.09 * g) * Math.sin(S.uT.value * (2.3 + 1.6 * s[j]) + s[j] * 41 + r[j] * 0.7), t = r[j + 2], L = b.look.array, wx = AIR.x * w, wz = -AIR.y * w; let x = L[j] + wx * 0.5, y = L[j + 1], z = L[j + 2] + wz * 0.5; const n = Math.hypot(x, y, z), q = r[j + 3] * 0.20 / n; return out.set(b.head[i * 3] + wx * t * 0.46 + x * q, b.head[i * 3 + 1] - w * w * t * 0.2 + y * q, b.head[i * 3 + 2] + wz * t * 0.46 + z * q); }
  const goal = v3(), step = v3(), bees = [0, 1].map((i) => ({ i, at: v3().set(i ? 2.4 : -1.2, 2.2 + i * 0.5, -6 - i), v: v3(), on: null, sit: 0, flip: 1, tilt: 0, show: 1 }));
  function pickFlower(bee) { let best = null, score = 1e9; for (let n = 0; n < 26; n++) { const big = dice() < 0.42, b = big ? heroes : field, i = Math.floor(dice() * b.n), x = b.head[i * 3], y = b.head[i * 3 + 1], z = b.head[i * 3 + 2]; if (-z > 11 || b.open[i] < 0.6 || bees.some((q) => q !== bee && q.on && q.on.b === b && q.on.i === i)) continue; const [sx, sy] = screen(x, y, z), d = Math.hypot(x - bee.at.x, y - bee.at.y, z - bee.at.z); if (sx < W * 0.06 || sx > W * 0.94 || sy > H * 0.9 || sy < 80 || free(sx, sy, 60) < 1 || d < 0.7) continue; const q = Math.abs(d - 2.2) + dice() * 1.5; if (q < score) { score = q; best = { b, i }; } } return best; }
  function buzz(bee, dt) {
    const day = smooth(0.75, 0.25, S.uNight.value); bee.show += (day - bee.show) * (1 - Math.exp(-dt * 3)); if (!bee.on) { bee.on = pickFlower(bee); if (!bee.on) { mote(bee.at, 0.085, 1, bee.tilt, bee.show, bee.flip); return; } }
    eyeOf(bee.on.b, bee.on.i, goal); if (bee.sit > 0) { bee.sit -= dt; bee.at.copy(goal); bee.at.y += 0.022; bee.tilt += (Math.sin(stage.t * 3 + bee.i) * 0.12 - bee.tilt) * (1 - Math.exp(-dt * 6)); if (bee.sit <= 0) { bee.v.set(0, 0.9, 0.2); bee.on = pickFlower(bee); } }
    else { goal.y += 0.022; step.copy(goal).sub(bee.at); const d = step.length(); if (d < 0.07) { bee.sit = 1.4 + dice() * 2.4; bee.on.b.turn[bee.on.i * 3 + 1] -= 1.1; } else { goal.y += Math.min(0.30, d * 0.22); step.copy(goal).sub(bee.at).multiplyScalar(Math.min(3.2, 1.7 / d)); step.x += Math.sin(stage.t * 5.1 + bee.i * 2) * 0.35 * Math.min(1, d); step.y += Math.sin(stage.t * 7.3 + bee.i) * 0.45 * Math.min(1, d); bee.v.lerp(step, 1 - Math.exp(-dt * 5)); bee.at.addScaledVector(bee.v, dt); if (Math.abs(bee.v.x) > 0.15) bee.flip = bee.v.x > 0 ? 1 : -1; bee.tilt += (clamp(bee.v.y * 0.35, -0.5, 0.5) * bee.flip - bee.tilt) * (1 - Math.exp(-dt * 6)); } }
    mote(bee.at, 0.085, 1, bee.tilt, bee.show, bee.flip);
  }
  const flies = Array.from({ length: 26 }, () => ({ a: dice() * 99, u: dice() * 2 - 1, d: 8 + 15 * dice() ** 1.4, h: 0.5 + dice() * 1.3 }));
  function glimmer(t) { const n = S.uNight.value; if (n < 0.25) return; for (const q of flies) { const d = q.d + 1.2 * noise(q.a, t * 0.10, 2), x = q.u * S.uView.value.x * d + 1.3 * noise(q.a, t * 0.13, 5), y = land(x, d) + q.h + 0.35 * noise(q.a, t * 0.2, 8), b = smooth(-0.05, 0.75, Math.sin(t * 1.3 + q.a * 7)) * smooth(0.25, 0.8, n); if (b < 0.01) continue; const [sx, sy] = screen(x, y, -d); if (free(sx, sy, 0) >= 1) mote(goal.set(x, y, -d), 0.10 + d * 0.003, 2, 0, b); } }

  let wind = null, hum = null;
  function noises() { if (!sound.on) return; wind ||= sound.bed({ type: 'lowpass', f: 420, q: 0.4 }); hum ||= sound.bed({ type: 'bandpass', f: 230, q: 14, wet: 0.1 }); const g = gust(1.5, 9); wind.level((0.018 + 0.055 * g) * (calm() ? 0.6 : 1)); wind.freq(360 + 700 * g); let near = 0; for (const b of bees) if (b.sit <= 0) near = Math.max(near, clamp(1 - Math.abs(b.at.z) / 12) * b.show); hum.level(0.10 * near); hum.freq(215 + 30 * Math.sin(stage.t * 9)); }

  stage.onResize(layout); P.x = W * 0.5; P.y = H * 0.2;
  /* left alone, it stays out from behind the title: upright it sets above it, sideways it wanders on the right */
  stage.auto = (t) => { const a = (t - 2.6) * 0.62, r = t % 10.13, z = zones[0], deep = z && H > W ? clamp((z[1] - 40) / H, 0.5, 0.79) : 0.79, aside = z && H <= W ? clamp((z[2] + 46) / W - 0.27, 0, 0.17) : 0; return { x: W * (0.5 + aside + 0.23 * Math.sin(a)), y: H * (0.17 + (deep - 0.17) / 2 * (1 - Math.cos(a))), down: (r > 3.1 && r < 3.2) || (r > 9.2 && r < 9.3) }; };
  /* the graphics card builds all shaders at the same time while the page stays alive */
  renderer.setRenderTarget(shade); const first = renderer.compileAsync(casts, camera); renderer.setRenderTarget(null); await Promise.all([first, renderer.compileAsync(scene, camera)]);
  let airT = 0; if (CAP) window.__ready = true;
  stage.run((dt, t) => {
    const calmly = calm(); airT += dt * (calmly ? 0.35 : 1); S.uT.value = airT; S.uBlow.value = calmly ? 0.35 : 1; look(calmly ? 0 : (S.uPtr.value.z / (W / H)) * 0.16); shine(dt); motes = 0; const h = Math.min(dt, 1 / 30); curious(dt, t); garden(dt); think(heroes, h); think(field, h); for (const b of bees) buzz(b, h); glimmer(t); noises();
    spot.needsUpdate = sort.needsUpdate = true; moteShape.instanceCount = motes;
    renderer.setRenderTarget(shade); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(casts, camera); renderer.setRenderTarget(null); renderer.clear(); renderer.render(scene, camera); veil?.();
  });
});
