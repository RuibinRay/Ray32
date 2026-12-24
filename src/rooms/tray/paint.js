/*
 * How the town is painted. Colour sits in the corners of the mesh, the light was worked out in Blender: five sheets
 * (sun and sky, moon, lamps, fire, neon) that are added up here, so any hour between noon and midnight is a mix.
 */
import * as THREE from 'three';

export const LENS = `uniform vec4 uLens; float blur(float z){ float d = z - uLens.x; return clamp(sign(d) * max(abs(d) - uLens.w, 0.) / z * uLens.y, -uLens.z, uLens.z); }`;   // focus distance, strength, most, what stays sharp
export const NOISE = `
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + 1.), f.x), f.y); }`;
export const SKY = `
uniform vec3 uFar, uSunD, uMoonD, uSunC, uMoonC, uZen; uniform float uLamps, uNight;
vec3 sky(vec3 r, float rough){
  float u = r.y; vec3 c = mix(uFar * .82, uFar, smoothstep(-.5, .1, u)); c = mix(c, uZen, smoothstep(-.05, .75, u) * .85);
  float s = max(dot(r, uSunD), 0.), m = max(dot(r, uMoonD), 0.);
  c += uSunC * (pow(s, mix(900., 9., rough)) * mix(22., .5, rough) + pow(s, 24.) * .35) + uMoonC * (pow(m, mix(700., 9., rough)) * mix(9., .4, rough) + pow(m, 30.) * .4);
  vec2 q = r.xz / max(u, .06); float w = smoothstep(.9, .55, abs(q.x + 1.25)) * smoothstep(1.2, .8, abs(q.y - .35)) * step(.02, u) * (1. - rough); c += (uSunC * 1.5 + uMoonC * .5) * w;
  c += vec3(.55, .27, .10) * uLamps * .30 * smoothstep(.5, -.1, abs(u));
  return c;
}`;
/** Lamps do not come on all at once: a ripple runs out from the square. */
const WAVE = `float wave(vec3 p){ return clamp(length(p.xz - vec2(.6, .4)) / 7.4 * .78 + .22 * vn(p.xz * 1.3), 0., 1.); } float lit(vec3 p){ return smoothstep(0., .10, uLamps * 1.1 - wave(p)); }`;

const VERT = `
in vec4 _c, _p;
#ifndef BIG
in vec4 _a, _b, _n;
out vec3 vDay, vNgt, vNeon; out float vEm;
#endif
uniform mat4 uRest; uniform float uPop, uClip; uniform vec4 uTop; out float vUp;
out vec3 vP, vW, vN, vR, vCol; out vec2 vUv; out float vZ; flat out int vM;
void main(){
  vec4 p = uRest * vec4(position, 1.), w = modelMatrix * vec4(position, 1.);
  // first there is only land. Then each thing grows from the spot it stands on, in a ring that runs outwards
  vUp = 1.;
#ifndef TRAIN
  if (_p.w < .5) vUp = clamp((uPop - length(p.xz) / 7.) / .42, 0., 1.);
  else { vec3 at = vec3(_p.x * 14. - 7., _p.z * 1.3 - .1, 5. - _p.y * 10.); float e = clamp((uPop - length(at.xz) / 7.) / .42, 0., 1.) - 1., k = 2.4 * e * e * e + 1.4 * e * e; vec3 q = (p.xyz - at) * k; if (uClip > -8.) q.y = -q.y; w.xyz += q; }
#endif
  vP = p.xyz; vW = w.xyz; vR = normalize(mat3(uRest) * normal); vN = normalize(mat3(modelMatrix) * normal); vCol = pow(_c.rgb, vec3(2.2)); vM = int(_c.a * 255. + .5); vUv = uv;
#ifndef BIG
  vDay = _a.rgb * _a.rgb * uTop.x; vEm = _a.a; vNgt = _b.rgb * _b.rgb * vec3(uTop.y, uTop.z, uTop.z); vNeon = _n.rgb * _n.rgb * uTop.w;
#endif
  vec4 v = viewMatrix * w; vZ = -v.z; gl_Position = projectionMatrix * v;
}`;

