/*
 * BRAYER: a relief print, start to finish.
 * Ink is a height map. The roller has one too, wrapped round it, and wherever the two touch the ink splits between them,
 * which is what really happens. The block only takes ink where the lino still stands. The paper takes it from the block.
 * Units: the block is 8 by 10. x to the right, y down the table, z up towards you.
 */
import { Stage, calm, CAP, warming } from '../engine/stage.js';
import { room, start, el } from '../engine/frame.js';
import { saveFile } from '../engine/save.js';
import { context, Program, pass, texture, target, warm, GLSL } from '../engine/gl.js';
import { clamp, lerp, damp, ease, smooth, rng, noise, hexLinear, TAU } from '../engine/math.js';
import { wordPaths } from '../glyphs.js';

const BW = 8, BH = 10, PW = 9.7, PH = 12.1, ZB = 0.9, ZS = 0.34, CAM = 44, RL = 6.2, RR = 0.85;
const RELIEF = [1024, 1280], SHEET = [1164, 1452];

const INKS = [
  { name: 'Vermilion', c: ['#e8391d'] },
  { name: 'Ultramarine', c: ['#1b35b4'] },
  { name: 'Black', c: ['#16151b'] },
  { name: 'Yellow', c: ['#f7b500'] },
  { name: 'Rainbow roll', c: ['#ff3f7a', '#ffab1a', '#1f9fc4'] },
];

/* ---------------------------------------------------------------- what is cut into the block */
const flat = (segs, n = 18) => {                      // cubic segments to points
  const out = []; let [x, y] = segs[0]; out.push([x, y]);
  for (const [a, b, c, d, e, f] of segs.slice(1)) { for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; out.push([u * u * u * x + 3 * u * u * t * a + 3 * u * t * t * c + t * t * t * e, u * u * u * y + 3 * u * u * t * b + 3 * u * t * t * d + t * t * t * f]); } x = e; y = f; }
  return out;
};
const HALF = flat([[0, -1.5], [.2, -1.5, .34, -1.55, .42, -1.64], [.33, -1.80, .30, -2.02, .40, -2.20], [.64, -2.16, .82, -1.92, .86, -1.60], [.92, -1.44, 1.0, -1.35, 1.14, -1.28], [2.0, -1.16, 3.0, -.55, 3.8, .66], [2.9, .22, 2.15, .40, 1.55, .92], [1.15, 1.25, .78, 1.52, .54, 1.68], [.52, 1.95, .42, 2.12, .24, 2.18], [.18, 2.0, .1, 1.95, 0, 1.95]]);
const swim = ([x, y]) => [x * (x > 0 ? .97 : 1), y - (x > 0 ? .062 * x * x : -.018 * x * x)];     // one wing up
function poly(g, pts) { g.beginPath(); pts.forEach((p, i) => { const [x, y] = swim(p); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); g.fill(); }
/** A cut that swells and tapers, the way a gouge leaves the lino. */
function cut(g, p0, c, p1, w, peak = .4) {
  const L = [], R = [], n = 26;
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t, x = u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], y = u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1];
    const dx = 2 * u * (c[0] - p0[0]) + 2 * t * (p1[0] - c[0]), dy = 2 * u * (c[1] - p0[1]) + 2 * t * (p1[1] - c[1]), l = Math.hypot(dx, dy) || 1;
    const k = w * (t < peak ? Math.sin(t / peak * Math.PI / 2) : Math.cos((t - peak) / (1 - peak) * Math.PI / 2)) * .5;
    L.push([x - dy / l * k, y + dx / l * k]); R.unshift([x + dy / l * k, y - dx / l * k]);
  }
  poly(g, L.concat(R));
}
function artwork(w, h) {                               // white stands, black is cut away; drawn the way the print will read
  const sheet = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.scale(w / BW, h / BH); g.fillStyle = '#fff'; return [c, g]; };
  const [fish, f] = sheet();
  f.translate(4, 3.42); f.rotate(-.3);
  poly(f, HALF.concat(HALF.slice(1, -1).reverse().map(([x, y]) => [-x, y])));
  { const n = 60, L = [], R = []; for (let i = 0; i <= n; i++) { const t = i / n, x = .95 * Math.sin(t * 3.4) * t + t * .2, y = 1.8 + t * 3.0, k = .105 * (1 - t) ** .8 + .012; L.push([x - k, y]); R.unshift([x + k, y]); } poly(f, L.concat(R)); }
  f.globalCompositeOperation = 'destination-out';
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) { const k = i / 7; cut(f, [s * lerp(1.34, .86, k), lerp(-1.0, 1.24, k)], [s * lerp(2.35, 1.5, k), lerp(-.86, .52, k)], [s * lerp(3.34, 2.72, k), lerp(.18, .38, k)], lerp(.135, .105, k), .32); }
    for (let i = 0; i < 5; i++) cut(f, [s * .52, -.80 + i * .25], [s * .70, -.76 + i * .25], [s * (.92 - i * .03), -.98 + i * .27], .095, .5);
    f.beginPath(); const [ex, ey] = swim([s * .83, -1.42]); f.arc(ex, ey, .075, 0, TAU); f.fill();
  }
  { const L = [], n = 30, w = (t) => .40 * Math.sin(Math.min(1, t * 1.9) * Math.PI / 2) * (1 - t) ** .55 + .02; for (let i = 0; i <= n; i++) L.push([w(i / n), lerp(-.98, 2.3, i / n)]); poly(f, L.concat(L.slice().reverse().map(([x, y]) => [-x, y]))); }
  f.globalCompositeOperation = 'source-over'; for (let i = 0; i < 8; i++) { f.beginPath(); const [x, y] = swim([0, -.62 + i * .30]); f.arc(x, y, .10 * (1 - i * .085), 0, TAU); f.fill(); } for (const q of [-1, 1]) for (let i = 0; i < 4; i++) { f.beginPath(); const [x, y] = swim([q * .20, -.47 + i * .30]); f.arc(x, y, .05 * (1 - i * .12), 0, TAU); f.fill(); } f.globalCompositeOperation = 'destination-out';
  cut(f, [-.34, -1.28], [0, -1.17], [.34, -1.28], .07, .5);

  const [c, g] = sheet();
  g.beginPath(); g.arc(4, 3.36, 2.96, 0, TAU); g.fill();
  const k = 7.24 / 241, word = wordPaths('RAY'); g.save(); g.translate(.38, 6.63); g.scale(k, k); for (const it of word.items) { g.save(); g.translate(it.x, 0); g.fill(it.path); g.restore(); } g.restore();
  g.globalCompositeOperation = 'xor'; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(fish, 0, 0);
  g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  return c;
}
function mirrored(c) { const m = document.createElement('canvas'); m.width = c.width; m.height = c.height; const g = m.getContext('2d', { willReadFrequently: true }); g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(c, 0, 0); return m; }
/** Where every gouge went when the background was cleared: along the nearest edge, more or less. */
function gouges(mask) {
  const W = 200, H = 250, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(mask, 0, 0, W, H);
  const px = g.getImageData(0, 0, W, H).data, d = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) d[i] = px[i * 4] > 110 ? 0 : 1e3;
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 1e3 : d[y * W + x]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) d[y * W + x] = Math.min(d[y * W + x], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.414, at(x + 1, y - 1) + 1.414);
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) d[y * W + x] = Math.min(d[y * W + x], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.414, at(x - 1, y + 1) + 1.414);
  const r = rng(32), list = [], q = W / BW;
  for (let row = 0, y = 0.02; y < BH; y += 0.15, row++) for (let x = (row % 3) * 0.13; x < BW; x += 0.4) {
    const X = x + r.range(-.12, .12), Y = y + r.range(-.05, .05), ix = clamp(Math.round(X * q), 3, W - 4), iy = clamp(Math.round(Y * q), 3, H - 4), e = d[iy * W + ix] / q;
    if (e < 0.03) continue;
    const gx = at(ix + 3, iy) - at(ix - 3, iy), gy = at(ix, iy + 3) - at(ix, iy - 3), a = Math.atan2(gy, gx) + Math.PI / 2 + noise(X * .55, Y * .55, 3) * 1.0 + r.range(-.07, .07);
    list.push(X - BW / 2, Y - BH / 2, a + (r() < .5 ? Math.PI : 0), r.range(.24, .52), r.range(.085, .135), r.range(.55, 1), r(), 0);
  }
  return new Float32Array(list);
}

/* ---------------------------------------------------------------- shaders */
const f1 = (v) => (Number.isInteger(v) ? v + '.' : String(v));
const UNITS = `
const vec2 BLOCK = vec2(${f1(BW)}, ${f1(BH)}), PAPER = vec2(${f1(PW)}, ${f1(PH)});
const float ZB = ${ZB}, ZS = ${ZS}, RL = ${RL}, RR = ${RR}, PI = 3.14159265;
const vec3 SUN = vec3(-.4176, -.5040, .7560); const vec2 CAST = vec2(.5524, .6667);
float rect(vec2 p, vec2 h){ vec2 d = abs(p) - h; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
float sat(float v){ return clamp(v, 0., 1.); }
vec3 masstone(vec4 k){ return exp(-k.rgb / max(k.a, 1e-4)); }
vec3 inked(vec3 base, vec4 k){ return mix(base * exp(-k.rgb * 2.4), masstone(k), 1. - exp(-k.a * 4.2)); }
`;

const NOISE = `${GLSL.hash}
float vn(vec2 p, float per, float s){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  #define H(a,b) hash12(mod(i + vec2(a,b), per) + s)
  return mix(mix(H(0,0), H(1,0), f.x), mix(H(0,1), H(1,1), f.x), f.y); }
void main(){
  vec2 u = gl_FragCoord.xy / 512.;
  float fine = vn(u*256., 256., 1.) * .55 + vn(u*128., 128., 5.) * .45;
  float mid = 0., big = 0., a = .5; for (int i = 0; i < 4; i++) { float k = exp2(float(i)); mid += a * vn(u*32.*k, 32.*k, 11. + k); big += a * vn(u*4.*k, 4.*k, 23. + k); a *= .5; }
  vec2 w = u + .012 * vec2(vn(u*16., 16., 31.), vn(u*16., 16., 37.));
  float fib = 0.; for (int i = 0; i < 3; i++) { float k = float(i); vec2 q = i == 0 ? w.xy : i == 1 ? w.yx : vec2(w.x + w.y, w.y - w.x); float r = 1. - abs(2. * vn(q * vec2(64., 12. - 4. * step(1.5, k)) + k * 7., 64., 41. + k * 3.) - 1.); fib = max(fib, pow(r, 14.)); }
  o = vec4(fine, mid / .94, big / .94, fib);
}`;

const GOUGE_VS = `uniform highp sampler2D uCuts; out vec2 q; flat out vec3 k;
void main(){ vec4 a = texelFetch(uCuts, ivec2(0, gl_InstanceID), 0), b = texelFetch(uCuts, ivec2(1, gl_InstanceID), 0);
  q = vec2(gl_VertexID & 1, (gl_VertexID >> 1) & 1) * 2. - 1.; vec2 l = q * vec2(a.w, b.x); float c = cos(a.z), s = sin(a.z);
  k = vec3(b.y, b.z, a.w); vec2 p = a.xy + vec2(c * l.x - s * l.y, s * l.x + c * l.y); gl_Position = vec4(p / vec2(${BW / 2}., ${BH / 2}.), 0., 1.); }`;
const GOUGE = `in vec2 q; flat in vec3 k;
void main(){ float along = smoothstep(-1., -.72, q.x) * smoothstep(1., .1, q.x), b = q.y + .16 * sin(q.x * 3. + k.y * 9.); o = vec4(1. - k.x * along * sqrt(max(0., 1. - b * b)), 0., 0., 1.); }`;
const RELIEF_FS = `uniform sampler2D uRaw, uMask, uNoise; uniform vec2 uRes; ${UNITS}
void main(){ vec2 u = gl_FragCoord.xy / uRes, p = u * BLOCK;
  float m = texture(uMask, u).r, soft = textureLod(uMask, u, 2.6).r, wide = textureLod(uMask, u, 4.6).r;
  float h = min(texture(uRaw, u).r, .90 + .16 * (texture(uNoise, p * .11).g - .35));
  h = min(h, 1. - .75 * smoothstep(.02, .30, wide));
  float skin = 1. - .010 * texture(uNoise, p * .6).r - .018 * pow(texture(uNoise, p.yx * vec2(.05, .9)).r, 6.);
  h = max(h, smoothstep(.22, .80, soft) * skin);
  float edge = min(min(u.x, 1. - u.x) * BLOCK.x, min(u.y, 1. - u.y) * BLOCK.y); o = vec4(h * smoothstep(-.02, .05, edge + .012 * texture(uNoise, p * .3).r), m, 0., 1.); }`;

