/*
 * FLOAT32ARRAY: a small neural network, all 122,080 numbers of it, run in front of you.
 * You draw on the desk. Four layers of cubes behind it are the network's own numbers, stood on steps: every cube is one
 * value of one Float32Array and is as tall as that value. At the top thirteen columns say how sure it is of each sign.
 */
import { world, THREE, glyphShape } from '../engine/three.js';
import { calm, params } from '../engine/stage.js';
import { room, start, el, reading } from '../engine/frame.js';
import { GLYPHS } from '../glyphs.js';
import { clamp, lerp, damp, smooth, spectrum, rng } from '../engine/math.js';

const NAMES = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'R', 'A', 'Y'], IN = 28;
/* how I write them. x to the right, y down; a point given twice is a corner */
const HAND = {
  0: [[[.62, .04], [.3, .06], [.1, .4], [.16, .82], [.46, 1], [.8, .84], [.92, .46], [.78, .12], [.54, .02]]],
  1: [[[.26, .25], [.56, 0], [.56, 0], [.55, 1]]],
  2: [[[.08, .26], [.3, .02], [.7, .04], [.86, .3], [.6, .62], [.08, .98], [.08, .98], [.94, .96]]],
  3: [[[.12, .1], [.5, 0], [.82, .2], [.62, .42], [.36, .46], [.36, .46], [.72, .54], [.9, .76], [.6, .98], [.08, .9]]],
  4: [[[.42, 0], [.06, .64], [.06, .64], [.96, .62]], [[.68, .3], [.66, 1]]],
  5: [[[.84, .02], [.24, .03], [.24, .03], [.16, .46], [.16, .46], [.5, .36], [.88, .6], [.7, .94], [.34, 1], [.06, .86]]],
  6: [[[.7, 0], [.3, .26], [.1, .66], [.3, .98], [.72, .94], [.84, .7], [.6, .5], [.26, .58], [.13, .76]]],
  7: [[[.06, .04], [.92, .03], [.92, .03], [.56, .5], [.36, 1]]],
  8: [[[.78, .14], [.48, 0], [.2, .18], [.42, .42], [.8, .68], [.66, .96], [.28, .96], [.14, .7], [.5, .46], [.8, .22], [.76, .12]]],
  9: [[[.82, .2], [.5, 0], [.14, .2], [.3, .48], [.68, .42], [.84, .16], [.84, .16], [.76, .6], [.62, 1]]],
  R: [[[.14, .02], [.12, 1]], [[.12, .06], [.6, 0], [.86, .24], [.6, .48], [.4, .5], [.4, .5], [.92, 1]]],
  A: [[[.04, 1], [.5, 0], [.5, 0], [.94, 1]], [[.2, .64], [.8, .62]]],
  Y: [[[.06, 0], [.48, .5]], [[.94, 0], [.48, .5], [.34, 1]]],
};
/* tools/float32array-test.mjs: 10,920 drawings in seven handwritings that the training never saw */
const WRONG = 'Wrong about once in 100 tests';
const SAY = { R: 'an R', A: 'an A', Y: 'a Y', 8: 'an 8' };

/* ---------------------------------------------------------------- the network */
class Net {
  constructor(json, bytes) {
    this.w = {}; let at = 0;
    for (const [k, dims] of Object.entries(json.shape)) { const n = dims.reduce((a, b) => a * b), f = (this.w[k] = new Float32Array(n)); for (let i = 0; i < n; i++) f[i] = bytes[at + i] * json.scales[k]; at += n; }
    this.count = at; this.x = new Float32Array(784); this.a1 = new Float32Array(2352); this.a2 = new Float32Array(1176); this.a3 = new Float32Array(96); this.out = new Float32Array(14);
  }
  run() {
    const { x, a1, a2, a3, out } = this, { w1, b1, w2, b2, w3, b3, w4, b4 } = this.w;
    /* twelve small filters slide over the drawing, two pixels at a time */
    for (let y = 0; y < 14; y++) for (let q = 0; q < 14; q++) { const o = (y * 14 + q) * 12; for (let c = 0; c < 12; c++) a1[o + c] = b1[c]; for (let v = 0; v < 5; v++) { const Y = y * 2 + v - 2; if (Y < 0 || Y > 27) continue; for (let u = 0; u < 5; u++) { const X = q * 2 + u - 2; if (X < 0 || X > 27) continue; const p = x[Y * 28 + X]; if (p === 0) continue; const k = (v * 5 + u) * 12; for (let c = 0; c < 12; c++) a1[o + c] += p * w1[k + c]; } } for (let c = 0; c < 12; c++) if (a1[o + c] < 0) a1[o + c] = 0; }
    /* twenty-four filters over those twelve pictures */
    for (let y = 0; y < 7; y++) for (let q = 0; q < 7; q++) { const o = (y * 7 + q) * 24; for (let c = 0; c < 24; c++) a2[o + c] = b2[c]; for (let v = 0; v < 5; v++) { const Y = y * 2 + v - 2; if (Y < 0 || Y > 13) continue; for (let u = 0; u < 5; u++) { const X = q * 2 + u - 2; if (X < 0 || X > 13) continue; const s = (Y * 14 + X) * 12; for (let i = 0; i < 12; i++) { const p = a1[s + i]; if (p === 0) continue; const k = ((v * 5 + u) * 12 + i) * 24; for (let c = 0; c < 24; c++) a2[o + c] += p * w2[k + c]; } } } for (let c = 0; c < 24; c++) if (a2[o + c] < 0) a2[o + c] = 0; }
    /* ninety-six cells, each of them looking at all of those */
    for (let c = 0; c < 96; c++) a3[c] = b3[c];
    for (let i = 0; i < 1176; i++) {
      const p = a2[i]; if (p === 0) continue;
      for (let c = 0; c < 96; c++) a3[c] += p * w3[i * 96 + c];
    }
    for (let c = 0; c < 96; c++) if (a3[c] < 0) a3[c] = 0;
    let top = -1e9; for (let c = 0; c < 14; c++) { let s = b4[c]; for (let i = 0; i < 96; i++) s += a3[i] * w4[i * 16 + c]; out[c] = s; if (s > top) top = s; } let sum = 0; for (let c = 0; c < 14; c++) sum += out[c] = Math.exp(out[c] - top); for (let c = 0; c < 14; c++) out[c] /= sum;
  }
}
/* centre the drawing, make its longer side 20 pixels, and ink it with a round pen: exactly what the network saw while it learned */
function see(strokes, x) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const s of strokes) for (let i = 0; i < s.length; i += 2) { x0 = Math.min(x0, s[i]); x1 = Math.max(x1, s[i]); y0 = Math.min(y0, s[i + 1]); y1 = Math.max(y1, s[i + 1]); }
  x.fill(0); if (x1 < x0) return false; const k = 20 / Math.max(x1 - x0, y1 - y0, .12), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, m = 1.8;
  for (const s of strokes) for (let i = 0, n = Math.max(2, s.length - 2); i < n; i += 2) {
    const ax = (s[i] - cx) * k + 14, ay = (s[i + 1] - cy) * k + 14, j = i + 2 < s.length ? i + 2 : i, bx = (s[j] - cx) * k + 14, by = (s[j + 1] - cy) * k + 14, dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1e-9;
    const u0 = Math.max(0, Math.floor(Math.min(ax, bx) - m)), u1 = Math.min(27, Math.ceil(Math.max(ax, bx) + m)), v0 = Math.max(0, Math.floor(Math.min(ay, by) - m)), v1 = Math.min(27, Math.ceil(Math.max(ay, by) + m));
    for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) { const px = u + .5 - ax, py = v + .5 - ay, t = clamp((px * dx + py * dy) / L), d = m - Math.hypot(px - dx * t, py - dy * t), q = v * 28 + u; if (d > x[q]) x[q] = d > 1 ? 1 : d; }
  }
  return true;
}
/* a pen line through control points */
function pen(P) {
  const o = []; for (let i = 0; i < P.length - 1; i++) { const b = P[i], c = P[i + 1], a = P[i - 1] || b, d = P[i + 2] || c, n = Math.max(1, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) * 26)); for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t, h = [-.5 * t3 + t2 - .5 * t, 1.5 * t3 - 2.5 * t2 + 1, -1.5 * t3 + 2 * t2 + .5 * t, .5 * t3 - .5 * t2]; o.push([a[0] * h[0] + b[0] * h[1] + c[0] * h[2] + d[0] * h[3], a[1] * h[0] + b[1] * h[1] + c[1] * h[2] + d[1] * h[3]]); } }
  o.push(P[P.length - 1]); return o;
}

