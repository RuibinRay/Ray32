/*
 * Snow crystals, grown on the graphics card. One seed of ice sits in damp air on a grid of hexagons. Water wanders
 * from cell to cell, and whatever touches ice freezes on to it. Three numbers decide the shape: how damp the air is,
 * how much water arrives from outside, how fast it spreads. (Clifford Reiter, "A local cellular model for snow crystal
 * growth", 2005.) Sixteen kinds of weather, sixteen crystals, all growing side by side while the room loads.
 */
import * as THREE from 'three';
import { Full } from '../tray/lens.js';

//              damp  arrives spread steps  first so many steps with another supply
const WEATHER = [[.50, .0001, 1.0, 604, 30, .06], [.45, .0005, 1.0, 762, 60, .05], [.55, .0015, 1.3, 355, 40, .05], [.60, .0008, 1.2, 261, 25, .08], [.65, .0020, 1.5, 167, 0, 0], [.60, .0040, 1.9, 216, 0, 0], [.50, .0012, 1.9, 331, 0, 0], [.65, .0001, 1.0, 244, 50, .03],
  [.58, .0001, 1.6, 259, 70, .012], [.90, .0120, 1.7, 56, 0, 0], [.90, .0500, 1.0, 56, 0, 0], [.70, .0300, 1.0, 167, 0, 0], [.45, .0035, 1.0, 765, 0, 0], [.65, .0035, 1.4, 218, 0, 0], [.72, .0060, 1.0, 167, 0, 0], [.50, .0030, 1.0, 602, 0, 0]];
const N = 128, MOST = 765;

const LOOK = `uniform sampler2D t; uniform vec4 A[16]; uniform vec2 B[16]; uniform float n;
const ivec2 D[6] = ivec2[6](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1), ivec2(1, -1), ivec2(-1, 1));
vec4 at(ivec2 p){ return texelFetch(t, p, 0); }`;
/* r: water less one (so the small sums stay exact), g: touches ice, b: when it froze */
const TOUCH = `${LOOK} void main(){ ivec2 p = ivec2(gl_FragCoord.xy); vec4 c = at(p); float k = step(0., c.r); for (int i = 0; i < 6; i++) k = max(k, step(0., at(p + D[i]).r)); o = vec4(c.r, k, c.b, 1.); }`;
const GROW = `${LOOK} void main(){
  ivec2 p = ivec2(gl_FragCoord.xy), k = p / ${N}, q = p % ${N}; int id = k.y * 4 + k.x; vec4 a = A[id], c = at(p); float w = a.x - 1.;
  if (n > a.w) { o = c; return; }                                          // this one is finished
  if (min(min(q.x, q.y), ${N - 1} - max(q.x, q.y)) < 1) { o = vec4(w, 0., 0., 1.); return; }     // damp air all round
  float ice = c.g, own = ice > .5 ? -1. : c.r, s = 0.; for (int i = 0; i < 6; i++) { vec4 e = at(p + D[i]); s += e.g > .5 ? -1. : e.r; }
  float r = own + a.z * .5 * (s / 6. - own); if (ice > .5) r += c.r + 1. + (n <= B[id].x ? B[id].y : a.y);
  o = vec4(r, ice, c.b > 0. ? c.b : r >= 0. ? n / a.w : 0., 1.); }`;
const SEED = `uniform vec4 A[16]; void main(){ ivec2 p = ivec2(gl_FragCoord.xy), k = p / ${N}, q = p % ${N}; float w = A[k.y * 4 + k.x].x - 1.; o = q == ivec2(${N / 2}) ? vec4(0., 1., .0001, 1.) : vec4(w, 0., 0., 1.); }`;
/* from the hexagons to a square picture: r how thick, g where it is cut, b its age, a where there is ice */
const FAIR = `uniform sampler2D t; const float H = .8660254;
vec4 cell(ivec2 k, ivec2 q){ q = clamp(q, ivec2(0), ivec2(${N - 1})); vec4 c = texelFetch(t, k * ${N} + q, 0); return c.b > 0. ? vec4(1., c.r, c.b, 1.) : vec4(0.); }
vec4 look(ivec2 k, vec2 p){ float b = p.y / H, a = p.x - b * .5; vec2 u = vec2(a, b) + ${N / 2}., f = fract(u); ivec2 q = ivec2(floor(u));     // three corners of the triangle the point lies in
  vec4 s = f.x + f.y < 1. ? cell(k, q) * (1. - f.x - f.y) + cell(k, q + ivec2(1, 0)) * f.x + cell(k, q + ivec2(0, 1)) * f.y : cell(k, q + 1) * (f.x + f.y - 1.) + cell(k, q + ivec2(1, 0)) * (1. - f.y) + cell(k, q + ivec2(0, 1)) * (1. - f.x); return s; }
void main(){ vec2 g = gl_FragCoord.xy; ivec2 k = ivec2(g) / 256; vec2 q = mod(g, 256.); vec4 s = vec4(0.);
  for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) s += look(k, ((q + (vec2(x, y) - 1.) / 3.) / 128. - 1.) * 60.);
  s /= 9.; float a = s.a, th = a > 0. ? s.g / a : 0.; float ring = a > 0. ? .5 + .5 * sin(s.b / a * 44.) : 0.; o = vec4(clamp(.30 + th * .32, 0., 1.) , ring, a > 0. ? s.b / a : 0., smoothstep(.28, .62, a)); }`;

export class Crystals {
  constructor(renderer) {
    this.r = renderer; this.f = new Full(renderer); this.n = 0; this.ready = false; const F = this.f, type = renderer.extensions.has('EXT_color_buffer_float') ? THREE.FloatType : THREE.HalfFloatType, o = { type, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false };
    this.a = new THREE.WebGLRenderTarget(N * 4, N * 4, o); this.b = new THREE.WebGLRenderTarget(N * 4, N * 4, o);
    this.sheet = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 });
    const u = { t: { value: null }, n: { value: 0 }, A: { value: WEATHER.map((w) => new THREE.Vector4(w[0], w[1], w[2], w[3])) }, B: { value: WEATHER.map((w) => new THREE.Vector2(w[4], w[5])) } }; this.u = u;
    this.mSeed = F.make(SEED, u); this.mTouch = F.make(TOUCH, u); this.mGrow = F.make(GROW, u); this.mFair = F.make(FAIR, u);
  }
  get texture() { return this.sheet.texture; }
  async warm() { const { r, f: F } = this; for (const [m, t] of [[this.mSeed, this.a], [this.mTouch, this.a], [this.mGrow, this.a], [this.mFair, this.sheet]]) { F.mesh.material = m; r.setRenderTarget(t); const p = r.compileAsync(F.scene, F.cam); r.setRenderTarget(null); await p; } this.f.run(this.mSeed, this.a); r.setRenderTarget(null); this.warmed = true; }
  /** Lets them grow a little further. True when all sixteen are done. */
  step(k = 12) {
    if (this.ready || !this.warmed) return this.ready; const { r, f: F, u } = this;
    for (let i = 0; i < k && this.n < MOST; i++) { u.n.value = ++this.n; u.t.value = this.a.texture; F.run(this.mTouch, this.b); u.t.value = this.b.texture; F.run(this.mGrow, this.a); }
    if (this.n >= MOST || this.n % 96 < k) { u.t.value = this.a.texture; F.run(this.mFair, this.sheet); }
    r.setRenderTarget(null); if (this.n >= MOST) { this.ready = true; this.a.dispose(); this.b.dispose(); } return this.ready;
  }
}
