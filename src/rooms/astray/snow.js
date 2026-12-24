/*
 * The snow in the globes. One sky for all of them, because they are all the same globe: 900 flakes always fall, 2400
 * more lie on the ground until somebody shakes it. A shake sets the water turning. The flakes are carried by it, sink,
 * and settle again after a quarter of a minute. Lengths are the yard's metres, so on the desk everything is 44 times less.
 */
import * as THREE from 'three';
import { rng } from '../../engine/math.js';
import { SEEN } from './paint.js';

const FALL = 900, LIE = 2400, N = FALL + LIE, CY = 2.35, CZ = 1.15, RG = 6.5, TAU = Math.PI * 2;
const sm = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
/** Height of what a flake lands on. */
const floor = (x, z) => (Math.abs(x) < 2.72 && Math.abs(z) < 2.41 ? 4.42 - Math.abs(x) * .839 : -.2 + sm(3.9, 6, Math.hypot(x, z - CZ)) * .5);

const VERT = `
in vec4 iPos, iRnd; uniform float uT, uPx; out vec2 vUv, vP; out vec3 vN, vW; out float vA, vZ, vWet;
${SEEN}
void main(){
  vec3 v = seen((modelViewMatrix * vec4(iPos.xyz, 1.)).xyz, iPos.xyz, vWet);
  // it turns over slowly. The turns fit into six seconds, so a film of it can run in a ring
  float t = uT * 1.0471976; vec4 r = iRnd; vec3 to = normalize(uCam - iPos.xyz); vec3 n = normalize(vec3(sin(t * floor(1. + r.x * 2.99) + r.y * 6.28), .4 + .6 * cos(t + r.z * 6.28), cos(t * floor(1. + r.y * 2.99) + r.x * 6.28)) + to * .75);
  vec3 a = normalize(cross(n, abs(n.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.))), b = cross(n, a); float w = t * (r.z > .5 ? 1. : -1.) + r.w * 6.28; vec2 q = mat2(cos(w), sin(w), -sin(w), cos(w)) * position.xy;
  float size = iPos.w * uScale * (1. + 1.1 * smoothstep(7., 17., length(uCam - vec3(0., 2.35, 1.15)))), px = size * uPx / max(-v.z, 1e-9); vA = min(1., px * px / 1.2); size *= max(1., 1.1 / max(px, 1e-4)); vA *= smoothstep(.22, .75, length(uCam - iPos.xyz));
  v += mat3(modelViewMatrix) * (a * q.x + b * q.y) / uScale * size; vN = n; vW = iPos.xyz; float id = floor(r.x * 15.999); vUv = (vec2(mod(id, 4.), floor(id / 4.)) + .5 + position.xy * .485) / 4.; vP = position.xy; vZ = -v.z;
  gl_Position = iPos.w <= 0. ? vec4(2., 2., 2., 1.) : projectionMatrix * vec4(v, 1.);
}`;
const FRAG = `
in vec2 vUv, vP; in vec3 vN, vW; in float vA, vZ, vWet; layout(location = 0) out vec4 o;
uniform sampler2D tFlake; uniform float uHave, uOn, uOnP, uDense; uniform vec3 uCam, cLamp, cMoon, cGiant, uMoonD, uGiantD, cHaze;
void main(){
  vec4 f = texture(tFlake, vUv); float d = length(vP), blob = smoothstep(1., .2, d) * .55; float a = mix(blob, f.a, uHave), th = mix(.6, f.r, uHave); if (a < .004) discard;
  vec3 V = normalize(uCam - vW), N = normalize(vN); float m = abs(dot(N, uMoonD)), g = abs(dot(N, uGiantD)); vec3 win = vW - vec3(-.35, 1.45, 2.1);
  vec3 c = cMoon * (.30 + .55 * m) + cGiant * uOnP * (.22 + .60 * g) + cLamp * uOn * .20 * step(0., win.z) / (1. + dot(win, win) * .8);
  c *= .55 + th * .75 + .10 * f.g; c += (cMoon * smoothstep(.93, .995, abs(dot(N, normalize(V + uMoonD)))) * 3.2 + cGiant * uOnP * smoothstep(.93, .995, abs(dot(N, normalize(V + uGiantD)))) * 3.2) * (.5 + .5 * f.g);
  a *= vA * .92; o = vec4(mix(cHaze, c, exp(-vWet * uDense)) * a, a);
}`;