const FRAG = `
precision highp int;
in vec3 vP, vW, vN, vR, vCol; in vec2 vUv; in float vZ, vUp; flat in int vM; layout(location = 0) out vec4 o;
#ifdef BIG
uniform sampler2D tDay, tNight, tNeon;
#else
in vec3 vDay, vNgt, vNeon; in float vEm; uniform sampler2D tSign;
#endif
uniform sampler2D tGrain; uniform float uT, uFire, uClip, uHot, uFade; uniform vec3 cDay, cMoon, cLamp, cFire, cNeon; uniform vec4 uTop;
#ifdef TRAIN
uniform vec3 pDay, pNgt, pNeon;
#endif
${LENS}${NOISE}${SKY}${WAVE}
//                       matte   wood  card   stone  metal glass light sign  water leaf  gloss  sand  fire  neon  grass glow
const float SC[16] = float[16](.55, .0, 1.4, .85, .5, .0, .0, .0, .0, 1.7, .5, 2.4, .0, .0, 1.25, .0);
const float AM[16] = float[16](.16, .0, .24, .46, .10, .0, .0, .0, .0, .80, .08, .50, .0, .0, .85, .0);
const float RO[16] = float[16](.62, .5, .85, .9, .28, .03, .25, .45, .05, .95, .16, .98, .9, .3, .98, .4);
const vec4 CH[4] = vec4[4](vec4(1, 0, 0, 0), vec4(0, 1, 0, 0), vec4(0, 0, 1, 0), vec4(0, 0, 0, 1));
const int WH[16] = int[16](1, 0, 1, 3, 1, 0, 0, 0, 0, 2, 1, 1, 0, 0, 2, 0);
void main(){
  if (uClip > -8. && vP.y < uClip) discard;
  int m = min(vM, 15), ax = vM - 16; if (ax >= 0) m = 1;
  vec3 N = normalize(vN), col = vCol, a = abs(vR); float rough = RO[m], em = 0.;
#ifndef BIG
  em = vEm; if (m == 7) col = texture(tSign, vUv).rgb;
#endif
  if (m == 9) col *= mix(vec3(.80, .92, .66), vec3(1.), col.r * .5);
  if (m == 1) {                                   // wood runs along its piece
    vec3 g = ax <= 0 ? vP.xyz : ax == 1 ? vP.zxy : vP.yzx; float d = texture(tGrain, vec2(g.x * .115, (g.y + g.z) * .62 + .37 * floor(dot(vCol, vec3(97.))))).r;
    col *= mix(mix(vec3(.60, .52, .44), vec3(1.), smoothstep(.22, .55, d)), vec3(1.13, 1.10, 1.04), smoothstep(.55, .85, d)); rough = mix(.42, .62, d);
  } else if (SC[m] > 0.) {
    vec2 q = a.y > max(a.x, a.z) ? vP.xz : a.x > a.z ? vP.zy : vP.xy; float d = dot(texture(tGrain, q * SC[m]), CH[WH[m]]) - .5; col *= max(1. + AM[m] * 1.7 * d, .15); rough = clamp(rough - d * .25, .02, 1.);
  }
#ifdef BIG
  vec3 day = texture(tDay, vUv).rgb, ngt = texture(tNight, vUv).rgb, neo = texture(tNeon, vUv).rgb; day *= day * uTop.x; ngt *= ngt * vec3(uTop.y, uTop.z, uTop.z); neo *= neo * uTop.w;
#else
  vec3 day = vDay, ngt = vNgt, neo = vNeon;
#endif
#ifdef TRAIN
  float ao = vDay.r / uTop.x, vis = smoothstep(.45, 1.15, pDay.g); ngt = vec3(pNgt.x * (ao * .35 + max(dot(N, uMoonD), 0.) * .65), pNgt.yz * ao * (.7 + .3 * N.y)); neo = pNeon * ao * (.7 + .3 * N.y); day = ao * mix(vec3(.40, .42, .47), vec3(.56, .58, .62), vis) + vec3(1.18, 1.02, .82) * max(dot(N, uSunD), 0.) * vis * smoothstep(.2, .7, ao);
#endif
  if (vUp < 1.) { float q = smoothstep(0., 1., vUp), up = smoothstep(.3, .7, N.y); day = mix(day, mix(vec3(1.17, 1.07, .95), day, q), up); ngt = mix(ngt, mix(vec3(.5, 0., 0.), ngt, q), up); neo *= q; }   // no house, no shadow of a house
  day = max(day, 0.); ngt = max(ngt, 0.); neo = max(neo, 0.); day *= mix(vec3(1.), sqrt(day / 1.34), .55);   /* corners of a pixel can lie outside the triangle */ float on = lit(vP); vec3 L = day * cDay + ngt.x * cMoon + (ngt.y * cLamp + neo * cNeon) * on + ngt.z * cFire * uFire;
  vec3 V = normalize(cameraPosition - vW), R = reflect(-V, N); if (uClip > -8.) R.y = -R.y; float nv = max(dot(N, V), 0.), fr = pow(max(1. - nv, 0.), 5.), occ = clamp(dot(L, vec3(.35)) / (.30 + .7 * (1. - uNight)), 0., 1.);
  vec3 c;
  if (m == 4) c = col * (L * .42 + sky(R, rough) * occ * 1.05) + sky(R, rough) * fr * .3 * occ;
  else c = col * L + sky(R, rough) * ((m == 5 ? .20 : .04) + .96 * fr) * (1. - rough) * (1. - rough * .5) * occ * (m == 5 ? 1.7 : m == 10 ? 1.15 : .8);
#ifndef BIG
  if (m == 7) c += col * on * .34;
  if (em > 0. || m == 12) {
    float tw = .80 + .30 * sin(uT * 2.3 + vP.x * 8.3 + vP.z * 6.1) * sin(uT * 1.1 + vP.z * 3.7);
    if (m == 5) c += em * vec3(1., .58, .25) * 2.6 * on * (.75 + .5 * vn(floor(vP.xz * 2.2) + floor(vP.y * 2.6) * 7.));
    else if (m == 6) c += col * em * (.34 + on * 6.2 * tw);
    else if (m == 13) c += col * em * (.7 + on * 5.2);
    else if (m == 7) c += col * em * on * 1.5;
    else if (m == 12) c += col * (3.4 + 2. * uNight) * uFire;
    else if (m == 10) c += col * em * (.2 + on * 2.6);
    else if (m == 15) c += col * em * on * 2.4;
  }
#endif
  c *= 1. + uHot * .10; o = vec4(clamp(c, 0., 60.), blur(vZ));
}`;

