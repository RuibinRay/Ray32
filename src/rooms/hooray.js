/* 31 HOORAY. The end of the array.
 * Six foil balloons, cut flat, welded at the edge and blown up in a simulation (tools/hooray-foil.mjs), so every
 * crease is where real foil would put it. They pop into paper that falls the way paper falls. The words on the
 * wall are ordinary words and links: the room is painted behind them, and everything that flies is drawn in front. */
import { Stage, CAP, calm, store, params } from '../engine/stage.js';
import { room, start, el, notch } from '../engine/frame.js';
import { context, Program, pass, target, warm, GLSL } from '../engine/gl.js';
import { TAU, clamp, lerp, damp, smooth, noise, toSRGB, roomColor, rng } from '../engine/math.js';
import { ROOMS, N } from '../data.js';
import { layout } from '../glyphs.js';
import { goIn } from '../engine/reel.js';
import { unpack } from '../engine/older.js';

const WORD = 'HOORAY', FAR = 16, AIR = 3.1, STAGE = 0.34;       // distance of the eye, how far the balloons hang from the wall, how full the half full one is
const FOIL = [[0.95, 0.025, 0.065], [1, 0.19, 0.010], [1, 0.52, 0.030], [0.020, 0.60, 0.17], [0.03, 0.19, 1], [0.60, 0.030, 0.92]];
const SUN = unit([-0.20, 0.27, 0.94]), LAMP = unit([-0.36, 0.86, 0.36]);

/* ---------------------------------------------------------------- small vector things */
function unit(a) { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); }
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Turn a quaternion by a rotation speed w (world) for a moment. */
const spin = (q, w, dt) => { const [x, y, z, s] = q, h = dt / 2, a = w[0] * h, b = w[1] * h, c = w[2] * h; q[0] = x + a * s + b * z - c * y; q[1] = y + b * s + c * x - a * z; q[2] = z + c * s + a * y - b * x; q[3] = s - a * x - b * y - c * z; const l = 1 / Math.hypot(q[0], q[1], q[2], q[3]); q[0] *= l; q[1] *= l; q[2] *= l; q[3] *= l; };
const matrix = (q, m) => { const [x, y, z, w] = q; m[0] = 1 - 2 * (y * y + z * z); m[1] = 2 * (x * y + w * z); m[2] = 2 * (x * z - w * y); m[3] = 2 * (x * y - w * z); m[4] = 1 - 2 * (x * x + z * z); m[5] = 2 * (y * z + w * x); m[6] = 2 * (x * z + w * y); m[7] = 2 * (y * z - w * x); m[8] = 1 - 2 * (x * x + y * y); return m; };

/* ---------------------------------------------------------------- shaders */
/* the room nobody sees: two tall windows behind you, a strip of light, a dark wall. Foil shows nothing but this. */
const AROUND = GLSL.hash + GLSL.tone + `
uniform vec3 uEye; uniform vec2 uUp; uniform vec4 uBall[6]; uniform vec3 uHalf[6], uTint[6], uHeap; uniform int uSelf;
float slot(float v, float a, float b, float f){ return clamp((v - a) / f + .5, 0., 1.) - clamp((v - b) / f + .5, 0., 1.); }
vec3 empty(vec3 p, vec3 r, float f){
  float sz = ((r.z > 0. ? 15. : 0.) - p.z) / (abs(r.z) < 1e-4 ? 1e-4 : r.z), sy = ((r.y > 0. ? uUp.x : uUp.y) - p.y) / (abs(r.y) < 1e-4 ? 1e-4 : r.y), k = f * sz + .03, z = p.z + r.z * sy, kk = f * sy + .05; vec2 q = p.xy + r.xy * sz; vec3 far, lid; float on;
  if (r.z > 0.) {
    far = mix(vec3(.10, .030, .085), vec3(.44, .22, .38), smoothstep(-8., 12., q.y));
    float bars = (1. - slot(q.x, -8.75, -8.15, k)) * (1. - .9 * slot(q.y, 2.6, 2.95, k)) * (1. - .9 * slot(q.y, 7.0, 7.35, k)) * (1. - .9 * slot(q.x, -11.4, -11.15, k)) * (1. - .9 * slot(q.x, -5.8, -5.55, k));
    far += vec3(11., 10.4, 9.6) * slot(q.x, -13.8, -3.1, k) * slot(q.y, -2.2, 12., k) * bars * (.60 + .40 * smoothstep(-2., 9., q.y));
    far += vec3(4.4, 4.0, 4.6) * slot(q.x, 7.6, 9.6, k) * slot(q.y, -4., 12., k);
  } else far = vec3(.86, .62, .82) * .86;
  float x = p.x + r.x * sy;
  if (r.y > 0.) { /* a ceiling that gets darker away from the wall, with two rows of lamps in it */
    lid = vec3(1., .90, .96) * mix(.86, .10, smoothstep(1., 7.5, z)); float g = abs(fract(x / 3.3) - .5) * 3.3;
    lid += vec3(10., 9.4, 8.8) * (slot(z, 4.75, 5.05, kk) + .8 * slot(z, 6.9, 7.3, kk)) * clamp((1.45 - g) / kk + .5, 0., 1.);
    on = smoothstep(8.6 + kk, 8.6 - kk, z) * (r.z > 0. ? 1. : step(sy, sz)); }
  else { /* a floor with sun and paper on it */
    lid = vec3(.80, .46, .72) * mix(.74, .26, smoothstep(1., 12., z)) + vec3(1.9, 1.6, 1.6) * slot(x + z * .45, -4.6, .4, kk) * slot(z, 5.4, 10.5, kk) * (1. - slot(x + z * .45, -2.3, -1.9, kk));
    float m = smoothstep(9., 2., abs(x)) * smoothstep(7., 4.6, z), h = hash12(floor(vec2(x, z) / .16)), w = 1. / (1. + kk * kk * 50.); vec3 bit = .5 + .5 * cos(6.2832 * (h * 7. + vec3(0., .33, .67)));
    lid = mix(lid, mix(uHeap, bit, w), m * mix(.5, step(.5, fract(h * 13.7)), w)); on = r.z > 0. ? smoothstep(15., 13., z) : step(sy, sz); }
  return mix(far, lid, on); }
vec3 party(vec3 p, vec3 r, float f){
  float best = 1e9, edge = 0.; int id = -1; vec3 hn = vec3(0);
  for (int i = 0; i < 6; i++) { if (i == uSelf || uBall[i].w <= 0.) continue; vec3 a = (p - uBall[i].xyz) / uHalf[i], b = r / uHalf[i]; float A = dot(b, b), B = dot(a, b), C = dot(a, a) - 1., D = (B * B - A * C) / A; if (D < 0. || C < 0. || B > 0.) continue; float t = (-B - sqrt(D * A)) / A; if (t < best) { best = t; id = i; edge = smoothstep(0., .10, D); hn = normalize((a + b * t) / uHalf[i]); } }
  vec3 c = empty(p, r, f); if (id < 0) return c; vec3 q = p + r * best; return mix(c, uTint[id] * empty(q, reflect(r, hn), f * 4. + .10), edge); }
vec3 develop(vec3 c){ c = 1. - exp(-c * 1.40); return srgb(clamp(c, 0., 1.)); }`;

const FOIL_VS = `layout(location = 0) in vec2 aFlat; layout(location = 1) in vec3 aHalf; layout(location = 2) in vec3 aFull; layout(location = 3) in vec3 aNh; layout(location = 4) in vec3 aNf; layout(location = 5) in vec2 aDeep;
uniform mat4 uVP; uniform mat3 uTurn; uniform vec3 uAt, uSize; uniform float uFill, uSide, uFlip; out vec3 vP, vN; out vec2 vD;
void main(){ float a = min(uFill / STAGE, 1.), b = max((uFill - STAGE) / (1. - STAGE), 0.); vec3 p = mix(mix(vec3(aFlat, 0.), aHalf, a), aFull, b), n = mix(mix(vec3(0., 0., 1.), aNh, a), aNf, b);
  if (aDeep.y >= 0.) { p.z *= uSide; n.z *= uSide; } p.x *= uFlip; n.x *= uFlip; vP = uTurn * (p * uSize) + uAt; vN = uTurn * (n / uSize); vD = aDeep; gl_Position = uVP * vec4(vP, 1.); }`.replaceAll('STAGE', STAGE);
const FOIL_FS = AROUND + `in vec3 vP, vN; in vec2 vD;
void main(){
  vec3 V = normalize(uEye - vP), N = normalize(vN); if (dot(N, V) < 0.) N = normalize(N - V * dot(N, V) * 1.02); float nv = max(dot(N, V), .02), f = length(fwidth(N)) * .9 + .004; vec3 T = uTint[uSelf], r = reflect(-V, N), c = party(vP, r, f);
  float open = vD.x * vD.x, weld = 1. - smoothstep(-.1, .5, vD.y); vec3 F = T + (1. - T) * (.055 + .8 * pow(1. - nv, 5.));
  vec3 deep = T * T * (.10 + .55 * open) * (.7 + .5 * N.y); c = mix(deep, c * F, mix(open, 1., .22));
  c = mix(c, T * (.20 + .35 * max(dot(N, vec3(-.45, .5, .74)), 0.)) + c * .45, weld * .6);
  o = vec4(develop(c * (.98 + .42 * min(c, 1.))), 1.); }`;
/* the same balloons flattened onto the wall along the light, to be blurred into a shadow */
const CAST_VS = FOIL_VS.replace('gl_Position = uVP * vec4(vP, 1.);', 'gl_Position = vec4((vP.xy - uSun.xy * vP.z / uSun.z) / uCast, 0., 1.);').replace('uniform mat4 uVP;', 'uniform vec3 uSun; uniform vec2 uCast;');
const CAST_FS = `uniform vec3 uCol; uniform float uK; void main(){ o = vec4(uCol, 1.) * uK; }`;
const BLUR = `uniform sampler2D uT; uniform vec2 uDir; void main(){ vec2 s = vec2(textureSize(uT, 0)), p = gl_FragCoord.xy / s; vec4 c = vec4(0); float w = 0.; for (int i = -8; i <= 8; i++) { float k = exp(-float(i * i) * .045); c += texture(uT, p + uDir * float(i) / s) * k; w += k; } o = c / w; }`;

