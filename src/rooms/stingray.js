/*
 * STINGRAY: a shallow lagoon at noon, seen from straight above.
 * The surface is a sheet of heights that ripples on the graphics card. Sunlight is bent through it, one small square of
 * light at a time, and lands on the sand: where squares pile up you get the bright net. The ray is a sheet of points
 * with a wave running down both wings, and a school of young golden trevally that likes its company.
 * World units are CSS pixels, y points up.
 */
import { Stage, calm, CAP, warming } from '../engine/stage.js';
import { room, start, el } from '../engine/frame.js';
import { context, Program, pass, texture, target, warm, GLSL } from '../engine/gl.js';
import { clamp, lerp, rng, smooth, TAU } from '../engine/math.js';
import { GLYPHS } from '../glyphs.js';

const DEEP = 290;                               // how far down the sand lies, in pixels
const NODES = 28;                               // joints in the tail
const FISH = 54;

/* ---------------------------------------------------------------- water */
const WIN = `uniform vec2 win; uniform float m; vec2 fuv(vec2 p){ return (p + m) / (win + 2. * m); }`;

/* one step of the wave equation, plus whatever touched the water */
const RIPPLE = `uniform sampler2D tW; uniform vec4 drop[14]; uniform int drops; uniform vec4 seg; uniform vec2 brush; uniform float cell;
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy), z = textureSize(tW, 0) - 1;
  #define T(X, Y) texelFetch(tW, clamp(c + ivec2(X, Y), ivec2(0), z), 0).x
  vec2 s = texelFetch(tW, c, 0).xy; float lap = (4. * (T(1,0) + T(-1,0) + T(0,1) + T(0,-1)) + T(1,1) + T(-1,1) + T(1,-1) + T(-1,-1) - 20. * s.x) / 6.;
  s.y = (s.y + .34 * lap) * .9955; s.x = (s.x + s.y) * .9992; vec2 p = gl_FragCoord.xy * cell;
  for (int i = 0; i < 14; i++) { if (i >= drops) break; vec2 d = p - drop[i].xy; float r2 = dot(d, d) / (drop[i].z * drop[i].z); if (r2 < 12.) s.x += drop[i].w * (1. - r2) * exp(-r2); }
  if (brush.y != 0.) { vec2 a = seg.xy, b = seg.zw - a; float h = clamp(dot(p - a, b) / max(dot(b, b), 1e-4), 0., 1.); vec2 d = p - a - b * h; float r2 = dot(d, d) / (brush.x * brush.x); if (r2 < 12.) s.x += brush.y * (1. - r2) * exp(-r2); }
  vec2 e = min(gl_FragCoord.xy, vec2(z) - gl_FragCoord.xy); s *= smoothstep(-2., 14., min(e.x, e.y)) * .06 + .94; o = vec4(s, 0., 1.); }`;

/* slope of the whole surface: the ripples you make on top of the breeze */
const SLOPE = `uniform sampler2D tW; uniform float cell, t, wind, m, zoom;
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy), z = textureSize(tW, 0) - 1; vec2 p = gl_FragCoord.xy * cell - m;
  float l = T_(-1,0), r = T_(1,0), d = T_(0,-1), u = T_(0,1); vec2 w2 = vec2(r - l, u - d) / (2. * cell), g = vec2(0.); w2 *= .24 / (.24 + length(w2));
  p += 14. * vec2(sin(p.y * .006 + t * .21), cos(p.x * .007 - t * .17));
  for (int i = 0; i < 13; i++) { float f = float(i), a = .6 + f * 2.399 + .35 * sin(f), k = .0165 * zoom * pow(1.20, f), w = sqrt(k * 900.) * .34; vec2 dir = vec2(cos(a), sin(a)); float amp = wind * .0265 * pow(.955, f), q = dot(dir, p) * k + w * t + f * f * 1.3; g += dir * amp * cos(q); }
  o = vec4(g, w2); }`.replace(/T_\((-?\d),(-?\d)\)/g, 'texelFetch(tW, clamp(c + ivec2($1, $2), ivec2(0), z), 0).x');

/* the net of light: every square of surface becomes a square of sand, brighter the smaller it lands */
const NET_V = `uniform sampler2D tG; uniform vec2 win; uniform float cell, m, bend, far; uniform ivec2 size; out float lum; vec2 G(ivec2 c){ vec4 s = texelFetch(tG, clamp(c, ivec2(0), size - 1), 0); return s.xy * far + s.zw * bend; }
void main(){
  ivec2 c = ivec2(gl_VertexID % size.x, gl_VertexID / size.x); vec2 g = G(c), gx = (G(c + ivec2(1, 0)) - G(c - ivec2(1, 0))) / (2. * cell), gy = (G(c + ivec2(0, 1)) - G(c - ivec2(0, 1))) / (2. * cell);
  float J = (1. + gx.x) * (1. + gy.y) - gx.y * gy.x; lum = 1. / max(abs(J), .05); vec2 p = (vec2(c) + .5) * cell - m + g; gl_Position = vec4(p / win * 2. - 1., 0., 1.); }`;
const NET_F = `in float lum; void main(){ o = vec4(lum, 0., 0., 1.); }`;

/* ---------------------------------------------------------------- the sea floor, painted once */
/* colour and height, one after the other: written both at once, Windows would compile these a second time at the first drawing */
const TWO = `#version 300 es
precision highp float; precision highp int; out vec4 o; uniform float part; uniform int five; vec4 col, hgt;
`, ONE = 'o = part < .5 ? col : hgt;';
/* the rounds of noise are counted from outside: written out in full, the sand alone took 1.7 s to compile, as a loop 0.4 s */
const ROUNDS = GLSL.noise.replace('i<5', 'i<five');
const SAND = `${TWO}${GLSL.hash}${ROUNDS}
uniform float pr; uniform vec2 win;
void main(){
  vec2 p = gl_FragCoord.xy / pr; vec2 q = p + 60. * vec2(fbm(p * .0045), fbm(p * .0045 + 9.)) + 14. * vec2(fbm(p * .02 + 3.), fbm(p * .02 + 7.));
  float a = q.y * .165 + q.x * .035 + 2.2 * sin(q.x * .0115 + 1.) + 1.3 * fbm(q * .012), s = sin(a), ridge = pow(.5 + .5 * s, 1.6), broad = fbm(p * .0032 + 4.), patch_ = smoothstep(.30, .62, fbm(p * .0042 + 21.));
  float h = ridge * 4.6 * mix(.35, 1., patch_) + broad * 26. + fbm(p * .055) * 1.5 + (hash12(floor(gl_FragCoord.xy)) - .5) * .55;
  float g = hash12(floor(gl_FragCoord.xy) + 3.), n = vnoise(p * .9) * .5 + vnoise(p * .31) * .5;
  vec3 c = mix(vec3(.80, .62, .40), vec3(.95, .83, .62), .25 + .55 * ridge * patch_ + .3 * n); c *= .93 + .11 * g; if (g > .985) c *= .62; else if (g < .012) c = vec3(.98, .93, .86);
  col = vec4(c, 1.); hgt = vec4(h, 0., 0., 1.); ${ONE} }`;
