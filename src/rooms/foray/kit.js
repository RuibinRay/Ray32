/*
 * Things every place in the flight shares: one set of uniforms, a small GLSL library, noise textures made on the graphics
 * card, helpers for meshes, and the stir field: a small grid over the screen that the pointer pushes and that springs back.
 * Plants, fish, mist, sand and wet streets all read it, so one hand moves everything.
 */
import { THREE } from '../../engine/three.js';
import { CAP } from '../../engine/stage.js';
import { unpack as inflate } from '../../engine/older.js';
import { rng } from '../../engine/math.js';
import { noise2, noise3 } from './noise.js';
import { SUMS } from './sums.js';

/** Between two steps of building a place: lets the page draw its picture first. ms: how long one stretch of work may be.
 *  Several places are in work at once. They stand in one line, and the one that comes next on the flight gets the next stretch.
 *  A job of low rank waits for pictures and touches and takes the time that is left over; one stretch per picture is certain. */
export const pace = { ms: 6 }; let stretch = 0, called = false, who = 0; const waiting = [], join = (row, n, q) => { let i = row.length; while (i && row[i - 1][0] > n) i--; row.splice(i, 0, [n, q]); };
const call = () => { if (called || !waiting.length) return; called = true; let on = true; const next = () => { if (!on) return; on = called = false; stretch = performance.now(); waiting.shift()[1](); call(); }; globalThis.scheduler?.postTask?.(next, { priority: 'background' }); requestAnimationFrame(() => setTimeout(next)); };
/** The pauses of one place. n: its number on the way. */
export const turns = (n) => async () => { who = n; if (CAP || performance.now() - stretch < pace.ms) return; await new Promise((q) => { join(waiting, n, q); call(); }); who = n; };
/** From here on the tools work for this place, until another one takes its turn. */
export const forPlace = (n) => { who = n; };
/** The pauses of the tools that all places share: they count for the place that is at work. */
export const rest = () => turns(who)();

export const V2 = (x = 0, y = 0) => new THREE.Vector2(x, y), V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), V4 = (x = 0, y = 0, z = 0, w = 0) => new THREE.Vector4(x, y, z, w);
export const u = (value) => ({ value });

/** Uniforms every material can read. Values are shared, so setting one here sets it everywhere. */
export const G = {
  uT: u(0), uS: u(0), uRes: u(V2(1, 1)), uEye: u(V3()), uFwd: u(V3(0, 0, -1)), uPx: u(0.001), uUnit: u(1), uCalm: u(1),
  uRayA: u(V3()), uRayB: u(V3(0, 0, -1)), uRayI: u(1),
  uN2: u(null), uN3: u(null), uStir: u(null), uLens: u(V4(0, -1e4, 0, 0)), uVP: u(new THREE.Matrix4()),
};

