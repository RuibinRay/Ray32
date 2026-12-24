/*
 * The end of the long cut in three dimensions: 32 living pictures on a curved wall over a dark floor, then the same 32 as the three letters RAY.
 * Nothing here has a memory: pose(t) says where everything is at second t.
 */
import { DROP, FORM, LAND, PRESS, pointer } from './minute.mjs';
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k, smooth = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); }, io = (u) => { u = clamp(u); return u < .5 ? 4 * u ** 3 : 1 - 4 * (1 - u) ** 3; };
export const TW = 1.6, TH = .9, PX = 1.655, PY = .955, FLOOR = -2.62, FOV = 32 * Math.PI / 180;
const R = 15, SMALL = .80, T0 = Math.tan(FOV / 2), HOLD = 1.0, KEEP = .42;
/* where a room hangs */
const home = (i) => { const x = (i % 8 - 3.5) * PX, y = (1.5 - (i >> 3)) * PY, a = x / R; return { p: [R * Math.sin(a), y, R * (1 - Math.cos(a))], yaw: -a, k: 1 }; };
/* 11 + 12 + 9 pictures are three letters */
const LETTERS = [['###', '#.#', '##.', '#.#', '#.#'], ['###', '#.#', '###', '#.#', '#.#'], ['#.#', '#.#', '###', '.#.', '.#.']];
export const WORD = LETTERS.flatMap((l, n) => l.flatMap((row, r) => [...row].flatMap((c, x) => c === '#' ? [{ p: [(n * 3.56 + x - 4.56) * PX * SMALL, (2 - r) * PY * SMALL + .52, 0], yaw: 0, k: SMALL }] : []))); if (WORD.length !== 32) throw new Error('RAY has ' + WORD.length + ' pictures');
export const starts = (i) => FORM + i * (LAND - FORM - .56) / 31, lands = (i) => starts(i) + .56;

/* ---- the camera: looks at a point from a distance, turned by yaw and pitch */
const VIEW = [ /* t, target x y z, distance, yaw, pitch */
  [DROP - .2, 1.6, .4, 0, 6.2, .02, .03], [DROP + 1.3, 1.1, .16, 0, 7.4, .10, .045], [DROP + 2.7, -1.5, -.10, .2, 8.4, .30, .06], [DROP + 4.2, -.7, -.30, .1, 12.4, .15, .05], [DROP + 5.7, 0, -.42, 0, 15.9, -.04, .03], [DROP + 7.2, 0, -.50, 0, 15.6, -.05, .025], [LAND, 0, -.50, 0, 15.0, 0, .02], [LAND + 4.2, 0, -.48, 0, 14.1, 0, .015]];
const way = (t) => { let i = VIEW.findLastIndex((k) => k[0] <= t); i = clamp(i, 0, VIEW.length - 2); const a = VIEW[i], b = VIEW[i + 1], h = b[0] - a[0], u = clamp((t - a[0]) / h), m = (j, q) => { const p = VIEW[j - 1], n = VIEW[j + 1], c = VIEW[j]; if (!p || !n) return 0; const h0 = c[0] - p[0], h1 = n[0] - c[0]; return ((c[q] - p[q]) / h0 * h1 + (n[q] - c[q]) / h1 * h0) / (h0 + h1); };
  return [1, 2, 3, 4, 5, 6].map((q) => (2 * u ** 3 - 3 * u ** 2 + 1) * a[q] + (u ** 3 - 2 * u ** 2 + u) * h * m(i, q) + (3 * u ** 2 - 2 * u ** 3) * b[q] + (u ** 3 - u ** 2) * h * m(i + 1, q)); };
export function camera(t, hero) {
  const [tx, ty, tz, d2, yaw2, pitch2] = way(t), h = home(hero), d0 = TH / 2 / T0, u = clamp((t - DROP + .10) / 1.55), E = 1 - (1 - u) ** 3 * (1 + 3 * u) /* quick away, soft into the ride */, d = Math.exp(lerp(Math.log(d0), Math.log(d2), E)), k = clamp((d - d0) / (d2 - d0));
  const T = [tx, ty, tz].map((v, q) => lerp(h.p[q], v, k)), yaw = lerp(h.yaw, yaw2, k), pitch = lerp(0, pitch2, k), f = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)], eye = T.map((v, q) => v + f[q] * d);
  const r = [Math.cos(yaw), 0, -Math.sin(yaw)], up = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]]; return { eye, r, up, f, open: smooth(.02, .5, E) };
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Where a point is on the screen, 0..1 from the top left, and how far away. */
export const project = (c, p) => { const q = p.map((v, i) => v - c.eye[i]), z = -dot(q, c.f); return [.5 + dot(q, c.r) / z / T0 / (16 / 9) / 2, .5 - dot(q, c.up) / z / T0 / 2, z]; };

