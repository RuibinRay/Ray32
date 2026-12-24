/*
 * What moves in the town: the train and what it reads its light from, cotton-wool smoke, sparks, the clock,
 * the lighthouse, three boats, and the paper sun on its wire, which is also the moon.
 */
import * as THREE from 'three';
import { LENS, NOISE, SKY } from './paint.js';
import { V } from './town.js';
import { TAU, clamp, lerp, smooth, fract } from '../../engine/math.js';

/* ------------------------------------------------------------------ the track: straight, corner, straight, corner */
export class Track {
  constructor({ IX, IY, TR, TOP }) {
    const hx = IX + .25, hy = IY + .25, q = Math.PI / 2; this.r = TR; this.top = TOP;
    this.seg = [[-hx + TR, -hy, hx - TR, -hy], [hx - TR, -hy + TR, -q], [hx, -hy + TR, hx, hy - TR], [hx - TR, hy - TR, 0], [hx - TR, hy, -hx + TR, hy], [-hx + TR, hy - TR, q], [-hx, hy - TR, -hx, -hy + TR], [-hx + TR, -hy + TR, Math.PI]];
    this.len = this.seg.map((s) => (s.length === 3 ? TR * q : Math.hypot(s[2] - s[0], s[3] - s[1]))); this.L = this.len.reduce((a, b) => a + b, 0); this.o = [0, 0];
  }
  /** Where you are after going d along it, in Blender's x and y. */
  at(d, o = this.o) {
    d = ((d % this.L) + this.L) % this.L; let i = 0; while (i < 7 && d > this.len[i]) d -= this.len[i++]; const s = this.seg[i];
    if (s.length === 3) { const a = s[2] + d / this.r; o[0] = s[0] + this.r * Math.cos(a); o[1] = s[1] + this.r * Math.sin(a); } else { const u = d / this.len[i]; o[0] = lerp(s[0], s[2], u); o[1] = lerp(s[1], s[3], u); } return o;
  }
}

const HEAD = `layout(location = 0) out vec4 o; ${LENS}${NOISE}`;
const add = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

/** Painted things made here (hands, wire, disc): one colour, real normals, the same sky. */
export function simple(U, color, { rough = .5, metal = 0, glow = 0, paper = 0, ring = 0, sharp = 1 } = {}) {
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...U, col: { value: new THREE.Color(color) }, glow: { value: glow }, k: { value: new THREE.Vector3(rough, metal, paper) }, rim: { value: new THREE.Vector2(ring, sharp) } },
    vertexShader: 'out vec3 vN, vW, vP; out float vZ; void main(){ vP = position; vec4 w = modelMatrix * vec4(position, 1.), v = viewMatrix * w; vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vZ = -v.z; gl_Position = projectionMatrix * v; }',
    fragmentShader: `in vec3 vN, vW, vP; in float vZ; ${HEAD}${SKY} uniform vec3 col, k, cDay, cMoon, cLamp; uniform float glow; uniform vec2 rim;
    void main(){ vec3 N = normalize(vN), V = normalize(cameraPosition - vW); if (dot(N, V) < 0.) N = -N; float s = max(dot(N, uSunD), 0.), m = max(dot(N, uMoonD), 0.), h = .5 + .5 * N.y;
      vec3 L = cDay * (vec3(1.10, .97, .80) * s + mix(vec3(.38, .33, .28), vec3(.56, .60, .68), h)) + cMoon * (m * .7 + .25 + .1 * h) + cLamp * uLamps * .10 * (1. - h); vec3 R = reflect(-V, N); float fr = pow(max(1. - max(dot(N, V), 0.), 0.), 5.);
      vec3 c = col; if (k.z > 0.) c *= 1. + k.z * (vn(vP.xy * 46.) * .5 + vn(vP.xy * 130.) * .5 - .5); if (rim.x > 0.) c *= mix(.50, 1., smoothstep(-.01, .075, length(vP.xy - vec2(.012, -.02)) - rim.x)); c = mix(c * L + sky(R, k.x) * (.04 + .6 * fr) * (1. - k.x), c * (L * .25 + sky(R, k.x) * 1.15), k.y) + c * glow; o = vec4(max(c, 0.), blur(vZ) * rim.y); }` });
}

