/*
 * RAYON: satin thrown over something.
 * The cloth is a net of 15,088 points. The graphics card moves every point 2,400 times a second: threads pull,
 * folds resist, air drags, and a distance grid says where the hidden object is. Because every step is tiny,
 * nothing has to be solved, only added up. Slower chips take 1,500 longer steps a second.
 * The light on it is worked out along the weave: threads are little cylinders, so they smear a highlight one way only.
 */
import { Stage, CAP, calm, params } from '../engine/stage.js';
import { room, start, el } from '../engine/frame.js';
import { context, Program, pass, texture, target, warm, GLSL } from '../engine/gl.js';
import { clamp, lerp, damp, smooth, rng, TAU, Spring } from '../engine/math.js';
import { layout } from '../glyphs.js';

const NX = 164, NZ = 92, CELL = 0.0446, RATE = 2400;     // threads, spacing, steps per second
const LAMPS = 10;                                             // points on the softbox that cast their own shadow
const GRID = { nx: 88, ny: 52, nz: 48, x: -2.2, y: -0.1, z: -1.2, c: 0.05 };

const SATINS = [
  { name: 'Crimson', css: '#c8102e', body: [0.46, 0.006, 0.022], dye: [1.0, 0.060, 0.085], sheen: [1.0, 0.80, 0.76] },
  { name: 'Champagne', css: '#e8cfa6', body: [0.60, 0.46, 0.285], dye: [0.95, 0.80, 0.56], sheen: [1.0, 0.96, 0.89] },
  { name: 'Emerald', css: '#0d7d5a', body: [0.004, 0.155, 0.085], dye: [0.03, 0.62, 0.38], sheen: [0.86, 1.0, 0.93] },
  { name: 'Ink', css: '#221a2e', body: [0.012, 0.008, 0.020], dye: [0.16, 0.12, 0.26], sheen: [0.95, 0.93, 1.0] },
];

/* ---------------------------------------------------------------- vectors and matrices */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); }, add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const persp = (fov, asp, n, f) => { const t = 1 / Math.tan(fov / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); };
const look = (e, to) => { const z = unit(sub(e, to)), x = unit(cross([0, 1, 0], z)), y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]); };

