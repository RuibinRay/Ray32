/*
 * RAYMARCH: slime.
 * The motion is a viscoelastic fluid (Clavet, Beaudoin and Poulin 2005): particles push apart when crowded and
 * hold on to their neighbours with springs that slowly give, so a slow pull flows and a fast one tears.
 * The picture is a distance field built from those particles into a 3D texture, then marched ray by ray.
 */
import { Stage } from '../engine/stage.js';
import { room, start, el } from '../engine/frame.js';
import { context, Program, pass, texture, GLSL } from '../engine/gl.js';
import { clamp, rng, TAU } from '../engine/math.js';
import { wordPaths } from '../glyphs.js';

const MAX = 110, CAPS = 96;
const DOM = { x: 2.7, y: 3.0, z: 1.7 };          // half width, height, half depth of the box the slime lives in
const VOX = [112, 64, 72];

const SLIMES = [
  { name: 'Swamp', c: '#7ee03a', tint: [0.36, 0.95, 0.10], sigma: [1.9, 0.22, 3.6], milk: 0.62, glitter: 0 },
  { name: 'Bubblegum', c: '#ff7ab8', tint: [1.0, 0.30, 0.58], sigma: [0.16, 1.7, 0.75], milk: 0.8, glitter: 0 },
  { name: 'Mouthwash', c: '#3aa7ff', tint: [0.10, 0.50, 1.0], sigma: [2.9, 0.72, 0.13], milk: 0.34, glitter: 0 },
  { name: 'Honey', c: '#ffae1f', tint: [1.0, 0.55, 0.04], sigma: [0.10, 0.78, 3.9], milk: 0.3, glitter: 0 },
  { name: 'Galaxy', c: '#5a35d6', tint: [0.30, 0.13, 0.78], sigma: [2.1, 3.6, 0.75], milk: 0.45, glitter: 1 },
];

