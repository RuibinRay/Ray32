/*
 * SPRAY: a concrete wall under a sodium lamp, and eight cans.
 * Paint is two maps: what colour is on the wall, and how thick it lies. A cap throws a soft mist plus a few thousand
 * loose droplets a second. Where the coat gets too thick to hold, it lets go and runs.
 * Positions are in page pixels, y down. K scales the wall and everything on it to the size of the window.
 */
import { Stage, calm, CAP, warming } from '../engine/stage.js';
import { room, start, el } from '../engine/frame.js';
import { saveFile } from '../engine/save.js';
import { context, Program, pass, texture, target, warm, GLSL } from '../engine/gl.js';
import { clamp, lerp, damp, ease, smooth, rng, noise, hexLinear, Spring, TAU } from '../engine/math.js';
import { wordPaths, GLYPHS } from '../glyphs.js';

const CANS = [
  { name: 'White', c: '#f3efe4' }, { name: 'Black', c: '#131318' }, { name: 'Red', c: '#ea2f1c' }, { name: 'Pink', c: '#ff4c97' },
  { name: 'Yellow', c: '#ffc414' }, { name: 'Turquoise', c: '#10bfb2' }, { name: 'Blue', c: '#2a3fe6' }, { name: 'Chrome', c: '#cfd3da', metal: 1 },
].map((k) => ({ ...k, lin: hexLinear(k.c), metal: k.metal || 0 }));
/* radius of the fan, how much comes out, how much of it is loose droplets, colour of the plastic */
const CAPS = [
  { name: 'Skinny', r: 9, flow: 42e3, loose: .10, tip: [.62, .62, .64] },
  { name: 'Normal', r: 21, flow: 84e3, loose: .15, tip: [.05, .05, .055] },
  { name: 'Fat', r: 50, flow: 190e3, loose: .22, tip: [.95, .25, .45] },
];

/* ---------------------------------------------------------------- shaders */
const PLACE = `uniform vec2 uRes, uSize; uniform float uK, uLedge; vec2 css(vec2 f){ return vec2(f.x, uRes.y - f.y) * uSize / uRes; } vec2 wallAt(vec2 c){ return (c - vec2(uSize.x * .5, 0.)) / uK; }`;

/* the wall, in wall pixels: r how far it stands out, g holes, b damp, a old paint */
/* the wall is painted once. Its loops are counted from outside: written out in full they took 1.8 s to compile, as loops 0.7 s */
const WALL_H = `uniform int uFive, uThree; ${GLSL.hash}${GLSL.noise.replace('i<5', 'i<uFive')}${PLACE} uniform sampler2D uWord;
float box(vec2 p, vec2 h){ vec2 d = abs(p) - h; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
float buff(vec2 p, vec2 c, vec2 h, float s){ vec2 q = p - c; float e = (vnoise(vec2(q.y / 23. + s, s)) - .5) * 34. + (vnoise(vec2(q.y / 5., s)) - .5) * 7.; return smoothstep(2., -2., box(q - vec2(sign(q.x) * e * step(h.y * .2, abs(q.x)), (vnoise(vec2(q.x / 50., s + 4.)) - .5) * 9.), h)); }
void main(){ vec2 c = css(gl_FragCoord.xy), p = wallAt(c); float led = (c.y - uLedge) / uK, h = 0., hole = 0., damp_ = 0., old = 0.;
  if (led > 0.) { h = fbm(p * .05) * 3. + fbm(p * .4) * 1.4; h -= smoothstep(4., 0., abs(led - 15.)) * 3. * step(.4, vnoise(p * .035)); o = vec4(h, 0., 0., 0.); return; }
  h = fbm(p * .006 + 3.) * 26. + fbm(p * .05) * 3.2 + vnoise(p * .55) * .55 + vnoise(p * 1.3) * .35;
  /* panels: a groove where two sheets of formwork met, with a thin fin where the slurry leaked */
  vec2 g = vec2(470., 330.), q = p - vec2(235., 118.), id = floor(q / g), f = q - id * g; vec2 e = min(f, g - f); float wob = (vnoise(vec2(p.x + p.y, 3.) * .06) - .5) * 1.6;
  h += (hash12(id + 7.) - .5) * 5.; float gx = e.x + wob, gy = e.y + wob; float joint = min(gx, gy); h -= 6.5 * smoothstep(3.2, 1.2, joint); h += 2.2 * smoothstep(2.5, 0., abs(joint - 4.6)) * step(.46, vnoise(p * .05 + 9.)); hole = max(hole, smoothstep(3.4, 1., joint) * .8);
  /* the boards inside a panel */
  float bd = f.y / 66., b0 = floor(bd); h += (hash12(vec2(b0, id.x * 7. + id.y)) - .5) * 1.1; h += .8 * smoothstep(1.6, 0., abs(fract(bd) - .5) * 66. - 32.);
  /* tie holes */
  vec2 tp = vec2(min(f.x, g.x - f.x) - 96., min(f.y, g.y - f.y) - 74.); float td = length(tp); h -= 11. * smoothstep(13., 9.5, td) - 5. * smoothstep(8., 5., td); h += 1.4 * smoothstep(4., 0., abs(td - 14.5)); hole = max(hole, smoothstep(13., 10., td) * .85);
  /* bug holes, where air was caught against the form */
  for (int i = 0; i < uThree; i++) { float s = i == 0 ? 23. : i == 1 ? 11. : 57.; vec2 u = p / s + float(i) * 17.3, ci = floor(u); float dense = smoothstep(.40, .75, fbm(ci * .11 + 2.)); vec2 r2 = hash22(ci); if (hash12(ci + 3.1) < .16 + .45 * dense) { vec2 o2 = (u - ci - .25 - .5 * r2) * s; float rr = s * (.045 + .075 * r2.x * r2.y) * (i == 2 ? .8 : 1.); float d = length(o2 * vec2(1., 1. + .4 * r2.x)) - rr; h -= min(5., rr * 1.5) * smoothstep(.9, -.9, d); hole = max(hole, smoothstep(.8, -.8, d)); } }
  /* a crack */
  float cx = -318. + 26. * (vnoise(vec2(p.y * .018, 1.)) - .5) * 2. + 9. * (vnoise(vec2(p.y * .09, 5.)) - .5) + p.y * .11, cd = abs(p.x - cx); float cr = smoothstep(1.5, .2, cd) * smoothstep(690., 560., p.y) * smoothstep(120., 180., p.y); h -= 3. * cr; hole = max(hole, cr * .8);
  /* where somebody painted over somebody */
  float b1 = buff(p, vec2(-505., 330.), vec2(150., 92.), 3.), b2 = buff(p, vec2(24., 398.), vec2(395., 176.), 11.), b3 = buff(p, vec2(548., 268.), vec2(120., 70.), 23.); old = b1 > .5 ? .30 : 0.; old = b2 > .5 ? .62 : old; old = b3 > .5 ? .92 : old; float any = max(b1, max(b2, b3)); h = mix(h, h + .7, any); hole *= 1. - .35 * any;
  damp_ = smoothstep(.56, .86, vnoise(vec2(p.x * .045, p.y * .0018 + 4.)) * .75 + .25 * vnoise(vec2(p.x * .19, p.y * .006))) * (1. - smoothstep(60., 620., p.y + 160. * vnoise(vec2(p.x * .03, 9.)))) * (1. - any * .9);
  damp_ = max(damp_, smoothstep(6., 0., abs(tp.x + (vnoise(p * .03) - .5) * 5.)) * step(0., tp.y) * smoothstep(130., 0., tp.y) * step(.55, hash12(id + step(g * .5, f) * 3.)) * .9 * (1. - any));
  o = vec4(h, hole, damp_, old); }`;
const WALL_S = `uniform sampler2D uH; uniform vec2 uRes; uniform float uStep; void main(){ vec2 e = 1. / uRes, u = gl_FragCoord.xy * e; float x = texture(uH, u + vec2(e.x, 0.)).r - texture(uH, u - vec2(e.x, 0.)).r, y = texture(uH, u - vec2(0., e.y)).r - texture(uH, u + vec2(0., e.y)).r; o = vec4(vec2(x, y) / uStep, 0., 1.); }`;
const WALL_A = `uniform sampler2D uH, uWord; ${GLSL.hash}${GLSL.noise}${PLACE}
void main(){ vec2 c = css(gl_FragCoord.xy), p = wallAt(c); vec4 k = texture(uH, gl_FragCoord.xy / uRes); float led = (c.y - uLedge) / uK;
  float cloud = fbm(p * .0075 + 8.), mid = fbm(p * .045), fine = vnoise(p * .9) * .5 + vnoise(p * 2.1) * .5; vec3 a = vec3(.322, .322, .318) * (.62 + .62 * cloud) * (.86 + .28 * mid) * (.90 + .20 * fine);
  if (led > 0.) { a = vec3(.19, .19, .19) * (.6 + .7 * cloud) * (.8 + .4 * mid) * (.86 + .28 * fine); o = vec4(sqrt(a), 1.); return; }
  if (k.a > .1) { vec3 t = k.a < .45 ? vec3(.365, .365, .355) : k.a < .8 ? vec3(.300, .298, .290) : vec3(.215, .222, .230); float lines = vnoise(vec2(p.x * .012, p.y * .32 + k.a * 40.)); a = mix(a, t * (.93 + .14 * lines) * (.93 + .14 * fine), .86);
    vec2 w = (p - vec2(20., 402.)) / vec2(620., 258.) + .5; if (k.a > .5 && k.a < .8 && all(greaterThan(w, vec2(0.))) && all(lessThan(w, vec2(1.)))) a *= 1. - .10 * texture(uWord, vec2(w.x, 1. - w.y)).r; }
  a = mix(a, a * vec3(.60, .54, .47), k.b * .85); float rust = k.b * smoothstep(.55, .8, vnoise(p * .012 + 30.)); a = mix(a, vec3(.23, .095, .035), rust * .35);
  a *= 1. - .30 * smoothstep(560., 830., p.y) * (.6 + .8 * vnoise(vec2(p.x * .03, p.y * .02))); a *= 1. - .72 * k.g; o = vec4(sqrt(max(a, 0.)), 1. - .55 * k.g); }`;