/* things lying on it: 0 pebble, 1 stone, 2 scallop, 3 starfish, 4 turret shell; kind + 10 is the soft dark ring under each */
const THING_V = `layout(location=0) in vec4 a; layout(location=1) in vec4 b; uniform vec2 win; uniform float under; out vec2 q; flat out vec4 k;
void main(){ vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; float g = under > .5 ? 1.7 : 1.15; q = c * g; k = vec4(a.w, b.z, b.x, b.y); vec2 e = c * b.xy * g; vec2 p = a.xy + vec2(e.x * cos(a.z) - e.y * sin(a.z), e.x * sin(a.z) + e.y * cos(a.z)) + under * vec2(2., -3.); gl_Position = vec4(p / win * 2. - 1., 0., 1.); }`;
const THING_F = `${TWO}${GLSL.hash}${ROUNDS}
in vec2 q; flat in vec4 k; uniform float under, pr;
void main(){
  float s = k.y, r = length(q), an = atan(q.y, q.x), d, h = 0.; vec3 c; int kind = int(k.x + .5); float R = max(k.z, k.w);
  float wob = 1. + .10 * sin(an * 2. + s * 40.) + .06 * sin(an * 3. + s * 90.) + .03 * sin(an * 5. + s * 20.);
  if (kind <= 1) { d = r / wob - .92; }
  else if (kind == 2) { vec2 p = q + vec2(0., .82); float a = atan(p.x, p.y), l = length(p) / 1.62; d = max(l - 1. - .035 * cos(a * 17.), (abs(a) - .92) * l * 1.3); d = min(d, max(abs(q.x) - .30, abs(q.y + .80) - .12)); }
  else if (kind == 3) { float a5 = abs(mod(an + 6.2832 / 20., 6.2832 / 5.) - 6.2832 / 10.); vec2 p = r * vec2(cos(a5), sin(a5)); d = r - mix(.36, .98, pow(1. - a5 / .6283, 2.2)); d *= .55; }
  else { float y = q.y * .5 + .5; d = abs(q.x) - (.94 * (1. - y) + .03) * (1. + .05 * cos(y * 40.)); d = max(d * .6, abs(q.y) - .97); }
  if (under > .5) { float w = smoothstep(.62, -.18, d); col = vec4(vec3(.30, .20, .12), w * .52); hgt = vec4(0.); ${ONE} return; }
  float aa = 1.4 / (R * pr), cov = smoothstep(aa, -aa, d); if (cov <= 0.) discard; float in_ = clamp(-d, 0., 1.);
  if (kind == 0) { float t = fract(s * 7.3); c = mix(vec3(.93, .89, .80), vec3(.99, .97, .92), t); if (t < .16) c = vec3(.86, .74, .66); else if (t > .93) c = vec3(.72, .70, .68); c *= .92 + .14 * vnoise(q * 5. + s * 50.); h = sqrt(clamp(1. - r * r / (wob * wob * .86), 0., 1.)) * R * .62; }
  else if (kind == 1) { float t = fract(s * 5.1); c = mix(vec3(.42, .40, .38), vec3(.66, .60, .52), t) * (.72 + .5 * fbm(q * 2.6 + s * 30.)); c = mix(c, vec3(.32, .46, .30), .55 * smoothstep(.45, .75, fbm(q * 1.7 + s * 9.))); h = (sqrt(clamp(1. - r * r / (wob * wob * .86), 0., 1.)) + .25 * fbm(q * 3. + s * 7.)) * R * .5; }
  else if (kind == 2) { vec2 p = q + vec2(0., .82); float a = atan(p.x, p.y), l = length(p) / 1.62; float rib = .5 + .5 * cos(a * 17.); c = mix(mix(vec3(.98, .72, .56), vec3(.93, .42, .34), fract(s * 3.7)), vec3(1., .94, .86), .35 + .45 * rib); c *= .86 + .18 * sin(l * 26. + s * 9.); h = (.55 * sin(clamp(l, 0., 1.) * 2.7) + .10 * rib) * R * .55; }
  else if (kind == 3) { c = mix(vec3(.95, .34, .12), vec3(1., .60, .28), smoothstep(.35, 0., in_)) ; float b = step(.62, vnoise(q * 13. + s * 9.)); c = mix(c, vec3(1., .85, .62), b * .55); h = pow(clamp(in_ * 3.4, 0., 1.), .6) * R * .26; }
  else { float y = q.y * .5 + .5, w = sin(y * 40. + q.x * 2.); c = mix(vec3(.96, .88, .74), vec3(.70, .44, .28), smoothstep(-.2, .9, w) * .7); h = sqrt(clamp(1. - pow(abs(q.x) / (.94 * (1. - y) + .05), 2.), 0., 1.)) * k.z * (.9 - .5 * y) + w * .5; }
  col = vec4(c, cov); hgt = vec4(h + 18., 0., 0., cov); ${ONE} }`;
/* slopes, hollows and how deep the water is over each spot */
const RELIEF = `${GLSL.hash}${GLSL.noise}uniform sampler2D tA, tH; uniform float pr; uniform vec2 win;
void main(){ vec2 e = 1. / vec2(textureSize(tH, 0)), u = gl_FragCoord.xy * e, p = gl_FragCoord.xy / pr; float s = pr * 1.3, h = texture(tH, u).x;
  vec2 g = vec2(texture(tH, u + vec2(e.x * s, 0)).x - texture(tH, u - vec2(e.x * s, 0)).x, texture(tH, u + vec2(0, e.y * s)).x - texture(tH, u - vec2(0, e.y * s)).x) / 2.6; float oc = 0.;
  for (int i = 0; i < 12; i++) { float a = float(i) * 2.4, r = (3. + float(i) * 1.1) * pr; oc += clamp((texture(tH, u + vec2(cos(a), sin(a)) * r * e).x - h) / (r / pr) - .12, 0., 1.); }
  float dip = clamp(-.10 + 1.02 * u.x + .62 * u.y + .95 * (fbm(p * .0019 + 2.) - .5), .10, 1.55);
  o = vec4(clamp(g * .32 + .5, 0., 1.), clamp(1. - oc * .15, 0., 1.), dip / 1.6); }`;

/* ---------------------------------------------------------------- light under water, shared by everything that swims */
const LIGHT = `uniform sampler2D tN; uniform vec2 win; uniform float gloom;
const vec3 SUN = vec3(-.36, .46, .81);
float net(vec2 p, float b){ return min(textureLod(tN, p / win, b).x, 7.); }
/* colour that is left after d of water, and the blue-green that comes in */
vec3 deep(vec3 c, float d){ vec3 t = exp(-vec3(1.02, .115, .13) * d); return c * t + vec3(.0, .275, .37) * (1. - exp(-d * .62)) * mix(1., .55, gloom); }
vec3 sand(vec3 c, vec3 n, float ao, float d, float sh, vec3 k){ float dl = max(dot(n, SUN), 0.) / SUN.z; vec3 sun = mix(vec3(1.), k, .74 * mix(1., .35, gloom)); c = mix(c, vec3(dot(c, vec3(.4, .45, .15))) * vec3(1.10, 1.09, 1.02), smoothstep(.12, .85, d) * .80);
  vec3 e = mix(vec3(.47, .42, .34), vec3(.31, .44, .49), smoothstep(.08, .75, d)) * ao * mix(.62, 1., sh) + vec3(.80, .74, .63) * dl * sun * mix(.04, 1., sh) * mix(ao, 1., .5) * mix(1., .5, gloom); return deep(c * e, d); }
vec3 rainbow(vec2 p){ vec2 d = vec2(1.5, -1.1); return vec3(net(p + d, 0.), net(p, 0.), net(p - d, 0.)); }`;

const FLOOR = `${GLSL.hash}${LIGHT}uniform sampler2D tA, tR, tS;
void main(){ vec2 u = gl_FragCoord.xy / vec2(textureSize(tA, 0)); vec2 f = gl_FragCoord.xy / SCENE, p = f * win; vec4 r = texture(tR, f); vec3 c = texture(tA, f).rgb; c *= c * .35 + .65;
  vec2 g = (r.xy - .5) / .32; o = vec4(sand(c, normalize(vec3(-g, 1.)), r.z, r.w * 1.6, 1. - texture(tS, f).x, rainbow(p)), 1.); }`;

/* ---------------------------------------------------------------- the ray */
const BODY = `
uniform float phase, beat, flap, bank, turn, bend, S, alt, shade; uniform vec4 pose; uniform vec2 win; uniform vec2 sun; uniform vec4 part;
float half_(float t){ float q = t < .45 ? (.45 - t) / .45 : (t - .45) / .55; return 1.0 * pow(max(1. - pow(q, t < .45 ? 2.05 : 1.85), 0.), t < .45 ? .76 : .80); }
vec3 skin(float u, float t){
  float w = half_(t), a = abs(u), s = u < 0. ? -1. : 1.; float A = beat * (1. + s * turn * .55) * smoothstep(-.02, .42, t) * mix(1., .35, smoothstep(.74, 1., t));
  float both = flap * pow(a, 1.5) * sin(6.2832 * (t * .30 - phase * .5));
  // t: snout to tail, a: spine to wing tip
  float late = 6.2832 * (t * 1.42 + a * .16 - phase);
  float more = pow(a, 1.75);
  float wave = A * more * sin(late) + both;
  float x = u * w * (1. - .34 * (sqrt(wave * wave + .006) - .077) * a), y = .95 - 1.88 * t + A * .13 * more * cos(late) * smoothstep(1., .72, t);
  float z = .20 * pow(max(1. - u * u, 0.), 1.15) * pow(sin(3.1416 * clamp(t * .97 + .02, 0., 1.)), .8) + .05 * exp(-(pow((a * w - .19) / .075, 2.) + pow((t - .235) / .055, 2.))) + wave + u * w * bank * .42; return vec3(x, y, z); }
/* body space to the page: bent along the spine, turned to its heading, a little larger where it rises towards you */
vec2 place(vec3 v){ float b = bend * min(v.y, 0.); vec2 p = vec2(v.x * cos(b) - v.y * sin(b), v.x * sin(b) + v.y * cos(b)); p *= S * (1. + v.z * .27); return pose.xy + vec2(p.x * pose.w + p.y * pose.z, -p.x * pose.z + p.y * pose.w); }`;
const RAY_V = `layout(location=0) in vec2 a; ${BODY} out vec3 nrm; out vec2 at; out vec2 ut; out vec2 world; out float up;
void main(){
  vec3 v = skin(a.x, a.y); const float e = .012; float u1 = clamp(a.x + e, -1., 1.), u0 = clamp(a.x - e, -1., 1.), t1 = min(a.y + e, 1.), t0 = max(a.y - e, 0.);
  vec3 du = skin(u1, a.y) - skin(u0, a.y), dt = skin(a.x, t0) - skin(a.x, t1); nrm = normalize(cross(du, dt) + vec3(0., 0., 1e-5)); if (nrm.z < 0.) nrm = -nrm; nrm = vec3(nrm.x * pose.w + nrm.y * pose.z, -nrm.x * pose.z + nrm.y * pose.w, nrm.z);
  if (part.z > 0.) { v = vec3(v.x * part.z, v.y * part.w + part.y, v.z * .3); } at = vec2(a.x * half_(a.y), v.y); ut = a; up = v.z; world = place(v); if (shade > .5) world += sun * (alt + v.z * S / 290.); gl_Position = vec4(world / win * 2. - 1., 0., 1.); }`;