/* a fresh squeeze of ink on the glass, and maybe a film that is already rolled out */
const POOL = `uniform sampler2D uNoise; uniform vec2 uSize; uniform vec3 uInk0, uInk1, uInk2; uniform float uOut, uFilm, uUp; uniform vec2 uRes; ${UNITS}
void main(){ vec2 p = (gl_FragCoord.xy / uRes - .5) * uSize; vec2 a = uUp > .5 ? vec2(p.y, p.x) : p, h = uUp > .5 ? uSize.yx * .5 : uSize * .5;   /* a.x along the roll, a.y along the roller */
  float n = texture(uNoise, p * .06).g, y = a.y / (h.y - .85);
  float path = -h.x + 1.0 + .20 * sin(a.y * 3.1), d = abs(a.x - path) * .92, w = .23 + .05 * sin(a.y * 2.3 + 1.);
  float bead = 1.9 * sqrt(max(0., 1. - d*d/(w*w))) * step(abs(a.y), h.y - .85) * step(y, uOut * 2. - 1.) * (.86 + .3 * n);
  float film = uFilm * smoothstep(.10, -.12, rect(a - vec2(.15, 0.), vec2(h.x - (uUp > .5 ? .5 : .8), 3.1)) + (n - .5) * .5) * (.60 + .36 * texture(uNoise, p * .55).r);
  float t = sat(a.y / 6.2 + .5); vec3 k = t < .5 ? mix(uInk0, uInk1, smoothstep(.12, .5, t)) : mix(uInk1, uInk2, smoothstep(.5, .88, t));
  float th = bead + film; o = vec4(k * th, th); }`;

/* the roller passes: both sides end up with about half of what was there */
const SPLIT = `
uniform sampler2D uSurf, uRoll, uRelief, uNoise; uniform vec2 uRes, uAt, uSize, uP0, uF, uA; uniform float uLen, uTh, uDir, uSeed, uCut;
float grip(vec2 uv){ return uCut > .5 ? smoothstep(.80, .915, texture(uRelief, uv).r) : 1.; }
float share(vec2 q){ float a = texture(uNoise, q * .62 + uSeed).r, b = texture(uNoise, q * .16 + uSeed * 1.7).r; return .5 + .62 * (a - .5) + .20 * (b - .5); }`;
const ONTO = `${UNITS}${SPLIT}
void main(){ vec2 uv = gl_FragCoord.xy / uRes, q = (uv - .5) * uSize + uAt; vec4 ink = texelFetch(uSurf, ivec2(gl_FragCoord.xy), 0);
  vec2 d = q - uP0; float s = dot(d, uF), v = dot(d, uA);
  if (s >= 0. && s < uLen && abs(v) < RL * .5) {
    vec4 r = texture(uRoll, vec2((uTh + uDir * s / RR) / (2. * PI), v / RL + .5)); float c = grip(uv) * smoothstep(RL * .5, RL * .5 - .06, abs(v));
    float k = share(q); ink = mix(ink, (ink + r) * k, c); }
  o = ink; }`;
const OFF = `${UNITS}${SPLIT}
void main(){ vec2 uv = gl_FragCoord.xy / uRes; vec4 r = texelFetch(uRoll, ivec2(gl_FragCoord.xy), 0);
  float s = mod((uv.x * 2. * PI - uTh) * uDir, 2. * PI) * RR, v = (uv.y - .5) * RL;
  if (s < uLen) { vec2 q = uP0 + uF * s + uA * v, b = (q - uAt) / uSize + .5;
    if (all(greaterThan(b, vec2(0.))) && all(lessThan(b, vec2(1.)))) { float c = grip(b) * smoothstep(RL * .5, RL * .5 - .06, abs(v)); r = mix(r, (r + texture(uSurf, b)) * (1. - share(q)), c); } }
  o = r; }`;

const PRESS = `uniform vec2 uA, uB, uRes; uniform float uGive; ${UNITS}
void main(){ vec2 p = (gl_FragCoord.xy / uRes - .5) * PAPER, ba = uB - uA, pa = p - uA; float t = sat(dot(pa, ba) / max(dot(ba, ba), 1e-5)); o = vec4(uGive * smoothstep(2.0, .7, length(pa - ba * t)), 0., 0., 1.); }`;
const SNAP = `uniform sampler2D uSurf; uniform vec2 uRes; void main(){ vec4 k = texture(uSurf, gl_FragCoord.xy / uRes); o = vec4(sqrt(exp(-k.rgb / max(k.a, 1e-4))), k.a * .5); }`;
const SPENT = `uniform sampler2D uSurf, uRub; uniform vec2 uRes; ${UNITS} void main(){ vec2 u = gl_FragCoord.xy / uRes; float m = texture(uRub, (u - .5) * BLOCK / PAPER + .5).r; o = texture(uSurf, u) * mix(.72, .34, sat(m)); }`;

/* one colour, block to paper. Drawn at any size, so the poster is as sharp as you like */
const PRINT = `uniform sampler2D uPrev, uLayer, uRelief, uRub, uNoise; uniform vec2 uRes, uReg; uniform float uSeed, uTilt; ${UNITS}
void main(){ vec2 u = gl_FragCoord.xy / uRes, p = (u - .5) * PAPER; vec3 was = texture(uPrev, u).rgb;
  float c = cos(uTilt), s = sin(uTilt); vec2 q = mat2(c, s, -s, c) * vec2(-p.x, p.y) + uReg, b = q / BLOCK + .5;
  if (any(lessThan(b, vec2(-.02))) || any(greaterThan(b, vec2(1.02)))) { o = vec4(was, 1.); return; }
  vec4 k = texture(uLayer, b); float th = k.a * 2., m = texture(uRub, vec2(1. - u.x, u.y)).r;
  float fat = 0.; for (int i = 0; i < 8; i++) { float a = float(i) * .7854; vec4 e = texture(uLayer, b + vec2(cos(a), sin(a)) * .045 / BLOCK); float t = max(0., e.a * 2. - .62); if (t > fat) { fat = t; if (th < .02) k.rgb = e.rgb; } }
  float t = max(th, fat * .55 * smoothstep(.25, .6, texture(uNoise, p * .5).g + fat * .3));
  float n1 = texture(uNoise, p * 1.55 + uSeed).r, n2 = texture(uNoise, p * .43 - uSeed).r, n3 = texture(uNoise, p * .09 + uSeed * .3).g, hair = texture(uNoise, p * .21).a;
  float grain = n1 * .52 + n2 * .30 + n3 * .30 + hair * .10;
  float give = t * (.72 + 1.5 * sat(m)) * 2.4; float cover = smoothstep(grain - .13, grain + .17, give) * smoothstep(.004, .03, t);
  float vein = 1. - abs(2. * texture(uNoise, p * .17 + uSeed).g - 1.), body = mix(.80, 1.10, sat(t * 1.6)) - .16 * smoothstep(.72, 1., vein) * sat(t * 1.5) + .10 * (n2 - .5);
  vec3 ink = k.rgb * k.rgb, film = pow(max(ink, 1e-4), vec3(body)); o = vec4(was * mix(vec3(1.), film, cover * .985), 1.); }`;

/* light, shared by everything on the table */
const LIGHT = `${UNITS}${GLSL.tone}
uniform vec3 uCam; uniform vec2 uGaze; uniform vec4 uCapA[8], uCapB[8]; uniform int uCaps; uniform sampler2D uShade; uniform vec4 uShadeBox; uniform float uShadeOn;
const vec3 SUNC = vec3(.775, .705, .590), SKY = vec3(.585, .588, .598);
float gobo(vec2 g){ vec2 p = mat2(.927, -.375, .375, .927) * (g - vec2(-.9, 1.3)); p.x += p.y * .2;
  float m = smoothstep(.7, -.7, rect(p - vec2(1., -1.), vec2(14.4, 10.3))); vec2 per = vec2(12.4, 11.2), c = abs(fract(p / per + .5) - .5) * per; c = per * .5 - c;
  return m * mix(.42, 1., smoothstep(.0, .50, c.x) * smoothstep(.0, .50, c.y)); }
float caps(vec3 p){ float s = 1.; for (int i = 0; i < uCaps; i++) { vec3 a = uCapA[i].xyz, d2 = uCapB[i].xyz - a, w = p - a; float r = uCapA[i].w, B = dot(SUN, d2), C = dot(d2, d2), D = dot(SUN, w), E = dot(d2, w);
    float k = clamp((E - B * D) / max(C - B * B, 1e-4), 0., 1.), t = max(0., k * B - D); float d = length(w + t * SUN - k * d2), soft = .03 + t * .13; s = min(s, smoothstep(r - soft, r + soft, d)); } return s; }
float under(vec3 p){ float s = 1.; for (int i = 0; i < uCaps; i++) { if (i > 1 && i < 6) continue; vec3 a = uCapA[i].xyz, ba = uCapB[i].xyz - a, pa = p - a; float d = length(pa - ba * sat(dot(pa, ba) / max(dot(ba, ba), 1e-5))) - uCapA[i].w; s *= 1. - .62 * exp(-max(d, 0.) * 2.6); } return s; }
const vec2 DISC[12] = vec2[12](vec2(-.326,-.406),vec2(-.840,-.074),vec2(-.696,.457),vec2(-.203,.621),vec2(.962,-.195),vec2(.473,-.480),vec2(.519,.767),vec2(.185,-.893),vec2(.507,.064),vec2(.896,.412),vec2(-.322,-.933),vec2(-.792,-.598));
float sheets(vec3 p){ if (uShadeOn < .5) return 1.; vec2 g = (p.xy + CAST * p.z - uShadeBox.xy) / uShadeBox.zw; if (any(lessThan(g, vec2(0.))) || any(greaterThan(g, vec2(1.)))) return 1.;
  vec2 far = textureLod(uShade, g, 4.5).rg; if (far.g < .002) return 1.; float zb = 0., nb = 1e-4; for (int i = 0; i < 6; i++) { vec2 z = textureLod(uShade, g + DISC[i * 2] * .8 / uShadeBox.zw, 1.5).rg; zb += z.r; nb += z.g; } float up = max(0., (nb < .01 ? far.r / far.g : zb / nb) - p.z);
  float w = .03 + up * .17, l = max(0., log2(w * 11.)), s = 0.; for (int i = 0; i < 5; i++) s += textureLod(uShade, g + DISC[i * 2 + 1] * w * .55 / uShadeBox.zw, l).g; s /= 5.; return 1. - s * smoothstep(.0, .05, up) * mix(1., .78, sat(up * .12)); }
float folds(vec3 p){ vec2 g = (p.xy + CAST * p.z - uShadeBox.xy) / uShadeBox.zw; float zb = 0., nb = 0.; for (int i = 0; i < 12; i++) { float z = texture(uShade, g + DISC[i] * .6 / uShadeBox.zw).r; if (z > p.z + .08) { zb += z; nb++; } } if (nb < .5) return 1.;
  float w = .035 + (zb / nb - p.z) * .15, s = 0.; for (int i = 0; i < 12; i++) s += smoothstep(p.z + .07, p.z + .16, texture(uShade, g + DISC[i] * w / uShadeBox.zw).r); return 1. - s / 12.; }
/* what shiny things see when they look up: a pale ceiling, a window, a long skylight */
vec3 env(vec3 d, float ro){ vec3 c = mix(vec3(.30, .29, .27), vec3(.50, .51, .53), smoothstep(0., 1., d.z)); if (d.z < .03) return c; vec2 p = d.xy / d.z + uGaze;
  vec2 w = mat2(.96, -.27, .27, .96) * (p - vec2(-.31, -.13)); float f = .012 + ro * .5;
  float win = smoothstep(f, -f, rect(w, vec2(.135, .17))) * smoothstep(-.4 * f, f, abs(w.x) - .006) * smoothstep(-.4 * f, f, abs(w.y + .02) - .006);
  vec2 k = mat2(.80, .60, -.60, .80) * (p - vec2(.055, -.02)); float strip = smoothstep(f, -f, rect(k, vec2(.022, .34)));
  return c + vec3(13., 13.6, 14.6) * win + vec3(7.4, 7.6, 8.) * strip; }
float fres(float c, float f0){ return f0 + (1. - f0) * pow(1. - sat(c), 5.); }
vec3 lit(vec3 alb, vec3 n, float sun, float ao){ return alb * (SUNC * max(dot(n, SUN), 0.) * sun + SKY * (.62 + .38 * n.z) * ao); }
vec3 finish(vec3 c){ c = mix(c, .80 + .20 * (1. - exp(-(c - .80) / .20)), step(.80, c)); return srgb(max(c, 0.)); }
vec3 paperTone(vec2 p, sampler2D n){ vec4 a = texture(n, p * .19), b = texture(n, p * 1.3); return vec3(.905, .885, .838) * (1. - .045 * (b.r - .5) - .05 * (a.g - .5) - .035 * a.a); }
`;
const POSTER = `uniform sampler2D uPrint, uNoise; uniform vec2 uRes; ${LIGHT}
void main(){ vec2 u = gl_FragCoord.xy / uRes; o = vec4(srgb(min(paperTone((u - .5) * PAPER, uNoise) * 1.06, 1.) * texture(uPrint, u).rgb), 1.); }`;
const VIEW = `uniform vec4 uView; uniform vec2 uRes; vec2 spot(vec2 f){ return uView.xy + vec2(f.x, uRes.y - f.y) * uView.z; }`;

