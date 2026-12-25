/*
 * R, a glass A, and Y on a dark table. A white beam is split by the A the way glass really does it:
 * the beam is cut into 88 wavelengths, each one bent by Snell's law with its own refractive index, partly reflected
 * by Fresnel's equations, and followed until too little of it is left to see. Units: the letters are 100 high, y up.
 */
import { THREE, glyphShape } from '../engine/three.js';
import { layout } from '../glyphs.js';
import { clamp, damp, lerp, smooth } from '../engine/math.js';

const TRI = [[0, 0], [108, 0], [54, 100]];                       // the A, counter-clockwise
const LAMBDAS = 88, MAXQ = 2600;

/* CIE 1931 colour matching, the multi-lobe fit by Wyman, Sloan and Shirley (2013), to linear sRGB */
const g = (x, m, a, b) => { const t = (x - m) * (x < m ? a : b); return Math.exp(-0.5 * t * t); };
const wave = (l) => {
  const X = 0.362 * g(l, 442, .0624, .0374) + 1.056 * g(l, 599.8, .0264, .0323) - 0.065 * g(l, 501.1, .049, .0382);
  const Y = 0.821 * g(l, 568.8, .0213, .0247) + 0.286 * g(l, 530.9, .0613, .0322), Z = 1.217 * g(l, 437, .0845, .0278) + 0.681 * g(l, 459, .0385, .0725);
  return [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.204 * Y + 1.057 * Z];
};
const BANDS = Array.from({ length: LAMBDAS }, (_, i) => { const u = (i + 0.5) / LAMBDAS, l = 672 - u * 262; return { u, l, c: wave(l), n: 1.482 + 0.335 * u ** 1.18 }; });
{ const s = [0, 0, 0]; for (const b of BANDS) b.c.forEach((v, k) => (s[k] += v)); for (const b of BANDS) b.c = b.c.map((v, k) => v / s[k]); }

const EDGE = TRI.map((p, i) => { const q = TRI[(i + 1) % 3], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy); return { p, dx, dy, nx: dy / L, ny: -dx / L }; }); // outward normals
/** First edge a ray meets. inside: ignore edges facing the wrong way. */
function meet(x, y, dx, dy, inside) {
  let best = null;
  for (let i = 0; i < 3; i++) {
    const e = EDGE[i], f = dx * e.nx + dy * e.ny; if (inside ? f <= 1e-6 : f >= -1e-6) continue;
    const det = dx * -e.dy + dy * e.dx; if (Math.abs(det) < 1e-9) continue;
    const ax = e.p[0] - x, ay = e.p[1] - y, t = (ax * -e.dy + ay * e.dx) / det, s = (dx * ay - dy * ax) / det;
    if (t > 1e-5 && s >= -1e-6 && s <= 1 + 1e-6 && (!best || t < best.t)) best = { t, i, f };
  }
  return best;
}
const fresnel = (ci, ct, n1, n2) => { const s = (n1 * ci - n2 * ct) / (n1 * ci + n2 * ct), p = (n1 * ct - n2 * ci) / (n1 * ct + n2 * ci); return (s * s + p * p) / 2; };