const RAY_F = `${GLSL.hash}${GLSL.noise}${LIGHT} uniform sampler2D tA, tR; uniform float shade, alt, bury; uniform vec4 part; in vec3 nrm; in vec2 at; in vec2 ut; in vec2 world; in float up;
void main(){
  float a = abs(ut.x), aa = fwidth(ut.x) * 1.2, edge = smoothstep(1., 1. - aa - 1e-4, a) * smoothstep(0., .006, ut.y) * smoothstep(1., .994, ut.y);
  if (shade > .5) { o = vec4(edge * (1. - bury * .8), 0., 0., edge); return; }
  vec2 q = at; float mott = fbm(q * 5. + 3.) * .6 + vnoise(q * 34.) * .4; vec3 c = mix(vec3(.25, .115, .018), vec3(.80, .47, .10), smoothstep(.12, 1., a * .92 + .34 * abs(ut.y - .45))); c *= .70 + .60 * mott;
  /* the blue spots */
  float s = 0., rim = 0.; vec2 g = q * 6.4, i = floor(g); for (int k = 0; k < 9; k++) { vec2 n = i + vec2(k % 3, k / 3) - 1., h = hash22(n + 7.); float r = mix(.17, .36, h.x) * smoothstep(1.02, .72, a) * step(.10, fract(h.y * 7.7)), d = length(g - n - .18 - .64 * h.yx); s = max(s, smoothstep(r, r - .09, d)); rim = max(rim, smoothstep(r + .16, r + .02, d) * step(.05, r)); }
  float keep = smoothstep(.10, .16, length((q - vec2(sign(q.x) * .19, .50)) * vec2(1., .8))) * smoothstep(.0, .03, 1. - a); s *= keep; rim *= keep; c = mix(c, vec3(.10, .055, .02), rim * .55); c = mix(c, vec3(.010, .30, 1.) * (1. + .5 * vnoise(q * 20.)), s);
  c = mix(c, vec3(.90, .74, .42), smoothstep(.90, 1., a) * .55);                                                                    // thin pale margin
  if (part.z > 0.) c = mix(vec3(.46, .27, .07), vec3(.02, .32, .95), smoothstep(.10, .05, abs(a - .84)));
  /* eyes, and the breathing holes behind them */
  float eyes = 0., pup = 0.; if (part.z == 0.) { vec2 e = vec2(abs(q.x) - .19, q.y - .50), sp = vec2(abs(q.x) - .185, q.y - .375); eyes = smoothstep(.066, .058, length(e * vec2(1., .82))); pup = smoothstep(.032, .026, length((e - vec2(.012, .004)) * vec2(1.5, .8))); c = mix(c, vec3(.95, .66, .16), eyes); c = mix(c, vec3(.012), pup); c = mix(c, vec3(.03, .02, .01), smoothstep(.038, .026, length(sp * vec2(1., 1.5)))); c = mix(c, vec3(1.), smoothstep(.014, .009, length(e - vec2(-.012, .018)))); }
  vec3 n = normalize(vec3(nrm.xy * 2.1, nrm.z)); float dl = max(dot(n, SUN), 0.) / SUN.z, k = net(world, .4), d = texture(tR, world / win).w * 1.6 * (1. - alt * .78);
  vec3 h = normalize(SUN + vec3(0, 0, 1)); float sp = pow(max(dot(n, h), 0.), 46.); vec3 e = vec3(.30, .36, .38) + vec3(.98, .88, .70) * dl * mix(1., k, .50 * (1. - .6 * gloom)) * mix(1., .55, gloom);
  c = c * e + (sp * .32 * mix(.5, 1.2, min(k, 2.) * .5) + .10 * smoothstep(.75, .2, n.z)) * vec3(.85, .98, 1.) * (1. - eyes * .6); c = deep(c, d * .42);
  if (bury > .001) { vec4 r = texture(tR, world / win); vec3 lay = texture(tA, world / win).rgb; lay *= lay * .35 + .65; lay = sand(lay, normalize(vec3(nrm.xy * 1.7 * smoothstep(1., .85, a) - (r.xy - .5) / .32, 1.)), r.z * (1. - .30 * smoothstep(.12, .0, abs(a - .93))), r.w * 1.6, 1., rainbow(world)); float cv = clamp(bury * 1.7 - .5 * (vnoise(q * 9.) * .6 + vnoise(q * 26.) * .4) - .05, 0., 1.) * (1. - max(eyes, pup) * .92); c = mix(c, lay, smoothstep(.15, .75, cv)); edge *= mix(1., smoothstep(1., .80, a), bury); }
  o = vec4(c, 1.) * edge; }`;
const TAIL_V = `uniform vec4 nodes[${NODES}]; uniform float S, shade, alt; uniform vec2 win, sun; out vec2 k; out vec2 world; out vec3 nrm;
void main(){ int i = gl_VertexID >> 1; float s = float(gl_VertexID & 1) * 2. - 1., t = float(i) / ${NODES - 1}.; vec4 n = nodes[i]; float w = S * (mix(.060, .010, pow(t, .55)) + .020 * smoothstep(.45, .7, t) * smoothstep(1., .82, t)); vec2 side = vec2(-n.w, n.z);
  k = vec2(s, t); world = n.xy + side * s * w; nrm = vec3(side * s * .8, .6); if (shade > .5) world += sun * alt; gl_Position = vec4(world / win * 2. - 1., 0., 1.); }`;
const TAIL_F = `${LIGHT} uniform sampler2D tR; uniform float shade, alt, bury; in vec2 k; in vec2 world; in vec3 nrm;
void main(){ float a = abs(k.x), e = smoothstep(1., 1. - fwidth(k.x) * 1.3, a) * smoothstep(1., .985, k.y) * (1. - bury * .85); if (shade > .5) { o = vec4(e * .9, 0., 0., e); return; }
  vec3 c = mix(vec3(.45, .29, .085), vec3(.015, .30, .95), smoothstep(.34, .52, a) * smoothstep(.98, .72, a)); c = mix(c, vec3(.93, .95, .98), smoothstep(.93, .97, k.y)); vec3 n = normalize(nrm * vec3(a, a, 1.)); float dl = max(dot(n, SUN), 0.) / SUN.z; c = c * (vec3(.42, .5, .52) + vec3(.8, .74, .62) * dl * mix(1., net(world, 1.2), .5)) + .10 * pow(1. - a, 6.);
  float d = texture(tR, world / win).w * 1.6 * (1. - alt * .78); o = vec4(deep(c, d * .8), 1.) * e; }`;

/* ---------------------------------------------------------------- fish, weed, crumbs, clouds of sand */
const FISH_V = `layout(location=0) in vec4 a; layout(location=1) in vec4 b; uniform vec2 win, sun; uniform float shade; out vec2 k; out vec2 world; flat out vec3 f;
void main(){ int i = gl_VertexID >> 1; float t = float(i) / 9., s = float(gl_VertexID & 1) * 2. - 1., L = b.x; vec2 h = vec2(cos(a.z), sin(a.z)), n = vec2(-h.y, h.x);
  float y = .5 - t, sw = (t * t * .20 + .012) * sin(b.y - t * 4.2) * (1. + b.w); world = a.xy + h * y * L + n * (sw + s * .19) * L; k = vec2(s * .19, t); f = vec3(a.w, b.z, b.w); if (shade > .5) world += sun * a.w; gl_Position = vec4(world / win * 2. - 1., 0., 1.); }`;
