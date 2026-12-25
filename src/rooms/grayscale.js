/*
 * GRAYSCALE: one colour film, eight ways to lose its colour. Every frame goes through the same first steps (how dark is it here,
 * what does it look like out of focus, which way does the form run) and then through one of eight presses.
 */
import { play as play_, rest } from '../engine/alive.js';
import { Stage, calm, warming, CAP } from '../engine/stage.js';
import { room, start, el } from '../engine/frame.js';
import { context, Program, pass, texture, target, loadImage, GLSL } from '../engine/gl.js';
import { clamp, lerp, ease, smooth, rng, TAU } from '../engine/math.js';
import { GLYPHS } from '../glyphs.js';

/* ---------------------------------------------------------------- the film, placed on the page. p is in css px, y down */
const SHOT = `uniform sampler2D uFilm; uniform vec2 uRes; uniform vec4 uBox, uHang; uniform vec3 uGround; uniform float uKey, uFlip;
vec2 place(vec2 p){ vec2 d = p - uHang.xy; d = vec2(uHang.z * d.x + uHang.w * d.y, uHang.z * d.y - uHang.w * d.x) + uHang.xy; d = (d - uBox.xy) / uBox.zw; if (uFlip > .5) d.x = 1. - d.x; return d; }
vec3 film(vec2 uv){ vec2 q = uv; if (uKey > .5 && q.y < .01) q.y = .01 + abs(mod(.08 - q.y, .14) - .07); vec3 c = texture(uFilm, clamp(q, .003, .997)).rgb; if (uKey < -.5) return c; float e = max(max(-uv.x, uv.x - 1.), uv.y - 1.); if (uKey < .5) e = max(e, -uv.y); return mix(c, uGround, smoothstep(-.06, -.004, e)); }`;
/* how dark, how light, the form, and what belongs to the subject. Tone fades out where words stand */
const KEEP = `uniform vec4 uA, uB, uC; uniform float uBare; float box(vec2 p, vec4 r, float s){ return smoothstep(0., s, length(max(max(r.xy - p, p - r.zw), 0.))); }
float keep(vec2 p){ return uBare > .5 ? 1. : min(box(p, uA, 90.), min(box(p, uB, 60.), box(p, uC, 50.))); }
`;
const KEY = `float key(vec3 c){ return 1. - smoothstep(.07, .17, (c.b - c.r) / (c.r + c.g + c.b + .04)); }
`;
const TONE = SHOT + KEEP + KEY + `uniform sampler2D uSoft; uniform vec2 uSize; uniform vec3 uLv; uniform float uDark;
void main(){ vec2 p = gl_FragCoord.xy / uSize * uRes, uv = place(p); vec3 c = film(uv); float m = 1., rim = 0.;
  if (uKey > .5) { m = key(c); float e = 2.6 / uBox.z; rim = m * (1. - min(min(key(film(uv + vec2(e, 0))), key(film(uv - vec2(e, 0)))), min(key(film(uv + vec2(0, e))), key(film(uv - vec2(0, e)))))); }
  float L = sqrt(dot(c * c, vec3(.2126, .7152, .0722))), l = pow(clamp((L - uLv.x) / (uLv.y - uLv.x), 0., 1.), uLv.z); vec4 s = texture(uSoft, p / uRes); float sharp = clamp(l + .6 * (l - s.b / max(s.a, .15)), 0., 1.);
  float ground = .06 + .13 * smoothstep(.15, 1., (p.x / uRes.x + 1. - p.y / uRes.y) * .5), k = keep(p);
  o = vec4(mix(uDark, mix(ground, max(1. - sharp, rim * .75), m), k), sharp * m * k, l * m, m); }`;
const DOWN = `uniform sampler2D uSrc; uniform vec2 uSize, uStep; void main(){ vec2 uv = gl_FragCoord.xy / uSize; vec4 s = vec4(0); float n = 0.; for (int i = -4; i <= 4; i++) { float w = exp(-float(i * i) / 7.); s += texture(uSrc, uv + uStep * float(i)) * w; n += w; } o = s / n; }`;
/* which way the form runs: the average direction of change, with rings round the subject where nothing changes */
const TENSOR = `uniform sampler2D uSoft; uniform vec2 uSize, uMid; void main(){ vec2 uv = gl_FragCoord.xy / uSize, e = 1. / uSize; vec4 a = texture(uSoft, uv + vec2(e.x, 0)) - texture(uSoft, uv - vec2(e.x, 0)), b = texture(uSoft, uv + vec2(0, e.y)) - texture(uSoft, uv - vec2(0, e.y)); vec2 g = vec2(a.b + a.a * .25, b.b + b.a * .25), r = normalize(gl_FragCoord.xy - uMid * uSize + .01); o = vec4(g.x * g.x - g.y * g.y + (r.x * r.x - r.y * r.y) * 6e-5, 2. * g.x * g.y + 2. * r.x * r.y * 6e-5, dot(g, g), 1.); }`;

