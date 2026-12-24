/*
 * The camera the model is photographed with: a long lens, wide open. The picture is drawn once with how far out of
 * focus each point is, then blurred in discs like glass does it, then the bright parts bleed, then it is developed.
 */
import * as THREE from 'three';
import { AGX } from './agx.js';

export class Full {
  constructor(renderer) { this.r = renderer; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); this.mesh = new THREE.Mesh(g); this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh); }
  make(fs, uniforms) { return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `layout(location = 0) out vec4 o;\n${fs}`, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending }); }
  run(mat, target) { this.mesh.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  /** For a picture that is made once: compiled on the side, then drawn. */
  async once(fs, uniforms, target) { const m = this.make(fs, uniforms), s = new THREE.Scene(); s.add(new THREE.Mesh(this.mesh.geometry, m)); this.r.setRenderTarget(target); const p = this.r.compileAsync(s, this.cam); this.r.setRenderTarget(null); await p; this.run(m, target); this.r.setRenderTarget(null); m.dispose(); }
}

const HALF = `uniform sampler2D t; uniform vec2 px;
void main(){ vec2 u = gl_FragCoord.xy * px; vec4 a = texture(t, u + px * vec2(-.25, -.25)), b = texture(t, u + px * vec2(.25, -.25)), c = texture(t, u + px * vec2(-.25, .25)), d = texture(t, u + px * vec2(.25, .25));
  float m = min(min(a.a, b.a), min(c.a, d.a)); if (m > -.0015) m = max(max(a.a, b.a), max(c.a, d.a)); vec4 w = abs(vec4(a.a, b.a, c.a, d.a)) + 2e-4;   // what is sharp must not lend its colour to what is soft
  o = vec4((a.rgb * w.x + b.rgb * w.y + c.rgb * w.z + d.rgb * w.w) / dot(w, vec4(1.)), m); }`;
const DISC = `uniform sampler2D t; uniform vec2 px; uniform float H, step_, most;
void main(){
  vec2 u = gl_FragCoord.xy * px; vec4 c = textureLod(t, u, 0.); float own = abs(c.a) * H; vec3 s = c.rgb; float n = 1., spill = 0.;
  ivec2 g = ivec2(gl_FragCoord.xy) % 3; float turn = float((g.x * 2 + g.y * 5 + g.x * g.y) % 9) / 9., r = step_ * (.62 + .7 * turn);   // nine neighbours look at nine different places, FILL puts them together
  for (float a = turn * 6.2831853; r < most; a += 2.39996323) {
    vec4 q = textureLod(t, u + vec2(cos(a), sin(a)) * px * r, 0.); float k = abs(q.a) * H; if (q.a > c.a) k = min(k, own * 2.);
    float m = smoothstep(r - .7, r + .7, k); s += mix(s / n, q.rgb, m); if (q.a < c.a - .002) spill += m; n += 1.; r += step_ / r;
  }
  o = vec4(s / n, clamp(max(smoothstep(.35, 1.4, own), spill / n * 2.4), 0., 1.));
}`;
const FILL = `uniform sampler2D t; uniform vec2 px;
void main(){ vec2 u = gl_FragCoord.xy * px; vec4 s = vec4(0.); float n = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec4 q = textureLod(t, u + vec2(x, y) * px, 0.); float w = .03 + q.a; s += vec4(q.rgb * w, q.a); n += w; } o = vec4(s.rgb / n, s.a / 9.); }`;
const DOWN = `uniform sampler2D t; uniform vec2 px; uniform float first;
vec3 g(vec2 u){ return texture(t, u).rgb; }
void main(){ vec2 u = gl_FragCoord.xy * px, d = px * .5; vec3 c = g(u) * .25 + (g(u + d * vec2(-1., -1.)) + g(u + d * vec2(1., -1.)) + g(u + d * vec2(-1., 1.)) + g(u + d)) * .125 + (g(u + d * vec2(-2., 0.)) + g(u + d * vec2(2., 0.)) + g(u + d * vec2(0., -2.)) + g(u + d * vec2(0., 2.))) * .0625;
  if (first > 0.) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.75, 2.2, l); c = min(c, 9.); } o = vec4(c, 1.); }`;
const UP = `uniform sampler2D t, below; uniform vec2 px; uniform float k;
void main(){ vec2 u = gl_FragCoord.xy * px, d = px * .9; vec3 c = texture(t, u + vec2(-d.x, 0.)).rgb + texture(t, u + vec2(d.x, 0.)).rgb + texture(t, u + vec2(0., -d.y)).rgb + texture(t, u + vec2(0., d.y)).rgb + texture(t, u).rgb * 2.; o = vec4(c / 6. * k + texture(below, u).rgb, 1.); }`;
const LAST = `uniform sampler2D t, soft, glow; uniform vec2 px; uniform float bloom, ev, dof; ${AGX}
float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){ vec2 u = gl_FragCoord.xy * px; vec4 c = texture(t, u), b = texture(soft, u); vec3 x = mix(c.rgb, b.rgb, b.a * dof); x += texture(glow, u).rgb * bloom; o = vec4(agx(x * ev) + (h(gl_FragCoord.xy) - .5) / 255., 1.); }`;