export const HEAD = `
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D;
#define sat(x) clamp(x, 0., 1.)
#define PI 3.14159265
/* How often a loop runs. uPx is always more than zero, but the compiler cannot know that: so it keeps the loop, where it would write out every round of it. A long one is ready ten times as fast */
#define LOOP(n) (n) + int(min(uPx, 0.))
uniform mat4 modelMatrix, viewMatrix, projectionMatrix, uVP;
uniform float uT, uS, uPx, uUnit, uRayI, uCalm; uniform vec2 uRes; uniform vec3 uEye, uFwd, uRayA, uRayB; uniform vec4 uLens;
uniform sampler2D uN2, uStir; uniform sampler3D uN3;
float h11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
vec3 h31(float p){ vec3 q = fract(vec3(p) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
float h13(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 h33(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float ss(float a, float b, float x){ x = sat((x - a) / (b - a)); return x * x * (3. - 2. * x); }
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float smax(float a, float b, float k){ return -smin(-a, -b, k); }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
/* gradient noise, about -.7 to .7 */
float gn(vec2 p){ vec2 i = floor(p), f = p - i, w = f * f * f * (f * (f * 6. - 15.) + 10.);
  #define GG(o) dot(normalize(h22(i + o) * 2. - 1. + 1e-4), f - o)
  return mix(mix(GG(vec2(0, 0)), GG(vec2(1, 0)), w.x), mix(GG(vec2(0, 1)), GG(vec2(1, 1)), w.x), w.y); }
float gn(vec3 p){ vec3 i = floor(p), f = p - i, w = f * f * f * (f * (f * 6. - 15.) + 10.);
  #define GH(o) dot(normalize(h33(i + o) * 2. - 1. + 1e-4), f - o)
  return mix(mix(mix(GH(vec3(0, 0, 0)), GH(vec3(1, 0, 0)), w.x), mix(GH(vec3(0, 1, 0)), GH(vec3(1, 1, 0)), w.x), w.y),
             mix(mix(GH(vec3(0, 0, 1)), GH(vec3(1, 0, 1)), w.x), mix(GH(vec3(0, 1, 1)), GH(vec3(1, 1, 1)), w.x), w.y), w.z); }
float fbm(vec2 p, int n){ float a = .5, s = 0.; for (int i = 0; i < n; i++) { s += a * gn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.7; a *= .5; } return s; }
float ridge(vec2 p, int n){ float a = .5, s = 0., w = 1.; for (int i = 0; i < n; i++) { float r = 1. - abs(gn(p)) * 1.9; r *= r; s += a * r * w; w = sat(r * 1.6); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.1; a *= .5; } return s; }
/* the same noise from a texture: r and g two gradient noises (32 cells across), b cells, a five octaves (8 cells) */
vec4 tn(vec2 p){ return texture(uN2, p / 32.); }
vec4 tnl(vec2 p, float l){ return textureLod(uN2, p / 32., l); }
/* where the hand has pushed: xy displacement, zw speed, at a point on the screen */
vec4 stirAt(vec4 clip){ vec2 q = clip.xy / max(clip.w, 1e-3) * .5 + .5; return clip.w > 0. ? textureLod(uStir, clamp(q, 0., 1.), 0.) : vec4(0.); }
/* the white ray is a lamp: light from a very long line */
float threadLight(vec3 p, vec3 n){ float t = max(dot(p - uRayA, uRayB), 0.); vec3 l = uRayA + uRayB * t - p; float d = length(l) / uUnit + .02; return uRayI * sat(dot(n, l / (d * uUnit)) * .8 + .2) / (d * (1. + d * 1.6)); }
/* which side of the water line this pixel of the lens is on: > 0 is above. uLens: x strength, y water height, z reach of the lens */
float lensLine(vec3 dir){ vec3 q = uEye + dir * uLens.z; float x = q.x, t = uT, w = .042 * sin(x * 1.9 + t * 2.1) + .023 * sin(x * 4.3 - t * 3.2 + 1.) + .013 * sin(x * 9.1 + t * 4.7); return q.y - uLens.y - w * uLens.z; }
`;
export const OUT = 'out vec4 o;\n';