/* ---------------------------------------------------------------- the eight presses */
const PRINT = `uniform sampler2D uTone, uSoft; uniform vec2 uRes, uDev; uniform float uPx, uPol, uTime; uniform vec3 uPaper, uInk;
vec2 here(){ return vec2(gl_FragCoord.x, uDev.y - gl_FragCoord.y) / uPx; }
float amt(vec2 p){ vec2 t = texture(uTone, p / uRes).rg; return mix(t.x, t.y, uPol); }
vec4 soft(vec2 p){ vec2 s = vec2(textureSize(uSoft, 0)), q = p / uRes * s - .5, f = fract(q); q -= f; vec2 w0 = (1. - f) * (1. - f) * (1. - f) / 6., w1 = (4. - 6. * f * f + 3. * f * f * f) / 6., w3 = f * f * f / 6., w2 = 1. - w0 - w1 - w3, g0 = w0 + w1, g1 = w2 + w3, a = (q - .5 + w1 / g0) / s, b = (q + 1.5 + w3 / g1) / s; return (texture(uSoft, a) * g0.x + texture(uSoft, vec2(b.x, a.y)) * g1.x) * g0.y + (texture(uSoft, vec2(a.x, b.y)) * g0.x + texture(uSoft, b) * g1.x) * g1.y; }
vec2 turn(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c * p.x + s * p.y, c * p.y - s * p.x); }
/* a round dot that covers exactly this much of its cell */
float dot_(vec2 q, float cell, float a){ float r = a < .785 ? sqrt(a / 3.14159) : mix(.5, .7072, pow((a - .785) / .215, .55)); return a < .004 ? 0. : clamp((r - length(fract(q) - .5)) * cell * uPx + .5, 0., 1.); }
` + GLSL.hash + GLSL.noise;
const HALFTONE = PRINT + `uniform float uCell; void main(){ vec2 p = here(); float a = amt(p); a = clamp(a * 1.06 - .01, 0., 1.); vec2 q = turn(p, .7854) / uCell; float k = dot_(q, uCell, a + (vnoise(p * 1.7) - .5) * .05 * step(.02, a)); o = vec4(mix(uPaper, uInk, k * .97), 1.); }`;
const ENGRAVE = PRINT + `uniform float uCell;
/* one set of lines: they bend over the form, swell with the dark and break up into flicks in the light */
float lines(vec2 p, float ang, float sp, float h, float cover, float a){ vec2 q = turn(p, ang); float f = (q.y + h) / sp, g = max(length(vec2(dFdx(f), dFdy(f))), 1e-4), id = floor(f), u = q.x / 23. + hash11(id + ang * 7.) * 9., duty = smoothstep(-.02, .17, a), w = cover * .5 * smoothstep(0., .22, duty * .5 + .06 - abs(fract(u) - .5) * step(duty, .985)); return clamp((w - abs(fract(f) - .5)) / g + .5, 0., 1.) * step(.004, w) * smoothstep(.004, .03, a); }
void main(){ vec2 p = here(); float a = amt(p); vec4 s = soft(p); float h = (s.b - .35) * 30. * s.a + sin(p.x / 170. + p.y / 90.) * 5.; float k = lines(p, -.30, uCell, h, mix(.10, .66, pow(a, .85)), a); float b = smoothstep(.46, .98, a); if (b > 0.) k = max(k, lines(p, .62, uCell * 1.04, -h * .8, .56 * b, 1.) ); float c = smoothstep(.80, 1., a); if (c > 0.) k = max(k, lines(p, -1.22, uCell * 1.1, h * .5, .5 * c, 1.)); o = vec4(mix(uPaper, uInk, k), 1.); }`;
const DITHER = PRINT + `uniform sampler2D uBlue; uniform float uK, uMode; float bayer(ivec2 p){ int x = p.x & 7, y = p.y & 7, z = x ^ y; return (float(((y & 1) << 5) | ((z & 1) << 4) | ((y & 2) << 2) | ((z & 2) << 1) | ((y & 4) >> 1) | ((z & 4) >> 2)) + .5) / 64.; }
void main(){ vec2 f = vec2(gl_FragCoord.x, uDev.y - gl_FragCoord.y); ivec2 c = ivec2(floor(f / uK)); float a = amt((vec2(c) + .5) * uK / uPx), row = float(c.y) * uK / uDev.y; float t = row < uMode ? texelFetch(uBlue, c & 63, 0).r * .996 + .002 : bayer(c); o = vec4(mix(uPaper, uInk, step(t, clamp(pow(a, 1.28) * 1.04 - .01, 0., 1.))), 1.); }`;
const PICK = `uniform sampler2D uTone, uShape, uOld; uniform vec2 uRes, uCellCss; uniform int uCount; void main(){ ivec2 c = ivec2(gl_FragCoord.xy); float t[6]; float sum = 0.; for (int i = 0; i < 6; i++) { vec2 p = (vec2(c) + (vec2(i % 2, i / 2) + .5) / vec2(2, 3)) * uCellCss; t[i] = pow(texture(uTone, p / uRes).g, .62) * .86; sum += t[i]; } sum /= 6.; int old = int(texelFetch(uOld, c, 0).r * 255. + .5), k = 0; float best = 1e9;
  for (int j = 0; j < uCount; j++) { vec4 a = texelFetch(uShape, ivec2(j, 0), 0), b = texelFetch(uShape, ivec2(j, 1), 0); vec4 d = a - vec4(t[0], t[1], t[2], t[3]); vec2 e = b.xy - vec2(t[4], t[5]); float s = b.z - sum, q = dot(d, d) + dot(e, e) + 5. * s * s; q += .055 * fract(sin(float(j) * 12.99 + float(c.x) * 78.23 + float(c.y) * 37.72) * 43758.5); if (j > 0 && j < 13) q += .03; if (b.a > .5) q += .10; if (j == old) q -= .03; if (q < best) { best = q; k = j; } } o = vec4(float(k) / 255., 0., 0., 1.); }`;
const TYPE = PRINT + `uniform sampler2D uPick, uAtlas; uniform vec2 uCellDev; void main(){ vec2 f = vec2(gl_FragCoord.x, uDev.y - gl_FragCoord.y); ivec2 c = ivec2(f / uCellDev), q = ivec2(f - vec2(c) * uCellDev); int k = int(texelFetch(uPick, c, 0).r * 255. + .5); o = vec4(mix(uPaper, uInk, texelFetch(uAtlas, ivec2(k * int(uCellDev.x) + q.x, q.y), 0).r), 1.); }`;
const RISO = PRINT + KEEP + `uniform sampler2D uBlue; uniform float uCell, uSide; void main(){ vec2 p = here(); vec2 off = vec2(3.6, -2.4) + (p - uRes * .5) * .0022; float d1 = texture(uTone, p / uRes).r, d2 = texture(uTone, (p + off) / uRes).r;
  float c1 = smoothstep(.22, 1.02, d1), c2 = clamp(d2 * 1.15, 0., .96) * (1. - .45 * smoothstep(.7, 1., d2)) * mix(1., keep(p + off), uSide); ivec2 g = ivec2(floor(p * 1.0 * max(1., floor(uPx)) / max(1., floor(uPx * 1.25)))); float k1 = step(texelFetch(uBlue, g & 63, 0).r * .99 + .006, c1), k2 = dot_(turn(p + off, 1.309) / uCell, uCell, c2);
  float w1 = .90 + .10 * vnoise(p * vec2(.012, .5)) - .10 * vnoise(p * .55), w2 = .94 + .06 * vnoise(p * vec2(.4, .015)) - .10 * vnoise(p * .6 + 9.); vec3 c = uPaper * mix(vec3(1), vec3(1., .30, .52), k2 * w2) * mix(vec3(1), vec3(.04, .30, .62), k1 * w1); o = vec4(c, 1.); }`;