/* ---------------------------------------------------------------- the fluid */
class Slime {
  constructor() {
    this.n = 0; this.x = new Float32Array(MAX * 3); this.p = new Float32Array(MAX * 3); this.v = new Float32Array(MAX * 3);
    this.rho = new Float32Array(MAX); this.near = new Float32Array(MAX); this.held = new Uint8Array(MAX); this.off = new Float32Array(MAX * 3);
    this.springs = new Map(); this.r = rng(5); this.h = 0.62; this.impact = 0;
  }
  add(x, y, z, vy = 0) { if (this.n >= MAX) return; const i = this.n++; this.x.set([x, y, z], i * 3); this.v.set([0, vy, 0], i * 3); this.held[i] = 0; }
  blob(cx, cy, cz, count, vy = 0) {
    const g = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i++) { const k = (i + 0.5) / count, r = 0.72 * Math.cbrt(this.r()) * Math.cbrt(count / 60), y = 1 - 2 * k, s = Math.sqrt(1 - y * y), a = g * i; this.add(cx + Math.cos(a) * s * r, cy + y * r, cz + Math.sin(a) * s * r, vy); }
  }
  step(dt, hand) {
    const { x, p, v, h, n, springs, held } = this;
    for (let i = 0; i < n; i++) v[i * 3 + 1] -= 8.2 * dt;
    /* neighbours drag on each other */
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = i * 3, b = j * 3, dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > h * h || d2 < 1e-9) continue;
      const w = 1 - Math.sqrt(d2) / h, k = Math.min(0.5, dt * 26 * w);
      for (let c = 0; c < 3; c++) { const m = (v[b + c] - v[a + c]) * k * 0.5; v[a + c] += m; v[b + c] -= m; }
    }
    for (let i = 0; i < n * 3; i++) { p[i] = x[i]; x[i] += v[i] * dt; }
    /* springs that creep: this is what makes it slime and not water */
    const D = new Float32Array(3);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = i * 3, b = j * 3, dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6, key = i * 512 + j;
      let L = springs.get(key);
      if (L === undefined) { if (d < h * 0.86) springs.set(key, (L = Math.max(d, 0.2))); else continue; }
      const give = 0.10 * L;
      if (d > L + give) L += dt * 1.5 * (d - L - give); else if (d < L - give) L -= dt * 2.4 * (L - give - d);
      if (L > h * 2.1 || d > h * 3.4) { springs.delete(key); if (d > h * 1.6) this.snap = Math.max(this.snap || 0, d); continue; }
      springs.set(key, L);
      const f = dt * dt * 95 * (1 - Math.min(L, h) / (h * 1.25)) * (d - L) / d + (d > h ? dt * dt * 20 * (d - L) / d : 0);
      D[0] = dx * f; D[1] = dy * f; D[2] = dz * f;
      for (let c = 0; c < 3; c++) { x[a + c] += D[c]; x[b + c] -= D[c]; }
    }
    /* crowding pushes apart, loneliness pulls together */
    const { rho, near } = this;
    for (let i = 0; i < n; i++) {
      let r = 0, rn = 0; const a = i * 3;
      for (let j = 0; j < n; j++) { if (j === i) continue; const b = j * 3, d2 = (x[b] - x[a]) ** 2 + (x[b + 1] - x[a + 1]) ** 2 + (x[b + 2] - x[a + 2]) ** 2; if (d2 < h * h) { const w = 1 - Math.sqrt(d2) / h; r += w * w; rn += w * w * w; } }
      rho[i] = r; near[i] = rn;
    }
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = i * 3, b = j * 3, dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6;
      if (d >= h) continue;
      const w = 1 - d / h, P = 42 * (rho[i] + rho[j] - 2 * 2.7), Pn = 95 * (near[i] + near[j]);
      const f = clamp(dt * dt * (P * w + Pn * w * w), -0.012, 0.03) / d * 0.5;
      x[a] -= dx * f; x[a + 1] -= dy * f; x[a + 2] -= dz * f; x[b] += dx * f; x[b + 1] += dy * f; x[b + 2] += dz * f;
    }
    /* table, glass walls, fingers */
    const R = 0.17;
    for (let i = 0; i < n; i++) {
      const a = i * 3;
      if (held[i] && hand) for (let c = 0; c < 3; c++) x[a + c] += (hand.pos[c] + this.off[a + c] - x[a + c]) * Math.min(1, dt * 34);
      else if (hand?.poke) { const dx = x[a] - hand.pos[0], dy = x[a + 1] - hand.pos[1], dz = x[a + 2] - hand.pos[2], d = Math.hypot(dx, dy, dz), r = 0.42; if (d < r && d > 1e-4) { const k = (r - d) / d * 0.22; x[a] += dx * k; x[a + 1] += dy * k * 0.6; x[a + 2] += dz * k; } }
      if (x[a + 1] < R) {
        const hit = -v[a + 1]; if (hit > 2.2) this.impact = Math.max(this.impact, hit);
        x[a + 1] = R; const s = held[i] ? 0 : Math.min(1, dt * 16);      // sticky
        x[a] += (p[a] - x[a]) * s; x[a + 2] += (p[a + 2] - x[a + 2]) * s;
      }
      x[a + 1] = Math.min(x[a + 1], DOM.y - 0.3);
      x[a] = clamp(x[a], -DOM.x + 0.34, DOM.x - 0.34); x[a + 2] = clamp(x[a + 2], -DOM.z + 0.34, DOM.z - 0.34);
      for (let c = 0; c < 3; c++) v[a + c] = clamp((x[a + c] - p[a + c]) / dt, -9, 9) * 0.9985;
    }
  }
}

/* ---------------------------------------------------------------- shaders */
const FIELD = `
uniform sampler2D uP, uC; uniform int uN, uM; uniform float uZ; uniform vec3 uDom; uniform vec2 uRes;
void main(){
  vec3 q = vec3((gl_FragCoord.x / uRes.x * 2. - 1.) * uDom.x, gl_FragCoord.y / uRes.y * uDom.y, uZ);
  const float K = 8.6; float s = 0.;
  for (int i = 0; i < uN; i++) { vec4 b = texelFetch(uP, ivec2(i, 0), 0); s += exp(-K * (length(q - b.xyz) - b.w)); }
  for (int i = 0; i < uM; i++) {
    vec4 a = texelFetch(uC, ivec2(i, 0), 0), b = texelFetch(uC, ivec2(i, 1), 0);
    vec3 pa = q - a.xyz, ba = b.xyz - a.xyz; float t = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.);
    float thin = a.w * (1. - .42 * sin(t * 3.14159)); s += exp(-K * (length(pa - ba * t) - thin));
  }
  o = vec4(-log(max(s, 1e-20)) / K, 0., 0., 1.);
}`;