/* ---- the pictures: on the wall, on their way, in the word */
export function pose(t, hero) {
  const c = camera(t, hero), word = t >= LAND, list = [];
  for (let i = 0; i < 32; i++) {
    const a = home(i), b = WORD[i], u = clamp((t - starts(i)) / .56), e = io(u), arc = Math.sin(Math.PI * u), p = a.p.map((v, q) => lerp(v, b.p[q], e)); p[2] += arc * (2.1 + .5 * (i % 3)); p[1] += arc * .35;
    let k = lerp(a.k, b.k, e), yaw = lerp(a.yaw, b.yaw, e) + arc * .5 * (i % 2 ? 1 : -1), pitch = -arc * .55; if (u >= 1) k *= 1 + .10 * Math.exp(-(t - lands(i)) * 9) * Math.cos((t - lands(i)) * 26);
    /* the picture under the pointer comes forward, and sinks back slowly */
    let up = 0; const s = project(c, a.p); if (t < FORM + .4 && t > DROP + .7) for (let j = 0; j < 22; j++) { const m = pointer(t - j * .03), dx = (m[0] - s[0]) * 16 / 9, dy = m[1] - s[1], w = Math.exp(-(dx * dx + dy * dy) / (2 * (.62 / s[2]) ** 2)); up = Math.max(up, w * Math.exp(-j * .03 * 3.2)); }
    /* a wave goes through the wall with the drop and every bar after it */
    let wave = 0; const o = home(hero).p, far = Math.hypot(a.p[0] - o[0], a.p[1] - o[1]); for (const at of [DROP + .5, DROP + 2, DROP + 4]) { const x = (t - at) * 7.5 - far; if (t > at && x > 0) wave += Math.sin(Math.min(Math.PI, x * 1.5)) * .22; }
    const rest = 1 - e; p[2] += (up * .85 + wave) * rest; k *= 1 + up * .05 * rest;
    /* the press sends one through the word */
    if (word) { const x = (t - PRESS - .04) * 11 - Math.hypot(p[0], p[1] + 2.2) + 1.2; if (t > PRESS && x > 0) p[2] += Math.sin(Math.min(Math.PI, x * .9)) * .5; }
    /* the room's own colour: for a blink on every landing, then all of them in one spectrum, then once more with the press */
    let glow = 0; if (u >= 1) glow = Math.max(glow, Math.exp(-(t - lands(i)) * 7) * .8); { const d = t - LAND - .02 - i * .012; if (d > 0) glow = Math.max(glow, d < .08 ? d / .08 : 1 - smooth(HOLD * .55, HOLD * 1.25, d)); } if (t > PRESS) { const d = (t - PRESS - .05) - Math.hypot(p[0], p[1] + 2.2) * .07; if (d > 0) glow = Math.max(glow, Math.exp(-Math.max(0, d - .1) * 3.4) * Math.min(1, d / .05)); }
    /* and a part of it stays, or the dark rooms would leave holes in the letters */
    if (word) glow = Math.max(glow, KEEP * smooth(LAND, LAND + .3, t));
    list.push({ i, p, yaw, pitch, k, glow, up: up * rest });
  }
  return { c, list };
}