export class Lens {
  constructor(renderer, samples = 4) {
    this.r = renderer; this.back = new THREE.Color(); this.full = new Full(renderer); this.samples = samples; this.dof = true; this.bloom = .1; this.ev = 1; const F = this.full, v2 = () => ({ value: new THREE.Vector2() }), t = () => ({ value: null });
    this.mHalf = F.make(HALF, { t: t(), px: v2() }); this.mDisc = F.make(DISC, { t: t(), px: v2(), H: { value: 1 }, step_: { value: 1.3 }, most: { value: 12 } });
    this.mFill = F.make(FILL, { t: t(), px: v2() }); this.mDown = F.make(DOWN, { t: t(), px: v2(), first: { value: 0 } }); this.mUp = F.make(UP, { t: t(), below: t(), px: v2(), k: { value: 1 } }); this.mLast = F.make(LAST, { t: t(), soft: t(), glow: t(), px: v2(), bloom: { value: .1 }, ev: { value: 1 }, dof: { value: 1 } });
    this.w = 0;
  }
  /** Lets the card compile all of it side by side before the first picture. */
  async warm() {
    const { r, full: F } = this, all = [this.mHalf, this.mDisc, this.mFill, this.mDown, this.mUp, this.mLast]; for (const m of all) { F.mesh.material = m; r.setRenderTarget(m === this.mLast ? null : this.half); r.compile(F.scene, F.cam); }
    for (const m of all) { F.mesh.material = m; r.setRenderTarget(m === this.mLast ? null : this.half); await r.compileAsync(F.scene, F.cam); } r.setRenderTarget(null);
  }
  size(w, h) {
    if (this.w === w && this.h === h) return; this.free(); this.w = w; this.h = h; const o = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }, rt = (a, b, e) => new THREE.WebGLRenderTarget(Math.max(1, a), Math.max(1, b), { ...o, ...e }), k = (n) => [Math.ceil(w / n), Math.ceil(h / n)];
    this.main = rt(w, h, { depthBuffer: true, samples: this.samples }); this.half = rt(...k(2)); this.soft = rt(...k(2)); this.mDisc.uniforms.most.value = Math.min(16, this.half.height * .0165 + 1); this.mDisc.uniforms.step_.value = this.samples > 2 ? 1.25 : 2.1; this.d = [4, 8, 16, 32, 64].map((n) => rt(...k(n))); this.u = [4, 8, 16, 32].map((n) => rt(...k(n)));
  }
  free() { for (const x of [this.main, this.half, this.soft, ...(this.d || []), ...(this.u || [])]) x?.dispose(); }
  draw(scene, camera, bg) {
    const { r, full: F } = this; r.setRenderTarget(this.main); r.setClearColor(this.back.setRGB(bg.x / .01, bg.y / .01, bg.z / .01), .01);   /* three multiplies by alpha, which here says how soft */ r.clear(); r.render(scene, camera);
    let m = this.mHalf.uniforms; m.t.value = this.main.texture; m.px.value.set(1 / this.half.width, 1 / this.half.height); F.run(this.mHalf, this.half);
    m = this.mDisc.uniforms; m.t.value = this.half.texture; m.px.value.set(1 / this.half.width, 1 / this.half.height); m.H.value = this.half.height; F.run(this.mDisc, this.soft);
    m = this.mFill.uniforms; m.t.value = this.soft.texture; m.px.value.set(1 / this.half.width, 1 / this.half.height); F.run(this.mFill, this.half);
    if (this.bloom > .001) {
      m = this.mDown.uniforms; let src = this.half; this.d.forEach((q, i) => { m.t.value = src.texture; m.px.value.set(1 / q.width, 1 / q.height); m.first.value = i ? 0 : 1; F.run(this.mDown, q); src = q; });
      m = this.mUp.uniforms; for (let i = 3; i >= 0; i--) { const q = this.u[i]; m.t.value = src.texture; m.below.value = this.d[i].texture; m.px.value.set(1 / q.width, 1 / q.height); m.k.value = .9; F.run(this.mUp, q); src = q; }
    }
    m = this.mLast.uniforms; m.t.value = this.main.texture; m.soft.value = this.half.texture; m.glow.value = this.u[0].texture; m.px.value.set(1 / this.w, 1 / this.h); m.bloom.value = this.bloom > .001 ? this.bloom : 0; m.ev.value = this.ev; F.run(this.mLast, null);
  }
}