const all = [];
/** A material that sees the shared uniforms and the library. */
export function mat(name, vs, fs, { uniforms = {}, blend = null, ...more } = {}) {
  const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: HEAD + vs, fragmentShader: HEAD + OUT + fs, uniforms: { ...G, ...uniforms }, ...more });
  if (blend === 'add') Object.assign(m, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  if (blend === 'over') Object.assign(m, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  m.name = name; all.push(m); return m;
}
export const materials = all;

/** A full-screen pass. */
const flat = new THREE.Camera(), tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
export const FULL = 'in vec3 position; out vec2 v; void main(){ v = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
export class Pass {
  constructor(name, fs, uniforms = {}, more = {}) { this.m = mat(name, FULL, 'in vec2 v;\n' + fs, { uniforms, depthTest: false, depthWrite: false, ...more }); this.mesh = new THREE.Mesh(tri, this.m); this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh); this.scene.matrixWorldAutoUpdate = false; this.u = this.m.uniforms; }
  to(r, target, layer = 0) { r.setRenderTarget(target, layer); r.render(this.scene, flat); }
  /** Compiles the shader for one kind of target without holding the page up. */
  cook(r, target, ready = () => {}) { r.setRenderTarget(target); const done = r.compileAsync(this.scene, flat).then(() => { ready(); return ripe(); }); r.setRenderTarget(null); return done; }
  /** The same drawing in strips, so that no picture has to wait for all of it. n: the place it is for. set: puts the values in, if others use this pass as well. */
  async slowly(r, target, high = 256, n = who, set = () => {}) {
    const h = target.height, t = target.texture, finer = t.generateMipmaps; if (CAP || !oven.seats || h <= high) { await strip(n); set(); this.to(r, target); r.setRenderTarget(null); return; }
    for (let y = 0; y < h; y += high) { await strip(n); set(); target.scissorTest = true; target.scissor.set(0, y, target.width, high); t.generateMipmaps = finer && y + high >= h; this.to(r, target); r.setRenderTarget(null); }
    target.scissorTest = false;
  }
}
export const target = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, ...o });
/** A mesh that is always drawn when its place is on. */
export function mesh(geo, m, order = 0) { const q = new THREE.Mesh(geo, m); q.frustumCulled = false; q.renderOrder = order; return q; }
/** Something behind everything: drawn at the far end of the depth range. */
export const SKYV = 'in vec3 position; out vec3 vDir; uniform mat4 uInv; void main(){ gl_Position = vec4(position.xy, 1., 1.); vec4 q = uInv * vec4(position.xy, 1., 1.); vDir = q.xyz / q.w - uEye; }';
export const uInv = u(new THREE.Matrix4());
export function sky(name, fs, uniforms = {}, order = -100, blend) { const q = mesh(tri, mat(name, SKYV, 'in vec3 vDir;\n' + fs, { uniforms: { uInv, ...uniforms }, blend, depthWrite: false, depthFunc: THREE.LessEqualDepth }), order); return q; }

/* ---------------------------------------------------------------- the second thread */
let far = null, sent = 0; const due = new Map(), here = ([name, args, done]) => SUMS[name](...args, turns({ ground: 3, cube: 5, seabed: 6 }[name] || 7)).then(done);
/** Has one of the sums in sums.js worked out by the second thread. If there is none, or it breaks, it is done here, in pauses. */
export const aside = (name, ...args) => new Promise((done) => {
  const job = [name, args, done]; if (far === false) { here(job); return; }
  try {
    if (!far) { far = new Worker('../js/rooms/foray/thread.js' + (typeof __THREAD__ === 'string' ? __THREAD__ : '')); far.onmessage = ({ data: [n, r] }) => { due.get(n)[2](r); due.delete(n); if (!due.size) { far.terminate(); far = null; } }; far.onerror = (e) => { e.preventDefault(); far.terminate(); far = false; for (const j of due.values()) here(j); due.clear(); }; }
    due.set(++sent, job); far.postMessage([sent, name, args]);
  } catch { far = false; due.delete(sent); here(job); }
});

/* ---------------------------------------------------------------- textures */
export async function noises() { await noiseFlat(); await noiseCube(); }
export async function noiseFlat() {
  const a = new THREE.DataTexture(await noise2(512, rest), 512, 512, THREE.RGBAFormat, THREE.HalfFloatType); a.wrapS = a.wrapT = THREE.RepeatWrapping; a.minFilter = THREE.LinearMipmapLinearFilter; a.magFilter = THREE.LinearFilter; a.generateMipmaps = true; a.anisotropy = 8; a.needsUpdate = true; G.uN2.value = a;
}
/** The cube of cloud is only needed from the forest on. */
export async function noiseCube(cube = noise3(48, rest)) {
  const N = 48, b = new THREE.Data3DTexture(await cube, N, N, N); b.format = THREE.RGBAFormat; b.type = THREE.UnsignedByteType; b.wrapS = b.wrapT = b.wrapR = THREE.RepeatWrapping; b.minFilter = b.magFilter = THREE.LinearFilter; b.needsUpdate = true; G.uN3.value = b;
}
/** Reads one packed file: light maps as pictures, heights as 16 bit numbers. Written by tools/foray-bake.mjs. */
export async function unpack(url) {
  const buf = await (await fetch(url)).arrayBuffer(), n = new DataView(buf).getUint32(0, true), list = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), out = {}; let at = 4 + n;
  await Promise.all(list.map(async (m) => {
    const blob = new Blob([new Uint8Array(buf, at, m.bytes)], { type: m.type }); at += m.bytes;
    if (m.type === 'image/webp') { const t = new THREE.Texture(await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; out[m.name] = { ...m, tex: t }; return; }
    const raw = await inflate(blob, 'deflate-raw'), k = raw.length / m.size, w = m.w, v = m.size === 2 ? new Uint16Array(k) : new Uint8Array(k), mask = m.size === 2 ? 65535 : 255;
    for (let i = 0; i < k; i++) { const d = m.size === 2 ? raw[i] | raw[i + k] << 8 : raw[i], x = i % w, l = x ? v[i - 1] : 0, u = i >= w ? v[i - w] : 0, c = x && i >= w ? v[i - w - 1] : 0; v[i] = (l + u - c + d) & mask; }
    out[m.name] = { ...m, data: v };
  }));
  return out;
}

