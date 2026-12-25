/* A thin layer over WebGL2: programs with typed uniforms, a full-screen triangle, float targets. */
import { guard } from './alive.js';

/*
 * What is the power or the root of a negative number, the angle of a point that lies in the middle? The language of the shaders leaves
 * that open. One graphics chip shrugs and says 0, the next one answers "not a number", and a single such pixel eats its neighbours as
 * soon as anything blurs: the glow in PRAY made a black box of it, over half the window, on every machine but the one it was built on.
 * So every shader on the site, those of three.js included,
 *   - gets functions that mean what they look like: even powers forget the sign, roots and logarithms stop at zero, no direction is 0;
 *   - lets nothing out that is not a number, and nothing endless either.
 * node tools/same.mjs chip draws the site the way the strictest chip would.
 */
const V = ['float', 'vec2', 'vec3', 'vec4'], MORE = V.slice(1), all = (f) => V.map(f).join(''), one = (name, x) => all((v) => `highp ${v} ray_${name}(highp ${v} x){ return ${name}(${x}); } `);
const OWN = {
  pow: 'highp float ray_pow(highp float a, highp float b){ return mod(b, 2.) == 0. ? pow(abs(a), b) : pow(max(a, 0.), b); } ' + MORE.map((v) => `highp ${v} ray_pow(highp ${v} a, highp ${v} b){ return pow(max(a, 0.), b); } `).join(''),
  atan: all((v) => `highp ${v} ray_atan(highp ${v} x){ return atan(x); } `) + 'highp float ray_atan(highp float y, highp float x){ return atan(y, x == 0. && y == 0. ? 1. : x); } ' + MORE.map((v) => `highp ${v} ray_atan(highp ${v} y, highp ${v} x){ return ${v}(${[...'xyzw'].slice(0, +v[3]).map((c) => `ray_atan(y.${c}, x.${c})`)}); } `).join(''),
  sqrt: one('sqrt', 'max(x, 0.)'), inversesqrt: one('inversesqrt', 'max(x, 1e-30)'), log: one('log', 'max(x, 1e-30)'), log2: one('log2', 'max(x, 1e-30)'), asin: one('asin', 'clamp(x, -1., 1.)'), acos: one('acos', 'clamp(x, -1., 1.)'),
};
const CALL = new RegExp(`\\bconst\\b[^;(){}]*=[^;]*;|\\b(${Object.keys(OWN).join('|')})\\s*\\(`, 'g'), OUT = /\bout\s+(?:(?:highp|mediump|lowp)\s+)?(float|vec[234])\s+(\w+)\s*;/g;
const NUMBER = 'highp float ray_ok(highp float x){ highp uint b = floatBitsToUint(x) & 0x7fffffffu; return b < 0x7f800000u ? x : b > 0x7f800000u ? 0. : x > 0. ? 6e4 : -6e4; } ';
/* The shader's own main gets another name. In CATHODE RAY what a visitor types is called main as well, under a #define: there only the last one is meant */
const rename = (src, to) => { const M = /\bvoid\s+main\s*\(\s*(void)?\s*\)/g, n = [...src.matchAll(M)].length, from = /#[ \t]*define[ \t]+main\b/.test(src) ? n - 1 : 0; let i = 0; return src.replace(M, (m) => (i++ < from ? m : `void ${to}()`)); };
export const safe = (src, fragment = false) => {
  if (src.includes('ray_ok(') || src.includes(' ray_')) return src;
  const used = new Set(), modern = /^\s*#version 300 es/.test(src); src = src.replace(CALL, (m, name) => (name ? (used.add(name), `ray_${name}(`) : m));         // a constant may only be made of built-in functions
  const outs = fragment && modern ? [...src.matchAll(OUT)] : []; if (!used.size && !outs.length) return src;
  if (outs.length) { src = rename(src, 'ray_main') + `\nvoid main(){ ray_main(); ${outs.map(([, v, n]) => `${n} = ${v === 'float' ? `ray_ok(${n})` : `${v}(${[...'xyzw'].slice(0, +v[3]).map((c) => `ray_ok(${n}.${c})`)})`};`).join(' ')} }`; }
  const heads = [...src.matchAll(/^[ \t]*#[ \t]*(version|extension)\b.*$/gm)].pop(), at = heads ? heads.index + heads[0].length + 1 : 0; return src.slice(0, at) + [...used].map((n) => OWN[n]).join('') + (outs.length ? NUMBER : '') + '\n' + src.slice(at);
};

/*
 * Places and speeds need all of their 32 bits: in 16 one small step is less than the smallest number there is, and a cloth stands still.
 * Some Android phones cannot draw into a texture as fine as that, but every card can draw into whole numbers of 32 bits. There the same
 * bits are kept as a whole number, and nothing is lost. The texture says format: 'exact', and in the shaders
 *   uniform EXACT tX;   exact(tX, place)   out EXACT4 X;   X = exactly(vec4(...));
 */
const whole = (gl) => !gl.getExtension('EXT_color_buffer_float');
const BITS = '#define exact(t, c) uintBitsToFloat(texelFetch(t, c, 0))\nhighp uvec4 exactly(highp vec4 v){ highp uvec4 b = floatBitsToUint(v); return b * uvec4(lessThan(b & 0x7fffffffu, uvec4(0x7f800000u))); }\n', PLAIN = '#define exact(t, c) texelFetch(t, c, 0)\n#define exactly(v) (v)\n';
const precise = (gl, src) => { if (!/\bEXACT4?\b/.test(src)) return src; const w = whole(gl), at = /^\s*#version[^\n]*\n/.exec(src)[0].length; return src.slice(0, at) + (w ? BITS : PLAIN) + src.slice(at).replace(/\bEXACT4\b/g, w ? 'highp uvec4' : 'vec4').replace(/\bEXACT\b/g, w ? 'highp usampler2D' : 'highp sampler2D'); };
/** the shader as the card gets it */
export const final = (gl, src, fragment = false) => safe(precise(gl, src), fragment);
/* Is it the shader of a pixel or of a corner? The card knows, but asking it stops the page until everything that was sent before is done: half a second in the middle of FORAY's flight. So it is written down when the shader is made */
const kind = new WeakMap();
for (const C of [globalThis.WebGL2RenderingContext, globalThis.WebGLRenderingContext]) {
  const P = C?.prototype; if (!P || P.rayPow) continue; const { createShader, shaderSource } = P;
  P.createShader = function (type) { const s = createShader.call(this, type); if (s) kind.set(s, type); return s; };
  P.shaderSource = function (shader, src) { return shaderSource.call(this, shader, final(this, src, kind.get(shader) === this.FRAGMENT_SHADER)); }; P.rayPow = true;
}

/** The rooms mix their light in textures finer than a picture. A card that cannot draw into one would stay black: it counts as none, and the film runs */
const cards = new Set();
export const able = (gl) => { if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) throw new Error('This room needs WebGL 2.'); cards.add(gl); return gl; };
export function context(canvas, opts = {}) {
  const gl = able(canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', ...opts }));
  guard(canvas); gl.getExtension('OES_texture_float_linear'); gl.getExtension('EXT_float_blend');
  return gl;
}
export const VERT = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
export const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
out vec4 o;
`;

/*
 * Compiling a shader can take seconds, and asking for the result stops the page until it is there. So nobody asks:
 * every program starts compiling at once, side by side, and is opened when it is first used. Before that a room says
 *   await warm(gl);
 * and Stage.run() waits by itself for whatever is still cooking. Once a room runs, new programs open at once again.
 */
export const cooking = new Set();
const running = { yes: false }; export const nowRunning = () => { running.yes = true; };
const tell = (gl) => (gl.__par ??= gl.getExtension('KHR_parallel_shader_compile') || false);
/*
 * Even "are you ready?" is a question, and any question waits for everything that was sent before it, pictures above all.
 * So a fence goes in first; looking at a fence costs nothing. Only when it has come through does anybody ask.
 */
const fence = (gl) => { const f = gl.isContextLost() ? null : gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); return { gl, f, t: performance.now() }; };
const through = (d) => { if (d.f && !d.gl.isContextLost() && d.gl.getSyncParameter(d.f, d.gl.SYNC_STATUS) !== d.gl.SIGNALED && performance.now() - d.t < 6000) return false; if (d.f) { d.gl.deleteSync(d.f); d.f = null; } return true; };
const fences = new Map(), seen = new Set();
/** Has the card done all it was given up to this moment? Ask what this returns once per picture. */
export const caughtUp = () => { const all = [...cards].map(fence); return () => all.every(through); };
/** Does this page draw with the graphics card itself? Then the card can be asked how it is getting on. */
export const painted = () => cards.size > 0;
/** Is there anything to wait for: shaders that compile, or something big that was painted before the clock starts? */
export const busy = () => cooking.size + seen.size > 0;
/** True when every program made so far can be used without a wait. */
export function cooked() {
  for (const p of cooking) {
    const { gl } = p, x = tell(gl); if (p._u || !x || gl.isContextLost()) { cooking.delete(p); continue; }
    if (!p._sent) {
      let d = fences.get(gl); if (!d) { d = fence(gl); d.all = [...cooking].filter((q) => q.gl === gl); fences.set(gl, d); return false; }
      if (!through(d)) return false; fences.delete(gl); for (const q of d.all) q._sent = true; if (!p._sent) return false;
    }
    if (gl.getProgramParameter(p.p, x.COMPLETION_STATUS_KHR)) cooking.delete(p); else return false;
  }
  return true;
}
/** Wait for the programs, and then for whatever was sent while they were cooking. */
export const warm = () => new Promise((ok) => {
  const look = () => { if (!cooked()) { setTimeout(look, 12); return; } const last = [...seen].map(fence), end = () => (last.every(through) ? ok() : setTimeout(end, 8)); setTimeout(end, 0); };
  look();
});

export class Program {
  constructor(gl, fs, vs = VERT, { feedback } = {}) {
    this.gl = gl;
    const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    if (!vs.startsWith('#version')) vs = '#version 300 es\nprecision highp float;\n' + vs; if (!fs.startsWith('#version')) fs = HEAD + fs; const v = make(gl.VERTEX_SHADER, vs), f = make(gl.FRAGMENT_SHADER, fs);
    const p = (this.p = gl.createProgram());
    gl.attachShader(p, v); gl.attachShader(p, f);
    if (feedback) gl.transformFeedbackVaryings(p, feedback, gl.SEPARATE_ATTRIBS);
    gl.linkProgram(p); this._make = { v, f, vs, fs };
    if (running.yes) this._open(); else { tell(gl); cooking.add(this); seen.add(gl); }
  }
  _open() {
    const { gl, p } = this, { v, f, vs, fs } = this._make; cooking.delete(this);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const log = gl.getShaderInfoLog(v) || gl.getShaderInfoLog(f) || gl.getProgramInfoLog(p);
      const line = /ERROR: \d+:(\d+)/.exec(log)?.[1];
      const src = (gl.getShaderInfoLog(v) ? final(gl, vs) : final(gl, fs, true)).split('\n');
      throw new Error(log + (line ? '\n> ' + src.slice(Math.max(0, line - 2), +line + 1).join('\n> ') : ''));
    }
    this._u = Program.table(gl, p);
  }
  /** what a finished program wants to know, and which of it is a texture */
  static table(gl, p) {
    const all = {}; let unit = 0;
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const a = gl.getActiveUniform(p, i), name = a.name.replace('[0]', '');
      const sampler = a.type === gl.SAMPLER_2D || a.type === gl.SAMPLER_CUBE || a.type === gl.SAMPLER_3D || a.type === gl.INT_SAMPLER_2D || a.type === gl.UNSIGNED_INT_SAMPLER_2D;
      all[name] = { loc: gl.getUniformLocation(p, a.name), type: a.type, size: a.size, unit: sampler ? unit++ : -1 };
    }
    return all;
  }
  get u() { if (!this._u) this._open(); return this._u; }
  set u(v) { this._u = v; }
  use() { if (!this._u) this._open(); this.gl.useProgram(this.p); return this; }
  set(values) {
    const gl = this.gl;
    for (const k in values) {
      const u = this.u[k]; if (!u) continue; const v = values[k];
      if (u.unit >= 0) { gl.activeTexture(gl.TEXTURE0 + u.unit); gl.bindTexture(v.target || gl.TEXTURE_2D, v.tex || v); gl.uniform1i(u.loc, u.unit); continue; }
      switch (u.type) {
        case gl.FLOAT: u.size > 1 ? gl.uniform1fv(u.loc, v) : gl.uniform1f(u.loc, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, v); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, v); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(u.loc, v); break;
        case gl.INT: case gl.BOOL: u.size > 1 ? gl.uniform1iv(u.loc, v) : gl.uniform1i(u.loc, v); break;
        case gl.INT_VEC2: gl.uniform2iv(u.loc, v); break;
        case gl.FLOAT_MAT3: gl.uniformMatrix3fv(u.loc, false, v); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.loc, false, v); break;
      }
    }
    return this;
  }
}

const vaos = new WeakMap();
/** Draw the full-screen triangle into a target (or the canvas). */
export function pass(gl, prog, uniforms, target = null) {
  if (!vaos.has(gl)) vaos.set(gl, gl.createVertexArray());
  gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fb : null);
  gl.viewport(0, 0, target ? target.w : gl.drawingBufferWidth, target ? target.h : gl.drawingBufferHeight);
  gl.bindVertexArray(vaos.get(gl));
  prog.use().set(uniforms);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

const FORMATS = (gl) => ({
  rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], rgba16f: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], rgba32f: [gl.RGBA32F, gl.RGBA, gl.FLOAT],
  exact: whole(gl) ? [gl.RGBA32UI, gl.RGBA_INTEGER, gl.UNSIGNED_INT] : [gl.RGBA32F, gl.RGBA, gl.FLOAT],
  rg16f: [gl.RG16F, gl.RG, gl.HALF_FLOAT], r16f: [gl.R16F, gl.RED, gl.HALF_FLOAT], r8: [gl.R8, gl.RED, gl.UNSIGNED_BYTE], r32f: [gl.R32F, gl.RED, gl.FLOAT],
});
/*
 * The chips in iPhones and iPads cannot smooth between 32-bit numbers: a texture that asks for it is black there. So a smooth one
 * is kept in 16 bits where the card says that it cannot, and a target in 32 bits only where the card can draw into one.
 */
const has = (gl, name) => !!gl.getExtension(name), HALF = (gl) => ({ rgba32f: gl.RGBA16F, r32f: gl.R16F });
export function texture(gl, src, { w, h, format = 'rgba8', filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE, mip = false, flip = false, data = null } = {}) {
  const tex = gl.createTexture(); let [i, f, t] = FORMATS(gl)[format]; const raw = (a) => (f === gl.RGBA_INTEGER && a instanceof Float32Array ? new Uint32Array(a.buffer, a.byteOffset, a.length) : a); if (filter !== gl.NEAREST && format.endsWith('32f') && !has(gl, 'OES_texture_float_linear')) i = HALF(gl)[format];
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  if (src) gl.texImage2D(gl.TEXTURE_2D, 0, i, f, t, src); else gl.texImage2D(gl.TEXTURE_2D, 0, i, w, h, 0, f, t, raw(data));
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  if (mip) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return { tex, w: w || src?.videoWidth || src?.naturalWidth || src?.width, h: h || src?.videoHeight || src?.naturalHeight || src?.height, format, read: [f, t],
    update(s, fl = flip) { gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, fl); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); if (ArrayBuffer.isView(s)) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.w, this.h, f, t, raw(s)); else gl.texImage2D(gl.TEXTURE_2D, 0, i, f, t, s); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); if (mip) gl.generateMipmap(gl.TEXTURE_2D); } };
}
export function target(gl, w, h, opts = {}) {
  const o = { format: 'rgba16f', ...opts }; if (o.format.endsWith('32f') && !has(gl, 'EXT_color_buffer_float')) o.format = o.format.replace('32', '16'); const t = texture(gl, null, { w, h, ...o });
  t.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
  if (t.read[0] === gl.RGBA_INTEGER) gl.clearBufferuiv(gl.COLOR, 0, [0, 0, 0, 0]); else { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  t.free = () => { gl.deleteFramebuffer(t.fb); gl.deleteTexture(t.tex); };
  return t;
}
export function pingpong(gl, w, h, opts) {
  let a = target(gl, w, h, opts), b = target(gl, w, h, opts);
  return { get read() { return a; }, get write() { return b; }, swap() { [a, b] = [b, a]; }, w, h, free() { a.free(); b.free(); } };
}
export const loadImage = (src) => new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => no(new Error('missing ' + src)); i.src = src; });

/* GLSL that many rooms use */
export const GLSL = {
  hash: `
float hash11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float hash13(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 hash33(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }`,
  noise: `
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash12(i), hash12(i+vec2(1,0)), f.x), mix(hash12(i+vec2(0,1)), hash12(i+vec2(1,1)), f.x), f.y); }
float vnoise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(hash13(i), hash13(i+vec3(1,0,0)), f.x), mix(hash13(i+vec3(0,1,0)), hash13(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(hash13(i+vec3(0,0,1)), hash13(i+vec3(1,0,1)), f.x), mix(hash13(i+vec3(0,1,1)), hash13(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec2 p){ float a = .5, s = 0.; for(int i=0;i<5;i++){ s += a*vnoise(p); p = mat2(1.6,1.2,-1.2,1.6)*p; a *= .5; } return s; }
float fbm(vec3 p){ float a = .5, s = 0.; for(int i=0;i<4;i++){ s += a*vnoise(p); p = p*2.02 + 7.1; a *= .5; } return s; }`,
  tone: `
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }
vec3 srgb(vec3 c){ return mix(c*12.92, 1.055*pow(max(c, 0.), vec3(1./2.4))-.055, step(.0031308, c)); }
vec3 lin(vec3 c){ return mix(c/12.92, pow((c+.055)/1.055, vec3(2.4)), step(.04045, c)); }`,
};