/* ---------------------------------------------------------------- light. One picture of depth from the sun for the shadows, one picture of heights from above for the shade in corners */
const LIGHT = `
uniform sampler2D uH, uSdep; uniform highp sampler2DShadow uSmap; uniform vec4 uBox; uniform vec3 uL, uBg, uEye; uniform float uTex; uniform mat4 uSun; uniform vec2 uSpan;
float high(vec2 p, float l){ return textureLod(uH, (p - uBox.xy) * uBox.zw, l).r; }
vec2 disk(int i, float n, float a){ float r = sqrt((float(i) + .5) / n), t = float(i) * 2.39996 + a; return vec2(cos(t), sin(t)) * r; }
/* soft where the thing that throws the shadow is far away, sharp where it touches */
float shadow(vec3 p){
  vec3 q = (uSun * vec4(p, 1.)).xyz * .5 + .5; q.z -= .0006; float a = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), b = 0., c = 0., s = 0.;
  for (int i = 0; i < 10; i++) { float d = textureLod(uSdep, q.xy + disk(i, 10., a) * .34 / uSpan.x, 0.).r; if (d < q.z) { b += d; c++; } } if (c < .5) return 1.;
  float w = clamp((q.z - b / c) * uSpan.y * .105, .014, .5) / uSpan.x; for (int i = 0; i < 24; i++) s += textureLod(uSmap, vec3(q.xy + disk(i, 24., a) * w, q.z), 0.); return s / 24.;
}
float open(vec3 p, vec3 n){ float a = 1., r = .05; for (int i = 0; i < 5; i++) { float h = high(p.xz + n.xz * r * .7, max(log2(r * .8 * uTex), 0.)); a *= 1. - .34 * clamp((h - p.y) / r, 0., 1.); r *= 2.4; } return a; }
vec3 lit(vec3 p, vec3 n, vec3 alb, float gloss){
  float sh = dot(n, uL) > .02 ? shadow(p + n * .02) : 0., ao = open(p + n * .02 + vec3(0., .004, 0.), n); vec3 V = normalize(uEye - p), h = normalize(V + uL);
  /* walls get darker towards the ground they stand on */
  if (n.y < .5) { float up = p.y - high(p.xz + n.xz * .3, 3.); ao *= .66 + .34 * smoothstep(-.1, .6, up); }
  vec3 key = vec3(1.06, 1., .92) * max(dot(n, uL), 0.) / uL.y * .60, amb = vec3(.80, .95, 1.24) * .42 * (.80 + .20 * n.y) * mix(vec3(ao * ao, ao, sqrt(ao)), vec3(ao), .35);
  vec3 c = uBg * alb * (key * sh + amb + .05 * max(-n.y, 0.)); c += vec3(1., .98, .95) * gloss * sh * pow(max(dot(n, h), 0.), 48.); float f = pow(1. - max(dot(n, V), 0.), 5.); return mix(c, uBg, f * .35 * gloss * ao);
}
vec3 enc(vec3 c){ return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
float grain(vec2 p){ return (fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))) - .5) / 255.; }`;
const HEAD = 'precision highp float; precision highp sampler2D;\n';

const BOX_V = HEAD + `
in vec3 position, normal; in vec4 aPos, aVal; in vec4 aTint; uniform int uPick; uniform mat4 viewProj, uSun; uniform vec4 uBox; uniform float uTop; out vec3 vP, vN, vQ, vS; out vec4 vC; out float vA;
void main(){ vec3 s = vec3(aPos.w, max(aVal.x, .001), aVal.z), p = position * s; p.y += s.y * .5; vP = p + aPos.xyz; vN = normal; vQ = position * s; vS = s * .5; vC = aTint; vA = aVal.y; if (gl_InstanceID == uPick) { vC = vec4(1.02, .22, .12, 1.); vA = max(vA, .8); }
  gl_Position = uTop > 1.5 ? uSun * vec4(vP, 1.) : uTop > .5 ? vec4((vP.xz - uBox.xy) * uBox.zw * 2. - 1., 1. - vP.y * .1, 1.) : viewProj * vec4(vP, 1.); }`;