const FISH_F = `${LIGHT} uniform sampler2D tR; uniform float shade; in vec2 k; in vec2 world; flat in vec3 f;
void main(){ float t = k.y, x = abs(k.x), w = t < .78 ? .118 * pow(sin(3.1416 * pow(clamp(t / .80, 0., 1.), .62)), .72) + .010 : .0; float fin = t > .74 ? .018 + (t - .74) * .52 : 0.; float inn = t > .90 ? .0 + (t - .90) * 1.15 : -1.; float pec = .075 * smoothstep(.10, 0., abs(t - .36 - x * .5)) ; w = max(max(w, fin), 0.); float aa = fwidth(k.x) * 1.1 + .001;
  float e = smoothstep(aa, -aa, x - w) * smoothstep(-aa, aa, x - inn) * smoothstep(1., .985, t); float p = smoothstep(aa, -aa, x - .16 + abs(t - .40) * 1.1) * step(.30, t) * step(t, .52) * .55; float al = max(e, p); if (al < .01) discard; if (shade > .5) { o = vec4(al * .8, 0., 0., al); return; }
  vec3 c = mix(vec3(1., .70, .05), vec3(1., .86, .22), smoothstep(.03, .11, x)); float bar = smoothstep(.28, .36, abs(fract(t * 5.6 + .10) - .5)) * step(t, .74) * step(.12, t); c = mix(c, vec3(.05, .05, .07), bar * .82); c = mix(c, vec3(.02), smoothstep(.022, .014, length(vec2(x - .062, t - .10)))); c = mix(c, vec3(1., .93, .55), step(.74, t) * .6);
  float dl = .75 + .5 * (1. - x / .13); c = c * (vec3(.40, .48, .5) + vec3(.78, .72, .60) * dl * mix(1., net(world, 1.5), .5)) + .22 * smoothstep(.03, .0, x) * step(t, .7); float d = texture(tR, world / win).w * 1.6 * (1. - f.x * .8); o = vec4(deep(c, d * .75), 1.) * al; }`;
const WEED_V = `layout(location=0) in vec4 a; layout(location=1) in vec4 b; uniform vec2 win, sun; uniform float shade, t; uniform vec4 pose; out vec2 k; out vec2 world; flat out float hue;
void main(){ int i = gl_VertexID >> 1; float q = float(i) / 11., s = float(gl_VertexID & 1) * 2. - 1.; float L = b.x, an = a.z + .30 * sin(t * .8 + a.w) + .16 * sin(t * 1.7 + a.w * 2.3); vec2 away = a.xy - pose.xy; float near = exp(-dot(away, away) / 32000.);
  float c = b.w + .55 * sin(t * 1.05 + a.w - q * 2.4) * q; vec2 h = vec2(cos(an), sin(an)), n = vec2(-h.y, h.x); vec2 p = a.xy + (h * q * (1. - .22 * c * c * q) + n * c * q * q * .5) * L + normalize(away + .01) * near * 46. * q * q; vec2 d = normalize(h + n * c * q); vec2 sd = vec2(-d.y, d.x);
  float w = b.y * (1. - pow(q, 3.)) * (.55 + .45 * abs(sin(q * 3. + a.w))); world = p + sd * s * w; if (shade > .5) world += sun * q * .30; k = vec2(s, q); hue = b.z; gl_Position = vec4(world / win * 2. - 1., 0., 1.); }`;
const WEED_F = `${LIGHT} uniform sampler2D tR; uniform float shade; in vec2 k; in vec2 world; flat in float hue;
void main(){ float e = smoothstep(1., 1. - fwidth(k.x) * 1.4, abs(k.x)); if (shade > .5) { o = vec4(e * .55 * smoothstep(0., .2, k.y), 0., 0., e * .55); return; } vec3 c = mix(vec3(.03, .15, .07), vec3(.24, .50, .13), k.y * .8 + hue * .3); c *= 1. + .35 * smoothstep(.25, .0, abs(k.x)); c = c * (vec3(.42, .5, .5) + vec3(.8, .74, .6) * mix(1., net(world, 1.), .6)); float d = texture(tR, world / win).w * 1.6 * (1. - k.y * .25); o = vec4(deep(c, d), 1.) * e; }`;
const DOT_V = `layout(location=0) in vec4 a; layout(location=1) in vec4 b; uniform vec2 win, sun; uniform float shade, pr, sc; out vec2 q; flat out vec4 f; flat out vec2 world; void main(){ f = b; world = a.xy; vec2 p = a.xy + (shade > .5 ? sun * a.w : vec2(0.)); q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; gl_Position = vec4((p + q * a.z) / win * 2. - 1., 0., 1.); }`;
const DOT_F = `${GLSL.hash}${GLSL.noise}${LIGHT} uniform sampler2D tR; uniform float shade; in vec2 q; flat in vec4 f; flat in vec2 world;
void main(){ float r = length(q); if (r > 1.) discard; if (f.x > .5) { if (shade > .5) discard; vec2 u = q * (1.6 + f.z); float n = fbm(u * 1.7 + f.y * 40.) , a = smoothstep(1., .1, r + (n - .5) * 1.5) * smoothstep(.25, .75, n + .18) * f.w; vec3 c = deep(vec3(1., .84, .55) * (.66 + .62 * n), texture(tR, world / win).w * .8); o = vec4(c, 1.) * a; return; }
  float e = smoothstep(1., .72, r + .16 * sin(atan(q.y, q.x) * 3. + f.y * 40.)); if (shade > .5) { o = vec4(e * .7, 0., 0., e); return; } vec3 c = mix(vec3(1., .30, .16), vec3(1., .62, .42), fract(f.y * 9.)) * (.65 + .6 * clamp(.5 + .5 * dot(q, vec2(-.6, .8)), 0., 1.)) * (.6 + .5 * net(world, 1.5)); o = vec4(deep(c, texture(tR, world / win).w * 1.6 * (1. - f.w * .9)), 1.) * e; }`;

const BLUR = `uniform sampler2D tX; uniform vec2 d; void main(){ vec2 u = gl_FragCoord.xy / vec2(textureSize(tX, 0)); float s = texture(tX, u).x * .2; for (int i = 1; i < 6; i++) { float w = exp(-float(i * i) * .10) * .2; s += w * (texture(tX, u + d * float(i)).x + texture(tX, u - d * float(i)).x); } o = vec4(s / 1.0, 0., 0., 1.); }`;

/* ---------------------------------------------------------------- the surface, last of all */
const TOP = `${GLSL.hash}${GLSL.noise}${GLSL.tone}${WIN} uniform sampler2D tX, tG; uniform float pr, bend, t, gloom, wind;
uniform vec4 words;
float box(vec2 p, vec2 a, vec2 b){ vec2 d = max(a - p, p - b); return smoothstep(46., -10., max(d.x, d.y)); }
void main(){ vec2 p = gl_FragCoord.xy / pr; vec4 s = texture(tG, fuv(p)); vec2 g = s.xy + s.zw; vec2 q = g * bend; vec2 px = 1. / win; vec2 u = p / win; vec3 c;
  float l = length(q); q *= 46. / (46. + l); c.r = texture(tX, clamp(u + q * .965 * px, .001, .999)).r; c.g = texture(tX, clamp(u + q * px, .001, .999)).g; c.b = texture(tX, clamp(u + q * 1.035 * px, .001, .999)).b;
  /* small chop that only the reflections see */
  vec2 k = p * .085; vec2 mic = vec2(vnoise(k + vec2(t * .9, t * .3)) - vnoise(k + vec2(3.1 - t * .7, 5.)), vnoise(k.yx + vec2(8. - t * .8, t * .5)) - vnoise(k.yx * 1.1 + vec2(t, 2.))) * .16 * wind; vec2 f = g + mic;
  vec3 n = normalize(vec3(-f, 1.)), v = vec3(0, 0, 1); float sky = .5 + .5 * n.y; c = mix(c, vec3(.80, .95, 1.), clamp(.028 + 1.15 * dot(f, f) * (.4 + .6 * sky), 0., .42) * mix(1., 1.3, gloom)); c += max(dot(g, vec2(.36, -.46)) - .05, 0.) * .42 * vec3(.9, 1., 1.) * (1. - gloom);
  vec2 want = vec2(.082, -.105), dv = s.xy + mic * .10 - want; float a = exp(-dot(dv, dv) / .00022); c += a * 1.5 * vec3(1., .99, .95) * (1. - gloom);
  c *= mix(vec3(1.), vec3(.80, .88, .93), gloom);
  float v_ = words.x < 0. ? 0. : max(box(p, vec2(0.), words.xy), max(box(p, vec2(win.x - 330., win.y - 62.), win + 60.), box(p, vec2(win.x - 170., 0.), vec2(win.x + 60., 92.)))), lm = dot(c, vec3(.22, .70, .08)); c = mix(c, c * .35 + vec3(.40, .56, .50), v_ * smoothstep(.52, .16, lm));      // dark things under the words turn pale
  c = clamp(c, 0., 1.); c = mix(c, c * c * (3. - 2. * c), .22); c = clamp(mix(vec3(dot(c, vec3(.25, .66, .09))), c, 1.14), 0., 1.); o = vec4(srgb(c), 1.); }`;