/* ---- drawing */
const VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 q; layout(location=1) in vec4 aP; layout(location=2) in vec4 aT; layout(location=3) in vec4 aC;
uniform vec3 uEye, uR, uU, uF; uniform vec2 uLens; uniform float uFlip, uFloor;
out vec2 vQ; out vec3 vW; flat out vec4 vC; flat out vec2 vI;
void main(){ vec2 l = q * (vec2(${TW}, ${TH}) * .5 + .02) * aP.w; float cy = cos(aT.x), sy = sin(aT.x), cp = cos(aT.y), sp = sin(aT.y); vec3 v = vec3(l.x, l.y * cp, l.y * sp); v = vec3(v.x * cy + v.z * sy, v.y, -v.x * sy + v.z * cy) + aP.xyz; if (uFlip > .5) v.y = 2. * uFloor - v.y;
  vW = v; vQ = q * (vec2(${TW}, ${TH}) * .5 + .02); vC = aC; vI = aT.zw; vec3 d = v - uEye; float z = -dot(d, uF); gl_Position = vec4(dot(d, uR) * uLens.x, dot(d, uU) * uLens.y, z * .9 , z); }`;
const FS = `#version 300 es
precision highp float; precision highp sampler2DArray;
in vec2 vQ; in vec3 vW; flat in vec4 vC; flat in vec2 vI; out vec4 o;
uniform sampler2DArray uAll; uniform sampler2D uHero; uniform float uFlip, uFloor, uOpen, uTake, uRound;
void main(){ vec2 half_ = vec2(${TW}, ${TH}) * .5; vec2 uv = vQ / half_ * .5 + .5; uv.y = 1. - uv.y; float bias = uFlip * 2.6; vec3 c = texture(uAll, vec3(clamp(uv, .001, .999), vI.x), bias).rgb; if (vI.y > .5) c = mix(c, texture(uHero, clamp(uv, .0002, .9998), bias).rgb, uTake);
  float r = .05 * uOpen; vec2 e = abs(vQ) - half_ + r; float d = length(max(e, 0.)) + min(max(e.x, e.y), 0.) - r, w = fwidth(d); float a = mix(1., 1. - smoothstep(-w, w * .3, d), step(.0001, uOpen)); if (uOpen < .0001 && (abs(vQ.x) > half_.x || abs(vQ.y) > half_.y)) a = 1.;
  float rim = smoothstep(.030, .0, abs(d + .012)) * .0; c = mix(c, vC.rgb, clamp(vC.a, 0., 1.)); c += vC.rgb * rim; if (uFlip > .5) { float deep = max(0., uFloor - vW.y); a *= .34 * exp(-deep * .85); } o = vec4(c * a, a); }`;
const BG = `#version 300 es
precision highp float; uniform vec2 uRes; uniform vec3 uEye, uR, uU, uF; uniform vec2 uLens; uniform float uFloor; out vec4 o;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){ vec2 n = gl_FragCoord.xy / uRes * 2. - 1.; vec3 d = normalize(-uF + uR * n.x / uLens.x + uU * n.y / uLens.y); vec3 top = vec3(.040, .044, .060), low = vec3(.072, .078, .104); vec3 c = mix(low, top, smoothstep(-.02, .34, d.y));
  if (d.y < 0.) { float t = (uFloor - uEye.y) / d.y; vec3 p = uEye + d * t; float near = exp(-length(p.xz) * .085); c = mix(vec3(.050, .054, .072), vec3(.098, .106, .140), near) * smoothstep(0., .02, -d.y) + low * (1. - smoothstep(0., .02, -d.y)); } o = vec4(c + (h(gl_FragCoord.xy) - .5) / 255., 1.); }`;
export function makeWall(W, H, colours) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const gl = cv.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  const make = (v, f) => { const p = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return { p, u }; };
  const cards = make(VS, FS), bg = make('#version 300 es\nlayout(location=0) in vec2 q; void main(){ gl_Position = vec4(q, 0., 1.); }', BG), quad = gl.createBuffer(), inst = gl.createBuffer(), va = gl.createVertexArray(), data = new Float32Array(32 * 12);
  gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, inst); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(k + 1); gl.vertexAttribPointer(k + 1, 4, gl.FLOAT, false, 48, k * 16); gl.vertexAttribDivisor(k + 1, 1); }
  const an = gl.getExtension('EXT_texture_filter_anisotropic'), tex = (type, unit) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(type, t); gl.texParameteri(type, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(type, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(type, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(type, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (an) gl.texParameterf(type, an.TEXTURE_MAX_ANISOTROPY_EXT, 16); return t; };
  tex(gl.TEXTURE_2D_ARRAY, 0); tex(gl.TEXTURE_2D, 1); let was = null, hero_ = null, size = 0;
  const rgb = colours.map((h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255));
  return { cv, draw(t, hero, all, take, mix) {
    if (all && all !== was) { was = all; gl.activeTexture(gl.TEXTURE0); const w = all.width, h = all.height / 32; if (size !== w) { size = w; gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.floor(Math.log2(w)) + 1, gl.RGBA8, w, h, 32); } gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, w, h, 32, gl.RGBA, gl.UNSIGNED_BYTE, all); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); }
    if (take && take !== hero_) { hero_ = take; gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, take); gl.generateMipmap(gl.TEXTURE_2D); }
    const { c, list } = pose(t, hero), order = [...list].sort((a, b) => project(c, b.p)[2] - project(c, a.p)[2]); order.forEach((s, n) => data.set([...s.p, s.k, s.yaw, s.pitch, s.i, s.i === hero ? 1 : 0, ...rgb[s.i], s.glow], n * 12));
    gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(va); const lens = [1 / T0 / (16 / 9), 1 / T0], see = (u) => { gl.uniform3fv(u.uEye, c.eye); gl.uniform3fv(u.uR, c.r); gl.uniform3fv(u.uU, c.up); gl.uniform3fv(u.uF, c.f); gl.uniform2fv(u.uLens, lens); gl.uniform1f(u.uFloor, FLOOR); };
    gl.useProgram(bg.p); see(bg.u); gl.uniform2f(bg.u.uRes, W, H); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindBuffer(gl.ARRAY_BUFFER, inst); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(cards.p); see(cards.u); gl.uniform1i(cards.u.uAll, 0); gl.uniform1i(cards.u.uHero, 1); gl.uniform1f(cards.u.uOpen, c.open); gl.uniform1f(cards.u.uTake, take ? mix : 0);
    for (const flip of [1, 0]) { gl.uniform1f(cards.u.uFlip, flip); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 32); } gl.flush(); } };
}