const HIGH_F = HEAD + `in vec3 vP; uniform float uTop; out vec4 o; void main(){ o = vec4(uTop > 1.5 ? gl_FragCoord.z : vP.y); }`;
const BOX_F = HEAD + LIGHT + `
in vec3 vP, vN, vQ, vS; in vec4 vC; in float vA; out vec4 o; uniform float uParty, uTime;
vec3 hue(float x){ x = fract(x); vec3 c = .5 + .5 * cos(6.2832 * (x + vec3(0., .33, .67))); return c * c; }
void main(){
  vec3 n = vN, e = vS - abs(vQ), w = fwidth(vQ) + 1e-5; float b = min(.028, min(vS.x, vS.z) * .22);
  /* softened edges */
  vec3 k = smoothstep(b, 0., e) * (1. - abs(vN)) * sign(vQ); k.y *= step(0., vQ.y); n = normalize(n + k * .75);
  float a = clamp(vA, 0., 1.); vec3 on = mix(vec3(.50, .66, 1.02), vec3(.055, .16, .98), smoothstep(.05, .45, a)); on = mix(on, vec3(.035, .055, .66), smoothstep(.6, 1., a)); on = mix(on, vC.rgb, vC.a); if (uParty > .0) on = mix(on, hue(vP.x * .055 - uTime * .35), uParty * .9);
  vec3 alb = mix(vec3(1.085, 1.075, 1.06), on, smoothstep(.0, .22, a)); vec3 c = lit(vP, n, alb, .16); c += on * on * a * .16; o = vec4(enc(c) + grain(gl_FragCoord.xy), 1.);
}`;
const MESH_V = HEAD + `in vec3 position, normal; in vec2 uv; uniform mat4 modelMatrix, viewProj, uSun; uniform vec4 uBox; uniform float uTop; out vec3 vP, vN; out vec2 vU; void main(){ vP = (modelMatrix * vec4(position, 1.)).xyz; vN = normalize(mat3(modelMatrix) * normal); vU = uv; gl_Position = uTop > 1.5 ? uSun * vec4(vP, 1.) : uTop > .5 ? vec4((vP.xz - uBox.xy) * uBox.zw * 2. - 1., 1. - vP.y * .1, 1.) : viewProj * vec4(vP, 1.); }`;
const FLOOR_F = HEAD + LIGHT + `in vec3 vP; out vec4 o; void main(){ vec3 c = lit(vP, vec3(0., 1., 0.), vec3(1.), 0.); o = vec4(enc(mix(c, uBg, smoothstep(13., 24., length(vP.xz)))) + grain(gl_FragCoord.xy), 1.); }`;
const LETTER_F = HEAD + LIGHT + `in vec3 vP, vN; out vec4 o; uniform vec3 uInk; void main(){ vec3 c = lit(vP, normalize(vN), uInk, .22); o = vec4(enc(c + uInk * uInk * .06), 1.); }`;
/* the desk you draw on */
const DESK_F = HEAD + LIGHT + `in vec3 vP, vN; in vec2 vU; out vec4 o; uniform sampler2D uInk; uniform float uFade, uHot; uniform vec3 uNib;
void main(){
  vec3 N = normalize(vN), alb = vec3(1.085, 1.075, 1.06); float gloss = .12;
  if (vU.x > -.5) { vec2 u = (vU - .5) * 1.075 + .5, d = abs(u - .5) - .5; float rim = max(d.x, d.y), w = fwidth(u.x); float in1 = smoothstep(w, -w, rim); alb = mix(alb, vec3(1.12, 1.115, 1.10), in1);
    vec2 g = abs(fract(u * 28. + .5) - .5) / fwidth(u * 28.); float thin = 1. - min(min(g.x, g.y), 1.); vec2 G = abs(fract(u * 4. + .5) - .5) / fwidth(u * 4.); float bold = 1. - min(min(G.x, G.y), 1.); alb = mix(alb, vec3(.60, .74, .96), in1 * max(thin * .30, bold * .55)); alb = mix(alb, vec3(.62, .70, .84), smoothstep(.012, .0, abs(rim)) * .55);
    float ink = in1 * texture(uInk, u).a * uFade; alb = mix(alb, vec3(.010, .040, .60), ink); gloss += ink * .5; alb = mix(alb, vec3(1.0, .33, .22), in1 * smoothstep(.034, .026, length(u - uNib.xy)) * uNib.z); }
  o = vec4(enc(lit(vP, N, alb, gloss)) + grain(gl_FragCoord.xy), 1.); }`;
/* the strongest of the connections, as threads */
const THREAD_V = HEAD + `in vec2 position; in vec3 aA, aB; in vec4 aS; uniform mat4 viewProj; uniform vec2 uRes; uniform float uWave, uShow; out float vE, vI, vT; out vec3 vC;
vec3 at(float t){ vec3 m = mix(aA, aB, .5); m.y = max(aA.y, aB.y) + aS.x; return mix(mix(aA, m, t), mix(m, aB, t), t); }
void main(){ float t = position.x; vec4 p = viewProj * vec4(at(t), 1.), q = viewProj * vec4(at(t + .01), 1.); vec2 d = normalize((q.xy / q.w - p.xy / p.w) * uRes + 1e-6); float beat = exp(-pow((uWave - aS.z - t) * 5., 2.)); vE = position.y; vI = aS.y * uShow * (smoothstep(-.1, .25, uWave - aS.z - t) * mix(.34, .6, aS.w) + beat * .95); vT = beat; vC = aS.w > .5 ? vec3(1., .20, .10) : vec3(.05, .16, .95);
  p.xy += vec2(-d.y, d.x) * position.y * (.9 + .8 * aS.y + beat * 1.7) / uRes * 2. * p.w * max(min(uRes.x, uRes.y) / 900., 1.); gl_Position = p; }`;
const THREAD_F = HEAD + `in float vE, vI, vT; in vec3 vC; out vec4 o; void main(){ float a = smoothstep(1., .25, abs(vE)) * vI; o = vec4(vC, clamp(a, 0., 1.)); }`;