/* paint: into the colour map (uCoat 0) or the thickness map (uCoat 1). uMap says which rectangle of the page the target covers */
const GATE = `uniform vec4 uCard; uniform float uGate; uniform sampler2D uStencil; float gate(vec2 c){ if (uGate < .5) return 1.; vec2 k = (c - uCard.xy) / uCard.zw; if (any(lessThan(k, vec2(0.))) || any(greaterThan(k, vec2(1.)))) return uGate > 1.5 ? 0. : 1.; float m = texture(uStencil, vec2(k.x, 1. - k.y)).r; return uGate > 1.5 ? 1. - m : m; }`;
const OUTP = `uniform vec3 uInk; uniform float uCoat, uMetal; vec4 paint(float a, float t){ return uCoat > .5 ? vec4(t, t, t * uMetal, 0.) : vec4(uInk * a, a); }`;
const TOCLIP = `uniform vec4 uMap; vec4 clip(vec2 c){ vec2 k = (c - uMap.xy) / uMap.zw; return vec4(k.x * 2. - 1., 1. - k.y * 2., 0., 1.); }`;
const MIST_VS = `${TOCLIP} uniform vec2 uA, uB; uniform float uR; out vec2 P; void main(){ vec2 d = uB - uA; float l = length(d); d = l > 1e-3 ? d / l : vec2(1., 0.); vec2 n = vec2(-d.y, d.x), k = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; P = (uA + uB) * .5 + d * k.x * (l * .5 + uR * 3.2) + n * k.y * uR * 3.2; gl_Position = clip(P); }`;
const MIST = `in vec2 P; uniform vec2 uA, uB; uniform float uR, uDose, uSeed, uSoft; ${GLSL.hash}${GATE}${OUTP}
float erf_(float x){ float s = sign(x); x = abs(x); float t = 1. + (.278393 + (.230389 + .078108 * x * x) * x) * x; t *= t; return s - s / (t * t); }
float along(float x, float l, float s){ float k = .70711 / s; return .5 * (erf_((l - x) * k) + erf_(x * k)) / l; }
void main(){ vec2 d = uB - uA; float l = max(length(d), .6); d = length(d) > 1e-3 ? d / length(d) : vec2(1., 0.); vec2 q = P - uA; q = vec2(dot(q, d), dot(q, vec2(-d.y, d.x))); vec2 m = P - (uA + uB) * .5;
  float R = uR * .72, y = q.y / R, r = dot(m, m) / (R * R), S = uR * .40, H = uR * .95;
  float flat_ = mix(exp(-r * r) / (2.7842 * R * R), along(q.x, l, S) * exp(-y * y * y * y) / (1.8128 * R), smoothstep(.15, .8, l / R)), soft = along(q.x, l, S) * .39894 / S * exp(-.5 * q.y * q.y / (S * S)), halo = along(q.x, l, H) * .39894 / H * exp(-.5 * q.y * q.y / (H * H));
  float t = uDose * ((1. - .10 - .10 * uSoft) * mix(flat_, soft, uSoft) + (.10 + .10 * uSoft) * halo); float n = hash12(floor(gl_FragCoord.xy) + uSeed * 91.7); t *= mix(.35 + 1.3 * n, .85 + .3 * n, smoothstep(0., .5, t)); t *= gate(P); if (t < 4e-4) discard; o = paint(1. - exp(-t * 2.1), t); }`;
const DROPS_VS = `precision highp int; ${TOCLIP} uniform vec2 uA, uB; uniform float uR, uPx, uSeed, uMin; out vec2 P; out float vA; flat out float vS;
uvec3 pcg(uvec3 v){ v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
void main(){ vec3 a = vec3(pcg(uvec3(gl_VertexID, uint(uSeed * 4096.), 7u))) / 4294967295., b = vec3(pcg(uvec3(gl_VertexID, uint(uSeed * 4096.), 19u))) / 4294967295.;
  float big = b.x; float s = big < .86 ? mix(.5, 1., b.y) : big < .985 ? mix(1., 1.9, b.y * b.y) : mix(1.9, 3.8, b.y * b.y);
  float r = uR * (.42 + (big < .86 ? .30 : .42) * -log(max(a.x, 2e-4))), an = a.y * 6.28318; P = mix(uA, uB, a.z) + r * vec2(cos(an), sin(an)); s *= uMin; float px = max(s * 2. * uPx, 1.); vA = min(1., s * 2. * uPx) * mix(.65, 1., b.z); vS = s; gl_PointSize = px + 1.; gl_Position = clip(P); }`;
const DROPS = `in vec2 P; in float vA; flat in float vS; ${GATE}${OUTP} void main(){ float d = length(gl_PointCoord - .5) * 2., a = smoothstep(1., .45, d) * vA * gate(P); if (a < .01) discard; o = paint(a, a * (.10 + .16 * vS) * sqrt(max(0., 1. - d * d * .9))); }`;
/* a run: solid, round on top, thicker than the coat it came from */
const RUN_VS = `${TOCLIP} uniform vec2 uA, uB; uniform float uR; out vec2 P; void main(){ vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1); P = mix(min(uA, uB) - uR - 1.5, max(uA, uB) + uR + 1.5, k); gl_Position = clip(P); }`;
const RUN = `in vec2 P; uniform vec2 uA, uB; uniform float uR, uThick, uEdge; ${GATE}${OUTP} void main(){ vec2 ba = uB - uA, pa = P - uA; float d = length(pa - ba * clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0., 1.)) / uR; float a = smoothstep(1. + uEdge, 1. - uEdge, d) * gate(P); if (a < .01) discard; o = paint(a, a * uThick * sqrt(max(0., 1. - d * d * .96))); }`;
const LEVEL = `uniform sampler2D uTex; uniform vec2 uRes; uniform float uDry; void main(){ vec2 u = gl_FragCoord.xy / uRes, e = 1.3 / uRes; vec4 c = texture(uTex, u), b = .25 * (texture(uTex, u + vec2(e.x, 0.)) + texture(uTex, u - vec2(e.x, 0.)) + texture(uTex, u + vec2(0., e.y)) + texture(uTex, u - vec2(0., e.y))); c = mix(c, b, .8 * smoothstep(.35, 1.6, c.g)); c.g *= uDry; o = c; }`;
const COPY = `uniform sampler2D uTex; uniform vec2 uRes; void main(){ o = texture(uTex, gl_FragCoord.xy / uRes); }`;

