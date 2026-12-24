/*
 * How the room and the yard are painted. Colour sits in the corners of the mesh and the light was worked out in
 * Blender for three lamps in white: the lamp of this house, the moon, and the lamp of the room the globe stands in.
 * They are mixed here, so a level can lose its lamp. What stands inside a globe is bent by the water as it is drawn:
 * for each corner BEND looks for the point on the glass where the light on its way to the eye breaks.
 */
import * as THREE from 'three';

export const LENS = `uniform vec4 uLens; float blur(float z){ float d = z - uLens.x; return clamp(sign(d) * max(abs(d) - uLens.w, 0.) / z * uLens.y, -uLens.z, uLens.z); }`;
export const NOISE = `
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 h33(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + 1.), f.x), f.y); }`;

/** Light from v (inside a ball of water) to the eye at the origin takes the quickest way. Four halvings and four Newton steps find where it
    crosses the glass. It has to be exact: with the eye close to the glass a thousandth here is a hole between a wall and its window there. */
export const BEND = `
uniform vec4 uBall, uBall2; uniform float uIor, uIor2;
vec3 bend(vec3 v, vec4 ball, float n, inout float inside){
  if (n < 1.001) return v;
  vec3 o = ball.xyz; float R = ball.w, D = length(o), d = D / R; if (d < 1.0005) return v; vec3 e = -o / D, q = (v - o) / R; float x = dot(q, e); vec3 s = q - e * x; float y = length(s); vec3 w = y > 1e-6 ? s / y : vec3(0.);
  float a = 0., b = acos(1. / d), dx = x - d, aa = dx * dx + y * y, bb = d * dx, t = (-bb - sqrt(max(bb * bb - aa * (d - 1.) * (d + 1.), 0.))) / aa, straight = clamp(atan(t * y, d + t * dx), 0., b), m = .5 * b, A = 1., B = 1.; vec2 p = vec2(1., 0.);
  for (int i = 0; i < 8; i++) {
    p = vec2(cos(m), sin(m)); A = length(vec2(d - p.x, p.y)); B = max(length(vec2(x, y) - p), 1e-4);
    float u = x * p.y - y * p.x, g = d * p.y / A + n * u / B; if (g > 0.) b = m; else a = m; float half_ = .5 * (a + b);
    if (i < 3) m = half_; else if (i == 3) m = straight >= a && straight <= b ? straight : half_;
    else { float k = m - g / (d * p.x / A - d * d * p.y * p.y / (A * A * A) + n * ((x * p.x + y * p.y) / B - u * u / (B * B * B))); m = max(a - k, k - b) <= .1 * (b - a) ? clamp(k, a, b) : half_; }
  }
  p = vec2(cos(m), sin(m)); A = length(vec2(d - p.x, p.y)); B = max(length(vec2(x, y) - p), 1e-4);
  inside = B * R; vec2 r = (p - vec2(d, 0.)) / A; return (e * r.x + w * r.y) * (A + B) * R;
}`;

/** The room seen from the globe, as one picture all the way round: lamp light above, moonlight below. */
export const AROUND = `
uniform sampler2D tAround; uniform vec2 uAround; uniform vec3 uEye, cLamp, cMoon, cGiant;
vec3 around(vec3 p, vec3 r, float lod, float on){
  vec3 t = max((vec3(2.1, 3.1, 1.8) - p) / r, (vec3(-2.1, 0., -1.8) - p) / r); vec3 d = normalize(p + r * max(min(t.x, min(t.y, t.z)), 0.) - uEye);
  vec2 u = vec2(.5 + atan(d.x, -d.z) / 6.2831853, .25 - asin(clamp(d.y, -.999, .999)) / 6.2831853); float e = .5 / 256.; u.y = clamp(u.y, e * exp2(lod), .5 - e * exp2(lod));
  vec3 a = textureLod(tAround, u, lod).rgb, b = textureLod(tAround, u + vec2(0., .5), lod).rgb; return a * a * a * uAround.x * cLamp * on + b * b * b * uAround.y * cMoon; }`;