/* ---------------------------------------------------------------- surfaces from close by */
/* Noise that comes round again after n cells, for drawings that are laid side by side without a seam. p: 0 to 1 is one drawing */
const ROUND = `
uniform sampler2D uLat;
vec4 rl(vec2 i, vec2 n, ivec2 k){ return texelFetch(uLat, (ivec2(mod(i, n)) + k) & 255, 0); }
vec2 rh(vec2 i, vec2 n, float s){ return rl(i, n, ivec2(vec2(37., 91.) * s)).zw; }
float rn(vec2 p, vec2 n, float s){ p *= n; vec2 i = floor(p), f = p - i, w = f * f * f * (f * (f * 6. - 15.) + 10.); ivec2 k = ivec2(vec2(37., 91.) * s);
  #define RG(o) dot(rl(i + o, n, k).xy, f - o)
  return mix(mix(RG(vec2(0, 0)), RG(vec2(1, 0)), w.x), mix(RG(vec2(0, 1)), RG(vec2(1, 1)), w.x), w.y); }
float rf(vec2 p, vec2 n, int o, float s){ float a = .5, t = 0.; for (int i = 0; i < LOOP(o); i++) { t += a * rn(p, n, s + float(i)); n *= 2.; a *= .5; } return t; }
/* scattered points: x how far to the nearest one, y to the second nearest, zw two numbers that belong to it */
vec4 rc(vec2 p, vec2 n, float s){ p *= n; vec2 i = floor(p), f = p - i, id = vec2(0.); float a = 9., b = 9.; ivec2 k = ivec2(vec2(37., 91.) * s); for (int y = -1; y < LOOP(2); y++) for (int x = -1; x < LOOP(2); x++) { vec2 q = vec2(x, y), d = q + rl(i + q, n, k).zw - f; float l = dot(d, d); if (l < a) { b = a; a = l; id = i + q; } else if (l < b) b = l; } return vec4(sqrt(a), sqrt(b), rl(id, n, k + 77).zw); }
`;
/* The chance for these drawings comes from a table: 256 by 256 spots, each with a direction (xy) and two numbers (zw). Worked out in the shader it would keep the driver busy three times as long */
let table = null; const lattice = () => { if (table) return table; const R = rng(11), d = new Float32Array(256 * 256 * 4); for (let i = 0; i < d.length; i += 4) { const a = R() * Math.PI * 2; d[i] = Math.cos(a); d[i + 1] = Math.sin(a); d[i + 2] = R(); d[i + 3] = R(); } table = new THREE.DataTexture(d, 256, 256, THREE.RGBAFormat, THREE.FloatType); table.needsUpdate = true; return table; };
/** Stands in for a skin that is not ready yet: flat, neither light nor dark. */
export const PLAIN = new THREE.DataTexture(new Uint8Array([128, 128, 128, 128]), 1, 1); PLAIN.needsUpdate = true;
/** How many skins and shaders may be in the works at the same time. Before the first picture (seats: 0) only those of the first places are, all at once. Then a few, the nearest place first.
 *  next: the place that opens next. hurry: the visitor is waiting for it, so everything it needs goes at once. */
