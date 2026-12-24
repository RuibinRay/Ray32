/*
 * Smoke in two dimensions: a small fluid (velocity, pressure, a little extra swirl) that carries four things along,
 *   r  how open the mask is here        g  how deep the look goes, down to the bone
 *   b  pale smoke from the bomb         a  dark smoke that the mask gives off
 * Distances are in screen heights.
 */
import { THREE } from '../../engine/three.js';

const VS = 'in vec3 position; out vec2 v; void main(){ v = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
const PRE = 'precision highp float; precision highp sampler2D; in vec2 v; out vec4 o; uniform sampler2D A, B; uniform vec2 px; uniform float dt, asp;\n';

export class Quad {
  constructor(renderer) { this.r = renderer; this.scene = new THREE.Scene(); this.cam = new THREE.Camera(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); this.mesh = new THREE.Mesh(g); this.mesh.frustumCulled = false; this.scene.add(this.mesh); }
  mat(fs, uniforms = {}, pre = PRE) { return new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'precision highp float;\n' + VS, fragmentShader: pre + fs, uniforms: { A: { value: null }, B: { value: null }, px: { value: new THREE.Vector2() }, dt: { value: 1 / 60 }, asp: { value: 1 }, ...uniforms }, depthTest: false, depthWrite: false, toneMapped: false }); }
  /** Compile without stopping the page. */
  warm(list, target) { this.r.setRenderTarget(target); const all = list.map((m) => { this.mesh.material = m; return this.r.compileAsync(this.scene, this.cam); }); this.r.setRenderTarget(null); return Promise.all(all); }
  draw(m, target) { this.mesh.material = m; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
}

/* the window has no walls: outside it there is no pressure and no smoke, so what reaches the edge simply leaves */
const OPEN = 'float inside(vec2 u){ vec2 i = step(vec2(0.), u) * step(u, vec2(1.)); return i.x * i.y; } ';