/* ---------------------------------------------------------------- what is under the cloth */
/** A glyph's path as a closed polygon, y up, cap height 1. */
function outline(d) {
  const tok = d.match(/[MLHVAZ]|-?\d*\.?\d+/g), out = []; let i = 0, c = '', x = 0, y = 0;
  while (i < tok.length) {
    if (/[MLHVAZ]/.test(tok[i])) c = tok[i++];
    if (c === 'Z') continue;
    if (c === 'H') x = +tok[i++]; else if (c === 'V') y = +tok[i++];
    else if (c === 'A') {
      const rx = +tok[i++], ry = +tok[i++]; i++; const la = +tok[i++], sw = +tok[i++], nx = +tok[i++], ny = +tok[i++], dx = (x - nx) / 2, dy = (y - ny) / 2;
      const q = Math.max(0, (rx * rx * ry * ry - rx * rx * dy * dy - ry * ry * dx * dx) / (rx * rx * dy * dy + ry * ry * dx * dx)), k = (la === sw ? -1 : 1) * Math.sqrt(q), cx = k * rx * dy / ry, cy = -k * ry * dx / rx;
      const a0 = Math.atan2((dy - cy) / ry, (dx - cx) / rx); let da = Math.atan2((-dy - cy) / ry, (-dx - cx) / rx) - a0; if (!sw && da > 0) da -= TAU; if (sw && da < 0) da += TAU;
      const n = Math.ceil(Math.abs(da) * 16); for (let s = 1; s < n; s++) { const a = a0 + da * s / n; out.push([cx + (x + nx) / 2 + Math.cos(a) * rx, cy + (y + ny) / 2 + Math.sin(a) * ry]); }
      x = nx; y = ny;
    } else { x = +tok[i++]; y = +tok[i++]; if (c === 'M') c = 'L'; }
    out.push([x, y]);
  }
  return out.map(([a, b]) => [a / 100, 1 - b / 100]).filter((p, k, l) => { const q = l[(k + 1) % l.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-4; });
}
/** Signed distance to a polygon in the plane. */
function polyDist(poly, x, y) {
  let d = 1e9, s = 1;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[j], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey)), qx = wx - ex * t, qy = wy - ey * t;
    d = Math.min(d, qx * qx + qy * qy); const c1 = y >= ay, c2 = y < by, c3 = ex * wy > ey * wx; if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * Math.sqrt(d);
}
/** Cut a simple polygon into triangles by clipping its ears. */
function ears(p) {
  const id = p.map((_, i) => i), out = [], area = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const ccw = p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) > 0; if (!ccw) id.reverse();
  for (let guard = 0; id.length > 3 && guard < 4000; guard++) {
    const n = id.length, i = guard % n, a = id[(i + n - 1) % n], b = id[i], c = id[(i + 1) % n]; if (area(p[a], p[b], p[c]) <= 1e-9) continue;
    if (id.some((k) => k !== a && k !== b && k !== c && area(p[a], p[b], p[k]) >= 0 && area(p[b], p[c], p[k]) >= 0 && area(p[c], p[a], p[k]) >= 0)) continue;
    out.push(a, b, c); id.splice(i, 1);
  }
  return out.concat(id);
}
/* a mesh is a list of numbers: position, normal, two surface coordinates and a material */
class Mesh {
  constructor() { this.v = []; this.i = []; }
  vert(p, n, u = 0, w = 0, m = 0) { this.v.push(...p, ...n, u, w, m); return this.v.length / 9 - 1; }
  /** Any surface given as a function of two numbers; normals come from its slope. */
  skin(f, nu, nw, m) {
    const base = this.v.length / 9, e = 1e-3;
    for (let j = 0; j <= nw; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, w = j / nw, p = f(u, w), wc = clamp(w, 0.004, 0.996), a = f(u + e, wc), b = f(u - e, wc), c = f(u, wc + e), d = f(u, wc - e);
      this.vert(p, unit(cross(sub(a, b), sub(c, d))), u, w, m);
    }
    for (let j = 0; j < nw; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, b = a + nu + 1; this.i.push(a, a + 1, b, a + 1, b + 1, b); }
    return this;
  }
  /** A flat outline given depth, with a rolled edge. */
  extrude(poly, depth, r, m, steps = 5) {
    const n = poly.length, ccw = poly.reduce((s, a, i) => { const b = poly[(i + 1) % n]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) > 0, P = ccw ? poly : [...poly].reverse();
    const en = P.map((a, i) => { const b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; });
    const miter = P.map((_, i) => { const a = en[(i + n - 1) % n], b = en[i], k = 1 + a[0] * b[0] + a[1] * b[1]; return [(a[0] + b[0]) / k, (a[1] + b[1]) / k, a[0] * b[0] + a[1] * b[1] > 0.8]; });
    const inset = P.map((p, i) => [p[0] - miter[i][0] * r, p[1] - miter[i][1] * r]), tri = ears(inset);
    for (const s of [1, -1]) { const base = this.v.length / 9; for (const p of inset) this.vert([p[0], p[1], s * depth], [0, 0, s], p[0], p[1], m); for (let k = 0; k < tri.length; k += 3) this.i.push(base + tri[k], base + tri[k + (s > 0 ? 1 : 2)], base + tri[k + (s > 0 ? 2 : 1)]); }
    const prof = []; for (let k = 0; k <= steps; k++) { const a = k / steps * Math.PI / 2; prof.push([r * (1 - Math.sin(a)), depth - r * (1 - Math.cos(a)), Math.sin(a), Math.cos(a)]); } for (let k = steps; k >= 0; k--) { const [a, z, s, c] = prof[k]; prof.push([a, -z, s, -c]); }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, na = miter[i][2] ? unit([miter[i][0], miter[i][1], 0]) : [...en[i], 0], nb = miter[j][2] ? unit([miter[j][0], miter[j][1], 0]) : [...en[i], 0], base = this.v.length / 9;
      for (const [inn, z, s, c] of prof) for (const [q, o] of [[i, na], [j, nb]]) this.vert([P[q][0] - miter[q][0] * inn, P[q][1] - miter[q][1] * inn, z], [o[0] * s, o[1] * s, c], P[q][0], P[q][1], m);
      for (let k = 0; k < prof.length - 1; k++) { const a = base + k * 2; this.i.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    return this;
  }
}

/** Each thing: a mesh to look at and a distance function for the cloth to land on. */
const THINGS = {
  ray() {
    const s = 1.36, l = layout('RAY'), polys = l.items.map((g) => outline(g.d).map(([x, y]) => [(x + g.x / 100 - l.width / 200) * s, y * s])), mesh = new Mesh();
    for (const p of polys) mesh.extrude(p, 0.27, 0.034, 0);
    const cache = new Map(), flat = (x, y) => { const k = x * 1000 + y; let d = cache.get(k); if (d === undefined) cache.set(k, (d = Math.min(...polys.map((p) => polyDist(p, x, y))))); return d; };
    return { mesh, dist: (x, y, z) => { const r = 0.05, a = flat(x, y) + r, b = Math.abs(z) - 0.27 + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r; } };
  },
  dog() {
    const Z = 0.88, T1 = [0.52, 0.99, 0], T2 = [-0.52, 0.97, 0], T3 = [0.70, 1.55, 0], mesh = new Mesh(), B = [];
    const tube = (a, b, r, full = 2.5) => B.push({ a: a.map((v) => v * Z), b: b.map((v) => v * Z), r: r * Z, full });
    tube(T2, T1, 0.265, 3.2); tube(T1, T3, 0.185); for (const s of [1, -1]) { tube(T1, [0.60, 0.0, 0.205 * s], 0.205, 3.4); tube(T2, [-0.60, 0.0, 0.205 * s], 0.205, 3.4); tube(T3, [0.44, 2.03, 0.20 * s], 0.165, 2.8); }
    tube(T3, [1.27, 1.50, 0], 0.20, 3); tube([1.25, 1.50, 0], [1.37, 1.495, 0], 0.055, 2); tube(T2, [-0.93, 1.58, 0], 0.125, 3.2); tube([-0.92, 1.565, 0], [-0.99, 1.67, 0], 0.05, 2);
    for (const b of B) {
      const ax = unit(sub(b.b, b.a)), L = Math.hypot(...sub(b.b, b.a)), p = unit(cross(ax, Math.abs(ax[1]) > 0.8 ? [0, 0, 1] : [0, 1, 0])), q = cross(ax, p); Object.assign(b, { ax, L });
      b.rad = (t) => b.r * Math.sqrt(Math.max(0, 1 - Math.abs(2 * t - 1) ** b.full));
      const small = b.r < 0.06;
      mesh.skin((u, w) => { const t = clamp(0.5 - 0.5 * Math.cos(clamp(w) * Math.PI)), r = b.rad(t), a = u * TAU; return [0, 1, 2].map((c) => b.a[c] + ax[c] * L * t + (p[c] * Math.cos(a) + q[c] * Math.sin(a)) * r); }, small ? 14 : 40, small ? 10 : 40, 1);
    }
    return { mesh, dist: (x, y, z) => { let d = 9; for (const b of B) { const w = [x - b.a[0], y - b.a[1], z - b.a[2]], t = clamp(dot(w, b.ax) / b.L), k = b.L * t; d = Math.min(d, Math.hypot(w[0] - b.ax[0] * k, w[1] - b.ax[1] * k, w[2] - b.ax[2] * k) - b.rad(clamp(t, 0.05, 0.95))); } return d; } };
  },
  ball() {
    const c = [0, 0.84, 0], r = 0.72, mesh = new Mesh();
    mesh.skin((u, w) => { const a = u * TAU, b = (w - 0.5) * Math.PI; return [c[0] + Math.cos(a) * Math.cos(b) * r, c[1] + Math.sin(b) * r, c[2] - Math.sin(a) * Math.cos(b) * r]; }, 96, 64, 2);
    const prof = [[0.42, 0], [0.42, 0.045], [0.37, 0.075], [0.25, 0.10], [0.23, 0.18]], at = (w) => { const k = clamp(w) * (prof.length - 1), i = Math.min(prof.length - 2, Math.floor(k)), t = k - i; return [lerp(prof[i][0], prof[i + 1][0], t), lerp(prof[i][1], prof[i + 1][1], t)]; };
    mesh.skin((u, w) => { const [q, y] = at(w), a = u * TAU; return [Math.cos(a) * q, y, -Math.sin(a) * q]; }, 64, 24, 0);
    return { mesh, dist: (x, y, z) => Math.min(Math.hypot(x - c[0], y - c[1], z - c[2]) - r, Math.max(Math.hypot(x, z) - 0.42, y - 0.08)) };
  },
  ghost() {
    /* a dome that flares into a wavy hem, with two stubby arms pushed out from inside */
    const top = 1.74, rad = (y) => { const h = clamp(y / top); return h > 0.62 ? 0.50 * Math.sqrt(Math.max(0, 1 - ((h - 0.62) / 0.38) ** 2.3)) : 0.50 + 0.30 * ((0.62 - h) / 0.62) ** 1.7; };
    const wave = (a, y) => { const k = clamp(1 - y / 0.95); return 1 + k * k * (0.105 * Math.cos(a * 7 + 0.6) + 0.035 * Math.cos(a * 3 + 1.9)); };
    const arm = (a, y) => { let s = 0; for (const c of [0.30, Math.PI - 0.30]) { let d = a - c; d -= TAU * Math.round(d / TAU); s += Math.exp(-((d / 0.30) ** 2) - ((y - 0.98 - 0.05 * Math.cos(d * 5)) / 0.115) ** 2); } return s * 0.26; };
    const mesh = new Mesh(); mesh.skin((u, w) => { const k = clamp(w), y = top * Math.sin(k * Math.PI / 2) ** 1.15, a = u * TAU, r = rad(y) * wave(a, y) + arm(a, y); return [Math.cos(a) * r, y + (1 - k) ** 8 * 0.05 * (1 + Math.cos(a * 7 + 0.6)), -Math.sin(a) * r]; }, 168, 84, 3);
    return { mesh, dist: (x, y, z) => { const a = Math.atan2(-z, x), q = Math.hypot(x, z), yy = clamp(y, 0, top - 0.02), d = (q - rad(yy) * wave(a, yy) - arm(a, yy)) * 0.82, dome = Math.hypot(x, y - top * 0.62, z) - 0.56; return y > top * 0.62 ? Math.max(Math.min(d, dome), y - top) : d; } };
  },
};
const ORDER = ['ray', 'dog', 'ball', 'ghost'];

/* ---------------------------------------------------------------- shaders */
const SIM = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D;
layout(location = 0) out vec4 oX; layout(location = 1) out vec4 oV;
uniform sampler2D uX, uV; uniform sampler3D uSA, uSB; uniform float uMorph, uDt, uTight; uniform vec3 uG0, uG1, uHand, uHandV, uWind, uGust; uniform vec4 uPuff; uniform vec3 uOff[25], uHold; uniform vec2 uSlip; uniform float uHeap, uLag;
const ivec2 S = ivec2(${NX}, ${NZ}); const float L = ${CELL}, SKIN = .040;
vec3 x, v, f = vec3(0.), drag = vec3(0.); ivec2 c;
bool has(ivec2 q){ return q.x >= 0 && q.y >= 0 && q.x < S.x && q.y < S.y; }
vec3 X(ivec2 o){ return texelFetch(uX, c + o, 0).xyz; }
void thread(ivec2 o, float rest, float k){
  if (!has(c + o)) return; vec3 d = X(o) - x; float l = length(d), e = l - rest;
  f += d / max(l, 1e-6) * e * (e > 0. ? k : k * .35); drag += texelFetch(uV, c + o, 0).xyz - v;
}
/* a line of three points wants to be straight */
void fold(ivec2 o, float k){
  bool a = has(c - o), b = has(c + o); vec3 m = a ? X(-o) : x, p = b ? X(o) : x;
  if (a && b) f += k * 2. * (m - 2. * x + p);
  if (has(c - 2 * o)) f -= k * (X(-2 * o) - 2. * m + x);
  if (has(c + 2 * o)) f -= k * (x - 2. * p + X(2 * o));
}
float field(vec3 p){ vec3 u = (p - uG0) / uG1; return mix(texture(uSA, u).r, texture(uSB, u).r, uMorph); }
void main(){
  c = ivec2(gl_FragCoord.xy); x = texelFetch(uX, c, 0).xyz; v = texelFetch(uV, c, 0).xyz;
  thread(ivec2(1,0), L, .44); thread(ivec2(-1,0), L, .44); thread(ivec2(0,1), L, .44); thread(ivec2(0,-1), L, .44);
  thread(ivec2(1,1), L * 1.41421, .035); thread(ivec2(-1,1), L * 1.41421, .035); thread(ivec2(1,-1), L * 1.41421, .035); thread(ivec2(-1,-1), L * 1.41421, .035);
  fold(ivec2(1,0), .0016); fold(ivec2(0,1), .0016);
  vec3 du = X(ivec2(has(c + ivec2(1,0)) ? 1 : 0, 0)) - X(ivec2(has(c - ivec2(1,0)) ? -1 : 0, 0)), dv = X(ivec2(0, has(c + ivec2(0,1)) ? 1 : 0)) - X(ivec2(0, has(c - ivec2(0,1)) ? -1 : 0));
  vec3 n = normalize(cross(dv, du) + 1e-9), rel = v - uWind;
  { vec3 q = x - uPuff.xyz; float w = uPuff.w * exp(-dot(q, q) * 2.2); rel -= uGust * w; }
  v += f / uDt + drag * uLag;
  v += uDt * (vec3(0., -5.6, 0.) - n * dot(n, rel) * 1.15 - rel * .10);
  float sp = length(v); if (sp > 13.) v *= 13. / sp;
  x += v * uDt;
  /* the hidden object: push out, stop, rub */
  vec3 u = (x - uG0) / uG1;
  if (all(greaterThan(u, vec3(.01))) && all(lessThan(u, vec3(.99)))) {
    float d = field(x);
    if (d < SKIN) {
      const float e = .035; vec3 g = normalize(vec3(field(x + vec3(e,0,0)) - field(x - vec3(e,0,0)), field(x + vec3(0,e,0)) - field(x - vec3(0,e,0)), field(x + vec3(0,0,e)) - field(x - vec3(0,0,e))) + 1e-7);
      x += g * min(SKIN - d, .02); float vn = dot(v, g), j = max(-vn, 0.); if (vn < 0.) v -= g * vn;
      vec3 t = v - g * dot(v, g); float s = length(t); if (s > 1e-7) v -= t * min(1., uSlip.x * j / s);
    }
  }
  vec2 m = vec2(c) * L; float fl = .012 + uHeap * (.13 * pow(.5 + .5 * sin(m.x * 3.9 + 1.7 * sin(m.y * 2.1 + 1.)), 1.6) * (.45 + .55 * sin(m.y * 4.6 + 1.3 * sin(m.x * 1.7)) * sin(m.y * 1.9 + .6)) + .05 * (.5 + .5 * sin(m.x * 8.3 - m.y * 5.7)));
  if (x.y < fl) { x.y = fl; float j = max(-v.y, 0.); v.y = max(v.y, 0.); vec2 t = v.xz; float s = length(t); if (s > 1e-7) v.xz -= t * min(1., uSlip.y * j / s); }
  if (uHold.z > .5) { ivec2 h = c - ivec2(uHold.xy + .5); if (abs(h.x) < 3 && abs(h.y) < 3) { vec3 to = uHand + uOff[(h.y + 2) * 5 + h.x + 2]; to.y = max(to.y, fl); v = uHandV; x = mix(x, to, .25); } }
  oX = vec4(x, 1.); oV = vec4(v, 0.);
}`;

/* one smooth surface through the net: cubic B-splines, so the folds have no corners */
const SPLINE = `
const ivec2 S = ivec2(${NX}, ${NZ}); uniform sampler2D uX;
vec3 at(ivec2 i){ ivec2 m = S - 1, c = clamp(i, ivec2(0), m); vec3 p = texelFetch(uX, c, 0).xyz; ivec2 o = c - i; if (o.x != 0 || o.y != 0) p = 2. * p - texelFetch(uX, clamp(c + o, ivec2(0), m), 0).xyz; return p; }
vec4 bs(float t){ float a = 1. - t; return vec4(a*a*a, 3.*t*t*t - 6.*t*t + 4., -3.*t*t*t + 3.*t*t + 3.*t + 1., t*t*t) / 6.; }
vec4 bd(float t){ float a = 1. - t; return vec4(-a*a, 3.*t*t - 4.*t, -3.*t*t + 2.*t + 1., t*t) / 2.; }
vec3 surf(vec2 g){ ivec2 i = ivec2(floor(g)); vec4 a = bs(g.x - float(i.x)), b = bs(g.y - float(i.y)); vec3 p = vec3(0.); for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) p += a[x] * b[y] * at(i + ivec2(x - 1, y - 1)); return p; }`;
const SLOPE = `${SPLINE}
uniform vec2 uRes; uniform int uTan;
void main(){
  vec2 g = (gl_FragCoord.xy - .5) / (uRes - 1.) * vec2(S - 1); ivec2 i = ivec2(floor(g)); vec2 f = g - vec2(i);
  vec4 a = bs(f.x), b = bs(f.y), da = bd(f.x), db = bd(f.y); vec3 pu = vec3(0.), pv = vec3(0.);
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { vec3 p = at(i + ivec2(x - 1, y - 1)); pu += da[x] * b[y] * p; pv += a[x] * db[y] * p; }
  vec3 n = normalize(cross(pv, pu) + 1e-9); o = uTan == 1 ? vec4(normalize(pu + 1e-9), 0.) : vec4(n, 0.);
}`;
/* how closed in each spot of cloth is, above and below, found on the net itself: no noise, no screen tricks */
const CLOSED = `
const ivec2 S = ivec2(${NX}, ${NZ}); uniform sampler2D uX, uN;
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy); vec3 p = texelFetch(uX, c, 0).xyz, n = normalize(texture(uN, gl_FragCoord.xy / vec2(S)).xyz); vec2 occ = vec2(0.); float w = 0.;
  for (int r = 0; r < 5; r++) { float R = float(r * r) * .9 + 2.; for (int k = 0; k < 10; k++) {
    float a = (float(k) + .5 * float(r)) * .62832; ivec2 q = c + ivec2(round(vec2(cos(a), sin(a)) * R)); w += 1.; if (q.x < 0 || q.y < 0 || q.x >= S.x || q.y >= S.y) continue;
    vec3 d = texelFetch(uX, q, 0).xyz - p; float l = length(d); d /= l + 1e-6; float e = dot(d, n), fall = 1. / (1. + l * l * 5.); occ += max(vec2(e, -e) - .06, 0.) * fall;
  } }
  vec2 fl = max(vec2(-n.y, n.y), 0.) * exp(-p.y * 3.); o = vec4(1. - clamp(occ / w * 2.6, 0., .94), 1. - fl * .75);
}`;

const SHADOW_VS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
layout(location = 0) in vec2 g; uniform mat4 uVP; ${SPLINE}
void main(){ gl_Position = uVP * vec4(surf(g), 1.); }`;
const SHADOW_OBJ_VS = `#version 300 es
precision highp float; layout(location = 0) in vec3 p; uniform mat4 uVP, uM; void main(){ gl_Position = uVP * uM * vec4(p, 1.); }`;
const EMPTY = `void main(){ o = vec4(1.); }`;
/* seen from under the floor: how close is anything to touching it */
const NEAR_VS = SHADOW_VS.replace('void main()', 'out float vY; void main()').replace('gl_Position = uVP * vec4(surf(g), 1.);', 'vec3 q = surf(g); vY = q.y; gl_Position = uVP * vec4(q, 1.);');
const NEAR_OBJ_VS = `#version 300 es
precision highp float; layout(location = 0) in vec3 p; uniform mat4 uVP, uM; out float vY; void main(){ vec4 q = uM * vec4(p, 1.); vY = q.y; gl_Position = uVP * q; }`;
const NEAR_FS = `in float vY; void main(){ o = vec4(exp(-max(vY, 0.) * 5.5), exp(-max(vY, 0.) * 1.6), 0., 1.); }`;
const BLUR = `uniform sampler2D uT; uniform vec2 uD; void main(){ vec2 u = gl_FragCoord.xy / vec2(textureSize(uT, 0)); vec4 s = texture(uT, u) * .2; for (int i = 1; i < 6; i++) { float w = .2 * exp(-float(i * i) * .13); s += (texture(uT, u + uD * float(i)) + texture(uT, u - uD * float(i))) * w; } o = s / 1.09; }`;