/* contour lines lit from the north-west: white on the sunny side, black in the shade, thick where the slope faces the light */
const CONTOUR = PRINT + KEEP + `uniform float uN, uKeyed, uSide; float rise(vec2 p){ vec4 s = soft(p); vec2 t = texture(uTone, p / uRes).rg; float hills = .34 * vnoise(p / 263.17 + 3.31) + .15 * vnoise(p / 121.43 + 11.73); return mix(s.b, mix(hills * .62, .24 + .76 * s.b, smoothstep(.1, .9, s.a)), uKeyed); }
void main(){ vec2 p = here(); float e = 1.37, h = rise(p), hx = rise(p + vec2(e, 0)) - rise(p - vec2(e, 0)), hy = rise(p + vec2(0, e)) - rise(p - vec2(0, e)); vec2 g = vec2(hx, hy) / (2. * e) * uN; float f = h * uN, sl = length(g), lit = dot(g, normalize(vec2(1., 1.2))) / max(sl, 1e-5), d = abs(fract(f) - .5) / max(sl, 1e-4), w = .35 + 1.25 * abs(lit); float calm_ = smoothstep(.25, 1., keep(p)), k = clamp((w - d) * uPx + .5, 0., 1.) * smoothstep(.006, .016, sl) * calm_; float lev = floor(f + .5) / uN; float on = smoothstep(.2, .8, soft(p).a) * uKeyed, base = mix(uSide > .5 ? 0. : .9, .14, uKeyed); vec3 c = uPaper * mix(1., mix(1. + (lev - base) * mix(.2, .42, uKeyed), mix(.86, 1.20, clamp(lev, 0., 1.)), on), calm_); o = vec4(mix(c, lit > 0. ? vec3(.985) : vec3(.05), k), 1.); }`;
/* ink on lino before a cut is made */
const BLOCK = PRINT + KEEP + `void main(){ vec2 p = here(); float n = vnoise(p * .93 + .37) * .62 + vnoise(p * 2.31 + .71) * .38, worn = smoothstep(.45, .8, vnoise(p / 87.3 + 2.1)); o = vec4(mix(uInk, uPaper, smoothstep(.90 - .06 * worn, .97, n) * .5 * keep(p)), 1.); }`;
/* one cut of the gouge: a ribbon that follows the form for a moment, then lifts out */
const CUT_V = `precision highp sampler2D; uniform sampler2D uTone, uFlow; uniform vec2 uRes; uniform float uPx, uGrid, uCols, uWild; out vec2 vQ; out float vHalf; flat out float vSeed;
vec2 h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
vec2 way(vec2 p){ vec2 t = textureLod(uFlow, p / uRes, 0.).xy; float a = .5 * atan(t.y, t.x) + 1.5708; return vec2(cos(a), sin(a)); }
void main(){ vec2 c = vec2(mod(float(gl_InstanceID), uCols), floor(float(gl_InstanceID) / uCols)), r = h2(c + 7.), r2 = h2(c * 1.7 + 31.); vec2 p = (c + .5 + (r - .5) * .95) * uGrid - uGrid; float a = textureLod(uTone, p / uRes, 0.).g, bg = textureLod(uTone, p / uRes, 0.).r; float m = textureLod(uTone, p / uRes, 0.).a; a = max(pow(a, .82), (1. - m) * bg * 1.75 * uWild * (.75 + .5 * r.y));
  float big = smoothstep(.04, .80, a), len = mix(7., 19., r2.x) * (.55 + .6 * big) * uGrid / 10.5, wide = mix(0., .74, pow(big, 1.15)) * uGrid * mix(.8, 1.25, r2.y); vec2 d = way(p), d1 = way(p - d * len * .7), d2 = way(p + d * len * .7); d1 *= sign(dot(d1, d) + 1e-4); d2 *= sign(dot(d2, d) + 1e-4); if (wide < .35) { gl_Position = vec4(2., 2., 0., 1.); return; }
  float t = float(gl_VertexID / 2) / 7. * 2. - 1., s = float(gl_VertexID % 2) * 2. - 1.; vec2 bend = (d2 - d1) * .5, q = p + len * (d * t + bend * t * t * .5), tan_ = normalize(d + bend * t), n = vec2(-tan_.y, tan_.x); float u = (t + 1.) * .5, w = wide * pow(max(0., sin(3.14159 * pow(u, .62))), .7), hw = w * .5 + .8 / uPx; q += n * s * hw + tan_ * t * .6 / uPx; vQ = vec2(s * hw, t); vHalf = w * .5; vSeed = r.x; gl_Position = vec4(q.x / uRes.x * 2. - 1., 1. - q.y / uRes.y * 2., 0., 1.); }`;
const CUT_F = `in vec2 vQ; in float vHalf; flat in float vSeed; uniform float uPx; uniform vec3 uPaper; void main(){ float a = clamp((vHalf - abs(vQ.x)) * uPx + .5, 0., 1.); o = vec4(uPaper, 1.) * a; }`;
/* stipple: the points were thrown once, best places first. A point shows when the picture is darker than its number */
const DOT_V = `precision highp sampler2D; layout(location=0) in vec3 aP; uniform sampler2D uTone; uniform vec2 uRes; uniform float uPx, uTile, uNx, uPol, uR; out float vR; void main(){ vec2 t = vec2(mod(float(gl_InstanceID), uNx), floor(float(gl_InstanceID) / uNx)), p = (t + aP.xy) * uTile; vec2 q = textureLod(uTone, p / uRes, 0.).rg; float a = mix(q.x, q.y, uPol); a = a * a * (.62 + .38 * a) * 1.02 + a * .02; float r = uR * (.86 + .30 * fract(aP.z * 971.3)) * (1. + .42 * smoothstep(.75, 1., a)); if (aP.z > a) { gl_Position = vec4(2., 2., 0., 1.); gl_PointSize = 1.; return; } vR = r * uPx; gl_PointSize = vR * 2. + 2.; gl_Position = vec4(p.x / uRes.x * 2. - 1., 1. - p.y / uRes.y * 2., 0., 1.); }`;
const DOT_F = `in float vR; uniform vec3 uInk; void main(){ float a = clamp(vR + .5 - length(gl_PointCoord - .5) * (vR * 2. + 2.), 0., 1.); o = vec4(uInk, 1.) * a; }`;
const FLAT = PRINT + `void main(){ o = vec4(uPaper, 1.); }`;
/* the lens, and the seam between two processes: plain film, in colour */
/* the lens, and the seam between two prints: there the subject has its colours back for a moment. Only the subject: the film's own backdrop is nearly black, and a black bar over the words is no seam */
const LENS = SHOT + KEEP + KEY + `uniform vec2 uDev, uLens; uniform float uPx, uR, uEdge, uBand; uniform float uRing; void main(){ vec2 p = vec2(gl_FragCoord.x, uDev.y - gl_FragCoord.y) / uPx; float d = (length(p - uLens) - uR) * uPx, seam = (uBand - abs(p.x - uEdge)) * uPx; vec3 c = film(place(p)); float a = clamp(.5 - d, 0., 1.), w = clamp(2.6 * uPx - abs(d - 2.1 * uPx) + .0, 0., 1.), k = clamp(1.1 * uPx - abs(d - 5.2 * uPx), 0., 1.); float band = clamp(seam + .5, 0., 1.); if (uRing < .5) { a = w = k = 0.; band *= keep(p) * (uKey > .5 ? key(c) : 1.); }
  vec4 s = vec4(c, 1.) * max(a, band); s = mix(s, vec4(vec3(.06), 1.), k * .9); s = mix(s, vec4(1), w * step(0., d + .5)); o = s; }`;

