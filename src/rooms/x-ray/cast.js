/*
 * The four of them: loads the sculpted parts, and paints skin, cloth, hair, fur and bone by arithmetic.
 */
import { THREE } from '../../engine/three.js';
import { GLSL } from '../../engine/gl.js';

export const EYE = { x: 0.315, y: 0.02, z: 0.665, r: 0.205 };
export const PEOPLE = [
  { id: 'one', mind: 'pizza', skin: '#e9b395', blush: '#d4604a', freckle: 1, hair: '#a83a12', hair2: '#e8803c', lips: '#b9473d', lipRough: 0.42, brow: '#7a2c10', iris: '#4f9a4a', iris2: '#b7a13c', lid: 0.40, smile: 1 },
  { id: 'two', mind: 'a bomb', skin: '#b97a55', blush: '#a8452f', freckle: 0.25, hair: '#b9b4ae', hair2: '#f1ede6', lips: '#c40f22', lipRough: 0.2, brow: '#a5a09a', iris: '#2b1509', iris2: '#5a3115', lid: 0.33, smile: 0.7 },
  { id: 'three', mind: 'a rubber duck', skin: '#dfa07e', blush: '#cf5641', freckle: 0, hair: '#2a1710', hair2: '#4b2a1a', lips: '#a8564a', lipRough: 0.5, brow: '#2a1710', iris: '#6b3b16', iris2: '#a8682a', lid: 0.42, smile: 1.1, stubble: 1 },
  { id: 'four', mind: 'fish', cat: 1, skin: '#d97a2c', blush: '#a9501a', freckle: 0, hair: '#d97a2c', hair2: '#f2b36a', lips: '#7a3b30', lipRough: 0.6, brow: '#8a3e12', iris: '#e8a317', iris2: '#8fae2a', lid: 0.50, smile: 0 },
];

export async function load(id) {
  const [meta, res] = await Promise.all([fetch(`../assets/x-ray/${id}.json`).then((r) => r.json()), fetch(`../assets/x-ray/${id}.bin`)]); if (!res.ok) throw new Error('missing ' + id);
  const buf = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), out = {};
  for (const [name, m] of Object.entries(meta)) {
    const n = m.n, dp = new Uint16Array(buf, m.at, n * 3), di = new Uint16Array(buf, m.at + n * 6, m.t), dn = new Int8Array(buf, m.at + n * 6 + m.t * 2, n * 3), da = new Uint8Array(buf, m.at + n * 9 + m.t * 2, n * 2);
    const pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), ao = new Uint8Array(n * 4), idx = new Uint16Array(m.t);
    for (let k = 0; k < 3; k++) { const lo = m.lo[k], s = (m.hi[k] - lo) / 65535; for (let i = 0, a = 0, b = 0; i < n; i++) { a = (a + dp[k * n + i]) & 65535; b = ((b + dn[k * n + i]) << 24) >> 24; pos[i * 3 + k] = lo + a * s; nor[i * 4 + k] = b; } }
    for (let k = 0; k < 2; k++) for (let i = 0, a = 0; i < n; i++) { a = (a + da[k * n + i]) & 255; ao[i * 4 + k] = a; }
    for (let i = 0, top = 0; i < m.t; i++) { const v = (idx[i] = top + 1 - di[i]); if (v > top) top = v; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('ao', new THREE.BufferAttribute(ao, 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); out[name] = g;
  }
  return out;
}

/* ---- noise: a block of 64 x 64 x 64 random numbers. One look into it replaces eight sums, which the shader compiler and small chips both like */
const N3 = (() => { let s = 32; const r = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 24); }, d = new Uint8Array(64 ** 3); for (let i = 0; i < d.length; i++) d[i] = r(); const t = new THREE.Data3DTexture(d, 64, 64, 64); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t; })();
const NOISE = `uniform highp sampler3D uN;
float vnoise(vec3 p){ vec3 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return textureLod(uN, (i + f + .5) / 64., 0.).r; }
float vnoise(vec2 p){ return vnoise(vec3(p, .5)); }
float fbm(vec3 p){ return vnoise(p) * .5 + vnoise(p * 2.02 + 7.1) * .25 + vnoise(p * 4.08 + 21.4) * .125 + vnoise(p * 8.24 + 50.4) * .0625; }\n`;