export const oven = { seats: CAP ? 99 : 0, next: 2, hurry: true, go: () => seat() };
/** The driver works on a shader for a moment longer than it says. Whoever draws with it at once holds the picture up, by as much as a tenth of a second. So everything that is made behind the picture is left alone first. */
export const ripe = async () => { if (CAP || !oven.seats) return; for (let i = 0; i < 8 && (i < 2 || !oven.hurry); i++) await new Promise((q) => setTimeout(q, 50)); };
/** What is drawn behind the picture stands in line as well: two strips per picture, more if somebody is waiting. */
const strips = []; let drawing = false; const strip = (n) => (CAP || !oven.seats ? null : new Promise((q) => { join(strips, n, q); if (drawing) return; drawing = true; const go = () => { strips.splice(0, oven.hurry ? 6 : 2).forEach((f) => f[1]()); if (strips.length) requestAnimationFrame(go); else drawing = false; }; requestAnimationFrame(go); }));
let taken = 0; const line = [], seat = () => { while (line.length && (taken < oven.seats || (oven.hurry && line[0][0] <= oven.next))) { taken++; line.shift()[1](); } };
let carve = null;
/**
 * The skin of a material, drawn once by the graphics card when its place is built: a square that repeats, with finer
 * versions for every distance, so that grain stays calm far away and costs one look per pixel.
 * rule: GLSL with a function vec4 skin(vec2 p), p from 0 to 1 and without a seam (use rn, rf, rc). x: height, y z w: free numbers.
 * Comes back as a texture: xy slope (0.5 is flat; steep: how much slope is full), z hollow (0) to bulge (1), w the first free number.
 * keep: also returns the drawing itself (height and the three free numbers).
 */
export async function relief(r, name, rule, { size = 1024, steep = .1, hollow = 4, deep = 4, keep = false } = {}) {
  const n = who; await new Promise((q) => { join(line, n, q); seat(); });
  const how = { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 }, a = target(size, size, how), b = target(size, size, { ...how, type: THREE.UnsignedByteType });
  const draw = new Pass(name + ' skin', `${ROUND}${rule}\nvoid main(){ o = skin(v); }`, { uLat: u(lattice()) }); carve ||= new Pass('relief', `uniform sampler2D t; uniform vec4 k; void main(){ float e = 1. / k.x; vec4 c = textureLod(t, v, 0.); float x = textureLod(t, v + vec2(e, 0.), 0.).x - textureLod(t, v - vec2(e, 0.), 0.).x, y = textureLod(t, v + vec2(0., e), 0.).x - textureLod(t, v - vec2(0., e), 0.).x; float m = .5 * textureLod(t, v, k.z).x + .5 * textureLod(t, v, k.z + 1.5).x; o = vec4(vec2(x, y) * .5 * k.x * k.y * .5 + .5, .5 + (c.x - m) * k.w, c.y); }`, { t: u(null), k: u(V4()) });
  await Promise.all([draw.cook(r, a, () => { taken--; seat(); }), carve.cook(r, b)]); await draw.slowly(r, a, 256, n); await carve.slowly(r, b, 512, n, () => { carve.u.t.value = a.texture; carve.u.k.value.set(size, steep, hollow, deep); }); draw.m.dispose(); if (keep) return [b.texture, a.texture]; a.dispose(); return b.texture;
}