/* the room itself, painted once per window size */
const WALLS = GLSL.hash + GLSL.tone + `uniform vec2 uPx, uSpan, uUp; uniform vec3 uEye;
void main(){
  vec2 W = (gl_FragCoord.xy / uPx * 2. - 1.) * uSpan; float C = uUp.x, F = uUp.y, px = 2. * uSpan.y / uPx.y; vec3 c;
  float day = .925 + .105 * exp(-dot((W - vec2(-uSpan.x * .5, .8)) * vec2(.15, .17), (W - vec2(-uSpan.x * .5, .8)) * vec2(.15, .17))) - .045 * smoothstep(0., uSpan.x, W.x);
  vec3 wall = lin(vec3(.953, .851, .933)) * day;
  /* the light of the window you can see in the balloons */
  vec2 q = vec2(W.x - .6 + W.y * .34, W.y + .1); vec2 e = smoothstep(vec2(-.32), vec2(.32), vec2(uSpan.x * .60, 3.05) - abs(q)); vec2 b = abs(vec2(mod(q.x + uSpan.x * .2, uSpan.x * .4) - uSpan.x * .2, q.y - .9)); float bars = min(smoothstep(.02, .24, b.x), smoothstep(.0, .20, b.y)), win = e.x * e.y * mix(.35, 1., bars);
  if (W.y > C) { float s = (C - uEye.y) / (W.y - uEye.y); vec3 P = vec3(uEye.xy + (W - uEye.xy) * s, ${FAR}. * (1. - s)); c = lin(vec3(.980, .925, .970)) * (.86 + .14 * smoothstep(0., 2.4, P.z)) * (day * .5 + .5); }
  else if (W.y < F) { float s = (F - uEye.y) / (W.y - uEye.y); vec3 P = vec3(uEye.xy + (W - uEye.xy) * s, ${FAR}. * (1. - s)); vec3 floorc = lin(vec3(.878, .729, .866)); float shine = .16 + .22 * exp(-P.z * .7); c = mix(floorc * (.80 + .20 * smoothstep(0., 1.6, P.z)), lin(vec3(.98, .92, .97)), shine * (.55 + .45 * exp(-pow((P.x + uSpan.x * .42) * .30, 2.)))); c *= mix(.80, 1., smoothstep(0., .10, P.z)); }
  else {
    c = wall * mix(vec3(.945, .940, .955), vec3(1.050, 1.040, 1.020), win); float up = C - W.y, low = W.y - F;
    c *= 1. - .10 * exp(-up * 2.6);
    /* a moulding under the ceiling and a skirting board along the floor */
    float m = smoothstep(.20 + px, .20 - px, up); vec3 white = lin(vec3(.985, .940, .975)) * (day * .6 + .38); c = mix(c * (1. - .10 * smoothstep(.34, .20, up)), white * (.90 + .10 * smoothstep(0., .06, up) - .12 * smoothstep(.10, .13, up) + .10 * smoothstep(.13, .16, up)), m);
    float b = smoothstep(.17 + px, .17 - px, low); c = mix(c * (1. - .06 * smoothstep(.40, .17, low)), white * (.95 + .05 * smoothstep(.12, .16, low) - .14 * smoothstep(.05, .0, low)), b);
  }
  o = vec4(srgb(c) + (hash12(gl_FragCoord.xy) - .5) / 200., 1.); }`;
/* shadows that fall on the painted room: the page shows through, so a shadow is only a little black */
const FLAT_VS = `uniform mat4 uVP; uniform vec3 uO, uA, uB; out vec3 vP; void main(){ vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); vP = uO + uA * q.x + uB * q.y; gl_Position = uVP * vec4(vP, 1.); }`;
const WALL_FS = `in vec3 vP; uniform sampler2D uT; uniform vec2 uCast; void main(){ vec4 c = texture(uT, vP.xy / uCast * .5 + .5); float a = c.a * .22; o = vec4(c.rgb * .075, a); }`;
const LID_FS = `in vec3 vP; uniform vec4 uBall[6]; uniform vec3 uHalf[6], uTint[6]; void main(){ float a = 1.; vec3 t = vec3(0); for (int i = 0; i < 6; i++) { if (uBall[i].w <= 0.) continue; vec2 d = (vP.xz - uBall[i].xz) / (uHalf[i].xz * vec2(1.05, 1.35)); float gap = max(vP.y - uBall[i].y - uHalf[i].y, 0.), k = exp(-dot(d, d) * 1.7 / (1. + gap)) / (1. + gap * 3.2) * uBall[i].w; a *= 1. - .30 * k; t += uTint[i] * k; } o = vec4(t * .06, 1. - a); }`;

/* paper */
const PAPER_VS = `layout(location = 0) in vec2 aUV; layout(location = 1) in vec3 iP; layout(location = 2) in vec4 iQ; layout(location = 3) in vec4 iC; layout(location = 4) in vec4 iS; uniform mat4 uVP; out vec3 vP, vN; out vec4 vC; out vec2 vL;
vec3 turn(vec4 q, vec3 v){ return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){ vec2 u = aUV; if (iS.w > .5) u = vec2(u.x * sqrt(1. - .5 * u.y * u.y), u.y * sqrt(1. - .5 * u.x * u.x)); float c = iS.z, th = u.x * c; vec3 p = abs(c) > .02 ? vec3(sin(th) / c, 0., (1. - cos(th)) / c) : vec3(u.x, 0., 0.); p = vec3(p.x * iS.x, u.y * iS.y, p.z * iS.x);
  vP = iP + turn(iQ, p); vN = turn(iQ, vec3(-sin(th), 0., cos(th))); vC = vec4(pow(iC.rgb, vec3(2.2)), iC.a); vL = aUV; gl_Position = uVP * vec4(vP, 1.); }`;
const SHADE = `precision highp sampler2DShadow; uniform sampler2DShadow uShadow; uniform mat4 uSunVP; uniform vec2 uTexel;
float sunny(vec3 p, float w){ vec3 c = (uSunVP * vec4(p, 1.)).xyz * .5 + .5; if (c.x < 0. || c.x > 1. || c.y < 0. || c.y > 1. || c.z > 1.) return 1.; c.z -= .0012; vec2 e = w * uTexel; return .25 * (texture(uShadow, c + vec3(e.x, e.y * .4, 0)) + texture(uShadow, c + vec3(-e.x, -e.y * .4, 0)) + texture(uShadow, c + vec3(-e.x * .4, e.y, 0)) + texture(uShadow, c + vec3(e.x * .4, -e.y, 0))); }`;
const PAPER_FS = AROUND + SHADE + `in vec3 vP, vN; in vec4 vC; uniform vec3 uLamp;
void main(){ vec3 V = normalize(uEye - vP), N = normalize(vN); bool back = dot(N, V) < 0.; if (back) N = -N; float nl = dot(N, uLamp), sh = sunny(vP + N * .012, 1.1), up = N.y * .5 + .5; vec3 a = vC.rgb; float foil = step(.75, vC.a);
  if (back && foil < .5) a = mix(a, vec3(.90, .86, .89), .30);
  vec3 c = a * (vec3(1.02, .97, .90) * (max(nl, 0.) * sh + max(-nl, 0.) * .45 * sh) + mix(vec3(.62, .54, .60), vec3(.86, .82, .88), up) * mix(.60, 1., sh));
  if (foil > .5) c = a * (empty(vP, reflect(-V, N), .02) * 1.25 + .16) + .03;
  o = vec4(develop(c), 1.); }`;
const NONE = `#version 300 es\nprecision mediump float; void main(){}`;
const HEAP_FS = SHADE + `in vec3 vP; void main(){ float a = 1. - sunny(vP, 1.2), b = 1. - .5 * (sunny(vP, 9.) + sunny(vP, 20.)); o = vec4(vec3(.05, .0, .05) * (a * .2), a * .24 + b * .16); }`;

/* ribbons and streamers */
const BAND_VS = `layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN; layout(location = 2) in vec4 aC; uniform mat4 uVP; out vec3 vP, vN; out vec4 vC; void main(){ vP = aP; vN = aN; vC = vec4(pow(aC.rgb, vec3(2.2)), 1.); gl_Position = uVP * vec4(aP, 1.); }`;
const BAND_FS = AROUND + `in vec3 vP, vN; in vec4 vC; void main(){ vec3 V = normalize(uEye - vP), N = normalize(vN); bool back = dot(N, V) < 0.; if (back) N = -N; vec3 a = back ? mix(vC.rgb, vec3(1.), .25) : vC.rgb, r = reflect(-V, N); float nl = max(dot(N, vec3(-.45, .5, .74)), 0.);
  vec3 c = a * (.34 + .62 * nl) + (a * .30 + .05) * empty(vP, r, .10) * (back ? .4 : 1.); o = vec4(develop(c), 1.); }`;

/* ---------------------------------------------------------------- the balloons, unpacked */
/** The outermost points of a balloon all the way round: what touches the ceiling first. */
function rim(x, y, deep, K) { const out = new Map(); for (let a = 0; a < 28; a++) { const c = Math.cos(a / 28 * TAU), s = Math.sin(a / 28 * TAU); let best = 0, far = -1e9; for (let i = 0; i < x.length; i++) if (deep[i] > -12 && x[i] * c + y[i] * s > far) { far = x[i] * c + y[i] * s; best = i; } out.set(best, [x[best] * K, y[best] * K]); } return Float32Array.from([...out.values()].flat()); }
async function balloons() {
  const zip = await fetch('../assets/hooray/foil.bin'); if (!zip.ok) throw new Error('missing balloons');
  const all = await unpack(zip, 'gzip'), len = new DataView(all.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(all.subarray(4, 4 + len))); let at = 4 + len;
  const read = (n) => { const out = new Int32Array(n); let v = 0; for (let i = 0; i < n; i++) { const c = all[at + i] | all[at + n + i] << 8; v += c & 1 ? -(c + 1) / 2 : c / 2; out[i] = v = v << 16 >> 16; } at += n * 2; return out; };
  for (const b of head) {
    const { n, tris } = b, [fx, fy, hx, hy, hz, gx, gy, gz] = Array.from({ length: 8 }, () => read(n)), open = read(n), deep = read(n), ix = Uint16Array.from(read(tris * 3)), K = 1 / 350, V = new Float32Array(n * 16);
    for (let i = 0, o = 0; i < n; i++, o += 16) V.set([fx[i] * K, fy[i] * K, hx[i] * K, hy[i] * K, hz[i] * K, gx[i] * K, gy[i] * K, gz[i] * K, 0, 0, 0, 0, 0, 0, open[i] / 255, deep[i] / 6], o);
    for (const [p, q] of [[2, 8], [5, 11]]) {
      for (let k = 0; k < ix.length; k += 3) { const a = ix[k] * 16, c = ix[k + 1] * 16, d = ix[k + 2] * 16, ux = V[c + p] - V[a + p], uy = V[c + p + 1] - V[a + p + 1], uz = V[c + p + 2] - V[a + p + 2], vx = V[d + p] - V[a + p], vy = V[d + p + 1] - V[a + p + 1], vz = V[d + p + 2] - V[a + p + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const e of [a, c, d]) { V[e + q] += x; V[e + q + 1] += y; V[e + q + 2] += z; } }
      for (let o = 0; o < V.length; o += 16) { const l = 1 / (Math.hypot(V[o + q], V[o + q + 1], V[o + q + 2]) || 1); V[o + q] *= l; V[o + q + 1] *= l; V[o + q + 2] *= l; }
    }
    b.V = V; b.ix = ix; b.tie = [gx[b.knot] * K, gy[b.knot] * K]; b.rim = rim(gx, gy, deep, K); b.deep = Math.max(...b.balls.map((q) => q[2]));
  }
  return Object.fromEntries(head.map((b) => [b.ch, b]));
}