/** How much snowy air lies between the eye and p: everything that is not inside the house. */
export const SEEN = `${BEND}
uniform vec3 uCam; uniform float uAir, uWater, uVeil, uScale;
float air(vec3 p, float len){ vec3 r = p - uCam, i = 1. / (abs(r) + 1e-6) * (step(0., r) * 2. - 1.), a = (vec3(-2.2, -.4, -1.9) - uCam) * i, b = (vec3(2.2, 4.2, 1.9) - uCam) * i, n = min(a, b), f = max(a, b); float t0 = clamp(max(n.x, max(n.y, n.z)), 0., 1.), t1 = clamp(min(f.x, min(f.y, f.z)), 0., 1.); return len * (1. - max(t1 - t0, 0.)); }
vec3 seen(vec3 v, vec3 p, out float wet){
  float L = length(v), a = L, b = L; if (uAir > 1.5) { vec3 d = v / L; float h = dot(uBall.xyz, d), c = dot(uBall.xyz, uBall.xyz) - uBall.w * uBall.w; wet = min(h + sqrt(max(h * h - c, 0.)), L) / uWater + uVeil; return v; }     // the eye is inside a globe and this is outside: as far as the glass
  v = bend(v, uBall2, uIor2, b); v = bend(v, uBall, uIor, a); wet = air(p, (uIor2 > 1.001 ? b : a) / uScale) + uVeil; return v; }`;

const VERT = `
in vec4 _c;
#ifndef SHEET
in vec4 _l;
#endif
#ifdef TWIN
in vec4 _m; uniform float uTwin;
#endif
uniform vec3 uTop;
out vec3 vP, vN, vCol; centroid out vec3 vL; centroid out vec2 vUv; out float vZ, vWet, vEm; flat out int vM;       // centroid: on a face thinner than a pixel the light must not be read from beside it
${SEEN}
void main(){
  vP = position; vN = normal; vCol = pow(_c.rgb, vec3(2.2)); vM = int(_c.a * 255. + .5); vUv = uv; vEm = 0.; vL = vec3(0.);
#ifndef SHEET
  vec4 l = _l;
#ifdef TWIN
  l = mix(_l, _m, uTwin);
#endif
  vL = l.rgb * l.rgb * l.rgb * uTop; vEm = l.a;
#endif
  vec3 at = position;
#ifndef INDOOR
  { vec3 g = at - vec3(0., 2.35, 1.15); float l = length(g) / 6.5, w = clamp((max(uIor, uIor2) - 1.) * 3.03, 0., 1.) * smoothstep(.6, 2.2, at.y); if (l > .60) at -= g * w * (1. - (.60 + (l - .60) * .42) / l); }
#endif
  vec3 v = seen((modelViewMatrix * vec4(at, 1.)).xyz, at, vWet);
  vZ = -v.z; gl_Position = projectionMatrix * vec4(v, 1.);
}`;