/* ---------------------------------------------------------------- the set */
const P8 = [
  { name: 'Halftone', paper: '#f4f1e9', ink: '#141311' }, { name: 'Engraving', paper: '#f6f2e7', ink: '#17140f' }, { name: 'Stipple', paper: '#f7f5ef', ink: '#121212' }, { name: 'Dither', paper: '#ffffff', ink: '#000000' },
  { name: 'ASCII', paper: '#0a0b0b', ink: '#f1f3ee', night: true }, { name: 'Linocut', paper: '#f5f0e4', ink: '#121110', night: true }, { name: 'Riso', paper: '#f6f2e8', ink: '#222222', fixed: true }, { name: 'Contours', paper: '#a9aba7', ink: '#111111', fixed: true },
];
const FILMS = {
  plantains: { file: 'plantains.mp4', key: 1, ground: [.024, .212, .126], lv: [.12, .80, .92], pol: 0, still: 3.6, long: 9.2, w: 1, h: 1, mid: [.497, .565], put: (w, h, tall, bare, low) => { if (low) return [w * .66, h * .47, h * 1.02]; const S = tall ? w * 1.26 : bare ? h * 1.18 : Math.min(h * 1.13, w * .74); return [tall ? w * .5 : bare ? w * .5 : w * .595, tall ? 432 : bare ? h * .5 : h * .485, S]; }, half: (w, h) => [w * .5, h * .5 + 12, h * 1.02] },
  octopus: { file: 'octopus.mp4', key: 0, ground: [.03, .03, .035], lv: [.09, .86, .95], pol: 1, still: 4.6, long: 9.8, w: 960, h: 1282, mid: [.54, .696], put: (w, h, tall) => [tall ? w * .52 : w * .57, tall ? 452 : h * .46, tall ? 720 : Math.max(w * 1.12, h * 1.2)], half: (w, h) => [w * .5, h * .5 + 20, h * 1.25] },
};

/* points in the order you would choose them if you wanted every handful to be evenly spread */
function scatter(n) {
  const G = 64, grid = Array.from({ length: G * G }, () => []), out = new Float32Array(n * 3), R = rng(32), far = (x, y, r) => { const k = Math.min(G / 2 - 1, Math.ceil(r * G)), cx = Math.floor(x * G), cy = Math.floor(y * G); for (let j = -k; j <= k; j++) for (let i = -k; i <= k; i++) { const c = grid[((cy + j + G) % G) * G + ((cx + i + G) % G)]; for (let q = 0; q < c.length; q += 2) { let dx = Math.abs(c[q] - x), dy = Math.abs(c[q + 1] - y); dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy); if (dx * dx + dy * dy < r * r) return false; } } return true; };
  for (let i = 0; i < n; i++) { let r = .82 / Math.sqrt(i + 1), k = 0, x, y; for (;;) { x = R(); y = R(); if (far(x, y, r)) break; if (++k % 10 === 0) r *= .95; } grid[Math.floor(y * G) * G + Math.floor(x * G)].push(x, y); out.set([x, y, (i + .5) / n], i * 3); }
  return out;
}

/* a typeface made of our own letters and the plainest marks, and how much ink each one puts where */
function typecase(gl, cw, ch) {
  const marks = [[], [[.38, .72, .24, .14]], [[.36, .66, .26, .24]], [[.4, .1, .2, .22]], [[.16, .44, .68, .12]], [[.06, .84, .88, .12]], [[.38, .26, .24, .14], [.38, .66, .24, .14]], [[.42, .06, .16, .88]], [[.42, .2, .16, .6], [.14, .43, .72, .14]], [[.12, .3, .76, .12], [.12, .58, .76, .12]], [[.06, .06, .88, .12]], [[.06, .06, .16, .88]], [[.78, .06, .16, .88]]], slants = [[.78, .04, .14, .96], [.14, .04, .78, .96], [.5, .1, .1, .5], [.5, .1, .9, .5], [.1, .5, .5, .92], [.9, .5, .5, .92]], big = Object.keys(GLYPHS).filter((c) => /^[A-Z0-9]$/.test(c)), n = marks.length + slants.length + big.length * 2;
  const cv = document.createElement('canvas'); cv.width = cw * n; cv.height = ch; const g = cv.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, ch); g.fillStyle = g.strokeStyle = '#fff'; let i = 0; const cell = (fn) => { g.save(); g.beginPath(); g.rect(i * cw, 0, cw, ch); g.clip(); g.translate(i * cw, 0); fn(); g.restore(); i++; };
  marks.forEach((m) => cell(() => m.forEach(([x, y, w, h]) => g.fillRect(x * cw, y * ch, Math.max(1, w * cw), Math.max(1, h * ch))))); slants.forEach(([a, b, c, d]) => cell(() => { g.lineWidth = cw * .17; g.beginPath(); g.moveTo(a * cw, b * ch); g.lineTo(c * cw, d * ch); g.stroke(); }));
  for (const k of [.88, .60]) for (const c of big) cell(() => { const G = GLYPHS[c], H = ch * k, W = Math.min(cw * (k > .7 ? .94 : .74), G.w / 100 * H * 1.02); g.translate((cw - W) / 2, k > .7 ? (ch - H) / 2 : ch * .92 - H); g.scale(W / G.w, H / 100); g.fill(new Path2D(G.d)); });
  const at = marks.length + slants.length, bars = new Set([7, 11, 12, at + big.indexOf('I'), at + big.length + big.indexOf('I'), at + big.indexOf('1'), at + big.length + big.indexOf('1')]), px = g.getImageData(0, 0, cv.width, ch).data, shape = new Float32Array(n * 2 * 4); for (let k = 0; k < n; k++) { let all = 0; for (let s = 0; s < 6; s++) { const x0 = Math.floor((s % 2) * cw / 2), x1 = Math.floor((s % 2 + 1) * cw / 2), y0 = Math.floor(Math.floor(s / 2) * ch / 3), y1 = Math.floor((Math.floor(s / 2) + 1) * ch / 3); let v = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) v += px[(y * cv.width + k * cw + x) * 4]; v /= 255 * (x1 - x0) * (y1 - y0); all += v / 6; shape[(s < 4 ? k : n + k) * 4 + (s % 4)] = v; } shape[(n + k) * 4 + 2] = all; shape[(n + k) * 4 + 3] = bars.has(k) ? 1 : 0; }
  return { n, atlas: texture(gl, cv, { format: 'r8', filter: gl.NEAREST }), shape: texture(gl, null, { w: n, h: 2, format: 'rgba32f', filter: gl.NEAREST, data: shape }) };
}