/* ---------------------------------------------------------------- the stir field */
export class Stir {
  constructor() {
    this.a = target(96, 64); this.b = target(96, 64);
    this.pass = new Pass('stir', `uniform sampler2D uOld; uniform vec4 uSeg; uniform vec4 uPush; uniform float uDt;
      void main(){ vec2 e = vec2(1. / 96., 1. / 64.), as = vec2(uPush.w, 1.); vec4 c = texture(uOld, v);
        vec2 avg = (texture(uOld, v + vec2(e.x, 0.)).xy + texture(uOld, v - vec2(e.x, 0.)).xy + texture(uOld, v + vec2(0., e.y)).xy + texture(uOld, v - vec2(0., e.y)).xy) * .25;
        vec2 a = uSeg.xy * as, b = uSeg.zw * as, p = v * as, ab = b - a; float t = sat(dot(p - a, ab) / max(dot(ab, ab), 1e-7)); float d = length(p - a - ab * t);
        float f = exp(-d * d / (uPush.z * uPush.z));
        c.zw += uPush.xy * f; c.zw += ((avg - c.xy) * 260. - c.xy * 34.) * uDt; c.zw *= exp(-uDt * 2.6); c.xy += c.zw * uDt; c = clamp(c, -4., 4.); o = c; }`, { uOld: u(null), uSeg: u(V4(.5, .5, .5, .5)), uPush: u(V4(0, 0, .14, 1.6)), uDt: u(1 / 60) });
    this.last = [0.5, 0.5]; G.uStir.value = this.a.texture;
  }
  /** x, y in 0..1 (y up), on: whether a hand is there. */
  step(r, dt, x, y, on, aspect) {
    const p = this.pass.u, dx = on ? x - this.last[0] : 0, dy = on ? y - this.last[1] : 0;
    p.uOld.value = this.a.texture; p.uSeg.value.set(this.last[0], this.last[1], x, y); this.last[0] = x; this.last[1] = y;
    const sp = Math.min(1, 0.09 / (Math.hypot(dx * aspect, dy) + 1e-6)); p.uPush.value.set(dx * aspect * 30 * sp, dy * 30 * sp, 0.13, aspect); p.uDt.value = Math.min(dt, 1 / 30);
    this.pass.to(r, this.b); [this.a, this.b] = [this.b, this.a]; G.uStir.value = this.a.texture;
  }
}