export class Prism {
  constructor(renderer) {
    this.r = renderer; this.angle = 0.38; this.flip = 1; this.first = Infinity; this.front = Infinity; this.reach = 900; this.exit = { x: 80, y: 52, red: -0.25, violet: -0.75 };
    const w = layout('RAY'), A = w.items[1].x; this.word = w; this.ax = A;
    this.cx = this.at = w.width / 2 - A; this.view = { x: this.cx, y: 50, k: 1 };
    this.pos = new Float32Array(MAXQ * 4 * 3); this.col = new Float32Array(MAXQ * 4 * 3); this.q = 0;
    const geo = (this.geo = new THREE.BufferGeometry()); const idx = new Uint16Array(MAXQ * 6);
    for (let i = 0; i < MAXQ; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.uView = { value: new THREE.Vector4() }; this.uLight = { value: null }; this.uGlow = { value: null }; this.uRes = { value: new THREE.Vector2(1, 1) }; this.uT = { value: 0 }; this.uDim = { value: 1 };
    const VIEW = 'uniform vec4 uView; vec4 place(vec2 p){ return vec4((p - uView.xy) * uView.zw, 0., 1.); }';
    const mk = (vs, fs, extra = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'precision highp float;\n' + vs, fragmentShader: 'precision highp float; out vec4 o;\n' + fs, depthTest: false, depthWrite: false, uniforms: { uView: this.uView, uLight: this.uLight, uGlow: this.uGlow, uRes: this.uRes, uT: this.uT, uDim: this.uDim, ...extra.uniforms }, ...Object.fromEntries(Object.entries(extra).filter(([k]) => k !== 'uniforms')) });

    this.rays = new THREE.Mesh(geo, mk(`in vec3 position, color; out vec3 vC; out float vS; ${VIEW} void main(){ vC = color; vS = position.z; gl_Position = place(position.xy); }`,
      'in vec3 vC; in float vS; void main(){ float w = step(1.5, vS), s = vS - 2. * w, h = mix(.5, .16, w), e = smoothstep(0., h, s) * smoothstep(1., 1. - h, s) * mix(1.36, 1., w); o = vec4(vC * e, 1.); }',
      { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide }));
    this.rays.frustumCulled = false; this.lightScene = new THREE.Scene(); this.lightScene.add(this.rays); this.cam = new THREE.Camera();

    /* the picture: table, letters, glass */
    const SURF = `uniform sampler2D uLight, uGlow; uniform vec2 uRes; uniform float uT, uDim;
      float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      vec3 fit(vec3 c){ float m = min(c.r, min(c.g, c.b)); return max(c - min(m, 0.) * .55, 0.); }
      vec3 light(){ return fit(texture(uLight, gl_FragCoord.xy / uRes).rgb); } vec3 glow(){ return fit(texture(uGlow, gl_FragCoord.xy / uRes).rgb); }
      vec3 show(vec3 c){ c *= uDim; float m = max(c.r, max(c.g, c.b)), t = 1. - exp(-m * 1.35); vec3 hue = c / max(m, 1e-5) * t, sep = 1. - exp(-c * 1.35); c = mix(hue, sep, .55); return pow(c, vec3(1. / 2.2)) + (h(gl_FragCoord.xy + fract(uT) * 71.) - .5) / 220.; }`;
    const VS = `in vec3 position; out vec2 vP; ${VIEW} void main(){ vP = position.xy; gl_Position = place(position.xy); }`;
    this.scene = new THREE.Scene();
    const add = (geom, mat, z) => { const m = new THREE.Mesh(geom, mat); m.frustumCulled = false; m.renderOrder = z; this.scene.add(m); return m; };
    add(new THREE.PlaneGeometry(9000, 9000), mk(VS, `in vec2 vP; ${SURF} void main(){ float n = h(floor(vP * 5.)) * .5 + h(floor(vP * 11.)) * .5; vec3 L = light(); vec3 c = L * (1.9 + .5 * n) + glow() * .26 + vec3(.0016, .0017, .0022); o = vec4(show(c), 1.); }`), 0);
    const letter = (ch, x) => { const geom = new THREE.ShapeGeometry(glyphShape(w.items[ch].d), 48); geom.translate(x, 100, 0); return geom; };
    const LET = `in vec2 vP; ${SURF} uniform float uBase; void main(){ vec3 L = light(), G = glow(); vec3 c = L * 6.5 + G * 3.4 + vec3(uBase) * (1. + .3 * (vP.y / 100.)); o = vec4(show(c), 1.); }`;
    this.uBase = { value: 0.05 };
    add(letter(0, w.items[0].x - A), mk(VS, LET, { uniforms: { uBase: this.uBase } }), 1); add(letter(2, w.items[2].x - A), mk(VS, LET, { uniforms: { uBase: this.uBase } }), 1);
    const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRI.flatMap((p) => [...p, 0])), 3));
    add(tri, mk(VS, `in vec2 vP; ${SURF} uniform vec4 uView;
      float ln(vec2 p, vec2 a, vec2 b){ vec2 d = normalize(b - a); return dot(p - a, vec2(-d.y, d.x)); }
      void main(){
        float d0 = ln(vP, vec2(0.), vec2(108., 0.)), d1 = ln(vP, vec2(108., 0.), vec2(54., 100.)), d2 = ln(vP, vec2(54., 100.), vec2(0.));
        float d = min(d0, min(d1, d2)), px = 1. / (uView.w * uRes.y * .5);
        vec3 L = light(), G = glow();
        /* ground edges catch light, the bevel mirrors a dim window, the body is almost nothing */
        float rim = smoothstep(px * 1.6, px * .4, abs(d - px)), bevel = smoothstep(5.2, 4.9, d) * smoothstep(0., 1., d);
        float side = d == d2 ? 1. : d == d1 ? .42 : .16;
        float line = smoothstep(px * 1.4, 0., abs(d - 5.05));
        vec3 c = L * 2.6 + G * .5 + vec3(.010, .0115, .014);
        c += bevel * (vec3(.05, .056, .066) * side * (1.2 + .6 * vP.y / 100.) + G * 1.6 + L * .5);
        c += line * (vec3(.09) * side + G * 1.2) + rim * (vec3(.55, .58, .62) * (.35 + .65 * side) + G * 5. + L * 1.5);
        o = vec4(show(c), 1.);
      }`), 2);

    /* soft glow: quarter size, two blurs */
    this.fs = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.fs.frustumCulled = false; this.fsScene = new THREE.Scene(); this.fsScene.add(this.fs);
    this.blur = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, vertexShader: 'in vec3 position; out vec2 v; void main(){ v = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'precision highp float; in vec2 v; out vec4 o; uniform sampler2D t; uniform vec2 d; void main(){ vec3 s = vec3(0.); float w = 0.; for (int i = -10; i <= 10; i++) { float k = exp(-float(i * i) / 42.); s += min(max(texture(t, v + d * float(i)).rgb, 0.), 6.) * k; w += k; } o = vec4(s / w, 1.); }' });
    const rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.light = rt({ samples: 4 }); this.g1 = rt(); this.g2 = rt(); this.g3 = rt(); this.g4 = rt();
    this.uLight.value = this.light.texture; this.uGlow.value = this.g3.texture;
  }

  /** low: the height the word is centred in, see Enfilade. left: where the word begins, in pixels; css/home.css knows (#dawn) */
  resize(w, h, pr, low = h, left) {
    this.w = w; this.h = h; this.low = low; const W = Math.max(1, Math.round(w * pr)), H = Math.max(1, Math.round(h * pr)); this.uRes.value.set(W, H); this.light.setSize(W, H);
    for (const g of [this.g1, this.g2]) g.setSize(Math.ceil(W / 4), Math.ceil(H / 4)); for (const g of [this.g3, this.g4]) g.setSize(Math.ceil(W / 10), Math.ceil(H / 10));
    this.portrait = h > w; this.fit = this.portrait ? (w * 0.88) / this.word.width : Math.min((w * 0.74) / this.word.width, (low * 0.46) / 100);
    this.at = left === undefined ? this.cx : (w / 2 - left) / this.fit - this.ax;
  }

  quad(a0, b0, b1, a1, c, k, z = 0) {
    if (this.q >= MAXQ) return; const i = this.q++ * 12, P = this.pos, C = this.col;
    P[i] = a0[0]; P[i + 1] = a0[1]; P[i + 2] = z; P[i + 3] = b0[0]; P[i + 4] = b0[1]; P[i + 5] = z + 1; P[i + 6] = b1[0]; P[i + 7] = b1[1]; P[i + 8] = z + 1; P[i + 9] = a1[0]; P[i + 10] = a1[1]; P[i + 11] = z;
    for (let v = 0; v < 4; v++) { C[i + v * 3] = c[0] * k; C[i + v * 3 + 1] = c[1] * k; C[i + v * 3 + 2] = c[2] * k; }
  }
  /** Follow a strip of light with edges a and b. Splits it when its edges meet different faces. gone: how far this light has travelled. */
  strip(a, b, dx, dy, inside, band, k, width, depth, split, gone = 0) {
    if (k < 0.012 || depth > 6 || this.q > MAXQ - 8 || gone >= this.front) return;
    const ha = meet(a[0], a[1], dx, dy, inside), hb = meet(b[0], b[1], dx, dy, inside), c = band.c;
    if ((ha?.i ?? -1) !== (hb?.i ?? -1)) {
      if (split > 5) return; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      this.strip(a, m, dx, dy, inside, band, k, width / 2, depth, split + 1, gone); this.strip(m, b, dx, dy, inside, band, k, width / 2, depth, split + 1, gone); return;
    }
    const perp = Math.abs((b[0] - a[0]) * -dy + (b[1] - a[1]) * dx), amp = k * Math.min(6, width / Math.max(perp, 1e-3));
    const left = this.front - gone;
    if (!ha) { const F = Math.min(1400, left); this.quad(a, b, [b[0] + dx * F, b[1] + dy * F], [a[0] + dx * F, a[1] + dy * F], c, amp); if (inside === null) return; return; }
    const ta = Math.min(ha.t, left), tb = Math.min(hb.t, left), pa = [a[0] + dx * ta, a[1] + dy * ta], pb = [b[0] + dx * tb, b[1] + dy * tb]; this.quad(a, b, pb, pa, c, amp);
    const e = EDGE[ha.i], sgn = inside ? 1 : -1, nx = e.nx * sgn, ny = e.ny * sgn, ci = dx * nx + dy * ny, n1 = inside ? band.n : 1, n2 = inside ? 1 : band.n, eta = n1 / n2, s2 = eta * eta * (1 - ci * ci);
    const rx = dx - 2 * ci * nx, ry = dy - 2 * ci * ny;
    if (s2 >= 1) { this.strip(pa, pb, rx, ry, inside, band, k, width, depth + 1, split, gone); return; }
    const ct = Math.sqrt(1 - s2), R = fresnel(ci, ct, n1, n2), tx = eta * dx + (ct - eta * ci) * nx, ty = eta * dy + (ct - eta * ci) * ny;
    gone += (ha.t + hb.t) / 2;
    if (inside && depth === 1) { const m = Math.atan2(ty, tx); if (band.u < 0.02) { this.exit.x = pa[0]; this.exit.y = pa[1]; this.exit.red = m; } if (band.u > 0.97) this.exit.violet = m; }
    this.strip(pa, pb, tx, ty, !inside, band, k * (1 - R), width, depth + 1, split, gone); this.strip(pa, pb, rx, ry, inside, band, k * R, width, depth + 1, split, gone);
  }

  /** angle: direction the beam travels in, radians, 0 is to the right. first: how far the first light has come since it left the lamp. */
  trace(angle, width = 2.6) {
    this.q = 0; const dx = Math.cos(angle), dy = Math.sin(angle), T = [51, 54], F = 900, nx = -dy, ny = dx, h = width / 2;
    const o = [T[0] - dx * F, T[1] - dy * F], a = [o[0] + nx * h, o[1] + ny * h], b = [o[0] - nx * h, o[1] - ny * h];
    const ha = meet(...a, dx, dy, false), hb = meet(...b, dx, dy, false), full = Math.min(ha?.t ?? 2 * F, hb?.t ?? 2 * F) - 1.5; this.reach = full; const t = Math.min(full, Math.max(0, this.first));
    /* where the beam comes into the picture, whatever shape the window has */
    if (this.k) this.enter = Math.max(0, Math.min(full, Math.max((this.view.x - this.w / 2 / this.k - o[0]) / dx, dy > 1e-3 ? (this.view.y - this.h / 2 / this.k - o[1]) / dy : 0)));
    this.front = this.first - full;
    const a1 = [a[0] + dx * t, a[1] + dy * t], b1 = [b[0] + dx * t, b[1] + dy * t]; this.quad(a, b, b1, a1, [1, 1, 1], 1, 2);
    for (const band of BANDS) this.strip(a1, b1, dx, dy, false, band, 1, width, 0, 0);
  }

  /** p: 0 the word, 1 nose against the colours. */
  update(dt, t, pointer, p) {
    this.uT.value = t;
    let want = 0.365 + Math.sin(t * 0.42) * 0.035;
    if (pointer && p < 0.02) { const gx = (pointer.x - this.w / 2) / this.k + this.view.x, gy = this.view.y - (pointer.y - this.h / 2) / this.k, dx = 51 - gx, dy = 54 - gy; if (Math.hypot(dx, dy) > 26) want = Math.atan2(dy, dx); else want = this.angle; }
    let d = want - this.angle; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; this.angle += d * (1 - Math.exp(-dt * (p < 0.02 ? 7 : 5)));
    this.trace(this.angle, lerp(2.6, 3.4, p));
    const e = this.exit, mid = (e.red + e.violet) / 2, z = smooth(0, 1, p), far = 34; const fx = e.x + Math.cos(mid) * far, fy = e.y + Math.sin(mid) * far;
    const k = this.fit * Math.exp(Math.log(26) * z ** 1.5), m = 1 - (1 - z) ** 2.2; this.k = k;
    this.view.x = lerp(this.at, fx, m); this.view.y = lerp(this.portrait ? 38 : 47, fy, m) - (this.h - this.low) / 2 / k;
    this.uView.value.set(this.view.x, this.view.y, 2 * k / this.w, 2 * k / this.h);
    this.geo.setDrawRange(0, this.q * 6); this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true;
  }

  render(target = null) {
    const r = this.r, pass = (src, dst, dx, dy) => { this.fs.material = this.blur; this.blur.uniforms.t.value = src.texture; this.blur.uniforms.d.value.set(dx / dst.width, dy / dst.height); r.setRenderTarget(dst); r.render(this.fsScene, this.cam); };
    r.setRenderTarget(this.light); r.setClearColor(0, 0); r.clear(); r.render(this.lightScene, this.cam);
    pass(this.light, this.g1, 1, 0); pass(this.g1, this.g2, 0, 1); pass(this.g2, this.g4, 1.2, 0); pass(this.g4, this.g3, 0, 1.2);
    r.setRenderTarget(target); r.clear(); r.render(this.scene, this.cam);
  }
  /** Pixel position and directions the flat colour bands start from. */
  fan() { const e = this.exit; return { x: ((e.x - this.view.x) * this.k) / this.w * 2, y: ((e.y - this.view.y) * this.k) / this.h * 2, red: e.red, violet: e.violet }; }
}