if (CAP) window.__ready = false;
start(async () => {
  const { ui, sound, hint } = room(), bare = document.documentElement.classList.contains('clean'), here = new URL('../assets/grayscale/', location.href).href, css = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
  const stage = new Stage({ dpr: 2, budget: 5 }), cv = stage.canvas, gl = context(cv), P = stage.pointer; cv.setAttribute('aria-label', 'A colour film printed in black and white. A round lens shows it in colour.');
  const G = { tone: new Program(gl, TONE), down: new Program(gl, DOWN), tensor: new Program(gl, TENSOR), half: new Program(gl, HALFTONE), engrave: new Program(gl, ENGRAVE), dither: new Program(gl, DITHER), pick: new Program(gl, PICK), type: new Program(gl, TYPE), riso: new Program(gl, RISO), contour: new Program(gl, CONTOUR), block: new Program(gl, BLOCK), cut: new Program(gl, CUT_F, CUT_V), dot: new Program(gl, DOT_F, DOT_V), flat: new Program(gl, FLAT), lens: new Program(gl, LENS) };
  P8.forEach((p) => { p.a = css(p.paper); p.b = css(p.ink); });

  const S = { w: 0, h: 0, W: 0, H: 0, tall: false, src: 'plantains', now: bare ? 1 : 0, to: -1, go: 0, box: [0, 0, 1, 1], hang: [0, 0, 1, 0], ang: 0, om: 0, lx: 0, ly: 0, r: 120, r0: 120, zoom: 1, want: 1, mode: 0, wantMode: 0, lv: [.1, .85, 1], pol: 0, held: 0 };
  const blue = texture(gl, null, { w: 1, h: 1, format: 'r8', data: new Uint8Array([128]) }); const noise = loadImage(here + 'blue.png').then((im) => { blue.tex = texture(gl, im, { format: 'r8', filter: gl.NEAREST }).tex; });
  const N = 8192, dots = gl.createVertexArray(), buf = gl.createBuffer(), none = gl.createVertexArray(); gl.bindVertexArray(dots); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, scatter(N), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);

  /* ---- where the picture comes from */
  const vid = el('video', { muted: true, playsInline: true, loop: true, preload: 'auto', crossOrigin: 'anonymous' }), film = texture(gl, null, { w: 1, h: 1, data: new Uint8Array([6, 54, 32, 255]) }); let fresh = false, own = null, live = null, reel = null, waiting = false, shown = false, change = null; const there = warming(), firsts = {};
  const src = () => FILMS[S.src]; const show = (el_) => { gl.bindTexture(gl.TEXTURE_2D, film.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, el_); film.w = el_.videoWidth || el_.width; film.h = el_.videoHeight || el_.height; };
  const beat = (v) => { if (!v.requestVideoFrameCallback) return; const f = () => { fresh = true; if (v === vid) shown = true; v.requestVideoFrameCallback(f); }; v.requestVideoFrameCallback(f); }; beat(vid);
  if (!vid.requestVideoFrameCallback) for (const k of ['timeupdate', 'seeked']) vid.addEventListener(k, () => { if (vid.currentTime > 0) shown = true; });
  /*
   * A film counts from the moment it has really shown something: a phone that saves power knows its size, but has no picture of it
   * before the first touch. Until then its first picture stands in, a small file that is here long before the film.
   * Another film: the last picture stays until the new one has its first, then paper, picture and the colour of the words change together
   */
  const firstOf = (id) => (firsts[id] ??= loadImage(`${here}${id}.webp`).then((im) => im.decode().then(() => im)));
  function play(id) {
    const f = FILMS[id], same = vid.src.endsWith(f.file), swap = (still) => { if (S.asked !== id) return; waiting = false; own = null; S.src = id; S.lv = f.lv; S.pol = f.pol; if (still) show(still); fresh = !still; put(); reword(); mark(); there(); };
    stop(); S.asked = id; change = swap; if (!same) { shown = false; vid.src = here + f.file; } vid.onloadeddata = () => { if (CAP) { shown = true; swap(); } else if (calm()) vid.currentTime = f.still; }; vid.onerror = () => { if (S.asked === id && S.src !== id && FILMS[S.src]) play(S.src); };
    if (!CAP && !calm()) play_(vid); if (same && shown) swap(); else { waiting = true; mark(); if (!CAP) firstOf(id).then((im) => { if (waiting) swap(im); }, () => { delete firsts[id]; there(); }); }
  }
  function stop() { if (live) { live.getTracks().forEach((t) => t.stop()); live = null; } if (own?.srcObject) own.srcObject = null; }
  /* a stranger's picture: read its darkest and lightest parts, then decide which way round to print it */
  const tiny = document.createElement('canvas'); tiny.width = 48; tiny.height = 32; const tg = tiny.getContext('2d', { willReadFrequently: true });
  function measure(soft) { try { tg.drawImage(own, 0, 0, 48, 32); } catch { return; } const d = tg.getImageData(0, 0, 48, 32).data, v = []; for (let i = 0; i < d.length; i += 4) v.push(Math.sqrt(.2126 * d[i] ** 2 + .7152 * d[i + 1] ** 2 + .0722 * d[i + 2] ** 2) / 255); v.sort((a, b) => a - b); const lo = v[Math.floor(v.length * .03)], hi = Math.max(lo + .25, v[Math.floor(v.length * .97)]), mean = v.reduce((a, b) => a + b) / v.length, k = soft ? .25 : 1; S.lv = [lerp(S.lv[0], lo, k), lerp(S.lv[1], hi, k), lerp(S.lv[2], clamp(Math.log(.5) / Math.log(clamp((mean - lo) / (hi - lo), .1, .9)), .6, 1.5), k)]; if (!soft) S.pol = mean < .36 ? 1 : 0; }
  function mine(el_, cam) { next = STAY; waiting = false; there(); own = el_; S.asked = S.src = cam ? 'camera' : 'picture'; vid.pause(); fresh = true; measure(); put(); reword(); mark(); }
  function picture(file) { if (!file?.type?.startsWith('image/')) return; const u = URL.createObjectURL(file), im = new Image(); im.onload = () => { stop(); const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); mine(c); hint('Your picture. It stays on this page.'); }; im.onerror = () => { URL.revokeObjectURL(u); hint('That file did not open as a picture.'); }; im.src = u; }
  async function camera() { if (S.asked === 'camera') return; hint('Your camera stays on this page.'); try { const m = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 } }, audio: false }); stop(); live = m; const v = el('video', { muted: true, playsInline: true }); v.srcObject = m; await v.play(); beat(v); mine(v, true); } catch { hint('No camera here. A picture works too.'); } }
  addEventListener('pagehide', stop); addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', (e) => { e.preventDefault(); picture(e.dataTransfer?.files?.[0]); });

  /* ---- controls. What a visitor picks stays for a while before the next press gets its turn */
  let next = 3.6; const STAY = 18;
  const chips = P8.map((p, i) => el('button', { type: 'button', className: 'chip', onclick: () => pick(i, true) }, p.name)), file = el('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => { picture(file.files[0]); file.value = ''; } });
  const from = [['plantains', 'Plantains', () => { next = STAY; play('plantains'); }], ['octopus', 'Octopus', () => { next = STAY; play('octopus'); }], ['picture', 'Your picture', () => { hint('Your picture stays on this page.'); file.click(); }], ['camera', 'Your camera', camera]].map(([id, name, fn]) => { const b = el('button', { type: 'button', className: 'chip from', onclick: fn }, name); b.dataset.id = id; return b; });
  ui.className = 'dock gray-dock'; ui.append(el('div', { className: 'set', role: 'group', 'aria-label': 'Film' }, from), el('div', { className: 'set eight', role: 'group', 'aria-label': 'Process' }, chips), file);
  function mark() { const i = S.to < 0 ? S.now : S.to; chips.forEach((b, k) => b.setAttribute('aria-pressed', k === i)); from.forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === S.asked)); chips[3].textContent = i === 3 ? (S.wantMode ? 'Blue noise' : 'Bayer') : 'Dither'; if (ui.scrollWidth > ui.clientWidth + 4) ui.scrollTo({ left: chips[i].offsetLeft + chips[i].offsetWidth / 2 - ui.clientWidth / 2, behavior: calm() ? 'auto' : 'smooth' }); }
  /* which way round this process prints this picture, and what colour the words have to be on it */
  const look = (i) => { const p = P8[i], pol = i === 4 ? 1 : p.fixed || i === 5 ? 0 : S.pol; return { pol, paper: pol && i !== 4 ? css('#0d0d0e') : p.a, ink: pol && i !== 4 ? css('#f3f0e6') : p.b, night: p.night || !!pol || (i === 6 && S.pol) }; };
  function words(i) { const l = look(i), bg = i === 5 ? P8[5].b : i === 6 && S.pol ? css('#0a478c') : l.paper; document.body.dataset.ink = l.night ? 'light' : 'dark'; document.body.style.setProperty('--bg', `rgb(${bg.map((v) => Math.round(v * 255)).join(' ')})`); }
  const reword = () => words(S.to >= 0 && S.said ? S.to : S.now);
  function pick(i, by) { if (by) next = STAY; if (i === (S.to < 0 ? S.now : S.to)) { if (i === 3 && by) { S.wantMode = S.wantMode ? 0 : 1; mark(); } return; } if (S.to >= 0) { S.now = S.to; } S.to = i; S.go = 0; S.said = false; if (by) sound.noise({ f: 700, to: 2400, d: .45, g: .06, q: .5 }); mark(); }
  addEventListener('keydown', (e) => { if (e.target.closest('input') || e.ctrlKey || e.metaKey || e.altKey) return; const k = +e.key; if (k >= 1 && k <= 8) pick(k - 1, true); else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { const i = S.to < 0 ? S.now : S.to; pick((i + (e.key === 'ArrowRight' ? 1 : 7)) % 8, true); } });

  /* ---- sizes */
  let tone, softA, softB, flowA, flowB, pickA, pickB, type, cell = [9, 14];
  function put() { const { w, h, tall } = S; if (!w) return; if (own) { const iw = own.videoWidth || own.width || film.w, ih = own.videoHeight || own.height || film.h, k = Math.max(w / iw, h / ih); S.box = [(w - iw * k) / 2, (h - ih * k) / 2, iw * k, ih * k]; S.mid = [w * .5, h * .45]; return; } const f = src(), [x, y, W] = S.half ? f.half(w, h) : f.put(w, h, tall, bare, S.low), H = W * f.h / f.w; S.box = [x - f.mid[0] * W, y - f.mid[1] * H, W, H]; S.mid = [x, y]; }
  stage.onResize((w, h) => {
    const W = cv.width, H = cv.height, half = w <= 540 && h <= 480 && !bare, tall = w / h < .8 || half, first = !S.w, low = w / h >= 1.25 && h <= 480 && !bare && !half; /* low: a phone on its side. half: a phone that shows only half of the page */ Object.assign(S, { w, h, W, H, tall, low, half, px: W / w, r0: (half ? 46 : tall ? 66 : low ? 80 : bare ? 98 : 116) * (tall ? 1 : clamp(h / 860, .8, 1.25)) }); if (first) { S.lx = w * .5; S.ly = h * .4; }
    for (const t of [tone, softA, softB, flowA, flowB, pickA, pickB]) t?.free(); const a = Math.round(w * .75), b = Math.round(h * .75), c = Math.round(w / 4), d = Math.round(h / 4); tone = target(gl, a, b); softA = target(gl, c, d); softB = target(gl, c, d); flowA = target(gl, c, d); flowB = target(gl, c, d);
    cell = [Math.max(6, Math.round((tall ? 6.5 : 8) * S.px)), Math.max(9, Math.round((tall ? 9.5 : 12) * S.px))]; if (type) { gl.deleteTexture(type.atlas.tex); gl.deleteTexture(type.shape.tex); } type = typecase(gl, cell[0], cell[1]); const n = Math.ceil(W / cell[0]), m = Math.ceil(H / cell[1]); pickA = target(gl, n, m, { format: 'rgba8', filter: gl.NEAREST }); pickB = target(gl, n, m, { format: 'rgba8', filter: gl.NEAREST });
    put();
  });

  const quiet = () => { const { w, h, tall, low } = S; if (S.half) return { uBare: 0, uA: [0, h - 58, w, h], uB: [0, 0, w, 88], uC: [0, 0, w, 88] }; if (low) return { uBare: 0, uA: [0, h - 198, 312, h], uB: [0, h - 72, w, h], uC: [0, 0, w, 46] }; return { uBare: bare ? 1 : 0, uA: tall ? [0, h - 212, w, h] : [0, h - 262, 480, h], uB: tall ? [0, 0, w, 206] : [0, h - 134, w, h], uC: tall ? [0, 0, w, 206] : [0, 0, w, 58] }; };
  /* the fruit goes black at the end: open the shutter with it, so there is still something to print */
  const expose = () => { if (own || S.src !== 'plantains') return S.lv; const v = reel ? S.reel / 8 : waiting ? S.at || 0 : (S.at = vid.currentTime), k = smooth(4.4, 7.8, v) * (1 - smooth(8.5, 9.2, v)); return [lerp(.12, .05, k), lerp(.80, .46, k), .92]; };

  /* ---- one process, printed between two vertical lines */
  function print(i, x0, x1, t) {
    const L = look(i), W = S.W, H = S.H, a = Math.max(0, Math.round(x0 * S.px)), b = Math.min(W, Math.round(x1 * S.px)); if (b <= a) return; const u = { uTone: tone, uSoft: softA, uRes: [S.w, S.h], uDev: [W, H], uPx: S.px, uPol: L.pol, uTime: t, uPaper: L.paper, uInk: L.ink, ...quiet() }, fine = S.tall ? .8 : 1;
    if (i === 4) { gl.disable(gl.SCISSOR_TEST); pass(gl, G.pick, { uTone: tone, uShape: type.shape, uOld: pickA, uRes: u.uRes, uCellCss: [cell[0] / S.px, cell[1] / S.px], uCount: type.n }, pickB); [pickA, pickB] = [pickB, pickA]; }
    gl.enable(gl.SCISSOR_TEST); gl.scissor(a, 0, b - a, H);
    if (i === 0) pass(gl, G.half, { ...u, uCell: 8.2 * fine }); else if (i === 1) pass(gl, G.engrave, { ...u, uCell: 5 * fine }); else if (i === 3) pass(gl, G.dither, { ...u, uBlue: blue, uK: Math.max(1, Math.round((S.tall ? 1.5 : 2.4) * S.px)), uMode: S.mode }); else if (i === 4) pass(gl, G.type, { ...u, uPick: pickA, uAtlas: type.atlas, uCellDev: cell }); else if (i === 6) pass(gl, G.riso, { ...u, uBlue: blue, uCell: 6.4 * fine, uSide: S.pol }); else if (i === 7) pass(gl, G.contour, { ...u, uN: S.tall ? 15 : 18, uKeyed: own ? 0 : src().key, uSide: S.pol });
    else if (i === 2) { pass(gl, G.flat, u); const T = 262 * fine * Math.max(1, Math.sqrt(S.w * S.h / 1.7e6)), nx = Math.ceil(S.w / T), ny = Math.ceil(S.h / T); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(dots); G.dot.use().set({ uTone: tone, uRes: u.uRes, uPx: S.px, uTile: T, uNx: nx, uPol: L.pol, uR: T / 262 * 1.18, uInk: L.ink }); gl.drawArraysInstanced(gl.POINTS, 0, N, nx * ny); gl.disable(gl.BLEND); }
    else if (i === 5) { pass(gl, G.block, u); const g = S.tall ? 8 : 10.5, nx = Math.ceil(S.w / g) + 2, ny = Math.ceil(S.h / g) + 2; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(none); G.cut.use().set({ uTone: tone, uFlow: flowA, uRes: u.uRes, uPx: S.px, uGrid: g, uCols: nx, uPaper: L.paper, uWild: own ? 0 : src().key }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 16, nx * ny); gl.disable(gl.BLEND); }
    gl.disable(gl.SCISSOR_TEST);
  }

  const PLAN = bare ? [[2.05, 5], [3.35, 0], [5.0, 4], [6.2, 6]] : null; let turnOf = 0;
  stage.auto = (t) => ({ x: S.mid ? S.mid[0] + Math.cos(t * .62 - .9) * (S.tall ? 92 : S.low ? 120 : bare ? 190 : 250) : 0, y: S.mid ? S.mid[1] + Math.sin(t * .93 - .5) * (S.half ? 26 : S.tall ? 96 : S.low ? 62 : bare ? 105 : 130) : 0, down: false });
  play('plantains'); words(S.now); mark();
  if (CAP) { /* filming runs on its own clock, so the film is read in beforehand */
    await noise; const f = src(); await new Promise((ok) => { vid.readyState >= 2 ? ok() : (vid.onloadeddata = ok); }); reel = []; for (let i = 0; i < 74; i++) { await new Promise((ok) => { vid.onseeked = ok; vid.currentTime = i / 8 + .01; }); const c = document.createElement('canvas'); c.width = c.height = 760; c.getContext('2d').drawImage(vid, 0, 0, 760, 760); reel.push(c); if (i / 8 > f.long - .15) break; } window.__ready = true;
  }
  addEventListener('calm', () => { if (own) return; if (calm()) rest(vid); else play_(vid); });

  /* where the lens may go: off the words, off the controls */
  function bay(x, y) { if (bare) return [x, y]; const { w, h, tall, low, r } = S; if (S.half) return [clamp(x, r * .6, w - r * .6), clamp(y, 114 + r, Math.max(114 + r, h - 92 - r))]; if (tall) return [clamp(x, r * .6, w - r * .6), clamp(y, 214 + r, h - 222 - r)]; if (low) return [clamp(x, 330 + r, Math.max(330 + r, w - r * .6)), clamp(y, 54 + r, Math.max(54 + r, h - 80 - r))]; y = clamp(y, 62 + r, h - 138 - r); if (x < 512 + r && y > h - 268 - r) { if (512 + r - x < y - (h - 268 - r)) x = 512 + r; else y = h - 268 - r; } return [x, y]; }
  stage.run((dt, t) => {
    if (reel && S.src === 'plantains') { const k = Math.floor((t + .6) * 8) % reel.length; if (k !== S.reel) { S.reel = k; show(reel[k]); } }
    else if (waiting) { if (shown && vid.readyState >= 2) change(); /* else the last picture stands */ }
    else if (own) { if (live ? (fresh || !own.requestVideoFrameCallback) && own.readyState >= 2 : fresh) { show(own); fresh = false; } if (live && Math.floor(t) !== S.sec) { S.sec = Math.floor(t); measure(true); } }
    else if (shown && vid.readyState >= 2 && (fresh || !vid.requestVideoFrameCallback)) { show(vid); fresh = false; }

    /* the bunch hangs from a rope: a lens rushing past leaves it swinging */
    const f = own ? null : src(), near = f?.key ? smooth(S.box[2] * .55, S.box[2] * .2, Math.hypot(P.x - S.mid[0], P.y - S.mid[1])) : 0, still = calm(); if (!still) { S.om += (-7.5 * S.ang - .55 * S.om) * dt + (P.auto ? 0 : clamp(P.dx, -60, 60) * near * -.00042) + (P.auto ? Math.sin(t * 2.74) * .011 * dt : 0); S.ang = clamp(S.ang + S.om * dt, -.2, .2); }
    S.hang = f?.key ? [S.box[0] + .497 * S.box[2], S.box[1] - .42 * S.box[3], Math.cos(S.ang), Math.sin(S.ang)] : [0, 0, 1, 0];

    /* the lens keeps out from under a finger */
    if (P.wheel && !P.auto) S.want = clamp(S.want * Math.exp(-P.wheel * .0012), .55, 2.1); S.zoom += (S.want - S.zoom) * (1 - Math.exp(-dt * 14)); S.r = S.r0 * S.zoom;
    const touch = !P.auto && P.type === 'touch', [tx, ty] = bay(P.x, P.y - (touch ? S.r + 34 : 0)), q = 1 - Math.exp(-dt * (P.auto ? 6 : 22)); if (!(still && P.auto)) { S.lx += (tx - S.lx) * q; S.ly += (ty - S.ly) * q; } else { S.lx = S.mid[0]; S.ly = S.mid[1] - 20; }

    /* left alone, it goes through the presses by itself */
    if (PLAN) { if (PLAN[turnOf] && t > PLAN[turnOf][0]) pick(PLAN[turnOf++][1]); } else if (P.auto && !still) { next -= dt; if (next < 0) { next = 4.4; pick(((S.to < 0 ? S.now : S.to) + 1) % 8); } } else next = Math.max(next, 4.4);
    if (!P.auto && P.pressed) { S.px0 = P.x; S.py0 = P.y; S.pt = 0; } S.pt = (S.pt || 0) + dt; if (!P.auto && P.released && S.pt < .35 && Math.hypot(P.x - S.px0, P.y - S.py0) < 8 && P.type !== 'touch') pick(((S.to < 0 ? S.now : S.to) + 1) % 8, true);
    if (S.mode !== S.wantMode) S.mode = S.wantMode > S.mode ? Math.min(S.wantMode, S.mode + dt * 1.5) : Math.max(S.wantMode, S.mode - dt * 1.5);
    let edge = -99; if (S.to >= 0) { S.go += dt / (still ? .25 : .85); const k = ease.inOut(clamp(S.go)); edge = k * (S.w + 80) - 40; if (!S.said && edge > (S.tall ? S.w * .4 : 210)) { S.said = true; words(S.to); } if (S.go >= 1) { S.now = S.to; S.to = -1; edge = -99; } }

    /* first steps, shared by all eight */
    const { w, h, tall } = S, shot = { uFilm: film, uRes: [w, h], uBox: S.box, uHang: S.hang, uGround: f ? f.ground : [0, 0, 0], uKey: f ? f.key : -1, uFlip: live ? 1 : 0 };
    pass(gl, G.tone, { ...shot, uSoft: softA, uSize: [tone.w, tone.h], uLv: expose(), uDark: S.pol, ...quiet() }, tone);
    pass(gl, G.down, { uSrc: tone, uSize: [softB.w, softB.h], uStep: [1 / softB.w, 0] }, softB); pass(gl, G.down, { uSrc: softB, uSize: [softA.w, softA.h], uStep: [0, 1 / softA.h] }, softA);
    if (S.now === 5 || S.to === 5) { const z = [flowA.w, flowA.h]; pass(gl, G.tensor, { uSoft: softA, uSize: z, uMid: [S.mid[0] / w, S.mid[1] / h] }, flowB); pass(gl, G.down, { uSrc: flowB, uSize: z, uStep: [1.4 / z[0], 0] }, flowA); pass(gl, G.down, { uSrc: flowA, uSize: z, uStep: [0, 1.4 / z[1]] }, flowB); [flowA, flowB] = [flowB, flowA]; }

    if (S.to >= 0) { print(S.to, 0, edge, t); print(S.now, Math.max(0, edge), w, t); } else print(S.now, 0, w, t);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.SCISSOR_TEST); const L = { ...shot, uDev: [S.W, S.H], uPx: S.px, uLens: [S.lx, S.ly], uR: S.r, uEdge: edge, uBand: S.to >= 0 ? (tall ? 14 : 24) * Math.sin(Math.PI * clamp(S.go)) ** .5 : -9, uRing: 1 };
    if (S.to >= 0) { const x = Math.round((edge - 60) * S.px); gl.scissor(Math.max(0, x), 0, Math.max(1, Math.min(S.W - Math.max(0, x), 120 * S.px)), S.H); pass(gl, G.lens, { ...L, ...quiet(), uRing: 0 }); }
    { const r = (S.r + 9) * S.px, x = Math.max(0, Math.floor(S.lx * S.px - r)), y = Math.max(0, Math.floor(S.H - S.ly * S.px - r)); gl.scissor(x, y, Math.max(1, Math.ceil(r * 2)), Math.max(1, Math.ceil(r * 2))); pass(gl, G.lens, { ...L, uBand: -9 }); }
    gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND);
  });
});