const FRAG = `
precision highp int;
in vec3 vP, vN, vCol; centroid in vec3 vL; centroid in vec2 vUv; in float vZ, vWet, vEm; flat in int vM; layout(location = 0) out vec4 o;
#ifdef SHEET
uniform sampler2D tLight;
#endif
#ifdef FLOOR
uniform float uTwin;
#endif
uniform sampler2D tGrain; uniform vec3 uTop, cEmber, uStove, uMoonD, uGiantD; uniform float uOn, uOnP, uFire, uT, uNear; uniform vec3 uCam, cHaze; uniform float uDense;
${LENS}${NOISE}${AROUND}
//                       matte  wood  card  stone metal glass light sign  ice  leaf  gloss snow ember
const float SC[13] = float[13](5., .0, 9., 3.2, .0, .0, 30., .0, .0, 7., .0, 1.7, .0);
const float AM[13] = float[13](.10, .0, .22, .42, .0, .0, .06, .0, .0, .34, .0, .16, .0);
const int WH[13] = int[13](1, 0, 1, 3, 1, 1, 1, 1, 1, 2, 1, 1, 1);
const vec4 CH[4] = vec4[4](vec4(1, 0, 0, 0), vec4(0, 1, 0, 0), vec4(0, 0, 1, 0), vec4(0, 0, 0, 1));
void main(){
  int m = min(vM, 12), ax = vM - 16; if (ax >= 0) m = 1; vec3 N = normalize(vN), col = vCol, a = abs(N), V = normalize(uCam - vP); if (dot(N, V) < 0. && m == 9) N = -N; float rough = .7;
#ifdef SHEET
  vec2 lu = vUv;
#ifdef FLOOR
  lu.y = (clamp(lu.y, .002, .998) + uTwin) * .5;
#endif
  vec3 L = texture(tLight, lu).rgb; L *= L * L * uTop;
#else
  vec3 L = max(vL, 0.);
#endif
#ifdef INDOOR
  L.xy = pow(max(L.xy, 0.), vec2(.70, .68)) * vec2(.97, .95) + vec2(.011, .020) * (.65 + .35 * N.y);          // eyes that have been in this room for a while
  const float GR = 1.;
#else
  const float GR = .38;
#endif
  if (m == 1) {                                        // the grain runs along the piece
    vec3 g = ax <= 0 ? vP.xyz : ax == 1 ? vP.zxy : vP.yzx; float d = texture(tGrain, vec2(g.x * .42, (g.y + g.z) * 2.3 + .37 * floor(dot(vCol, vec3(97.))))).r;
    col *= mix(vec3(1.), mix(mix(vec3(.62, .54, .46), vec3(1.), smoothstep(.22, .55, d)), vec3(1.12, 1.09, 1.04), smoothstep(.55, .85, d)), GR); rough = mix(.38, .62, d);
#ifndef INDOOR
    if (a.y < .3 && vCol.r > vCol.g * 3.) { float b = (vP.y + .10) / .158, f = fwidth(b), k = fract(b); col *= 1. - (.62 * smoothstep(.80, .97, k) - .16 * smoothstep(.10, .0, k)) * clamp(1.3 - f * 2.2, 0., 1.); }      // each board throws a thin shadow on the next
#endif
  } else if (SC[m] > 0.) { vec2 q = a.y > max(a.x, a.z) ? vP.xz : a.x > a.z ? vP.zy : vP.xy; float d = dot(texture(tGrain, q * SC[m]), CH[WH[m]]) - .5; col *= max(1. + AM[m] * 1.7 * d, .15); if (m == 11) { d = texture(tGrain, q * .23).a - .5; L *= 1. + .30 * d; } }
  vec3 warm = cLamp * mix(vec3(1., .80, .60), vec3(1.), smoothstep(0., .55, L.x)) * L.x * uOn, light = warm + cMoon * L.y + cGiant * L.z * uOnP;
#ifdef INDOOR
  { vec3 d = uStove - vP; float q = dot(d, d); light += cEmber * uFire * max(dot(N, d) / sqrt(q), 0.) / (q + .06) * smoothstep(3.2, .4, q); }
#endif
  vec3 c = col * light; float nv = max(dot(N, V), 0.), fr = pow(max(1. - nv, 0.), 5.), occ = clamp(dot(light, vec3(.6)), 0., 1.);
#ifdef INDOOR
  if (uNear > .01) {
    vec3 R = reflect(-V, N); float by = smoothstep(1.5, .7, distance(vP, uEye));       // the round picture is taken from the globe: along the walls its glancing light would be wrong
    if (m == 4) { vec3 e = around(vP, R, mix(4.6, 1.6, by), uOn), f = around(vP, normalize(R + N * .35), 4.5, uOn); e /= 1. + e.r * .9 * (1. - by); f /= 1. + f.r * .9 * (1. - by);        /* a brass edge thinner than a pixel would sparkle */ c = col * (light * .30 + (e * .75 + f * .55) * mix(.35, 1., occ) + (cLamp * uOn * (.055 + .22 * pow(max(dot(N, normalize(V + vec3(.75, .1, 0.))), 0.), 9.)) + cMoon * .03) * by); }       // and the warm wall on the right, so that the word can be read
    else if (m == 10) c += around(vP, R, 1.2, uOn) * (.045 + .9 * fr * by) * mix(.3, 1., occ);
    else if (m == 1) { vec3 e = around(vP, R, 3.6, uOn); c += e / (1. + e.r * .45) * (.035 + .55 * fr * max(N.y, by * .6)) * (1. - rough) * mix(.15, 1., occ); }
  }
#endif
  if (m == 6) {                                        // the paper shade: brightest around the bulb, folded
    float y = vUv.y, fold = .5 + .5 * cos(vUv.x * 6.2831853 * 36.), s = exp(-pow((y - .62) * 2.1, 2.)); c = col * light * .8 + col * cLamp * uOn * vEm * (.16 + .26 * s) * (.86 + .22 * fold);
  } else if (m == 12) c = mix(vec3(1., .10, .01), vec3(1., .42, .08), uFire * .6) * uFire * 1.7 * vEm;
  else if (m == 8) c = mix(c * .55, (cMoon * .55 + cGiant * uOnP * .5) * (.25 + fr), .5) + (cMoon * pow(max(dot(reflect(-V, N), uMoonD), 0.), 30.) + cGiant * uOnP * pow(max(dot(reflect(-V, N), uGiantD), 0.), 20.)) * .8;
  else if (m == 11 && uNear > .01) {                   // single crystals flash when they face the right way
    vec3 q = vP * 46., f = fwidth(q); float w = clamp(1.3 - max(f.x, max(f.y, f.z)) * 1.1, 0., 1.) * uNear; if (w > 0.) { vec3 k = floor(q), r = h33(k), n = normalize(r * 2. - 1. + N * .6); float s = smoothstep(.42, .1, length(fract(q) - .5 - (r - .5) * .4)); c += s * w * (cMoon * smoothstep(.965, .998, dot(n, normalize(V + uMoonD))) * L.y * 5. + cGiant * uOnP * smoothstep(.965, .998, dot(n, normalize(V + uGiantD))) * L.z * 5.); }
  }
  c = mix(cHaze, c, exp(-vWet * uDense)); o = vec4(clamp(c, 0., 60.), blur(vZ));
}`;