/* the lamp, the evening and what they do to concrete and paint */
const LIGHT = `${GLSL.tone} uniform vec3 uLamp; /* height of the fitting, height of the light, how much the fitting shades above it */
const vec3 LAMP = vec3(1., .635, .325);
vec3 lampAt(vec2 p, float z, out float k){ vec3 L = vec3(-p.x, uLamp.y - p.y, 390. - z); float d2 = dot(L, L); k = 1. / (1. + d2 / 150e3); k *= 1.62 * (1. - .80 * smoothstep(260., 940., abs(p.x + 20.))) * (1. - uLamp.z * smoothstep(-10., -190., p.y - uLamp.x)) * (1. - .30 * uLamp.z); /* the hood of the lamp: its light leaves in a wide roof shape */ float roof = p.y - uLamp.x - 14. - .17 * abs(p.x); k *= 1. - .70 * (1. - uLamp.z) * smoothstep(34., -44., roof) * smoothstep(110., 300., abs(p.x)); return L / sqrt(d2); }
vec3 dusk(vec2 p){ return mix(vec3(.024, .026, .036), vec3(.070, .125, .265), smoothstep(160., 860., p.x) + .55 * smoothstep(-200., -860., p.x)) * (1. - .35 * smoothstep(300., 900., p.y)); }
vec3 show(vec3 c, vec2 f){ c = c / (1. + .42 * max(c.r, max(c.g, c.b))) * 1.30; c = srgb(clamp(c, 0., 1.)); return c + (fract(52.9829189 * fract(dot(f, vec2(.06711056, .00583715)))) - .5) / 200.; }`;
const VIEW = `uniform sampler2D uSlope, uAlbedo, uPaint, uCoats, uCardInk, uStencil; uniform vec4 uCard, uHaze, uHand; uniform vec3 uHazeInk; uniform vec4 uLift; uniform float uPx, uWipe, uT, uFixture, uCans[8], uFoot, uGirth; uniform vec4 uMoth[3]; ${GLSL.hash}${GLSL.noise}${PLACE}${LIGHT}
float seg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.)); }
vec3 shade(vec2 p, vec3 alb, vec3 n, float ao, float wet, float metal, float occ, float own){ float k; vec3 L = lampAt(p, 0., k), LAMP = mix(LAMP, vec3(1.04, .88, .74), own); float ndl = max(dot(n, L), 0.); vec3 D = normalize(vec3(.86, -.12, .42)), amb = dusk(p); vec3 c = alb * (1. - metal * .82) * (LAMP * ndl * k * 4.7 * occ + amb * (.62 + 1.5 * max(dot(n, D), 0.)) * ao);
  vec3 H = normalize(L + vec3(0., 0., 1.)), R = vec3(2. * n.z * n.xy, 2. * n.z * n.z - 1.); float g = clamp(wet, 0., 1.); float s = pow(max(dot(n, H), 0.), mix(18., 190., g)) * mix(.035, .85, g * g); vec3 sp = LAMP * s * k * 4.7 * occ + amb * pow(max(dot(R, normalize(vec3(.72, -.1, .62))), 0.), mix(8., 40., g)) * mix(.1, 1.8, g);
  if (metal > .01) { float up = smoothstep(-.2, .75, -R.y + .15 * R.x); vec3 e = LAMP * k * 4.7 * occ * (.10 + .85 * up) + amb * (.5 + 2.2 * smoothstep(0., .8, R.x)); sp += metal * alb * e; }
  return c + sp; }
void main(){ vec2 f = gl_FragCoord.xy, u = f / uRes, c = css(f), p = wallAt(c); vec4 al = texture(uAlbedo, u); vec3 alb = al.rgb * al.rgb; vec2 sl = texture(uSlope, u).rg; float led = (c.y - uLedge) / uK; vec4 pt = texture(uPaint, u), co = texture(uCoats, u);
  float gone = 0.; if (uWipe > -1e4) { float e = uWipe + (vnoise(vec2(c.y / 21. / uK, 3.)) - .5) * 46. * uK; gone = smoothstep(e + 3., e - 3., c.x); float fresh = gone * smoothstep(e - 520. * uK, e, c.x); alb = mix(alb, vec3(.33, .32, .295) * (.94 + .12 * vnoise(vec2(c.x * .01, c.y * .35))), fresh * .85 * step(led, 0.)); }
  pt *= 1. - gone; co *= 1. - gone; float t = co.r, a = pt.a; vec2 e = uPx * 1.1 / uRes, E = e * 2.6; vec2 gr = vec2(texture(uCoats, u + vec2(e.x, 0.)).r - texture(uCoats, u - vec2(e.x, 0.)).r, texture(uCoats, u - vec2(0., e.y)).r - texture(uCoats, u + vec2(0., e.y)).r) * .35 + vec2(texture(uCoats, u + E * vec2(1., .5)).r + texture(uCoats, u + E * vec2(1., -.5)).r - texture(uCoats, u - E * vec2(1., .5)).r - texture(uCoats, u - E * vec2(1., -.5)).r, texture(uCoats, u - E * vec2(.5, 1.)).r + texture(uCoats, u - E * vec2(-.5, 1.)).r - texture(uCoats, u + E * vec2(.5, 1.)).r - texture(uCoats, u + E * vec2(-.5, 1.)).r) * .17; gr *= 1. - gone;
  float body = 1. - exp(-t * .55), wet = smoothstep(.25, 1.7, co.g) * smoothstep(.4, .95, a); gr *= 1.35 / (1. + .55 * length(gr)); vec2 s = sl * mix(1., .34, body) + gr * mix(.3, 1., wet); vec3 n = normalize(vec3(-s * .62, 1.)); if (led > 0.) n = led < 15. ? normalize(vec3(-s.x * .4, -1.5 - s.y * .2, .75)) : normalize(vec3(-s * .5, 1.));
  vec3 ink = a > .002 ? pt.rgb / a : vec3(0.); vec3 col = mix(alb, ink * (.93 + .10 * vnoise(p * .8)) * mix(1., .90, wet), a); float metal = a * clamp(co.b / max(t, 1e-3), 0., 1.) * smoothstep(.12, .5, t); float ao = mix(al.a, 1., body * .5);
  /* things that stand in the light: the can in your hand, the card */
  float occ = 1.; if (uHand.w > 0.) { vec2 d = uHand.xy - vec2(uSize.x * .5, uLamp.y * uK), sh = uHand.xy + d * .05 * uHand.z + vec2(10., 24.) * uK * uHand.z; vec2 dir = uLift.zw; float ds = seg(c, sh + dir * 26. * uK, sh + dir * 190. * uK) - 30. * uK; occ *= 1. - .55 * uHand.w * smoothstep(20. * uK * uHand.z + 8., -26. * uK * uHand.z, ds); }
  float wallAo = 1.; if (led < 0.) wallAo = 1. - .5 * exp(led / 22.); else if (led < 15.) { wallAo = .55 + .45 * smoothstep(0., 15., led); for (int i = 0; i < 8; i++) if (uCans[i] > 0.) { vec2 q = (c - vec2(uCans[i], uFoot)) / vec2(uGirth, uGirth * .30); wallAo *= 1. - .78 * smoothstep(1.7, .7, length(q)); vec2 q2 = (c - vec2(uCans[i] + (uCans[i] - uSize.x * .5) * .10, uFoot + 5. * uK)) / vec2(uGirth * 1.3, uGirth * .5); occ *= 1. - .5 * smoothstep(1.3, .5, length(q2)); } } else wallAo = .75;
  if (led < 0.) for (int i = 0; i < 8; i++) if (uCans[i] > 0.) { float dx = (c.x - uCans[i] - (uCans[i] - uSize.x * .5) * .03) / uGirth; wallAo *= 1. - .30 * exp(-dx * dx * 1.1) * smoothstep(-150., -20., led); }
  vec3 lit = shade(p, col, n, ao * wallAo, wet, metal, occ * mix(1., wallAo, .6), a * .72);
  /* the stencil: a card with the word cut out, standing a little off the wall */
  if (uCard.z > 0.) { float z = uLift.x; vec2 off = vec2(p.x * .00006, .010) * uCard.z * (1. + z * 9.); vec2 m = (c - off - uCard.xy) / uCard.zw; float hs = 0.; vec2 b = vec2(1.6 + z * 26.) * uK / uCard.zw; for (int i = 0; i < 9; i++) { vec2 q = m + b * (vec2(i % 3, i / 3) - 1.); hs += all(greaterThan(q, vec2(0.))) && all(lessThan(q, vec2(1.))) ? 1. - texture(uStencil, vec2(q.x, 1. - q.y)).r : 0.; } lit *= 1. - .62 * hs / 9. * (1. - .5 * z);
    vec2 k = (c - uCard.xy) / uCard.zw; if (all(greaterThan(k, vec2(0.))) && all(lessThan(k, vec2(1.)))) { vec2 kt = vec2(k.x, 1. - k.y), ke = 1.4 / uCard.zw; float hole = texture(uStencil, kt).r, bev = texture(uStencil, kt + vec2(0., ke.y)).r - texture(uStencil, kt - vec2(0., ke.y)).r; vec4 ci = texture(uCardInk, kt); float fib = vnoise(c * vec2(.9, .08)) * .5 + vnoise(c * .7) * .5; vec3 board = vec3(.42, .285, .16) * (.86 + .24 * fib); board = mix(board, ci.a > .002 ? ci.rgb / ci.a : board, ci.a); board = mix(board, vec3(.55, .40, .25), clamp(abs(bev) * 1.2, 0., 1.) * .5);
      vec3 cl = shade(p, board, normalize(vec3((vnoise(vec2(c.x * .012, 4.)) - .5) * .5, (vnoise(vec2(c.y * .02, 8.)) - .5) * .3 - .06, 1.)), 1., .12, 0., occ, 0.); vec2 ed = min(k, 1. - k) * uCard.zw; lit = mix(lit, cl, (1. - hole) * smoothstep(0., 1.2, min(ed.x, ed.y)) * uLift.y); } }
  /* what hangs in the air in front of the cap */
  if (uHaze.w > 0.) { vec2 d = c - uHaze.xy; float r = length(d) / uHaze.z, k; lampAt(p, 0., k); float w = fbm(c * .045 / uK + vec2(uT * 2.1, -uT * 3.4)); lit += (uHazeInk * .75 + .10) * LAMP * k * 4.2 * uHaze.w * exp(-r * r * 1.1) * (.35 + 1.1 * w); }
  /* the lamp itself */
  if (uFixture > 0.) { vec2 q = (c - vec2(uSize.x * .5, uLamp.x * uK)) / uK, hs = vec2(74., 15.); vec2 d = abs(q) - hs + 12.; float bx = length(max(d, 0.)) + min(max(d.x, d.y), 0.) - 12., aa = .8 / uK; float glass = smoothstep(aa, -aa, bx), body = smoothstep(aa, -aa, bx - 7.) * (1. - glass);
    float core = exp(-q.y * q.y / 60.) * smoothstep(74., 52., abs(q.x)), rib = .86 + .14 * cos(q.x * 1.42); vec3 hot = (vec3(1.5, .62, .15) + vec3(4.2, 3.1, 1.7) * core) * rib; float bar = min(abs(abs(q.x) - 25.), abs(abs(q.x) - 74.)); bar = min(bar, abs(q.y)); hot *= 1. - .86 * smoothstep(1.7, .7, bar);
    vec3 box_ = vec3(.030, .024, .020) + vec3(.22, .13, .06) * smoothstep(-2., -7., bx - 7.) + LAMP * .16 * smoothstep(-6.5, -7.5, q.y - hs.y + 14.) * 0.; lit = mix(lit, box_, body * uFixture); lit = mix(lit, hot, glass * uFixture);
    float g = max(bx, 0.); lit += LAMP * uFixture * (.55 * exp(-g / 13.) + .20 * exp(-g / 58.) + .10 * exp(-g / 230.)); }
  /* moths, and what they throw on the wall */
  if (uFixture > 0. && c.y < (uLamp.x + 300.) * uK) for (int i = 0; i < 3; i++) { vec4 m = uMoth[i]; vec2 lp = vec2(uSize.x * .5, uLamp.x * uK), sh = m.xy + (m.xy - lp) * .34 + vec2(0., 10. * uK); float ds = length((c - sh) / vec2(1.25, .9)) / (m.z * 3.2); lit *= 1. - .34 * exp(-ds * ds); vec2 q = (c - m.xy) / m.z; if (dot(q, q) > 14.) continue; float cs = cos(m.w), sn = sin(m.w); q = vec2(cs * q.x + sn * q.y, -sn * q.x + cs * q.y); float open = .35 + .65 * abs(sin(uT * 31. + float(i) * 2.)); vec2 w = vec2(abs(q.x) / open, q.y); float wing = smoothstep(.25, -.25, length((w - vec2(1.05, -.25)) / vec2(1.15, .85)) - 1.) * .62 + smoothstep(.25, -.25, length((w - vec2(.75, .75)) / vec2(.75, .6)) - 1.) * .4; float bod = smoothstep(.3, -.1, length(q / vec2(.26, 1.)) - 1.); lit = mix(lit, vec3(1.7, 1.25, .78) * (.7 + .5 * open), clamp(wing, 0., .8)); lit = mix(lit, vec3(.42, .27, .15), bod); }
  float v = length((u - .5) * vec2(.9, .7)); lit *= 1. - .44 * smoothstep(.30, .80, v); o = vec4(show(lit, f), 1.); }`;

