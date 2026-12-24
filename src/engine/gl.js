/* A thin layer over WebGL2: programs with typed uniforms, a full-screen triangle, float targets. */

/*
 * A power of a negative number is undefined. One graphics card shrugs and squares it, the next one answers "not a number",
 * and a single such pixel is black and eats its neighbours as soon as anything blurs. So every shader on the site, those of
 * three.js included, gets a power that means what it looks like: even ones forget the sign, all others stop at zero.
 */
const POW = 'highp float rayPow(highp float a, highp float b){ return mod(b, 2.) == 0. ? pow(abs(a), b) : pow(max(a, 0.), b); } ' + ['vec2', 'vec3', 'vec4'].map((v) => `highp ${v} rayPow(highp ${v} a, highp ${v} b){ return pow(max(a, 0.), b); } `).join('') + '\n';
export const safe = (src) => {
  if (!/\bpow\s*\(/.test(src) || src.includes('rayPow')) return src;
  src = src.replace(/\bconst\b[^;]*;|\bpow\s*\(/g, (m) => (m[0] === 'c' ? m : 'rayPow('));         // a constant may only be made of built-in functions
  const heads = [...src.matchAll(/^[ \t]*#[ \t]*(version|extension)\b.*$/gm)].pop(), at = heads ? heads.index + heads[0].length + 1 : 0; return src.slice(0, at) + POW + src.slice(at);
};
for (const C of [globalThis.WebGL2RenderingContext, globalThis.WebGLRenderingContext]) { const P = C?.prototype; if (!P || P.rayPow) continue; const real = P.shaderSource; P.shaderSource = function (shader, src) { return real.call(this, shader, safe(src)); }; P.rayPow = true; }

export function context(canvas, opts = {}) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', ...opts });
  if (!gl) throw new Error('This room needs WebGL 2.');
  gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_float_linear'); gl.getExtension('EXT_float_blend');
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
    const v = make(gl.VERTEX_SHADER, vs.startsWith('#version') ? vs : '#version 300 es\nprecision highp float;\n' + vs), f = make(gl.FRAGMENT_SHADER, fs.startsWith('#version') ? fs : HEAD + fs);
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
      const src = (gl.getShaderInfoLog(v) ? vs : fs.startsWith('#version') ? fs : HEAD + fs).split('\n');
      throw new Error(log + (line ? '\n> ' + src.slice(Math.max(0, line - 2), +line + 1).join('\n> ') : ''));
    }
    this._u = {}; let unit = 0;
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const a = gl.getActiveUniform(p, i), name = a.name.replace('[0]', '');
      const sampler = a.type === gl.SAMPLER_2D || a.type === gl.SAMPLER_CUBE || a.type === gl.SAMPLER_3D || a.type === gl.INT_SAMPLER_2D || a.type === gl.UNSIGNED_INT_SAMPLER_2D;
      this._u[name] = { loc: gl.getUniformLocation(p, a.name), type: a.type, size: a.size, unit: sampler ? unit++ : -1 };
    }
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
  rg16f: [gl.RG16F, gl.RG, gl.HALF_FLOAT], r16f: [gl.R16F, gl.RED, gl.HALF_FLOAT], r8: [gl.R8, gl.RED, gl.UNSIGNED_BYTE], r32f: [gl.R32F, gl.RED, gl.FLOAT],
});
export function texture(gl, src, { w, h, format = 'rgba8', filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE, mip = false, flip = false, data = null } = {}) {
  const tex = gl.createTexture(); const [i, f, t] = FORMATS(gl)[format];
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  if (src) gl.texImage2D(gl.TEXTURE_2D, 0, i, f, t, src); else gl.texImage2D(gl.TEXTURE_2D, 0, i, w, h, 0, f, t, data);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  if (mip) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return { tex, w: w || src?.videoWidth || src?.naturalWidth || src?.width, h: h || src?.videoHeight || src?.naturalHeight || src?.height, format,
    update(s, fl = flip) { gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, fl); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); if (ArrayBuffer.isView(s)) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.w, this.h, f, t, s); else gl.texImage2D(gl.TEXTURE_2D, 0, i, f, t, s); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); if (mip) gl.generateMipmap(gl.TEXTURE_2D); } };
}
export function target(gl, w, h, opts = {}) {
  const t = texture(gl, null, { w, h, format: 'rgba16f', ...opts });
  t.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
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