const VIEW = `
precision highp sampler3D;
uniform sampler3D uField; uniform sampler2D uWord, uBub; uniform vec2 uRes; uniform vec3 uDom, uEye, uTint, uSigma, uBg; uniform mat3 uCam; uniform float uWide; uniform float uFov, uT, uMilk, uGlit; uniform int uNB;
${GLSL.hash}${GLSL.tone}
const vec3 SUN = normalize(vec3(-.55, 1., -.38));
float field(vec3 p){ return texture(uField, vec3(p.x / uDom.x * .5 + .5, p.y / uDom.y, p.z / uDom.z * .5 + .5)).r; }
vec3 grad(vec3 p){ const vec2 e = vec2(.045, 0.); return normalize(vec3(field(p+e.xyy)-field(p-e.xyy), field(p+e.yxy)-field(p-e.yxy), field(p+e.yyx)-field(p-e.yyx)) + 1e-5); }
vec2 box(vec3 ro, vec3 rd){ vec3 a = (vec3(-uDom.x, 0., -uDom.z) - ro) / rd, b = (vec3(uDom.x, uDom.y, uDom.z) - ro) / rd; vec3 n = min(a, b), f = max(a, b); return vec2(max(max(n.x, n.y), n.z), min(min(f.x, f.y), f.z)); }
float rect(vec2 p, vec2 c, vec2 s, float b){ vec2 d = abs(p - c) - s; return smoothstep(b, -b, max(d.x, d.y)); }
/* a bright studio: one window with bars, one long strip */
vec3 studio(vec3 d){
  vec3 c = mix(uBg * .62, vec3(1.02), smoothstep(-.25, .95, d.y));
  if (d.y > .02) {
    vec2 p = d.xz / d.y;
    float w = rect(p, vec2(-.62, -.34), vec2(.44, .33), .03) * (1. - rect(p, vec2(-.62, -.34), vec2(.018, .4), .012)) * (1. - rect(p, vec2(-.62, -.34), vec2(.5, .018), .012));
    c += w * 7.5 + rect(p, vec2(1.5, .2), vec2(.16, 1.3), .08) * 3.2;
  }
  return c;
}
float thick(vec3 p, vec3 d, float reach, int n){ float s = 0., st = reach / float(n); p += d * st * .5; for (int i = 0; i < n; i++) { s += smoothstep(.02, -.05, field(p)) * st; p += d * st; if (p.y > uDom.y) break; } return s; }
vec3 table(vec3 p, bool lit){
  vec2 u = vec2(p.x / uWide + .5, p.z / (uWide * .422) + .5);
  float ink = (u.x > 0. && u.x < 1. && u.y > 0. && u.y < 1.) ? texture(uWord, u).r : 0.;
  vec3 c = mix(uBg, vec3(.018, .022, .02), ink);
  if (abs(p.x) < uDom.x && abs(p.z) < uDom.z) {
    float t = lit ? thick(p + vec3(0., .02, 0.), SUN, 2.1, 14) : 0.;
    vec3 through = exp(-uSigma * t * 1.1);
    float edge = smoothstep(max(uDom.x, 0.), uDom.x - .6, abs(p.x)) * smoothstep(uDom.z, uDom.z - .4, abs(p.z));
    vec3 sh = mix(vec3(1.), through * .58 + uTint * .34 * smoothstep(.12, .7, t), smoothstep(0., .22, t) * edge);
    float ao = 1.; float d1 = field(p + vec3(0., .06, 0.)), d2 = field(p + vec3(0., .28, 0.)); ao -= .42 * smoothstep(.16, -.02, d1); ao -= .22 * smoothstep(.42, 0., d2);
    c *= sh * mix(1., ao, edge);
  }
  return c;
}
vec3 floorAt(vec3 ro, vec3 rd, bool lit){
  if (rd.y > -.001) return studio(rd) * .9;
  float t = -ro.y / rd.y; vec3 p = ro + rd * t; vec3 c = table(p, lit);
  float far = length(p.xz - vec2(0., .4)); return mix(c, uBg, smoothstep(3.6, 9.5, far));
}
bool hit(vec3 ro, vec3 rd, float t0, float t1, out float t){
  t = max(t0, 0.) + .01; float d;
  for (int i = 0; i < 72; i++) { d = field(ro + rd * t); if (d < .004) return true; t += max(d * .82, .012); if (t > t1) return false; }
  return d < .02;
}
void main(){
  vec2 uv = (gl_FragCoord.xy * 2. - uRes) / uRes.y;
  vec3 rd = normalize(uCam * vec3(uv * uFov, -1.)), ro = uEye;
  vec2 b = box(ro, rd); float t; vec3 col;
  if (b.x < b.y && b.y > 0. && hit(ro, rd, b.x, b.y, t)) {
    vec3 p = ro + rd * t, n = grad(p);
    float cosi = clamp(dot(-rd, n), 0., 1.), F = .035 + .965 * pow(1. - cosi, 5.);
    vec3 rf = reflect(rd, n), rr = refract(rd, n, 1. / 1.42);
    /* walk through the inside and find the way out */
    float s = .06, d = 0.; vec3 q = p;
    for (int i = 0; i < 34; i++) { q = p + rr * s; if (q.y < .002) break; d = field(q); if (d > .004) break; s += max(-d * .8, .03); }
    vec3 n2 = -grad(q); float c2 = clamp(dot(-rr, n2), 0., 1.), k2 = 1. - 1.42 * 1.42 * (1. - c2 * c2);
    vec3 thru = normalize(1.42 * rr + (1.42 * c2 - sqrt(max(k2, .0))) * n2), back = reflect(rr, n2);
    vec3 inside = mix(uBg * .5, vec3(.92), smoothstep(-.7, .9, back.y)) * (.55 + .45 * uTint);
    vec3 side = mix(inside, floorAt(q, thru, true), smoothstep(.0, .5, k2));
    vec3 bg = mix(table(vec3(q.x, 0., q.z), true), side, smoothstep(.0, .09, q.y));
    vec3 T = exp(-uSigma * s * .95);
    float toSun = thick(p - n * .05, SUN, 1.5, 7);
    float glow = exp(-toSun * 1.35), up = .5 + .5 * n.y;
    vec3 scatter = uTint * (.30 + .42 * up + .78 * glow) + vec3(.05) * up;
    float milk = (1. - exp(-s * 1.7)) * uMilk;
    col = mix(bg * T, scatter, milk);
    /* bubbles caught inside */
    for (int i = 0; i < uNB; i++) {
      vec4 bb = texelFetch(uBub, ivec2(i, 0), 0); vec3 oc = p - bb.xyz; float B = dot(oc, rr), C = dot(oc, oc) - bb.w * bb.w, H = B * B - C;
      if (H > 0. && -B > 0. && -B < s) { vec3 bn = (oc + rr * (-B - sqrt(H))) / bb.w; float rim = pow(1. - abs(dot(bn, rr)), 2.2); float deep = exp(-(-B) * .9);
        col += (uTint * .55 + .45) * (rim * .55 + smoothstep(.93, .99, dot(reflect(rr, bn), SUN)) * 2.2) * deep; col *= 1. - .16 * (1. - rim) * deep; }
    }
    if (uGlit > .5) for (int k = 0; k < 3; k++) {
      vec3 g = p + rr * (.05 + .16 * float(k)); vec3 cell = floor(g * 26.), r = hash33(cell + float(k) * 17.);
      float tw = pow(.5 + .5 * sin(uT * (1. + r.x * 2.) + r.y * 40. + dot(rd, vec3(60., 40., 20.)) * r.z), 14.);
      float dt = length(fract(g * 26.) - .5 - (r - .5) * .6); col += smoothstep(.2, .02, dt) * tw * step(.72, r.z) * 3.2 * mix(vec3(1., .8, .5), vec3(.5, .85, 1.), r.x) * exp(-float(k) * .6);
    }
    vec3 env = rf.y < 0. ? mix(studio(rf), floorAt(p, rf, false), .75) : studio(rf);
    col = col * (1. - F) + env * F;
    col += pow(max(dot(rf, SUN), 0.), 420.) * 5.;
    float wet = pow(clamp(1. - cosi, 0., 1.), 2.); col += uTint * wet * .10;
  } else {
    col = floorAt(ro, rd, true);
    if (rd.y < -.001) {
      vec3 p = ro + rd * (-ro.y / rd.y), rf = reflect(rd, vec3(0., 1., 0.)); vec2 bb = box(p, rf); float tt;
      float F = .03 + .5 * pow(1. + rd.y, 4.);
      if (bb.x < bb.y && bb.y > 0. && hit(p + rf * .01, rf, 0., min(bb.y, 1.6), tt)) { vec3 n = grad(p + rf * tt); col = mix(col, uTint * (.45 + .4 * n.y) + .05, F * exp(-tt * 1.6)); }
    } else col = uBg;
  }
  vec2 v = gl_FragCoord.xy / uRes - .5; col *= 1. - dot(v, v) * .22;
  col = mix(col, .82 + .18 * (1. - exp(-(col - .82) / .18)), step(.82, col));
  col = srgb(max(col, 0.));
  o = vec4(col + (hash12(gl_FragCoord.xy + fract(uT) * 61.) - .5) / 200., 1.);
}`;