/* a can: a turned shape, seen from the side */
const CAN_VS = `uniform vec4 uPose; uniform vec2 uSize; uniform float uPivot; out vec2 q; void main(){ vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1); q = vec2(mix(-.23, .23, k.x), mix(-.05, 1.05, k.y)); vec2 l = vec2(q.x, uPivot - q.y) * uPose.z; float c = cos(uPose.w), s = sin(uPose.w); vec2 p = uPose.xy + vec2(c * l.x - s * l.y, s * l.x + c * l.y); gl_Position = vec4(p.x / uSize.x * 2. - 1., 1. - p.y / uSize.y * 2., 0., 1.); }`;
const CAN = `in vec2 q; uniform vec4 uPose; uniform vec3 uInk, uTip; uniform float uMetal, uPress, uTurn, uFrom, uAlpha; uniform sampler2D uTag; ${GLSL.hash}${GLSL.noise}${PLACE}${LIGHT}
float prof(float v){ if (v < 0. || v > 1.) return 0.; if (v < .020) return .1535 + .0055 * smoothstep(0., .02, v); if (v < .738) return .159; if (v < .760) return .1645; if (v < .858) { float x = (v - .760) / .098; return .066 + .092 * sqrt(max(0., 1. - x * x)); } if (v < .884) return .066 - .010 * smoothstep(.872, .884, v); float w = v + uPress * .013; if (w < .908) return .024; if (v > 1. - uPress * .013) return 0.; return .047 - .009 * smoothstep(.93, 1., w); }
vec4 one(vec2 q, float px, float pv){ float r = prof(q.y), x = q.x / max(r, 1e-3), dome = sqrt(max(0., 1. - min(x * x, 1.))), v = q.y + uFrom * dome * .8; r = prof(v); float top = q.y + uFrom * dome * .8; x = clamp(q.x / max(r, 1e-3), -1., 1.); float a = smoothstep(px, -px, abs(q.x) - r) * step(1e-3, r) * smoothstep(0., pv * 1.6, v); if (a <= .003) return vec4(0.); dome = sqrt(max(0., 1. - x * x));
  float dr = (prof(v + .004) - prof(v - .004)) / .008; vec3 n = normalize(vec3(x, clamp(dr, -3., 3.) * -1., dome + .02)); float ph = asin(x) / 3.14159 + uTurn;
  vec3 alb, F; float gl = .5, me = 0.; if (v < .020 || (v > .738 && v < .760)) { alb = vec3(.62, .60, .57); me = 1.; } else if (v < .738) { alb = uInk; me = uMetal; vec2 t = vec2(ph + .5, (v - .06) / .64); vec2 tag = textureGrad(uTag, t, vec2(px * .7, 0.), vec2(0., pv * .6)).rg * step(0., t.y) * step(t.y, 1.); float lum = dot(uInk, vec3(.3, .6, .1)); vec3 on = lum > .22 ? vec3(.018, .018, .022) : vec3(.86, .84, .78); alb = mix(alb, on, tag.r); me *= 1. - tag.r; alb = mix(alb, vec3(.84, .82, .76), smoothstep(.0545, .053, v)); alb = mix(alb, vec3(.02), smoothstep(.002, .0, abs(v - .054)) ); }
  else if (v < .818) { alb = uInk * .95; me = uMetal * .5; } else if (v < .884) { alb = vec3(.60, .585, .56); me = 1.; } else { alb = v + uPress * .013 < .908 ? vec3(.7) : uTip; gl = .35; float hole = length(vec2(q.x, (v + uPress * .013 - .957) * 1.)); alb *= 1. - .92 * smoothstep(.009, .006, hole); alb *= 1. - .25 * step(.5, fract((v + uPress * .013) * 95.)) * step(v + uPress * .013, .94); }
  float c = cos(uPose.w), s = sin(uPose.w); n = vec3(c * n.x + s * n.y, -s * n.x + c * n.y, n.z); n.y = -n.y; /* to page axes, y down */
  vec2 P = uPose.xy + vec2(0., -.45 * uPose.z), p = wallAt(P); float k; vec3 L = lampAt(p, 150., k), amb = dusk(p); L = normalize(L + vec3(0., 0., .55)); float nl = max(dot(n, L), 0.); vec3 D = normalize(vec3(.9, -.1, .30)); float I = k * 5.2;
  vec3 col = alb * (1. - me * .85) * (LAMP * I * (nl * .85 + .06) + amb * (.55 + 1.8 * max(dot(n, D), 0.)));
  vec3 ax = vec3(s, -c, 0.); vec3 H = normalize(L + vec3(0., 0., 1.)), H2 = normalize(D + vec3(0., 0., 1.)); vec3 np = normalize(n - ax * dot(n, ax)), h1 = normalize(H - ax * dot(H, ax)), h2 = normalize(H2 - ax * dot(H2, ax)); float s1 = pow(max(dot(np, h1), 0.), 170.) + .22 * pow(max(dot(np, h1), 0.), 14.), s2 = pow(max(dot(np, h2), 0.), 60.);
  col += (LAMP * I * s1 * mix(.42, 1.1, me) + amb * s2 * mix(1.6, 4., me)) * mix(vec3(1.), alb, me) * gl * 1.5; if (me > 0.) { float b = .5 + .5 * sin(asin(clamp(dot(np, vec3(c, s, 0.)), -1., 1.)) * 5. + 1.); col += me * alb * (LAMP * I * .34 * b * b + amb * .8 * (1. - b)); }
  col *= mix(.35, 1., smoothstep(0., .5, dome)); col *= mix(1., .55 + .45 * smoothstep(.0, .22, v), step(.5, uFrom * 60.)); return vec4(col, 1.) * a; }
void main(){ vec2 dx = dFdx(q), dy = dFdy(q); float px = length(vec2(dx.x, dy.x)) + 1e-5, pv = length(vec2(dx.y, dy.y)) + 1e-5; vec4 c = vec4(0.); for (int i = 0; i < 4; i++) { vec2 k = vec2(i & 1, i >> 1) - .5; c += one(q + dx * (k.x * .5 + k.y * .22) + dy * (k.y * .5 - k.x * .22), px * .5, pv * .5); } c *= .25; if (c.a < .003) discard; o = vec4(show(c.rgb / c.a, gl_FragCoord.xy), 1.) * c.a * uAlpha; }`;

/* ---------------------------------------------------------------- the piece the autopilot paints */
const svgPath = (d) => { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); return p; };
/** The outline of a letter as strokes: it breaks at every corner and shoots a little past it, the way an arm does. */
function outline(d, over = 2.2) {
  const p = svgPath(d), L = p.getTotalLength(), n = Math.ceil(L / 1.1), pts = []; for (let i = 0; i < n; i++) { const q = p.getPointAtLength(i / n * L); pts.push([q.x, q.y]); }
  const dir = (i) => { const a = pts[(i + n - 2) % n], b = pts[i % n]; return Math.atan2(b[1] - a[1], b[0] - a[0]); }, cuts = [];
  for (let i = 0; i < n; i++) { const t = Math.abs(((dir(i + 2) - dir(i) + Math.PI * 3) % TAU) - Math.PI); if (t > .5 && (!cuts.length || i - cuts.at(-1) > 4)) cuts.push(i + 1); }
  if (!cuts.length) cuts.push(0); const out = [];
  for (let c = 0; c < cuts.length; c++) { const a = cuts[c], b = c + 1 < cuts.length ? cuts[c + 1] : cuts[0] + n, s = []; for (let i = a; i <= b; i++) s.push(pts[i % n].slice()); if (s.length < 4) continue; const e = (A, B, k) => { const l = Math.hypot(A[0] - B[0], A[1] - B[1]) || 1; return [A[0] + (A[0] - B[0]) / l * k, A[1] + (A[1] - B[1]) / l * k]; }; s.unshift(e(s[0], s[2], over * .5)); s.push(e(s.at(-1), s.at(-3), over)); out.push(s); }
  return out;
}
/** Sweeps that fill a letter, back and forth. */
function fillIn(d, gap, inset) {
  const g = document.createElement('canvas').getContext('2d'), P = new Path2D(d), out = []; let side = 0;
  const rows = Math.ceil((100 - inset * 2) / gap), dy = (100 - inset * 2) / rows; for (let i = 0; i <= rows; i++) { const y = inset + i * dy; let runs = [], on = -1; for (let x = -4; x <= 114; x += 1) { const i = g.isPointInPath(P, x, y); if (i && on < 0) on = x; if (!i && on >= 0) { if (x - on > 6) runs.push([on, x]); on = -1; } } if (side++ % 2) runs = runs.reverse().map(([a, b]) => [b, a]); for (const [a, b] of runs) { const k = Math.min(inset, Math.abs(b - a) * .4) * Math.sign(b - a), n = 8, s = []; for (let i = 0; i <= n; i++) { const t = i / n; s.push([lerp(a + k, b - k, t), y + Math.sin(t * 3 + y) * 1.2 + (t - .5) * 3]); } out.push(s); } }
  return out;
}
const TAG = [[[0, 4], [5, 0], [11, 2], [11, 8], [5, 11], [11, 13], [12, 20], [6, 25], [-1, 22]], [[18, 5], [23, 0], [29, 3], [28, 10], [18, 24], [31, 23]], [[36, 28], [18, 31], [2, 31], [-16, 34]]];
const LETTERS = [{ ch: 'R', x: 0, y: 4, a: -.07, k: 1.02 }, { ch: 'A', x: 74, y: -4, a: .01, k: 1.07, front: true }, { ch: 'Y', x: 141, y: 1, a: .06, k: 1.02 }];
const LOOKS = [{ fill: 5, fade: 6, line: 1, tag: 1 }, { fill: 4, fade: 3, line: 6, tag: 6 }, { fill: 7, fade: 2, line: 1, tag: 2 }, { fill: 3, fade: 4, line: 1, tag: 0 }];