/* the table top, once per window size: pale wood, tape, pencil marks and everything that never moves */
const DESK = `uniform sampler2D uNoise; uniform vec4 uSlab, uStack, uBlock; ${LIGHT}${VIEW}
float thrown(vec2 q, vec4 b, float z){ float s = 1.; for (int i = 1; i <= 5; i++) { float h = z * float(i) / 5., w = .035 + h * .12; s = min(s, smoothstep(-w, w, rect(q - CAST * h - b.xy, b.zw))); } return s; }
float near(vec2 q, vec4 b, float z){ return 1. - .5 * exp(-max(rect(q - b.xy, b.zw), 0.) / (z * .55)); }
void main(){ vec2 q = spot(gl_FragCoord.xy), g = vec2(q.x * .022, q.y * .21);
  g.y += .06 * texture(uNoise, q * vec2(.012, .02)).b; vec4 a = texture(uNoise, g), b = texture(uNoise, q * .035), f = texture(uNoise, vec2(q.x * .09, q.y * 1.4));
  float rings = .5 + .5 * sin((a.b * 2.4 + q.y * .13) * 26.); vec3 c = vec3(.800, .762, .676) * (1. - .075 * (rings - .5) * smoothstep(.25, .75, b.b) - .10 * (a.g - .5) - .035 * (f.r - .5) - .06 * (b.b - .5));
  float seam = abs(q.y - 7.7); c *= 1. - .28 * smoothstep(.05, .0, seam);
  /* registration: pencil corners and two bits of tape */
  vec2 m = abs(q) - PAPER * .5 - .16; float pen = min(max(abs(m.x), max(-m.y - .9, m.y - .5)), max(abs(m.y), max(-m.x - .9, m.x - .5))); c = mix(c, vec3(.16), .55 * smoothstep(.028, .008, pen) * (.5 + .7 * texture(uNoise, q * 1.1).r));
  for (int i = 0; i < 2; i++) { vec2 t = q - (i == 0 ? vec2(-PAPER.x * .5 - .35, 1.6) : vec2(1.9, PAPER.y * .5 + .30)); float an = i == 0 ? .08 : -.05; t = mat2(cos(an), -sin(an), sin(an), cos(an)) * t; vec2 hs = i == 0 ? vec2(.34, .95) : vec2(.95, .34);
    float d = rect(t, hs) + .03 * (texture(uNoise, q * .9).r - .5); c = mix(c * (1. - .18 * smoothstep(.12, 0., abs(d))), vec3(.70, .66, .40) * (.94 + .12 * texture(uNoise, q * vec2(.3, .3)).a), smoothstep(.02, -.02, d) * .92); }
  float s = gobo(q) * thrown(q, uBlock, ZB) * thrown(q, uSlab, ZS) * thrown(q, uStack, .55); float ao = near(q, uBlock, ZB) * near(q, uSlab, ZS) * near(q, uStack, .55);
  o = vec4(sqrt(c * mix(.72, 1., ao)), s); }`;

const LIE = `
vec2 lie(sampler2D t, vec2 uv, vec2 size, float px, float lod){ vec2 e = px / vec2(textureSize(t, 0)); return vec2(textureLod(t, uv + vec2(e.x, 0.), lod).a - textureLod(t, uv - vec2(e.x, 0.), lod).a, textureLod(t, uv + vec2(0., e.y), lod).a - textureLod(t, uv - vec2(0., e.y), lod).a) / (2. * e * size); }`;
const TABLE = `uniform sampler2D uDesk, uNoise, uRelief, uBlockInk, uSlabInk, uPages; uniform vec4 uSlab, uStack; uniform float uWait; ${LIGHT}${VIEW}${LIE}
vec3 wet(vec3 c, vec3 n, vec3 v, float ro, float amt, float sun){ vec3 r = reflect(-v, n); float F = fres(dot(n, v), .045) * amt; c = c * (1. - F) + env(r, ro) * F; return c + SUNC * sun * amt * .16 * pow(max(dot(r, SUN), 0.), mix(200., 24., min(1., ro * 4.))); }
void main(){ float px = uView.z; vec2 q0 = spot(gl_FragCoord.xy); vec3 ro = uCam, rd = normalize(vec3(q0, 0.) - ro), v = -rd;
  #define ON(at) (ro + rd * ((at) - ro.z) / rd.z).xy
  vec4 desk = texelFetch(uDesk, ivec2(gl_FragCoord.xy), 0); vec3 P = vec3(q0, 0.); float s = desk.a * min(caps(P), sheets(P));
  vec3 col = lit(desk.rgb * desk.rgb, vec3(0., 0., 1.), s, under(P));
  /* paper, a short pile of it */
  for (int i = 0; i < 3; i++) { float z = .14 + .13 * float(i), an = i == 0 ? .035 : i == 1 ? -.022 : .012; vec2 w = ON(z) - uStack.xy + (i == 1 ? vec2(.12, -.1) : vec2(-.08, .12)); w = mat2(cos(an), -sin(an), sin(an), cos(an)) * w; float e0 = rect(w, uStack.zw) + .05 * (texture(uNoise, w * .4).r - .5); if (e0 < .5) { col *= 1. - .30 * smoothstep(.45, 0., e0) * step(0., e0); vec3 c = lit(paperTone(w + float(i) * 3., uNoise) * .97, vec3(0., 0., 1.), gobo(ON(z) + CAST * z) * min(caps(vec3(ON(z), z)), sheets(vec3(ON(z), z))), .92 * under(vec3(ON(z), z))); col = mix(col, c, smoothstep(px, -px, e0)); } }
  vec2 k = ON(.55); float d = rect(k - uStack.xy, uStack.zw) + .045 * (texture(uNoise, k * .5).r - .5), side = d;
  if (d < .4) { P = vec3(k, .55); float t = gobo(P.xy + CAST * P.z) * min(caps(P), sheets(P)); vec3 c = lit(paperTone(k - uStack.xy, uNoise), vec3(0., 0., 1.), t, under(P));
    col *= 1. - .35 * smoothstep(.35, 0., d) * step(0., d); col = mix(col, c, smoothstep(px, -px, d)); }
  /* the glass and the ink on it */
  k = ON(ZS); d = rect(k - uSlab.xy, uSlab.zw - .12) - .12; side = rect(q0 - uSlab.xy, uSlab.zw - .12) - .12;
  if (min(d, side) < px * 2.) { P = vec3(k, ZS); vec2 uv = (k - uSlab.xy) / (uSlab.zw * 2.) + .5; float sh = gobo(P.xy + CAST * P.z) * min(caps(P), sheets(P));
    vec2 e = vec2(1.6) / vec2(textureSize(uSlabInk, 0)); vec4 i = texture(uSlabInk, uv); float gx = texture(uSlabInk, uv + vec2(e.x, 0.)).a - texture(uSlabInk, uv - vec2(e.x, 0.)).a, gy = texture(uSlabInk, uv + vec2(0., e.y)).a - texture(uSlabInk, uv - vec2(0., e.y)).a;
    vec2 g = vec2(gx, gy) / (2. * e * uSlab.zw * 2.); g *= .055 / (1. + .03 * length(g)); vec3 n = normalize(vec3(-g, 1.)); float bev = smoothstep(-.13, 0., d);
    vec3 glass = lit(desk.rgb * desk.rgb * vec3(.80, .93, .875) , vec3(0., 0., 1.), sh * .94, under(P)); glass = mix(glass, vec3(.20, .47, .39) * (.55 + .7 * sh), bev * .62);
    vec3 c = mix(lit(inked(desk.rgb * desk.rgb * vec3(.80, .93, .875), i), n, sh, under(P)), glass, smoothstep(.02, .0, i.a)); vec3 nb = normalize(vec3((k - uSlab.xy) / uSlab.zw * bev * .5, 1.));
    float on = smoothstep(.0, .06, i.a); vec2 g2 = lie(uSlabInk, uv, uSlab.zw * 2., 14., 4.6); g2 *= .30 / (1. + .1 * length(g2)); vec3 n2 = normalize(vec3(-g2 - g * .5, 1.));
    c = mix(wet(c, normalize(vec3(nb.xy * .8, 1.)), v, .03, .34, sh), wet(c, n2, v, .10, .62, sh), on); vec3 e2 = vec3(.13, .42, .34) * (.5 + .6 * sh); col = mix(col, e2, smoothstep(px, -px, side)); col = mix(col, c, smoothstep(px, -px, d)); }
  /* the block */
  k = ON(ZB); d = rect(k, BLOCK * .5); side = rect(q0, BLOCK * .5);
  if (min(d, side) < px * 2.) { P = vec3(k, ZB); vec2 uv = k / BLOCK + .5, e = vec2(1.15) / vec2(textureSize(uRelief, 0)), w = 2. * e * BLOCK;
    float h = texture(uRelief, uv).r, hx = texture(uRelief, uv + vec2(e.x, 0.)).r - texture(uRelief, uv - vec2(e.x, 0.)).r, hy = texture(uRelief, uv + vec2(0., e.y)).r - texture(uRelief, uv - vec2(0., e.y)).r;
    vec4 i = texture(uBlockInk, uv); float ix = texture(uBlockInk, uv + vec2(e.x, 0.)).a - texture(uBlockInk, uv - vec2(e.x, 0.)).a, iy = texture(uBlockInk, uv + vec2(0., e.y)).a - texture(uBlockInk, uv - vec2(0., e.y)).a;
    vec2 gi = vec2(ix, iy) / w; gi *= .05 / (1. + .03 * length(gi)); vec2 g = vec2(hx, hy) / w * .115 + gi; g /= 1. + .22 * length(g); vec3 n = normalize(vec3(-g, 1.));
    float deep = 1. - h, low = textureLod(uRelief, uv, 3.6).r; float ao = sat(1. - .55 * max(0., low - h)) * under(P);
    float dark = 1.; for (int j = 1; j <= 5; j++) { float t = float(j) * .035; dark = min(dark, 1. - smoothstep(0., .06, texture(uRelief, uv + SUN.xy * t / BLOCK).r - h - t * SUN.z / .15 * .22)); }
    float sh = gobo(P.xy + CAST * P.z) * min(caps(P), sheets(P)); vec4 tx = texture(uNoise, k * .23);
    vec3 skin = vec3(.108, .142, .122) * (.86 + .28 * tx.g), cutc = vec3(.555, .440, .285) * (.82 + .30 * texture(uNoise, k * .8).r); vec3 lino = mix(cutc, skin, smoothstep(.86, .97, h));
    vec3 c = lit(inked(lino, i), n, sh * mix(.5, 1., dark), ao); float shine = smoothstep(.03, .3, i.a); vec2 g2 = lie(uBlockInk, uv, BLOCK, 12., 4.2); g2 *= .16 / (1. + .1 * length(g2)); vec2 gr = vec2(hx, hy) / w * .10; vec3 n2 = normalize(vec3(-g2 - gi * .5 - gr, 1.));
    c = wet(c, mix(n, n2, shine), v, mix(.30, .10, shine), mix(.35, .72, shine) * smoothstep(.7, .95, h), sh * dark);
    vec3 e3 = lit(vec3(.55, .40, .24) * (.8 + .4 * texture(uNoise, q0 * vec2(.4, .4)).g), normalize(vec3(sign(q0) * .6, .5)), .35, .75); col = mix(col, e3, smoothstep(px, -px, side)); col = mix(col, c, smoothstep(px, -px, d)); }
  o = vec4(finish(col), 1.); }`;