/** Four small patterns in one picture: wood grain, card fibre, needles, frost. Made here, once. */
export async function grain(full) {
  const rt = new THREE.WebGLRenderTarget(512, 512, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false, anisotropy: 8 });
  await full.once(`${NOISE}
  float pn(vec2 p, vec2 n){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(mod(i, n)), h21(mod(i + vec2(1, 0), n)), f.x), mix(h21(mod(i + vec2(0, 1), n)), h21(mod(i + 1., n)), f.x), f.y); }
  float fb(vec2 u, vec2 n, int k){ float s = 0., a = .5, t = 0.; for (int i = 0; i < k; i++) { s += a * pn(u * n + float(i) * 17., n); t += a; n *= 2.; a *= .55; } return s / t; }
  void main(){ vec2 u = gl_FragCoord.xy / 512.; vec2 w = u + vec2(0., .035 * (fb(u, vec2(3.), 3) - .5));
    float r = fb(w, vec2(3., 22.), 5), ring = .5 + .5 * sin((w.y * 7. + fb(u, vec2(2., 3.), 3) * 2.2) * 6.2832 * 2.), pore = smoothstep(.72, .9, pn(u * vec2(26., 210.), vec2(26., 210.)));
    float wood = clamp(.5 + (r - .5) * 1.5 + (ring - .5) * .26 - pore * .24, 0., 1.), card = clamp(.5 + (fb(u, vec2(60., 46.), 3) - .5) * 1.5 + (fb(u, vec2(9.), 3) - .5) * .5, 0., 1.);
    float turf = clamp(.5 + (fb(u, vec2(38.), 3) - .5) * 1.7 + (fb(u, vec2(5.), 3) - .5) * .9, 0., 1.), soft = clamp(.5 + (fb(u, vec2(6.), 5) - .5) * 1.6, 0., 1.);
    o = vec4(wood, card, turf, soft); }`, {}, rt);
  return rt.texture;
}

export function paint(U, own, defines) {
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, defines, uniforms: { ...U, ...own } }); if (defines.BOTH) m.side = THREE.DoubleSide; return m;
}