export class Smoke {
  constructor(quad) {
    this.q = quad; this.H = 144; this.D = 400; this.asp = 0;
    const V4 = (n) => Array.from({ length: n }, () => new THREE.Vector4());
    this.m = {
      flow: quad.mat(`uniform vec4 S[6], R[6]; float n(vec2 p){ return sin(p.x * 1.7 + sin(p.y * 2.3)) * cos(p.y * 1.9 + sin(p.x * 1.3)); } uniform float T, air;
        void main(){ vec2 u = texture(A, v).xy, p = v - dt * u * vec2(1. / asp, 1.); u = texture(A, p).xy * exp(-dt * 1.35); vec4 d = texture(B, v);
          for (int i = 0; i < 6; i++) { if (R[i].x <= 0.) continue; vec2 q = (v - S[i].xy) * vec2(asp, 1.); float r2 = dot(q, q), g = exp(-r2 / (R[i].x * R[i].x)); u += S[i].zw * g * R[i].z * dt; u += q / (sqrt(r2) + .02) * R[i].y * g * dt; }
          float busy = clamp(d.b + d.a + d.r * .6, 0., 1.); vec2 w = v * vec2(asp, 1.) * 9.; float e = .02;
          vec2 c = vec2(n(w + vec2(0., e) + T * .9) - n(w - vec2(0., e) + T * .9), n(w - vec2(e, 0.) + T * .9) - n(w + vec2(e, 0.) + T * .9)) / (2. * e);
          u += c * busy * air * dt; u.y += (d.b * .30 + d.a * .42) * dt; o = vec4(clamp(u, -4., 4.), 0., 1.); }`, { S: { value: V4(6) }, R: { value: V4(6) }, T: { value: 0 }, air: { value: 0.9 } }),
      curl: quad.mat('void main(){ float a = texture(A, v + vec2(px.x, 0.)).y - texture(A, v - vec2(px.x, 0.)).y - texture(A, v + vec2(0., px.y)).x + texture(A, v - vec2(0., px.y)).x; o = vec4(a * .5); }'),
      swirl: quad.mat('void main(){ float l = abs(texture(B, v - vec2(px.x, 0.)).x), r = abs(texture(B, v + vec2(px.x, 0.)).x), t = abs(texture(B, v + vec2(0., px.y)).x), b = abs(texture(B, v - vec2(0., px.y)).x), c = texture(B, v).x; vec2 f = vec2(t - b, l - r); f /= length(f) + 1e-4; o = vec4(texture(A, v).xy + f * c * 20. * dt, 0., 1.); }'),
      div: quad.mat('void main(){ float d = texture(A, v + vec2(px.x, 0.)).x - texture(A, v - vec2(px.x, 0.)).x + texture(A, v + vec2(0., px.y)).y - texture(A, v - vec2(0., px.y)).y; o = vec4(d * .5); }'),
      jac: quad.mat(OPEN + 'float P(vec2 u){ return texture(A, u).x * inside(u); } void main(){ o = vec4((P(v + vec2(px.x, 0.)) + P(v - vec2(px.x, 0.)) + P(v + vec2(0., px.y)) + P(v - vec2(0., px.y)) - texture(B, v).x) * .25); }'),
      grad: quad.mat(OPEN + 'float P(vec2 u){ return texture(B, u).x * inside(u); } void main(){ vec2 g = vec2(P(v + vec2(px.x, 0.)) - P(v - vec2(px.x, 0.)), P(v + vec2(0., px.y)) - P(v - vec2(0., px.y))) * .5, u = texture(A, v).xy - g; u = mix(u, max(u, 0.), step(1. - px * 2., v)); u = mix(u, min(u, 0.), step(v, px * 2.)); o = vec4(u, 0., 1.); }'),   /* at the edge only outwards */
      dye: quad.mat(`${OPEN}uniform vec4 brush, from, puff, decay; uniform float ash;
        float seg(vec2 p, vec2 a, vec2 b){ vec2 d = b - a; float h = clamp(dot(p - a, d) / max(dot(d, d), 1e-6), 0., 1.); return length(p - a - d * h); }
        void main(){ vec2 s = vec2(asp, 1.), u = texture(B, v).xy; vec2 past = v - dt * u / s; vec4 far = texture(A, past) * inside(past), near = texture(A, v - dt * u * .22 / s); vec4 c = vec4(near.rg, far.ba) * exp(-decay * dt);
          float d = seg(v * s, from.xy * s, brush.xy * s), was = c.r;
          if (brush.z > 0.) { float k = smoothstep(brush.z * 1.12, brush.z * .62, d); c.r = max(c.r, mix(c.r, 1.12, k)); float k2 = smoothstep(brush.w * 1.1, brush.w * .60, d); c.g = max(c.g, mix(c.g, 1.12, k2)); }
          c.a += ash * dt * smoothstep(.10, .5, c.r) * smoothstep(1.02, .55, c.r) * 1.9;
          if (puff.w > 0.) { vec2 q = (v - puff.xy) * s; c.b += puff.w * dt * exp(-dot(q, q) / (puff.z * puff.z)); }
          o = clamp(c, 0., 3.); }`, { brush: { value: new THREE.Vector4() }, from: { value: new THREE.Vector4() }, puff: { value: new THREE.Vector4() }, decay: { value: new THREE.Vector4(1.5, 2.2, 0.8, 1.7) }, ash: { value: 1 } }),
    };
  }
  resize(asp) {
    if (Math.abs(asp - this.asp) < 0.01) return; this.asp = asp; for (const t of this.all || []) t.dispose();
    const mk = (h) => new THREE.WebGLRenderTarget(Math.round(h * asp), h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
    this.u = [mk(this.H), mk(this.H)]; this.p = [mk(this.H), mk(this.H)]; this.c = mk(this.H); this.dv = mk(this.H); this.d = [mk(this.D), mk(this.D)]; this.all = [...this.u, ...this.p, this.c, this.dv, ...this.d];
    const r = this.q.r, old = r.getClearAlpha(); r.setClearColor(0x000000, 0); for (const t of this.all) { r.setRenderTarget(t); r.clear(); } r.setClearColor(0x000000, old);
    for (const k in this.m) { const u = this.m[k].uniforms; u.px.value.set(1 / this.u[0].width, 1 / this.u[0].height); u.asp.value = asp; }
  }
  /** push: [{ x, y, vx, vy, r, burst }] in uv; brush: { x, y, px, py, open, deep } radii in screen heights; puff: { x, y, r, amount } */
  step(dt, t, { push = [], brush, puff, decay }) {
    const { m, q } = this, go = (name, A, B, to) => { const u = m[name].uniforms; u.A.value = A?.texture || null; u.B.value = B?.texture || null; u.dt.value = dt; q.draw(m[name], to); };
    const f = m.flow.uniforms; f.T.value = t; for (let i = 0; i < 6; i++) { const s = push[i]; if (s) { f.S.value[i].set(s.x, s.y, s.vx || 0, s.vy || 0); f.R.value[i].set(s.r, s.burst || 0, s.k ?? 1, 0); } else f.R.value[i].set(0, 0, 0, 0); }
    go('flow', this.u[0], this.d[0], this.u[1]); this.u.reverse(); go('curl', this.u[0], null, this.c); go('swirl', this.u[0], this.c, this.u[1]); this.u.reverse(); go('div', this.u[0], null, this.dv);
    for (let i = 0; i < (this.jac || 14); i++) { go('jac', this.p[0], this.dv, this.p[1]); this.p.reverse(); } go('grad', this.u[0], this.p[0], this.u[1]); this.u.reverse();
    const d = m.dye.uniforms; if (brush) { d.brush.value.set(brush.x, brush.y, brush.open, brush.deep); d.from.value.set(brush.px, brush.py, 0, 0); } else d.brush.value.set(0, 0, 0, 0); if (puff) d.puff.value.set(puff.x, puff.y, puff.r, puff.amount); else d.puff.value.w = 0; if (decay) d.decay.value.set(...decay);
    go('dye', this.d[0], this.u[0], this.d[1]); this.d.reverse(); return this.d[0].texture;
  }
}