/* ---- paint */
const PAINT = GLSL.hash + NOISE + `
uniform vec3 uA, uB, uC; uniform float uK, uBare, uTime, uLite; varying vec3 vPos; varying vec2 vAO;
float blob(vec3 p, vec3 c, vec3 r){ vec3 q = (p - c) / r; return exp(-dot(q, q)); }
/* spots with a jittered grid */
float spots(vec3 p, float size){ p += (vec3(vnoise(p * .7), vnoise(p.yzx * .7 + 9.), vnoise(p.zxy * .7 + 17.)) - .5) * .9; vec3 i = floor(p - .5), f = p - i; float d = 9.; for (int k = 0; k < 8; k++) { vec3 g = vec3(k & 1, (k >> 1) & 1, k >> 2), h = hash33(i + g); d = min(d, length(g + .2 + .6 * h - f) - size * (.35 + .9 * h.x * h.y)); } return smoothstep(.10, -.05, d); }
float skinH(vec3 p){ return vnoise(p * 58.) * .0011 + vnoise(p * 112.) * .0006 + vnoise(p * 24.) * .0012; }
vec3 skinPaint(vec3 p, inout float rough, out float h){
  vec3 q = vec3(abs(p.x), p.yz); float face = smoothstep(.1, .5, p.z);
  float red = blob(q, vec3(.42, -.20, .62), vec3(.24, .17, .4)) * .75 + blob(q, vec3(0., -.20, .95), vec3(.13, .12, .2)) * .8 + blob(q, vec3(.86, 0., -.1), vec3(.12, .25, .3)) * .9 + blob(q, vec3(0., -.75, .5), vec3(.16, .1, .3)) * .3;
  float m = fbm(p * 5.); vec3 c = mix(uA, uB, clamp(red * .52 + (m - .5) * .26, 0., 1.)); c *= .93 + .16 * vnoise(p * 23.);
  c = mix(c, uA * vec3(.80, .66, .66), blob(q, vec3(.30, -.10, .72), vec3(.17, .07, .2)) * .30);          // under the eyes
  float fk = uK * (blob(q, vec3(.30, -.17, .72), vec3(.38, .17, .4)) + blob(q, vec3(0., -.08, .9), vec3(.16, .2, .3)) + .30 * blob(q, vec3(0., .45, .6), vec3(.5, .28, .5)) + .22 * blob(q, vec3(.4, -.5, .5), vec3(.3, .25, .5)));
  if (uK > .1) { float a = spots(p * 17., .26), b = spots(p * 29. + 3., .24); c = mix(c, c * vec3(.60, .36, .24), clamp(a * smoothstep(.12, .75, fk) * .80 + b * smoothstep(.05, .5, fk) * .58, 0., .85)); }
  h = 0.; rough = .50 - .10 * red + .08 * vnoise(p * 58.); return c; }
vec3 stubble(vec3 p, vec3 c){ float jaw = smoothstep(-.30, -.52, p.y) * smoothstep(-.2, .2, p.z) + smoothstep(.45, .62, p.y + p.z * .1) * .75; float s = vnoise(p * 120.) * .6 + vnoise(p * 60.) * .4; return mix(c, c * vec3(.55, .55, .62), clamp(jaw, 0., 1.) * (.22 + .5 * smoothstep(.45, .8, s))); }
vec2 clothUV(vec3 p, vec3 n){ vec2 u = abs(n.x) > .72 ? p.zy : abs(n.y) > .75 ? p.xz : p.xy; return mat2(.86, .5, -.5, .86) * u * 40.; }
/* a twill: threads that pass over two and under two */
float twill(vec2 u){ float a = abs(sin(u.x * 3.14159)), b = abs(sin(u.y * 3.14159)), k = mod(floor(u.x) + floor(u.y), 4.); return mix(a, b, step(k, 1.5)); }
float clothH(vec3 p, vec3 n, float aa){ return twill(clothUV(p, n)) * .0016 * aa + vnoise(p * 9.) * .006; }
vec3 clothPaint(vec3 p, vec3 n, inout float rough, out float h){
  vec2 u = clothUV(p, n), w = fwidth(u); float aa = smoothstep(.55, .16, max(w.x, w.y)); float weave = twill(u);
  float worn = fbm(p * 3.4), lint = vnoise(p * 60.); h = 0.; rough = .92; return uA * (.55 + .9 * worn) * (1. + (weave - .5) * .8 * aa) + lint * lint * lint * .003; }
float hairH(vec3 p){
  float a = abs(p.x); vec3 b = vec3(.60, .95, -.10), v = vec3(a, p.yz) - b; float r = length(v), st;
  if (r < .34) { float an = atan(v.y - v.x * .3, v.z); st = vnoise(vec3(r * 34. + sin(an * 3.) * 1.2, an * 1.4 + 9., v.x * 22.)) * .6 + vnoise(vec3(r * 80. + an, an * 2., v.x * 50.)) * .4; }
  else { vec3 d = v / r; st = vnoise(d * 36.) * .55 + vnoise(d * 90.) * .45; float low = smoothstep(.62, .40, p.y); st = mix(st, vnoise(vec3(p.x * 58., p.y * 3. + p.x * 8., p.z * 58.)) * .6 + vnoise(vec3(p.x * 120., p.y * 5., p.z * 120.)) * .4, low); }
  return st; }
vec3 hairPaint(vec3 p, inout float rough, out float h){ float st = hairH(p); h = 0.; rough = .44; return mix(uA * .42, uB, smoothstep(.22, .85, st)); }
float greyH(vec3 p){ float an = atan(p.x, p.y - .1); return vnoise(vec3(an * 34., p.z * 3., 2.)) * .5 + vnoise(vec3(an * 80., p.z * 5., 7.)) * .5; }
vec3 greyPaint(vec3 p, inout float rough, out float h){ float st = greyH(p); h = 0.; rough = .45; return mix(uA * .45, uB, smoothstep(.2, .8, st)); }
float furH(vec3 p){ vec3 o = vec3(0., -.16, .9); float along = length(p - o), a1 = atan(p.y - o.y, p.x); return vnoise(vec3(a1 * 46., along * 9., p.z * 14.)) * .55 + vnoise(vec3(a1 * 100., along * 17., p.z * 30.)) * .45; }
vec3 furPaint(vec3 p, vec3 n, inout float rough, out float h){
  vec3 q = vec3(abs(p.x), p.yz), o = vec3(0., -.16, .9), d = normalize(p - o + vec3(0., 0., .15)); float along = length(p - o); vec3 t = normalize(cross(d, vec3(.3, .9, .2))), b = cross(d, t);
  float st = furH(p);
  float wob = (fbm(p * 4.) - .5) * .9; float brow = smoothstep(.22, .5, p.y) * smoothstep(-.1, .3, p.z + p.y * .3); float m = sin(q.x * 17. + wob * 3. - 1.2 * smoothstep(.3, .7, p.y)) * brow; float side = smoothstep(.45, .7, q.x) * smoothstep(.62, .3, p.y); m += sin(p.y * 17. + q.x * 6. + wob * 4.) * side; m += smoothstep(.35, -.4, p.z) * sin(p.z * 11. + wob * 4.) * .8;
  vec3 c = mix(uA, uB, smoothstep(.15, .85, m) * .85); c = mix(c, uA * vec3(1.12, 1.25, 1.5), smoothstep(-.1, -.9, m) * .35);
  float white = max(blob(q, vec3(.13, -.34, .84), vec3(.21, .17, .30)) * 1.6, blob(q, vec3(0., -.55, .6), vec3(.30, .20, .5)) * 1.6); white = max(white, blob(q, vec3(.0, -1.1, .3), vec3(.36, .5, .5)) * 1.5); white = max(white, blob(q, vec3(.30, .19, .75), vec3(.13, .05, .3)) * .8); c = mix(c, vec3(.86, .80, .72), smoothstep(.35, .8, white + (st - .5) * .6));
  float inner = blob(q, vec3(.56, .72, .12), vec3(.14, .26, .16)); c = mix(c, vec3(.78, .38, .32), smoothstep(.4, .85, inner) * step(0., n.z));
  h = 0.; rough = .82; return c * (.62 + .62 * st); }
`;
const WARP = `
uniform float uSmile, uBrow, uPuff; attribute vec2 ao; varying vec3 vPos; varying vec2 vAO;
vec3 warp(vec3 p){ float a = abs(p.x); vec2 c = (vec2(a, p.y) - vec2(.18, -.45)) / vec2(.13, .13); float g = exp(-dot(c, c)) * smoothstep(.2, .5, p.z); float side = 1. + .35 * sign(p.x); p.y += uSmile * .058 * g * side; p.x += sign(p.x) * uSmile * .026 * g; vec2 k = (vec2(a, p.y) - vec2(.40, -.22)) / vec2(.22, .17); float ch = exp(-dot(k, k)) * smoothstep(.2, .5, p.z); p.z += uSmile * .024 * ch; p.y += uSmile * .018 * ch; return p; }
`;
export const shared = { uTime: { value: 0 }, uSmile: { value: 0 }, uBrow: { value: 0 }, uPuff: { value: 0 }, uBare: { value: 0 }, uLite: { value: 0 }, uN: { value: N3 } };
const lin = (hex) => { const c = new THREE.Color(hex); return new THREE.Vector3(c.r, c.g, c.b); };