window.__ready = false;
start(async () => {
  const { ui, sound, hint } = room(); if (matchMedia('(pointer: coarse)').matches) hint('Move through the water. Tap to feed.');
  const stage = new Stage({ dpr: 2, budget: 2.6, min: 0.5 }), P = stage.pointer, gl = context(stage.canvas), rand = rng(29), rnd = (a, b) => a + (b - a) * rand();
  stage.canvas.setAttribute('role', 'img'); stage.canvas.setAttribute('aria-label', 'A shallow turquoise lagoon from above. A stingray with blue spots glides over the sand, where the letters RAY are laid out in white pebbles.');
  stage.autoAfter = 80;
  const P_ = { ripple: new Program(gl, RIPPLE), slope: new Program(gl, SLOPE), net: new Program(gl, NET_F, NET_V), sand: new Program(gl, SAND), thing: new Program(gl, THING_F, THING_V), relief: new Program(gl, RELIEF), floor: new Program(gl, FLOOR.replace('uniform sampler2D tA, tR, tS;', 'uniform sampler2D tA, tR, tS; uniform vec2 px;').replace('vec2 u = gl_FragCoord.xy / vec2(textureSize(tA, 0)); vec2 f = gl_FragCoord.xy / SCENE', 'vec2 f = gl_FragCoord.xy * px')), ray: new Program(gl, RAY_F, RAY_V), tail: new Program(gl, TAIL_F, TAIL_V), fish: new Program(gl, FISH_F, FISH_V), weed: new Program(gl, WEED_F, WEED_V), dot: new Program(gl, DOT_F, DOT_V), blur: new Program(gl, BLUR), top: new Program(gl, TOP) };
  /* the sea floor is painted before the clock starts, so wait here until every shader is there: the page stays alive meanwhile */
  const cv = stage.canvas, done = warming(); let veil = () => { cv.style.visibility = ''; done(); window.__ready = true; veil = null; if (!CAP && !calm()) cv.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: 'ease-out' }); }; cv.style.visibility = 'hidden';
  await warm();

  /* ---- geometry */
  const none = gl.createVertexArray();
  const cols = 65, rows = 65, mesh = gl.createVertexArray(); let meshN;
  { const v = [], ix = []; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const u = i / (cols - 1) * 2 - 1; v.push(Math.sign(u) * Math.abs(u) ** 0.85, 0.5 - 0.5 * Math.cos(Math.PI * j / (rows - 1))); if (i && j) { const a = j * cols + i; ix.push(a, a - 1, a - cols, a - 1, a - cols - 1, a - cols); } }
    gl.bindVertexArray(mesh); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW); meshN = ix.length; }
  /** a pile of instances, eight numbers each */
  const pile = (max) => { const vao = gl.createVertexArray(), buf = gl.createBuffer(), data = new Float32Array(max * 8); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW); for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null);
    return { data, n: 0, max, clear() { this.n = 0; }, add(...v) { if (this.n < max) data.set(v, this.n++ * 8); }, send() { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, this.n * 8); }, draw(verts) { if (!this.n) return; gl.bindVertexArray(vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, verts, this.n); } }; };
  const things = pile(900), weeds = pile(140), fishes = pile(FISH), low = pile(120), grid = { vao: gl.createVertexArray(), buf: gl.createBuffer(), n: 0 };

  /* ---- the place */
  let W = 0, H = 0, S = 160, small = false, cell = 3.2, m = 64, tW, tW2, tG, tN, tA, tH, tR, tX, tS, tS2, size = [1, 1], lay = null;
  const depthAt = () => 1;
  function pebbles() {
    things.clear(); const word = 'RAY', k = small ? W * 0.80 / 312 : Math.min(W * 0.50 / 312, H * 0.0030), cx = W * 0.5, cy = H * (small ? 0.585 : 0.545), pen = document.createElement('canvas').getContext('2d'), gap = 12, total = [...word].reduce((s, c) => s + GLYPHS[c].w, 0) + gap * 2; let x0 = -total / 2; const all = [];
    lay = { x: cx, y: cy, w: total * k, h: 100 * k };
    for (const ch of word) {
      const g = GLYPHS[ch], path = new Path2D(g.d), put = [], inside = (x, y, r) => { for (let i = 0; i < 8; i++) if (!pen.isPointInPath(path, x + Math.cos(i * 0.785) * r, y + Math.sin(i * 0.785) * r)) return false; return true; };
      for (let t = 0; t < 5200; t++) { const r = (t < 700 ? rnd(4.4, 5.6) : t < 2400 ? rnd(3.2, 4.4) : rnd(1.9, 3)), x = rnd(0, g.w), y = rnd(0, 100); if (!inside(x, y, r * 0.80) || put.some((p) => Math.hypot(p[0] - x, p[1] - y) < (p[2] + r) * 0.93)) continue; put.push([x, y, r]); }
      for (const [x, y, r] of put) all.push([cx + (x0 + x) * k, cy + (50 - y) * k, rnd(0, 6.28), 0, r * k * rnd(0.98, 1.16), r * k * rnd(0.84, 1), rand(), 0]);
      x0 += g.w + gap;
    }
    /* what the sea left around them */
    const free = (x, y, r) => !(Math.abs(x - cx) < total * k / 2 + r + 14 && Math.abs(y - cy) < 50 * k + r + 14) && !(x < (small ? 260 : 440) && y < (small ? 190 : 235)) && !(x > W - 270 && y < 96) && y < H - (small ? 180 : 96) && all.every((p) => p[3] === 0 || Math.hypot(p[0] - x, p[1] - y) > p[4] + r + 6);
    const scatter = (n, kind, a, b, ratio) => { for (let i = 0, t = 0; i < n && t < 400; t++) { const r = rnd(a, b), x = rnd(20, W - 20), y = rnd(30, H - 60); if (!free(x, y, r)) continue; all.push([x, y, kind === 4 ? rnd(0, 6.28) : rnd(0, 6.28), kind, r, r * rnd(ratio[0], ratio[1]), rand(), 0]); i++; } };
    const q = small ? 0.62 : 1; for (const [x, y] of beds) for (let i = 0; i < 5; i++) { const r = rnd(9, 30) * q, a = rnd(0, 6.28), d = rnd(6, 46) * q; all.push([x + Math.cos(a) * d, y + Math.sin(a) * d, rnd(0, 6.28), 1, r, r * rnd(0.7, 0.95), rand(), 0]); }
    scatter(small ? 5 : 11, 2, 11 * q, 19 * q, [0.9, 1]); scatter(small ? 2 : 3, 3, 24 * q, 33 * q, [1, 1]); scatter(small ? 5 : 11, 4, 4.4 * q, 6 * q, [2.8, 3.4]); scatter(small ? 30 : 70, 0, 2.4, 5, [0.7, 1]); scatter(small ? 5 : 10, 1, 6 * q, 13 * q, [0.75, 1]);
    for (const p of all) things.add(...p);
  }
  let beds = [];
  function plant() {
    beds = (small ? [[0.10, 0.74], [0.93, 0.66], [0.90, 0.40]] : [[0.075, 0.70], [0.935, 0.60], [0.865, 0.33], [0.215, 0.835], [0.70, 0.88]]).map(([x, y]) => [x * W, y * H]); weeds.clear(); const q = small ? 0.6 : 1;
    for (const [x, y] of beds) for (let i = 0; i < 24; i++) { const a = rnd(-0.9, 0.9) + (x > W / 2 ? 2.7 : 0.3) + (rand() < 0.25 ? rnd(-2, 2) : 0); weeds.add(x + rnd(-24, 24) * q, y + rnd(-20, 20) * q, a, rnd(0, 6.28), rnd(58, 142) * q, rnd(2.6, 5) * (small ? 0.8 : 1), rand(), rnd(-0.6, 0.6)); }
    weeds.send();
  }
  const free = (...t) => t.forEach((x) => x?.free?.());
  function build() {
    W = stage.w; H = stage.h; small = W < 720; S = clamp(Math.min(W, H) * 0.185, 74, 205); cell = small ? 2.6 : Math.max(3.2, Math.sqrt(W * H / 130000)); size = [Math.ceil((W + 2 * m) / cell), Math.ceil((H + 2 * m) / cell)];
    free(tW, tW2, tG, tN, tS, tS2, tA, tH, tR); const near = { filter: gl.NEAREST, format: 'rg16f' };
    tW = target(gl, ...size, { ...near, format: 'rgba16f' }); tW2 = target(gl, ...size, { ...near, format: 'rgba16f' }); tG = target(gl, ...size); tN = target(gl, Math.ceil(W * 0.95), Math.ceil(H * 0.95), { format: 'r16f', mip: true });
    tS = target(gl, Math.ceil(W / 2), Math.ceil(H / 2), { format: 'r8' }); tS2 = target(gl, tS.w, tS.h, { format: 'r8' });
    const ix = new Uint32Array((size[0] - 1) * (size[1] - 1) * 6); let k = 0; for (let j = 1; j < size[1]; j++) for (let i = 1; i < size[0]; i++) { const a = j * size[0] + i; ix[k++] = a; ix[k++] = a - 1; ix[k++] = a - size[0]; ix[k++] = a - 1; ix[k++] = a - size[0] - 1; ix[k++] = a - size[0]; }
    gl.bindVertexArray(grid.vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, grid.buf); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); gl.bindVertexArray(null); grid.n = k;
    plant(); pebbles(); things.send();
    /* paint the sea floor once */
    const q = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2.6e6 / (W * H))), w = Math.round(W * q), h = Math.round(H * q); tA = target(gl, w, h, { format: 'rgba8' }); tH = target(gl, w, h, { format: 'r16f' }); tR = target(gl, w, h, { format: 'rgba8' });
    for (const [part, to] of [[0, tA], [1, tH]]) { pass(gl, P_.sand, { pr: q, win: [W, H], part, five: 5 }, to); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); for (const under of [1, 0]) { P_.thing.use().set({ win: [W, H], under, pr: q, part, five: 5 }); things.draw(4); } gl.disable(gl.BLEND); }
    pass(gl, P_.relief, { tA, tH, pr: q, win: [W, H] }, tR);
  }

  /* ---- who lives here */
  const ray = { x: -200, y: 300, a: 0.5, sa: -0.25, v: 200, w: 0, alt: 0.42, ph: 0, beat: 0.14, flap: 0.05, bury: 0, orbit: 0, up: 0, asleep: false, still: 0 }, tail = [], school = [], crumbs = [], puffs = [];
  function settle() {
    ray.x = W * 0.12; ray.y = H * (small ? 0.62 : 0.60); ray.a = -0.25; tail.length = 0; for (let i = 0; i < NODES; i++) tail.push({ x: ray.x - Math.cos(ray.a) * (S * 0.9 + i * S * 0.088), y: ray.y - Math.sin(ray.a) * (S * 0.9 + i * S * 0.088), px: 0, py: 0 }); for (const n of tail) { n.px = n.x; n.py = n.y; }
    school.length = 0; for (let i = 0; i < (small ? 30 : FISH); i++) { const a = rnd(0, 6.28), d = rnd(1.3, 2.3) * S; school.push({ x: ray.x + Math.cos(a) * d, y: ray.y + Math.sin(a) * d, vx: 90, vy: 60, a: 0.6, z: rnd(0.35, 0.72), L: rnd(32, 50) * (small ? 0.66 : 1), ph: rnd(0, 9), s: rand(), dash: 0, side: rand() < 0.68 ? 1 : -1, far: rnd(1.12, 1.62) }); }
  }
  const drops = []; const plink = (x, y, r, a) => { if (drops.length < 40) drops.push([x, y, r, a]); };
  const feed = (x, y) => { for (let i = 0; i < 7; i++) crumbs.push({ x: x + rnd(-34, 34), y: y + rnd(-34, 34), z: 1 + i * 0.05, r: rnd(3.4, 5.2) * (small ? 0.85 : 1), s: rand(), age: 0 }); if (crumbs.length > 42) crumbs.splice(0, crumbs.length - 42); plink(x, y, small ? 17 : 25, 7); plop(x); };
  const dust = (x, y, n, sp, r) => { for (let i = 0; i < n && puffs.length < 70; i++) { const a = rnd(0, 6.28), v = rnd(0.2, 1) * sp; puffs.push({ x: x + Math.cos(a) * rnd(0, S * 0.7), y: y + Math.sin(a) * rnd(0, S * 0.7), vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: r * rnd(0.6, 1.2), t: 0, life: rnd(1.4, 2.8), s: rand() }); } };
  const near = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  function swim(dt, t) {
    const px = P.x, py = H - P.y, speed = Math.hypot(P.vx, P.vy), slow = calm() ? 0.55 : 1; ray.still = speed < 60 ? ray.still + dt : 0;
    /* what does it want? */
    let food = null, fd = 1e9; for (const c of crumbs) { const d = Math.hypot(c.x - ray.x, c.y - ray.y); if (d < fd) { fd = d; food = c; } }
    const sleepy = (P.user && P.idle > 24 || nap) && !food; const bx = W * (small ? 0.52 : 0.585), by = H * (small ? 0.375 : 0.215); if (sleepy && !ray.asleep && Math.hypot(bx - ray.x, by - ray.y) < S * 0.5 && ray.v < 120) ray.asleep = true; if (!sleepy && ray.asleep) { ray.asleep = false; if (ray.bury > 0.25) { ray.up = 1; dust(ray.x, ray.y, 26, 150, S * 0.55); ray.v = 340; ray.beat = 0.3; whoosh(1); for (const f of school) { const d = Math.hypot(f.x - ray.x, f.y - ray.y); if (d < S * 3) f.dash = 1; } hint('Move through the water. Click to feed.'); } }
    let tx = px, ty = py, want = 0, high = 0.44;
    if (ray.asleep) { want = 0; high = 0; tx = ray.x + Math.cos(ray.a) * 90; ty = ray.y + Math.sin(ray.a) * 90; }
    else if (sleepy) { tx = bx; ty = by; want = clamp(Math.hypot(bx - ray.x, by - ray.y) * 0.8 - S * 0.12, 16, 240); high = 0.24; }
    else if (food) { tx = food.x; ty = food.y; want = clamp(fd * 1.35, 70, 420); high = fd < S * 1.5 ? 0.12 : 0.34; if (fd < S * 0.62 && food.z < 0.34) { crumbs.splice(crumbs.indexOf(food), 1); dust(food.x, food.y, 2, 22, S * 0.2); gulp(food.x); } }
    else { const dx = px - ray.x, dy = py - ray.y, d = Math.hypot(dx, dy), R = S * 1.15; if (d < R * 1.7 && ray.still > 0.25) { ray.orbit += dt * 0.95; const a = Math.atan2(-dy, -dx) + 0.75; tx = px + Math.cos(a) * R; ty = py + Math.sin(a) * R; want = 165; high = 0.5; } else { want = clamp(d * 1.05, 90, 430); high = 0.40 + 0.16 * Math.min(1, d / 700); } }
    want *= slow; const M = S * 0.7; tx = clamp(tx, M, W - M); ty = clamp(ty, M * 0.9, H - M);
    const diff = near(Math.atan2(ty - ray.y, tx - ray.x) - ray.a), lim = 1.15 + 0.9 * Math.min(1, ray.v / 300) + 2.6 * ray.up; ray.up *= Math.exp(-dt * 0.9); ray.w += (clamp(diff * 2.1, -lim, lim) * (ray.asleep ? 0 : 1) - ray.w) * Math.min(1, dt * 2.6); ray.a += ray.w * dt; ray.v += (want * (1 - 0.35 * Math.min(1, Math.abs(diff))) - ray.v) * Math.min(1, dt * (want > ray.v ? 1.5 : sleepy ? 2.6 : 0.95));
    ray.x += Math.cos(ray.a) * ray.v * dt; ray.y += Math.sin(ray.a) * ray.v * dt; const out = (v, a, b) => v < a ? (a - v) : v > b ? b - v : 0; ray.x += out(ray.x, S * 0.62, W - S * 0.62) * Math.min(1, dt * 5); ray.y += out(ray.y, S * 0.72, H - S * 0.66) * Math.min(1, dt * 5); ray.alt += (high - ray.alt) * Math.min(1, dt * (ray.asleep ? 1.1 : 1.5));
    const dig = ray.asleep && ray.alt < 0.09 && ray.bury < 0.97; ray.bury += ((ray.asleep && ray.alt < 0.09 ? 1 : 0) - ray.bury) * Math.min(1, dt * (ray.asleep ? 0.62 : 7)); if (dig && rand() < dt * 13) { const a = rnd(0, 6.28); dust(ray.x + Math.cos(a) * S * 0.7, ray.y + Math.sin(a) * S * 0.6, 1, 34, S * 0.42); }
    ray.ph += dt * (dig ? 2.6 : 0.42 + ray.v * 0.0028) * (calm() ? 0.7 : 1); const beat = ray.asleep ? (dig ? 0.12 * (1 - ray.bury) + 0.02 : 0.004) : 0.17 + 0.11 * Math.min(1, ray.v / 380) + 0.05 * Math.min(1, Math.abs(ray.w)); ray.beat += (beat - ray.beat) * Math.min(1, dt * 3); ray.flap += ((ray.asleep ? 0 : 0.035 + 0.05 * Math.min(1, ray.v / 400)) - ray.flap) * Math.min(1, dt * 2);
    /* the tail is dragged along, joint by joint */
    const bend = ray.w * 0.30, b = -bend * 0.9, lx = 0.9 * Math.sin(b), ly = -0.9 * Math.cos(b), c = Math.cos(ray.a), s = Math.sin(ray.a), seg = S * 0.088; tail[0].x = ray.x + (lx * s + ly * c) * S; tail[0].y = ray.y + (-lx * c + ly * s) * S; let dx = Math.cos(ray.a - bend * 0.9), dy = Math.sin(ray.a - bend * 0.9);
    for (let i = 1; i < NODES; i++) { const n = tail[i], p = tail[i - 1], vx = (n.x - n.px) * 0.90, vy = (n.y - n.py) * 0.90; n.px = n.x; n.py = n.y; const k = i / NODES, wv = Math.sin(ray.ph * 3.2 - i * 0.34) * (0.22 + ray.v * 0.0016) * k * (ray.asleep ? 0.05 : 1); n.x += vx - dy * wv; n.y += vy + dx * wv; const ax = p.x - dx * seg, ay = p.y - dy * seg, st = 0.34 * (1 - k) ** 2 + 0.015; n.x += (ax - n.x) * st; n.y += (ay - n.y) * st; const was = Math.atan2(-dy, -dx), most = 0.05 + 0.17 * k, now = was + clamp(near(Math.atan2(n.y - p.y, n.x - p.x) - was), -most, most); dx = -Math.cos(now); dy = -Math.sin(now); n.x = p.x - dx * seg; n.y = p.y - dy * seg; }
    /* the school */
    ray.sa += near(ray.a - ray.sa) * Math.min(1, dt * 1.5);
    let mx = 0, my = 0, ax = 0, ay = 0; for (const f of school) { mx += f.x; my += f.y; ax += f.vx; ay += f.vy; } const n = school.length; mx /= n; my /= n; ax /= n; ay /= n; const fast = speed > 700 && !P.auto || (P.auto && speed > 1500);
    for (const f of school) {
      const ang = ray.sa + f.side * (1.9 + 0.35 * Math.sin(t * 0.21 + f.s * 6)), run = (f.s - 0.62) * 2.1, gx = ray.x + Math.cos(ang) * S * f.far + Math.cos(ray.sa) * S * run, gy = ray.y + Math.sin(ang) * S * f.far + Math.sin(ray.sa) * S * run; const lag = Math.hypot(gx - f.x, gy - f.y); let fx = (gx - f.x) * 2.3 + (ax - f.vx) * 1.1, fy = (gy - f.y) * 2.3 + (ay - f.vy) * 1.1;
      if (ray.asleep) { const o = t * 0.16 + f.s * 6.28; fx = (W * (0.5 + 0.3 * Math.cos(o)) - f.x) * 0.5; fy = (H * (0.55 + 0.26 * Math.sin(o)) - f.y) * 0.5; }
      const hc = Math.cos(f.a), hs = Math.sin(f.a); for (const g of school) { if (g === f) continue; const ex = f.x - g.x, ey = f.y - g.y, al = (ex * hc + ey * hs) * 0.62, ac = ey * hc - ex * hs, d2 = al * al + ac * ac, R = f.L * 0.92; if (d2 < R * R && d2 > 0) { const d = Math.sqrt(d2), k = (1 - d / R) * 1500; fx += ex / d * k; fy += ey / d * k; } }
      const rx = f.x - ray.x, ry = f.y - ray.y, rd = Math.hypot(rx, ry); if (rd < S * 1.22 && ray.bury < 0.5) { const k = (1.22 - rd / S) * 1900; fx += rx / rd * k; fy += ry / rd * k; }
      const hx = f.x - px, hy = f.y - py, hd = Math.hypot(hx, hy); if (hd < 230 && fast) { f.dash = 1; f.vx += hx / (hd + 1) * 900 * dt * 8; f.vy += hy / (hd + 1) * 900 * dt * 8; }
      for (const c of crumbs) if (c.z < 0.9 && c.z > 0.12) { const ex = c.x - f.x, ey = c.y - f.y, d = Math.hypot(ex, ey); if (d < 260) { fx += ex * 1.6; fy += ey * 1.6; if (d < 9) { c.r -= 0.8; if (c.r < 2) c.z = -9; f.dash = Math.max(f.dash, 0.4); } break; } }
      const mg = 26; if (f.x < mg) fx += (mg - f.x) * 9; if (f.x > W - mg) fx += (W - mg - f.x) * 9; if (f.y < mg) fy += (mg - f.y) * 9; if (f.y > H - mg) fy += (H - mg - f.y) * 9;
      f.vx += clamp(fx, -1500, 1500) * dt; f.vy += clamp(fy, -1500, 1500) * dt; f.dash *= Math.exp(-dt * 1.3); const top = (110 + ray.v * 0.62 + 50 * f.s + Math.min(330, lag * 0.9)) * slow + f.dash * 480, sp = Math.hypot(f.vx, f.vy) || 1, lo = 46 * slow; const q = sp > top ? lerp(sp, top, Math.min(1, dt * 7)) : sp < lo ? lo : sp; f.vx *= q / sp; f.vy *= q / sp; f.x += f.vx * dt; f.y += f.vy * dt; const da = near(Math.atan2(f.vy, f.vx) - f.a); f.a += da * Math.min(1, dt * 9); f.ph += dt * (7 + q * 0.075);
    }
    for (let i = crumbs.length - 1; i >= 0; i--) { const c = crumbs[i]; c.age += dt; c.z = c.z < -1 ? -9 : Math.max(0.02, c.z - dt * 0.36); c.x += Math.sin(c.age * 3 + c.s * 9) * 9 * dt * (c.z > 0.03 ? 1 : 0); if (c.z < -1 || c.age > 26) crumbs.splice(i, 1); }
    for (let i = puffs.length - 1; i >= 0; i--) { const p = puffs[i]; p.t += dt / p.life; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= Math.exp(-dt * 1.6); p.vy *= Math.exp(-dt * 1.6); if (p.t >= 1) puffs.splice(i, 1); }
    if (ray.alt > 0.3 && ray.v > 260 && rand() < dt * 5) plink(ray.x + Math.sin(ray.a) * S * 0.9 * (rand() < 0.5 ? -1 : 1), ray.y - Math.cos(ray.a) * S * 0.9 * (rand() < 0.5 ? -1 : 1), 22, 0.9);
  }

  /* ---- drawing */
  const bare = document.documentElement.classList.contains('clean');
  let raining = false, gloom = 0, nap = false, acc = 0, lx = null, ly = 0;
  const into = (t) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(0, 0, t ? t.w : gl.drawingBufferWidth, t ? t.h : gl.drawingBufferHeight); };
  function water(dt, t) {
    acc = Math.min(acc + dt, 4 / 120); const x = P.x, y = H - P.y; if (lx === null || (P.user && P.idle > 1)) { lx = x; ly = y; }
    const touching = P.auto || P.inside || P.down, gone = Math.hypot(x - lx, y - ly), n = Math.floor(acc * 120 + 1e-6); if (!n) return; acc -= n / 120;
    if (raining) { const c = (small ? 0.9 : 2.2) * n; for (let i = 0; i < c; i++) if (rand() < c / Math.ceil(c)) plink(rnd(-20, W + 20), rnd(-20, H + 20), rnd(5, 8), rnd(2, 4.6)); }
    for (let i = 0; i < n; i++) {
      const list = drops.splice(0, 14), u = new Float32Array(56); list.forEach((d, k) => u.set([d[0] + m, d[1] + m, d[2], d[3]], k * 4)); const a = i / n, b = (i + 1) / n;
      pass(gl, P_.ripple, { tW, cell, drop: u, drops: list.length, seg: [lerp(lx, x, a) + m, lerp(ly, y, a) + m, lerp(lx, x, b) + m, lerp(ly, y, b) + m], brush: [small ? 18 : 25, touching && gone > 0.05 ? -Math.min(0.62, gone / n * 0.05) * (P.down ? 1.5 : 1) * (calm() ? 0.5 : 1) : 0] }, tW2); [tW, tW2] = [tW2, tW];
    }
    lx = x; ly = y;
  }
  function draw(t) {
    const win = [W, H], slow = calm() ? 0.45 : 1, bend = DEEP * 0.25, wind = (0.68 + 0.07 * Math.sin(t * 0.13)) * (calm() ? 0.85 : 1) * (1 - 0.35 * gloom);
    if (!tX || tX.w !== gl.drawingBufferWidth || tX.h !== gl.drawingBufferHeight) { tX?.free(); tX = target(gl, gl.drawingBufferWidth, gl.drawingBufferHeight); }
    pass(gl, P_.slope, { tW, cell, t: t * slow, wind, m, zoom: small ? 1.5 : 1 }, tG);
    into(tN); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(grid.vao); P_.net.use().set({ tG, win, cell, m, bend: bend * 1.12, far: small ? 230 : 330, size }); gl.drawElements(gl.TRIANGLES, grid.n, gl.UNSIGNED_INT, 0); gl.bindTexture(gl.TEXTURE_2D, tN.tex); gl.generateMipmap(gl.TEXTURE_2D);
    const sun = [0.36 / 0.81 * DEEP * 0.82, -0.46 / 0.81 * DEEP * 0.82], nodes = new Float32Array(NODES * 4); tail.forEach((n, i) => { const a = tail[Math.max(0, i - 1)], b = tail[Math.min(NODES - 1, i + 1)], ex = b.x - a.x, ey = b.y - a.y, L = Math.hypot(ex, ey) || 1; nodes.set([n.x, n.y, ex / L, ey / L], i * 4); });
    fishes.clear(); for (const f of school) fishes.add(f.x, f.y, f.a, f.z, f.L, f.ph, f.s, f.dash); fishes.send();
    low.clear(); for (const c of crumbs) if (c.z > -1) low.add(c.x, c.y, c.r, Math.min(1, c.z), 0, c.s, 0, Math.min(1, c.z)); for (const p of puffs) { const a = Math.min(1, p.t * 7) * (1 - p.t) ** 1.6; low.add(p.x, p.y, p.r * (0.6 + p.t * 1.7), 0, 1, p.s, p.t, a * 0.62); } low.send();
    const body = { win, sun, S, alt: ray.alt, bury: ray.bury, phase: ray.ph, beat: ray.beat, flap: ray.flap, bank: ray.w * 0.42, turn: clamp(ray.w * 0.8, -1, 1), bend: ray.w * 0.30, pose: [ray.x, ray.y, Math.cos(ray.a), Math.sin(ray.a)], nodes }, light = { tN, tR, tA, gloom, win, sun, t: t * slow, pose: [ray.x, ray.y, 0, 0] };
    const scene = (shade) => {
      P_.weed.use().set({ ...light, shade }); weeds.draw(24); P_.dot.use().set({ ...light, shade }); low.draw(4);
      gl.bindVertexArray(none); P_.tail.use().set({ ...light, ...body, shade }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, NODES * 2);
      gl.bindVertexArray(mesh); P_.ray.use().set({ ...light, ...body, shade, part: [0, -0.80, 0.30, 0.26] }); gl.drawElements(gl.TRIANGLES, meshN, gl.UNSIGNED_SHORT, 0); P_.ray.set({ part: [0, 0, 0, 0] }); gl.drawElements(gl.TRIANGLES, meshN, gl.UNSIGNED_SHORT, 0);
      P_.fish.use().set({ ...light, shade }); fishes.draw(20);
    };
    into(tS); gl.clear(gl.COLOR_BUFFER_BIT); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); scene(1); gl.disable(gl.BLEND); const r = (1.1 + ray.alt * 5.2) * (small ? 0.7 : 1); pass(gl, P_.blur, { tX: tS, d: [r / tS.w * 0.5, 0] }, tS2); pass(gl, P_.blur, { tX: tS2, d: [0, r / tS.h * 0.5] }, tS);
    pass(gl, P_.floor, { ...light, tS, px: [1 / tX.w, 1 / tX.h] }, tX); into(tX); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); scene(0); gl.disable(gl.BLEND);
    pass(gl, P_.top, { tX, tG, win, m, words: bare ? [-1, -1, 0, 0] : small ? [240, 178, 0, 0] : [430, 236, 0, 0], pr: stage.pr, bend, t: t * slow, gloom, wind });
  }

  /* ---- controls and sound */
  const feedB = el('button', { className: 'chip', type: 'button', onclick: () => feed(W * rnd(0.36, 0.66), H * rnd(0.40, 0.66)) }, 'Drop some food'), rainB = el('button', { className: 'chip', type: 'button', onclick: () => { raining = !raining; rainB.setAttribute('aria-pressed', raining); } }, 'Rain'); rainB.setAttribute('aria-pressed', 'false');
  ui.className = 'dock lagoon-dock'; ui.append(feedB, rainB);
  let sea = null, pour = null; const pan = (x) => clamp(x / W * 2 - 1, -1, 1) * 0.7;
  const plop = (x) => { if (!sound.on) return; sound.tone({ f: 380, to: 900, d: 0.12, g: 0.10, pan: pan(x), wet: 0.3 }); sound.noise({ d: 0.3, g: 0.07, f: 700, to: 300, q: 0.8, pan: pan(x), wet: 0.2 }); }, gulp = (x) => { if (sound.on) sound.tone({ f: 210, to: 90, type: 'sine', d: 0.14, g: 0.16, pan: pan(x), wet: 0.15 }); }, whoosh = (v) => { if (sound.on) sound.noise({ d: 0.9, a: 0.05, g: 0.16 * v, type: 'lowpass', f: 240, to: 900, q: 0.6, wet: 0.2 }); };
  function noises(t) { if (!sound.on) return; sea ||= sound.bed({ type: 'lowpass', f: 420, q: 0.3 }); pour ||= sound.bed({ type: 'highpass', f: 2600, q: 0.3 }); const s = Math.min(1, Math.hypot(P.vx, P.vy) / 1400); sea.level(0.028 + 0.016 * Math.sin(t * 0.5) + s * 0.08); sea.freq(380 + 160 * Math.sin(t * 0.37) + s * 700); pour.level(gloom * 0.05); }

  stage.auto = (t) => {
    const u = t % 46; nap = u > 22 && u < 34 && t > 20; const k = calm() ? 0.6 : 1, a = t * 0.62 * k;
    const x = W * (0.52 + (small ? 0.20 : 0.25) * Math.sin(a - 0.55)), y = H * (0.47 - (small ? 0.15 : 0.20) * Math.sin(a * 1.31 + 0.25)); if (u > 3.35 && !stage.fed) { stage.fed = true; feed(W * (small ? 0.46 : 0.545), H * 0.54); } if (u < 1) stage.fed = false; if (nap) return { x: W * 0.8, y: H * 0.2 }; return { x, y };
  };
  stage.onResize(() => { if (stage.w !== W || Math.abs(stage.h - H) > (small ? 130 : 0)) { build(); if (!tail.length) settle(); } });
  settle(); if (CAP) window.__ready = true;
  stage.run((dt, t) => {
    if (!P.auto) nap = false; if (P.pressed && !P.auto) feed(P.x, H - P.y);
    gloom += ((raining ? 1 : 0) - gloom) * Math.min(1, dt * 1.4); water(dt, t); swim(dt, t); noises(t); draw(t); veil?.();
  });
  window.__lagoon = () => ({ ray: { ...ray }, fish: school.length, crumbs: crumbs.length, size });
});