/** Four small patterns in one picture, made here and repeated: wood grain, card fibre, turf, stone. */
export async function grain(full) {
  const rt = new THREE.WebGLRenderTarget(512, 512, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false, anisotropy: 8 });
  await full.once(`${NOISE}
  float pn(vec2 p, vec2 n){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(mod(i, n)), h21(mod(i + vec2(1, 0), n)), f.x), mix(h21(mod(i + vec2(0, 1), n)), h21(mod(i + 1., n)), f.x), f.y); }
  float fb(vec2 u, vec2 n, int k){ float s = 0., a = .5, t = 0.; for (int i = 0; i < k; i++) { s += a * pn(u * n + float(i) * 17., n); t += a; n *= 2.; a *= .55; } return s / t; }
  void main(){ vec2 u = gl_FragCoord.xy / 512.; vec2 w = u + vec2(0., .035 * (fb(u, vec2(3.), 3) - .5));
    float r = fb(w, vec2(3., 22.), 5), ring = .5 + .5 * sin((w.y * 7. + fb(u, vec2(2., 3.), 3) * 2.2) * 6.2832 * 2.), pore = smoothstep(.72, .9, pn(u * vec2(26., 210.), vec2(26., 210.)));
    float wood = clamp(.5 + (r - .5) * 1.5 + (ring - .5) * .26 - pore * .24, 0., 1.);
    float card = clamp(.5 + (fb(u, vec2(60., 46.), 3) - .5) * 1.5 + (fb(u, vec2(9.), 3) - .5) * .5, 0., 1.);
    float turf = clamp(.5 + (fb(u, vec2(38.), 3) - .5) * 1.7 + (fb(u, vec2(5.), 3) - .5) * .9, 0., 1.);
    float stone = clamp(.5 + (fb(u, vec2(10.), 5) - .5) * 1.8 - smoothstep(.75, .95, pn(u * 34., vec2(34.))) * .2, 0., 1.);
    o = vec4(wood, card, turf, stone); }`, {}, rt);
  return rt.texture;
}

/** One material for each mesh: the same program, with its own place at rest. */
export function paint(U, own, defines) {
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, defines, uniforms: { ...U, uHot: { value: 0 }, ...own } });
}

/* the table: the page, darker where the box keeps the light away */
export const TABLE = {
  v: `out vec2 vUv; out float vZ; out vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.), v = viewMatrix * w; vW = w.xyz; vZ = -v.z; gl_Position = projectionMatrix * v; }`,
  f: `in vec2 vUv; in float vZ; in vec3 vW; layout(location = 0) out vec4 o; uniform sampler2D tCloth; uniform vec3 uFar, uGlow; uniform float uNight, uLamps, uMixN; ${LENS}
  float g(float k){ return texture(tCloth, vec2(vUv.x, (clamp(vUv.y, .003, .997) + k) / 3.)).r; }
  void main(){ vec3 s = vec3(g(0.), g(1.), g(2.)); float e = smoothstep(0., .07, min(min(vUv.x, 1. - vUv.x), min(vUv.y, 1. - vUv.y))); s = mix(vec3(1., 1., 0.), s, e); o = vec4(uFar * mix(s.r, s.g, uMixN) + uGlow * s.b * s.b * uLamps, blur(vZ)); }`,
};