/* paper as a sheet of 5,000 little quads that can roll up without stretching */
const SHEET_VS = `
uniform vec2 uGrid; uniform vec3 uPos, uCurl; uniform vec4 uPose; uniform vec4 uBend; uniform vec4 uView; uniform vec2 uRes; uniform vec3 uCam; uniform float uRad, uFlat; uniform vec4 uShadeBox; ${UNITS}
out vec2 vS; out vec3 vP, vN;
/* uCurl: direction and distance of the fold. uPose: turn, flip, size, how firmly it lies. uBend: lift, bow, wave, time */
vec3 sheet(vec2 s){ vec2 p = (s - .5) * PAPER; vec2 off = max(abs(p) - BLOCK * .5, 0.); float o2 = length(off); float z = -uPose.w * (.10 * o2 + .22 * o2 * o2);
  z += uBend.x + uBend.y * p.x * p.x * .09 + uBend.z * sin(p.y * .55 + p.x * .35 + uBend.w) * .5; vec3 P = vec3(p, z);
  float x = dot(p, uCurl.xy) - uCurl.z; if (x > 0.) { float th = x / uRad, along, up; if (th < PI) { along = uRad * sin(th); up = uRad * (1. - cos(th)); } else { float e = x - PI * uRad; along = -e; up = 2. * uRad - .55 * uRad * (1. - exp(-e * .30)); } P.xy += uCurl.xy * (along - x); P.z += up; }
  float f = uPose.y, cf = cos(f), sf = sin(f); P = vec3(P.x * cf - P.z * sf, P.y, P.x * sf + P.z * cf) * uPose.z; float c = cos(uPose.x), q = sin(uPose.x); return vec3(P.x * c - P.y * q, P.x * q + P.y * c, P.z) + uPos; }
void main(){ int c = gl_VertexID % 6; vec2 cell = vec2((gl_VertexID / 6) % int(uGrid.x), (gl_VertexID / 6) / int(uGrid.x)); vec2 k = c == 0 ? vec2(0.) : c == 1 || c == 3 ? vec2(1., 0.) : c == 2 || c == 5 ? vec2(0., 1.) : vec2(1.); if (c == 4) k = vec2(1.);
  vec2 s = (cell + k) / uGrid; s = (s - .5) * 1.012 + .5; vS = s; vP = sheet(s); vec2 e = vec2(.004, 0.); vN = cross(sheet(s + e.xy) - sheet(s - e.xy), sheet(s + e.yx) - sheet(s - e.yx));
  if (uFlat > .5) { vec2 g = (vP.xy + CAST * vP.z - uShadeBox.xy) / uShadeBox.zw; gl_Position = vec4(g * 2. - 1., 1. - vP.z / 20., 1.); }
  else { vec2 m = (vP.xy - uCam.xy) * uCam.z / (uCam.z - vP.z) + uCam.xy, f = (m - uView.xy) / uView.z; gl_Position = vec4(f.x / uRes.x * 2. - 1., 1. - f.y / uRes.y * 2., 1. - vP.z / 20., 1.); } }`;
const SHEET_FS = `in vec2 vS; in vec3 vP, vN; uniform sampler2D uPrint, uNoise, uRelief, uBlockInk, uRub; uniform float uDown, uFlat2, uInkOn; ${LIGHT}
void main(){ vec2 e = (.5 - abs(vS - .5)) * PAPER; float rag = min(e.x, e.y) - .035 * texture(uNoise, vS * PAPER * .55).r; float a = smoothstep(0., fwidth(rag) + 1e-5, rag); if (a < .02) discard;
  vec3 n = normalize(vN), v = normalize(uCam - vP); bool back = dot(n, v) > 0.; if (!back) n = -n; vec2 r = vec2(1. - vS.x, vS.y), p = (vS - .5) * PAPER; vec3 alb = paperTone(p, uNoise); float gloss = 0.;
  vec3 pr = texture(uPrint, r).rgb; vec4 nz = texture(uNoise, p * .8);
  if (back) { alb *= mix(vec3(1.), pr, .045); if (uDown > 0.) { vec2 b = p / BLOCK + .5; vec2 in2 = step(abs(b - .5), vec2(.5)); float on = in2.x * in2.y * uDown, m = texture(uRub, vS).r; vec2 ex = vec2(3.) / vec2(textureSize(uRelief, 0)); float l = 1.8;
      float hx = textureLod(uRelief, b + vec2(ex.x, 0.), l).r - textureLod(uRelief, b - vec2(ex.x, 0.), l).r, hy = textureLod(uRelief, b + vec2(0., ex.y), l).r - textureLod(uRelief, b - vec2(0., ex.y), l).r; n = normalize(n + vec3(-hx, -hy, 0.) * on * (.25 + 1.15 * m));
      vec4 k = textureLod(uBlockInk, b, 1.5); alb *= mix(vec3(1.), masstone(k), on * uInkOn * smoothstep(.02, .35, k.a) * (.06 + .46 * sat(m))); alb *= 1. - .05 * on * m * (1. - textureLod(uRelief, b, l).r); } }
  else { alb *= pr; float ink = 1. - dot(pr, vec3(.3333)); gloss = smoothstep(.12, .55, ink); }
  n = normalize(n + vec3((nz.r - .5) * .05, (nz.a - .1) * .04, 0.)); float s = gobo(vP.xy + CAST * vP.z) * min(caps(vP), uFlat2 > .5 ? 1. : folds(vP + n * .06)); vec3 c = lit(alb, n, s, under(vP));
  c += alb * alb * SUNC * .22 * s * max(dot(-n, SUN), 0.); vec3 rf = reflect(-v, n); c += gloss * fres(dot(n, v), .03) * env(rf, .12) * .75; o = vec4(finish(c) * a, a); }`;
const SHADE_FS = `in vec2 vS; in vec3 vP, vN; void main(){ if (any(lessThan(vS, vec2(0.))) || any(greaterThan(vS, vec2(1.)))) discard; o = vec4(vP.z, 1., 0., 1.); }`;

/* the brayer and the baren are solid shapes, marched ray by ray inside their own little rectangle */
const TOOL = `uniform sampler2D uRoll, uNoise, uBlockInk, uSlabInk; uniform vec4 uSlab; uniform vec3 uPos; uniform vec4 uTurn; uniform float uSpin, uKind; ${LIGHT}${VIEW}${LIE}
vec3 turn(vec3 p){ return vec3(p.x * uTurn.x + p.y * uTurn.y, -p.x * uTurn.y + p.y * uTurn.x, p.z); } vec3 back(vec3 p){ return vec3(p.x * uTurn.x - p.y * uTurn.y, p.x * uTurn.y + p.y * uTurn.x, p.z); }
float cap(vec3 p, vec3 a, vec3 b, float r){ vec3 pa = p - a, ba = b - a; return length(pa - ba * sat(dot(pa, ba) / dot(ba, ba))) - r; }
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
const vec3 H0 = vec3(0., 2.15, 1.46);
vec3 grip(vec3 p){ p -= H0; return vec3(p.x, p.y * uTurn.z + p.z * uTurn.w, -p.y * uTurn.w + p.z * uTurn.z); }
float girth(float s){ return .285 - .055 * smoothstep(.74, .80, s) + .225 * smoothstep(.8, 2.5, s) - .15 * smoothstep(2.7, 4.3, s) + .075 * smoothstep(4.2, 4.9, s); }
vec2 map(vec3 p){
  if (uKind > .5) { float r = length(p.xy), z = p.z; vec2 d = abs(vec2(r, z - .24)) - vec2(1.42, .16); float disc = length(max(d, 0.)) + min(max(d.x, d.y), 0.) - .09; float knob = length(vec3(p.xy * vec2(1., .8), (z - .92) * 1.25)) - .56; float neck = cap(p, vec3(0., 0., .3), vec3(0., 0., .8), .33); float t = smin(disc, smin(knob, neck, .3), .35); return vec2(t * .8, z < .13 ? 6. : 4.); }
  vec3 c = p - vec3(0., 0., RR); vec2 q = vec2(length(c.yz) - RR + .05, abs(c.x) - RL * .5 + .05); float roll = min(max(q.x, q.y), 0.) + length(max(q, 0.)) - .05; vec2 m = vec2(roll, 1.);
  vec3 a = vec3(abs(p.x), p.yz); float nut = max(length(c.yz) - .24, abs(abs(c.x) - RL * .5 - .13) - .15); float rod = cap(a, vec3(RL * .5 + .24, 0., RR), vec3(RL * .5 + .24, .75, RR + .10), .105); rod = smin(rod, cap(a, vec3(RL * .5 + .24, .75, RR + .10), vec3(.20, 2.05, 1.42), .105), .10); rod = min(rod, nut); if (rod < m.x) m = vec2(rod, 2.);
  vec3 h = grip(p); float s = clamp(h.y, 0., 4.72); float hd = (length(vec3(h.x, h.y - s, h.z)) - girth(s)) * .86; if (hd < m.x) m = vec2(hd, h.y < .77 ? 3. : 4.); return m; }
vec3 norm(vec3 p){ vec2 e = vec2(.006, -.006); return normalize(e.xyy * map(p + e.xyy).x + e.yyx * map(p + e.yyx).x + e.yxy * map(p + e.yxy).x + e.xxx * map(p + e.xxx).x); }
vec3 below(vec3 p, vec3 d){ vec3 w = p + d * (p.z + uPos.z) / max(-d.z, .05); vec2 q = back(w).xy + uPos.xy; vec3 c = vec3(.74, .70, .62) * (.5 + .5 * gobo(q)); vec2 b = q / BLOCK + .5; float in1 = smoothstep(.1, -.1, rect(q, BLOCK * .5)); c = mix(c, inked(vec3(.2, .2, .16), textureLod(uBlockInk, b, 3.)) * .8, in1);
  vec2 g = (q - uSlab.xy) / (uSlab.zw * 2.) + .5; float in2 = smoothstep(.1, -.1, rect(q - uSlab.xy, uSlab.zw)); return mix(c, inked(vec3(.62, .70, .62), textureLod(uSlabInk, g, 3.)) * .9, in2); }
void main(){ vec2 q0 = spot(gl_FragCoord.xy); vec3 ro = uCam, rd = normalize(vec3(q0, 0.) - ro); float px = uView.z; vec3 o0 = turn(ro - uPos), d = turn(rd); float top = uKind > .5 ? 1.6 : 4.4, t = (top - o0.z) / d.z, end = (-.02 - o0.z) / d.z, best = 1e3, tb = t; vec2 m; bool hit = false;
  for (int i = 0; i < 46; i++) { m = map(o0 + d * t); if (m.x < best) { best = m.x; tb = t; } if (m.x < .0025) { hit = true; break; } t += m.x; if (t > end) break; }
  float a = hit ? 1. : smoothstep(px * 1.1, 0., best); if (a <= 0.) discard; vec3 p = o0 + d * (hit ? t : tb), n = norm(p); m = map(p); vec3 N = back(n), P = back(p) + uPos, v = -rd, alb, c; float s = gobo(P.xy + CAST * P.z), k = m.y; vec3 r = reflect(rd, N);
  if (k < 1.5) { float be = atan(-p.y, RR - p.z); vec2 u = vec2((uSpin + be) / (2. * PI), p.x / RL + .5), e = vec2(1.2 / 512., 1.2 / 384.); vec4 i = texture(uRoll, u); float gu = texture(uRoll, u + vec2(e.x, 0.)).a - texture(uRoll, u - vec2(e.x, 0.)).a, gv = texture(uRoll, u + vec2(0., e.y)).a - texture(uRoll, u - vec2(0., e.y)).a;
    vec3 tu = normalize(vec3(0., -(RR - p.z), -p.y) + 1e-4); vec3 b = -tu * gu / (2. * e.x * 2. * PI * RR) - vec3(1., 0., 0.) * gv / (2. * e.y * RL); b *= .07; b /= 1. + 1.3 * length(b); vec2 g2 = lie(uRoll, u, vec2(2. * PI * RR, RL), 4., 0.); vec3 nn = normalize(n + b), ns = normalize(n + b * .22 + (tu * g2.x - vec3(1., 0., 0.) * g2.y) * .045); N = back(nn); r = reflect(rd, back(ns)); float end1 = smoothstep(RL * .5 - .02, RL * .5, abs(p.x));
    alb = inked(vec3(.055, .055, .06), i * (1. - end1)); float self = smoothstep(-.1, .35, dot(n, turn(SUN))); c = lit(alb, N, s * self, mix(.4, 1., smoothstep(-.9, .4, n.z))); float sh = smoothstep(.03, .25, i.a); vec3 R = r.z > 0. ? env(r, mix(.25, .07, sh)) : below(p, turn(r)); c += R * fres(dot(N, v), .045) * mix(.5, 1., sh); }
  else if (k < 3.5) { float gr = texture(uNoise, p.xy * vec2(2., .3)).r; vec3 f0 = k < 2.5 ? vec3(.66, .67, .69) : vec3(.86, .63, .27); N = normalize(N + (gr - .5) * .05); r = reflect(rd, N); vec3 R = r.z > 0. ? env(r, .06) * .55 + .25 : below(p, turn(r)); c = R * f0 * mix(.75, 1.1, s) + f0 * SUNC * s * pow(max(dot(r, SUN), 0.), 90.) * 1.6; }
  else if (k < 5.) { vec3 h = uKind > .5 ? p : grip(p); vec2 gq = uKind > .5 ? vec2(h.x * .16, h.y * 1.1) : vec2(h.y * .10, atan(h.x, h.z) * .34); vec4 g = texture(uNoise, gq), g2 = texture(uNoise, gq * vec2(2.1, 5.)); alb = mix(vec3(.345, .155, .055), vec3(.60, .33, .135), sat(.15 + 1.1 * g.g - .5 * g2.r)); alb *= uKind > .5 ? vec3(1.15, 1.2, 1.3) : vec3(1.);
    if (uKind < .5) { float band = smoothstep(.06, .03, abs(h.y - 4.35)); alb = mix(alb, vec3(.62, .055, .03), band); } float self = smoothstep(-.15, .3, dot(N, SUN)); c = lit(alb, N, s * self, mix(.45, 1., smoothstep(-.7, .5, N.z))); vec3 R = r.z > 0. ? env(r, .10) : below(p, turn(r)); c += R * fres(dot(N, v), .04) * .9; }
  else { alb = vec3(.62, .58, .50); c = lit(alb, N, s, .7); }
  o = vec4(finish(c) * a, a); }`;

