/*
 * Glass and water. A globe is worked out for each point of the screen: the ray meets the ball, breaks, crosses the
 * water, leaves at the back and looks at the room. That is why the room hangs upside down behind the little house.
 * The window panes carry frost made of the same crystals that fall outside.
 */
import * as THREE from 'three';
import { AROUND, LENS, SEEN } from './paint.js';

const RAY = `
uniform mat3 uTurn; uniform vec2 uTan; uniform vec3 uFrom, uMid; uniform float uRad, uN; uniform vec4 uDeep;   // the eye in the ball's own measure, the ball in the room, depth numbers
out vec3 vD; out vec2 vC; void main(){ vC = position.xy; vD = uTurn * vec3(position.xy * uTan, -1.); gl_Position = vec4(position.xy, 0., 1.); }`;
const HEAD = `
in vec3 vD; in vec2 vC; layout(location = 0) out vec4 o; uniform vec3 uFrom, uMid; uniform float uRad, uR, uN, uOn, uFade, uDense, uStep, uSoft, uGleam; uniform vec4 uDeep; uniform vec3 cHaze; ${AROUND}
float deep(float z){ return .5 + .5 * (uDeep.x + uDeep.y / z); }       // from a distance along the view to what the depth buffer holds
`;
const BACK = `${HEAD}
void main(){
  vec3 d = normalize(vD); float b = dot(uFrom, d), c = dot(uFrom, uFrom) - 1., q = b * b - c; if (q <= 0. || c <= 0. || b >= 0.) discard; float s = sqrt(q), t = -b - s;
  vec3 p = uFrom + d * t, e = refract(d, p, 1. / uN); float l = -2. * dot(p, e); vec3 x = p + e * l, f = refract(e, -x, uN); if (dot(f, f) < .5) f = reflect(e, -x);
  float z = t * uR / length(vD), edge = smoothstep(0., uStep, s); gl_FragDepth = deep(max(z, 1e-9));
  vec3 a = around(x * uRad + uMid, f, .9 + 2.6 * uSoft, uOn); a = mix(cHaze, a * vec3(.90, .97, 1.), exp(-l * 6.5 * uDense)); float k = edge * uFade; o = vec4(a * k, k);
}`;
const FRONT = `${HEAD}
void main(){
  vec3 d = normalize(vD); float b = dot(uFrom, d), c = dot(uFrom, uFrom) - 1., q = b * b - c; if (q <= 0. || c <= 0. || b >= 0.) discard; float s = sqrt(q), t = -b - s;
  vec3 p = uFrom + d * t; float nv = -dot(d, p), fr = .03 + .97 * pow(max(1. - nv, 0.), 5.); vec3 a = around(p * uRad + uMid, reflect(d, p), 2.2, uOn); a *= fr / (1. + a.r * .11);
  vec3 e = refract(d, p, 1. / uN); vec3 x = p + e * (-2. * dot(p, e)), g = reflect(e, -x), y = x + g * (-2. * dot(x, g)), h = refract(g, -y, uN); if (dot(h, h) > .5) a += around(y * uRad + uMid, h, 3.4, uOn) * .022 * nv;    // what comes back from the far wall, upside down
  float z = t * uR / length(vD), edge = smoothstep(0., uStep, s), rim = pow(max(1. - nv, 0.), 2.6) * .55; gl_FragDepth = deep(max(z, 1e-9)); o = vec4(a, rim) * edge * uFade * uGleam;
}`;
/* the same glass from inside: hardly there, a breath of frost where it meets the snow */
const WALL = `${HEAD}
uniform sampler2D tFrost; uniform vec3 uMoonD, uGiantD;
void main(){
  vec3 d = normalize(vD); float b = dot(uFrom, d), c = dot(uFrom, uFrom) - 1.; if (c >= 0.) discard; float t = -b + sqrt(b * b - c); vec3 p = uFrom + d * t; float h = p.y * 6.5 + 2.35;
  float nv = dot(d, p), fr = pow(max(1. - nv, 0.), 4.); vec2 u = vec2(atan(p.x, p.z) * 1.9, h * .30); float f = texture(tFrost, u).r * smoothstep(2.6, .1, h) + smoothstep(1.3, -.2, h) * .5; f = clamp(f, 0., 1.) * .62;
  vec3 r = reflect(d, -p); vec3 hot = cGiant * uOn * pow(max(dot(r, uGiantD), 0.), 60.) * .6 + cMoon * pow(max(dot(r, uMoonD), 0.), 90.) * .5; vec3 lit = cMoon * .30 + cGiant * uOn * .42; o = vec4(lit * f + hot * (.2 + fr), f) * uFade;
}`;
/* beyond the glass of the globe this house stands in: the room it stands in */
const FAR = `
in vec3 vD; in vec2 vC; layout(location = 0) out vec4 o; uniform vec3 uFrom, uMid; uniform float uRad, uOn, uDense, uFade; uniform mat3 uOut; uniform vec3 cHaze; ${LENS}${AROUND}
void main(){ vec3 d = normalize(vD); float b = dot(uFrom, d), c = dot(uFrom, uFrom) - 1., t = -b + sqrt(max(b * b - c, 0.)); vec3 p = uFrom + d * t; vec3 a = around(uOut * p * uRad + uMid, uOut * d, 0., uOn); o = vec4(mix(cHaze, a, exp(-t * 6.5 * uDense)) * uFade, uFade < 1. ? uFade : blur(1e4)); }`;