/* the fall behind the shoe shop: white water in long threads */
export const FALL = {
  v: `in vec4 _c, _a, _b, _n; uniform vec4 uTop; out vec3 vDay, vNgt, vNeon, vW; out float vZ; void main(){ vDay = _a.rgb * _a.rgb * uTop.x; vNgt = _b.rgb * _b.rgb * vec3(uTop.y, uTop.z, uTop.z); vNeon = _n.rgb * _n.rgb * uTop.w; vec4 w = modelMatrix * vec4(position, 1.), v = viewMatrix * w; vW = w.xyz; vZ = -v.z; gl_Position = projectionMatrix * v; }`,
  f: `in vec3 vDay, vNgt, vNeon, vW; in float vZ; layout(location = 0) out vec4 o; uniform float uT; uniform vec3 cDay, cMoon, cLamp, cFire, cNeon; ${LENS}${NOISE}
  void main(){ float s = vn(vec2(vW.x * 46., vW.y * 5. + uT * 5.2)) * .6 + vn(vec2(vW.x * 90. + 7., vW.y * 11. + uT * 9.)) * .4; vec3 c = mix(vec3(.16, .52, .52), vec3(.95), smoothstep(.38, .72, s)), L = max(vDay, 0.) * cDay + vNgt.x * cMoon * 1.5 + vNgt.y * cLamp + vNgt.z * cFire + vNeon * cNeon; o = vec4(c * L, blur(vZ)); }`,
};

/* resin in the river: what lies below, tinted by how deep it is, and the town upside down on top */
export const WATER = {
  v: `in vec4 _c, _a, _b, _n; uniform vec4 uTop; out vec3 vCol, vDay, vNgt, vNeon, vW; out float vDep, vZ; void main(){ vCol = pow(_c.rgb, vec3(2.2)); vDep = _a.a * .5; vDay = _a.rgb * _a.rgb * uTop.x; vNgt = _b.rgb * _b.rgb * vec3(uTop.y, uTop.z, uTop.z); vNeon = _n.rgb * _n.rgb * uTop.w; vec4 w = modelMatrix * vec4(position, 1.), v = viewMatrix * w; vW = w.xyz; vZ = -v.z; gl_Position = projectionMatrix * v; }`,
  f: `in vec3 vCol, vDay, vNgt, vNeon, vW; in float vDep, vZ; layout(location = 0) out vec4 o; uniform sampler2D tMirror; uniform float uT, uMirror, uFire; uniform vec2 uRes; uniform vec3 cDay, cMoon, cLamp, cFire, cNeon, uFoam; ${LENS}${NOISE}${SKY}${WAVE}
  float h(vec2 p){ return vn(p * 3.1 + vec2(uT * .10, uT * .07)) * .6 + vn(p * 6.3 - vec2(uT * .13, uT * .05)) * .3 + vn(p * 13. + uT * .2) * .12; }
  void main(){
    vec2 p = vW.xz; float e = .03, a = h(p), fall = exp(-pow(length(p - uFoam.xz) * 3.2, 2.)); vec3 N = normalize(vec3(-(h(p + vec2(e, 0.)) - a) / e * .055, 1., -(h(p + vec2(0., e)) - a) / e * .055)); N.xz += (vec2(vn(p * 16. - uT * 2.), vn(p * 16. + uT * 2.3)) - .5) * fall * .5; N = normalize(N);
    vec3 V = normalize(cameraPosition - vW), R = reflect(-V, N); float fr = .03 + .97 * pow(max(1. - max(dot(N, V), 0.), 0.), 5.); float on = lit(vW);
    vec3 L = vDay * cDay + vNgt.x * cMoon + (vNgt.y * cLamp + vNeon * cNeon) * on + vNgt.z * cFire * uFire;
    vec3 up = sky(vec3(R.x, abs(R.y), R.z), .02); vec2 s = gl_FragCoord.xy / uRes; vec3 mir = texture(tMirror, s + N.xz * vec2(.11, .16)).rgb; mir += uSunC * pow(max(dot(R, uSunD), 0.), 700.) * 14. + uMoonC * pow(max(dot(R, uMoonD), 0.), 500.) * 9.; up = mix(up, mir, uMirror);
    vec3 deep = mix(vec3(.13, .52, .50), vec3(.012, .20, .235), smoothstep(.02, .34, vDep)); float al = 1. - exp(-vDep * 11.);
    float edge = smoothstep(.055, .0, vDep + (vn(p * 11.) - .5) * .03) * (.55 + .45 * sin(uT * .9 - vDep * 60. + vn(p * 2.) * 6.)), foam = clamp(edge * .75 + fall * smoothstep(.35, .7, vn(p * 19. + vec2(0., uT * 1.4)) + fall * .35), 0., 1.);
    vec3 c = deep * L * al * (1. - foam) + up * fr * 1.25; al = max(al * .93, fr); c = mix(c, vec3(.92) * L, foam); al = mix(al, 1., foam);
    o = vec4(c, al);
  }`,
};