/** A physical material whose colour, roughness and relief come from the paint code. */
export function painted(kind, { a = '#888888', b = a, c = b, k = 0, sss = 0, bump = 1, aoDirect = 0.35, lid = null, ...props }) {
  const m = new THREE.MeshPhysicalMaterial({ roughness: 0.6, metalness: 0, ...props });
  const own = { uA: { value: lin(a) }, uB: { value: lin(b) }, uC: { value: lin(c) }, uK: { value: k }, ...(lid ? { uLid: lid } : {}) }; m.userData.u = own;
  const call = { skin: 'skinPaint(vPos, rgh, hgt)', stubble: 'stubble(vPos, skinPaint(vPos, rgh, hgt))', cloth: 'clothPaint(vPos, nObj, rgh, hgt)', hair: 'hairPaint(vPos, rgh, hgt)', grey: 'greyPaint(vPos, rgh, hgt)', fur: 'furPaint(vPos, nObj, rgh, hgt)', plain: 'uA * (.94 + .12 * vnoise(vPos * 14.))', foam: 'uA * (.80 + .34 * vnoise(vPos * 60.))', tash: 'mix(uA * .5, uB, vnoise(vec3(vPos.x * 16., vPos.y * 90. + abs(vPos.x) * 40., vPos.z * 60.)))' }[kind];
  /* height of the surface at p, in head units, and how far apart to measure it */
  const [H, E] = { skin: ['skinH(p)', '.005'], stubble: ['skinH(p)', '.005'], cloth: ['clothH(p, nObj, aa)', '.004'], hair: ['hairH(p) * .012', '.004'], grey: ['greyH(p) * .010', '.004'], fur: ['furH(p) * .018', '.004'], foam: ['vnoise(p * 60.) * .012', '.005'], tash: ['vnoise(vec3(p.x * 16., p.y * 90. + abs(p.x) * 40., p.z * 60.)) * .014', '.003'], plain: ['vnoise(p * vec3(70., 14., 14.)) * .003', '.005'] }[kind];
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, own);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + WARP + 'varying vec3 vNO;').replace('#include <begin_vertex>', 'vec3 transformed = warp(position); vPos = position; vAO = ao; vNO = normal;' + (kind === 'brow' ? '' : ''));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + PAINT + 'varying vec3 vNO; uniform vec4 uLid; uniform mat3 normalMatrix;\nfloat rgh, hgt, lidAO; vec3 nObj; float aa; float relief(vec3 p){ return ' + H + '; }')
      .replace('#include <color_fragment>', `#include <color_fragment>\nrgh = roughness; hgt = 0.; lidAO = -1.; nObj = normalize(vNO); aa = ${kind === 'cloth' ? 'smoothstep(.55, .16, max(fwidth(clothUV(vPos, nObj).x), fwidth(clothUV(vPos, nObj).y)))' : '1.'};
        ${lid ? `float lash = 0.; { vec3 d = normalize(vNO); float x = d.x, e = 1. - x * x / .74, top = e > 0. ? uLid.x * pow(e, .62) : -1.5, bot = e > 0. ? -uLid.y * pow(e, .72) : 1.5; if (d.y < top && d.y > bot) discard; lidAO = mix(.42, .95, smoothstep(.30, .90, d.z)) * (d.y < 0. ? .92 : 1.); lash = smoothstep(.085, .02, abs(d.y - top)) * step(0., d.y - top) * smoothstep(1.05, .5, abs(x)); }` : ''}
        diffuseColor.rgb = ${call}; ${lid ? 'diffuseColor.rgb = mix(diffuseColor.rgb, uC, lash);' : ''} ${/skin|stubble|fur/.test(kind) ? 'if (uBare < .5 && vPos.y < -1.1) diffuseColor.rgb = vec3(.003);' : ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rgh, .05, 1.);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (uLite < .5) { float h0 = relief(vPos); vec3 g = normalMatrix * ((vec3(relief(vPos + vec3(${E}, 0., 0.)), relief(vPos + vec3(0., ${E}, 0.)), relief(vPos + vec3(0., 0., ${E}))) - h0) / ${E}) * ${bump.toFixed(2)}; normal = normalize(normal - (g - dot(g, normal) * normal)); }`)
      .replace('#include <aomap_fragment>', `float ao = lidAO >= 0. ? lidAO : mix(vAO.x, vAO.y, uBare); ao = ao * ao * .75 + ao * .25; vec3 aoc = ${sss ? 'pow(vec3(ao), vec3(.72, 1.05, 1.15))' : 'vec3(ao)'}; reflectedLight.indirectDiffuse *= aoc; reflectedLight.indirectSpecular *= ao; reflectedLight.directDiffuse *= mix(vec3(1.), aoc, ${aoDirect.toFixed(2)}); reflectedLight.directSpecular *= mix(1., ao, .7);
        #if defined(USE_CLEARCOAT)\n clearcoatSpecularIndirect *= ao;\n #endif\n #if defined(USE_SHEEN)\n sheenSpecularIndirect *= ao;\n #endif`);
    if (sss) s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', `{ float raw = dot(geometryNormal, directLight.direction); vec3 w = vec3(.40, .15, .09) * ${sss.toFixed(2)}; vec3 wrap = clamp((vec3(raw) + w) / (1. + w), 0., 1.); reflectedLight.directDiffuse += wrap * directLight.color * BRDF_Lambert( material.diffuseColor ); }`));
  };
  m.customProgramCacheKey = () => [kind, sss, bump, aoDirect, !!lid].join('|');
  return m;
}