/* ---------------------------------------------------------------- the room */
start(() => {
  const { ui, sound } = room();
  const stage = new Stage({ dpr: 1.75, budget: 2.6, min: 0.4 }), gl = context(stage.canvas), P = stage.pointer;
  stage.canvas.style.cursor = 'grab'; stage.canvas.setAttribute('aria-label', 'A blob of slime on a table');

  /* 3D texture the field is written into, one slice at a time */
  const field3 = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, field3);
  gl.texStorage3D(gl.TEXTURE_3D, 1, gl.R16F, ...VOX);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_3D, k, v);
  const slices = Array.from({ length: VOX[2] }, (_, z) => { const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, field3, 0, z); return { fb, w: VOX[0], h: VOX[1] }; });
  const near = { filter: gl.NEAREST, format: 'rgba32f' };
  const pData = new Float32Array(MAX * 4), cData = new Float32Array(CAPS * 8), bData = new Float32Array(16 * 4);
  const pTex = texture(gl, null, { w: MAX, h: 1, ...near }), cTex = texture(gl, null, { w: CAPS, h: 2, ...near }), bTex = texture(gl, null, { w: 16, h: 1, ...near });

  /* RAY, printed on the table, so there is something to see through the slime */
  const card = document.createElement('canvas'); card.width = 2048; card.height = 864;
  { const c = card.getContext('2d'), w = wordPaths('RAY'); c.fillStyle = '#000'; c.fillRect(0, 0, card.width, card.height); const s = Math.min(1900 / w.width, 7.6); c.translate((2048 - w.width * s) / 2, (864 - 100 * s) / 2); c.scale(s, s); c.fillStyle = '#fff'; for (const g of w.items) { c.save(); c.translate(g.x, 0); c.fill(g.path); c.restore(); } }
  const word = texture(gl, card, { mip: true });
  { const ext = gl.getExtension('EXT_texture_filter_anisotropic'); if (ext) { gl.bindTexture(gl.TEXTURE_2D, word.tex); gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 8); } }

  const progField = new Program(gl, FIELD), progView = new Program(gl, VIEW);

  let s = new Slime(), look = { tint: [...SLIMES[0].tint], sigma: [...SLIMES[0].sigma], milk: SLIMES[0].milk }, pick = 0;
  const bubbles = Array.from({ length: 13 }, (_, i) => ({ r: 0.028 + ((i * 7919) % 13) / 13 * 0.05, a: (i * 11) % 56, b: (i * 17 + 5) % 56, c: (i * 23 + 9) % 56 }));
  const pour = () => { s = new Slime(); s.blob(0, 1.9, 0.05, 62, -1); };
  pour(); for (let i = 0; i < 260; i++) s.step(1 / 120, null);

  /* camera */
  const eye = [0, 2.55, 5.4], look0 = [0, 0.52, 0]; let cam = new Float32Array(9), fov = 0.36;
  const aim = () => {
    const portrait = stage.h > stage.w; eye[1] = portrait ? 4.6 : 2.65; eye[2] = portrait ? 8.0 : 5.3; look0[1] = portrait ? 0.1 : 0.56; fov = portrait ? 0.46 : 0.385; look0[0] = portrait ? 0 : stage.h < 480 ? -0.66 : -0.28; /* a phone held sideways: clear of the label */ eye[0] = look0[0] * 0.6;
    const f = [0, 1, 2].map((i) => eye[i] - look0[i]), L = Math.hypot(...f), z = f.map((v) => v / L), x = [z[2], 0, -z[0]], xl = Math.hypot(...x); x[0] /= xl; x[2] /= xl; const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    cam.set([...x, ...y, ...z]);
  };
  stage.onResize(aim);
  const ray = (px, py) => { const u = (px * 2 - stage.w) / stage.h * fov, v = (stage.h - py * 2) / stage.h * fov; const d = [0, 1, 2].map((i) => cam[i] * u + cam[3 + i] * v - cam[6 + i]), L = Math.hypot(...d); return d.map((c) => c / L); };

  /* the hand */
  const hand = { pos: [0, 9, 0], poke: false, plane: 0, on: false };
  const nearest = (d) => { let best = -1, bt = 1e9; for (let i = 0; i < s.n; i++) { const a = i * 3, o = [s.x[a] - eye[0], s.x[a + 1] - eye[1], s.x[a + 2] - eye[2]], t = o[0] * d[0] + o[1] * d[1] + o[2] * d[2], m = Math.hypot(o[0] - d[0] * t, o[1] - d[1] * t, o[2] - d[2] * t); if (m < 0.34 && t < bt) { bt = t; best = i; } } return best < 0 ? null : { i: best, t: bt }; };
  const place = (d, t) => { for (let i = 0; i < 3; i++) hand.pos[i] = eye[i] + d[i] * t; if (hand.pos[1] < 0.18) { const k = (0.18 - eye[1]) / d[1]; for (let i = 0; i < 3; i++) hand.pos[i] = eye[i] + d[i] * k; } hand.pos[2] = clamp(hand.pos[2], -1.3, 1.3); };
  const grab = () => {
    const d = ray(P.x, P.y), hitp = nearest(d); if (!hitp) return;
    hand.t = hitp.t; place(d, hand.t); hand.on = true; stage.canvas.style.cursor = 'grabbing';
    const list = []; for (let i = 0; i < s.n; i++) { const a = i * 3, e = Math.hypot(s.x[a] - hand.pos[0], s.x[a + 1] - hand.pos[1], s.x[a + 2] - hand.pos[2]); list.push([e, i]); }
    list.sort((a, b) => a[0] - b[0]).slice(0, 7).forEach(([e, i]) => { if (e > 0.62) return; s.held[i] = 1; for (let c = 0; c < 3; c++) s.off[i * 3 + c] = (s.x[i * 3 + c] - hand.pos[c]) * 0.6; });
    sound.noise({ f: 500, to: 180, d: 0.22, g: 0.16, q: 1.4 }); sound.tone({ f: 120, to: 210, d: 0.12, g: 0.1 });
  };
  const drop = () => { if (!hand.on) return; hand.on = false; s.held.fill(0); stage.canvas.style.cursor = 'grab'; sound.tone({ f: 260, to: 90, d: 0.16, g: 0.12 }); };

  /* somebody else plays with it until you do */
  stage.auto = (t) => {
    const c = t % 9, w = stage.w, h = stage.h, portrait = h > w;
    const top = [w * (portrait ? .5 : .53), h * (portrait ? .47 : .56)];
    const k = clamp((c - 1.2) / 2.6), e = k * k * (3 - 2 * k), up = c < 5.4;
    return { x: top[0] + Math.sin(t * .9) * w * .012 + e * w * (portrait ? .1 : .07) * Math.sin(Math.floor(t / 9) * 2.4 + 1), y: top[1] - e * h * (portrait ? .2 : .33), down: c > 0.9 && up };
  };

  /* controls */
  const dots = SLIMES.map((m, i) => el('button', { type: 'button', className: 'dot', style: { background: m.c }, title: m.name, 'aria-label': m.name + ' slime', ariaPressed: String(i === 0), onclick: () => { pick = i; dots.forEach((b, j) => b.setAttribute('aria-pressed', j === i)); sound.tone({ f: 300 + i * 70, to: 420 + i * 70, d: 0.1, g: 0.1 }); } }));
  ui.className = 'dock slime-dock'; dots.forEach((d) => d.style.setProperty('--c', d.style.background));
  ui.append(...dots, el('button', { type: 'button', className: 'chip', onclick: () => { if (s.n > MAX - 14) pour(); else s.blob((Math.random() - .5) * 1.6, 2.4, 0, 14, -2); } }, 'Drop more'));

  let bed = null, acc = 0;
  stage.run((dt, t) => {
    if (P.pressed) grab(); if (P.released || (!P.down && hand.on)) drop();
    const d = ray(P.x, P.y);
    if (hand.on) { place(d, hand.t); hand.poke = false; }
    else { const h = nearest(d); hand.poke = !!h && !P.auto && P.type === 'mouse'; if (h) place(d, h.t - 0.12); }
    acc = Math.min(acc + dt, 0.04); while (acc >= 1 / 120) { s.step(1 / 120, hand); acc -= 1 / 120; }
    if (s.impact > 2.4) { sound.noise({ f: 300, to: 90, d: 0.2, g: clamp(s.impact / 16, 0, .3), type: 'lowpass' }); sound.tone({ f: 150, to: 60, d: 0.18, g: clamp(s.impact / 20, 0, .25) }); } s.impact = 0;
    if (s.snap > 1.4 && sound.on) sound.tone({ f: 380, to: 900, d: 0.05, g: 0.06 }); s.snap = 0;
    bed ||= sound.on ? sound.bed({ f: 420, q: 1.6 }) : null; bed?.level(hand.on ? clamp(Math.hypot(P.vx, P.vy) / 9000, 0, .09) : 0);

    /* particles and strands to the card */
    for (let i = 0; i < s.n; i++) { const a = i * 3; let solo = clamp(s.rho[i] / 2.2); pData.set([s.x[a], s.x[a + 1], s.x[a + 2], 0.115 + 0.075 * solo], i * 4); }
    const long = []; for (const [key] of s.springs) { const i = key >> 9, j = key & 511, a = i * 3, b = j * 3, L = Math.hypot(s.x[a] - s.x[b], s.x[a + 1] - s.x[b + 1], s.x[a + 2] - s.x[b + 2]); if (L > 0.36) long.push([L, a, b]); }
    long.sort((p, q) => q[0] - p[0]); const m = Math.min(CAPS, long.length);
    for (let k = 0; k < m; k++) { const [L, a, b] = long[k]; cData.set([s.x[a], s.x[a + 1], s.x[a + 2], clamp(0.105 * Math.sqrt(0.4 / L), 0.03, 0.1)], k * 4); cData.set([s.x[b], s.x[b + 1], s.x[b + 2], 0], (CAPS + k) * 4); }
    let nb = 0; for (const u of bubbles) { if (u.a >= s.n || u.b >= s.n || u.c >= s.n) continue; const A = u.a * 3, B = u.b * 3, C = u.c * 3; if (Math.hypot(s.x[A] - s.x[B], s.x[A + 1] - s.x[B + 1], s.x[A + 2] - s.x[B + 2]) > 1.5) continue; bData.set([0, 1, 2].map((c) => (s.x[A + c] * 2 + s.x[B + c] + s.x[C + c]) / 4).concat(u.r), nb++ * 4); }
    pTex.update(pData); cTex.update(cData); bTex.update(bData);
    for (let z = 0; z < VOX[2]; z++) pass(gl, progField, { uP: pTex, uC: cTex, uN: s.n, uM: m, uZ: ((z + 0.5) / VOX[2] * 2 - 1) * DOM.z, uDom: [DOM.x, DOM.y, DOM.z], uRes: [VOX[0], VOX[1]] }, slices[z]);

    const to = SLIMES[pick], k = 1 - Math.exp(-dt * 6); for (let i = 0; i < 3; i++) { look.tint[i] += (to.tint[i] - look.tint[i]) * k; look.sigma[i] += (to.sigma[i] - look.sigma[i]) * k; } look.milk += (to.milk - look.milk) * k;
    pass(gl, progView, { uField: { tex: field3, target: gl.TEXTURE_3D }, uWord: word, uBub: bTex, uNB: nb, uRes: [gl.drawingBufferWidth, gl.drawingBufferHeight], uDom: [DOM.x, DOM.y, DOM.z], uEye: eye, uCam: cam, uFov: fov, uWide: stage.h > stage.w ? 3.3 : 4.5, uT: t, uTint: look.tint, uSigma: look.sigma, uMilk: look.milk, uGlit: to.glitter, uBg: [0.79, 0.855, 0.755] });
  });
  window.__room = { s, TAU };
});