const LIGHT = `
precision highp sampler2DArrayShadow; precision highp sampler3D;
#define LAMPS ${LAMPS}
uniform vec3 uEye; uniform float uKey, uSpots, uSpin, uFlip; uniform vec2 uRes; uniform int uTaps;
uniform sampler2DArrayShadow uShadow; uniform mat4 uL[LAMPS]; uniform vec3 uLP[LAMPS];
uniform vec3 uKC, uKU, uKV, uKN, uRC, uRU, uRV, uRN; uniform vec2 uKS, uRS; uniform sampler2D uNear, uMirror;
const vec3 KEY = vec3(1., .93, .85), RIM = vec3(1., .80, .74), WINE = vec3(.056, .0034, .0084), BALL = vec3(0., .84, 0.);
${GLSL.hash}
float bar(float x, float h, float b){ return smoothstep(-h - b, -h + b, x) - smoothstep(h - b, h + b, x); }
float panel(vec3 p, vec3 r, vec3 c, vec3 n, vec3 u, vec3 v, vec2 s, vec2 b){
  float d = -dot(r, n); if (d < .03) return 0.; float t = dot(p - c, n) / d; vec3 q = p + r * t - c; b = b * t + .015;
  return bar(dot(q, u), s.x, b.x) * bar(dot(q, v), s.y, b.y) * smoothstep(.03, .2, d);
}
/* blur along the threads bt, across them bb */
vec3 lamps(vec3 p, vec3 r, vec3 T, vec3 B, float bt, float bb){
  vec2 k = sqrt(vec2(pow(bt * dot(T, uKU), 2.) + pow(bb * dot(B, uKU), 2.), pow(bt * dot(T, uKV), 2.) + pow(bb * dot(B, uKV), 2.)) + bt * bt * .3);
  vec2 m = sqrt(vec2(pow(bt * dot(T, uRU), 2.) + pow(bb * dot(B, uRU), 2.), pow(bt * dot(T, uRV), 2.) + pow(bb * dot(B, uRV), 2.)) + bt * bt * .3);
  return KEY * uKey * 15. * panel(p, r, uKC, uKN, uKU, uKV, uKS, k) + RIM * (2.5 + 3.5 * uKey) * panel(p, r, uRC, uRN, uRU, uRV, uRS, m);
}
vec3 roomOf(vec3 r){ float u = r.y; vec3 c = mix(vec3(.022, .0020, .0044), vec3(.060, .0056, .0116), smoothstep(-.15, .5, u)); return c * (.55 + .45 * uKey) * (1. + .9 * smoothstep(.2, 1., u)); }
/* how much of the softbox each spot can see, one shadow per point on the lamp */
float seen(vec3 p, vec3 n, float jit, out float front, out float back){
  float vis = 0.; front = 0.; back = 0.; float a0 = jit * 6.2832;
  for (int i = 0; i < LAMPS; i++) {
    vec3 l = uLP[i] - p; float d = length(l); l /= d; vec4 q = uL[i] * vec4(p + l * .045 + n * .006, 1.); vec3 s = q.xyz / q.w * .5 + .5; float v = 0.;
    if (abs(s.x - .5) > .495 || abs(s.y - .5) > .495) v = 1.; else for (int k = 0; k < uTaps; k++) { float a = a0 + float(i) * 2.4 + float(k) * 2.0944; v += texture(uShadow, vec4(s.xy + vec2(cos(a), sin(a)) * (.0022 + .0022 * float(k)), float(i), s.z - .0004)) / float(uTaps); }
    float c = dot(n, l), f = 34. / (d * d) ; vis += v; front += max(c, 0.) * v * f; back += max(-c, 0.) * v * f;
  }
  front /= float(LAMPS); back /= float(LAMPS); return vis / float(LAMPS);
}
/* the mirror ball: which tile would throw the lamp's light here, and how well is it aimed */
vec3 spots(vec3 p, vec3 n){
  if (uSpots < .01) return vec3(0.); vec3 d = p - BALL; float L = length(d); d /= L; vec3 sum = vec3(0.);
  for (int i = 0; i < 2; i++) {
    vec3 l = normalize((i == 0 ? uKC : uRC) - BALL), h = l + d; float open = smoothstep(.45, .95, length(h)); h = normalize(h); float s = sin(uSpin), c = cos(uSpin); h.xz = mat2(c, -s, s, c) * h.xz;
    float row = (asin(clamp(h.y, -1., 1.)) / 3.14159 + .5) * 26., r = floor(row), n2 = max(3., floor(52. * cos((r + .5) / 26. * 3.14159 - 1.5708))), col = (atan(h.z, h.x) / 6.28318 + .5) * n2; vec2 f = vec2(fract(col), fract(row)) - .5;
    float g = hash12(vec2(floor(col), r) + 7.), e = i == 0 ? .24 : .15; f += (vec2(g, fract(g * 17.)) - .5) * .4; vec2 q = max(abs(f) - e + .09, 0.); float m = smoothstep(.13, .035, length(q)) * open * smoothstep(.97, .85, abs(h.y));
    sum += m * (.25 + 1.3 * g * g) * (i == 0 ? vec3(1., .92, .80) : vec3(1., .62, .40) * .55);
  }
  return sum * uSpots * max(dot(n, -d), 0.) * 3.4 / (1. + L * L * .10);
}
vec3 wallTone(vec3 w){ vec2 q = (w.xy - vec2(.30, 1.35)) * vec2(.27, .38); return WINE * (.13 + 2.35 * exp(-dot(q, q) * 1.2)) * (.35 + .65 * uKey); }
vec3 floorTone(vec3 p){ vec2 q = p.xz - vec2(.1, .25); return WINE * (.55 + 2.3 * exp(-dot(q, q) * .085)); }
`;

const STAGE = `${LIGHT}
uniform mat3 uCam; uniform vec2 uView;
void main(){
  vec2 s = gl_FragCoord.xy / uRes, uv = s * 2. - 1.; vec3 rd = normalize(uCam * vec3(uv * uView, -1.)); rd.y *= uFlip;
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  /* back wall, one pool of light on it */
  float tw = (-4.6 - uEye.z) / min(rd.z, -.05); vec3 w = uEye + rd * tw; 
  vec3 col = wallTone(w) + WINE * 3. * spots(w, vec3(0., 0., 1.)) * 3.;
  if (rd.y < -.002) {
    vec3 p = uEye - rd * (uEye.y / rd.y); float front, back, vis = seen(p, vec3(0., 1., 0.), jit, front, back);
    vec2 nu = vec2(p.x / 10. + .5, (p.z + 3.4) / 7.5), nr = texture(uNear, nu).rg; if (nu.x < 0. || nu.x > 1. || nu.y < 0. || nu.y > 1.) nr = vec2(0.);
    vec3 fl = WINE * (front * uKey * 1.15 + .16 + .10 * uKey) * (1. - .80 * nr.r) * (1. - .45 * nr.g) + WINE * 6. * spots(p, vec3(0., 1., 0.)) * (1. - nr.r);
    vec3 rr = reflect(rd, vec3(0., 1., 0.)); float F = .07 + .80 * pow(1. - max(-rd.y, 0.), 4.2); 
    float h = clamp(textureLod(uMirror, s, 4.).a - 1., 0., 3.); float lod = clamp(.6 + h * 3.0, 0., 5.); vec3 m = vec3(0.); float mw = 0.;
    for (int i = 0; i < 5; i++) { float a = jit * 6.28 + float(i) * 1.2566; vec2 o2 = vec2(cos(a), sin(a)) * exp2(lod) * .42 / vec2(textureSize(uMirror, 0)); m += textureLod(uMirror, s + o2, lod).rgb; mw += 1.; }
    fl = mix(fl, m / mw, F * .85);
    float far = smoothstep(-1.7, -4.4, p.z); col = mix(fl, col, far);
  }
  o = vec4(max(col, 0.), 1.7);
}`;