/* ---------------------------------------------------------------- the room */
start(async () => {
  window.__ready = false; const cover = warming(), { ui, sound, hint } = room();
  const stage = new Stage({ dpr: 2, budget: 3.2, min: .5 }), gl = context(stage.canvas), P = stage.pointer, vao = gl.createVertexArray();
  if (!CAP) Object.assign(stage.canvas.style, { opacity: 0, pointerEvents: 'none' }); /* a tap on the empty page is not yet a visitor's hand */ stage.canvas.setAttribute('aria-label', 'A concrete wall at dusk under a lamp, with spray paint on it');
  const F = Object.fromEntries(Object.entries({ WALL_H, WALL_S, WALL_A, VIEW, LEVEL, COPY }).map(([k, s]) => [k, new Program(gl, s)]));
  Object.assign(F, { MIST: new Program(gl, MIST, MIST_VS), DROPS: new Program(gl, DROPS, DROPS_VS), RUN: new Program(gl, RUN, RUN_VS), CAN: new Program(gl, CAN, CAN_VS) }); await warm();
  const mips = (t) => { gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); };

  /* the word: once as a stencil, once small for the cans */
  const word = wordPaths('RAY'), draw = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; fn(g, w, h); return c; };
  const letters = (g, x, y, k) => { for (const it of word.items) { g.save(); g.translate(x + it.x * k, y); g.scale(k, k); g.fill(it.path); g.restore(); } };
  const CARD = { w: 1024, h: 512 }, stencil = texture(gl, draw(CARD.w, CARD.h, (g, w, h) => letters(g, w * .11, h * .20, w * .78 / 241)), { mip: true, flip: true });
  const tag = texture(gl, draw(1024, 1024, (g, w, h) => { g.fillStyle = '#f00'; g.translate(w * .5, h * .5); g.rotate(-Math.PI / 2); letters(g, -241 * 1.86, -186, 3.72); g.setTransform(1, 0, 0, 1, 0, 0); g.fillRect(0, h * .98, w, 9); g.fillRect(0, h * .01, w, 9); }), { mip: true, flip: true, wrap: gl.REPEAT });

  const S = { K: 1, w: 1, h: 1, ps: 1, foot: 0, cans: [], canH: 128, phone: false }; let wall = null, paint = null, coat = null, spare = null, wetFor = 0;
  const blank = (t) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.bindFramebuffer(gl.FRAMEBUFFER, null); };
  const card = { on: false, ink: target(gl, CARD.w, CARD.h), z: new Spring(1, { stiffness: 90, damping: .8 }), alpha: 0, x: 0, y: 0, w: 1, h: 1 };
  const uCans = new Float32Array(8), place = () => ({ uSize: [S.w, S.h], uK: S.K, uLedge: S.ledge, uLamp: S.lamp });

  const fitWall = (w, h, pr) => {
    /* half: a phone that shows only half of the page, there the cans are dots in the menu. low: a phone on its side. phone: the cans stand above the title. mid: a tablet or a small window, all eight squeeze in between the title and the edge */
    const first = S.w !== w || S.h !== h, bare = document.documentElement.classList.contains('clean'), half = (S.half = w <= 540 && h <= 480 && !bare), low = (S.low = w / h >= 1.25 && h <= 480 && !bare && !half), phone = (S.phone = !half && (w / h < .8 || w <= 720 && !low && !bare)), mid = !phone && !half && !low && !bare && w <= 1100;
    S.w = w; S.h = h; S.bare = bare; S.K = phone ? .60 * Math.min(1.25, w / 390) : half ? .44 : h / (bare ? 770 : low ? 760 : 900); S.canH = phone ? (w > 540 ? clamp(h * .12, 92, 136) : 92) : low ? 74 : Math.min(clamp(h * .152, 96, 150), mid ? (w - 306) / 4.16 : 150); S.foot = phone ? h - (w > 540 ? 218 : 212) : h - (bare ? 34 : half ? 92 : mid ? 98 : low ? 86 : 80); S.ledge = S.foot - 7 * S.K; S.girth = S.canH * .159;
    /* the free part of the wall: from under the menu, or the lamp if it finds room there, down to the tops of the cans */
    S.rim = half ? S.foot : S.foot - S.canH; const menu = half || w > 540 ? 112 : 158, lit = (S.lit = phone && S.rim - menu > 195); S.top = lit ? menu + 64 : menu; S.lamp = lit ? [(menu + 30) / S.K, (menu + 30) / S.K - 40, .86] : phone || half ? [-60, 240, .86] : low ? [40, -120, 0] : [27, -150, 0];
    const gap = phone ? Math.min(w > 540 ? S.canH * .52 : 46, (w - 20) / 8) : low ? 44 : S.canH * .52, x0 = half ? -999 : low ? Math.max(w / 2 - gap * 3.5, 204) : phone || bare ? w / 2 - gap * 3.5 : mid ? clamp((w > 860 ? w - 430 : w / 2) - gap * 3.5, 290 + gap / 2, w - 16 - gap * 7.5) : Math.min(Math.max(w / 2 - gap * 3.5, 520), w - 180 - gap * 7.5); S.cans.length = 0; for (let i = 0; i < 8; i++) S.cans.push(half ? x0 : x0 + i * gap); S.gap = gap;
    /* the wall is baked at the size of the canvas; the paint keeps its own size and survives */
    const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight; if (wall) for (const t of wall) t.free();
    const hgt = target(gl, W, H), slope = target(gl, W, H, { format: 'rg16f' }), alb = target(gl, W, H, { format: 'rgba8' }); pass(gl, F.WALL_H, { ...place(), uRes: [W, H], uWord: stencil, uFive: 5, uThree: 3 }, hgt); pass(gl, F.WALL_S, { uH: hgt, uRes: [W, H], uStep: 2 / (pr * S.K) }, slope); pass(gl, F.WALL_A, { ...place(), uRes: [W, H], uH: hgt, uWord: stencil }, alb); hgt.free(); wall = [slope, alb];
    if (first) {
      const ps = (S.ps = Math.min(Math.min(devicePixelRatio || 1, 2), Math.sqrt(2.1e6 / (w * h)))), a = [paint, coat], n = [target(gl, Math.round(w * ps), Math.round(h * ps)), target(gl, Math.round(w * ps), Math.round(h * ps))];
      if (a[0]) for (let i = 0; i < 2; i++) { pass(gl, F.COPY, { uTex: a[i], uRes: [n[i].w, n[i].h] }, n[i]); a[i].free(); } [paint, coat] = n; spare?.free(); spare = target(gl, coat.w, coat.h); past.forEach((s) => { s.paint.free(); s.coat.free(); }); past.length = 0; grid(w, h); pilot.plan = null; seat();
    }
  };

  /* ---- how wet every patch of wall is, coarsely, so the processor can tell where it will run */
  const G = { s: 8, w: 1, h: 1 };
  function grid(w, h) { G.s = Math.max(4, 9 * S.K); G.w = Math.ceil(w / G.s); G.h = Math.ceil(h / G.s); const n = G.w * G.h; G.wet = new Float32Array(n); G.r = new Float32Array(n); G.g = new Float32Array(n); G.b = new Float32Array(n); G.m = new Float32Array(n); G.lim = new Float32Array(n); const r = rng(5); for (let i = 0; i < n; i++) G.lim[i] = r.range(3.4, 7.); }
  const runs = [], dice = rng(30);
  const run = (x, y, m, w, ink, metal) => { for (const d of runs) if (Math.abs(d.x - x) < 13 * S.K && Math.abs(d.y - y) < 90 * S.K) return; if (runs.length < 60) runs.push({ x, y, m, m0: m, w, ink, metal, v: 20, seed: dice() * 99, wait: dice() * .25 }); };

  /* ---- laying it on */
  const full = () => [0, 0, S.w, S.h], into = (t) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, t.w, t.h); };
  const lay = (prog, u, count, mode, max) => {
    gl.enable(gl.BLEND); gl.bindVertexArray(vao); const cu = { uCard: [card.x, card.y, card.w, card.h], uStencil: stencil };
    const both = (a, b, map, gate) => { prog.use().set({ ...u, ...cu, uMap: map, uGate: gate, uCoat: 0 }); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); into(a); gl.drawArrays(mode, 0, count); if (b) { prog.set({ uCoat: 1 }); if (max) gl.blendEquation(gl.MAX); into(b); gl.drawArrays(mode, 0, count); gl.blendEquation(gl.FUNC_ADD); } };
    both(paint, coat, full(), card.on ? 1 : 0); if (card.on) both(card.ink, null, [card.x, card.y, card.w, card.h], 2); gl.disable(gl.BLEND);
  };
  let seed = .1; const mixed = [0, 0, 0];
  /** Spray from a to b. dose: how much paint, in coats times square pixels. */
  function spray(ax, ay, bx, by, R, dose, can, loose, soft = .2, runny = 1) {
    seed = (seed + .61803) % 1; const c = CANS[can], cx = (ax + bx) / 2, cy = (ay + by) / 2;
    /* wet paint underneath tints what lands on it */
    const gi = clamp(Math.floor(cy / G.s), 0, G.h - 1) * G.w + clamp(Math.floor(cx / G.s), 0, G.w - 1), pick = clamp((G.wet[gi] - .5) * .05, 0, .13) * (1 - c.metal) * runny; mixed[0] = lerp(c.lin[0], G.r[gi], pick); mixed[1] = lerp(c.lin[1], G.g[gi], pick); mixed[2] = lerp(c.lin[2], G.b[gi], pick);
    const u = { uA: [ax, ay], uB: [bx, by], uR: R, uInk: mixed, uMetal: c.metal, uSeed: seed, uSoft: soft };
    lay(F.MIST, { ...u, uDose: dose * (1 - loose) }, 4, gl.TRIANGLE_STRIP);
    const n = Math.min(2600, Math.round(dose * loose / 1.5 + 5 + Math.hypot(bx - ax, by - ay) * .3)); lay(F.DROPS, { ...u, uPx: S.ps, uMin: Math.max(.62, S.K ** .5) }, n, gl.POINTS);
    /* the same coat, on the coarse grid */
    const l = Math.max(Math.hypot(bx - ax, by - ay), .6), dx = (bx - ax) / l, dy = (by - ay) / l, q = R * 1.4, s = R * .5, x0 = Math.max(0, Math.floor((Math.min(ax, bx) - q) / G.s)), x1 = Math.min(G.w - 1, Math.floor((Math.max(ax, bx) + q) / G.s)), y0 = Math.max(0, Math.floor((Math.min(ay, by) - q) / G.s)), y1 = Math.min(G.h - 1, Math.floor((Math.max(ay, by) + q) / G.s));
    const per = runny * dose * .86 / (Math.max(l, s * 2) * s * 2.6); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = (x + .5) * G.s - ax, py = (y + .5) * G.s - ay, t = clamp(px * dx + py * dy, 0, l), ex = px - dx * t, ey = py - dy * t, k = per * Math.exp(-(ex * ex + ey * ey) / (2 * s * s)); if (k < .002) continue; const i = y * G.w + x, a = Math.min(1, k * 1.6); G.wet[i] += k; G.r[i] = lerp(G.r[i], mixed[0], a); G.g[i] = lerp(G.g[i], mixed[1], a); G.b[i] = lerp(G.b[i], mixed[2], a); G.m[i] = lerp(G.m[i], c.metal, a);
      if (G.wet[i] > G.lim[i] && (y + .5) * G.s < S.ledge - 6) { const m = Math.min(3.2, G.wet[i] * .42) * (.6 + dice() * .8); run((x + dice()) * G.s, (y + .5) * G.s, m, (1.5 + m * .55 + dice() * .7) * Math.max(.7, S.K), [G.r[i], G.g[i], G.b[i]], G.m[i]); for (let v = -1; v <= 3; v++) for (let w2 = -3; w2 <= 3; w2++) { const j = i + v * G.w + w2; if (j >= 0 && j < G.wet.length) G.wet[j] *= .52; } } }
  }
  function drip(dt) {
    for (let i = runs.length - 1; i >= 0; i--) { const d = runs[i]; if ((d.wait -= dt) > 0) continue; const want = (26 + 78 * d.m) * S.K * (.55 + .75 * Math.max(0, noise(d.seed, stage.t * 1.6))); d.v += (want - d.v) * Math.min(1, dt * 5); const dy = d.v * dt, x2 = d.x + noise(d.y * .03 / S.K, d.seed) * .16 * dy, y2 = d.y + dy, w = d.w * (.52 + .48 * d.m / d.m0);
      d.m -= dy / S.K * .017 * (1 + .25 / d.m0); const over = d.m <= .04 || y2 > S.h - 4; lay(F.RUN, { uA: [d.x, d.y], uB: [x2, y2], uR: w, uThick: over ? 3.4 : 2.1, uEdge: .55 / Math.max(w * S.ps, .6), uInk: d.ink, uMetal: d.metal }, 4, gl.TRIANGLE_STRIP, true); if (over) lay(F.RUN, { uA: [x2, y2 - w * .4], uB: [x2, y2 + w * .5], uR: w * 1.35, uThick: 4, uEdge: .4 / Math.max(w * S.ps, .6), uInk: d.ink, uMetal: d.metal }, 4, gl.TRIANGLE_STRIP, true); d.x = x2; d.y = y2; if (over) runs.splice(i, 1); }
  }

  /* ---- taking it back */
  const past = [];
  const snap = () => { const same = (t) => { const c = target(gl, t.w, t.h); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, c.fb); gl.blitFramebuffer(0, 0, t.w, t.h, 0, 0, t.w, t.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); return c; }; if (past.length >= 4) { const o = past.shift(); o.paint.free(); o.coat.free(); } past.push({ paint: same(paint), coat: same(coat) }); undo.disabled = false; };
  const back = () => { const s = past.pop(); if (!s) return; paint.free(); coat.free(); paint = s.paint; coat = s.coat; runs.length = 0; G.wet.fill(0); undo.disabled = !past.length; stage.pointer.idle = 0; sound.noise({ f: 900, to: 2400, d: .12, g: .08 }); };
  const wipe = { x: -1e5, go: false }; const clean = () => { if (wipe.go) return; wipe.go = true; wipe.x = -80 * S.K; runs.length = 0; sound.noise({ f: 500, to: 900, d: .9, g: .10, q: .4 }); };
  function save() {
    const w = paint.w, h = Math.round(Math.min(paint.h, (S.ledge - 2) * S.ps)), t = target(gl, paint.w, paint.h, { format: 'rgba8' }), slope = target(gl, paint.w, paint.h, { format: 'rg16f' }), alb = target(gl, paint.w, paint.h, { format: 'rgba8' }), hg = target(gl, paint.w, paint.h), R = [paint.w, paint.h];
    pass(gl, F.WALL_H, { ...place(), uRes: R, uWord: stencil, uFive: 5, uThree: 3 }, hg); pass(gl, F.WALL_S, { uH: hg, uRes: R, uStep: 2 / (S.ps * S.K) }, slope); pass(gl, F.WALL_A, { ...place(), uRes: R, uH: hg, uWord: stencil }, alb);
    pass(gl, F.VIEW, { ...place(), uRes: R, uSlope: slope, uAlbedo: alb, uPaint: paint, uCoats: coat, uCardInk: card.ink, uStencil: stencil, uCard: [0, 0, 0, 0], uHaze: [0, 0, 1, 0], uHand: [0, 0, 1, 0], uLift: [1, 0, 0, 1], uPx: S.ps, uWipe: -1e5, uFixture: 0, uT: 0, uMoth: new Float32Array(12), uCans: new Float32Array(8), uFoot: S.foot, uGirth: 1 }, t);
    const px = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.readPixels(0, paint.h - h, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null); for (const k of [t, slope, alb, hg]) k.free();
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h); for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); g.putImageData(im, 0, 0);
    c.toBlob((b) => saveFile(b, 'ray-wall.png'), 'image/png');
  }

  /* ---- controls: the cans are buttons */
  const hand = { can: 5, cap: 1, x: 0, y: 0, a: .42, press: 0, in: 1, far: 1, on: 0, flow: 0 };
  const row = CANS.map((c, i) => el('button', { type: 'button', className: 'can', title: c.name, 'aria-label': c.name + ' paint', ariaPressed: 'false', onclick: () => take(i) }));
  row.forEach((b, i) => b.style.setProperty('--c', CANS[i].c));   // where there is no room for cans, a dot of this colour
  const caps = CAPS.map((c, i) => el('button', { type: 'button', className: 'chip', ariaPressed: 'false', onclick: () => fit(i) }, c.name));
  const mask = el('button', { type: 'button', className: 'chip', ariaPressed: 'false', onclick: () => hold(!card.on) }, 'Stencil'), undo = el('button', { type: 'button', className: 'chip', disabled: true, onclick: back }, 'Undo');
  const wash = el('button', { type: 'button', className: 'chip', onclick: () => { if (!wipe.go) { snap(); clean(); } } }, 'Buff it'), keep = el('button', { type: 'button', className: 'chip', onclick: save }, 'Save');
  ui.className = 'wall-ui'; ui.append(el('div', { className: 'cans', role: 'group', 'aria-label': 'Paint' }, row), el('div', { className: 'dock wall-dock' }, el('div', { className: 'set', role: 'group', 'aria-label': 'Cap' }, caps), el('div', { className: 'set' }, mask, undo, wash, keep)));
  function seat() { row.forEach((b, i) => Object.assign(b.style, S.half ? { left: '', top: '', width: '', height: '' } : { left: S.cans[i] - S.gap / 2 + 'px', top: S.foot - S.canH * 1.04 + 'px', width: S.gap + 'px', height: S.canH * 1.08 + 'px' })); }
  const show = () => { row.forEach((b, i) => b.setAttribute('aria-pressed', i === hand.can)); caps.forEach((b, i) => b.setAttribute('aria-pressed', i === hand.cap)); mask.setAttribute('aria-pressed', card.on); };
  const rattle = () => { for (let i = 0; i < 5; i++) sound.noise({ f: 2600 + (i % 2) * 900, q: 5, d: .035, g: .16, when: (sound.ctx?.currentTime || 0) + i * .075 }); };
  function take(i, quiet) { if (i !== hand.can) { hand.can = i; hand.in = 0; if (!quiet) rattle(); } show(); }
  function fit(i, quiet) { hand.cap = i; if (!quiet) sound.tone({ f: 900, to: 500, d: .04, g: .12, type: 'square' }); show(); }
  function hold(on) { card.on = on; if (on) { blank(card.ink); const w = S.low ? 2 * (S.rim - 58) : S.phone || S.half ? Math.min(S.w - 28, 2 * (S.rim - S.top + 22)) : Math.min(S.w * .56, 860 * S.K); card.w = w; card.h = w / 2; card.x = S.low ? Math.max((S.w - w) / 2, 186) : (S.w - w) / 2; card.y = pilot.cy() - card.h / 2; card.z.x = 1; card.z.to = 0; hint('Spray through it, then lift it off.'); } else { card.z.to = 1; hint('Hold to spray. Hold still and it drips.'); } sound.noise({ f: on ? 700 : 1500, to: on ? 300 : 2600, d: .16, g: .12, type: 'lowpass' }); show(); }
  addEventListener('keydown', (e) => { if (e.target.closest('input,textarea') || e.altKey) return; const n = +e.key; if (n >= 1 && n <= 8) { hands(); take(n - 1); } else if (/^[zZ]$/.test(e.key)) { hands(); back(); } });

  /* ---- the autopilot: one piece, start to finish, in under six seconds */
  const pilot = {
    t: 0, n: 0, rest: 0, plan: null, i: 0, s: 0, x: 0, y: 0, on: false, was: false,
    cy: () => (S.phone || S.half ? (S.top + S.rim) / 2 : S.low ? (50 + S.rim) / 2 : document.documentElement.classList.contains('clean') ? S.h * .44 : (104 + S.rim) / 2 + 4 * S.K),
    make() {
      const look = LOOKS[this.n % LOOKS.length], W = S.phone || S.half ? Math.min(S.w > 540 ? S.w * .86 : S.w - 44, (S.rim - S.top + (S.lit ? 22 : 4)) * 2.38) : S.low ? (S.rim - 70) * 2.38 : Math.min(S.w * (S.bare ? .70 : S.w <= 860 ? .8 : .56), 860 * S.K), k = W / 243, X0 = S.low ? Math.max(S.w / 2 - W / 2, 186) : S.w / 2 - W / 2, Y0 = this.cy() - 51 * k, plan = [], g = document.createElement('canvas').getContext('2d');
      const letter = (L) => { const c = Math.cos(L.a), s = Math.sin(L.a), w = GLYPHS[L.ch].w, d = GLYPHS[L.ch].d, shape = new Path2D(d); return { front: L.front, d, m: ([x, y]) => { const u = (x - w / 2) * L.k, v = (y - 50) * L.k; return [X0 + (L.x + w / 2 + c * u - s * v) * k, Y0 + (50 + L.y + s * u + c * v) * k]; }, has: (X, Y) => { const a = (X - X0) / k - L.x - w / 2, b = (Y - Y0) / k - 50 - L.y; return g.isPointInPath(shape, (c * a + s * b) / L.k + w / 2, (c * b - s * a) / L.k + 50); } }; };
      const S1 = LETTERS.map(letter), top = S1.find((q) => q.front), shift = (dx, dy) => ([x, y]) => [x + dx * k, y + dy * k];
      /* the A stands in front: strokes of the others stop where it covers them */
      const behind = (q, pts) => { if (q.front) return [pts]; const out = []; let cur = []; for (const p of pts) { if (top.has(p[0], p[1])) { if (cur.length > 4) out.push(cur); cur = []; } else cur.push(p); } if (cur.length > 4) out.push(cur); return out; };
      const phase = (t0, t1, list) => { const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); let len = 0, last = null; for (const s of list) { if (last) len += far(s.pts[0], last) * .25; for (let i = 1; i < s.pts.length; i++) len += far(s.pts[i], s.pts[i - 1]); last = s.pts.at(-1); } const v = len / (t1 - t0); let t = t0; last = null; for (const s of list) { if (last) t += far(s.pts[0], last) * .25 / v; plan.push({ ...s, t, v }); for (let i = 1; i < s.pts.length; i++) t += far(s.pts[i], s.pts[i - 1]) / v; last = s.pts.at(-1); } };
      const lines = (over) => S1.flatMap((q) => outline(q.d, over).flatMap((p) => behind(q, p.map(q.m)))), order = [S1[0], S1[2], S1[1]];
      phase(.12, .92, lines(0).map((p) => ({ pts: p.map(shift(5.4, 5.6)), r: k * 7, can: look.line, cap: 1, coat: 1.7, soft: 0 })));
      phase(1.0, 2.05, order.flatMap((q) => fillIn(q.d, 15, 8).map((p) => ({ pts: p.map(q.m), r: k * 12.4, can: look.fill, cap: 2, coat: 1.5, soft: .25 }))));
      phase(2.12, 2.62, order.flatMap((q) => fillIn(q.d, 13, 9).filter((p) => p[4][1] > 60).map((p) => ({ pts: p.map(q.m), r: k * 13, can: look.fade, cap: 2, coat: .5 + (p[4][1] - 60) * .028, soft: .9 }))));
      phase(2.72, 3.92, lines(1.6).map((p) => ({ pts: p, r: k * 3.7, can: look.line, cap: 1, coat: 2.7, soft: 0 })));
      const shine = [[0, [[10, 13], [24, 11.5], [41, 12]]], [0, [[48, 13.2], [51, 14.2]]], [0, [[10.5, 23], [10.5, 36]]], [1, [[49.5, 27], [38.5, 49]]], [1, [[35.5, 55], [34, 58]]], [2, [[13, 10], [30, 10]]], [2, [[18, 19], [23, 28.5]]], [2, [[72, 10], [79, 10]]]], star = (x, y, r) => [[0, -1], [1, 0], [0, 1], [-1, 0]].flatMap(([a, b]) => [[0, .42, 1.75], [.34, .7, 1.15], [.62, 1, .7]].map(([i, j, w]) => ({ w, p: [[x + a * r * i, y + b * r * i], [x + a * r * j, y + b * r * j]] })));
      phase(4.05, 4.85, shine.map(([i, p]) => ({ pts: p.map(S1[i].m), r: k * 1.9, can: 0, cap: 0, coat: 1.35, soft: 0 })).concat(star(94, 2, 13).map((q) => ({ pts: q.p.map(S1[2].m), r: k * q.w, can: 0, cap: 0, coat: 1.3, soft: 0 }))));
      phase(5.0, 5.75, TAG.map((p) => ({ pts: p.map(([x, y]) => [X0 + (214 + x * .8) * k, Y0 + (113 + y * .66) * k]), r: k * 1.35, can: look.tag, cap: 0, coat: 1.3, soft: 0 })));
      this.plan = plan; this.t = 0; this.i = 0; this.s = 0; const f = plan[0].pts[0]; this.x = f[0]; this.y = f[1]; this.look = look; this.wet = [[0, 12, 103, 1.0], [2, 63, 102, 1.7], [1, 22, 102, .7], [0, 60, 102, 1.4], [1, 78, 102, .9], [1, 51, 102, .5]].map(([i, x, y, m], j) => ({ p: S1[i].m([x, y]), m, t: 2.95 + j * .31 }));
    },
    step(dt, quiet) {
      if (!quiet && (this.rest -= dt) > 0) { this.on = false; return; } if (!this.plan) this.make(); const t0 = this.t, t1 = (this.t += dt); this.on = false;
      for (const d of this.wet) if (d.t >= t0 && d.t < t1) { const c = CANS[this.look.line]; run(d.p[0], d.p[1], d.m, (1.7 + d.m * .6) * Math.max(.75, S.K), c.lin, c.metal); }
      while (this.i < this.plan.length) {
        const s = this.plan[this.i]; if (t1 < s.t) { const k = clamp((t1 - t0) / Math.max(s.t - t0, 1e-3)); this.x = lerp(this.x, s.pts[0][0], k); this.y = lerp(this.y, s.pts[0][1], k); break; }
        if (this.s === 0) { if (!quiet) { take(s.can, true); fit(s.cap, true); } this.x = s.pts[0][0]; this.y = s.pts[0][1]; this.k = 1; this.s = 1e-6; }
        let go = (t1 - Math.max(s.t, t0)) * s.v; this.on = true; if (!quiet) hand.flow = 1;
        while (go > 0 && this.k < s.pts.length) { const [x, y] = s.pts[this.k], l = Math.hypot(x - this.x, y - this.y), d = Math.min(l, go); const nx = l > 1e-4 ? lerp(this.x, x, d / l) : x, ny = l > 1e-4 ? lerp(this.y, y, d / l) : y; if (d > 0) this.put(nx, ny, s, d); this.x = nx; this.y = ny; go -= d; if (d >= l - 1e-4) this.k++; }
        this.flush(s); if (this.k >= s.pts.length) { this.i++; this.s = 0; } else break;
      }
      if (t0 < 10.5 && t1 >= 10.5) { if (this.mine) snap(); this.mine = false; clean(); } if (t1 > 12) { this.n++; this.plan = null; this.hold = null; }
    },
    /* gather tiny steps into strokes long enough to be worth drawing, but never cut a corner */
    put(x, y, s, d) { if (!this.a) { this.a = [this.x, this.y]; this.len = 0; } const ux = x - this.a[0], uy = y - this.a[1], l = Math.hypot(ux, uy); this.len += d; if (this.len - l > .35 || this.len > s.r * 4) { this.b = [this.x, this.y]; this.len -= d; this.flush(s); this.a = [this.x, this.y]; this.len = d; } this.b = [x, y]; },
    flush(s) { if (!this.a || !this.b || this.len < .01) { this.a = null; return; } spray(this.a[0], this.a[1], this.b[0], this.b[1], s.r, s.coat * this.len * s.r * 1.55, s.can, CAPS[s.cap].loose * .5, s.soft, s.cap === 1 ? .62 : s.cap ? .8 : .3); this.a = null; this.b = null; },
  };
  stage.auto = () => ({ x: pilot.x, y: pilot.y, down: pilot.on });
  /* the autopilot finishes its piece in a hurry and hands over the can: to a hand on the wall, a tap on a button or a key */
  const takeOver = () => { const first = !pilot.was && !pilot.done; pilot.was = false; pilot.done = true; if (!pilot.plan) { pilot.make(); if (!first) pilot.i = pilot.plan.length; } pilot.rush = pilot.i < pilot.plan.length; fit(1, true); if (P.type !== 'mouse' || hand.can === 0) take(3, true); };
  function hands() { if (P.auto && P.idle > 0 && stage._raw) Object.assign(stage._raw, { x: P.x, y: P.y }); P.user = true; P.idle = 0; if (pilot.was || !pilot.plan) takeOver(); }
  ui.addEventListener('click', hands, true);
  stage.onResize(fitWall);

  /* every point the mouse passed, not one per frame */
  const trail = []; stage.canvas.addEventListener('pointermove', (e) => { const b = stage.canvas.getBoundingClientRect(); for (const c of e.getCoalescedEvents?.() || [e]) trail.push(c.clientX - b.left, c.clientY - b.top); if (e.pointerType === 'pen' && e.pressure) hand.pen = e.pressure; }, { passive: true });
  let shift = false; addEventListener('keydown', (e) => { if (e.key === 'Shift') shift = true; }); addEventListener('keyup', (e) => { if (e.key === 'Shift') shift = false; });
  const moths = new Float32Array(12); let air = 0; const hiss = sound.bed({ type: 'highpass', f: 3200, q: .5 }); let last = null, dry = 0, step = 0; const smoothed = [0, 0];

  stage.run((dt, t) => {
    if (stage.frame === 2) { cover(); stage.canvas.style.opacity = stage.canvas.style.pointerEvents = ''; if (!CAP && !calm()) stage.canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: 'ease-out' }); }
    const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight; let press = false;
    if (P.wheel) hand.far = clamp(hand.far * Math.exp(P.wheel * .0011), .45, 2.4);
    if (P.auto && !calm()) { pilot.was = true; pilot.step(dt); press = pilot.on; trail.length = 0; last = null; hand.tx = pilot.x; hand.ty = pilot.y; }
    else {
      if (pilot.was || !pilot.plan) takeOver();
      if (pilot.rush) { pilot.step(.22, true); pilot.t = Math.min(pilot.t, 9); pilot.rush = pilot.i < pilot.plan.length; if (!pilot.rush) pilot.t = Math.max(pilot.t, 9.5); } pilot.rest = 40;
      press = P.down && P.y < S.h && !P.auto; const c = CAPS[hand.cap], far = hand.far * (shift ? 1.8 : 1) * (hand.pen ? lerp(1.7, .7, hand.pen) : 1), R = c.r * S.K * far;
      if (P.pressed && !P.auto) { snap(); pilot.mine = true; last = [P.x, P.y]; smoothed[0] = P.x; smoothed[1] = P.y; trail.length = 0; if (!wipe.go) hint(card.on ? 'Spray through it, then lift it off.' : P.type === 'mouse' ? 'Scroll to step back. Hold still and it drips.' : 'Hold still and it drips.'); }
      if (press && last) { const pts = trail.length ? trail : [P.x, P.y]; let len = 0, x = last[0], y = last[1]; for (let i = 0; i < pts.length; i += 2) { len += Math.hypot(pts[i] - x, pts[i + 1] - y); x = pts[i]; y = pts[i + 1]; } const dose = c.flow * S.K * S.K * dt / Math.max(.6, far ** .35) * hand.flow; hand.flow = damp(hand.flow, 1, 22, dt); x = last[0]; y = last[1]; const soft = clamp((far - .6) * .6 + (hand.cap === 2 ? .25 : 0)); if (len < .5) spray(x, y, P.x, P.y, R, dose, hand.can, c.loose, soft); else for (let i = 0; i < pts.length; i += 2) { const l = Math.hypot(pts[i] - x, pts[i + 1] - y); if (l < 1.2 && i < pts.length - 2) continue; if (l > 0) spray(x, y, pts[i], pts[i + 1], R, dose * l / len, hand.can, c.loose, soft); x = pts[i]; y = pts[i + 1]; } last = [x, y]; }
      else { hand.flow = .35; last = null; } trail.length = 0; hand.tx = P.x; hand.ty = P.y;
    }
    drip(dt);
    if (press || runs.length || pilot.rush) wetFor = 7; if ((wetFor -= dt) > 0 && (step = (step + 1) % 3) === 0) { pass(gl, F.LEVEL, { uTex: coat, uRes: [coat.w, coat.h], uDry: Math.exp(-dt * 3 * .20) }, spare); [coat, spare] = [spare, coat]; const q = Math.exp(-dt * 3 * .30); for (let i = 0; i < G.wet.length; i++) G.wet[i] *= q; }
    if (wipe.go) { wipe.x += dt * S.w * 1.25; if (wipe.x > S.w + 90) { if (wipe.x < S.w * 5) { blank(paint); blank(coat); G.wet.fill(0); } wipe.go = wipe.x < S.w + 700 * S.K; if (!wipe.go) wipe.x = -1e5; } }

    /* the can in the hand */
    const seen = P.auto ? !calm() && pilot.rest <= 0 && pilot.t < 6.6 : P.type === 'mouse' ? P.inside : P.down || P.idle < 1.2; hand.on = damp(hand.on, seen && hand.ty < (S.half ? S.foot - 8 : S.foot - S.canH * .2) ? 1 : 0, 14, dt); hand.in = Math.min(1, hand.in + dt * 5); hand.press = damp(hand.press, press ? 1 : 0, 30, dt);
    const k = 1 - Math.exp(-dt * 34), ox = hand.x; hand.x += (hand.tx - hand.x) * k; hand.y += (hand.ty - hand.y) * k; const vx = (hand.x - ox) / dt / S.K; hand.a = damp(hand.a, clamp(-.42 - vx * .00016, -.72, -.10), 9, dt);
    hiss.level(press ? .055 + .03 * CAPS[hand.cap].r / 50 : 0); hiss.freq(2600 + Math.min(3400, Math.hypot(P.vx, P.vy) * 1.6)); stage.canvas.style.cursor = 'none';
    const zz = card.z.step(dt); card.alpha = damp(card.alpha, card.on ? 1 : 0, card.on ? 16 : 9, dt);

    if (!calm() || !air) air += dt; for (let i = 0; i < 3; i++) { const a = air * (1.1 + i * .37) + i * 2.1, r = 62 + 46 * noise(air * .9, i * 7) + 26 * Math.sin(air * 2.3 + i), j = i * 4; moths[j] = S.w / 2 + (Math.cos(a) * r * 1.7 + 14 * noise(air * 5, i, 3)) * S.K; moths[j + 1] = (S.lamp[0] + 25 + Math.abs(Math.sin(a * .83 + i)) * r * .95 + 12 * noise(air * 5, i, 9)) * S.K; moths[j + 2] = (3.4 + i * .5) * Math.max(.75, S.K); moths[j + 3] = Math.sin(a * 1.7) * 1.1; }
    for (let i = 0; i < 8; i++) uCans[i] = i === hand.can && hand.on > .5 ? 0 : S.cans[i];
    const c = CANS[hand.can], far = hand.far * (shift ? 1.8 : 1), dir = [-Math.sin(hand.a), Math.cos(hand.a)], size = 252 * S.K * lerp(.94, 1.14, clamp((far - .45) / 2)) * (S.phone ? 1.05 : 1), rise = ease.out(hand.in);
    const common = { ...place(), uRes: [W, H] }, cw = card.alpha > .01 ? card.w : 0;
    pass(gl, F.VIEW, { ...common, uSlope: wall[0], uAlbedo: wall[1], uPaint: paint, uCoats: coat, uCardInk: card.ink, uStencil: stencil, uCard: [card.x + zz * S.w * .03, card.y - zz * 130 * S.K, cw, card.h], uLift: [zz, card.alpha, ...dir], uPx: Math.max(1, W / paint.w), uWipe: wipe.x, uT: air, uFixture: 1, uMoth: moths,
      uHaze: [hand.x, hand.y, CAPS[hand.cap].r * S.K * 2.3 * far + 14 * S.K, press ? .5 * hand.press : .5 * hand.press * hand.press], uHazeInk: c.lin, uHand: [hand.x, hand.y, .7 + .5 * far, hand.on], uCans, uFoot: S.foot, uGirth: S.girth });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(vao); gl.viewport(0, 0, W, H); F.CAN.use().set({ ...common, uTag: tag });
    for (let i = 0; i < 8; i++) { const away = i === hand.can ? hand.on : 0; if (away > .98 || S.half) continue; const q = CANS[i]; F.CAN.set({ uPose: [S.cans[i], S.foot - away * 60 * S.K, S.canH, 0], uPivot: 0, uFrom: .022, uInk: q.lin, uMetal: q.metal, uTip: CAPS[1].tip, uPress: 0, uTurn: i * .013 - .02, uAlpha: 1 - away }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    if (hand.on > .01) { F.CAN.set({ uPose: [hand.x + (1 - rise) * 40 * S.K, hand.y + (1 - rise) * 130 * S.K, size, hand.a], uPivot: .957, uFrom: .006, uInk: c.lin, uMetal: c.metal, uTip: CAPS[hand.cap].tip, uPress: hand.press, uTurn: .05 + (hand.x / S.w - .5) * .10, uAlpha: hand.on * smooth(0, .5, hand.in) }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    gl.disable(gl.BLEND);
  });
  show(); window.__ready = true;
});
