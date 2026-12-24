/*
 * The camera's film: everything is drawn into one picture with far more range than a screen has, then light is allowed to
 * spill (bloom), the air between things is added (light shafts), and the result is graded and printed to the screen.
 */
import { THREE } from '../../engine/three.js';
import { G, Pass, target, u, V2, V3, V4 } from './kit.js';

export class Film {
  constructor(r, { samples = 4, lite = false } = {}) {
    this.r = r; this.lite = lite;
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples, stencilBuffer: true, depthBuffer: true, resolveStencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedInt248Type); this.main.depthTexture.format = THREE.DepthStencilFormat;
    this.depth = this.main.depthTexture;
    this.air = target(4, 4); this.air2 = target(4, 4);
    this.down = Array.from({ length: 6 }, () => target(4, 4)); this.up = Array.from({ length: 5 }, () => target(4, 4)); this.r1 = target(4, 4); this.r2 = target(4, 4);
    this.pDown = new Pass('down', `uniform sampler2D t; uniform vec2 e; uniform float uFirst;
      vec3 q(vec2 d){ vec3 c = textureLod(t, v + d * e, 0.).rgb; c = min(max(c, 0.), 60.); return uFirst > .5 ? c / (1. + max(c.r, max(c.g, c.b)) * .25) : c; }
      void main(){ vec3 c = q(vec2(0.)) * .125; c += (q(vec2(-1., -1.)) + q(vec2(1., -1.)) + q(vec2(-1., 1.)) + q(vec2(1., 1.))) * .125; c += (q(vec2(-2., 0.)) + q(vec2(2., 0.)) + q(vec2(0., -2.)) + q(vec2(0., 2.))) * .0625; c += (q(vec2(-2., -2.)) + q(vec2(2., -2.)) + q(vec2(-2., 2.)) + q(vec2(2., 2.))) * .03125; o = vec4(c, 1.); }`, { t: u(null), e: u(V2()), uFirst: u(0) });
    this.pUp = new Pass('up', `uniform sampler2D t, s; uniform vec2 e; uniform float k;
      void main(){ vec3 c = textureLod(s, v, 0.).rgb * 4.; for (int i = 0; i < 4; i++) { vec2 d = vec2(i < 2 ? -1. : 1., (i & 1) == 0 ? -1. : 1.); c += textureLod(s, v + d * e, 0.).rgb * 1.; } c += (textureLod(s, v + vec2(e.x, 0.), 0.).rgb + textureLod(s, v - vec2(e.x, 0.), 0.).rgb + textureLod(s, v + vec2(0., e.y), 0.).rgb + textureLod(s, v - vec2(0., e.y), 0.).rgb) * 2.; o = vec4(textureLod(t, v, 0.).rgb + c / 16. * k, 1.); }`, { t: u(null), s: u(null), e: u(V2()), k: u(1) });
    /* light from the bright place, dragged outwards */
    this.pRays = new Pass('rays', `uniform sampler2D t; uniform vec3 uSun; uniform float uStep, uFirst;
      void main(){ vec2 d = (uSun.xy - v) * uStep; vec3 s = vec3(0.); float w = 0., j = uFirst > .5 ? ign(gl_FragCoord.xy) : .5; for (int i = 0; i < 9; i++) { float f = float(i) + j, k = 1. - f * .075; vec2 q = v + d * f; vec3 c = textureLod(t, clamp(q, vec2(.002), vec2(.998)), 0.).rgb; if (uFirst > .5) { float m = max(c.r, max(c.g, c.b)); c *= smoothstep(uSun.z, uSun.z * 3., m); } s += c * k; w += k; } o = vec4(s / w, 1.); }`, { t: u(null), uSun: u(V3(.5, .5, 1)), uStep: u(.1), uFirst: u(1) });
    this.pSoft = new Pass('soft', `uniform sampler2D t; uniform vec2 e; void main(){ vec4 s = vec4(0.); float w = 0.; for (int i = -3; i <= 3; i++) { float k = exp(-float(i * i) / 5.); s += textureLod(t, v + e * float(i), 0.) * k; w += k; } o = s / w; }`, { t: u(null), e: u(V2()) });
    this.look = { expo: u(1), con: u(1), sat: u(1), lo: u(V3()), hi: u(V3(1, 1, 1)), vig: u(.3), bloom: u(.08), rays: u(0), grad: u(V4(0, 0, 0, 0)), wet: u(0), under: u(0), bar: u(V4(0, 0, 0, 0)), line: u(V4(0, 0, 1, 1)), focus: u(V2(0.5, 0.5)), white: u(0) };
    const L = this.look;
    this.pShow = new Pass('show', `uniform sampler2D uA, uB, uV, uR; uniform float uExpo, uCon, uSat, uVig, uBloom, uRaysK, uWet, uUnder, uWhite, uAsp; uniform vec3 uLo, uHi; uniform vec4 uGrad, uLine, uBar; uniform vec2 uFocus;
      vec3 fit(vec3 v){ vec3 a = v * (v + .0245786) - .000090537, b = v * (.983729 * v + .4329510) + .238081; return a / b; }
      vec3 film(vec3 c){ c = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777) * c; c = fit(c); return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c, 0., 1.); }
      vec3 disp(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
      void main(){
        vec2 p = v, q = (v - .5) * vec2(uAsp, 1.);
        /* water in front of the lens bends the picture, but never the ray */
        float far = 1.; if (uUnder + uWet > .001) { vec2 e = (uLine.zw - uLine.xy) * uRes, y = (v - uLine.xy) * uRes; far = smoothstep(0., uRes.y * .1, length(y - e * min(dot(y, e) / dot(e, e), 1.))); }
        if (uUnder > .001) p += uUnder * .0035 * far * vec2(sin(v.y * 13. + uT * 1.7) + sin(v.y * 29. - uT * 2.3) * .4, cos(v.x * 11. + uT * 1.3));
        float drop = 0.;
        if (uWet > .001) { /* water running off the glass */
          vec2 g = q * vec2(1.5, 1.1); g.y += uT * .55; float n = tn(g * 5.).x, m = tn(q * vec2(7., 2.6) + vec2(0., uT * 2.6)).y; float film = smoothstep(1.12 - uWet * .72, 1.34 - uWet * .72, .5 + n * .62 + m * .34);
          float h1 = tn(g * 5. + vec2(.12, 0.)).x, h2 = tn(g * 5. + vec2(0., .12)).x; p += vec2(h1 - n, h2 - n) * film * .075 * far; drop = film * (abs(h1 - n) + abs(h2 - n)); }
        vec3 c = textureLod(uA, p, 0.).rgb;
        vec4 hz = textureLod(uV, p, 0.); c = c * (1. - hz.a) + hz.rgb;
        vec3 b = textureLod(uB, p, 0.).rgb / 6.; c = mix(c, b * (1. - hz.a * .7), uBloom);
        c += textureLod(uR, p, 0.).rgb * uRaysK;
        c *= uExpo;
        float d2 = dot(q, q); c *= 1. / (1. + uVig * d2 * d2 * 5. + uVig * d2 * .9);
        c *= exp(-uGrad.x * smoothstep(uGrad.y, 1., v.y) - uGrad.z * smoothstep(uGrad.w, 0., v.y));
        float l = dot(c, vec3(.2126, .7152, .0722)); c = max(mix(vec3(l), c, uSat), 0.);
        c = pow(c / .18, vec3(uCon)) * .18; c *= mix(uLo, uHi, smoothstep(.0, .6, l));
        /* the page's own words stand along the top, along the foot and in the corner: there the lights are held back, in the colour of what is around them */
        float w = smoothstep(.70 - uBar.x, 1. - uBar.x, v.y); if (uBar.y > 0.) w = max(w, smoothstep(uBar.y + .22, uBar.y, v.y)); if (uBar.z > 0.) w = max(w, smoothstep(1.9, 1., v.x / uBar.z) * smoothstep(1.7, 1., v.y / uBar.w));
        { vec2 e = (uLine.zw - uLine.xy) * uRes, y = (p - uLine.xy) * uRes; float n = length(e); e /= n; w *= max(smoothstep(1., 2.5, abs(y.x * e.y - y.y * e.x) / max(uRes.y / 900., .8)), smoothstep(-2., 6., dot(y, e) - n)); }       // the white ray stays white
        if (w > 0. && uBar.x > 0.) { float m = dot(c, vec3(.2126, .7152, .0722)), k = mix(1., inversesqrt(1. + m * m * 28.), w); vec3 h = b + .001; h *= sqrt(h); h *= m / dot(h, vec3(.2126, .7152, .0722)); c = mix(c, h, pow(1. - k, 4.) * .9) * k; }
        c = film(c); c = mix(c, vec3(1.), uWhite);
        o = vec4(disp(c) + (h12(gl_FragCoord.xy + fract(uT) * 61.) + h12(gl_FragCoord.yx + fract(uT) * 37.) - 1.) / 255., 1.);
      }`, { uA: u(null), uB: u(null), uV: u(null), uR: u(null), uAsp: u(1.6), uExpo: L.expo, uCon: L.con, uSat: L.sat, uVig: L.vig, uBloom: L.bloom, uRaysK: L.rays, uLo: L.lo, uHi: L.hi, uGrad: L.grad, uWet: L.wet, uUnder: L.under, uBar: L.bar, uLine: L.line, uFocus: L.focus, uWhite: L.white });
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); this.black.needsUpdate = true;
    this.sun = V3(.5, .5, 1);
  }
  /** Compiles every pass ahead of the first picture. */
  cook() { const r = this.r; return Promise.all([this.pDown.cook(r, this.down[0]), this.pUp.cook(r, this.up[0]), this.pRays.cook(r, this.r1), this.pSoft.cook(r, this.air), this.pShow.cook(r, null)]); }
  resize(W, H) {
    this.W = W; this.H = H; this.main.setSize(W, H); const s = (t, k) => t.setSize(Math.max(2, Math.round(W / k)), Math.max(2, Math.round(H / k)));
    s(this.air, 3); s(this.air2, 3); this.down.forEach((t, i) => s(t, 2 ** (i + 1))); this.up.forEach((t, i) => s(t, 2 ** (i + 1))); s(this.r1, 4); s(this.r2, 4); G.uRes.value.set(W, H);
  }
  /** air: a list of passes that add light in the air, drawn at a third of the size. */
  render(scene, camera, air) {
    const { r, down, up } = this;
    r.setRenderTarget(this.main); r.clear(true, true, true); r.render(scene, camera);
    let haze = this.black;
    if (air.length) {
      r.setRenderTarget(this.air); r.setClearColor(0, 0); r.clear(true, false, false); for (const a of air) a.to(r, this.air);
      const p = this.pSoft.u; p.t.value = this.air.texture; p.e.value.set(1 / this.air.width, 0); this.pSoft.to(r, this.air2); p.t.value = this.air2.texture; p.e.value.set(0, 1 / this.air.height); this.pSoft.to(r, this.air); haze = this.air.texture;
    }
    const d = this.pDown.u; let src = this.main.texture, w = this.W, h = this.H;
    for (let i = 0; i < down.length; i++) { d.t.value = src; d.e.value.set(1 / w, 1 / h); d.uFirst.value = i ? 0 : 1; this.pDown.to(r, down[i]); src = down[i].texture; w = down[i].width; h = down[i].height; }
    const p = this.pUp.u; let low = down[down.length - 1];
    for (let i = up.length - 1; i >= 0; i--) { p.t.value = down[i].texture; p.s.value = low.texture; p.e.value.set(1.2 / low.width, 1.2 / low.height); p.k.value = 1; this.pUp.to(r, up[i]); low = up[i]; }
    let rays = this.black;
    if (this.look.rays.value > .001) { const q = this.pRays.u; q.uSun.value.copy(this.sun); q.t.value = down[1].texture; q.uStep.value = .012; q.uFirst.value = 1; this.pRays.to(r, this.r1); q.t.value = this.r1.texture; q.uStep.value = .085; q.uFirst.value = 0; this.pRays.to(r, this.r2); rays = this.r2.texture; }
    const s = this.pShow.u; s.uA.value = this.main.texture; s.uB.value = up[0].texture; s.uV.value = haze; s.uR.value = rays; s.uAsp.value = this.W / this.H;
    this.pShow.to(r, null);
  }
}