/** Bone on film: the more a surface is seen edge on, the more there is to pass through, the whiter it gets. */
export function film(dense, edge, power = 1.7) {
  return new THREE.ShaderMaterial({ uniforms: { uD: { value: dense }, uE: { value: edge }, uP: { value: power }, ...shared }, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec3 vN, vV, vO; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = p.xyz; vO = position; gl_Position = projectionMatrix * p; }',
    fragmentShader: NOISE + 'uniform float uD, uE, uP; varying vec3 vN, vV, vO; void main(){ float f = 1. - abs(dot(normalize(vN), normalize(vV))); float t = .82 + .36 * vnoise(vO * 13.); gl_FragColor = vec4(vec3((uD + uE * pow(f, uP)) * t), 1.); }' });
}

/** An eye: iris with depth, wet cornea. The gaze is the object's own rotation. */
export function eyeball(p) {
  const m = new THREE.MeshPhysicalMaterial({ roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.02, metalness: 0 }); const u = { uA: { value: lin(p.iris) }, uB: { value: lin(p.iris2) }, uCat: { value: p.cat ? 1 : 0 }, uPupil: { value: 0.4 }, uLid: { value: new THREE.Vector4(0.4, 0.4, 0, 0) }, uRot: { value: new THREE.Matrix3() }, uN: { value: N3 } }; m.userData.u = u;
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vD, vE;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvD = normalize(position); vE = (inverse(modelViewMatrix) * vec4(0., 0., 0., 1.)).xyz - position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + NOISE + 'varying vec3 vD, vE; uniform vec3 uA, uB; uniform float uCat, uPupil; uniform vec4 uLid; uniform mat3 uRot; float lidShade;')
      .replace('#include <color_fragment>', `vec3 d = normalize(vD), e = normalize(vE); float R = mix(.56, .80, uCat);
        vec2 q = d.xy; if (d.z > 0.) { vec3 rf = refract(-e, d, .75); q = d.xy + rf.xy / max(.35, -rf.z) * .20 * (1. - smoothstep(0., R, length(d.xy)) * .8); } float r = length(q) / R, a = atan(q.y, q.x);
        float fib = vnoise(vec2(a * 15., r * 3.)) * .5 + vnoise(vec2(a * 37. + 4., r * 5.)) * .5; float P = uPupil * mix(1., .62, uCat); float pr = uCat > .5 ? length(q / vec2(P * .42 + .02, .92) / R) : r / P;
        vec3 ir = mix(uB, uA, smoothstep(P, P + .42, r)) * (.45 + 1.05 * fib); ir *= 1. - .75 * smoothstep(.80, 1., r); ir += uB * .5 * smoothstep(.0, 1., d.y * -1.4 + .2) * smoothstep(.2, .7, r) * fib; ir *= smoothstep(.86, 1.10, pr);
        vec3 white = vec3(.80, .755, .72) - vec3(.02, .14, .14) * smoothstep(.55, .95, length(d.xy)) * (.4 + vnoise(d * 9.)); float k = d.z > 0. ? smoothstep(1.03, .95, r) : 0.;
        vec3 l = normalize(uRot * d); float el = 1. - l.x * l.x / .74, top = el > 0. ? uLid.x * pow(el, .62) : -1.; lidShade = smoothstep(-.02, .34, top - l.y) * .72 + .28; float bot = el > 0. ? -uLid.y * pow(el, .72) : 1.; lidShade *= .72 + .28 * smoothstep(0., .14, l.y - bot); diffuseColor.rgb = mix(white, ir, k) * lidShade;`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= .8 * lidShade; reflectedLight.indirectSpecular *= lidShade * .8; reflectedLight.directSpecular *= smoothstep(.3, .6, lidShade);\n#if defined(USE_CLEARCOAT)\n clearcoatSpecularIndirect *= lidShade;\n#endif'); };
  m.customProgramCacheKey = () => 'eye'; return m;
}