/* ---------------------------------------------------------------- meshes */
/** A flat grid of nx by ny cells, position.xy in 0..1. fx and fy bend the spacing. */
export function grid(nx, ny, fx = (t) => t, fy = (t) => t) {
  const g = new THREE.BufferGeometry(), p = new Float32Array((nx + 1) * (ny + 1) * 3), big = (nx + 1) * (ny + 1) > 65535, ix = new (big ? Uint32Array : Uint16Array)(nx * ny * 6); let k = 0;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { p[k++] = fx(i / nx); p[k++] = fy(j / ny); p[k++] = 0; }
  k = 0; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; ix[k++] = a; ix[k++] = a + 1; ix[k++] = b; ix[k++] = a + 1; ix[k++] = b + 1; ix[k++] = b; }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g;
}
/** Many copies of one geometry. attrs: { name: [Float32Array, size] } */
export function copies(geo, n, attrs) {
  const g = new THREE.InstancedBufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); if (geo.index) g.setIndex(geo.index); g.instanceCount = n;
  for (const k in attrs) g.setAttribute(k, new THREE.InstancedBufferAttribute(attrs[k][0], attrs[k][1])); return g;
}
/** Collects triangles by hand: surfaces given as functions of two numbers. */
export class Shape {
  constructor(extra = 1) { this.p = []; this.n = []; this.t = []; this.k = []; this.i = []; this.extra = extra; }
  /** f(u, v) -> [x, y, z], on a grid of nu by nv; k: a tag (or a function of u, v) the shader can read. */
  skin(f, nu, nv, k = 0, flip = false) { const b = this.p.length / 3; for (let j = 0; j <= nv; j++) this.row(f, nu, nv, k, flip, j); return this.knit(b, nu, nv, flip); }
  /** The same with pauses, for large ones. */
  async skinSlow(f, nu, nv, k = 0, flip = false) { const b = this.p.length / 3; for (let j = 0; j <= nv; j++) { await rest(); this.row(f, nu, nv, k, flip, j); } return this.knit(b, nu, nv, flip); }
  row(f, nu, nv, k, flip, j) {
    const e = 1e-3, F = (a, c) => f(a < 0 ? 0 : a > 1 ? 1 : a, c < 0 ? 0 : c > 1 ? 1 : c);
    for (let i = 0; i <= nu; i++) {
      const s = i / nu, t = j / nv, q = f(s, t), a = F(s + e, t), c = F(s - e, t), d = F(s, t + e), g = F(s, t - e);
      const ux = a[0] - c[0], uy = a[1] - c[1], uz = a[2] - c[2], vx = d[0] - g[0], vy = d[1] - g[1], vz = d[2] - g[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = (Math.hypot(nx, ny, nz) || 1) * (flip ? -1 : 1);
      this.p.push(q[0], q[1], q[2]); this.n.push(nx / l, ny / l, nz / l); this.t.push(s, t); this.k.push(typeof k === 'function' ? k(s, t) : k);
    }
  }
  knit(b, nu, nv, flip) {
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b + j * (nu + 1) + i, c = a + nu + 1; if (flip) this.i.push(a, c, a + 1, a + 1, c, c + 1); else this.i.push(a, a + 1, c, a + 1, c + 1, c); }
    return this;
  }
  /** A round tube along a list of points. r: radius or function of 0..1 */
  tube(pts, r, sides = 8, k = 0) {
    const L = pts.length - 1, at = (t) => { const x = t * L, i = Math.min(L - 1, Math.floor(x)), f = x - i, a = pts[i], b = pts[i + 1]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; };
    const R = typeof r === 'function' ? r : () => r, frames = []; let nrm = null;
    for (let i = 0; i <= L; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(L, i + 1)], d = V3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); if (!nrm) { nrm = V3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0); } nrm.addScaledVector(d, -nrm.dot(d)).normalize(); frames.push([d.clone(), nrm.clone(), V3().crossVectors(d, nrm)]); }
    return this.skin((s, t) => { const c = at(t), i = Math.min(L, Math.round(t * L)), [, n, b] = frames[i], a = s * Math.PI * 2, q = R(t); return [c[0] + (n.x * Math.cos(a) + b.x * Math.sin(a)) * q, c[1] + (n.y * Math.cos(a) + b.y * Math.sin(a)) * q, c[2] + (n.z * Math.cos(a) + b.z * Math.sin(a)) * q]; }, sides, L, k);
  }
  box(x, y, z, w, h, d, k = 0, r = 0) {
    const q = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], H = [w / 2, h / 2, d / 2];
    for (const n of q) { const b = this.p.length / 3, a = n.findIndex((v) => v), s = n[a], u1 = (a + 1) % 3, v1 = (a + 2) % 3; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const c = [0, 0, 0]; c[a] = s * H[a]; c[u1] = i * H[u1]; c[v1] = j * H[v1]; this.p.push(x + c[0], y + c[1], z + c[2]); this.n.push(...n); this.t.push((i + 1) / 2, (j + 1) / 2); this.k.push(k); } if (s > 0) this.i.push(b, b + 1, b + 2, b, b + 2, b + 3); else this.i.push(b, b + 2, b + 1, b, b + 3, b + 2); }
    return this;
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.t), 2)); g.setAttribute('tag', new THREE.BufferAttribute(new Float32Array(this.k), 1)); g.setIndex(new THREE.BufferAttribute(this.p.length / 3 > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), 1)); return g; }
}
let card = null; /** which graphics card the drawings go to */ export const using = (r) => { card = r; };
/** Draw something on a 2D canvas and use it as a texture. */
export function drawn(w, h, paint, { srgb = false, repeat = false } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const done = paint(c.getContext('2d', { willReadFrequently: true }), w, h);   // drawn by the processor, in our own pauses: the graphics card would stop the picture for it
  const wrap = (t) => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  if (!done?.then) return wrap(new THREE.CanvasTexture(c));
  /* large drawings take pauses, then this is a promise. They go to the graphics card strip by strip and the right way up already: in one piece they would stop the picture for a tenth of a second */
  const rest = turns(who); return done.then(async () => {
    const t = wrap(new THREE.DataTexture(null, w, h)), high = CAP ? h : Math.ceil(2 ** 18 / w), at = new THREE.Vector2(); t.source.dataReady = false; t.needsUpdate = true; card.initTexture(t);
    for (let y = 0; y < h; y += high) { await rest(); const n = Math.min(high, h - y), b = await createImageBitmap(c, 0, h - y - n, w, n, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), s = new THREE.Texture(b); t.generateMipmaps = y + high >= h; card.copyTextureToTexture(s, t, null, at.set(0, y)); b.close(); }
    return t;
  });
}