/* ---------------------------------------------------------------- the words on the wall */
const seen = () => new Set([...store.get('seen', []), 31]);
const paint = (i) => { const c = roomColor(i), m = Math.max(...c), l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], k = Math.min(1, 0.155 / l); return '#' + c.map((v) => Math.round(toSRGB(Math.max(0, lerp(l, v, 1.12)) * k / Math.max(1, m * k)) * 255).toString(16).padStart(2, '0')).join(''); };
function sign(word) { const { width, items } = layout(String(word)); return `<svg viewBox="-3 -3 ${(width + 6).toFixed(1)} 106" aria-hidden="true">${items.filter((g) => g.d).map((g) => `<path transform="translate(${g.x.toFixed(1)})" d="${g.d}"/>`).join('')}</svg>`; }
function wording(small, film, reel) {
  const been = film ? new Set(ROOMS.map((r) => r.i)) : seen(), n = been.size, next = ROOMS.find((r) => !been.has(r.i)), count = (by) => ROOMS.filter((r) => r.by === by).length;
  const name = (r) => { const on = been.has(r.i); return `<a class="name${on ? ' on' : ''}" href="${r.id}.html" aria-label="${r.word}${on ? '' : ', not seen yet'}" style="--c:${paint(r.i)}">${sign(r.word)}</a>`; }, stop = (s) => `<span class="end">${s}<i>.</i></span>`, list = (by) => { const all = ROOMS.filter((r) => r.by === by).map(name); return all.slice(0, -1).join(' ') + ' ' + stop(all.at(-1)); };
  const digits = (v) => `<span class="name num" role="img" aria-label="${v}">${sign(v)}</span>`;
  const start = n === N ? `You have seen all ${digits(N)} rooms. Hooray!` : n === 1 ? `You have seen ${digits(1)} of the ${digits(N)} rooms, this one.` : `You have seen ${digits(n)} of the ${digits(N)} rooms${small ? '.' : ', the painted ones.'}`;
  const who = small ? `Ray asked for ${count('ray')} of them, Claude added ${count('claude')}.` : `Ray asked for ${count('ray')} of them: ${list('ray')} Claude added the other ${count('claude')}: ${list('claude')}`;
  const go = next && next.i ? `Next for you is ${stop(name(next))}` : '';
  return `<p>${start} ${who} ${go} ${reel ? '<button type="button" class="say" data-film>Watch the trailer</button>, <button type="button" class="say" data-pop>pop them all</button>' : '<button type="button" class="say" data-pop>Pop them all</button>'} or start ${n === 1 ? '' : 'again '}at ${stop(name(ROOMS[0]))}</p>`;
}