/* string and pegs */
const STRING = `uniform sampler2D uNoise; uniform vec4 uPegs[14]; uniform int uN; uniform vec3 uLine; ${LIGHT}${VIEW}
void main(){ vec2 q = spot(gl_FragCoord.xy); float px = uView.z, y = uLine.x + uLine.y * (q.x * q.x) , d = abs(q.y - y); vec3 c = vec3(.72, .68, .58) * (.72 + .4 * sin((q.x + (q.y - y) * 3.) * 46.) * .5 + .2); float a = smoothstep(.030 + px, .030, d);
  for (int i = 0; i < uN; i++) { vec2 p = q - uPegs[i].xy; float k = uPegs[i].z; p = vec2(p.x * cos(k) - p.y * sin(k), p.x * sin(k) + p.y * cos(k)); float b = rect(p - vec2(0., .06), vec2(.085, .40)) - .03; if (b < px * 2.) { float g = texture(uNoise, p * vec2(.9, .12) + float(i)).r; vec3 w = vec3(.70, .50, .29) * (.78 + .4 * g); w *= 1. - .55 * smoothstep(.025, 0., abs(p.x)) ; float sp = rect(p - vec2(0., .0), vec2(.12, .055)); w = mix(w, vec3(.62, .63, .65), smoothstep(px, -px, sp)); w *= .86 + .3 * smoothstep(.1, -.1, p.x); c = mix(c, w, smoothstep(px, -px, b)); a = max(a, smoothstep(px, -px, b)); } }
  o = vec4(finish(c * 1.02) * a, a); }`;
const WASH = `uniform sampler2D uSurf, uNoise; uniform vec2 uRes; uniform float uK; void main(){ vec2 u = gl_FragCoord.xy / uRes; float e = u.x + .08 * (texture(uNoise, u.yy * .4).g - .5); o = texture(uSurf, u) * smoothstep(uK - .01, uK + .03, e); }`;