export class Snow {
  constructor() {
    const r = rng(7), pos = (this.pos = new Float32Array(N * 4)), rnd = new Float32Array(N * 4); this.col = new Float32Array(FALL * 6); this.off = new Float32Array(N * 3); this.vel = new Float32Array(N * 3); this.air = new Uint8Array(N); this.size = new Float32Array(N);
    for (let i = 0; i < N; i++) { for (let k = 0; k < 4; k++) rnd[i * 4 + k] = r(); this.size[i] = .020 + .028 * r() ** 1.7; }
    for (let i = 0; i < FALL; i++) { const a = r() * TAU, q = Math.sqrt(r()) * RG * .955, x = Math.cos(a) * q, z = CZ + Math.sin(a) * q, top = CY + Math.sqrt(RG * RG - q * q) * .985, bot = floor(x, z), k = i * 6; this.col.set([x, z, top, top - bot, top - bot > 3.2 ? 1 / 6 : 1 / 3, r()], k); }
    for (let i = FALL; i < N; i++) this.lay(i, r); this.R = r; this.E = 0; this.w = 0; this.sx = this.sy = this.sz = 0; this.lift = 0; this.time = 0;
    const g = (this.geo = new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.iPos = new THREE.InstancedBufferAttribute(pos, 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iPos', this.iPos); g.setAttribute('iRnd', new THREE.InstancedBufferAttribute(rnd, 4)); g.instanceCount = N;
  }
  lay(i, r) { const a = r() * TAU, q = Math.sqrt(r()) * 5.7, k = i * 3; this.off[k] = Math.cos(a) * q; this.off[k + 2] = CZ + Math.sin(a) * q; this.off[k + 1] = floor(this.off[k], this.off[k + 2]); this.air[i] = 0; }
  mesh(U, own) {
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...U, ...own }, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    const q = new THREE.Mesh(this.geo, m); q.frustumCulled = false; return q;
  }
  /** The globe was pushed: what it did in the last moment, in the yard's metres per second squared. */
  shake(ax, ay, az, dt) { const a = Math.hypot(ax, ay, az), k = dt * .10; this.sx -= ax * k; this.sy -= ay * k; this.sz -= az * k; this.E = Math.min(1.25, this.E + a * dt * .013); this.w += (ax * .6 - az * .4) * dt * .010; this.w = Math.max(-2.2, Math.min(2.2, this.w)); }
  step(dt, t, slow = 1) {
    this.time += dt * slow; const T = this.time, { pos, col, off, vel, air, size, R } = this, E = this.E; this.E *= Math.exp(-dt / 4.4); this.w *= Math.exp(-dt / 4.5); const s = Math.exp(-dt / .45); this.sx *= s; this.sy *= s; this.sz *= s;
    const busy = E > .004 || Math.abs(this.w) > .01, cap = (v, m) => (v > m ? m : v < -m ? -m : v), sx = cap(this.sx, 9), sy = cap(this.sy, 9), sz = cap(this.sz, 9), tu = E * 3.4, kv = 1 - Math.exp(-dt * 3.4), t1 = T * 1.3, t2 = T * .9, w = this.w, up = E * 2.2, wake = E > .05 ? 1 - Math.exp(-dt * E * 4.2) : 0, back = Math.exp(-dt / 5); let any = false;
    for (let i = 0; i < N; i++) {
      const p = i * 4, k = i * 3; let x, y, z, a = 1;
      if (i < FALL) {
        const c = i * 6; let f = T * col[c + 4] + col[c + 5]; f -= Math.floor(f); const h = col[c + 5] * TAU, q = T * 1.0471976; x = col[c] + .16 * Math.sin(q + h); y = col[c + 2] - f * col[c + 3]; z = col[c + 1] + .16 * Math.cos(q * 2 + h * 3); a = Math.min(1, f * 14, (1 - f) * 24);
        if (busy || vel[k] || off[k]) { x += off[k]; y += off[k + 1]; z += off[k + 2]; }
      } else { if (!air[i]) { if (!wake || R() > wake) { pos[p + 3] = 0; continue; } air[i] = 1; vel[k] = (R() - .5) * 3; vel[k + 1] = 1.5 + R() * 5 * E; vel[k + 2] = (R() - .5) * 3; } x = off[k]; y = off[k + 1]; z = off[k + 2]; }
      if (busy || i >= FALL) {
        const dx = x, dz = z - CZ, r2 = (dx * dx + dz * dz) / 42; const fx = -dz * w + sx + tu * (Math.sin(.9 * z + t1) + .7 * Math.cos(1.3 * y - t2)), fz = dx * w + sz + tu * (Math.sin(1.1 * y + t2) + .7 * Math.cos(.9 * x + t1)), fy = sy + up * (1 - 2.2 * r2) + tu * .8 * Math.sin(1.0 * x + t1 + z * .7) - (i < FALL ? 0 : 1.15);
        vel[k] += (fx - vel[k]) * kv; vel[k + 1] += (fy - vel[k + 1]) * kv; vel[k + 2] += (fz - vel[k + 2]) * kv; x += vel[k] * dt; y += vel[k + 1] * dt; z += vel[k + 2] * dt; any = true;
        const ox = x, oy = y - CY, oz = z - CZ, l = Math.hypot(ox, oy, oz); if (l > RG * .975) { const q = RG * .975 / l; x = ox * q; y = CY + oy * q; z = CZ + oz * q; }
        const g = floor(x, z); if (y < g) { if (i >= FALL && E < .30) { air[i] = 0; off[k] = x; off[k + 1] = g; off[k + 2] = z; pos[p + 3] = 0; continue; } y = g + .01; vel[k + 1] = Math.abs(vel[k + 1]) * .4; }
        if (i < FALL) { const c = i * 6; let f = T * col[c + 4] + col[c + 5]; f -= Math.floor(f); const h = col[c + 5] * TAU, q = T * 1.0471976; off[k] = (x - col[c] - .16 * Math.sin(q + h)) * back; off[k + 1] = (y - col[c + 2] + f * col[c + 3]) * back; off[k + 2] = (z - col[c + 1] - .16 * Math.cos(q * 2 + h * 3)) * back; } else { off[k] = x; off[k + 1] = y; off[k + 2] = z; }
      } else if (vel[k] || off[k]) { off[k] *= back; off[k + 1] *= back; off[k + 2] *= back; vel[k] = vel[k + 1] = vel[k + 2] = 0; if (Math.abs(off[k]) + Math.abs(off[k + 1]) < 1e-3) off[k] = off[k + 1] = off[k + 2] = 0; }
      pos[p] = x; pos[p + 1] = y; pos[p + 2] = z; pos[p + 3] = size[i] * a;
    }
    this.iPos.needsUpdate = true; void any; void t;
  }
}