start(async () => {
  const { ui, sound, hint } = room(), clean = params.has('clean'); window.__ready = false;
  const [json, buf] = await Promise.all([fetch('../assets/float32array/net.json').then((r) => r.json()), fetch('../assets/float32array/net.bin').then((r) => r.arrayBuffer())]), net = new Net(json, new Int8Array(buf));
  const { stage, renderer, scene, camera } = world({ fov: 34, near: .5, far: 120, tone: THREE.NoToneMapping, antialias: true, budget: 4 }), P = stage.pointer, cv = stage.canvas;
  cv.tabIndex = 0; cv.setAttribute('aria-label', 'A desk to draw a number on, with the layers of a neural network standing behind it on steps'); const CLEAR = new THREE.Color().setHex(0xdfe7f1, THREE.LinearSRGBColorSpace); renderer.setClearColor(CLEAR, 1); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.autoClear = true;
  const bg = [0xdf, 0xe7, 0xf1].map((v) => Math.pow(v / 255, 2.2)), L = new THREE.Vector3(-.50, .74, .50).normalize();

  /* ---------------------------------------------------------------- where everything stands */
  const WIDE = { desk: { w: 4.15, z: 7.55, y: .12, tilt: .52 }, a0: { y: 1.30, z: 2.95, cell: .100, cols: 1, side: 28, n: 1, gap: 0, amp: .34 }, a1: { y: 1.72, z: -.95, cell: .126, cols: 6, side: 14, n: 12, gap: .34, amp: .58 }, a2: { y: 2.25, z: -4.95, cell: .184, cols: 12, side: 7, n: 24, gap: .28, amp: .88 }, a3: { y: 2.85, z: -8.0, cell: .58, cols: 32, side: 1, n: 96, gap: 0, amp: 1.15 }, out: { y: 3.5, z: -9.95, step: 1.42, size: 1.04, rows: [13], amp: 1.7, letter: 1.05 }, cam: { fov: 33, pitch: 24, dist: 28.6, ty: 1.9, tz: -.3, up: -2, off: .098 } };
  const TALL = { desk: { w: 7.0, z: 9.3, y: .12, tilt: .62 }, a0: { y: 2.7, z: 2.75, cell: .118, cols: 1, side: 28, n: 1, gap: 0, amp: .4 }, a1: { y: 3.15, z: -1.26, cell: .128, cols: 6, side: 14, n: 12, gap: .28, amp: .6 }, a2: { y: 3.7, z: -5.92, cell: .172, cols: 8, side: 7, n: 24, gap: .26, amp: .9 }, a3: { y: 4.3, z: -9.7, cell: .52, cols: 24, side: 1, n: 96, gap: 0, amp: 1.2 }, out: { y: 5.0, z: -14.3, step: 1.72, size: 1.24, rows: [7, 6], amp: 1.5, back: .72, letter: 1.32 }, cam: { fov: 40, pitch: 28, dist: 48, ty: 1.9, tz: -2.6, up: -67, off: 0 } };
  let S = WIDE, dirty = 3; const COUNT = [784, 2352, 1176, 96, 13], FROM = [8, 8 + 784, 8 + 784 + 2352, 8 + 784 + 2352 + 1176, 8 + 784 + 2352 + 1176 + 96], ALL = FROM[4] + 13;
  const aPos = new Float32Array(ALL * 4), aVal = new Float32Array(ALL * 4), aTint = new Float32Array(ALL * 4), topOf = (i, out) => { out[0] = aPos[i * 4]; out[1] = aPos[i * 4 + 1] + aVal[i * 4]; out[2] = aPos[i * 4 + 2]; };
  const box = new THREE.BoxGeometry(1, 1, 1), geo = new THREE.InstancedBufferGeometry(); geo.index = box.index; geo.setAttribute('position', box.attributes.position); geo.setAttribute('normal', box.attributes.normal);
  const bPos = new THREE.InstancedBufferAttribute(aPos, 4), bVal = new THREE.InstancedBufferAttribute(aVal, 4), bTint = new THREE.InstancedBufferAttribute(aTint, 4); bVal.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aPos', bPos); geo.setAttribute('aVal', bVal); geo.setAttribute('aTint', bTint); geo.instanceCount = ALL; geo.boundingSphere = new THREE.Sphere();
  const SR = 2048, smap = new THREE.WebGLRenderTarget(SR, SR, { format: THREE.RedFormat, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthTexture: new THREE.DepthTexture(SR, SR, THREE.UnsignedIntType) }); Object.assign(smap.depthTexture, { compareFunction: THREE.LessEqualCompare, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const HR = 1024, hmap = new THREE.WebGLRenderTarget(HR, HR, { format: THREE.RedFormat, type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: true });
  const sun = new THREE.OrthographicCamera(-10, 10, 10, -10, 1, 60), U = { uSmap: { value: smap.depthTexture }, uSdep: { value: smap.texture }, uSun: { value: new THREE.Matrix4() }, uSpan: { value: new THREE.Vector2(20, 60) }, uH: { value: hmap.texture }, uBox: { value: new THREE.Vector4() }, uL: { value: L }, uBg: { value: new THREE.Vector3(...bg) }, uEye: { value: camera.position }, uTex: { value: 90 }, viewProj: { value: new THREE.Matrix4() }, uTop: { value: 0 }, uPick: { value: -1 }, uTime: { value: 0 }, uParty: { value: 0 }, uRes: { value: new THREE.Vector2() } }, TOP = { uTop: { value: 1 } };
  const mat = (v, f, extra = {}, opt = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: v, fragmentShader: f, uniforms: { ...U, ...extra }, ...opt }), high = mat(MESH_V, HIGH_F, TOP, { side: THREE.DoubleSide }), highBox = mat(BOX_V, HIGH_F, TOP, { side: THREE.DoubleSide });
  const above = new THREE.Scene(), add = (g, m, h) => { const a = new THREE.Mesh(g, m); a.frustumCulled = false; scene.add(a); if (h) { const b = new THREE.Mesh(g, h); b.frustumCulled = false; b.matrixAutoUpdate = false; b.matrix = a.matrix; b.matrixWorldAutoUpdate = false; b.matrixWorld = a.matrixWorld; above.add(b); } return a; };
  const floor = add(new THREE.PlaneGeometry(160, 160).rotateX(-Math.PI / 2), mat(MESH_V, FLOOR_F)); add(geo, mat(BOX_V, BOX_F), highBox); floor.renderOrder = -1;

  /* the desk: a wedge with a sheet on it */
  const paper = document.createElement('canvas'); paper.width = paper.height = 768; const ink = paper.getContext('2d'), inkTex = new THREE.CanvasTexture(paper); inkTex.colorSpace = THREE.NoColorSpace; inkTex.generateMipmaps = false; inkTex.minFilter = THREE.LinearFilter; inkTex.premultiplyAlpha = false;
  const nib = new THREE.Vector3(0, 0, 0), deskU = { uInk: { value: inkTex }, uFade: { value: 1 }, uHot: { value: 0 }, uNib: { value: nib } }, deskGeo = new THREE.BufferGeometry(), desk = add(deskGeo, mat(MESH_V, DESK_F, deskU), high), plane = { o: new THREE.Vector3(), n: new THREE.Vector3(), up: new THREE.Vector3(), w: 1 };
  const buildDesk = ({ w, z, y, tilt }) => { const c = Math.cos(tilt), s = Math.sin(tilt), h = w / 2, f = z + h * c, b = z - h * c, t0 = y, t1 = y + w * s, v = [[-h, t0, f], [h, t0, f], [h, t1, b], [-h, t1, b], [-h, 0, f], [h, 0, f], [h, 0, b], [-h, 0, b]], pos = [], nor = [], uv = [], quad = (q, n, us) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...v[q[i]]); nor.push(...n); uv.push(...(us ? us[i] : [-1, -1])); } }; quad([0, 1, 2, 3], [0, c, s], [[0, 0], [1, 0], [1, 1], [0, 1]]); quad([4, 5, 1, 0], [0, 0, 1]); quad([5, 6, 2, 1], [1, 0, 0]); quad([7, 4, 0, 3], [-1, 0, 0]); quad([6, 7, 3, 2], [0, 0, -1]); for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2]]) deskGeo.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); plane.o.set(0, (t0 + t1) / 2, z); plane.n.set(0, c, s); plane.up.set(0, s, -c); plane.w = w / 1.075; };

  /* the letters on the columns */
  const letters = NAMES.map((ch) => { const g = new THREE.ExtrudeGeometry(glyphShape(GLYPHS[ch].d), { depth: 26, bevelEnabled: true, bevelThickness: 2.5, bevelSize: 2.5, bevelOffset: -2.5, bevelSegments: 2, curveSegments: 14 }); g.computeBoundingBox(); const q = g.boundingBox; g.translate(-(q.min.x + q.max.x) / 2, -q.min.y, -13); g.scale(.01, .01, .01); const u = { uInk: { value: new THREE.Vector3() } }; return { mesh: add(g, mat(MESH_V, LETTER_F, u), high), ink: u.uInk.value, up: 0, w: (q.max.x - q.min.x) / 100 }; });

  const foot = new Float32Array(13); const layoutAll = () => {
    const step = (i, x, z0, z1, y) => { aPos.set([0, 0, (z0 + z1) / 2, x], i * 4); aVal.set([y, 0, z1 - z0, 0], i * 4); }, field = (k, g) => { const side = g.side * g.cell, p = side + g.gap, rows = Math.ceil(g.n / g.cols), W = g.cols * p - g.gap, D = rows * p - g.gap, s = g.cell * (g.side > 1 ? .86 : .78); for (let m = 0; m < g.n; m++) for (let y = 0; y < g.side; y++) for (let x = 0; x < g.side; x++) { const i = FROM[k] + (g.side > 1 ? (y * g.side + x) * g.n + m : m); aPos.set([-W / 2 + (m % g.cols) * p + (x + .5) * g.cell, g.y, g.z - D / 2 + Math.floor(m / g.cols) * p + (y + .5) * g.cell, s], i * 4); aVal[i * 4 + 2] = s; } return [W, g.z - D / 2, g.z + D / 2, g.y]; };
    const F = [field(0, S.a0), field(1, S.a1), field(2, S.a2), field(3, S.a3)], o = S.out; let i = 0, wide = 0; o.rows.forEach((n, r) => { for (let c = 0; c < n; c++, i++) { const q = FROM[4] + i; aPos.set([(c - (n - 1) / 2) * o.step, o.y, o.z + r * o.step * 1.25, o.size], q * 4); aVal[q * 4 + 2] = o.size; foot[i] = .34 + (o.rows.length - 1 - r) * .95; } wide = Math.max(wide, n * o.step); });
    const m = .34, back = o.z - o.size / 2 - m, zs = [F[0][2] + m, F[1][2] + m, F[2][2] + m, F[3][2] + m, o.z + (o.rows.length - 1) * o.step * 1.25 + o.size / 2 + m], ws = [F[0][0], F[1][0], F[2][0], F[3][0], wide].map((w) => w + m * 2); for (let k = 1; k < 5; k++) ws[k] = Math.max(ws[k], ws[k - 1] + .5); [S.a0.y, S.a1.y, S.a2.y, S.a3.y, o.y].forEach((y, k) => step(k, ws[k], back - (4 - k) * .0, zs[k], y)); for (let k = 5; k < 8; k++) step(k, .001, back, back + .001, .001);
    buildDesk(S.desk); const z1 = S.desk.z + S.desk.w, z0 = back - 3.2, x1 = Math.max(ws[4] / 2, 5) + 3.4, span = Math.max(z1 - z0, x1 * 2); U.uBox.value.set(-span / 2, z0, 1 / span, 1 / span); U.uTex.value = HR / span; bPos.needsUpdate = true;
    /* the sun looks at just enough */
    { const cz = (z0 + z1) / 2, m = new THREE.Vector3(); sun.position.set(0, 1, cz).addScaledVector(L, 30); sun.up.set(0, 0, -1); sun.lookAt(0, 1, cz); sun.updateMatrixWorld(); let a = 0, b = 0; for (const x of [-x1 + 2.6, x1 - 2.6]) for (const y of [0, 5.5]) for (const z of [z1 - 1, z0 + 2.4]) { m.set(x, y, z).applyMatrix4(sun.matrixWorldInverse); a = Math.max(a, Math.abs(m.x)); b = Math.max(b, Math.abs(m.y)); } const r = Math.max(a, b); Object.assign(sun, { left: -r, right: r, top: r, bottom: -r, near: 8, far: 52 }); sun.updateProjectionMatrix(); U.uSun.value.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse); U.uSpan.value.set(r * 2, 44); }
    letters.forEach((l) => l.mesh.scale.setScalar(S.out.letter));
  };
  /* on an upright screen the sculpture takes the room between the line at the top and the title, whatever that is */
  const view = { k: 1, x: 0, y: 0 }, fit = () => {
    const w = stage.w, h = stage.h, c = S.cam, lab = clean || S !== TALL ? null : document.querySelector('.label')?.getBoundingClientRect();
    if (!lab?.height) { /* on a phone held sideways a little smaller, so that the letters at the back stay below the menu */ const x1 = clean ? 0 : -c.off * w - (h < 520 ? 58 : 0), y1 = -c.up * h / (S === TALL ? 844 : 900), k = clean || S === TALL || h > 480 ? 1 : Math.min(1, (h - 57) / (h * .878)), foot = h - 13; view.k = k; view.x = (k - 1) * w / 2 + x1; view.y = k * (foot + y1) - foot; return; }
    const top = w > 720 ? 190 : 110, low = lab.top - 14, s = Math.max(.3, Math.min((low - top) / 533, (w - 20) / 345)); view.k = s * 844 / h; view.x = (view.k - 1) * w / 2; view.y = h * view.k / 2 - (top + low - 25 * s) / 2;
  };
  stage.onResize((w, h) => { const tall = h > w * 1.05, s = tall ? TALL : WIDE; U.uRes.value.set(cv.width, cv.height); if (s !== S || !S.done) { S = s; layoutAll(); S.done = true; WIDE.done = S === WIDE; TALL.done = S === TALL; } camera.fov = S.cam.fov * (tall ? 1 : Math.max(1, 1.5 / (w / h) * .98)); camera.updateProjectionMatrix(); dirty = 3; fit(); });

  /* ---------------------------------------------------------------- threads */
  const NT = 220, SEG = 22, tGeo = new THREE.InstancedBufferGeometry(), strip = [], order = []; for (let i = 0; i <= SEG; i++) strip.push(i / SEG, -1, i / SEG, 1); for (let i = 0; i < SEG; i++) { const a = i * 2; order.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } tGeo.setIndex(order); tGeo.setAttribute('position', new THREE.Float32BufferAttribute(strip, 2)); const tA = new Float32Array(NT * 3), tB = new Float32Array(NT * 3), tS = new Float32Array(NT * 4), tAttr = [['aA', tA, 3], ['aB', tB, 3], ['aS', tS, 4]].map(([n, a, k]) => { const b = new THREE.InstancedBufferAttribute(a, k); tGeo.setAttribute(n, b); return b; });
  const threadU = { uWave: { value: 9 }, uShow: { value: 0 } }, threads = add(tGeo, mat(THREAD_V, THREAD_F, threadU, { transparent: true, depthWrite: false, side: THREE.DoubleSide })); threads.renderOrder = 5; tGeo.instanceCount = 0; tGeo.boundingSphere = new THREE.Sphere(); const p3 = [0, 0, 0], link = Array.from({ length: NT }, () => [0, 0, 0, 0, 0]); let links = 0;
  /* follow the answer back down: which numbers pushed it up the most, and which pushed those */
  const best = (n, f, out) => { out.length = 0; for (let i = 0; i < n; i++) { const v = f(i); if (v <= 0) continue; if (out.length < out.max) { out.push([v, i]); out.sort((a, b) => b[0] - a[0]); } else if (v > out[out.max - 1][0]) { out[out.max - 1] = [v, i]; for (let k = out.max - 1; k > 0 && out[k][0] > out[k - 1][0]; k--) [out[k], out[k - 1]] = [out[k - 1], out[k]]; } } return out; };
  const list = (n) => Object.assign([], { max: n }), b3 = list(24), b2 = list(3), b1 = list(2), b0 = list(1);
  const trace = (win) => {
    const { w4, w3, w2, w1 } = net.w; links = 0; const put = (a, b, v, lift, k, hot) => { if (links < NT) { const q = link[links++]; q[0] = a; q[1] = b; q[2] = v; q[3] = lift; q[4] = k + (hot ? 10 : 0); } }, seen2 = new Set(), seen1 = new Set();
    best(96, (i) => net.a3[i] * w4[i * 16 + win], b3); const top = b3[0]?.[0] || 1; for (const [v, i] of b3) put(FROM[3] + i, FROM[4] + win, Math.sqrt(v / top), 1.5, 3, true);
    b3.slice(0, 12).forEach(([, i]) => { best(1176, (j) => net.a2[j] * w3[j * 96 + i], b2); const m = b2[0]?.[0] || 1; for (const [v, j] of b2) { put(FROM[2] + j, FROM[3] + i, .8 * Math.sqrt(v / m), 1.1, 2); seen2.add(j); } });
    [...seen2].slice(0, 24).forEach((j) => { const c = j % 24, cell = (j - c) / 24, y = Math.floor(cell / 7), x = cell % 7; best(300, (q) => { const i = q % 12, k = (q - i) / 12, Y = y * 2 + Math.floor(k / 5) - 2, X = x * 2 + k % 5 - 2; return Y < 0 || X < 0 || Y > 13 || X > 13 ? 0 : net.a1[(Y * 14 + X) * 12 + i] * w2[q * 24 + c]; }, b1); const m = b1[0]?.[0] || 1; for (const [v, q] of b1) { const i = q % 12, k = (q - i) / 12, s = ((y * 2 + Math.floor(k / 5) - 2) * 14 + x * 2 + k % 5 - 2) * 12 + i; put(FROM[1] + s, FROM[2] + j, .7 * Math.sqrt(v / m), 1., 1); seen1.add(s); } });
    [...seen1].slice(0, 40).forEach((s) => { const c = s % 12, cell = (s - c) / 12, y = Math.floor(cell / 14), x = cell % 14; best(25, (k) => { const Y = y * 2 + Math.floor(k / 5) - 2, X = x * 2 + k % 5 - 2; return Y < 0 || X < 0 || Y > 27 || X > 27 ? 0 : net.x[Y * 28 + X] * w1[k * 12 + c]; }, b0); for (const [, k] of b0.slice(0, 1)) put(FROM[0] + (y * 2 + Math.floor(k / 5) - 2) * 28 + x * 2 + k % 5 - 2, FROM[1] + s, .6, .9, 0); });
    tGeo.instanceCount = links;
  };
  const moveThreads = () => { for (let i = 0; i < links; i++) { const q = link[i]; topOf(q[0], p3); tA.set(p3, i * 3); topOf(q[1], p3); if (q[4] > 9) p3[2] += S.out.size * .5, p3[1] -= .05; tB.set(p3, i * 3); tS[i * 4] = q[3]; tS[i * 4 + 1] = q[2]; tS[i * 4 + 2] = (q[4] % 10) * .82; tS[i * 4 + 3] = q[4] > 9 ? 1 : 0; } for (const a of tAttr) a.needsUpdate = true; };

  /* ---------------------------------------------------------------- drawing */
  const strokes = []; let cur = null, lastEnd = -9, answer = -1, sure = 0, asked = false, wave = 9, waveAt = 0, empty = true, fresh = false, now = 0, streak = '', party = 0, wrote = 0;
  const line = (ax, ay, bx, by) => { ink.lineCap = 'round'; ink.lineJoin = 'round'; ink.lineWidth = 768 * .068; ink.strokeStyle = '#000'; ink.beginPath(); ink.moveTo(ax * 768, ay * 768); ink.lineTo(bx * 768 + .01, by * 768); ink.stroke(); inkTex.needsUpdate = true; };
  const wipe = () => { strokes.length = 0; cur = null; ink.clearRect(0, 0, 768, 768); inkTex.needsUpdate = true; deskU.uFade.value = 1; fading = 0; empty = true; fresh = true; };
  let fading = 0; const penDown = (x, y) => { if (fading || (!empty && now - lastEnd > 1.5 && (sure > .85 || answer === 13))) wipe(); cur = [x, y]; strokes.push(cur); line(x, y, x, y); empty = false; fresh = true; sound.noise({ f: 1800, d: .04, g: .05 }); };
  const penMove = (x, y) => { if (!cur) return; const n = cur.length, dx = x - cur[n - 2], dy = y - cur[n - 1]; if (dx * dx + dy * dy < .000012) return; line(cur[n - 2], cur[n - 1], x, y); cur.push(x, y); fresh = true; };
  const penUp = () => { if (!cur) return; cur = null; lastEnd = now; fresh = true; if (strokes.length === 1 && strokes[0].length < 6) { fading = .001; } };

  /* what each layer is about to show: every layer hears the news a little later than the one before it */
  const SNAP = 24, ring = Array.from({ length: SNAP }, () => ({ t: -99, v: COUNT.map((n) => new Float32Array(n)) })); let head = 0; const scale = [1, 1, 1, 1, 1], goal = COUNT.map((n) => new Float32Array(n)), LAG = .115;
  const snap = () => { if (now - ring[head].t > .022) ring[head = (head + 1) % SNAP].t = now; const s = ring[head];      // by the clock and not by the picture: the last layer needs .46 s of memory on every screen
    if (empty) s.v.forEach((v) => v.fill(0)); else { s.v[0].set(net.x); s.v[1].set(net.a1); s.v[2].set(net.a2); s.v[3].set(net.a3); for (let c = 0; c < 13; c++) s.v[4][c] = net.out[c]; } };
  /* how tall is tall: the strongest value each layer reaches on my own thirteen signs */
  { const peak = [1, 0, 0, 0, 1]; for (const n of NAMES) { see(HAND[n].map((s) => pen(s).flat()), net.x); net.run(); [net.a1, net.a2, net.a3].forEach((a, k) => { const s = Array.from(a).filter((v) => v > 0).sort((p, q) => p - q); peak[k + 1] = Math.max(peak[k + 1], s[Math.floor(s.length * .985)] || 0); }); } peak.forEach((p, k) => (scale[k] = 1 / (p || 1))); net.x.fill(0); }
  const say = el('p', { className: 'net-say', 'aria-hidden': 'true' }), aloud = el('p', { className: 'sr', 'aria-live': 'polite' }), odds = el('p', { className: 'net-odds' }, WRONG), clear = el('button', { type: 'button', className: 'chip', onclick: () => { hands(); if (!empty) fading = .001; sound.noise({ f: 900, to: 300, d: .16, g: .08 }); } }, 'Clear'); ui.className = 'net'; ui.append(el('div', { className: 'net-dock' }, el('div', {}, say, odds), clear), aloud);
  const tell = (t) => { if (say.textContent !== t) say.textContent = t; }; tell('Waiting for a number');
  const think = () => {
    see(strokes, net.x); net.run(); let b = 0; for (let c = 1; c < 14; c++) if (net.out[c] > net.out[b]) b = c; const was = answer; sure = net.out[b]; answer = b; snap(); if (b < 13) trace(b); else { tGeo.instanceCount = links = 0; }
    if (was !== b && now - waveAt > .28) { wave = 0; waveAt = now; if (b < 13) { const n = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 12, 16, 19][b]; stage.after(.42, () => sound.tone({ f: 262 * 2 ** (n / 12), type: 'triangle', d: .5, g: .12, wet: .6 })); } for (let k = 0; k < 3; k++) stage.after(k * LAG, () => sound.tone({ f: 900 + k * 260, d: .05, g: .02, pan: 0, wet: .4 })); }
    tell(b === 13 ? (cur || ghost ? 'Not a number yet' : 'Not a number it knows') : `That is ${SAY[NAMES[b]] || 'a ' + NAMES[b]}. ${Math.min(99, Math.round(sure * 100))}% sure`);
  };

  /* ---------------------------------------------------------------- writing by itself */
  let ghost = null; const write = (ch, r = Math.random) => { const j = () => (r() - .5) * .05, k = .52 + r() * .1, sl = (r() - .5) * .18, w = k * (.72 + r() * .16), ox = .5 - w / 2 + (r() - .5) * .08, oy = .5 - k / 2 + (r() - .5) * .06; wipe(); ghost = { ch, i: 0, k: 0, rest: 0, S: HAND[ch].map((s) => { const seen = new Map(); return pen(s.map((p) => { const key = p.join(); if (!seen.has(key)) seen.set(key, [p[0] + j(), p[1] + j()]); return seen.get(key); })).map(([x, y]) => [ox + (x + (.5 - y) * sl) * w, oy + y * k]); }) }; };
  const ghostStep = (dt) => {
    const g = ghost; if (g.rest > 0) { g.rest -= dt; nib.z = damp(nib.z, 0, 12, dt); return; } const s = g.S[g.i]; if (!s) { ghost = null; return; } if (g.k === 0) { penDown(...s[0]); g.k = .001; }
    let go = dt * 2.35; while (go > 0 && g.k < s.length - 1) { const i = Math.floor(g.k), f = g.k - i, a = s[i], b = s[i + 1], c = s[Math.min(s.length - 1, i + 2)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-4, bend = Math.abs(Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]))), v = 1 / (1 + bend * 1.6), left = (1 - f) * d, step = Math.min(left, go * v * .62); g.k += step / d + 1e-6; go -= step / (v * .62) + 1e-6; const q = Math.min(s.length - 1, g.k), m = Math.floor(q), e = s[Math.min(s.length - 1, m + 1)], x = lerp(s[m][0], e[0], q - m), y = lerp(s[m][1], e[1], q - m); penMove(x, y); nib.set(x, 1 - y, damp(nib.z, 1, 20, dt)); }
    if (g.k >= s.length - 1) { penUp(); g.i++; g.k = 0; g.rest = .16; }
  };
  const SHOW = ['3', '8', 'R', 'A', 'Y', '5', '2', '7', '4', '9', '6', '0', '1']; let pilot = true, show = 0, hold = .8, idle = 0; const r = rng(5);
  const hands = () => { pilot = false; idle = 0; ghost = null; };
  addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey || reading()) return; const k = e.key.toUpperCase(); if (NAMES.includes(k)) { hands(); write(k); } else if (/^(Backspace|Delete)$/.test(e.key)) { hands(); if (!empty) fading = .001; } });

  /* ---------------------------------------------------------------- pointer */
  const ray = new THREE.Raycaster(), v2 = new THREE.Vector2(), v3 = new THREE.Vector3(), pl = new THREE.Plane(); let grab = '', yaw = 0, lift = 0, sway = 0, drift = 1;
  const onDesk = () => { v2.set(P.nx, P.ny); ray.setFromCamera(v2, camera); pl.setFromNormalAndCoplanarPoint(plane.n, plane.o); if (!ray.ray.intersectPlane(pl, v3)) return null; v3.sub(plane.o); return [v3.x / plane.w + .5, .5 - v3.dot(plane.up) / plane.w]; };
  const onColumn = () => { let hit = -1; for (let c = 0; c < 13; c++) { const i = (FROM[4] + c) * 4, x = aPos[i], z = aPos[i + 2] + S.out.size / 2, half = S.out.size * .55; v3.set(x - half, aPos[i + 1], z).project(camera); const x0 = (v3.x * .5 + .5) * stage.w, y0 = (.5 - v3.y * .5) * stage.h; v3.set(x + half, aPos[i + 1] + aVal[i] + S.out.letter * 1.05, z).project(camera); const x1 = (v3.x * .5 + .5) * stage.w, y1 = (.5 - v3.y * .5) * stage.h; if (P.x > x0 - 2 && P.x < x1 + 2 && P.y < y0 + 8 && P.y > y1 - 6) hit = c; } return hit; };
  const LAYER = ['x', 'a1', 'a2', 'a3', 'out'], tip = el('p', { className: 'net-tip', 'aria-hidden': 'true', hidden: true }); ui.append(tip); let picked = -1, tipText = '';
  const pick = () => { v2.set(P.nx, P.ny); ray.setFromCamera(v2, camera); const o = ray.ray.origin, d = ray.ray.direction; let hit = -1, far = 1e9; for (let i = 8; i < ALL; i++) { const j = i * 4, s = aPos[j + 3] / 2, h = Math.max(aVal[j], .05), ax = (aPos[j] - s - o.x) / d.x, bx = (aPos[j] + s - o.x) / d.x, ay = (aPos[j + 1] - o.y) / d.y, by = (aPos[j + 1] + h - o.y) / d.y, az = (aPos[j + 2] - s - o.z) / d.z, bz = (aPos[j + 2] + s - o.z) / d.z, t0 = Math.max(Math.min(ax, bx), Math.min(ay, by), Math.min(az, bz)), t1 = Math.min(Math.max(ax, bx), Math.max(ay, by), Math.max(az, bz)); if (t0 < t1 && t0 > 0 && t0 < far) { far = t0; hit = i; } } return hit; };
  const tell2 = (i) => { picked = U.uPick.value = i; tip.hidden = i < 0; if (i < 0) return; let k = 4; while (i < FROM[k]) k--; const n = i - FROM[k], v = empty ? 0 : [net.x, net.a1, net.a2, net.a3, net.out][k][n], text = `${LAYER[k]}[${n}] = ${v.toFixed(4)}`; if (text !== tipText) tip.textContent = tipText = text; tip.style.transform = `translate(${clamp(P.x + 14, 8, stage.w - 190)}px, ${Math.max(80, P.y - 40)}px)`; };
  const pointer = (dt) => {
    if (P.pressed && P.user) { hands(); const q = onDesk(); if (q && q[0] > -.02 && q[0] < 1.02 && q[1] > -.02 && q[1] < 1.02) { grab = 'pen'; penDown(clamp(q[0], .035, .965), clamp(q[1], .035, .965)); } else { const c = onColumn(); grab = c >= 0 ? 'column' : 'turn'; if (c >= 0) write(NAMES[c]); } }
    if (P.down && grab === 'pen') { const q = onDesk(); if (q) { penMove(clamp(q[0], .035, .965), clamp(q[1], .035, .965)); sound.on && (P.dx || P.dy) && Math.random() < .3 && sound.noise({ f: 2600 + Math.random() * 900, q: 1.2, d: .05, g: Math.min(.05, Math.hypot(P.dx, P.dy) * .004) }); } }
    if (P.down && grab === 'turn') { yaw = clamp(yaw - P.dx * .0042, -.75, .75); lift = clamp(lift + P.dy * .003, -.25, .35); } else { yaw = damp(yaw, 0, grab === 'pen' ? 6 : .9, dt); lift = damp(lift, 0, grab === 'pen' ? 6 : .9, dt); }
    if (P.released) { if (grab === 'pen') penUp(); grab = ''; }
    { const q = P.user && grab !== 'pen' && (P.type === 'mouse' ? P.inside : P.down) ? onDesk() : [.5, .5]; tell2(q && q[0] > -.04 && q[0] < 1.04 && q[1] > -.04 && q[1] < 1.04 ? -1 : pick()); }
    if (P.user && P.type === 'mouse' && !P.down) { const q = onDesk(), d = q && q[0] > 0 && q[0] < 1 && q[1] > 0 && q[1] < 1; cv.style.cursor = d ? 'crosshair' : onColumn() >= 0 ? 'pointer' : picked >= 0 ? 'help' : 'grab'; if (!ghost) { nib.z = damp(nib.z, d ? .55 : 0, 14, dt); if (d) nib.set(q[0], 1 - q[1], nib.z); } } else if (!ghost) { nib.z = damp(nib.z, 0, 10, dt); }
  };

  hint(matchMedia('(hover: hover)').matches ? 'Draw a number from 0 to 9, or press its key. It also knows R, A and Y.' : 'Draw a number from 0 to 9. It also knows R, A and Y.'); fit(); document.fonts?.ready.then(fit);
  const spot = (u, v) => { v3.copy(plane.o); v3.x += (u - .5) * plane.w; v3.addScaledVector(plane.up, (.5 - v) * plane.w).project(camera); return [(v3.x * .5 + .5) * stage.w, (.5 - v3.y * .5) * stage.h]; };
  const uniformsReady = () => { scene.updateMatrixWorld(); camera.updateMatrixWorld(); }, ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), tones = [0, 0, 0]; window.__room = { net, strokes, wipe, get answer() { return NAMES[answer] || '?'; }, get sure() { return sure; }, stopPilot: hands, spot }; 
  renderer.debug.checkShaderErrors = false; uniformsReady(); await Promise.all([renderer.compileAsync(scene, camera), renderer.compileAsync(above, ortho)]); window.__ready = true;

  stage.run((dt, t) => {
    now = t; U.uTime.value = t; idle += dt; if (P.user && (P.down || P.dx || P.dy)) idle = 0; if (!pilot && idle > 24 && !reading()) { pilot = true; hold = 0; }
    pointer(dt); if (ghost) ghostStep(dt); else if (pilot) { hold -= dt; if (hold < 0) { if (!empty && !fading) { fading = .001; hold = .3; } else { write(SHOW[show++ % SHOW.length], r); hold = calm() ? 3.4 : show === 1 ? 2.35 : 1.55; } } }
    if (fading) { fading += dt; deskU.uFade.value = 1 - smooth(0, .26, fading); if (fading > .26) wipe(); }
    if (fresh) { fresh = false; if (empty) { if (answer !== -1) { answer = -1; sure = 0; snap(); tell('Waiting for a number'); } } else think(); }
    /* three signs in a row can spell something */
    if (!empty && !cur && !ghost && now - lastEnd > .35 && wrote !== lastEnd && answer >= 0) { wrote = lastEnd; if (!pilot && stage.w <= 720) { hint(WRONG + '.'); fit(); } aloud.textContent = say.textContent; streak = (streak + (NAMES[answer] || '?')).slice(-3); if (streak === 'RAY') { party = 3.4; [0, 1, 2, 3, 4, 5, 6].forEach((k) => stage.after(k * .09, () => sound.tone({ f: 392 * 2 ** ([0, 4, 7, 12, 16, 19, 24][k] / 12), type: 'triangle', d: .7, g: .09, wet: .9 }))); } }
    party = Math.max(0, party - dt); const fest = smooth(0, .6, party) * smooth(3.4, 2.9, party); U.uParty.value = fest;

    /* cubes */
    const cells = [S.a0, S.a1, S.a2, S.a3, S.out]; let moving = false; const e = 1 - Math.exp(-15 * dt);
    for (let k = 0; k < 5; k++) { let s = null; for (let i = 0; i < SNAP; i++) { const q = ring[(head - i + SNAP) % SNAP]; if (q.t <= t - k * LAG) { s = q; break; } } const g = goal[k]; if (s) { const v = s.v[k], m = scale[k]; for (let i = 0; i < g.length; i++) g[i] = v[i] * m; }
      const amp = cells[k].amp, low = k === 3 ? .14 : .035, f = FROM[k]; for (let i = 0, n = COUNT[k]; i < n; i++) { const j = (f + i) * 4; let to = g[i] > 1.25 ? 1.25 : g[i]; if (fest > 0) { const x = aPos[j], w = Math.sin(x * .9 - t * 7 + aPos[j + 2] * .5) * .5 + .5; to = Math.max(to * (1 - fest * .4), (k === 4 ? (i > 9 ? .95 : .12 + w * .4) : w * w * .8) * fest); } const was = aVal[j + 1], a = was + (to - was) * (k === 4 ? e * .6 : e); if (Math.abs(a - was) > .0004) moving = true; aVal[j + 1] = a; aVal[j] = (k === 4 ? foot[i] : low) + a * (k === 4 && i < 7 && S.out.back || amp); } }
    for (let c = 0; c < 13; c++) { const l = letters[c], j = (FROM[4] + c) * 4, on = clamp(aVal[j + 1] * 1.3 - .15), h = aVal[j]; l.mesh.position.set(aPos[j], aPos[j + 1] + h, aPos[j + 2]); l.mesh.scale.setScalar(S.out.letter * (1 + on * .38)); tones[0] = lerp(.055, 1.02, on); tones[1] = lerp(.085, .20, on); tones[2] = lerp(.26, .105, on); if (fest > 0) { const q = spectrum(c / 12); for (let i = 0; i < 3; i++) tones[i] = lerp(tones[i], q[i], fest); } l.ink.set(...tones); aTint.set([1.02, .22, .12, 1], j); }
    bVal.needsUpdate = true; if (!bTint.done) { bTint.needsUpdate = true; bTint.done = true; } if (moving || fresh) dirty = 2;
    /* three stages of threads light up one after another */
    wave += dt / (calm() ? .3 : .2); threadU.uWave.value = wave; threadU.uShow.value = damp(threadU.uShow.value, links && !empty && !fading && sure > .5 ? 1 : 0, 9, dt); if (links) moveThreads();

    drift = grab === 'pen' ? 0 : damp(drift, calm() || (P.user && idle < 4) ? 0 : 1, 2.5, dt); sway += dt * drift; const c = S.cam, y0 = yaw + Math.sin(sway * .23) * .035, R = c.dist, pitch = c.pitch * Math.PI / 180 + lift + Math.sin(sway * .17) * .010; camera.position.set(Math.sin(y0) * Math.cos(pitch) * R, c.ty + Math.sin(pitch) * R, c.tz + Math.cos(y0) * Math.cos(pitch) * R); camera.lookAt(0, c.ty, c.tz); camera.setViewOffset(stage.w * view.k, stage.h * view.k, view.x, view.y, stage.w, stage.h); camera.updateMatrixWorld(); U.viewProj.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (dirty > 0) { dirty--; scene.updateMatrixWorld(); renderer.setClearColor(0x000000, 1); TOP.uTop.value = 1; renderer.setRenderTarget(hmap); renderer.render(above, ortho); renderer.setClearColor(0xffffff, 1); TOP.uTop.value = 2; renderer.setRenderTarget(smap); renderer.render(above, ortho); renderer.setRenderTarget(null); renderer.setClearColor(CLEAR, 1); }
    renderer.render(scene, camera);
  });
});