/* ---------------------------------------------------------------- the room */
start(async () => {
  window.__ready = false; const cover = warming(), { ui, sound, hint } = room();
  const stage = new Stage({ dpr: 2, budget: 3.4, min: .5 }), gl = context(stage.canvas, { antialias: true }), P = stage.pointer;
  if (!CAP) Object.assign(stage.canvas.style, { opacity: 0, pointerEvents: 'none' }); /* a tap on the empty page is not yet a visitor's hand */ stage.canvas.setAttribute('aria-label', 'A printmaking table from above: ink on a glass slab, a brayer, a carved lino block and paper');
  const prog = Object.fromEntries(Object.entries({ NOISE, RELIEF_FS, POOL, ONTO, OFF, PRESS, SNAP, SPENT, PRINT, POSTER, DESK, TABLE, TOOL, STRING, WASH }).map(([k, fs]) => [k, new Program(gl, fs)]));
  prog.GOUGE = new Program(gl, GOUGE, GOUGE_VS); prog.SHEET = new Program(gl, SHEET_FS, SHEET_VS); prog.SHADE = new Program(gl, SHADE_FS, SHEET_VS);
  await warm();
  const vao = gl.createVertexArray(), small = matchMedia('(max-width: 720px)').matches;

  const mips = (t) => { gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); };
  const fill = (t, r, g, b, a) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.clearColor(r, g, b, a); gl.clear(gl.COLOR_BUFFER_BIT); gl.clearColor(0, 0, 0, 0); };
  const grain = target(gl, 512, 512, { format: 'rgba8', wrap: gl.REPEAT }); pass(gl, prog.NOISE, {}, grain); mips(grain);

  /* cut the block */
  const art = mirrored(artwork(...RELIEF)), mask = texture(gl, art, { mip: true }), cuts = gouges(art), cutTex = texture(gl, null, { w: 2, h: cuts.length / 8, format: 'rgba32f', filter: gl.NEAREST, data: cuts });
  const raw = target(gl, ...RELIEF, { format: 'r16f' }), relief = target(gl, ...RELIEF, { format: 'rg16f' });
  fill(raw, 1, 1, 1, 1); gl.viewport(0, 0, ...RELIEF); gl.enable(gl.BLEND); gl.blendEquation(gl.MIN); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(vao);
  prog.GOUGE.use().set({ uCuts: cutTex }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, cuts.length / 8); gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);
  pass(gl, prog.RELIEF_FS, { uRaw: raw, uMask: mask, uNoise: grain, uRes: RELIEF }, relief); mips(relief); raw.free();

  /* everything that can hold ink: a map, and a spare to read from while writing. Only the rectangle that changes is copied */
  const surface = (w, h) => {
    const a = target(gl, w, h), b = target(gl, w, h);
    return Object.assign(a, { write(p, u, [x, y, X, Y] = [0, 0, w, h]) {
      if (X <= x || Y <= y) return;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, a.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, b.fb); gl.blitFramebuffer(x, y, X, Y, x, y, X, Y, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.enable(gl.SCISSOR_TEST); gl.scissor(x, y, X - x, Y - y); pass(gl, p, { ...u, uSurf: b, uRes: [w, h] }, a); gl.disable(gl.SCISSOR_TEST); a.dirty = true;
    } });
  };
  const block = surface(...RELIEF), slab = surface(768, 768), rub = target(gl, 194, 242, { format: 'r16f' });
  const roller = { now: target(gl, 512, 384, { wrap: gl.REPEAT }), was: target(gl, 512, 384, { wrap: gl.REPEAT }) };
  const shade = target(gl, 640, 480, { format: 'rg16f' }), shadeZ = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, shadeZ); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, 640, 480); gl.bindFramebuffer(gl.FRAMEBUFFER, shade.fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, shadeZ); gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  /* where things are, for this window */
  const T = { slots: [] }; let desk = null, avoid = null;
  stage.onResize((w, h, pr) => {
    const clean = document.documentElement.classList.contains('clean'), part = w <= 540 && h <= 480 && !clean /* a phone that shows only half of the page */, phone = w / h < .8, low = w / h >= 1.25 && h <= 480 && !clean && !part; T.phone = phone || low;
    /* a phone on its side: glass, block and drying prints next to each other */
    if (low) { T.s = (h - 96) / PH; T.ox = Math.max(w * .5, 240 + PW / 2 * T.s); T.oy = (h - 60) / 2; const L = (T.ox - 28) / T.s - BW / 2, half = clamp((h - 250) / 2, 22, 70); T.slab = [-(L + BW / 2) + L / 2 - .4, (56 + half - T.oy) / T.s, Math.min(5.1, L / 2 - .5), Math.min(2.9, half / T.s)]; T.stack = [(w - T.ox) / T.s + PW / 2 + .3, 0, PW / 2, PH / 2]; T.up = 1; T.line = [0, 0]; }
    else if (phone) { T.s = Math.min(w / 11.2, (h - 376) / 16.1); T.ox = w / 2; T.oy = h - 212 - 6.1 * T.s; const top = (164 - T.oy) / T.s; T.slab = [0, top + 1.8, Math.min(5.1, w / T.s / 2 - .45), 1.8]; T.stack = [12.6, 1, PW / 2, PH / 2]; T.up = 1; T.line = [0, 0]; T.baren = [-6.55, 4.5]; }
    else { const bare = document.body.classList.contains('clean') || document.documentElement.classList.contains('clean'); T.s = bare ? Math.min((h - 40) / 14.6, w / 17) : Math.min((h - (part ? 208 : 292)) / PH, w / (part ? 23 : 25.4)); T.ox = w * .5 + (bare ? 0 : Math.min(18, w * .012)); T.oy = bare ? h * .53 : part ? 120 + (h - 208) / 2 : 184 + (h - 292) / 2; const L = T.ox / T.s, R = (w - T.ox) / T.s; T.slab = [-(L + 4.9) / 2 - .3, -1.5, Math.min(3.9, (L - 5.7) / 2), 4.0]; T.stack = [Math.max(10.9, R - 4.2), bare ? .15 : -.55, PW / 2, PH / 2]; T.up = 0; T.line = [((bare ? 16 : 94) - T.oy) / T.s, 0]; T.baren = [Math.max(6.9, R - 8.2), 5.6]; if (bare) { T.slab = [-9.4, -.6, 3.9, 4]; T.stack[0] = 10.9; T.baren = [7.2, 5.2]; } }
    const half = w / T.s / 2; T.line[1] = -.34 / (half * half); T.slots.length = 0; T.size = phone ? .2 : low ? Math.min(.36, (w - 28 - T.ox - PW / 2 * T.s) / 3 * .94 / (PW * T.s)) : .205;
    if (low) { const a = T.ox + PW / 2 * T.s + 14, c = (w - 14 - a) / 3; for (const [i, j] of [[0, 0], [1, 0], [2, 0], [1, 1], [2, 1]]) T.slots.push([(a + c * (i + .5) - T.ox) / T.s, (112 + j * 124 - T.oy) / T.s]); T.baren = [(a + c * .5 - T.ox) / T.s, (238 - T.oy) / T.s]; }
    else for (let i = 0; i < (phone ? 3 : 6); i++) { const side = i % 2 ? -1 : 1, k = Math.floor(i / 2); T.slots.push(phone ? [4.75 + i * .22, 7.3 + i * .2] : [side * (6.05 + k * (PW * T.size + .45)), side]); }
    avoid = null; T.stale = true;
  });
  const view = () => [-T.ox / T.s, -T.oy / T.s, 1 / (T.s * stage.pr), 0];
  const labelBox = () => (avoid ||= ((b) => [(b.left - T.ox) / T.s - .4, (b.top - T.oy) / T.s - .4, (b.left + Math.min(b.width, 330) - T.ox) / T.s + .4, (b.bottom - T.oy) / T.s + 9])(document.getElementById('label').getBoundingClientRect()));

  /* ---- ink */
  const absorb = (hex) => hexLinear(hex).map((v) => -Math.log(clamp(v, .004, .985)));
  let ink = 0, pouring = null;
  const slabSize = () => [T.slab[2] * 2, T.slab[3] * 2];
  const pour = (i, film, out = 1) => { const c = INKS[i].c.map(absorb), k = c.length > 1 ? c : [c[0], c[0], c[0]]; pass(gl, prog.POOL, { uNoise: grain, uSize: slabSize(), uInk0: k[0], uInk1: k[1], uInk2: k[2], uOut: out, uFilm: film, uUp: T.up, uRes: [768, 768] }, slab); slab.dirty = true; };
  const setInk = (i, film = .55) => { if (i === ink && !pouring) return; ink = i; pouring = { t: 0, film }; dots.forEach((b, j) => b.setAttribute('aria-pressed', j === i)); sound.noise({ f: 2600, to: 900, d: .22, g: .08, q: .8 }); };

  /* ---- the brayer */
  const br = { x: 0, y: 0, z: 1.2, a: 0, spin: 0, seed: 0, worked: 0, speed: 0 };
  const PITCH = [Math.cos(.36), Math.sin(.36)];
  const box = (s, at, size, x0, y0, x1, y1) => { const u = (x) => ((x - at[0]) / size[0] + .5) * s.w, v = (y) => ((y - at[1]) / size[1] + .5) * s.h; return [clamp(Math.floor(u(x0)) - 1, 0, s.w), clamp(Math.floor(v(y0)) - 1, 0, s.h), clamp(Math.ceil(u(x1)) + 1, 0, s.w), clamp(Math.ceil(v(y1)) + 1, 0, s.h)]; };
  /** Roll in a straight line from where it is to (x, y). */
  function roll(x, y) {
    const dx = x - br.x, dy = y - br.y, f = [Math.sin(br.a), -Math.cos(br.a)], ax = [Math.cos(br.a), Math.sin(br.a)], go = dx * f[0] + dy * f[1];
    if (Math.abs(go) < .004) { br.x = x; br.y = y; return; }
    if (T.up && y < T.slab[1] + T.slab[3] && Math.abs(x - T.slab[0]) < T.slab[2] && Math.sign(go) !== br.dir) { br.spin = (br.spin + 2.9) % TAU; }
    br.dir = Math.sign(go);
    const n = Math.min(8, Math.ceil(Math.abs(go) / 1.6)), len = Math.abs(go) / n, dir = Math.sign(go), F = [f[0] * dir, f[1] * dir], hx = Math.abs(ax[0]) * RL / 2, hy = Math.abs(ax[1]) * RL / 2;
    for (let i = 0; i < n; i++) {
      const px = br.x + dx * i / n, py = br.y + dy * i / n, x0 = Math.min(px, px + F[0] * len) - hx, x1 = Math.max(px, px + F[0] * len) + hx, y0 = Math.min(py, py + F[1] * len) - hy, y1 = Math.max(py, py + F[1] * len) + hy;
      br.seed = (br.seed + .377) % 7;
      for (const [s, at, size, cut] of [[slab, T.slab, slabSize(), 0], [block, [0, 0], [BW, BH], 1]]) {
        if (x1 < at[0] - size[0] / 2 || x0 > at[0] + size[0] / 2 || y1 < at[1] - size[1] / 2 || y0 > at[1] + size[1] / 2) continue;
        const u = { uRelief: relief, uNoise: grain, uAt: [at[0], at[1]], uSize: size, uP0: [px, py], uF: F, uA: ax, uLen: len, uTh: br.spin, uDir: dir, uSeed: br.seed, uCut: cut };
        for (let k = 0; k < (T.up && !cut ? 3 : 1); k++) {                                                 // a phone's slab is shorter than the roller is round, so it counts three times
          const { now, was } = roller; roller.now = was; roller.was = now; u.uTh = (br.spin + k * TAU / 3) % TAU;   // both halves of the split are worked out
          pass(gl, prog.OFF, { ...u, uSurf: s, uRoll: now, uRes: [512, 384] }, was);                       // from how things were before the touch
          s.write(prog.ONTO, { ...u, uRoll: now }, box(s, at, size, x0, y0, x1, y1)); if (cut) br.worked += len;
        }
      }
      br.spin = (br.spin + dir * len / RR + TAU * 4) % TAU;
    }
    br.x = x; br.y = y;
  }
  const stroke = (a, from, to, n = 14) => { br.a = a; br.x = from[0]; br.y = from[1]; for (let i = 1; i <= n; i++) roll(lerp(from[0], to[0], i / n), lerp(from[1], to[1], i / n)); };
  const flip = Math.PI;
  const charge = (n = 1) => { const [sx, sy, hw, hh] = T.slab, a = T.up ? flip : flip / 2, A = T.up ? [sx, sy - hh + .4] : [sx - hw + .8, sy], B = T.up ? [sx, sy + hh - .4] : [sx + hw - .8, sy]; for (let i = 0; i < n; i++) { stroke(a, A, B); stroke(a, B, A); } };
  /* somebody was here before you: ink rolled out, block half done */
  pour(0, 1); charge(5); stroke(0, [-.9, 6], [-.9, -2.2]); charge();

  /* ---- paper */
  const newPage = () => { const p = { layers: [], tex: target(gl, ...SHEET, { format: 'rgba8' }), inks: [], turn: (rnd() - .5) * .06 }; fill(p.tex, 1, 1, 1, 1); mips(p.tex); return p; };
  const rnd = rng(15), freePage = (p) => { p.tex.free(); p.layers.forEach((l) => { l.ink.free(); l.rub.free(); }); };
  const inkOn = (p, l, from, to) => pass(gl, prog.PRINT, { uPrev: from, uLayer: l.ink, uRub: l.rub, uRelief: relief, uNoise: grain, uReg: l.reg, uTilt: l.tilt, uSeed: l.seed, uRes: [to.w, to.h] }, to);
  /** The moment of truth: what is on the block, times how well it was rubbed, goes to the paper. */
  function transfer(p) {
    const l = { ink: target(gl, small ? 768 : 1024, small ? 960 : 1280, { format: 'rgba8' }), rub: target(gl, rub.w, rub.h, { format: 'r16f' }), seed: rnd() * 9, tilt: (rnd() - .5) * (p.layers.length ? .012 : .004), reg: p.layers.length ? [(rnd() < .5 ? -1 : 1) * rnd.range(.05, .10), rnd.range(-.09, .09)] : [rnd.range(-.02, .02), rnd.range(-.02, .02)] };
    pass(gl, prog.SNAP, { uSurf: block, uRes: [l.ink.w, l.ink.h] }, l.ink);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, rub.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, l.rub.fb); gl.blitFramebuffer(0, 0, rub.w, rub.h, 0, 0, rub.w, rub.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    const next = target(gl, ...SHEET, { format: 'rgba8' }); inkOn(p, l, p.tex, next); p.tex.free(); p.tex = next; mips(next);
    p.layers.push(l); p.inks.push(INKS[ink].name.toLowerCase()); block.write(prog.SPENT, { uRub: l.rub });
  }
  /** Print it again, bigger, from the same ink: a poster 2400 pixels wide. */
  function save(p) {
    const w = Math.min(2400, gl.getParameter(gl.MAX_TEXTURE_SIZE)), h = Math.round(w * PH / PW); let a = target(gl, w, h, { format: 'rgba8' }), b = target(gl, w, h, { format: 'rgba8' }); fill(a, 1, 1, 1, 1);
    for (const l of p.layers) { inkOn(p, l, a, b); [a, b] = [b, a]; }
    pass(gl, prog.POSTER, { uPrint: a, uNoise: grain, uRes: [w, h] }, b);
    const px = new Uint8ClampedArray(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, b.fb); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null); a.free(); b.free();
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(new ImageData(px, w, h), 0, 0);
    c.toBlob((blob) => saveFile(blob, `ray-print-${p.inks.join('-').replace(/\s/g, '-') || 'blank'}.png`), 'image/png');
    sound.tone({ f: 520, to: 780, d: .16, g: .1 });
  }

  /* ---- what happens when. mode: ink, lay, rub, peel, show, hang */
  const M = { mode: 'ink', t: 0 }, line = []; let page = null, waiting = null;
  const S = { x: 0, y: 0, z: 0, turn: 0, flip: 0, size: 1, hold: 0, bow: 0, wave: 0, cx: 1, cy: 0, cd: 99, r: .6 };
  const at = (o) => ({ x: 0, y: 0, z: ZB + .02, turn: 0, flip: 0, size: 1, bow: 0, wave: 0, hold: 0, ...o });
  const stackPose = () => at({ x: T.stack[0], y: T.stack[1], z: .62 });
  const slotPose = (i) => { const [x, y] = T.slots[i % T.slots.length]; if (T.phone) return at({ x, y, z: .05 + i * .03, size: T.size * 1.15, flip }); const k = CAM / (CAM - 2.6), X = x * k; return at({ x, y: (T.line[0] + T.line[1] * X * X - .12) / k + PH * T.size / 2, z: 2.6, size: T.size, flip }); };
  let from = at(), to = at();
  const go = (mode) => { M.mode = mode; M.t = 0; tell(); };
  const mix = (k, keys = ['x', 'y', 'z', 'turn', 'flip', 'size']) => { for (const n of keys) S[n] = lerp(from[n], to[n], k); };
  function lay() {
    if (M.mode === 'show') hang(true); if (M.mode !== 'ink' && M.mode !== 'hang') return;
    if (M.mode === 'hang') settle();
    if (waiting) { page = waiting; waiting = null; from = at({ ...stackPose(), flip }); } else { page = newPage(); from = stackPose(); }
    to = at(); Object.assign(S, from, { cd: 99, hold: 0 }); fill(rub, .22, 0, 0, 1); go('lay'); sound.noise({ f: 3800, to: 1400, d: .3, g: .07, q: .5 });
  }
  const peel = { k: 0, sx: 1, sy: 1, held: false, done: false, a: 0, v: 0 };
  function pull(corner = [-1, 1]) { if (M.mode !== 'rub') return; transfer(page); Object.assign(peel, { sx: corner[0], sy: corner[1], done: false, back: false, v: 0 }); S.r = .42; S.cx = corner[0] * .74; S.cy = corner[1] * .67; S.cd = reach(); go('peel'); br.worked = 0; }
  const reach = () => Math.abs(S.cx) * PW / 2 + Math.abs(S.cy) * PH / 2;
  function show() { const r = S.r, sx = peel.sx; Object.assign(S, at({ x: -sx * (PW - Math.PI * r), z: ZB + 1.5 * r, flip }), { cd: 99, hold: 0 }); from = { ...S }; to = at({ x: 0, y: T.phone ? -.3 : .1, z: T.phone ? 3 : 6, flip, turn: page.turn * .5 }); go('show'); sound.tone({ f: 196, to: 262, d: .5, g: .05, type: 'triangle', wet: .5 }); }
  function hang(now) { if (M.mode !== 'show') return; from = { ...S }; to = { ...slotPose(line.length < T.slots.length ? line.length : 0), turn: page.turn * (T.phone ? 5 : 1) }; go('hang'); if (now) settle(); }
  function settle() { if (line.length >= T.slots.length) freePage(line.shift()); line.push(page); page.sway = 1; page = null; go('ink'); sound.tone({ f: 1900, to: 1200, d: .03, g: .08, type: 'square' }); }
  function again() { if (M.mode !== 'show') return; waiting = page; page = null; go('ink'); if (!P.auto) setInk((ink + 1) % INKS.length); waiting.in = 0; }

  /* ---- controls */
  const dots = INKS.map((m, i) => el('button', { type: 'button', className: 'dot', title: m.name, 'aria-label': m.name + ' ink', ariaPressed: String(i === 0), onclick: () => { if (M.mode === 'show') hang(); setInk(i); } }));
  dots.forEach((d, i) => d.style.setProperty('--c', INKS[i].c.length > 1 ? `linear-gradient(90deg, ${INKS[i].c.join(', ')})` : INKS[i].c[0]));
  const main = el('button', { type: 'button', className: 'chip act', onclick: (e) => { const hands = e.detail > 0, m = M.mode; if (!hands && m === 'ink') { const keepAt = [br.x, br.y, br.a]; for (const x of [-.95, .95]) { charge(); stroke(T.up ? flip : 0, [x, 5.6], [x, -5.6]); stroke(T.up ? flip : 0, [x, -5.6], [x, 5.6]); } [br.x, br.y, br.a] = keepAt; } if (!hands && m === 'rub') fill(rub, .8, 0, 0, 1); ({ ink: lay, hang: lay, rub: () => pull(), show: hang })[m]?.(); } }, 'Lay the paper');
  const more = el('button', { type: 'button', className: 'chip', hidden: true, onclick: again }, 'Add a colour');
  const keep = el('button', { type: 'button', className: 'chip', hidden: true, onclick: () => { const p = (page?.layers.length ? page : null) || line.at(-1); if (p) save(p); } }, 'Take it home');
  /* a tap or a key takes over from the autopilot, and the tools stay where it left them */
  const hands = () => { if (P.auto && P.idle > 0 && stage._raw) Object.assign(stage._raw, { x: P.x, y: P.y }); P.user = true; P.idle = 0; }; ui.addEventListener('click', hands, true);
  ui.className = 'dock print-dock'; ui.append(el('div', { className: 'inks', role: 'group', 'aria-label': 'Ink' }, dots), el('div', { className: 'steps' }, main, more, keep));
  function tell() {
    const m = M.mode, label = { ink: waiting ? 'Lay the same sheet' : 'Lay the paper', lay: 'Lay the paper', rub: 'Pull the print', peel: 'Pull the print', show: 'Hang it up', hang: 'Lay the paper' }[m]; if (main.textContent !== label) main.textContent = label;
    main.disabled = m === 'lay' || m === 'peel'; more.hidden = m !== 'show'; keep.hidden = !(line.length || page?.layers.length);
    hint({ ink: waiting ? 'Roll the new colour, then lay the same sheet.' : br.worked > 55 ? 'It shines. Lay the paper.' : 'Roll ink over the block.', lay: 'Rub the back of the paper.', rub: rubbed > 14 ? 'Now pull it up from a corner.' : 'Rub the back of the paper.', peel: 'Keep pulling.', show: 'Your print, exactly as you inked it.', hang: 'Roll ink over the block.' }[m]);
  }
  let rubbed = 0;

  /* ---- the autopilot: one print every eight seconds */
  const RUNS = [[0, hang], [3, again], [1, hang], [4, hang], [2, hang]], C = 8.4; let clock = .45, wasAuto = true, round = 0; const X = (x) => T.ox + x * T.s, Y = (y) => T.oy + y * T.s, wave = (k) => .5 - .5 * Math.cos(k * Math.PI);
  const pilot = () => {
    if (calm()) return { x: X(T.slab[0]), y: Y(T.slab[1]), down: false };
    const c = clock, [sx, sy, hw, hh] = T.slab, slide = (k, n) => wave(k * n) * 2 - 1;
    if (c < .96) { const k = slide(c / .96, T.up ? 5 : 4); return T.up ? { x: X(sx), y: Y(sy - k * (hh - .4)), down: true, a: flip } : { x: X(sx - k * (hw - .8)), y: Y(sy), down: true, a: flip / 2 }; }
    if (c < 1.12) { const k = wave((c - .96) / .16); return { x: X(lerp(T.up ? sx : sx + hw - .8, -1, k)), y: Y(lerp(T.up ? sy - hh + .4 : sy, 5.5, k)), down: false }; }
    if (c < 2.3) { const k = (c - 1.12) / 1.18, n = 4, i = Math.min(n - 1, Math.floor(k * n)), o = i % 2 ? 1 : -1; return { x: X(lerp(o, -o, smooth(.84, 1, k * n - i))), y: Y(-5.5 * slide(k, n)), down: true, a: T.up ? flip : 0 }; }
    if (c > 2.93 && c < 3.44) { const k = (c - 2.93) / .51, a = k * 25; return { x: X(Math.cos(a) * 2.7), y: Y(lerp(-4.4, 4.4, k) + Math.sin(a) * .9), down: true }; }
    return { x: X(T.up ? sx : 0), y: Y(T.up ? sy : 5), down: false };
  };
  let hold = 0; stage.auto = () => { const a = pilot(); hold = a.a; return a; };
  const direct = (dt) => {
    if (!wasAuto) { clock = { ink: 0, lay: 2.4, rub: 2.95, peel: 3.6, show: 4.8, hang: 6.8 }[M.mode]; wasAuto = true; }
    const b = clock; clock += dt; const hit = (s) => b < s && clock >= s;
    if (hit(2.32)) lay(); if (hit(3.44)) pull(); if (hit(6.7)) RUNS[round % 5][1](); if (hit(7.15)) setInk(RUNS[(round + 1) % 5][0], 1.3); if (clock >= C) { clock -= C; round++; }
  };

  const caps = { a: new Float32Array(32), b: new Float32Array(32) }, setCap = (i, a, b, r) => { caps.a[i * 4] = a[0]; caps.a[i * 4 + 1] = a[1]; caps.a[i * 4 + 2] = a[2]; caps.a[i * 4 + 3] = r; caps.b[i * 4] = b[0]; caps.b[i * 4 + 1] = b[1]; caps.b[i * 4 + 2] = b[2]; };
  const over = (x, y, b, m = 0) => Math.abs(x - b[0]) < b[2] + m && Math.abs(y - b[1]) < b[3] + m;
  const ground = (x, y) => (over(x, y, [0, 0, BW / 2, BH / 2], .2) ? ZB : over(x, y, T.slab) ? ZS : over(x, y, T.stack) ? .56 : .02);
  const bar = { x: T.baren[0], y: T.baren[1], z: .02, a: .3, px: 0, py: 0 }, gaze = [0, 0], cam = [0, 0, CAM], pegs = new Float32Array(56);
  const BEDS = { roll: { type: 'highpass', f: 2400, q: .4 }, rub: { f: 900, q: .7 }, peel: { type: 'highpass', f: 3000, q: .6 } }, beds = {}, bed = (n, v) => { if (sound.on) (beds[n] ||= sound.bed(BEDS[n])).level(v); };
  Object.assign(br, { x: T.slab[0], y: T.slab[1], a: T.up ? flip : flip / 2 }); br.worked = 0;

  /* ---- drawing */
  let common = {};
  const drawSheet = (p, s, tex, grid, down, solo) => { const u = { uGrid: grid, uPos: [s.x, s.y, s.z], uPose: [s.turn, s.flip, s.size, s.hold], uBend: [0, s.bow, s.wave, stage.t * 9], uCurl: [s.cx || 1, s.cy || 0, s.cd ?? 99], uRad: s.r || 1 };
    prog[p].use().set({ ...common, ...u, uPrint: tex, uRelief: relief, uBlockInk: block, uRub: rub, uDown: down, uInkOn: 1, uFlat: p === 'SHADE' ? 1 : 0, uFlat2: solo ? 1 : 0 }); gl.drawArrays(gl.TRIANGLES, 0, grid[0] * grid[1] * 6); };
  const hung = (i) => { const p = line[i], s = slotPose(i); p.sway *= Math.exp(-stage.dt * .907); s.turn = p.turn * (T.phone ? 5 : 1) + (T.phone ? 0 : Math.sin(stage.t * 1.7 + i * 2) * (.006 + .07 * p.sway)); s.bow = T.phone ? .12 : .8; s.cd = 99; return s; };
  const drawTool = (kind, x, y, z, a, spin) => { const S1 = T.s * stage.pr * 1.13, near = CAM / (CAM - z - .8), ox = kind ? 0 : -Math.sin(a) * 2.6, oy = kind ? 0 : Math.cos(a) * 2.6, cx = (T.ox + (cam[0] + (x + ox - cam[0]) * near) * T.s) * stage.pr, cy = (T.oy + (cam[1] + (y + oy - cam[1]) * near) * T.s) * stage.pr, R = (kind ? 1.8 : 5.4) * S1; const x0 = Math.max(0, cx - R), y0 = Math.max(0, cy - R), x1 = Math.min(common.uRes[0], cx + R), y1 = Math.min(common.uRes[1], cy + R); if (x1 <= x0 || y1 <= y0) return;
    gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.floor(x0), Math.floor(common.uRes[1] - y1), Math.ceil(x1 - x0), Math.ceil(y1 - y0)); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    pass(gl, prog.TOOL, { ...common, uRoll: roller.now, uBlockInk: block, uSlabInk: slab, uSlab: T.slab, uPos: [x, y, z], uTurn: [Math.cos(a), Math.sin(a), ...PITCH], uSpin: spin, uKind: kind }); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); };

  stage.run((dt, t) => {
    if (stage.frame === 2) { cover(); stage.canvas.style.opacity = stage.canvas.style.pointerEvents = ''; if (!CAP && !calm()) stage.canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: 'ease-out' }); }
    const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
    if (T.stale) { desk?.free(); desk = target(gl, W, H, { format: 'rgba8', filter: gl.NEAREST }); pass(gl, prog.DESK, { uNoise: grain, uSlab: T.slab, uStack: T.stack, uBlock: [0, 0, BW / 2, BH / 2], uView: view(), uRes: [W, H] }, desk); T.stale = false; }
    if (P.auto && !calm()) direct(dt); else wasAuto = false;
    M.t += dt; const mode = M.mode, tx = (clamp(P.x, 0, stage.w) - T.ox) / T.s, ty = (clamp(P.y, 0, stage.h) - T.oy) / T.s;

    /* a press can mean four things */
    if (P.pressed && !P.auto) {
      if (mode === 'ink' && (over(tx, ty, T.stack) && !T.phone)) { lay(); P.down = false; }
      else if (mode === 'rub') { const cxs = Math.sign(tx) || 1, cys = Math.sign(ty) || 1, d = Math.hypot(tx - cxs * PW / 2, ty - cys * PH / 2); if (d < 2.3) { pull([cxs, cys]); peel.held = true; } }
      else if (mode === 'show' && M.t > .4) hang();
    }

    /* fresh ink: scrape the glass, squeeze some more */
    if (pouring) { const b = pouring.t; pouring.t += dt; if (pouring.t < .26) { slab.write(prog.WASH, { uNoise: grain, uK: pouring.t / .26 * 1.1 }); if (mode === 'ink' || mode === 'hang' || mode === 'show') block.write(prog.WASH, { uNoise: grain, uK: pouring.t / .26 * 1.1 }); } else { if (b < .26) { fill(roller.now, 0, 0, 0, 0); fill(block, 0, 0, 0, 0); block.dirty = true; br.worked = 0; } const k = clamp((pouring.t - .26) / .5); pour(ink, pouring.film * smooth(.2, 1, k), k); if (k >= 1) pouring = null; } }

    /* the brayer follows the hand, turns to roll the way it is going, and keeps its handle off the label */
    const inking = mode === 'ink' || mode === 'hang', L = labelBox(); let gx = tx, gy = ty, press = P.down && inking, want = br.a;
    if (!inking) { gx = T.slab[0] + (T.up ? 0 : .5); gy = T.slab[1] + (T.up ? .2 : -.4); }
    const k = 1 - Math.exp(-dt * (inking ? 26 : 9)), nx = br.x + (gx - br.x) * k, ny = br.y + (gy - br.y) * k, mx = nx - br.x, my = ny - br.y, m = Math.hypot(mx, my);
    const left = !T.phone && nx < -(BW / 2 + 1.6), rest = T.phone ? flip : left ? flip / 2 : 0;
    if (P.auto && hold !== undefined) want = hold;
    else if (press && m > .012) { want = Math.atan2(mx, -my); const free = (a) => { let s = 0; for (const d of [3, 5, 7]) { const x = nx - Math.sin(a) * d, y = ny + Math.cos(a) * d; if (x < L[2] && x > L[0] && y > L[1]) s += 4; } const e = Math.abs(((a - br.a + Math.PI) % TAU + TAU) % TAU - Math.PI); return s + e; }; if (free(want + Math.PI) < free(want)) want += Math.PI; }
    else if (!press) want = rest;
    { const d = ((want - br.a + Math.PI) % TAU + TAU) % TAU - Math.PI; br.a += d * (press && !P.auto ? Math.min(1, m * .45) : 1 - Math.exp(-dt * (P.auto ? 26 : 11))); }
    br.z = damp(br.z, press ? 0 : inking ? 1.15 : 0, press ? 26 : 12, dt); const bx = br.x, by = br.y;
    if (press && br.z < .2) roll(nx, ny); else { br.x = nx; br.y = ny; } br.speed = damp(br.speed, press ? Math.hypot(br.x - bx, br.y - by) / dt : 0, 14, dt);
    bed('roll', clamp(br.speed / 900, 0, .045));
    if (mode === 'ink' && stage.frame % 20 === 0) tell();

    /* the paper */
    if (mode === 'lay') { const k = clamp(M.t / .62), e = ease.inOut(k); mix(e); S.z = lerp(from.z, to.z, k * k) + Math.sin(Math.min(1, k * 1.04) * Math.PI) * 3.4; S.bow = 1.5 * Math.sin(k * Math.PI) * (1 - k * .4) + .5 * smooth(.0, .3, k) * (1 - smooth(.8, 1, k)); S.wave = .5 * Math.sin(k * Math.PI); S.hold = smooth(.82, 1, k); S.turn = .10 * Math.sin(k * Math.PI); if (k >= 1) { Object.assign(S, to, { hold: 1, cd: 99 }); rubbed = 0; go('rub'); sound.noise({ f: 700, to: 160, d: .16, g: .16, type: 'lowpass' }); } }
    if (mode === 'rub') { const on = P.down, d = Math.hypot(tx - bar.px, ty - bar.py); if (on && over(tx, ty, [0, 0, PW / 2, PH / 2], .5)) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); pass(gl, prog.PRESS, { uA: P.pressed ? [tx, ty] : [bar.px, bar.py], uB: [tx, ty], uGive: clamp(dt * 3.2 + d * .13, 0, .6), uRes: [rub.w, rub.h] }, rub); gl.disable(gl.BLEND); const b = rubbed; rubbed += d; if (b < 14 && rubbed >= 14) tell(); } bed('rub', on ? clamp(d / dt / 500, 0, .07) : 0); if (T.phone || !P.auto) { S.cx = -.74; S.cy = .67; S.r = .5; S.cd = reach() - .55 - .14 * Math.sin(t * 2.4); } else S.cd = 99; } else bed('rub', 0);
    bar.px = tx; bar.py = ty;
    if (mode === 'peel') {
      const was = S.cd; if (peel.held && P.down) { const cx = peel.sx * PW / 2, cy = peel.sy * PH / 2, vx = cx - tx, vy = cy - ty, d = Math.hypot(vx, vy); if (d > .1) { S.cx = damp(S.cx, vx / d, 16, dt); S.cy = damp(S.cy, vy / d, 16, dt); const q = Math.hypot(S.cx, S.cy); S.cx /= q; S.cy /= q; S.r = damp(S.r, .4 + Math.min(1.1, d * .09), 10, dt); const c = d > Math.PI * S.r * .6 ? (d + Math.PI * S.r) / 2 : d * 1.35; S.cd = damp(S.cd, S.cx * cx + S.cy * cy - c, 22, dt); } peel.v = 0; }
      else { if (peel.held) { peel.held = false; peel.back = false; } peel.v = Math.min(peel.v + dt * (P.auto ? 24 : 36), P.auto ? 11.5 : 17); S.cd -= peel.v * dt * smooth(-PW * .75, -PW * .2, S.cd - 0); const u = smooth(reach() * .7, -PW * .3, S.cd), a = Math.atan2(S.cy, S.cx * peel.sx), b = a * Math.exp(-dt * (1 + 9 * u)); S.cx = Math.cos(b) * peel.sx; S.cy = Math.sin(b); S.r = damp(S.r, 1.45, 3.2, dt); }
      bed('peel', clamp((was - S.cd) / dt / 260, 0, .075)); if (S.cd < -PW / 2 + .12) { bed('peel', 0); show(); }
    }
    if (mode === 'show') { const k = ease.out(clamp(M.t / .7)); mix(k); const q = calm() ? 0 : 1; S.turn = to.turn + Math.sin(t * .9) * .008 * q; S.bow = .22 + .5 * (1 - k) * Math.sin(k * 5) + .1 * Math.sin(t * 1.3) * q; S.wave = .16 * (1 - k); }
    if (mode === 'hang') { const k = clamp(M.t / .62), e = ease.inOut(k); mix(e); S.bow = lerp(.25, .8, k); S.z += Math.sin(k * Math.PI) * 1.5; if (k >= 1) settle(); }
    if (waiting) waiting.in = Math.min(1, waiting.in + dt * 2);

    /* baren: at rest on the table, or in your hand */
    const held = mode === 'rub'; { const q = 1 - Math.exp(-dt * (held ? 26 : 10)); bar.x += ((held ? tx : T.baren[0]) - bar.x) * q; bar.y += ((held ? ty : T.baren[1]) - bar.y) * q; bar.z = damp(bar.z, held ? (P.down ? ZB + .06 : ZB + .9) : .02 + (Math.hypot(bar.x - T.baren[0], bar.y - T.baren[1]) > .3 ? 1.2 : 0), 16, dt); if (held) bar.a += (Math.sin(bar.x + bar.y) * .6 - bar.a) * .05; }
    stage.canvas.style.cursor = mode === 'show' || (mode === 'ink' && over(tx, ty, T.stack)) ? 'pointer' : 'none';

    /* light and camera give a little as you move */
    const gk = 1 - Math.exp(-dt * 3), nxp = P.auto ? Math.sin(t * .6) * .5 : P.nx, nyp = P.auto ? Math.cos(t * .5) * .4 : P.ny, sway = calm() ? 0 : 1; gaze[0] += (nxp * .07 * sway - gaze[0]) * gk; gaze[1] += (-nyp * .05 * sway - gaze[1]) * gk; cam[0] += (nxp * 1.5 * sway - cam[0]) * gk; cam[1] += (-nyp * 1.0 * sway - cam[1]) * gk;

    const base = ground(br.x, br.y) + br.z, c = Math.cos(br.a), s = Math.sin(br.a), Q = (x, y, z) => [br.x + x * c - y * s, br.y + x * s + y * c, base + z], he = (d) => Q(0, 2.15 + d * PITCH[0], 1.46 + d * PITCH[1]), e = RL / 2 + .24;
    setCap(0, Q(-RL / 2 + .5, 0, RR), Q(RL / 2 - .5, 0, RR), RR); setCap(1, he(.2), he(4.7), .37); setCap(2, Q(-e, 0, RR), Q(-e, .75, RR + .1), .11); setCap(3, Q(e, 0, RR), Q(e, .75, RR + .1), .11); setCap(4, Q(-e, .75, RR + .1), Q(0, 2.05, 1.42), .11); setCap(5, Q(e, .75, RR + .1), Q(0, 2.05, 1.42), .11);
    setCap(6, [bar.x, bar.y, bar.z + .1], [bar.x + .01, bar.y, bar.z + .1], 1.42); setCap(7, [bar.x, bar.y, bar.z + .5], [bar.x, bar.y, bar.z + 1], .5);
    if (slab.dirty) { mips(slab); slab.dirty = false; } if (block.dirty) { mips(block); block.dirty = false; }
    common = { uView: view(), uRes: [W, H], uCam: cam, uGaze: gaze, uCapA: caps.a, uCapB: caps.b, uCaps: 8, uShade: shade, uShadeBox: [-20, -12, 42, 31.5], uShadeOn: 1, uNoise: grain };

    /* the shadow every sheet throws, as a map of how high it is */
    const big = T.phone ? [36, 44] : [56, 70], wait = waiting && { ...stackPose(), flip, ...(waiting.in < 1 ? { x: lerp(0, T.stack[0], ease.inOut(waiting.in)), y: lerp(0, T.stack[1], ease.inOut(waiting.in)), z: .62 + Math.sin(waiting.in * Math.PI) * 4 + (1 - waiting.in) * 5 } : 0), cd: 99 };
    gl.bindFramebuffer(gl.FRAMEBUFFER, shade.fb); gl.viewport(0, 0, 640, 480); gl.enable(gl.DEPTH_TEST); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.bindVertexArray(vao);
    if (page) drawSheet('SHADE', S, page.tex, big, 0); if (wait) drawSheet('SHADE', wait, waiting.tex, [10, 12], 0); const n = line.length; for (let i = 0; i < n; i++) drawSheet('SHADE', hung(i), line[i].tex, [6, 8], 0);
    gl.disable(gl.DEPTH_TEST); mips(shade);

    pass(gl, prog.TABLE, { ...common, uDesk: desk, uRelief: relief, uBlockInk: block, uSlabInk: slab, uSlab: T.slab, uStack: T.stack });
    const sheet = (s, p, grid, down, solo) => { gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clear(gl.DEPTH_BUFFER_BIT); gl.bindVertexArray(vao); drawSheet('SHEET', s, p.tex, grid, down, solo); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); };
    if (wait && waiting.in >= 1) sheet(wait, waiting, [10, 12], 0);
    const away = !held && bar.z > .5; if (!held && !away) drawTool(1, bar.x, bar.y, bar.z, bar.a, 0);
    if (wait && waiting.in < 1) { common.uCaps = 6; sheet(wait, waiting, [10, 12], 0); common.uCaps = 8; }
    const top = mode === 'show' || mode === 'hang'; if (mode !== 'ink' || !waiting) drawTool(0, br.x, br.y, base, br.a, br.spin);
    if (page && !top) sheet(S, page, big, mode === 'lay' ? smooth(.45, .62, M.t) : mode === 'rub' ? 1 : mode === 'peel' ? 1 : 0);
    if (mode === 'ink' && waiting) drawTool(0, br.x, br.y, base, br.a, br.spin);
    if (held || away) drawTool(1, bar.x, bar.y, bar.z, bar.a, 0);
    for (let i = 0; i < n; i++) sheet(hung(i), line[i], [6, 8], 0, 1);
    if (!T.phone) { let q = 0; for (let i = 0; i < n; i++) { const k = CAM / (CAM - 2.6), x = T.slots[i][0], w = PW * T.size * .34; for (const o of [-w, w]) { const X = cam[0] + (x + o - cam[0]) * k; pegs[q * 4] = X; pegs[q * 4 + 1] = T.line[0] + T.line[1] * X * X; pegs[q * 4 + 2] = line[i].turn + o * .02; q++; } } const y0 = (T.oy + (T.line[0] - 1) * T.s) * stage.pr, h = 2 * T.s * stage.pr; gl.enable(gl.SCISSOR_TEST); gl.scissor(0, Math.max(0, Math.floor(H - y0 - h)), W, Math.ceil(h)); gl.enable(gl.BLEND); pass(gl, prog.STRING, { ...common, uPegs: pegs, uN: q, uLine: [...T.line, 0] }); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); }
    if (page && top) sheet(S, page, big, 0, 1);
  });
  { const dot = target(gl, 4, 4, { format: 'rgba8' }); for (let i = 0; i < 12; i++) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, grain.tex); } gl.bindVertexArray(vao); for (const p of Object.values(prog)) { p.use(); gl.bindFramebuffer(gl.FRAMEBUFFER, dot.fb); gl.viewport(0, 0, 4, 4); gl.drawArrays(gl.TRIANGLES, 0, 3); } dot.free(); }
  tell(); window.__ready = true;
});