/* ---------------------------------------------------------------- the room */
start(async () => {
  window.__ready = false;
  const { hint, sound } = room(), host = document.getElementById('stage'), film = params.has('clean');
  const stage = new Stage({ dpr: 2, budget: 3.4, min: 0.4 }), P = stage.pointer, back = stage.canvas.getContext('2d'), air = el('canvas', { className: 'air', width: stage.canvas.width, height: stage.canvas.height }), gl = context(air, { alpha: true, antialias: true, premultipliedAlpha: true }), r = rng(31);
  stage.canvas.setAttribute('role', 'img'); stage.canvas.setAttribute('aria-label', 'Six foil balloons that spell HOORAY under the ceiling of a pink room. Click one to pop it.'); air.setAttribute('aria-hidden', 'true');
  const wall = el('section', { className: 'mural', html: wording(stage.w < 720, film) }); let reel = null; wall.setAttribute('aria-label', 'What you have seen'); wall.hidden = film; wall.style.visibility = 'hidden'; host.append(wall, air);   // the sentence has no place yet: it comes with the balloons
  const kit = await balloons();

  const slow = stage.w < 720, MAX = slow ? 4200 : 11000, HEAP = 0.017, G = { walls: [WALLS], foil: [FOIL_FS, FOIL_VS], cast: [CAST_FS, CAST_VS], blur: [BLUR], onWall: [WALL_FS, FLAT_VS], onLid: [LID_FS, FLAT_VS], onFloor: [HEAP_FS, FLAT_VS], paper: [PAPER_FS, PAPER_VS], shade: [NONE, PAPER_VS.replace('p = vec3(p.x', 'p = max(1.1 - (iP.y - uFloor) * .42, 0.) * vec3(p.x').replace('uniform mat4 uVP;', 'uniform mat4 uVP; uniform float uFloor;')], band: [BAND_FS, BAND_VS] }; for (const j in G) G[j] = new Program(gl, ...G[j]);
  const buffer = (data, use = gl.STATIC_DRAW, kind = gl.ARRAY_BUFFER) => { const q = gl.createBuffer(); gl.bindBuffer(kind, q); gl.bufferData(kind, data, use); return q; };
  for (const ch in kit) { const b = kit[ch]; b.vao = gl.createVertexArray(); gl.bindVertexArray(b.vao); buffer(b.V); [2, 3, 3, 3, 3, 2].reduce((o, s, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, gl.FLOAT, false, 64, o * 4); return o + s; }, 0); buffer(b.ix, gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER); gl.bindVertexArray(null); b.V = null; }
  const none = gl.createVertexArray(), CW = 400, CH = 250, cast = [0, 1].map(() => target(gl, CW, CH, { format: 'rgba16f' }));
  const SW = 2048, SH = 768, shadow = gl.createTexture(), shadowFB = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, shadow); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SW, SH); for (const [a, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, a, v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFB); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadow, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  /* --- where things are: the page is the wall, one unit is a tenth of its height */
  const S = { half: 8, up: [3.6, -3.3], cap: 2, tall: false, small: null, keep: [], deep: 0, hang: 0.04, move: null }, eye0 = [0, 0.7, FAR], eye = [...eye0], VP = new Float32Array(16), sunVP = new Float32Array(16); let dirty = true, k = 0.011;
  const fly = WORD.split('').map((ch, i) => ({ ch, i, kit: kit[ch], p: [0, 0, AIR], v: [0, 0, 0], q: [0, 0, 0, 1], w: [0, 0, 0], F: [0, 0, 0], T: [0, 0, 0], m: new Float32Array(9), at: new Float32Array(kit[ch].balls.length * 4), fill: 1, live: true, due: 0, wob: 0, wobV: 0, lid: 0, hush: 0, flip: i === 2 ? -1 : 1, home: [0, 0, AIR] }));
  const rect = (q) => { const e = document.querySelector(q), b = e?.getBoundingClientRect(); return b && b.width ? b : null; };
  const camera = () => { const n = 2, f = FAR + 1, H = S.half; VP.set([FAR / H, 0, 0, 0, 0, FAR / 5, 0, 0, -eye[0] / H, -eye[1] / 5, -(f + n) / (f - n), -1, 0, 0, ((f + n) * FAR - 2 * f * n) / (f - n), FAR]); };
  const arrange = (w, h) => {
    if (air.width !== stage.canvas.width || air.height !== stage.canvas.height) { air.width = stage.canvas.width; air.height = stage.canvas.height; } k = 10 / h; S.half = 5 * w / h; S.tall = film || h > w * 1.02; const Y = (px) => 5 - px * k, small = w < 720 || h < 560;
    const near = FAR / (FAR - AIR), rows = S.tall ? ['HOO', 'RAY'] : ['HOORAY'], gap = 7, kern = { RA: -9, AY: -27 }, wide = rows.map((s) => [...s].reduce((a, c, i) => a + kit[c].wide + (i ? gap + (kern[s[i - 1] + c] || 0) : 0), 0)), top = film ? h * 0.075 : S.tall ? 74 : clamp(h * 0.068, 54, 74), was = S.cap;
    S.cap = Math.min((S.tall ? 0.85 : Math.min(0.86, Math.max(0.78, 1320 / w))) * S.half * 2 / near / (Math.max(...wide) / 100), (film ? 0.29 : S.tall ? 0.158 : 0.265) * 10 / near); S.up[0] = eye0[1] + (Y(top) - eye0[1]) / near;
    let i = 0; rows.forEach((s, row) => { let x = -wide[row] / 200 * S.cap; [...s].forEach((c, j) => { if (j) x += (gap + (kern[s[j - 1] + c] || 0)) / 100 * S.cap; const b = fly[i++], to = [x + kit[c].wide / 200 * S.cap, S.up[0] - S.cap * (0.5 + row * 1.05), AIR]; b.lid = S.up[0] - S.cap * row * 1.05; for (let a = 0; a < 3; a++) b.p[a] += to[a] - b.home[a]; b.home = to; x += kit[c].wide / 100 * S.cap; }); });
    const floor0 = S.up[1], label = rect('.label'), head = rect('.label h1'), onward = rect('.next'), under = (5 - (eye0[1] + (S.up[0] - S.cap * (rows.length * 1.03) - eye0[1]) * near)) / k, end = (label ? label.top : h * 0.72) - (small ? 22 : 34);
    S.up[1] = small && S.tall ? Y(label ? label.top - 66 : h * 0.80) : Y((head ? head.bottom : h * 0.79) + 16);
    /* paper stays off the words at the bottom: boxes on the wall it may not lie in front of, and how far the floor is free along the wall */
    S.keep = [label && [-S.half - 9, small && S.tall ? S.half + 9 : (label.right + 26) * k - S.half, Y(label.top - (small ? 4 : 10)), 1], onward && [(onward.left - 26) * k - S.half, S.half + 9, Y(onward.top - 14), -1]].filter(Boolean); S.deep = label ? FAR * (1 - (S.up[1] - eye0[1]) / Math.min(S.up[1] - eye0[1], Y(label.top - 4) - eye0[1])) : 9;
    S.move?.(S.up[1] - floor0);
    /* the text takes the largest size that fits between the balloons and the label */
    if (small !== S.small) { S.small = small; wall.innerHTML = wording(small, film, reel); } const side = small && !S.tall && label ? label.right + 30 : 0, from = under + (S.tall ? 26 : Math.max(small ? 30 : 40, S.cap * near / k * 0.27)), ends = side && onward ? Math.min((5 - S.up[1]) / k - 12, onward.top - 5) : small ? (5 - S.up[1]) / k - 12 : end, room = ends - from, W = side ? Math.min(w - side - 18 - notch(), 520) : Math.min(w - 36, S.tall ? 620 : Math.max(1270, w * 0.78)); wall.style.width = W + 'px'; wall.style.left = (side || (w - W) / 2) + 'px';   // on a phone held sideways the words stand beside the label
    wall.hidden = film || (w <= 540 && h < 480);   // half a phone, a second app has the rest: no wall left to write on
    let lo = 9, hi = small ? 21 : clamp(h * 0.029, 24, 38); for (let n = 0; n < 7; n++) { const m = (lo + hi) / 2; wall.style.setProperty('--cap', m + 'px'); if (wall.offsetHeight > room) hi = m; else lo = m; } wall.style.setProperty('--cap', lo.toFixed(2) + 'px'); const down = from + Math.max(0, room - wall.offsetHeight) * (S.tall ? 0.42 : 0.85); wall.style.top = down + 'px'; dirty = true;
    /* the ribbons end above the words, so that they can be read */
    S.hang = film || S.tall ? 0.040 : clamp((down + lo * 0.3 - under - 6) * k / near / S.cap / 14, 0.026, 0.040);
    /* the lamp that throws the shadows of the paper looks along the floor only */
    const z = LAMP, x = unit(cross([0, 1, 0], z)), y = cross(z, x), c = [0, S.up[1] + 0.7, 2.6], hw = S.half * 1.12 + 0.6, hh = 3.2, hd = 9; sunVP.set([x[0] / hw, y[0] / hh, -z[0] / hd, 0, x[1] / hw, y[1] / hh, -z[1] / hd, 0, x[2] / hw, y[2] / hh, -z[2] / hd, 0, -dot(x, c) / hw, -dot(y, c) / hh, dot(z, c) / hd, 1]);
  };
  stage.onResize(arrange); document.fonts?.ready.then(() => arrange(stage.w, stage.h));

  /* --- the hand: a line from the eye through the pointer, and the draught it makes */
  const ray = [0, 0, -1], gust = [0, 0, 0]; let blow = 0;
  const aim = () => { ray[0] = P.nx * S.half - eye[0]; ray[1] = P.ny * 5 - eye[1]; ray[2] = -FAR; const l = 1 / Math.hypot(ray[0], ray[1], ray[2]); ray[0] *= l; ray[1] *= l; ray[2] *= l; const near = (FAR - AIR) / FAR * k; gust[0] = clamp(P.vx * near, -26, 26); gust[1] = clamp(-P.vy * near, -26, 26); if (!P.inside && !P.auto) gust[0] = gust[1] = 0; blow = Math.hypot(gust[0], gust[1]); };
  const off = (x, y, z) => { const a = x - eye[0], b = y - eye[1], c = z - eye[2], t = a * ray[0] + b * ray[1] + c * ray[2]; return a * a + b * b + c * c - t * t; };   // distance to that line, squared
  const point = (z) => { const t = (z - eye[2]) / ray[2]; return [eye[0] + ray[0] * t, eye[1] + ray[1] * t, z]; };

  /* --- paper: a sheet is easy to move along its face and hard to move flat on, and that alone makes it flutter */
  const now = new Float32Array(MAX * 7), vel = new Float32Array(MAX * 3), rot = new Float32Array(MAX * 3), wild = new Float32Array(MAX), age = new Float32Array(MAX), life = new Uint8Array(MAX), hue = new Uint8Array(MAX * 4), cut = new Float32Array(MAX * 4), NX = 170, NZ = 40, CELL = 0.15, heap = new Float32Array(NX * NZ), where = new Uint16Array(MAX), blasts = []; let next = 0, count = 0, fresh = true;
  const cell = (x, z) => clamp(Math.floor(z / CELL), 0, NZ - 1) * NX + clamp(Math.floor(x / CELL + NX / 2), 0, NX - 1);
  const COLORS = ROOMS.map((q) => roomColor(q.i).map((v) => toSRGB(v) * 255)), CREAM = [255, 246, 240], GOLD = [236, 178, 62], DARK = [70, 30, 60];
  const drop = (x, y, z, vx, vy, vz, c, foil = false, big = 1) => {
    const i = next; next = (next + 1) % MAX; count = Math.max(count, i + 1); if (life[i] === 2) heap[where[i]] = Math.max(0, heap[where[i]] - HEAP); const o = i * 7, q = i * 3, e = i * 4, round = !foil && r() < 0.26, s = 0.046 + r() * 0.030, a = r() * TAU, b = Math.acos(r() * 2 - 1);
    now[o] = x; now[o + 1] = y; now[o + 2] = z; now[o + 3] = Math.sin(b / 2) * Math.cos(a); now[o + 4] = Math.sin(b / 2) * Math.sin(a); now[o + 5] = 0; now[o + 6] = Math.cos(b / 2); vel[q] = vx; vel[q + 1] = vy; vel[q + 2] = vz; for (let n = 0; n < 3; n++) rot[q + n] = (r() - 0.5) * 26;
    life[i] = 1; age[i] = 0; wild[i] = r() < 0.36 ? (r() < 0.5 ? -1 : 1) * r.range(26, 46) : 0; const v = r.range(0.90, 1.04); hue[e] = clamp(c[0] * v, 0, 255); hue[e + 1] = clamp(c[1] * v, 0, 255); hue[e + 2] = clamp(c[2] * v, 0, 255); hue[e + 3] = foil ? 255 : 100; cut[e] = s * (round ? 0.92 : r.range(0.9, 1.7)) * big; cut[e + 1] = s * (round ? 0.92 : r.range(0.62, 0.95)); cut[e + 2] = (r() - 0.5) * (big > 1.5 ? 6 : 1.3); cut[e + 3] = round ? 1 : 0; fresh = true; return i;
  };
  /** How deep a place in the room is inside the words at the bottom, and which way is out. */
  const over = (x, y, z, more, far = 0) => { const s = FAR / (FAR - z), X = eye0[0] + (x - eye0[0]) * s, Y = eye0[1] + (y - eye0[1]) * s; for (const b of S.keep) if (X > b[0] - (b[3] < 0 ? far : 0) && X < b[1] + (b[3] > 0 ? far : 0) && Y < b[2] + more) return b[3]; return 0; };
  const own = (i) => (i * 0.618034 % 1) ** 2 * 3;
  const lie = (i) => {
    const o = i * 7; let x = now[o], z = now[o + 2], c = cell(x, z); for (let g = 0; g < 4; g++) { let best = c, low = heap[c] - 0.045, dx = 0, dz = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = cell(x + a * CELL, z + b * CELL); if (n !== c && heap[n] < low) { low = heap[n]; best = n; dx = a; dz = b; } } if (best === c) break; x += dx * CELL; z += dz * CELL; c = best; }
    heap[c] += HEAP; where[i] = c; now[o] = x; now[o + 1] = S.up[1] + heap[c]; now[o + 2] = z; life[i] = 2; const tilt = 0.05 + Math.min(heap[c] * 1.6, 0.42), a = r() * TAU, y = r() * Math.PI, l = -Math.PI / 4 + (r() - 0.5) * tilt, sx = Math.sin(l), cx = Math.cos(l), m = (r() - 0.5) * tilt * 0.5;
    /* flat on the floor, turned any way, leaning a little on its neighbours */
    const A = [sx * Math.cos(m), Math.sin(m) * cx, 0, cx * Math.cos(m)], sy = Math.sin(y + a), cy = Math.cos(y + a); now[o + 3] = cy * A[0] + sy * A[2]; now[o + 4] = cy * A[1] + sy * A[3]; now[o + 5] = cy * A[2] - sy * A[0]; now[o + 6] = cy * A[3] - sy * A[1]; const d = 1 / Math.hypot(now[o + 3], now[o + 4], now[o + 5], now[o + 6]); for (let n = 3; n < 7; n++) now[o + n] *= d;
  };
  const flutter = (dt, t) => {
    const f0 = S.up[1], calmly = calm(); for (let n = blasts.length - 1; n >= 0; n--) if ((blasts[n].t += dt) > 0.28) blasts.splice(n, 1);
    for (let i = 0; i < count; i++) {
      const o = i * 7, q = i * 3; if (life[i] === 2) { if (blow > 5) { const d = off(now[o], now[o + 1], now[o + 2]); if (d < 0.7) { const g = Math.exp(-d * 4.2) * blow; if (g * (0.6 + 0.8 * r()) > 6) { life[i] = 1; age[i] = 0.3; heap[where[i]] = Math.max(0, heap[where[i]] - HEAP); vel[q] = gust[0] * g / blow * r.range(0.25, 0.6); vel[q + 1] = Math.max(0, gust[1] * g / blow * 0.4) + g * r.range(0.10, 0.30); vel[q + 2] = (r() - 0.55) * g * 0.22; for (let n = 0; n < 3; n++) rot[q + n] = (r() - 0.5) * 30; now[o + 1] += 0.03; } } } continue; }
      if (life[i] !== 1) continue; age[i] += dt;
      let x = now[o], y = now[o + 1], z = now[o + 2], wx = 0, wy = 0, wz = 0; const a = now[o + 3], b = now[o + 4], c = now[o + 5], s = now[o + 6], nx = 2 * (a * c + s * b), ny = 2 * (b * c - s * a), nz = 1 - 2 * (a * a + b * b);
      if (!calmly) { wx += 0.32 * Math.sin(y * 0.9 + t * 0.6 + z); wz += 0.22 * Math.sin(x * 0.7 - t * 0.5 + y * 0.6); }
      if (blow > 0.6) { const d = off(x, y, z); if (d < 2.4) { const g = Math.exp(-d * 1.9) * 0.85; wx += gust[0] * g; wy += gust[1] * g; } }
      for (const e of blasts) { const ex = x - e.x, ey = y - e.y, ez = z - e.z, d = ex * ex + ey * ey + ez * ez; if (d < 6) { const g = e.p * Math.exp(-d * 0.7) * (1 - e.t / 0.28) / (Math.sqrt(d) + 0.2); wx += ex * g; wy += ey * g; wz += ez * g; } }
      if (y < f0 + 4.4) { const e = over(x, y, z, S.deep > 0.5 ? 3.0 : 1.6, S.deep > 0.5 ? 0 : own(i)); if (e) { const g = smooth(S.deep > 0.5 ? 4.4 : 3.4, 0.6, y - f0); if (S.deep > 0.5) wz -= 6.0 * g; else wx += e * 3.6 * g; } } if (z < 0.25) wz += 1.2;
      let ux = vel[q] - wx, uy = vel[q + 1] - wy, uz = vel[q + 2] - wz; const u = Math.sqrt(ux * ux + uy * uy + uz * uz), un = ux * nx + uy * ny + uz * nz, thin = Math.min(1, 0.10 + age[i] * 3.2), flat = 1 / (1 + 4.6 * thin * u * dt), edge = 1 / (1 + 0.62 * thin * u * dt);
      vel[q] = (ux - un * nx) * edge + un * nx * flat + wx;
      vel[q + 1] = (uy - un * ny) * edge + un * ny * flat + wy - 14 * dt;
      vel[q + 2] = (uz - un * nz) * edge + un * nz * flat + wz;
      /* air pushes the leading edge back until the sheet lies flat on it. It always turns too far. */
      const g = (wild[i] ? 5 : 34) * un * dt, h = Math.max(0, 1 - (wild[i] ? 2.6 : 2.1) * dt), e = wild[i] * dt; let p0 = (rot[q] + g * (ny * uz - nz * uy)) * h, p1 = (rot[q + 1] + g * (nz * ux - nx * uz)) * h, p2 = (rot[q + 2] + g * (nx * uy - ny * ux)) * h;
      if (e) { p0 += e * (1 - 2 * (b * b + c * c)); p1 += e * 2 * (a * b + s * c); p2 += e * 2 * (a * c - s * b); } const w = Math.sqrt(p0 * p0 + p1 * p1 + p2 * p2); if (w > 34) { const m = 34 / w; p0 *= m; p1 *= m; p2 *= m; } rot[q] = p0; rot[q + 1] = p1; rot[q + 2] = p2;
      const j = dt / 2; let q0 = a + (p0 * s + p1 * c - p2 * b) * j, q1 = b + (p1 * s + p2 * a - p0 * c) * j, q2 = c + (p2 * s + p0 * b - p1 * a) * j, q3 = s - (p0 * a + p1 * b + p2 * c) * j; const l = 1 / Math.sqrt(q0 * q0 + q1 * q1 + q2 * q2 + q3 * q3); now[o + 3] = q0 * l; now[o + 4] = q1 * l; now[o + 5] = q2 * l; now[o + 6] = q3 * l;
      x += vel[q] * dt; y += vel[q + 1] * dt; z += vel[q + 2] * dt; if (z < 0.05) { z = 0.05; vel[q + 2] = Math.abs(vel[q + 2]) * 0.3; } if (y > S.up[0] - 0.03) { y = S.up[0] - 0.03; vel[q + 1] *= -0.2; }
      const floor = f0 + heap[cell(x, z)] + 0.01; if (y < floor) { y = floor; const e = z < 5.6 ? over(x, y, z, 0, S.deep > 0.5 ? 0 : own(i) * 0.6) : 0; vel[q + 1] = 0; if (e) { if (S.deep > 0.5) z -= 2.6 * dt; else x += e * 3 * dt; now[o] = x; now[o + 1] = y; now[o + 2] = z; continue; } now[o] = x; now[o + 1] = y; now[o + 2] = z; if (z > 5.5) life[i] = 0; else lie(i); continue; }
      now[o] = x; now[o + 1] = y; now[o + 2] = z;
    }
    for (let i = 0; i < count; i++) if (life[i] === 0) now[i * 7 + 1] = -99;
  };
  S.move = (dy) => { for (let i = 0; i < count; i++) if (life[i] === 2) { const o = i * 7; now[o + 1] += dy; if (over(now[o], now[o + 1], now[o + 2], 0)) { life[i] = 0; heap[where[i]] = Math.max(0, heap[where[i]] - HEAP); } } };
  const strew = (n) => { for (let i = 0, g = 0; i < n && g < n * 9; g++) { const x = r.gauss() * S.half * 0.36 + S.half * 0.10, z = r.range(0.15, S.deep > 0.5 ? S.deep : 4.9); if (Math.abs(x) > S.half * 1.1 || over(x, S.up[1], z, 0, S.deep > 0.5 ? 0 : r() ** 2 * 3)) continue; const c = COLORS[r.int(0, N - 1)], j = drop(x, S.up[1], z, 0, 0, 0, r() < 0.07 ? CREAM : c, r() < 0.12); lie(j); i++; } };

  /* --- ribbons: a hanging line of points, and a flat band wound around it */
  const NODES = 15, SEG = 128, ROPES = 6 + (slow ? 6 : 12), BANDS = 6 * SEG + (ROPES - 6) * 64 + 1400, line = new Float32Array((BANDS * 2) * 7), lineC = new Uint8Array(line.buffer), ropes = Array.from({ length: ROPES }, (_, i) => ({ i, p: new Float32Array(NODES * 3), o: new Float32Array(NODES * 3), v: new Float32Array(NODES * 3), tied: i < 6 ? fly[i] : null, on: i < 6 ? 1 : 0, age: 0, step: 0.09, seed: r() * 9, c: [0, 0, 0] })); let quads = 0;
  const knot = new Float32Array(3), hang = (b) => { const s = S.cap / 100, [x, y] = b.kit.tie, X = x * s * b.flip, Y = y * s; knot[0] = b.p[0] + b.m[0] * X + b.m[3] * Y; knot[1] = b.p[1] + b.m[1] * X + b.m[4] * Y; knot[2] = b.p[2] + b.m[2] * X + b.m[5] * Y; };
  const rope = (q, dt, t) => {
    if (!q.on) return; const n = Math.max(1, Math.round(dt * 160)), h = dt / n, p = q.p, o = q.o, v = q.v; q.age += dt; if (q.tied) hang(q.tied); const amb = calm() ? 0 : 1;
    for (let s = 0; s < n; s++) {
      for (let j = 0; j < NODES; j++) { const e = j * 3; let wx = amb * 0.25 * Math.sin(t * 0.9 + q.seed + j * 0.3), wy = 0; if (blow > 0.6) { const g = Math.exp(-off(p[e], p[e + 1], p[e + 2]) * 1.6) * 0.7; wx += gust[0] * g; wy += gust[1] * g; } const d = Math.exp(-(q.tied ? 1.7 : 2.3) * h); v[e] = wx + (v[e] - wx) * d; v[e + 1] = wy + (v[e + 1] - wy) * d - (q.tied ? 13 : 9) * h; v[e + 2] *= d; for (let c = e; c < e + 3; c++) { o[c] = p[c]; p[c] += v[c] * h; } }
      for (let g = 0; g < 7; g++) { if (q.tied) { p[0] = knot[0]; p[1] = knot[1]; p[2] = knot[2]; } for (let j = 0; j + 1 < NODES; j++) { const a = j * 3, b = a + 3, x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], l = Math.sqrt(x * x + y * y + z * z) || 1e-6; if (l < q.step && !q.tied) continue; const f = (l - q.step) / l, A = j === 0 && q.tied ? 0 : j === 0 ? 0.3 : 0.5, B = 1 - A; p[a] += x * f * A; p[a + 1] += y * f * A; p[a + 2] += z * f * A; p[b] -= x * f * B; p[b + 1] -= y * f * B; p[b + 2] -= z * f * B; } }
      for (let j = 0; j < NODES; j++) { const e = j * 3; if (p[e + 2] < 0.1) p[e + 2] = 0.1; if (p[e + 1] < S.up[1] + 0.05) { p[e + 1] = S.up[1] + 0.05; p[e] += (o[e] - p[e]) * 0.4; p[e + 2] += (o[e + 2] - p[e + 2]) * 0.4; } for (let c = e; c < e + 3; c++) v[c] = (p[c] - o[c]) / h; }
    }
  };
  let at = 0; const put = (x, y, z, nx, ny, nz, c) => { const o = at * 7; line[o] = x; line[o + 1] = y; line[o + 2] = z; line[o + 3] = nx; line[o + 4] = ny; line[o + 5] = nz; const e = o * 4 + 24; lineC[e] = c[0]; lineC[e + 1] = c[1]; lineC[e + 2] = c[2]; lineC[e + 3] = 255; at++; };
  const again = () => { const o = (at - 1) * 7; line.copyWithin(o + 7, o, o + 7); at++; };                 // the empty step from one band to the next
  const C3 = [0, 0, 0], T3 = [0, 0, 0];
  const band = (q, segs, wide, r0, r1, turns) => {
    const p = q.p, climb = q.step * (NODES - 1) / (turns * TAU), joined = at > 0; let ax = 1, ay = 0, az = 0.2; if (joined) again();
    for (let s = 0; s <= segs; s++) {
      const f = s / segs, u = f * (NODES - 1), j = Math.min(NODES - 2, Math.floor(u)), w = u - j, i0 = Math.max(0, j - 1) * 3, i1 = j * 3, i3 = Math.min(NODES - 1, j + 2) * 3;
      for (let c = 0; c < 3; c++) { const a = p[i0 + c], b = p[i1 + c], d = p[i1 + 3 + c], e = p[i3 + c], k1 = d - a, k2 = 2 * a - 5 * b + 4 * d - e, k3 = 3 * b - a - 3 * d + e; C3[c] = b + (k1 + (k2 + k3 * w) * w) * w / 2; T3[c] = k1 + (2 * k2 + 3 * k3 * w) * w; }
      const l = 1 / (Math.sqrt(T3[0] * T3[0] + T3[1] * T3[1] + T3[2] * T3[2]) || 1), tx = T3[0] * l, ty = T3[1] * l, tz = T3[2] * l, d = ax * tx + ay * ty + az * tz; ax -= tx * d; ay -= ty * d; az -= tz * d; const m = 1 / (Math.sqrt(ax * ax + ay * ay + az * az) || 1); ax *= m; ay *= m; az *= m;
      /* round the line in a curl that opens towards the end */
      const bx = ty * az - tz * ay, by = tz * ax - tx * az, bz = tx * ay - ty * ax, ph = f * turns * TAU + q.seed, co = Math.cos(ph), si = Math.sin(ph), R = lerp(r0, r1, smooth(0, 0.8, f)), x = ax * co + bx * si, y = ay * co + by * si, z = az * co + bz * si, dx = tx * climb + (bx * co - ax * si) * R, dy = ty * climb + (by * co - ay * si) * R, dz = tz * climb + (bz * co - az * si) * R;
      const wx = dy * z - dz * y, wy = dz * x - dx * z, wz = dx * y - dy * x, h = wide / 2 * Math.min(1, (1 - f) * 14) * q.on / (Math.sqrt(wx * wx + wy * wy + wz * wz) || 1), X = C3[0] + x * R, Y = C3[1] + y * R, Z = C3[2] + z * R;
      put(X + wx * h, Y + wy * h, Z + wz * h, x, y, z, q.c); if (joined && !s) again(); put(X - wx * h, Y - wy * h, Z - wz * h, x, y, z, q.c);
    }
  };

  /* a party popper: a cone of cardboard, turned on a lathe */
  const LATHE = [[0, 0, 0], [0, 0.05, 0], [0.09, 0.066, 0], [0.09, 0.07, 1], [0.21, 0.098, 1], [0.21, 0.098, 2], [0.31, 0.121, 2], [0.31, 0.121, 1], [0.47, 0.158, 1], [0.47, 0.166, 0], [0.54, 0.180, 0], [0.54, 0.150, 3], [0.36, 0.105, 3], [0.36, 0, 3]].map(([a, b, c]) => [a * 1.5, b * 1.5, c]), ROUND = 22, up3 = [0, 0, 0], sd = [0, 0, 0], fw = [0, 0, 0], here = [0, 0, 0];
  const cone = (q, t) => {
    const age = t - q.t, late = Math.max(0, age - 0.32), grow = (age < 0.1 ? 0.55 + 4.5 * age : 1) * (S.small && !film ? smooth(0.72, 0.46, age) : 1), kick = 0.42 * Math.exp(-age * 7) * (1 - Math.exp(-age * 70)), turn = q.spin * late, c = Math.cos(turn), s = Math.sin(turn); for (let a = 0; a < 3; a++) { fw[a] = q.d[a] * c + q.a[a] * s; up3[a] = q.a[a] * c - q.d[a] * s; sd[a] = q.b[a]; here[a] = q.at[a] - q.d[a] * (kick + late * 0.5) - (a === 1 ? 11 * late * late : 0) + (a === 2 ? late * 1.2 : 0); }
    for (let k = 0; k + 1 < LATHE.length; k++) { const A = LATHE[k], B = LATHE[k + 1]; if (A[0] === B[0] && Math.abs(A[1] - B[1]) < 0.01) continue; const dl = B[0] - A[0], dr = B[1] - A[1], n = 1 / Math.hypot(dl, dr), nl = -dr * n, nr = dl * n, col = A[2] === 0 ? GOLD : A[2] === 1 ? q.c : A[2] === 2 ? CREAM : DARK, joined = at > 0; if (joined) again(); for (let j = 0; j <= ROUND; j++) { const a = j / ROUND * TAU, x = Math.cos(a), y = Math.sin(a); for (const P of [A, B]) { const R = P[1] * grow, l = P[0] * grow; put(here[0] + fw[0] * l + (up3[0] * x + sd[0] * y) * R, here[1] + fw[1] * l + (up3[1] * x + sd[1] * y) * R, here[2] + fw[2] * l + (up3[2] * x + sd[2] * y) * R, fw[0] * nl + (up3[0] * x + sd[0] * y) * nr, fw[1] * nl + (up3[1] * x + sd[1] * y) * nr, fw[2] * nl + (up3[2] * x + sd[2] * y) * nr, col); if (joined && !j && P === A) again(); } } }
  };

  /* --- the balloons as bodies: each is fourteen balls that push */
  for (const b of fly) { b.p = [...b.home]; matrix(b.q, b.m); }
  const push = (b, x, y, z, fx, fy, fz) => { b.F[0] += fx; b.F[1] += fy; b.F[2] += fz; b.T[0] += y * fz - z * fy; b.T[1] += z * fx - x * fz; b.T[2] += x * fy - y * fx; };
  const float = (dt, t) => {
    const n = Math.max(2, Math.ceil(dt * 230)), h = dt / n, s = S.cap / 100, I = 0.17 * S.cap * S.cap, amb = calm() ? 0 : 1;
    for (let g = 0; g < n; g++) {
      for (const b of fly) { if (!b.live) continue; matrix(b.q, b.m); const m = b.m, B = b.kit.balls, full = 0.35 + 0.65 * smooth(0.1, 0.9, b.fill); for (let j = 0; j < B.length; j++) { const x = B[j][0] * s * b.flip, y = B[j][1] * s, o = j * 4; b.at[o] = m[0] * x + m[3] * y; b.at[o + 1] = m[1] * x + m[4] * y; b.at[o + 2] = m[2] * x + m[5] * y; b.at[o + 3] = B[j][2] * s * full; }
        const F = b.F, T = b.T, low = b.p[1] < b.lid - S.cap * 1.1, psi = amb * 0.24 * noise(t * 0.16 + b.i * 9.1, 3) + (b.home[0] - eye[0]) * -0.012, sp = Math.sin(psi), cp = Math.cos(psi);
        F[0] = 4.2 * (b.home[0] - b.p[0]) - 1.5 * b.v[0] + amb * 1.5 * noise(t * 0.42, b.i * 7.3); F[2] = 5 * (AIR - b.p[2]) - 1.8 * b.v[2] + amb * 1.4 * noise(t * 0.37 + 40, b.i * 5.7); F[1] = low ? 4 * (lerp(2.2, 4.6, smooth(0.1, 0.8, b.fill)) * (film ? 1.7 : 1) - b.v[1]) : 6.5 - 1.3 * b.v[1] - amb * 13 * Math.max(0, noise(t * 0.55 + 9, b.i * 3.1) - 0.12);
        if (blow > 0.6) { const w = Math.exp(-off(b.p[0], b.p[1], b.p[2]) * 0.62) * 0.75; F[0] += gust[0] * w; F[1] += gust[1] * w * 0.6; F[2] -= blow * w * 0.25; T[1] = gust[0] * w * 0.9; T[2] = -gust[0] * w * 0.12; } else T[1] = T[2] = 0;
        T[0] = I * (30 * -m[5] + 12 * (m[7] * cp) - 2.6 * b.w[0]); T[1] += I * (12 * (m[8] * sp - m[6] * cp) - 2.2 * b.w[1]); T[2] += I * (30 * m[3] - 12 * m[7] * sp - 2.6 * b.w[2]); }
      for (const b of fly) { if (!b.live) continue; const m = b.m, E = b.kit.rim; for (let e = 0; e < E.length; e += 2) { const X1 = E[e] * s * b.flip, Y1 = E[e + 1] * s, y = m[1] * X1 + m[4] * Y1, lid = b.p[1] + y - b.lid; if (lid <= 0) continue; const x = m[0] * X1 + m[3] * Y1, z = m[2] * X1 + m[5] * Y1, v = b.v[1] + b.w[2] * x - b.w[0] * z; push(b, x, y, z, -b.v[0] * 0.5, -Math.max(0, lid * 420 + v * 9), 0); if (v > 0.55 && t > b.hush) { b.hush = t + 0.3; b.wobV -= v * 0.9; bump(b, v); } }
        for (let o = 0; o < b.at.length; o += 4) { const z = b.at[o + 2], q = b.at[o + 3], wallward = 0.12 - (b.p[2] + z - q); if (wallward > 0) push(b, b.at[o], b.at[o + 1], z - q, 0, 0, wallward * 300); } }
      for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) { const a = fly[i], b = fly[j]; if (!a.live || !b.live) continue; const dx = b.p[0] - a.p[0], dy = b.p[1] - a.p[1], dz = b.p[2] - a.p[2]; if (dx * dx + dy * dy + dz * dz > S.cap * S.cap * 1.7) continue;
        for (let e = 0; e < a.at.length; e += 4) for (let o = 0; o < b.at.length; o += 4) { const x = dx + b.at[o] - a.at[e], y = dy + b.at[o + 1] - a.at[e + 1], z = dz + b.at[o + 2] - a.at[e + 2], q = b.at[o + 3] + a.at[e + 3], l = x * x + y * y + z * z; if (l > q * q) continue; const d = Math.sqrt(l) || 1e-4, nx = x / d, ny = y / d, nz = z / d, v = (b.v[0] - a.v[0]) * nx + (b.v[1] - a.v[1]) * ny + (b.v[2] - a.v[2]) * nz, f = Math.max(0, (q - d) * 150 - v * 3.2), ra = a.at[e + 3], rb = b.at[o + 3]; push(a, a.at[e] + nx * ra, a.at[e + 1] + ny * ra, a.at[e + 2] + nz * ra, -nx * f, -ny * f, -nz * f); push(b, b.at[o] - nx * rb, b.at[o + 1] - ny * rb, b.at[o + 2] - nz * rb, nx * f, ny * f, nz * f); if (v < -0.8 && t > a.hush) { a.hush = t + 0.3; a.wobV += v * 0.5; b.wobV += v * 0.5; bump(a, -v); } } }
      for (const b of fly) { if (!b.live) continue; for (let c = 0; c < 3; c++) { b.v[c] += b.F[c] * h; b.p[c] += b.v[c] * h; b.w[c] = clamp(b.w[c] + b.T[c] / I * h, -5, 5); } spin(b.q, b.w, h); b.wobV += (-260 * b.wob - 7 * b.wobV) * h; b.wob = clamp(b.wob + b.wobV * h * 0.35, -0.09, 0.09); }
    }
    for (const b of fly) if (b.live) matrix(b.q, b.m);
  };

  /* --- what happens */
  const pan = (x) => clamp(x / S.half, -0.9, 0.9), tick = () => sound.ctx?.currentTime || 0; let empty = false, typed = -9, poppers = [], cursor = '';
  const bump = (b, v) => { sound.tone({ f: 620 + b.i * 60, to: 980 + b.i * 80, type: 'triangle', a: 0.01, d: 0.05, g: Math.min(0.022, v * 0.012), pan: pan(b.p[0]), wet: 0.3 }); sound.noise({ d: 0.05, g: Math.min(0.03, v * 0.014), f: 3200, q: 2, pan: pan(b.p[0]) }); };
  const pop = (b, from) => {
    if (!b.live) return; b.live = false; b.due = stage.t + (film ? 0.5 : 2); const s = S.cap / 100, B = b.kit.balls, all = B.reduce((a, q) => a + q[2] * q[2], 0), n = Math.round((slow ? 420 : 1100) * smooth(0, 0.7, b.fill)), m = b.m, mine = Math.floor(b.i * N / 6);
    for (let i = 0; i < n; i++) { let c = r() * all, j = 0; while (j < B.length - 1 && (c -= B[j][2] * B[j][2]) > 0) j++; const a = r() * TAU, e = Math.sqrt(r()) * B[j][2], x = (B[j][0] + Math.cos(a) * e) * s * b.flip, y = (B[j][1] + Math.sin(a) * e) * s, z = (r() * 2 - 1) * B[j][2] * s * 0.8, X = b.p[0] + m[0] * x + m[3] * y + m[6] * z, Y = b.p[1] + m[1] * x + m[4] * y + m[7] * z, Z = b.p[2] + m[2] * x + m[5] * y + m[8] * z;
      const ex = X - lerp(b.p[0], from[0], 0.5), ey = Y - lerp(b.p[1], from[1], 0.5), ez = Z - b.p[2], l = 1 / (Math.hypot(ex, ey, ez) + 0.15), v = r.range(3, 13) * (0.5 + r()), foil = i < n * 0.16, big = i < n * 0.06 ? r.range(2.2, 3.8) : 1; drop(X, Y, Z, ex * l * v + (r() - 0.5) * 4, ey * l * v + (r() - 0.5) * 4 + 1.5, ez * l * v * 1.1 + (r() - 0.5) * 4, foil ? FOIL[b.i].map((q) => toSRGB(q) * 255) : r() < 0.08 ? CREAM : COLORS[clamp(mine + r.int(0, 5), 0, N - 1)], foil, big); }
    blasts.push({ x: b.p[0], y: b.p[1], z: b.p[2], t: 0, p: 16 }); for (const q of fly) if (q !== b && q.live) { const x = q.p[0] - b.p[0], y = q.p[1] - b.p[1], z = q.p[2] - b.p[2] + 0.2, d = x * x + y * y + z * z + 0.4, f = 4.6 / d; q.v[0] += x * f * 0.6; q.v[1] += y * f * 0.4 - 0.8 / d; q.v[2] += z * f * 0.6; q.w[1] += (r() - 0.5) * 7 / d; q.w[2] += -x * 1.6 / d; q.wobV += 1.4 / d; }
    ropes[b.i].tied = null; ropes[b.i].age = 0; const w = pan(b.p[0]); sound.noise({ d: 0.10, g: 0.9, type: 'lowpass', f: 9000, to: 500, pan: w, wet: 0.5 }); sound.tone({ f: 190, to: 46, a: 0.001, d: 0.16, g: 0.5, pan: w }); sound.noise({ d: 1.5, a: 0.12, g: 0.05, f: 5200, to: 2600, q: 0.6, pan: w, wet: 0.4 });
    if (fly.every((q) => !q.live)) { fly.forEach((q, i) => { q.due = stage.t + 1.7 + i * 0.42; }); empty = true; hint(S.small || stage.t - typed < 1.5 ? 'They always come back.' : 'They come back. Try typing the word.'); }
  };
  const refill = (b) => { b.live = true; b.fill = 0.03; b.wob = b.wobV = 0; const z = AIR + 1.5; b.p[0] = b.home[0] * 0.42 + (S.tall ? 0 : 0.6); b.p[2] = z; b.p[1] = eye0[1] + (-5 - eye0[1]) * (FAR - z) / FAR - S.cap * 0.66;
    if (S.small && S.tall && !film) { b.p[0] = (b.home[0] > 0.1 ? 1 : -1) * (S.half + S.cap * 0.5); b.p[1] = S.up[1] + S.cap * 0.95; }   // on a phone it comes in from the side, because the label stands at the bottom
    b.v[0] = 0; b.v[1] = 2.2; b.v[2] = -0.3; b.w[0] = (r() - 0.5) * 2; b.w[1] = (r() - 0.5) * 3; b.w[2] = (r() - 0.5) * 2; b.q[0] = 0; b.q[1] = (r() - 0.5) * 0.9; b.q[2] = (r() - 0.5) * 0.3; b.q[3] = 1; matrix(b.q, b.m); const q = ropes[b.i]; q.tied = b; q.on = 1; q.age = 0; hang(b); for (let j = 0; j < NODES; j++) for (let c = 0; c < 3; c++) { q.p[j * 3 + c] = knot[c] - (c === 1 ? j * q.step * 0.6 : 0); q.v[j * 3 + c] = 0; } sound.noise({ d: 1.7, a: 0.2, g: 0.05, f: 900, to: 3600, q: 1.4, pan: pan(b.p[0]) }); };
  const fanfare = () => { const t0 = tick() + 0.05; for (const [f, at, d, g] of [[392, 0, 0.10, 0.05], [523.3, 0.14, 0.10, 0.05], [659.3, 0.28, 0.10, 0.05], [784, 0.42, 0.75, 0.05], [659.3, 0.42, 0.75, 0.035], [523.3, 0.42, 0.75, 0.035], [261.6, 0.42, 0.75, 0.04]]) sound.tone({ f, type: 'sawtooth', lp: 1900, a: 0.015, d, g, when: t0 + at, wet: 0.4 }); };
  const popAll = () => { let j = 0; for (const b of fly) if (b.live) stage.after(j++ * 0.13, () => pop(b, b.p)); };
  const bang = (at) => {
    const top = at[1] > S.up[0] - 2.4, d = unit([clamp(-at[0] * 0.17, -0.8, 0.8), top ? -0.9 : 1, -0.22]), a = unit(cross(d, [0, 0, 1])), b = cross(d, a); poppers = poppers.filter((q) => stage.t - q.t < 1.4).slice(-3); poppers.push({ t: stage.t, at, d, a, b, c: COLORS[r.int(0, N - 1)], spin: (r() - 0.5) * 9 }); const M = [0, 1, 2].map((c) => at[c] + d[c] * 0.78);
    for (let i = 0; i < (slow ? 170 : 340); i++) { const e = Math.sqrt(r()) * 0.46, f = r() * TAU, v = r.range(9, 34), dir = [0, 1, 2].map((c) => d[c] + (a[c] * Math.cos(f) + b[c] * Math.sin(f)) * e); drop(M[0] + a[0] * e * 0.3, M[1] + a[1] * e * 0.3, M[2], dir[0] * v, dir[1] * v, dir[2] * v, r() < 0.08 ? CREAM : COLORS[r.int(0, N - 1)], r() < 0.14); }
    blasts.push({ x: M[0], y: M[1], z: M[2], t: 0, p: 7 }); const hueAt = r.int(0, N - 1), free = ropes.filter((q) => q.i >= 6).sort((p, q) => p.on - q.on || q.age - p.age).slice(0, 3); free.forEach((q, i) => { q.on = 1; q.age = 0; q.step = 0.21; q.c = COLORS[(hueAt + i * 11) % N]; q.seed = r() * 9; const e = (i - 1) * 0.30 + (r() - 0.5) * 0.2, g = r.range(17, 24); for (let j = 0; j < NODES; j++) for (let c = 0; c < 3; c++) { q.p[j * 3 + c] = M[c] + (r() - 0.5) * 0.05; q.v[j * 3 + c] = (d[c] + a[c] * e + b[c] * (r() - 0.5) * 0.3) * g * (1 - j / NODES * 0.92); } });
    for (const q of fly) if (q.live) { const x = q.p[0] - at[0], y = q.p[1] - at[1], l = Math.hypot(x, y) + 0.5, on = Math.max(0, (x * d[0] + y * d[1]) / l - 0.75) * 4; q.v[0] += d[0] * on * 5 / l; q.v[1] += d[1] * on * 5 / l; q.w[1] += (r() - 0.5) * on * 4; } sound.noise({ d: 0.07, g: 0.7, type: 'lowpass', f: 7000, to: 700, pan: pan(at[0]), wet: 0.5 }); sound.tone({ f: 320, to: 90, a: 0.001, d: 0.1, g: 0.35, pan: pan(at[0]) }); sound.noise({ d: 1.1, a: 0.06, g: 0.05, f: 6000, to: 3000, q: 0.7, pan: pan(at[0]), wet: 0.4 });
  };
  const over6 = () => { let hit = null, near = 1e9; for (const b of fly) { if (!b.live || b.fill < 0.3) continue; for (let o = 0; o < b.at.length; o += 4) { const x = b.p[0] + b.at[o], y = b.p[1] + b.at[o + 1], z = b.p[2] + b.at[o + 2]; if (off(x, y, z) < (b.at[o + 3] * 1.18 + 0.03) ** 2 && FAR - z < near) { near = FAR - z; hit = b; } } } return hit; };
  /* the names are doors, but somebody who is busy popping things does not want to leave: a quick click on a name is a click on the wall */
  let door = null, since = -9, fun = -9, touch = false; wall.addEventListener('pointerover', (e) => { const a = e.target.closest('a'); if (a !== door) { door = a; since = stage.t; } }); wall.addEventListener('pointerdown', (e) => { touch = e.pointerType === 'touch'; });
  wall.addEventListener('click', (e) => { if (e.target.closest('[data-pop]')) return popAll(); if (e.target.closest('[data-film]')) { rightCut(); reel.showModal(); stage.paused = true; reel.querySelector('video').play().catch(() => {}); return; } if (!e.detail || e.ctrlKey || e.metaKey || e.shiftKey || !e.target.closest('a')) return; if (stage.t - fun < 1.2 || (!touch && stage.t - since < 0.25)) { e.preventDefault(); fun = stage.t; bang(point(AIR + 1.3)); } });
  /* the trailer gets its place in the sentence as soon as the file exists; the party holds its breath while it runs */
  const premiere = (src, poster) => {
    const show = el('video', { controls: true, playsInline: true, preload: 'none', poster, src }), shut = el('button', { type: 'button', className: 'btn', textContent: 'Close', onclick: () => reel.close() });
    const screen = el('div', { className: 'screen' }, show); goIn(show, screen, innerHeight > innerWidth, ROOMS[0].id + '.html');
    reel = el('dialog', { className: 'reel' }, screen, shut); reel.setAttribute('aria-label', 'The trailer'); reel.addEventListener('keydown', (e) => e.stopPropagation()); reel.addEventListener('close', () => { show.pause(); stage.paused = false; }); reel.addEventListener('click', (e) => { if (e.target === reel) reel.close(); }); document.body.append(reel); if (!wall.querySelector('[data-film]')) { wall.innerHTML = wording(S.small, film, reel); arrange(stage.w, stage.h); }
  };
  /* the upright film for an upright window. Whoever turns the phone before opening it gets the other one */
  const rightCut = () => { const up = innerHeight > innerWidth, s = up ? '-tall' : ''; if (reel && (reel.classList.contains('tall') === up || reel.querySelector('video').played.length)) return; reel?.remove(); premiere(`../assets/trailer${s}.mp4`, `../assets/trailer${s}.jpg`); reel.classList.toggle('tall', up); };
  if (!film) fetch('../assets/trailer.mp4', { method: 'HEAD' }).then((a) => { if (a.ok) rightCut(); }).catch(() => {});
  addEventListener('keydown', (e) => { if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return; const b = fly.find((q) => q.live && q.fill > 0.3 && q.ch === e.key.toUpperCase()); if (b) { typed = stage.t; pop(b, b.p); } });
  addEventListener('pageshow', (e) => { if (e.persisted) { wall.innerHTML = wording(S.small, film, reel); arrange(stage.w, stage.h); } });

  /* --- left alone, the room keeps the party going */
  const PLAN = [[1.35, 3], [1.7, 1], [3.62, -1]], LOOP = 8.5;
  stage.auto = (t) => {
    if (calm()) return { x: stage.w * 0.5, y: stage.h * 0.62 }; const c = t % LOOP, turn = Math.floor(t / LOOP), to = (n) => { if (n < 0) return [stage.w * (S.tall ? 0.5 : 0.62), stage.h * (S.small && !film ? 0.68 : 0.82)]; const b = fly[(n + turn * 2) % 6], near = FAR / (FAR - b.p[2]); return [((eye[0] + (b.p[0] - eye[0]) * near) / S.half * 0.5 + 0.5) * stage.w, (0.5 - (eye[1] + (b.p[1] - eye[1]) * near) / 10) * stage.h]; };
    let i = PLAN.findIndex((q) => c < q[0]); const b = i < 0 ? [LOOP + PLAN[0][0], PLAN[0][1] + 2] : PLAN[i], a = i === 0 ? [PLAN[2][0] - LOOP, -1] : i < 0 ? PLAN[2] : PLAN[i - 1], A = to(a[1]), B = to(b[1]), f = smooth(a[0] + 0.12, Math.min(b[0] - 0.05, a[0] + 1.4), c), arc = Math.sin(f * Math.PI) * (b[1] < 0 ? 0.24 : -0.05) * stage.h; return { x: lerp(A[0], B[0], f), y: lerp(A[1], B[1], f) + arc, down: c > b[0] - 0.02 && c < b[0] + 0.05 || (i !== 0 && c > a[0] - 0.02 && c < a[0] + 0.05) };
  };

  /* --- what it is drawn from */
  const sheet = gl.createVertexArray(), live = {}; { gl.bindVertexArray(sheet); const v = [], ix = []; for (let a = 0; a < 4; a++) for (let b = 0; b < 3; b++) v.push(a / 1.5 - 1, b - 1); for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) { const q = a * 3 + b; ix.push(q, q + 3, q + 1, q + 1, q + 3, q + 4); } buffer(new Float32Array(v)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); buffer(new Uint16Array(ix), gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER);
    live.now = buffer(now, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 0); gl.vertexAttribDivisor(1, 1); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 28, 12); gl.vertexAttribDivisor(2, 1); live.hue = buffer(hue, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 0, 0); gl.vertexAttribDivisor(3, 1); live.cut = buffer(cut, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(4, 1); gl.bindVertexArray(null); }
  const strip = gl.createVertexArray(); { gl.bindVertexArray(strip); live.line = buffer(line, gl.DYNAMIC_DRAW); for (const [i, n, type, o] of [[0, 3, gl.FLOAT, 0], [1, 3, gl.FLOAT, 12], [2, 4, gl.UNSIGNED_BYTE, 24]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, type, i === 2, 28, o); } gl.bindVertexArray(null); }

  const uBall = new Float32Array(24), uHalf = new Float32Array(18), uTint = new Float32Array(FOIL.flat()), size = [1, 1, 1], heapColor = [0.50, 0.34, 0.38];
  const shape = (b, prog, side) => { const s = S.cap / 100; size[0] = s * (1 - b.wob * 0.5); size[1] = s * (1 + b.wob); size[2] = s * (1 - b.wob * 0.7); prog.set({ uTurn: b.m, uAt: b.p, uSize: size, uFill: b.fill, uSide: side, uFlip: b.flip }); gl.drawElements(gl.TRIANGLES, b.kit.ix.length, gl.UNSIGNED_SHORT, 0); };
  for (const q of ropes) if (q.i < 6) { q.c = FOIL[q.i].map((v) => toSRGB(v * 0.92 + 0.03) * 255); hang(fly[q.i]); for (let j = 0; j < NODES; j++) for (let c = 0; c < 3; c++) q.p[j * 3 + c] = knot[c] - (c === 1 ? j * q.step : 0); }
  hint(S.small ? 'Pop the balloons. Then tap the wall.' : 'Pop the balloons. The names are doors.');
  strew(slow ? 500 : film ? 3200 : 1300);
  await warm(); for (const j of ['paper', 'onFloor']) G[j].u.uShadow.unit = 14; const shadeTex = { tex: shadow };

  stage.run((dt, t) => {
    if (wall.style.visibility) { wall.style.visibility = ''; if (!CAP && !calm()) for (const n of [wall, air]) n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: 'ease-out' }); }
    if (!calm() && (P.inside || P.auto)) { eye[0] = damp(eye[0], P.nx * 0.75, 2.5, dt); eye[1] = damp(eye[1], eye0[1] + P.ny * 0.30, 2.5, dt); } else { eye[0] = damp(eye[0], 0, 2, dt); eye[1] = damp(eye[1], eye0[1], 2, dt); } camera(); aim();
    if (P.pressed) { const b = over6(); fun = t; b ? pop(b, point(b.p[2])) : bang(point(AIR + 1.3)); } if (!P.auto) { const c = over6() ? 'pointer' : 'default'; if (c !== cursor) stage.canvas.style.cursor = cursor = c; }
    for (const b of fly) { if (!b.live && t > b.due) refill(b); if (b.live && b.fill < 1) b.fill = Math.min(1, b.fill + dt / (film ? 1.3 : 2.1)); }
    if (empty && fly.every((b) => b.live && b.fill === 1 && b.p[1] > b.home[1] - 0.3)) { empty = false; fanfare(); }
    float(dt, t); for (const q of ropes) { if (q.i < 6) { q.step = S.cap * S.hang; if (!q.tied) q.on = Math.max(0, 1 - Math.max(0, q.age - 1.5)); } else if (q.on) q.on = clamp(1 - (q.age - 6) / 1.5, 0, 1); rope(q, dt, t); } flutter(dt, t);
    for (const b of fly) { const s = S.cap / 200; uBall[b.i * 4] = b.p[0]; uBall[b.i * 4 + 1] = b.p[1]; uBall[b.i * 4 + 2] = b.p[2]; uBall[b.i * 4 + 3] = b.live ? Math.min(1, b.fill * 1.5) : 0; uHalf[b.i * 3] = b.kit.wide * s * 0.98; uHalf[b.i * 3 + 1] = 100 * s * 0.98; uHalf[b.i * 3 + 2] = b.kit.deep * 2 * s * (0.3 + 0.7 * b.fill); }
    /* bands */
    at = 0; for (const q of ropes) { if (q.on <= 0) continue; if (q.i < 6) band(q, SEG, S.cap * 0.024, S.cap * 0.010, S.cap * 0.050, S.hang * 128); else band(q, 62, 0.075, 0.03, 0.09, 7); } for (const q of poppers) if (t - q.t < 1.5) cone(q, t);
    if (dirty) { dirty = false; gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); pass(gl, G.walls, { uPx: [air.width, air.height], uSpan: [S.half, 5], uUp: S.up, uEye: eye0 }); back.drawImage(air, 0, 0); }
    gl.bindBuffer(gl.ARRAY_BUFFER, live.now); gl.bufferSubData(gl.ARRAY_BUFFER, 0, now, 0, count * 7); if (fresh) { fresh = false; gl.bindBuffer(gl.ARRAY_BUFFER, live.hue); gl.bufferSubData(gl.ARRAY_BUFFER, 0, hue, 0, count * 4); gl.bindBuffer(gl.ARRAY_BUFFER, live.cut); gl.bufferSubData(gl.ARRAY_BUFFER, 0, cut, 0, count * 4); } gl.bindBuffer(gl.ARRAY_BUFFER, live.line); gl.bufferSubData(gl.ARRAY_BUFFER, 0, line, 0, at * 7);

    /* shadows on the wall */
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); const span = [S.half + 1.5, 5]; gl.bindFramebuffer(gl.FRAMEBUFFER, cast[0].fb); gl.viewport(0, 0, CW, CH); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); G.cast.use().set({ uSun: SUN, uCast: span });
    for (const b of fly) if (b.live) { gl.bindVertexArray(b.kit.vao); G.cast.set({ uCol: FOIL[b.i], uK: 1 }); shape(b, G.cast, 1); }
    pass(gl, G.blur, { uT: cast[0], uDir: [2.1, 0] }, cast[1]); pass(gl, G.blur, { uT: cast[1], uDir: [0, 2.1] }, cast[0]);
    /* shadows of the paper */
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFB); gl.viewport(0, 0, SW, SH); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.bindVertexArray(sheet); G.shade.use().set({ uVP: sunVP, uFloor: S.up[1] }); gl.drawElementsInstanced(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0, count);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, air.width, air.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(none); const X = [-S.half - 1, 0, 0], A = [S.half * 2 + 2, 0, 0];
    X[1] = S.up[1]; G.onWall.use().set({ uVP: VP, uT: cast[0], uCast: span, uO: X, uA: A, uB: [0, S.up[0] - S.up[1], 0] }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    G.onFloor.use().set({ uVP: VP, uSunVP: sunVP, uTexel: [1 / SW, 1 / SH], uShadow: shadeTex, uO: X, uA: A, uB: [0, 0, 6] }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    X[1] = S.up[0]; G.onLid.use().set({ uVP: VP, uBall, uHalf, uTint, uO: X, uA: A, uB: [0, 0, 9] }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    G.foil.use().set({ uVP: VP, uEye: eye, uUp: S.up, uBall, uHalf, uTint, uHeap: heapColor });
    for (const b of fly) if (b.live) { gl.bindVertexArray(b.kit.vao); G.foil.set({ uSelf: b.i }); shape(b, G.foil, 1); shape(b, G.foil, -1); }
    gl.bindVertexArray(sheet); G.paper.use().set({ uVP: VP, uEye: eye, uUp: S.up, uSunVP: sunVP, uTexel: [1 / SW, 1 / SH], uShadow: shadeTex, uLamp: LAMP, uHeap: heapColor }); gl.drawElementsInstanced(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0, count);
    gl.bindVertexArray(strip); G.band.use().set({ uVP: VP, uEye: eye, uUp: S.up, uHeap: heapColor }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, at);
  });
  if (!film && !calm() && seen().size === N) stage.after(1.2, popAll);
  window.__ready = true; window.__room = { S, fly, P, premiere, ropes, pop, popAll, bang, stage, get papers() { let a = 0, b = 0; for (let i = 0; i < count; i++) { if (life[i] === 1) a++; else if (life[i] === 2) b++; } return [a, b]; } };
});