const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
export const OVER = { depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const full = (fs, u, more) => { const m = new THREE.Mesh(tri, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: RAY, fragmentShader: fs, uniforms: u, ...more })); m.frustumCulled = false; return m; };

const v = () => ({ value: new THREE.Vector3() }), n = (x) => ({ value: x }), eye = () => ({ uTurn: { value: new THREE.Matrix3() }, uTan: { value: new THREE.Vector2() }, uFrom: v(), uMid: v(), uRad: n(1), uR: n(1), uN: n(1.33), uOn: n(1), uFade: n(1), uStep: n(.02), uSoft: n(0), uGleam: n(1), uDeep: { value: new THREE.Vector4() } });
/** One globe from outside: what is seen through it and what is mirrored on it. */
export class Ball { constructor(U) { this.u = { ...U, ...eye() }; this.back = full(BACK, this.u, OVER); this.front = full(FRONT, this.u, OVER); } }
/** The same glass from inside. */
export class Wall { constructor(U, tFrost) { const u = { ...U, ...eye(), tFrost }, m = full(WALL, u, { ...OVER, depthTest: false }); m.u = u; return m; } }
export function beyond(U, over) { const u = { ...U, ...eye(), uOut: { value: new THREE.Matrix3() } }; const m = full(FAR, u, over ? { ...OVER, depthTest: false } : { depthWrite: false, depthTest: false, blending: THREE.NoBlending }); m.u = u; return m; }