/* ------------------------------------------------------------------ cotton wool */
const PUFF = 13;
export class Smoke {
  constructor(U, marks, track) {
    this.track = track; this.src = [['chimney', 1, .95, .145, .34, 3.6, .58], ['vent', .6, .55, .080, .24, 3.0, .80], ['grill', .5, .42, .052, .16, 2.6, .74], ['bowl', .55, .50, .058, .10, 2.8, .90], ['funnel', 1, .50, .080, .10, 2.3, .88]].map(([n, , rise, size, drift, life, c], i) => ({ n, at: V(marks[n]), rise, size, drift, life, c, i }));
    const g = new THREE.IcosahedronGeometry(1, 4), p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + .16 * Math.sin(v.x * 5.1 + 1) * Math.sin(v.y * 4.3 + 2) * Math.sin(v.z * 4.7) + .10 * Math.sin(v.x * 9 + v.y * 7) * Math.sin(v.z * 8 + v.y * 3); p.setXYZ(i, v.x * k, v.y * k, v.z * k); }
    const n = this.src.length * PUFF; this.tint = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); g.setAttribute('tint', this.tint);
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: U,
      vertexShader: `in vec2 tint; out vec3 vN, vW, vL; out vec2 vT; out float vZ; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.), v = viewMatrix * w; vL = position; vT = tint; vW = w.xyz; vN = normalize(mat3(instanceMatrix) * position); vZ = -v.z; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `in vec3 vN, vW, vL; in vec2 vT; in float vZ; ${HEAD} uniform vec3 uSunD, uMoonD, cDay, cMoon, cLamp, cFire; uniform float uLamps, uFire;
      void main(){ vec3 N = normalize(vN), V = normalize(cameraPosition - vW); float f = vn(vL.xy * 7. + vT.y * 9.) * .5 + vn(vL.yz * 15. + vT.y * 5.) * .3 + vn(vL.zx * 31.) * .2; N = normalize(N + (f - .5) * .9); float s = clamp(dot(N, uSunD) * .6 + .4, 0., 1.), m = clamp(dot(N, uMoonD) * .6 + .4, 0., 1.), under = clamp(.45 - N.y * .55, 0., 1.);
        if (dot(normalize(vN), V) < .34 * f + .02) discard;
        vec3 c = vec3(vT.x) * (.80 + .34 * f) * (cDay * (vec3(.66, .59, .49) * s + vec3(.50, .51, .54)) + cMoon * (m * .8 + .2) + (cFire * uFire * .10 + cLamp * .10 * uLamps) * under * smoothstep(.8, .0, vT.y)); o = vec4(c, blur(vZ)); }` }), n);
    this.mesh.frustumCulled = false; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(); this.o = [0, 0];
  }
  update(t, where, speed, pop, train) {
    let i = 0;
    for (const s of this.src) for (let j = 0; j < PUFF; j++, i++) {
      const u = fract(t / s.life + j / PUFF + s.i * .13), born = t - u * s.life, n = Math.floor(t / s.life + j / PUFF + s.i * .13), a = fract(Math.sin(n * 12.9 + j * 78.2 + s.i * 37.7) * 43758.5), b = fract(a * 57.3), up = 1 - (1 - u) ** 1.7; let k = smooth(0, .16, u) * (.55 + 1.15 * u) * (1 - smooth(.66, 1, u)) * (.72 + .5 * a) * pop;
      if (s.n === 'funnel') { const d = where - u * s.life * speed, o = this.track.at(d, this.o); if ((o[1] > 3.9 && o[0] < -3.5) || (o[0] < -5.7 && o[1] > 2.4) || born < 0 || !train) k = 0; this.p.set(o[0], s.at.y + this.track.top, -o[1]); } else this.p.copy(s.at);
      this.p.x += s.drift * u * u * 1.1 + (a - .5) * .10 * u + .035 * Math.sin(u * 7 + a * 6); this.p.y += s.rise * up + .02; this.p.z += -.10 * u + (b - .5) * .12 * u;
      const z = s.size * k; this.s.set(z, z * .92, z); this.e.set(a * 6 + u, b * 6 + u * .7, a * 3); this.q.setFromEuler(this.e); this.m.compose(this.p, this.q, this.s); this.mesh.setMatrixAt(i, this.m); this.tint.setXY(i, s.c, u);
    }
    this.mesh.instanceMatrix.needsUpdate = true; this.tint.needsUpdate = true;
  }
}

/* ------------------------------------------------------------------ sparks when the hammer lands */
export class Sparks {
  constructor(U, marks) {
    const n = 22, g = new THREE.BufferGeometry(), a = new Float32Array(n * 3), b = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const h = (k) => fract(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453); const an = h(1) * TAU, v = .35 + h(2) * .75; a[i * 3] = Math.cos(an) * v; a[i * 3 + 1] = .8 + h(3) * 1.5; a[i * 3 + 2] = Math.sin(an) * v + .35; b[i * 2] = h(4); b[i * 2 + 1] = .35 + h(5) * .5; } g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('seed', new THREE.BufferAttribute(b, 2));
    this.u = { uAge: { value: 9 }, uPx: { value: 1 } }; this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...U, ...this.u }, ...add,
      vertexShader: `in vec2 seed; uniform float uAge, uPx; out float vK; void main(){ float a = uAge / seed.y; vec3 p = position * uAge * .55 + vec3(0., -2.1 * uAge * uAge, 0.); vec4 v = modelViewMatrix * vec4(p, 1.); vK = a < 1. && uAge > 0. ? 1. - a : 0.; gl_Position = projectionMatrix * v; gl_PointSize = vK > 0. ? uPx * .030 / -v.z * (.6 + seed.x) : 0.; }`,
      fragmentShader: `in float vK; layout(location = 0) out vec4 o; void main(){ float r = length(gl_PointCoord - .5) * 2.; o = vec4(vec3(1., .42, .10) * 16. * vK * smoothstep(1., .2, r), 0.); }` })); this.mesh.position.copy(V(marks.anvil)); this.mesh.frustumCulled = false; this.n = -1;
  }
  /** Three blows and a rest. Returns true in the frame a blow lands. */
  update(t, h) { const T = 3.9, c = Math.floor(t / T), u = t - c * T, k = u < .55 ? 0 : u < 1.1 ? 1 : u < 1.65 ? 2 : -1, at = [0, .55, 1.1][k < 0 ? 2 : k], id = c * 3 + (k < 0 ? 2 : k); this.u.uAge.value = u - at; this.u.uPx.value = h; const hit = id !== this.n; this.n = id; return hit; }
}

/* ------------------------------------------------------------------ four clock faces with the visitor's time */
export function clock(U, marks) {
  const axis = V(marks.horae), g = new THREE.Group(), mat = simple(U, '#2a1f1b', { rough: .45 }), lume = simple(U, '#2a1f1b', { rough: .45 }), hands = [];
  const bar = (l, w) => { const s = new THREE.Shape(); s.moveTo(-w / 2, -l * .16); s.lineTo(w / 2, -l * .16); s.lineTo(w * .42, l * .82); s.lineTo(0, l); s.lineTo(-w * .42, l * .82); const e = new THREE.ExtrudeGeometry(s, { depth: .010, bevelEnabled: true, bevelSize: .003, bevelThickness: .003, bevelSegments: 1 }); return e; };
  const H = bar(.150, .034), M = bar(.235, .022), P = new THREE.CylinderGeometry(.020, .020, .036, 18).rotateX(Math.PI / 2);
  for (let i = 0; i < 4; i++) { const at = V(marks['clock' + i]), f = new THREE.Group(); f.position.copy(at); f.lookAt(at.clone().multiplyScalar(2).sub(new THREE.Vector3(axis.x, at.y, axis.z))); const h = new THREE.Mesh(H, mat), m = new THREE.Mesh(M, mat), p = new THREE.Mesh(P, mat); h.position.z = .014; m.position.z = .030; p.position.z = .026; f.add(h, m, p); hands.push([h, m]); g.add(f); }
  void lume; return { group: g, set(sec) { const m = (sec / 3600) % 1, h = (sec / 43200) % 1; for (const [a, b] of hands) { a.rotation.z = -h * TAU; b.rotation.z = -m * TAU; } } };
}

/* ------------------------------------------------------------------ beams of light: the lighthouse and the engine */
export function beam(U, r0, r1, len, power) {
  const g = new THREE.CylinderGeometry(r1, r0, len, 40, 1, true).translate(0, len / 2, 0).rotateX(Math.PI / 2);
  return new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...U, len: { value: len }, power: { value: power } }, side: THREE.DoubleSide, ...add,
    vertexShader: 'out vec3 vN, vW; out float vD, vZ; uniform float len; void main(){ vD = position.z / len; vec4 w = modelMatrix * vec4(position, 1.), v = viewMatrix * w; vW = w.xyz; vZ = -v.z; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * v; }',
    fragmentShader: `in vec3 vN, vW; in float vD, vZ; layout(location = 0) out vec4 o; uniform float power, uLamps; void main(){ float e = abs(dot(normalize(vN), normalize(cameraPosition - vW))); o = vec4(vec3(1., .78, .48) * power * uLamps * pow(e, 2.6) * pow(clamp(1. - vD, 0., 1.), 1.7), 0.); }` }));
}

/* ------------------------------------------------------------------ the paper sun. Its back is the moon. */
export const DAY = 122, NIGHT = 58;
export class Dial {
  constructor(U, { OX, TOP }) {
    this.a = OX - .08; this.b = 5.0; this.y = TOP + .05; this.group = new THREE.Group(); const brass = simple(U, '#c08a3a', { rough: .30, metal: 1, sharp: .4 });
    class Arc extends THREE.Curve { getPoint(u, o = new THREE.Vector3()) { return o.copy(at(u * 180)); } } const p = new THREE.Vector3(), at = (d) => p.set(Math.cos(d * TAU / 360) * this.a, this.y + Math.sin(d * TAU / 360) * this.b, 0); this.at = at;
    this.group.add(new THREE.Mesh(new THREE.TubeGeometry(new Arc(), 140, .027, 10), brass)); for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.CylinderGeometry(.062, .075, .05, 24), brass); f.position.set(s * this.a, this.y + .02, 0); this.group.add(f); }
    const disc = (r, h, e = .012) => { const q = [new THREE.Vector2(0, h), new THREE.Vector2(r - e, h), new THREE.Vector2(r, h - e), new THREE.Vector2(r, 0)]; return new THREE.LatheGeometry(q, 72).rotateX(Math.PI / 2); }, mk = (g, m, z, x = 0, y = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); this.disc.add(o); return o; };
    this.disc = new THREE.Group(); this.sun = [simple(U, '#e06a06', { rough: .9, paper: .22, ring: .43, sharp: .4 }), simple(U, '#f59a0c', { rough: .9, paper: .22, sharp: .4 })]; this.moon = [simple(U, '#c3cadd', { rough: .9, paper: .22, ring: .50, sharp: .4 }), simple(U, '#e6eaf4', { rough: .9, paper: .2, sharp: .4 }), simple(U, '#a9b2ca', { rough: .9, paper: .2, sharp: .4 })];
    mk(disc(.56, .030), this.sun[0], .012); mk(disc(.43, .030), this.sun[1], .042);
    const back = new THREE.Group(); back.rotation.y = Math.PI; this.disc.add(back); const mb = (g, m, z, x = 0, y = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); back.add(o); }; mb(disc(.56, .030), this.moon[0], .012); mb(disc(.50, .022), this.moon[1], .042); for (const [x, y, r] of [[-.17, .16, .13], [.14, .24, .062], [.20, -.05, .10], [-.10, -.20, .088], [.10, -.30, .05], [-.31, -.04, .048]]) mb(disc(r, .008, .003), this.moon[2], .063, x, y);
    const clip = new THREE.Mesh(new THREE.SphereGeometry(.05, 20, 14), brass); this.group.add(clip); this.clip = clip; this.group.add(this.disc); this.deg = DAY; this.turn = 0; this.lift = 0;
  }
  /** deg along the wire, yaw of the camera so the paper always looks at you. */
  set(deg, yaw, sway) {
    const p = this.at(deg), f = .07 + .60 * Math.abs(Math.sin(yaw)); this.clip.position.copy(p); this.disc.position.set(p.x + Math.sin(yaw) * f, p.y, p.z + Math.cos(yaw) * f); this.deg = deg; const s = smooth(DAY - 22, NIGHT + 22, deg); this.disc.rotation.set(0, yaw + Math.PI * (1 - Math.cos(Math.PI * s)) / 2, sway); this.disc.scale.setScalar(1 + .10 * this.lift);
  }
  shade(night) { this.moon[0].uniforms.glow.value = .42 * night; this.moon[1].uniforms.glow.value = .74 * night; this.moon[2].uniforms.glow.value = .40 * night; }
}
/** 0 at noon, 1 at midnight, for a place on the wire. */
export const hourOf = (deg) => clamp((DAY - deg) / (DAY - NIGHT));