const CLOTH_VS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
layout(location = 0) in vec2 g; uniform mat4 uVP; out vec3 vP; out vec2 vG; ${SPLINE}
void main(){ vec3 p = surf(g); vP = p; vG = g / vec2(S - 1); gl_Position = uVP * vec4(p, 1.); }`;
const CLOTH = `${LIGHT}
/* satin keeps its own colour: only half of the room's red gets into it */
vec3 own(vec3 c){ return mix(c, vec3(dot(c, vec3(.45, .4, .15))), .6); }
in vec3 vP; in vec2 vG; uniform sampler2D uN, uTg, uAO; uniform vec3 uBody, uDye, uSheen; uniform float uClip;
void main(){
  if (vP.y < uClip) discard;
  vec2 ts = vec2(textureSize(uN, 0)), tu = (vG * (ts - 1.) + .5) / ts; vec3 N = normalize(texture(uN, tu).xyz), T = normalize(texture(uTg, tu).xyz), V = normalize(uEye - vP);
  float up = dot(N, V) >= 0. ? 1. : -1.; N *= up; float nv = dot(N, V);
  vec2 as = vec2(textureSize(uAO, 0)); vec4 ao4 = texture(uAO, (vG * (as - 1.) + .5) / as); float ao = (up > 0. ? ao4.x : ao4.y) * (up > 0. ? ao4.z : ao4.w), aoIn = up > 0. ? ao4.y : ao4.x;
  /* the hem: a folded edge with a line of stitches */
  vec2 e = min(vG, 1. - vG) * vec2(${((NX - 1) * CELL).toFixed(3)}, ${((NZ - 1) * CELL).toFixed(3)}); float edge = min(e.x, e.y); vec3 out3 = normalize(e.x < e.y ? (vG.x < .5 ? -T : T) : cross(N, T) * (vG.y < .5 ? 1. : -1.) * up);
  float roll = smoothstep(.062, .052, edge) - smoothstep(.05, .036, edge); N = normalize(N - out3 * roll * .45 + out3 * smoothstep(.012, .0, edge) * .7);
  /* the weave: threads differ a little, and the light runs along them */
  float slub = hash12(vec2(floor(vG.y * 1900.), floor(vG.x * 26.))) - .5, far = clamp(1. - fwidth(vG.y) * 1900. * .33, 0., 1.);
  vec3 B = normalize(cross(N, T)); T = cross(B, N);
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), front, back, vis = seen(vP, N, jit, front, back);
  vec3 white = vec3(0.), dye = vec3(0.); float W = 0., D = 0.;
  for (int i = 0; i < 13; i++) {
    float a = (float(i) - 6.) / 6., ph = a * .80, w = exp(-a * a * 5.5), d = exp(-a * a * 1.7); vec3 m = cos(ph) * N + sin(ph) * B; float c = dot(m, V); W += w; D += d; if (c < .015) continue;
    vec3 R = reflect(-V, m); float hz = smoothstep(-.12, .22, dot(R, N)), F = .040 + .96 * pow(1. - c, 5.);
    white += w * hz * F * lamps(vP, R, T, B, .050, .34); dye += d * hz * (.55 + .45 * c) * (lamps(vP, R, T, B, .20, .40) + own(roomOf(R)) * 2.);
  }
  white /= W; dye /= D; float shine = up > 0. ? 1. : .38; float lit = mix(vis, 1., .05);
  vec3 body = up > 0. ? uBody : uBody * .82;
  vec3 deep = mix(body * body * 1.6, body, ao);                                   // light caught in a fold comes out redder
  vec3 amb = (own(roomOf(vec3(0., .9 * N.y, 0.))) * 4. + WINE * 1.3 * max(-N.y, 0.) + .010) * ao;
  vec3 col = deep * (front * uKey * .40 + back * uKey * .10 * aoIn) + body * amb * 1.5;
  col += uDye * dye * .20 * lit * mix(.45, 1., ao) * shine;
  col += uSheen * white * 1.2 * lit * mix(.35, 1., ao) * shine * (1. + slub * .5 * far);
  col += (uBody * 2.4 + uDye * .25) * spots(vP, N) * mix(.4, 1., ao);
  col *= 1. - .22 * smoothstep(.004, .0, abs(edge - .05));
  o = vec4(col, 1. + vP.y);
}`;

const THING_VS = `#version 300 es
precision highp float; layout(location = 0) in vec3 p; layout(location = 1) in vec3 n; layout(location = 2) in vec3 a; uniform mat4 uVP, uM; out vec3 vP, vN, vO, vA;
void main(){ vec4 q = uM * vec4(p, 1.); vP = q.xyz; vN = mat3(uM) * n; vO = p; vA = a; gl_Position = uVP * q; }`;
const THING = `${LIGHT}
in vec3 vP, vN, vO, vA; uniform sampler3D uSDF; uniform vec3 uG0, uG1, uTint; uniform vec4 uFace; uniform mat4 uM; uniform float uClip, uAsk;
float field(vec3 p){ vec3 u = (p - uG0) / uG1; return any(lessThan(u, vec3(0.))) || any(greaterThan(u, vec3(1.))) ? .3 : texture(uSDF, u).r; }
vec3 slope(vec3 p){ const vec2 e = vec2(.05, 0.); return normalize(vec3(field(p + e.xyy) - field(p - e.xyy), field(p + e.yxy) - field(p - e.yxy), field(p + e.yyx) - field(p - e.yyx)) + 1e-6); }
/* what a polished surface sees: the lamps, the room, the floor, and itself */
vec3 around(vec3 p, vec3 r, float b){
  vec3 c = roomOf(r) * 1.3; if (r.z < -.02) c = mix(c, wallTone(p + r * ((-4.6 - p.z) / r.z)) * 1.15, smoothstep(.02, .3, -r.z));
  if (r.y < -.01) { vec3 q = p - r * (p.y / r.y); float d = length(q - p); vec2 nr = texture(uNear, vec2(q.x / 10. + .5, (q.z + 3.4) / 7.5)).rg; c = mix(floorTone(q) * (.3 + 1.5 * uKey) * (1. - .85 * nr.r) * (1. - .4 * nr.g), c, smoothstep(4., 11., d)) + WINE * 5. * spots(q, vec3(0., 1., 0.)); }
  c += lamps(p, r, vec3(1., 0., 0.), vec3(0., 1., 0.), b, b) * .30;
  return c;
}
vec3 cards(vec3 p, vec3 r, float b){
  float over = panel(p, r, vec3(.5, 5.2, 1.2), vec3(0., -1., 0.), vec3(1., 0., 0.), vec3(0., 0., 1.), vec2(2.3, 1.1), vec2(b)), side = panel(p, r, vec3(5.2, 1.9, 2.6), normalize(vec3(-1., 0., -.5)), normalize(vec3(-.5, 0., 1.)), vec3(0., 1., 0.), vec2(1.0, 1.7), vec2(b)), low = panel(p, r, vec3(-.6, .75, 7.), vec3(0., 0., -1.), vec3(1., 0., 0.), vec3(0., 1., 0.), vec2(3.4, .42), vec2(b));
  return vec3(1., .95, .90) * (over * 3.2 + side * 2.1 + low * .9 + .10 + .30 * smoothstep(-.1, .9, r.y)) * (.25 + .75 * uKey);
}
void main(){
  if (vP.y < uClip) discard;
  vec3 N = normalize(vN), V = normalize(uEye - vP); if (dot(N, V) < 0.) N = normalize(N - V * dot(N, V) * 1.02); float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), front, back; vec3 col;
  int m = int(vA.z + .5);
  if (m == 1) { /* balloon skin: pleats where it was twisted */
    float e = min(vA.y, 1. - vA.y), k = exp(-e * 17.); float a = vA.x * 6.2832; vec3 side = normalize(cross(N, vec3(.31, .8, .52))); N = normalize(N + side * k * .5 * sin(a * 11. + sin(a * 3.) * 1.5)); }
  if (m == 0) { vec3 w = vO * 3.1; N = normalize(N + .0035 * vec3(sin(w.y * 2.3 + w.x), sin(w.x * 2.1 + w.z), sin(w.x * 1.7 + w.y * 1.3))); }
  float nv = max(dot(N, V), .001), vis = seen(vP + N * .012, N, jit, front, back), F = pow(1. - nv, 5.), nb = clamp(length(fwidth(N)) * .9, 0., .5), ao = clamp(.35 + field(vP + N * .22) * 3., .25, 1.);
  /* which way does this spot look? tiles each have their own tilt */
  vec3 R = reflect(-V, N), p = vP + N * .012, tint = vec3(1.); float b = .012 + nb, tile = 1., g2 = 0.;
  if (m == 2) {
    vec3 q = normalize(vO - BALL); float s = sin(uSpin), c = cos(uSpin); q.xz = mat2(c, -s, s, c) * q.xz; float row = (asin(clamp(q.y, -1., 1.)) / 3.14159 + .5) * 26., r = floor(row), la = (r + .5) / 26. * 3.14159 - 1.5708, n2 = max(3., floor(52. * cos(la))), cc = (atan(q.z, q.x) / 6.28318 + .5) * n2, k = floor(cc); vec2 f = vec2(fract(cc), fract(row)) - .5;
    float lo = ((k + .5) / n2 - .5) * 6.28318, g = hash12(vec2(k, r) + 7.); g2 = fract(g * 91.7); vec3 t = normalize(vec3(cos(la) * cos(lo), sin(la), cos(la) * sin(lo)) + (vec3(g, g2, fract(g * 37.)) - .5) * .055); t.xz = mat2(c, s, -s, c) * t.xz; t = normalize(mat3(uM) * t);
    vec2 fw = min(vec2(fwidth(cc), fwidth(row)), vec2(.4)), ed = smoothstep(vec2(.5), vec2(.5) - .05 - fw, abs(f)); tile = ed.x * ed.y; R = reflect(-V, t); b = .04; }
  /* a balloon dog can see itself: walk along the reflection through the distance grid, bounce once */
  if (m == 1) { float t = .05; for (int i = 0; i < 20; i++) { float d = field(p + R * t); if (d < .008) { p += R * t; vec3 n = slope(p); R = reflect(R, n); p += n * .02; tint = uTint * .85; b += .05; break; } t += max(d, .02); if (t > 1.9) break; } }
  vec3 see = around(p, R, b), shop = m == 1 || m == 2 ? cards(p, R, b + .02) : vec3(0.);
  if (m == 0) { /* lacquer: almost nothing of its own, everything borrowed. A white card stands out of frame for it to borrow */
    if (R.z > .2) { vec3 q = vP + R * ((5.5 - vP.z) / R.z); float k = q.y * 1.15 + q.x * .50 + .52; see += vec3(1., .86, .82) * smoothstep(-nb * 4. - .02, nb * 4. + .02, k) * exp(-max(k, 0.) * 1.55) * 5.2 * uKey; }
    col = vec3(.0030, .0022, .0026) * (front * uKey * 2. + .4) + min(see, vec3(9.)) * (.048 + .95 * F) + WINE * .4 * spots(vP, N); }
  else if (m == 1) col = min((see + shop) * tint, vec3(7.)) * (uTint + (1. - uTint) * F) * 1.25 + uTint * uTint * front * uKey * .03;
  else if (m == 2) { col = (see * 1.3 + shop * 1.5) * (.35 + 1.3 * g2 * g2) + roomOf(R) + vec3(1., .9, .8) * pow(max(dot(R, normalize(uKC - vP)), 0.), 260.) * 14. * vis; col = mix(vec3(.006, .004, .005), col, tile) * mix(.55, 1., ao); }
  else { /* porcelain, with two painted eyes */
    vec3 alb = vec3(.80, .775, .755), glow = vec3(.55, .30, .26); vec2 e = vO.xy - vec2(0., 1.235) - uFace.xy * vec2(.055, .035); float open = max(uFace.z, .05), eye = 1.; vec2 k = vec2(abs(e.x) - .155, e.y) / vec2(.066, .118 * open); float ey = length(k); if (vO.z > 0.) eye = smoothstep(1. - fwidth(ey), 1. + fwidth(ey), ey);
    vec2 mo = (e - vec2(0., -.215)) / vec2(.05 + .03 * uFace.w, .012 + .075 * uFace.w); float ml = length(mo); if (vO.z > 0.) eye *= mix(1., smoothstep(1. - fwidth(ml), 1. + fwidth(ml), ml), smoothstep(.05, .2, uFace.w));
    float cav = clamp(.5 + .5 * field(vP + N * .12) / .12, 0., 1.); vec3 dif = alb * (front * uKey * .50 + glow * back * uKey * .05) + alb * (roomOf(vec3(0., N.y, 0.)) * 4.4 + WINE * 2.4 * max(.2 - N.y, 0.)) * mix(.4, 1., cav); col = dif * mix(vec3(1., .72, .68), vec3(1.), cav) + alb * spots(vP, N) * .8; col = mix(vec3(.004), col, eye) + see * (.045 + .9 * F) * mix(.55, 1., vis); }
  o = vec4(max(col, 0.), 1. + vP.y);
}`;

const FINISH = `uniform sampler2D uT; uniform vec2 uRes, uShade; uniform float uT0;
${GLSL.hash}${GLSL.tone}
vec3 soft(vec2 u, float l){ vec2 e = .5 * exp2(l) / vec2(textureSize(uT, 0)); return (textureLod(uT, u + e, l).rgb + textureLod(uT, u - e, l).rgb + textureLod(uT, u + vec2(e.x, -e.y), l).rgb + textureLod(uT, u + vec2(-e.x, e.y), l).rgb) * .25; }
void main(){
  vec2 u = gl_FragCoord.xy / uRes; vec3 c = textureLod(uT, u, 0.).rgb; vec3 b = soft(u, 2.) * .30 + soft(u, 3.) * .28 + soft(u, 4.) * .24 + soft(u, 5.) * .18; c = mix(c, b, .05);
  vec2 v = u - .5; c *= 1. - dot(v, v) * .62;
  /* the label has to stay readable whatever is dragged behind it */
  float lab = smoothstep(uShade.x * 1.35, uShade.x * .55, u.x) * smoothstep(uShade.y * 1.35, uShade.y * .6, u.y); float y = dot(c, vec3(.25, .65, .1)); c *= mix(1., min(1., .085 / max(y, 1e-4)), lab * smoothstep(.05, .14, y));
  c *= 1.25; vec3 f = 1. - exp(-c); float hi = max(f.r, max(f.g, f.b)); c = mix(f, vec3(hi), .05 * smoothstep(.8, 1., hi));
  c = srgb(clamp(c, 0., 1.)); o = vec4(c + (hash12(gl_FragCoord.xy + fract(uT0) * 61.) - .5) / 190., 1.);
}`;

/** Wait until the graphics card has done everything it was given, without stopping the page. */
const settle = async (gl) => { const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); while (gl.getSyncParameter(f, gl.SYNC_STATUS) !== gl.SIGNALED) await new Promise((r) => setTimeout(r, 8)); gl.deleteSync(f); };

/* ---------------------------------------------------------------- the room */
start(async () => {
  window.__ready = false;
  const { ui, sound, hint } = room();
  const stage = new Stage({ dpr: 2, budget: 3.4, min: 0.4 }), gl = context(stage.canvas), P = stage.pointer, r = rng(11);
  stage.canvas.style.cursor = 'grab'; stage.canvas.setAttribute('aria-label', 'A satin cloth thrown over a hidden object in a dark red studio');

  await settle(gl);

  /* textures and buffers */
  const f32 = { filter: gl.NEAREST, format: 'rgba32f' };
  const nets = [0, 1].map(() => { const x = texture(gl, null, { w: NX, h: NZ, ...f32 }), v = texture(gl, null, { w: NX, h: NZ, ...f32 }), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x.tex, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, v.tex, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); return { x, v, fb }; });
  let net = 0; const flat = gl.createVertexArray();
  const tex3 = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, t); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.R16F, GRID.nx, GRID.ny, GRID.nz); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_3D, k, v); return { tex: t, target: gl.TEXTURE_3D }; };
  const G0 = [GRID.x - GRID.c / 2, GRID.y - GRID.c / 2, GRID.z - GRID.c / 2], G1 = [GRID.nx * GRID.c, GRID.ny * GRID.c, GRID.nz * GRID.c];
  /* a thing's shape goes to the card at once; its distance grid is filled in slices, so nobody notices the work */
  const made = {};
  const plan = (id) => {
    if (made[id]) return made[id]; const { mesh, dist } = THINGS[id](), sdf = tex3(), vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.v), gl.STATIC_DRAW);
    for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 36, k * 12); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(mesh.i), gl.STATIC_DRAW); gl.bindVertexArray(null);
    return (made[id] = { id, vao, n: mesh.i.length, sdf, dist, done: 0 });
  };
  const slab = new Float32Array(GRID.nx * GRID.ny);
  const fill = (o, slices) => {
    for (; slices-- > 0 && o.done < GRID.nz; o.done++) {
      for (let j = 0, i = 0; j < GRID.ny; j++) for (let a = 0; a < GRID.nx; a++) slab[i++] = o.dist(GRID.x + a * GRID.c, GRID.y + j * GRID.c, GRID.z + o.done * GRID.c);
      gl.bindTexture(gl.TEXTURE_3D, o.sdf.tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, o.done, GRID.nx, GRID.ny, 1, gl.RED, gl.FLOAT, slab);
    }
    return o;
  };
  const make = (id) => fill(plan(id), GRID.nz);
  const sheet = (s) => {
    const w = Math.floor((NX - 1) * s) + 1, h = Math.floor((NZ - 1) * s) + 1, g = new Float32Array(w * h * 2), id = new Uint32Array((w - 1) * (h - 1) * 6); let k = 0;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { g[k++] = Math.min(i / (w - 1) * (NX - 1), NX - 1.0001); g[k++] = Math.min(j / (h - 1) * (NZ - 1), NZ - 1.0001); } k = 0;
    for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i; if ((i + j) & 1) id.set([a, a + 1, a + w, a + 1, a + w + 1, a + w], k); else id.set([a, a + w + 1, a + w, a, a + 1, a + w + 1], k); k += 6; }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, g, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, id, gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao, n: id.length };
  };
  const fine = sheet(2), rough = sheet(1), rougher = sheet(0.5), slow = () => stage.scale < 0.8;
  const slopeN = target(gl, NX * 4, NZ * 4), slopeT = target(gl, NX * 2, NZ * 2), closed = target(gl, NX, NZ);
  const nearA = target(gl, 320, 240), nearB = target(gl, 320, 240), nearZ = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, nearZ); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, 320, 240); gl.bindFramebuffer(gl.FRAMEBUFFER, nearA.fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, nearZ);
  const SH = 1024, shadow = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, shadow); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.DEPTH_COMPONENT24, SH, SH, LAMPS);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v);
  const shadowFB = Array.from({ length: LAMPS }, (_, i) => { const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, shadow, 0, i); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); return fb; });

  const sim = new Program(gl, SIM), slope = new Program(gl, SLOPE), closedIn = new Program(gl, CLOSED), shade = new Program(gl, EMPTY, SHADOW_VS), shadeObj = new Program(gl, EMPTY, SHADOW_OBJ_VS), near = new Program(gl, NEAR_FS, NEAR_VS), nearObj = new Program(gl, NEAR_FS, NEAR_OBJ_VS), blur = new Program(gl, BLUR);
  const back = new Program(gl, STAGE), satin = new Program(gl, CLOTH, CLOTH_VS), solid = new Program(gl, THING, THING_VS), finish = new Program(gl, FINISH);
  await settle(gl); await warm();
  for (const p of [back, satin, solid]) if (p.u.uShadow) p.u.uShadow.unit = 14;
  const shadowTex = { tex: shadow, target: gl.TEXTURE_2D_ARRAY };

  /* lamps: a big soft one front left, a tall strip behind right */
  const aimLamp = (c, to, w, h) => { const n = unit(sub(to, c)), u = unit(cross(n, [0, 1, 0])), v = cross(u, n); return { c, n, u, v, s: [w, h] }; };
  const key = aimLamp([-3.0, 4.7, 3.1], [0.1, 0.6, 0], 1.55, 1.15), rim = aimLamp([4.3, 2.6, -2.5], [0, 0.8, 0], 0.32, 1.9);
  const lampP = new Float32Array(LAMPS * 3), lampM = new Float32Array(LAMPS * 16);
  for (let i = 0; i < LAMPS; i++) { const a = ((i + 1) * 0.7548776662) % 1 * 2 - 1, b = ((i + 1) * 0.5698402910) % 1 * 2 - 1, p = add(add(key.c, key.u, a * key.s[0] * 0.92), key.v, b * key.s[1] * 0.92); lampP.set(p, i * 3); lampM.set(mul(persp(1.12, 1, 1.5, 13), look(p, [0.2, 0.3, 0.1])), i * 16); }
  const under = mul(new Float32Array([1 / 5, 0, 0, 0, 0, 0, 0.3, 0, 0, 1 / 3.75, 0, 0, 0, -0.35 / 3.75, -0.98, 1]), new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]));

  /* screen-sized targets */
  let hdr, ms, mirror; const free = () => { hdr?.free(); mirror?.free(); if (ms) { gl.deleteFramebuffer(ms.fb); gl.deleteRenderbuffer(ms.c); gl.deleteRenderbuffer(ms.d); } if (mirror) gl.deleteRenderbuffer(mirror.d); };
  const mips = (t) => { gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_2D); };
  const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
  let eye = [0, 0, 0], VP, MVP, cam = new Float32Array(9), view = [1, 1], fov = 0.5, aspect = 1.6, portrait = false;
  stage.onResize(() => {
    const w = stage.canvas.width, h = stage.canvas.height; free(); hdr = target(gl, w, h); mips(hdr);
    const mw = Math.max(2, w >> 1), mh = Math.max(2, h >> 1); mirror = target(gl, mw, mh); mips(mirror); mirror.d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, mirror.d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, mw, mh); gl.bindFramebuffer(gl.FRAMEBUFFER, mirror.fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, mirror.d);
    ms = { fb: gl.createFramebuffer(), c: gl.createRenderbuffer(), d: gl.createRenderbuffer(), w, h }; gl.bindFramebuffer(gl.FRAMEBUFFER, ms.fb);
    gl.bindRenderbuffer(gl.RENDERBUFFER, ms.c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA16F, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, ms.c);
    gl.bindRenderbuffer(gl.RENDERBUFFER, ms.d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, ms.d); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    portrait = stage.h > stage.w; aspect = stage.w / stage.h;
  });
  let sway = 0, tilt = 0;
  const aim = (dt, t) => {
    const still = calm(), wantS = still ? 0 : Math.sin(t * 0.21) * 0.05 + (P.user && !hand.on ? clamp(P.nx, -1, 1) * 0.07 : 0), wantT = still ? 0 : (P.user && !hand.on ? clamp(P.ny, -1, 1) * 0.03 : 0); sway = damp(sway, wantS, 1.6, dt); tilt = damp(tilt, wantT, 1.6, dt);
    fov = 0.46; const need = portrait ? 4.0 : Math.max(7.9 / Math.max(aspect, 0.9), 4.7), dist = portrait ? need / 2 / (Math.tan(fov / 2) * aspect) : need / 2 / Math.tan(fov / 2), to = portrait ? [0, 0.35, 0] : [-0.40, 0.55, 0], ya = 0.10 + sway, pi = (portrait ? 0.30 : 0.235) + tilt;
    eye = [to[0] + Math.sin(ya) * Math.cos(pi) * dist, to[1] + Math.sin(pi) * dist, to[2] + Math.cos(ya) * Math.cos(pi) * dist];
    const V = look(eye, to), Q = persp(fov, aspect, 0.8, 60); VP = mul(Q, V); MVP = mul(VP, new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])); cam.set([V[0], V[4], V[8], V[1], V[5], V[9], V[2], V[6], V[10]]); view = [Math.tan(fov / 2) * aspect, Math.tan(fov / 2)];
  };
  const project = (p) => { const w = VP[3] * p[0] + VP[7] * p[1] + VP[11] * p[2] + VP[15]; return [((VP[0] * p[0] + VP[4] * p[1] + VP[8] * p[2] + VP[12]) / w * 0.5 + 0.5) * stage.w, (0.5 - (VP[1] * p[0] + VP[5] * p[1] + VP[9] * p[2] + VP[13]) / w * 0.5) * stage.h, w]; };
  const ray = (px, py) => { const u = (px / stage.w * 2 - 1) * view[0], v = (1 - py / stage.h * 2) * view[1]; return unit([0, 1, 2].map((i) => cam[i] * u + cam[3 + i] * v - cam[6 + i])); };

  /* ------------------------------------------------ the cloth */
  /* the net lives on the graphics card; a copy comes back a few times a second, and never makes anybody wait */
  const pts = new Float32Array(NX * NZ * 4); let pbo = null, fence = null;
  const ask = () => { pbo = gl.createBuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, nets[net].fb); gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.bufferData(gl.PIXEL_PACK_BUFFER, pts.byteLength, gl.STREAM_READ); gl.readPixels(0, 0, NX, NZ, gl.RGBA, gl.FLOAT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); };
  const ready = () => pbo && (CAP || gl.clientWaitSync(fence, 0, 0) !== gl.TIMEOUT_EXPIRED);
  const answer = () => { gl.deleteSync(fence); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, pts); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(pbo); pbo = null; measure(); };
  /* a cloth arrives gathered: every row is laid out in uneven pleats that keep the thread at its true length */
  const lay = (y, seed = 0) => {
    const x = new Float32Array(NX * NZ * 4), v = new Float32Array(NX * NZ * 4), q = rng(31 + seed * 7), turnBy = 0.05 + 0.04 * Math.sin(seed * 2.1), ph = [q() * 6, q() * 6, q() * 6, q() * 6];
    const pleat = (a, b) => (0.135 + 0.045 * Math.sin(a * 1.3 + ph[0])) * Math.sin(a * 7.4 + Math.sin(a * 1.9 + ph[1]) * 1.7 + b * 0.35 + ph[2]) + 0.035 * Math.sin(a * 13.0 - b * 0.9 + ph[3]) + 0.085 * Math.sin(b * 5.3 + a * 1.1 + ph[1]);
    for (let j = 0; j < NZ; j++) {
      const b = (j - (NZ - 1) / 2) * CELL, row = []; let px = 0; for (let i = 0; i < NX; i++) { const a = (i - (NX - 1) / 2) * CELL, h = pleat(a, b); if (i) { const d = h - row[i - 1][1]; px += Math.sqrt(Math.max(CELL * CELL - d * d, CELL * CELL * 0.09)); } row.push([px, h]); }
      for (let i = 0; i < NX; i++) { const k = (j * NX + i) * 4; const u = row[i][0] - px / 2, w = b * 0.93, c = Math.cos(turnBy), n = Math.sin(turnBy); x[k] = u * c - w * n + 0.04; x[k + 1] = y + row[i][1]; x[k + 2] = u * n + w * c + 0.04; x[k + 3] = 1; v[k + 1] = -0.4; }
    }
    nets[net].x.update(x); nets[net].v.update(v); pts.set(x); measure();
  };
  const hand = { on: false, by: '', i: 0, j: 0, pos: [0, 0, 0], was: [0, 0, 0], to: [0, 0, 0], depth: 0, off: new Float32Array(75) }, wind = [0, 0, 0], puff = [0, 0, 0, 0], gust = [0, 0, 0];
  let under0 = make('ray'), next = null, morph = 0, carry = 0, grip = 1.3, heap = 0;
  const advance = (dt) => {
    const STEP = 1 / (slow() ? 1500 : RATE); carry = Math.min(carry + dt, 0.0205); const n = Math.floor(carry / STEP); carry -= n * STEP; if (!n) return;
    gl.bindVertexArray(flat); gl.viewport(0, 0, NX, NZ); gl.disable(gl.DEPTH_TEST); const hv = [0, 1, 2].map((c) => clamp((hand.pos[c] - hand.was[c]) / (n * STEP), -9, 9));
    sim.use().set({ uX: nets[net].x, uV: nets[net].v, uSA: under0.sdf, uSB: (next || under0).sdf, uMorph: morph, uG0: G0, uG1: G1, uDt: STEP, uLag: slow() ? .017 : .011, uWind: wind, uPuff: puff, uGust: gust, uHandV: hv, uOff: hand.off, uHold: [hand.i, hand.j, hand.on ? 1 : 0], uSlip: [grip, 0.5], uHeap: heap });
    for (let s = 0; s < n; s++) {
      if (hand.on) { const k = (s + 1) / n; gl.uniform3f(sim.u.uHand.loc, lerp(hand.was[0], hand.pos[0], k), lerp(hand.was[1], hand.pos[1], k), lerp(hand.was[2], hand.pos[2], k)); }
      const a = nets[net]; net ^= 1; gl.activeTexture(gl.TEXTURE0 + sim.u.uX.unit); gl.bindTexture(gl.TEXTURE_2D, a.x.tex); gl.activeTexture(gl.TEXTURE0 + sim.u.uV.unit); gl.bindTexture(gl.TEXTURE_2D, a.v.tex);
      gl.bindFramebuffer(gl.FRAMEBUFFER, nets[net].fb); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    hand.was = [...hand.pos];
  };

  /* where the cloth is, a few times a second: is the thing covered, is the cloth out of the picture */
  const about = { over: 1, mid: [0, 0, 0], minX: 0, maxX: 0, full: 0, speed: 0 }; let last = [0, 0, 0];
  function measure() {
    let over = 0, mx = 0, my = 0, mz = 0, lo = 9, hi = -9; for (let k = 0; k < pts.length; k += 4) { const x = pts[k], y = pts[k + 1], z = pts[k + 2]; mx += x; my += y; mz += z; if (x < lo) lo = x; if (x > hi) hi = x; if (y > 0.45 && Math.abs(x) < 1.7 && Math.abs(z) < 0.75) over++; }
    const n = NX * NZ; about.mid = [mx / n, my / n, mz / n]; about.speed = Math.hypot(about.mid[0] - last[0], about.mid[1] - last[1], about.mid[2] - last[2]); last = about.mid; about.minX = lo; about.maxX = hi; about.over = over;
  }

  /* ------------------------------------------------ the play: on, held, off, leaving, falling, settling */
  let turn = 0, state = 'on', since = 0, colour = 0, wish = null, exit = 1, light = CAP ? 1 : 0.02, spots = 0, spin = 0, hover = 0, base = 1; const boing = new Spring(0, { stiffness: 190, damping: 0.22 }), fearful = new Spring(0, { stiffness: 60, damping: 0.6 }), dim = new Spring(1, { stiffness: 14, damping: 1 });
  const look0 = SATINS.map((s) => s); let mat = { body: [...look0[0].body], dye: [...look0[0].dye], sheen: [...look0[0].sheen] };
  const wear = (i) => { colour = i; const s = SATINS[i]; mat = { body: [...s.body], dye: [...s.dye], sheen: [...s.sheen] }; dots.forEach((d, k) => d.setAttribute('aria-pressed', String(k === i))); };
  const go = (s) => { state = s; since = 0; };
  const now = () => ORDER[turn % ORDER.length];
  let quick = false;
  const drop = () => { next = null; morph = 0; wear(wish ?? (colour + 1) % SATINS.length); wish = null; lay(2.75, turn + 1); go('falling'); sound.noise({ f: 700, to: 240, d: 0.8, g: 0.10, a: 0.2, q: 0.6, wet: 0.3 }); };
  const reveal = () => {
    go('off'); const id = now(); if (id === 'ray') { sound.tone({ f: 392, d: 1.8, g: 0.07, wet: 0.7 }); sound.tone({ f: 588, d: 2.2, g: 0.045, wet: 0.7 }); }
    if (id === 'ball') { for (let i = 0; i < 6; i++) sound.tone({ f: 880 * 1.122 ** (i * 2), d: 1.2, g: 0.03, wet: 0.8, when: (sound.ctx?.currentTime || 0) + i * 0.07 }); }
    if (id === 'ghost') { boing.v = 5; fearful.x = 1; sound.tone({ f: 300, to: 520, a: 0.08, d: 0.5, g: 0.12, wet: 0.5 }); } if (id === 'dog') { boing.v = 3; squeak(); }
  };
  const squeak = () => { sound.tone({ f: 520, to: 980, type: 'triangle', d: 0.09, g: 0.12 }); sound.tone({ f: 900, to: 560, type: 'triangle', d: 0.12, g: 0.08, when: (sound.ctx?.currentTime || 0) + 0.09 }); };
  const seize = (i, j, by) => { hand.on = true; hand.by = by; hand.i = clamp(i, 2, NX - 3); hand.j = clamp(j, 2, NZ - 3); const c = (hand.j * NX + hand.i) * 4; hand.pos = [pts[c], pts[c + 1], pts[c + 2]]; hand.was = [...hand.pos]; hand.to = [...hand.pos]; for (let b = -2; b < 3; b++) for (let a = -2; a < 3; a++) { const k = ((hand.j + b) * NX + hand.i + a) * 4, o = (b + 2) * 5 + a + 2; for (let q = 0; q < 3; q++) hand.off[o * 3 + q] = (pts[k + q] - pts[c + q]) * 0.72; } };
  const letGo = () => { hand.on = false; hand.by = ''; };
  const nearest = (d, reach) => { let best = -1, bt = 1e9, close = -1, cm = 1e9; for (let k = 0; k < pts.length; k += 4) { const o = [pts[k] - eye[0], pts[k + 1] - eye[1], pts[k + 2] - eye[2]], t = o[0] * d[0] + o[1] * d[1] + o[2] * d[2], m = Math.hypot(o[0] - d[0] * t, o[1] - d[1] * t, o[2] - d[2] * t); if (m < 0.05 && t < bt) { bt = t; best = k; } if (m < cm) { cm = m; close = k; } } return best >= 0 ? { k: best / 4, hit: true } : cm < reach ? { k: close / 4, hit: false } : null; };
  const touchesThing = () => { const d = ray(P.x, P.y); let t = 5; for (let i = 0; i < 90; i++) { const p = add(eye, d, t), g = [(p[0] - GRID.x) / GRID.c, (p[1] - GRID.y) / GRID.c, (p[2] - GRID.z) / GRID.c]; t += 0.05; if (g[0] < 0 || g[1] < 0 || g[2] < 0 || g[0] >= GRID.nx || g[1] >= GRID.ny || g[2] >= GRID.nz) continue; if (made[now()].dist(p[0], p[1], p[2]) < 0.03) return true; } return false; };

  const dots = SATINS.map((s, i) => el('button', { type: 'button', className: 'dot', title: s.name, 'aria-label': s.name + ' satin', 'aria-pressed': String(i === 0), onclick: () => { wish = i; quick = true; if (state === 'gone') return; if (state === 'on' || state === 'settling' || state === 'falling') wear(i); else leave(); } }));
  dots.forEach((d, i) => d.style.setProperty('--c', SATINS[i].css)); ui.className = 'dock satin-dock';
  const more = el('button', { type: 'button', className: 'chip', onclick: () => { if (state === 'on' || state === 'settling') { const right = P.nx > -0.2 ? 1 : -1; pullOff(right); } else if (state === 'off') { quick = true; leave(); } } }, 'Next cloth'); ui.append(...dots, more);
  let auto = null;
  /** The stagehand: takes a corner and walks off with it. */
  const pullOff = (side) => { letGo(); const i = side > 0 ? NX - 16 : 15, j = Math.round(NZ * 0.62); seize(i, j, 'crew'); auto = { side, t: 0 }; go('crew'); };
  const leave = () => { if (state === 'leaving' || state === 'gone') return; letGo(); exit = about.mid[0] >= 0 ? 1 : -1; let k = 0, best = -99; for (let q = 0; q < pts.length; q += 4) { const s = pts[q] * exit + pts[q + 2] * 0.15; if (s > best) { best = s; k = q / 4; } } seize(k % NX, Math.floor(k / NX), 'crew'); go('leaving'); sound.noise({ f: 2600, to: 1400, d: 1.4, a: 0.3, g: 0.07, q: 0.5 }); };

  /* nobody there: the room pulls its own cloth off, waits, and throws the next one */
  const path = { from: null };
  stage.auto = (t) => {
    if (calm()) return { x: P.x, y: P.y, down: false };
    if (state === 'on' && since > (CAP ? 1.05 : t < 9 ? 4.2 : 2.6) && !hand.on) { const p = project([0.95, 1.36, 0.3]); path.from = p; path.t0 = t; return { x: p[0], y: p[1], down: true }; }
    if (hand.on && hand.by === 'you' && path.from) { const k = clamp((t - path.t0) / 2.35), e = k * k * (3 - 2 * k), w = stage.w, h = stage.h, s = turn % 2 ? -1 : 1; const x = path.from[0] + s * e * w * (portrait ? 0.95 : 0.62), y = path.from[1] - Math.sin(Math.min(1, e * 1.25) * Math.PI) * h * 0.13 + e * h * 0.10; return { x, y, down: k < 1 }; }
    return { x: P.x, y: P.y, down: false };
  };

  /* the first cloth has already come to rest: it was simulated once and saved (tools/rayon-bake.mjs) */
  const rest = await fetch(new URL('../assets/rayon/rest.bin', location.href)).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
  if (rest?.byteLength === NX * NZ * 6 && !params.has('bake')) { const q = new Int16Array(rest); for (let i = 0; i < NX * NZ; i++) { pts[i * 4] = q[i * 3] / 8192; pts[i * 4 + 1] = q[i * 3 + 1] / 8192; pts[i * 4 + 2] = q[i * 3 + 2] / 8192; pts[i * 4 + 3] = 1; } nets[net].x.update(pts); nets[net].v.update(new Float32Array(NX * NZ * 4)); measure(); }
  else { lay(1.72, 14); for (let i = 0; i < 260; i++) advance(1 / 60); ask(); answer(); }
  base = about.over;

  for (const id of ORDER) plan(id);
  let bed = null, hush = 0;
  stage.run((dt, t) => {
    since += dt; aim(dt, t); const todo = ORDER.find((id) => made[id].done < GRID.nz); if (todo) fill(made[todo], CAP ? GRID.nz : 1); if (ready()) answer(); if (!pbo && stage.frame % 3 === 0) ask();
    if (light < 1) { light = Math.min(1, light + dt * 0.9); if (t < 0.7) advance(1 / 60); }

    /* hands */
    if (P.pressed && state !== 'gone') {
      const d = ray(P.x, P.y), open = state === 'off' || state === 'leaving', n = open && touchesThing() ? null : nearest(d, open ? 0.35 : 9);
      if (n && (state !== 'leaving' || n.hit)) { letGo(); seize(n.k % NX, Math.floor(n.k / NX), 'you'); hand.x0 = P.x; const o = sub(hand.pos, eye); hand.depth = -(o[0] * cam[6] + o[1] * cam[7] + o[2] * cam[8]); stage.canvas.style.cursor = 'grabbing'; sound.noise({ f: 3400, to: 1800, d: 0.18, g: 0.09, q: 0.6 }); if (state === 'on' || state === 'settling' || state === 'falling' || state === 'leaving' || state === 'crew') go('held'); auto = null; }
      else if (open) { boing.v = 7; const id = now(); if (id === 'dog') squeak(); else if (id === 'ghost') { fearful.x = 1.2; sound.tone({ f: 260, to: 620, a: 0.05, d: 0.35, g: 0.14, wet: 0.5 }); } else { sound.tone({ f: id === 'ball' ? 1320 : 196, to: id === 'ball' ? 1320 : 180, d: 0.9, g: 0.10, wet: 0.6 }); } since = Math.min(since, 1); }
    }
    if (P.released && hand.by === 'you') {
      const w = stage.w, far = P.x - hand.x0, side = Math.sign(far), edge = side > 0 ? P.x > w * 0.88 : P.x < w * 0.12; stage.canvas.style.cursor = 'grab';
      /* a flick, or running out of screen, finishes the pull: on a phone there is no room to drag it all the way */
      if (state === 'held' && Math.abs(far) > w * 0.2 && (edge || P.vx * side > w * 0.9)) { hand.by = 'crew'; auto = { side, t: 0.5 }; go('crew'); }
      else { letGo(); if (state === 'held') since = 0; }
    }
    if (hand.on && hand.by === 'you') { const d = ray(P.x, P.y), f = -(d[0] * cam[6] + d[1] * cam[7] + d[2] * cam[8]), to = add(eye, d, hand.depth / f); to[1] = Math.max(to[1], 0.03); hand.to = to; }
    if (hand.on && hand.by === 'crew') {
      if (state === 'crew') { auto.t += dt; const k = smooth(0, 1.5, auto.t); hand.pos = [hand.pos[0] + auto.side * dt * (0.5 + 3.7 * k), damp(hand.pos[1], 0.75 + 0.8 * Math.sin(k * Math.PI), 6, dt), hand.pos[2] + dt * 0.3]; }
      else hand.pos = [hand.pos[0] + exit * dt * Math.min(5.6, 0.8 + since * 6), damp(hand.pos[1], 0.66, 5, dt), hand.pos[2] + dt * 0.1];
    }
    if (hand.on && hand.by === 'you') { const lim = 7.5 * dt, m = sub(hand.to, hand.pos), k = 1 - Math.exp(-dt * 15), l = Math.hypot(...m) * k, s = l > lim ? lim / l * k : k; hand.pos = add(hand.pos, m, s); }

    /* the play */
    const left = about.over / base;
    if (state === 'held' && left < 0.10) reveal();
    if (state === 'crew' && left < 0.06 && auto.t > 0.5) reveal();
    if (state === 'held' && !hand.on && left < 0.55 && since > 0.25) { exit = about.mid[0] >= 0 ? 1 : -1; wind[0] = exit * 3.2; } else wind[0] = damp(wind[0], 0, 5, dt);
    if (state === 'held' && !hand.on && left >= 0.55 && since > 1.5) go('on');
    if (state === 'off' && !hand.on && since > (now() === 'ball' ? 4.2 : now() === 'ghost' ? 3.6 : now() === 'dog' ? 2.4 : P.user ? 1.6 : 0.5) && about.minX < 5 && about.maxX > -5) leave();
    if (state === 'off' && hand.by === 'crew') { letGo(); leave(); }
    if (state === 'leaving' && (about.minX > (portrait ? 2.6 : 4.4) || about.maxX < -(portrait ? 2.6 : 4.4) || since > 5)) { letGo(); go('gone'); }
    if (state === 'gone' && since > (CAP || quick ? 0.15 : P.user ? 1.5 : 0.6)) { quick = false; drop(); }
    if (state === 'falling' && since > 1.5) go('settling');
    if (state === 'settling' && since > 0.5 && !next && left > 0.55) { next = make(ORDER[(turn + 1) % ORDER.length]); morph = 0; sound.tone({ f: 90, to: 130, a: 0.3, d: 0.9, g: 0.10, wet: 0.3 }); }
    if (next) { morph = Math.min(1, morph + dt / 1.15); if (morph >= 1) { under0 = next; next = null; morph = 0; turn++; go('on'); base = Math.max(about.over, 1); } }
    if (state === 'on' && since > 1 && since < 1.1) base = Math.max(about.over, 1);

    heap = damp(heap, (state === 'off' && !hand.on) || state === 'leaving' ? 1 : 0, state === 'falling' ? 30 : 5, dt);
    grip = damp(grip, state === 'held' || state === 'crew' || state === 'leaving' || state === 'off' ? 0.22 : 1.3, 6, dt); advance(dt); puff[3] = damp(puff[3], 0, 4, dt);
    const hidden = (state === 'on' || state === 'settling') && !hand.on && !next ? 1 : next ? 1 : 0, id = now(), shown = state === 'off' || state === 'leaving' || state === 'gone' || (state === 'held' && left < 0.5);
    dim.to = shown && id === 'ball' ? 0.24 : 1; dim.step(dt); spots = damp(spots, id === 'ball' && shown ? 1 : 0, shown ? 3 : 6, dt); if (!calm()) spin += dt * 0.22; boing.step(dt); fearful.step(dt); hover = damp(hover, id === 'ghost' && (state === 'off' || state === 'leaving') ? 1 : 0, 2.2, dt);
    const lamp = light * light * (3 - 2 * light) * clamp(dim.x, 0.1, 1.1);
    let mv = Math.hypot(...sub(hand.pos, hand.was)) / dt; hush = damp(hush, clamp(about.speed * 6 + (hand.on ? mv * 0.05 : 0), 0, 1), 8, dt); bed ||= sound.on ? sound.bed({ f: 2900, q: 0.55 }) : null; bed?.level(hush * 0.085); bed?.freq(2200 + hush * 1800);

    /* the thing itself: a wobble, a turn of the head */
    const q = boing.x * 0.05, sy = 1 + q, sx = 1 - q * 0.6, face = id === 'ghost' ? clamp(P.nx * 0.5 + 0.1, -0.7, 0.7) : 0, ca = Math.cos(face), sa = Math.sin(face), up = id === 'ghost' ? hover * (0.13 + (calm() ? 0 : Math.sin(t * 1.7) * 0.035)) : 0;
    const M = new Float32Array([ca * sx, 0, -sa * sx, 0, 0, sy, 0, 0, sa * sx, 0, ca * sx, 0, 0, up, 0, 1]), blink = (() => { const c = (t * 0.31) % 1; return c > 0.965 ? Math.abs((c - 0.9825) / 0.0175) : 1; })();
    draw(M, lamp, t, !hidden, blink, id);
  });

  function draw(M, lamp, t, showThing, blink, id) {
    const X = nets[net].x, thing = made[id] || under0, casts = slow() ? rougher : rough, seenMesh = slow() ? rough : fine; gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST);
    pass(gl, slope, { uX: X, uRes: [slopeN.w, slopeN.h], uTan: 0 }, slopeN); pass(gl, slope, { uX: X, uRes: [slopeT.w, slopeT.h], uTan: 1 }, slopeT); pass(gl, closedIn, { uX: X, uN: slopeN }, closed);
    const cloth = state !== 'gone';
    /* one shadow for every point on the lamp */
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.viewport(0, 0, SH, SH); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    for (let i = 0; i < LAMPS; i++) {
      if (slow() && ((i + stage.frame) & 1)) continue;
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFB[i]); gl.clear(gl.DEPTH_BUFFER_BIT); const m = lampM.subarray(i * 16, i * 16 + 16);
      if (cloth) { shade.use().set({ uX: X, uVP: m }); gl.bindVertexArray(casts.vao); gl.drawElements(gl.TRIANGLES, casts.n, gl.UNSIGNED_INT, 0); }
      if (showThing) { shadeObj.use().set({ uVP: m, uM: M }); gl.bindVertexArray(thing.vao); gl.drawElements(gl.TRIANGLES, thing.n, gl.UNSIGNED_INT, 0); }
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, nearA.fb); gl.viewport(0, 0, 320, 240); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (cloth) { near.use().set({ uX: X, uVP: under }); gl.bindVertexArray(casts.vao); gl.drawElements(gl.TRIANGLES, casts.n, gl.UNSIGNED_INT, 0); }
    if (showThing) { nearObj.use().set({ uVP: under, uM: M }); gl.bindVertexArray(thing.vao); gl.drawElements(gl.TRIANGLES, thing.n, gl.UNSIGNED_INT, 0); }
    gl.disable(gl.DEPTH_TEST); pass(gl, blur, { uT: nearA, uD: [1.4 / 320, 0] }, nearB); pass(gl, blur, { uT: nearB, uD: [0, 1.4 / 240] }, nearA);

    const common = { uEye: eye, uKey: lamp, uSpots: spots, uSpin: spin, uTaps: stage.scale < 0.75 ? 1 : 3, uShadow: shadowTex, uL: lampM, uLP: lampP, uKC: key.c, uKU: key.u, uKV: key.v, uKN: key.n, uKS: key.s, uRC: rim.c, uRU: rim.u, uRV: rim.v, uRN: rim.n, uRS: rim.s, uNear: nearA, uMirror: mirror };
    const clothU = { ...common, uX: X, uN: slopeN, uTg: slopeT, uAO: closed, uBody: mat.body, uDye: mat.dye, uSheen: mat.sheen }, thingU = { ...common, uM: M, uSDF: thing.sdf, uG0: G0, uG1: G1, uTint: [1.0, 0.56, 0.13], uFace: [clamp(P.nx * 1.2, -1, 1), clamp(P.ny * 1.2, -1, 1), blink * (1 + 0.25 * clamp(fearful.x)), clamp(fearful.x)] };
    const things = (vp, clip) => {
      gl.enable(gl.DEPTH_TEST);
      if (showThing) { solid.use().set({ ...thingU, uVP: vp, uClip: clip }); gl.bindVertexArray(thing.vao); gl.drawElements(gl.TRIANGLES, thing.n, gl.UNSIGNED_INT, 0); }
      if (cloth) { satin.use().set({ ...clothU, uVP: vp, uClip: clip }); gl.bindVertexArray(seenMesh.vao); gl.drawElements(gl.TRIANGLES, seenMesh.n, gl.UNSIGNED_INT, 0); }
      gl.disable(gl.DEPTH_TEST);
    };
    /* the floor is polished: draw everything upside down first */
    const dummy = { ...common, uMirror: hdr };
    pass(gl, back, { ...dummy, uRes: [mirror.w, mirror.h], uCam: cam, uView: view, uFlip: -1 }, mirror); gl.clear(gl.DEPTH_BUFFER_BIT); things(MVP, -1); mips(mirror);
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms.fb); gl.viewport(0, 0, ms.w, ms.h); gl.clear(gl.DEPTH_BUFFER_BIT); gl.bindVertexArray(flat); back.use().set({ ...common, uRes: [ms.w, ms.h], uCam: cam, uView: view, uFlip: 1 }); gl.drawArrays(gl.TRIANGLES, 0, 3); things(VP, -1);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, hdr.fb); gl.blitFramebuffer(0, 0, ms.w, ms.h, 0, 0, ms.w, ms.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); mips(hdr);
    const lw = portrait ? 1 : Math.min(0.5, 500 / stage.w), lh = portrait ? 0.24 : 245 / stage.h;
    pass(gl, finish, { uT: hdr, uRes: [stage.canvas.width, stage.canvas.height], uShade: [lw, lh], uT0: t });
  }
  window.__ready = true;
  window.__room = { P, hand, get trace() { return [state, +since.toFixed(2), +stage.t.toFixed(2), stage.frame, hand.on, hand.by, hand.pos.map((v) => +v.toFixed(2)), about.over, +about.minX.toFixed(2), +about.maxX.toFixed(2)].join(' '); }, get eye() { return [...eye, sway, tilt, fov, aspect]; }, about, get state() { return state; }, get turn() { return turn; }, set turn(v) { turn = v; }, make, seize, pts, base: () => base, jump(k, seed = k, c = k) { turn = k; under0 = make(ORDER[k]); next = null; morph = 0; wear(c); lay(k ? 2.3 : 1.72, seed); grip = 1.3; for (let i = 0; i < 200; i++) advance(1 / 60); ask(); answer(); base = about.over; go('on'); }, bare(k) { turn = k; under0 = make(ORDER[k]); next = null; morph = 0; lay(0.4, 0); const x = new Float32Array(pts); for (let i = 0; i < x.length; i += 4) x[i] += 7.6; nets[net].x.update(x); pts.set(x); measure(); reveal(); } };
});