/* a window: frost from the edges, seen by the light behind it. Far away it is only a warm square */
const PANE = {
  v: `out vec2 vUv; out vec3 vP; out float vZ, vWet; ${SEEN} void main(){ vUv = uv; vP = position; vec3 v = seen((modelViewMatrix * vec4(position, 1.)).xyz, position, vWet); vZ = -v.z; gl_Position = projectionMatrix * vec4(v, 1.); }`,
  f: `in vec2 vUv; in vec3 vP; in float vZ, vWet; layout(location = 0) out vec4 o; uniform sampler2D tFrost; uniform float uOn, uOnP, uGlow, uSide, uDense, uFrost; uniform vec3 uCam, cLamp, cMoon, cGiant, cHaze, uGrid;
  void main(){ vec2 g = vUv * uGrid.xy, c = fract(g); vec2 e = min(c, 1. - c); float f = texture(tFrost, vec2(vUv.x * uGrid.x * .5, vUv.y * uGrid.y * .5)).r * uFrost; vec3 V = uCam - vP; float near = smoothstep(.10, .75, length(V)), s = V.z * uSide > 0. ? 1. : 0.;   // s: seen from the side the room is on
    float fr = pow(max(1. - abs(normalize(V).z), 0.), 4.); vec3 cold = cMoon * .42 + cGiant * uOnP * .16, warm = cLamp * uOn * .26; vec3 a = mix(cold * .22 + warm * 2.2, cold * .62 + warm * .20, s) * f + cLamp * uOn * .034 * (1. - s) * smoothstep(1., 6., length(V)); float k = f * mix(.82, .70, s); vec3 glow = cLamp * uOn * mix(.52, .95, smoothstep(.2, .85, vUv.x)) * mix(.7, 1., vUv.y); a = mix(a + cold * fr * .5, glow, uGlow); k = mix(k, 1., uGlow); o = vec4(mix(cHaze * k, a, exp(-vWet * uDense)), k) * near; }`,
};
export function pane(U, own, [x0, x1, y0, y1], z, side, grid) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z]), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: PANE.v, fragmentShader: PANE.f, uniforms: { ...U, ...own, uGlow: { value: 0 }, uSide: { value: side }, uGrid: { value: new THREE.Vector3(...grid, 0) } }, side: THREE.DoubleSide, ...OVER })); m.frustumCulled = false; return m;
}

/** Frost: crystals set along the edges of a pane, thick below, thin above. */
export class Frost {
  constructor(renderer, tFlake) {
    this.r = renderer; this.rt = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 });
    const n = 540, a = new Float32Array(n * 4), b = new Float32Array(n * 2), R = ((s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; })(4711);
    for (let i = 0; i < n; i++) { const cx = i & 1, cy = (i >> 1) & 1, side = R(), along = R(), d = Math.abs(R() + R() + R() - 1.5) * .105; let x, y; if (side < .46) { x = along; y = d * 1.2; } else if (side < .55) { x = along; y = 1 - d * .55; } else if (side < .78) { x = d * (1.25 - .7 * along); y = along * along; } else { x = 1 - d * (1.25 - .7 * along); y = along * along; } a.set([(cx + .035 + x * .93) / 2, (cy + .035 + y * .93) / 2, (.030 + .075 * R() * R()) * (1.35 - .6 * y), R() * 6.283], i * 4); b.set([Math.floor(R() * 9.99), .35 + .6 * R()], i * 2); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 2)); g.instanceCount = n;
    const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { tFlake }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor, side: THREE.DoubleSide,
      vertexShader: 'in vec4 iA; in vec2 iB; out vec2 vUv; out float vK; void main(){ float c = cos(iA.w), s = sin(iA.w); vec2 p = iA.xy + mat2(c, s, -s, c) * position.xy * iA.z * .5; vK = iB.y; vUv = (vec2(mod(iB.x, 4.), floor(iB.x / 4.)) + .5 + position.xy * .48) / 4.; gl_Position = vec4(p * 2. - 1., 0., 1.); }',
      fragmentShader: 'in vec2 vUv; in float vK; layout(location = 0) out vec4 o; uniform sampler2D tFlake; void main(){ vec4 f = texture(tFlake, vUv); o = vec4(vec3(f.a * (.45 + .55 * f.r) * vK), 1.); }' });
    this.scene = new THREE.Scene(); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; this.scene.add(m); this.cam = new THREE.Camera();
  }
  get texture() { return this.rt.texture; }
  async warm() { this.r.setRenderTarget(this.rt); const p = this.r.compileAsync(this.scene, this.cam); this.r.setRenderTarget(null); await p; }
  draw() { const r = this.r, c = new THREE.Color(), a = r.getClearAlpha(); r.getClearColor(c); r.setRenderTarget(this.rt); r.setClearColor(0x000000, 1); r.clear(); r.render(this.scene, this.cam); r.setRenderTarget(null); r.setClearColor(c, a); }
}
